/**
 * Whether an effect applies right now.
 *
 * The one behaviour worth naming: this **fails closed**. The old `conditionHolds` ended
 * its switch with a warning and `return true`, so a condition the system did not
 * understand was treated as met - a typo made a gated effect apply unconditionally,
 * which is the worst way for it to be wrong. Anything unrecognised here is false, and
 * it is reported.
 */

import { areAllies, areOpponents, besideAnAlly, isFocusOf, masterOf, opponentsOnScene, withinSquares } from "../allies.mjs";
import { alliesNear, withinAreaOfRule, SPHERE_RADIUS } from "../guidance.mjs";
import { resolveAmount, stacksCounted, useConditionEvaluator } from "./amounts.mjs";
import { lightLevelOf } from "../light.mjs";
import { isCharacter } from "../actor-types.mjs";
import { longRangeBetween, traitAside, transformationQuestion, useTransformationQuestion } from "../aside.mjs";
import { compile } from "./parser.mjs";
import { customBuffBasicIsSignature, customBuffMarked, customBuffThresholdFor } from "../custom-buffs.mjs";

/** Whether a key is a published Combat Condition - set by traits.mjs at load, to keep the import one way. */
let isCombatCondition = () => false;
export function useCombatConditionCheck(fn) {
  isCombatCondition = fn;
}

/** The Trait files by id - set by traits.mjs at load, the same way: what the Light Level reads (lightNormalOrHigher). */
let traitLookup = null;
export function useTraitLookup(fn) {
  traitLookup = fn;
}

/** Every Battle Weather's Connected Profile - set by traits.mjs at load, the same way (weatherConnected). */
let weatherProfiles = () => [];
export function useWeatherProfiles(fn) {
  weatherProfiles = fn;
}

/** The most of a Resource a character may hold, nothing for no ceiling - set by traits.mjs at load, the same way. */
let resourceCeilingOf = () => 0;
export function useResourceCeiling(fn) {
  resourceCeilingOf = fn;
}

/**
 * Questions an effect can ask that are not arithmetic.
 *
 * Each takes the scope and whatever arguments the condition carried. Adding one is a
 * row here; nothing else changes.
 */
/**
 * Whether another is an Opponent of theirs - not an Ally (allies.mjs) - and not at Long Range: fewer than 9 Squares,
 * measured on the map; unmeasurable, near.
 */
/**
 * Every other Character in the Combat Encounter - its Combatants, once one has begun; none outside one - one actor each, Defeated or
 * not; a Vehicle is no Character (desperateBattle, allyDefeated).
 */
function encounterOthers(self) {
  const combat = globalThis.game?.combat;
  if (!combat?.started) return [];
  const actors = Array.from(combat.combatants ?? []).map(entry => entry.actor);
  return [...new Map(actors.filter(actor => actor && isCharacter(actor) && (actor.uuid !== self.uuid)).map(actor => [actor.uuid, actor])).values()];
}

function opponentNear(self, other) {
  if (!self || !other || (self.uuid === other.uuid)) return false;
  if (!self.getActiveTokens?.(false, true)?.[0] || !areOpponents(self, other)) return false;
  // As every "at Long Range" is read: their Size, what moves it, Second Sight (maneuvers.mjs atLongRange).
  return !longRangeBetween(self, other);
}

/**
 * Initiative Advantage - Improved Initiative's: "If your Initiative Value is higher than that of all Opponents". Read off the
 * Combat's Combatants; every Opponent's rolled and lower, and at least one of them.
 */
export function initiativeAdvantageOf(actor) {
  return initiativeAgainstAll(actor, (theirs, own) => theirs < own);
}

/** Patient Fighter (2)'s: "If your Initiative Value is lower than all of your Opponents". */
export function initiativeBehindOf(actor) {
  return initiativeAgainstAll(actor, (theirs, own) => theirs > own);
}

/** Every Opponent in the Combat rolled, and each of their Initiative Values as `holds` says against yours - at least one. */
function initiativeAgainstAll(actor, holds) {
  const combat = globalThis.game?.combat;
  const own = combat?.combatants?.find(entry => entry.actor?.uuid === actor?.uuid);
  if (!own || !Number.isFinite(own.initiative)) return false;
  // A Defeated one's "turn in the Initiative Order is skipped and ultimately ignored for calculating Initiative Advantage".
  if (actor?.system?.defeated) return false;
  const opponents = Array.from(combat.combatants ?? []).filter(entry => (entry.id !== own.id) && areOpponents(entry.actor, actor)
    && !entry.actor?.system?.defeated);
  return (opponents.length > 0) && opponents.every(entry => Number.isFinite(entry.initiative) && holds(entry.initiative, own.initiative));
}

/** Two Weapons wielded or more of one Weapon Category - its Category as it stands (gear.mjs activeForm). */
export function twinWielded(items) {
  const counts = new Map();
  for (const item of items ?? []) {
    const crafted = item?.system?.crafted;
    if ((item?.type !== "gear") || (crafted?.kind !== "weapon") || !item.system?.equipped || crafted.destroyed) continue;
    const category = crafted.activeCategory || crafted.category || "";
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts.values()].some(count => count >= 2);
}

/**
 * Synchronized Combatants (1): "Choose a Character. If that Character has also chosen you through this effect, that Character
 * is your Partner." The world's Actor, or null.
 */
export function partnerOf(actor) {
  // Power of Friendship (3): "This Fusion is its own Partner."
  if (actor?.system?.effects?.slots?.["fusion.ownPartner"] === true) return actor;
  return mutualChoice(actor, "synchronized-combatants");
}

/**
 * Power of the Weak (4)'s Bonded Ally, as { uuid, name } - or, with Twinned Spirits (1), "You are always Bonded to your Partner, but
 * you cannot become Bonded with any other Character": the Partner, or none.
 */
export function bondOf(actor) {
  if (actor?.system?.effects?.slots?.["twinned.partner"] === true) {
    const partner = partnerOf(actor);
    return partner ? { uuid: partner.uuid, name: partner.name } : null;
  }
  return actor?.getFlag?.("dbu-ttrpg", "bonded") ?? null;
}

/** Chosen Rival (1): "If that Character has also chosen you through this effect, that Character is your Rival." */
export function rivalOf(actor) {
  // The Mightiest Fusion (3): "This Fusion is its own Rival".
  if (actor?.system?.effects?.slots?.["fusion.ownRival"] === true) return actor;
  return mutualChoice(actor, "chosen-rival");
}

/** The Character this one chose through a Talent's `choose: character`, where they chose this one through it too. */
function mutualChoice(actor, sourceId) {
  const chosenBy = who => (Array.from(who?.items ?? []).find(item => item.flags?.["dbu-ttrpg"]?.sourceId === sourceId)
    ?.system?.chosen ?? []).find(entry => entry.key === sourceId)?.value ?? "";
  const id = chosenBy(actor);
  if (!actor || !id || (id === actor.id)) return null;
  const other = globalThis.game?.actors?.get?.(id) ?? null;
  return (other && (chosenBy(other) === actor.id)) ? other : null;
}

/** Chosen Rival: your Rival's side against yours, by their tokens on the scene - "opponent", "ally", or "" where not there. */
function rivalSide(self) {
  const rival = rivalOf(self);
  const mine = self?.getActiveTokens?.(false, true)?.[0];
  const theirs = rival ? (globalThis.canvas?.tokens?.placeables ?? []).find(token => token.actor?.id === rival.id)?.document : null;
  if (!mine || !theirs) return "";
  return areAllies(self, rival) ? "ally" : "opponent";
}

/** Chosen Rival (4): "your Rival is your only non-Defeated Ally" - the one Ally on the scene still standing. */
function rivalOnlyAlly(self) {
  const rival = rivalOf(self);
  if (!rival || !self) return false;
  const standing = [...new Map((globalThis.canvas?.tokens?.placeables ?? [])
    .filter(token => token.actor && areAllies(token.actor, self) && (token.actor.uuid !== self.uuid) && !token.actor.system?.defeated)
    .map(token => [token.actor.uuid, token.actor])).values()];
  return (standing.length === 1) && (standing[0].id === rival.id);
}

/** Synchronized Combatants (2): on a Square adjacent to your Partner, and your Partner your Ally - their tokens, side by side. */
function besidePartner(self) {
  return besideChosen(self, partnerOf(self), { ally: true });
}

/** Fusion of Ki (4): "While you and your Linked Character are on adjacent Squares" - their tokens, side by side. */
function besideKiLink(self) {
  const link = self?.getFlag?.("dbu-ttrpg", "fusionOfKi");
  const other = link?.uuid ? (globalThis.fromUuidSync?.(link.uuid) ?? null) : null;
  return besideChosen(self, other);
}

/** Two tokens on Squares adjacent - one an Ally of the other, where asked. */
function besideChosen(self, other, { ally = false } = {}) {
  const mine = self?.getActiveTokens?.(false, true)?.[0];
  const theirs = other ? (globalThis.canvas?.tokens?.placeables ?? []).find(token => token.actor?.id === other.id)?.document : null;
  const grid = globalThis.canvas?.grid?.size;
  if (!mine || !theirs || !grid || (mine.parent?.id !== theirs.parent?.id) || (ally && !areAllies(self, other))) return false;
  const gap = (p, q, pSize, qSize) => Math.max(0, Math.max(p - (q + qSize), q - (p + pSize)));
  const apart = Math.max(Math.ceil(gap(mine.x / grid, theirs.x / grid, mine.width ?? 1, theirs.width ?? 1)),
    Math.ceil(gap(mine.y / grid, theirs.y / grid, mine.height ?? 1, theirs.height ?? 1)));
  return apart === 0;
}

