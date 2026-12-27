/**
 * Whether a Signature Technique may be used right now, and against whom.
 *
 * The questions a Technique's own Disadvantages and its level ask at the Signature Technique
 * Maneuver: an Ultimate once per Combat Encounter and three Ultimates in all, Fake Out once a
 * Round, the Restricted family, Climax Attack's Thresholds, the chains of Lead Up and Special
 * Set Up, Mandatory Charge, a Delayed Technique still waiting to go off. Each answers with the
 * reason it refuses, or "" - said where the player clicks, never a silent no.
 *
 * Nothing here asks the player anything; the two Disadvantages that are the table's word
 * (Concentration, Sneak Attack) are asked where the Technique is used.
 */

import { environmentIdOf } from "./environments.mjs";
import { inNormalState, inTransformationOf, traitStanding } from "./transformations.mjs";
import { getTrait, traitsOfKind } from "./effects/traits.mjs";
import { weaponForms, wieldedWeapons } from "./gear.mjs";
import { featureRanks } from "./signature.mjs";
import { ULTIMATES_PER_ENCOUNTER, featureDef } from "./technique.mjs";
import { effectThreshold } from "./custom-buffs.mjs";
import { countsAsFavored, isFavoredTechnique } from "./favored.mjs";

/** The entry that counts one Ultimate used this Combat Encounter, across every Technique. */
export const ULTIMATE_USE = "encounter:ultimate-technique";

/** The entry Fake Out leaves for the rest of the Round. */
export const FAKE_OUT_USE = "round:fake-out";

const has = (technique, id) => (technique?.advantages ?? []).includes(id);
const ranks = (technique, id) => featureRanks(technique?.advantages ?? [], id);
const choice = (technique, id) => technique?.featureChoices?.[id] ?? "";

/** Majin See, Majin Do: what is Restricted is ignored on a Technique from Quick Learner. */
const restrictionsIgnored = (actor, technique) => Boolean(technique?.fromQuickLearner)
  && (actor?.system?.effects?.slots?.["quickLearner.ignoreRestricted"] === true);

/**
 * Restricted - Weapon: "You can only use this Signature Technique with a Weapon of that Weapon Category. If you have two ranks ... You can only use it
 * with that specific Weapon." The test each Weapon in hand is put to, in the form it is used in - or null where nothing restricts it.
 */
export function weaponRestriction(actor, technique) {
  if (!has(technique, "restricted-weapon") || restrictionsIgnored(actor, technique)) return null;
  const wanted = choice(technique, "restricted-weapon");
  if (!wanted) return null;
  // By what was chosen rather than the ranks: a Weapon's id, or a Category's.
  return (item, form) => (item?.id === wanted) || (form?.category === wanted);
}

/** The Stance a Technique is Restricted to: its id, by its name too where one was typed before there was a list. */
function stanceWanted(technique) {
  const said = choice(technique, "restricted-stance").trim().toLowerCase();
  if (!said) return null;
  return traitsOfKind("conditions").find(each => (each.stance === true)
    && ((each.id === said) || (String(each.name).toLowerCase() === said) || (String(each.name).toLowerCase() === `${said} stance`))) ?? null;
}

/** How many Ultimates this character has used this Combat Encounter. */
export function ultimatesUsed(actor) {
  return (actor?.system?.usedManeuvers ?? []).filter(entry => entry === ULTIMATE_USE).length;
}

/** "Refers to each Signature Technique individually": one use of this one, this Encounter. */
function usedThisEncounter(actor, technique) {
  return (actor?.system?.usedManeuvers ?? []).includes(`encounter:${technique.id}`);
}

/** Where a character stands in their Health Thresholds, as a rank: Healthy 0 ... Critical 3. */
const THRESHOLDS = ["healthy", "bruised", "injured", "critical"];
export function thresholdRank(actor) {
  return Math.max(0, THRESHOLDS.indexOf(effectThreshold(actor)));
}

