/**
 * Rounds, turns and the Action economy.
 *
 * Foundry already tracks a Combat's rounds and turns, so this does not invent a second
 * notion of them - it listens to the one that exists and turns it into the things the
 * rules talk about: when a round turns over, whose turn it is, and what that costs.
 *
 * Half the Combat Conditions need this. Poisoned and Suffocating lose Life "at the end
 * of each of your turns", Prone is stood up from by spending an Action, Slowed takes
 * Actions away. None of them have anywhere to happen without it.
 */

import { holdBy, holdersOf, holdersWithout } from "./holders.mjs";
import { unset } from "./deletions.mjs";
import { actsFreely, areAllies, areOpponents, masterOf, minionsOf, opponentsCountAsAllies } from "./allies.mjs";
import { commandedNow, isAdversary, isCharacter, isMinion, typicalMinion } from "./actor-types.mjs";
import { adversaryEncounterEnd, adversaryEncounterStart } from "./adversary.mjs";
import DBUCharacterData from "./data/actor-character.mjs";
import { EDGES, allTimedEnded, clocksHandedOver, edgeReached, encounterEnded, endedBy } from "./durations.mjs";
import { fireMoment } from "./effects/moments-runtime.mjs";
import { replaceObject, setCondition } from "./conditions.mjs";
import { encounterZonesEnd } from "./zones.mjs";
import { getTrait, keptResources } from "./effects/traits.mjs";
import { weatherReaches } from "./effects/registry.mjs";
import { optionalRule } from "./optional-rules.mjs";
import { airless } from "./planets.mjs";
import { enteredUnbreathable, isUnbreathable, leftUnbreathable, loseBreath }
  from "./breath.mjs";

/**
 * Announce a Moment in chat, so the table can answer it.
 *
 * Automatic effects fire on their own and always did; what had nowhere to happen was a
 * triggered one. Every place this system offers an effect hangs off a card, and these
 * Moments had no card - so a Talent written "when the Combat Round begins, you may..."
 * was waiting for a button that did not exist anywhere.
 *
 * Imported when it is used rather than at the top: chat.mjs imports this module for the
 * Action economy, and two modules importing each other as they load is how one of them
 * ends up half-built. The same dance use-maneuver.mjs already does.
 */
async function announce(moment, options) {
  const { postMoment } = await import("./chat.mjs");
  return postMoment(moment, options);
}

/** Whether anybody here holds something that answers this Moment. */
async function anybodyAnswers(moment, uuids, subjectUuid = "") {
  const { anyoneAnswers } = await import("./chat.mjs");
  return anyoneAnswers(moment, uuids, subjectUuid);
}

/** Every character taking part, as Actors. */
function combatants(combat) {
  return (combat?.combatants ?? [])
    .map(c => c.actor)
    .filter(actor => isCharacter(actor));
}

/**
 * Not in a Grapple. Written as a pair because a Grapple is a pair: a partner with no
 * role, or a role with no partner, is half a Grapple and there is no such thing.
 */
export const NOT_GRAPPLING = Object.freeze({
  "system.grapple.partner": "",
  "system.grapple.role": ""
});

/**
 * What a Combat Round turning over clears.
 *
 * Diminishing Offense counts attacks made this round; Diminishing Defense counts
 * attacks aimed at you and resets at the *start* of a round rather than the end, which
 * is the same moment from here.
 */
async function startRound(combat) {
  const { EDGES, edgeReached } = await import("./durations.mjs");
  await (await import("./vehicles.mjs")).vehicleCapacityBack();
  if ((combat.round ?? 0) > 1) await (await import("./chat.mjs")).strayMoons(combat);
  // The attacks the Round ending counted, for what reads them as the next begins - Experienced Fighter's.
  const lastAttacks = new Map();
  // What each one's start-of-round said, for the Round's card.
  const roundLines = [];

  // Precognition's "for this Combat Round": whoever it moved and never had their turn goes back to their own Initiative -
  // the rest went back as their turn ended (combatTurnChange). Not told as a turn changing.
  for (const combatant of combat.combatants ?? []) {
    const kept = combatant.getFlag?.("dbu-ttrpg", "foreseen");
    if (typeof kept !== "number") continue;
    await combatant.update({ initiative: kept }, { turnEvents: false });
    await combatant.unsetFlag("dbu-ttrpg", "foreseen");
  }
  // The Round's whole order decided by somebody (chat.mjs decideInitiative): each back to their own, at once - and this Round begun with
  // whoever is first again, not with who was first in that order.
  const ordered = (combat.combatants?.contents ?? []).filter(each => each.getFlag?.("dbu-ttrpg", "roundOrder"));
  if (ordered.length) {
    await combat.updateEmbeddedDocuments("Combatant", ordered.map(each => ({ _id: each.id,
      initiative: each.getFlag("dbu-ttrpg", "roundOrder").own ?? null, "flags.dbu-ttrpg.roundOrder": null })), { turnEvents: false });
    const first = combat.turns.find(each => !(combat.settings?.skipDefeated && each.isDefeated));
    if (first) await keepTurnWith(combat, first.id);
  }
  // Jump Start (2)'s: their own Initiative back, its Round over.
  for (const combatant of combat.combatants ?? []) {
    const kept = combatant.getFlag?.("dbu-ttrpg", "jumpStarted");
    if (typeof kept !== "number") continue;
    await combatant.update({ initiative: kept }, { turnEvents: false });
    await combatant.unsetFlag("dbu-ttrpg", "jumpStarted");
  }
  if (combat.getFlag?.("dbu-ttrpg", "turnResumed")) await combat.unsetFlag("dbu-ttrpg", "turnResumed");

  for (const actor of combatants(combat)) {
    // All-Out Start (2): its 2 Combat Rounds over.
    const allOut = actor.getFlag?.("dbu-ttrpg", "allOutUntil");
    if (allOut && ((allOut.combat !== combat.id) || ((Number(combat.round) || 0) > (Number(allOut.round) || 0)))) {
      const { setCondition } = await import("./conditions.mjs");
      if ((Number(actor.system.conditions?.["all-out-mark"]) || 0) > 0) await setCondition(actor, "all-out-mark", 0);
      await actor.unsetFlag("dbu-ttrpg", "allOutUntil");
    }
    // Before anything else this Round. "Until the end of the Combat Round" ends here -
    // the start of the next one is the end of the last from where this stands, since
    // nothing happens between them - and it has to end before the new Round can hand out
    // another one, or a second helping would come off with the first.
    // The Round before this one ends first, with what was still held at its end - Skill of the Watcher's: kept, so what
    // answers it on the next Round's card reads the Round that ended, not the one beginning.
    if ((combat.round ?? 0) > 1) {
      await actor.setFlag("dbu-ttrpg", "lastRoundCounterLeft", Number(actor.system.actions?.counterLeft) || 0);
      await fireMoment(actor, "end-of-round");
    }
    await edgeReached(actor, EDGES.ROUND);

    lastAttacks.set(actor.uuid, Number(actor.system.attacksThisRound) || 0);
    // And on them, for what still asks once their count is reset - Intelligent Fighter's "has used at least 1 Attacking
    // Maneuver during this Combat Round", asked of everyone as the Round ends.
    await actor.setFlag("dbu-ttrpg", "roundAttacks", { combatId: combat.id, round: (combat.round ?? 1) - 1,
      n: Number(actor.system.attacksThisRound) || 0 });
    // What was used in it, for what may not be used two Combat Rounds running (`usedLastRound`).
    const lastUses = [...(actor.system.talentUses?.round ?? [])];
    if (lastUses.length) await actor.setFlag("dbu-ttrpg", "lastRoundUses", { combat: combat.id, round: (combat.round ?? 1) - 1, ids: lastUses });
    await actor.update(newRoundFor(actor));
    if (actor.system.foresight?.opponentUuid) await actor.update({ "system.foresight": FORESEEN_NOTHING });
    // The Chaos Die first (`chaos.die`): what the start of the Round lets them choose reads its result - Directed Chaos (3)'s Initiative, a stack of
    // Channeled Chaos to spend, the Superior State of a 6. Its own block finds it rolled.
    if (actor.system.effects?.slots?.["chaos.die"] === true) await (await import("./chat.mjs")).rollChaosDie(actor, { start: true });
    // What it says - Lord of Balance's Life and Ki back - on the Round's card, not a card each (the user's, 2026-12-11).
    roundLines.push(...await (await import("./effects/moments-runtime.mjs")).withAnnouncementsHeld(["start-of-round"],
      () => fireMoment(actor, "start-of-round")));

    // "At the end of each Combat Round ... you lose a stack of Held Breath." The end of
    // the last Round and the start of this one are the same moment from here - nothing
    // happens between them - which is the same reading the Round edge above rests on.
    // Not as the first begins: no Round has ended yet - nor for what is counted in Rounds below.
    const roundOver = (combat.round ?? 0) > 1;
    if (roundOver) await loseBreath(actor, "the Combat Round ended");

    // A False Moon one Round closer to disappearing - Fake Moon's.
    const { tickFalseMoons } = await import("./chat.mjs");
    if (roundOver) await tickFalseMoons(actor);

    // A placed Timed Item comes one Round closer. The Round's card offers the ones that
    // have got there.
    const { tickCountdowns } = await import("./gear.mjs");
    const { updates } = tickCountdowns(actor.items.filter(item => item.type === "gear"));
    if (roundOver && updates.length) await actor.updateEmbeddedDocuments("Item", updates);

    // Short Delay: a Delayed Technique left two Rounds goes off by itself.
    const { shortDelays } = await import("./chat.mjs");
    await shortDelays(actor, combat.round ?? 0);

    // A Shifting Buddy's Weapon lasts "until the end of the Combat Round".
    const shifted = actor.items.filter(item => item.system?.crafted?.fromBuddy).map(item => item.id);
    if (shifted.length) await actor.deleteEmbeddedDocuments("Item", shifted);
    // So does Counter Jury-rigging (2)'s Quality - before the Round's card can offer another.
    await (await import("./chat.mjs")).juryRigEnds(actor);

    // Zen-O, Active through the Round that just ended: the ARC's Temperament Check.
    if ((combat.round ?? 0) > 1) {
      const { activeBuddies, buddyHeader } = await import("./gear.mjs");
      const { getTrait } = await import("./effects/traits.mjs");
      const zen = activeBuddies(actor.items.contents).find(each => buddyHeader(each, getTrait, "buddyAction") === "zeno");
      if (zen) {
        const { postTemperament } = await import("./chat.mjs");
        await postTemperament(actor, zen);
      }
    }
  }

  // Power Advantage, said on the Round's card; and a Limited Transformation run out.
  const advantaged = [...await powerAdvantages(combat), ...(await import("./transformations.mjs")).limitedNotices(combat)];
  // Recovery Periods, for the Round that ended - said on the Round's card; and Minion Mark's loss as this one starts.
  const recovered = [...(((combat.round ?? 0) > 1) ? await recoveryPeriods(combat) : []), ...await markedMinionsBleed(combat), ...advantaged];
  const roundCard = await announce("start-of-round", {
    title: `Start of Combat Round ${combat.round}`,
    subjects: combatants(combat).map(actor => actor.uuid),
    ...(recovered.length ? { detail: recovered.join(" ") } : {}),
    lines: roundLines
  });
  // Experienced Fighter (1): Combat Recovery out of sequence, on the Round's card.
  if ((combat.round ?? 0) > 1) {
    const { experiencedRoundStart } = await import("./chat.mjs");
    for (const actor of combatants(combat)) {
      await experiencedRoundStart(actor, roundCard, lastAttacks.get(actor.uuid), `${combat.id}:${(combat.round ?? 0) - 1}`);
    }
  }
}

/**
 * Power Advantage: "At the start of each Combat Round, if your base Tier of Power is higher than the base Tier of Power of all of your
 * Opponents, gain an additional Action to spend during this Combat Round" - an Opponent in the Combat Encounter, one at least; a New
 * Level of Power in use "increases your base Tier of Power by 1 for the effects of Power Advantage". Kept for this Round on them
 * (`powerAdvantage`, actor-character.mjs); what happened, for the Round's card.
 */
async function powerAdvantages(combat) {
  const { areOpponents } = await import("./allies.mjs");
  const { transformationsInUse } = await import("./transformations.mjs");
  const round = `${combat.id}:${combat.round ?? 0}`;
  const everyone = combatants(combat);
  const baseOf = actor => (Number(actor.system?.baseTierOfPower) || 1) + (transformationsInUse(actor).some(item => item.system?.newLevel) ? 1 : 0);
  const said = [];
  for (const actor of everyone) {
    const opponents = everyone.filter(other => (other !== actor) && !other.system?.defeated && areOpponents(actor, other));
    if (!opponents.length || !opponents.every(other => baseOf(actor) > baseOf(other))) continue;
    await actor.setFlag("dbu-ttrpg", "powerAdvantage", round);
    said.push(`${actor.name}: Power Advantage - an Action more this Round.`);
  }
  return said;
}

/**
 * Recovery Periods (Minion Rules): "If you did not give your Minions orders with the Command Maneuver this Combat Round, at the
 * end of this Combat Round, all of your Minions regain 1d8(T) Life and Ki Points (roll once - all of your Minions that qualify
 * regain those Life and Ki Points)." The Round that ended: each Master in it who did not Command (chat.mjs commandMinions), their
 * Minions in it not Defeated - one roll of the Master's Tier of Power in d8s. What happened, for the Round's card.
 */
async function markedMinionsBleed(combat) {
  // Minion Mark (1): "A Marked Minion loses 4(bT) Life Points at the start of each Combat Round" - the Master's base Tier, kept as the mark's
  // stacks. Their Master's effect - it wakes them - with Reduced Momentum all the same (the owner's, 2026-12-25: nothing says they do not have it).
  const told = [];
  for (const minion of combatants(combat).filter(actor => !actor.system?.defeated)) {
    const stacks = Number(minion.system?.conditions?.["marked-minion"]) || 0;
    if (stacks <= 0) continue;
    const { reduceLifePoints, reducedMomentum } = await import("./chat.mjs");
    const { taken, knockedThrough } = await reduceLifePoints(minion, 4 * stacks, { reason: "Minion Mark" });
    if (knockedThrough) await reducedMomentum(minion);
    if (taken) told.push(`Minion Mark: ${minion.name} loses ${taken} Life Points.`);
  }
  return told;
}

async function recoveryPeriods(combat) {
  const ended = `${combat.id}:${(Number(combat.round) || 0) - 1}`;
  const here = combatants(combat);
  const told = [];
  // A Fusion of Minions is each of its Masters' Minion: recovered once, by the first.
  const recovered = new Set();
  for (const master of here.filter(actor => !isMinion(actor))) {
    if (master.getFlag?.("dbu-ttrpg", "commandedRound") === ended) continue;
    const ids = new Set(minionsOf(master));
    const theirs = here.filter(actor => ids.has(actor.id) && !actor.system?.defeated && !recovered.has(actor.id));
    for (const minion of theirs) recovered.add(minion.id);
    if (!theirs.length) continue;
    const tier = Math.max(1, Number(master.system?.tierOfPower) || 1);
    // Minion Coordinator (1): "Increase the amount ... regained through the Recovery Period rule for Minions by 1d8(T)" - on the one roll.
    const times = 1 + Math.max(0, Number(master.system?.effects?.slots?.["minions.recoveryDice"]?.add) || 0);
    const roll = await new Roll(`${tier * times}d8`).evaluate();
    for (const minion of theirs) {
      const life = minion.system.life ?? {};
      const ki = minion.system.ki ?? {};
      await minion.update({
        "system.life.value": Math.max(Number(life.value) || 0, Math.min(Number(life.ceiling ?? life.max) || 0, (Number(life.value) || 0) + roll.total)),
        "system.ki.value": Math.max(Number(ki.value) || 0, Math.min(Number(ki.ceiling ?? ki.max) || 0, (Number(ki.value) || 0) + roll.total))
      });
    }
    told.push(`Recovery Period: ${master.name}'s Minions (${theirs.map(minion => minion.name).join(", ")}) regain `
      + `${roll.total} Life and Ki Points (${tier * times}d8).`);
  }
  return told;
}

/**
 * Duplicates (Minion Rules): "At the end of a Combat Encounter, or if you leave a Combat Encounter for any reason ... all of
 * your Duplicate Minions cease to exist." The Actor deleted (the user's: kept, the world fills up with them), its tokens on every
 * Scene with it, and taken off its Master's Minions list. "Any Apparel, Accessories or Weapons created along with a Duplicate are
 * destroyed" with it - its own Items.
 */
