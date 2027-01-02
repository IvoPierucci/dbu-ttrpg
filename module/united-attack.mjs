/**
 * The United Attack Maneuver, and the Signature Technique Disadvantage that needs it.
 *
 * "When an Ally uses an Attacking Maneuver or Duel Maneuver while you are on an adjacent Square,
 * you may spend 1 Action and the Ki Points as if making the same Profile of Attacking Maneuver as
 * your Ally." An Instant, played on the attack's card while it is still open - before the attacker
 * applies their effects, which is the moment the Strike stops waiting on anybody.
 *
 * Whether the one joining is an Ally is the table's: the system never assumes it. Only the
 * adjacency is measured, and only when there is a scene to measure it on.
 *
 * In a Duel (duel.mjs) the joiner's Wound row is 1/4 of the Modifier instead of 1/2, their wager is
 * the 1/10 of Max Capacity each Duel Clash takes rather than one up front, and if their side loses the
 * Duel they are hit along with it. A Duel's initiator can be joined the same way, on their Initiating
 * Attack.
 */

import { applySlot } from "./effects/interpreter.mjs";
import { areAllies } from "./allies.mjs";
import { isCharacter } from "./actor-types.mjs";
import { wagerShareCap,
  getManeuver, maneuverKiCost, maneuverUsesLeft, paidSince, poolSnapshot, recordManeuverUse, spendManeuverCost, squaresAway,
  whyNotAnotherInstant
} from "./maneuvers.mjs";
import { wagerFromStamina } from "./duel.mjs";
import { featureDef, maxRanks } from "./technique.mjs";
import { featureRanks, POWER_SHOT_MAX_RANKS } from "./signature.mjs";
import { techniqueUseEntries, whyNotTechnique } from "./technique-use.mjs";
import { declaredIgnoring, ignorableNow, ignorePick, ignorePicked, spendIgnored, wireIgnorePicks } from "./ignore-disadvantage.mjs";
import { techniqueAttack } from "./technique-attack.mjs";

const escape = text => Handlebars.escapeExpression(String(text ?? ""));

/** The Maneuver's own id, as its file names it. */
export const UNITED_ATTACK = "united-attack-maneuver";

/** "1/4 of your Max Capacity": the most a joiner may wager - Teamwork (1)'s twice that. */
export function unitedWagerCap(joiner, { fused = false } = {}) {
  const doubled = joiner?.system?.effects?.slots?.["united.doubleWager"] === true;
  // And no more than what holds every Ki Wager of theirs (Discarded Divinity, Unending Power (5)).
  return Math.min(Math.floor((Number(joiner?.system?.capacity?.max) || 0) / 4) * (doubled ? 2 : 1) * (fused ? 2 : 1), wagerShareCap(joiner));
}

/** Teamwork (2): its once a Round, not yet spent - the joiner's. */
function teamworkOpen(joiner) {
  const round = `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`;
  return (joiner?.system?.effects?.slots?.["united.teamwork"] === true) && (joiner.getFlag?.("dbu-ttrpg", "teamworkRound") !== round);
}

/** Teamwork (2): "increase your targeted Ally's Strike and Wound Rolls by 1(T) for that Attacking Maneuver" - a row each. */
export function unitedStrikeParts(attack) {
  return (attack?.united ?? []).filter(entry => Number(entry.teamwork) > 0)
    .map(entry => ({ label: `Teamwork (${entry.name})`, written: "+1(T)", value: Number(entry.teamwork) }));
}

/**
 * "Increase their Wound Roll by 1/2 of your relevant Attribute Modifier (Force for if they made a
 * Physical or Energy Attack and Magic for if they made a Magic Attack)." Rounded down.
 */
export function unitedWoundBonus(joiner, foundation) {
  const key = (foundation === "magic") ? "magic" : "force";
  const mod = Number(joiner?.system?.attributes?.[key]?.mod) || 0;
  return { attribute: key, value: Math.floor(mod / 2), modifier: mod };
}