/**
 * Sign of Mastery (4): "If you use your Favored Technique, you may choose one of its Disadvantages. Ignore that Disadvantage for the duration
 * of that Attacking Maneuver" (`favoredTechnique.ignoreDisadvantage`) - whether it is open for this use: once a Round, none ignored on it yet.
 * "This effect does not apply to any Signature Technique that is treated as your Favored Technique through the Technique Variant Advantage."
 */
export function mayIgnoreDisadvantage(actor, technique) {
  if ((actor?.system?.effects?.slots?.["favoredTechnique.ignoreDisadvantage"] !== true) || technique?.ignoredDisadvantage) return false;
  if (!isFavoredTechnique(actor, technique?.itemId ?? "")) return false;
  return actor.getFlag?.("dbu-ttrpg", "ignoredDisadvantageRound") !== `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`;
}

/** Its Disadvantages, each once. */
export function disadvantagesOf(technique) {
  return [...new Set(technique?.advantages ?? [])].filter(id => featureDef(id)?.owner === "disadvantages");
}

/** The Technique with that Disadvantage ignored, every rank of it, for this use - as it is where none is named. */
export function ignoringDisadvantage(technique, id) {
  return id ? { ...technique, advantages: (technique.advantages ?? []).filter(each => each !== id), ignoredDisadvantage: id } : technique;
}

/** The one Disadvantage that keeps it from being used and may be ignored: without it nothing refuses it. "" where none does. */
function waived(actor, technique, refusal) {
  if (!refusal(technique) || !mayIgnoreDisadvantage(actor, technique)) return "";
  return disadvantagesOf(technique).find(id => !refusal(ignoringDisadvantage(technique, id))) ?? "";
}

export function waivedDisadvantage(actor, technique, options = {}) {
  return waived(actor, technique, each => techniqueRefusal(actor, each, options));
}

export function waivedAgainst(actor, technique, target, options = {}) {
  return waived(actor, technique, each => refusalAgainst(actor, each, target, options));
}

/** Why this Technique cannot be used now, or "" - nothing, too, where the one Disadvantage that refuses it may be ignored (waivedDisadvantage). */
export function whyNotTechnique(actor, technique, options = {}) {
  const why = techniqueRefusal(actor, technique, options);
  return (why && waivedDisadvantage(actor, technique, options)) ? "" : why;
}

/** The same of a target. */
export function whyNotTechniqueAgainst(actor, technique, target, options = {}) {
  const why = refusalAgainst(actor, technique, target, options);
  return (why && waivedAgainst(actor, technique, target, options)) ? "" : why;
}

/**
 * Why this Technique cannot be used now, whoever it is aimed at, or "".
 *
 * @param {object} technique  its definition (definitionOf, through the door or not)
 * @param {{via?: string, ascended?: boolean, round?: number}} context
 *   `via` is how it is being reached: "counter" (Cross Counter), "exploit", "throw", or "" for
 *   the Signature Technique Maneuver itself.
 */