const PREDICATES = {
  /** Are you Defending against the attack currently being resolved. */
  defending: scope => Boolean(scope.context?.defending),

  /**
   * Is this roll part of an Attacking Maneuver *you* are making.
   *
   * Not the same question as "is an attack happening": a Dodge and a Parry are Combat
   * Rolls made during somebody else's Attacking Maneuver, and a rule about the rolls
   * "for Attacking Maneuvers" does not reach them. Compelled is the rule that cares -
   * it makes your own attacks Urgent, not your defence against one.
   */
  attackingManeuver: scope => Boolean(scope.context?.attackingManeuver),

  /**
   * Is a named Trait doing anything for this character at the moment.
   *
   * Written as a Trait's name because that is how the rulebook writes it ("while you
   * are not benefiting from Balanced Warrior"). The visited set matters: two Traits can
   * name each other, and without it that recurses forever.
   */
  benefiting: (scope, name) => {
    const key = String(name).toLowerCase();
    if (scope.visiting?.has(key)) {
      scope.errors?.push(`"${name}" refers back to an effect that refers to it; treating it as not benefiting.`);
      return false;
    }
    const visiting = new Set(scope.visiting ?? []);
    visiting.add(key);
    return Boolean(scope.benefitsFrom?.(name, { ...scope, visiting }));
  },

  /** Do you hold any of a Resource. */
  hasResource: (scope, name) => (scope.data?.resources?.[name]?.stacks ?? 0) > 0,

  /**
   * "If you already had access to the <X> Maneuver" (Majestic Grace's): a Special Maneuver opened by anything but the
   * effect asking - a Skill's Ranks.
   */
  accessElsewhere: (scope, id) => {
    const table = scope.data?.skillTable ?? scope.data?.constructor?.SKILLS ?? {};
    const needs = Number(scope.data?.constructor?.SKILL_MANEUVER_RANKS) || 2;
    return Object.entries(table).some(([key, skill]) => (skill.specialManeuver === String(id))
      && ((Number(scope.data?.skills?.[key]?.ranks) || 0) >= needs));
  },

  /** The Clash won was won with this Skill (Stealthy Trick's) - clash-win's context. */
  wonWithSkill: (scope, id) => (scope.context?.skill ?? "") === String(id),

  /** The Clash won one in which a Skill of yours was rolled, whichever - Skills of a Genius's. */
  wonWithAnySkill: scope => Boolean(scope.context?.skill),

  /** The Maneuver being declared is an Attacking Maneuver - Demonic Pressure's. */
  declaringAttack: scope => Boolean(scope.context?.maneuver?.attacking),

  /** Suffering from a Combat Condition - a published one, not a mark - besides the ones named (Earthling Resolve's). */
  conditionedBesides: (scope, ...names) => {
    const besides = names.map(name => String(name).toLowerCase());
    return Object.entries(scope.data?.conditions ?? {}).some(([key, stacks]) => ((Number(stacks) || 0) > 0)
      && !besides.includes(key) && isCombatCondition(key));
  },

  /** The Attacking Maneuver that hit was of the Glass Profile - its own or applied (Glass Shards') - hit-opponent's context. */
  glassAttack: scope => Boolean(scope.context?.glass),

  /** Their Square has that Environmental Quality - its Environment's, ticked, or an effect's (Body of Glass's Glass). */
  onSquare: (scope, name) => (scope.data?.battlefield?.squareQualities ?? []).includes(String(name).toLowerCase()),

  /** That Option chosen on one of their Racial Traits - Quick to Master's Way, for Eye of the Dragon (3). */
  optionChosen: (scope, id) => Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "racial")
    && (item.system?.chosen ?? []).some(entry => (entry.key === "option") && (entry.value === String(id)))),

  /** That Talent held, by its file's id - Tai Chi Expert's (1), read on Tai Chi Practitioner's (2). */
  hasTalent: (scope, id) => Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "talent")
    && (item.flags?.["dbu-ttrpg"]?.sourceId === String(id))),

  /** It is this character's own turn - or there are no turns, out of a Combat Encounter (Demonic Pressure's). */
  ownTurn: scope => !game.combat?.started || (game.combat?.combatant?.actor?.uuid === scope.data?.parent?.uuid),

  /** Knocked through or Defeated by an attack whose Strike was a Critical Result - Critical Point's. */
  byCriticalStrike: scope => Boolean(scope.context?.critical),

  /** The one knocked through was knocked by a Called Shot or an attack through the Exploit - Scarlet Spotter's. */
  knockedPinpoint: scope => Boolean(scope.context?.pinpoint),

  /** The Clash won was the one your Terrify Maneuver opened (Terrifying Pressure's) - clash-win's context. */
  wonTerrify: scope => Boolean(scope.context?.terrify),

  /** The Attacking Maneuver hit someone Oblivious of you, as it hit (Stealthy Trick's) - hit-opponent's context. */
  hitOblivious: scope => Boolean(scope.context?.oblivious),
  // An Opponent hit in the Healthy Health Threshold, and a Magic Attack - Baneful Black Magic (2)'s (chat.mjs answerHit).
  hitHealthy: scope => Boolean(scope.context?.healthy),
  hitMagic: scope => scope.context?.foundation === "magic",

  /** Are you in a named State. */
  inState: (scope, name) => Boolean(scope.data?.states?.[String(name).toLowerCase()]),

  /**
   * Are you in a named Battle Environment - "While in the Underwater Battle Environment" - by its file, with or without
   * "-environment" on the end. Not while you are above it in a High Environment: there it does not reach you.
   */
  inEnvironment: (scope, name) => {
    const battlefield = scope.data?.battlefield ?? {};
    if ((Number(battlefield.highEnvironment) || 0) > 0) return false;
    const here = String(battlefield.environment ?? "").toLowerCase();
    const wanted = String(name).trim().toLowerCase();
    return (here === wanted) || (here === `${wanted}-environment`);
  },

  /** Do you have a named Combat Condition. */
  // Or a mark a Custom Buff holds on by hand - Hyped, Rooted (custom-buffs.mjs).
  /** A Combat Condition had, its effects reaching them - not one ignored (registry.mjs conditionFelt). */
  suffersEffectsOf: (scope, name) => {
    const key = String(name?.value ?? name ?? "").toLowerCase();
    return (Boolean(scope.data?.conditions?.[key]) || customBuffMarked(scope.data, key)) && (transformationQuestion("conditionFelt", scope.data?.parent, key) !== false)
      && (transformationQuestion("ignoresCondition", scope.data?.parent, key) !== true);
  },

  hasCondition: (scope, name) => Boolean(scope.data?.conditions?.[String(name).toLowerCase()]) || customBuffMarked(scope.data, name),

  /**
   * Is the Item carrying this effect meant for whoever is wearing it - the Eyeglasses'
   * "If you're the Intended Character". Declared on the Item; false for anything that
   * declares nobody.
   */
  intendedForYou: scope => Boolean(scope.intended),

  /**
   * Is this character wielding a Weapon - Parrying Armor's "While you do not have a Weapon
   * equipped". Wielded is `equipped`; a broken one is as if it were not there.
   */
  adventuring: scope => Boolean(scope.data?.adventuring),

  wieldingWeapon: scope => Array.from(scope.data?.parent?.items ?? []).some(item =>
    (item.type === "gear") && (item.system?.crafted?.kind === "weapon") && item.system?.equipped
    && !item.system?.crafted?.destroyed),

  /**
   * Is this character wearing an Item made from a named file - "while wearing Standard
   * Clothing". By the file's id, so a renamed one still counts; worn being the same
   * `equipped` an Accessory is put on with, and one in a Capsule never being worn.
   */
  wearing: (scope, id) => {
    const wanted = String(id).trim().toLowerCase();
    // An Item made from that file, or one built as that Category - "Standard Clothing" is an
    // Apparel Category, and any Apparel of it counts.
    // "Natural Armor does not count as equipped Apparel for any of your effects."
    return Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "gear")
      && ((item.system?.gearId === wanted) || (item.system?.crafted?.category === wanted))
      && Boolean(item.system?.equipped) && (item.flags?.["dbu-ttrpg"]?.naturalArmor !== true));
  },

  /** Is the Maneuver being declared one made through the Signature Technique Maneuver - God of Judgment's. */
  // Or the Basic Attack, while a Custom Buff counts it as one.
  signatureTechnique: scope => Boolean(scope.context?.maneuver?.signature && !scope.context?.maneuver?.signatureTechnique)
    || customBuffBasicIsSignature(scope.data, scope.context?.maneuver?.id),

  /** A bought Advancement of a Unique Ability of yours, by its id - Time-Skip's Walk Through Time's. */
  hasAdvancement: (scope, id) => Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "maneuver")
    && (item.system?.unique?.advancements ?? []).some(entry => entry?.bought && (entry.key === String(id?.value ?? id ?? "")))),
  /** In a Combat Encounter, an Opponent's turn - Beyond the Time (1)'s "During your Opponents' turns". */
  opponentsTurn: scope => {
    const self = scope.data?.parent;
    const now = game.combat?.started ? game.combat?.combatant?.actor : null;
    return Boolean(self && now && (now.uuid !== self.uuid) && areOpponents(now, self));
  },
  /** In a Combat Encounter, your turn or an Ally's - Beyond the Time (2)'s. */
  ownOrAllyTurn: scope => {
    const self = scope.data?.parent;
    const now = game.combat?.started ? game.combat?.combatant?.actor : null;
    return Boolean(self && now && ((now.uuid === self.uuid) || !areOpponents(now, self)));
  },
  /** The Counter Maneuver being paid for, by its id - counter-maneuver's (chat.mjs payCounter). */
  counterManeuver: (scope, id) => (wanted => (String(scope.context?.maneuverId ?? "") === wanted)
    // A Unique Ability's by the file it comes from: its own id is its Item's (Barrier's - Protection from Harm (5)).
    || (scope.data?.parent?.items?.get?.(scope.context?.maneuverId ?? "")?.system?.unique?.libraryId === wanted))(String(id?.value ?? id ?? "")),
  /** A Signature Technique of yours whose Damage knocked that Opponent through a Health Threshold (damaged-opponent's) - Prismatic Light (5)'s. */
  signatureKnocked: scope => Boolean(scope.context?.bySignature && scope.context?.knocked),
  /** Damage taken from the attack the Moment answers (hit-not-knocked's `damage`). */
  tookDamage: scope => (Number(scope.context?.damage) || 0) > 0,
  /** The Defend's Option chosen - "Cross Counter", "crossCounter" or "cross-counter" alike (counter-maneuver, defending). */
  defendingWith: (scope, option) => {
    const key = value => String(value ?? "").toLowerCase().replace(/[^a-z]/g, "");
    return Boolean(scope.context?.defence) && (key(scope.context.defence) === key(option?.value ?? option));
  },
  /** A Signature Technique being declared - Spirit of Battle (6)'s. */
  usingSignature: scope => Boolean(scope.context?.maneuver?.signature && !scope.context?.maneuver?.signatureTechnique),
  /** A Signature Technique being declared with 2 ranks of Restricted - Transformation that name that one (Divine Halo's Holy Techniques). */
  usingTechniqueOf: (scope, id) => Boolean(scope.context?.maneuver?.signature && !scope.context?.maneuver?.signatureTechnique)
    && ((scope.context.maneuver.advantages ?? []).filter(each => each === "restricted-transformation").length >= 2)
    && (scope.context.maneuver.featureChoices?.["restricted-transformation"] === String(id?.value ?? id ?? "")),
  /** An Ultimate Signature Technique being declared - Questing Wisdom's. */
  usingUltimate: scope => Boolean(scope.context?.maneuver?.signature && !scope.context?.maneuver?.signatureTechnique
    && scope.context?.maneuver?.ultimate),

  /** That many Counter Actions or more still held (`counterActionsHeld`, known before the bulk of the pass reads it). */
  counterActionsAtLeast: (scope, amount) => (Number(scope.data?.counterActionsHeld ?? scope.data?.actions?.counterLeft) || 0) >= (Number(amount) || 0),
  /** That many Actions or fewer left to spend - "If you only possess 1 Action". */
  actionsLeftAtMost: (scope, amount) => Math.max(0, (Number(scope.data?.actions?.standard) || 0) - (Number(scope.data?.actionsSpent?.standard) || 0))
    <= (Number(amount) || 0),
  /** The attack declared is of that Profile, its own or one applied to it ("an Attacking Maneuver of the Time Profile"). */
  ofProfile: (scope, id) => (scope.context?.profiles ?? []).includes(String(id?.value ?? id ?? "")),
  /** Of the Profile that Option of yours chose ("the Profile you selected to be a Favored Element through the effect of ..."). */
  profileChosenBy: (scope, id) => Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "racial")
    && (item.system?.chosen ?? []).some(entry => (entry?.key === String(id?.value ?? id)) && (scope.context?.profiles ?? []).includes(entry.value))),
  /** The Combat Condition the Moment says you inflicted (inflict-condition). */
  inflictedIs: (scope, id) => String(scope.context?.condition ?? "") === String(id?.value ?? id ?? ""),
  /** That Maneuver used so many times this Combat Encounter (maneuvers.mjs countEncounterUse, its file's `countsUses`). */
  usedTimesThisEncounter: (scope, id, times) => {
    const held = scope.data?.parent?.getFlag?.("dbu-ttrpg", "encounterUses");
    return Boolean(globalThis.game?.combat?.started) && (held?.combat === globalThis.game.combat.id)
      && ((Number(held.uses?.[String(id?.value ?? id ?? "")]) || 0) >= (Number(times) || 1));
  },
  /** Benefiting from the Ki Multiplier, however it came. */
  benefitingKiMultiplier: scope => (scope.context?.kiMultiplied === true) || (scope.data?.debug?.kiMultiplier === true) || (scope.data?.effects?.slots?.["kiMultiplier.always"] === true),
  /** An Attacking Maneuver made through the Basic Attack Maneuver waits at you, not yet rolled (chat.mjs waitingBasicAttack). */
  basicAttackWaiting: scope => transformationQuestion("basicAttackWaiting", scope.data?.parent) === true,

  /** No Counter Action left - Lingering Instincts' "while you possess no Counter Actions". */
  noCounterActions: scope => (Number(scope.data?.counterActionsHeld ?? scope.data?.actions?.counterLeft) || 0) <= 0,

  /** Is this character in their own Frozen Turn - Time Freeze's (God of Time's "during Frozen Turns"). */
  frozenTurn: scope => Boolean(scope.data?.parent?.getFlag?.("dbu-ttrpg", "frozenTurn")),

  /** Is the Maneuver being declared that one, by its id - Cosmic Efficiency's Combat Recovery. */
  using: (scope, id) => ((scope.context?.maneuver?.id ?? "") === String(id).trim())
    // A Unique Ability, by the file it comes from: its own id is its Item's (Time Freeze's).
    || (scope.data?.parent?.items?.get?.(scope.context?.maneuver?.itemId ?? "")?.system?.unique?.libraryId === String(id).trim()),
  /** An Ally within so many Squares - Divine Role's "Allies within a Large Sphere AoE (centered on you)" (3 Squares; Huge, 4). */
  alliesNear: (scope, gap) => alliesNear(scope.data?.parent, Number(gap?.value ?? gap) || 0).length > 0,
  /** That Maneuver used this Combat Round - Divine Role (5)'s "you have not used Combat Recovery this Combat Round". */
  /** A flag Slot of theirs on - Cosmic Flow (5)'s and Divine Entity (2)'s, read by Combat Recovery's own script. */
  flagged: (scope, key) => scope.data?.effects?.slots?.[String(key?.value ?? key ?? "")] === true,
  /** The attack declared is paid in Divine Ki Points / of a Favored Element - the declaration's (True God of an Element (5)). */
  paidWithDivine: scope => Boolean(scope.context?.divinePaid),
  favoredAttack: scope => Boolean(scope.context?.favoredProfile),
  /** Limitless (3)'s halving, not ignored by Even Further Beyond (2) - Combat Recovery's Ki. */
  /** An Opponent suffering a Combat Condition you inflicted (chat.mjs inflictedOnOpponent) - Demon Realm Elite (2). */
  targetConditioned: scope => (scope.context?.targets ?? []).some(target => transformationQuestion("conditioned", target) === true),
  conditionedOpponentAdjacent: scope => transformationQuestion("conditionedOpponentAdjacent", scope.data?.parent) === true,
  /** Another Transformation in use beside this one ("$self") of that Racial Requirement - Dark Saiya Power's "in conjunction with ... 'Saiyan'". */
  racialBeside: (scope, race, self) => transformationQuestion("racialBeside", scope.data?.parent, String(race?.value ?? race ?? ""),
    String(self?.value ?? self ?? "")) === true,
  /** Whoever the Moment knocked through suffers from a Combat Condition - Focused Evil (4). */
  knockedConditioned: scope => transformationQuestion("conditioned", globalThis.fromUuidSync?.(scope.context?.knockedUuid ?? "")) === true,
  opponentsBelowBruised: scope => transformationQuestion("opponentsBelowBruised", scope.data?.parent) === true,
  inflictedOnOpponent: scope => transformationQuestion("inflictedOnOpponent", scope.data?.parent) === true,
  /** Demonic Power held before the Pressure Check just passed (pressure-passed's `powerBefore`) - Fiendish Power (6)'s "already having 2+". */
  powerBeforeAtLeast: (scope, n) => (Number(scope.context?.powerBefore) || 0) >= (Number(n?.value ?? n) || 0),
  /** The Transformation just entered is an Evolved Stage - the transform Moment's (Controlled Chaos (4)). */
  evolvedEntered: scope => Boolean(scope.context?.evolvedEntered),
  /** Entered through the Transformation Maneuver the effect so named granted - the transform Moment's `through` (Unleash It All (5)). */
  enteredThrough: (scope, name) => Boolean(scope.context?.through) && (scope.context.through === String(name?.value ?? name ?? "")),
  kiRegainHalved: scope => (scope.data?.effects?.slots?.["kiRegain.halved"] === true) && (scope.data?.effects?.slots?.["kiRegain.kept"] !== true),
  /** A Magical Unique Ability used this Combat Round (True God of Magic (5)). */
  magicalUniqueThisRound: scope => Boolean(globalThis.game?.combat?.started)
    && (scope.data?.parent?.getFlag?.("dbu-ttrpg", "magicalUniqueRound") === `${game.combat.id}:${game.combat.round ?? 0}`),
  usedThisRound: (scope, id) => Array.from(scope.data?.usedManeuvers ?? []).includes(`round:${String(id?.value ?? id ?? "").trim()}`),
  /** The Counter Actions just spent brought this Round's to that many - True Divinity (3)'s "3 Counter Actions in a Combat Round". */
  counterReached: (scope, n) => {
    const total = Number(scope.context?.counterTotal) || 0;
    const wanted = Number(n?.value ?? n) || 0;
    return (total >= wanted) && ((total - (Number(scope.context?.spent) || 0)) < wanted);
  },

  /** The one this Moment says was Defeated, your Lock On Target (Lock On's 2nd). */
  defeatedLockOn: scope => Boolean(scope.context?.defeatedUuid)
    && (scope.data?.parent?.getFlag?.("dbu-ttrpg", "lockOn")?.uuid === scope.context.defeatedUuid),

  /** Ki Multiplier from somewhere else than an effect that always gives it (Power Battery): a Form in use, or the sheet's box. */
  kiMultiplied: scope => (scope.data?.debug?.kiMultiplier === true) || (transformationQuestion("inAForm", scope.data?.parent) === true),

  /** "While your Ki Points exceed 1/2 of your Maximum Ki Points" - the Maximum of the last preparation (actor-character.mjs `_dbuKiMax`). */
  kiAboveHalf: scope => (Number(scope.data?.ki?.value) || 0) > ((Number(scope.data?.parent?._dbuKiMax ?? scope.data?.ki?.max) || 0) / 2),

  /**
   * Ki Points below 1/4 of the Maximum - the Weakening Aspect's "If your current Ki Point Pool is below 1/4 of your Maximum Ki Point Pool".
   * "Suffering from the effects of the Weakening Aspect" is suffersWeakening (the Heartbeat exception with it).
   */
  kiBelowQuarter: scope => (Number(scope.data?.ki?.value) || 0) < ((Number(scope.data?.parent?._dbuKiMax ?? scope.data?.ki?.max) || 0) / 4),

  /**
   * "While you are not suffering from any Health Threshold Penalties" (Instinctual Movement's): no penalty from a Health Threshold, after what
   * effects did to it (Tranquil's) - whatever is being worked out as it is asked (actor-character.mjs thresholdPenalties).
   */
  thresholdUnpenalized: scope => !((Number(scope.data?.thresholdPenalties?.().penalty ?? scope.data?.threshold?.penalty) || 0) > 0),

  /** No Ki Points regained through a Ki Surge or Combat Recovery (Power Battery's). */
  kiLocked: scope => scope.data?.effects?.slots?.["ki.noRegain"] === true,
  /**
   * "While your Ki Points exceed 1/2 of your Maximum Ki Points (before applying Ki Multiplier)" - Refined Control (4)'s. The Maximum
   * before Ki Multiplier kept by the last preparation (actor-character.mjs `_dbuKiMaxBase`), the Maximum where there is none yet.
   */
  kiAboveHalfBase: scope => {
    const base = Number(scope.data?.parent?._dbuKiMaxBase ?? scope.data?.ki?.max) || 0;
    return (Number(scope.data?.ki?.value) || 0) > (base / 2);
  },
  /** The Maneuver declared has `amount` ranks of that Advantage or more - one id a rank on its list (item-maneuver.mjs advantages). */
  advantageRanksAtLeast: (scope, id, amount = 1) => {
    const wanted = String(id?.value ?? id ?? "").trim().toLowerCase();
    // As declared - what its window added too - where the Moment carries it; the Maneuver's own otherwise.
    const list = [].concat(scope.context?.advantages ?? scope.context?.maneuver?.advantages ?? []);
    return list.filter(each => String(each).toLowerCase() === wanted).length >= (Number(amount?.value ?? amount) || 1);
  },

  /** Does this character still have their tail - Saiyan Heritage's Tailed, not lost (the Options tab's Tail lost box). */
  tailed: scope => !scope.data?.parent?.getFlag?.("dbu-ttrpg", "tailLost"),

  /**
   * Do these Resources come to at least this many stacks between them - Blood of the Warrior's "6+ stacks of Battle Born" - with what counts
   * as one of them: Divine Battle Born, True Power's Power (the owner's, 2026-12-21; amounts.mjs stacksCounted).
   */
  /** So many stacks of a Resource not spent already: one owed till an attack is over (chat.mjs oweStacks) is held, and is not there to spend again. */
  // Less those the declaration being answered has put on its attack already, lost once it is over (Overwhelming Assault (2)'s - `declaredStacks`).
  stacksFree: (scope, name, amount) => (key => freeStacks(scope.data?.parent, key) - (Number(scope.context?.declaredStacks?.[key]) || 0)
    >= Math.max(1, Number(amount) || 1))(String(name?.value ?? name ?? "").toLowerCase()),
  /** Empowered by a Minion (empowered) - and the Damage about to be taken answered with a Counter Maneuver (damage-cut). */
  givenByMinion: scope => Boolean(scope.context?.minion),
  answeredWithCounter: scope => Boolean(scope.context?.countered),
  /** The stack about to be gained is through that effect of that Trait - instead-of-stack's context (Maximum the Overwhelm (1)). */
  insteadOf: (scope, id, effect) => (scope.context?.through === String(id?.value ?? id ?? "")) && ((Number(scope.context?.effect) || 0) === (Number(effect) || 0)),
  /** The stacks just gained came through that Trait - overwhelm-gained's context (Comfort in Brilliance (2)). */
  gainedThrough: (scope, id) => scope.context?.through === String(id?.value ?? id ?? ""),
  /** Knocked through or Defeated by an attack made through that Maneuver (Empowered Tail (2)) - or one that had Punching Down (King's Standing (2)). */
  byManeuver: (scope, id) => scope.context?.maneuverId === String(id?.value ?? id ?? ""),
  punchedDown: scope => Boolean(scope.context?.punched),
  /** Every target of what is declared Oblivious of you - one you are Hidden from (Stealth in Sparkles (1)). */
  targetsOblivious: scope => (who => (who.length > 0) && who.every(each => (scope.data?.hiddenFrom ?? []).some(entry => entry?.uuid === each.uuid)))(targetActors(scope)),
  /** That Aspect had through this effect's own Transformation alone, of those in use: lost there, it is lost (Shining Evolution (3)'s Armored). */
  aspectOnlyHere: (scope, name) => transformationQuestion("aspectOnlyThrough", scope.data?.parent, String(name?.value ?? name ?? ""), scope.use?.sourceId ?? "") === true,
  stacksAtLeast: (scope, amount, ...names) => stacksCounted(scope.data, names.map(name => String(name).toLowerCase())) >= (Number(amount) || 0),

  /** Their own stacks alone, nothing that only counts as them: a maximum reached (Saiyan Soul (2)). */
  ownStacksAtLeast: (scope, amount, ...names) => names
    .reduce((sum, name) => sum + (Number(scope.data?.resources?.[String(name).toLowerCase()]?.stacks) || 0), 0)
    >= (Number(amount) || 0),

  /**
   * Is this character below that Health Threshold - in it or a lower one, as Final Chance and All Out read "below the
   * Injured Health Threshold" (Blood of the Warrior's).
   */
  /**
   * The Health Threshold the `threshold` Moment answers was that one crossed - "[Triggered/Injured]": from above it to it or below it
   * (From the Stars (4)'s). Where it was knocked from is not known, the one landed in alone.
   */
  knockedThrough: (scope, name) => {
    const keys = ["healthy", "bruised", "injured", "critical"];
    const wanted = keys.indexOf(String(name).toLowerCase());
    const now = keys.indexOf(String(scope.context?.threshold ?? ""));
    const from = keys.indexOf(String(scope.context?.from ?? ""));
    if ((wanted <= 0) || (now < 0)) return false;
    return (from < 0) ? (now === wanted) : ((from < wanted) && (now >= wanted));
  },

  belowThreshold: (scope, name) => {
    const keys = ["healthy", "bruised", "injured", "critical"];
    const wanted = keys.indexOf(String(name).toLowerCase());
    // Arrogant and Unstoppable (2): Healthy "for all of your effects" - so below nothing.
    if (scope.data?.effects?.slots?.["threshold.asHealthy"] === true) return false;
    // Divine Physique (3): Superior, and Healthy as well for every effect of theirs - so below nothing.
    if ((scope.data?.effects?.slots?.["threshold.healthyInSuperior"] === true)
      && ((Number(scope.data?.states?.superior) || 0) > 0)) return false;
    // As an effect finds them: so many Health Thresholds higher or lower where a Custom Buff says so (custom-buffs.mjs).
    return (wanted > 0) && (keys.indexOf(customBuffThresholdFor(scope.data, scope.data?.threshold?.key ?? "healthy")) >= wanted);
  },

  /** In the Healthy Health Threshold, whatever counts them as Healthy besides - Divine Physique (2)'s. */
  /** Bonded to an Ally - Power of the Weak (4)'s, or Twinned Spirits' Partner (bondOf). */
  bonded: scope => Boolean(bondOf(scope.data?.parent)),

  /** [Acclimated] (an Evolved Stage's): the Form it is on - the one in use - Mastered, or Fully Mastered (transformations.mjs). */
  originalMastered: scope => transformationQuestion("originalMastered", scope.data?.parent) === true,
  /** A Super Awakening's Grand Trigger met this Combat Encounter (transformations.mjs grandTriggerMet) - the Full Awakening Maneuver open. */
  grandTriggerMet: scope => transformationQuestion("grandTriggerMet", scope.data?.parent) === true,
  originalFullyMastered: scope => transformationQuestion("originalFullyMastered", scope.data?.parent) === true,
  /** "While in a Transformation with the Super Saiyan Form Aspect" - one in use with it, an Evolved Stage with its Original's. */
  aspectInUse: (scope, name) => transformationQuestion("aspectInUse", scope.data?.parent, String(name?.value ?? name ?? "")) === true,
  /** "Suffering from the effects of the Weakening Aspect": a Transformation in use whose bonuses it halves now (transformations.mjs weakened). */
  /** A Transformation with that Aspect had, in use or not: "If you have access to a Transformation with the Super Saiyan Form Aspect". */
  aspectHad: (scope, name) => transformationQuestion("aspectHad", scope.data?.parent, String(name?.value ?? name ?? "")) === true,
  suffersWeakening: scope => transformationQuestion("suffersWeakening", scope.data?.parent) === true,
  /**
   * The Attacking Maneuver declared has "a Ki Wager equal to or exceeding 1/4 of your Max Capacity" (rounded down) - the declaration's
   * `kiWager` (Limitless's, Full Power's Energy Charge).
   */
  inTransformation: (scope, id) => transformationQuestion("inTransformation", scope.data?.parent, String(id?.value ?? id ?? "")) === true,
  inFormOrTranscended: scope => transformationQuestion("inFormOrTranscended", scope.data?.parent) === true,
  /** In a Form or an Evolved Stage (not a Null Stage). */
  inAFormNow: scope => transformationQuestion("inAForm", scope.data?.parent) === true,

  inEnhancement: scope => transformationQuestion("inEnhancement", scope.data?.parent) === true,
  /** In that Evolved Stage's Original Form - the Form it would be applied on top of, the one they are in - and not in it: Consistent Divine Power (1)'s (`$self`). */
  inOriginalOf: (scope, id) => transformationQuestion("inOriginalOf", scope.data?.parent, String(id?.value ?? id ?? "")) === true,
  /** The one just entered (the transform Moment's `enteredId`) of that kind - `form` (an Evolved Stage counting), `enhancement`. */
  enteredKind: (scope, kind) => transformationQuestion("enteredKind", scope.data?.parent, scope.context?.enteredId ?? "",
    String(kind?.value ?? kind ?? "")) === true,
  /** In one that has lost that Aspect, its own, by its Mastery or an Acclimated effect (Self Control (1)). */
  aspectLost: (scope, name) => transformationQuestion("aspectLost", scope.data?.parent, String(name?.value ?? name ?? "")) === true,
  enhancementsAtLeast: (scope, n) => transformationQuestion("enhancementsAtLeast", scope.data?.parent, Number(n?.value ?? n) || 0) === true,
  /** That many Awakenings had with those words in their name - "every Awakening you possess with 'Class Up' in the name" (Super Saiyan Class (1)). */
  awakeningsNamedAtLeast: (scope, words, n = 1) => transformationQuestion("awakeningsNamed", scope.data?.parent,
    String(words?.value ?? words ?? "")) >= Math.max(1, Number(n?.value ?? n) || 1),
  transformedTierAtLeast: (scope, n) => transformationQuestion("transformedTierAtLeast", scope.data?.parent, Number(n?.value ?? n) || 0) === true,
  heavyWager: scope => {
    const wager = Number(scope.context?.kiWager) || 0;
    return (wager > 0) && (wager >= Math.max(1, Math.floor((Number(scope.data?.capacity?.max) || 0) / 4)));
  },

  trulyHealthy: scope => (scope.data?.effects?.slots?.["threshold.asHealthy"] === true)
    || (customBuffThresholdFor(scope.data, scope.data?.threshold?.key ?? "healthy") === "healthy"),

  /** No Character in the Combat Encounter larger than you - King's Stature's "the highest Size Category". */
  largestInEncounter: scope => {
    const own = Number(scope.data?.size?.steps) || 0;
    return Array.from(game.combat?.combatants ?? []).map(entry => entry.actor).filter(Boolean)
      .every(other => (Number(other.system?.size?.steps) || 0) <= own);
  },

  /** Is the Maneuver being declared a Unique Ability - Frigid Tricks'. */
  usingUnique: scope => (scope.context?.maneuver?.tags ?? []).includes("uniqueAbility"),

  /** Whoever was Defeated or knocked through a Threshold is your Enemy - Burning Hatred's (chat.mjs askEnemy). */
  /** Tuffle Superiority (3): the attack that dealt the Damage your Inferior's, this Round (Energy of Revenge's doubled). */
  byInferior: scope => {
    const inferior = scope.data?.parent?.getFlag?.("dbu-ttrpg", "inferior");
    const round = `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`;
    return (scope.data?.effects?.slots?.["superiority.inferior"] === true) && Boolean(inferior?.uuid)
      && (inferior.round === round) && (inferior.uuid === (scope.context?.attackerUuid ?? ""));
  },

  /** The attack defended against carries that many Energy Charges or more (Legacy of the Scholars' 3+). */
  chargesAtLeast: (scope, amount) => (Number(scope.context?.charges) || 0) >= (Number(amount) || 0),

  /** Parasitic Biology (3): this Round's Inferior among those the attack hit (moment hit-opponent's `struck`). */
  struckInferior: scope => {
    const inferior = scope.data?.parent?.getFlag?.("dbu-ttrpg", "inferior");
    const round = `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`;
    return Boolean(inferior?.uuid) && (inferior.round === round) && (scope.context?.struck ?? []).includes(inferior.uuid);
  },

  /** A Health Threshold whose penalties are suffered: reached, its Steadfast Check failed (Parasite-Drained's). */
  penalizedBy: (scope, key) => (scope.data?.thresholdPenalties?.().failedKeys ?? scope.data?.threshold?.failedKeys ?? []).includes(String(key).toLowerCase()),

  /** Personified Dragon Ball: in your Ball Form - taken by its (4), or Defeated. */
  inBallForm: scope => ((Number(scope.data?.conditions?.["ball-form"]) || 0) > 0)
    || ((Number(scope.data?.life?.value) || 0) <= (Number(scope.data?.life?.min) || 0)),

  /** The attack that knocked them through of a Favored Element's Profile of yours (Draconic Physique's Elemental Dragon). */
  knockedFavored: scope => (scope.context?.profiles ?? [])
    .some(profile => scope.data?.effects?.slots?.[`favored.${profile}`] === true),

  /** Wrath of the Dragon (4): knocked through by you or an Ally - an Opponent, not at Long Range (moment opponent-knocked). */
  knockedNear: scope => {
    const self = scope.data?.parent;
    const knocker = globalThis.fromUuidSync?.(scope.context?.knockerUuid ?? "");
    const knocked = globalThis.fromUuidSync?.(scope.context?.knockedUuid ?? "");
    if (!self || !knocker || !knocked) return false;
    if ((knocker.uuid !== self.uuid) && !areAllies(knocker, self)) return false;
    return opponentNear(self, knocked);
  },

  /** Opportunist (1): knocked through by an Ally of yours - not you (moment opponent-knocked). */
  knockedByAlly: scope => {
    const self = scope.data?.parent;
    const knocker = globalThis.fromUuidSync?.(scope.context?.knockerUuid ?? "");
    if (!self || !knocker || (knocker.uuid === self.uuid)) return false;
    return areAllies(knocker, self);
  },

  /** Critical Wound (2): the attack that knocked them through a Critical Result on its Wound Roll (moment knock-through). */
  woundCriticalKnock: scope => Boolean(scope.context?.woundCritical),

  /** Beat-down Tactics (2): the one knocked through (moment knock-through) an Opponent - of another side than yours. */
  knockedOpponent: scope => {
    const self = scope.data?.parent;
    const knocked = globalThis.fromUuidSync?.(scope.context?.knockedUuid ?? "");
    if (!self || !knocked || (knocked.uuid === self.uuid)) return false;
    return areOpponents(knocked, self);
  },

  /** The one knocked through (moment knock-through) Defeated by it too: what answers either once answers the Defeat. */
  knockedDefeated: scope => globalThis.fromUuidSync?.(scope.context?.knockedUuid ?? "")?.system?.defeated === true,

  /** Buddy to Buddies (1): a Buddy of yours Active - not destroyed, not locked. */
  buddyActive: scope => Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "gear")
    && (item.system?.itemType === "buddy") && item.system.buddy?.active && !item.system.buddy?.destroyed && !item.system.buddy?.locked),

  /** Spiritual Pacifist (5): Ki Points the Ally Empowered gained (moment empowered-ally). */
  kiGained: scope => (Number(scope.context?.gained) || 0) > 0,

  /** Spiritual Warrior (6): a Bonded Ally (Power of the Weak's), not Defeated. */
  bondedAlly: scope => {
    const bond = bondOf(scope.data?.parent);
    const ally = bond?.uuid ? globalThis.fromUuidSync?.(bond.uuid) : null;
    return Boolean(ally) && !ally.system?.defeated;
  },

  /**
   * Conduit of Spirit (1): "while you have at least 1 Ally and none of your Allies are Defeated" - your Allies on the
   * scene (allies.mjs).
   */
  besidePartner: scope => besidePartner(scope.data?.parent),
  besideKiLink: scope => besideKiLink(scope.data?.parent),
  rivalOpponent: scope => rivalSide(scope.data?.parent) === "opponent",
  rivalAlly: scope => rivalSide(scope.data?.parent) === "ally",
  rivalOnlyAlly: scope => rivalOnlyAlly(scope.data?.parent),
  // "If you are not wearing any pieces of Apparel" - Furious Flex's, Naturist's: none worn, Natural Armor being none ("Natural
  // Armor does not count as equipped Apparel for any of your effects").
  wearingNoApparel: scope => !Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "gear")
    && (item.system?.crafted?.kind === "apparel") && item.system?.equipped && (item.flags?.["dbu-ttrpg"]?.naturalArmor !== true)),
  // A Combat Encounter running.
  inCombat: () => Boolean(globalThis.game?.combat?.started),
  /** Arboreal (1): "if the Light Level ... is Normal or higher" - the Level this character is in, as they treat it. */
  lightNormalOrHigher: scope => lightLevelOf(scope.data, traitLookup) >= 0,

  /** A Racial or Other Trait held by its id - and applied: one the Bestial Limit set aside, not (Underwater Beast's). */
  holdsTraitElsewhere: (scope, id) => {
    // Given by no Trait of a Transformation: what "If you already have access to" it asks.
    const items = Array.from(scope.data?.parent?.items ?? []);
    return items.some(item => (item.type === "racial") && (item.flags?.["dbu-ttrpg"]?.sourceId === String(id))
      && !traitAside(item, items, scope.data?.parent)
      && !items.find(other => other.id === item.flags?.["dbu-ttrpg"]?.grantedBy)?.system?.transformation);
  },
  holdsTrait: (scope, id) => {
    const items = Array.from(scope.data?.parent?.items ?? []);
    return items.some(item => (item.type === "racial") && !traitAside(item, items, scope.data?.parent)
      && ((item.flags?.["dbu-ttrpg"]?.sourceId === String(id))
        // An Option chosen on one - Divine Magic (3)'s Domain, God of a Domain (3)'s.
        || (item.system?.chosen ?? []).some(entry => (entry?.key === "option") && (entry.value === String(id)))));
  },

  /** In that Battle Weather - Weather Resilient's "within your selected Battle Weather". */
  inWeather: (scope, id) => Boolean(id) && (String(scope.data?.battlefield?.weather?.id ?? "") === String(id)),

  /** The one Defeated by your attack (moment defeat-opponent) is a Minion - its Minion box (Bloodlust's). */
  defeatedMinion: scope => Boolean(globalThis.fromUuidSync?.(scope.context?.defeatedUuid ?? "")?.system?.minion),

  /** That Ally Defeated "for the first time in a Combat Encounter" (combat.mjs) - Need for Revenge (1)'s. */
  defeatedFirstTime: scope => Boolean(scope.context?.defeatedFirst),

  /** The one Defeated a Minion of yours made by Brood Parent (1) - Exploiting Minions'. */
  defeatedBrood: scope => {
    const defeated = globalThis.fromUuidSync?.(scope.context?.defeatedUuid ?? "");
    const self = scope.data?.parent;
    return Boolean(defeated && self) && (defeated.getFlag?.("dbu-ttrpg", "minionKind") === "brood")
      && Boolean(self.id) && (masterOf(defeated) === self.id);
  },

  /** In the Low Sky or High Sky Environment - Winged Beast's. */
  inSky: scope => [1, 2].includes(Number(scope.data?.battlefield?.highEnvironment) || 0),

  /** Elemental Adaptation (3), (4): is this Profile the Connected Profile of a Battle Weather. */
  // A Profile's id is camelCase (elementalFire), a Weather file's `profile:` kebab-case (elemental-fire).
  weatherConnected: (scope, profile) => weatherProfiles()
    .includes(String(profile ?? "").trim().replace(/([A-Z])/g, "-$1").toLowerCase()),

  /** Weather Environment's Light (2): "While the Light Level is not Normal" - as it is, not as they treat it. */
  lightNotNormal: scope => lightLevelOf(scope.data, traitLookup, { treated: false }) !== 0,

  /** In Cover - the Battlefields tab's, or set by an effect (Burrowing Beast's Underground, a Feature carried). */
  inCover: scope => Boolean(scope.data?.battlefield?.cover?.active),

  // "While you have an Integrated Majin-Dama".
  hasIntegratedDama: scope => Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "gear")
    && (item.system?.gearId === "majin-dama") && (item.system?.integrated === true)),
  // Protector of the Dragon Ball (5): a Dragon Ball Integrated.
  hasIntegratedDragonBall: scope => Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "gear")
    && (item.system?.gearId === "dragon-ball") && (item.system?.integrated === true)),
  // A Combat Condition put on an Opponent this Combat Encounter - kept on whoever put it as it is (chat.mjs conditionGained).
  inflictedThisEncounter: scope => Boolean(globalThis.game?.combat?.started)
    && (scope.data?.parent?.getFlag?.("dbu-ttrpg", "inflictedEncounter") === globalThis.game.combat.id),
  // The Tail Attack used in the Round that ended - the end of a Round answered as the next begins, so read as the one before it.
  tailAttackLastRound: scope => (scope.data?.parent?.getFlag?.("dbu-ttrpg", "tailAttackRound") ?? "")
    === `${globalThis.game?.combat?.id ?? "none"}:${(Number(globalThis.game?.combat?.round) || 0) - 1}`,
  // The inflict-shaken Moment's Shaken, put on through the Direct Hit option of the Defend Maneuver.
  shakenByDirectHit: scope => Boolean(scope.context?.directHit),
  // "at least 1 of your pieces of Apparel have been destroyed this Combat Encounter" - kept on the character as one breaks.
  apparelDestroyedThisEncounter: scope => Boolean(globalThis.game?.combat?.started)
    && (scope.data?.parent?.flags?.["dbu-ttrpg"]?.apparelBrokenEncounter === globalThis.game.combat.id),
  // Twin Weapon Specialist (1): "While you are wielding 2+ Weapons of the same Weapon Category" - each as it stands.
  twinWeapons: scope => twinWielded(Array.from(scope.data?.parent?.items ?? [])),
  // Dragon-like (1): "For each Bestial Trait gained" - the Other Traits this Trait gave, still held.
  grantedOthersAtLeast: (scope, count, id) => {
    const items = Array.from(scope.data?.parent?.items ?? []);
    const own = items.find(item => (item.type === "racial") && (item.flags?.["dbu-ttrpg"]?.sourceId === String(id ?? "")));
    return Boolean(own) && (items.filter(item => (item.type === "racial") && (item.flags?.["dbu-ttrpg"]?.grantedBy === own.id)).length
      >= (Number(count) || 0));
  },
  // Dual Wielding Specialist: "While you are wielding 2+ Weapons".
  weaponsWieldedAtLeast: (scope, count) => Array.from(scope.data?.parent?.items ?? []).filter(item => (item.type === "gear")
    && (item.system?.crafted?.kind === "weapon") && item.system?.equipped && !item.system?.crafted?.destroyed).length
    >= (Number(count) || 0),
  // Light Weapons Specialist (1): "While you are only wielding a single Weapon of the Small Size" - one Weapon wielded, of that
  // Size (its Form's).
  singleWeaponOf: (scope, size) => {
    const items = Array.from(scope.data?.parent?.items ?? []);
    const held = items.filter(item => (item.type === "gear") && (item.system?.crafted?.kind === "weapon") && item.system?.equipped
      && !item.system?.crafted?.destroyed);
    if (held.length !== 1) return false;
    // Its Size as it stands - a Transforming Weapon's in use (gear.mjs activeForm).
    const crafted = held[0].system.crafted;
    return String(crafted.activeSize || crafted.weaponSize || "") === String(size ?? "").toLowerCase();
  },
  // Bag of Tricks (3): the Clash won one your own Unique Ability opened, against an Opponent (moment unique-clash-won).
  ownUniqueWon: scope => {
    const self = scope.data?.parent;
    const loser = globalThis.fromUuidSync?.(scope.context?.opponentUuid ?? "");
    if (!self || !loser || !scope.context?.ownUnique) return false;
    return areOpponents(loser, self);
  },
  /** The Clash of that Unique Ability of yours won this Combat Round (chat.mjs uniqueClashWon) - by its file's id. */
  wonUniqueClash: (scope, id) => {
    const won = scope.data?.parent?.getFlag?.("dbu-ttrpg", "uniqueClashesWon");
    return (won?.round === `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`)
      && (won.ids ?? []).includes(String(id?.value ?? id ?? ""));
  },
  /** The Unique Ability just concluded is that one (moment unique-concluded). */
  concludedUnique: (scope, id) => String(scope.context?.uniqueId ?? "") === String(id?.value ?? id ?? ""),
  // Desperate Support (3): "forgo regaining Life and Ki Points" - this Round's, chosen as the turn began.
  desperateForgone: scope => scope.data?.parent?.getFlag?.("dbu-ttrpg", "desperateForgone")
    === `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`,
  // Eternal Rival (1): "While your Rival is in a Combat Encounter" - a Combatant of the one under way.
  rivalInEncounter: scope => {
    const rival = rivalOf(scope.data?.parent);
    const combat = globalThis.game?.combat;
    return Boolean(rival && combat?.started && (combat.combatants ?? []).some(combatant => combatant.actor?.id === rival.id));
  },
  // Eternal Rival (3): "If you are adjacent to your Rival" - whichever side they are on.
  besideRival: scope => besideChosen(scope.data?.parent, rivalOf(scope.data?.parent)),

  /**
   * From the Stars (2): "While all of your Allies are Defeated" - an Ally on the scene at least (the user's), and every one of them
   * Defeated.
   */
  alliesAllDefeated: scope => {
    const self = scope.data?.parent;
    if (!self) return false;
    const allies = [...new Map((globalThis.canvas?.tokens?.placeables ?? [])
      .filter(token => token.actor && (token.actor.uuid !== self.uuid) && areAllies(token.actor, self))
      .map(token => [token.actor.uuid, token.actor])).values()];
    return (allies.length > 0) && allies.every(other => other.system?.defeated);
  },

  /** Skilled Ogre (2): an Ally of yours - a Minion too - within your Area of Rule. */
  allyRuled: scope => {
    const self = scope.data?.parent;
    return Boolean(self) && withinAreaOfRule(self, other => areAllies(other, self)).length > 0;
  },

  /** Afterlife Officials (2): an Ally of yours, not a Minion, within your Area of Rule (guidance.mjs). */
  allyInAreaOfRule: scope => {
    const self = scope.data?.parent;
    return Boolean(self) && withinAreaOfRule(self, other => areAllies(other, self) && (other.type !== "minion")).length > 0;
  },

  /** That Attribute's Score the highest of yours - a tie included (Caste Combat's Queen: "If Personality has the highest Attribute Score"). */
  highestScore: (scope, name) => {
    const atts = scope.data?.attributes ?? {};
    const mine = Number(atts[String(name).toLowerCase()]?.score);
    return Number.isFinite(mine) && Object.values(atts).every(each => (Number(each?.score) || 0) <= mine);
  },

  /** The Attacking Maneuver dodged (`attackerUuid`, dodged-attack) an Opponent's (Caste Combat's Knight). */
  dodgedOpponent: scope => {
    const self = scope.data?.parent;
    const uuid = scope.context?.attackerUuid ?? "";
    return Boolean(self && uuid && (uuid !== self.uuid)) && areOpponents(self, globalThis.fromUuidSync?.(uuid));
  },

  /** This effect used during the last Combat Round (`lastRoundUses`, combat.mjs) - Power to the Limit (2)'s "You cannot use this effect if ...". */
  usedLastRound: scope => {
    const kept = scope.data?.parent?.getFlag?.("dbu-ttrpg", "lastRoundUses"), combat = globalThis.game?.combat;
    return Boolean(kept && combat && scope.use) && (kept.combat === combat.id) && (kept.round === ((Number(combat.round) || 0) - 1))
      && (kept.ids ?? []).includes(`${scope.use.sourceId}#${scope.use.block}`);
  },
  /** That block of this same Trait - by its place, from 1 - used this Combat Round: Explosive Fury (6)'s "If you do not trigger the 1st effect". */
  blockUsed: (scope, block) => Boolean(scope.use) && Array.from(scope.data?.talentUses?.round ?? []).includes(`${scope.use.sourceId}#${Number(block?.value ?? block)}`),
  /** No other Character has taken their turn yet this Combat Round (Sparking Limit Break (5)) - a Defeated one's is passed over, not taken. */
  noOneActedYet: scope => {
    const combat = globalThis.game?.combat;
    if (!combat?.started) return false;
    return Array.from(combat.turns ?? []).slice(0, Math.max(0, Number(combat.turn) || 0))
      .every(each => !each.actor || (each.actor.uuid === scope.data?.parent?.uuid) || each.actor.system?.defeated || each.isDefeated);
  },
  /** A Transformation in use with that Aspect Mastered - or, an Evolved Stage, its Original Form (Bulky). */
  aspectMastered: (scope, id) => transformationQuestion("aspectMastered", scope.data?.parent, String(id?.value ?? id ?? "")) === true,

  /** What did not hit you an Absolute Attack, whose Damage reaches you all the same (moment not-hit) - Majin Mishaps (3)'s "take no Damage". */
  absoluteMiss: scope => scope.context?.absolute === true,

  /** An Ally of yours, not Defeated, on a Square adjacent to you - Difference in Shell's "while you have an adjacent Ally". */
  allyBeside: scope => besideAnAlly(scope.data?.parent),

  /** The same, an Ally only - Petite Genius's "While an Ally is on an adjacent Square", not an Arlian Racial Trait's, so no Rook. */
  allyAdjacent: scope => besideAnAlly(scope.data?.parent, false),

  /** Pieces of the Hive (1): the Ally knocked through (`knockedUuid`) on a Square adjacent to you. */
  knockedBeside: scope => besideChosen(scope.data?.parent, globalThis.fromUuidSync?.(scope.context?.knockedUuid ?? "")),

  /** The Attacking Maneuver that answered `hit-opponent` made through the Basic Attack Maneuver (Ferocious Assault's). */
  hitThroughBasicAttack: scope => Boolean(scope.context?.basicAttack),

  /** An Opponent, not Defeated, within your Melee Range - read as an adjacent Square (allies.mjs withinSquares). */
  opponentInMelee: scope => opponentsOnScene(scope.data?.parent).some(other => withinSquares(scope.data?.parent, other, 0)),

  /**
   * An Opponent, not Defeated, on a Square a Sphere AoE of that Magnitude centred on you covers - "If no Opponent occupies a
   * square within a Large Sphere AoE centered on you" is `!opponentWithin("large")`.
   */
  opponentWithin: (scope, magnitude) => {
    const radius = SPHERE_RADIUS[String(magnitude?.value ?? magnitude ?? "").toLowerCase()];
    if (!radius) return false;
    return opponentsOnScene(scope.data?.parent).some(other => withinSquares(scope.data?.parent, other, radius - 1));
  },

  /** Every Opponent on the scene, not Defeated, of a lower Tier of Power than you - and at least one of them. */
  allOpponentsLowerTier: scope => {
    const mine = Number(scope.data?.tierOfPower) || 0;
    const others = opponentsOnScene(scope.data?.parent);
    return (others.length > 0) && others.every(other => (Number(other.system?.tierOfPower) || 0) < mine);
  },

  /**
   * A Desperate Battle (Lone Warrior (1)'s Ruling, `desperateBattle.ruling`): "Your number of non-Defeated Opponents exceeds your number
   * of non-Defeated Allies plus you", or "You are facing an Opponent whose base Tier of Power exceeds yours". Counted among the Characters
   * in the Combat Encounter - none outside one. The first counts the non-Defeated alone, as it says; the second any Opponent there, its
   * words saying nothing of Defeated (the user's "al pie de la letra", 2026-11-29).
   */
  desperateBattle: scope => {
    const self = scope.data?.parent;
    if (!self || (scope.data?.effects?.slots?.["desperateBattle.ruling"] !== true)) return false;
    const others = encounterOthers(self);
    const opponents = others.filter(other => areOpponents(other, self));
    const standing = who => !who.system?.defeated;
    const allies = others.filter(other => areAllies(other, self));
    const mine = Number(scope.data?.baseTierOfPower) || 1;
    return (opponents.filter(standing).length > (allies.filter(standing).length + 1))
      || opponents.some(other => (Number(other.system?.baseTierOfPower) || 1) > mine);
  },

  /** An Ally of yours in the Combat Encounter Defeated - not a Minion (Lone Warrior (3)'s "at least 1 Ally (except a Minion) is Defeated"). */
  allyDefeated: scope => {
    const self = scope.data?.parent;
    if (!self) return false;
    return encounterOthers(self).some(other => other.system?.defeated && !other.system?.minion && areAllies(other, self));
  },

  /** The Clash this Moment is for was opened at you, not by you (clash-lose's context) - Rebellious Spirit (4)'s "initiated by an Opponent". */
  clashOpenedAgainst: scope => scope.context?.openedAgainst === true,

  /** You are Defeated - Lone Warrior (5)'s "If you are Defeated", asked as the Round begins. */
  selfDefeated: scope => Boolean(scope.data?.defeated),

  /** Every target of the Maneuver being resolved of a lower Tier of Power than you - and at least one of them. */
  targetsAllLowerTier: scope => {
    const mine = Number(scope.data?.tierOfPower) || 0;
    const targets = targetActors(scope);
    return (targets.length > 0) && targets.every(other => (Number(other.system?.tierOfPower) || 0) < mine);
  },

  /** A target of the Maneuver being resolved below that Health Threshold (Injured: Injured or Critical). */
  targetBelowThreshold: (scope, name) => {
    const order = ["healthy", "bruised", "injured", "critical"];
    const line = order.indexOf(String(name?.value ?? name ?? "").toLowerCase());
    if (line < 1) return false;
    return targetActors(scope).some(other => order.indexOf(String(other.system?.threshold?.key ?? "healthy")) >= line);
  },

  alliesStanding: scope => {
    const self = scope.data?.parent;
    if (!self) return false;
    const allies = [...new Map((globalThis.canvas?.tokens?.placeables ?? [])
      .filter(token => token.actor && (token.actor.uuid !== self.uuid) && areAllies(token.actor, self))
      .map(token => [token.actor.uuid, token.actor])).values()];
    return (allies.length > 0) && allies.every(other => !other.system?.defeated);
  },

  /**
   * Power of the Weak (4): the Ally Empowered (moment empowered-ally) not Bonded to you already, nor to another - "You cannot
   * be Bonded with a Character that another Yardrat is already Bonded to." Nor "(except a Minion)" one marked a Minion - unless
   * Spiritual Leadership (1); and never with Twinned Spirits (1), Bonded to the Partner alone.
   */
  bondOpen: scope => {
    const self = scope.data?.parent;
    const ally = scope.context?.allyUuid;
    if (!self || !ally || (bondOf(self)?.uuid === ally) || (self.system?.effects?.slots?.["twinned.partner"] === true)) return false;
    const empowered = globalThis.fromUuidSync?.(ally);
    // Yaki Swarm (2): "Yaki can become Bonded through the 4th effect of Power of the Weak despite being Minions" - your own.
    const yaki = (empowered?.getFlag?.("dbu-ttrpg", "minionKind") === "yaki") && (empowered?.system?.master === self.id)
      && (self.system?.effects?.slots?.["yaki.bond"] === true);
    if (empowered?.system?.minion && !yaki && (self.system?.effects?.slots?.["leadership.bondMinion"] !== true)) return false;
    const others = [...(globalThis.game?.actors ?? []), ...(globalThis.canvas?.tokens?.placeables ?? []).map(token => token.actor)];
    return !others.some(other => other && (other.uuid !== self.uuid) && (bondOf(other)?.uuid === ally));
  },

  /**
   * Genetic Focus: Yardrat (3): the Ally Empowered (empowered-ally) not Bio-Bonded to you already, not a Minion, nor Bio-Bonded to another -
   * "You cannot be Bio-Bonded with a Character that another Bio-Android is already Bio-Bonded to."
   */
  bioBondOpen: scope => {
    const self = scope.data?.parent;
    const ally = scope.context?.allyUuid;
    if (!self || !ally || (self.getFlag?.("dbu-ttrpg", "bioBonded")?.uuid === ally)) return false;
    if (globalThis.fromUuidSync?.(ally)?.system?.minion) return false;
    const others = [...(globalThis.game?.actors ?? []), ...(globalThis.canvas?.tokens?.placeables ?? []).map(token => token.actor)];
    return !others.some(other => other && (other.uuid !== self.uuid) && (other.getFlag?.("dbu-ttrpg", "bioBonded")?.uuid === ally));
  },

  /** Wrath of the Dragon (5): the one failing an Opponent not at Long Range (moment opponent-steadfast-failed). */
  failedNear: scope => {
    const self = scope.data?.parent;
    const failed = globalThis.fromUuidSync?.(scope.context?.failedUuid ?? "");
    return Boolean(self && failed) && opponentNear(self, failed);
  },

  /** Karmic Reflection (2): the Botch yours, or an Opponent's not at Long Range from you (moment botch-seen). */
  botchNear: scope => {
    const self = scope.data?.parent;
    const uuid = scope.context?.botcherUuid ?? "";
    if (!self || !uuid) return false;
    if (uuid === self.uuid) return true;
    const other = globalThis.fromUuidSync?.(uuid);
    return Boolean(other) && opponentNear(self, other);
  },

  fallenEnemy: scope => {
    const fallen = scope.context?.defeatedUuid || scope.context?.knockedUuid || "";
    return Boolean(fallen) && (scope.data?.parent?.getFlag?.("dbu-ttrpg", "enemy")?.uuid === fallen);
  },

  /** The attack an AoE, and more than one hit by it - Overwhelming Pressure's (2) (moment hit-opponent's context). */
  aoeHitMany: scope => Boolean(scope.context?.area) && ((Number(scope.context?.hits) || 0) > 1),

  /** Natural Armor with Break Value to get back, or broken - Survivor's Plating (3). */
  platingMendable: scope => {
    const worn = Array.from(scope.data?.parent?.items ?? []).filter(item => item.flags?.["dbu-ttrpg"]?.naturalArmor === true);
    // Its own Trait's, where that gave one - as it is mended (natural-armor.mjs mendPlating).
    const own = scope.use?.sourceId ? worn.filter(item => item.flags["dbu-ttrpg"].grantedBy === scope.use.sourceId) : [];
    return (own.length ? own : worn).some(item => ((Number(item.system?.crafted?.breakLost) || 0) > 0) || Boolean(item.system?.crafted?.destroyed));
  },

  /** The Superior State's extra Damage not taken - Divine Physique (2). */
  superiorUnhurt: scope => (scope.data?.effects?.slots?.["superior.noExtraDamage"] === true)
    || (transformationQuestion("ignoresState", scope.data?.parent, "superior", 2) === true),

  /**
   * Majin Style's Default Costume, worn or broken, with Break Value to get back - "while wearing your Default Costume ...
   * If the piece of Apparel was broken, it stops being broken".
   */
  costumeMendable: scope => Boolean(scope.data?.defaultCostume?.mendable),

  /** Brought to 0 by their own effect - Revenge Bomber's. */
  ownDefeat: scope => Boolean(scope.data?.parent?.getFlag?.("dbu-ttrpg", "ownDefeat")),

  /** An even-numbered Combat Round - Genetic Focus: Saiyan (3)'s. In a Combat alone. */
  evenRound: () => Boolean(globalThis.game?.combat?.started) && ((Number(globalThis.game?.combat?.round) || 0) > 0)
    && (((Number(globalThis.game?.combat?.round) || 0) % 2) === 0),

  /** The Movement Maneuver used this Combat Round - Terrifying Speed (1)'s. In a Combat alone: no Round, none. */
  movedThisRound: scope => Boolean(globalThis.game?.combat?.started)
    && ((scope.data?.parent?.getFlag?.("dbu-ttrpg", "movedRound") ?? "")
      === `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`),

  /**
   * Survivalist (2): "While you are in a Battle Weather that you are not suffering the effects of" - one set on you, felt at
   * Tier 0 (Weather Resistant's, Brace's: "completely ignore the effects").
   */
  weatherUnfelt: scope => Boolean(scope.data?.battlefield?.weather?.id)
    && (Number(scope.data?.battlefield?.weather?.felt ?? NaN) === 0),

  /** The attack's first Critical Result, of its Strike and its Wound - `critical-scored`'s `strikeCritical` (Archetype Focus (2), once an attack). */
  firstCritical: scope => scope.context?.strikeCritical !== true,

  /** The attack whose roll answers this Moment is of that Foundation - `critical-scored`'s `foundation` (Archetype Focus's). */
  ofFoundation: (scope, name) => Boolean(scope.context?.foundation)
    && (String(scope.context.foundation).toLowerCase() === String(name?.value ?? name ?? "").toLowerCase()),

  /** Glass Genes (5) made on this declaration already, by Genetic Focus: Glass (4) - `glassForced`. */
  glassForcedCharge: scope => Boolean(scope.context?.glassForced),

  /** The roll that answered `critical-scored` was a Strike or a Wound Roll - its `rollKind` (Offensive Design's). */
  strikeOrWound: scope => ["strike", "wound"].includes(String(scope.context?.rollKind ?? "")),
  /** The Life Points a trade lost were that many base Tiers' worth or more - life-for-ki's `lostBT` (Shadow Dragon Genes'). */
  lostAtLeastBT: (scope, amount) => (Number(scope.context?.lostBT) || 0) >= (Number(amount?.value ?? amount) || 0),
  /** The Adaptation Points spent, as the Moment carries them, are that many or more (adaptation-on-roll, adaptation-on-hit). */
  spentAtLeast: (scope, amount) => (Number(scope.context?.spent) || 0) >= (Number(amount?.value ?? amount) || 0),
  /** Those on this Wound Roll or on its attack's Strike Roll, the more of the two (Arcosian Genes' Genetic Aggressor). */
  attackSpentAtLeast: (scope, amount) => Math.max(Number(scope.context?.spent) || 0, Number(scope.context?.strikeSpent) || 0)
    >= (Number(amount?.value ?? amount) || 0),
  /** The Natural Result the Moment carries is that or more - Demon Genes' 1d10 (demon-genes-rolled). */
  naturalAtLeast: (scope, amount) => (Number(scope.context?.natural) || 0) >= (Number(amount?.value ?? amount) || 0),
  /** The attack that dealt the Damage was a Signature Technique - damaged-opponent's `bySignature` (Earthling Genes'). */
  bySignatureTechnique: scope => Boolean(scope.context?.bySignature),
  /** The first Opponent that attack dealt Damage to (damaged-opponent's `firstOfAttack`): "an Opponent(s)", once an attack. */
  firstDamaged: scope => scope.context?.firstOfAttack === true,
  /** The attack that dealt the Damage was made through that Maneuver (damaged-opponent's `madeThrough`) - Unending Pressure (3)'s Coup de Grace. */
  madeThrough: (scope, id) => String(scope.context?.madeThrough ?? "") === String(id ?? ""),
  /** And an Attacking Maneuver's Strike Roll (Cerealian Genes'). */
  attackStrikeRolled: scope => (String(scope.context?.rollKind ?? "") === "strike") && Boolean(scope.context?.attackRoll),
  /** The attack rolled for is an Absolute Attack already (moment botch). */
  absoluteAlready: scope => Boolean(scope.context?.absolute),
  /** And an Attacking Maneuver's Wound Roll (Arcosian Genes', Konatsian Genes'). */
  attackWoundRolled: scope => (String(scope.context?.rollKind ?? "") === "wound") && Boolean(scope.context?.attackRoll),
  /** It was a Wound Roll, an attack's or an answer's (Primal Light (5)). */
  woundRolled: scope => String(scope.context?.rollKind ?? "") === "wound",
  /** And a Dodge Roll (Defensive Design's). */
  dodgeRolled: scope => String(scope.context?.rollKind ?? "") === "dodge",

  /** The Focused Foundation is that one - Archetype Focus's, said as `focused.<foundation>` (Archetype Defense's). */
  focusedOn: (scope, name) => scope.data?.effects?.slots?.[`focused.${String(name?.value ?? name ?? "").toLowerCase()}`] === true,

  /** The Maneuver this Moment names is an Attacking Maneuver or a Unique Ability - Reserved Combatant (3)'s. */
  attackOrUnique: scope => Boolean(scope.context?.maneuver?.attacking)
    || (scope.context?.maneuver?.tags ?? []).includes("uniqueAbility") || Boolean(scope.context?.maneuver?.uniqueType),

  /** The Surge this Moment is for was taken through the Surge Maneuver itself - Never Surrender (2)'s. */
  bySurgeManeuver: scope => scope.context?.surgeManeuver === true,

  /** 2+ Adaptation Points gained this Combat Round (moments-runtime.mjs stacksGained) - Biological Weapon (3)'s. */
  adaptationTwiceThisRound: scope => {
    const held = scope.data?.parent?.getFlag?.("dbu-ttrpg", "adaptationRound");
    return Boolean(globalThis.game?.combat?.started) && ((Number(held?.count) || 0) >= 2)
      && (held?.round === `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`);
  },

  /** A Snack eaten this Combat Round - Snack Motivated's. */
  snackThisRound: scope => (scope.data?.parent?.getFlag?.("dbu-ttrpg", "snackRound") ?? "")
    === `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`,

  /** Room for another stack of that Resource, whatever raises its ceiling - Power of the Hera's Power. */
  roomFor: (scope, name) => {
    const key = String(name ?? "").toLowerCase();
    const most = Number(resourceCeilingOf(key, scope.data?.parent ?? null)) || 0;
    return !most || ((Number(scope.data?.resources?.[key]?.stacks) || 0) < most);
  },

  /**
   * The attack that hit came from an Opponent - one not on their side of the scene (`attackerUuid`, being-hit's context).
   * Where it is not said whose, an Opponent's: Superior's 2(T) is what it was written for.
   */
  /**
   * The attack connects but its hit is not counted yet (`hitUncounted`, being-hit's context): a Duel's loser before they say Hit or Not hit
   * (chat.mjs, Hitting in Duels). What is for "an attack that hits you" waits on it - Armored's (the owner's, 2026-12-19: "ahi dice
   * explicitamente on hit"); what is for the Damage you receive does not.
   */
  hitUncounted: scope => Boolean(scope.context?.hitUncounted),

  /** The Clash lost was a Might Clash (`might`), or answered with one of those Saving Throws (clash-lost's). */
  clashWith: (scope, ...kinds) => kinds.map(kind => String(kind?.value ?? kind ?? "")).some(kind => (kind === scope.context?.clashCategory)
    || (Boolean(kind) && (kind === scope.context?.clashSave))),
  /** That Combat Condition on whoever makes the attack this Moment says; on one it hit; on the one it knocked through; on every one it targets; on an Opponent on the scene. */
  attackerSuffers: (scope, id) => suffers(globalThis.fromUuidSync?.(scope.context?.attackerUuid ?? ""), id, scope.data?.parent),
  struckSuffers: (scope, id) => (scope.context?.struck ?? []).map(uuid => globalThis.fromUuidSync?.(uuid))
    .some(who => who && areOpponents(who, scope.data?.parent) && suffers(who, id, scope.data?.parent)),
  knockedSuffers: (scope, id) => suffers(globalThis.fromUuidSync?.(scope.context?.knockedUuid ?? ""), id, scope.data?.parent),
  targetsAllSuffer: (scope, id) => (targets => (targets.length > 0) && targets.every(who => areOpponents(who, scope.data?.parent) && suffers(who, id, scope.data?.parent)))(
    targetActors(scope)),
  /** The Signature Technique used is a Copied one - I'm Shining!! (7)'s. */
  usingCopied: scope => Boolean(scope.context?.maneuver?.copied),
  /** An Energy Charge put on it as it is declared by that Trait - "through the second effect of Quick to Master" (Awoken Saiya Power (5)). */
  chargedThrough: (scope, id) => (name => Boolean(name) && [].concat(scope.context?.chargedBy ?? []).includes(name))(traitLookup(String(id?.value ?? id ?? ""))?.name),
  /** This Round's Inferior among its targets - Tuffle Hybrid (1)'s. */
  targetsInferior: scope => (inferior => Boolean(inferior?.uuid)
    && (inferior.round === `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`)
    && targetActors(scope).some(who => who?.uuid === inferior.uuid))(scope.data?.parent?.getFlag?.("dbu-ttrpg", "inferior")),
  /** One of its targets at least, an Opponent, suffering from it - "that target a Branded Opponent". */
  targetsAnySuffer: (scope, id) => targetActors(scope).some(who => areOpponents(who, scope.data?.parent) && suffers(who, id, scope.data?.parent)),
  /** The Weapon a Trait had you design (`grantsWeaponDesign`), one of it, in hand - by that Trait's id. */
  wieldsDesign: (scope, id) => Array.from(scope.data?.parent?.items ?? []).some(item => (item.type === "gear") && item.system?.equipped
    && !item.system?.crafted?.destroyed && (item.flags?.["dbu-ttrpg"]?.design === String(id?.value ?? id ?? ""))),
  opponentSuffers: (scope, id) => opponentsOnScene(scope.data?.parent).some(who => suffers(who, id, scope.data?.parent)),
  /** One you Studied (Intelligent Fighter (2)) at the end of the last Combat Round, on that side - `opponent` or `ally`. */
  studying: (scope, side) => transformationQuestion("studying", scope.data?.parent, String(side?.value ?? side ?? "")) === true,
  /** One entered now was entered from its Original Form (Cha-La Head Cha-La (4)): that Form in use before. */
  fromOriginal: scope => Boolean(scope.context?.fromOriginal),
  /** An effect of a State, by its number - or of a Combat Condition - a Trait of yours says to ignore (`ignoresState:`, `ignoresCondition:`). */
  ignoresState: (scope, id, effect) => transformationQuestion("ignoresState", scope.data?.parent, String(id?.value ?? id ?? ""), Number(effect?.value ?? effect) || 0) === true,
  ignoresCondition: (scope, id) => transformationQuestion("ignoresCondition", scope.data?.parent, String(id?.value ?? id ?? "")) === true,
  byOpponent: scope => {
    const uuid = scope.context?.attackerUuid ?? "";
    const self = scope.data?.parent;
    if (!uuid || !self) return true;
    if (uuid === self.uuid) return false;
    return areOpponents(self, globalThis.fromUuidSync?.(uuid));
  },

  /**
   * Tuffle-Raised (1), (2): knocked through a Health Threshold - or an Ally Defeated - by an Opponent's Attacking Maneuver: its maker
   * (`knockerUuid`, the threshold and ally-defeated Moments') not on your side of the scene.
   */
  /**
   * Knocked through a Health Threshold by Damage from an Attacking Maneuver - anybody's (`knockerUuid`, set only where an attack's Damage
   * did it: chat.mjs applyAttackDamage) - Concentrated Power of the Great Ape (5)'s.
   */
  knockedByAttack: scope => Boolean(scope.context?.knockerUuid),

  knockedByOpponent: scope => {
    const uuid = scope.context?.knockerUuid ?? "";
    const self = scope.data?.parent;
    if (!uuid || !self || (uuid === self.uuid)) return false;
    return areOpponents(self, globalThis.fromUuidSync?.(uuid));
  },

  /** At the Life Points they would be Defeated at, or below - Undying (2)'s "when you would have been Defeated". */
  atDefeat: scope => (Number(scope.data?.life?.value) || 0) <= (Number(scope.data?.life?.min) || 0),

  /** Intelligent Fighter (3): the one Defeated was the one you Studied, while it lasts. */
  defeatedStudied: scope => {
    const held = scope.data?.parent?.getFlag?.("dbu-ttrpg", "studied");
    const combat = globalThis.game?.combat;
    return Boolean(scope.context?.defeatedUuid) && (Array.isArray(held) ? held : [held]).some(studied =>
      (studied?.uuid === scope.context.defeatedUuid) && (studied.combatId === (combat?.id ?? "none"))
      && ((combat?.round ?? 0) <= (Number(studied.through) || 0)));
  },

  /** Demonic Skills: the one you knocked through was one you Studied, while it lasts - defeatedStudied's, for `knockedUuid`. */
  knockedStudied: scope => {
    const held = scope.data?.parent?.getFlag?.("dbu-ttrpg", "studied");
    const combat = globalThis.game?.combat;
    return Boolean(scope.context?.knockedUuid) && (Array.isArray(held) ? held : [held]).some(studied =>
      (studied?.uuid === scope.context.knockedUuid) && (studied.combatId === (combat?.id ?? "none"))
      && ((combat?.round ?? 0) <= (Number(studied.through) || 0)));
  },

  /** Surging (5): the one Defeated was your Focus. */
  defeatedFocus: scope => isFocusOf(scope.data?.parent, scope.context?.defeatedUuid ?? ""),

  /** Surging's second effect ignored this time - its (5)'s, Hocus Pocus (9)'s. */
  surgingSpared: scope => (scope.data?.parent?.getFlag?.("dbu-ttrpg", "surgingSpared") === true)
    // Focused Evil (2): "Ignore the second effect of the Surging State."
    || (scope.data?.effects?.slots?.["surging.noFatigue"] === true),

  /** Galaxy at the Brink (3): Greed of the Hera's 7th ignored at the start of this turn. */
  powerHeld: scope => (scope.data?.parent?.getFlag?.("dbu-ttrpg", "galaxyHold") ?? "")
    === `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`,

  /** An Ally (not a Minion) dealt Damage by one of your Attacking Maneuvers this Combat Round - Cutthroat Teamwork's. */
  allyHitThisRound: scope => (scope.data?.parent?.getFlag?.("dbu-ttrpg", "cutthroatAllyHit") ?? "")
    === `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`,

  /**
   * Initiative Advantage - Improved Initiative's: "If your Initiative Value is higher than that of all Opponents". Read off the
   * Combat's Combatants; every Opponent's rolled and lower, and at least one of them.
   */
  initiativeAdvantage: scope => initiativeAdvantageOf(scope.data?.parent),
  initiativeBehind: scope => initiativeBehindOf(scope.data?.parent),

  /** In a Grapple as the Grappled - Personal Space's. */
  grappledInGrapple: scope => Boolean(scope.data?.grapple?.partner) && (scope.data?.grapple?.role === "grappled"),

  /** In a Grapple, either side - Human Shield's. */
  inGrapple: scope => Boolean(scope.data?.grapple?.partner),

  /** In a Grapple as the Grappler - Judo Training's. */
  grappler: scope => Boolean(scope.data?.grapple?.partner) && (scope.data?.grapple?.role === "grappler"),

  /** Is this an even-numbered Combat Round - Born for Battle's. */
  // "While in your Normal State" - no Form, no Enhancement: always, while Transformations are not in this system (Disguised Shadow's).
  /** The Normal State: "not using an Enhancement or a Form" - a Null Stage is it (transformations.mjs inNormalState). */
  normalState: scope => transformationQuestion("normalState", scope.data?.parent) === true,
  /** "Treat the Superior State as the Raging State for the effects of the Raging Aspect" - a Trait of one in use (This is a Super Saiyan (3)). */
  superiorAsRaging: scope => transformationQuestion("superiorAsRaging", scope.data?.parent) === true,
  /** "Ignore the effects of the Rampaging Aspect" - a Trait had that says so (Controlled Monster (3), Overtaken (8)). */
  ignoresAspect: (scope, id) => transformationQuestion("ignoresAspect", scope.data?.parent, String(id?.value ?? id ?? "")) === true,
  // Natural Dragon: "you may increase your Size Category to Gigantic while you possess that stack of Absorption" - chosen as it was
  // gained (chat.mjs absorbCharacter), a stack still held.
  absorbedGigantic: scope => (scope.data?.parent?.flags?.["dbu-ttrpg"]?.absorbedGigantic === true)
    && ((Number(scope.data?.conditions?.["absorption-awakening"]) || 0) > 0),

  /** Is this character a Minion. */
  isMinion: scope => Boolean(scope.data?.minion),

  /** Does the Maneuver being resolved include this character as a target. */
  targets: (scope, who) =>
    (scope.context?.targets ?? []).some(t => matches(t, who, scope)),

  /** Does this attack's area cover them. */
  aoeHits: (scope, who) =>
    (scope.context?.area?.covered ?? []).some(t => matches(t, who, scope)),

  /** Is this Maneuver an attack aimed at them. */
  attacking: (scope, who) =>
    Boolean(scope.context?.attack) && matches(scope.context?.target, who, scope)
};

