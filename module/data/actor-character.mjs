import { traitAside, transformationQuestion } from "../aside.mjs";
import { PROFILE_BUYOUT_TP, levelLifePoints, optionalRule, tensionStress } from "../optional-rules.mjs";
import { minionGifts } from "../allies.mjs";
const { fields } = foundry.data;

import { alliesHolding, alliesInMelee, alliesRuling, alliesWithin, bestTier, guidingAllies, opponentsHolding, spectatingAllies, withinGuidance } from "../guidance.mjs";
import { applyPassives, applySlot, permits } from "../effects/interpreter.mjs";
import { programsFor } from "../effects/registry.mjs";
import { evaluate } from "../effects/conditions.mjs";
import { getTrait } from "../effects/traits.mjs";
import { favoredTechniqueTP } from "../favored.mjs";
import { hardnessValue } from "../features.mjs";
import { MAX_WEATHER_TIER } from "../weather.mjs";
import { LIGHT_LEVEL_MAX, LIGHT_LEVEL_MIN } from "../light.mjs";
import { SENSES } from "../senses.mjs";
import { customBuffThresholdFor } from "../custom-buffs.mjs";
import { ADVERSARY_CATEGORIES, adversaryExtra, adversaryGains, adversaryRanks, quickplayScores } from "../adversary.mjs";
import { FUSION_MAX_BASE_TIER, fusionRacialLife, fusionRacialSaves } from "../fusion.mjs";
import { craftedReading, groundIgnored, isNaturalArmor, naturalArmorFactor, platingBonusFlat, platingBonusPerBaseTier, platingBonusPerTier, shrunkSize, weatherResisted, costumeMendable,
  topLayerPiece } from "../gear.mjs";
import { MAX_HIGH_ENVIRONMENT, STANDARD_ENVIRONMENT, environmentIdOf, groundHardnessWith,
  qualitiesOf }
  from "../environments.mjs";
import {
  categoryFormula,
  greaterDiceCategory,
  maxCategoryIncrease,
  tierExtraDiceCategory
} from "../dice.mjs";
import {
  getRace,
  isMinionRace,
  racialAttributeChoices,
  racialAttributeIncrease,
  racialLifeModifier,
  racialSavingThrows,
  racialSkillRankCount,
  sizeForRace,
  creationSizesOf
} from "../races.mjs";

/**
 * The definitions of the Racial Traits and Talents a character holds - the Bestial Limit's set aside left out - and of the Options
 * chosen on them: what their headers say is read as the character is prepared (`holdsState`, `zeroScore`).
 */
function heldDefinitions(parent) {
  const items = Array.from(parent?.items ?? []);
  const defs = [];
  for (const item of items.filter(each => ["racial", "talent"].includes(each.type) && !traitAside(each, items, parent))) {
    const own = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    if (own) defs.push(own);
    for (const entry of (item.system?.chosen ?? []).filter(each => each?.key === "option")) {
      const option = getTrait(entry.value);
      if (option) defs.push(option);
    }
  }
  return defs;
}

/**
 * Fold one phase of passive effects into the character's derived data.
 *
 * Called three times during the pass, because amounts are themselves derived: the
 * earliest phase runs before the Tiers are known and may only use (bT), the middle one
 * has everything, and the last waits for Might and the Thresholds. A Slot declares
 * which phase it belongs to and the compiler refuses an amount that would read a value
 * not settled yet - that check is what makes the arrangement honest rather than hopeful.
 */
function runPhase(data, phase) {
  const { slots, active } = applyPassives(data.effects.programs, phase, passiveScope(data, data.effects.errors));
  Object.assign(data.effects.slots, slots);
  data.effects.active.push(...active);
}

/** What a passive's conditions are asked with. */
function passiveScope(data, errors) {
  return {
    data,
    errors,
    // The rulebook asks this as a Trait's name ("while you are not benefiting from
    // Balanced Warrior"), so it is answered by looking for that Trait among the ones
    // whose conditions currently hold. The visited set arrives through the scope, so
    // two Traits naming each other stop instead of recursing.
    benefitsFrom: (name, inner) => data.effects.programs.some(entry =>
      (entry.sourceName?.toLowerCase() === String(name).toLowerCase())
      && (entry.program.blocks ?? []).some(b => blockApplies(b, inner))
    )
  };
}

/** Whether a block would do anything right now, which is what "benefiting" means. */
function blockApplies(b, scope) {
  if (b.mode !== "passive") return false;
  return (b.statements ?? []).some(statement =>
    (statement.type !== "if") || evaluate(statement.condition, scope)
  );
}

/**
 * What effects add to one Slot, for values that are a component of a larger formula.
 *
 * Only the additive part: a multiplication has to land on the finished value, not on
 * one ingredient of it, so anything that can be multiplied goes through withEffects.
 */
function slot(data, key) {
  return data.effects?.slots?.[key]?.add ?? 0;
}

/**
 * A finished value with everything effects did to it: adds, then set/floor/ceiling,
 * then multiplications last, as Calculation Priority requires.
 *
 * **Nothing the system derives goes below zero.** A penalty large enough to take a
 * value past zero simply cancels whatever it was, rather than turning it into a number
 * that then drags a roll down with it. The exceptions are stated where they apply -
 * Undying letting Life Points go negative is one - and are opted into here rather than
 * being the default.
 */
/** The Top Layer of Apparel's Apparel Bonus, where it is not Armor or Weights and not broken - Body of Glass (3)'s. */
function topApparelBonus(system) {
  const top = topLayerPiece(Array.from(system.parent?.items ?? []));
  if (!top || ["armor", "weights"].includes(top.system?.crafted?.category)) return 0;
  const reading = craftedReading(top.system.crafted, { getTrait, difficulties: {}, data: system, baseTier: system.baseTierOfPower, category: true });
  if (!reading || (reading.breakLeft === 0)) return 0;
  return Math.max(0, Number(reading.bonus) || 0);
}

function withEffects(data, key, base, { min = 0, parts = null, as = "", wraps = false } = {}) {
  const value = applySlot(data.effects?.slots, key, base);
  const floored = (min === null) ? value : Math.max(min, value);

  // Filed under the Slot unless the caller says otherwise. One Slot can make several
  // values - the Wound Roll is three, one per Foundation - and filed under the Slot they
  // would overwrite one another, leaving the sheet showing the last one's workings
  // against all three numbers.
  recordWorkings(data, as || key, { slot: key, base, parts, raw: value, value: floored, min, wraps });
  return floored;
}

/**
 * "For each Health Threshold you are below" (Blood of the Warrior's): what `<key>.perThreshold` adds, times how many the
 * Life Points are below now - as a part of its own, named for what gave it.
 */
function perThreshold(data, key) {
  const per = data.effects?.slots?.[`${key}.perThreshold`];
  if (!per?.add) return { value: 0, parts: [] };
  const keys = Object.keys(DBUCharacterData.THRESHOLDS);
  // As an effect finds them - so many Health Thresholds higher or lower where a Custom Buff says so.
  const at = keys.indexOf(customBuffThresholdFor(data, DBUCharacterData.thresholdKey(data.life.value, data.life.thresholdMax ?? data.life.max, data.typicalMinion)));
  const below = keys.filter((each, index) => (index <= at) && DBUCharacterData.THRESHOLDS[each].counts).length;
  const value = per.add * below;
  const source = (per.parts ?? []).map(part => part.source).find(Boolean) ?? "Effects";
  return { value, parts: value ? [{ label: `${source} (${below} Threshold${below === 1 ? "" : "s"})`, value }] : [] };
}

/**
 * A Foundation's own Strike or Wound - `strike.energy`, `wound.physical` - on top of the shared one, where something raises
 * that Foundation's alone; the shared one, and its workings left where they were, where nothing does.
 */
/**
 * Size's row as the Size table writes it - per Tier: "+1(T)", "-2(T)" (the user's) - where all of it applied; where the floor of an
 * Aptitude stopped part of it, the number alone.
 */
function sizeWritten(applied, modifier, tier) {
  const perTier = modifier / Math.max(1, Number(tier) || 1);
  if (!applied || (applied !== modifier) || !Number.isInteger(perTier)) return undefined;
  return `${(perTier > 0) ? "+" : ""}${perTier}(T)`;
}

function ownFoundation(data, key, shared) {
  if (!data.effects?.slots?.[key]) return shared;
  // Wrapped round the shared one's workings, filed under this same key a moment ago (the user's: the Physical Wound's hover showed
  // one "Wound" row, Born for Battle and the rest folded into it): its rows, then this Foundation's own.
  if (data.effects?.workings?.[key]) return withEffects(data, key, shared, { wraps: true });
  return withEffects(data, key, shared, { parts: [{ label: key.startsWith("wound") ? "Wound" : "Strike", value: shared }] });
}

/**
 * What a value is made of, kept beside the value.
 *
 * Two halves, and only one of them can be worked out here. What effects did is in the
 * Slot - every contribution arrives with the name of the effect that made it - and what
 * the base is made of is an expression the caller wrote, which is why a caller that has
 * ingredients worth naming passes them in. One that does not says "Base", which is the
 * honest answer for a number the rules state outright.
 *
 * Written into the effects bag, which is rebuilt from scratch on every pass, so this can
 * never persist onto the document: it is a description of one derivation, not data.
 */
function recordWorkings(data, key, { slot: slotKey = key, base, parts, raw, value, min, wraps = false }) {
  if (!data.effects) return;
  data.effects.workings ??= {};

  // The Slot the value was run through, which is not the key it is filed under when the
  // caller said `as` - so read by that Slot's own name. It had been read by the filing
  // key, which found nothing for the three Wound Rolls ("wound.physical" is no Slot) and
  // the inner Slot's effects for a wrapped one, so neither ever named its own effects.
  const slot = data.effects.slots?.[slotKey];
  const contributions = Array.isArray(slot?.parts) ? slot.parts : [];

  // One Slot wrapped round another - Morale inside every Saving Throw, Persuasion inside
  // every Personality Skill. The inner one filed its workings under this same key a moment
  // ago; they are kept, and this one's effects go after them, so the hover names both.
  // Replacing them had left an effect on the inner Slot applied and never named.
  const inner = wraps ? data.effects.workings[key] : null;
  if (inner) {
    data.effects.workings[key] = {
      ...inner,
      contributions: [...(inner.contributions ?? []), ...contributions],
      floored: (min !== null) && (raw < min) ? min : inner.floored,
      value
    };
    return;
  }

  data.effects.workings[key] = {
    base,
    // Named ingredients where the caller gave them, and nothing invented where it did
    // not: a base with no parts is one number and says so.
    parts: Array.isArray(parts) ? parts.filter(part => part && part.label) : [],
    contributions,
    // Where a floor stopped it. Only worth a line when it actually bit - a value that
    // was never going to go below zero has nothing to explain.
    floored: (min !== null) && (raw < min) ? min : null,
    value
  };
}

/** Steady Momentum (2): the Actions it gave this Combat Round - kept on the character's flag with the Round they are of. */
/** Power Advantage's Action, for the Combat Round it was gained in. */
function powerAdvantageNow(data) {
  const held = data.parent?.flags?.["dbu-ttrpg"]?.powerAdvantage;
  const combat = globalThis.game?.combat;
  return (held && combat?.started && (held === `${combat.id}:${combat.round ?? 0}`)) ? 1 : 0;
}

function steadyActionsNow(data) {
  const held = data.parent?.flags?.["dbu-ttrpg"]?.steadyActions;
  const combat = globalThis.game?.combat;
  if (!held || !combat?.started) return 0;
  return (held.round === `${combat.id}:${combat.round ?? 0}`) ? Math.max(0, Number(held.n) || 0) : 0;
}

/**
 * Data model for the "character" Actor type in the DBU TTRPG system.
 * Based on the Attributes rules from https://dbu-rpg.com/attributes/
 */
export default class DBUCharacterData extends foundry.abstract.TypeDataModel {

  /** Highest Power Level a character can reach. */
  static MAX_POWER_LEVEL = 30;

  /** Life Points: 60 at PL1, +12 per Power Level after that. */
  static BASE_LIFE = 60;
  static LIFE_PER_LEVEL = 12;

  /** Ki Points: 50 at PL1, +12 per Power Level after that. */
  static BASE_KI = 50;
  static KI_PER_LEVEL = 12;

  /** Life Points gained per Power Level per point of Tenacity Score. */
  static LIFE_PER_TENACITY = 2;

  /**
   * An Attribute Score: 1, plus every Attribute Addition granted at or below the
   * given Power Level. Shared with the creation hook, which needs a Score before any
   * derived data exists.
   */
  /**
   * The total Attribute Score increase a character's race grants for one Attribute:
   * the race's fixed increases plus whatever the player picked for its choices.
   */
  static racialIncreaseFor(race, choices, key) {
    const chosen = racialAttributeChoices(race).reduce((total, choice, index) => {
      return total + ((choices[index] === key) ? choice.amount : 0);
    }, 0);
    return racialAttributeIncrease(race, key) + chosen;
  }

  static attributeScore(progression, key, powerLevel, racialIncrease = 0) {
    return 1 + racialIncrease + progression
      .filter(entry => entry.lvl <= powerLevel)
      .reduce((total, entry) => total + (entry.attributes?.[key] ?? 0), 0);
  }

  /**
   * Maximum Life Points. The flat part grows once per Power Level, while the Racial
   * Life Modifier, the Tenacity contribution and any Transformation bonus are granted
   * for EVERY Power Level - which is what makes a Tenacity increase apply
   * retroactively to Levels already gained.
   */
  static maxLife({ powerLevel, tenacityScore, racialLifeModifier = 0, lifePerLevelBonus = 0, levelLife = null }) {
    const perLevel = racialLifeModifier
      + (DBUCharacterData.LIFE_PER_TENACITY * tenacityScore)
      + lifePerLevelBonus;
    // `levelLife`: what the Levels after the first gave, where Alternate Life Point Generation rolls them (optional-rules.mjs).
    return DBUCharacterData.BASE_LIFE
      + ((levelLife === null) ? (DBUCharacterData.LIFE_PER_LEVEL * (powerLevel - 1)) : levelLife)
      + (perLevel * powerLevel);
  }

  /** Maximum Ki Points: a flat pool per Power Level, plus any Transformation bonus. */
  static maxKi({ powerLevel, kiPerLevelBonus = 0 }) {
    return DBUCharacterData.BASE_KI
      + (DBUCharacterData.KI_PER_LEVEL * (powerLevel - 1))
      + (kiPerLevelBonus * powerLevel);
  }

  /**
   * How many Skills a Skill Improvement may take twice.
   *
   * A Skill Improvement normally spreads across distinct Skills. The Level 1 one is
   * the exception: the extra Ranks it carries may be placed in a Skill already chosen
   * there - but only one Skill may be doubled up that way.
   */
  static PAIRED_SKILL_RANKS_LEVEL_1 = 1;

  /**
   * Whether a Skill can be taken in one more slot of a Skill Improvement, given what
   * the rest of that grant already holds.
   *
   * No Skill may appear more than twice, and only the Level 1 grant allows a Skill to
   * appear twice at all - and only one Skill within it.
   */
  static canRepeatSkillRank(entry, key, otherSlots, minion = false) {
    const taken = otherSlots.filter(slot => slot === key).length;
    if (taken === 0) return true;
    if (taken > 1) return false;
    if (!DBUCharacterData.isLevel1SkillImprovement(entry, minion)) return false;

    const pairs = new Set(
      otherSlots.filter(slot => slot && (otherSlots.filter(other => other === slot).length > 1))
    ).size;
    return pairs < DBUCharacterData.PAIRED_SKILL_RANKS_LEVEL_1;
  }

  /**
   * The Skills a character may add Specialties to, on their Settings tab (the user's): each one added a Skill of its own, as the
   * Core ones are - Craft's with Scholarship, Required, and the Repair Maneuver at 2 Ranks; Knowledge's with Scholarship - listed
   * after its Skill's Core ones. Keyed from the Skill's own (`craft...`, `knowledge...`), so whatever reads "any Craft" or "any
   * Knowledge" by its key counts it too.
   */
  static SPECIALTY_BASES = Object.freeze({
    craft: { label: "Craft", after: "craftVehicles", skill: { attribute: "scholarship", required: true, specialManeuver: "repair" } },
    knowledge: { label: "Knowledge", after: "knowledgeHistory", skill: { attribute: "scholarship" } }
  });

  /** The Skill table with a character's own Specialties in it, each after its Skill's Core ones. */
  static skillTableOf(specialties = []) {
    const added = Array.from(specialties ?? []).filter(entry => entry?.id && DBUCharacterData.SPECIALTY_BASES[entry.base]
      && !(entry.id in DBUCharacterData.SKILLS));
    if (!added.length) return DBUCharacterData.SKILLS;
    const table = {};
    for (const [key, skill] of Object.entries(DBUCharacterData.SKILLS)) {
      table[key] = skill;
      for (const [base, def] of Object.entries(DBUCharacterData.SPECIALTY_BASES)) {
        if (def.after !== key) continue;
        for (const entry of added.filter(each => each.base === base)) {
          table[entry.id] = { ...def.skill, label: `${def.label} (${String(entry.name ?? "").trim() || "Unnamed"})`, base, custom: true };
        }
      }
    }
    return Object.freeze(table);
  }

  /** Which Skill a Specialty belongs to - "craft", "knowledge" - Core or added; blank for any other Skill. */
  static skillFamily(key) {
    return Object.keys(DBUCharacterData.SPECIALTY_BASES).find(base => String(key ?? "").startsWith(base)) ?? "";
  }

  /** This character's Skill table: the Core Skills and the Specialties added on their Settings tab. */
  get skillTable() {
    return DBUCharacterData.skillTableOf(this.skillSpecialties);
  }

  /** Skill rank slots granted by a Skill Improvement: 6 for the Level 1 slot, 4 otherwise. */
  static SKILL_RANK_SLOTS = 4;
  static SKILL_RANK_SLOTS_LEVEL_1 = 6;

  /** Placeholder rank choices, standing in until the skill list is implemented. */
  static SKILL_RANK_OPTIONS = ["1", "2", "3", "4"];


  /**
   * Every Skill, keyed by id, with the Attribute that governs it.
   *   required        - cannot be rolled at all without at least one Rank.
   *   encompassing    - covers a field broad enough to need a written specialisation.
   *   specialManeuver - the Special Maneuver two Ranks in it grants access to.
   * Force and Tenacity govern no Skills.
   */
  static SKILLS = Object.freeze({
    // "Special Maneuver: you gain access to the Flip Maneuver", at the 2+ Ranks every
    // Skill grants one at - and it is also the Skill the Flip entry counts for distance.
    // Those two being the same Skill is a coincidence of this entry rather than a rule:
    // Bluff opens the Feint and the Dirty Trick rolls Bluff without being opened by it.
    //
    // Acrobatics grants the Stretch Adventuring Maneuver too. Not recorded, like Forage,
    // Scam and Fraud: there are no Adventuring Maneuvers in this system and no entries to
    // build them from.
    acrobatics:       { label: "Acrobatics",       attribute: "agility",
                        specialManeuver: "flip" },
    flight:           { label: "Flight",           attribute: "agility",     required: true,
                        specialManeuver: "soar" },
    // The Hide Maneuver, opened at 2+ Ranks like every other Skill's (the user's ruling).
    stealth:          { label: "Stealth",          attribute: "agility",
                        specialManeuver: "hide" },
    // The Snatch Maneuver, opened at 2+ Ranks like every other Skill's.
    thievery:         { label: "Thievery",         attribute: "agility",
                        specialManeuver: "snatch" },

    // Craft's Specialties - "Basic Item ... Apparel ... Weapons ... Vehicles" - each a Skill of its own,
    // with its own Ranks and Bonus (the user's ruling). `craft` is the Basic Item one, so the Ranks a
    // character had in Craft are theirs. "Special Maneuver: You gain access to the Repair Maneuver" - at 2+
    // in any of the four; what it mends asks for its own.
    craft:            { label: "Craft (Basic Item)", attribute: "scholarship", required: true,
                        specialManeuver: "repair" },
    craftApparel:     { label: "Craft (Apparel)",  attribute: "scholarship", required: true,
                        specialManeuver: "repair" },
    craftWeapons:     { label: "Craft (Weapons)",  attribute: "scholarship", required: true,
                        specialManeuver: "repair" },
    craftVehicles:    { label: "Craft (Vehicles)", attribute: "scholarship", required: true,
                        specialManeuver: "repair" },
    investigation:    { label: "Investigation",    attribute: "scholarship",
                        specialManeuver: "analysis" },
    // Knowledge's Specialties - "Science ... Profession ... History" - each a Skill of its own, as Craft's
    // are (the user's ruling). `knowledge` is the Science one, so the Ranks a character had are theirs.
    knowledge:        { label: "Knowledge (Science)", attribute: "scholarship" },
    knowledgeProfession: { label: "Knowledge (Profession)", attribute: "scholarship" },
    knowledgeHistory: { label: "Knowledge (History)", attribute: "scholarship" },
    // "2 Skill Ranks in Medicine give the Treatment Maneuver" - the 2+ every Skill grants
    // one at. The sixth entry where the Skill that opens a Maneuver is a Skill that
    // Maneuver rolls, and still not a rule: Bluff opens the Feint and the Dirty Trick rolls
    // Bluff without being opened by it.
    //
    // Required, which the entry marks as no "(R)" here but the Skill list does: no Rank, no
    // roll. So Treatment opens one Rank after Medicine becomes rollable.
    medicine:         { label: "Medicine",         attribute: "scholarship", required: true,
                        specialManeuver: "treatment" },

    // "Special Maneuver: you gain access to the Sense Maneuver", at the 2+ Ranks every
    // Skill grants one at - and the Skill that Maneuver's own Clash is rolled with. The
    // fourth entry where those two are the same Skill, after Acrobatics/Flip,
    // Concealment/Holding Back and Intuition/Intuit, and still not a rule: Bluff opens the
    // Feint and the Dirty Trick rolls Bluff without being opened by it. Being the Skill a
    // Maneuver rolls and being the Skill that hands it over stay two questions, and only
    // the Skill's own entry answers the second.
    //
    // Required, which the entry marks as "Clairvoyance (R)": no Rank, no roll at all. So
    // the Maneuver opens one Rank after the Skill becomes rollable.
    //
    // It grants the Gauge Adventuring Maneuver as well - a seventh alongside Forage, Scam,
    // Fraud, Stretch, Power Regulation and Profiling, none of them recorded.
    //
    // Two lines of its ARC Tips point at machinery that is not here, and both are the GM's
    // to run as ARC Tips are. "It's fine to let this Skill Check be against a Difficulty
    // Category when sensing some NPCs": there are no Difficulty Categories in this system
    // at all - a Skill Check is rolled off the sheet or it is one half of a Clash, and
    // nothing measures one against a stated number. And "Ranks in the Clairvoyance Skill
    // are also used for Hide and Seek", which is a rule in a section this system has not
    // got.
    clairvoyance:     { label: "Clairvoyance",     attribute: "insight",     required: true,
                        specialManeuver: "sense" },
    // "Special Maneuver: you gain access to the Holding Back Maneuver", at the 2+ Ranks
    // every Skill grants one at - and the Skill the Maneuver's own stacks improve, which
    // is a coincidence of this entry rather than a rule.
    //
    // Required, which the entry marks as "Concealment (R)": no Rank, no roll. So the
    // Maneuver opens one Rank after the Skill becomes rollable at all.
    //
    // It grants the Power Regulation Adventuring Maneuver too - a fifth alongside Forage,
    // Scam, Fraud and Stretch, none of them recorded: there are no Adventuring Maneuvers
    // in this system and no entries to build them from.
    concealment:      { label: "Concealment",      attribute: "insight",     required: true,
                        specialManeuver: "holding-back" },
    creatureHandling: { label: "Creature Handling", attribute: "insight" },
    // "Special Maneuver: you gain access to the Intuit Maneuver", at the 2+ Ranks every
    // Skill grants one at - and the Skill that Maneuver is named after, which is a
    // coincidence of this entry rather than a rule.
    //
    // It grants the Profiling Adventuring Maneuver as well: a sixth alongside Forage, Scam,
    // Fraud, Stretch and Power Regulation, none of them recorded.
    intuition:        { label: "Intuition",        attribute: "insight",
                        specialManeuver: "intuit" },
    // The Search Maneuver, opened at 2+ Ranks like every other Skill's (the user's ruling).
    perception:       { label: "Perception",       attribute: "insight",
                        specialManeuver: "search" },
    // The Eject Maneuver, opened at 2+ Ranks like every other Skill's.
    pilot:            { label: "Pilot",            attribute: "insight",     required: true,
                        specialManeuver: "eject" },
    // "Special Maneuver: you gain access to the Brace Maneuver." Two Ranks opens it, like
    // every other Skill's; the 4+ in Brace's own entry is a different threshold in the
    // same Skill, and doubles what it is worth rather than opening it.
    //
    // Survival also grants the Forage Adventuring Maneuver, which is not recorded here
    // because there are no Adventuring Maneuvers in this system and no Forage entry to
    // build one from. A field naming a Maneuver the library has not got is the one thing
    // this table refuses to carry.
    survival:         { label: "Survival",         attribute: "insight",
                        specialManeuver: "brace" },

    // "Special Maneuver: you gain access to the Magic Trick Maneuver."
    //
    // And the first Skill whose Adventuring Maneuver line reads N/A - every other one so
    // far has named at least one. Nothing to record either way while there are no
    // Adventuring Maneuvers here, but it is the first Skill that would still have nothing
    // to record once there are.
    //
    // Its prose says "it lacks a Combat Maneuver due to the skill being used for a large
    // amount of effects", which sits oddly beside the Special Maneuver line naming one -
    // the Magic Trick is a Standard Maneuver used in combat. The stat lines are what is
    // built from, since they are the ones that say what a character gets.
    useMagic:         { label: "Use Magic",        attribute: "magic",       required: true,
                        specialManeuver: "magic-trick" },

    // "Special Maneuver: you gain access to the Feint Maneuver", at the 2+ Ranks every
    // Skill grants one at.
    //
    // Not the Dirty Trick Maneuver, although that is a Clash made with Bluff too - what
    // opens that one is something else, and has not been read yet. A Skill being the one a
    // Maneuver rolls is not the same question as being the one that hands it over.
    //
    // Bluff grants the Scam and Fraud Adventuring Maneuvers as well - two of them, where
    // Survival named one. Not recorded, for the same reason Forage is not: there are no
    // Adventuring Maneuvers in this system and no entries to build them from.
    bluff:            { label: "Bluff",            attribute: "personality",
                        specialManeuver: "feint" },
    cooking:          { label: "Cooking",          attribute: "personality" },
    // "Special Maneuver: you gain access to the Terrify Maneuver", at the 2+ Ranks every
    // Skill grants one at - and the Skill that Maneuver's own Clash is rolled with, on both
    // sides of it, since its slash offers the defender Intimidation back. The fifth entry
    // where the Skill that opens a Maneuver is the Skill it rolls, and still not a rule:
    // Bluff opens the Feint and the Dirty Trick rolls Bluff without being opened by it.
    //
    // Not Required, unlike Clairvoyance: no "(R)" on the entry. So this one opens at two
    // Ranks from nothing rather than two Ranks after the Skill became rollable.
    //
    // It grants the Frighten Adventuring Maneuver too - an eighth alongside Forage, Scam,
    // Fraud, Stretch, Power Regulation, Profiling and Gauge, none of them recorded: there
    // are no Adventuring Maneuvers in this system and no entries to build them from. Worth
    // noticing that Frighten and Terrify are two different Maneuvers out of the one Skill,
    // which is what the two lines are for.
    //
    // Its ARC Tips ask for nothing this system has not got - guards, street thieves and
    // weaker NPCs are all a Skill Check the GM calls for, which is what an Intimidation
    // Check already is.
    intimidation:     { label: "Intimidation",     attribute: "personality",
                        specialManeuver: "terrify" },
    performance:      { label: "Performance",      attribute: "personality",
                        specialManeuver: "hype" },
    // The Talk Maneuver, opened at 2+ Ranks like every other Skill's.
    persuasion:       { label: "Persuasion",       attribute: "personality",
                        specialManeuver: "talk" }
  });