function techniqueRefusal(actor, technique, { via = "", ascended = false } = {}) {
  if (!actor || !technique) return "";
  const name = technique.name;

  // A Delayed Technique's Imminent is still on somebody: "you cannot use this Signature Technique".
  const delayed = actor.items?.get?.(technique.itemId)?.system?.signature?.delayed;
  if (delayed?.messageId) return `${name}'s Imminent has not gone off yet.`;

  // Ultimates (Minion Rules): "Minions cannot use Ultimate Signature Techniques." But Seedling Biology (1)'s Saibaman Bomb: "If this Character
  // is a Minion, it may still use the Saibaman Bomb Signature Technique."
  const minionMay = actor.items?.get?.(technique.itemId)?.flags?.["dbu-ttrpg"]?.minionUltimate === true;
  if ((technique.ultimate || ascended) && actor.system?.minion && !minionMay) return `${actor.name} is a Minion: no Ultimate Signature Technique.`;

  // Ultimates: "once per each Combat Encounter ... and only up to 3 ... during the entire Combat
  // Encounter". An Ascended Super counts as one.
  if (technique.ultimate || ascended) {
    if (technique.ultimate && usedThisEncounter(actor, technique)) {
      return `${name} has been used this Combat Encounter.`;
    }
    if (ultimatesUsed(actor) >= ULTIMATES_PER_ENCOUNTER) {
      return `${actor.name} has used ${ULTIMATES_PER_ENCOUNTER} Ultimate Signature Techniques this Combat Encounter.`;
    }
  }
  // Ascended Signature: "you cannot use this Signature Technique for the remainder of the Combat
  // Encounter" once it has become an Ultimate.
  if ((actor.system?.usedManeuvers ?? []).includes(`encounter:${technique.id}.ascended`)) {
    return `${name} ascended this Combat Encounter.`;
  }

  // Technique Master (1): "you cannot use the same Signature Technique more than once per Combat Round" - unless it may yet
  // become another through Flexible Technique (2), in either order (the user's): then asked at its declaration
  // (use-maneuver.mjs askTechniqueDeclaration), refused there if its Profile is not changed.
  if (usedThisRoundTwice(actor, technique) && !flexibleOpen(actor, technique)) {
    return `${name} has been used this Combat Round.`;
  }

  // Fake Out: "you cannot use a Signature Technique with the Fake Out Advantage if you've already
  // used one during this Combat Round."
  if (has(technique, "fake-out") && (actor.system?.usedManeuvers ?? []).includes(FAKE_OUT_USE)) {
    return `${actor.name} has used a Fake Out Technique this Round.`;
  }

  // Trap Attack: "you cannot use the Signature Technique Maneuver to select that Signature Technique while that Trap Square
  // exists" - but through the Trap Square, yes.
  if ((via !== "trap") && Array.from(actor.items ?? []).some(item => (item.type === "maneuver")
    && item.system?.unique?.trapTechnique && (item.system.unique.trapTechnique === technique.itemId))) {
    return `${name} is stored in a Trap Square.`;
  }

  // God Finisher's: "You may only use this Signature Technique through the God Finisher Maneuver".
  if (technique.godFinisher && (via !== "god-finisher")) return `${name} is only used through God Finisher.`;

  // Required Counter: "You cannot use this Signature Technique Maneuver except through the effects
  // of the Counter Advantage."
  if (has(technique, "required-counter") && (via !== "counter")) {
    return `${name} is only used through Counter.`;
  }

  // Climax Attack: below Bruised, Injured or Critical by rank.
  const climax = ranks(technique, "climax-attack");
  if (climax && (thresholdRank(actor) < climax)) {
    return `${name} needs ${actor.name} at ${["Bruised", "Injured", "Critical"][Math.min(climax, 3) - 1]} or worse.`;
  }

  // Restricted - Environment / State / Weather. Majin See, Majin Do: ignored on a Technique from Quick Learner.
  const unrestricted = restrictionsIgnored(actor, technique);
  const fits = weaponRestriction(actor, technique);
  const ofIts = type => !technique.foundation || (type === technique.foundation);
  if (fits && !wieldedWeapons(Array.from(actor.items ?? []))
    .some(item => weaponForms(item, getTrait).some(form => ofIts(form.weaponType) && fits(item, form)))) {
    return `${name} is only used with its chosen Weapon.`;
  }
  const stance = unrestricted ? null : stanceWanted(technique);
  if (stance && !((Number(actor.system?.conditions?.[stance.id]) || 0) > 0)) return `${name} is only used in the ${stance.name}.`;
  if (!unrestricted && has(technique, "restricted-environment")) {
    const wanted = choice(technique, "restricted-environment");
    const high = Number(actor.system?.battlefield?.highEnvironment) || 0;
    const ok = (wanted === "high") ? (high > 0)
      : (!high && (environmentIdOf(actor.system, getTrait) === wanted));
    if (wanted && !ok) return `${name} is only used in its chosen Environment.`;
  }
  if (!unrestricted && has(technique, "restricted-state")) {
    const wanted = choice(technique, "restricted-state");
    if (wanted && !((Number(actor.system?.states?.[wanted]) || 0) > 0)) {
      return `${name} is only used in its chosen State.`;
    }
  }
  if (!unrestricted && has(technique, "restricted-weather")) {
    const wanted = choice(technique, "restricted-weather");
    if (wanted && (actor.system?.battlefield?.weather?.id !== wanted)) {
      return `${name} is only used in its chosen Battle Weather.`;
    }
  }

  // A Technique a Trait chose as its own (`chosenTechnique:` - Violent Monster's Vile Technique: "You only have access to your Vile Technique
  // while you are in Monster Form and have access to the Violent Monster Trait"): only while that Trait wholly applies.
  const keeper = chosenTechniqueTrait(actor, technique.itemId);
  if (keeper && keeper.system?.transformation && (traitStanding(keeper, actor.items) !== "in")) {
    return `${name} is ${getTrait(keeper.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.chosenTechnique || "this Trait's"} - only used while ${keeper.name} applies.`;
  }

  // Time-Skipped: "This Attacking Maneuver can only be used through the effects of the Time-Skip Unique Ability."
  if (has(technique, "time-skipped") && (via !== "time-skip")) return `${name} is only used through Time-Skip.`;
  // Restricted - Transformation: in the chosen kind of Transformation, the chosen one, or one of the chosen Line.
  if (!unrestricted && has(technique, "restricted-transformation")) {
    const wanted = choice(technique, "restricted-transformation");
    if (wanted && !inTransformationOf(actor, wanted)) return `${name} is only used in its chosen Transformation.`;
  }
  // Restricted - Untransformed: "You cannot use this Signature Technique unless you are in your Normal State".
  if (!unrestricted && has(technique, "restricted-untransformed") && !inNormalState(actor)) {
    return `${name} is only used in your Normal State.`;
  }

  // Mandatory Charge: "use the Energy Charge Maneuver on this Technique two times for each rank".
  const mandatory = ranks(technique, "mandatory-charge");
  if (mandatory) {
    const charging = actor.system?.charging ?? {};
    // Uses of it, not the Energy Charges had: an additional one through a use (Magic Caster (2)'s) is not another use.
    const uses = ((charging.maneuverId === technique.itemId) ? (Number(charging.uses) || 0) : 0)
      // Finish Sign: "Stacks of Finisher are considered to be uses of the Energy Charge Maneuver for the sake of the
      // Mandatory Charge Disadvantage" - while it is this Technique that is declared.
      + (Array.from(actor.items ?? []).some(item => (item.type === "maneuver") && item.system?.unique?.finishSign
        && (item.system.unique.finishTechnique === technique.itemId))
        ? (Number(actor.system?.resources?.finisher?.stacks) || 0) : 0);
    if (uses < (2 * mandatory)) return `${name} needs ${2 * mandatory} uses of Energy Charge first (${uses} so far).`;
  }

  // Special Set Up: "if you didn't use your selected Special Maneuver as your last Maneuver this
  // Combat Round".
  if (has(technique, "special-set-up")) {
    const wanted = choice(technique, "special-set-up");
    const last = actor.system?.lastManeuver ?? {};
    const round = game?.combat?.started ? (game.combat.round ?? 0) : 0;
    if (wanted && ((last.maneuverId !== wanted) || (Number(last.round) !== round))) {
      return `${name} needs its Special Maneuver used just before it this Round.`;
    }
  }

  return "";
}