/** The targets of the Maneuver being resolved (context `targets`, else `target`), as Actors. */
/** The stacks of a Resource somebody may spend: those held, less those owed till an attack is over (`stacksOwed`, chat.mjs oweStacks). */
export function freeStacks(actor, resource) {
  const key = String(resource ?? "").toLowerCase();
  const own = name => ownFreeStacks(actor, name);
  return own(key) + payersOf(actor, key).reduce((sum, { name, each }) => sum + own(name) * each, 0);
}

/** Its own alone, without what else pays for it: held, less those owed - the Battle Born an attack owes too (`battleBornOwed`, by what pays each; "" the most held). */
export function ownFreeStacks(actor, resource) {
  const name = String(resource ?? "").toLowerCase();
  const held = each => Number(actor?.system?.resources?.[each]?.stacks) || 0;
  const owed = actor?.getFlag?.("dbu-ttrpg", "battleBornOwed");
  const born = ["battlebornwound", "battlebornstrike", "battleborndodge"];
  const unsaid = [...born].sort((a, b) => held(b) - held(a))[0];
  const bornOwed = Array.isArray(owed) ? owed.filter(each => (each === name) || (!each && (unsaid === name))).length : 0;
  return Math.max(0, held(name) - (Number(actor?.getFlag?.("dbu-ttrpg", "stacksOwed")?.[name]) || 0) - bornOwed);
}

