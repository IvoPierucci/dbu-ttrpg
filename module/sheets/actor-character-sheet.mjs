const { ActorSheetV2 } = foundry.applications.sheets;
const { HandlebarsApplicationMixin } = foundry.applications.api;

import { unset } from "../deletions.mjs";
import { waitForContent } from "../content-ready.mjs";
import { answerRaceTraitQuestions, exchangeChoices, exchangeRaceTrait, exchangeable, isRaceTraitItem, raceTraitPlan, raceTraitsOwed, refreshRaceTraits, refreshTraitScripts, slotOf,
  syncRaceTraits, unansweredRaceTraits }
  from "../race-traits.mjs";
import { portalsMaxOf } from "../chat.mjs";
import { isAdversary, isCharacter, isFusion, mayBeMaster, typicalMinion } from "../actor-types.mjs";
import { fusionContext, racesOf } from "../fusion.mjs";
import { BONUS_ATTRIBUTES, TRANSFORMATION_KINDS, TRANSFORMATION_TYPE, addTransformation, aspectFile, aspectsOf, bonusesOf, bonusShown,
  adversaryOnly, combineAspects, fileOf, formTypeOf, gradeRow, inUseChanges, gradesOf, inUse, kindOf, masteryMax, racialRequirementOf, transcendedNow, racialUnmet,
  releaseStates, removeTransformation, stressOf, traitFilesFor, traitStanding, transformationFile, transformationFiles, transformationItems,
  lettersOf, awakeningCount, keepTemporary, endTemporary, isMastered, mostScalesUnearned, maxStacksOf, outsideLimitMost, groupsOf, chooseGroupTrait, ownersOf, releaseOwner, stacksOf, evolvedUnmet, masteryUnmet,
  rowChoicesOf, setRowChoice, choicesTraitItem, prerequisiteMet, groupPickerOf, heartbeatOf, heartbeatRefused, heartbeatEnter, heartbeatEnd, aspectWarnings, grandOn, grandMet }
  from "../transformations.mjs";
import { vehicleHolding } from "../vehicle-crew.mjs";
import { remotePilotedVehicle, vehicleRemoteMode } from "../vehicles.mjs";
import { ADVERSARY_CATEGORIES, adversaryExtra, adversaryExtraUsed, quickplayScores, quickplayTalentCount, thresholdLines, weakpointOutcome } from "../adversary.mjs";
import { isVillainousManeuver } from "../villainous.mjs";
import DBUCharacterData from "../data/actor-character.mjs";
import { areAllies, masterOf, minionsOf } from "../allies.mjs";
import { gravityView } from "../gravity.mjs";
import { addPlace, changeLifeforce, goTo, monthPasses, placesView, removePlace, rollAbnormal, rollAttributes, writePlace } from "../planets.mjs";
import { importCoreTalents, ownedTalents, refreshTalents, reloadCoreTalents, talentChoicesFor } from "../talents.mjs";
import { traitAside } from "../aside.mjs";
import { addCustomVillainousTrait, ownedVillainousTraits, villainousTraitFiles } from "../racial.mjs";
import { factorName, addRacialTrait, optionGroupsOf, pendingOf, bestialLimit, bestialOff, otherGroupName, otherTraitUnfit, otherTraitsInOrder, racialTraitUnfit, minionRacialUnfit, ownedOtherTraits, factorSummary, optionNameOfBlock, sharedOptionEffect, ownedRacialTraits, racialTraitKind, racialTraitLines, keywordChangesOf, maneuversOpenedBy, plainText, racialTraitRace,
  racialTraitsInOrder,
  removeRacialTrait } from "../racial.mjs";
import { reactiveFor, chosenAsItHappens, burstLimitBlock, automaticIds, STATE_CODE_TRIGGERS, stateTriggerBlocks } from "../effects/registry.mjs";
import { grantedUniques } from "../unique.mjs";
import { bubbleOf } from "../bubble.mjs";
import { getTrait, printedLines, resourceCeiling, resourceDefinitions, traitsOfKind }
  from "../effects/traits.mjs";
import { entryTip, LONG_RANGE_SQUARES, minionCaps, sizesAboveLarge } from "../maneuvers.mjs";
import { EDGES, KINDS } from "../durations.mjs";
import { COLLISION_DAMAGE, FEATURE_QUALITIES, HARDNESS_RANKS, hardnessValue } from "../features.mjs";
import { WEATHER_TIERS, weatherEffectsUpTo } from "../weather.mjs";
import { EQUIP_COST, GEAR_TAGS, GEAR_TRIGGERS, GEAR_TYPES, canTrigger, connectable,
  connectedItem, connectedTarget, encounterUseKey, equipProblem, gearItemFrom, gearOfList, heldBy, isAccessory,
  inEffect, isStored, keyItemFor, lockedBy, lockedOn, portionEffects, setGathered, tagsOf,
  craftedItemFrom, craftedReading, APPAREL_LAYERS, APPAREL_EQUIP_COST, equipPlan, onLayer, pieceSlots,
  grantDoffBonus, topLayerPiece, unequipCost, wieldProblem, WEAPON_SIZES, WEAPON_TYPES,
  MULTI_STORAGE_THROWS, throwsCopies, activeForm, flexibleCategories, variableSizes,
  remoteKinds, remotesAll, remoteCost, snacksLeft, snackKey, drawChanges, emptySheath,
  buddyLine, buddyHeader, buddyChoiceLabel, callProblem, activeBuddy, activeBuddies, buddiesAllowed, buddyActions, buddyUseKey,
  shiftProblem, rideSquares, rideFits, buddyAttribute,
  shrinkChoices, storable, tierDice, typeOf, usedThisEncounter, atCraftDC,
  apparelPenaltyPieces, categoryApplies, doffBonusFor, qualityEntries, wornAccessories, ACCESSORIES_WORN } from "../gear.mjs";
import { isIntegrated } from "../integrated.mjs";
import { skillColumns } from "../skill-blocks.mjs";
import { lightLevelOf } from "../light.mjs";
import { HIGH_ENVIRONMENTS, STANDARD_ENVIRONMENT, environmentIdOf, highEnvironment,
  qualitiesFromEffects, qualitiesOf } from "../environments.mjs";
import { closeZone, zoneOf, zoneQualitiesOf, zonesAt } from "../zones.mjs";
import { maneuverPending } from "../maneuver-options.mjs";
import { canSuffocate, difficultiesMet, heldBreath, isUnbreathable, settleBreath }
  from "../breath.mjs";
import {
  combatConditionsFor,
  marksFor,
  setCondition,
  traitActive,
  setState,
  statesFor,
  toggleCondition,
  toggleState
} from "../conditions.mjs";
import { actionsLeft, actionsWithin, convertActions, convertibleActions, isTheirTurn, newRoundFor, spendActions }
  from "../combat.mjs";
import { ACCESS_SECTIONS, DEBUG_GOD_MANEUVERS, DEBUG_MANEUVERS, debugManeuvers, instantHeld, instantTurnKey, maneuverAccessRows,
  whyNotAnotherInstant, whyNotSpecial } from "../maneuvers.mjs";
import { baseDieLine, breakdownTable, contributionLine, extraDiceLine, partLine, noteLine, floorLine, skillWorkingsTable,
         fromOutcome, workingsTable, atRollTime, saveClashBonuses } from "../breakdown.mjs";
import { fireMoment } from "../effects/moments-runtime.mjs";
import {
  checkCard,
  detonateTechnique,
  difficultyLine,
  postRide,
  requestActorUpdate,
  evaluateCheck,
  enterEncounter,
  prepareRoll,
  penaltiesGivenBack,
  rollSteadfastCheck,
  sensesAsked,
  skillNatural,
  skillMinimum,
  whyNotWilling
} from "../chat.mjs";
import {
  MANEUVER_TYPES,
  PROFILES,
  profileOpen,
  whyNotThisFoundation,
  getManeuver,
  maneuverEntry,
  maneuverKiCost,
  maneuverUsesLeft,
  recordManeuverType,
  recordManeuverUse,
  usageLimitLabel
} from "../maneuvers.mjs";
import {
  coreManeuverItems,
  definitionOf,
  delayedManeuver,
  escapeGrapple,
  fitsAsInstant,
  fitsMarvelous,
  marvelousMode,
  MARVELOUS_MODE,
  fitsOutOfSequence,
  importCoreManeuvers,
  instantActionCost,
  instantMode,
  maneuverItemFrom,
  outOfSequenceMode,
  releaseGrapple,
  useAsInstant,
  useBuddyAttack,
  useOwnedManeuver
} from "../use-maneuver.mjs";
import { buddyOnlyTechniques } from "../gear.mjs";
import { SUPER_PROFILES } from "../maneuvers.mjs";
import {
  LEVELS as LEVELS_OF_TECHNIQUES,
  ULTIMATES_PER_ENCOUNTER as ULTIMATES_PER_ENCOUNTER_CAP,
  choiceLabel as choiceLabelOf,
  featureDef as featureDefOf,
  isBuilt as isBuiltTechnique,
  isUltimate as isUltimateLevel,
  profileKiPerTier as profileKiPerTierOf,
  signatureOf as signatureOfTechnique,
  techniqueKiPerTier as techniqueKiPerTierOf,
  techniqueTP as techniqueTPOf,
  techniqueTPCharged as techniqueTPChargedOf
} from "../technique.mjs";
import { ultimatesUsed as ultimatesUsedBy, whyNotTechnique } from "../technique-use.mjs";
import { favoredTechniqueTP } from "../favored.mjs";
import { gearKitIngenuity, isConsumable } from "../gear.mjs";
import { SHEET_TYPES, changeActorType, sheetTypeLabel } from "../change-type.mjs";
import { exportCharacter, importCharacter } from "../character-file.mjs";
import { askFission, maySplit } from "../fission.mjs";
import { optionalRuleName, awakeningPointsLeft, greaterEnhancementOf, openEarnedScalingWindow, openLifeRollsWindow, openGreaterEnhancementWindow, openOptionalRulesWindow, openProfileBuyoutWindow, optionalRule,
  optionalRuleGroupsView,
  profileBuyoutSpent, staminaView } from "../optional-rules.mjs";
import {
  customBuffOption, customBuffSections, customBuffsToggled, customBuffTakesBase, customBuffTakesTier, customBuffTotal, effectThreshold, newCustomBuff
} from "../custom-buffs.mjs";
import {
  exclusiveAttributeGroups,
  raceOptions,
  raceSubraces,
  racialAttributeChoices,
  racialSavingThrowChosen,
  racialSizes,
  creationSizesOf,
  racialSkillRankCount,
  subraceName
} from "../races.mjs";

/**
 * DBU TTRPG character sheet, built on the modern ApplicationV2 / ActorSheetV2
 * API (recommended approach as of Foundry v13+, required going forward in v14+).
 */

/**
 * The Resources a character is holding, as rows for the sheet.
 *
 * Not a checklist like the Conditions and the States: nobody has a Resource until
 * something gives them one, so this lists what is held rather than everything that
 * exists. A Resource at nothing is not held either - the runtime deletes the key rather
 * than leaving a zero behind - so there is no empty row to filter out.
 *
 * Every Resource rather than the interesting one, because they are all invisible the
 * same way and each is doing something worth seeing: Power raises every Combat Roll,
 * Recovery is the Defense Value that Combat Recovery cost, Rapid Movement is the Strike
 * bonus, Arrogance is the penalty waiting for you when Superior ends.
 */
function resourceRows(system, owned = null) {
  const held = system.resources ?? {};
  const known = resourceDefinitions();
  const timed = system.timed ?? [];

  // Everything this character could have, and everything they do. A Resource you can get
  // belongs on the list at nothing - everybody has the Power Up Maneuver, so everybody
  // can hold Power, and a row that appears only once you have some cannot tell you the
  // Resource is there. That is why the two checklists above it list what you could have.
  //
  // "Could have" is holding the Trait that hands it out, whatever kind it is - a Racial Trait's, a Talent's, a Maneuver's
  // (the user's: "only the ones a Trait of yours gives access to"). A Special Maneuver's once a Skill has opened it - Holding
  // Back at 2 Ranks of Concealment. Power, everybody's through Power Up; Unfamiliar, anybody's, since an Opponent inflicts it.
  const opened = new Set((system.specialManeuvers ?? []).filter(entry => entry.open).map(entry => entry.maneuver));
  const reachable = Object.entries(known)
    .filter(([, definition]) => !definition.internal && definition.id && (definition.manual || (definition.id === "power-up")
      || ((getTrait(definition.id)?.special === true) ? opened.has(definition.id) : owned?.has(definition.id))))
    .map(([key]) => key);

  const keys = [...new Set([
    ...Object.keys(held).filter(key => (Number(held[key]?.stacks) || 0) > 0),
    ...reachable
  ])];

  return keys
    // Only the ones the rules name. The rest are this system's own bookkeeping - they
    // are held as Resources because that is what takes a clock here, and a player has
    // never been told that word for them. What each is doing is said where it happens:
    // on the roll it changes, and on the card that applied it.
    .filter(key => !known[key]?.internal)
    .map(key => {
      const resource = held[key] ?? {};
      const definition = known[key] ?? {};
      // Dragon of Light (1): its Negative Energy is Positive Energy.
      const name = ((key === "negativeenergy") && Array.from(system.parent?.items ?? []).some(item => (item.type === "racial")
        && (item.flags?.["dbu-ttrpg"]?.sourceId === "dragon-of-light"))) ? "Positive Energy"
        : ((key === "power") && (system.effects?.slots?.["power.focused"] === true)) ? "Focused Power"
        : (definition.label || (key.charAt(0).toUpperCase() + key.slice(1)));
      return {
        key,
        name,
        // Whether something of theirs gives it - offered in the Manage window - rather than only held right now.
        reachable: reachable.includes(key),
        // What gives it, said in the Manage window. Not Power's: everybody has Power Up (the user's).
        source: (definition.id === "power-up") ? "" : definition.manual ? "can be inflicted on you"
          : definition.source ? `from ${definition.source}` : "",
        stacks: Number(resource.stacks) || 0,
        // The file's ceiling wins over the one written onto the character: the file is
        // where the rule lives, and a character still carrying an older copy of it
        // should not go on being measured against that one.
        //
        // And a ceiling the file states as a value about the character - "the maximum you
        // can possess is equal to your base Tier of Power" - is worked out here, from the
        // same data the row is drawn from.
        max: resourceCeiling(definition, { system })
          || (((key === "power") && (system.effects?.slots?.["power.focused"] === true)) ? 0 : (Number(resource.max) || 0)),
        // Focused Power has no clock of the Power Up's (durations.mjs).
        // And what its own Trait only keeps track of but counts as it, on this row rather than one of its own (the owner's, 2026-12-22):
        // Divine Battle Born's doubled stacks.
        note: ((key === "power") && (system.effects?.slots?.["power.focused"] === true)) ? "" : [...clockNotes(timed, key),
          ...(system.stacksAlso?.[key] ?? []).filter(also => known[also]?.internal && (known[also].id === definition.id)
            && ((Number(held[also]?.stacks) || 0) > 0)).map(also => `+${Number(held[also].stacks)} more${
            clockNotes(timed, also).length ? ` (${clockNotes(timed, also)[0]})` : ""}`)].join(" \u00b7 "),
        tooltip: definition.source
          ? `From ${definition.source}. ${definition.description ?? ""}`.trim()
          : `${name}, held as a Resource.`
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Everything this character is carrying stacks of.
 *
 * The Resources, and the two Diminishing counters with them. Those two are not Resources
 * - they are wear a round puts on you and takes off again, and the Turn State panel goes
 * on holding the editable copy of each with what it is costing - but they stack, and
 * "what am I carrying stacks of" is one question that ought to have one answer.
 *
 * They lead the list because they are always there. A Resource appears only while it is
 * held, so a list that sorted everything together would have rows arriving and leaving
 * above ones that never move.
 */
function stackRows(system, owned = null) {
  const { offense, defense } = system.diminishing ?? {};

  return [
    {
      key: "diminishing.offense",
      name: "Diminishing Offense",
      stacks: offense?.stacks ?? 0,
      // Neither has a ceiling: you go on gathering them until the round turns over.
      max: 0,
      note: offense?.penalty ? `Strike -${offense.penalty}` : "",
      tooltip: "One stack for each Attacking Maneuver after the third this round. Each "
        + "takes 1(bT) off your Strike Rolls."
    },
    {
      key: "diminishing.defense",
      name: "Diminishing Defense",
      stacks: defense?.stacks ?? 0,
      max: 0,
      note: defense?.penalty ? `Dodge -${defense.penalty}` : "",
      tooltip: "One stack for each Attacking Maneuver aimed at you, unless you use the "
        + "Defend Maneuver. Each takes 1 off your Dodge Rolls."
    },
    // The Super Stacks are not here (the user's): a box of their own in the Turn State, its sources on hover.
    ...resourceRows(system, owned)
  ];
}

/**
 * The Traits this character carries, by the id a Trait file is keyed under.
 *
 * Which is what answers "could they get this Resource". Every kind of Item: a Maneuver by the file it came from, a Unique
 * Ability by its library entry (Body Change's Unfamiliar), a Gear Item by its own, a Racial Trait or a Talent by the
 * source it was added from. One built by hand carries none, which is right: a Trait somebody wrote themselves declares no
 * Resource.
 */
function traitsOwned(actor) {
  // A Collection has no flatMap: an Array of it does.
  return new Set(Array.from(actor.items ?? [])
    .flatMap(item => [item.system.maneuverId, item.system.unique?.libraryId, item.system.gearId,
      item.flags?.["dbu-ttrpg"]?.sourceId])
    .filter(Boolean));
}

/**
 * What this character's own Traits say, each with its name - what "a Trait that names it" is asked of (the user's): a
 * Special State only such a Trait enters, the Super Stacks only such a Trait gives. Every Item they carry, its file's
 * words where it has one, and the Advantages built into their Signature Techniques.
 */
function ownWords(actor) {
  const words = [];
  for (const item of actor.items ?? []) {
    const id = item.system?.maneuverId || item.system?.unique?.libraryId || item.system?.gearId
      || item.flags?.["dbu-ttrpg"]?.sourceId || "";
    // Duel's Super Stacks are lost in it, never given - the one everybody's Maneuver that names them.
    if (id === "duel") continue;
    const file = id ? getTrait(id) : null;
    // A Maneuver every character carries but that is not theirs to use - a Trait's own effect while that Trait is not on them (Minion
    // Coordinator's on a Majin), a Special Maneuver nothing opened - names nothing they have: left out, as the Maneuvers tab leaves it.
    if ((item.type === "maneuver") && file && ((file.fromTrait && !traitActive(actor, file.fromTrait)) || whyNotSpecial(actor, { ...file, id }))) continue;
    // A Racial Trait's effect kept as a Maneuver of its own - "3rd effect of Majin Regeneration" - is named by the Trait it
    // is an effect of (the user's: that name said nothing).
    const name = (file?.fromTrait && getTrait(file.fromTrait)?.name) || item.name;
    words.push({ name, text: [file?.text, file?.script, item.system?.text, item.system?.script]
      .filter(Boolean).join("\n") });
    for (const feature of signatureOfTechnique(item).features) {
      const def = featureDefOf(feature.id);
      if (def) words.push({ name: `${def.name} (${item.name})`, text: [def.text, def.script].filter(Boolean).join("\n") });
    }
  }
  return words;
}

/**
 * When a mark on this character lifts, in the words the clock is kept in.
 *
 * The clock can be on somebody else - Analyzed is timed by whoever Analyzed you, because
 * "until the end of YOUR next turn" is their turn - so this looks on the character first
 * and then on everybody a token on the scene belongs to. A mark whose timer is nowhere to
 * be found says nothing rather than claiming a turn it has not got: a GM who ticked it by
 * hand is the usual reason, and it is theirs to lift.
 */
function markClock(actor, key) {
  const mine = (actor.system.timed ?? []).filter(entry =>
    (entry?.kind === KINDS.CONDITION) && (entry.key === key) && !entry.on);
  if (mine.length) return clockNotes(mine, key, KINDS.CONDITION).join(" · ");

  for (const token of canvas?.tokens?.placeables ?? []) {
    const other = token.actor;
    if (!other || (other.uuid === actor.uuid)) continue;

    const theirs = (other.system.timed ?? []).filter(entry =>
      (entry?.kind === KINDS.CONDITION) && (entry.key === key) && (entry.on === actor.uuid));
    if (!theirs.length) continue;

    const when = clockNotes(theirs, key, KINDS.CONDITION).join(" · ")
      .replace(/your turn/g, `${other.name}'s turn`)
      .replace(/your next turn/g, `${other.name}'s next turn`);
    return when;
  }

  return "";
}

/**
 * When the clocks on one thing run out, counted rather than summarised.
 *
 * Each stack is put on a clock of its own where the rule gives it one - "gain a stack of
 * Power until the end of your next turn" - so stacks taken in different turns leave in
 * different turns, and the row says so: "1 at the end of your turn - 1 at the end of your
 * next turn" rather than a flat 2.
 *
 * "Your turn" means the next turn of yours that still has that edge ahead of it, which is
 * what the edges left on the entry are counting. Something with no clock at all is
 * something nothing will take away, and says nothing here rather than claiming a turn it
 * has not got - the GM put it there and the GM takes it off.
 *
 * The kind is asked for rather than assumed. This was written for Resources and what it
 * actually reads is a clock, which Conditions and States are on too - and it quietly
 * dropped every entry that was not a Resource, so the mark rows beside Charging and
 * Holding were asking when Hyped lifts and being answered about nothing at all.
 */
function clockNotes(timed, key, kind = KINDS.RESOURCE) {
  const counts = new Map();

  for (const entry of timed) {
    if ((entry?.kind !== kind) || (entry.key !== key)) continue;
    const when = entry.edge === EDGES.ENCOUNTER
      ? "when the Encounter ends"
      : `at the ${entry.edge === EDGES.START ? "start" : "end"} of your `
        + `${((entry.edges ?? 1) > 1) ? "next turn" : "turn"}`;
    counts.set(when, (counts.get(when) ?? 0) + 1);
  }

  return [...counts].map(([when, count]) => `${count} ${when}`);
}

/**
 * A Technique's Advantages and Disadvantages, as its row lists them: name, ranks and choice, with the
 * feature's summary for the tooltip.
 */
function featureLists(sig) {
  const entries = (sig.features ?? []).map(entry => {
    const def = featureDefOf(entry.id);
    const choice = choiceLabelOf(def, entry.choice);
    return {
      side: (def?.owner === "disadvantages") ? "disadvantages" : "advantages",
      label: `${def?.name ?? entry.id}${(entry.ranks > 1) ? ` ${entry.ranks}` : ""}${choice ? ` (${choice})` : ""}`,
      summary: def?.summary ?? ""
    };
  });
  return {
    advantages: entries.filter(entry => entry.side === "advantages"),
    disadvantages: entries.filter(entry => entry.side === "disadvantages")
  };
}

/** The Resource a Unique Ability's file declares, as its row shows it: how many held, and the most. */
function uniqueResource(actor, libraryId) {
  const key = String(getTrait(libraryId)?.resource ?? "").toLowerCase();
  const definition = key ? resourceDefinitions()[key] : null;
  if (!definition) return null;
  return { key, label: definition.label, stacks: Number(actor.system.resources?.[key]?.stacks) || 0,
    max: resourceCeiling(definition, actor) };
}

/**
 * A Unique Ability given by an Active Buddy, as an Item held by nobody: built from its file each time, with a
 * steady id so its once per Combat Round is counted.
 */
async function grantedUniqueItem(actor, trait) {
  const { uniqueItemFrom } = await import("../unique.mjs");
  const _id = `granted${trait.id}`.replace(/[^A-Za-z0-9]/g, "").padEnd(16, "0").slice(0, 16);
  return new Item.implementation({ ...uniqueItemFrom(trait, []), _id }, { parent: actor });
}

/** A Skill's Checks' Critical Target, where an effect moves it from the character's own - null where none does. */
function skillCriticalTarget(actor, key) {
  const shift = Number(actor.system.skills?.[key]?.criticalShift) || 0;
  if (!shift) return null;
  return Math.max(DBUCharacterData.CRITICAL_TARGET_MIN, (Number(actor.system.criticalTarget) || 10) + shift);
}

/** 1st, 2nd, 3rd, 4th ... */
function ordinal(n) {
  const tens = n % 100;
  const suffix = ((tens >= 11) && (tens <= 13)) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
  return `${n}${suffix}`;
}

/** Why an Integrated Item cannot be made Active, or "" - integrated.mjs, read without awaiting it. */
function wieldProblemOf(items, item) {
  if (item?.system?.crafted?.destroyed) return "Broken: repair it first.";
  const id = item?.system?.integratedWith ?? "";
  const apparel = id ? items.find(other => other.id === id) : null;
  if (id && !apparel?.system?.equipped) return `Only while ${apparel?.name ?? "its Apparel"} is worn.`;
  return "";
}

/**
 * Thief (3)'s 'Thief Maneuvers': "Brace, Dirty Trick, Flip, Hide, Hijack, Insult, Intuit, Search, Sense, Snatch, Terrify,
 * Treatment". Hijack is not in this system yet.
 */
const THIEF_MANEUVERS = Object.freeze(["brace", "dirty-trick", "flip", "hide", "hijack", "insult", "intuit", "search", "sense",
  "snatch", "terrify", "treatment"]);

/** The Battlefields tab's views, in the order its buttons are. */
const PLACES_SECTIONS = ["battlefield", "planets", "gravity", "dimensions"];

export default class DBUCharacterSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  /** Not drawn before the system's rules are loaded (content-ready.mjs): opened too soon, it waits for them and says so. */
  async render(options, _options) {
    await waitForContent();
    return super.render(options, _options);
  }

  static DEFAULT_OPTIONS = {
    classes: ["dbu-ttrpg", "character"],
    // Talents and Maneuvers are both Items, so the sheet accepts either being dropped
    // on it - and lets either be dragged off, a Maneuver most usefully onto the hotbar.
    dragDrop: [{ dragSelector: "[data-item-id][draggable]", dropSelector: null }],
    position: {
      width: 700,
      height: 780
    },
    window: {
      resizable: true
    },
    actions: {
      toggleInstantHeld: DBUCharacterSheet._onToggleInstantHeld,
      rollAttribute: DBUCharacterSheet._onAttributeRoll,
      dbuChangeTab: DBUCharacterSheet._onChangeTab,
      rollSkill: DBUCharacterSheet._onSkillRoll,
      toggleSpecialty: DBUCharacterSheet._onToggleSpecialty,
      rollSave: DBUCharacterSheet._onSaveRoll,
      rollMight: DBUCharacterSheet._onMightRoll,
      toggleGearText: DBUCharacterSheet._onToggleGearText,
      toggleRacialTrait: DBUCharacterSheet._onToggleRacialTrait,
      exchangeRacialTrait: DBUCharacterSheet._onExchangeRacialTrait,
      refreshRacialTraits: DBUCharacterSheet._onRefreshRacialTraits,
      pickRacialTraits: DBUCharacterSheet._onPickRacialTraits,
      setRacialOptions: DBUCharacterSheet._onSetRacialOptions,
      bestialApply: DBUCharacterSheet._onBestialApply,
      toggleTrait: DBUCharacterSheet._onToggleTrait,
      addTransformation: DBUCharacterSheet._onAddTransformation,
      removeTransformation: DBUCharacterSheet._onRemoveTransformation,
      transformationSection: DBUCharacterSheet._onTransformationSection,
      settingsSection: DBUCharacterSheet._onSettingsSection,
      placesSection: DBUCharacterSheet._onPlacesSection,
      placeAdd: DBUCharacterSheet._onPlaceAdd,
      placeGo: DBUCharacterSheet._onPlaceGo,
      placeRemove: DBUCharacterSheet._onPlaceRemove,
      placeText: DBUCharacterSheet._onPlaceText,
      planetRoll: DBUCharacterSheet._onPlanetRoll,
      planetAbnormal: DBUCharacterSheet._onPlanetAbnormal,
      planetLifeforce: DBUCharacterSheet._onPlanetLifeforce,
      monthPasses: DBUCharacterSheet._onMonthPasses,
      addOptionalRules: DBUCharacterSheet._onAddOptionalRules,
      profileBuyout: DBUCharacterSheet._onProfileBuyout,
      greaterEnhancement: DBUCharacterSheet._onGreaterEnhancement,
      earnedScaling: DBUCharacterSheet._onEarnedScaling,
      alternateLife: DBUCharacterSheet._onAlternateLife,
      keepTemporaryAwakening: DBUCharacterSheet._onKeepTemporaryAwakening,
      heartbeatTransformation: DBUCharacterSheet._onHeartbeatTransformation,
      endHeartbeat: DBUCharacterSheet._onEndHeartbeat,
      releaseTransformationOwner: DBUCharacterSheet._onReleaseTransformationOwner,
      endTemporaryAwakening: DBUCharacterSheet._onEndTemporaryAwakening,
      toggleTransformation: DBUCharacterSheet._onToggleTransformation,
      addRacialTrait: DBUCharacterSheet._onAddRacialTrait,
      addOtherTrait: DBUCharacterSheet._onAddOtherTrait,
      addVillainousTrait: DBUCharacterSheet._onAddVillainousTrait,
      toggleVillainous: DBUCharacterSheet._onToggleVillainous,
      rollInitiative: DBUCharacterSheet._onInitiativeRoll,
      useManeuver: DBUCharacterSheet._onUseManeuver,
      basicAttackInstant: DBUCharacterSheet._onBasicAttackInstant,
      signatureInstant: DBUCharacterSheet._onSignatureInstant,
      glassInstant: DBUCharacterSheet._onGlassInstant,
      burrowInstant: DBUCharacterSheet._onBurrowInstant,
      spiritInstant: DBUCharacterSheet._onSpiritInstant,
      thiefInstant: DBUCharacterSheet._onThiefInstant,
      flipInstant: DBUCharacterSheet._onFlipInstant,
      soarInstant: DBUCharacterSheet._onSoarInstant,
      roundInstant: DBUCharacterSheet._onRoundInstant,
      marvelousMagic: DBUCharacterSheet._onMarvelousMagic,
      marvelousUse: DBUCharacterSheet._onMarvelousUse,
      useAsInstant: DBUCharacterSheet._onUseAsInstant,
      heranInstant: DBUCharacterSheet._onHeranInstant,
      desperateInstant: DBUCharacterSheet._onDesperateInstant,
      desperateSupport: DBUCharacterSheet._onDesperateSupport,
      hateInstant: DBUCharacterSheet._onHateInstant,
      newTechnique: DBUCharacterSheet._onNewTechnique,
      addUniqueAbility: DBUCharacterSheet._onAddUniqueAbility,
      useGrantedUnique: DBUCharacterSheet._onUseGrantedUnique,
      stopUnique: DBUCharacterSheet._onStopUnique,
      stepResource: DBUCharacterSheet._onStepResource,
      barrierClash: DBUCharacterSheet._onBarrierClash,
      bubbleClash: DBUCharacterSheet._onBubbleClash,
      hideFromTargets: DBUCharacterSheet._onHideFromTargets,
      revealTo: DBUCharacterSheet._onRevealTo,
      cageHit: DBUCharacterSheet._onCageHit,
      recordKept: DBUCharacterSheet._onRecordKept,
      destroyMoon: DBUCharacterSheet._onDestroyMoon,
      dismissPortals: DBUCharacterSheet._onDismissPortals,
      explodeGhost: DBUCharacterSheet._onExplodeGhost,
      webStrike: DBUCharacterSheet._onWebStrike,
      spinToWin: DBUCharacterSheet._onSpinToWin,
      springTrap: DBUCharacterSheet._onSpringTrap,
      webSave: DBUCharacterSheet._onWebSave,
      ghostGone: DBUCharacterSheet._onGhostGone,
      shapeDestroyed: DBUCharacterSheet._onShapeDestroyed,
      wieldShape: DBUCharacterSheet._onWieldShape,
      unwieldShape: DBUCharacterSheet._onUnwieldShape,
      throughPortal: DBUCharacterSheet._onThroughPortal,
      releaseFinish: DBUCharacterSheet._onReleaseFinish,
      cageClash: DBUCharacterSheet._onCageClash,
      detonateTechnique: DBUCharacterSheet._onDetonateTechnique,
      deleteTechnique: DBUCharacterSheet._onDeleteTechnique,
      resetCapacity: DBUCharacterSheet._onResetCapacity,
      resetEncounter: DBUCharacterSheet._onResetEncounter,
      enterEncounter: DBUCharacterSheet._onEnterEncounter,
      convertAction: DBUCharacterSheet._onConvertAction,
      steadfastCheck: DBUCharacterSheet._onSteadfastCheck,
      importTalents: DBUCharacterSheet._onImportTalents,
      reloadTalents: DBUCharacterSheet._onReloadTalents,
      refreshTalents: DBUCharacterSheet._onRefreshTalents,
      addPerk: DBUCharacterSheet._onAddPerk,
      removePerk: DBUCharacterSheet._onRemovePerk,
      addAllies: DBUCharacterSheet._onAddAllies,
      addMinions: DBUCharacterSheet._onAddMinions,
      removeMinion: DBUCharacterSheet._onRemoveMinion,
      setMaster: DBUCharacterSheet._onSetMaster,
      clearMaster: DBUCharacterSheet._onClearMaster,
      removeAlly: DBUCharacterSheet._onRemoveAlly,
      toggleAllyName: DBUCharacterSheet._onToggleAllyName,
      pickAlly: DBUCharacterSheet._onPickAlly,
      pickMinion: DBUCharacterSheet._onPickMinion,
      pickMaster: DBUCharacterSheet._onPickMaster,
      importManeuvers: DBUCharacterSheet._onImportManeuvers,
      attackFeature: DBUCharacterSheet._onAttackFeature,
      takeCollision: DBUCharacterSheet._onTakeCollision,
      coverFeature: DBUCharacterSheet._onCoverFeature,
      toggleQuality: DBUCharacterSheet._onToggleQuality,
      closeZone: DBUCharacterSheet._onCloseZone,
      holdBreath: DBUCharacterSheet._onHoldBreath,
      grantManeuvers: DBUCharacterSheet._onGrantManeuvers,
      toggleFusionAwakening: DBUCharacterSheet._onToggleFusionAwakening,
      addGear: DBUCharacterSheet._onAddGear,
      placeGear: DBUCharacterSheet._onPlaceGear,
      detonateGear: DBUCharacterSheet._onDetonateGear,
      scatterGear: DBUCharacterSheet._onScatterGear,
      storeGear: DBUCharacterSheet._onStoreGear,
      clashGear: DBUCharacterSheet._onClashGear,
      consumeGear: DBUCharacterSheet._onConsumeGear,
      snareGear: DBUCharacterSheet._onSnareGear,
      remoteGear: DBUCharacterSheet._onRemoteGear,
      scanGear: DBUCharacterSheet._onScanGear,
      burstGear: DBUCharacterSheet._onBurstGear,
      lightGear: DBUCharacterSheet._onLightGear,
      restoreGear: DBUCharacterSheet._onRestoreGear,
      summonGear: DBUCharacterSheet._onSummonGear,
      drawGear: DBUCharacterSheet._onDrawGear,
      eatPortion: DBUCharacterSheet._onEatPortion,
      teleportGear: DBUCharacterSheet._onTeleportGear,
      equipGear: DBUCharacterSheet._onEquipGear,
      switchIntegrated: DBUCharacterSheet._onSwitchIntegrated,
      renewMajinDama: DBUCharacterSheet._onRenewMajinDama,
      layerGear: DBUCharacterSheet._onLayerGear,
      wieldGear: DBUCharacterSheet._onWieldGear,
      attuneGear: DBUCharacterSheet._onAttuneGear,
      snackGear: DBUCharacterSheet._onSnackGear,
      poisonGear: DBUCharacterSheet._onPoisonGear,
      crystalBall: DBUCharacterSheet._onCrystalBall,
      chargeGear: DBUCharacterSheet._onChargeGear,
      flexGear: DBUCharacterSheet._onFlexGear,
      resizeGear: DBUCharacterSheet._onResizeGear,
      repairGear: DBUCharacterSheet._onRepairGear,
      addApparel: DBUCharacterSheet._onAddApparel,
      addWeapon: DBUCharacterSheet._onAddWeapon,
      callBuddy: DBUCharacterSheet._onCallBuddy,
      useBuddy: DBUCharacterSheet._onUseBuddy,
      growSenzu: DBUCharacterSheet._onGrowSenzu,
      lockGear: DBUCharacterSheet._onLockGear,
      shrinkGear: DBUCharacterSheet._onShrinkGear,
      unlockGear: DBUCharacterSheet._onUnlockGear,
      endMark: DBUCharacterSheet._onEndMark,
      throwGear: DBUCharacterSheet._onThrowGear,
      armTalent: DBUCharacterSheet._onArmTalent,
      automateTrigger: DBUCharacterSheet._onAutomateTrigger,
      editItem: DBUCharacterSheet._onEditItem,
      toggleManeuver: DBUCharacterSheet._onToggleManeuver,
      maneuverTab: DBUCharacterSheet._onManeuverTab,
      addCustomBuff: DBUCharacterSheet._onAddCustomBuff,
      deleteCustomBuff: DBUCharacterSheet._onDeleteCustomBuff,
      pickManeuver: DBUCharacterSheet._onPickManeuver,
      showAllManeuvers: DBUCharacterSheet._onShowAllManeuvers,
      releaseGrapple: DBUCharacterSheet._onReleaseGrapple,
      escapeGrapple: DBUCharacterSheet._onEscapeGrapple,
      deleteItem: DBUCharacterSheet._onDeleteItem,
      toggleCombatEdit: DBUCharacterSheet._onToggleCombatEdit,
      resetTurnState: DBUCharacterSheet._onResetTurnState,
      openCombatWindow: DBUCharacterSheet._onOpenCombatWindow,
      addSpecialty: DBUCharacterSheet._onAddSpecialty,
      removeSpecialty: DBUCharacterSheet._onRemoveSpecialty,
      keepSpecialty: DBUCharacterSheet._onKeepSpecialty,
      changeSheetType: DBUCharacterSheet._onChangeSheetType,
      exportCharacter: DBUCharacterSheet._onExportCharacter,
      importCharacter: DBUCharacterSheet._onImportCharacter,
      splitCharacter: DBUCharacterSheet._onSplitCharacter,
      keepSheetType: DBUCharacterSheet._onKeepSheetType,
      closeCombatWindow: DBUCharacterSheet._onCloseCombatWindow,
      toggleDebugManeuver: DBUCharacterSheet._onToggleDebugManeuver,
      clearDebugManeuvers: DBUCharacterSheet._onClearDebugManeuvers,
      pinCombat: DBUCharacterSheet._onPinCombat,
      setThresholdCheck: DBUCharacterSheet._onSetThresholdCheck,
      toggleCondition: DBUCharacterSheet._onToggleCondition,
      toggleState: DBUCharacterSheet._onToggleState,
      stepState: DBUCharacterSheet._onStepState,
      stepCondition: DBUCharacterSheet._onStepCondition,
      useConditionAbility: DBUCharacterSheet._onUseConditionAbility,
      stepKarma: DBUCharacterSheet._onStepKarma,
      adversaryRegain: DBUCharacterSheet._onAdversaryRegain,
      addWeakpoint: DBUCharacterSheet._onAddWeakpoint,
      deleteWeakpoint: DBUCharacterSheet._onDeleteWeakpoint,
      weakpointHit: DBUCharacterSheet._onWeakpointHit,
      stepStamina: DBUCharacterSheet._onStepStamina,
      justTakeIt: DBUCharacterSheet._onJustTakeIt,
      toggleDefeated: DBUCharacterSheet._onToggleDefeated,
      geneticDonors: DBUCharacterSheet._onGeneticDonors,
      innerRoom: DBUCharacterSheet._onInnerRoom,
      travel: DBUCharacterSheet._onTravel,
      useAdventuring: DBUCharacterSheet._onUseAdventuring,
      newAdventureSession: DBUCharacterSheet._onNewAdventureSession,
      cancelAdventuringBuff: DBUCharacterSheet._onCancelAdventuringBuff,
      setHunger: DBUCharacterSheet._onSetHunger,
      stepRiches: DBUCharacterSheet._onStepRiches,
      wealthCheck: DBUCharacterSheet._onWealthCheck,
      gainTrainingBonus: DBUCharacterSheet._onGainTrainingBonus,
      endTrainingBonus: DBUCharacterSheet._onEndTrainingBonus,
      addReputation: DBUCharacterSheet._onAddReputation,
      stepReputation: DBUCharacterSheet._onStepReputation,
      renameReputation: DBUCharacterSheet._onRenameReputation,
      deleteReputation: DBUCharacterSheet._onDeleteReputation,
      editImage: DBUCharacterSheet._onEditImage,
      fuseAgain: DBUCharacterSheet._onFuseAgain,
      fuseWith: DBUCharacterSheet._onFuseWith,
      fusedTechnique: DBUCharacterSheet._onFusedTechnique,
      fusionModifiers: DBUCharacterSheet._onFusionModifiers,
      openFused: DBUCharacterSheet._onOpenFused,
      connectRemoteVehicle: DBUCharacterSheet._onConnectRemoteVehicle,
      remotePilot: DBUCharacterSheet._onRemotePilot
    },
    form: {
      submitOnChange: true
    }
  };

  static PARTS = {
    header: { template: "systems/dbu-ttrpg/templates/parts/actor-header.hbs" },
    tabs: { template: "systems/dbu-ttrpg/templates/parts/sheet-tabs.hbs" },
    main: { template: "systems/dbu-ttrpg/templates/parts/actor-main.hbs", scrollable: [""] },
    // An Adversary's own tab, in Main's place on its sheet (the user's) - one or the other is drawn (_configureRenderOptions).
    adversary: { template: "systems/dbu-ttrpg/templates/parts/actor-adversary.hbs", scrollable: [""] },
    combat: { template: "systems/dbu-ttrpg/templates/parts/actor-combat.hbs", scrollable: [""] },
    maneuvers: {
      template: "systems/dbu-ttrpg/templates/parts/actor-maneuvers.hbs",
      scrollable: [""]
    },
    customBuffs: { template: "systems/dbu-ttrpg/templates/parts/actor-custom-buffs.hbs", scrollable: [""] },
    // A Fusion's own (the user's mockup, 2026-11-16): on a Fusion's sheet only, in its Progression's place.
    fusion: { template: "systems/dbu-ttrpg/templates/parts/actor-fusion.hbs", scrollable: [""] },
    techniques: { template: "systems/dbu-ttrpg/templates/parts/actor-techniques.hbs", scrollable: [""] },
    uniqueAbilities: { template: "systems/dbu-ttrpg/templates/parts/actor-unique-abilities.hbs", scrollable: [""] },
    // The Transformations this character has (transformations.mjs) - the user's approved mockup, 2026-11-16.
    transformations: { template: "systems/dbu-ttrpg/templates/parts/actor-transformations.hbs", scrollable: [""] },
    traits: { template: "systems/dbu-ttrpg/templates/parts/actor-traits.hbs", scrollable: [""] },
    battlefields: {
      template: "systems/dbu-ttrpg/templates/parts/actor-battlefields.hbs",
      scrollable: [""]
    },
    gear: { template: "systems/dbu-ttrpg/templates/parts/actor-gear.hbs", scrollable: [""] },
    adventure: {
      template: "systems/dbu-ttrpg/templates/parts/actor-adventure.hbs",
      scrollable: [""]
    },
    progression: {
      template: "systems/dbu-ttrpg/templates/parts/actor-progression.hbs",
      scrollable: [""]
    },
    biography: {
      template: "systems/dbu-ttrpg/templates/parts/actor-biography.hbs",
      scrollable: [""]
    },
    settings: {
      template: "systems/dbu-ttrpg/templates/parts/actor-settings.hbs",
      scrollable: [""]
    }
  };

  tabGroups = { primary: "main" };

  /**
   * Whether the Combat tab's tracking values are unlocked. Deliberately not stored on
   * the Actor: it is a guard against stray clicks during play, not a character trait,
   * and it should lapse when the sheet is closed.
   */
  #combatEditMode = false;

  /**
   * Which of the Combat tab's windows is open over the sheet: the Turn State, or a list's Manage window - "turn", "states",
   * "resources", "conditions" - or none. Kept on the sheet so a re-render, which a tick in the window causes, leaves it open.
   */
  #combatWindow = null;

  /** The Escape that closes that window rather than the sheet, while one is open. */
  #combatKey = null;

  /** The added Specialty asked about before it is taken off, having Ranks - its id, or none. */
  #specialtyConfirm = null;
  /** The kind this sheet is about to be turned into, asked before it is (the Settings tab's Sheet type). */
  #typeConfirm = null;

  /** The Maneuvers tab's type tab open (the user's) - kept for this character while the world is open. */
  get #maneuverTab() {
    return DBUCharacterSheet.maneuverTabs.get(this.actor.uuid) ?? "standard";
  }

  set #maneuverTab(key) {
    DBUCharacterSheet.maneuverTabs.set(this.actor.uuid, key);
  }

  static maneuverTabs = new Map();

  /** What the Maneuvers tab's search holds, kept through a render. */
  #maneuverQuery = "";

  /** Debug's Maneuver Access: its search, section and type - kept through a render, set anew as it opens. */
  #accessQuery = "";
  #accessSection = "special";
  #accessType = "all";

  /**
   * The Maneuvers tab's search, over every Maneuver of yours and not the open tab's alone (the user's): typed into, each type with a
   * match is shown under its name - those hidden by Hide Maneuvers too - and each tab counts its matches. Emptied, the open tab again.
   */
  #applyManeuverSearch() {
    const root = this.element;
    if (!root) return;
    const query = this.#maneuverQuery.trim().toLowerCase();
    let found = 0;
    for (const pane of root.querySelectorAll("[data-maneuver-pane]")) {
      let shown = 0;
      for (const row of pane.querySelectorAll("li.maneuver")) {
        const name = String(row.querySelector("[data-maneuver-name]")?.dataset.maneuverName ?? "").toLowerCase();
        const hit = query ? name.includes(query) : !row.hasAttribute("data-manage-hidden");
        row.hidden = !hit;
        if (hit) shown++;
      }
      found += shown;
      const count = root.querySelector(`[data-maneuver-count="${pane.dataset.maneuverPane}"]`);
      if (count) count.textContent = String(shown);
      pane.hidden = query ? !shown : !pane.hasAttribute("data-maneuver-active");
      for (const title of pane.querySelectorAll("[data-maneuver-pane-title]")) title.hidden = !query;
      // What speaks of the tab alone - its note, "None of this type", "N hidden" - not while searching.
      for (const note of pane.querySelectorAll("[data-maneuver-tabonly]")) note.hidden = Boolean(query);
    }
    const none = root.querySelector("[data-maneuver-noresult]");
    if (none) none.hidden = !query || (found > 0);
  }

  /**
   * Which collapsible sections are open, by their `data-section` name.
   *
   * The template renders from this rather than deciding for itself, and that ordering
   * is the whole point. Foundry restores a `details[data-sync]` *after* it has restored
   * the scroll position, so a section that opens or closes at that moment changes the
   * height under a scroll that was already set - which is the jump. Rendering the real
   * state means nothing moves after the fact.
   *
   * It also settles the rule the sections follow: they open when the player opens them
   * and close when the player closes them. Whether anything is active does not enter
   * into it - a section flinging itself open because a Condition was ticked is the
   * same jump wearing a different hat.
   */
  // Anything not named here starts closed - States and Combat Conditions among them,
  // which is what keeps a long checklist from taking over the Combat tab. The Maneuver
  // groups default the other way, in _prepareManeuverGroups.
  #openSections = { villainousTraits: true, racialTraits: true, otherTraits: true, talents: true, transformationTraits: true };

  /** ApplicationV2 does not wire drag and drop itself; each sheet binds its own. */
  #dragDrop = this.options.dragDrop.map(config => new foundry.applications.ux.DragDrop.implementation({
    ...config,
    permissions: {
      dragstart: () => this.isEditable,
      drop: () => this.isEditable
    },
    callbacks: {
      dragstart: this._onDragStart.bind(this),
      drop: this._onDrop.bind(this)
    }
  }));

  /** Let an owned Item be dragged off the sheet, to another actor or the directory. */
  async _onDragStart(event) {
    const item = this.actor.items.get(event.currentTarget.dataset.itemId);
    if (!item) return;
    event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
  }

  /** Every kind of Item a character can be given. */
  static ACCEPTS = ["talent", "maneuver", "gear"];

  /** Accept an Item dropped onto the sheet, copying it onto this character. */
  async _onDrop(event) {
    if (!this.isEditable) return;

    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
    if (data?.type !== "Item") return;

    const item = await Item.implementation.fromDropData(data);
    if (!item) return;

    if (!DBUCharacterSheet.ACCEPTS.includes(item.type)) {
      ui.notifications.warn(
        `${item.name} cannot be given to a character. This sheet takes `
        + `${DBUCharacterSheet.ACCEPTS.join(" and ")} Items.`
      );
      return;
    }
    // Dropping an Item the character already owns is a re-order, not a second copy.
    if (this.actor.items.has(item.id)) return;
    // A Talent is taken on the Progression tab, not dropped in (the user's).
    if (item.type === "talent") {
      ui.notifications.warn(`${item.name}: Talents are taken on the Progression tab, in a Talent Addition row.`);
      return;
    }

    return this.actor.createEmbeddedDocuments("Item", [item.toObject()]);
  }

  // Laid out as a mirror: five over four, each row's names matched in length from the outside in,
  // Signature Techniques - the longest - in the middle of the top row. Where each one goes is the
  // stylesheet's (`.sheet-tabs`); the order here is the order they are placed in.
  static TABS = {
    main: { id: "main", group: "primary", label: "Main" },
    // In Main's place on an Adversary's sheet, and on no other (the user's): one of the two is on the strip (_getTabs), so
    // it breaks after its sixth as before.
    adversary: { id: "adversary", group: "primary", label: "Adversary" },
    combat: { id: "combat", group: "primary", label: "Combat" },
    // The Techniques this character built, on a tab of their own - with what they cost in
    // Technique Points.
    techniques: { id: "techniques", group: "primary", label: "Signature Techniques" },
    // The Unique Abilities, on a tab of their own beside the Techniques (the user's).
    uniqueAbilities: { id: "uniqueAbilities", group: "primary", label: "Unique Abilities" },
    // In the first row, between the Unique Abilities and the Traits (the user's): seven and seven, the strip breaking after the seventh.
    transformations: { id: "transformations", group: "primary", label: "Transformations" },
    traits: { id: "traits", group: "primary", label: "Traits" },
    // Gear, which is the rulebook's Equipment.
    gear: { id: "gear", group: "primary", label: "Gear" },
    // A Battlefield is something the whole table is standing in; the Combat tab is this
    // character's own tracking values.
    battlefields: { id: "battlefields", group: "primary", label: "Battlefields" },
    // Beside the Combat tab's values rather than inside them: four lists of rows that each open
    // to a published entry is most of a page on its own.
    maneuvers: { id: "maneuvers", group: "primary", label: "Maneuvers" },
    // What the player writes in by hand to change a value (the user's; custom-buffs.mjs) - in the second row beside the
    // Maneuvers, the strip still breaking after the sixth.
    customBuffs: { id: "customBuffs", group: "primary", label: "Custom Buffs" },
    // A Fusion's own: who it is made of and how (fusion.mjs) - on a Fusion's sheet, which has no Progression.
    fusion: { id: "fusion", group: "primary", label: "Fusion" },
    // Time outside a Combat Encounter: the Adventure rules.
    adventure: { id: "adventure", group: "primary", label: "Adventure" },
    biography: { id: "biography", group: "primary", label: "Biography" },
    progression: { id: "progression", group: "primary", label: "Progression" },
    // This character's own preferences for the sheet and its cards (the user's) - last, after everything they are about.
    settings: { id: "settings", group: "primary", label: "Settings" }
  };

  /** The character's Maneuver Items, as the plain definitions the rules speak in. */
  #ownedManeuvers() {
    return this.actor.items
      .filter(item => item.type === "maneuver")
      .map(definitionOf)
      .sort((a, b) => a.name.localeCompare(b.name));
  }


  /** The Life Points effects give for each Power Level, a Minion's from its Master among them. */
  #lifePerLevel() {
    const system = this.actor.system;
    return (Number(system.lifePerLevel) || 0) + (system.lifePerLevelAfter ?? []).reduce((sum, part) => sum + part.value, 0);
  }

  /**
   * What every value on the sheet is made of, as a table per value.
   *
   * Built here rather than in the data model because it is a description for a reader,
   * not a number anything computes with - and because two of the three things it has to
   * say are the sheet's own business: which values are worth explaining, and what a
   * Combat Roll picks up on its way to the dice.
   *
   * Keyed by the Slot the value came from, which is the same key the data model filed
   * its workings under. A value whose key is wrong shows no table rather than somebody
   * else's - workingsTable returns nothing for a key it has never heard of.
   */
  #workings() {
    const system = this.actor.system;
    const of = (key, extra = []) => workingsTable(system, key, { extra });

    const tables = {
      // Aptitudes.
      might: of("might"),
      surgency: of("surgency"),
      // Two Slots: what this character has, then what anybody else did to it. And the
      // total given outright, because the Soak Value is floored at zero once more after
      // both of them - `soakShortfall` is what that floor swallowed.
      soakValue: workingsTable(system, ["soakValue", "soakValue.external"],
        { total: system.soakValue }),
      damageReduction: of("damageReduction"),
      initiative: of("initiative"),
      haste: of("haste"),
      awareness: of("awareness"),
      defenseValue: of("defenseValue"),
      meleeRange: of("meleeRange"),
      stressBonus: of("stressBonus"),
      // Progression's (the user's, 2026-12-03): the race's, what changes it, what was gained this Encounter (not for the Maximum Life
      // Points), and its floor of 0 - the value every effect reads.
      racialLifeModifier: workingsTable(system, "racialLifeModifier", { total: system.racialLifeModifier,
        more: [{ label: "Gained this Combat Encounter (not for the Maximum Life Points)", value: Number(system.lifeModifierGained) || 0 }],
        // Said only where the sum came to less than 0 and was held there - not for a race whose modifier is 0.
        extra: [(((Number(system.effects?.workings?.racialLifeModifier?.value) || 0) + (Number(system.lifeModifierGained) || 0)) < 0)
          && (system.effects?.slots?.["racialLife.mayGoNegative"] !== true) ? "Never below 0" : ""] }),
      // And what effects give for each Power Level (the owner's, 2026-12-22): Life Points - a Minion's from its Master with them - and Ki Points.
      lifePerLevel: workingsTable(system, "life.perLevel", { bare: true, more: system.lifePerLevelAfter ?? [], total: this.#lifePerLevel() }),
      kiPerLevel: workingsTable(system, "ki.perLevel", { bare: true }),
      "life.max": of("life.max"),
      "ki.max": of("ki.max"),

      // Combat Rolls, each with what it gathers when the dice come out.
      strike: of("strike", atRollTime(system, "strike")),
      dodge: of("dodge", atRollTime(system, "dodge")),
      parry: of("parry", atRollTime(system, "strike"))
    };

    // A Wound Roll per Foundation: one Slot, three values, three tables.
    for (const key of Object.keys(DBUCharacterData.FOUNDATIONS)) {
      tables[`wound.${key}`] = of(`wound.${key}`, atRollTime(system, "wound"));
    }

    for (const key of Object.keys(system.attributes)) tables[`${key}.mod`] = of(`${key}.mod`);
    for (const key of Object.keys(system.skills)) {
      tables[`skill.${key}`] = of(`skill.${key}`);
      tables[`skill.${key}.bonus`] = of(`skill.${key}.bonus`);
    }
    for (const key of Object.keys(system.savingThrows)) tables[`save.${key}`] = of(`save.${key}`);

    return tables;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    // DocumentSheetV2 exposes the document as `document`, not `actor`. The header
    // template reads `actor.name` / `actor.img`, so expose it under that name too -
    // without this the name input renders empty and appears to wipe itself on save.
    context.actor = this.actor;
    context.system = this.actor.system;
    context.tabs = this._getTabs();
    context.customBuffs = this.#customBuffRows();
    {
      const { adventuringManeuvers, HUNGER_STAGES } = await import("../adventure.mjs");
      const hungry = Number(this.actor.system.conditions?.hunger) || 0;
      context.hungerStages = HUNGER_STAGES.map(entry => ({ ...entry, active: entry.stage === hungry }));
      // Said on the Cooking fold while it is closed - nothing, when there is no Hunger.
      context.hungerNow = hungry ? (HUNGER_STAGES[hungry]?.label ?? "") : "";
      // The sub-rules of Adventure with something to show, each a fold of its own (the user's list). One with
      // nothing in it has no fold at all (the user's ruling) - Crafting's Create, Scrap and Blueprints live
      // among the Adventuring Maneuvers and on the Gear tab.
      context.adventureSubjects = [["reputation", "Reputation"], ["training", "Training"],
        ["wealth", "Wealth"]].map(([key, label]) => ({ key, label,
        open: Boolean(this.#openSections[`adventure-${key}`]),
        // Reputation has a body of its own: the Factions and Individuals - and Training, its Bonuses.
        isReputation: key === "reputation",
        isTraining: key === "training",
        isWealth: key === "wealth" }));
      const { richesNow, statusFor } = await import("../adventure.mjs");
      const riches = richesNow(this.actor.system);
      context.wealth = { ...riches, status: statusFor(riches.total) };
      // A published Bonus shows while its mark is held - ended from the Combat tab, it is gone here too.
      context.trainingBonuses = (this.actor.system.trainingBonuses ?? [])
        .filter(bonus => !bonus.key || ((Number(this.actor.system.conditions?.[bonus.key]) || 0) > 0))
        .map(bonus => ({ ...bonus, tip: bonus.key ? (getTrait(bonus.key)?.text ?? "") : bonus.text }));
      const { reputationRows } = await import("../adventure.mjs");
      context.reputation = reputationRows(this.actor.system.reputation ?? []);
      // Each with its entry laid out as printed, and open if it was left open - the Maneuvers
      // tab's toggle, keyed `maneuver-adv-<id>`.
      const { printedLines } = await import("../effects/traits.mjs");
      context.adventuringManeuvers = adventuringManeuvers(traitsOfKind("adventuring"),
        this.actor.system.adventureUses ?? [], this.actor.system, this.#uniqueHeld()).map(entry => ({ ...entry,
        lines: printedLines(entry.text).map(line => ({ text: line, bullet: /^[*\u2022]/.test(line), gap: !line })),
        open: Boolean(this.#openSections[`maneuver-adv-${entry.id}`]) }));
    }
    context.progressionRows = this._prepareProgressionRows();
    // An Adversary's Quickplay (adversary.mjs): its switch above the table, and - on - its four picks and its 3(bT) Talents in
    // the table's place (the user's).
    context.quickplay = isAdversary(this.actor) ? this.#quickplayContext() : null;
    context.characterPerks = this.#prepareCharacterPerks();
    context.allies = this.#prepareAllies();
    // A Minion (the user's Actor type): its Master on Settings, no Karma; a Character's Minions under its Allies.
    context.isMinion = this.actor.type === "minion";
    context.minionsList = context.isMinion ? [] : this.#prepareMinions();
    context.masterEntry = context.isMinion ? this.#prepareMaster() : null;
    // Each Manage window's rows (the user's): every one there could be, ticked where on the list - only for the window open.
    context.allyPicks = (this.#combatWindow === "allies") ? this.#allyPicks(context.allies) : [];
    context.minionPicks = (this.#combatWindow === "minions") ? this.#minionPicks(context.minionsList) : [];
    context.masterPicks = (this.#combatWindow === "master") ? this.#masterPicks(context.masterEntry) : [];
    // Whom a Duplicate may be a copy of (the user's): its Master first, then every other Character and Minion by name.
    if (context.isMinion && this.actor.system.duplicate) {
      const master = masterOf(this.actor);
      context.duplicateCandidates = (game.actors?.contents ?? []).filter(other => (other.id !== this.actor.id) && isCharacter(other))
        .map(other => ({ id: other.id, name: other.name, master: other.id === master, selected: other.id === this.actor.system.duplicateOf }))
        .sort((a, b) => (Number(b.master) - Number(a.master)) || a.name.localeCompare(b.name));
    }
    // A Duplicate is a Special Minion: the box shown ticked, and left to the Duplicate box.
    context.specialMinionShown = Boolean(this.actor.system.specialMinion || this.actor.system.duplicate);
    // Growing Minions: a Minion with a Master at its Master's Power Level (dbu-ttrpg.mjs) - not set here.
    context.powerLevelFromMaster = context.isMinion && Boolean(masterOf(this.actor)) && !this.actor.getFlag?.("dbu-ttrpg", "copied");
    // Limited Control: how many Minions are theirs to have, out of a Combat Encounter and in one.
    context.minionCaps = context.isMinion ? null : { ...minionCaps(this.actor), unlimited: !Number.isFinite(minionCaps(this.actor).outside) };
    // Handlebars has no literal-array helper, so the Attribute columns are supplied
    // here. The progression table's headings and cells both read from this, so they
    // cannot drift apart.
    context.attributeColumns = Object.entries(this.actor.system.attributes).map(([key, attribute]) => ({
      key,
      abbr: DBUCharacterData.ATTRIBUTE_ABBREVIATIONS[key],
      score: attribute.score
    }));
    // Bar widths, since Handlebars cannot divide.
    context.lifePercent = DBUCharacterSheet.#percentFull(this.actor.system.life);
    // The header's Life bar (the user's design): a line where each Health Threshold begins, its name and Life Points - a typical Minion's
    // one, Injured at a quarter (thresholdKey) - the lowest of several drawn under the bar, where its name would run into the next one's.
    {
      const max = Number(this.actor.system.life?.max) || 0;
      const lines = typicalMinion(this.actor)
        ? [{ label: DBUCharacterData.THRESHOLDS.injured.label, at: Math.floor(max * DBUCharacterData.THRESHOLDS.bruised.above),
          fraction: DBUCharacterData.THRESHOLDS.bruised.above }]
        : thresholdLines(max, DBUCharacterData.THRESHOLDS);
      const lowest = Math.min(...lines.map(line => line.fraction));
      context.lifeLines = max ? lines.map(line => ({ ...line, percent: line.fraction * 100, low: (lines.length > 1) && (line.fraction === lowest) })) : [];
    }
    context.kiPercent = DBUCharacterSheet.#percentFull(this.actor.system.ki);
    // Stamina Rules (an Optional Rule): the Ki bar's lines where each Stamina Threshold begins, as the Life bar's (the owner's) - against the
    // Maximum before Ki Multiplier, drawn on the bar as it is; Dire's under it, where Exhausted's name would run into it.
    context.stamina = staminaView(this.actor);
    {
      const kiMax = Number(this.actor.system.ki?.max) || 0;
      context.kiLines = (context.stamina && kiMax) ? context.stamina.rows.map(row => ({ label: row.label, at: row.at,
        percent: Math.min(100, (row.at / kiMax) * 100) })) : [];
    }
    context.divineKiPercent = DBUCharacterSheet.#percentFull(this.actor.system.divineKi ?? {});
    // Wound is per Foundation, so the labels come from the same config the values do.
    context.woundRolls = Object.entries(DBUCharacterData.FOUNDATIONS).map(([key, foundation]) => ({
      label: foundation.label,
      value: this.actor.system.combat.wound[key],
      workings: workingsTable(this.actor.system, `wound.${key}`,
        { extra: atRollTime(this.actor.system, "wound") })
    }));

    // A Foundation's own Strike, where something raises it apart from the shared one - "Energy Strike".
    context.strikeRolls = Object.entries(DBUCharacterData.FOUNDATIONS)
      .filter(([key]) => (this.actor.system.combat.strikeBy?.[key] ?? this.actor.system.combat.strike) !== this.actor.system.combat.strike)
      .map(([key, foundation]) => ({
        label: foundation.label,
        value: this.actor.system.combat.strikeBy[key],
        workings: workingsTable(this.actor.system, `strike.${key}`, { extra: atRollTime(this.actor.system, "strike") })
      }));

    // What each value is made of, for the hover on it.
    context.workings = this.#workings();
    context.lifePerLevel = this.#lifePerLevel();

    // Attributes and Saving Throws as rows rather than as the raw objects: each needs
    // the table for its own key, and a template cannot build "agility" + ".mod".
    context.attributeCards = Object.entries(this.actor.system.attributes).map(([key, attribute]) => ({
      key,
      mod: attribute.mod,
      workings: context.workings[`${key}.mod`]
    }));

    // Each Saving Throw's box (the user's): its Check, and where a Clash of it always adds something its Clash beside it - one number
    // where they are the same. What adds only in some Clashes told under the total, never added; its Critical Target by its name.
    context.saves = Object.entries(this.actor.system.savingThrows).map(([key, save]) => {
      const { always, sometimes } = saveClashBonuses(this.actor.system, key);
      const clash = save.value + always.reduce((sum, part) => sum + part.value, 0);
      const split = clash !== save.value;
      return {
        key,
        ...save,
        clash,
        split,
        workings: workingsTable(this.actor.system, `save.${key}`, { aside: split ? [] : sometimes }) || context.workings[`save.${key}`],
        clashWorkings: split
          ? breakdownTable([partLine({ label: `${save.label} (Check)`, value: save.value }), ...always.map(partLine)], clash, { aside: sometimes })
          : ""
      };
    });

    context.combatEditMode = this.#combatEditMode;
    // "Last was Instant": the hold as the rule reads it - an Instant this Turn (maneuvers.mjs instantHeld).
    context.instantHeld = instantHeld(this.actor.system.instantPlayed);
    // Offered until it is taken. Not gated on there being a Combat in the tracker: a
    // table running an Encounter without one still has an Encounter, and this is the
    // only door to its start for them.
    context.canEnterEncounter = !this.actor.system.enteredEncounter;
    // The Settings tab's Sheet type: the ARC's, turning this sheet into another kind with everything it has.
    context.sheetType = game.user?.isGM ? {
      name: this.actor.name,
      current: sheetTypeLabel(this.actor.type),
      options: Object.entries(SHEET_TYPES).filter(([key]) => key !== this.actor.type).map(([key, label]) => ({ key, label })),
      confirm: this.#typeConfirm ? { key: this.#typeConfirm, label: sheetTypeLabel(this.#typeConfirm) } : null
    } : null;
    // What is left of each pool right now. Derived rather than stored: what is stored
    // is what has been spent, so the sheet cannot drift from what the rules allow.
    context.actionsLeft = {
      standard: actionsLeft(this.actor, "standard"),
      counter: actionsLeft(this.actor, "counter"),
      // A Standard Action that could become a Counter Action now, inside a Combat Encounter.
      convertible: Boolean(game.combat?.started) && (convertibleActions(this.actor) > 0)
    };
    context.openSections = this.#openSections;
    context.threshold = this.actor.system.threshold;

    // Combat Conditions: every one the system knows, marked with what this character
    // has, so the section is a checklist rather than a list of what is already wrong.
    context.conditions = combatConditionsFor(this.actor);
    const held = context.conditions.filter(c => c.active);
    context.anyCondition = held.length > 0;
    context.conditionSummary = held
      .map(c => (c.stacking ? `${c.name} ${c.stacks}` : c.name))
      .join(", ");
    context.conditionAbilities = this.#conditionAbilities();

    // Everything with stacks, the two Diminishing counters included. Not the Resources
    // alone, which is why it is not called that: the section is about what you are
    // carrying, and those two are carried the same way even though they are not Resources.
    context.stacks = stackRows(this.actor.system, traitsOwned(this.actor));
    // Hidden: whom from, with the attacks aimed at them since, and whom this character is Oblivious of.
    {
      const { hiddenEntries, obliviousOf, HIDDEN_ATTACKS } = await import("../hidden.mjs");
      const from = hiddenEntries(this.actor).map(entry => ({ uuid: entry.uuid, name: entry.name,
        attacks: Number(entry.attacks) || 0, of: HIDDEN_ATTACKS }));
      const of = obliviousOf(this.actor).map(other => ({ name: other.name }));
      context.hidden = { from, of, any: Boolean(from.length || of.length),
        summary: [from.length ? `Hidden from ${from.map(entry => entry.name).join(", ")}` : "",
          of.length ? `Oblivious of ${of.map(entry => entry.name).join(", ")}` : ""].filter(Boolean).join(" · ") };
    }
    // What the summary line says when the section is shut - the same shape the States and
    // the Combat Conditions use, and only what is actually there.
    const carried = context.stacks.filter(row => row.stacks > 0);
    context.anyStacks = carried.length > 0;
    context.stackSummary = carried
      .map(row => `${row.name} ${row.stacks}${row.max ? `/${row.max}` : ""}`)
      .join(", ");
    // The marks that are not Combat Conditions - Hyped, Analyzed - said beside Charging
    // and Holding, because they are the same kind of thing: something you are in the
    // middle of, with a name and an end. Each carries when it lifts, which is on whoever
    // is counting it rather than on whoever is carrying it.
    context.marks = marksFor(this.actor).map(mark => ({
      ...mark,
      note: markClock(this.actor, mark.key),
      // A mark with no clock of its own - "for an hour", say - is ended by the player.
      endable: getTrait(mark.key)?.endedByHand === true
    }));

    // "Treat all Battle Weathers as if they were 1 Weather Tier lower." Taken off the Tier
    // they feel, and a Tier reduced to 0 is a Weather whose effects they ignore - said here
    // too, beside the other things they are in the middle of.
    //
    // Read off the Slot rather than off the Brace Maneuver, so anything else that lowers a
    // Weather Tier lands in the same row without this having to hear about it.
    const weatherTiers = this.actor.system.effects?.slots?.["weather.tiers"] ?? 0;
    // Inside somebody, which is a thing you are in the middle of like Charging or Holding -
    // and the one of them that takes you out of the Initiative Order, so it is worth saying
    // where the turn state is said rather than only on a card that scrolls away.
    const inside = this.actor.system.inside;
    context.inside = inside?.targetUuid
      ? {
          name: inside.targetName,
          initiative: inside.initiative,
          note: inside.initiative
            ? `Back in the Order at Initiative ${inside.initiative}`
            : "No Initiative was recorded"
        }
      : null;

    // What Item they were turned into, and whether the second Clash landed. The Condition
    // says they are Transfigured; this says what they are, which is the thing the table
    // needs for the rest of the Encounter and which the card that named it does not keep.
    const { system } = this.actor;
    const asItem = (Number(system.resources?.anitem?.stacks) || 0) > 0;
    context.transfigured = system.transfigured?.item
      ? {
          item: system.transfigured.item,
          note: asItem
            ? "An Item outright: no Maneuvers of any kind until the Encounter ends"
            : "Transfigured, but still able to act"
        }
      : null;

    // The Light Levels, named and numbered by their own Trait files rather than by a list
    // here: the number sits beside the rule it carries, and a Level nobody wrote a file
    // for should go missing from the picker rather than be offered and do nothing.
    //
    // Filtered on the header that carries the number, which is the same test the registry
    // makes. Without it every Battlefield file was in the picker: Cover has no Light Level
    // and `Number(undefined) || 0` is 0, so it was being offered as "Cover (0)" beside
    // Normal, and picking it set the Level to 0.
    const levels = traitsOfKind("battlefields")
      .filter(trait => trait.lightLevel !== undefined)
      .map(trait => ({ value: Number(trait.lightLevel) || 0, trait }))
      .sort((a, b) => a.value - b.value);

    const standing = Number(system.battlefield?.lightLevel) || 0;

    context.lightLevels = levels.map(({ value, trait }) => ({
      value,
      label: `${trait.name} (${value > 0 ? "+" : ""}${value})`,
      chosen: value === standing
    }));

    // What the Level they are actually in is doing, in the rulebook's own words - which
    // is the one set unless something has darkened it. Blank where it does nothing.
    const inNow = lightLevelOf(system, getTrait);
    const here = levels.find(level => level.value === inNow)?.trait;
    context.lightLevel = {
      effect: here?.script ? (here.description ?? "") : "",
      // Said under the picker only while it differs from what the picker shows.
      darkened: (inNow !== standing) && here
        ? `${inNow < standing ? "Darkened" : "Brightened"}: ${here.name} (${inNow > 0 ? "+" : ""}${inNow})`
        : ""
    };

    // What Cover is worth while it is on, in numbers rather than in notation: the
    // player is deciding whether to leave a toggle on and 2(T) is not an answer to that.
    const cover = system.battlefield?.cover ?? {};
    context.cover = {
      note: cover.active
        ? `Dodge +${2 * Math.max(1, system.tierOfPower ?? 1)}, and `
          + `${2 * Math.max(0, cover.hardness ?? 0)} off the Damage you would suffer `
          + `- twice a Hardness Value of ${Math.max(0, cover.hardness ?? 0)}.`
        : ""
    };
    // The Features on the map beside them (feature-tokens.mjs): one click puts them behind it, its Hardness Rank taken.
    const { featuresBeside } = await import("../feature-tokens.mjs");
    context.coverFeatures = featuresBeside(this.actor).map(token => ({ uuid: token.uuid, name: token.name,
      rank: Number(token.actor.system.hardnessRank) || 0, resilient: (token.actor.system.qualities ?? []).includes("resilient") }));

    // Every Attacking Maneuver they own, which is what can be thrown at a Feature -
    // "Features can be targets for any Attacking Maneuver, just like Characters can."
    // Hardness, with the Value worked out for this character. The Rank is the Feature's
    // and the Value is theirs - "twice the Hardness Rank multiplied by the base Tier of
    // Power of the Character who is suffering the Collision Damage" - so a table printed
    // with the Ranks alone would be a table nobody can use without doing the sum.
    // Battle Weather, for reading. Two lists rather than one: the Tiers are what a Weather
    // is set at, and the rules are what holds whichever Weather that is.
    //
    // `context.weather` is already taken, by the Brace Maneuver's Tier reduction on the
    // Combat tab. Named apart on purpose - one is a number about this character and the
    // other is the rulebook.
    // How far off the ground, and what that means for what is below. The first three
    // ranks are layered above the Battle Environment; the fourth is stated to work
    // differently and the rules do not yet say how, so it carries its own note.
    const aloft = Number(system.battlefield?.highEnvironment) || 0;
    context.highEnvironments = HIGH_ENVIRONMENTS.map(sky => ({
      ...sky,
      chosen: sky.rank === aloft
    }));

    const sky = highEnvironment(aloft);
    context.high = {
      rank: aloft,
      name: sky?.name ?? "",
      note: sky
        ? `${sky.text}${sky.note ? ` ${sky.note}` : ""} While you are up here the Battle `
          + "Environment below does not reach you - it is still what you would land in, "
          + "and the Qualities of your Square still apply."
        : ""
    };

    // Every Battle Environment file there is, for the picker. No blank option: a
    // character is standing on something, and what they are standing on is the Standard
    // Environment unless somebody says otherwise.
    const standingOn = system.battlefield?.environment || STANDARD_ENVIRONMENT;
    context.environments = traitsOfKind("battlefields")
      .filter(trait => trait.environment === true)
      .map(trait => ({
        id: trait.id,
        name: trait.name,
        chosen: trait.id === standingOn
      }));

    // What they are in, which is the pick unless an effect has turned the Square into
    // something else for a while. The picker keeps showing the pick - that is what they
    // go back to - and says the other underneath while it lasts.
    // Not `inNow` or `standingIn`: the Light Level and the Weather have those here.
    const environmentHere = environmentIdOf(system, getTrait);
    const environmentTrait = traitsOfKind("battlefields")
      .find(trait => trait.id === environmentHere);
    context.environmentNow = {
      id: environmentHere,
      effect: environmentTrait?.description ?? "",
      turned: (environmentHere !== standingOn) ? `Now: ${environmentTrait?.name ?? environmentHere}` : ""
    };
    // The Hardness Rank of the ground, offered within the range the Environment's own
    // file allows - "Hardness Rank: 1~5 (decided by the ARC)". An Environment with no
    // range stated has no ground to hit, and the row goes away rather than offering a
    // choice the rules do not make.
    const lowest = Number(environmentTrait?.hardnessMin);
    const highest = Number(environmentTrait?.hardnessMax);
    context.ground = Number.isFinite(lowest) && Number.isFinite(highest)
      ? {
          note: `What the ground here is made of, ${environmentTrait.name} being Hardness `
            + `Rank ${lowest} to ${highest}. This is what a Ground Collision costs you, `
            + "and it is the ARC's to pick.",
          // What the Square's own Qualities leave the Rank at, where that differs from
          // the one picked. Glass is one harder and Metallic is never below three, and a
          // player looking at a Ground Collision wants the number they will take.
          shifted: (system.battlefield?.groundRank !== system.battlefield?.groundHardness)
            ? {
                rank: system.battlefield.groundRank,
                note: "What the Qualities of this Square leave the Hardness Rank at. "
                  + "This is the one a Ground Collision is worked out from."
              }
            : null,
          ranks: HARDNESS_RANKS
            .filter(hardness => (hardness.rank >= lowest) && (hardness.rank <= highest))
            .map(hardness => ({
              rank: hardness.rank,
              material: hardness.material,
              chosen: hardness.rank === (system.battlefield?.groundHardness ?? lowest)
            }))
        }
      : null;

    // The Environmental Qualities there are, each marked with whether this Square has it
    // and whether that is the player's doing. The Environment's own come with the ground:
    // shown so the player can see what they are standing in, and not tickable, because
    // untickable is what "it comes with the ground" means.
    // And the ones an effect has set burning for a while, which are not the player's to
    // untick either.
    const environmentQualities = [
      ...String(environmentTrait?.qualities ?? "").split(",").map(id => id.trim())
        .filter(Boolean),
      ...qualitiesFromEffects(system, getTrait),
      ...zoneQualitiesOf(system, getTrait).qualities
    ];
    // The zones on the map it stands in (zones.mjs): what opened each, and whoever opened it may take it off.
    context.zones = zonesAt(this.actor).map(region => {
      const owner = fromUuidSync(zoneOf(region).owner ?? "", { strict: false });
      return { uuid: region.uuid, name: region.name, owner: owner?.name ?? "", mine: game.user.isGM || Boolean(owner?.isOwner) };
    });
    // Not `held`: `_prepareContext` already has one, for the Combat Conditions this
    // character is carrying. Two `const`s of one name in one function is a SyntaxError,
    // and V8 reported it against a private method four hundred lines away.
    const squareHas = qualitiesOf(system, environmentTrait, getTrait);

    context.qualities = traitsOfKind("qualities").map(quality => ({
      id: quality.id,
      name: quality.name,
      text: quality.description || quality.name,
      active: squareHas.includes(quality.id),
      fixed: environmentQualities.includes(quality.id)
    }));
    context.qualitySummary = squareHas.length
      ? context.qualities.filter(quality => quality.active)
          .map(quality => quality.name).join(", ")
      : "None";


    // Held Breath, and whether there is still a Check to make. Only where there is nothing
    // to breathe: everywhere else the number is zero and means nothing.
    context.breath = isUnbreathable(this.actor)
      ? {
          held: heldBreath(this.actor),
          // "Unless you are Unnatural or otherwise unable to gain the Suffocating Combat
          // Condition" - which is one question, and the answer decides whether the Check
          // is offered at all.
          canRoll: !system.battlefield.breathRolled && canSuffocate(this.actor),
          note: !canSuffocate(this.actor)
            ? "Nothing to breathe, and nothing that needs to: this character cannot "
              + "Suffocate."
            : heldBreath(this.actor) > 0
              ? "One goes at the end of each Combat Round, and one each time you are "
                + "knocked through a Health Threshold. At none of them you Suffocate, and "
                + "nothing takes that off but air."
              : "No breath left. Suffocating until you leave - nothing else removes it."
        }
      : null;

    // Every Battle Weather file there is, for the picker. Filtered on the header rather
    // than on the folder: Cover and the five Light Levels are Battlefield files too.
    const standingIn = system.battlefield?.weather?.id ?? "";
    context.weathers = traitsOfKind("battlefields")
      .filter(trait => trait.weather === true)
      .map(trait => ({
        id: trait.id,
        name: trait.name,
        chosen: trait.id === standingIn
      }));

    // The Tiers, each marked if it is the one set, for the picker.
    const tierNow = Number(system.battlefield?.weather?.tier) || 1;
    const felt = Number(system.battlefield?.weather?.felt);
    const feltNow = Number.isFinite(felt) ? Math.min(felt, tierNow) : tierNow;
    context.weatherTiers = WEATHER_TIERS.map(tier => ({
      ...tier,
      chosen: tier.tier === tierNow
    }));

    // What the Weather they are standing in does, in its own words. Drawn only when they
    // are standing in one: "Clear" has nothing to say.
    const weatherTrait = standingIn
      ? traitsOfKind("battlefields").find(trait => trait.id === standingIn)
      : null;
    // Its effects as a list, the Tier they are in and the ones under it - not the ones
    // above, which are not happening to them. The one-line summary is on hover.
    context.weatherNow = {
      id: standingIn,
      effect: weatherTrait?.description ?? "",
      // The Tier they feel - lowered by Brace and Weather Resistant - is the one whose effects
      // are happening to them; at 0, none are.
      effects: weatherEffectsUpTo(weatherTrait?.text, feltNow),
      // Said beside the Tier set, when what they feel is lower.
      feltNote: (standingIn && (feltNow < tierNow))
        ? (feltNow ? `Felt at Tier ${feltNow}` : "Ignored")
        : ""
    };

    // The Gear the character has, by the list each is drawn in. The name is the Item's,
    // so a renamed one shows as renamed.
    context.gear = { basic: [], apparel: [], weapon: [], buddy: [] };
    const gearItems = this.actor.items.filter(owned => owned.type === "gear");
    context.worn = this.#wornTable(gearItems);
    for (const item of gearItems) {
      // Inside a Capsule, it is shown on the Capsule's row rather than its own - in the Inner Room, on its own, marked.
      if (isStored(gearItems, item) && !item.flags?.["dbu-ttrpg"]?.innerRoom) continue;
      const type = GEAR_TYPES[item.system.itemType] ?? GEAR_TYPES.basic;
      const held = item.system.capsule ? heldBy(gearItems, item) : null;
      // The Vehicle they Pilot from afar, if any (vehicles.mjs) - said on every device that reaches one.
      const remotePiloted = remotePilotedVehicle(this.actor);
      // A Vehicle in it, by the Capsule Quality (vehicles.mjs).
      const heldVehicle = item.system.capsule ? fromUuidSync(item.getFlag?.("dbu-ttrpg", "vehicleStored") || "") : null;
      context.gear[type.list]?.push({
        itemId: item.id,
        name: item.name,
        img: item.img,
        // Roomy Biology's Inner Room: stored there, or storable - not Integrated, not Natural Armor.
        innerRoom: item.flags?.["dbu-ttrpg"]?.innerRoom === true,
        innerRoomable: (this.actor.system.effects?.slots?.["innerRoom.store"] === true) && !item.system.integrated
          && (item.flags?.["dbu-ttrpg"]?.naturalArmor !== true)
          // Roomy Biology's Inner Room takes no Accessory; Slimy Consistency's Store does.
          && ((item.system?.itemType !== "accessory") || (this.actor.system.effects?.slots?.["slimy.store"] === true)),
        typeLabel: DBUCharacterSheet.#gearTypeLabel(item, type),
        // Built with more Qualities than its Slots: said on the row, and it works as it is.
        overSlots: DBUCharacterSheet.#overSlots(item),
        sizeLabel: item.system.size ?? "",
        // A full restore, while there is a charge left to do it with.
        restores: Boolean(item.system.restore?.full) && ((item.system.charges ?? 0) > 0),
        feeds: Boolean(item.system.restore?.feedsDefeated),
        // Who it was made for, where it names someone.
        materialized: Boolean(item.system.materialized),
        intendedName: item.system.declaresIntended
          ? (item.system.intended?.name || "nobody declared") : "",
        // Integrated: Active or Inactive in place of worn or wielded - and why it cannot be made Active, where it cannot.
        integrated: Boolean(item.system.integrated),
        active: Boolean(item.system.integrated && item.system.equipped),
        integratedBlocked: item.system.integrated && !item.system.equipped
          ? (wieldProblemOf(gearItems, item) || "") : "",
        // An Accessory, and whether it is being worn.
        accessory: isAccessory(item),
        equipped: isAccessory(item) && Boolean(item.system.equipped),
        // Locked on them, and so not theirs to take off; or not yet, and theirs to put on
        // somebody. A Key, to unlock one.
        lockedOn: lockedOn(item),
        lockable: Boolean(item.system.lock?.locks) && !item.system.equipped,
        unlocks: Boolean(item.system.keyFor),
        // Shrinks them while worn: to what, where they are now.
        shrinks: isAccessory(item) && Boolean(item.system.equipped)
          && ((item.system.shrink?.to ?? []).length > 0),
        shrunkTo: DBUCharacterData.SIZES[item.system.shrink?.now]?.label ?? "",
        // Tied to a Character: who, and Teleport once there is someone.
        assignedName: item.system.assignsCharacter ? (item.system.assigned?.name || "") : "",
        assigns: Boolean(item.system.assignsCharacter),
        teleports: Boolean(item.system.teleports) && Boolean(item.system.assigned?.uuid),
        // The portions left, a button each.
        portions: (item.system.portions ?? []).filter(portion => portion.count > 0)
          .map(portion => ({ key: portion.key, label: portion.label, count: portion.count })),
        // One of a set: which, of how many, and - on the first of a gathered set - Summon.
        setLabel: item.system.set?.size ? `${item.system.set.number} of ${item.system.set.size}` : "",
        summons: Boolean(item.system.set?.size) && (item.system.set.number === 1)
          && setGathered(gearItems, item),
        tags: (item.system.tags ?? []).map(tag => GEAR_TAGS[tag]?.label ?? tag),
        // An Item that goes off: whether it is out, and what can be done with it now.
        explosive: Boolean(item.system.detonation?.profile),
        placed: Boolean(item.system.placed),
        triggerLabel: GEAR_TRIGGERS[item.system.trigger]?.label ?? "",
        countdown: (item.system.trigger === "timed") && item.system.placed
          ? item.system.countdown : null,
        // Set off by hand from the row, unless it is on a timer that has not run out.
        canDetonate: Boolean(item.system.placed) && (GEAR_TRIGGERS[item.system.trigger]?.row
          || (item.system.countdown === 0)),
        // An Item left on the ground for whoever moves through it.
        scatters: Boolean(item.system.hazard?.dice),
        // An Item thrown to Clash with whoever it catches.
        clashes: Boolean((item.system.clash?.save || item.system.clash?.roll)
          && item.system.clash?.condition),
        // An Item thrown to catch someone.
        snares: Boolean(item.system.snare?.condition),
        // A Light Source, and whether it is lit.
        lights: Boolean(item.system.lightMark),
        lit: Boolean(item.system.lit),
        // An Item thrown to burst over an area.
        bursts: Boolean(item.system.areaMark?.condition),
        // An Item that scans someone.
        // An Accessory's only while it is worn - the Scouter's.
        scans: Boolean(item.system.scan?.skill) && inEffect(item),
        // What a Power Up nearby destroys it at, where something does.
        breaksAt: Number(item.system.scan?.breaksAt) || 0,
        // A Remote Control, what it is connected to, and whether that can be set off now.
        // A Controller Weapon attuned to Vehicles reaches no Item: that is the row's Vehicle buttons.
        remote: remoteKinds(item, getTrait).filter(kind => kind !== "vehicle").length > 0,
        // And the Vehicles it reaches from afar (vehicles.mjs): one connected - the Remote Control's, a Controller Weapon's - or any
        // of theirs - a Support Buddy's, a Controller Weapon's at 2 Slots; the one they Pilot from afar now, if any.
        ...((mode => (mode ? {
          vehicleRemote: mode,
          vehicleRemoteOne: mode === "one",
          remoteVehicle: (mode === "one") ? (fromUuidSync(item.getFlag?.("dbu-ttrpg", "remoteVehicle") || "")?.name ?? "") : "",
          remotePilotingName: remotePiloted?.name ?? ""
        } : {}))(vehicleRemoteMode(item, remoteKinds(item, getTrait), remotesAll(item, getTrait)))),
        connectedName: remotesAll(item, getTrait)
          ? `every ${remoteKinds(item, getTrait).map(kind => getTrait(kind)?.name ?? kind).join(", ")}`
          : DBUCharacterSheet.#connectedName(item, gearItems),
        // A Controller Weapon attuned to one Item, not yet told which.
        attunes: (item.system.crafted?.kind === "weapon") && remoteKinds(item, getTrait).filter(kind => kind !== "vehicle").length > 0
          && !remotesAll(item, getTrait),
        canTrigger: remotesAll(item, getTrait)
          ? connectable(gearItems, item, getTrait).some(each => canTrigger(each))
          : canTrigger(connectedTarget(item, gearItems, game.actors?.contents)?.item),
        // Charges it was made with, and how many are left.
        chargesLabel: (item.system.chargesDice || item.system.storesDrain
          || item.system.chargesPerBaseTier)
          ? (item.system.chargesLabel || "charges") : "",
        // A Crystal Ball, for one without Second Sight of their own: the Use Magic Check to see through it.
        crystalBall: (item.system.gearId === "crystal-ball")
          && !this.actor.items.some(each => each.system?.unique?.libraryId === "second-sight"),
        // A Poison Vial with a Drop left, and a Weapon to put it on.
        poisons: (item.system.gearId === "poison-vial") && ((item.system.charges ?? 0) > 0)
          && gearItems.some(other => other.system?.crafted?.kind === "weapon"),
        // A Weapon a Drop is on.
        poisoned: Boolean(item.system.crafted?.poisoned),
        // Ki stored in it, to draw back out.
        draws: Boolean(item.system.storesDrain) && ((item.system.charges ?? 0) > 0),
        // A charge spent for an effect said on the card - the Sake Bottle's Drink.
        spendsCharge: Boolean(item.system.chargeUseNote) && ((item.system.charges ?? 0) > 0),
        chargeUseLabel: item.system.chargeUseLabel || "Use",
        charges: item.system.charges ?? 0,
        // An Item used up to take Conditions off, and whether it has been this Encounter.
        consumable: ((item.system.removes ?? []).length > 0) || Boolean(item.system.heal?.dice)
          || Boolean(item.system.heal?.full) || Boolean(item.system.consumeNote)
          || Boolean(item.system.gamble?.save),
        usedUp: Boolean(item.system.oncePerEncounter) && usedThisEncounter(this.actor, item),
        // A Capsule, and what it holds.
        capsule: Boolean(item.system.capsule),
        heldId: held?.id ?? "",
        heldName: held?.name ?? heldVehicle?.name ?? "",
        heldVehicle: Boolean(heldVehicle),
        // A piece of Apparel: the Layer it is worn on, or the three it could go on - each
        // closed while another piece is on it, and saying which.
        ...((item.system.crafted?.kind === "apparel") ? this.#layerRow(gearItems, item) : {}),
        // A Weapon: in hand or not, and what is left of it.
        ...((item.system.crafted?.kind === "weapon") ? this.#weaponRow(gearItems, item) : {}),
        // A Buddy: Active or not, what was chosen for it, and why it cannot be called.
        ...((item.system.itemType === "buddy") ? this.#buddyRow(gearItems, item) : {})
      });
    }
    // Worn Apparel first, top down, and Weapons in hand first, then the rest - each list by
    // name otherwise.
    const worn = row => ((row.wielded || row.active) ? 0 : ["top", "middle", "bottom"].indexOf(row.layer ?? ""));
    for (const list of Object.values(context.gear)) {
      list.sort((a, b) => ((worn(a) < 0) - (worn(b) < 0)) || (worn(a) - worn(b))
        || a.name.localeCompare(b.name));
    }

    // Neko Majin-Dama (5): none Integrated - a new one for 2 Karma Points, with the ARC's permission.
    context.majinDamaRenew = (await import("../majin-dama.mjs")).renewOpen(this.actor);

    context.collisionDamage = COLLISION_DAMAGE;
    context.baseTierOfPower = system.baseTierOfPower ?? 1;
    context.hardnessRanks = HARDNESS_RANKS.map(hardness => ({
      rank: hardness.rank,
      text: hardness.text,
      material: hardness.material,
      value: hardnessValue(hardness.rank, context.baseTierOfPower),
      // Which one the Cover picker opens on. The same list serves both, because a Rank is
      // a Rank whether you are behind it or walking into it.
      behind: hardness.rank === (system.battlefield?.cover?.rank ?? 0)
    }));

    // The Feature Qualities, for reading. Flattened here rather than reached into from
    // the page, because a template cannot ask whether a key exists without one.
    context.featureQualities = FEATURE_QUALITIES.map(quality => ({
      name: quality.name,
      text: quality.text,
      note: quality.note ?? "",
      onCollision: Boolean(quality.collision)
    }));

    context.featureAttacks = this.#ownedManeuvers()
      .filter(maneuver => maneuver.attacking)
      .map(maneuver => ({ itemId: maneuver.itemId, name: maneuver.name }));

    context.weather = weatherTiers
      ? {
          tiers: weatherTiers,
          // The template pluralises off this rather than off the number, the way the
          // Charging row does.
          one: weatherTiers === 1,
          note: `Battle Weathers count ${weatherTiers} Tier`
            + `${weatherTiers === 1 ? "" : "s"} lower for you. A Tier reduced to 0 is a `
            + "Battle Weather whose effects you ignore."
        }
      : null;

    context.grapple = this.#grapple();
    const allStates = statesFor(this.actor);
    // The States entered when the story calls for it, and the Special States only an effect gives - apart.
    context.states = allStates.filter(s => !s.special);
    context.specialStates = allStates.filter(s => s.special);
    const entered = allStates.filter(s => s.active);
    context.anyState = entered.length > 0;
    context.stateSummary = entered
      .map(s => (s.levelled ? `${s.name} ${s.level}` : s.name))
      .join(", ");

    context.karmaMax = DBUCharacterData.KARMA_MAX;
    context.alignments = [2, 1, 0, -1, -2].map(value => ({ value, ...DBUCharacterData.ALIGNMENTS[value],
      chosen: (this.document.system.alignment ?? 0) === value }));
    context.alignmentNow = DBUCharacterData.ALIGNMENTS[this.document.system.alignment ?? 0];
    context.hasRace = Boolean(this.actor.system.race);

    // What is being charged, if anything. Named rather than shown as an id, since the
    // point of saying it is that the reader knows which attack is waiting.
    // What is being held back by the Triggered Maneuver, if anything. Said on the sheet
    // because the trigger is in the player's own words and nothing watches for it - the
    // table has to be able to read what they are waiting on.
    context.delayed = delayedManeuver(this.actor);

    const charging = this.actor.system.charging;
    context.charging = charging?.maneuverId
      ? {
          name: `${this.actor.items.get(charging.maneuverId)?.name ?? "an Attacking Maneuver"}${
            getTrait(charging.mark ?? "")?.chargeMark ? ` (${getTrait(charging.mark).chargeMark})` : ""}`,
          profile: PROFILES[charging.profile]?.label ?? "",
          charges: charging.charges,
          one: charging.charges === 1
        }
      : null;
    // Only what the character actually holds; a talent whose definition is missing is
    // dropped rather than shown as a blank row.
    // Armed per **effect**, not per Talent. A Talent carrying two triggered effects
    // could not have them armed or spent separately before, because both the armed list
    // and the use counters were keyed on the Talent itself.
    const triggered = reactiveFor(this.actor);
    const { talentCategoryOf } = await import("../talent-categories.mjs");
    context.talents = ownedTalents(this.actor).map(item => ({
      item,
      // Its Talent Category - a Racial Talent's race beside it.
      category: (cat => cat ? (cat.raceLabel ? `${cat.label} \u00b7 ${cat.raceLabel}` : cat.label) : "")(talentCategoryOf(item)),
      // Unfolded to its text as printed, as a Racial Trait is (the user's: the text was nowhere to be seen).
      open: Boolean(this.#openSections[`trait-${item.id}`]),
      // What is still to choose on it, marked, as a Racial Trait's (the user's, 2026-12-03).
      ...this.#pendingOf(item, racialTraitLines(item, this.#liveOf(item, triggered))),
      // What its `choose:` was answered with - Elementalist's Elemental Profile.
      chosenLines: [...(item.system.chosen ?? []).filter(entry => entry.key !== "option").map(entry => entry.label).filter(Boolean),
        // Dynamic Hype's: the Option in use.
        ...[item.flags?.["dbu-ttrpg"]?.primaryOption, item.flags?.["dbu-ttrpg"]?.askedOption, item.flags?.["dbu-ttrpg"]?.secondOption].filter(Boolean)
          .map(id => `In use: ${(item.system.chosen ?? []).find(entry => (entry.key === "option") && (entry.value === id))?.label ?? id}`)],
      // Genetic Catalogue (1): its Donors, picked here.
      donors: (item.flags?.["dbu-ttrpg"]?.sourceId === "genetic-catalogue")
        ? { names: (item.flags?.["dbu-ttrpg"]?.donors ?? []).map(id => game.actors?.get(id)?.name).filter(Boolean).join(", ") || "none yet" }
        : null,
      // Triggered or Automatic, as a Racial Trait's (the user's) - Arming it beforehand is gone.
      triggered: this.#toggleButtons(item, triggered)
    }));
    context.racialTraits = this.#racialTraitChoices(triggered);
    context.stateTriggers = this.#stateTriggers();
    // The Settings tab's two views, chosen at its top as the Transformations tab's sections are (the owner's, 2026-12-20): its settings,
    // and the Optional Rules in play in this world - a collapsible list a group.
    context.settingsSection = { settings: this.#settingsSection !== "optional", optional: this.#settingsSection === "optional" };
    // The Battlefields tab's views, chosen at its top the same way (the owner's, 2026-12-22): planets.mjs, gravity.mjs.
    context.placesSection = Object.fromEntries(PLACES_SECTIONS.map(key => [key, this.#placesSection === key]));
    context.places = placesView(game.user.isGM, key => Boolean(this.#openSections[key]));
    context.gravity = gravityView(this.actor);
    context.maySplit = maySplit(this.actor);
    context.optionalRuleGroups = optionalRuleGroupsView().map(group => ({ ...group, open: this.#openSections[`optional-${group.key}`] ?? true }));
    // Skill Specialties: Craft's and Knowledge's, the Core ones and this character's own (the user's).
    context.specialties = this.#specialtyGroups();
    // Evolution, Bestial and Monstrous Traits: the same rows, in a list of their own (the user's).
    context.otherTraits = this.#racialTraitChoices(triggered, ownedOtherTraits(this.actor));
    // The Transformations tab (transformations.mjs).
    context.transformationsTab = this.#transformationsTab(triggered);
    // An Adversary's Villainous Traits: the same rows, a list of their own above the Racial Traits and on the Adversary tab
    // (the user's) - each switched on and off, one of the ARC's own said as such.
    context.villainousTraits = isAdversary(this.actor) ? this.#racialTraitChoices(triggered, ownedVillainousTraits(this.actor))
      .map(entry => ({ ...entry, off: Boolean(entry.item.flags?.["dbu-ttrpg"]?.villainousOff),
        custom: Boolean(entry.item.flags?.["dbu-ttrpg"]?.villainousCustom) })) : [];
    context.villainousOf = { have: context.villainousTraits.length, allowed: Number(this.actor.system.adversaryGains?.traits) || 0 };
    // How many in each list still wait on a choice - said on its heading (the user's, 2026-12-03).
    context.pendingCounts = Object.fromEntries(["racialTraits", "otherTraits", "talents", "villainousTraits"]
      .map(key => [key, (context[key] ?? []).filter(entry => entry.pending).length]));
    context.villainousOf.over = context.villainousOf.have > context.villainousOf.allowed;
    context.isGM = game.user.isGM;
    // Debug's Maneuver Access (the user's, 2026-11-16, in place of its God Maneuvers): every Special and God Maneuver - Villainous on
    // an Adversary's sheet - ticked where Debug opens it, locked where something else does. Its sections and types, and the search
    // that ignores them, worked on the page (#wireManeuverAccess).
    if (this.#combatWindow === "maneuverAccess") {
      context.maneuverAccess = {
        rows: maneuverAccessRows(this.actor),
        sections: Object.entries(ACCESS_SECTIONS).filter(([key]) => (key !== "villainous") || isAdversary(this.actor))
          .map(([key, label]) => ({ key, label })),
        types: Object.entries(MANEUVER_TYPES).map(([key, type]) => ({ key, label: type.label }))
      };
    }

    // The header's Capacity bar (the user's): full as the Round starts, emptied by what is spent - as Ki's is.
    const { capacity } = this.actor.system;
    context.capacityPercent = DBUCharacterSheet.#percentFull({
      value: (Number(capacity.max) || 0) - (Number(capacity.spent) || 0),
      max: capacity.max
    });
    context.skillGroups = this._prepareSkillGroups(context.workings);
    // The Main tab's blocks (the user's, 2026-11-15): in the Attributes' order, Craft's and Knowledge's folded while alike, the Ranks
    // as pips up to the cap, each block with its Attribute's Modifier (skill-blocks.mjs). The Adversary tab keeps the groups.
    context.skillColumns = skillColumns(context.skillGroups, this.actor.system.skillRankCap,
      Object.fromEntries(Object.entries(this.actor.system.attributes).map(([key, attribute]) => [key, attribute.mod])));
    // An Adversary's own tab (adversary.mjs): its Category and what the Adversary Table gives for it, and Main's Attributes and
    // Skills with the boxes it writes into.
    context.isAdversary = isAdversary(this.actor);
    // A Fusion's tab (fusion.mjs): who it is made of, its Method and Modifiers, its power, its Technique Points.
    context.isFusion = isFusion(this.actor);
    context.fusion = context.isFusion ? fusionContext(this.actor, {
      actorAt: uuid => (uuid ? fromUuidSync(uuid) : null),
      raceName: id => raceOptions().find(option => option.value === id)?.label ?? "",
      subraceName,
      sizeLabel: key => DBUCharacterData.SIZES[key]?.label ?? key,
      alignments: DBUCharacterData.ALIGNMENTS,
      trait: id => getTrait(id)
    }) : null;
    // Its Awakenings, each ticked to have it for this Fusion (transformations.mjs fusionLeftOut), and the Limit used.
    if (context.fusion) {
      const limit = awakeningCount(this.actor);
      const list = transformationItems(this.actor).filter(item => kindOf(fileOf(item)) === "awakening")
        .map(item => ({ id: item.id, name: item.name, subtype: String(fileOf(item)?.subtype ?? "").replace(/^./, letter => letter.toUpperCase()),
          stacks: Number(item.system?.stacks) || 0, off: Boolean(item.flags?.["dbu-ttrpg"]?.fusionOff) }));
      // Awakening Points (a Variant Rule): the Fusion's, out of its own Limit (awakeningPointsLeft). Without Limit: no Limit said at all.
      const unlimited = optionalRule("withoutLimit");
      const points = (optionalRule("awakeningPoints") && !unlimited) ? awakeningPointsLeft(limit) : null;
      context.fusion.awakenings = { ...context.fusion.awakenings, list, lesserUsed: limit.lesser, greaterUsed: limit.greater, unlimited,
        ...((points === null) ? {} : { points: { left: points } }),
        over: !unlimited && ((points === null) ? ((limit.lesser > context.fusion.awakenings.lesser) || (limit.greater > context.fusion.awakenings.greater)) : (points < 0)) };
    }
    if (context.isAdversary) context.adversary = this.#adversaryContext(context);
    // A tab for each type, the last one opened kept (the user's); what Manage hid left off, counted.
    {
      const hidden = new Set(this.actor.getFlag?.("dbu-ttrpg", "hiddenManeuvers") ?? []);
      const groups = this._prepareManeuverGroups();
      // A choice of its own not made yet (maneuver-options.mjs): marked on its row, and over the tabs (the user's, 2026-12-19).
      const pendingOf = itemId => {
        const waiting = maneuverPending(this.actor.items.get(itemId));
        return waiting.length ? { label: (waiting.length === 1) ? "Pick one" : `Pick ${waiting.length}`,
          tip: `Not chosen yet: ${waiting.map(row => row.label).join(", ")} - the pencil opens its Options` } : null;
      };
      const active = groups.some(group => group.key === this.#maneuverTab) ? this.#maneuverTab : (groups[0]?.key ?? "standard");
      context.maneuverGroups = groups.map(group => {
        const maneuvers = group.maneuvers.map(maneuver => ({ ...maneuver, img: this.actor.items.get(maneuver.itemId)?.img ?? "",
          noUsesLeft: Boolean(maneuver.usageLabel) && (Number(maneuver.usesLeft) <= 0), pending: pendingOf(maneuver.itemId) }));
        const shown = maneuvers.filter(maneuver => !hidden.has(maneuver.itemId));
        // Every one drawn - those hidden by Hide Maneuvers marked, and shown only to a search, which reaches all of yours (the user's).
        return { ...group, active: group.key === active, all: maneuvers, count: shown.length, hidden: maneuvers.length - shown.length,
          maneuvers: maneuvers.map(maneuver => ({ ...maneuver, manageHidden: hidden.has(maneuver.itemId) })) };
      });
      // Waiting on a choice: over the tabs, whichever type is open and hidden by Manage or not (the user's, 2026-12-19) - each once.
      context.pendingManeuvers = [...new Map(context.maneuverGroups.flatMap(group => group.all).filter(maneuver => maneuver.pending)
        .map(maneuver => [maneuver.itemId, maneuver])).values()];
      const current = context.maneuverGroups.find(group => group.active);
      context.maneuverManage = { label: current?.label ?? "", picks: (current?.all ?? []).map(maneuver => ({ itemId: maneuver.itemId,
        name: maneuver.name, img: maneuver.img, shown: !hidden.has(maneuver.itemId) })), outOfSequence: outOfSequenceMode(this.actor),
        instant: instantMode(this.actor) };
    }
    context.techniques = this._prepareTechniques();
    context.uniqueAbilities = await this.#prepareUniqueAbilities(context.techniques);
    // Progression's one-row table (the user's): the Technique Points left once the Unique Abilities and the Signature
    // Techniques are paid for, and every one Progression has given. Below nothing is said, as overspending is - red.
    {
      const total = Number(this.actor.system.techniquePoints) || 0;
      const spent = context.uniqueAbilities?.together ?? 0;
      // An Adversary's are never overspent: "have an unlimited number of Technique Points".
      context.tpSummary = { total, spent, left: total - spent, over: (spent > total) && !isAdversary(this.actor),
        unique: context.uniqueAbilities?.spent ?? 0, techniques: context.techniques?.spent ?? 0, profiles: profileBuyoutSpent(this.actor),
        // Technique Dedication (3)'s, in the total.
        favored: (this.actor.system.effects?.slots?.["favoredTechnique.techniquePoints"] === true) ? favoredTechniqueTP(this.actor) : 0 };
    }
    // Delayed's Imminent on this character: a mark, not a Combat Condition.
    context.imminent = this.actor.getFlag("dbu-ttrpg", "imminent") ?? [];
    this.#prepareCombatTab(context);
    context.racialSkillRanks = this._prepareRacialSkillRanks();
    context.racialSkillBenefit = this.#racialSkillBenefit();
    context.racialAttributeChoices = this._prepareRacialAttributeChoices();
    const { race, subrace } = this.actor.system;
    // The Aliens' "Saving Throw: Any (select one)".
    context.racialSavingThrow = racialSavingThrowChosen(race) ? Object.keys(DBUCharacterData.SAVING_THROWS).map(key => ({
      value: key, label: key.charAt(0).toUpperCase() + key.slice(1), selected: key === this.actor.system.racialSavingThrow })) : null;
    // The Secondary Racial Traits picked here (race-traits.mjs): the Majins' 4, a Minion's 2 of its Secondary and Subrace Traits.
    context.racialPicks = (plan => (plan && plan.pool.length) ? { label: plan.minion ? "Racial Traits (Minion)" : "Secondary Racial Traits",
      choose: plan.choose, names: plan.picked.map(id => getTrait(id)?.name ?? id).join(", "), left: Math.max(0, plan.choose - plan.picked.length),
      over: plan.picked.length > plan.choose } : null)(raceTraitPlan(this.actor));
    // What a race's Traits were given unanswered (their window closed): a button back to just those, gone once all is answered.
    context.racialUnanswered = (items => items.length ? { count: items.length, names: items.map(item => item.name).join(", ") } : null)(
      unansweredRaceTraits(this.actor));
    // Without Limit (a Variant Rule): the Attribute Score cap not said (Progression).
    context.withoutLimit = optionalRule("withoutLimit");
    context.racialGrants = Boolean(context.racialSkillRanks.length || context.racialAttributeChoices.length || context.racialSavingThrow
      || context.racialPicks || context.racialUnanswered);
    // The Minion Races under a "Minion Races" divider after every other race (the user's).
    const races = raceOptions().map(option => ({
      ...option,
      selected: option.value === race
    }));
    // Angel's Unique Rule: "Angels cannot be Minions" - not offered on a Minion's sheet.
    const onMinion = this.actor.type === "minion";
    context.raceOptions = races.filter(option => !option.minionRace && !(onMinion && option.noMinion && !option.selected));
    context.minionRaceOptions = races.filter(option => option.minionRace);
    // Only the Character Creation Sizes are offered, plus whatever the character is
    // already set to - an effect may have moved them somewhere not on that list, and
    // rendering it as absent would silently drop it on the next save.
    //
    // The Size they chose, not the one they are at: an effect that moves them - Liquid,
    // the Micro Band - is not a choice, and selecting where it put them would save it as
    // one the next time the sheet was submitted.
    const { size } = this.actor.system;
    // Read off the derived Size, or the stored one where it was not derived - and Medium where neither says: a picker with
    // nothing selected shows its first option, Small, and the next submit of the sheet saved that (the user's: new
    // characters came out Small).
    // What was picked, not an effect's base (size.picked): Growth's Gigantic in Monster Form shown here was saved as the pick.
    const read = ((typeof size === "string") ? size : (size?.picked ?? size?.chosen ?? size?.key)) || DBUCharacterData.DEFAULT_SIZE;
    // Nor a value that is no Size at all: that too would leave the picker on its first option.
    const built = (read in DBUCharacterData.SIZES) ? read : DBUCharacterData.DEFAULT_SIZE;
    // A Minion Race's own Sizes instead (Minion Size) - "Creatures can have any Size Category".
    // Or a Trait's - Adapted Saibaman's Tiny to Large.
    const own = racialSizes(race, Object.keys(DBUCharacterData.SIZES), creationSizesOf(this.actor, getTrait));
    context.sizeOptions = Object.entries(DBUCharacterData.SIZES)
      .filter(([key, definition]) => (own ? own.includes(key) : definition.selectable) || (key === built))
      .map(([key, definition]) => ({
        value: key,
        label: definition.label,
        selected: key === built
      }));

    context.raceName = raceOptions().find(option => option.value === race)?.label ?? "";
    // Only races that define subraces offer the choice at all.
    context.subraceOptions = raceSubraces(race).map(option => ({
      value: option.id,
      label: option.name,
      selected: option.id === subrace
    }));
    context.subraceName = subraceName(race, subrace);
    return context;
  }

  /**
   * The Attribute increases the race leaves up to the player. Each choice offers
   * either a short list of Attributes or a free pick; an Attribute already taken by
   * another choice is unavailable, as is one excluded by the race's own rules - the
   * Bio Android, for instance, may not take both Force and Magic.
   */
  _prepareRacialAttributeChoices() {
    const { race, racialAttributeChoices: chosen } = this.actor.system;
    const attributes = Object.keys(this.actor.system.attributes);
    const exclusive = exclusiveAttributeGroups(race);

    return racialAttributeChoices(race).map((choice, index) => {
      const value = chosen[index] ?? "";
      const options = (choice.options === "any") ? attributes : choice.options;
      const takenElsewhere = chosen.filter((pick, i) => (i !== index) && pick);

      return {
        name: `system.racialAttributeChoices.${index}`,
        amount: choice.amount,
        value,
        options: options.map(key => {
          // Blocked when another choice already took this Attribute, or took one
          // that cannot be combined with it.
          const blocked = takenElsewhere.some(pick => {
            return (pick === key)
              || exclusive.some(group => group.includes(pick) && group.includes(key));
          });
          return {
            value: key,
            label: DBUCharacterData.ATTRIBUTE_ABBREVIATIONS[key] ?? key,
            selected: key === value,
            disabled: (key !== value) && blocked
          };
        })
      };
    });
  }

  /**
   * The Skill Rank slots granted by the character's race, as hidden fields - the Skill Improvement's window writes them
   * (#racialSkillBenefit says what it needs).
   */
  _prepareRacialSkillRanks() {
    const chosen = this.actor.system.racialSkillRanks;
    return Array.from({ length: racialSkillRankCount(this.actor.system.race, this.#minionMade()) }, (unused, slot) => ({
      name: `system.racialSkillRanks.${slot}`,
      value: chosen[slot] ?? ""
    }));
  }

  /** A Minion made through Minion Creation - not a Duplicate, a copy of its Master. */
  #minionMade() {
    return (this.actor.type === "minion") && !this.actor.system.duplicate;
  }

  /**
   * The race's Skill Ranks as the Skill Improvement's window takes them: one each, up to the race's count, at the Tier 1 cap - and
   * red, besides, where taking it would push Ranks already spent in the table past the cap of the Tier they were earned at
   * (`overflow`), as the list it replaces refused.
   */
  #racialSkillBenefit() {
    const SKILLS = this.actor.system.skillTable ?? DBUCharacterData.SKILLS;
    const slots = racialSkillRankCount(this.actor.system.race, this.#minionMade());
    const picks = (this.actor.system.racialSkillRanks ?? []).filter(key => key && SKILLS[key]).slice(0, slots);
    const progression = this.actor.system.progression;
    const cap = DBUCharacterData.skillRankCap(DBUCharacterData.tierOfPowerFor(1));
    const overflow = Object.keys(SKILLS).filter(key => !DBUCharacterData.rankSequenceIsLegal(key, [key], progression));
    const label = Object.entries(SKILLS).filter(([key]) => picks.includes(key)).map(([, skill]) => skill.label).join(", ");
    return { label, left: label ? Math.max(0, slots - picks.length) : 0, over: picks.some(key => overflow.includes(key)),
      data: JSON.stringify({ title: "Racial Skill Ranks", cap, slots, pairs: 0, before: {}, picks, overflow }) };
  }

  /**
   * The Grapple this character is in, if they are in one.
   *
   * Which half of it they are is most of what matters: the Grappler ends it, the
   * Grappled has to win a Grapple Check to get out, and neither can do the other's
   * half. So the row says which they are rather than leaving it to be worked out from
   * which button is showing.
   */
  #grapple() {
    const { partner, role, escapeActions = 0 } = this.actor.system.grapple ?? {};
    if (!partner || !role) return null;

    const other = fromUuidSync(partner);
    return {
      role,
      grappler: role === "grappler",
      // What the attempts already made this turn are worth to the next one, which is the
      // one thing worth knowing before spending another Action on it.
      tried: escapeActions,
      nextBonus: escapeActions * Math.max(1, this.actor.system.tierOfPower ?? 1),
      // A partner whose token has gone leaves a Grapple with nobody in it. Said rather
      // than drawn as a blank, and the button still works - letting go of nothing is
      // how you get out of it.
      name: other?.name ?? "somebody who is no longer here",
      actions: actionsLeft(this.actor, "standard")
    };
  }

  /**
   * The Combat tab as the user laid it out (2026-10-30): the Turn State behind one long button, three short lists beside
   * Dice, Aptitudes and Capacity, then the Health Thresholds and the Combat Rolls.
   *
   * Each list shows what its Manage window chose and whatever is happening besides - the second "temporary", gone when it
   * ends. The Manage windows offer what this character could come to have: every State and Combat Condition, a Special
   * State greyed while no Trait of theirs names it (still pickable - the user's), the Resources something of theirs gives.
   */
  #prepareCombatTab(context) {
    const system = this.actor.system;
    const slots = system.effects?.slots ?? {};
    const pins = system.combatPins ?? {};
    const unpins = system.combatUnpins ?? {};
    const words = ownWords(this.actor);
    // Each name once: two effects of one Trait are one Trait.
    const namedBy = pattern => [...new Set(words.filter(entry => pattern.test(entry.text)).map(entry => entry.name))];
    const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const windowIs = this.#combatWindow;
    context.combatWindow = { open: Boolean(windowIs), turn: windowIs === "turn", states: windowIs === "states",
      // One of the Combat tab's own - drawn there, and nowhere else.
      combat: ["turn", "states", "resources", "conditions"].includes(windowIs),
      resources: windowIs === "resources", conditions: windowIs === "conditions",
      // The Settings tab's States' Triggered / Automatic, in the same window over the sheet (the user's).
      stateTriggers: windowIs === "stateTriggers",
      // Debug's Maneuver Access (the user's).
      maneuverAccess: windowIs === "maneuverAccess",
      // And its Allies' and Minions' (or Master's) Manage windows.
      allies: windowIs === "allies", minions: windowIs === "minions", master: windowIs === "master",
      // The Settings tab's Skill Specialties; the Maneuvers tab's Manage.
      specialties: windowIs === "specialties", maneuvers: windowIs === "maneuvers",
      // Its Hide Maneuvers, a window of its own opened from it (the user's).
      maneuverHide: windowIs === "maneuverHide" };

    // Chosen in Manage - or there unasked (`byDefault`) and not taken off.
    // Its entry on hover laid out as printed - a line an effect, its paragraphs kept (the user's) - not run together. What
    // it does and no more: the rules that follow its last effect - God Ki's on Divine Ki Points - are left off (the user's).
    const effectsOnly = text => {
      const lines = printedLines(text);
      const last = lines.reduce((at, line, index) => (/^\(\d+\)-/.test(line) ? index : at), -1);
      return (last < 0) ? lines : lines.slice(0, last + 1);
    };
    const shownOf = (list, row, active, byDefault = false) => {
      const pinned = (pins[list] ?? []).includes(row.key) || (byDefault && !(unpins[list] ?? []).includes(row.key));
      const tip = (row.text !== undefined)
        ? entryTip(effectsOnly(row.text), row.special ? ["Special State: entered only through an effect."] : []) : "";
      return { ...row, byDefault, pinned, shown: pinned || active, temporary: active && !pinned, tip };
    };

    // States, and the Special States apart (the user's: only Mindful, Raging, Superior, Surging and Undying are entered for
    // the story). One an effect of theirs enters is listed unasked - Arrogant Declaration's Superior (the user's); one only
    // a Trait enters is greyed in Manage while none of theirs names it - "the Liquid State".
    const states = [...context.states, ...context.specialStates].map(state => {
      const traitOnly = state.special && !state.anyone;
      const by = namedBy(new RegExp(`\\b${escapeRegex(state.name)} (Special )?State`));
      return { ...shownOf("states", state, state.active, by.length > 0), greyed: traitOnly && !by.length,
        grantedBy: by.join(", ") };
    });
    // A Transformation's own Special State (Berserk, Flow, Desperate Hero) only for one with access to it - that Transformation had -
    // or already in it, to be left (the user's, 2026-12-03).
    const transformationsHad = new Set(transformationItems(this.actor).flatMap(item => [item.system?.transformationId, fileOf(item)?.transformation])
      .filter(Boolean));
    const reachable = state => !state.transformation || state.active || transformationsHad.has(state.transformation);
    context.stateRows = states.filter(state => state.shown && reachable(state));
    context.statePicks = { states: states.filter(state => !state.special), special: states.filter(state => state.special && reachable(state)) };

    // The published Combat Conditions, each a checklist entry as before.
    const conditions = context.conditions.map(condition => shownOf("conditions", condition, condition.active));
    context.conditionRows = conditions.filter(condition => condition.shown);
    context.conditionPicks = conditions;

    // Everything with stacks. The Super Stacks only where something of theirs gives them (the user's: Signature
    // Advantages, Talents, Transformations) - Synthetic Muscle's "cannot possess any" never.
    const superReachable = (slots["synthetic.noSuperStacks"] !== true) && (namedBy(/Super Stack/).length > 0);
    const resources = context.stacks.map(row => {
      const reachable = row.key.startsWith("diminishing.") || row.reachable;
      const source = row.source ?? "";
      // Every one they can come to hold is listed unasked but Unfamiliar, which an Opponent inflicts (the user's).
      return { ...shownOf("resources", row, row.stacks > 0, reachable && (row.key !== "unfamiliar")), reachable, source };
    });
    context.resourceRows = resources.filter(row => row.shown);

    // The Super Stacks, a box in the Turn State (the user's) - where something of theirs gives them, or they hold some: how many of
    // three, what they do now, and on hover where they come from - what of theirs gives them, what effect adds some, what was gained.
    {
      const held = system.superStack ?? {};
      const givers = namedBy(/Super Stack/);
      const parts = (slots.superStacks?.parts ?? []).filter(part => Number(part.value));
      const gained = Number(system.superStacks) || 0;
      const shown = (superReachable && (slots["synthetic.noSuperStacks"] !== true)) || (Number(held.stacks) > 0) || (gained > 0);
      const esc = text => Handlebars.escapeExpression(String(text ?? ""));
      const lines = [
        `<b>Super Stacks</b>: ${held.stacks ?? 0} of ${held.max ?? DBUCharacterData.MAX_SUPER_STACKS}`,
        givers.length ? `Given by: ${esc(givers.join(", "))}` : "",
        ...parts.map(part => `${esc(part.source || "An effect")}: ${(Number(part.value) > 0) ? "+" : ""}${Number(part.value)}`),
        gained ? `Gained in play or set by hand: ${gained}` : "",
        (slots["synthetic.noSuperStacks"] === true) ? "Synthetic Muscle: you cannot possess any." : "",
        held.musclePenalty ? `Muscle Penalty: Strike and Dodge -${held.musclePenalty}` : "",
        held.solidBulk ? `Solid Bulk: Soak +${held.solidBulk}` : "",
        held.massivePower ? `Massive Power: Physical and Energy Wound +${held.massivePower}` : "",
        (held.stacks ?? 0) ? "" : "None held now."
      ].filter(Boolean);
      context.superStackBox = shown ? {
        stacks: held.stacks ?? 0, max: held.max ?? DBUCharacterData.MAX_SUPER_STACKS,
        note: [held.musclePenalty ? `Strike & Dodge -${held.musclePenalty}` : "", held.solidBulk ? `Soak +${held.solidBulk}` : "",
          held.massivePower ? `Wound +${held.massivePower}` : ""].filter(Boolean).join(" \u00b7 "),
        tip: lines.join("<br>")
      } : null;
    }
    context.resourcePicks = resources.filter(row => row.reachable || (row.stacks > 0));

    // Dice, above the Aptitudes.
    context.diceBoxes = [
      { label: "ToP Extra Dice", value: system.dice?.extra?.formula || "—",
        tip: "Rolled alongside the Base Die. Grows with Tier of Power." },
      { label: "Greater Dice", value: system.dice?.greater?.formula ? `+${system.dice.greater.formula}` : "—",
        tip: "Extra Dice granted by effects, one Category above the Tier of Power Extra Dice." },
      { label: "Critical Dice", value: system.dice?.critical?.formula ? `+${system.dice.critical.formula}` : "—",
        tip: "Added on a critical. Skill rolls always use a flat 1d4 instead." },
      { label: "Max Category Increase", value: system.dice?.maxCategoryIncrease ?? 0,
        tip: "Most Dice Categories an Extra Dice may be raised by: Base Tier of Power + 1. Energy Charges are exempt." }
    ];

    // The Aptitudes, the two Diminishing counters first (the user's).
    const offense = system.diminishing?.offense ?? {};
    const defense = system.diminishing?.defense ?? {};
    const size = system.size ?? {};
    const built = DBUCharacterData.SIZES[size.chosen ?? size.key]?.label ?? size.label;
    context.aptitudes = {
      dimOffense: { value: offense.stacks ?? 0, note: offense.penalty ? `Strike -${offense.penalty}` : "",
        tip: "One stack for each Attacking Maneuver after the third this round. Each takes 1(bT) off your Strike Rolls." },
      dimDefense: { value: defense.stacks ?? 0,
        // What it costs, and nothing else - not how many an attack adds (the user's).
        note: defense.penalty ? `Dodge -${defense.penalty}` : "",
        tip: "Each stack reduces your Dodge Rolls by 1. Gained per Attacking Maneuver aimed at you, unless you use the Defend Maneuver." },
      size: { value: size.label ?? "", tip: (built && (built !== size.label))
        ? `Your Size Category right now. Built as ${built}: an effect has moved it.`
        : "Your Size Category right now - what an effect changes, not the one chosen in Progression." },
      // "Counted in Squares beyond the ones you are touching": 0 is the adjacent Squares, one away.
      reach: { value: `${(Number(system.meleeRange) || 0) + 1} sq.` },
      longRange: this.#longRangeBox()
    };

    // The Steadfast Check, in the Health Threshold's title: its die, its bonus, what it needs.
    const steadfast = system.steadfast ?? {};
    context.steadfast = { die: String(steadfast.die ?? DBUCharacterData.STEADFAST_DIE).replace(/^2d(\d+)kh$/, "2d$1 (higher)"),
      bonus: Number(steadfast.bonus) || 0, natural: Number(steadfast.natural) || 0, target: steadfast.target ?? 6 };

    // Capacity, set by hand as well as by the Maneuvers that spend it.
    context.capacity = { spent: system.capacity?.spent ?? 0, max: system.capacity?.max ?? 0,
      remaining: system.capacity?.remaining ?? 0,
      // What is left of it this Round, as the header says it (the user's) - below 0 for an Elite or a Villain past it.
      left: (Number(system.capacity?.max) || 0) - (Number(system.capacity?.spent) || 0),
      // An Elite's or a Villain's, ignored: what is spent still counted against its Maximum, and said once past it.
      ignored: Boolean(system.capacity?.ignored), over: Number(system.capacity?.over) || 0 };

    // The Penalties cell: the failed Steadfast Checks' 1(bT) each - and, Stamina Rules in play, the Stamina Threshold's Combat Rolls
    // penalty summed in (the owner's); its Stress Bonus penalty beside it, a Wound-only one on the hover.
    {
      const stamina = staminaView(this.actor);
      const health = Number(system.threshold?.penalty) || 0;
      const tips = ["1(bT) per failed Steadfast Check, off Strike, Dodge and Wound"];
      if (stamina?.combat) tips.push(`Stamina (${stamina.label}): -${stamina.combat} off Strike, Dodge and Wound`);
      if (stamina?.wound) tips.push(`Stamina (${stamina.label}): -${stamina.wound} off the Wound Roll`);
      if (stamina?.stress) tips.push(`Stamina (${stamina.label}): -${stamina.stress} off the Stress Bonus`);
      if (stamina?.ignored) tips.push(`Stamina (${stamina.label}): ignored till the end of your turn - Burst of Power`);
      context.penaltyCell = { total: health + (stamina?.combat ?? 0), stress: stamina?.stress ?? 0, tip: tips.join("<br>") };
    }

    // The Health Thresholds as the user's sheet has them: a box per Threshold, ticked when its Steadfast Check was passed.
    const keys = Object.keys(DBUCharacterData.THRESHOLDS);
    const here = keys.indexOf(system.threshold?.key ?? "healthy");
    const lifeMax = Number(system.life?.max) || 0;
    context.steadfastBoxes = keys
      .map((key, index) => ({ key, index }))
      // A Minion's only one is Injured (Minion Rules).
      .filter(({ key }) => DBUCharacterData.THRESHOLDS[key].counts && (!system.typicalMinion || (key === "injured")))
      .map(({ key, index }) => {
        // Where it begins: at or below this much Life - the line of the Threshold above it.
        const above = DBUCharacterData.THRESHOLDS[keys[index - 1]]?.above ?? 0;
        const reached = index <= here;
        const auto = slots[`steadfast.autoPass.${key}`] === true;
        const result = system.thresholdChecks?.[key] ?? "";
        const passed = auto || (result === "pass");
        return {
          key,
          label: DBUCharacterData.THRESHOLDS[key].label,
          at: Math.floor(lifeMax * above),
          here: index === here,
          reached,
          passed,
          auto,
          pending: reached && !auto && !result,
          tip: !reached ? "Not reached"
            : auto ? "Passed by an effect"
            : !result ? "Not rolled yet: the Steadfast Check is still to make"
            : passed ? "Steadfast Check passed. Untick it to make it a failure"
            : "Steadfast Check failed. Tick it to make it a pass"
        };
      });

    // The Combat Rolls: a box each for Strike and Dodge - what the value is made of, what effects add, the total with its
    // Critical Target and the dice it is rolled with - and a row per Foundation for Strike and Wound underneath.
    const workings = context.workings ?? {};
    const baseDie = DBUCharacterData.BASE_DIE;
    const extra = system.dice?.extra?.formula ?? "";
    // The Critical Target a Combat Roll of this kind is made against, as the roll itself works it out (chat.mjs).
    const critOf = slot => {
      const base = Number(system.criticalTarget) || 10;
      const shift = (Number(slots["criticalTarget.combat"]?.add) || 0) + (Number(slots[`criticalTarget.${slot}`]?.add) || 0);
      const whip = ["strike", "wound"].includes(slot) && (slots["pseudoTail.criticalSeven"] === true);
      const aimedAt = whip ? Math.min(7, base) : base;
      return (shift || whip) ? Math.max(Math.min(aimedAt, DBUCharacterData.CRITICAL_TARGET_MIN), aimedAt + shift) : base;
    };
    // The Base Die, twice where an effect rolls it twice and keeps the higher - Masterful Strike, Masterful Dodge,
    // Critical Wound.
    // The Tier of Power Extra Dice of that roll: a Strike's, a Dodge's or a Wound's own where something raises or lowers those
    // alone (a Custom Buff's "ToP Extra Dice Cat. (Strike)") - what the roll itself takes (chat.mjs tierDice).
    const extraOf = slot => ({ strike: system.dice?.extraStrike, dodge: system.dice?.extraDodge, wound: system.dice?.extraWound })[slot]?.formula
      ?? extra;
    const diceOf = slot => {
      const twice = slots[`${slot}.baseDieTwice`] === true;
      const die = twice ? `2${baseDie.slice(1)} (higher)` : baseDie;
      return { twice, line: `${die}${extraOf(slot) ? ` + ${extraOf(slot)}` : ""}`, short: twice ? `2${baseDie.slice(1)}↑` : baseDie };
    };
    // Effects (the user's): every one of them, what lowers the roll as it is made among them - Diminishing, the Muscle
    // Penalty, a Health Threshold's - so the total is what is rolled. Its hover names each; the total's says only
    // Aptitudes + Effects, each of those saying its own on hover.
    const muscle = system.superStack?.musclePenalty ?? 0;
    const thresholdPenalty = system.threshold?.penalty ?? 0;
    const atTheDice = slot => [
      ((slot === "strike") && offense.penalty) ? { label: "Diminishing Offense", value: -offense.penalty } : null,
      ((slot === "dodge") && defense.penalty) ? { label: "Diminishing Defense", value: -defense.penalty } : null,
      muscle ? { label: "Muscle Penalty", value: -muscle } : null,
      thresholdPenalty ? { label: "Health Threshold", value: -thresholdPenalty } : null
    ].filter(Boolean);
    // Minimums: "No rule can cause you to have a negative numeric value" - a total the penalties take below nothing stops
    // at 0, said on its hover (the roll does the same, chat.mjs). What Effects comes to is shown as it is.
    const atLeastNothing = (lines, raw) => (raw < 0) ? [...lines, floorLine(-raw, 0, "no value goes below 0")] : lines;
    // What a roll that ignores its penalties gets back (chat.mjs penaltiesGivenBack): in the total, and a line of its own.
    const givenBack = (slot, value, later, key = slot) => penaltiesGivenBack(this.actor, slot, value, later, key);
    const backLine = value => value ? [{ label: "Penalties ignored", value }] : [];
    const rollOf = (slot, sources) => {
      const value = system.combat?.[slot] ?? 0;
      const step = system.effects?.workings?.[slot];
      const later = atTheDice(slot);
      later.push(...backLine(givenBack(slot, value, later)));
      const raw = value + later.reduce((sum, part) => sum + part.value, 0);
      const total = Math.max(0, raw);
      const base = sources.reduce((sum, source) => sum + source.value, 0);
      const effectLines = [
        // What the data model added past the Aptitudes it is made of - the Dodge's own modifier among them.
        ...(step?.parts ?? []).filter(part => !sources.some(source => source.label === part.label) && Number(part.value))
          .map(part => partLine({ label: part.label, value: part.value })),
        ...(step?.contributions ?? []).map(contributionLine),
        ...later.map(part => partLine(part))
      ];
      return { total, raw, effects: raw - base, crit: critOf(slot), dice: diceOf(slot),
        effectsTip: effectLines.length ? breakdownTable(effectLines, raw - base) : "",
        totalTip: breakdownTable(atLeastNothing([...sources, { label: "Effects", value: raw - base }]
          .filter(part => part.value || (part.label !== "Effects")).map(part => partLine(part)), raw), total) };
    };
    const strikeRoll = rollOf("strike", [{ label: "Haste", value: system.haste }, { label: "Awareness", value: system.awareness }]);
    // A Foundation's Wound as its workings say it, one line each, and the Health Threshold's penalty after them.
    // The Super Stacks' Massive Power on the Physical and Energy Wound (the user's): added at the attack (chat.mjs superStackWoundParts),
    // shown here in the number and as a row of its own - the attack still adds it once, this only shows it.
    const massive = Number(system.superStack?.massivePower) || 0;
    const massiveStacks = Number(system.superStack?.stacks) || 0;
    const woundOf = key => {
      const step = system.effects?.workings?.[`wound.${key}`];
      const reaches = Boolean(massive) && DBUCharacterData.MASSIVE_POWER_FOUNDATIONS.includes(key);
      const value = (system.combat?.wound?.[key] ?? 0) + (reaches ? massive : 0);
      const later = [...(thresholdPenalty ? [{ label: "Health Threshold", value: -thresholdPenalty }] : [])];
      later.push(...backLine(givenBack("wound", value, later, `wound.${key}`)));
      const raw = value + later.reduce((sum, part) => sum + part.value, 0);
      const total = Math.max(0, raw);
      const named = (step?.parts ?? []).filter(part => Number(part.value) !== 0);
      const lines = [
        ...(named.length ? named.map(part => partLine({ label: part.label, value: part.value, written: part.written }))
          : [partLine({ label: "Base", value: step?.base ?? value })]),
        ...(step?.contributions ?? []).map(contributionLine),
        ...(reaches ? [partLine({ label: "Super Stacks (Massive Power)", written: (massiveStacks === 1) ? "+1/4 Force" : `+${massiveStacks} × 1/4 Force`,
          value: massive })] : []),
        ...later.map(part => partLine(part))
      ];
      return { total, tip: breakdownTable(atLeastNothing(lines, raw), total) };
    };
    const dodgeRoll = rollOf("dodge", [{ label: "Defense Value", value: system.defenseValue }]);
    const strike = system.combat?.strike ?? 0;
    context.combatRolls = {
      strike: { haste: system.haste, awareness: system.awareness, ...strikeRoll },
      dodge: { defenseValue: system.defenseValue, ...dodgeRoll },
      strikeDice: diceOf("strike"),
      woundDice: diceOf("wound"),
      byFoundation: Object.entries(DBUCharacterData.FOUNDATIONS).map(([key, foundation]) => {
        // The Strike as above, and what raises this Foundation's alone - "Energy Strike" - on it (the user's).
        const own = system.effects?.workings?.[`strike.${key}`]?.contributions ?? [];
        // What took off this Foundation's alone, given back with the shared one's where the Strike's penalties are ignored.
        const by = system.combat?.strikeBy?.[key] ?? strike;
        const back = givenBack("strike", by, atTheDice("strike"), `strike.${key}`) - givenBack("strike", strike, atTheDice("strike"));
        const raw = strikeRoll.raw + (by - strike) + back;
        const value = Math.max(0, raw);
        return {
          label: foundation.label,
          strike: value,
          strikeCrit: critOf("strike"),
          strikeWorkings: breakdownTable(atLeastNothing([partLine({ label: "Strike", value: strikeRoll.raw }),
            ...own.map(contributionLine), ...backLine(back).map(part => partLine(part))], raw), value),
          // The Wound: the Damage Attribute, every effect, this Foundation's own - and a Health Threshold's penalty in the
          // number too, as the Strike's is (the user's), a line of its own under them.
          wound: woundOf(key).total,
          woundCrit: critOf("wound"),
          woundWorkings: woundOf(key).tip
        };
      })
    };

    // The Turn State button's chips: what you are in the middle of, said without opening it. Red where it leaves you open.
    const grapple = context.grapple;
    context.turnChips = [
      ...(context.imminent ?? []).map(mark => ({ label: "Imminent", warn: true, tip: `${mark.name} by ${mark.attackerName}` })),
      grapple ? { label: grapple.grappler ? "Grappling" : "Grappled", warn: true,
        tip: grapple.grappler ? `Holding ${grapple.name}` : `Held by ${grapple.name}` } : null,
      context.charging ? { label: "Charging", tip: context.charging.name } : null,
      ...(context.marks ?? []).map(mark => ({ label: mark.name, tip: mark.description })),
      context.inside ? { label: "Inside", tip: context.inside.name } : null,
      context.transfigured ? { label: "Turned into", tip: context.transfigured.item } : null,
      context.weather ? { label: "Weather", tip: context.weather.note } : null,
      context.delayed ? { label: "Delaying Maneuver", tip: context.delayed.name } : null,
      context.hidden?.from?.length ? { label: "Hidden", tip: context.hidden.summary } : null
    ].filter(Boolean);
  }

  /**
   * The Gear tab's table of what is worn (the user's, from their sheet): a row a Layer - the piece on it, what its Category
   * gives (the Top Layer's alone applies, the others' shown struck), its Break Value, its Doff Bonus, whether it counts
   * toward the Apparel Penalty, its Qualities - the Integrated pieces, and the Accessories with their text, hidden at will.
   */
  #wornTable(gearItems) {
    const system = this.actor.system;
    const baseTier = system.baseTierOfPower ?? 1;
    const top = topLayerPiece(gearItems);
    const qualities = item => qualityEntries(item.system.crafted)
      .map(entry => entry.name || getTrait(entry.id)?.name || entry.id).join(", ");
    // What a Category gives, at this piece's Apparel Bonus - the four the rules have; a Category of the table's own by name.
    const benefitOf = (item, reading) => {
      const bonus = reading?.bonus ?? 0;
      switch (item.system.crafted?.category) {
        case "armor": return `DR +${Math.floor(bonus * (reading?.armorDamageReduction ?? 1))}`;
        case "weights": return `Rolls -${bonus}`;
        case "combat-clothing": return `DV +${Math.ceil(bonus / 2)}`;
        case "standard-clothing": return "No Apparel Penalty";
        default: return reading?.categoryName ?? "";
      }
    };
    const rowOf = item => {
      const applies = categoryApplies(item, top, { getTrait });
      const data = this.actor.system;
      const reading = craftedReading(item.system.crafted, { getTrait, difficulties: {}, data, baseTier });
      const counted = craftedReading(item.system.crafted, { getTrait, difficulties: {}, data, baseTier, category: applies });
      return {
        itemId: item.id,
        name: item.name,
        category: reading?.categoryName ?? "",
        benefit: benefitOf(item, reading),
        applies,
        bv: `${reading?.breakLeft ?? 0}/${reading?.breakValue ?? 0}`,
        broken: (reading?.breakLeft ?? 1) === 0,
        doff: doffBonusFor(item, this.actor, { getTrait }).amount,
        counts: !isIntegrated(item) && (counted?.countsForPenalty !== false),
        qualities: qualities(item)
      };
    };
    const apparel = gearItems.filter(item => item.system.crafted?.kind === "apparel");
    const layers = Object.entries(APPAREL_LAYERS).map(([key, layer]) => {
      const piece = apparel.find(item => item.system.equipped && !isIntegrated(item) && (item.system.layer === key));
      return { key, label: `${layer.label} Layer`, top: key === "top", piece: piece ? rowOf(piece) : null };
    });
    const integrated = apparel.filter(item => isIntegrated(item))
      .map(item => ({ ...rowOf(item), active: Boolean(item.system.equipped) }));
    const hidden = item => item.getFlag?.("dbu-ttrpg", "hideText") === true;
    const linesOf = item => printedLines(item.system.text || getTrait(item.system.gearId)?.text || "").filter(Boolean);
    const worn = wornAccessories(gearItems);
    return {
      penalty: apparelPenaltyPieces(gearItems, getTrait) * Math.ceil(baseTier / 2),
      layers,
      integrated,
      accessories: worn.filter(item => !isIntegrated(item))
        .map(item => ({ itemId: item.id, name: item.name, hidden: hidden(item), lines: linesOf(item) })),
      accessoriesWorn: worn.filter(item => !isIntegrated(item)).length,
      accessoriesMax: ACCESSORIES_WORN,
      integratedAccessories: gearItems.filter(item => isAccessory(item) && isIntegrated(item))
        .map(item => ({ itemId: item.id, name: item.name, active: Boolean(item.system.equipped), hidden: hidden(item),
          lines: linesOf(item) }))
    };
  }

  /** An Accessory's text on the Gear tab's table, hidden or shown (the user's: "Hide Text"). */
  static async _onToggleGearText(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    return item.setFlag("dbu-ttrpg", "hideText", !(item.getFlag("dbu-ttrpg", "hideText") === true));
  }

  /** The Grappler lets go. An Instant Maneuver, on their turn. */
  static async _onReleaseGrapple() {
    return releaseGrapple(this.actor);
  }

  /** The Grappled spends an Action on a Grapple Check to break free. */
  static async _onEscapeGrapple() {
    return escapeGrapple(this.actor);
  }

  /**
   * The Maneuvers a character can reach from this tab, grouped by type.
   *
   * Standard and Instant Maneuvers are played from here. Counter Maneuvers are listed
   * for reference only: they answer an Attacking Maneuver, so they are played from
   * that attack's message in chat rather than from the sheet.
   *
   * Out-of-Sequence Maneuvers are left out altogether - they never sit in a list
   * waiting to be used, only appearing where an effect grants one.
   */
  _prepareManeuverGroups() {
    // An Instant Maneuver cannot follow another Instant, and the one rule that says so
    // is asked rather than reconstructed here - the sheet used to work it out a second
    // way, and the two did not agree.
    const blocked = whyNotAnotherInstant(this.actor);

    const groups = [
      { key: "standard", playable: true },
      {
        key: "instant",
        playable: !blocked,
        note: blocked ?? ""
      },
      { key: "counter", playable: false, note: "Played from the attack they answer, in chat" },
      // Never played from here, and listed anyway: an Out-of-Sequence Maneuver exists
      // only as a chance something that just happened handed you, and the row is still
      // where a player reads what their own Maneuver does.
      { key: "outOfSequence", playable: false,
        note: "Played from the card of whatever offered it" },
      // Applied onto another Maneuver rather than used, so never played from here either.
      // The row is where a player reads what their own Modifier does, and what it says it
      // applies to.
      { key: "modifier", playable: false,
        note: "Applied to another Maneuver as you use that one" },
      // An Adversary's Villainous Maneuvers, a tab of their own (the user's).
      ...(isAdversary(this.actor) ? [{ key: "villainous", label: "Villainous", playable: true,
        note: "Every Adversary's - their Action Cost paid in Actions or Adversary Actions" }] : [])
    ];

    return groups
      .map(group => ({
        ...group,
        label: group.label ?? MANEUVER_TYPES[group.key].label,
        // Open unless the player has closed it. Rendered rather than restored after the
        // fact, so the section never changes height once the scroll has been set.
        open: this.#openSections[`maneuvers-${group.key}`] ?? true,
        // The character's own Maneuver Items, not a shared table: Signature Techniques
        // and Unique Abilities are bought per character, so they could never have lived
        // in one.
        maneuvers: this.#ownedManeuvers()
          .filter(maneuver => ((group.key === "villainous") ? isVillainousManeuver(maneuver)
            : ((maneuver.type === group.key) && !isVillainousManeuver(maneuver))))
          // Signature Techniques have a tab of their own - and so do Unique Abilities.
          .filter(maneuver => !(maneuver.signature && !maneuver.signatureTechnique))
          .filter(maneuver => !(maneuver.tags ?? []).includes("uniqueAbility"))
          // A Maneuver nothing has opened yet is not listed. The Item is still theirs -
          // renamed, edited, whatever they have done to it - and it comes back the moment
          // whatever opens it is true again.
          .filter(maneuver => !this.#notYetOpen(maneuver))
          .map(maneuver => ({
            ...maneuver,
            // The cost as it will really be charged: `kiCost` on its own misses the
            // "2(bT)" notation and misses any discount an effect applies, so a
            // Maneuver priced that way showed as free.
            kiCost: maneuverKiCost(maneuver, null, this.actor),
            usageLabel: usageLimitLabel(maneuver),
            usesLeft: maneuverUsesLeft(this.actor, maneuver),
            // Multiple Arms: "You can spend 2 Counter Actions to use the Basic Attack Maneuver as an Instant".
            asInstant: (maneuver.id === "basic-attack")
              && Boolean(this.actor.system.effects?.slots?.["basicAttack.asInstant"]),
            // Furious Onslaught: "Reduce your Overwhelm Stacks by 2 to use the Signature Technique Maneuver as an Instant".
            signatureInstant: Boolean(maneuver.signatureTechnique)
              && (this.actor.system.effects?.slots?.["signature.asInstant"] === true),
            // Hate Empowerment (4): "spend 2 Revenge Points to make a Basic Attack Maneuver as an Instant Maneuver".
            hateInstant: (maneuver.id === "basic-attack") && (this.actor.system.effects?.slots?.["hate.instant"] === true),
            // People of the Spirit (5): "As an Instant Maneuver, you may use the Empower Maneuver as if you spent 3 Actions."
            spiritInstant: Boolean(maneuver.empower) && (this.actor.system.effects?.slots?.["empower.spiritInstant"] === true),
            // Desperate Support (1): Defeated - the Empower, or one of its third effect's, as an Instant Maneuver.
            desperateSupport: Boolean(maneuver.empower) && Boolean(this.actor.system.defeated)
              && (this.actor.system.effects?.slots?.["desperate.defeated"] === true),
            // Thief (3): "You may use a 'Thief Maneuver' as an Instant Maneuver if you have access to it."
            thiefInstant: THIEF_MANEUVERS.includes(maneuver.id) && (this.actor.system.effects?.slots?.["thief.instant"] === true)
              && !((maneuver.id === "flip") && (this.actor.system.effects?.slots?.["flip.asInstant"] === true)),
            // Desperate Distraction (2): "If you are below the Injured Health Threshold, you may use the Dirty Trick Maneuver as
            // an Instant Maneuver."
            desperateInstant: (maneuver.id === "dirty-trick")
              && (this.actor.system.effects?.slots?.["dirtyTrick.desperateInstant"] === true),
            // Manage's As Instant on: its name makes it an Instant Maneuver, the Action Cost less its box (the user's, 2026-11-28; no button
            // of its own - the owner's, 2026-12-21).
            instantMode: fitsAsInstant(maneuver, instantMode(this.actor)),
            instantCost: instantActionCost(maneuver, instantMode(this.actor)),
            // Frequent Flyer (1): "You may use the Soar Maneuver as an Instant Maneuver" - once a Round.
            soarInstant: (maneuver.id === "soar") && (this.actor.system.effects?.slots?.["soar.asInstant"] === true),
            // "[1/Round]: You may use the <Maneuver> as an Instant Maneuver" (`instantRound.<id>`) - Relax to Recover (2)'s Revert.
            roundInstant: this.actor.system.effects?.slots?.[`instantRound.${maneuver.id}`] === true,
            // Heran Genes (2): "While you are below the Injured Health Threshold, you may use the Power Up Maneuver as an Instant" - once a Round.
            heranInstant: (maneuver.id === "power-up") && (this.actor.system.effects?.slots?.["heranGenes.powerInstant"] === true)
              && ["injured", "critical"].includes(effectThreshold(this.actor)),
            // Acrobat Star (1): "You may use the Flip Maneuver as an Instant Maneuver."
            flipInstant: (maneuver.id === "flip") && (this.actor.system.effects?.slots?.["flip.asInstant"] === true),
            // Glass Combat (3): "you may use the Movement Maneuver as an Instant Maneuver".
            glassInstant: Boolean(maneuver.movement) && (this.actor.system.effects?.slots?.["movement.glassInstant"] === true),
            // Burrowing Beast (5): "While you are in Cover, you may use the Movement Maneuver as an Instant Maneuver" - once a Round.
            burrowInstant: Boolean(maneuver.movement) && (((this.actor.system.effects?.slots?.["movement.burrowInstant"] === true)
              && Boolean(this.actor.system.battlefield?.cover?.active))
              // Underwater Beast (4): "If you are in the Underwater Battle Environment, you can use the Movement Maneuver as an Instant".
              || ((this.actor.system.effects?.slots?.["movement.underwaterInstant"] === true)
                && (this.actor.system.battlefield?.environment === "underwater-environment")
                && !((Number(this.actor.system.battlefield?.highEnvironment) || 0) > 0))
              // Mimicry of Bestial Movement (3): "You may use the Movement Maneuver as an Instant Maneuver" - once a Round.
              || (this.actor.system.effects?.slots?.["movement.pseudoInstant"] === true)),
            // The Manage window's Out of Sequence on, and this one within its Actions: "OOS" where its buttons were - used now, it
            // is used out of sequence (the user's, in place of Genetic Focus: Majins', Winged Beast's and Demonic Creativity's buttons).
            outOfSequence: fitsOutOfSequence(maneuver, outOfSequenceMode(this.actor)),
            // Off the group, unless the Maneuver has a reason of its own to be here.
            playable: (group.playable || this.#playableAlone(maneuver))
              && !this.#playedThrough(maneuver)
              && !this.#withoutAccess(maneuver),
            // Two different ways to be unable to play it, and the row says which:
            // out of uses is a limit of the Maneuver, out of Actions is a limit of
            // the round. Seen before clicking rather than after.
            exhausted: (maneuverUsesLeft(this.actor, maneuver) <= 0) && !this.#copiesToThrow(maneuver),
            unaffordable: this.#shortOfActions(maneuver),
            // What opens under the row: this character's description, then the
            // published entry. Rendered already open if it was left open, so the list
            // does not change height after the fact.
            ...maneuverEntry(maneuver),
            open: Boolean(this.#openSections[`maneuver-${maneuver.itemId}`]),
            // And why it cannot be played, if it cannot. Said as well as the entry
            // rather than instead of it: replacing the text answered "why is this
            // greyed out" at the cost of answering "what does it do".
            notes: [
              ((maneuverUsesLeft(this.actor, maneuver) <= 0) && !this.#copiesToThrow(maneuver))
                ? `No uses of this left this ${maneuver.usageLimit?.per ?? "encounter"}.`
                : "",
              this.#shortOfActions(maneuver) ? "No Actions left this round for this." : "",
              this.#playedThrough(maneuver),
              this.#withoutAccess(maneuver),
              group.playable || this.#playableAlone(maneuver)
                ? ""
                : (maneuver.type === "outOfSequence")
                ? "Played from the card of whatever offers it - nothing takes one from here."
                : (maneuver.type === "modifier")
                ? `Applied to ${(maneuver.baseManeuver ?? []).join(" or ") || "nothing yet"}`
                  + " when you use it, and offered as you declare that Maneuver."
                : "Played from the attack it answers, in chat."
            ].filter(Boolean),
            // Instant and Counter Maneuvers spend no Standard Action, so what they
            // cost is worth showing per type rather than assuming.
            actionLabel: MANEUVER_TYPES[maneuver.type].action
              ? `${maneuver.actionCost} ${MANEUVER_TYPES[maneuver.type].action}`
              : "—"
          }))
      }));
  }

  /**
   * The Signature Techniques tab: every Technique with its level, Profile, TP and KP, and what
   * the character has spent on them against what they have.
   *
   * "You can only possess 1 Ultimate Signature Technique. To possess more ... you must possess an
   * equal amount of Super Signature Techniques ... This does not count any Signature Techniques
   * gained from Transformation Traits." And "each Character can only possess 1 Dramatic
   * Finisher." Both are warned about, never refused - the builder's rule for everything over.
   */
  _prepareTechniques() {
    const actor = this.actor;
    const tier = actor.system.tierOfPower ?? 1;
    const buddyOnly = new Set(buddyOnlyTechniques(actor.items.contents, getTrait));
    const items = actor.items.filter(item => (item.type === "maneuver")
      && (item.system.tags ?? []).includes("signature") && !item.system.signatureTechnique)
      .sort((a, b) => a.name.localeCompare(b.name));

    const rows = items.map(item => {
      const sig = signatureOfTechnique(item);
      const built = isBuiltTechnique(item);
      const definition = definitionOf(item);
      const perTier = built ? (profileKiPerTierOf(sig.profile) + techniqueKiPerTierOf(sig)) : 0;
      const charging = actor.system.charging ?? {};
      const mandatory = (definition.advantages ?? []).filter(id => id === "mandatory-charge").length;
      const delayed = item.system.signature?.delayed;
      return {
        itemId: item.id,
        name: item.name,
        img: item.img,
        built,
        level: LEVELS_OF_TECHNIQUES[sig.level]?.label ?? "Super",
        profile: [PROFILES[sig.profile]?.label, SUPER_PROFILES[sig.superProfile]?.label].filter(Boolean).join(" + ")
          || (built ? "" : "Not built yet"),
        tp: built ? techniqueTPOf(sig) : "-",
        // Free TP: shown, and left out of what the character has spent.
        freeTip: (built && sig.freeTP) ? `${techniqueTPChargedOf(sig, this.actor.system.effects?.slots)} TP from the character, ${Math.min(sig.freeTP, techniqueTPOf(sig))} free` : "",
        kp: built ? `${perTier * tier}` : `${maneuverKiCost(definition, null, actor)}`,
        kpTip: built ? `${perTier}(T)` : "",
        buddyOnly: buddyOnly.has(item.id),
        refused: buddyOnly.has(item.id) ? "" : whyNotTechnique(actor, definition),
        charged: mandatory ? `Charged ${(charging.maneuverId === item.id) ? (Number(charging.uses) || 0) : 0} / ${2 * mandatory}` : "",
        delayed: Boolean(delayed?.messageId),
        fromTransformation: sig.fromTransformation,
        // Opened like a Maneuver row, to what it was built with; each summary on hover.
        open: Boolean(this.#openSections[`maneuver-${item.id}`]),
        ...featureLists(sig)
      };
    });

    // Quick Learner's Copied Techniques are not the character's: none of their TP, and not counted among their own.
    // Neither a Copied one nor a Genetic Donor's (Genetic Catalogue) is paid for with your TP.
    // Nor a Fusion's, taken from its Fused Characters: they come Free (the user's).
    const built = items.filter(isBuiltTechnique).filter(item => !item.getFlag?.("dbu-ttrpg", "copied") && !item.getFlag?.("dbu-ttrpg", "genetic")
      && !item.getFlag?.("dbu-ttrpg", "fusedCopy") && !item.getFlag?.("dbu-ttrpg", "fusedTechnique"))
      .map(signatureOfTechnique);
    // Nor Nameless Horde (4)'s 'Full Power' ones, given rather than made.
    const counted = built.filter(sig => !sig.fromTransformation && !sig.fullPower);
    const ultimates = counted.filter(sig => isUltimateLevel(sig.level)).length;
    const supers = counted.filter(sig => !isUltimateLevel(sig.level)).length;
    const dramatic = built.filter(sig => sig.level === "dramatic").length;
    const spent = built.reduce((sum, sig) => sum + techniqueTPChargedOf(sig, this.actor.system.effects?.slots), 0);
    const available = Number(actor.system.techniquePoints) || 0;
    // Nameless Horde (2): "You cannot create or otherwise gain Signature Techniques, except through the effects of Transformation
    // Traits" - those had before it, said (the user's).
    const barred = (actor.system.effects?.slots?.["namelessHorde.noSignature"] === true)
      ? built.filter(sig => !sig.fullPower && !sig.fromTransformation).length : 0;
    const warnings = [
      (spent > available) ? `${spent} TP spent on Techniques, and ${available} TP to spend.` : "",
      barred ? `${barred} Signature Technique${(barred === 1) ? "" : "s"} besides the 'Full Power' ones: Nameless Horde (2) - none may be created or gained.` : "",
      (ultimates > Math.max(1, supers)) ? `${ultimates} Ultimates for ${supers} Supers: one Ultimate more needs one Super more.` : "",
      (dramatic > 1) ? `${dramatic} Dramatic Finishers: a character may possess one.` : ""
    ].filter(Boolean);
    return {
      rows,
      spent,
      available,
      ultimates,
      ultimateCap: Math.max(1, supers),
      usedThisEncounter: ultimatesUsedBy(actor),
      encounterCap: ULTIMATES_PER_ENCOUNTER_CAP,
      warnings
    };
  }

  /**
   * Delete a Signature Technique. Asked first - a build is a lot to lose to a stray click - and a
   * charge being held for it is let go of with it, since there is nothing left to throw.
   */
  static async _onDeleteTechnique(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    const sure = await foundry.applications.api.DialogV2.confirm({
      window: { title: `Delete ${item.name}` },
      content: `<p>Delete ${Handlebars.escapeExpression(item.name)}? Its build is lost.</p>`,
      modal: true,
      rejectClose: false
    });
    if (!sure) return;
    if (this.actor.system.charging?.maneuverId === item.id) {
      const { cancelCharge } = await import("../use-maneuver.mjs");
      await cancelCharge(this.actor);
    }
    // A Delayed record still out: its Imminent marks go with it, since nothing is left to detonate.
    const record = item.system.signature?.delayed;
    if (record?.messageId) {
      const { requestActorUpdate } = await import("../chat.mjs");
      for (const uuid of record.targets ?? []) {
        const target = fromUuidSync(uuid);
        if (!target) continue;
        const marks = (target.getFlag?.("dbu-ttrpg", "imminent") ?? []).filter(mark => mark.itemId !== item.id);
        await requestActorUpdate(target, { "flags.dbu-ttrpg.imminent": marks });
      }
    }
    return item.delete();
  }

  /** Detonate a Delayed Technique's Imminent: an Instant Maneuver. */
  static async _onDetonateTechnique(event, target) {
    return detonateTechnique(this.actor, target.dataset.itemId);
  }

  /** New Signature Technique: a blank Super, opened on its Sig Creation tab. */
  /**
   * The Unique Abilities tab: each one, with its type, what using it costs and what it cost in TP - and the
   * TP spent on them and on the Techniques together, against what the character has.
   */
  async #prepareUniqueAbilities(techniques) {
    const { UNIQUE_TYPES, isUniqueAbility, uniqueTypeOf, uniqueTPOf, grantedUniques, boughtTraits } = await import("../unique.mjs");
    const { definitionOf } = await import("../use-maneuver.mjs");
    const { printedLines } = await import("../effects/traits.mjs");
    const actor = this.actor;
    const items = actor.items.filter(isUniqueAbility).sort((a, b) => a.name.localeCompare(b.name));
    // Marvelous Magic (4)'s mode - the Warlock's (use-maneuver.mjs marvelousMode).
    const marvelous = marvelousMode(actor);
    const rowOf = (item, grantedBy = "") => {
      const unique = item.system.unique;
      const tp = grantedBy ? { total: 0 } : uniqueTPOf(unique, actor.system.effects?.slots);
      return {
        itemId: item.id,
        // Given by an Active Buddy - the Oracle Fish's Precognition: used from here, not bought, not edited.
        grantedBy,
        // Applied until it is not paid for - the Atmospheric Bubble - and the Sphere it was applied in.
        applied: Boolean((unique.sustained || unique.multiForm) && unique.applied),
        // A State it put you in: left by using it again, or by its upkeep's Stop - not from here.
        toggles: Boolean(item.system.togglesState),
        // Removed as an Instant - Cage of Light.
        instant: Boolean(unique.instantRelease),
        // A Counter is played from the attack's card: Respond, or - Barrier - once it has hit.
        playedFrom: unique.barrier ? "the attack's card, once it has hit you"
          : unique.cyclone ? "the card of your Energy Attack that missed everyone"
          : unique.dodgesExploits ? "beside an Exploit you triggered"
          : unique.dashes ? "the Knockback Clash you won"
          : "Respond on the card of the attack aimed at you",
        area: unique.area,
        // Binding: who it holds.
        held: unique.binds ? (fromUuidSync(unique.boundUuid ?? "")?.name ?? "") : "",
        usesGranted: Boolean(grantedBy) && !["counter", "outOfSequence"].includes(item.system.type),
        libraryId: unique.libraryId,
        name: item.name,
        // A Counter or an Out-of-Sequence one is played from the card it answers, not from here - as the
        // Maneuvers tab's are.
        playable: !["counter", "outOfSequence"].includes(item.system.type),
        // Manage's As Instant on: its Instant button too - a Unique Ability is a Maneuver (the user's, 2026-11-28).
        instantMode: !grantedBy && fitsAsInstant(definitionOf(item), instantMode(actor)),
        instantCost: instantActionCost(definitionOf(item), instantMode(actor)),
        // Marvelous Magic (4)'s mode on: a Magical one, a Standard Maneuver of 1 Action - in the yellow box, made as an Instant.
        marvelous: !grantedBy && marvelous.on && fitsMarvelous(item, uniqueTypeOf(unique), marvelous),
        maneuverType: MANEUVER_TYPES[item.system.type]?.label ?? item.system.type,
        type: UNIQUE_TYPES[uniqueTypeOf(unique)]?.label ?? UNIQUE_TYPES[unique.uaType]?.label ?? "",
        kp: maneuverKiCost(definitionOf(item), null, actor),
        actions: MANEUVER_TYPES[item.system.type]?.action
          ? `${item.system.actionCost} ${MANEUVER_TYPES[item.system.type].action.charAt(0).toUpperCase()}`
            + `${MANEUVER_TYPES[item.system.type].action.slice(1)} Action${(item.system.actionCost === 1) ? "" : "s"}`
          : "No Action",
        tp: tp.total,
        prerequisite: unique.prerequisite,
        advancements: unique.advancements.filter(entry => entry.bought).map(entry => ({ label: entry.name, tip: entry.text })),
        restrictions: unique.restrictions.filter(entry => entry.applied).map(entry => ({ label: entry.name, tip: entry.text })),
        lines: printedLines(item.system.text || "").map(line => ({ text: line, bullet: /^[*\u2022]/.test(line), gap: !line })),
        // The Resource it gives, set a stack at a time under its entry - Body Change's Unfamiliar (the user's).
        resource: uniqueResource(actor, unique.libraryId),
        // Powerful Barrier's Might Clash, opened from here.
        barrierClash: !grantedBy && boughtTraits(unique, getTrait).some(trait => trait.barrierClash === true),
        // Solid Bubble's Might Clash, while its Protective Bubble is a Sphere.
        bubbleClash: !grantedBy && Boolean(bubbleOf(actor)?.magnitude) && boughtTraits(unique, getTrait).some(trait => trait.solidBubble === true)
          ? { rank: Math.ceil((Number(actor.system.tierOfPower) || 1) / 2) } : null,
        // Copy Being: the Maximums kept while a copy of somebody else's sheet is used.
        kept: (unique.keepsPools && !grantedBy) ? { ...unique.kept } : null,
        // Fake Moon: the False Moon standing, and its Rounds left - none counted for the rest of the Encounter.
        // Finish Sign: the Signature Technique declared, released as an Instant from here.
        finish: (unique.finishSign && unique.finishTechnique)
          ? { technique: this.actor.items.get(unique.finishTechnique)?.name ?? "" } : null,
        // Trap Attack: the Signature Technique stored, and its Spring buttons.
        trap: unique.trapAttack && unique.trapTechnique ? { name: unique.trapName || "" } : null,
        // Tornado Attack: Spin to Win's Thrust, while Spinning.
        spinToWin: unique.tornado && Boolean(actor.getFlag?.("dbu-ttrpg", "spinning")?.spinToWin)
          && !actor.getFlag("dbu-ttrpg", "spinning").ending,
        // Threaded Energy, applied: its Explosive Web's strike, and Web Save's Instant.
        web: (unique.explosiveWeb && unique.applied) ? { save: boughtTraits(unique, getTrait).some(trait => trait.webSave === true) } : null,
        // Technique Block: the Signature Technique it answers, written as it is named.
        blocks: unique.techniqueBlock ? { name: unique.blockedName ?? "" } : null,
        // Super Ghost Kamikaze Attack: the Ghosts standing, each to Explode from here.
        ghosts: unique.kamikaze ? (Number(unique.ghosts) || 0) : 0,
        // Shapeshift, applied: the shape and its turns left.
        shape: (unique.shapeshift && unique.applied) ? [
          unique.shapeForm ? `A ${unique.shapeForm.charAt(0).toUpperCase()}${unique.shapeForm.slice(1)}` : "",
          unique.shapeSize ? (DBUCharacterData.SIZES[unique.shapeSize]?.label ?? "") : "",
          ...(unique.shapeSwaps ?? []).map(swap => `${swap.name} for ${swap.from}`),
          unique.shapeLeft ? `${unique.shapeLeft} turn${(unique.shapeLeft === 1) ? "" : "s"} left` : ""
        ].filter(Boolean).join(" · ") : "",
        // Vehicle Shift, Weapon Shift: its Destroyed button.
        shapeObject: (unique.shapeshift && unique.applied && ["vehicle", "weapon"].includes(unique.shapeForm))
          ? ((unique.shapeForm === "vehicle") ? "Vehicle" : "Weapon") : "",
        // Weapon Shift: wielded, and by whom.
        shapeWeapon: (unique.shapeshift && unique.applied && (unique.shapeForm === "weapon"))
          ? { wielder: unique.shapeWielder ? (fromUuidSync(unique.shapeWielder)?.name ?? "Someone") : "" } : null,
        // Portal Creation: the Portals held, dismissed as an Instant, and the next Maneuver through them.
        portals: (unique.portals && !grantedBy) ? { held: Number(unique.portalsHeld) || 0, max: portalsMaxOf(unique),
          through: Boolean(actor.getFlag?.("dbu-ttrpg", "throughPortal")) } : null,
        moon: (unique.fakeMoon && unique.applied) ? { label: (Number(unique.moonLeft) || 0)
          ? `${unique.moonLeft} Combat Round${(unique.moonLeft === 1) ? "" : "s"} left` : "Until the end of the Encounter" } : null,
        // Cage of Light, standing: its Life Point reductions and its Might Clash, at the one targeted.
        cage: Boolean(unique.cage && unique.applied) && (() => {
          const might = Number(actor.system.might) || 0;
          return { dodged: Math.ceil(might / 4), perimeter: 2 * might };
        })(),
        open: Boolean(this.#openSections[`maneuver-${item.id}`])
      };
    };
    const rows = items.map(item => rowOf(item));
    // Marvelous Magic's mode on: those it reaches first, one yellow box (the owner's).
    if (marvelous.on) rows.sort((a, b) => Number(Boolean(b.marvelous)) - Number(Boolean(a.marvelous)));
    for (const buddy of activeBuddies(actor.items.contents)) {
      for (const id of grantedUniques(buddy, actor.items, (item, key) => buddyHeader(item, getTrait, key))) {
        const trait = getTrait(id);
        if (trait) rows.push(rowOf(await grantedUniqueItem(actor, trait), buddy.name));
      }
    }
    const spent = rows.reduce((sum, row) => sum + row.tp, 0);
    // Profile Buyout (an Optional Rule): the Profiles bought, 2 TP each, paid out of the same TP.
    const profiles = profileBuyoutSpent(actor);
    const together = spent + (techniques?.spent ?? 0) + profiles;
    const available = techniques?.available ?? 0;
    // Said, never refused - as the Techniques' own overspending is.
    const warning = (together > available)
      ? `${together} TP spent on Unique Abilities${profiles ? ", Techniques and Profiles" : " and Techniques"}, and ${available} TP to spend.` : "";
    return { rows, spent, together, available, warning, marvelous: marvelous.open ? marvelous : null };
  }

  /**
   * A published Unique Ability, gained: picked from the library, its type chosen where it lists both - "the
   * category can be chosen when gaining the Unique Ability" - and "upon attempting to gain a Unique Ability,
   * you may apply any relevant Restriction". Its Advancements come with it, none bought.
   */
  /** A Unique Ability an Active Buddy gives access to, used from its row - the Oracle Fish's Precognition. */
  static async _onUseGrantedUnique(event, target) {
    const trait = getTrait(target.dataset.uniqueId);
    if (!trait) return;
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    return useManeuver(this.actor, definitionOf(await grantedUniqueItem(this.actor, trait)));
  }

  /**
   * Powerful Barrier: "you may make a Might Clash against the attacking Character but reduce your Dice Score by 1(T) for
   * every Energy Charge applied to that Attacking Maneuver." Against the one targeted; the Charges asked.
   */
  static async _onBarrierClash(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const attacker = Array.from(game.user.targets ?? []).map(token => token.actor)
      .find(other => other && (other.uuid !== this.actor.uuid)) ?? null;
    if (!item) return;
    if (!attacker) return ui.notifications.warn("Target the attacking Character first.");
    const charges = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${this.actor.name} - Powerful Barrier` },
      content: `<label class="dbu-wager"><span>Energy Charges</span>
        <input type="number" name="charges" value="0" min="0" step="1" autofocus/>
        <em>${Handlebars.escapeExpression(attacker.name)}'s attack</em></label>`,
      buttons: [
        { action: "clash", label: "Might Clash", default: true, callback: (ev, button, dialog) =>
          Math.max(0, Math.floor(Number(dialog.element.querySelector('input[name="charges"]')?.value) || 0)) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!Number.isFinite(charges)) return;
    const tier = Math.max(1, this.actor.system.tierOfPower ?? 1);
    const { postMightClash } = await import("../chat.mjs");
    return postMightClash(this.actor, attacker, {
      maneuverName: "Powerful Barrier",
      reason: `Win and ${attacker.name}'s attack cannot target those on your Bound Squares.`,
      ...(charges ? { rowsFor: { [this.actor.uuid]: [{ label: `${charges} Energy Charge${(charges === 1) ? "" : "s"}`,
        value: -charges * tier }] } } : {})
    });
  }

  /** Solid Bubble: the Might Clash against an Opponent coming into the Protective Bubble, or one it is moved against. */
  static async _onBubbleClash() {
    const opponent = Array.from(game.user.targets ?? []).map(token => token.actor).find(other => other && (other.uuid !== this.actor.uuid)) ?? null;
    if (!opponent) return ui.notifications.warn("Target the Opponent at the edge of your Protective Bubble first.");
    const { postMightClash } = await import("../chat.mjs");
    return postMightClash(this.actor, opponent, { maneuverName: "Solid Bubble",
      reason: `Win and ${opponent.name} stays out: their movement ends beside the Bubble, or yours pushes them along. Lose and they may enter it as if it `
        + "was unoccupied, until they leave it or it is destroyed." });
  }

  /** Copy Being: the Maximums kept, written in from this sheet as it stands. */
  static async _onRecordKept(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    const { life, ki, capacity } = this.actor.system;
    return item.update({ "system.unique.kept": { life: Number(life?.max) || 0, ki: Number(ki?.max) || 0,
      capacity: Number(capacity?.max) || 0 } });
  }

  /** Hidden from everyone this user has targeted - what the Special Maneuvers that hide would do, by hand for now. */
  static async _onHideFromTargets() {
    const aimed = Array.from(game.user.targets ?? []).map(token => token.actor)
      .filter(other => other && (other.uuid !== this.actor.uuid));
    if (!aimed.length) return ui.notifications.warn("Target the ones to be Hidden from first.");
    const { hideFrom } = await import("../hidden.mjs");
    for (const other of aimed) await hideFrom(this.actor, other);
  }

  /** No longer Hidden from one of them, by hand. */
  static async _onRevealTo(event, target) {
    const seeker = fromUuidSync(target.dataset.uuid);
    const { revealTo } = await import("../hidden.mjs");
    if (seeker) return revealTo(this.actor, seeker);
    const { hiddenEntries } = await import("../hidden.mjs");
    return this.actor.update({ "system.hiddenFrom": hiddenEntries(this.actor).filter(entry => entry.uuid !== target.dataset.uuid) });
  }

  /** The one targeted, for an effect aimed from a row. */
  #targeted() {
    const other = Array.from(game.user.targets ?? []).map(token => token.actor)
      .find(each => each && (each.uuid !== this.actor.uuid)) ?? null;
    if (!other) ui.notifications.warn("Target a token first.");
    // Hidden: "that enemy cannot target you with any Maneuver or effect".
    else if ((other.system?.hiddenFrom ?? []).some(entry => entry.uuid === this.actor.uuid)) {
      ui.notifications.warn(`${other.name} is Hidden from ${this.actor.name}.`);
      return null;
    }
    return other;
  }

  /**
   * Cage of Light's Life Point reductions, at the one targeted: "1/4 (rounded up) of your Might whenever they would
   * successfully dodge an Attacking Maneuver"; "double your Might" moving onto a Square adjacent to its perimeter.
   */
  static async _onCageHit(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const who = this.#targeted();
    if (!item || !who) return;
    const might = Number(this.actor.system.might) || 0;
    const dodged = target.dataset.kind === "dodged";
    const { reduceLifePoints } = await import("../chat.mjs");
    return reduceLifePoints(who, dodged ? Math.ceil(might / 4) : 2 * might,
      { reason: `${item.name}, ${dodged ? "a Dodge inside it" : "its perimeter"}` });
  }

  /** Cage of Light: "Characters can attempt to enter or exit the Cage ... by making a Might Clash against you." */
  static async _onCageClash(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const who = this.#targeted();
    if (!item || !who) return;
    const { postMightClash } = await import("../chat.mjs");
    return postMightClash(who, this.actor, {
      maneuverName: item.name,
      reason: `Win and ${who.name} crosses the Cage.`
    });
  }

  /**
   * A Resource the table gives and takes, a stack at a time - Unfamiliar, and from the Combat tab's Resources list every
   * row there: the Diminishing counters and the Super Stacks are kept elsewhere on the character, and stepped there.
   */
  static async _onStepResource(event, target) {
    const key = target.dataset.resource;
    const step = Number(target.dataset.step) || 0;
    const system = this.actor.system;
    if (key === "diminishing.defense") {
      return this.actor.update({ "system.diminishingDefense": Math.max(0, (Number(system.diminishingDefense) || 0) + step) });
    }
    if (key === "superStack") {
      return this.actor.update({ "system.superStacks": Math.max(0, Math.min(DBUCharacterData.MAX_SUPER_STACKS,
        (Number(system.superStacks) || 0) + step)) });
    }
    if (key === "diminishing.offense") {
      // A stack is an attack past the round's free ones: added past them, taken off while there is one.
      const attacks = Number(system.attacksThisRound) || 0;
      const stacks = system.diminishing?.offense?.stacks ?? 0;
      const free = stacks ? (attacks - stacks) : Math.max(attacks, DBUCharacterData.FREE_ATTACKS_PER_ROUND);
      return this.actor.update({ "system.attacksThisRound": Math.max(0, free + Math.max(0, stacks + step)) });
    }
    const now = Number(this.actor.system.resources?.[key]?.stacks) || 0;
    const { setResource } = await import("../chat.mjs");
    return setResource(this.actor, key, Math.max(0, now + (Number(target.dataset.step) || 0)));
  }

  /** An applied Unique Ability stopped - the Atmospheric Bubble, where there is no turn to stop it at. */
  /** Finish Sign, released: "As an Instant Maneuver, you can lose all stacks of Finisher, stop declaring...". */
  static async _onReleaseFinish(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system?.unique?.finishTechnique) return;
    const { whyNotAnotherInstant, recordManeuverType } = await import("../maneuvers.mjs");
    const blocked = whyNotAnotherInstant(this.actor);
    if (blocked) return ui.notifications.warn(`${this.actor.name}: ${blocked}`);
    const { releaseFinishSign } = await import("../chat.mjs");
    await releaseFinishSign(this.actor, item);
    return recordManeuverType(this.actor, "instant");
  }

  /** Fake Moon: the False Moon destroyed - "you apply the effects as if it disappeared". */
  /** Trap Attack: its stored Technique sprung - out of sequence, or as an Instant. */
  static async _onSpringTrap(event, target) {
    const { springTrap } = await import("../chat.mjs");
    return springTrap(this.actor, this.actor.items.get(target.dataset.itemId), target.dataset.kind === "instant");
  }

  /** Spin to Win: the Movement ended beside an Opponent while Spinning - the Thrust, out of sequence. */
  static async _onSpinToWin() {
    const { spinToWin } = await import("../chat.mjs");
    return spinToWin(this.actor);
  }

  /** Threaded Energy: an Opponent through the Explosive Web - its Basic Attack, out of sequence. */
  static async _onWebStrike(event, target) {
    const { webStrike } = await import("../chat.mjs");
    return webStrike(this.actor, this.actor.items.get(target.dataset.itemId));
  }

  /** Web Save: a willing Ally moved along the web, as an Instant. */
  static async _onWebSave(event, target) {
    const { webSave } = await import("../chat.mjs");
    return webSave(this.actor, this.actor.items.get(target.dataset.itemId));
  }

  /** A Kamikaze Ghost goes off: its Basic Attack, out of sequence, and it is Defeated. */
  static async _onExplodeGhost(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    const { explodeGhost } = await import("../chat.mjs");
    return explodeGhost(this.actor, item);
  }

  /** A Kamikaze Ghost Defeated some other way: one fewer. */
  static async _onGhostGone(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const left = Number(item?.system?.unique?.ghosts) || 0;
    if (left) return item.update({ "system.unique.ghosts": left - 1 });
  }

  /** Vehicle Shift, Weapon Shift: the shape destroyed except by Damage - Life 1 below the next Health Threshold, Shapeshift ended. */
  static async _onShapeDestroyed(event, target) {
    const { shapeDestroyed } = await import("../chat.mjs");
    return shapeDestroyed(this.actor, target.dataset.itemId);
  }

  /** Weapon Shift: wielded by a character with you in their Melee Range, and no longer. */
  static async _onWieldShape(event, target) {
    const { wieldShape } = await import("../chat.mjs");
    return wieldShape(this.actor, target.dataset.itemId);
  }

  static async _onUnwieldShape(event, target) {
    const { unwieldShape } = await import("../chat.mjs");
    return unwieldShape(this.actor, target.dataset.itemId);
  }

  /** Portal Creation: "can dismiss any number of Portals as an Instant Maneuver". */
  static async _onDismissPortals(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const held = Number(item?.system?.unique?.portalsHeld) || 0;
    if (!held) return;
    const { whyNotAnotherInstant, recordManeuverType } = await import("../maneuvers.mjs");
    const blocked = whyNotAnotherInstant(this.actor);
    if (blocked) return ui.notifications.warn(`${this.actor.name}: ${blocked}`);
    const counts = Array.from({ length: held }, (_, i) => i + 1);
    const chosen = (held === 1) ? "1" : await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: "Dismiss Portals" },
      content: "<p>How many?</p>",
      buttons: [...counts.map(n => ({ action: String(n), label: String(n) })), { action: "cancel", label: "Cancel" }],
      rejectClose: false
    });
    const gone = Number(chosen) || 0;
    if (!gone) return;
    await item.update({ "system.unique.portalsHeld": held - gone });
    if ((held - gone) <= 0) await this.actor.unsetFlag("dbu-ttrpg", "throughPortal");
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="dbu-settled-note">${gone} Portal${(gone === 1) ? "" : "s"} dismissed.</div>` });
    return recordManeuverType(this.actor, "instant");
  }

  /** The next Movement or Attacking Maneuver through a Portal: "as if they were the same Square". */
  static async _onThroughPortal() {
    if (this.actor.getFlag("dbu-ttrpg", "throughPortal")) return this.actor.unsetFlag("dbu-ttrpg", "throughPortal");
    return this.actor.setFlag("dbu-ttrpg", "throughPortal", true);
  }

  static async _onDestroyMoon(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const { falseMoonGone } = await import("../chat.mjs");
    return falseMoonGone(this.actor, item, "is destroyed");
  }

  static async _onStopUnique(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system?.unique?.applied || item.system.togglesState) return;
    // Binding: "You can also remove the effects of Binding as an Instant Maneuver." Cage of Light: "you can remove the
    // Cage as an Instant Action."
    // Multi-Form Technique's erasing is "an Instant Maneuver during your turn".
    if (item.system.unique.multiForm && game.combat?.started && !isTheirTurn(this.actor)) {
      return ui.notifications.warn(`${this.actor.name}: only during your own turn.`);
    }
    if (item.system.unique.binds || item.system.unique.instantRelease) {
      const { whyNotAnotherInstant, recordManeuverType } = await import("../maneuvers.mjs");
      const blocked = whyNotAnotherInstant(this.actor);
      if (blocked) return ui.notifications.warn(`${this.actor.name}: ${blocked}`);
      if (item.system.unique.binds) {
        const { releaseBinding } = await import("../chat.mjs");
        await releaseBinding(this.actor, item);
      } else {
        await item.update({ "system.unique.applied": false });
        const { endSustained } = await import("../chat.mjs");
        await endSustained(this.actor, item);
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: `<div class="dbu-settled-note">${Handlebars.escapeExpression(item.name)} is removed.</div>` });
      }
      return recordManeuverType(this.actor, "instant");
    }
    await item.update({ "system.unique.applied": false });
    {
      const { endSustained } = await import("../chat.mjs");
      await endSustained(this.actor, item);
    }
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="dbu-settled-note">${Handlebars.escapeExpression(item.name)} stops.</div>` });
  }

  static async _onAddUniqueAbility() {
    if (!this.isEditable) return;
    const escape = Handlebars.escapeExpression;
    const { uniqueItemFrom } = await import("../unique.mjs");
    const library = traitsOfKind("unique").filter(trait => !trait.owner);
    if (!library.length) {
      ui.notifications.info("There are no Unique Abilities to add yet.");
      return;
    }
    // A search, as the Advantages and Disadvantages are found (the user's): in alphabetical order, no groups (the
    // user's), the ones already held named and not offered twice.
    const { pickedName, wireNameSearch } = await import("../search.mjs");
    const held = new Set(this.actor.items.filter(item => (item.type === "maneuver") && item.system.unique?.libraryId)
      .map(item => item.system.unique.libraryId));
    const sorted = [...library].sort((a, b) => a.name.localeCompare(b.name));
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog", "dbu-ua-search"],
      window: { title: `${this.actor.name} - Add Unique Ability` },
      position: { width: 420 },
      content: `<div class="gear-add-quality">
        <input type="text" class="gear-quality-search" data-feature-search autocomplete="off" autofocus
               placeholder="Type a Unique Ability"/>
        <ol class="gear-quality-list" data-feature-list>
          ${sorted.map(trait => `<li class="gear-quality-option${held.has(trait.id) ? " blocked" : ""}"
            data-feature-option="${escape(trait.id)}" data-name="${escape(trait.name)}"
            data-tooltip="${escape(held.has(trait.id) ? "Already held" : (trait.description ?? ""))}">${escape(trait.name)}
            <span class="gear-quality-cost">${escape(String(trait.tpCost ?? 0))} TP</span></li>`).join("")}
          <li class="gear-quality-none" data-feature-none hidden>None starts with that.</li>
        </ol></div>`,
      buttons: [
        { action: "add", label: "Add", default: true, callback: (ev, button, dialog) =>
          pickedName(dialog.element.querySelector("[data-feature-search]"), dialog.element.querySelector("[data-feature-list]"))
            || null },
        { action: "cancel", label: "Cancel" }
      ],
      render: (event, dialog) => {
        const root = dialog.element;
        wireNameSearch(root.querySelector("[data-feature-search]"), root.querySelector("[data-feature-list]"), {
          alwaysOpen: true, onSubmit: () => root.querySelector('button[data-action="add"]')?.click() });
      },
      rejectClose: false
    });
    const definition = library.find(trait => trait.id === picked);
    if (!definition) return;
    if (held.has(definition.id)) {
      ui.notifications.warn(`${this.actor.name} already has ${definition.name}.`);
      return;
    }
    const children = traitsOfKind("unique", definition.id);

    let chosenType = "";
    if (definition.uaType === "both") {
      chosenType = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${definition.name} - Type` },
        content: "",
        buttons: [{ action: "technical", label: "Technical" }, { action: "magical", label: "Magical" },
          { action: "cancel", label: "Cancel" }],
        rejectClose: false
      });
      if (!["technical", "magical"].includes(chosenType)) return;
    }

    let applied = [];
    const restrictions = children.filter(child => child.restriction === true);
    if (restrictions.length) {
      const chosen = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${definition.name} - Restrictions` },
        content: restrictions.map(child => `<label class="dbu-respond-option" data-tooltip="${escape(child.text ?? "")}">
          <input type="checkbox" name="${escape(child.id)}"/> <span class="dbu-respond-name">${escape(child.name)}</span>
          <span class="dbu-respond-source">-${escape(String(child.reduction ?? 0))} TP</span></label>`).join(""),
        buttons: [
          { action: "gain", label: "Gain", default: true, callback: (ev, button, dialog) =>
            restrictions.filter(child => dialog.element.querySelector(`input[name="${child.id}"]`)?.checked).map(child => child.id) },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!Array.isArray(chosen)) return;
      applied = chosen;
    }
    // Each applied one's choice, where it asks one - Limited Creation's kind of Item.
    const choices = {};
    const { askRestrictionChoice } = await import("../unique-ask.mjs");
    for (const id of applied) {
      const choice = await askRestrictionChoice(children.find(child => child.id === id), null);
      if (choice === null) return;
      choices[id] = choice;
    }

    return this.actor.createEmbeddedDocuments("Item", [uniqueItemFrom(definition, children, { chosenType, applied, choices })]);
  }

  static async _onNewTechnique() {
    if (!this.isEditable) return;
    const { whyNoNewTechnique } = await import("../full-power.mjs");
    const why = whyNoNewTechnique(this.actor);
    if (why) return ui.notifications.warn(why);
    const [item] = await this.actor.createEmbeddedDocuments("Item", [{
      name: "New Signature Technique",
      type: "maneuver",
      img: "icons/magic/lightning/bolt-strike-blue.webp",
      system: { type: "standard", attacking: true, requiresTarget: true, tags: ["signature"],
        signature: { level: "super" } }
    }]);
    item?.sheet?.render(true);
  }

  /**
   * Group the derived Skills under the Attribute that governs them, in the order the
   * Attributes themselves are listed. Force and Tenacity govern none, so they are
   * left out rather than shown empty.
   */
  /** A listed Specialty ticked or unticked: the Skill's field holds the keys, comma-separated. */
  static async _onToggleSpecialty(event, target) {
    const key = target.dataset.skill;
    const skill = (this.actor.system.skillTable ?? DBUCharacterData.SKILLS)[key];
    if (!skill?.specialties) return;
    const held = new Set(DBUCharacterData.specialtiesHeld(skill, this.actor.system.skillSpecializations?.[key]));
    if (target.checked) held.add(target.dataset.specialty);
    else held.delete(target.dataset.specialty);
    const ordered = Object.keys(skill.specialties).filter(each => held.has(each));
    return this.actor.update({ [`system.skillSpecializations.${key}`]: ordered.join(",") });
  }

  _prepareSkillGroups(workings = {}) {
    // Each Skill carries the table for its own roll. The roll, not the Bonus: what the
    // sheet shows is what the button rolls, and the Bonus is a row inside it.
    const skills = Object.values(this.actor.system.skills)
      // One sum: its Score, Ranks and Size, then every effect on the Bonus or the Check alike (the user's) - breakdown.mjs.
      .map(skill => ({ ...skill, workings: skillWorkingsTable(this.actor.system, skill.key) || (workings[`skill.${skill.key}`] ?? ""),
        // Its Critical Target beside its Bonus, as Strike's and Dodge's (the user's) - marked where an effect lowered it.
        critical: skillCriticalTarget(this.actor, skill.key) ?? (Number(this.actor.system.criticalTarget) || 10),
        criticalLowered: (skillCriticalTarget(this.actor, skill.key) ?? 99) < (Number(this.actor.system.criticalTarget) || 10) }));
    return Object.keys(this.actor.system.attributes)
      .map(attribute => ({
        attribute,
        label: attribute.charAt(0).toUpperCase() + attribute.slice(1),
        skills: skills.filter(skill => skill.attribute === attribute)
      }))
      .filter(group => group.skills.length > 0);
  }

  /**
   * Flatten each progression row into the flags the template needs, so the markup
   * does not have to nest conditionals. Each option unlocks exactly one column and
   * fixes the rest: Attribute Addition the stat cells, Talent Addition the talent,
   * Skill Improvement the rank slots. Character Perk unlocks none of them, and TP is
   * always derived from the option rather than entered by hand.
   */
  _prepareProgressionRows() {
    const SKILLS = this.actor.system.skillTable ?? DBUCharacterData.SKILLS;
    // A Talent Addition row names the Talent taken at that Level - every Talent written, by Category - and the Talent is
    // put on the character from it (talents.mjs syncProgressionTalents).

    const powerLevel = this.actor.system.powerLevel;
    const progression = this.actor.system.progression;

    // Ranks already committed to each Skill *before* each row, walking the table in
    // level order. A Rank must have been legal when it was earned, so the cap for a
    // row is the one for its own Level's Tier of Power, applied to the Ranks that
    // existed at that point - reaching a higher Level later does not retroactively
    // legalise an assignment. This tally therefore ignores the current Power Level.
    const ranksBeforeRow = [];
    const tally = {};
    for (const key of this.actor.system.racialSkillRanks) {
      if (key) tally[key] = (tally[key] ?? 0) + 1;
    }
    for (const entry of progression) {
      ranksBeforeRow.push({ ...tally });
      if (entry.choice !== "Skill Improvement") continue;
      for (const key of this.actor.system.rowSkillRanks?.(entry) ?? entry.skillRanks) {
        if (key) tally[key] = (tally[key] ?? 0) + 1;
      }
    }
    // And each Attribute's Score going into each row, the same way: 1, the race's, and every row's points above it - the
    // Score the Attribute Addition's window measures against that row's own cap.
    const attributeKeys = Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS);
    const scoresBeforeRow = [];
    const scores = Object.fromEntries(attributeKeys.map(key => [key, 1 + DBUCharacterData.racialIncreaseFor(
      this.actor.system.race, this.actor.system.racialAttributeChoices ?? [], key)]));
    for (const entry of progression) {
      scoresBeforeRow.push({ ...scores });
      for (const key of attributeKeys) scores[key] += Number(entry.attributes?.[key]) || 0;
    }

    return progression.map((entry, index, rows) => {
      const isAttributeAddition = entry.choice === "Attribute Addition";
      const isSkillImprovement = entry.choice === "Skill Improvement";
      const isTalentAddition = entry.choice === "Talent Addition";

      return {
        entry,
        index,
        isAttributeAddition,
        isSkillImprovement,
        isTalentAddition,
        // A level spans several rows; mark the first so the table can rule them off.
        firstOfLevel: (index === 0) || (rows[index - 1].lvl !== entry.lvl),
        // Rows above the character's current Power Level are not earned yet and do
        // not count toward the TP total.
        reached: entry.lvl <= powerLevel,
        talentGroups: isTalentAddition ? talentChoicesFor(this.actor, entry) : [],
        // Every row's seven Attribute points and its Skill Rank slots - 6 for the Level 1 Skill Improvement, 4 otherwise -
        // carried as hidden fields; the windows write them.
        attributeFields: attributeKeys.map(key => ({ key, name: `system.progression.${index}.attributes.${key}`,
          value: Number(entry.attributes?.[key]) || 0 })),
        skillRanks: Array.from({ length: DBUCharacterData.skillRankSlotsFor(entry, this.#minionMade()) }, (unused, slot) => ({
          name: `system.progression.${index}.skillRanks.${slot}`,
          value: entry.skillRanks[slot] ?? ""
        })),
        // "Adversaries do not gain Skill Improvements": not offered on an Adversary's row, but where one is chosen already.
        offerSkill: !isAdversary(this.actor) || isSkillImprovement,
        // The Benefits cell's button: what was chosen, said - and what its window needs.
        benefit: this.#unlimited(isAttributeAddition ? DBUCharacterSheet.#attributeBenefit(entry, scoresBeforeRow[index])
          : isSkillImprovement ? DBUCharacterSheet.#skillBenefit(entry, ranksBeforeRow[index], SKILLS, false, this.#minionMade()) : null)
      };
    });
  }

  /**
   * The Character Perks list's rows: each the table's Choice at a Level of its own - its window measured at that Level's cap,
   * against the Scores and Ranks of the table's rows up to that Level and the Perks above it there too.
   */
  #prepareCharacterPerks() {
    const SKILLS = this.actor.system.skillTable ?? DBUCharacterData.SKILLS;
    const system = this.actor.system;
    const powerLevel = system.powerLevel;
    const attributeKeys = Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS);
    const perks = system.characterPerks ?? [];
    return perks.map((entry, index) => {
      const lvl = DBUCharacterData.perkLevel(entry, powerLevel);
      const rows = (system.progression ?? []).filter(row => row.lvl <= lvl);
      const above = perks.slice(0, index).filter(perk => DBUCharacterData.perkLevel(perk, powerLevel) <= lvl);
      const scores = Object.fromEntries(attributeKeys.map(key => [key, 1
        + DBUCharacterData.racialIncreaseFor(system.race, system.racialAttributeChoices ?? [], key)
        + rows.reduce((total, row) => total + (Number(row.attributes?.[key]) || 0), 0)
        + above.filter(perk => perk.choice === "Attribute Addition").reduce((total, perk) => total + (Number(perk.attributes?.[key]) || 0), 0)]));
      const ranks = {};
      for (const key of [...(system.racialSkillRanks ?? []),
        ...rows.filter(row => row.choice === "Skill Improvement").flatMap(row => row.skillRanks),
        ...above.filter(perk => perk.choice === "Skill Improvement").flatMap(perk => perk.skillRanks ?? [])]) {
        if (key) ranks[key] = (ranks[key] ?? 0) + 1;
      }
      const before = { scores, ranks };
      const at = { ...entry, lvl };
      return {
        entry,
        index,
        lvl,
        // Its Level not reached yet: shown as the table's rows are, and counting for nothing.
        reached: lvl <= powerLevel,
        isTalentAddition: entry.choice === "Talent Addition",
        talentGroups: (entry.choice === "Talent Addition") ? talentChoicesFor(this.actor, entry) : [],
        attributeFields: attributeKeys.map(key => ({ key, name: `system.characterPerks.${index}.attributes.${key}`,
          value: Number(entry.attributes?.[key]) || 0 })),
        skillRanks: Array.from({ length: DBUCharacterData.SKILL_RANK_SLOTS }, (unused, slot) => ({
          name: `system.characterPerks.${index}.skillRanks.${slot}`,
          value: entry.skillRanks?.[slot] ?? ""
        })),
        offerSkill: !isAdversary(this.actor) || (entry.choice === "Skill Improvement"),
        benefit: this.#unlimited((entry.choice === "Attribute Addition") ? DBUCharacterSheet.#attributeBenefit(at, before.scores, true)
          : (entry.choice === "Skill Improvement") ? DBUCharacterSheet.#skillBenefit(at, before.ranks, SKILLS, true) : null)
      };
    });
  }

  /**
   * The Settings tab's Allies: those on this character's list, and - not to be taken off here - those whose own list names this
   * character, Allies all the same (allies.mjs). By name; one no longer in the world, said so.
   */
  #prepareAllies() {
    // Kept from the players: an Ally this list hides the name of, or - from another's list - one they may not see the sheet of.
    const gm = game.user.isGM;
    const hidden = new Set(this.actor.system.alliesHidden ?? []);
    const shown = (actor, concealed) => (gm || !concealed)
      ? { name: actor?.name ?? "(no longer in this world)", img: actor?.img ?? "" }
      : { name: "Unknown Ally", img: "", unknown: true };
    const own = (this.actor.system.allies ?? []).map(id => {
      const actor = game.actors?.get(id);
      return { id, ...shown(actor, hidden.has(id)), missing: !actor, theirs: false, nameHidden: hidden.has(id) };
    });
    const listed = new Set(own.map(entry => entry.id));
    const theirs = (game.actors?.contents ?? [])
      .filter(actor => (actor.id !== this.actor.id) && !listed.has(actor.id) && (actor.system?.allies ?? []).includes(this.actor.id))
      .map(actor => ({ id: actor.id, ...shown(actor, !actor.testUserPermission(game.user, "OBSERVER")), missing: false, theirs: true }));
    // And the Allies no list names (allies.mjs): a Minion's from its Master, and an Ally's Minions - shown, not taken off here.
    // Its own Master and its own Minions are on their own panel.
    const named = new Set([...listed, ...theirs.map(entry => entry.id)]);
    const master = masterOf(this.actor);
    const ownMinions = new Set(minionsOf(this.actor));
    const inherited = (game.actors?.contents ?? [])
      .filter(actor => (actor.id !== this.actor.id) && !named.has(actor.id) && (actor.id !== master) && !ownMinions.has(actor.id)
        && areAllies(this.actor, actor))
      .map(actor => ({ id: actor.id, ...shown(actor, !actor.testUserPermission(game.user, "OBSERVER")), missing: false, theirs: true,
        inherited: true, ...DBUCharacterSheet.#inheritedNote(actor, master) }));
    // The unknown last, each alike.
    return [...own, ...theirs, ...inherited].sort((a, b) => (Number(Boolean(a.unknown)) - Number(Boolean(b.unknown))) || a.name.localeCompare(b.name));
  }

  /** Why an Ally no list names is one: their Master's Minion, their Master's Ally, or an Ally's Minion - with what changes it. */
  static #inheritedNote(actor, master) {
    const theirMaster = masterOf(actor);
    if (master && (theirMaster === master)) {
      return { note: "Master's Minion", why: "A Minion of the same Master - an Ally while both are theirs" };
    }
    if (theirMaster) return { note: "an Ally's Minion", why: "A Minion of an Ally - their Allies are its own" };
    return { note: "Master's Ally", why: "Its Master's Ally - its own while it is theirs" };
  }

  /**
   * A Character's Minions (the user's): its own list's and every Minion naming it as Master - the second marked, and taken off
   * from the Minion's sheet. Each by name, or "Unknown Minion" to a player who may not see its sheet.
   */
  #prepareMinions() {
    const gm = game.user.isGM;
    const own = new Set(this.actor.system.minions ?? []);
    return minionsOf(this.actor).map(id => {
      const actor = game.actors?.get(id);
      const seen = gm || Boolean(actor?.testUserPermission(game.user, "OBSERVER"));
      const kind = actor?.system?.duplicate ? "Duplicate" : (actor?.system?.specialMinion ? "Special" : "");
      return { id, name: actor ? (seen ? actor.name : "Unknown Minion") : "(no longer in this world)", img: seen ? (actor?.img ?? "") : "",
        unknown: !seen, missing: !actor, theirs: !own.has(id), kind: seen ? kind : "" };
    }).sort((a, b) => (Number(a.unknown) - Number(b.unknown)) || a.name.localeCompare(b.name));
  }

  /** A Minion's one Master: named on its own sheet, or by the Character whose Minions list names it - marked, taken off there. */
  #prepareMaster() {
    const id = masterOf(this.actor);
    if (!id) return null;
    const actor = game.actors?.get(id);
    const seen = game.user.isGM || Boolean(actor?.testUserPermission(game.user, "OBSERVER"));
    return { id, name: actor ? (seen ? actor.name : "Unknown Master") : "(no longer in this world)", img: seen ? (actor?.img ?? "") : "",
      unknown: !seen, theirs: (this.actor.system.master ?? "") !== id };
  }

  /**
   * "Add Minions" (the user's): every Minion this user may see the sheet of with no Master but this one - a Minion's Master is
   * changed by no list, only by an effect that says so - ticked in a window, added together. A Minion has no Minions.
   */
  static async _onAddMinions() {
    if (!mayBeMaster(this.actor)) return ui.notifications.warn("A Minion cannot be the Master of a Minion.");
    const listed = new Set(minionsOf(this.actor));
    const offered = (game.actors?.contents ?? [])
      .filter(actor => (actor.type === "minion") && !listed.has(actor.id) && !masterOf(actor)
        && actor.testUserPermission(game.user, "OBSERVER"))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!offered.length) return ui.notifications.info("No Minion without a Master whose sheet you can see is left to add.");
    // Limited Control: no more than the base Tier of Power and the one of a Combat Encounter.
    const room = minionCaps(this.actor).outside - listed.size;
    if (room <= 0) return ui.notifications.warn(`${this.actor.name} may possess ${listed.size} Minions at most.`);
    const escape = Handlebars.escapeExpression;
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${this.actor.name} - Add Minions` },
      content: `<div class="dbu-ally-pick">${offered.map(actor => `<div class="dbu-ally-pick-row">
        <label class="dbu-respond-option"><input type="checkbox" name="${escape(actor.id)}"/><img src="${escape(actor.img ?? "")}" alt=""/>
          <span class="dbu-respond-name">${escape(actor.name)}</span></label></div>`).join("")}</div>`,
      buttons: [{ action: "add", label: "Add", default: true, callback: (event, button, dialog) =>
        offered.filter(actor => dialog.element.querySelector(`input[name="${CSS.escape(actor.id)}"]`)?.checked).map(actor => actor.id) },
      { action: "cancel", label: "Cancel" }],
      rejectClose: false
    });
    if (!Array.isArray(picked) || !picked.length) return;
    if (picked.length > room) return ui.notifications.warn(`${this.actor.name} has room for ${room} more Minion${(room === 1) ? "" : "s"}.`);
    return this.actor.update({ "system.minions": [...new Set([...(this.actor.system.minions ?? []), ...picked])] });
  }

  /**
   * The Allies' Manage window: everyone already an Ally - their own list's ticked, another's or one through someone greyed - and every
   * other Character this user may see the sheet of, unticked. The GM's eye beside their own.
   */
  #allyPicks(allies) {
    const gm = game.user.isGM;
    const named = new Set(allies.map(entry => entry.id));
    const rows = allies.map(entry => ({ id: entry.id, name: entry.name, img: entry.img, unknown: entry.unknown, on: true,
      locked: Boolean(entry.theirs), note: entry.inherited ? entry.note : (entry.theirs ? "from their list" : (entry.missing ? "gone" : "")),
      tip: entry.inherited ? entry.why : "", eye: gm && !entry.theirs, nameHidden: entry.nameHidden }));
    const others = (game.actors?.contents ?? [])
      .filter(actor => isCharacter(actor) && (actor.id !== this.actor.id) && !named.has(actor.id) && actor.testUserPermission(game.user, "OBSERVER"))
      .map(actor => ({ id: actor.id, name: actor.name, img: actor.img ?? "", on: false }));
    return [...rows, ...others].sort((a, b) => (Number(Boolean(a.unknown)) - Number(Boolean(b.unknown))) || a.name.localeCompare(b.name));
  }

  /** The Minions' Manage window: its Minions ticked (one named from its own sheet greyed), and every Minion with no Master it may see. */
  #minionPicks(minions) {
    const listed = new Set(minionsOf(this.actor));
    const rows = minions.map(entry => ({ id: entry.id, name: entry.name, img: entry.img, unknown: entry.unknown, on: true,
      locked: Boolean(entry.theirs), note: entry.theirs ? "from their sheet" : (entry.kind || "") }));
    const others = (game.actors?.contents ?? [])
      .filter(actor => (actor.type === "minion") && !listed.has(actor.id) && !masterOf(actor) && actor.testUserPermission(game.user, "OBSERVER"))
      .map(actor => ({ id: actor.id, name: actor.name, img: actor.img ?? "", on: false,
        note: actor.system?.duplicate ? "Duplicate" : (actor.system?.specialMinion ? "Special" : "") }));
    return [...rows, ...others].sort((a, b) => (Number(Boolean(a.unknown)) - Number(Boolean(b.unknown))) || a.name.localeCompare(b.name));
  }

  /** The Master's Manage window: its Master ticked (greyed where their list names it), and every Character with room it may see. */
  #masterPicks(master) {
    const rows = master ? [{ id: master.id, name: master.name, img: master.img, unknown: master.unknown, on: true, locked: Boolean(master.theirs),
      note: master.theirs ? "from their list" : "" }] : [];
    const others = (game.actors?.contents ?? [])
      .filter(actor => mayBeMaster(actor) && (actor.id !== master?.id) && actor.testUserPermission(game.user, "OBSERVER")
        && (minionsOf(actor).length < minionCaps(actor).outside))
      .map(actor => ({ id: actor.id, name: actor.name, img: actor.img ?? "", on: false }));
    return [...rows, ...others.sort((a, b) => a.name.localeCompare(b.name))];
  }

  /** Ticked in the Allies' window: on the list - its name hidden from this sheet's players where they may not see its sheet; unticked, off. */
  static async _onPickAlly(event, target) {
    const id = target?.dataset?.id ?? "";
    if (!id || (id === this.actor.id)) return;
    const allies = new Set(this.actor.system.allies ?? []);
    const hidden = new Set(this.actor.system.alliesHidden ?? []);
    if (target.checked) {
      const other = game.actors?.get(id);
      allies.add(id);
      if (other && !this.#playersSee(other)) hidden.add(id);
    } else {
      allies.delete(id);
      hidden.delete(id);
    }
    return this.actor.update({ "system.allies": [...allies], "system.alliesHidden": [...hidden] });
  }

  /** Ticked in the Minions' window: on the list, if Limited Control leaves room; unticked, off. */
  static async _onPickMinion(event, target) {
    const id = target?.dataset?.id ?? "";
    if (!id || !mayBeMaster(this.actor)) return;
    const own = this.actor.system.minions ?? [];
    if (!target.checked) return this.actor.update({ "system.minions": own.filter(each => each !== id) });
    const listed = minionsOf(this.actor);
    if (listed.length >= minionCaps(this.actor).outside) {
      target.checked = false;
      return ui.notifications.warn(`${this.actor.name} may possess ${listed.length} Minions at most.`);
    }
    return this.actor.update({ "system.minions": [...new Set([...own, id])] });
  }

  /** Ticked in the Master's window: its one Master - none while another list already names it; unticked, taken off. */
  static async _onPickMaster(event, target) {
    const id = target?.dataset?.id ?? "";
    if (!id || (this.actor.type !== "minion")) return;
    if (!target.checked) return this.actor.update({ "system.master": "" });
    if (masterOf(this.actor) && (masterOf(this.actor) !== (this.actor.system.master ?? ""))) {
      target.checked = false;
      return ui.notifications.warn(`${this.actor.name} already has a Master.`);
    }
    return this.actor.update({ "system.master": id });
  }

  /** One taken off this Character's Minions list - one naming it from its own sheet is taken off there. */
  static async _onRemoveMinion(event, target) {
    const id = target?.dataset?.minionId ?? "";
    return this.actor.update({ "system.minions": (this.actor.system.minions ?? []).filter(each => each !== id) });
  }

  /** A Minion's Master, picked: a Character this user may see the sheet of - none while it has one (an effect's to change). */
  static async _onSetMaster() {
    if (this.actor.type !== "minion") return;
    if (masterOf(this.actor)) return ui.notifications.warn(`${this.actor.name} already has a Master.`);
    const offered = (game.actors?.contents ?? [])
      .filter(actor => mayBeMaster(actor) && actor.testUserPermission(game.user, "OBSERVER")
        // Limited Control: a Character with room for one more.
        && (minionsOf(actor).length < minionCaps(actor).outside))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!offered.length) return ui.notifications.info("No Character whose sheet you can see with room for a Minion to be the Master.");
    const escape = Handlebars.escapeExpression;
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${this.actor.name} - Master` },
      content: `<div class="dbu-ally-pick">${offered.map((actor, at) => `<div class="dbu-ally-pick-row">
        <label class="dbu-respond-option"><input type="radio" name="master" value="${escape(actor.id)}" ${at ? "" : "checked"}/>
          <img src="${escape(actor.img ?? "")}" alt=""/><span class="dbu-respond-name">${escape(actor.name)}</span></label></div>`).join("")}</div>`,
      buttons: [{ action: "set", label: "Set", default: true, callback: (event, button, dialog) =>
        dialog.element.querySelector('input[name="master"]:checked')?.value ?? "" },
      { action: "cancel", label: "Cancel" }],
      rejectClose: false
    });
    if ((typeof picked !== "string") || !picked) return;
    return this.actor.update({ "system.master": picked });
  }

  /** A Minion's Master named on its own sheet, taken off. */
  static async _onClearMaster() {
    return this.actor.update({ "system.master": "" });
  }

  /** Whether every player of this sheet may see a Character's sheet - its name shown to them by default as it is added. */
  #playersSee(other) {
    return game.users.filter(user => !user.isGM && this.actor.testUserPermission(user, "OWNER"))
      .every(user => other.testUserPermission(user, "OBSERVER"));
  }

  /**
   * "Add Allies": every Character this user may see the sheet of - Observer or more - but this one and those already on the list,
   * ticked in a window; added together.
   */
  static async _onAddAllies() {
    const listed = new Set(this.actor.system.allies ?? []);
    const offered = (game.actors?.contents ?? [])
      .filter(actor => (isCharacter(actor)) && (actor.id !== this.actor.id) && !listed.has(actor.id)
        && actor.testUserPermission(game.user, "OBSERVER"))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!offered.length) return ui.notifications.info("No other Character whose sheet you can see is left to add.");
    const escape = Handlebars.escapeExpression;
    // Beside each, whether this sheet's players see its name - on where they may see its sheet, off where they may not
    // ("Unknown Ally"); the ARC's to change.
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${this.actor.name} - Add Allies` },
      content: `<div class="dbu-ally-pick">${offered.map(actor => `<div class="dbu-ally-pick-row">
        <label class="dbu-respond-option"><input type="checkbox" name="${escape(actor.id)}"/><img src="${escape(actor.img ?? "")}" alt=""/>
          <span class="dbu-respond-name">${escape(actor.name)}</span></label>
        <label class="dbu-ally-show" data-tooltip="Off: this sheet's players see &quot;Unknown Ally&quot;">
          <input type="checkbox" name="show-${escape(actor.id)}" ${this.#playersSee(actor) ? "checked" : ""}/> Show name</label>
        </div>`).join("")}</div>`,
      buttons: [{ action: "add", label: "Add", default: true, callback: (event, button, dialog) =>
        offered.filter(actor => dialog.element.querySelector(`input[name="${CSS.escape(actor.id)}"]`)?.checked).map(actor => ({ id: actor.id,
          show: Boolean(dialog.element.querySelector(`input[name="show-${CSS.escape(actor.id)}"]`)?.checked) })) },
      { action: "cancel", label: "Cancel" }],
      rejectClose: false
    });
    if (!Array.isArray(picked) || !picked.length) return;
    const hidden = new Set(this.actor.system.alliesHidden ?? []);
    for (const { id, show } of picked) {
      if (show) hidden.delete(id);
      else hidden.add(id);
    }
    return this.actor.update({ "system.allies": [...listed, ...picked.map(entry => entry.id)], "system.alliesHidden": [...hidden] });
  }

  /** One taken off this character's Allies list. */
  static async _onRemoveAlly(event, target) {
    const id = target?.dataset?.allyId ?? "";
    return this.actor.update({ "system.allies": (this.actor.system.allies ?? []).filter(each => each !== id),
      "system.alliesHidden": (this.actor.system.alliesHidden ?? []).filter(each => each !== id) });
  }

  /** The ARC's eye on one of the list: its name shown to this sheet's players, or "Unknown Ally". */
  static async _onToggleAllyName(event, target) {
    const id = target?.dataset?.allyId ?? "";
    const hidden = new Set(this.actor.system.alliesHidden ?? []);
    if (hidden.has(id)) hidden.delete(id);
    else hidden.add(id);
    return this.actor.update({ "system.alliesHidden": [...hidden] });
  }

  /** A Character Perk more, at the end of the list - its list opened. */
  static async _onAddPerk() {
    this.#openSections.perks = true;
    const perks = foundry.utils.deepClone(this.actor._source.system?.characterPerks ?? []);
    perks.push({ source: "", lvl: Number(this.actor.system.powerLevel) || 1, choice: "", talent: "",
      attributes: Object.fromEntries(Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS).map(key => [key, 0])),
      technique: 0, skillRanks: Array(DBUCharacterData.SKILL_RANK_SLOTS).fill("") });
    return this.actor.update({ "system.characterPerks": perks });
  }

  /** A Character Perk taken off - and what it gave with it (a Talent, through the Progression tab's sync). */
  static async _onRemovePerk(event, target) {
    const index = Number(target?.dataset?.index);
    const perks = foundry.utils.deepClone(this.actor._source.system?.characterPerks ?? []);
    if (!Number.isInteger(index) || !perks[index]) return;
    perks.splice(index, 1);
    return this.actor.update({ "system.characterPerks": perks });
  }

  /** The name an Attribute goes by, from its key. */
  static #attributeName(key) {
    return key.charAt(0).toUpperCase() + key.slice(1);
  }

  /** The cap a Benefits window is told where there is none - an Adversary's. */
  static NO_CAP = 999;

  /**
   * A row's Benefits on an Adversary's sheet: never over a cap (the user's: its sheet neither warns nor stops) - "Adversaries
   * are not limited by the Attribute Score Limit", and its Ranks ignore "the usual limit applied by their base Tier of Power".
   * Any other sheet's, as it is.
   */
  #unlimited(benefit) {
    // Without Limit (a Variant Rule): "Ignore the Score Limit for your Attributes" - an Attribute Addition's cap gone, as an Adversary's.
    const withoutLimit = optionalRule("withoutLimit") && (benefit?.kind === "attributes");
    if (!benefit || (!isAdversary(this.actor) && !withoutLimit)) return benefit;
    return { ...benefit, over: false, data: JSON.stringify({ ...JSON.parse(benefit.data), cap: DBUCharacterSheet.NO_CAP }) };
  }

  /**
   * The Adversary tab (adversary.mjs): the Categories, the PCC and what the Adversary Table gives for them - each benefit and
   * what it comes to on this Adversary; Main's Attribute cards, each with the Attribute Points written over its Progression's;
   * and Main's Skills, each with the Ranks written and those it has from elsewhere.
   */
  #adversaryContext(context) {
    const system = this.actor.system;
    const gains = system.adversaryGains;
    const level = Number(system.powerLevel) || 1;
    const points = gains.pointsPerTier * (Number(system.baseTierOfPower) || 1);
    const used = adversaryExtraUsed(system);
    return {
      categories: Object.entries(ADVERSARY_CATEGORIES).map(([value, category]) => ({ value, label: category.label,
        selected: value === gains.category })),
      pcc: gains.pcc,
      lifePerLevel: gains.lifePerLevel, lifeTotal: gains.lifePerLevel * level,
      kiPerLevel: gains.kiPerLevel, kiTotal: gains.kiPerLevel * level,
      pointsPerTier: gains.pointsPerTier, points, used, over: used > points,
      traits: gains.traits,
      weakpoints: (system.adversary?.weakpoints ?? []).map(weak => ({ ...weak })),
      // What an Elite or a Villain has in combat (Adversaries in Combat) - a Standard one none of it. `active`: not in a
      // 1-on-1 Duel, which sets Narrative Stamina and One-Man Army aside.
      combat: {
        narrative: gains.narrative, active: Boolean(system.adversaryNarrative), duel: Boolean(system.adversary?.duel),
        stamina: Number(system.narrativeStamina?.value) || 0, staminaMax: Number(system.narrativeStamina?.max) || 0,
        actions: Number(system.actions?.counter) || 0, actionsLeft: Number(system.actions?.counterLeft) || 0,
        karma: Number(system.karma) || 0,
        capacitySpent: Number(system.capacity?.spent) || 0, capacityMax: Number(system.capacity?.max) || 0,
        capacityOver: Number(system.capacity?.over) || 0,
        staminaPercent: DBUCharacterSheet.#percentFull({ value: Number(system.narrativeStamina?.value) || 0,
          max: Number(system.narrativeStamina?.max) || 0 }),
        staminaMode: system.adversary?.staminaMode ?? "auto",
        canRegain: gains.narrative && !(Number(system.karma) || 0) && !system.adversary?.karmaRegained,
        regained: Boolean(system.adversary?.karmaRegained)
      },
      attributes: context.attributeCards.map(card => {
        const extra = adversaryExtra(system, card.key);
        const score = Number(system.attributes[card.key]?.score) || 0;
        return { ...card, extra, score, from: score - extra };
      }),
      skillGroups: context.skillGroups.map(group => ({ ...group, skills: group.skills.map(skill => {
        const written = Math.max(0, Number(system.adversary?.ranks?.[skill.key]) || 0);
        return { ...skill, written, more: Math.max(0, (Number(skill.ranks) || 0) - written) };
      }) }))
    };
  }

  /**
   * An Attribute Addition row's Benefits: "+1 Agility, +1 Force" or "+2 Magic", whether any Score passes this row's cap
   * (8 at Tier 1, 3 more each Tier), and for its window the two picks and the Scores going into the row.
   */
  static #attributeBenefit(entry, before, perk = false) {
    const cap = 8 + ((DBUCharacterData.tierOfPowerFor(entry.lvl) - 1) * 3);
    const picks = Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS)
      .flatMap(key => Array.from({ length: Math.max(0, Math.min(2, Number(entry.attributes?.[key]) || 0)) }, () => key)).slice(0, 2);
    const counts = picks.reduce((map, key) => ({ ...map, [key]: (map[key] ?? 0) + 1 }), {});
    const label = Object.entries(counts).map(([key, n]) => `+${n} ${DBUCharacterSheet.#attributeName(key)}`).join(", ");
    return { kind: "attributes", label, left: 0, over: Object.entries(counts).some(([key, n]) => (before[key] ?? 0) + n > cap),
      data: JSON.stringify({ lvl: entry.lvl, cap, before, picks, perk }) };
  }

  /**
   * A Skill Improvement row's Benefits: its Skills by name - "+2 Perception" where the Level 1 one doubled one up - the Ranks
   * still unchosen, whether any passes this row's Rank cap, and for its window the picks, the slots and the Ranks going in.
   */
  static #skillBenefit(entry, before, SKILLS, perk = false, minion = false) {
    const cap = DBUCharacterData.skillRankCap(DBUCharacterData.tierOfPowerFor(entry.lvl));
    const slots = DBUCharacterData.skillRankSlotsFor(entry, minion);
    const picks = (entry.skillRanks ?? []).filter(key => key && SKILLS[key]).slice(0, slots);
    const counts = picks.reduce((map, key) => ({ ...map, [key]: (map[key] ?? 0) + 1 }), {});
    const label = Object.entries(SKILLS).filter(([key]) => counts[key])
      .map(([key, skill]) => ((counts[key] > 1) ? `+${counts[key]} ${skill.label}` : skill.label)).join(", ");
    const pairs = DBUCharacterData.isLevel1SkillImprovement(entry, minion) ? DBUCharacterData.PAIRED_SKILL_RANKS_LEVEL_1 : 0;
    return { kind: "skills", label, left: label ? Math.max(0, slots - picks.length) : 0,
      over: Object.entries(counts).some(([key, n]) => (before[key] ?? 0) + n > cap),
      data: JSON.stringify({ lvl: entry.lvl, cap, slots, pairs, before, picks, perk }) };
  }

  /**
   * The Custom Buffs tab's rows (custom-buffs.mjs): each as it is written, what it comes to on this character, and the list its
   * Effect is picked from - typed into, as a Talent Addition row's is (the user's), under its sections, the row's own marked.
   * A toggle has no amounts; an option settled before the Tier is takes no (T).
   */
  #customBuffRows() {
    const system = this.actor.system;
    const tiers = { baseTier: system.baseTierOfPower, tier: system.tierOfPower };
    const sections = customBuffSections();
    return (system.customBuffs ?? []).map(buff => {
      const option = customBuffOption(buff.effect);
      return {
        ...buff,
        total: customBuffTotal(buff, tiers),
        toggle: option?.kind === "toggle",
        takesBase: customBuffTakesBase(option),
        takesTier: customBuffTakesTier(option),
        quarter: option?.kind === "quarter",
        // One this system no longer has: said, and nothing applied.
        gone: !option,
        sections: sections.map(section => ({ label: section.label,
          options: section.options.map(each => ({ id: each.id, label: each.label, selected: each.id === buff.effect })) }))
      };
    });
  }

  /** A Custom Buff, new: empty and off, last on the list. */
  static async _onAddCustomBuff() {
    return this.actor.update({ "system.customBuffs": [...(this.actor.system.customBuffs ?? []).map(buff => ({ ...buff })), newCustomBuff()] });
  }

  /** A Custom Buff, taken off the list. */
  static async _onDeleteCustomBuff(event, target) {
    const id = target.closest("[data-buff-id]")?.dataset.buffId;
    return this.actor.update({ "system.customBuffs": (this.actor.system.customBuffs ?? []).filter(buff => buff.id !== id)
      .map(buff => ({ ...buff })) });
  }

  /**
   * One field of a Custom Buff, written: the whole list again, as a list is. Active takes every row of its Group with it (the
   * user's); an amount is a whole number of four characters at most.
   */
  async #writeCustomBuff(id, field, input) {
    const buffs = (this.actor.system.customBuffs ?? []).map(buff => ({ ...buff }));
    const buff = buffs.find(each => each.id === id);
    if (!buff) return;
    if (field === "active") return this.actor.update({ "system.customBuffs": customBuffsToggled(buffs, id, input.checked) });
    if (field === "name") buff.name = String(input.value ?? "").trim();
    else if (field === "group") buff.group = String(input.value ?? "").trim().slice(0, 1).toUpperCase();
    // Picked off its list (`#bindCombo`): the hidden field holds the Effect's id.
    else if (field === "effect") buff.effect = String(input.value ?? "");
    else if (["flat", "perBase", "perTier"].includes(field)) {
      buff[field] = Math.max(-999, Math.min(9999, Math.trunc(Number(String(input.value ?? "").replace(/\u2212/g, "-")) || 0)));
    }
    return this.actor.update({ "system.customBuffs": buffs });
  }

  /**
   * The tabs left off this sheet: an Adversary's has its own in Main's place; a Fusion's has its own in its Progression's place
   * ("you do not follow typical Character Creation rules"); every other has neither of the two.
   */
  get #tabsLeftOff() {
    if (isAdversary(this.actor)) return ["main", "fusion"];
    if (isFusion(this.actor)) return ["adversary", "progression"];
    return ["adversary", "fusion"];
  }

  /** The parts of the tabs left off are not drawn at all. */
  _configureRenderOptions(options) {
    super._configureRenderOptions(options);
    if (Array.isArray(options.parts)) options.parts = options.parts.filter(part => !this.#tabsLeftOff.includes(part));
  }

  /** Build the tab configuration used by the "tabs" part template. */
  _getTabs() {
    const tabs = {};
    // An Adversary's sheet opens on its own tab, where another's opens on Main.
    if (this.#tabsLeftOff.includes(this.tabGroups.primary)) this.tabGroups.primary = isAdversary(this.actor) ? "adversary" : "main";
    for (const [key, tab] of Object.entries(this.constructor.TABS)) {
      if (this.#tabsLeftOff.includes(key)) continue;
      tabs[key] = {
        ...tab,
        active: this.tabGroups[tab.group] === key,
        cssClass: this.tabGroups[tab.group] === key ? "active" : ""
      };
    }
    return tabs;
  }

  /**
   * Handle clicking an Attribute label to roll 1d10 + Attribute Modifier.
   * Registered via DEFAULT_OPTIONS.actions, per the ApplicationV2 action convention.
   */
  static async _onAttributeRoll(event, target) {
    const key = target.dataset.attribute;
    const attribute = this.actor.system.attributes[key];
    const label = key.charAt(0).toUpperCase() + key.slice(1);
    const mod = attribute.mod >= 0 ? `+${attribute.mod}` : String(attribute.mod);

    // Every roll opens the same window, even when a willing failure is the only thing
    // there is to declare: it is decided here, at the roll, rather than armed in
    // advance and waiting to catch a later one.
    const ready = await prepareRoll(this.actor, [], `${label} Check`, "", { formula: { base: DBUCharacterData.BASE_DIE,
      parts: [{ label, value: attribute.mod, workings: workingsTable(this.actor.system, `${key}.mod`) }] } });
    if (!ready) return;

    // Not a Skill roll, so the critical uses the character's Critical Extra Dice.
    return this.#rollCheck({
      parts: [{ label, value: attribute.mod }],
      flavor: `${label} Check`,
      criticalDice: this.actor.system.dice.critical.formula
    });
  }

  /**
   * Roll a Saving Throw.
   *
   * A Saving Throw is its own category of roll - not a Combat Roll and not a Skill - so
   * it takes the character's own Critical Extra Dice and the Botch penalty that goes
   * with everything that is not a Skill.
   */
  /**
   * A Might Check from the sheet (the user's) - rolled as a Might Clash rolls its side: the Base Die and Might, with the
   * character's own Critical Dice, Might being no Skill.
   */
  static async _onMightRoll() {
    const might = Number(this.actor.system.might) || 0;
    const ready = await prepareRoll(this.actor, [], "Might Check", "", { formula: {
      base: DBUCharacterData.BASE_DIE,
      parts: [{ label: "Might", value: might, workings: workingsTable(this.actor.system, "might") }] } });
    if (!ready) return;
    return this.#rollCheck({
      parts: [{ label: "Might", value: might }],
      flavor: "Might Check",
      criticalDice: this.actor.system.dice.critical.formula
    });
  }

  /** "Last was Instant", set by hand in edit mode - this Turn's, for the table to correct (Turns are the Combat's). */
  static async _onToggleInstantHeld(event, target) {
    return this.actor.update({ "system.instantPlayed": target.checked
      ? { held: true, messageId: "", turn: instantTurnKey() }
      : { held: false, messageId: "", turn: "" } });
  }

  static async _onSaveRoll(event, target) {
    const key = target.dataset.save;
    const save = this.actor.system.savingThrows[key];
    if (!save) return;

    const ready = await prepareRoll(this.actor, [], `${save.label} Saving Throw`, "", { formula: {
      base: DBUCharacterData.BASE_DIE,
      parts: [{ label: save.label, value: save.value, workings: workingsTable(this.actor.system, `save.${key}`) }] } });
    if (!ready) return;

    return this.#rollCheck({
      parts: [{ label: save.label, value: save.value }],
      flavor: `${save.label} Saving Throw`,
      criticalDice: this.actor.system.dice.critical.formula,
      // A racial Saving Throw "crits one point more easily". The data model has worked
      // that out for every Saving Throw since they were built, and nothing had ever read
      // it - so the racial half of the rule did nothing at all.
      criticalTarget: save.criticalTarget,
      // What moves the die of every Saving Throw - Legacy's 2.
      naturalAdd: Number(this.actor.system.saveNatural) || 0,
      // Willpower (2): "Roll your Base Die twice for any Saving Throw and use the highest result."
      twice: this.actor.system.effects?.slots?.["save.baseDieTwice"] === true
    });
  }

  /**
   * Roll Initiative from the sheet.
   *
   * Handed to the Combat if this character is in one, so the Tracker takes the result
   * rather than the table having to read a number off a card and type it in. Outside a
   * Combat it is rolled as a plain check, which is what the button can honestly do.
   */
  static async _onInitiativeRoll() {
    const combatant = game.combat?.combatants?.find(c => c.actor?.uuid === this.actor.uuid);

    // An Initiative Check is Urgent, so it cannot be failed on purpose.
    const ready = await prepareRoll(this.actor, [], "Initiative", "", { urgent: true, formula: {
      base: this.actor.system.initiativeDie ?? DBUCharacterData.BASE_DIE, parts: [{ label: "Initiative", value: this.actor.system.initiativeBonus,
        workings: workingsTable(this.actor.system, "initiative") }] } });
    if (!ready) return;

    if (combatant) return game.combat.rollInitiative([combatant.id]);

    return this.#rollCheck({
      parts: [{ label: "Initiative", value: this.actor.system.initiativeBonus }],
      flavor: "Initiative",
      criticalDice: this.actor.system.dice.critical.formula,
      urgent: true
    });
  }

  /**
   * Whether this Maneuver can be played from the sheet despite its group.
   *
   * Only Energy Cancel so far. Its group is played from the card of the attack it
   * answers, and it can be too - but the rule also allows it "at the start of your
   * turn", and there is no card for that.
   */
  #playableAlone(maneuver) {
    return Boolean(maneuver.cancelCharge) && Boolean(this.actor.system.charging?.maneuverId);
  }

  /**
   * Why this Special Maneuver cannot be used yet, if it cannot.
   *
   * "You cannot use any Special Maneuvers until you have gained access to them through an
   * effect." Owning the Item is not access - it is on the sheet, and what the rule asks
   * for is an effect that grants it - so the row is drawn, greyed, and says what is
   * missing rather than being left off the list.
   */
  /**
   * Whether this Maneuver is one the character has but cannot yet reach.
   *
   * Two ways to be that, and both mean the same thing to the list: the row is not drawn.
   *
   *   - a Special Maneuver nothing has opened. "You cannot use any Special Maneuvers until
   *     you have gained access to them through an effect" - so until something has, the
   *     list is not the place to read about it.
   *   - a Maneuver that is one of a Trait's own numbered effects, while that Trait is not
   *     on them. The Liquid State's sixth effect is a Maneuver only while you are Liquid.
   *
   * The Item is never taken away, which is the point: a player who renames theirs finds it
   * under that name the next time it opens, rather than finding a fresh one.
   */
  #notYetOpen(maneuver) {
    if (maneuver.fromTrait && !traitActive(this.actor, maneuver.fromTrait)) return true;
    // An Optional Rule's Maneuver, only while that rule is in play.
    const rule = getManeuver(maneuver.id)?.optionalRule;
    if (rule && !optionalRule(rule)) return true;
    return Boolean(whyNotSpecial(this.actor, maneuver));
  }

  #withoutAccess(maneuver) {
    return whyNotSpecial(this.actor, maneuver) ?? "";
  }

  /**
   * Why this Maneuver is not played from its own row, if it is not.
   *
   * A Signature Technique is the one case. It is a Maneuver the character owns and it
   * appears in the Standard list like any other, but it is not used on its own: the
   * Signature Technique Maneuver is what costs the Action and carries the [1/Round],
   * and a row that threw the Technique directly would be a second way in with no limit
   * behind it.
   *
   * Said rather than hidden. The row is still worth having - it is where the player
   * reads what their own Technique does.
   */
  #playedThrough(maneuver) {
    const technique = (maneuver.tags ?? []).includes("signature")
      && !maneuver.signatureTechnique;
    return technique ? "Played through the Signature Technique Maneuver." : "";
  }

  /**
   * Whether the round has run out of the Actions this Maneuver would cost.
   *
   * Only inside a Combat Encounter: outside one there are no rounds, so nothing has
   * been spent and nothing can be short.
   */
  #shortOfActions(maneuver) {
    if (!game.combat?.started) return false;

    const type = MANEUVER_TYPES[maneuver.type];
    if (!type?.action) return false;

    return actionsWithin(this.actor, type.action) < (maneuver.actionCost ?? 1);
  }

  /** Maximum attribute points a single "Attribute Addition" row may distribute. */

  /** @override */
  /** A Combat tab window does not outlive the sheet, nor does its Escape. */
  _onClose(options) {
    if (this.#combatKey) document.removeEventListener("keydown", this.#combatKey, true);
    this.#combatKey = null;
    this.#combatWindow = null;
    super._onClose(options);
  }

  _onRender(context, options) {
    super._onRender(context, options);

    // Its race's Racial Traits, owed - a new character's, or one made before the race gave them (race-traits.mjs): given as whoever plays
    // it opens it, its Options asked of them. Once.
    if (this.isEditable && !this.#raceTraitsGiving && raceTraitsOwed(this.actor) && (this.actor.isOwner)
      && (!game.user.isGM || !Array.from(game.users).some(user => user.active && !user.isGM && this.actor.testUserPermission(user, "OWNER")))) {
      this.#raceTraitsGiving = true;
      syncRaceTraits(this.actor).finally(() => { this.#raceTraitsGiving = false; });
    }

    // A Fusion's Alignment, within its Fused Characters' (fusion.mjs) - unnamed, the Biography tab's select having the name.
    for (const select of this.element.querySelectorAll("select[data-fusion-alignment]")) {
      select.addEventListener("change", event => {
        event.stopPropagation();
        return this.actor.update({ "system.alignment": Number(select.value) || 0 });
      });
    }

    // A Metamorese Fusion's result - Complete, Plump or Frail (the user's) - with its Trait and Fusion Modifiers (fusion-make.mjs setDance).
    for (const select of this.element.querySelectorAll("select[data-fusion-dance]")) {
      select.addEventListener("change", async event => {
        event.stopPropagation();
        const { setDance } = await import("../fusion-make.mjs");
        return setDance(this.actor, select.value);
      });
    }

    // A Duplicate's original, chosen (the user's): asked first, then copied onto it - its own Traits and the rest replaced.
    for (const select of this.element.querySelectorAll("[data-duplicate-of]")) {
      select.addEventListener("change", async event => {
        event.stopPropagation();
        const original = game.actors?.get(select.value);
        if (!original) return this.render();
        const yes = await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${this.actor.name} - Duplicate` },
          content: `<p>Make ${Handlebars.escapeExpression(this.actor.name)} a copy of ${Handlebars.escapeExpression(original.name)}?</p>`
            + "<p>Its Attributes, Race, Progression, Traits, Talents, Maneuvers and gear are replaced with theirs.</p>", rejectClose: false });
        if (!yes) return this.render();
        const { copyOntoDuplicate } = await import("../minion-make.mjs");
        await copyOntoDuplicate(this.actor, original);
      });
    }
    // A Duplicate of someone: its Progression is theirs - the tab locked, and said why.
    const original = (this.actor.type === "minion") && this.actor.system.duplicate ? game.actors?.get(this.actor.system.duplicateOf ?? "") : null;
    const progression = this.element.querySelector('.tab[data-tab="progression"]');
    if (original && progression) {
      for (const control of progression.querySelectorAll("input, select, textarea, button")) control.disabled = true;
      const note = document.createElement("p");
      note.className = "panel-note duplicate-lock";
      note.textContent = `A Duplicate of ${original.name}: its Progression is theirs. Change it on ${original.name} and choose them again on Settings.`;
      progression.prepend(note);
    }

    // A Quickplay Talent, picked off its list: its hidden field has no name of the form's - written onto the list here.
    for (const field of this.element.querySelectorAll("[data-quickplay-talent]")) {
      field.addEventListener("change", event => {
        event.stopPropagation();
        this.#writeQuickplayTalent(Number(field.dataset.quickplayTalent), field.value);
      });
    }
    // A Weakpoint's fields: written onto its row of the list, not submitted with the character's form.
    for (const input of this.element.querySelectorAll("[data-weakpoint]")) {
      input.addEventListener("change", event => {
        event.stopPropagation();
        this.#writeWeakpoint(input.closest("[data-weakpoint-id]")?.dataset.weakpointId, input.dataset.weakpoint, input.value);
      });
    }
    // A Custom Buff's fields: written onto its row of the list, not submitted with the character's form.
    for (const input of this.element.querySelectorAll("[data-custom-buff]")) {
      input.addEventListener("change", event => {
        event.stopPropagation();
        this.#writeCustomBuff(input.closest("[data-buff-id]")?.dataset.buffId, input.dataset.customBuff, input);
      });
    }

    // What a Transformation asks to be chosen, on its row (transformations.mjs rowChoicesOf).
    for (const select of this.element.querySelectorAll("[data-tf-choice]")) {
      select.addEventListener("change", async event => {
        event.stopPropagation();
        const item = this.actor.items.get(select.closest("[data-tf-id]")?.dataset.tfId ?? "");
        if (!item || !this.isEditable) return;
        await setRowChoice(item, select.dataset.tfChoice, select.value);
      });
    }

    // The Character an Awakening is held through, chosen on its row (`ownerChoice` - the Possessing Character, the Past Life).
    for (const select of this.element.querySelectorAll("[data-tf-owner]")) {
      select.addEventListener("change", async event => {
        event.stopPropagation();
        const item = this.actor.items.get(select.closest("[data-tf-id]")?.dataset.tfId ?? "");
        if (!item || !this.isEditable) return;
        const choices = (item.system.choices ?? []).filter(entry => entry.key !== "owner");
        if (select.value) choices.push({ key: "owner", value: select.value });
        await item.update({ "system.choices": choices });
      });
    }

    // A Trait of a group chosen on a Transformation's row: made as its Traits are (transformations.mjs chooseGroupTrait).
    for (const select of this.element.querySelectorAll("[data-tf-group]")) {
      select.addEventListener("change", async event => {
        event.stopPropagation();
        if (!select.value || !this.isEditable) return;
        await chooseGroupTrait(this.actor, select.closest("[data-tf-id]")?.dataset.tfId, select.value);
      });
    }

    // A planet's or a Dimension's: the world's, not this character's form (planets.mjs writePlace).
    for (const input of this.element.querySelectorAll("[data-place-field]")) {
      input.addEventListener("change", event => {
        event.stopPropagation();
        const [kind, id, field] = input.dataset.placeField.split("|");
        writePlace(kind, id, field, (input.type === "checkbox") ? input.checked : input.value);
      });
    }

    // A Transformation's fields - in use, Grade, Stacks, Mastery, Transcended, New Level of Power: written onto its Item.
    for (const input of this.element.querySelectorAll("[data-tf-field]")) {
      input.addEventListener("change", event => {
        event.stopPropagation();
        this.#writeTransformation(input.closest("[data-tf-id]")?.dataset.tfId, input.dataset.tfField, input);
      });
    }

    // Technique Block's Signature Technique, by name: written onto its Item.
    for (const input of this.element.querySelectorAll("[data-unique-text]")) {
      input.addEventListener("change", event => {
        event.stopPropagation();
        const item = this.actor.items.get(input.dataset.itemId);
        item?.update({ [`system.unique.${input.dataset.uniqueText}`]: String(input.value ?? "").trim() });
      });
    }

    // Copy Being's kept Maximums: written onto its Item, not submitted with the character's form.
    for (const input of this.element.querySelectorAll("[data-unique-kept]")) {
      input.addEventListener("change", event => {
        event.stopPropagation();
        const item = this.actor.items.get(input.dataset.itemId);
        item?.update({ [`system.unique.kept.${input.dataset.uniqueKept}`]: Math.max(0, Math.floor(Number(input.value) || 0)) });
      });
    }

    // The header's Capacity, said as what is left (the user's) while it is kept as what was spent: unnamed, so the form never writes what
    // is left as spent - written here as the Maximum less what was typed, a whole number, never below 0.
    for (const field of this.element.querySelectorAll("[data-capacity-left]")) {
      field.addEventListener("change", event => {
        event.stopPropagation();
        const max = Number(this.actor.system.capacity?.max) || 0;
        return this.actor.update({ "system.capacity.spent": Math.max(0, max - Math.floor(Number(field.value) || 0)) });
      });
    }

    // The Maneuvers tab's search: kept through a render, applied as it is typed.
    {
      const search = this.element.querySelector("[data-maneuver-search]");
      if (search) {
        search.value = this.#maneuverQuery;
        search.addEventListener("input", () => { this.#maneuverQuery = search.value; this.#applyManeuverSearch(); });
        search.addEventListener("change", event => event.stopPropagation());
        search.addEventListener("keydown", event => { if (event.key === "Enter") event.preventDefault(); });
        this.#applyManeuverSearch();
      }
    }

    // Debug's Maneuver Access: its sections, types and search, worked on the page.
    this.#wireManeuverAccess();

    // A list typed into (`[data-combo]`): a Talent Addition row's, a Custom Buff's Effect.
    for (const combo of this.element.querySelectorAll("[data-combo]")) DBUCharacterSheet.#bindCombo(combo);

    // A Character Perk's Choice changed: what it held cleared, its TP set to what the Choice gives (15 for a Skill Improvement)
    // - before the change is submitted, so the one change carries both.
    for (const select of this.element.querySelectorAll("[data-perk-choice]")) {
      select.addEventListener("change", () => {
        const row = select.closest("tr");
        for (const field of row.querySelectorAll("[data-benefit-attribute]")) field.value = "0";
        for (const field of row.querySelectorAll("[data-benefit-skill]")) field.value = "";
        const talent = row.querySelector('input[type="hidden"][name$=".talent"]');
        if (talent) talent.value = "";
        const tp = row.querySelector("[data-perk-tp]");
        if (tp) tp.value = String((select.value === "Skill Improvement") ? DBUCharacterData.SKILL_IMPROVEMENT_TP : 0);
      });
    }

    // The Combat tab's open window, over the whole sheet as the Benefits windows are: taken out of the tab it was drawn in.
    // One left from the render before goes - unless this render drew none, and the window is still meant to be open.
    {
      const fresh = this.element.querySelector(".tab .dbu-combat-overlay");
      const old = this.element.querySelectorAll(":scope > .dbu-combat-overlay");
      if (fresh || !this.#combatWindow) old.forEach(overlay => overlay.remove());
      if (fresh) {
        this.element.append(fresh);
        // Skill Specialties: renamed by writing over it, its key kept; Enter in the new one's field adds it.
        for (const field of fresh.querySelectorAll("[data-specialty-name]")) {
          field.addEventListener("change", () => {
            const name = field.value.trim();
            if (!name) { field.value = field.defaultValue; return; }
            this.actor.update({ "system.skillSpecialties": (this.actor.system.skillSpecialties ?? [])
              .map(entry => ((entry.id === field.dataset.specialtyName) ? { ...entry, name } : { ...entry })) });
          });
          field.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); field.blur(); } });
        }
        for (const field of fresh.querySelectorAll("[data-specialty-new]")) {
          field.addEventListener("keydown", event => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            fresh.querySelector(`[data-action="addSpecialty"][data-base="${field.dataset.specialtyNew}"]`)?.click();
          });
        }
        fresh.addEventListener("pointerdown", event => { if (event.target === fresh) this.#closeCombatWindow(); });
        if (!this.#combatKey) {
          this.#combatKey = event => {
            if ((event.key !== "Escape") || !this.#combatWindow) return;
            event.preventDefault();
            event.stopPropagation();
            this.#closeCombatWindow();
          };
          document.addEventListener("keydown", this.#combatKey, true);
        }
      }
    }

    // An Attribute Addition's or a Skill Improvement's Benefits: its window of toggles.
    for (const button of this.element.querySelectorAll("[data-benefit]")) {
      button.addEventListener("click", () => this.#openBenefits(button));
    }

    // Recorded, not re-rendered: opening a section is a local thing, and re-rendering
    // to record it would be the very jump this is here to avoid.
    for (const details of this.element.querySelectorAll("details[data-section]")) {
      details.addEventListener("toggle", () => {
        this.#openSections[details.dataset.section] = details.open;
      });
    }

    for (const handler of this.#dragDrop) handler.bind(this.element);
    this.#bindActionTotals();
    this.#bindRange('input[name="system.powerLevel"]', 1, DBUCharacterData.MAX_POWER_LEVEL);
  }

  /**
   * Let the unlocked Combat tab set how many Actions a character has this round.
   *
   * What is stored is the modifier, not the total, since the total is derived - so a
   * typed total is turned back into the adjustment that produces it.
   */
  #bindActionTotals() {
    const bases = {
      standard: DBUCharacterData.BASE_STANDARD_ACTIONS,
      counter: DBUCharacterData.BASE_COUNTER_ACTIONS
    };

    for (const input of this.element.querySelectorAll("input[data-action-type]")) {
      input.addEventListener("change", () => {
        const type = input.dataset.actionType;
        const total = Math.max(0, Math.floor(Number(input.value)) || 0);
        this.actor.update({ [`system.actionModifiers.${type}`]: total - bases[type] });
      });
    }
  }

  /**
   * Keep a numeric field within a range. The upper bound is applied while typing, but
   * the lower bound only on commit: clamping an empty field up mid-edit would fight
   * the user as they clear it to type a new value.
   */
  #bindRange(selector, min, max, fallback = min) {
    const input = this.element.querySelector(selector);
    if (!input) return;

    input.addEventListener("input", () => {
      const value = Math.floor(Number(input.value));
      if (Number.isFinite(value) && (value > max)) input.value = String(max);
    });

    input.addEventListener("change", () => {
      const value = Math.floor(Number(input.value));
      const clamped = Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;
      if (input.value !== String(clamped)) input.value = String(clamped);
    });
  }

  /** How full a resource pool is, as a 0-100 width for its meter. */
  /**
   * The Long Range box (the user's): from how many Squares away an attack is at Long Range - 9, 2 more for each Size Category after
   * Large, and what an effect moves it by (a Custom Buff's "Long Range Distance") - as maneuvers.mjs atLongRange counts it.
   */
  #longRangeBox() {
    const sized = 2 * sizesAboveLarge(this.actor);
    const moved = Number(this.actor.system.effects?.slots?.["longRange.squares"]?.add) || 0;
    const squares = LONG_RANGE_SQUARES + sized + moved;
    const parts = [`${LONG_RANGE_SQUARES} Squares`, sized ? `+${sized} for its Size` : "", moved ? `${(moved > 0) ? "+" : ""}${moved} by an effect` : ""]
      .filter(Boolean).join(", ");
    const ignored = this.actor.system.effects?.slots?.["longRange.ignore"] === true;
    return { value: `${squares}+ sq.`,
      tip: `An attack from ${squares} Squares away or more is at Long Range: ${parts}.${ignored ? " Its penalty is ignored by an effect." : ""}` };
  }

  static #percentFull({ value, max }) {
    if (!max) return 0;
    return Math.min(100, Math.max(0, Math.round((value / max) * 100)));
  }

  /** Read an attribute cell as a non-negative integer, treating blank/invalid as 0. */
  /**
   * The Benefits window of an Attribute Addition or a Skill Improvement, over the sheet. Its toggles change only the window;
   * Close (or Escape, or a click beside it) writes the row's hidden fields and submits them as one change.
   *
   * Attributes: two rows of seven, one +1 each - the same in both, +2. Skills: one toggle a Skill, by its Attribute, up to the
   * row's slots; the Level 1 one may take a Skill twice (`pairs`). Green, chosen; red, past this row's cap - choosable still.
   * The slots full, the Skills not chosen are shut: it is the row's count, not a cap.
   */
  #openBenefits(button) {
    const cell = button.closest("[data-benefit-scope]");
    let data;
    try { data = JSON.parse(button.dataset.benefitData ?? "{}"); } catch { return; }
    const kind = button.dataset.benefit;
    const picks = [...(data.picks ?? [])];
    const escape = text => String(text).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const attributes = Object.entries(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS)
      .map(([key, abbr]) => ({ key, abbr, name: DBUCharacterSheet.#attributeName(key) }));
    const skills = Object.entries(this.actor.system.skillTable ?? DBUCharacterData.SKILLS)
      .map(([key, skill]) => ({ key, name: skill.label, attribute: skill.attribute }));
    const counted = list => list.reduce((map, key) => { if (key) map[key] = (map[key] ?? 0) + 1; return map; }, {});
    // A row's Level, or a Character Perk's.
    const levelText = () => (data.lvl ? `${data.perk ? "Character Perk · " : ""}Power Level ${data.lvl} · ` : "");

    const overlay = document.createElement("div");
    overlay.className = "dbu-benefit-overlay";
    overlay.innerHTML = `<div class="dbu-benefit-window" role="dialog" aria-modal="true">
      <header><h3></h3><span class="dbu-benefit-sub"></span></header>
      <div class="dbu-benefit-body"></div>
      <footer><button type="button" class="dbu-benefit-close">Close</button></footer></div>`;
    this.element.append(overlay);
    const body = overlay.querySelector(".dbu-benefit-body");
    const title = overlay.querySelector("h3");
    const sub = overlay.querySelector(".dbu-benefit-sub");

    const toggle = ({ id, on, over, shut, html, tip }) => `<button type="button" class="dbu-benefit-toggle${on ? " on" : ""}${over ? " over" : ""}"
      data-toggle="${escape(id)}" aria-pressed="${on}" ${shut ? "disabled" : ""} data-tooltip="${escape(tip)}">${html}</button>`;

    const drawAttributes = () => {
      title.textContent = "Attribute Addition";
      sub.textContent = `${levelText()}${(data.cap >= DBUCharacterSheet.NO_CAP) ? "No Score cap" : `Score cap ${data.cap}`}`;
      body.innerHTML = [0, 1].map(slot => `<div><div class="dbu-benefit-label">${slot ? "Second" : "First"} +1</div>
        <div class="dbu-benefit-row attributes">${attributes.map(({ key, abbr, name }) => {
          const from = (Number(data.before?.[key]) || 0) + ((picks[1 - slot] === key) ? 1 : 0);
          const over = (from + 1) > data.cap;
          return toggle({ id: `${slot}:${key}`, on: picks[slot] === key, over,
            tip: `${name}: ${from} → ${from + 1}${over ? ` (cap ${data.cap})` : ""}`,
            html: `<span class="abbr">${abbr}</span><span class="name">${name}</span><span class="step">${from}→${from + 1}</span>` });
        }).join("")}</div></div>`).join("") + summary();
    };
    const drawSkills = () => {
      const counts = counted(picks);
      const pairTaken = Object.values(counts).filter(n => n > 1).length >= (Number(data.pairs) || 0);
      title.textContent = data.title ?? "Skill Improvement";
      sub.textContent = `${levelText()}${(data.cap >= DBUCharacterSheet.NO_CAP) ? "No Rank cap" : `Rank cap ${data.cap}`} · ${picks.length} of ${data.slots} Ranks`;
      body.innerHTML = attributes.map(({ key: attribute, name: attributeName }) => {
        const list = skills.filter(skill => skill.attribute === attribute);
        if (!list.length) return "";
        return `<div><div class="dbu-benefit-label">${attributeName}</div><div class="dbu-benefit-row skills">${list.map(({ key, name }) => {
          const mine = counts[key] ?? 0;
          const have = Number(data.before?.[key]) || 0;
          const room = picks.length < data.slots;
          const adds = (mine === 0) ? room : ((mine === 1) && !pairTaken && room);
          const to = have + mine + ((mine === 0) && adds ? 1 : 0);
          // Red where what it holds - or the next Rank it would take - passes the cap; or, the race's, where it would push the
          // table's Ranks past theirs.
          const over = ((have + mine + (adds ? 1 : 0)) > data.cap) || (data.overflow ?? []).includes(key);
          return toggle({ id: key, on: mine > 0, over, shut: !mine && !adds,
            tip: `${name}: ${have} Rank${(have === 1) ? "" : "s"} before this row${over ? ` (cap ${data.cap})` : ""}`,
            html: `${(mine > 1) ? `<span class="badge">+${mine}</span>` : ""}<span class="name">${escape(name)}</span>`
              + `<span class="step">${have}→${to}</span>` });
        }).join("")}</div></div>`;
      }).join("") + `<div class="dbu-benefit-hint">${data.pairs ? "One Skill may take 2 of these Ranks: choose it a second time. " : ""}`
        + `${(picks.length >= data.slots) ? `All ${data.slots} Ranks chosen: choose a Skill again to take its Rank back.` : ""}</div>` + summary();
    };
    const summary = () => {
      const counts = counted(picks);
      const names = (kind === "attributes")
        ? Object.entries(counts).map(([key, n]) => `+${n} ${DBUCharacterSheet.#attributeName(key)}`)
        : skills.filter(({ key }) => counts[key]).map(({ key, name }) => ((counts[key] > 1) ? `+${counts[key]} ${name}` : name));
      const over = Object.entries(counts).filter(([key, n]) => (((Number(data.before?.[key]) || 0) + n) > data.cap)
        || (data.overflow ?? []).includes(key))
        .map(([key]) => ((kind === "attributes") ? DBUCharacterSheet.#attributeName(key) : ((this.actor.system.skillTable ?? DBUCharacterData.SKILLS)[key]?.label ?? key)));
      return `<div class="dbu-benefit-summary">${names.length ? `<b>${escape(names.join(", "))}</b>` : "Nothing chosen yet."}`
        + `${over.length ? ` <span class="over">— ${escape(over.join(", "))} over the cap of ${data.cap}</span>` : ""}</div>`;
    };
    const draw = () => ((kind === "attributes") ? drawAttributes() : drawSkills());

    body.addEventListener("click", event => {
      const pressed = event.target.closest("[data-toggle]");
      if (!pressed || pressed.disabled) return;
      const id = pressed.dataset.toggle;
      if (kind === "attributes") {
        const [slot, key] = id.split(":");
        picks[Number(slot)] = (picks[Number(slot)] === key) ? null : key;
      } else {
        const counts = counted(picks);
        const mine = counts[id] ?? 0;
        const pairTaken = Object.values(counts).filter(n => n > 1).length >= (Number(data.pairs) || 0);
        const adds = (picks.length < data.slots) && ((mine === 0) || ((mine === 1) && !pairTaken));
        if (adds) picks.push(id);
        else for (let at = picks.length - 1; at >= 0; at--) if (picks[at] === id) picks.splice(at, 1);
      }
      draw();
      body.querySelector(`[data-toggle="${CSS.escape(id)}"]`)?.focus();
    });

    const close = () => {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
      const fields = (kind === "attributes")
        ? Array.from(cell.querySelectorAll("[data-benefit-attribute]")) : Array.from(cell.querySelectorAll("[data-benefit-skill]"));
      const counts = counted(picks);
      const values = (kind === "attributes") ? fields.map(field => String(counts[field.dataset.benefitAttribute] ?? 0))
        : fields.map((field, at) => picks.filter(Boolean)[at] ?? "");
      const changed = fields.filter((field, at) => field.value !== values[at]);
      fields.forEach((field, at) => { field.value = values[at]; });
      changed[0]?.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const onKey = event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    document.addEventListener("keydown", onKey, true);
    overlay.querySelector(".dbu-benefit-close").addEventListener("click", close);
    overlay.addEventListener("pointerdown", event => { if (event.target === overlay) close(); });
    draw();
    body.querySelector("[data-toggle]:not([disabled])")?.focus();
  }

  /** GM only: put the published Talents in the compendium to drag from. */
  static async _onImportTalents() {
    return importCoreTalents();
  }

  /**
   * GM only: read every Talent back from its file.
   *
   * Importing leaves an existing Talent alone, because a GM may have edited it. This is
   * how to say "take the file's version instead" - on a button, so an edit is never
   * lost by surprise.
   */
  static async _onReloadTalents() {
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Reload Talents from files" },
      content: "<p>Every core Talent will be overwritten with what its file says. "
             + "Edits made in Foundry to those Talents are lost. Continue?</p>",
      modal: true,
      rejectClose: false
    });
    if (!confirmed) return;
    return reloadCoreTalents();
  }

  /**
   * A list typed into - a Talent Addition row's, a Custom Buff's Effect. The box shows what is chosen; focused, the whole list opens under it (over it,
   * where there is no room below), and each letter narrows it to the names - or the Categories - holding them, those letters
   * marked. A click, or Enter on the one marked by the arrows, writes the hidden field and submits it as the row's change; Escape
   * or a click away closes it and puts the chosen name back.
   */
  static #bindCombo(combo) {
    const field = combo.querySelector('input[type="hidden"]');
    const box = combo.querySelector(".dbu-combo-input");
    const list = combo.querySelector(".dbu-combo-list");
    if (!field || !box || !list) return;
    const options = Array.from(list.querySelectorAll(".dbu-combo-option"));
    const groups = Array.from(list.querySelectorAll(".dbu-combo-group"));
    const empty = list.querySelector(".dbu-combo-empty");
    const labelOf = value => options.find(option => option.dataset.value === value)?.textContent?.trim() ?? "";
    const chosenLabel = () => (field.value ? labelOf(field.value) : "");
    box.value = chosenLabel();
    let shown = [];
    let active = -1;
    const escape = text => String(text).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

    const paint = () => {
      shown.forEach((option, index) => option.classList.toggle("active", index === active));
      // Kept in sight by scrolling the list alone - never what is under it, which would close it (onScroll).
      const marked = shown[active];
      if (marked && !list.hidden) {
        if (marked.offsetTop < list.scrollTop) list.scrollTop = marked.offsetTop;
        else if ((marked.offsetTop + marked.offsetHeight) > (list.scrollTop + list.clientHeight)) {
          list.scrollTop = marked.offsetTop + marked.offsetHeight - list.clientHeight;
        }
      }
    };
    const draw = typed => {
      // The spreadsheet's sign as a keyboard types it ("+-1/4", a Custom Buff's).
      const query = String(typed ?? "").trim().toLowerCase().replace("+/-", "\u00b1").replace("+-", "\u00b1");
      const groupHit = new Set(groups.filter(group => group.dataset.group.toLowerCase().includes(query)).map(group => group.dataset.group));
      shown = [];
      for (const option of options) {
        const name = option.textContent.trim();
        const none = option.dataset.value === "";
        const hit = !query || (!none && (groupHit.has(option.dataset.group) || name.toLowerCase().includes(query)));
        option.hidden = !hit;
        const at = (query && !none) ? name.toLowerCase().indexOf(query) : -1;
        option.innerHTML = (at < 0) ? escape(name) : `${escape(name.slice(0, at))}<mark>${escape(name.slice(at, at + query.length))}</mark>`
          + escape(name.slice(at + query.length));
        if (hit) shown.push(option);
      }
      for (const group of groups) {
        group.hidden = !options.some(option => !option.hidden && (option.dataset.group === group.dataset.group));
      }
      if (empty) empty.hidden = shown.length > 0;
      active = shown.findIndex(option => option.dataset.value && (option.dataset.value === field.value));
      if (query || (active < 0)) active = shown.findIndex(option => option.dataset.value !== "");
      paint();
    };
    // Out of the table (the user's: it was cut short inside it) - placed against the screen, under the box where it fits, else on the
    // side with more room, no taller than that room; placed again as typing changes its height.
    const place = () => {
      if (list.hidden) return;
      const at = box.getBoundingClientRect();
      const below = window.innerHeight - at.bottom - 8;
      const above = at.top - 8;
      Object.assign(list.style, { position: "fixed", left: `${at.left}px`, right: "auto", bottom: "auto",
        width: `${Math.max(at.width, 180)}px`, maxHeight: "" });
      const wanted = Math.min(list.scrollHeight, 320);
      const up = (below < wanted) && (above > below);
      list.style.maxHeight = `${Math.max(90, Math.min(320, up ? above : below))}px`;
      const top = up ? (at.top - 2 - list.offsetHeight) : (at.bottom + 2);
      list.style.top = `${top}px`;
      // A window moved by a transform puts "fixed" inside it: corrected by where it actually landed.
      const real = list.getBoundingClientRect();
      if (Math.abs(real.left - at.left) > 1) list.style.left = `${at.left + (at.left - real.left)}px`;
      if (Math.abs(real.top - top) > 1) list.style.top = `${top + (top - real.top)}px`;
    };
    const open = () => {
      if (!list.hidden) return place();
      list.hidden = false;
      box.setAttribute("aria-expanded", "true");
      place();
      // Opened on the one chosen, as a list is: a long list is not read from its top to find it.
      paint();
    };
    // Scrolled while open, it would float away from its box: closed instead - not by scrolling the list itself.
    const onScroll = event => {
      if (!combo.isConnected) return document.removeEventListener("scroll", onScroll, true);
      if (!list.hidden && !list.contains(event.target)) close();
    };
    document.addEventListener("scroll", onScroll, true);
    const close = () => {
      list.hidden = true;
      box.setAttribute("aria-expanded", "false");
      box.value = chosenLabel();
    };
    const pick = option => {
      if (!option) return;
      list.hidden = true;
      box.setAttribute("aria-expanded", "false");
      box.value = labelOf(option.dataset.value);
      box.blur();
      if (field.value === option.dataset.value) return;
      field.value = option.dataset.value;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    };

    box.addEventListener("focus", () => {
      box.select();
      draw("");
      open();
    });
    box.addEventListener("input", () => {
      draw(box.value);
      open();
    });
    // The box is the list's, not the form's: its own change submits nothing.
    box.addEventListener("change", event => event.stopPropagation());
    box.addEventListener("keydown", event => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        if (list.hidden) {
          draw("");
          open();
        } else active = Math.min(shown.length - 1, active + 1);
        paint();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        active = Math.max(0, active - 1);
        paint();
      } else if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        if (!list.hidden) pick(shown[active]);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
        box.blur();
      }
    });
    // Picked on the press, before the box loses its focus and closes the list.
    list.addEventListener("pointerdown", event => {
      const option = event.target.closest(".dbu-combo-option");
      event.preventDefault();
      if (option && !option.hidden) pick(option);
    });
    box.addEventListener("blur", () => {
      if (!list.hidden) close();
    });
  }

  /** The Talents made to match where they come from - the Progression tab, a Racial Trait - and those from nowhere taken off. */
  static async _onRefreshTalents() {
    return refreshTalents(this.actor);
  }

  /** GM only: put the published Maneuvers in the compendium to drag from. */
  static async _onImportManeuvers() {
    return importCoreManeuvers();
  }

  /** Its race's Racial Traits being given now (race-traits.mjs) - once at a time. */
  #raceTraitsGiving = false;

  /**
   * A race Trait's row exchanged for a Factor Trait (the user's, 2026-11-27): every Factor Trait that may take its place - those not this
   * character's dimmed with why, and taken all the same - or, one already exchanged, the race Trait restored.
   */
  static async _onExchangeRacialTrait(event, target) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(target.dataset.itemId ?? "");
    if (!item) return;
    const { original, current, choices } = exchangeChoices(this.actor, item);
    if (!original) return;
    // Add Racial Trait's window (the user's: "que sea igual"): a search over them, its Factor beside each, those not this character's
    // dimmed with why on hover - or left out where Settings' "Only Traits you may have" is ticked - and the race Trait to restore first.
    const listed = choices.filter(choice => !this.actor.system.hideUnfitTraits || !choice.why);
    if (!listed.length && !current) {
      ui.notifications.info(`No Factor Trait takes the place of ${original.name}.`);
      return;
    }
    const escape = Handlebars.escapeExpression;
    const { pickedName, wireNameSearch } = await import("../search.mjs");
    const RESTORE = "@restore";
    const restore = current ? `<li class="gear-quality-option" data-feature-option="${RESTORE}" data-name="${escape(`Restore ${original.name}`)}"
      data-tooltip="${escape(`${original.name} back, in place of ${item.name}`)}">${escape(`Restore ${original.name}`)}
      <span class="gear-quality-cost">${escape(racialTraitRace(original.owner, original.subrace))}</span></li>` : "";
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog", "dbu-ua-search"],
      window: { title: `${this.actor.name} - Exchange ${item.name}` },
      position: { width: 420 },
      content: `<div class="gear-add-quality">
        <input type="text" class="gear-quality-search" data-feature-search autocomplete="off" autofocus placeholder="Type a Factor Trait"/>
        <ol class="gear-quality-list" data-feature-list>${restore}
          ${listed.map(choice => {
            const file = getTrait(choice.id);
            return `<li class="gear-quality-option${(choice.why === "Already had") ? " blocked" : (choice.why ? " unfit" : "")}"
              data-feature-option="${escape(choice.id)}" data-name="${escape(choice.name)}" data-also="${escape(choice.factor)}"
              data-tooltip="${escape([choice.why, racialTraitKind(file), file?.description ?? "", factorSummary(file?.owner)].filter(Boolean).join(" - "))}">${escape(choice.name)}
              <span class="gear-quality-cost">${escape(racialTraitRace(String(file?.race ?? ""), "", file?.owner))}</span></li>`;
          }).join("")}
          <li class="gear-quality-none" data-feature-none hidden>None starts with that.</li>
        </ol></div>`,
      buttons: [
        { action: "add", label: "Exchange", default: true, callback: (ev, button, dialog) =>
          pickedName(dialog.element.querySelector("[data-feature-search]"), dialog.element.querySelector("[data-feature-list]")) || null },
        { action: "cancel", label: "Cancel" }
      ],
      render: (event, dialog) => {
        const root = dialog.element;
        wireNameSearch(root.querySelector("[data-feature-search]"), root.querySelector("[data-feature-list]"), {
          alwaysOpen: true, onSubmit: () => root.querySelector('button[data-action="add"]')?.click() });
      },
      rejectClose: false
    });
    if (!picked || (typeof picked !== "string")) return;
    if (picked === RESTORE) return exchangeRaceTrait(this.actor, item.id, "");
    const choice = choices.find(each => each.id === picked);
    if (!choice) return;
    if (choice.why === "Already had") return ui.notifications.warn(`${this.actor.name} already has ${choice.name}.`);
    if (choice.why) ui.notifications.warn(`${this.actor.name}: ${choice.why} - ${choice.name} taken all the same.`);
    return exchangeRaceTrait(this.actor, item.id, picked);
  }

  /** Settings' Refresh Racial Traits (the user's, 2026-11-27): any held twice taken off, and the race's put right (race-traits.mjs). */
  static async _onRefreshRacialTraits() {
    if (!this.isEditable) return;
    const removed = await refreshRaceTraits(this.actor);
    // And each one's script made again from its file, its Option and choices kept (race-traits.mjs refreshTraitScripts).
    const rewritten = await refreshTraitScripts(this.actor);
    ui.notifications.info(`${this.actor.name}: Racial Traits refreshed${removed ? ` - ${removed} held twice taken off` : ""}${
      rewritten ? ` - ${rewritten} brought up to date with their files` : ""}.`);
  }

  /**
   * The Secondary Racial Traits picked (race-traits.mjs) - in the Racial Skill Ranks' window (the user's, 2026-11-27): a tile each, by
   * Category (Body, Mind), saying whether it is a Secondary or a Subrace Trait; how many of how many above; the slots full, those not picked
   * shut until one is taken back. A Minion's second Subrace Trait red (one at most). Written as it closes.
   */
  /** The Racial Options left unanswered, asked again - only those (race-traits.mjs answerRaceTraitQuestions). */
  static async _onSetRacialOptions() {
    if (!this.isEditable) return;
    await answerRaceTraitQuestions(this.actor);
  }

  static async _onPickRacialTraits() {
    if (!this.isEditable) return;
    const plan = raceTraitPlan(this.actor);
    if (!plan?.pool.length) return;
    const picks = [...plan.picked];
    const escape = Handlebars.escapeExpression;
    const overlay = document.createElement("div");
    overlay.className = "dbu-benefit-overlay";
    overlay.innerHTML = `<div class="dbu-benefit-window" role="dialog" aria-modal="true">
      <header><h3>${plan.minion ? "Racial Traits (Minion)" : "Secondary Racial Traits"}</h3><span class="dbu-benefit-sub"></span></header>
      <div class="dbu-benefit-body"></div>
      <footer><button type="button" class="dbu-benefit-close">Close</button></footer></div>`;
    this.element.append(overlay);
    const body = overlay.querySelector(".dbu-benefit-body");
    const sub = overlay.querySelector(".dbu-benefit-sub");
    const kindOf = file => (file.subrace ? "Subrace" : "Secondary");
    const category = file => String(file.category ?? "").replace(/^./, letter => letter.toUpperCase()) || "Other";
    const groups = [...new Set(plan.pool.map(category))].sort((a, b) => ["Body", "Mind"].indexOf(a) - ["Body", "Mind"].indexOf(b));
    const draw = () => {
      const subraces = picks.filter(id => getTrait(id)?.subrace).length;
      sub.textContent = `${plan.minion ? "Minion: two Secondary, or one and a Subrace Trait · " : ""}${picks.length} of ${plan.choose} Racial Traits`;
      body.innerHTML = groups.map(group => `<div><div class="dbu-benefit-label">${escape(group)}</div><div class="dbu-benefit-row skills">${
        plan.pool.filter(file => category(file) === group).map(file => {
          const on = picks.includes(file.id);
          const shut = !on && (picks.length >= plan.choose);
          const over = on && plan.minion && file.subrace && (subraces > 1);
          const tip = [`${file.name} - ${category(file)} · ${kindOf(file)}`, over ? "A Minion has one Subrace Trait at most" : "",
            plainText(file.description ?? "")].filter(Boolean).join(" - ");
          return `<button type="button" class="dbu-benefit-toggle${on ? " on" : ""}${over ? " over" : ""}" data-toggle="${escape(file.id)}"
            aria-pressed="${on}" ${shut ? "disabled" : ""} data-tooltip="${escape(tip)}"><span class="name">${escape(file.name)}</span>`
            + `<span class="step">${kindOf(file)}</span></button>`;
        }).join("")}</div></div>`).join("")
        + `<div class="dbu-benefit-hint">${(picks.length >= plan.choose) ? `All ${plan.choose} chosen: choose one again to take it back.` : ""}</div>`
        + `<div class="dbu-benefit-summary">${picks.length ? `<b>${escape(picks.map(id => getTrait(id)?.name ?? id).join(", "))}</b>` : "Nothing chosen yet."}</div>`;
    };
    body.addEventListener("click", event => {
      const pressed = event.target.closest("[data-toggle]");
      if (!pressed || pressed.disabled) return;
      const id = pressed.dataset.toggle;
      const at = picks.indexOf(id);
      if (at >= 0) picks.splice(at, 1);
      else if (picks.length < plan.choose) picks.push(id);
      draw();
      body.querySelector(`[data-toggle="${CSS.escape(id)}"]`)?.focus();
    });
    const close = () => {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
      const same = (picks.length === plan.picked.length) && picks.every(id => plan.picked.includes(id));
      if (!same) this.actor.update({ "system.racialPicks": picks });
    };
    const onKey = event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    overlay.querySelector(".dbu-benefit-close").addEventListener("click", close);
    overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    draw();
  }

  /** A Fusion's Awakening had or left out for this Fusion ("choose which Awakenings they have access to") - its Fusion tab's tick. */
  static async _onToggleFusionAwakening(event, target) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(target.dataset.itemId ?? "");
    if (!item) return;
    return item.update({ "flags.dbu-ttrpg.fusionOff": !target.checked });
  }

  /**
   * Give this character the Core Maneuvers they are missing.
   *
   * New characters get them when they are created, but one made before Maneuvers became
   * Items has none - and without this there would be no way to hand them over except by
   * dragging six things out of a compendium.
   */
  static async _onGrantManeuvers() {
    const held = new Set(this.actor.items
      .filter(item => item.type === "maneuver")
      .map(item => item.system.maneuverId || item.name));

    const missing = coreManeuverItems({ adversary: isAdversary(this.actor) })
      .filter(entry => !held.has(entry.system.maneuverId) && !held.has(entry.name));

    if (!missing.length) {
      ui.notifications.info(`${this.actor.name} already has every core Maneuver.`);
      return;
    }

    await this.actor.createEmbeddedDocuments("Item", missing);
    ui.notifications.info(`Gave ${this.actor.name} ${missing.length} core Maneuver(s).`);
  }

  /**
   * Give the character an Item: pick one from the files for that list, and a copy of it
   * becomes theirs.
   *
   * Every Item there is is offered, and nothing is counted: how they came by it - the Gear
   * Kit, a find, a gift - is between the player and the ARC.
   */
  static async _onAddGear(event, target) {
    const list = target.dataset.list || "basic";
    const offered = gearOfList(traitsOfKind("gear"), list);

    if (!offered.length) {
      ui.notifications.info("There are no Items of that kind to add yet.");
      return;
    }

    // Grouped by Item Type where a list holds more than one - Basic Items and Accessories
    // share theirs.
    // Special ones apart: "Special Basic Items cannot be obtained by Crafting and can only be
    // gained from your ARC."
    const groups = Object.entries(GEAR_TYPES)
      .filter(([, type]) => type.list === list)
      .flatMap(([key, type]) => [
        { label: type.label,
          items: offered.filter(entry => (typeOf(entry) === key) && (entry.special !== true)) },
        // "Special Buddies come in two categories: Greater Buddies or Unique Buddies."
        ...((key === "buddy")
          ? ["greater", "unique"].map(kind => ({
              label: `Special ${type.label} - ${kind === "greater" ? "Greater" : "Unique"}`,
              items: offered.filter(entry => (typeOf(entry) === key) && (entry.special === true)
                && (String(entry.buddyKind ?? "").toLowerCase() === kind)) }))
          : [{ label: `Special ${type.label}`,
              items: offered.filter(entry => (typeOf(entry) === key) && (entry.special === true)) }])
      ])
      .filter(group => group.items.length);

    const escape = Handlebars.escapeExpression;
    const options = groups.map(group => `
      <optgroup label="${escape(group.label)}">
        ${group.items.map(definition =>
          `<option value="${escape(definition.id)}">${escape(definition.name)}</option>`).join("")}
      </optgroup>`).join("");

    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${this.actor.name} - Add Item` },
      content: `<select name="gear" class="dbu-gear-pick">${options}</select>`,
      buttons: [
        {
          action: "confirm",
          label: "Add",
          callback: (event, button, dialog) =>
            dialog.element.querySelector('select[name="gear"]')?.value ?? null
        },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });

    const definition = offered.find(entry => entry.id === chosen);
    if (!definition) return;
    return this.giveGear(definition);
  }

  /**
   * Give this character an Item from its file, asking what it asks when it is gained. From the Gear
   * tab's Add, and from the Create Maneuver once it is made - `made`, which records its maker's
   * Ingenuity without asking about a Gear Kit, and `craftDC`, where Create already said which.
   */
  async giveGear(definition, { made = false, craftDC = "", materialized = false, to = null } = {}) {
    const escape = Handlebars.escapeExpression;
    // Given to someone else - Projectile Materialization's Ally - relayed where they are not this user's.
    const recipient = to ?? this.actor;
    const give = async list => {
      if (materialized) for (const each of list) each.system = { ...(each.system ?? {}), materialized: true };
      if (recipient === this.actor) return this.actor.createEmbeddedDocuments("Item", list);
      const { requestCreateItem } = await import("../chat.mjs");
      for (const each of list) await requestCreateItem(recipient, each);
    };

    // What it records off this character, and the trigger asked now - both can be changed on the
    // Item afterwards.
    const data = gearItemFrom(definition, this.actor);

    // A Device: "records the creator's Ingenuity at its time of creation or, if it is gained from a
    // Gear Kit, it records a value equal to the Score Limit for your starting Tier of Power." Which
    // of the two is asked, and the starting Tier with it (the user's ruling) - unless it was made.
    if ((data.system.records === "ingenuity") && !made) {
      // Minion Creation, Step 12: "Create a Gear Kit ... using your Master's base Tier of Power" - offered first for a Minion.
      const kitMaster = (this.actor.type === "minion") ? game.actors?.get(masterOf(this.actor)) : null;
      const kitTier = Math.max(1, Number(kitMaster?.system?.baseTierOfPower) || 1);
      const kit = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${definition.name} - Recorded Ingenuity` },
        content: `<p class="dbu-respond-hint">Made by ${escape(this.actor.name)}, it records their Ingenuity
            (${Number(this.actor.system.ingenuity) || 0}). From a Gear Kit, the Score Limit of their starting Tier of Power.</p>
          <label class="dbu-wager"><span>Starting Tier of Power</span>
            <input type="number" name="tier" value="${kitTier}" min="1" step="1"/>
            <em>Score Limit 8 at Tier 1, +3 a Tier</em></label>`,
        buttons: [
          { action: "made", label: "Made by them" },
          { action: "kit", label: "From a Gear Kit", callback: (event, button, dialog) =>
            ({ tier: Number(dialog.element.querySelector('input[name="tier"]')?.value) || 1 }) },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!kit || (kit === "cancel")) return;
      if (typeof kit === "object") data.system.recorded = gearKitIngenuity(kit.tier);
    }

    // "Upon creating this Basic Item, select an Item ... you possess for it to be connected
    // to." Asked now, among the character's own; refused if there is nothing to connect.
    if (data.system.connects.length) {
      const offered = connectable(this.actor.items.filter(owned => owned.type === "gear"),
        { id: "", system: data.system });
      if (!offered.length) {
        ui.notifications.warn(`${this.actor.name} has nothing for a ${definition.name} to be `
          + "connected to.");
        return;
      }
      const escape = Handlebars.escapeExpression;
      const chosen = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${definition.name} - Connect` },
        content: `<select name="connect" class="dbu-gear-pick">${offered
          .map(item => `<option value="${escape(item.id)}">${escape(item.name)}</option>`)
          .join("")}</select>`,
        buttons: [
          {
            action: "confirm",
            label: "Connect",
            callback: (event, button, dialog) =>
              dialog.element.querySelector('select[name="connect"]')?.value ?? null
          },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!offered.some(item => item.id === chosen)) return;
      data.system.connectedTo = chosen;
      // A Collar is found by its pair wherever it ends up, so the pair goes with the id.
      data.system.connectedPair = offered.find(item => item.id === chosen)?.system.pairId ?? "";
    }

    // "Dragon Balls come in sets of 2~7 balls." Which set, and which ball of it - named for
    // it, so a character holding several can tell them apart.
    if (data.system.set.max) {
      const set = await DBUCharacterSheet.#askSet(definition.name, data.system.set);
      if (!set) return;
      data.system.set.size = set.size;
      data.system.set.number = set.number;
      data.name = `${definition.name} (${set.number}-Star)`;
    }

    // How many, where the file leaves it to whoever gives it - Ingredients, an Adventure Resource.
    if (definition.chargesAsked === true) {
      const count = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: definition.name },
        content: `<label class="dbu-wager"><span>How many</span>
          <input type="number" name="count" value="1" min="0" step="1" autofocus/></label>`,
        buttons: [
          { action: "give", label: "Give", default: true, callback: (event, button, dialog) =>
            Math.max(0, Math.floor(Number(dialog.element.querySelector('input[name="count"]')?.value) || 0)) },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (typeof count !== "number") return;
      data.system.charges = count;
      data.system.chargesMax = count;
    }

    // "Bags of Senzu Beans come in various sizes" - which one, asked now, and its dice are
    // what the charges are rolled with.
    if (data.system.sizes.length) {
      const size = await DBUCharacterSheet.#askSize(definition.name, data.system.sizes);
      if (!size) return;
      data.system.size = size.label;
      data.system.chargesDice = size.dice;
    }

    // "Craft DC: Variable (Qualified ~ Grandmaster)" - which, asked now: it is the
    // Concealment Check it asks for, and what can destroy it.
    if (data.system.craftDCChoices?.length) {
      const labels = DBUCharacterData.DIFFICULTIES;
      const chosen = data.system.craftDCChoices.includes(craftDC) ? craftDC : await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${definition.name} - Craft DC` },
        content: "",
        buttons: [
          ...data.system.craftDCChoices.map(key => ({ action: key, label: labels[key]?.label ?? key })),
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!data.system.craftDCChoices.includes(chosen)) return;
      const made = atCraftDC(data.system, chosen, labels);
      data.system.craftDC = made.craftDC;
      data.system.scan = made.scan;
    }

    // "Upon gaining this Special Item, a Character is assigned with this." Picked now,
    // among the world's characters, and changeable on the Item.
    if (data.system.assignsCharacter) {
      const chosen = await DBUCharacterSheet.#askCharacter(definition.name, this.actor);
      if (!chosen) return;
      data.system.assigned = chosen;
    }

    // "When you gain or create this Accessory, you must declare an Intended Character."
    // Any character of the world's, the one gaining it first; changeable on the Item.
    if (data.system.declaresIntended) {
      const chosen = await DBUCharacterSheet.#askCharacter(definition.name, this.actor,
        { holderToo: true, title: "Intended Character", confirm: "Declare" });
      if (!chosen) return;
      data.system.intended = chosen;
    }

    // "Select up to 1d6 Medibugs from the categories below." Rolled, and shared out.
    if (data.system.portionsDice) {
      const roll = await new Roll(data.system.portionsDice).evaluate();
      await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        flavor: definition.name
      });
      const counts = await DBUCharacterSheet.#askPortions(definition.name, data.system.portions,
        roll.total);
      if (!counts) return;
      data.system.portions = data.system.portions.map((portion, index) =>
        ({ ...portion, count: counts[index] ?? 0 }));
    }

    // "When you create this Basic Item, it has 1d6 Poison Drops." Rolled now, and said.
    if (data.system.chargesDice) {
      const roll = await new Roll(data.system.chargesDice).evaluate();
      await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        flavor: `${definition.name} - ${data.system.chargesLabel || "charges"}`
      });
      data.system.charges = Math.max(0, roll.total);
    }

    // A Buddy: what it asks for when it is gained - its Original Buddy, a Profile, a Skill,
    // Flyin' or Dodgin', a Signature Technique, a Spirit.
    if (data.system.itemType === "buddy") {
      const buddy = await DBUCharacterSheet.#askBuddyChoices(definition, this.actor);
      if (!buddy) return;
      data.system.buddy = { ...data.system.buddy, ...buddy };
    }

    if (data.system.triggers.length > 1) {
      const trigger = await DBUCharacterSheet.#askTrigger(definition.name, data.system.triggers);
      if (!trigger) return;
      data.system.trigger = trigger;
    }

    // Paired, so whatever connects to it can find it on whoever ends up wearing it.
    if (data.system.paired) data.system.pairId = foundry.utils.randomID();

    // "When this Accessory is created, you must create a Key Basic Item for this instance
    // of the Accessory." Made together, and paired: that Key opens this one and no other.
    if (data.system.lock?.locks) {
      data.system.lock.id = foundry.utils.randomID();
      return give([data, keyItemFor(definition.name, data.system.lock.id, getTrait("key"))]);
    }

    // The Key: "When you create this Key, you must target a Base's Door where you are the Owner, or
    // a Basic Item you created that requires it." One of their own locking Items, or a Door - the
    // table's, since there are no Bases here.
    if (definition.key === true) {
      const locks = this.actor.items.filter(owned => owned.system?.lock?.locks && owned.system.lock.id);
      const target = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${definition.name} - for what?` },
        content: `<select name="for" class="dbu-gear-pick">${locks.map(owned =>
          `<option value="${owned.id}">${escape(owned.name)}</option>`).join("")}
          <option value="door">A Base's Door</option></select>`,
        buttons: [
          { action: "confirm", label: "Make", callback: (event, button, dialog) =>
            dialog.element.querySelector('select[name="for"]')?.value ?? null },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!target || (target === "cancel")) return;
      const lock = this.actor.items.get(target);
      data.name = `${definition.name} (${lock ? lock.name : "Base Door"})`;
      data.system.keyFor = lock ? lock.system.lock.id : "";
    }
    return give([data]);
  }

  /** How large a set an Item belongs to, and which of it this one is. */
  static async #askSet(name, set) {
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${name} - Set` },
      content: `
        <label class="dbu-wager"><span>Balls in the set</span>
          <input type="number" name="size" value="${set.max}" min="${set.min}" max="${set.max}"/></label>
        <label class="dbu-wager"><span>This one</span>
          <input type="number" name="number" value="1" min="1" max="${set.max}"/></label>`,
      buttons: [
        {
          action: "confirm",
          label: "Confirm",
          callback: (event, button, dialog) => ({
            size: Math.floor(Number(dialog.element.querySelector('input[name="size"]')?.value)),
            number: Math.floor(Number(dialog.element.querySelector('input[name="number"]')?.value))
          })
        },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!chosen || (typeof chosen !== "object")) return null;

    // Held to what the entry allows, and the ball to the set it is in.
    const size = Math.min(set.max, Math.max(set.min, chosen.size || set.max));
    const number = Math.min(size, Math.max(1, chosen.number || 1));
    return { size, number };
  }

  /** What a row says an Item is: its Type, or for a built one its Category and Grade. */
  static #gearTypeLabel(item, type) {
    const crafted = item.system.crafted;
    if (crafted?.kind === "weapon") {
      const name = getTrait(crafted.category)?.name ?? crafted.category;
      return [WEAPON_SIZES[activeForm(crafted).size]?.label, WEAPON_TYPES[crafted.weaponType]?.label, name]
        .filter(Boolean).join(" ") + ` · Grade ${crafted.grade}`;
    }
    if (crafted?.kind) {
      const name = getTrait(crafted.category)?.name ?? crafted.category;
      // Majin Style's: repaired by its Repair in 5 minutes, or as a Combat Encounter ends.
      return `${name} · Grade ${crafted.grade}${item.getFlag?.("dbu-ttrpg", "defaultCostume") ? " · Default Costume" : ""}`;
    }
    return item.system.special ? `Special ${type.label}` : type.label;
  }

  /** How many Qualities past its Slots a built Item is, or 0. */
  /**
   * A piece of Apparel's Break Value on its row: what is left of it, and - lowered, out of a
   * Combat Encounter, and not destroyed - a way to repair it.
   */
  static #breakRow(item, inCombat) {
    const reading = craftedReading(item.system.crafted, { getTrait, difficulties: {} });
    // Destroyed and broken are one state for Apparel (the user's): what is missing, an old mark among it.
    const lost = reading ? Math.max(0, (Number(reading.breakValue) || 0) - (Number(reading.breakLeft) || 0)) : 0;
    return {
      breakLabel: (reading?.breakLeft === 0) ? "Broken"
        : lost ? `Break Value ${reading.breakLeft}/${reading.breakValue}` : "",
      repairable: Boolean(lost) && !inCombat
    };
  }

  /**
   * Repair a piece of Apparel: "can be repaired via a Qualified Apparel Craft Skill Check,
   * while you are not in a Combat Encounter and have at least an hour of time to spend on
   * repairing the piece of Apparel. Repairing a piece of Apparel allows you to restore the
   * Break Value to maximum, even if the Break Value was reduced to 0." The Check and the hour
   * are the table's; this is what making it does.
   */
  static async _onRepairGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    // A Weapon: "To repair a Weapon, use the Full Repair Adventuring Maneuver" - which it is: its
    // Prerequisite, its Session Limit, the hours asked, and the Life Points once they are spent.
    if (item?.system.crafted?.kind === "weapon") {
      const { adventuringManeuvers, whyNotAdventuring } = await import("../adventure.mjs");
      const definition = getTrait("full-repair");
      const entry = adventuringManeuvers(definition ? [definition] : [], this.actor.system.adventureUses ?? [],
        this.actor.system)[0];
      if (!entry) {
        ui.notifications.warn(`${this.actor.name}: Full Repair needs 2+ Skill Ranks in Craft (Weapons) or (Vehicles).`);
        return;
      }
      const refused = whyNotAdventuring(entry, { adventuring: this.actor.system.adventuring });
      if (refused) {
        ui.notifications.warn(`${this.actor.name}: ${refused}`);
        return;
      }
      return this.#startFullRepair(entry, definition, item.id);
    }
    if (!item?.system.crafted?.kind || (item.system.crafted.destroyed && (item.system.crafted.kind !== "apparel"))) return;
    if (game.combat?.started) {
      ui.notifications.warn("Apparel is not repaired in a Combat Encounter.");
      return;
    }
    await item.update({ "system.crafted.breakLost": 0, "system.crafted.destroyed": false });
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} repairs `
        + `${Handlebars.escapeExpression(item.name)}: its Break Value is whole again.</p>`
    });
  }

  static #overSlots(item) {
    if (!item.system.crafted?.kind) return 0;
    return craftedReading(item.system.crafted,
      { getTrait, difficulties: DBUCharacterData.DIFFICULTIES, data: item.actor?.system ?? null })?.over ?? 0;
  }

  /**
   * Add a piece of Apparel: "Choose a Craftsmanship Grade ... a Size Category ... an Apparel
   * Category ... Apparel Qualities." It starts as Standard Clothing, Grade 1, at the Size the
   * character was built as, with nothing on it - and all of that is changed on the Item.
   */
  static async _onAddApparel(event, target) {
    const data = craftedItemFrom("apparel", this.actor, getTrait);
    if (!data) return;
    const [made] = await this.actor.createEmbeddedDocuments("Item", [data]);
    return made?.sheet?.render(true);
  }

  /**
   * What a Buddy asks when it is gained. A Greater one of "Any (chosen by the ARC ~ cannot be a
   * Special Buddy)" asks which first; then whatever it, or its Original, asks for itself.
   *
   * @returns {Promise<?object>} the answers, or null when put away
   */
  static async #askBuddyChoices(definition, actor) {
    const escape = Handlebars.escapeExpression;
    const pick = async (title, options) => {
      if (!options.length) return "";
      const chosen = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"], window: { title: `${definition.name} - ${title}` },
        content: `<select name="pick" class="dbu-gear-pick">${options.map(([value, label]) =>
          `<option value="${escape(value)}">${escape(label)}</option>`).join("")}</select>`,
        buttons: [{ action: "confirm", label: "Choose", callback: (event, button, dialog) =>
          dialog.element.querySelector('select[name="pick"]')?.value ?? null },
          { action: "cancel", label: "Cancel" }],
        rejectClose: false
      });
      return options.some(([value]) => value === chosen) ? chosen : null;
    };
    const answers = {};
    let original = String(definition.original ?? "").trim().toLowerCase();
    if (original === "any") {
      const ordinary = traitsOfKind("gear").filter(trait => (typeOf(trait) === "buddy") && (trait.special !== true))
        .sort((a, b) => a.name.localeCompare(b.name));
      original = await pick("Original Buddy", ordinary.map(trait => [trait.id, trait.name]));
      if (!original) return null;
      answers.original = original;
    }
    const line = [getTrait(original), definition].filter(Boolean);
    const chooses = [...line].reverse().map(trait => trait.chooses).find(Boolean) ?? "";
    const profiles = Object.entries(PROFILES).filter(([id]) => profileOpen(actor, id)).map(([id, profile]) => [id, profile.label]);
    const techniques = actor.items.filter(item => (item.type === "maneuver")
      && (item.system.tags ?? []).includes("signature") && !item.system.signatureTechnique)
      .map(item => [item.id, item.name]);
    const profileAndFoundation = async () => {
      const profile = await pick("Profile", profiles);
      if (!profile) return false;
      answers.profile = profile;
      const foundations = PROFILES[profile]?.foundations ?? [];
      if (foundations.length > 1) {
        const foundation = await pick("Foundation", foundations.map(key =>
          [key, DBUCharacterData.FOUNDATIONS[key]?.label ?? key]));
        if (!foundation) return false;
        answers.foundation = foundation;
      } else answers.foundation = foundations[0] ?? "";
      return true;
    };
    if (chooses === "profile") {
      if (!await profileAndFoundation()) return null;
    }
    if (chooses === "profileOrTechnique") {
      const which = techniques.length ? await pick("Signature Technique or Profile",
        [["technique", "A Signature Technique"], ["profile", "A Profile"]]) : "profile";
      if (!which) return null;
      if (which === "technique") {
        answers.technique = await pick("Signature Technique", techniques);
        if (!answers.technique) return null;
      } else if (!await profileAndFoundation()) return null;
    }
    if (chooses === "technique") {
      if (!techniques.length) {
        ui.notifications.warn(`${actor.name} has no Signature Technique for the ${definition.name}.`);
        return null;
      }
      answers.technique = await pick("Signature Technique", techniques);
      if (!answers.technique) return null;
    }
    if (chooses === "skill") {
      answers.skill = await pick("Skill", Object.entries(actor.system?.skillTable ?? DBUCharacterData.SKILLS).map(([key, skill]) =>
        [key, skill.label]));
      if (!answers.skill) return null;
    }
    if (chooses === "ride") {
      answers.ride = await pick("Flyin' or Dodgin'", [["flyin", "Flyin' Buddy"], ["dodgin", "Dodgin' Buddy"]]);
      if (!answers.ride) return null;
    }
    if (line.some(trait => trait.spirit === true)) {
      const spirit = await DBUCharacterSheet.#askCharacter(definition.name, actor,
        { title: "Spirit", confirm: "Choose" });
      if (!spirit) return null;
      answers.spiritUuid = spirit.uuid;
      answers.spiritName = spirit.name;
    }
    return answers;
  }

  /** A Buddy's row. */
  #buddyRow(items, item) {
    const buddy = item.system.buddy ?? {};
    const technique = buddy.technique ? this.actor.items.get(buddy.technique) : null;
    return {
      buddy: true,
      active: Boolean(buddy.active) && !buddy.destroyed,
      destroyed: Boolean(buddy.destroyed),
      locked: Boolean(buddy.locked),
      callBlocked: buddy.active ? "" : callProblem(items, item, buddiesAllowed(this.actor)),
      // Its Activated Buddy Effect - and a Shifting Buddy's form's - once a Combat Round.
      actions: buddyActions(item, getTrait, game.combat?.started ? (game.combat.round ?? 0) : 0)
        .map(action => ({ ...action, used: Boolean(game.combat?.started)
          && (this.actor.system.usedManeuvers ?? []).includes(buddyUseKey(item, action.form)),
          tip: `${action.maneuverType === "instant" ? "An Instant Maneuver" : "A Standard Maneuver"}`
            + `${action.actionCost ? `, ${action.actionCost} Action` : ""}. Once a Combat Round.` })),
      // A Senzu Farmer, while Adventuring.
      grows: (buddyHeader(item, getTrait, "grows") === true) && Boolean(this.actor.system.adventuring)
        && !buddy.destroyed,
      buddyKind: { greater: "Greater", unique: "Unique" }[String(buddyHeader(item, getTrait, "buddyKind") ?? "")] ?? "",
      choiceLabel: buddyChoiceLabel(item, getTrait, { profiles: PROFILES, skills: this.actor.system.skillTable ?? DBUCharacterData.SKILLS,
        techniqueName: technique?.name ?? "" }),
      tip: buddyLine(item, getTrait).map(trait => trait.description ?? "").filter(Boolean).join(" ")
    };
  }

  /**
   * Use a Buddy's Activated Buddy Effect: "An Activated Buddy Effect can only be used once per
   * Combat Round and will possess a Maneuver Type and Action Cost." On the owner's turn in a
   * Combat Encounter, and paid there; out of one, freely.
   */
  static async _onUseBuddy(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (item?.system.itemType !== "buddy") return;
    const actor = this.actor;
    const inCombat = Boolean(game.combat?.started);
    const round = inCombat ? (game.combat.round ?? 0) : 0;
    const form = target.dataset.form === "true";
    const action = buddyActions(item, getTrait, round).find(each => (each.key === target.dataset.key)
      && (each.form === form));
    if (!action) return;
    const useKey = buddyUseKey(item, action.form);
    if (inCombat) {
      if (!isTheirTurn(actor)) {
        ui.notifications.warn(`${actor.name} can only use ${item.name} on their turn.`);
        return;
      }
      if ((actor.system.usedManeuvers ?? []).includes(useKey)) {
        ui.notifications.warn(`${item.name} has been used this Combat Round.`);
        return;
      }
    }
    const baseTier = actor.system.baseTierOfPower ?? 1;
    const escape = Handlebars.escapeExpression;
    const say = text => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="dbu-settled-note">${escape(text)}</div>` });
    // A Standard one's Action, paid on the way in; an Instant's, the Instant rule.
    const pay = async () => {
      if (!inCombat) return true;
      if (action.maneuverType === "instant") {
        const blocked = whyNotAnotherInstant(actor);
        if (blocked) {
          ui.notifications.warn(`${actor.name}: ${blocked}`);
          return false;
        }
        await recordManeuverType(actor, "instant");
        return true;
      }
      if (!await spendActions(actor, action.actionCost)) return false;
      await recordManeuverType(actor, action.maneuverType);
      return true;
    };
    const pickProfile = async () => {
      const chosen = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"], window: { title: `${item.name} - Profile` },
        content: `<select name="pick" class="dbu-gear-pick">${Object.entries(PROFILES).filter(([id]) => profileOpen(actor, id)).map(([id, profile]) =>
          `<option value="${escape(id)}">${escape(profile.label)}</option>`).join("")}</select>`,
        buttons: [{ action: "confirm", label: "Choose", callback: (e, b, dialog) =>
          dialog.element.querySelector('select[name="pick"]')?.value ?? null }, { action: "cancel", label: "Cancel" }],
        rejectClose: false
      });
      return PROFILES[chosen] ? chosen : null;
    };

    let done = false;
    if (action.key === "assault") {
      // Its own Profile, or a Warrior Buddy's Technique; a Shifting Buddy's, chosen now.
      const buddy = item.system.buddy ?? {};
      const profile = action.form ? await pickProfile() : buddy.profile;
      if (action.form && !profile) return;
      done = await useBuddyAttack(actor, item, { profile: profile ?? "", foundation: action.form ? "" : buddy.foundation,
        techniqueId: action.form ? "" : buddy.technique });
    }
    if (action.key === "heal") {
      // "Target yourself or an adjacent Ally. That target regains 2d10(bT) Life Points."
      const who = game.user.targets.first()?.actor ?? actor;
      // "yourself or an adjacent Ally" - by the Allies lists (allies.mjs).
      if ((who.uuid !== actor.uuid) && !areAllies(who, actor)) return ui.notifications.warn(`${who.name} is not your Ally.`);
      if (!await pay()) return;
      const roll = await new Roll(`${2 * baseTier}d10`).evaluate();
      await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${item.name}: ${who.name}` });
      const life = who.system.life;
      const changes = { "system.life.value": Math.min(life.ceiling ?? life.max, life.value + roll.total) };
      if (who.isOwner) await who.update(changes);
      else await requestActorUpdate(who, changes);
      await say(`${who.name} regains ${Math.min(roll.total, (life.ceiling ?? life.max) - life.value)} Life Points.`);
      done = true;
    }
    if (action.key === "ride") {
      // Nimbus: "You can only use the Buddy Effect of this Buddy if you are Pure Good."
      const needs = buddyHeader(item, getTrait, "needsAlignment");
      if ((needs !== undefined) && (Number(actor.system.alignment ?? 0) !== Number(needs))) {
        ui.notifications.warn(`${item.name} only carries the Pure Good.`);
        return;
      }
      const sizes = Object.keys(DBUCharacterData.SIZES);
      if (!rideFits(item, getTrait, actor.system.size?.key, sizes)) {
        ui.notifications.warn(`${actor.name} is too big for ${item.name} to carry.`);
        return;
      }
      if (!await pay()) return;
      const area = String(buddyHeader(item, getTrait, "rideArea") ?? "");
      const movers = area ? Array.from(game.user.targets).map(token => token.actor?.uuid).filter(Boolean) : [];
      await postRide(actor, item, { squares: rideSquares(item, getTrait, baseTier), area, movers });
      done = true;
    }
    if (action.key === "shift") {
      const problem = shiftProblem(actor, item, getTrait, round);
      if (problem) {
        ui.notifications.warn(problem);
        return;
      }
      const into = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"], window: { title: `${item.name} - Shift` }, content: "",
        buttons: [{ action: "weapon", label: "Weapon" }, { action: "ride", label: "Ride Buddy" },
          { action: "assault", label: "Assault Buddy" }, { action: "cancel", label: "Cancel" }],
        rejectClose: false
      });
      if (!["weapon", "ride", "assault"].includes(into)) return;
      if (!await pay()) return;
      await item.update({ "system.buddy.shiftedTo": into, "system.buddy.shiftRound": round });
      if (inCombat) {
        await actor.update({ "system.usedManeuvers": [...(actor.system.usedManeuvers ?? []), `encounter:shift.${item.id}`] });
      }
      if (into === "weapon") {
        // "Create a Weapon with a Craftsmanship Grade equal to 2 + your base Tier of Power that you may
        // immediately equip ... this Weapon's Life Points are equal to your Buddy Attribute multiplied by 5"
        // (the rules as updated, the user's). Grade 5 at most - the highest there is. Built on its sheet,
        // and gone at the end of the Combat Round.
        const data = craftedItemFrom("weapon", actor, getTrait);
        data.name = `${item.name} (Weapon)`;
        data.system.crafted.grade = Math.min(5, Math.max(1, 2 + baseTier));
        data.system.crafted.lifeFixed = 5 * buddyAttribute(baseTier);
        data.system.crafted.fromBuddy = item.id;
        data.system.equipped = !wieldProblem(actor.items.contents, { system: { crafted: {} } }, getTrait,
          actor.system.weaponsWielded);
        const [made] = await actor.createEmbeddedDocuments("Item", [data]);
        made?.sheet?.render(true);
      }
      await say(`${item.name} shifts into ${{ weapon: "a Weapon", ride: "a Ride Buddy", assault: "an Assault Buddy" }[into]} `
        + "until the end of the Combat Round.");
      done = true;
    }
    if (action.key === "zeno") {
      // "Target a Character. Make a Persuasion Skill Check with a DC of Grandmaster."
      const who = game.user.targets.first()?.actor;
      if (!who) {
        ui.notifications.warn("Target a Character first.");
        return;
      }
      if (!await pay()) return;
      await say(`${item.name}: ${actor.name} makes a Persuasion Skill Check against Grandmaster. Success, and `
        + `${who.name} is erased from existence; failure, and ${actor.name} is.`);
      await DBUCharacterSheet._onSkillRoll.call(this, event, { dataset: { skill: "persuasion" } });
      done = true;
    }
    if (done && inCombat) {
      await actor.update({ "system.usedManeuvers": [...(actor.system.usedManeuvers ?? []), useKey] });
    }
  }

  /**
   * A Senzu Farmer: "While Adventuring, this Buddy may spend 1~4 Months growing Senzu Beans. Gain a
   * Small Bag of Senzu Beans, but increase the size of the Senzu Beans bag by 1 for every month
   * spent after the first." The Months are the table's to pass.
   */
  static async _onGrowSenzu(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const bag = getTrait("bag-of-senzu-beans");
    if (!item || !bag || !this.actor.system.adventuring) return;
    const months = Number(await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${item.name} - Months` }, content: "",
      buttons: [1, 2, 3, 4].map(n => ({ action: String(n), label: String(n) }))
        .concat([{ action: "cancel", label: "Cancel" }]),
      rejectClose: false
    }));
    if (!(months >= 1 && months <= 4)) return;
    const data = gearItemFrom(bag, this.actor);
    const size = data.system.sizes[Math.min(data.system.sizes.length - 1, months - 1)];
    if (size) {
      data.system.size = size.label;
      data.system.chargesDice = size.dice;
      const roll = await new Roll(size.dice).evaluate();
      await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), flavor: `${bag.name} (${size.label})` });
      data.system.charges = Math.max(0, roll.total);
    }
    await this.actor.createEmbeddedDocuments("Item", [data]);
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(item.name)} grows a ${Handlebars.escapeExpression(size?.label ?? "")} `
        + `${Handlebars.escapeExpression(bag.name)} over ${months} Month${months === 1 ? "" : "s"}.</p>` });
  }

  /**
   * Call a Buddy, or dismiss the one Active: "You can call a Buddy at the start of your turn as an
   * Instant Maneuver ... An Active Buddy can be dismissed at the start of your turn as an Instant
   * Maneuver." In a Combat Encounter: on their turn - its start is the table's - and as the Instant
   * it is, held to the Instant rules. Out of one, freely: "You do not need to call or dismiss
   * Buddies while Adventuring".
   */
  static async _onCallBuddy(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (item?.system.itemType !== "buddy") return;
    const calling = !item.system.buddy?.active;
    if (calling) {
      const problem = callProblem(this.actor.items.contents, item, buddiesAllowed(this.actor));
      if (problem) {
        ui.notifications.warn(problem);
        return;
      }
    }
    if (game.combat?.started) {
      if (!isTheirTurn(this.actor)) {
        ui.notifications.warn(`${this.actor.name} can only ${calling ? "call" : "dismiss"} a Buddy at the start of their turn.`);
        return;
      }
      const blocked = whyNotAnotherInstant(this.actor);
      if (blocked) {
        ui.notifications.warn(`${this.actor.name}: ${blocked}`);
        return;
      }
      await recordManeuverType(this.actor, "instant");
    }
    await item.update({ "system.buddy.active": calling });
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} ${calling ? "calls" : "dismisses"} `
        + `${Handlebars.escapeExpression(item.name)}.</p>`
    });
  }

  /**
   * Add a Weapon: "1) Choose a Craftsmanship Grade ... 2) Choose a Weapon Type. 3) Choose a
   * Weapon Size. 4) Choose a Weapon Category. 5) Choose Weapon Qualities." It starts at Grade 1,
   * a Standard Physical Bludgeoning Weapon with nothing on it, and all of that is changed on
   * the Item.
   */
  static async _onAddWeapon(event, target) {
    const data = craftedItemFrom("weapon", this.actor, getTrait);
    if (!data) return;
    const [made] = await this.actor.createEmbeddedDocuments("Item", [data]);
    return made?.sheet?.render(true);
  }

  /** What a Remote Control's row says it is connected to - and on whom, for a Collar. */
  static #connectedName(remote, gearItems) {
    const reached = connectedTarget(remote, gearItems, game.actors?.contents);
    if (!reached) return "";
    const on = reached.wearer && reached.item.system.equipped ? ` on ${reached.wearer.name}` : "";
    return `${reached.item.name}${on}`;
  }

  /** A character of the world's, for an Item tied to one - never the one holding it. */
  static async #askCharacter(name, holder,
                             { holderToo = false, title = "Assign", confirm = "Assign" } = {}) {
    const escape = Handlebars.escapeExpression;
    const others = game.actors.filter(actor => (isCharacter(actor))
      && (actor.uuid !== holder.uuid));
    // The one holding it may be the one it is meant for - the Eyeglasses' own wearer.
    const offered = holderToo ? [holder, ...others] : others;
    if (!offered.length) {
      ui.notifications.warn(`There is no other character for the ${name} to be tied to.`);
      return null;
    }
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${name} - ${title}` },
      content: `<select name="assigned" class="dbu-gear-pick">${offered
        .map(actor => `<option value="${escape(actor.uuid)}">${escape(actor.name)}</option>`)
        .join("")}</select>`,
      buttons: [
        {
          action: "confirm",
          label: confirm,
          callback: (event, button, dialog) =>
            dialog.element.querySelector('select[name="assigned"]')?.value ?? null
        },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    const actor = offered.find(entry => entry.uuid === chosen);
    return actor ? { uuid: actor.uuid, name: actor.name } : null;
  }

  /** How many of each kind of portion, up to a total. */
  static async #askPortions(name, portions, most) {
    const escape = Handlebars.escapeExpression;
    const rows = portions.map((portion, index) => `
      <label class="dbu-wager"><span>${escape(portion.label)}</span>
        <input type="number" name="portion-${index}" value="0" min="0" max="${most}"/></label>`)
      .join("");

    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${name} - up to ${most}` },
      content: rows,
      buttons: [
        {
          action: "confirm",
          label: "Confirm",
          callback: (event, button, dialog) => portions.map((portion, index) => Math.max(0,
            Math.floor(Number(dialog.element.querySelector(`input[name="portion-${index}"]`)?.value)) || 0))
        },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!Array.isArray(chosen)) return null;

    // "Up to" the roll: what was asked for past it is taken off the last kinds first.
    let left = most;
    return chosen.map(count => {
      const kept = Math.min(count, left);
      left -= kept;
      return kept;
    });
  }

  /** Which size an Item that comes in several is. */
  static async #askSize(name, sizes) {
    const escape = Handlebars.escapeExpression;
    const rows = sizes.map((size, index) => `
      <label class="dbu-respond-option">
        <input type="radio" name="size" value="${index}" ${index ? "" : "checked"}/>
        <span class="dbu-respond-name">${escape(size.label)}</span>
        <span class="dbu-respond-source">${escape(size.dice)}</span>
      </label>`).join("");

    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${name} - Size` },
      content: rows,
      buttons: [
        {
          action: "confirm",
          label: "Confirm",
          callback: (event, button, dialog) =>
            dialog.element.querySelector('input[name="size"]:checked')?.value ?? null
        },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    return (chosen === null || chosen === undefined) ? null : (sizes[Number(chosen)] ?? null);
  }

  /** Which trigger an Item that goes off is set to. */
  static async #askTrigger(name, triggers) {
    const escape = Handlebars.escapeExpression;
    const rows = triggers.map((trigger, index) => `
      <label class="dbu-respond-option">
        <input type="radio" name="trigger" value="${escape(trigger)}" ${index ? "" : "checked"}/>
        <span class="dbu-respond-name">${escape(GEAR_TRIGGERS[trigger]?.label ?? trigger)}</span>
      </label>`).join("");

    return foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${name} - Trigger` },
      content: rows,
      buttons: [
        {
          action: "confirm",
          label: "Confirm",
          callback: (event, button, dialog) =>
            dialog.element.querySelector('input[name="trigger"]:checked')?.value ?? null
        },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    }).then(chosen => (chosen && triggers.includes(chosen)) ? chosen : null);
  }

  /**
   * Put an Item that goes off out on the Battlefield.
   *
   * "A Bomb can be placed ... by spending 1 Action while adjacent to your chosen position."
   * Where is the table's. A Timed one asks how many Combat Rounds: "When you place this
   * Bomb, you can select any number of Combat Rounds."
   */
  static async _onPlaceGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || item.system.placed) return;

    let rounds = 0;
    if (item.system.trigger === "timed") {
      rounds = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${item.name} - Timed` },
        content: `<label class="dbu-wager"><span>Combat Rounds</span>
          <input type="number" name="rounds" value="1" min="1"/></label>`,
        buttons: [
          {
            action: "confirm",
            label: "Place",
            callback: (event, button, dialog) => Math.max(1, Math.floor(Number(
              dialog.element.querySelector('input[name="rounds"]')?.value)) || 1)
          },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!Number.isFinite(rounds) || rounds < 1) return;
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    await item.update({ "system.placed": true, "system.countdown": rounds });

    const trigger = GEAR_TRIGGERS[item.system.trigger]?.label ?? "";
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} places a `
        + `${Handlebars.escapeExpression(item.name)}${trigger ? ` (${trigger}` : ""}${
          rounds ? `, ${rounds} Combat Round${rounds === 1 ? "" : "s"}` : ""}${trigger ? ")" : ""}.</p>`
    });
  }

  /**
   * Scatter an Item across the ground: its Actions, and a card for whoever moves through it.
   *
   * Where it lands and who the Sphere covers are the table's. The card is what the others
   * press when they move through it.
   */
  static async _onScatterGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system.hazard?.dice) return;

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    const { postGearHazard } = await import("../chat.mjs");
    const card = await postGearHazard(this.actor, item);
    // Consumable: "destroyed once it is used" - the card carries what it needs.
    if (card && isConsumable(item, getTrait)) await item.delete();
    return card;
  }

  /**
   * Put one of the character's Basic Items inside a Capsule.
   *
   * "You can store any Basic Item into a Capsule." One to a Capsule, never a Capsule.
   */
  static async _onStoreGear(event, target) {
    const capsule = this.actor.items.get(target.dataset.itemId);
    if (!capsule?.system.capsule) return;

    const items = this.actor.items.filter(owned => owned.type === "gear");
    if (heldBy(items, capsule) || capsule.getFlag("dbu-ttrpg", "vehicleStored")) return;

    const offered = storable(items, capsule);
    // And a Vehicle of theirs with the Capsule Quality and nobody in it (vehicles.mjs).
    const { capsuleVehicles, storeVehicle } = await import("../vehicles.mjs");
    const vehicles = capsuleVehicles(this.actor);
    if (!offered.length && !vehicles.length) {
      ui.notifications.info(`${this.actor.name} has no Basic Item, nor a Vehicle with the Capsule Quality, to put in it.`);
      return;
    }

    const escape = Handlebars.escapeExpression;
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${capsule.name} - Store` },
      content: `<select name="stored" class="dbu-gear-pick">${offered
        .map(item => `<option value="${escape(item.id)}">${escape(item.name)}</option>`)
        .join("")}${vehicles.map(vehicle => `<option value="vehicle:${escape(vehicle.uuid)}">${escape(vehicle.name)} (Vehicle)</option>`)
        .join("")}</select>`,
      buttons: [
        {
          action: "confirm",
          label: "Store",
          callback: (event, button, dialog) =>
            dialog.element.querySelector('select[name="stored"]')?.value ?? null
        },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });

    const vehicle = vehicles.find(entry => `vehicle:${entry.uuid}` === chosen);
    if (vehicle) return storeVehicle(capsule, vehicle);
    const item = offered.find(entry => entry.id === chosen);
    if (!item) return;
    // "While you are holding a Torch" - put away, it is not held, and goes out.
    if (item.system.lit) await DBUCharacterSheet.#putOut(this.actor, item);
    return item.update({ "system.storedIn": capsule.id });
  }

  /**
   * Throw a Capsule: an Action, and what it held is out.
   *
   * "You can spend 1 Action to throw the Capsule ... it appears instantly in that position."
   * Where, and whether there is room, are the table's. The Capsule stays, empty.
   */
  static async _onThrowGear(event, target) {
    const capsule = this.actor.items.get(target.dataset.itemId);
    if (!capsule?.system.capsule) return;

    const held = heldBy(this.actor.items.filter(owned => owned.type === "gear"), capsule);
    const vehicleIn = capsule.getFlag("dbu-ttrpg", "vehicleStored");
    if (!held && !vehicleIn) return;

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, capsule.system.placeCost ?? 0)) return;
    // A Vehicle: its token beside the thrower (vehicles.mjs).
    if (!held) {
      const said = await (await import("../vehicles.mjs")).throwVehicle(this.actor, capsule);
      return said ? ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: `<p>${Handlebars.escapeExpression(said)}</p>` }) : null;
    }

    await held.update({ "system.storedIn": "" });
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} throws a `
        + `${Handlebars.escapeExpression(capsule.name)}, and `
        + `${Handlebars.escapeExpression(held.name)} appears.</p>`
    });
  }

  /**
   * Throw an Item that Clashes with whoever it catches: its Actions, and a Clash with each.
   *
   * The Flash Bang: "Make a Clash (Impulsive) against all Characters within a Sphere AoE of
   * your targeted Square." Who the Sphere catches is the table's, so it is whoever the player
   * has targeted - one Clash each, since each answers for themselves.
   */
  static async _onClashGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const clash = item?.system.clash;
    if (!clash?.save && !clash?.roll) return;

    // A Strike is made at one character - the Taser's "target a Character"; a Saving Throw
    // Clash at everyone it catches - the Flash Bang's "all Characters".
    const targeted = [...game.user.targets].map(token => token.actor)
      .filter(actor => actor && (actor.uuid !== this.actor.uuid));
    const caught = clash.roll ? targeted.slice(0, 1) : targeted;
    if (!caught.length) {
      ui.notifications.warn(clash.roll
        ? `Target the one the ${item.name} is used on first.`
        : `Target everyone the ${item.name} catches first.`);
      return;
    }

    // "Within your Melee Range", measured the way a Physical Attack's is - and further with
    // the Expert Taser.
    if (clash.reach === "melee") {
      const { whyNotWithinMelee } = await import("../maneuvers.mjs");
      const extra = item.system.upgrade?.chosen ? (item.system.upgrade.reach ?? 0) : 0;
      const tooFar = whyNotWithinMelee(this.actor, caught[0], `The ${item.name}`, extra);
      if (tooFar) {
        ui.notifications.warn(tooFar);
        return;
      }
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    const { postGearClash } = await import("../chat.mjs");
    for (const actor of caught) await postGearClash(this.actor, actor, item);
    // Consumable: "destroyed once it is used" - the cards carry what they need, so it can go now.
    if (isConsumable(item, getTrait)) await item.delete();
  }

  /**
   * Use up an Item that takes Conditions off.
   *
   * The Longevity Supplement: "You can spend 1 Action to consume this item. If you do, stop
   * suffering from the Fatigued or Stress Exhaustion Combat Conditions. You can only use
   * this Basic Item once per Combat Encounter."
   */
  static async _onConsumeGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const removes = item?.system.removes ?? [];
    // Medicine: "regain 2d10(bT) Life Points", with the base Tier of whoever takes it.
    const heal = tierDice(item?.system.heal, this.actor);
    const note = item?.system.consumeNote ?? "";
    const full = Boolean(item?.system.heal?.full);

    const gamble = Boolean(item?.system.gamble?.save);
    if (!removes.length && !heal && !note && !full && !gamble) return;

    if (item.system.oncePerEncounter && usedThisEncounter(this.actor, item)) {
      ui.notifications.warn(`${this.actor.name} has already used a ${item.name} this Combat `
        + "Encounter.");
      return;
    }

    // A Saving Throw first, and what comes of it on the card - the Ultra Divine Water.
    if (gamble) {
      const { spendActions } = await import("../combat.mjs");
      if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;
      const { postGamble } = await import("../chat.mjs");
      await postGamble(this.actor, item);
      const { getTrait } = await import("../effects/traits.mjs");
      if (isConsumable(item, getTrait)) await item.delete();
      return;
    }

    // Not used up for nothing. Something that heals always might.
    const held = removes.filter(key => (Number(this.actor.system.conditions?.[key]) || 0) > 0);
    if (!held.length && !heal && !note) {
      ui.notifications.info(`${this.actor.name} has nothing for the ${item.name} to take off.`);
      return;
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    const { setCondition } = await import("../conditions.mjs");
    for (const key of held) await setCondition(this.actor, key, 0);

    // All of it, to the maximum - the Ensenji's "regain all of your Life and Ki Points".
    if (full) {
      const pools = item.system.heal.ki ? ["life", "ki"] : ["life"];
      await this.actor.update(Object.fromEntries(pools.map(pool =>
        [`system.${pool}.value`, this.actor.system[pool].max])));
    }

    // Regained, and never past the maximum - which is what regaining is everywhere here.
    // Life, and Ki as well where the Item says so: a roll for each, the way Combat Recovery
    // rolls its "Life and Ki Points".
    // Snack Motivated: "Double the amount of Life and Ki Points regained from the Snack Basic Item."
    const snack = item.system.gearId === "snack";
    const doubled = snack && (this.actor.system.effects?.slots?.["snack.double"] === true);
    if (heal) {
      const pools = item.system.heal.ki ? ["life", "ki"] : ["life"];
      const changes = {};
      for (const pool of pools) {
        const roll = await new Roll(heal).evaluate();
        await roll.toMessage({
          speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          flavor: `${item.name} - ${item.system.heal.dice}(${item.system.heal.scale}) `
            + `${pool === "ki" ? "Ki" : "Life"} Points${doubled ? " x2 (Snack Motivated)" : ""}`
        });
        const now = this.actor.system[pool];
        changes[`system.${pool}.value`] = Math.min(now.max, now.value + Math.max(0, roll.total) * (doubled ? 2 : 1));
      }
      await this.actor.update(changes);
    }

    if (item.system.oncePerEncounter) {
      await this.actor.update({
        "system.usedManeuvers": [...(this.actor.system.usedManeuvers ?? []), encounterUseKey(item)]
      });
    }
    // A Snack eaten this Combat Round - Snack Motivated's Power.
    if (snack) await this.actor.setFlag("dbu-ttrpg", "snackRound", `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`);
    // Snack Fiend: "After using the Snack Basic Item, enter the Superior State until the end of your turn." Asked, once an
    // Encounter.
    if (snack && game.combat?.started && (this.actor.system.effects?.slots?.["snackFiend.superior"] === true)
      && (this.actor.getFlag("dbu-ttrpg", "snackFiendUsed") !== game.combat.id)
      && await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: "Snack Fiend" },
        content: "<p>Superior until the end of your turn?</p>", rejectClose: false })) {
      await this.actor.setFlag("dbu-ttrpg", "snackFiendUsed", game.combat.id);
      const { enterState } = await import("../effects/moments-runtime.mjs");
      await enterState(this.actor, "superior", 1, "turn", "Snack Fiend");
    }

    const { getTrait } = await import("../effects/traits.mjs");
    // An Awakening it gives as a Temporary Awakening - the Ensenji's Unlocked Potential (`consumeAwakening: <id> <level>`).
    const [awakening, level] = String(getTrait(item.system.gearId ?? "")?.consumeAwakening ?? "").split(/\s+/);
    if (awakening) await (await import("../transformations.mjs")).gainTemporaryAwakening(this.actor, awakening, Number(level) || 1);
    const names = held.map(key => getTrait(key)?.name ?? key);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} ${
        isConsumable(item, getTrait) ? "consumes" : "uses"} ${Handlebars.escapeExpression(item.name)}${
        names.length
          ? `, and is no longer ${Handlebars.escapeExpression(names.join(" or "))}`
          : ""}${full ? `, regaining all of their ${item.system.heal.ki ? "Life and Ki" : "Life"} Points` : ""}${
          note ? `, and ${Handlebars.escapeExpression(note)}` : ""}.</p>`
    });

    if (isConsumable(item, getTrait)) await item.delete();
  }

  /**
   * Throw an Item to catch someone - the Net.
   *
   * "Spend 2 Actions to target a Character who is not at Long Range. Make a Clash (Energy
   * Strike/Magic Strike vs Dodge)." At the one character targeted; the range is the
   * table's. Anyone may throw it: an Energy or a Magic Strike is always there to roll, and
   * a Score of 3 is asked only of the Attacking Profiles used through the Basic Attack
   * Maneuver or a Signature Technique.
   */
  static async _onSnareGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const snare = item?.system.snare;
    if (!snare?.condition) return;

    const caught = game.user.targets.first()?.actor;
    if (!caught || (caught.uuid === this.actor.uuid)) {
      ui.notifications.warn(`Target the one the ${item.name} is thrown at first.`);
      return;
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    const { postSnare } = await import("../chat.mjs");
    return postSnare(this.actor, caught, item);
  }

  /**
   * Set off what a Remote Control is connected to.
   *
   * "For a Bomb, you can spend 1 Action to trigger that Bomb." A Bomb set to Remote
   * Controlled, placed, and still the character's.
   */
  /** A Fused Character's sheet, opened from a Fusion's tab. */
  static _onOpenFused(event, target) {
    return fromUuidSync(target.dataset.uuid ?? "")?.sheet?.render(true);
  }

  /** A Fusion's Fusion Modifiers chosen again - their Prerequisites shown, never enforced (fusion-make.mjs). */
  static async _onFusionModifiers() {
    if (!this.isEditable) return;
    const { chooseModifiers } = await import("../fusion-make.mjs");
    return chooseModifiers(this.actor);
  }

  /** A Fusion's Fused Technique made - its guided window - or none for 5(bT) more Technique Points (fusion-make.mjs). */
  static async _onFusedTechnique() {
    if (!this.isEditable) return;
    const { askFusedTechnique } = await import("../fusion-make.mjs");
    return askFusedTechnique(this.actor);
  }

  /** Settings' Fuse: this Character and others, by a Fusion Method - a new Fusion, or theirs fused again (fusion-make.mjs). */
  static async _onFuseWith() {
    if (!this.isEditable) return;
    const { fuseFrom } = await import("../fusion-make.mjs");
    return fuseFrom(this.actor);
  }

  /** Fuse, or Fuse again (recalculate): the Fusion made or taken again from its Fused Characters (fusion-make.mjs). */
  static async _onFuseAgain() {
    if (!this.isEditable) return;
    const { fuseOnto } = await import("../fusion-make.mjs");
    return fuseOnto(this.actor);
  }

  /** A Remote Control connected to a Vehicle with Remote Controlled, or back to its Items (vehicles.mjs). */
  static async _onConnectRemoteVehicle(event, target) {
    const remote = this.actor.items.get(target.dataset.itemId);
    if (!remote) return;
    const { remoteVehicles, REMOTE_VEHICLE } = await import("../vehicles.mjs");
    const vehicles = remoteVehicles();
    const { askPlayerChoice } = await import("../chat.mjs");
    const picked = await askPlayerChoice(this.actor, `${remote.name}: connect`, [
      ...vehicles.map(vehicle => ({ value: vehicle.uuid, label: vehicle.name })),
      { value: "none", label: "No Vehicle - its Items" }]);
    if (!picked) return;
    if (picked === "none") return remote.unsetFlag("dbu-ttrpg", REMOTE_VEHICLE);
    return remote.setFlag("dbu-ttrpg", REMOTE_VEHICLE, picked);
  }

  /**
   * Piloting a Vehicle from afar, or no longer (vehicles.mjs): the one connected, or - a Support Buddy, a Controller Weapon at 2
   * Slots - one of theirs with Remote Controlled, asked.
   */
  static async _onRemotePilot(event, target) {
    const device = this.actor.items.get(target.dataset.itemId);
    if (!device) return;
    const V = await import("../vehicles.mjs");
    let said = await V.stopRemotePilot(this.actor);
    if (!said) {
      const mode = V.vehicleRemoteMode(device, remoteKinds(device, getTrait), remotesAll(device, getTrait));
      let vehicle = (mode === "one") ? V.remoteVehicleOf(device) : null;
      if (mode === "any") {
        const offered = V.possessedRemoteVehicles().filter(each => !each.system.crew?.pilot);
        if (!offered.length) return ui.notifications.warn("No Vehicle of yours with Remote Controlled and no Pilot.");
        const { askPlayerChoice } = await import("../chat.mjs");
        const picked = (offered.length === 1) ? offered[0].uuid
          : await askPlayerChoice(this.actor, `${device.name}: Pilot a Vehicle`, offered.map(each => ({ value: each.uuid, label: each.name })));
        vehicle = offered.find(each => each.uuid === picked);
        if (!vehicle) return;
      }
      said = await V.startRemotePilot(this.actor, vehicle, device);
    }
    if (said) ui.notifications.info(said);
  }

  static async _onRemoteGear(event, target) {
    const remote = this.actor.items.get(target.dataset.itemId);
    const gearOwned = this.actor.items.filter(owned => owned.type === "gear");
    let reached = connectedTarget(remote, gearOwned, game.actors?.contents);
    // A Controller Weapon at 2 Slots: "this Remote Control can be used for all Items of that
    // type" - which one, asked.
    if (remotesAll(remote, getTrait)) {
      const ready = connectable(gearOwned, remote, getTrait).filter(each => canTrigger(each));
      let picked = ready[0];
      if (ready.length > 1) {
        const chosen = await foundry.applications.api.DialogV2.wait({
          classes: ["dbu-dialog"], window: { title: `${remote.name} - Trigger` }, content: "",
          buttons: [...ready.map(each => ({ action: each.id, label: each.name })),
            { action: "cancel", label: "Cancel" }],
          rejectClose: false
        });
        picked = ready.find(each => each.id === chosen);
      }
      reached = picked ? { item: picked, wearer: null } : null;
    }
    if (!canTrigger(reached?.item)) return;

    // "For a Collar Accessory, you can spend 1 Action to trigger the effects of that
    // Accessory" - on whoever is wearing it.
    if (reached.item.system.shock?.part) {
      const { spendActions } = await import("../combat.mjs");
      if (!await spendActions(this.actor, remoteCost(remote))) return;
      const { shockCollar } = await import("../chat.mjs");
      return shockCollar(this.actor, reached.item, reached.wearer ?? this.actor);
    }
    const bomb = reached.item;

    // Asked before the Action is spent: the blast needs someone targeted.
    if (!game.user.targets.first()?.actor) {
      ui.notifications.warn(`Target the first one the ${bomb.name} catches. The rest are added `
        + "from the card.");
      return;
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, remoteCost(remote))) return;

    const { detonateGear } = await import("../chat.mjs");
    return detonateGear(this.actor, bomb);
  }

  /**
   * A full restore, eaten or fed - a Senzu Bean.
   *
   * "You can spend 1 Action to consume a Senzu Bean or feed it to an adjacent, Defeated
   * Character." Fed, it is the one targeted, who has to be Defeated and beside you - measured
   * on the map, and not enforced where nothing can be measured.
   */
  static async _onRestoreGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system.restore?.full || !((item.system.charges ?? 0) > 0)) return;

    let who = this.actor;
    if (target.dataset.feed) {
      who = game.user.targets.first()?.actor;
      if (!who || (who.uuid === this.actor.uuid)) {
        ui.notifications.warn(`Target the Defeated character to feed first.`);
        return;
      }
      if (!who.system.defeated) {
        ui.notifications.warn(`${who.name} is not Defeated.`);
        return;
      }
      const { squaresBetween } = await import("../maneuvers.mjs");
      const apart = squaresBetween(this.actor.getActiveTokens?.(false, true)?.[0],
        who.getActiveTokens?.(false, true)?.[0]);
      if ((apart !== null) && (apart > 0)) {
        ui.notifications.warn(`${who.name} is not beside ${this.actor.name}.`);
        return;
      }
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    await item.update({ "system.charges": Math.max(0, (item.system.charges ?? 0) - 1) });
    const { restoreFully } = await import("../chat.mjs");
    return restoreFully(this.actor, who, item);
  }

  /**
   * Summon with a gathered set - the Dragon Balls.
   *
   * "Once you gather all of them, you may spend all the Actions in your turn (minimum 3) to
   * summon an Eternal Dragon in a Combat Encounter." In one, every Action left, three at
   * least; outside one there are no Actions to count. What the Eternal Dragon does is the
   * ARC's.
   */
  static async _onSummonGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const gear = this.actor.items.filter(owned => owned.type === "gear");
    if (!item || !setGathered(gear, item)) return;

    if (game.combat?.started) {
      const { actionsLeft, spendActions } = await import("../combat.mjs");
      const left = actionsLeft(this.actor);
      const least = item.system.set.actionsMin ?? 0;
      if (left < least) {
        ui.notifications.warn(`${this.actor.name} needs ${least} Actions left to summon, and `
          + `has ${left}.`);
        return;
      }
      if (!await spendActions(this.actor, left)) return;
    }

    const base = getTrait(item.system.gearId)?.name ?? "Dragon Ball";
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} gathers all `
        + `${item.system.set.size} ${Handlebars.escapeExpression(base)}s and summons the `
        + "Eternal Dragon!</p>"
    });
  }

  /**
   * Eat one portion of an Item with several kinds - a Medibug.
   *
   * "You can spend 1 Action to consume a Medibug and apply the benefits listed."
   */
  static async _onEatPortion(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const portions = item?.system.portions ?? [];
    const index = portions.findIndex(portion => portion.key === target.dataset.portion);
    const portion = portions[index];
    if (!portion || !(portion.count > 0)) return;

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    const { update, removes, gains } = portionEffects(portion, this.actor.system);
    if (Object.keys(update).length) await this.actor.update(update);
    const { setCondition } = await import("../conditions.mjs");
    for (const key of removes) await setCondition(this.actor, key, 0);
    if (gains) {
      const { gainCondition } = await import("../effects/moments-runtime.mjs");
      await gainCondition(this.actor, gains, 1);
    }

    const left = portions.map((entry, i) => (i === index) ? { ...entry, count: entry.count - 1 } : entry);
    // Consumable: "destroyed once it is used" - the Item goes with its last one.
    const { isConsumable } = await import("../gear.mjs");
    const gone = isConsumable(item, getTrait) && left.every(entry => !(entry.count > 0));
    if (gone) await item.delete();
    else await item.update({ "system.portions": left });
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} eats a `
        + `${Handlebars.escapeExpression(portion.label)}${gone ? ", the last of them" : ""}.</p>`
    });
  }

  /**
   * Go to the Character an Item is tied to, or bring them - the Teleport Remote.
   *
   * "By spending 1 Action, you may either move to a Square of your choice adjacent to that
   * Character, or move that Character to a Square of your choice adjacent to you." Which,
   * asked; the move itself is the player's, since this system moves nobody.
   */
  static async _onTeleportGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const bound = item?.system.assigned;
    if (!item?.system.teleports || !bound?.uuid) return;

    const name = fromUuidSync(bound.uuid)?.name ?? bound.name;
    const way = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: item.name },
      content: "",
      buttons: [
        { action: "to", label: `To ${name}` },
        { action: "bring", label: `Bring ${name}` },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if ((way !== "to") && (way !== "bring")) return;

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    const escape = Handlebars.escapeExpression;
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${(way === "to")
        ? `${escape(this.actor.name)} teleports beside ${escape(name)}`
        : `${escape(this.actor.name)} brings ${escape(name)} to their side`} with the `
        + `${escape(item.name)}.</p>`
    });
  }

  /**
   * Put an Accessory on, or take it off.
   *
   * "You can only equip up to 2 Accessories at once. You can spend 1 Action to equip or
   * remove an Accessory. You cannot wear two of the same Accessory." Refused before the
   * Action is spent.
   */
  /** An Integrated Item made Active or Inactive - the No Effort Maneuver, in a Combat Encounter (integrated.mjs). */
  static async _onRenewMajinDama() {
    const { renewMajinDama } = await import("../majin-dama.mjs");
    return renewMajinDama(this.actor);
  }

  static async _onSwitchIntegrated(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    const { switchIntegrated } = await import("../integrated.mjs");
    const said = await switchIntegrated(this.actor, item);
    if (said && game.combat?.started) {
      await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: `<p>${Handlebars.escapeExpression(`${this.actor.name}: ${said} - No Effort Maneuver.`)}</p>` });
    }
  }

  static async _onEquipGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!isAccessory(item)) return;
    const wearing = Boolean(item.system.equipped);
    // "While wearing this Accessory, you cannot remove this Accessory." Only its Key does.
    if (lockedOn(item)) {
      ui.notifications.warn(`${this.actor.name} cannot take the ${item.name} off. Its Key can.`);
      return;
    }
    if (!wearing) {
      const problem = equipProblem(this.actor.items.contents, item);
      if (problem) {
        ui.notifications.warn(problem);
        return;
      }
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, EQUIP_COST)) return;
    // Taken off, whatever Size it had them at goes with it - put back on, it starts where
    // they were built, and shrinking again is its own Action.
    return item.update({ "system.equipped": !wearing,
      ...(wearing && item.system.shrink?.now ? { "system.shrink.now": "" } : {}) });
  }

  /** A piece of Apparel's row: the Layer it is on, or the ones it could go on. */
  #layerRow(items, item) {
    const layer = item.system.equipped ? (item.system.layer ?? "") : "";
    const inCombat = Boolean(game.combat?.started);
    return {
      apparel: true,
      layer,
      layerLabel: APPAREL_LAYERS[layer]?.label ?? "",
      // Worn under an empty Top Layer and highest of what is worn: it acts as the Top, and its
      // Category is the one that applies.
      actsAsTop: Boolean(layer) && (layer !== "top") && (topLayerPiece(items) === item),
      // Worn with no Layer said - worn before there were Layers: taken off all the same.
      worn: Boolean(item.system.equipped),
      // Each Layer it could go on, closed with the reason where it cannot - taken, the wrong
      // Size, Armor's, or the Top alone in a Combat Encounter - and what it costs there.
      layers: Object.entries(APPAREL_LAYERS).map(([key, { label }]) => {
        const { problem } = equipPlan(items, item, key,
          { inCombat, wearer: this.actor, getTrait });
        return { key, label, blocked: problem,
          cost: inCombat ? `${APPAREL_EQUIP_COST} Actions` : "" };
      }),
      // What is left of its Break Value, and whether it is broken or gone.
      ...DBUCharacterSheet.#breakRow(item, inCombat),
      // Taking it off: 1 Action, and 1 for each Layer worn above it.
      offCost: (inCombat && item.system.equipped)
        ? `${unequipCost(items, item)} Action${unequipCost(items, item) === 1 ? "" : "s"}` : ""
    };
  }

  /**
   * Whether the Throw Maneuver, spent, still has a Multi-Storage Weapon's Throws left: three a
   * Combat Round in all.
   */
  #copiesToThrow(maneuver) {
    if (!maneuver.throws || !throwsCopies(this.actor.items.contents, getTrait)) return false;
    const thrown = (this.actor.system.usedManeuvers ?? []).filter(entry =>
      (entry === maneuver.id) || (entry === `round:${maneuver.id}`)).length;
    return thrown < MULTI_STORAGE_THROWS;
  }

  /**
   * A Weapon's row: wielded or not, what is left of its Life Points, and - lowered, out of a
   * Combat Encounter - a way to repair it.
   */
  #weaponRow(items, item) {
    const inCombat = Boolean(game.combat?.started);
    const reading = craftedReading(item.system.crafted, { getTrait, difficulties: {},
      data: this.actor.system, baseTier: this.actor.system.baseTierOfPower ?? 1 });
    const lost = Number(item.system.crafted?.lifeLost) || 0;
    const wielded = Boolean(item.system.equipped) && !item.system.crafted?.destroyed;
    const problem = wielded ? "" : wieldProblem(items, item, getTrait, this.actor.system.weaponsWielded);
    const now = activeForm(item.system.crafted);
    return {
      weapon: true,
      wielded,
      // In a Sheath/Holster, which.
      sheathedName: items.find(other => other.id === item.system.crafted?.sheathedIn)?.name ?? "",
      // Shishkebab: "While this Weapon is equipped, you may spend 1 Action to gain a Snack".
      snacks: wielded ? snacksLeft(this.actor, item, getTrait) : 0,
      // Flexible: the Categories it may be for this turn; Variable: the Sizes it may be wielded at.
      flexes: flexibleCategories(item, getTrait).filter(id => id !== now.category)
        .map(id => ({ value: id, label: getTrait(id)?.name ?? id })),
      flexedTo: item.system.crafted?.activeCategory ? (getTrait(now.category)?.name ?? now.category) : "",
      resizes: variableSizes(item, getTrait).filter(key => key !== now.size)
        .map(key => ({ value: key, label: WEAPON_SIZES[key]?.label ?? key })),
      wieldBlocked: problem,
      wieldCost: inCombat ? "No Effort Maneuver" : "",
      breakLabel: item.system.crafted?.destroyed ? "Broken"
        : lost ? `Life Points ${reading?.lifeLeft}/${reading?.lifeMax}` : "",
      repairable: (Boolean(lost) || Boolean(item.system.crafted?.destroyed)) && !inCombat
    };
  }

  /**
   * A Controller Weapon attuned to one Item: "Select what this Remote Control is attuned to upon
   * applying the Weapon Quality" - one of the character's own it can reach.
   */
  static async _onAttuneGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    const offered = connectable(this.actor.items.filter(owned => owned.type === "gear"), item, getTrait);
    if (!offered.length) {
      ui.notifications.warn(`${this.actor.name} has nothing for ${item.name} to be attuned to.`);
      return;
    }
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${item.name} - Attune` }, content: "",
      buttons: [...offered.map(each => ({ action: each.id, label: each.name })),
        { action: "cancel", label: "Cancel" }],
      rejectClose: false
    });
    const to = offered.find(each => each.id === chosen);
    if (!to) return;
    return item.update({ "system.connectedTo": to.id, "system.connectedPair": to.system.pairId ?? "" });
  }

  /**
   * A Poison Vial: "You may spend 1 Action and 1 Poison Drop to Poison a Weapon" - one of the
   * character's, until the Combat Encounter ends.
   */
  /**
   * Spend a charge for an effect the card says: the Sake Bottle's "You can spend 1 Action and 1
   * Alcohol from the Sake Bottle to enter the Drunk Special State until the start of your next turn."
   */
  static async _onChargeGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system.chargeUseNote || !((item.system.charges ?? 0) > 0)) return;
    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;
    const left = Math.max(0, (item.system.charges ?? 0) - 1);
    await item.update({ "system.charges": left });
    // The Sake Bottle's Drink: Drunk entered - its first level, or a level higher in it already - till the start of the next turn.
    if (item.system.gearId === "sake-bottle") {
      await (await import("../effects/moments-runtime.mjs")).enterState(this.actor, "drunk", 1, "start-of-next-turn", item.name, { fromGear: "sake-bottle" });
    }
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(`${this.actor.name} uses 1 ${item.system.chargesLabel || "charge"} from `
        + `${item.name} (${left} left), and ${item.system.chargeUseNote}.`)}</p>`
    });
  }

  /** The Crystal Ball: a Use Magic Check (Expert), and Second Sight through it once passed. */
  static async _onCrystalBall(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    const { postCrystalBall } = await import("../chat.mjs");
    return postCrystalBall(this.actor, item);
  }

  static async _onPoisonGear(event, target) {
    const vial = this.actor.items.get(target.dataset.itemId);
    if (!((vial?.system.charges ?? 0) > 0)) return;
    const weapons = this.actor.items.filter(item => item.system?.crafted?.kind === "weapon"
      && !item.system.crafted.poisoned);
    if (!weapons.length) {
      ui.notifications.warn(`${this.actor.name} has no Weapon to Poison.`);
      return;
    }
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${vial.name} - Poison` }, content: "",
      buttons: [...weapons.map(item => ({ action: item.id, label: item.name })), { action: "cancel", label: "Cancel" }],
      rejectClose: false
    });
    const weapon = weapons.find(item => item.id === chosen);
    if (!weapon) return;
    if (!await spendActions(this.actor, 1)) return;
    await vial.update({ "system.charges": vial.system.charges - 1 });
    await weapon.update({ "system.crafted.poisoned": true });
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} Poisons `
        + `${Handlebars.escapeExpression(weapon.name)} until the Combat Encounter ends.</p>`
    });
  }

  /**
   * Shishkebab: "While this Weapon is equipped, you may spend 1 Action to gain a Snack Basic Item.
   * You can use this effect a number of times per Combat Encounter equal to the number of Quality
   * Slots this Weapon Quality is occupying." Its Prerequisite - made through a Gear Kit or
   * Crafting - is the table's.
   */
  static async _onSnackGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system.equipped || (snacksLeft(this.actor, item, getTrait) <= 0)) return;
    const snack = getTrait("snack");
    if (!snack) return;
    if (!await spendActions(this.actor, 1)) return;
    if (game.combat?.started) {
      await this.actor.update({ "system.usedManeuvers": [...(this.actor.system.usedManeuvers ?? []),
        snackKey(item)] });
    }
    await this.actor.createEmbeddedDocuments("Item", [gearItemFrom(snack, this.actor)]);
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} takes a Snack off `
        + `${Handlebars.escapeExpression(item.name)}.</p>`
    });
  }

  /**
   * Flexible: "At the start of your turn, you may change this Weapon's Weapon Category to any
   * other Weapon Category selected from this Weapon Quality until the end of your turn." On their
   * turn, in a Combat Encounter - the start of it is the table's to hold them to - and back to its
   * own when the turn ends. Out of one, whenever.
   */
  static async _onFlexGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const to = target.dataset.value ?? "";
    if (!item || !flexibleCategories(item, getTrait).includes(to)) return;
    if (game.combat?.started) {
      if (!isTheirTurn(this.actor)) {
        ui.notifications.warn(`${this.actor.name} can only change it at the start of their turn.`);
        return;
      }
    }
    return item.update({ "system.crafted.activeCategory": (to === item.system.crafted.category) ? "" : to });
  }

  /**
   * Variable: "During your turn, you can use the No Effort Maneuver to change this Weapon's Weapon
   * Size to another Weapon Size selected upon gaining this Quality or back to its original." It
   * stays at it until changed again. Out of a Combat Encounter, for nothing.
   */
  static async _onResizeGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const to = target.dataset.value ?? "";
    if (!item || !variableSizes(item, getTrait).includes(to)) return;
    if (game.combat?.started) {
      const noEffort = getManeuver("no-effort");
      if (!noEffort) return;
      if (!isTheirTurn(this.actor)) {
        ui.notifications.warn(`${this.actor.name} can only change it during their turn.`);
        return;
      }
      if (maneuverUsesLeft(this.actor, noEffort) <= 0) {
        ui.notifications.warn(`${this.actor.name} has used the ${noEffort.name} Maneuver this Round.`);
        return;
      }
      await recordManeuverUse(this.actor, noEffort);
    }
    return item.update({ "system.crafted.activeSize": (to === item.system.crafted.weaponSize) ? "" : to });
  }

  /**
   * Draw a Weapon, or put it away: "Un/Sheathing a Weapon. Put away or draw a weapon." Through
   * the No Effort Maneuver in a Combat Encounter - on their turn, once a Round - and for nothing
   * out of one. At most two in hand: "You can only wield two Weapons at any one time."
   */
  static async _onWieldGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (item?.system.crafted?.kind !== "weapon") return;
    const drawing = !item.system.equipped;
    // The card that says so - Iaijutsu Specialist (3)'s Basic Attack is offered on it.
    let drawnCard = null;
    if (drawing) {
      const problem = wieldProblem(this.actor.items.contents, item, getTrait, this.actor.system.weaponsWielded);
      if (problem) {
        ui.notifications.warn(problem);
        return;
      }
    }
    if (game.combat?.started) {
      const noEffort = getManeuver("no-effort");
      if (!noEffort) return;
      if (!isTheirTurn(this.actor)) {
        ui.notifications.warn(`${this.actor.name} can only draw or put away a Weapon during their turn.`);
        return;
      }
      if (maneuverUsesLeft(this.actor, noEffort) <= 0) {
        ui.notifications.warn(`${this.actor.name} has used the ${noEffort.name} Maneuver this Round.`);
        return;
      }
      await recordManeuverUse(this.actor, noEffort);
      drawnCard = await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: `<p>${Handlebars.escapeExpression(this.actor.name)} `
          + `${drawing ? "draws" : "puts away"} ${Handlebars.escapeExpression(item.name)}: `
          + `${Handlebars.escapeExpression(noEffort.name)} Maneuver.</p>`
      });
    }
    // Put away: "When you sheathe a Weapon, you may store it within this Accessory" - a
    // Sheath/Holster worn with nothing in it, if they like.
    let sheath = null;
    if (!drawing) {
      const empty = emptySheath(this.actor.items.contents);
      if (empty && await foundry.applications.api.DialogV2.confirm({
        window: { title: item.name }, rejectClose: false,
        content: `<p>Put it in ${Handlebars.escapeExpression(empty.name)}?</p>` })) sheath = empty;
    }
    const { item: changes, firstKey } = drawChanges(this.actor, item, drawing,
      { getTrait, sheath, round: game.combat?.started ? (game.combat.round ?? 0) : 0 });
    if (firstKey) {
      await this.actor.update({ "system.usedManeuvers": [...(this.actor.system.usedManeuvers ?? []), firstKey] });
    }
    await item.update(changes);
    // Iaijutsu Specialist (3): a Standard Weapon drawn, the only one in hand - in a Combat Encounter.
    if (drawing && game.combat?.started) await (await import("../chat.mjs")).iaijutsuDraw(this.actor, item, drawnCard);
    // Variety Specialist (3): a Weapon equipped - in a Combat Encounter.
    if (drawing && game.combat?.started) await (await import("../chat.mjs")).varietyEquip(this.actor, item, drawnCard);
  }

  /**
   * Put a piece of Apparel on a Layer, or take it off the one it is on. One piece to a
   * Layer: a Layer another piece is on is closed until that one comes off.
   */
  static async _onLayerGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system.crafted?.kind) return;
    const items = this.actor.items.contents;
    const inCombat = Boolean(game.combat?.started);
    const { spendActions } = await import("../combat.mjs");

    // Off: 1 Action and 1 for each Layer above it, in a Combat Encounter - or, for a piece
    // that may be Doffed through it, the No-Effort Maneuver instead.
    if (item.system.equipped) {
      if (inCombat) {
        const paid = await DBUCharacterSheet.#payToDoff(this.actor, item, unequipCost(items, item));
        if (!paid) return;
      }
      await item.update({ "system.equipped": false, "system.layer": "" });
      // "When you remove a piece of Apparel, you may gain a Doff Bonus."
      const said = await grantDoffBonus(this.actor, item, getTrait);
      if (said) {
        await ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: `<p>${Handlebars.escapeExpression(this.actor.name)} takes off `
            + `${Handlebars.escapeExpression(item.name)}. ${Handlebars.escapeExpression(said)}</p>`
        });
      }
      return;
    }

    // On: where it goes, and every piece it moves down, or why it cannot.
    const layer = target.dataset.layer ?? "";
    const { moves, problem } = equipPlan(items, item, layer,
      { inCombat, wearer: this.actor, getTrait });
    if (problem) {
      ui.notifications.warn(problem);
      return;
    }
    if (inCombat && !await spendActions(this.actor, APPAREL_EQUIP_COST)) return;
    return this.actor.updateEmbeddedDocuments("Item", moves.map(({ id, layer: to }) =>
      ({ _id: id, "system.equipped": true, "system.layer": to })));
  }

  /**
   * Pay for taking a piece off in a Combat Encounter: its Actions, or - Loose's "You can Doff
   * this piece of Apparel through the No-Effort Maneuver" - a use of that, on their turn, while
   * they have one left this Round. Which, where both are open, is asked.
   */
  static async #payToDoff(actor, item, actions) {
    const { spendActions, isTheirTurn } = await import("../combat.mjs");
    const loose = pieceSlots(item.system.crafted, { getTrait })["piece.doffsWithNoEffort"] === true;
    const noEffort = getManeuver("no-effort");
    const offered = loose && noEffort && isTheirTurn(actor)
      && (maneuverUsesLeft(actor, noEffort) > 0);
    let how = "actions";
    if (offered) {
      how = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `Take off ${item.name}` },
        content: "",
        buttons: [
          { action: "actions", label: `${actions} Action${actions === 1 ? "" : "s"}` },
          { action: "no-effort", label: noEffort.name },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
    }
    if (how === "no-effort") {
      await recordManeuverUse(actor, noEffort);
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<p>${Handlebars.escapeExpression(actor.name)} slips out of `
          + `${Handlebars.escapeExpression(item.name)} with a ${Handlebars.escapeExpression(noEffort.name)}.</p>`
      });
      return true;
    }
    if (how !== "actions") return false;
    return spendActions(actor, actions);
  }

  /**
   * Put a locking Item on somebody - the Ki-Sealing Handcuff.
   *
   * "You may spend 3 Actions to place this Accessory on a Defeated Opponent or a Character
   * with the Oblivious Combat Condition ... In the case of the latter, you must make a
   * Skill Check (Stealth/Thievery vs Perception)." Defeated is read off them; Oblivious is
   * no Condition here yet, so it is the player's word, and choosing the Skill says it.
   */
  static async _onLockGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const lock = item?.system.lock;
    if (!lock?.locks || item.system.equipped) return;

    const onto = game.user.targets.first()?.actor;
    if (!onto || (onto.uuid === this.actor.uuid)) {
      ui.notifications.warn(`Target the one to put the ${item.name} on first.`);
      return;
    }

    // Not Defeated: Oblivious, and a Clash - with which Skill, asked before any Action goes.
    let skill = "";
    if (!onto.system.defeated) {
      const skills = this.actor.system.skills ?? {};
      skill = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${item.name} - ${onto.name}` },
        content: `<p>${Handlebars.escapeExpression(onto.name)} is not Defeated. Oblivious?</p>`,
        buttons: [
          ...lock.skills.map(key => ({ action: key, label: skills[key]?.label ?? key })),
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!lock.skills.includes(skill)) return;
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, lock.cost)) return;

    const { lockOn, postSkillClash } = await import("../chat.mjs");
    if (!skill) return lockOn(this.actor, item, onto);
    return postSkillClash(this.actor, onto,
      { name: item.name, clash: { skill, defenderSkills: [lock.against] } },
      { handcuff: { applied: false, itemId: item.id } });
  }

  /**
   * Shrink, or come back - the Micro Band.
   *
   * "At the cost of 1 Action, you may reduce your Size Category to the Tiny or Nano Size
   * Category. You can spend 1 Action to return to your base Size Category." Which of the
   * two, asked where both are smaller than they were built as.
   */
  static async _onShrinkGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const shrink = item?.system.shrink;
    if (!shrink?.to?.length || !item.system.equipped) return;

    const { spendActions } = await import("../combat.mjs");
    if (shrink.now) {
      if (!await spendActions(this.actor, shrink.cost)) return;
      return item.update({ "system.shrink.now": "" });
    }

    const built = this.actor.system.size?.chosen ?? this.actor.system.size?.key;
    const offered = shrinkChoices(item, built, Object.keys(DBUCharacterData.SIZES));
    if (!offered.length) {
      ui.notifications.warn(`${this.actor.name} is no bigger than the ${item.name} can make them.`);
      return;
    }
    const to = (offered.length === 1) ? offered[0]
      : await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: item.name },
        content: "",
        buttons: [
          ...offered.map(key => ({ action: key, label: DBUCharacterData.SIZES[key].label })),
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
    if (!offered.includes(to)) return;

    if (!await spendActions(this.actor, shrink.cost)) return;
    return item.update({ "system.shrink.now": to });
  }

  /**
   * Unlock what a Key opens: "If you possess the correct Key, you may remove this Accessory
   * by spending 1 Action." Off whoever is targeted, or off themselves when nobody is.
   */
  static async _onUnlockGear(event, target) {
    const key = this.actor.items.get(target.dataset.itemId);
    if (!key?.system.keyFor) return;

    const wearer = game.user.targets.first()?.actor ?? this.actor;
    const item = lockedBy(Array.from(wearer.items ?? []), key);
    if (!item) {
      ui.notifications.warn(`${wearer.name} is not wearing what this Key opens. Target the one `
        + "who is first.");
      return;
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.lock.unlockCost ?? 0)) return;

    const { unlockFrom } = await import("../chat.mjs");
    return unlockFrom(this.actor, wearer, item);
  }

  /** End a mark that has no clock of its own - Beautified, "for an hour". */
  static async _onEndMark(event, target) {
    const key = target.dataset.mark;
    if (getTrait(key)?.endedByHand !== true) return;
    const { setCondition } = await import("../conditions.mjs");
    return setCondition(this.actor, key, 0);
  }

  /**
   * Draw the Ki an Item stores back out - the Energy-Suction Device.
   *
   * "You can spend 1 Action to regain any number of Ki Points that are stored in the
   * Energy-Suction Device." Regained up to the character's maximum; what does not fit stays.
   */
  static async _onDrawGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const stored = Number(item?.system.charges) || 0;
    if (!item?.system.storesDrain || !stored) return;

    const ki = this.actor.system.ki;
    const room = Math.max(0, ki.max - ki.value);
    const most = Math.min(stored, room);
    if (!most) {
      ui.notifications.info(`${this.actor.name} has no room for more Ki.`);
      return;
    }

    const amount = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${item.name} - Draw` },
      content: `<label class="dbu-wager"><span>Ki Points</span>
        <input type="number" name="amount" value="${most}" min="1" max="${most}"/></label>`,
      buttons: [
        {
          action: "confirm",
          label: "Draw",
          callback: (event, button, dialog) => Math.min(most, Math.max(1, Math.floor(Number(
            dialog.element.querySelector('input[name="amount"]')?.value)) || most))
        },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!Number.isFinite(amount) || (amount < 1)) return;

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    await this.actor.update({ "system.ki.value": ki.value + amount });
    await item.update({ "system.charges": stored - amount });
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${Handlebars.escapeExpression(this.actor.name)} draws ${amount} Ki from the `
        + `${Handlebars.escapeExpression(item.name)}.</p>`
    });
  }

  /**
   * Light a Light Source, or put it out - the Torch.
   *
   * "You can spend 1 Action to turn on a Torch. While you are holding a Torch, you are a
   * Light Source." Lighting it costs the Action and gives its holder the mark its file names;
   * putting it out is free, the entry pricing only the lighting.
   */
  static async _onLightGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system.lightMark) return;
    if (item.system.lit) return DBUCharacterSheet.#putOut(this.actor, item);

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    const { gainCondition } = await import("../effects/moments-runtime.mjs");
    if (await gainCondition(this.actor, item.system.lightMark, 1) === false) return;
    return item.update({ "system.lit": true });
  }

  /** Put a lit Light Source out: its mark off its holder, a stack, and the Item unlit. */
  static async #putOut(actor, item) {
    const { setCondition } = await import("../conditions.mjs");
    const held = Number(actor.system.conditions?.[item.system.lightMark]) || 0;
    if (held > 0) await setCondition(actor, item.system.lightMark, held - 1);
    return item.update({ "system.lit": false });
  }

  /**
   * Throw an Item that bursts over an area - the Smoke Bomb.
   *
   * "You may spend 1 Action to throw the Smoke Bomb ... In this AoE, all Squares gain the
   * Obscured Environmental Quality until the end of your next turn." Everyone targeted is in
   * the area - the thrower too, if they targeted themselves; a Square with nobody in it has
   * nothing here to carry it.
   */
  static async _onBurstGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system.areaMark?.condition) return;

    const { burstGear, gearBurst, pickBurst } = await import("../chat.mjs");
    // Its Square picked on the map first, where there is one: let go, nothing is spent.
    const square = gearBurst(this.actor, item) ? await pickBurst(this.actor, item) : null;
    if (gearBurst(this.actor, item) && !square) return;

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    const caught = [...game.user.targets].map(token => token.actor).filter(Boolean);
    const done = await burstGear(this.actor, item, caught, square);
    // Consumable: "destroyed once it is used" - gone once thrown.
    if (isConsumable(item, getTrait)) await item.delete();
    return done;
  }

  /**
   * Scan someone - the Scout Scope.
   *
   * "You can spend 3 Actions to attempt to scan the strength of another Character." The one
   * targeted, never the scanner; the card is where the other side answers.
   */
  static async _onScanGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item?.system.scan?.skill) return;

    // "During a Combat Encounter, you can spend 1 Action to attempt to scan."
    if (item.system.scan.combatOnly && !game.combat?.started) {
      ui.notifications.warn(`The ${item.name} scans during a Combat Encounter.`);
      return;
    }

    const scanned = game.user.targets.first()?.actor;
    if (!scanned || (scanned.uuid === this.actor.uuid)) {
      ui.notifications.warn(`Target the one the ${item.name} is aimed at first.`);
      return;
    }

    const { spendActions } = await import("../combat.mjs");
    if (!await spendActions(this.actor, item.system.placeCost ?? 0)) return;

    const { postScan } = await import("../chat.mjs");
    return postScan(this.actor, scanned, item);
  }

  /** Set off an Item that is out on the Battlefield. */
  static async _onDetonateGear(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    const { detonateGear } = await import("../chat.mjs");
    return detonateGear(this.actor, item);
  }

  /**
   * Arm or disarm a triggered talent effect for the next Combat Roll.
   *
   * Armed ahead of the roll rather than offered during it: the client that resolves an
   * exchange is often not the one that owns the character rolling, so there is no
   * moment mid-roll at which the owner could be asked.
   */
  /**
   * A Racial Trait's Triggered effect set to Automatic, or back to Triggered (the user's): Automatic, it answers its moment
   * each time by itself; Triggered, it is offered where its moment is - the Round's card, a window.
   */
  static async _onAutomateTrigger(event, target) {
    if (!this.isEditable) return;
    // Every block of the one effect the button stands for, set together.
    const ids = String(target.dataset.effectId ?? "").split(",").filter(Boolean);
    // Automatic now - as set, or by a State's default - goes back to Triggered, remembered as set back; otherwise Automatic.
    const all = ids.every(id => automaticIds(this.actor).has(id));
    const held = new Set(this.actor.getFlag("dbu-ttrpg", "automatic") ?? []);
    const back = new Set(this.actor.getFlag("dbu-ttrpg", "triggered") ?? []);
    for (const id of ids) {
      if (all) {
        held.delete(id);
        back.add(id);
      } else {
        held.add(id);
        back.delete(id);
      }
    }
    return this.actor.update({ "flags.dbu-ttrpg.automatic": [...held], "flags.dbu-ttrpg.triggered": [...back] });
  }

  static async _onArmTalent(event, target) {
    // The id names one effect of one Talent, so two triggered effects on the same
    // Talent are armed independently.
    const id = target.dataset.effectId ?? target.dataset.itemId;
    const armed = this.actor.system.armedTalents;
    return this.actor.update({
      "system.armedTalents": armed.includes(id) ? armed.filter(other => other !== id) : [...armed, id]
    });
  }

  /**
   * Open or close what a Maneuver's row has to say.
   *
   * Bound to the row rather than to a control of its own, so anywhere on it works -
   * ApplicationV2 dispatches a click to `closest("[data-action]")`, which means the name
   * and the pencil keep their own clicks and everything else in the row lands here.
   *
   * Recorded and toggled in place rather than re-rendered: the list would jump, and
   * re-rendering a whole sheet to remember that somebody opened a row is the same
   * mistake the collapsible sections already avoid.
   */
  /** A Racial Trait's row on the Traits tab, unfolded or folded - remembered as a Maneuver's is. */
  static _onToggleTrait(event, target) {
    const row = target.closest(".trait");
    if (!row) return;
    const open = !row.classList.contains("trait-open");
    row.classList.toggle("trait-open", open);
    this.#openSections[`trait-${row.dataset.itemId}`] = open;
  }

  /** A type tab of the Maneuvers tab opened. */
  static _onManeuverTab(event, target) {
    this.#maneuverTab = target.dataset.key || "standard";
    return this.render();
  }

  /** Manage: a Maneuver shown or hidden on its list - the Item untouched. */
  static async _onPickManeuver(event, target) {
    const id = target.dataset.id;
    const hidden = new Set(this.actor.getFlag("dbu-ttrpg", "hiddenManeuvers") ?? []);
    if (target.checked) hidden.delete(id);
    else hidden.add(id);
    return this.actor.setFlag("dbu-ttrpg", "hiddenManeuvers", [...hidden]);
  }

  /** Manage: every Maneuver of the open tab shown again. */
  static async _onShowAllManeuvers() {
    const open = new Set((this._prepareManeuverGroups().find(group => group.key === this.#maneuverTab)?.maneuvers ?? [])
      .map(maneuver => maneuver.itemId));
    const hidden = (this.actor.getFlag("dbu-ttrpg", "hiddenManeuvers") ?? []).filter(id => !open.has(id));
    return this.actor.setFlag("dbu-ttrpg", "hiddenManeuvers", hidden);
  }

  static _onToggleManeuver(event, target) {
    const row = target.closest(".maneuver");
    if (!row) return;

    const open = !row.classList.contains("maneuver-open");
    row.classList.toggle("maneuver-open", open);
    this.#openSections[`maneuver-${row.dataset.itemId}`] = open;
  }

  /** Open an owned Item's own sheet. */
  static _onEditItem(event, target) {
    const sheet = this.actor.items.get(target.dataset.itemId)?.sheet;
    if (!sheet) return;
    // Opened on the tab it names - a Maneuver's choice waiting, its Options.
    if (target.dataset.tab) sheet.tabGroups.primary = target.dataset.tab;
    sheet.render(true);
  }

  /** Remove an owned Item from this character. */
  static async _onDeleteItem(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    // Locked on them: not theirs to throw away either.
    if (lockedOn(item)) {
      ui.notifications.warn(`${this.actor.name} cannot take the ${item.name} off. Its Key can.`);
      return;
    }
    // A lit Torch taken off the character is not held any more, and goes out with it.
    if (item?.system?.lit) await DBUCharacterSheet.#putOut(this.actor, item);
    return item?.delete();
  }

  /**
   * What a Condition lets you do about it, as buttons.
   *
   * Standing up from Prone and clashing free of Pinned are both written as triggered
   * effects that cost an Action. They are the character's choice to make, so they need
   * somewhere to be chosen - and the Action cost is checked here rather than after,
   * because a button that spends an Action you do not have is worse than a greyed one.
   */
  #conditionAbilities() {
    return reactiveFor(this.actor)
      .filter(entry => entry.sourceId.startsWith("condition:"))
      .flatMap(entry => (entry.program.blocks ?? [])
        .filter(b => b.budget?.actions)
        .map(b => {
          const cost = b.budget.actions;

          // Both of these are spent "during your turn", and outside an Encounter there
          // are no turns to be out of - so the restriction only bites where it means
          // something.
          const inCombat = Boolean(game.combat?.started);
          const theirTurn = !inCombat || isTheirTurn(this.actor);
          const affordable = actionsLeft(this.actor, "standard") >= cost;

          const refusal = !theirTurn
            ? "This can only be done during your own turn."
            : (!affordable ? "Not enough Actions left this round." : null);

          return {
            sourceId: entry.sourceId,
            block: b.index,
            label: `${entry.sourceName} (${cost} Action${cost === 1 ? "" : "s"})`,
            affordable: !refusal,
            tooltip: refusal ?? entry.sourceName
          };
        }));
  }

  /**
   * The Racial Trait Items this character has, in the picker's order: each with the race it comes from, what the rules
   * call it, what was chosen for it, and - as a Talent's are - its Triggered effects to Arm.
   */
  #racialTraitChoices(triggered = [], items = ownedRacialTraits(this.actor)) {
    // A Wild Card not had now - switched off, or outside its Transformation - not listed (the user's, 2026-12-12); nor one a Transformation's
    // Trait gives outside it (Monstrous Ascension's Monstrous and Bestial Trait out of Monster Form - the user's, 2026-12-13).
    return items.filter(item => !(item.flags?.["dbu-ttrpg"]?.wildCard && traitAside(item, this.actor.items, this.actor))
      && !(!item.system?.transformation && (traitAside(item, this.actor.items, this.actor) === "transformation"))).map(item => ({
      item,
      kind: racialTraitKind(item.system),
      // An Other Trait's group in the place of a race: "Evolution · Arcosian".
      race: item.system.other ? otherGroupName(item.system.other)
        : racialTraitRace(item.system.race, item.system.subrace, item.system.factor),
      // A Factor Trait's: what its Racial Factor asks for, shown and never enforced.
      factorTip: factorSummary(item.system.factor),
      // Set aside by the Bestial Limit - and what it gave way to.
      bestialOff: bestialOff(item, this.actor.items),
      // Were-Beast's: a Were-Trait or the Normal Trait, and whether it applies this Round.
      wereMark: item.flags?.["dbu-ttrpg"]?.wereTrait ? "Were-Trait" : item.flags?.["dbu-ttrpg"]?.normalTrait ? "Normal Trait"
        // A Wild Card (Wild and Wondrous): had only while switched on, in its Transformation (the user's, 2026-12-12: it still showed as had).
        : item.flags?.["dbu-ttrpg"]?.wildCard ? "Wild Card"
        // Wild Child's: a Pseudo-Bestial Trait, and whether you have access to it now.
        : (item.system?.other === "pseudo-bestial") ? "Pseudo-Bestial"
        // Disguised Shadow (2): Personified Dragon Ball's Bestial Trait, set aside in the Normal State.
        : (traitAside(item, this.actor.items, this.actor) === "disguised") ? "Disguised Shadow"
        // Shapeshift: a Racial Trait exchanged while the shape holds, or the Bestial Trait it gave for one.
        : ((traitAside(item, this.actor.items, this.actor) === "shapeshift") || item.flags?.["dbu-ttrpg"]?.shapeshiftGiven) ? "Shapeshift" : "",
      wereAside: ["were", "normal", "pseudo", "disguised", "shapeshift"].includes(traitAside(item, this.actor.items, this.actor))
        || (Boolean(item.flags?.["dbu-ttrpg"]?.wildCard) && Boolean(traitAside(item, this.actor.items, this.actor))),
      wereTip: item.flags?.["dbu-ttrpg"]?.wildCard ? "A Wild Card: had only while switched on, in its Transformation - chosen as you enter it"
        : (item.system?.other === "pseudo-bestial") ? "Wild Child: access through the Power Up, till the start of your next turn"
        : (traitAside(item, this.actor.items, this.actor) === "disguised") ? "Disguised Shadow (2): no access while in your Normal State"
        : item.flags?.["dbu-ttrpg"]?.shapeshiftGiven ? "Shapeshift: given for a Body-Category Secondary Racial Trait while the shape holds"
        : (traitAside(item, this.actor.items, this.actor) === "shapeshift") ? "Shapeshift: exchanged for a Bestial Trait while the shape holds"
        : "Were-Beast: chosen at the start of each Combat Round",
      wereOff: item.flags?.["dbu-ttrpg"]?.wildCard ? "off"
        : (item.system?.other === "pseudo-bestial") ? "no access"
        : (traitAside(item, this.actor.items, this.actor) === "disguised") ? "Normal State"
        : item.flags?.["dbu-ttrpg"]?.shapeshiftGiven ? "shape ended"
        : (traitAside(item, this.actor.items, this.actor) === "shapeshift") ? "exchanged" : "not this Round",
      bestialOffFor: this.actor.items.get(item.flags?.["dbu-ttrpg"]?.bestialOff ?? "")?.name ?? "",
      // Unfolded to its text as printed - an Option effect showing only what was chosen - and the choices made for it.
      open: Boolean(this.#openSections[`trait-${item.id}`]),
      // What is still to choose on it, marked (the user's, 2026-12-03: nothing asked as it is gained) - and its effect framed.
      ...this.#pendingOf(item, racialTraitLines(item, this.#liveOf(item, triggered))),
      chosenLines: (item.system.chosen ?? []).filter(entry => entry.key !== "option").map(entry => entry.label).filter(Boolean),
      // The Maneuvers that are this Trait's own effects - Majin Regeneration's 3rd: the character's own Maneuver Item, shown
      // here as well, used and dragged as it is on the Maneuvers tab (the user's). An Item holds no Item of its own.
      maneuvers: this.#ownedManeuvers()
        .filter(maneuver => (maneuver.fromTrait && ((maneuver.fromTrait === item.flags?.["dbu-ttrpg"]?.sourceId)
          // Or one of its Options' - Infinite Energy's, in Energy Core's fold.
          || (item.system.chosen ?? []).some(entry => (entry.key === "option") && (entry.value === maneuver.fromTrait))))
          // Or one its own effects open, and open now - Class Up's Choice Maneuver by its Option's `allow` (the user's, 2026-11-27).
          || (maneuversOpenedBy(item).has(maneuver.id) && (this.actor.system.effects?.slots?.[`maneuver.${maneuver.id}`] === true)))
        .map(maneuver => ({
          itemId: maneuver.itemId,
          name: maneuver.name,
          kiCost: maneuverKiCost(maneuver, null, this.actor),
          usageLabel: usageLimitLabel(maneuver),
          usesLeft: maneuverUsesLeft(this.actor, maneuver),
          actionLabel: MANEUVER_TYPES[maneuver.type]?.action
            ? `${maneuver.actionCost} ${MANEUVER_TYPES[maneuver.type].action}` : "—"
        })),
      chosen: (item.system.chosen ?? []).map(entry => entry.label).filter(Boolean).join(" \u00b7 "),
      // A race Trait's row: exchanged for a Factor Trait from here (race-traits.mjs) - or, one already exchanged, restored - in the
      // cross's place (the user's, 2026-11-27).
      exchange: exchangeable(this.actor, item)
        ? ((slotOf(item) !== (item.flags?.["dbu-ttrpg"]?.sourceId ?? "")) ? `In place of ${getTrait(slotOf(item))?.name ?? "a Racial Trait"}: exchange it again, or restore that one`
          : "Exchange for a Factor Trait") : "",
      // The cross only on one not its race's own (one added through Debug's Add Racial Trait): a race Trait goes with its race (the user's).
      removable: !exchangeable(this.actor, item) && !isRaceTraitItem(item),
      triggered: this.#toggleButtons(item, triggered)
    }));
  }

  /**
   * The Triggered/Automatic buttons of one Item's effects - a Racial Trait's, an Other Trait's, a Talent's (the user's): every
   * Triggered one - with a limit or not - but what costs Actions, which the moment's own card takes and pays.
   */
  /**
   * A Trait's or Talent's row, what is still to choose on it (racial.mjs pendingOf) - `{pending, lines}`: the mark, and its lines with
   * the printed effect still to choose framed (`pending`), read off the line's "(N)-".
   */
  #pendingOf(item, lines) {
    const pending = pendingOf(item);
    if (!pending?.effects.length) return { pending, lines };
    return { pending, lines: lines.map(line => {
      const effect = Number(/^\((\d+)\)-/.exec(String(line.html ?? "").replace(/<[^>]*>/g, "").trim())?.[1]);
      return pending.effects.includes(effect) ? { ...line, pending: true } : line;
    }) };
  }

  /** A block whose `requires` is `hasTalent("x")`: whether this character holds it. Any other block: true. */
  #talentNeedHeld(block) {
    const need = block?.requires;
    if ((need?.type !== "predicate") || (need.name !== "hasTalent")) return true;
    const id = String(need.args?.[0]?.value ?? need.args?.[0] ?? "");
    return Array.from(this.actor.items).some(item => (item.type === "talent") && (item.flags?.["dbu-ttrpg"]?.sourceId === id));
  }

  /**
   * The Settings tab's Triggered/Automatic for States (the user's): every State's Triggered effects, set beforehand as a
   * Racial Trait's are - whether or not the character is in it now, so it answers by itself the moment they enter. The same
   * ones left out as there: what costs Actions, what is chosen as it happens (a window, an Out-of-Sequence Maneuver -
   * Raging's Apoplectic). One button an effect - "Tranquil · 1st effect" - its blocks (on entering, on a level reached, at
   * the start of a Round) set together.
   */
  #stateTriggers() {
    // Automatic as set, or by default - every State's but Surging's (the user's) - unless set back.
    const automatic = automaticIds(this.actor);
    return traitsOfKind("states").map(trait => {
      // A levelled State's levels by their printed names - "Tranquil (Level 3)".
      const levels = Object.fromEntries([...String(trait.text ?? "").matchAll(/^\s*(.+?) \(Level (\d+)\)\s*$/gm)]
        .map(([, name, level]) => [Number(level), name.trim()]));
      const buttons = stateTriggerBlocks(trait)
        .map(block => {
          const level = Number(block.modifiers?.fromLevel) || 0;
          const effect = Number(block.modifiers?.effect) || 0;
          const id = `state:${trait.id}#${block.index}`;
          return { id, group: `${level}|${effect || block.index}`, automatic: automatic.has(id),
            label: [levels[level], effect ? `${ordinal(effect)} effect` : ""].filter(Boolean).join(" \u00b7 ") || trait.name };
        })
        .concat((STATE_CODE_TRIGGERS[trait.id] ?? []).map(({ id, level, effect }) => ({ id,
          group: `${level}|${effect}`, automatic: automatic.has(id),
          label: [levels[level], `${ordinal(effect)} effect`].filter(Boolean).join(" \u00b7 ") })))
        .reduce((buttons, each) => {
          const same = buttons.find(other => other.group === each.group);
          if (!same) return [...buttons, each];
          same.id = `${same.id},${each.id}`;
          same.automatic = same.automatic && each.automatic;
          return buttons;
        }, []);
      return buttons.length ? { key: trait.id, name: trait.name, buttons } : null;
    }).filter(Boolean);
  }

  #toggleButtons(item, triggered) {
    return triggered
        .filter(entry => (entry.sourceId === item.id) && (entry.program.blocks[0]?.mode === "triggered")
          && !entry.program.blocks[0]?.budget?.actions
          // Nor what a window offers as it happens - the Power Up's, a Counter Maneuver's, a Maneuver declared, a Botch or a
          // Critical (WINDOW_MOMENTS) - nor what hands over an Out-of-Sequence Maneuver, chosen on its card as it happens.
          && !chosenAsItHappens(entry.program.blocks[0])
          // Nor an Option in use of several - Dynamic Hype's: by itself, being chosen is the asking (the user's).
          && !entry.program.blocks[0]?.inUseOption
          // Nor one that needs a Talent not held - Tai Chi Practitioner (2)'s, Tai Chi Expert's to give (the user's).
          && this.#talentNeedHeld(entry.program.blocks[0])
          // Nor a Burst Limit: one an Encounter between all of them - which, and when, the player's (the user's, 2026-11-28).
          && !burstLimitBlock(this.actor, entry.sourceId, entry.program.blocks[0]))
        .map(entry => {
          const effect = entry.program.blocks[0]?.modifiers?.effect;
          // Where one effect number holds several Options (a Multi-Option's), its Option's name too.
          const option = (sharedOptionEffect(item, effect) && optionNameOfBlock(item, entry.program.blocks[0].index)) || "";
          return {
            id: entry.blockId,
            // One button an effect: its blocks - Angelic Offense (4)'s Threshold and Defeat - grouped by this.
            group: effect ? `${effect}|${option}` : entry.blockId,
            automatic: (this.actor.getFlag("dbu-ttrpg", "automatic") ?? []).includes(entry.blockId),
            // Named, and on hover, by which of the Trait's printed effects it is - "4th effect", "3rd effect Calculating
            // Style" - not its whole line (the user's: the line is for where only a Trait's name is said).
            label: effect ? `${ordinal(effect)} effect${option ? ` ${option}` : ""}` : entry.sourceName,
            available: entry.available,
            text: entry.program.blocks[0]?.text ?? "",
            moment: entry.program.blocks[0]?.moment ?? "",
            limits: [Number.isFinite(entry.uses.round) ? `${entry.uses.round} left this round` : "",
              Number.isFinite(entry.uses.encounter) ? `${entry.uses.encounter} this encounter` : ""].filter(Boolean).join(", ")
          };
        })
        .reduce((buttons, each) => {
          const same = buttons.find(other => other.group === each.group);
          if (!same) return [...buttons, each];
          same.id = `${same.id},${each.id}`;
          same.automatic = same.automatic && each.automatic;
          return buttons;
        }, []);
  }

  /**
   * What a Trait's text says as it stands (racial.mjs liveLines; the user's, 2026-11-27): by printed effect number, the uses left of
   * each limit its blocks count (the fewest of them) and the limit itself; the effects whose Triggered/Automatic button is set
   * Automatic; a Transformation Trait's letters (G, Z, S, M) from its Transformation; and whether the values in brackets are shown
   * (Settings, `hideRealValues`).
   */
  #liveOf(item, triggered = []) {
    const uses = new Map();
    for (const entry of triggered.filter(each => each.sourceId === item.id)) {
      const block = entry.program.blocks[0];
      const effect = Number(block?.modifiers?.effect);
      if (!effect) continue;
      const was = uses.get(effect) ?? { round: Infinity, roundMax: Infinity, encounter: Infinity, encounterMax: Infinity };
      for (const period of ["round", "encounter"]) {
        const most = Number(block?.budget?.[period]);
        if (!Number.isFinite(most)) continue;
        was[period] = Math.min(was[period], Math.max(0, Number(entry.uses?.[period]) || 0));
        was[`${period}Max`] = Math.min(was[`${period}Max`], most);
      }
      uses.set(effect, was);
    }
    // Automatic by effect - and, where one effect holds several Options each with its own button (a Multi-Option's: Technological
    // Being (3)'s Surging Power, Hyper Resilience), by "effect|Option", so setting one does not say the others are (the user's, 2026-12-11).
    const automatic = new Set(this.#toggleButtons(item, triggered).filter(button => button.automatic)
      .map(button => {
        const [effect, option] = String(button.group).split("|");
        return option ? `${Number(effect)}|${option}` : Number(effect);
      }).filter(Boolean));
    const owner = item.system?.transformation ? this.actor.items.get(item.system.transformation) : null;
    const changes = keywordChangesOf(this.actor);
    return { actor: this.actor, uses, automatic, letters: owner ? lettersOf(owner, fileOf(owner)) : {},
      realValues: !this.actor.system.hideRealValues,
      // Its Keywords as another effect of theirs that applies changes them - Wild Side Awakened (1) on Wild and Wondrous (3) (the user's, 2026-12-12).
      keywordChanges: changes.get(item.id) ?? null,
      // The effects of its own that change another's - "[Change displayed on the named effect's Keywords]" after them.
      changing: new Set([...changes.values()].flatMap(effects => [...effects.values()].flat()).filter(change => change.from === item.id)
        .map(change => change.effect)) };
  }

  /**
   * Add Racial Trait, in the Unique Abilities' window (the user's): a search over every Racial Trait there is - this
   * character's race's first, then every other race's by the race's name - its race beside it, the ones already had
   * named and not offered twice. One at a time; taken, its Item is made (racial.mjs addRacialTrait).
   */
  static async _onAddRacialTrait() {
    if (!this.isEditable) return;
    const had = new Set(this.actor.system.racialTraits ?? []);
    // A Minion's: its race's Secondary and Subrace Traits, two at most (Minion Creation, Step 2).
    const held = [...had].map(id => getTrait(id)).filter(Boolean);
    // Not this character's to take - dimmed, and why on hover; still taken if picked (the user's). Left out altogether where the Settings
    // tab's "Only Traits you may have" is ticked.
    // A Fusion's: fit where any of its Races' is ("the Fusion gains all the Races (and Subraces)").
    const races = (this.actor.type === "fusion") && (this.actor.system.fusion?.races ?? []).length ? this.actor.system.fusion.races
      : [{ race: this.actor.system.race, subrace: this.actor.system.subrace }];
    const unfitOf = trait => races.map(entry => racialTraitUnfit(trait, entry.race, entry.subrace, this.actor.system.effects?.slots))
      .reduce((left, why) => (left && why) ? why : "", "unfit") || minionRacialUnfit(trait, this.actor, held);
    const traits = racialTraitsInOrder(racesOf(this.actor), undefined, this.actor.system.effects?.slots)
      .filter(trait => !this.actor.system.hideUnfitTraits || had.has(trait.id) || !unfitOf(trait));
    if (!traits.length) {
      ui.notifications.info("There are no Racial Traits to add yet.");
      return;
    }
    const escape = Handlebars.escapeExpression;
    const { pickedName, wireNameSearch } = await import("../search.mjs");
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog", "dbu-ua-search"],
      window: { title: `${this.actor.name} - Add Racial Trait` },
      position: { width: 420 },
      content: `<div class="gear-add-quality">
        <input type="text" class="gear-quality-search" data-feature-search autocomplete="off" autofocus
               placeholder="Type a Racial Trait"/>
        <ol class="gear-quality-list" data-feature-list>
          ${traits.map(trait => {
            const unfit = unfitOf(trait);
            return `<li class="gear-quality-option${had.has(trait.id) ? " blocked" : (unfit ? " unfit" : "")}"
            data-feature-option="${escape(trait.id)}" data-name="${escape(trait.name)}"
            ${(trait.kind === "factors") ? `data-also="${escape(factorName(trait.owner))}"` : ""}
            data-tooltip="${escape(had.has(trait.id) ? "Already had"
              : [unfit, racialTraitKind(trait), trait.description ?? "",
                (trait.kind === "factors") ? factorSummary(trait.owner) : ""].filter(Boolean).join(" - "))}">${escape(trait.name)}
            <span class="gear-quality-cost">${escape((trait.kind === "factors") ? racialTraitRace(String(trait.race ?? ""), "", trait.owner)
              : racialTraitRace(trait.owner, trait.subrace))}</span></li>`;
          }).join("")}
          <li class="gear-quality-none" data-feature-none hidden>None starts with that.</li>
        </ol></div>`,
      buttons: [
        { action: "add", label: "Add", default: true, callback: (ev, button, dialog) =>
          pickedName(dialog.element.querySelector("[data-feature-search]"), dialog.element.querySelector("[data-feature-list]"))
            || null },
        { action: "cancel", label: "Cancel" }
      ],
      render: (event, dialog) => {
        const root = dialog.element;
        wireNameSearch(root.querySelector("[data-feature-search]"), root.querySelector("[data-feature-list]"), {
          alwaysOpen: true, onSubmit: () => root.querySelector('button[data-action="add"]')?.click() });
      },
      rejectClose: false
    });
    const trait = traits.find(entry => entry.id === picked);
    if (!trait) return;
    if (had.has(trait.id)) {
      ui.notifications.warn(`${this.actor.name} already has ${trait.name}.`);
      return;
    }
    const past = minionRacialUnfit(trait, this.actor, held);
    if (past) ui.notifications.warn(`${this.actor.name}: ${past} (Minion Creation) - ${trait.name} added all the same.`);
    return addRacialTrait(this.actor, trait);
  }

  /**
   * Add Other Trait: a search over every Evolution, Bestial and Monstrous Trait there is - its group beside it, the ones
   * already had named and not offered twice. Taken, its Item is made as a Racial Trait's is (racial.mjs addRacialTrait).
   * Nothing is enforced: what gives it - a Racial Trait, a Racial Factor, a Transformation - is the table's.
   */
  /** A Bestial Trait the Bestial Limit set aside, applied again - another one asked to stop in its place, past the 4. */
  static async _onBestialApply(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    await item.unsetFlag("dbu-ttrpg", "bestialOff");
    await bestialLimit(this.actor, item);
  }

  /**
   * A Villainous Trait (the Adversaries page): one of its examples, or one of the ARC's own - a name and a text (the user's). How
   * many its Category gives is said, never held to.
   */
  static async _onAddVillainousTrait() {
    if (!this.isEditable) return;
    const had = new Set(Array.from(this.actor.items).map(item => item.flags?.["dbu-ttrpg"]?.sourceId).filter(Boolean));
    const escape = Handlebars.escapeExpression;
    const files = villainousTraitFiles();
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${this.actor.name} - Add Villainous Trait` }, position: { width: 420 },
      content: `<div class="dbu-villainous-add">
        <label class="dbu-respond-option"><span class="dbu-respond-name">Villainous Trait</span>
          <select name="trait">${files.map(trait => `<option value="${escape(trait.id)}" ${had.has(trait.id) ? "disabled" : ""}
            title="${escape(trait.description ?? "")}">${escape(trait.name)}${had.has(trait.id) ? " (had)" : ""}</option>`).join("")}
            <option value="custom">Your own - a name and its text</option></select></label>
        <label class="dbu-villainous-own"><span>Name</span><input type="text" name="name" placeholder="Lord of the Frozen Throne"/></label>
        <label class="dbu-villainous-own"><span>Text</span><textarea name="text" rows="5"
          placeholder="(1)-[Passive]: ... Its numbers are written as Custom Buffs."></textarea></label></div>`,
      render: (event, dialog) => {
        const root = dialog.element;
        const select = root.querySelector('select[name="trait"]');
        const show = () => root.querySelectorAll(".dbu-villainous-own").forEach(label => { label.hidden = select.value !== "custom"; });
        select.addEventListener("change", show);
        show();
      },
      buttons: [
        { action: "add", label: "Add", default: true, callback: (event, button, dialog) => ({
          trait: dialog.element.querySelector('select[name="trait"]').value,
          name: dialog.element.querySelector('input[name="name"]').value,
          text: dialog.element.querySelector('textarea[name="text"]').value }) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!picked || (typeof picked !== "object")) return;
    if (picked.trait === "custom") {
      if (!String(picked.name ?? "").trim()) return ui.notifications.warn("A Villainous Trait of your own needs a name.");
      return addCustomVillainousTrait(this.actor, picked.name, picked.text);
    }
    const trait = files.find(entry => entry.id === picked.trait);
    if (!trait || had.has(trait.id)) return;
    return addRacialTrait(this.actor, trait);
  }

  /** A Villainous Trait switched off or on (the user's) - had, and doing nothing while off. */
  static async _onToggleVillainous(event, target) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(target.dataset.itemId ?? "");
    if (!item) return;
    return item.setFlag("dbu-ttrpg", "villainousOff", !item.getFlag("dbu-ttrpg", "villainousOff"));
  }

  static async _onAddOtherTrait() {
    if (!this.isEditable) return;
    const had = new Set(this.actor.system.racialTraits ?? []);
    // The Settings tab's "Only Traits you may have": the ones greyed left out.
    const traits = otherTraitsInOrder().filter(trait => !this.actor.system.hideUnfitTraits || had.has(trait.id)
      || !otherTraitUnfit(trait, racesOf(this.actor)));
    if (!traits.length) {
      ui.notifications.info("There are no Other Traits to add yet.");
      return;
    }
    const escape = Handlebars.escapeExpression;
    const { pickedName, wireNameSearch } = await import("../search.mjs");
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog", "dbu-ua-search"],
      window: { title: `${this.actor.name} - Add Other Trait` },
      position: { width: 420 },
      content: `<div class="gear-add-quality">
        <input type="text" class="gear-quality-search" data-feature-search autocomplete="off" autofocus
               placeholder="Type an Other Trait: Evolution, Bestial, Fission..."/>
        <ol class="gear-quality-list" data-feature-list>
          ${traits.map(trait => `<li class="gear-quality-option${had.has(trait.id) ? " blocked"
            : (otherTraitUnfit(trait, racesOf(this.actor)) ? " unfit" : "")}"
            data-feature-option="${escape(trait.id)}" data-name="${escape(trait.name)}"
            data-tooltip="${escape(had.has(trait.id) ? "Already had"
              : [otherTraitUnfit(trait, racesOf(this.actor)), trait.description ?? ""].filter(Boolean).join(" - "))}">${escape(trait.name)}
            <span class="gear-quality-cost">${escape(otherGroupName(trait.owner))}</span></li>`).join("")}
          <li class="gear-quality-none" data-feature-none hidden>None starts with that.</li>
        </ol></div>`,
      buttons: [
        { action: "add", label: "Add", default: true, callback: (ev, button, dialog) =>
          pickedName(dialog.element.querySelector("[data-feature-search]"), dialog.element.querySelector("[data-feature-list]"))
            || null },
        { action: "cancel", label: "Cancel" }
      ],
      render: (event, dialog) => {
        const root = dialog.element;
        wireNameSearch(root.querySelector("[data-feature-search]"), root.querySelector("[data-feature-list]"), {
          alwaysOpen: true, onSubmit: () => root.querySelector('button[data-action="add"]')?.click() });
      },
      rejectClose: false
    });
    const trait = traits.find(entry => entry.id === picked);
    if (!trait) return;
    if (had.has(trait.id)) {
      ui.notifications.warn(`${this.actor.name} already has ${trait.name}.`);
      return;
    }
    return addRacialTrait(this.actor, trait);
  }

  /** The section of the Transformations tab open - one of the types this character has. */
  #transformationSection = "";

  /**
   * The Transformations tab (the user's approved mockup, 2026-11-16): the Aspects in use and the Stress Bonus above; a section
   * for each type this character has one of; a row each, with its fields, its seven bonuses, and opened its Grade, Aspects and
   * Traits; and the Traits of what is in use below, with the Constant effects of what is not.
   */
  #transformationsTab(triggered) {
    const items = transformationItems(this.actor);
    const all = Array.from(this.actor.items);
    const races = racesOf(this.actor).length ? racesOf(this.actor) : [this.actor.system.race].filter(Boolean);
    const kindOfItem = item => kindOf(fileOf(item)) || "form";
    const sections = Object.entries(TRANSFORMATION_KINDS).map(([key, label]) => ({ key, label,
      count: items.filter(item => kindOfItem(item) === key).length })).filter(section => section.count);
    if (!sections.some(section => section.key === this.#transformationSection)) this.#transformationSection = sections[0]?.key ?? "";
    for (const section of sections) section.active = section.key === this.#transformationSection;
    const capital = text => String(text ?? "").replace(/(^|[\s-])([a-z])/g, (all, gap, letter) => gap + letter.toUpperCase());
    const aspectLabel = aspect => `${aspectFile(aspect.id)?.name ?? aspect.name}${aspect.level !== null ? ` ${aspect.level}` : ""}`
      + (aspect.params?.length ? ` (${aspect.params.join("/")})` : "");
    // A Grade's column as it is paid (the user's, 2026-12-03: Kaioken's Life Point Cost with Deep Red's 1(bT) off, not the table's): what
    // a Trait had changes (`gradeChange: lifeCost -1(bT)`) written in, and its real value in brackets, as the Traits' text has them
    // (Settings' hideRealValues). The column as printed, and each change, on hover.
    const tiers = { bT: Math.max(1, Number(this.actor.system.baseTierOfPower) || 1), T: Math.max(1, Number(this.actor.system.tierOfPower) || 1) };
    const scaled = text => {
      const match = String(text ?? "").trim().match(/^([+-]?\d+)\s*\((bT|T)\)$/);
      return match ? { n: Number(match[1]), unit: match[2] } : null;
    };
    const gradeValueOf = (key, value, traits) => {
      const label = capital(key.replace(/([A-Z])/g, " $1").trim());
      let shown = scaled(value);
      const tip = [`${label} ${value} (its Grade)`];
      for (const trait of traits) {
        for (const change of String(trait.gradeChange ?? "").split(",").map(each => each.trim()).filter(Boolean)) {
          const [column, amount] = change.split(/\s+/);
          const by = scaled(amount);
          if ((column !== key) || !by || !shown || (by.unit !== shown.unit)) continue;
          shown = { n: shown.n + by.n, unit: shown.unit };
          tip.push(`${trait.name} ${(by.n < 0) ? "" : "+"}${by.n}(${by.unit})`);
        }
      }
      if (!shown) return { text: `${label} ${value}`, tip: "" };
      const real = shown.n * tiers[shown.unit];
      return { text: `${label} ${shown.n}(${shown.unit})${this.actor.system.hideRealValues ? "" : ` [${real}]`}`,
        tip: [...tip, `= ${real} at ${shown.unit} ${tiers[shown.unit]}`].join(" · ") };
    };
    const rowOf = item => {
      const file = fileOf(item);
      const kind = kindOfItem(item);
      const own = file ? traitFilesFor(file) : [];
      const original = file?.variantOf ? transformationFile(file.variantOf) : null;
      const grades = gradesOf(file);
      const row = gradeRow(file, lettersOf(item, file).G);
      const bonuses = bonusesOf(item, file);
      const stage = (file?.stage !== undefined) && (file?.stage !== "") ? Number(file.stage) : null;
      const facts = (kind === "awakening") ? [capital(file?.subtype), capital(file?.origin)]
        : (kind === "form") ? [(stage === 0) ? "Null Stage" : (stage ? `Stage ${stage}` : ""), file?.line ? "" : capital(formTypeOf(file))]
        : (kind === "evolved") ? [capital(file?.evolvedType), capital(file?.subtype === "same" ? "Same as Original" : file?.subtype)] : [];
      const prerequisite = String(file?.prerequisites ?? "").trim();
      const peaked = file ? aspectsOf(item, all).some(aspect => aspect.id === "peaked") : false;
      const max = masteryMax(file, all);
      const offOf = trait => {
        if (trait.stacks && ((Number(item.system.stacks) || 0) < Number(trait.stacks))) return "missing Stacks";
        if (trait.mastery && ((Number(item.system.mastery) || 0) < Number(trait.mastery))) return `missing Mastery ${trait.mastery}`;
        if ((trait.slot === "transcendent") && !item.system.transcended) return "only Transcended";
        // Another's Transcendent Trait, given by this one: only while that one is Transcended.
        if (trait.transcendentFor && !transcendedNow(all, trait.transcendentFor)) return "only while its Transformation is Transcended";
        // A Grand Awakening: off until the Full Awakening Maneuver activates it this Encounter (its Grand Trigger met first).
        if ((trait.slot === "grand") && !grandOn(item)) return grandMet(item) ? "Grand Trigger met: use the Full Awakening Maneuver" : "until its Grand Trigger and the Full Awakening";
        if (trait.group && !all.some(each => (each.system?.transformation === item.id) && (each.flags?.["dbu-ttrpg"]?.sourceId === trait.id))) {
          return "not chosen";
        }
        return "";
      };
      const noteOf = trait => [
        (trait.slot === "burst") ? "Burst Limit" : (trait.slot === "mastery") ? `Mastery ${trait.mastery || 1}`
          : (trait.slot === "transcendent") ? "Transcendent Trait" : (trait.slot === "legendary") ? "Legendary Trait"
          : (trait.slot === "grand") ? "Grand Awakening" : "",
        trait.stacks ? `${trait.stacks} Stacks` : "",
        trait.groupLabel ? String(trait.groupLabel) : "",
        trait.replaces ? `replaces ${trait.replaces}` : "",
        (original && (trait.owner === original.transformation)) ? `from ${original.name}` : "",
        offOf(trait)].filter(Boolean).join(", ");
      return {
        id: item.id,
        name: item.name,
        gone: !file,
        kind,
        inUse: inUse(item),
        active: Boolean(item.system.active) || (kind === "awakening"),
        fixed: kind === "awakening",
        awakening: kind === "awakening",
        open: Boolean(this.#openSections[`tf-${item.id}`]),
        facts: facts.filter(Boolean),
        variant: original ? `Variant of ${original.name}` : "",
        racialUnmet: file ? racialUnmet(file, races, this.actor.items) : "",
        prerequisite: (/^(n\/a|none)?$/i.test(prerequisite)) ? "" : prerequisite,
        // Not met, where it can be told: its "!" red - a warning (the user's, 2026-12-14).
        prerequisiteUnmet: prerequisiteMet(this.actor, prerequisite) === false,
        transcendent: file ? aspectsOf(item, all).some(aspect => aspect.id === "transcendent") : false,
        transcended: Boolean(item.system.transcended),
        // Prelude: chosen as it is entered; on its row while in it, to take off when your Tier of Power is raised - or put back.
        prelude: Boolean(item.system.active) && aspectsOf(item, all).some(aspect => aspect.id === "prelude"),
        inPrelude: Boolean(item.system.prelude),
        grades,
        grade: Math.min(Number(item.system.grade) || 1, Math.max(grades, 1)),
        gradeTip: [row.values.label, row.values.needs ? `needs ${row.values.needs} - said, never refused` : ""].filter(Boolean).join(" - "),
        gradeValues: Object.entries(row.values).filter(([key]) => !["label", "needs", "stress", "tier"].includes(key))
          .map(([key, value]) => gradeValueOf(key, value, own.filter(trait => !offOf(trait)))),
        stacks: stacksOf(item, file),
        stacksFixed: Boolean(file?.stacksFromCondition),
        // As its file writes it - "1(bT)" against the base Tier of Power (maxStacksOf).
        maxStacks: maxStacksOf(file, this.actor),
        overStacks: (Number(item.system.stacks) || 0) > maxStacksOf(file, this.actor),
        // Out of the Awakening Limit by an Optional Rule (outsideLimitMost): said - and more of them than it gives.
        outsideLimit: (most => !most ? null : { over: (Number(item.system.stacks) || 0) > most, most,
          rule: optionalRuleName(file.outsideLimitRule) })(outsideLimitMost(file, this.actor)),
        tier: String(row.values.tier ? `${row.values.tier}+` : (file?.tier ?? "")),
        stress: (kind === "awakening") ? "" : stressOf(item, file),
        peaked,
        mastery: Number(item.system.mastery) || 0,
        masteryMax: peaked ? 0 : max,
        overMastery: (Number(item.system.mastery) || 0) > max,
        temporary: Number(item.system.temporary) || 0,
        temporaryStacks: Number(item.system.temporaryStacks) || 0,
        // The Characters it is held through (transformations.mjs ownersOf): each stack's, or the one chosen.
        owners: file?.ownersFromFlag ? ownersOf(item, file).map(owner => ({ uuid: owner.uuid, name: owner.name, temporary: owner.temporary }))
          : null,
        ownerChoice: file?.ownerChoice ? { chosen: ownersOf(item, file)[0]?.uuid ?? "", options: game.actors.filter(actor => actor.id !== this.actor.id
          && ["character", "minion", "adversary", "fusion"].includes(actor.type)).map(actor => ({ uuid: actor.uuid, name: actor.name })) } : null,
        // Traits of which some are chosen - Super Saiyan Style, Demonic Traits (transformations.mjs groupsOf).
        // Not one a Trait of it picks on its pencil (`picksGroup` - Master of Magic's Wizarding Traits; the user's, 2026-12-15).
        groups: file ? groupsOf(item, all).filter(group => !groupPickerOf(item, group.group, all)).map(group => ({ ...group, open: group.chosen.length < group.picks,
          over: group.chosen.length > group.picks })) : [],
        newLevel: Boolean(item.system.newLevel),
        // What it asks to be chosen as it is gained (its file's `choice1:`...) - True Form's. Made on one of its Traits' pencil where it says so
        // (`choicesOn` - Monster Form's, on Monstrous Ascension; the user's, 2026-12-13): not here then.
        choices: choicesTraitItem(item, all) ? [] : rowChoicesOf(item, file),
        // Its Choices not made yet, said on its row (the user's, 2026-12-03 - nothing asked as it is gained).
        pending: choicesTraitItem(item, all) ? ""
          : (count => count ? `Choose ${count} - its Choices` : "")(rowChoicesOf(item, file).filter(choice => !choice.chosen).length),
        // Heartbeat: entered for a Maneuver's duration from its row, and left again there.
        heartbeat: aspectsOf(item, all).some(aspect => aspect.id === "heartbeat") ? { on: Boolean(heartbeatOf(item)),
          why: heartbeatRefused(this.actor, item) } : null,
        bonuses: Object.entries(BONUS_ATTRIBUTES).map(([label, attribute]) => ({ label,
          value: bonuses[attribute] ? `${(bonuses[attribute].coefficient < 0) ? "" : "+"}${bonusShown(bonuses[attribute])}` : "+0", up: Boolean(bonuses[attribute]) })),
        aspects: file ? aspectsOf(item, all).map(aspect => ({ label: aspectLabel(aspect), summary: aspectFile(aspect.id)?.summary ?? "" })) : [],
        // Each Trait's text as its own Item has it - an Option effect showing only what was chosen (S-Cells') - or as written, where none is had.
        traits: own.map(trait => {
          const held = all.find(each => (each.type === "racial") && (each.system?.transformation === item.id)
            && (each.flags?.["dbu-ttrpg"]?.sourceId === trait.id));
          return { name: trait.name, note: noteOf(trait), off: Boolean(offOf(trait)),
            lines: held ? racialTraitLines(held, this.#liveOf(held, triggered))
              : racialTraitLines({ system: { text: trait.text ?? "", chosen: [] }, flags: { "dbu-ttrpg": { sourceId: trait.id } } }) };
        })
      };
    };
    const current = items.filter(item => kindOfItem(item) === this.#transformationSection);
    let rows = current.map(rowOf);
    // Forms by their Line, each Line's Stages in order; those of no Line after them.
    if (this.#transformationSection === "form") {
      const lineOf = item => String(fileOf(item)?.line ?? "");
      const lines = [...new Set(current.map(lineOf))].sort((a, b) => (!a) - (!b) || a.localeCompare(b));
      rows = lines.flatMap(line => {
        const members = current.filter(item => lineOf(item) === line)
          .sort((a, b) => (Number(fileOf(a)?.stage) || 0) - (Number(fileOf(b)?.stage) || 0));
        const first = members.map(fileOf).find(Boolean);
        const head = line ? { line: `${capital(line.replace(/-/g, " "))} Line`, race: racialRequirementOf(first, this.actor.items) }
          : (lines.length > 1 ? { line: "No Line" } : null);
        return [head, ...members.map(rowOf)].filter(Boolean);
      });
    }
    // The Traits of what is in use, and outside theirs the Constant effects alone.
    const traitItems = all.filter(item => (item.type === "racial") && item.system?.transformation);
    const fromOf = item => this.actor.items.get(item.system.transformation)?.name ?? "";
    const standing = new Map(traitItems.map(item => [item.id, traitStanding(item, all)]));
    const constantLines = item => {
      const numbers = String(getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.constant ?? "").split(",").map(Number).filter(Boolean);
      return racialTraitLines(item).filter(line => numbers.some(n => String(line.html ?? "").includes(`(${n})-`))).map(line => line.html);
    };
    // Not one whose Transformation is not in use and holds only by its [Permanent] effects (the user's: not shown).
    // One with an Option or a choice of its own (S-Cells'): its pencil, to change it on its Item's sheet, as a Racial Trait's.
    const changeable = item => (trait => Boolean(trait && (optionGroupsOf(trait).length || trait.choose || trait.grantsRacialOf)))(getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? ""));
    // Choices remaining (the user's, 2026-12-13): those still waiting on a choice - Monstrous Ascension's Monster Form choices - a sublist of
    // their own first, whether their Transformation is in use or not; not in the others then.
    // Not one not yet had - a Mastery Trait of one not Mastered so far, one of more Stacks than it has (the user's, 2026-12-13: Unstoppable
    // Monster listed before Monster Form was Mastered).
    const waiting = new Set(traitItems.filter(item => pendingOf(item) && !["mastery", "stacks"].includes(traitAside(item, all, this.actor)))
      .map(item => item.id));
    const remaining = this.#racialTraitChoices(triggered, traitItems.filter(item => waiting.has(item.id)))
      .map(entry => ({ ...entry, from: fromOf(entry.item), changeable: changeable(entry.item) }));
    const traits = this.#racialTraitChoices(triggered, traitItems.filter(item => (standing.get(item.id) === "in") && !waiting.has(item.id)))
      .map(entry => ({ ...entry, from: fromOf(entry.item), changeable: changeable(entry.item) }));
    const constant = this.#racialTraitChoices(triggered, traitItems.filter(item => (standing.get(item.id) === "constant") && !waiting.has(item.id)))
      .map(entry => ({ ...entry, from: fromOf(entry.item), constantLines: constantLines(entry.item), changeable: changeable(entry.item) }));
    return {
      // Not those that are only their Transformation's own (`bar: false` - Peaked, Pinnacle, Graded, Heartbeat...): the user's.
      aspects: combineAspects(this.actor).filter(aspect => aspect.file?.bar !== false).map(aspect => ({ label: aspectLabel(aspect), from: aspect.from.join(", "),
        summary: aspect.file?.summary ?? "" })),
      stressBonus: Number(this.actor.system.stressBonus) || 0,
      // How it is made, on its hover (the user's, 2026-12-03) - Progression's table.
      stressBonusWorkings: workingsTable(this.actor.system, "stressBonus"),
      // On the Awakenings' section: the Awakening Limit, said and never refused.
      // Without Limit (a Variant Rule): "Ignore ... the Awakening Limit" - none of it said: the counts, Awakening Points, the one Super
      // Awakening (the owner's: part of the Limit).
      awakeningLimit: ((this.#transformationSection === "awakening") && !optionalRule("withoutLimit")) ? (limit => ({ ...limit,
        lesserOver: !limit.none && (limit.lesser > limit.lesserMax), greaterOver: !limit.none && (limit.greater > limit.greaterMax),
        // Awakening Points (a Variant Rule): "Remaining Awakening Points" in place of the Lesser and Greater counts (the owner's) - below 0
        // said. An Adversary's "No Awakening Limit" is untouched by it.
        ...((optionalRule("awakeningPoints") && !limit.none) ? { points: { left: awakeningPointsLeft(limit), over: awakeningPointsLeft(limit) < 0 } } : {})
      }))(awakeningCount(this.actor)) : null,
      sections,
      rows,
      // By type of the Transformation each belongs to (the user's): an Evolved Stage's among the Forms.
      traitGroups: [{ label: "Choices remaining", entries: remaining, remaining: true },
        ...[["awakening", "Awakenings"], ["enhancement", "Enhancements"], ["form", "Forms"]].map(([key, label]) => ({ label,
          entries: traits.filter(entry => (kind => ((kind === "evolved") ? "form" : (kind || "form")))(kindOf(fileOf(this.actor.items.get(entry.item.system.transformation)))) === key) }))]
        .filter(group => group.entries.length),
      constant,
      traitCount: remaining.length + traits.length + constant.length
    };
  }

  /** A Transformation's field, written onto its Item. In use: a Form puts any other Form by, an Enhancement any other Enhancement. */
  async #writeTransformation(id, field, input) {
    const item = this.actor.items.get(id ?? "");
    if (!item || !this.isEditable) return;
    if (["active", "transcended", "newLevel", "prelude"].includes(field)) {
      const on = Boolean(input.checked);
      const updates = [{ _id: item.id, [`system.${field}`]: on }];
      // "You can only benefit from one New Level of Power at a time": ticking one unticks any other. An Awakening's: "regain Life and Ki
      // Points equal to 1/2 of your Maximum" as it is gained.
      if ((field === "newLevel") && on) {
        updates.push(...transformationItems(this.actor).filter(each => (each.id !== item.id) && each.system?.newLevel)
          .map(each => ({ _id: each.id, "system.newLevel": false })));
        if (kindOf(fileOf(item)) === "awakening") {
          const { life, ki } = this.actor.system;
          await this.actor.update({ "system.life.value": Math.min(life.ceiling ?? life.max, (Number(life.value) || 0) + Math.floor(life.max / 2)),
            "system.ki.value": Math.min(ki.ceiling ?? ki.max, (Number(ki.value) || 0) + Math.floor(ki.max / 2)) });
          ui.notifications.info(`${this.actor.name}: New Level of Power (${item.name}) - half the Maximum Life and Ki Points back.`);
        }
      }
      if (field === "active") {
        const changes = inUseChanges(transformationItems(this.actor), item, on);
        // An Evolved Stage is on the Form you are in (the user's): in none, it may not be entered - a Null Stage is one.
        if (!changes) {
          input.checked = false;
          return ui.notifications.warn(`${item.name}: an Evolved Stage is entered on the Form you are in, and you are in none.`);
        }
        updates.push(...changes);
      }
      await this.actor.updateEmbeddedDocuments("Item", updates);
      // Put by from its row: the States had until it is left, left (transformations.mjs releaseStates).
      if (field === "active") await releaseStates(this.actor);
      // An Evolved Stage on a Form it does not fit - Unique to another, its Original not Mastered: said, never refused (the user's).
      const unmet = (field === "active") && on ? [evolvedUnmet(this.actor.items.get(item.id)), aspectWarnings(this.actor, item)].filter(Boolean).join("; ") : "";
      if (unmet) ui.notifications.warn(`${item.name}: ${unmet} (said, not refused).`);
      return;
    }
    const number = Math.max(0, Math.floor(Number(input.value) || 0));
    if (field === "grade") return item.update({ "system.grade": Math.max(1, number) });
    // Its Mastery raised where it waits on another's (`masteryNeeds`): said, never refused.
    if ((field === "mastery") && (number > (Number(item.system.mastery) || 0)) && masteryUnmet(item)) {
      ui.notifications.warn(`${item.name}: ${masteryUnmet(item)} (said, not refused).`);
    }
    if (["stacks", "mastery"].includes(field)) return item.update({ [`system.${field}`]: number });
  }

  /** One of an Awakening's Characters let go (Release) - the Absorbed, the Merged: where they go is the table's. */
  static async _onReleaseTransformationOwner(event, target) {
    if (!this.isEditable) return;
    return releaseOwner(this.actor, target.closest("[data-tf-id]")?.dataset.tfId, target.dataset.uuid);
  }

  /**
   * Heartbeat, from its row: entered for the duration of a Maneuver (no Stress Test, no Legend Realized, no Burst Limit) - a Graded one in use,
   * which higher Grade asked.
   */
  static async _onHeartbeatTransformation(event, target) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(target.closest("[data-tf-id]")?.dataset.tfId ?? "");
    if (!item) return;
    const grades = gradesOf(fileOf(item));
    let grade;
    if (item.system.active && grades) {
      const now = Number(item.system.grade) || 1;
      const higher = Array.from({ length: Math.max(0, grades - now) }, (each, index) => now + index + 1);
      if (!higher.length) return ui.notifications.warn(`${item.name} is at its highest Grade.`);
      const { askPlayerChoice } = await import("../chat.mjs");
      grade = Number(await askPlayerChoice(this.actor, `${item.name}: Heartbeat - which Grade`, higher.map(each => ({ value: String(each), label: `Grade ${each}` }))));
      if (!grade) return;
    }
    return heartbeatEnter(this.actor, item, grade);
  }

  /** Heartbeat's Maneuver over: left again, as it was before. */
  static async _onEndHeartbeat(event, target) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(target.closest("[data-tf-id]")?.dataset.tfId ?? "");
    if (item) return heartbeatEnd(this.actor, item);
  }

  /** A Temporary Awakening the ARC lets stay. */
  static async _onKeepTemporaryAwakening(event, target) {
    if (!this.isEditable) return;
    return keepTemporary(this.actor, target.closest("[data-tf-id]")?.dataset.tfId);
  }

  /** A Temporary Awakening's Stacks ended. */
  static async _onEndTemporaryAwakening(event, target) {
    if (!this.isEditable) return;
    return endTemporary(this.actor, target.closest("[data-tf-id]")?.dataset.tfId);
  }

  /** The Settings tab's view open: "settings" or "optional" (the Optional Rules). */
  #settingsSection = "settings";

  /** The Settings tab's view. */
  static _onSettingsSection(event, target) {
    this.#settingsSection = (target.dataset.key === "optional") ? "optional" : "settings";
    return this.render();
  }

  /** The Battlefields tab's view open: one of PLACES_SECTIONS. */
  #placesSection = "battlefield";

  static _onPlacesSection(event, target) {
    this.#placesSection = PLACES_SECTIONS.includes(target.dataset.key) ? target.dataset.key : "battlefield";
    return this.render();
  }

  // The world's planets and Dimensions (planets.mjs): the GM's, whoever's sheet it is - a player has none of these buttons, and changePlaces refuses.
  static _onPlaceAdd(event, target) {
    event.preventDefault();
    return addPlace(target.dataset.kind);
  }
  static _onPlaceGo(event, target) {
    event.preventDefault();
    return goTo(target.dataset.kind, target.dataset.place ?? "");
  }
  static async _onPlaceRemove(event, target) {
    const { kind, place, name } = target.dataset;
    if (!await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `Delete ${name}` },
      content: `<p>${Handlebars.escapeExpression(name)} and your notes on it are gone for good.</p>`, rejectClose: false })) return;
    return removePlace(kind, place);
  }
  static _onPlaceText(event, target) {
    return writePlace(...String(target.dataset.placeText ?? "").split("|"));
  }
  static _onPlanetRoll(event, target) { return rollAttributes(target.dataset.planet); }
  static _onPlanetAbnormal(event, target) { return rollAbnormal(target.dataset.planet); }
  static _onPlanetLifeforce(event, target) { return changeLifeforce(target.dataset.planet, Number(target.dataset.by) || 0); }
  static _onMonthPasses() { return monthPasses(); }

  /** A group of Optional Rules' Add window: the GM puts them in play, a player sees which are. */
  static _onAddOptionalRules(event, target) {
    event.preventDefault();
    event.stopPropagation();
    openOptionalRulesWindow(this, target.dataset.group);
  }

  /**
   * Profile Buyout's window (an Optional Rule): the Profiles by Foundation - the Multi-Foundation ones fixed; those an effect gives (Glass,
   * Time) not offered, theirs where given; a Foundation whose Attribute Score is not met said, its Profiles bought all the same.
   */
  static _onProfileBuyout() {
    const foundations = Object.entries(DBUCharacterData.FOUNDATIONS);
    const of = key => Object.entries(PROFILES).filter(([, profile]) => !profile.accessSlot && (profile.foundations ?? []).length === 1
      && (profile.foundations[0] === key)).map(([id, profile]) => ({ id, label: profile.label }));
    const groups = [{ label: "Multi-Foundation", note: "yours already, for the Basic Attack", fixed: true,
      profiles: Object.entries(PROFILES).filter(([, profile]) => !profile.accessSlot && ((profile.foundations ?? []).length > 1))
        .map(([id, profile]) => ({ id, label: profile.label })) },
    ...foundations.map(([key, foundation]) => {
      const why = whyNotThisFoundation(this.actor, key, foundation.label);
      return { label: foundation.label, note: why ? `${why} Bought, not usable till then.` : "", over: Boolean(why), profiles: of(key) };
    })].filter(group => group.profiles.length);
    openProfileBuyoutWindow(this, groups);
  }

  /**
   * Greater Enhancement's window (an Optional Rule): this character's Enhancements - "one of your mastered Enhancements that does not possess
   * the Transcendent Aspect", "not ... the Beyond, Graded, Peaked, Limited, or Fading Aspects" - one that does not qualify said, not refused.
   */
  static _onGreaterEnhancement() {
    const items = Array.from(this.actor.items);
    const chosen = greaterEnhancementOf(this.actor);
    const barred = { transcendent: "Transcendent already", beyond: "Beyond", graded: "Graded", peaked: "Peaked", limited: "Limited", fading: "Fading" };
    const rows = transformationItems(this.actor).filter(item => kindOf(fileOf(item)) === "enhancement").map(item => {
      // Its Aspects as its own file and Traits give them - the Transcendent Dedicated Power gives the one chosen not counted against it.
      const ids = new Set(aspectsOf(item, items).map(aspect => aspect.id));
      if (item.id === chosen) ids.delete("transcendent");
      const why = [...(isMastered(item) ? [] : ["not Mastered"]), ...Object.entries(barred).filter(([id]) => ids.has(id))
        .map(([id, label]) => ((id === "transcendent") ? label : `the ${label} Aspect`))];
      return { id: item.id, label: item.name, note: why.join(", "), over: why.length > 0 };
    });
    openGreaterEnhancementWindow(this, rows);
  }

  /**
   * Earned Scaling's window (an Optional Rule): a row a mastered Transformation with the Scaling Aspect that could have a Higher Scale without
   * the rule, a button each - from 1 to as many as Scaling and the Tier of Power allow (the owner's: up to 3 or 4 too).
   */
  static _onEarnedScaling() {
    const items = Array.from(this.actor.items);
    const rows = transformationItems(this.actor).filter(item => isMastered(item))
      .map(item => ({ id: item.id, label: item.name, most: mostScalesUnearned(item, items) })).filter(row => row.most > 0);
    openEarnedScalingWindow(this, rows);
  }

  /** Alternate Life Point Generation's window (a Variant Rule): a Life Points Roll for each Power Level. */
  static _onAlternateLife() {
    openLifeRollsWindow(this, DBUCharacterData.MAX_POWER_LEVEL);
  }

  /** The Transformations tab's section. */
  static _onTransformationSection(event, target) {
    this.#transformationSection = target.dataset.key ?? "";
    return this.render();
  }

  /** A Transformation's row opened or closed. */
  static _onToggleTransformation(event, target) {
    const row = target.closest("[data-tf-id]");
    if (!row) return;
    const open = !row.classList.contains("maneuver-open");
    row.classList.toggle("maneuver-open", open);
    this.#openSections[`tf-${row.dataset.tfId}`] = open;
  }

  /** A Transformation taken away - its Traits with it (the user's: the table's decision). */
  static async _onRemoveTransformation(event, target) {
    if (!this.isEditable) return;
    const id = target.closest("[data-tf-id]")?.dataset.tfId;
    if (!id) return;
    return removeTransformation(this.actor, id);
  }

  /**
   * Add a Transformation (the user's): a window with the four sections and a search; a name typed searches every type, the section
   * chosen set aside. One whose Racial Requirement the character does not meet is greyed with why - and added all the same; one
   * already had is said so.
   */
  static async _onAddTransformation() {
    if (!this.isEditable) return;
    // An Adversary Transformation offered to an Adversary only (the user's, 2026-11-28) - one already had stays on the sheet.
    // An Optional Rule's (`optionalRule:` - Factor Restoration's Awakening) offered only while that rule is in play.
    const files = transformationFiles().filter(file => (isAdversary(this.actor) || !adversaryOnly(file))
      && (!file.optionalRule || optionalRule(file.optionalRule)))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    if (!files.length) {
      ui.notifications.info("There are no Transformations to add yet.");
      return;
    }
    const escape = Handlebars.escapeExpression;
    const had = new Set(transformationItems(this.actor).map(item => item.system.transformationId));
    const races = racesOf(this.actor).length ? racesOf(this.actor) : [this.actor.system.race].filter(Boolean);
    const rows = files.map(file => {
      const kind = kindOf(file);
      const unmet = racialUnmet(file, races, this.actor.items);
      const prerequisite = String(file.prerequisites ?? "").trim();
      return `<li class="dbu-tf-pick${unmet ? " unfit" : ""}${had.has(file.id) ? " blocked" : ""}" data-pick="${escape(file.id)}"
        data-kind="${escape(kind)}" data-name="${escape(String(file.name).toLowerCase())}">
        <span class="dbu-tf-name">${escape(file.name)}</span>
        <span class="dbu-tf-chip dbu-tf-kind">${escape(TRANSFORMATION_KINDS[kind] ?? "")}</span>
        <span class="dbu-tf-dim">${escape(racialRequirementOf(file, this.actor.items))}</span>
        ${unmet ? `<span class="dbu-tf-chip warn">${escape(unmet)}</span>` : ""}
        ${(!/^(n\/a|none)?$/i.test(prerequisite)) ? `<span class="dbu-tf-chip warn" data-tooltip="${escape(prerequisite)}">Prerequisite</span>` : ""}
        ${had.has(file.id) ? '<span class="dbu-tf-dim dbu-tf-push">Already added</span>' : ""}</li>`;
    }).join("");
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog", "dbu-tf-add"],
      window: { title: `${this.actor.name} - Add a Transformation` },
      position: { width: 520 },
      content: `<div class="dbu-tf-catalogue">
        <input type="text" data-tf-search autocomplete="off" autofocus placeholder="Search by name"/>
        <nav class="dbu-tf-sections">${Object.entries(TRANSFORMATION_KINDS).map(([key, label], at) =>
          `<button type="button" class="dbu-tf-section${at ? "" : " active"}" data-tf-kind="${key}">${escape(label)}</button>`).join("")}</nav>
        <div class="dbu-tf-dim" data-tf-hint></div>
        <ol class="dbu-tf-picks">${rows}<li class="dbu-tf-dim" data-tf-none hidden>Nothing by that name.</li></ol>
        <p class="dbu-tf-dim">Greyed: its Racial Requirement is not met - said, and it can still be added. Its Prerequisites are the table's.</p>
      </div>`,
      buttons: [
        { action: "add", label: "Add", default: true, callback: (event, button, dialog) =>
          dialog.element.querySelector(".dbu-tf-pick.selected")?.dataset.pick ?? null },
        { action: "cancel", label: "Cancel" }
      ],
      render: (event, dialog) => {
        const root = dialog.element;
        let kind = "awakening";
        const search = root.querySelector("[data-tf-search]");
        const apply = () => {
          const query = String(search.value ?? "").trim().toLowerCase();
          for (const button of root.querySelectorAll("[data-tf-kind]")) {
            button.classList.toggle("active", !query && (button.dataset.tfKind === kind));
            button.classList.toggle("off", Boolean(query));
          }
          root.querySelector("[data-tf-hint]").textContent = query ? "Searching every type (the section chosen is set aside)" : "";
          let shown = 0;
          for (const row of root.querySelectorAll("[data-pick]")) {
            const show = query ? row.dataset.name.includes(query) : (row.dataset.kind === kind);
            row.hidden = !show;
            row.querySelector(".dbu-tf-kind").hidden = !query;
            if (show) shown++;
          }
          root.querySelector("[data-tf-none]").hidden = Boolean(shown);
        };
        for (const button of root.querySelectorAll("[data-tf-kind]")) {
          button.addEventListener("click", () => { kind = button.dataset.tfKind; search.value = ""; apply(); });
        }
        search.addEventListener("input", apply);
        for (const row of root.querySelectorAll("[data-pick]")) {
          row.addEventListener("click", () => {
            if (row.classList.contains("blocked")) return;
            for (const other of root.querySelectorAll(".dbu-tf-pick.selected")) other.classList.remove("selected");
            row.classList.add("selected");
          });
          row.addEventListener("dblclick", () => {
            if (row.classList.contains("blocked")) return;
            row.click();
            root.querySelector('button[data-action="add"]')?.click();
          });
        }
        apply();
      },
      rejectClose: false
    });
    if (!picked) return;
    if (had.has(picked)) return ui.notifications.warn(`${this.actor.name} already has it.`);
    const item = await addTransformation(this.actor, picked);
    if (item) this.#transformationSection = kindOf(fileOf(item));
    return this.render();
  }

  /** A Racial Trait taken off - and the Unique Abilities it gave with it (racial.mjs removeRacialTrait). */
  static async _onToggleRacialTrait(event, target) {
    if (!this.isEditable) return;
    return removeRacialTrait(this.actor, target.dataset.itemId);
  }

  /** Enter or leave a State. */
  /**
   * Defeated, lifted by hand (the user's): Life to 1 above the least - past Will to Survive's once an Encounter, and not spending
   * it (combat.mjs registerDefeatHooks, `dbuForceUp`).
   */
  static async _onToggleDefeated() {
    if (!this.actor.system.defeated) return;
    const min = Number(this.actor.system.life?.min) || 0;
    return this.actor.update({ "system.life.value": min + 1 }, { dbuForceUp: true });
  }

  /**
   * Roomy Biology's Inner Room: "To do so costs 1 Action while holding or adjacent to the Item ... You may also remove any Item ... at
   * the cost of 1 Action" - in a Combat Encounter; freely out of one ("While Adventuring, you can freely store or remove"). Stored,
   * it is taken off or out of hand.
   */
  static async _onInnerRoom(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    const storing = item.flags?.["dbu-ttrpg"]?.innerRoom !== true;
    // Slimy Consistency (2): "As an Instant Maneuver, you may remove any Stored Items" - twice a Round, no Action.
    const slimy = this.actor.system.effects?.slots?.["slimy.store"] === true;
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    const taken = this.actor.getFlag("dbu-ttrpg", "slimyTaken") ?? {};
    const takenNow = (taken.round === round) ? (Number(taken.n) || 0) : 0;
    if (game.combat?.started && !storing && slimy && (takenNow < 2)) {
      await this.actor.setFlag("dbu-ttrpg", "slimyTaken", { round, n: takenNow + 1 });
    }
    else if (game.combat?.started) {
      const { spendActions } = await import("../combat.mjs");
      if (!await spendActions(this.actor, 1)) return;
    }
    return item.update({ "flags.dbu-ttrpg.innerRoom": storing,
      ...(storing ? { "system.equipped": false, "system.layer": "" } : {}) });
  }

  /** Genetic Catalogue (1): which characters are the Donors, and their abilities copied. */
  static async _onGeneticDonors(event, target) {
    const talent = this.actor.items.get(target.dataset.itemId);
    if (!talent) return;
    return (await import("../genetic.mjs")).chooseDonors(this.actor, talent);
  }

  /** "Just Take It, But Finish Them Now!" - a Desperation Effect, from the Defeated character's sheet. */
  static async _onJustTakeIt() {
    return (await import("../desperation.mjs")).justTakeIt(this.actor);
  }

  static async _onToggleState(event, target) {
    return toggleState(this.actor, target.dataset.state);
  }

  /** One level higher or lower in a State that has levels. */
  static async _onStepState(event, target) {
    const key = target.dataset.state;
    const step = Number(target.dataset.step) || 0;
    const current = Number(this.actor.system.states?.[key]) || 0;
    return setState(this.actor, key, current + step);
  }

  /** Put a Combat Condition on this character, or take it off. */
  static async _onToggleCondition(event, target) {
    return toggleCondition(this.actor, target.dataset.condition);
  }

  /** One more or one fewer stack of a stacking Combat Condition. */
  static async _onStepCondition(event, target) {
    const key = target.dataset.condition;
    const step = Number(target.dataset.step) || 0;
    const current = Number(this.actor.system.conditions?.[key]) || 0;
    return setCondition(this.actor, key, current + step, { ended: game.user.isGM });
  }

  /**
   * Use what a Condition offers - standing up, or clashing free.
   *
   * The Action is spent first: if it cannot be paid for, nothing should fire. Arming the
   * block is what makes the effect eligible, since it is triggered rather than automatic.
   */
  static async _onUseConditionAbility(event, target) {
    const { source, block } = target.dataset;
    const entry = reactiveFor(this.actor)
      .find(e => (e.sourceId === source) && (e.blockId === `${source}#${block}`));
    if (!entry) return;

    const cost = entry.program.blocks?.[0]?.budget?.actions ?? 0;
    if (!await spendActions(this.actor, cost, "standard")) return;

    // Armed for exactly this, then fired. It is disarmed again by fireMoment when the
    // use is recorded, so a second press has to pay for itself.
    await this.actor.update({
      "system.armedTalents": [...this.actor.system.armedTalents, entry.blockId]
    });

    // Narrowed to this Condition: pressing "stand up" must not also spend whatever else
    // the character had armed for the same Moment.
    const moment = entry.program.blocks?.[0]?.moment;
    const { fired } = await fireMoment(
      this.actor,
      moment,
      { condition: source.slice("condition:".length) },
      { only: source }
    );

    // Judged by whether anything answered, not by what it came to. Standing up from
    // Prone is a verb and changes no Slot, so measuring the Slots said it had failed -
    // and then handed the Action back for something that had in fact happened.
    if (!fired) {
      const { refundActions } = await import("../combat.mjs");
      await refundActions(this.actor, cost, "standard");
      ui.notifications.warn(`${entry.sourceName} could not be used right now.`);
    }
  }

  /** Spend or regain a Karma Point. */
  /**
   * Complete an instance of Travel. Its time is the ARC's to declare; its Type is asked, and with it
   * whether it went by Vehicle or with a Rest on the way - and the Ki Points it costs come off.
   */
  static async _onTravel() {
    const { TRAVEL_TYPES, travelKiLoss } = await import("../adventure.mjs");
    const escape = Handlebars.escapeExpression;
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${this.actor.name} - Travel` },
      content: `<label class="dbu-wager"><span>Travel Type</span>
          <select name="type">${Object.entries(TRAVEL_TYPES).map(([key, type]) =>
            `<option value="${key}">${escape(type.label)} (${escape(type.time)})</option>`).join("")}</select></label>
        <label class="dbu-respond-option" data-tooltip="Regardless of the Travel Type, no Ki Points are lost.">
          <input type="checkbox" name="vehicle" ${vehicleHolding(this.actor) ? "checked" : ""}/> <span class="dbu-respond-name">By Vehicle</span></label>
        <label class="dbu-respond-option" data-tooltip="The Rest Maneuver used during a Medium or Long Travel that takes less than 2 days: no Ki Points are lost, and the Travel takes the Rest's Time Cost longer.">
          <input type="checkbox" name="rested"/> <span class="dbu-respond-name">Rested on the way</span></label>`,
      buttons: [
        { action: "travel", label: "Travel", default: true, callback: (event, button, dialog) => {
          const form = dialog.element;
          return {
            type: form.querySelector('select[name="type"]')?.value ?? "short",
            vehicle: Boolean(form.querySelector('input[name="vehicle"]')?.checked),
            rested: Boolean(form.querySelector('input[name="rested"]')?.checked)
          };
        } },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!chosen || (typeof chosen !== "object")) return;

    const ki = this.actor.system.ki;
    const { loss, reason } = travelKiLoss({ ...chosen, maxKi: ki.max,
      flightRanks: this.actor.system.skills?.flight?.ranks ?? 0 });
    const lost = Math.min(loss, Math.max(0, Number(ki.value) || 0));
    if (lost) await this.actor.update({ "system.ki.value": ki.value - lost });
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<p>${escape(this.actor.name)} completes a ${escape(TRAVEL_TYPES[chosen.type]?.label ?? "")} Travel${
        loss ? `, and loses ${lost} Ki Points (${escape(reason)})` : (reason ? ` ${escape(reason)}, losing no Ki Points` : "")}.</p>`
    });
  }

  /**
   * Attempt an Adventuring Maneuver. The attempt counts at once against its Session Limit; the card
   * gives its benefits when the full Time Cost is spent - "if you are interrupted or unable to spend
   * the full Time Cost for any reason, you do not gain the benefits".
   */
  static async _onUseAdventuring(event, target) {
    const { adventuringManeuvers, whyNotAdventuring } = await import("../adventure.mjs");
    const uses = this.actor.system.adventureUses ?? [];
    const entry = adventuringManeuvers(traitsOfKind("adventuring"), uses, this.actor.system, this.#uniqueHeld())
      .find(each => each.id === target.dataset.maneuver);
    const refused = whyNotAdventuring(entry, { adventuring: this.actor.system.adventuring });
    if (refused) {
      ui.notifications.warn(`${this.actor.name}: ${refused}`);
      return;
    }
    const definition = getTrait(entry.id);

    // Power Regulation's "You may freely gain or lose stacks of Holding Back": that Maneuver's own
    // question, and the stacks set. No Session Limit and nothing said in chat.
    if (definition.regulates) {
      const { askHoldingBack } = await import("../use-maneuver.mjs");
      const chosen = await askHoldingBack(this.actor, { id: String(definition.regulates).trim(), name: definition.name });
      if (!chosen) return;
      const { setResource } = await import("../chat.mjs");
      return setResource(this.actor, chosen.name, chosen.stacks);
    }

    // The Create Maneuver: what is made, its Check, and what it costs.
    if (definition.creates === true) return this.#startCreate(entry, definition);

    // The Cook Maneuver: who is fed and how much, the Difficulty, and the Ingredients paid.
    if (definition.cooks === true) return this.#startCook(definition);

    // Full Repair: what, and for how long, asked first.
    if (definition.fullRepair === true) return this.#startFullRepair(entry, definition, "");

    // Tune Up: which Vehicle (vehicles.mjs) - its Vehicle Level theirs once the hours are spent.
    if (definition.id === "tune-up") {
      const vehicles = game.actors.filter(actor => (actor.type === "vehicle") && actor.visible);
      if (!vehicles.length) {
        ui.notifications.warn(`${this.actor.name}: no Vehicle to Tune Up.`);
        return;
      }
      const { askPlayerChoice, postAdventuring } = await import("../chat.mjs");
      const picked = (vehicles.length === 1) ? vehicles[0].uuid : await askPlayerChoice(this.actor, `${this.actor.name} - ${definition.name}`,
        vehicles.map(vehicle => ({ value: vehicle.uuid, label: vehicle.name })));
      const vehicle = vehicles.find(each => each.uuid === picked);
      if (!vehicle) return;
      await this.actor.update({ "system.adventureUses": [...(this.actor.system.adventureUses ?? []), entry.id] });
      return postAdventuring(this.actor, definition, { tuneUp: { vehicleUuid: vehicle.uuid, name: vehicle.name } });
    }

    // A Clash at a Character - Pickpocket's "Target a Character. Make a Clash (Thievery vs
    // Perception/Thievery)". At the one token targeted, and every earlier attempt on them this
    // Adventuring Session a penalty on the challenger's side.
    if (definition.clashSkill) {
      // Obscure's "against all Characters within your vicinity": every one targeted, a Clash each.
      const many = String(definition.clashTargets ?? "").trim().toLowerCase() === "many";
      const aimed = Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean)
        .filter(actor => actor.uuid !== this.actor.uuid);
      if (many ? !aimed.length : (aimed.length !== 1)) {
        ui.notifications.warn(`${this.actor.name}: target ${many ? "the Characters" : "the one Character"} for `
          + `${definition.name}.`);
        return;
      }
      // Gauge's "You cannot target the same Character twice ... in an Adventuring Session."
      const again = (definition.oncePerTarget === true)
        ? aimed.filter(victim => uses.includes(`${entry.id}@${victim.uuid}`)) : [];
      if (again.length) {
        ui.notifications.warn(`${this.actor.name}: ${again.map(victim => victim.name).join(", ")} already `
          + `${definition.name}d this Adventuring Session.`);
        return;
      }
      const { targetPenalty } = await import("../adventure.mjs");
      await this.actor.update({ "system.adventureUses": [...uses, ...aimed.map(victim => `${entry.id}@${victim.uuid}`)] });
      const list = raw => (Array.isArray(raw) ? raw : String(raw ?? "").split(","))
        .map(each => String(each).trim()).filter(Boolean);
      const { postSkillClash } = await import("../chat.mjs");
      for (const victim of aimed) {
        const penalty = targetPenalty(uses, entry.id, victim.uuid, definition.targetPenalty);
        await postSkillClash(this.actor, victim, {
          name: definition.name,
          type: "adventuring",
          clash: { skill: String(definition.clashSkill).trim(), defenderSkills: list(definition.clashDefenderSkills) }
        }, {
          challengerRows: penalty ? [{ label: `${definition.name} (${victim.name}, again)`, value: -penalty }] : [],
          ...(definition.steals ? { pickpocket: { steals: String(definition.steals).trim().toLowerCase(), applied: false } } : {}),
          ...((definition.clashUnaware === true) ? { unaware: { applied: false } } : {}),
          ...((definition.clashReveals === true) ? { reveals: { applied: false } } : {}),
          ...(definition.clashWinNote ? { winNote: { text: String(definition.clashWinNote), applied: false } } : {})
        });
      }
      return;
    }

    // Care's "Target a Character": the one token targeted, themselves included.
    let patient = null;
    if (definition.targetsCharacter === true) {
      const aimed = Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean);
      if (aimed.length !== 1) {
        ui.notifications.warn(`${this.actor.name}: target the one Character for ${definition.name}.`);
        return;
      }
      [patient] = aimed;
    }

    // Which Knowledge - Recall's "your chosen Specialty", Research's Check - among those with 2+ Ranks
    // (the user's ruling). Asked where there is more than one, before anything counts.
    let knowledge = "";
    if (definition.asksKnowledge === true) {
      const { knowledgeHeld } = await import("../adventure.mjs");
      const held = knowledgeHeld(this.actor.system);
      knowledge = held[0] ?? "";
      if (held.length > 1) {
        knowledge = await foundry.applications.api.DialogV2.wait({
          classes: ["dbu-dialog"],
          window: { title: `${this.actor.name} - ${definition.name}` },
          content: "",
          buttons: [...held.map(key => ({ action: key, label: this.actor.system.skills[key].label })),
            { action: "cancel", label: "Cancel" }],
          rejectClose: false
        });
        if (!held.includes(knowledge)) return;
      }
    }

    // Research's "Select a topic" - asked before anything counts, and named on the card.
    let topic = "";
    if (definition.asksTopic === true) {
      topic = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${this.actor.name} - ${definition.name}` },
        content: `<label class="dbu-wager"><span>${Handlebars.escapeExpression(definition.topicLabel ?? "Topic")}</span>`
          + `<input type="text" name="topic" autofocus/></label>`,
        buttons: [
          { action: "go", label: "Begin", default: true, callback: (event, button, dialog) =>
            String(dialog.element.querySelector('input[name="topic"]')?.value ?? "").trim() },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!topic || (topic === "cancel")) return;
    }

    await this.actor.update({ "system.adventureUses": [...uses, entry.id] });
    const { postAdventuring } = await import("../chat.mjs");
    return postAdventuring(this.actor, definition, { topic, patient,
      knowledge: knowledge ? (this.actor.system.skills?.[knowledge]?.label ?? "") : "" });
  }

  /**
   * The Create Maneuver, begun. What is made, among what this character can: a Basic Item with a Craft
   * DC - Craft with the Basic Items Specialty, or Medicine for [Med] and Cooking for [Food] - or a Weapon,
   * Apparel, Vehicle or Battle Jacket, by Craft with its Specialty. The Difficulty is the Basic Item's
   * Craft DC, or picked for the rest. Then what it costs, paid once - Scrap for [Tech] and Vehicles, an
   * Ingredient for [Food] - the use counted, and the card.
   */
  async #startCreate(entry, definition) {
    const escape = Handlebars.escapeExpression;
    const { createSkillFor, scrapCost, canCreateWith, ingredientsTaken, DIFFICULTY_ORDER } = await import("../adventure.mjs");
    const { uniqueDefinitionOf } = await import("../unique.mjs");
    const system = this.actor.system;
    const labels = DBUCharacterData.DIFFICULTIES;
    const keyOf = label => DIFFICULTY_ORDER.find(key => labels[key]?.label.toLowerCase() === String(label ?? "").trim().toLowerCase()) ?? "";

    // Magical Materialization: "You gain access to the Create Maneuver and may use your Use Magic Skill instead of
    // the Craft Skill for its effects" - what a Craft would make, made with Use Magic.
    const materializer = this.actor.items.find(item => (item.type === "maneuver")
      && (item.system.unique?.libraryId === "magical-materialization"));
    const viaMagic = skill => Boolean(materializer) && String(skill).startsWith("craft");
    const basics = gearOfList(traitsOfKind("gear"), "basic")
      .filter(item => (item.special !== true) && item.craftDC)
      .map(item => ({ item, tags: tagsOf(item), ...createSkillFor(tagsOf(item)) }))
      .filter(({ skill, specialty }) => canCreateWith(system, skill, specialty) || viaMagic(skill));
    const pieces = [["weapon", "A Weapon", "craftWeapons"], ["apparel", "A piece of Apparel", "craftApparel"],
      ["vehicle", "A Vehicle", "craftVehicles"], ["battleJacket", "A Battle Jacket", "craftVehicles"]]
      .filter(([, , skill]) => canCreateWith(system, skill) || viaMagic(skill));
    const materializeKi = materializer ? maneuverKiCost(uniqueDefinitionOf(materializer), null, this.actor) : 0;
    // "A Blueprint is a Basic Item that can be used when using the Create Maneuver to instantly succeed
    // at recreating whatever is recorded on the Blueprint."
    const blueprints = this.actor.items.filter(item => item.system.blueprint?.kind);
    if (!basics.length && !pieces.length && !blueprints.length) {
      ui.notifications.warn(`${this.actor.name} has nothing they can Create - 2+ Ranks in the Skill for it.`);
      return;
    }

    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${this.actor.name} - ${definition.name}` },
      content: `<label class="dbu-wager"><span>Make</span><select name="what" class="dbu-gear-pick">
          ${basics.length ? `<optgroup label="Basic Items">${basics.map(({ item }) =>
            `<option value="basic:${escape(item.id)}">${escape(item.name)} (${escape(item.craftDC)})</option>`).join("")}</optgroup>` : ""}
          ${pieces.map(([key, label]) => `<option value="${key}">${escape(label)}</option>`).join("")}
          ${blueprints.length ? `<optgroup label="Blueprints - no Check">${blueprints.map(item =>
            `<option value="bp:${item.id}">${escape(item.name)}</option>`).join("")}</optgroup>` : ""}</select></label>
        <label class="dbu-wager"><span>Difficulty</span><select name="difficulty">${DIFFICULTY_ORDER.map(key =>
          `<option value="${key}">${escape(labels[key]?.label ?? key)}</option>`).join("")}</select>
          <em>For a Weapon, Apparel or Vehicle - or a Variable Craft DC</em></label>
        ${materializer ? `<label class="dbu-wager"><span>Roll with</span><select name="rollWith">
            <option value="useMagic">Use Magic (Magical Materialization)</option><option value="craft">Craft</option></select>
            <em>In place of a Craft - a [Med] or [Food] Basic Item keeps its own</em></label>
          <label class="dbu-respond-option" data-tooltip="Magical Materialization's KP: the Time Cost 1 Minute, one Difficulty Category harder (4 off the Dice Score at Grandmaster), and no Blueprint">
            <input type="checkbox" name="quick"/> <span class="dbu-respond-name">Materialize it quickly</span>
            <span class="dbu-respond-source">${materializeKi} KP - a Basic Item, Weapon or Apparel</span></label>` : ""}`,
      buttons: [
        { action: "make", label: "Begin", default: true, callback: (event, button, dialog) => ({
          what: dialog.element.querySelector('select[name="what"]')?.value ?? "",
          difficulty: dialog.element.querySelector('select[name="difficulty"]')?.value ?? "apprentice",
          rollWith: dialog.element.querySelector('select[name="rollWith"]')?.value ?? "craft",
          quick: Boolean(dialog.element.querySelector('input[name="quick"]')?.checked)
        }) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!chosen || (typeof chosen !== "object") || !chosen.what) return;

    // From a Blueprint: what it records, made again - the Check skipped, and nothing else (the user's
    // ruling).
    const plan = chosen.what.startsWith("bp:") ? this.actor.items.get(chosen.what.slice(3))?.system.blueprint : null;
    if (plan) {
      const definitionOf = plan.id ? getTrait(plan.id) : null;
      chosen.what = (plan.kind === "basic") ? `basic:${plan.id}` : plan.kind;
      if (plan.difficulty) chosen.difficulty = plan.difficulty;
      if ((plan.kind === "basic") && definitionOf && !basics.some(({ item }) => item.id === plan.id)) {
        basics.push({ item: definitionOf, tags: tagsOf(definitionOf), ...createSkillFor(tagsOf(definitionOf)) });
      }
    }

    const basic = chosen.what.startsWith("basic:") ? basics.find(({ item }) => `basic:${item.id}` === chosen.what) : null;
    const kind = basic ? "basic" : chosen.what;
    // A Basic Item's Craft DC as written - or, where it varies, the one picked.
    const choices = basic ? (gearItemFrom(basic.item, this.actor).system.craftDCChoices ?? []) : [];
    const difficulty = basic ? (choices.length ? (choices.includes(chosen.difficulty) ? chosen.difficulty : choices[0])
      : keyOf(basic.item.craftDC)) : chosen.difficulty;
    if (!labels[difficulty]) {
      ui.notifications.warn(`${definition.name}: "${basic?.item.craftDC}" is not a Difficulty Category.`);
      return;
    }
    const roll = basic ? { skill: basic.skill, specialty: basic.specialty }
      : { skill: (kind === "weapon") ? "craftWeapons" : (kind === "apparel") ? "craftApparel" : "craftVehicles", specialty: "" };
    // Use Magic in place of a Craft: where it was picked, or where it is the only way they can make it.
    if (viaMagic(roll.skill) && ((chosen.rollWith === "useMagic") || !canCreateWith(system, roll.skill))) roll.skill = "useMagic";
    // The quick one: "spend the Ki Point Cost of Magical Materialization to reduce the Time Cost to 1 Minute, but
    // increase the Difficulty Category by 1 Category (or reduce your Dice Score by 4 if the Difficulty Category was
    // Grandmaster) and you do not gain a Blueprint".
    let quick = null;
    if (materializer && chosen.quick && ["basic", "weapon", "apparel"].includes(kind) && !plan) {
      const { harderBy1 } = await import("../unique.mjs");
      quick = harderBy1(difficulty);
    }
    const name = basic ? basic.item.name : (plan?.name || { weapon: "a Weapon", apparel: "a piece of Apparel",
      vehicle: "a Vehicle", battleJacket: "a Battle Jacket" }[kind]);
    const time = quick ? "1 Minute"
      : String(definition[{ basic: "timeBasic", weapon: "timeWeapon", apparel: "timeApparel" }[kind] ?? "timeVehicle"] ?? "");

    // What it costs. Scrap once - "Tech. Scrap is required", and a Vehicle's or Battle Jacket's; an
    // Ingredient for [Food], this attempt's.
    const scrap = (basic ? basic.tags.includes("tech") : true) ? scrapCost(difficulty, { battleJacket: kind === "battleJacket" }) : 0;
    const food = Boolean(basic?.tags.includes("food"));
    const poolsOf = id => this.actor.items.filter(item => (item.system.gearId === id) && ((Number(item.system.charges) || 0) > 0))
      .map(item => ({ id: item.id, charges: Number(item.system.charges) || 0 }));
    const scrapTaken = scrap ? ingredientsTaken(poolsOf("scrap"), scrap) : [];
    if (!scrapTaken) {
      ui.notifications.warn(`${this.actor.name} needs ${scrap} Scrap for ${name}.`);
      return;
    }
    if (quick) {
      const { spendManeuverCost } = await import("../maneuvers.mjs");
      if (!await spendManeuverCost(this.actor, uniqueDefinitionOf(materializer), materializeKi)) return;
    }
    if (food && !(await this.#payIngredient(name))) return;
    for (const { id, count } of scrapTaken) {
      const item = this.actor.items.get(id);
      const left = (Number(item.system.charges) || 0) - count;
      if (left > 0) await item.update({ "system.charges": left });
      else await item.delete();
    }

    await this.actor.update({ "system.adventureUses": [...(system.adventureUses ?? []), entry.id] });
    const { postCreate } = await import("../chat.mjs");
    return postCreate(this.actor, { kind, id: basic?.item.id ?? "", name, difficulty: quick?.difficulty ?? difficulty, time,
      food, scrap, ...roll, blueprint: Boolean(plan), noBlueprint: Boolean(quick), diceMinus: quick?.diceMinus ?? 0 });
  }

  /** The Unique Abilities this character holds, by their file - what grants an Adventuring Maneuver. */
  #uniqueHeld() {
    const owned = this.actor.items.filter(item => (item.type === "maneuver") && item.system.unique?.libraryId)
      .map(item => item.system.unique.libraryId);
    // And one an Active Buddy gives access to - the Oracle Fish's Precognition, and what its Passive grants.
    return [...owned, ...activeBuddies(this.actor.items.contents)
      .flatMap(buddy => grantedUniques(buddy, this.actor.items, (item, key) => buddyHeader(item, getTrait, key)))];
  }

  /**
   * One Ingredient, spent: "Food. You must spend an Ingredient to attempt and create this Basic Item."
   * From which, where they carry more than one kind. False if they have none, or cancel.
   */
  async #payIngredient(forWhat) {
    const pools = this.actor.items.filter(item => (item.system.gearId === "ingredients") && ((Number(item.system.charges) || 0) > 0));
    if (!pools.length) {
      ui.notifications.warn(`${this.actor.name} needs an Ingredient for ${forWhat}.`);
      return false;
    }
    let item = pools[0];
    if (pools.length > 1) {
      const escape = Handlebars.escapeExpression;
      const picked = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${forWhat} - an Ingredient` },
        content: `<select name="from" class="dbu-gear-pick">${pools.map(pool =>
          `<option value="${pool.id}">${escape(pool.name)} (${pool.system.charges})</option>`).join("")}</select>`,
        buttons: [
          { action: "pay", label: "Spend", default: true, callback: (event, button, dialog) =>
            dialog.element.querySelector('select[name="from"]')?.value ?? null },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      item = pools.find(pool => pool.id === picked);
      if (!item) return false;
    }
    const left = (Number(item.system.charges) || 0) - 1;
    if (left > 0) await item.update({ "system.charges": left });
    else await item.delete();
    return true;
  }

  /** Create's Try again with a [Food] Basic Item: another Ingredient, this attempt's. */
  async payIngredientFor(forWhat) {
    return this.#payIngredient(forWhat);
  }

  /**
   * The Cook Maneuver, begun: "you must decide two things: the Ingredient Cost and the Difficulty
   * Category". The cook and every token targeted, each given 0 to 3 Ingredients - a stage of Hunger each;
   * the Difficulty by the highest Rarity of Special Ingredient used, which the cook says. Then "pay your
   * Ingredient Cost" - from which of their Ingredients, asked if they carry more than one - and the card
   * states the Cooking Skill Check.
   */
  async #startCook(definition) {
    const escape = Handlebars.escapeExpression;
    const { COOK_DIFFICULTIES, HUNGER_STAGES, mealCost, ingredientsTaken } = await import("../adventure.mjs");
    const pools = this.actor.items.filter(item => (item.system.gearId === "ingredients")
      && ((Number(item.system.charges) || 0) > 0));
    if (!pools.length) {
      ui.notifications.warn(`${this.actor.name} has no Ingredients to cook with.`);
      return;
    }
    const diners = [this.actor, ...Array.from(game.user.targets ?? []).map(token => token.actor).filter(Boolean)]
      .filter((actor, index, all) => all.findIndex(other => other.uuid === actor.uuid) === index);
    const hungerOf = actor => Number(actor.system.conditions?.hunger) || 0;
    const difficulties = DBUCharacterData.DIFFICULTIES;
    const plan = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${this.actor.name} - ${definition.name}` },
      content: `<p class="dbu-respond-hint">Ingredients for each - a stage of Hunger each. Target others to feed them.</p>
        ${diners.map((actor, index) => `<label class="dbu-wager"><span>${escape(actor.name)}
            (${escape(HUNGER_STAGES[hungerOf(actor)]?.label ?? "Fed")})</span>
          <select name="diner-${index}">${[0, 1, 2, 3].map(n => `<option value="${n}" ${
            (n === Math.min(3, hungerOf(actor))) ? "selected" : ""}>${n}</option>`).join("")}</select></label>`).join("")}
        <label class="dbu-wager"><span>Difficulty</span>
          <select name="difficulty">${COOK_DIFFICULTIES.map(entry => `<option value="${entry.key}">${
            escape(difficulties[entry.key]?.label ?? entry.key)} - ${escape(entry.special)}</option>`).join("")}</select></label>`,
      buttons: [
        { action: "cook", label: "Cook", default: true, callback: (event, button, dialog) => ({
          stages: diners.map((actor, index) =>
            Number(dialog.element.querySelector(`select[name="diner-${index}"]`)?.value) || 0),
          difficulty: dialog.element.querySelector('select[name="difficulty"]')?.value ?? "apprentice"
        }) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!plan || (typeof plan !== "object")) return;
    const portions = diners.map((actor, index) => ({ uuid: actor.uuid, name: actor.name, stages: plan.stages[index] }))
      .filter(portion => portion.stages > 0);
    const cost = mealCost(portions);
    if (!cost) return;

    const offered = pools.map(item => ({ id: item.id, name: item.name, charges: Number(item.system.charges) || 0 }));
    let taken = ingredientsTaken(offered, cost);
    if (!taken) {
      ui.notifications.warn(`${this.actor.name} carries fewer than ${cost} Ingredients.`);
      return;
    }
    // From which, where there is more than one to take from - a Special Ingredient among them.
    if (offered.length > 1) {
      const chosen = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${definition.name} - ${cost} Ingredients` },
        content: offered.map(pool => `<label class="dbu-wager"><span>${escape(pool.name)}</span>
            <input type="number" name="${pool.id}" value="${taken.find(each => each.id === pool.id)?.count ?? 0}"
              min="0" max="${pool.charges}" step="1"/><em>of ${pool.charges}</em></label>`).join(""),
        buttons: [
          { action: "pay", label: "Pay", default: true, callback: (event, button, dialog) =>
            Object.fromEntries(offered.map(pool =>
              [pool.id, dialog.element.querySelector(`input[name="${pool.id}"]`)?.value])) },
          { action: "cancel", label: "Cancel" }
        ],
        rejectClose: false
      });
      if (!chosen || (typeof chosen !== "object")) return;
      taken = ingredientsTaken(offered, cost, chosen);
      if (!taken) {
        ui.notifications.warn(`${definition.name}: take ${cost} Ingredients in all, no more than each has.`);
        return;
      }
    }

    // "Pay your Ingredient Cost" - an Item spent to nothing is gone.
    for (const { id, count } of taken) {
      const item = this.actor.items.get(id);
      const left = (Number(item.system.charges) || 0) - count;
      if (left > 0) await item.update({ "system.charges": left });
      else await item.delete();
    }
    const { postCook } = await import("../chat.mjs");
    return postCook(this.actor, definition, { portions, cost, difficulty: plan.difficulty,
      paid: taken.map(({ id, count }) => `${count} ${offered.find(pool => pool.id === id)?.name ?? "Ingredients"}`) });
  }

  /**
   * Full Repair, begun: "Select a Vehicle or Battle Jacket" - or one of their Weapons, the user's
   * ruling after "To repair a Weapon, use the Full Repair Adventuring Maneuver" - and the hours spent,
   * 2 to 10. The use counts once both are said; the card gives the Life Points once they are spent.
   */
  async #startFullRepair(entry, definition, itemId) {
    const escape = Handlebars.escapeExpression;
    // What they can repair, by the Craft of it (the user's ruling): Weapons with 2+ Ranks in Craft
    // (Weapons), a Vehicle or Battle Jacket with 2+ in Craft (Vehicles).
    const ranksIn = key => Number(this.actor.system.skills?.[key]?.ranks) || 0;
    const weapons = (ranksIn("craftWeapons") >= 2) ? this.actor.items.filter(item => (item.system.crafted?.kind === "weapon")
      && (((Number(item.system.crafted.lifeLost) || 0) > 0) || item.system.crafted.destroyed)) : [];
    // Each Vehicle they can see (vehicles.mjs) - a Battle Jacket is not built yet.
    const vehicles = (ranksIn("craftVehicles") >= 2)
      ? game.actors.filter(actor => (actor.type === "vehicle") && actor.visible) : [];
    if (!weapons.length && !vehicles.length) {
      ui.notifications.warn(`${this.actor.name} has nothing to Full Repair: 2+ Ranks in Craft (Weapons) and a damaged `
        + "Weapon, or 2+ in Craft (Vehicles).");
      return;
    }
    const min = Number(definition.hoursMin) || 2;
    const max = Number(definition.hoursMax) || 10;
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${this.actor.name} - ${definition.name}` },
      content: `<label class="dbu-wager"><span>Repair</span>
          <select name="what">${weapons.map(item => `<option value="${item.id}" ${(item.id === itemId) ? "selected" : ""}>${
            escape(item.name)}</option>`).join("")}${vehicles.map(vehicle => `<option value="vehicle:${vehicle.uuid}">${escape(vehicle.name)} (Vehicle)</option>`).join("")}</select></label>
        <label class="dbu-wager"><span>Hours</span>
          <input type="number" name="hours" value="${min}" min="${min}" max="${max}" step="1"/>
          <em>1/5 of the most for every 2</em></label>`,
      buttons: [
        { action: "repair", label: "Begin", default: true, callback: (event, button, dialog) => ({
          what: dialog.element.querySelector('select[name="what"]')?.value ?? "",
          hours: Math.min(max, Math.max(min, Math.floor(Number(dialog.element.querySelector('input[name="hours"]')?.value) || min)))
        }) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!chosen || (typeof chosen !== "object")) return;
    const vehicle = String(chosen.what).startsWith("vehicle:") ? fromUuidSync(String(chosen.what).slice(8)) : null;
    const item = vehicle ? null : this.actor.items.get(chosen.what);
    if (!vehicle && !item) return;
    await this.actor.update({ "system.adventureUses": [...(this.actor.system.adventureUses ?? []), entry.id] });
    const { postAdventuring } = await import("../chat.mjs");
    return postAdventuring(this.actor, definition, {
      repair: { itemId: item?.id ?? "", vehicleUuid: vehicle?.uuid ?? "", itemName: item?.name ?? vehicle?.name ?? "", hours: chosen.hours }
    });
  }

  /**
   * A stage of Hunger - "given by your ARC when they seem narratively impactful", and straight into
   * Ravenous or Starving where the ARC says so. The stage is the Hunger mark's stack count.
   */
  static async _onSetHunger(event, target) {
    return setCondition(this.actor, "hunger", Math.max(0, Math.min(3, Number(target.dataset.stage) || 0)));
  }

  /** Riches a step up or down, between 0 and 10 - "gaining or losing Riches is ultimately decided by your ARC". */
  static async _onStepRiches(event, target) {
    const step = Number(target.dataset.step) || 0;
    return this.actor.update({ "system.riches": Math.max(0, Math.min(10, (Number(this.actor.system.riches) || 0) + step)) });
  }

  /**
   * "A Wealth Check is very simple. Roll a d10 and increase the Dice Score by your Riches." The Target Number
   * is the ARC's - picked by the rule of thumb, the lowest Status that should succeed, or none.
   */
  static async _onWealthCheck() {
    const { STATUSES, richesNow, wealthTN } = await import("../adventure.mjs");
    const escape = Handlebars.escapeExpression;
    const riches = richesNow(this.actor.system);
    const picked = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${this.actor.name} - Wealth Check` },
      content: `<label class="dbu-wager"><span>Target Number</span><select name="status">
          <option value="">None - the ARC reads it</option>
          ${STATUSES.map(status => `<option value="${escape(status.label)}">${escape(status.label)} should succeed - TN ${
            wealthTN(status.label)}</option>`).join("")}</select></label>`,
      buttons: [
        { action: "roll", label: "Roll", default: true, callback: (ev, button, dialog) =>
          dialog.element.querySelector('select[name="status"]')?.value ?? "" },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if ((picked === null) || (picked === undefined) || (picked === "cancel")) return;
    const roll = await new Roll(`1d10 + ${riches.total}`).evaluate();
    const tn = picked ? wealthTN(picked) : null;
    return roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      flavor: `Wealth Check - ${riches.total} Riches${riches.scammed ? " (1 from Scam)" : ""}${
        (tn === null) ? "" : ` against TN ${tn}: ${(roll.total >= tn) ? "succeeds" : "fails"}`}`
    });
  }

  /**
   * A Training Bonus, gained: "you may have players select a single Training Bonus from a series of
   * Training Bonuses that are offered". One of the published ones - its mark does what it says - or one
   * the ARC made up, by its name and what it does, for the table. How long it lasts is the ARC's: "until a
   * particular Combat Encounter" or "a set amount of time", written down.
   */
  static async _onGainTrainingBonus() {
    const escape = Handlebars.escapeExpression;
    const published = traitsOfKind("conditions").filter(trait => trait.trainingBonus === true);
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: `${this.actor.name} - Training Bonus` },
      content: `<label class="dbu-wager"><span>Bonus</span><select name="key" class="dbu-gear-pick">
          ${published.map(trait => `<option value="${escape(trait.id)}">${escape(trait.name)}</option>`).join("")}
          <option value="">One of the ARC's own</option></select></label>
        <label class="dbu-wager"><span>Its name</span><input type="text" name="name"/><em>The ARC's own only</em></label>
        <label class="dbu-wager"><span>What it does</span><input type="text" name="text"/><em>The ARC's own only</em></label>
        <label class="dbu-wager"><span>Lasts</span><input type="text" name="length"
          placeholder="Until the fight with Cell / For 2 weeks"/></label>`,
      buttons: [
        { action: "gain", label: "Gain", default: true, callback: (ev, button, dialog) => {
          const read = name => String(dialog.element.querySelector(`[name="${name}"]`)?.value ?? "").trim();
          return { key: read("key"), name: read("name"), text: read("text"), length: read("length") };
        } },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!chosen || (typeof chosen !== "object")) return;
    const trait = chosen.key ? getTrait(chosen.key) : null;
    if (!trait && !chosen.name) {
      ui.notifications.warn("Name the ARC's Training Bonus.");
      return;
    }
    if (trait) await setCondition(this.actor, trait.id, 1);
    const kept = (this.actor.system.trainingBonuses ?? []).filter(bonus => !trait || (bonus.key !== trait.id));
    return this.actor.update({ "system.trainingBonuses": [...kept, { id: foundry.utils.randomID(),
      key: trait?.id ?? "", name: trait?.name ?? chosen.name, text: trait ? "" : chosen.text, length: chosen.length }] });
  }

  /** A Training Bonus over - its time elapsed, or its battle fought: gone, and its mark with it. */
  static async _onEndTrainingBonus(event, target) {
    const bonuses = this.actor.system.trainingBonuses ?? [];
    const bonus = bonuses.find(each => each.id === target.dataset.id);
    if (!bonus) return;
    if (bonus.key) await setCondition(this.actor, bonus.key, 0);
    return this.actor.update({ "system.trainingBonuses": bonuses.filter(each => each.id !== bonus.id) });
  }

  /**
   * A Faction or an Individual to keep track of: its name asked, and an Individual's Faction among the
   * ones already kept. Both Ratings start at 2, Neutral.
   */
  static async _onAddReputation(event, target) {
    const kind = (target.dataset.kind === "individual") ? "individual" : "faction";
    const entries = this.actor.system.reputation ?? [];
    const factions = entries.filter(entry => entry.kind === "faction");
    const escape = Handlebars.escapeExpression;
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: (kind === "faction") ? "Create Faction" : "Add Individual" },
      content: `<label class="dbu-wager"><span>Name</span><input type="text" name="name" autofocus/></label>
        ${((kind === "individual") && factions.length) ? `<label class="dbu-wager"><span>Faction</span>
          <select name="faction"><option value="">None</option>${factions.map(faction =>
            `<option value="${escape(faction.id)}">${escape(faction.name)}</option>`).join("")}</select></label>` : ""}`,
      buttons: [
        { action: "add", label: "Add", default: true, callback: (ev, button, dialog) => ({
          name: String(dialog.element.querySelector('input[name="name"]')?.value ?? "").trim(),
          faction: dialog.element.querySelector('select[name="faction"]')?.value ?? ""
        }) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!chosen || (typeof chosen !== "object") || !chosen.name) return;
    return this.actor.update({ "system.reputation": [...entries, { id: foundry.utils.randomID(), kind,
      name: chosen.name, faction: (kind === "individual") ? chosen.faction : "", affection: 2, alarm: 2 }] });
  }

  /** One Rating a step up or down, kept within 0~4. */
  static async _onStepReputation(event, target) {
    const { id, which } = target.dataset;
    if (!["affection", "alarm"].includes(which)) return;
    const step = Number(target.dataset.step) || 0;
    return this.actor.update({ "system.reputation": (this.actor.system.reputation ?? []).map(entry =>
      (entry.id === id) ? { ...entry, [which]: Math.max(0, Math.min(4, (Number(entry[which]) || 0) + step)) } : entry) });
  }

  /** A new name for a Faction or an Individual. */
  static async _onRenameReputation(event, target) {
    const entries = this.actor.system.reputation ?? [];
    const entry = entries.find(each => each.id === target.dataset.id);
    if (!entry) return;
    const name = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: "Rename" },
      content: `<label class="dbu-wager"><span>Name</span><input type="text" name="name"
        value="${Handlebars.escapeExpression(entry.name)}" autofocus/></label>`,
      buttons: [
        { action: "save", label: "Save", default: true, callback: (ev, button, dialog) =>
          String(dialog.element.querySelector('input[name="name"]')?.value ?? "").trim() },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!name || (name === "cancel")) return;
    return this.actor.update({ "system.reputation": entries.map(each => (each.id === entry.id) ? { ...each, name } : each) });
  }

  /** Stop keeping track of one - a Faction's Individuals stay, belonging to none. */
  static async _onDeleteReputation(event, target) {
    const entries = this.actor.system.reputation ?? [];
    const entry = entries.find(each => each.id === target.dataset.id);
    if (!entry) return;
    const sure = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Remove" }, content: `<p>Stop keeping track of ${Handlebars.escapeExpression(entry.name)}?</p>`,
      rejectClose: false
    });
    if (!sure) return;
    return this.actor.update({ "system.reputation": entries.filter(each => each.id !== entry.id)
      .map(each => (each.faction === entry.id) ? { ...each, faction: "" } : each) });
  }

  /**
   * Take off the mark an Adventuring Maneuver left - Stretch's, once the hour has passed with no
   * Combat Encounter. Its clock too, if it has one. The user's: a button on the Maneuver's own row.
   */
  static async _onCancelAdventuringBuff(event, target) {
    const key = String(getTrait(target.dataset.maneuver)?.gains ?? "").trim().toLowerCase();
    if (!key) return;
    const timed = this.actor.system.timed ?? [];
    const kept = timed.filter(entry => !((entry.kind === "condition") && (entry.key === key)));
    if (kept.length !== timed.length) await this.actor.update({ "system.timed": kept });
    await setCondition(this.actor, key, 0);
  }

  /**
   * A new Adventuring Session: every Session Limit full again. Only by hand, and only this character's
   * own - nothing said in chat (the user's rulings).
   */
  static async _onNewAdventureSession() {
    return this.actor.update({ "system.adventureUses": [] });
  }

  static async _onStepKarma(event, target) {
    const step = Number(target.dataset.step) || 0;
    const wanted = (this.actor.system.karma ?? 0) + step;
    // An Adversary's has no limit ("they have no limit on Karma Points") - and Karma again, what running out of it gives may
    // be taken anew.
    if (isAdversary(this.actor)) {
      return this.actor.update({ "system.karma": Math.max(0, wanted), ...((wanted > 0) ? { "system.adversary.karmaRegained": false } : {}) });
    }
    return this.actor.update({
      "system.karma": Math.min(DBUCharacterData.KARMA_MAX, Math.max(0, wanted))
    });
  }

  /**
   * Villainous Karma, run out: "Once an Adversary runs out of Karma Points, an Adversary regains Life and Ki Points equal to
   * 1/4 of their Maximum Life and Ki Points" - on its button (the user's), rounded down, once till it has Karma again.
   */
  static async _onAdversaryRegain() {
    const system = this.actor.system;
    if (!system.adversaryGains?.narrative || ((Number(system.karma) || 0) > 0) || system.adversary?.karmaRegained) return;
    const life = system.life ?? {};
    const ki = system.ki ?? {};
    const lifeBack = Math.floor((Number(life.max) || 0) / 4);
    const kiBack = Math.floor((Number(ki.max) || 0) / 4);
    await this.actor.update({
      "system.life.value": Math.min(Number(life.ceiling ?? life.max) || 0, (Number(life.value) || 0) + lifeBack),
      "system.ki.value": Math.min(Number(ki.ceiling ?? ki.max) || 0, (Number(ki.value) || 0) + kiBack),
      "system.adversary.karmaRegained": true
    });
    ui.notifications.info(`${this.actor.name}: out of Karma Points - up to ${lifeBack} Life Points and ${kiBack} Ki Points regained.`);
  }

  /**
   * The Quickplay panel: its switch; the four places and the Attribute in each, with the Score it is set to; and its Talents, a
   * row for each of the 3(bT), grouped by the base Tier they are counted at - each the Talent Addition row's list, typed into.
   */
  #quickplayContext() {
    const system = this.actor.system;
    const quick = system.adversary?.quickplay ?? {};
    const tier = DBUCharacterData.tierOfPowerFor(Number(system.powerLevel) || 1);
    const set = quickplayScores({ ...system, adversary: { ...system.adversary, quickplay: { ...quick, on: true } } }, tier) ?? { limit: 0 };
    const names = Object.fromEntries(Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS)
      .map(key => [key, key.charAt(0).toUpperCase() + key.slice(1)]));
    const place = (field, label, score) => ({ field, label, score,
      options: Object.entries(names).map(([value, name]) => ({ value, name, selected: quick[field] === value })) });
    const count = quickplayTalentCount(tier);
    const talents = Array.from({ length: count }, (unused, index) => {
      const entry = { choice: "Talent Addition", talent: quick.talents?.[index] ?? "" };
      return { index, number: index + 1, tier: Math.floor(index / 3) + 1, talent: entry.talent, groups: talentChoicesFor(this.actor, entry) };
    });
    return {
      on: Boolean(quick.on), tier, limit: set.limit,
      places: [place("limit", "At the Score Limit", set.limit), place("threeA", "At 3/4 of it", Math.floor((set.limit * 3) / 4)),
        place("threeB", "At 3/4 of it", Math.floor((set.limit * 3) / 4)), place("half", "At 1/2 of it", Math.floor(set.limit / 2))],
      tiers: Array.from({ length: Math.ceil(count / 3) }, (unused, at) => ({ tier: at + 1, talents: talents.filter(each => each.tier === at + 1) }))
    };
  }

  /** A Quickplay Talent picked: written into its place on the list, the list as long as its 3(bT). */
  async #writeQuickplayTalent(index, value) {
    const quick = this.actor.system.adversary?.quickplay ?? {};
    const tier = DBUCharacterData.tierOfPowerFor(Number(this.actor.system.powerLevel) || 1);
    const talents = Array.from({ length: quickplayTalentCount(tier) }, (unused, at) => quick.talents?.[at] ?? "");
    if (!(index >= 0) || (index >= talents.length)) return;
    talents[index] = String(value ?? "");
    return this.actor.update({ "system.adversary.quickplay.talents": talents });
  }

  /** A Weakpoint more, empty, last on the list. */
  static async _onAddWeakpoint() {
    const list = (this.actor.system.adversary?.weakpoints ?? []).map(weak => ({ ...weak }));
    return this.actor.update({ "system.adversary.weakpoints": [...list, { id: foundry.utils.randomID(), what: "", does: "" }] });
  }

  /** A Weakpoint taken off the list. */
  static async _onDeleteWeakpoint(event, target) {
    const id = target.closest("[data-weakpoint-id]")?.dataset.weakpointId;
    return this.actor.update({ "system.adversary.weakpoints": (this.actor.system.adversary?.weakpoints ?? [])
      .filter(weak => weak.id !== id).map(weak => ({ ...weak })) });
  }

  /** One field of a Weakpoint, written onto its row - the whole list again, as a list is. */
  async #writeWeakpoint(id, field, value) {
    const list = (this.actor.system.adversary?.weakpoints ?? []).map(weak => ({ ...weak }));
    const weak = list.find(each => each.id === id);
    if (!weak || !["what", "does"].includes(field)) return;
    weak[field] = String(value ?? "").trim();
    return this.actor.update({ "system.adversary.weakpoints": list });
  }

  /**
   * A Weakpoint hit (the user's): a window of what follows - a Villainous Trait switched off, a Combat Condition applied, a group
   * of Custom Buffs switched on - each chosen there, or none; done, and said in the chat with what the Weakpoint is.
   */
  static async _onWeakpointHit(event, target) {
    const id = target.closest("[data-weakpoint-id]")?.dataset.weakpointId;
    const weak = (this.actor.system.adversary?.weakpoints ?? []).find(each => each.id === id);
    if (!weak) return;
    const escape = Handlebars.escapeExpression;
    const traits = ownedVillainousTraits(this.actor).filter(item => !item.getFlag("dbu-ttrpg", "villainousOff"));
    const conditions = combatConditionsFor(this.actor).filter(condition => !(Number(condition.stacks) > 0));
    const groups = [...new Set((this.actor.system.customBuffs ?? []).map(buff => String(buff.group ?? "").toUpperCase()).filter(Boolean))].sort();
    const select = (name, label, options, tip) => `<label class="dbu-respond-option" data-tooltip="${escape(tip)}">
      <span class="dbu-respond-name">${escape(label)}</span><select name="${name}"><option value="">None</option>${options}</select></label>`;
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${this.actor.name} - Weakpoint hit` }, position: { width: 420 },
      content: `<p class="dbu-respond-hint">${escape(weak.what || "A Weakpoint")}${weak.does ? ` &middot; ${escape(weak.does)}` : ""}</p>
        ${select("trait", "Villainous Trait off", traits.map(item => `<option value="${item.id}">${escape(item.name)}</option>`).join(""),
          "Had, and doing nothing from now on")}
        ${select("condition", "Combat Condition", conditions.map(condition => `<option value="${escape(condition.key)}">${escape(condition.name)}</option>`).join(""),
          "Applied to this Adversary")}
        ${select("group", "Custom Buffs on", groups.map(letter => `<option value="${letter}">Group ${letter}</option>`).join(""),
          "Every row of that group switched on - written beforehand, to weaken its Attributes or other values")}
        <p class="dbu-respond-hint">Removing a Transformation, or keeping it from one, waits for the Transformations.</p>`,
      buttons: [
        { action: "hit", label: "Weakpoint hit", default: true, callback: (ev, button, dialog) => ({
          trait: dialog.element.querySelector('[name="trait"]').value, condition: dialog.element.querySelector('[name="condition"]').value,
          group: dialog.element.querySelector('[name="group"]').value }) },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (!chosen || (typeof chosen !== "object")) return;
    const item = traits.find(each => each.id === chosen.trait);
    const condition = conditions.find(each => each.key === chosen.condition);
    const outcome = weakpointOutcome(this.actor.system, { traitName: item?.name ?? "", conditionName: condition?.name ?? "", group: chosen.group });
    if (item) await item.setFlag("dbu-ttrpg", "villainousOff", true);
    if (condition) await setCondition(this.actor, condition.key, 1);
    if (outcome.buffs) await this.actor.update({ "system.customBuffs": outcome.buffs });
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="dbu-settled-note"><b>Weakpoint hit</b> - ${escape(weak.what || "a Weakpoint")}.${
        outcome.lines.length ? ` ${outcome.lines.map(escape).join(" ")}` : ""}</div>` });
  }

  /** Narrative Stamina, stepped by hand: never under nothing; over this Round's is the ARC's to allow. */
  static async _onStepStamina(event, target) {
    const now = Number(this.actor.system.narrativeStamina?.value) || 0;
    return this.actor.update({ "system.narrativeStamina.value": Math.max(0, now + (Number(target.dataset.step) || 0)) });
  }

  /** Unlock or re-lock the Combat tab's tracking values. */
  /** The Turn State's Reset (the user's): what cannot be taken off by hand, cleared - asked first, it cannot be taken back. */
  static async _onResetTurnState() {
    const yes = await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${this.actor.name} - Reset` },
      content: "<p>Clear what cannot be taken off by hand - marks, and every temporary effect with its clock (a State, Condition or Resource held "
        + "for a while, Damage Over Time, Stat Drain)?</p>"
        + "<p>What was put on by hand, Actions, uses spent and the Triggered/Automatic buttons stay as they are.</p>", rejectClose: false });
    if (!yes) return;
    const { resetTurnState } = await import("../combat.mjs");
    await resetTurnState(this.actor);
    ui.notifications.info(`${this.actor.name}: reset.`);
  }

  static _onToggleCombatEdit() {
    this.#combatEditMode = !this.#combatEditMode;
    this.render();
  }

  /** The Turn State's window, or a list's Manage window, over the sheet. */
  static _onOpenCombatWindow(event, target) {
    this.#combatWindow = target.dataset.window || null;
    this.#specialtyConfirm = null;
    if (this.#combatWindow === "maneuverAccess") {
      this.#accessQuery = "";
      this.#accessSection = "special";
      this.#accessType = "all";
    }
    this.render();
  }

  /**
   * Skill Specialties, for the Settings tab and its window (the user's): Craft's and Knowledge's side by side - the Core ones by
   * name, and this character's own with their Ranks, renamed by writing over them and taken off (asked first, where they have Ranks).
   */
  #specialtyGroups() {
    const table = DBUCharacterData.SKILLS;
    const own = this.actor.system.skillSpecialties ?? [];
    return Object.entries(DBUCharacterData.SPECIALTY_BASES).map(([base, def]) => ({
      base, label: def.label,
      note: (base === "craft") ? "Scholarship · (R) · Repair at 2" : "Scholarship",
      core: Object.entries(table).filter(([key]) => DBUCharacterData.skillFamily(key) === base)
        .map(([, skill]) => skill.label.replace(/^[^(]*\(|\)$/g, "")),
      added: own.filter(entry => entry.base === base).map(entry => {
        const ranks = Number(this.actor.system.skills?.[entry.id]?.ranks) || 0;
        return { id: entry.id, name: entry.name, ranks, ranksLabel: ranks ? `${ranks} Rank${(ranks === 1) ? "" : "s"}` : "",
          confirm: this.#specialtyConfirm === entry.id };
      })
    }));
  }

  /** A Specialty added to Craft or Knowledge: its name from the field beside the button, its key from its Skill's. */
  static async _onAddSpecialty(event, target) {
    const base = target.dataset.base;
    if (!DBUCharacterData.SPECIALTY_BASES[base]) return;
    const field = this.element.querySelector(`[data-specialty-new="${base}"]`);
    const name = String(field?.value ?? "").trim();
    if (!name) return ui.notifications.warn("Write the Specialty's name first.");
    const own = this.actor.system.skillSpecialties ?? [];
    const label = DBUCharacterData.SPECIALTY_BASES[base].label;
    if (Object.values(this.actor.system.skillTable).some(skill => skill.label.toLowerCase() === `${label} (${name})`.toLowerCase())) {
      return ui.notifications.warn(`${label} (${name}) is there already.`);
    }
    let id = `${base}${foundry.utils.randomID(8)}`;
    while (id in DBUCharacterData.SKILLS) id = `${base}${foundry.utils.randomID(8)}`;
    return this.actor.update({ "system.skillSpecialties": [...own.map(entry => ({ ...entry })), { id, base, name }] });
  }

  /** An added Specialty taken off - asked first in the window where it has Ranks; its Ranks then stand for no Skill. */
  static async _onRemoveSpecialty(event, target) {
    const id = target.dataset.id;
    const ranks = Number(this.actor.system.skills?.[id]?.ranks) || 0;
    if (ranks && !target.dataset.sure) {
      this.#specialtyConfirm = id;
      return this.render();
    }
    this.#specialtyConfirm = null;
    return this.actor.update({ "system.skillSpecialties": (this.actor.system.skillSpecialties ?? [])
      .filter(entry => entry.id !== id).map(entry => ({ ...entry })) });
  }

  /** Not taken off after all. */
  static _onKeepSpecialty() {
    this.#specialtyConfirm = null;
    return this.render();
  }

  /**
   * Turn this sheet into another kind (change-type.mjs): asked first, then done. The sheet is closed and opened again, because
   * which tabs it has is the kind's - an Adversary's in Main's place.
   */
  static async _onChangeSheetType(event, target) {
    if (!game.user?.isGM) return;
    if (!target.dataset.sure) {
      const type = this.element?.querySelector("[data-sheet-type]")?.value;
      if (!SHEET_TYPES[type] || (type === this.actor.type)) return;
      this.#typeConfirm = type;
      return this.render();
    }
    const type = this.#typeConfirm;
    this.#typeConfirm = null;
    const actor = this.actor;
    await this.close();
    const refused = await changeActorType(actor, type);
    if (refused) ui.notifications.warn(refused);
    else ui.notifications.info(`${actor.name} is now ${sheetTypeLabel(type)}.`);
    return actor.sheet?.render(true);
  }

  /** Settings' Export: this character saved to a .json file (character-file.mjs). */
  static _onExportCharacter() {
    if (!this.actor.isOwner) return;
    return exportCharacter(this.actor);
  }

  /** Settings' Import: one brought in from a .json file, in this one's place or as a new one - asked there (character-file.mjs). */
  static async _onImportCharacter() {
    if (!this.isEditable) return;
    return importCharacter(this.actor);
  }

  /** Settings' Fission: two copies of this character, a good half and an evil one (fission.mjs). */
  static async _onSplitCharacter() {
    if (!this.isEditable) return;
    return askFission(this.actor);
  }

  /** Not turned into another kind after all. */
  static _onKeepSheetType() {
    this.#typeConfirm = null;
    return this.render();
  }

  /**
   * Debug's Maneuver Access: one opened or closed, as an effect's grant would - a God Maneuver still asking for the God Ki State. Opened
   * and not carried, its Maneuver Item given. The older God Maneuvers list folded into it as it is written.
   */
  static async _onToggleDebugManeuver(event, target) {
    const id = target.dataset.id;
    if (!id) return;
    const held = debugManeuvers(this.actor);
    const next = target.checked ? [...new Set([...held, id])] : held.filter(each => each !== id);
    if (target.checked && !this.actor.items.some(item => (item.type === "maneuver") && (item.system.maneuverId === id))) {
      const definition = getManeuver(id);
      if (definition) await this.actor.createEmbeddedDocuments("Item", [maneuverItemFrom(definition)]);
    }
    return this.actor.update({ [`flags.dbu-ttrpg.${DEBUG_MANEUVERS}`]: next, ...unset(`flags.dbu-ttrpg.${DEBUG_GOD_MANEUVERS}`) });
  }

  /**
   * Debug's Maneuver Access on the page (the user's, 2026-11-16): a section, and a type within it, filter the rows - a section or a
   * type whose every Maneuver is open already not shown, its count those still to open; typed into, the search ignores both and
   * finds every Maneuver, each with its section beside it.
   */
  #wireManeuverAccess() {
    const root = this.element.querySelector("[data-maneuver-access]");
    if (!root) return;
    const rows = [...root.querySelectorAll("[data-access-row]")];
    const sections = [...root.querySelectorAll("[data-access-section]")];
    const types = [...root.querySelectorAll("[data-access-type]")];
    const search = root.querySelector("[data-access-search]");
    const empty = root.querySelector("[data-access-empty]");
    const hint = root.querySelector("[data-access-hint]");
    const gone = root.querySelector("[data-access-gone]");
    const closed = row => row.dataset.open !== "1";
    const apply = () => {
      const query = this.#accessQuery.trim().toLowerCase();
      const left = key => rows.filter(row => (row.dataset.section === key) && closed(row)).length;
      const shown = sections.map(button => button.dataset.accessSection).filter(key => left(key) > 0);
      if (!shown.includes(this.#accessSection)) this.#accessSection = shown[0] ?? "";
      for (const button of sections) {
        const key = button.dataset.accessSection;
        button.hidden = !shown.includes(key);
        button.classList.toggle("active", !query && (key === this.#accessSection));
        button.classList.toggle("dbu-access-off", Boolean(query));
        const count = button.querySelector("[data-access-count]");
        if (count) count.textContent = String(left(key));
      }
      const typesLeft = new Set(rows.filter(row => (row.dataset.section === this.#accessSection) && closed(row)).map(row => row.dataset.type));
      if ((this.#accessType !== "all") && !typesLeft.has(this.#accessType)) this.#accessType = "all";
      for (const button of types) {
        const key = button.dataset.accessType;
        button.hidden = (key !== "all") && !typesLeft.has(key);
        button.classList.toggle("active", !query && (key === this.#accessType));
        button.classList.toggle("dbu-access-off", Boolean(query));
      }
      let visible = 0;
      for (const row of rows) {
        const show = query ? row.dataset.name.includes(query)
          : ((row.dataset.section === this.#accessSection) && ((this.#accessType === "all") || (row.dataset.type === this.#accessType)));
        row.hidden = !show;
        if (show) visible++;
        const kind = row.querySelector("[data-access-kind]");
        if (kind) kind.hidden = !query;
      }
      if (empty) {
        empty.hidden = visible > 0;
        empty.textContent = query ? "No Maneuver by that name." : "Every Maneuver here is open already.";
      }
      if (hint) hint.hidden = !query;
      const hidden = sections.filter(button => button.hidden).map(button => button.dataset.label);
      if (gone) {
        gone.hidden = !hidden.length;
        gone.textContent = hidden.length ? `Not shown, every one open: ${hidden.join(", ")} (the search still finds them).` : "";
      }
    };
    if (search) {
      search.value = this.#accessQuery;
      search.addEventListener("input", () => { this.#accessQuery = search.value; apply(); });
      search.addEventListener("change", event => event.stopPropagation());
      search.addEventListener("keydown", event => { if (event.key === "Enter") event.preventDefault(); });
    }
    for (const button of sections) {
      button.addEventListener("click", event => {
        event.preventDefault();
        this.#accessSection = button.dataset.accessSection;
        this.#accessType = "all";
        this.#accessQuery = "";
        if (search) search.value = "";
        apply();
      });
    }
    for (const button of types) {
      button.addEventListener("click", event => {
        event.preventDefault();
        this.#accessType = button.dataset.accessType;
        this.#accessQuery = "";
        if (search) search.value = "";
        apply();
      });
    }
    apply();
  }

  /** Debug's Maneuver Access: every one opened here closed again. */
  static async _onClearDebugManeuvers() {
    return this.actor.update({ [`flags.dbu-ttrpg.${DEBUG_MANEUVERS}`]: [], ...unset(`flags.dbu-ttrpg.${DEBUG_GOD_MANEUVERS}`) });
  }

  /** Closed: the button, Escape, or a click beside it. The Turn State's Edit locks again with it. */
  static _onCloseCombatWindow() {
    this.#closeCombatWindow();
  }

  #closeCombatWindow() {
    const wasEditing = this.#combatEditMode;
    this.#combatWindow = null;
    this.#combatEditMode = false;
    this.element?.querySelectorAll(":scope > .dbu-combat-overlay").forEach(overlay => overlay.remove());
    if (this.#combatKey) document.removeEventListener("keydown", this.#combatKey, true);
    this.#combatKey = null;
    if (wasEditing) this.render();
  }

  /**
   * A Manage window's tick: shown in its list while nothing is happening, or not. One the list shows unasked is taken off
   * by being remembered as unticked; any other is put on by being remembered as ticked.
   */
  static async _onPinCombat(event, target) {
    const list = target.dataset.list;
    const key = target.dataset.key;
    if (!["states", "resources", "conditions"].includes(list) || !key) return;
    const byDefault = target.dataset.default === "true";
    const pins = new Set(this.actor.system.combatPins?.[list] ?? []);
    const unpins = new Set(this.actor.system.combatUnpins?.[list] ?? []);
    if (target.checked) {
      unpins.delete(key);
      if (!byDefault) pins.add(key);
    } else {
      pins.delete(key);
      if (byDefault) unpins.add(key);
    }
    return this.actor.update({ [`system.combatPins.${list}`]: [...pins], [`system.combatUnpins.${list}`]: [...unpins] });
  }

  /** A Health Threshold's box: ticked, its Steadfast Check was passed; unticked, failed (the user's sheet). */
  static async _onSetThresholdCheck(event, target) {
    const key = target.dataset.threshold;
    if (!(key in (this.actor.system.thresholdChecks ?? {}))) return;
    return this.actor.update({ [`system.thresholdChecks.${key}`]: target.checked ? "pass" : "fail" });
  }

  /**
   * Turn the Combat Round over by hand.
   *
   * A Combat does this on its own now, so this is for a table playing without a formal
   * Encounter - and for putting things right when one gets out of step. It clears
   * exactly what a round clears, from the same list, so the two cannot say different
   * things about what a new round means.
   */
  static async _onResetCapacity() {
    return this.actor.update(newRoundFor(this.actor));
  }

  /**
   * Settle the Steadfast Checks owed for the Thresholds crossed.
   *
   * Crossing several at once is Massive Damage: every Threshold passed through is an
   * automatic failure except the lowest, which is the only one actually rolled for.
   */
  static async _onSteadfastCheck() {
    // The rule itself lives in chat.mjs, because two places ask for it now: this button
    // and the card posted when somebody is knocked through a Threshold. Written twice it
    // would drift, and the two would disagree about what a Check costs.
    return rollSteadfastCheck(this.actor);
  }

  /** Clear what only refreshes between Combat Encounters. */
  /**
   * Take the start of the Combat Encounter, once.
   *
   * For somebody who walked into an Encounter already under way: it began for everyone
   * else when it began, and it begins for them now. The rule itself lives in chat.mjs,
   * beside the card that offers the same thing to everyone who was already there.
   */
  static async _onEnterEncounter() {
    return enterEncounter(this.actor);
  }

  /** "You can convert a Standard Action you possess into a Counter Action at any point during a Combat Round." */
  static async _onConvertAction() {
    return convertActions(this.actor, 1);
  }

  static async _onResetEncounter() {
    // The Encounter before it ended, as the tracker's own end does it - what lasted "for the remainder of the Combat
    // Encounter" goes with it (the user's: Arrogant Declaration's penalty stayed) - and a new one begins for them, its start
    // theirs to take once more. A table not running a formal Encounter reaches it only this way.
    const { endEncounterFor } = await import("../combat.mjs");
    await endEncounterFor(this.actor);
    // The new one begins for them: with their Divine Ki Points full (combat.mjs startEncounter).
    return this.actor.update({ "system.divineKi.filled": "" });
  }

  /**
   * Use a Maneuver: pay for it and announce it. A Standard Maneuver is announced as
   * respondable, so other players can answer it with an Instant Maneuver.
   */
  /**
   * Multiple Arms: "[1/Round]: You can spend 2 Counter Actions to use the Basic Attack Maneuver as an Instant
   * Maneuver." Played as an Instant - no Action Cost, and the Instant's own rule on the one before - and the two
   * Counter Actions paid once it is.
   */
  static async _onBasicAttackInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || !this.actor.system.effects?.slots?.["basicAttack.asInstant"]) return;
    const { ARMS_USES } = await import("../chat.mjs");
    const used = this.actor.system.usedManeuvers ?? [];
    if (used.includes(ARMS_USES.instant)) {
      return ui.notifications.warn(`${this.actor.name}: already used as an Instant this Combat Round.`);
    }
    if (game.combat?.started && (actionsWithin(this.actor, "counter") < 2)) {
      return ui.notifications.warn(`${this.actor.name} needs 2 Counter Actions for this.`);
    }
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" })) return;
    await spendActions(this.actor, 2, "counter");
    return this.actor.update({ "system.usedManeuvers": [...(this.actor.system.usedManeuvers ?? []), ARMS_USES.instant] });
  }

  /**
   * Furious Onslaught: "[1/Round]: Reduce your Overwhelm Stacks by 2 to use the Signature Technique Maneuver as an Instant
   * Maneuver." Played as an Instant - no Action Cost, and the Instant's own rule on the one before - its Technique picked
   * as ever, and the 2 stacks paid once it is used.
   */
  /**
   * Glass Combat (3): "During your turn, if you are occupying a Square that has the Glass Environmental Quality, you may use
   * the Movement Maneuver as an Instant Maneuver." Once a Round; ending on Glass, the player's.
   */
  /**
   * People of the Spirit (5): "As an Instant Maneuver, you may use the Empower Maneuver as if you spent 3 Actions. Your target
   * for this usage of the Empower Maneuver may immediately use a Surge of their choice as an Out-of-Sequence Maneuver."
   * Once an Encounter.
   */
  static async _onSpiritInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || (this.actor.system.effects?.slots?.["empower.spiritInstant"] !== true)) return;
    const encounter = game.combat?.id ?? "none";
    if (this.actor.getFlag("dbu-ttrpg", "spiritInstantEncounter") === encounter) {
      return ui.notifications.warn(`${this.actor.name}: already used this Combat Encounter.`);
    }
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant", presetActions: 3, spiritSurge: true })) return;
    return this.actor.setFlag("dbu-ttrpg", "spiritInstantEncounter", encounter);
  }

  /**
   * Burrowing Beast (5): the Movement Maneuver as an Instant, in Cover - once a Round. Underwater Beast (4): the same in the Underwater
   * Battle Environment - once a Round of its own.
   */
  static async _onBurrowInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item) return;
    const slots = this.actor.system.effects?.slots ?? {};
    const burrow = (slots["movement.burrowInstant"] === true) && Boolean(this.actor.system.battlefield?.cover?.active);
    const swim = (slots["movement.underwaterInstant"] === true) && (this.actor.system.battlefield?.environment === "underwater-environment")
      && !((Number(this.actor.system.battlefield?.highEnvironment) || 0) > 0);
    // Mimicry of Bestial Movement (3): anywhere, once a Round of its own - the one whose movement may end beside an Opponent.
    const pseudo = slots["movement.pseudoInstant"] === true;
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    const flag = [burrow ? "burrowMoveRound" : "", swim ? "swimMoveRound" : "", pseudo ? "pseudoMoveRound" : ""].filter(Boolean)
      .find(each => this.actor.getFlag("dbu-ttrpg", each) !== round);
    if (!burrow && !swim && !pseudo) return ui.notifications.warn(`${this.actor.name} is neither in Cover nor Underwater.`);
    if (!flag) return ui.notifications.warn(`${this.actor.name}: already used as an Instant this Combat Round.`);
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant", ...((flag === "pseudoMoveRound") ? { pseudoInstant: true } : {}) })) return;
    return this.actor.setFlag("dbu-ttrpg", flag, round);
  }

  static async _onGlassInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || (this.actor.system.effects?.slots?.["movement.glassInstant"] !== true)) return;
    if (game.combat?.started && (game.combat.combatant?.actor?.uuid !== this.actor.uuid)) {
      return ui.notifications.warn(`${this.actor.name}: only during your turn.`);
    }
    if (!(this.actor.system.battlefield?.squareQualities ?? []).includes("glass")) {
      return ui.notifications.warn(`${this.actor.name} is not on a Square with Glass.`);
    }
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if (this.actor.getFlag("dbu-ttrpg", "glassMoveRound") === round) {
      return ui.notifications.warn(`${this.actor.name}: already used as an Instant this Combat Round.`);
    }
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" })) return;
    return this.actor.setFlag("dbu-ttrpg", "glassMoveRound", round);
  }

  /** Desperate Distraction (2): the Dirty Trick as an Instant Maneuver below Injured, once a Round. */
  static async _onDesperateInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || (this.actor.system.effects?.slots?.["dirtyTrick.desperateInstant"] !== true)) return;
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if (this.actor.getFlag("dbu-ttrpg", "desperateInstantRound") === round) {
      return ui.notifications.warn(`${this.actor.name}: already used as an Instant this Combat Round.`);
    }
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" })) return;
    return this.actor.setFlag("dbu-ttrpg", "desperateInstantRound", round);
  }

  /** Desperate Support (1): Defeated, the Empower or one of its third effect's as an Instant Maneuver, once an Encounter. */
  static async _onDesperateSupport() {
    const { desperateDefeated } = await import("../chat.mjs");
    return desperateDefeated(this.actor);
  }

  /** Frequent Flyer (1): the Soar as an Instant Maneuver, once a Round. */
  static async _onSoarInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || (this.actor.system.effects?.slots?.["soar.asInstant"] !== true)) return;
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if (this.actor.getFlag("dbu-ttrpg", "soarInstantRound") === round) {
      return ui.notifications.warn(`${this.actor.name}: already used as an Instant this Combat Round.`);
    }
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" })) return;
    return this.actor.setFlag("dbu-ttrpg", "soarInstantRound", round);
  }

  /** A Maneuver an effect lets be used as an Instant Maneuver once a Combat Round (`instantRound.<id>`) - Relax to Recover (2)'s Revert. */
  static async _onRoundInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const id = item?.flags?.["dbu-ttrpg"]?.sourceId ?? "";
    if (!item || (this.actor.system.effects?.slots?.[`instantRound.${id}`] !== true)) return;
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    const used = this.actor.getFlag("dbu-ttrpg", "instantRound") ?? {};
    if (used[id] === round) return ui.notifications.warn(`${this.actor.name}: ${item.name} already used as an Instant this Combat Round.`);
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" })) return;
    return this.actor.setFlag("dbu-ttrpg", "instantRound", { ...used, [id]: round });
  }

  /** Manage's As Instant: this Maneuver or Unique Ability made as an Instant Maneuver, its Action Cost less the box's paid. */
  static async _onUseAsInstant(event, target) {
    return useAsInstant(this.actor, target.dataset.itemId);
  }

  /** Marvelous Magic (4)'s button: its mode on or off - not again in a Combat Round it was used in. */
  static async _onMarvelousMagic() {
    const mode = marvelousMode(this.actor);
    if (!mode.open || !this.isEditable) return;
    if (!mode.on && mode.used) return ui.notifications.warn(`${this.actor.name}: ${mode.name} used already this Combat Round.`);
    return this.actor.setFlag("dbu-ttrpg", MARVELOUS_MODE, { on: !mode.on });
  }

  /** Marvelous Magic (4): a Magical Unique Ability, a Standard Maneuver of 1 Action, as an Instant Maneuver, once a Round - the mode off after. */
  static async _onMarvelousUse(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    const mode = marvelousMode(this.actor);
    if (!item || !mode.on) return;
    if (mode.used) return ui.notifications.warn(`${this.actor.name}: a ${mode.what} as an Instant already this Combat Round.`);
    // Marvelous Magic's use for a Magical one, while it is there; else the one of any type.
    const { uniqueTypeOf } = await import("../unique.mjs");
    const own = mode.magicalLeft && (uniqueTypeOf(item.system.unique) === "magical");
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" })) return;
    return this.actor.update({ [`flags.dbu-ttrpg.${own ? "magicalInstantRound" : "anyInstantRound"}`]: mode.round, [`flags.dbu-ttrpg.${MARVELOUS_MODE}.on`]: false });
  }

  /** Heran Genes (2): the Power Up as an Instant Maneuver, Injured or Critical, once a Round. */
  static async _onHeranInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || (this.actor.system.effects?.slots?.["heranGenes.powerInstant"] !== true)) return;
    if (!["injured", "critical"].includes(effectThreshold(this.actor))) {
      return ui.notifications.warn(`${this.actor.name}: Heran Genes - only below the Injured Health Threshold.`);
    }
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if (this.actor.getFlag("dbu-ttrpg", "heranInstantRound") === round) {
      return ui.notifications.warn(`${this.actor.name}: already used as an Instant this Combat Round.`);
    }
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" })) return;
    return this.actor.setFlag("dbu-ttrpg", "heranInstantRound", round);
  }

  /** Acrobat Star (1): the Flip as an Instant Maneuver - its own 1/Round the only limit. */
  static async _onFlipInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || (this.actor.system.effects?.slots?.["flip.asInstant"] !== true)) return;
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    return useManeuver(this.actor, { ...definitionOf(item), type: "instant" });
  }

  /** Thief (3): one of the Thief Maneuvers as an Instant Maneuver, once a Round. */
  static async _onThiefInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || (this.actor.system.effects?.slots?.["thief.instant"] !== true)) return;
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if (this.actor.getFlag("dbu-ttrpg", "thiefInstantRound") === round) {
      return ui.notifications.warn(`${this.actor.name}: a Thief Maneuver as an Instant already this Combat Round.`);
    }
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" })) return;
    return this.actor.setFlag("dbu-ttrpg", "thiefInstantRound", round);
  }

  /**
   * Hate Empowerment (4): "You may spend 2 Revenge Points to make a Basic Attack Maneuver as an Instant Maneuver. If you do,
   * you must target your Inferior with this Attacking Maneuver." Once a Round; at this Round's Inferior, the 2 spent once
   * it is made.
   */
  static async _onHateInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || (this.actor.system.effects?.slots?.["hate.instant"] !== true)) return;
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if (this.actor.getFlag("dbu-ttrpg", "hateInstantRound") === round) {
      return ui.notifications.warn(`${this.actor.name}: already used as an Instant this Combat Round.`);
    }
    if ((Number(this.actor.system.resources?.revengepoints?.stacks) || 0) < 2) {
      return ui.notifications.warn(`${this.actor.name} needs 2 Revenge Points for this.`);
    }
    const inferior = this.actor.getFlag("dbu-ttrpg", "inferior");
    const at = (inferior?.uuid && (inferior.round === round)) ? fromUuidSync(inferior.uuid) : null;
    if (!at) return ui.notifications.warn(`${this.actor.name} has no Inferior this Combat Round.`);
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" }, { targetUuid: at.uuid })) return;
    const { spendRevenge } = await import("../chat.mjs");
    await spendRevenge(this.actor, 2);
    return this.actor.setFlag("dbu-ttrpg", "hateInstantRound", round);
  }

  static async _onSignatureInstant(event, target) {
    const item = this.actor.items.get(target.dataset.itemId);
    if (!item || (this.actor.system.effects?.slots?.["signature.asInstant"] !== true)) return;
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if (this.actor.getFlag("dbu-ttrpg", "signatureInstantRound") === round) {
      return ui.notifications.warn(`${this.actor.name}: already used as an Instant this Combat Round.`);
    }
    const { freeStacks, stacksTaken } = await import("../effects/conditions.mjs");
    if (freeStacks(this.actor, "overwhelm") < 2) return ui.notifications.warn(`${this.actor.name} needs 2 stacks of Overwhelm for this.`);
    const { useManeuver, definitionOf } = await import("../use-maneuver.mjs");
    if (!await useManeuver(this.actor, { ...definitionOf(item), type: "instant" })) return;
    const { replaceObject } = await import("../conditions.mjs");
    return this.actor.update({ "system.resources": replaceObject(stacksTaken(this.actor, "overwhelm", 2)), "flags.dbu-ttrpg.signatureInstantRound": round });
  }

  static async _onUseManeuver(event, target) {
    // The same call the hotbar macro makes, so the two cannot drift apart.
    return useOwnedManeuver(this.actor, target.dataset.itemId ?? target.dataset.maneuver);
  }

  /**
   * Roll the Base Die plus a bonus and post it to chat.
   *
   * Whether a check crits or botches depends on the Base Die's own result, so neither
   * can be part of the formula. The roll is therefore posted as-is: a Botch reports
   * its adjusted total in the flavor, and a critical is flagged for the chat hook,
   * which offers the extra die as a button on the message (see chat.mjs).
   */
  async #rollCheck({ parts = [], flavor, criticalDice, skillRoll = false, urgent = false,
                    criticalTarget = null, difficulty = "", naturalAdd = 0, settles = null, target = null, minimumNatural = 0,
                    twice = false }) {
    // The Difficulty this Check is measured against, where it has one. Resolved once here
    // rather than looked up in each of the three branches below, all of which say whether
    // it was met - a willing failure that totals 0 has still missed a Target Number, and
    // saying nothing there would read as though the Difficulty had been forgotten.
    const against = target ?? DBUCharacterData.DIFFICULTIES[difficulty] ?? null;
    // Same rule as a Combat Roll: penalties cancel bonuses but never take a roll below
    // what the dice said - and what the floor hands back is shown rather than left for
    // the reader to discover by failing to add the column up.
    const netted = parts.reduce((sum, part) => sum + part.value, 0);
    const bonus = Math.max(0, netted);

    // Neither a Skill roll nor an Attribute Check is a Combat Roll, so only a Skill
    // roll loses the flat 2; everything else loses 2(bT).
    const botchPenalty = skillRoll
      ? (this.actor.system.botch?.skill ?? DBUCharacterData.BOTCH_PENALTY)
      : (this.actor.system.botch?.penalty ?? DBUCharacterData.BOTCH_PENALTY);
    // The Critical Target this roll is measured against, where it has one of its own:
    // a racial Saving Throw crits a point more easily, which is worked out per Saving
    // Throw and had nowhere to be read. Null means the character's own.
    const { roll, natural, naturalShift, botch, critical } =
      await evaluateCheck(this.actor, bonus, "", null, { criticalTarget, naturalAdd, twice,
        // Practiced (1): a Skill Check's least Natural Result.
        minimumNatural: skillRoll ? Math.max(minimumNatural, skillMinimum(this.actor)) : minimumNatural });
    // The die counts in the total at its moved value, as a Combat Roll's does: moving the
    // Natural Result moves the sum it sits in.
    const rolledTotal = roll.total + naturalShift;

    const speaker = ChatMessage.getSpeaker({ actor: this.actor });

    // The rows every other roll in the system is read as. A Skill Check used to show
    // Foundry's own dice tooltip and nothing about where the bonus came from, or - on a
    // Botch - a hand-built sentence quoting the raw formula. Same builders, same table.
    const rows = () => {
      const [base, ...extras] = roll.dice ?? [];
      const lines = [baseDieLine(base?.expression ?? DBUCharacterData.BASE_DIE,
        { rolled: natural - naturalShift, natural })];
      const dice = extraDiceLine(extras, "Extra dice");
      if (dice) lines.push(dice);
      for (const part of parts) if (part.value) lines.push(partLine(part));
      const held = floorLine(bonus - netted, bonus,
        "Penalties took the bonuses to nothing, and stop there");
      if (held) lines.push(held);
      return lines;
    };

    // What Karmic Chance needs to roll this again: the Base Die it got, what the roll
    // came to before that die's consequences, and which Botch penalty this kind of
    // roll uses. Carried on the message because the card outlives this call.
    const rerollable = {
      actorUuid: this.actor.uuid,
      natural,
      beforeOutcome: rolledTotal,
      criticalDice,
      botchPenalty,
      flavor,
      // So Karmic Chance moves the new die as this one was moved.
      rules: { naturalAdd },
      // What a rule settled by this Check, judged again if its Critical Die or a Karmic Chance changes it.
      ...(settles ? { settles } : {})
    };

    // A willing failure applies to any roll at all, this one included. It is decided
    // before the dice are read, so the total is 0 however they landed and neither a
    // Botch nor a critical is worked out - there is nothing left for either to change.
    // An Urgent roll cannot be thrown, and neither can one an effect is forcing. The
    // flag stays armed for whatever roll comes next that does allow it.
    if (this.actor.system.willingFailure && !whyNotWilling(this.actor, { urgent })) {
      await this.actor.update({ "system.willingFailure": false });
      await ChatMessage.create({
        speaker,
        flavor: `${flavor} — Willing failure`,
        rolls: [roll],
        content: checkCard({
          lines: [...rows(), noteLine("Willing failure - the total is 0"),
                  difficultyLine(0, against)].filter(Boolean),
          total: 0,
          outcome: "willing",
          owner: this.actor.uuid
        })
        // No `check` flag: a willing failure is a deliberate zero, and rerolling the
        // die it ignored would change nothing. The card marks its own owner, which is
        // all the hiding needs.
      });
      return;
    }

    if (botch) {
      // The penalty is certain, so the adjusted total is shown right away rather than
      // leaving the reader to subtract it from the card's number.
      // Floored at zero, as every other value is: the penalty cancels what the roll
      // came to rather than pushing it below nothing.
      const botched = Math.max(0, rolledTotal - botchPenalty);
      const lines = [
        ...rows(),
        // A Skill roll loses a flat 2; everything else loses 2(bT).
        partLine({
          label: "Botch",
          written: skillRoll ? "-2" : "-2(bT)",
          value: -botchPenalty,
          rank: "botch"
        }),
        // The Base Die's doing, like the Botch above it: a Karmic Chance that replaces
        // the die takes both rows with it.
        fromOutcome(floorLine(botched - (rolledTotal - botchPenalty), botched,
          "A Botch takes what it takes, and stops at nothing")),
        difficultyLine(botched, against)
      ].filter(Boolean);

      await ChatMessage.create({
        speaker,
        flavor: `${flavor} — Botch`,
        rolls: [roll],
        content: checkCard({ lines, total: botched, outcome: "botch", owner: this.actor.uuid }),
        flags: {
          "dbu-ttrpg": {
            check: { ...rerollable, total: botched, outcome: "botch", lines, against }
          }
        }
      });
      return botched;
    }

    // Posted as our own card rather than Foundry's, so a Skill Check is read the same
    // way as everything else. The Roll rides along on the message, which is what the
    // Critical Die button reaches for and what lets Foundry animate the dice.
    const lines = [...rows(), difficultyLine(rolledTotal, against)].filter(Boolean);
    await ChatMessage.create({
      speaker,
      flavor: critical ? `${flavor} — Critical` : flavor,
      rolls: [roll],
      content: checkCard({
        lines,
        total: rolledTotal,
        outcome: critical ? "critical" : "",
        owner: this.actor.uuid
      }),
      // Picked up by the chat hook, which offers the extra die as a button, and the
      // Karmic Chance button beside it.
      flags: {
        "dbu-ttrpg": {
          criticalPending: critical,
          criticalDice,
          check: {
            ...rerollable, total: rolledTotal, outcome: critical ? "critical" : "", lines,
            // Carried so the Critical Die's card can judge again: the extra die is exactly
            // the thing that can take a Check over a Target Number it had missed.
            against
          }
        }
      }
    });

    // What the Check came to. Every caller until now threw it away, and the Survival Check
    // an Unbreathable Environment asks for is the first that needs it: the Dice Score is
    // what buys the stacks of Held Breath.
    //
    // The Critical Die is a button on the card rather than part of this total, so what
    // comes back is the Check as it stands - which is what a Difficulty is read against
    // everywhere else too.
    return rolledTotal;
  }

  /**
   * Handle clicking a Skill name: confirm, then roll the Base Die plus the Skill
   * Bonus. A Required Skill with no Ranks cannot be rolled at all - the template does
   * not make those clickable, and this refuses them as well.
   */
  /**
   * Throw an Attacking Maneuver at a Feature rather than at a Character.
   *
   * The same door every other use goes through, with one thing turned off: the refusal
   * for having no target. Everything else is the Maneuver's own - the Actions, the Ki, the
   * Profile, the Ki Wager, the Energy Charges, the usage limit and the Instant rule - and
   * what changes is only what comes out the far end, because the entry settles the Strike
   * and the Wound before either would be rolled.
   */
  static async _onAttackFeature(event, target) {
    return useOwnedManeuver(this.actor, target.dataset.itemId, { atFeature: true });
  }

  /**
   * Say that this character hit something.
   *
   * The same window the Knockback's card opens, without the card. Nothing doubles or
   * halves it here: a Launching Profile and a Sudden Stop are things a Clash knows about,
   * and this door exists for the collisions no Clash saw.
   */
  static async _onTakeCollision() {
    const { takeCollisionDamage } = await import("../chat.mjs");
    return takeCollisionDamage(this.actor);
  }

  /** Behind a Feature on the map: Cover on, its Hardness Rank the one it is made of. Whether it is between them and the attacker is theirs. */
  static async _onCoverFeature(event, target) {
    const feature = fromUuidSync(target.dataset.uuid ?? "", { strict: false });
    if (!feature?.actor) return;
    return this.actor.update({ "system.battlefield.cover.active": true,
      "system.battlefield.cover.rank": Number(feature.actor.system.hardnessRank) || 0, "system.battlefield.cover.featureUuid": feature.uuid });
  }

  /**
   * The Survival Check made on entering an Unbreathable Environment.
   *
   * An ordinary Skill Check - the same roll, the same card, the same Karmic Chance - with
   * what it buys worked out from the total afterwards. Rolled here rather than from a chat
   * card because a Skill Check is the sheet's to make, and a second one built beside it
   * would be a second set of rows that could disagree with these.
   */
  static async _onHoldBreath() {
    const skill = this.actor.system.skills.survival;
    if (!skill || !isUnbreathable(this.actor)) return;

    // Marked before it is rolled. "Upon entering" is once, and a button still sitting
    // there after a bad roll is an invitation to make it twice.
    await this.actor.update({ "system.battlefield.breathRolled": true });

    const total = await this.#rollCheck({
      parts: [{ label: skill.label, value: skill.bonus }],
      flavor: `${skill.label} Check - holding your breath`,
      criticalDice: this.actor.system.dice.critical.formula,
      skillRoll: true
    });

    // A willing failure and a refusal both come back as nothing rolled. Neither is a
    // Dice Score, and neither buys any breath.
    const held = (typeof total === "number") ? difficultiesMet(total) : 0;
    await this.actor.update({ "system.battlefield.heldBreath": held });
    await settleBreath(this.actor);

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="dbu-settled-note">${Handlebars.escapeExpression(
        held
          ? `${this.actor.name} holds their breath - ${held} stack${held === 1 ? "" : "s"}`
            + " of Held Breath."
          : `${this.actor.name} could not take a breath in time.`)}</div>`
    });

    return held;
  }

  /**
   * Tick an Environmental Quality for the Square this character is standing in.
   *
   * Only the ones the player put there. An Environment's own come with the ground and are
   * drawn disabled - taking one off would be standing somewhere else.
   */
  static async _onToggleQuality(event, target) {
    const id = target.dataset.quality;
    const held = this.actor.system.battlefield.qualities ?? [];
    const next = held.includes(id)
      ? held.filter(quality => quality !== id)
      : [...held, id];

    return this.actor.update({ "system.battlefield.qualities": next });
  }

  /** A zone on the map taken off by whoever opened it, or the GM. */
  static async _onCloseZone(event, target) {
    return closeZone(target.dataset.uuid);
  }

  /**
   * A Skill Check a rule rolls rather than the Skills list, from its window, judged against the Difficulty given. What
   * it came to - null for a willing failure, or a Required Skill with no Ranks; "closed" when the window was closed
   * without rolling, which leaves the card a Roll button of its own (chat.mjs cardRoll).
   */
  async rollSkillAgainst(key, difficulty, { minus = 0, minusLabel = "", settles = null } = {}) {
    const skill = this.actor.system.skills?.[key];
    if (!skill) return null;
    if (skill.untrained) {
      ui.notifications.warn(`${skill.label} is a Required Skill and cannot be rolled without at least one Rank.`);
      return null;
    }
    const name = skill.specialization ? `${skill.label} (${skill.specialization})` : skill.label;
    const against = DBUCharacterData.DIFFICULTIES[difficulty];
    const ready = await prepareRoll(this.actor, [], `${name} Check`,
      against ? `${Handlebars.escapeExpression(against.label)} (${against.tn})` : "", { formula: {
        base: DBUCharacterData.BASE_DIE, parts: [
          { label: name, value: skill.roll, workings: skillWorkingsTable(this.actor.system, key) },
          ...(minus ? [{ label: minusLabel, value: -minus }] : [])
        ] } });
    if (!ready) return "closed";
    const total = await this.#rollCheck({
      // The Skill as the sheet shows it, one row, and over it only what this Check brought (the user's).
      parts: [
        { label: `${name} (sheet)`, value: skill.roll },
        ...(minus ? [{ label: minusLabel, value: -minus }] : [])
      ],
      flavor: `${name} Check`,
      criticalDice: DBUCharacterData.SKILL_CRITICAL_DIE,
      skillRoll: true,
      criticalTarget: skillCriticalTarget(this.actor, key),
      difficulty,
      naturalAdd: skillNatural(this.actor, key, []),
      settles
    });
    return (typeof total === "number") ? total : null;
  }

  /**
   * A Saving Throw a rule rolls - the Ultra Divine Water's - against a DC of its own, from its window. What it came
   * to, null for a willing failure, or "closed" when the window was closed without rolling.
   */
  async rollSaveAgainst(key, dc, { settles = null } = {}) {
    const save = this.actor.system.savingThrows?.[key];
    if (!save) return null;
    const ready = await prepareRoll(this.actor, [], `${save.label} Saving Throw`, `DC ${dc}`, { formula: {
      base: DBUCharacterData.BASE_DIE,
      parts: [{ label: save.label, value: save.value, workings: workingsTable(this.actor.system, `save.${key}`) }] } });
    if (!ready) return "closed";
    const total = await this.#rollCheck({
      parts: [{ label: save.label, value: save.value }],
      flavor: `${save.label} Saving Throw`,
      criticalDice: this.actor.system.dice.critical.formula,
      criticalTarget: save.criticalTarget,
      naturalAdd: Number(this.actor.system.saveNatural) || 0,
      target: { label: "DC", tn: dc },
      settles
    });
    return (typeof total === "number") ? total : null;
  }

  static async _onSkillRoll(event, target) {
    const skill = this.actor.system.skills[target.dataset.skill];
    if (!skill) return;

    if (skill.untrained) {
      ui.notifications.warn(
        `${skill.label} is a Required Skill and cannot be rolled without at least one Rank.`
      );
      return;
    }

    const name = skill.specialization ? `${skill.label} (${skill.specialization})` : skill.label;
    const { BASE_DIE } = DBUCharacterData;
    // What is rolled, which is the Skill Bonus with everything that applies only to
    // rolling it. The two are separate because a bonus to Stealth Rolls is not a
    // higher Stealth Bonus - it does not raise the number on the sheet, and it is not
    // what another Skill is compared to.
    const total = skill.roll;
    const bonus = total >= 0 ? `+${total}` : String(total);

    // The confirmation and the roll window are the same dialog: asking twice for one
    // roll would be a click for nothing.
    // The specialisation is free text typed by the player, so it must be escaped.
    // "A Skill Check is how you use your Skills, both in combat and out... against an
    // Opponent in the form of a Clash or against a set Difficulty Category." The Clash is
    // opened by whatever rule calls for one; this is the other half, and it is the only
    // roll in the system that is offered a Target Number.
    // Silk Production (4): "If you would make a Craft (Apparel) or Medicine Skill Check, you may spend 2(bT) Ki Points to increase the
    // Dice Score of that Skill Check by 2."
    const silkCost = 2 * Math.max(1, Number(this.actor.system.baseTierOfPower) || 1);
    const silk = ["craftApparel", "medicine"].includes(target.dataset.skill)
      && (this.actor.system.effects?.slots?.["silk.craft"] === true) && ((Number(this.actor.system.ki?.value) || 0) >= silkCost);
    const ready = await prepareRoll(this.actor, [], `${name} Check`, "", {
      difficulties: true, senses: sensesAsked(this.actor, target.dataset.skill),
      boxes: silk ? [{ name: "silk", label: `Silk Production: ${silkCost} Ki, +2`, tip: "Its Ki spent as you roll." }] : [],
      formula: { base: BASE_DIE, parts: [
        { label: name, value: total, workings: skillWorkingsTable(this.actor.system, target.dataset.skill) }
      ] }
    });
    if (!ready) return;

    // Crafting's Auto-Succeed: at 4 Ranks in Craft a Check at Qualified or less needs no roll - at 5,
    // Expert or less. Said on a card rather than rolled.
    if (String(target.dataset.skill).startsWith("craft")) {
      const { craftAutoSucceeds } = await import("../adventure.mjs");
      if (craftAutoSucceeds(skill.ranks, ready.difficulty)) {
        const dc = DBUCharacterData.DIFFICULTIES[ready.difficulty];
        return ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: `<p>${Handlebars.escapeExpression(this.actor.name)} automatically succeeds at the `
            + `${Handlebars.escapeExpression(name)} Check at the ${dc?.label ?? ready.difficulty} Difficulty `
            + `(${skill.ranks} Skill Ranks in ${Handlebars.escapeExpression(skill.label)}).</p>`
        });
      }
    }

    const silkTaken = silk && (ready.boxes ?? []).includes("silk");
    if (silkTaken) await this.actor.update({ "system.ki.value": Math.max(0, (Number(this.actor.system.ki?.value) || 0) - silkCost) });

    // A Skill's critical die is a flat 1d4: it does not grow with Tier of Power.
    // The Skill as the sheet shows it, one row - its Bonus and every effect on it already in it - and over it only what this
    // Check brought (the user's: raising the Check or the Bonus come to the same thing).
    return this.#rollCheck({
      parts: [
        { label: `${name} (sheet)`, value: skill.roll },
        ...(silkTaken ? [{ label: "Silk Production", value: 2 }] : [])
      ],
      flavor: `${name} Check`,
      criticalDice: DBUCharacterData.SKILL_CRITICAL_DIE,
      skillRoll: true,
      criticalTarget: skillCriticalTarget(this.actor, target.dataset.skill),
      difficulty: ready.difficulty,
      // What moves the Natural Result: the Skill's own, and each sense the Check relies on.
      naturalAdd: skillNatural(this.actor, target.dataset.skill, ready.senses ?? [])
    });
  }

  /**
   * Handle clicking the portrait to pick a new image. ApplicationV1's declarative
   * `data-edit="img"` handling does not exist in ApplicationV2, so the FilePicker
   * has to be opened explicitly from a registered action.
   */
  static async _onEditImage(event, target) {
    if (!this.isEditable) return;
    const attr = target.dataset.edit;
    const current = foundry.utils.getProperty(this.document, attr);
    const defaultArtwork = this.document.constructor.getDefaultArtwork?.(this.document.toObject()) ?? {};
    const picker = new foundry.applications.apps.FilePicker.implementation({
      current,
      type: "image",
      redirectToRoot: defaultArtwork.img ? [defaultArtwork.img] : [],
      callback: path => this.document.update({ [attr]: path }),
      top: this.position.top + 40,
      left: this.position.left + 10
    });
    return picker.browse();
  }

  /**
   * Handle clicking a tab nav link. We manage tab switching entirely ourselves
   * (instead of relying on Foundry's core tab-navigation template/behavior)
   * for reliable, predictable behavior across Foundry versions.
   */
  static _onChangeTab(event, target) {
    const tab = target.dataset.tab;
    const group = target.dataset.group;
    this.tabGroups[group] = tab;
    this.changeTab(tab, group, { event, navElement: target, force: true });
  }
}