/**
 * Why this Technique cannot be aimed at this target, or "". The Disadvantages that are about who
 * it is aimed at: Grappling, Drop Down, Skyward Strike, Short Range at two ranks, Lead Up, and
 * the Restricted - Weapon one never, since that is about what is in hand.
 */
function refusalAgainst(actor, technique, target, { reach = null, among = null } = {}) {
  if (!actor || !technique || !target) return "";
  const name = technique.name;
  const rank = who => Math.max(0, Number(who?.system?.battlefield?.highEnvironment) || 0);

  if (has(technique, "grappling")) {
    const grapple = actor.system?.grapple ?? {};
    // "At least one of the target(s)": `among`, everybody it is aimed at.
    if ((grapple.role !== "grappler") || !(among ?? [target]).some(each => each?.uuid === grapple.partner)) {
      return `${name} is only used on somebody ${actor.name} is Grappling.`;
    }
  }
  if (has(technique, "drop-down")) {
    if (!(rank(actor) > 0) || !(rank(target) < rank(actor))) {
      return `${name} is only used from a High Environment against a target below it.`;
    }
  }
  if (has(technique, "skyward-strike")) {
    const deepSpace = rank(actor) && (rank(actor) === rank(target)) && (rank(actor) === DEEP_SPACE_RANK);
    if (!deepSpace && !(rank(target) > rank(actor)) && (rank(actor) > 0)) {
      return `${name} is only used against a higher target, or from the ground.`;
    }
  }
  if ((ranks(technique, "short-range") >= 2) && reach) {
    return `${name} only reaches its user's Melee Range: ${reach}`;
  }
  if (has(technique, "lead-up")) {
    const wanted = choice(technique, "lead-up");
    const last = actor.system?.lastManeuver ?? {};
    if (wanted && ((last.profile !== wanted) || !(last.hit ?? []).includes(target.uuid))) {
      return `${name} needs ${target.name} hit by your last Maneuver, made with its chosen Profile.`;
    }
  }
  return "";
}