  /**
   * The Base Die every check is rolled with. Matches the die the Attribute roll has
   * always used; if the rules call for a different one, this is the only place to change.
   */
  static BASE_DIE = "1d10";

  /**
   * The Ranks a Skill wants before it opens its Special Maneuver.
   *
   * "A Special Maneuver for gaining 2+ Skill Ranks in that Skill." Two, and the "+" is
   * what makes it a floor rather than a step - a third Rank opens nothing further.
   */
  static SKILL_MANEUVER_RANKS = 2;

  /** A natural 1 is a Botch: this much is subtracted from the result. */
  static BOTCH_PENALTY = 2;

  /**
   * The highest Natural Result that scores a Botch. One by default; effects raise it.
   *
   * The mirror of the Critical Target, and read the same way: a Botch is any Natural
   * Result at or below this, just as a Critical is any at or above the Critical Target.
   */
  static BOTCH_RANGE_DEFAULT = 1;

  /**
   * A critical on a Skill roll always adds a flat 1d4. Every other roll uses the
   * character's Critical Extra Dice, which grow with the Tier of Power.
   */
  static SKILL_CRITICAL_DIE = "1d4";

  /**
   * Which Attribute each Saving Throw is rolled off.
   *
   * A static rather than a literal inside `prepareDerivedData`, because something else
   * needs to know the names before the Saving Throws themselves exist: a Slot written
   * `save.corporeal` is checked against this list, and that check runs in a phase that
   * happens before they are worked out. It used to be checked against the derived object,
   * which is empty at that point - so every `save.<name>` an effect wrote was thrown away
   * as an unknown Slot.
   */
  /** The senses a Check can rely on. See senses.mjs. */
  static SENSES = SENSES;

  static SAVING_THROWS = Object.freeze({
    impulsive: "agility",
    corporeal: "tenacity",
    cognitive: "insight",
    morale: "personality"
  });

  /**
   * The Light Levels run from -2 to 2, which is what the table prints.
   *
   * The names and the numbers live in the Trait files, one per Level, where the rules
   * they carry live. These two are the ends of the range, so the field can refuse
   * anything outside it without the schema having to read the library.
   */
  /** The highest Hardness Rank there is: "There are 6 Hardness Ranks", 0 to 5. */
  static MAX_HARDNESS_RANK = 5;

  static LIGHT_LEVEL_MIN = LIGHT_LEVEL_MIN;

  static LIGHT_LEVEL_MAX = LIGHT_LEVEL_MAX;

  /**
   * The Difficulty Categories a Skill Check can be rolled against, and their Target
   * Numbers.
   *
   * "You may be required to make a Skill Check against an Opponent in the form of a Clash
   * or against a set Difficulty Category." The Clash half has always been here; this is
   * the other one.
   *
   * "You must match or exceed the listed value of the TN" - so meeting it is enough, which
   * is the opposite of how a Clash is settled. There a tie goes to the Defender, because
   * there is somebody on the other side for it to go to; a number is nobody.
   *
   * Flat, and the same for everybody. Nothing here scales with the Tier of Power - what
   * grows against a fixed Target Number is the Skill Bonus, which is half the Attribute Score
   * plus two a Rank.
   *
   * "The names represent a general idea of the skill level that should be required to beat
   * them, for the sake of ARCs who introduce Skill Checks when engaging in more narrative
   * storytelling." So the name is the part a table talks in and the number is what the
   * roll is measured against - which is why both are carried onto the card.
   */
  static DIFFICULTIES = Object.freeze({
    novice:      { label: "Novice",      tn: 6 },
    apprentice:  { label: "Apprentice",  tn: 10 },
    qualified:   { label: "Qualified",   tn: 14 },
    expert:      { label: "Expert",      tn: 18 },
    master:      { label: "Master",      tn: 22 },
    grandmaster: { label: "Grandmaster", tn: 26 }
  });

  /**
   * A roll crits when the Base Die meets or beats the Critical Target. It starts at 10
   * and effects can lower it, but never below 7.
   */
  static CRITICAL_TARGET_DEFAULT = 10;
  static CRITICAL_TARGET_MIN = 7;

  /** The most Karma Points a character can hold. */
  static KARMA_MAX = 4;

  /**
   * "Alignment can be seen as a sliding scale that can be numerically rated." Each by its
   * number, Pure Good 2 down to Pure Evil -2; the text is the rulebook's own line for it.
   */
  static ALIGNMENTS = Object.freeze({
    2: { label: "Pure Good", text: "There is no evil in your heart." },
    1: { label: "Good", text: "While you are on the side of good, there are hints of evil within you." },
    0: { label: "Neutral", text: "You live a life unsubscribed to an overarching ‘good’ or ‘evil’ agenda." },
    [-1]: { label: "Evil", text: "While you are on the side of evil, there are hints of good within you." },
    [-2]: { label: "Pure Evil", text: "There is no good in your heart." }
  });

  /** The most Energy Charges one Attacking Maneuver can carry. */
  static MAX_ENERGY_CHARGES = 7;

  /**
   * What one Energy Charge adds to the Wound Roll of the Maneuver carrying it.
   *
   * A Signature Technique gets the larger die. Which one it is comes from the Maneuver
   * carrying a `signature` tag - the concept has no home of its own in the system yet,
   * and a tag is the hook that will not have to move when it does.
   */
  static energyChargeDie(signature, extraCategories = 0) {
    return categoryFormula(DBUCharacterData.energyChargeCategory(signature, extraCategories));
  }

  /**
   * The Dice Category of one Energy Charge's die: a d6 (Category 2), and "Charged Up. All
   * levels of Signature Technique increase the Dice Category of Energy Charges by 1". Other
   * increases - Maximum Charge, Super Beam - come in as `extraCategories`. Energy Charges
   * are exempt from the limit on Dice Category increases, so nothing caps this.
   */
  static energyChargeCategory(signature, extraCategories = 0) {
    return DBUCharacterData.ENERGY_CHARGE_CATEGORY + (signature ? 1 : 0)
      + Math.max(0, Number(extraCategories) || 0);
  }

  /** A d6: the Category an Energy Charge's die starts at. */
  static ENERGY_CHARGE_CATEGORY = 2;

  /** Column headings for the Attributes in the progression table. */
  static ATTRIBUTE_ABBREVIATIONS = Object.freeze({
    agility: "AG",
    force: "FO",
    tenacity: "TE",
    scholarship: "SC",
    insight: "IN",
    magic: "MA",
    personality: "PE"
  });

  /**
   * Skills that care how big you are. Being larger makes you harder to hide and easier
   * to take seriously, so the same step counts against one and for the other.
   */
  static SIZE_SKILL_ADJUSTMENTS = Object.freeze({
    stealth: -1,
    intimidation: 1
  });

  /** Each Skill Rank adds this much to the Skill's bonus. */
  static SKILL_RANK_BONUS = 2;

  /** Highest number of Ranks one Skill may hold: 2 at ToP 1, one more per Tier, capped at 5. */
  static skillRankCap(tierOfPower) {
    return Math.min(5, tierOfPower + 1);
  }

  /**
   * Base Tier of Power at a given Power Level: 1 for Levels 1-4, then one more per
   * five. This is the Tier a character has by Level alone, before anything alters it.
   */
  static tierOfPowerFor(powerLevel) {
    return Math.floor(powerLevel / 5) + 1;
  }

  /**
   * Whether one Skill's Ranks stay within the cap at every point they were earned.
   *
   * A Rank is only legal if it was legal when gained, so the whole sequence has to be
   * replayed: the racial Ranks first, since those come with Power Level 1, then each
   * Skill Improvement in Level order, checking the cap for that Level's Tier of Power
   * as we go. Checking only the final total against the final cap would let a racial
   * Rank slip in on top of Ranks that already filled an earlier Tier's allowance.
   */
  static rankSequenceIsLegal(key, racialRanks, progression) {
    let count = racialRanks.filter(rank => rank === key).length;
    if (count > DBUCharacterData.skillRankCap(DBUCharacterData.tierOfPowerFor(1))) return false;

    for (const entry of progression) {
      if (entry.choice !== "Skill Improvement") continue;
      count += entry.skillRanks.filter(rank => rank === key).length;
      if (count > DBUCharacterData.skillRankCap(DBUCharacterData.tierOfPowerFor(entry.lvl))) return false;
    }
    return true;
  }

  /** Capacity: 20 at Power Level 1, plus 4 for every Level above it. */
  static BASE_CAPACITY = 20;
  static CAPACITY_PER_LEVEL = 4;

  /**
   * The three Foundations an attack can have, and the Attribute each one draws its
   * Damage Attribute from. Physical and Energy both use Force; Magic uses Magic.
   */
  static FOUNDATIONS = Object.freeze({
    physical: { label: "Physical", attribute: "force" },
    energy: { label: "Energy", attribute: "force" },
    magic: { label: "Magic", attribute: "magic" }
  });

  /** Attacking Maneuvers in a Combat Round that cost nothing before stacks begin. */
  static FREE_ATTACKS_PER_ROUND = 3;

  /** "You can't do more than 2 Absolute Attacks during a single Combat Round." */
  static MAX_ABSOLUTE_ATTACKS_PER_ROUND = 2;

  /**
   * "For each stack of DOT you possess, reduce your Life Points by 1(bT) at the start of
   * your turn."
   *
   * No ceiling: the rule states none, and how long a stack lasts is the business of
   * whatever applied it rather than of the stack.
   */
  static DOT_PER_STACK_PER_BASE_TIER = 1;

  /**
   * The most Super Stacks a character can hold: "You can possess up to 3 Super Stacks."
   *
   * The one ceiling there is. The stored count is not clamped to it, so that a source
   * granting a fourth can be seen to have granted one - what is capped is what holding
   * them is worth, which is what everything else reads.
   */
  static MAX_SUPER_STACKS = 3;

  /**
   * Which Foundations Massive Power reaches: "the Wound Rolls of your Physical and
   * Energy Attacks". A Magic Attack gets nothing from it, even though a Super Stack
   * still costs its owner the same Muscle Penalty.
   */
  static MASSIVE_POWER_FOUNDATIONS = Object.freeze(["physical", "energy"]);

  /** Massive Power applies this fraction of the Force Modifier, once per stack. */
  static MASSIVE_POWER_DIVISOR = 4;

  /**
   * Stacks of Diminishing Defense gained per Attacking Maneuver aimed at you: one at
   * Base Tier of Power 1-2, and one more for every two Tiers after that.
   */
  static diminishingDefensePerAttack(baseTierOfPower) {
    return Math.floor((baseTierOfPower + 1) / 2);
  }

  /**
   * Size Categories, smallest first. Defense Value and Soak move in opposite
   * directions - the smaller you are the harder you are to hit, the larger you are the
   * more you shrug off - and both scale with Tier of Power, hence the (T) notation.
   *
   * Only Small, Medium and Large may be chosen at Character Creation; the rest exist
   * because effects and Traits can move a character into them.
   */
  static SIZES = Object.freeze({
    nano:     { label: "Nano",     meleeRange: 0, speed: -6, defensePerTier: 3,  soakPerTier: -3, squares: "1" },
    tiny:     { label: "Tiny",     meleeRange: 0, speed: -3, defensePerTier: 2,  soakPerTier: -2, squares: "1" },
    small:    { label: "Small",    meleeRange: 0, speed: 0,  defensePerTier: 1,  soakPerTier: -1, squares: "1", selectable: true },
    medium:   { label: "Medium",   meleeRange: 0, speed: 0,  defensePerTier: 0,  soakPerTier: 0,  squares: "1", selectable: true },
    large:    { label: "Large",    meleeRange: 0, speed: 0,  defensePerTier: -1, soakPerTier: 1,  squares: "1", selectable: true },
    enormous: { label: "Enormous", meleeRange: 1, speed: 3,  defensePerTier: -2, soakPerTier: 2,  squares: "2x2" },
    gigantic: { label: "Gigantic", meleeRange: 3, speed: 6,  defensePerTier: -3, soakPerTier: 3,  squares: "4x4" },
    colossal: { label: "Colossal", meleeRange: 6, speed: 10, defensePerTier: -5, soakPerTier: 5,  squares: "7x7" }
  });

  /** The Size everything else is measured against. */
  static DEFAULT_SIZE = "medium";

  /** No Size penalty may take an Aptitude below this. */
  static SIZE_APTITUDE_FLOOR = 2;

  /**
   * Apply a Size modifier to an Aptitude.
   *
   * A penalty stops at 2 - and that floor beats the general minimums elsewhere, being
   * the more specific rule. It can only ever reduce, though: an Aptitude already below
   * 2 is left where it is rather than being raised up to the floor.
   */
  static applySizeModifier(value, modifier) {
    if (modifier >= 0) return value + modifier;
    const floor = Math.min(value, DBUCharacterData.SIZE_APTITUDE_FLOOR);
    return Math.max(floor, value + modifier);
  }

  /**
   * Health Thresholds, in order. `above` is the fraction of Maximum Life Points you
   * must be strictly above to be at that Threshold, so each one ends where the next
   * begins.
   *
   * Healthy is not itself a Threshold: rules that count how many Thresholds you are
   * below start at Bruised, which is what `counts` marks.
   */
  static THRESHOLDS = Object.freeze({
    healthy: { label: "Healthy", above: 0.5, counts: false },
    bruised: { label: "Bruised", above: 0.25, counts: true },
    injured: { label: "Injured", above: 0.1, counts: true },
    critical: { label: "Critical", above: -Infinity, counts: true }
  });

  /**
   * The Health Threshold a character sits at, from their Life Points. A Minion's (Minion Rules): "Minions only possess the
   * Healthy and Injured Health Thresholds" - Healthy down to the Injured line, Injured below it.
   */
  static thresholdKey(value, max, minion = false) {
    const ratio = max ? (value / max) : 0;
    if (minion) return (ratio > DBUCharacterData.THRESHOLDS.bruised.above) ? "healthy" : "injured";
    return Object.keys(DBUCharacterData.THRESHOLDS)
      .find(key => ratio > DBUCharacterData.THRESHOLDS[key].above);
  }

  /**
   * How much of that Damage is past what would leave them 1 Life Point below the lowest Health Threshold it would take them through - 0 where it
   * takes them through none, or no deeper than that.
   */
  static overDeepestThreshold(value, damage, max, minion = false) {
    const T = DBUCharacterData.THRESHOLDS, after = value - damage;
    const lines = (minion ? [T.bruised.above] : [T.healthy.above, T.bruised.above, T.injured.above]).map(share => Math.floor(max * share));
    const crossed = lines.filter(line => (value > line) && (after <= line));
    return crossed.length ? Math.max(0, (Math.min(...crossed) - 1) - after) : 0;
  }

  /**
   * The Life Points at which the next Health Threshold down begins, from where these Life Points are - a Minion's only one the Injured -, or
   * null at the last: at it or under it they are in that one, over it they are not.
   */
  static nextThresholdLine(value, max, minion = false) {
    const key = DBUCharacterData.thresholdKey(value, max, minion);
    const share = minion ? ((key === "healthy") ? DBUCharacterData.THRESHOLDS.bruised.above : -Infinity) : DBUCharacterData.THRESHOLDS[key]?.above;
    return (Number(max) > 0) && Number.isFinite(share) ? Math.floor(max * share) : null;
  }

  /** Thresholds deeper than the given one, whose recorded checks no longer apply. */
  static thresholdsAbove(key) {
    const keys = Object.keys(DBUCharacterData.THRESHOLDS);
    return keys
      .filter((candidate, index) => (index > keys.indexOf(key)) && DBUCharacterData.THRESHOLDS[candidate].counts);
  }

  /** A Steadfast Check is a bare d10 against this - no Extra Dice, no crits, no botches. */
  static STEADFAST_DIE = "1d10";
  static STEADFAST_TARGET = 6;
  /** The die a Steadfast Check rolls, without its size, so a bonus can be added to it. */
  static STEADFAST_DICE = 1;
  static STEADFAST_FACES = 10;

  /** A Healing Surge restores this many d10 per Tier of Power. */
  static HEALING_SURGE_DICE_PER_TIER = 2;

  /** A Ki Surge restores this fraction of the Ki and Capacity maximums. */
  static KI_SURGE_FRACTION = 4;

  /** Ki Multiplier: Maximum Ki doubled, Max Capacity increased by half. */
  static KI_MULTIPLIER_KI = 2;
  static KI_MULTIPLIER_CAPACITY = 1.5;

  /** Actions a character has each Combat Round before any effect alters them. */
  static BASE_STANDARD_ACTIONS = 3;
  static BASE_COUNTER_ACTIONS = 1;
  /** Follower (Minion Rules): a Minion's Actions at the start of the Combat Round. */
  static MINION_STANDARD_ACTIONS = 2;
  /** "You cannot gain more than 6 Counter Actions in a single Combat Round." */
  static MAX_COUNTER_ACTIONS = 6;

  /** What is left of a Capacity that is ignored - an Elite or Villain Adversary's: more than anything costs. */
  static NO_CAPACITY_LIMIT = 999999;

  /** Breakthrough: the current Tier of Power may exceed the Base Tier by at most this. */
  static BREAKTHROUGH_LIMIT = 2;

  /** TP granted by a Skill Improvement: 25 for the Level 1 slot, 15 everywhere else. */
  static SKILL_IMPROVEMENT_TP = 15;
  static SKILL_IMPROVEMENT_TP_LEVEL_1 = 25;

  /**
   * Power Levels 5 through 29 repeat a fixed five-level cycle, keyed by level % 5.
   * Levels 1-4 and 30 break the pattern and are listed explicitly below.
   */
  static POWER_LEVEL_CYCLE = Object.freeze({
    0: ["Talent Addition", "Attribute Addition", "Skill Improvement"],
    1: ["Character Perk"],
    2: ["Attribute Addition"],
    3: ["Character Perk"],
    4: ["Talent Addition"]
  });

  /**
   * Levels that do not follow POWER_LEVEL_CYCLE. Note that Level 4 grants no Talent
   * Addition even though the cycle would place one there - that is the published
   * table, not an oversight.
   */
  static POWER_LEVEL_EXCEPTIONS = Object.freeze({
    1: [
      "Character Perk",
      ...Array(4).fill("Talent Addition"),
      ...Array(5).fill("Attribute Addition"),
      "Skill Improvement"
    ],
    2: ["Character Perk"],
    3: ["Attribute Addition"],
    4: ["Character Perk"],
    30: Array(5).fill("Character Perk")
  });

  /**
   * Minion PL (Minion Creation): "At Power Level 1, Minions gain 1 Character Perk, 2 Attribute Additions, 2 Talent Additions and a
   * Skill Improvement. Each Power Level after the first, a Minion gains a Character Perk. If that Power Level would increase their
   * Base Tier of Power (5, 10, 15, etc), they gain a Character Perk and an Attribute Addition."
   */
  static minionGrantsForLevel(level) {
    if (level === 1) return ["Character Perk", "Talent Addition", "Talent Addition", "Attribute Addition", "Attribute Addition", "Skill Improvement"];
    return (DBUCharacterData.tierOfPowerFor(level) > DBUCharacterData.tierOfPowerFor(level - 1))
      ? ["Character Perk", "Attribute Addition"] : ["Character Perk"];
  }

  /** The slots granted when a character reaches the given Power Level. */
  static grantsForLevel(level) {
    return DBUCharacterData.POWER_LEVEL_EXCEPTIONS[level]
      ?? DBUCharacterData.POWER_LEVEL_CYCLE[level % 5];
  }

  /**
   * The single fixed Skill Improvement awarded at Level 1, which is worth more than
   * every other one. A Skill Improvement picked in a Character Perk slot is never
   * this row, even at Level 1, because Character Perk rows are not locked.
   */
  static isLevel1SkillImprovement(entry, minion = false) {
    // A Minion made through Minion Creation (`minion`) has none: "a Skill Improvement" at Power Level 1 is like any other (the
    // user's). A Duplicate's, its Master's copied, is its Master's.
    if (minion) return false;
    return (entry.choice === "Skill Improvement") && entry.locked && (entry.lvl === 1);
  }

  /**
   * The Score at which an Attribute's own rule turns on, and the Score at which it
   * doubles.
   *
   * Two Attributes carry one, and both are written to the same pattern: "If your X Score
   * is 4+, <bonus>. Double this bonus if your X Score is 8+." Named here so the two read
   * as the one rule they are, rather than as two coincidences.
   */
  static ATTRIBUTE_RULE_SCORE = 4;
  static ATTRIBUTE_RULE_DOUBLED_SCORE = 8;

  /** Gifted Student: "+1 the Dice Score of your Skill Checks", at Scholarship 4+. */
  static GIFTED_STUDENT_SKILL_CHECK = 1;

  /**
   * Gifted Student: "+3 the amount of Technique Points you gain from Skill
   * Improvements", at Scholarship 4+.
   */
  static GIFTED_STUDENT_TECHNIQUE_POINTS = 3;

  /** Determination: "increase your Stress Bonus by 1", at Personality 4+. */
  static DETERMINATION_STRESS_BONUS = 1;

  /**
   * What an Attribute's own rule is worth at a given Score: nothing below 4, the whole
   * of it from 4, and twice that from 8.
   */
  static attributeRule(score, amount) {
    if (score >= DBUCharacterData.ATTRIBUTE_RULE_DOUBLED_SCORE) return amount * 2;
    if (score >= DBUCharacterData.ATTRIBUTE_RULE_SCORE) return amount;
    return 0;
  }

  /**
   * TP granted by a progression row. Only a Skill Improvement grants any, and the
   * fixed Level 1 slot is worth 25 rather than the usual 15.
   */
  static techniquePointsFor(entry, minion = false) {
    if (entry.choice !== "Skill Improvement") return 0;
    return DBUCharacterData.isLevel1SkillImprovement(entry, minion)
      ? DBUCharacterData.SKILL_IMPROVEMENT_TP_LEVEL_1
      : DBUCharacterData.SKILL_IMPROVEMENT_TP;
  }

  /**
   * The Specialties held of a Skill that lists them, off its stored field: keys, comma-separated. A
   * name written before the list existed ("Apparel") is read as the one it names.
   */
  static specialtiesHeld(skill, stored) {
    const known = Object.entries(skill?.specialties ?? {});
    const wanted = new Set(String(stored ?? "").split(",").map(each => each.trim().toLowerCase()).filter(Boolean)
      .map(each => known.find(([key, label]) => (key === each) || (label.toLowerCase() === each))?.[0])
      .filter(Boolean));
    // In the entry's own order, however they were stored.
    return known.map(([key]) => key).filter(key => wanted.has(key));
  }

  /** Those Specialties by name, for the Skill's roll: "Apparel, Weapons". */
  static specialtyLabels(skill, stored) {
    return DBUCharacterData.specialtiesHeld(skill, stored).map(key => skill.specialties[key]).join(", ");
  }

  /** Skill rank slots a progression row offers: 6 for the Level 1 slot, 4 otherwise. */
  static skillRankSlotsFor(entry, minion = false) {
    return DBUCharacterData.isLevel1SkillImprovement(entry, minion)
      ? DBUCharacterData.SKILL_RANK_SLOTS_LEVEL_1
      : DBUCharacterData.SKILL_RANK_SLOTS;
  }