/**
 * The Advantages a joiner may bring from their Technique: its Advantages (not its Disadvantages),
 * each as many ranks as it has there.
 */
export function unitedOfferable(technique) {
  const counts = new Map();
  for (const id of technique?.advantages ?? []) {
    const def = featureDef(id);
    if (def && (def.owner === "disadvantages")) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()].map(([id, ranks]) => ({ id, ranks, name: featureDef(id)?.name ?? id }));
}

/**
 * "Up to 1(bT) ranks of Advantages you possess on your Signature Technique", added to what the
 * attack already has - each held to that Advantage's own most ranks.
 *
 * @param {string[]} existing  the attack's features, one entry a rank
 * @param {Record<string, number>} picked  ranks asked for, by id
 * @param {number} allowance  the joiner's base Tier of Power
 * @returns {string[]} the ids to add, one entry a rank
 */
export function unitedAdditions(existing, picked, allowance) {
  const added = [];
  let left = Math.max(0, allowance);
  for (const [id, wanted] of Object.entries(picked)) {
    const room = Math.max(0, maxRanks(featureDef(id)) - featureRanks([...existing, ...added], id));
    const take = Math.min(Math.max(0, Number(wanted) || 0), room, left);
    for (let i = 0; i < take; i++) added.push(id);
    left -= take;
  }
  return added;
}

/** The rows a United Attack adds to the attack's Wound Roll: one for each who joined. */
export function unitedWoundParts(attack) {
  // "... or 1/4 if they are engaging in a Duel Maneuver": the attack that went through a Duel, and the
  // card its winner rolls.
  const duel = Boolean(attack?.duel || attack?.fromDuel);
  return (attack?.united ?? []).map(entry => {
    // Lent a State for the attack (chat.mjs unitedLendButtons): their Modifier as it is in it.
    const lent = entry.lent ? globalThis.fromUuidSync?.(entry.uuid) : null;
    const now = lent ? unitedWoundBonus(lent, attack.foundation) : null, times = entry.kiFused ? 2 : 1;
    const modifier = now ? Math.max(now.modifier * times, Number(entry.modifier) || 0) : entry.modifier;
    const value = (duel && Number.isFinite(modifier)) ? Math.floor(modifier / 4) : now ? Math.max(now.value * times, Number(entry.wound) || 0) : entry.wound;
    return { label: `United Attack (${entry.name}, 1/${duel ? 4 : 2} ${entry.attributeLabel})`, value };
  }).filter(part => part.value).concat(unitedStrikeParts(attack));
}

/** Characters with a Signature Technique of this name, not this one: whom United Attack may ask. */
export function unitedPartners(actor, name, pool) {
  const wanted = String(name ?? "").trim().toLowerCase();
  const seen = new Set();
  return pool.filter(other => {
    if (!other || (!isCharacter(other)) || (other.uuid === actor.uuid) || seen.has(other.uuid)) return false;
    seen.add(other.uuid);
    return Array.from(other.items ?? []).some(item => (item.type === "maneuver")
      && (item.system?.tags ?? []).includes("signature")
      && (String(item.name ?? "").trim().toLowerCase() === wanted));
  });
}

/** Everyone on the scene with a character sheet, or every character when there is no scene. */
function scenePool() {
  const tokens = (globalThis.canvas?.tokens?.placeables ?? []).map(token => token.actor).filter(Boolean);
  return tokens.length ? tokens : Array.from(game.actors ?? []);
}

/**
 * The United Attack Disadvantage, as the Technique is declared: "you must first ask consent from one
 * of your Allies who possesses this Signature Technique." Who is asked is picked here; the asking is
 * the card's, where they join or refuse. A pick of the attack window's Options (the user's, 2026-12-04), the first to begin with; its
 * own window where no attack window asked it.
 *
 * @returns {Promise<?{uuid: string, name: string}>} null when there is nobody, or it was cancelled
 */