/**
 * What else pays for stacks of a Resource spent: "can be spent through your effects as if they were 2 stacks of Overwhelm" (Maximum the Overwhelm (1)'s
 * Over-Maximum - `overwhelm.paidWith.overmaximum += 2;`): each such Resource, and how many of the other each of its stacks is.
 */
export function payersOf(actor, resource) {
  const lead = `${String(resource ?? "").toLowerCase()}.paidWith.`;
  return Object.entries(actor?.system?.effects?.slots ?? {}).filter(([slot, held]) => slot.startsWith(lead) && ((Number(held?.add) || 0) > 0))
    .map(([slot, held]) => ({ name: slot.slice(lead.length), each: Number(held.add) }));
}

/**
 * The Resources held once so many stacks of one are spent: its own first - they are the ones lost at a turn's end - and what else pays for the rest, as few
 * of those as it takes; what they cover past it is left of its own (1 Overwhelm and 1 Over-Maximum, 2 spent: the Over-Maximum, the Overwhelm kept).
 */
export function stacksTaken(actor, resource, count, bag = null) {
  const key = String(resource ?? "").toLowerCase();
  const held = { ...(bag ?? actor?.system?.resources ?? {}) };
  const take = (name, n) => {
    const left = (Number(held[name]?.stacks) || 0) - n;
    if (left > 0) held[name] = { ...held[name], stacks: left };
    else delete held[name];
  };
  const most = Number(held[key]?.stacks) || 0;
  let due = Math.max(0, (Number(count) || 0) - most), past = 0;
  for (const { name, each } of payersOf(actor, key)) {
    const used = Math.min(Math.ceil(due / each), Number(held[name]?.stacks) || 0);
    if (!used) continue;
    take(name, used);
    past = Math.max(0, used * each - due);
    due = Math.max(0, due - used * each);
  }
  const own = Math.max(0, Math.min(Number(count) || 0, most) - past);
  if (own) take(key, own);
  return held;
}