export async function dismissDuplicates(duplicates) {
  for (const duplicate of new Set(duplicates)) {
    const world = game.actors?.get(duplicate?.id ?? "");
    if (!world?.system?.duplicate) continue;
    if (game.combat?.started) await leavesEncounter(world);
    const master = game.actors.get(masterOf(world));
    if (master && (master.system?.minions ?? []).includes(world.id)) {
      await master.update({ "system.minions": master.system.minions.filter(id => id !== world.id) });
    }
    for (const scene of game.scenes ?? []) {
      const tokens = scene.tokens.filter(token => token.actorId === world.id).map(token => token.id);
      if (tokens.length) await scene.deleteEmbeddedDocuments("Token", tokens);
    }
    // Counted on its Master's Unique Ability - one fewer there.
    await (await import("./minion-make.mjs")).countDown(world);
    const name = world.name;
    await world.delete();
    ui.notifications?.info(`${name}, a Duplicate, ceases to exist.`);
  }
}

/** A Master's Duplicates - world Actors naming them, or named by them. */
function duplicatesOf(master) {
  return minionsOf(master).map(id => game.actors?.get(id)).filter(minion => minion?.system?.duplicate);
}

/**
 * Everything a character gets back when a Combat Round turns over.
 *
 * One list, because two places clear it: the round itself, and the button on the sheet
 * for a table not running a formal Encounter. They had already drifted - the button was
 * leaving Actions spent - and a rule that is written twice is a rule that will.
 */
/**
 * What a character holds when they are not charging anything.
 *
 * Written out here because two places clear it and they had drifted: both wiped the
 * Maneuver and the count and left the Profile behind, so the character carried a
 * declaration for an attack they were no longer charging.
 */
export const NOT_CHARGING = Object.freeze({
  "system.charging.maneuverId": "",
  "system.charging.profile": "",
  "system.charging.foundation": "",
  "system.charging.mark": "",
  "system.charging.charges": 0,
  "system.charging.uses": 0,
  "system.charging.bonusWager": 0
});

/**
 * And the Combat Condition that came with it.
 *
 * Guard Down lasts exactly as long as the charging does, so throwing the charge away
 * has to take it too. Leaving an Encounter mid-charge used to clear the charge and
 * leave the Condition on the character for good.
 */
export async function stopCharging(actor) {
  const { stillHeldBy } = await import("./conditions.mjs");
  if (actor.system.conditions?.["guard-down"] && !await stillHeldBy(actor, "guard-down", "charge")) await setCondition(actor, "guard-down", 0);
}

/** Out of a Grapple as the Encounter begins or ends: both sides, and what it put on them - its Pinned, a Tail held, Heel's Suffocating. */
async function outOfGrapple(actor) {
  if (!actor.system.grapple?.partner) return;
  await (await import("./chat.mjs")).endGrapple(actor, fromUuidSync(actor.system.grapple.partner));
}

/** The Signature Techniques made for a turn alone (moments-runtime.mjs turnTechnique) gone with it - and a charge held for one let go. */
export async function turnTechniquesEnd(actor, edge = "") {
  // `edge`: those made until the start of the next turn (`until: "start"` - Prismatic Light (3)) kept as this one ends, and the other way about.
  const ids = Array.from(actor?.items ?? []).filter(each => each.flags?.["dbu-ttrpg"]?.turnTechnique)
    .filter(each => !edge || ((each.flags["dbu-ttrpg"].turnTechnique.until || "end") === edge)).map(each => each.id);
  if (!ids.length) return;
  if (ids.includes(actor.system.charging?.maneuverId)) await (await import("./use-maneuver.mjs")).cancelCharge(actor);
  await actor.deleteEmbeddedDocuments("Item", ids);
}

/** Nothing foreseen - Precognition's turn over, or its Round. */
export const FORESEEN_NOTHING = Object.freeze({ opponentUuid: "", opponentName: "", active: false });

/**
 * Precognition, as the Opponent it moved up takes their turn: "you gain 1 Counter Action to use during their
 * turn and increase your Strike and Dodge Rolls against that Opponent by 1(T) for the duration of that turn".
 * On as it begins, off as it ends.
 */
async function foresee(combat, actor, arriving) {
  for (const seer of combatants(combat)) {
    const foresight = seer.system.foresight;
    if (!foresight?.opponentUuid || (foresight.opponentUuid !== actor.uuid)) continue;
    await seer.update({ "system.foresight": arriving ? { ...foresight, active: true } : FORESEEN_NOTHING });
  }
}

/**
 * What was marked used with no Combat Encounter running - "none:0" for a Combat Round, "none" for an Encounter; by itself, under `round`,
 * `encounter`, `combat` or `combatId`, in a list or one of several kept under one flag: no id turns over there, so the Settings' New Round and Encounter's end take
 * the marks off. The changes that do; a New Round leaves what is counted for the Encounter beside it.
 */
function looseUses(actor, { encounter = false } = {}) {
  const roundMark = value => (typeof value === "string") && (/^none[:-]0(:|$)/.test(value));
  // "none:1": Honorbound (2)'s, by how many Defeats were escaped.
  const encounterMark = value => encounter && (typeof value === "string") && /^none(:\d+)?$/.test(value);
  const object = value => Boolean(value) && (typeof value === "object") && !Array.isArray(value);
  const markedBy = value => object(value) && (roundMark(value.round) || [value.encounter, value.combat, value.combatId].some(encounterMark));
  const changes = {};
  const off = (path, value) => {
    if (!encounter && object(value) && [value.encounter, value.combat, value.combatId].some(each => each !== undefined)) changes[`${path}.round`] = "";
    else Object.assign(changes, unset(path));
  };
  // Several under one flag, as deep as they go (Rebellion's by Resource and side); an Encounter's bare "none" only where they are known to be uses.
  const within = (path, value, uses) => {
    for (const [inner, each] of Object.entries(value)) {
      if (roundMark(each) || markedBy(each) || (uses && encounterMark(each))) off(`${path}.${inner}`, each);
      else if (object(each)) within(`${path}.${inner}`, each, uses);
    }
  };
  for (const [key, value] of Object.entries(actor.flags?.["dbu-ttrpg"] ?? {})) {
    // Not uses of a Round, for all they look it: which Defeat Honorbound (2) paid for, whose Guard Down waits on the next attack.
    if (!encounter && ["honorboundDefeat", "angelicGuardDown"].includes(key)) continue;
    const path = `flags.dbu-ttrpg.${key}`;
    if (roundMark(value) || encounterMark(value) || markedBy(value)) off(path, value);
    else if (encounter && Array.isArray(value) && value.some(markedBy)) changes[path] = value.filter(each => !markedBy(each));
    else if (object(value)) within(path, value, key === "desperation");
  }
  return changes;
}

export function newRoundFor(actor) {
  return {
    ...looseUses(actor),
    "system.attacksThisRound": 0,
    // "You can't do more than 2 Absolute Attacks during a single Combat Round", so the
    // count belongs to the round exactly as the Diminishing ones do.
    "system.absoluteAttacksThisRound": 0,
    "system.diminishingDefense": 0,
    "system.actionsSpent.standard": 0,
    "system.actionsSpent.counter": 0,
    "system.actionsSpent.converted": 0,
    "system.actionsSpent.fromCounter": 0,
    "system.actionsSpent.gained": 0,
    // Bonus Momentum lasts the Round it was gained in; Reduced Momentum, owed, is this Round's.
    "system.momentum.bonus": 0,
    "system.momentum.reduced": (Number(actor.system.momentum?.pending) || 0) > 0 ? 1 : 0,
    "system.momentum.pending": 0,
    // Capacity is spent within a round and comes back with the next one.
    "system.capacity.spent": 0,
    "system.talentUses.round": [],
    // "once per Combat Round", so the Profiles spent through a Basic Attack come back
    // with the round exactly as the Diminishing counts do.
    "system.basicAttackProfiles": [],
    "system.usedManeuvers": (actor.system.usedManeuvers ?? [])
      .filter(entry => !entry.startsWith("round:")),
    // Heartbeat's uses this Combat Round (transformations.mjs heartbeatEnter) - out of a Combat Encounter, the Settings' New Round is all that
    // turns them over.
    ...(actor.getFlag?.("dbu-ttrpg", "heartbeatRound") ? { ...unset("flags.dbu-ttrpg.heartbeatRound") } : {}),
    // Narrative Stamina: "At the start of each Combat Round, gain Narrative Stamina equal to the amount listed ... You lose all
    // Narrative Stamina at the end of each Combat Round" - last Round's gone and this Round's given, in one.
    ...(isAdversary(actor) ? { "system.narrativeStamina.value": Number(actor.system.narrativeStamina?.max) || 0 } : {})
  };
}

/**
 * A mark held entering a Combat Encounter that lasts its first Combat Rounds - Stretched's "for the
 * first 3 Combat Rounds of that Combat Encounter". Put on a Round clock here, before the first
 * Round's own edge is counted: one edge more than the Rounds, so it comes off as the fourth begins.
 */
async function firstRoundsBegin(actor) {
  const { traitsOfKind } = await import("./effects/traits.mjs");
  const { EDGES, KINDS, lasting } = await import("./durations.mjs");
  for (const trait of traitsOfKind("conditions")) {
    const rounds = Number(trait.firstRounds) || 0;
    if (!rounds || !((Number(actor.system.conditions?.[trait.id]) || 0) > 0)) continue;
    await lasting(actor, { kind: KINDS.CONDITION, key: trait.id, edge: EDGES.ROUND, extra: rounds,
      source: trait.name });
  }
}

/** And gone when the Encounter ends, however few of those Rounds it lasted. */
async function firstRoundsEnd(actor) {
  const { traitsOfKind } = await import("./effects/traits.mjs");
  const { setCondition } = await import("./conditions.mjs");
  for (const trait of traitsOfKind("conditions")) {
    if (!(Number(trait.firstRounds) > 0)) continue;
    if ((Number(actor.system.conditions?.[trait.id]) || 0) > 0) await setCondition(actor, trait.id, 0);
  }
}

/** What entering a Combat Encounter clears, and what it announces. */
async function startEncounter(combat) {
  for (const actor of combatants(combat)) {
    // On an Inhospitable planet: whoever comes in is out of breath, or has it held (breath.mjs).
    if (airless(actor.system)) await (await import("./breath.mjs")).breathWhereTheyAre(actor);
    // God Ki: "starts each Combat Encounter with their maximum amount of DKP" - everybody's (the owner's, 2026-12-22), into God Ki yet or not: "Whether
    // you are in the God Ki Special State or not does not influence your amount of DKP, only if you are able to use it".
    if (actor.system.divineKi) {
      // Untouched: full, and as full when a Transformation raises its maximum, till the first of it is spent (divineKiTouched).
      await actor.update({ "system.divineKi.filled": "" });
    }
    // Power Regulation's "When entering a Combat Encounter, you choose if you maintain or lose these
    // stacks of Holding Back." Read before every Resource is cleared below, and asked on a card.
    const regulated = Number(actor.system.resources?.holdingback?.stacks) || 0;
    await outOfGrapple(actor);
    await actor.update({
      "system.talentUses.encounter": [],
      "system.armedTalents": [],
      "system.usedManeuvers": [],
      "system.defeatsEscaped": 0,
      "system.momentum": { bonus: 0, reduced: 0, pending: 0 },
      // Standing in it when it begins is one way of entering it, and it is this one -
      // so the button that offers the same thing to somebody who walks in later has
      // nothing left to offer these.
      "system.enteredEncounter": true,
      ...NOT_CHARGING,
      // Nobody starts an Encounter already being held.
      ...NOT_GRAPPLING,
      // Every Resource is lost when an Encounter ends, so one starts with none - but the ones that keep.
      "system.resources": replaceObject(keptResources(actor.system.resources)),
      // Villainous Karma: an Adversary's, given as the Encounter begins.
      ...(isAdversary(actor) ? adversaryEncounterStart(actor.system) : {})
    }, { dbuEncounterStart: true });
    await stopCharging(actor);
    if (regulated) {
      const { postRegulated } = await import("./chat.mjs");
      await postRegulated(actor, regulated);
    }
    await firstRoundsBegin(actor);
    await fireMoment(actor, "start-of-encounter");
  }

  const encounterCard = await announce("start-of-encounter", {
    title: "Start of the Combat Encounter",
    subjects: combatants(combat).map(actor => actor.uuid)
  });
  // Glass Mastery (6): Glassification out of sequence, on that card.
  const { glassMasteryEncounterStart } = await import("./chat.mjs");
  for (const actor of combatants(combat)) await glassMasteryEncounterStart(actor, encounterCard);
  // Full Power Start (an Optional Rule): the Transformation Maneuver out of sequence for each, on that card.
  if (optionalRule("fullPowerStart")) {
    const { fullPowerStart } = await import("./chat.mjs");
    for (const actor of combatants(combat)) await fullPowerStart(actor, encounterCard);
  }
}

/**
 * Register the hooks that drive all of this.
 *
 * Only one client may act, or every change happens once per connected player. The GM's
 * client is that one, the same way relayed chat edits work.
 */
/** A turn beginning, said in chat. Its Moment is the turn-taker's own. */
async function announceTurn(actor, { skipped = false, ran = [], notes = [] } = {}) {
  notes = [
    skipped ? "The turn still began and still ends - only the acting is lost." : "",
    ran.length ? `Ran out: ${ran.join(", ")}` : "",
    ...notes
  ].filter(Boolean);

  // And whoever answers an Opponent's turn beginning (opponent-start-of-turn): their offers on this card too.
  const watchers = game.combat ? (await import("./chat.mjs")).opponentTurnWatchers(actor, combatants(game.combat)) : [];
  return announce("start-of-turn", {
    title: skipped
      ? `${actor.name}'s turn is skipped`
      : `Start of ${actor.name}'s turn`,
    subjectUuid: actor.uuid,
    subjectName: actor.name,
    subjects: [actor.uuid, ...watchers],
    detail: notes.filter(note => !String(note).startsWith("<li>")).join(" "),
    lines: notes.filter(note => String(note).startsWith("<li>"))
  });
}

/**
 * What ran out at the end of somebody's turn.
 *
 * Said out loud because a thing that quietly comes off is a thing nobody notices has
 * gone - and the whole point of a duration is that everybody knows when it ended.
 */
async function announceRanOut(actor, ran, also = []) {
  return announce("end-of-turn", {
    title: ran.length ? `${actor.name}: ${ran.join(", ")} ran out` : `${actor.name}: ${also.join(", ")}`,
    subjectUuid: actor.uuid,
    subjectName: actor.name,
    subjects: [actor.uuid],
    detail: ["End of their turn.", ...(ran.length ? also.map(each => `${each}.`) : [])].join(" ")
  });
}

/**
 * Begin a character's turn, and say whether the turn itself is theirs to take.
 *
 * **A skipped turn is still your turn.** You lost it; it did not stop existing. So both
 * of its edges arrive - the Moment fires as the turn begins, and `end-of-turn` fires
 * when the Order moves off them - and a duration written "until the start of your turn"
 * ends on one of them rather than outliving the character it was put on.
 *
 * That is what settles an asymmetry this function used to hold three ways at once. A
 * turn skipped for being Defeated fired no `start-of-turn` at all but fired `end-of-turn`
 * anyway; a turn skipped by the Determined State fired both; and the first turn of an
 * Encounter checked nothing, so a Defeated character standing first in the Order simply
 * took a turn. Written once, they cannot disagree.
 *
 * @returns {Promise<boolean>} Whether the character may act. False means pass the turn on.
 */
/** Whose turn is being begun on this client, up to where it is settled whether it is theirs to take (beginTurn). */
const beginning = new Set();