/** Deep Space is the highest rank of High Environment. */
export const DEEP_SPACE_RANK = 4;

/**
 * What using this Technique writes down: the Ultimate count, the Encounter's use of an Ascended
 * one, the Round's Fake Out. The Technique's own once-per-Encounter is recorded by the door, as
 * its `through` limit.
 */
/** Technique Master (1): held, and this Technique used already this Combat Round. */
export function usedThisRoundTwice(actor, technique) {
  return (actor?.system?.effects?.slots?.["techniqueMaster.sameOnce"] === true)
    && (actor.system?.usedManeuvers ?? []).includes(`round:${technique?.id}.technique`);
}

/**
 * The Trait that chose this Technique as its own - its file's `chosenTechnique:` (what it calls it: "Vile Technique") and its `choose:
 * ownTechnique` answered with it - or null.
 */
export function chosenTechniqueTrait(actor, techniqueId) {
  if (!techniqueId) return null;
  return Array.from(actor?.items ?? []).find(item => {
    if (item.type !== "racial") return false;
    const trait = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    return Boolean(trait?.chosenTechnique) && (item.system?.chosen ?? []).some(entry => (entry.key === trait.id) && (entry.value === techniqueId));
  }) ?? null;
}

/** Flexible Technique (2): open on this Technique - one that counts as the Favored one, its once an Encounter not spent. */
export function flexibleOpen(actor, technique) {
  if (actor?.system?.effects?.slots?.["flexible.technique"] !== true) return false;
  const encounter = globalThis.game?.combat?.id ?? "none";
  if (actor.getFlag?.("dbu-ttrpg", "flexibleProfileEncounter") === encounter) return false;
  return countsAsFavored(actor, technique?.itemId || technique?.id);
}

export function techniqueUseEntries(technique, { ascended = false } = {}) {
  // Its own use this Round - Technique Master's "you cannot use the same Signature Technique more than once per Combat Round".
  const entries = [`round:${technique.id}.technique`];
  if (technique.ultimate || ascended) entries.push(ULTIMATE_USE);
  if (ascended) entries.push(`encounter:${technique.id}.ascended`);
  if (has(technique, "fake-out")) entries.push(FAKE_OUT_USE);
  return entries;
}