export async function askUnitedPartner(actor, maneuver, declared = null) {
  const partners = unitedPartners(actor, maneuver.name, scenePool());
  if (!partners.length) {
    if (!Array.isArray(declared?.probe)) {
      ui.notifications.warn(`${maneuver.name}: United Attack - nobody here has a Signature Technique `
        + `named ${maneuver.name}.`);
    }
    return null;
  }
  const options = partners.map((other, index) => `
      <label class="dbu-technique">
        <input type="radio" name="partner" value="${other.uuid}" ${index ? "" : "checked"}/>
        <span class="dbu-technique-name">${escape(other.name)}</span>
      </label>`).join("");
  const { declareQuestion } = await import("./maneuvers.mjs");
  const picked = await declareQuestion(actor, declared, { key: "unitedPartner", kind: "choice", place: "options", none: partners[0].uuid,
    title: "United Attack", text: "the Ally asked", options: partners.map(other => ({ value: other.uuid, label: other.name })),
    fallback: () => foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - United Attack` },
    content: `<p class="dbu-respond-hint">Which Ally do you ask? They join with the United Attack
        Maneuver on the card, or the Technique fails and you regain its Action and Ki.</p>
      <div class="dbu-technique-picker">${options}</div>`,
    buttons: [
      { action: "confirm", label: "Ask",
        callback: (event, button, dialog) => dialog.element.querySelector('input[name="partner"]:checked')?.value ?? null },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  }) });
  const partner = partners.find(other => other.uuid === picked);
  return partner ? { uuid: partner.uuid, name: partner.name } : null;
}

/** Whether the partner a Technique asked for has yet to answer. */
export function unitedPending(attack) {
  const asked = attack?.unitedWith;
  if (!asked || attack.unitedFailed) return false;
  return !(attack.united ?? []).some(entry => entry.uuid === asked.uuid);
}

/** Who this user could join with: characters they own, not the attacker, not already in. */
export function unitedJoiners(attack) {
  const already = new Set([attack.attackerUuid, ...(attack.united ?? []).map(entry => entry.uuid)]);
  const seen = new Set();
  return scenePool().filter(actor => {
    if (!actor?.isOwner || (!isCharacter(actor)) || already.has(actor.uuid) || seen.has(actor.uuid)) return false;
    seen.add(actor.uuid);
    return true;
  });
}

/**
 * Why this character cannot use the United Attack Maneuver on this attack, or "" when they can.
 * The price is checked where it is paid.
 */
export function whyNotUnite(joiner, attack, attacker, { actionsLeft = () => 1 } = {}) {
  const united = getManeuver(UNITED_ATTACK);
  if (!united) return "The United Attack Maneuver is not loaded.";
  if (maneuverUsesLeft(joiner, united) <= 0) return `${joiner.name} has used United Attack this Combat Round.`;
  const instant = whyNotAnotherInstant(joiner);
  if (instant) return instant;
  // Instant Assault: "your Opponents cannot use Instant Maneuvers in response" - and this is one.
  if ((attack.technique?.features ?? []).includes("instant-assault")) {
    return `${attack.maneuverName} has Instant Assault: no Instant Maneuver answers it.`;
  }
  if (globalThis.game?.combat?.started && (actionsLeft(joiner) < 1)) return `${joiner.name} has no Actions left this round.`;
  // An Ally's Attacking Maneuver - by the Allies lists.
  if (attacker && !areAllies(joiner, attacker)) return `${attack.attackerName ?? attacker.name} is not ${joiner.name}'s Ally.`;
  // "While you are on an adjacent Square" - 1 Square away. Not measurable is not a refusal.
  const away = attacker ? squaresAway(joiner, attacker) : null;
  if ((away !== null) && (away > 1)) return `${joiner.name} is not on a Square adjacent to ${attack.attackerName}.`;
  return "";
}

/**
 * The United Attack Maneuver, played on an attack's card by one of the user's characters.
 *
 * @returns {Promise<?object>} the joiner's entry for the card, or null if nothing happened
 */
export async function joinUnitedAttack(attack, joiner, { attacker = null, techniques = [], duel = false, late = () => "" } = {}) {
  // Imported here: the combat module brings the data models with it, which a harness has not got.
  const { actionsLeft, refundActions, spendActions } = await import("./combat.mjs");
  // Neko Mimicry (5): the Ally whose Copied Technique it is joins "without spending an Action" - still adjacent.
  const free = Boolean(attack.mimicryAlly) && (attack.mimicryAlly === joiner.uuid);
  // Superior Synchronization (3): "without spending an Action, if your targeted Ally is your Partner" - once an Encounter, a box.
  const { partnerOf } = await import("./effects/conditions.mjs");
  const encounter = globalThis.game?.combat?.id ?? "none";
  const leader = attacker ?? globalThis.fromUuidSync?.(attack.attackerUuid ?? "") ?? null;
  const syncOpen = !free && (joiner.system?.effects?.slots?.["sync.freeUnited"] === true) && leader
    && (partnerOf(joiner)?.id === leader.id) && (joiner.getFlag?.("dbu-ttrpg", "superiorUnitedEncounter") !== encounter);
  // Dragon Lord's Rage: "If a Studied Ally on an adjacent Square targets an Opponent with an Attacking Maneuver, you may use the
  // United Attack Maneuver without spending an Action" - once a Round, a box; adjacent, as every United Attack is.
  const round = `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`;
  const rageOpen = !free && !syncOpen && (joiner.system?.effects?.slots?.["dragonLord.rage"] === true) && Boolean(leader)
    && (joiner.getFlag?.("dbu-ttrpg", "dragonRageRound") !== round) && (await import("./chat.mjs")).isStudiedBy(joiner, leader.uuid);
  // Team Reliance (2): "If an adjacent Ally uses an Attacking Maneuver, you may use the United Attack Maneuver without spending an Action" -
  // once a Round, a box; adjacent, as every United Attack is.
  const relyOpen = !free && !syncOpen && !rageOpen && (joiner.system?.effects?.slots?.["teamReliance.freeUnited"] === true) && Boolean(leader)
    && (joiner.getFlag?.("dbu-ttrpg", "relianceUnitedRound") !== round);
  // Fusion of Ki (5): "If you use the United Attack Maneuver in response to their Linked Character's Attacking Maneuver, double the
  // effects of Additional Power and Wager" - Triggered, once a Round: a box.
  const kiLink = joiner.getFlag?.("dbu-ttrpg", "fusionOfKi");
  const kiFusedOpen = Boolean(leader) && (kiLink?.uuid === leader.uuid) && ((Number(joiner.system?.states?.["fusion-of-ki"]) || 0) > 0)
    && (joiner.getFlag?.("dbu-ttrpg", "kiFusionUnitedRound") !== round);
  const refused = whyNotUnite(joiner, attack, attacker, { actionsLeft: (free || syncOpen || rageOpen || relyOpen) ? () => 1 : actionsLeft });
  if (refused) {
    ui.notifications.warn(refused);
    return null;
  }
  const united = getManeuver(UNITED_ATTACK);
  const baseTier = Math.max(1, Number(joiner.system?.baseTierOfPower) || 1);

  // "The Ki Points as if making the same Profile of Attacking Maneuver as your Ally" - or, with a
  // Signature Technique, that Technique's own (the ruling: it is a use of it).
  const door = getManeuver("signature-technique");
  const profileCost = maneuverKiCost({ ...united, attacking: true },
    { profile: attack.profile, foundation: attack.foundation }, joiner);
  const choices = techniques.map(technique => {
    const lowStakes = (technique.advantages ?? []).includes("low-stakes-attack");
    const why = whyNotTechnique(joiner, technique, { via: "united" })
      || ((!lowStakes && door && (maneuverUsesLeft(joiner, door) <= 0))
        ? "the Signature Technique Maneuver has been used this Combat Round" : "")
      || ((maneuverUsesLeft(joiner, technique) <= 0) ? "no uses left" : "");
    // Sign of Mastery (4): one of the Favored Technique's Disadvantages ignored, on its row.
    const costWith = id => maneuverKiCost(technique, { profile: technique.profile || attack.profile,
      foundation: technique.profileFoundation?.[technique.profile] ?? attack.foundation,
      ...declaredIgnoring(technique, id) }, joiner);
    const ignorable = why ? { ids: [], forced: false } : ignorableNow(joiner, technique, "united");
    return { technique, why, costWith, ignorable, cost: costWith(ignorable.forced ? ignorable.ids[0] : ""), lowStakes, offer: unitedOfferable(technique) };
  });

  // Joining a Duel: the wager is the one each Duel Clash asks for, not one made now.
  const cap = duel ? 0 : unitedWagerCap(joiner);
  const teamwork = teamworkOpen(joiner);
  const { slotEffectLine } = await import("./racial.mjs");
  const answer = await askUnite(attack, joiner, { ignoreTip: slotEffectLine(joiner, "favoredTechnique.ignoreDisadvantage"), profileCost, choices, baseTier, cap, teamwork, syncOpen, rageOpen, relyOpen,
    kiFusedOpen });
  if (!answer) return null;
  const kiFused = kiFusedOpen && Boolean(answer.kiFused);

  const choice = answer.itemId ? choices.find(entry => entry.technique.itemId === answer.itemId) : null;
  if (choice?.why) {
    ui.notifications.warn(`${choice.technique.name}: ${choice.why}.`);
    return null;
  }
  const ignored = !choice ? "" : choice.ignorable.forced ? choice.ignorable.ids[0]
    : (choice.ignorable.ids.includes(answer.ignored) ? answer.ignored : "");
  const cost = choice ? choice.costWith(ignored) : profileCost;
  const wager = Math.max(0, Math.min(Number(answer.wager) || 0, (cap && kiFused) ? unitedWagerCap(joiner, { fused: true }) : cap));

  // What the Advantages it brings ask at declaration, answered by whoever brings them - before
  // anything is paid, so putting it away costs nothing.
  const bonus = unitedWoundBonus(joiner, attack.foundation);
  if (kiFused) {
    bonus.value *= 2;
    bonus.modifier *= 2;
  }
  const existing = [...(attack.technique?.features ?? attack.advantages ?? [])];
  const added = choice ? unitedAdditions(existing, answer.picked ?? {}, baseTier) : [];
  let answers = {};
  if (added.length) {
    const { askJoinedDeclaration } = await import("./use-maneuver.mjs");
    answers = await askJoinedDeclaration(joiner, attack, added);
    if (!answers) return null;
  }

  const tooLate = late();
  if (tooLate) {
    ui.notifications.warn(`${attack.maneuverName} ${tooLate}: ${joiner.name} does not join it.`);
    return null;
  }

  // Paid: 1 Action, then the Ki and the wager together - both come out of Capacity.
  const synced = syncOpen && Boolean(answer.synced);
  const raged = rageOpen && Boolean(answer.raged);
  const relied = relyOpen && Boolean(answer.relied);
  const noAction = free || synced || raged || relied;
  if (!noAction && !await spendActions(joiner, 1)) return null;
  const pools = poolSnapshot(joiner);
  const { paidAsAttack } = await import("./maneuvers.mjs");
  if (!await spendManeuverCost(joiner, paidAsAttack(joiner, united.name, choice?.technique.profile || attack.profile, wager), cost + wager)) {
    if (!noAction) await refundActions(joiner, 1);
    return null;
  }
  // Which pool paid the wager, the one price with the cost: a Duel gives it back there (chat.mjs returnInitialWagers).
  const paid = paidSince(joiner, pools);
  const wagerDivine = (wager > 0) && (paid.divine > 0);
  const wagerStamina = wagerFromStamina({ wager, cost, stamina: paid.stamina });
  if (ignored) await spendIgnored(joiner);
  if (synced) await joiner.setFlag("dbu-ttrpg", "superiorUnitedEncounter", encounter);
  if (raged) await joiner.setFlag("dbu-ttrpg", "dragonRageRound", round);
  if (relied) await joiner.setFlag("dbu-ttrpg", "relianceUnitedRound", round);
  if (kiFused) await joiner.setFlag("dbu-ttrpg", "kiFusionUnitedRound", round);
  await recordManeuverUse(joiner, united);
  // Teamwork (2)'s once a Round, spent.
  // Doubled where an effect says so - "Double the bonuses from the 2nd effect of the Teamwork Talent" (`united.teamworkMultiplier`).
  const teamworkTimes = Math.max(1, Number(applySlot(joiner.system?.effects?.slots, "united.teamworkMultiplier", 1)) || 1);
  const teamworkBonus = (teamwork && answer.teamwork) ? Math.max(1, Number(joiner.system?.tierOfPower) || 1) * teamworkTimes : 0;
  if (teamworkBonus) {
    await joiner.setFlag("dbu-ttrpg", "teamworkRound", `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`);
  }
  if (choice) {
    if (!choice.lowStakes && door) await recordManeuverUse(joiner, door);
    await recordManeuverUse(joiner, choice.technique);
    const entries = techniqueUseEntries(choice.technique);
    if (entries.length) {
      await joiner.update({ "system.usedManeuvers": [...(joiner.system.usedManeuvers ?? []), ...entries] });
    }
  }
  // Counted for the joiner's Diminishing Offense (the ruling): it is an Attacking Maneuver of theirs.
  await joiner.update({ "system.attacksThisRound": (Number(joiner.system.attacksThisRound) || 0) + 1 });
  // Final Chance, brought: their Life Points to 0 and onto the wager, their Defeat held to the end of
  // their turn at the latest, as the attacker's is.
  if (answers.finalChanceLife) {
    await joiner.update({ "system.life.value": 0, "flags.dbu-ttrpg.ownDefeat": true }, { dbuDefeatHeld: true });
    await joiner.setFlag("dbu-ttrpg", "finalChance", "united");
  }
  return {
    uuid: joiner.uuid,
    name: joiner.name,
    techniqueName: choice?.technique.name ?? "",
    choices: choice?.technique.featureChoices ?? {},
    cost,
    wager,
    ...(wagerDivine ? { wagerFromDivine: true } : {}),
    ...(wagerStamina ? { wagerStamina } : {}),
    wound: bonus.value,
    modifier: bonus.modifier,
    attributeLabel: (bonus.attribute === "magic") ? "Magic" : "Force",
    // Teamwork (2): their Strike and Wound, 1(T) of yours.
    ...(teamworkBonus ? { teamwork: teamworkBonus } : {}),
    // Fusion of Ki (5): doubled - its Wager on each Duel Clash too (chat.mjs).
    ...(kiFused ? { kiFused: true } : {}),
    advantages: added,
    answers,
    // Final Chance's Life, on the wager - not Ki, so not given back as Ki at a Duel's start.
    lifeWager: Number(answers.finalChanceLife) || 0
  };
}

/** The question: how they join, what they bring, what they wager. */
async function askUnite(attack, joiner, { profileCost, choices, baseTier, cap, teamwork = false, syncOpen = false, rageOpen = false,
  relyOpen = false, kiFusedOpen = false, ignoreTip = "" }) {
  const ways = [
    `<label class="dbu-technique"><input type="radio" name="way" value="" checked/>
      <span class="dbu-technique-name">${escape(attack.profileLabel ?? "Same Profile")}</span>
      <span class="dbu-technique-note">${profileCost} KP</span></label>`,
    ...choices.map(entry => `<label class="dbu-technique${entry.why ? " dbu-technique-spent" : ""}"
        ${entry.why ? `data-tooltip="${escape(entry.why)}"` : ""}>
      <input type="radio" name="way" value="${entry.technique.itemId}" ${entry.why ? "disabled" : ""}/>
      <span class="dbu-technique-name">${escape(entry.technique.name)}</span>
      ${ignorePick(entry.technique, entry.ignorable, entry.costWith, ignoreTip)}
      <span class="dbu-technique-note">${entry.cost} KP</span></label>`)
  ].join("");
  const advantages = choices.filter(entry => !entry.why && entry.offer.length).map(entry => `
      <fieldset class="dbu-united-advantages" data-technique="${entry.technique.itemId}">
        <legend>${escape(entry.technique.name)}</legend>
        ${entry.offer.map(offer => `<label class="dbu-wager">
          <span>${escape(offer.name)}</span>
          <input type="number" name="rank-${offer.id}" value="0" min="0" max="${Math.min(offer.ranks, baseTier)}"/>
        </label>`).join("")}
      </fieldset>`).join("");

  return foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${joiner.name} - United Attack` },
    content: `<p class="dbu-respond-hint" data-tooltip="Instant, 1/Round. 1 Action, and the Ki of the
        same Profile at your Tier or of the Signature Technique you use (a use of it). Adds 1/2 of your
        Force or Magic Modifier to their Wound Roll.">${escape(attack.attackerName)}'s ${escape(attack.maneuverName)}</p>
      <div class="dbu-technique-picker">${ways}</div>
      ${advantages ? `<p class="dbu-respond-hint dbu-list-label"
        data-tooltip="Only those of the Technique you use.">Advantages (up to ${baseTier} ranks)</p>${advantages}` : ""}
      ${cap ? `<label class="dbu-wager"><span>Ki Wager (max ${cap}${kiFusedOpen ? `, ${unitedWagerCap(joiner, { fused: true })} with Fusion of Ki` : ""})</span>
        <input type="number" name="wager" value="0" min="0" max="${kiFusedOpen ? unitedWagerCap(joiner, { fused: true }) : cap}"/></label>`
        : `<p class="dbu-respond-hint">In a Duel you wager on each Duel Clash instead.</p>`}
      ${teamwork ? `<label class="dbu-wager" data-tooltip="Their Strike and Wound Rolls 1(T) higher for this Attacking Maneuver. 1/Round.">
        <input type="checkbox" name="teamwork" checked/> <span>Teamwork</span></label>` : ""}
      ${syncOpen ? `<label class="dbu-wager" data-tooltip="Superior Synchronization: join your Partner without spending an Action. 1/Encounter.">
        <input type="checkbox" name="synced"/> <span>No Action</span></label>` : ""}
      ${rageOpen ? `<label class="dbu-wager" data-tooltip="Dragon Lord's Rage: join a Studied Ally without spending an Action. 1/Round.">
        <input type="checkbox" name="raged"/> <span>No Action</span></label>` : ""}
      ${relyOpen ? `<label class="dbu-wager" data-tooltip="Team Reliance: join an adjacent Ally without spending an Action. 1/Round.">
        <input type="checkbox" name="relied"/> <span>No Action</span></label>` : ""}
      ${kiFusedOpen ? `<label class="dbu-wager" data-tooltip="Fusion of Ki: joining your Linked Character's attack, Additional Power and the Wager doubled. 1/Round.">
        <input type="checkbox" name="kiFused" checked/> <span>Fusion of Ki: double</span></label>` : ""}`,
    render: (event, dialog) => wireIgnorePicks(dialog.element),
    buttons: [
      { action: "confirm", label: "Join",
        callback: (event, button, dialog) => {
          const root = dialog.element;
          const itemId = root.querySelector('input[name="way"]:checked')?.value ?? "";
          const picked = {};
          const box = itemId ? root.querySelector(`fieldset[data-technique="${itemId}"]`) : null;
          for (const input of box?.querySelectorAll('input[type="number"]') ?? []) {
            picked[input.name.replace(/^rank-/, "")] = Number(input.value) || 0;
          }
          return { itemId, picked, ignored: ignorePicked(root, itemId), wager: Number(root.querySelector('input[name="wager"]')?.value) || 0,
            teamwork: Boolean(root.querySelector('input[name="teamwork"]')?.checked),
            synced: Boolean(root.querySelector('input[name="synced"]')?.checked),
            raged: Boolean(root.querySelector('input[name="raged"]')?.checked),
            relied: Boolean(root.querySelector('input[name="relied"]')?.checked),
            kiFused: Boolean(root.querySelector('input[name="kiFused"]')?.checked) };
        } },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
}

/**
 * The attack with a joiner in it: their wager on top of the attack's (outside the attacker's own
 * limit, the ruling), and the Advantages they brought on its features - read on the final attack,
 * so one whose Requirement fails there is carried but does nothing.
 */
export function withJoiner(attack, entry, attacker, { ceiling = Infinity } = {}) {
  const united = [...(attack.united ?? []), entry];
  const next = { ...attack, united,
    kiWager: (Number(attack.kiWager) || 0) + entry.wager + (Number(entry.lifeWager) || 0),
    // Their Final Chance's Life Points: nobody's Ki to have back as a Duel begins (duel.mjs initialWagerEntries).
    ...((Number(entry.lifeWager) > 0) ? { wagerNotPaid: (Number(attack.wagerNotPaid) || 0) + Number(entry.lifeWager) } : {}) };
  if (!entry.advantages.length) return next;
  const answers = entry.answers ?? {};

  const features = [...(attack.technique?.features ?? attack.advantages ?? []), ...entry.advantages];
  const choices = { ...entry.choices, ...(attack.technique?.choices ?? {}) };
  const rebuilt = techniqueAttack(attacker, {
    itemId: attack.technique?.itemId ?? "",
    level: attack.technique?.level ?? "super",
    ultimate: Boolean(attack.technique?.ultimate),
    ascended: Boolean(attack.technique?.ascended),
    superProfile: attack.technique?.superProfile ?? "",
    secondProfile: attack.technique?.secondProfile ?? "",
    featureChoices: choices
  }, { profile: attack.profile, foundation: attack.foundation, advantages: [...features, ...(attack.technique?.off ?? []).map(off => off.id)],
    charges: Number(attack.energyCharges) || 0,
    squaresCharged: Math.max(Number(attack.squaresCharged) || 0, Number(answers.squaresCharged) || 0),
    transformed: Boolean(answers.transformed), powerbomb: Boolean(answers.powerbomb) },
  { targets: (attack.targets ?? []).map(target => ({ uuid: target.uuid })), shaken: [] });

  // What was settled at declaration stays settled: the Charges already counted and their sources, the
  // area's notes. What a joined Advantage brings besides (Concentrated Strike, Transformation Boost...)
  // is added, held to the attack's most Charges (the table's ruling).
  const had = new Set((attack.technique?.bonusCharges ?? []).map(entry => entry.label));
  const fresh = (rebuilt.bonusCharges ?? []).filter(entry => !had.has(entry.label));
  const gained = fresh.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
  const technique = attack.technique
    ? { ...rebuilt, bonusCharges: [...(attack.technique.bonusCharges ?? []), ...fresh],
        thresholdsBelow: attack.technique.thresholdsBelow, powerbomb: attack.technique.powerbomb || rebuilt.powerbomb,
        powerbombDouble: Boolean(attack.technique.powerbombDouble),
        notes: [...(attack.technique.notes ?? []), ...rebuilt.notes] }
    : { ...rebuilt, bonusCharges: fresh, chargeCeilingBonus: 0 };
  const charges = Number(attack.energyCharges) || 0;
  const most = ceiling + (Number(technique.chargeCeilingBonus) || 0);
  return {
    ...next,
    // Fake Out's: no more than 1.
    energyCharges: Math.min(gained ? Math.max(charges, Math.min(charges + gained, most)) : charges, (technique.features ?? []).includes("fake-out") ? 1 : Infinity),
    technique,
    advantages: [...(attack.advantages ?? []), ...entry.advantages],
    powerShotRanks: Math.min(featureRanks(technique.features, "power-shot"), POWER_SHOT_MAX_RANKS),
    area: technique.area ?? attack.area ?? null
  };
}