async function beginTurn(actor) {
  beginning.add(actor.uuid);
  const stood = !actor.system.defeated;
  // What ran out here goes first. "Until the start of your turn" means up to it and not
  // through it, so by the time anything answers the start of the turn it is already
  // gone - an effect asking whether you are still Superior has to get the right answer.
  const ran = await edgeReached(actor, EDGES.START);
  await turnTechniquesEnd(actor, "start");
  // Inherited Freedom's "you cannot use a Counter Maneuver until the start of your next turn" - this one.
  if (actor.getFlag?.("dbu-ttrpg", "noCounterUntilTurn")) await actor.unsetFlag("dbu-ttrpg", "noCounterUntilTurn");
  // Lock On's Target: "until the start of your next turn" - this one; its start may pick another.
  if (actor.getFlag?.("dbu-ttrpg", "lockOn")) await actor.unsetFlag("dbu-ttrpg", "lockOn");
  // The Metamoran Fusion Dance's target: "until the start of your next turn" - this one (fusion-dance.mjs).
  if (actor.getFlag?.("dbu-ttrpg", "fusionDance")) await actor.unsetFlag("dbu-ttrpg", "fusionDance");

  // Fired before anything is decided, because something may skip the turn as it begins
  // rather than for as long as it lasts - the Determined State ends and costs you the
  // turn in the same breath - so the answer has to be read after the Moment, not before.
  // Spectator (2): leaving it asked before the Moment - its (3) reads whether it was.
  await (await import("./chat.mjs")).spectatorTurnStart(actor);
  // "It's Up to You, Now." (a Desperation Effect): a Defeated Ally's - Entrusted as the turn begins.
  if (!actor.system.defeated) await (await import("./desperation.mjs")).itsUpToYou(actor);
  // Burrowing Beast (6): "[Automatic/Start of Turn]: You stop being Underground" - the Cover as it was.
  await (await import("./chat.mjs")).leaveUnderground(actor);
  // Nanomachine Repair (2): "When the Initiative Order comes to your next turn, regain Life Points equal to the Ki Points lost and stop
  // being Defeated" - before the turn is judged skipped.
  const nano = actor.getFlag?.("dbu-ttrpg", "nanoRevive");
  if (nano) {
    await actor.unsetFlag("dbu-ttrpg", "nanoRevive");
    const { value, min, max } = actor.system.life;
    if (actor.system.defeated) {
      await actor.update({ "system.life.value": Math.min(Number(max) || 0, Math.max(Number(value) || 0, Number(min) || 0) + (Number(nano.amount) || 0)) },
        { dbuForceUp: true });
    }
  }
  // Karyon Core (2): "At the start of your next turn, instead of skipping your turn, use a Healing Surge as an Out-of-Sequence Maneuver,
  // stop being Defeated, and take your turn as normal" - before the turn is judged skipped.
  const risen = actor.getFlag?.("dbu-ttrpg", "surgeRevive");
  if (risen) {
    await actor.unsetFlag("dbu-ttrpg", "surgeRevive");
    if (actor.system.defeated && (risen.combat === (game.combat?.id ?? ""))) {
      const { value, min } = actor.system.life;
      if ((Number(value) || 0) < (Number(min) || 0)) await actor.update({ "system.life.value": Number(min) || 0 }, { dbuForceUp: true });
      await (await import("./chat.mjs")).takeSurge(actor, { source: "Karyon Core", kind: "healing", forceUp: true });
    }
  }
  // Time Lag and Time Prison: paid for, or let go.
  await (await import("./chat.mjs")).timeHoldsUpkeep(actor);
  // Wild Child (4), (5): the Pseudo-Bestial Traits' access "until the start of your next turn" - this one.
  if (actor.getFlag?.("dbu-ttrpg", "pseudoAccess")) await actor.unsetFlag("dbu-ttrpg", "pseudoAccess");
  // Kindhearted Saiyan (2): "until the start of your next turn" - this one.
  await (await import("./chat.mjs")).kindheartedEnds(actor);
  // Will of Nine Lives (2): the Majin-Dama put aside "until the start of your next turn" - Active again.
  await nineLivesDamaBack(actor);
  // Swaggering Wager (2): what (1) chose ended with the edge above - its Swagger, before (1) is asked again.
  await (await import("./chat.mjs")).swaggerEnds(actor);
  // Galaxy at the Brink (3): Greed of the Hera's 7th ignored and a Ki Surge - asked before the Moment it would answer.
  await (await import("./chat.mjs")).galaxyHoldsPower(actor);
  // Fiendish Evolution (2): Demonic Pressure (3) ignored once an Encounter - asked before the Moment loses the stacks, put back after it.
  const fiendishKept = await (await import("./chat.mjs")).demonicPressureKeep(actor);
  // What it says - Untiring's, Majin Mania's Life and Ki back - on the turn's card, not a card each (the user's, 2026-12-11).
  const { withAnnouncementsHeld, withOffersHeld } = await import("./effects/moments-runtime.mjs");
  let slots = {};
  let turnLines = [];
  // And the buttons it offers, on that card too - All-Out Power (3)'s Power Up.
  const turnOffers = await withOffersHeld(async () => {
    turnLines = await withAnnouncementsHeld(["start-of-turn"], async () => ({ slots } = await fireMoment(actor, "start-of-turn")));
  });
  if (fiendishKept) await (await import("./chat.mjs")).demonicPressureRestore(actor, fiendishKept);
  // Konatsian Genes (6): asked, once an Encounter.
  await (await import("./chat.mjs")).konatsianSuperior(actor);

  // Defeated keeps its place in the Initiative Order and is only skipped, so that
  // getting back up puts the character straight back into the round. Slowed at three
  // stacks skips it the same way.
  const lost = (actor.system.effects?.slots?.skipTurn === true)
    || (slots["turn.skip"] === true)
    // Gadabout (3)'s 1, with no 3 Tension spent for it - rolled in the Moment just fired.
    || (actor.getFlag?.("dbu-ttrpg", "gadaboutSkip") === `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`);
  beginning.delete(actor.uuid);
  // Brought to nothing as the turn began (the Draining Aspect's last Life Points), and something can still answer it: the turn waits. Up
  // again, it is theirs; the Defeat settled, it is passed on then (registerCombatHooks).
  if (stood && actor.system.defeated) await defeatsRunning.get(actor.uuid);
  const waits = stood && !lost && actor.system.defeated && !actor.getFlag?.("dbu-ttrpg", "defeatSettled");
  if (waits) await actor.setFlag("dbu-ttrpg", "turnWaits", turnKey());
  const skipped = lost || (Boolean(actor.system.defeated) && !waits);

  // What answers their turn once what they choose at its start is chosen: now, where there is nothing to choose; else as the card is answered.
  turnLines.push(...await (await import("./chat.mjs")).turnChosen(actor));

  const turnCard = await announceTurn(actor, { skipped, ran, notes: [waits ? "Defeated as it began: the turn waits until that is answered or settled." : "",
    ...turnLines] });
  for (const offer of (turnCard ? turnOffers : [])) await (await import("./chat.mjs")).requestEdit(turnCard, { type: "offer", offer });
  // Speedster (3): the Movement, out of sequence, offered on it.
  (await import("./chat.mjs")).speedsterTurnOffers(turnCard);

  // A Unique Ability applied until it is not paid for - the Atmospheric Bubble: "At the start of each of your turns,
  // pay the Ki Point Cost for this Unique Ability or stop applying its effects." A skipped turn is still yours.
  const { upkeepUniques } = await import("./chat.mjs");
  await upkeepUniques(actor);
  // Tornado Attack: the Thrust owed before the Spinning stops, or the stop itself.
  const { tornadoTurnStart } = await import("./chat.mjs");
  await tornadoTurnStart(actor);
  // Invisible: "[Automatic/Start of Turn]: You become Hidden to all Opponents."
  await (await import("./hidden.mjs")).hideFromOpponents(actor);
  // Para Para Dance: the Actions it took, at the start of this turn.
  const { paraParaTurnStart } = await import("./chat.mjs");
  await paraParaTurnStart(actor);
  // God Bind: "You must spend 2 Actions at the start of each of your turns to maintain the God Bind".
  await (await import("./chat.mjs")).godBindTurnStart(actor);
  // Flow of Combat: Combat Recovery offered, with no Damage taken since the end of the last turn.
  await (await import("./chat.mjs")).flowOfCombatTurnStart(actor, turnCard);
  // Inherited Freedom: a Standard Maneuver of 1 Action out of sequence, for a Counter Action.
  await (await import("./chat.mjs")).freedomTurnStart(actor, turnCard);
  // Yoink (2): a Grenade slipped to them goes off - the Throw offered to whoever gave it.
  await (await import("./chat.mjs")).yoinkTurnStart(actor, turnCard);
  // Stealth Crawl: a move, faking it still.
  const { stealthCrawl } = await import("./hidden.mjs");
  await stealthCrawl(actor);

  // "For each stack of DOT you possess, reduce your Life Points by 1(bT) at the start of
  // your turn." After the Moment rather than before it, so an effect that answers the
  // start of your turn by taking a stack off takes it off before it burns you - the
  // rules do not say which way round, and the order that can save you is the one worth
  // choosing.
  //
  // On a skipped turn as much as any other: a skipped turn is still your turn, which is
  // the whole reason both of its edges arrive.
  await burnDot(actor);

  // What lasts until the start of this character's next turn and is counted by use: Powerbomb's.
  const used = actor.system.usedManeuvers ?? [];
  if (used.some(entry => entry.startsWith("turn:"))) {
    await actor.update({ "system.usedManeuvers": used.filter(entry => !entry.startsWith("turn:")) });
  }

  // "If that trigger occurs before the start of your next turn." The start of this turn is
  // where that ends, so anything still held is let go here - after the Moment and after
  // the DOT, since both of those are still part of arriving at the turn and a trigger
  // could have been called on either.
  await lapseDelayed(actor);

  if (skipped) ui.notifications.info(`${actor.name} is skipped this round.`);
  return !skipped;
}

/**
 * Let go of a Maneuver that was held and never used.
 *
 * "Before the start of your next turn" is the whole of the window, and this is where it
 * shuts. What was paid for it is gone: the entry hands the Actions back only for the
 * Exploit that interrupted the holding, and says nothing about a trigger that simply
 * never happened.
 */
async function lapseDelayed(actor) {
  const { delayedManeuver, dropDelayed } = await import("./use-maneuver.mjs");

  const held = delayedManeuver(actor);
  if (!held) return;

  await dropDelayed(actor);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-settled-note">${actor.name} lets go of ${held.name} - the `
      + `trigger never came.</div>`
  });
}

/**
 * The Battle Weather this character has to roll for, if any.
 *
 * A header on the file rather than an id written into the code, so the second Weather with
 * something to roll is a file and not a branch in here. `rolls` and `weather` both, because
 * only a Weather has a Weather Tier for the roll to read.
 */
export function weatherToRoll(actor) {
  const id = actor?.system?.battlefield?.weather?.id;
  if (!id || !weatherReaches(actor)) return null;

  const trait = getTrait(id);
  return (trait?.weather === true) && (trait?.rolls === true) ? trait : null;
}

/**
 * Storm Weather's lightning, when the player says so.
 *
 * "Roll a 1d10. If the result is a 1(WT) or lower, you are struck by Lightning. Reduce
 * your Life Points by 6(WT)."
 *
 * Here rather than in the Weather's own file, and it is the only Battle Weather rule so
 * far that could not stay there. An effect's script writes values; it cannot roll a die,
 * keep the result and take one branch or the other on it. Nor should it try: a script is
 * run again every time the character is prepared, and a roll inside one would come out
 * differently each time the sheet was opened.
 *
 * So the random half is an event - rolled once, shown on a card, and applied - the way
 * Damage Over Time's burn is. What Storm Weather can say for itself, it says for itself:
 * the halved Awareness is in the file.
 *
 * The Tier does three things at once here, which is what makes the card worth reading: it
 * decides how likely the strike is, how hard it lands, and whether being struck leaves
 * anything behind.
 */
export async function strikeLightning(actor) {
  if (!weatherToRoll(actor)) return;

  // As they feel it - Brace and Weather Resistant's Tiers lower.
  const { felt, tier: set } = actor.system.battlefield.weather;
  const tier = Math.max(1, Number(felt ?? set) || 1);
  const roll = new Roll("1d10");
  await roll.evaluate();

  // "A 1(WT) or lower", so the storm is ten times more likely to find you at Cataclysmic
  // than at Natural - one face in ten becomes three.
  const struck = roll.total <= tier;

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `Storm Weather - ${tier} or lower is a strike - ${
      struck ? "struck by Lightning" : "the lightning passes"}`
  });

  if (!struck) return;

  const { reduceLifePoints } = await import("./chat.mjs");
  // "The number is multiplied by the Weather Tier" (weather.mjs) - by nothing else.
  await reduceLifePoints(actor, 6 * tier,
    { reason: `Struck by Lightning - 6(WT) at Weather Tier ${tier}`, wakes: false });

  // "If you are struck by Lightning, you suffer from the Impediment Combat Condition until
  // the end of the Combat Round." Cataclysmic only, and only when the strike landed.
  if (tier < 3) return;

  const { KINDS, lasting } = await import("./durations.mjs");

  if (!await setCondition(actor, "impediment", 1)) return;
  await lasting(actor, {
    kind: KINDS.CONDITION,
    key: "impediment",
    edge: EDGES.ROUND,
    source: "Struck by Lightning"
  });
}

/**
 * What Damage Over Time takes at the start of a turn.
 *
 * A Life Point reduction rather than Damage: the rule says "reduce your Life Points",
 * which is the same wording Collision Damage uses and the same thing Soak has no say in.
 */
async function burnDot(actor) {
  // Superior Durability (2): Damage Over Time's halved, rounded down.
  const whole = actor.system.dot?.total ?? 0;
  const taken = (actor.system.effects?.slots?.["life.lossHalved"] === true) ? Math.floor(whole / 2) : whole;
  if (taken <= 0) return;

  const { reduceLifePoints } = await import("./chat.mjs");
  const stacks = actor.system.dot.stacks;
  await reduceLifePoints(actor, taken, {
    reason: `Damage Over Time - ${stacks} stack${(stacks === 1) ? "" : "s"}`
  });
}

/**
 * The turn kept with this Combatant - after an Initiative moved, which Foundry answers by keeping the turn's number and
 * handing it to whoever now stands there. Not told as a turn changing.
 */
/** A turn begun out of the turn order's own changing - Jump Start (2)'s: as any turn begins, on to the next if it is lost. */
/** The turn it is now, told from every other. */
function turnKey() {
  return `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}:${game.combat?.turn ?? 0}`;
}

/** What a change of Life Points is setting off right now, by character - the Defeat it may come to among it (beginTurn waits for it). */
const defeatsRunning = new Map();

export async function beginTurnOf(combat, actor) {
  if ((isCharacter(actor)) && !await beginTurn(actor)) return combat.nextTurn();
}

export async function keepTurnWith(combat, combatantId) {
  const at = (combat?.turns ?? []).findIndex(turn => turn.id === combatantId);
  if ((at >= 0) && (at !== combat.turn)) await combat.update({ turn: at }, { turnEvents: false });
}