  static defineSchema() {
    const schema = {};

    // --- Core Attributes ---
    // Each of the 7 Attributes has a Score (capped by Tier of Power)
    // and a Modifier (usually equal to Score, but independently alterable).
    schema.attributes = new fields.SchemaField(
      Object.fromEntries(
        ["agility", "force", "tenacity", "scholarship", "insight", "magic", "personality"].map(key => [
          key,
          new fields.SchemaField({
            // Score is not stored: it is 1 plus every Attribute Addition granted up to
            // the character's Power Level (see prepareDerivedData).
            // Bonus represents adjustments from Transformations/effects on top of the Score.
            bonus: new fields.NumberField({ required: true, integer: true, initial: 0 })
          })
        ])
      )
    );

    // Tier of Power is not stored: it follows directly from Power Level
    // (see prepareDerivedData).

    // --- Life and Ki Points ---
    // Only the current value is stored; both maximums are derived from Power Level
    // (see prepareDerivedData).
    // No floor here on purpose. Life Points are the stated exception to the rule that
    // nothing goes below zero - the Undying State lets Damage take them negative - and a
    // floor in the schema would make that impossible rather than merely unusual.
    // prepareDerivedData puts the floor back for everyone who is not Undying.
    schema.life = new fields.SchemaField({
      value: new fields.NumberField({ required: true, integer: true, initial: 60 })
    });

    schema.ki = new fields.SchemaField({
      value: new fields.NumberField({ required: true, integer: true, initial: 50, min: 0 })
    });

    // God Ki's Divine Ki Points: their own pool, what is left of it, whether the player is spending it in place of Ki,
    // and which Combat Encounter it was last spent or filled in ("outside" of one) - "" while untouched: full, whatever is kept (the owner's, 2026-12-22).
    schema.divineKi = new fields.SchemaField({
      value: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      use: new fields.BooleanField({ required: true, initial: false }),
      filled: new fields.StringField({ required: true, blank: true, initial: "" })
    });

    // The Racial Life Modifier is not stored: it comes from the chosen race
    // (see prepareDerivedData and races.mjs).

    // --- Permanent per-Power-Level bonuses from Transformations ---
    // Some Transformations permanently change how much Life or Ki each Power Level
    // grants. Declared here so Transformations have somewhere to write once they exist;
    // both stay at 0 until then.
    schema.transformationBonuses = new fields.SchemaField({
      lifePerLevel: new fields.NumberField({ required: true, integer: true, initial: 0 }),
      kiPerLevel: new fields.NumberField({ required: true, integer: true, initial: 0 })
    });

    // --- Racial Skill Ranks ---
    // One entry per Rank the race grants, each naming a Skill. Picked in the
    // Progression tab; how many slots exist depends on the chosen race.
    schema.racialSkillRanks = new fields.ArrayField(
      new fields.StringField({ required: true, blank: true, initial: "" }),
      { required: true, initial: () => [] }
    );

    // --- Racial Attribute choices ---
    // Some races leave part of their Attribute increase up to the player ("either
    // Force or Magic"). One entry per choice the race offers, naming the Attribute
    // picked for it.
    schema.racialAttributeChoices = new fields.ArrayField(
      new fields.StringField({ required: true, blank: true, initial: "" }),
      { required: true, initial: () => [] }
    );
    // And the focused Saving Throw a race leaves up to them - the Aliens' "Any (select one)".
    schema.racialSavingThrow = new fields.StringField({ required: true, blank: true, initial: "" });
    // The Secondary Racial Traits picked on the Progression tab, by id: a race that says how many (the Majins' 4), or a Minion's two
    // (race-traits.mjs raceTraitPlan).
    schema.racialPicks = new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: () => [] });

    // --- Capacity ---
    // The most Ki a character may spend in a single Combat Round. Only what has been
    // spent is stored; the ceiling itself is derived from Power Level.
    schema.capacity = new fields.SchemaField({
      // No floor: Majin Malice's "This can allow your Capacity to exceed your Max Capacity" - spent below nothing.
      spent: new fields.NumberField({ required: true, integer: true, initial: 0 })
    });

    // --- Instant Maneuver tracking ---
    // An Instant Maneuver cannot follow another Instant within the same turn, so what
    // matters is only whether the last Maneuver was one. Kept editable: turns are not
    // tracked, so the table needs to be able to correct it.
    // An Instant Maneuver cannot follow another Instant: once you have played one, you
    // may not reach for a second until *you* have used a Maneuver of some other kind.
    // Somebody else acting does not free you, which is what this used to be read as.
    //
    // The message it was played on travels with it, for the one exception: an
    // Out-of-Sequence Maneuver counts as that other Maneuver, unless it was triggered
    // by the very Instant that is holding you - which would be laundering an Instant
    // into permission for another.
    schema.instantPlayed = new fields.SchemaField({
      held: new fields.BooleanField({ required: true, initial: false }),
      messageId: new fields.StringField({ required: true, blank: true, initial: "" }),
      // "Cannot be used if your last Maneuver during this Turn was an Instant Maneuver": the Turn it was played in - another Turn,
      // and it holds nothing (maneuvers.mjs instantTurnKey). Blank outside a Combat, where it holds till another kind is used.
      turn: new fields.StringField({ required: true, blank: true, initial: "" })
    });

    // --- Diminishing Offense and Defense ---
    // Both are per-Combat-Round wear: attacking repeatedly blunts your Strike, and
    // being attacked repeatedly blunts your Dodge. Only the counts are stored; what
    // they cost is derived.
    schema.attacksThisRound = new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 });

    // Absolute Attacks made this Combat Round: "you can't do more than 2 during a single
    // Combat Round". Counted apart from attacksThisRound, which every attack raises -
    // this one counts only the Absolute ones, and the limit is a hard two rather than a
    // point at which something starts costing more.
    schema.absoluteAttacksThisRound = new fields.NumberField({
      required: true, integer: true, initial: 0, min: 0
    });

    // --- Entering the Encounter ---
    // Whether this character has taken the start of the Combat Encounter yet.
    //
    // "Fires when you enter the Encounter, so joining late still earns it" - and joining
    // late is the case nothing covered. The Encounter begins for everyone standing in it
    // when it begins, and it begins for anybody else the moment they walk in, which is
    // not a moment Foundry has a hook for. So the character says when, once, and this is
    // what stops them saying it twice.
    schema.enteredEncounter = new fields.BooleanField({ required: true, initial: false });

    // --- Hidden (module/hidden.mjs) ---
    // Whom this character is Hidden from - each of them Oblivious of them - and the attacks aimed at them since: the
    // second ends it (the user's rulings).
    schema.hiddenFrom = new fields.ArrayField(new fields.SchemaField({
      uuid: new fields.StringField({ required: true, blank: true, initial: "" }),
      name: new fields.StringField({ required: true, blank: true, initial: "" }),
      attacks: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      // "until the end of their next turn" - Down Burst's: "turn", or blank for as long as the rules let it last.
      until: new fields.StringField({ required: true, blank: true, initial: "" }),
      // What made you Hidden, where that matters to what ends it - "fake-death": the Movement Maneuver ends it.
      via: new fields.StringField({ required: true, blank: true, initial: "" })
    }));
    schema.diminishingDefense = new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 });

    // --- Custom Buffs (module/custom-buffs.mjs) ---
    // What the player writes in by hand to change a value (the user's, after the spreadsheet's "Custom Buffs and Debuffs"): a
    // name, the option it changes, and Flat + (bT) + (T). An Active row is gathered as one more source of effects. `group`: the
    // rows sharing a letter are switched together. A list of rows, in the order they were added.
    schema.customBuffs = new fields.ArrayField(new fields.SchemaField({
      id: new fields.StringField({ required: true, blank: false }),
      name: new fields.StringField({ required: true, blank: true, initial: "" }),
      group: new fields.StringField({ required: true, blank: true, initial: "" }),
      active: new fields.BooleanField({ required: true, initial: false }),
      effect: new fields.StringField({ required: true, blank: true, initial: "" }),
      flat: new fields.NumberField({ required: true, integer: true, initial: 0 }),
      perBase: new fields.NumberField({ required: true, integer: true, initial: 0 }),
      perTier: new fields.NumberField({ required: true, integer: true, initial: 0 })
    }));

    // --- An Adversary's own (module/adversary.mjs) ---
    // Read only on an Actor of the Adversary type (the user's). Its Category and PCC - what the Adversary Table's benefits are
    // counted from; the Attribute Points written over its Progression's, an Attribute; and its Skill Ranks, a Skill, as many as
    // the ARC deems fit. Each a field of its own: a SchemaField keeps what it declares, and nothing else.
    schema.adversary = new fields.SchemaField({
      category: new fields.StringField({ required: true, blank: false, initial: "standard", choices: Object.keys(ADVERSARY_CATEGORIES) }),
      pcc: new fields.NumberField({ required: true, integer: true, initial: 1, min: 1 }),
      // A 1-on-1 Duel under way (the Villainous Maneuver's; the user's: a toggle): "you ignore the rules of Narrative
      // Stamina and One-Man Army" - none of the one, a Counter Action as anyone's in place of the other.
      duel: new fields.BooleanField({ required: true, initial: false }),
      // Narrative Stamina in place of Ki Points (the user's): "auto" pays with it without asking; "ask" asks in the window an
      // attack is declared in, as Divine Ki is asked - and pays as "auto" where no window asks.
      staminaMode: new fields.StringField({ required: true, blank: false, initial: "auto", choices: ["auto", "ask"] }),
      // Its Weakpoints (the user's): what each is and what hitting it does, as the ARC writes them - a list, in the order added.
      weakpoints: new fields.ArrayField(new fields.SchemaField({
        id: new fields.StringField({ required: true, blank: false }),
        what: new fields.StringField({ required: true, blank: true, initial: "" }),
        does: new fields.StringField({ required: true, blank: true, initial: "" })
      })),
      // Quickplay (the user's: switched on on its Progression tab, in place of the table of Power Levels): which Attribute is at
      // the Score Limit, which two at 3/4 of it and which at 1/2; and its 3(bT) Talents, by their file ids, in order.
      quickplay: new fields.SchemaField({
        on: new fields.BooleanField({ required: true, initial: false }),
        limit: new fields.StringField({ required: true, blank: true, initial: "force" }),
        threeA: new fields.StringField({ required: true, blank: true, initial: "agility" }),
        threeB: new fields.StringField({ required: true, blank: true, initial: "tenacity" }),
        half: new fields.StringField({ required: true, blank: true, initial: "insight" }),
        talents: new fields.ArrayField(new fields.StringField({ required: true, blank: true, initial: "" }))
      }),
      // Out of Karma, and the Life and Ki it regains for that taken (its button, the user's) - once, till it has Karma again.
      karmaRegained: new fields.BooleanField({ required: true, initial: false }),
      extra: new fields.SchemaField(Object.fromEntries(Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS)
        .map(key => [key, new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })]))),
      ranks: new fields.SchemaField(Object.fromEntries(Object.keys(DBUCharacterData.SKILLS)
        .map(key => [key, new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })])))
    });
    // --- A Fusion's own (module/fusion.mjs) ---
    // Read only on an Actor of the Fusion type (the user's): who it is made of, by what Method, with which Fusion Modifiers, and what
    // was taken from them as it was fused - the highest Scores and Skill Ranks, all their Races, its Power Level - so that it stays
    // as it was made till it is fused again (Repeating Fusions). Each a field of its own: a SchemaField keeps what it declares.
    schema.fusion = new fields.SchemaField({
      fused: new fields.ArrayField(new fields.SchemaField({
        uuid: new fields.StringField({ required: true, blank: false }),
        name: new fields.StringField({ required: true, blank: true, initial: "" }),
        img: new fields.StringField({ required: true, blank: true, initial: "" }),
        powerLevel: new fields.NumberField({ required: true, integer: true, initial: 1, min: 1 }),
        race: new fields.StringField({ required: true, blank: true, initial: "" }),
        subrace: new fields.StringField({ required: true, blank: true, initial: "" }),
        size: new fields.StringField({ required: true, blank: true, initial: "" }),
        alignment: new fields.NumberField({ required: true, integer: true, initial: 0 }),
        minion: new fields.BooleanField({ required: true, initial: false })
      })),
      method: new fields.StringField({ required: true, blank: true, initial: "" }),
      modifiers: new fields.ArrayField(new fields.StringField({ required: true, blank: false })),
      // Balanced Fusion's 'Balanced Attributes'.
      balanced: new fields.ArrayField(new fields.StringField({ required: true, blank: false })),
      scores: new fields.SchemaField(Object.fromEntries(Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS)
        .map(key => [key, new fields.NumberField({ required: true, integer: true, initial: 1, min: 0 })]))),
      // Its Skill Ranks, one entry a Rank, as a Skill Improvement's slots are.
      ranks: new fields.ArrayField(new fields.StringField({ required: true, blank: false })),
      races: new fields.ArrayField(new fields.SchemaField({
        race: new fields.StringField({ required: true, blank: true, initial: "" }),
        subrace: new fields.StringField({ required: true, blank: true, initial: "" }),
        save: new fields.StringField({ required: true, blank: true, initial: "" })
      })),
      // "This Power Level can exceed 30" - only for base Tier of Power, Life, Ki, Capacity and Legend Realized.
      powerLevel: new fields.NumberField({ required: true, integer: true, initial: 1, min: 1 }),
      // What Character Combination gave it in Technique Points, and its Fused Technique (an Item's id) - or none, for 5(bT) more.
      tpGained: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      fusedTechnique: new fields.StringField({ required: true, blank: true, initial: "" }),
      noFusedTechnique: new fields.BooleanField({ required: true, initial: false }),
      // Minion Fusion: "If a Minion fuses with another Minion, the resultant Fusion is also a Minion" - both Masters its.
      minion: new fields.BooleanField({ required: true, initial: false }),
      masters: new fields.ArrayField(new fields.StringField({ required: true, blank: false })),
      // The Metamoran Fusion Dance with one Check failed: "plump" or "frail" (fusion-dance.mjs) - "" fused any other way.
      dance: new fields.StringField({ required: true, blank: true, initial: "", choices: ["", "plump", "frail"] })
    });
    // Narrative Stamina (Adversaries in Combat): "At the start of each Combat Round, gain Narrative Stamina equal to the amount
    // listed on the Adversary Category Table above. You lose all Narrative Stamina at the end of each Combat Round." What is
    // left of this Round's; its most is worked out (`narrativeStamina.max`). Not a Resource: those are emptied as an Encounter
    // begins, and this is given as its first Round does.
    schema.narrativeStamina = new fields.SchemaField({
      value: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // --- Super Stacks ---
    // How many the character holds. Nothing grants them yet; what holding them is worth
    // is derived, and lives on `superStack` - singular, since it answers "what do your
    // Super Stacks do" rather than "how many are there".
    //
    // No ceiling here on purpose. The rule's "up to 3" is applied once, where the stacks
    // are read, so that a source handing out a fourth is visible rather than silently
    // swallowed on the way in - a field clamping below its own rule is how Mega Flare
    // lost three of its Energy Charges.
    schema.superStacks = new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 });

    // --- Damage Over Time ---
    // Stacks of DOT held. Not a Combat Condition - it is not one of the named ones and
    // nothing about it is a Condition - but it stacks the same way and is counted the
    // same way, so it is a count on the character like the Diminishing ones.
    //
    // Nothing here says how long a stack lasts: "over a period of time decided by the
    // effect", so the effect that applied it is what takes it away.
    schema.dotStacks = new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 });

    // Actions spent on Attacking Maneuvers since this was last read, which is the end
    // of the character's own turn. Compelled is what asks: "if you do not spend at
    // least 2 Actions (1 if you are a Minion) making Attacking Maneuvers during each of
    // your turns". Counted in Actions and not in Maneuvers, because that is what the
    // rule measures - one attack costing 2 Actions satisfies it on its own.
    //
    // Kept apart from attacksThisRound, which counts Maneuvers, resets on the round
    // rather than the turn, and exists for Diminishing Offense. Two questions that
    // happen to be about attacking are not one number.
    schema.attackActionsThisTurn = new fields.NumberField({
      required: true, integer: true, initial: 0, min: 0
    });

    // --- Steadfast Checks ---
    // One result per Threshold that can be failed: "" until checked, then "pass" or
    // "fail". Kept per Threshold rather than as a count, because recovering above one
    // clears its result and dropping back down calls for a fresh check.
    schema.thresholdChecks = new fields.SchemaField(
      Object.fromEntries(
        Object.entries(DBUCharacterData.THRESHOLDS)
          .filter(([, threshold]) => threshold.counts)
          .map(([key]) => [key, new fields.StringField({ required: true, blank: true, initial: "" })])
      )
    );

    // --- Triggered talent effects ---
    // `armedTalents` holds the ones set to fire on the next roll. Arming is a step of
    // its own because the client that rolls is not always the one that owns the
    // character - a defender resolves the attacker's Strike, and cannot be asked in
    // the middle of it whether the attacker wants to spend something.
    schema.armedTalents = new fields.ArrayField(
      new fields.StringField({ required: true, blank: false }),
      { required: true, initial: () => [] }
    );

    // One entry per use, so an effect allowed several times can be counted.
    schema.talentUses = new fields.SchemaField({
      round: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { initial: () => [] }),
      encounter: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { initial: () => [] })
    });

    // --- Willing failure ---
    // Not something a character sits armed with: it is chosen in the window that opens
    // for a roll and spent by that roll. It is stored only because the roll is often
    // made by a different client than the one that declared it, so the choice has to
    // travel on the Actor to get there.
    schema.willingFailure = new fields.BooleanField({ required: true, initial: false });

    // --- Action economy ---
    // Actions spent this Combat Round, by kind. Refilled when the round turns over.
    // Bonus and Reduced Momentum: a Standard Action more this Combat Round, one fewer this Combat Round, and one fewer owed
    // to the start of the next - "you gain 1 less Standard Action at the start of the next Combat Round".
    schema.momentum = new fields.SchemaField({
      bonus: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      reduced: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      pending: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    schema.actionsSpent = new fields.SchemaField({
      standard: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      counter: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      // "You can convert a Standard Action you possess into a Counter Action at any point during a Combat Round" - how
      // many this Round: each a Standard Action spent above and a Counter Action more in the pool (combat.mjs).
      converted: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      // Counter Actions made Actions this Round - Celestial Potential's "convert up to 2 of your Counter Actions into
      // Actions": that many more Standard, that many fewer Counter.
      fromCounter: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      // Actions an effect gave this Round past those it began with (moments-runtime.mjs actionsLeftChanges).
      gained: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // --- Combat Conditions ---
    // A Condition is not an Item and not owned: you have it or you do not. Stored as a
    // count so the four that stack need nothing of their own - one is simply 1.
    // Creating and destroying documents as Prone comes and goes would be far heavier.
    //
    // The initial value is a *function*, and that is not a style choice. Foundry hands
    // out a non-function `initial` by reference (DataField#getInitialValue), so a plain
    // `initial: {}` gives every character in the world the same object - and ObjectField
    // commits an update by mutating it in place (ObjectField#_updateCommit). One
    // character gaining Prone would give it to everyone who had never been written to.
    schema.conditions = new fields.ObjectField({ required: true, initial: () => ({}) });

    // --- States ---
    // The same shape, holding the level rather than a count: Raging at 2 is 2.
    schema.states = new fields.ObjectField({ required: true, initial: () => ({}) });

    // --- Resources ---
    // Stackable bonuses a Trait grants by name. Lost at the end of a Combat Encounter.
    schema.resources = new fields.ObjectField({ required: true, initial: () => ({}) });

    // --- Things on a clock ---
    // What is on this character until some moment takes it off. A list rather than an
    // object keyed by what it holds, because two effects can put the same State on you
    // with different clocks and the shorter one must not take the longer one away.
    //
    // `edges` is how many of that turn edge still have to pass, and it is worked out
    // when the clock is set rather than read from the wording later: "your turn" and
    // "your next turn" both mean the next turn of yours that still has that edge ahead
    // of it, and whether one does depends on whether you were standing in your own turn
    // at the time. Written down as a count, the question is asked once.
    schema.timed = new fields.ArrayField(
      new fields.SchemaField({
        /** What kind of thing is on the clock: a State, a Condition, or a Resource. */
        kind: new fields.StringField({ required: true, blank: false, initial: "state" }),
        /** Which one. */
        key: new fields.StringField({ required: true, blank: false, initial: "" }),
        /** Which edge takes it off: "start", "end", or "encounter". */
        edge: new fields.StringField({ required: true, blank: false, initial: "end" }),
        /** How many of that edge still have to pass. Ignored by "encounter". */
        edges: new fields.NumberField({ required: true, integer: true, initial: 1, min: 0 }),
        /** What put it there, so the card can say what ran out. */
        source: new fields.StringField({ required: true, blank: true, initial: "" }),
        /**
         * Whose thing this is, where that is not the character keeping the clock.
         *
         * "They become Analyzed until the end of YOUR next turn" is one rule split across
         * two characters: the edges counted are yours and the Condition is theirs. Blank
         * on every clock somebody keeps over themselves, which is nearly all of them.
         *
         * Declared late, and written from the day `lasting` learned the word. A
         * SchemaField deletes what it does not know, so every entry came back without it
         * and the Condition was taken off whoever was counting instead of whoever had it -
         * which left the target marked for the rest of the Encounter and briefly cleared a
         * Condition from somebody who never had one.
         */
        on: new fields.StringField({ required: true, blank: true, initial: "" }),
        /**
         * A second way for this clock to run out, named as a Moment.
         *
         * "Until the end of your turn or until they are hit by an Attacking Maneuver
         * (whichever comes first)." The edge above goes on counting; this ends it early if
         * that happens first. Blank on a clock with only one way to end, which is most.
         */
        until: new fields.StringField({ required: true, blank: true, initial: "" }),
        /**
         * A State's: the levels the effect that entered it added, taken back as this runs out (conditions.mjs raiseState). 0 on
         * anything else. Written since levels stack and declared late: dropped, a State entered at its third level came down one.
         */
        levels: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        /** A State's, had "until you leave this Transformation": the Transformation Item it lasts with (transformations.mjs releaseStates). */
        transformation: new fields.StringField({ required: true, blank: true, initial: "" }),
        /** A stack of Power kept already, by Initial Power (4) or by Withdrawn Aura (5): not asked for it again (durations.mjs). */
        delayed: new fields.BooleanField({ required: true, initial: false }),
        lifeKept: new fields.BooleanField({ required: true, initial: false })
      }),
      { required: true, initial: () => [] }
    );

    // --- Karma Points ---
    // Not a Resource, despite looking like one: Resources are lost when an Encounter
    // ends, and Karma is carried through a campaign. Moved by hand, since it is earned
    // by roleplay - which is not something the system can judge.
    // No ceiling written here: an Adversary's has none ("they have no limit on Karma Points"). A Character's is held to
    // KARMA_MAX where it is given (the sheet's stepper).
    schema.karma = new fields.NumberField({
      required: true, integer: true, initial: 2, min: 0
    });

    // --- Energy Charges ---
    // Charges live on the declared Attacking Maneuver, not on the character - they are
    // spent with it. But the declaration itself has to outlive the Maneuver that made
    // it, because the Energy Charge Maneuver is used, ends, and is used again before
    // the attack it is feeding is ever thrown. So the declaration is kept here and the
    // charges ride along with it until the attack collects them.
    /**
     * A Maneuver held back by the Triggered Maneuver: paid for, not used, and waiting on
     * a trigger somebody at the table will call.
     *
     * Kept on the character rather than on the card because it is the character who is
     * holding it - it has to lapse at the start of their next turn whatever became of the
     * card, and the sheet has to be able to say they are holding something.
     */
    /**
     * Whose body this character is currently inside, and where they left off.
     *
     * The Internal Attack Maneuver: "remove yourself from the Combat Encounter (record
     * your Initiative)". The Initiative Order is the ARC's to change, so what is kept here
     * is the record - who it was, what the Order said, and the card it happened on - and
     * the table takes them out of the tracker and puts them back.
     *
     * The pair of it is the Internalized mark on the target, which is what carries the
     * penalty. This half is what says the Instant that ends it is still available.
     */
    schema.inside = new fields.SchemaField({
      targetUuid: new fields.StringField({ required: true, blank: true, initial: "" }),
      targetName: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** What the Order said when they left it. Blank when there was no Order to record. */
      initiative: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** The card that put them in there, which is where the way out is offered. */
      messageId: new fields.StringField({ required: true, blank: true, initial: "" })
    }, { required: true });

    // --- Turned into an Item ---
    // Which Item a Transfigured Character was turned into, and by whom. The Transfigured
    // Combat Condition says that they were; this says what they are, which the rule needs
    // for the rest of the Encounter - "for all intents and purposes, becomes that Item".
    //
    // On the character rather than only on the Clash card that named it: the card scrolls
    // away inside a round and this lasts the fight. Text, because there are no objects in
    // this system to point at - what the player chose is a name.
    // --- Battlefield ---
    // What the ground this character is standing on is doing to them. Set by the player,
    // or by whatever else the table decides - "the effects of the Battlefield are set by
    // the player themselves or by other effects".
    //
    // On the character rather than on a Scene or a Square. Every Battlefield rule in this
    // system is about one character: what the rest of the map is like is the table's, and
    // nothing here has Squares to ask.
    // Gravity Acclimatization, 0 to 6, the ARC's to say (gravity.mjs): "" - nobody has - is 0, and an Adversary unaffected.
    schema.gravityAcclimatization = new fields.StringField({ required: true, blank: true, initial: "" });
    schema.battlefield = new fields.SchemaField({
      /**
       * The Light Level, -2 to 2, as the table numbers them. Zero is Normal and does
       * nothing, which is why it is the initial value: a character nobody has said
       * anything about is standing in ordinary light.
       */
      lightLevel: new fields.NumberField({
        required: true, integer: true, initial: 0,
        min: DBUCharacterData.LIGHT_LEVEL_MIN, max: DBUCharacterData.LIGHT_LEVEL_MAX
      }),

      /**
       * A Feature between this character and whoever is shooting at them.
       *
       * Both halves are said by the player. There are no Squares here, no Features and no
       * notion of what is between two people, so nothing can work out whether somebody is
       * behind a rock or which rock it is.
       *
       * `active` is what gathers the Cover Trait at all - it is not read inside the script,
       * the way a Combat Condition is not read inside its own.
       *
       * What is stored is the Hardness Rank, and the Value is worked out from it. The
       * Value is not a property of the Feature - it scales with the base Tier of Power of
       * whoever it is protecting - so storing the Value would mean a number that quietly
       * stopped matching the wall the moment the character's base Tier changed.
       */
      /**
       * The Battle Environment this character is standing in.
       *
       * "The very land you stand on." There is no "none" for it the way there is for a
       * Weather - a character is always standing on something - so this defaults to the
       * Standard Environment rather than to an empty string, and that is a file like any
       * other whose whole rule is that it does nothing.
       *
       * One Environment, and no Tier. A Weather comes in three strengths; an Environment
       * does not - you are underwater or you are not.
       */
      environment: new fields.StringField({
        required: true, blank: false, initial: STANDARD_ENVIRONMENT
      }),
      /** The Gravity Intensity where they are, 0 to 6, set by hand (a gravity chamber's) - "" the planet's (gravity.mjs). */
      gravity: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** On an Inhospitable planet, somewhere there is air: a dome, a base (planets.mjs airless). */
      breathable: new fields.BooleanField({ required: true, initial: false }),

      /**
       * Which High Environment they are in, or 0 for the ground.
       *
       * "Layered above the usual Battle Environments", so this sits beside the Battle
       * Environment rather than replacing the field: what is below a character in the Low
       * Sky is still a Lava Environment, and it is what they land in.
       *
       * What it does change is whether that Environment reaches them. It does not while
       * they are above it - which is what the Soar Maneuver says from the other side, by
       * calling coming down "entering the Battle Environment of the Square they would be
       * occupying".
       */
      highEnvironment: new fields.NumberField({
        required: true, integer: true, initial: 0,
        min: 0, max: MAX_HIGH_ENVIRONMENT
      }),

      /**
       * The Environmental Qualities the player has ticked for this Square.
       *
       * The ones the Environment's own file declares are not in here: those come with the
       * ground and go when the character leaves it, and storing them would be a second
       * copy of something the file already says.
       */
      qualities: new fields.ArrayField(
        new fields.StringField({ required: true, blank: false }),
        { required: true, initial: () => [] }),

      /**
       * The Hardness Rank of the ground they are standing on.
       *
       * An Environment has one the way a Feature does, and it is the same Hardness: what
       * the ground costs to be thrown into. Sudden Stop names the two in one breath -
       * "Feature Collision or Ground Collision respectively" - and they were the same
       * number all along.
       *
       * Each Environment carries the range its file allows and the ARC picks within it, so
       * what is stored is the pick. Clamped to the Hardness Ranks that exist rather than to
       * one Environment's range: the range belongs to the Environment and the field
       * outlives whichever one they are standing in.
       */
      groundHardness: new fields.NumberField({
        required: true, integer: true, initial: 1,
        min: 0, max: DBUCharacterData.MAX_HARDNESS_RANK
      }),

      /**
       * Held Breath, and whether the Check that hands it out has been made.
       *
       * Not a Resource: the rulebook calls exactly one thing a Resource and this is not
       * one of them. A count on the character, like the stacks of Damage Over Time.
       *
       * `breathRolled` is what makes the Check happen "upon entering" rather than
       * whenever somebody feels like another try - it is cleared on entering and on
       * leaving, and set by the roll.
       */
      heldBreath: new fields.NumberField({
        required: true, integer: true, initial: 0, min: 0
      }),
      breathRolled: new fields.BooleanField({ required: true, initial: false }),

      /**
       * Whether the Suffocating this character has is the Environment's.
       *
       * "Lose ... the Suffocating Combat Condition (if it was gained through the rules on
       * Unbreathable Environments)." The parenthesis is this: Suffocating gained some
       * other way is not the Environment's to take off, and stepping out of the water
       * would otherwise cure it.
       *
       * It is also what holds the Condition in place while it is true - "this Combat
       * Condition cannot be removed through any means except leaving".
       */
      drowning: new fields.BooleanField({ required: true, initial: false }),

      /**
       * The Battle Weather this character is standing in, and at what Tier.
       *
       * One, not several. "Battle Weather effects can be combined in any fashion" is
       * about a Battlefield, which may have rain over one half of it and fog over the
       * other - and the rule that governs a Square is the other one: "Each Square can
       * (with few exceptions) only have a single Battle Weather applied to it." This
       * tracks one character standing in one place, so it holds one.
       *
       * Empty is clear weather, and is what a character nobody has said anything about
       * is standing in.
       */
      weather: new fields.SchemaField({
        id: new fields.StringField({ required: true, blank: true, initial: "" }),
        tier: new fields.NumberField({
          required: true, integer: true, initial: 1, min: 1, max: MAX_WEATHER_TIER
        })
      }, { required: true }),

      cover: new fields.SchemaField({
        active: new fields.BooleanField({ required: true, initial: false }),
        /** The Hardness Rank of what they are behind, 0 to 5. */
        rank: new fields.NumberField({
          required: true, integer: true, initial: 0,
          min: 0, max: DBUCharacterData.MAX_HARDNESS_RANK
        }),
        /** The Feature on the map they are behind, when "Behind" one set it (feature-tokens.mjs): an AoE that catches it takes it away. */
        featureUuid: new fields.StringField({ required: true, blank: true, initial: "" })
      }, { required: true })
    }, { required: true });

    schema.transfigured = new fields.SchemaField({
      item: new fields.StringField({ required: true, blank: true, initial: "" }),
      byName: new fields.StringField({ required: true, blank: true, initial: "" })
    }, { required: true });

    schema.delayed = new fields.SchemaField({
      /** The Item held, which is what is finally used. Empty when nothing is held. */
      itemId: new fields.StringField({ required: true, blank: true, initial: "" }),
      maneuverId: new fields.StringField({ required: true, blank: true, initial: "" }),
      name: new fields.StringField({ required: true, blank: true, initial: "" }),
      /**
       * The trigger, in the player's own words. "You may speak with your ARC to make any
       * kind of trigger" - so it is text rather than one of a list, and nothing watches
       * for it: whoever is at the table says when it happened.
       */
      trigger: new fields.StringField({ required: true, blank: true, initial: "" }),
      /**
       * What was paid. Only the Actions come back, and only when an Exploit provoked by
       * the holding takes Damage off you - "you gain a number of Counter Actions equal to
       * the Action Cost spent", which says nothing about the Ki Points.
       */
      actions: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      actionKind: new fields.StringField({ required: true, blank: true, initial: "standard" }),
      /** The card that announced the holding, so an Exploit can be traced back to it. */
      messageId: new fields.StringField({ required: true, blank: true, initial: "" })
    }, { required: true });

    schema.charging = new fields.SchemaField({
      /** The Attacking Maneuver that was declared, by its id. Empty when not charging. */
      maneuverId: new fields.StringField({ required: true, blank: true, initial: "" }),
      /**
       * Genki: Ki an Ally Empowered this charge with, turned into "an additional Ki Wager that does
       * not count towards your Capacity equal to 1/2 of those Ki Points".
       */
      bonusWager: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      /**
       * The Profile it was declared with. Settled at the moment of declaring, and the
       * attack has to be made with it - that is what makes it a declaration rather than
       * a note to come back to.
       */
      profile: new fields.StringField({ required: true, blank: true, initial: "" }),
      /**
       * The Foundation it is held to, where something named one and the Profile allows more than one - Magic Blaster's
       * "must be a Magic Attack". Empty when nothing did: the Foundation is picked as it is thrown.
       */
      foundation: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** What it was charged through, by its Maneuver's file, where that marks the attack (`chargeMark:` - Concentrated Blue's). */
      mark: new fields.StringField({ required: true, blank: true, initial: "" }),
      /**
       * How many Energy Charges have been fed into it.
       *
       * No ceiling here, and that is the point: how many an Attacking Maneuver can hold
       * depends on the Profile it was declared with - seven for most, ten for Mega
       * Flare - and a field cannot know which Profile that was. It used to carry the
       * seven, so declaring a Mega Flare and charging it an eighth time spent the Action
       * and the Ki, passed the rule's own check, and was clamped straight back to seven
       * on the way into the document.
       *
       * The ceiling is enforced where the Profile is known, which is the only place it
       * can be.
       */
      charges: new fields.NumberField({
        required: true, integer: true, initial: 0, min: 0
      }),
      /**
       * How many times the Energy Charge Maneuver was used on it - what Mandatory Charge asks for, which is not how many Energy
       * Charges it holds: Magic Caster (2)'s additional one is had through a use, and is not another.
       */
      uses: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // --- Racial Traits ---
    // Items of their own (type `racial`), added by hand from the Traits tab - their own race's or any other's (the
    // user's ruling); `racialTraits` is derived from them (prepareDerivedData), the files they came from.

    // A Minion is its own Actor type now (the user's), and `minion` is derived from it (prepareDerivedData) - the Biography
    // checkbox gone. A Character's Minions, by world Actor id, and a Minion's one Master: either side is enough (allies.mjs).
    schema.minions = new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: () => [] });
    schema.master = new fields.StringField({ required: true, blank: true, initial: "" });
    // A Minion's kind (the user's, on its Settings tab): a Special Minion, and a Duplicate - "Duplicates ... are Special Minions".
    schema.specialMinion = new fields.BooleanField({ required: true, initial: false });
    schema.duplicate = new fields.BooleanField({ required: true, initial: false });
    // An Adversary Minion (the Adversaries page; the user's: a box on the Minion's Settings): "always ha[s] access to their Act
    // Phase", made "at any Power Level that seems appropriate", and - but a Duplicate - "consider[s] all non-Minion Adversaries
    // to be their Master" for any effects (allies.mjs).
    schema.adversaryMinion = new fields.BooleanField({ required: true, initial: false });
    // Whom a Duplicate is a copy of, by the world Actor's id - its Master, or another (Copy Clone's) - chosen on Settings for one made by
    // hand (the user's); its Progression tab locked while it is set, being that one's.
    schema.duplicateOf = new fields.StringField({ required: true, blank: true, initial: "" });
    // Minion Creation, Step 11: "Gain a Minion Trait or increase your Life Points by 2 for every Power Level you reach" - the second.
    schema.minionLifeStep = new fields.BooleanField({ required: true, initial: false });
    // The Settings tab's "Only Traits you may have": Add Racial Trait and Add Other Trait leave out, rather than grey, the ones that are
    // not this character's to take (the user's).
    schema.hideUnfitTraits = new fields.BooleanField({ required: true, initial: false });
    // The values in brackets after a Trait's amounts - "1(T) [3]" (racial.mjs realValues): shown unless hidden (the user's, 2026-11-27).
    schema.hideRealValues = new fields.BooleanField({ required: true, initial: false });

    // Whether this character is Adventuring - what a Buddy's Adventure Effect waits on. A switch
    // on the Biography tab, by the table's ruling: off when a Combat Encounter starts, on again
    // when it ends.
    schema.adventuring = new fields.BooleanField({ required: true, initial: true });

    // How many times this character has been brought back from Defeat this Encounter.
    // The rules allow one; kept here because it is a limit of the rule rather than of
    // any one effect.
    schema.defeatsEscaped = new fields.NumberField({
      required: true, integer: true, initial: 0, min: 0
    });

    // --- Precognition: the Opponent moved up the Initiative Order this Combat Round ---
    // Active through that Opponent's turn: a Counter Action, and 1(T) on Strike and Dodge Rolls against them.
    schema.foresight = new fields.SchemaField({
      opponentUuid: new fields.StringField({ required: true, blank: true, initial: "" }),
      opponentName: new fields.StringField({ required: true, blank: true, initial: "" }),
      active: new fields.BooleanField({ required: true, initial: false })
    });

    // --- The Grapple this character is in, if any ---
    // The first thing here that is a link between two characters rather than something
    // one of them carries alone. Held by both sides, each naming the other: both are
    // asked constantly - the Guard Down that cannot come off, the refusal to start a
    // second Grapple - and searching the scene for a partner would be wrong the moment
    // one of the two is off it.
    schema.grapple = new fields.SchemaField({
      /** The other character in it, by uuid. Blank when not in a Grapple. */
      partner: new fields.StringField({ required: true, blank: true, initial: "" }),
      /**
       * Which half of it this character is: "grappler" or "grappled".
       *
       * Fixed when the Grapple begins and never swapped. "The Grappler is still
       * considered the Initiator and the Grappled is still considered the Defender for
       * any further Grapple Checks made within the Grapple, regardless of who initiated
       * the Grapple Check" - so an escape attempt is rolled by the Grappled and is still
       * the Grappler's Check to defend.
       */
      role: new fields.StringField({ required: true, blank: true, initial: "" }),

      /**
       * Actions spent trying to break free during this turn.
       *
       * "By spending 1 Action, the Grappled can make a Grapple Check against the
       * Grappler... for each Action spent after the first, increase the Dice Score of
       * their Grapple Check by 1(T) until the end of their turn."
       *
       * So this is a tally of attempts rather than a budget bought in advance: each one
       * costs an Action and makes a Check, and what the earlier ones leave behind is the
       * bonus on the next. Three Actions is three Checks, and the third only happens
       * because the first two lost.
       *
       * Belongs to the turn, which is what "until the end of their turn" makes it, and
       * is zeroed with the rest of what a turn leaves behind.
       */
      escapeActions: new fields.NumberField({
        required: true, integer: true, initial: 0, min: 0
      })
    });

    // --- Profiles used through a Basic Attack this Combat Round ---
    // "You can only use each Profile once per Combat Round when using a Basic Attack
    // Maneuver, except for the Simple Profile."
    //
    // Kept apart from usedManeuvers below because it counts a different thing. A Basic
    // Attack has no usage limit of its own - you may make as many as you have Actions
    // for - and what runs out is the Profile behind it. So this is a list of Profile
    // ids, and it belongs to the round the way the Diminishing counts do.
    schema.basicAttackProfiles = new fields.ArrayField(
      new fields.StringField({ required: true, blank: false }),
      { required: true, initial: () => [] }
    );

    // --- The Doff Bonus ---
    // What the last piece of Apparel taken off gives each Combat Roll, while its mark is on
    // them - the mark is the clock, and this is the amount. The largest held, since "Doff
    // Bonuses do not stack".
    schema.doffBonus = new fields.SchemaField({
      amount: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      strike: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      dodge: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      wound: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      source: new fields.StringField({ required: true, blank: true, initial: "" })
    });

    // --- Maneuver uses ---
    // One entry per use of a Maneuver that is limited per Encounter, so a Maneuver
    // allowed more than once can be counted rather than merely flagged.
    schema.usedManeuvers = new fields.ArrayField(
      new fields.StringField({ required: true, blank: false }),
      { required: true, initial: () => [] }
    );

    // The Adventuring Maneuvers attempted this Adventuring Session, one id to an attempt. Emptied
    // by hand - "New Session" on the Adventure tab - and by nothing else (the user's ruling).
    schema.adventureUses = new fields.ArrayField(
      new fields.StringField({ required: true, blank: false }),
      { required: true, initial: () => [] }
    );

    // "Riches represent your current amount of wealth ... You can have up to 10 Riches." Set by hand, as the
    // ARC says - "at Character Creation, you may start with up to 3 Riches".
    schema.riches = new fields.NumberField({ required: true, integer: true, initial: 0, min: 0, max: 10 });

    // Training Bonuses held: a published one by its mark's id (the mark does what it says), or one the ARC
    // made up, by its name and what it does, for the table - each with how long it lasts, as the ARC says.
    schema.trainingBonuses = new fields.ArrayField(new fields.SchemaField({
      id: new fields.StringField({ required: true, blank: false }),
      key: new fields.StringField({ required: true, blank: true, initial: "" }),
      name: new fields.StringField({ required: true, blank: true, initial: "" }),
      text: new fields.StringField({ required: true, blank: true, initial: "" }),
      length: new fields.StringField({ required: true, blank: true, initial: "" })
    }), { required: true, initial: () => [] });

    // Reputation: the Factions and Individuals this character keeps track of, each with an Affection
    // and an Alarm Rating (0~4). The player's own list (the user's ruling), in an ArrayField so a
    // removal is a removal.
    schema.reputation = new fields.ArrayField(new fields.SchemaField({
      id: new fields.StringField({ required: true, blank: false }),
      kind: new fields.StringField({ required: true, blank: false, initial: "faction", choices: ["faction", "individual"] }),
      name: new fields.StringField({ required: true, blank: true, initial: "" }),
      // An Individual's Faction, by its entry's id - "" for none.
      faction: new fields.StringField({ required: true, blank: true, initial: "" }),
      affection: new fields.NumberField({ required: true, integer: true, initial: 2, min: 0, max: 4 }),
      alarm: new fields.NumberField({ required: true, integer: true, initial: 2, min: 0, max: 4 })
    }), { required: true, initial: () => [] });

    // --- Stat Drain ---
    // The ranks of Stat Drain running on this character, taken off their Combat Rolls and Soak
    // Value per base Tier; a clock of its own takes it back to nothing.
    schema.statDrain = new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 });

    // --- The last Maneuver used ---
    // Lead Up's "you must hit an Opponent with an Attacking Maneuver of your selected Profile as
    // your last Maneuver", and Special Set Up's "your selected Special Maneuver as your last
    // Maneuver this Combat Round". Every Maneuver used overwrites it; an attack fills in whom
    // it hit once it is settled.
    schema.lastManeuver = new fields.SchemaField({
      maneuverId: new fields.StringField({ required: true, blank: true, initial: "" }),
      messageId: new fields.StringField({ required: true, blank: true, initial: "" }),
      profile: new fields.StringField({ required: true, blank: true, initial: "" }),
      round: new fields.NumberField({ required: true, integer: true, initial: 0 }),
      hit: new fields.ArrayField(new fields.StringField({ blank: false }), { required: true, initial: () => [] })
    });

    // --- Debug switches ---
    // Effects whose own system does not exist yet, driven by hand so the rules that
    // depend on them can be exercised. Ki Multiplier belongs to a Form entered through
    // the Transformation Maneuver; until Forms exist, this stands in for one.
    schema.debug = new fields.SchemaField({
      kiMultiplier: new fields.BooleanField({ required: true, initial: false }),
      // The Traits tab's Add Racial Trait, hidden now that the race gives its Traits (the user's, 2026-11-27): shown again for odd cases.
      showAddRacialTrait: new fields.BooleanField({ required: true, initial: false })
    });

    // --- Roll modifiers ---
    // Bonuses that attach to a roll rather than to the value behind it. Kept apart
    // from the Attribute-derived values because effects that halve one of those - Cross
    // Counter halving the Defense Value - must not halve these along with it.
    schema.rollModifiers = new fields.SchemaField({
      dodge: new fields.NumberField({ required: true, integer: true, initial: 0 })
    });

    // --- Dice modifiers ---
    // Effects that raise a die's Dice Category write here. Declared now so they have
    // somewhere to go; at 0 they change nothing.
    schema.diceModifiers = new fields.SchemaField({
      criticalCategory: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
    });

    // --- Capacity modifiers ---
    // Effects raise Capacity either by adding to it or by scaling it. Declared here
    // so they have somewhere to write once effects exist; the flat bonus starts at 0
    // and the multiplier at 1, so neither changes anything until something sets them.
    schema.capacityModifiers = new fields.SchemaField({
      flat: new fields.NumberField({ required: true, integer: true, initial: 0 }),
      multiplier: new fields.NumberField({ required: true, initial: 1, min: 0 })
    });

    // --- Action economy modifiers ---
    // Signed adjustments to the Actions available each Combat Round. Effects grant or
    // remove Actions; declared here so they have somewhere to write once they exist.
    schema.actionModifiers = new fields.SchemaField({
      standard: new fields.NumberField({ required: true, integer: true, initial: 0 }),
      counter: new fields.NumberField({ required: true, integer: true, initial: 0 })
    });

    // --- Tier of Power modifier ---
    // Signed adjustment to the Base Tier of Power. Transformations and effects raise
    // or lower it; Breakthrough caps how far up it can go (see prepareDerivedData).
    schema.tierOfPowerModifier = new fields.NumberField({ required: true, integer: true, initial: 0 });

    // --- Critical Target ---
    // The Base Die result needed to crit. Editable for now; effects that lower it will
    // write here once they exist.
    schema.criticalTarget = new fields.NumberField({
      required: true, integer: true, initial: DBUCharacterData.CRITICAL_TARGET_DEFAULT
    });

    // --- Specialties added to Craft and Knowledge (the user's) ---
    // On the Settings tab, by whoever owns the sheet: each a Skill of its own (DBUCharacterData.SPECIALTY_BASES). Its id is its
    // Skill key, kept through a rename, so the Ranks given it stay.
    schema.skillSpecialties = new fields.ArrayField(new fields.SchemaField({
      id: new fields.StringField({ required: true, blank: false }),
      base: new fields.StringField({ required: true, choices: ["craft", "knowledge"], initial: "craft" }),
      name: new fields.StringField({ required: true, blank: true, initial: "" })
    }), { required: true, initial: () => [] });

    // --- Specialisations for Encompassing Skills ---
    // A Skill covering a field too broad to roll against directly, where the player writes what theirs is
    // in. Craft and Knowledge were; their Specialties are Skills of their own now, and none is left.
    schema.skillSpecializations = new fields.SchemaField(
      Object.fromEntries(
        Object.entries(DBUCharacterData.SKILLS)
          .filter(([, skill]) => skill.encompassing)
          .map(([key]) => [key, new fields.StringField({ required: true, blank: true, initial: "" })])
      )
    );

    // --- Modifiers applied by sources outside the character ---
    // Signed: negative reduces, positive increases. Declared here so external effects
    // have somewhere to write once they exist; stays at 0 until then.
    schema.externalModifiers = new fields.SchemaField({
      soak: new fields.NumberField({ required: true, integer: true, initial: 0 })
    });

    // Technique Points are not stored either: they are the sum of every TP grant
    // from Level 1 up to the character's current Power Level.

    // --- Power Level (character progression track) ---
    schema.powerLevel = new fields.NumberField({ required: true, integer: true, initial: 1, min: 1 });

    // --- Biographical / descriptive fields ---
    // The id of a race defined under races/. Blank until one is chosen.
    schema.race = new fields.StringField({ required: true, blank: true, initial: "" });

    // Size Category. Chosen at Character Creation from the selectable ones; effects
    // can move a character to any of them.
    schema.size = new fields.StringField({
      required: true, blank: false, initial: DBUCharacterData.DEFAULT_SIZE
    });

    // The id of a subrace, for races that define any. Blank otherwise.
    schema.subrace = new fields.StringField({ required: true, blank: true, initial: "" });
    // Alignment, by its number: Pure Good 2 ... Pure Evil -2. Neutral until chosen.
    schema.alignment = new fields.NumberField({ required: true, integer: true, initial: 0, min: -2, max: 2 });
    schema.biography = new fields.HTMLField({ required: true, blank: true, initial: "" });

    // --- Character Progression ---
    // One entry per "slot" from Level 1 to Level 30, mirroring the reference
    // character sheet's Main Progression table (Character Perk / Talent Addition /
    // Attribute Addition / Skill Improvement rows, each level's Attribute/TP grants).
    schema.progression = new fields.ArrayField(
      new fields.SchemaField({
        lvl: new fields.NumberField({ required: true, integer: true, initial: 1 }),
        stepType: new fields.StringField({ required: true, initial: "" }), // e.g. "Character Perk", "Talent Addition", "Attribute Addition", "Skill Improvement"
        choice: new fields.StringField({ required: true, blank: true, initial: "Character Perk" }), // player's actual pick, dropdown-limited
        locked: new fields.BooleanField({ required: true, initial: true }), // if true, Choice is fixed to stepType and can't be changed
        // The talent picked by a "Talent Addition" row. Plain string for now - this
        // becomes a real talent identifier once the talent list exists.
        talent: new fields.StringField({ required: true, blank: true, initial: "" }),
        attributes: new fields.SchemaField(
          Object.fromEntries(
            ["agility", "force", "tenacity", "scholarship", "insight", "magic", "personality"].map(key => [
              key,
              new fields.NumberField({ required: true, integer: true, initial: 0 })
            ])
          )
        ),
        technique: new fields.NumberField({ required: true, integer: true, initial: 0 }),
        // Four rank slots per row. Left as plain strings for now - these become real
        // skill identifiers once the skill list exists.
        skillRanks: new fields.ArrayField(
          new fields.StringField({ required: true, blank: true, initial: "" }),
          { required: true, initial: () => Array(DBUCharacterData.SKILL_RANK_SLOTS).fill("") }
        )
      }),
      { required: true, initial: () => [] }
    );

    // Character Perks gained from anywhere - the GM, a tournament - each the table's Choice at a Level of its own: written where it
    // came from, the Level it was gained at (the character's as it is added), applying once that Level is reached as a row does;
    // its TP as written (15 offered with a Skill Improvement).
    // The Settings tab's Allies: the world Actors' ids this character counts as Allies - and is counted one by (allies.mjs).
    schema.allies = new fields.ArrayField(
      new fields.StringField({ required: true, blank: false }),
      { required: true, initial: () => [] }
    );
    // Those of them whose name this sheet keeps from its players - "Unknown Ally" to them; the ARC sees every name.
    schema.alliesHidden = new fields.ArrayField(
      new fields.StringField({ required: true, blank: false }),
      { required: true, initial: () => [] }
    );

    // The Combat tab's three lists (the user's): what each keeps showing while nothing is happening - chosen in its Manage
    // window. Whatever is happening shows anyway, chosen or not.
    schema.combatPins = new fields.SchemaField({
      states: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: () => [] }),
      resources: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: () => [] }),
      conditions: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: () => [] })
    });
    // What a list shows unasked and the player took off it in Manage: a State an effect of theirs enters, a Resource
    // something of theirs gives (the user's - every one of those is ticked until it is unticked).
    schema.combatUnpins = new fields.SchemaField({
      states: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: () => [] }),
      resources: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: () => [] }),
      conditions: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { required: true, initial: () => [] })
    });

    schema.characterPerks = new fields.ArrayField(
      new fields.SchemaField({
        source: new fields.StringField({ required: true, blank: true, initial: "" }),
        // None - one written before the Level was - is the Level the character has now.
        lvl: new fields.NumberField({ required: false, nullable: true, integer: true, min: 1, initial: null }),
        choice: new fields.StringField({ required: true, blank: true, initial: "" }),
        talent: new fields.StringField({ required: true, blank: true, initial: "" }),
        attributes: new fields.SchemaField(
          Object.fromEntries(
            ["agility", "force", "tenacity", "scholarship", "insight", "magic", "personality"].map(key => [
              key,
              new fields.NumberField({ required: true, integer: true, initial: 0 })
            ])
          )
        ),
        technique: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
        skillRanks: new fields.ArrayField(
          new fields.StringField({ required: true, blank: true, initial: "" }),
          { required: true, initial: () => Array(DBUCharacterData.SKILL_RANK_SLOTS).fill("") }
        )
      }),
      { required: true, initial: () => [] }
    );

    return schema;
  }

  /** A Character Perk's Level - none written, the one the character has now. */
  static perkLevel(perk, powerLevel) {
    return Number(perk?.lvl) || Number(powerLevel) || 1;
  }

  /** The Character Perks reached at this Power Level - of one Choice, where one is named. */
  static perksOf(perks, choice, powerLevel) {
    return (perks ?? []).filter(perk => (!choice || (perk.choice === choice))
      && (DBUCharacterData.perkLevel(perk, powerLevel) <= (Number(powerLevel) || 1)));
  }

  /**
   * Build the full Level 1-30 progression table. Every slot the published Power
   * Level table awards becomes one row; only "Character Perk" rows are a free
   * pick, every other grant is fixed to the option it was awarded as.
   */
  static buildDefaultProgression({ minion = false } = {}) {
    const zeroAtts = () => Object.fromEntries(
      ["agility", "force", "tenacity", "scholarship", "insight", "magic", "personality"].map(k => [k, 0])
    );

    const entries = [];
    for (let lvl = 1; lvl <= DBUCharacterData.MAX_POWER_LEVEL; lvl++) {
      for (const stepType of (minion ? DBUCharacterData.minionGrantsForLevel(lvl) : DBUCharacterData.grantsForLevel(lvl))) {
        entries.push({
          lvl,
          stepType,
          choice: stepType,
          locked: stepType !== "Character Perk",
          talent: "",
          attributes: zeroAtts(),
          technique: 0, // Recomputed in prepareDerivedData; never entered by hand.
          skillRanks: Array(DBUCharacterData.skillRankSlotsFor({
            choice: stepType, locked: stepType !== "Character Perk", lvl
          }, minion)).fill("")
        });
      }
    }
    return entries;
  }

  /**
   * Resolve the system's "+x(T)" notation: a value of x per Tier of Power. Written
   * throughout the rules for bonuses that scale as a character grows.
   *
   * The same notation appears on dice, where it multiplies how many are rolled rather
   * than what is added: "2d10(T)" is 2 x Tier of Power d10s, not 2d10 plus something.
   *
   * Only valid after prepareDerivedData has set the Tiers.
   */
  perTier(multiplier) {
    return multiplier * this.tierOfPower;
  }

  /**
   * Resolve the system's "+x(bT)" notation: a value of x per Base Tier of Power.
   * Unlike perTier, this ignores Transformations and effects, so a Breakthrough does
   * not inflate it.
   */
  perBaseTier(multiplier) {
    return multiplier * this.baseTierOfPower;
  }

  /** The Health Thresholds one at that one is below - a Minion's only one is Injured. */
  thresholdsReached(at) {
    const keys = Object.keys(DBUCharacterData.THRESHOLDS);
    return keys.filter((key, index) => (index <= keys.indexOf(at)) && DBUCharacterData.THRESHOLDS[key].counts
      && (!this.typicalMinion || (key === "injured")));
  }

  /**
   * The Health Threshold Penalties suffered, for an effect asking of them (`thresholdUnpenalized`, `penalizedBy`): which Steadfast Checks failed
   * and what they come to, after what ignores or changes them (the Raging State's Apoplectic Level, Mindful's...). Asked while the character is
   * being prepared, they are worked out there and then: the Soak and the Defense Value are folded before the Thresholds are settled, the
   * Strike and the Wound before what ignores them - each got an answer of its own (the owner's Saiyan, 2026-12-22). What changes the
   * penalties and asks of them itself is told of the failures as they are.
   */
  thresholdPenalties() {
    if (!this.thresholdSettling) return { failedKeys: this.threshold?.failedKeys ?? [], penalty: Number(this.threshold?.penalty) || 0 };
    const failed = this.thresholdsReached(this.threshold?.key ?? "healthy").filter(key => this.thresholdChecks?.[key] === "fail");
    const base = Math.max(1, Number(this.baseTierOfPower) || 1);
    if (!failed.length || this.thresholdAsking) return { failedKeys: failed, penalty: failed.length * base };
    this.thresholdAsking = true;
    try {
      const scope = passiveScope(this, []);
      const slots = { ...this.effects.slots, ...applyPassives(this.effects.programs, "core", scope).slots,
        ...applyPassives(this.effects.programs, "late", scope).slots };
      const failedKeys = failed.filter(key => slots[`steadfast.autoPass.${key}`] !== true);
      const failures = failedKeys.reduce((sum, key) => sum + ((slots[`threshold.ignore.${key}`] === true) ? 0
        : (slots[`threshold.double.${key}`] === true) ? 2 : 1), 0);
      return { failedKeys, penalty: Math.max(0, applySlot(slots, "threshold.penalty", failures * base)) };
    } finally {
      this.thresholdAsking = false;
    }
  }

  /**
   * The Racial Skill Ranks counted: as many as the race grants - a Minion made through Minion Creation half (up); a Duplicate, a
   * copy of its Master, all of them.
   */
  racialRanksHad() {
    return (this.racialSkillRanks ?? []).slice(0, racialSkillRankCount(this.race, this.minionMade()));
  }

  /** A Minion made through Minion Creation - not a Duplicate, whose every choice is its Master's. */
  minionMade() {
    return (this.parent?.type === "minion") && !this.duplicate;
  }

  /** A Skill Improvement row's Ranks, as many as it has slots - a Minion's Level 1 one 4, whatever was kept past them. */
  rowSkillRanks(entry) {
    return (entry.skillRanks ?? []).slice(0, DBUCharacterData.skillRankSlotsFor(entry, this.minionMade()));
  }

  /**
   * Derived data: Aptitudes, Saving Throws, Speed, etc.
   * All computed from the Attribute Modifiers/Scores per the Attributes rules.
   */
  prepareDerivedData() {
    const atts = this.attributes;

    // A Minion (the rulebook's Minion Rules, the user's Actor type): read by every rule that treats one apart.
    // Minion Fusion: "If a Minion fuses with another Minion, the resultant Fusion is also a Minion."
    this.minion = (this.parent?.type === "minion") || ((this.parent?.type === "fusion") && Boolean(this.fusion?.minion));
    // An Adversary (the Adversaries page, the user's Actor type), and what the Adversary Table gives it for its Category and
    // PCC (adversary.mjs) - nothing, on any other Actor.
    this.adversaryMade = this.parent?.type === "adversary";
    // A Fusion (the Fusion page, the user's Actor type): what it was made from, read in place of a Progression (fusion.mjs).
    this.fusionMade = this.parent?.type === "fusion";
    this.adversaryGains = adversaryGains(this, { made: this.adversaryMade });
    // "Adversaries of the Villain or Elite Adversary Categories ... also benefit from the following rules": Narrative Stamina
    // and One-Man Army - but in a 1-on-1 Duel, which "ignore[s] the rules of Narrative Stamina and One-Man Army".
    this.adversaryNarrative = this.adversaryGains.narrative && !this.adversary?.duel;
    // Special Minions: "Special Minions ignore the Weakness, Single Attack, Thresholds, and Ki Points & Capacity rules for
    // Minions" - a Duplicate one of them. What those four ask: a Minion that is neither.
    this.typicalMinion = this.minion && !this.specialMinion && !this.duplicate;
    // "Your Minions": what its Master's effects give it (allies.mjs minionGifts).
    this.minionGifts = this.minion ? minionGifts(this.parent) : null;
    // "Karma: Minions do not possess Karma Points."
    if (this.minion) this.karma = 0;

    // The sheet clamps Power Level as it is edited, but a macro or module could still
    // write something out of range; keep everything derived from it sane regardless.
    // A Fusion's is its Fusion Power Level, which "can exceed 30".
    this.powerLevel = this.fusionMade ? Math.max(1, Number(this.fusion?.powerLevel) || 1)
      : Math.min(Math.max(this.powerLevel, 1), DBUCharacterData.MAX_POWER_LEVEL);

    // The Racial Traits had - the files their Items came from - for whatever asks for one by name (traitActive).
    // A Transformation's outside it not among them: "you don't count as having the Trait" (the user's).
    // Nor one given by a Transformation's Trait outside it, nor a Wild Card not switched on: not had (aside.mjs "transformation", "wild").
    this.racialTraits = Array.from(this.parent?.items ?? []).filter(item => {
      if (item.type !== "racial") return false;
      const why = traitAside(item, this.parent?.items, this.parent);
      return !((item.system?.transformation && why) || ["transformation", "wild"].includes(why));
    }).map(item => item.flags?.["dbu-ttrpg"]?.sourceId).filter(Boolean);

    // Racial Life Modifier, from whichever race is selected. An unknown or unset race
    // contributes nothing rather than breaking the Life calculation.
    // A Fusion: "uses the highest Racial Life Modifier among its Races".
    this.racialLifeModifier = (this.fusionMade && (this.fusion?.races ?? []).length) ? fusionRacialLife(this.fusion.races)
      : racialLifeModifier(this.race);
    // What it is made of, for its hover on Progression (the user's, 2026-12-03): the race's, then each change below.
    const lifeModifierParts = [{ label: this.fusionMade ? "Races (the highest)" : (getRace(this.race)?.name ?? "Race"), value: this.racialLifeModifier }];
    // Bestial Presence (1): "For every Bestial Trait gained through this effect, reduce your Racial Life Modifier by 1" - those it
    // gave, still had (`grantedLifeCost`).
    for (const item of Array.from(this.parent?.items ?? []).filter(each => each.type === "racial")) {
      const cost = Number(getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.grantedLifeCost) || 0;
      const lost = cost * Array.from(this.parent.items).filter(each => each.flags?.["dbu-ttrpg"]?.grantedBy === item.id).length;
      if (lost) {
        this.racialLifeModifier -= lost;
        lifeModifierParts.push({ label: item.name, value: -lost });
      }
    }

    // The Critical Target starts at 10 and is lowered by effects alone (below), never past 7. Debug's Crit Target is gone (the user's,
    // 2026-11-16: a Custom Buff does it now) - a number written there before is no longer read.
    this.criticalTarget = DBUCharacterData.CRITICAL_TARGET_DEFAULT;

    // --- Attribute Scores, before anything else ---
    // A Score depends only on the progression table, the Power Level and the race - not
    // on the Tier of Power. That is what lets them come first, and it matters: an
    // effect's condition reads Scores while its amount reads Tiers, so without this the
    // two would need each other. Settling the Scores up front breaks that circle.
    // Quickplay: the Scores it sets, in place of the table's - with Balanced Warrior's Force and Magic, where it is taken.
    const quick = this.adversaryMade ? quickplayScores(this, DBUCharacterData.tierOfPowerFor(this.powerLevel),
      { balanced: (this.adversary?.quickplay?.talents ?? []).includes("balanced-warrior") }) : null;
    for (const key of Object.keys(atts)) {
      // A Fusion: "equal to the highest Attribute Score for each Attribute among the Fused Characters" - taken as it was fused.
      if (this.fusionMade) {
        atts[key].score = Math.max(0, Number(this.fusion?.scores?.[key] ?? 1));
        continue;
      }
      if (quick) {
        // Character Perks and the Attribute Points written on the Adversary tab still on top (the user's).
        atts[key].score = (quick.scores[key] ?? 1)
          + DBUCharacterData.perksOf(this.characterPerks, "Attribute Addition", this.powerLevel)
            .reduce((total, perk) => total + (Number(perk.attributes?.[key]) || 0), 0)
          + adversaryExtra(this, key);
        continue;
      }
      atts[key].score = DBUCharacterData.attributeScore(
        this.progression, key, this.powerLevel,
        DBUCharacterData.racialIncreaseFor(this.race, this.racialAttributeChoices, key)
      )
        // And every Character Perk's Attribute Addition.
        + DBUCharacterData.perksOf(this.characterPerks, "Attribute Addition", this.powerLevel)
          .reduce((total, perk) => total + (Number(perk.attributes?.[key]) || 0), 0)
        // And an Adversary's: the Attribute Points written on its own tab, over these.
        + (this.adversaryMade ? adversaryExtra(this, key) : 0);
    }
    // A Skill Improvement row's Attribute points count for nothing (the cells were More than a Minion's old Tuffle point - gone from the rules,
    // 2026-12-18 - and a row written then is not counted).
    for (const entry of (this.progression ?? []).filter(row => (row.lvl <= this.powerLevel) && (row.choice === "Skill Improvement"))) {
      for (const key of Object.keys(atts)) atts[key].score -= Number(entry.attributes?.[key]) || 0;
    }
    // A Score a Trait or its Option holds at 0 - Savage's "your Scholarship Score is 0. You cannot spend any Attribute Points to
    // increase your Scholarship Score" (`zeroScore`): whatever was spent on it counts for nothing.
    const zeroScores = new Set(heldDefinitions(this.parent).flatMap(def => String(def.zeroScore ?? "").split(",")
      .map(each => each.trim()).filter(each => each in atts)));
    for (const key of zeroScores) atts[key].score = 0;

    // --- What the Attributes themselves grant ---
    // Two of the seven carry a rule of their own, and both turn on at a Score of 4 and
    // double at 8. Worked out here, beside the Scores they are read off, because each is
    // wanted somewhere further down - the Technique Points a Skill Improvement grants,
    // the Dice Score of a Skill Check, the Stress Bonus - and a rule read in three places
    // should be decided in one.
    //
    // Read off the Score before effects run, which is where every Score is read: they are
    // settled up front on purpose, so that an effect's condition can ask about one while
    // its amount is still being worked out.
    this.giftedStudent = {
      skillCheck: DBUCharacterData.attributeRule(
        atts.scholarship.score, DBUCharacterData.GIFTED_STUDENT_SKILL_CHECK),
      perSkillImprovement: DBUCharacterData.attributeRule(
        atts.scholarship.score, DBUCharacterData.GIFTED_STUDENT_TECHNIQUE_POINTS)
    };

    this.determination = DBUCharacterData.attributeRule(
      atts.personality.score, DBUCharacterData.DETERMINATION_STRESS_BONUS);

    // A State a Trait keeps you in while it is held - Extra Limbs' Multiple Arms Special State (`holdsState`): in it however it was
    // left. A Bestial Trait the Bestial Limit set aside, not.
    {
      const items = Array.from(this.parent?.items ?? []);
      const aside = item => Boolean(traitAside(item, items, this.parent));
      for (const item of items.filter(each => ["racial", "talent"].includes(each.type) && !aside(each))) {
        const file = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
        const held = String(file?.holdsState ?? "");
        if (held) this.states = { ...(this.states ?? {}), [held]: Math.max(Math.max(1, Number(file.holdsStateLevel) || 1), Number(this.states?.[held]) || 0) };
      }
      // Or an Option chosen on one - Savage's "you are always in the Feral State"; at a Level (`holdsStateLevel`) - Stand Out Animal's Savage,
      // "always in the Unhinged level of the Feral State".
      for (const def of heldDefinitions(this.parent).filter(each => each.optionOf && each.holdsState)) {
        const held = String(def.holdsState);
        this.states = { ...(this.states ?? {}), [held]: Math.max(Math.max(1, Number(def.holdsStateLevel) || 1), Number(this.states?.[held]) || 0) };
      }
    }

    // --- Effects ---
    // Everything effects contribute lands in a bag rebuilt from scratch on every pass,
    // never in the stored fields. Those stay as the GM's own manual overrides, and
    // keeping them apart means a stray update can never persist a transient bonus.
    this.effects = { slots: {}, active: [], errors: [], programs: [], workings: {} };

    // The Weather Tier as this character feels it: the one set, less what they are wearing
    // against that Weather - Weather Resistant's "Treat the Weather Tier as if it was x
    // Weather Tiers lower". Worked out before the effects are gathered, since a Weather felt
    // at 0 is one they "completely ignore", and so is not gathered at all. Its (WT) and every
    // script asking `battlefield.weather.tier` read this; the Tier the player set stays as set.
    const weather = this.battlefield?.weather ?? {};
    const set = weather.id ? (Number(weather.tier) || 0) : 0;
    // Asked by the piece's own Effects - Weather Resistant's `if (survival.ranks >= 2)` - and
    // by Brace's `if (survival.ranks >= 4)`, before the Skills are worked out, so their Ranks
    // are counted here for them to read.
    const ranks = [...this.racialRanksHad(), ...(this.progression ?? [])
      .filter(entry => (entry.lvl <= this.powerLevel) && (entry.choice === "Skill Improvement"))
      .flatMap(entry => this.rowSkillRanks(entry)),
      ...DBUCharacterData.perksOf(this.characterPerks, "Skill Improvement", this.powerLevel).flatMap(perk => perk.skillRanks ?? []),
      // And an Adversary's, written on its own tab.
      ...(this.adversaryMade ? adversaryRanks(this) : []),
      // And a Fusion's: "equal to the highest number of Skill Ranks in that Skill" among its Fused Characters.
      ...(this.fusionMade ? (this.fusion?.ranks ?? []) : [])];
    const early = {
      attributes: this.attributes,
      skills: Object.fromEntries(Object.keys(this.skillTable).map(key =>
        [key, { ranks: ranks.filter(rank => rank === key).length }]))
    };
    // Kept for what reads a Rank before the Skills are worked out: a worn piece's own Effects,
    // asked while the effects are being gathered - Training Support's Concealment.
    this.early = early;
    // Elemental Adaptation (3): "If your Resisted Element is a Connected Profile of a Battle Weather, ignore the effects of that Battle
    // Weather" - felt at Tier 0.
    const connected = weather.id ? String(getTrait(weather.id)?.profile ?? "") : "";
    const adapted = (Boolean(connected) && Array.from(this.parent?.items ?? []).some(item => (item.type === "racial")
      && getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.resistedElement
      && (item.system?.chosen ?? []).some(entry => String(entry.value ?? "").replace(/([A-Z])/g, "-$1").toLowerCase() === connected)))
      // Weather Resilient (1): "You are immune to the effects of any Weather Effects from that selected Battle Weather."
      || (Boolean(weather.id) && Array.from(this.parent?.items ?? []).some(item => (item.type === "racial")
        && getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.resistsChosenWeather
        && (item.system?.chosen ?? []).some(entry => entry.value === weather.id)));
    const resisted = adapted ? Infinity : weatherResisted(Array.from(this.parent?.items ?? []), weather.id,
      getTrait, early);
    if (this.battlefield?.weather) this.battlefield.weather.felt = Math.max(0, set - resisted);
    // The Health Threshold as the effects asking it find it - Discarded Divinity's "above the Bruised Health Threshold" -
    // before the Maximum Life Points it is read against are worked out again below: against those of the last time they
    // were, kept on the Actor. Without it the bulk read no Threshold at all - always Healthy. Settled for good further down.
    // Before the effects are gathered: a Trait's Z may count it (transformations.mjs lettersRaised).
    const lastLifeMax = Number(this.parent?._dbuLifeMax) || 0;
    this.threshold = { key: lastLifeMax ? DBUCharacterData.thresholdKey(this.life.value, lastLifeMax, this.typicalMinion) : "healthy" };
    this.thresholdSettling = true;
    // "You are always considered to be under the Critical Health Threshold for your effects" (custom-buffs.mjs customBuffThresholdFor).
    this.alwaysCritical = transformationQuestion("alwaysCritical", this.parent) === true;
    // Built after the bag exists: the report callback writes into it, and calling
    // programsFor inside the assignment would fire that callback before there was
    // anywhere for it to write.
    this.effects.programs = programsFor(this.parent ?? {}, {
      report: message => this.effects.errors.push(message),
      // For a Buddy's Buddy Attribute, and the Skills its script names by the Score they use.
      // A Fusion's never above 7, whatever its Power Level past 30.
      baseTier: this.fusionMade ? Math.min(FUSION_MAX_BASE_TIER, DBUCharacterData.tierOfPowerFor(this.powerLevel))
        : DBUCharacterData.tierOfPowerFor(this.powerLevel),
      // A Minion's Weakness at base Tier 1 is an effect of its own (registry.mjs) - not a Special Minion's.
      minion: this.typicalMinion,
      // What its Master's effects give it, and Brood Parent's Mini Minions.
      gifts: this.minionGifts,
      miniMinions: this.minion ? (Number(this.parent?.getFlag?.("dbu-ttrpg", "miniMinions")) || 0) : 0,
      // Friend Robot (Purpose): "All Allies within a Large Sphere AoE (centered on you) have their Combat Rolls increased by 1(T) while you
      // possess 2+ stacks of Power" - an Ally's, within 3 Squares of them; the best Tier of those.
      // Pink Tennenman (Recolored Saibaman): an adjacent Ally's, Racial Life Modifier 3+ - "This effect does not stack", the best of them.
      // Team Reliance (1): an adjacent Ally's, 1/4 (rounded up) of their highest of Insight, Personality and Scholarship Modifiers - the
      // highest of those giving it.
      allyRolls: (() => {
        const friends = this.parent ? alliesWithin(this.parent, "purpose.friend", 3) : [];
        const pinks = this.parent ? alliesWithin(this.parent, "recolored.pink", 0) : [];
        const reliance = (this.parent ? alliesWithin(this.parent, "teamReliance.aura", 0) : []).reduce((top, holder) => Math.max(top,
          Math.ceil(Math.max(0, ...["insight", "personality", "scholarship"].map(key => Number(holder.system?.attributes?.[key]?.mod) || 0)) / 4)), 0);
        // Divine Role (3): "Increase the Combat Rolls of all Allies within a Large Sphere AoE (centered on you) by 1(T)" - Huge with Cosmic
        // Flow (2); the best Tier of those.
        const divine = (this.parent ? alliesWithin(this.parent, "divineRole.aura", 4) : [])
          .filter(holder => (holder.system?.effects?.slots?.["divineRole.huge"] === true) || withinGuidance(holder, this.parent, 3));
        return (friends.length ? Math.max(1, bestTier(friends)) : 0) + (pinks.length ? Math.max(1, bestTier(pinks)) : 0) + reliance
          + (divine.length ? Math.max(1, bestTier(divine)) : 0);
      })(),
      // Stand Out Oni (3): "While you have an Ally in your Area of Rule, increase the Wound Rolls and Soak Value of yourself and all Allies within
      // your Area of Rule by 1(T)" - an Ally ruling them (so with an Ally in their Area); the best Tier of those.
      // Inspiring Transformation (1): "adjacent Allies have their Wound Rolls increased by 1(T)" - an adjacent Ally's, the best Tier of those.
      allyWound: (() => {
        const inspiring = this.parent ? alliesWithin(this.parent, "inspiring.aura", 0) : [];
        return inspiring.length ? Math.max(1, bestTier(inspiring)) : 0;
      })(),
      // Overwhelming Transformation (1): "adjacent Opponents have their Soak Value reduced by 1(T)" - an adjacent Opponent's, the best Tier.
      // Glowing Gaze (5): "increase the Wound Rolls and Surgency of your Studied Allies by G(T)" - an Ally's who Studied this one, the most of them.
      studiedGaze: this.parent ? (Number(transformationQuestion("gazeFrom", this.parent)) || 0) : 0,
      opponentSoak: (() => {
        const dread = this.parent ? opponentsHolding(this.parent, "overwhelming.aura", 0) : [];
        return dread.length ? Math.max(1, bestTier(dread)) : 0;
      })(),
      allyWoundSoak: (() => {
        const rulers = this.parent ? alliesRuling(this.parent, "standOut.oniRule") : [];
        return rulers.length ? Math.max(1, bestTier(rulers)) : 0;
      })(),
      skills: this.skillTable
    });

    // The Brace Maneuver: "Until the start of your next turn, treat all Battle Weathers as if
    // they were 1 Weather Tier lower. If this would reduce the Weather Tier to 0, ignore the
    // effects of that Battle Weather." What lowers it is read off the character's own effects
    // in a phase of its own, ahead of the rest, and taken off the Tier they feel; brought to
    // 0, the Weather's own effects are taken out of what was gathered. The Weather's (WT) and
    // its "Tier 2+" read the Tier felt, whenever they are worked out after this.
    if (this.battlefield?.weather && weather.id) {
      const own = `battlefield:${weather.id}`;
      const { slots } = applyPassives(this.effects.programs.filter(entry => entry.sourceId !== own),
        "weather", { data: early, errors: this.effects.errors });
      Object.assign(this.effects.slots, slots);
      const lowered = applySlot(slots, "weather.tiers", 0);
      this.battlefield.weather.felt = Math.max(0, set - resisted - lowered);
      if (this.battlefield.weather.felt === 0) {
        this.effects.programs = this.effects.programs.filter(entry => entry.sourceId !== own);
      }
    }

    // A Trait had whose file says `stacksCountAs: <source> = <target>`: the source's stacks read as the target's too, for its owner's effects
    // (amounts.mjs) - True Power of the Saiyan Race's "Your stacks of Power are treated as if they are Battle Born stacks applied to your Wound
    // Rolls", All-Out Super Saiyan's "treated as a stack of Power".
    {
      const all = Array.from(this.parent?.items ?? []);
      const also = {};
      for (const item of all.filter(each => (each.type === "racial") && !traitAside(each, all, this.parent))) {
        for (const entry of String(getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.stacksCountAs ?? "").split(";").map(part => part.trim()).filter(Boolean)) {
          const [source, target] = entry.split("=").map(part => part.trim());
          if (source && target) also[target] = [...new Set([...(also[target] ?? []), source])];
        }
      }
      this.stacksAlso = also;
    }

    // Neko Majin-Dama's x: "your number of Integrated Majin-Dama (even if they are Inactive)" - and (5)'s none.
    const damas = Array.from(this.parent?.items ?? []).filter(item => (item.type === "gear")
      && (item.system?.gearId === "majin-dama") && (item.system?.integrated === true));
    // Greedy Rabbit (3)'s: the Active ones.
    this.majinDama = { integrated: damas.length, active: damas.filter(item => item.system?.equipped).length };

    // Settled before the Tier phase, not after it (the user's report, 2026-11-29: Holding Back's stacks lowered no Tier of Power - its
    // "stacks < baseTierOfPower" read a base Tier not worked out yet, so every stack read as all of them).
    // Base Tier of Power follows from Power Level alone: 1 for Levels 1-4, then one
    // more per five Levels, reaching 7 at Level 30.
    // Weakness (Minion Rules): "all Minions having their base Tier of Power reduced by 1 (if their base Tier of Power is
    // already 1, reduce their Saving Throws and Combat Rolls by 1)" - the second an effect of its own (registry.mjs).
    this.baseTierOfPower = this.typicalMinion ? Math.max(1, DBUCharacterData.tierOfPowerFor(this.powerLevel) - 1)
      : DBUCharacterData.tierOfPowerFor(this.powerLevel);
    // A Fusion: "the Fusion's base Tier of Power does not exceed 7", whatever its Power Level.
    if (this.fusionMade) this.baseTierOfPower = Math.min(FUSION_MAX_BASE_TIER, this.baseTierOfPower);
    // Law-Defying Battle (2): "Your base Tier of Power becomes 8" - a Trait had, not set aside (`baseTierBecomes:`).
    for (const item of Array.from(this.parent?.items ?? [])) {
      if (item.type !== "racial") continue;
      const fixed = Number(getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.baseTierBecomes) || 0;
      if (fixed && !traitAside(item, this.parent.items, this.parent)) this.baseTierOfPower = fixed;
    }
    // Standing at the Peak (3): "Increase your base Tier of Power by 1, but treat your Tier of Power as if it was 1 lower for the sake of your Ki
    // Point Costs" (`baseTierPlus:`, `kiCostTierLess:`) - a Trait had, not set aside.
    let kiCostLess = 0;
    for (const item of Array.from(this.parent?.items ?? [])) {
      const trait = (item.type === "racial") ? getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "") : null;
      if ((!trait?.baseTierPlus && !trait?.kiCostTierLess) || traitAside(item, this.parent.items, this.parent)) continue;
      this.baseTierOfPower += Number(trait.baseTierPlus) || 0;
      kiCostLess += Number(trait.kiCostTierLess) || 0;
    }
    this.kiCostBaseTier = Math.max(1, this.baseTierOfPower - kiCostLess);

    // The earliest phase: conditions may read Scores, but amounts may only use (bT),
    // which follows from Power Level alone. (T) is not settled yet.
    runPhase(this, "tier");
    // The Super Stacks had, 3 at most - read as `superStackCount` by an effect asking how many.
    this.superStackCount = Math.min(DBUCharacterData.MAX_SUPER_STACKS, Math.max(0, (Number(this.superStacks) || 0) + slot(this, "superStacks")));
    // What an effect adds to an Attribute Score - a Custom Buff's "FO Score", Magical Machine's Racial +2 moved from Force to
    // Magic: written to `<attribute>.score` and read by nothing till now. Its Modifier, its Skills and its Saving Throws are all
    // worked out below, from the Score as it stands here.
    let scoresMoved = false;
    for (const key of Object.keys(atts)) {
      // The Score before any effect moved it - what a Fusion takes from it (fusion-make.mjs highestScores): its Traits and Talents,
      // copied onto the Fusion, move the Fusion's own again.
      atts[key].unmoved = atts[key].score;
      const added = slot(this, `${key}.score`);
      if (!added) continue;
      // Never under 0, whatever is taken off it (the owner's, 2026-12-26).
      atts[key].score = Math.max(0, atts[key].score + added);
      scoresMoved = true;
    }
    // And held at 0 past what an effect adds to it.
    for (const key of zeroScores) atts[key].score = 0;
    // The two rules read off a Score above, read again off the one an effect moved (nothing between here and there reads them).
    if (scoresMoved) {
      this.giftedStudent = {
        skillCheck: DBUCharacterData.attributeRule(atts.scholarship.score, DBUCharacterData.GIFTED_STUDENT_SKILL_CHECK),
        perSkillImprovement: DBUCharacterData.attributeRule(atts.scholarship.score, DBUCharacterData.GIFTED_STUDENT_TECHNIQUE_POINTS)
      };
      this.determination = DBUCharacterData.attributeRule(atts.personality.score, DBUCharacterData.DETERMINATION_STRESS_BONUS);
    }
    // The Racial Life Modifier with what effects do to it - a Tier-phase Slot - settled here, so whatever reads it reads it whole ("while your
    // Racial Life Modifier is 3+", Seedling Biology's); its floor, which a Core-phase effect may lift, where the Life Points are worked out.
    this.racialLifeModifier = withEffects(this, "racialLifeModifier", this.racialLifeModifier, { min: null, parts: lifeModifierParts });
    // And what is gained "for the remainder of the Combat Encounter (this does not retroactively increase your Life Points)" - Savagery's (3),
    // (4), a Resource; Recolored Saibaman's while below Injured: counted for whatever reads it, not for the Maximum Life Points.
    this.lifeModifierGained = (Number(this.resources?.lifemodifier?.stacks) || 0) + slot(this, "lifeModifier.gained");
    this.racialLifeModifier += this.lifeModifierGained;




    // The ground's Hardness Rank as the Square's Qualities leave it. Derived rather than
    // stored, because the Rank the ARC picked and what Glass or Metallic do to it are two
    // different facts and only the first is anybody's to set.
    //
    // Here rather than later because the collision window and the tab both read it, and
    // one number read in two places is one number.
    {
      const standing = getTrait(environmentIdOf(this, getTrait));
      // Glass and Metallic are the Square's Qualities, and a wearer who ignores those -
      // Environmental Protection - meets the ground as the ARC picked it.
      const ignoring = groundIgnored(Array.from(this.parent?.items ?? []), getTrait, this.parent).qualities;
      // Every Quality the Square has, by id - whatever the wearer ignores of them - for what asks after it (onSquare).
      const all = qualitiesOf(this, standing, getTrait).map(id => getTrait(id)).filter(Boolean);
      this.battlefield.squareQualities = all.map(trait => trait.id);
      const qualities = ignoring ? [] : all;
      this.battlefield.groundRank = groundHardnessWith(
        this.battlefield.groundHardness, qualities, DBUCharacterData.MAX_HARDNESS_RANK);
    }

    // Cover's Hardness Value, from the Rank the player picked. Worked out here rather
    // than stored because it scales with the base Tier of Power, and here rather than
    // anywhere later because Cover's script reads it and a script runs after this.
    //
    // Written onto the cleaned schema object, which is a plain object by this point - the
    // same thing every other derived value does.
    this.battlefield.cover.hardness =
      hardnessValue(this.battlefield.cover.rank, this.baseTierOfPower);

    // The current Tier of Power is the Base Tier as altered by Transformations and
    // effects. Breakthrough caps it at two Tiers above the Base; it can be lowered
    // freely, but never below 1. Debug's ToP Mod is gone (the user's, 2026-11-16: a Custom Buff does it now) - a number written
    // there before is no longer read.
    this.tierOfPower = Math.min(
      this.baseTierOfPower + DBUCharacterData.BREAKTHROUGH_LIMIT,
      // What sets it as well as what adds to it - Holding Back's full stacks "set your Tier of Power to 1", read by the add alone till now
      // (the user's report, 2026-11-29).
      Math.max(1, withEffects(this, "tierOfPower", this.baseTierOfPower, { min: 1 }))
    );
    // The Tier of Power a Ki Point Cost's (T) is counted at. Breakthrough: "When you temporarily increase your Tier of Power, you do
    // not increase your Ki Point Costs" - so never above the Base Tier; lowered, it follows (the user's report: a Custom Buff's
    // "ToP (Breakthrough)" was raising every Maneuver's price).
    this.kiCostTier = Math.max(1, Math.min(this.tierOfPower, this.baseTierOfPower) - kiCostLess);

    // Natural Armor, as its owner's effects read it - Survivor's Plating's Apparel Bonus: "Effects that refer to Natural
    // Armor will apply only while that Natural Armor is Active" - and not broken, which is as good as not there.
    {
      const plating = Array.from(this.parent?.items ?? []).find(item => isNaturalArmor(item) && item.system?.equipped);
      const reading = plating
        ? craftedReading(plating.system.crafted, { getTrait, difficulties: {}, baseTier: this.baseTierOfPower }) : null;
      const active = Boolean(reading) && (reading.breakLeft !== 0);
      // And what its owner's Traits add per Tier of Power - Bio-Suit's 1(T).
      const perTier = active ? platingBonusPerTier(this.parent, getTrait) * this.tierOfPower : 0;
      // Doubled while Insect Shell (4)'s mark is had.
      // And per base Tier - Difference in Shell's King and Queen.
      const perBase = active ? platingBonusPerBaseTier(this.parent, getTrait) * this.baseTierOfPower : 0;
      this.naturalArmor = { active, apparelBonus: active
        ? ((Number(reading.bonus) || 0) + perTier + perBase + platingBonusFlat(this.parent)) * naturalArmorFactor(this.parent) : 0 };
    }
    // Majin Style (5)'s Default Costume, as its `requires` reads it: worn or broken, with Break Value to get back.
    this.defaultCostume = { mendable: costumeMendable(this.parent?.items, getTrait) };
    // Multi-Form Technique: "While you have a Duplicate Minion ... reduce the Tier of Power of you ... by 1 (if already
    // Tier of Power 1, reduce your/their Combat Rolls by 2 instead)" - the 2 read with the Thresholds' (chat.mjs).
    const split = Array.from(this.parent?.items ?? []).some(item => (item.type === "maneuver")
      && item.system?.unique?.multiForm && ((Number(item.system.unique.duplicates) || 0) > 0));
    this.multiFormPenalty = 0;
    if (split && (this.tierOfPower > 1)) this.tierOfPower -= 1;
    else if (split) this.multiFormPenalty = 2;

    // --- Size ---
    // Its modifiers are written in (T), so they grow with the Tier of Power. `steps`
    // is how far from Medium the character is, which is what the Skill adjustments and
    // every relative-size rule are counted in.
    // "Reduce your Size Category by 1." A number of Categories away from the one the
    // character was built with, rather than a Size named outright - which is how every rule
    // that moves somebody's Size states it.
    //
    // Clamped to the ends of the list: there is nothing smaller than Nano and nothing
    // larger than Colossal, and a shift past either leaves you standing at it.
    const sizeKeys = Object.keys(DBUCharacterData.SIZES);
    // Or one an effect makes their base - Alternate Scale Structure's Tiny or Enormous.
    // Two named - Gigantic Demon's Gigantic, Colossal Demon's Colossal "from Gigantic" - the larger.
    // Else the one chosen - within a Minion Race's own Sizes: "Saibamen are of the Small Size Category".
    // The one picked on the Progression tab, before any effect sets a base (the picker shows it - the user's, 2026-12-14: Monster Form's
    // Growth set the base to Gigantic, the picker showed it, and the next save of the sheet kept Gigantic as the pick).
    const pickedSize = sizeForRace(this.race, this.size, sizeKeys, creationSizesOf(this.parent, getTrait));
    // A Transformation's that "replaces your base Size Category while you are in that Stage" (Pure Form's Small, a Suppression's chosen one) before
    // any of those, larger or not: a Giant Gene's Enormous is the base it replaces.
    const namedSize = kind => sizeKeys.filter(key => this.effects?.slots?.[`size.${kind}.${key}`] === true).pop();
    const chosenSize = namedSize("form") ?? namedSize("base") ?? pickedSize;
    const builtAt = sizeKeys.indexOf(chosenSize);
    // Growth "sets your Size Category to Large while in this Transformation ... cannot cause your Size Category to be lower than it would be prior":
    // over whatever their base is, a Transformation's own too, and not their base itself (All Sizes Fit Me (1)).
    const grownAt = Math.max(builtAt, sizeKeys.indexOf(namedSize("growth") ?? ""));
    // Or a Size named outright by something worn - the Micro Band's "reduce your Size
    // Category to the Tiny or Nano Size Category" - where it is smaller than the one they
    // were built as. It stands in for that one, and whatever moves them by steps moves
    // them from it.
    const shrunkAt = sizeKeys.indexOf(shrunkSize(Array.from(this.parent?.items ?? [])));
    const chosenAt = ((grownAt >= 0) && (shrunkAt >= 0) && (shrunkAt < grownAt))
      ? shrunkAt : grownAt;
    const sizeShift = Math.round(applySlot(this.effects?.slots, "size.steps", 0));
    const bodyKey = (chosenAt < 0)
      ? DBUCharacterData.DEFAULT_SIZE
      : sizeKeys[Math.min(sizeKeys.length - 1, Math.max(0, chosenAt + sizeShift))];
    // Shapeshift: "Change your Size Category to any other Size Category except Colossal" - while it is applied.
    const shaped = Array.from(this.parent?.items ?? []).find(item => (item.type === "maneuver")
      && item.system?.unique?.applied && item.system.unique.shapeSize);
    // Personified Dragon Ball's Ball Form - taken, or Defeated: "Your Size Category is decided by the size of the Dragon Balls
    // from your set".
    const ballSize = Array.from(this.parent?.items ?? []).find(item => (item.type === "racial")
      && item.flags?.["dbu-ttrpg"]?.dragonBall?.size)?.flags["dbu-ttrpg"].dragonBall.size ?? "";
    const balled = Boolean(ballSize) && sizeKeys.includes(ballSize) && (((Number(this.conditions?.["ball-form"]) || 0) > 0)
      || ((Number(this.life?.value) || 0) <= 0));
    const trueKey = balled ? ballSize
      : (shaped && sizeKeys.includes(shaped.system.unique.shapeSize)) ? shaped.system.unique.shapeSize : bodyKey;
    // Ki Avatar: "if your Size Category is smaller than Gigantic, your Size Category is considered Gigantic for
    // calculating the benefits and penalties of Size ... and for all rules detailed on the Size page except Punching Up".
    // The Size beneath it is kept as `trueKey`, which Punching Up and the Apparel on the body read.
    const avatar = Array.from(this.parent?.items ?? []).find(item => (item.type === "maneuver")
      && item.system?.unique?.applied && item.system.unique.avatarSize);
    const avatarAt = avatar ? sizeKeys.indexOf(avatar.system.unique.avatarSize) : -1;
    const sizeKey = (avatarAt > sizeKeys.indexOf(trueKey)) ? sizeKeys[avatarAt] : trueKey;

    const size = DBUCharacterData.SIZES[sizeKey] ?? DBUCharacterData.SIZES[DBUCharacterData.DEFAULT_SIZE];
    // "Your Size Category is treated as Gigantic for the sake of Punching Down, for calculating your Melee Range, and for calculating your Soak Value."
    const asGigantic = this.effects?.slots?.["size.asGigantic"] === true;
    // Giant Gene (2): "For calculating the bonus/penalty to your Defense Value from your Size Category ... you are considered to be of the
    // Large Size Category if your Size Category is Enormous or larger."
    // Tremendous Lord (1): "If your Size Category is greater than Large", the same.
    // Employed for Size (Afterlife Officials (4)): the same words.
    const defenseAt = (((this.effects?.slots?.["giantGene.size"] === true) || (this.effects?.slots?.["tremendous.size"] === true)
      || (this.effects?.slots?.["employed.sizeAsLarge"] === true))
      && (sizeKeys.indexOf(sizeKey) >= sizeKeys.indexOf("enormous")))
      ? sizeKeys.indexOf("large") : sizeKeys.indexOf(sizeKey);

    this.size = {
      key: sizeKey,
      // What they were built as, kept so the sheet can say an effect moved them.
      chosen: chosenSize,
      // What was picked for them - the Progression tab's Size, no effect's base in it.
      picked: pickedSize,
      label: size.label,
      meleeRange: (asGigantic ? DBUCharacterData.SIZES.gigantic : size).meleeRange,
      squares: size.squares,
      steps: sizeKeys.indexOf(sizeKey) - sizeKeys.indexOf(DBUCharacterData.DEFAULT_SIZE),
      // The base Size Category - what they were built as - in the same steps (All Sizes Fit Me's "not your base Size Category").
      baseSteps: ((builtAt >= 0) ? builtAt : sizeKeys.indexOf(DBUCharacterData.DEFAULT_SIZE)) - sizeKeys.indexOf(DBUCharacterData.DEFAULT_SIZE),
      // The Size beneath a Ki Avatar - the same as `key` without one.
      trueKey,
      // The Size beneath a Shapeshift - "this does not destroy any Apparel you have equipped" (gear.mjs outgrown).
      bodyKey,
      trueSteps: sizeKeys.indexOf(trueKey) - sizeKeys.indexOf(DBUCharacterData.DEFAULT_SIZE),
      // At a Size Category an effect moves for the Defense Value alone - Aerodynamic's 1 lower.
      defenseModifier: (DBUCharacterData.SIZES[sizeKeys[Math.max(0, Math.min(sizeKeys.length - 1,
        defenseAt + (Number(this.effects?.slots?.["size.defenseSteps"]?.add) || 0)))]] ?? size).defensePerTier
        * this.tierOfPower,
      // Goblin (1): "while your Size Category is smaller than Large, you may use the Large Size Category to calculate your Soak Value
      // Bonus/Penalty" - where it is the better.
      soakModifier: (asGigantic ? DBUCharacterData.SIZES.gigantic.soakPerTier : ((this.effects?.slots?.["goblin.soakAsLarge"] === true) && (sizeKeys.indexOf(sizeKey) < sizeKeys.indexOf("large")))
        ? Math.max(size.soakPerTier, DBUCharacterData.SIZES.large.soakPerTier)
        // Erratic Majin (4): "for the sake of calculating your Soak Value and for the effects of Punching Down, your base Size Category is
        // considered to be Medium".
        : (((this.effects?.slots?.["size.soakPunchAsMedium"] === true) && (sizeKeys.indexOf(sizeKey) < sizeKeys.indexOf("medium")))
          ? DBUCharacterData.SIZES.medium.soakPerTier : size.soakPerTier)) * this.tierOfPower,
      speedModifier: size.speed
    };

    // TP is never entered by hand - each row's grant is derived from its option.
    for (const entry of this.progression) {
      entry.technique = DBUCharacterData.techniquePointsFor(entry, this.minionMade());

      // Gifted Student: "increase ... the amount of Technique Points you gain from Skill
      // Improvements by 3". Added to the row rather than to the total, because that is
      // where the rule puts it - what this Improvement granted - and the progression
      // table then shows it.
      //
      // Which is also the whole of its retroactivity. "Your current Technique Points
      // would be increased by 3 for each Skill Improvement you've received" describes a
      // total counted from these rows on every pass, so raising Scholarship to 4 raises
      // every Improvement already taken, with nothing migrated and nothing stored.
      //
      // The fixed Level 1 Improvement is worth 25 rather than 15 and takes the bonus
      // like any other: it is a Skill Improvement, and the rule names no exception.
      if (entry.choice === "Skill Improvement") {
        // And an effect's the same way - Inherited Creativity's 3.
        entry.technique += this.giftedStudent.perSkillImprovement + slot(this, "techniquePoints.perSkillImprovement");
      }
    }

    // Total TP available: every grant from Level 1 up to the current Power Level.
    // Rows for Levels the character has not reached yet do not count.
    this.techniquePoints = this.progression
      .filter(entry => entry.lvl <= this.powerLevel)
      .reduce((total, entry) => total + entry.technique, 0)
      // And each Character Perk's reached, as written on it.
      + DBUCharacterData.perksOf(this.characterPerks, "", this.powerLevel)
        .reduce((total, perk) => total + Math.max(0, Number(perk.technique) || 0), 0)
      // A Fusion's: what Character Combination gave it - "10(bT) Technique Points to create new Signature Techniques or gain
      // Unique Abilities/Advancements" (fusion-make.mjs).
      + (this.fusionMade ? Math.max(0, Number(this.fusion?.tpGained) || 0) : 0)
      // Profile Buyout (an Optional Rule): "At Character Creation, you gain an additional 10 TP".
      + (optionalRule("profileBuyout") ? PROFILE_BUYOUT_TP : 0);

    // Attribute Score cap for the Base Tier of Power: 8 at ToP 1, +3 per tier after. The Base, not the current Tier (the user's,
    // 2026-11-29: "Se calculan según tu base ToP. Cambios del current ToP no tendrían que afectar los caps") - Breakthrough's or a
    // Transformation's raise leaves it where it is.
    // The published table only lists ToP 1-5 (8/11/14/17/20); the formula holds beyond
    // that, so ToP 6 and 7 are 23 and 26. Informational only - nothing enforces it yet,
    // except where a Talent is explicitly bounded by it.
    this.attributeScoreCap = withEffects(this, "attributeScoreCap", 8 + (this.baseTierOfPower - 1) * 3);

    // The Attribute Modifiers first, so the bulk of the pass reads them finished - Powerful Physique's "1/4 of your Force
    // Modifier" with its own 1(T) in it. They were worked out after it, and read there as nothing.
    runPhase(this, "mods");

    for (const key of Object.keys(atts)) {
      // The Modifier is the Score, and what effects make of it. The Bonus once written by hand on Main is no longer counted
      // (the user's: "ahora que existe custom buffs se hara por ahi" - Custom Buffs' "AG Modifier" and its like); the field is
      // kept so an old character still loads, and read by nothing.
      atts[key].mod = withEffects(this, `${key}.mod`, atts[key].score, {
        parts: [
          { label: "Score", value: atts[key].score }
        ]
      });
    }

    // The Counter Actions still held, known ahead of the bulk for what asks how many (counterActionsAtLeast) - the Actions themselves are
    // worked out after it; what an effect adds to the Round's own allowance is counted only then. Pinned has none.
    this.counterActionsHeld = ((Number(this.conditions?.pinned) || 0) > 0) ? 0 : Math.max(0, (this.minion ? 0 : (this.adversaryNarrative ? this.adversaryGains.pcc : DBUCharacterData.BASE_COUNTER_ACTIONS))
      + this.actionModifiers.counter + (this.foresight?.active ? 1 : 0) + (Number(this.actionsSpent?.converted) || 0)
      - (Number(this.actionsSpent?.fromCounter) || 0) - (Number(this.actionsSpent?.counter) || 0));

    // The L of their Raging Talents (Angry Warrior (1)): the Raging State's Level held, and what raises it for them alone - nothing out of it.
    const raging = Number(this.states?.raging) || 0;
    this.ragingTalentLevel = (raging > 0) ? withEffects(this, "ragingTalent.level", raging) : 0;
    // And of their Mindful Talents (Calm Mind (1)), the same.
    const mindful = Number(this.states?.mindful) || 0;
    this.mindfulTalentLevel = (mindful > 0) ? withEffects(this, "mindfulTalent.level", mindful) : 0;

    // The bulk of the pass. Everything an amount could read is settled by now, so this
    // is where most effects land.
    runPhase(this, "core");
    // Technique Dedication (3): "gain Technique Points equal to the TP Cost of your Favored Technique. You do not spend Technique Points when
    // applying Advantages or removing Disadvantages from your Favored Technique" - its TP Cost as it is now, so what is put on it is paid back too.
    if (this.effects?.slots?.["favoredTechnique.techniquePoints"] === true) this.techniquePoints += favoredTechniqueTP(this.parent, this.effects.slots);

    // Ingenuity, a rule of Scholarship: "It is a unique Aptitude that is equal to your Scholarship
    // Modifier at the time of creating/modifying an Item (ignoring any bonuses from Enhancements and
    // Forms)." Its value now; an Item created or modified records it then. There are no Enhancements
    // or Forms here yet, so nothing is left out of it.
    this.ingenuity = atts.scholarship.mod;

    // --- Skills ---
    // A Rank is one filled slot on an earned Skill Improvement row. Rows set to any
    // other option keep their slots hidden, so they must not be counted.
    // Racial Ranks are granted at Power Level 1, so they always count.
    const rankSlots = [
      ...this.racialRanksHad(),
      ...this.progression
        .filter(entry => (entry.lvl <= this.powerLevel) && (entry.choice === "Skill Improvement"))
        .flatMap(entry => this.rowSkillRanks(entry)),
      // And every Character Perk's Skill Improvement.
      ...DBUCharacterData.perksOf(this.characterPerks, "Skill Improvement", this.powerLevel).flatMap(perk => perk.skillRanks ?? []),
      // And an Adversary's, written on its own tab: "any number of Skill Ranks that you deem fit".
      ...(this.adversaryMade ? adversaryRanks(this) : []),
      // And a Fusion's, the highest among its Fused Characters (fusion.mjs).
      ...(this.fusionMade ? (this.fusion?.ranks ?? []) : [])
    ];

    // By the Base Tier of Power, as the Attribute Score cap above (the user's).
    const rankCap = DBUCharacterData.skillRankCap(this.baseTierOfPower);

    this.skills = Object.fromEntries(Object.entries(this.skillTable).map(([key, skill]) => {
      // And the Ranks an effect gives - Divine Magic's.
      const ranks = rankSlots.filter(slot => slot === key).length + Math.max(0, slot(this, `skill.${key}.ranks`));
      // One step per Size Category away from Medium, in whichever direction the Skill
      // is affected.
      const sizeAdjustment = (DBUCharacterData.SIZE_SKILL_ADJUSTMENTS[key] ?? 0) * this.size.steps;
      // Another Attribute's Score where an effect allows it and it is the higher - Psychic's Insight for Use Magic.
      const scoreFrom = Object.keys(atts).filter(attribute => this.effects?.slots?.[`skill.${key}.from.${attribute}`] === true)
        .reduce((best, attribute) => ((atts[attribute].score > atts[best].score) ? attribute : best), skill.attribute);

      return [key, {
        ...skill,
        key,
        ranks,
        // Those of its own - race, Progression, Character Perks - without an effect's: what a Fusion takes (fusion-make.mjs highestRanks).
        ownRanks: rankSlots.filter(slot => slot === key).length,
        sizeAdjustment,
        // Skill Bonus is half the governing Attribute's Score, rounded down (the user's), plus 2 per Rank, and then
        // whatever effects do to it - Blinded halving Perception, Sleeping taking 2 off
        // it. That last step had been missing: the Slot existed and was written by two
        // Conditions, and nothing here ever read it.
        // And what goes on every Skill's - Thief's "Increase the Skill Bonus of your Skills by 1" (`skills.allBonus`).
        // And on every Skill of its Attribute - Skilled Ogre's (`skills.of.<attribute>`).
        bonus: withEffects(this, `skill.${key}.bonus`,
          Math.floor(atts[scoreFrom].score / 2) + (DBUCharacterData.SKILL_RANK_BONUS * ranks) + sizeAdjustment
            + slot(this, "skills.allBonus") + slot(this, `skills.of.${skill.attribute}`), {
            parts: [
              ...(slot(this, `skills.of.${skill.attribute}`) ? [{ label: (this.effects?.slots?.[`skills.of.${skill.attribute}`]?.parts ?? [])
                .map(part => part.source).find(Boolean) || "Its Attribute's Skills", value: slot(this, `skills.of.${skill.attribute}`) }] : []),
              ...(slot(this, "skills.allBonus") ? [{ label: (this.effects?.slots?.["skills.allBonus"]?.parts ?? [])
                .map(part => part.source).find(Boolean) || "Every Skill", value: slot(this, "skills.allBonus") }] : []),
              { label: `1/2 ${scoreFrom.charAt(0).toUpperCase()}${scoreFrom.slice(1)} Score`,
                value: Math.floor(atts[scoreFrom].score / 2) },
              { label: `${ranks} Rank${ranks === 1 ? "" : "s"}`,
                value: DBUCharacterData.SKILL_RANK_BONUS * ranks },
              { label: "Size", value: sizeAdjustment }
            ]
          }),
        // What its Checks do to their Natural Result: always, and per sense relied on.
        // Any may be below zero, so none is floored.
        // Every Skill's too - Skills of a Genius (2)'s.
        natural: withEffects(this, `skill.${key}.natural`, slot(this, "skills.allNatural"), { min: null }),
        // Its Checks' Critical Target, from the character's own - Para Para Dance's Performance, 1 lower.
        criticalShift: withEffects(this, `skill.${key}.criticalTarget`, 0, { min: null }),
        naturalBy: Object.fromEntries(Object.keys(DBUCharacterData.SENSES).map(sense =>
          [sense, withEffects(this, `skill.${key}.natural.${sense}`, 0, { min: null })])),
        // What is rolled, filled in after the last phase: `skill.<key>` is a LATE
        // Slot and Skills are settled before it runs. Starts as the Bonus, since
        // that is what it is a modification of.
        roll: 0,
        specialization: skill.encompassing
          ? (skill.specialties ? DBUCharacterData.specialtyLabels(skill, this.skillSpecializations[key])
            : this.skillSpecializations[key])
          : "",
        // A Skill whose Specialties the entry lists: each one, and whether it is held.
        specialties: skill.specialties ? Object.entries(skill.specialties).map(([value, label]) => ({
          value, label, held: DBUCharacterData.specialtiesHeld(skill, this.skillSpecializations[key]).includes(value)
        })) : null,
        // A Required Skill with no Ranks cannot be rolled at all - it always fails.
        untrained: Boolean(skill.required) && (ranks === 0),
        // An Adversary's never: "even ignoring the usual limit applied by their base Tier of Power".
        overCap: (ranks > rankCap) && !this.adversaryMade && !this.fusionMade
      }];
    }));

    this.skillRankCap = rankCap;

    // "If any effect changes your Racial Life Modifier, it applies retroactively" - it is counted for every Power Level.
    // Undead Survival (1): "this can allow your Racial Life Modifier to become negative".
    if (this.effects?.slots?.["racialLife.mayGoNegative"] !== true) this.racialLifeModifier = Math.max(0, this.racialLifeModifier);

    // What effects give for each Power Level, beside the Racial Life Modifier - Progression's LP per PL and KP per PL (the owner's, 2026-12-22), each
    // with its workings. An Adversary's "Max LP per PL" and "Max KP per PL" too: "for each Power Level reached".
    // Statstick (2): "Double the amount of Maximum Life and Ki Points you gain due to your Adversary Category."
    const categoryTimes = (this.effects?.slots?.["statstick.double"] === true) ? 2 : 1;
    // Construct: "Double the increase to your Maximum Life Points from the effects of Talents" - Diehard's, Fortitude's...
    const fromTalents = (this.effects?.slots?.["life.talentsDoubled"] === true)
      ? (this.effects.slots["life.perLevel"]?.parts ?? []).filter(part => (part.op === "add") && Array.from(this.parent?.items ?? []).some(item => (item.id === part.sourceId) && (item.type === "talent")))
        .reduce((sum, part) => sum + (Number(part.value) || 0), 0) : 0;
    this.lifePerLevel = withEffects(this, "life.perLevel", fromTalents + this.transformationBonuses.lifePerLevel
      + (this.adversaryGains.lifePerLevel * categoryTimes * (this.effects?.slots?.["adversaryLife.multiplier"]?.multiply ?? 1)), { min: null, parts: [
      { label: "Written by hand", value: this.transformationBonuses.lifePerLevel },
      ...(fromTalents ? [{ label: "Talents', doubled", value: fromTalents }] : []),
      { label: "Adversary Category", value: this.adversaryGains.lifePerLevel * categoryTimes * (this.effects?.slots?.["adversaryLife.multiplier"]?.multiply ?? 1) }] });
    this.kiPerLevel = withEffects(this, "ki.perLevel", this.transformationBonuses.kiPerLevel + (this.adversaryGains.kiPerLevel * categoryTimes),
      { min: null, parts: [{ label: "Written by hand", value: this.transformationBonuses.kiPerLevel },
        { label: "Adversary Category", value: this.adversaryGains.kiPerLevel * categoryTimes }] });
    // A Minion's, "after all other calculations": its Master's to it, and Minion Creation's (both below) - shown with them, added apart.
    this.lifePerLevelAfter = (this.minion ? [{ label: "From its Master", value: Number(this.minionGifts?.lifePerLevel) || 0 },
      { label: "Minion Creation", value: this.minionLifeStep ? 2 : 0 }] : []).filter(part => part.value);

    this.life.max = DBUCharacterData.maxLife({
      powerLevel: this.powerLevel,
      tenacityScore: atts.tenacity.score,
      // Without what was gained not retroactively.
      racialLifeModifier: this.racialLifeModifier - (Number(this.lifeModifierGained) || 0),
      lifePerLevelBonus: this.lifePerLevel,
      // Alternate Life Point Generation (a Variant Rule): each Level after the first its roll, 12 where none is written.
      levelLife: levelLifePoints(this.parent, this.powerLevel)
    });
    this.life.max = Math.max(1, withEffects(this, "life.max", this.life.max));
    // Life Points (Minion Rules): "set their Maximum Life Points to 1/4 (rounded up) of what it would usually be."
    // Minion Races: "A Minion Race sets their Life Points to 1/2 rather than 1/4 when made as a Minion."
    if (this.minion) this.life.max = Math.ceil(this.life.max / (isMinionRace(this.race) ? 2 : 4));
    // Super Ghost Kamikaze Attack: "The Kamikaze Ghosts are Duplicate Minions with their Life Points reduced by 1/2" - down.
    if (this.minion && (this.parent?.getFlag?.("dbu-ttrpg", "minionKind") === "kamikaze")) this.life.max = Math.floor(this.life.max / 2);
    // What a Life Point of its Racial Life Modifier comes to, for one changed during an Encounter (combat.mjs registerRacialLifeHooks).
    this.lifeDivisor = !this.minion ? 1 : (isMinionRace(this.race) ? 2 : 4) * ((this.parent?.getFlag?.("dbu-ttrpg", "minionKind") === "kamikaze") ? 2 : 1);
    // A Master's to their Minions, "after all other calculations": Leader's, and so many for each Power Level reached.
    if (this.minionGifts) this.life.max += this.minionGifts.lifeMax + (this.minionGifts.lifePerLevel * (Number(this.powerLevel) || 0));
    // Minion Creation, Step 11: "this bonus to your Life Points is applied after all calculation".
    if (this.minion && this.minionLifeStep) this.life.max += 2 * (Number(this.powerLevel) || 0);
    // Nameless Horde (3): "Increase your Maximum Life Points (after all modifications) by 1/2 of your amount of Technique Points" -
    // every one granted up to their Power Level, rounded down.
    if (this.effects?.slots?.["namelessHorde.techniqueLife"] === true) this.life.max += Math.floor((Number(this.techniquePoints) || 0) / 2);
    // Maximum Life Points an effect took for now, as many as it took - a Minion's with none of its division (Life Burn, the Destruction Profile).
    // The Health Thresholds stay where they were: "set with the original Maximum Life Points, not worked out again" (the owner's, 2027-01-01) -
    // everything that asks where a Threshold begins reads `life.thresholdMax`.
    this.life.thresholdMax = this.life.max;
    const lifeTakenOff = Number(this.effects?.slots?.["life.maxLost"]?.add) || 0;
    if (lifeTakenOff > 0) this.life.max = Math.max(1, this.life.max - lifeTakenOff);
    // How high Life Points may be regained to: the Maximum - or, Monstrous Vitality (2), "Your Life Points can exceed your Maximum Life
    // Points by an amount equal to 1/2 of your Maximum Life Points", rounded down. What regains Life reads this (chat.mjs).
    this.life.ceiling = this.life.max + ((this.effects?.slots?.["monstrousVitality.overflow"] === true) ? Math.floor(this.life.max / 2) : 0);
    // Kept for the next preparation's early Threshold.
    if (this.parent) this.parent._dbuLifeMax = this.life.thresholdMax;

    this.ki.max = DBUCharacterData.maxKi({
      powerLevel: this.powerLevel,
      kiPerLevelBonus: this.kiPerLevel
    });
    this.ki.max = Math.max(0, withEffects(this, "ki.max", this.ki.max));
    // Ki Points & Capacity (Minion Rules): "the typical Capacity Rate for their Power Level but set their Maximum Ki Points to
    // 1/2 of what it would usually be" - rounded down.
    if (this.typicalMinion) this.ki.max = Math.floor(this.ki.max / 2);

    // God Ki's Divine Ki Points: "an amount equal to 1/2 of their Maximum Ki Points (ignoring any increases from Ki
    // Multiplier)" - read before the Multiplier below.
    if (this.divineKi) {
      this.divineKi.max = Math.floor(this.ki.max / 2);
      // God of a Domain (2): "Increase your maximum number of Divine Ki Points by 1/2."
      if (this.effects?.slots?.["divineKi.halfMore"] === true) this.divineKi.max = Math.floor(this.divineKi.max * 3 / 2);
      // Full till some of it is spent (the owner's: "que el DKP empiece lleno") - its maximum followed as it changes. The first change marks it
      // touched (combat.mjs divineKiTouched), till the next Encounter begins.
      if (!this.divineKi.filled) this.divineKi.value = this.divineKi.max;
      // Or usable out of it where an effect says (`divineKi.usable` - Divine Energy (1)'s, till the start of your next turn).
      this.divineKi.active = ((Number(this.states?.["god-ki"]) || 0) > 0) || (this.effects?.slots?.["divineKi.usable"] === true);
      // A way into it, though not in it yet (the user's, 2026-11-15): an effect that enters it says so (`allow godKi.access;` -
      // Golden Fruit's); a Transformation with the God Ki Aspect will. Its Divine Ki on the header then; paying with it, in it alone.
      this.divineKi.access = this.divineKi.active || (this.effects?.slots?.["godKi.access"] === true);
    }

    // Doubled on the finished pool, for the same reason.
    // Or always, Power Battery's: "you always benefit from Ki Multiplier ... even when you are not in a Form".
    const kiMultiplied = this.debug.kiMultiplier || (this.effects?.slots?.["kiMultiplier.always"] === true);
    // Kept before it, for "1/2 of your Maximum Ki Points (before applying Ki Multiplier)" next preparation (conditions.mjs kiAboveHalfBase).
    if (this.parent) this.parent._dbuKiMaxBase = this.ki.max;
    if (kiMultiplied) this.ki.max *= DBUCharacterData.KI_MULTIPLIER_KI;
    // Fusion of Ki (1): "Until you leave this State, both Linked Characters use the Maximum Linked Ki Points ... for their Maximum
    // Ki Point Pool" - the two summed as it was entered, kept on each (fusion-of-ki.mjs).
    const kiLinked = this.parent?.getFlag?.("dbu-ttrpg", "fusionOfKi");
    if (kiLinked && ((Number(this.states?.["fusion-of-ki"]) || 0) > 0) && (Number(kiLinked.max) > 0)) this.ki.max = Number(kiLinked.max);
    // Unlimited Power (4): "Your Ki Points may exceed your Maximum Ki Points" - what is regained held to no Maximum (read where Ki is
    // regained as `ki.ceiling`, the Maximum otherwise).
    // And as it stands, for "1/2 of your Maximum Ki Points" next preparation (conditions.mjs kiAboveHalf).
    if (this.parent) this.parent._dbuKiMax = this.ki.max;
    // Past it already (Cycle of Pain and Power (4)'s "Ki Points gained through this effect may exceed your Maximum Ki Points"): nothing
    // regained takes it down - and what is given back of a price goes as high as that effect took it (`refund`).
    this.ki.ceiling = (this.effects?.slots?.["ki.overMax"] === true) ? Number.MAX_SAFE_INTEGER : Math.max(this.ki.max, Number(this.ki.value) || 0);
    this.ki.refund = Math.max(this.ki.ceiling, Number(this.parent?.getFlag?.("dbu-ttrpg", "kiPastMax")) || 0);

    // Capacity: the ceiling on Ki spent within one Combat Round. Flat bonuses land
    // before the multiplier, so a doubling effect doubles them too.
    const baseCapacity = DBUCharacterData.BASE_CAPACITY
      + (DBUCharacterData.CAPACITY_PER_LEVEL * (this.powerLevel - 1))
      + this.capacityModifiers.flat + slot(this, "capacity.flat");

    // "Increase your Max Capacity by 1/4", which the Power Up Maneuver writes once per
    // stack. A fraction of the whole rather than a multiplier, so two of them are a half:
    // the rule says a quarter each, not a quarter of a quarter more.
    // Taken off as well - a Custom Buff's "Max Capacity by 1/4" at -2 is half of it - never past the whole of it.
    const capacityFraction = Math.max(-1, slot(this, "capacity.maxFraction"));

    // The Ki Multiplier lands on the finished Capacity, after everything that builds
    // it up - it increases the maximum, not any one part of it.
    const capacityMultiplier = this.capacityModifiers.multiplier
      * (this.effects.slots["capacity.multiplier"]?.multiply ?? 1)
      * (1 + capacityFraction)
      * (kiMultiplied ? DBUCharacterData.KI_MULTIPLIER_CAPACITY : 1);

    this.capacity.max = Math.max(0, Math.floor(baseCapacity * capacityMultiplier));
    // Without what lowers it ("ignoring any reductions to your Max Capacity"), and before the Ki Multiplier.
    this.capacity.unreduced = Math.max(this.capacity.max, (capacityFraction < 0)
      ? Math.floor(baseCapacity * capacityMultiplier / ((1 + capacityFraction) || 1)) : 0);
    this.capacity.beforeMultiplier = Math.floor(this.capacity.max / (kiMultiplied ? DBUCharacterData.KI_MULTIPLIER_CAPACITY : 1));
    this.capacity.remaining = Math.max(0, this.capacity.max - this.capacity.spent);
    // Without Capacity: "Adversaries should be allowed to ignore the rules on Capacity entirely" - an Elite's and a Villain's
    // always (the user's); a Standard one keeps it. Its Maximum stays worked out and shown, and what is spent against it stays
    // counted (the user's: so an ARC sees how far past it they are, and for a Duel Maneuver) - `over`; only what is left to
    // spend has no end, so nothing that asks "is there Capacity for this" refuses.
    if (this.adversaryGains.narrative) {
      this.capacity.ignored = true;
      this.capacity.over = Math.max(0, this.capacity.spent - this.capacity.max);
      this.capacity.remaining = DBUCharacterData.NO_CAPACITY_LIMIT;
    }
    // Narrative Stamina's most, a Round: "PCC*6(bT)" an Elite's, "PCC*12(bT)" a Villain's.
    if (this.narrativeStamina) {
      // And what effects add to it, then what multiplies it (rounded down), only where there is Narrative Stamina at all: a
      // Standard one has none.
      this.narrativeStamina.max = this.adversaryNarrative
        ? Math.max(0, Math.floor((this.adversaryGains.staminaPerTier * (Number(this.baseTierOfPower) || 1) + slot(this, "narrativeStamina.max"))
          * (this.effects.slots["narrativeStamina.multiplier"]?.multiply ?? 1)))
        : 0;
    }

    // Actions available each Combat Round. An effect can take Actions away, but never
    // past zero.
    this.actions = {
      standard: Math.max(0, withEffects(this, "actions.standard",
        // Follower (Minion Rules): "Minions only gain 2 Actions and 0 Counter Actions at the start of the Combat Round."
        (this.minion ? DBUCharacterData.MINION_STANDARD_ACTIONS : DBUCharacterData.BASE_STANDARD_ACTIONS) + this.actionModifiers.standard)
        // Bonus Momentum's Standard Action more, Reduced Momentum's one fewer - this Combat Round's.
        + (Number(this.momentum?.bonus) || 0) - (Number(this.momentum?.reduced) || 0)
        // Celestial Potential's Counter Actions made Actions.
        + (Number(this.actionsSpent?.fromCounter) || 0)
        // And those an effect gave.
        + (Number(this.actionsSpent?.gained) || 0)
        // Brawler (1): "Gain an additional Action each Combat Round while Pinned" - past Pinned's one.
        + ((((Number(this.conditions?.pinned) || 0) > 0) && (this.effects.slots["brawler.pinnedAction"] === true)) ? 1 : 0)
        // Steady Momentum (2): this Combat Round's.
        + steadyActionsNow(this)
        // Power Advantage (combat.mjs powerAdvantages): this Combat Round's.
        + powerAdvantageNow(this)),
      // "You cannot gain more than 6 Counter Actions in a single Combat Round."
      // One-Man Army: "Instead of 1 Counter Action, Elite and Villain Adversaries gain PCC Adversary Actions at the start of
      // each Combat Round. Adversary Actions can be spent as if they were Counter Actions" - this pool, begun at the PCC, and
      // never cut short of it by the Counter Actions' own ceiling.
      counter: Math.min(Math.max(DBUCharacterData.MAX_COUNTER_ACTIONS, this.adversaryNarrative ? this.adversaryGains.pcc : 0),
        Math.max(0, withEffects(this, "actions.counter",
        (this.minion ? 0 : (this.adversaryNarrative ? this.adversaryGains.pcc : DBUCharacterData.BASE_COUNTER_ACTIONS))
          + this.actionModifiers.counter))
        // Precognition: "you gain 1 Counter Action to use during their turn".
        + (this.foresight?.active ? 1 : 0)
        // And every Standard Action converted into one this Round - less those made Actions.
        + (Number(this.actionsSpent?.converted) || 0) - (Number(this.actionsSpent?.fromCounter) || 0))
    };
    // The Counter Actions still held - Skill of the Watcher's "for each Counter Action you possess".
    this.actions.counterLeft = Math.max(0, this.actions.counter - (Number(this.actionsSpent?.counter) || 0));
    this.counterActionsHeld = this.actions.counterLeft;
    // And those left unused when the last Combat Round ended - what its end answers, taken then or on the next Round's card.
    this.actions.counterLeftLastRound = Math.max(0, Number(this.parent?.getFlag?.("dbu-ttrpg", "lastRoundCounterLeft")) || 0);

    // Haste: 1/2 Agility Modifier, added to Strike Rolls.
    this.haste = withEffects(this, "haste", Math.floor(atts.agility.mod / 2), {
      parts: [{ label: "Agility Modifier / 2", value: Math.floor(atts.agility.mod / 2) }]
    });

    // Melee Range, counted in Squares *beyond* the ones you are touching: 0 reaches
    // everything adjacent, which is what Melee Range means for most characters, and
    // Size widens it from there. A Physical Attack cannot be made past it.
    this.meleeRange = withEffects(this, "meleeRange", this.size.meleeRange);

    // Defense Value: equal to Agility Modifier, then adjusted for Size.
    // Named for what it is in its hover (the user's): the Agility Modifier, and Size a row of its own where it changed it.
    const ownDefense = DBUCharacterData.applySizeModifier(atts.agility.mod, this.size.defenseModifier);
    this.defenseValue = withEffects(this, "defenseValue", ownDefense, {
      parts: [{ label: "Agility Modifier", value: atts.agility.mod },
        { label: "Size", value: ownDefense - atts.agility.mod, written: sizeWritten(ownDefense - atts.agility.mod, this.size.defenseModifier, this.tierOfPower) }] });

    // Speed: Normal = 2 + (1/2 Agility Mod); Boosted = Agility Mod + 2.
    // Each Speed through its own Slot, then both through the one that names them
    // together. Outermost, so a blanket change lands on the finished Speed.
    // "You may use your Force Modifier ... instead of your Agility Modifier" (speed.byForce): the higher of the two.
    const speedMod = (this.effects?.slots?.["speed.byForce"] === true) ? Math.max(atts.force.mod, atts.agility.mod) : atts.agility.mod;
    this.speed = {
      normal: withEffects(this, "speed.all",
        withEffects(this, "speed.normal",
          2 + Math.floor(speedMod / 2) + this.size.speedModifier),
        { as: "speed.normal", wraps: true }),
      boosted: withEffects(this, "speed.all",
        withEffects(this, "speed.boosted",
          speedMod + 2 + this.size.speedModifier),
        { as: "speed.boosted", wraps: true })
    };

    // Initiative bonus: 1/2 Agility Score.
    this.initiativeBonus = withEffects(this, "initiative", Math.floor(atts.agility.score / 2), {
      parts: [{ label: "Agility Score / 2", value: Math.floor(atts.agility.score / 2) }]
    });
    // Improved Initiative (1): "roll your Base Die twice. You may choose which result becomes the Natural Result" - the
    // higher kept (CONFIG.Combat.initiative's `@initiativeDie`).
    this.initiativeDie = (this.effects.slots["initiative.baseDieTwice"] === true) ? "2d10kh" : DBUCharacterData.BASE_DIE;

    // --- Super Stacks ---
    // Extreme muscle, and it cuts both ways: it slows you down, it makes you harder to
    // hurt, and it makes your own blows land heavier.
    //
    // Worked out here because Solid Bulk is part of the Soak Value just below, and the
    // Force Modifier Massive Power reads is settled by now.
    // Synthetic Muscle (1): "You cannot possess any number of Super Stacks."
    const superStacks = (this.effects?.slots?.["synthetic.noSuperStacks"] === true) ? 0 : Math.max(0,
      this.superStacks + slot(this, "superStacks"));

    // "You can possess up to 3 Super Stacks." Applied once, here, so every reader is
    // looking at the same number and none of them has to remember the cap.
    const stacks = Math.min(DBUCharacterData.MAX_SUPER_STACKS, superStacks);

    // Muscle Penalty: "For each Super Stack you possess, reduce your Strike and Dodge
    // Rolls by 1(bT). If you possess 3 Super Stacks, increase your Muscle Penalty by an
    // additional 1(bT)." So the third stack costs two helpings rather than one, and
    // the multiplier - 1, 2, then 4 - is kept as its own number because the card writes
    // the rule beside what it came to.
    const muscleMultiplier = stacks
      + ((stacks >= DBUCharacterData.MAX_SUPER_STACKS) ? 1 : 0);

    // Massive Power: "apply 1/4 of your Force Modifier to the Wound Rolls of your
    // Physical and Energy Attacks for each stack of Super Stack."
    //
    // The Force Modifier, and not the Damage Attribute. The two happen to be the same
    // thing today - Physical and Energy Attacks both name Force - which is exactly what
    // makes this worth writing down: an effect that swaps which Attribute a Wound Roll
    // is made of does not swap this. Whatever the Wound Roll ends up being made of, the
    // Super Stacks keep contributing quarters of Force. So this reads `atts.force`
    // outright rather than going through FOUNDATIONS[...].attribute the way the Powered
    // Profile does, and the difference is deliberate rather than a shortcut.
    //
    // What is applied once per stack is a quarter of the Modifier, so each helping
    // rounds down on its own - a Force Modifier of 10 is 2 per stack and 6 at three
    // stacks, not 7. That is the reading of "apply X for each stack"; the other one
    // (a quarter of three times the Modifier) is a rule away if the table wants it.
    const massivePerStack = Math.floor(
      atts.force.mod / DBUCharacterData.MASSIVE_POWER_DIVISOR);

    // Each of the three gated on actually holding a stack: every one of them is written
    // "for each Super Stack you possess", so with none of them possessed there is
    // nothing for an effect to increase either.
    this.superStack = {
      stacks,
      max: DBUCharacterData.MAX_SUPER_STACKS,
      // What the Muscle Penalty is written as, for the breakdown: "-2(bT)".
      muscleMultiplier,
      musclePenalty: stacks
        ? withEffects(this, "superStack.musclePenalty", this.perBaseTier(muscleMultiplier))
        : 0,
      solidBulk: stacks
        ? withEffects(this, "superStack.solidBulk", this.perBaseTier(stacks))
        : 0,
      massivePerStack,
      massivePower: stacks
        ? withEffects(this, "superStack.massivePower", stacks * massivePerStack)
        : 0
    };

    // Compact Muscle (1): "While you only possess 1 Super Stack, increase your Defense Value by 1(T)" - the Defense Value is
    // settled before the Super Stacks are, so it is added to it now.
    const compactDefense = (this.superStack.stacks === 1) ? slot(this, "superStack.compactDefense") : 0;
    if (compactDefense) this.defenseValue += compactDefense;
    // Bureaucratic Beatdown (2): an Ally's, below Injured, within whose Area of Rule this one stands - 1(T), the best of them.
    {
      const beaters = this.parent ? alliesRuling(this.parent, "beatdown.allies") : [];
      if (beaters.length) this.defenseValue += Math.max(1, bestTier(beaters));
    }

    // Soak Value: the Tenacity Modifier - "You have a Minimum Soak Value of 1(bT) regardless of your Tenacity Modifier (this
    // Minimum Soak Value can be reduced through other factors)" (Damage & Recovery): the base Tier of Power. External effects
    // can reduce the result further, down to a floor of 0.
    const ownSoak = DBUCharacterData.applySizeModifier(
      Math.max(atts.tenacity.mod, this.baseTierOfPower),
      this.size.soakModifier
    );
    // Worked out unfloored first, because how far a reduction went *past* zero is a
    // number the rules ask for and the floor is the only place it exists. Broken wants
    // it: "if the reduction to your Soak Value exceeds your Soak Value before applying
    // this penalty, increase any Damage you take by the difference". That difference is
    // exactly what the floor throws away.
    // Solid Bulk goes in as part of your own Soak - inside the Slot rather than after
    // it, so that anything multiplying your Soak Value multiplies this with it, which
    // is what Calculation Priority asks of a multiplier on a finished value.
    const soakBelow = perThreshold(this, "soakValue");
    // Power Battery: "While your Ki Points exceed your Max Capacity, increase your Soak Value ... by 1(bT)" - read here,
    // where the Capacity is known.
    const battery = ((this.effects?.slots?.["powerBattery.overCapacity"] === true)
      && ((Number(this.ki?.value) || 0) > (Number(this.capacity?.max) || 0))) ? this.baseTierOfPower : 0;
    // Steel Muscle (1): "Increase your Soak Value by 1(T). Double this bonus if you possess 3 Super Stacks."
    const steel = slot(this, "superStack.steelSoak")
      * ((this.superStack.stacks >= DBUCharacterData.MAX_SUPER_STACKS) ? 2 : 1);
    // Adamantine Muscle (1): "Double the increase to your Soak Value from your Super Stacks while you are below the Injured
    // Health Threshold" - Injured or Critical.
    const bulkTimes = ((this.effects?.slots?.["superStack.adamantine"] === true)
      && ["injured", "critical"].includes(customBuffThresholdFor(this, this.threshold?.key))) ? 2 : 1;
    // Way of the Champion (1): "Increase the ... Soak Value of your Allies by 1(T) while you are in the Spectator State" - read off
    // them, the best Tier of those holding it.
    const champions = this.parent ? spectatingAllies(this.parent, "champion.allies") : [];
    const champion = champions.length ? Math.max(1, bestTier(champions)) : 0;
    // Kindhearted Saiyan (1): "All Allies within your Melee Range have their Soak Value increased by 1(T)" - the best Tier of those.
    const kindhearted = this.parent ? alliesInMelee(this.parent, "kindhearted.soak") : [];
    const kind = kindhearted.length ? Math.max(1, bestTier(kindhearted)) : 0;
    // Life Among the Dead (3): "Increase the Soak Value of all Allies in your Area of Rule by 1(T)" - the best Tier of those.
    const rulers = this.parent ? alliesRuling(this.parent, "lifeAmongDead.allySoak") : [];
    // Bureaucratic Beatdown (2): an Ally's, below Injured, within whose Area of Rule this one stands - 1(T), the best of them.
    const beaters = this.parent ? alliesRuling(this.parent, "beatdown.allies") : [];
    const ruled = (rulers.length ? Math.max(1, bestTier(rulers)) : 0) + (beaters.length ? Math.max(1, bestTier(beaters)) : 0);
    const beforeFloor = withEffects(this, "soakValue.external",
      withEffects(this, "soakValue", ownSoak + this.superStack.solidBulk * bulkTimes + soakBelow.value + battery + steel + champion + kind
        + ruled, {
        parts: [
          // Named for what it is (the user's): the Tenacity Modifier - or the base Tier of Power, where that is the higher - and Size a
          // row of its own where it changed it.
          { label: (atts.tenacity.mod >= this.baseTierOfPower) ? "Tenacity Modifier" : "Base Tier of Power",
            value: Math.max(atts.tenacity.mod, this.baseTierOfPower) },
          { label: "Size", value: ownSoak - Math.max(atts.tenacity.mod, this.baseTierOfPower),
            written: sizeWritten(ownSoak - Math.max(atts.tenacity.mod, this.baseTierOfPower), this.size.soakModifier, this.tierOfPower) },
          // Called by what gives it (the user's: "Super Stacks", not "Solid Bulk"), written as the rule has it - 1(bT) a stack.
          { label: (bulkTimes > 1) ? "Super Stacks (twice, Adamantine Muscle)" : "Super Stacks", value: this.superStack.solidBulk * bulkTimes,
            written: (this.superStack.solidBulk === this.perBaseTier(this.superStack.stacks))
              ? `+${this.superStack.stacks * bulkTimes}(bT)` : undefined },
          ...soakBelow.parts,
          ...(battery ? [{ label: "Power Battery", value: battery }] : []),
          ...(steel ? [{ label: "Steel Muscle", value: steel }] : []),
          ...(champion ? [{ label: "Way of the Champion", value: champion }] : []),
          ...(kind ? [{ label: "Kindhearted Saiyan", value: kind }] : []),
          ...(ruled ? [{ label: [rulers.length ? "Life Among the Dead" : "", beaters.length ? "Bureaucratic Beatdown" : ""].filter(Boolean)
            .join(", "), value: ruled }] : [])
        ]
      })
        + this.externalModifiers.soak,
      { min: null });

    this.soakValue = Math.max(0, beforeFloor);
    this.soakShortfall = Math.max(0, -beforeFloor);

    // Damage Reduction: taken off a Wound Roll the way Soak is, and that is where the
    // resemblance stops. The Damage Category does not reduce or ignore it, and nothing
    // that multiplies Soak reaches it either - so a point of this is worth more than a
    // point of Soak, and nothing grants it by default.
    // Body of Glass: "Gain Damage Reduction equal to your Soak Value" - as it stands, halved - and the Top Layer's Apparel
    // Bonus where it is not Armor or Weights.
    const glassSoak = (this.effects?.slots?.["damageReduction.soak"] === true) ? this.soakValue : 0;
    const glassApparel = (this.effects?.slots?.["damageReduction.apparelBonus"] === true) ? topApparelBonus(this) : 0;
    // Steel Muscle (2): "While you possess 2+ Super Stacks, increase your Damage Reduction by 1(T)."
    const steelReduction = (this.superStack.stacks >= 2) ? slot(this, "superStack.steelReduction") : 0;
    this.damageReduction = Math.max(0, withEffects(this, "damageReduction", glassSoak + glassApparel + steelReduction, {
      parts: [...(glassSoak ? [{ label: "Soak Value", value: glassSoak }] : []),
        ...(glassApparel ? [{ label: "Apparel Bonus (Top Layer)", value: glassApparel }] : []),
        ...(steelReduction ? [{ label: "Steel Muscle", value: steelReduction }] : [])]
    }));

    // Surgency: increases the Life/Ki Points regained through a Surge. Cosmic Efficiency's "You may use your Magic
    // Modifier instead of your Force Modifier" - the higher of the two; Violent Rebuke's Scholarship or Personality likewise.
    const surgencyFrom = [["force", "Force Modifier"],
      ...((this.effects?.slots?.["surgency.magic"] === true) ? [["magic", "Magic Modifier"]] : []),
      ...((this.effects?.slots?.["surgency.scholarshipOrPersonality"] === true)
        ? [["scholarship", "Scholarship Modifier"], ["personality", "Personality Modifier"]] : [])]
      .reduce((best, entry) => ((atts[entry[0]]?.mod ?? 0) > (atts[best[0]]?.mod ?? 0)) ? entry : best);
    const surgencyBelow = perThreshold(this, "surgency");
    // Attendant's Focus (2): "All Allies within your Guidance Range have their Surgency increased by 2(T)" - read off whoever holds
    // it, their 2(T), the best of those reaching this one.
    const attending = this.parent ? guidingAllies(this.parent, "attendant.surgency", { range: true }) : [];
    // Feline Rally (1): "Increase the Surgency of all your Allies by 1(T)" - anywhere on the scene.
    const rallying = this.parent ? alliesHolding(this.parent, "feline.surgency") : [];
    const attendant = (attending.length ? 2 * Math.max(1, bestTier(attending)) : 0) + (rallying.length ? Math.max(1, bestTier(rallying)) : 0);
    // Violent Rebuke (1): "If you do [use your Scholarship or Personality Modifier], while in a Form or Transcendent Enhancement, increase your
    // Surgency by 1(T). If your base Tier of Power is 4+, double this bonus." (the site's update, 2026-12-17) - only where one of the two is the
    // Modifier used; the Form its script's question (`surgency.rebukeForm`).
    const rebuke = ((this.effects?.slots?.["surgency.rebukeForm"] === true) && ["scholarship", "personality"].includes(surgencyFrom[0]))
      ? Math.max(1, Number(this.tierOfPower) || 1) * (((Number(this.baseTierOfPower) || 1) >= 4) ? 2 : 1) : 0;
    this.surgency = withEffects(this, "surgency", (atts[surgencyFrom[0]]?.mod ?? 0) + surgencyBelow.value + attendant + rebuke, {
      parts: [{ label: surgencyFrom[1], value: atts[surgencyFrom[0]]?.mod ?? 0 }, ...surgencyBelow.parts,
        ...(attendant ? [{ label: attending.length ? (rallying.length ? "Attendant's Focus, Feline Rally" : "Attendant's Focus") : "Feline Rally", value: attendant }] : []),
        ...(rebuke ? [{ label: "Violent Rebuke (in a Form)", value: rebuke }] : [])]
    });

    // Awareness: Insight Modifier, added to Strike Rolls.
    this.awareness = withEffects(this, "awareness", atts.insight.mod, {
      parts: [{ label: "Insight Modifier", value: atts.insight.mod }]
    });

    // --- Dice ---
    // Extra Dice ride alongside the Base Die and grow with the Tier of Power. The
    // ceiling on raising them uses the BASE Tier, so a Breakthrough does not widen
    // how far an effect may push them.
    // Critical Extra Dice: a d4 at Tier 1, one Category higher per Tier above that.
    // An effect can push them further, but no further than the shared ceiling.
    const increaseLimit = maxCategoryIncrease(this.baseTierOfPower);
    // Raised by an effect - Primal Rage (1)'s - under the same ceiling.
    // Lowered by one too - a Custom Buff's debuff - never under no die at all.
    const extraCategory = Math.max(0, tierExtraDiceCategory(this.tierOfPower)
      + Math.min(Number(this.effects?.slots?.["dice.extra.category"]?.add) || 0, increaseLimit));
    // The Greater Dice, raised by an effect - Arrogance (1)'s - under the same ceiling.
    const greaterCategory = Math.max(0, greaterDiceCategory(this.tierOfPower)
      + Math.min(Number(this.effects?.slots?.["dice.greater.category"]?.add) || 0, increaseLimit));
    // What effects raise them by - the stored modifier and `dice.critical.category` - and a Strike Roll's alone (Artful
    // Strike's), all under the one ceiling.
    const criticalRaise = this.diceModifiers.criticalCategory + (Number(this.effects?.slots?.["dice.critical.category"]?.add) || 0);
    const criticalCategory = greaterDiceCategory(this.tierOfPower) + Math.min(criticalRaise, increaseLimit);
    const strikeCriticalCategory = greaterDiceCategory(this.tierOfPower)
      + Math.min(criticalRaise + (Number(this.effects?.slots?.["dice.critical.strike.category"]?.add) || 0), increaseLimit);
    // And a Dodge Roll's alone (Cunning Dodge's).
    const dodgeCriticalCategory = greaterDiceCategory(this.tierOfPower)
      + Math.min(criticalRaise + (Number(this.effects?.slots?.["dice.critical.dodge.category"]?.add) || 0), increaseLimit);
    // And a Wound Roll's alone (Bruising Wound's).
    const woundCriticalCategory = greaterDiceCategory(this.tierOfPower)
      + Math.min(criticalRaise + (Number(this.effects?.slots?.["dice.critical.wound.category"]?.add) || 0), increaseLimit);

    this.dice = {
      extra: { category: extraCategory, formula: categoryFormula(extraCategory) },
      greater: { category: greaterCategory, formula: categoryFormula(greaterCategory) },
      critical: { category: criticalCategory, formula: categoryFormula(criticalCategory) },
      // A Strike Roll's, where an effect raises those alone.
      criticalStrike: { category: strikeCriticalCategory, formula: categoryFormula(strikeCriticalCategory) },
      criticalWound: { category: woundCriticalCategory, formula: categoryFormula(woundCriticalCategory) },
      criticalDodge: { category: dodgeCriticalCategory, formula: categoryFormula(dodgeCriticalCategory) },
      maxCategoryIncrease: increaseLimit
    };
    // The Tier of Power Extra Dice of a Strike, a Dodge or a Wound Roll alone, where something raises those - a Custom Buff's
    // (custom-buffs.mjs) - with what raises them all, under the one ceiling.
    {
      const shared = Number(this.effects?.slots?.["dice.extra.category"]?.add) || 0;
      for (const [roll, key] of [["strike", "extraStrike"], ["dodge", "extraDodge"], ["wound", "extraWound"]]) {
        const own = Number(this.effects?.slots?.[`dice.extra.${roll}.category`]?.add) || 0;
        const category = Math.max(0, tierExtraDiceCategory(this.tierOfPower) + Math.min(shared + own, increaseLimit));
        this.dice[key] = { category, formula: categoryFormula(category) };
      }
    }

    // --- Critical and Botch ---
    // Both read the Base Die's Natural Result and nothing else, so they are two ends of
    // the same line: a Critical is a Natural at or above the Critical Target, a Botch is
    // one at or below the Botch Range.
    this.criticalTarget = Math.min(
      DBUCharacterData.CRITICAL_TARGET_DEFAULT,
      Math.max(DBUCharacterData.CRITICAL_TARGET_MIN,
        withEffects(this, "criticalTarget", this.criticalTarget))
    );

    // Kept below the Critical Target: with both derived, the two could otherwise be
    // made to overlap and a single Natural Result would be both at once.
    this.botchRange = Math.max(0, Math.min(this.criticalTarget - 1,
      withEffects(this, "botchRange", DBUCharacterData.BOTCH_RANGE_DEFAULT)));

    // The same line again for Combat Rolls alone. Built on the ordinary range rather
    // than beside it, so anything that widens the Botch for every roll widens this one
    // too and a Combat Roll is never the safer of the two.
    //
    // Held under the Critical Target the same way: with both derived, a single Natural
    // Result could otherwise be a Botch and a Critical at once.
    this.botchRangeCombat = Math.max(0, Math.min(this.criticalTarget - 1,
      withEffects(this, "botchRange.combat", this.botchRange)));

    // What a Botch costs depends on the kind of roll: a Skill roll loses 2 flat, every
    // other roll loses 2(bT). It was one flat constant everywhere, which is right only
    // while the Base Tier is 1 - so from Power Level 5 a botched Combat Roll was costing
    // half what it should.
    this.botch = {
      range: this.botchRange,
      skill: DBUCharacterData.BOTCH_PENALTY,
      penalty: withEffects(this, "botch.penalty",
        DBUCharacterData.BOTCH_PENALTY * this.baseTierOfPower)
    };

    // "You can only wield two Weapons at any one time" - four in Multiple Arms.
    this.weaponsWielded = withEffects(this, "weapons.wielded", 2);

    // --- Diminishing Offense and Defense ---
    // Offense only begins once the round's free attacks are used up, and each stack
    // costs 1(bT) - so it bites harder the stronger you are. Defense is a flat 1 per
    // stack, but you gain more of them per attack as your Base Tier rises.
    const freeAttacks = withEffects(this, "attacks.free", DBUCharacterData.FREE_ATTACKS_PER_ROUND) + withEffects(this, "attacks.freeMore", 0);
    const offenseStacks = Math.max(0, this.attacksThisRound - freeAttacks);

    this.diminishing = {
      offense: {
        stacks: offenseStacks,
        penalty: Math.max(0, withEffects(this, "diminishing.offense.penalty",
          offenseStacks * withEffects(this, "diminishing.offense.perStack", this.baseTierOfPower)))
      },
      defense: {
        stacks: this.diminishingDefense,
        // The Base Tier, which is what the rule names and what the function's own
        // parameter is called. It was being handed the current Tier, so a Transformation
        // made every attack aimed at you worth more stacks than it should be.
        perAttack: withEffects(this, "diminishing.defense.perAttack",
          DBUCharacterData.diminishingDefensePerAttack(this.baseTierOfPower)),
        // What an effect takes off the total - Desperate Dodge's - never below nothing.
        penalty: Math.max(0, withEffects(this, "diminishing.defense.penalty",
          Math.max(0, this.diminishingDefense - Math.max(0, withEffects(this, "diminishing.defense.reduction", 0)))))
      }
    };

    // --- Absolute Attacks ---
    // Two a Combat Round, and the count resets with the round the way the Diminishing
    // ones do. Derived as a little block rather than left as a bare number so the sheet
    // and the rule that refuses a third are reading the same thing.
    this.absoluteAttacks = {
      used: this.absoluteAttacksThisRound,
      max: DBUCharacterData.MAX_ABSOLUTE_ATTACKS_PER_ROUND,
      left: Math.max(0,
        DBUCharacterData.MAX_ABSOLUTE_ATTACKS_PER_ROUND - this.absoluteAttacksThisRound)
    };

    // --- The Steadfast Check ---
    // "Reduce the Dice Score of your Steadfast Checks by 1(WT)" is the first effect in
    // these rules to touch one, and it needed somewhere to land: the Check was rolling a
    // bare 1d10 against a bare 6, and `steadfast.target` had been sitting in the Slot
    // table with nothing reading it.
    //
    // Both halves are derived now, so a Slot written to either one is a Slot that does
    // something. The bonus is what a roll adds to its total; the target is what it has to
    // meet.
    this.steadfast = {
      // Steadfast Warrior (2): "roll your Base Die twice and take the highest result".
      die: (this.effects?.slots?.["steadfast.baseDieTwice"] === true) ? "2d10kh" : DBUCharacterData.STEADFAST_DIE,
      // Compact Muscle (2): with exactly 1 Super Stack, 1 more.
      // Flow (2): nothing that adds, only what takes off.
      bonus: (this.effects?.slots?.["steadfast.noIncrease"] === true)
        ? (this.effects.slots["steadfast.dice"]?.parts ?? []).filter(part => (part.op === "add") && (Number(part.value) < 0)).reduce((sum, part) => sum + Number(part.value), 0)
        : slot(this, "steadfast.dice") + ((this.superStack?.stacks === 1) ? slot(this, "superStack.compactSteadfast") : 0),
      // What moves the die itself - Legacy's 2.
      natural: (this.effects?.slots?.["steadfast.noIncrease"] === true) ? Math.min(0, slot(this, "steadfast.natural")) : slot(this, "steadfast.natural"),
      target: Math.max(1,
        DBUCharacterData.STEADFAST_TARGET + slot(this, "steadfast.target"))
    };

    // --- Damage Over Time ---
    // 1(bT) a stack, taken at the start of your turn. (bT), so a Transformation does not
    // make what is already burning you burn faster.
    const dotStacks = Math.max(0, this.dotStacks + slot(this, "dot"));
    const dotPerStack = withEffects(this, "dot.perStack",
      this.perBaseTier(DBUCharacterData.DOT_PER_STACK_PER_BASE_TIER));

    // Plain values rather than a getter for the total: derived data gets cloned and
    // handed to templates, and a getter is the sort of thing that survives one of those
    // and not the other.
    this.dot = {
      stacks: dotStacks,
      perStack: dotPerStack,
      total: dotStacks * dotPerStack
    };

    // --- Health Thresholds ---
    // Where the character sits is read from Life, so it follows damage and healing on
    // its own. What it costs comes from the Steadfast Checks failed at or below that
    // point; results recorded above it are ignored, since rising back up clears them.
    const current = DBUCharacterData.thresholdKey(this.life.value, this.life.thresholdMax ?? this.life.max, this.typicalMinion);
    const reached = this.thresholdsReached(current);

    // One an effect passes - Saiyan Heritage's Bruised - is passed, and no failure for it counts.
    const passes = key => this.effects?.slots?.[`steadfast.autoPass.${key}`] === true;
    // What each costs: nothing where an effect ignores that Threshold's penalties, twice where it doubles them (Construct's).
    const weight = key => ((this.effects?.slots?.[`threshold.ignore.${key}`] === true) ? 0
      : (this.effects?.slots?.[`threshold.double.${key}`] === true) ? 2 : 1);
    const failedKeys = reached.filter(key => !passes(key) && (this.thresholdChecks[key] === "fail"));
    const failures = failedKeys.reduce((sum, key) => sum + weight(key), 0);

    this.threshold = {
      key: current,
      label: DBUCharacterData.THRESHOLDS[current].label,
      // How many Thresholds below Healthy the character is.
      depth: reached.length,
      failures,
      // Which, by name - Parasite-Drained's "while they suffer the Health Threshold Penalties for that Health Threshold".
      failedKeys,
      // Each failure costs 1(bT) on every Combat Roll.
      penalty: failures * this.baseTierOfPower,
      // Thresholds reached but not yet checked. Crossing several at once auto-fails
      // all but the lowest, which is the only one still rolled for.
      pending: reached.filter(key => !passes(key) && !this.thresholdChecks[key])
    };

    // The last phase. It waits for the Thresholds, because Stress Bonus counts their
    // failures and an effect can change what one costs.
    runPhase(this, "late");

    // What a Skill actually rolls with, as opposed to the Skill Bonus itself: a bonus
    // to Stealth Rolls does not raise the Stealth Bonus on the sheet, or the number
    // another Skill is measured against. It is LATE, so it lands here rather than
    // where the Skills were built.
    //
    // The Skill Bonus is the *base* of this and not something added to it afterwards.
    // Calculation Priority puts a multiplication after every other modification to a
    // value, so a multiplication written here has to find the whole roll already
    // assembled - against a base of nothing it would double the bonuses to the roll
    // and leave the Skill Bonus, which is most of it, untouched.
    for (const [key, entry] of Object.entries(this.skills)) {
      // Gifted Student raises "the Dice Score of your Skill Checks", which is the roll
      // rather than the Skill Bonus - so it rides here and not up in the Bonus, and
      // Blinded halving Perception halves the Bonus without halving this.
      //
      // Then every Skill that uses the same Attribute Score - "all Skill Checks that use
      // your Personality Score" - outermost, as `save.all` is round the one Throw.
      const own = withEffects(this, `skill.${key}`, entry.bonus + this.giftedStudent.skillCheck, {
        parts: [
          { label: "Skill Bonus", value: entry.bonus },
          { label: "Gifted Student", value: this.giftedStudent.skillCheck }
        ]
      });
      // Every Specialty of one Skill, the Core ones and those added - Smart Buddy's "your Knowledge Skill" (`skills.family.<skill>`).
      const family = DBUCharacterData.skillFamily(key);
      entry.roll = withEffects(this, `skills.${entry.attribute}`,
        family ? withEffects(this, `skills.family.${family}`, own, { as: `skill.${key}`, wraps: true }) : own,
        { as: `skill.${key}`, wraps: true });
    }
    // Enhanced Search (1): "When making a Clairvoyance or Perception Skill Check/Clash, you may use the higher Skill Bonus
    // between the two Skills" - each rolled with the higher, since nobody chooses less.
    if ((this.effects?.slots?.["senses.higherBonus"] === true) && this.skills.clairvoyance && this.skills.perception) {
      const higher = Math.max(Number(this.skills.clairvoyance.bonus) || 0, Number(this.skills.perception.bonus) || 0);
      for (const key of ["clairvoyance", "perception"]) {
        this.skills[key].roll += Math.max(0, higher - (Number(this.skills[key].bonus) || 0));
      }
    }
    // Silent Footsteps (2): "When making a Concealment Skill Check, you may use your Stealth Skill Bonus instead. If you do,
    // reduce your Dice Score by 2" - taken where it comes to more, since nobody chooses less.
    if ((this.effects?.slots?.["concealment.byStealth"] === true) && this.skills.concealment && this.skills.stealth) {
      const instead = (Number(this.skills.stealth.bonus) || 0) - (Number(this.skills.concealment.bonus) || 0) - 2;
      if (instead > 0) this.skills.concealment.roll += instead;
    }

    this.threshold.penalty = Math.max(0,
      withEffects(this, "threshold.penalty", this.threshold.penalty));
    this.thresholdSettling = false;

    // Muscular Warrior (2): "While you are not suffering from any Health Threshold Penalties, reduce your Muscle Penalty by
    // 1(bT)" - read now the Thresholds are settled, and
    // what ignores their Penalties with them (Raging, Mindful, Determined).
    const relief = slot(this, "superStack.muscleRelief");
    if (relief && this.superStack?.musclePenalty && !this.threshold.penalty) {
      this.superStack.musclePenalty = Math.max(0, this.superStack.musclePenalty - relief);
    }

    // Steady Momentum (1): "while your Life Points are below the Bruised Health Threshold and you are not suffering from any Health
    // Threshold Penalties" - now both are known: the Soak Value raised here, its line on the hover; the Wound below.
    this.steadyMomentum = ((this.effects?.slots?.["steadyMomentum.bonus"] === true)
      && ["bruised", "injured", "critical"].includes(customBuffThresholdFor(this, this.threshold.key)) && !this.threshold.penalty) ? this.baseTierOfPower : 0;
    if (this.steadyMomentum) {
      this.soakValue += this.steadyMomentum;
      const told = this.effects.workings?.soakValue;
      if (told) {
        told.parts = [...(told.parts ?? []), { label: "Steady Momentum", value: this.steadyMomentum }];
        told.value = this.soakValue;
      }
    }

    // Stress Bonus. A Stress Test is 1d10 plus this, so it is not what the Test is
    // measured against - it is the Test, above the die. Each Steadfast failure takes 1
    // off it, Determination adds to it, and Vile Weather takes 1(WT).
    // Under Pressure (1): "Do not reduce your Stress Bonus from any Health Threshold Penalties" (`stressBonus.noThresholdPenalty`).
    // One of those Penalties, so ignored where they all are - "Ignore any Health Threshold Penalties" (Raging, Mindful...).
    const stressFailures = ((this.effects?.slots?.["stressBonus.noThresholdPenalty"] === true) || !this.threshold.penalty) ? 0 : failures;
    // Tension (an Optional Rule): -4, and +2 for each Health Threshold below.
    const tension = optionalRule("tension") ? tensionStress(this.threshold.key) : null;
    // Lent for a Transformation (Unleash Dormant Power): while it is being entered, then while one entered with it is in use.
    const lent = this.parent?.getFlag?.("dbu-ttrpg", "stressLent") ?? null;
    const lentNow = (lent && (!lent.through?.length || Array.from(this.parent.items ?? []).some(item => lent.through.includes(item.id) && item.system?.active)))
      ? (Number(lent.amount) || 0) : 0;
    this.stressBonus = withEffects(this, "stressBonus",
      (this.powerLevel + 1) - stressFailures + this.determination + (tension ?? 0) + lentNow, {
        parts: [
          { label: "Power Level + 1", value: this.powerLevel + 1 },
          { label: `${stressFailures} Steadfast failure${stressFailures === 1 ? "" : "s"}`, value: -stressFailures },
          { label: "Determination", value: this.determination },
          ...((tension === null) ? [] : [{ label: "Tension", value: tension }]),
          ...(lentNow ? [{ label: lent.source || "Lent", value: lentNow }] : [])
        ]
      });

    // Might: higher of Force / Magic Modifier.
    //
    // Its own value and nothing else's. The Wound Roll used to be built out of it,
    // which tied two terms that are not the same thing: an effect raising your Might
    // raised every Wound Roll you made, and an effect raising your Wound Rolls raised
    // what you brought to a Might Clash. They are told apart now, and Might is read by
    // the Clash category that asks for it.
    this.might = withEffects(this, "might", Math.max(atts.force.mod, atts.magic.mod), {
      parts: [{
        // Which of the two it is, since "the higher of" is the rule and the answer is
        // more use than the rule when you are looking at the number.
        label: (atts.magic.mod > atts.force.mod) ? "Magic Modifier" : "Force Modifier",
        value: Math.max(atts.force.mod, atts.magic.mod)
      }]
    });

    // Power Redefined (5): "increase your Surgency by 1/2 of your Might" (`surgency.halfMight`) - the Might known only now.
    this.recoveryHalves = slot(this, "combatRecovery.halfSurgency");
    this.recoveryQuarters = slot(this, "combatRecovery.quarterSurgency");
    if (this.effects.slots["surgency.halfMight"] === true) this.surgency += Math.floor(Math.max(0, this.might) / 2);

    // Life Points are the stated exception: Undying lets damage take them below zero,
    // and they are settled against that rather than against the general floor.
    // The least they can be: nothing, or Survivor's "negative values up to 1/4 (rounded up) of your Maximum Life Points".
    this.life.min = (this.effects.slots["life.belowZero"] === true) ? -Math.ceil(this.life.max / 4) : 0;
    if (!this.effects.slots["life.allowNegative"]) {
      this.life.value = Math.max(this.life.min, this.life.value);
    }

    // Defeated is derived, not recorded: at the least they can be - zero, or Survivor's - you are Defeated, and being
    // healed above it lifts it by itself without anything having to remember to. Undying forbids it outright, which is
    // what lets negative Life not end the fight.
    this.defeated = (this.life.value <= this.life.min) && permits(this.effects.slots, "defeat");

    // --- Combat Rolls ---
    // Only used in combat. Wound depends on the attack's Foundation, since that is
    // what decides which Attribute is the Damage Attribute.
    // Every Combat Roll picks up what was written to `combatRolls`, which is why that
    // Slot fans out to these three: an effect saying "+1(T) to your Combat Rolls" has to
    // show in the Strike on the sheet, not wait to be remembered at the table.
    // Worked out before the block, because two of its entries are the same number: a
    // Parry rolls the Strike value. Computing it inside the block would record the Strike
    // Slot's workings twice, and the second time as the Parry's base. A local rather than
    // a field - the same number under two names is one name too many.
    const combatStrike = withEffects(this, "strike", this.haste + this.awareness, {
      parts: [
        { label: "Haste", value: this.haste },
        { label: "Awareness", value: this.awareness }
      ]
    });

    // Each Foundation's Strike: the shared one, and what raises that Foundation's alone - "Physical Strike", "Energy
    // Strike", "Magic Strike".
    const strikeBy = Object.fromEntries(Object.keys(DBUCharacterData.FOUNDATIONS).map(key =>
      [key, ownFoundation(this, `strike.${key}`, combatStrike)]));

    const focused = ["energy", "magic"].find(key => this.effects?.slots?.[`focused.${key}`] === true);
    const parryStrike = ((this.effects?.slots?.["archetype.defense"] === true) && focused && (strikeBy[focused] > strikeBy.physical))
      ? { label: `${DBUCharacterData.FOUNDATIONS[focused]?.label ?? focused} Strike (Archetype Defense)`, value: strikeBy[focused] }
      : { label: "Physical Strike", value: strikeBy.physical };

    // Each Foundation's Damage Attribute: its own - Force, or Magic - but for Magic Warrior (2)'s "You may use your Magic Modifier as
    // the Damage Attribute for all Physical and Energy Attacks", taken where it is the higher (the user's: the Combat tab's Wound
    // showed Force), as the attack itself takes it (maneuvers.mjs favoredDamage).
    const woundAttribute = (key, foundation) => {
      const name = foundation.attribute;
      const own = { label: `${name.charAt(0).toUpperCase()}${name.slice(1)} Modifier`, value: atts[name].mod };
      if (!["physical", "energy"].includes(key) || (this.effects?.slots?.["magicWarrior.damage"] !== true)) return own;
      return (atts.magic.mod > own.value) ? { label: "Magic Modifier (Magic Warrior)", value: atts.magic.mod } : own;
    };
    this.combat = {
      strike: combatStrike,
      strikeBy,
      // The whole Dodge Roll. Its Defense Value component stays reachable on its own,
      // since that is the part an effect can halve.
      dodge: withEffects(this, "dodge", this.defenseValue + this.rollModifiers.dodge, {
        parts: [
          { label: "Defense Value", value: this.defenseValue },
          { label: "Dodge modifier", value: this.rollModifiers.dodge }
        ]
      }),
      // A Parry rolls the Strike value, so it takes Strike's effects and adds its own -
      // which exist for effects that only apply when Strike is rolled defensively.
      // "Use your Strike Roll (as if you rolled a Physical Attack)" - the Physical Strike. Archetype Defense (2): the Focused
      // Foundation's, Energy or Magic, where it is the higher - nobody chooses less.
      parry: withEffects(this, "parry", parryStrike.value, {
        parts: [{ label: parryStrike.label, value: parryStrike.value }]
      }),
      // The Wound Roll is the Damage Attribute the Foundation names, and that alone.
      // It used to carry Might as well, which counted the same Modifier twice for
      // anyone whose Might came from the attribute they attack with - Force for a
      // Physical or Energy attack - so every Wound Roll they made was doubled before
      // any rule said so, and the Powered Profile's "apply your Damage Attribute an
      // additional time" made it three.
      wound: Object.fromEntries(
        Object.entries(DBUCharacterData.FOUNDATIONS)
          .map(([key, foundation]) =>
            [key, ownFoundation(this, `wound.${key}`, withEffects(this, "wound", woundAttribute(key, foundation).value
              + perThreshold(this, "wound").value + (this.steadyMomentum ?? 0), {
              as: `wound.${key}`,
              parts: [...perThreshold(this, "wound").parts,
                ...(this.steadyMomentum ? [{ label: "Steady Momentum", value: this.steadyMomentum }] : []), {
                // The Damage Attribute this Foundation names, by name: a Wound Roll of
                // 7 says nothing about which Attribute it came from, and that is the
                // first thing anybody asks of it.
                label: woundAttribute(key, foundation).label,
                value: woundAttribute(key, foundation).value
              }]
            }))])
      ),
      // The Damage Attribute each Wound above holds, so an attack that names another takes this one out (chat.mjs woundBase).
      woundAttribute: Object.fromEntries(Object.entries(DBUCharacterData.FOUNDATIONS)
        .map(([key, foundation]) => [key, woundAttribute(key, foundation).value]))
    };


    /**
     * The Special Maneuvers this character's Skills have opened, and which Skill opened
     * each.
     *
     * Named rather than reduced to a list of ids, because the sheet has to be able to
     * say why a Maneuver is available - and, for one that is not, what would open it.
     *
     * This is one of the "various sources" the Special Maneuvers rule names. An effect
     * writing `allow maneuver.<id>` is another, which is why access is a question rather
     * than one Slot: both have to be able to answer it, and a `forbid` still closes it
     * either way.
     */
    // One entry for each Maneuver: several Skills may open the same one - the four Crafts, the Repair -
    // and whoever asks takes the first entry, so they are joined, open if any of them is.
    this.specialManeuvers = Object.values(Object.values(this.skills)
      .filter(skill => skill.specialManeuver)
      .reduce((by, skill) => {
        const open = skill.ranks >= DBUCharacterData.SKILL_MANEUVER_RANKS;
        const had = by[skill.specialManeuver];
        by[skill.specialManeuver] = had
          ? { ...had, skill: `${had.skill} or ${skill.label}`, ranks: Math.max(had.ranks, skill.ranks), open: had.open || open }
          : {
            maneuver: skill.specialManeuver,
            skill: skill.label,
            ranks: skill.ranks,
            // What it wants, carried beside what they have: the sentence that says a Maneuver
            // is not open yet has both numbers in it, and reaching for the constant from
            // maneuvers.mjs would have that module importing this one back.
            needs: DBUCharacterData.SKILL_MANEUVER_RANKS,
            open
          };
        return by;
      }, {}));

    // Saving Throws: tied to Attribute Score (not Modifier) per the rules. The race's
    // focused Saving Throw: "Increase the listed Saving Throw by 1(T) and reduce its Critical Target by 1."
    // A Fusion: "gains the Racial Saving Throw Bonus of all of its Races".
    const racialSaves = (this.fusionMade && (this.fusion?.races ?? []).length) ? fusionRacialSaves(this.fusion.races)
      : racialSavingThrows(this.race, this.racialSavingThrow);

    // What moves the die of every Saving Throw - Legacy's 2. Rolled with it wherever one is.
    this.saveNatural = slot(this, "saves.natural");
    this.savingThrows = Object.fromEntries(
      Object.entries(DBUCharacterData.SAVING_THROWS).map(([save, attribute]) => {
      // Or one an effect gives the bonus to as well - Warrior's Pride's Cognitive.
      const racial = racialSaves.includes(save) || (this.effects?.slots?.[`save.racial.${save}`] === true);
      // Or the higher Score of one an effect lets it be worked out from - Karmic Reflection's Morale from Magic or Force.
      const from = Object.keys(atts).filter(key => this.effects?.slots?.[`save.${save}.from.${key}`] === true)
        .reduce((best, key) => ((atts[key]?.score ?? 0) > (atts[best]?.score ?? 0)) ? key : best, attribute);
      return [save, {
        label: save.charAt(0).toUpperCase() + save.slice(1),
        racial,
        // Everything that makes up the Saving Throw goes in before the Slot, so a
        // multiplication written against it lands on the finished value - which is
        // what Calculation Priority asks. The Slot had had no reader at all.
        // Two Slots, one inside the other: the one named for this Throw, and then the
        // one that names all of them. Outermost so that a blanket halving lands on the
        // finished Throw, which is what Calculation Priority asks.
        // Its ingredients named, for its hover (the user's): the Attribute Score, and the Racial Saving Throw Bonus - 1(T), written so in
        // its hover - the race's, or what gave it.
        value: withEffects(this, "save.all",
          withEffects(this, `save.${save}`,
            atts[from].score + (racial ? this.perTier(1) : 0), { parts: [
              { label: `${from.charAt(0).toUpperCase()}${from.slice(1)} Score`, value: atts[from].score },
              ...(racial ? [{ label: racialSaves.includes(save) ? "Racial Saving Throw"
                : `${(this.effects?.slots?.[`save.racial.${save}`]?.parts ?? []).map(part => part.source).find(Boolean) ?? "Racial"} (Saving Throw)`,
                written: "+1(T)", value: this.perTier(1) }] : [])
            ] }),
          { as: `save.${save}`, wraps: true }),
        criticalTarget: racial
          ? Math.max(DBUCharacterData.CRITICAL_TARGET_MIN, this.criticalTarget - 1)
          : this.criticalTarget
      }];
    }));

  }
}