/** That Combat Condition on a Character, by its id - none, no. */
/**
 * Whether `who` suffers from that Combat Condition, for an effect of `by`'s: none counted for an Opponent's while Heart of Courage (5) lasts ("you are
 * not considered to be suffering from any Combat Conditions for the effects of your Opponents"), nor Guard Down with Directed Anger (1). A mark, which
 * is no Combat Condition, is always there.
 */
export function suffers(who, id, by = null) {
  const key = String(id?.value ?? id ?? "").toLowerCase();
  const held = who?.system?.conditions ?? {};
  if (!((Number(held[key]) || 0) > 0)) return false;
  const file = traitLookup?.(key);
  const combat = (file?.kind === "conditions") && (file.combatCondition !== false);
  const hidden = ((Number(held["courage-mark"]) || 0) > 0) || ((key === "guard-down") && (who.system.effects?.slots?.["conditions.guardDownHidden"] === true));
  return !(combat && hidden && by && (by.uuid !== who.uuid) && areOpponents(who, by));
}

function targetActors(scope) {
  const listed = scope.context?.targets ?? (scope.context?.target ? [scope.context.target] : []);
  return listed.map(each => (typeof each === "string") ? globalThis.fromUuidSync?.(each) : (each?.actor ?? each))
    .map(each => ((each?.documentName === "Actor") || !each?.actor) ? each : each.actor)
    .filter(each => each?.system);
}