export function registerCombatHooks() {
  // A turn that waited on the Defeat it began with (beginTurn): settled, passed on; answered, theirs.
  Hooks.on("updateActor", async actor => {
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;
    const waits = isCharacter(actor) ? actor.getFlag?.("dbu-ttrpg", "turnWaits") : "";
    if (!waits || (actor.system.defeated && !actor.getFlag("dbu-ttrpg", "defeatSettled"))) return;
    const settled = actor.system.defeated;
    await actor.unsetFlag("dbu-ttrpg", "turnWaits");
    if (settled && (waits === turnKey()) && (game.combat?.combatant?.actor?.uuid === actor.uuid)) await game.combat.nextTurn();
  });

  // Gadabout (3)'s 1, rolled from the turn's card - the turn begun already: over there and then.
  Hooks.on("updateActor", async (actor, changes) => {
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;
    const skip = foundry.utils.getProperty(changes, "flags.dbu-ttrpg.gadaboutSkip");
    if (!skip || beginning.has(actor.uuid) || (skip !== `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`)) return;
    if (game.combat?.combatant?.actor?.uuid === actor.uuid) await game.combat.nextTurn();
  });

  Hooks.on("combatStart", async combat => {
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;
    // No longer Adventuring, whoever is in it.
    for (const actor of combatants(combat)) {
      if (actor.system?.adventuring) await actor.update({ "system.adventuring": false });
    }
    await startEncounter(combat);
    await startRound(combat);
    // Through the same door as every other turn: a Defeated character standing first in
    // the Initiative Order used to be handed one, because this path checked nothing.
    const first = combat.combatant?.actor;
    if ((isCharacter(first)) && !await beginTurn(first)) return combat.nextTurn();
    if (followerSkips(first)) return combat.nextTurn();
  });

  // A new Combat Round is begun in `combatTurnChange` below, not in Foundry's `combatRound`: that one is called on the client
  // that moved the Round alone, and before the Round is written - so a player ending the Round's last turn moved it on their
  // own client, where the GM's handler never ran, and nothing began it (the user's report: Actions and Capacity not given back,
  // Born for Battle's window never asked). A turn change reaches every client once the Round is written.

  Hooks.on("combatTurnChange", async (combat, previous, current) => {
    // As they are now: Foundry keeps one `previous` and writes over it at the next change of the Combat - an Initiative put back below was one, and the new
    // Round was no new Round any more: not begun, for anybody (found 2026-12-25, playing Pure Form's Chaos Die).
    previous = { ...previous };
    current = { ...current };
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;

    // Nothing before the Encounter has begun. Pressing Begin Combat moves the turn from
    // nowhere to the first combatant, and Foundry reports that as a turn change - which
    // arrives before `combatStart` does, so the first thing in the log was somebody's
    // turn starting above the Encounter that had not started yet. There are no turns
    // before an Encounter, because there is no Encounter for them to be turns of.
    if (!combat.started) return;
    // Nor the first turn: Foundry calls `combatStart` before it writes Round 1, so our handler is still
    // awaiting its Encounter and Round when this arrives - and that handler begins the first turn itself,
    // after them. Answered here too, it came before both and then a second time.
    if (!(Number(previous?.round) > 0)) return;
    // Stepped back by the table: no turn ends or begins by it - nor again on the way back to where it was, what those edges did done already
    // (found 2026-12-27: Damage Over Time taken twice, the clocks of a turn counted again).
    const place = state => ((Number(state?.round) || 0) * 1000) + (Number(state?.turn) || 0);
    const reached = Number(combat.getFlag?.("dbu-ttrpg", "steppedBackFrom")) || 0;
    if ((place(current) < place(previous)) && (current.combatantId !== previous.combatantId) && !combat.getFlag?.("dbu-ttrpg", "turnHandedOn")
      && !combat.getFlag?.("dbu-ttrpg", "turnResumed")) {
      if (!reached) await combat.setFlag("dbu-ttrpg", "steppedBackFrom", place(previous));
      return;
    }
    if (reached) {
      if (place(current) >= reached) await combat.unsetFlag("dbu-ttrpg", "steppedBackFrom");
      if (place(current) <= reached) return;
    }
    // Battle Goo (3): a Goop that used the Intervene Maneuver is "destroyed after using the Maneuver even if they have any Life
    // Points remaining" - its attack over by the time the turn moves on.
    const spent = combatants(combat).filter(actor => actor.getFlag?.("dbu-ttrpg", "goopIntervened"));
    if (spent.length) await dismissDuplicates(spent);
    // A Kamikaze Ghost gone off, and Mirrored Attack's Duplicate, its attack concluded by the time the turn moves on - gone, if nothing took it yet (chat.mjs).
    // Determined for an attack that was never made, or never settled: not into another turn - it would skip their own (Determined (3)).
    for (const actor of combatants(combat)) if ((Number(actor.system?.states?.determined) || 0) > 0) await (await import("./chat.mjs")).determinedAttackEnds(actor);
    // And a State lent for an attack never settled.
    for (const actor of combatants(combat)) if ((actor.system?.timed ?? []).some(entry => entry.kind === "state")) await (await import("./chat.mjs")).lentStateEnds(actor);
    const mirrored = combatants(combat).filter(actor => actor.getFlag?.("dbu-ttrpg", "mirrorOf") || actor.getFlag?.("dbu-ttrpg", "ceasesAfterAttack"));
    if (mirrored.length) await dismissDuplicates(mirrored);

    // A turn handed on by its own Initiative moving - Patient Sniper's, at the Round's start: begun, and not ended here.
    const handedOn = combat.getFlag?.("dbu-ttrpg", "turnHandedOn");
    if (handedOn) await combat.unsetFlag("dbu-ttrpg", "turnHandedOn");
    // Through the Combatant rather than by actor id, so an unlinked token gets its own
    // Actor rather than the one in the sidebar it was made from.
    const leaving = (previous?.combatantId && (previous.combatantId !== handedOn))
      ? combat.combatants.get(previous.combatantId)?.actor : null;
    // Act Again's turn over: gone from the Initiative Order, once its end is answered below (villainous.mjs).
    const actAgainOver = combat.combatants.get(previous?.combatantId ?? "")?.getFlag?.("dbu-ttrpg", "actAgain") ? previous.combatantId : "";
    if (leaving) await foresee(combat, leaving, false);
    // Binding: "For every Turn that an Opponent ends with the Pinned Combat Condition through the effects of your
    // Binding" - counted on the mark, read by their Might Clash.
    const bound = holdersOf(leaving, "boundBy");
    if (bound.length) {
      await leaving.setFlag("dbu-ttrpg", "boundBy", bound.map(each => ((Number(leaving.system.conditions?.[each.condition]) || 0) > 0)
        ? { ...each, turns: (Number(each.turns) || 0) + 1 } : each));
    }
    if (isCharacter(leaving)) {
      // The turn's card never answered: what waited on it.
      await (await import("./chat.mjs")).turnSettled(leaving);
      // Overwhelming Mutant (3)(4): asked before Overwhelming Fighter (2) loses the Overwhelm (chat.mjs overwhelmAtTurnEnd); kept, put back.
      const { overwhelmAtTurnEnd, overwhelmKept } = await import("./chat.mjs");
      const keptOverwhelm = await overwhelmAtTurnEnd(leaving);
      await fireMoment(leaving, "end-of-turn");
      if (keptOverwhelm) await overwhelmKept(leaving, keptOverwhelm);

      // Hidden: "if you end your turn in their Melee Range, you stop being Hidden from them".
      const { revealAtTurnEnd, expireHiddenAtTurnEnd, expireOwnHidden } = await import("./hidden.mjs");
      await revealAtTurnEnd(leaving);
      // Silent Footsteps': Hidden till the end of their own next turn.
      await expireOwnHidden(leaving);
      // And whoever was Hidden from them only until the end of their next turn - Down Burst.
      await expireHiddenAtTurnEnd(leaving, combat);
      // Surprise Strike: whoever fakes it, with this Oblivious one ending their turn beside them.
      const { offerSurpriseStrikes } = await import("./hidden.mjs");
      await offerSurpriseStrikes(leaving, combat);
      // Personal Space (3): whoever has them within their Melee Range as the turn ends - the Movement, out of sequence.
      (await import("./chat.mjs")).personalSpaceTurnEnd(leaving);
      // Technique Dedication (5)'s Technique: "until the end of your turn".
      await turnTechniquesEnd(leaving, "end");
      // Sign of Mastery (5): 3+ Energy Charges this turn on the Favored Technique - that Technique, out of sequence.
      await (await import("./chat.mjs")).favoredTurnEnd(leaving);

      // Dead Zone, open: its Might Clash against everyone, at the end of each of its user's turns.
      const { pullAtEndOfTurn } = await import("./chat.mjs");
      await pullAtEndOfTurn(leaving, combat);

      // A Defeat held for an attack (Final Chance's, Lifeless Weapon's), at the end of the turn it was made in at the latest - whoever's turn.
      for (const each of combatants(combat)) await releaseFinalChance(each);

      // Weather Summoning: "until the end of your next turn".
      const { weatherTurnEnd, endCounterBoost } = await import("./chat.mjs");
      await weatherTurnEnd(leaving);
      // A turn passed: whatever Counter Maneuver anyone used in it has run its course.
      for (const each of combatants(combat)) await endCounterBoost(each);
      // "Since the end of your last turn" - Flow of Combat's count of Damage starts again.
      if (leaving.getFlag?.("dbu-ttrpg", "damagedSinceTurn")) await leaving.unsetFlag("dbu-ttrpg", "damagedSinceTurn");
      // Fleet of Foot (2): "until the end of your turn".
      if (leaving.getFlag?.("dbu-ttrpg", "fleetOfFoot")) await leaving.unsetFlag("dbu-ttrpg", "fleetOfFoot");
      // Multi-Type Attacker (1): "for the remainder of your turn".
      if (leaving.getFlag?.("dbu-ttrpg", "multiType")) await leaving.unsetFlag("dbu-ttrpg", "multiType");
      // Super Spirit Sword's use again: "during this turn" - unused, gone with it.
      const { swordAgainExpires } = await import("./chat.mjs");
      await swordAgainExpires(leaving);
      // Tornado Attack's turn-start Thrust not taken by the end of that turn: the Spinning stops anyway.
      if (leaving.getFlag?.("dbu-ttrpg", "spinning")?.ending) {
        const { stopSpinning } = await import("./chat.mjs");
        await stopSpinning(leaving);
      }

      // After the Moment, not before it. "Until the end of your turn" lasts for the whole
      // of your turn, and the end of your turn is part of your turn - so whatever answers
      // that Moment still has it, and it goes once the answering is done.
      const ran = await edgeReached(leaving, EDGES.END);
      // Gravity: at 2+ back on the ground, at 3+ knocked Prone "at the end of each of your turns" (gravity.mjs) - on the same card.
      const weighed = await (await import("./gravity.mjs")).gravityTurnEnd(leaving);
      if (ran.length || weighed.length) await announceRanOut(leaving, ran, weighed);
      // Zeroed after the moment and not before it, since the moment is what reads it:
      // Compelled's Life Point loss asks how many Actions went into attacking during
      // the turn that just ended. "Since the last check" is what the counter means, and
      // this is the check - so it is reset for every character, Compelled or not.
      if (leaving.system.attackActionsThisTurn) {
        await leaving.update({ "system.attackActionsThisTurn": 0 });
      }

      // And what trying to break free has built up. "Increase the Dice Score of their
      // Grapple Check by 1(T) until the end of their turn" - so the attempts a turn made
      // are worth nothing to the next one, and the count that carries them goes here for
      // the same reason the one above does.
      if (leaving.system.grapple?.escapeActions) {
        await leaving.update({ "system.grapple.escapeActions": 0 });
      }

      // Flexible: "change this Weapon's Weapon Category ... until the end of your turn".
      const switched = leaving.items.filter(item => item.system?.crafted?.activeCategory);
      if (switched.length) {
        await leaving.updateEmbeddedDocuments("Item", switched.map(item =>
          ({ _id: item.id, "system.crafted.activeCategory": "" })));
      }
    }

    // Its turn over, one moved for the Round goes back to their own Initiative - now, while it changes nobody's turn: the
    // one arriving keeps theirs; across a Round, the turn is the new Round's first.
    const left = leaving ? combat.combatants.get(previous.combatantId) : null;
    const kept = left?.getFlag?.("dbu-ttrpg", "foreseen");
    if (typeof kept === "number") {
      const arrivingId = combat.combatant?.id;
      await left.update({ initiative: kept }, { turnEvents: false });
      await left.unsetFlag("dbu-ttrpg", "foreseen");
      if (!(Number(current?.round) > Number(previous?.round)) && arrivingId) await keepTurnWith(combat, arrivingId);
    }

    // A new Combat Round: begun by the GM once it is written, whoever moved it - after the last turn of the one before has ended,
    // before the first of this one begins. Stepping a Round back begins none, and hands out no fresh Actions.
    if (Number(current?.round) > Number(previous?.round)) await startRound(combat);

    // Read before Act Again's turn is taken off: Foundry puts the turn back on the same Combatant after, not at once.
    const arriving = combat.combatant?.actor;
    const arrivingId = combat.combatant?.id;
    // Act Again's turn over: gone from the Initiative Order - before a turn taken up again after it returns below.
    if (actAgainOver) await (await import("./villainous.mjs")).actAgainEnded(combat, actAgainOver);
    // Jump Start (2): a turn taken up again after the one that jumped in front of it - begun already, not begun again. And
    // the one Act Again's turn cut into (villainous.mjs).
    const resumed = combat.getFlag?.("dbu-ttrpg", "turnResumed");
    if (resumed && (arrivingId === resumed)) {
      await combat.unsetFlag("dbu-ttrpg", "turnResumed");
      return;
    }
    if (arriving) await foresee(combat, arriving, true);
    if ((isCharacter(arriving)) && !await beginTurn(arriving)) {
      return combat.nextTurn();
    }
    if (followerSkips(arriving)) return combat.nextTurn();
  });

  // A token deleted takes its character along before its Combatant goes: read first, on the client deleting it.
  Hooks.on("preDeleteToken", token => {
    if (!game.user.isGM || token.actorLink || !token.actor || !game.combat?.started || !token.combatant) return;
    leavesEncounter(token.actor, { deleted: true });
  });

  // A Master leaving a Combat Encounter "for any reason": their Duplicates cease to exist.
  Hooks.on("deleteCombatant", async combatant => {
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;
    const actor = combatant.actor;
    if (!combatant.parent?.started || !isCharacter(actor)) return;
    // Act Again's turn taken off is not its Adversary leaving: it is still in the Encounter.
    if (combatant.getFlag?.("dbu-ttrpg", "actAgain")) return;
    await leavesEncounter(actor);
    if (isMinion(actor)) return;
    await dismissDuplicates(duplicatesOf(actor));
  });

  // Limited Control: "You can only possess a single Minion during a Combat Encounter (Minion Talents increase this number)" -
  // a Minion over that, told to the GM.
  Hooks.on("createCombatant", async combatant => {
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;
    // Not an Adversary Minion's: "the various 'mooks', weak enemies that are typically used en masse" (the Adversaries page).
    if (combatant.actor?.system?.adversaryMinion && !combatant.actor?.system?.duplicate) return;
    const master = game.actors?.get(masterOf(combatant.actor));
    if (!master) return;
    const ids = new Set(minionsOf(master));
    const { minionCaps } = await import("./maneuvers.mjs");
    const caps = minionCaps(master);
    const here = new Set((combatant.parent?.combatants?.contents ?? []).map(each => each.actor)
      .filter(each => each && ids.has(each.id) && (!caps.notDefeated || !each.system?.defeated)
        // Mass Multi-Form: "These Minions do not count towards your maximum number of Minions."
        && !each.getFlag?.("dbu-ttrpg", "outsideCap")).map(each => each.id));
    const most = caps.combat;
    if (here.size > most) {
      ui.notifications.warn(`${master.name} may possess ${most} Minion${(most === 1) ? "" : "s"} in a Combat Encounter: `
        + `${here.size} of theirs are in this one.`);
    }
  });

  Hooks.on("deleteCombat", async combat => {
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;
    // What a Signature Technique that missed was still to do to its maker (a Strike again nobody made).
    await (await import("./chat.mjs")).concludeWaiting();
    // Switch to a Hero (2): "until the end of the Combat Encounter".
    await (await import("./chat.mjs")).heroSwitchEnds();

    // Read before the Combat is gone, and said after the clearing below: what is being
    // announced is that it is over, and it is not over until that has happened.
    const rounds = combat.round ?? 0;

    // A Defeat still held for an attack whose Damage nobody dealt (Final Chance's, Lifeless Weapon's): theirs now, before anything is regained.
    for (const actor of combatants(combat)) await releaseFinalChance(actor);
    // Leaving an Encounter clears what only lasted for it.
    for (const actor of combatants(combat)) await endEncounterFor(actor);
    await (await import("./vehicles.mjs")).vehicleCapacityBack();
    await (await import("./chat.mjs")).strayMoons(combat, { over: true });
    // What a Talent gave that is repaired upon leaving one, if it was destroyed (3D Scan Mode's Scouter).
    const { repairGrantedGear } = await import("./talents.mjs");
    for (const actor of combatants(combat)) {
      const repaired = await repairGrantedGear(actor);
      if (repaired.length) ui.notifications?.info(`${actor.name}: ${repaired.join(", ")} repaired, the Combat Encounter left.`);
    }
    // And every Duplicate in it, or of a Master in it, ceases to exist - From Goop (8) first: "All of your Goops die at the end
    // of the Combat Encounter. Regain Life Points equal to 1/2 of the total Life Points amongst those Goops before they died."
    const here = combatants(combat);
    for (const master of here.filter(actor => !isMinion(actor) && (actor.system.effects?.slots?.["fromGoop.goop"] === true))) {
      const goops = duplicatesOf(master).filter(minion => minion.getFlag?.("dbu-ttrpg", "minionKind") === "goop");
      const left = goops.reduce((sum, goop) => sum + Math.max(0, Number(goop.system.life?.value) || 0), 0);
      const back = Math.floor(left / 2);
      if (back) {
        const life = master.system.life ?? {};
        await master.update({ "system.life.value": Math.min(Number(life.ceiling ?? life.max) || 0, (Number(life.value) || 0) + back) });
        ui.notifications?.info(`${master.name}: From Goop - ${goops.length} Goop${(goops.length === 1) ? "" : "s"} die, ${back} Life Points back.`);
      }
    }
    await dismissDuplicates([...here.filter(actor => actor.system?.duplicate),
      ...here.filter(actor => !isMinion(actor)).flatMap(duplicatesOf)]);

    // The zones on the map opened in it (zones.mjs).
    await encounterZonesEnd(combat.id);
    await announceEncounterEnd(rounds, combat.id);
  });
}

