/**
 * Using a Maneuver.
 *
 * Lifted out of the character sheet so that the button on the sheet and a macro dragged
 * to the hotbar do **the same thing** rather than two things that drift apart. Two code
 * paths for one action is how a rule ends up enforced in one place and not the other,
 * and this system has already been bitten by that once.
 */

import { holdersOf } from "./holders.mjs";
import { adversaryActionsFor, isVillainousManeuver, villainousAfter, villainousBefore } from "./villainous.mjs";
import { areAllies, areOpponents } from "./allies.mjs";
import { isCharacter } from "./actor-types.mjs";
import { karmaAvailable } from "./fusion.mjs";
import { favoredChoiceOf } from "./data/item-maneuver.mjs";
import { countsAsFavored as favoredOf } from "./favored.mjs";
import { effectThreshold } from "./custom-buffs.mjs";
import DBUCharacterData from "./data/actor-character.mjs";
import { allOutWager, apartFromKiCost, kiCostForActions, kiCostTier, wagerPaidInKi,
  MANEUVER_TYPES,
  PROFILES,
  allManeuvers,
  getManeuver,
  declareAttack,
  tailProfiles,
  TAIL_VARIANTS,
  TAIL_BASE_PROFILE,
  whyNotInReach,
  maxEnergyCharges,
  maneuverKiCost,
  sizeDifference,
  gripDifference,
  lifeWagerProblem,
  spendLifeWager,
  maneuverUsesLeft,
  pickProfileOnly,
  recordManeuverType,
  recordManeuverUse,
  spendManeuverCost,
  refundManeuverCost,
  poolSnapshot,
  paidForLast,
  paidSince,
  godStrikeCost,
  squaresAway,
  whyNotAnotherAbsolute, whyNotMinionAttack, whyNotMinionManeuver, whyNotWeaponShape, whyNotAtMaster, whyNotCopyClone, whyNotCopyingFusion, whyNoMinionRoom, minionRoom,
  whyNotAnotherGrapple,
  whyNotAnotherInstant,
  whyNotLaunch,
  whyNotDrain,
  whyNotPin,
  MOVEMENT_SPEEDS,
  RAPID_MOVEMENT_PER_TIER,
  movementKiCost,
  movementSquares,
  whyNotWithinMelee,
  whyNotThisFoundation,
  whyNotModify,
  whyNotSpecial,
  whyNotThisProfile,
  recordProfileUse
} from "./maneuvers.mjs";
import {
  postAttack,
  postGrappleCheck,
  postManeuver,
  countsAsCopied,
  postSaveClash,
  postFeatureAttack,
  postSkillClash,
  postTransfiguration,
  offerDelayed,
  postThrust,
  takeSurge
} from "./chat.mjs";
import { actionsLeft, actionsWithin, counterSpared, frozenBy, frozenTurnOf, isTheirTurn, spendActions, NOT_CHARGING, stopCharging } from "./combat.mjs";
import { applySlot, granted, permits } from "./effects/interpreter.mjs";
import { refundActions } from "./combat.mjs";
import { fireMoment } from "./effects/moments-runtime.mjs";
import { brokenByPowerUp, damageAttributeOffers, movementPayment, thrownAs,
  throwables, weaponAttack, weaponsFor, wieldedWeapons, MULTI_STORAGE_THROWS,
  throwsAllowed, throwsCopies, thrownWeaponAttack, weaponForms, activeForm,
  drawnBonuses, borrowedCategory, withBorrowed, buddyOnlyTechniques, activeBuddy, activeBuddies, buddyHeader,
  buddyAttribute, targetableBuddies } from "./gear.mjs";
import { getTrait } from "./effects/traits.mjs";
import { soarRefused } from "./gravity.mjs";
import { lifeforceOf, maxLifeforce, planetHere } from "./planets.mjs";
import { compile as compileScript } from "./effects/parser.mjs";
import { evaluate as evaluateCondition } from "./effects/conditions.mjs";
import { traitAside } from "./aside.mjs";
import { emptiesCapacity } from "./signature.mjs";
import { inAFormOrTranscended } from "./transformations.mjs";
import { ULTIMATES_PER_ENCOUNTER, buildArea, choicesOf, isBuilt, isUltimate, signatureOf,
  techniqueKiPerTier, techniqueKiSplit, techniqueKiParts } from "./technique.mjs";
import { MAGNITUDES, atLongRange, attackKiApart, attackKiFloor, costCapacityOf, desperationLifeOf, divineCostLess, kiCostWritten, magnitudeIndex, throughBasicAttack } from "./maneuvers.mjs";
import { disadvantagesOf, ignoringDisadvantage, mayIgnoreDisadvantage, techniqueUseEntries, ultimatesUsed, waivedAgainst, waivedDisadvantage,
  weaponRestriction, whyNotTechnique, whyNotTechniqueAgainst }
  from "./technique-use.mjs";
// Imported as a bag rather than by name: `soarNote` is not async and cannot wait for a
// dynamic import, and use-maneuver.mjs already imports enough at the top.
import * as soarNames from "./environments.mjs";
import { actorsIn, middleSquare, pickSquareOf, sphereSquares, standOn, zonesOpen } from "./zones.mjs";
import { featureDef as signatureFeature, requirementHolds, superProfileKiPerTier, GOD_FINISHER_TP, godFinisherProblem }
  from "./technique.mjs";
import { withGranted } from "./signature.mjs";
import * as gearReadingModule from "./gear.mjs";
import { SUPER_PROFILES, askFeatures, favoredDamage, favoredElement, forcedFullWager, maxKiWager, maxLifeWager,
  minimumKiWager, profileOpen } from "./maneuvers.mjs";
import { askUnitedPartner } from "./united-attack.mjs";
import { kiPayers } from "./ki-pools.mjs";
import { askWayOfThePilot, bigBlasterFor, doEject, hasVehicleQuality, pilotedBy, pilotingOf, rideAsInstant, vehicleOf, vehicleRepairables,
  vehicleWeaponsFor, whyNotInVehicle, whyNotPilotAttack, whyNotVehicleAttack } from "./vehicles.mjs";

/**
 * What a Maneuver costs from the Action economy, and out of which pool.
 *
 * An Instant Maneuver costs no Action - that is what makes it Instant - and one played
 * Out of Sequence is paid for by whatever granted it rather than by the Actions of a
 * turn that is not yours.
 */
function actionCostOf(maneuver, spent = null) {
  if ((maneuver.type === "instant") || (maneuver.type === "outOfSequence")) {
    return { kind: "standard", amount: 0 };
  }
  return {
    kind: (maneuver.type === "counter") ? "counter" : "standard",
    amount: spent ?? maneuver.actionCost ?? 1
  };
}

/**
 * How many Actions a Maneuver priced in a range is being given.
 *
 * "Action Cost: Variable (2~3 Actions)" - so the player says, between the two. Asked
 * before anything is paid, and the answer travels to the Maneuver's own script as
 * `actionsSpent`, since a Maneuver priced in a range is always one that does more for
 * more and has to know which.
 *
 * @returns {Promise<number|null>} the count, or null if the player backed out
 */
/** Spiritual Pacifist (6): the Empower at this Ally, out of sequence, as if this many Actions were spent. */
export async function empowerAs(actor, ally, actions) {
  return transferKi(actor, ally, actions);
}

/**
 * The Maneuvers that function as the Transformation Maneuver which this character may pick in its window - their Maneuver Items with
 * `transforms` (the Transformation Maneuver, Divine Pulse, Holy Transformation...): the one used always; a Special or God one only where
 * something opens it (maneuverAccessLock, Debug). Each with what the window shows - its limit and uses, why it may not be used now, its
 * Actions (least to most affordable), its price for one, what it changes (Stress Bonus less per Action, no Stress Test, the Aspect it
 * enters) and its text for the hover.
 */
async function transformingChoices(actor, current) {
  const { maneuverAccessLock, debugManeuvers } = await import("./maneuvers.mjs");
  const opened = new Set(debugManeuvers(actor));
  const list = Array.from(actor.items ?? []).filter(item => (item.type === "maneuver") && item.system?.transforms);
  const choices = list.map(item => ({ item, def: definitionOf(item) }))
    .filter(({ item, def }) => (item.id === current.itemId) || !(def.special || def.godManeuver)
      || maneuverAccessLock(actor, def) || opened.has(def.id))
    .map(({ item, def }) => choiceOf(item.id, def));
  if (!choices.some(choice => choice.itemId === (current.itemId ?? ""))) choices.unshift(choiceOf(current.itemId ?? "", current));
  return choices;

  function choiceOf(itemId, def) {
    const file = getManeuver(def.id) ?? {};
    const left = maneuverUsesLeft(actor, def);
    const blocked = (itemId === (current.itemId ?? "")) ? ""
      : (left <= 0) ? `no uses left this ${def.usageLimit?.per ?? "encounter"}` : (whyNotSpecial(actor, def) ?? "");
    const least = Number(def.actionCost ?? 1) || 1;
    const affordable = game.combat?.started ? actionsWithin(actor, "standard") : (def.actionCostMax || least);
    const most = Math.max(least, Math.min(def.actionCostMax || least, Math.max(least, affordable)));
    return { itemId, maneuver: def, name: def.name, blocked, least, most,
      limit: def.usageLimit ? `${def.usageLimit.amount}/${def.usageLimit.per === "round" ? "Round" : "Encounter"}` : "",
      usesLeft: Number.isFinite(left) ? left : null, price: maneuverKiCost(def, null, actor), perAction: Boolean(def.kiPerAction),
      // For each number of Actions it may be made with, as it will be paid (kiCostForActions).
      ...(def.kiPerAction ? { prices: Array.from({ length: most }, (_, n) => kiCostForActions(def, null, actor, n + 1)) } : {}),
      pool: def.godManeuver ? "Divine Ki Point" : "Ki Point", stressPerAction: Number(def.stressPerAction) || 0, noStressTest: Boolean(def.noStressTest),
      entersAspect: String(file.entersAspect ?? ""), text: String(file.text ?? "").trim() };
  }
}

async function askActionsSpent(actor, maneuver) {
  // "As if you spent 3 Actions" - People of the Spirit's Empower: the count given, not asked.
  if (Number(maneuver.presetActions) > 0) return Number(maneuver.presetActions);
  const least = maneuver.actionCost ?? 1;
  // Shapeshift: one Action an effect, counted in its own window (chat.mjs chooseShape) - not asked here.
  if (maneuver.shapeshift) return least;
  // What functions as the Transformation Maneuver (Divine Pulse): its Actions chosen at the Transformation window's foot, beside the Maneuver
  // (the owner's, 2026-12-11) - not asked here.
  if (maneuver.transforms) return least;
  const kind = (maneuver.type === "counter") ? "counter" : "standard";

  // "All of your remaining Actions (Min. 2)": nothing to ask - every one left, if that is enough.
  if (maneuver.spendsAllActions) {
    const left = game.combat?.started ? actionsWithin(actor, kind) : least;
    if (left < least) {
      ui.notifications.warn(`${maneuver.name} needs at least ${least} Actions.`);
      return null;
    }
    return left;
  }

  // Only what they can actually afford. Offering four Actions to somebody holding two is
  // offering a choice that ends in a refusal two steps later.
  const affordable = game.combat?.started
    ? actionsWithin(actor, kind) + (Number(maneuver.actionDiscount) || 0)
    : (maneuver.actionCostMax || least);

  // "Action Cost: Variable", with no number after it - what you have left is the
  // ceiling. Which is a different thing from a Maneuver that names one and happens to be
  // unaffordable today, and reads differently to the player: one is a limit of the rule
  // and the other is a limit of the moment.
  const most = maneuver.actionCostOpen
    ? Math.max(least, affordable)
    : (maneuver.actionCostMax ?? 0);

  if (most <= least) return least;

  const ceiling = Math.min(most, Math.max(least, affordable));

  const options = [];
  for (let n = least; n <= ceiling; n++) {
    options.push({ action: String(n), label: `${n} Action${(n === 1) ? "" : "s"}` });
  }

  if (!options.length) {
    ui.notifications.warn(
      `${actor.name} needs at least ${least} ${kind} Action(s) for ${maneuver.name}.`);
    return null;
  }
  if (options.length === 1) return Number(options[0].action);

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - Actions` },
    content: `<p>How many Actions is ${Handlebars.escapeExpression(actor.name)} giving
      this? Each one is worth more, and costs more.</p>`,
    buttons: [...options, { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });

  return (chosen && (chosen !== "cancel")) ? Number(chosen) : null;
}

/**
 * Whether the Action economy allows this yet.
 *
 * Only inside a Combat Encounter: there are no rounds outside one, so there is nothing
 * to have spent and refusing would make every Maneuver unusable out of combat.
 */
function canAffordActions(actor, maneuver) {
  if (!game.combat?.started) return true;

  const { kind, amount: listed } = actionCostOf(maneuver), amount = Math.max(0, listed - (Number(maneuver.actionDiscount) || 0));
  if (amount <= 0) return true;
  if (actionsWithin(actor, kind) >= amount) return true;
  if ((kind === "counter") && counterSpared(actor)) return true;
  // A stack of Demonic Power in their place (demonicPowerPays).
  if (demonicPowerMayPay(actor, maneuver, amount)) return true;
  // A Villainous Maneuver's Action Cost in Adversary Actions (villainous.mjs).
  if (isVillainousManeuver(maneuver) && actor.system?.adversaryNarrative && ((Number(actor.system.actions?.counterLeft) || 0) >= amount)) return true;

  ui.notifications.warn(
    `${actor.name} has no ${kind} Actions left this round for ${maneuver.name}.`
  );
  return false;
}

/**
 * Whether anything the character is suffering from forbids this outright.
 *
 * Sleeping and Slowed at three stacks stop every Maneuver; Pinned and Transfigured stop
 * the Attacking ones. Refused by name, because "nothing happened" with no reason given
 * is how a table concludes the system is broken.
 */
/** The Bestial Trait that gave this Unique Ability (its `grantedBy`), or null. */
function bestialGrantOf(actor, maneuver) {
  const grantor = actor?.items?.get(actor.items.get(maneuver?.itemId ?? "")?.flags?.["dbu-ttrpg"]?.grantedBy ?? "");
  if (grantor?.type !== "racial") return null;
  return ((grantor.system?.other || getTrait(grantor.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.owner || "") === "bestial") ? grantor : null;
}

/**
 * Another Attacking Maneuver while one is being charged: "you cannot use any other Attacking Maneuver" - out of sequence as in it. A Standard Maneuver
 * made out of sequence is no Standard Maneuver for that once, so it may be used - a Power Up (the owner's, 2026-12-27).
 */
export function whyNotWhileCharging(actor, maneuver) {
  const charging = actor?.system?.charging;
  const held = charging?.maneuverId ? actor.items?.get?.(charging.maneuverId) : null;
  if (!charging?.maneuverId || !maneuver?.attacking || maneuver.charge) return "";
  const itself = (maneuver.itemId === charging.maneuverId) || (maneuver.id && (held?.flags?.["dbu-ttrpg"]?.sourceId === maneuver.id));
  if (itself || (maneuver.signatureTechnique && (held?.system?.tags ?? []).includes("signature"))) return "";
  return `${actor.name} is charging ${held?.name ?? "an Attacking Maneuver"} and cannot use another Attacking Maneuver until it is thrown, out of `
    + "sequence either.";
}

export function permitted(actor, maneuver, { outOfSequence = false } = {}) {
  const slots = actor.system.effects?.slots;

  if (actor.system.defeated) {
    ui.notifications.warn(`${actor.name} is Defeated and cannot act.`);
    return false;
  }

  // "Until you use the chosen Attacking Maneuver, you cannot use any other Attacking
  // Maneuver or Standard Maneuver." Two exceptions, both in the rule itself: the
  // declared attack, which is the whole point, and the Energy Charge Maneuver, which is
  // what "any use of the Energy Charge Maneuver instead grants an additional charge"
  // takes for granted.
  // Finish Sign: "Until you use your declared Signature Technique, you cannot use the Energy Charge Maneuver".
  const finishing = maneuver.charge ? Array.from(actor.items ?? []).find(each => (each.type === "maneuver")
    && each.system?.unique?.finishSign && each.system.unique.finishTechnique) : null;
  const declaredFor = finishing ? actor.items.get(finishing.system.unique.finishTechnique) : null;
  if (declaredFor) {
    ui.notifications.warn(`${actor.name} declared ${declaredFor.name} through Finish Sign: no Energy Charge until it is used.`);
    return false;
  }

  const charging = actor.system.charging;
  // A Signature Technique being charged is thrown through the Signature Technique Maneuver - the door is let through here,
  // and which Technique it opens onto is held to the charged one once picked (the user's report: the door was refused).
  const chargedTechnique = (actor.items.get(charging?.maneuverId ?? "")?.system?.tags ?? []).includes("signature");
  if (charging?.maneuverId && !maneuver.charge
    && (maneuver.itemId !== charging.maneuverId)
    && !(maneuver.signatureTechnique && chargedTechnique)
    // God Finisher's Technique, thrown through God Finisher alone.
    && !(maneuver.godFinisher && actor.items.get(charging.maneuverId)?.system?.signature?.godFinisher)
    // Power of Movement (1): "You can use the Movement Maneuver after using the Energy Charge Maneuver, even if you have not yet
    // used whatever attack you have declared."
    && !(maneuver.movement && (actor.system.effects?.slots?.["powerOfMovement.move"] === true))
    // Out of sequence a Standard Maneuver is none (whyNotWhileCharging).
    && (maneuver.attacking || ((maneuver.type === "standard") && !outOfSequence))) {
    const held = actor.items.get(charging.maneuverId);
    ui.notifications.warn(
      `${actor.name} is charging ${held?.name ?? "an Attacking Maneuver"} and cannot use `
      + "another Attacking or Standard Maneuver until it is thrown."
    );
    return false;
  }

  // God Maneuvers: "only available to those with access to Divine Ki Points" - in the God Ki State.
  if (maneuver.godManeuver && !actor.system.divineKi?.active) {
    ui.notifications.warn(`${maneuver.name} is a God Maneuver: only in the God Ki State.`);
    return false;
  }

  // In a Vehicle (vehicles.mjs): its Pilot uses no Unique Ability, and nobody in it the Soar Maneuver but a Pilot with Hikou.
  const inVehicle = whyNotInVehicle(actor, maneuver) || whyNotVehicleAttack(actor, maneuver);
  if (inVehicle) {
    ui.notifications.warn(inVehicle);
    return false;
  }

  // Time Freeze. Its user's Frozen Turn: "you can only use Standard Maneuvers and cannot ... use Instant or Out-of-Sequence
  // Maneuvers, use Combat Recovery, use the Power Up Maneuver, the Energy Charge Maneuver, ... use any Special Maneuvers that
  // target another Character, or use any Unique Abilities" - Limited and Difficult Time Freeze's Attacking Maneuvers.
  const frozen = frozenTurnOf(actor);
  if (frozen) {
    const why = (maneuver.type !== "standard") ? "only Standard Maneuvers"
      : (maneuver.tags ?? []).includes("uniqueAbility") ? "no Unique Abilities"
      : ["combat-recovery", "power-up", "energy-charge"].includes(maneuver.id) ? `not ${maneuver.name}`
      : (maneuver.special && maneuver.requiresTarget) ? "no Special Maneuver that targets another Character"
      : ((maneuver.attacking || maneuver.profile) && frozen.limited) ? "no Attacking Maneuvers (Limited Time Freeze)"
      : ((maneuver.attacking || maneuver.profile) && frozen.difficult
        && ((Number(actor.system.attacksThisRound) || 0) > (Number(frozen.attacksAtStart) || 0)))
      ? "one Attacking Maneuver (Difficult Time Freeze)" : "";
    if (why) {
      ui.notifications.warn(`${actor.name}'s Frozen Turn: ${why}.`);
      return false;
    }
  }
  // Another's: "other Characters cannot use Counter Maneuvers, Instant Maneuvers, or Out-of-Sequence Maneuvers (except
  // Surges)".
  // Inherited Freedom, taken: "you cannot use a Counter Maneuver until the start of your next turn".
  if ((maneuver.type === "counter") && actor.getFlag?.("dbu-ttrpg", "noCounterUntilTurn")) {
    ui.notifications.warn(`${actor.name} cannot use a Counter Maneuver until the start of their next turn (Inherited Freedom).`);
    return false;
  }
  if (["counter", "instant", "outOfSequence"].includes(maneuver.type) && !maneuver.surge && frozenBy(actor)) {
    ui.notifications.warn(`Time is frozen by ${frozenBy(actor).name}: no Counter, Instant or Out-of-Sequence Maneuvers.`);
    return false;
  }

  if (!permits(slots, "maneuvers")) {
    ui.notifications.warn(`${actor.name} cannot use any Maneuver right now.`);
    return false;
  }

  // The rest of the family, which was declared and read by nobody. Six of the nine
  // things an effect could forbid had no reader at all, so Transfigured forbade
  // Signature Techniques and Unique Abilities and neither noticed, Stress Exhaustion
  // forbade Transformations and none were stopped, and Pinned and Staggered forbade
  // movement - which the system does not model, and is the one that still has nowhere
  // to be read.
  //
  // A tag rather than a list of names: "any Maneuver tagged uniqueAbility" is how the
  // rulebook writes it, and it is what the tags on a Maneuver are for.
  // Bestial Traits and the Feral State: "Any Unique Ability granted by a Bestial Trait can be used even in the Feral State." One
  // whose Bestial Trait the Bestial Limit set aside is not applied with it.
  const bestial = (maneuver.tags ?? []).includes("uniqueAbility") ? bestialGrantOf(actor, maneuver) : null;
  // And any Trait's not applying right now - the Bestial Limit's, Were-Beast's Were-Traits and Normal Trait (aside.mjs).
  const giver = (maneuver.tags ?? []).includes("uniqueAbility")
    ? actor.items?.get(actor.items.get(maneuver.itemId ?? "")?.flags?.["dbu-ttrpg"]?.grantedBy ?? "") : null;
  if (giver && (giver.type === "racial") && traitAside(giver, actor.items, actor)) {
    ui.notifications.warn(`${maneuver.name}: ${giver.name} is not applying right now.`);
    return false;
  }
  const feralBestial = Boolean(bestial) && ((Number(actor.system?.states?.feral) || 0) > 0);
  const refused = [
    [maneuver.attacking, "attackingManeuvers", "Attacking Maneuvers"],
    [(maneuver.tags ?? []).includes("signature") || Boolean(maneuver.godFinisher), "signatureTechniques", "Signature Techniques"],
    [(maneuver.tags ?? []).includes("uniqueAbility") && !feralBestial, "uniqueAbilities", "Unique Abilities"],
    [(maneuver.tags ?? []).includes("transformation"), "transformations", "Transformations"]
  ].find(([applies, flag]) => applies && !permits(slots, flag));

  if (refused) {
    ui.notifications.warn(`${actor.name} cannot use ${refused[2]} right now.`);
    return false;
  }

  // Statstick (3): "You cannot use any Unique Abilities or Special Maneuvers (except the Soar Maneuver)" - its own mark, so the
  // Soar is still open where the Special Maneuvers' ban (the Spectator State's) would shut it.
  if (maneuver.special && (maneuver.id !== "soar") && (slots?.["statstick.noSpecial"] === true)) {
    ui.notifications.warn(`${actor.name} cannot use Special Maneuvers but the Soar (Statstick).`);
    return false;
  }

  // Too much gravity, or a Dimension where nobody flies (gravity.mjs).
  const grounded = maneuver.soars ? soarRefused(actor) : "";
  if (grounded) {
    ui.notifications.warn(grounded);
    return false;
  }

  // And one named outright, for a rule that lists Maneuvers rather than describing them.
  if (maneuver.id && !permits(slots, `maneuver.${maneuver.id}`)) {
    ui.notifications.warn(`${actor.name} cannot use ${maneuver.name} right now.`);
    return false;
  }

  // "You cannot use any Special Maneuvers until you have gained access to them through an
  // effect." The other five kinds are yours naturally; this one is nobody's until
  // something says otherwise, so the question is asked the other way round - not "has
  // anything forbidden it" but "has anything granted it".
  //
  // The same Slot answers both, which is why the forbid above still applies: an effect can
  // grant access and another can take it away, and a Special Maneuver has to pass both.
  // Asked in one place, because there are two ways in - an effect that wrote `allow`, and
  // a Skill with the Ranks for it - and the refusal is more use than a no: what a player
  // wants to know is what would open it.
  const closed = whyNotSpecial(actor, maneuver);
  if (closed) {
    ui.notifications.warn(closed);
    return false;
  }

  return true;
}

/**
 * Hand Ki Points to somebody else.
 *
 * "For each Action spent on this Maneuver, you can transfer a number of Ki Points up to
 * twice your Might to the declared Ally. If the declared Ally is within your Melee
 * Range, double the amount of Ki Points you can transfer to them. Transferring Ki Points
 * does not reduce your Capacity."
 *
 * Written here rather than in the Maneuver's own file because what it does is ask two
 * questions and move a number between two characters, and a script changes values on the
 * character carrying it - there is no way for a file to reach somebody else.
 *
 * The last sentence is the one worth being careful about: Capacity is what caps your
 * spending within a round, and this deliberately does not touch it. So the Ki comes off
 * the pool and nothing else.
 *
 * @returns {Promise<boolean>} false if the player backed out, and nothing was moved.
 */
async function transferKi(actor, ally, actionsSpent, { spiritSurge = false } = {}) {
  if (!ally) {
    ui.notifications.warn(`${actor.name} needs an Ally to Empower. Target a token first.`);
    return false;
  }
  // Yardrat-Raised (4): "Treat your uses of the Empower Maneuver as if you spent 1 Action more than you actually did for its effects."
  if (actor.system.effects?.slots?.["yardratRaised.empower"] === true) actionsSpent += 1;

  const might = actor.system.might ?? 0;

  // Within Melee Range doubles it. Unmeasurable is not within - out of combat there are
  // no Squares, and a rule about them is not enforced where there are none, which is the
  // same answer the Melee Range gives everywhere else.
  const squares = squaresAway(actor, ally);
  const reach = Math.max(0, actor.system.meleeRange ?? 0) + 1;
  // People of the Spirit (3): "always treated as being within the Melee Range of your Allies for the effects of the Empower
  // Maneuver".
  const close = (actor.system.effects?.slots?.["empower.anyRange"] === true) || ((squares !== null) && (squares <= reach));

  const cap = Math.max(0, Math.min(
    actionsSpent * 2 * might * (close ? 2 : 1),
    actor.system.ki.value,
    // Empower (Minion Rules): "Minions cannot transfer more than 1/5 of their Ki Points through the Empower Maneuver."
    actor.system.minion ? Math.floor((Number(actor.system.ki.value) || 0) / 5) : Infinity
  ));

  // Full Empowerment: "if you are not a Minion, you can choose to reduce your Capacity to 0 and gain a stack of the Fatigued
  // Combat Condition and the Impediment Combat Condition. If you do, you may transfer any amount of Ki Points".
  const pool = Math.max(0, Number(actor.system.ki.value) || 0);
  const fullOpen = !actor.system.minion && (pool > 0);
  if ((cap <= 0) && !fullOpen) {
    ui.notifications.warn(`${actor.name} has no Ki Points to send.`);
    return false;
  }
  const halfCapacity = actor.system.effects?.slots?.["empower.halfCapacity"] === true;
  const fullTip = halfCapacity
    ? "Any amount. Capacity down by half your Max Capacity (Power Gifter); +1 Fatigued, +1 Impediment."
    : "Any amount. Capacity to 0; +1 Fatigued, +1 Impediment.";

  // Power of the Weak (1): "you must always give the maximum amount of Ki Points possible to that Ally" - nothing asked but
  // whether through Full Empowerment, where it is open.
  const maximum = actor.system.effects?.slots?.["empower.maximum"] === true;
  const chosen = (maximum && !fullOpen) ? { ki: cap, full: false }
    : maximum ? await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `Empower - ${ally.name}` },
      content: "",
      buttons: [
        ...((cap > 0) ? [{ action: "send", label: `Send ${cap}`, callback: () => ({ ki: cap, full: false }) }] : []),
        { action: "full", label: `Full Empowerment (${pool})`, icon: "fa-solid fa-bolt",
          callback: () => ({ ki: pool, full: true }) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    })
    : await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `Empower - ${ally.name}` },
    content: `<p>${Handlebars.escapeExpression(actor.name)} is sending Ki Points to
        ${Handlebars.escapeExpression(ally.name)}.</p>
      <label class="dbu-wager">
        <span>Ki Points</span>
        <input type="number" name="ki" value="${cap}" min="0" max="${fullOpen ? pool : cap}"/>
        <em>${actionsSpent} Action(s) &middot; twice your Might${close ? ", doubled for Melee Range" : ""}
          &middot; max ${cap}</em>
      </label>
      ${fullOpen ? `<label class="dbu-wager" data-tooltip="${fullTip}">
        <input type="checkbox" name="full"/> <span>Full Empowerment</span>
      </label>` : ""}`,
    buttons: [
      {
        action: "send",
        label: "Send",
        callback: (event, button, dialog) => ({
          ki: Number(dialog.element.querySelector('input[name="ki"]')?.value),
          full: Boolean(dialog.element.querySelector('input[name="full"]')?.checked)
        })
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  const full = Boolean(chosen?.full) && fullOpen;
  const sent = Math.max(0, Math.min(full ? pool : cap, Math.floor(Number(chosen?.ki) || 0)));
  if (!sent) return false;

  // Off the pool and nothing else: "transferring Ki Points does not reduce your
  // Capacity", so what caps your spending for the round is left exactly where it was.
  await actor.update({ "system.ki.value": Math.max(0, actor.system.ki.value - sent) });
  // Full Empowerment's price: Capacity to 0 - Power Gifter (1)'s, down by half the Max Capacity - Fatigued and Impediment.
  if (full) await (await import("./chat.mjs")).fullEmpowermentPrice(actor, halfCapacity);

  // Theirs is written through the relay: the Ally is very often somebody else's.
  const { requestActorUpdate, answerFor } = await import("./chat.mjs");
  // Power of the Weak (4): Ki given - Bonded to them, said on the Empower's own note.
  const bondBefore = actor.getFlag?.("dbu-ttrpg", "bonded")?.uuid;
  // What they gain of it - Spiritual Pacifist (5)'s "the amount of Ki Points they gained": none where Genki takes it as a wager.
  const genki = ally.items?.get(ally.system.charging?.maneuverId ?? "")?.system?.signature?.superProfile === "genki";
  const gained = genki ? 0 : Math.max(0, Math.min(sent, (Number(ally.system.ki.max) || 0) - (Number(ally.system.ki.value) || 0)));
  // And the Actions spent on it - Yardrat Genes (4)'s `actionsSpent`.
  await answerFor(actor, "empowered-ally", { allyUuid: ally.uuid, gained, actionsSpent });
  const bonded = ((bondBefore !== ally.uuid) && (actor.getFlag?.("dbu-ttrpg", "bonded")?.uuid === ally.uuid)) ? " &middot; Bonded" : "";
  // Spiritual Pacifist (4): Power stacks, up to the Actions spent, asked once a Round.
  const { pacifistPower } = await import("./chat.mjs");
  await pacifistPower(actor, ally, actionsSpent);
  // Genki: "While you have declared an Attacking Maneuver with this Super Profile for the effects of
  // Energy Charge, if an Ally would give you Ki Points through the Empower Maneuver, instead of gaining
  // those Ki points, you gain an additional Ki Wager that does not count towards your Capacity equal
  // to 1/2 of those Ki Points."
  const charged = ally.items?.get(ally.system.charging?.maneuverId ?? "");
  if (charged?.system?.signature?.superProfile === "genki") {
    const bonus = Math.floor(sent / 2);
    await requestActorUpdate(ally, { "system.charging.bonusWager": (Number(ally.system.charging.bonusWager) || 0) + bonus });
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="dbu-settled-note">Genki: ${Handlebars.escapeExpression(ally.name)} takes no Ki - `
        + `+${bonus} Ki Wager on ${Handlebars.escapeExpression(charged.name)} instead.${bonded}</div>` });
    return true;
  }
  // Spiritual Elite (3): up to 2(Z) more Allies, each their Surgency in Ki Points to this one - theirs to give (chat.mjs).
  const lent = await (await import("./chat.mjs")).empowerAlliesLend(actor, ally);
  await requestActorUpdate(ally, {
    "system.ki.value": Math.min(ally.system.ki.ceiling ?? ally.system.ki.max, ally.system.ki.value + sent + lent.total)
  });
  // And for whoever was given them (Storm of Love (1)) - asked, where it is theirs to choose, on their own client.
  await answerFor(ally, "empowered", { allyUuid: actor.uuid, given: sent, actionsSpent, minion: Boolean(actor.system.minion) });
  // Yardrat-Raised (5): "If an Ally gains Ki Points through your use of the Empower Maneuver, they may regain Life Points equal to 1/2 of
  // the Ki Points regained" - theirs to take, once an Encounter of yours.
  const encounter = game.combat?.id ?? "none";
  if ((actor.system.effects?.slots?.["yardratRaised.heal"] === true) && (Math.floor(gained / 2) > 0)
    && (actor.getFlag?.("dbu-ttrpg", "yardratHealEncounter") !== encounter)) {
    const { askPlayerChoice } = await import("./chat.mjs");
    const life = Math.floor(gained / 2);
    if ((await askPlayerChoice(ally, `${ally.name}: Yardrat-Raised (${actor.name})`,
      [{ value: "yes", label: `${life} Life Points back (once an Encounter)` }, { value: "no", label: "No" }])) === "yes") {
      await actor.setFlag("dbu-ttrpg", "yardratHealEncounter", encounter);
      await requestActorUpdate(ally, { "system.life.value": Math.min(Number(ally.system.life.ceiling ?? ally.system.life.max) || 0, (Number(ally.system.life.value) || 0) + life) });
    }
  }

  // Questing Wisdom (3): the Ally's Power Up or Transformation, out of sequence, offered on this card.
  const { questingOffers, empoweredOffers, trustedAllyOffers, powerGifterOffers } = await import("./chat.mjs");
  // And Refined Combat's Trusted Ally, the Empowering one's; and Power Gifter (2)'s, for 3 Actions.
  const offers = [...questingOffers(ally), ...empoweredOffers(ally, sent), ...await trustedAllyOffers(actor, ally), ...powerGifterOffers(actor, ally, actionsSpent),
    // People of the Spirit (5): "Your target ... may immediately use a Surge of their choice as an Out-of-Sequence Maneuver."
    ...(spiritSurge ? [{ actorUuid: ally.uuid, actorName: ally.name, maneuverId: "surge", maneuverName: "Surge",
      reason: `People of the Spirit - ${actor.name}'s Empower`, surge: true }] : [])];
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-settled-note">${Handlebars.escapeExpression(actor.name)}
      sends <strong>${sent}</strong> Ki Points to
      ${Handlebars.escapeExpression(ally.name)}
      <em>${full ? "Full Empowerment" : "Capacity untouched"}${bonded}</em>${lent.said
        ? ` &middot; ${Handlebars.escapeExpression(lent.said)}` : ""}</div>`,
    ...(offers.length ? { flags: { "dbu-ttrpg": { oosOffers: offers } } } : {})
  });

  return true;
}

/**
 * The Grappler lets go: "the Grappler can end a Grapple as an Instant Maneuver on their
 * turn."
 *
 * An Instant Maneuver, so it is bound by the rule that governs those - one cannot follow
 * another - and recorded as one afterwards, which is what holds the next.
 */
export async function releaseGrapple(actor) {
  const partner = fromUuidSync(actor.system.grapple?.partner ?? "");
  if (!partner) {
    ui.notifications.warn(`${actor.name} is not in a Grapple.`);
    return false;
  }
  if (actor.system.grapple.role !== "grappler") {
    ui.notifications.warn(
      `Only the Grappler can end a Grapple. ${actor.name} is the Grappled, and has to `
      + "escape it.");
    return false;
  }
  if (!isTheirTurn(actor)) {
    ui.notifications.warn(`${actor.name} can only end a Grapple on their own turn.`);
    return false;
  }

  const blocked = whyNotAnotherInstant(actor);
  if (blocked) {
    ui.notifications.warn(`${actor.name}: ${blocked}`);
    return false;
  }

  const { endGrapple } = await import("./chat.mjs");
  await endGrapple(actor, partner);

  const card = await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-settled-note">${Handlebars.escapeExpression(actor.name)}
      lets go of ${Handlebars.escapeExpression(partner.name)}
      <em>Grapple ended &middot; Instant Maneuver</em></div>`
  });

  await recordManeuverType(actor, "instant", { messageId: card?.id });
  return true;
}

/**
 * The Grappled tries to break free: "by spending 1 Action, the Grappled can make a
 * Grapple Check against the Grappler. If they win, they escape the Grapple. For each
 * Action spent after the first, increase the Dice Score of their Grapple Check by 1(T)
 * until the end of their turn."
 *
 * Not a Maneuver - Actions spent, and nothing else - so the Instant rule does not touch
 * it and neither does a usage limit.
 *
 * The Check is opened with the Grappler as challenger however it was started, because
 * the roles in a Grapple do not swap. Which is also what settles a tie: the Defender
 * takes one, and within a Grapple the Defender is always the Grappled.
 */
export async function escapeGrapple(actor, { free = false } = {}) {
  const grappler = fromUuidSync(actor.system.grapple?.partner ?? "");
  if (!grappler) {
    ui.notifications.warn(`${actor.name} is not in a Grapple.`);
    return false;
  }
  if (actor.system.grapple.role !== "grappled") {
    ui.notifications.warn(
      `Only the Grappled escapes a Grapple. ${actor.name} is the Grappler, and can end `
      + "it instead.");
    return false;
  }

  // Personal Space (2): "This counts as spending 1 Action for the effects of Escaping a Grapple" - none paid, the attempt counted.
  if (!free && game.combat?.started && (actionsLeft(actor, "standard") < 1)) {
    ui.notifications.warn(`${actor.name} has no Actions left this round.`);
    return false;
  }

  // One Action, one Check. Not a number bought in advance: the Actions after the first
  // buy a bonus on the attempts that follow, and you only make a second because the
  // first one lost - which a player cannot know until they have made it.
  if (!free && !await spendActions(actor, 1, "standard")) return false;

  // What the earlier attempts this turn are worth to this one, read before this attempt
  // is counted: the first is made at no bonus, which is what "each Action spent after the
  // first" means.
  const already = actor.system.grapple.escapeActions ?? 0;
  await actor.update({ "system.grapple.escapeActions": already + 1 });

  const { postGrappleCheck } = await import("./chat.mjs");
  await postGrappleCheck(grappler, actor, {
    maneuverName: "Escaping a Grapple",
    kind: "escape",
    earlierAttempts: already,
    // The Grappled is the one doing something, so the card speaks for them even though
    // the Grappler is its challenger.
    speaker: ChatMessage.getSpeaker({ actor }),
    reason: free ? `Personal Space: ${actor.name} tries to break free`
      : already
      ? `${actor.name} tries again - attempt ${already + 1} this turn`
      : `${actor.name} spends an Action to break free`
  });

  return true;
}



/**
 * Whether to drop a stack of Power before gaining one.
 *
 * "You may remove a stack of Power before applying this effect." It looks like giving
 * something away and is not: two is the ceiling, so at two the gain would do nothing, and
 * what dropping one buys is a fresh clock on the stack you take back.
 *
 * @returns {Promise<?boolean>} true to drop one, false to keep them, null if the Maneuver
 *                              was backed out of
 */
async function askDropPower(actor) {
  const { stacks = 0, max = 0 } = actor.system.resources?.power ?? {};
  const full = max && (stacks >= max);

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: "Power Up" },
    content: `<p>${Handlebars.escapeExpression(actor.name)} holds
        <strong>${stacks}</strong> stack(s) of Power.</p>
      <p class="dbu-respond-hint">${full
        ? "You are at the most Power you can hold, so gaining a stack does nothing on its "
          + "own. Drop the oldest and the one you take back starts its clock again."
        : "Dropping the oldest and taking a fresh stack back leaves you with as many as "
          + "you have now, on a clock that runs from this turn."}</p>`,
    buttons: [
      { action: "drop", label: "Drop the oldest first" },
      { action: "keep", label: "Keep them all" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  if (!chosen || (chosen === "cancel")) return null;
  return chosen === "drop";
}

/**
 * Which Damage Attribute an attack is made with: the Foundation's own, or one something
 * worn offers in its place.
 *
 * @returns {Promise<?object|false>} `{label, value}` for the Wound Roll to use, false for
 *                                    the Foundation's own, null if backed out of
 */
/**
 * What a Signature Technique asks at Attack Declaration, all in one dialog where it can be: the
 * answers its features need that are the table's or the player's to give.
 *
 *   Transformation Boost  "if you are in a Form or Transcended Enhancement" - ticked where they are
 *                         (transformations.mjs inAFormOrTranscended), theirs to change
 *   Giga Flare            "Spend up to 2 Actions", 2(T) Ki and 2 Energy Charges each
 *   Super Combination     "any number of additional Actions", a rank of Alotta Lotta Attacks and
 *                         Peppering Blows and an Energy Charge each
 *   Powerbomb             whether to end the Grapple after, for its Wound
 *   Splitting             the other Opponents it is aimed at: those targeted, up to its limit
 *   two Areas             Multi-Profile with two AoEs: "the player picks"
 *
 * @returns {Promise<?object>} the answers to add to the declaration, or null if cancelled
 */
/**
 * Whether Energy Control (2)'s 2(T) Ki for a rank of Homing can be paid on top of the attack's own price, as it will be made: its Ki
 * Point Cost with its Ki Wager, less Energy Control (1)'s 2(T) where that is open. Paid from Ki (and an Adversary's Narrative Stamina), or
 * from Divine Ki where the sheet spends it - each a payment of its own - and within the Capacity left (Divine Ki at half the Rate).
 * `{ ok, cost, why }`.
 */
async function energyHomingAffordable(actor, technique, declared) {
  const tier = Math.max(1, Number(actor.system.tierOfPower) || 1);
  const cost = 2 * tier;
  const slots = actor.system.effects?.slots ?? {};
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const costOff = (slots["energyControl.cost"] === true)
    && ((slots["techniqueMaster.freeControl"] === true) || (actor.getFlag?.("dbu-ttrpg", "energyControlCostRound") !== round)) ? 2 * kiCostTier(actor) : 0;
  // Its Ki Wager already in it (maneuverKiCost); Energy Control (1) takes off the cost, never the wager - near enough here, as it is a bound.
  const price = Math.max(0, (Number(maneuverKiCost(technique, declared, actor)) || 0) - costOff);
  const { staminaForKi } = await import("./adversary.mjs");
  const ki = (Number(actor.system.ki?.value) || 0) + (Number(staminaForKi(actor)) || 0);
  const divine = actor.system.divineKi;
  // The attack's price in Divine Ki where its chip says so; the Homing in whichever can pay it (its own chip).
  const divineOn = Boolean(divine?.active);
  const divineLeft = Number(divine?.value) || 0;
  const capacity = Number(actor.system.capacity?.remaining) || 0;
  // The price paid first - in Divine Ki where the sheet spends it and there is enough, else in Ki - then the Homing the same way.
  const priceDivine = divineOn && (declared?.costPool === "dkp") && (divineLeft >= price);
  const kiAfter = ki - (priceDivine ? 0 : price);
  const divineAfter = divineLeft - (priceDivine ? price : 0);
  const capacityAfter = capacity - (priceDivine ? Math.ceil(price / 2) : price);
  const homingDivine = divineOn && (divineAfter >= cost);
  if (!homingDivine && (kiAfter < cost)) {
    return { ok: false, cost, why: `${cost} Ki Points for it, after the attack's ${price}: ${Math.max(0, kiAfter)} left` };
  }
  const capacityNeed = homingDivine ? Math.ceil(cost / 2) : cost;
  if (capacityAfter < capacityNeed) {
    return { ok: false, cost, why: `${capacityNeed} Capacity for it, after the attack's: ${Math.max(0, capacityAfter)} left this Round` };
  }
  return { ok: true, cost, why: "" };
}

/**
 * An attack with the All Out Super Profile as it is paid, and as its window shows it: all of the Ki, up to the Max Capacity, the cost aside (maneuvers.mjs
 * allOutWager), and only the cost off what Capacity is left. Null without it, or where its Prerequisite - Injured or worse - is not met. `listed`:
 * its cost as it came to for this use - a Free Flowing Stance's user aimed at, Energy Control... -, once that is known; as the Maneuver says till then.
 */
export function asAllOut(actor, maneuver, declared, modifiersKi = 0, listed = null) {
  if (!declared || (maneuver?.superProfile !== "all-out") || !["injured", "critical"].includes(effectThreshold(actor))) return null;
  const cost = listed ?? maneuverKiCost(maneuver, { ...declared, kiWager: 0, desperationLife: 0 }, actor);
  const wager = allOutWager(actor, declared, cost, { godManeuver: Boolean(maneuver.godManeuver), modifiersKi });
  return { wager, maneuver: { ...maneuver, capacityCost: cost, wagerIgnoresCapacity: true },
    declared: { ...declared, kiWager: wager + desperationLifeOf(declared), wagerFromLife: false, wagerIgnoresCapacity: true } };
}

/**
 * Why a Maneuver's price in Ki cannot be paid, or "" - asked before anything else of its use is paid (its Modifiers, a Called Shot's
 * Action): by the pool its Ki Point Cost's chip chose, or by any where none was (ki-pools.mjs kiPayers). Not where something else pays
 * it - a piloted Vehicle, Evil Points, Stored Ki - nor a God Maneuver's, its wager paid apart (spendManeuverCost); nor a Capacity worked
 * out later (Perfect Strike's half): its Ki alone then.
 */
export function priceShort(actor, maneuver, declared, price, modifierKi = Number(declared?.modifierKi) || 0) {
  const need = Math.max(0, Number(price) || 0);
  if (!need || pilotedBy(actor) || maneuver?.godManeuver || ["ep", "sk"].includes(declared?.costPool)) return "";
  const perfect = maneuver?.ultimate && (declared?.advantages ?? []).includes("perfect-strike");
  // All Out's Ki Wager ignores the Capacity: what of the price is that wager.
  const beyond = (!declared?.wagerIgnoresCapacity || declared.wagerFromLife || declared.wagerFromDivine) ? 0
    : Math.max(0, (Number(declared.kiWager) || 0) - desperationLifeOf(declared));
  // The Ki Point Cost in Divine Ki with a Ki Wager in Ki: two instances of paying, each asked of its own - the two together were asked of the Divine Ki, and
  // the window would not declare it (found playing Sereh, 2026-12-25). What the Modifiers cost is Ki. An effect that takes some off it paid so, taken off.
  if ((declared?.costPool === "dkp") && actor?.system?.divineKi?.active && ["ki", "ns"].includes(declared.wagerPool)) {
    const wager = (declared.wagerFromLife || declared.wagerFromDivine) ? 0 : Math.max(0, (Number(declared.kiWager) || 0) - desperationLifeOf(declared));
    const inKi = Math.min(need, wager + Math.max(0, Number(modifierKi) || 0));
    const listed = need - inKi;
    const least = maneuver?.attacking ? Math.max(0, attackKiFloor(maneuver, declared, actor) - wager) : listed;
    const off = divineCostLess(actor, declared.profile, { cost: listed, floor: least, apart: Number(declared.kiSpent) || 0 });
    const inDivine = listed - off;
    const asked = (id, amount, capacity) => kiPayers(actor, { amount, capacity: perfect ? 0 : capacity }).find(each => each.id === id);
    // The wager's own pool: Ki, or an Adversary's Narrative Stamina and Ki past it.
    const divine = asked("dkp", inDivine, inDivine), ki = asked((declared.wagerPool === "ns") ? "ns" : "ki", inKi, Math.max(0, inKi - beyond) + Math.ceil(inDivine / 2));
    return (divine && !divine.ok && divine.why) || (inKi && ki && !ki.ok && ki.why) || "";
  }
  const payers = kiPayers(actor, { amount: need, capacity: perfect ? 0 : Math.max(0, need - beyond),
    divineLess: maneuver?.attacking ? divineCostLess(actor, declared?.profile, { cost: need, floor: attackKiFloor(maneuver, declared, actor),
      apart: attackKiApart(declared) + Math.max(0, Number(modifierKi) || 0) }) : 0 });
  // The Ki Wager by a chip of its own (the user's, 2026-11-29): where either is Narrative Stamina, the two together as Stamina and Ki.
  const split = declared?.wagerPool && (declared.wagerPool !== (declared.costPool || "ki")) && [declared.costPool, declared.wagerPool].includes("ns");
  const pool = split ? "ns" : declared?.costPool;
  const wanted = pool ? payers.filter(each => each.id === pool) : payers;
  return wanted.some(each => each.ok) ? "" : (wanted[0]?.why || `${need} Ki Points`);
}

/**
 * The Damage Attributes an attack may use in place of its Foundation's: what is worn offers, Majin See, Majin Do's on a Copied Technique
 * ("either your Force or Magic Modifier" - whichever is not the Foundation's own), Brutal Blitz's Agility after a full Charging Assault.
 */
function damageAttributeChoices(actor, maneuver, declared) {
  const copiedAttribute = maneuver.copiedEffects && (actor.system.effects?.slots?.["quickLearner.copiedAttribute"] === true);
  const offers = [
    ...damageAttributeOffers(Array.from(actor.items ?? []), maneuver),
    ...(copiedAttribute ? ["force", "magic"].filter(key => key !== DBUCharacterData.FOUNDATIONS[declared.foundation]?.attribute)
      .map(attribute => ({ attribute, source: "Copied Technique" })) : []),
    // Brutal Blitz: "If you move a number of Squares equal to your Boosted Speed through the
    // effects of Charging Assault, you may use your Agility as the Damage Attribute."
    ...(((declared.advantages ?? []).includes("brutal-blitz")
      && ((Number(declared.squaresCharged) || 0) >= (Number(actor.system.speed?.boosted) || Infinity)))
      ? [{ attribute: "agility", source: "Brutal Blitz" }] : [])
  ];
  return offers;
}

/**
 * Whose the choice of an Energy Charge or an Advantage on a Signature Technique is: Quick to Master's (2) or Earthling-Raised's (3) - or Genetic
 * Focus: Earthling's (4), the same for an Adaptation Point, where neither free one is had. Its id and its effect's number.
 */
function raisedByOf(actor) {
  return [["quick-to-master", 2], ["earthling-raised", 3], ["genetic-focus-earthling", 4]].find(([id]) => Array.from(actor?.items ?? [])
    .some(each => each.flags?.["dbu-ttrpg"]?.sourceId === id)) ?? ["earthling-raised", 3];
}

/** What Earthling-Raised's search picked - "charge", an Advantage's id - or "" where nothing was. */
function earthlingPicked(form) {
  const input = form.querySelector("[data-earthling-search]");
  if (!input) return "";
  // Its box unticked: not taken, whatever is typed.
  const on = form.querySelector('input[name="earthlingOn"]');
  if (on && !on.checked) return "";
  if (input.dataset.picked) return input.dataset.picked;
  const typed = String(input.value ?? "").trim().toLowerCase();
  if (!typed) return "";
  return [...form.querySelectorAll("[data-earthling-list] [data-feature-option]")]
    .find(option => String(option.dataset.name ?? "").toLowerCase().startsWith(typed))?.dataset.featureOption ?? "";
}

export async function askTechniqueDeclaration(actor, technique, declared, target, { joining = false, build = false, preset = undefined,
                                                                         maybeUltimate = false } = {}) {
  // `build` (the attack window, the user's 2026-12-03): its fields drawn into the window's Effects instead of a window of their own -
  // {html, render(root), read(form)}, or null where there are none. `preset`: what the window's fields answered, nothing asked.
  // `maybeUltimate`: a Super the window may make an Ultimate (Ascended Signature, its box in the Options) - an Ultimate's fields drawn
  // too, shown while that box is ticked (the user's, 2026-12-04).
  const ultimate = Boolean(technique.ultimate || maybeUltimate);
  const onlyUltimate = (maybeUltimate && !technique.ultimate) ? ' data-aw-when="ask-ascendedSignature" hidden' : "";
  // Each Trait's field with its printed effect on hover (the user's).
  const { traitEffectLine } = await import("./racial.mjs");
  const tip = (id, n) => {
    const line = traitEffectLine(actor, id, n);
    return line ? ` data-tooltip="${Handlebars.escapeExpression(line)}"` : "";
  };
  const has = id => (declared.advantages ?? []).includes(id);
  const ranks = id => (declared.advantages ?? []).filter(entry => entry === id).length;
  const answers = {};
  // An Advantage added for this use that asks a choice of its own (Trick Attack's Skill...): the choice beside it in its row, once it is
  // picked (the user's, 2026-12-04 - no window after declaring); `data-choice-of` the field that picks it. Read into `answers.choices`.
  const { featureChoiceOptions } = await import("./technique.mjs");
  const sigNow = { foundation: declared.foundation ?? "", features: (declared.advantages ?? []).map(id => ({ id })) };
  const choicesOf = def => (def?.choose && !(technique.featureChoices ?? {})[def.id])
    ? featureChoiceOptions(def, { ranks: 1, actor, sig: sigNow }) : [];
  const choiceSelect = (field, defs) => {
    const map = Object.fromEntries(defs.map(def => [def.id, choicesOf(def)]).filter(([, list]) => list.length));
    return Object.keys(map).length ? `<select name="${field}Choice" data-choice-of="${field}"
      data-choices="${Handlebars.escapeExpression(JSON.stringify(map))}" hidden></select>` : "";
  };
  // Its choice once declared: the row's, else asked in a window (a joiner's, or none drawn); null when put away.
  const choiceAnswered = async (field, def, title) => {
    const offered = featureChoiceOptions(def, { ranks: 1, actor,
      sig: { foundation: declared.foundation ?? "", features: (declared.advantages ?? []).map(id => ({ id })) } });
    const typed = answers.choices?.[field];
    if (offered.some(([value]) => value === typed)) return typed;
    // A rehearsal (the window's Strike and Wound): no window - its first choice stands in.
    if (declared.dry) return offered[0]?.[0] ?? null;
    const picked = offered.length ? await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title }, content: "",
      buttons: [...offered.map(([value, label]) => ({ action: value, label })), { action: "cancel", label: "Cancel" }],
      rejectClose: false
    }) : null;
    return offered.some(([value]) => value === picked) ? picked : null;
  };
  const fields = [];
  const tier = actor.system.tierOfPower ?? 1;
  const left = actionsLeft(actor, "standard");

  // Final Chance: "if you are below the Injured Health Threshold, you may reduce your Life Points to
  // 0 at Attack Declaration to increase the Ki Wager by an equal amount" - outside every limit on the
  // wager, and no Capacity spent on it (the user's rulings).
  const life = Number(actor.system.life?.value) || 0;
  if (has("final-chance") && ultimate && ["injured", "critical"].includes(effectThreshold(actor))
    && (life > 0)) {
    fields.push(`<label class="dbu-respond-option"${onlyUltimate}><input type="checkbox" name="finalChance"/>
      <span class="dbu-respond-name">Final Chance: Life Points to 0, +${life} Ki Wager</span>
      <span class="dbu-respond-source">not Defeated until this attack is done</span></label>`);
  }
  if (has("transformation-boost") && ultimate) {
    fields.push(`<label class="dbu-respond-option"${onlyUltimate}><input type="checkbox" name="transformed"${inAFormOrTranscended(actor) ? " checked" : ""}/>
      <span class="dbu-respond-name">In a Form or Transcended Enhancement</span>
      <span class="dbu-respond-source">Transformation Boost: +1 Energy Charge</span></label>`);
  }
  // Its Super Profile's own numbers - Giga Flare's and Super Combination's extra Actions: the attack window's Options, not its Effects (the
  // user's, 2026-12-04 - as Karmic Assault's are); with the rest in a window of its own.
  const optionFields = [];
  const superProfile = technique.superProfile ?? "";
  if (superProfile === "giga-flare") {
    const most = Math.min(2, left - (technique.actionCost ?? 1));
    optionFields.push(`<label class="dbu-aw-opt"><span>Extra Actions</span>
      <input type="number" name="gigaFlare" value="0" min="0" max="${Math.max(0, most)}"/><em>each 2(T) KP and 2 Energy Charges</em></label>`);
  }
  if (superProfile === "super-combination") {
    const most = Math.max(0, left - (technique.actionCost ?? 1));
    optionFields.push(`<label class="dbu-aw-opt"><span>Extra Actions</span>
      <input type="number" name="superCombination" value="0" min="0" max="${most}"/><em>each a rank of Alotta Lotta Attacks and Peppering
      Blows, and an Energy Charge</em></label>`);
  }
  const grapple = actor.system.grapple ?? {};
  if (has("powerbomb") && target && (grapple.role === "grappler") && (grapple.partner === target.uuid)) {
    fields.push(`<label class="dbu-respond-option"><input type="checkbox" name="powerbomb"/>
      <span class="dbu-respond-name">Powerbomb: end the Grapple after this attack</span>
      <span class="dbu-respond-source">+1/2 Might Wound per rank; no Grapple until your next turn</span></label>`);
  }
  // "While the Grappler in a Grapple, if you use ... a Signature Technique with the Powerbomb Advantage, double your Might for the effects of the
  // Powerbomb Advantage" (powerbomb.doubleMight) - once an Encounter.
  if (has("powerbomb") && !joining && target && (grapple.role === "grappler") && (grapple.partner === target.uuid)
    && (actor.system.effects?.slots?.["powerbomb.doubleMight"] === true) && (actor.getFlag?.("dbu-ttrpg", "powerbombDoubled") !== (game.combat?.id ?? "none"))) {
    fields.push(`<label class="dbu-respond-option"><input type="checkbox" name="powerbombDouble"/>
      <span class="dbu-respond-name">Powerbomb: double your Might for it</span>
      <span class="dbu-respond-source">with Powerbomb ticked; once an Encounter</span></label>`);
  }
  // Majin Malice: "If you would use an Ultimate Signature Technique, you may apply up to 5 ranks of Backlash to that
  // Signature Technique. For each rank of Backlash added, increase the Wound Roll of that Signature Technique by 2(T)."
  // At most 5 between them and its own; once an Encounter.
  const malice = ultimate && (actor.system.effects?.slots?.["malice.backlash"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "maliceBacklash") !== (game.combat?.id ?? "none"));
  const maliceMost = Math.max(0, 5 - ranks("backlash"));
  if (malice && maliceMost) {
    fields.push(`<label class="dbu-respond-option"${tip("majin-malice", 2)}${onlyUltimate}><span class="dbu-respond-name">Majin Malice: Backlash ranks</span>
      <input type="number" name="maliceBacklash" value="0" min="0" max="${maliceMost}"/>
      <span class="dbu-respond-source">each +2(T) Wound, 2(bT) Life Points after</span></label>`);
  }
  // Majin Mentality: "If you use a Signature Technique, increase the Wound Roll of that Attacking Maneuver by 1/2 (rounded
  // up) of your Scholarship or Personality Modifier (whichever is higher)." Once a Round.
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const atts = actor.system.attributes ?? {};
  const mentalityWound = Math.ceil(Math.max(Number(atts.scholarship?.mod) || 0, Number(atts.personality?.mod) || 0) / 2);
  if ((actor.system.effects?.slots?.["mentality.signature"] === true) && (actor.getFlag?.("dbu-ttrpg", "mentalityRound") !== round)
    && mentalityWound > 0) {
    fields.push(`<label class="dbu-respond-option"${tip("majin-mentality", 2)}><input type="checkbox" name="mentality"/>
      <span class="dbu-respond-name">Majin Mentality: +${mentalityWound} Wound</span>
      <span class="dbu-respond-source">once a Round</span></label>`);
  }
  // Majin See, Majin Do: "When you target an Opponent with a Copied Technique, make a Morale Clash against them. If you
  // win, they have Guard Down against this Attacking Maneuver." Once an Encounter.
  if (technique.copiedEffects && target && (actor.system.effects?.slots?.["quickLearner.moraleClash"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "moraleClashed") !== (game.combat?.id ?? "none"))) {
    fields.push(`<label class="dbu-respond-option"${tip("majin-see-majin-do", 4)}><input type="checkbox" name="moraleGuard"/>
      <span class="dbu-respond-name">Majin See, Majin Do: Morale Clash</span>
      <span class="dbu-respond-source">won, Guard Down against this attack</span></label>`);
  }
  // Neko Mimicry (5): "If you use a Copied Technique possessed by a Character" - an Ally's, the United Attack free of its
  // Action for them; an Opponent's, the Morale Clash. Once a Round; whose it was, on the scene (by name for an older copy).
  const mimicry = technique.copiedEffects && (actor.system.effects?.slots?.["mimicry.owner"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "mimicryOwnerRound") !== round) ? mimicryOwner(actor, technique) : null;
  if (mimicry) {
    fields.push(`<label class="dbu-respond-option"${tip("neko-mimicry", 5)}><input type="checkbox" name="mimicry"/>
      <span class="dbu-respond-name">Neko Mimicry: ${Handlebars.escapeExpression(mimicry.name)}</span>
      <span class="dbu-respond-source">${(mimicry.kind === "ally") ? "United Attack without an Action"
        : "Morale Clash, won: Guard Down for this attack"}</span></label>`);
  }
  // Earthling-Raised: "When you use the Signature Technique Maneuver, for this instance of using your chosen Signature
  // Technique, you may either: Apply an Energy Charge to that Attacking Maneuver. Add a single Advantage with a TP cost of
  // up to 10 TP to your chosen Signature Technique." Every time; one with a choice of its own - Trick Attack's Skill - has
  // it asked once picked (the user's). One it has already, short of its last rank, is offered its next - at that rank's
  // price (the user's).
  let earthlingOffered = [];
  // Whose it is, for its name and its line.
  const raisedBy = raisedByOf(actor);
  const raisedName = getTrait(raisedBy[0])?.name ?? "Earthling-Raised";
  const earthlingFree = actor.system.effects?.slots?.["signature.earthlingRaised"] === true;
  const earthlingPaid = !earthlingFree && (actor.system.effects?.slots?.["focusEarthling.signature"] === true)
    && ((Number(actor.system.resources?.adaptation?.stacks) || 0) > 0);
  if (earthlingFree || earthlingPaid) {
    const { featureCatalogue, featureTP, maxRanks } = await import("./technique.mjs");
    earthlingOffered = featureCatalogue(actor).advantages.filter(def => (def.choose !== "text") && (ranks(def.id) < maxRanks(def)))
      // The next rank's own price - featureTP reads 0 ranks as 1, so a first rank is priced on its own.
      .map(def => ({ def, rank: ranks(def.id) + 1,
        tp: ranks(def.id) ? featureTP(def, ranks(def.id) + 1) - featureTP(def, ranks(def.id)) : featureTP(def, 1) }))
      .filter(entry => (entry.tp > 0) && (entry.tp <= 10));
    const escape = Handlebars.escapeExpression;
    // A search over them rather than a list (the user's: there are many, and the name is known): typed, the ones it
    // starts; nothing typed, nothing taken.
    // One row (the user's, 2026-12-04): its box - [Triggered], taken or not - its name, its search beside them.
    fields.push(`<div class="dbu-respond-option dbu-ua-search dbu-aw-search-row"${tip(...raisedBy)}>
      <input type="checkbox" name="earthlingOn"/>
      <span class="dbu-respond-name">${Handlebars.escapeExpression(raisedName)}${earthlingPaid ? " (an Adaptation Point)" : ""}</span>
      <div class="gear-add-quality">
        <input type="text" class="gear-quality-search" data-earthling-search autocomplete="off"
               placeholder="Energy Charge, or an Advantage (10 TP or less)"/>
        <ol class="gear-quality-list" data-earthling-list hidden>
          <li class="gear-quality-option" data-feature-option="charge" data-name="Energy Charge">An Energy Charge</li>
          ${earthlingOffered.map(({ def, rank, tp }) => `<li class="gear-quality-option" data-feature-option="${escape(def.id)}"
            data-name="${escape(def.name)}" data-tooltip="${escape(def.summary ?? def.description ?? "")}">${escape(def.name)}${
            (rank > 1) ? ` (rank ${rank})` : ""}<span class="gear-quality-cost">${tp} TP</span></li>`).join("")}
          <li class="gear-quality-none" data-feature-none hidden>None starts with that.</li>
        </ol>
      </div>${choiceSelect("earthling", earthlingOffered.map(entry => entry.def))}</div>`);
  }
  // Quick Thinking (3): a Technique not Copied - "you may add a single Advantage with a TP cost of up to 10 TP to your chosen
  // Signature Technique if one of your Copied Techniques possesses that Advantage". Every use; its next rank where it has it.
  let thinkingOffered = [];
  if (!technique.copiedEffects && (actor.system.effects?.slots?.["quickThinking.advantage"] === true)) {
    const { featureCatalogue, featureTP, maxRanks } = await import("./technique.mjs");
    const copied = new Set(Array.from(actor.items ?? []).filter(item => (item.type === "maneuver") && countsAsCopied(item))
      .flatMap(item => (item.system?.signature?.features ?? []).map(entry => entry.id)));
    thinkingOffered = featureCatalogue(actor).advantages.filter(def => copied.has(def.id) && (def.choose !== "text")
      && (ranks(def.id) < maxRanks(def)))
      .map(def => ({ def, rank: ranks(def.id) + 1,
        tp: ranks(def.id) ? featureTP(def, ranks(def.id) + 1) - featureTP(def, ranks(def.id)) : featureTP(def, 1) }))
      .filter(entry => (entry.tp > 0) && (entry.tp <= 10));
    if (thinkingOffered.length) {
      const escape = Handlebars.escapeExpression;
      fields.push(`<label class="dbu-respond-option"${tip("quick-thinking", 3)}><span class="dbu-respond-name">Quick Thinking</span>
        <select name="quickThinking"><option value="">None</option>${thinkingOffered.map(({ def, rank, tp }) =>
          `<option value="${escape(def.id)}">${escape(def.name)}${(rank > 1) ? ` (rank ${rank})` : ""} - ${tp} TP</option>`).join("")}</select>
        ${choiceSelect("quickThinking", thinkingOffered.map(entry => entry.def))}
        <span class="dbu-respond-source">a Copied Technique's Advantage, this use</span></label>`);
    }
  }
  // Stand Out Animal's Clever: "When you use the Signature Technique Maneuver, add a single Advantage with a TP cost of up to 10 TP to your chosen
  // Signature Technique"; Stand Out Alien (3): the same "When you use a Full Power Signature" - once a Round between them, its next rank where it
  // has it.
  let standOutOffered = [];
  const standOutOpen = !joining && (actor.getFlag?.("dbu-ttrpg", "standOutAdvantageRound") !== round)
    && ((actor.system.effects?.slots?.["standOut.advantage"] === true)
      || ((actor.system.effects?.slots?.["standOut.fullPowerAdvantage"] === true) && Boolean(technique.fullPower)));
  if (standOutOpen) {
    const { featureCatalogue, featureTP, maxRanks } = await import("./technique.mjs");
    standOutOffered = featureCatalogue(actor).advantages.filter(def => (def.choose !== "text") && (ranks(def.id) < maxRanks(def)))
      .map(def => ({ def, rank: ranks(def.id) + 1,
        tp: ranks(def.id) ? featureTP(def, ranks(def.id) + 1) - featureTP(def, ranks(def.id)) : featureTP(def, 1) }))
      .filter(entry => (entry.tp > 0) && (entry.tp <= 10));
    if (standOutOffered.length) {
      const escape = Handlebars.escapeExpression;
      fields.push(`<label class="dbu-respond-option" data-tooltip="An Advantage of up to 10 TP, this use - once a Round">
        <span class="dbu-respond-name">Stand Out</span>
        <select name="standOutAdvantage"><option value="">None</option>${standOutOffered.map(({ def, rank, tp }) =>
          `<option value="${escape(def.id)}">${escape(def.name)}${(rank > 1) ? ` (rank ${rank})` : ""} - ${tp} TP</option>`).join("")}</select>
        ${choiceSelect("standOutAdvantage", standOutOffered.map(entry => entry.def))}
        <span class="dbu-respond-source">up to 10 TP, this use</span></label>`);
    }
  }
  // "If you use a Signature Technique with the Efficiency Advantage or 2+ ranks of the Homing Advantage, add a single Advantage with a TP
  // cost of up to 10 TP to that Signature Technique" - once a Round (`signature.efficientAdvantage`, Refined Control (6)); its next rank
  // where it has it.
  // In the same window as all else that adds an Advantage (the user's, 2026-11-28): shown whenever it may be used this Round, open only
  // while the attack qualifies - its own Advantages and what this window adds (Energy Control's Homing, Flexible Technique's Efficiency,
  // Quick Thinking's and Earthling-Raised's pick), followed live (render, below).
  let efficientOffered = [];
  if (!joining && (actor.system.effects?.slots?.["signature.efficientAdvantage"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "efficientAdvantageRound") !== round)) {
    const { featureCatalogue, featureTP, maxRanks } = await import("./technique.mjs");
    efficientOffered = featureCatalogue(actor).advantages.filter(def => (def.choose !== "text") && (ranks(def.id) < maxRanks(def)))
      .map(def => ({ def, rank: ranks(def.id) + 1,
        tp: ranks(def.id) ? featureTP(def, ranks(def.id) + 1) - featureTP(def, ranks(def.id)) : featureTP(def, 1) }))
      .filter(entry => (entry.tp > 0) && (entry.tp <= 10));
    if (efficientOffered.length) {
      const escape = Handlebars.escapeExpression;
      fields.push(`<label class="dbu-respond-option" data-efficient-box data-base-efficiency="${ranks("efficiency")}" data-base-homing="${ranks("homing")}"
        data-tooltip="Efficiency or 2+ ranks of Homing: an Advantage of up to 10 TP, this use - once a Round">
        <span class="dbu-respond-name">An Advantage</span>
        <select name="efficientAdvantage" data-efficient-pick><option value="">None</option>${efficientOffered.map(({ def, rank, tp }) =>
          `<option value="${escape(def.id)}">${escape(def.name)}${(rank > 1) ? ` (rank ${rank})` : ""} - ${tp} TP</option>`).join("")}</select>
        ${choiceSelect("efficientAdvantage", efficientOffered.map(entry => entry.def))}
        <span class="dbu-respond-source">up to 10 TP, this use</span></label>`);
    }
  }
  // Energy Control (2): "you may spend 2(T) Ki Points to apply a rank of the Homing Advantage" - a toggle here, beside the rest that adds
  // an Advantage (the user's, 2026-11-28): a Technique with no Area of Effect, below its 3 ranks, once a Round. Paid with the price
  // (chat.mjs energyControlAsk, `energyHomingAsked`).
  const homingArea = declared.area ?? declared.technique?.area ?? (await import("./maneuvers.mjs")).PROFILES[declared.profile]?.area;
  const energyHomingOpen = !joining && (actor.system.effects?.slots?.["energyControl.homing"] === true) && !homingArea && (ranks("homing") < 3)
    && (actor.getFlag?.("dbu-ttrpg", "energyControlHomingRound") !== round);
  // Where its 2(T) cannot be paid on top of the attack's own price - the Ki (and an Adversary's Narrative Stamina), or the Divine Ki
  // where the sheet spends it; and the Capacity left - shown off and not to be ticked (the user's, 2026-11-28). The price as it will be
  // made: its Ki Point Cost and Ki Wager, Energy Control (1)'s 2(T) off where it is open.
  const homingPay = energyHomingOpen ? await energyHomingAffordable(actor, technique, declared) : null;
  if (energyHomingOpen) {
    const escape = Handlebars.escapeExpression;
    const off = !homingPay.ok;
    fields.push(`<label class="dbu-respond-option${off ? " dbu-dim" : ""}"${off ? ` data-tooltip="${escape(homingPay.why)}"` : tip("energy-control", 2)}>
      <input type="checkbox" name="energyHoming" data-energy-homing${off ? " disabled" : ""}/>
      <span class="dbu-respond-name">Energy Control</span><span class="dbu-respond-source">a rank of Homing - ${homingPay.cost} Ki${
        off ? " (cannot pay)" : ""}</span>${off ? "" : (await import("./ki-pools.mjs")).kiChipHtml("energyHomingPool")}</label>`);
  }
  // Eye of the Dragon (2): "if this is the first time in the Combat Encounter you have used this Signature Technique, you
  // may apply both effects from the second effect of Quick to Master" - once a Round; the search picks the Advantage.
  const usedTechniques = actor.getFlag?.("dbu-ttrpg", "techniquesUsed");
  const usedHere = (usedTechniques?.combatId === (game.combat?.id ?? "none")) ? (usedTechniques.ids ?? []) : [];
  const eyeBoth = earthlingOffered.length && (actor.system.effects?.slots?.["signature.earthlingBoth"] === true)
    && !usedHere.includes(technique.itemId ?? technique.id) && (actor.getFlag?.("dbu-ttrpg", "eyeBothRound") !== round);
  if (eyeBoth) {
    fields.push(`<label class="dbu-respond-option"${tip("eye-of-the-dragon", 2)}><input type="checkbox" name="eyeBoth"/>
      <span class="dbu-respond-name">Eye of the Dragon: both</span>
      <span class="dbu-respond-source">the Energy Charge too, with the Advantage picked</span></label>`);
  }
  // Way of the Warrior (Quick to Master): "you may reduce your Life Points by up to 10(bT) to gain a free Ki Wager on this
  // Attacking Maneuver equal to the reduction." Every time; no more than the Life Points left.
  const warriorMost = (actor.system.effects?.slots?.["signature.lifeWager"] === true)
    ? Math.min(10 * Math.max(1, Number(actor.system.baseTierOfPower) || 1), Math.max(0, Number(actor.system.life?.value) || 0)) : 0;
  if (warriorMost) {
    fields.push(`<label class="dbu-respond-option"${tip("quick-to-master", 3)}><span class="dbu-respond-name">Way of the Warrior: Life Points</span>
      <input type="number" name="lifeWager" value="0" min="0" max="${warriorMost}"/>
      <span class="dbu-respond-source">as much on the Ki Wager, free</span></label>`);
  }
  // Refined Combat's Power Channeler: "If you target a Studied Opponent with the Signature Technique Maneuver, you may gain a
  // free Energy Charge on that Attacking Maneuver that counts towards the required amount of Energy Charges necessary for the
  // Mandatory Charge Disadvantage. If you do, that Opponent stops being Studied after you complete this Attacking Maneuver."
  // Once a Round - the Earthling-Raised Energy Charge's place, which is one that counts.
  const { isStudiedBy } = await import("./chat.mjs");
  const channeled = Boolean(target) && (actor.system.effects?.slots?.["refined.channeler"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "refined_channeler") !== round) && isStudiedBy(actor, target.uuid) && !declared.earthlingCharge;
  // Grippy Grabbers (4): "If you use a Signature Technique of the Physical or Energy Foundation, you may apply an Energy Charge to that
  // Attacking Maneuver" - once an Encounter.
  const grippy = (actor.system.effects?.slots?.["grippy.charge"] === true) && ["physical", "energy"].includes(declared.foundation ?? "")
    && (actor.getFlag?.("dbu-ttrpg", "grippyChargeEncounter") !== (game.combat?.id ?? "none"));
  if (grippy) {
    fields.push(`<label class="dbu-respond-option"><input type="checkbox" name="grippy"/>
      <span class="dbu-respond-name">Grippy Grabbers: an Energy Charge</span>
      <span class="dbu-respond-source">Once an Encounter</span></label>`);
  }
  if (channeled) {
    fields.push(`<label class="dbu-respond-option"><input type="checkbox" name="channeler"/>
      <span class="dbu-respond-name">Power Channeler: an Energy Charge</span>
      <span class="dbu-respond-source">${Handlebars.escapeExpression(target.name)} no longer Studied after</span></label>`);
  }
  // Questing Wisdom (4): "you may spend up to x(T) Life Points to increase the Wound Roll of that Attacking Maneuver by an
  // equal amount. For this effect, x is equal to twice your number of Tension Stacks." Once a Round; no more than the Life
  // Points left.
  const questingMost = ((actor.system.effects?.slots?.["questing.lifeWound"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "questingLifeRound") !== round))
    ? Math.min(2 * (Number(actor.system.resources?.tension?.stacks) || 0) * Math.max(1, Number(tier) || 1),
      Math.max(0, Number(actor.system.life?.value) || 0)) : 0;
  if (questingMost) {
    fields.push(`<label class="dbu-respond-option"${tip("questing-wisdom", 4)}><span class="dbu-respond-name">Questing Wisdom: Life Points</span>
      <input type="number" name="questingLife" value="0" min="0" max="${questingMost}"/>
      <span class="dbu-respond-source">as much on the Wound Roll</span></label>`);
  }
  // Last Resort (2): "while you are below the Injured Health Threshold, you do not have to pay the Ki Point Cost for that
  // instance of the Signature Technique." Once an Encounter.
  const lastResort = (actor.system.effects?.slots?.["signature.lastResort"] === true)
    && ["injured", "critical"].includes(effectThreshold(actor))
    && (actor.getFlag?.("dbu-ttrpg", "lastResortEncounter") !== (game.combat?.id ?? "none"));
  if (lastResort) {
    fields.push(`<label class="dbu-respond-option"${tip("last-resort", 2)}><input type="checkbox" name="lastResort"/>
      <span class="dbu-respond-name">Last Resort: no Ki Point Cost</span>
      <span class="dbu-respond-source">once an Encounter</span></label>`);
  }
  // Demonic Creativity (3): "you can spend 1 stack of Demonic Power you possess to apply the Condition Advantage to that
  // Attacking Maneuver." Once a Round; not on one that has it already.
  const creative = (actor.system.effects?.slots?.["signature.conditionByPower"] === true) && !has("condition")
    && ((Number(actor.system.resources?.demonicpower?.stacks) || 0) >= 1)
    && (actor.getFlag?.("dbu-ttrpg", "creativeConditionRound") !== round);
  if (creative) {
    const conditionDef = (await import("./technique.mjs")).featureCatalogue().advantages.find(each => each.id === "condition");
    fields.push(`<label class="dbu-respond-option"${tip("demonic-creativity", 3)}><input type="checkbox" name="creativeCondition"/>
      <span class="dbu-respond-name">Demonic Creativity: the Condition Advantage</span>
      ${choiceSelect("creativeCondition", conditionDef ? [conditionDef] : [])}
      <span class="dbu-respond-source">1 stack of Demonic Power, once a Round</span></label>`);
  }
  // Flexible Technique: the Favored Technique's declaration - (1) Accurate and Power Shot traded rank for rank, or Efficiency
  // where it has neither; (2) once an Encounter, another Profile of its Foundation.
  const { isFavoredTechnique } = await import("./data/item-maneuver.mjs");
  // (1) changes its Advantages: the Favored Technique's alone, not a Technique Variant's; (2) its Profile: either's.
  const flexHeld = (actor.system.effects?.slots?.["flexible.technique"] === true) && Boolean(declared.foundation);
  const flexible = flexHeld && isFavoredTechnique(actor, technique.itemId);
  const flexAccMost = flexible ? Math.min(ranks("accurate"), 3 - ranks("power-shot")) : 0;
  const flexPsMost = flexible ? Math.min(ranks("power-shot"), 3 - ranks("accurate")) : 0;
  const flexEfficiency = flexible && !ranks("accurate") && !ranks("power-shot") && !has("inefficiency") && (ranks("efficiency") < 2);
  const flexProfiles = (flexHeld && favoredOf(actor, technique.itemId) && (actor.getFlag?.("dbu-ttrpg", "flexibleProfileEncounter") !== (game.combat?.id ?? "none")))
    ? Object.entries(PROFILES).filter(([id, profile]) => (id !== declared.profile) && profile.label && Array.isArray(profile.foundations)
      && profile.foundations.includes(declared.foundation) && profileOpen(actor, id)).map(([id, profile]) => [id, profile.label]) : [];
  if (flexAccMost) {
    fields.push(`<label class="dbu-respond-option"${tip("flexible-technique", 1)}><span class="dbu-respond-name">Flexible Technique: Accurate to Power Shot</span>
      <input type="number" name="flexAccToPs" value="0" min="0" max="${flexAccMost}"/>
      <span class="dbu-respond-source">ranks, one for one</span></label>`);
  }
  if (flexPsMost) {
    fields.push(`<label class="dbu-respond-option"${tip("flexible-technique", 1)}><span class="dbu-respond-name">Flexible Technique: Power Shot to Accurate</span>
      <input type="number" name="flexPsToAcc" value="0" min="0" max="${flexPsMost}"/>
      <span class="dbu-respond-source">ranks, one for one</span></label>`);
  }
  if (flexEfficiency) {
    fields.push(`<label class="dbu-respond-option"${tip("flexible-technique", 1)}><input type="checkbox" name="flexEfficiency"/>
      <span class="dbu-respond-name">Flexible Technique: a rank of Efficiency</span>
      <span class="dbu-respond-source">4(T) less Ki, never below the Profile's</span></label>`);
  }
  if (flexProfiles.length) {
    fields.push(`<label class="dbu-respond-option"${tip("flexible-technique", 2)}><span class="dbu-respond-name">Flexible Technique: Profile</span>
      <select name="flexProfile"><option value="">${Handlebars.escapeExpression(PROFILES[declared.profile]?.label ?? "Its own")}</option>${
        flexProfiles.map(([id, label]) => `<option value="${id}">${Handlebars.escapeExpression(label)}</option>`).join("")}</select>
      <span class="dbu-respond-source">once an Encounter - another Technique</span></label>`);
  }
  // Angelic Technique (3): an Ultimate from the 3rd Combat Round - its Thresholds' Energy Charges for those you are above.
  const { thresholdsAbove, thresholdsBelow } = await import("./technique-attack.mjs");
  const angelicOpen = ultimate && (actor.system.effects?.slots?.["angelic.thresholdsAbove"] === true)
    && ((Number(game.combat?.round) || 0) >= 3) && (actor.getFlag?.("dbu-ttrpg", "angelicAboveEncounter") !== (game.combat?.id ?? "none"))
    && (thresholdsAbove(actor) > 0);
  if (angelicOpen) {
    fields.push(`<label class="dbu-respond-option"${tip("angelic-technique", 3)}${onlyUltimate}><input type="checkbox" name="angelicAbove"/>
      <span class="dbu-respond-name">Angelic Technique: ${thresholdsAbove(actor)} Energy Charges for the Thresholds above</span>
      <span class="dbu-respond-source">not ${thresholdsBelow(actor)} for those below - once an Encounter</span></label>`);
  }
  // Technique Armory (2): on an Ultimate, up to 5 Armory Points for 2(T) each on its Wound.
  const armoryHeld = Number(actor.system.resources?.armory?.stacks) || 0;
  const armoryMost = ((actor.system.effects?.slots?.["armory.points"] === true) && ultimate) ? Math.min(5, armoryHeld) : 0;
  if (armoryMost) {
    fields.push(`<label class="dbu-respond-option"${tip("technique-armory", 2)}${onlyUltimate}><span class="dbu-respond-name">Technique Armory: Armory Points</span>
      <input type="number" name="armory" value="0" min="0" max="${armoryMost}"/>
      <span class="dbu-respond-source">each +2(T) Wound</span></label>`);
  }
  const areaProfiles = [declared.profile, technique.secondProfile].filter(id => PROFILES[id]?.area);
  if (areaProfiles.length > 1) {
    fields.push(`<label class="dbu-respond-option" data-no-toggle><span class="dbu-respond-name">Area of Effect</span>
      <select name="areaFrom">${areaProfiles.map(id =>
        `<option value="${id}">${Handlebars.escapeExpression(PROFILES[id].label)}</option>`).join("")}</select></label>`);
  }

  // Splitting: "select up to 2 Opponents (First Rank) or up to 4 Opponents (Second Rank)" - the
  // tokens targeted, Allies among them left out.
  if (has("splitting") && target) {
    const most = (ranks("splitting") >= 2) ? 4 : 2;
    const others = [...new Set(Array.from(game.user.targets ?? []).map(token => token.actor)
      .filter(other => other && (other.uuid !== target.uuid) && (other.uuid !== actor.uuid) && areOpponents(other, actor)))];
    if ((others.length + 1) > most) {
      if (!declared.dry) ui.notifications.warn(`${technique.name}: Splitting reaches up to ${most} Opponents; ${others.length + 1} are targeted.`);
      return null;
    }
    answers.extraTargets = others.map(other => ({ uuid: other.uuid, name: other.name }));
  }

  // The Energy Charges and States offered as a Signature Technique is used, each a field here (the attack window's Effects, the user's
  // 2026-12-03) - not a window each after it: Zooner-Raised (4), Nice Shooting (1), Technician (4)(5), Signature Amplifier (2), Combat Cat
  // (5)(6). Each read below, as its own window was.
  const charge = (name, label, source, tipText) => fields.push(`<label class="dbu-respond-option" data-tooltip="${Handlebars.escapeExpression(tipText)}">
      <input type="checkbox" name="${name}"/><span class="dbu-respond-name">${Handlebars.escapeExpression(label)}</span>
      <span class="dbu-respond-source">${Handlebars.escapeExpression(source)}</span></label>`);
  const zoonerOffered = (actor.system.effects?.slots?.["zoonerRaised.charge"] === true) && (actor.getFlag?.("dbu-ttrpg", "zoonerChargeRound") !== round);
  if (zoonerOffered) charge("zoonerCharge", "Zooner-Raised: an Energy Charge", "Once a Round",
    "Done, your Awareness, Defense Value and Soak Value 1(bT) lower till the start of your next turn.");
  const niceOffered = actor.system.effects?.slots?.["niceShooting.charge"] === true;
  if (niceOffered) charge("niceShooting", "Nice Shooting: an Energy Charge", "a stack of Focus Fatigue", "Done, a stack of Focus Fatigue.");
  const technicianCharge = (actor.system.effects?.slots?.["technician.charge"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "technicianChargeRound") !== round);
  const technicianEncounter = game.combat?.id ?? "none";
  const technicianFreeOffered = technicianCharge && (actor.system.effects?.slots?.["technician.free"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "technicianFreeEncounter") !== technicianEncounter);
  if (technicianCharge) charge("technicianCharge", "Technician: an Energy Charge", "Once a Round", "Once a Round");
  if (technicianFreeOffered) charge("technicianFree", "Technician: every Disadvantage on it ignored", "Once an Encounter",
    "Once an Encounter. Its 4th effect's Energy Charge with it.");
  // Sign of Mastery (4): one of the Favored Technique's Disadvantages ignored on this attack, once a Round - the one that would have kept it
  // from being used already is (ignoredDisadvantage), said; else picked here.
  const ignorable = mayIgnoreDisadvantage(actor, technique)
    ? disadvantagesOf({ advantages: declared.advantages ?? technique.advantages }) : [];
  if (ignorable.length || technique.ignoredDisadvantage) {
    const { featureDef } = await import("./technique.mjs");
    const { slotEffectLine } = await import("./racial.mjs");
    const esc = Handlebars.escapeExpression;
    const line = ` data-tooltip="${esc(slotEffectLine(actor, "favoredTechnique.ignoreDisadvantage"))}"`;
    fields.push(technique.ignoredDisadvantage
      ? `<label class="dbu-respond-option"${line}><input type="checkbox" checked disabled/>
        <span class="dbu-respond-name">${esc(featureDef(technique.ignoredDisadvantage)?.name ?? technique.ignoredDisadvantage)} ignored</span>
        <span class="dbu-respond-source">It could not be used otherwise - once a Round</span></label>`
      : `<label class="dbu-respond-option"${line}><span class="dbu-respond-name">Ignore a Disadvantage</span>
        <select name="ignoreDisadvantage"><option value="">None</option>${ignorable.map(id =>
          `<option value="${esc(id)}">${esc(featureDef(id)?.name ?? id)}</option>`).join("")}</select>
        <span class="dbu-respond-source">Once a Round</span></label>`);
  }
  const amplified = ["physical", "energy"].includes(declared.foundation ?? technique.foundation ?? "");
  // Signature Amplifier (2): once an Encounter (the site's update, 2026-12-17).
  const amplifierEncounter = game.combat?.id ?? "none";
  const amplifierOffered = amplified && (actor.system.effects?.slots?.["amplifier.charge"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "amplifierEncounter") !== amplifierEncounter);
  if (amplifierOffered) charge("amplifierCharge", "Signature Amplifier: an Energy Charge", "Once an Encounter", "Once an Encounter");
  const catOffered = (actor.system.effects?.slots?.["combatCat.signature"] === true) && (actor.getFlag?.("dbu-ttrpg", "combatCatRound") !== round);
  const catSuperior = (Number(actor.system.states?.superior) || 0) > 0;
  const catEncounter = game.combat?.id ?? "none";
  const catFree = catOffered && ["injured", "critical"].includes(effectThreshold(actor))
    && (actor.getFlag?.("dbu-ttrpg", "combatCatFreeEncounter") !== catEncounter);
  const catRoom = catOffered && (!game.combat?.started || ((left - (technique.actionCost ?? 1)) >= 1));
  if (catRoom || catFree) {
    fields.push(`<label class="dbu-respond-option"${tip("combat-cat", 5)}><span class="dbu-respond-name">Combat Cat: ${catSuperior
      ? "an Energy Charge" : "the Superior State for this attack"}</span><select name="combatCat"><option value="">No</option>${
      catRoom ? '<option value="action">1 Action</option>' : ""}${catFree ? '<option value="free">No Action (once an Encounter)</option>' : ""}</select></label>`);
  }

  // Its fields at work, wherever they are drawn - this window, or the attack window's Effects (`build`).
  const renderFields = async root => {
        // A [Triggered] field with a pick or a number (Quick Thinking, Combat Cat, Majin Malice, Way of the Warrior...): its box first,
        // taken or not (the user's, 2026-12-04); its pick only what it may be - its "None" gone. Set, the box is ticked.
        // Its own rows only - not the window's other rows, whose picks are not all [Triggered] (the Vehicle Weapon's).
        for (const row of root.querySelectorAll("[data-technique-fields] .dbu-respond-option:not([data-no-toggle])")) {
          if (row.querySelector(':scope > input[type="checkbox"]')) continue;
          const control = row.querySelector(':scope > select, :scope > input[type="number"]');
          if (!control?.name) continue;
          const on = document.createElement("input");
          on.type = "checkbox";
          on.name = `${control.name}On`;
          row.prepend(on);
          if (control.tagName === "SELECT") {
            control.querySelector('option[value=""]')?.remove();
            if (control.selectedIndex < 0) control.selectedIndex = 0;
          }
          control.addEventListener("change", () => {
            on.checked = (control.type === "number") ? ((Number(control.value) || 0) > 0) : true;
            on.dispatchEvent(new Event("change", { bubbles: true }));
          });
          // A number as it is typed too - Enter may declare before it is left.
          if (control.type === "number") control.addEventListener("input", () => { on.checked = (Number(control.value) || 0) > 0; });
        }
        // A field's value, its box unticked reading as none.
        const pickedValue = name => (root.querySelector(`[name="${name}On"]`)?.checked === false) ? ""
          : (root.querySelector(`[name="${name}"]`)?.value ?? "");
        // An Advantage's own choice, beside it while it is picked.
        for (const select of root.querySelectorAll("[data-choice-of]")) {
          let map = {};
          try { map = JSON.parse(select.dataset.choices || "{}"); } catch { map = {}; }
          const source = select.dataset.choiceOf;
          const pickedNow = () => (source === "earthling") ? earthlingPicked(root)
            : (source === "creativeCondition") ? (root.querySelector('[name="creativeCondition"]')?.checked ? "condition" : "")
              : pickedValue(source);
          let drawn = null;
          const follow = () => {
            const id = pickedNow();
            const list = map[id] ?? [];
            select.hidden = !list.length;
            if (id === drawn) return;
            drawn = id;
            select.innerHTML = list.map(([value, label]) => `<option value="${Handlebars.escapeExpression(value)}">${
              Handlebars.escapeExpression(label)}</option>`).join("");
          };
          for (const type of ["change", "input", "dbu-pick"]) root.addEventListener(type, follow);
          follow();
        }
        // What adds an Advantage enables what needs one (the user's, 2026-11-28): the efficient box open only while Efficiency or 2+
        // ranks of Homing are on the attack - its own, and what this window adds.
        // Energy Control's Homing: what pays its 2(T) (ki-pools.mjs).
        if (root.querySelector('[data-ki-chip="energyHomingPool"]')) {
          const { wireKiChips } = await import("./ki-pools.mjs");
          wireKiChips(root, actor, { energyHomingPool: () => ({ amount: homingPay?.cost ?? 0, title: "Energy Control's Homing" }) });
        }
        const box = root.querySelector("[data-efficient-box]");
        if (box) {
          const pick = box.querySelector("[data-efficient-pick]");
          const added = () => [pickedValue("quickThinking"), earthlingPicked(root),
            root.querySelector('[name="flexEfficiency"]')?.checked ? "efficiency" : "",
            root.querySelector("[data-energy-homing]")?.checked ? "homing" : ""];
          const follow = () => {
            const extra = added();
            const efficiency = (Number(box.dataset.baseEfficiency) || 0) + extra.filter(id => id === "efficiency").length;
            const homing = (Number(box.dataset.baseHoming) || 0) + extra.filter(id => id === "homing").length;
            const open = (efficiency >= 1) || (homing >= 2);
            pick.disabled = !open;
            // Its box too: shut, not taken.
            const on = root.querySelector('[name="efficientAdvantageOn"]');
            if (on) on.disabled = !open;
            if (!open && on) on.checked = false;
            box.classList.toggle("dbu-dim", !open);
            box.dataset.tooltip = open ? "An Advantage of up to 10 TP, this use - once a Round"
              : "Needs Efficiency or 2+ ranks of Homing on this attack - add them above to open it";
          };
          root.addEventListener("change", follow);
          root.addEventListener("input", follow);
          root.addEventListener("click", () => setTimeout(follow));
          follow();
        }
        const input = root.querySelector("[data-earthling-search]");
        // Something picked or typed ticks its box; unticking it leaves the pick unused.
        const earthlingOn = root.querySelector('input[name="earthlingOn"]');
        input?.addEventListener("input", () => { if (earthlingOn && String(input.value ?? "").trim()) earthlingOn.checked = true; });
        if (!input) return;
        const { wireNameSearch } = await import("./search.mjs");
        wireNameSearch(input, root.querySelector("[data-earthling-list]"));
  };
  const readFields = form => {
          // One hidden - an Ultimate's while Ascended Signature is unticked - reads as not answered; so does one whose box is unticked.
          const field = name => {
            const input = form.querySelector(`[name="${name}"]`);
            if (form.querySelector?.(`[name="${name}On"]`)?.checked === false) return null;
            return input?.closest?.("[hidden]") ? null : input;
          };
          const num = name => Math.max(0, Number(field(name)?.value) || 0);
          const box = name => Boolean(field(name)?.checked);
          return { transformed: box("transformed"), finalChance: box("finalChance"),
            maliceBacklash: Math.min(maliceMost, num("maliceBacklash")), mentality: box("mentality"),
            moraleGuard: box("moraleGuard"), creativeCondition: box("creativeCondition"), mimicry: box("mimicry"),
            lifeWager: Math.min(warriorMost, num("lifeWager")), lastResort: lastResort && box("lastResort"),
            questingLife: Math.min(questingMost, num("questingLife")),
            channeler: channeled && box("channeler"),
            grippy: grippy && box("grippy"),
            eyeBoth: Boolean(eyeBoth) && box("eyeBoth"),
            earthling: earthlingPicked(form),
            quickThinking: field("quickThinking")?.value ?? "",
            standOutAdvantage: field("standOutAdvantage")?.value ?? "",
            efficientAdvantage: field("efficientAdvantage")?.value ?? "",
            energyHoming: energyHomingOpen && homingPay.ok && box("energyHoming"),
            energyHomingPool: form.querySelector('input[name="energyHomingPool"]')?.value ?? "ki",
            flexAccToPs: Math.min(flexAccMost, num("flexAccToPs")), flexPsToAcc: Math.min(flexPsMost, num("flexPsToAcc")),
            flexEfficiency: flexEfficiency && box("flexEfficiency"),
            flexProfile: field("flexProfile")?.value ?? "",
            armory: Math.min(armoryMost, num("armory")),
            angelicAbove: angelicOpen && box("angelicAbove"),
            gigaFlare: Math.min(2, num("gigaFlare")),
            superCombination: num("superCombination"), powerbomb: box("powerbomb"),
            powerbombDouble: box("powerbomb") && box("powerbombDouble"),
            areaFrom: form.querySelector('[name="areaFrom"]')?.value ?? "",
            zoonerCharge: zoonerOffered && box("zoonerCharge"), niceShooting: niceOffered && box("niceShooting"),
            technicianCharge: technicianCharge && box("technicianCharge"), technicianFree: technicianFreeOffered && box("technicianFree"),
            ignoreDisadvantage: ignorable.length ? (field("ignoreDisadvantage")?.value ?? "") : "",
            amplifierCharge: amplifierOffered && box("amplifierCharge"), combatCat: field("combatCat")?.value ?? "",
            // An Advantage's own choice, where one was drawn beside it.
            choices: Object.fromEntries([...(form.querySelectorAll?.("[data-choice-of]") ?? [])].filter(select => !select.hidden)
              .map(select => [select.dataset.choiceOf, select.value])) };
  };
  if (build) return (fields.length || optionFields.length) ? { html: fields.length ? `<div class="dbu-respond-options" data-technique-fields>${fields.join("")}</div>` : "",
    options: optionFields.join(""), optionsTitle: SUPER_PROFILES[superProfile]?.label ?? "Super Profile", render: renderFields, read: readFields } : null;
  if (fields.length || optionFields.length) {
    // Answered in the attack window already (`preset`) - else asked here, as a joiner's United Attack still is.
    const got = (preset && (typeof preset === "object")) ? preset : await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: technique.name },
      content: `<div class="dbu-respond-options" data-technique-fields>${fields.join("")}${optionFields.join("")}</div>`,
      // Earthling-Raised's search, wired as the Add Racial Trait window's is.
      render: (event, dialog) => renderFields(dialog.element),
      buttons: [
        { action: "confirm", label: "Declare", callback: (event, button, dialog) => readFields(dialog.element) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!got || (got === "cancel")) return null;
    Object.assign(answers, got);
  }

  if (answers.finalChance) answers.finalChanceLife = life;
  // What this window adds to the attack's Advantages - for what asks for one (the efficient box's Efficiency or 2+ Homing).
  const addedHere = [answers.quickThinking ?? "", answers.earthling ?? "", answers.flexEfficiency ? "efficiency" : "", answers.energyHoming ? "homing" : ""];
  // Earthling-Raised's, for this use alone: the Energy Charge, or the Advantage on it.
  if (answers.earthling === "charge") answers.earthlingCharge = raisedName;
  else if (earthlingOffered.some(entry => entry.def.id === answers.earthling)) {
    const def = earthlingOffered.find(entry => entry.def.id === answers.earthling).def;
    // Its choice, where it asks one and the Technique has not made it already.
    if (def.choose && !(technique.featureChoices ?? {})[def.id]) {
      const picked = await choiceAnswered("earthling", def, `${raisedName} - ${def.name}`);
      if (picked === null) return null;
      answers.featureChoices = { ...(declared.featureChoices ?? {}), [def.id]: picked };
    }
    answers.advantages = [...(declared.advantages ?? []), answers.earthling];
  }
  // Genetic Focus: Earthling (4): one picked - its Adaptation Point.
  if (earthlingPaid && ((answers.earthling === "charge") || earthlingOffered.some(entry => entry.def.id === answers.earthling))) {
    await (await import("./chat.mjs")).setResource(actor, "adaptation", (Number(actor.system.resources?.adaptation?.stacks) || 0) - 1);
  }
  // Eye of the Dragon's: the Energy Charge as well, beside the Advantage picked.
  if (answers.eyeBoth && earthlingOffered.some(entry => entry.def.id === answers.earthling)) {
    answers.earthlingCharge = raisedName;
    await actor.setFlag("dbu-ttrpg", "eyeBothRound", round);
  }
  delete answers.eyeBoth;
  delete answers.earthling;
  // Quick Thinking (3)'s, for this use alone - beside Earthling-Raised's, if both were taken.
  const thought = thinkingOffered.find(entry => entry.def.id === answers.quickThinking)?.def;
  if (thought) {
    if (thought.choose && !(technique.featureChoices ?? {})[thought.id] && !(answers.featureChoices ?? {})[thought.id]) {
      const picked = await choiceAnswered("quickThinking", thought, `Quick Thinking - ${thought.name}`);
      if (picked === null) return null;
      answers.featureChoices = { ...(declared.featureChoices ?? {}), ...(answers.featureChoices ?? {}), [thought.id]: picked };
    }
    answers.advantages = [...(answers.advantages ?? declared.advantages ?? []), thought.id];
  }
  delete answers.quickThinking;
  // Clever's or Stand Out Alien (3)'s, for this use alone - its choice asked as Quick Thinking's is; the Round's use spent.
  const standOut = standOutOffered.find(entry => entry.def.id === answers.standOutAdvantage)?.def;
  if (standOut) {
    if (standOut.choose && !(technique.featureChoices ?? {})[standOut.id] && !(answers.featureChoices ?? {})[standOut.id]) {
      const picked = await choiceAnswered("standOutAdvantage", standOut, `Stand Out - ${standOut.name}`);
      if (picked === null) return null;
      answers.featureChoices = { ...(declared.featureChoices ?? {}), ...(answers.featureChoices ?? {}), [standOut.id]: picked };
    }
    answers.advantages = [...(answers.advantages ?? declared.advantages ?? []), standOut.id];
    await actor.setFlag("dbu-ttrpg", "standOutAdvantageRound", round);
  }
  delete answers.standOutAdvantage;
  // The Advantage of up to 10 TP a Technique with Efficiency or 2+ Homing takes, once a Round - its choice asked as Quick Thinking's is.
  const qualifies = ((ranks("efficiency") + addedHere.filter(id => id === "efficiency").length) >= 1)
    || ((ranks("homing") + addedHere.filter(id => id === "homing").length) >= 2);
  const efficient = qualifies ? efficientOffered.find(entry => entry.def.id === answers.efficientAdvantage)?.def : null;
  if (efficient) {
    if (efficient.choose && !(technique.featureChoices ?? {})[efficient.id] && !(answers.featureChoices ?? {})[efficient.id]) {
      const picked = await choiceAnswered("efficientAdvantage", efficient, efficient.name);
      if (picked === null) return null;
      answers.featureChoices = { ...(declared.featureChoices ?? {}), ...(answers.featureChoices ?? {}), [efficient.id]: picked };
    }
    answers.advantages = [...(answers.advantages ?? declared.advantages ?? []), efficient.id];
    await actor.setFlag("dbu-ttrpg", "efficientAdvantageRound", round);
  }
  delete answers.efficientAdvantage;
  // Energy Control's Homing, asked here: its Ki paid with the price, not asked again (chat.mjs energyControlAsk).
  if (energyHomingOpen) {
    answers.energyHomingAsked = true;
    answers.energyHomingWanted = Boolean(answers.energyHoming);
  }
  delete answers.energyHoming;
  if (!answers.energyHomingWanted) delete answers.energyHomingPool;
  // Flexible Technique (1): ranks traded one for one - or a rank of Efficiency, its Ki off where the price is made.
  if (answers.flexAccToPs || answers.flexPsToAcc || answers.flexEfficiency) {
    const list = [...(answers.advantages ?? declared.advantages ?? [])];
    const trade = (from, to, n) => {
      for (let i = 0; i < n; i++) {
        const at = list.indexOf(from);
        if (at < 0) return;
        list.splice(at, 1);
        list.push(to);
      }
    };
    trade("accurate", "power-shot", Number(answers.flexAccToPs) || 0);
    trade("power-shot", "accurate", Number(answers.flexPsToAcc) || 0);
    if (answers.flexEfficiency) {
      list.push("efficiency");
      answers.flexibleEfficiency = true;
    }
    answers.advantages = list;
  }
  // Flexible Technique (2): another Profile of its Foundation, once an Encounter - another Technique for all effects.
  if (answers.flexProfile && flexProfiles.some(([id]) => id === answers.flexProfile)) {
    answers.profile = answers.flexProfile;
    answers.flexibleProfile = true;
    await actor.setFlag("dbu-ttrpg", "flexibleProfileEncounter", game.combat?.id ?? "none");
  }
  for (const key of ["flexAccToPs", "flexPsToAcc", "flexEfficiency", "flexProfile"]) delete answers[key];
  // Technique Master (1): used already this Round, it is only let through as another Profile (the user's: either order).
  const { usedThisRoundTwice } = await import("./technique-use.mjs");
  if (!answers.flexibleProfile && usedThisRoundTwice(actor, technique)) {
    if (!declared.dry) ui.notifications.warn(`${technique.name} has been used this Combat Round - only as another Profile (Flexible Technique).`);
    return null;
  }
  // Powerful Technique (1), (2): the Favored Technique's Wound - not another Profile's, Flexible Technique (2)'s other Technique.
  if ((actor.system.effects?.slots?.["powerful.technique"] === true) && favoredOf(actor, technique.itemId)
    && !answers.flexibleProfile) {
    const below = Math.max(0, ["healthy", "bruised", "injured", "critical"].indexOf(effectThreshold(actor)));
    const rows = [
      ...(below ? [{ label: "Powerful Technique (Thresholds)", written: `+${below}(T)`, value: below * Math.max(1, Number(tier) || 1) }] : []),
      ...(technique.ultimate ? [{ label: "Powerful Technique (Ultimate)", written: "+1(T)", value: Math.max(1, Number(tier) || 1) }] : [])
    ];
    if (rows.length) answers.woundExtra = [...(declared.woundExtra ?? []), ...rows];
  }
  // Demonic Creativity's: the Condition Advantage, its Combat Condition asked, for 1 Demonic Power.
  if (answers.creativeCondition && creative) {
    const { featureCatalogue } = await import("./technique.mjs");
    const def = featureCatalogue().advantages.find(each => each.id === "condition");
    const picked = def ? await choiceAnswered("creativeCondition", def, "Demonic Creativity - Condition") : null;
    if (picked === null) return null;
    answers.featureChoices = { ...(answers.featureChoices ?? declared.featureChoices ?? {}), condition: picked };
    answers.advantages = [...(answers.advantages ?? declared.advantages ?? []), "condition"];
    const { replaceObject } = await import("./conditions.mjs");
    const resources = { ...(actor.system.resources ?? {}) };
    const left = (Number(resources.demonicpower?.stacks) || 0) - 1;
    if (left > 0) resources.demonicpower = { ...resources.demonicpower, stacks: left };
    else delete resources.demonicpower;
    await actor.update({ "system.resources": replaceObject(resources), "flags.dbu-ttrpg.creativeConditionRound": round });
  }
  delete answers.creativeCondition;
  // Way of the Warrior's: the Life Points given up, as much on the Ki Wager - free, beside Genki's.
  // The Life Points its own fields took (Way of the Warrior's, Questing Wisdom's) - given back should the attack not be made (useManeuver).
  let lifePaid = 0;
  if (answers.lifeWager > 0) {
    lifePaid += (await (await import("./chat.mjs")).payOwnLife(actor, answers.lifeWager)).lost;
    answers.freeWager = (Number(declared.freeWager) || 0) + answers.lifeWager;
    // Eye of the Dragon's Way of the Warrior: the whole 10(bT) - an Energy Charge, past the most.
    if ((answers.lifeWager >= 10 * Math.max(1, Number(actor.system.baseTierOfPower) || 1))
      && (actor.system.effects?.slots?.["signature.warriorCharge"] === true)) {
      answers.uncappedCharges = (Number(declared.uncappedCharges) || 0) + 1;
    }
  }
  delete answers.lifeWager;
  // Last Resort's: its Encounter spent, the cost waived on this use alone.
  if (answers.lastResort) await actor.setFlag("dbu-ttrpg", "lastResortEncounter", game.combat?.id ?? "none");
  else delete answers.lastResort;
  if (answers.moraleGuard) await actor.setFlag("dbu-ttrpg", "moraleClashed", game.combat?.id ?? "none");
  else delete answers.moraleGuard;
  // Neko Mimicry (5)'s, once a Round.
  if (answers.mimicry && mimicry) {
    await actor.setFlag("dbu-ttrpg", "mimicryOwnerRound", round);
    answers.mimicry = mimicry;
  }
  else delete answers.mimicry;
  // What the two Majin Traits put on its Wound Roll, and their uses spent.
  const woundExtra = [];
  if (answers.maliceBacklash) {
    await actor.setFlag("dbu-ttrpg", "maliceBacklash", game.combat?.id ?? "none");
    woundExtra.push({ label: `Majin Malice (Backlash ${answers.maliceBacklash})`, written: `+${2 * answers.maliceBacklash}(T)`,
      value: 2 * answers.maliceBacklash * tier });
  }
  else delete answers.maliceBacklash;
  if (answers.mentality) {
    await actor.setFlag("dbu-ttrpg", "mentalityRound", round);
    woundExtra.push({ label: "Majin Mentality", value: mentalityWound });
  }
  delete answers.mentality;
  // Questing Wisdom (4): the Life Points paid - "If you are knocked through a Health Threshold by this effect, do not suffer
  // from Reduced Momentum" - and as much on the Wound Roll.
  if (answers.questingLife > 0) {
    await actor.setFlag("dbu-ttrpg", "questingLifeRound", round);
    const { reduceLifePoints } = await import("./chat.mjs");
    const { taken, lost } = await reduceLifePoints(actor, answers.questingLife, { reason: "Questing Wisdom", own: true, momentum: false });
    if (taken) woundExtra.push({ label: "Questing Wisdom", value: taken });
    lifePaid += lost;
  }
  if (lifePaid) answers.lifePaid = (Number(declared.lifePaid) || 0) + lifePaid;
  delete answers.questingLife;
  // Grippy Grabbers (4)'s, beside any other free Energy Charge.
  if (answers.grippy) {
    await actor.setFlag("dbu-ttrpg", "grippyChargeEncounter", game.combat?.id ?? "none");
    answers.earthlingCharge = [].concat(answers.earthlingCharge || [], "Grippy Grabbers");
  }
  delete answers.grippy;
  // Zooner-Raised (4): "If you use the Signature Technique Maneuver, gain an Energy Charge on that Attacking Maneuver" - asked, once a
  // Round; its price as the attack is done (chat.mjs attackDurationEnds).
  if (zoonerOffered && answers.zoonerCharge) {
    await actor.setFlag("dbu-ttrpg", "zoonerChargeRound", round);
    answers.earthlingCharge = [].concat(answers.earthlingCharge || [], "Zooner-Raised");
    answers.zoonerExposed = (Number(declared.zoonerExposed) || 0) + 1;
  }
  // Nice Shooting (1): "When you use a Signature Technique, you may gain a stack of Focus Fatigue after you conclude that Attacking
  // Maneuver to apply an Energy Charge to that Attacking Maneuver" - asked each time; the stack as the attack is done (chat.mjs
  // attackDurationEnds).
  if (niceOffered && answers.niceShooting) {
    answers.earthlingCharge = [].concat(answers.earthlingCharge || [], "Nice Shooting");
    answers.niceFatigue = (Number(declared.niceFatigue) || 0) + 1;
  }
  // Technician (5): once an Encounter, while (4) is open this Round - "ignore the effects of all Disadvantages applied to that Signature
  // Technique ... you must trigger the 4th effect"; (4): "it gains an Energy Charge", asked, once a Round.
  const technicianFree = technicianFreeOffered && Boolean(answers.technicianFree);
  if (technicianFree) {
    await actor.setFlag("dbu-ttrpg", "technicianFreeEncounter", technicianEncounter);
    const { featureDef } = await import("./technique.mjs");
    const had = answers.advantages ?? declared.advantages ?? technique.advantages ?? [];
    answers.advantages = had.filter(id => featureDef(id)?.owner !== "disadvantages");
    // Inefficiency's Ki among them (maneuvers.mjs withUseEfficiency).
    answers.trimmed = [...(declared.trimmed ?? []), ...had.filter(id => id === "inefficiency")];
  }
  // Sign of Mastery (4)'s: gone from this attack with every rank of it, its Ki too - not on another Technique (Flexible Technique (2)).
  const ignoring = ignorable.includes(answers.ignoreDisadvantage) && !answers.flexibleProfile ? answers.ignoreDisadvantage : "";
  if (ignoring) {
    const had = answers.advantages ?? declared.advantages ?? technique.advantages ?? [];
    answers.advantages = had.filter(id => id !== ignoring);
    answers.trimmed = [...(answers.trimmed ?? declared.trimmed ?? []), ...had.filter(id => id === ignoring)];
  }
  if (ignoring || technique.ignoredDisadvantage) await actor.setFlag("dbu-ttrpg", "ignoredDisadvantageRound", round);
  delete answers.ignoreDisadvantage;
  if (technicianFree || (technicianCharge && answers.technicianCharge)) {
    await actor.setFlag("dbu-ttrpg", "technicianChargeRound", round);
    answers.earthlingCharge = [].concat(answers.earthlingCharge || [], "Technician");
  }
  // Signature Amplifier (1): "All of your Signature Techniques of the Physical or Energy Foundation gain a rank of Power Shot" (the site's
  // update, 2026-12-17 - every one, not the Ultimate alone); (2): one of those Foundations - "you may apply an Energy Charge", asked, once an
  // Encounter.
  if (amplified && (actor.system.effects?.slots?.["amplifier.powerShot"] === true)) {
    answers.advantages = [...(answers.advantages ?? declared.advantages ?? technique.advantages ?? []), "power-shot"];
  }
  if (amplifierOffered && answers.amplifierCharge) {
    await actor.setFlag("dbu-ttrpg", "amplifierEncounter", amplifierEncounter);
    answers.earthlingCharge = [].concat(answers.earthlingCharge || [], "Signature Amplifier");
  }
  // Combat Cat (5): "If you use the Signature Technique Maneuver, you may spend 1 Action to enter the Superior State for the duration of
  // that Attacking Maneuver. If you were already in the Superior State, you may instead apply an Energy Charge" - once a Round; (6) Injured
  // or worse, no Action, once an Encounter.
  if (catOffered) {
    const superior = catSuperior;
    const encounter = catEncounter;
    // Its Action left after the Giga Flare's and Super Combination's own, as its window read it.
    const room = catRoom && (!game.combat?.started
      || ((left - (technique.actionCost ?? 1) - (Number(answers.gigaFlare) || 0) - (Number(answers.superCombination) || 0)) >= 1));
    const picked = ((answers.combatCat === "action") && room) ? "action" : ((answers.combatCat === "free") && catFree) ? "free" : "";
    if (["action", "free"].includes(picked)) {
      await actor.setFlag("dbu-ttrpg", "combatCatRound", round);
      if (picked === "free") await actor.setFlag("dbu-ttrpg", "combatCatFreeEncounter", encounter);
      else answers.combatCatAction = 1;
      if (superior) answers.earthlingCharge = [].concat(answers.earthlingCharge || [], "Combat Cat");
      else {
        const { enterState } = await import("./effects/moments-runtime.mjs");
        await enterState(actor, "superior", 1, null, "Combat Cat");
        await actor.setFlag("dbu-ttrpg", "combatCatSuperiorAttack", true);
      }
    }
  }
  // Power Channeler's: its Energy Charge, and its Opponent no longer Studied once the attack is done.
  if (answers.channeler) {
    await actor.setFlag("dbu-ttrpg", "refined_channeler", round);
    answers.earthlingCharge = [].concat(answers.earthlingCharge || [], "Power Channeler");
    answers.unstudy = [...(declared.unstudy ?? []), { by: actor.uuid, uuid: target.uuid }];
  }
  delete answers.channeler;
  // Technique Armory (2): the Armory Points spent, 2(T) each on the Wound.
  if (answers.angelicAbove) await actor.setFlag("dbu-ttrpg", "angelicAboveEncounter", game.combat?.id ?? "none");
  const armorySpent = Math.min(armoryMost, Number(answers.armory) || 0);
  delete answers.armory;
  if (armorySpent > 0) {
    const { setResource } = await import("./chat.mjs");
    await setResource(actor, "armory", armoryHeld - armorySpent);
    woundExtra.push({ label: `Technique Armory (${armorySpent})`, written: `+${2 * armorySpent}(T)`,
      value: 2 * armorySpent * Math.max(1, Number(tier) || 1) });
  }
  // Beside what was put on it before - Powerful Technique's rows - not over them.
  if (woundExtra.length) answers.woundExtra = [...(answers.woundExtra ?? declared.woundExtra ?? []), ...woundExtra];
  // Combat Cat (5)'s Action, paid with the Maneuver's.
  const extraActions = (answers.gigaFlare ?? 0) + (answers.superCombination ?? 0) + (answers.combatCatAction ?? 0);
  delete answers.combatCatAction;
  if (extraActions) {
    answers.extraActions = extraActions;
    // Giga Flare's own price: "2(T) per Action spent through its effects".
    if (answers.gigaFlare) answers.kiSurcharge = 2 * answers.gigaFlare * kiCostTier(actor);
  }
  // Technique Armory (2): "Each time you use a Super Signature Technique for the first time in a Combat Encounter, gain 1
  // Armory Point."
  const armoryFirst = (actor.system.effects?.slots?.["armory.points"] === true) && !technique.ultimate && game.combat?.started
    && !usedHere.includes(technique.itemId ?? technique.id);
  if (armoryFirst) {
    const { setResource } = await import("./chat.mjs");
    await setResource(actor, "armory", (Number(actor.system.resources?.armory?.stacks) || 0) + 1);
  }
  // This Technique used this Encounter - Eye of the Dragon (2) asks after the first time; Technique Armory (2) counts it.
  if ((actor.system.effects?.slots?.["signature.earthlingBoth"] === true) || (actor.system.effects?.slots?.["armory.points"] === true)) {
    const combatId = game.combat?.id ?? "none";
    await actor.setFlag("dbu-ttrpg", "techniquesUsed", { combatId,
      ids: [...new Set([...usedHere, technique.itemId ?? technique.id])] });
  }
  // The choices read beside their Advantages: taken above, not the attack's.
  delete answers.choices;
  return answers;
}

async function askDamageAttribute(actor, foundationKey, offers, declared = {}) {
  const attributes = actor.system.attributes ?? {};
  const named = key => `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
  const own = DBUCharacterData.FOUNDATIONS[foundationKey]?.attribute;
  const signed = value => (value >= 0 ? `+${value}` : String(value));

  // The attack window's Options (Other) - the user's, 2026-12-03 - else its own window, as before.
  const { declareQuestion } = await import("./maneuvers.mjs");
  const chosen = await declareQuestion(actor, declared, { key: "damageAttribute", kind: "choice", place: "options",
    title: "Damage Attribute", none: "own",
    options: [{ value: "own", label: own ? `${named(own)} ${signed(attributes[own]?.mod ?? 0)}` : "The Foundation's" },
      ...offers.map(offer => ({ value: offer.attribute, label: `${named(offer.attribute)} ${signed(attributes[offer.attribute]?.mod ?? 0)}` }))],
    fallback: () => foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: "Damage Attribute" },
    content: "",
    buttons: [
      ...(own ? [{ action: "own",
        label: `${named(own)} ${signed(attributes[own]?.mod ?? 0)}` }] : []),
      ...offers.map(offer => ({
        action: offer.attribute,
        label: `${named(offer.attribute)} ${signed(attributes[offer.attribute]?.mod ?? 0)}`
      })),
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  }) });

  if (!chosen || (chosen === "cancel")) return null;
  if (chosen === "own") return false;
  const offer = offers.find(entry => entry.attribute === chosen);
  if (!offer) return null;
  return { label: `${named(offer.attribute)} Modifier`,
    value: attributes[offer.attribute]?.mod ?? 0 };
}

/**
 * Drop one stack of Power, and the clock that was holding it.
 *
 * The oldest clock, which is the one that would have run out first: dropping a stack and
 * keeping the clock that was about to end it would be giving the stack away twice.
 */
async function dropPowerStack(actor) {
  const { replaceObject } = await import("./conditions.mjs");

  const resources = { ...(actor.system.resources ?? {}) };
  const held = resources.power;
  if (!held?.stacks) return;

  const left = held.stacks - 1;
  if (left > 0) resources.power = { ...held, stacks: left };
  else delete resources.power;

  // The entry with the fewest edges left to wait is the one nearest running out.
  const timed = [...(actor.system.timed ?? [])];
  let soonest = -1;
  for (let i = 0; i < timed.length; i++) {
    const entry = timed[i];
    if ((entry.kind !== "resource") || (entry.key !== "power")) continue;
    if ((soonest < 0) || ((entry.edges ?? 1) < (timed[soonest].edges ?? 1))) soonest = i;
  }
  if (soonest >= 0) timed.splice(soonest, 1);

  await actor.update({
    "system.resources": replaceObject(resources),
    "system.timed": timed
  });
}

/**
 * Every Signature Technique this character has access to.
 *
 * A Technique is a Maneuver Item of their own tagged `signature`. The Maneuver that
 * throws them carries the tag too - a rule forbidding Signature Techniques has to stop
 * the only door to one - so the door is kept out of its own list.
 */
export function signatureTechniquesOf(actor) {
  // Not a Warrior Buddy's: that one is thrown through the Buddy alone.
  const buddys = new Set(buddyOnlyTechniques(actor.items.contents ?? Array.from(actor.items), getTrait));
  return actor.items
    .filter(item => (item.type === "maneuver")
      && (item.system.tags ?? []).includes("signature")
      && !item.system.signatureTechnique && !buddys.has(item.id))
    .map(definitionOf)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The two Disadvantages that are the table's word, asked as the Technique is used.
 *
 * Concentration: "You cannot use this Signature Technique through the Signature Technique
 * Maneuver if you are within an Opponent's Melee Range." Who has the user in their Melee Range is
 * measured; who is an Opponent is not something this system assumes, so it asks about them.
 *
 * Sneak Attack: "You can only use this Signature Technique when Hidden, and all of your target(s)
 * ... must be your Oblivious Characters." Neither exists here yet, so it is the player's word.
 */
async function techniqueTableQuestions(actor, technique) {
  const has = id => (technique.advantages ?? []).includes(id);
  // Ignored instead (Sign of Mastery (4)), where it may be and the other has not been. Answered: false refused, "" nothing, or which.
  let ignored = "";
  const letGo = id => {
    if (ignored || !mayIgnoreDisadvantage(actor, technique)) return false;
    ignored = id;
    return true;
  };
  if (has("concentration")) {
    // An Opponent - not on either Allies list - with you in their Melee Range: not usable.
    const near = [...new Map((canvas?.tokens?.placeables ?? [])
      .map(token => token.actor)
      .filter(other => other && (other.uuid !== actor.uuid) && (isCharacter(other)) && areOpponents(other, actor)
        && (squaresAway(other, actor) !== null) && !whyNotWithinMelee(other, actor, ""))
      .map(other => [other.uuid, other])).values()];
    if (near.length && !letGo("concentration")) {
      ui.notifications.warn(`${technique.name}: Concentration - ${near.map(other => other.name).join(", ")} `
        + `${(near.length === 1) ? "has" : "have"} you in Melee Range.`);
      return false;
    }
  }
  // Sneak Attack: "You can only use this Signature Technique when Hidden, and all of your target(s) for this Attacking
  // Maneuver must be your Oblivious Characters" - Hidden from every one of them.
  if (has("sneak-attack")) {
    const { isHiddenFrom } = await import("./hidden.mjs");
    const aimed = Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean);
    const seen = aimed.filter(target => !isHiddenFrom(actor, target));
    if ((!aimed.length || seen.length) && !letGo("sneak-attack")) {
      ui.notifications.warn(`${technique.name}: Sneak Attack - ${actor.name} is not Hidden from ${
        seen.map(target => target.name).join(", ") || "anyone targeted"}.`);
      return false;
    }
  }
  return ignored;
}

/**
 * Which Signature Technique is being thrown.
 *
 * Asked before anything is paid, like every other question this Maneuver could still be
 * abandoned at. What each one costs is shown beside it, because that cost is this
 * Maneuver's cost - "each Signature Technique will have their own KP Cost, that is the
 * KP Cost you pay for this Maneuver" - and it is the only thing that differs between the
 * options at the moment of choosing.
 *
 * @returns {Promise<?object>} the Technique's definition, or null if nothing was chosen
 */
/**
 * Spiritual Apprentice (7): "When using an Attacking Maneuver, you do not have to pay the Ki Point Cost" - once an Encounter, asked
 * (declareQuestion: the attack window's to answer); its Ki Wager still paid. The price it leaves.
 */
async function askSpiritualApprentice(actor, maneuver, declared, price) {
  const encounterKey = game.combat?.id ?? "none";
  // What is no Ki Point Cost is paid all the same: the Ki Wager, and what an effect had them spend on it.
  const wagerPart = apartFromKiCost(declared);
  if (!declared || !maneuver.attacking || !(price > wagerPart) || (actor.system.effects?.slots?.["attack.freeOnce"] !== true)
    || (actor.getFlag?.("dbu-ttrpg", "freeAttackEncounter") === encounterKey)) return price;
  const { declareQuestion } = await import("./maneuvers.mjs");
  if ((await declareQuestion(actor, declared, { key: "spiritualApprentice", slot: "attack.freeOnce", kind: "choice", none: "pay", title: `${actor.name}: Spiritual Apprentice`,
    options: [{ value: "free", label: `No Ki Point Cost (${price - wagerPart}) - once an Encounter` }, { value: "pay", label: "Pay it" }] })) !== "free") {
    return price;
  }
  await actor.setFlag("dbu-ttrpg", "freeAttackEncounter", encounterKey);
  return wagerPart;
}

/**
 * Weapon Arts (2): "If you use a Signature Technique of the Energy or Magic Foundation while wielding a Physical Weapon (except a Shield),
 * you may apply the effects of that Weapon's Weapon Category to that Attacking Maneuver" - asked, once a Round (declareQuestion: the
 * attack window's to answer); borrowed as Spirit Sword's is, the attack still Unarmed.
 */
async function askWeaponArts(actor, maneuver, declared, targetActor) {
  const artsRound = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (!declared || declared.weapon || !(maneuver.tags ?? []).includes("signature") || !["energy", "magic"].includes(declared.foundation)
    || (actor.system.effects?.slots?.["weaponArts.category"] !== true) || (actor.getFlag?.("dbu-ttrpg", "weaponArtsRound") === artsRound)) {
    return declared;
  }
  const held = wieldedWeapons(actor.items.contents).filter(item => (item.system?.crafted?.weaponType === "physical")
    && (item.system?.crafted?.category !== "shield") && !item.system?.crafted?.destroyed);
  if (!held.length) return declared;
  const { declareQuestion } = await import("./maneuvers.mjs");
  const id = await declareQuestion(actor, declared, { key: "weaponArts", slot: "weaponArts.category", kind: "choice", none: "none",
    title: `${actor.name}: Weapon Arts - a Weapon Category on ${maneuver.name}`, tip: "Once a Round.",
    options: [...held.map(item => ({ value: item.id, label: `${item.name}'s (${getTrait(item.system.crafted.category)?.name ?? item.system.crafted.category})` })),
      { value: "none", label: "None" }] });
  const item = held.find(each => each.id === id);
  const lent = item ? borrowedCategory(item.system.crafted.category, actor, { profile: declared.profile, kiWager: declared.kiWager ?? 0,
    target: targetActor, area: declared.area ?? PROFILES[declared.profile]?.area ?? null, sizes: Object.keys(DBUCharacterData.SIZES),
    getTrait, source: "Weapon Arts" }) : null;
  if (!lent) return declared;
  await actor.setFlag("dbu-ttrpg", "weaponArtsRound", artsRound);
  return { ...declared, weapon: { ...lent, unarmed: true } };
}

/**
 * Land-Based Beast (3): a Physical Attacking Maneuver in the Standard Environment - first to a Square beside an Opponent within your
 * Boosted Speed, asked, once a Round (declareQuestion: the attack window's to answer); the move and the Sky Environment's effects the
 * table's.
 */
async function askLandBeast(actor, declared) {
  if ((declared?.foundation !== "physical") || (actor.system.effects?.slots?.["landBeast.charge"] !== true)) return;
  if ((actor.system.battlefield?.environment || "standard-environment") !== "standard-environment") return;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "landBeastRound") === round) return;
  const { declareQuestion } = await import("./maneuvers.mjs");
  if ((await declareQuestion(actor, declared, { key: "landBeast", slot: "landBeast.charge", kind: "choice", none: "no", title: `${actor.name}: Land-Based Beast`,
    tip: "Once a Round. The move is the table's.", options: [{ value: "yes",
      label: `Move beside your target first (within ${Number(actor.system.speed?.boosted) || 0} Squares) - Sky Environment ignored for it` },
    { value: "no", label: "No" }] })) !== "yes") return;
  await actor.setFlag("dbu-ttrpg", "landBeastRound", round);
  if (!declared?.dry) ui.notifications.info(`${actor.name}: Land-Based Beast - moves to a Square beside the target before the attack.`);
}

/**
 * The questions effects ask as an attack is declared (Eye of the Dragon, the Weapon Specialists, Injuring Wound, Risky Bet, Warrior,
 * Glass...), in the order they are asked - each through maneuvers.mjs declareQuestion. Run on the declaration; or probed from the attack
 * window (`declared.probe`), where each question is only noted, to be drawn as a row of its Effects (the user's, 2026-12-03).
 */
async function declarationAsks(actor, maneuver, declared, targetActor) {
  // Eye of the Dragon's Way of the Weaponmaster: an Armed Attack - asked, once a Round.
  declared = await (await import("./maneuvers.mjs")).askEyeWeapon(actor, declared);
  // Category Specialist (3): a Weapon of the Preferred Category - asked, once a Round.
  declared = await (await import("./maneuvers.mjs")).askCategoryWound(actor, declared);
  // Dueling Specialist (2): its one Standard Weapon equipped - asked, once a Round.
  declared = await (await import("./maneuvers.mjs")).askDuelingStrike(actor, declared);
  // Heavy Weapons Specialist (2): a Big Weapon's Life Points onto the Wound - asked, once a Round.
  declared = await (await import("./maneuvers.mjs")).askHeavyWound(actor, declared);
  // Dual Wielding Specialist (2): 2+ Weapons wielded - half the Might on an Armed Attack's Wound, asked, once a Round.
  declared = await (await import("./maneuvers.mjs")).askDualWound(actor, declared);
  // Twin Weapon Specialist (2), (3): 2(T) on the Wound, an Energy Charge.
  declared = await (await import("./maneuvers.mjs")).askTwinWeapon(actor, declared, maneuver);
  // Masterful Integration (1): an Integrated Item destroyed for an Energy Charge - asked, once a Round.
  declared = await (await import("./maneuvers.mjs")).askMasterfulCharge(actor, declared);
  // Reserved Tail (4): the Tail Attack - every Reserved Force spent, asked once a Round.
  declared = await (await import("./maneuvers.mjs")).askReservedTail(actor, maneuver, declared);
  // Angelic Technique (2): a Basic Attack, Healthy - an Advantage of 10 TP or less on it, asked once a Round.
  declared = await (await import("./maneuvers.mjs")).askAngelicAdvantage(actor, maneuver, declared);
  // Counter Jury-rigging (1): an Armed Attack at one you Analyzed - asked, once a Round.
  declared = await (await import("./maneuvers.mjs")).askJuryRigWound(actor, declared, targetActor);
  // Profile Focus (2): its Profile's attack - both rolls a Critical Result, asked once an Encounter.
  declared = await (await import("./maneuvers.mjs")).askProfileFocus(actor, declared);
  // Warrior (4): an Armed Attack - a stack of Tension, asked once a Round.
  declared = await (await import("./maneuvers.mjs")).askWarriorTension(actor, declared);
  // Energy of Revenge (1): Revenge Points on its Wound Roll, how many asked.
  declared = await (await import("./maneuvers.mjs")).askRevenge(actor, declared, maneuver, targetActor);
  // Spiritual Warrior (5): a Basic Attack without its Ki Point Cost, asked once a Round.
  declared = await (await import("./maneuvers.mjs")).askSpiritualFree(actor, declared, maneuver);
  // Injuring Wound (2): 1(bT) of the Strike for 2(bT) on the Wound, asked once a Round.
  declared = await (await import("./maneuvers.mjs")).askInjuring(actor, declared);
  // Risky Bet (2): Soak Value for twice as much Wound, asked once a Round.
  declared = await (await import("./maneuvers.mjs")).askRiskyBet(actor, declared);
  declared = await (await import("./maneuvers.mjs")).askAngryWarrior(actor, declared);
  declared = await (await import("./maneuvers.mjs")).askApoplecticBeast(actor, declared);
  declared = await (await import("./maneuvers.mjs")).askFerociousAssault(actor, declared);
  declared = await (await import("./maneuvers.mjs")).askLifelessWeapon(actor, declared);
  declared = await (await import("./maneuvers.mjs")).askCasteKing(actor, declared);
  // Glass Combat (4): the Glass Profile applied - yours, or an adjacent Ally's - for 2(bT) Ki, asked once a Round.
  declared = await (await import("./maneuvers.mjs")).askGlassApply(actor, declared);
  // Heart of Glass (3): a Glass attack on a Glass Square - Surging for it, asked once a Round.
  declared = await (await import("./maneuvers.mjs")).askGlassSurge(actor, declared);
  // Glass Shards (7): a Glass attack at a Shard Carrier alone - an Energy Charge, asked once a Round.
  declared = await (await import("./maneuvers.mjs")).askShardCharge(actor, declared, targetActor);
  return declared;
}

/**
 * What a Signature Technique's declaration will be, as far as it is known before the attack window is answered: its own Profile and
 * that Profile's Foundation, and its Advantages with what the Profile grants - what its own questions are drawn from
 * (askTechniqueDeclaration `build`).
 */
function provisionalDeclared(maneuver) {
  const profile = (maneuver.profile && (maneuver.profile !== "any")) ? maneuver.profile : "";
  const foundations = PROFILES[profile]?.foundations ?? [];
  const foundation = maneuver.profileFoundation?.[profile] ?? ((foundations.length === 1) ? foundations[0] : (maneuver.foundation ?? ""));
  const advantages = (maneuver.appliedProfiles ?? []).reduce((list, id) => withGranted(list, PROFILES[id]?.grantsAdvantage),
    withGranted(withGranted(maneuver.advantages ?? [], PROFILES[profile]?.grantsAdvantage), PROFILES[maneuver.secondProfile ?? ""]?.grantsAdvantage));
  return { profile, foundation, advantages, kiWager: 0 };
}

function defaultTechnique(actor) {
  const techniques = signatureTechniquesOf(actor);
  if (!techniques.length) {
    ui.notifications.warn(`${actor.name} has no Signature Techniques. Build one on the Signature Techniques tab.`);
    return null;
  }
  const usable = technique => !whyNotTechnique(actor, technique) && (maneuverUsesLeft(actor, technique) > 0);
  // One charged: that one, the only one that goes through the Maneuver till it is thrown.
  const charged = actor.system.charging?.maneuverId;
  const held = charged ? techniques.find(technique => technique.itemId === charged) : null;
  if (held) return held;
  const last = actor.getFlag?.("dbu-ttrpg", "lastTechnique") ?? "";
  const found = techniques.find(technique => (technique.itemId === last) && usable(technique)) ?? techniques.find(usable) ?? null;
  if (!found) ui.notifications.warn(`${actor.name}: no Signature Technique can be used now.`);
  return found;
}

/**
 * What the attack window (maneuvers.mjs pickProfile) shows that only this use knows (the user's sketch, 2026-12-03): the Attacking
 * Maneuvers it may be switched to - the character's Standard ones and the Signature Technique Maneuver, not where the use was offered
 * or is out of sequence - the Signature Techniques when it goes through that Maneuver, the Modifier Maneuvers it may take (Called Shot's
 * aims at the target), and the Weapons in hand for each Foundation where one is asked for.
 */
async function attackWindowOf(actor, maneuver, { switchable = false, target = null, weaponAsked = false, throwAs = [] } = {}) {
  // Only what the character can use (the user's, 2026-12-04: Maneuvers they had no access to were offered) - as the Maneuvers tab lists
  // them: not a Special Maneuver nothing has opened, nor a Trait's own effect while that Trait is not on them.
  const { traitActive } = await import("./conditions.mjs");
  const usable = item => {
    const definition = definitionOf(item);
    return !(definition.fromTrait && !traitActive(actor, definition.fromTrait)) && !whyNotSpecial(actor, definition);
  };
  const items = Array.from(actor.items ?? []).filter(item => (item.type === "maneuver") && usable(item));
  const door = items.find(item => item.system.signatureTechnique);
  const doorId = door ? definitionOf(door).id : "";
  const throughDoor = Boolean(door && maneuver.signature && (maneuver.id === doorId));
  const techniques = signatureTechniquesOf(actor);
  const maneuvers = !switchable ? [{ value: "", label: throughDoor ? door.name : maneuver.name, selected: true }] : [
    ...items.map(item => ({ item, def: definitionOf(item) }))
      .filter(({ def }) => def.attacking && (def.type === "standard") && !def.signatureTechnique
        && !(def.tags ?? []).includes("signature") && !(def.tags ?? []).includes("uniqueAbility"))
      .map(({ item }) => ({ value: `maneuver:${item.id}`, label: item.name, selected: !throughDoor && (maneuver.itemId === item.id) })),
    ...((door && techniques.length) ? [{ value: "door", label: door.name, selected: throughDoor }] : [])];
  if (!maneuvers.some(entry => entry.selected)) maneuvers.unshift({ value: "", label: maneuver.name, selected: true });
  // Throwing Technique: the Throw made as one of these Signature Techniques instead (its own window before this one gone).
  maneuvers.push(...throwAs.map(item => ({ value: `throwAs:${item.id}`, label: `${item.name} (Throwing Technique)` })));
  const signatures = throughDoor ? techniques.map(technique => {
    const refused = whyNotTechnique(actor, technique);
    const spent = (maneuverUsesLeft(actor, technique) <= 0) || Boolean(refused);
    const selected = technique.itemId === maneuver.itemId;
    const cost = maneuverKiCost(technique, null, actor);
    return { itemId: technique.itemId, name: technique.name, selected, disabled: !selected && (spent || !switchable),
      note: [cost ? `${cost} KP` : "", refused || (spent ? `no uses left this ${technique.usageLimit?.per ?? "encounter"}` : "")]
        .filter(Boolean).join(" \u00b7 ") };
  }) : null;
  const modifiers = modifiersFor(actor, maneuver).map(entry => {
    const weapons = (entry.modifier.targetsApparel && target) ? wieldedWeapons(target.items.contents) : [];
    const buddies = (entry.modifier.targetsApparel && target) ? targetableBuddies(target.items.contents, getTrait) : [];
    return { id: entry.modifier.itemId, maneuverId: entry.modifier.id, name: entry.modifier.name, disabled: entry.left <= 0, asks: entry.modifier.asks ?? "",
      ki: Number(entry.ki) || 0,
      // Its cost as written, for the Ki Point Cost box's "x(T)+y(T) [z]" (the owner's, 2026-12-10).
      written: (entry.modifier.kiCostPerTier || entry.modifier.kiCostPerBaseTier) ? kiCostWritten(entry.modifier) : "",
      price: [entry.actions ? `${entry.actions} ${entry.kind} Action(s)` : "", entry.ki ? `${entry.ki} KP` : ""].filter(Boolean)
        .join(" \u00b7 ") || "free",
      aims: entry.modifier.targetsApparel ? [{ value: "", label: "Them", tip: "The Damage is theirs, as any attack's." },
        { value: "apparel", label: "A piece of Apparel",
          tip: "On a hit, its Break Value is 1 lower - the Top Layer's - and they take half the Damage." },
        ...weapons.map(item => ({ value: `weapon:${item.id}`, label: item.name,
          tip: "On a hit, the Weapon takes the blow, less its Damage Reduction - and they take nothing." })),
        ...buddies.map(buddy => ({ value: `buddy:${buddy.id}`, label: `Their ${buddy.name}`,
          tip: "On a hit, the Buddy is destroyed - and they take nothing. Not if they Guard or take a Direct Hit." }))] : [] };
  });
  const weapons = weaponAsked ? Object.keys(DBUCharacterData.FOUNDATIONS).flatMap(foundation => weaponOffers(actor, foundation, weaponRestriction(actor, maneuver))
    .flatMap(entry => entry.item.system?.integrated
      ? [{ value: `${entry.key}|armed`, label: `${entry.label} - Armed`, foundation },
        { value: `${entry.key}|unarmed`, label: `${entry.label} - Unarmed`, foundation }]
      : [{ value: entry.key, label: entry.label, foundation }])) : null;
  // Elemental Blade on an attack with a Super Profile of its own: which one it keeps - asked in the Options, under the Weapon that has
  // it, shown while that Weapon is picked (elementalBlade).
  const esc = Handlebars.escapeExpression;
  const own = maneuver.superProfile ?? "";
  const blades = (weapons && own) ? weapons.flatMap(entry => {
    const item = actor.items.get?.(String(entry.value).split(":")[0]);
    const blade = gearReadingModule.qualityEntries(item?.system?.crafted).find(quality => quality.id === "elemental-blade")?.choice ?? "";
    return PROFILES[blade] ? [`<label class="dbu-aw-opt" data-aw-when="awWeapon=${esc(entry.value)}"><span>Elemental Blade</span><select
      name="awBlade"><option value="own">Keep ${esc(SUPER_PROFILES[own]?.label ?? own)}</option><option value="blade">Multi-Profile (${
      esc(PROFILES[blade].label)})</option></select></label>`] : [];
  }).join("") : "";
  return { maneuvers, signatures, modifiers, weapons, ...(weaponRestriction(actor, maneuver) ? { armedOnly: true } : {}), ...(blades ? { bladeOptions: blades } : {}) };
}

async function pickSignatureTechnique(actor, maneuver) {
  const techniques = signatureTechniquesOf(actor);

  if (!techniques.length) {
    ui.notifications.warn(
      `${actor.name} has no Signature Techniques. Build one on the Signature Techniques tab.`);
    return null;
  }

  let checked = false;

  const options = techniques.map(technique => {
    const cost = maneuverKiCost(technique, null, actor);
    // Its own limit, if it was given one. The door's [1/Round] is a limit across all of
    // them; this is a limit on this one, and the two are different statements.
    // Refused for a reason of its own - an Ultimate spent this Encounter, a Restricted one out of
    // its place - is shown and cannot be picked, with the reason beside it.
    const refused = whyNotTechnique(actor, technique);
    const spent = (maneuverUsesLeft(actor, technique) <= 0) || Boolean(refused);
    const first = !spent && !checked;
    if (first) checked = true;
    // The Profile's own cost is not in that number - it is added once the Profile is
    // declared, which happens after this - so a Technique that names one says which
    // rather than a price that would be wrong.
    const profile = technique.profile && (technique.profile !== "any")
      ? PROFILES[technique.profile]?.label ?? technique.profile
      : "";
    const note = [
      cost ? `${cost} KP` : "",
      profile,
      refused || (spent ? `no uses left this ${technique.usageLimit?.per ?? "encounter"}` : "")
    ].filter(Boolean).join(" \u00b7 ");

    return `<label class="dbu-technique${spent ? " dbu-technique-spent" : ""}">
        <input type="radio" name="technique" value="${technique.itemId}"
               ${first ? "checked" : ""} ${spent ? "disabled" : ""}/>
        <span class="dbu-technique-name">${Handlebars.escapeExpression(technique.name)}</span>
        ${note ? `<span class="dbu-technique-note">${note}</span>` : ""}
      </label>`;
  }).join("");

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: maneuver.name },
    content: `<p class="dbu-respond-hint">Which Signature Technique? This Maneuver costs
        1 Action and may be used once a Combat Round, whichever you pick.</p>
      <div class="dbu-technique-picker">${options}</div>`,
    buttons: [
      {
        action: "confirm",
        label: "Confirm",
        callback: (event, button, dialog) =>
          dialog.element.querySelector('input[name="technique"]:checked')?.value ?? null
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  return (typeof chosen === "string")
    ? techniques.find(technique => technique.itemId === chosen) ?? null
    : null;
}

/**
 * God Finisher, gained: "create a Signature Technique with a total TP Cost of 50 or less (you do not spend any Technique
 * Points) and the Required State (God Ki) Disadvantage." Made on the character with that Disadvantage on it, marked as
 * God Finisher's, and its builder opened.
 */
export async function createGodFinisherTechnique(actor, maneuver) {
  const [item] = await actor.createEmbeddedDocuments("Item", [{
    name: `${maneuver.name} Technique`,
    type: "maneuver",
    img: "icons/magic/lightning/bolt-strike-blue.webp",
    system: { type: "standard", attacking: true, requiresTarget: true, tags: ["signature"],
      signature: { level: "super", godFinisher: true,
        features: [{ id: "restricted-state", ranks: 1, choice: "god-ki" }] } }
  }]);
  ui.notifications.info(`${maneuver.name}: build its Signature Technique - ${GOD_FINISHER_TP} TP or less, no Technique Points spent.`);
  item?.sheet?.render(true);
}

/**
 * The Technique, used through the door.
 *
 * Which half wins is the whole of the rule. The door keeps what it charges and what it
 * limits: 1 Action, once a Combat Round, and the id the use is recorded against - that
 * last one is what makes [1/Round] a limit across every Technique rather than one
 * apiece. The Technique keeps everything about the attack, its own Item id included, so
 * its script fires and a charge declared on it is collected by it.
 *
 * `requiresTarget` is the door's: "Blast an Opponent away" is an Opponent whatever the
 * Technique's own header was left set to.
 */
function throughSignatureTechnique(door, technique) {
  return {
    ...technique,
    id: door.id,
    type: door.type,
    actionCost: door.actionCost,
    actionCostMax: 0,
    actionCostOpen: false,
    usageLimit: door.usageLimit,
    requiresTarget: true,
    // The union, so a Technique carrying a tag of its own keeps it and the door's
    // `signature` is there however the Technique was built.
    tags: [...new Set([...(door.tags ?? []), ...(technique.tags ?? [])])],
    signature: true,
    // Not a door itself, or using it would ask which Technique again.
    signatureTechnique: false,
    // What is left of the Technique to count separately. Only its limit: everything else
    // about it is what this definition already is.
    through: technique.usageLimit
      ? { id: technique.id, name: technique.name, usageLimit: technique.usageLimit }
      : null
  };
}


/**
 * The Modifier Maneuvers this character could apply to the one they are doing.
 *
 * Theirs, applicable, and with a use left - a Modifier limited to once a round is out of
 * uses like anything else. What it would cost is worked out here too, since that is the
 * whole of what a player weighs when they are offered one.
 */
export function modifiersFor(actor, base) {
  return actor.items
    .filter(item => (item.type === "maneuver") && (item.system.type === "modifier"))
    .map(definitionOf)
    .filter(modifier => !whyNotModify(modifier, base))
    // One opened by an effect alone - the Dance (Dancer) - only where it is.
    .filter(modifier => !whyNotSpecial(actor, modifier))
    .map(modifier => ({
      modifier,
      // The Base Maneuver's currency: a Modifier is part of doing that Maneuver rather
      // than a second thing done beside it, so a Modifier on a Counter costs Counter
      // Actions.
      actions: modifier.actionCost ?? 0,
      kind: (base.type === "counter") ? "counter" : "standard",
      ki: maneuverKiCost(modifier, null, actor),
      left: maneuverUsesLeft(actor, modifier)
    }))
    .sort((a, b) => a.modifier.name.localeCompare(b.modifier.name));
}

/**
 * Which Modifier Maneuvers are being applied to this one.
 *
 * Asked before anything is paid, with the rest of what can still be taken back: a
 * Modifier costs Actions and Ki, and a player who sees the price and changes their mind
 * has to be able to change it.
 *
 * Several at once, because nothing in the rule says one - "certain Maneuvers that can be
 * applied onto other Maneuvers" is a list, not a choice between them.
 *
 * @returns {Promise<?object[]>} the chosen entries, or null if the Maneuver was dropped
 */
async function askModifiers(actor, base, target = null, picked = undefined) {
  const offered = modifiersFor(actor, base);
  if (!offered.length) return [];
  // Ticked in the attack window (the user's, 2026-12-03), their questions answered there - nothing asked.
  if (Array.isArray(picked)) {
    const taken = offered.filter(entry => (entry.left > 0) && picked.some(each => each.id === entry.modifier.itemId));
    for (const entry of taken) {
      if (!entry.modifier.asks) continue;
      const said = picked.find(each => each.id === entry.modifier.itemId) ?? {};
      const aim = String(said.aim ?? "");
      const weapon = (aim.startsWith("weapon:") && target) ? wieldedWeapons(target.items.contents).find(each => `weapon:${each.id}` === aim) : null;
      const buddy = (aim.startsWith("buddy:") && target) ? targetableBuddies(target.items.contents, getTrait).find(each => `buddy:${each.id}` === aim) : null;
      entry.note = String(said.note ?? "");
      entry.atApparel = aim === "apparel";
      entry.atWeapon = weapon ? { itemId: weapon.id, name: weapon.name, ownerUuid: target.uuid } : null;
      entry.atBuddy = buddy ? { itemId: buddy.id, name: buddy.name, ownerUuid: target.uuid } : null;
    }
    return taken;
  }

  const rows = offered.map(entry => {
    const price = [
      entry.actions ? `${entry.actions} ${entry.kind} Action(s)` : "",
      entry.ki ? `${entry.ki} KP` : ""
    ].filter(Boolean).join(" \u00b7 ") || "free";
    const spent = entry.left <= 0;

    return `<label class="dbu-respond-option${spent ? " dbu-respond-blocked" : ""}"
             ${spent ? `data-tooltip="No uses of this left."` : ""}>
        <input type="checkbox" name="modifier" value="${entry.modifier.itemId}"
               ${spent ? "disabled" : ""}/>
        <span class="dbu-respond-name">${Handlebars.escapeExpression(entry.modifier.name)}</span>
        <span class="dbu-respond-source">${Handlebars.escapeExpression(price)}</span>
      </label>`;
  }).join("");

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${base.name} - Modifier Maneuvers` },
    content: `<p class="dbu-respond-hint">Applied onto this ${
        Handlebars.escapeExpression(base.name)}. What each costs is on top of what the
        Maneuver itself costs.</p>
      <div class="dbu-respond-dialog">${rows}</div>`,
    buttons: [
      {
        action: "confirm",
        label: "Confirm",
        callback: (event, button, dialog) =>
          [...dialog.element.querySelectorAll('input[name="modifier"]:checked')]
            .map(input => input.value)
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  if (!Array.isArray(chosen)) return null;

  const taken = offered.filter(entry => chosen.includes(entry.modifier.itemId));

  // "State the area you targeted with this Attacking Maneuver." Asked once each, after
  // they have been chosen and before anything is paid - the answer is for the table to
  // read rather than for the system to act on, so an empty one is an answer too.
  for (const entry of taken) {
    if (!entry.modifier.asks) continue;
    const said = await askModifierNote(entry.modifier, target);
    if (said === null) return null;
    entry.note = said.note;
    entry.atApparel = said.atApparel;
    entry.atWeapon = said.atWeapon;
    entry.atBuddy = said.atBuddy;
  }

  return taken;
}

/**
 * What the card keeps of what was applied to an attack.
 *
 * The numbers and the words, and nothing else: an attack is settled minutes later and
 * often on another client, so what was applied has to be on the card rather than looked
 * up from the Item - which may have been edited in between, or belong to somebody whose
 * Actor that client cannot reach.
 *
 * A Modifier Maneuver is the usual source and no longer the only one: the Feint Maneuver
 * hands its Basic Attack an entry of the same shape, because what the list holds is "a
 * named thing that changed this attack" and that is what a Feint is to the attack it
 * bought.
 */
export function appliedModifiers(entries) {
  return (entries ?? []).map(entry => ({
    id: entry.modifier.id,
    name: entry.modifier.name,
    damageCategoryShift: entry.modifier.damageCategoryShift ?? 0,
    strikePerTier: entry.modifier.strikePerTier ?? 0,
    woundPerTier: entry.modifier.woundPerTier ?? 0,
    note: entry.note ?? "",
    // Scarlet Spotter (1): 2 Critical Eye spent, its target's Damage Reduction ignored.
    ...(entry.ignoresDamageReduction ? { ignoresDamageReduction: true } : {}),
    // A Called Shot at a piece of Apparel: its Break Value on a hit, and half the Damage.
    atApparel: Boolean(entry.atApparel),
    // Or at one of the target's Weapons: its Life Points on a hit, and nothing to them.
    atWeapon: entry.atWeapon ?? null,
    // Or at their Active Buddy: destroyed on a hit, and nothing to them.
    atBuddy: entry.atBuddy ?? null
  }));
}

/**
 * The one question a Modifier Maneuver asks as it is applied.
 *
 * In the rulebook's own words, because the words are the question - "state the area you
 * targeted with this Attacking Maneuver" is not a list to choose from, and Called Shot's
 * five examples are examples rather than options. What is typed goes on the attack's card
 * for the ARC and the table to rule on.
 *
 * Where it may be aimed at a piece of Apparel - the Called Shot - that is asked beside it.
 *
 * @returns {Promise<?{note: string, atApparel: boolean}>} what was said, or null if the whole
 *   thing was dropped
 */
async function askModifierNote(modifier, target = null) {
  const escape = Handlebars.escapeExpression;
  // "An Opponent can use a Called Shot to target a Weapon with an Attacking Maneuver, reducing
  // its Life Points if it hits" - one of the target's, in hand.
  const weapons = (modifier.targetsApparel && target) ? wieldedWeapons(target.items.contents) : [];
  // "Make a Called Shot against a Character with an Active Buddy, claiming the Buddy as the target."
  const buddies = (modifier.targetsApparel && target) ? targetableBuddies(target.items.contents, getTrait) : [];
  const aim = (value, label, tip) => `
      <label class="dbu-wager" data-tooltip="${escape(tip)}">
        <input type="radio" name="aim" value="${escape(value)}" ${value ? "" : "checked"}/>
        <span>${escape(label)}</span>
      </label>`;
  const said = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: modifier.name },
    content: `
      <label class="dbu-wager">
        <span>${escape(modifier.asks)}</span>
        <input type="text" name="note" value=""/>
        <em>Written on the card in your own words. What it comes to is the ARC's.</em>
      </label>${modifier.targetsApparel ? [
        aim("", "Them", "The Damage is theirs, as any attack's."),
        aim("apparel", "A piece of Apparel",
          "On a hit, its Break Value is 1 lower - the Top Layer's - and they take half the Damage."),
        ...weapons.map(item => aim(`weapon:${item.id}`, item.name,
          "On a hit, the Weapon takes the blow, less its Damage Reduction - and they take nothing.")),
        ...buddies.map(buddy => aim(`buddy:${buddy.id}`, `Their ${buddy.name}`,
          "On a hit, the Buddy is destroyed - and they take nothing. Not if they Guard or take a Direct Hit."))
      ].join("") : ""}`,
    buttons: [
      {
        action: "confirm",
        label: "Confirm",
        callback: (event, button, dialog) => {
          const chosen = String(dialog.element.querySelector('input[name="aim"]:checked')?.value ?? "");
          const item = chosen.startsWith("weapon:") ? weapons.find(each => `weapon:${each.id}` === chosen) : null;
          const buddy = buddies.find(each => `buddy:${each.id}` === chosen);
          return {
            note: String(dialog.element.querySelector('input[name="note"]').value ?? "").trim(),
            atApparel: chosen === "apparel",
            atWeapon: item ? { itemId: item.id, name: item.name, ownerUuid: target.uuid } : null,
            atBuddy: buddy
              ? { itemId: buddy.id, name: buddy.name, ownerUuid: target.uuid } : null
          };
        }
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  return (said && (typeof said === "object")) ? said : null;
}

/**
 * Pay for the Modifiers, and let each of them do what it does.
 *
 * Everything is checked before anything is spent: a character who can afford the first of
 * two and not the second must not be left having paid for the first. Anything that fires
 * afterwards is in place before the Base Maneuver is declared, which is what "applied onto
 * the Maneuver you are doing" means for a roll.
 *
 * @returns {Promise<boolean>} false when nothing was paid and nothing should happen
 */
async function applyModifiers(actor, applied, { maneuver = null, declared = null } = {}) {
  if (!applied.length) return true;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  let byEyes, byAdaptation, lightKi, unreduced, byStacks;
  ({ applied, byEyes, byAdaptation, lightKi, unreduced, byStacks } = await calledShotChoices(actor, applied, { maneuver, declared }));
  return payModifiers(actor, applied, { round, byEyes, byAdaptation, lightKi, unreduced, byStacks });
}

/**
 * What a Called Shot may be paid with in place of its Action, and what else it may buy (applyModifiers) - each asked through
 * declareQuestion: rows of the attack window, shown while Called Shot is ticked there. The Modifiers as they then stand.
 */
async function calledShotChoices(actor, applied, { maneuver = null, declared = null } = {}) {
  const { declareConfirm, declareQuestion } = await import("./maneuvers.mjs");
  // Pinpoint Combat (2): "When making an Attacking Maneuver, you may spend 2 stacks of Critical Eye to use the Called Shot
  // Maneuver without spending an Action through its effects" - asked, once a Round; paid with the rest below.
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const called = applied.find(entry => ((entry.modifier?.id ?? entry.id) === "called-shot") && entry.actions);
  let byEyes = false;
  if (called && (actor.system.effects?.slots?.["calledShot.byCriticalEye"] === true)
    && ((Number(actor.system.resources?.criticaleye?.stacks) || 0) >= 2)
    && (actor.getFlag?.("dbu-ttrpg", "pinpointCalledRound") !== round)) {
    byEyes = await declareConfirm(actor, declared, "pinpointCalled", { classes: ["dbu-dialog"],
      window: { title: `${actor.name} - Pinpoint Combat` },
      content: "<p>The Called Shot for 2 stacks of Critical Eye instead of its Action?</p>", rejectClose: false }, { slot: "calledShot.byCriticalEye" });
    if (byEyes) applied = applied.map(entry => (entry === called) ? { ...entry, actions: 0 } : entry);
  }
  // Cerealian Genes (5): "When making an Attacking Maneuver, you may spend 2 Adaptation Points to turn that Attacking Maneuver into a
  // Called Shot without paying the additional Action Cost" - asked, once a Round; paid with the rest below.
  let byAdaptation = false;
  if (called && !byEyes && (actor.system.effects?.slots?.["cerealianGenes.calledShot"] === true)
    && ((Number(actor.system.resources?.adaptation?.stacks) || 0) >= 2)
    && (actor.getFlag?.("dbu-ttrpg", "cerealianCalledRound") !== round)) {
    byAdaptation = await declareConfirm(actor, declared, "cerealianCalled", { classes: ["dbu-dialog"],
      window: { title: `${actor.name} - Cerealian Genes` },
      content: "<p data-tooltip=\"Once a Round\">The Called Shot for 2 Adaptation Points instead of its Action?</p>", rejectClose: false }, { slot: "cerealianGenes.calledShot" });
    if (byAdaptation) applied = applied.map(entry => (entry === called) ? { ...entry, actions: 0 } : entry);
  }
  // Weak Point Analysis, its Clash won: "you may make that Maneuver a Called Shot" - the next Attacking Maneuver at them this
  // Round, the Called Shot on it without its Action.
  const aimedAt = new Set(Array.from(game.user.targets ?? []).map(token => token.actor?.uuid));
  const weak = (await import("./chat.mjs")).weakPoints(actor).find(entry => entry.won && !entry.message && aimedAt.has(entry.uuid));
  let weakCalled = false;
  if (called && !byEyes && !byAdaptation && weak) {
    weakCalled = true;
    applied = applied.map(entry => (entry === called) ? { ...entry, actions: 0 } : entry);
  }
  // Attentive Warrior (3): "If you have Initiative Advantage, when making an Attacking Maneuver, you may apply the Called Shot
  // Modifier Maneuver to that Attacking Maneuver without spending an Action" - asked, once an Encounter.
  const encounter = game.combat?.id ?? "none";
  if (called && !byEyes && !byAdaptation && !weakCalled && (actor.system.effects?.slots?.["calledShot.byAdvantage"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "attentiveCalledEncounter") !== encounter)
    && (await import("./effects/conditions.mjs")).initiativeAdvantageOf(actor)
    && await declareConfirm(actor, declared, "attentiveCalled", { classes: ["dbu-dialog"],
      window: { title: `${actor.name} - Attentive Warrior` },
      content: `<p data-tooltip="Initiative Advantage. Once an Encounter.">The Called Shot without its Action?</p>`, rejectClose: false }, { slot: "calledShot.byAdvantage" })) {
    await actor.setFlag("dbu-ttrpg", "attentiveCalledEncounter", encounter);
    applied = applied.map(entry => (entry === called) ? { ...entry, actions: 0 } : entry);
  }
  // Dedicated Spotter (3): "If an Ally uses an Attacking Maneuver while you are in the Spectator State, you may make that Attacking
  // Maneuver a Called Shot" - asked of the Spectator, once an Encounter: the Called Shot without its Action.
  if (called && (applied.find(entry => entry === called)?.actions > 0)) {
    const { alliesOnScene } = await import("./chat.mjs");
    const spotter = alliesOnScene(actor).find(ally => ((Number(ally.system?.states?.spectator) || 0) > 0)
      && (ally.system?.effects?.slots?.["spotter.calledShot"] === true)
      && (ally.getFlag?.("dbu-ttrpg", "spotterCalledEncounter") !== encounter));
    // The Spectator's to answer - never the attack window's.
    if (spotter && ((await declareQuestion(actor, declared ?? {}, { who: spotter, key: "spotterCalled", slot: "spotter.calledShot", kind: "choice", none: "no",
      title: `${spotter.name}: Dedicated Spotter - ${actor.name}'s Called Shot`,
      options: [{ value: "yes", label: "Make it a Called Shot - no Action of theirs (once an Encounter)" }, { value: "no", label: "No" }] })) === "yes")) {
      const { requestActorUpdate } = await import("./chat.mjs");
      await requestActorUpdate(spotter, { "flags.dbu-ttrpg.spotterCalledEncounter": encounter });
      applied = applied.map(entry => (entry === called) ? { ...entry, actions: 0 } : entry);
    }
  }
  // Light Weapons Specialist (2): "When you use the Basic Attack Maneuver to make an Armed Attack with a Small Size Weapon, spend
  // 4(bT) Ki Points to make that Attacking Maneuver a Called Shot without spending an Action" - asked, once a Round.
  let lightKi = 0;
  const lightRound = actor.getFlag?.("dbu-ttrpg", "lightCalledRound") === round;
  if (called && (applied.find(entry => entry === called)?.actions > 0) && !lightRound
    && (actor.system.effects?.slots?.["lightWeapons.calledShot"] === true) && throughBasicAttack(maneuver)
    && declared?.weapon && !declared.weapon.unarmed && (declared.weapon.weaponSize === "small")) {
    const cost = 4 * Math.max(1, Number(actor.system.baseTierOfPower) || 1);
    if (await declareConfirm(actor, declared, "lightCalled", { classes: ["dbu-dialog"],
      window: { title: `${actor.name} - Light Weapons Specialist` },
      content: `<p data-tooltip="A Small Weapon's Basic Attack. Once a Round.">The Called Shot for ${cost} Ki Points instead of its Action?</p>`,
      rejectClose: false }, { slot: "lightWeapons.calledShot" })) {
      lightKi = cost;
      applied = applied.map(entry => (entry === called) ? { ...entry, actions: 0 } : entry);
      await actor.setFlag("dbu-ttrpg", "lightCalledRound", round);
    }
  }
  // Striking Love (3): "you may spend a stack of Love to make that Attacking Maneuver a Called Shot" (`calledShot.forStack.<resource>`) - asked, once a Round.
  let byStacks = null;
  const forStack = Object.entries(actor.system.effects?.slots ?? {}).find(([key, held]) => key.startsWith("calledShot.forStack.") && ((Number(held?.add) || 0) > 0));
  if (called && (applied.find(entry => (entry.modifier?.id ?? entry.id) === "called-shot")?.actions > 0) && forStack
    && (actor.getFlag?.("dbu-ttrpg", "stackCalledRound") !== round)) {
    const name = forStack[0].slice(20), count = Number(forStack[1].add) || 1;
    const { freeStacks } = await import("./effects/conditions.mjs");
    const { resourceDefinitions } = await import("./effects/traits.mjs");
    const said = (forStack[1].parts ?? []).map(part => part.source).find(Boolean) ?? "Called Shot";
    if ((freeStacks(actor, name) >= count) && await declareConfirm(actor, declared, "stackCalled", { classes: ["dbu-dialog"], window: { title: `${actor.name} - ${said}` },
      content: `<p data-tooltip="Once a Round">The Called Shot for ${count} ${Handlebars.escapeExpression(resourceDefinitions()[name]?.label ?? name)} instead of its Action?</p>`, rejectClose: false }, { slot: forStack[0] })) {
      byStacks = { name, count };
      applied = applied.map(entry => ((entry.modifier?.id ?? entry.id) === "called-shot") ? { ...entry, actions: 0 } : entry);
    }
  }
  // Scarlet Spotter (1): "If you target an Opponent with a Called Shot, you may spend 2 stacks of Critical Eye to ignore that
  // Opponent's Damage Reduction" - asked, with 2 more held than Pinpoint Combat took; marked on the Called Shot itself.
  const aimed = applied.find(entry => (entry.modifier?.id ?? entry.id) === "called-shot");
  const original = aimed ? (called ?? aimed) : null;
  let unreduced = false;
  if (aimed && (actor.system.effects?.slots?.["calledShot.ignoreDamageReduction"] === true)
    && ((Number(actor.system.resources?.criticaleye?.stacks) || 0) - (byEyes ? 2 : 0) >= 2)) {
    unreduced = await declareConfirm(actor, declared, "scarletUnreduced", { classes: ["dbu-dialog"],
      window: { title: `${actor.name} - Scarlet Spotter` },
      content: "<p>2 stacks of Critical Eye to ignore their Damage Reduction?</p>", rejectClose: false }, { slot: "calledShot.ignoreDamageReduction" });
    if (unreduced) original.ignoresDamageReduction = true;
  }
  return { applied, byEyes, byAdaptation, lightKi, unreduced, byStacks };
}

/** The Modifier Maneuvers paid: their Actions and Ki, what a Called Shot was paid with instead, each one's use recorded (applyModifiers). */
async function payModifiers(actor, applied, { round, byEyes, byAdaptation, lightKi, unreduced, byStacks = null }) {
  const actions = { standard: 0, counter: 0 };
  let ki = lightKi;
  for (const entry of applied) {
    actions[entry.kind] += entry.actions;
    ki += entry.ki;
  }

  for (const [kind, amount] of Object.entries(actions)) {
    if (amount && (actionsWithin(actor, kind) < amount)) {
      ui.notifications.warn(
        `${actor.name} needs ${amount} ${kind} Action(s) for those Modifier Maneuvers.`);
      return false;
    }
  }

  // One price for all of them, so the Capacity check is made against the whole of what is
  // being spent rather than against each piece of it.
  if (ki && !await spendManeuverCost(actor, { name: "those Modifier Maneuvers" }, ki)) {
    return false;
  }

  for (const [kind, amount] of Object.entries(actions)) {
    if (amount) await spendActions(actor, amount, kind);
  }
  // For stacks of a Resource (`calledShot.forStack.<resource>`): spent now, once a Round.
  if (byStacks) {
    await (await import("./chat.mjs")).spendStacks(actor, byStacks.name, byStacks.count);
    await actor.setFlag("dbu-ttrpg", "stackCalledRound", round);
  }
  if (byEyes || unreduced) {
    const { replaceObject } = await import("./conditions.mjs");
    const resources = { ...(actor.system.resources ?? {}) };
    const left = (Number(resources.criticaleye?.stacks) || 0) - (byEyes ? 2 : 0) - (unreduced ? 2 : 0);
    if (left > 0) resources.criticaleye = { ...resources.criticaleye, stacks: left };
    else delete resources.criticaleye;
    await actor.update({ "system.resources": replaceObject(resources),
      ...(byEyes ? { "flags.dbu-ttrpg.pinpointCalledRound": round } : {}) });
  }
  if (byAdaptation) {
    await (await import("./chat.mjs")).setResource(actor, "adaptation", (Number(actor.system.resources?.adaptation?.stacks) || 0) - 2);
    await actor.setFlag("dbu-ttrpg", "cerealianCalledRound", round);
  }

  for (const entry of applied) {
    await recordManeuverUse(actor, entry.modifier);
    // Scoped to its own Item, like every `on used`: what a Modifier does is its own
    // business, and the Base Maneuver's script is fired separately when that is used.
    await fireMoment(actor, "on-used", { maneuver: entry.modifier, actionsSpent: entry.actions },
      { only: entry.modifier.itemId });
  }

  return true;
}


/**
 * What a Clash of Saving Throws says it is for, in the words of the Maneuver that opened it.
 *
 * The reason line is what the two players read before they decide whether to spend anything
 * on the roll, so it says what winning buys rather than only who is rolling.
 */
function saveClashReason(actor, target, maneuver) {
  if (maneuver.internalAttack) {
    return `${actor.name} goes for the inside of ${target.name}. Win and ${actor.name} `
      + `leaves the Encounter, ${target.name} loses 2(T) of Soak Value and Defense Value, `
      + `and ${actor.name} comes back out when they choose to.`;
  }
  return `${actor.name} goes at ${target.name} where it hurts. Win and they are Impaired, `
    + `and Compelled against ${actor.name} until the end of ${actor.name}'s next turn.`;
}

/**
 * How many stacks of its own Resource to hold, asked as a total rather than a change.
 *
 * "Gain any number of Holding Back Stacks (the maximum you can possess is equal to your
 * base Tier of Power)", and "you can instead choose to remove any number of them or gain
 * more up to your maximum". Two sentences, one number: where the field ends up is what you
 * hold, whether that is more than before or less.
 *
 * The field starts where you already are, so confirming without touching it changes
 * nothing - which is the safe answer to a question the player may have opened by accident.
 *
 * Which Resource it is about is asked of the library rather than carried on the Maneuver:
 * every Resource records which Trait hands it out, and that is this Maneuver.
 *
 * @returns {Promise<?{name: string, stacks: number}>} the Resource and its new total, or
 *   null if the question was dropped
 */
/**
 * Where is this Soar taking them?
 *
 * Offered rather than taken: "can", both times in the entry, so the list always ends with
 * staying where they are. The Defense Value is the Maneuver's whatever they pick.
 *
 * @returns {Promise<number|false|null>} the rank to move to, `false` for staying, `null`
 *   if the question was closed.
 */
async function askSoar(actor, maneuver) {
  const { soarOptions } = await import("./environments.mjs");
  const options = soarOptions(actor.system);

  const rows = [
    ...options.map(option => `
      <label class="dbu-respond-option">
        <input type="radio" name="soar" value="${option.rank}"/>
        <span class="dbu-respond-name">${Handlebars.escapeExpression(option.label)}</span>
      </label>`),
    `<label class="dbu-respond-option">
        <input type="radio" name="soar" value="stay" checked/>
        <span class="dbu-respond-name">Stay where you are</span>
        <span class="dbu-respond-source">the Defense Value either way</span>
      </label>`
  ].join("");

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: maneuver.name },
    content: rows,
    buttons: [
      {
        action: "confirm",
        label: "Soar",
        callback: (event, button, dialog) =>
          dialog.element.querySelector('input[name="soar"]:checked')?.value ?? "stay"
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  if (!chosen) return null;
  return (chosen === "stay") ? false : Number(chosen);
}

export async function askHoldingBack(actor, maneuver) {
  const { resourceCeiling, resourceDefinitions } = await import("./effects/traits.mjs");

  const found = Object.entries(resourceDefinitions())
    .find(([, definition]) => definition.id === maneuver.id);
  if (!found) return null;

  const [name, definition] = found;
  const most = resourceCeiling(definition, actor);
  const now = actor.system.resources?.[name]?.stacks ?? 0;
  const label = definition?.label ?? maneuver.name;

  const typed = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: maneuver.name },
    content: `
      <label class="dbu-wager">
        <span>${Handlebars.escapeExpression(label)} stacks</span>
        <input type="number" name="stacks" value="${now}" min="0" max="${most}"/>
        <em>Up to ${most} - your base Tier of Power. You have ${now}. Each one takes a Tier
          of Power off and adds 1 to your Concealment (up to 3); all ${most} sets your Tier
          of Power to 1 and costs 1(bT) on every Combat Roll.</em>
      </label>`,
    buttons: [
      {
        action: "confirm",
        label: "Confirm",
        callback: (event, button, dialog) => {
          const value = Math.floor(
            Number(dialog.element.querySelector('input[name="stacks"]').value));
          // Clamped here as well as on the input: `max` on a number field is advice to the
          // browser and a typed number gets through it.
          return Number.isFinite(value) ? Math.min(Math.max(0, value), most) : now;
        }
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  return (typeof typed === "number") ? { name, stacks: typed } : null;
}

/**
 * What the Magic Trick's chosen effect is, in a sentence for the card.
 *
 * The number is the same for two of the three and is read off the character when the
 * Maneuver is used, so a Rank gained mid-Encounter counts.
 */
/**
 * The Use Magic Ranks the Magic Trick counts - Whimsical Magic (6): "treat your number of Use Magic Skill Ranks as if they
 * were doubled (this can allow them to be treated as if they were beyond 5)".
 */
function magicTrickRanks(actor, maneuver) {
  const ranks = Number(actor.system.skills?.[maneuver.moveSkill]?.ranks) || 0;
  return ranks * ((actor.system.effects?.slots?.["whimsical.trickRanks"] === true) ? 2 : 1);
}

/**
 * Whimsical Magic (8): every Opponent not at Long Range - not an Ally of yours, on the scene, not Defeated -
 * but the one aimed at.
 */
function trickOpponents(actor, aimed) {
  return [...new Map((globalThis.canvas?.tokens?.placeables ?? [])
    .filter(token => token.actor && (isCharacter(token.actor)) && (token.actor.uuid !== actor.uuid)
      && (token.actor.uuid !== aimed?.uuid) && areOpponents(token.actor, actor) && !token.actor.system?.defeated
      && !atLongRange(actor, token.actor))
    .map(token => [token.actor.uuid, token.actor])).values()];
}

function magicTrickNote(actor, maneuver, trick, target) {
  const ranks = magicTrickRanks(actor, maneuver);
  const squares = (maneuver.movePerRank ?? 1) * ranks;
  const many = `${squares} Square${squares === 1 ? "" : "s"}`;
  const them = target?.name ?? "them";

  if (trick === "impair") {
    return `${actor.name} works a trick on ${them}. Win and they are Impaired until the `
      + `start of ${actor.name}'s next turn; lose and ${them} may Exploit.`;
  }
  if (trick === "shove") {
    return `${actor.name} works a trick on ${them}. Win and ${them} moves ${many} - `
      + `${actor.name}'s Use Magic Ranks; lose and ${them} may Exploit.`;
  }
  // Trickster Magician (2): the first two on one Clash.
  if (trick === "both") {
    return `${actor.name} works a trick on ${them}. Win and they are Impaired until the start of ${actor.name}'s next turn `
      + `and move ${many}; lose and ${them} may Exploit.`;
  }
  return `Move up to ${many} - ${actor.name}'s Use Magic Ranks. This movement does not `
    + "trigger the Exploit Maneuver.";
}

/**
 * Which of the Magic Trick's three effects is being used.
 *
 * Asked before anything is paid for. The first two need somebody to aim at and the third
 * does not, so aiming is checked here rather than by the Maneuver's own `requiresTarget` -
 * which would have demanded a target for the one effect that has none.
 *
 * @returns {Promise<string>} "impair", "shove", "move", or "" if the question was dropped
 */
/**
 * Which of the No Effort Maneuver's effects this use is.
 *
 * Its file lists them, `key=Label` each. Cancel Energy Charge is offered only while there is
 * a charge to cancel - "you lose all gathered Energy Charges" is nothing to lose otherwise.
 *
 * @returns {Promise<?{key: string, label: string}>}
 */
export function effortsOf(maneuver, charging = false) {
  return (maneuver?.efforts ?? []).map(entry => {
    const [key, ...label] = String(entry).split("=");
    return { key: key.trim(), label: (label.join("=") || key).trim() };
  }).filter(effort => effort.key && ((effort.key !== "cancel-charge") || charging));
}

async function askEffort(actor, maneuver) {
  const offered = effortsOf(maneuver, Boolean(actor.system.charging?.maneuverId));
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: maneuver.name },
    content: "",
    buttons: [
      ...offered.map(effort => ({ action: effort.key, label: effort.label })),
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  return offered.find(effort => effort.key === chosen) ?? null;
}

async function askMagicTrick(actor, maneuver, target) {
  const ranks = magicTrickRanks(actor, maneuver);
  const squares = (maneuver.movePerRank ?? 1) * ranks;
  const aimed = target ? target.name : "";
  // Whimsical Magic (8): aimed at an Opponent, once an Encounter - asked with the effect.
  const allOffered = Boolean(target) && (actor.system.effects?.slots?.["whimsical.trickAll"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "trickAllEncounter") !== (game.combat?.id ?? "none"))
    && areOpponents(target, actor) && (trickOpponents(actor, target).length > 0);
  // Trickster Magician (2): "you may apply up to 3 of its effects at once" - boxes rather than one choice, once an Encounter.
  const multi = (actor.system.effects?.slots?.["trickster.multi"] === true)
    && (actor.getFlag?.("dbu-ttrpg", "tricksterEncounter") !== (game.combat?.id ?? "none"));
  const kind = multi ? "checkbox" : "radio";

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: maneuver.name },
    content: `
      <div class="dbu-defend-list">
        <label class="dbu-defend-option">
          <input type="${kind}" name="trick" value="impair" checked/>
          <span class="dbu-defend-body">
            <span class="dbu-defend-head"><strong>Impair them</strong></span>
            <span class="dbu-defend-summary">An Opponent in your Melee Range. A Clash of
              Use Magic against their Intuition or Use Magic; win and they are Impaired
              until the start of your next turn.${aimed ? ` Aimed at ${aimed}.` : ""}</span>
          </span>
        </label>
        <label class="dbu-defend-option">
          <input type="${kind}" name="trick" value="shove"/>
          <span class="dbu-defend-body">
            <span class="dbu-defend-head"><strong>Move them</strong></span>
            <span class="dbu-defend-summary">Any Character in your Melee Range, the same
              Clash; win and they move ${squares} Square${squares === 1 ? "" : "s"} - your
              Use Magic Ranks.${aimed ? ` Aimed at ${aimed}.` : ""}</span>
          </span>
        </label>
        <label class="dbu-defend-option">
          <input type="${kind}" name="trick" value="move"/>
          <span class="dbu-defend-body">
            <span class="dbu-defend-head"><strong>Move yourself</strong></span>
            <span class="dbu-defend-summary">${squares}
              Square${squares === 1 ? "" : "s"}, no Clash, and nothing to Exploit.</span>
          </span>
        </label>
      </div>
      ${multi ? `<p class="dbu-respond-hint">Trickster Magician: tick up to all three (once an Encounter) - the first two on one Clash.</p>` : ""}
      ${allOffered ? `<label class="dbu-respond-option"><input type="checkbox" name="trickAll"/>
        <span class="dbu-respond-name">Whimsical Magic: every Opponent not at Long Range</span>
        <span class="dbu-respond-source">once an Encounter - a Clash at each</span></label>` : ""}`,
    buttons: [
      {
        action: "confirm",
        label: "Confirm",
        callback: (event, button, dialog) => {
          const picked = [...dialog.element.querySelectorAll('input[name="trick"]:checked')].map(input => input.value).join("+");
          return (picked && dialog.element.querySelector('input[name="trickAll"]')?.checked) ? `${picked}:all` : picked;
        }
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  if ((typeof chosen !== "string") || !chosen || (chosen === "cancel")) return "";
  const [trick, all] = chosen.split(":");

  // The two that open a Clash need somebody to open it against. Refused here rather than
  // by the Maneuver asking for a target outright, since the third effect needs none.
  const clashing = trick.split("+").some(part => part !== "move");
  if (clashing && !target) {
    ui.notifications.warn(`${maneuver.name} needs a target for that. Target a token first.`);
    return "";
  }
  // "Target an Opponent within your Melee Range" - or, Whimsical Magic (5), "Characters outside of your Melee Range ...
  // must not be at Long Range".
  if (clashing) {
    const far = (actor.system.effects?.slots?.["whimsical.trickReach"] === true)
      ? (atLongRange(actor, target) ? `${target.name} is at Long Range.` : "")
      : whyNotWithinMelee(actor, target, maneuver.name);
    if (far) {
      ui.notifications.warn(far);
      return "";
    }
  }

  return (all && clashing) ? `${trick}:all` : trick;
}

/**
 * Which way a Maneuver that throws a State went, said on its card.
 *
 * The one thing about it a reader cannot work out for themselves: the Maneuver is the same
 * either way and the card would otherwise look identical whether somebody had just gone
 * liquid or just come back.
 */
/**
 * Where a Soar took them, for the card.
 *
 * Said rather than left to the sheet: a height change is a thing the other players want
 * to know about, and the Battlefields tab is one character's own.
 */
function soarNote(maneuver, soarTo) {
  if (!maneuver.soars) return "";
  if (soarTo === false) return "Stays where they are.";
  if (soarTo === 0) return "Comes down to the ground.";

  const { HIGH_ENVIRONMENTS } = soarNames;
  const name = HIGH_ENVIRONMENTS.find(sky => sky.rank === soarTo)?.name ?? "";
  return name ? `Now in the ${name}.` : "";
}

function stateNote(maneuver, toggled) {
  if (!maneuver.togglesState || !toggled) return "";
  const name = maneuver.togglesState.charAt(0).toUpperCase() + maneuver.togglesState.slice(1);
  return (toggled === "in")
    ? `Now in the ${name} Special State.`
    : `Out of the ${name} Special State.`;
}

/**
 * What this Maneuver's card says at the table, beyond its own name.
 *
 * For the Maneuvers whose effect this system deliberately does not carry out. The Flip
 * Maneuver is the first of them: "move a number of Squares up to twice your number of
 * Skill Ranks in Acrobatics" - and this system moves nobody, so the number is what the
 * card can give, and the rest of the rule goes with it in the entry's own words.
 *
 * The number is read when the Maneuver is used rather than when the Item was made, so a
 * Rank gained mid-Encounter counts. At no Ranks there is no allowance, and it says so
 * rather than offering a zero dressed up as one.
 *
 * @returns {string} what to print under the Maneuver's name, or "" for most of them
 */
/**
 * What a Power Up destroys: every Scouter of a low enough Craft DC in the world, named, for
 * the table to say which were within 15 Squares. "If the Craft DC of a Scouter is Expert or
 * lower, it can be destroyed when a Character of Tier of Power 2+ (Qualified) or 3+ (Expert)
 * uses the Power Up Maneuver within 15 Squares of you."
 */
function powerUpBreaks(actor, maneuver) {
  if (!maneuver.powerUp) return "";
  const broken = brokenByPowerUp(game.actors?.contents ?? [], actor.system.tierOfPower ?? 1, getTrait);
  if (!broken.length) return "";
  const named = broken.map(entry => `${entry.item.name} (${entry.actor.name})`);
  return `Destroyed if within 15 Squares: ${named.join(", ")}.`;
}

/** The Ranks a moving Maneuver counts - Acrobat Star (2)'s one more for the Flip, "this can allow you to exceed your maximum". */
function moveRanks(actor, maneuver) {
  const own = Number(actor.system.skills?.[maneuver.moveSkill]?.ranks) || 0;
  const more = (maneuver.id === "flip") ? Math.max(0, Math.floor(Number(actor.system.effects?.slots?.["flip.extraRanks"]?.add) || 0)) : 0;
  return own + more;
}

/**
 * Acrobat Star (3): "When you use the Flip Maneuver, instead of moving any number of Squares, you can stop being Prone." Asked
 * where Prone, once a Round and twice an Encounter; Prone gone, and the Flip moves nobody.
 */
async function askAcrobatStand(actor) {
  if ((actor.system.effects?.slots?.["flip.standUp"] !== true) || !((Number(actor.system.conditions?.prone) || 0) > 0)) return false;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const used = actor.getFlag?.("dbu-ttrpg", "acrobatStand") ?? {};
  const encounter = (used.combat === (game.combat?.id ?? "none")) ? (Number(used.n) || 0) : 0;
  if ((used.round === round) || (encounter >= 2)) return false;
  const yes = await foundry.applications.api.DialogV2.confirm({
    classes: ["dbu-dialog"], window: { title: `${actor.name} - Acrobat Star` },
    content: `<p data-tooltip="Once a Round, twice an Encounter.">Stop being Prone instead of moving?</p>`, rejectClose: false });
  if (!yes) return false;
  await actor.setFlag("dbu-ttrpg", "acrobatStand", { round, combat: game.combat?.id ?? "none", n: encounter + 1 });
  const { setCondition } = await import("./conditions.mjs");
  await setCondition(actor, "prone", 0);
  return true;
}

function maneuverNote(actor, maneuver) {
  const said = String(maneuver.says ?? "").trim();
  if (!maneuver.moveSkill || !maneuver.movePerRank) return said;

  const skill = actor.system.skills?.[maneuver.moveSkill];
  const ranks = moveRanks(actor, maneuver);
  const squares = maneuver.movePerRank * ranks;
  const name = skill?.label ?? maneuver.moveSkill;

  const far = squares
    ? `Move up to ${squares} Square${squares === 1 ? "" : "s"} - `
      + `${maneuver.movePerRank} per Rank of ${name}, and you have ${ranks}.`
    : `No Ranks in ${name}, so this moves you nowhere.`;

  return said ? `${far} ${said}` : far;
}

/**
 * Hold a Maneuver back instead of using it.
 *
 * "You may use this Maneuver to delay its use but pay the Action Cost and KP Cost
 * immediately." So everything up to the payment has already happened by the time this is
 * reached, and everything after it does not: no script, no Profile spent, no card for the
 * Maneuver itself. What is posted is the holding.
 *
 * The Maneuver is offered straight back on that card as an Out-of-Sequence Maneuver
 * marked free, which is the whole of "you may use that Maneuver without paying the Action
 * Cost or KP Cost": out of sequence waives the Action for everything, and `free` waives
 * the Ki for this.
 *
 * @returns {Promise<boolean>} true, because the Maneuver was declared and paid for even
 *                             though it has not happened
 */
async function holdManeuver(actor, maneuver, held, actionsSpent) {
  const cost = actionCostOf(maneuver, actionsSpent);

  // The Triggered Maneuver's own card: its name, its Exploitable line, and a line saying
  // what is being held and on what.
  const card = await postManeuver(actor, held.modifier, {
    note: `Holding ${maneuver.name} - ${held.note || "no trigger stated"}`
  });

  await actor.update({
    "system.delayed": {
      itemId: maneuver.itemId ?? "",
      maneuverId: maneuver.id ?? "",
      name: maneuver.name,
      trigger: held.note ?? "",
      actions: cost.amount,
      actionKind: cost.kind,
      messageId: card?.id ?? ""
    }
  });

  // Offered on that card, to this character, free. One offer, taken once - which is what
  // the offer machinery already enforces.
  if (card) {
    offerDelayed(card, actor, maneuver, held.note ?? "");
  }

  return true;
}

/**
 * Whether this character is holding a Maneuver back, as the sheet wants to say it.
 *
 * Read rather than worked out: the trigger is in the player's own words and the Actions
 * are what they actually paid, and neither can be derived from anything else.
 */
export function delayedManeuver(actor) {
  const held = actor.system.delayed;
  if (!held?.itemId && !held?.maneuverId) return null;
  return {
    ...held,
    // Said on the sheet, since a holding with no trigger written on it is one nobody can
    // rule on.
    trigger: held.trigger || "no trigger stated"
  };
}

/**
 * Let go of what was being held, without using it.
 *
 * Two things end a holding early: the start of your next turn, which is where the entry
 * puts it, and an Exploit provoked by the holding taking Damage off you.
 */
export async function dropDelayed(actor) {
  if (!delayedManeuver(actor)) return false;
  await actor.update({
    "system.delayed": {
      itemId: "", maneuverId: "", name: "", trigger: "", actions: 0,
      actionKind: "standard", messageId: ""
    }
  });
  return true;
}

/**
 * Mark an Opponent as Analyzed, with the clock on whoever did it.
 *
 * "They become Analyzed until the end of your next turn." Two characters and one rule:
 * the Condition is theirs and the turn is yours, which is what a duration `on` somebody
 * else is for. Keeping the clock on the analyser is also what makes "your Combat Rolls
 * against Analyzed Opponents" answerable - the entry naming them is the record of who it
 * was, so nothing has to be written down twice.
 */
async function analyze(actor, target) {
  const { setCondition } = await import("./conditions.mjs");
  const { lasting, EDGES, KINDS } = await import("./durations.mjs");

  await setCondition(target, "analyzed", 1);
  return lasting(actor, {
    kind: KINDS.CONDITION,
    key: "analyzed",
    edge: EDGES.END,
    next: true,
    on: target.uuid,
    source: "Analysis"
  });
}

/**
 * Take Life and Ki off the one being held, and keep the Ki.
 *
 * "For each Action you spend, reduce their Life and Ki Points by 1/2 (rounded up) of your
 * Might and regain Ki Points equal to the total amount of Ki Points lost by the target."
 *
 * Rounded up per Action rather than once at the end: the sentence prices one Action and
 * says to do it for each, and on an odd Might the two differ - three Actions at half of 5
 * is nine, where half of fifteen is eight.
 *
 * What comes back is what they actually lost, which is not always what was taken off the
 * top: a Grappled with three Ki left against a drain of ten loses three and hands over
 * three. And it is capped again on the way in by the drainer's own maximum, because that is
 * what regaining Ki Points means everywhere else in this system.
 *
 * @returns {Promise<boolean>} false if nothing could be drained, so the Maneuver is unused
 */
/**
 * Where a Power Drain's Ki goes from a Grapple, with an Energy-Suction Device in hand.
 *
 * By the table's ruling: into the Device when the Device is the only thing giving them Power
 * Drain; their choice when they had it already. Without a Device, to them.
 *
 * @returns {Promise<object|false|null>} the Device, `false` for themselves, null if closed
 */
async function drainDestination(actor, maneuver, store) {
  if (!store) return false;
  const { openedWithoutGear } = await import("./maneuvers.mjs");
  if (!openedWithoutGear(actor, maneuver)) return store;

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: maneuver.name },
    content: `<p>Where does the Ki go?</p>`,
    buttons: [
      { action: "self", label: actor.name },
      { action: "store", label: store.name },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (chosen === "store") return store;
  if (chosen === "self") return false;
  return null;
}

/**
 * Pay for an attack with the Ki an Item stores, where it can and the player says so.
 *
 * The Energy-Suction Device: "when making an Unarmed Energy or Magic Attacking Maneuver, you
 * may instead spend the Ki Points stored in the Energy-Suction Device." All or nothing, and
 * off the character's Capacity, by the table's ruling.
 *
 * @returns {Promise<boolean|null>} true if paid from the Item, false if not, null if closed
 */
export async function payFromStore(actor, maneuver, declared, price) {
  if (!maneuver?.attacking || !declared?.foundation) return false;
  // Chosen on the Ki Point Cost's chip (the user's, 2026-11-28): SK, from it; another, not; no chip, asked as it was.
  if (declared.costPool && (declared.costPool !== "sk")) return false;
  // Piloting: the Vehicle's Ki pays its Pilot's attacks (spendManeuverCost) - no Energy-Suction Device of theirs.
  if (pilotedBy(actor)) return false;
  const { canPayAttack, drainStore } = await import("./gear.mjs");
  const store = drainStore(actor.items);
  // "An Unarmed Energy or Magic Attacking Maneuver": none made with a Weapon.
  // (A borrowed Category - Elemental (Earth)'s - is no Weapon in hand: it has no `itemId`.)
  if (declared.weapon?.itemId && !declared.weapon.unarmed) {
    if (declared.costPool !== "sk") return false;
    ui.notifications.warn(`${actor.name}: ${store?.name ?? "the Stored Ki"} pays for Unarmed attacks only.`);
    return null;
  }
  if (!canPayAttack(store, declared.foundation, price)) return false;

  const chosen = (declared.costPool === "sk") ? "store" : await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: maneuver.name },
    content: `<p>Pay ${price} KP from the ${Handlebars.escapeExpression(store.name)} `
      + `(${store.system.charges} stored)?</p>`,
    buttons: [
      { action: "store", label: store.name },
      { action: "self", label: "My Ki" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (chosen === "self") return false;
  if (chosen !== "store") return null;

  await store.update({ "system.charges": (Number(store.system.charges) || 0) - price });
  return true;
}

export async function drainFrom(actor, grappled, maneuver, actionsSpent, into = null) {
  const { reduceKiPoints, reduceLifePoints } = await import("./chat.mjs");

  const actions = Math.max(1, actionsSpent || actionCostOf(maneuver, actionsSpent).amount);
  const each = Math.ceil(Math.max(0, actor.system.might ?? 0) / 2);
  const total = each * actions;

  if (total <= 0) {
    ui.notifications.warn(
      `${actor.name} has no Might to drain with, so there is nothing to take.`);
    return false;
  }

  const reason = `${maneuver.name} - half of ${actor.name}'s Might, ${actions} time`
    + `${actions === 1 ? "" : "s"}`;

  await reduceLifePoints(grappled, total, { reason });
  const lost = await reduceKiPoints(grappled, total, { reason });

  // Into an Item instead, where it goes there: the Energy-Suction Device - "You do not
  // regain any Ki Points ... but they are instead stored inside the Energy-Suction Device."
  if (into) {
    await into.update({ "system.charges": (Number(into.system.charges) || 0) + lost });
    await postManeuver(actor, maneuver, {
      note: `${grappled.name} loses ${total} Life and ${lost} Ki, stored in the ${into.name}.`
    });
    return true;
  }

  // "Regain Ki Points equal to the total amount of Ki Points lost by the target", and
  // regaining is bounded by your own maximum like every other regain here.
  const { value, max } = actor.system.ki;
  const regained = Math.min(max, value + lost) - value;
  if (regained > 0) {
    const { requestActorUpdate } = await import("./chat.mjs");
    await requestActorUpdate(actor, { "system.ki.value": value + regained });
  }

  await postManeuver(actor, maneuver, {
    note: `${grappled.name} loses ${total} Life and ${lost} Ki. `
      + (regained > 0
        ? `${actor.name} takes ${regained} of it back.`
        : `${actor.name} had no room for any of it.`)
  });

  return true;
}

/**
 * Mark an Opponent as Seen, with the clock on whoever read them.
 *
 * "That Opponent becomes 'Seen' until the end of your next turn." Two characters and one
 * rule, the same way Analysis splits it: the Condition is theirs and the turn is yours, and
 * the entry timing it is also the record of who read whom.
 */
async function markSeen(actor, target) {
  const { setCondition } = await import("./conditions.mjs");
  const { lasting, EDGES, KINDS } = await import("./durations.mjs");

  await setCondition(target, "seen", 1);
  return lasting(actor, {
    kind: KINDS.CONDITION,
    key: "seen",
    edge: EDGES.END,
    next: true,
    on: target.uuid,
    source: "Intuit"
  });
}

/**
 * How far this Movement goes, and whether it is a Rapid one.
 *
 * One dialog, because it is one decision. The Squares are on it: "up to your Boosted
 * Speed" is not a number, and the two numbers it stands for are ones the character has
 * been carrying all along.
 *
 * @returns {Promise<?{speed: string, rapid: boolean}>} null if it was backed out of
 */
export async function askMovement(actor, { rapid: rapidAllowed = true, pilot = null } = {}) {

  const options = Object.entries(MOVEMENT_SPEEDS).map(([key, speed], index) => {
    const cost = movementKiCost(actor, { speed: key });
    return `<label class="dbu-profile-option">
      <input type="radio" name="speed" value="${key}" ${index ? "" : "checked"}/>
      <span class="dbu-profile-name">${Handlebars.escapeExpression(speed.label)}</span>
      <span class="dbu-profile-category">up to ${movementSquares(actor, key)} Squares</span>
      <span class="dbu-profile-cost">${cost} KP</span>
    </label>`;
  }).join("")
    // Speedster (4): the Boosted Speed at no more than the Normal Speed's price, once a Round.
    + (((actor.system.effects?.slots?.["speedster.freeBoost"] === true)
      && (actor.getFlag?.("dbu-ttrpg", "speedsterBoostRound") !== `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`))
      ? `<label class="dbu-profile-option" data-tooltip="Speedster: once a Round">
      <input type="radio" name="speed" value="speedster"/>
      <span class="dbu-profile-name">Boosted Speed (Speedster)</span>
      <span class="dbu-profile-category">up to ${movementSquares(actor, "boosted")} Squares</span>
      <span class="dbu-profile-cost">${movementKiCost(actor, { speed: "boosted", free: true })} KP</span>
    </label>` : "");

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: pilot ? `Movement: ${actor.name}` : "Movement" },
    content: `<div class="dbu-profile-picker">${options}</div>
      ${rapidAllowed ? `<label class="dbu-wager">
        <span>Rapid Movement</span>
        <input type="checkbox" name="rapid"/>
        <em>+${RAPID_MOVEMENT_PER_TIER * kiCostTier(actor)} KP &middot; increase your Strike Rolls by
          1(T) until the end of your turn</em>
      </label>` : ""}
      <p class="dbu-respond-hint">${pilot
        ? `${Handlebars.escapeExpression(pilot.name)} Pilots it: move its token on the map - everyone in it moves with it - its Ki Points paying.`
        : "Move on the map yourself."} Leaving an Opponent's Melee
        Range hands them the Exploit Maneuver.</p>`,
    buttons: [
      {
        action: "confirm",
        label: "Move",
        callback: (event, button, dialog) => {
          const picked = dialog.element.querySelector('input[name="speed"]:checked')?.value ?? "normal";
          return { speed: (picked === "speedster") ? "boosted" : picked, free: picked === "speedster",
            rapid: Boolean(dialog.element.querySelector('input[name="rapid"]')?.checked) };
        }
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  return (chosen && (typeof chosen === "object")) ? chosen : null;
}

/**
 * Take Rapid Movement: one stack of the Resource the Maneuver's passive reads, on a clock
 * that runs out at the end of this turn.
 *
 * Written through the same two calls a script would make, so there is one way a Resource
 * is granted and one way it is put on a clock.
 */
export async function takeRapidMovement(actor) {
  const { expiresAt } = await import("./effects/moments-runtime.mjs");
  const held = { ...(actor.system.resources ?? {}) };
  const { replaceObject } = await import("./conditions.mjs");

  held.rapid = { stacks: 1, max: 1 };
  await actor.update({ "system.resources": replaceObject(held) });

  // "Until the end of your turn", which is what this system calls "turn".
  await expiresAt(actor, "rapid", "turn");

  // What answers Rapid Movement being taken - Footwork (2)'s Defense Value: Automatic, or asked in a window.
  await (await import("./chat.mjs")).answerFor(actor, "rapid-movement");
}

/**
 * Whom a Maneuver that targets one Character must be aimed at, by its entry's "Target an Opponent" or "Target an Ally" - told
 * apart by the Allies lists (allies.mjs). The Attacking Maneuvers left out: an attack may still be aimed at an Ally.
 */
const TARGET_SIDE = Object.freeze({
  "analysis": "opponent", "feint": "opponent", "god-bind": "opponent", "insult": "opponent", "internal-attack": "opponent",
  "intuit": "opponent", "search": "opponent", "sense": "opponent", "snatch": "opponent", "terrify": "opponent", "thrust": "opponent",
  "alternate-sight-fourth-effect": "opponent", "experienced-fighter-second-effect": "opponent",
  "light-consumption-first-effect": "opponent", "noble-dragon-maneuver": "opponent",
  "treatment": "ally", "empower": "ally",
  // Unique Abilities.
  "bluff-attack": "opponent", "devilmite-beam": "opponent", "internal-assault": "opponent", "mind-control": "opponent",
  "petrification": "opponent", "punisher-guard": "opponent", "sealing": "opponent", "warped-evolution": "ally"
});

/** Take the Actions, once the Maneuver has actually committed. */
/**
 * Why a Maneuver that spends Adversary Actions (header adversaryActionCost) cannot be used now - warned, true - or false:
 * only an Elite or a Villain has them, and, in a Combat, the Adversary Actions themselves (actionsLeft), not Standard
 * Actions turned into Counter Actions (actionsWithin).
 */
export function adversaryCostRefused(actor, maneuver) {
  const cost = Number(maneuver?.adversaryActionCost) || 0;
  if (cost <= 0) return false;
  if (!actor.system?.adversaryNarrative) {
    ui.notifications.warn(`${maneuver.name}: ${actor.name} has no Adversary Actions - an Elite's or a Villain's.`);
    return true;
  }
  if (game.combat?.started && (actionsLeft(actor, "counter") < cost)) {
    ui.notifications.warn(`${maneuver.name}: ${actor.name} has no Adversary Action left this Round.`);
    return true;
  }
  return false;
}

/** Whether a Magical Unique Ability, by its definition - whose tag says it is a Unique Ability. */
function magicalUnique(maneuver) {
  return (maneuver?.tags ?? []).includes("uniqueAbility") && (maneuver.uniqueType === "magical");
}

/** Demon Realm Elite (3) may pay this one: a Magical Unique Ability of 1 Action or Counter Action, a stack held, not this Combat Round yet. */
function demonicPowerMayPay(actor, maneuver, amount) {
  return Boolean(game.combat?.started) && magicalUnique(maneuver) && (amount === 1)
    && (actor.system.effects?.slots?.["demonicPower.asActions"] === true) && ((Number(actor.system.resources?.demonicpower?.stacks) || 0) > 0)
    && (actor.getFlag?.("dbu-ttrpg", "demonicActionRound") !== `${game.combat.id}:${game.combat.round ?? 0}`);
}

/**
 * Demon Realm Elite (3): "You may spend stacks of Demonic Power as if they were Actions/Counter Actions for the Action Cost of your Magical
 * Unique Abilities that have an Action Cost of 1 Action/Counter Action" - once a Round, asked; with none left to spend, the stack.
 */
export async function demonicPowerPays(actor, maneuver, amount, kind) {
  if (!demonicPowerMayPay(actor, maneuver, amount)) return false;
  const { askPlayerChoice, setResource } = await import("./chat.mjs");
  const word = (kind === "counter") ? "Counter Action" : "Action";
  if ((actionsWithin(actor, kind) >= amount) && ((await askPlayerChoice(actor, `${actor.name}: Demon Realm Elite`,
    [{ value: "power", label: `A stack of Demonic Power for its ${word}` },
      { value: "action", label: (kind === "counter") ? "A Counter Action" : "An Action" }])) !== "power")) return false;
  await actor.setFlag("dbu-ttrpg", "demonicActionRound", `${game.combat.id}:${game.combat.round ?? 0}`);
  await setResource(actor, "demonicpower", (Number(actor.system.resources?.demonicpower?.stacks) || 0) - 1);
  ui.notifications.info(`${actor.name}: ${maneuver.name} for a stack of Demonic Power, not its ${word}.`);
  return true;
}

async function payActions(actor, maneuver, spent = null) {
  // A Maneuver that also spends Adversary Actions (header adversaryActionCost) - a Surge paid in them,
  // "Spend an Adversary Action": checked before anything was paid (adversaryCostRefused), spent here beside its Action Cost.
  const adversaryCost = Number(maneuver.adversaryActionCost) || 0;
  if (adversaryCost > 0) await spendActions(actor, adversaryCost, "counter");
  const { kind, amount } = actionCostOf(maneuver, spent);
  // Any Counter Maneuver an effect makes free (chat.mjs payCounter).
  if ((kind === "counter") && amount) {
    await (await import("./chat.mjs")).payCounter(actor, maneuver, Math.max(0, amount - (Number(maneuver.actionDiscount) || 0)));
    return;
  }
  // "For Villainous Maneuvers, you may use your Adversary Actions as if they were Actions for their Action Cost."
  if ((kind === "standard") && await adversaryActionsFor(actor, maneuver, amount, actionsWithin(actor, "standard"))) {
    await spendActions(actor, amount, "counter");
    return;
  }
  if ((kind === "standard") && await demonicPowerPays(actor, maneuver, amount, "standard")) return;
  // True Divinity (2): "You may spend your Counter Actions as if they were Actions for Combat Recovery" - how many, asked.
  const owed = Math.max(0, amount - (Number(maneuver.actionDiscount) || 0));
  if ((kind === "standard") && (maneuver.id === "combat-recovery") && owed && game.combat?.started
    && (actor.system.effects?.slots?.["combatRecovery.counterActions"] === true) && (actionsWithin(actor, "counter") > 0)) {
    const { askPlayerAmount } = await import("./chat.mjs");
    const counters = Math.min(owed, actionsWithin(actor, "counter"),
      Number(await askPlayerAmount(actor, `${actor.name}: Combat Recovery`, Math.min(owed, actionsWithin(actor, "counter")),
        "Counter Actions spent as Actions (True Divinity)")) || 0);
    if (counters) await spendActions(actor, counters, "counter");
    await spendActions(actor, owed - counters, kind);
    return;
  }
  // Quick Sleep's: "reduce the Action Cost by 1" - the Actions chosen still what the Maneuver does with (the user's).
  await spendActions(actor, owed, kind);
}

/**
 * A Maneuver Item, read as the plain shape the rest of the system expects.
 *
 * The engine, the chat cards and the cost rules all predate Maneuvers being documents
 * and speak in terms of a definition object. Converting here keeps that from having to
 * change everywhere at once.
 */
/**
 * A Maneuver Item's definition, made once while the Item is unchanged (the user's: the sheet and every chat card made them again and
 * again). Kept by the Item's system data - which Foundry makes anew whenever the Item is updated - and checked against its name and
 * when it was last changed; handed out as a copy, so nothing that changes one changes another.
 */
const definitions = new WeakMap();
export function definitionOf(item) {
  const system = item?.system;
  if (!system || (typeof system !== "object")) return makeDefinition(item);
  const stamp = `${item.id}|${item.name}|${item._stats?.modifiedTime ?? ""}`;
  const known = definitions.get(system);
  if (known && (known.stamp === stamp)) return byItsRound(item, { ...known.definition });
  const definition = makeDefinition(item);
  definitions.set(system, { stamp, definition });
  return byItsRound(item, { ...definition });
}

/** "Loses the [1/Encounter] Keyword and gains the [1/Round] Keyword" (`<maneuver>.everyRound`): its limit counted by the Round while it holds. */
function byItsRound(item, definition) {
  // "Loses the [1/Encounter] Keyword and gains the [M/Encounter] Keyword" (`<maneuver>.encounterUses`): so many, never fewer than its own.
  const more = (definition.usageLimit?.per === "encounter") ? Number(item?.parent?.system?.effects?.slots?.[`${definition.id}.encounterUses`]?.set) || 0 : 0;
  if (more > (Number(definition.usageLimit?.amount) || 1)) definition = { ...definition, usageLimit: { ...definition.usageLimit, amount: more } };
  if ((definition.usageLimit?.per !== "encounter")
    || (item?.parent?.system?.effects?.slots?.[`${definition.id}.everyRound`] !== true)) return definition;
  return { ...definition, usageLimit: { ...definition.usageLimit, per: "round" } };
}

function makeDefinition(item) {
  // An Item made before its file said what it is of and what its attack gains (Massive Blow, till 2026-12-25): as the file has it now.
  const file = getManeuver(item.system.maneuverId || "");
  const old = (file?.gainsDestructiveArea && !item.system.gainsDestructiveArea) ? file : null;
  return {
    // A Counter Maneuver whose own script finds the Maneuver it answers: played from the sheet, not from the card of an attack aimed at you.
    answersAny: /\btimeReversion\s*\(/.test(String(item.system.script ?? "")),
    id: item.system.maneuverId || item.id,
    itemId: item.id,
    name: item.name,
    type: item.system.type,
    actionCost: item.system.actionCost,
    actionCostMax: item.system.actionCostMax,
    actionCostOpen: item.system.actionCostOpen,
    kiCost: item.system.kiCost,
    kiCostPerBaseTier: item.system.kiCostPerBaseTier,
    attacking: item.system.attacking,
    absolute: item.system.absolute,
    requiresTarget: item.system.requiresTarget,
    defend: item.system.defend,
    intervene: item.system.intervene,
    united: item.system.united,
    duel: item.system.duel,
    duelEscape: item.system.duelEscape,
    exploit: item.system.exploit,
    empower: item.system.empower,
    dance: Boolean(item.system.dance),
    // Its own (Free Flowing Stance), or a Unique Ability's (Cage of Light).
    spendsAllActions: Boolean(item.system.spendsAllActions) || (item.system.unique?.spendsAllActions === true),
    noAttackThisRound: Boolean(item.system.noAttackThisRound),
    grapple: item.system.grapple,
    launch: item.system.launch,
    choke: Boolean(item.system.choke),
    suplex: Boolean(item.system.suplex),
    terrainLift: item.system.terrainLift,
    godManeuver: item.system.godManeuver,
    divineMovement: item.system.divineMovement,
    divineRoar: item.system.divineRoar,
    energySync: Boolean(item.system.energySync),
    godBind: item.system.godBind,
    encounterLimit: Number(item.system.encounterLimit) || 0,
    toss: item.system.toss,
    movement: item.system.movement,
    pin: item.system.pin,
    powerUp: item.system.powerUp,
    signatureTechnique: item.system.signatureTechnique,
    thrust: item.system.thrust,
    blockade: item.system.blockade,
    suddenStop: item.system.suddenStop,
    // Read from its file: the Item never kept it, so no character was asked where the Soar takes them (found in the simulator, 2026-12-22).
    soars: getManeuver(item.system.maneuverId)?.soars === true,
    reflect: item.system.reflect,
    absorb: item.system.absorb,
    dirtyTrick: item.system.dirtyTrick,
    feint: item.system.feint,
    holdingBack: item.system.holdingBack,
    insult: item.system.insult,
    internalAttack: item.system.internalAttack,
    togglesState: item.system.togglesState,
    fromTrait: item.system.fromTrait,
    fromEffect: item.system.fromEffect,
    surgeKind: item.system.surgeKind,
    surgeDicePerBaseTier: item.system.surgeDicePerBaseTier,
    adversaryActionCost: item.system.adversaryActionCost,
    magicTrick: item.system.magicTrick,
    exploitOnLoss: item.system.exploitOnLoss,
    gainsDestructiveArea: Boolean(item.system.gainsDestructiveArea || old),
    clashSaves: [...(item.system.clashSaves ?? [])],
    clashDefenderSaves: [...(item.system.clashDefenderSaves ?? [])],
    moveSkill: item.system.moveSkill,
    movePerRank: item.system.movePerRank,
    says: item.system.says,
    baseManeuver: item.system.baseManeuver ?? [],
    baseForbids: item.system.baseForbids ?? [],
    damageCategoryShift: item.system.damageCategoryShift ?? 0,
    strikePerTier: item.system.strikePerTier ?? 0,
    woundPerTier: item.system.woundPerTier ?? 0,
    asks: item.system.asks ?? "",
    targetsApparel: item.system.targetsApparel,
    delays: item.system.delays,
    special: item.system.special,
    analysis: item.system.analysis,
    intuit: item.system.intuit,
    powerDrain: item.system.powerDrain,
    sense: item.system.sense,
    terrify: item.system.terrify,
    transfiguration: item.system.transfiguration,
    treatment: item.system.treatment,
    repair: item.system.repair,
    // Magical Materialization's Effect: what to make, asked before it is paid for.
    materialize: item.system.unique?.materialize === true,
    // Precognition's Effect: which Opponent moves up, asked before it is used.
    precognition: item.system.unique?.precognition === true,
    // Applied until it is not paid for - the Atmospheric Bubble.
    sustained: item.system.unique?.sustained === true,
    // Pins somebody and holds them - Binding.
    binds: item.system.unique?.binds === true,
    downBurst: item.system.unique?.downBurst === true,
    gathers: item.system.unique?.gathers === true,
    shiftsEnvironment: item.system.unique?.shiftsEnvironment === true,
    // Barrier Bubble's: a Protective Bubble round its maker (bubble.mjs).
    bubble: item.system.unique?.bubble === true,
    kiPerAction: (item.system.unique?.kiPerAction === true) || (item.system.kiPerAction === true),
    explodes: item.system.unique?.explodes === true,
    // A Unique Ability's type, Technical or Magical - what God of Magic's "Magical Unique Abilities" reads.
    uniqueType: (item.system.unique?.uaType === "both")
      ? (["technical", "magical"].includes(item.system.unique?.chosenType) ? item.system.unique.chosenType : "")
      : String(item.system.unique?.uaType ?? ""),
    waves: item.system.unique?.waves === true,
    fakesDeath: item.system.unique?.fakesDeath === true,
    fakeMoon: item.system.unique?.fakeMoon === true,
    finishSign: item.system.unique?.finishSign === true,
    meteor: item.system.unique?.meteor === true,
    heals: item.system.unique?.heals === true,
    fusionDance: item.system.unique?.fusionDance === true,
    selfShock: item.system.unique?.selfShock === true,
    illusion: item.system.unique?.illusion === true,
    smashes: item.system.unique?.smashes === true,
    debilitates: item.system.unique?.debilitates === true,
    lullaby: item.system.unique?.lullaby === true,
    energyDrain: item.system.unique?.energyDrain === true,
    enhances: item.system.unique?.enhances === true,
    mindControl: item.system.unique?.mindControl === true,
    mindReading: item.system.unique?.mindReading === true,
    multiForm: item.system.unique?.multiForm === true,
    paraPara: item.system.unique?.paraPara === true,
    petrifies: item.system.unique?.petrifies === true,
    portals: Number(item.system.unique?.portals) || 0,
    positionChange: item.system.unique?.positionChange === true,
    punisherGuard: item.system.unique?.punisherGuard === true,
    seals: item.system.unique?.seals === true,
    secondSight: item.system.unique?.secondSight === true,
    shapeshift: item.system.unique?.shapeshift === true,
    solarFlare: item.system.unique?.solarFlare === true,
    spiritSword: item.system.unique?.spiritSword === true,
    kamikaze: item.system.unique?.kamikaze === true,
    telekinesis: item.system.unique?.telekinesis === true,
    telepathy: item.system.unique?.telepathy === true,
    timeFreeze: item.system.unique?.timeFreeze === true,
    tornado: item.system.unique?.tornado === true,
    trapAttack: item.system.unique?.trapAttack === true,
    warpedEvolution: item.system.unique?.warpedEvolution === true,
    summonsWeather: item.system.unique?.summonsWeather === true,
    worldForging: item.system.unique?.worldForging === true,
    kiCostPerBaseTierChange: Number(item.system.unique?.kiCostPerBaseTierChange) || 0,
    requiresState: item.system.unique?.requiresState ?? "",
    // "All of your remaining Actions (Min. 2)" - Cage of Light.
    bluffs: item.system.unique?.bluffs === true,
    devilmite: item.system.unique?.devilmite === true,
    manipulates: item.system.unique?.manipulates === true,
    kiCostPerTierChange: Number(item.system.unique?.kiCostPerTierChange) || 0,
    outsideDiminishing: item.system.outsideDiminishing,
    tailAttack: item.system.tailAttack,
    kiCostCoversProfile: item.system.kiCostCoversProfile,
    tailVariant: item.system.tailVariant ?? "",
    // Derived from the variant rather than stored beside it: which Profiles this Maneuver
    // offers, what the second of them adds to the price, and the Foundation the entry pins
    // for one of them. Derived here so every reader gets them - the row on the sheet that
    // prices it, the picker, and the payment - rather than only the path that asks.
    ...(item.system.tailAttack ? tailProfiles(item.system.tailVariant ?? "") : {}),
    // God Strike: the Profile selected, applied on top of the one the Basic Attack is made with.
    godStrike: item.system.godStrike,
    godStrikeProfile: item.system.godStrikeProfile ?? "",
    // God Finisher, the door - not its Technique, whose mark is under `signature`.
    ...(item.system.godFinisher ? { godFinisher: true } : {}),
    // Quick Learner's: a Copied Technique, and one that came from it at all (Copied, or kept for its TP).
    ...(item.getFlag?.("dbu-ttrpg", "copied") ? { copied: true } : {}),
    // And Copied for a Trait's effects - Quick Thinking (2)'s kept ones too - with whose it was.
    ...(countsAsCopied(item) ? { copiedEffects: true,
      copiedFrom: (item.getFlag("dbu-ttrpg", "copied") ?? item.getFlag("dbu-ttrpg", "keptCopy"))?.fromUuid ?? "",
      copiedFromName: (item.getFlag("dbu-ttrpg", "copied") ?? item.getFlag("dbu-ttrpg", "keptCopy"))?.from ?? "" } : {}),
    ...(item.getFlag?.("dbu-ttrpg", "fromQuickLearner") ? { fromQuickLearner: true } : {}),
    transforms: item.system.transforms,
    reverts: Boolean(item.system.reverts),
    stressPerAction: Number(item.system.stressPerAction) || 0,
    noStressTest: item.system.noStressTest,
    ...(item.system.godStrikeProfile ? { appliedProfiles: [item.system.godStrikeProfile] } : {}),
    kiCostPerTier: old?.kiCostPerTier ?? item.system.kiCostPerTier,
    kiCostGrowsPerBaseTier: Number(item.system.kiCostGrowsPerBaseTier) || 0,
    /**
     * Whether this Maneuver *is* a Signature Technique, which is a different question
     * from whether it throws one.
     *
     * Read off the tag, because the tag is what the rules match on - "any Maneuver tagged
     * signature". Carried here because `profileKiCost` has always asked a definition for
     * it and no definition has ever had it: Blitz's "reduce the KP Cost by 2(T) if this
     * Attacking Maneuver is a Signature Technique" has never once been applied.
     */
    signature: (item.system.tags ?? []).includes("signature"),
    advantages: item.system.advantages ?? [],
    exploitable: item.system.exploitable,
    surge: item.system.surge,
    charge: item.system.charge,
    cancelCharge: item.system.cancelCharge,
    noEffort: item.system.noEffort,
    throws: item.system.throws,
    efforts: item.system.efforts ?? [],
    profile: old?.profile ?? item.system.profile,
    tags: item.system.tags ?? [],
    source: item.system.source,
    description: item.system.description,
    // The published entry, which is what the sheet shows on hover. Carried here because
    // it had been reaching the Item and stopping: written in the file, stored on the
    // document, and read by nothing that a player ever looked at.
    text: item.system.text,
    usageLimit: item.system.limit,
    clash: item.system.clashSkill
      ? {
          skill: item.system.clashSkill,
          // "Bluff vs Intuition/Perception". Empty on every Clash that names one Skill,
          // and read there as "the same one on both sides"; more than one is a choice the
          // defender makes.
          defenderSkills: [...(item.system.clashDefenderSkills ?? [])]
        }
      : null,
    // A Technique built on its sheet: what its build makes of it.
    ...(isBuilt(item) ? techniqueDefinition(item)
      // Favored Technique (2)'s Advantage's own choice on one that is not.
      : (Object.keys(favoredChoiceOf(item)).length ? { featureChoices: favoredChoiceOf(item) } : {}))
  };
}

/**
 * What a built Technique is, over and above an ordinary Maneuver Item: its Profile and the
 * Foundation that Profile is used with, what it adds to the Profile's price, and whether it is
 * an Ultimate - which also makes it once per Combat Encounter, "this refers to each Signature
 * Technique individually".
 */
export function techniqueDefinition(item) {
  const sig = signatureOf(item);
  const ultimate = isUltimate(sig.level);
  return {
    attacking: true,
    profile: sig.profile,
    profileFoundation: sig.foundation ? { [sig.profile]: sig.foundation } : {},
    kiCost: 0,
    kiCostPerBaseTier: 0,
    kiCostPerTier: techniqueKiPerTier(sig, item.actor?.system?.effects?.slots),
    // The same, part by part - the Ki Point Cost's hover (maneuvers.mjs maneuverKiCost `trace`).
    kiCostSplit: techniqueKiSplit(sig, item.actor?.system?.effects?.slots),
    // And as numbers - made again where Efficiency is added or taken off for one use (maneuvers.mjs withUseEfficiency).
    kiCostParts: techniqueKiParts(sig, item.actor?.system?.effects?.slots),
    level: sig.level,
    ultimate,
    superProfile: sig.superProfile,
    secondProfile: (sig.superProfile === "multi-profile") ? sig.secondProfile : "",
    // Favored Technique (2)'s Advantage's own choice, where the Technique has not made one of its own.
    featureChoices: { ...favoredChoiceOf(item), ...choicesOf(sig) },
    fromTransformation: sig.fromTransformation,
    godFinisher: sig.godFinisher,
    // Nameless Horde (4): the Basic Attack's for its maker's effects (full-power.mjs throughBasicAttack).
    ...(sig.fullPower ? { fullPower: true } : {}),
    ...(ultimate ? { usageLimit: { amount: 1, per: "encounter" } } : {})
  };
}

/**
 * Neko Mimicry (5): whose a Copied Technique was, on the scene - its uuid, or its name for a copy made before it was kept -
 * and whether an Ally or an Opponent: by the Allies lists (allies.mjs). Null if they are not here, or yourself.
 */
function mimicryOwner(actor, technique) {
  const tokens = globalThis.canvas?.tokens?.placeables ?? [];
  const token = tokens.find(each => each.actor && technique.copiedFrom && (each.actor.uuid === technique.copiedFrom))
    ?? tokens.find(each => each.actor && !technique.copiedFrom && technique.copiedFromName
      && (each.actor.name === technique.copiedFromName));
  const owner = token?.actor;
  if (!owner || (owner.uuid === actor.uuid)) return null;
  return { kind: areAllies(owner, actor) ? "ally" : "opponent", uuid: owner.uuid, name: owner.name };
}

/** Neko Mimicry (6)'s offer: the Profiles of your own Signature Techniques it may add - or null where it is not offered now. */
export async function mimicryOffer(actor, maneuver, declared) {
  if (!declared || !maneuver.copiedEffects || (actor.system.effects?.slots?.["mimicry.multiProfile"] !== true)) return null;
  if (actor.getFlag?.("dbu-ttrpg", "mimicryMultiEncounter") === (game.combat?.id ?? "none")) return null;
  const { profilesOf } = await import("./technique.mjs");
  const own = new Set(Array.from(actor.items ?? []).filter(item => (item.type === "maneuver") && item.system?.signature
    && !item.getFlag?.("dbu-ttrpg", "copied")).flatMap(item => profilesOf(item.system.signature)));
  const offered = [...own].filter(id => PROFILES[id] && (id !== declared.profile));
  return offered.length ? offered : null;
}

/**
 * Neko Mimicry (6): Multi-Profile on a Copied Technique, once an Encounter - a Profile one of your Signature Techniques uses. `answer`:
 * the second Profile the attack window picked ("" none) - else asked here.
 *
 * @returns {Promise<?{maneuver: object, declared: object}>} null when the question was put away
 */
export async function mimicryMultiProfile(actor, maneuver, declared, answer = undefined) {
  const unchanged = { maneuver, declared };
  const offered = await mimicryOffer(actor, maneuver, declared);
  if (!offered) return unchanged;
  const escape = Handlebars.escapeExpression;
  const had = maneuver.superProfile ?? "";
  const picked = (answer !== undefined) ? answer : await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - Neko Mimicry` },
    content: `<p class="dbu-respond-hint" data-tooltip="${escape(getTrait("neko-mimicry")?.text ?? "")}">Multi-Profile, once an
        Encounter - a Profile one of your Signature Techniques uses.${had ? ` It replaces ${escape(SUPER_PROFILES[had]?.label ?? had)}.` : ""}</p>
      <label class="dbu-wager"><span>Second Profile</span>
        <select name="second"><option value="">None</option>${offered.map(id =>
          `<option value="${escape(id)}">${escape(PROFILES[id].label)}</option>`).join("")}</select></label>`,
    buttons: [
      { action: "confirm", label: "Confirm", default: true,
        callback: (event, button, dialog) => dialog.element.querySelector('select[name="second"]')?.value ?? "" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (picked === null || picked === "cancel") return null;
  if (!picked || !PROFILES[picked] || !offered.includes(picked)) return unchanged;
  const was = had ? superProfileKiPerTier(had, maneuver.secondProfile ?? "") : 0;
  const next = { ...maneuver, superProfile: "multi-profile", secondProfile: picked };
  const out = { ...declared,
    superProfileKi: (Number(declared.superProfileKi) || 0) + ((superProfileKiPerTier("multi-profile", picked) - was) * kiCostTier(actor)),
    advantages: withGranted(declared.advantages ?? [], PROFILES[picked].grantsAdvantage) };
  await actor.setFlag("dbu-ttrpg", "mimicryMultiEncounter", game.combat?.id ?? "none");
  return { maneuver: next, declared: await wagerAgain(actor, next, declared, out, picked, { quiet: answer !== undefined }) };
}

/** Unique Technique (2)'s offer: the Unique Profile it adds - or "" where it is not offered now. */
export async function uniqueTechniqueOffer(actor, maneuver, declared) {
  if (!declared || !maneuver.signature || maneuver.signatureTechnique) return "";
  if (actor.system.effects?.slots?.["unique.multiProfile"] !== true) return "";
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "uniqueTechniqueRound") === round) return "";
  if (!favoredOf(actor, maneuver.itemId)) return "";
  const talent = Array.from(actor.items ?? []).find(item => (item.type === "talent")
    && (item.flags?.["dbu-ttrpg"]?.sourceId === "unique-technique"));
  const unique = (talent?.system?.chosen ?? []).find(entry => entry.key === "unique-technique")?.value ?? "";
  if (!PROFILES[unique] || (unique === declared.profile)
    || ((maneuver.superProfile === "multi-profile") && (maneuver.secondProfile === unique))) return "";
  return unique;
}

/**
 * Unique Technique (2): "When using your Favored Technique, you may apply the Multi-Profile Super Profile onto your Favored
 * Technique. If you do, you must select your Unique Profile for its effects." Once a Round - as Neko Mimicry's: a Super Profile it has
 * already is replaced; Multi-Profile's KP is paid; what its Profile hands out comes with it. `answer`: "apply" or "skip", the attack
 * window's - else asked here.
 *
 * @returns {Promise<?{maneuver: object, declared: object}>} null when the question was put away
 */
export async function uniqueTechniqueMulti(actor, maneuver, declared, answer = undefined) {
  const unchanged = { maneuver, declared };
  const unique = await uniqueTechniqueOffer(actor, maneuver, declared);
  if (!unique) return unchanged;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const escape = Handlebars.escapeExpression;
  const had = maneuver.superProfile ?? "";
  const picked = (answer !== undefined) ? answer : await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - Unique Technique` },
    content: `<p class="dbu-respond-hint" data-tooltip="${escape(getTrait("unique-technique")?.text ?? "")}">Multi-Profile with
        ${escape(PROFILES[unique].label)}, once a Round.${had ? ` It replaces ${escape(SUPER_PROFILES[had]?.label ?? had)}.` : ""}</p>`,
    buttons: [
      { action: "apply", label: "Apply", default: true },
      { action: "skip", label: "No" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!picked || (picked === "cancel")) return null;
  if (picked !== "apply") return unchanged;
  const was = had ? superProfileKiPerTier(had, maneuver.secondProfile ?? "") : 0;
  const next = { ...maneuver, superProfile: "multi-profile", secondProfile: unique };
  const out = { ...declared,
    superProfileKi: (Number(declared.superProfileKi) || 0) + ((superProfileKiPerTier("multi-profile", unique) - was) * kiCostTier(actor)),
    advantages: withGranted(declared.advantages ?? [], PROFILES[unique].grantsAdvantage) };
  await actor.setFlag("dbu-ttrpg", "uniqueTechniqueRound", round);
  return { maneuver: next, declared: await wagerAgain(actor, next, declared, out, unique, { quiet: answer !== undefined }) };
}

/** Genetic Focus: Glass (4)'s offer: whether it is offered now. */
export function glassFocusOffered(actor, maneuver, declared) {
  if (!declared || !maneuver.signature || maneuver.signatureTechnique) return false;
  if (actor.system.effects?.slots?.["focusGlass.multi"] !== true) return false;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "focusGlassRound") === round) return false;
  return Boolean(PROFILES.glass) && ![declared.profile].includes("glass")
    && !((maneuver.superProfile === "multi-profile") && (maneuver.secondProfile === "glass"));
}

/**
 * Genetic Focus: Glass (4): "If you use a Signature Technique, you may apply the Multi-Profile Super Profile to that Attacking Maneuver. If
 * you do, you must select the Glass Profile for the effects of Multi-Profile, and you must trigger the 5th effect of Glass Genes on this
 * Attacking Maneuver (if you have 2+ Adaptation Points)." Once a Round - Unique Technique's way; with 2+ Adaptation Points, the 2 spent and
 * Glass Genes' Energy Charge carried (`glassForced`). `answer`: "apply" or "skip", the attack window's - else asked here.
 *
 * @returns {Promise<?{maneuver: object, declared: object}>} null when the question was put away
 */
export async function glassFocusMulti(actor, maneuver, declared, answer = undefined) {
  const unchanged = { maneuver, declared };
  if (!glassFocusOffered(actor, maneuver, declared)) return unchanged;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const escape = Handlebars.escapeExpression;
  const had = maneuver.superProfile ?? "";
  const held = Number(actor.system.resources?.adaptation?.stacks) || 0;
  const picked = (answer !== undefined) ? answer : await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - Genetic Focus: Glass` },
    content: `<p class="dbu-respond-hint" data-tooltip="${escape(getTrait("genetic-focus-glass")?.text ?? "")}">Multi-Profile with the Glass
        Profile, once a Round.${had ? ` It replaces ${escape(SUPER_PROFILES[had]?.label ?? had)}.` : ""}${(held >= 2)
        ? " Glass Genes' 5th effect with it: 2 Adaptation Points for an Energy Charge." : ""}</p>`,
    buttons: [
      { action: "apply", label: "Apply", default: true },
      { action: "skip", label: "No" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!picked || (picked === "cancel")) return null;
  if (picked !== "apply") return unchanged;
  const was = had ? superProfileKiPerTier(had, maneuver.secondProfile ?? "") : 0;
  const next = { ...maneuver, superProfile: "multi-profile", secondProfile: "glass" };
  const forced = held >= 2;
  if (forced) await (await import("./chat.mjs")).setResource(actor, "adaptation", held - 2);
  const out = { ...declared,
    superProfileKi: (Number(declared.superProfileKi) || 0) + ((superProfileKiPerTier("multi-profile", "glass") - was) * kiCostTier(actor)),
    advantages: withGranted(declared.advantages ?? [], PROFILES.glass.grantsAdvantage),
    ...(forced ? { glassForced: true } : {}) };
  await actor.setFlag("dbu-ttrpg", "focusGlassRound", round);
  return { maneuver: next, declared: await wagerAgain(actor, next, declared, out, "glass", { quiet: answer !== undefined }) };
}

/**
 * The attack window's rows for the Super Profiles an effect puts on a Signature Technique (the user's, 2026-12-03): Karmic Assault (its Super
 * Profile picked in its row), Neko Mimicry, Unique Technique, Genetic Focus: Glass, Time Control (3) and the Super Profile Law-Defying Battle
 * (7) / That Actually Hurt! (4) give - each only where it is offered now. A Multi-Profile's second ordinary Profile is picked in the Options'
 * Multi-Profile section, shown while it is wanted. Answers read into `windowPicks.multi`; each is given to its own function, which
 * applies it as its window would have. `maybeUltimate`: a Super the window may make an Ultimate - Karmic Assault's row shown while Ascended
 * Signature is ticked.
 *
 * @returns {Promise<?{effects: string, options: string, read: function(HTMLElement): object}>}
 */
export async function superProfileRows(actor, maneuver, draft, { maybeUltimate = false } = {}) {
  const esc = Handlebars.escapeExpression;
  const rows = [];
  const seconds = [];
  const karmicOptions = [];
  const readers = {};
  const row = (inner, tipText = "", attrs = "") => rows.push(`<label class="dbu-respond-option"${tipText
    ? ` data-tooltip="${esc(tipText)}"` : ""}${attrs}>${inner}</label>`);
  const name = text => `<span class="dbu-respond-name">${esc(text)}</span>`;
  const source = text => `<span class="dbu-respond-source">${esc(text)}</span>`;
  const box = field => `<input type="checkbox" name="${field}"/>`;
  const checked = (root, field) => Boolean(root.querySelector(`input[name="${field}"]`)?.checked);
  const value = (root, field) => root.querySelector(`[name="${field}"]`)?.value ?? "";
  const profileOptions = ids => ids.map(id => `<option value="${esc(id)}">${esc(PROFILES[id]?.label ?? id)}</option>`).join("");

  // On a Super that may ascend (Ascended Signature, in the Options): its row there while that box is ticked.
  const ownKarmic = await karmicAssaultOffer(actor, maneuver, draft);
  const karmic = ownKarmic ?? (maybeUltimate
    ? await karmicAssaultOffer(actor, { ...maneuver, ultimate: true, ascended: true }, draft) : null);
  if (karmic) {
    row(`${box("awKarmicOn")}${name("Karmic Assault: a Super Profile")}<select name="awKarmic">${Object.entries(SUPER_PROFILES)
      .map(([id, entry]) => `<option value="${esc(id)}">${esc(entry.label)} (${entry.kiCostPerTier ?? 0}(T))</option>`).join("")}</select>${
      source(`${karmic.cost} Karma`)}`, karmic.text, ownKarmic ? "" : ' data-aw-when="ask-ascendedSignature" hidden');
    const open = Object.keys(PROFILES).filter(id => (id !== draft.profile) && profileOpen(actor, id));
    seconds.push(`<label class="dbu-aw-opt" data-aw-when="awKarmicOn&awKarmic=multi-profile"><span>Karmic Assault</span><select
      name="awKarmicSecond">${profileOptions(open)}</select></label>`);
    // Giga Flare's and Super Combination's extra Actions, in the Options while it is picked (the user's, 2026-12-04) - the most the
    // Actions left allow; held to it again once declared.
    const spare = Math.max(0, actionsLeft(actor, "standard") - (Number(maneuver.actionCost) || 1));
    const extras = { "giga-flare": "awKarmicGiga", "super-combination": "awKarmicCombination" };
    karmicOptions.push(`<label class="dbu-aw-opt" data-aw-when="awKarmicOn&awKarmic=giga-flare"><span>Extra Actions</span>
      <input type="number" name="awKarmicGiga" value="0" min="0" max="${Math.min(2, spare)}"/><em>each 2(T) KP and 2 Energy Charges</em></label>`,
    `<label class="dbu-aw-opt" data-aw-when="awKarmicOn&awKarmic=super-combination"><span>Extra Actions</span>
      <input type="number" name="awKarmicCombination" value="0" min="0" max="${spare}"/><em>each a rank of Alotta Lotta Attacks and Peppering
      Blows, and an Energy Charge</em></label>`);
    readers.karmic = root => {
      const id = (root.querySelector('[name="awKarmic"]')?.closest?.("[hidden]") || !checked(root, "awKarmicOn")) ? "" : value(root, "awKarmic");
      return { id, second: (id === "multi-profile") ? value(root, "awKarmicSecond") : "",
        ...(extras[id] ? { extra: Math.max(0, Math.floor(Number(value(root, extras[id])) || 0)) } : {}) };
    };
  }
  const mimicry = await mimicryOffer(actor, maneuver, draft);
  if (mimicry) {
    row(`${box("awMimicry")}${name("Neko Mimicry: Multi-Profile")}${source("Once an Encounter")}`, getTrait("neko-mimicry")?.text ?? "");
    seconds.push(`<label class="dbu-aw-opt" data-aw-when="awMimicry"><span>Neko Mimicry</span><select
      name="awMimicrySecond">${profileOptions(mimicry)}</select></label>`);
    readers.mimicry = root => checked(root, "awMimicry") ? value(root, "awMimicrySecond") : "";
  }
  const unique = await uniqueTechniqueOffer(actor, maneuver, draft);
  if (unique) {
    row(`${box("awUnique")}${name(`Unique Technique: Multi-Profile with ${PROFILES[unique].label}`)}${source("Once a Round")}`,
      getTrait("unique-technique")?.text ?? "");
    readers.unique = root => checked(root, "awUnique") ? "apply" : "skip";
  }
  if (glassFocusOffered(actor, maneuver, draft)) {
    const held = Number(actor.system.resources?.adaptation?.stacks) || 0;
    row(`${box("awGlass")}${name("Genetic Focus: Glass: Multi-Profile with Glass")}${source(held >= 2
      ? "Once a Round · 2 Adaptation Points for an Energy Charge" : "Once a Round")}`, getTrait("genetic-focus-glass")?.text ?? "");
    readers.glass = root => checked(root, "awGlass") ? "apply" : "skip";
  }
  const time = timeProfileOffer(actor, maneuver, draft);
  if (time) {
    row(`${box("awTime")}${name("Time Control: Multi-Profile with Time")}${source(time.more
      ? "Once a Round, twice an Encounter" : "Once an Encounter")}`);
    readers.time = root => checked(root, "awTime");
  }
  // The same with the Barrier Blow Profile.
  if (timeProfileOffer(actor, maneuver, draft, "barrierBlow")) {
    row(`${box("awBarrierBlow")}${name("Multi-Profile with Barrier Blow")}${source("Once an Encounter")}`, PROFILES.barrierBlow.text);
    readers.barrierBlow = root => checked(root, "awBarrierBlow");
  }
  const granted = grantedSuperProfiles(actor, maneuver, draft);
  if (granted.length) {
    row(`${box("awGrantedOn")}${name("A Super Profile on it")}<select name="awGranted">${granted.map((entry, at) =>
      `<option value="${at}">${esc(SUPER_PROFILES[entry.id]?.label ?? entry.id)} (${superProfileKiPerTier(entry.id, "") * kiCostTier(actor)} Ki, ${
        esc(entry.said)})</option>`).join("")}</select>${source("its Prerequisite still needed")}`);
    readers.granted = root => checked(root, "awGrantedOn") ? value(root, "awGranted") : "";
  }
  if (!rows.length) return null;
  return { effects: rows.join(""), options: seconds.join(""), karmicOptions: karmicOptions.join(""),
    read: root => Object.fromEntries(Object.entries(readers).map(([key, read]) => [key, read(root)])) };
}

/**
 * Two-Step Strike: "If you would use this Attacking Maneuver with an Opponent within your Melee Range, before Attack Declaration, you may target
 * that Opponent with the Push Back option of the Thrust Maneuver as an Out-of-Sequence Maneuver." A row of the attack window's Effects (the
 * user's, 2026-12-04); taken, the Thrust is made once declared, before the rest - its 1/Round spent (the user's ruling); whether they are in
 * Melee Range is the table's. Its own window where no attack window asked it.
 */
async function askTwoStep(actor, maneuver, declared, thrust, target) {
  if (!thrust || !target) return false;
  const { declareQuestion } = await import("./maneuvers.mjs");
  const push = await declareQuestion(actor, declared, { key: "twoStepStrike", title: "Two-Step Strike",
    text: `Push ${target.name} Back first`, tip: "The Thrust Maneuver's Push Back, out of sequence - its once a Round." });
  if (!push || Array.isArray(declared?.probe)) return false;
  await recordManeuverUse(actor, thrust);
  await recordManeuverType(actor, "outOfSequence");
  await postThrust(actor, target, { ...thrust, name: `${thrust.name} (Two-Step Strike)` }, { pushOnly: true });
  return true;
}

/**
 * Which of its Vehicle Weapons a Pilot attacks with, where more than one was made for the Profile picked: a pick of the attack window's
 * Options (the user's, 2026-12-04 - no window after declaring), the first to begin with; its own window where none asked it.
 */
async function askVehicleWeapon(actor, vehicle, declared, offered) {
  const { declareQuestion } = await import("./maneuvers.mjs");
  return declareQuestion(actor, declared, { key: "vehicleWeapon", kind: "choice", place: "options", none: offered[0]?.id ?? "",
    title: "Vehicle Weapon", options: offered.map(item => ({ value: item.id, label: item.name })),
    fallback: () => foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${vehicle.name}: Vehicle Weapon` }, content: "",
      buttons: [...offered.map(item => ({ action: item.id, label: item.name })), { action: "cancel", label: "Cancel" }],
      rejectClose: false
    }) });
}

/** Whether a Signature's own fields in the attack window add Ascended Signature for this use - Earthling-Raised's, Quick Thinking's, the efficient box's. */
function ascensionGiven(picks) {
  return Boolean(picks) && [picks.earthling, picks.quickThinking, picks.efficientAdvantage].includes("ascended-signature");
}

/**
 * The [Triggered] effects that apply Ascended Signature to this use (useManeuverOnce's `ascendOffer`) - rows of the attack window's Effects
 * (the user's, 2026-12-04), ticked = taken: Violent Monster (7)'s, once an Encounter, or Legacy of the Scholars (2)'s, for 2 Revenge Points.
 * None where the Technique has the Advantage itself.
 */
function ascensionTriggers(offer) {
  if (!offer || offer.owned) return [];
  if (offer.chosen) {
    return [{ key: "violentAscend", slot: "chosenTechnique.ascend", title: "Violent Monster", text: "Ascended Signature on it - once an Encounter",
      tip: "If you use your Vile Technique, you may apply the Ascended Signature Advantage to that Attacking Maneuver." }];
  }
  return offer.bought ? [{ key: "scholarsAscend", slot: "scholars.ascend", title: "Legacy of the Scholars", text: "Ascended Signature on it - 2 Revenge Points",
    tip: "If you would use a Super Signature, you may spend 2 Revenge Points to apply the Ascended Signature Advantage to that Attacking "
      + "Maneuver." }] : [];
}

/** Which of them is taken - asked as a row (declareQuestion; its own window where no attack window asked it): its key, or "". */
async function askAscensionTriggers(actor, maneuver, declared, offer) {
  if (!ascensionOffered(actor, maneuver, false, true)) return "";
  const { declareQuestion } = await import("./maneuvers.mjs");
  for (const trigger of ascensionTriggers(offer)) {
    if (await declareQuestion(actor, declared, { ...trigger, reprobe: true })) return trigger.key;
  }
  return "";
}

/** Whether something applied Ascended Signature for this use in the attack window: a Signature's own field, or one of those rows ticked. */
function ascensionTaken(picks, answers) {
  return ascensionGiven(picks) || ["violentAscend", "scholarsAscend"].some(key => Boolean(answers?.[key]));
}

/**
 * Ascended Signature: "At Attack Declaration, this Signature Technique can become an Ultimate Signature Technique. If it does, you cannot
 * use this Signature Technique for the remainder of the Combat Encounter." Offered on a Super with an Ultimate left this Encounter, where
 * it has it: `passive`, the Technique's own Advantage, or `given` for this use alone - an option (Earthling-Raised...) or a [Triggered]
 * effect (Violent Monster, Legacy of the Scholars). A Minion's only where its Ultimate is allowed.
 */
function ascensionOffered(actor, maneuver, passive, given) {
  if ((!passive && !given) || !maneuver?.signature || maneuver.signatureTechnique || maneuver.ultimate || maneuver.ascended) return false;
  if ((maneuver.level ?? "super") !== "super") return false;
  if (actor.system?.minion && !actor.items?.get?.(maneuver.itemId)?.flags?.["dbu-ttrpg"]?.minionUltimate) return false;
  return ultimatesUsed(actor) < ULTIMATES_PER_ENCOUNTER;
}

/**
 * Ascended Signature asked - a box in the attack window's Options (the user's, 2026-12-04): unticked, as a Super, where it is passive
 * (the Technique's own Advantage); ticked where it was applied for this use - an option picked, a [Triggered] effect taken (the user's:
 * else why take it). Its own window where no attack window asked it.
 *
 * @returns {Promise<?boolean>} whether it ascends; null when put away
 */
async function askAscension(actor, maneuver, declared, passive, given) {
  if (!ascensionOffered(actor, maneuver, passive, given)) return false;
  const { declareQuestion } = await import("./maneuvers.mjs");
  return declareQuestion(actor, declared, { key: "ascendedSignature", place: "options", on: Boolean(given), reprobe: true,
    title: "Ascended Signature", text: "As an Ultimate",
    tip: "At Attack Declaration, this Signature Technique can become an Ultimate Signature Technique. If it does, you cannot use this "
      + "Signature Technique for the remainder of the Combat Encounter.",
    fallback: async () => {
      const ascend = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"], window: { title: `${maneuver.name} - Ascended Signature` },
        content: "<p>Use it as an Ultimate Signature Technique? It cannot be used again this Combat Encounter.</p>",
        buttons: [{ action: "ascend", label: "Ascend" }, { action: "super", label: "As a Super" }, { action: "cancel", label: "Cancel" }],
        rejectClose: false
      });
      return (ascend === "ascend") ? true : (ascend === "super") ? false : null;
    } });
}

/** Karmic Assault's offer: its Karmic Effect where it may be taken - an Ultimate (an Ascended Super too) with no Super Profile, the Karma there. */
export async function karmicAssaultOffer(actor, maneuver, declared) {
  if (!declared || !maneuver.signature || maneuver.signatureTechnique) return null;
  if (!(maneuver.ultimate || maneuver.ascended) || maneuver.superProfile) return null;
  const { allKarmicEffects } = await import("./karma.mjs");
  const effect = allKarmicEffects().find(entry => entry.key === "karmic-assault");
  return (effect && (karmaAvailable(actor) >= (effect.cost ?? 0))) ? effect : null;
}

/**
 * Karmic Assault (2 Karma): "If you use an Ultimate Signature Technique, you may apply a Super
 * Profile of your choice to that Attacking Maneuver."
 *
 * The user's rulings: asked at declaration; an Ascended Super is an Ultimate for it; not for an attack
 * that already has a Super Profile (a Dramatic Finisher's, an Elemental Blade's) - one is the most an
 * attack carries; and the Super Profile's KP is paid. Its Prerequisites are read on the final attack,
 * as every Super Profile's are. Multi-Profile asks for its second Profile. `answer`: {id, second}, the attack window's (the Super
 * Profile in its row, the second Profile in its Options - the user's, 2026-12-03) - else asked here.
 *
 * @returns {Promise<?{maneuver: object, declared: object}>} null when the question was put away
 */
export async function karmicAssault(actor, maneuver, declared, answer = undefined) {
  const unchanged = { maneuver, declared };
  const effect = await karmicAssaultOffer(actor, maneuver, declared);
  if (!effect) return unchanged;

  const escape = Handlebars.escapeExpression;
  const supers = Object.entries(SUPER_PROFILES).map(([id, entry]) =>
    `<option value="${id}">${escape(entry.label)} (${entry.kiCostPerTier ?? 0}(T))</option>`).join("");
  const seconds = Object.entries(PROFILES).filter(([id]) => (id !== declared.profile) && profileOpen(actor, id))
    .map(([id, profile]) => `<option value="${id}">${escape(profile.label)}</option>`).join("");
  const picked = (answer !== undefined) ? (answer ?? { id: "" }) : await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - Karmic Assault` },
    content: `<p class="dbu-respond-hint" data-tooltip="${escape(effect.text)}">Karmic Assault: ${effect.cost} Karma for a
        Super Profile on this Ultimate. Its KP is paid; its Prerequisites still apply.</p>
      <label class="dbu-wager"><span>Super Profile</span>
        <select name="super"><option value="">None</option>${supers}</select></label>
      <label class="dbu-wager" data-tooltip="Only for Multi-Profile"><span>Second Profile</span>
        <select name="second">${seconds}</select></label>`,
    buttons: [
      { action: "confirm", label: "Confirm", callback: (event, button, dialog) => ({
        id: dialog.element.querySelector('select[name="super"]')?.value ?? "",
        second: dialog.element.querySelector('select[name="second"]')?.value ?? "" }) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!picked || (picked === "cancel")) return null;
  if (!picked.id || !SUPER_PROFILES[picked.id]) return unchanged;

  // Paid once the attack is made, not now (the user's ruling): an attack put away after this costs
  // no Karma. `payKarmicAssault` settles it when the card exists.
  const second = (picked.id === "multi-profile") ? (picked.second ?? "") : (maneuver.secondProfile ?? "");
  const ki = superProfileKiPerTier(picked.id, second) * kiCostTier(actor);
  const next = { ...maneuver, superProfile: picked.id, secondProfile: second };
  const out = { ...declared, superProfileKi: (Number(declared.superProfileKi) || 0) + ki, karmicAssault: picked.id,
    // "Considered to be of that Profile": Multi-Profile's second hands out what it hands out.
    advantages: (picked.id === "multi-profile")
      ? withGranted(declared.advantages ?? [], PROFILES[second]?.grantsAdvantage) : (declared.advantages ?? []) };
  return { maneuver: next, declared: (picked.id === "multi-profile")
    ? await wagerAgain(actor, next, declared, out, second, { quiet: answer !== undefined }) : out };
}

/**
 * Karmic Assault, paid: its Karma spent once the attack has been made - "if it completed, the Karma
 * Points are spent; if not, not" (the user's ruling). Said on the chat as it is paid.
 */
export async function payKarmicAssault(actor, maneuver, declared) {
  if (!declared?.karmicAssault) return false;
  const { allKarmicEffects, spendKarma } = await import("./karma.mjs");
  const effect = allKarmicEffects().find(entry => entry.key === "karmic-assault");
  if (!effect || !await spendKarma(actor, effect)) return false;
  const label = SUPER_PROFILES[declared.karmicAssault]?.label ?? declared.karmicAssault;
  const second = (declared.karmicAssault === "multi-profile") ? (PROFILES[maneuver.secondProfile]?.label ?? "") : "";
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-settled-note">${Handlebars.escapeExpression(`${actor.name} spends ${effect.cost} Karma: `
      + `Karmic Assault puts ${label}${second ? ` (${second})` : ""} on ${maneuver.name}`
      + ` (+${Number(declared.superProfileKi) || 0} KP).`)}</div>` });
  return true;
}

/**
 * The wager, asked again when a second Profile added after it was asked brings Full Wager (Elemental
 * (Light)) or the Life wager (Elemental (Dark)): the table's ruling - asked again with the new ceiling,
 * from the one already given. Put away, the wager stays as it was.
 */
async function wagerAgain(actor, maneuver, before, declared, second, { quiet = false } = {}) {
  const full = PROFILES[second]?.grantsAdvantage === "full-wager" && !(before.advantages ?? []).includes("full-wager");
  const lifeNow = Boolean(PROFILES[second]?.wagerFromLife) && !PROFILES[declared.profile]?.wagerFromLife;
  if (!full && !lifeNow) return declared;
  const advantages = declared.advantages ?? [];
  const life = Boolean(PROFILES[second]?.wagerFromLife || PROFILES[declared.profile]?.wagerFromLife
    || (actor.system.effects?.slots?.["wager.anyFromLife"] === true));
  const kiMax = maxKiWager(actor, advantages, { divine: Boolean(declared.wagerFromDivine) });
  const lifeMax = life ? maxLifeWager(actor, advantages) : 0;
  const floor = forcedFullWager(advantages) ? kiMax : minimumKiWager(actor, maneuver);
  // Desperation's Life Points (an Optional Rule) ride on top of the wager, outside its ceiling: held back while it is asked, added again.
  const desperate = desperationLifeOf(declared);
  const current = Math.max(0, (Number(declared.kiWager) || 0) - desperate);
  // Its second Profile picked in the attack window (the user's, 2026-12-03): the wager typed there kept, within the ceiling the second
  // Profile brings - no window of its own.
  if (quiet) {
    const ceiling = declared.wagerFromLife ? (life ? lifeMax : kiMax) : kiMax;
    return { ...declared, kiWager: Math.max(Math.min(floor, ceiling), Math.min(current, ceiling)) + (declared.wagerFromLife ? 0 : desperate) };
  }
  const answer = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - Ki Wager` },
    content: `<p class="dbu-respond-hint">${Handlebars.escapeExpression(PROFILES[second].label)} changes what you may
        wager.</p>
      <label class="dbu-wager"><span>Ki Wager</span>
        <input type="number" name="kiWager" value="${current}" min="0" max="${Math.max(kiMax, lifeMax)}"/>
        <em>max ${kiMax}${life ? `, ${lifeMax} in Life Points` : ""}</em></label>${life ? `
      <label class="dbu-wager"><input type="checkbox" name="wagerFromLife" ${declared.wagerFromLife ? "checked" : ""}/>
        <span>Wager Life Points</span></label>` : ""}`,
    buttons: [
      { action: "confirm", label: "Confirm", callback: (event, button, dialog) => ({
        amount: Math.floor(Number(dialog.element.querySelector('input[name="kiWager"]')?.value) || 0),
        fromLife: Boolean(dialog.element.querySelector('input[name="wagerFromLife"]')?.checked) }) },
      { action: "cancel", label: "Keep it" }
    ],
    rejectClose: false
  });
  if (!answer || (answer === "cancel")) return declared;
  const fromLife = life && answer.fromLife;
  const ceiling = fromLife ? lifeMax : kiMax;
  const wager = Math.max(Math.min(floor, ceiling), Math.min(Math.max(0, answer.amount), ceiling));
  // A wager now in Life Points takes no Desperation on top (not with a wager already in Life - the attack window's reading).
  return { ...declared, kiWager: wager + (fromLife ? 0 : desperate), wagerFromLife: fromLife, ...(fromLife ? { desperationLife: 0 } : {}) };
}

/**
 * The questions an Advantage brought by United Attack asks, put to the one who brought it (the table's
 * ruling): Transformation Boost's Form, Powerbomb's Grapple, Final Chance's Life, Charging Assault's
 * Squares. Splitting's targets are the attacker's, and not asked.
 *
 * @returns {Promise<?object>} the answers, or null when put away
 */
export async function askJoinedDeclaration(joiner, attack, added) {
  const asked = added.filter(id => id !== "splitting");
  if (!asked.length) return {};
  const target = fromUuidSync(attack.targetUuid ?? "") ?? null;
  const technique = { name: `United Attack - ${attack.maneuverName}`, ultimate: Boolean(attack.technique?.ultimate),
    superProfile: "", secondProfile: "", actionCost: 1 };
  // A joiner's: what adds an Advantage to the attack is the attacker's, not offered here (`joining`).
  const answers = await askTechniqueDeclaration(joiner, technique, { profile: attack.profile, advantages: asked }, target, { joining: true });
  if (!answers) return null;
  const charged = await askFeatures(technique, joiner, asked);
  if (charged === null) return null;
  return { transformed: Boolean(answers.transformed), powerbomb: Boolean(answers.powerbomb),
    finalChanceLife: answers.finalChance ? (Number(answers.finalChanceLife) || 0) : 0, ...charged };
}

/**
 * Two Profiles that each mark the Squares: whose mark the attack leaves (the table's ruling) - a pick of the attack window's Options (the
 * user's, 2026-12-04), the first to begin with; its own window where none asked it.
 */
async function askSquareMark(actor, declared, marking, name) {
  const { declareQuestion } = await import("./maneuvers.mjs");
  return declareQuestion(actor, declared, { key: "markFrom", kind: "choice", place: "options", none: marking[0],
    title: "The Squares", text: "whose mark it leaves", options: marking.map(id => ({ value: id, label: PROFILES[id].label })),
    fallback: () => foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${name} - the Squares` },
      content: `<p class="dbu-respond-hint">Two Profiles mark the Squares. Which one does this attack leave?</p>`,
      buttons: [...marking.map(id => ({ action: id, label: PROFILES[id].label })),
        { action: "cancel", label: "Cancel" }],
      rejectClose: false
    }) });
}

/**
 * Elemental Blade: "Apply the Multi-Profile Super Profile to any Attacking Maneuvers you use, with
 * the Profile selected for the Multi-Profile Super Profile being the Elemental Profile you selected.
 * If it meets the Prerequisites, also apply the Compressed Element Disadvantage".
 *
 * The table's rulings: only on attacks made with the Weapon; its Multi-Profile's KP is paid; an
 * attack that has a Super Profile already asks which one it keeps; the same Profile as the attack's
 * still counts. Then, for any attack with two Profiles that each mark Squares, the player picks
 * whose mark it leaves (both Threshold effects apply).
 *
 * @returns {Promise<?{maneuver: object, declared: object}>} null when a question was put away
 */
export async function elementalBlade(actor, maneuver, declared, answer = undefined) {
  if (!declared) return { maneuver, declared };
  // `answer`: "own" or "blade", the attack window's (its Options, under the Weapon) - else asked here. Its wager, typed in that window,
  // kept within the second Profile's ceiling.
  const quiet = Boolean(declared.windowPicks);
  const blade = declared.weapon?.elementalBlade ?? "";
  let next = maneuver;
  let out = declared;
  if (blade && PROFILES[blade]) {
    const own = maneuver.superProfile ?? "";
    let take = true;
    if (own) {
      const keep = ["own", "blade"].includes(answer) ? answer : await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${maneuver.name} - one Super Profile` },
        content: `<p class="dbu-respond-hint">An attack has one Super Profile. ${Handlebars.escapeExpression(
          declared.weapon.name)}'s Elemental Blade would make it Multi-Profile (${Handlebars.escapeExpression(
          PROFILES[blade].label)}).</p>`,
        buttons: [
          { action: "own", label: `Keep ${SUPER_PROFILES[own]?.label ?? own}` },
          { action: "blade", label: "Elemental Blade" },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!keep || (keep === "cancel")) return null;
      take = keep === "blade";
    }
    if (take) {
      const was = own ? superProfileKiPerTier(own, maneuver.secondProfile ?? "") : 0;
      next = { ...maneuver, superProfile: "multi-profile", secondProfile: blade };
      const before = out;
      out = { ...out,
        multiProfileKi: (superProfileKiPerTier("multi-profile", blade) - was) * kiCostTier(actor),
        // "Considered to be of that Profile": what it hands out comes with it.
        advantages: withGranted(out.advantages ?? [], PROFILES[blade].grantsAdvantage) };
      out = await wagerAgain(actor, next, before, out, blade, { quiet });
    }
    // "If it meets the Prerequisites, also apply the Compressed Element Disadvantage".
    const compressed = signatureFeature("compressed-element");
    if (compressed && requirementHolds(compressed.requires ?? "", { profiles: [out.profile, next.secondProfile ?? ""] })) {
      out = { ...out, compressedElement: true };
    }
  }

  // Two Profiles that each mark the Squares: the player picks whose (the table's ruling).
  const marking = [out.profile, next.secondProfile ?? ""]
    .filter(id => PROFILES[id]?.squareMark || PROFILES[id]?.squareQuality);
  if ((marking.length === 2) && (marking[0] !== marking[1]) && !out.markFrom) {
    const pick = await askSquareMark(actor, out, marking, next.name);
    if (!pick || (pick === "cancel")) return null;
    out = { ...out, markFrom: pick };
  }
  return { maneuver: next, declared: out };
}

/**
 * Use a Maneuver: check it is allowed, pay for it, and announce it.
 *
 * @param {Actor} actor
 * @param {object} maneuver  a definition, from definitionOf() or the core table
 * @returns {Promise<boolean>} False when nothing happened, for any reason.
 */
/**
 * The Tail Attack's one-time choice: which additional effect this character's tail has.
 *
 * "When you first gain access to this Special Maneuver, you may select one of these
 * additional effects to have access to while you have access to this Maneuver." Asked once
 * and kept on the Item, so it survives the Maneuver leaving the list and coming back.
 *
 * Every option is priced at this character's own Tier of Power, through the same function
 * that will charge for it - a choice kept for the rest of a campaign should not be made
 * against a notation the player has to work out.
 *
 * Declining is one of the answers: the entry says "you may select", and "none" is recorded
 * so the question is not put again every round.
 *
 * @returns {Promise<string>} a variant key, "none", or "" if the player backed out
 */
async function askTailVariant(actor, maneuver) {
  const priceOf = (key) => {
    const variant = TAIL_VARIANTS[key];
    const shaped = { ...maneuver, tailVariant: key, ...tailProfiles(key) };
    return maneuverKiCost(shaped, { profile: variant.profile }, actor);
  };
  const basePrice = maneuverKiCost(
    { ...maneuver, tailVariant: "none", ...tailProfiles("none") },
    { profile: TAIL_BASE_PROFILE }, actor);

  const options = Object.entries(TAIL_VARIANTS).map(([key, variant]) => `
    <label class="dbu-defend-option">
      <input type="radio" name="variant" value="${key}"/>
      <span class="dbu-defend-body">
        <span class="dbu-defend-head"><strong>${Handlebars.escapeExpression(variant.label)}</strong></span>
        <span class="dbu-defend-summary">${Handlebars.escapeExpression(variant.tip)}
          ${priceOf(key)} KP at your Tier of Power, against ${basePrice} for the Simple
          Profile.</span>
      </span>
    </label>`).join("");

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - your tail` },
    content: `
      <p>Chosen once, and kept for as long as you have this Maneuver. You can change it
        later on the Maneuver's own sheet.</p>
      <div class="dbu-defend-list">
        ${options}
        <label class="dbu-defend-option">
          <input type="radio" name="variant" value="none" checked/>
          <span class="dbu-defend-body">
            <span class="dbu-defend-head"><strong>None</strong></span>
            <span class="dbu-defend-summary">The Simple Profile only, for ${basePrice} KP.</span>
          </span>
        </label>
      </div>`,
    buttons: [
      {
        action: "confirm",
        label: "Confirm",
        callback: (event, button, dialog) =>
          dialog.element.querySelector('input[name="variant"]:checked')?.value ?? ""
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  if ((typeof chosen !== "string") || !chosen || (chosen === "cancel")) return "";
  return chosen;
}

/** God Strike's Profile, selected once: any Profile, kept for as long as the Maneuver is had. */
async function askGodStrikeProfile(maneuver, actor = null) {
  const options = Object.entries(PROFILES).filter(([key]) => profileOpen(actor, key)).map(([key, profile]) =>
    `<option value="${key}">${Handlebars.escapeExpression(profile.label ?? key)}</option>`).join("");
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - select a Profile` },
    content: `<p class="dbu-respond-hint" data-tooltip="Kept - change it on the Maneuver's sheet.">Its DKP Cost is 1/4 of that Profile's KP Cost.</p>
      <select name="profile">${options}</select>`,
    buttons: [
      { action: "confirm", label: "Select", default: true,
        callback: (event, button, dialog) => dialog.element.querySelector('select[name="profile"]')?.value ?? "" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  return ((typeof chosen === "string") && PROFILES[chosen]) ? chosen : "";
}

/**
 * Write the choice onto the character's own copy of the Maneuver.
 *
 * The Item and not the character: a second Tail Attack, renamed and kept beside the first,
 * is a different tail. And the Item is where every other change a player makes to their
 * copy of a Maneuver already lives.
 */
async function recordTailVariant(actor, maneuver, variant) {
  const item = actor.items.get(maneuver.itemId);
  if (!item) return;
  await item.update({ "system.tailVariant": variant });
}

/**
 * The Treatment Maneuver: Life Points onto an Ally, and a choice about their poison.
 *
 * Both halves reach somebody else, which is why none of this is a script - a script writes
 * Slots onto the character running it, and the Empower Maneuver's Ki Points are answered
 * the same way.
 *
 * The choice comes first because it is what the healing is halved for: "you can reduce the
 * amount of Life Points they gain by 1/2 to remove the Combat Condition".
 */
/**
 * What the Repair Maneuver can mend: each Weapon and piece of Apparel the character has, with the
 * Craft DC it is checked at, and refused - with the reason - where they have no Ranks in its Craft (the
 * user's ruling: Craft (Weapons) for a Weapon, Craft (Apparel) for Apparel) or there is nothing to mend.
 */
export function repairables(actor) {
  const { craftedReading } = gearReadingModule;
  return Array.from(actor.items ?? []).filter(item => ["weapon", "apparel"].includes(item.system?.crafted?.kind))
    .map(item => {
      const kind = item.system.crafted.kind;
      const reading = craftedReading(item.system.crafted, { getTrait, difficulties: DBUCharacterData.DIFFICULTIES,
        data: actor.system }) ?? {};
      const specialty = (kind === "weapon") ? "craftWeapons" : "craftApparel";
      const worn = (kind === "weapon")
        ? (item.system.crafted.destroyed || ((Number(item.system.crafted.lifeLost) || 0) > 0))
        : (item.system.crafted.destroyed || ((reading.breakLeft ?? 0) < (reading.breakValue ?? 0)));
      const why = !((Number(actor.system.skills?.[specialty]?.ranks) || 0) > 0)
        ? `needs Ranks in ${DBUCharacterData.SKILLS[specialty].label}`
        : !worn ? "nothing to repair" : "";
      return { item, kind, specialty, craftDC: reading.craftDC ?? "", why };
    });
}

/**
 * Magical Materialization, used: "Select either a Basic Item that does not have the [Tech] or [Food] tag, a
 * piece of Apparel, or a Weapon" - what its Advancements allow and its Limited Creation leaves - and the Check
 * at its Craft DC one Category higher. With Restrictive Weights, Weights at the Opponent targeted; with
 * Projectile Materialization, into the targeted Ally's hands; with Dematerialize, an Item marked Materialized
 * destroyed instead. Null if nothing is picked.
 */
async function askMaterialize(actor, maneuver) {
  const item = actor.items?.get(maneuver.itemId);
  const unique = item?.system?.unique;
  if (!unique) return null;
  const { boughtTraits, materializable, materializeHarder, harderBy1 } = await import("./unique.mjs");
  const { gearOfList, gearItemFrom, tagsOf, typeOf, CRAFTED } = await import("./gear.mjs");
  const { traitsOfKind } = await import("./effects/traits.mjs");
  const escape = Handlebars.escapeExpression;
  const labels = DBUCharacterData.DIFFICULTIES;
  const order = ["novice", "apprentice", "qualified", "expert", "master", "grandmaster"];
  const keyOf = label => order.find(key => labels[key]?.label.toLowerCase() === String(label ?? "").trim().toLowerCase()) ?? "";

  const bought = boughtTraits(unique, getTrait);
  const has = flag => bought.some(trait => trait[flag] === true);
  // Limited Creation: "You can only create your selected Item."
  const limited = (unique.restrictions ?? []).find(entry => entry.applied && entry.choice)?.choice ?? "";
  const allows = kind => !limited || (limited === kind);
  const target = Array.from(game.user.targets ?? []).map(token => token.actor)
    .find(other => other && (other.uuid !== actor.uuid)) ?? null;

  const basics = allows("basic")
    ? gearOfList(traitsOfKind("gear"), "basic").filter(def => materializable(def, tagsOf(def), typeOf(def), bought)) : [];
  const materialized = owner => Array.from(owner?.items ?? []).filter(each => each.system?.materialized)
    .map(each => ({ owner, item: each }));
  const demats = has("dematerialize") ? [...materialized(actor), ...(target ? materialized(target) : [])] : [];

  // The Craft DC, by what is made (the user's): a Basic Item's is its own - or one of its few, where its entry gives a
  // choice - and a Weapon's or Apparel's is chosen, each saying what it makes: its Craftsmanship Grade, its Quality Slots,
  // Apparel's Apparel Bonus.
  const baseTier = Math.max(1, Number(actor.system.baseTierOfPower) || 1);
  // Never "any Accessory with a Craft DC of Grandmaster": not one of its choices either (the Scouter's).
  const choicesOf = def => (gearItemFrom(def, actor).system.craftDCChoices ?? []).filter(key => (typeOf(def) !== "accessory") || (key !== "grandmaster"));
  const basicDC = Object.fromEntries(basics.map(def => {
    const choices = choicesOf(def);
    return [`basic:${def.id}`, choices.length ? choices : [keyOf(def.materializeDC || def.craftDC)].filter(Boolean)];
  }));
  const slotsSaid = slots => `${slots} Quality Slot${(slots === 1) ? "" : "s"}`;
  const gradeOptions = kind => Object.entries(CRAFTED[kind].grades).map(([grade, entry]) => {
    const bonus = (kind === "apparel") ? CRAFTED.apparel.bonus[entry.grade] : null;
    const meaning = [`Grade ${grade}`,
      ...(bonus ? [`${bonus.label} Apparel Bonus ${bonus.perBaseTier}(bT) = ${bonus.perBaseTier * baseTier}`] : []),
      slotsSaid(entry.slots)].join(", ");
    return `<option value="${entry.craftDC}">${escape(labels[entry.craftDC]?.label ?? entry.craftDC)} - ${escape(meaning)}</option>`;
  }).join("");
  const dcFor = what => (what.startsWith("basic:")
    ? ((basicDC[what] ?? []).length > 1)
      ? `<select name="difficulty">${basicDC[what].map(key =>
        `<option value="${key}">${escape(labels[key]?.label ?? key)}</option>`).join("")}</select>`
      : `<strong data-tooltip="A Basic Item's Craft DC is its own">${escape(labels[basicDC[what]?.[0]]?.label ?? "")}</strong>`
    : ["apparel", "weights"].includes(what) ? `<select name="difficulty">${gradeOptions("apparel")}</select>`
    : (what === "weapon") ? `<select name="difficulty">${gradeOptions("weapon")}</select>`
    : "");

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    render: (event, dialog) => {
      const what = dialog.element.querySelector('select[name="what"]');
      const area = dialog.element.querySelector("[data-dc]");
      const redraw = () => {
        if (!area || !what) return;
        const shown = dcFor(what.value);
        area.innerHTML = shown;
        area.closest("label").hidden = !shown;
      };
      what?.addEventListener("change", redraw);
      redraw();
    },
    content: `<label class="dbu-wager"><span>Make</span><select name="what" class="dbu-gear-pick">
        ${basics.length ? `<optgroup label="Basic Items">${basics.map(def =>
          `<option value="basic:${escape(def.id)}">${escape(def.name)} (${escape(def.materializeDC || def.craftDC)})</option>`).join("")}</optgroup>` : ""}
        ${allows("weapon") ? `<option value="weapon">A Weapon</option>` : ""}
        ${allows("apparel") ? `<option value="apparel">A piece of Apparel</option>` : ""}
        ${(has("weights") && target) ? `<option value="weights">Weights, at ${escape(target.name)} (Restrictive Weights)</option>` : ""}
        ${demats.length ? `<optgroup label="Dematerialize">${demats.map(({ owner, item: made }) =>
          `<option value="demat:${escape(owner.uuid)}|${escape(made.id)}">${escape(made.name)} (${escape(owner.name)})</option>`).join("")}</optgroup>` : ""}
      </select></label>
      <label class="dbu-wager" data-tooltip="One Category harder is added to the Check"><span>Craft DC</span>
        <span data-dc></span></label>
      ${(has("projectile") && target) ? `<label class="dbu-respond-option"><input type="checkbox" name="projectile"/>
        <span class="dbu-respond-name">Into ${escape(target.name)}'s hands (Projectile Materialization)</span></label>` : ""}`,
    buttons: [
      { action: "make", label: "Materialize", default: true, callback: (event, button, dialog) => ({
        what: dialog.element.querySelector('select[name="what"]')?.value ?? "",
        difficulty: dialog.element.querySelector('select[name="difficulty"]')?.value ?? "",
        projectile: Boolean(dialog.element.querySelector('input[name="projectile"]')?.checked)
      }) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!chosen || (typeof chosen !== "object") || !chosen.what) return null;

  // "You may forgo Magical Materialization's effect to target an item created through Magical Materialization
  // within your Melee Range and destroy it."
  if (chosen.what.startsWith("demat:")) {
    const [ownerUuid, itemId] = chosen.what.slice(6).split("|");
    const found = demats.find(({ owner, item: made }) => (owner.uuid === ownerUuid) && (made.id === itemId));
    return found ? { demat: { ownerUuid, itemId, name: found.item.name, ownerName: found.owner.name } } : null;
  }

  const basic = chosen.what.startsWith("basic:") ? basics.find(def => `basic:${def.id}` === chosen.what) : null;
  const kind = basic ? "basic" : chosen.what;
  const tags = basic ? tagsOf(basic) : [];
  let difficulty = chosen.difficulty || "apprentice";
  if (basic) {
    const choices = choicesOf(basic);
    // The Crystal Ball's: "If attempted to be created through Magical Materialization, the Craft DC for this item is
    // Qualified." Its own, whatever was sent.
    difficulty = choices.length ? (choices.includes(chosen.difficulty) ? chosen.difficulty : choices[0])
      : keyOf(basic.materializeDC || basic.craftDC);
  }
  // A Weapon's or Apparel's Craftsmanship Grade, the one that Craft DC makes - said with what is made.
  const craftedKind = (kind === "weapon") ? "weapon" : ["apparel", "weights"].includes(kind) ? "apparel" : "";
  const grade = craftedKind
    ? Object.entries(CRAFTED[craftedKind].grades).find(([, entry]) => entry.craftDC === difficulty)?.[0] ?? "" : "";
  // "Increase the Difficulty Category by 1" - unless Magic Crafter, or Tech or Food Materialization with 4+ Ranks.
  const harder = materializeHarder(tags, bought, actor.system) ? harderBy1(difficulty) : { difficulty, diceMinus: 0 };
  // The Check: Use Magic in place of Craft; a [Med] Basic Item's Medicine and a [Food] one's Cooking stay theirs
  // (the user's ruling).
  const skill = tags.includes("med") ? "medicine" : tags.includes("food") ? "cooking" : "useMagic";
  const notes = [];
  if (has("powerBuilder") && (skill === "useMagic")) {
    notes.push("Power Builder: Force may stand in for Magic.");
  }
  if (has("summonsWeapons") && (kind === "weapon")) {
    notes.push(`Weapon Summoner: auto-success up to Grade ${Number(actor.system.skills?.useMagic?.ranks) || 0}.`);
  }
  // Projectile Materialization: "the targeted Ally gains that item" - an Accessory, Apparel or Weapon. Restrictive
  // Weights' Opponent is the one targeted.
  const accessory = basic && (typeOf(basic) === "accessory");
  const recipient = ((kind === "weights") || (chosen.projectile && (accessory || ["weapon", "apparel"].includes(kind)))) ? target : null;
  if (recipient && (kind === "weights") && !areOpponents(recipient, actor)) {
    ui.notifications.warn(`${maneuver.name}: ${recipient.name} is your Ally - the Weights go on an Opponent.`);
    return null;
  }
  if (recipient && (kind !== "weights") && !areAllies(recipient, actor)) {
    ui.notifications.warn(`${maneuver.name}: ${recipient.name} is not your Ally - Projectile Materialization arms an Ally.`);
    return null;
  }
  return {
    kind, id: basic?.id ?? "", name: basic?.name ?? `${{ weapon: "a Weapon", apparel: "a piece of Apparel", weights: "Weights" }[kind]}`
      + (grade ? ` (Grade ${grade})` : ""),
    difficulty: harder.difficulty, diceMinus: harder.diceMinus, skill, notes,
    recipientUuid: recipient?.uuid ?? "", recipientName: recipient?.name ?? ""
  };
}

/** Magical Materialization's card, or - Dematerialized - the Item destroyed and said. */
async function postMaterialize(actor, maneuver, plan) {
  const chat = await import("./chat.mjs");
  if (plan.demat) {
    const owner = fromUuidSync(plan.demat.ownerUuid);
    if (owner) await chat.requestDeleteItem(owner, plan.demat.itemId);
    return chat.postManeuver(actor, maneuver, { note: `${actor.name} dematerializes ${plan.demat.name} (${plan.demat.ownerName}).` });
  }
  return chat.postMaterialize(actor, maneuver, plan);
}

/**
 * Precognition: "Target an Opponent who hasn't done their turn yet" - one after the current turn in the
 * Initiative Order, the one targeted picked first. Null if there is none, or nothing is picked.
 */
async function askPrecognition(actor, maneuver) {
  const combat = game.combat;
  if (!combat?.started) {
    ui.notifications.warn(`${maneuver.name} needs a Combat Encounter.`);
    return null;
  }
  const later = combat.turns.slice((combat.turn ?? 0) + 1)
    .filter(combatant => combatant.actor && (combatant.actor.uuid !== actor.uuid) && !combatant.defeated
      && areOpponents(combatant.actor, actor));
  if (!later.length) {
    ui.notifications.warn("Nobody is left to act this Combat Round.");
    return null;
  }
  const targeted = new Set(Array.from(game.user.targets ?? []).map(token => token.actor?.uuid));
  const escape = Handlebars.escapeExpression;
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<select name="opponent" class="dbu-gear-pick">${later.map(combatant =>
      `<option value="${combatant.id}" ${targeted.has(combatant.actor.uuid) ? "selected" : ""}>${escape(combatant.name)}</option>`).join("")}</select>`,
    buttons: [
      { action: "foresee", label: "Foresee", default: true, callback: (event, button, dialog) =>
        dialog.element.querySelector('select[name="opponent"]')?.value ?? null },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  const combatant = (picked && (picked !== "cancel")) ? combat.combatants.get(picked) : null;
  return combatant ? { combatantId: combatant.id, uuid: combatant.actor.uuid, name: combatant.name } : null;
}

/**
 * "For this Combat Round, move their place in the Initiative Order to the next turn after the current one" -
 * their Initiative set between the current turn's and the next one's, and put back when the Round ends
 * (combat.mjs). What it gives is held on the character until that turn is over.
 */
async function postPrecognition(actor, maneuver, foreseen) {
  const combat = game.combat;
  const turns = combat?.turns ?? [];
  const current = turns[combat?.turn ?? 0];
  const next = turns[(combat?.turn ?? 0) + 1];
  const chat = await import("./chat.mjs");
  if (current && next && (next.id !== foreseen.combatantId)) {
    const high = Number(current.initiative) || 0;
    const low = Number(next.initiative) || 0;
    await chat.requestForesee(combat, foreseen.combatantId, (high + low) / 2);
  }
  await actor.update({ "system.foresight": { opponentUuid: foreseen.uuid, opponentName: foreseen.name, active: false } });
  return chat.postManeuver(actor, maneuver, { note: `${foreseen.name} goes next.` });
}

/**
 * A Protective Bubble about to be made (`bubble: true`): "All Squares you occupy" - or, with Massive Bubble, "you may spend between 2(bT) and
 * 6(bT) Ki Points to have it instead occupy all Squares within a Sphere AoE", Large first and a Magnitude more for each 2(bT) - asked.
 * { extraKi, magnitude, airtight }, or null where it is let go.
 */
export async function askBubble(actor, maneuver) {
  const { boughtTraits } = await import("./unique.mjs");
  const bought = boughtTraits(actor.items?.get(maneuver.itemId)?.system?.unique ?? {}, getTrait);
  const airtight = bought.some(trait => trait.airtightBubble === true);
  const massive = bought.find(trait => trait.massiveBubble === true);
  if (!massive) return { extraKi: 0, magnitude: "", airtight };
  const step = (Number(massive.bubbleKiPerBaseTier) || 0) * Math.max(1, Number(actor.system.baseTierOfPower) || 1);
  const spheres = MAGNITUDES.slice(MAGNITUDES.indexOf("large")).map((magnitude, at) => ({ magnitude, extraKi: step * (at + 1) }));
  const { askPlayerChoice } = await import("./chat.mjs");
  const picked = await askPlayerChoice(actor, `${actor.name}: ${maneuver.name}`, [{ value: "own", label: "The Squares you occupy" },
    ...spheres.map(each => ({ value: each.magnitude, label: `${each.magnitude.charAt(0).toUpperCase()}${each.magnitude.slice(1)} Sphere (+${each.extraKi} Ki)` }))]);
  if (!picked) return null;
  const sphere = spheres.find(each => each.magnitude === picked);
  return { extraKi: sphere?.extraKi ?? 0, magnitude: sphere?.magnitude ?? "", airtight };
}

/**
 * A Unique Ability applied until it is not paid for - the Atmospheric Bubble. Refused while it already is. With Big
 * Bubble: "you may apply the effects of this Unique Ability within a Sphere AoE" - Standard, no Magnitude named -
 * "For every Skill Rank in Use Magic you possess past the second, you can increase the Ki Point Cost of this Unique
 * Ability by 2(T) to increase the Magnitude of this Sphere AoE by 1 Magnitude." Null if backed out of.
 */
async function askSustain(actor, maneuver) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  if (unique.applied) {
    ui.notifications.warn(`${maneuver.name} is already applied.`);
    return null;
  }
  const { boughtTraits } = await import("./unique.mjs");
  const bought = boughtTraits(unique, getTrait);
  const label = key => key.charAt(0).toUpperCase() + key.slice(1);
  // An Advancement's Sphere in place of its own - Casting a Wide Net's Destructive.
  const grown = bought.find(trait => trait.sphereMagnitude)?.sphereMagnitude;
  if (grown && !bought.some(trait => trait.variableMagnitude === true)) return { extraKi: 0, area: label(String(grown)) };
  // Bound Battlefield's Destructive Sphere - and, with Variable Battlefield, "any Magnitude between Standard and
  // Destructive", asked.
  const named = String(unique.sphereMagnitude ?? "");
  if (named && bought.some(trait => trait.variableMagnitude === true)) {
    const keys = MAGNITUDES.slice(MAGNITUDES.indexOf("standard"));
    const size = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${actor.name} - ${maneuver.name}` },
      content: `<select name="area" class="dbu-gear-pick">${keys.map(key =>
        `<option value="${key}" ${(key === named) ? "selected" : ""}>${label(key)} Sphere</option>`).join("")}</select>`,
      buttons: [
        { action: "apply", label: "Apply", default: true, callback: (event, button, dialog) =>
          dialog.element.querySelector('select[name="area"]')?.value ?? named },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!size || !keys.includes(size)) return null;
    return { extraKi: 0, area: label(size) };
  }
  if (named) return { extraKi: 0, area: label(named) };
  const sphere = bought.find(trait => trait.sphere === true);
  if (!sphere) return { extraKi: 0, area: "" };
  const from = MAGNITUDES.indexOf("standard");
  const ranks = Number(actor.system.skills?.[sphere.sphereStepsSkill]?.ranks) || 0;
  const steps = Math.max(0, Math.min(ranks - (Number(sphere.sphereStepsPast) || 0), MAGNITUDES.length - 1 - from));
  const perStep = (Number(sphere.sphereStepKiPerTier) || 0) * (await import("./maneuvers.mjs")).kiCostTier(actor);
  const options = [{ value: "", text: "Only you" },
    ...Array.from({ length: steps + 1 }, (_, step) => ({ value: String(step),
      text: `${label(MAGNITUDES[from + step])} Sphere${step ? ` (+${step * perStep} KP)` : ""}` }))];
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<select name="area" class="dbu-gear-pick">${options.map(option =>
      `<option value="${option.value}">${Handlebars.escapeExpression(option.text)}</option>`).join("")}</select>`,
    buttons: [
      { action: "apply", label: "Apply", default: true, callback: (event, button, dialog) =>
        ({ area: dialog.element.querySelector('select[name="area"]')?.value ?? "" }) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!picked || (typeof picked !== "object")) return null;
  if (picked.area === "") return { extraKi: 0, area: "" };
  const step = Number(picked.area) || 0;
  return { extraKi: step * perStep, area: label(MAGNITUDES[from + step]) };
}

/**
 * Binding: "Target a Character who is not at Long Range" - the one targeted. "You cannot use this Unique Ability
 * again if an Opponent is currently Pinned due to the effects of your use of Binding." Null, and said, if not.
 */
function askBinding(actor, maneuver) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  if (unique.applied) {
    const held = fromUuidSync(unique.boundUuid ?? "");
    ui.notifications.warn(`${maneuver.name} already holds ${held?.name ?? "somebody"}.`);
    return null;
  }
  const target = Array.from(game.user.targets ?? []).map(token => token.actor)
    .find(other => other && (other.uuid !== actor.uuid)) ?? null;
  if (!target) {
    ui.notifications.warn(`${maneuver.name} needs a target. Target a token first.`);
    return null;
  }
  if ((target.system?.hiddenFrom ?? []).some(entry => entry.uuid === actor.uuid)) {
    ui.notifications.warn(`${target.name} is Hidden from ${actor.name}.`);
    return null;
  }
  if (atLongRange(actor, target)) {
    ui.notifications.warn(`${target.name} is at Long Range.`);
    return null;
  }
  return { targetUuid: target.uuid };
}

/**
 * Hide: "Make a Skill Clash (Stealth vs Perception) against all of your Opponents (except those you are in the Melee Range
 * of)." Who is an Opponent is asked - everyone in the Combat Encounter (or the targeted, outside one), ticked but for
 * whose Melee Range you stand in and whom you are already Hidden from. Null if nobody is picked.
 */
/**
 * Healing Hands: whom, and what its Advancements add - asked, then its roll's window, before anything is paid. "Target
 * another Character within your Melee Range"; with Energy Zone, "all Allies within a Large Sphere AoE" instead, ticked.
 * Overexertion's 4(T), Desperate Heal's Capacity (one target), Patch-Up's Apparel: boxes. Natural Healing Hands refuses
 * the Unnatural. Null if it was dropped.
 */
async function askHeal(actor, maneuver) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  const { boughtTraits, appliedTraits } = await import("./unique.mjs");
  const bought = boughtTraits(unique, getTrait);
  const applied = appliedTraits(unique, getTrait);
  const find = key => bought.find(trait => trait[key]) ?? null;
  const zone = find("healZone");
  const might = find("healMightKiPerTier");
  const desperate = find("healCapacity");
  const patch = find("healPatch");
  const natural = applied.find(trait => trait.healNatural) ?? null;
  const noModifier = applied.some(trait => trait.healNoModifier);
  const extraDice = bought.reduce((sum, trait) => sum + (Number(trait.healDice) || 0), 0);
  const tier = Math.max(1, actor.system.tierOfPower ?? 1);
  const baseTier = Math.max(1, actor.system.baseTierOfPower ?? 1);
  const unnatural = who => who?.system?.effects?.slots?.unnatural === false;
  const escape = Handlebars.escapeExpression;

  // Wondrous White Magic (6): the Ally it is used at, named by the offer - none else.
  const forced = maneuver.healTargetUuid ? fromUuidSync(maneuver.healTargetUuid) : null;
  const targeted = forced ?? Array.from(game.user.targets ?? []).map(token => token.actor)
    .find(other => other && (other.uuid !== actor.uuid)) ?? null;
  const pool = (zone && !forced) ? [...new Map((game.combat?.started
    ? (game.combat.combatants ?? []).map(combatant => combatant.actor)
    : Array.from(game.user.targets ?? []).map(token => token.actor))
    // Energy Zone: "all Allies within a Large Sphere AoE".
    .filter(other => other && (isCharacter(other)) && (other.uuid !== actor.uuid) && areAllies(other, actor))
    .map(other => [other.uuid, other])).values()] : [];
  if (!targeted && !pool.length) {
    ui.notifications.warn(`${maneuver.name}: target the Character to heal first.`);
    return null;
  }

  const mightKi = might ? (Number(might.healMightKiPerTier) || 0) * tier : 0;
  // Priest (4): "you may spend 2(bT) Ki Points to target any Ally who is not at Long Range with its effects, instead of an
  // Ally within your Melee Range. If you do, increase the amount of Life Points they regain from this use of Healing Hands
  // by 1/2 of your Surgency." The one targeted.
  const farKi = (targeted && (actor.system.effects?.slots?.["priest.farHeal"] === true)) ? 2 * baseTier : 0;
  const priestTip = farKi ? ` data-tooltip="${escape((await import("./racial.mjs")).traitEffectLine(actor, "priest", 4) || "Priest (4)")}"` : "";
  const own = maneuverKiCost(maneuver, null, actor);
  const capacityNow = Math.max(0, Number(actor.system.capacity?.remaining) || 0);
  // Wondrous White Magic (2): "Instead of your Magic Modifier, you may apply your Surgency" - asked here.
  const surgencyHeal = (actor.system.effects?.slots?.["healingHands.surgency"] === true) ? Math.max(0, Number(actor.system.surgency) || 0) : 0;
  const rows = pool.map(other => {
    const closed = natural && unnatural(other) ? `${natural.name}: Unnatural` : "";
    return `<label class="dbu-respond-option" ${closed ? `data-tooltip="${escape(closed)}"` : ""}>
      <input type="checkbox" name="${escape(other.uuid)}" ${closed ? "disabled" : ""}/>
      <span class="dbu-respond-name">${escape(other.name)}</span></label>`;
  }).join("");
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `${zone ? `<label class="dbu-wager"><span>Heal</span><select name="mode">
        ${targeted ? `<option value="one">${escape(targeted.name)} (Melee Range)</option>` : ""}
        <option value="zone">${escape(zone.name)}: Allies in a ${escape(String(zone.healZone))} Sphere</option></select></label>
        <p class="dbu-respond-hint">Who is within it</p>${rows}`
        : `<p class="dbu-respond-hint">${escape(targeted.name)}</p>`}
      ${might ? `<label class="dbu-respond-option"><input type="checkbox" name="might"/>
        <span class="dbu-respond-name">${escape(might.name)}</span>
        <span class="dbu-respond-source">${mightKi} KP more: their Might on top</span></label>` : ""}
      ${desperate ? `<label class="dbu-respond-option"><input type="checkbox" name="desperate"/>
        <span class="dbu-respond-name">${escape(desperate.name)}</span>
        <span class="dbu-respond-source">Your Capacity in KP: that much on top</span></label>
        ${zone ? `<label class="dbu-wager"><span>For</span><select name="desperateFor">${[targeted, ...pool]
          .filter(Boolean).map(other => `<option value="${escape(other.uuid)}">${escape(other.name)}</option>`)
          .join("")}</select></label>` : ""}` : ""}
      ${farKi ? `<label class="dbu-respond-option"${priestTip}><input type="checkbox" name="far"/>
        <span class="dbu-respond-name">Priest</span>
        <span class="dbu-respond-source">${farKi} KP more: an Ally not at Long Range, 1/2 your Surgency on top</span></label>` : ""}
      ${surgencyHeal ? `<label class="dbu-respond-option"><input type="checkbox" name="surgency"/>
        <span class="dbu-respond-name">Wondrous White Magic</span>
        <span class="dbu-respond-source">Your Surgency (${surgencyHeal}) in place of your Magic Modifier</span></label>` : ""}
      ${patch ? `<label class="dbu-respond-option"><input type="checkbox" name="patch"/>
        <span class="dbu-respond-name">${escape(patch.name)}</span>
        <span class="dbu-respond-source">A damaged piece of their Apparel, whole again</span></label>` : ""}`,
    buttons: [
      { action: "heal", label: "Next", default: true, callback: (event, button, dialog) => {
        const el = dialog.element;
        return {
          mode: el.querySelector('select[name="mode"]')?.value ?? "one",
          ticked: pool.filter(other => el.querySelector(`input[name="${CSS.escape(other.uuid)}"]`)?.checked).map(other => other.uuid),
          might: Boolean(el.querySelector('input[name="might"]')?.checked),
          desperate: Boolean(el.querySelector('input[name="desperate"]')?.checked),
          desperateFor: el.querySelector('select[name="desperateFor"]')?.value ?? targeted?.uuid ?? "",
          patch: Boolean(el.querySelector('input[name="patch"]')?.checked),
          surgency: Boolean(surgencyHeal) && Boolean(el.querySelector('input[name="surgency"]')?.checked),
          far: Boolean(farKi) && Boolean(el.querySelector('input[name="far"]')?.checked)
        };
      } },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!chosen || (typeof chosen !== "object")) return null;

  // Whom: one within the Melee Range, or the Allies ticked.
  let uuids;
  if (chosen.mode === "zone") {
    uuids = chosen.ticked;
    if (!uuids.length) {
      ui.notifications.warn(`${maneuver.name}: tick who is within it.`);
      return null;
    }
  }
  else {
    if (!targeted) return null;
    // Priest (4): an Ally, anywhere but at Long Range; otherwise within your Melee Range.
    // Wondrous White Magic (3): "you may target any Character who is not at Long Range" - and (6) the Ally its offer names, wherever.
    const reach = actor.system.effects?.slots?.["healingHands.reach"] === true;
    const far = forced ? ""
      : chosen.far
      ? ((atLongRange(actor, targeted) && `${targeted.name} is at Long Range.`)
        || (!areAllies(targeted, actor) && `${targeted.name} is not an Ally.`))
      : reach ? (atLongRange(actor, targeted) ? `${targeted.name} is at Long Range.` : "")
      : whyNotWithinMelee(actor, targeted, maneuver.name);
    if (far) {
      ui.notifications.warn(far);
      return null;
    }
    if (natural && unnatural(targeted)) {
      ui.notifications.warn(`${natural.name}: ${targeted.name} is Unnatural.`);
      return null;
    }
    uuids = [targeted.uuid];
  }

  // Desperate Heal: "a number of Ki Points equal to your current Capacity" - what is left of it once this use and
  // Overexertion are paid, which is what it will be.
  const desperateKi = chosen.desperate ? Math.max(0, capacityNow - own - (chosen.might ? mightKi : 0)) : 0;
  // Spirit of Namek's Healer: "Increase the amount of Life Points regained from your use of Healing Hands by your Surgency."
  const healerLife = (actor.system.effects?.slots?.["refined.healer"] === true) ? Math.max(0, Number(actor.system.surgency) || 0) : 0;
  const priestKi = (chosen.far && (chosen.mode !== "zone")) ? farKi : 0;
  const priestLife = priestKi ? Math.floor((Number(actor.system.surgency) || 0) / 2) : 0;
  const extraKi = (chosen.might ? mightKi : 0) + desperateKi + priestKi;
  if (extraKi && ((Number(actor.system.ki?.value) || 0) < (own + extraKi))) {
    ui.notifications.warn(`${actor.name} has not the Ki Points for that.`);
    return null;
  }
  const desperateFor = chosen.desperate ? ((chosen.mode === "zone") ? chosen.desperateFor : uuids[0]) : "";
  // Namekian Genes' Genes of a Dragon Clan: "You may spend Adaptation Points when using the Healing Hands Unique Ability to increase the
  // amount of Life Points regained by your target(s) by 4(bT) for every Adaptation Point spent" - how many, asked.
  const adaptation = Number(actor.system.resources?.adaptation?.stacks) || 0;
  let clanLife = 0, spendClan = null;
  if ((actor.system.effects?.slots?.["namekianGenes.dragon"] === true) && (adaptation > 0)) {
    const { askPlayerAmount, setResource, adaptationNote } = await import("./chat.mjs");
    const spent = Math.min(adaptation, await askPlayerAmount(actor, `${actor.name}: Genes of a Dragon Clan`, adaptation,
      "Adaptation Points - 4(bT) Life Points more each", { note: adaptationNote(adaptation) }));
    if (spent > 0) {
      clanLife = spent * 4 * baseTier;
      spendClan = () => setResource(actor, "adaptation", adaptation - spent);
    }
  }

  // The roll, from its window.
  const modifier = noModifier ? 0 : chosen.surgency ? surgencyHeal : (Number(actor.system.attributes?.magic?.mod) || 0);
  const modifierLabel = chosen.surgency ? "Surgency" : "Magic Modifier";
  const dice = `${baseTier}d10`;
  const moreDice = extraDice ? `${extraDice * baseTier}d10` : "";
  const { prepareRoll } = await import("./chat.mjs");
  const ready = await prepareRoll(actor, [], maneuver.name, chosen.might ? "And each one's Might" : "", {
    offerWilling: false, formula: { base: dice,
      dice: moreDice ? [{ label: find("healDice")?.name ?? "Dice", formula: moreDice }] : [],
      parts: [...(modifier ? [{ label: modifierLabel, value: modifier }] : []),
        ...(desperateKi ? [{ label: desperate.name, value: desperateKi }] : []),
        ...(priestLife ? [{ label: "Priest (1/2 Surgency)", value: priestLife }] : []),
        ...(healerLife ? [{ label: "Healer (Surgency)", value: healerLife }] : []),
        ...(clanLife ? [{ label: "Genes of a Dragon Clan", value: clanLife }] : [])] } });
  if (!ready) return null;
  // Spent as it is rolled - its window closed, nothing was.
  await spendClan?.();

  return { uuids, dice: [dice, moreDice].filter(Boolean).join(" + "), modifier, modifierLabel,
    mightKi: chosen.might ? mightKi : 0, desperateKi, desperateFor, patch: chosen.patch, priestKi, priestLife, healerLife, clanLife };
}

/**
 * Illusion: "Target a Square within 8 Squares of you. Create a Sphere AoE centered on that Square" - Destructive with
 * Expanded Illusion, on you with Close Range Illusions - who is inside it, ticked, and which of Use Magic or Bluff is
 * rolled. Null if it was dropped.
 */
async function askIllusion(actor, maneuver) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  const { boughtTraits, appliedTraits } = await import("./unique.mjs");
  const magnitude = boughtTraits(unique, getTrait).find(trait => trait.illusionMagnitude)?.illusionMagnitude
    ?? getTrait(unique.libraryId)?.illusionMagnitude ?? "standard";
  const onSelf = appliedTraits(unique, getTrait).some(trait => trait.illusionOnSelf);
  const pool = game.combat?.started
    ? (game.combat.combatants ?? []).map(combatant => combatant.actor)
    : Array.from(game.user.targets ?? []).map(token => token.actor);
  // "Your Opponents in" it: your Allies left out.
  const others = [...new Map(pool.filter(other => other && (isCharacter(other)) && (other.uuid !== actor.uuid)
    && areOpponents(other, actor)).map(other => [other.uuid, other])).values()];
  if (!others.length) {
    ui.notifications.warn(`${maneuver.name}: nobody to deceive${game.combat?.started ? "" : " - target them first"}.`);
    return null;
  }
  const escape = Handlebars.escapeExpression;
  const label = `${magnitude.charAt(0).toUpperCase()}${magnitude.slice(1)} Sphere`;
  const skills = ["useMagic", "bluff"].map(key => ({ key, label: actor.system.skills?.[key]?.label ?? key,
    roll: actor.system.skills?.[key]?.roll ?? 0 }));
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<label class="dbu-wager"><span>Roll</span><select name="skill">${skills.map(skill =>
        `<option value="${skill.key}">${escape(skill.label)} ${skill.roll}</option>`).join("")}</select></label>
      <p class="dbu-respond-hint">${onSelf ? `Your Opponents in a ${escape(label)} around you`
        : `Your Opponents in a ${escape(label)} on a Square within 8 Squares`}</p>${others.map(other =>
        `<label class="dbu-respond-option"><input type="checkbox" name="${escape(other.uuid)}"/>
          <span class="dbu-respond-name">${escape(other.name)}</span></label>`).join("")}`,
    buttons: [
      { action: "cast", label: maneuver.name, default: true, callback: (event, button, dialog) => ({
        skill: dialog.element.querySelector('select[name="skill"]')?.value ?? "useMagic",
        uuids: others.filter(other => dialog.element.querySelector(`input[name="${CSS.escape(other.uuid)}"]`)?.checked)
          .map(other => other.uuid)
      }) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!chosen || (typeof chosen !== "object") || !chosen.uuids.length) return null;
  return { ...chosen, area: label };
}

/**
 * Illusion Smash: whom, and with what. "Target an Opponent" - your targeted token; Smash Barrage's "up to 3 Opponents"
 * for its Basic Attack; Portal Control's "any Character" and "any Maneuver with an Action Cost of 1 that targets another
 * Character" instead; Combo Portal's one moved, alone, with "the Knockback Advantage" a box. Null if it was dropped.
 */
async function askSmash(actor, maneuver, { targetUuid = "", combo = false } = {}) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  const { boughtTraits } = await import("./unique.mjs");
  const bought = boughtTraits(unique, getTrait);
  const barrage = Number(bought.find(trait => trait.smashBarrage)?.smashBarrage) || 0;
  const control = bought.find(trait => trait.portalControl) ?? null;
  const targets = combo
    ? [fromUuidSync(targetUuid)].filter(Boolean)
    : Array.from(game.user.targets ?? []).map(token => token.actor).filter(other => other && (other.uuid !== actor.uuid));
  if (!targets.length) {
    ui.notifications.warn(`${maneuver.name}: target who it reaches first.`);
    return null;
  }
  const ally = !control && targets.find(other => areAllies(other, actor));
  if (ally) {
    ui.notifications.warn(`${maneuver.name}: ${ally.name} is your Ally - it reaches Opponents.`);
    return null;
  }
  const { whyHidden } = await import("./hidden.mjs");
  const unseen = targets.map(other => whyHidden(actor, other)).find(Boolean);
  if (unseen) {
    ui.notifications.warn(unseen);
    return null;
  }
  // Portal Control's: the Maneuvers of 1 Action aimed at another - not the Basic Attack, offered on its own, nor this.
  const others = (control && !combo) ? actor.items.filter(item => (item.type === "maneuver") && (item.id !== actor.items.get(maneuver.itemId)?.id))
    .map(definitionOf).filter(entry => entry.requiresTarget && ((entry.actionCost ?? 1) === 1) && (entry.type === "standard")
      && (entry.id !== "basic-attack") && !entry.signatureTechnique && !(entry.tags ?? []).includes("signature"))
    .sort((a, b) => a.name.localeCompare(b.name)) : [];
  const escape = Handlebars.escapeExpression;
  const most = barrage || 1;
  const names = targets.map(other => other.name);
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<p class="dbu-respond-hint">${escape(names.join(", "))}${(targets.length > most)
        ? ` - the Basic Attack reaches the first ${most}` : ""}</p>
      ${others.length ? `<label class="dbu-wager"><span>Use</span><select name="use">
        <option value="basic">Basic Attack</option>${others.map(entry =>
          `<option value="${escape(entry.itemId)}">${escape(entry.name)} (${escape(control.name)})</option>`).join("")}
        </select></label>` : ""}
      ${combo ? `<label class="dbu-respond-option"><input type="checkbox" name="knockback"/>
        <span class="dbu-respond-name">Knockback Advantage</span></label>` : ""}`,
    buttons: [
      { action: "smash", label: maneuver.name, default: true, callback: (event, button, dialog) => ({
        use: dialog.element.querySelector('select[name="use"]')?.value ?? "basic",
        knockback: Boolean(dialog.element.querySelector('input[name="knockback"]')?.checked)
      }) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!chosen || (typeof chosen !== "object")) return null;
  const uuids = targets.map(other => other.uuid).slice(0, (chosen.use === "basic") ? most : 1);
  return { use: chosen.use, uuids, knockback: chosen.knockback };
}

/**
 * Lullaby Fist: "Target a Character within a Large Sphere AoE (centered on you)" - your targeted tokens, as many as it
 * may (Multi-Sleep: "an additional Character"); "You can only target a Character once per Combat Encounter".
 */
async function askLullaby(actor, maneuver) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  const { boughtTraits } = await import("./unique.mjs");
  const most = (Number(getTrait(unique.libraryId)?.lullabyTargets) || 1)
    + boughtTraits(unique, getTrait).reduce((sum, trait) => sum + (Number(trait.lullabyMore) || 0), 0);
  const targets = Array.from(game.user.targets ?? []).map(token => token.actor)
    .filter(other => other && (other.uuid !== actor.uuid));
  if (!targets.length) {
    ui.notifications.warn(`${maneuver.name}: target who it is aimed at first.`);
    return null;
  }
  if (targets.length > most) {
    ui.notifications.warn(`${maneuver.name} targets ${most} Character${(most === 1) ? "" : "s"} at most.`);
    return null;
  }
  const done = (actor.system.usedManeuvers ?? []).filter(entry => entry.startsWith("encounter:lullaby."))
    .map(entry => entry.slice("encounter:lullaby.".length));
  const again = targets.find(other => done.includes(other.uuid));
  if (again) {
    ui.notifications.warn(`${maneuver.name} has already targeted ${again.name} this Combat Encounter.`);
    return null;
  }
  const { whyHidden } = await import("./hidden.mjs");
  const unseen = targets.map(other => whyHidden(actor, other)).find(Boolean);
  if (unseen) {
    ui.notifications.warn(unseen);
    return null;
  }
  return { uuids: targets.map(other => other.uuid) };
}

/**
 * Energy Drain: "Target a Character who is not at Long Range" - your targeted tokens, as many as it may (Multi-Drain: "an additional Character
 * for every 2 Skill Ranks you possess in Use Magic after the first"). Null where it is refused, before anything is paid.
 */
async function askEnergyDrain(actor, maneuver) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  const { boughtTraits } = await import("./unique.mjs");
  const ranks = Number(actor.system.skills?.useMagic?.ranks) || 0;
  const most = 1 + (boughtTraits(unique, getTrait).some(trait => trait.drainMore === true) ? Math.max(0, Math.floor((ranks - 1) / 2)) : 0);
  const targets = Array.from(game.user.targets ?? []).map(token => token.actor).filter(other => other && (other.uuid !== actor.uuid));
  const { whyHidden } = await import("./hidden.mjs");
  const far = targets.find(other => atLongRange(actor, other));
  const why = !targets.length ? `${maneuver.name}: target who it is aimed at first.`
    : (targets.length > most) ? `${maneuver.name} targets ${most} Character${(most === 1) ? "" : "s"} at most.`
    : far ? `${far.name} is at Long Range.` : targets.map(other => whyHidden(actor, other)).find(Boolean);
  if (why) {
    ui.notifications.warn(why);
    return null;
  }
  return { uuids: targets.map(other => other.uuid) };
}

/** Unleash Dormant Power's four effects, as its window offers them. */
const UNLEASH_EFFECTS = Object.freeze({
  awakening: "Unlocked Potential: a Level 2 Temporary Awakening",
  transformation: "The Transformation Maneuver, Out-of-Sequence",
  enhancement: "An Enhancement (the ARC's approval)",
  form: "A Form (the ARC's approval)"
});

/**
 * Magical Enhancement: "Target an Ally within 8 Squares of you" - your targeted token, measured where there are tokens;
 * Deeper Enhancement's Actions more and Unleash Dormant Power's effect, asked; what it all costs, checked before anything
 * is paid. Null if it was dropped.
 */
async function askEnhance(actor, maneuver) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  const ally = Array.from(game.user.targets ?? []).map(token => token.actor).find(other => other && (other.uuid !== actor.uuid));
  if (!ally) {
    ui.notifications.warn(`${maneuver.name}: target the Ally first.`);
    return null;
  }
  if (!areAllies(ally, actor)) {
    ui.notifications.warn(`${maneuver.name}: ${ally.name} is not your Ally.`);
    return null;
  }
  const away = squaresAway(actor, ally);
  if ((away !== null) && (away > 8)) {
    ui.notifications.warn(`${ally.name} is more than 8 Squares away.`);
    return null;
  }
  const { boughtTraits } = await import("./unique.mjs");
  const bought = boughtTraits(unique, getTrait);
  const deeper = Number(bought.find(trait => trait.enhanceDeeper)?.enhanceDeeper) || 0;
  const unleash = bought.find(trait => trait.enhanceUnleash) ?? null;
  const used = actor.system.usedManeuvers ?? [];
  const unleashes = used.filter(entry => entry === "encounter:unleash").length;
  const why = !unleash ? "" : (unleashes >= 2) ? "twice this Combat Encounter already"
    : used.includes(`encounter:unleash.${ally.uuid}`) ? `already used on ${ally.name} this Encounter` : "";
  const escape = Handlebars.escapeExpression;
  let chosen = { extra: 0, unleash: "" };
  if (deeper || unleash) {
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${actor.name} - ${maneuver.name}` },
      content: `<p class="dbu-respond-hint">${escape(ally.name)}</p>
        ${deeper ? `<label class="dbu-wager"><span>Actions more</span><select name="extra">${[0, 1, 2].slice(0, deeper + 1)
          .map(n => `<option value="${n}">${n}${n ? ` (+${n * kiCostTier(actor)} KP)` : ""}</option>`).join("")}</select></label>` : ""}
        ${unleash ? `<label class="dbu-wager" ${why ? `data-tooltip="${escape(why)}"` : ""}><span>${escape(unleash.name)}</span>
          <select name="unleash" ${why ? "disabled" : ""}><option value="">None</option>${Object.entries(UNLEASH_EFFECTS).map(([key, label]) =>
            `<option value="${key}">${escape(label)}</option>`).join("")}</select></label>
          <p class="dbu-respond-hint">2 Actions and ${Math.floor((Number(actor.system.ki?.max) || 0) / 2)} KP more${why ? ` - ${escape(why)}` : ""}</p>` : ""}`,
      buttons: [
        { action: "enhance", label: maneuver.name, default: true, callback: (event, button, dialog) => ({
          extra: Number(dialog.element.querySelector('select[name="extra"]')?.value) || 0,
          unleash: dialog.element.querySelector('select[name="unleash"]:not([disabled])')?.value ?? ""
        }) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!picked || (typeof picked !== "object")) return null;
    chosen = picked;
  }
  // What it all comes to: the Actions beside its own, the Ki beside its own - Unleash's half of the Maximum off the Ki
  // alone, "this does not affect your Capacity".
  const moreActions = chosen.extra + (chosen.unleash ? 2 : 0);
  const moreKi = chosen.extra * kiCostTier(actor);
  const unleashKi = chosen.unleash ? Math.floor((Number(actor.system.ki?.max) || 0) / 2) : 0;
  if (game.combat?.started && (actionsLeft(actor, "standard") < ((maneuver.actionCost ?? 1) + moreActions))) {
    ui.notifications.warn(`${actor.name} has not the Actions for that.`);
    return null;
  }
  if ((Number(actor.system.ki?.value) || 0) < (maneuverKiCost(maneuver, null, actor) + moreKi + unleashKi)) {
    ui.notifications.warn(`${actor.name} has not the Ki Points for that.`);
    return null;
  }
  return { allyUuid: ally.uuid, extra: chosen.extra, unleash: chosen.unleash, moreActions, moreKi, unleashKi };
}

/**
 * Multi-Form Technique: how many Duplicate Minions - "Instead of a single Duplicate Minion, you can create up to 3" with
 * Mass Multi-Form, its KP Cost again for each after the first - held to "You can only possess 1" (3). Null if none may be.
 */
async function askMultiForm(actor, maneuver) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  const { boughtTraits } = await import("./unique.mjs");
  const most = Math.max(Number(getTrait(unique.libraryId)?.multiFormMost) || 1,
    ...boughtTraits(unique, getTrait).map(trait => Number(trait.multiFormMost) || 0));
  // Limited Control too - but Mass Multi-Form's "do not count towards your maximum number of Minions".
  const mass = boughtTraits(unique, getTrait).some(trait => (Number(trait.multiFormMost) || 0) > 1);
  const capped = mass ? Infinity : minionRoom(actor);
  const room = Math.min(most - (Number(unique.duplicates) || 0), capped);
  if (room <= 0) {
    ui.notifications.warn((capped <= 0) ? `${actor.name} may possess no more Minions: ${maneuver.name}.`
      : `${actor.name} already has ${most} Duplicate Minion${(most === 1) ? "" : "s"}.`);
    return null;
  }
  const each = maneuverKiCost(maneuver, null, actor);
  let count = 1;
  if (room > 1) {
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${actor.name} - ${maneuver.name}` }, content: "",
      buttons: [...Array.from({ length: room }, (_, i) => ({ action: String(i + 1),
        label: `${i + 1}${i ? ` (+${i * each} KP)` : ""}` })), { action: "cancel", label: "Cancel" }],
      rejectClose: false
    });
    count = Number(picked) || 0;
    if (!count) return null;
  }
  const extraKi = (count - 1) * each;
  if ((Number(actor.system.ki?.value) || 0) < (each + extraKi)) {
    ui.notifications.warn(`${actor.name} has not the Ki Points for that.`);
    return null;
  }
  return { count, extraKi };
}

/** God Meteor: who is inside the Destructive Sphere around the Square it falls on - ticked by the player. */
async function askMeteor(actor, maneuver) {
  const pool = game.combat?.started
    ? (game.combat.combatants ?? []).map(combatant => combatant.actor)
    : Array.from(game.user.targets ?? []).map(token => token.actor);
  const others = [...new Map(pool.filter(other => other && (isCharacter(other)) && (other.uuid !== actor.uuid))
    .map(other => [other.uuid, other])).values()];
  if (!others.length) {
    ui.notifications.warn(`${maneuver.name}: nobody for it to fall on${game.combat?.started ? "" : " - target them first"}.`);
    return null;
  }
  const escape = Handlebars.escapeExpression;
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<p class="dbu-respond-hint">Who is within its Destructive Sphere</p>${others.map(other =>
      `<label class="dbu-respond-option"><input type="checkbox" name="${escape(other.uuid)}"/>
        <span class="dbu-respond-name">${escape(other.name)}</span></label>`).join("")}`,
    buttons: [
      { action: "fall", label: maneuver.name, default: true, callback: (event, button, dialog) =>
        others.filter(other => dialog.element.querySelector(`input[name="${CSS.escape(other.uuid)}"]`)?.checked)
          .map(other => other.uuid) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!Array.isArray(chosen) || !chosen.length) return null;
  return { uuids: chosen };
}

/**
 * Finish Sign's Signature Technique: the one declared, while one is - "nor can you declare a different Signature
 * Technique" - or one picked from those held. Null if there is none, or none was picked.
 */
async function askFinishSign(actor, maneuver) {
  const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
  if (!unique) return null;
  const held = signatureTechniquesOf(actor);
  if (unique.finishTechnique && held.some(entry => entry.itemId === unique.finishTechnique)) {
    return { itemId: unique.finishTechnique };
  }
  if (!held.length) {
    ui.notifications.warn(`${actor.name} has no Signature Technique to declare.`);
    return null;
  }
  const escape = Handlebars.escapeExpression;
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<select name="technique" class="dbu-gear-pick">${held.map(entry =>
      `<option value="${escape(entry.itemId)}">${escape(entry.name)}</option>`).join("")}</select>`,
    buttons: [
      { action: "declare", label: "Declare", default: true, callback: (event, button, dialog) =>
        dialog.element.querySelector('select[name="technique"]')?.value ?? "" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  return (chosen && (chosen !== "cancel")) ? { itemId: chosen } : null;
}

async function askHide(actor, maneuver, { burst = false, area = "Minor Sphere", all = false } = {}) {
  const { isHiddenFrom } = await import("./hidden.mjs");
  const pool = game.combat?.started
    ? (game.combat.combatants ?? []).map(combatant => combatant.actor)
    : Array.from(game.user.targets ?? []).map(token => token.actor);
  // "Your Opponents" - but a burst's area, whoever is in it.
  const others = [...new Map(pool.filter(other => other && (isCharacter(other)) && (other.uuid !== actor.uuid)
    && (burst || areOpponents(other, actor))).map(other => [other.uuid, other])).values()];
  if (!others.length) {
    ui.notifications.warn(`${maneuver.name}: nobody to hide from${game.combat?.started ? "" : " - target them first"}.`);
    return null;
  }
  const escape = Handlebars.escapeExpression;
  const rows = others.map(other => {
    const close = (squaresAway(other, actor) !== null) && !whyNotWithinMelee(other, actor, "");
    const already = isHiddenFrom(actor, other);
    // Down Burst: "all Opponents within a Minor Sphere AoE (centered on you)" - the ones beside you ticked, the rest the
    // table's to tick.
    if (burst) {
      const near = (squaresAway(actor, other) !== null) && !whyNotWithinMelee(actor, other, "");
      return `<label class="dbu-respond-option">
        <input type="checkbox" name="${escape(other.uuid)}" ${near ? "checked" : ""}/>
        <span class="dbu-respond-name">${escape(other.name)}</span></label>`;
    }
    // Fake Death's "all Opponents": the Melee Range is no exception there.
    const why = (close && !all) ? "you are in their Melee Range" : already ? "already Hidden from them" : "";
    return `<label class="dbu-respond-option" ${why ? `data-tooltip="${escape(why)}"` : ""}>
      <input type="checkbox" name="${escape(other.uuid)}" ${why ? "disabled" : "checked"}/>
      <span class="dbu-respond-name">${escape(other.name)}</span>
      ${why ? `<span class="dbu-respond-source">${escape(why)}</span>` : ""}</label>`;
  }).join("");
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<p class="dbu-respond-hint">${burst ? `Who is within its ${escape(area)}` : "Your Opponents"}</p>${rows}`,
    buttons: [
      { action: "hide", label: maneuver.name, default: true, callback: (event, button, dialog) =>
        others.filter(other => dialog.element.querySelector(`input[name="${CSS.escape(other.uuid)}"]`)?.checked)
          .map(other => other.uuid) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!Array.isArray(chosen) || !chosen.length) return null;
  return { uuids: chosen };
}

/** Hide, paid for: a Skill Clash (Stealth vs Perception) against each; won, Hidden from them. */
async function postHide(actor, maneuver, { uuids }) {
  const chat = await import("./chat.mjs");
  const others = uuids.map(uuid => fromUuidSync(uuid)).filter(Boolean);
  const card = await chat.postManeuver(actor, maneuver, { note: `Hiding from ${others.map(other => other.name).join(", ")}.` });
  for (const other of others) {
    await chat.postSkillClash(actor, other, { ...maneuver, clash: { skill: "stealth", defenderSkills: ["perception"] } },
      { hides: { applied: false } });
  }
  return card;
}

/** Explosion Sorcery: the Characters targeted, one for each Action spent at most - none Hidden from you. */
async function askExplosion(actor, maneuver, actionsSpent) {
  const { whyHidden } = await import("./hidden.mjs");
  const aimed = [...new Map(Array.from(game.user.targets ?? []).map(token => token.actor)
    .filter(other => other && (other.uuid !== actor.uuid)).map(other => [other.uuid, other])).values()];
  const most = Math.max(1, Number(actionsSpent) || 1);
  if (!aimed.length) {
    ui.notifications.warn(`${maneuver.name}: target a Character for each Action spent.`);
    return null;
  }
  if (aimed.length > most) {
    ui.notifications.warn(`${maneuver.name}: ${most} Action${(most === 1) ? "" : "s"}, so ${most} target${(most === 1) ? "" : "s"} at most.`);
    return null;
  }
  const unseen = aimed.map(other => whyHidden(actor, other)).find(Boolean);
  if (unseen) {
    ui.notifications.warn(unseen);
    return null;
  }
  return { uuids: aimed.map(other => other.uuid) };
}

/**
 * Talk: "Target a Character who is suffering from the Compelled Combat Condition or is in a Transformation with the
 * Rampaging Aspect, or has been made an Ally of one of your Opponents through the effects of Manipulation Sorcery ... or
 * Mystic Talisman" - which, asked, and for the second whoever turned them. Refused at someone a lost Talk has shut off
 * this Combat Encounter.
 */
async function askTalk(actor, target, maneuver) {
  const barred = actor.getFlag?.("dbu-ttrpg", "talkBarred");
  if (barred && (barred.combatId === (game.combat?.id ?? "none")) && (barred.uuids ?? []).includes(target.uuid)) {
    ui.notifications.warn(`${actor.name} cannot Talk to ${target.name} again this Combat Encounter.`);
    return null;
  }
  const escape = Handlebars.escapeExpression;
  const compelled = (Number(target.system?.conditions?.compelled) || 0) > 0;
  const pool = game.combat?.started ? (game.combat.combatants ?? []).map(combatant => combatant.actor)
    : (canvas?.tokens?.placeables ?? []).map(token => token.actor);
  // Whose Ally they were turned into: one of their Allies.
  const turners = [...new Map(pool.filter(other => other && (isCharacter(other))
    && (other.uuid !== actor.uuid) && (other.uuid !== target.uuid) && areAllies(other, target)).map(other => [other.uuid, other])).values()];
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<label class="dbu-respond-option"><input type="radio" name="mode" value="free" ${compelled || !turners.length ? "checked" : ""}/>
        <span class="dbu-respond-name">Compelled or Rampaging</span>
        <span class="dbu-respond-source">Urgent Clash (Morale)</span></label>
      ${turners.length ? `<label class="dbu-respond-option"><input type="radio" name="mode" value="ally" ${compelled ? "" : "checked"}/>
        <span class="dbu-respond-name">Turned into an Ally by</span>
        <select name="turner">${turners.map(other => `<option value="${escape(other.uuid)}">${escape(other.name)}</option>`).join("")}</select>
        <span class="dbu-respond-source">Clash (Cognitive/Morale)</span></label>` : ""}`,
    buttons: [
      { action: "talk", label: maneuver.name, default: true, callback: (event, button, dialog) => ({
        mode: dialog.element.querySelector('input[name="mode"]:checked')?.value ?? "free",
        turnerUuid: dialog.element.querySelector('select[name="turner"]')?.value ?? ""
      }) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!chosen || (typeof chosen !== "object")) return null;
  if ((chosen.mode === "ally") && !chosen.turnerUuid) return null;
  return chosen;
}

/**
 * Snatch: which of their Basic Items - "who you know possesses a certain Basic Item". Null if they have none, or none is
 * named. And Neko Majin-Dama (2)'s: "Another Character may take an Integrated Majin-Dama from you using the Snatch Special
 * Maneuver if you are Defeated or Sleeping" - named, `majinDama` says which of the two they are.
 */
async function askSnatch(actor, target, maneuver) {
  const { snatchableDama } = await import("./majin-dama.mjs");
  const dama = snatchableDama(target);
  // Yoink (1): "you can also take Weapons possessed by another Character that they have not currently equipped".
  const weapons = (actor.system.effects?.slots?.["snatch.weapons"] === true)
    ? Array.from(target.items ?? []).filter(item => (item.type === "gear") && (item.system.crafted?.kind === "weapon")
      && !item.system.equipped && !item.system.integrated)
    : [];
  // Roomy Biology's Inner Room: what is stored within them is not taken (the user's).
  const { inInnerRoom } = await import("./gear.mjs");
  const items = [...Array.from(target.items ?? []).filter(item => (item.type === "gear") && (item.system.itemType === "basic")),
    ...weapons, ...dama.map(entry => entry.item)].filter(item => !inInnerRoom(item));
  if (!items.length) {
    ui.notifications.warn(`${target.name} has no Basic Item to take.`);
    return null;
  }
  const escape = Handlebars.escapeExpression;
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<select name="item" class="dbu-gear-pick">${items.map(item =>
      `<option value="${item.id}">${escape(item.name)}</option>`).join("")}</select>`,
    buttons: [
      { action: "snatch", label: maneuver.name, default: true, callback: (event, button, dialog) =>
        dialog.element.querySelector('select[name="item"]')?.value ?? null },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  const item = (picked && (picked !== "cancel")) ? target.items.get(picked) : null;
  const of = dama.find(entry => entry.item.id === item?.id);
  return item ? { itemId: item.id, itemName: item.name,
    ...(of ? { majinDama: { defeated: of.defeated, sleeping: of.sleeping && !of.defeated } } : {}) } : null;
}

/**
 * Environment Shift: "one of the following Environmental Qualities: Aflame, Bouncy, Dangerous, Electrified, Frozen, or
 * Poisonous" - and who else stands "within the Sphere AoE (centered on you)": everyone in the Encounter (or targeted,
 * outside one), the ones beside you ticked and the rest the table's. Null if backed out of.
 */
async function askShift(actor, maneuver) {
  const file = getTrait(actor.items?.get(maneuver.itemId)?.system?.unique?.libraryId ?? "");
  const QUALITIES = [].concat(file?.shiftQualities ?? []).map(String).filter(Boolean);
  const escape = Handlebars.escapeExpression;
  const pool = game.combat?.started
    ? (game.combat.combatants ?? []).map(combatant => combatant.actor)
    : Array.from(game.user.targets ?? []).map(token => token.actor);
  // On a map its Sphere says who is in it (zones.mjs): the Quality alone is asked.
  const token = zonesOpen(actor);
  const others = token ? [] : [...new Map(pool.filter(other => other && (isCharacter(other)) && (other.uuid !== actor.uuid))
    .map(other => [other.uuid, other])).values()];
  const rows = others.map(other => {
    const near = (squaresAway(actor, other) !== null) && !whyNotWithinMelee(actor, other, "");
    return `<label class="dbu-respond-option"><input type="checkbox" name="${escape(other.uuid)}" ${near ? "checked" : ""}/>
      <span class="dbu-respond-name">${escape(other.name)}</span></label>`;
  }).join("");
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${maneuver.name}` },
    content: `<label class="dbu-wager"><span>Quality</span><select name="quality">${QUALITIES.map(key =>
      `<option value="${key}">${escape(getTrait(key)?.name ?? key)}</option>`).join("")}</select></label>
      ${others.length ? `<p class="dbu-respond-hint">Who else is within its Sphere</p>${rows}` : ""}`,
    buttons: [
      { action: "shift", label: maneuver.name, default: true, callback: (event, button, dialog) => ({
        quality: dialog.element.querySelector('select[name="quality"]')?.value ?? "",
        uuids: others.filter(other => dialog.element.querySelector(`input[name="${CSS.escape(other.uuid)}"]`)?.checked)
          .map(other => other.uuid)
      }) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!chosen || (typeof chosen !== "object") || !QUALITIES.includes(chosen.quality)) return null;
  if (token) {
    chosen.uuids = actorsIn(token.parent, sphereSquares(middleSquare(token), "standard"), { rank: Number(actor.system.battlefield?.highEnvironment) || 0 })
      .filter(other => isCharacter(other) && (other.uuid !== actor.uuid)).map(other => other.uuid);
  }
  return chosen;
}

/**
 * Energy Gathering: "For each Action spent, gain a stack of Lifeforce from the planet you are on" - held to its ceiling.
 * With a Dramatic Finisher of the Genki Super Profile, the Energy Charge Maneuver offered out of sequence for it, its
 * Charges "1 less than the amount of Lifeforce stacks you gained".
 */
async function postGathering(actor, maneuver, actionsSpent) {
  const chat = await import("./chat.mjs");
  const before = Number(actor.system.resources?.lifeforce?.stacks) || 0;
  // "From the planet you are on", where one is set (planets.mjs): no more than it has left, and taken off it. Another world's with Distant Energy
  // Gatherer, asked - the ARC's to say, and to keep count of.
  const { boughtTraits } = await import("./unique.mjs");
  const planet = planetHere();
  const wanted = Math.max(1, Number(actionsSpent) || 1);
  const elsewhere = planet && boughtTraits(actor.items.get(maneuver.itemId)?.system?.unique ?? {}, getTrait).some(trait => trait.drawsElsewhere)
    && ((await chat.askPlayerChoice(actor, `${actor.name}: ${maneuver.name}`, [{ value: "here", label: `${planet.name} (${lifeforceOf(planet)} Lifeforce left)` },
      { value: "elsewhere", label: "A nearby world, as the ARC says" }])) === "elsewhere");
  await chat.setResource(actor, "lifeforce", before + ((planet && !elsewhere) ? Math.min(wanted, lifeforceOf(planet)) : wanted));
  const gained = Math.max(0, (Number(actor.system.resources?.lifeforce?.stacks) || 0) - before);
  if (planet && !elsewhere && gained) await chat.requestLifeforce(planet.id, gained);
  const left = (planet && !elsewhere) ? Math.max(0, lifeforceOf(planet) - gained) : null;
  const card = await chat.postManeuver(actor, maneuver, { note: `+${gained} Lifeforce${(left === null) ? "" : ` from ${planet.name} - ${left
    ? `${left} of ${maxLifeforce(planet)} left` : "it has none left"}`}.` });
  const genki = actor.items.some(item => (item.type === "maneuver") && (item.system.signature?.level === "dramatic")
    && (item.system.signature?.superProfile === "genki"));
  if (card && genki) await chat.offerGenkiCharge(card, actor, Math.max(0, gained - 1));
  return card;
}

/** Applied: on the Item, with what keeping it costs on top and its Sphere; the card says the Sphere. */
async function postSustain(actor, maneuver, sustaining) {
  const item = actor.items?.get(maneuver.itemId);
  await item?.update({ "system.unique.applied": true, "system.unique.upkeepKi": sustaining.extraKi,
    "system.unique.area": sustaining.area });
  // Flooding Technique: "the Battle Environment becomes Underwater" - theirs, the one they had kept to give back.
  const floods = item?.system?.unique?.floods;
  if (floods) {
    await item.update({ "system.unique.floodedFrom": actor.system.battlefield?.environment ?? "" });
    await actor.update({ "system.battlefield.environment": floods });
  }
  const { postManeuver } = await import("./chat.mjs");
  return postManeuver(actor, maneuver, { note: sustaining.area ? `${sustaining.area} Sphere.` : "" });
}

/** Repair: which Weapon or piece of Apparel. */
async function askRepair(actor) {
  // "OR a Vehicle/Battle Jacket you are adjacent to" (vehicles.mjs).
  const options = [...repairables(actor), ...vehicleRepairables(actor)];
  if (!options.length) {
    ui.notifications.warn(`${actor.name} has no Weapon, Apparel or Vehicle beside them to repair.`);
    return null;
  }
  const escape = Handlebars.escapeExpression;
  const rows = options.map((entry, index) => {
    const dc = DBUCharacterData.DIFFICULTIES[entry.craftDC];
    return `<label class="dbu-technique${entry.why ? " dbu-technique-spent" : ""}" ${entry.why ? `data-tooltip="${escape(entry.why)}"` : ""}>
      <input type="radio" name="item" value="${entry.item.id}" ${entry.why ? "disabled" : ""}/>
      <span class="dbu-technique-name">${escape(entry.item.name)}</span>
      <span class="dbu-technique-note">${dc ? `${dc.label} ${dc.tn}` : ""}${entry.why ? ` &middot; ${escape(entry.why)}` : ""}</span></label>`;
  }).join("");
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - Repair` },
    content: `<div class="dbu-technique-picker">${rows}</div>`,
    buttons: [
      { action: "confirm", label: "Repair", callback: (event, button, dialog) =>
        dialog.element.querySelector('input[name="item"]:checked')?.value ?? null },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  const entry = options.find(option => option.item.id === picked);
  return (entry && !entry.why) ? entry : null;
}

/** The Repair card: the Check it owes, at its Difficulty; the card's button mends the Item. */
/** The Ride Maneuver done: said on its card - or, a Pilot not willing to give up the controls, the Clash's card in its place. */
async function postRide(actor, maneuver, plan) {
  const { doRide } = await import("./vehicles.mjs");
  const done = await doRide(actor, maneuver, plan);
  if (typeof done !== "string") return done;
  const { postManeuver } = await import("./chat.mjs");
  return postManeuver(actor, maneuver, { note: done });
}

async function postRepair(actor, maneuver, entry) {
  const { postManeuver } = await import("./chat.mjs");
  const dc = DBUCharacterData.DIFFICULTIES[entry.craftDC];
  const skill = DBUCharacterData.SKILLS[entry.specialty]?.label ?? "Craft";
  return postManeuver(actor, maneuver, {
    note: `${actor.name} repairs ${entry.item.name}: a ${skill} Skill Check${dc
      ? ` at the ${dc.label} Difficulty - Target Number ${dc.tn}, matched or exceeded` : ""}. Roll it from the sheet and `
      + "pick that Difficulty there; the card will say whether it was met.",
    repair: { actorUuid: actor.uuid, itemId: entry.item.id, itemName: entry.item.name, kind: entry.kind,
      skill: entry.specialty, applied: false }
  });
}

async function treatAlly(actor, ally, maneuver) {
  if (!ally) {
    ui.notifications.warn(
      `${actor.name} needs an Ally to treat. Target a token first.`);
    return false;
  }

  const poisoned = (Number(ally.system.conditions?.poisoned) || 0) > 0;
  // Closed or left unanswered: healed in full - the Maneuver is paid for by now.
  const chosen = (poisoned ? await askTreatment(actor, ally) : null) ?? { cure: false };

  // Battlefield Doctor (2): a Combat Condition off them, asked - said with the healing.
  const removed = await askDoctorRemoval(actor, ally, chosen.cure ? ["poisoned"] : []);
  const healed = await healAlly(actor, ally, maneuver, chosen.cure, removed);

  // "Reduce the amount of Life Points they gain by 1/2 to remove the Combat Condition."
  if (chosen.cure && healed) {
    const { setCondition } = await import("./conditions.mjs");
    await setCondition(ally, "poisoned", 0);
  }
  return healed;
}

/**
 * "Increase their Life Points by 2d10(bT) plus your Skill Bonus in Medicine."
 *
 * Two dice per Base Tier of Power, which is how every (bT) handful of dice here is read -
 * and the Base Tier, so a Transformation does not make a doctor better at medicine.
 *
 * The Skill Bonus and not a roll of it, so an untrained Medicine still adds something: the
 * Bonus is half the governing Score plus 2 a Rank, and no Ranks leaves the half Score.
 *
 * Halved when the poison is taken off with it. Rounded down, which the entry does not say -
 * the halvings here that round up say so.
 *
 * Capped at their maximum like every other regain, and what the card reports is what
 * actually went on rather than what was rolled.
 */
async function healAlly(actor, ally, maneuver, halved, removed = "") {
  const dice = 2 * Math.max(1, actor.system.baseTierOfPower ?? 1);
  const bonus = actor.system.skills?.medicine?.bonus ?? 0;

  const roll = new Roll(`${dice}d10 + @bonus`, { bonus });
  await roll.evaluate();

  const rolled = halved ? Math.floor(roll.total / 2) : roll.total;

  const { requestActorUpdate } = await import("./chat.mjs");
  // To as high as theirs may go (Monstrous Vitality (2)'s ceiling), and never less than they have.
  const { value, max, ceiling } = ally.system.life;
  const given = Math.max(0, Math.min(ceiling ?? max, value + rolled) - value);
  if (given > 0) await requestActorUpdate(ally, { "system.life.value": value + given });

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `${maneuver.name} - ${ally.name} regains ${given} Life Point`
      + `${given === 1 ? "" : "s"}`
      + (halved ? ` (half of ${roll.total}) and is no longer Poisoned` : "")
      + (given < rolled ? " - the rest had nowhere to go" : "")
      + (removed ? `; no longer ${removed} (Battlefield Doctor)` : "")
  });

  return true;
}

/** Battlefield Doctor (2)'s exceptions: "(except Suffocating, Pinned, or Transfigured)". */
const DOCTOR_KEEPS = Object.freeze(["suffocating", "pinned", "transfigured"]);

/**
 * Battlefield Doctor (2): "When you use the Treatment Maneuver, you may remove a Combat Condition from the target (except
 * Suffocating, Pinned, or Transfigured)." Which, asked, once a Round - spent as one is taken off. Its name, or "".
 */
async function askDoctorRemoval(actor, target, gone = []) {
  if (actor.system.effects?.slots?.["treatment.removeCondition"] !== true) return "";
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "doctorRound") === round) return "";
  const { allConditions, setCondition } = await import("./conditions.mjs");
  const held = allConditions().filter(condition => condition.combatCondition && !DOCTOR_KEEPS.includes(condition.key) && !gone.includes(condition.key)
    && ((Number(target.system.conditions?.[condition.key]) || 0) > 0));
  if (!held.length) return "";
  const { askPlayerChoice } = await import("./chat.mjs");
  const picked = await askPlayerChoice(actor, `${actor.name}: Battlefield Doctor - a Combat Condition off ${target.name}`,
    [...held.map(condition => ({ value: condition.key, label: condition.name })), { value: "none", label: "None" }]);
  const condition = held.find(each => each.key === picked);
  if (!condition) return "";
  // Held where it is (a Grapple's Guard Down, a Taser's Prone): not taken off, and the use not spent.
  if ((await setCondition(target, condition.key, 0)) === false) return "";
  await actor.setFlag("dbu-ttrpg", "doctorRound", round);
  return condition.name;
}

/** The Treatment's one question, of a Poisoned Ally: heal in full, or halve it and take the poison off. Null if closed. */
async function askTreatment(actor, ally) {
  const { askPlayerChoice } = await import("./chat.mjs");
  const chosen = await askPlayerChoice(actor, `${actor.name}: Treatment - ${ally.name} is Poisoned`, [
    { value: "heal", label: "Heal in full - still Poisoned" },
    { value: "cure", label: "Half the Life Points - no longer Poisoned" }]);
  return chosen ? { cure: chosen === "cure" } : null;
}

/**
 * Whether this Character has been turned into an Item - the second Clash, not the first.
 *
 * Read off the Resource that holds it rather than off the Transfigured Combat Condition: a
 * Transfigured Character who only lost the first Clash is still in the fight, and this
 * asks about the one who is a teacup.
 */
function isAnItem(target) {
  return (Number(target?.system?.resources?.anitem?.stacks) || 0) > 0;
}

/**
 * Turn a Character who is an Item back to normal.
 *
 * Both halves come off: the Resource that stops them acting and the Transfigured Combat
 * Condition, which the same use put on them.
 *
 * And both clocks, which is the part worth doing rather than leaving. A clock that runs out
 * is announced by name whether or not the thing was still there, so one left behind by
 * something undone early says "Transfiguration ran out" at the end of the Encounter for a
 * Character who was turned back rounds ago. The clocks are kept by whoever cast it and name
 * the one who was turned, so dropping them means looking somewhere other than at the
 * target - which is what `clockOff` sweeps for.
 *
 * Whose Transfiguration it was does not matter: the entry says "a Character turned into an
 * Item", not one you turned.
 */
async function revertTransfiguration(actor, target, maneuver) {
  const { setCondition, writeOn } = await import("./conditions.mjs");
  const { setResource, postManeuver } = await import("./chat.mjs");
  const { clockOff, KINDS } = await import("./durations.mjs");

  const was = target.system.transfigured?.item || "an object";

  await setResource(target, "anitem", 0);
  await setCondition(target, "transfigured", 0);
  await clockOff(target, KINDS.RESOURCE, ["anitem"]);
  await clockOff(target, KINDS.CONDITION, ["transfigured"]);
  await writeOn(target, {
    "system.transfigured.item": "",
    "system.transfigured.byName": ""
  });

  return postManeuver(actor, maneuver, {
    note: `${target.name} was ${was}, and is back to normal. No Clash: the entry turns `
      + "them back rather than rolling for it."
  });
}

/**
 * A Maneuver, used - through a Portal where its user said so (Portal Creation's Through a portal): "Any Movement or
 * Attacking Maneuvers may treat the Squares occupied by Portals as if they were the same Square." Its Melee Range and reach
 * are not measured (`_throughPortal`, read by whyNotWithinMelee and whyNotInReach), an attack carries `portal` - no Long
 * Range - and the choice is spent once a Maneuver is made.
 */
/**
 * Fake Out's and Trick Attack's Clash cards, one a target and feature: Fake Out against each, Trick Attack against each Opponent
 * ("When you target an Opponent with this Attacking Maneuver" - an Ally aimed at is not fooled). Aimed at the attack's card where it
 * is made already (`attackMessageId`), else once it is (useManeuverOnce). What was posted, by kind and target.
 */
async function postTechniqueClashes(actor, maneuver, features, targets, { attackMessageId = "", skip = new Set() } = {}) {
  const list = [].concat(features ?? []);
  const trickSkill = maneuver.featureChoices?.["trick-attack"] || "bluff";
  const posted = [];
  const seen = new Set();
  for (const target of targets.filter(Boolean)) {
    if (seen.has(target.uuid)) continue;
    seen.add(target.uuid);
    if (list.includes("fake-out") && !skip.has(`fake-out:${target.uuid}`)) {
      const message = await postSkillClash(actor, target, { name: `${maneuver.name} (Fake Out)`, type: "instant",
        clash: { skill: "bluff", defenderSkills: ["intuition"] } },
        { techniqueClash: { kind: "fake-out", attackMessageId, applied: false } });
      if (message) posted.push({ kind: "fake-out", uuid: target.uuid, message });
    }
    if (list.includes("trick-attack") && areOpponents(target, actor) && !skip.has(`trick-attack:${target.uuid}`)) {
      const message = await postSkillClash(actor, target, { name: `${maneuver.name} (Trick Attack)`, type: "instant",
        clash: { skill: trickSkill, defenderSkills: ["intuition", "perception"] } },
        { techniqueClash: { kind: "trick-attack", attackMessageId, applied: false } });
      if (message) posted.push({ kind: "trick-attack", uuid: target.uuid, message });
    }
  }
  return posted;
}

export async function useManeuver(actor, maneuver, options = {}) {
  // Their turn's card left unanswered: what waited on it, before their first Maneuver of it.
  if (!options.outOfSequence && actor?.getFlag?.("dbu-ttrpg", "turnOwes") && (game.combat?.combatant?.actor?.uuid === actor.uuid)) {
    await (await import("./chat.mjs")).turnSettled(actor);
  }
  // Only Features targeted: "Features can be targets for any Attacking Maneuver, just like Characters can" - the Maneuver at a Feature,
  // as the sheet's button makes it (feature-tokens.mjs).
  if (!options.atFeature && !options.targetUuid && maneuver?.attacking && onlyFeaturesTargeted()) options = { ...options, atFeature: true };
  // Planet Burst (a Villainous Maneuver): a Mega Flare at every Player Character in the Combat, with PCC Energy Charges.
  if ((maneuver?.id === "planet-burst") && !options.targetUuid) {
    const { planetBurstRefused, planetBurstTargets } = await import("./villainous.mjs");
    const why = planetBurstRefused(actor);
    if (why) {
      ui.notifications.warn(why);
      return false;
    }
    const pcs = planetBurstTargets();
    if (!pcs.length) {
      ui.notifications.warn("Planet Burst: there is no Player Character in the Combat.");
      return false;
    }
    return useManeuver(actor, maneuver, { ...options, targetUuid: pcs[0].uuid,
      extraTargets: [...(options.extraTargets ?? []), ...pcs.slice(1).map(other => ({ uuid: other.uuid, name: other.name }))],
      extraCharges: (Number(options.extraCharges) || 0) + (Number(actor.system.adversaryGains?.pcc) || 1) });
  }
  // Area Wipe (a Villainous Maneuver): every other Character in the Combat its targets - Hidden or not, however far.
  if ((maneuver?.id === "area-wipe") && !options.targetUuid) {
    const { areaWipeTargets } = await import("./villainous.mjs");
    const others = areaWipeTargets(actor);
    if (!others.length) {
      ui.notifications.warn("Area Wipe: there is nobody else in the Combat.");
      return false;
    }
    return useManeuver(actor, maneuver, { ...options, targetUuid: others[0].uuid,
      extraTargets: [...(options.extraTargets ?? []), ...others.slice(1).map(other => ({ uuid: other.uuid, name: other.name }))] });
  }
  // Nameless Horde (4): "if an effect allows you to use the Basic Attack Maneuver, you may instead use the Signature Technique
  // Maneuver to use a 'Full Power' Signature Technique" - which, asked; through the Signature Technique Maneuver, its limits its own.
  if (options.outOfSequence && ((maneuver?.id ?? "") === "basic-attack") && !options.techniqueId) {
    const fullPower = Array.from(actor?.items ?? []).filter(item => (item.type === "maneuver") && item.system?.signature?.fullPower)
      .sort((a, b) => a.name.localeCompare(b.name));
    if (fullPower.length) {
      const { askPlayerChoice } = await import("./chat.mjs");
      const which = await askPlayerChoice(actor, `${actor.name}: the Basic Attack, or a 'Full Power' Signature Technique`,
        [{ value: "basic-attack", label: "Basic Attack" }, ...fullPower.map(item => ({ value: item.id, label: item.name }))]);
      if (!which) return false;
      if (which !== "basic-attack") {
        return useTechnique(actor, which, { outOfSequence: true, targetUuid: options.targetUuid ?? "", via: options.via ?? "" });
      }
    }
  }
  // Tail Proficiency (3): a Tail Attack through it alone - once an Encounter, the Simple Profile, no variant asked.
  const { tailProficiencyOnly, tailProfiles } = await import("./maneuvers.mjs");
  if (tailProficiencyOnly(actor, maneuver)) maneuver = { ...maneuver, encounterLimit: 1, tailVariant: "simple-only", ...tailProfiles("") };
  // Its Declaration stage (the user's, 2026-12-05): an attack an Instant may answer is declared in its window and its card waits - nothing
  // paid, nothing counted - till Make Attacking Maneuver opens the window again to make it (`make`).
  const declaring = declarationStaged(maneuver, options);
  // Ferocious Fighter (4): a Signature Technique while Feral - asked; not used after all, given back. Declared only: asked, kept on the
  // card and given back at once - taken as it is made, not asked again (`make.ferocious`).
  const { askFerocious, ferociousUndo } = await import("./maneuvers.mjs");
  const ferocious = await askFerocious(actor, maneuver, options.make ? Boolean(options.make.ferocious) : undefined);
  // Genetic Catalogue (2), (3): a Genetic Donor's Unique Ability, or Signature Technique - each kind once a Round.
  const { geneticOf } = await import("./genetic.mjs");
  const genetic = geneticOf(actor?.items?.get(options.techniqueId || maneuver?.itemId || ""));
  const geneticFlag = genetic ? ((genetic.kind === "technique") ? "geneticTechniqueRound" : "geneticUniqueRound") : "";
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (geneticFlag && game.combat?.started && (actor.getFlag?.("dbu-ttrpg", geneticFlag) === round)) {
    ui.notifications.warn(`${actor.name}: Genetic Catalogue - a Donor's ${(genetic.kind === "technique") ? "Signature Technique" : "Unique Ability"} already used this Combat Round.`);
    if (ferocious) await ferociousUndo(actor, ferocious);
    return false;
  }
  // Mystic Power (2): readied this Round - the Unique Ability now used, Might and Saving Throws 1(T) for it. As it is made.
  const mystic = ((maneuver?.tags ?? []).includes("uniqueAbility") && !declaring) ? await (await import("./chat.mjs")).mysticPowerOn(actor) : null;
  // A targeted Maneuver's use (the user's): what it cost, kept on its cards for the GM's Targets - Instantaneous Control.
  const { beginManeuverUse, endManeuverUse } = await import("./chat.mjs");
  // Only a Maneuver that aims at someone - a target needed, a Clash opened - not whatever token happens to be targeted.
  // Not one aimed at a Feature: no Character there to leave its reach.
  const targeted = !options.atFeature && Boolean(maneuver?.requiresTarget || maneuver?.clash || maneuver?.attacking);
  const aimed = !targeted ? [] : options.targetUuid ? [fromUuidSync(options.targetUuid)]
    : Array.from(game.user?.targets ?? []).map(token => token.actor);
  const use = beginManeuverUse(actor, maneuver, aimed.filter(Boolean),
    (geneticFlag && game.combat?.started) ? { flag: geneticFlag, round } : null);
  let used = false;
  // An attack declared in its window and then not made - refused, not affordable, put away: all it took since given back (undoDeclaration).
  const undo = {};
  try {
    used = await useManeuverThrough(actor, maneuver, { ...options, undo, declareOnly: declaring, ferocious });
  } finally {
    await endManeuverUse(use, used === true);
  }
  // Declared only: nothing of it taken - Ferocious Fighter's given back, kept on its card to be taken as it is made.
  // Handed back as such - a use that switched in its window to one declared only is declared only too, not counted where it began.
  if (used === DECLARED) {
    if (ferocious) await ferociousUndo(actor, ferocious);
    return DECLARED;
  }
  if (!used && undo.snapshot) await undoDeclaration(actor, undo.snapshot, { lifePaid: undo.lifePaid?.() ?? 0, vehiclePaid: undo.vehiclePaid?.() ?? null });
  if (ferocious && !used) await ferociousUndo(actor, ferocious);
  if (mystic && !used) await (await import("./chat.mjs")).mysticPowerBack(actor, mystic);
  if (used && geneticFlag && game.combat?.started) await actor.setFlag("dbu-ttrpg", geneticFlag, round);
  return used;
}

/** A use declared only - its Declaration card posted, nothing paid (useManeuverOnce `declareOnly`). */
export const DECLARED = "declared";

/**
 * Whether a use goes through the Declaration stage (the user's, 2026-12-05): an Attacking Maneuver used in sequence, of its own - one an
 * Instant may answer (chat.mjs isRespondable: Standard, not out of sequence) - not one an effect hands over already shaped (a Technique
 * through Exploit, a Throw's preset, Spirit Sword's, Volleyball Time's, Planet Burst's...), and not one being made from its card (`make`).
 */
export function declarationStaged(maneuver, options = {}) {
  if (!maneuver || options.make || options.outOfSequence) return false;
  if (!(maneuver.attacking || maneuver.signatureTechnique)) return false;
  if ((maneuver.type ?? "standard") !== "standard") return false;
  return !options.via && !options.presetThrown && !options.techniqueExtras && !options.atFeature && !options.spiritSword && !options.volleyball
    && !options.meteor && !options.armedAs && !options.extraCharges && !(options.extraTargets?.length) && !options.combo && !options.portal
    && !options.kiLinkTo;
}

/** Whether all a Maneuver's `[on used]` does is one verb - what it hands over: declined, there was nothing else to its use. */
export function doesOneThing(id) {
  const blocks = compileScript(String(getTrait(id)?.script ?? "")).program?.blocks ?? [];
  const used = blocks.filter(block => String(block.moment ?? "") === "on-used");
  return (used.length === 1) && (used[0].statements?.length === 1) && (used[0].statements[0].type === "call");
}

/**
 * What an attack's declaration may take, as its window closes: its maker's pools, Resources, uses, Actions and flags (the once a Round and
 * once an Encounter an effect writes there) - not their Life, which another may change meanwhile.
 */
export function declarationSnapshot(actor) {
  const system = actor?.system ?? {};
  return foundry.utils.deepClone({ ki: system.ki?.value, capacity: system.capacity?.spent, divine: system.divineKi?.value,
    stamina: system.narrativeStamina?.value, resources: system.resources ?? {}, used: system.usedManeuvers ?? [],
    uses: system.talentUses ?? {}, actions: system.actionsSpent ?? {}, states: system.states ?? {}, flags: actor?.flags?.["dbu-ttrpg"] ?? {},
    crossing: crossingBefore(actor) });
}

/**
 * What is given back written as that: not regained (Protector of the Dragon Ball, Crimson Sacrifice, High Risk Battler, Vampire, Will to Survive), not paid
 * (an Adversary's Narrative Stamina), not a Power lost.
 */
export const GIVEN_BACK = Object.freeze({ dbuKiRaw: true, dbuNoStamina: true, dbuPowerKept: true,
  dbuRegainAnyway: true, dbuHighRisk: true, dbuVampire: true, dbuForceUp: true, dbuUndone: true });

/** A use an Encounter counts as a worn piece is broken: Joint Protection's, a Doff Bonus's. */
const onBreaking = key => /^encounter:(spare|doff)\./.test(String(key));

/**
 * A snapshot (declarationSnapshot) moved on by what changed while a window of its was open, or another use was made (`during`, [before, after] of each): another's
 * doing, or given back by that use itself - so not to be given back by this one.
 */
export function snapshotSince(snapshot, during = []) {
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const out = foundry.utils.deepClone(snapshot);
  for (const [before, after] of during) {
    for (const key of Object.keys(after)) {
      if ((key === "crossing") || same(before[key], after[key])) continue;
      if (!["flags", "resources", "states"].includes(key)) {
        out[key] = foundry.utils.deepClone(after[key]);
        continue;
      }
      for (const each of new Set([...Object.keys(before[key] ?? {}), ...Object.keys(after[key] ?? {})])) {
        if (same(before[key]?.[each], after[key]?.[each])) continue;
        if (each in (after[key] ?? {})) out[key] = { ...out[key], [each]: foundry.utils.deepClone(after[key][each]) };
        else if (out[key]) delete out[key][each];
      }
    }
  }
  return out;
}

/** What Life Points paid through a Health Threshold may change besides: Reduced Momentum, the Break Value of what is worn. */
export function crossingBefore(actor) {
  return { momentum: Number(actor?.system?.momentum?.pending) || 0,
    spares: (actor?.system?.usedManeuvers ?? []).filter(onBreaking),
    // The Doff Bonus Weights give as they break.
    doff: { held: Number(actor?.system?.conditions?.["doff-bonus"]) || 0, bonus: foundry.utils.deepClone(actor?.system?.doffBonus ?? null) },
    worn: Array.from(actor?.items ?? []).filter(item => item.system?.crafted && item.system.equipped)
      .map(item => ({ _id: item.id, breakLost: Number(item.system.crafted.breakLost) || 0, layer: item.system.layer ?? "" })) };
}

/** Those Life Points given back, what was paid for not done: the Momentum and the Break Value as they were, too - said, their cards being up. */
export async function crossingBack(actor, before, used = null) {
  if (!actor || !before) return;
  const said = [], changes = {};
  if (!before.momentum && ((Number(actor.system.momentum?.pending) || 0) > 0)) {
    changes["system.momentum.pending"] = 0;
    said.push("no Reduced Momentum");
  }
  // `used`: as they were counted before an undo set them back whole.
  const spares = (used ?? actor.system.usedManeuvers ?? []).filter(key => onBreaking(key) && !before.spares.includes(key));
  if (spares.some(key => (actor.system.usedManeuvers ?? []).includes(key))) changes["system.usedManeuvers"] = actor.system.usedManeuvers.filter(key => !spares.includes(key));
  if (Object.keys(changes).length) await actor.update(changes, { dbuUndone: true });
  const items = [];
  for (const { _id, breakLost, layer } of before.worn) {
    const item = actor.items?.get(_id);
    if (!item || ((Number(item.system.crafted?.breakLost) || 0) <= breakLost)) continue;
    items.push({ _id, "system.crafted.breakLost": breakLost, "system.equipped": true, "system.layer": layer });
    said.push(`${item.name}'s Break Value back`);
  }
  if (items.length) await actor.updateEmbeddedDocuments("Item", items);
  // Weights that had come off with it: no Doff Bonus for that - or the smaller one held before.
  if (spares.some(key => String(key).startsWith("encounter:doff."))) {
    if (!before.doff.held) {
      await (await import("./conditions.mjs")).setCondition(actor, "doff-bonus", 0);
      const { clockOff, KINDS } = await import("./durations.mjs");
      await clockOff(actor, KINDS.CONDITION, ["doff-bonus"]);
    }
    if (before.doff.bonus) await actor.update({ "system.doffBonus": before.doff.bonus }, { dbuUndone: true });
  }
  if (said.length) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-settled-note">${Handlebars.escapeExpression(`${actor.name}: not made - ${said.join(", ")}.`)}</div>` });
}

/**
 * An attack declared and not made (the user's, 2026-12-04: "se cancelo, nunca se tiro, no paso nada"): what was taken since its window
 * closed given back - each thing as it was, only where it changed - and the Life Points its own effects took (`lifePaid`: Apoplectic
 * Beast's, Ferocious Assault's...), as many back. What another character spent (an Ally's Glass Combat) and a card already posted
 * (Two-Step Strike's Thrust) stay. Written as a giving back, not a regaining: nothing that answers Ki or Life regained answers it.
 */
export async function undoDeclaration(actor, snapshot, { lifePaid = 0, vehiclePaid = null } = {}) {
  if (!actor || !snapshot) return;
  // Determined for it: out of it, its clock too - left behind, the next one would not be entered (chat.mjs determinedForAttack).
  await (await import("./chat.mjs")).determinedAttackEnds(actor);
  // The Vehicle's Life Points Way of the Pilot took, as many back - to its most.
  const vehicle = vehiclePaid?.uuid ? fromUuidSync(vehiclePaid.uuid) : null;
  if (vehicle && (Number(vehiclePaid.amount) > 0)) {
    const life = Number(vehicle.system?.life?.value) || 0;
    await (await import("./chat.mjs")).requestActorUpdate(vehicle, { "system.life.value":
      Math.min(Number(vehicle.system?.life?.max) || (life + vehiclePaid.amount), life + Number(vehiclePaid.amount)) });
  }
  const now = declarationSnapshot(actor);
  const usedNow = [...(actor.system?.usedManeuvers ?? [])];
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const changes = {};
  if (!same(now.ki, snapshot.ki) && (snapshot.ki !== undefined)) changes["system.ki.value"] = snapshot.ki;
  if (!same(now.capacity, snapshot.capacity) && (snapshot.capacity !== undefined)) changes["system.capacity.spent"] = snapshot.capacity;
  if (!same(now.divine, snapshot.divine) && (snapshot.divine !== undefined)) changes["system.divineKi.value"] = snapshot.divine;
  if (!same(now.stamina, snapshot.stamina) && (snapshot.stamina !== undefined)) changes["system.narrativeStamina.value"] = snapshot.stamina;
  if (!same(now.used, snapshot.used)) changes["system.usedManeuvers"] = snapshot.used;
  // Replaced whole - a Resource gone since must come back, one gained must go (conditions.mjs replaceObject).
  const { replaceObject } = await import("./conditions.mjs");
  if (!same(now.resources, snapshot.resources)) changes["system.resources"] = replaceObject(snapshot.resources);
  // Each a SchemaField - its keys set back as they were.
  if (!same(now.uses, snapshot.uses)) changes["system.talentUses"] = snapshot.uses;
  if (!same(now.actions, snapshot.actions)) changes["system.actionsSpent"] = snapshot.actions;
  // A State entered for it (Combat Cat's Superior) left again - its sum is a flag, given back below.
  if (!same(now.states, snapshot.states)) changes["system.states"] = replaceObject(snapshot.states ?? {});
  if (lifePaid > 0) {
    const life = Number(actor.system?.life?.value) || 0;
    changes["system.life.value"] = Math.max(life, Math.min(Number(actor.system?.life?.ceiling ?? actor.system?.life?.max) || (life + lifePaid), life + lifePaid));
  }
  for (const key of new Set([...Object.keys(now.flags), ...Object.keys(snapshot.flags)])) {
    if (same(now.flags[key], snapshot.flags[key])) continue;
    // An object given back whole, not merged into what it became.
    const was = snapshot.flags[key];
    if (key in snapshot.flags) changes[`flags.dbu-ttrpg.${key}`] = (was && (typeof was === "object") && !Array.isArray(was)) ? replaceObject(was) : was;
    else changes[`flags.dbu-ttrpg.-=${key}`] = null;
  }
  if (Object.keys(changes).length) await actor.update(changes, { ...GIVEN_BACK });
  // And what those Life Points did going down through a Health Threshold.
  if (lifePaid > 0) await crossingBack(actor, snapshot.crossing, usedNow);
}

/**
 * What drawing a Weapon, or putting one away, left for a Maneuver - Quick Draw's and the Sheath/Holster's (`spent`, taken as it is used) -
 * and a Technique Hermit, Active, with the Signature Technique chosen for it: "double the benefits from Mentor Buddy for the duration of
 * that Attacking Maneuver" - its Combat Rolls' 1(bT) again. Rows of its Modifiers.
 */
function drawnRows(actor, maneuver, weaponId = "", attacking = true) {
  const drawn = drawnBonuses(actor.items.contents, { attacking,
    weaponId, round: game.combat?.started ? (game.combat.round ?? 0) : 0 });
  const hermit = activeBuddies(actor.items.contents).find(each => (buddyHeader(each, getTrait, "hermit") === true)
    && each.system.buddy?.technique && (each.system.buddy.technique === maneuver.itemId));
  if (attacking && hermit) {
    drawn.rows.push({ id: "technique-hermit", name: hermit.name, strikePerTier: 0, woundPerTier: 0,
      strikePerBaseTier: 1, woundPerBaseTier: 1, damageCategoryShift: 0, note: "", atApparel: false,
      atWeapon: null });
  }
  return drawn;
}

/**
 * A character to rehearse a declaration on (the attack window's preliminary Strike and Wound): reads as they are, writes nothing - its
 * flags, Resources, pools and Items left as they were.
 */
function rehearsalActor(actor) {
  const quiet = async () => actor;
  const none = async () => [];
  // `dbuRehearsal`: what would reach past it - a Moment answered (chat.mjs answerFor), Life Points lost and said (reduceLifePoints), a State
  // entered (moments-runtime.mjs enterState) - not done.
  return Object.create(actor, { setFlag: { value: quiet }, unsetFlag: { value: quiet }, update: { value: quiet },
    updateEmbeddedDocuments: { value: none }, createEmbeddedDocuments: { value: none }, deleteEmbeddedDocuments: { value: none },
    isOwner: { value: true }, dbuRehearsal: { value: true } });
}

/**
 * An attack's declaration rehearsed with what its window answered (the user's, 2026-12-04: "cualquier cambio en los efectos no cambia el
 * strike y wound preliminares"; "fijate mas"): what useManeuverOnce does to it once declared, in its order - God Strike's Profile, an
 * Assault Buddy's and High-Tech's Damage Attribute, Elemental Blade, the declaration's questions (declarationAsks), the Super Profiles
 * its Options picked (Karmic Assault, Neko Mimicry, Unique Technique, Glass, Time, the granted one), Genki's, a Signature's own fields
 * (askTechniqueDeclaration, `preset`), Giga Flare's and Super Combination's Actions, Employed for Skill, the Damage Attribute picked, a
 * Favored Element's or an Evil Technique's, Burrowed Strike, Revenge Bomber, the Modifier Maneuvers ticked and the Weapon armed with them,
 * Burst Fire, a Profile's lent Weapon Category, Weapon Arts, the Areas and Magnitudes bought, Mighty Magic, Critical Point - each on a
 * character that writes nothing (rehearsalActor), no window opened (`dry`, declareQuestion). The attack as it would stand, and the
 * Maneuver as it would be made (its Super Profile, an Ultimate). Not here: what answers its declaration (answerDeclare, declare-maneuver
 * - its scripts may reach others), Two-Step Strike's Thrust (an attack of its own), Energy Control (no roll of it).
 */
export async function rehearseDeclaration(actor, maneuver, draft, state, target, { thrown = null, spiritSword = null } = {}) {
  const dryActor = rehearsalActor(actor);
  const { probe, ...rest } = draft;
  const multi = state.multi ?? {};
  let declared = { ...rest, dry: true, windowPicks: { asked: state.answers ?? {}, technique: state.technique, multi } };
  // What the declaration collects with it: the Finisher stacks Finish Sign converts, Favored Technique's Energy Charge - read, not spent.
  let collected = 0;
  const M = await import("./maneuvers.mjs");
  const kept = (found, before) => (found?.declared ? found : before);
  try {
    if (maneuver.appliedProfiles?.length) declared = { ...declared, appliedProfiles: [...maneuver.appliedProfiles] };
    // What is thrown: its Area and recorded Damage Attribute (a Grenade's), a Throwing Weapon's Category and Qualities.
    if (thrown) {
      declared = { ...declared, thrown, ...(thrown.area ? { area: thrown.area } : {}),
        ...(thrown.damageAttribute ? { damageAttribute: thrown.damageAttribute } : {}) };
      const item = thrown.throwing ? actor.items.get(thrown.itemId) : null;
      if (item) declared = { ...declared, weapon: thrownWeaponAttack(armedWith(actor, item, declared, [], target)) };
    }
    if (maneuver.buddyAttack) declared = { ...declared, damageAttribute: { label: maneuver.buddyAttack.label, value: maneuver.buddyAttack.value } };
    // Spirit Sword's blade; a Pilot's Vehicle Weapon, its Output for the Damage Attribute, Way of the Pilot.
    if (spiritSword) {
      const lent = borrowedCategory(spiritSword.category, actor, { profile: declared.profile, kiWager: declared.kiWager ?? 0,
        target, area: spiritSword.area ? { shape: spiritSword.area } : (PROFILES[declared.profile]?.area ?? null),
        sizes: Object.keys(DBUCharacterData.SIZES), getTrait, source: spiritSword.name });
      declared = { ...declared,
        ...(lent ? { weapon: { ...lent, meleeRange: (Number(lent.meleeRange) || 0) + (Number(spiritSword.reach) || 0) } } : {}),
        ...(spiritSword.area ? { area: { shape: spiritSword.area } } : {}) };
    }
    else if (pilotedBy(actor)) {
      const vehicle = pilotedBy(actor);
      if (declared.profile !== "blitz") {
        const offered = vehicleWeaponsFor(vehicle, declared.foundation, declared.profile);
        const pickedId = (offered.length === 1) ? offered[0].id : (offered.length ? await askVehicleWeapon(dryActor, vehicle, declared, offered) : "");
        const item = offered.find(each => each.id === pickedId);
        if (item) {
          declared = { ...declared, weapon: { ...armedWith(actor, item, declared, [], target), vehicleWeapon: true } };
          const blaster = bigBlasterFor(vehicle, item);
          if (blaster) declared = { ...declared, area: blaster.area };
        }
      }
      declared = { ...declared, piloting: pilotingOf(vehicle),
        damageAttribute: { label: `${vehicle.name}'s Output`, value: Number(vehicle.system.output) || 0 } };
      declared = await askWayOfThePilot(dryActor, vehicle, declared, target);
    }
    if (declared.weapon?.scholarshipDamage) {
      declared = { ...declared, damageAttribute: { label: "Scholarship Modifier", value: actor.system.attributes?.scholarship?.mod ?? 0 } };
    }
    ({ maneuver, declared } = kept(await elementalBlade(dryActor, maneuver, declared, ["own", "blade"].includes(state.blade) ? state.blade : "own"),
      { maneuver, declared }));
    declared = (await declarationAsks(dryActor, maneuver, declared, target)) ?? declared;
    // The Super Profiles its Options picked - where none was drawn, none.
    ({ maneuver, declared } = kept(await karmicAssault(dryActor, maneuver, declared, multi.karmic ?? null), { maneuver, declared }));
    ({ maneuver, declared } = kept(await mimicryMultiProfile(dryActor, maneuver, declared, multi.mimicry ?? ""), { maneuver, declared }));
    ({ maneuver, declared } = kept(await uniqueTechniqueMulti(dryActor, maneuver, declared, multi.unique ?? "no"), { maneuver, declared }));
    ({ maneuver, declared } = kept(await glassFocusMulti(dryActor, maneuver, declared, multi.glass ?? "no"), { maneuver, declared }));
    ({ maneuver, declared } = kept(await timeProfileMulti(dryActor, maneuver, declared, multi.time ?? false), { maneuver, declared }));
    ({ maneuver, declared } = kept(await timeProfileMulti(dryActor, maneuver, declared, multi.barrierBlow ?? false, "barrierBlow"), { maneuver, declared }));
    ({ maneuver, declared } = kept(await grantedSuperProfile(dryActor, maneuver, declared, multi.granted ?? "no"), { maneuver, declared }));
    const charging = actor.system.charging;
    const genki = ((charging?.maneuverId === maneuver.itemId) && (maneuver.superProfile === "genki")) ? (Number(charging.bonusWager) || 0) : 0;
    if (genki) declared = { ...declared, freeWager: genki };
    const lifeforce = (maneuver.superProfile === "genki") ? (Number(actor.system.resources?.lifeforce?.stacks) || 0) : 0;
    if (lifeforce) declared = { ...declared, genkiLifeforce: lifeforce };
    if (maneuver.signature && !maneuver.signatureTechnique) {
      if (state.technique) {
        const asked = await askTechniqueDeclaration(dryActor, maneuver, declared, target, { preset: state.technique });
        if (asked) declared = { ...declared, ...asked };
      }
      if (["giga-flare", "super-combination"].includes(declared.karmicAssault)) {
        const giga = declared.karmicAssault === "giga-flare";
        const extra = Math.max(0, Math.min(giga ? 2 : Infinity, Number(multi.karmic?.extra) || 0));
        if (extra) declared = { ...declared, [giga ? "gigaFlare" : "superCombination"]: extra };
      }
      const trimmed = await M.askEmployedSkill(dryActor, declared);
      if (trimmed) {
        declared = trimmed.declared;
        if (trimmed.kiPerTier) maneuver = { ...maneuver, kiCostPerTier: (Number(maneuver.kiCostPerTier) || 0) + trimmed.kiPerTier };
      }
    }
    const offers = damageAttributeChoices(actor, maneuver, declared);
    if (offers.length) {
      const chosen = await askDamageAttribute(dryActor, declared.foundation, offers, declared);
      if (chosen) declared = { ...declared, damageAttribute: chosen };
    }
    declared = M.favoredDamage(actor, declared);
    if (maneuver.noWager) declared = { ...declared, kiWager: 0 };
    if (maneuver.forcedHit) declared = { ...declared, autoHit: true };
    declared = M.givenTechniqueAttribute(actor, declared, maneuver);
    declared = await M.askBurrowedDiminishing(dryActor, declared);
    declared = await M.askRevengeBomber(dryActor, declared);
    // A Technique's Area, what its features build, and Pinpoint Precision's Called Shot - what the Modifiers below may be, and the Areas
    // bought build on.
    if (maneuver.signature && !maneuver.signatureTechnique) {
      const built = buildArea({ profiles: [declared.profile, maneuver.secondProfile].filter(Boolean), features: declared.advantages ?? [],
        choices: maneuver.featureChoices ?? {}, weaponSteps: Number(declared.weapon?.magnitude) || 0, superProfile: maneuver.superProfile ?? "" }).area;
      const pinpoint = (declared.advantages ?? []).includes("pinpoint-precision") && !(declared.advantages ?? []).includes("concentrated-strike")
        && built && (magnitudeIndex(built) <= MAGNITUDES.indexOf("standard")) && ((1 + (declared.extraTargets?.length ?? 0)) === 1);
      maneuver = { ...maneuver, area: built, pinpointCalledShot: Boolean(pinpoint) };
    }
    // The Modifier Maneuvers ticked (Called Shot's, Feint's...), and the Weapon armed again with them - Precision's - and Burst Fire.
    const taken = Array.isArray(state.modifiers) ? ((await askModifiers(actor, maneuver, target, state.modifiers)) ?? []) : [];
    const chosen = (declared.weapon && state.weapon) ? await askWeapon(actor, declared, state.weapon, maneuver) : null;
    const weaponItem = chosen?.item ?? null;
    let burst = 0;
    if (weaponItem) {
      declared = { ...declared, weapon: armedWith(actor, weaponItem, declared, taken, target, chosen.form ?? null) };
      if (declared.weapon.burstFire) {
        burst = Number(await askBurstFire(dryActor, maneuver, undefined, declared.weapon.name, declared)) || 0;
        if (burst) declared = { ...declared, weapon: { ...declared.weapon, energyCharges: (declared.weapon.energyCharges ?? 0) + burst } };
      }
    }
    const lends = PROFILES[declared.profile]?.borrowsCategory;
    if (lends) {
      const lent = borrowedCategory(lends, actor, { profile: declared.profile, kiWager: declared.kiWager ?? 0, target,
        area: declared.area ?? PROFILES[declared.profile]?.area ?? null, sizes: Object.keys(DBUCharacterData.SIZES), getTrait,
        source: PROFILES[declared.profile].label });
      const takeLent = !(weaponItem && declared.weapon?.category && (declared.weapon.category !== lends))
        || ((await M.declareWait(dryActor, declared, "weaponCategory", { window: { title: "Weapon Category" }, content: "", buttons: [] },
          { none: "weapon", place: "options" })) === "lent");
      if (takeLent) {
        const own = weaponItem ? armedWith(actor, weaponItem, declared, taken, target,
          { ...(chosen.form ?? activeForm(weaponItem.system.crafted)), category: "" }) : null;
        declared = { ...declared, weapon: withBorrowed(own && { ...own, energyCharges: (own.energyCharges ?? 0) + burst }, lent) };
      }
    }
    declared = await askWeaponArts(dryActor, maneuver, declared, target);
    if ((String(declared.profile ?? "") === "sweeping") && actor.getFlag?.("dbu-ttrpg", "spinning")?.massive) {
      const area = declared.area ?? PROFILES.sweeping?.area ?? null;
      if (area) declared = { ...declared, area: { ...area, magnitudeSteps: (Number(area.magnitudeSteps) || 0) + 1 } };
    }
    const area = declared.area ?? PROFILES[declared.profile]?.area ?? null;
    if (declared.weapon && area && declared.weapon.magnitude) {
      declared = { ...declared, area: { ...area, magnitudeSteps: (Number(area.magnitudeSteps) || 0) + declared.weapon.magnitude } };
    }
    if (maneuver.attacking) {
      declared = await M.askBoughtAreas(dryActor, maneuver, declared, { target });
      ({ maneuver, declared } = kept(await magicSuperProfile(dryActor, maneuver, declared), { maneuver, declared }));
    }
    // Revenge Bomber's Life Points to 0, on the Ki Wager.
    if (declared.finalChanceLife) declared = { ...declared, kiWager: (Number(declared.kiWager) || 0) + declared.finalChanceLife };
    // Critical Point (2): thrown in the Round its Energy Charge was primed.
    const fromCharge = Boolean(maneuver.itemId && (maneuver.itemId === charging?.maneuverId));
    if (fromCharge && (actor.getFlag?.("dbu-ttrpg", "criticalPointRound") === `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`)) {
      declared = { ...declared, primed: true };
    }
    // Finish Sign's Finisher stacks, Favored Technique's Energy Charge.
    const finishing = maneuver.signature && maneuver.itemId && Array.from(actor.items ?? []).some(each => (each.type === "maneuver")
      && each.system?.unique?.finishSign && (each.system.unique.finishTechnique === maneuver.itemId));
    if (finishing) collected += Number(actor.system.resources?.finisher?.stacks) || 0;
    // God Finisher "is considered the Signature Technique Maneuver for any effects".
    if (((maneuver.id === "signature-technique") || maneuver.godFinisher) && !declared.flexibleProfile && (actor.system.effects?.slots?.["favored.technique"] === true)
      && favoredOf(actor, maneuver.itemId)) collected += 1;
    declared = { ...declared, modifiers: [...appliedModifiers(taken), ...drawnRows(actor, maneuver, weaponItem?.id ?? "").rows],
      modifierKi: taken.reduce((sum, entry) => sum + (Number(entry?.ki) || 0), 0) };
    // What answers its declaration (declare-maneuver) - Crimson Sacrifice's, God of Judgment's... - read as Slots, nothing run.
    if (maneuver.attacking) {
      const glass = [declared.profile, declared.secondProfile, maneuver.secondProfile, ...(declared.appliedProfiles ?? [])].includes("glass");
      const advantages = [...(declared.advantages ?? []), ...(declared.energyHoming ? ["homing"] : [])];
      const answered = (await import("./chat.mjs")).declarationMomentPreview(actor, { maneuver, targets: target ? [target] : [],
        attackingManeuver: true, kiWager: Number(declared.kiWager) || 0, divinePaid: declared.costPool === "dkp",
        favoredProfile: M.favoredElement(actor, declared.profile), profiles: profilesOf(maneuver, declared), advantages, ...(glass ? { glass: true } : {}),
        ...(declared.earthlingCharge ? { chargedBy: declared.earthlingCharge } : {}),
        ...(declared.glassForced ? { glassForced: true } : {}) }, { answers: state.answers ?? {}, glassForced: Boolean(declared.glassForced) });
      const { charges: momentCharges = 0, areaSlots = null, ...onIt } = answered;
      collected += momentCharges;
      declared = profileAreaGrown({ ...declared, ...onIt }, areaSlots, profilesOf(maneuver, declared));
    }
  }
  catch (err) {
    console.warn("DBU TTRPG | the attack window's Strike and Wound, its effects", err);
  }
  return { maneuver, declared, collected };
}

/** "Increase the Magnitude of any AoE you gain through the effects of a Profile" (`area.size`): where one of its Profiles gives it one. */
export function profileAreaGrown(declared, slots, profiles) {
  const steps = Math.max(0, applySlot(slots, "area.size", 0));
  if (!steps || !(profiles ?? []).some(id => PROFILES[id]?.area)) return declared;
  return { ...declared, boughtMagnitude: (Number(declared.boughtMagnitude) || 0) + steps };
}

/**
 * A Maneuver declared for certain: what answers it (the declare-maneuver Moment) - its Triggered effects asked, or ticked in the attack window -
 * and what that puts on the attack. One for a Maneuver in its sequence and an attack out of it (chat.mjs takeOffer), so that neither leaves
 * out what the other has. { declared, declaring, momentCharges, poolsBefore }.
 */
export async function declarationTaken(actor, maneuver, targetActor, declared, { actionsSpent = 1, holding = false } = {}) {
  // What answers it offered in a window first - God of Judgment's (chat.mjs answerDeclare).
  // Whether it is of the Glass Profile, its own or applied (askGlassApply) - Glass Genes' (`glassAttack`).
  const glassDeclared = Boolean(declared) && [declared.profile, declared.secondProfile, maneuver.secondProfile,
    ...(declared.appliedProfiles ?? [])].includes("glass");
  // An attack's Ki Wager, and that it is one (Limitless's, Full Power's "an Attacking Maneuver that has a Ki Wager ...").
  const wagerContext = declared ? { attackingManeuver: true, kiWager: Number(declared.kiWager) || 0,
    // Its Ki Point Cost paid in Divine Ki Points (not a Ki Wager in them alone), of a Favored Element - True God of an Element (5)'s.
    divinePaid: (await import("./maneuvers.mjs")).divineCostPaid(declared),
    favoredProfile: (await import("./maneuvers.mjs")).favoredElement(actor, declared.profile),
    // Every Profile it is of (`ofProfile`, `profileChosenBy`).
    profiles: profilesOf(maneuver, declared),
    // Stacks its window put on it already, lost once it is over (Overwhelming Assault (2), Last Resource (3)): not there to spend again (stacksFree).
    ...(declared.overwhelm?.spent ? { declaredStacks: { overwhelm: declared.overwhelm.spent } } : {}),
    // Whose Energy Charge its window put on it (`chargedThrough`).
    ...(declared.earthlingCharge ? { chargedBy: declared.earthlingCharge } : {}) } : {};
  // The Advantages on it as declared - those this use added in its window, and Energy Control's Homing (advantageRanksAtLeast).
  const declaredAdvantages = declared ? [...(declared.advantages ?? []), ...(declared.energyHoming ? ["homing"] : [])] : null;
  await (await import("./chat.mjs")).answerDeclare(actor, { maneuver, targets: targetActor ? [targetActor] : [], ...wagerContext,
    // Its Triggered effects ticked in the attack window (the user's, 2026-12-03).
    ...(declared?.windowPicks?.asked ? { answers: declared.windowPicks.asked } : {}),
    ...(declaredAdvantages ? { advantages: declaredAdvantages } : {}),
    ...(glassDeclared ? { glass: true } : {}), ...(declared?.glassForced ? { glassForced: true } : {}) });
  // What its effects give back is said on its own card, each source on hover (chat.mjs gainsHtml) - not on cards of their own.
  const poolsBefore = { life: Number(actor.system.life?.value) || 0, ki: Number(actor.system.ki?.value) || 0, crossing: crossingBefore(actor) };
  // The Maneuvers it offers out of sequence (offerOneOf) wait for its own card, made once it is done (`holding`: useManeuver puts them on it) - Rampaging Assault (4)'s Throw.
  let declaring = null;
  const held = holding ? (await import("./effects/moments-runtime.mjs")).withOffersHeld : async run => { await run(); return []; };
  const offered = await held(async () => { declaring = await fireMoment(actor, "declare-maneuver", {
    maneuver,
    // What it was given, where it asked - Combat Recovery's Actions (`actionsSpent`).
    actionsSpent,
    targets: targetActor ? [targetActor] : [],
    ...wagerContext,
    // Automatic ones read them too - Refined Control (5)'s Wound with what the window added.
    ...(declaredAdvantages ? { advantages: declaredAdvantages } : {}),
    ...(glassDeclared ? { glass: true } : {}), ...(declared?.glassForced ? { glassForced: true } : {})
  }, { quiet: true }); });
  // What answering it put on the attack - God of Judgment's Energy Charge - within the Profile's ceiling, as any Charge.
  // Biological Weapon (4): ticked - Adaptation Points spent, asked; half as many Energy Charges.
  const bioCharges = (declared && (declaring?.slots?.["bioWeapon.charges"] === true))
    ? await (await import("./chat.mjs")).bioWeaponCharges(actor, declared.windowPicks?.asked?.bioWeapon) : 0;
  // Saiyans Are a True Warrior Race (7): ticked - how many Energy Charges for stacks of Battle Born, asked (chat.mjs battleBornCharges).
  const bornCharges = (declared && declaring?.slots?.["battleBornCharges.per"])
    ? await (await import("./chat.mjs")).battleBornCharges(actor, declaring.slots, declared.windowPicks?.asked) : 0;
  // Energy Charges for Counter Actions, up to so many (`counterCharges.max`): ticked - how many, asked (chat.mjs counterCharges).
  const counterPaid = (declared && declaring?.slots?.["counterCharges.max"])
    ? await (await import("./chat.mjs")).counterCharges(actor, declaring.slots, declared.windowPicks?.asked?.counterCharges) : 0;
  // For stacks of a Resource, up to so many (`stackCharges.<resource>` - Powerful Love (3)): ticked - how many, asked (chat.mjs stackCharges).
  const stackPaid = (declared && Object.keys(declaring?.slots ?? {}).some(key => key.startsWith("stackCharges.")))
    ? await (await import("./chat.mjs")).stackCharges(actor, declaring.slots, declared.windowPicks?.asked) : 0;
  // Genetic Focus: Glass (4): Glass Genes (5)'s Energy Charge, its 2 Adaptation Points paid as it was applied.
  const momentCharges = declared ? Math.max(0, Number(declaring?.slots?.["attack.energyCharges"]?.add) || 0) + counterPaid + bioCharges + bornCharges + stackPaid
    + (declared.glassForced ? 1 : 0) : 0;
  // Law-Defying Battle (5): "enter the Determined State for the duration of that Attacking Maneuver" - it hits automatically; no turn lost.
  if (declared && ((declaring?.slots?.["attack.determined"] === true) || maneuver.determinedFor)) declared = { ...declared, autoHit: true, determinedNow: true };
  // The State itself with it - its ignored penalties, and what reads it (Frenzied Assault (1)) - till the attack is done (chat.mjs attackDurationEnds).
  if (declared?.determinedNow && !actor.dbuRehearsal) await (await import("./chat.mjs")).determinedForAttack(actor);
  // Godly Training (2): its Divine Ki Points on its Wound (chat.mjs divineWoundParts).
  if (declared && (declaring?.slots?.["attack.divineWound"] === true)) declared = { ...declared, divineWound: true };
  // A Damage Category more for this attack alone, or Wound where it is Lethal already (chat.mjs momentCategoryOf).
  if (declared) {
    const momentCategory = (await import("./chat.mjs")).momentCategoryOf(declaring?.slots);
    if (momentCategory) declared = { ...declared, momentCategory };
    declared = profileAreaGrown(declared, declaring?.slots, profilesOf(maneuver, declared));
  }
  // Crimson Sacrifice (5): dice on its Strike and Wound, and Wound, for this attack alone.
  if (declared && maneuver.attacking) {
    const dice = key => (declaring?.slots?.[key] ?? []).map(die => ({ formula: die.formula, source: die.source ?? "" })).filter(die => die.formula);
    const strikeDice = dice("attack.strikeDice");
    const woundDice = dice("attack.woundDice");
    const woundAdd = Number(declaring?.slots?.["attack.woundAdd"]?.add) || 0;
    if (strikeDice.length || woundDice.length) declared = { ...declared, momentDice: { strike: strikeDice, wound: woundDice } };
    if (woundAdd) declared = { ...declared, momentWound: { value: woundAdd, source: (declaring.slots["attack.woundAdd"].parts ?? [])
      .map(part => part.source).find(Boolean) ?? "" } };
    declared = await (await import("./chat.mjs")).declaredExtras(actor, declared, declaring?.slots);
    const strikeAdd = Number(declaring?.slots?.["attack.strikeAdd"]?.add) || 0;
    if (strikeAdd) declared = { ...declared, momentStrike: { value: strikeAdd, source: (declaring.slots["attack.strikeAdd"].parts ?? [])
      .map(part => part.source).find(Boolean) ?? "" } };
    // Blue Flame of Power (4): half the Divine Ki Points wagered on its Wound Roll (chat.mjs halfWagerParts).
    if (declaring?.slots?.["attack.halfDivineWager"] === true) declared = { ...declared, halfDivineWager: true };
    // Blazing God (2): a Ki Wager as large as its Ki Point Cost, not paid for - the unpaid Ki Wager postAttack adds to it (`freeWager`, as
    // Genki's), and apart (`wagerUnpaid`) for what reads Ki spent on it or Divine Ki wagered (chat.mjs halfWagerParts, divineWoundParts).
    if (declaring?.slots?.["attack.freeWager"] === true) {
      const free = Math.max(0, maneuverKiCost(maneuver, { ...declared, kiWager: 0 }, actor));
      if (free) declared = { ...declared, freeWager: (Number(declared.freeWager) || 0) + free, wagerUnpaid: (Number(declared.wagerUnpaid) || 0) + free };
    }
  }

  return { declared, declaring, momentCharges, poolsBefore, offered };
}

/** Every Profile an attack is of as it is declared: its own, a Multi-Profile's second, those applied to it. */
function profilesOf(maneuver, declared) {
  return [declared?.profile, declared?.secondProfile, maneuver?.secondProfile, ...(declared?.appliedProfiles ?? [])].filter(Boolean);
}

/**
 * Why a Maneuver whose file says when it may be used (`usableWhen: <a condition of the effects language>`) cannot be now - its
 * `usableSaid`, or the condition itself - or "".
 */
export function whyNotUsable(actor, maneuver) {
  const trait = getTrait(actor?.items?.get?.(maneuver?.itemId ?? "")?.system?.unique?.libraryId || maneuver?.id || "");
  const when = String(trait?.usableWhen ?? "").trim();
  if (!when) return "";
  const { program, errors } = compileScript(`[passive]\nrequires ${when};\nsoakValue += 0;\n`);
  const requires = errors?.length ? null : program.blocks?.[0]?.requires;
  if (!requires || evaluateCondition(requires, { data: actor.system, context: {}, errors: [] })) return "";
  return `${maneuver.name} - ${trait.usableSaid ?? `only while ${when}`}`;
}

async function useManeuverThrough(actor, maneuver, options = {}) {
  if (!actor?.getFlag?.("dbu-ttrpg", "throughPortal")) return useManeuverOnce(actor, maneuver, options);
  actor._throughPortal = true;
  try {
    const used = await useManeuverOnce(actor, maneuver, { ...options, portal: true });
    if (used === true) await actor.unsetFlag("dbu-ttrpg", "throughPortal");
    return used;
  }
  finally {
    delete actor._throughPortal;
  }
}

async function useManeuverOnce(actor, maneuver, { atFeature = false, techniqueId = "", via = "",
                                                    outOfSequence = false, targetUuid = "",
                                                    presetThrown = null, volleyball = null, meteor = "",
                                                    portal = false, combo = false, spiritSword = null,
                                                    extraTargets = [], armedAs = "", extraCharges = 0,
                                                    kiLinkTo = "", techniqueExtras = null, undo = null,
                                                    declareOnly = false, make = null, ferocious = false, exploit = null } = {}) {
  if (!actor || !maneuver) return false;
  // The Maneuver used, as it was handed over - what its Declaration card makes again (the Signature Technique Maneuver, not the Technique).
  const originalItemId = maneuver.itemId ?? "";
  const originalId = maneuver.id ?? "";
  // Expert Pilot (4): "[1/Round]: Use the Ride Maneuver as an Instant Maneuver" - asked first, as it changes what it is (vehicles.mjs).
  if (maneuver.id === "ride") maneuver = await rideAsInstant(actor, maneuver);
  // Its /Round and /Encounter uses as they were - Instantaneous Control's Cancel takes off what making it added.
  const usesBefore = { used: [...(actor.system.usedManeuvers ?? [])], round: [...(actor.system.talentUses?.round ?? [])],
    encounter: [...(actor.system.talentUses?.encounter ?? [])] };
  // A Maneuver of your own in sequence: a Counter Maneuver used before has run its course - as it is made, not as it is only declared.
  if (!outOfSequence && !declareOnly) await (await import("./chat.mjs")).endCounterBoost(actor);
  // Time Freeze: no Out-of-Sequence Maneuver in a Frozen Turn - your own, or another's but a Surge.
  if (outOfSequence && (frozenTurnOf(actor) || (frozenBy(actor) && !maneuver.surge))) {
    ui.notifications.warn("Time is frozen: no Out-of-Sequence Maneuvers.");
    return false;
  }
  // Used out of sequence - Manage's toggle, an offer: carried on the Maneuver itself, so whichever card it is posted on says so, not
  // "Standard" (the user's report, 2026-11-29: only the attack card was told).
  if (outOfSequence) maneuver = { ...maneuver, usedOutOfSequence: true };
  // What offers Ascended Signature on this use - the Technique's own, Violent Monster's, Legacy of the Scholars' - known as the Technique is
  // picked; asked in the attack window's Options (askAscension).
  let ascendOffer = null;
  // Two-Step Strike's Thrust, where it may be made first (askTwoStep).
  let twoStepThrust = null;

  // "Applied onto other Maneuvers you are doing", so there is no using one on its own.
  // The sheet does not offer it either, and this is the same refusal said where the rule
  // is rather than only where the button is.
  if (maneuver.type === "modifier") {
    ui.notifications.warn(
      `${maneuver.name} is a Modifier Maneuver. It is applied to another Maneuver as you `
      + "use that one, not played on its own.");
    return false;
  }

  // United Attack joins somebody else's attack, so it is played from that attack's card.
  if (maneuver.united) {
    ui.notifications.warn(`${maneuver.name} is played from an Ally's attack card, with its Instant Maneuver button.`);
    return false;
  }
  // A Counter Unique Ability answers an attack aimed at you - the Afterimage Technique - so it is played from
  // that attack's Respond, never from the sheet or the hotbar. But one that answers another's Maneuver, whoever that is aimed at: from the
  // sheet, it finds the one waiting to be answered itself (Time Reversion).
  if ((maneuver.type === "counter") && (maneuver.tags ?? []).includes("uniqueAbility") && !maneuver.answersAny) {
    ui.notifications.warn(`${maneuver.name} is a Counter Maneuver: use Declare Defense on the card of the attack aimed at you.`);
    return false;
  }
  // The Duel answers an attack aimed at you, so it is played from that attack's Respond.
  if (maneuver.duel) {
    ui.notifications.warn(`${maneuver.name} answers an attack aimed at you: use Declare Defense on that attack's card.`);
    return false;
  }
  // Duel Escape answers a Duel begun against your attack, from that attack's card.
  if (maneuver.duelEscape) {
    ui.notifications.warn(`${maneuver.name} is played from your attack's card, when a Duel is begun against it.`);
    return false;
  }

  // The sheet does not offer these, but a stale render should not be a way past the
  // rules either. One used out of sequence is not played as an Instant - it is recorded as an Out-of-Sequence Maneuver - so an Instant just
  // before does not hold it (Relax to Recover (3)'s Surge after its Instant Revert).
  if ((maneuver.type === "instant") && !outOfSequence) {
    const blocked = whyNotAnotherInstant(actor);
    if (blocked) {
      ui.notifications.warn(`${actor.name}: ${blocked}`);
      return false;
    }
  }

  // The Throw's once a Round is three with a Multi-Storage Weapon to throw - three in all, by the
  // table's ruling - so a spent Throw is refused here only when there is none; what is thrown is
  // held to its own count once it is chosen.
  const copiesLeft = maneuver.throws && throwsCopies(actor.items.contents, getTrait)
    && (throwsThisRound(actor, maneuver) < MULTI_STORAGE_THROWS);
  // The Signature Technique Maneuver's own [1/Round] is judged once the Technique is picked: Low
  // Stakes Attack "does not count towards your uses of the Signature Technique Maneuver".
  const doorSpent = maneuver.signatureTechnique && (maneuverUsesLeft(actor, maneuver) <= 0);
  if ((maneuverUsesLeft(actor, maneuver) <= 0) && !copiesLeft && !maneuver.signatureTechnique) {
    ui.notifications.warn(`${actor.name} has no uses of ${maneuver.name} left.`);
    return false;
  }
  // Maneuvers of Minions: a Non-Minion one, and a Duplicate's Empower.
  const notForMinions = whyNotMinionManeuver(actor, maneuver);
  if (notForMinions) {
    ui.notifications.warn(notForMinions);
    return false;
  }
  // Weapon Shift: what a Weapon cannot use.
  const notAsWeapon = whyNotWeaponShape(actor, maneuver);
  if (notAsWeapon) {
    ui.notifications.warn(notAsWeapon);
    return false;
  }
  // Angel's Unique Rule: no Duplicate of an Angel - of the user here; Copy Clone's target once it is known, below.
  const { whyNoAngelDuplicate } = await import("./maneuvers.mjs");
  const { cannotBeMinion } = await import("./races.mjs");
  const angelDuplicate = whyNoAngelDuplicate(actor, maneuver, null, cannotBeMinion);
  if (angelDuplicate) {
    ui.notifications.warn(angelDuplicate);
    return false;
  }
  // Limited Control: one that makes Minions, with no room for another.
  const noRoom = whyNoMinionRoom(actor, maneuver);
  if (noRoom) {
    ui.notifications.warn(noRoom);
    return false;
  }
  // Combat Blueprint (1): "As an Instant Maneuver during your turn, you may spend any number of Power stacks" - not in another's turn,
  // and not with none to spend; refused before the use is counted.
  if (maneuver.id === "combat-blueprint-first-effect") {
    if (game.combat?.started && !isTheirTurn(actor)) {
      ui.notifications.warn(`${actor.name} can only use ${maneuver.name} during their turn.`);
      return false;
    }
    if ((Number(actor.system.resources?.power?.stacks) || 0) <= 0) {
      ui.notifications.warn(`${actor.name} has no Power stacks to spend.`);
      return false;
    }
  }

  if (!permitted(actor, maneuver, { outOfSequence })) return false;

  // Checked here and spent further down, so that a Maneuver abandoned at the target or
  // Profile prompt costs nothing - the same way its Ki Point Cost is handled.
  // Out of sequence - a Technique through Counter or Exploit - its Action Cost is waived.
  // "You can only use this Unique Ability while you are in the God Ki Special State" - God Meteor's.
  // Priced in stacks of a Resource - its file's `stacksCost: overwhelm 2` (Coup de Grace (2), Mutant's Resilience (2)): not used without them.
  {
    const [costName, costCount] = String(getTrait(maneuver.id)?.stacksCost ?? "").trim().split(/\s+/);
    if (costName && ((await import("./effects/conditions.mjs")).freeStacks(actor, costName) < (Number(costCount) || 1))) {
      ui.notifications.warn(`${maneuver.name} spends ${Number(costCount) || 1} stacks of ${costName} - ${actor.name} has not got them.`);
      return false;
    }
  }
  const notNow = whyNotUsable(actor, maneuver);
  if (notNow) {
    ui.notifications.warn(notNow);
    return false;
  }
  // Priced in Counter Actions though no Counter Maneuver - its file's `counterActionCost: 2` ("you may spend 2 Counter Actions to use ...
  // as an Instant Maneuver"): not used without them.
  const counterPrice = game.combat?.started ? Math.max(0, Number(getTrait(maneuver.id)?.counterActionCost) || 0) : 0;
  if (counterPrice && (actionsWithin(actor, "counter") < counterPrice)) {
    ui.notifications.warn(`${maneuver.name} spends ${counterPrice} Counter Action${(counterPrice === 1) ? "" : "s"} - ${actor.name} has not got them.`);
    return false;
  }
  if (maneuver.requiresState && !((Number(actor.system.states?.[maneuver.requiresState]) || 0) > 0)) {
    const state = getTrait(maneuver.requiresState)?.name ?? maneuver.requiresState;
    ui.notifications.warn(`${maneuver.name} is only used in the ${state} State.`);
    return false;
  }

  // Divine Role (5): "If you use this effect, you cannot use Combat Recovery during this Combat Round."
  if ((maneuver.id === "combat-recovery") && game.combat?.started
    && (actor.getFlag?.("dbu-ttrpg", "noRecoveryRound") === `${game.combat.id}:${game.combat.round ?? 0}`)) {
    ui.notifications.warn(`${actor.name} used Divine Role's Basic Attack this Round: no Combat Recovery till the next.`);
    return false;
  }
  // Debilitated: "cannot use the Combat Recovery Maneuver".
  if ((maneuver.id === "combat-recovery") && holdersOf(actor, "debilitatedBy").length) {
    ui.notifications.warn(`${actor.name} is Debilitated and cannot use ${maneuver.name}.`);
    return false;
  }

  // A Maneuver of its own that is another one made in its way - its file's `standsFor: combat-recovery 3`, "as an Instant Maneuver, you may use Combat
  // Recovery as if you spent 3 Actions": that one, on its own card, its once a Round neither asked nor counted (an effect with its own use - RULINGS).
  const [standsFor, asIf] = String(getTrait(maneuver.id)?.standsFor ?? "").trim().split(/\s+/);
  if (standsFor) {
    const own = Array.from(actor.items ?? []).find(each => (each.type === "maneuver") && (each.flags?.["dbu-ttrpg"]?.sourceId === standsFor));
    const made = own ? definitionOf(own) : (await import("./maneuvers.mjs")).getManeuver(standsFor);
    if (!made || !await useManeuver(actor, { ...made, type: maneuver.type, usageLimit: null, ...(asIf ? { presetActions: Number(asIf) || 1 } : {}) }, { outOfSequence })) return false;
    await recordManeuverUse(actor, maneuver);
    return true;
  }

  // Aggressive Taunt: "If you have dealt Damage to an Opponent with 2+ Attacking Maneuvers on your turn, lower the
  // Action Cost of this Unique Ability to 1 until the end of your turn."
  if (maneuver.finishSign) {
    const { tauntsNow } = await import("./chat.mjs");
    if (tauntsNow(actor, maneuver)) maneuver = { ...maneuver, actionCost: 1 };
  }

  // The least it may be given, where an effect lowers it - Skill of the Watcher's "minimum Action Cost for Combat
  // Recovery is 1 Action".
  const leastKey = `${maneuver.id}.actionCost.minimum`;
  if (actor.system.effects?.slots?.[leastKey] && maneuver.actionCost) {
    maneuver = { ...maneuver, actionCost: Math.max(0, Math.min(maneuver.actionCost,
      applySlot(actor.system.effects.slots, leastKey, maneuver.actionCost))) };
  }

  if (!outOfSequence && !canAffordActions(actor, maneuver)) return false;

  // "Action Cost: Variable (2~3 Actions)" - so the player says how many, before anything
  // is paid and while the whole thing can still be dropped. One for a Maneuver that costs
  // what it costs, which is every other one.
  let actionsSpent = await askActionsSpent(actor, maneuver);
  if (actionsSpent === null) return false;
  // "If this would reduce its Action Cost to 0, you may use that Unique Ability as an Instant Maneuver": by how many were chosen (oneActionLess).
  if (maneuver.instantAtNone && (actionsSpent <= (Number(maneuver.actionDiscount) || 0))) {
    const blocked = outOfSequence ? "" : whyNotAnotherInstant(actor);
    if (blocked) {
      ui.notifications.warn(`${actor.name}: ${blocked}`);
      return false;
    }
    maneuver = { ...maneuver, type: "instant" };
  }
  // An attack of theirs turned aside, left waiting on a Strike again: over, now they go on to another Maneuver - before anything this one puts
  // on them (Instant Kill's mark, for the attack to come).
  if (game.combat?.started) await (await import("./chat.mjs")).concludeLeftOf(actor, { marked: ferocious || (maneuver.tags ?? []).includes("uniqueAbility") });
  // Quick Sleep: "When using the Combat Recovery Maneuver, reduce the Action Cost by 1" - asked, twice an Encounter.
  if (!outOfSequence && (maneuver.id === "combat-recovery") && !(Number(maneuver.presetActions) > 0)
    && (actor.system.effects?.slots?.["quickSleep.recovery"] === true)) {
    const combatId = game.combat?.id ?? "none";
    const held = actor.getFlag?.("dbu-ttrpg", "quickSleepUses");
    const used = (held?.combat === combatId) ? (Number(held.count) || 0) : 0;
    if ((used < 2) && await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"],
      window: { title: `${maneuver.name} - Quick Sleep` },
      content: `<p data-tooltip="${Handlebars.escapeExpression((await import("./racial.mjs")).traitEffectLine(actor, "quick-sleep", 2)
        || "Twice an Encounter")}">1 Action less for ${actionsSpent} Actions' worth?</p>`, rejectClose: false })) {
      await actor.setFlag("dbu-ttrpg", "quickSleepUses", { combat: combatId, count: used + 1 });
      maneuver = { ...maneuver, actionDiscount: 1 };
    }
  }

  // God Finisher: "the God Finisher Maneuver can only use that Signature Technique" - its own, made at its first use -
  // and "otherwise, acts exactly as the Signature Technique Maneuver": through it as through that door, God Finisher's
  // Action and 1/Encounter kept, its KP Cost "paid instead of it" in Divine Ki as a God Maneuver's.
  if (maneuver.godFinisher && !maneuver.signature) {
    const own = Array.from(actor.items ?? []).find(item => (item.type === "maneuver") && item.system.signature?.godFinisher);
    if (!own) {
      await createGodFinisherTechnique(actor, maneuver);
      return false;
    }
    const problem = godFinisherProblem(signatureOf(own));
    if (problem) {
      ui.notifications.warn(`${maneuver.name}: ${problem}`);
      return false;
    }
    const technique = signatureTechniquesOf(actor).find(entry => entry.itemId === own.id) ?? null;
    const refused = technique ? whyNotTechnique(actor, technique, { via: "god-finisher" }) : `${own.name} cannot be used.`;
    if (refused) {
      ui.notifications.warn(refused);
      return false;
    }
    maneuver = { ...throughSignatureTechnique(maneuver, ignoringDisadvantage(technique, waivedDisadvantage(actor, technique, { via: "god-finisher" }))), godManeuver: true, godFinisher: true, via: "god-finisher" };
    if (presetThrown) maneuver = { ...maneuver, throws: true };
  }

  // "Make an Attacking Maneuver using a Signature Technique you have access to." Asked
  // here, after this Maneuver's own limits have been checked against it and before
  // anything is paid: the door is what costs an Action and what may be used once a
  // Combat Round, and the Technique is what the attack then is.
  if (maneuver.signatureTechnique) {
    // Which one: the one last thrown, or the first that can be - another picked in the attack window opens it again on that one (the
    // user's, 2026-12-03: no window of its own).
    let technique = techniqueId
      ? signatureTechniquesOf(actor).find(entry => entry.itemId === techniqueId) ?? null
      : defaultTechnique(actor);
    if (!technique) return false;
    // Charging one: only that one goes through the door until it is thrown.
    const charged = actor.system.charging?.maneuverId;
    if (charged && (technique.itemId !== charged)) {
      ui.notifications.warn(`${actor.name} is charging ${actor.items.get(charged)?.name ?? "an Attacking Maneuver"} and cannot `
        + "use another Attacking or Standard Maneuver until it is thrown.");
      return false;
    }
    const lowStakes = (technique.advantages ?? []).includes("low-stakes-attack");
    if (doorSpent && !lowStakes) {
      ui.notifications.warn(`${actor.name} has no uses of ${maneuver.name} left.`);
      return false;
    }
    const refused = whyNotTechnique(actor, technique, { via });
    if (refused) {
      ui.notifications.warn(refused);
      return false;
    }
    // One Disadvantage alone kept it from being used, and it may be ignored (Sign of Mastery (4)): without it from here on.
    technique = ignoringDisadvantage(technique, waivedDisadvantage(actor, technique, { via }));
    // Ascended Signature: "At Attack Declaration, this Signature Technique can become an Ultimate
    // Signature Technique" - offered while one of the three Ultimates is left.
    // Legacy of the Scholars (2): "If you would use a Super Signature, you may spend 2 Revenge Points to apply the Ascended
    // Signature Advantage to that Attacking Maneuver" - the same question, the 2 spent if it ascends.
    // Violent Monster (7): "If you use your Vile Technique, you may apply the Ascended Signature Advantage to that Attacking Maneuver" - once
    // a Combat Encounter (`chosenTechnique.ascend`, the Technique its Trait chose).
    const encounterKey = game.combat?.id ?? "none";
    const { chosenTechniqueTrait } = await import("./technique-use.mjs");
    const chosenAscend = (actor.system.effects?.slots?.["chosenTechnique.ascend"] === true) && Boolean(chosenTechniqueTrait(actor, technique.itemId))
      && (actor.getFlag?.("dbu-ttrpg", "chosenAscendEncounter") !== encounterKey);
    const owned = (technique.advantages ?? []).includes("ascended-signature") || chosenAscend;
    const bought = !owned && !technique.ultimate && ((technique.level ?? "super") === "super")
      && (actor.system.effects?.slots?.["scholars.ascend"] === true)
      && ((Number(actor.system.resources?.revengepoints?.stacks) || 0) >= 2)
      && !(actor.system.usedManeuvers ?? []).includes(`encounter:${technique.id}.ascended`);
    // Asked in the attack window now (the user's, 2026-12-04 - its window of its own gone): the Technique's own a box in the Options, as a
    // Super till ticked; Violent Monster's and Legacy's [Triggered] rows of its Effects, paid once declared.
    if ((owned || bought) && !technique.ultimate) {
      ascendOffer = { owned: (technique.advantages ?? []).includes("ascended-signature"), chosen: chosenAscend, bought };
    }
    maneuver = throughSignatureTechnique(maneuver, technique);
    // Low Stakes: the door's use is neither needed nor spent.
    if (lowStakes) maneuver = { ...maneuver, usageLimit: null };
    if (via) maneuver = { ...maneuver, via };
    // What the effect it is made through adds to it - Time-Skip's: outside Diminishing Offense, its Category Lethal and locked.
    if (techniqueExtras) maneuver = { ...maneuver, ...techniqueExtras };
    if (presetThrown) maneuver = { ...maneuver, throws: true };
  }

  // A Surge is what the Maneuver does, and it can be declined once opened - so nothing
  // is spent or recorded until it has actually been taken.
  // Cancelling throws the charge away. Refused when there is none, because paying an
  // Action to undo nothing is not a choice anyone means to make.
  if (maneuver.cancelCharge) {
    if (!actor.system.charging?.maneuverId) {
      ui.notifications.warn(`${actor.name} is not charging anything.`);
      return false;
    }

    await payActions(actor, maneuver);
    await recordManeuverUse(actor, maneuver);
    await cancelCharge(actor);
    await recordManeuverType(actor, maneuver.type,
      { messageId: (await postManeuver(actor, maneuver))?.id });
    return true;
  }

  // "This Maneuver covers a lot of different effects which can only be used during your
  // turn." Which one, asked first; only Cancel Energy Charge is something this system can do
  // for itself, and the card says the rest.
  if (maneuver.noEffort) {
    if (game.combat?.started && !isTheirTurn(actor)) {
      ui.notifications.warn(`${actor.name} can only use the ${maneuver.name} Maneuver during `
        + "their turn.");
      return false;
    }
    const effort = await askEffort(actor, maneuver);
    if (!effort) return false;
    // Activate/Deactivate Integrated Items: which, asked before anything is paid - nothing switched, nothing spent.
    const switched = (effort.key === "integrated") ? await (await import("./integrated.mjs")).swapIntegrated(actor) : "";
    if ((effort.key === "integrated") && !switched) return false;

    await payActions(actor, maneuver);
    await recordManeuverUse(actor, maneuver);
    if (effort.key === "cancel-charge") await cancelCharge(actor);
    await recordManeuverType(actor, maneuver.type,
      { messageId: (await postManeuver(actor, maneuver, { note: switched ? `${effort.label}: ${switched}.` : `${effort.label}.` }))?.id });
    return true;
  }

  // Charging feeds an attack rather than being one. The first use declares which
  // Attacking Maneuver is being fed; every use after that only adds to the same one,
  // which is why it is settled before anything is paid for.
  if (maneuver.charge) {
    const chargePrice = maneuverKiCost(maneuver, null, actor);
    const unaffordable = priceShort(actor, maneuver, null, chargePrice);
    if (unaffordable) {
      ui.notifications.warn(`${actor.name}: ${maneuver.name} - ${unaffordable}.`);
      return false;
    }
    // As it stood, for one whose price is put away.
    const chargeBack = chargeAsItStood(actor);
    const declared = await declareCharge(actor);
    if (!declared) return false;
    // Through another Maneuver that marks what it charges (chat.mjs markedEnergyCharge): its mark, and the Energy Charges it adds besides -
    // as many as the attack can hold.
    if (maneuver.chargeMark) await actor.update({ "system.charging.mark": maneuver.chargeMark });
    for (let more = Math.max(0, Number(maneuver.chargeMore) || 0); more > 0; more--) if (!await declareCharge(actor)) break;

    // Out of sequence, its Action Cost is ignored (found 2026-12-25: Concentrated Blue's and any other's took it).
    if (!outOfSequence) await payActions(actor, maneuver);
    const divineBefore = Number(actor.system.divineKi?.value) || 0;
    if (!await spendManeuverCost(actor, maneuver, chargePrice)) {
      if (!outOfSequence) await refundActions(actor, actionCostOf(maneuver).amount, actionCostOf(maneuver).kind);
      // Not paid, no Energy Charge: what it had declared taken back, its Guard Down with it.
      await chargeBack();
      return false;
    }
    // God Class Up's Berserker: paid in Divine Ki Points, an additional Energy Charge - Triggered, so asked; it counts as a use for
    // Mandatory Charge as every Charge does (technique-use.mjs).
    if ((actor.system.effects?.slots?.["energyCharge.divineExtra"] === true) && ((Number(actor.system.divineKi?.value) || 0) < divineBefore)) {
      const more = await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${actor.name} - Energy Charge` },
        content: "<p>Paid in Divine Ki Points: an additional Energy Charge (God Class Up's Berserker)?</p>", rejectClose: false });
      if (more) await declareCharge(actor);
    }

    await recordManeuverUse(actor, maneuver);
    await (await import("./maneuvers.mjs")).noteEnergyCharge(actor);
    // Practiced Charger (2): the Actions this turn spent on it.
    const chargeSpent = outOfSequence ? 0 : actionCostOf(maneuver).amount;
    if (chargeSpent) {
      const counted = actor.getFlag?.("dbu-ttrpg", "practicedCharges") ?? {};
      const turn = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}:${game.combat?.turn ?? 0}`;
      await actor.setFlag("dbu-ttrpg", "practicedCharges",
        { turn, n: ((counted.turn === turn) ? (Number(counted.n) || 0) : 0) + chargeSpent });
    }
    const card = await postManeuver(actor, maneuver, { foundation: null });
    await recordManeuverType(actor, maneuver.type, { messageId: card?.id, maneuverId: maneuver.id });
    // Point Blank Shot (2): the declared Attacking Maneuver, out of sequence, offered on this card. Iron Fist (2) the same.
    (await import("./chat.mjs")).offerPointBlank(card, actor);
    await (await import("./chat.mjs")).offerIronFist(card, actor);
    // Terrifying Technique (2): the Favored Technique declared - the Terrify out of sequence on this card.
    await (await import("./chat.mjs")).terrifyingTechniqueOffer(card, actor);
    // Practiced Charger (2): every Action this turn on it - the Energy Charge Maneuver out of sequence, on this card.
    (await import("./chat.mjs")).offerPracticedCharger(card, actor);
    // Cat's Paw (2): an Opponent in their Melee Range - the Clash offered on this card, once a Round.
    await (await import("./chat.mjs")).offerCatsPawCharge(card, actor, maneuverKiCost(maneuver, null, actor));
    return true;
  }

  // Whom Unify, Absorb and Disarm are aimed at - read here, as the target below is resolved only after them.
  const aimedFirst = (targetUuid ? fromUuidSync(targetUuid) : null) ?? game.user.targets?.first()?.actor ?? null;

  // The Unify Maneuver: who, and willing, asked before anything is paid; then they become part of you (chat.mjs unify).
  if (maneuver.id === "unify") {
    const { unifyRefusal, unifyWilling, unify } = await import("./chat.mjs");
    const aimed = (actor.system.effects?.slots?.["unify.androids"] === true)
      ? Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean) : [aimedFirst].filter(Boolean);
    const refused = unifyRefusal(actor, aimed);
    if (refused) {
      ui.notifications.warn(refused);
      return false;
    }
    if (!await unifyWilling(actor, aimed)) return false;
    if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
    await recordManeuverUse(actor, maneuver);
    const card = await postManeuver(actor, maneuver);
    await recordManeuverType(actor, maneuver.type, { messageId: card?.id, maneuverId: maneuver.id });
    await unify(actor, aimed, card);
    return true;
  }

  // Watchful Gaze (3): "during your turn or an Ally's turn" - an Ally in your Guidance Range to be beside.
  if (maneuver.id === "watchful-gaze-third-effect") {
    const { alliesOnScene } = await import("./chat.mjs");
    const { guidanceRangeGap, withinGuidance } = await import("./guidance.mjs");
    const allies = alliesOnScene(actor);
    const current = game.combat?.combatant?.actor ?? null;
    const turn = !game.combat?.started || !current || (current.uuid === actor.uuid) || allies.some(ally => ally.uuid === current.uuid);
    const near = allies.filter(ally => withinGuidance(actor, ally, guidanceRangeGap(actor)));
    const refused = !turn ? "Only during your turn or an Ally's." : !near.length ? "No Ally within your Guidance Range." : "";
    if (refused) {
      ui.notifications.warn(`${maneuver.name}: ${refused}`);
      return false;
    }
  }
  // Attendant's Focus (4): how many Counter Actions, and which Allies in the Guidance Range - asked before anything is paid.
  if (maneuver.id === "attendants-focus-fourth-effect") {
    const { alliesOnScene, askPlayerAmount, askPlayerChoice } = await import("./chat.mjs");
    const { guidanceRangeGap, withinGuidance } = await import("./guidance.mjs");
    const near = alliesOnScene(actor).filter(ally => !ally.system?.defeated && withinGuidance(actor, ally, guidanceRangeGap(actor)));
    const counters = Math.min(Number(actor.system.actions?.counterLeft) || 0, near.length);
    if (!near.length || !counters) {
      ui.notifications.warn(`${maneuver.name}: ${!near.length ? "no Ally within your Guidance Range" : "no Counter Action left"}.`);
      return false;
    }
    const count = Math.min(counters, await askPlayerAmount(actor, `${maneuver.name} - Counter Actions`, counters,
      "Counter Actions - an Ally each"));
    if (!(count > 0)) return false;
    const picked = [];
    for (let n = 0; n < count; n++) {
      const left = near.filter(ally => !picked.includes(ally));
      const id = (left.length === 1) ? left[0].uuid : await askPlayerChoice(actor, `${maneuver.name} - Ally ${n + 1} of ${count}`,
        left.map(ally => ({ value: ally.uuid, label: ally.name })));
      const ally = left.find(each => each.uuid === id);
      if (!ally) break;
      picked.push(ally);
    }
    if (!picked.length) return false;
    if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
    await actor.update({ "system.actionsSpent.counter": (Number(actor.system.actionsSpent?.counter) || 0) + picked.length });
    await recordManeuverUse(actor, maneuver);
    const card = await postManeuver(actor, maneuver, { note: `${picked.length} Counter Action${(picked.length === 1) ? "" : "s"}: `
      + `${picked.map(ally => ally.name).join(", ")} may use a Healing Surge out of sequence.` });
    await recordManeuverType(actor, maneuver.type, { messageId: card?.id, maneuverId: maneuver.id });
    const { requestEdit } = await import("./chat.mjs");
    for (const ally of picked) {
      requestEdit(card, { type: "offer", offer: { actorUuid: ally.uuid, actorName: ally.name, maneuverId: "",
        maneuverName: "Healing Surge", reason: `Attendant's Focus - ${actor.name}`, healingSurge: true } });
    }
    return true;
  }

  // Metallic Movement (3): "if you are on a Square with the Metallic Environmental Quality".
  if ((maneuver.id === "metallic-movement-third-effect")
    && !(actor.system.battlefield?.squareQualities ?? []).includes("metallic")) {
    ui.notifications.warn(`${actor.name} is not on a Square with the Metallic Environmental Quality.`);
    return false;
  }

  // The Absorb Maneuver: "Minions: Non-Minion" - and a Character targeted within your Melee Range; its Clash.
  if (maneuver.id === "absorb") {
    // Assimilation (3): a Goop's - "Your Goop uses your Combat Rolls and Saving Throws for this Maneuver": the Clashes its Master's.
    const { goopAbsorbs } = await import("./maneuvers.mjs");
    const goop = goopAbsorbs(actor);
    const { masterOf } = await import("./allies.mjs");
    const master = goop ? game.actors?.get(masterOf(actor)) : null;
    const refused = (actor.system?.minion && !goop) ? `${actor.name} is a Minion: the Absorb Maneuver is not theirs.`
      : (goop && !master) ? `${actor.name} has no Master to Absorb for.`
      : !aimedFirst ? "Target a Character first."
      : (aimedFirst.uuid === actor.uuid) ? "Target another Character."
      : whyNotWithinMelee(actor, aimedFirst, maneuver.name);
    if (refused) {
      ui.notifications.warn(refused);
      return false;
    }
    if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
    await recordManeuverUse(actor, maneuver);
    await recordManeuverType(actor, maneuver.type);
    const { postAbsorbClash } = await import("./chat.mjs");
    await (goop ? postAbsorbClash(master, aimedFirst, maneuver, { goop: actor }) : postAbsorbClash(actor, aimedFirst, maneuver));
    return true;
  }

  // The Possess Maneuver: "Minions: Non-Minion" - a Character targeted within your Melee Range; its Clash.
  if (maneuver.id === "possess") {
    // "If you have the Overtaken Awakening, you cannot use this Special Maneuver" - the one it would give.
    const overtaken = (await import("./transformations.mjs")).heldTransformation(actor, getTrait(maneuver.id)?.givesAwakening ?? "");
    const refused = actor.system?.minion ? `${actor.name} is a Minion: the Possess Maneuver is not theirs.`
      : overtaken ? `${actor.name} has the ${overtaken.name} Awakening: the Possess Maneuver is not theirs.`
      : !aimedFirst ? "Target a Character first."
      : (aimedFirst.uuid === actor.uuid) ? "Target another Character."
      : whyNotWithinMelee(actor, aimedFirst, maneuver.name);
    if (refused) {
      ui.notifications.warn(refused);
      return false;
    }
    if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
    await recordManeuverUse(actor, maneuver);
    await recordManeuverType(actor, maneuver.type);
    const { postPossessClash } = await import("./chat.mjs");
    await postPossessClash(actor, aimedFirst, maneuver);
    return true;
  }

  // The Disarm Maneuver: an Opponent wielding a Weapon, within your Melee Range - its Clash.
  if (maneuver.id === "disarm") {
    const { wieldedWeapons } = await import("./gear.mjs");
    const refused = !aimedFirst ? "Target an Opponent first."
      : !areOpponents(aimedFirst, actor) ? `${aimedFirst.name} is not an Opponent.`
      : !wieldedWeapons(Array.from(aimedFirst.items ?? [])).length ? `${aimedFirst.name} wields no Weapon.`
      : whyNotWithinMelee(actor, aimedFirst, maneuver.name);
    if (refused) {
      ui.notifications.warn(refused);
      return false;
    }
    if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
    await recordManeuverUse(actor, maneuver);
    await recordManeuverType(actor, maneuver.type);
    const { postDisarmClash } = await import("./chat.mjs");
    await postDisarmClash(actor, aimedFirst, maneuver);
    return true;
  }

  if (maneuver.powerDrain) {
    const { drainStore } = await import("./gear.mjs");
    const store = drainStore(actor.items);
    const holding = actor.system.grapple?.partner && (actor.system.grapple?.role === "grappler");

    // The Energy-Suction Device, used without a Grapple: at the one targeted, and a Clash
    // (Physical Strike vs Strike/Dodge) first. The Actions go on the attempt; the drain lands
    // on a win, and what it takes goes into the Device.
    if (!holding) {
      const aimed = game.user.targets.first()?.actor;
      if (!aimed || (aimed.uuid === actor.uuid)) {
        ui.notifications.warn(`Target the one to drain first.`);
        return false;
      }
      if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
      await recordManeuverUse(actor, maneuver);
      await recordManeuverType(actor, maneuver.type);
      const { postDrainClash } = await import("./chat.mjs");
      await postDrainClash(actor, aimed, maneuver, actionsSpent, store);
      return true;
    }

    // "Target the Grappled" aims itself: the one being held is the only answer. Known to
    // be there, since the guard above refused a Grapple with nobody in it.
    const grappled = fromUuidSync(actor.system.grapple?.partner ?? "");
    if (!grappled) {
      ui.notifications.warn(
        `${actor.name} is holding somebody who is no longer here.`);
      return false;
    }

    // Where the Ki goes, from a Grapple: into the Device when it is what gives them Power
    // Drain; theirs to choose when they had it already.
    const into = await drainDestination(actor, maneuver, store);
    if (into === null) return false;

    if (!await drainFrom(actor, grappled, maneuver, actionsSpent, into || null)) return false;

    if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
    await recordManeuverUse(actor, maneuver);
    await recordManeuverType(actor, maneuver.type);
    return true;
  }

  // The Transformation Maneuver - and Divine Pulse and Holy Transformation, which function as it: which Transformation
  // and its Stress Test asked and rolled before anything is paid, then the price, and the card settling it.
  if (maneuver.transforms) {
    const { askTransformation, postTransformation } = await import("./chat.mjs");
    // Each that functions as it, the character's - picked at the window's foot, as the attack window's Attacking Maneuver (the owner's,
    // 2026-12-11) - with its Actions where they vary.
    // Another picked there, or more Actions: held to what it would have been held to - asked as the window closes, before askTransformation
    // spends anything (Enhanced Transformation's Actions, counted in `actions`).
    const original = maneuver;
    const vet = async (picked, actions, longLevel = 0, enhanced = 0) => {
      if ((picked.itemId ?? "") !== (original.itemId ?? "")) {
        if (maneuverUsesLeft(actor, picked) <= 0) {
          ui.notifications.warn(`${actor.name} has no uses of ${picked.name} left.`);
          return false;
        }
        const why = whyNotSpecial(actor, picked);
        if (why) {
          ui.notifications.warn(why);
          return false;
        }
        if (!permitted(actor, picked, { outOfSequence })) return false;
      }
      // Long Transformation's Actions with its own, and Enhanced Transformation's (in `actions`) - those alone out of sequence, which spares the
      // Maneuver's and neither of them.
      const needed = (outOfSequence ? enhanced : actions) + longLevel;
      return !needed || canAffordActions(actor, { ...picked, actionCost: needed });
    };
    // Granted for one thing only (`maneuver.into`): that Maneuver, none other at the window's foot.
    const into = await askTransformation(actor, maneuver, actionsSpent, { choices: maneuver.into ? [] : await transformingChoices(actor, maneuver), vet });
    if (!into) return false;
    // Used from here on in its place: what is paid, counted and posted.
    if (into.maneuverItemId && (into.maneuverItemId !== (maneuver.itemId ?? ""))) {
      const other = actor.items.get(into.maneuverItemId);
      if (!other) return false;
      maneuver = { ...definitionOf(other), ...(original.enteringThrough ? { enteringThrough: original.enteringThrough } : {}) };
    }
    if (Number(into.actionsSpent) > 0) actionsSpent = Number(into.actionsSpent);
    const price = kiCostForActions(maneuver, null, actor, actionsSpent);
    if ((price > 0) && !await spendManeuverCost(actor, maneuver, price)) return false;
    // Long Transformation: an Action more for each level - refused where they are not there to spend.
    const longLevel = Number(into.longLevel) || 0;
    if (longLevel && game.combat?.started) {
      const left = actionsLeft(actor, "standard");
      if (left < ((outOfSequence ? 0 : Math.max(1, Number(actionsSpent) || 1)) + longLevel)) {
        ui.notifications.warn(`${into.name}: Long Transformation (${longLevel}) - ${longLevel} Action${(longLevel === 1) ? "" : "s"} more to enter it, and ${left} left.`);
        return false;
      }
    }
    // Out of sequence, no Action of its own (as the rest of the Maneuvers) - Long Transformation's, which are more to enter it, still.
    if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
    if (longLevel && game.combat?.started) await (await import("./combat.mjs")).spendActions(actor, longLevel);
    await recordManeuverUse(actor, maneuver);
    const transformed = await postTransformation(actor, maneuver, into, actionsSpent);
    await recordManeuverType(actor, maneuver.type, { messageId: transformed?.id });
    // Master of Openings (2): an Opponent's Exploit, offered on the Transformation's card.
    if (transformed) await (await import("./chat.mjs")).openingsOffers(transformed, actor);
    // Long Transformation: the Exploits it brings.
    if (transformed && longLevel) await (await import("./chat.mjs")).longTransformationExploits(transformed, actor, longLevel);
    return true;
  }

  // The Revert Maneuver: which Forms and Enhancements to leave, asked before anything is paid; left, and what leaving each does.
  if (maneuver.reverts) {
    const T = await import("./transformations.mjs");
    const inUse = T.transformationsInUse(actor).filter(item => T.kindOf(T.fileOf(item)) !== "awakening");
    if (!inUse.length) {
      ui.notifications.info(`${actor.name} is in no Form or Enhancement.`);
      return false;
    }
    const escape = Handlebars.escapeExpression;
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${actor.name} - ${maneuver.name}` },
      content: `<div class="dbu-ally-pick">${inUse.map(item => `<label class="dbu-respond-option"><input type="checkbox" name="${escape(item.id)}" checked/>
        <span class="dbu-respond-name">${escape(item.name)}</span></label>`).join("")}</div>`,
      buttons: [{ action: "leave", label: maneuver.name, default: true, callback: (event, button, dialog) =>
        inUse.filter(item => dialog.element.querySelector(`[name="${item.id}"]`)?.checked).map(item => item.id) },
      { action: "cancel", label: "Cancel" }],
      rejectClose: false
    });
    if (!Array.isArray(picked) || !picked.length) return false;
    // Suppression of Power (3): said.
    const locked = T.revertLockWarning(actor, picked);
    if (locked) ui.notifications.warn(locked);
    if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
    await recordManeuverUse(actor, maneuver);
    const left = picked.map(id => actor.items.get(id)).filter(Boolean);
    const names = left.map(item => item.name);
    await T.leaveTransformations(actor, picked, { toNormal: true });
    const note = await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dbu-settled-note">${escape(
      `${maneuver.name}: ${actor.name} leaves ${names.join(", ")}.`)}</div>` });
    await recordManeuverType(actor, maneuver.type);
    // An Enhancement left: another entered, out of sequence (Enhancement Swap (1)).
    await (await import("./chat.mjs")).enhancementSwap(note, actor, left);
    // Every Form and Enhancement in use left: what answers it (Relax to Recover (3)'s Surge out of sequence).
    if (!T.transformationsInUse(actor).some(item => T.kindOf(T.fileOf(item)) !== "awakening")) {
      await (await import("./chat.mjs")).answerFor(actor, "revert-all");
    }
    return true;
  }

  // Divine Movement: its move announced, no Exploit, the Movement Maneuver for one's own effects.
  if (maneuver.divineMovement) {
    const { takeDivineMovement } = await import("./chat.mjs");
    if (!await takeDivineMovement(actor, maneuver)) return false;
    if (!outOfSequence) await payActions(actor, maneuver);
    await recordManeuverType(actor, maneuver.type);
    return true;
  }

  // A Maneuver that spends Adversary Actions (header adversaryActionCost): refused without enough of them, before anything is
  // paid; spent in payActions.
  if (adversaryCostRefused(actor, maneuver)) return false;

  if (maneuver.surge) {
    // takeSurge announces the outcome itself, naming the Maneuver; announcing the
    // Maneuver separately would put the same event in chat twice.
    //
    // A Maneuver that names its Surge is not offering a choice between the two: the
    // Liquid State's sixth effect is a Healing Surge and nothing else, and asking which
    // would be asking a question the rule already answered.
    // A Surge with a price - Divine Breathing's 5(bT), in Divine Ki - paid first, and given back if it is not taken.
    const surgeCost = maneuverKiCost(maneuver, null, actor);
    if ((surgeCost > 0) && !await spendManeuverCost(actor, maneuver, surgeCost)) return false;
    if (!await takeSurge(actor, {
      source: maneuver.name,
      kind: maneuver.surgeKind || null,
      dicePerBaseTier: Number(maneuver.surgeDicePerBaseTier) || 0,
      // Genie (4)'s "only apply 1/4 (rounded up) of your Surgency".
      surgencyShare: Number(maneuver.surgencyShare) || 1,
      viaManeuver: maneuver.id ?? ""
    })) {
      if (surgeCost > 0) await refundManeuverCost(actor, maneuver);
      return false;
    }
    // Its price in stacks (`stacksCost` - I'm Shining!! (4)'s 2 Dama Charges), paid once it is taken.
    const [stack, many] = String(getTrait(maneuver.id)?.stacksCost ?? "").trim().split(/\s+/);
    if (stack) await (await import("./chat.mjs")).spendStacks(actor, stack, Number(many) || 1);
    if (!outOfSequence) await payActions(actor, maneuver);
    await recordManeuverUse(actor, maneuver);
    await recordManeuverType(actor, maneuver.type);
    return true;
  }

  // Copy Being, which names nobody to the system: "Target a Character (except a Fusion)" - whoever is targeted (Copy Clone's below).
  const copyingFusion = whyNotCopyingFusion(actor, maneuver, Array.from(game.user?.targets ?? []).map(token => token.actor));
  if (copyingFusion) {
    ui.notifications.warn(copyingFusion);
    return false;
  }

  // The target is resolved before anything is paid, so a Maneuver that cannot be aimed
  // does not cost Ki.
  let targetActor = null;
  // "Features can be targets for any Attacking Maneuver, just like Characters can." So a
  // Maneuver aimed at one needs no Character to aim at, and the door that would refuse it
  // for having no target steps aside. Everything else about the Maneuver still applies:
  // the cost, the Profile, the limit, the Instant rule.
  if (maneuver.requiresTarget && !atFeature) {
    // Battlefield Doctor (1): "you can target yourself instead of an Ally within your Melee Range" - your own token, or none.
    const selfTreated = Boolean(maneuver.treatment) && (actor.system.effects?.slots?.["treatment.self"] === true);
    targetActor = (targetUuid ? fromUuidSync(targetUuid) : null) ?? game.user.targets.first()?.actor ?? (selfTreated ? actor : null);
    if (!targetActor) {
      ui.notifications.warn(`${maneuver.name} needs a target. Target a token first.`);
      return false;
    }
    if ((targetActor.uuid === actor.uuid) && !selfTreated) {
      ui.notifications.warn(`${maneuver.name} cannot target its own user.`);
      return false;
    }
    // A Duplicate's Unique Abilities and Special Maneuvers, never at its Master.
    const atMaster = whyNotAtMaster(actor, maneuver,
      [targetActor, ...Array.from(game.user.targets ?? []).map(token => token.actor)].filter(Boolean));
    if (atMaster) {
      ui.notifications.warn(atMaster);
      return false;
    }
    // Copy Clone: a Character not at Long Range, of a Tier of Power no higher than yours.
    const notCopied = whyNotCopyClone(actor, maneuver, targetActor) ?? whyNoAngelDuplicate(actor, maneuver, targetActor, cannotBeMinion);
    if (notCopied) {
      ui.notifications.warn(notCopied);
      return false;
    }
    // Hidden: "that enemy cannot target you with any Maneuver or effect" - but for the Search Maneuver, which targets
    // nobody else: "Target an Opponent that is Hidden from you".
    // And the Sense: "except the Sense/Search Maneuvers". An attack aimed at several, asked again once declared - an AoE may.
    const { whyHidden, isHiddenFrom, SEARCH_MANEUVER, SENSE_MANEUVER } = await import("./hidden.mjs");
    const searching = maneuver.id === SEARCH_MANEUVER;
    // Area Wipe's: "regardless of if they are Hidden".
    const several = maneuver.attacking && (((game.user.targets?.size ?? 0) > 1) || ["area-wipe", "planet-burst"].includes(maneuver.id));
    const unseen = searching
      ? (isHiddenFrom(targetActor, actor) ? "" : `${targetActor.name} is not Hidden from ${actor.name}.`)
      : ((maneuver.id === SENSE_MANEUVER) || several) ? "" : whyHidden(actor, targetActor);
    if (unseen) {
      ui.notifications.warn(unseen);
      return false;
    }
    // "Target an Opponent" / "Target an Ally" - by the Allies lists (allies.mjs).
    // A Unique Ability's by its file.
    const side = TARGET_SIDE[maneuver.id] ?? TARGET_SIDE[actor.items?.get(maneuver.itemId ?? "")?.system?.unique?.libraryId ?? ""];
    const allied = areAllies(targetActor, actor);
    if ((side === "opponent") && !areOpponents(targetActor, actor)) {
      ui.notifications.warn(`${targetActor.name} is not an Opponent: ${maneuver.name} targets an Opponent.`);
      return false;
    }
    if ((side === "ally") && !allied && (targetActor.uuid !== actor.uuid)) {
      ui.notifications.warn(`${targetActor.name} is not your Ally: ${maneuver.name} targets an Ally.`);
      return false;
    }
  }

  // A Signature Technique's Disadvantages about whom it is aimed at, and the two that are the
  // table's word - asked now, while nothing is paid.
  if (maneuver.signature && !maneuver.signatureTechnique && targetActor) {
    const aimedAt = [...new Set([targetActor, ...Array.from(game.user.targets ?? []).map(token => token.actor)]
      .filter(Boolean))];
    for (const target of aimedAt) {
      const reach = whyNotWithinMelee(actor, target, maneuver.name);
      const refused = whyNotTechniqueAgainst(actor, maneuver, target, { reach, among: aimedAt });
      if (refused) {
        ui.notifications.warn(refused);
        return false;
      }
      maneuver = ignoringDisadvantage(maneuver, waivedAgainst(actor, maneuver, target, { reach, among: aimedAt }));
    }
    const minded = await techniqueTableQuestions(actor, maneuver);
    if (minded === false) return false;
    maneuver = ignoringDisadvantage(maneuver, minded);

    // Two-Step Strike: "If you would use this Attacking Maneuver with an Opponent within your Melee
    // Range, before Attack Declaration, you may target that Opponent with the Push Back option of the
    // Thrust Maneuver as an Out-of-Sequence Maneuver." It spends the Thrust's 1/Round (the user's
    // ruling), and whether they are in Melee Range is the table's.
    // A [Triggered] row of the attack window's Effects (the user's, 2026-12-04 - its window of its own gone): the Thrust made once declared,
    // before anything else of it (askTwoStep).
    if ((maneuver.advantages ?? []).includes("two-step-strike") && targetActor) {
      const thrustItem = actor.items.find(item => (item.type === "maneuver") && item.system.thrust);
      const thrust = thrustItem ? definitionOf(thrustItem) : null;
      if (thrust && (maneuverUsesLeft(actor, thrust) > 0)) twoStepThrust = thrust;
    }
  }

  // "When you first gain access to this Special Maneuver, you may select one of these
  // additional effects." Asked here because the answer decides which Profiles the picker
  // offers three lines down, and because this is still a point where the whole thing can
  // be called off with nothing spent.
  //
  // `maneuver` is reassigned rather than shadowed: after the choice, the Maneuver being
  // used IS the one with that variant on it, and everything below - the picker, the price,
  // the card - has to be looking at the same one. Threading a second name through all of
  // them is how two copies of one Maneuver come to disagree.
  // God Strike: "Upon gaining access to this God Maneuver, select a Profile" - at its first use, kept on the Maneuver.
  if (maneuver.godStrike && !maneuver.godStrikeProfile) {
    const profile = await askGodStrikeProfile(maneuver, actor);
    if (!profile) return false;
    await actor.items.get(maneuver.itemId)?.update({ "system.godStrikeProfile": profile });
    maneuver = { ...maneuver, godStrikeProfile: profile, appliedProfiles: [profile] };
  }

  // Tail Restraint: "they cannot use the Tail Attack Maneuver while in this Grapple".
  if (maneuver.tailAttack && actor.getFlag?.("dbu-ttrpg", "tailRestrained") && actor.system.grapple?.partner) {
    ui.notifications.warn(`${actor.name}'s Tail is held in the Grapple: no Tail Attack while in it.`);
    return false;
  }
  // Its Profile named by what gives it (Rampaging Assault (5)'s Powered): no tail of its own to choose.
  if (maneuver.tailAttack && !maneuver.tailVariant && !maneuver.profilesGiven) {
    const variant = await askTailVariant(actor, maneuver);
    if (!variant) return false;
    await recordTailVariant(actor, maneuver, variant);
    maneuver = { ...maneuver, tailVariant: variant, ...tailProfiles(variant) };
  }

  // The Profile and its Foundation are declared before anything is paid, since both
  // choices can still be aborted - and the Profile is what sets the price.
  let declared = null;
  // Which way a Maneuver that throws a State went, so the card can say it. Blank on
  // everything that throws none, which is all of them but one.
  let toggled = "";
  // Which of a Maneuver's own effects the player picked, where it has several and the
  // choice comes before the dice rather than after them.
  let trick = "";
  let trickAll = [];
  // Trickster Magician (2): moving yourself as well as a Clash's effect.
  let trickMove = false;
  let repairing = null;
  // The Ride Maneuver: into a Vehicle, out of it, or at its controls (vehicles.mjs) - asked before it is paid.
  let riding = null;
  let materializing = null;
  let foreseen = null;
  let sustaining = null;
  let binding = null;
  let hiding = null;
  let bursting = null;
  let shifting = null;
  let bubbling = null;
  let stepping = null;
  let snatching = null;
  // Feint Master (3): the Feint's Clash won outright, where taken.
  let feintWon = false;
  let talking = null;
  let tailRestraint = false;
  let grappleStretched = false;
  let exploding = null;
  let waving = null;
  let roaring = null;
  let positioning = null;
  let shaping = null;
  let flaring = null;
  let swording = null;
  let haunting = null;
  let lifting = null;
  let linking = null;
  let trapping = null;
  let summoning = null;
  let forging = null;
  let lifted = null;
  let tossing = null;
  let faking = null;
  let finishing = null;
  let meteorTargets = null;
  let healing = null;
  let dancing = null;
  let syncing = null;
  let shocking = null;
  let illusioning = null;
  let smashing = null;
  let lulling = null;
  let draining = null;
  let enhancing = null;
  let forming = null;
  // Which rank a Soar is taking them to, or `false` for staying put. `null` is the
  // question closed, which is not an answer and stops the Maneuver.
  let soarTo = false;
  // What a Movement was declared as: which Speed bounds it, and whether Rapid Movement
  // was paid for. Both settled before anything is spent, for the same reason.
  let crossing = null;
  // What the Throw Maneuver throws: "whatever you are holding". Asked before the attack is
  // declared, since the Grenade changes what the attack is.
  let thrown = null;
  // The Weapon the attack is made with, where it is made with one, and as what.
  let weaponItem = null;
  let weaponForm = null;
  // Burst Fire's Actions, paid with the Maneuver's own.
  let burstActions = 0;
  // Throwing Technique: the Signature Techniques this Throw may be made as instead.
  let throwingTechniques = [];
  if (maneuver.throws) {
    thrown = presetThrown ?? await askThrown(actor, maneuver);
    if (!thrown) return false;
    // Throwing Technique: "When you use the Throw Maneuver, you may use this Signature Technique
    // instead" - with a Throwing Weapon, and a Barrage one for a Combination Technique. The Signature
    // Technique Maneuver's limits are the ones that count.
    // Offered in the attack window's Attacking Maneuver list (the user's, 2026-12-04 - its window before it gone): picked, the use is made
    // again as that Technique, through the Throw.
    if (!presetThrown && thrown.throwing && thrown.wielded) {
      throwingTechniques = actor.items.filter(item => (item.type === "maneuver")
        && (item.system.advantages ?? []).includes("throwing-technique")
        && ((item.system.signature?.profile !== "combination") || thrown.barrage));
    }
    if (throwsThisRound(actor, maneuver) >= throwsAllowed(thrown)) {
      ui.notifications.warn(`${actor.name} has thrown ${throwsAllowed(thrown)} time`
        + `${(throwsAllowed(thrown) === 1) ? "" : "s"} this Round already.`);
      return false;
    }
    // Barrage Weapon: "you may use the Combination Profile (Physical) instead of the Simple
    // Profile." Asked here, and the Maneuver then names the one chosen.
    // Picked among the attack window's Profiles (the user's, 2026-12-04 - its window before it gone); the Maneuver named for it once declared.
    if (thrown.barrage) maneuver = { ...maneuver, profile: "any", profileChoices: ["simple", "combination"] };
  }
  // Opened for an Attacking Maneuver even when it names no Profile: the Ki Wager
  // belongs to the attack rather than to the Profile, and Compelled sets a floor under
  // it that has to be asked for somewhere.
  if (maneuver.profile || maneuver.attacking) {
    // A charged attack was declared with a Profile, and that is the one it is made
    // with. Handed over as a Maneuver that names its own Profile, which is a shape the
    // picker already understands - it shows it rather than offering a choice.
    const charging = actor.system.charging;
    const locked = (charging?.maneuverId === maneuver.itemId) && charging.profile
      ? { ...maneuver, profile: charging.profile,
          // And its Foundation, where the charge was held to one - Magic Blaster's Magic Attack.
          ...(charging.foundation
            ? { profileFoundation: { ...(maneuver.profileFoundation ?? {}), [charging.profile]: charging.foundation } } : {}) }
      : maneuver;

    // "You cannot Ki Wager more than 1/4 (rounded up) of your Ki Points on an Attacking
    // Maneuver made through the Throw Maneuver" - the Ki Points they have, not their Capacity.
    // A Buddy's attack is made with the Foundation assigned with its Profile, where it was.
    const foundationsOffered = maneuver.buddyAttack?.foundation
      ? { [maneuver.buddyAttack.foundation]: DBUCharacterData.FOUNDATIONS[maneuver.buddyAttack.foundation] }
      : DBUCharacterData.FOUNDATIONS;
    // The attack window's own parts (attackWindowOf): switching only on a use of their own, in sequence, nothing preset.
    const switchable = !outOfSequence && !via && !presetThrown && !techniqueExtras && !atFeature && !spiritSword && !volleyball && !meteor
      && !armedAs && !extraCharges && !extraTargets.length && !combo && !portal && !actor.system.charging?.maneuverId && !make;
    const weaponAsked = !thrown && !(maneuver.tags ?? []).includes("unarmed") && !maneuver.buddyAttack && (armedAs !== "unarmed")
      && !spiritSword && !pilotedBy(actor)
      && !((maneuver.tags ?? []).includes("signature") && !(maneuver.advantages ?? []).includes("weapon-assisted"));
    // A Signature Technique's own questions in the window's Effects (the user's, 2026-12-03 - its window of its own gone): drawn from what
    // is known before it - its Profile and Foundation are its own - and answered there; read again once declared (askTechniqueDeclaration).
    const attackWindow = await attackWindowOf(actor, maneuver, { switchable, target: targetActor, weaponAsked, throwAs: throwingTechniques });
    if (maneuver.signature && !maneuver.signatureTechnique) {
      const fields = await askTechniqueDeclaration(actor, maneuver, provisionalDeclared(maneuver), targetActor, { build: true,
        maybeUltimate: ascensionOffered(actor, maneuver, false, true) });
      if (fields) Object.assign(attackWindow, { effects: fields.html, techniqueOptions: fields.options, techniqueOptionsTitle: fields.optionsTitle,
        renderEffects: fields.render,
        readEffects: fields.read });
      // Its Super Profiles - Karmic Assault, Neko Mimicry, Unique Technique, Glass, Time, the granted one - rows above them, a
      // Multi-Profile's second Profile in the Options.
      const supers = await superProfileRows(actor, maneuver, provisionalDeclared(maneuver),
        { maybeUltimate: ascensionOffered(actor, maneuver, false, true) });
      if (supers) Object.assign(attackWindow, { multiEffects: supers.effects, multiOptions: supers.options, karmicOptions: supers.karmicOptions,
        readMulti: supers.read });
    }
    // The questions asked once it is declared, probed as the window is answered - the Profile, Foundation and Weapon picked so far
    // (bindAttackAsks): each a row of its Effects, answered there.
    // The attack as the window reads it: an Ultimate while Ascended Signature is ticked there - as it begins, where an option gave it.
    const maneuverAsked = maneuver;
    const asAnswered = state => {
      const given = ascensionTaken(state.technique, state.answers);
      const ascends = ascensionOffered(actor, maneuverAsked, Boolean(ascendOffer?.owned), given)
        && (Object.hasOwn(state.answers ?? {}, "ascendedSignature") ? Boolean(state.answers.ascendedSignature) : given);
      return ascends ? { ...maneuverAsked, ultimate: true, ascended: true } : maneuverAsked;
    };
    // The attack as far as the window knows it: its Profile, Foundation, Weapon, wager and the Advantages' numbers picked so far.
    const windowDraft = async state => {
      const draft = { ...provisionalDeclared(maneuver), kiWager: Number(state.kiWager) || 0, ...(state.pools ?? {}), probe: [] };
      if (state.profile && PROFILES[state.profile]) {
        Object.assign(draft, { profile: state.profile, foundation: state.foundation || draft.foundation,
          advantages: withGranted(maneuver.advantages ?? [], PROFILES[state.profile].grantsAdvantage) });
      }
      if (weaponAsked && state.weapon) {
        const chosen = await askWeapon(actor, draft, state.weapon, maneuver);
        if (chosen?.item) draft.weapon = { ...armedWith(actor, chosen.item, draft, [], targetActor, chosen.form ?? null),
          ...(chosen.unarmed ? { unarmed: true } : {}) };
      }
      return Object.assign(draft, state.features ?? {});
    };
    // Its preliminary Strike and Wound, at the top (chat.mjs attackPreview) - a Signature Technique's own read as the card reads it.
    attackWindow.previewRolls = async state => {
      const draft = await windowDraft(state);
      if (!draft.foundation) return null;
      const maneuver = asAnswered(state);
      // Its effects as answered so far, rehearsed: their rows on the Strike and Wound, the Advantages and Energy Charges they add.
      const rehearsed = await rehearseDeclaration(actor, maneuver, draft, state, targetActor, { thrown, spiritSword });
      // The Energy Charges it is held for (the Energy Charge Maneuver's), read - not collected; and what its declaration collects.
      const held = ((maneuver.itemId && (maneuver.itemId === actor.system.charging?.maneuverId)) ? (Number(actor.system.charging?.charges) || 0) : 0)
        + rehearsed.collected;
      // The attack as postAttack will make it from that.
      const { attackPreview, previewAttack, energyControlDiscount } = await import("./chat.mjs");
      // The Life Points Final Chance puts on its Ki Wager are paid in no Ki: on the Wound alone, once it is priced - as useManeuverOnce adds them.
      const lifeOnIt = Number(rehearsed.declared.finalChanceLife) || 0;
      const bare = lifeOnIt ? { ...rehearsed.declared, kiWager: Math.max(0, (Number(rehearsed.declared.kiWager) || 0) - lifeOnIt) } : rehearsed.declared;
      // All Out's Ki Wager in place of the one typed (the owner's, 2026-12-31): on the Wound, the pools and the box itself.
      const modifiersKi = Number(bare.modifierKi) || 0;
      let allOut = asAllOut(actor, rehearsed.maneuver, bare, modifiersKi);
      let made = allOut?.maneuver ?? rehearsed.maneuver;
      let answered = allOut?.declared ?? bare;
      // And its Ki Point Cost as it will be paid (the user's, 2026-12-05: Spiritual Apprentice's 0 not shown) - priced as useManeuverOnce
      // prices it: what its effects add (Giga Flare's, Burrowed Strike's, Employed for Skill's...), Energy Control's 2(T) off, Spiritual
      // Apprentice's none at all. Its Ki Wager apart, as the window shows it.
      const workings = [];
      let price = (made.kiPerAction ? kiCostForActions(made, answered, actor, actionsSpent) : maneuverKiCost(made, answered, actor, workings))
        + (targetActor ? (Number(targetActor.system?.conditions?.["free-flowing-stance-mark"]) || 0) * Math.max(1, Number(targetActor.system?.tierOfPower) || 1) : 0);
      // What this use changed of it, each named (the user's, 2026-12-05: Earthling-Raised's Efficiency) - not what its build or the
      // character always do.
      const forThisUse = /this use|as it was declared|its other Profile|Elemental Blade's Multi-Profile|Overwhelming Assault|Back Flip/;
      const notes = workings.filter(part => forThisUse.test(part.label ?? "") && part.value)
        .map(part => `${part.label}: ${(part.value > 0) ? "+" : ""}${part.value}`);
      const discount = energyControlDiscount(actor, made, price, state.answers ?? {});
      if (discount) notes.push(`Energy Control: ${discount} off`);
      price = Math.max(0, price - discount);
      const free = await askSpiritualApprentice(rehearsalActor(actor), made, answered, price);
      if (free < price) notes.push("Spiritual Apprentice: no Ki Point Cost");
      // Its cost known, All Out's wager is what that leaves - Evil Points paying it, all of the Ki.
      const listed = Math.max(0, free - wagerPaidInKi(answered));
      if (allOut) {
        const evil = (answered.costPool === "ep") && (await import("./maneuvers.mjs")).givenTechniquePayment(actor, made);
        allOut = asAllOut(actor, made, answered, modifiersKi, evil ? (Number(answered.kiSpent) || 0) : listed);
        ({ maneuver: made, declared: answered } = allOut);
      }
      const due = listed + wagerPaidInKi(answered);
      // Its Ki Point Cost alone, as the card keeps it (kiCostPaid): what Dangerous Amplification (2) may spend up to.
      const ownCost = Math.max(0, listed - (Number(answered.kiSpent) || 0));
      const shown = attackPreview(actor, await previewAttack(actor, made, lifeOnIt ? { ...answered, kiWager: (Number(answered.kiWager) || 0) + lifeOnIt } : answered,
        { target: targetActor, answers: state.answers ?? {}, held, kiCost: ownCost }));
      // What stops it being made as answered (the user's, 2026-12-05) - its price with the Modifiers' Ki as useManeuverOnce checks it
      // (priceShort), a wager in Life or Divine Ki (lifeWagerProblem): the window holds Declare and says why.
      const short = priceShort(actor, made, answered, due + modifiersKi);
      const capacityPart = costCapacityOf(actor, made, answered, due);
      const blocked = short ? `${actor.name} cannot pay for ${made.name}: ${short}.` : (lifeWagerProblem(actor, answered, capacityPart) ?? "");
      return { ...shown, allOut: allOut?.wager ?? null, cost: { value: listed, notes }, mosts: { kiCost: ownCost }, ...(blocked ? { blocked } : {}) };
    };
    attackWindow.probeAsks = async state => {
      const draft = await windowDraft(state);
      // Violent Monster's or Legacy's Ascended Signature, rows of the Effects; Ascended Signature, in the Options; the rest asked of the
      // attack as it is answered there.
      await askTwoStep(actor, maneuver, draft, twoStepThrust, targetActor);
      await askAscensionTriggers(actor, maneuver, draft, ascendOffer);
      await askAscension(actor, maneuver, draft, Boolean(ascendOffer?.owned), ascensionTaken(state.technique, state.answers));
      return probeAsked(asAnswered(state), draft, state);
    };
    const probeAsked = async (maneuver, draft, state) => {
      // In the order they are asked: Land-Based Beast, the chain, the Damage Attribute (the Options' Other), Burrowed Strike, Revenge Bomber.
      await askLandBeast(actor, draft);
      await declarationAsks(actor, maneuver, draft, targetActor);
      const offers = damageAttributeChoices(actor, maneuver, draft);
      if (offers.length) await askDamageAttribute(actor, draft.foundation, offers, draft);
      const { askBurrowedDiminishing, askRevengeBomber, askBoughtAreas } = await import("./maneuvers.mjs");
      await askBurrowedDiminishing(actor, draft);
      await askRevengeBomber(actor, draft);
      // Then, once the Modifier Maneuvers are known: Burst Fire, the Weapon Category a Profile lends, Weapon Arts, the AoEs and
      // Magnitudes bought, Mighty Magic.
      if (draft.weapon?.burstFire) await askBurstFire(actor, maneuver, actionsSpent, draft.weapon.name, draft);
      const lends = PROFILES[draft.profile]?.borrowsCategory;
      if (lends && draft.weapon?.category && (draft.weapon.category !== lends)) {
        await (await import("./maneuvers.mjs")).declareWait(actor, draft, "weaponCategory", { window: { title: "Weapon Category" }, content: "",
          buttons: [{ action: "weapon", label: draft.weapon.categoryName }, { action: "lent", label: lends }] },
          { none: "weapon", place: "options" });
      }
      await askWeaponArts(actor, maneuver, draft, targetActor);
      // A Called Shot's own questions, as though it were taken - drawn under its box (`probeWhen`).
      const calledBox = (attackWindow.modifiers ?? []).find(entry => entry.maneuverId === "called-shot");
      if (calledBox) {
        const called = { id: "called-shot", modifier: { id: "called-shot" }, kind: "standard", actions: 1, ki: 0 };
        await calledShotChoices(actor, [called], { maneuver, declared: Object.assign(draft, { probeWhen: `awModifier~${calledBox.id}` }) });
        delete draft.probeWhen;
      }
      if (maneuver.attacking) {
        await askBoughtAreas(actor, maneuver, draft, { target: targetActor });
        await magicSuperProfile(actor, maneuver, draft);
      }
      // United Attack's Ally asked.
      if (maneuver.signature && !maneuver.signatureTechnique && (maneuver.advantages ?? []).includes("united-attack")) {
        await askUnitedPartner(actor, maneuver, draft);
      }
      // Whose mark the Squares keep, where two of its Profiles mark them - its own, a second one, its Weapon's Elemental Blade.
      const marking = [...new Set([draft.profile, maneuver.secondProfile ?? "", draft.weapon?.elementalBlade ?? ""])]
        .filter(id => PROFILES[id]?.squareMark || PROFILES[id]?.squareQuality);
      if (marking.length === 2) await askSquareMark(actor, draft, marking, maneuver.name);
      // A Pilot's: which Vehicle Weapon, where more than one was made for the Profile; Way of the Pilot.
      const vehicle = pilotedBy(actor);
      if (vehicle && draft.profile && (draft.profile !== "blitz")) {
        const offered = vehicleWeaponsFor(vehicle, draft.foundation, draft.profile);
        if (offered.length > 1) await askVehicleWeapon(actor, vehicle, draft, offered);
      }
      if (vehicle) await askWayOfThePilot(actor, vehicle, draft, targetActor);
      // Employed for Skill, on a Signature Technique: its row.
      if (maneuver.signature && !maneuver.signatureTechnique) await (await import("./maneuvers.mjs")).askEmployedSkill(actor, draft);
      // Its price: Energy Control's 2(T) off, Spiritual Apprentice's none at all; then what answers it being declared (Triggered).
      const price = maneuverKiCost(maneuver, draft, actor);
      const control = await (await import("./chat.mjs")).energyControlAsk(actor, maneuver, draft, price);
      await askSpiritualApprentice(actor, maneuver, draft, Math.max(0, price - control.discount));
      // Every Profile it is of, those the window's Options add with it (Multi-Profile, Unique Technique...); Genetic Focus: Glass's brings its Charge.
      const glassTaken = state.multi?.glass === "apply";
      const profiles = [...profilesOf(maneuver, draft), ...Object.values(state.multi ?? {}).filter(id => (typeof id === "string") && PROFILES[id]),
        ...(glassTaken ? ["glass"] : [])];
      await (await import("./chat.mjs")).answerDeclare(actor, { maneuver, targets: targetActor ? [targetActor] : [],
        attackingManeuver: true, kiWager: draft.kiWager, advantages: draft.advantages ?? [], profiles,
        ...(profiles.includes("glass") ? { glass: true } : {}),
        ...((glassTaken && ((Number(actor.system.resources?.adaptation?.stacks) || 0) >= 2)) ? { glassForced: true } : {}),
        // What pays it and whose Energy Charge is on it, as picked so far: what asks after them (`paidWithDivine`, `chargedThrough`) is a row here
        // too, not a window of its own once it is declared.
        divinePaid: (draft.costPool === "dkp") && (price > 0), favoredProfile: (await import("./maneuvers.mjs")).favoredElement(actor, draft.profile),
        ...((state.technique?.earthling && ((state.technique.earthling === "charge") || state.technique.eyeBoth))
          ? { chargedBy: getTrait(raisedByOf(actor)[0])?.name ?? "" } : {}),
        probe: draft.probe });
      // What it asks once made (chat.mjs postAttackOffers) - those only a Called Shot opens, under its box.
      const { postAttackOffers } = await import("./chat.mjs");
      const everyone = [targetActor, ...Array.from(game.user?.targets ?? []).map(token => token.actor)]
        .filter((who, at, all) => who && (all.findIndex(other => other?.uuid === who.uuid) === at));
      const context = { everyone, foundation: draft.foundation, damageAttribute: draft.damageAttribute ?? null,
        kiCost: Math.max(0, price - control.discount - apartFromKiCost(draft)) };
      const plain = await postAttackOffers(actor, maneuver, { ...context, modifiers: [] });
      const { declareQuestion } = await import("./maneuvers.mjs");
      for (const offer of plain) await declareQuestion(actor, draft, offer);
      if (calledBox) {
        const known = new Set(plain.map(offer => offer.key));
        for (const offer of await postAttackOffers(actor, maneuver, { ...context, modifiers: [{ id: "called-shot" }] })) {
          if (!known.has(offer.key)) await declareQuestion(actor, draft, { ...offer, when: `awModifier~${calledBox.id}` });
        }
      }
      return draft.probe;
    };
    // Made from its Declaration card: the window as it was answered (maneuvers.mjs restoreAttackWindowForm) - its Maneuver and Signature
    // fixed (not `switchable`).
    if (make?.form) attackWindow.restore = make.form;
    // What answering it takes - Greed's stacks, an effect's once a Round -, given back with the rest should the attack not be made (`undo`).
    // Read as its window closes (`answered`), so that what another changed while it was open is left alone.
    let beforeWindow = null;
    let tookFirst = null;
    // As they stood before those first questions, but for what another changed while the window was open.
    const sinceAsked = () => tookFirst ? snapshotSince(tookFirst[0], [[tookFirst[1], declarationSnapshot(actor)]]) : declarationSnapshot(actor);
    declared = await declareAttack(locked, foundationsOffered, actor,
      { ...(maneuver.throws ? { wagerCap: Math.ceil((actor.system.ki?.value ?? 0) / 4) } : {}), window: attackWindow,
        ...(declareOnly ? { declareOnly: true } : {}), answered: () => { if (undo && !declareOnly) beforeWindow ??= sinceAsked(); },
        // What is asked and taken before the window itself (Entrusted (4)'s Capacity, Power of Movement's): back should it be closed, too.
        took: (before, after) => { if (undo && !declareOnly) tookFirst = [before, after]; } });
    if (tookFirst) undo.snapshot = beforeWindow ?? sinceAsked();
    if (!declared) return false;
    // Another Attacking Maneuver or Signature picked in the window: the use made again with it - nothing was paid yet.
    // The window kept open and drawn again with it (maneuvers.mjs attackWindowWait) - closed if that use never draws it.
    if (declared.switchTo) {
      const to = String(declared.switchTo);
      const door = actor.items.find(item => (item.type === "maneuver") && item.system.signatureTechnique);
      const item = to.startsWith("maneuver:") ? actor.items.get(to.slice("maneuver:".length)) : null;
      // What those first questions took for the one put aside, back: the other asks its own.
      if (undo?.snapshot) {
        await undoDeclaration(actor, undo.snapshot);
        undo.snapshot = null;
      }
      try {
        if (to === "door") return door ? await useManeuver(actor, definitionOf(door), { targetUuid }) : false;
        if (to.startsWith("throwAs:")) return await useTechnique(actor, to.slice("throwAs:".length), { via: "throw", presetThrown: thrown, targetUuid });
        if (to.startsWith("technique:")) return await useTechnique(actor, to.slice("technique:".length), { targetUuid });
        return item ? await useManeuver(actor, definitionOf(item), { targetUuid }) : false;
      }
      finally {
        await (await import("./maneuvers.mjs")).releaseAttackWindow(actor);
      }
    }
    // Declared only (the user's, 2026-12-05): its Declaration card - the window as answered kept on it, nothing paid or counted; the Instant
    // row and Make Attacking Maneuver on it (chat.mjs postDeclaration).
    if (declared.declaredOnly) {
      const { postDeclaration } = await import("./chat.mjs");
      const card = await postDeclaration(actor, maneuver, declared, { target: targetActor,
        use: { itemId: originalItemId, maneuverId: originalId, techniqueId: (maneuver.signature && !maneuver.signatureTechnique) ? (maneuver.itemId ?? "") : "",
          targetUuid: targetActor?.uuid ?? "", ...(thrown ? { thrown } : {}), ...(ferocious ? { ferocious: true } : {}) } });
      return card ? DECLARED : false;
    }
    // What it may take from here on, kept to give back should it not be made after all (the user's, 2026-12-04: refused out of Melee
    // Range after an effect was ticked, and its use spent all the same) - useManeuver's `undo`.
    if (undo) {
      undo.snapshot = beforeWindow ?? declarationSnapshot(actor);
      // And the Life Points its own effects took (Apoplectic Beast's, Ferocious Assault's, Questing Wisdom's...), as they stand then.
      undo.lifePaid = () => Number(declared?.lifePaid) || 0;
      // And a Vehicle's, Way of the Pilot's.
      undo.vehiclePaid = () => declared?.vehiclePaid ?? null;
    }
    // The one thrown through the Signature Technique Maneuver, the next time's first (defaultTechnique).
    if (maneuver.signature && maneuver.itemId && (actor.getFlag?.("dbu-ttrpg", "lastTechnique") !== maneuver.itemId)
      && signatureTechniquesOf(actor).some(entry => entry.itemId === maneuver.itemId)) {
      await actor.setFlag("dbu-ttrpg", "lastTechnique", maneuver.itemId);
    }
    // A Barrage Weapon's Throw: the Maneuver named for the Profile picked, as its window did.
    if (thrown?.barrage && declared.profile) maneuver = { ...maneuver, profile: declared.profile };
    await askLandBeast(actor, declared);
    // God Strike: "Apply the selected Profile to that Attacking Maneuver" - carried onto the attack.
    if (maneuver.appliedProfiles?.length) declared = { ...declared, appliedProfiles: [...maneuver.appliedProfiles] };
    // What is thrown travels with the attack, and what it brings of its own - the Grenade's
    // Sphere and recorded Damage Attribute - stands in for what the Simple Profile has.
    if (thrown) {
      declared = { ...declared, thrown,
        ...(thrown.area ? { area: thrown.area } : {}),
        ...(thrown.damageAttribute ? { damageAttribute: thrown.damageAttribute } : {}) };
      // A Throwing Weapon brings its Category and Qualities - only to what happens once it hits.
      const item = thrown.throwing ? actor.items.get(thrown.itemId) : null;
      if (item) {
        declared = { ...declared,
          weapon: thrownWeaponAttack(armedWith(actor, item, declared, [], targetActor)) };
      }
    }

    // An Assault Buddy's: "The Damage Attribute for this Attacking Maneuver is your Buddy
    // Attribute." It is the Buddy's attack, and no Weapon of the owner's is asked for.
    if (maneuver.buddyAttack) {
      declared = { ...declared, damageAttribute: { label: maneuver.buddyAttack.label,
        value: maneuver.buddyAttack.value } };
    }

    // "When making an Attacking Maneuver, you must choose which Weapon (if any) you are using
    // for that Attacking Maneuver" - among the ones in hand this Attack Type may be made with.
    // Not for a Throw: what is thrown is not what the attack is made with. Nor for one tagged
    // `unarmed` - the Tail Attack's "Unarmed Attacking Maneuver". Nor for a Signature Technique
    // without the Weapon Assisted Advantage: "You cannot use a Signature Technique with an
    // Armed Attack unless it has the 'Weapon Assisted' Advantage."
    const unassisted = (maneuver.tags ?? []).includes("signature")
      && !(declared.advantages ?? []).includes("weapon-assisted");
    // Spirit Sword's blade: "the effects of either the Slashing or Piercing Weapon Category", and "increase your Melee
    // Range by up to 1(bT) Squares ... OR apply a Cone or Sphere AoE".
    if (spiritSword && declared) {
      const lent = borrowedCategory(spiritSword.category, actor, { profile: declared.profile, kiWager: declared.kiWager ?? 0,
        target: targetActor, area: spiritSword.area ? { shape: spiritSword.area } : (PROFILES[declared.profile]?.area ?? null),
        sizes: Object.keys(DBUCharacterData.SIZES), getTrait, source: spiritSword.name });
      declared = { ...declared,
        ...(lent ? { weapon: { ...lent, meleeRange: (Number(lent.meleeRange) || 0) + (Number(spiritSword.reach) || 0) } } : {}),
        ...(spiritSword.area ? { area: { shape: spiritSword.area } } : {}) };
    }
    else if (pilotedBy(actor)) {
      // Piloting (vehicles.mjs): only with one of its Vehicle Weapons, of the Profile it was made for, or of the Blitz Profile -
      // and "the Output for the Damage Attribute of that Attacking Maneuver".
      const vehicle = pilotedBy(actor);
      const why = whyNotPilotAttack(actor, vehicle, declared);
      if (why) {
        ui.notifications.warn(why);
        return false;
      }
      if (declared.profile !== "blitz") {
        const offered = vehicleWeaponsFor(vehicle, declared.foundation, declared.profile);
        const pickedId = (offered.length === 1) ? offered[0].id : await askVehicleWeapon(actor, vehicle, declared, offered);
        const item = offered.find(each => each.id === pickedId);
        if (!item) return false;
        declared = { ...declared, weapon: { ...armedWith(actor, item, declared, [], targetActor), vehicleWeapon: true } };
        // Big Blaster's Vehicle Weapon: its Minor Sphere - and, at 2 Slots, an Absolute Attack (Intense Blast).
        const blaster = bigBlasterFor(vehicle, item);
        if (blaster) {
          declared = { ...declared, area: blaster.area };
          if (blaster.absolute) maneuver = { ...maneuver, absolute: true };
        }
      }
      declared = { ...declared, piloting: pilotingOf(vehicle),
        damageAttribute: { label: `${vehicle.name}'s Output`, value: Number(vehicle.system.output) || 0 } };
      // Eye of the Dragon's Way of the Pilot: the Vehicle's Life Points onto the Wound - asked, once a Round.
      declared = await askWayOfThePilot(actor, vehicle, declared, targetActor);
    }
    else if (!thrown && !(maneuver.tags ?? []).includes("unarmed") && !unassisted && !maneuver.buddyAttack && (armedAs !== "unarmed")) {
      const chosen = await askWeapon(actor, declared, declared.windowPicks?.weapon, maneuver);
      if (chosen === null) return false;
      weaponItem = chosen?.item ?? null;
      weaponForm = chosen?.form ?? null;
      if (weaponItem) {
        declared = { ...declared, weapon: { ...armedWith(actor, weaponItem, declared, [], targetActor, weaponForm),
          // An Integrated Weapon's, treated as an Unarmed Attack.
          ...(chosen?.unarmed ? { unarmed: true } : {}) } };
      }
      // High-Tech: "Your Damage Attribute for any Attacking Maneuver made with this Weapon is
      // Scholarship" - what stands in for the Foundation's, as a Bomb's recorded one does.
      if (declared.weapon?.scholarshipDamage) {
        declared = { ...declared, damageAttribute: { label: "Scholarship Modifier",
          value: actor.system.attributes?.scholarship?.mod ?? 0 } };
      }
    }

    // Variable Champion (2)'s: "that Attacking Maneuver must be Armed".
    if ((armedAs === "armed") && (!declared?.weapon || declared.weapon.unarmed)) {
      ui.notifications.warn(`${maneuver.name}: it must be an Armed Attack.`);
      return false;
    }

    // Elemental Blade, and whose Square effect a two-Profile attack carries.
    const bladed = await elementalBlade(actor, maneuver, declared, declared.windowPicks?.blade);
    if (!bladed) return false;
    ({ maneuver, declared } = bladed);
    // The questions asked once it is declared - answered in the attack window where it drew them (declarationAsks).
    declared = await declarationAsks(actor, maneuver, declared, targetActor);
    // Ascended Signature, as the attack window's box was left (the user's, 2026-12-04) - before Karmic Assault, which an Ultimate opens.
    // Two-Step Strike's Thrust, made first.
    await askTwoStep(actor, maneuver, declared, twoStepThrust, targetActor);
    const triggered = await askAscensionTriggers(actor, maneuver, declared, ascendOffer);
    const ascends = await askAscension(actor, maneuver, declared, Boolean(ascendOffer?.owned),
      ascensionGiven(declared.windowPicks?.technique) || Boolean(triggered));
    if (ascends === null) return false;
    // What the effect taken costs - it applied the Advantage, whether or not it ascends then (my reading).
    if (triggered === "violentAscend") await actor.setFlag("dbu-ttrpg", "chosenAscendEncounter", game.combat?.id ?? "none");
    if (triggered === "scholarsAscend") await (await import("./chat.mjs")).spendRevenge(actor, 2);
    if (ascends) maneuver = { ...maneuver, ultimate: true, ascended: true };
    // Karmic Assault: a Super Profile on an Ultimate, for 2 Karma - asked before the Technique's own
    // questions, so what the Super Profile asks for (Giga Flare's Actions...) is asked with them.
    const assaulted = await karmicAssault(actor, maneuver, declared, declared.windowPicks?.multi?.karmic);
    if (!assaulted) return false;
    ({ maneuver, declared } = assaulted);
    // Neko Mimicry (6): Multi-Profile on a Copied Technique, once an Encounter.
    const mimicked = await mimicryMultiProfile(actor, maneuver, declared, declared.windowPicks?.multi?.mimicry);
    if (!mimicked) return false;
    ({ maneuver, declared } = mimicked);
    // Unique Technique (2): Multi-Profile with the Unique Profile on the Favored Technique, once a Round.
    const uniqued = await uniqueTechniqueMulti(actor, maneuver, declared, declared.windowPicks?.multi?.unique);
    if (!uniqued) return false;
    ({ maneuver, declared } = uniqued);
    // Genetic Focus: Glass (4): Multi-Profile with the Glass Profile on a Signature Technique, once a Round.
    const glassed = await glassFocusMulti(actor, maneuver, declared, declared.windowPicks?.multi?.glass);
    if (!glassed) return false;
    ({ maneuver, declared } = glassed);
    // Time Control (3): Multi-Profile with the Time Profile, once an Encounter (Dominion Over Time (3): a Round, twice an Encounter).
    const timed = await timeProfileMulti(actor, maneuver, declared, declared.windowPicks?.multi?.time);
    if (!timed) return false;
    ({ maneuver, declared } = timed);
    // The same with the Barrier Blow Profile, once an Encounter.
    const blown = await timeProfileMulti(actor, maneuver, declared, declared.windowPicks?.multi?.barrierBlow, "barrierBlow");
    if (!blown) return false;
    ({ maneuver, declared } = blown);
    // Law-Defying Battle (7): Complete Annihilation on a Signature Technique, once a Round.
    const annihilating = await grantedSuperProfile(actor, maneuver, declared, declared.windowPicks?.multi?.granted);
    if (!annihilating) return false;
    ({ maneuver, declared } = annihilating);

    // "You may use your Personality Modifier for the Damage Attribute" - a choice, asked
    // with the declaration, and only where something worn offers one for this attack.
    // Genki's wager, gathered while charging: on the attack, outside the price and the Capacity.
    const genki = ((charging?.maneuverId === maneuver.itemId) && (maneuver.superProfile === "genki"))
      ? (Number(charging.bonusWager) || 0) : 0;
    if (genki) declared = { ...declared, freeWager: genki };
    // And "lose all stacks of Lifeforce. For each stack of Lifeforce lost through this effect, increase your Wound Roll
    // by 2(bT)" - the stacks carried to the Wound Roll.
    if (maneuver.superProfile === "genki") {
      const lifeforce = Number(actor.system.resources?.lifeforce?.stacks) || 0;
      if (lifeforce) {
        declared = { ...declared, genkiLifeforce: lifeforce };
        const { setResource } = await import("./chat.mjs");
        await setResource(actor, "lifeforce", 0);
      }
    }

    // What a Signature Technique asks at Attack Declaration: the table's answers its features need.
    if (maneuver.signature && !maneuver.signatureTechnique) {
      const asked = await askTechniqueDeclaration(actor, maneuver, declared, targetActor, { preset: declared.windowPicks?.technique });
      if (!asked) return false;
      declared = { ...declared, ...asked };
      // Ascended Signature given for this use alone - Quick to Master (2)'s, Earthling-Raised (3)'s "Add a single Advantage" - where no
      // attack window asked it (its box there, answered above): asked now, in its own window (the user's report, 2026-11-26).
      let assaultedHere = false;
      const ascendsHere = await askAscension(actor, maneuver, declared, false, (declared.advantages ?? []).includes("ascended-signature")
        && !(maneuver.advantages ?? []).includes("ascended-signature"));
      if (ascendsHere === null) return false;
      if (ascendsHere) {
        maneuver = { ...maneuver, ultimate: true, ascended: true };
        const assaulted = await karmicAssault(actor, maneuver, declared, declared.windowPicks?.multi?.karmic);
        if (!assaulted) return false;
        ({ maneuver, declared } = assaulted);
        assaultedHere = true;
      }
      // Karmic Assault's Super Profile picked after the fields that ask what it asks: Giga Flare's and Super Combination's extra Actions -
      // the attack window's, in its Options; else asked now.
      if (["giga-flare", "super-combination"].includes(declared.karmicAssault) && (assaultedHere || declared.windowPicks)) {
        const giga = declared.karmicAssault === "giga-flare";
        const spare = Math.max(0, actionsLeft(actor, "standard") - (Number(maneuver.actionCost) || 1) - (Number(declared.extraActions) || 0));
        const most = giga ? Math.min(2, spare) : spare;
        const { askPlayerAmount } = await import("./chat.mjs");
        const typed = declared.windowPicks?.multi?.karmic?.extra;
        const extra = most ? Math.max(0, Math.min(most, Number(typed ?? await askPlayerAmount(actor, `${maneuver.name}: ${giga ? "Giga Flare" : "Super Combination"}`,
          most, giga ? "Extra Actions - each 2(T) KP and 2 Energy Charges"
            : "Extra Actions - each a rank of Alotta Lotta Attacks and Peppering Blows, and an Energy Charge")) || 0)) : 0;
        if (extra) {
          declared = { ...declared, [giga ? "gigaFlare" : "superCombination"]: extra,
            extraActions: (Number(declared.extraActions) || 0) + extra,
            ...(giga ? { kiSurcharge: (Number(declared.kiSurcharge) || 0) + (2 * extra * kiCostTier(actor)) } : {}) };
        }
      }
      // Flexible Technique (1)'s Efficiency: "-4(T) per rank" off the Technique's own Ki, never below the Profile's.
      // Flexible Technique (1)'s Efficiency: among its Advantages for this use, priced with them (maneuvers.mjs withUseEfficiency).
      // Employed for Skill: Advantages off for Wound, or Disadvantages off for Ki - for this use alone.
      const trimmed = await (await import("./maneuvers.mjs")).askEmployedSkill(actor, declared);
      if (trimmed) {
        declared = trimmed.declared;
        if (trimmed.kiPerTier) maneuver = { ...maneuver, kiCostPerTier: (Number(maneuver.kiCostPerTier) || 0) + trimmed.kiPerTier };
      }
    }

    const offers = damageAttributeChoices(actor, maneuver, declared);
    if (offers.length) {
      const chosen = await askDamageAttribute(actor, declared.foundation, offers, declared);
      if (chosen === null) return false;
      if (chosen) declared = { ...declared, damageAttribute: chosen };
    }
  }

    // A Physical Attack only reaches your Melee Range. Checked once the Profile and
    // Foundation are settled, since that is what decides whether the rule applies, and
    // before anything is paid - the declaration can still be taken back here.
    // Not a thrown one: "any number of Squares ... despite its different range".
    // Not with a Weapon whose reach is the whole Battlefield - Elongation - or one held by the
    // mind, whose attack may come from anywhere around its wielder: which Square, the table's.
    // A Favored Element's Force Modifier as its Damage Attribute, where it is the higher.
    declared = favoredDamage(actor, declared);
    // Beyond the Time (5): "You cannot Ki Wager on this Attacking Maneuver, but it automatically hits".
    if (declared && maneuver.noWager) declared = { ...declared, kiWager: 0 };
    if (declared && maneuver.forcedHit) declared = { ...declared, autoHit: true };
    // Villainous Form (1): an Evil Technique's Force or Magic.
    declared = (await import("./maneuvers.mjs")).givenTechniqueAttribute(actor, declared, maneuver);
    // Fake Out, the site's update (checklist, 2026-12-18): "you cannot ... Ki Wager on this Attacking Maneuver".
    if ((declared?.advantages ?? []).includes("fake-out") && ((Number(declared?.kiWager) || 0) > 0)) {
      ui.notifications.warn(`${maneuver.name}: no Ki Wager on a Fake Out Technique.`);
      return false;
    }
    // A Frozen Turn: "cannot Ki Wager".
    if (frozenTurnOf(actor) && ((Number(declared?.kiWager) || 0) > 0)) {
      ui.notifications.warn(`${actor.name}'s Frozen Turn: no Ki Wager.`);
      return false;
    }
    const unbounded = declared?.weapon?.wholeBattlefield || declared?.weapon?.telekinetic;
    // Mimicry of the Whipping Tail (2): "treat your Melee Range as if it was 2 Squares further for the duration of this Attacking Maneuver".
    const whipReach = (maneuver.fromTrait === "mimicry-of-the-whipping-tail") ? 2 : 0;
    // Area Wipe's: "no matter how many Squares they are away from you (even if this Attacking Maneuver is of the Physical Foundation)".
    let outOfReach = targetActor && !maneuver.throws && !unbounded && !["area-wipe", "planet-burst"].includes(maneuver.id)
      && whyNotInReach(actor, targetActor, declared ?? {}, (declared?.weapon?.meleeRange ?? 0) + whipReach);
    // Elongated Tail's reach, on a Tail Attack, asked where it is what reaches.
    if (outOfReach && maneuver.tailAttack) {
      const { tailReach } = await import("./maneuvers.mjs");
      const reaching = await tailReach(actor, outOfReach,
        more => whyNotInReach(actor, targetActor, declared ?? {}, (declared?.weapon?.meleeRange ?? 0) + more), maneuver.name);
      outOfReach = reaching.why;
      if (reaching.extra) declared = { ...(declared ?? {}), tailReach: reaching.extra };
    }
    // Rubbery Body's stretch, asked where it is what reaches.
    if (outOfReach) {
      const { stretchReach } = await import("./maneuvers.mjs");
      const stretching = await stretchReach(actor, outOfReach,
        more => whyNotInReach(actor, targetActor, declared ?? {}, (declared?.weapon?.meleeRange ?? 0) + more), maneuver.name);
      outOfReach = stretching.why;
      if (stretching.stretched) declared = { ...(declared ?? {}), stretched: true };
    }
    // Burrowed Strike, through the ground, where the stretch was not enough.
    if (outOfReach) {
      const { burrowReach } = await import("./maneuvers.mjs");
      const burrowing = await burrowReach(actor, targetActor, outOfReach, maneuver.name);
      outOfReach = burrowing.why;
      if (burrowing.burrowed) declared = { ...(declared ?? {}), burrowed: true };
    }
    if (outOfReach) {
      ui.notifications.warn(outOfReach);
      return false;
    }
    // Burrowed Strike's doubled Diminishing Defense, on a Simple attack.
    if (declared) declared = await (await import("./maneuvers.mjs")).askBurrowedDiminishing(actor, declared);
    // Revenge Bomber's Self-Explosion and Final Chance, on a Clearing attack.
    if (declared) declared = await (await import("./maneuvers.mjs")).askRevengeBomber(actor, declared);

    // What the Foundation asks of the attacker, which is a different question from where
    // the target is standing: an Energy Attack needs a Force Score of 3 whoever it is
    // aimed at, and whether it is aimed at anybody.
    // Unless it is a Favored Element: "You may use your Favored Element even if your Magic Score is below 3."
    // Majin See, Majin Do: "ignore the Force Score prerequisite to use Energy Attacks" with a Copied Technique.
    const copiedEnergy = maneuver.copiedEffects && (declared?.foundation === "energy")
      && (actor.system.effects?.slots?.["quickLearner.copiedAttribute"] === true);
    const wrongFoundation = declared && !copiedEnergy && !favoredElement(actor, declared.profile) && whyNotThisFoundation(actor, declared.foundation,
      DBUCharacterData.FOUNDATIONS[declared.foundation]?.label);
    if (wrongFoundation) {
      ui.notifications.warn(wrongFoundation);
      return false;
    }

    // "Attacking Maneuvers of any Attack Type other than Physical." Judged here rather
    // than with the rest, because it is about the Foundation and nothing knows which one
    // until it has been declared - which is also why it was the one flag in the family
    // that could not simply be read at the gate.
    if (declared && (declared.foundation !== "physical")
      && !permits(actor.system.effects?.slots, "nonPhysicalAttacks")) {
      ui.notifications.warn(
        `${actor.name} can only make Physical Attacks right now.`);
      return false;
    }

    // "You can only use each Profile once per Combat Round when using a Basic Attack
    // Maneuver, except for the Simple Profile." The picker will not offer a spent one,
    // so this catches the route that does not go through it: the Energy Charge Maneuver
    // declares the Profile in advance, and what it declared can be spent in between by
    // a Cross Counter's Out-of-Sequence Basic Attack.
    const profileSpent = declared && whyNotThisProfile(actor, maneuver, declared.profile);
    if (profileSpent) {
      ui.notifications.warn(profileSpent);
      return false;
    }

    // "You may remove a stack of Power before applying this effect." Asked here, with
    // the rest of what can still be taken back, and only when there is one to drop.
    // Not of Focused Power, which has neither most nor clock: nothing a dropped stack would buy.
    if (maneuver.powerUp && ((actor.system.resources?.power?.stacks ?? 0) > 0)) {
      const dropped = (actor.system.effects?.slots?.["power.focused"] === true) ? false : await askDropPower(actor);
      if (dropped === null) return false;
      if (dropped) await dropPowerStack(actor);
    }

    // "Apply one of the following effects." Asked before anything is paid for, because two
    // of the three open a Clash and the third does not - the answer decides what the rest
    // of this function does, so it cannot wait until after it.
    if (maneuver.magicTrick) {
      // Two of its three effects are at a Character, so the one targeted - the Maneuver itself asks for none, moving yourself needing none.
      const aimed = targetActor ?? (targetUuid ? fromUuidSync(targetUuid) : null) ?? game.user.targets.first()?.actor ?? null;
      targetActor = (aimed && (aimed.uuid !== actor.uuid)) ? aimed : null;
      trick = await askMagicTrick(actor, maneuver, targetActor);
      if (!trick) return false;
      // Whimsical Magic (8): every Opponent not at Long Range - its Encounter spent.
      if (trick.endsWith(":all")) {
        trick = trick.slice(0, -4);
        trickAll = trickOpponents(actor, targetActor);
        await actor.setFlag("dbu-ttrpg", "trickAllEncounter", game.combat?.id ?? "none");
      }
      // Trickster Magician (2): more than one ticked - its Encounter spent; the first two one Clash ("both"), moving yourself
      // said beside it.
      const parts = trick.split("+");
      if (parts.length > 1) await actor.setFlag("dbu-ttrpg", "tricksterEncounter", game.combat?.id ?? "none");
      const clashing = parts.filter(part => part !== "move");
      trickMove = parts.includes("move") && (clashing.length > 0);
      trick = (clashing.length > 1) ? "both" : (clashing[0] ?? "move");
    }

    // Eject: "Immediately leave a Vehicle" - from one.
    if ((maneuver.id === "eject") && !vehicleOf(actor)) {
      ui.notifications.warn(`${actor.name} is in no Vehicle to Eject from.`);
      return false;
    }

    // Ride: which Vehicle, and what - asked before the Action is paid.
    if (maneuver.id === "ride") {
      riding = await (await import("./vehicles.mjs")).askRide(actor);
      if (!riding) return false;
    }

    // Repair: which Item, asked before the Actions are paid.
    if (maneuver.repair) {
      repairing = await askRepair(actor);
      if (!repairing) return false;
    }

    // Magical Materialization: what to make - or, with Dematerialize, what to destroy - asked before it is
    // paid for.
    if (maneuver.materialize) {
      materializing = await askMaterialize(actor, maneuver);
      if (!materializing) return false;
      // True God of War (4): "Ignore the Ki Point Cost for Magical Materialization if you create a Weapon through its effects."
      if ((materializing.kind === "weapon") && (actor.system.effects?.slots?.["materialize.freeWeapon"] === true)) {
        maneuver = { ...maneuver, kiCost: 0, kiCostPerTier: 0, kiCostPerBaseTier: 0 };
      }
    }

    // Precognition: which Opponent yet to act moves up.
    if (maneuver.precognition) {
      foreseen = await askPrecognition(actor, maneuver);
      if (!foreseen) return false;
    }

    // Applied until it is not paid for: not while it already is, and Big Bubble's Sphere asked.
    // Mind Reading: "a Character who is not at Long Range" - within your Melee Range with Limited Range Reading.
    // Transfiguration Beam: "You can target any Opponent who is not at Long Range."
    if (maneuver.transfiguration && targetActor && (actor.system.effects?.slots?.["transfiguration.beam"] === true)
      && atLongRange(actor, targetActor)) {
      ui.notifications.warn(`${targetActor.name} is at Long Range.`);
      return false;
    }
    if (maneuver.mindReading && targetActor) {
      const { appliedTraits } = await import("./unique.mjs");
      const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
      const meleeOnly = unique ? appliedTraits(unique, getTrait).some(trait => trait.mindMeleeOnly) : false;
      const why = meleeOnly ? whyNotWithinMelee(actor, targetActor, maneuver.name)
        : (atLongRange(actor, targetActor) ? `${targetActor.name} is at Long Range.` : "");
      if (why) {
        ui.notifications.warn(why);
        return false;
      }
    }

    // Position Change: who, and what it does to them - refused while in a Grapple or Pinned.
    if (maneuver.positionChange) {
      positioning = await (await import("./chat.mjs")).askPositionChange(actor, maneuver);
      if (!positioning) return false;
    }

    // Portal Creation: "You can only possess 2 Portals at one time" - 4 with Warp Zone.
    if (maneuver.portals) {
      const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
      const { portalsMaxOf } = await import("./chat.mjs");
      const max = portalsMaxOf(unique);
      if ((Number(unique?.portalsHeld) || 0) + 2 > max) {
        ui.notifications.warn(`${actor.name} already possesses ${unique?.portalsHeld ?? 0} of ${max} Portals: dismiss some first.`);
        return false;
      }
    }

    // God Bind: "Target an Opponent within your Melee Range."
    if (maneuver.godBind && targetActor) {
      const far = whyNotWithinMelee(actor, targetActor, maneuver.name);
      if (far) {
        ui.notifications.warn(far);
        return false;
      }
    }

    // Petrification, Punisher Guard and Sealing: "Target an Opponent who is not at Long Range."
    if ((maneuver.petrifies || maneuver.punisherGuard || maneuver.seals) && targetActor && atLongRange(actor, targetActor)) {
      ui.notifications.warn(`${targetActor.name} is at Long Range.`);
      return false;
    }

    // Mind Control: "If you lose, you can't target this Character again ... for the rest of the Combat Encounter."
    if (maneuver.mindControl && targetActor
      && (actor.system.usedManeuvers ?? []).includes(`encounter:mind-control.${targetActor.uuid}`)) {
      ui.notifications.warn(`${maneuver.name} lost against ${targetActor.name} this Combat Encounter.`);
      return false;
    }

    // Multi-Form Technique: how many - one, or up to 3 with Mass Multi-Form - and never past what may be held.
    if (maneuver.multiForm) {
      forming = await askMultiForm(actor, maneuver);
      if (!forming) return false;
    }

    // Magical Enhancement: the Ally, and what its Advancements add.
    if (maneuver.enhances) {
      enhancing = await askEnhance(actor, maneuver);
      if (!enhancing) return false;
    }

    // Energy Drain: your targeted tokens, none at Long Range - one, or more with Multi-Drain.
    if (maneuver.energyDrain) {
      draining = await askEnergyDrain(actor, maneuver);
      if (!draining) return false;
    }

    // Lullaby Fist: your targeted tokens - one, or more with Multi-Sleep - none already lulled this Encounter.
    if (maneuver.lullaby) {
      lulling = await askLullaby(actor, maneuver);
      if (!lulling) return false;
    }

    // Internal Assault: "your Debilitated Opponent" - one at a time.
    if (maneuver.debilitates && actor.items?.get(maneuver.itemId)?.system?.unique?.applied) {
      ui.notifications.warn(`${maneuver.name} already holds someone Debilitated.`);
      return false;
    }

    // Illusion Smash: whom, and with what - Combo Portal's one moved, by itself.
    if (maneuver.smashes) {
      smashing = await askSmash(actor, maneuver, { targetUuid, combo });
      if (!smashing) return false;
    }

    // Illusion: who is inside its Sphere, and which Skill is rolled.
    if (maneuver.illusion) {
      illusioning = await askIllusion(actor, maneuver);
      if (!illusioning) return false;
    }

    // Holstein Shock: the Foundation, and its Wound Roll's window.
    if (maneuver.selfShock) {
      shocking = await (await import("./chat.mjs")).askShock(actor, maneuver);
      if (!shocking) return false;
    }

    // Healing Hands: whom, what its Advancements add, and its roll's window.
    if (maneuver.heals) {
      healing = await askHeal(actor, maneuver);
      if (!healing) return false;
    }

    // Metamoran Fusion Dance: whom - your targeted Ally - refused where it may not be.
    if (maneuver.fusionDance) {
      dancing = await (await import("./fusion-dance.mjs")).askDance(actor, maneuver);
      if (!dancing) return false;
    }

    // Energy Synchronize: whom - the one answered from its card, your targeted Ally, or the one who made you theirs.
    if (maneuver.energySync) {
      syncing = await (await import("./fusion-of-ki.mjs")).askSync(actor, maneuver, { kiLinkTo });
      if (!syncing) return false;
    }

    // God Meteor: "Every Character (except the user of this Unique Ability) within a Destructive Sphere AoE centered on
    // your targeted Square" - who they are, asked.
    if (maneuver.meteor) {
      meteorTargets = await askMeteor(actor, maneuver);
      if (!meteorTargets) return false;
    }

    // Finish Sign: the Signature Technique declared - asked the first time, the same one every time after.
    if (maneuver.finishSign) {
      finishing = await askFinishSign(actor, maneuver);
      if (!finishing) return false;
    }

    // Fake Moon: "Only one False Moon can exist on a Battlefield at a time" - yours, at least, while it stands.
    if (maneuver.fakeMoon && actor.items?.get(maneuver.itemId)?.system?.unique?.applied) {
      ui.notifications.warn(`${actor.name}'s False Moon still stands.`);
      return false;
    }

    // Fake Death: "a Clash (Bluff vs Intuition) against all Opponents" - who they are, asked.
    if (maneuver.fakesDeath) {
      faking = await askHide(actor, maneuver, { all: true });
      if (!faking) return false;
    }

    // Explosive Wave: who is within its Sphere - a Minor one, a Large one with Super Explosive Wave.
    if (maneuver.waves) {
      const { boughtTraits } = await import("./unique.mjs");
      const unique = actor.items?.get(maneuver.itemId)?.system?.unique;
      const larger = boughtTraits(unique, getTrait).find(trait => trait.waveMagnitude)?.waveMagnitude ?? "";
      const size = larger || unique?.sphereMagnitude || "minor";
      waving = await askHide(actor, maneuver, { burst: true, area: `${size.charAt(0).toUpperCase()}${size.slice(1)} Sphere` });
      if (!waving) return false;
    }

    // Divine Roar: "all Characters within a Destructive Sphere AoE (centered on you)".
    if (maneuver.divineRoar) {
      roaring = await askHide(actor, maneuver, { burst: true, area: "Destructive Sphere" });
      if (!roaring) return false;
    }

    // The Toss: which Item, to whom.
    if (maneuver.toss) {
      tossing = await (await import("./chat.mjs")).askToss(actor, maneuver);
      if (!tossing) return false;
    }

    // Terrain Lift: what it lifts, and whether it can.
    if (maneuver.terrainLift) {
      lifted = await (await import("./chat.mjs")).askTerrainLift(actor, maneuver);
      if (!lifted) return false;
    }

    // World Forging: Mass Construction's how many.
    if (maneuver.worldForging) {
      forging = await (await import("./chat.mjs")).askWorldForging(actor, maneuver);
      if (!forging) return false;
    }

    // Weather Summoning: which Battle Weather, at which Tier.
    if (maneuver.summonsWeather) {
      summoning = await (await import("./chat.mjs")).askWeatherSummon(actor, maneuver);
      if (!summoning) return false;
    }

    // Trap Attack: which Signature Technique - one Trap Square at a time.
    if (maneuver.trapAttack) {
      trapping = await (await import("./chat.mjs")).askTrap(actor, maneuver);
      if (!trapping) return false;
    }

    // Telepathy: "up to your number of Clairvoyance Skill Ranks" - any number with Wide-Range Telepathy.
    if (maneuver.telepathy) {
      linking = await (await import("./chat.mjs")).askTelepathy(actor, maneuver);
      if (!linking) return false;
    }

    // Telekinesis: what it is done with, at whom.
    if (maneuver.telekinesis) {
      lifting = await (await import("./chat.mjs")).askTelekinesis(actor, maneuver, targetActor);
      if (!lifting) return false;
    }

    // Super Ghost Kamikaze Attack: how many Ghosts - Balloon Flash Bomber's twice as many, asked.
    if (maneuver.kamikaze) {
      haunting = await (await import("./chat.mjs")).askKamikaze(actor, maneuver, actionsSpent);
      if (!haunting) return false;
    }

    // Spirit Sword: its Profile, Weapon Category and reach, asked before it is paid.
    if (maneuver.spiritSword) {
      swording = await (await import("./chat.mjs")).askSpiritSword(actor, maneuver);
      if (!swording) return false;
    }

    // Solar Flare: "all Opponents within a Huge Cone AoE" - the ones targeted.
    if (maneuver.solarFlare) {
      flaring = [...new Set(Array.from(game.user.targets ?? []).map(token => token.actor)
        .filter(other => other && (other.uuid !== actor.uuid)).map(other => other.uuid))];
      if (!flaring.length) {
        ui.notifications.warn(`${maneuver.name}: target the Opponents in its Cone first.`);
        return false;
      }
    }

    // Explosion Sorcery: "Target a Character for each Action spent" - the ones targeted.
    if (maneuver.explodes) {
      exploding = await askExplosion(actor, maneuver, actionsSpent);
      if (!exploding) return false;
    }

    // Barrier Bubble: your Squares alone, or - Massive Bubble - a Sphere, its Ki Points with the cost.
    if (maneuver.bubble) {
      bubbling = await askBubble(actor, maneuver);
      if (!bubbling) return false;
    }

    // Environment Shift: which Quality, and who stands in its Sphere.
    if (maneuver.shiftsEnvironment) {
      shifting = await askShift(actor, maneuver);
      if (!shifting) return false;
    }

    // Simmering Temper (5): to which Square of that Quality (its file's `stepsBetween`) - let go, nothing is spent.
    const between = getTrait(maneuver.id)?.stepsBetween;
    if (between) {
      if (zonesOpen(actor)) {
        stepping = await pickSquareOf(actor, between, getTrait(between)?.name);
        if (!stepping) return false;
      }
      else ui.notifications.info(`${actor.name}: there is no map to pick a Square on - the token is moved by hand.`);
    }

    // Down Burst: which Opponents are within its Minor Sphere.
    if (maneuver.downBurst) {
      bursting = await askHide(actor, maneuver, { burst: true });
      if (!bursting) return false;
    }

    // Hide: from which Opponents.
    if (maneuver.id === "hide") {
      hiding = await askHide(actor, maneuver);
      if (!hiding) return false;
    }

    // Binding: who, not at Long Range - and never while it already holds somebody.
    if (maneuver.binds) {
      binding = askBinding(actor, maneuver);
      if (!binding) return false;
    }
    else if (maneuver.shapeshift) {
      shaping = await (await import("./chat.mjs")).askShapeshift(actor, maneuver, actionsSpent);
      if (!shaping) return false;
      // As many Actions as its window counted - one an effect; Quick Shift's 1.
      actionsSpent = Math.max(1, Number(shaping.actions) || actionsSpent);
    }
    else if (maneuver.sustained && !maneuver.togglesState && !maneuver.debilitates && !maneuver.summonsWeather) {
      sustaining = await askSustain(actor, maneuver);
      if (!sustaining) return false;
    }

    // "Additionally, if not in a High Environment, you can enter the Low Sky Environment.
    // If in a High Environment, you can increase your rank of High Environment by +/- 1
    // Rank." Which way, and whether at all - "can", so staying where you are is an answer
    // and the Defense Value is bought with the Action either way.
    //
    // Asked here, before anything is paid for, because the question depends on where the
    // character is standing and not on anything this Maneuver does.
    if (maneuver.soars) {
      soarTo = await askSoar(actor, maneuver);
      if (soarTo === null) return false;
    }

    // "You enter the Liquid Special State. If you use this Maneuver while in the Liquid
    // Special State, you exit." Read now rather than written in the file: one Maneuver
    // with two outcomes, and which it is depends on where the character already stands.
    // Thrown once its price is paid, below: refused for it, nobody is in the State for nothing.

    // "Gain any number of Holding Back Stacks... you can instead choose to remove any
    // number of them or gain more up to your maximum." One question, because both halves
    // of it come to the same thing: a new total, between nothing and your ceiling.
    if (maneuver.holdingBack) {
      const chosen = await askHoldingBack(actor, maneuver);
      if (!chosen) return false;
      // Written through the one place that clamps a Resource, rather than a second copy of
      // the clamping here.
      const { setResource } = await import("./chat.mjs");
      await setResource(actor, chosen.name, chosen.stacks);
    }

    // "You can only use this Maneuver if you are in a Grapple Maneuver as the Grappler."
    // Refused here, with the rest of what can still be taken back - before the Actions are
    // paid and before anything is asked about how many.
    const nobodyToDrain = whyNotDrain(actor, maneuver);
    if (nobodyToDrain) {
      ui.notifications.warn(nobodyToDrain);
      return false;
    }

    // Free Flowing Stance (1): "If you have not used an Attacking Maneuver this Combat Round".
    if (maneuver.noAttackThisRound && ((Number(actor.system.attacksThisRound) || 0) > 0)) {
      ui.notifications.warn(`${maneuver.name}: not after an Attacking Maneuver this Combat Round.`);
      return false;
    }

    // Neko Majin-Dama (3), (4): nothing to Integrate, or none Integrated - or (4)'s 1 Action not left.
    const noDama = (await import("./majin-dama.mjs")).whyNotMajinDama(actor, maneuver);
    if (noDama) {
      ui.notifications.warn(noDama);
      return false;
    }

    // "If you are the Grappler in a Grapple", which the entry then says again on a line
    // of its own.
    const nobodyToPin = whyNotPin(actor, maneuver);
    if (nobodyToPin) {
      ui.notifications.warn(nobodyToPin);
      return false;
    }

    // Both of these aim themselves, so a partner whose Actor is gone is a refusal here
    // rather than a card that reads a Tier of Power off nothing.
    if ((maneuver.launch || maneuver.pin || maneuver.choke || maneuver.suplex)
      && !fromUuidSync(actor.system.grapple?.partner ?? "")) {
      ui.notifications.warn(
        `${actor.name} is holding somebody who is no longer here. Let go and start again.`);
      return false;
    }

    // "Against an Opponent you are currently in a Grapple with as the Grappler."
    const nobodyToThrow = whyNotLaunch(actor, maneuver);
    if (nobodyToThrow) {
      ui.notifications.warn(nobodyToThrow);
      return false;
    }

    // How far, and how hard. Asked here because the answer is what the Maneuver costs,
    // and because backing out of it has to leave the Maneuver unused.
    if (maneuver.movement) {
      // Piloting: "it moves using its own Speeds ... (you cannot apply the effects of Rapid Movement)" but with Boost Speed.
      const vehicle = pilotedBy(actor);
      if (vehicle) crossing = await askMovement(vehicle, { rapid: hasVehicleQuality(vehicle, "boost-speed"), pilot: actor });
      else crossing = await askMovement(actor);
      if (!crossing) return false;
    }

    // "You cannot use the Grapple Maneuver if you are already in a Grapple."
    const alreadyGrappling = whyNotAnotherGrapple(actor, maneuver);
    if (alreadyGrappling) {
      ui.notifications.warn(alreadyGrappling);
      return false;
    }

    // "Target a Character within your Melee Range." The same measurement a Physical
    // Attack makes, with a different sentence around it.
    // Gigantic Grip: "If you are 3+ Size Categories larger than another Character, you cannot be targeted by their use of
    // the Grapple or Pin Maneuvers."
    if ((maneuver.grapple || maneuver.pin) && targetActor && (gripDifference(targetActor, actor) >= 3)) {
      ui.notifications.warn(`${targetActor.name} is too large for ${actor.name} to ${maneuver.pin ? "Pin" : "Grapple"}.`);
      return false;
    }
    let outOfGrasp = maneuver.grapple && targetActor
      && whyNotWithinMelee(actor, targetActor, "The Grapple Maneuver");
    // Rubbery Body's stretch, for the Grapple as for a Physical Attack.
    // Extension Attack (1): "you may increase your Melee Range by 3 Squares for the duration of that Maneuver".
    if (outOfGrasp && (actor.system.effects?.slots?.["extension.grapple"] === true)
      && !whyNotWithinMelee(actor, targetActor, "The Grapple Maneuver", 3)) outOfGrasp = null;
    if (outOfGrasp) {
      const { stretchReach } = await import("./maneuvers.mjs");
      const stretching = await stretchReach(actor, outOfGrasp,
        more => whyNotWithinMelee(actor, targetActor, "The Grapple Maneuver", more), maneuver.name);
      outOfGrasp = stretching.why;
      grappleStretched = stretching.stretched;
    }
    if (outOfGrasp) {
      ui.notifications.warn(outOfGrasp);
      return false;
    }
    // Tail Restraint: "you can take a penalty of 2(T) to your initial Grapple Check to attempt and grab their Tail" -
    // against one with the Tail Attack Maneuver or a Saiyan with a Tail.
    if (maneuver.grapple && targetActor && (await import("./racial.mjs")).tailToGrab(targetActor)) {
      tailRestraint = Boolean(await foundry.applications.api.DialogV2.confirm({
        classes: ["dbu-dialog"], window: { title: `${maneuver.name} - Tail Restraint` },
        content: `<p data-tooltip="If you do, they cannot use the Tail Attack Maneuver while in this Grapple">Grab `
          + `${Handlebars.escapeExpression(targetActor.name)}'s Tail, at -2(T) on the Grapple Check?</p>`,
        rejectClose: false
      }));
    }

    // Talk: which of its two, and against whom.
    if ((maneuver.id === "talk") && targetActor) {
      talking = await askTalk(actor, targetActor, maneuver);
      if (!talking) return false;
    }

    // Snatch: "Target an Opponent within your Melee Range who you know possesses a certain Basic Item."
    if ((maneuver.id === "snatch") && targetActor) {
      const reach = whyNotWithinMelee(actor, targetActor, maneuver.name);
      if (reach) {
        ui.notifications.warn(reach);
        return false;
      }
      snatching = await askSnatch(actor, targetActor, maneuver);
      if (!snatching) return false;
    }
    if (maneuver.feint && targetActor) feintWon = await (await import("./chat.mjs")).askFeintMaster(actor, targetActor);

    // Bluff Attack: "Target an Opponent within your Melee Range".
    const outOfBluff = maneuver.bluffs && targetActor && whyNotWithinMelee(actor, targetActor, maneuver.name);
    if (outOfBluff) {
      ui.notifications.warn(outOfBluff);
      return false;
    }

    // "Target an Opponent within your Melee Range" - the same sentence again, for the
    // Maneuver that shoves rather than grabs.
    const outOfShove = maneuver.thrust && targetActor
      && whyNotWithinMelee(actor, targetActor, "The Thrust Maneuver");
    if (outOfShove) {
      ui.notifications.warn(outOfShove);
      return false;
    }

    // Two Absolute Attacks a Combat Round. Checked here for the same reason the reach
    // is: before anything is paid, so the declaration can still be taken back.
    const noMoreAbsolute = whyNotAnotherAbsolute(actor, maneuver);
    if (noMoreAbsolute) {
      ui.notifications.warn(noMoreAbsolute);
      return false;
    }

    // Minion Acts and Single Attack (Minion Rules): its Master's Command first, and one a Round.
    const minionHeld = whyNotMinionAttack(actor, maneuver);
    if (minionHeld) {
      ui.notifications.warn(minionHeld);
      return false;
    }

  // A Villainous Maneuver's own questions, before anything is paid; what it does once its card is made (villainous.mjs).
  let villainPlan = null;
  if (isVillainousManeuver(maneuver)) {
    villainPlan = await villainousBefore(actor, maneuver);
    if (!villainPlan) return false;
  }

  // "Certain Maneuvers that can be applied onto other Maneuvers you are doing." Asked
  // last of the questions that can still be walked away from, and paid first of the
  // things that are paid - so whatever a Modifier does is in place before the Maneuver it
  // was applied to is declared.
  // A Technique's Area is what its features build, and Pinpoint Precision opens the Called Shot to
  // it against one target - both decide what the Modifiers below may be.
  if (maneuver.signature && !maneuver.signatureTechnique && declared) {
    const built = buildArea({ profiles: [declared.profile, maneuver.secondProfile].filter(Boolean),
      features: declared.advantages ?? [], choices: maneuver.featureChoices ?? {},
      weaponSteps: Number(declared.weapon?.magnitude) || 0, superProfile: maneuver.superProfile ?? "" }).area;
    const aimed = 1 + (declared.extraTargets?.length ?? 0);
    const pinpoint = (declared.advantages ?? []).includes("pinpoint-precision")
      && !(declared.advantages ?? []).includes("concentrated-strike")
      && built && (magnitudeIndex(built) <= MAGNITUDES.indexOf("standard")) && (aimed === 1);
    maneuver = { ...maneuver, area: built, pinpointCalledShot: Boolean(pinpoint) };
  }

  const modifiers = await askModifiers(actor, maneuver, targetActor, declared?.windowPicks?.modifiers);
  if (!modifiers) return false;
  // Consolidated Strike: "To use this Signature Technique, you must apply the Called Shot Modifier
  // Maneuver to this Attacking Maneuver. If you cannot ... then you cannot use this Signature
  // Technique." Nothing has been paid yet, so refusing here costs nothing.
  if ((maneuver.advantages ?? []).includes("consolidated-strike")
    && !modifiers.some(entry => (entry.modifier?.id ?? entry.id) === "called-shot")) {
    ui.notifications.warn(`${maneuver.name}: Consolidated Strike - it must be made with Called Shot.`);
    return false;
  }
  // United Attack (the Disadvantage): "you must first ask consent from one of your Allies who possesses
  // this Signature Technique." Whom is asked now, before anything is paid; they answer on the card.
  if (declared && maneuver.signature && !maneuver.signatureTechnique
    && (maneuver.advantages ?? []).includes("united-attack")) {
    const partner = await askUnitedPartner(actor, maneuver, declared);
    if (!partner) return false;
    declared = { ...declared, unitedWith: partner };
  }

  // What the Weapon does, again with what was applied to the attack - Precision's "any Called
  // Shot made using this Weapon".
  if (weaponItem) {
    declared = { ...declared, weapon: armedWith(actor, weaponItem, declared, modifiers, targetActor, weaponForm) };
    // Burst Fire: "you may spend any number of Actions, this Attacking Maneuver gains an Energy
    // Charge for each Action spent" - asked now, spent with the rest below.
    if (declared.weapon.burstFire) {
      burstActions = await askBurstFire(actor, maneuver, actionsSpent, declared.weapon.name, declared);
      if (burstActions === null) return false;
      if (burstActions) {
        declared = { ...declared, weapon: { ...declared.weapon,
          energyCharges: (declared.weapon.energyCharges ?? 0) + burstActions } };
      }
    }
  }

  // A Profile that borrows a Weapon Category - Elemental (Earth)'s Bludgeoning, (Wind)'s Slashing -
  // as though made with a Weapon. With a Weapon of a Category of its own as well: "you must choose
  // which Weapon Category's effects are applied at Attack Declaration".
  const lends = declared && PROFILES[declared.profile]?.borrowsCategory;
  if (lends) {
    const context = { profile: declared.profile, kiWager: declared.kiWager ?? 0, target: targetActor,
      area: declared.area ?? PROFILES[declared.profile]?.area ?? null,
      sizes: Object.keys(DBUCharacterData.SIZES), getTrait, source: PROFILES[declared.profile].label };
    const lent = borrowedCategory(lends, actor, context);
    let takeLent = true;
    if (weaponItem && declared.weapon?.category && (declared.weapon.category !== lends)) {
      const which = await (await import("./maneuvers.mjs")).declareWait(actor, declared, "weaponCategory", {
        classes: ["dbu-dialog"], window: { title: "Weapon Category" }, content: "",
        buttons: [{ action: "weapon", label: declared.weapon.categoryName },
          { action: "lent", label: lent?.categoryName ?? lends }, { action: "cancel", label: "Cancel" }],
        rejectClose: false
      }, { none: "weapon", place: "options" });
      if (!["weapon", "lent"].includes(which)) return false;
      takeLent = (which === "lent");
    }
    if (takeLent) {
      // The Weapon's own Category put aside for the one borrowed; its Qualities stay.
      const own = weaponItem ? armedWith(actor, weaponItem, declared, modifiers, targetActor,
        { ...(weaponForm ?? activeForm(weaponItem.system.crafted)), category: "" }) : null;
      declared = { ...declared, weapon: withBorrowed(own && { ...own,
        energyCharges: (own.energyCharges ?? 0) + burstActions }, lent) };
    }
  }

  // Weapon Arts (2): "If you use a Signature Technique of the Energy or Magic Foundation while wielding a Physical Weapon (except a
  // Shield), you may apply the effects of that Weapon's Weapon Category to that Attacking Maneuver" - asked, once a Round; borrowed
  // as Spirit Sword's is, the attack still Unarmed.
  declared = await askWeaponArts(actor, maneuver, declared, targetActor);

  // Massive Tornado: "While you are Spinning, increase ... the AoE of the Sweeping Profile by 1 Magnitude."
  if ((String(declared?.profile ?? "") === "sweeping") && actor.getFlag?.("dbu-ttrpg", "spinning")?.massive) {
    const area = declared.area ?? PROFILES.sweeping?.area ?? null;
    if (area) declared = { ...declared, area: { ...area, magnitudeSteps: (Number(area.magnitudeSteps) || 0) + 1 } };
  }

  if (declared?.weapon) {
    // Its Area, however many Magnitudes larger the Weapon makes it.
    const area = declared.area ?? PROFILES[declared.profile]?.area ?? null;
    if (area && declared.weapon.magnitude) {
      declared = { ...declared, area: { ...area,
        magnitudeSteps: (Number(area.magnitudeSteps) || 0) + declared.weapon.magnitude } };
    }
  }
  // Greed of the Hera's and Mage's: a Cone or a Line where there is no AoE, then Magnitudes - each asked once a Round.
  if (declared && maneuver.attacking) declared = await (await import("./maneuvers.mjs")).askBoughtAreas(actor, maneuver, declared, { target: targetActor, others: extraTargets });
  // Mighty Magic (3)(4): Cataclysmic or Complete Annihilation on a Magic Attack - asked once its AoE is known.
  if (declared && maneuver.attacking) ({ maneuver, declared } = await magicSuperProfile(actor, maneuver, declared));
  // Surging (3): your Focus, or an AoE that includes them.
  const unfocused = declared ? (await import("./maneuvers.mjs")).whyNotFocus(actor, maneuver, declared, targetActor) : "";
  if (unfocused) {
    ui.notifications.warn(unfocused);
    return false;
  }

  // One Maneuver held at a time: the character has one place to keep it, and a second
  // holding would quietly throw the first away.
  const held = modifiers.find(entry => entry.modifier.delays);
  if (held && delayedManeuver(actor)) {
    ui.notifications.warn(
      `${actor.name} is already holding ${actor.system.delayed.name}. Use it or let their `
      + "turn come round before holding another.");
    return false;
  }

  // All Out's Ki Wager, in place of the one typed.
  const allOut = asAllOut(actor, maneuver, declared, modifiers.reduce((sum, entry) => sum + (Number(entry?.ki) || 0), 0));
  if (allOut) ({ maneuver, declared } = allOut);

  // Hidden: an attack at an Oblivious one's Hidden - only as an AoE that targets another too, or a Sphere of Huge or more on its
  // user - asked now it is declared, before anything is paid.
  if (declared && targetActor) {
    const { hiddenAimRefusal } = await import("./hidden.mjs");
    const aimed = [...new Map([targetActor, ...Array.from(game.user.targets ?? []).map(token => token.actor)]
      .filter(other => other && (other.uuid !== actor.uuid)).map(other => [other.uuid, other])).values()];
    const refused = hiddenAimRefusal(actor, aimed, declared.area ?? declared.technique?.area ?? PROFILES[declared.profile]?.area ?? null);
    if (refused) {
      ui.notifications.warn(refused);
      return false;
    }
  }

  // A Movement's price is what was chosen rather than what the file lists: "N/A", until
  // you decide to go faster. Everything else pays what its Profile and its effects say.
  let price = crossing
    ? movementKiCost(actor, crossing)
    // "6(T) for each Action spent" - Explosion Sorcery's -, what is taken off it once.
    : kiCostForActions(maneuver, declared, actor, actionsSpent) + (Number(sustaining?.extraKi) || 0) + (Number(bubbling?.extraKi) || 0)
      // Free Flowing Stance (2): "Increase the Ki Point Cost of Attacking Maneuvers that target you by 1(T) for each Action
      // spent" - the one aimed at, their Tier.
      + ((declared && targetActor) ? (Number(targetActor.system?.conditions?.["free-flowing-stance-mark"]) || 0)
        * Math.max(1, Number(targetActor.system?.tierOfPower) || 1) : 0);
  // Piloting a Vehicle: its Movement priced at its Tier and Speeds (the user's) - paid by it, as its attacks are (spendManeuverCost).
  if (crossing && pilotedBy(actor)) price = movementKiCost(pilotedBy(actor), crossing);
  // Energy Control: 2(T) off, a rank of Homing - asked before anything is paid.
  if (!crossing) {
    const control = await (await import("./chat.mjs")).energyControlAsk(actor, maneuver, declared, price);
    price = Math.max(0, price - control.discount);
    // What is no Ki Point Cost: its Ki Wager, and what an effect had them spend on it.
    const wagerPart = apartFromKiCost(declared);
    price = await askSpiritualApprentice(actor, maneuver, declared, price);
    // Villainous Form (3): an Evil Technique's Ki Point Cost paid with half as many Evil Points instead, asked - its Ki Wager still paid.
    // Chosen on the Ki Point Cost's chip (EP) - not asked again; its Ki Wager paid in Ki.
    const paidWith = (declared && maneuver.attacking) ? (await import("./maneuvers.mjs")).givenTechniquePayment(actor, maneuver) : "";
    if (paidWith && (price > wagerPart) && (declared?.costPool === "ep")) {
      const half = Math.floor((price - wagerPart) / 2);
      const held = Number(actor.system.resources?.[paidWith]?.stacks) || 0;
      const { setResource } = await import("./chat.mjs");
      if (held >= half) {
        await setResource(actor, paidWith, held - half);
        price = wagerPart;
        declared = { ...declared, costPool: "ki" };
      }
    }
    if (control.homing && declared) declared = { ...declared, energyHoming: true };
    // All Out's wager is what its cost leaves, as that came to for this use.
    if (allOut) {
      const listed = Math.max(0, price - wagerPaidInKi(declared));
      ({ maneuver, declared } = asAllOut(actor, maneuver, declared, modifiers.reduce((sum, entry) => sum + (Number(entry?.ki) || 0), 0), listed));
      price = listed + wagerPaidInKi(declared);
    }
  }

  // A wager paid in Life shares the Capacity with the Ki, so both are checked before
  // either is spent.
  // The Ki Point Cost's share of that Capacity: half of it where Divine Ki pays it (the user's, 2026-12-04: DKP "only half the Capacity").
  const costCapacity = costCapacityOf(actor, maneuver, declared, price);
  const lifeProblem = crossing ? null : lifeWagerProblem(actor, declared, costCapacity);
  if (lifeProblem) {
    ui.notifications.warn(lifeProblem);
    return false;
  }

  // Its own price affordable before a Modifier is paid (the user's report, 2026-11-29: a Called Shot's Action and its once a Round spent
  // on a Signature Technique whose Ki could not be paid) - the Modifiers' Ki counted with it.
  const modifiersKi = modifiers.reduce((sum, entry) => sum + (Number(entry?.ki) || 0), 0);
  const short = crossing ? "" : priceShort(actor, maneuver, declared, price + modifiersKi, modifiersKi);
  if (short) {
    ui.notifications.warn(`${actor.name} cannot pay for ${maneuver.name}: ${short}.`);
    return false;
  }

  if (!await applyModifiers(actor, modifiers, { maneuver, declared })) return false;

  // The Ki an Energy-Suction Device stores may pay for the whole of an Energy or Magic
  // attack instead, off the character's Capacity.
  // What paying takes, kept on the attack - Divine Counter cancels one and gives it back.
  const before = poolSnapshot(actor);
  const fromStore = crossing ? false : await payFromStore(actor, maneuver, declared, price);
  // The rest by the Ki Point Cost's chip (spendManeuverCost reads `costPool`) - asked there where no window was drawn.
  if (declared?.costPool) maneuver = { ...maneuver, costPool: ["ep", "sk"].includes(declared.costPool) ? "ki" : declared.costPool };
  if (fromStore === null) return false;

  // A Movement's Ki taken from a worn Jetpack as far as it goes, and the rest from the
  // character - whose part alone counts against their Capacity. The character's part is
  // paid first, since that is the half that can be refused.
  // Piloting: the Vehicle's Ki pays its Movement (spendManeuverCost) - no Jetpack of its Pilot's.
  const moving = (crossing && !pilotedBy(actor)) ? movementPayment(Array.from(actor.items ?? []), price)
    : { store: null, fromStore: 0, fromSelf: price };
  // Perfect Strike: the full Ki Cost is paid, and Capacity takes half of it - the wager as usual.
  const perfect = !crossing && maneuver.ultimate && ["simple"].includes(declared?.profile)
    && (declared?.advantages ?? []).includes("perfect-strike");
  // Desperation's Life Points in the wager are not Ki (spendLifeWager pays them).
  const wagered = (declared?.wagerFromLife || declared?.wagerFromDivine) ? 0
    : Math.max(0, (Number(declared?.kiWager) || 0) - desperationLifeOf(declared));
  // All Out's wager ignores the Capacity still.
  if (perfect) maneuver = { ...maneuver, capacityCost: moving.fromSelf - Math.ceil((moving.fromSelf - wagered) / 2) - (declared?.wagerIgnoresCapacity ? wagered : 0) };
  // God Strike: the Basic Attack it makes pays as any - in Ki Points, or in Divine Ki as the sheet says.
  if (maneuver.godStrike) maneuver = { ...maneuver, godManeuver: false };
  // A God Maneuver's Ki Wager is "two different instances of paying": paid apart, as any Ki Points are (spendManeuverCost).
  if (maneuver.godManeuver && wagered) maneuver = { ...maneuver, wagerApart: wagered };
  // Any attack's Ki Wager by its own chip where unlike the Ki Point Cost's (the user's, 2026-11-29): Ki for the one, Narrative Stamina for the
  // other - "two instances of paying Ki", paid apart (spendManeuverCost).
  else if (wagered && ["ki", "ns"].includes(declared?.wagerPool) && (declared.wagerPool !== (maneuver.costPool || "ki"))) {
    maneuver = { ...maneuver, wagerApart: wagered, wagerPool: declared.wagerPool };
  }
  // An Adversary asked whether its Narrative Stamina pays, and answering no (adversary.mjs asksStamina): paid in Ki alone.
  if (declared && (declared.payStamina === false)) maneuver = { ...maneuver, noStamina: true };
  // Its Minimum Ki Point Cost, for what is taken off it as it is paid.
  if (maneuver.attacking && declared) {
    maneuver = { ...maneuver, kiFloor: (await import("./maneuvers.mjs")).attackKiFloor(maneuver, declared, actor), kiApart: attackKiApart(declared), divineProfile: declared.profile };
  }
  if (!fromStore && !await spendManeuverCost(actor, maneuver, moving.fromSelf)) return false;
  // And God Strike its own price apart: 1/4 of the Profile it applies, in Divine Ki - the attack's given back without it.
  const godPart = crossing ? 0 : godStrikeCost(maneuver, actor);
  if (godPart && !await spendManeuverCost(actor, { id: `${maneuver.id}.applied`, name: maneuver.name, godManeuver: true },
    godPart)) {
    if (!fromStore) await refundManeuverCost(actor, { ...maneuver, kiCost: moving.fromSelf });
    return false;
  }
  if (moving.store) {
    await moving.store.update({
      "system.charges": (Number(moving.store.system.charges) || 0) - moving.fromStore });
  }
  if (!crossing) await spendLifeWager(actor, declared);
  if (!crossing && declared) declared = { ...declared, paid: paidSince(actor, before) };
  // Lifeless Weapon (4): its Life Points to 0 as it is paid for - "not Defeated until after concluding the Attacking Maneuver", held as
  // Final Chance's.
  if (declared?.lifelessLife) {
    await actor.update({ "system.life.value": 0, "flags.dbu-ttrpg.ownDefeat": true }, { dbuDefeatHeld: true });
    await actor.setFlag("dbu-ttrpg", "finalChance", "pending");
  }
  if (declared?.finalChanceLife) {
    // Their own effect taking them to 0 - Revenge Bomber's (3).
    await actor.update({ "system.life.value": 0, "flags.dbu-ttrpg.ownDefeat": true }, { dbuDefeatHeld: true });
    await actor.setFlag("dbu-ttrpg", "finalChance", "pending");
    declared = { ...declared, kiWager: (Number(declared.kiWager) || 0) + declared.finalChanceLife };
  }

  // Empower hands Ki over before anything is recorded, so backing out of the amount
  // leaves the Maneuver unused rather than spent on nothing.
  // The State it throws, its Ki paid: given back where the State will not have them.
  if (maneuver.togglesState) {
    const { setState } = await import("./conditions.mjs");
    const wasIn = (Number(actor.system.states?.[maneuver.togglesState]) || 0) > 0;
    if (!await setState(actor, maneuver.togglesState, wasIn ? 0 : 1)) {
      await refundManeuverCost(actor, { ...maneuver, kiCost: moving.fromSelf });
      return false;
    }
    toggled = wasIn ? "out" : "in";
    // Extra Arms: applied while it is what put you there, which is what its upkeep and Faked Extra Arms read.
    const toggler = actor.items?.get(maneuver.itemId);
    if (toggler?.system?.unique?.sustained) await toggler.update({ "system.unique.applied": toggled === "in" });
  }

  // Feint Master (3): whom it was at, and the once an Encounter where taken - the Feint paid for.
  if (maneuver.feint && targetActor) await (await import("./chat.mjs")).feintKept(actor, targetActor, feintWon);

  if (maneuver.empower && !await transferKi(actor, targetActor, actionsSpent, { spiritSurge: Boolean(maneuver.spiritSurge) })) return false;

  if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);
  if (burstActions) await spendActions(actor, burstActions);
  // Giga Flare's and Super Combination's own Actions, asked at declaration.
  if (declared?.extraActions) await spendActions(actor, declared.extraActions);
  // Counted as used - for every effect and for its /Round and /Encounter limits - once its Strike and the defences against it are rolled
  // (the user's, 2026-12-03): an attack's uses noted on its card (`pendingUse`) and written then (chat.mjs settlePendingUse). Its Ki and
  // Actions are paid now, as they were; anything not an attack with a Strike, counted now.
  const deferUse = Boolean(declared) && !atFeature && !held;
  const pendingUse = { entries: [], flags: {} };
  const recordUse = async (what, entries = null) => {
    if (!deferUse) return entries ? actor.update({ "system.usedManeuvers": [...(actor.system.usedManeuvers ?? []), ...entries] })
      : recordManeuverUse(actor, what);
    const record = entries ? { entries, flags: {} } : (await import("./maneuvers.mjs")).maneuverUseRecord(what);
    pendingUse.entries.push(...record.entries);
    Object.assign(pendingUse.flags, record.flags);
  };
  await recordUse(maneuver);
  // A Signature Technique's own bookkeeping: the Ultimate count, an Ascended one's Encounter, the
  // Round's Fake Out.
  if (maneuver.signature && !maneuver.signatureTechnique) {
    // Flexible Technique (2)'s other Profile: another Technique - its own Round's use not this one's.
    // Under the Technique's own id - the door's (`signature-technique`) is what throughSignatureTechnique left on it, and its Round's use
    // and an Ascended one's Encounter are read by the Technique's (technique-use.mjs whyNotTechnique, usedThisRoundTwice).
    const ownItem = maneuver.itemId ? actor.items.get(maneuver.itemId) : null;
    const entries = techniqueUseEntries(ownItem ? { ...maneuver, id: definitionOf(ownItem).id } : maneuver, { ascended: Boolean(maneuver.ascended) })
      .filter(entry => !(declared?.flexibleProfile && entry.endsWith(".technique")));
    if (entries.length) await recordUse(maneuver, entries);
  }

  // What drawing a Weapon, or putting one away, left for this Maneuver - Quick Draw's and the
  // Sheath/Holster's - taken now, whether this is an attack or not: Quick Draw's Strike is only
  // for "your next Maneuver".
  const drawn = drawnRows(actor, maneuver, weaponItem?.id ?? "", Boolean(declared));
  if (drawn.spent.length) await actor.updateEmbeddedDocuments("Item", drawn.spent);

  // "Delay its use but pay the Action Cost and KP Cost immediately." Everything that
  // costs has been paid by here and nothing below it has happened yet, which is exactly
  // where a held Maneuver stops: no script, no Profile spent, no card of its own.
  if (held) return holdManeuver(actor, maneuver, held, actionsSpent);
  // A Signature Technique thrown through its Maneuver spends a use of both, where it has
  // one of its own: the Maneuver's limit is across every Technique, and the Technique's
  // is on that Technique.
  if (maneuver.through) await recordUse(maneuver.through);
  if (deferUse && (pendingUse.entries.length || !foundry.utils.isEmpty(pendingUse.flags))) declared = { ...declared, pendingUse };

  // "Target an Opponent. They become Analyzed until the end of your next turn." The mark
  // sits on them and the clock sits on you, because the turn the entry names is yours -
  // and that clock is also the record of who Analyzed whom.
  // Flexible Planning: an Opponent more, and which of Analytic Fighter's in use - asked first, in one window.
  const analyzing = (maneuver.analysis && targetActor) ? await (await import("./chat.mjs")).askAnalysisPlan(actor, targetActor) : [];
  for (const each of analyzing) await analyze(actor, each);
  // What answers it - Analytic Fighter's Options: Automatic, or asked in a window. Once for all it reached (the user's).
  if (analyzing.length) {
    await (await import("./chat.mjs")).answerFor(actor, "analysis", { opponentUuid: analyzing[0].uuid,
      opponentUuids: analyzing.map(each => each.uuid) });
    await (await import("./chat.mjs")).analysisDone(actor);
  }

  // "Target an Opponent, that Opponent becomes 'Seen' until the end of your next turn."
  // The same split Analysis uses: the mark is theirs and the clock is yours.
  if (maneuver.intuit && targetActor) await markSeen(actor, targetActor);

  // "Increase your Strike Rolls by 1(T) until the end of your turn." Granted here rather
  // than from the Maneuver's own script, because what grants it is a choice made at this
  // moment and a script has no way to be told which options were taken. The bonus itself
  // is in the file, as a passive reading the Resource - which is where a reader looks for
  // the rule.
  if (crossing?.rapid) await takeRapidMovement(actor);
  // Acrobat Star (3): the Flip used Prone - standing instead of moving, asked.
  const stood = (maneuver.id === "flip") ? await askAcrobatStand(actor) : false;
  // Tiny Target: an Opponent 2+ Size Categories larger, whose Melee Range you were in.
  if (crossing?.rapid) await (await import("./chat.mjs")).tinyTarget(actor);
  // "If you use the Movement Maneuver while Hidden through the effect of Fake Death, you stop being Hidden."
  if (crossing) await (await import("./hidden.mjs")).endFakeDeath(actor, "used the Movement Maneuver");
  // Terrifying Speed (1): the Movement Maneuver used this Combat Round.
  if (crossing && game.combat?.started) {
    await actor.setFlag("dbu-ttrpg", "movedRound", `${game.combat.id}:${game.combat.round ?? 0}`);
    // Speedster (4)'s, spent.
    if (crossing.free) await actor.setFlag("dbu-ttrpg", "speedsterBoostRound", `${game.combat.id}:${game.combat.round ?? 0}`);
    // Rocket Sleeves (3): "If you use the Rapid Movement option of the Movement Maneuver, increase your Dodge Rolls by 1(T) until the start of
    // your next turn" (the site's update, 2026-12-17) - asked, once a Round.
    const rocketRound = `${game.combat.id}:${game.combat.round ?? 0}`;
    if (crossing.rapid && (actor.system.effects?.slots?.["rocket.boost"] === true)
      && (actor.getFlag("dbu-ttrpg", "rocketRound") !== rocketRound)
      && await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${actor.name} - Rocket Sleeves` },
        content: "<p data-tooltip=\"Once a Round\">Dodge 1(T) till your next turn begins?</p>", rejectClose: false })) {
      await actor.setFlag("dbu-ttrpg", "rocketRound", rocketRound);
      const { setCondition } = await import("./conditions.mjs");
      const { expiresAt } = await import("./effects/moments-runtime.mjs");
      await setCondition(actor, "rocket-dodge-mark", 1);
      await expiresAt(actor, "rocket-dodge-mark", "start-of-next-turn");
    }
    // Mimicry of Rending Claws (3): "during a turn in which you moved your Boosted Speed" - this turn.
    if (crossing.speed === "boosted") await actor.setFlag("dbu-ttrpg", "boostedTurn", `${game.combat.id}:${game.combat.round}:${game.combat.turn}`);
    // Monstrous Ascension (4)'s "this Combat Round".
    if (crossing.speed === "boosted") await actor.setFlag("dbu-ttrpg", "boostedRound", `${game.combat.id}:${game.combat.round}`);
  }

  // And the Profile it was made with, if this is the Maneuver that limit is about. Only
  // inside a Combat Round: there are no rounds outside an Encounter, so nothing would
  // clear the tally and a Profile used once would be spent for ever.
  if (game.combat?.started) await recordProfileUse(actor, maneuver, declared?.profile);

  // Whatever was charged into this one comes with it, and the charging ends here -
  // Guard Down with it. Only for the Maneuver that was actually declared: throwing a
  // different attack cannot collect somebody else's charges, and cannot happen anyway.
  // Critical Point (2): the declared Attacking Maneuver, thrown in the Round its Energy Charge was primed.
  if (maneuver.itemId && (maneuver.itemId === actor.system.charging?.maneuverId) && declared
    && (actor.getFlag?.("dbu-ttrpg", "criticalPointRound") === `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`)) {
    declared = { ...declared, primed: true };
  }
  // Concentrated Energy (4): the attack the Energy Charge Maneuver declared.
  const fromCharge = Boolean(maneuver.itemId && (maneuver.itemId === actor.system.charging?.maneuverId));
  const chargeMark = fromCharge ? (actor.system.charging.mark ?? "") : "";
  const charges = ((maneuver.itemId && (maneuver.itemId === actor.system.charging?.maneuverId))
    ? await collectCharges(actor)
    : 0)
    // Finish Sign: "When you use your declared Signature Technique, you must convert all of your Finisher stacks into
    // Energy Charges for that Signature Technique."
    + (maneuver.signature ? await (await import("./chat.mjs")).spendFinisher(actor, maneuver.itemId) : 0)
    // Favored Technique (1): "When you use your Favored Technique through the Signature Technique Maneuver, it gains an
    // Energy Charge."
    + ((((maneuver.id === "signature-technique") || maneuver.godFinisher) && declared && !declared.flexibleProfile
      && (actor.system.effects?.slots?.["favored.technique"] === true)
      && favoredOf(actor, maneuver.itemId)) ? 1 : 0);

  // The height, now that it is certain to happen. The mark is the file's - `[on used]`
  // gains it and clocks it - and this is the half a script cannot do: a rank is a field,
  // and which one it becomes was answered before anything was paid for.
  //
  // "Where if it would become 0 then you enter the normal Battle Environment for the
  // Square you are occupying" needs nothing of its own: Rank 0 is the ground, and the
  // Battle Environment on the character is the one they have been over the whole time.
  if (maneuver.soars && (soarTo !== false)) {
    await actor.update({ "system.battlefield.highEnvironment": soarTo });
  }
  // Winged Beast (4): "If you use the Soar Maneuver, you may use any Standard Maneuver with an Action Cost of 1 Action immediately
  // afterwards as an Out-of-Sequence Maneuver" - the Maneuvers tab's Out of Sequence turned on at 1 Action; once an Encounter.
  if (maneuver.soars && (actor.system.effects?.slots?.["winged.afterSoar"] === true)) {
    const encounter = game.combat?.id ?? "none";
    if (actor.getFlag?.("dbu-ttrpg", "wingedEncounter") !== encounter) {
      await actor.update({ ...outOfSequenceGranted(1), "flags.dbu-ttrpg.wingedEncounter": encounter });
    }
  }

  // Declared, now that it is certain to happen. An effect answering this reads the
  // Maneuver and who it is aimed at.
  // What answers it, and what that puts on the attack - as out of sequence too (declarationTaken).
  const taken = await declarationTaken(actor, maneuver, targetActor, declared, { actionsSpent, holding: true });
  declared = taken.declared;
  const { declaring, momentCharges, poolsBefore } = taken;

  // A Magical Unique Ability used: this Combat Round's, for True God of Magic (5).
  if (magicalUnique(maneuver) && game.combat?.started) {
    await actor.setFlag("dbu-ttrpg", "magicalUniqueRound", `${game.combat.id}:${game.combat.round ?? 0}`);
  }
  // Its price in stacks, paid now it is certain to happen (`stacksCost`) - spent, as Overwhelm's Moment hears it.
  let resourcesBefore = null;
  {
    const [costName, costCount] = String(getTrait(maneuver.id)?.stacksCost ?? "").trim().split(/\s+/);
    if (costName) {
      resourcesBefore = foundry.utils.deepClone(actor.system.resources ?? {});
      const { spendStacks } = await import("./chat.mjs");
      await spendStacks(actor, costName, Number(costCount) || 1);
    }
  }

  // "Your Signature Techniques are considered Counter Maneuvers for your effects" (`signature.asCounter` - Prismatic Light (2)).
  if (maneuver.signature && !maneuver.signatureTechnique && (actor.system.effects?.slots?.["signature.asCounter"] === true)) {
    const { answerCounter, counterUsed } = await import("./chat.mjs");
    await answerCounter(actor);
    await counterUsed(actor, maneuver.id);
  }

  // Its price in Counter Actions, paid now; what it hands over "is considered a Counter Maneuver for all of your effects" where its file
  // says so (`countsAsCounter: true`) - those answering one asked, and held while it lasts (chat.mjs answerCounter).
  if (counterPrice) {
    if (!await spendActions(actor, counterPrice, "counter")) return false;
    if (getTrait(maneuver.id)?.countsAsCounter === true) {
      const { answerCounter, counterUsed } = await import("./chat.mjs");
      await answerCounter(actor);
      await counterUsed(actor, maneuver.id);
    }
  }

  // And what this Maneuver itself does, which is a different question: `declare-maneuver`
  // is heard by everything the character holds, and this is heard only by the Maneuver
  // being used. Scoped by the Item's own id, which is what `only` is for - and one handed over from the library, held by nobody
  // (Telekinesis's Throw), has no script of theirs to run: unscoped, it would run every `on used` they own.
  const usedMoment = !maneuver.itemId ? null : await fireMoment(actor, "on-used", {
    maneuver,
    // What the player gave it, for a Maneuver that asked. Readable in its own script as
    // `actionsSpent`, and one everywhere else.
    actionsSpent,
    // What it cost, as paid - its own script's `paid` (Divine Flame's "regain Ki Points equal to the Divine Ki Points spent on this
    // Maneuver"); nothing where it was held and paid before.
    paid: fromStore ? 0 : Math.max(0, Number(price) || 0),
    targets: targetActor ? [targetActor] : []
  }, { only: maneuver.itemId, quiet: true });
  // What it was to hand over not taken - its window closed: its Counter Actions and its use back, nothing posted.
  // And one that is free and does that one thing alone (S-Cells' Power Up, Cycle of Pain and Power (4)'s Life for Ki): nothing was done.
  if (usedMoment?.declined && (counterPrice || [true, "all"].includes(getTrait(maneuver.id)?.handsOver)
    || (!price && !actionCostOf(maneuver).amount && doesOneThing(maneuver.id)))) {
    if (counterPrice) await refundActions(actor, counterPrice, "counter");
    // One that only hands over, all it cost back (`handsOver: all` - Concentrated Blue's Energy Charge, its window closed).
    if (getTrait(maneuver.id)?.handsOver === "all") {
      if (price && !fromStore) await refundManeuverCost(actor, { ...maneuver, kiCost: price });
      if (!outOfSequence) await refundActions(actor, actionCostOf(maneuver).amount, actionCostOf(maneuver).kind);
      // Its price in stacks too (`stacksCost` - Chosen by the Speed (2)'s Speed Blitz).
      const [stack, many] = String(getTrait(maneuver.id)?.stacksCost ?? "").trim().split(/\s+/);
      if (stack) await (await import("./chat.mjs")).setResource(actor, stack, (Number(actor.system.resources?.[stack]?.stacks) || 0)
        + Math.min(Number(many) || 1, Number(resourcesBefore?.[stack]?.stacks) || 0));
      // And what else paid for the rest of it (Over-Maximum for Overwhelm).
      for (const { name } of (stack ? (await import("./effects/conditions.mjs")).payersOf(actor, stack) : [])) {
        const paid = (Number(resourcesBefore?.[name]?.stacks) || 0) - (Number(actor.system.resources?.[name]?.stacks) || 0);
        if (paid > 0) await (await import("./chat.mjs")).setResource(actor, name, Number(resourcesBefore[name].stacks) || 0);
      }
      // And the Life Points its own script took (Sparks of Red (4)'s 4(bT)): no higher than they were.
      const took = -(usedMoment.slots?.["life.value"]?.parts ?? []).filter(part => (part.op === "add") && (Number(part.value) < 0)).reduce((sum, part) => sum + Number(part.value), 0);
      const lifeNow = Number(actor.system.life?.value) || 0;
      if ((took > 0) && (lifeNow < poolsBefore.life)) await actor.update({ "system.life.value": Math.min(poolsBefore.life, lifeNow + took) }, { ...GIVEN_BACK });
      // And what it did on the way down through a Health Threshold.
      if (took > 0) await crossingBack(actor, poolsBefore.crossing);
    }
    const uses = [...(actor.system.usedManeuvers ?? [])];
    const at = uses.lastIndexOf(`${maneuver.usageLimit?.per}:${maneuver.id}`);
    if (at >= 0) await actor.update({ "system.usedManeuvers": uses.filter((entry, index) => index !== at) });
    return false;
  }
  // Priced in Revenge Points, and not given back: what answers those spent (Hate Empowerment (2)).
  {
    const [costName, costCount] = String(getTrait(maneuver.id)?.stacksCost ?? "").trim().split(/\s+/);
    if (costName === "revengepoints") await (await import("./chat.mjs")).revengeSpent(actor, Number(costCount) || 1);
  }
  // The Hype Maneuver used - Show Stopping Performance's Options: Automatic, or asked in a window. Before its card, so what
  // they give back is said on it, and before the last Maneuver is written over (Explosive Performance's).
  // The Brace used - Team Survivalist (3): Automatic, or asked in a window.
  if (maneuver.id === "brace") await (await import("./chat.mjs")).answerFor(actor, "brace");
  if (maneuver.id === "hype") await (await import("./chat.mjs")).askDynamicHype(actor);
  const hyping = (maneuver.id === "hype") ? await (await import("./chat.mjs")).answerFor(actor, "hype") : null;
  const gains = (await import("./chat.mjs")).gainsHtml(actor, poolsBefore, [usedMoment?.slots, declaring?.slots, hyping?.slots]);

  // A Launch aims itself: the Character being thrown is the one already being held, and
  // asking for a target would be asking a question with one answer. Known to be there,
  // since a Grapple with nobody in it was refused above.
  // What the United Attack Disadvantage gives back if the Ally asked does not join: "regain your Action
  // and Ki Points spent on this Signature Technique Maneuver".
  // What making it took, all of it, for Instantaneous Control's Cancel (the user's): its Actions, its Ki and Capacity (a Ki Wager
  // with them), and the /Round and /Encounter uses it and what was applied to it counted.
  if (declared) {
    const added = (before, now) => { const left = [...before]; return now.filter(entry => {
      const at = left.indexOf(entry); if (at < 0) return true; left.splice(at, 1); return false; }); };
    declared = { ...declared, refund: { ...(declared.paid ?? {}),
      actions: outOfSequence ? 0 : actionCostOf(maneuver, actionsSpent).amount, kind: actionCostOf(maneuver, actionsSpent).kind,
      extraActions: (Number(declared.extraActions) || 0) + (Number(burstActions) || 0),
      used: added(usesBefore.used, actor.system.usedManeuvers ?? []),
      round: added(usesBefore.round, actor.system.talentUses?.round ?? []),
      encounter: added(usesBefore.encounter, actor.system.talentUses?.encounter ?? []) } };
  }
  if (declared?.unitedWith) {
    declared = { ...declared, unitedWith: { ...declared.unitedWith, paid: {
      ki: fromStore ? 0 : moving.fromSelf,
      capacity: fromStore ? 0 : (Number.isFinite(maneuver.capacityCost) ? maneuver.capacityCost : moving.fromSelf),
      actions: outOfSequence ? 0 : actionCostOf(maneuver, actionsSpent).amount,
      kind: actionCostOf(maneuver, actionsSpent).kind,
      extraActions: (Number(declared.extraActions) || 0) + (Number(burstActions) || 0)
    } } };
  }
  // Fake Out and Trick Attack: their Clash cards posted before the attack's (the user's) - aimed at it once it is made, below.
  const earlyClashes = (declared && maneuver.signature && !maneuver.signatureTechnique)
    ? await postTechniqueClashes(actor, maneuver, declared.advantages ?? maneuver.advantages ?? [],
        [targetActor, ...[...extraTargets, ...(declared.extraTargets ?? [])].map(entry => fromUuidSync(entry?.uuid ?? ""))])
    : [];
  const card = maneuver.suplex
    ? await (await import("./chat.mjs")).postMightClash(actor, fromUuidSync(actor.system.grapple.partner), {
        maneuverName: maneuver.name,
        reason: `Win: down to the Battle Environment below, and ${fromUuidSync(actor.system.grapple.partner)?.name ?? "they"} `
          + "takes Ground Collision - doubled.",
        grapple: { kind: "suplex", applied: false },
        collision: { doubles: true, doubledBy: "Suplex", groundFirst: true }
      })
    : (maneuver.launch || maneuver.pin || maneuver.choke)
    ? await postGrappleCheck(actor, fromUuidSync(actor.system.grapple.partner), {
        maneuverName: maneuver.name,
        maneuver,
        kind: maneuver.pin ? "pin" : maneuver.choke ? "choke" : "launch"
      })
    : maneuver.grapple
    ? await postGrappleCheck(actor, targetActor, {
        maneuverName: maneuver.name,
        // The Maneuver itself, so the card knows whether an Instant can answer it.
        maneuver,
        tailRestraint,
        stretched: grappleStretched,
        // Said where the table will be looking rather than refused: "Grappling a Grapple"
        // allows this, after a Might Clash against the Grappler, and that Clash is one of
        // the parts this system leaves to the table.
        reason: targetActor?.system?.grapple?.partner
          ? `${targetActor.name} is already in a Grapple - Grappling a Grapple asks for a `
            + "Might Clash against their Grappler first."
          : ""
      })
    : maneuver.thrust
    ? await postThrust(actor, targetActor, maneuver)
    // "If you target a Character turned into an Item with the Transfiguration Maneuver,
    // turn them back to normal." No Clash, no Item named, nothing rolled - and the Actions
    // and the Ki are already paid, because the entry describes a use of the Maneuver and
    // takes nothing off its cost.
    //
    // "A Character turned into an Item" is one who has been through the second Clash, not
    // one who is merely Transfigured: that is the phrase the entry uses three paragraphs
    // earlier, and it is the only reading where this is worth an Action.
    : (maneuver.transfiguration && isAnItem(targetActor))
    ? await revertTransfiguration(actor, targetActor, maneuver)
    : maneuver.transfiguration
    ? await postTransfiguration(actor, targetActor, maneuver)
    : maneuver.treatment
    ? await treatAlly(actor, targetActor, maneuver)
    : (maneuver.repair && repairing)
    ? await postRepair(actor, maneuver, repairing)
    : ((maneuver.id === "ride") && riding)
    ? await postRide(actor, maneuver, riding)
    : (maneuver.id === "eject")
    ? await (await import("./chat.mjs")).postManeuver(actor, maneuver, { note: (await doEject(actor)) ?? "" })
    : (maneuver.materialize && materializing)
    ? await postMaterialize(actor, maneuver, materializing)
    : (maneuver.precognition && foreseen)
    ? await postPrecognition(actor, maneuver, foreseen)
    : (maneuver.sustained && sustaining)
    ? await postSustain(actor, maneuver, sustaining)
    : ((maneuver.id === "hide") && hiding)
    ? await postHide(actor, maneuver, hiding)
    : maneuver.gathers
    ? await postGathering(actor, maneuver, actionsSpent)
    : maneuver.fakeMoon
    ? await (await import("./chat.mjs")).postFakeMoon(actor, maneuver)
    : (maneuver.mindReading && targetActor)
    ? await (await import("./chat.mjs")).postMindReading(actor, maneuver, targetActor)
    : (maneuver.mindControl && targetActor)
    ? await (await import("./chat.mjs")).postMindControl(actor, maneuver, targetActor)
    : maneuver.paraPara
    ? await (await import("./chat.mjs")).postParaPara(actor, maneuver, actionsSpent)
    : maneuver.portals
    ? await (await import("./chat.mjs")).postPortals(actor, maneuver)
    : maneuver.timeFreeze
    ? await (await import("./chat.mjs")).postTimeFreeze(actor, maneuver, { extra: Number(declaring?.slots?.["frozenTurn.action"]?.add) || 0 })
    : maneuver.tornado
    ? await (await import("./chat.mjs")).postTornado(actor, maneuver)
    : (maneuver.toss && tossing)
    ? await (await import("./chat.mjs")).postToss(actor, maneuver, tossing)
    : (maneuver.terrainLift && lifted)
    ? await (await import("./chat.mjs")).postTerrainLift(actor, maneuver, lifted)
    : (maneuver.worldForging && forging)
    ? await (await import("./chat.mjs")).postWorldForging(actor, maneuver, forging)
    : (maneuver.summonsWeather && summoning)
    ? await (await import("./chat.mjs")).postWeatherSummon(actor, maneuver, summoning)
    : (maneuver.warpedEvolution && targetActor)
    ? await (await import("./chat.mjs")).postWarpedEvolution(actor, maneuver, targetActor)
    : (maneuver.trapAttack && trapping)
    ? await (await import("./chat.mjs")).postTrap(actor, maneuver, trapping)
    : (maneuver.telepathy && linking)
    ? await (await import("./chat.mjs")).postTelepathy(actor, maneuver, linking)
    : (maneuver.telekinesis && lifting)
    ? await (await import("./chat.mjs")).postTelekinesis(actor, maneuver, lifting)
    : (maneuver.kamikaze && haunting)
    ? await (await import("./chat.mjs")).postKamikaze(actor, maneuver, haunting)
    : (maneuver.spiritSword && swording)
    ? await (await import("./chat.mjs")).postSpiritSword(actor, maneuver, swording, targetActor)
    : (maneuver.solarFlare && flaring)
    ? await (await import("./chat.mjs")).postSolarFlare(actor, maneuver, flaring)
    : (maneuver.shapeshift && shaping)
    ? await (await import("./chat.mjs")).postShapeshift(actor, maneuver, shaping)
    : (maneuver.secondSight && targetActor)
    ? await (await import("./chat.mjs")).postSecondSight(actor, maneuver, targetActor)
    : (maneuver.seals && targetActor)
    ? await (await import("./chat.mjs")).postSealing(actor, maneuver, targetActor)
    : (maneuver.punisherGuard && targetActor)
    ? await (await import("./chat.mjs")).postPunisherGuard(actor, maneuver, targetActor)
    : (maneuver.godBind && targetActor)
    ? await (await import("./chat.mjs")).postGodBind(actor, maneuver, targetActor)
    : (maneuver.positionChange && positioning)
    ? await (await import("./chat.mjs")).postPositionChange(actor, maneuver, positioning)
    : (maneuver.petrifies && targetActor)
    ? await (await import("./chat.mjs")).postPetrification(actor, maneuver, targetActor)
    : (maneuver.multiForm && forming)
    ? await (await import("./chat.mjs")).postMultiForm(actor, maneuver, forming)
    : (maneuver.enhances && enhancing)
    ? await (await import("./chat.mjs")).postEnhance(actor, maneuver, enhancing)
    : (maneuver.energyDrain && draining)
    ? await (await import("./chat.mjs")).postEnergyDrain(actor, maneuver, draining)
    : (maneuver.lullaby && lulling)
    ? await (await import("./chat.mjs")).postLullaby(actor, maneuver, lulling)
    : (maneuver.debilitates && targetActor)
    ? await (await import("./chat.mjs")).postInternalAssault(actor, maneuver, targetActor)
    : (maneuver.smashes && smashing)
    ? await (await import("./chat.mjs")).postSmash(actor, maneuver, smashing)
    : (maneuver.illusion && illusioning)
    ? await (await import("./chat.mjs")).postIllusion(actor, maneuver, illusioning)
    : (maneuver.selfShock && shocking)
    ? await (await import("./chat.mjs")).postShock(actor, maneuver, shocking)
    : (maneuver.heals && healing)
    ? await (await import("./chat.mjs")).postHealing(actor, maneuver, healing)
    : (maneuver.fusionDance && dancing)
    ? await (await import("./fusion-dance.mjs")).postDance(actor, maneuver, dancing)
    : (maneuver.energySync && syncing)
    ? await (await import("./fusion-of-ki.mjs")).postSync(actor, maneuver, syncing)
    : (maneuver.meteor && meteorTargets)
    ? await (await import("./chat.mjs")).postMeteor(actor, maneuver, meteorTargets.uuids)
    : (maneuver.finishSign && finishing)
    ? await (await import("./chat.mjs")).postFinishSign(actor, maneuver, finishing.itemId)
    : (maneuver.fakesDeath && faking)
    ? await (await import("./chat.mjs")).postFakeDeath(actor, maneuver, faking.uuids)
    : (maneuver.waves && waving)
    ? await (await import("./chat.mjs")).postWave(actor, maneuver, waving.uuids)
    : (maneuver.divineRoar && roaring)
    ? await (await import("./chat.mjs")).postDivineRoar(actor, maneuver, roaring.uuids)
    : (maneuver.explodes && exploding)
    ? await (await import("./chat.mjs")).postExplosion(actor, maneuver, exploding.uuids)
    : ((maneuver.id === "talk") && talking)
    ? await (await import("./chat.mjs")).postTalk(actor, targetActor, maneuver, talking)
    : (maneuver.bubble && bubbling)
    ? await (async () => {
        await (await import("./bubble.mjs")).raiseBubble(actor, bubbling);
        return postManeuver(actor, maneuver, { note: `${actor.name}'s Protective Bubble: ${bubbling.magnitude
          ? `a ${bubbling.magnitude.charAt(0).toUpperCase()}${bubbling.magnitude.slice(1)} Sphere around them, moving with them` : "the Squares they occupy"}.` });
      })()
    : (maneuver.shiftsEnvironment && shifting)
    ? await (await import("./chat.mjs")).postEnvironmentShift(actor, maneuver, shifting)
    : (maneuver.downBurst && bursting)
    ? await (await import("./chat.mjs")).postDownBurst(actor, maneuver, bursting.uuids)
    : (maneuver.binds && binding)
    ? await (await import("./chat.mjs")).postBinding(actor, maneuver, binding)
    // Two of the Magic Trick's three effects open its Clash and the third opens nothing.
    // Asked before the Clash routes below, so the third does not fall into one.
    : (maneuver.magicTrick && (trick === "move"))
    ? await postManeuver(actor, maneuver, {
        note: magicTrickNote(actor, maneuver, trick, null)
      })
    // Neko Majin-Dama (2): "That Character automatically wins the Clash if you are Defeated" - none rolled, it is taken.
    : snatching?.majinDama?.defeated
    ? await postManeuver(actor, maneuver, {
        note: await (await import("./chat.mjs")).takeMajinDama(actor, targetActor, snatching.itemId)
      })
    : (maneuver.feint && feintWon)
    ? await (await import("./chat.mjs")).postFeintWon(actor, targetActor, maneuver)
    : maneuver.clash
    ? await postSkillClash(actor, targetActor, maneuver, {
        ...(maneuver.magicTrick
          ? { magicTrick: { option: trick, applied: false },
              reason: [magicTrickNote(actor, maneuver, trick, targetActor),
                trickMove ? `And: ${magicTrickNote(actor, maneuver, "move", null)}` : ""].filter(Boolean).join(" ") }
          : {}),
        // Winning reads something off the other side, and the reading goes to one side
        // rather than to the room. Nothing is decided here: what is known is what they
        // hold when the Clash settles, not what they held when it opened.
        ...(maneuver.sense ? { sense: { applied: false } } : {}),
        // Bluff Attack's: Staggered and Shaken won, their Exploit lost.
        ...(maneuver.bluffs ? { bluffAttack: { applied: false } } : {}),
        // Snatch's: won, the Basic Item named is taken.
        ...(snatching ? { pickpocket: { applied: false, steals: "basic", itemId: snatching.itemId, snatch: true,
          ...(snatching.majinDama ? { majinDama: true, sleeping: snatching.majinDama.sleeping } : {}) } } : {}),
        // Search's: won, no longer Oblivious of them.
        ...(((maneuver.id === "search") || ((maneuver.id === "sense") && targetActor
          && (targetActor.system?.hiddenFrom ?? []).some(entry => entry?.uuid === actor.uuid))) ? { search: { applied: false } } : {}),
        // Mimicry of Bestial Senses (4): won, Strike 2(T) at them till your turn ends - once a Round.
        ...((["search", "sense"].includes(maneuver.id) && (actor.system.effects?.slots?.["pseudoSenses.strike"] === true))
          ? { pseudoSenses: { applied: false } } : {}),
        // Winning leaves a Condition, and whether it leaves a second one depends on what
        // the target was carrying when it settles - so nothing about that is decided here
        // either. The flag is on the card because the Clash's own roll needs it: the
        // penalty for aiming above your Tier is a row on the challenger's side.
        ...(maneuver.terrify ? { terrify: { applied: false } } : {})
      })
    // "Make a Morale Clash against them." A Clash of Saving Throws opened from the sheet
    // rather than out of a card, which is what every other one in these rules comes from.
    : (maneuver.clashSaves?.length && (!maneuver.manipulates || await manipulationWarned(actor, targetActor)))
    ? await postSaveClash(actor, targetActor, {
        maneuverName: maneuver.name,
        saves: maneuver.clashSaves,
        defenderSaves: maneuver.clashDefenderSaves ?? [],
        reason: saveClashReason(actor, targetActor, maneuver),
        ...(maneuver.insult ? { insult: { applied: false } } : {}),
        ...(maneuver.internalAttack ? { internalAttack: { applied: false, inside: false } } : {}),
        // Devilmite Beam's: won, read off their alignment.
        ...(maneuver.devilmite ? { devilmite: { applied: false } } : {}),
        // Manipulation Sorcery's: won, your Ally (manipulationWarned said what it is not for).
        ...(maneuver.manipulates ? { manipulation: { applied: false } } : {})
      })
    // Thrown at a Feature: no Strike Roll and no Wound Roll, because the entry settles
    // both before the dice - "you always automatically hit a Feature and only inflict
    // Damage equal to your Tier of Power".
    : (atFeature && declared && meteor)
    ? await (await import("./chat.mjs")).postMeteorAttack(actor, maneuver, declared, charges, meteor)
    : (atFeature && declared)
    ? await postFeatureAttack(actor, maneuver, declared, charges)
    : declared
    ? await postAttack(actor, targetActor, maneuver, { ...declared, charges: charges + momentCharges + (Number(extraCharges) || 0),
        ...(volleyball ? { volleyball } : {}),
        ...(fromCharge ? { concentratedEnds: true } : {}), ...(chargeMark ? { chargeMark } : {}),
        ...(portal ? { portal: true } : {}), ...(spiritSword ? { spiritSword } : {}),
        ...(extraTargets.length ? { extraTargets: [...(declared.extraTargets ?? []), ...extraTargets] } : {}) },
        // God Strike: "use the Basic Attack Maneuver as an Out-of-Sequence Maneuver".
        { modifiers: [...appliedModifiers(modifiers), ...drawn.rows], asOutOfSequence: outOfSequence || Boolean(maneuver.godStrike), ...(exploit ?? {}),
          // Declared first (the user's, 2026-12-05): the card it was declared on carries on as its attack.
          ...(make?.messageId ? { declarationCard: game.messages?.get(make.messageId) ?? null } : {}) })
    // A Movement card carries whether Rapid Movement was paid for, because the Dodge
    // bonus it buys is against "an Exploit Maneuver provoked by this instance" - and this
    // card is that instance. It carries what was paid for the same reason: a Blockade
    // that wins hands it all back, and by then there is nothing on the character that
    // says what this particular Movement took.
    : await postManeuver(actor, (actionsSpent && !outOfSequence) ? { ...maneuver, actionsSpent } : maneuver, {
        rapidMovement: Boolean(crossing?.rapid),
        // What a Maneuver whose whole effect is a number and a sentence says at the table,
        // and which way one that throws a State went. Blank on everything that does
        // something the system can do for itself and says so by doing it.
        note: [stood ? "Stops being Prone instead of moving (Acrobat Star)." : maneuverNote(actor, maneuver), stateNote(maneuver, toggled),
               soarNote(maneuver, soarTo), powerUpBreaks(actor, maneuver),
               // A Modifier's own words, where it has some: Dimension Shatter's Dimensional Crack.
               ...(modifiers ?? []).map(entry => getManeuver(entry.modifier?.id)?.cardNote).filter(Boolean),
               moving.store ? `${moving.fromStore} Ki from the ${moving.store.name}.` : ""]
          .filter(Boolean).join(" "),
        gains,
        // The character's Ki and the Item's apart, so a Blockade that wins hands each back
        // to where it came from.
        spent: {
          actions: actionCostOf(maneuver, actionsSpent).amount,
          kind: actionCostOf(maneuver, actionsSpent).kind,
          ki: moving.fromSelf,
          // And what paid it - Divine Ki, a Vehicle, the Stamina - for whoever gives it back, on whichever client.
          paid: await paidForLast(actor, maneuver),
          store: moving.store ? { itemId: moving.store.id, ki: moving.fromStore } : null
        }
      });

  // Punisher Guard, provoked by it: held for that Basic Attack, as an Exploit's own Basic Attack is (chat.mjs takeOutOfSequence).
  if (exploit?.provokedBy?.messageId && card?.getFlag) {
    await (await import("./chat.mjs")).punisherExploited(card, actor, exploit.provokedBy, Number(card.getFlag("dbu-ttrpg", "attack")?.paid?.ki) || 0);
  }

  // Recorded once the card exists, since which card an Instant was played on is part
  // of the rule: an Out-of-Sequence Maneuver this one offers is not a way out from
  // under it.
  await recordManeuverType(actor, outOfSequence ? "outOfSequence" : maneuver.type, { messageId: card?.id,
    maneuverId: maneuver.through?.id ?? maneuver.id, profile: declared?.profile ?? "" });
  if (villainPlan) await villainousAfter(actor, maneuver, villainPlan, card);
  if (stepping && card) await standOn(actor, stepping);
  // Reserved Combatant (3): a Unique Ability that is no attack - its duration over with its card.
  if (!declared && ((Number(actor.system.conditions?.["reserved-mark"]) || 0) > 0)) {
    await (await import("./chat.mjs")).reservedEnds(null, actor);
  }

  // Whimsical Magic (8): the same Clash at every other Opponent not at Long Range.
  if (card && trickAll.length) {
    for (const other of trickAll) {
      await postSkillClash(actor, other, maneuver, { magicTrick: { option: trick, applied: false },
        reason: magicTrickNote(actor, maneuver, trick, other) });
    }
  }
  // Neko Mimicry (4): a Standard Maneuver of 1 Action, used in sequence - offered to an Opponent with it, out of sequence.
  if (card && !outOfSequence) await (await import("./chat.mjs")).mimicryOffers(card, actor, maneuver);
  // What answered its declaring with a Maneuver out of sequence (declarationTaken).
  if (card) for (const offer of taken.offered ?? []) await (await import("./chat.mjs")).requestEdit(card, { type: "offer", offer });
  // Balanced Mind (3): the Hype or Analysis used - the other offered on its card, out of sequence.
  if (card) (await import("./chat.mjs")).balancedMindOffer(card, actor, maneuver);
  // Terrifying Presence (1): "you can target all Opponents within a Sphere AoE centered on you" - a Clash at every other
  // Opponent targeted, as at the first.
  if (card && maneuver.terrify && targetActor && (actor.system.effects?.slots?.["terrify.presence"] === true)) {
    // An Opponent: not an Ally of yours, as Whimsical Magic's are told apart.
    const others = [...new Map(Array.from(game.user.targets ?? [])
      .filter(token => token.actor && (token.actor.uuid !== actor.uuid) && (token.actor.uuid !== targetActor.uuid)
        && areOpponents(token.actor, actor))
      .map(token => [token.actor.uuid, token.actor])).values()];
    const { postSkillClash } = await import("./chat.mjs");
    for (const other of others) await postSkillClash(actor, other, maneuver, { terrify: { applied: false } });
  }
  // Improved Taunt (2): "you can target all Opponents within a Sphere AoE centered on you" - a Morale Clash at every other
  // Opponent targeted, as at the first.
  if (card && maneuver.insult && targetActor && (actor.system.effects?.slots?.["insult.sphere"] === true)) {
    const others = [...new Map(Array.from(game.user.targets ?? [])
      .filter(token => token.actor && (token.actor.uuid !== actor.uuid) && (token.actor.uuid !== targetActor.uuid)
        && areOpponents(token.actor, actor))
      .map(token => [token.actor.uuid, token.actor])).values()];
    for (const other of others) {
      await postSaveClash(actor, other, { maneuverName: maneuver.name, saves: maneuver.clashSaves,
        defenderSaves: maneuver.clashDefenderSaves ?? [], reason: saveClashReason(actor, other, maneuver),
        insult: { applied: false } });
    }
  }
  // Terrifying Speed (2): Rapid Movement taken - the Terrify out of sequence on its card.
  if (card && crossing?.rapid) (await import("./chat.mjs")).terrifyingSpeedOffer(card, actor);
  // Speedster (5): Rapid Movement - the Basic Attack, out of sequence, on its card.
  if (card && crossing?.rapid) (await import("./chat.mjs")).speedsterRapidOffer(card, actor);
  // Team Pose: the Hype used - (2) the Hype offered on its card to Allies with Show Stopping Performance; (1) each Ally's Ki.
  // Switch to a Hero (3): the Transformation offered to the Avatar on its card.
  if (card && (maneuver.id === "switch-to-a-hero-second-effect")) (await import("./chat.mjs")).heroTransformOffer(card, actor);
  // Protector of the Dragon Ball (2): whom, asked - the Dragon Ball offered on its card.
  if (card && (maneuver.id === "protector-second-effect")) await (await import("./chat.mjs")).tamagamiOffer(card, actor);
  // Copy Being used: a Copy now - its mark, till Defeated, the Encounter's end or a Steadfast Check failed, or taken off by hand (Copyman's
  // "While you are not a Copy").
  if (actor.items?.get?.(maneuver.itemId ?? "")?.system?.unique?.libraryId === "copy-being") {
    await (await import("./conditions.mjs")).setCondition(actor, "being-a-copy", 1);
  }
  // Mimicry Program (2): Copy Being used - "you must select a Cyber Copy you possess for its effects".
  if ((actor.system.effects?.slots?.["mimicry.copyAny"] === true)
    && (actor.items?.get?.(maneuver.itemId ?? "")?.system?.unique?.libraryId === "copy-being")) (await import("./chat.mjs")).cyberCopyUsed(actor);
  // Mutant Core (3): "This effect triggers the Exploit Maneuver from all Opponents within a Sphere AoE (centered on you)."
  if (card && (maneuver.id === "mutant-core-third-effect")) (await import("./chat.mjs")).mutantCoreExploits(card, actor, maneuver);
  // Tremendous Lord (4): Namekian Biology (3)'s Healing Surge - the Transformation, out of sequence, on its card.
  if (card && (maneuver.id === "namekian-biology-third-effect")) (await import("./chat.mjs")).tremendousOffer(card, actor);
  if (card && ((maneuver.through?.id ?? maneuver.id) === "hype")) {
    (await import("./chat.mjs")).teamPoseOffers(card, actor);
    await (await import("./chat.mjs")).allyHyped(actor);
  }
  // Magic Blaster (2): a Magical Unique Ability or the Magic Trick used - the Energy Charge offered on its card, out of sequence.
  if (card) (await import("./chat.mjs")).offerMagicCharge(card, actor, maneuver);
  // Hidden: "If a Hidden Character initiates a Clash through a Special Maneuver or Unique Ability against an Oblivious
  // Character, they stop being Hidden for that Character after concluding that Maneuver."
  if (card && targetActor && card.getFlag?.("dbu-ttrpg", "clash") && (maneuver.special || (maneuver.tags ?? []).includes("uniqueAbility"))
    && (actor.system?.hiddenFrom ?? []).some(entry => entry?.uuid === targetActor.uuid)) {
    await (await import("./hidden.mjs")).revealTo(actor, targetActor, `a Clash through ${maneuver.name}`);
  }
  // Advanced Learner (2): a Unique Ability used in a Combat Encounter - Copy, offered to whoever has the Talent.
  if (card) (await import("./chat.mjs")).offerUniqueCopies(card, actor, maneuver);

  // Final Chance's held Defeat belongs to this card now.
  if (card && (actor.getFlag?.("dbu-ttrpg", "finalChance") === "pending")) {
    await actor.setFlag("dbu-ttrpg", "finalChance", card.id);
  }
  // Terrain Lift's Feature, thrown: no longer held.
  if (card && thrown?.carried) await (await import("./chat.mjs")).dropCarried(actor);
  // The Dance Modifier Maneuver, applied to it: its effect picked and its Clashes opened (chat.mjs dance).
  if (card && modifiers.some(entry => entry.modifier?.dance)) await (await import("./chat.mjs")).danceModifier(actor);
  // Weather Summoning: "When you use the Power Up Maneuver" - offered on a card of its own.
  if (card && maneuver.powerUp) await (await import("./chat.mjs")).offerWeatherSummoning(actor);
  // "When you use the Power Up Maneuver" - its Triggered effects offered in a window then and there (God of Peace's).
  if (card && maneuver.powerUp) await (await import("./chat.mjs")).answerPower(actor, card);
  // "Bring Out Your Power!" (a Desperation Effect): a Defeated Ally's Karma - a stack of Power more.
  if (maneuver.powerUp) await (await import("./desperation.mjs")).bringOutYourPower(actor);
  // Master of Openings (2): an Opponent's Exploit, offered on the Power Up's card.
  if (card && maneuver.powerUp) await (await import("./chat.mjs")).openingsOffers(card, actor);
  // Superior Synchronization (2): a Partner's Power Up or Transformation - the same offered on its card.
  if (card && ["power-up", "transformation"].includes(maneuver.through?.id ?? maneuver.id)) {
    await (await import("./chat.mjs")).superiorSyncOffers(card, actor, maneuver.through?.id ?? maneuver.id);
  }
  // Karmic Assault's Karma: the attack has been made, so now it is paid.
  if (card) await payKarmicAssault(actor, maneuver, declared);
  // Time Freeze: the Frozen Turn's last Maneuver made - closed now, or, an attack, once it is done (chat.mjs).
  await (await import("./chat.mjs")).frozenTurnAfterManeuver(actor, card);

  // Back Flip's movement, before the rolls; what else the Technique does to its user, once it is concluded (chat.mjs techniqueConcluded).
  if (card && declared && maneuver.signature && !maneuver.signatureTechnique) {
    const { techniqueAfterCard } = await import("./chat.mjs");
    await techniqueAfterCard(actor, card.getFlag?.("dbu-ttrpg", "attack") ?? null, { declared: true });
  }

  // All or Nothing: once the Technique is used, whatever Capacity the round had left is gone.
  if (card && declared && emptiesCapacity(declared.advantages)
      && actor.system.capacity.remaining > 0) {
    await actor.update({ "system.capacity.spent": actor.system.capacity.max });
  }

  // The Grenade: "destroyed after concluding the Maneuver" - thrown, and gone.
  if (thrown?.destroyed && card) await actor.items.get(thrown.itemId)?.delete();

  // A Weapon in hand, thrown, is out of hand - unless a copy went, Multi-Storage's, or it comes
  // back, Boomerang's "you may equip it again immediately, ignoring the distance".
  if (card && thrown?.wielded && !thrown.copies) {
    const back = thrown.returns ? await foundry.applications.api.DialogV2.confirm({
      window: { title: thrown.name }, content: `<p>Take ${Handlebars.escapeExpression(thrown.name)} `
        + "in hand again?</p>", rejectClose: false }) : false;
    if (!back) await actor.items.get(thrown.itemId)?.update({ "system.equipped": false });
  }

  // Fake Out and Trick Attack: a Clash against each target as the attack is declared, settled onto the attack before it is
  // answered. Posted before the attack's card (above, the user's): each aimed at it now - or taken back where the attack has not
  // that feature or that target after all; one for a target the attack gained (an area's) posted now.
  if (!card) {
    for (const early of earlyClashes) await early.message.delete();
  }
  else if (declared && maneuver.signature && !maneuver.signatureTechnique) {
    const features = card.getFlag?.("dbu-ttrpg", "attack")?.technique?.features ?? [];
    const aimed = (card.getFlag?.("dbu-ttrpg", "attack")?.targets ?? []).map(entry => fromUuidSync(entry.uuid))
      .filter(Boolean);
    const posted = new Set();
    for (const early of earlyClashes) {
      if (!features.includes(early.kind) || !aimed.some(target => target.uuid === early.uuid)) {
        await early.message.delete();
        continue;
      }
      const clash = early.message.getFlag("dbu-ttrpg", "clash") ?? {};
      await early.message.setFlag("dbu-ttrpg", "clash", { ...clash,
        techniqueClash: { ...(clash.techniqueClash ?? {}), attackMessageId: card.id } });
      posted.add(`${early.kind}:${early.uuid}`);
    }
    const late = aimed.filter(target => ["fake-out", "trick-attack"].some(kind => features.includes(kind) && !posted.has(`${kind}:${target.uuid}`)));
    for (const early of await postTechniqueClashes(actor, maneuver, features, late, { attackMessageId: card.id, skip: posted })) {
      posted.add(`${early.kind}:${early.uuid}`);
    }
  }

  // Off-Guard (an Optional Rule, the owner's): ticked in the attack window, outside a Combat Encounter - "you must make a Clash
  // (Impulsive/Corporeal) against your Attacker": a card each target, as Fake Out's, settled onto this attack (chat.mjs settleTechniqueClash).
  // The target makes it, so they are its challenger - a tie goes to the Defender, the attacker (my reading).
  if (card && declared?.offGuard) {
    const aimed = (card.getFlag?.("dbu-ttrpg", "attack")?.targets ?? []).map(entry => fromUuidSync(entry.uuid)).filter(Boolean);
    for (const target of aimed.filter(each => each.uuid !== actor.uuid)) {
      await postSaveClash(target, actor, { maneuverName: `${maneuver.name} (Off-Guard)`, clashLabel: "Off-Guard",
        reason: `${target.name} did not see it coming. ${actor.name} winning: Guard Down against this attack, its Damage doubled, Defeated if it `
          + "knocks them through the Injured or Critical Health Threshold.",
        saves: ["impulsive", "corporeal"], techniqueClash: { kind: "off-guard", attackMessageId: card.id, applied: false } });
    }
  }

  // Concealed: "The first Armed Attack you make with this Weapon each Combat Round, make a Clash
  // (Stealth vs Perception) against the target(s) of that Attacking Maneuver. If you win, they have
  // the Guard Down Combat Condition against this Attacking Maneuver." Opened beside the attack,
  // to be settled before it is answered - against each it was aimed at.
  const concealedKey = `round:concealed.${weaponItem?.id ?? ""}`;
  if (card && targetActor && declared?.weapon?.concealed && !declared.weapon.unarmed
    && !(actor.system.usedManeuvers ?? []).includes(concealedKey)) {
    if (game.combat?.started) {
      await actor.update({ "system.usedManeuvers": [...(actor.system.usedManeuvers ?? []), concealedKey] });
    }
    const aimed = (card.getFlag?.("dbu-ttrpg", "attack")?.targets ?? []).map(entry => fromUuidSync(entry.uuid)).filter(other => other && (other.uuid !== actor.uuid));
    for (const other of aimed.length ? aimed : [targetActor]) {
      await postSkillClash(actor, other, {
        name: `${declared.weapon.name} (Concealed)`, type: "instant",
        clash: { skill: "stealth", defenderSkills: ["perception"] }
      }, { concealed: { applied: false, attack: maneuver.name } });
    }
  }


  return true;
}

/**
 * Each Weapon in hand, in each form this Attack Type may be made with: as it is, and - a Transforming Weapon - as the Category of another
 * Type it may be used as. `key` its id and form's place - what the attack window and askWeapon both name it by. `fits`: only those a Technique
 * Restricted - Weapon may be used with (technique-use.mjs weaponRestriction).
 */
function weaponOffers(actor, foundation, fits = null) {
  return weaponsFor(actor.items.contents, foundation, getTrait)
    .flatMap(item => weaponForms(item, getTrait).filter(form => (form.weaponType === foundation) && (!fits || fits(item, form)))
      .map((form, at) => ({ key: `${item.id}:${at}`, item, form,
        label: (form.category === activeForm(item.system.crafted).category) ? item.name
          : `${item.name} (as ${getTrait(form.category)?.name ?? form.category})` })));
}

/**
 * Which Weapon an Attacking Maneuver is made with: "you must choose which Weapon (if any)". Asked
 * only where one in hand may make it - a Physical Weapon a Physical Attack, and so on.
 *
 * @returns {Promise<?(object|false)>} the Weapon, false for none - Unarmed - or null when the
 *   whole thing was put away
 */
async function askWeapon(actor, declared, picked = undefined, maneuver = null) {
  const fits = weaponRestriction(actor, maneuver);
  const offered = weaponOffers(actor, declared?.foundation, fits);
  if (!offered.length) return false;
  // Picked in the attack window's Options (the user's, 2026-12-03): "" Unarmed, a Weapon's key - an Integrated one's "|armed" or
  // "|unarmed".
  if (picked !== undefined) {
    if (!picked) return false;
    const [key, as = ""] = String(picked).split("|");
    const entry = offered.find(each => each.key === key) ?? null;
    if (!entry) return false;
    return entry.item.system?.integrated ? { ...entry, unarmed: as === "unarmed" } : entry;
  }
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: "Weapon" },
    content: "",
    buttons: [
      ...(fits ? [] : [{ action: "unarmed", label: "Unarmed" }]),
      ...offered.map(entry => ({ action: entry.key, label: entry.label })),
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!chosen || (chosen === "cancel")) return null;
  if (chosen === "unarmed") return false;
  const entry = offered.find(each => each.key === chosen) ?? null;
  // "All Attacking Maneuvers made with Integrated Weapons may be treated as Unarmed Attacks OR Armed Attacks. Decide which
  // at Attack Declaration."
  if (entry && entry.item.system?.integrated) {
    const as = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: entry.label }, content: "",
      buttons: [{ action: "armed", label: "Armed Attack" }, { action: "unarmed", label: "Unarmed Attack" },
        { action: "cancel", label: "Cancel" }],
      rejectClose: false
    });
    if (!["armed", "unarmed"].includes(as)) return null;
    return { ...entry, unarmed: as === "unarmed" };
  }
  return entry;
}

/**
 * Burst Fire's Actions: any number, as many as are left after the Maneuver's own in a Combat
 * Encounter, and up to the most Energy Charges an attack carries out of one.
 *
 * @returns {Promise<?number>} how many, or null when the whole thing was put away
 */
async function askBurstFire(actor, maneuver, actionsSpent, name, declared = {}) {
  const most = game.combat?.started
    ? Math.max(0, actionsLeft(actor) - actionCostOf(maneuver, actionsSpent).amount)
    : DBUCharacterData.MAX_ENERGY_CHARGES;
  if (!most) return 0;
  const { declareWait } = await import("./maneuvers.mjs");
  const chosen = await declareWait(actor, declared, "burstFire", {
    classes: ["dbu-dialog"], window: { title: `${name} - Burst Fire` },
    content: "<p>Actions to spend, an Energy Charge for each.</p>",
    buttons: [...Array.from({ length: most + 1 }, (_, at) => ({ action: String(at), label: String(at) })),
      { action: "cancel", label: "Cancel" }],
    rejectClose: false
  }, { none: "0" });
  const actions = Number(chosen);
  return (Number.isInteger(actions) && (actions >= 0) && (actions <= most)) ? actions : null;
}

/** How many times the Throw Maneuver has been used this Combat Round. */
function throwsThisRound(actor, maneuver) {
  return (actor.system.usedManeuvers ?? []).filter(entry =>
    (entry === maneuver.id) || (entry === `round:${maneuver.id}`)).length;
}

/**
 * A Buddy's attack: the Assault Buddy's "make an Attacking Maneuver of the assigned Profile" - or a
 * Warrior Buddy's Signature Technique in its place - for the Buddy Effect's Action, its Damage
 * Attribute the Buddy Attribute. The owner's attack in every other way, by the table's ruling:
 * their Strike, their Ki, and it counts towards Diminishing Offense.
 *
 * @returns {Promise<boolean>} whether it was made
 */
export async function useBuddyAttack(actor, buddy, { profile = "", foundation = "", techniqueId = "" } = {}) {
  const value = buddyAttribute(actor.system.baseTierOfPower ?? 1);
  const technique = techniqueId ? actor.items.get(techniqueId) : null;
  const base = technique ? definitionOf(technique) : getManeuver("basic-attack");
  if (!base) return false;
  const maneuver = {
    ...base,
    name: `${buddy.name}: ${base.name}`,
    type: "standard",
    actionCost: 1,
    actionCostMax: 0,
    actionCostOpen: false,
    usageLimit: null,
    requiresTarget: true,
    signatureTechnique: false,
    ...(technique ? { signature: true, tags: [...new Set([...(base.tags ?? []), "signature"])] } : {}),
    ...(profile ? { profile } : {}),
    buddyAttack: { itemId: buddy.id, label: `Buddy Attribute (${buddy.name})`, value, foundation }
  };
  return useManeuver(actor, maneuver);
}

/**
 * The Weapon an Attacking Maneuver played out of sequence is made with - the same question an
 * attack in sequence asks, and the same answers: not for one tagged `unarmed`, nor a Signature
 * Technique without Weapon Assisted. What High-Tech makes of the Damage Attribute comes with it.
 *
 * @returns {Promise<?object>} the declaration with its Weapon, as it was when made Unarmed, or null
 *   when it was put away
 */
export async function armOutOfSequence(actor, maneuver, declared, target = null, modifiers = []) {
  const unassisted = (maneuver.tags ?? []).includes("signature")
    && !(declared.advantages ?? []).includes("weapon-assisted");
  if ((maneuver.tags ?? []).includes("unarmed") || unassisted) return declared;
  const chosen = await askWeapon(actor, declared, undefined, maneuver);
  if (chosen === null) return null;
  if (!chosen?.item) return declared;
  const weapon = weaponAttack(chosen.item, actor, { profile: declared.profile, target, form: chosen.form,
    calledShot: (modifiers ?? []).some(entry => entry.id === "called-shot"),
    area: declared.area ?? PROFILES[declared.profile]?.area ?? null, kiWager: declared.kiWager ?? 0,
    sizes: Object.keys(DBUCharacterData.SIZES), getTrait });
  return { ...declared, weapon: { ...weapon, ...(chosen.unarmed ? { unarmed: true } : {}) },
    ...(weapon?.scholarshipDamage ? { damageAttribute: { label: "Scholarship Modifier",
      value: actor.system.attributes?.scholarship?.mod ?? 0 } } : {}) };
}

/** What an attack made with this Weapon carries - see weaponAttack() in gear.mjs. */
function armedWith(actor, item, declared, modifiers, target = null, form = null) {
  return weaponAttack(item, actor, {
    target,
    form,
    profile: declared.profile,
    calledShot: (modifiers ?? []).some(entry => entry.modifier?.id === "called-shot"),
    area: declared.area ?? PROFILES[declared.profile]?.area ?? null,
    kiWager: declared.kiWager ?? 0,
    sizes: Object.keys(DBUCharacterData.SIZES),
    getTrait
  });
}

/**
 * What the Throw Maneuver throws: an Item the character is not wearing, or a Feature and its
 * Hardness Rank - "If it was already a Feature, use the Hardness Rank of that Feature."
 *
 * @returns {Promise<?object>} what `thrownAs` makes of it, or null when put away.
 */
async function askThrown(actor, maneuver) {
  const { HARDNESS_RANKS } = await import("./features.mjs");
  const escape = Handlebars.escapeExpression;
  const items = throwables(actor.items.contents);
  const options = items.map((item, index) => `
      <label class="dbu-technique">
        <input type="radio" name="thrown" value="${item.id}" ${index ? "" : "checked"}/>
        <span class="dbu-technique-name">${escape(item.name)}</span>
      </label>`).join("");
  // "Features cannot have a Hardness value of 0."
  const ranks = HARDNESS_RANKS.filter(hardness => hardness.rank > 0).map(hardness =>
    `<option value="${hardness.rank}">Hardness Rank ${hardness.rank} - ${escape(hardness.material)}</option>`)
    .join("");
  // The Feature Terrain Lift holds, first where there is one.
  const held = actor.getFlag?.("dbu-ttrpg", "carrying");
  const heldRow = held ? `
      <label class="dbu-technique">
        <input type="radio" name="thrown" value="held" checked/>
        <span class="dbu-technique-name">The Feature you hold (Hardness Rank ${Number(held.rank) || 0})</span>
      </label>` : "";
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: maneuver.name },
    content: `<div class="dbu-technique-picker">${heldRow}${options}
      <label class="dbu-technique">
        <input type="radio" name="thrown" value="feature" ${(items.length || held) ? "" : "checked"}/>
        <span class="dbu-technique-name">A Feature</span>
        <select name="rank">${ranks}</select>
      </label></div>`,
    buttons: [
      {
        action: "confirm",
        label: "Throw",
        callback: (event, button, dialog) => ({
          pick: dialog.element.querySelector('input[name="thrown"]:checked')?.value ?? "",
          rank: Number(dialog.element.querySelector('select[name="rank"]')?.value) || 1
        })
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!chosen?.pick) return null;
  if (chosen.pick === "held") {
    return { itemId: "", name: "Feature", rank: Math.max(1, Number(held.rank) || 1), value: null, mightClash: false, carried: true };
  }
  if (chosen.pick === "feature") {
    return { itemId: "", name: "Feature", rank: chosen.rank, value: null, mightClash: false };
  }
  const item = actor.items.get(chosen.pick);
  return item ? thrownAs(item, actor, getTrait) : null;
}

/**
 * Declare what is being charged, or add to what already is.
 *
 * "Each time you would use the Energy Charge Maneuver after declaring an Attacking
 * Maneuver but before using the declared Attacking Maneuver, any use instead only
 * grants an additional Energy Charge to the originally declared Attacking Maneuver."
 * So the choice is offered once and never again until the attack is thrown.
 *
 * @returns {Promise<boolean>} False when nothing was declared and nothing should be paid.
 */
/**
 * Whether a charge declared for this Item with this Profile is an attack of that Foundation: a Signature Technique's own
 * Foundation, or its Profile's - Point Blank Shot's Energy Attack, Magic Blaster's Magic Attack.
 */
export function chargeOfFoundation(item, profile, foundation) {
  if (!item) return false;
  const pinned = item.system?.signature?.foundation ?? "";
  return pinned ? (pinned === foundation) : (PROFILES[profile]?.foundations ?? []).includes(foundation);
}

/** The Energy Charge as it stood before one is declared: what puts it back, its Guard Down with it, should the price not be paid. */
export function chargeAsItStood(actor) {
  const charging = foundry.utils.deepClone(actor.system.charging?.toObject?.() ?? actor.system.charging ?? {});
  const open = Number(actor.system.conditions?.["guard-down"]) || 0;
  const caster = actor.getFlag?.("dbu-ttrpg", "magicCasterEncounter") ?? "";
  return async () => {
    await actor.update({ "system.charging": charging, "flags.dbu-ttrpg.magicCasterEncounter": caster });
    if ((Number(actor.system.conditions?.["guard-down"]) || 0) !== open) await (await import("./conditions.mjs")).setCondition(actor, "guard-down", open);
  };
}

export async function declareCharge(actor, { foundation = "" } = {}) {
  const charging = actor.system.charging;

  // Magic Blaster's: "Your declared Attacking Maneuver must be a Magic Attack."
  if (charging.maneuverId && foundation && !chargeOfFoundation(actor.items.get(charging.maneuverId), charging.profile, foundation)) {
    ui.notifications.warn(`${actor.name} is charging an attack that is not a ${foundation[0].toUpperCase()}${foundation.slice(1)} Attack.`);
    return false;
  }

  if (charging.maneuverId) {
    // The ceiling is the declared Profile's, not one number for everything: Mega Flare
    // is built to hold ten, and the Profile was settled when the charging began.
    const ceiling = maxEnergyCharges(charging.profile, DBUCharacterData.MAX_ENERGY_CHARGES, actor);
    if (charging.charges >= ceiling) {
      ui.notifications.warn(
        `That Attacking Maneuver already carries ${ceiling} `
        + "Energy Charges, which is as many as one can hold."
      );
      return false;
    }
    // Fake Out, the site's update (checklist, 2026-12-18): "you cannot: apply more than 1 Energy Charge to this Attacking Maneuver".
    const fakeOut = (actor.items.get(charging.maneuverId)?.system?.signature?.features ?? []).some(entry => entry?.id === "fake-out");
    if (fakeOut && (charging.charges >= 1)) {
      ui.notifications.warn("A Fake Out Technique carries no more than 1 Energy Charge.");
      return false;
    }
    await actor.update({ "system.charging.charges": charging.charges + 1, "system.charging.uses": (Number(charging.uses) || 0) + 1 });
    return true;
  }

  // Only an Attacking Maneuver can be fed, and only one the character can use (the user's: every one carried was offered) - as the
  // Maneuvers tab lists them: not a Special Maneuver nothing has opened, nor a Trait's own effect while the Trait is not on them. Nor
  // the Signature Technique Maneuver itself: a charge is the Technique's, its own Item (chargeOfFoundation). And of those, "through either
  // the Basic Attack Maneuver or Signature Technique Maneuver" alone: no Tail Attack, Throw nor God Strike (the owner's, 2027-01-01).
  const { traitActive } = await import("./conditions.mjs");
  const techniques = new Set(signatureTechniquesOf(actor).map(technique => technique.itemId));
  const options = actor.items
    .filter(item => (item.type === "maneuver") && item.system.attacking && !item.system.signatureTechnique)
    .filter(item => (item.system.maneuverId === "basic-attack") || techniques.has(item.id))
    .filter(item => {
      const definition = definitionOf(item);
      return !(definition.fromTrait && !traitActive(actor, definition.fromTrait)) && !whyNotSpecial(actor, definition);
    })
    .map(item => ({ id: item.id, name: item.name }));

  if (!options.length) {
    ui.notifications.warn(`${actor.name} has no Basic Attack or Signature Technique to charge.`);
    return false;
  }

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: "Energy Charge" },
    content: `<div class="dbu-respond-dialog">
      <p class="dbu-respond-hint">Which Attacking Maneuver are you charging?</p>
      ${options.map((option, i) => `
        <label class="dbu-respond-option">
          <input type="radio" name="maneuver" value="${option.id}" ${i === 0 ? "checked" : ""}/>
          <span class="dbu-respond-name">${Handlebars.escapeExpression(option.name)}</span>
        </label>`).join("")}
    </div>`,
    buttons: [
      {
        action: "confirm",
        label: "Charge",
        callback: (event, button, dialog) =>
          dialog.element.querySelector('input[name="maneuver"]:checked')?.value ?? null
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  // Cancel answers with its own name (DialogV2.wait): no Item, nothing declared.
  if (!actor.items.get(chosen)) return false;

  // The Profile is part of the declaration: the attack has to be made with it when it
  // finally comes. Asked here rather than when it is thrown, which is the whole point
  // of declaring - by then it is settled.
  const held = actor.items.get(chosen);
  const profile = await pickProfileOnly(
    definitionOf(held),
    foundation ? { [foundation]: DBUCharacterData.FOUNDATIONS[foundation] } : DBUCharacterData.FOUNDATIONS,
    `Which Profile is ${Handlebars.escapeExpression(held.name)} being charged for?`,
    actor
  );
  if (!profile) return false;
  if (foundation && !chargeOfFoundation(held, profile, foundation)) {
    ui.notifications.warn(`${held.name} with that Profile is not a ${foundation[0].toUpperCase()}${foundation.slice(1)} Attack.`);
    return false;
  }

  await actor.update({
    "system.charging.maneuverId": chosen,
    "system.charging.profile": profile,
    // Held to that Foundation as it is thrown, where its Profile allows more than one (the user's).
    "system.charging.foundation": foundation,
    "system.charging.charges": 1,
    "system.charging.uses": 1
  });
  // Magic Caster (2): "If you declare a Magic Attack for the Energy Charge Maneuver, you may gain an additional Energy Charge
  // through the effects of that Maneuver" - asked, once an Encounter.
  const encounter = game.combat?.id ?? "none";
  if ((actor.system.effects?.slots?.["magicCaster.charge"] === true) && chargeOfFoundation(held, profile, "magic")
    && (actor.getFlag?.("dbu-ttrpg", "magicCasterEncounter") !== encounter)
    && (maxEnergyCharges(profile, DBUCharacterData.MAX_ENERGY_CHARGES, actor) >= 2)
    && await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${actor.name} - Magic Caster` },
      content: `<p data-tooltip="Once an Encounter">An Energy Charge more?</p>`, rejectClose: false })) {
    await actor.setFlag("dbu-ttrpg", "magicCasterEncounter", encounter);
    await actor.update({ "system.charging.charges": 2 });
  }

  // "Until you use the chosen Attacking Maneuver, you suffer from the Guard Down Combat
  // Condition" - applied here rather than written into the Maneuver's script, because
  // it lasts past the Maneuver that caused it.
  // Power of Movement (1): "You do not suffer from the Guard Down Combat Condition through the effects of the Energy Charge
  // Maneuver."
  const { setCondition } = await import("./conditions.mjs");
  if (actor.system.effects?.slots?.["powerOfMovement.move"] !== true) await setCondition(actor, "guard-down", 1);

  return true;
}

/**
 * Let go of a charge without throwing it.
 *
 * The Energy Charges are lost - that is what it costs - and everything the charging was
 * imposing goes with them: the Guard Down, and the hold on your other Attacking and
 * Standard Maneuvers.
 */
export async function cancelCharge(actor) {
  const held = actor.items.get(actor.system.charging?.maneuverId);
  const lost = actor.system.charging?.charges ?? 0;

  await clearCharging(actor);
  // Concentrated Energy (4): "or if you use either the Cancel Energy Charge effect of the No Effort Maneuver or Energy Cancel
  // Counter Maneuver" - every stack.
  if ((Number(actor.system.resources?.concentratedki?.stacks) || 0) > 0) {
    const { setResource } = await import("./chat.mjs");
    await setResource(actor, "concentratedki", 0);
  }

  ui.notifications.info(
    `${actor.name} lets go of ${held?.name ?? "the charge"}, losing `
    + `${lost} Energy Charge${lost === 1 ? "" : "s"}.`
  );
}

/** Put the declaration down, and take Guard Down off with it. */
async function clearCharging(actor) {
  // The same two steps leaving an Encounter takes, from the same place: three fields
  // and the Condition that came with them. Written out twice, they drifted - one copy
  // kept clearing the Profile and the other did not, and only one took Guard Down off.
  await actor.update({ ...NOT_CHARGING });
  await stopCharging(actor);
}

/** Everything the charge was holding, handed to the attack and let go of. */
export async function collectCharges(actor) {
  const { maneuverId, charges } = actor.system.charging;
  if (!maneuverId) return 0;

  await clearCharging(actor);
  return charges;
}

/** Whether what this user targets is Features and nothing else - one at least. */
function onlyFeaturesTargeted() {
  const targets = Array.from(game.user?.targets ?? []);
  return Boolean(targets.length) && targets.every(token => token.actor?.type === "feature");
}

/**
 * Use a Maneuver the character owns, by the Item's id.
 *
 * `atFeature` throws it at a Feature instead of at a Character - one door, so a Maneuver
 * aimed at a wall is bound by everything a Maneuver aimed at somebody is bound by.
 */
export async function useOwnedManeuver(actor, itemId, { atFeature = false } = {}) {
  const item = actor?.items?.get(itemId);
  if (!item || (item.type !== "maneuver")) {
    ui.notifications.warn("That Maneuver is not on this character any more.");
    return false;
  }
  // A Signature Technique is used through the Signature Technique Maneuver, which is what costs
  // the Action and carries the [1/Round] - with this one already picked.
  const technique = (item.system.tags ?? []).includes("signature") && !item.system.signatureTechnique;
  const door = technique ? actor.items.find(each => (each.type === "maneuver") && each.system.signatureTechnique) : item;
  // The Out of Sequence toggle on, and this one within its Actions: used out of sequence, and the toggle goes off.
  const mode = outOfSequenceMode(actor);
  const outOfSequence = Boolean(door) && fitsOutOfSequence(definitionOf(door), mode);
  const used = technique ? await useTechnique(actor, item.id, { atFeature, outOfSequence })
    : await useManeuver(actor, definitionOf(item), { atFeature, outOfSequence });
  if (used && outOfSequence) await actor.setFlag("dbu-ttrpg", OOS_MODE, { on: false, actions: mode.actions });
  return used;
}

/**
 * The Maneuvers tab's Out of Sequence (the user's, 2026-11-15), in place of a button on each Maneuver: a toggle in its Manage
 * window and a box beside it - the most Actions a Maneuver may cost to be used so. On, the next Standard Maneuver used within it
 * is used out of sequence ("OOS" on its row), and the toggle goes off. It is the table's, never refused: anyone turns it on, and
 * an effect that gives an Out-of-Sequence Maneuver turns it on at 1 (`outOfSequenceGranted`).
 */
export const OOS_MODE = "outOfSequenceMode";

/** The toggle and its Actions, as the character holds them. */
export function outOfSequenceMode(actor) {
  const mode = actor?.getFlag?.("dbu-ttrpg", OOS_MODE) ?? {};
  return { on: mode.on === true, actions: Math.max(1, Math.floor(Number(mode.actions) || 1)) };
}

/** Whether a Maneuver is used out of sequence with the toggle as it is: a Standard Maneuver of that many Actions or fewer. */
export function fitsOutOfSequence(maneuver, mode) {
  if (!mode?.on || (maneuver?.type !== "standard") || maneuver.actionCostOpen) return false;
  return Math.max(Number(maneuver.actionCost) || 0, Number(maneuver.actionCostMax) || 0) <= mode.actions;
}

/** The update an effect giving an Out-of-Sequence Maneuver makes: the toggle on, its box at that many Actions. */
export function outOfSequenceGranted(actions = 1) {
  return { [`flags.dbu-ttrpg.${OOS_MODE}`]: { on: true, actions } };
}

/**
 * As Instant (the user's, 2026-11-28 - beside Out of Sequence in Manage): on, every Standard Maneuver of yours - a Unique Ability among them
 * - has an Instant button; used by it, it is made as an Instant Maneuver, its Action Cost paid less the box's Actions (Wild Round's 0: "you
 * must still pay the Action Cost"). It stays on till it is turned off - by hand, or by the effect that turned it on (`source`).
 */
export const INSTANT_MODE = "instantMode";

/** The toggle, the Actions taken off, and what turned it on, as the character holds them. */
export function instantMode(actor) {
  const mode = actor?.getFlag?.("dbu-ttrpg", INSTANT_MODE) ?? {};
  return { on: mode.on === true, reduce: Math.max(0, Math.floor(Number(mode.reduce) || 0)), source: String(mode.source ?? "") };
}

/** Whether a Maneuver has its Instant button with the toggle as it is: a Standard Maneuver of a set Action Cost. */
export function fitsAsInstant(maneuver, mode) {
  return Boolean(mode?.on) && (maneuver?.type === "standard") && !maneuver.actionCostOpen && !(Number(maneuver.actionCostMax) > 1);
}

/** What it costs made so: its Actions less the box's, none below nothing. */
export function instantActionCost(maneuver, mode) {
  return Math.max(0, Math.max(1, Number(maneuver?.actionCost) || 1) - (Number(mode?.reduce) || 0));
}

/**
 * Out of Sequence and As Instant are never on together (the owner's, 2026-12-21: "si uno está activo, el otro se desactiva" - an Instant and
 * an Out-of-Sequence Maneuver are not made at once): whichever an update turns on - by hand in Manage, or an effect's instantGranted /
 * outOfSequenceGranted - turns the other off; both turned on in one, the one that was off before wins. Changed in the update as it is made
 * (preUpdateActor, registered in dbu-ttrpg.mjs).
 */
export function oneModeAtATime(actor, changes) {
  const turnedOn = key => (foundry.utils.getProperty(changes, `flags.dbu-ttrpg.${key}.on`) === true)
    && (actor?.getFlag?.("dbu-ttrpg", key)?.on !== true);
  // And Marvelous Magic's (MARVELOUS_MODE), a third that is never on with either (the owner's, 2026-12-21).
  const modes = [OOS_MODE, INSTANT_MODE, MARVELOUS_MODE];
  const on = modes.filter(turnedOn);
  if (on.length !== 1) return;
  for (const off of modes.filter(key => key !== on[0])) {
    // Only where it is on - or the update itself says it is.
    if ((actor?.getFlag?.("dbu-ttrpg", off)?.on === true) || (foundry.utils.getProperty(changes, `flags.dbu-ttrpg.${off}.on`) === true)) {
      foundry.utils.setProperty(changes, `flags.dbu-ttrpg.${off}.on`, false);
    }
  }
}

/**
 * Marvelous Magic (4) (Warlock's - `allow unique.magicalInstant`): "[1/Round] You may use a Magical Unique Ability that is a Standard Maneuver with
 * an Action Cost of 1 Action as an Instant Maneuver." A mode of the Unique Abilities tab (the owner's, 2026-12-21), in place of a button on
 * each: turned on by its button, those Unique Abilities in a soft yellow box are made as Instants; one used, it goes off and its button waits
 * for the next Combat Round (flag magicalInstantRound).
 */
export const MARVELOUS_MODE = "marvelousMode";

/** The mode as the character holds it: whether it may be had at all, on, and used this Combat Round. */
export function marvelousMode(actor) {
  const slots = actor?.system?.effects?.slots ?? {};
  const magical = slots["unique.magicalInstant"] === true, any = slots["unique.anyInstant"] === true;
  // Circle of Light (3)'s: any of them for 1 Action less, once an Encounter (`unique.actionLess`, flag uniqueLessEncounter).
  const less = slots["unique.actionLess"] === true;
  const open = magical || any || less;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const spent = key => actor?.getFlag?.("dbu-ttrpg", key) === round;
  // Freezing Tactics (1)'s, of any type - a use of its own (`unique.anyInstant`, flag anyInstantRound): had with Marvelous Magic, one of each a Round.
  const magicalLeft = magical && !spent("magicalInstantRound"), anyLeft = any && !spent("anyInstantRound");
  const lessLeft = less && (actor?.getFlag?.("dbu-ttrpg", "uniqueLessEncounter") !== (game.combat?.id ?? "none"));
  return { open, on: open && (actor?.getFlag?.("dbu-ttrpg", MARVELOUS_MODE)?.on === true),
    used: open ? !(magicalLeft || anyLeft || lessLeft) : spent("magicalInstantRound"), round, magicalLeft, anyLeft, ...(less ? { lessLeft } : {}),
    name: magical ? "Marvelous Magic" : any ? "Unique Ability as an Instant" : less ? "Unique Ability for 1 Action less" : "Unique Ability as an Instant",
    what: any ? "Unique Ability" : "Magical Unique Ability",
    ...(less ? { tip: [...((magical || any) ? [`A ${any ? "Unique Ability" : "Magical Unique Ability"} of 1 Action as an Instant Maneuver - once a Round`] : []),
      "A Unique Ability for 1 Action less, an Instant Maneuver where that leaves none - once an Encounter"].join(". ") } : {}) };
}

/** Which use of the mode makes this one: "magical" or "any" (an Instant, once a Round), "less" (1 Action less, once an Encounter), or "" - none. */
export function marvelousUse(item, uniqueType, { anyLeft = false, magicalLeft = true, lessLeft = false } = {}) {
  const one = (item?.system?.type === "standard") && ((Number(item?.system?.actionCost) || 0) === 1);
  if (one && magicalLeft && (uniqueType === "magical")) return "magical";
  if (one && anyLeft) return "any";
  return (lessLeft && (item?.system?.type === "standard") && ((Number(item?.system?.actionCost) || 0) >= 1)) ? "less" : "";
}

/** A Unique Ability as Circle of Light (3) makes it: 1 Action less - an Instant where it costs the one; one of a variable Action Cost, off what is spent. */
export function oneActionLess(maneuver) {
  const cost = Number(maneuver?.actionCost) || 0;
  if ((Number(maneuver?.actionCostMax) || 0) > cost) return { ...maneuver, actionDiscount: 1, instantAtNone: true };
  return (cost <= 1) ? { ...maneuver, type: "instant" } : { ...maneuver, actionCost: cost - 1 };
}

/** A Unique Ability the mode reaches: Magical - or any, by what is left of it this Round -, a Standard Maneuver of 1 Action; of more, by marvelousUse's "less". */
export function fitsMarvelous(item, uniqueType, mode = {}) {
  return Boolean(marvelousUse(item, uniqueType, mode));
}

/** The update an effect giving it makes: the toggle on, that many Actions off, and whose it is. */
export function instantGranted(reduce = 0, source = "") {
  return { [`flags.dbu-ttrpg.${INSTANT_MODE}`]: { on: true, reduce: Math.max(0, Number(reduce) || 0), source } };
}

/**
 * A Maneuver of yours used by its Instant button: made as an Instant Maneuver, and its Action Cost - less the box's - paid as it is. A
 * Signature Technique through its door, as ever.
 */
export async function useAsInstant(actor, itemId) {
  const item = actor?.items?.get(itemId);
  if (!item || (item.type !== "maneuver")) return false;
  const mode = instantMode(actor);
  const technique = (item.system.tags ?? []).includes("signature") && !item.system.signatureTechnique;
  const door = technique ? actor.items.find(each => (each.type === "maneuver") && each.system.signatureTechnique) : item;
  const maneuver = door ? definitionOf(door) : null;
  if (!maneuver || !fitsAsInstant(maneuver, mode)) return false;
  const cost = instantActionCost(maneuver, mode);
  if (game.combat?.started && cost && (actionsWithin(actor, "standard") < cost)) {
    ui.notifications.warn(`${actor.name} has not the ${cost} Action${(cost === 1) ? "" : "s"} for ${item.name} as an Instant.`);
    return false;
  }
  const used = await useManeuver(actor, { ...maneuver, type: "instant" }, technique ? { techniqueId: item.id } : {});
  if (used && cost && game.combat?.started) await spendActions(actor, cost, "standard");
  return used;
}

/**
 * Use one Signature Technique, through the character's Signature Technique Maneuver.
 *
 * @param {{via?: string}} options  how it is reached: "counter", "exploit", "throw", or "" for the
 *   Maneuver itself - what Required Counter and the like read.
 */
export async function useTechnique(actor, itemId, { atFeature = false, via = "", outOfSequence = false,
                                                  targetUuid = "", presetThrown = null, volleyball = null,
                                                  meteor = "", spiritSword = null, extraTargets = [],
                                                  armedAs = "", extraCharges = 0, extras = null, determined = false, exploit = null, portal = false } = {}) {
  const door = actor?.items?.find(item => (item.type === "maneuver") && item.system.signatureTechnique);
  if (!door) {
    ui.notifications.warn(`${actor?.name ?? "This character"} has no Signature Technique Maneuver. `
      + "Add the core Maneuvers on the Maneuvers tab.");
    return false;
  }
  // A Technique at Features only, targeted: at a Feature (feature-tokens.mjs).
  if (!atFeature && !targetUuid && onlyFeaturesTargeted()) atFeature = true;
  // Made in the Determined State for its duration (declarationTaken).
  if (determined) extras = { ...(extras ?? {}), determinedFor: true };
  return useManeuver(actor, definitionOf(door), { atFeature, techniqueId: itemId, via, outOfSequence,
    targetUuid, presetThrown, volleyball, meteor, spiritSword, extraTargets, armedAs, extraCharges, techniqueExtras: extras, exploit, portal });
}

/**
 * Put a Maneuver on the hotbar as a macro.
 *
 * Dropping an Item on the hotbar normally opens its sheet; a Maneuver is something you
 * do, so the macro uses it instead - the same call the sheet's own button makes.
 */
export function registerHotbarDrop() {
  Hooks.on("hotbarDrop", (bar, data, slot) => {
    if (data?.type !== "Item") return;

    const item = fromUuidSync(data.uuid);
    if (!item || (item.type !== "maneuver") || !item.actor) return;

    // Returning false stops Foundry making its own macro for the drop.
    createManeuverMacro(item, slot);
    return false;
  });
}

async function createManeuverMacro(item, slot) {
  const command = `game.dbu.useManeuver("${item.actor.uuid}", "${item.id}");`;
  const existing = game.macros.find(m => (m.name === item.name) && (m.command === command));

  const macro = existing ?? await Macro.implementation.create({
    name: item.name,
    type: "script",
    img: item.img,
    command,
    flags: { "dbu-ttrpg": { maneuverId: item.id } }
  });

  return game.user.assignHotbarMacro(macro, slot);
}

/** Reachable from a macro, which cannot import anything. */
export function registerMacroApi() {
  game.dbu ??= {};
  game.dbu.useManeuver = async (actorUuid, itemId) => {
    const actor = fromUuidSync(actorUuid);
    if (!actor) {
      ui.notifications.warn("That character no longer exists.");
      return false;
    }
    if (!actor.isOwner) {
      ui.notifications.warn(`You do not control ${actor.name}.`);
      return false;
    }
    return useOwnedManeuver(actor, itemId);
  };
}

/** Where the published Maneuvers live once imported. */
const PACK = "dbu-ttrpg.maneuvers";

/** What a Maneuver definition becomes as an Item. */
export function maneuverItemFrom(definition) {
  return {
    name: definition.name,
    type: "maneuver",
    flags: { "dbu-ttrpg": { sourceId: definition.id } },
    system: {
      maneuverId: definition.id,
      type: definition.type,
      description: definition.description ?? "",
      source: definition.source ?? "",
      actionCost: definition.actionCost ?? 1,
      actionCostMax: definition.actionCostMax ?? 0,
      actionCostOpen: Boolean(definition.actionCostOpen),
      kiCost: definition.kiCost ?? 0,
      kiCostPerBaseTier: definition.kiCostPerBaseTier ?? 0,
      attacking: Boolean(definition.attacking),
      absolute: Boolean(definition.absolute),
      requiresTarget: Boolean(definition.requiresTarget),
      defend: Boolean(definition.defend),
      intervene: Boolean(definition.intervene),
      united: Boolean(definition.united),
      duel: Boolean(definition.duel),
      duelEscape: Boolean(definition.duelEscape),
      exploit: Boolean(definition.exploit),
      empower: Boolean(definition.empower),
      dance: Boolean(definition.dance),
      spendsAllActions: Boolean(definition.spendsAllActions),
      noAttackThisRound: Boolean(definition.noAttackThisRound),
      grapple: Boolean(definition.grapple),
      launch: Boolean(definition.launch),
      choke: Boolean(definition.choke),
      suplex: Boolean(definition.suplex),
      terrainLift: Boolean(definition.terrainLift),
      godManeuver: Boolean(definition.godManeuver),
      divineMovement: Boolean(definition.divineMovement),
      divineRoar: Boolean(definition.divineRoar),
      energySync: Boolean(definition.energySync),
      godBind: Boolean(definition.godBind),
      godStrike: Boolean(definition.godStrike),
      godFinisher: Boolean(definition.godFinisher),
      transforms: Boolean(definition.transforms),
      reverts: Boolean(definition.reverts),
      stressPerAction: Number(definition.stressPerAction) || 0,
      noStressTest: Boolean(definition.noStressTest),
      encounterLimit: Number(definition.encounterLimit) || 0,
      kiPerAction: definition.kiPerAction === true,
      toss: Boolean(definition.toss),
      movement: Boolean(definition.movement),
      pin: Boolean(definition.pin),
      powerUp: Boolean(definition.powerUp || definition.asPowerUp),
      asPowerUp: Boolean(definition.asPowerUp),
      signatureTechnique: Boolean(definition.signatureTechnique),
      thrust: Boolean(definition.thrust),
      blockade: Boolean(definition.blockade),
      suddenStop: Boolean(definition.suddenStop),
      reflect: Boolean(definition.reflect),
      absorb: Boolean(definition.absorb),
      dirtyTrick: Boolean(definition.dirtyTrick),
      feint: Boolean(definition.feint),
      holdingBack: Boolean(definition.holdingBack),
      insult: Boolean(definition.insult),
      internalAttack: Boolean(definition.internalAttack),
      togglesState: definition.togglesState ?? "",
      fromTrait: definition.fromTrait ?? "",
      fromEffect: definition.fromEffect ?? 0,
      surgeKind: definition.surgeKind ?? "",
      surgeDicePerBaseTier: Number(definition.surgeDicePerBaseTier) || 0,
      adversaryActionCost: Number(definition.adversaryActionCost) || 0,
      magicTrick: Boolean(definition.magicTrick),
      exploitOnLoss: Boolean(definition.exploitOnLoss),
      gainsDestructiveArea: Boolean(definition.gainsDestructiveArea),
      clashSaves: [].concat(definition.clashSaves ?? []),
      clashDefenderSaves: [].concat(definition.clashDefenderSaves ?? []),
      moveSkill: definition.moveSkill ?? "",
      movePerRank: definition.movePerRank ?? 0,
      says: definition.says ?? "",
      clashDefenderSkills: [].concat(
        definition.clash?.defenderSkills ?? definition.clashDefenderSkills ?? []),
      baseManeuver: [].concat(definition.baseManeuver ?? []),
      baseForbids: [].concat(definition.baseForbids ?? []),
      damageCategoryShift: definition.damageCategoryShift ?? 0,
      strikePerTier: definition.strikePerTier ?? 0,
      woundPerTier: definition.woundPerTier ?? 0,
      asks: definition.asks ?? "",
      targetsApparel: Boolean(definition.targetsApparel),
      delays: Boolean(definition.delays),
      special: Boolean(definition.special),
      analysis: Boolean(definition.analysis),
      intuit: Boolean(definition.intuit),
      powerDrain: Boolean(definition.powerDrain),
      sense: Boolean(definition.sense),
      terrify: Boolean(definition.terrify),
      transfiguration: Boolean(definition.transfiguration),
      treatment: Boolean(definition.treatment),
      repair: Boolean(definition.repair),
      outsideDiminishing: Boolean(definition.outsideDiminishing),
      tailAttack: Boolean(definition.tailAttack),
      kiCostCoversProfile: Boolean(definition.kiCostCoversProfile),
      tailVariant: definition.tailVariant ?? "",
      kiCostPerTier: definition.kiCostPerTier ?? 0,
      kiCostGrowsPerBaseTier: Number(definition.kiCostGrowsPerBaseTier) || 0,
      exploitable: definition.exploitable ?? "",
      surge: Boolean(definition.surge),
      charge: Boolean(definition.charge),
      cancelCharge: Boolean(definition.cancelCharge),
      noEffort: Boolean(definition.noEffort),
      throws: Boolean(definition.throws),
      efforts: [].concat(definition.efforts ?? []),
      profile: definition.profile ?? "",
      clashSkill: definition.clash?.skill ?? definition.clashSkill ?? "",
      tags: [].concat(definition.tags ?? []),
      advantages: [].concat(definition.advantages ?? []),
      usageLimit: definition.usageLimit
        ? `${definition.usageLimit.amount}/${definition.usageLimit.per}`
        : "",
      script: definition.script ?? "",
      text: definition.text ?? ""
    }
  };
}

/** Fill the Maneuvers compendium from the files, so there is something to drag. */
export async function importCoreManeuvers() {
  const pack = game.packs.get(PACK);
  if (!pack) {
    ui.notifications.error("The DBU Maneuvers compendium is missing.");
    return;
  }
  if (pack.locked) {
    ui.notifications.warn("The DBU Maneuvers compendium is locked. Unlock it and try again.");
    return;
  }

  const index = await pack.getIndex({ fields: ["flags.dbu-ttrpg.sourceId"] });
  // getIndex returns a Collection, which is not an Array: it has map and filter but
  // not flatMap, so it is spread before being treated as one.
  const existing = new Set([...index].flatMap(entry =>
    [entry.flags?.["dbu-ttrpg"]?.sourceId, entry.name].filter(Boolean)));

  const available = allManeuvers();
  // An empty source is not the same as nothing being missing, and saying "already
  // imported" when no file was read sends you looking in the wrong place entirely.
  if (!available.length) {
    ui.notifications.error(
      "No Maneuvers were read from traits/maneuvers/. Check the console for why."
    );
    return;
  }

  const missing = available.filter(m => !existing.has(m.id) && !existing.has(m.name));
  if (!missing.length) {
    ui.notifications.info("Every core maneuver is already in the compendium.");
    return;
  }

  await Item.implementation.createDocuments(missing.map(maneuverItemFrom), { pack: PACK });
  ui.notifications.info(`Imported ${missing.length} core maneuver(s) into the compendium.`);
}

/**
 * The Maneuvers every character starts with.
 *
 * Copied onto each one rather than shared, because that is what makes them draggable
 * and lets Signature Techniques and Unique Abilities sit in the same list. The cost is
 * that updating a Core Maneuver has to reach every character - which is what the reload
 * button is for.
 */
export function coreManeuverItems({ adversary = false } = {}) {
  return allManeuvers()
    // And an Adversary's Villainous Maneuvers, "that all Adversaries have access to".
    .filter(m => (m.source === "Core Rule") || !m.source || (adversary && (m.source === "Villainous Maneuver")))
    .map(maneuverItemFrom);
}

/**
 * Manipulation Sorcery: "Target an Opponent who does not possess the Pure Good Z-Soul" and "You can only target a Character with this Unique
 * Ability once" - warned, never refused; and the one targeted kept, ever.
 */
async function manipulationWarned(actor, target) {
  if (!target) return true;
  const ever = actor.getFlag?.("dbu-ttrpg", "manipulatedEver") ?? [];
  if ((Number(target.system?.alignment) || 0) >= 2) ui.notifications.warn(`${target.name} is Pure Good: Manipulation Sorcery is not for them.`);
  if (ever.includes(target.uuid)) ui.notifications.warn(`${actor.name} has already used Manipulation Sorcery on ${target.name}.`);
  else await actor.setFlag("dbu-ttrpg", "manipulatedEver", [...ever, target.uuid]);
  return true;
}

/**
 * Mighty Magic (3): "If you use a Magic Attack with an AoE that is not of a Profile with 'Elemental' in the name, you may apply the Cataclysmic
 * Super Profile to that Attacking Maneuver" and (4): "If you use an Attacking Maneuver of the Mega Flare Profile (Magic) with a Ki Wager of at
 * least 1/2 of your Max Capacity, you may apply the Complete Annihilation Super Profile" - once an Encounter each, asked as the attack is
 * declared, its KP paid. On a Signature Technique its Super Profile; on any other attack, Cataclysmic's AoE over the whole Battlefield, and
 * Complete Annihilation carried as a borrowed one (chat.mjs postAttack's `borrowedSuper`).
 */
async function magicSuperProfile(actor, maneuver, declared) {
  const unchanged = { maneuver, declared };
  if (!declared || !maneuver.attacking || (declared.foundation !== "magic")) return unchanged;
  const slots = actor.system.effects?.slots ?? {};
  const encounter = game.combat?.id ?? "none";
  const technique = Boolean(maneuver.signature && !maneuver.signatureTechnique);
  const had = technique ? (maneuver.superProfile ?? "") : (declared.borrowedSuper ?? "");
  const ids = [declared.profile, maneuver.secondProfile].filter(Boolean);
  const elemental = ids.some(id => /elemental/i.test(PROFILES[id]?.label ?? ""));
  const { techniqueAttack } = await import("./technique-attack.mjs");
  const area = declared.area ?? (technique ? techniqueAttack(actor, maneuver, declared).area : null) ?? PROFILES[declared.profile]?.area ?? null;
  const offers = [
    ...((slots["warlock.cataclysmic"] === true) && area && !elemental && !area.wholeBattlefield
      && (actor.getFlag?.("dbu-ttrpg", "mightyCataclysmEncounter") !== encounter)
      ? [{ id: "cataclysmic-attack", flag: "mightyCataclysmEncounter", why: "a Magic Attack with an AoE, not Elemental" }] : []),
    ...((slots["warlock.annihilation"] === true) && ids.includes("megaFlare")
      && ((Number(declared.kiWager) || 0) * 2 >= (Number(actor.system.capacity?.max) || 0)) && ((Number(actor.system.capacity?.max) || 0) > 0)
      && (actor.getFlag?.("dbu-ttrpg", "mightyAnnihilationEncounter") !== encounter)
      ? [{ id: "complete-annihilation", flag: "mightyAnnihilationEncounter", why: "a Mega Flare with half your Max Capacity wagered" }] : [])
  ].filter(offer => !had || (offer.id !== had));
  // (A Basic Attack's borrowed one is Complete Annihilation alone - Cataclysmic there is its AoE; `had` names it.)
  if (!offers.length) return unchanged;
  const { declareQuestion } = await import("./maneuvers.mjs");
  const picked = await declareQuestion(actor, declared, { key: "mightyMagic", slot: "warlock.annihilation", kind: "choice", none: "no", title: `${actor.name}: Mighty Magic`,
    options: [...offers.map((offer, at) => ({ value: String(at),
      label: `${SUPER_PROFILES[offer.id]?.label ?? offer.id}${had ? ` in place of ${SUPER_PROFILES[had]?.label ?? had}` : ""} - ${offer.why} `
        + `(${superProfileKiPerTier(offer.id, "") * kiCostTier(actor)} Ki, its Prerequisite still needed; once an Encounter)` })), { value: "no", label: "No" }] });
  const offer = offers[Number(picked)];
  if (!offer || (picked === "no")) return unchanged;
  await actor.setFlag("dbu-ttrpg", offer.flag, encounter);
  // What it stands in place of: none where Cataclysmic goes on as an AoE (an AoE put on it as declared, or not a Signature Technique) - a
  // Signature Technique's own Super Profile stays then, and its Ki with it.
  const asArea = (offer.id === "cataclysmic-attack") && (Boolean(declared.area) || !technique);
  const was = (had && !asArea) ? superProfileKiPerTier(had, "") : 0;
  const out = { ...declared, superProfileKi: (Number(declared.superProfileKi) || 0) + ((superProfileKiPerTier(offer.id, "") - was) * kiCostTier(actor)) };
  // Cataclysmic's whole effect is its AoE: an AoE put on it as it was declared (Baneful Black Magic, Mighty Magic (2)) or its Profile's - the
  // whole Battlefield; a Signature Technique's own, its Super Profile.
  if (offer.id === "cataclysmic-attack") {
    if (asArea) return { maneuver, declared: { ...out, area: { ...area, wholeBattlefield: true }, areaAdded: true } };
    return { maneuver: { ...maneuver, superProfile: offer.id }, declared: out };
  }
  if (technique) return { maneuver: { ...maneuver, superProfile: offer.id }, declared: out };
  return { maneuver, declared: { ...out, borrowedSuper: offer.id } };
}

/**
 * Law-Defying Battle (7): "If you use a Signature Technique, you may apply the Absolute Annihilation Super Profile to that Attacking Maneuver"
 * - Complete Annihilation (the user's), once a Round, asked; as Karmic Assault's: its KP paid, its Prerequisite still applying, none it
 * has already replaced.
 *
 * @returns {Promise<?{maneuver: object, declared: object}>}
 */
/** The Super Profiles an effect offers on a Signature Technique now (grantedSuperProfile): [{id, flag, when, said}], or none. */
export function grantedSuperProfiles(actor, maneuver, declared) {
  if (!declared || !maneuver.signature || maneuver.signatureTechnique || maneuver.superProfile) return [];
  const slots = actor.system.effects?.slots ?? {};
  const roundNow = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const encounterNow = game.combat?.id ?? "none";
  // Law-Defying Battle (7): Complete Annihilation, once a Round. That Actually Hurt! (4): "either the All Out or Complete Annihilation Super
  // Profile", once an Encounter (its Trait says when).
  const sources = [
    ...((slots["superProfileOffer.completeAnnihilation"] === true) && (actor.getFlag?.("dbu-ttrpg", "annihilationRound") !== roundNow)
      ? [{ id: "complete-annihilation", flag: "annihilationRound", when: roundNow, said: "once a Round" }] : []),
    ...((slots["superProfileOffer.desperate"] === true) && (actor.getFlag?.("dbu-ttrpg", "desperateProfileEncounter") !== encounterNow)
      ? [{ id: "all-out", flag: "desperateProfileEncounter", when: encounterNow, said: "once an Encounter" },
        { id: "complete-annihilation", flag: "desperateProfileEncounter", when: encounterNow, said: "once an Encounter" }] : []),
    // Sign of Mastery (6): the same two, on the Favored Technique.
    ...((slots["superProfileOffer.favored"] === true) && (actor.getFlag?.("dbu-ttrpg", "favoredProfileEncounter") !== encounterNow)
      && favoredOf(actor, maneuver.itemId)
      ? [{ id: "all-out", flag: "favoredProfileEncounter", when: encounterNow, said: "once an Encounter" },
        { id: "complete-annihilation", flag: "favoredProfileEncounter", when: encounterNow, said: "once an Encounter" }] : []),
    // Technique Dedication (4): "if that Attacking Maneuver has 3+ Energy Charges applied to it" - Complete Annihilation's own Prerequisite.
    ...((slots["superProfileOffer.favoredCharged"] === true) && (actor.getFlag?.("dbu-ttrpg", "favoredChargedEncounter") !== encounterNow)
      && favoredOf(actor, maneuver.itemId)
      ? [{ id: "complete-annihilation", flag: "favoredChargedEncounter", when: encounterNow, said: "with 3+ Energy Charges, once an Encounter" }] : [])
  ];
  return sources;
}

/**
 * Law-Defying Battle (7) and That Actually Hurt! (4): a Super Profile on a Signature Technique (grantedSuperProfiles). `answer`: which of
 * them the attack window picked ("" none) - else asked here.
 *
 * @returns {Promise<?{maneuver: object, declared: object}>}
 */
export async function grantedSuperProfile(actor, maneuver, declared, answer = undefined) {
  const unchanged = { maneuver, declared };
  const sources = grantedSuperProfiles(actor, maneuver, declared);
  if (!sources.length) return unchanged;
  const { askPlayerChoice } = await import("./chat.mjs");
  const picked = (answer !== undefined) ? String(answer) : await askPlayerChoice(actor, `${actor.name}: ${maneuver.name}`, [...sources.map((source, at) => ({ value: String(at),
    label: `${SUPER_PROFILES[source.id]?.label ?? source.id} on it (${superProfileKiPerTier(source.id, "") * kiCostTier(actor)} Ki, its Prerequisite still `
      + `needed; ${source.said})` })), { value: "no", label: "No" }]);
  const source = (picked === "") ? null : sources[Number(picked)];
  if (!source || (picked === "no")) return unchanged;
  await actor.setFlag("dbu-ttrpg", source.flag, source.when);
  const ki = superProfileKiPerTier(source.id, "") * kiCostTier(actor);
  return { maneuver: { ...maneuver, superProfile: source.id },
    declared: { ...declared, superProfileKi: (Number(declared.superProfileKi) || 0) + ki } };
}

/**
 * Time Control (3): "When using a Signature Technique, you may add the Multi-Profile Super Profile to that Attacking Maneuver, but you must
 * select the Time Profile for the effects of Multi-Profile" - once an Encounter; Dominion Over Time (3): "[1/Round, 2/Encounter]". Asked, as
 * Genetic Focus: Glass's: a Super Profile it has already replaced, Multi-Profile's KP paid.
 */
/** Time Control (3)'s offer: {more, encounter, round, count} where it may be taken now, else null. */
export function timeProfileOffer(actor, maneuver, declared, given = "time") {
  const slots = actor.system.effects?.slots ?? {};
  if (!declared || !maneuver.signature || maneuver.signatureTechnique || (slots[`multiProfile.${given}`] !== true) || !PROFILES[given]) return null;
  if ([declared.profile].includes(given) || ((maneuver.superProfile === "multi-profile") && (maneuver.secondProfile === given))) return null;
  const more = slots[`multiProfile.${given}More`] === true;
  const encounter = game.combat?.id ?? "none";
  const round = `${encounter}:${game.combat?.round ?? 0}`;
  const used = actor.getFlag?.("dbu-ttrpg", `${given}Multi`) ?? {};
  const count = (used.encounter === encounter) ? (Number(used.count) || 0) : 0;
  if (count >= (more ? 2 : 1) || (more && (used.round === round))) return null;
  return { more, encounter, round, count };
}

/** `given`: which Profile it must be - Time, or another an effect names the same way (`multiProfile.<id>`: Barrier Blow). */
export async function timeProfileMulti(actor, maneuver, declared, answer = undefined, given = "time") {
  const unchanged = { maneuver, declared };
  const offer = timeProfileOffer(actor, maneuver, declared, given);
  if (!offer) return unchanged;
  const { more, encounter, round, count } = offer;
  const had = maneuver.superProfile ?? "";
  const { askPlayerChoice } = await import("./chat.mjs");
  // `answer`: the attack window's box (the user's, 2026-12-03) - else asked here.
  const said = (answer !== undefined) ? (answer ? "yes" : "no") : await askPlayerChoice(actor, `${actor.name}: ${maneuver.name}`, [
    { value: "yes", label: `Multi-Profile with the ${PROFILES[given].label} Profile${had ? ` (in place of ${SUPER_PROFILES[had]?.label ?? had})` : ""} - `
      + `${more ? "once a Round, twice an Encounter" : "once an Encounter"}` }, { value: "no", label: "No" }]);
  if (said !== "yes") return unchanged;
  const was = had ? superProfileKiPerTier(had, maneuver.secondProfile ?? "") : 0;
  const next = { ...maneuver, superProfile: "multi-profile", secondProfile: given };
  const out = { ...declared,
    superProfileKi: (Number(declared.superProfileKi) || 0) + ((superProfileKiPerTier("multi-profile", given) - was) * kiCostTier(actor)),
    advantages: withGranted(declared.advantages ?? [], PROFILES[given].grantsAdvantage) };
  await actor.setFlag("dbu-ttrpg", `${given}Multi`, { encounter, round, count: count + 1 });
  return { maneuver: next, declared: await wagerAgain(actor, next, declared, out, given, { quiet: answer !== undefined }) };
}