/** A character reference can be a uuid, a name, or a Ruling's stored value. */
function matches(candidate, who, scope) {
  if (!candidate) return false;
  const wanted = scope.rulings?.[who] ?? who;
  const uuid = candidate.uuid ?? candidate;
  return (uuid === wanted) || (candidate.name === wanted);
}

/**
 * Evaluate a condition.
 *
 * @returns {boolean} False for anything it does not understand, having said so.
 */
export function evaluate(condition, scope) {
  if (!condition) return true;

  switch (condition.type) {
    case "compare": {
      const left = resolveAmount(condition.left, scope);
      const right = resolveAmount(condition.right, scope);
      switch (condition.op) {
        case "==": return left === right;
        case "!=": return left !== right;
        case "<": return left < right;
        case "<=": return left <= right;
        case ">": return left > right;
        case ">=": return left >= right;
        default:
          scope.errors?.push(`Unknown comparison "${condition.op}".`);
          return false;
      }
    }

    case "logical": {
      // Short-circuiting matters: the right side of an && may only be safe to read
      // because the left one held.
      if (condition.op === "&&") {
        return evaluate(condition.left, scope) && evaluate(condition.right, scope);
      }
      if (condition.op === "||") {
        return evaluate(condition.left, scope) || evaluate(condition.right, scope);
      }
      scope.errors?.push(`Unknown operator "${condition.op}".`);
      return false;
    }

    case "not":
      return !evaluate(condition.operand, scope);

    case "predicate": {
      const fn = PREDICATES[condition.name];
      if (!fn) {
        scope.errors?.push(`Unknown condition "${condition.name}".`);
        return false;
      }
      return Boolean(fn(scope, ...(condition.args ?? []).map(a => literal(a, scope))));
    }

    default:
      scope.errors?.push(`Unknown condition "${condition.type}".`);
      return false;
  }
}

/** A predicate's argument is usually a name rather than a number. */
function literal(arg, scope) {
  if (typeof arg === "string") return arg;
  if (arg?.type === "name") return arg.value;
  return resolveAmount(arg, scope);
}

// Amounts need to evaluate a condition for the ternary, and conditions need to resolve
// an amount to compare. Registering the evaluator breaks the cycle without either file
// importing the other twice.
useConditionEvaluator(evaluate);

export { PREDICATES };

/**
 * A condition written as text, as a `requires` line reads it - a header's "if ..." (transformations.mjs aspectsGivenTo's) - answered of a
 * character. Each text compiled once; one that does not compile is never met.
 */
const writtenConditions = new Map();
useTransformationQuestion("scriptCondition", (actor, text) => {
  const key = String(text ?? "");
  if (!writtenConditions.has(key)) {
    const { program, errors } = compile(`[passive]\nrequires ${key};`);
    writtenConditions.set(key, errors.length ? null : (program?.blocks?.[0]?.requires ?? null));
  }
  const requires = writtenConditions.get(key);
  return Boolean(requires) && (evaluate(requires, { data: actor?.system, context: {}, errors: [] }) === true);
});