/**
 * Follower (the rulebook's Minion Rules): "Minions skip the Act Phase of their Turn ... unless they have been targeted by the
 * Command Maneuver by their Master." Its turn begun - the Effect Phase, what happens at its start - and, not Commanded this
 * Round, ended there: the End Phase is the next turn's coming. Said to the table.
 */
function followerSkips(actor) {
  // A Fusion of Minions too: "the resultant Fusion is also a Minion" - Commanded by either of its Masters.
  if (!isMinion(actor) || commandedNow(actor) || actsFreely(actor)) return false;
  ui.notifications?.info(`${actor.name} is a Minion not Commanded this Round: its Act Phase is skipped.`);
  return true;
}

/** Whoever is leaving now (leavesEncounter), one after another. */
let leaving = Promise.resolve();

/**
 * Somebody gone from a running Combat Encounter - off the tracker, their token deleted, a Duplicate that ceases to exist: no turn of theirs comes any
 * more, so what others have on their clock is theirs to run out (durations.mjs clocksHandedOver), and whom they held by paying at the start of each
 * turn is let go (God Bind; Time Lag, Time Prison).
 */
export async function leavesEncounter(actor, { deleted = false } = {}) {
  if (!actor) return;
  // All read before the first wait: the one leaving may be no more after it.
  const handed = clocksHandedOver(actor);
  const bind = actor.getFlag?.("dbu-ttrpg", "godBind") ?? null;
  const holds = Array.from(actor.getFlag?.("dbu-ttrpg", "timeHolds") ?? []);
  // Their token gone, and the Unique Abilities on it: whom a Binding or an Internal Assault of theirs held has no row left to be let go from.
  const kept = !deleted ? [] : Array.from(actor.items ?? []).filter(item => item.system?.unique?.applied && item.system.unique.boundUuid
    && (item.system.unique.binds || item.system.unique.debilitates)).map(item => ({ itemId: item.id, targetUuid: item.system.unique.boundUuid,
    mark: item.system.unique.binds ? "boundBy" : "debilitatedBy" }));
  if (!handed.size && !bind && !holds.length && !kept.length) return;
  if (!deleted) {
    await actor.update({ "system.timed": (actor.system.timed ?? []).filter(entry => !entry.on || (entry.on === actor.uuid)),
      "flags.dbu-ttrpg.godBind": null, "flags.dbu-ttrpg.timeHolds": [] });
  }
  // One leaving at a time: two who kept clocks on the same character, their tokens deleted together, wrote over each other.
  leaving = leaving.catch(() => null).then(async () => {
    for (const [uuid, clocks] of handed) {
      const other = fromUuidSync(uuid);
      if (other) await other.update({ "system.timed": [...(other.system.timed ?? []), ...clocks] });
    }
    const { stillHeldBy } = await import("./conditions.mjs");
    for (const { itemId, targetUuid, mark } of kept) {
      const freed = fromUuidSync(targetUuid);
      const own = holdBy(freed, mark, actor.uuid, itemId);
      if (!own) continue;
      const others = holdersWithout(freed, mark, actor.uuid, itemId);
      await freed.update({ [`flags.dbu-ttrpg.${mark}`]: others });
      const given = (mark === "boundBy") ? [own.condition, ...(own.web ? ["guard-down"] : [])] : ["debilitated", "impediment", "staggered"];
      for (const key of given) {
        const still = (mark === "boundBy") ? others.some(each => (each.condition === key) || ((key === "guard-down") && each.web)) : others.length > 0;
        if (!still && !await stillHeldBy(freed, key, (mark === "boundBy") ? "binding" : "debilitate")) await setCondition(freed, key, 0);
      }
    }
    const bound = fromUuidSync(bind?.targetUuid ?? "");
    if (holdBy(bound, "godBoundBy", actor.uuid)) {
      const others = holdersWithout(bound, "godBoundBy", actor.uuid);
      await bound.update({ "flags.dbu-ttrpg.godBoundBy": others });
      if (!others.length && !await stillHeldBy(bound, "pinned", "godBind")) await setCondition(bound, "pinned", 0);
    }
    const { endTimeHold } = await import("./chat.mjs");
    for (const hold of holds) await endTimeHold(actor, hold, fromUuidSync(hold.uuid ?? ""));
  });
  return leaving;
}

/** The Majin-Dama Will of Nine Lives (2) put aside, Active again. */
async function nineLivesDamaBack(actor) {
  const putAside = actor.getFlag?.("dbu-ttrpg", "nineLivesDama");
  if (!putAside) return;
  await actor.unsetFlag("dbu-ttrpg", "nineLivesDama");
  const back = putAside.map(id => actor.items.get(id)).filter(Boolean).map(item => ({ _id: item.id, "system.equipped": true }));
  if (back.length) await actor.updateEmbeddedDocuments("Item", back);
}

/**
 * One character's Combat Encounter, ended: everything that lasted only for it cleared, and what its end gives done - the
 * Combat deleted from the tracker, or the sheet's New encounter for a table playing without one (the user's: a penalty
 * "for the remainder of the Combat Encounter" - Arrogant Declaration's - outlived that button).
 */
export async function endEncounterFor(actor) {
  // Will of Nine Lives (2)'s Majin-Dama: no next turn to wait for.
  await nineLivesDamaBack(actor);
  // "Adversaries lose all remaining Karma Points at the end of each Combat Encounter" - and what was its Rounds' with them.
  if (isAdversary(actor)) await actor.update(adversaryEncounterEnd());
  // Temporary Awakenings (transformations.mjs): a Level 2's Stacks gone; a Level 1's the ARC's to keep or end on its row.
  await (await import("./transformations.mjs")).endTemporaryAwakenings(actor);
  // A False Moon stands no longer than the Combat Encounter it was made in - Lasting Moon's included.
  const { falseMoonGone } = await import("./chat.mjs");
  for (const item of Array.from(actor.items ?? []).filter(each => each.system?.unique?.fakeMoon)) {
    await falseMoonGone(actor, item);
  }
  // Counter Jury-rigging (2)'s Quality, with the Round it was for - and a Shifting Buddy's Weapon.
  await (await import("./chat.mjs")).juryRigEnds(actor);
  const shifted = Array.from(actor.items ?? []).filter(item => item.system?.crafted?.fromBuddy).map(item => item.id);
  if (shifted.length) await actor.deleteEmbeddedDocuments("Item", shifted);
  // DNA Absorption (2)'s stacks of Absorption.
  await (await import("./chat.mjs")).dnaStacksEnd(actor);
  // The Hunger a Snack took off, back: "until the end of the Combat Encounter".
  const fed = Math.max(0, Number(actor.getFlag?.("dbu-ttrpg", "snackHunger")) || 0);
  if (fed) {
    const { setCondition } = await import("./conditions.mjs");
    await actor.unsetFlag("dbu-ttrpg", "snackHunger");
    await setCondition(actor, "hunger", (Number(actor.system.conditions?.hunger) || 0) + fed);
  }
  // From the Stars (4)'s: "for the remainder of the Combat Encounter".
  if ((Number(actor.system.conditions?.["from-the-stars-mark"]) || 0) > 0) {
    const { setCondition } = await import("./conditions.mjs");
    await setCondition(actor, "from-the-stars-mark", 0);
  }
  // Merged Tuffle (1)'s, with the Encounter.
  if ((Number(actor.system.conditions?.["merged-tuffle-mark"]) || 0) > 0) {
    const { setCondition } = await import("./conditions.mjs");
    await setCondition(actor, "merged-tuffle-mark", 0);
  }
  // And the Fused Characters' Apparel it forwent for it, worn again (fusion-traits.mjs mergedTuffleForgo).
  const forgone = Array.from(actor.items ?? []).filter(item => item.flags?.["dbu-ttrpg"]?.mergedTuffleLayer);
  if (forgone.length) {
    await actor.updateEmbeddedDocuments("Item", forgone.map(item => ({ _id: item.id, "system.equipped": true,
      "system.layer": item.flags["dbu-ttrpg"].mergedTuffleLayer, "flags.dbu-ttrpg.mergedTuffleLayer": "" })));
  }
  // All-Out Start (2)'s, with the Encounter.
  if (actor.getFlag?.("dbu-ttrpg", "allOutUntil")) {
    const { setCondition } = await import("./conditions.mjs");
    if ((Number(actor.system.conditions?.["all-out-mark"]) || 0) > 0) await setCondition(actor, "all-out-mark", 0);
    await actor.unsetFlag("dbu-ttrpg", "allOutUntil");
  }
  // Instant Craft (2)'s: "It is destroyed at the end of the Combat Encounter."
  const instant = Array.from(actor.items ?? []).filter(item => item.getFlag?.("dbu-ttrpg", "instantCraft")).map(item => item.id);
  if (instant.length) await actor.deleteEmbeddedDocuments("Item", instant);
  // Finish Sign: its Finisher stacks are a Resource and end with the Encounter - and what they were for with them.
  for (const item of Array.from(actor.items ?? []).filter(each => each.system?.unique?.finishTechnique)) {
    await item.update({ "system.unique.finishTechnique": "" });
  }
  // The Fusion of Ki, with the Encounter its Linked Characters were for: left by both, half the Linked Ki Points each (fusion-of-ki.mjs) -
  // before the Instant Recovery below reads the Ki Points.
  if (actor.getFlag?.("dbu-ttrpg", "fusionOfKi")) await (await import("./chat.mjs")).requestKiFusion("end", actor.uuid);
  // Instant Recovery (Damage & Recovery): "After you have overcome a Combat Encounter ... regain 1/10th of your Maximum Life
  // Points and Ki Point Pool" - rounded down.
  const lifeNow = Number(actor.system.life?.value) || 0;
  const lifeMax = Number(actor.system.life?.max) || 0;
  const kiNow = Number(actor.system.ki?.value) || 0;
  const kiMax = Number(actor.system.ki?.max) || 0;
  if (actor.getFlag?.("dbu-ttrpg", "defeatSettled")) await actor.unsetFlag("dbu-ttrpg", "defeatSettled");
  await outOfGrapple(actor);
  // Whom they held by paying at the start of each of their turns: no turns more (God Bind; Time Lag, Time Prison).
  const { godBindRelease, releaseTimeHolds } = await import("./chat.mjs");
  await godBindRelease(actor, { said: false });
  await releaseTimeHolds(actor);
  await actor.update({
    // The last Combat Round's counts, over with it: its Diminishing Offense and Defense stood on the sheet's rolls after.
    "system.attacksThisRound": 0,
    "system.absoluteAttacksThisRound": 0,
    "system.diminishingDefense": 0,
    "system.capacity.spent": 0,
    "system.life.value": Math.max(lifeNow, Math.min(lifeMax, lifeNow + Math.floor(lifeMax / 10))),
    "system.ki.value": Math.max(kiNow, Math.min(kiMax, kiNow + Math.floor(kiMax / 10))),
    "system.talentUses.encounter": [],
    "system.armedTalents": [],
    "system.usedManeuvers": [],
    "system.resources": replaceObject(keptResources(actor.system.resources)),
    // Wild Child's access to its Pseudo-Bestial Traits, with it.
    ...unset("flags.dbu-ttrpg.pseudoAccess"),
    // The Metamoran Fusion Dance's target (fusion-dance.mjs).
    ...unset("flags.dbu-ttrpg.fusionDance"),
    // Energy Synchronize: "your Linked Character until the end of the Combat Encounter" (fusion-of-ki.mjs).
    ...unset("flags.dbu-ttrpg.kiLink"),
    "system.defeatsEscaped": 0,
    "system.momentum": { bonus: 0, reduced: 0, pending: 0 },
    // The next Encounter is a different one, and begins for them again.
    "system.enteredEncounter": false,
    // And they are Adventuring again.
    "system.adventuring": true,
    // A charge that was never thrown does not follow you out of the Encounter,
    // and neither does a hold: a Grapple is a hold in a fight, and the fight is over.
    ...NOT_CHARGING,
    ...NOT_GRAPPLING,
    "system.foresight": FORESEEN_NOTHING
    // Its Divine Ki Points as they were left: full again as the next begins, not as this one ends (the owner's, 2026-12-22).
  });
  await stopCharging(actor);
  // Every clock stops here, not only the ones counting the Encounter: a turn edge
  // that never arrives is a duration that never ends, and there are no more turns.
  await encounterEnded(actor);
  // "At the end of each Combat Encounter, your Natural Armor is fully repaired."
  await (await import("./natural-armor.mjs")).repairNaturalArmor(actor);
  // Copy Being: "you stop being a Copy if ... the Combat Encounter ends".
  if ((Number(actor.system.conditions?.["being-a-copy"]) || 0) > 0) await (await import("./conditions.mjs")).setCondition(actor, "being-a-copy", 0);
  // Minion Mark (1): a Marked Minion's mark, gone with the Encounter.
  if ((Number(actor.system.conditions?.["marked-minion"]) || 0) > 0) await setCondition(actor, "marked-minion", 0);
  // A Frozen Turn still open - its last attack never finished: time runs again with the Encounter's end.
  if (actor.getFlag?.("dbu-ttrpg", "frozenTurn")) await (await import("./chat.mjs")).endFrozenTurn(actor);
  // Quick Learner: "At the end of the Combat Encounter, you can pay the TP Cost of any Copied Technique to gain access
  // to it permanently. If you do, it stops being a Copied Technique." Asked of whoever plays them.
  // Copy Index (2): "select one Copied Technique to retain access to until the end of your next Combat Encounter" - one,
  // offered beside the rest till it is taken.
  let retainOpen = actor.system?.effects?.slots?.["copyIndex.retain"] === true;
  for (const item of Array.from(actor.items ?? []).filter(each => each.getFlag?.("dbu-ttrpg", "copied"))) {
    const { askPlayerChoice } = await import("./chat.mjs");
    const kept = await askPlayerChoice(actor, `${actor.name}: ${item.name}`,
      [{ value: "keep", label: "Keep it (its TP Cost yours)" },
        ...(retainOpen ? [{ value: "retain", label: "Retain it till your next Combat Encounter ends (Copy Index)" }] : []),
        { value: "lose", label: "Let it go" }]);
    if (kept === "retain") {
      retainOpen = false;
      continue;
    }
    if (kept === "keep") {
      // Advanced Learner (1): "Reduce the Technique Point Cost of any Copied Technique that would be gained at the end of a
      // Combat Encounter by 3" - a Technique's Free TP, a Unique Ability's TP change.
      const off = (actor.system?.effects?.slots?.["advancedLearner.tpOff"] === true)
        ? ((item.system?.tags ?? []).includes("uniqueAbility")
          ? { "system.unique.tpChange": (Number(item.system.unique?.tpChange) || 0) - 3 }
          : { "system.signature.freeTP": (Number(item.system.signature?.freeTP) || 0) + 3 })
        : {};
      // A Unique Ability kept: its TP Cost yours now - Free no more, nor its Advancements (copied Free, chat.mjs copyTechnique).
      const paid = (item.system?.tags ?? []).includes("uniqueAbility") ? { "system.unique.free": false,
        "system.unique.advancements": (item.system.unique?.advancements ?? []).map(entry => ({ ...entry, free: false })) } : {};
      // Whose it was, kept - Quick Thinking (2) has it count as Copied still (Neko Mimicry's (5) reads whose).
      await item.update({ name: item.name.replace(/ \(Copied\)$/, ""), "flags.dbu-ttrpg.keptCopy": item.getFlag("dbu-ttrpg", "copied"),
        ...unset("flags.dbu-ttrpg.copied"), ...paid, ...off });
    }
    else await actor.deleteEmbeddedDocuments("Item", [item.id]);
  }
  // Inherited Creativity's Technique: "for the remainder of the Combat Encounter".
  const made = Array.from(actor.items ?? []).filter(each => each.getFlag?.("dbu-ttrpg", "encounterTechnique")).map(each => each.id);
  if (made.length) await actor.deleteEmbeddedDocuments("Item", made);
  await turnTechniquesEnd(actor);
  if (actor.getFlag?.("dbu-ttrpg", "kiPastMax")) await actor.unsetFlag("dbu-ttrpg", "kiPastMax");
  await firstRoundsEnd(actor);
  await regenerateWeapons(actor);
  // Delayed's records and Imminent marks, which only lasted for the Encounter.
  const { clearDelayed, endVolleyball } = await import("./chat.mjs");
  await clearDelayed(actor);
  // And Volleyball Time!, which paused it.
  if (actor.getFlag?.("dbu-ttrpg", "volleyball")) await endVolleyball(actor, { quiet: true });
  // Last, once everything above has read its own (All-Out Start's).
  const loose = looseUses(actor, { encounter: true });
  if (Object.keys(loose).length) await actor.update(loose);
}

/**
 * The Turn State's Reset (the user's): what this character cannot take off by hand, undone - a Hype used outside of combat whose
 * clock never runs out, and the like. Its marks (the Conditions that are no Combat Condition - Manage's checklist leaves them out)
 * and its clocks, no more. Untouched (the user's): States, Combat Conditions, Actions, Resources - changed by hand - the uses spent
 * (1/Round, 1/Encounter), the Triggered/Automatic buttons, and what an Opponent left on them: Delayed's Imminent.
 */
export async function resetTurnState(actor) {
  if (!actor) return;
  const { allConditions } = await import("./conditions.mjs");
  const marks = new Set(allConditions().filter(condition => !condition.combatCondition).map(condition => condition.key));
  const conditions = Object.fromEntries(Object.entries(actor.system.conditions ?? {}).filter(([key]) => !marks.has(key)));
  await actor.update({ "system.conditions": replaceObject(conditions) });
  // Every clock of theirs stopped - one that would never have run out outside of a Combat is why this exists - and what each held taken
  // off with it: the temporary effects (the user's, 2026-11-28) - a State's level, a stack, Damage Over Time, Stat Drain.
  await allTimedEnded(actor);
  // Stat Drain is never more than temporary: gone even where nothing put it on a clock.
  if (Number(actor.system.statDrain) > 0) await actor.update({ "system.statDrain": 0 });
}

/**
 * Regenerating: "At the end of each Combat Encounter, this Weapon's Life Points are completely
 * recovered. If it was destroyed during the Combat Encounter, it is completely repaired."
 */
async function regenerateWeapons(actor) {
  // Weapon Fixer (1): "it stops being destroyed until the end of the Combat Encounter" - destroyed again, no longer in hand; its
  // (2)'s Wound gone with the Encounter.
  const fixed = Array.from(actor.items ?? []).filter(item => item.flags?.["dbu-ttrpg"]?.fixedUntil || item.flags?.["dbu-ttrpg"]?.fixerWound);
  for (const item of fixed) {
    await item.update({ ...(item.flags["dbu-ttrpg"].fixedUntil ? { "system.crafted.destroyed": true, "system.equipped": false } : {}),
      ...unset("flags.dbu-ttrpg.fixedUntil"), ...unset("flags.dbu-ttrpg.fixerWound") });
  }
  const { regenerating, sheathMending } = await import("./gear.mjs");
  const { getTrait } = await import("./effects/traits.mjs");
  // A Buddy kept from being called for the Encounter - saved with a Karma Point, or dismissed by
  // an Annoyed Zen-O - may be called again.
  const locked = Array.from(actor.items ?? []).filter(item => item.system?.buddy?.locked);
  if (locked.length) {
    await actor.updateEmbeddedDocuments("Item", locked.map(item => ({ _id: item.id, "system.buddy.locked": false })));
  }
  // The Guiding Spirit "will decide if they will continue to assist you as a Buddy at the end of
  // each Combat Encounter" - theirs to decide, and said.
  for (const item of Array.from(actor.items ?? []).filter(each => (each.system?.itemType === "buddy")
    && each.system?.buddy?.spiritUuid && !each.system?.buddy?.destroyed)) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="dbu-settled-note">${Handlebars.escapeExpression(item.system.buddy.spiritName || "The Spirit")} `
        + `decides whether to go on helping ${Handlebars.escapeExpression(actor.name)} as their `
        + `${Handlebars.escapeExpression(item.name)}. If not, it is taken off the sheet.</div>`
    });
  }
  // A Poison Vial's Drop: "A Weapon stops being Poisoned at the end of the Combat Encounter."
  const poisoned = Array.from(actor.items ?? []).filter(item => item.system?.crafted?.poisoned);
  if (poisoned.length) {
    await actor.updateEmbeddedDocuments("Item", poisoned.map(item =>
      ({ _id: item.id, "system.crafted.poisoned": false })));
  }
  // The Sheath/Holster first: a quarter back to what is put away in one, which Regenerating then
  // makes whole where it can.
  const mended = sheathMending(actor, getTrait);
  if (mended.length) {
    await actor.updateEmbeddedDocuments("Item", mended.map(({ item, lifeLost }) =>
      ({ _id: item.id, "system.crafted.lifeLost": lifeLost })));
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="dbu-settled-note">${mended.map(({ item }) => Handlebars.escapeExpression(item.name))
        .join(" and ")} regain${(mended.length === 1) ? "s" : ""} a quarter of their Life Points in their `
        + "Sheath/Holster.</div>"
    });
  }
  const whole = regenerating(Array.from(actor.items ?? []), getTrait);
  if (!whole.length) return;
  await actor.updateEmbeddedDocuments("Item", whole.map(item => ({ _id: item.id,
    "system.crafted.lifeLost": 0, "system.crafted.destroyed": false })));
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-settled-note">${whole.map(item => Handlebars.escapeExpression(item.name))
      .join(" and ")} ${(whole.length === 1) ? "is" : "are"} whole again: Regenerating.</div>`
  });
}

/**
 * A line closing the Encounter.
 *
 * Nothing in the rules happens at the end of one, so this is not a Moment and carries
 * nobody to answer it - it is a marker, so that a log scrolled back through has an end to
 * each Encounter as well as a beginning. The day something does happen there, it becomes
 * a Moment like the rest and this grows the subjects to go with it.
 */
async function announceEncounterEnd(rounds, combatId = "") {
  return announce("end-of-encounter", {
    // Which: the GM is offered to take off the Features made in it (feature-tokens.mjs).
    combatId,
    title: "End of the Combat Encounter",
    detail: rounds ? `${rounds} round${(rounds === 1) ? "" : "s"}` : "",
    subjects: []
  });
}

/**
 * The two moments around falling, which are deliberately not the same one.
 *
 * `defeated` fires *before* the defeat stands - that is the gap Undying reaches through
 * to set Life back to 1. `defeat-resolved` fires once it does, and is when you leave
 * every Transformation and State. Using one Moment for both would pull you out of a
 * Transformation on the way to a defeat that never happened.
 */
/**
 * Everyone who might answer something that happened to one character.
 *
 * The character themselves, and everyone else in the Encounter - both Moments here are
 * written so that somebody else can answer them: `defeated` says "name a character to
 * answer their defeat instead of your own", and being knocked through a Threshold is as
 * often worth something to whoever did the knocking.
 *
 * Outside an Encounter it is just the one character. There is no Initiative Order to
 * read, and announcing a defeat to a scene full of bystanders is not the same thing.
 */
function witnesses(actor) {
  const others = game.combat?.started ? combatants(game.combat) : [];
  return [...new Set([actor.uuid, ...others.map(other => other.uuid)])];
}

/**
 * Entering and leaving an Unbreathable Environment.
 *
 * "If a Character enters any Squares that are designated as the Underwater Environment,
 * they will therefore enter that Environment." There are no Squares here, so entering one
 * is the player saying they have - which is the picker on the Battlefields tab changing,
 * and that is what this watches.
 *
 * Both edges matter and they are different rules: entering arms the Check and starts the
 * drowning, leaving clears the stacks and the Condition. Nothing happens when one
 * breathable Environment becomes another.
 */
export function registerBreathHooks() {
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (!isCharacter(actor)) return;
    // The pick changing, or a mark that turns the Square into another Environment coming
    // or going - Elemental (Water) makes Underwater into Bog for a turn, and that is
    // leaving the water as surely as the player saying so.
    if ((foundry.utils.getProperty(changes, "system.battlefield.environment") === undefined)
      && (foundry.utils.getProperty(changes, "system.battlefield.breathable") === undefined)
      && (foundry.utils.getProperty(changes, "system.conditions") === undefined)) {
      return;
    }
    // Where they were standing before, which is the only way to tell entering from
    // leaving: the field holds where they are now and nothing else remembers.
    options.dbuWasUnbreathable = isUnbreathable(actor);
  });

  Hooks.on("updateActor", async (actor, changes, options) => {
    if (!isCharacter(actor)) return;
    if (options.dbuWasUnbreathable === undefined) return;
    if (!actor.isOwner) return;

    const was = options.dbuWasUnbreathable;
    const now = isUnbreathable(actor);
    if (was === now) return;

    if (now) await enteredUnbreathable(actor);
    else await leftUnbreathable(actor);
  });
}

/**
 * Putting on or taking off what lets them breathe - the Space Helmet - is entering or leaving
 * the Unbreathable Environment as surely as walking in or out of it. So an Item worn, taken
 * off, given already worn, or thrown away while worn is asked the same question the move is.
 */
export function registerWornBreathHooks() {
  const worn = (item, equipped) => (item?.type === "gear")
    && (isCharacter(item.parent)) && Boolean(equipped);

  Hooks.on("preUpdateItem", (item, changes, options) => {
    const equipped = foundry.utils.getProperty(changes, "system.equipped");
    if ((equipped === undefined) || !worn(item, true)) return;
    options.dbuWasUnbreathable = isUnbreathable(item.parent);
  });
  Hooks.on("preCreateItem", (item, data, options) => {
    if (!worn(item, foundry.utils.getProperty(data, "system.equipped"))) return;
    options.dbuWasUnbreathable = isUnbreathable(item.parent);
  });
  Hooks.on("preDeleteItem", (item, options) => {
    if (!worn(item, item.system?.equipped)) return;
    options.dbuWasUnbreathable = isUnbreathable(item.parent);
  });

  const settle = async (item, options) => {
    if (options.dbuWasUnbreathable === undefined) return;
    const actor = item.parent;
    if (!actor?.isOwner) return;
    const now = isUnbreathable(actor);
    if (options.dbuWasUnbreathable === now) return;
    if (now) await enteredUnbreathable(actor);
    else await leftUnbreathable(actor);
  };
  Hooks.on("updateItem", (item, changes, options) => settle(item, options));
  Hooks.on("createItem", (item, options) => settle(item, options));
  Hooks.on("deleteItem", (item, options) => settle(item, options));
}

/**
 * "If your Racial Life Modifier increases or reduces during a Combat Encounter, regain or lose Life Points equal to the
 * increase/decrease to your maximum Life Points. This cannot cause your Life Points to be reduced to their minimum value
 * (they will always be 1 above it through this effect)." Whatever changed it - a State, a Condition, an Item - the
 * Modifier is read before and after, and the GM's client settles the difference.
 */
export function registerRacialLifeHooks() {
  // Without what is gained "not retroactively" (Savagery's, Recolored Saibaman's): it moves no Maximum, and gives no Life Points.
  const modifierOf = actor => (Number(actor.system?.racialLifeModifier) || 0) - (Number(actor.system?.lifeModifierGained) || 0);
  const before = actor => ((isCharacter(actor)) ? modifierOf(actor) : null);
  Hooks.on("preUpdateActor", (actor, changes, options) => { options.dbuRacialLife = before(actor); });
  for (const kind of ["Create", "Update", "Delete"]) {
    Hooks.on(`pre${kind}Item`, (item, ...rest) => {
      const options = (kind === "Update") ? rest[1] : (kind === "Create") ? rest[1] : rest[0];
      if (options && item.parent) options.dbuRacialLife = before(item.parent);
    });
  }
  const settle = async (actor, options) => {
    if ((options?.dbuRacialLife === null) || (options?.dbuRacialLife === undefined)) return;
    if (!game.combat?.started || !game.users.activeGM || (game.users.activeGM !== game.user)) return;
    const change = modifierOf(actor) - options.dbuRacialLife;
    if (!change) return;
    const life = Number(actor.system.life?.value) || 0;
    // As much as the Maximum moved: a Minion's is a half or a quarter of what it would be.
    const delta = Math.trunc((change * Math.max(1, Number(actor.system.powerLevel) || 1)) / Math.max(1, Number(actor.system.lifeDivisor) || 1));
    // "1 above" the least they can be - nothing, or Survivor's below it.
    const above = (Math.min(0, Number(actor.system.life?.min) || 0)) + 1;
    const next = (delta > 0) ? life + delta : Math.max(life + delta, Math.min(life, above));
    if (next !== life) await actor.update({ "system.life.value": next });
  };
  Hooks.on("updateActor", (actor, changes, options) => settle(actor, options));
  Hooks.on("createItem", (item, options) => item.parent && settle(item.parent, options));
  Hooks.on("updateItem", (item, changes, options) => item.parent && settle(item.parent, options));
  Hooks.on("deleteItem", (item, options) => item.parent && settle(item.parent, options));
}

/**
 * What may not be regained, held where it was in an update about to be written: Life Points under Crimson Sacrifice (1)'s
 * `life.noRegain`; Life, Ki and Divine Ki Points under `regain.none` - Radiant God (4): "you cannot regain Life Points, Ki Points, or
 * Divine Ki Points until the start of your next turn". Lowering them is left alone. `changes` is changed in place (preUpdateActor).
 */
export function holdRegains(actor, changes) {
  const slots = actor?.system?.effects?.slots ?? {};
  const none = slots["regain.none"] === true;
  const held = [["system.life.value", none || (slots["life.noRegain"] === true), Number(actor.system.life?.value) || 0],
    ["system.ki.value", none, Number(actor.system.ki?.value) || 0],
    ["system.divineKi.value", none, Number(actor.system.divineKi?.value) || 0]];
  for (const [path, locked, before] of held) {
    if (!locked) continue;
    const written = foundry.utils.getProperty(changes, path);
    if ((written !== undefined) && (Number(written) > before)) foundry.utils.setProperty(changes, path, before);
  }
  return changes;
}

/** The first of the Divine Ki Points spent or written, full till then (actor-character.mjs): from here what is kept is what is left. */
export function divineKiTouched(actor, changes) {
  if (foundry.utils.getProperty(changes, "system.divineKi.value") === undefined) return changes;
  if (actor.system?.divineKi?.filled || (foundry.utils.getProperty(changes, "system.divineKi.filled") !== undefined)) return changes;
  // The sheet's field sent with another's change, as it stands: nothing spent.
  if (Number(foundry.utils.getProperty(changes, "system.divineKi.value")) !== Number(actor.system?.divineKi?.value)) {
    foundry.utils.setProperty(changes, "system.divineKi.filled", game.combat?.id ?? "outside");
  }
  return changes;
}

export function registerDefeatHooks() {
  Hooks.on("preUpdateActor", (actor, changes) => {
    if (isCharacter(actor)) divineKiTouched(actor, changes);
  });
  // Time Prison: free of Pinned, out of the Cage of Time - its Guard Down with it (chat.mjs escapeTimeHolds). By the GM, who may change both.
  Hooks.on("updateActor", async (actor, changes) => {
    if (!isCharacter(actor) || !game.users.activeGM || (game.users.activeGM !== game.user)) return;
    if (!foundry.utils.hasProperty(changes, "system.conditions") || ((Number(actor.system.conditions?.pinned) || 0) > 0)) return;
    await (await import("./chat.mjs")).escapeTimeHolds(actor);
  });
  // Crimson Sacrifice (1): "You cannot regain Life Points" - no write raises them while it applies; a Defeat stood up from by force
  // (dbuForceUp) and what ignores it (dbuRegainAnyway - Scarlet Multiplier's) aside.
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (!isCharacter(actor) || options.dbuForceUp || options.dbuRegainAnyway) return;
    holdRegains(actor, changes);
  });
  // Protector of the Dragon Ball (6): "While you have an Integrated Dragon Ball, increase the amount of Ki Points you regain from all sources
  // by 1/2" - half of what is regained more, rounded down, in the same write.
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if ((!isCharacter(actor)) || options.dbuKiRaw || (actor.system.effects?.slots?.["tamagami.kiHalf"] !== true)) return;
    const written = foundry.utils.getProperty(changes, "system.ki.value");
    if (written === undefined) return;
    const before = Number(actor.system.ki?.value) || 0;
    const held = Array.from(actor.items ?? []).some(item => (item.type === "gear") && (item.system?.gearId === "dragon-ball") && item.system?.integrated);
    if (!held || !(Number(written) > before)) return;
    foundry.utils.setProperty(changes, "system.ki.value",
      Math.min(Number(actor.system.ki?.ceiling ?? actor.system.ki?.max) || 0, Number(written) + Math.floor((Number(written) - before) / 2)));
  });

  // Characters whose Undying State a change of Life Points is taking away right now: that change says their Defeat, not the State's leaving.
  const collapsing = new Set();
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (!isCharacter(actor)) return;
    const life = foundry.utils.getProperty(changes, "system.life.value") !== undefined;
    // And a State's leaving, which may be a Defeat with no Life Points written: Undying forbade it (Undying (1)). While an Encounter runs -
    // the end of one takes States off too, and nobody is Defeated in it any more.
    if (!life && !(game.combat?.started && foundry.utils.hasProperty(changes, "system.states"))) return;
    options.dbuWasDefeated = actor.system.defeated;
    options.dbuWasUndying = (Number(actor.system.states?.undying) || 0) > 0;
    if (!life) return;
    // Will to Survive (Damage & Recovery): "If you are Defeated and one of you or your Ally's effects causes you to regain Life
    // Points, you immediately stop being Defeated. You can only apply Will to Survive once per Combat Encounter." A Defeat that
    // stands (not one still being answered): the first time, up; after it, the Life held where it was - and said.
    const min = Number(actor.system.life?.min) || 0;
    const next = Number(foundry.utils.getProperty(changes, "system.life.value"));
    // Lifted by hand (the sheet's Defeated toggle): neither held nor counted.
    if (game.combat?.started && actor.system.defeated && actor.getFlag?.("dbu-ttrpg", "defeatSettled") && (next > min)
      && !options.dbuForceUp) {
      if ((Number(actor.system.defeatsEscaped) || 0) >= 1) {
        if ("system.life.value" in changes) changes["system.life.value"] = actor.system.life.value;
        else foundry.utils.setProperty(changes, "system.life.value", actor.system.life.value);
        ui.notifications.warn(`${actor.name} stays Defeated: Will to Survive has been applied already this Combat Encounter.`);
      }
      else foundry.utils.setProperty(changes, "system.defeatsEscaped", (Number(actor.system.defeatsEscaped) || 0) + 1);
    }
    // Vampire (5): what the Life Points were - whether they were regained is read once they are written (below).
    options.dbuLifeBefore = Number(actor.system.life?.value) || 0;
    // Where they stood before the Life changed. A Health Threshold is derived from Life,
    // so crossing one leaves no record of its own - the only way to know it happened is
    // to have looked just before.
    options.dbuThreshold = actor.system.threshold.key;
  });

  // Vampire (5): "If you would regain Life Points, except through a Surge, increase the amount of Life Points regained by your
  // Surgency" - asked of whoever plays them, by the client that wrote it, once a Round; taken, as much more.
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if ((!isCharacter(actor)) || (userId !== game.user.id) || options.dbuSurge || options.dbuVampire) return;
    if ((options.dbuLifeBefore === undefined) || !game.combat?.started) return;
    if (actor.system.effects?.slots?.["vampire.feed"] !== true) return;
    const now = Number(actor.system.life?.value) || 0;
    const more = Number(actor.system.surgency) || 0;
    const round = `${game.combat.id}:${game.combat.round ?? 0}`;
    if ((now <= options.dbuLifeBefore) || (more <= 0) || (actor.getFlag?.("dbu-ttrpg", "vampireRound") === round)) return;
    const max = Number(actor.system.life?.max) || 0;
    if (now >= max) return;
    const { askPlayerChoice } = await import("./chat.mjs");
    if ((await askPlayerChoice(actor, `${actor.name}: Vampire - ${now - options.dbuLifeBefore} Life Points regained`,
      [{ value: "yes", label: `${more} more - your Surgency (once a Round)` }, { value: "no", label: "Not now" }])) !== "yes") return;
    await actor.update({ "system.life.value": Math.min(max, (Number(actor.system.life?.value) || 0) + more),
      "flags.dbu-ttrpg.vampireRound": round }, { dbuVampire: true });
  });

  // Switch to a Hero's Avatar: "Your Avatar shares the current value of their Life Points, Ki Points, and Capacity with you (and
  // vice-versa)" - each written to the other, by the GM.
  Hooks.on("updateActor", async (actor, changes, options) => {
    if ((!isCharacter(actor)) || options.dbuMirror || !game.users.activeGM || (game.users.activeGM !== game.user)) return;
    const paths = ["system.life.value", "system.ki.value", "system.capacity.spent"].filter(path => foundry.utils.getProperty(changes, path) !== undefined);
    if (!paths.length) return;
    const { heroAvatarOf } = await import("./chat.mjs");
    const partner = heroAvatarOf(actor) ?? Array.from(game.actors ?? []).find(each => heroAvatarOf(each)?.id === actor.id);
    if (!partner || (partner.id === actor.id)) return;
    const most = { "system.life.value": partner.system.life?.max, "system.ki.value": partner.system.ki?.max };
    await partner.update(Object.fromEntries(paths.map(path => [path,
      Math.min(Number(most[path] ?? Infinity), Number(foundry.utils.getProperty(actor, path)) || 0)])),
      // A copy, not a gain: nothing that answers Life or Ki regained answers it (Vampire, Protector of the Dragon Ball).
      { dbuMirror: true, dbuKiRaw: true, dbuSurge: true, dbuVampire: true });
  });

  const lifeChanged = async (actor, options) => {
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;

    // Undead Survival (5): "Leave the Undying State if your current Life Points reaches a negative value that equals or exceeds 1/2
    // (rounded up) of your Maximum Life Points" - and so Defeated (Undying (1)).
    if ((actor.system.effects?.slots?.["undead.collapse"] === true) && ((Number(actor.system.states?.undying) || 0) > 0)
      && ((Number(actor.system.life?.value) || 0) <= -Math.ceil((Number(actor.system.life?.max) || 0) / 2))) {
      const { leaveState } = await import("./effects/moments-runtime.mjs");
      collapsing.add(actor.uuid);
      try { await leaveState(actor, "undying"); }
      finally { collapsing.delete(actor.uuid); }
    }
    // Undying (1): "If your Life Points are in a negative value when you leave this State, you are immediately Defeated. No effects can
    // prevent you from being Defeated from this effect." As written on them: out of the State they read as no less than the minimum.
    const undyingOver = Boolean(options.dbuUndyingOver) || (Boolean(options.dbuWasUndying) && !((Number(actor.system.states?.undying) || 0) > 0)
      && ((Number(actor._source?.system?.life?.value) || 0) < 0));
    // A minimum below nothing (Survivor's) would leave them standing: to it.
    if (undyingOver && !actor.system.defeated) {
      await actor.update({ "system.life.value": Number(actor.system.life?.min) || 0 }, { dbuUndyingOver: true });
      return;
    }

    // `dbuKnockedAs`: their own effect, answered by their own alone as if that Opponent's attack had (Cycle of Pain and Power (4)).
    await announceThreshold(actor, options.dbuThreshold, options.dbuKnockedBy || options.dbuKnockedAs, Boolean(options.dbuKnockedPinpoint),
      Boolean(options.dbuKnockedCritical), options.dbuKnockedProfiles ?? [], Boolean(options.dbuKnockedWoundCritical),
      Boolean(options.dbuKnockerDenied), Boolean(!options.dbuKnockedBy && options.dbuKnockedAs), options.dbuKnockedHow ?? {});

    const was = options.dbuWasDefeated;
    const now = actor.system.defeated;
    if (was === now) return;

    // Protector of the Dragon Ball (9): "If you possess an Integrated Dragon Ball, it stops being Integrated and is placed on a Square
    // adjacent to you" - Honorbound (3) asked first, where an Opponent's attack did it.
    if (now) await (await import("./chat.mjs")).tamagamiDefeat(actor, options.dbuKnockedBy ?? "");

    // Not yet where their Defeat is held till their attack is concluded: told as it begins (releaseFinalChance).
    if (now && !options.dbuDefeatHeld) await tellDefeat(actor, options.dbuKnockedBy ?? "");

    // Defeated by an Opponent's Attacking Maneuver: for its maker, what answers having done it (Lock On's 2nd).
    if (now && options.dbuKnockedBy) {
      const knocker = fromUuidSync(options.dbuKnockedBy);
      // An Opponent's - an Ally Defeated is not "an Opponent" Defeated (allies.mjs).
      if (knocker && (knocker.uuid !== actor.uuid) && areOpponents(knocker, actor)) {
        const { offerTriggers } = await import("./chat.mjs");
        const critical = Boolean(options.dbuKnockedCritical);
        await offerTriggers(knocker, "defeat-opponent", { ...(options.dbuKnockedHow ?? {}), defeatedUuid: actor.uuid, critical });
        await fireMoment(knocker, "defeat-opponent", { ...(options.dbuKnockedHow ?? {}), defeatedUuid: actor.uuid, critical });
        // Genetic Focus: Arcosian (5): asked, once an Encounter.
        await (await import("./chat.mjs")).focusArcosianSurge(knocker);
      }
    }

    if (!now) {
      // Healed back above zero. Nothing to announce: the sheet already shows it - Will to Survive counted as it was written.
      if (actor.getFlag?.("dbu-ttrpg", "defeatSettled")) await actor.unsetFlag("dbu-ttrpg", "defeatSettled");
      // Up again, whatever did it: what answers that. Not put back as it was (a roll made again), nor where the Defeat had not come yet.
      if (game.combat?.started && !options.dbuUndone && !options.dbuMirror && !actor.getFlag?.("dbu-ttrpg", "finalChance")) {
        await (await import("./chat.mjs")).answerFor(actor, "defeat-ended", {});
      }
      return;
    }

    // Final Chance: "You are not Defeated until after this Attacking Maneuver would be completed."
    // Held back here and begun when it is.
    if (options.dbuDefeatHeld) return;

    if (undyingOver) return beginDefeat(actor, { silenced: true, final: true, knockedBy: options.dbuKnockedBy ?? "", silencedBy: "Undying" });
    return beginDefeat(actor, { silenced: Boolean(options.dbuSilenced), knockedBy: options.dbuKnockedBy ?? "",
      silencedBy: (typeof options.dbuSilenced === "string") ? options.dbuSilenced : "" });
  };
  Hooks.on("updateActor", (actor, changes, options) => {
    if (!isCharacter(actor)) return;
    if ((options.dbuWasDefeated === undefined) || (collapsing.has(actor.uuid) && !foundry.utils.hasProperty(changes, "system.life.value"))) return;
    const running = Promise.all([defeatsRunning.get(actor.uuid), lifeChanged(actor, options)]).finally(() => {
      if (defeatsRunning.get(actor.uuid) === running) defeatsRunning.delete(actor.uuid);
    });
    defeatsRunning.set(actor.uuid, running);
    return running;
  });
}

/** Somebody Defeated: what others have that answers it. */
async function tellDefeat(actor, knockedBy = "") {
  // Tuffle Superiority (4): "You immediately leave the Surging State that you entered through this effect if your Inferior is
  // Defeated."
  const { leaveState } = await import("./effects/moments-runtime.mjs");
  for (const token of (canvas?.tokens?.placeables ?? [])) {
    const other = token.actor;
    if (!other?.isOwner || (other.getFlag?.("dbu-ttrpg", "inferiorSurging") !== actor.uuid)) continue;
    await other.unsetFlag("dbu-ttrpg", "inferiorSurging");
    if ((Number(other.system?.states?.surging) || 0) > 0) await leaveState(other, "surging");
  }

  // An Ally of theirs Defeated: for each of their Allies on the scene, what answers it (Battle Tension's) - a Minion's too, for what
  // does not except Minions (From the Stars', Tuffle-Raised's); what does asks `defeatedMinion`.
  const { offerTriggers } = await import("./chat.mjs");
  const allies = new Map((canvas?.tokens?.placeables ?? [])
    .filter(token => token.actor && (token.actor.uuid !== actor.uuid) && areAllies(token.actor, actor)
      && !token.actor.system?.defeated)
    .map(token => [token.actor.uuid, token.actor]));
  // Whether it is their first Defeat this Combat Encounter - Need for Revenge (1)'s.
  const encounter = game.combat?.id ?? "";
  const defeatedFirst = !encounter || (actor.getFlag?.("dbu-ttrpg", "defeatedEncounter") !== encounter);
  if (encounter && defeatedFirst) await actor.setFlag("dbu-ttrpg", "defeatedEncounter", encounter);
  for (const ally of allies.values()) {
    // And whose Attacking Maneuver did it - Tuffle-Raised (2)'s.
    const by = { defeatedUuid: actor.uuid, defeatedFirst, knockerUuid: knockedBy };
    // With no GM connected, on a client that may not write them: nothing of theirs - and the Defeat goes on.
    if (!ally.isOwner) continue;
    await offerTriggers(ally, "ally-defeated", by);
    await fireMoment(ally, "ally-defeated", by);
  }
}

/**
 * A character at nothing, being Defeated: what may still catch them, and the announcement.
 *
 * `silenced` is Complete Annihilation's: "If an Opponent is Defeated by this Attacking Maneuver,
 * they cannot activate any effects with the Triggered/Defeated Keyword" - so nothing is offered. `final`: nor anything else that
 * would prevent it (Undying (1)).
 */
export async function beginDefeat(actor, { silenced = false, final = false, knockedBy = "", silencedBy = "" } = {}) {
  {
    // "You Can't Die...!" (a Desperation Effect): Defeated by an Attacking Maneuver - a Defeated Ally's Karma, their Life 1.
    if (knockedBy && !final && await (await import("./desperation.mjs")).youCantDie(actor)) return;
    // Something may still catch them. Whatever answers this writes Life Points, and
    // the character is re-derived before the second Moment is even considered.
    if (!silenced) await fireMoment(actor, "defeated", { damage: 0 });
    // Time Lag: "If you ... are Defeated, that Lagged Opponent stops being Lagged."
    if (actor.system.defeated) await (await import("./chat.mjs")).releaseTimeHolds(actor, { onFail: true });
    if (!actor.system.defeated) {
      // The rescue counts against the one allowed per Encounter.
      await actor.update({ "system.defeatsEscaped": (actor.system.defeatsEscaped ?? 0) + 1 });
      // Genetic Zenkai (2): a Triggered/Defeated effect used, and not Defeated after it.
      if (!silenced) await (await import("./chat.mjs")).answerFor(actor, "defeat-escaped", {});
      return;
    }

    // Whether anything is still coming decides what the card says, and whether the
    // defeat waits for it. Nothing to wait for is the common case, and then it is
    // settled here and announced as settled - a card saying "incoming defeat" that
    // nobody can answer is a step the table has to click past for no reason.
    const who = witnesses(actor);
    // Silenced, still Lion's Heart's kind - not the Keyword's (the user's).
    const pending = final ? false : silenced ? await anybodyAnswers("lethal-only", [actor.uuid], actor.uuid)
      : await anybodyAnswers("defeated", who, actor.uuid);

    if (!pending) {
      // Settled: every Transformation and State left; Will to Survive from here on (registerDefeatHooks).
      await (await import("./conditions.mjs")).leaveAllOnDefeat(actor);
      await actor.setFlag("dbu-ttrpg", "defeatSettled", true);
      // Duplicated Items: a Duplicate's Apparel, Accessories and Weapons destroyed with its Defeat.
      await (await import("./minion-make.mjs")).destroyDuplicatedItems(actor);
      await fireMoment(actor, "defeat-resolved");
      // Copy Being: "you stop being a Copy if you are Defeated".
      if ((Number(actor.system.conditions?.["being-a-copy"]) || 0) > 0) await (await import("./conditions.mjs")).setCondition(actor, "being-a-copy", 0);
      // Petrification's Slowed, from this character's uses of it, gone with their Defeat.
      const { petrifierDefeated, endShapeshift } = await import("./chat.mjs");
      await petrifierDefeated(actor);
      // Shapeshift: "If you are Defeated ... immediately stop applying the effects".
      await endShapeshift(actor, "Defeated");
    }

    await announce("defeated", {
      title: pending ? `${actor.name} - incoming defeat` : `${actor.name} is Defeated`,
      // Who did it, whose intent it is to declare (Death or KO) - an attack's maker.
      knockedBy,
      subjectUuid: actor.uuid,
      subjectName: actor.name,
      subjects: who,
      pending,
      // Complete Annihilation's: nothing may answer it, whatever is held.
      ...(silenced ? { silenced: true } : {}),
      detail: pending
        ? "Not settled yet - something here can still answer it."
        : (silenced ? `${silencedBy || "Complete Annihilation"}: no Triggered/Defeated effect can answer it.` : "")
    });
  }
}

/**
 * Final Chance's held Defeat, once its attack is done - or at the end of the user's turn at the
 * latest. Nothing if they were brought back above nothing in the meantime.
 */
export async function releaseFinalChance(actor) {
  if (!actor?.getFlag?.("dbu-ttrpg", "finalChance")) return;
  await actor.unsetFlag("dbu-ttrpg", "finalChance");
  if (!actor.system.defeated) return;
  await tellDefeat(actor);
  await beginDefeat(actor);
}

/**
 * Announce a Health Threshold somebody has been knocked through.
 *
 * Nothing fired this Moment before, and nothing announced it: the Threshold is derived
 * from Life Points, so crossing one left no trace and the Steadfast Check it calls for
 * was something a player had to notice on their own sheet.
 *
 * Only downward. Healing back up through a Threshold is not being knocked through one,
 * and it clears the Checks recorded below by itself.
 */
async function announceThreshold(actor, before, knockedBy = "", pinpoint = false, critical = false, profiles = [], woundCritical = false,
                                  knockerDenied = false, ownOnly = false, how = {}) {
  if (!before) return;

  const { THRESHOLDS } = DBUCharacterData;
  const keys = Object.keys(THRESHOLDS);
  const now = actor.system.threshold.key;
  if (keys.indexOf(now) <= keys.indexOf(before)) return;

  // "...and each time you are knocked through a Health Threshold, you lose a stack of
  // Held Breath." Here rather than in breath.mjs's own hook, because this is the one place
  // in the system that knows a Threshold was crossed downward: it is derived from Life
  // Points and leaves no record of its own.
  // Two passed at once are two of them (the owner's, 2026-12-27) - a Minion's one line, one.
  await loseBreath(actor, "knocked through a Health Threshold", typicalMinion(actor) ? 1 : keys.indexOf(now) - keys.indexOf(before));

  // Power Duel's Shaken, on whoever lost to this character: "for the remainder of the Combat Encounter
  // or until you are knocked through a Health Threshold (whichever happens first)". Swept by the GM's
  // client, as the other `until` clocks are.
  if (game.users?.activeGM === game.user) {
    const scene = (canvas?.tokens?.placeables ?? []).map(token => token.actor).filter(Boolean);
    for (const other of new Map(scene.map(entry => [entry.uuid, entry])).values()) {
      await endedBy(other, `threshold:${actor.uuid}`);
    }
  }

  // The Moment says it "fires after the Maneuver that pushed you through finishes",
  // and this is that: Life Points are written when the Damage is applied, which is the
  // last step of the Maneuver and a deliberate one.
  // An Ally of theirs knocked through: for each of their Allies on the scene, what answers it (Pieces of the Hive's).
  {
    const { offerTriggers } = await import("./chat.mjs");
    const allies = new Map((canvas?.tokens?.placeables ?? [])
      .filter(token => token.actor && (token.actor.uuid !== actor.uuid) && !token.actor.system?.defeated
        // Or anyone, for one whose Opponents count as Allies for the Arlians' Traits (Caste Combat's Rook).
        && (areAllies(token.actor, actor) || opponentsCountAsAllies(token.actor)))
      .map(token => [token.actor.uuid, token.actor]));
    for (const ally of allies.values()) {
      await offerTriggers(ally, "ally-knocked", { knockedUuid: actor.uuid });
      await fireMoment(ally, "ally-knocked", { knockedUuid: actor.uuid });
    }
  }
  // Fight or Flight (2): who knocked them through this one - "you instead gain the Shaken Combat Condition against them".
  if (actor.system.effects?.slots?.["fightOrFlight.steadfast"] === true) {
    await actor.setFlag("dbu-ttrpg", "fightOrFlightKnock", { threshold: now, by: knockedBy ?? "" });
  }
  // And where from - "[Triggered/Injured]" asks for the Injured one crossed (From the Stars', knockedThrough).
  await fireMoment(actor, "threshold", { threshold: now, from: before, knockerUuid: knockedBy });
  // Konatsian Genes (6): asked, once an Encounter.
  await (await import("./chat.mjs")).konatsianSuperior(actor);
  // And for whoever knocked them through - an Opponent's Attacking Maneuver's Damage: Inherited Aggression's Battle Born.
  const knocker = (knockedBy && !ownOnly) ? fromUuidSync(knockedBy) : null;
  if (knocker && (knocker.uuid !== actor.uuid)) {
    const { offerTriggers } = await import("./chat.mjs");
    // Pain Resistant (2): "they cannot trigger any of their effects that trigger when you are knocked through" - the knocker's
    // own skipped, every other's asked as ever.
    // And "an Opponent" knocked through, not an Ally (allies.mjs).
    const theirs = !knockerDenied && areOpponents(knocker, actor);
    // Who was knocked through - Burning Hatred's Enemy.
    // And whether a Called Shot or an attack through the Exploit did it - Scarlet Spotter's.
    // And whether its Strike was a Critical Result - Critical Point's.
    // And whether its Wound Roll was, and which Threshold - Critical Wound's.
    if (theirs) await offerTriggers(knocker, "knock-through", { ...how, knockedUuid: actor.uuid, pinpoint, critical, profiles, woundCritical, threshold: now });
    // Parasitic Biology (5): this Round's Inferior of theirs - kept on them till its Steadfast Check is made (chat.mjs).
    const inferior = knocker.getFlag?.("dbu-ttrpg", "inferior");
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if (theirs && (knocker.system?.effects?.slots?.["parasite.drain"] === true) && (inferior?.uuid === actor.uuid) && (inferior.round === round)) {
      await actor.setFlag("dbu-ttrpg", "parasiteKnock", { by: knocker.uuid, threshold: now, round });
    }
    if (theirs) await fireMoment(knocker, "knock-through", { ...how, knockedUuid: actor.uuid, pinpoint, critical, profiles, woundCritical, threshold: now });
    // Genetic Focus: Arcosian (5): asked, once an Encounter.
    if (theirs) await (await import("./chat.mjs")).focusArcosianSurge(knocker);
    // Whoever answers anybody's knocking through - Wrath of the Dragon's "you or an Ally", Mental Warfare's "by an Attacking
    // Maneuver".
    const { answerFor, triggersFor } = await import("./chat.mjs");
    for (const other of new Map((canvas?.tokens?.placeables ?? []).map(token => [token.actor?.uuid, token.actor])).values()) {
      if (!other || other.system?.defeated || (!theirs && (other.uuid === knocker.uuid))
        || !triggersFor(other, ["opponent-knocked"]).length) continue;
      await answerFor(other, "opponent-knocked", { knockedUuid: actor.uuid, knockerUuid: knocker.uuid });
    }
  }

  await announce("threshold", {
    title: `${actor.name} is knocked through a Health Threshold`,
    subjectUuid: actor.uuid,
    subjectName: actor.name,
    subjects: witnesses(actor),
    detail: `${THRESHOLDS[before].label} to ${THRESHOLDS[now].label}`,
    threshold: now,
    thresholdFrom: before,
    // Who did it - what is ticked on the card answers it (Tuffle-Raised's "by an Opponent's Attacking Maneuver").
    knockedBy
  });
}

// --- Actions -------------------------------------------------------------------

/** How many Actions of one kind a character has left this round. */
/**
 * In the turn Act Again gave them: "you cannot spend any normal Actions, but you can spend your Adversary Actions as if they were Actions for
 * your Maneuvers" - so an Action is one of those, here, wherever it is counted, spent or given back.
 */
export function actingAgain(actor) {
  const now = globalThis.game?.combat?.combatant;
  return Boolean(actor?.uuid && (now?.actor?.uuid === actor.uuid) && now.getFlag?.("dbu-ttrpg", "actAgain"));
}

/** The pool an Action of that kind is spent from now: its own - Act Again's turn, the Adversary Actions'. What was spent is given back to it. */
export function actionPool(actor, kind = "standard") {
  return ((kind === "standard") && actingAgain(actor)) ? "counter" : kind;
}

export function actionsLeft(actor, kind = "standard") {
  // A Frozen Turn's: "you have 2 Actions to use during this Turn ... (you cannot use any other Actions you possess)".
  const frozen = frozenTurnOf(actor);
  if (frozen) return (kind === "standard") ? Math.max(0, Number(frozen.left) || 0) : 0;
  if ((kind === "standard") && actingAgain(actor)) kind = "counter";
  const available = actor.system.actions?.[kind] ?? 0;
  const spent = actor.system.actionsSpent?.[kind] ?? 0;
  return Math.max(0, available - spent);
}

/**
 * How many Standard Actions could become Counter Actions right now: "You can convert a Standard Action you possess into
 * a Counter Action at any point during a Combat Round" - "You cannot gain more than 6 Counter Actions in a single Combat
 * Round" - and, won at by Para Para Dance, never below the Actions it is to take ("they cannot convert any Actions into
 * Counter Actions if it would reduce their Actions to less than the amount they need to reduce").
 */
export function convertibleActions(actor) {
  if (actingAgain(actor)) return 0;
  const owed = Number(actor?.getFlag?.("dbu-ttrpg", "paraParaLoss")) || 0;
  const room = DBUCharacterData.MAX_COUNTER_ACTIONS - (Number(actor?.system?.actions?.counter) || 0);
  return Math.max(0, Math.min(actionsLeft(actor, "standard") - owed, room));
}

/** A Frozen Turn this character is taking - Time Freeze's - or null. */
export function frozenTurnOf(actor) {
  return actor?.getFlag?.("dbu-ttrpg", "frozenTurn") ?? null;
}

/**
 * Whose Frozen Turn holds this character, or null: another's, and not one with Time Freeze of their own - "You are not
 * affected by the usual rules during another Character's Frozen Turn".
 */
export function frozenBy(actor) {
  if (!actor || Array.from(actor.items ?? []).some(item => (item.type === "maneuver") && item.system?.unique?.timeFreeze)) return null;
  return (globalThis.game?.combat?.combatants ?? []).map(entry => entry.actor)
    .find(other => other && (other.uuid !== actor.uuid) && frozenTurnOf(other)) ?? null;
}

/** Actions of a kind within reach: Counter Actions left, and the Standard ones that could become them. */
export function actionsWithin(actor, kind = "standard") {
  return actionsLeft(actor, kind) + ((kind === "counter") ? convertibleActions(actor) : 0);
}

/** Shinjin Genes (6), open to them: "Spend 2 Adaptation Points to use a Counter Maneuver without spending the Action Cost", once a Round. */
export function counterSpared(actor) {
  return Boolean(globalThis.game?.combat?.started) && (actor?.system?.effects?.slots?.["shinjinGenes.counter"] === true)
    && ((Number(actor.system.resources?.adaptation?.stacks) || 0) >= 2)
    && (actor.getFlag?.("dbu-ttrpg", "shinjinCounterRound") !== `${game.combat.id ?? "none"}:${game.combat.round ?? 0}`);
}

/** The Counter Actions there are for a Counter Maneuver: what is left, what may be converted, and one more where its cost may be spared. */
export function counterWithin(actor) {
  return actionsWithin(actor, "counter") + (counterSpared(actor) ? 1 : 0);
}

/** Standard Actions into Counter Actions: one spent, one more in the pool. False where the rules refuse it. */
export async function convertActions(actor, amount = 1) {
  if ((amount <= 0) || !game.combat?.started) return false;
  if (convertibleActions(actor) < amount) {
    ui.notifications.warn(`${actor.name} cannot convert ${amount} Action${(amount === 1) ? "" : "s"} now.`);
    return false;
  }
  await actor.update({
    "system.actionsSpent.standard": (actor.system.actionsSpent?.standard ?? 0) + amount,
    "system.actionsSpent.converted": (actor.system.actionsSpent?.converted ?? 0) + amount
  });
  return true;
}

/**
 * Spend Actions, refusing when there are not enough.
 *
 * @returns {Promise<boolean>} False when nothing was spent.
 */
export async function spendActions(actor, amount, kind = "standard") {
  if (amount <= 0) return true;

  // Only inside a Combat Encounter. Outside one there are no rounds, so nothing hands
  // the Actions back - spending them there would take them away for good. The guard
  // lives here, on the write, so a caller cannot forget it: one of them already had.
  if (!game.combat?.started) return true;

  // A Frozen Turn's two Actions, and its end when both are used.
  const frozen = frozenTurnOf(actor);
  if (frozen) {
    const left = Number(frozen.left) || 0;
    if ((kind !== "standard") || (left < amount)) {
      ui.notifications.warn(`${actor.name} has no ${kind} Actions left in the Frozen Turn.`);
      return false;
    }
    // Both used: the Frozen Turn closes once the Maneuver they paid for is done - not as it is paid for, which ended it
    // before that Maneuver happened: its end said first, and the last attack answered with time running again (the
    // user's report). Closed after its card, or after its attack's Wound Roll (chat.mjs).
    await actor.update({ "flags.dbu-ttrpg.frozenTurn.left": left - amount,
      ...((left - amount <= 0) ? { "flags.dbu-ttrpg.frozenTurn.closing": true } : {}) });
    return true;
  }

  if ((kind === "standard") && actingAgain(actor)) kind = "counter";

  // Short of Counter Actions, with Standard Actions that could become them: the player's to say.
  const short = amount - actionsLeft(actor, kind);
  if ((kind === "counter") && (short > 0) && (convertibleActions(actor) >= short)) {
    const convert = await foundry.applications.api.DialogV2.confirm({
      classes: ["dbu-dialog"],
      window: { title: "Convert Actions" },
      content: `<p>Convert ${short} Action${(short === 1) ? "" : "s"} into Counter Action${(short === 1) ? "" : "s"}?</p>`,
      rejectClose: false
    });
    if (convert) await convertActions(actor, short);
  }

  // True God of Many (5): "Your Minions may spend your Counter Actions as if they were their own" - theirs short, their Master's.
  if ((kind === "counter") && (actionsLeft(actor, kind) < amount)) {
    const master = masterOf(actor);
    if (master && (master.system?.effects?.slots?.["minions.shareCounter"] === true) && (actionsLeft(master, kind) >= amount)) {
      await master.update({ "system.actionsSpent.counter": (master.system.actionsSpent?.counter ?? 0) + amount });
      return true;
    }
  }
  if (actionsLeft(actor, kind) < amount) {
    ui.notifications.warn(
      `${actor.name} has no ${kind} Actions left this round.`
    );
    return false;
  }

  await actor.update({
    [`system.actionsSpent.${kind}`]: (actor.system.actionsSpent?.[kind] ?? 0) + amount
  });
  // Counter Actions spent - counter-spent, how many and this Round's (Divine Entity (3), True Divinity (3)).
  if (kind === "counter") {
    const { answerFor } = await import("./chat.mjs");
    await answerFor(actor, "counter-spent", { spent: amount, counterTotal: Number(actor.system.actionsSpent?.counter) || amount });
  }
  return true;
}

/** Hand Actions back, as winning free of Pinned does. */
export async function refundActions(actor, amount, kind = "standard") {
  if (amount <= 0) return;
  if ((kind === "standard") && actingAgain(actor)) kind = "counter";
  const spent = actor.system.actionsSpent?.[kind] ?? 0;
  // A Blockade's, settled where the one who blocked plays: another player's character, through the GM.
  return (await import("./conditions.mjs")).writeOn(actor, {
    [`system.actionsSpent.${kind}`]: Math.max(0, spent - amount)
  });
}

/** Whether it is this character's turn right now. */
export function isTheirTurn(actor) {
  const combat = game.combat;
  if (!combat?.started) return false;
  return combat.combatant?.actor?.uuid === actor.uuid;
}
