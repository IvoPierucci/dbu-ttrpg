import { holdersOf } from "./holders.mjs";
import { actsFreely, areAllies, isFocusOf, masterOf, minionsOf } from "./allies.mjs";
import { commandedNow, isMinion } from "./actor-types.mjs";
import { useLongRange } from "./aside.mjs";
import { guidanceRangeGap } from "./guidance.mjs";
import { applySlot, granted, permits } from "./effects/interpreter.mjs";
import { getTrait, printedLines, resourceLimits, traitsOfKind } from "./effects/traits.mjs";
import { featureAsks, withGranted } from "./signature.mjs";
import { customBuffBasicIsSignature, effectThreshold } from "./custom-buffs.mjs";
import { asksStamina, staminaForKi, staminaLeft } from "./adversary.mjs";
import { askKiPool, kiChipHtml, setKiChip, wireKiChips } from "./ki-pools.mjs";
import { pilotedVehicle as pilotedBy } from "./vehicle-crew.mjs";
import { racesOf } from "./fusion.mjs";
import { breakdownTable, floorLine, partLine } from "./breakdown.mjs";
import { optionalRule, profilesBought } from "./optional-rules.mjs";
import { powerThresholdOf } from "./gravity.mjs";

/**
 * Maneuvers: anything that spends an Action.
 *
 * Every Maneuver carries an Action Cost (which type of Action, and how many) and a
 * Ki Point cost, and some may only be used a limited number of times per Combat
 * Round or per Combat Encounter - written in their name as [x/Round] or
 * [x/Encounter].
 *
 * Nothing consumes this yet; it is the shared vocabulary the combat rules are built
 * on, kept in one place so the timing rules are stated once rather than restated at
 * each call site.
 *
 * @typedef {object} ManeuverDefinition
 * @property {string} name
 * @property {keyof MANEUVER_TYPES} type
 * @property {number} actionCost   How many Actions of the type's Action are spent.
 * @property {number} kiCost       Ki Points spent to use it.
 * @property {boolean} attacking  Whether it is an Attack, which is what Counter
 *                                Maneuvers may be used in response to.
 * @property {string} source      Where the Maneuver comes from - "Core Rule" for the
 *                                ones everyone has, and later a Talent, race or
 *                                Transformation for the rest.
 * @property {?{amount: number, per: "round"|"encounter"}} usageLimit
 * @property {boolean} requiresTarget  Whether a token must be targeted to use it.
 * @property {?{skill: string}} clash  Makes this a Skill Clash: both sides roll the
 *                                     named Skill and the higher total wins.
 * @property {?string} profile     Attack Profile, for an attacking Maneuver: a
 *                                 Profile id, or "any" to choose freely. Its
 *                                 Foundation is chosen when the attack is declared.
 */

/**
 * The four types of Maneuver. `action` names the Action a Maneuver of that type
 * spends; the types that resolve outside the Action economy spend none.
 */
export const MANEUVER_TYPES = Object.freeze({
  standard: {
    label: "Standard",
    action: "standard",
    /** Only on your own turn. */
    ownTurnOnly: true,
    /**
     * The default: a Maneuver is Standard unless it says otherwise.
     */
    isDefault: true
  },

  counter: {
    label: "Counter",
    action: "counter",
    ownTurnOnly: false,
    /**
     * Defensive. Unusable unless you are the target of an Attacking Maneuver, unless
     * the Maneuver itself says otherwise.
     */
    requiresBeingTargeted: true
  },

  instant: {
    label: "Instant",
    action: null,
    ownTurnOnly: false,
    /**
     * Occurs on any character's turn, between Standard Maneuvers - either after one
     * or in response to one, resolving before it.
     *
     * Two restrictions that a combat tracker has to enforce, since neither is
     * visible from the Maneuver itself:
     *  - it may only respond to a Standard Maneuver, never to any other type;
     *  - it may not be used if your previous Maneuver this turn was also an Instant,
     *    including when that Instant's effects led to another Maneuver being used.
     *
     * A Maneuver used "as an Instant Maneuver" ignores its usual Action Cost.
     */
    respondsTo: ["standard"]
  },

  /**
   * Applied onto another Maneuver rather than used on its own.
   *
   * "Sometimes, there are certain Maneuvers that can be applied onto other Maneuvers you
   * are doing." So it is never played from a list: it is offered as the Maneuver it
   * attaches to is declared, and what it attaches to is its Base Maneuver.
   *
   * Its Action Cost is spent in the Base Maneuver's own currency - a Modifier on a Counter
   * Maneuver costs Counter Actions - because it is part of doing that Maneuver rather than
   * a second thing done beside it.
   *
   * It does not count as a Maneuver used for the Instant rule. What you used is the Base
   * Maneuver, which records itself; a Modifier is how you used it.
   */
  modifier: {
    label: "Modifier",
    // Not a currency of its own. Which Actions it spends is the Base Maneuver's business.
    action: null,
    ownTurnOnly: false,
    appliedToAnother: true
  },

  outOfSequence: {
    label: "Out-of-Sequence",
    action: null,
    ownTurnOnly: false,
    /**
     * Resolves the moment its effect occurs, pausing every Maneuver already in
     * progress until it finishes. Counter Maneuvers and effects may still respond to
     * it as normal.
     *
     * Only one may occur from a single trigger: two effects that both fire on the
     * same trigger are a choice between them, not both.
     *
     * A Maneuver used "as an Out-of-Sequence Maneuver" ignores its usual timing and
     * Action Cost.
     */
    onePerTrigger: true
  }
});

/**
 * Attack Profiles. A Profile belongs to one or more Foundations, and each carries an
 * effect of its own - none of which are implemented yet.
 *
 * A Profile available in several Foundations does not fix which one an attack uses:
 * the Foundation is declared alongside the Profile when the attack is made, and it
 * is what decides the Damage Attribute behind the Wound roll.
 */
/**
 * How much of the target's Soak Value stands between them and the damage. A Profile
 * declares one, and it is what makes two attacks of the same Wound land differently.
 *
 * Each is numbered, because a Damage Category is arrived at by arithmetic: every
 * effect that raises or lowers it contributes a step, they are summed, and only the
 * sum is clamped. Clamping as you go would lose the difference between a Category
 * pushed to the ceiling and one pushed well past it - a +3 answered by a -2 must land
 * on Direct, not back on Standard.
 */
export const DAMAGE_CATEGORIES = Object.freeze({
  standard: { value: 1, label: "Standard", soakMultiplier: 1, summary: "Defended against with the full Soak Value." },
  direct: { value: 2, label: "Direct", soakMultiplier: 0.5, summary: "Ignores half of the Soak Value." },
  lethal: { value: 3, label: "Lethal", soakMultiplier: 0, summary: "Ignores the Soak Value entirely." }
});

const DAMAGE_CATEGORY_MIN = 1;
const DAMAGE_CATEGORY_MAX = 3;

/**
 * The Damage Category an attack ends up at: its Profile's, moved by the total of every
 * step for and against it, and only then held within range.
 */
export function resolveDamageCategory(baseCategory, shift = 0) {
  const base = DAMAGE_CATEGORIES[baseCategory]?.value ?? DAMAGE_CATEGORY_MIN;
  const value = Math.min(DAMAGE_CATEGORY_MAX, Math.max(DAMAGE_CATEGORY_MIN, base + shift));
  return Object.keys(DAMAGE_CATEGORIES).find(key => DAMAGE_CATEGORIES[key].value === value);
}

/**
 * The Profiles an Attacking Maneuver can be made with.
 *
 * `kiCost` is flat; `kiCostPerTier` is the "4(T)" notation and grows with the Tier of
 * Power, which is how every Profile but Simple is priced. Both are added to the
 * Maneuver's own cost - a Profile is what an attack pays for.
 *
 * `needs` names machinery a Profile leans on that the system does not have yet. It is
 * carried rather than left out so the Profile can still be chosen, priced and thrown:
 * what it says here is shown when it is picked, so nobody discovers at the table that
 * half of it did nothing.
 */
/**
 * The four things a Tail Attack's tail can be, one of which is chosen once and kept.
 *
 * A table rather than four branches, because what differs between them is small and
 * particular: which Profile it unlocks, what that costs on top of the Maneuver's own
 * price, and - for the one Profile that spans more than one Foundation - which Foundation
 * the entry pins it to.
 *
 * The surcharges are the entry's own numbers. Three of the four come to exactly what the
 * Profile lists once the Maneuver's 2(T) is added, which is a pattern the trait file
 * argues about and does not build on.
 */
export const TAIL_VARIANTS = Object.freeze({
  elongated: {
    label: "Elongated",
    profile: "sweeping",
    kiCostPerTier: 2,
    tip: "Sweeping Profile, for 2(T) more."
  },
  multiple: {
    label: "Multiple",
    profile: "combination",
    kiCostPerTier: 2,
    // "The Combination Profile of the Physical Foundation." The only Profile here that
    // belongs to more than one, and the only one the entry pins.
    foundation: "physical",
    tip: "Combination Profile of the Physical Foundation, for 2(T) more."
  },
  spiked: {
    label: "Spiked",
    profile: "crushing",
    kiCostPerTier: 4,
    tip: "Crushing Profile, for 4(T) more."
  },
  heavy: {
    label: "Heavy",
    profile: "powered",
    kiCostPerTier: 6,
    tip: "Powered Profile, for 6(T) more."
  }
});

/** The Profile a Tail Attack always has, whatever its variant is. */
export const TAIL_BASE_PROFILE = "simple";

/**
 * Which Profiles a Tail Attack may be made with, and what each of them adds to its price.
 *
 * Derived rather than stored, so the two can never disagree: one variant means one extra
 * Profile and one surcharge, and the Simple Profile is there either way.
 *
 * `variant` is "" when the choice has not been made yet and "none" when it was made and
 * declined. Both come to the same answer here - the Simple Profile alone - and they are
 * two states because only one of them is still worth asking about.
 */
export function tailProfiles(variant) {
  const chosen = TAIL_VARIANTS[variant];
  return {
    profileChoices: [TAIL_BASE_PROFILE, ...(chosen ? [chosen.profile] : [])],
    profileSurcharge: chosen ? { [chosen.profile]: chosen.kiCostPerTier } : {},
    profileFoundation: (chosen && chosen.foundation)
      ? { [chosen.profile]: chosen.foundation }
      : {}
  };
}

export const PROFILES = Object.freeze({
  // --- Multi-Foundation -----------------------------------------------------
  // "Profiles that don't belong to a specific Foundation. When using any of these, you
  // can decide which of the Foundations that Profile belongs to for the duration of
  // that Attacking Maneuver, including all the rules that are applied to Profiles of
  // that Foundation and using their Damage Attribute."
  //
  // That is already how the system reads them: the Foundation is chosen when the attack
  // is declared, the Damage Attribute follows from it, and the Foundation's own rules
  // are keyed off the Foundation rather than off the Profile - so a Simple attack
  // declared as Physical is bound by Melee Range exactly as a Crushing one is.

  simple: {
    label: "Simple",
    foundations: ["physical", "energy", "magic"],
    kiCost: 0,
    damageCategory: "standard",
    text: `
      Simple: A simple punch, kick, energy ball, or spell.
      –Foundations: All
      –Damage Category: Standard
      –KP Cost: 0
      –Effect: Reduce the starting TP Cost of a Signature Technique made with this Profile from 8 to 4.`,
    // Read where a Technique's TP is summed (technique.mjs `techniqueTP`): its start, and - specific
    // over general, the user's ruling - its floor too.
    techniqueStartTP: 4
  },

  combination: {
    label: "Combination",
    foundations: ["physical", "energy", "magic"],
    kiCostPerTier: 3,
    damageCategory: "standard",
    text: `
      Combination: A combination of several attacks done in sequence.
      –Foundations: All
      –Damage Category: Standard
      –KP Cost: 3(T)
      –Effect: After you hit an Opponent with this Attacking Maneuver but before
      you roll your Wound Roll, roll your Strike Roll for this Attacking Maneuver
      against the Dice Score of their Dodge Roll or Strike Roll (if they used the
      Parry option of the Defend Maneuver) an additional 3 times. For every additional
      time your Strike Roll exceeds their Dice Score, increase the Wound Roll by an
      additional 2(T).`,
    // Three more Strike Rolls after the hit and before the Wound Roll, each measured
    // against the defence the target already made - the same roll that lost the first
    // Clash, bonuses and all.
    followUps: { rolls: 3, woundPerHitPerTier: 2 },
  },

  launching: {
    label: "Launching",
    foundations: ["physical", "energy", "magic"],
    kiCostPerTier: 3,
    damageCategory: "standard",
    text: `
      Launching: An attack that sends enemies flying away from you.
      –Foundations: All
      –Damage Category: Standard
      –KP Cost: 3(T)
      –Effect: This Profile has multiple effects:
      * This Attacking Maneuver gains the Knockback Advantage for free (this does not
        increase the KP Cost, or the TP Cost if it is a Signature Technique).
      * Double any Collision Damage a Character suffers due to any movement resulting
        from this Attacking Maneuver's use of the Knockback Advantage.`,
    grantsAdvantage: "knockback",
    doublesCollisionDamage: true,
  },

  megaFlare: {
    label: "Mega Flare",
    foundations: ["physical", "energy", "magic"],
    kiCostPerTier: 4,
    damageCategory: "standard",
    text: `
      Mega Flare: By focusing as much energy as possible, this attack is highly
      destructive.
      –Foundations: All
      –Damage Category: Standard
      –KP Cost: 4(T)
      –Effect: This Profile has multiple effects:
      * The maximum number of Energy Charges for this Profile is 10.
      * For every Energy Charge applied to this Attacking Maneuver, increase the Wound
        Roll by 1(T).
      * If the number of Energy Charges applied to this Attacking Maneuver is 7+,
        increase the Damage Category by 1 Category.`,
    maxEnergyCharges: 10,
    woundPerChargePerTier: 1,
    categoryUpAtCharges: 7,
  },

  // --- Physical -------------------------------------------------------------
  // Every one of these is bound by the Foundation's own rule: a Physical Attack can
  // only be made against an Opponent within your Melee Range.

  blitz: {
    label: "Blitz",
    foundations: ["physical"],
    kiCostPerTier: 4,
    damageCategory: "standard",
    text: `
      Blitz: An attack made as part of a high-speed charge.
      –Damage Category: Standard
      –KP Cost: 4(T)
      –Effect: This Profile has multiple effects:
      * This Attacking Maneuver gains the Charging Assault Advantage for free (this
        does not increase the KP Cost, or the TP Cost if it is a Signature Technique).
      * If you move a number of Squares that exceeds your Normal Speed due to the
        effects of Charging Assault, increase the Wound Roll of that Attacking
        Maneuver by 1/2 of your Agility Modifier.
      * If this Attacking Maneuver is a Signature Technique, reduce the KP Cost by
        2(T).`,
    // "Gains the Charging Assault Advantage for free", and a Wound bonus of half your
    // Agility Modifier when that Advantage carried you past your Normal Speed.
    signatureDiscountPerTier: 2,
    // Named rather than restated. Charging Assault is a Signature Technique Advantage
    // in its own right, worth 10 TP to buy - this Profile is one way to it and a
    // Technique that bought it is another, and neither knows about the other. What they
    // share is the number the charge covered, and nothing else.
    grantsAdvantage: "charging-assault",
    // "If you move a number of Squares that exceeds your Normal Speed due to the
    // effects of Charging Assault", which is this Profile's own rule about somebody
    // else's Advantage - so it lives here, keyed off the same number.
    woundPerCharge: "halfAgilityBeyondNormalSpeed",
  },

  crushing: {
    label: "Crushing",
    foundations: ["physical"],
    kiCostPerTier: 6,
    damageCategory: "lethal",
    text: `
      Crushing: A heavy strike with the intent to break bones or cause internal damage.
      –Damage Category: Lethal
      –KP Cost: 6(T)
      –Effect: Only apply half of your Haste to the Strike Roll for this Attacking
      Maneuver.`,
    // Strike is Haste + Awareness, so this is a penalty of half the Haste that went
    // into it - taken off the roll rather than rebuilt, so anything else that changed
    // Strike is untouched.
    halfHasteOnStrike: true,
  },

  pinpoint: {
    label: "Pinpoint",
    foundations: ["physical"],
    kiCostPerTier: 4,
    damageCategory: "standard",
    text: `
      Pinpoint: Attacks made against pressure points, done through immense skill and
      precision.
      –Damage Category: Standard
      –KP Cost: 4(T)
      –Effect: This Profile has multiple effects:
      * This Attacking Maneuver ignores an amount of the target's Soak Value equal to
        your Insight Modifier.
      * If you score a Critical Result on the Strike Roll for this Attacking Maneuver,
        double your Insight Modifier for the duration of this Attacking Maneuver.`,
    ignoresSoakByInsight: true,
  },

  powered: {
    label: "Powered",
    foundations: ["physical"],
    kiCostPerTier: 8,
    damageCategory: "standard",
    text: `
      Powered: A single, powerful punch or kick charged to the brim with ki.
      –Damage Category: Standard
      –KP Cost: 8(T)
      –Effect: This Profile has multiple effects:
      * Apply your Damage Attribute an additional time for this Attacking Maneuver.
      * This Attacking Maneuver gains an Energy Charge.`,
    extraDamageAttribute: true,
    grantsEnergyCharge: 1,
  },

  soaring: {
    label: "Soaring",
    foundations: ["physical"],
    kiCostPerTier: 5,
    damageCategory: "direct",
    text: `
      Soaring: A physical attack that launches a concussive shock wave at a distant
      opponent.
      –Damage Category: Direct
      –KP Cost: 5(T)
      –Effect: This Attacking Maneuver has a Standard Line AoE.`,
    area: { shape: "line", magnitude: "standard" },
    // A shock wave "at a distant opponent": this is the Profile that specifies
    // otherwise, so the Melee Range the Physical Foundation demands does not bind it.
    ignoresMeleeRule: true,
  },

  sweeping: {
    label: "Sweeping",
    foundations: ["physical"],
    kiCostPerTier: 4,
    damageCategory: "standard",
    text: `
      Sweeping: Through a spinning kick, some kind of physical shock wave, or any other
      form of attack, the user strikes at multiple enemies simultaneously.
      –Damage Category: Standard
      –KP Cost: 4(T)
      –Effect: This Profile has multiple effects:
      * This Attacking Maneuver has a Minor Sphere AoE (centered on you).
      * Allies in this Attacking Maneuver's AoE are not targeted by this Attacking
        Maneuver.
      * If you deal Damage with this Attacking Maneuver, double the amount of
        Diminishing Defense stacks a target would receive from this Attacking Maneuver.`,
    area: { shape: "sphere", magnitude: "minor", centredOnSelf: true, sparesAllies: true },
    doublesDiminishingDefense: true,
  },

  // --- Energy ---------------------------------------------------------------
  // Bound by the Foundation's own rules: an Energy Attack reaches anywhere on the
  // Battlefield, and cannot be made at all with a Force Score below 3.

  beam: {
    label: "Beam",
    foundations: ["energy"],
    kiCostPerTier: 8,
    damageCategory: "direct",
    text: `
      Beam: A concentrated beam of energy that has incredible power.
      –Damage Category: Direct
      –KP Cost: 8(T)
      –Effect: This Attacking Maneuver gains an Energy Charge that does not count
      towards your maximum number of Energy Charges.`,
    // Not `grantsEnergyCharge`, which Powered uses and which is held to the Profile's
    // maximum along with every other Charge. This one is "an Energy Charge that does not
    // count towards your maximum", so it is added after the ceiling rather than under it.
    grantsUncappedEnergyCharge: 1
  },

  blast: {
    label: "Blast",
    foundations: ["energy"],
    kiCostPerTier: 5,
    damageCategory: "direct",
    text: `
      Blast: A cone-shaped wave of energy that can expand.
      –Damage Category: Direct
      –KP Cost: 5(T)
      –Effect: This Attacking Maneuver has a Cone AoE.`,
    // No Magnitude: the rule says "a Cone AoE" and names none, unlike Soaring's
    // "Standard Line AoE". Left unnamed rather than guessed at.
    area: { shape: "cone" }
  },

  clearing: {
    label: "Clearing",
    foundations: ["energy"],
    kiCostPerTier: 6,
    damageCategory: "standard",
    text: `
      Clearing: A huge surge of energy that strikes a large area.
      –Damage Category: Standard
      –KP Cost: 6(T)
      –Effect: This Profile has multiple effects:
      * Target a Square that is not at Long Range. This Attacking Maneuver has a Sphere
        AoE centered on your chosen Square.
      * The minimum Natural Result for the Strike Roll for this Attacking Maneuver is 5
        (if your Natural Result is less than 5, it becomes 5). This is applied after
        rolling and applying any increases to your Natural Result.`,
    // Centred on a Square rather than on a character, which is the first Profile to do
    // so - who that covers is the table's to agree, as with every other Area.
    area: { shape: "sphere", centredOnSquare: true },
    // "The minimum Natural Result for the Strike Roll is 5", applied last, after the die
    // and after anything that moved it.
    minimumNatural: 5
  },

  concentrated: {
    label: "Concentrated",
    foundations: ["energy"],
    kiCostPerTier: 10,
    damageCategory: "lethal",
    text: `
      Concentrated: A further concentrated beam that carries the ability to penetrate
      through all defenses.
      –Damage Category: Lethal
      –KP Cost: 10(T)
      –Effect: This Profile has multiple effects:
      * This Attacking Maneuver has a Line AoE.
      * Ignore 1/2 of your target's Damage Reduction.
      * The AoE for this Attacking Maneuver cannot have a Magnitude larger than Standard,
        nor can it have an AoE applied to it other than the Line AoE.`,
    // No Magnitude here either: the text says "a Line AoE" and names none, so it is
    // Standard by default - which is also exactly where the cap below holds it.
    area: { shape: "line" },
    // "Ignore 1/2 of your target's Damage Reduction" - a fraction of theirs rather than
    // an amount of your own, so it cannot go through `damageReduction.pierced`, which is
    // a number the attacker brings.
    ignoresHalfDamageReduction: true,
    // "The AoE cannot have a Magnitude larger than Standard, nor can it have an AoE
    // applied to it other than the Line AoE." Carried rather than enforced: nothing in
    // the system changes an attack's Area yet, so there is nothing here to refuse. The
    // day something does, this is what it has to ask.
    areaLocked: { magnitude: "standard" }
  },

  cutting: {
    label: "Cutting",
    foundations: ["energy"],
    kiCostPerTier: 6,
    damageCategory: "direct",
    text: `
      Cutting: A disk or small arc of energy focused to possess a cutting edge.
      –Damage Category: Direct
      –KP Cost: 6(T)
      –Effect: This Profile has multiple effects:
      * On the Strike Roll for this Attacking Maneuver, if you do not score a Critical
        Result, then you score a Botch Result regardless of the Natural Result.
      * On a Critical Result for the Strike Roll of this Attacking Maneuver, increase the
        Damage Category by 1 Category.
      * On the Wound Roll for this Attacking Maneuver, the Critical Target is 5 (ignoring
        the usual limit).`,
    // All or nothing on the Strike: anything short of a Critical Result is a Botch,
    // whatever the Natural Result was.
    botchUnlessCritical: true,
    // And a Critical is worth a Damage Category, which is settled per target because the
    // defence has its own say in the same sum.
    categoryUpOnCriticalStrike: 1,
    // On the Wound Roll only, and "ignoring the usual limit" - the floor a character's
    // own Critical Target is held to.
    woundCriticalTarget: 5
  },

  wave: {
    label: "Wave",
    foundations: ["energy"],
    kiCostPerTier: 6,
    damageCategory: "direct",
    text: `
      Wave: An attack that strikes down a number of enemies lined up together.
      –Damage Category: Direct
      –KP Cost: 6(T)
      –Effect: Target a Square that is not at Long Range. This Attacking Maneuver has
      a Line AoE centered on your chosen Square, pointing in any cardinal direction of
      your choice.`,
    // Which cardinal direction the Line points is the player's to pick, and who it
    // covers the table's to agree - but that is true of every Area here, and the tip
    // already says it for all of them. `needs` is for machinery the system lacks, and
    // this is not that: nothing is missing, the answer simply belongs to the table.
    area: { shape: "line", centredOnSquare: true }
  },

  // --- Magic ----------------------------------------------------------------
  // The Elemental Profiles. Bound by the Foundation's own rules: a Magic Attack reaches
  // anywhere on the Battlefield, and cannot be made at all with a Magic Score below 3.

  elementalDark: {
    label: "Elemental (Dark)",
    foundations: ["magic"],
    kiCostPerTier: 2,
    damageCategory: "standard",
    text: `
      Elemental (Dark): Using the powers of darkness, you launch powerful, demonic spells
      at your opponents. Burn your own life to empower your spell.
      –Damage Category: Standard
      –KP Cost: 2(T)
      –Effect: This Profile has multiple effects:
      * When making a Ki Wager for this Attacking Maneuver, you may spend your Life Points
        instead of your Ki Points (reduce your Capacity as if you spent Ki Points as usual).
      * Any Squares occupied by Character(s) who take Damage from this Attacking Maneuver
        have their Light Level reduced by 1 Level until the start of your next turn. If
        this Attacking Maneuver has an AoE, then all Squares within the AoE have their
        Light Level reduced by 1 Level instead until the start of your next turn instead.
      * If this Attacking Maneuver has the Elemental (Light) Profile applied to it,
        increase the Wound Rolls by 2(T).`,
    // "You MAY spend your Life Points instead" - offered beside the wager, never forced.
    // The Capacity goes either way, which is the part in brackets.
    wagerFromLife: true,
    // A Level off the Light of everybody it Damages, until the attacker's next turn
    // starts: a stack of Darkened, whose file says which way it moves the Level.
    squareMark: { condition: "darkened", stacks: 1 },
    // "+2(T) Wound with Elemental (Light)" is read where a Multi-Profile Technique carries both
    // (technique-attack.mjs). The AoE sentence is the card's area marking (chat.mjs `markArea`).
  },

  // Glass Tribe's: "You gain access to the Glass Profile" (Body of Glass) - offered only where `profile.glass` is allowed.
  glass: {
    label: "Glass",
    foundations: ["physical", "energy", "magic"],
    kiCostPerTier: 2,
    damageCategory: "standard",
    text: `
      Glass: Your attack is made out of or covered in glass, slicing through your enemies’ defenses.
      –Foundations: All
      –Damage Category: Standard
      –KP Cost: 2(T)
      –Effect: For every 2 Energy Charges applied to this Attacking Maneuver, increase its Wound Roll by 1(T) and its
      Damage Category by 1 Category (max. +2 Categories).`,
    accessSlot: "profile.glass",
    // 1(T) Wound each 2 Energy Charges (chat.mjs profileWoundParts); a Category each, 2 at most (profileCategoryShift).
    perTwoCharges: { categoryMax: 2 }
  },

  time: {
    label: "Time",
    foundations: ["physical", "energy", "magic"],
    kiCostPerTier: 10,
    damageCategory: "standard",
    text: `
      Time: You slow the flow of time around your opponent.
      –Foundations: All
      –Damage Category: Standard
      –KP Cost: 10(T)
      –Effect: If you deal Damage to an Opponent with this Attacking Maneuver, they gain a stack of the Slowed Combat Condition until the
      end of your next turn and the Guard Down Combat Condition until the end of this turn.`,
    // Given by an effect alone (Time Control (1)).
    accessSlot: "profile.time",
    // Damage dealt: each of these on the one dealt it, on the attacker's clock (chat.mjs) - `thisTurn` this turn's end, not the next's.
    onDamage: [{ condition: "slowed", stacks: 1, edge: "end" }, { condition: "guard-down", stacks: 1, edge: "end", thisTurn: true }]
  },

  destruction: {
    label: "Destruction",
    foundations: ["physical", "energy", "magic"],
    kiCostPerTier: 10,
    damageCategory: "lethal",
    text: `
      Destruction: You erode away at the target until nothing remains.
      –Foundations: All
      –Damage Category: Lethal
      –KP Cost: 10(T)
      –Effect: This Profile has multiple effects:
      * Any Damage dealt by this Attacking Maneuver also reduces the Maximum Life Points of that Character for the remainder of the
        Combat Encounter. If a Character’s Maximum Life Points are reduced to 0, they are erased from existence.
      * This Attacking Maneuver gains an Energy Charge.`,
    // Given by an effect alone.
    accessSlot: "profile.destruction",
    grantsEnergyCharge: 1,
    // The Damage it deals, off their Maximum Life Points too (chat.mjs erodeMaxLife).
    erodesMaxLife: true
  },

  barrierBlow: {
    label: "Barrier Blow",
    foundations: ["physical", "energy", "magic"],
    kiCostPerTier: 4,
    damageCategory: "standard",
    text: `
      Barrier Blow: Through judicious use of energy barriers in combat, you encase your opponent and cause them lasting harm.
      –Foundations: All
      –Damage Category: Standard
      –KP Cost: 4(T)
      –Effect: Apply your Base Die an additional time to the Wound Roll of this Attacking Maneuver (you cannot score a Botch Result on this
      additional Base Die, but you can score a Critical Result – if you score a Critical Result on both Base Dice for this Attacking Maneuver,
      apply the Critical Result Extra Dice an extra time (for a total of being applied twice) but this only counts as scoring a single Critical
      Result for your effects), and increase the Wound Roll by 1/4 (rounded up) of your Might.`,
    // Given by an effect alone.
    accessSlot: "profile.barrierBlow",
    // The Base Die once more on its Wound Roll (chat.mjs woundDice, rollSide), and 1/4 of the Might, rounded up (profileWoundParts).
    woundBaseDieAgain: true,
    mightOnWound: 0.25
  },

  elementalEarth: {
    label: "Elemental (Earth)",
    foundations: ["magic"],
    kiCostPerTier: 4,
    damageCategory: "direct",
    text: `
      Elemental (Earth): Using the powers of earth, you launch chunks of stone at your
      opponent that batter their defenses.
      –Damage Category: Direct
      –KP Cost: 4(T)
      –Effect: This Attacking Maneuver gains the effects of the Bludgeoning Weapon
      Category as if this Attacking Maneuver was made with a Weapon, even if it was
      Unarmed. Apply the effects of the Staggering Quality as if this Attacking Maneuver
      was made with a Weapon, even if it was Unarmed.`,
    // Borrowed from the Weapons: Bludgeoning's effects, as though made with one - and the
    // Staggering Quality, which Bludgeoning possesses anyway and is gained once.
    borrowsCategory: "bludgeoning"
  },

  elementalFire: {
    label: "Elemental (Fire)",
    foundations: ["magic"],
    kiCostPerTier: 8,
    damageCategory: "direct",
    text: `
      Elemental (Fire): Using the powers of fire, you launch plumes of flames at your
      opponent that break down their defenses.
      –Damage Category: Direct
      –KP Cost: 8(T)
      –Effect: This Profile has multiple effects:
      * If you knock an Opponent through a Health Threshold, they gain a stack of the
        Broken Combat Condition until the end of your next turn.
      * Any Squares occupied by Character(s) who take Damage from this Attacking Maneuver
        become Aflame (see — Environmental Qualities, Battle Environments) until the start
        of your next turn. If this Attacking Maneuver has an AoE, then all Squares within
        the AoE become Aflame until the start of your next turn instead.`,
    // A stack of Broken for knocking somebody through a Threshold, until the end of the
    // attacker's next turn.
    onThreshold: { condition: "broken", stacks: 1 },
    // Their Square is Aflame until the start of the attacker's next turn: the Ignited mark,
    // whose file names the Quality it stands for.
    squareMark: { condition: "ignited", stacks: 1 },
  },

  elementalIce: {
    label: "Elemental (Ice)",
    foundations: ["magic"],
    kiCostPerTier: 8,
    damageCategory: "direct",
    text: `
      Elemental (Ice): Using the power of ice, you create frigid winds of icy projectiles
      to assault your opponents and try to freeze them in place!
      –Damage Category: Direct
      –KP Cost: 8(T)
      –Effect: This Profile has multiple effects:
      * If you knock an Opponent through a Health Threshold, they gain a stack of the
        Slowed Combat Condition until the end of your next turn.
      * Any Squares occupied by Character(s) who take Damage from this Attacking Maneuver
        become Frozen (see — Environmental Qualities, Battle Environments) until the start
        of your next turn. If this Attacking Maneuver has an AoE, then all Squares within
        the AoE become Frozen until the start of your next turn instead.`,
    // Fire's shape exactly, with Slowed for Broken and Frozen for Aflame.
    onThreshold: { condition: "slowed", stacks: 1 },
    squareMark: { condition: "frosted", stacks: 1 },
  },

  elementalLight: {
    label: "Elemental (Light)",
    foundations: ["magic"],
    kiCostPerTier: 2,
    damageCategory: "standard",
    text: `
      Elemental (Light): Using the powers of light, you create constructs or shattered
      fragments of light to assault your foes. The more energy spent, the more lethal the
      spell.
      –Damage Category: Standard
      –KP Cost: 2(T)
      –Effect: This Profile has multiple effects:
      * This Attacking Maneuver gains the Full Wager Advantage for free (this does not
        increase the KP Cost, or the TP Cost if it is a Signature Technique).
      * Any Squares occupied by Character(s) who take Damage from this Attacking Maneuver
        have their Light Level increased by 1 Level until the start of your next turn. If
        this Attacking Maneuver has an AoE, then all Squares within the AoE have their
        Light Level increased by 1 Level instead until the start of your next turn instead.
      * If this Attacking Maneuver has the Elemental (Dark) Profile applied to it,
        increase the Strike Roll by 1(T).`,
    // Full Wager for free, the way Launching grants Knockback: added to the attack's
    // Advantages when it is declared, and read by the wager's ceiling in the same dialog
    // the Profile is picked in.
    grantsAdvantage: "full-wager",
    // Dark's mirror: a stack of Brightened, a Level up.
    squareMark: { condition: "brightened", stacks: 1 },
  },

  elementalLightning: {
    label: "Elemental (Lightning)",
    foundations: ["magic"],
    kiCostPerTier: 8,
    damageCategory: "direct",
    text: `
      Elemental (Lightning): Using the powers of lightning, you electrocute an opponent.
      –Damage Category: Direct
      –KP Cost: 8(T)
      –Effect: This Profile has multiple effects:
      * If you knock an Opponent through a Health Threshold, they gain the Impediment
        Combat Condition until the end of your next turn.
      * Any Squares occupied by Character(s) who take Damage from this Attacking Maneuver
        become Electrified (see — Environmental Qualities, Battle Environments) until the
        start of your next turn. If this Attacking Maneuver has an AoE, then all Squares
        within the AoE become Electrified until the start of your next turn instead.`,
    // Fire's shape again, with Impediment and Electrified.
    onThreshold: { condition: "impediment", stacks: 1 },
    squareMark: { condition: "crackling", stacks: 1 },
  },

  elementalMetal: {
    label: "Elemental (Metal)",
    foundations: ["magic"],
    kiCostPerTier: 8,
    damageCategory: "lethal",
    text: `
      Elemental (Metal): Using the powers of magnetism, you manipulate metal and slam it
      against your enemies to bypass their guard.
      –Damage Category: Lethal
      –KP Cost: 8(T)
      –Effect: Any Squares occupied by Character(s) who take Damage from this Attacking
      Maneuver become Metallic (see — Environmental Qualities, Battle Environments). If
      this Attacking Maneuver has an AoE, then all Squares and Features within the AoE
      become Metallic and gain the Dangerous Environment Quality or the Sharp Feature
      Quality respectively. Any Squares or Features that become Metallic through this
      effect have their Hardness Rank increased to 3 if it was lower.`,
    // No "until" anywhere in it: the Square is metal from now on. So not a mark with a
    // clock but the Quality itself, put on the list the player ticks - which is where a
    // Square's lasting Qualities live, and where the player takes it off on moving away.
    //
    // "Their Hardness Rank increased to 3 if it was lower" is Metallic's own floor,
    // `hardnessMin: 3` in its file, which the ground's Rank already answers to.
    squareQuality: "metallic",
    // With an AoE: "all Squares and Features within the AoE become Metallic and gain the Dangerous
    // Environment Quality or the Sharp Feature Quality respectively" - the Squares' here, the
    // Features' the table's (nothing here holds a Feature).
    areaSquareQualities: ["metallic", "dangerous"],
    areaNote: "Features in it become Metallic, with the Sharp Quality and a Hardness Rank of 3 at least.",
  },

  elementalPlantlife: {
    label: "Elemental (Plantlife)",
    foundations: ["magic"],
    kiCostPerTier: 3,
    damageCategory: "standard",
    text: `
      Elemental (Plantlife): Using the powers of nature, you conjure a series of
      entangling vines, trees, or other flora.
      –Damage Category: Standard
      –KP Cost: 3(T)
      –Effect: This Profile has multiple effects:
      * This Attacking Maneuver gains the Staggering Attack Advantage for free (this does
        not increase the KP Cost, or the TP Cost if it is a Signature Technique).
      * After using this Attacking Maneuver (regardless of if you hit your target(s) or
        deal damage), you may create a Feature occupying an unoccupied Square of your
        choice adjacent to the target(s) of this Attacking Maneuver. This Feature has a
        Hardness Rank of 1 and the Splintering Feature Quality. If this Attacking Maneuver
        possessed an AoE, you may instead fill all of the unoccupied Squares within that
        AoE with Features that possess a Hardness Rank of 1 and the Splintering Feature
        Quality.`,
    // A Feature on a Square is the table's, as every Feature is: which Square, and whether
    // to make it at all ("you may"). What the system can do is say what it is made of, on
    // the card, so nobody has to go back to the entry to find out.
    createsFeature: { hardnessRank: 1, quality: "splintering" },
    // Staggering Attack for free, the way Launching grants Knockback: added to the
    // attack's Advantages when it is declared, and never counted towards its TP.
    grantsAdvantage: "staggering-attack"
  },

  elementalPoison: {
    label: "Elemental (Poison)",
    foundations: ["magic"],
    kiCostPerTier: 8,
    damageCategory: "direct",
    text: `
      Elemental (Poison): Using the powers of poison, you shoot a stream of potent venom
      at your enemies to weaken them.
      –Damage Category: Direct
      –KP Cost: 8(T)
      –Effect: This Profile has multiple effects:
      * If you knock an Opponent through a Health Threshold, they gain the Poisoned Combat
        Condition until the end of your next turn.
      * Any Squares occupied by Character(s) who take Damage from this Attacking Maneuver
        become Poisoned (see — Environmental Qualities, Battle Environments) until the
        start of your next turn. If this Attacking Maneuver has an AoE, then all Squares
        within the AoE become Poisoned until the start of your next turn instead.`,
    // Fire's shape again, with Poisoned and the Poisonous Quality.
    onThreshold: { condition: "poisoned", stacks: 1 },
    squareMark: { condition: "tainted", stacks: 1 },
  },

  elementalWater: {
    label: "Elemental (Water)",
    foundations: ["magic"],
    kiCostPerTier: 8,
    damageCategory: "direct",
    text: `
      Elemental (Water): Using the powers of water, you strike with waves of potent water
      to knock them over.
      –Damage Category: Direct
      –KP Cost: 8(T)
      –Effect: This Profile has multiple effects:
      * If you knock an Opponent through a Health Threshold, they gain the Prone Combat
        Condition.
      * Any Squares occupied by Character(s) who take Damage from this Attacking Maneuver
        become the Bog Environment (see — Battle Environments) until the start of your
        next turn. If this Attacking Maneuver has an AoE, then all Squares within the AoE
        become the Bog Environment until the start of your next turn instead.`,
    // Prone with no "until": knocked down, and up again the way anybody gets up. So no
    // clock - which is what `untimed` says.
    onThreshold: { condition: "prone", stacks: 1, untimed: true },
    // The Square turned into another Environment rather than given a Quality: the Flooded
    // mark, whose file says what it `becomes`.
    squareMark: { condition: "flooded", stacks: 1 },
  },

  elementalWind: {
    label: "Elemental (Wind)",
    foundations: ["magic"],
    kiCostPerTier: 4,
    damageCategory: "direct",
    text: `
      Elemental (Wind): Using the powers of the wind, this attack is able to blow away
      opponents with great force.
      –Damage Category: Direct
      –KP Cost: 4(T)
      –Effect: This Attacking Maneuver gains the effects of the Slashing Weapon Category
      as if this Attacking Manuever was made with a Weapon, even if it is Unarmed.`,
    // Earth's shape: the whole effect is borrowed from the Weapons. "Manuever" is the
    // entry's own spelling, kept as printed.
    borrowsCategory: "slashing"
  }
});

/**
 * The Super Profiles: "an additional Profile that is applied in addition to your usual
 * Profiles". One at most on an Attacking Maneuver, its own Ki Point Cost added to the Profile's
 * (and to the Minimum), and not applied at all when its Prerequisite is not met.
 *
 * `prerequisite` is written in the Requirement language technique.mjs reads (see
 * `requirementHolds`); `prerequisiteText` is the entry's own words for the card. The flags
 * after them are read where the attack is rolled, the way a Profile's own are.
 */
export const SUPER_PROFILES = Object.freeze({
  "all-out": {
    label: "All Out",
    kiCostPerTier: 2,
    prerequisite: "threshold:injured",
    prerequisiteText: "Your Life Points are below the Injured Health Threshold.",
    wagersAll: true, emptiesCapacity: true, failsSteadfast: true,
    text: `
      All Out: Every drop of your power poured into a single attack!
      –KP Cost: 2(T)
      –Prerequisite: Your Life Points are below the Injured Health Threshold.
      –Effect: This Profile has multiple effects:

      * You must Ki Wager all of your Ki Points on this Attacking Maneuver. This Ki Wager ignores your Capacity, but the amount of Ki Points spent cannot exceed your Max Capacity.
      * After using this Attacking Maneuver, set your Capacity to 0 and change any successes on Steadfast Checks for the Health Thresholds that you are below to failures (meaning that you suffer from the Health Threshold Penalties as if you failed those Steadfast Checks).`
  },
  "cataclysmic-attack": {
    label: "Cataclysmic Attack",
    kiCostPerTier: 4,
    prerequisite: "aoe",
    prerequisiteText: "This Attacking Maneuver has an AoE.",
    wholeBattlefield: true,
    text: `
      Cataclysmic Attack: Your attack possesses enough destructive force to reach the horizons.
      –KP Cost: 4(T)
      –Prerequisite: This Attacking Maneuver has an AoE.
      –Effect: The AoE for this Attacking Maneuver covers the entire Battlefield.`
  },
  "complete-annihilation": {
    label: "Complete Annihilation",
    kiCostPerTier: 2,
    prerequisite: "charges>=3",
    prerequisiteText: "This Attacking Maneuver possesses 3+ Energy Charges.",
    extraDamageAttribute: true, undyingHalf: true, silencesDefeat: true,
    text: `
      Complete Annihilation: Thanks to the deadly energy infused into this attack, almost nobody can survive it.
      –KP Cost: 2(T)
      –Prerequisite: This Attacking Maneuver possesses 3+ Energy Charges.
      –Effect: This Profile has multiple effects:

      * Apply your Damage Attribute an additional time.
      * If a target of this Attacking Maneuver is in the Undying State, increase the amount of Damage they receive by 1/2.
      * If an Opponent is Defeated by this Attacking Maneuver, they cannot activate any effects with the Triggered/Defeated Keyword.`
  },
  "genki": {
    label: "Genki",
    kiCostPerTier: 0,
    // Energy Gathering is a Unique Ability now, but nothing yet reads "you possess" one as a Prerequisite; it does not
    // block until something does.
    prerequisite: "",
    prerequisiteText: "You possess the Energy Gathering Unique Ability.",
    genki: true,
    text: `
      Genki: By combining the power of nature and your Allies, you create the strongest technique.
      –KP Cost: N/A
      –Prerequisite: You possess the Energy Gathering Unique Ability.
      –Effect: When making this Attacking Maneuver, lose all stacks of Lifeforce. For each stack of Lifeforce lost through this effect, increase your Wound Roll by 2(bT).

      While you have declared an Attacking Maneuver with this Super Profile for the effects of Energy Charge, if an Ally would give you Ki Points through the Empower Maneuver, instead of gaining those Ki points, you gain an additional Ki Wager that does not count towards your Capacity equal to 1/2 of those Ki Points.`
  },
  "giga-flare": {
    label: "Giga Flare",
    kiCostPerTier: 0,
    prerequisite: "profile:megaFlare",
    prerequisiteText: "This Attacking Maneuver possesses the Mega Flare Profile.",
    gigaFlare: { maxActions: 2, chargesPerAction: 2, kiPerTierPerAction: 2 },
    text: `
      Giga Flare: Forcing even more energy into your attack, you unleash a force of pure destruction.
      –KP Cost: 2(T) per Action spent through its effects
      –Prerequisite: This Attacking Maneuver possesses the Mega Flare Profile.
      –Effect: Spend up to 2 Actions. For each Action spent, this Attacking Maneuver gains 2 Energy Charges.`
  },
  "karmic": {
    label: "Karmic",
    kiCostPerTier: 2,
    prerequisite: "alignment",
    prerequisiteText: "Z-Soul Alignment is not Neutral",
    karmic: true,
    text: `
      Karmic: This attack deals far more damage to enemies whose moral code opposes your own.
      –KP Cost: 2(T)
      –Prerequisite: Z-Soul Alignment is not Neutral
      –Effect: Increase the Damage Category by 1 Category against Characters who have an opposing Z-Soul. If that Opponent’s Z-Soul Alignment is ‘Pure’, apply this bonus twice.`
  },
  "multi-profile": {
    label: "Multi-Profile",
    kiCostPerTier: 0,
    prerequisite: "",
    prerequisiteText: "N/A.",
    multiProfile: true,
    text: `
      Multi-Profile: By combining two separate types of attacks, you create something new.
      –KP Cost: Varies
      –Prerequisite: N/A.
      –Effect: Select a different Profile you have access to when applying this Super Profile. Apply that Profile to this Attacking Maneuver, but do not apply its Ki Point Cost. That Attacking Maneuver is also considered to be of that Profile. The Ki Point Cost of this Super Profile varies depending on the Ki Point Cost of the selected Profile:

      * =< 4(T). The Ki point Cost of Multi-Profile is 1(T).
      * 5(T) ~ 7(T). The Ki point Cost of Multi-Profile is 2(T).
      * >= 8(T). The Ki point Cost of Multi-Profile is 3(T).`
  },
  "super-beam": {
    label: "Super Beam",
    kiCostPerTier: 2,
    prerequisite: "profile:beam",
    prerequisiteText: "This Attacking Maneuver possesses the Beam Profile.",
    superBeam: true, chargeCategories: 1,
    text: `
      Super Beam: This attack is the most powerful beam of energy you can muster.
      –KP Cost: 2(T)
      –Prerequisite: This Attacking Maneuver possesses the Beam Profile.
      –Effect: This Super Profile has multiple effects:

      * This Attacking Maneuver gains a Line AoE.
      * Increase the Line AoE by 1 Magnitude for every 2 Energy Charges applied to this Attacking Maneuver.
      * Increase the Dice Category of the Extra Dice gained from your Energy Charges by 1 Dice Category.`
  },
  "super-combination": {
    label: "Super Combination",
    kiCostPerTier: 2,
    prerequisite: "profile:combination",
    prerequisiteText: "This Attacking Maneuver possesses the Combination Profile.",
    superCombination: true,
    text: `
      Super Combination: A true all-out barrage, with this attack, you pummel your enemy until they stop moving.
      –KP Cost: 2(T)
      –Prerequisite: This Attacking Maneuver possesses the Combination Profile.
      –Effect: You may spend any number of additional Actions when using this Signature Technique. For each Action spent:

      * Apply a rank of the Alotta Lotta Attacks and Peppering Blows Advantages (this may allow you to exceed the maximum).
      * Apply an Energy Charge to this Attacking Maneuver.`
  },
  "super-launch": {
    label: "Super Launch",
    kiCostPerTier: 2,
    prerequisite: "profile:launching",
    prerequisiteText: "This Attacking Maneuver possesses the Launching Profile.",
    superLaunch: true,
    text: `
      Super Launch: This attack is so potent, it knocks away any opponent regardless of their strength.
      –KP Cost: 2(T)
      –Prerequisite: This Attacking Maneuver possesses the Launching Profile.
      –Effect: This Super Profile has multiple effects:

      * You automatically succeed the Might Clash for the effects of the Knockback Advantage.
      * Upon moving a Character through the effects of the Knockback Advantage, reduce their Life Points by the amount of Squares they would move through its effects (even if they do not move that number of Squares).`
  },
  "weather-maximizer": {
    label: "Weather Maximizer",
    kiCostPerTier: 4,
    prerequisite: "has:weather-calling",
    prerequisiteText: "This Attacking Maneuver possesses the Weather Calling Advantage.",
    weatherTier: 3,
    text: `
      Weather Maximizer: By unleashing your full power, you create catastrophic environmental changes.
      –KP Cost: 4(T)
      –Prerequisite: This Attacking Maneuver possesses the Weather Calling Advantage.
      –Effect: The Battle Weather created by the Weather Calling Advantage is Cataclysmic.`
  }
});

/**
 * What a Foundation demands of an attack made with it, beyond the Damage Attribute.
 *
 * Each Foundation has rules of its own. Physical is the one written so far: "Physical
 * Attacks can only be made against Opponents within your Melee Range, unless specified
 * otherwise."
 */
export const FOUNDATION_NOTES = Object.freeze({
  physical: "Physical Attacks can only be made against Opponents within your Melee "
    + "Range, unless specified otherwise.",
  energy: "Energy Attacks can be made against an Opponent at any distance from you "
    + "within the Battlefield (unless they possess an AoE). You cannot use an Energy "
    + "Attack if your Force Score is below 3.",
  magic: "Magic Attacks can be made against an Opponent at any distance from you within "
    + "the Battlefield (unless they possess an AoE). You cannot use a Magic Attack if "
    + "your Magic Score is below 3."
});

export const FOUNDATION_RULES = Object.freeze({
  physical: { meleeOnly: true },
  // "You cannot use an Energy Attack if your Force Score is below 3." The Score, not the
  // Modifier - the two part company early and this one names the Score.
  energy: { minimum: { attribute: "force", score: 3 } },
  // And the same shape for Magic, which asks for its own Attribute: "you cannot use a
  // Magic Attack if your Magic Score is below 3."
  //
  // The Profiles themselves are not here yet - they have effects strange enough to need
  // a rule of their own explained first - but what the Foundation demands of the
  // attacker stands without them, and a Multi-Foundation Profile declared as Magic is
  // bound by it today.
  magic: { minimum: { attribute: "magic", score: 3 } }
});

/**
 * Power of Movement (2): "When using any type of applicable Signature Technique that has gained at least 2 Energy Charges from
 * the Energy Charge Maneuver, you may spend 2(T) Ki Points to add the Charging Assault Advantage to that Signature Technique for
 * the duration of that Attacking Maneuver." The Technique being charged, 2 Charges on it: asked, once a Round - the Advantage
 * on this attack, its Ki paid with it (`powerOfMovementKi`).
 */
async function askPowerOfMovement(actor, maneuver) {
  const charging = actor?.system?.charging;
  if (!maneuver?.signature || maneuver.signatureTechnique || (actor?.system?.effects?.slots?.["powerOfMovement.assault"] !== true)
    || !charging?.maneuverId || (charging.maneuverId !== maneuver.itemId) || ((Number(charging.charges) || 0) < 2)
    || (maneuver.advantages ?? []).includes("charging-assault")) return maneuver;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "powerOfMovementRound") === round) return maneuver;
  // Spent by an effect, no Ki Point Cost: the Tier of Power as it is.
  const ki = 2 * Math.max(1, Number(actor.system.tierOfPower) || 1);
  if ((Number(actor.system.ki?.value) || 0) < ki) return maneuver;
  const yes = await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${actor.name} - Power of Movement` },
    content: `<p data-tooltip="Once a Round">${ki} Ki: Charging Assault on this attack?</p>`, rejectClose: false });
  if (!yes) return maneuver;
  await actor.setFlag("dbu-ttrpg", "powerOfMovementRound", round);
  return { ...maneuver, advantages: withGranted(maneuver.advantages, "charging-assault"), powerOfMovementKi: ki };
}

/**
 * Whether this character may make an attack with this Foundation at all.
 *
 * Apart from reach, which is its own question and its own answer: this one is about the
 * character rather than about where the target is standing.
 *
 * The Foundation's name is passed in rather than looked up, for the reason declareAttack
 * takes the whole Foundation table as an argument: this module stays clear of the data
 * model, and importing it here to read one label pulled the model into every harness
 * that loads a Maneuver.
 *
 * @returns {null|string} null if they may, otherwise why they may not
 */
/**
 * Whether a Profile is one of this character's Favored Elements - "a selected Profile with 'Elemental' in the name gained
 * through an effect", written `favored.<profile> = true`.
 */
export function favoredElement(actor, profile) {
  if (!profile || !/^elemental/.test(String(profile))) return false;
  return (actor?.system?.effects?.slots?.[`favored.${profile}`] === true)
    // Or an Elemental Tool's, wielded (`asksElement: true`): "While wielding this Weapon, that Element becomes a Favored Element."
    || Array.from(actor?.items ?? []).some(item => (item.type === "gear") && item.system?.equipped && !item.system.crafted?.destroyed
      && (item.system.crafted?.element === profile) && (getTrait(item.system.crafted.activeCategory || item.system.crafted.category)?.asksElement === true));
}

/**
 * A Favored Element's Damage Attribute: "You may use your Force Modifier as the Damage Attribute for your Favored
 * Element(s)" - taken where it is the higher, nothing else having named one.
 */
export function favoredDamage(actor, declared) {
  if (!declared || declared.damageAttribute) return declared;
  // Magic Warrior (2): "You may use your Magic Modifier as the Damage Attribute for all Physical and Energy Attacks" - taken
  // where it is the higher, as a Favored Element's Force is.
  if (["physical", "energy"].includes(declared.foundation) && (actor?.system?.effects?.slots?.["magicWarrior.damage"] === true)) {
    const magic = Number(actor.system.attributes?.magic?.mod) || 0;
    const force = Number(actor.system.attributes?.force?.mod) || 0;
    if (magic > force) return { ...declared, damageAttribute: { label: "Magic Modifier (Magic Warrior)", value: magic } };
  }
  // "You may use your Personality Modifier as the Damage Attribute for Attacking Maneuvers" (`damageAttribute.may.<attribute>`), with what its Wound
  // Roll gains where it is used (`damageAttribute.mayWound.<attribute>` - Inherited Love (2)(3)): taken where, between them, it is the higher.
  const mine = Number(actor?.system?.attributes?.[FOUNDATION_ATTRIBUTE[declared.foundation] ?? "magic"]?.mod) || 0;
  const slotsNow = actor?.system?.effects?.slots ?? {};
  for (const attribute of Object.keys(slotsNow).filter(key => key.startsWith("damageAttribute.may.") && (slotsNow[key] === true)).map(key => key.slice(20))) {
    const value = (Number(actor.system.attributes?.[attribute]?.mod) || 0) + (Number(slotsNow[`damageAttribute.mayMore.${attribute}`]?.add) || 0);
    const more = Math.max(0, Number(slotsNow[`damageAttribute.mayWound.${attribute}`]?.add) || 0);
    if (value + more <= mine) continue;
    const label = `${attribute.charAt(0).toUpperCase()}${attribute.slice(1)} Modifier`;
    const named = (slotsNow[`damageAttribute.mayWound.${attribute}`]?.parts ?? []).map(part => part.source).find(Boolean) || label;
    return { ...declared, damageAttribute: { label, value },
      ...(more ? { woundExtra: [...(declared.woundExtra ?? []), { label: named, value: more }] } : {}) };
  }
  if (!favoredElement(actor, declared.profile)) return declared;
  const force = Number(actor?.system?.attributes?.force?.mod) || 0;
  const own = Number(actor?.system?.attributes?.[FOUNDATION_ATTRIBUTE[declared.foundation] ?? "magic"]?.mod) || 0;
  return (force > own) ? { ...declared, damageAttribute: { label: "Force Modifier (Favored Element)", value: force } } : declared;
}

/** The Trait that gave this Technique (`grantedBy`, full-power.mjs techniqueItemsFrom), as its file - null for any other. */
function giverTraitOf(actor, maneuver) {
  const item = maneuver?.itemId ? actor?.items?.get?.(maneuver.itemId) : null;
  const giver = item?.flags?.["dbu-ttrpg"]?.grantedBy ? actor.items.get(item.flags["dbu-ttrpg"].grantedBy) : null;
  return giver ? getTrait(giver.flags?.["dbu-ttrpg"]?.sourceId ?? "") : null;
}

/**
 * Villainous Form (1): "You may use either your Force or Magic Modifier for the Damage Attribute of your Evil Techniques" - the Trait that
 * gave the Technique says which (`givenTechniqueAttribute: force/magic`), the higher taken where it is not the Foundation's own.
 */
export function givenTechniqueAttribute(actor, declared, maneuver) {
  if (!declared || declared.damageAttribute) return declared;
  const choices = String(giverTraitOf(actor, maneuver)?.givenTechniqueAttribute ?? "").split("/").map(part => part.trim().toLowerCase()).filter(Boolean);
  if (!choices.length) return declared;
  const best = choices.map(key => ({ key, value: Number(actor.system.attributes?.[key]?.mod) || 0 })).sort((a, b) => b.value - a.value)[0];
  if (best.key === (FOUNDATION_ATTRIBUTE[declared.foundation] ?? "force")) return declared;
  return { ...declared, damageAttribute: { label: `${best.key.charAt(0).toUpperCase()}${best.key.slice(1)} Modifier`, value: best.value } };
}

/**
 * Villainous Form (3): "you may spend Evil Points equal to 1/2 of the Ki Point Cost for that Attacking Maneuver instead of paying the Ki Point
 * Cost" - the Resource the giving Trait names (`givenTechniquePaidWith: evilpoints`), or "".
 */
export function givenTechniquePayment(actor, maneuver) {
  return String(giverTraitOf(actor, maneuver)?.givenTechniquePaidWith ?? "").trim();
}

/** Which Attribute each Foundation's Damage is, for the one comparison above. */
const FOUNDATION_ATTRIBUTE = Object.freeze({ physical: "force", energy: "force", magic: "magic" });

export function whyNotThisFoundation(actor, foundation, name = foundation) {
  const required = FOUNDATION_RULES[foundation]?.minimum;
  if (!required) return null;
  // Magic Warrior (1): "You gain access to all Energy Profiles" - whatever the Force Score.
  if ((foundation === "energy") && (actor?.system?.effects?.slots?.["magicWarrior.energyAccess"] === true)) return null;

  const score = actor?.system?.attributes?.[required.attribute]?.score ?? 0;
  if (score >= required.score) return null;

  const label = required.attribute.charAt(0).toUpperCase() + required.attribute.slice(1);
  // "An Energy Attack" but "A Magic Attack". One Foundation hid this and the second one
  // found it - the article is the only word in the sentence that depends on the name.
  const article = /^[aeiou]/i.test(name) ? "An" : "A";
  return `${article} ${name} Attack needs a ${label} Score of ${required.score}. `
    + `${actor.name} has ${score}.`;
}

/**
 * How many empty Squares lie between two tokens.
 *
 * Zero means they are touching - adjacent, which is what Melee Range is before a Size
 * or an effect widens it. Measured between the footprints rather than between centres,
 * because a Gigantic character occupies 4x4 Squares and reaching them means reaching
 * the nearest of those, not the middle of them.
 *
 * Chebyshev, so a diagonal costs the same as a straight line: the rules count Squares,
 * and a Square touched at the corner is touched.
 *
 * @returns {number|null} null when it cannot be measured - no token, or two scenes.
 */
export function squaresBetween(a, b) {
  if (!a || !b || (a.parent?.id !== b.parent?.id)) return null;

  const grid = a.parent?.grid?.size ?? canvas?.grid?.size;
  if (!grid) return null;

  // In Squares, with the footprint each token actually covers.
  const box = t => ({
    x: t.x / grid, y: t.y / grid,
    w: t.width ?? 1, h: t.height ?? 1
  });
  const one = box(a);
  const two = box(b);

  const gap = (p, q, pSize, qSize) => Math.max(0, Math.max(p - (q + qSize), q - (p + pSize)));
  return Math.max(
    Math.ceil(gap(one.x, two.x, one.w, two.w)),
    Math.ceil(gap(one.y, two.y, one.h, two.h))
  );
}

/**
 * How far away somebody is, in Squares, counted the way the rules count them.
 *
 * `squaresBetween` answers how many Squares lie *between* two tokens - zero when they
 * are touching - and the rules count the target's own Square as the first one. So a
 * character standing next to you is 1 Square away and the two numbers differ by one,
 * which is exactly the sort of thing that gets a range band off by one and is why this
 * is written down rather than done at each call site.
 *
 * Height counts too: "For every difference in rank of High Environment, for which normal
 * Battle Environments are considered to be Rank 0, treat the Opponent as if they are 8
 * additional Squares away from you." The ranks are on both sheets.
 *
 * @returns {number|null} null when it cannot be measured - no token, or two scenes.
 */
export function squaresAway(actor, target) {
  const flat = flatSquaresAway(actor, target);
  return (flat === null) ? null : flat + (heightRanksBetween(actor, target) * SQUARES_PER_HEIGHT_RANK);
}

/** "8 additional Squares away" for each rank of High Environment between you. */
export const SQUARES_PER_HEIGHT_RANK = 8;

/** The distance on the map alone, before any height is added. */
export function flatSquaresAway(actor, target) {
  const from = actor?.getActiveTokens?.(false, true)?.[0];
  const to = target?.getActiveTokens?.(false, true)?.[0];
  const between = squaresBetween(from, to);
  return (between === null) ? null : between + 1;
}

/** How many ranks of High Environment lie between two characters. */
export function heightRanksBetween(actor, target) {
  const rank = who => Math.max(0, Number(who?.system?.battlefield?.highEnvironment) || 0);
  return Math.abs(rank(actor) - rank(target));
}

/**
 * "Characters are considered to be at Long Range, from your Character's perspective, if
 * they are 9+ Squares away from your Character."
 *
 * From your perspective, which is why it takes both of you: it is a fact about the gap
 * rather than about either of you, and a Profile that tells you to target a Square "not
 * at Long Range" is measuring from the character choosing it.
 */
export const LONG_RANGE_SQUARES = 9;

/**
 * Combat at Different Sizes: how many Size Categories `a` is larger than `b` - negative when smaller. Read off the
 * prepared Size, so whatever moved it (Liquid, the Micro Band) is counted.
 */
export function sizeDifference(a, b) {
  return (Number(a?.system?.size?.steps) || 0) - (Number(b?.system?.size?.steps) || 0);
}

/**
 * Size Categories between them for Gigantic Grip: Wrestler (1)'s "Treat your Size Category as if it was 1 larger for the
 * effects of Gigantic Grip" on either side - and Resilient Foe (4)'s, one more: two different effects.
 */
export function gripDifference(a, b) {
  const wrestler = actor => (Number(actor?.system?.effects?.slots?.["wrestler.grip"]?.add) || 0);
  return sizeDifference(a, b) + wrestler(a) - wrestler(b);
}

/** "For every Size Category after Large" / "greater than Large you are" - Enormous 1, Gigantic 2, Colossal 3. */
export function sizesAboveLarge(actor) {
  return Math.max(0, (Number(actor?.system?.size?.steps) || 0) - 1);
}

/**
 * Size and Movement: "If a Character's effect moves you" - smaller than them, "increase the amount of Squares you move
 * by 1(bT) for each Size Category smaller"; larger, "reduce ... by 1(bT) for each Size Category larger" - either way no
 * more than 3(bT). The Squares, and what changed them.
 */
export function sizedMovement(moved, by, squares) {
  const steps = Math.max(-3, Math.min(3, sizeDifference(by, moved)));
  const change = steps * Math.max(1, Number(moved?.system?.baseTierOfPower) || 1);
  return { squares: Math.max(0, squares + change), change };
}

/**
 * What a Maneuver priced "for each Action spent" comes to: its price as many times, and what is taken off it - or put on it - once, not for each
 * Action (the owner's, 2026-12-27: Diving into Instinct (3) on a Divine Pulse of 2).
 */
export function kiCostForActions(maneuver, declared, actor, actions = 1) {
  const times = maneuver?.kiPerAction ? Math.max(1, Number(actions) || 1) : 1;
  if (times === 1) return maneuverKiCost(maneuver, declared, actor);
  return maneuverKiCost({ ...maneuver, ...Object.fromEntries(["kiCost", "kiCostPerTier", "kiCostPerBaseTier"].map(key => [key, (Number(maneuver[key]) || 0) * times])) },
    declared, actor);
}

/**
 * Whether this target is at Long Range from this character. Longer Sight: "For every Size Category greater than Large
 * you are, increase the number of Squares until an Opponent is at Long Range by 2."
 */
export function atLongRange(actor, target) {
  // Second Sight: "If you are targeting a Character at Long Range, they are not considered to be at Long Range for your
  // Attacking Maneuvers and effects."
  if (secondSightOn(actor, target)) return false;
  const away = squaresAway(actor, target);
  // Unmeasurable is not far: out of combat there are no Squares, and a rule about them
  // cannot be enforced where there are none - the same answer the Melee Range gives.
  // And what an effect moves it by (`longRange.squares` - a Custom Buff's "Long Range Distance": 9 + the buff).
  return (away === null) ? false : (away >= (LONG_RANGE_SQUARES + (2 * sizesAboveLarge(actor))
    + (Number(actor?.system?.effects?.slots?.["longRange.squares"]?.add) || 0)));
}

useLongRange(atLongRange);

/** Whether this character watches that one through Second Sight: its mark, on their own clock. */
export function secondSightOn(actor, target) {
  return Boolean(target) && (actor?.system?.timed ?? []).some(entry => (entry?.kind === "condition")
    && (entry.key === "second-sight-mark") && (entry.on === target.uuid));
}

/**
 * "Reduce your Strike Rolls against any Character at Long Range by 2(bT)."
 *
 * Against a Character, so it belongs to the pairing and not to the roll: one Strike Roll
 * can reach several people at several distances, and what it is worth against each of
 * them is not the same number.
 */
export const LONG_RANGE_PENALTY_PER_BASE_TIER = 2;

export function longRangePenalty(actor, target) {
  if (!atLongRange(actor, target)) return 0;
  // Evolved Right Eye: "You cannot suffer from the Long Range Penalty."
  if (actor?.system?.effects?.slots?.["longRange.ignore"] === true) return 0;
  return LONG_RANGE_PENALTY_PER_BASE_TIER * (actor?.system?.baseTierOfPower ?? 1);
}

/**
 * Whether a Physical Attack can reach this target at all.
 *
 * "Physical Attacks can only be made against Opponents within your Melee Range, unless
 * specified otherwise." Melee Range is the adjacent Squares, widened by Size - an
 * Enormous character reaches one Square further, a Colossal one six - and by anything
 * written against the `meleeRange` Slot.
 *
 * Answers null - allowed - whenever the distance cannot be known. Neither character
 * being on a scene is the ordinary case out of combat, and a rule about Squares cannot
 * be enforced where there are none.
 *
 * @returns {null|string} null if it may be made, otherwise why it may not
 */
export function whyNotInReach(actor, target, { foundation, profile, advantages = [], area = null, technique = null } = {}, extra = 0) {
  // Illusion Smash: "treat them as if they were on a Square adjacent to you" - for the use it is part of. Portal
  // Creation's Portals, gone through.
  if (actor?._portalTo?.has?.(target?.uuid) || actor?._throughPortal) return null;
  if (!FOUNDATION_RULES[foundation]?.meleeOnly) return null;
  if (PROFILES[profile]?.ignoresMeleeRule) return null;
  // Secret of the Self-Centered (9): "Your Physical Attacks that do not possess an AoE can target Opponents outside of your Melee Range".
  if ((actor?.system?.effects?.slots?.["physical.anyRange"] === true) && !(area ?? technique?.area ?? PROFILES[profile]?.area)) return null;
  // Charging Assault: "you may move up to your Boosted Speed in a straight line towards your Opponent
  // before any rolls, as long as your Movement would end with them in your Melee Range." The move is
  // the player's, on the map, so where the target stands now is no reason to refuse (the user's
  // ruling) - Blitz's, granted, the same.
  if ((advantages ?? []).includes("charging-assault")) return null;
  // `extra` is what the Weapon it is made with adds for it - Extending's 3.
  return whyNotWithinMelee(actor, target, "A Physical Attack", extra);
}

/**
 * Rubbery Body's 7th: "When making any type of Physical Attacking Maneuver or Grapple Maneuver, you may increase your
 * Melee Range by 3 Squares for the duration of that Maneuver." Asked only where it matters - the target past the Melee
 * Range and within the stretch - so a yes is the player's choice and never a click for nothing.
 *
 * @param {string|null} refusal  why it does not reach as it is
 * @param {(more: number) => string|null} recheck  the same question with `more` Squares on
 * @returns {Promise<{why: string|null, stretched: boolean}>}
 */
export async function stretchReach(actor, refusal, recheck, what) {
  if (!refusal) return { why: null, stretched: false };
  const stretch = Number(actor?.system?.effects?.slots?.["meleeRange.stretch"]?.add) || 0;
  if (!stretch || recheck(stretch)) return { why: refusal, stretched: false };
  // Set Automatic on its Trait (Rubbery Body's 7th effect): taken without asking.
  const { reactiveFor, momentOf } = await import("./effects/registry.mjs");
  if (reactiveFor(actor).some(entry => (momentOf(entry.program.blocks?.[0]) === "stretch") && entry.armed)) {
    return { why: null, stretched: true };
  }
  const yes = await foundry.applications.api.DialogV2.confirm({
    classes: ["dbu-dialog"], window: { title: `${what} - Melee Range +${stretch}` },
    content: `<p data-tooltip="${Handlebars.escapeExpression((await import("./racial.mjs")).traitEffectLine(actor, "rubbery-body", 7)
      || (await import("./racial.mjs")).traitEffectLine(actor, "namekian-biology", 4) || refusal)}">Stretch: Melee Range +${stretch} for this Maneuver?</p>`,
    rejectClose: false
  });
  return yes ? { why: null, stretched: true } : { why: refusal, stretched: false };
}

/**
 * Elongated Tail's 1st: "If you would use the Tail Attack Maneuver, increase your Melee Range by 1 Square for the duration
 * of that Attacking Maneuver. If your Size Category is greater than Large, instead increase your Melee Range by 1 for every
 * Category you are greater than Large." How many Squares, or 0 without it.
 */
export function tailReachSquares(actor) {
  if (actor?.system?.effects?.slots?.["tail.elongated"] !== true) return 0;
  const keys = Object.keys(actor.constructor?.SIZES ?? actor.system?.constructor?.SIZES ?? {});
  const above = keys.length ? (keys.indexOf(actor.system?.size?.key ?? "medium") - keys.indexOf("large")) : 0;
  return Math.max(1, above);
}

/**
 * Elongated Tail's reach, asked as Rubbery Body's stretch is: only where it matters - the Tail Attack aimed past the Melee
 * Range and within the reach - Triggered asked, Automatic taken.
 *
 * @returns {Promise<{why: string|null, extra: number}>}
 */
export async function tailReach(actor, refusal, recheck, what) {
  const extra = tailReachSquares(actor);
  if (!refusal || !extra || recheck(extra)) return { why: refusal, extra: 0 };
  const { reactiveFor, momentOf } = await import("./effects/registry.mjs");
  if (reactiveFor(actor).some(entry => (momentOf(entry.program.blocks?.[0]) === "tail-reach") && entry.armed)) {
    return { why: null, extra };
  }
  const yes = await foundry.applications.api.DialogV2.confirm({
    classes: ["dbu-dialog"], window: { title: `${what} - Melee Range +${extra}` },
    content: `<p>Elongated Tail: Melee Range +${extra} for this Tail Attack?</p>`,
    rejectClose: false
  });
  return yes ? { why: null, extra } : { why: refusal, extra: 0 };
}

/**
 * Burrowed Strike's 1st: "When making a Physical Attack, you may target any Opponent within the Standard Environment who
 * is not at Long Range for that Attacking Maneuver, ignoring Cover." Asked only where it is what reaches: past the Melee
 * Range, the target on the ground of the Standard Environment, not at Long Range.
 *
 * @returns {Promise<{why: string|null, burrowed: boolean}>}
 */
export async function burrowReach(actor, target, refusal, what) {
  if (!refusal || !target || (actor?.system?.effects?.slots?.["burrowed.strike"] !== true)) return { why: refusal, burrowed: false };
  const { environmentIdOf, isAirborne, STANDARD_ENVIRONMENT } = await import("./environments.mjs");
  const { getTrait } = await import("./effects/traits.mjs");
  if ((environmentIdOf(target.system, getTrait) !== STANDARD_ENVIRONMENT) || isAirborne(target.system)
    || atLongRange(actor, target)) return { why: refusal, burrowed: false };
  // Set Automatic on its Trait (Burrowed Strike's 1st effect): through the ground without asking.
  const { reactiveFor, momentOf } = await import("./effects/registry.mjs");
  if (reactiveFor(actor).some(entry => (momentOf(entry.program.blocks?.[0]) === "burrow") && entry.armed)) {
    return { why: null, burrowed: true };
  }
  const yes = await foundry.applications.api.DialogV2.confirm({
    classes: ["dbu-dialog"], window: { title: `${what} - Burrowed Strike` },
    content: `<p data-tooltip="${Handlebars.escapeExpression((await import("./racial.mjs")).traitEffectLine(actor, "burrowed-strike", 1)
      || "Their Cover is not counted. The Opponents on a Square adjacent to you may Exploit it.")}">`
      + `Through the ground at ${Handlebars.escapeExpression(target.name)}?</p>`,
    rejectClose: false
  });
  return yes ? { why: null, burrowed: true } : { why: refusal, burrowed: false };
}

/**
 * Revenge Bomber's 2nd: "When using an Attacking Maneuver of the Clearing Profile, you may apply the Self-Explosion
 * Disadvantage to that Attacking Maneuver to apply the Final Chance Advantage to that Attacking Maneuver (even if it is not
 * an Ultimate Signature Technique)." Once an Encounter. Final Chance's own choice with it: below the Injured Health
 * Threshold, Life Points to 0 for as much Ki Wager. Added free (the user's): no TP, no KP.
 */
export async function askRevengeBomber(actor, declared) {
  if (!declared || (declared.profile !== "clearing") || declared.finalChanceLife
    || (actor?.system?.effects?.slots?.["revenge.finalChance"] !== true)) return declared;
  const combatId = game.combat?.id ?? "none";
  if (actor.getFlag?.("dbu-ttrpg", "revengeBomber") === combatId) return declared;
  const life = Math.max(0, Number(actor.system.life?.value) || 0);
  const below = ["injured", "critical"].includes(effectThreshold(actor)) && (life > 0);
  const buttons = [
    ...(below ? [{ action: "all", label: `Yes - Life Points to 0, +${life} Ki Wager` }] : []),
    { action: "yes", label: below ? "Yes - keep the Life Points" : "Yes" },
    { action: "no", label: "No" }
  ];
  const choice = await declareQuestion(actor, declared, { key: "revengeBomber", slot: "revenge.finalChance", kind: "choice", none: "no", title: "Revenge Bomber",
    text: "Self-Explosion and Final Chance", tip: "Self-Explosion: the Sphere is centred on you. Once an Encounter.",
    options: buttons.map(button => ({ value: button.action, label: button.label })),
    fallback: () => foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: "Revenge Bomber" },
      content: `<p data-tooltip="Self-Explosion: the Sphere is centred on you. Once an Encounter.">Self-Explosion and Final Chance?</p>`,
      buttons, rejectClose: false }) });
  if (!["all", "yes"].includes(choice)) return declared;
  await actor.setFlag("dbu-ttrpg", "revengeBomber", combatId);
  return { ...declared, selfExplosion: true, ...((choice === "all") ? { finalChanceLife: life } : {}) };
}

/**
 * A question an effect asks as an attack is declared (the ask* chain, use-maneuver.mjs declarationAsks) - the attack window's to answer
 * (the user's, 2026-12-03). `spec`: {key, kind: "confirm" | "choice" | "amount" | "picks", title, text, tip, options, max, count, none, who, place,
 * on, reprobe, slot, trait, fallback} - `place` "options" for a row of the Options' Other section; `on` a box ticked to begin with; `reprobe` its
 * answer changing what else is asked (the window probed again); `slot` the Slot that offers it (or `trait`: [id, n]) - its effect's
 * printed line the row's hover, before `tip`; `fallback` the question's own window where it has one.
 *   - Probed from the window (`declared.probe`, an array): noted there as a row, answered "no" - nothing done.
 *   - Answered in the window (`declared.windowPicks.asked[key]`): that answer, no window.
 *   - Else its own window, as before. Another's question (`who`, an Ally's, a Master's) is always theirs to answer - never noted.
 */
export async function declareQuestion(actor, declared, spec) {
  const kind = spec.kind ?? "confirm";
  // "picks": `count` selects of the same `options` in one row (Employed for Skill's two) - the answer, the values picked.
  const none = spec.none ?? ((kind === "confirm") ? false : (kind === "amount") ? 0 : (kind === "picks") ? [] : "");
  const who = spec.who ?? actor;
  const own = who === actor;
  // A rehearsal (the attack window's preliminary Strike and Wound, use-maneuver.mjs rehearseDeclaration): what the window answered, else
  // nothing - no window of its own, nobody else asked.
  if (declared?.dry && !own) return none;
  if (Array.isArray(declared?.probe)) {
    if (own) {
      // Its hover: the printed line of the effect that offers it (the user's, 2026-12-04), else what the question says of itself.
      const { slotEffectLine, traitEffectLine } = await import("./racial.mjs");
      const line = spec.trait ? traitEffectLine(who, spec.trait[0], spec.trait[1])
        : [].concat(spec.slot ?? []).map(slot => slotEffectLine(who, slot)).find(Boolean);
      spec = { ...spec, tip: line || spec.tip || "" };
      const name = String(spec.title ?? "").replace(`${actor?.name} - `, "").replace(`${actor?.name}: `, "");
      declared.probe.push({ key: spec.key, kind, name, text: spec.text ?? "", tip: spec.tip ?? "", options: spec.options ?? [],
        max: Number(spec.max) || 0, none, place: spec.place ?? "effects", ...((kind === "picks") ? { count: Number(spec.count) || 2 } : {}),
        // An amount whose most moves with what the window is answered - its Ki Point Cost (`mostOf`, paintMosts), never past `mostCap`.
        ...(spec.mostOf ? { mostOf: spec.mostOf, mostCap: Number(spec.mostCap) || 0 } : {}),
        ...(spec.on ? { on: true } : {}), ...(spec.reprobe ? { reprobe: true } : {}),
        // Shown only while another field says so - a Called Shot's own, while it is ticked (`probeWhen`).
        ...((spec.when ?? declared.probeWhen) ? { when: spec.when ?? declared.probeWhen } : {}) });
    }
    return none;
  }
  const asked = declared?.windowPicks?.asked;
  // A [Triggered] row's box (declareRowsHtml): unticked, not taken - whatever its pick or number says; ticked, its pick (the only one
  // where it has one way).
  if (own && asked && Object.hasOwn(asked, `${spec.key}-on`)) {
    if (!asked[`${spec.key}-on`]) return none;
    if (kind === "choice") {
      const picks = (spec.options ?? []).filter(option => option.value !== none);
      const value = Object.hasOwn(asked, spec.key) ? asked[spec.key] : picks[0]?.value;
      return picks.some(option => option.value === value) ? value : none;
    }
  }
  if ((kind === "picks") && own && asked && Object.hasOwn(asked, `${spec.key}-0`)) {
    return Array.from({ length: Number(spec.count) || 2 }, (_, at) => asked[`${spec.key}-${at}`])
      .filter(value => value && (spec.options ?? []).some(option => option.value === value));
  }
  if (own && asked && Object.hasOwn(asked, spec.key)) {
    const value = asked[spec.key];
    if (kind === "confirm") return Boolean(value);
    if (kind === "amount") return Math.max(0, Math.min(Number(spec.max) || 0, Math.floor(Number(value) || 0)));
    return (spec.options ?? []).some(option => option.value === value) ? value : none;
  }
  if (declared?.dry) return none;
  if (spec.fallback) return spec.fallback();
  if (kind === "confirm") {
    return foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: spec.title },
      content: `<p${spec.tip ? ` data-tooltip="${Handlebars.escapeExpression(spec.tip)}"` : ""}>${spec.text}</p>`, rejectClose: false });
  }
  const { askPlayerAmount, askPlayerChoice } = await import("./chat.mjs");
  if (kind === "amount") return askPlayerAmount(who, spec.title, spec.max, spec.text);
  return askPlayerChoice(who, spec.title, spec.options ?? []);
}

/** A window's own content read for a row of the attack window: its words, and its tooltip. */
function questionWords(html) {
  const tip = /data-tooltip="([^"]*)"/.exec(String(html ?? ""))?.[1] ?? "";
  return { text: String(html ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim(),
    tip: tip.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&") };
}

/** declareQuestion for a window of buttons (DialogV2.wait's own options): its buttons the row's pick, Cancel left out; else that window. */
export async function declareWait(actor, declared, key, options, { none = "no", place, slot, trait } = {}) {
  return declareQuestion(actor, declared, { key, kind: "choice", none, place, slot, trait, title: options.window?.title ?? "",
    ...questionWords(options.content),
    options: (options.buttons ?? []).filter(button => button.action !== "cancel").map(button => ({ value: button.action, label: button.label })),
    fallback: () => foundry.applications.api.DialogV2.wait(options) });
}

/** declareQuestion for a yes-or-no window (DialogV2.confirm's own options): a box; else that window. */
export async function declareConfirm(actor, declared, key, options, { slot, trait } = {}) {
  return declareQuestion(actor, declared, { key, slot, trait, title: options.window?.title ?? "", ...questionWords(options.content),
    fallback: () => foundry.applications.api.DialogV2.confirm(options) });
}

/**
 * The rows of the attack window's Effects for the questions declareQuestion noted (bindAttackAsks): a box, a pick or a number each, as
 * its window asked it.
 */
export function declareRowsHtml(found = [], place = "effects") {
  const esc = Handlebars.escapeExpression;
  const seen = new Set();
  return found.filter(entry => ((entry.place ?? "effects") === place) && !seen.has(entry.key) && seen.add(entry.key)).map(entry => {
    const name = `<span class="dbu-respond-name">${esc(entry.name)}</span>`;
    const text = String(entry.text ?? "").replace(/\?\s*$/, "");
    const tip = entry.tip ? ` data-tooltip="${esc(entry.tip)}"` : "";
    const field = `ask-${esc(entry.key)}`;
    // Shown only while another row says so - an amount under the Triggered effect it belongs to (`when`, a field's name).
    const when = entry.when ? ` data-aw-when="${esc(entry.when)}"` : "";
    // A [Triggered] question of the Effects - an amount, two picks, a choice with a "no" among its options: its box first, taken or not
    // (the user's, 2026-12-04: "un toggle a la izquierda, que deberia ser con lo que lo activo"); its pick then only what it may be.
    // Not an amount drawn under the box of the effect it belongs to (`when`) - that box is its.
    const triggered = ((entry.place ?? "effects") === "effects") && !((entry.kind === "amount") && entry.when);
    const on = `<input type="checkbox" name="${field}-on"/>`;
    if (entry.kind === "amount") {
      return `<label class="dbu-respond-option"${tip}${when}>${triggered ? on : ""}${name}<input type="number" name="${field}" value="${Number(entry.none) || 0}" min="${Number(entry.none) || 0}" max="${entry.max}"${
        entry.mostOf ? ` data-aw-most="${esc(entry.mostOf)}" data-aw-most-cap="${entry.mostCap}"` : ""}/>
        <span class="dbu-respond-source">${text} (up to ${entry.mostOf ? `<span data-aw-most-said>${entry.max}</span>` : entry.max})</span></label>`;
    }
    if (entry.kind === "picks") {
      const select = at => `<select name="${field}-${at}"><option value="">-</option>${entry.options.map(option =>
        `<option value="${esc(option.value)}">${esc(option.label)}</option>`).join("")}</select>`;
      return `<label class="dbu-respond-option"${tip}${when}>${triggered ? on : ""}${name}${Array.from({ length: entry.count || 2 }, (_, at) => select(at)).join("")}
        <span class="dbu-respond-source">${text}</span></label>`;
    }
    const picks = (entry.kind === "choice") ? entry.options.filter(option => option.value !== entry.none) : [];
    if ((entry.kind === "choice") && triggered && picks.length && (picks.length < entry.options.length)) {
      const reprobe = entry.reprobe ? " data-aw-reprobe" : "";
      // One way to take it: the box alone, what it does beside it. More: the box, and which.
      if (picks.length === 1) {
        return `<label class="dbu-respond-option"${tip}${when}${reprobe}>${on}${name}<span class="dbu-respond-source">${esc(picks[0].label)}${
          text ? ` - ${text}` : ""}</span></label>`;
      }
      return `<label class="dbu-respond-option"${tip}${when}${reprobe}>${on}${name}<select name="${field}">${picks.map(option =>
        `<option value="${esc(option.value)}">${esc(option.label)}</option>`).join("")}</select>${
        text ? `<span class="dbu-respond-source">${text}</span>` : ""}</label>`;
    }
    if (entry.kind === "choice") {
      const options = [...entry.options].sort((a, b) => (b.value === entry.none) - (a.value === entry.none));
      return `<label class="dbu-respond-option"${tip}${when}>${name}<select name="${field}">${options.map(option =>
        `<option value="${esc(option.value)}" ${(option.value === entry.none) ? "selected" : ""}>${esc(option.label)}</option>`).join("")}</select></label>`;
    }
    return `<label class="dbu-respond-option"${tip}${when}${entry.reprobe ? " data-aw-reprobe" : ""}><input type="checkbox" name="${field}"${
      entry.on ? " checked" : ""}/>${name}<span class="dbu-respond-source">${text}</span></label>`;
  }).join("");
}

/**
 * Glass Combat (4): "When you or an adjacent Ally use an Attacking Maneuver of any Profile except the Glass Profile, you may
 * spend 2(bT) Ki Points to apply the effects of the Glass Profile to that Attacking Maneuver." Asked of each who has it -
 * the attacker, or one adjacent and on their side - once a Round each; the first to take it pays and it is applied.
 */
export async function askGlassApply(actor, declared) {
  if (!declared?.profile || [declared.profile, declared.secondProfile, ...(declared.appliedProfiles ?? [])].includes("glass")) {
    return declared;
  }
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const able = other => (other?.system?.effects?.slots?.["glass.applyToAttack"] === true)
    && (other.getFlag?.("dbu-ttrpg", "glassApplyRound") !== round);
  const own = actor.getActiveTokens?.(false, true)?.[0] ?? null;
  const members = new Map(able(actor) ? [[actor.uuid, actor]] : []);
  if (own) {
    for (const doc of (canvas?.tokens?.placeables ?? []).map(token => token.document)) {
      if (!doc?.actor || members.has(doc.actor.uuid) || !able(doc.actor) || ((doc.actor.uuid !== actor.uuid) && !areAllies(doc.actor, actor))) continue;
      if (squaresBetween(doc, own) === 0) members.set(doc.actor.uuid, doc.actor);
    }
  }
  const { askPlayerChoice, requestActorUpdate } = await import("./chat.mjs");
  for (const member of members.values()) {
    const ki = 2 * Math.max(1, Number(member.system.baseTierOfPower) || 1);
    if ((Number(member.system.ki?.value) || 0) < ki) continue;
    const yes = (member.uuid === actor.uuid)
      ? await declareQuestion(actor, declared, { key: "glassApply", slot: "glass.applyToAttack", title: "Glass Combat",
        tip: "Once a Round. It counts as of the Glass Profile for all effects.", text: `Apply the Glass Profile for ${ki} Ki?` })
      : ((await declareQuestion(actor, declared, { who: member, key: "glassApply", slot: "glass.applyToAttack", kind: "choice", none: "no",
        title: `${member.name}: Glass Combat - ${actor.name}'s attack`,
        options: [{ value: "yes", label: `Apply the Glass Profile (${ki} Ki)` }, { value: "no", label: "No" }] })) === "yes");
    if (!yes) continue;
    // A rehearsal: as though it were paid.
    if (declared.dry) return { ...declared, appliedProfiles: [...(declared.appliedProfiles ?? []), "glass"] };
    if (member.isOwner) {
      if (!await spendManeuverCost(member, { name: "Glass Combat" }, ki)) continue;
      await member.setFlag("dbu-ttrpg", "glassApplyRound", round);
    }
    else {
      // Another's, through the GM: by what pays it all the same (chat.mjs payEffectKi).
      const { payEffectKi } = await import("./chat.mjs");
      if (!await payEffectKi(member, ki, { reason: "Glass Combat", extra: { "flags.dbu-ttrpg.glassApplyRound": round } })) continue;
    }
    return { ...declared, appliedProfiles: [...(declared.appliedProfiles ?? []), "glass"] };
  }
  return declared;
}

/**
 * Glass Shards (7): "If you use an Attacking Maneuver of the Glass Profile that does not possess an AoE and only targets a
 * Shard Carrier, you may apply an Energy Charge to that Attacking Maneuver. After concluding that Attacking Maneuver, that
 * Character stops being a Shard Carrier." Asked once declared, once a Round.
 */
export async function askShardCharge(actor, declared, target) {
  if (!declared || !target || (actor?.system?.effects?.slots?.["shards.charge"] !== true)) return declared;
  if (![declared.profile, declared.secondProfile, ...(declared.appliedProfiles ?? [])].includes("glass")) return declared;
  if (declared.area || PROFILES[declared.profile]?.area) return declared;
  const { shardCarrier } = await import("./chat.mjs");
  const aimed = [target, ...Array.from(game.user.targets ?? []).map(token => token.actor)].filter(Boolean);
  if (!aimed.every(shardCarrier)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "shardChargeRound") === round) return declared;
  const yes = await declareQuestion(actor, declared, { key: "shardCharge", slot: "shards.charge", title: "Glass Shards",
    tip: `Once a Round. ${target.name} stops being a Shard Carrier once it is concluded.`, text: "An Energy Charge on this attack?" });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "shardChargeRound", round);
  return { ...declared, shardCharge: true, shardEnds: target.uuid };
}

/**
 * Heart of Glass (3): "If you use an Attacking Maneuver of the Glass Profile while occupying a Square with the Glass
 * Environmental Quality, you may enter the Surging State for the duration of that Attacking Maneuver." Asked once the
 * Profile is declared, once a Round; Surging now, left as the attack is concluded (`glassSurge`, chat.mjs glassSurgeEnds).
 */
export async function askGlassSurge(actor, declared) {
  if (!declared) return declared;
  // Glass Tribe-Raised (3): "If you use an Attacking Maneuver, you can enter the Surging State for the duration of that Attacking Maneuver.
  // If you trigger this effect while you are not suffering from any Health Threshold Penalties, do not apply the 2nd effect of the Surging
  // State upon leaving" - any Attacking Maneuver, once a Round of its own.
  if ((actor?.system?.effects?.slots?.["glassTribeRaised.surge"] === true) && !((Number(actor.system.states?.surging) || 0) > 0)) {
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if ((actor.getFlag?.("dbu-ttrpg", "glassRaisedRound") !== round) && await declareQuestion(actor, declared, { key: "glassRaised", slot: "glassTribeRaised.surge",
      title: "Glass Tribe-Raised", tip: "Once a Round.", text: "Enter the Surging State for this Attacking Maneuver?" })) {
      await actor.setFlag("dbu-ttrpg", "glassRaisedRound", round);
      const unpenalized = (Number(actor.system.threshold?.penalty) || 0) === 0;
      const { enterState } = await import("./effects/moments-runtime.mjs");
      const enter = () => enterState(actor, "surging", 1, null, "Glass Tribe-Raised");
      if (unpenalized) await (await import("./chat.mjs")).enterSurgingSpared(actor, enter);
      else await enter();
      return { ...declared, glassSurge: true };
    }
  }
  if (actor?.system?.effects?.slots?.["surging.glassAttack"] !== true) return declared;
  if (![declared.profile, declared.secondProfile, ...(declared.appliedProfiles ?? [])].includes("glass")) return declared;
  if (!(actor.system.battlefield?.squareQualities ?? []).includes("glass")) return declared;
  if ((Number(actor.system.states?.surging) || 0) > 0) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "glassSurgeRound") === round) return declared;
  const yes = await declareQuestion(actor, declared, { key: "glassSurge", slot: "surging.glassAttack", title: "Heart of Glass", tip: "Once a Round.",
    text: "Enter the Surging State for this Attacking Maneuver?" });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "glassSurgeRound", round);
  const { enterState } = await import("./effects/moments-runtime.mjs");
  await enterState(actor, "surging", 1, null, "Heart of Glass");
  return { ...declared, glassSurge: true };
}

/**
 * Warrior (4): "If you make an Armed Attack, spend 1 stack of Tension to increase the Damage Category of that Attacking
 * Maneuver by 1 Category and the Wound Roll of that Attacking Maneuver by 2(T) for each Health Threshold you are below. You
 * do not lose this stack of Tension until after you complete this Attacking Maneuver." Asked once a Weapon is declared,
 * once a Round; carried as `warriorTension` (chat.mjs postAttack), the stack lost once the attack is concluded.
 */
export async function askWarriorTension(actor, declared) {
  if (!declared?.weapon || declared.weapon.unarmed || (actor?.system?.effects?.slots?.["warrior.tension"] !== true)) return declared;
  // Tension, or Konatsian-Raised's Inherited Tension (chat.mjs vocationTension).
  if (!(((Number(actor.system.resources?.tension?.stacks) || 0) + (Number(actor.system.resources?.inheritedtension?.stacks) || 0)) > 0)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "warriorTensionRound") === round) return declared;
  const yes = await declareQuestion(actor, declared, { key: "warriorTension", slot: "warrior.tension", title: "Warrior",
    tip: "Once a Round. The stack goes once the attack is complete.",
    text: "A stack of Tension: Damage Category +1, Wound +2(T) a Health Threshold below?" });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "warriorTensionRound", round);
  return { ...declared, warriorTension: true };
}

/**
 * Risky Bet (2): "When making an Attacking Maneuver, reduce your Soak Value by up to 4(bT) until the start of your next turn to
 * increase your Wound Rolls for that Attacking Maneuver by twice the reduction." How much asked as one is declared, once a
 * Round: Risky Bet (a mark, a stack a point) on your own clock, and twice as much on the attack's Wound Roll.
 */
export async function askRiskyBet(actor, declared) {
  if (!declared || (actor?.system?.effects?.slots?.["wound.riskyBet"] !== true)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "riskyBetRound") === round) return declared;
  const most = 4 * Math.max(1, Number(actor.system.baseTierOfPower) || 1);
  const off = Math.min(most, await declareQuestion(actor, declared, { key: "riskyBet", slot: "wound.riskyBet", kind: "amount", title: `${actor.name}: Risky Bet`, max: most,
    text: "Soak Value off till the start of your next turn - twice as much on this Wound Roll", tip: "Once a Round." }));
  if (off <= 0) return declared;
  await actor.setFlag("dbu-ttrpg", "riskyBetRound", round);
  const { setCondition } = await import("./conditions.mjs");
  if (await setCondition(actor, "risky-bet-mark", off) !== false) {
    const { lasting, EDGES, KINDS } = await import("./durations.mjs");
    await lasting(actor, { kind: KINDS.CONDITION, key: "risky-bet-mark", edge: EDGES.START, source: "Risky Bet" });
  }
  return { ...declared, woundExtra: [...(declared.woundExtra ?? []), { label: `Risky Bet (${off} Soak)`, value: 2 * off }] };
}

/** The L of their Raging Talents: the Raging State's Level held, or higher where an effect says so (`ragingTalentLevel`); none out of it. */
function ragingLevel(actor) {
  const held = Number(actor?.system?.states?.raging) || 0;
  return (held > 0) ? Math.max(held, Number(actor.system.ragingTalentLevel) || 0) : 0;
}

/**
 * Angry Warrior (2): "When you make an Attacking Maneuver while in the Raging State, you may choose to reduce the Natural Result
 * of your Strike Roll by up to L. If you do, increase your Wound Roll for that Attacking Maneuver by 1(T) for each reduction to
 * your Natural Result." How much, asked as it is declared; carried as `angryNatural` (its Strike) and a row on its Wound.
 */
export async function askAngryWarrior(actor, declared) {
  const level = ragingLevel(actor);
  if (!declared || (level <= 0) || (actor?.system?.effects?.slots?.["angry.natural"] !== true)) return declared;
  const off = Math.min(level, await declareQuestion(actor, declared, { key: "angryWarrior", slot: "angry.natural", kind: "amount", title: `${actor.name}: Angry Warrior`, max: level,
    text: "off this Strike's Natural Result - 1(T) each on its Wound Roll" }));
  if (off <= 0) return declared;
  const tier = Math.max(1, Number(actor.system.tierOfPower) || 1);
  return { ...declared, angryNatural: off,
    woundExtra: [...(declared.woundExtra ?? []), { label: `Angry Warrior (${off} off the Natural)`, written: `+${off}(T)`, value: off * tier }] };
}

/**
 * Apoplectic Beast (2): "When you make an Attacking Maneuver while in the Raging State, you may reduce your Life Points by L(T)
 * to increase your Wound Roll for that Attacking Maneuver by an equal amount." Asked as it is declared; the Life Points paid
 * then, a row on its Wound.
 */
export async function askApoplecticBeast(actor, declared) {
  const level = ragingLevel(actor);
  if (!declared || (level <= 0) || (actor?.system?.effects?.slots?.["apoplectic.lifeWound"] !== true)) return declared;
  const amount = level * Math.max(1, Number(actor.system.tierOfPower) || 1);
  const yes = await declareQuestion(actor, declared, { key: "apoplectic", slot: "apoplectic.lifeWound", title: `${actor.name} - Apoplectic Beast`,
    text: `${amount} Life Points for +${amount} on this Wound Roll?` });
  if (!yes) return declared;
  const { reduceLifePoints } = await import("./chat.mjs");
  const { taken, lost } = await reduceLifePoints(actor, amount, { reason: "Apoplectic Beast", own: true });
  await (await import("./chat.mjs")).ragingLifeAsKi(actor, taken);
  return { ...declared, lifePaid: (Number(declared.lifePaid) || 0) + lost, woundExtra: [...(declared.woundExtra ?? []), { label: "Apoplectic Beast", written: `+${level}(T)`, value: amount }] };
}

/**
 * Employed for Skill (Afterlife Officials (4)): "When you use the Signature Technique Maneuver, you may either: remove up to 2 Advantages (or
 * ranks of Advantages) from that Signature Technique to increase its Wound Roll by 2(T) for each Advantage removed, or remove up to 2
 * Disadvantages (or ranks of Disadvantages) with a TP Cost of 6 or less from that Signature Technique but increase its Ki Point Cost by 1(T)
 * for each Disadvantage removed." Asked as it is declared, for that use alone: what is left of its features, the Wound rows, and the Ki
 * per Tier to add to its price - or null where nothing was taken off.
 */
export async function askEmployedSkill(actor, declared) {
  if (!declared || (actor?.system?.effects?.slots?.["employed.skillTrim"] !== true)) return null;
  const { featureDef, featureTP } = await import("./technique.mjs");
  const list = [...(declared.advantages ?? [])];
  const entries = list.map((id, index) => ({ id, index, def: featureDef(id) })).filter(entry => entry.def);
  const advantages = entries.filter(entry => entry.def.owner !== "disadvantages");
  const disadvantages = entries.filter(entry => (entry.def.owner === "disadvantages") && (Math.abs(featureTP(entry.def, 1)) <= 6));
  if (!advantages.length && !disadvantages.length) return null;
  const escape = Handlebars.escapeExpression;
  // A row of the attack window's Effects (the user's, 2026-12-04 - its window after declaring gone): two picks, each an Advantage (a rank)
  // or a Disadvantage of 6 TP or less - "a:<id>", "d:<id>"; its own window where no attack window asked it.
  const once = list => [...new Map(list.map(entry => [entry.id, entry])).values()];
  const options = [...once(advantages).map(entry => ({ value: `a:${entry.id}`, label: `${entry.def.name} off (+2(T) Wound)` })),
    ...once(disadvantages).map(entry => ({ value: `d:${entry.id}`, label: `${entry.def.name} off (+1(T) Ki)` }))];
  const box = (entry, side) => `<label class="dbu-respond-option"><input type="checkbox" name="trim" value="${side}:${escape(entry.id)}"/>
    <span class="dbu-respond-name">${escape(entry.def.name)}</span></label>`;
  const picked = await declareQuestion(actor, declared, { key: "employedSkill", slot: "employed.skillTrim", kind: "picks", count: 2, title: "Employed for Skill",
    text: "up to 2, all Advantages or all Disadvantages - this use", options,
    tip: "Remove up to 2 Advantages (or ranks) for +2(T) Wound each, or up to 2 Disadvantages (or ranks) of 6 TP or less for +1(T) Ki "
      + "Point Cost each.",
    fallback: () => foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${actor.name} - Employed for Skill` },
      content: `<p class="dbu-respond-hint">Up to 2, of one side: an Advantage (or rank) off for +2(T) Wound each, or a Disadvantage of 6 TP or less
        off for +1(T) Ki each. For this use alone.</p>
        ${advantages.length ? `<p><strong>Advantages</strong></p>${advantages.map(entry => box(entry, "a")).join("")}` : ""}
        ${disadvantages.length ? `<p><strong>Disadvantages</strong></p>${disadvantages.map(entry => box(entry, "d")).join("")}` : ""}`,
      buttons: [{ action: "take", label: "Take them off", default: true,
        callback: (event, button, dialog) => Array.from(dialog.element.querySelectorAll('[name="trim"]:checked')).map(each => each.value) },
        { action: "none", label: "None" }],
      rejectClose: false
    }) });
  if (!Array.isArray(picked) || !picked.length) return null;
  const sides = new Set(picked.map(value => value.split(":")[0]));
  // Each pick one off - two of the same, two ranks of it.
  const left = [...list];
  const gone = [];
  for (const value of picked) {
    const at = left.indexOf(value.slice(2));
    if (at < 0) { gone.length = 0; break; }
    gone.push(left.splice(at, 1)[0]);
  }
  if ((picked.length > 2) || (sides.size > 1) || !gone.length) {
    if (!declared.dry) ui.notifications.warn(`${actor.name}: Employed for Skill - up to 2, all Advantages or all Disadvantages. Nothing taken off.`);
    return null;
  }
  const tier = Math.max(1, Number(actor.system.tierOfPower) || 1);
  const advantagesOff = sides.has("a");
  const names = gone.map(id => featureDef(id)?.name ?? id).join(", ");
  return {
    // What it took off kept (`trimmed`) - its price made again without them (withUseEfficiency, the user's: Efficiency taken off).
    declared: { ...declared, advantages: left, trimmed: [...(declared.trimmed ?? []), ...gone],
      ...(advantagesOff ? { woundExtra: [...(declared.woundExtra ?? []), { label: `Employed for Skill (${names} off)`,
        written: `+${2 * gone.length}(T)`, value: 2 * gone.length * tier }] } : {}) },
    kiPerTier: advantagesOff ? 0 : gone.length
  };
}

/**
 * Caste Combat's King: "[Triggered, 1/Round]: If one of your adjacent Minions makes an Attacking Maneuver, you may increase the Damage
 * Attribute of that Attacking Maneuver by your Apparel Bonus for your Insect Shell." Asked of its Master as a Minion of theirs on an adjacent
 * Square declares one, once a Round - the Damage Attribute that much higher wherever it is applied (chat.mjs woundBase).
 */
export async function askCasteKing(actor, declared) {
  if (!declared || (actor?.type !== "minion")) return declared;
  const master = globalThis.game?.actors?.get?.(masterOf(actor));
  if (!master || (master.system?.effects?.slots?.["casteCombat.kingMinions"] !== true)) return declared;
  const { adjacent } = await import("./allies.mjs");
  if (!adjacent(actor, master)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (master.getFlag?.("dbu-ttrpg", "casteKingRound") === round) return declared;
  const bonus = Number(master.system.naturalArmor?.apparelBonus) || 0;
  if (!bonus) return declared;
  const { requestActorUpdate } = await import("./chat.mjs");
  if ((await declareQuestion(actor, declared, { who: master, key: "casteKing", slot: "casteCombat.kingMinions", kind: "choice", none: "no",
    title: `${master.name}: Caste Combat (King) - ${actor.name}'s attack`,
    options: [{ value: "yes", label: `Its Damage Attribute ${bonus} higher (once a Round)` }, { value: "no", label: "No" }] })) !== "yes") return declared;
  await requestActorUpdate(master, { "flags.dbu-ttrpg.casteKingRound": round });
  const { default: DBUCharacterData } = await import("./data/actor-character.mjs");
  const attribute = DBUCharacterData.FOUNDATIONS[declared.foundation]?.attribute;
  const own = declared.damageAttribute;
  const value = own ? (Number(own.value) || 0) : (Number(actor.system.attributes?.[attribute]?.mod) || 0);
  const label = own ? own.label : (DBUCharacterData.FOUNDATIONS[declared.foundation]?.label ?? "Damage Attribute");
  return { ...declared, damageAttribute: { label: `${label} + Caste Combat`, value: value + bonus } };
}

/**
 * Lifeless Weapon (4): "[Triggered, 1/Encounter]: When making an Attacking Maneuver while below the Injured Health Threshold, you can reduce
 * your Life Points to 0 (you are not Defeated until after concluding the Attacking Maneuver) to increase the Wound Roll of that Attacking
 * Maneuver by an amount equal to 1/2 of the Life Points lost." Asked as it is declared - half, rounded down; the Life Points taken as it is
 * paid for, its Defeat held as Final Chance's is (use-maneuver.mjs).
 */
export async function askLifelessWeapon(actor, declared) {
  if (!declared || (actor?.system?.effects?.slots?.["lifeless.lifeToZero"] !== true)) return declared;
  if (!["injured", "critical"].includes(effectThreshold(actor))) return declared;
  const encounter = game.combat?.id ?? "none";
  if (actor.getFlag?.("dbu-ttrpg", "lifelessEncounter") === encounter) return declared;
  const life = Number(actor.system.life?.value) || 0;
  const wound = Math.floor(life / 2);
  if (life <= 0) return declared;
  const yes = await declareQuestion(actor, declared, { key: "lifeless", slot: "lifeless.lifeToZero", title: `${actor.name} - Lifeless Weapon`,
    tip: "Once a Combat Encounter. Not Defeated until this attack is concluded.",
    text: `Your Life Points to 0 - +${wound} on this Wound Roll (half of the ${life} lost)?` });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "lifelessEncounter", encounter);
  return { ...declared, lifelessLife: life,
    woundExtra: [...(declared.woundExtra ?? []), { label: `Lifeless Weapon (${life} Life Points)`, value: wound }] };
}

/**
 * Ferocious Assault (3): "[Triggered, 1/Encounter]: When making an Attacking Maneuver while below the Injured Health Threshold, reduce your
 * Life Points to 1 (you automatically succeed the Steadfast Check for the Critical Health Threshold). Increase the Wound Roll of this
 * Attacking Maneuver by the reduction to your Life Points." Asked as it is declared; the Life Points taken then, a row on its Wound, and
 * the Critical Check marked passed (chat.mjs rollSteadfastCheck).
 */
export async function askFerociousAssault(actor, declared) {
  if (!declared || (actor?.system?.effects?.slots?.["ferociousAssault.lifeToOne"] !== true)) return declared;
  // Stand Out Animal (3): "instead apply when you are below the Bruised Health Threshold".
  const below = (actor.system.effects?.slots?.["standOut.animalBruised"] === true) ? ["bruised", "injured", "critical"] : ["injured", "critical"];
  if (!below.includes(effectThreshold(actor))) return declared;
  const encounter = game.combat?.id ?? "none";
  if (actor.getFlag?.("dbu-ttrpg", "ferociousAssaultEncounter") === encounter) return declared;
  const reduction = (Number(actor.system.life?.value) || 0) - 1;
  if (reduction <= 0) return declared;
  const yes = await declareQuestion(actor, declared, { key: "ferocious", slot: "ferociousAssault.lifeToOne", title: `${actor.name} - Ferocious Assault`,
    tip: "Once a Combat Encounter. The Steadfast Check for the Critical Health Threshold passed automatically.",
    text: `Your Life Points to 1 - ${reduction} for +${reduction} on this Wound Roll?` });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "ferociousAssaultEncounter", encounter);
  await actor.setFlag("dbu-ttrpg", "steadfastAutoPass", { threshold: "critical", by: "Ferocious Assault" });
  const { reduceLifePoints } = await import("./chat.mjs");
  const { lost } = await reduceLifePoints(actor, reduction, { reason: "Ferocious Assault", own: true });
  return { ...declared, lifePaid: (Number(declared.lifePaid) || 0) + lost, woundExtra: [...(declared.woundExtra ?? []), { label: "Ferocious Assault", value: reduction }] };
}

/**
 * Injuring Wound (2): "When making an Attacking Maneuver, you can reduce your Strike Roll by 1(bT) to increase your Wound Roll
 * by 2(bT)." Asked as one is declared, once a Round; carried on the attack as a row on its Strike and one on its Wound.
 */
export async function askInjuring(actor, declared) {
  if (!declared || (actor?.system?.effects?.slots?.["wound.injuring"] !== true)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "injuringRound") === round) return declared;
  const yes = await declareQuestion(actor, declared, { key: "injuring", slot: "wound.injuring", title: "Injuring Wound", tip: "Once a Round",
    text: "Strike -1(bT), Wound +2(bT)?" });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "injuringRound", round);
  const base = Math.max(1, Number(actor.system.baseTierOfPower) || 1);
  return { ...declared,
    strikeExtra: [...(declared.strikeExtra ?? []), { label: "Injuring Wound", written: "-1(bT)", value: -base }],
    woundExtra: [...(declared.woundExtra ?? []), { label: "Injuring Wound", written: "+2(bT)", value: 2 * base }] };
}

/**
 * Spiritual Warrior (5): "If you use the Basic Attack Maneuver, you do not have to pay the Ki Point Cost for this Attacking
 * Maneuver. You still have to pay any Ki Points spent through a Ki Wager or other effects." Asked as a Basic Attack is
 * declared, once a Round; carried as `spiritualFree` (maneuverKiCost).
 */
export async function askSpiritualFree(actor, declared, maneuver) {
  if (!declared || !throughBasicAttack(maneuver) || (actor?.system?.effects?.slots?.["warrior.freeBasic"] !== true)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "spiritualFreeRound") === round) return declared;
  const yes = await declareQuestion(actor, declared, { key: "spiritualFree", slot: "warrior.freeBasic", title: "Spiritual Warrior",
    tip: "Once a Round. A Ki Wager is still paid.", text: "This Basic Attack without its Ki Point Cost?" });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "spiritualFreeRound", round);
  return { ...declared, spiritualFree: true };
}

/**
 * Energy of Revenge (1): "When making an Attacking Maneuver, you may spend any number of Revenge Points to increase your
 * Wound Roll by 1(T) for each point spent. Double this effect if your Attacking Maneuver is an Ultimate Signature
 * Technique." How many, asked as it is declared; carried as `revengeSpent` - lost, and on the Wound Roll, once the attack is
 * made (chat.mjs postAttack).
 */
export async function askRevenge(actor, declared, maneuver, target = null) {
  if (!declared || (actor?.system?.effects?.slots?.["tuffle.revengeSpend"] !== true) || declared.revengeSpent) return declared;
  const held = Number(actor.system.resources?.revengepoints?.stacks) || 0;
  if (held <= 0) return declared;
  const ultimate = Boolean(maneuver?.signature && !maneuver.signatureTechnique && (maneuver.ultimate || maneuver.ascended));
  const spent = Math.min(held, await declareQuestion(actor, declared, { key: "revenge", slot: "tuffle.revengeSpend", kind: "amount", title: `${actor.name}: Energy of Revenge`, max: held,
    text: `Revenge Points - Wound +${ultimate ? 2 : 1}(T) each` }));
  // Hate Empowerment (1): "If you spend 2+ Revenge Points on a single Attacking Maneuver that targets your Inferior, you may
  // add an Energy Charge to that Attacking Maneuver." Once a Round.
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const inferior = actor.getFlag?.("dbu-ttrpg", "inferior");
  const atInferior = Boolean(inferior?.uuid) && (inferior.round === round)
    && [target?.uuid, ...Array.from(game.user?.targets ?? []).map(token => token.actor?.uuid)].includes(inferior.uuid);
  const hateOpen = atInferior && (actor.system.effects?.slots?.["hate.charge"] === true) && (actor.getFlag?.("dbu-ttrpg", "hateChargeRound") !== round);
  const hate = { key: "hateCharge", slot: "hate.charge", kind: "choice", none: "no", title: `${actor.name}: Hate Empowerment`,
    options: [{ value: "charge", label: "An Energy Charge" }, { value: "no", label: "No" }] };
  // Probed by the attack window: drawn under it, shown from 2 Revenge Points (the user's, 2026-12-04 - no window after declaring).
  if (Array.isArray(declared.probe)) {
    if (hateOpen && (held >= 2)) await declareQuestion(actor, declared, { ...hate, when: "ask-revenge-on&ask-revenge>=2" });
    return declared;
  }
  if (spent <= 0) return declared;
  let charge = false;
  if ((spent >= 2) && hateOpen) {
    charge = (await declareQuestion(actor, declared, hate)) === "charge";
    if (charge) await actor.setFlag("dbu-ttrpg", "hateChargeRound", round);
  }
  return { ...declared, revengeSpent: spent, ...(charge ? { revengeCharge: true } : {}) };
}

/**
 * Eye of the Dragon, Way of the Weaponmaster: "If you would target an Opponent with an Armed Attack, you may increase the
 * Strike and Wound Rolls for that Attacking Maneuver by 1(T) and 2(T) respectively." Asked once a Weapon is declared, once a
 * Round; carried as `eyeWeapon`. The declaration as it then stands.
 */
export async function askEyeWeapon(actor, declared) {
  if (!declared?.weapon || declared.weapon.unarmed || (actor?.system?.effects?.slots?.["armed.eyeOfTheDragon"] !== true)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "eyeWeaponRound") === round) return declared;
  const yes = await declareQuestion(actor, declared, { key: "eyeWeapon", slot: "armed.eyeOfTheDragon", title: "Eye of the Dragon",
    tip: "Way of the Weaponmaster. Once a Round.", text: "+1(T) Strike and +2(T) Wound on this Armed Attack?" });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "eyeWeaponRound", round);
  return { ...declared, eyeWeapon: true };
}

/**
 * Dueling Specialist (2): "While the only Weapon you have equipped is a Standard Size Weapon and you make an Attacking Maneuver or
 * use the Parry effect of the Defend Maneuver, you can increase your Strike Rolls by 2(T) for the duration of that Maneuver." Open:
 * held, once a Round, one Weapon equipped and Standard. Asked; taken, its Round spent and its row - or null.
 */
export async function duelingStrikeRow(actor, declared = null) {
  if (actor?.system?.effects?.slots?.["dueling.strike"] !== true) return null;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "duelingStrikeRound") === round) return null;
  const { wieldedWeapons, activeForm } = await import("./gear.mjs");
  const held = wieldedWeapons(Array.from(actor.items ?? []));
  if ((held.length !== 1) || (activeForm(held[0].system?.crafted)?.size !== "standard")) return null;
  // On an attack, the attack window's to answer (declareQuestion); on a Parry, asked.
  const answer = await declareQuestion(actor, declared ?? {}, { key: "duelingStrike", slot: "dueling.strike", kind: "choice", none: "no",
    title: `${actor.name}: Dueling Specialist`,
    options: [{ value: "yes", label: "+2(T) Strike for this Maneuver (1/Round)" }, { value: "no", label: "No" }] });
  if (answer !== "yes") return null;
  await actor.setFlag("dbu-ttrpg", "duelingStrikeRound", round);
  const tier = Math.max(1, Number(actor.system.tierOfPower) || 1);
  return { label: "Dueling Specialist", written: "+2(T)", value: 2 * tier };
}

/**
 * Heavy Weapons Specialist (2): "When you make an Attacking Maneuver with a Big Size Weapon, reduce the Weapon's Life Points by
 * 1/10 their Maximum to increase the Wound Roll by the reduction." Asked as it is declared, once a Round; an Unbreakable Weapon's
 * Life Points nothing reduces, so not offered for it.
 */
export async function askHeavyWound(actor, declared) {
  const weapon = declared?.weapon;
  if (!weapon || weapon.unarmed || (weapon.weaponSize !== "big") || (actor?.system?.effects?.slots?.["heavyWeapons.wound"] !== true)) {
    return declared;
  }
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "heavyWoundRound") === round) return declared;
  const item = actor.items?.get?.(weapon.itemId ?? "");
  const { craftedReading, damageWeapon } = await import("./gear.mjs");
  const reading = item ? craftedReading(item.system?.crafted, { getTrait, difficulties: {}, data: actor.system,
    baseTier: actor.system?.baseTierOfPower ?? 1 }) : null;
  // "By the reduction": no more than the Life Points it has left to lose.
  const tenth = Math.min(Math.floor((Number(reading?.lifeMax) || 0) / 10), Math.max(0, Number(reading?.lifeLeft) || 0));
  if (!reading || reading.unbreakable || !tenth || !(Number(reading.lifeLeft) > 0)) return declared;
  const yes = await declareQuestion(actor, declared, { key: "heavyWound", slot: "heavyWeapons.wound", title: "Heavy Weapons Specialist",
    tip: "A tenth of its Max Life Points. Once a Round.",
    text: `${Handlebars.escapeExpression(item.name)} loses ${tenth} Life Points, +${tenth} Wound?` });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "heavyWoundRound", round);
  const said = await damageWeapon(actor, item, tenth, getTrait);
  if (said && !declared.dry) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-settled-note">Heavy Weapons Specialist: ${Handlebars.escapeExpression(said)}</div>` });
  return { ...declared, woundExtra: [...(declared.woundExtra ?? []), { label: "Heavy Weapons Specialist", value: tenth }] };
}

/** Dual Wielding Specialist (2): 2+ Weapons wielded, its once a Round - one of its two - not spent yet. */
async function dualOpen(actor) {
  if (actor?.system?.effects?.slots?.["dualWielding.either"] !== true) return false;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "dualWieldingRound") === round) return false;
  const { wieldedWeapons } = await import("./gear.mjs");
  return wieldedWeapons(Array.from(actor.items ?? [])).length >= 2;
}

/** Dual Wielding Specialist (2), its first: a Parry without its Counter Action - asked; taken, the Round's spent. */
export async function askDualParry(actor) {
  if (!await dualOpen(actor)) return false;
  const yes = await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${actor.name} - Dual Wielding Specialist` },
    content: "<p data-tooltip=\"Once a Round - this, or half your Might on an Armed Attack's Wound\">This Parry without a Counter Action?</p>",
    rejectClose: false });
  if (!yes) return false;
  await actor.setFlag("dbu-ttrpg", "dualWieldingRound", `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`);
  return true;
}

/** Dual Wielding Specialist (2), its second: "When making an Armed Attack, increase the Wound Roll by 1/2 of your Might." */
export async function askDualWound(actor, declared) {
  if (!declared?.weapon || declared.weapon.unarmed || !await dualOpen(actor)) return declared;
  const half = Math.floor((Number(actor.system.might) || 0) / 2);
  if (half <= 0) return declared;
  const yes = await declareQuestion(actor, declared, { key: "dualWound", slot: "dualWielding.either", title: `${actor.name} - Dual Wielding Specialist`,
    tip: "Once a Round - this, or a Parry without a Counter Action", text: `+${half} Wound (half your Might) on this Armed Attack?` });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "dualWieldingRound", `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`);
  return { ...declared, woundExtra: [...(declared.woundExtra ?? []), { label: "Dual Wielding Specialist (1/2 Might)", value: half }] };
}

/**
 * Twin Weapon Specialist (2): "If you make an Attacking Maneuver after having made 2+ Attacking Maneuvers with 2+ different Weapons
 * of the same Weapon Category during this Combat Round, increase the Wound Roll of that Attacking Maneuver by 2(T)." (3): "If you
 * trigger the second effect ..., or use an Ultimate Signature Technique that has the Weapon Assisted Advantage while wielding 2+
 * Weapons of the same Weapon Category, you may apply an Energy Charge". Each asked as an attack is declared - once a Round, once
 * an Encounter.
 */
export async function askTwinWeapon(actor, declared, maneuver = null) {
  if (!declared) return declared;
  const slots = actor?.system?.effects?.slots ?? {};
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const encounter = game.combat?.id ?? "none";
  const tier = Math.max(1, Number(actor.system.tierOfPower) || 1);
  let out = declared;
  let triggered = false;
  // Whether (2)'s question was put - (3)'s, probed, is drawn under it, shown while it is ticked (the user's, 2026-12-04).
  let woundOffered = false;
  if ((slots["twin.wound"] === true) && (actor.getFlag?.("dbu-ttrpg", "twinWoundRound") !== round)) {
    const kept = actor.getFlag?.("dbu-ttrpg", "twinAttacks");
    const list = (kept?.round === round) ? (kept.list ?? []) : [];
    const byCategory = new Map();
    for (const entry of list) byCategory.set(entry.category, [...(byCategory.get(entry.category) ?? []), entry.itemId]);
    const twinned = [...byCategory.values()].some(ids => (ids.length >= 2) && (new Set(ids).size >= 2));
    woundOffered = twinned;
    if (twinned && await declareQuestion(actor, declared, { key: "twinWound", slot: "twin.wound", title: "Twin Weapon Specialist",
      tip: "Two attacks this Round with two Weapons of one Category. Once a Round.", text: "+2(T) Wound on this attack?" })) {
      await actor.setFlag("dbu-ttrpg", "twinWoundRound", round);
      out = { ...out, woundExtra: [...(out.woundExtra ?? []), { label: "Twin Weapon Specialist", written: "+2(T)", value: 2 * tier }] };
      triggered = true;
    }
  }
  if ((slots["twin.charge"] === true) && (actor.getFlag?.("dbu-ttrpg", "twinChargeEncounter") !== encounter)) {
    const { twinWielded } = await import("./effects/conditions.mjs");
    const assisted = Boolean(maneuver?.ultimate) && (out.advantages ?? []).includes("weapon-assisted")
      && twinWielded(Array.from(actor.items ?? []));
    const probing = Array.isArray(declared.probe);
    if ((triggered || assisted || (probing && woundOffered)) && await declareQuestion(actor, declared, { key: "twinCharge", slot: "twin.charge",
      title: "Twin Weapon Specialist", tip: "Once an Encounter.", text: "An Energy Charge on this attack?",
      ...((probing && !assisted) ? { when: "ask-twinWound" } : {}) })) {
      await actor.setFlag("dbu-ttrpg", "twinChargeEncounter", encounter);
      out = { ...out, twinCharge: true };
    }
  }
  return out;
}

/** Dueling Specialist (2) on an attack's Strike, as it is declared. */
export async function askDuelingStrike(actor, declared) {
  if (!declared) return declared;
  const row = await duelingStrikeRow(actor, declared);
  return row ? { ...declared, strikeExtra: [...(declared.strikeExtra ?? []), row] } : declared;
}

/**
 * Category Specialist (3): "When making an Attacking Maneuver with a Weapon of your Preferred Category, you may increase your Wound
 * Roll for that Attacking Maneuver by 1(T) for each Weapon Talent you possess (maximum 4(T))." Asked as it is declared, once a
 * Round - a row on its Wound.
 */
export async function askCategoryWound(actor, declared) {
  const category = declared?.weapon?.category ?? "";
  if (!category || declared.weapon.unarmed || (actor?.system?.effects?.slots?.[`preferred.${category}`] !== true)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "categorySpecialistRound") === round) return declared;
  const held = Array.from(actor.items ?? []).filter(item => (item.type === "talent")
    && (getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.talentCategory === "weapon")).length;
  const times = Math.min(4, held);
  if (!times) return declared;
  const tier = Math.max(1, Number(actor.system.tierOfPower) || 1);
  const yes = await declareQuestion(actor, declared, { key: "categoryWound", slot: `preferred.${category}`, title: "Category Specialist",
    tip: "1(T) for each Weapon Talent you possess, 4(T) at most. Once a Round.",
    text: `+${times}(T) Wound on this attack with your Preferred Category?` });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "categorySpecialistRound", round);
  return { ...declared, woundExtra: [...(declared.woundExtra ?? []),
    { label: `Category Specialist (${held} Weapon Talent${(held === 1) ? "" : "s"})`, written: `+${times}(T)`, value: times * tier }] };
}

/**
 * Counter Jury-rigging (1): "While you are benefiting from the effects of the Analysis Maneuver, increase your Wound Rolls with
 * Armed Attacks by an additional 2(T)." An Armed Attack aimed at an Opponent you Analyzed (your clock on their mark): asked as
 * it is declared, once a Round - a row on its Wound.
 */
export async function askJuryRigWound(actor, declared, target = null) {
  if (!declared?.weapon || declared.weapon.unarmed || (actor?.system?.effects?.slots?.["juryRig.analysisWound"] !== true)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "juryRigWoundRound") === round) return declared;
  const aimed = [target, ...Array.from(game.user?.targets ?? []).map(token => token.actor)].filter(Boolean);
  const analyzed = aimed.some(other => (actor.system.timed ?? []).some(entry => (entry?.kind === "condition")
    && (entry.key === "analyzed") && (entry.on === other.uuid)));
  if (!analyzed) return declared;
  const yes = await declareQuestion(actor, declared, { key: "juryRig", slot: "juryRig.analysisWound", title: `${actor.name} - Counter Jury-rigging`,
    tip: "An Opponent you Analyzed. Once a Round.", text: "+2(T) on this Armed Attack's Wound Roll?" });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "juryRigWoundRound", round);
  const value = 2 * Math.max(1, Number(actor.system.tierOfPower) || 1);
  return { ...declared, woundExtra: [...(declared.woundExtra ?? []), { label: "Counter Jury-rigging", written: "+2(T)", value }] };
}

/**
 * Profile Focus (2): "When making an Attacking Maneuver of your chosen Profile, at Attack Declaration, you may declare that you
 * will score a Critical Result on your Strike Roll and Wound Roll for that Attacking Maneuver." The chosen Profile's attack:
 * asked, once an Encounter; carried as `profileCritical`.
 */
export async function askProfileFocus(actor, declared) {
  if (!declared?.profile || (actor?.system?.effects?.slots?.["profileFocus.critical"] !== true)) return declared;
  const item = Array.from(actor.items ?? []).find(each => (each.type === "talent") && (each.flags?.["dbu-ttrpg"]?.sourceId === "profile-focus"));
  const chosen = (item?.system?.chosen ?? []).find(entry => entry.key === "profile-focus")?.value ?? "";
  const encounter = game.combat?.id ?? "none";
  if ((chosen !== declared.profile) || (actor.getFlag?.("dbu-ttrpg", "profileFocusEncounter") === encounter)) return declared;
  const yes = await declareQuestion(actor, declared, { key: "profileFocus", slot: "profileFocus.critical", title: `${actor.name} - Profile Focus`,
    tip: "Once an Encounter.", text: "A Critical Result on this Strike Roll and Wound Roll, whatever they roll?" });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "profileFocusEncounter", encounter);
  return { ...declared, profileCritical: true };
}

/**
 * Surging (3): "You cannot target a Character who isn't your Focus with an Attacking Maneuver unless that Attacking Maneuver
 * is an AoE that also targets your Focus." Whoever is aimed at - the target and every token targeted - against the Focus
 * picked on entering (`surgingFocus`). Why not, or "".
 */
export function whyNotFocus(actor, maneuver, declared, target) {
  if (!maneuver?.attacking || (actor?.system?.effects?.slots?.attacksOnOthers !== false)) return "";
  const every = actor.system.effects?.slots?.["surging.everyFocus"] === true;
  const focus = actor.getFlag?.("dbu-ttrpg", "surgingFocus") ?? "";
  if (!focus && !every) return "";
  const aimed = [...new Set([target, ...Array.from(game.user?.targets ?? []).map(token => token.actor)]
    .filter(other => other && (other.uuid !== actor.uuid)).map(other => other.uuid))];
  if (!aimed.length) return "";
  const area = (maneuver.signature && !maneuver.signatureTechnique) ? maneuver.area
    : (declared?.area ?? PROFILES[declared?.profile]?.area ?? null);
  const name = every ? "an Opponent" : (fromUuidSync(focus)?.name ?? "your Focus");
  if (area) return aimed.some(uuid => isFocusOf(actor, uuid)) ? "" : `Surging: an AoE must also target ${name}.`;
  return aimed.every(uuid => isFocusOf(actor, uuid)) ? "" : `Surging: only ${name}, your Focus - or an AoE that includes them.`;
}

/**
 * What may be bought onto an attack's Area as it is declared, in order: an AoE where there is none - Greed of the Hera (3)
 * on a Basic Attack, Mage (3) on a Magic Attack - then Magnitudes on the one it has - Greed of the Hera (4), Mage (4). Each
 * asked once a Round, paid with the attack (`kiSpent`); the Magnitudes carried as `boughtMagnitude` (chat.mjs
 * postAttack), so a Signature Technique's Area takes them too. Not where what offered it forbids an AoE - a Feint's.
 */
export async function askBoughtAreas(actor, maneuver, declared, { noArea = false, target = null, others = [] } = {}) {
  if (!declared || !maneuver?.attacking) return declared;
  const slots = actor?.system?.effects?.slots ?? {};
  const bT = Math.max(1, Number(actor?.system?.baseTierOfPower) || 1);
  const magic = declared.foundation === "magic";
  const area = () => (maneuver.signature && !maneuver.signatureTechnique)
    ? (maneuver.area ?? (declared.areaAdded ? declared.area : null) ?? null)
    : (declared.area ?? PROFILES[declared.profile]?.area ?? null);
  // Artillery Shot (2): asked first, its Area the one the others then build on.
  if (!noArea && (declared.foundation === "energy") && (slots["artillery.area"] === true) && !area()) {
    declared = await askArtilleryArea(actor, declared, bT);
  }
  // Greed of the Hera (3): "If you would use the Basic Attack Maneuver to make an Attacking Maneuver that does not possess
  // an AoE, you may spend 3(bT) Ki Points to apply a Cone or Line AoE to that Attacking Maneuver."
  if (!noArea && throughBasicAttack(maneuver) && (slots["greed.area"] === true)) {
    declared = await askAddedArea(actor, declared, { title: "Greed of the Hera", flag: "greedAreaRound", slot: "greed.area", ki: 3 * bT });
  }
  // Mage (3): "When using a Magic Attack that does not possess an AoE, you can spend 2(bT) Ki Points to apply a Line or Cone
  // AoE to that Attacking Maneuver."
  if (!noArea && magic && (slots["mage.area"] === true)) {
    declared = await askAddedArea(actor, declared, { title: "Mage", flag: "mageAreaRound", slot: "mage.area", ki: 2 * bT });
  }
  // Elementalist (2): "If you use an Attacking Maneuver with a Profile that is your Favored Element, you may apply a Line or Cone
  // AoE to that Attacking Maneuver" - asked, once an Encounter, for nothing.
  if (!noArea && (slots["elementalist.area"] === true) && favoredElement(actor, declared.profile) && !area()) {
    declared = await askAddedArea(actor, declared, { title: "Elementalist", flag: "elementalistAreaEncounter", slot: "elementalist.area", ki: 0, encounter: true });
  }
  // Martial Artist (4): "If you use an Unarmed Attack that does not possess an AoE, you may spend 2(bT) Ki Points to apply a
  // Line or Cone AoE to that Attacking Maneuver" - one made with no Weapon.
  if (!noArea && !declared.weapon && (slots["martial.area"] === true)) {
    declared = await askAddedArea(actor, declared, { title: "Martial Artist", flag: "martialAreaRound", slot: "martial.area", ki: 2 * bT });
  }
  // Heran Genes (4): "If you would use an Attacking Maneuver that does not possess an AoE, you may spend 2 Adaptation Points to apply a
  // Standard Cone or Line AoE to that Attacking Maneuver."
  if (!noArea && (slots["heranGenes.area"] === true)) {
    declared = await askAddedArea(actor, declared, { title: "Heran Genes", flag: "heranAreaRound", slot: "heranGenes.area", ki: 0, adaptation: 2 });
  }
  // Circle of Light (1): "When using an Attacking Maneuver that does not possess an AoE, you may target an additional Character with that Attacking
  // Maneuver or apply an AoE of your choice to that Attacking Maneuver" - once a Round.
  if ((slots["area.orAnotherTarget"] === true) && !area()) declared = await askAreaOrTarget(actor, declared, { noArea, target, others });
  // An effect's "you may apply an AoE of your choice to that Attacking Maneuver" (slot area.anyAdded, its own limit and price in
  // area.anyAddedRound / area.anyAddedAdversaryCost) and "that Attacking Maneuver gains a Destructive AoE of your choice"
  // (area.destructiveAdded): the shape asked, on one with no AoE.
  if (!noArea && !area() && ((slots["area.anyAdded"] === true) || (slots["area.anyAddedFree"] === true) || (slots["area.destructiveAdded"] === true) || maneuver.gainsDestructiveArea)) {
    declared = await askAnyAddedArea(actor, declared, maneuver.gainsDestructiveArea ? { ...slots, "area.destructiveAdded": true } : slots, maneuver);
  }
  // Stand Out Animal's Mystical: "When you use an Attacking Maneuver that has your Favored Element for a Profile, you may apply an AoE of your
  // choice to that Attacking Maneuver. If that Attacking Maneuver already has an AoE, instead apply an Energy Charge" - once a Round: a
  // Standard AoE of the shape chosen, or the Charge, asked.
  if ((slots["standOut.mystical"] === true) && favoredElement(actor, declared.profile)) {
    const when = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if (!area() && !noArea) {
      declared = await askShapedArea(actor, declared, { title: "Mystical", flag: "standOutMysticalRound", slot: "standOut.mystical" });
    } else if (area() && (actor.getFlag?.("dbu-ttrpg", "standOutMysticalRound") !== when)
      && await declareConfirm(actor, declared, "standOutMystical", { classes: ["dbu-dialog"], window: { title: "Mystical" },
        content: "<p data-tooltip=\"Once a Round\">Your Favored Element with an AoE already: an Energy Charge?</p>", rejectClose: false },
      { slot: "standOut.mystical" })) {
      await actor.setFlag("dbu-ttrpg", "standOutMysticalRound", when);
      declared = { ...declared, charges: (Number(declared.charges) || 0) + 1 };
    }
  }
  // Magic Blaster (2): "If you use an Attacking Maneuver of the Magic Foundation, you may apply an AoE of your choice to that Attacking
  // Maneuver. If that Attacking Maneuver already possesses an AoE, you may instead increase the Magnitude of that AoE by 1 Category."
  if (magic && (slots["magicBlaster.area"] === true)) {
    declared = await askMagicBlasterArea(actor, declared, area(), noArea);
  }
  // Warlock's Wizarding Traits. Baneful Black Magic (3): "If you use a Magic Attack, you may apply a Destructive Sphere, Line, or Cone AoE to
  // that Attacking Maneuver" - once an Encounter; the Allies caught in it spared for 1(bT) Ki each, asked (askSparedAllies).
  if (!noArea && magic && !area() && (slots["warlock.baneArea"] === true)) {
    declared = await askShapedArea(actor, declared, { title: "Baneful Black Magic", flag: "warlockBaneEncounter", slot: "warlock.baneArea", encounter: true,
      shapes: ["sphere", "line", "cone"], magnitude: "destructive", spareKiPerBaseTier: 1 });
  }
  // Elemental Expert (4): "When using an Attacking Maneuver of a Profile with 'Elemental' in the name, you may apply a Cone, Line, or Sphere
  // AoE to that Attacking Maneuver. If it already possessed an AoE, you may instead increase the Magnitude of that AoE by 1" - once a Round.
  if ((slots["warlock.elementalArea"] === true) && /elemental/i.test(`${declared.profile ?? ""} ${PROFILES[declared.profile]?.label ?? ""}`)) {
    declared = await askMagicBlasterArea(actor, declared, area(), noArea, { title: "Elemental Expert", flag: "warlockElementalRound", slot: "warlock.elementalArea" });
  }
  // Elemental Expert (3): "If you use an Attacking Maneuver of a Profile with 'Elemental' in the name, you may apply the Compressed Element
  // Disadvantage to that Attacking Maneuver to apply a stack of Power Shot to that Attacking Maneuver" - asked, where Compressed Element's
  // Requirement holds.
  const compressedRequires = String(getTrait("compressed-element")?.requires ?? "");
  if ((slots["warlock.compressedShot"] === true) && !declared.compressedElement
    && [declared.profile, ...(declared.appliedProfiles ?? [])].some(id => id && compressedRequires.includes(`profile:${id}`))
    && await declareConfirm(actor, declared, "compressedShot", { classes: ["dbu-dialog"], window: { title: "Elemental Expert" },
      content: "<p>Compressed Element on it (no Square effect) for a stack of Power Shot?</p>", rejectClose: false }, { slot: "warlock.compressedShot" })) {
    declared = { ...declared, compressedElement: true, advantages: [...(declared.advantages ?? []), "power-shot"] };
  }
  // Mighty Magic (2): "When making an Attacking Maneuver of the Simple, Combination, or Mega Flare Profile as a Magic Attack, you may apply a
  // Line or Cone AoE to that Attacking Maneuver" - once a Round.
  if (!noArea && magic && !area() && (slots["warlock.mightyArea"] === true) && ["simple", "combination", "megaFlare"].includes(String(declared.profile ?? ""))) {
    declared = await askShapedArea(actor, declared, { title: "Mighty Magic", flag: "warlockMightyRound", slot: "warlock.mightyArea", shapes: ["line", "cone"] });
  }
  // Greed of the Hera (4): "If you would use an Attacking Maneuver with a Minor or Standard AoE, you may spend up to 4(bT) Ki
  // Points. For every 2(bT) Ki Points spent, increase the Magnitude of that Attacking Maneuver by 1."
  if ((slots["greed.magnitude"] === true) && area() && (magnitudeIndex(area()) <= MAGNITUDES.indexOf("standard"))) {
    declared = await askBoughtMagnitude(actor, declared, area(), { title: "Greed of the Hera", flag: "greedMagnitudeRound", slot: "greed.magnitude", step: 2 * bT });
  }
  // Mage (4): "When using a Magic Attack with an AoE, you may spend up to 4(bT) Ki Points. For every 2(bT) Ki Points spent,
  // increase the Magnitude of that Attacking Maneuver by 1."
  if (magic && (slots["mage.magnitude"] === true) && area()) {
    declared = await askBoughtMagnitude(actor, declared, area(), { title: "Mage", flag: "mageMagnitudeRound", slot: "mage.magnitude", step: 2 * bT });
  }
  // Heran Genes (3): "If you would use an Attacking Maneuver that possesses an AoE, you may spend up to 2 Adaptation Points to increase
  // the Magnitude of that AoE by 1 Category for each Adaptation Point spent."
  if ((slots["heranGenes.magnitude"] === true) && area()) {
    declared = await askBoughtMagnitude(actor, declared, area(), { title: "Heran Genes", flag: "heranMagnitudeRound", slot: "heranGenes.magnitude", step: 1, adaptation: true });
  }
  // Circle of Light (2): "When using an Attacking Maneuver that possesses an AoE (except one gained through the 1st effect of Circle of Light), you may
  // apply that AoE an additional time but targeting different Squares" - once a Round; who stands in either, added on the card as ever.
  if ((slots["area.again"] === true) && area() && !declared.areaByChoice) {
    const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
    if ((actor.getFlag?.("dbu-ttrpg", "areaAgainRound") !== round)
      && await declareConfirm(actor, declared, "areaAgain", { classes: ["dbu-dialog"], window: { title: "Circle of Light" },
        content: "<p data-tooltip=\"Once a Round.\">Its AoE once more, on different Squares?</p>", rejectClose: false }, { slot: "area.again" })) {
      await actor.setFlag("dbu-ttrpg", "areaAgainRound", round);
      declared = { ...declared, areaTwice: true };
    }
  }
  return declared;
}

/**
 * On an attack with no AoE, once a Round: a Standard AoE of a shape chosen, or one more Character targeted - whoever else is on the scene, those the
 * player targets first, then the Opponents. Whether it reaches them is the table's. With no AoE allowed it (a Feint's), only the Character.
 */
async function askAreaOrTarget(actor, declared, { noArea = false, target = null, others: besides = [] } = {}) {
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "areaOrTargetRound") === round) return declared;
  const { areOpponents } = await import("./allies.mjs");
  const { isCharacter } = await import("./actor-types.mjs");
  const aimed = new Set([actor.uuid, target?.uuid, ...[...(declared.extraTargets ?? []), ...besides].map(each => each?.uuid)]);
  const picked = new Set(Array.from(game.user?.targets ?? []).map(token => token.actor?.uuid));
  const rank = who => (picked.has(who.uuid) ? 0 : areOpponents(who, actor) ? 1 : 2);
  const others = [...new Map((globalThis.canvas?.tokens?.placeables ?? []).map(token => token.actor)
    .filter(who => who && (isCharacter(who) || (who.type === "vehicle")) && !aimed.has(who.uuid) && !who.system?.defeated)
    .map(who => [who.uuid, who])).values()].sort((a, b) => rank(a) - rank(b));
  const shapes = noArea ? [] : [{ action: "sphere", label: "Sphere" }, { action: "cone", label: "Cone" }, { action: "line", label: "Line" }];
  if (!shapes.length && !others.length) return declared;
  const answer = await declareWait(actor, declared, "areaOrTarget", {
    classes: ["dbu-dialog"], window: { title: "Circle of Light" },
    content: `<p data-tooltip="Once a Round.">${shapes.length ? "A Standard AoE, or one more Character targeted" : "One more Character targeted"}?</p>`,
    buttons: [...shapes, ...others.map(who => ({ action: who.uuid, label: `Also ${who.name}` })), { action: "no", label: "No" }],
    rejectClose: false
  }, { slot: "area.orAnotherTarget" });
  const also = others.find(who => who.uuid === answer);
  if (!also && !shapes.some(each => each.action === answer)) return declared;
  await actor.setFlag("dbu-ttrpg", "areaOrTargetRound", round);
  if (also) return { ...declared, extraTargets: [...(declared.extraTargets ?? []), { uuid: also.uuid, name: also.name }] };
  return { ...declared, area: { shape: answer }, areaAdded: true, areaByChoice: true };
}

/**
 * Magic Blaster (2): an AoE of your choice - Standard, no Magnitude named - where the Magic attack has none, or its Magnitude 1 higher where
 * it has one. Asked, once a Round; free.
 */
async function askMagicBlasterArea(actor, declared, area, noArea, { title = "Magic Blaster", flag = "magicBlasterAreaRound", slot = "magicBlaster.area" } = {}) {
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", flag) === round) return declared;
  // Where what offered it forbids an AoE - a Feint's - only the Magnitude of one it has.
  if (area) {
    const yes = await declareConfirm(actor, declared, `${flag}-magnitude`, { classes: ["dbu-dialog"], window: { title },
      content: `<p data-tooltip="Once a Round.">The Magnitude of its ${Handlebars.escapeExpression(areaLabel({ ...area,
        magnitudeSteps: (Number(area.magnitudeSteps) || 0) + (Number(declared.boughtMagnitude) || 0) }))} 1 higher?</p>`, rejectClose: false }, { slot });
    if (!yes) return declared;
    await actor.setFlag("dbu-ttrpg", flag, round);
    return { ...declared, boughtMagnitude: (Number(declared.boughtMagnitude) || 0) + 1 };
  }
  if (noArea) return declared;
  const shape = await declareWait(actor, declared, `${flag}-shape`, {
    classes: ["dbu-dialog"], window: { title },
    content: `<p data-tooltip="Once a Round. A Standard AoE.">An AoE of your choice?</p>`,
    buttons: [{ action: "sphere", label: "Sphere" }, { action: "cone", label: "Cone" }, { action: "line", label: "Line" },
      { action: "no", label: "No" }],
    rejectClose: false
  }, { slot });
  if (!["sphere", "cone", "line"].includes(shape)) return declared;
  await actor.setFlag("dbu-ttrpg", flag, round);
  return { ...declared, area: { shape }, areaAdded: true };
}

/**
 * An AoE of the shapes an effect names, on an attack with none - its Magnitude where it names one (Baneful Black Magic's Destructive),
 * Standard otherwise. Asked, free; once a Round, or once an Encounter (`encounter`).
 */
async function askShapedArea(actor, declared, { title, flag, slot, encounter = false, shapes = ["sphere", "cone", "line"], magnitude = "",
  spareKiPerBaseTier = 0 }) {
  const when = encounter ? (game.combat?.id ?? "none") : `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", flag) === when) return declared;
  const names = { sphere: "Sphere", cone: "Cone", line: "Line" };
  const shape = await declareWait(actor, declared, flag, {
    classes: ["dbu-dialog"], window: { title },
    content: `<p data-tooltip="Once ${encounter ? "an Encounter" : "a Round"}.">A ${magnitude ? `${magnitude.charAt(0).toUpperCase()}${magnitude.slice(1)}` : "Standard"} AoE?</p>`,
    buttons: [...shapes.map(each => ({ action: each, label: names[each] ?? each })), { action: "no", label: "No" }],
    rejectClose: false
  }, { slot });
  if (!shapes.includes(shape)) return declared;
  await actor.setFlag("dbu-ttrpg", flag, when);
  const spared = (spareKiPerBaseTier && !declared.dry) ? await askSparedAllies(actor, title, spareKiPerBaseTier) : [];
  return { ...declared, area: { shape, ...(magnitude ? { magnitude } : {}) }, areaAdded: true, ...(spared.length ? { sparedAllies: spared } : {}) };
}

/**
 * Baneful Black Magic (3): "you may spend 1(bT) Ki Points for each Ally caught in that AoE to not target them with that Attacking Maneuver" -
 * the Allies on the scene ticked, their Ki paid now; they are then never offered as caught (chat.mjs addAreaTargets).
 */
async function askSparedAllies(actor, title, perBaseTier) {
  const allies = [...new Map((canvas?.tokens?.placeables ?? []).map(token => token.actor)
    .filter(other => other && (other.uuid !== actor.uuid) && areAllies(other, actor)).map(other => [other.uuid, other])).values()];
  if (!allies.length) return [];
  const each = perBaseTier * Math.max(1, Number(actor.system.baseTierOfPower) || 1);
  const escape = Handlebars.escapeExpression;
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"], window: { title },
    content: `<p class="dbu-respond-hint">Allies caught in it, not targeted - ${each} Ki each</p>${allies.map(other =>
      `<label class="dbu-respond-option"><input type="checkbox" name="${escape(other.uuid)}"/>
        <span class="dbu-respond-name">${escape(other.name)}</span></label>`).join("")}`,
    buttons: [{ action: "spare", label: "Spare", default: true, callback: (event, button, dialog) => allies
      .filter(other => dialog.element.querySelector(`input[name="${CSS.escape(other.uuid)}"]`)?.checked).map(other => other.uuid) },
      { action: "none", label: "None" }],
    rejectClose: false
  });
  if (!Array.isArray(picked) || !picked.length) return [];
  const cost = each * picked.length;
  const { canPayKi } = await import("./ki-pools.mjs");
  if (!canPayKi(actor, cost)) {
    ui.notifications.warn(`${actor.name} has not the ${cost} Ki Points to spare them.`);
    return [];
  }
  // By what pays it (ki-pools.mjs; the user's, 2026-11-28).
  if (!await (await import("./chat.mjs")).payEffectKi(actor, cost, { reason: title })) return [];
  return picked;
}

/**
 * An AoE of your choice added to an attack with none: a Destructive one where an effect gives that (area.destructiveAdded), else
 * Standard. Its limit once a Round where an effect says so (area.anyAddedRound), its price in Adversary Actions where one is
 * named (area.anyAddedAdversaryCost) - refused without them. Asked; declined, nothing spent.
 */
async function askAnyAddedArea(actor, declared, slots, maneuver = null) {
  // Foe of the People (3)'s, free, before Resilient Foe (6)'s once a Round for an Adversary Action.
  const free = slots["area.anyAddedFree"] === true;
  const slot = (slots["area.destructiveAdded"] === true) ? "area.destructiveAdded" : free ? "area.anyAddedFree" : "area.anyAdded";
  const destructive = slots["area.destructiveAdded"] === true;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  const onceARound = !destructive && !free && (slots["area.anyAddedRound"] === true);
  if (onceARound && (actor.getFlag?.("dbu-ttrpg", "anyAreaRound") === round)) return declared;
  const cost = (destructive || free) ? 0 : Math.max(0, applySlot(slots, "area.anyAddedAdversaryCost", 0));
  if (cost) {
    const { actionsLeft } = await import("./combat.mjs");
    if (!actor.system?.adversaryNarrative || (game.combat?.started && (actionsLeft(actor, "counter") < cost))) return declared;
  }
  const magnitude = destructive ? "destructive" : "standard";
  const price = cost ? ` for ${cost} Adversary Action${(cost === 1) ? "" : "s"}` : "";
  const shape = await declareWait(actor, declared, "anyArea", {
    classes: ["dbu-dialog"], window: { title: `${actor.name}: an AoE` },
    content: `<p>A ${destructive ? "Destructive" : "Standard"} AoE of your choice${price}?</p>`,
    buttons: [{ action: "sphere", label: "Sphere" }, { action: "cone", label: "Cone" }, { action: "line", label: "Line" },
      { action: "no", label: "No" }],
    rejectClose: false
  // The Maneuver's own is no effect's: no Trait's text to show for it.
  }, maneuver?.gainsDestructiveArea ? {} : { slot });
  if (!["sphere", "cone", "line"].includes(shape)) return declared;
  if (onceARound) await actor.setFlag("dbu-ttrpg", "anyAreaRound", round);
  if (cost && game.combat?.started) await (await import("./combat.mjs")).spendActions(actor, cost, "counter");
  return { ...declared, area: { shape, magnitude }, areaAdded: true };
}

/** A Cone or a Line, Standard (no Magnitude named - DEFAULT_AREA_MAGNITUDE), on an attack with no AoE: asked, once a Round. */
async function askAddedArea(actor, declared, { title, flag, slot, ki, encounter = false, adaptation = 0 }) {
  if (declared.area ?? PROFILES[declared.profile]?.area) return declared;
  // Once a Round - or, Elementalist's, once an Encounter.
  const round = encounter ? (game.combat?.id ?? "none") : `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", flag) === round) return declared;
  if (((Number(actor.system.ki?.value) || 0) - (Number(declared.kiSurcharge) || 0) - (Number(declared.kiSpent) || 0)) < ki) return declared;
  // Or Adaptation Points - Heran Genes', spent as it is taken.
  const held = Number(actor.system.resources?.adaptation?.stacks) || 0;
  if (held < adaptation) return declared;
  const price = adaptation ? `${adaptation} Adaptation Points: a` : (ki ? `${ki} Ki: a` : "A");
  const shape = await declareWait(actor, declared, `area-${flag}`, {
    classes: ["dbu-dialog"], window: { title },
    content: `<p data-tooltip="Once ${encounter ? "an Encounter" : "a Round"}. A Standard AoE.">${price} Cone or a Line?</p>`,
    buttons: [{ action: "cone", label: "Cone" }, { action: "line", label: "Line" }, { action: "no", label: "No" }],
    rejectClose: false
  }, { slot });
  if (!["cone", "line"].includes(shape)) return declared;
  await actor.setFlag("dbu-ttrpg", flag, round);
  if (adaptation) await (await import("./chat.mjs")).setResource(actor, "adaptation", held - adaptation);
  return { ...declared, area: { shape }, kiSpent: (Number(declared.kiSpent) || 0) + ki };
}

/**
 * Artillery Shot (2): "If you make an Energy Attack that does not possess an AoE, you may apply an AoE of your choice to that
 * Attacking Maneuver. The Target Square of that AoE can be any Square that is outside of your Melee Range. The Magnitude of
 * that AoE starts at Large, but you may spend up to 4(bT) Ki Points to increase the Magnitude of that AoE by 1 for every
 * 2(bT) Ki Points spent." The shape, then the Ki - paid with the attack (`kiSpent`); once an Encounter.
 */
async function askArtilleryArea(actor, declared, bT) {
  const encounter = game.combat?.id ?? "none";
  if (actor.getFlag?.("dbu-ttrpg", "artilleryEncounter") === encounter) return declared;
  const shape = await declareWait(actor, declared, "artillery", {
    classes: ["dbu-dialog"], window: { title: "Artillery Shot" },
    content: `<p data-tooltip="Once an Encounter. Its Target Square any Square outside your Melee Range.">A Large AoE?</p>`,
    buttons: [{ action: "sphere", label: "Sphere" }, { action: "cone", label: "Cone" }, { action: "line", label: "Line" },
      { action: "no", label: "No" }],
    rejectClose: false
  }, { slot: "artillery.area" });
  // Probed by the attack window: its Magnitude drawn under the shape, shown while one is picked (the user's, 2026-12-04).
  const probing = Array.isArray(declared.probe);
  if (!probing && !["sphere", "cone", "line"].includes(shape)) return declared;
  const step = 2 * bT;
  const ki = (Number(actor.system.ki?.value) || 0) - (Number(declared.kiSurcharge) || 0) - (Number(declared.kiSpent) || 0);
  const steps = (ki < step) ? 0 : (Number(await declareWait(actor, probing ? { ...declared, probeWhen: "ask-artillery-on" } : declared, "artilleryMagnitude", {
    classes: ["dbu-dialog"], window: { title: "Artillery Shot" },
    content: `<p data-tooltip="${step} Ki for each Magnitude.">Its Magnitude?</p>`,
    buttons: [{ action: "0", label: "Large" }, { action: "1", label: `Huge (${step} Ki)` },
      ...((ki >= 2 * step) ? [{ action: "2", label: `Destructive (${2 * step} Ki)` }] : [])],
    rejectClose: false
  }, { slot: "artillery.area" })) || 0);
  if (probing) return declared;
  await actor.setFlag("dbu-ttrpg", "artilleryEncounter", encounter);
  return { ...declared, area: { shape, magnitude: "large", magnitudeSteps: steps, outsideMelee: true }, areaAdded: true,
    kiSpent: (Number(declared.kiSpent) || 0) + (steps * step) };
}

/** 1 or 2 Magnitudes on the Area it has, `step` Ki each: asked, once a Round. */
async function askBoughtMagnitude(actor, declared, area, { title, flag, slot, step, adaptation = false }) {
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", flag) === round) return declared;
  // Paid in Adaptation Points, 1 each - Heran Genes' - spent as it is taken; in Ki, with the attack.
  const held = Number(actor.system.resources?.adaptation?.stacks) || 0;
  const ki = adaptation ? held : ((Number(actor.system.ki?.value) || 0) - (Number(declared.kiSurcharge) || 0) - (Number(declared.kiSpent) || 0));
  const unit = adaptation ? "Adaptation Point" : "Ki";
  if (ki < step) return declared;
  const steps = Number(await declareWait(actor, declared, flag, {
    classes: ["dbu-dialog"], window: { title },
    content: `<p data-tooltip="Once a Round. ${step} ${unit} for each.">The Magnitude of its ${
      Handlebars.escapeExpression(areaLabel({ ...area, magnitudeSteps: (Number(area.magnitudeSteps) || 0)
        + (Number(declared.boughtMagnitude) || 0) }))}?</p>`,
    buttons: [{ action: "1", label: `+1 (${step} ${unit})` },
      ...((ki >= 2 * step) ? [{ action: "2", label: `+2 (${2 * step} ${unit}${(adaptation && (step > 0)) ? "s" : ""})` }] : []),
      { action: "0", label: "No" }],
    rejectClose: false
  }, { none: "0" }, { slot })) || 0;
  if (!steps) return declared;
  await actor.setFlag("dbu-ttrpg", flag, round);
  if (adaptation) {
    await (await import("./chat.mjs")).setResource(actor, "adaptation", held - (steps * step));
    return { ...declared, boughtMagnitude: (Number(declared.boughtMagnitude) || 0) + steps };
  }
  return { ...declared, boughtMagnitude: (Number(declared.boughtMagnitude) || 0) + steps,
    kiSpent: (Number(declared.kiSpent) || 0) + (steps * step) };
}

/**
 * Burrowed Strike's 2nd: "When making an Attacking Maneuver of the Simple Profile, you may spend 2(bT) Ki Points to double
 * the amount of Diminishing Defense your Opponent suffers from that Attacking Maneuver" - asked, paid with the attack
 * (`kiSpent`), once a Round. The declaration as it then stands.
 */
export async function askBurrowedDiminishing(actor, declared) {
  if (!declared || (declared.profile !== "simple") || (actor?.system?.effects?.slots?.["burrowed.diminishing"] !== true)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "burrowedDoubled") === round) return declared;
  const ki = 2 * Math.max(1, Number(actor.system.baseTierOfPower) || 1);
  const yes = await declareQuestion(actor, declared, { key: "burrowedDiminishing", slot: "burrowed.diminishing", title: "Burrowed Strike",
    tip: (await import("./racial.mjs")).traitEffectLine(actor, "burrowed-strike", 2), text: `${ki} Ki: double the Diminishing Defense this gives?` });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "burrowedDoubled", round);
  return { ...declared, kiSpent: (Number(declared.kiSpent) || 0) + ki, doublesDiminishing: true };
}

/**
 * Whether a target is within this character's Melee Range, and why not if not.
 *
 * The measurement on its own, without the question of which rule is asking it. A
 * Physical Attack asks; so does the Grapple Maneuver - "target a Character within your
 * Melee Range" - and both want the same Squares counted the same way.
 *
 * Unmeasurable is within, as everywhere else here: out of combat there are no Squares,
 * and a rule about them is not enforced where there are none.
 *
 * @param {string} what  what it is that only reaches, for the sentence
 */
export function whyNotWithinMelee(actor, target, what, extra = 0) {
  // Illusion Smash and Portal Control: "as if that Character was in your Melee Range" - for that use alone. Portal
  // Creation's Portals, gone through.
  if (actor?._portalTo?.has?.(target?.uuid) || actor?._throughPortal) return null;
  const from = actor?.getActiveTokens?.(false, true)?.[0];
  const to = target?.getActiveTokens?.(false, true)?.[0];
  const squares = squaresBetween(from, to);
  if (squares === null) return null;

  // `extra` is what the thing being used adds to it - the Expert Taser's "increase your
  // Melee Range by 3 when using this Basic Item".
  // Attendant's Focus (3): "For any effects or Maneuvers that would target an Ally, your Melee Range is considered to be your
  // Guidance Range" - one of their side.
  const ally = (actor?.system?.effects?.slots?.["attendant.allyReach"] === true) && areAllies(from, to);
  const reach = Math.max(0, (actor.system.meleeRange ?? 0) + (Number(extra) || 0), ally ? guidanceRangeGap(actor) : 0);
  if (squares <= reach) return null;

  const range = reach
    ? `${reach + 1} Squares`
    : "adjacent Squares";
  return `${what} only reaches your Melee Range (${range}). `
    + `${target.name} is ${squares + 1} Squares away.`;
}

/**
 * Whether this character may hold down the one they are Grappling.
 *
 * "If you are the Grappler in a Grapple" and "you can only use this Maneuver if you are in
 * a Grapple" - the entry says it twice, once as the effect's condition and once on its
 * own line, and both halves are the same two questions the Launch Maneuver asks.
 *
 * @returns {null|string} null if they may, otherwise why not
 */
/**
 * Whether this character may drain the one they are holding.
 *
 * "You can only use this Maneuver if you are in a Grapple Maneuver as the Grappler." The
 * same pair of rules the Pin asks - in a Grapple at all, and the Grappler half of it - and
 * asked the same way rather than a second way that could disagree with it.
 *
 * @returns {null|string} null if they may, otherwise why they may not
 */
export function whyNotDrain(actor, maneuver) {
  if (!maneuver?.powerDrain) return null;

  const { partner, role } = actor?.system?.grapple ?? {};

  // The Energy-Suction Device: "you may use its effects even if you are not in a Grapple".
  if (!(partner && (role === "grappler"))
    && (actor?.items ?? []).some(item => (item.type === "gear") && item.system?.drainsAnywhere)) {
    return null;
  }
  if (!partner) {
    return `${actor.name} is not in a Grapple, and ${maneuver.name} drains somebody you `
      + "are Grappling.";
  }
  if (role !== "grappler") {
    return `${actor.name} is the Grappled, not the Grappler, and can only drain somebody `
      + "they are holding.";
  }
  return null;
}

export function whyNotPin(actor, maneuver) {
  if (!maneuver?.pin) return null;

  const { partner, role } = actor?.system?.grapple ?? {};
  if (!partner) {
    return `${actor.name} is not in a Grapple, and the Pin Maneuver holds down somebody `
      + "you are Grappling.";
  }
  if (role !== "grappler") {
    return `${actor.name} is the Grappled, not the Grappler, and can only hold down `
      + "somebody they are holding.";
  }
  return null;
}

/**
 * Whether this character may throw the one they are holding.
 *
 * "Make a Grapple Check against an Opponent you are currently in a Grapple with as the
 * Grappler." Both halves of that are rules: in a Grapple at all, and the Grappler half
 * of it - the Grappled has the Escape, which is the same Check pointed the other way.
 *
 * @returns {null|string} null if they may, otherwise why not
 */
export function whyNotLaunch(actor, maneuver) {
  // Heel (2)'s as well: "While you are the Grappler in a Grapple ... target a Grappled Character in your Grapple".
  if (maneuver?.choke || maneuver?.suplex) {
    const { partner, role } = actor?.system?.grapple ?? {};
    if (!partner || (role !== "grappler")) return `${maneuver.name}: only as the Grappler in a Grapple.`;
    // Suplex (1): "in a High Environment".
    return (maneuver.suplex && !((Number(actor.system.battlefield?.highEnvironment) || 0) > 0))
      ? `${maneuver.name}: only in a High Environment.` : null;
  }
  if (!maneuver?.launch) return null;

  const { partner, role } = actor?.system?.grapple ?? {};
  if (!partner) {
    return `${actor.name} is not in a Grapple, and the Launch Maneuver throws somebody `
      + "you are holding.";
  }
  if (role !== "grappler") {
    return `${actor.name} is the Grappled, not the Grappler, and can only throw somebody `
      + "they are holding.";
  }
  return null;
}

/**
 * Whether this character may start a Grapple: "You cannot use the Grapple Maneuver if
 * you are already in a Grapple."
 *
 * Only about the user. The target being in one is a different rule - Grappling a Grapple
 * - which allows it after a Might Clash rather than refusing it.
 *
 * @returns {null|string} null if they may, otherwise why not
 */
export function whyNotAnotherGrapple(actor, maneuver) {
  if (!maneuver?.grapple) return null;
  // Powerbomb: "you cannot use the Grapple Maneuver until the start of your next turn".
  if ((actor?.system?.usedManeuvers ?? []).includes("turn:powerbomb")) {
    return `${actor.name} ended a Grapple with a Powerbomb, and cannot Grapple again until the start `
      + "of their next turn.";
  }
  if (!actor?.system?.grapple?.partner) return null;
  return `${actor.name} is already in a Grapple, and cannot use the Grapple Maneuver `
    + "while in one.";
}

/**
 * How far the Movement Maneuver takes you, and what each costs.
 *
 * "Move a number of Squares up to your Normal Speed. You may increase the KP Cost of this
 * Maneuver to 3(T) to instead move up to your Boosted Speed." A choice rather than an
 * upgrade: the cost is not added to, it is what the Maneuver costs once you have decided.
 *
 * `speed` names which of the character's two Speeds bounds the movement, so the dialog can
 * say how many Squares that actually is - "up to your Boosted Speed" means nothing on its
 * own, and the number is the whole of what the system knows about this.
 */
export const MOVEMENT_SPEEDS = Object.freeze({
  normal: { label: "Normal Speed", kiCost: 0, speed: "normal" },
  boosted: { label: "Boosted Speed", kiCostPerTier: 3, speed: "boosted" }
});

/**
 * "You can increase the Ki Point Cost by 2(T) to use Rapid Movement."
 *
 * On top of whichever Speed was chosen, rather than instead of it - "increase", where the
 * Boosted Speed's own line says "increase ... to 3(T)".
 */
export const RAPID_MOVEMENT_PER_TIER = 2;

/**
 * What a Movement costs, given what was chosen.
 *
 * Both halves are written in (T) and are a Ki Point Cost: "When you temporarily increase your
 * Tier of Power, you do not increase your Ki Point Costs" (Breakthrough) - kiCostTier.
 */
export function movementKiCost(actor, { speed = "normal", rapid = false, free = false } = {}) {
  const tier = kiCostTier(actor);
  // Speedster (4): the Boosted Speed with no Ki Point Cost increase - the Normal Speed's.
  const chosen = free ? MOVEMENT_SPEEDS.normal : (MOVEMENT_SPEEDS[speed] ?? MOVEMENT_SPEEDS.normal);

  const listed = chosen.kiCostPerTier ? chosen.kiCostPerTier * tier : (chosen.kiCost ?? 0);
  // The Boosted Speed's own - Aerodynamic's 2(T) off it.
  const base = ((speed === "boosted") && !free)
    ? Math.max(0, applySlot(actor?.system?.effects?.slots, "movement.boostedKiCost", listed)) : listed;
  const extra = rapid ? RAPID_MOVEMENT_PER_TIER * tier : 0;

  // Named so an effect can discount the Maneuver as a whole, the way every other price
  // here goes through the engine rather than a hand-rolled sum.
  return Math.max(0, applySlot(actor?.system?.effects?.slots, "movement.kiCost", base + extra));
}

/** How many Squares a chosen Speed is worth to this character. */
export function movementSquares(actor, speed = "normal") {
  const which = MOVEMENT_SPEEDS[speed]?.speed ?? "normal";
  return Math.max(0, actor?.system?.speed?.[which] ?? 0);
}

/**
 * The effects the Defend Maneuver can be used for. Each is chosen when the Maneuver
 * is played, and each carries its own Ki Point cost - which is why the Maneuver's own
 * cost is listed as varying.
 *
 * `kiCostPerBaseTier` is the "8(bT)" notation: the cost is that much per Base Tier of
 * Power, so it grows with the character rather than staying flat.
 */
export const DEFEND_OPTIONS = Object.freeze({
  parry: {
    label: "Parry",
    kiCost: 0,
    summary: "Clash with your Strike Roll instead of your Dodge Roll. Win and you avoid "
      + "the attack. Each Energy Charge on it takes 1(bT) off your roll."
  },
  directHit: {
    label: "Direct Hit",
    kiCost: 0,
    summary: "Forgo the clash and be hit, with your Soak Value increased by half for "
      + "this attack. Shrug off a charged or heavily wagered blow for nothing and the "
      + "attacker is left Shaken."
  },
  powerFlare: {
    label: "Power Flare",
    kiCost: 0,
    // The only option whose own Wound Roll is made, so the only one that can wager.
    allowsKiWager: true,
    summary: "Be hit automatically, then make a Wound Roll of your own before theirs, as an "
      + "Energy or Magic Attack. Beat theirs and take no damage."
  },
  crossCounter: {
    label: "Cross Counter",
    kiCost: 0,
    summary: "Clash with your Defense Value halved, then strike back with a Basic Attack out of sequence."
  },
  // Counter (a Signature Technique Advantage): "you may use the Signature Technique Maneuver to use
  // this Signature Technique instead of the Basic Attack Maneuver. If you do, your Defense Value is
  // not halved." Chosen before the Dodge, since it decides the halving. Offered only to one who has
  // such a Technique.
  crossCounterSignature: {
    label: "Cross Counter (Signature Technique)",
    kiCost: 0,
    needsCounterTechnique: true,
    summary: "Clash with your whole Defense Value, then strike back with a Signature Technique that has "
      + "Counter, out of sequence. It is a use of the Signature Technique Maneuver."
  },
  guard: {
    label: "Guard",
    /** Each Energy Charge on the attack adds this much per Base Tier, up to `max`. */
    chargeSurcharge: { perCharge: 1, max: 4 },
    kiCostPerBaseTier: 8,
    summary: "Forgo the clash and be hit, but halve the Wound Roll against you and "
      + "drop its Damage Category by one. Each Energy Charge on the attack adds "
      + "1(bT) to what this costs, up to four."
  }
});

/**
 * The effects the Intervene Maneuver can be used for.
 *
 * Shaped like the Defend options, and priced the same way - the Maneuver's own cost is
 * "varies", and the effect chosen is what sets it.
 *
 * Two of them ask for movement the system does not do: "move yourself to an unoccupied
 * Square that is within range of your Boosted Speed and is between your Ally and the
 * Character who used the Attacking Maneuver". Where a character stands is the table's to
 * settle - there is no pathing here, and no notion of which Squares are occupied - so
 * the requirement is stated on the card, with the Boosted Speed beside it, and whether
 * it was met is a thing the players say out loud. `movement` is what gets said.
 */
export const INTERVENE_OPTIONS = Object.freeze({
  defenseWall: {
    label: "Defense Wall",
    kiCost: 0,
    /** Takes the Wound Roll in the Ally's place, whatever else happens. */
    takesWound: true,
    /** "Increase your Soak Value by 1/2 (rounded up)" for this attack. */
    soakBonusFraction: 2,
    movement: "Move to an unoccupied Square within your Boosted Speed, between your Ally "
      + "and the attacker - or push the Ally back one Square and take their place.",
    summary: "Take the Wound Roll in your Ally's place, with your Soak Value increased "
      + "by half. If it Defeats you, what is left over reaches them through their own "
      + "Soak and Damage Reduction."
  },
  deflect: {
    label: "Deflect",
    kiCostPerBaseTier: 2,
    /** Won, the attack is turned aside from everyone it reached. */
    clashes: true,
    /** Lost, the Wound Roll is taken in the Ally's place, one Category harder. */
    takesWoundOnLoss: true,
    damageCategoryShiftOnLoss: 1,
    movement: "Move to an unoccupied Square within your Boosted Speed, between your Ally "
      + "and the attacker, or adjacent to your Ally.",
    summary: "Might Clash with the attacker. Win and the attack is deflected away from "
      + "everyone it reached. Lose and you take the Wound Roll in your Ally's place, one "
      + "Damage Category harder for you."
  },
  distantDeflect: {
    label: "Distant Deflect",
    kiCostPerBaseTier: 8,
    clashes: true,
    /** Nothing is said about losing, so losing costs nothing but the Ki. */
    summary: "Might Clash with the attacker from where you stand. Win and the attack is "
      + "deflected away from everyone it reached. Lose and the attack goes on as it was."
  }
});

/**
 * What one Intervene option costs this character.
 *
 * The same road the Defend options take, down to the Slot being named after the option -
 * so an effect that cheapens Deflect cannot touch Distant Deflect.
 */
export function interveneOptionCost(option, actor) {
  const definition = INTERVENE_OPTIONS[option];
  if (!definition) return 0;

  const base = definition.kiCostPerBaseTier
    ? definition.kiCostPerBaseTier * actor.system.baseTierOfPower
    : (definition.kiCost ?? 0);

  return Math.max(0,
    applySlot(actor.system.effects?.slots, `intervene.${option}.kiCost`, base));
}

/**
 * Whether this character may step in for that Ally against this attack.
 *
 * Two rules, and they refuse for different reasons.
 *
 * The attack must not have been aimed at you: "when an Ally who is not at Long Range is
 * hit by an Attacking Maneuver (that did not also target you)". Stepping in front of
 * something already coming for you is not stepping in front of anything.
 *
 * And one per Ally: "if you use the Intervene Maneuver, no other Character can use the
 * Intervene Maneuver for your selected Ally against that Attacking Maneuver." One per
 * Ally rather than one per attack - a Maneuver that caught four people can be intervened
 * against four times, by four different characters, once each.
 *
 * @returns {null|string} null if it may be used, otherwise why it may not
 */
export function whyNotIntervene(actor, allyUuid,
                                { interventions = [], targetUuids = [] } = {}) {
  if (actor.uuid === allyUuid) return "You cannot Intervene for yourself.";
  const ally = globalThis.fromUuidSync?.(allyUuid);
  if (ally && !areAllies(actor, ally)) return `${ally.name} is not ${actor.name}'s Ally.`;

  if (targetUuids.includes(actor.uuid)) {
    return `${actor.name} was targeted by this Attacking Maneuver, so they cannot Intervene against it.`;
  }

  // Not a Float Mirror or a Conduit of Spirit of that Ally's own, kept beside them: no Intervene.
  const taken = interventions.find(entry => (entry.allyUuid === allyUuid) && (!entry.effect || INTERVENE_OPTIONS[entry.effect]));
  if (taken) return `${taken.name} has already Intervened for them against this attack.`;

  return null;
}

/**
 * What one Defend option costs this character, resolving the (bT) notation and any
 * Talent that discounts it. A discount can never make a Maneuver pay you.
 */
export function defendOptionCost(option, actor, attack = null, { base: setBase = null, noSurcharge = false } = {}) {
  const definition = DEFEND_OPTIONS[option];
  // What an effect sets it to "before any other modifications" - Martial Artist (3)'s Guard at 2(T).
  const base = Number.isFinite(setBase) ? setBase : definition.kiCostPerBaseTier
    ? definition.kiCostPerBaseTier * actor.system.baseTierOfPower
    : (definition.kiCost ?? 0);

  // Guard gets dearer the more the attack was charged: "+1(bT) for each Energy Charge
  // on your Opponent's Attacking Maneuver (max. +4(bT))". The cap is on the Charges
  // counted, not on the Ki - four Charges is as expensive as seven.
  // Legacy of the Scholars (3): "ignoring the increase to the Ki Point Cost of the Guard option ... from any Energy Charges".
  const surcharge = (definition.chargeSurcharge && !noSurcharge)
    ? Math.min(attack?.energyCharges ?? 0, definition.chargeSurcharge.max)
      * definition.chargeSurcharge.perCharge * actor.system.baseTierOfPower
    : 0;

  // The Slot names the option, so an effect that discounts Guard cannot touch Parry.
  // The whole cost goes through the engine rather than a hand-rolled sum, which is
  // what makes flat and (bT) discounts work here - reading only perTier is why they
  // silently did nothing before.
  // The surcharge rides on top of whatever the option costs after any discount: an
  // effect that cheapens Guard cheapens Guard, not the Charges on the attack.
  const encompassing = (attack?.technique?.features ?? []).filter(id => id === "encompassing-attack").length;
  return Math.max(0,
    applySlot(actor.system.effects?.slots, `defend.${option}.kiCost`, base) + surcharge
    + (2 * encompassing * (actor.system.baseTierOfPower ?? 1)));
}

/** Action types a Maneuver can spend. Instant and Out-of-Sequence spend none. */
export const ACTION_TYPES = Object.freeze(["standard", "counter"]);

/**
 * Spend a Maneuver's Ki Point cost, or report that the character cannot afford it.
 *
 * Action Costs are not spent: that needs a notion of the current Combat Round to
 * reset the pool against, which the system does not have yet.
 *
 * @returns {Promise<boolean>} Whether the Maneuver may proceed.
 */
export async function spendManeuverCost(actor, maneuver, costOverride = null) {
  // What paid for the one before it, in mind still where this one is not paid (a Blockade stopping the first gives that back).
  const paidKey = `${actor?.uuid}:${maneuver?.id ?? maneuver?.name}`;
  const { rememberVehiclePaid, vehiclePaidOf } = await import("./vehicles.mjs");
  const before = [DIVINE_PAID, STAMINA_PAID, KI_PAID].flatMap(map => [paidKey, `${paidKey}.wager`].map(key => [map, key, map.get(key)]));
  const vehicleBefore = vehiclePaidOf(paidKey);
  if (await payManeuverCost(actor, maneuver, costOverride)) return true;
  for (const [map, key, was] of before) if (was === undefined) map.delete(key); else map.set(key, was);
  if (vehicleBefore) rememberVehiclePaid(paidKey, vehicleBefore);
  return false;
}

async function payManeuverCost(actor, maneuver, costOverride) {
  // A Vehicle's Pilot: "When using the Movement Maneuver or an Attacking Maneuver as a Pilot, use the Vehicle's Ki Points instead of
  // your own" - and its Capacity, the Ki Wager with them (the user's). Paid by it (vehicles.mjs), through the GM where it is not theirs.
  // The Energy Charge Maneuver too (the user's): it feeds the Vehicle's attack.
  const vehicle = (maneuver?.attacking || maneuver?.movement || maneuver?.profile || maneuver?.charge) ? pilotedBy(actor) : null;
  // Paid anew: what paid for one before it, made and done with, is not what a refund of this one gives back (its Vehicle's, its Divine Ki's).
  const paidKey = `${actor?.uuid}:${maneuver?.id ?? maneuver?.name}`;
  DIVINE_PAID.delete(paidKey);
  STAMINA_PAID.delete(paidKey);
  KI_PAID.set(paidKey, { cost: 0, capacity: 0 });
  // Its Ki Wager paid apart (below), before the rest of it: kept while that is paid.
  if (!maneuver?.restOfApart) KI_PAID.delete(`${paidKey}.wager`);
  (await import("./vehicles.mjs")).forgetVehiclePaid(paidKey);
  if (vehicle) return (await import("./vehicles.mjs")).spendVehicleCost(actor, vehicle, maneuver, costOverride ?? maneuver.kiCost ?? 0);
  const capacityCost = Number.isFinite(maneuver?.capacityCost) ? maneuver.capacityCost : null;
  const cost = costOverride ?? maneuver.kiCost ?? 0;
  if (cost <= 0) return true;
  // A Unique Ability with that word in its name, once an Encounter without its Ki Point Cost (`unique.freeNamed.<word>`) - asked.
  if ((maneuver?.tags ?? []).includes("uniqueAbility") && await freeNamedUnique(actor, maneuver, cost)) return true;
  // Or itself named (`unique.freeOf.<id>`).
  if ((maneuver?.tags ?? []).includes("uniqueAbility") && await freeUnique(actor, maneuver, cost)) return true;

  // What pays it (the user's, 2026-11-28): the chip's choice where its window had one (`costPool`) - asked here where none was drawn
  // (ki-pools.mjs askKiPool), and only where something besides Ki could pay it. A God Maneuver pays in Divine Ki, always.
  let pool = maneuver?.costPool ?? "";
  if (!pool && !maneuver?.godManeuver) {
    // Its Narrative Stamina answered no already (`noStamina`): not offered again.
    pool = await askKiPool(actor, { amount: cost, capacity: (capacityCost === null) ? cost : Math.max(0, capacityCost),
      // What Divine Ki is spared of an attack's: enough of it for the rest will do.
      divineLess: maneuver?.attacking ? divineCostLess(actor, maneuver.divineProfile, { cost, floor: Number(maneuver.kiFloor) || 0, apart: Number(maneuver.kiApart) || 0 }) : 0,
      ...(maneuver?.noStamina ? { stamina: 0 } : {}) }, maneuver?.name ?? "");
    if (!pool) return false;
  }
  // Ki chosen: Ki alone, no Narrative Stamina in its place.
  if (pool === "ki") maneuver = { ...maneuver, noStamina: true };

  const { ki, capacity } = actor.system;
  // What comes out of Capacity, where that is less than the Ki paid: Perfect Strike's "Halve the
  // reduction to your Capacity Rate from any Ki Points spent on this Signature Technique's Ki Point
  // Cost (you must still pay the full Ki Point Cost)".
  const fromCapacity = (capacityCost === null) ? cost : Math.max(0, capacityCost);

  // God Ki: "you may use your Divine Ki Points as if they were normal Ki Points" - the whole price or none of it ("you
  // cannot also contribute to that instance of paying Ki using normal Ki Points"), at "1/2 (rounded up) of the Capacity
  // Rate", while the sheet's Spend Divine Ki is on and there is enough of it.
  // A God Maneuver's Ki Wager in Ki Points: "you could use DKP to pay for the Ki Point Cost for an Attacking Maneuver and
  // then Ki Wager with your normal Ki Points, as they are two different instances of paying" - paid apart, as any Ki
  // Points (Divine Ki where the sheet says), and the rest as the God Maneuver's.
  // Any attack's Ki Wager paid by a chip of its own unlike the Ki Point Cost's (`wagerPool`, the user's 2026-11-29: "two instances of
  // paying Ki") - Narrative Stamina for the one, Ki for the other - apart the same way; the rest's Capacity less the wager's.
  const apart = (maneuver?.godManeuver || maneuver?.wagerPool) ? Math.min(cost, Math.max(0, Number(maneuver.wagerApart) || 0)) : 0;
  if (apart) {
    const wager = { id: `${maneuver.id}.wager`, name: maneuver.name, costPool: maneuver.wagerPool || ((pool === "ns") ? "ns" : "ki"),
      ...(maneuver.wagerIgnoresCapacity ? { capacityCost: 0 } : {}) };
    if (!await spendManeuverCost(actor, wager, apart)) return false;
    const rest = { ...maneuver, restOfApart: true, wagerApart: 0, wagerPool: "", kiFloor: Math.max(0, (Number(maneuver.kiFloor) || 0) - apart),
      kiApart: Math.max(0, (Number(maneuver.kiApart) || 0) - apart),
      ...((capacityCost !== null) ? { capacityCost: Math.max(0, capacityCost - (maneuver.wagerIgnoresCapacity ? 0 : apart)) } : {}) };
    if (await spendManeuverCost(actor, rest, cost - apart)) return true;
    await refundManeuverCost(actor, { ...wager, kiCost: apart });
    return false;
  }

  const divine = actor.system.divineKi;
  // A God Maneuver: "spend Divine Ki Points to use" - always, and only them.
  if (maneuver?.godManeuver && (!divine?.active || ((Number(divine.value) || 0) < cost))) {
    ui.notifications.warn(`${actor.name} needs ${cost} Divine Ki Points for ${maneuver.name} and has ${Number(divine?.value) || 0}.`);
    return false;
  }
  // Cosmic Flow (3): "If you would use Divine Ki Points to pay the Ki Point Cost of an Attacking Maneuver, reduce the Ki Point Cost by 2(T)".
  // God Class Up's Hero - Triggered, 1/Round (the user's): any Maneuver paid in Divine Ki, asked whether it is this one, once a Combat
  // Round (`maneuver.divineKiCostOnce`).
  const paysDivine = divine?.active && ((pool === "dkp") || maneuver?.godManeuver);
  const onceUsed = (actor.system.talentUses?.round ?? []).includes("divineKiCost:once");
  // Neither takes an Attacking Maneuver under its Minimum Ki Point Cost (`kiFloor`, attackKiFloor - the owner's, 2026-12-22), nor any of a Ki Wager
  // paid with it (`kiApart`). A Profile half of whose cost is paid, half of what both left it (divineCostLess).
  const floor = Number(maneuver?.kiFloor) || 0;
  const spared = (cut = 0) => maneuver?.attacking ? divineCostLess(actor, maneuver.divineProfile, { cost, floor, apart: Number(maneuver.kiApart) || 0, cut })
    : Math.min(cut, Math.max(0, cost - floor));
  const attackCut = paysDivine ? spared() : 0;
  const onceCut = (paysDivine && !onceUsed && (cost > 0))
    ? spared(Math.max(0, -(Number(actor.system.effects?.slots?.["maneuver.divineKiCostOnce"]?.add) || 0))) - attackCut : 0;
  const onceOff = (onceCut && ((Number(divine.value) || 0) >= Math.max(0, cost - onceCut))
    && await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${actor.name} - ${maneuver.name}` },
      content: `<p>Paid in Divine Ki Points: ${onceCut} cheaper (God Class Up's Hero - once a Combat Round)?</p>`, rejectClose: false })) ? onceCut : 0;
  const divineOff = attackCut + onceOff;
  if (divineOff && ((Number(divine.value) || 0) >= Math.max(0, cost - divineOff))) {
    const paid = Math.max(0, cost - divineOff);
    const halved = Math.ceil(Math.min(fromCapacity, paid) / 2);
    if (halved > capacity.remaining) {
      ui.notifications.warn(`${actor.name} has ${capacity.remaining} Capacity left this round and ${maneuver.name} costs ${halved} in Divine Ki.`);
      return false;
    }
    await actor.update({ "system.divineKi.value": divine.value - paid, "system.capacity.spent": capacity.spent + halved,
      ...(onceOff ? { "system.talentUses.round": [...(actor.system.talentUses?.round ?? []), "divineKiCost:once"] } : {}) });
    DIVINE_PAID.set(`${actor.uuid}:${maneuver.id ?? maneuver.name}`, { cost: paid, capacity: halved, had: Number(divine.value) || 0 });
    await (await import("./chat.mjs")).divineSpent(actor, paid);
    return true;
  }
  if (divine?.active && ((pool === "dkp") || maneuver?.godManeuver) && ((Number(divine.value) || 0) >= cost)) {
    const halved = Math.ceil(fromCapacity / 2);
    if (halved > capacity.remaining) {
      ui.notifications.warn(`${actor.name} has ${capacity.remaining} Capacity left this round and ${maneuver.name} costs ${halved} in Divine Ki.`);
      return false;
    }
    await actor.update({ "system.divineKi.value": divine.value - cost, "system.capacity.spent": capacity.spent + halved });
    DIVINE_PAID.set(`${actor.uuid}:${maneuver.id ?? maneuver.name}`, { cost, capacity: halved, had: Number(divine.value) || 0 });
    await (await import("./chat.mjs")).divineSpent(actor, cost);
    return true;
  }

  // An Adversary's Narrative Stamina pays in Ki's place as the write is made (adversary.mjs payKiWithStamina): counted with
  // the Ki Points here - but not where the window asked and it was not to (`noStamina`).
  const stamina = maneuver?.noStamina ? 0 : staminaForKi(actor);
  if ((ki.value + stamina) < cost) {
    ui.notifications.warn(`${actor.name} needs ${cost} Ki Points for ${maneuver.name} and has ${ki.value}${
      stamina ? ` and ${stamina} Narrative Stamina` : ""}.`);
    return false;
  }

  // Capacity caps what may be spent within one Combat Round, on top of what the
  // pool holds.
  if (fromCapacity > capacity.remaining) {
    ui.notifications.warn(
      `${actor.name} has ${capacity.remaining} Capacity left this round and ${maneuver.name} costs ${fromCapacity}.`
    );
    return false;
  }

  const staminaBefore = staminaLeft(actor);
  await actor.update({
    "system.ki.value": ki.value - cost,
    "system.capacity.spent": capacity.spent + fromCapacity
  }, { dbuNoStamina: Boolean(maneuver?.noStamina) });
  // What the Stamina paid of it, so cancelling it gives that back to the Stamina and not to the Ki Points.
  const fromStamina = Math.max(0, staminaBefore - staminaLeft(actor));
  if (fromStamina) STAMINA_PAID.set(`${actor.uuid}:${maneuver.id ?? maneuver.name}`, fromStamina);
  KI_PAID.set(paidKey, { cost, capacity: Math.max(0, fromCapacity - fromStamina) });
  return true;
}

/** What an Adversary's Narrative Stamina last paid of a Maneuver, so taking it back gives back Stamina. */
const STAMINA_PAID = new Map();

/** Give back the Ki Points a Maneuver cost, when it is cancelled before resolving. */
/** What was last paid in Divine Ki for a Maneuver, so taking it back gives back Divine Ki. */
const DIVINE_PAID = new Map();

/** And in Ki Points, with the Capacity it took: what a Maneuver came to when it was paid - a refund read the listed price, nothing for one priced per Tier. */
const KI_PAID = new Map();

/** The pools a price comes out of, as they stand - read again after paying, for what the paying took (paidSince). */
export function poolSnapshot(actor) {
  return { ki: Number(actor?.system?.ki?.value) || 0, capacity: Number(actor?.system?.capacity?.spent) || 0,
    divine: Number(actor?.system?.divineKi?.value) || 0, stamina: staminaLeft(actor) };
}

/** What was paid since that snapshot: Ki Points, Capacity and Divine Ki Points - Divine Counter gives them back. */
/**
 * Whether an attack's Ki Point Cost was paid in Divine Ki Points - what it paid in them (`paid`, paidSince) less a Ki Wager made with them:
 * "If you spend Divine Ki Points to pay the Ki Point Cost" (True God of an Element (5), Pink Flame of Divinity (5)), "paid the Ki Point Cost
 * for with Divine Ki Points" (Blazing God (2)) - not a wager alone.
 */
export function divineCostPaid(declared) {
  const wageredDivine = declared?.wagerFromDivine ? Math.max(0, (Number(declared?.kiWager) || 0) - desperationLifeOf(declared)) : 0;
  return ((Number(declared?.paid?.divine) || 0) - wageredDivine) > 0;
}

export function paidSince(actor, before) {
  const now = poolSnapshot(actor);
  return { ki: Math.max(0, before.ki - now.ki), capacity: Math.max(0, now.capacity - before.capacity),
    divine: Math.max(0, before.divine - now.divine), stamina: Math.max(0, (Number(before.stamina) || 0) - now.stamina) };
}

/** What paid for a Maneuver of theirs last: its Vehicle, Divine Ki, the Narrative Stamina, their Ki Points and Capacity - or null. */
export async function paidForLast(actor, maneuver) {
  const key = `${actor?.uuid}:${maneuver?.id ?? maneuver?.name}`;
  const paid = { vehicle: (await import("./vehicles.mjs")).vehiclePaidOf(key), divine: DIVINE_PAID.get(key) ?? null, stamina: STAMINA_PAID.get(key) ?? 0,
    ki: KI_PAID.get(key) ?? null };
  return (paid.vehicle || paid.divine || paid.stamina || paid.ki?.cost) ? paid : null;
}

export async function refundManeuverCost(actor, maneuver) {
  // What paid it said by its card (`paidBy`, paidForLast): paid on another client.
  if (maneuver?.paidBy) {
    const key = `${actor.uuid}:${maneuver.id ?? maneuver.name}`;
    // That and nothing else: another of them paid since, on this client, is not what is given back.
    const vehicles = await import("./vehicles.mjs");
    if (maneuver.paidBy.vehicle) vehicles.rememberVehiclePaid(key, maneuver.paidBy.vehicle);
    else vehicles.forgetVehiclePaid(key);
    for (const [map, what] of [[DIVINE_PAID, maneuver.paidBy.divine], [STAMINA_PAID, maneuver.paidBy.stamina], [KI_PAID, maneuver.paidBy.ki]]) {
      if (what) map.set(key, what); else map.delete(key);
    }
  }
  // Its Ki Wager paid apart: back to what paid that.
  const wagerKey = `${actor.uuid}:${maneuver.id ?? maneuver.name}.wager`;
  if (KI_PAID.has(wagerKey)) await refundManeuverCost(actor, { id: `${maneuver.id ?? maneuver.name}.wager`, name: maneuver.name, kiCost: KI_PAID.get(wagerKey).cost });
  // Paid by the Vehicle its maker Pilots (vehicles.mjs): given back to it.
  if (await (await import("./vehicles.mjs")).refundVehicleCost(actor, maneuver)) return;
  const divine = DIVINE_PAID.get(`${actor.uuid}:${maneuver.id ?? maneuver.name}`);
  if (divine) {
    DIVINE_PAID.delete(`${actor.uuid}:${maneuver.id ?? maneuver.name}`);
    KI_PAID.delete(`${actor.uuid}:${maneuver.id ?? maneuver.name}`);
    return (await import("./conditions.mjs")).writeOn(actor, {
      "system.divineKi.value": Math.min(Math.max(divine.had ?? 0, actor.system.divineKi?.max ?? Infinity), (actor.system.divineKi?.value ?? 0) + divine.cost),
      "system.capacity.spent": Math.max(0, actor.system.capacity.spent - divine.capacity)
    });
  }
  // As it was paid, where it was here - else what whoever takes it back says.
  const kiPaid = KI_PAID.get(`${actor.uuid}:${maneuver.id ?? maneuver.name}`) ?? null;
  KI_PAID.delete(`${actor.uuid}:${maneuver.id ?? maneuver.name}`);
  const cost = kiPaid ? kiPaid.cost : (maneuver.kiCost ?? 0);
  if (cost <= 0) return;
  // The Narrative Stamina that paid part of it, back to the Stamina; the rest back to the Ki Points and the Capacity.
  const key = `${actor.uuid}:${maneuver.id ?? maneuver.name}`;
  const fromStamina = Math.min(cost, STAMINA_PAID.get(key) ?? 0);
  STAMINA_PAID.delete(key);
  const fromKi = cost - fromStamina;

  // Never refund past the pool's maximum, or cancelling would be a way to heal Ki.
  const restored = Math.min(actor.system.ki.refund ?? actor.system.ki.max, actor.system.ki.value + fromKi);
  await (await import("./conditions.mjs")).writeOn(actor, {
    "system.ki.value": restored,
    // The Capacity it used is released too, or a cancelled Maneuver would still
    // count against what may be spent this round.
    "system.capacity.spent": Math.max(0, actor.system.capacity.spent - (kiPaid ? kiPaid.capacity : fromKi)),
    ...(fromStamina ? { "system.narrativeStamina.value": staminaLeft(actor) + fromStamina } : {})
  });
}

/** One-question dialog returning the chosen action, or null if dismissed. */
async function pick(title, question, buttons) {
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title },
    content: `<p>${question}</p>`,
    buttons: [...buttons, { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  return (chosen && (chosen !== "cancel")) ? chosen : null;
}

/**
 * Group the Profiles the way they are chosen: those offered in more than one
 * Foundation come first, since picking one leaves the Foundation still to declare,
 * and the rest sit under the single Foundation they belong to.
 *
 * The per-Foundation groups are empty for now - Simple is the only Profile - but they
 * are what every Foundation-specific Profile will slot into.
 */
/**
 * What a Profile does, on hover.
 *
 * Written here rather than in the row because spelt out inline it is a paragraph per
 * Profile and the dialog grows to fit the longest - the same reason the Karmic Effects
 * put their wording on the name. What the system does not do yet is said last and
 * plainly, so a Profile that is half machinery and half table ruling says so where it
 * is chosen rather than after it is thrown.
 */
/**
 * The Magnitude an Area has when it does not say: "if an AoE does not have its Magnitude
 * declared, it is Standard by default."
 *
 * Kept as a rule rather than written into each Profile that omits one, so the published
 * text and the data say the same thing - Blast has "a Cone AoE" and names no Magnitude,
 * and that is what its entry says too.
 */
export const DEFAULT_AREA_MAGNITUDE = "standard";

/** What Magnitude this Area states, or the default where it states none. */
export function areaMagnitude(area) {
  return area?.magnitude ?? DEFAULT_AREA_MAGNITUDE;
}

/**
 * The Magnitudes in order: "Minor (0) - Sphere only, Standard (1), Large (2), Huge (3),
 * Destructive (4)". Increasing a Magnitude is a step along this list, and it ends at
 * Destructive.
 */
export const MAGNITUDES = Object.freeze(["minor", "standard", "large", "huge", "destructive"]);

/**
 * Where an Area ends up on that list once everything that adds Magnitudes has: its stated
 * (or default) Magnitude, plus `magnitudeSteps`, held to the ends of the list.
 */
export function magnitudeIndex(area) {
  if (!area) return -1;
  const stated = MAGNITUDES.indexOf(areaMagnitude(area));
  const base = (stated < 0) ? MAGNITUDES.indexOf(DEFAULT_AREA_MAGNITUDE) : stated;
  const steps = Number(area.magnitudeSteps) || 0;
  return Math.max(0, Math.min(MAGNITUDES.length - 1, base + steps));
}

/** The Magnitude an Area actually has, by name, after every step is taken. */
export function finalMagnitude(area) {
  return area ? MAGNITUDES[magnitudeIndex(area)] : "";
}

/**
 * How an Area of Effect is named on the card and in the picker.
 *
 * A name and nothing more. Nothing in this system measures an Area: what it covers is
 * the player's and the GM's to agree, and the attacker says who was caught with the
 * button on the card. So the shape and the Magnitude are words a reader checks their own
 * ruling against, which is exactly why a missing Magnitude has to read as Standard
 * rather than as nothing - it used to come out as "Undefined Cone".
 */
export function areaLabel(area) {
  if (!area) return "";
  // The Magnitude it ends up at, by name - a High Power Weapon's "increase the Magnitude ...
  // by 1 Magnitude" turns a Standard Line into a Large one. Nothing here measures an Area,
  // so the name is what a reader checks their ruling against.
  let name = `${finalMagnitude(area)} ${area.shape}`.replace(/(^|\s)\w/g, c => c.toUpperCase());
  // Limited Line: "your Line AoE ends 8 Squares from the Target Square".
  if (area.lengthSquares) name += ` (${area.lengthSquares} Squares)`;
  // Cataclysmic Attack: "covers the entire Battlefield". The reach, not the Magnitude.
  if (area.wholeBattlefield) name += " - entire Battlefield";
  // Applied twice: "an additional time but targeting different Squares".
  if (area.twice) name += " twice";
  if (area.centredOnTarget) return `${name} (centred on ${area.centreName || "the target"})`;
  if (area.anySquare) return `${name} (any Square)`;
  // Artillery Shot's: "any Square that is outside of your Melee Range".
  if (area.outsideMelee) return `${name} (a Square outside your Melee Range)`;
  return area.centredOnSelf ? `${name} (centred on you)` : name;
}

/**
 * Published lines and asides, as the markup a tooltip carries.
 *
 * Shared by Profiles and Maneuvers because it is the same thing on the page: the
 * rulebook's own words laid out as it prints them, and underneath, kept visibly apart,
 * whatever this implementation or this character has added to them.
 *
 * Built as HTML rather than as lines joined by newlines: `data-tooltip` is injected as
 * HTML, so a newline in it is just whitespace and the whole entry came out as one
 * run-on paragraph. `data-tooltip-html` is the attribute that means it.
 */
export function entryTip(lines, notes = []) {
  const body = lines.map(line => {
    // An empty line is a paragraph break the text itself has, so it is drawn as one
    // rather than closed up.
    if (!line) return `<div class="dbu-entry-break"></div>`;

    const bullet = /^[*•]/.test(line);
    return `<div class="dbu-profile-line${bullet ? " dbu-profile-bullet" : ""}">${
      Handlebars.escapeExpression(line)}</div>`;
  }).join("");

  const aside = notes.filter(Boolean).map(note =>
    `<div class="dbu-profile-note">${Handlebars.escapeExpression(note)}</div>`).join("");

  if (!body && !aside) return "";
  return `<div class="dbu-profile-tip">${body}${aside}</div>`;
}

/**
 * What a Maneuver has to say, as the pieces a row lays out when it is opened.
 *
 * Two bodies of text, answering different questions. The description is this character's
 * - the pencil on the row edits it, through Foundry's own editor, so it is HTML and is
 * rendered rather than escaped: what somebody wrote as two paragraphs shows as two
 * paragraphs. The entry is the rule, word for word as the rulebook prints it, which is
 * what a Profile's own hover shows and for the same reason: somebody reading a Maneuver
 * is reading the text they know, and a tidied-up version of it is one more thing to
 * reconcile at the table.
 *
 * A row rather than a hover, because a hover cannot be read at leisure or scrolled, and
 * the whole Defend Maneuver in one was taller than the display. The Profile picker keeps
 * its hover: that is a dialog being chosen from, not a list being read.
 *
 * The description is shown when it is theirs rather than the one the definition ships
 * with. Re-describing a Maneuver is much of the point of their being Items - a Basic
 * Attack reflavoured as something of your own - so what somebody writes there has to
 * read somewhere. The shipped summary does not need to: the entry below it says the same
 * thing and says it better, which is why the entries were written out in the first
 * place.
 *
 * @param {object} maneuver  a definition, from definitionOf() or the registry
 * @returns {{lines: {text: string, bullet: boolean, gap: boolean}[], description: string,
 *           empty: boolean}}
 */
export function maneuverEntry(maneuver) {
  // The file's entry wherever the file has one, rather than the copy's. A character
  // granted a Maneuver last week holds the wording the file had last week, and six of
  // these were granted with an entry the parser had truncated at its first blank line -
  // so every one of those copies carries a third of its entry. The rules live in
  // traits/, and this is one of them.
  //
  // The copy's own wording is what a Maneuver with no file has: a Signature Technique or
  // a Unique Ability is bought per character and exists only as an Item, so the Item is
  // the only place its wording could live.
  const published = maneuvers.get(maneuver.id);
  const printed = printedLines(published?.text || maneuver.text || "");

  const own = String(maneuver.description ?? "").trim();
  const shipped = String(published?.description ?? "").trim();

  // Rewritten on the Description tab, it is what the row reads, in place of the entry (the user's, 2026-12-03: the tab's one
  // editor opens with the entry, and what is saved there is what is read) - unless it says just what the entry says, saved
  // unchanged: then the file's stays, and goes on following the file. Emptied, the entry again.
  if (own && (own !== shipped) && printed.length && (plainText(own) !== plainText(printed.join(" ")))) {
    return { lines: [], description: own, empty: false };
  }
  // With no entry to quote, the description is all there is - the case for a homebrew
  // Maneuver and for the five Core ones whose printed entry was never given here. Then
  // it is shown whether or not it is theirs, because it is the only thing there is.
  const description = printed.length ? "" : own;

  const lines = printed.map(line => ({
    text: line,
    // The rulebook's own markers, not ours: a bullet opens an option, and an empty line
    // is a paragraph break the text itself has.
    bullet: /^[*\u2022]/.test(line),
    gap: !line
  }));

  return { lines, description, empty: !lines.length && !description };
}

/**
 * A Maneuver's entry as HTML, a paragraph a line - what its Description tab's editor opens with where nothing of their own is
 * written there (the file's entry wherever the file has one, as maneuverEntry reads it).
 */
export function entryHtml(maneuver) {
  const published = maneuvers.get(maneuver?.id);
  return printedLines(published?.text || maneuver?.text || "").filter(Boolean)
    .map(line => `<p>${Handlebars.escapeExpression(line)}</p>`).join("");
}

/** What a piece of HTML says, tags and spacing aside - an editor's saved copy of the entry, told from the entry. */
function plainText(html) {
  return String(html ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#0?39;|&apos;/g, "'").replace(/\s+/g, " ").trim();
}

/**
 * What a Profile says, on hover.
 *
 * The rulebook's own words, and nothing rewritten: a player choosing a Profile is
 * choosing against the text they know, and a tidied-up version of it is one more thing
 * to reconcile at the table.
 *
 * What the system leaves to the table goes underneath, kept visibly apart - it is not
 * part of the rule, it is how this implementation asks to be driven.
 *
 * Built as HTML rather than as lines joined by newlines: `data-tooltip` is injected as
 * HTML, so a newline in it is just whitespace and the whole entry came out as one
 * run-on paragraph. `data-tooltip-html` is the attribute that means it.
 */
function profileTip(profile) {
  const printed = printedLines(profile.text);
  const notes = [];

  if (profile.grantsAdvantage === "charging-assault") {
    notes.push("Move on the map first, then say how far you came - the line, the "
      + "distance and where you end up are yours to make; the Squares are what the "
      + "bonuses are worked out from.");
  }
  if (profile.grantsAdvantage === "knockback") {
    notes.push("Deal Damage and the card offers the Might Clash. Win it and move them "
      + "yourself; what the collision costs is yours and the GM's to set, and the "
      + "button takes it straight off their Life.");
  }
  if (profile.area) {
    notes.push("Add the others it catches with the button on the card - who the "
      + `${areaLabel(profile.area)} covers is yours and the GM's to agree.`);
  }
  if (profile.createsFeature) {
    notes.push("Place the Feature yourself, if you want it - the card says what it is "
      + "made of.");
  }
  if (profile.needs) notes.push(`Not automated: ${profile.needs}`);

  const tip = entryTip(printed, notes);
  if (!tip) return "";

  return ` data-tooltip-html="${Handlebars.escapeExpression(tip)}"`;
}

/**
 * What a Foundation demands of every Profile under it, on the group that holds them.
 *
 * The rulebook says it once, at the head of the Foundation's Profiles, rather than on
 * each of them - so it is said once here too, where the group is.
 */
/**
 * Why each Foundation is shut to this character, if any is.
 *
 * Keyed by Foundation, and the value is the reason - which is what the player is shown,
 * since a control that is greyed out and says nothing is a control that looks broken.
 *
 * Worked out once per dialog rather than per row: the answer is the same for every
 * Profile under a Foundation, that being what a Foundation rule is.
 */
function shutFoundations(actor, foundations) {
  const shut = {};
  if (!actor) return shut;

  for (const key of Object.keys(foundations ?? {})) {
    const refused = whyNotThisFoundation(actor, key, foundations[key]?.label ?? key);
    if (refused) shut[key] = refused;
  }
  return shut;
}

/**
 * One group of Profiles, drawn either as a list to choose from or as a shut door.
 *
 * A Foundation the character cannot use is not a disclosure widget at all - the whole
 * point is that it does not open, and a `<details>` that is merely closed is one click
 * from being open. So it is drawn as a plain block that says the group's name and why it
 * is shut, and the Profiles under it are not rendered: nothing to select, nothing to
 * reveal, and a reason on the face of it.
 */
function profileSection(group, items, shut) {
  const reason = shut[group.key];
  if (reason) {
    return `<div class="dbu-profile-group dbu-profile-shut"
                 data-tooltip="${Handlebars.escapeExpression(reason)}">
      <div class="dbu-profile-shut-name">${Handlebars.escapeExpression(group.label)}
        <em>${Handlebars.escapeExpression(reason)}</em></div>
    </div>`;
  }

  if (!items) {
    return `<details class="dbu-profile-group dbu-profile-empty">
      <summary>${Handlebars.escapeExpression(group.label)} <em>none yet</em></summary>
    </details>`;
  }

  return `<details class="dbu-profile-group" open>
    <summary${groupTip(group)}>${Handlebars.escapeExpression(group.label)}</summary>
    ${items}
  </details>`;
}

function groupTip(group) {
  const note = FOUNDATION_NOTES[group.key];
  return note ? ` data-tooltip="${Handlebars.escapeExpression(note)}"` : "";
}

/** Whether a Profile is open to this character: one an effect must give - the Glass Profile - only where it is given. */
export function profileOpen(actor, id) {
  const slot = PROFILES[id]?.accessSlot;
  return !slot || (actor?.system?.effects?.slots?.[slot] === true);
}

function profileGroups(foundations, allowed = [], actor = null) {
  const groups = [{ key: "multi", label: "Multi-Foundation", profiles: [] }];
  for (const [key, foundation] of Object.entries(foundations)) {
    groups.push({ key, label: foundation.label, profiles: [] });
  }

  // A Maneuver that allows some Profiles rather than one or all of them. Between the two
  // shapes that already existed: `profile` names exactly one and skips the question, and
  // "any" offers everything. The Tail Attack offers two, and which two depends on a choice
  // its owner made once - so the list is passed in rather than read off the Maneuver here.
  const only = new Set(allowed);

  for (const [id, profile] of Object.entries(PROFILES)) {
    if (only.size && !only.has(id)) continue;
    if (!profileOpen(actor, id)) continue;
    const group = (profile.foundations.length > 1)
      ? groups[0]
      : groups.find(candidate => candidate.key === profile.foundations[0]);
    group?.profiles.push({ id, ...profile });
  }

  return groups;
}

/**
 * Ask which Profile an attack uses and, when the Profile spans more than one, which
 * Foundation - the Foundation is what decides the Damage Attribute behind Wound.
 *
 * A Maneuver naming one Profile skips the first question, and a Profile that belongs
 * to a single Foundation answers the second on its own. Shared, because an attack has
 * to be declared the same way however it is reached - from the sheet, or out of
 * sequence.
 *
 * `limits` is what something else has imposed on this particular attack, where anything
 * has: `noArea` refuses a Profile with an Area of Effect, and `wagerCap` brings the Ki
 * Wager's ceiling down. Empty for every attack nobody put conditions on, which is nearly
 * all of them.
 *
 * @returns {Promise<?{profile: string, foundation: string}>}
 */
export async function declareAttack(maneuver, foundations, actor, limits = {}) {
  // Its Declaration (the user's, 2026-12-05): the window answered, nothing else asked or taken - all of it once it is made (`declareOnly`).
  if (limits.declareOnly) {
    const answered = await pickProfile(maneuver, foundations, actor, limits);
    if (answered?.switchTo) return { switchTo: answered.switchTo };
    return answered ? { ...answered, declaredOnly: true } : null;
  }
  // Entrusted (4): Full Wager and All or Nothing, asked before the Ki Wager is.
  const { declarationSnapshot } = await import("./use-maneuver.mjs");
  const first = limits.took ? declarationSnapshot(actor) : null;
  // `bare`: a Profile and its Foundation alone (a Duel's Initiating Attack) - nothing asked that a price or a use is taken for: it would carry none of it.
  if (!limits.bare) {
    const allIn = await askEntrustedAllIn(actor, maneuver);
    if (allIn === null) return null;
    maneuver = await askPowerOfMovement(actor, allIn);
  }
  const after = first ? declarationSnapshot(actor) : null;
  if (first && (JSON.stringify(first) !== JSON.stringify(after))) limits.took(first, after);
  const picked = await pickProfile(maneuver, foundations, actor, limits);
  // Another Attacking Maneuver or Signature picked in the window: nothing declared, the use made again with it (use-maneuver.mjs).
  if (picked?.switchTo) return { switchTo: picked.switchTo };
  // What the answers take from here on is the declaration's: whoever may give it back reads what they had now.
  if (picked) limits.answered?.();
  const declared = (picked && maneuver.entrustedAllIn)
    ? { ...picked, entrustedAllIn: true, ...(maneuver.tensionCharges ? { tensionCharges: maneuver.tensionCharges } : {}) }
    : picked;
  if (!declared) return null;

  const { profile, kiWager, wagerFromLife = false, wagerFromDivine = false, foundation: tabFoundation = "" } = declared;

  // What this attack carries from the Signature Technique side: whatever the Maneuver
  // was built with, plus whatever the Profile hands out. Blitz grants Charging Assault
  // for free, and a Technique that bought the same Advantage for 10 TP arrives here
  // with it already in the list - so the two routes meet and neither is special.
  // Multi-Profile's second Profile hands out its own the same way: the attack "is considered to be
  // of that Profile".
  // And a Profile applied on top of it - God Strike's - hands out its own the same way.
  const advantages = (maneuver.appliedProfiles ?? []).reduce((list, id) => withGranted(list, PROFILES[id]?.grantsAdvantage),
    withGranted(withGranted(maneuver.advantages, PROFILES[profile]?.grantsAdvantage),
      PROFILES[maneuver.secondProfile ?? ""]?.grantsAdvantage));

  // The Advantages' numbers, typed in the window's Options (the user's, 2026-12-03) - asked in a window of their own only where none
  // was drawn.
  const typed = picked.window?.features;
  const answers = typed ? Object.fromEntries(featureAsks(advantages).map(ask => [ask.field, Math.max(0, Number(typed[ask.field]) || 0)]))
    : await askFeatures(maneuver, actor, advantages);
  if (!answers) return null;
  // What else the window answered - the Modifier Maneuvers, the Weapon - read where each is asked (use-maneuver.mjs).
  const windowPicks = picked.window ? { windowPicks: { modifiers: picked.window.modifiers, weapon: picked.window.weapon,
    technique: picked.window.technique, multi: picked.window.multi, blade: picked.window.blade, asked: picked.window.asked } } : {};

  const allInMark = {
    ...(declared.entrustedAllIn
      ? { entrustedAllIn: true, ...(declared.tensionCharges ? { tensionCharges: declared.tensionCharges } : {}) } : {}),
    // Power of Movement (2)'s Ki, paid with the attack.
    ...(maneuver.powerOfMovementKi ? { kiSpent: maneuver.powerOfMovementKi } : {}),
    // What its chips chose to pay with - the Ki Point Cost's and the Ki Wager's (the user's report, 2026-11-29: left behind here, the
    // Narrative Stamina on Auto paid the whole of it, whatever the chips said). And the Life Points Desperation adds to the wager: left behind,
    // they counted in it and were paid in Ki.
    ...Object.fromEntries(["costPool", "payStamina", "wagerPool", "desperationLife"].filter(key => declared[key] !== undefined).map(key => [key, declared[key]]))
  };
  if (!profile) {
    return withGreedCharges(actor, maneuver,
      await withLastResource(actor, await withOverwhelm(actor, { profile: "", foundation: "physical", kiWager, advantages, ...answers,
        ...allInMark, ...windowPicks })));
  }

  // A Foundation this character cannot use is offered greyed out rather than left off
  // the list: a missing button reads as a bug. A disabled button also cannot submit, so
  // clicking it does nothing and the dialog stays where it is.
  //
  // The name and nothing else. The reason used to be written into the label, and a
  // button is not a place for a sentence - two of them side by side became blocks of
  // wrapped text with the Foundation's name lost in the middle. It is said where there
  // is room for it: on the group these Profiles were chosen from, one step back.
  // Where the Maneuver pins one for this Profile in particular, that is the answer and
  // there is nothing to ask: "the Combination Profile of the Physical Foundation" names a
  // Foundation for a Profile that would otherwise offer three.
  const pinned = maneuver.profileFoundation?.[profile] ?? "";
  const available = pinned ? [pinned] : PROFILES[profile].foundations;
  const shut = shutFoundations(actor, foundations);

  // The Foundation tab the Profile was chosen under answers it (the user's, 2026-11-15): a Multi-Foundation Profile is made with the
  // Foundation being looked at, never asked after it.
  const foundation = (tabFoundation && available.includes(tabFoundation))
    ? tabFoundation
    : (available.length === 1)
    ? available[0]
    : await pick(
        `${maneuver.name} - ${PROFILES[profile].label} Profile`,
        "Which Foundation is this attack made with?",
        available.map(key => ({
          action: key,
          label: foundations[key].label,
          disabled: Boolean(shut[key]) && !favoredElement(actor, profile)
        }))
      );
  if (!foundation) return null;
  if (limits.bare) return { profile, foundation, kiWager, advantages, ...answers, ...windowPicks };

  return withGreedCharges(actor, maneuver,
    await withLastResource(actor, await withOverwhelm(actor, { profile, foundation, kiWager, wagerFromLife, wagerFromDivine,
      advantages: await withEnhancedFist(actor, maneuver, advantages, foundation), ...answers, ...allInMark, ...windowPicks,
      ...await askRapidFist(actor, maneuver, foundation) })));
}

/**
 * Rapid Fist (2): "If you use a Signature Technique that is a Physical Attack, you may double the Diminishing Defense penalty
 * currently suffered by the target(s) of that Attacking Maneuver for the duration of that Attacking Maneuver." Asked, once an
 * Encounter; carried as `rapidFist` (chat.mjs dodgeBonus).
 */
async function askRapidFist(actor, maneuver, foundation) {
  if ((foundation !== "physical") || !maneuver?.signature || maneuver.signatureTechnique
    || (actor?.system?.effects?.slots?.["rapidFist.diminishing"] !== true)) return {};
  const encounter = game.combat?.id ?? "none";
  if (actor.getFlag?.("dbu-ttrpg", "rapidFistEncounter") === encounter) return {};
  const yes = await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${actor.name} - Rapid Fist` },
    content: `<p data-tooltip="Once an Encounter">Double the Diminishing Defense its targets suffer, for this attack?</p>`, rejectClose: false });
  if (!yes) return {};
  await actor.setFlag("dbu-ttrpg", "rapidFistEncounter", encounter);
  return { rapidFist: true };
}

/**
 * Enhanced Fist (2): "If you use a Signature Technique that is a Physical Attack, you may apply a rank of Power Shot to that
 * Attacking Maneuver." Asked, once a Round - a rank more on this attack (held to Power Shot's three wherever it is read).
 */
async function withEnhancedFist(actor, maneuver, advantages, foundation) {
  if ((foundation !== "physical") || !maneuver?.signature || maneuver.signatureTechnique
    || (actor?.system?.effects?.slots?.["enhancedFist.powerShot"] !== true)) return advantages;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "enhancedFistRound") === round) return advantages;
  const yes = await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `${actor.name} - Enhanced Fist` },
    content: `<p data-tooltip="Once a Round">A rank of Power Shot on this attack?</p>`, rejectClose: false });
  if (!yes) return advantages;
  await actor.setFlag("dbu-ttrpg", "enhancedFistRound", round);
  return [...(advantages ?? []), "power-shot"];
}

/**
 * Entrusted (4): "If you would use the Basic Attack Maneuver, you may apply the Full Wager Advantage and All-or-Nothing
 * Disadvantage to that Attacking Maneuver. If you do, reset your Capacity to your Max Capacity before using this Attacking
 * Maneuver and then leave the Entrusted Special State after concluding that Attacking Maneuver." Once an Encounter - and
 * through the Signature Technique Maneuver instead where Questing Wisdom (2) allows it (`entrusted.signature`). Asked
 * before the Ki Wager; taken, the Capacity reset and the two put on the Maneuver, `entrustedAllIn` carried to the attack
 * (chat.mjs entrustedAllInEnds). The Maneuver as it then stands; null where the question was closed.
 */
async function askEntrustedAllIn(actor, maneuver) {
  if (!actor || !maneuver?.attacking || !((Number(actor.system?.states?.entrusted) || 0) > 0)) return maneuver;
  const technique = maneuver.signature && !maneuver.signatureTechnique;
  if ((maneuver.id !== BASIC_ATTACK) && !(technique && (actor.system.effects?.slots?.["entrusted.signature"] === true))) {
    return maneuver;
  }
  const encounter = game.combat?.id ?? "none";
  if (actor.getFlag?.("dbu-ttrpg", "entrustedAllIn") === encounter) return maneuver;
  const answer = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"], window: { title: "Entrusted" },
    content: `<p data-tooltip="Once an Encounter. Your Capacity reset to its Max first; Entrusted left once the attack is concluded.">Full Wager and All or Nothing?</p>`,
    buttons: [{ action: "yes", label: "Yes" }, { action: "no", label: "No", default: true }],
    rejectClose: false
  });
  if (!answer) return null;
  if (answer !== "yes") return maneuver;
  await actor.setFlag("dbu-ttrpg", "entrustedAllIn", encounter);
  await actor.update({ "system.capacity.spent": 0 });
  return { ...maneuver, advantages: withGranted(withGranted(maneuver.advantages, "full-wager"), "all-or-nothing"),
    entrustedAllIn: true, ...(await askTensionCharges(actor)) };
}

/**
 * Fight against Power (3): "If you apply the 4th effect of the Entrusted State to an Attacking Maneuver, you may apply an
 * Energy Charge to that Attacking Maneuver for every 2 stacks of Tension you possess. After concluding that Attacking
 * Maneuver, lose all stacks of Tension." Asked with it, once an Encounter; carried as `tensionCharges` (chat.mjs postAttack),
 * the Tension lost once the attack is concluded (entrustedAllInEnds).
 */
async function askTensionCharges(actor) {
  if (actor?.system?.effects?.slots?.["entrusted.tensionCharges"] !== true) return {};
  const charges = Math.floor((Number(actor.system.resources?.tension?.stacks) || 0) / 2);
  const encounter = game.combat?.id ?? "none";
  if (!charges || (actor.getFlag?.("dbu-ttrpg", "tensionChargesEncounter") === encounter)) return {};
  const yes = await foundry.applications.api.DialogV2.confirm({
    classes: ["dbu-dialog"], window: { title: "Fight against Power" },
    content: `<p data-tooltip="Once an Encounter. Every stack of Tension lost once the attack is concluded.">${charges} Energy Charge${
      (charges === 1) ? "" : "s"} for your Tension?</p>`,
    rejectClose: false
  });
  if (!yes) return {};
  await actor.setFlag("dbu-ttrpg", "tensionChargesEncounter", encounter);
  return { tensionCharges: charges };
}

/** Overwhelming Assault (2)'s four effects, each for 2 stacks of Overwhelm. */
const OVERWHELM_EFFECTS = Object.freeze([
  { key: "charge", label: "An Energy Charge" },
  { key: "magnitude", label: "AoE Magnitude +1", tip: "If it possesses an AoE" },
  { key: "ki", label: "Ki Point Cost -4(T)" },
  { key: "category", label: "Damage Category +1" }
]);

/**
 * Overwhelming Assault (2): "If you make an Attacking Maneuver, you may spend 2+ stacks of Overwhelm ... to apply one of
 * the following effects for every 2 stacks of Overwhelm spent (you cannot apply the same effect multiple times)" - asked
 * as the declaration ends, once a Round, where 2 stacks are held. What was picked is carried on the declaration as
 * `overwhelm` - the Charge, the Magnitude and the Category read by postAttack, the Ki by maneuverKiCost - and the stacks
 * spent once the attack is done (chat.mjs spendOverwhelm). Closed, none.
 */
async function withOverwhelm(actor, declared) {
  // What else pays for it with them (Over-Maximum, 2 each).
  const stacks = (await import("./effects/conditions.mjs")).freeStacks(actor, "overwhelm");
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if ((actor?.system?.effects?.slots?.["overwhelm.assault"] !== true) || (stacks < 2)
    || (actor.getFlag?.("dbu-ttrpg", "overwhelmRound") === round)) return declared;
  const most = Math.floor(stacks / 2);
  const escape = Handlebars.escapeExpression;
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"], window: { title: `${actor.name} - Overwhelming Assault` },
    content: `<p class="dbu-respond-hint">${stacks} Overwhelm: up to ${most}, 2 stacks each.</p>
      ${OVERWHELM_EFFECTS.map(effect => `<label class="dbu-respond-option"${effect.tip ? ` data-tooltip="${escape(effect.tip)}"` : ""}>
        <input type="checkbox" name="overwhelm" value="${effect.key}"/>
        <span class="dbu-respond-name">${escape(effect.label)}</span></label>`).join("")}`,
    buttons: [
      { action: "spend", label: "Spend", default: true, callback: (event, button, dialog) =>
        [...dialog.element.querySelectorAll('input[name="overwhelm"]:checked')].map(box => box.value) },
      { action: "none", label: "None", callback: () => [] }],
    rejectClose: false
  });
  const chosen = Array.isArray(picked) ? picked : [];
  if (!chosen.length) return declared;
  if (chosen.length > most) {
    ui.notifications.warn(`Overwhelming Assault: ${stacks} Overwhelm pays for ${most}.`);
    return withOverwhelm(actor, declared);
  }
  await actor.setFlag("dbu-ttrpg", "overwhelmRound", round);
  return { ...declared, overwhelm: { ...Object.fromEntries(chosen.map(key => [key, true])), spent: chosen.length * 2 } };
}

/**
 * Power of the Hera (4): "If you use an Ultimate Signature Technique, you may spend any number of Greed stacks to apply an
 * equal amount of Energy Charges to that Attacking Maneuver" - asked as the declaration ends, once a Combat Encounter, the
 * stacks spent then. Carried as `greedCharges`, read by postAttack.
 */
async function withGreedCharges(actor, maneuver, declared) {
  if (!declared || !maneuver?.ultimate || (actor?.system?.effects?.slots?.["greed.ultimateCharges"] !== true)) return declared;
  const stacks = Number(actor.system.resources?.greed?.stacks) || 0;
  const encounter = game.combat?.id ?? "none";
  if (!stacks || (actor.getFlag?.("dbu-ttrpg", "greedUltimateEncounter") === encounter)) return declared;
  const { askPlayerAmount, setResource } = await import("./chat.mjs");
  const charges = Math.min(stacks, await askPlayerAmount(actor, `${actor.name}: Power of the Hera`, stacks, "Energy Charges (Greed)"));
  if (!charges) return declared;
  await actor.setFlag("dbu-ttrpg", "greedUltimateEncounter", encounter);
  await setResource(actor, "greed", stacks - charges);
  return { ...declared, greedCharges: (Number(declared.greedCharges) || 0) + charges };
}

/**
 * Last Resource (3): "If you would use an Attacking Maneuver while below the Injured Health Threshold, you may apply a number
 * of Energy Charges up to your number of Overwhelm stacks to that Attacking Maneuver. After concluding that Attacking
 * Maneuver, lose a number of Overwhelm stacks equal to the amount of Energy Charges applied" - asked as the declaration
 * ends, Injured or Critical, once a Combat Encounter. Carried on `overwhelm` as `lastResource`, read by postAttack, and
 * its stacks added to those spent once the attack is done (chat.mjs spendOverwhelm). None asked, nothing spent.
 */
async function withLastResource(actor, declared) {
  if (!declared) return declared;
  const stacks = Number(actor?.system?.resources?.overwhelm?.stacks) || 0;
  const encounter = game.combat?.id ?? "none";
  const { PREDICATES } = await import("./effects/conditions.mjs");
  if ((actor?.system?.effects?.slots?.["overwhelm.lastResource"] !== true) || !stacks
    || !PREDICATES.belowThreshold({ data: actor.system }, "injured")
    || (actor.getFlag?.("dbu-ttrpg", "lastResourceEncounter") === encounter)) return declared;
  const { askPlayerAmount } = await import("./chat.mjs");
  const charges = await askPlayerAmount(actor, `${actor.name}: Last Resource`, stacks, "Energy Charges (Overwhelm)");
  if (!charges) return declared;
  await actor.setFlag("dbu-ttrpg", "lastResourceEncounter", encounter);
  const overwhelm = declared.overwhelm ?? {};
  return { ...declared, overwhelm: { ...overwhelm, lastResource: charges, spent: (Number(overwhelm.spent) || 0) + charges } };
}

/**
 * The numbers an attack's Advantages need before it can be rolled.
 *
 * Asked at Attack Declaration because that is where the rules that use them put their
 * movement - "at Attack Declaration, you may move up to your Boosted Speed" - so by
 * the time anything is rolled the answer is already settled and cannot be chosen to
 * suit the dice.
 *
 * Only the map is left to the player, and all of it: the straight line, the Melee
 * Range the movement ends in, the ceiling on how far. Moving the token has answered
 * those, and asking again would be asking the same question twice.
 *
 * @returns {Promise<object|null>} the answers, or null if the declaration was dropped
 */
export async function askFeatures(maneuver, actor, advantages) {
  const asks = featureAsks(advantages);
  if (!asks.length) return {};

  const rows = asks.map(ask => `
    <label class="dbu-wager">
      <span>${Handlebars.escapeExpression(ask.label)}</span>
      <input type="number" name="${ask.field}" value="0" min="0" max="${ask.max ?? 99}"/>
      <em>${Handlebars.escapeExpression(ask.hint)}</em>
    </label>`).join("");

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - Charge` },
    content: rows,
    buttons: [
      {
        action: "confirm",
        label: "Confirm",
        callback: (event, button, dialog) => Object.fromEntries(asks.map(ask => {
          const typed = Math.floor(Number(dialog.element.querySelector(`input[name="${ask.field}"]`)?.value));
          return [ask.field, Number.isFinite(typed) ? Math.max(0, typed) : 0];
        }))
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  return (chosen && (typeof chosen === "object")) ? chosen : null;
}

/**
 * One Profile as a row in the picker.
 *
 * Shared by the two places a Profile is chosen - when the attack is made, and in advance
 * when the Energy Charge Maneuver declares one - so a Profile that cannot be used is
 * refused the same way in both.
 *
 * A refused one is drawn greyed out with its reason rather than left off the list: a
 * missing row reads as a bug, and a disabled one answers the question the player was
 * about to ask. The radio is disabled too, so there is no way to confirm it.
 *
 * @param {{first: boolean, onFirst: function}} state  whether this row is the one that
 *        starts selected, and how to say that it took the slot
 */
function profileOption(profile, maneuver, actor, state, limits = {}, { value = profile.id, label = profile.label } = {}) {
  // What this attack was granted under comes first. A Profile refused because the grant
  // forbids it is refused for a different reason than one already spent, and the note
  // beside it says which - "spent" against a Profile nobody has spent reads as a bug.
  const forbidden = Boolean(limits.noArea && profile.area);
  const refused = forbidden
    ? `${profile.label} has an Area of Effect, and this Attacking Maneuver cannot.`
    : whyNotThisProfile(actor, maneuver, profile.id);
  const note = forbidden ? "Area of Effect"
    : onlySimple(actor, profile.id) ? "Simple only" : PROFILE_SPENT_LABEL;
  const selected = state.first && !refused;
  if (selected) state.onFirst();
  const cost = profileOptionCost(maneuver, profile.id, actor);
  const spared = divinePriceData(maneuver, profile.id, actor);

  return `<label class="dbu-profile-option${refused ? " dbu-profile-spent" : ""}"
      ${refused ? `data-tooltip="${Handlebars.escapeExpression(refused)}"` : ""}>
    <input type="radio" name="profile" value="${Handlebars.escapeExpression(value)}" data-cost="${cost}"
           data-cost-written="${Handlebars.escapeExpression(kiCostWritten(maneuver, profile.id))}"${profile.wagerFromLife ? " data-life" : ""}${
             (profile.grantsAdvantage === "full-wager") ? " data-full" : ""}${
             spared.divineTerms ? ` data-divine-terms="${spared.divineTerms}"` : ""}
           ${selected ? "checked" : ""} ${refused ? "disabled" : ""}/>
    <span class="dbu-profile-name"${profileTip(profile)}>${Handlebars.escapeExpression(label)}</span>
    ${refused ? `<em class="dbu-profile-spent-note">${note}</em>` : ""}
    <span class="dbu-profile-category">${DAMAGE_CATEGORIES[profile.damageCategory].label}</span>
    <span class="dbu-profile-cost">${cost} KP</span>
  </label>`;
}

/**
 * Just the Profile, with no wager and no Foundation.
 *
 * The Energy Charge Maneuver declares an Attacking Maneuver before it is thrown, and
 * the Profile is settled then - "the next Basic Attack has to be with that Profile".
 * What it costs and what Foundation carries it are still the attack's own business, so
 * they are asked when it is finally made.
 *
 * @returns {Promise<string|null>} A Profile id, or null if nothing was chosen.
 */
export async function pickProfileOnly(maneuver, foundations, hint = "", actor = null) {
  if (maneuver.profile && (maneuver.profile !== "any")) return maneuver.profile;

  const groups = profileGroups(foundations, maneuver.profileChoices ?? [], actor);
  let checked = false;

  const shut = shutFoundations(actor, foundations);

  const sections = groups.map(group => {
    if (!group.profiles.length) return "";
    // Nothing under a shut Foundation is drawn, so nothing under one can be selected -
    // and the first Profile that starts selected is never one of them. Its Favored Elements but.
    const open = shut[group.key] ? group.profiles.filter(profile => favoredElement(actor, profile.id)) : group.profiles;
    if (!open.length) return profileSection(group, "", shut);

    const items = open.map(profile => profileOption(profile, maneuver, actor, {
      first: !checked,
      onFirst: () => { checked = true; }
    })).join("");

    return profileSection(group, items, shut[group.key] ? { ...shut, [group.key]: "" } : shut);
  }).join("");

  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${maneuver.name} - Profile` },
    content: `${hint ? `<p class="dbu-respond-hint">${hint}</p>` : ""}
      <div class="dbu-profile-picker">${sections}</div>`,
    buttons: [
      {
        action: "confirm",
        label: "Confirm",
        callback: (event, button, dialog) =>
          dialog.element.querySelector('input[name="profile"]:checked')?.value ?? null
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  // Cancel answers with its own name, as Confirm does with nothing ticked (DialogV2.wait): neither is a Profile.
  return PROFILES[chosen] ? chosen : null;
}

/**
 * Whether this Modifier Maneuver can be applied to that Maneuver.
 *
 * "Each Modifier Maneuver has a Maneuver (or type of Maneuver) that it can be applied
 * to." Both shapes, because the rule names both: `baseManeuver: basic-attack` is one
 * Maneuver by its id, `baseManeuver: attacking` is every Attacking Maneuver, and the four
 * kinds name themselves. Several, separated by commas, is any of them.
 *
 * A Modifier that names nothing attaches to nothing. That is deliberate: a Base Maneuver
 * is part of what a Modifier *is*, and one written without it is unfinished rather than
 * universal.
 *
 * @returns {null|string} null if it may be applied, otherwise why it may not
 */
export function whyNotModify(modifier, base) {
  const wanted = [].concat(modifier?.baseManeuver ?? []).map(entry => String(entry).trim())
    .filter(Boolean);

  if (!wanted.length) {
    return `${modifier?.name ?? "This Modifier"} does not say which Maneuver it applies to.`;
  }
  if (!base) return "There is no Maneuver here to apply it to.";

  // A Modifier is not applied to another Modifier: what it attaches to is a Maneuver you
  // are doing, and a Modifier is not one of those on its own.
  if (base.type === "modifier") {
    return "A Modifier Maneuver cannot be applied to another Modifier Maneuver.";
  }

  const matches = wanted.some(entry => (entry === base.id)
    || (entry === base.type)
    // What is considered the Power Up Maneuver is one: Divine Flame.
    || ((entry === "power-up") && base.powerUp)
    || ((entry === "attacking") && base.attacking))
    // Drain Life: "You may use the Draining Attack Maneuver in response to the Signature Technique Maneuver for this Signature
    // Technique."
    || ((modifier.id === "draining-attack") && [...(base.signature?.features ?? []), ...(base.features ?? []), ...(base.advantages ?? [])]
      .some(entry => (entry?.id ?? entry) === "drain-life"));

  if (!matches) {
    return `${modifier.name} applies to ${wanted.join(" or ")}, not to ${base.name}.`;
  }

  // And what it will not apply to, which is a second sentence in the entry rather than a
  // narrowing of the first: Called Shot's Base Maneuver is "any Attacking Maneuver" and
  // its Effect says "that does not have an Area of Effect".
  const forbidden = [].concat(modifier.baseForbids ?? []).map(entry => String(entry).trim());
  // A Signature Technique's Area is the one its features built, which may not be its Profile's.
  // Pinpoint Precision: "If this Attacking Maneuver targets only a single Opponent, you can use the
  // Called Shot Maneuver on this Attacking Maneuver."
  const area = ("area" in base) ? base.area : PROFILES[base.profile]?.area;
  if (forbidden.includes("area") && area && !base.pinpointCalledShot) {
    return `${modifier.name} cannot be applied to an Attacking Maneuver with an Area of Effect.`;
  }

  return null;
}

/**
 * Whether this character may use this Special Maneuver, and why not when they may not.
 *
 * "You cannot use any Special Maneuvers until you have gained access to them through an
 * effect", and "a Special Maneuver for gaining 2+ Skill Ranks in that Skill" is the first
 * of the various sources that grant one. So there are two ways in and one way out: an
 * effect that wrote `allow`, a Skill with the Ranks for it, and a `forbid` that closes it
 * whichever way it was opened.
 *
 * Said rather than answered yes or no, because "you have not got this" is not useful on
 * its own - what a player wants to know is what would open it.
 *
 * @returns {null|string} null if it may be used, otherwise why it may not
 */
export function whyNotSpecial(actor, maneuver) {
  // Dimension Shatter: "you must meet a Power Threshold of 8" to have access to it (`powerThreshold:`; gravity.mjs).
  const threshold = Number(maneuvers.get(maneuver?.id)?.powerThreshold) || 0;
  if (threshold && (powerThresholdOf(actor).total < threshold)) return `${maneuver.name} asks a Power Threshold of ${threshold}: ${actor.name} has ${powerThresholdOf(actor).total}.`;
  if (maneuver?.godManeuver) return whyNotGod(actor, maneuver);
  if (!maneuver?.special) return null;

  const slots = actor?.system?.effects?.slots;

  // The class, which is a different question from this Maneuver by name. The Spectator
  // State closes the class - "you cannot use ... any Attacking Maneuvers, Special
  // Maneuvers, or Unique Abilities" - and said nothing for as long as there was no such
  // category here to close.
  if (!permits(slots, "specialManeuvers")) {
    return `${actor.name} cannot use Special Maneuvers right now.`;
  }
  if (!permits(slots, `maneuver.${maneuver.id}`)) {
    return `Something is keeping ${actor.name} from using ${maneuver.name}.`;
  }
  // A Villainous Maneuver: "a form of Special Maneuver that all Adversaries have access to".
  if ((maneuver.source === "Villainous Maneuver") && (actor?.type === "adversary")) return null;
  if (openedWithoutGear(actor, maneuver)) return null;
  // Debug's Maneuver Access: opened by hand, as an effect's grant would.
  if (debugManeuvers(actor).includes(maneuver.id)) return null;
  // Assimilation (3): a Goop of its holder's.
  if ((maneuver.id === "absorb") && goopAbsorbs(actor)) return null;

  // Or an Item they hold: the Energy-Suction Device - "While you possess this Item, gain
  // access to the Power Drain Special Maneuver". An Accessory only while it is worn: the
  // Jetpack's Soar.
  if ((actor?.items ?? []).some(item => (item.type === "gear")
    && (item.system?.grantsManeuver === maneuver.id)
    && ((item.system?.itemType !== "accessory") || item.system?.equipped))) return null;

  const fromSkill = (actor?.system?.specialManeuvers ?? [])
    .find(entry => entry.maneuver === maneuver.id);

  // What would open it, where a Skill would. A Maneuver nothing in the library opens is
  // one some effect has to hand over, and the reason says that instead of naming a Skill
  // that does not exist.
  return fromSkill
    ? `${maneuver.name} opens at ${fromSkill.needs} Ranks of ${fromSkill.skill}, and `
      + `${actor.name} has ${fromSkill.ranks}.`
    : `${actor.name} has not been granted access to ${maneuver.name}. A Special Maneuver `
      + "is gained through an effect.";
}

/**
 * Whether a character has a Special Maneuver by anything but an Item: an effect granting it,
 * or the Skill Ranks that open it.
 *
 * Asked apart from the Items because one rule turns on it: the Energy-Suction Device stores
 * a Power Drain's Ki when it is what gives the character Power Drain, and lets them choose
 * when they had it already.
 */
/**
 * A God Maneuver's access: "only available to those with access to Divine Ki Points" - the God Ki State - and gained from
 * whatever grants that one, each in its own way: a Transformation's "select 3 God Maneuvers", Ultra Instinct "Sign"'s
 * "while in Ultra Instinct 'Sign'", Divine Battle Born's "While you possess 1+ stacks". Every such effect writes
 * `allow maneuver.<id>` - so, as a Special Maneuver an effect hands over, it is open while that effect says so. Read by
 * the sheet (a closed one is not listed), the Maneuver's own door and out of sequence, as whyNotSpecial is.
 */
/**
 * The God Maneuvers ticked on the Settings tab's Debug (the user's, 2026-11-15): open as an effect's grant would open them - for
 * what nothing written grants yet - the God Ki State still asked.
 */
export const DEBUG_GOD_MANEUVERS = "debugGodManeuvers";

/**
 * Debug's Maneuver Access (the user's, 2026-11-16, in place of its God Maneuvers): any Special or God Maneuver - a Villainous one on an
 * Adversary's sheet - opened as an effect's grant would open it. The God Maneuvers ticked before it kept (their flag read too).
 */
export const DEBUG_MANEUVERS = "debugManeuvers";

export function debugManeuvers(actor) {
  const held = [actor?.getFlag?.("dbu-ttrpg", DEBUG_MANEUVERS), actor?.getFlag?.("dbu-ttrpg", DEBUG_GOD_MANEUVERS)]
    .flatMap(list => (Array.isArray(list) ? list : []));
  return [...new Set(held)];
}

/** Older name of the same list. */
export const debugGodManeuvers = debugManeuvers;

/**
 * What opens a Special or God Maneuver for this character besides Debug - "" where nothing does: an effect's grant, the Skill Ranks
 * that open it, an Item that gives it, Tail Proficiency, a Goop's Assimilation; a Villainous Maneuver, every Adversary.
 */
export function maneuverAccessLock(actor, maneuver) {
  const slots = actor?.system?.effects?.slots;
  if (granted(slots, `maneuver.${maneuver.id}`)) return "By an effect";
  if (maneuver.godManeuver) return "";
  if ((maneuver.source === "Villainous Maneuver") && (actor?.type === "adversary")) return "Every Adversary";
  if ((maneuver.id === "tail-attack") && (slots?.["tailProficiency.attack"] === true)) return "Tail Proficiency";
  const skill = (actor?.system?.specialManeuvers ?? []).find(entry => (entry.maneuver === maneuver.id) && entry.open);
  if (skill) return `Skill: ${skill.skill} ${skill.needs}`;
  if ((maneuver.id === "absorb") && goopAbsorbs(actor)) return "Assimilation";
  const item = (actor?.items ?? []).find(each => (each.type === "gear") && (each.system?.grantsManeuver === maneuver.id)
    && ((each.system?.itemType !== "accessory") || each.system?.equipped));
  return item?.name ?? "";
}

/** Debug's Maneuver Access sections: Special, God - and Villainous, on an Adversary's sheet alone (the user's). */
export const ACCESS_SECTIONS = Object.freeze({ special: "Special", god: "God", villainous: "Villainous" });

/**
 * Every Maneuver Debug's Maneuver Access lists for this character: the library's Special and God Maneuvers - not one a Trait's own
 * effect is, which comes with its Trait - and the Villainous ones on an Adversary's sheet alone. Open (`open`) where something
 * already opens it or Debug does; by name.
 */
export function maneuverAccessRows(actor) {
  const adversary = actor?.type === "adversary";
  const ticked = new Set(debugManeuvers(actor));
  return allManeuvers()
    .filter(maneuver => (maneuver.special || maneuver.godManeuver) && !maneuver.fromTrait)
    .map(maneuver => ({ maneuver, section: maneuver.godManeuver ? "god"
      : ((maneuver.source === "Villainous Maneuver") ? "villainous" : "special") }))
    .filter(({ section }) => adversary || (section !== "villainous"))
    .map(({ maneuver, section }) => {
      const lock = maneuverAccessLock(actor, maneuver);
      const type = MANEUVER_TYPES[maneuver.type] ? maneuver.type : "standard";
      return { id: maneuver.id, name: maneuver.name, key: String(maneuver.name ?? "").toLowerCase(), section,
        sectionLabel: ACCESS_SECTIONS[section], type,
        typeLabel: MANEUVER_TYPES[type].label, lock, ticked: ticked.has(maneuver.id), open: Boolean(lock) || ticked.has(maneuver.id) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function whyNotGod(actor, maneuver) {
  const slots = actor?.system?.effects?.slots;
  if (!permits(slots, `maneuver.${maneuver.id}`)) return `Something is keeping ${actor.name} from using ${maneuver.name}.`;
  if (!granted(slots, `maneuver.${maneuver.id}`) && !debugManeuvers(actor).includes(maneuver.id)) {
    return `${actor.name} has not been granted ${maneuver.name}. A God Maneuver is gained through an effect.`;
  }
  if (!actor?.system?.divineKi?.active) return `${maneuver.name} is a God Maneuver: only in the God Ki State.`;
  return null;
}

export function openedWithoutGear(actor, maneuver) {
  if (granted(actor?.system?.effects?.slots, `maneuver.${maneuver.id}`)) return true;
  // Tail Proficiency (3): "You may use the Tail Attack Maneuver" - held to its own terms (tailProficiencyOnly).
  if ((maneuver.id === "tail-attack") && (actor?.system?.effects?.slots?.["tailProficiency.attack"] === true)) return true;
  return Boolean((actor?.system?.specialManeuvers ?? [])
    .find(entry => entry.maneuver === maneuver.id)?.open);
}

/**
 * Tail Proficiency (3): "[1/Encounter]: You may use the Tail Attack Maneuver, but your Profile for that Attacking Maneuver is
 * Simple." The Tail Attack open through it alone - not by an effect, a Skill or an Item of its own.
 */
export function tailProficiencyOnly(actor, maneuver) {
  const slots = actor?.system?.effects?.slots;
  if (!maneuver?.tailAttack || (slots?.["tailProficiency.attack"] !== true)) return false;
  if (granted(slots, "maneuver.tail-attack")) return false;
  if ((actor?.system?.specialManeuvers ?? []).find(entry => entry.maneuver === "tail-attack")?.open) return false;
  return !(actor?.items ?? []).some(item => (item.type === "gear") && (item.system?.grantsManeuver === "tail-attack"));
}

/** The four kinds a Maneuver can be. Dodging is not among them: it is not a Maneuver. */
const MANEUVER_KINDS = new Set(["standard", "instant", "counter", "outOfSequence"]);

/**
 * What a Maneuver just used does to the Instant rule.
 *
 * "An Instant Maneuver cannot be used if the last Maneuver you used was an Instant
 * Maneuver." So playing one holds you, and using any other kind releases you - your
 * own use, not somebody else's turn going by.
 *
 * An Out-of-Sequence Maneuver releases you too, with one exception: not when the thing
 * that offered it was the Instant still holding you. That would be laundering an
 * Instant into permission for the next one, and the two would alternate for ever.
 *
 * Lives here rather than in either caller because both reach it - a Maneuver played
 * from the sheet and one played into a chat card are the same rule - and this module is
 * the one they already share.
 *
 * @param {Actor} actor
 * @param {string} type       standard, instant, counter or outOfSequence
 * @param {object} [options]
 * @param {string} [options.messageId]  the card this Maneuver was played on or from
 */
export async function recordManeuverType(actor, type, { messageId = "", maneuverId = "", profile = "" } = {}) {
  // And any mark an effect names for the same duration (`counterMark.<id>` - Majin Mishaps (1)'s Soak and Defense Value).
  if (type === "counter") {
    const marks = Object.entries(actor?.system?.effects?.slots ?? {})
      .filter(([key, value]) => key.startsWith("counterMark.") && (value === true)).map(([key]) => key.slice("counterMark.".length));
    if (marks.length) {
      const { setCondition } = await import("./conditions.mjs");
      const { expiresAt } = await import("./effects/moments-runtime.mjs");
      for (const mark of marks) {
        await setCondition(actor, mark, 1);
        await expiresAt(actor, mark, "turn");
      }
    }
  }
  // Shinjin-Raised (2): "Increase your Combat Rolls and Soak Value by 1(T) for the duration of any of your Counter Maneuvers" - its mark,
  // off as the attack it answered is done (chat.mjs attackDurationEnds), or as the turn ends.
  if ((type === "counter") && (actor?.system?.effects?.slots?.["shinjinRaised.counter"] === true)) {
    const { setCondition } = await import("./conditions.mjs");
    await setCondition(actor, "shinjin-counter-mark", 1);
    const { expiresAt } = await import("./effects/moments-runtime.mjs");
    await expiresAt(actor, "shinjin-counter-mark", "turn");
  }
  // Fails closed, like every other judgement in this system: an unrecognised kind
  // leaves the hold exactly as it was rather than lifting it. The four kinds are the
  // four kinds, and anything else reaching here is a mistake that must not be a way
  // out from under the rule - dodging is the obvious one, since it is not a Maneuver
  // at all and costs nothing.
  if (!MANEUVER_KINDS.has(type)) {
    console.warn(`DBU TTRPG | "${type}" is not a kind of Maneuver; the Instant rule is unchanged.`);
    return;
  }

  // A Counter Maneuver used: what answers it is offered there and then - Skill of the Watcher's 1(T), held for its
  // duration (chat.mjs answerCounter).
  if ((type === "counter") && actor?.isOwner) {
    const { answerCounter, counterUsed } = await import("./chat.mjs");
    await answerCounter(actor);
    await counterUsed(actor, maneuverId);
  }

  // Debilitated: "loses Life Points equal to 1/4 (rounded up) of your Magic Modifier each time they use a Maneuver".
  if (holdersOf(actor, "debilitatedBy").length) {
    const { debilitatedUse } = await import("./chat.mjs");
    await debilitatedUse(actor);
  }

  // Energy Gathering: "If you use a Maneuver other than the Signature Technique Maneuver, Energy Charge Maneuver, or
  // Energy Gathering Unique Ability, you must spend a Karma Point or lose all stacks of Lifeforce."
  if (Number(actor.system?.resources?.lifeforce?.stacks) > 0) {
    const { lifeforceOnManeuver } = await import("./chat.mjs");
    await lifeforceOnManeuver(actor, maneuverId);
  }

  // Every Maneuver used is the last one now - Lead Up's and Special Set Up's chains. Any
  // Maneuver in between breaks them, so one that names nothing still overwrites it.
  const combat = globalThis.game?.combat;
  const last = { maneuverId: maneuverId ?? "", messageId: messageId ?? "", profile: profile ?? "",
    round: combat?.started ? (combat.round ?? 0) : 0, hit: [] };
  const lastUpdate = actor.system?.lastManeuver ? { "system.lastManeuver": last } : {};

  const stored = actor.system.instantPlayed ?? { held: false, messageId: "" };
  // Held only within the Turn it was played in (the user's rule text).
  const held = instantHeld(stored) ? stored : { held: false, messageId: "" };

  // Triggered by the Instant that is holding you, so it does not count as getting out
  // from under it.
  if ((type === "outOfSequence") && held.held && messageId && (messageId === held.messageId)) {
    return Object.keys(lastUpdate).length ? actor.update(lastUpdate) : undefined;
  }

  // A Maneuver of yours declared while an Instant held you: kept on its card - an Instant of yours played on that card comes before
  // it, so after that Instant, and is refused (the user's: the last Maneuver *you* used, in the order things resolved).
  if ((type !== "instant") && held.held && messageId) {
    try { await globalThis.game?.messages?.get?.(messageId)?.setFlag?.("dbu-ttrpg", "makerInstantHeld", true); }
    catch (error) { console.warn("DBU TTRPG | Could not mark the card as declared under an Instant's hold", error); }
  }

  const now = (type === "instant")
    ? { held: true, messageId: messageId ?? "", turn: instantTurnKey() }
    : { held: false, messageId: "", turn: "" };

  if ((now.held === stored.held) && (now.messageId === stored.messageId) && ((now.turn ?? "") === (stored.turn ?? ""))) {
    return Object.keys(lastUpdate).length ? actor.update(lastUpdate) : undefined;
  }
  return actor.update({ "system.instantPlayed": now, ...lastUpdate });
}

/**
 * Why this character may not play an Instant Maneuver, if they may not.
 *
 * @returns {null|string} null when they may, otherwise what is in the way
 */
export function whyNotAnotherInstant(actor) {
  if (!instantHeld(actor?.system?.instantPlayed)) return null;
  return "Your last Maneuver this Turn was an Instant. Use another kind first.";
}

/**
 * The Instants used during your own turn alone - No Effort ("can only be used during your turn"), Arboreal (4), Cloaking System (4),
 * Combat Blueprint (1), Spectral Monster (2) - as useManeuverOnce refuses them; Watchful Gaze (3), your turn or an Ally's.
 */
export const OWN_TURN_INSTANTS = Object.freeze(["no-effort", "arboreal-fourth-effect", "cloaking-system-fourth-effect",
  "combat-blueprint-first-effect", "spectral-monster-second-effect"]);

/** The Turn being played - the Combat's, its Round and whose Turn - or blank outside one. */
export function instantTurnKey() {
  const combat = globalThis.game?.combat;
  return combat?.started ? `${combat.id}:${combat.round ?? 0}:${combat.turn ?? 0}` : "";
}

/**
 * Whether an Instant played still holds you: "your last Maneuver during this Turn" (the user's rule text) - one played in another
 * Turn holds nothing; one played outside a Combat holds till another kind is used.
 */
export function instantHeld(played) {
  if (!played?.held) return false;
  const turn = played.turn ?? "";
  return !turn || (turn === instantTurnKey());
}

/**
 * The most Ki a character may wager on one attack: half their Capacity by the rule,
 * and no more than they could actually pay for. `divine`: paid in Divine Ki Points - what they hold of those, and at half the
 * Capacity Rate, so twice the Capacity left (the user's, 2026-12-04).
 */
export function maxKiWager(actor, advantages = [], { divine = false } = {}) {
  // Piloting a Vehicle: the attack's Ki its, the wager with it (the user's) - its Ki Points and its Capacity.
  const vehicle = pilotedBy(actor);
  const { capacity, ki } = vehicle?.system ?? actor.system;
  // "You cannot use ... Ki Wagers" - the Ki-Sealing Handcuff.
  if (!permits(actor.system.effects?.slots, "kiWagers")) return 0;

  // Full Wager: "the amount of Ki Points you can Ki Wager is only limited by your
  // remaining Capacity." So the half-Capacity limit is lifted and the other two stay -
  // "only limited by your remaining Capacity" still cannot let you spend Ki you do not
  // have, and a wager of Ki that is not there is not a wager.
  const half = (advantages.includes("full-wager") || (actor?.system?.effects?.slots?.["attack.fullWager"] === true))
    ? Number.POSITIVE_INFINITY
    : Math.floor(capacity.max / 2);

  // An Adversary's Narrative Stamina pays a wager as any Ki Points (adversary.mjs): counted with them.
  const held = (divine && !vehicle) ? (Number(actor.system.divineKi?.value) || 0) : (ki.value + (vehicle ? 0 : staminaForKi(actor)));
  const room = (divine && !vehicle) ? (2 * capacity.remaining) : capacity.remaining;
  return Math.max(0, Math.min(half, room, held, wagerShareCap(vehicle ?? actor)));
}

/**
 * No Ki Wager past a share (rounded down) of the Max Capacity - Discarded Divinity's -, or of the Maximum Ki Points - Unending Power (5)'s; the lower of
 * the two where both hold. Infinity where nothing says so.
 */
export function wagerShareCap(actor) {
  const slots = actor?.system?.effects?.slots ?? {};
  const cap = (key, most) => (Number(slots[key]?.set) > 0) ? Math.floor((Number(most) || 0) * Number(slots[key].set)) : Number.POSITIVE_INFINITY;
  return Math.min(cap("kiWager.capacityShare", actor?.system?.capacity?.max), cap("kiWager.kiShare", actor?.system?.ki?.max));
}

/**
 * The most Life a character may wager instead, where a Profile allows it.
 *
 * Elemental (Dark): "you may spend your Life Points instead of your Ki Points (reduce your
 * Capacity as if you spent Ki Points as usual)". So the half-Capacity limit and what is
 * left of Capacity still hold - it is still a Ki Wager - and the pool it comes out of is
 * the Life Points rather than the Ki.
 */
export function maxLifeWager(actor, advantages = []) {
  const { capacity, life } = actor.system;
  if (!permits(actor.system.effects?.slots, "kiWagers")) return 0;
  const half = (advantages.includes("full-wager") || (actor?.system?.effects?.slots?.["attack.fullWager"] === true))
    ? Number.POSITIVE_INFINITY
    : Math.floor(capacity.max / 2);
  return Math.max(0, Math.min(half, capacity.remaining, life.value, wagerShareCap(actor)));
}

/**
 * All Out: "You must Ki Wager all of your Ki Points on this Attacking Maneuver. This Ki Wager ignores your Capacity, but the amount of Ki Points spent cannot
 * exceed your Max Capacity" - the limit is the wager's alone, the Technique's own cost apart from it (the owner's, 2026-12-31). All that is held in the
 * pool the wager is paid from, less what `cost` takes of that same pool (and the Modifier Maneuvers, in Ki). Piloting, the Vehicle's Ki Points and Capacity.
 */
export function allOutWager(actor, declared, cost, { modifiersKi = 0, godManeuver = false } = {}) {
  const vehicle = pilotedBy(actor);
  if (vehicle) return Math.max(0, Math.min((Number(vehicle.system.ki?.value) || 0) - cost, Number(vehicle.system.capacity?.max) || 0));
  const divine = actor.system.divineKi;
  const costDivine = Boolean(divine?.active) && (godManeuver || (declared?.costPool === "dkp"));
  const inDivine = Boolean(divine?.active) && (Boolean(declared?.wagerFromDivine) || (costDivine && !godManeuver && !declared?.wagerPool));
  // Less what paying the cost in Divine Ki takes off it: wagered too.
  const less = costDivine ? divineCostLess(actor, declared?.profile, { cost, floor: minimumAttackKiCost(declared?.profile, actor) + (Number(declared?.kiSpent) || 0),
    apart: Number(declared?.kiSpent) || 0 }) : 0;
  const held = inDivine ? ((Number(divine.value) || 0) - (costDivine ? cost - less : 0))
    : ((Number(actor.system.ki?.value) || 0) - (costDivine ? 0 : cost) - modifiersKi);
  return Math.max(0, Math.min(held, Number(actor.system.capacity?.max) || 0));
}

/**
 * Why a Life Point wager cannot be paid, or null if it can.
 *
 * Asked before anything is spent: the Maneuver's own Ki and the wager both come out of
 * the same Capacity, and finding out after the Ki is gone that the Capacity is not there
 * for the wager would leave half an attack paid for.
 */
export function lifeWagerProblem(actor, declared, price = 0) {
  // Desperation (an Optional Rule): the Life Points added to the wager - there enough of them; no Capacity.
  const desperate = desperationLifeOf(declared);
  if (desperate && ((Number(actor.system.life?.value) || 0) < desperate)) {
    return `${actor.name} would add ${desperate} Life Points to the Ki Wager and has ${Number(actor.system.life?.value) || 0}.`;
  }
  // God Ki: a wager in Divine Ki Points - there enough of them, and half its Capacity.
  const divine = declared?.wagerFromDivine ? Math.max(0, (declared.kiWager ?? 0) - desperate) : 0;
  if (divine > 0) {
    const left = Number(actor.system.divineKi?.value) || 0;
    if (left < divine) return `${actor.name} would wager ${divine} Divine Ki Points and has ${left}.`;
    // All Out's ignores the Capacity.
    const counted = declared.wagerIgnoresCapacity ? 0 : Math.ceil(divine / 2);
    if ((price + counted) > actor.system.capacity.remaining) {
      return `${actor.name} has ${actor.system.capacity.remaining} Capacity left this round, and this attack needs `
        + `${price + counted}.`;
    }
    return null;
  }
  const wager = declared?.wagerFromLife ? (declared.kiWager ?? 0) : 0;
  if (wager <= 0) return null;

  const { capacity, life } = actor.system;
  if (life.value < wager) {
    return `${actor.name} would wager ${wager} Life Points and has ${life.value}.`;
  }
  if ((price + wager) > capacity.remaining) {
    return `${actor.name} has ${capacity.remaining} Capacity left this round, and this `
      + `attack needs ${price + wager}.`;
  }
  return null;
}

/** Pay a Life Point wager: out of the Life Points, and out of Capacity as Ki would be. */
export async function spendLifeWager(actor, declared) {
  // Desperation (an Optional Rule): "spend your Life Points in addition to your Ki Points for a Ki Wager" - out of the Life Points, none of
  // the Capacity (the owner's: "no dicen que cuentan así que no lo hacen"); once a Combat Encounter.
  const desperate = desperationLifeOf(declared);
  if (desperate) {
    await (await import("./chat.mjs")).payOwnLife(actor, desperate, game.combat?.id ? { "flags.dbu-ttrpg.desperationUsed": game.combat.id } : {});
    declared = { ...declared, kiWager: Math.max(0, (declared.kiWager ?? 0) - desperate), desperationLife: 0 };
  }
  // God Ki: "you could use DKP to pay for the Ki Point Cost for an Attacking Maneuver and then Ki Wager with your normal
  // Ki Points, as they are two different instances of paying Ki Points" - and the other way round: the wager on its own,
  // in Divine Ki, at "1/2 (rounded up) of the Capacity Rate".
  const divine = declared?.wagerFromDivine ? (declared.kiWager ?? 0) : 0;
  if (divine > 0) {
    await actor.update({ "system.divineKi.value": Math.max(0, (Number(actor.system.divineKi?.value) || 0) - divine),
      "system.capacity.spent": actor.system.capacity.spent + (declared.wagerIgnoresCapacity ? 0 : Math.ceil(divine / 2)) });
    await (await import("./chat.mjs")).divineSpent(actor, divine);
    return;
  }
  const wager = declared?.wagerFromLife ? (declared.kiWager ?? 0) : 0;
  if (wager <= 0) return;
  // Your own effect: Dead (2)'s half, Reduced Momentum through a Health Threshold.
  await (await import("./chat.mjs")).payOwnLife(actor, wager, { "system.capacity.spent": actor.system.capacity.spent + wager });
}

/**
 * The least that may be wagered, when an effect says it must be everything.
 *
 * All or Nothing: "you must make the highest Ki Wager possible for this Signature
 * Technique." A floor set to the ceiling, which is the only way to say "all of it" to a
 * question that asks for a number.
 */
export function forcedFullWager(advantages = []) {
  return advantages.includes("all-or-nothing");
}

/**
 * The least that may be wagered on an Attacking Maneuver.
 *
 * Normally nothing. Compelled is what makes it something: "you must Ki Wager at least
 * 1/10 (rounded up) of your Max Capacity on all Attacking Maneuvers against that
 * target". Held down to what can actually be paid, since a floor above the ceiling
 * would leave the dialog with no number it would accept - the rule cannot make you
 * spend Ki you do not have.
 */
export function minimumKiWager(actor, maneuver = null) {
  // "on all Attacking Maneuvers". Compelled also forbids attacking anyone but its
  // target, so that is every Attacking Maneuver you are able to make - which is why
  // the target itself is left to the table rather than tracked. A Maneuver that is
  // not an attack is untouched however it was declared.
  if (maneuver && !maneuver.attacking) return 0;

  const floor = applySlot(actor.system.effects?.slots, "attack.kiWager.min", 0);
  return Math.max(0, Math.min(floor, maxKiWager(actor)));
}

/**
 * The attack Profile picker's tabs (the user's, 2026-11-15): one per Foundation, as the Maneuvers list has one per type. In each, the
 * Multi-Foundation Profiles first - named with the tab's Foundation in front, "Energy Simple", and made with it - then the
 * Foundation's own. A Profile a Maneuver pins to one Foundation is in that tab alone. A Foundation shut to the character keeps its
 * tab, greyed with why, offering its Favored Elements only - none, and it does not open.
 */
function profileTabs(maneuver, foundations, actor, pool, shut) {
  const pinnedOf = id => maneuver.profileFoundation?.[id] ?? "";
  return Object.keys(foundations ?? {}).map(key => {
    const fits = profile => (pinnedOf(profile.id) ? (pinnedOf(profile.id) === key) : (profile.foundations ?? []).includes(key))
      && (!shut[key] || favoredElement(actor, profile.id));
    const multi = pool.filter(profile => ((profile.foundations ?? []).length > 1) && fits(profile));
    const own = pool.filter(profile => ((profile.foundations ?? []).length === 1) && fits(profile));
    return { key, label: foundations[key]?.label ?? key, multi, own, count: multi.length + own.length, reason: shut[key] ?? "" };
  });
}

/** What a Profile's Ki Point Cost paid in Divine Ki Points is spared, for the attack's window: "cut,half,floor" - nothing where nothing is. */
function divinePriceData(maneuver, profileId, actor) {
  const { cut, half } = maneuver?.attacking ? divineTerms(actor, profileId) : { cut: 0, half: 0 };
  return (cut || half) ? { divineTerms: [cut, half, minimumAttackKiCost(profileId, actor)].join() } : {};
}

/** That, read back off the window, of a cost. */
function divineSparedAs(written, cost) {
  const [cut, half, floor] = String(written ?? "").split(",").map(each => Number(each) || 0);
  return divineSpared(cost, { cut, half, floor });
}

/**
 * Your pools in the attack's window, now and after it (the user's, 2026-11-15): Ki and Capacity always; Life where Wager Life Points
 * is ticked; Divine Ki with God Ki; Narrative Stamina for an Elite or a Villain. What they hold is written on the box; what the
 * Profile picked, the wager and the boxes ticked leave of them is worked out as the window changes (bindAttackPools), paid as
 * spendManeuverCost and spendLifeWager pay: a KP Cost in Divine Ki - a God Maneuver's, or the sheet's Spend Divine Ki with enough of
 * it - and a Divine Ki wager at half their Capacity, each rounded up; Narrative Stamina first for what Ki pays (Auto, or Ask and
 * ticked), off the Capacity too. A number short goes red, nothing said (the user's); an ignored Capacity never does.
 */
function attackPoolsHtml(maneuver, actor) {
  const own = actor?.system;
  if (!own) return "";
  // Piloting a Vehicle: its Ki Points and Capacity are what the attack takes (vehicles.mjs) - its Pilot's Life and Divine Ki their own.
  const vehicle = pilotedBy(actor);
  const system = vehicle?.system ?? own;
  const divine = own.divineKi ?? {};
  const capacityCost = Number.isFinite(maneuver?.capacityCost) ? maneuver.capacityCost : "";
  const data = {
    ki: Number(system.ki?.value) || 0, kiMax: Number(system.ki?.max) || 0,
    cap: (Number(system.capacity?.max) || 0) - (Number(system.capacity?.spent) || 0), capMax: Number(system.capacity?.max) || 0,
    capIgnored: system.capacity?.ignored ? 1 : 0, capCost: capacityCost,
    life: Number(own.life?.value) || 0, lifeMax: Number(own.life?.max) || 0,
    divine: divine.active ? (Number(divine.value) || 0) : "", divineMax: Number(divine.max) || 0,
    god: maneuver?.godManeuver ? 1 : 0,
    stamina: (vehicle ? 0 : staminaForKi(actor)) || "", staminaMax: Number(own.narrativeStamina?.max) || 0,
    staminaAuto: !vehicle && (staminaForKi(actor) > 0) && !asksStamina(actor) ? 1 : 0,
    // An attack with nothing to pick still costs what it costs.
    fixedCost: maneuver?.profile ? "" : maneuverKiCost(maneuver, {}, actor),
    // What paying that in Divine Ki takes off it (divinePriceData) - of a Profile picked, on its row.
    ...(maneuver?.profile ? {} : divinePriceData(maneuver, maneuver?.signature?.profile, actor))
  };
  const attrs = Object.entries(data).map(([key, value]) => `data-${key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}="${value}"`).join(" ");
  return `<div class="dbu-attack-pools" data-attack-pools ${attrs}></div>`;
}

/** The pools kept as the window changes: the Profile picked, the wager typed, a box ticked, a tab opened. */
function bindAttackPools(root) {
  const box = root?.querySelector("[data-attack-pools]");
  if (!box) return;
  const d = box.dataset;
  const num = key => Number(d[key]) || 0;
  const has = key => d[key] !== "";
  // What each chip is set to (ki-pools.mjs): the Ki Wager's, the Ki Point Cost's.
  const poolOf = name => root.querySelector(`input[type="hidden"][name="${name}"]`)?.value ?? "ki";
  const pool = (cls, label, now, after, max, of = "", short = after < 0) =>
    `<span class="dbu-attack-pool ${cls}${short ? " short" : ""}"><em>${label}</em>${now}<span class="dbu-attack-arrow">&rarr;</span>`
    + `<b>${after}</b><span class="dbu-attack-of">/ ${max}${of}</span></span>`;
  const draw = () => {
    const picked = root.querySelector('input[name="profile"]:checked');
    // As it will be paid, its effects counted, once the window has worked it out for this Profile (paintLiveCost); till then as listed.
    const [livePick, live] = String(d.liveCost ?? "").split("=");
    const cost = (live && (livePick === (picked?.value ?? ""))) ? (Number(live) || 0) : picked ? (Number(picked.dataset.cost) || 0) : num("fixedCost");
    const typed = Math.floor(Number(root.querySelector('input[name="kiWager"]')?.value));
    const wager = Number.isFinite(typed) ? Math.max(0, typed) : 0;
    // All Out's is never in Life (asAllOut).
    const allOut = Boolean(root.querySelector('input[name="kiWager"]')?.readOnly);
    const lifeOn = !allOut && (poolOf("wagerPool") === "lp");
    const divineWager = !lifeOn && has("divine") && (poolOf("wagerPool") === "dkp");
    const costPool = poolOf("costPool");
    const costInDivine = has("divine") && (cost > 0) && (Boolean(num("god")) || (costPool === "dkp"));
    // Evil Points pay the Ki Point Cost; Stored Ki the whole price, its Ki wager with it.
    const costElsewhere = ["ep", "sk"].includes(costPool);
    // What Divine Ki is spared of it (divineCostLess): the Profile picked's, or the attack's own.
    const divineCost = cost - divineSparedAs((picked ? picked.dataset : d).divineTerms, cost);
    // Each paid by its own chip (the user's, 2026-11-29): the Ki Point Cost's Narrative Stamina first, the Ki Wager's from what is left.
    const costKi = (costInDivine || costElsewhere) ? 0 : cost;
    const wagerKi = (lifeOn || divineWager || (costPool === "sk")) ? 0 : wager;
    const staminaHeld = has("stamina") ? num("stamina") : 0;
    const costFromStamina = (costPool === "ns") ? Math.min(staminaHeld, costKi) : 0;
    const wagerFromStamina = (poolOf("wagerPool") === "ns") ? Math.min(staminaHeld - costFromStamina, wagerKi) : 0;
    const fromStamina = costFromStamina + wagerFromStamina;
    // The Modifier Maneuvers ticked (Called Shot's 2(T)...): paid in Ki apart from the attack's own price, Capacity with it
    // (use-maneuver.mjs payModifiers - spendManeuverCost); found 2026-12-06, the window showed 92 -> 92 and 4 was paid.
    const modifierKi = [...(root.querySelectorAll?.('input[name="awModifier"]:checked') ?? [])].reduce((sum, box) => sum + (Number(box.dataset.ki) || 0), 0);
    const kiSpend = costKi + wagerKi - fromStamina + modifierKi;
    const capCost = has("capCost") ? num("capCost") : cost;
    const costCap = costInDivine ? Math.ceil(Math.min(capCost, divineCost) / 2) : capCost;
    let capSpend = Math.max(0, costCap + (allOut ? 0 : divineWager ? Math.ceil(wager / 2) : wager) - fromStamina) + modifierKi;
    // All Out's wager ignores the Capacity, and leaves none of it.
    if (allOut) capSpend = Math.max(capSpend, num("cap"));
    const ignored = Boolean(num("capIgnored"));
    const capacity = pool("capacity", "Capacity", num("cap"), num("cap") - capSpend, num("capMax"), ignored ? " left &middot; ignored" : " left",
      !ignored && ((num("cap") - capSpend) < 0));
    // The attack window's Capacity beside its Ki box (the user's, 2026-12-04), where it has a place for it; else with the rest.
    const capacityBox = root.querySelector("[data-attack-capacity]");
    if (capacityBox) capacityBox.innerHTML = capacity;
    let html = pool("ki", "Ki", num("ki"), num("ki") - kiSpend, num("kiMax")) + (capacityBox ? "" : capacity);
    // Life Points always, as the header shows them (the attack window's, the user's 2026-12-03) - less only what a wager in them takes.
    html += pool("life", "Life", num("life"), num("life") - (lifeOn ? wager : 0), num("lifeMax"));
    if (has("divine")) html += pool("divine", "Divine Ki", num("divine"), num("divine") - (costInDivine ? divineCost : 0) - (divineWager ? wager : 0), num("divineMax"));
    if (has("stamina")) html += pool("stamina", "Stamina", num("stamina"), num("stamina") - fromStamina, num("staminaMax"));
    box.innerHTML = html;
  };
  for (const type of ["input", "change", "click", "dbu-wager"]) root.addEventListener(type, draw);
  draw();
}

/** The Ki Point Cost as it will be paid, for what is left of each pool: what an effect adds to this use (a Super Profile's) with it. */
export function paintLiveCost(root, value) {
  const box = root?.querySelector?.("[data-attack-pools]");
  if (!box) return;
  box.dataset.liveCost = Number.isFinite(value) ? `${root.querySelector('input[name="profile"]:checked')?.value ?? ""}=${value}` : "";
  root.dispatchEvent?.(new Event("dbu-wager"));
}

/**
 * The Ki Wager's box while the attack is an All Out (the owner's, 2026-12-31): what it wagers written in it, not to be changed - what was typed kept, and put
 * back once it is one no more. Whether it was put back, for the Strike and Wound to be drawn again with it.
 */
export function paintAllOut(root, wager) {
  const input = root?.querySelector?.('input[name="kiWager"]');
  if (!input) return false;
  const hint = root.querySelector(".dbu-wager-side > em");
  const on = Number.isFinite(wager);
  const was = Boolean(input.readOnly);
  if (!on && !was) return false;
  if (on && !was) {
    input.dataset.typed = input.value;
    input.dataset.most = input.max;
  }
  input.readOnly = on;
  input.max = on ? String(wager) : input.dataset.most;
  input.value = on ? String(wager) : input.dataset.typed;
  if (hint) {
    if (on && !was) hint.dataset.written = hint.innerHTML;
    hint.innerHTML = on ? "All Out: all of it, up to your Max Capacity" : (hint.dataset.written ?? "");
  }
  root.dispatchEvent?.(new Event("dbu-wager"));
  return was && !on;
}

/** The Foundation tabs last chosen from, by character - the Maneuvers list's way. */
const PROFILE_TABS = new Map();

/** The tab that opens: the one last chosen from, where it still offers something; else the first that does. */
function openProfileTab(actor, tabs) {
  const last = PROFILE_TABS.get(actor?.uuid ?? "");
  return (tabs.find(tab => (tab.key === last) && tab.count) ?? tabs.find(tab => tab.count) ?? tabs[0])?.key ?? "";
}

/** The tabs and their panes, the first Profile that can be chosen in the open one selected. */
function profileTabsHtml(tabs, active, maneuver, actor, limits) {
  const esc = text => Handlebars.escapeExpression(text ?? "");
  let checked = false;
  const strip = tabs.map(tab => {
    const tip = tab.reason || FOUNDATION_NOTES[tab.key] || "";
    return `<button type="button" class="dbu-profile-tab${(tab.key === active) ? " active" : ""}${tab.reason ? " dbu-profile-tab-shut" : ""}"
      data-profile-tab="${tab.key}"${tip ? ` data-tooltip="${esc(tip)}"` : ""}${tab.count ? "" : " disabled"}>${esc(tab.label)}</button>`;
  }).join("");
  const panes = tabs.map(tab => {
    const state = { first: (tab.key === active) && !checked, onFirst: () => { checked = true; } };
    const rows = (list, prefix) => list.map(profile => {
      const row = profileOption(profile, maneuver, actor, state, limits,
        { value: `${tab.key}|${profile.id}`, label: prefix ? `${tab.label} ${profile.label}` : profile.label });
      state.first = (tab.key === active) && !checked;
      return row;
    }).join("");
    return `<div class="dbu-profile-pane" data-profile-pane="${tab.key}"${(tab.key === active) ? "" : " hidden"}>
      ${tab.multi.length ? `<div class="dbu-profile-sub">Any Foundation &middot; made as ${esc(tab.label)}</div>${rows(tab.multi, true)}` : ""}
      ${tab.own.length ? `<div class="dbu-profile-sub">${esc(tab.label)}</div>${rows(tab.own, false)}` : ""}
      ${tab.count ? "" : `<p class="dbu-profile-none">${esc(tab.reason || "None yet.")}</p>`}
    </div>`;
  }).join("");
  return `<div class="dbu-profile-tabs">${strip}</div><div class="dbu-profile-picker">${panes}</div>`;
}

/**
 * The picker's tabs at work in the dialog: a tab shows its pane, keeping the Profile picked if it is there and else picking that pane's
 * first one; Wager Life Points shown while a Profile allowing it is the one picked (unchecked when hidden).
 */
function bindProfileTabs(root) {
  if (!root) return;
  // The Ki Wager's chip on Life Points only while a Profile allowing it is the one picked (or always, where it always may).
  const wagerChip = root.querySelector('[data-ki-chip="wagerPool"]');
  const syncLife = () => {
    // The Ki Wager's hint: Life's most, Full Wager's - each shown while the Profile picked brings it (or always, where it always is).
    const pickedData = root.querySelector('input[name="profile"]:checked')?.dataset ?? {};
    for (const [selector, key] of [["[data-wager-life]", "life"], ["[data-wager-full]", "full"]]) {
      const part = root.querySelector(selector);
      if (part && !("always" in part.dataset)) part.hidden = !(key in pickedData);
    }
    if (!wagerChip || ("lifeAlways" in wagerChip.dataset)) return;
    const allowed = "life" in (root.querySelector('input[name="profile"]:checked')?.dataset ?? {});
    if (!allowed && (wagerChip.dataset.pool === "lp")) setKiChip(wagerChip, "ki");
  };
  for (const tab of root.querySelectorAll("[data-profile-tab]")) {
    tab.addEventListener("click", event => {
      event.preventDefault();
      const key = tab.dataset.profileTab;
      for (const each of root.querySelectorAll("[data-profile-tab]")) each.classList.toggle("active", each === tab);
      for (const pane of root.querySelectorAll("[data-profile-pane]")) pane.hidden = pane.dataset.profilePane !== key;
      const pane = root.querySelector(`[data-profile-pane="${key}"]`);
      if (pane && !pane.querySelector('input[name="profile"]:checked')) {
        const first = pane.querySelector('input[name="profile"]:not(:disabled)');
        if (first) first.checked = true;
      }
      syncLife();
    });
  }
  root.addEventListener("change", event => { if (event.target?.name === "profile") syncLife(); });
  syncLife();
}

/**
 * Declare the attack's Profile and its Ki Wager together, since both are settled at
 * the same moment - and both are paid for at the same moment too.
 *
 * A Maneuver that names its own Profile still opens this, because the wager is asked
 * either way; it simply has nothing to choose between.
 */
async function pickProfile(maneuver, foundations, actor, limits = {}) {
  const groups = profileGroups(foundations, maneuver.profileChoices ?? [], actor);
  const fixed = (maneuver.profile !== "any") ? PROFILES[maneuver.profile] : null;
  // An Attacking Maneuver that names no Profile at all - which the schema allows, and
  // a hand-written Signature Technique can be - still has a wager to declare. There is
  // simply nothing to choose between, so only the wager is asked.
  const noProfile = !maneuver.profile;

  // The Profile an effect says to use is open to them, whatever their Score in its Foundation - a Kamikaze Ghost's Clearing (found 2026-12-24).
  const shut = (fixed && maneuver.profileGiven) ? {} : shutFoundations(actor, foundations);
  const tabs = profileTabs(maneuver, foundations, actor, fixed ? [{ id: maneuver.profile, ...fixed }] : groups.flatMap(group => group.profiles),
    shut);
  const active = openProfileTab(actor, tabs);
  const body = noProfile ? "" : profileTabsHtml(tabs, active, maneuver, actor, limits);

  // Wagered Ki is added to the Wound Roll and comes out of Capacity, so the ceiling
  // is the lower of the rule's half-Capacity limit and what can actually be paid.
  // The floor is normally nothing, and is what Compelled raises.
  // What this Technique brings changes what may be wagered: Full Wager lifts the
  // ceiling, All or Nothing pins the floor to it. Read off the Maneuver rather than the
  // character, because they belong to the Technique and not to whoever throws it.
  // And what this attack in particular was granted under. Feint: "you cannot Ki Wager
  // more than 1/4 (rounded up) of your Maximum Capacity on this Attacking Maneuver" - a
  // ceiling on top of the ordinary ones rather than instead of them, so you still cannot
  // wager Capacity you have spent or Ki you have not got.
  const features = maneuver.advantages ?? [];
  const wagerMax = Math.min(
    maxKiWager(actor, features),
    Number.isFinite(limits.wagerCap) ? limits.wagerCap : Number.POSITIVE_INFINITY);
  const wagerMin = forcedFullWager(features)
    ? wagerMax
    : minimumKiWager(actor, maneuver);
  // Elemental (Dark): "you may spend your Life Points instead of your Ki Points". Offered
  // wherever a Profile on offer allows it, and honoured only if that is the one chosen.
  // The ceiling is the same rule against a different pool.
  const offered = fixed ? [fixed] : groups.flatMap(group => group.profiles);
  // A Multi-Profile Technique's second Profile counts too - Elemental (Dark) on either side - and one applied on top,
  // God Strike's.
  const extras = [maneuver.secondProfile, ...(maneuver.appliedProfiles ?? [])].map(id => PROFILES[id ?? ""]).filter(Boolean);
  const second = extras.find(profile => profile.wagerFromLife) ?? extras[0] ?? null;
  // Simmering Temper (4): "You may spend your Life Points as if they were Ki Points for any Ki Wagers you make" - whatever the Profile.
  const anyLife = actor?.system?.effects?.slots?.["wager.anyFromLife"] === true;
  const lifeWager = offered.some(profile => profile.wagerFromLife) || Boolean(second?.wagerFromLife);
  const capped = amount => Math.min(amount,
    Number.isFinite(limits.wagerCap) ? limits.wagerCap : Number.POSITIVE_INFINITY);
  const lifeMax = (lifeWager || anyLife) ? capped(maxLifeWager(actor, features)) : 0;

  // And what the Profile picked grants. Elemental (Light) "gains the Full Wager Advantage
  // for free", and it is picked in this same dialog - so the ceiling is settled once the
  // choice is known, against the Technique's Advantages and the Profile's together.
  const withProfile = id => [...features, PROFILES[id]?.grantsAdvantage, ...extras.map(extra => extra.grantsAdvantage)]
    .filter(Boolean);
  const fullOffered = !features.includes("full-wager")
    && [...offered, ...extras].some(profile => profile?.grantsAdvantage === "full-wager");
  const fullMax = fullOffered ? capped(maxKiWager(actor, [...features, "full-wager"])) : 0;
  // Its ceiling in Divine Ki Points - at half the Capacity Rate - for the box's most, where the wager's chip may be set to them.
  const divineMax = actor?.system?.divineKi?.active
    ? capped(maxKiWager(actor, fullOffered ? [...features, "full-wager"] : features, { divine: true })) : 0;
  const fullLifeMax = (fullOffered && (lifeWager || anyLife))
    ? capped(maxLifeWager(actor, [...features, "full-wager"]))
    : 0;

  // On top of the Profiles (the user's, 2026-11-15), and Wager Life Points beside it - shown while a Profile allowing it is the one
  // picked, or always where the attack's second or applied Profile allows it (the dialog's render).
  // What pays each (the user's, 2026-11-28): a chip for the Ki Point Cost - Ki, Divine Ki, Narrative Stamina, an Evil Technique's Evil
  // Points, an Energy-Suction Device's Stored Ki (the whole price) - and one beside the Ki Wager - Ki, Divine Ki, Narrative Stamina,
  // Life Points where its Profile allows: two instances of paying, each its own (the user's, 2026-11-29), the Cost's row first, read
  // top to bottom. Piloting, the Vehicle pays: no chips.
  const piloting = Boolean(pilotedBy(actor));
  const evilPoints = maneuver?.attacking ? givenTechniquePayment(actor, maneuver) : "";
  const suctionStore = piloting ? null : (await import("./gear.mjs")).drainStore(Array.from(actor?.items ?? []));
  const lifeAlways = Boolean(second?.wagerFromLife) || anyLife;
  const fullAlways = extras.some(profile => profile?.grantsAdvantage === "full-wager");
  const costStart = (!piloting && !asksStamina(actor) && (staminaForKi(actor) > 0)) ? "ns" : "ki";
  const chipFor = (name, start, extra = "") => piloting ? "" : kiChipHtml(name, start).replace('data-ki-chip=', `${extra}data-ki-chip=`);
  // One row (the user's, 2026-12-04): the Ki Point Cost as written with its real value - the Profile picked's (bindAttackWindow) - and its
  // chip, then the Ki Wager and its chip; what the wager may be, under both.
  const noProfileCost = noProfile ? maneuverKiCost(maneuver, {}, actor) : null;
  const costShown = (noProfileCost !== null) ? `${kiCostWritten(maneuver)} [${noProfileCost}]` : "";
  const wager = `<div class="dbu-wager dbu-wager-top dbu-wager-row">${piloting ? "" : `
    <span class="dbu-wager-cost"><span>Ki Point Cost</span><span class="dbu-aw-cost-pay"><span class="dbu-aw-cost" data-aw-cost${(noProfileCost !== null)
      ? ` data-written="${Handlebars.escapeExpression(kiCostWritten(maneuver))}" data-value="${noProfileCost}"` : ""}>${costShown}</span>${
      chipFor("costPool", costStart)}</span></span>`}
      <span class="dbu-wager-side"><span class="dbu-wager-line"><label class="dbu-wager-ki"><span>Ki Wager</span>
        <input type="number" name="kiWager" value="${wagerMin}" min="${wagerMin}" max="${Math.max(wagerMax, lifeMax, fullMax, fullLifeMax, divineMax)}"/></label>
      ${chipFor("wagerPool", costStart, lifeAlways ? "data-life-always " : "")}</span>
      <em>${wagerMin ? `at least ${wagerMin}, ` : ""}max ${wagerMax}${
        // What a Profile brings shown only while it is the one picked (the user's, 2026-12-04: "42 in Life" with no Elemental (Dark) picked) -
        // or always, where the attack's own second Profile, or an effect, brings it (bindProfileTabs).
        fullMax > wagerMax ? `<span data-wager-full${fullAlways ? " data-always" : " hidden"}> (${fullMax} with Full Wager)</span>` : ""}${
        (lifeWager || anyLife) ? `<span data-wager-life${lifeAlways ? " data-always" : " hidden"}> (${lifeMax} in Life)</span>` : ""}</em></span>
    </div>`;

  // The attack window (the user's sketch and mockup, 2026-12-03): one window of fixed size. On the left the Attacking Maneuver, its Profile
  // or which Signature, and the Modifier Maneuvers; on top Life and Ki; the Ki Point Cost and Ki Wager above the Effects; the Options on
  // the right - the Weapon, the Advantages that ask a number - with Declare and Cancel at its foot. What only the use knows comes in
  // `limits.window` (use-maneuver.mjs attackWindowOf); an attack made from a card brings none of it, and gets the rest.
  const win = limits.window ?? {};
  // The Ki Point Cost's workings on hover (the user's, 2026-12-04): the Profile picked's (bindAttackWindow), or the Maneuver's own.
  win.costTip = profileId => kiCostTip(maneuver, profileId ? { profile: profileId } : {}, actor);
  const esc = text => Handlebars.escapeExpression(text ?? "");
  // The Advantages asking a number (askFeatures, no window of their own now): the Maneuver's own always, a Profile's granted one while
  // that Profile is the one picked.
  const ownAdvantages = (maneuver.appliedProfiles ?? []).reduce((list, id) => withGranted(list, PROFILES[id]?.grantsAdvantage),
    withGranted(features, PROFILES[maneuver.secondProfile ?? ""]?.grantsAdvantage));
  const asks = new Map(featureAsks(ownAdvantages).map(ask => [ask.field, { ask, profiles: null }]));
  for (const profile of (fixed ? [{ id: maneuver.profile, ...fixed }] : groups.flatMap(group => group.profiles))) {
    for (const ask of featureAsks(withGranted(ownAdvantages, profile?.grantsAdvantage))) {
      const known = asks.get(ask.field);
      if (known?.profiles === null) continue;
      asks.set(ask.field, { ask, profiles: [...(known?.profiles ?? []), profile.id] });
    }
  }
  const section = (title, inner, attrs = "") => inner
    ? `<div class="dbu-aw-sec"${attrs}><div class="dbu-aw-sec-title">${esc(title)}</div>${inner}</div>` : "";
  const featureRows = [...asks.values()].map(({ ask, profiles }) => `<label class="dbu-aw-opt"${profiles
    ? ` data-aw-profiles="${esc(profiles.join(" "))}"` : ""}><span>${esc(ask.label)}</span>
      <input type="number" name="feature-${esc(ask.field)}" value="0" min="0" max="${ask.max ?? 99}"/><em>${esc(ask.hint)}</em></label>`).join("");
  const weaponPick = Array.isArray(win.weapons) ? `<select name="awWeapon">${win.armedOnly ? "" : '<option value="">Unarmed</option>'}${win.weapons.map(entry =>
    `<option value="${esc(entry.value)}" data-foundation="${esc(entry.foundation)}">${esc(entry.label)}</option>`).join("")}</select>` : "";
  // A Modifier Maneuver's own question (Called Shot's area and aim), shown while it is ticked.
  const modifierNotes = (win.modifiers ?? []).filter(entry => entry.asks).map(entry => section(entry.name, `
    <label class="dbu-aw-opt"><span>${esc(entry.asks)}</span><input type="text" name="modnote-${esc(entry.id)}" value=""/></label>
    ${(entry.aims ?? []).map((aim, at) => `<label class="dbu-aw-aim" data-tooltip="${esc(aim.tip)}"><input type="radio"
      name="modaim-${esc(entry.id)}" value="${esc(aim.value)}" ${at ? "" : "checked"}/><span>${esc(aim.label)}</span></label>`).join("")}`,
    ` data-aw-modnote="${esc(entry.id)}" hidden`)).join("");
  // A Multi-Profile's second ordinary Profile (Karmic Assault's, Neko Mimicry's), shown while its row wants one.
  const options = section("Weapon", weaponPick + (win.bladeOptions ?? ""), " data-aw-weapons")
    + section("Multi-Profile", win.multiOptions ?? "", " data-aw-auto")
    // Karmic Assault's Giga Flare or Super Combination: its extra Actions, while it is picked.
    + section("Karmic Assault", win.karmicOptions ?? "", " data-aw-auto")
    // A Signature's own Super Profile's numbers - Giga Flare's, Super Combination's extra Actions.
    + section(win.techniqueOptionsTitle ?? "Super Profile", win.techniqueOptions ?? "")
    + section("Advantages", featureRows) + modifierNotes
    // Desperation (an Optional Rule, the owner's): Life Points added to the Ki Wager, at most 1/2 of the Capacity Rate - shown always while the
    // rule is in play (an Opponent's higher base Tier of Power is the table's); used this Encounter, said and shut.
    // Off-Guard (an Optional Rule, the owner's): outside a Combat Encounter, whether its targets saw it coming - ticked, each makes a Clash
    // (Impulsive/Corporeal) against the attacker as the attack is made (use-maneuver.mjs).
    + ((optionalRule("offGuard") && !game.combat?.started) ? section("Off-Guard", `<label class="dbu-aw-opt"
        data-tooltip="Outside a Combat Encounter, they did not see it coming: a Clash (Impulsive/Corporeal) each, against you - you winning, Guard Down against this attack, its Damage doubled, Defeated if it knocks them through Injured or Critical">
        <input type="checkbox" name="offGuard"/><span>They did not see it coming</span></label>`, " data-aw-offguard") : "")
    + (optionalRule("desperation") ? section("Desperation", (() => {
      const most = Math.floor((Number(actor?.system?.capacity?.max) || 0) / 2);
      const used = desperationUsed(actor);
      return `<label class="dbu-aw-opt${used ? " dbu-respond-blocked" : ""}"${used ? ' data-tooltip="Once per Combat Encounter"' : ""}>
        <span>LP extra Ki Wager</span><input type="number" name="desperationLife" value="0" min="0" max="${most}"${used ? " disabled" : ""}/>
        <em>${used ? "used this Encounter" : `at most ${most}`}</em></label>`;
    })(), " data-aw-desperation") : "")
    // What the questions asked once it is declared put here (Damage Attribute...), drawn by bindAttackAsks.
    + (win.probeAsks ? section("Other", `<div class="dbu-aw-other" data-aw-asks-options></div>`, " data-aw-other hidden") : "");
  // The Attacking Maneuver: switched to another of the character's here (the window opens again on it); fixed where the use was
  // offered by an effect or made out of sequence.
  const maneuvers = win.maneuvers ?? [];
  const maneuverBox = (maneuvers.length > 1)
    ? `<select name="awManeuver">${maneuvers.map(entry => `<option value="${esc(entry.value)}" ${entry.selected ? "selected" : ""}>${
      esc(entry.label)}</option>`).join("")}</select>`
    : `<div class="dbu-aw-name">${esc(maneuvers[0]?.label ?? maneuver.name)}</div>`;
  const signatures = Array.isArray(win.signatures) ? win.signatures.map(entry => `<label class="dbu-technique${entry.disabled
    ? " dbu-technique-spent" : ""}"><input type="radio" name="awTechnique" value="${esc(entry.itemId)}" ${entry.selected ? "checked" : ""}
      ${entry.disabled ? "disabled" : ""}/><span class="dbu-technique-name">${esc(entry.name)}</span>${entry.note
      ? `<span class="dbu-technique-note">${esc(entry.note)}</span>` : ""}</label>`).join("") : "";
  const pickBox = signatures
    ? `<div class="dbu-aw-h">Which Signature</div><div class="dbu-technique-picker">${signatures}</div>${body
      ? `<div class="dbu-aw-h dbu-aw-sub">Profile</div>${body}` : ""}`
    : `<div class="dbu-aw-h">Profile</div>${body || `<p class="dbu-aw-none">No Profile - only its Ki Wager.</p>`}`;
  const modifierBox = (win.modifiers ?? []).length ? `<div class="dbu-aw-box dbu-aw-modifiers"><div class="dbu-aw-h">Modifier Maneuvers</div>${
    win.modifiers.map(entry => `<label class="dbu-aw-mod${entry.disabled ? " dbu-respond-blocked" : ""}"${entry.disabled
      ? ' data-tooltip="No uses of this left."' : ""}><input type="checkbox" name="awModifier" value="${esc(entry.id)}" data-ki="${Number(entry.ki) || 0}" data-written="${esc(entry.written ?? "")}" ${entry.disabled
      ? "disabled" : ""}/><span>${esc(entry.name)}</span><em>${esc(entry.price)}</em></label>`).join("")}</div>` : "";
  const content = `<div class="dbu-aw">
    <input type="hidden" name="awSwitch" value=""/>
    <div class="dbu-aw-left">
      <div class="dbu-aw-box dbu-aw-maneuver"><div class="dbu-aw-h">Attacking Maneuver</div>${maneuverBox}</div>
      <div class="dbu-aw-box dbu-aw-pick">${pickBox}</div>
      ${modifierBox}
    </div>
    <div class="dbu-aw-right">
      <div class="dbu-aw-top">${win.previewRolls ? `<div class="dbu-aw-box dbu-aw-rolls"
        data-tooltip="As far as it is known now: nothing that waits on the target or the hit.">
        <div class="dbu-aw-roll"><span class="dbu-aw-h">Strike</span><span class="dbu-formula" data-aw-strike>-</span></div>
        <div class="dbu-aw-roll"><span class="dbu-aw-h">Wound</span><span class="dbu-formula" data-aw-wound>-</span></div></div>` : ""}${
        attackPoolsHtml(maneuver, actor)}</div>
      <div class="dbu-aw-mid">
        <div class="dbu-aw-centre">
          <div class="dbu-aw-kirow"><div class="dbu-aw-box dbu-aw-ki">${wager}</div><div class="dbu-aw-cap" data-attack-capacity></div></div>
          <div class="dbu-aw-box dbu-aw-effects"><div class="dbu-aw-h">Effects</div>${(win.multiEffects ?? "") + (win.effects ?? "")}${win.probeAsks
            ? `<div class="dbu-respond-options dbu-aw-asks" data-aw-asks></div>` : ""}${((win.multiEffects ?? "") + (win.effects ?? ""))
            ? "" : `<p class="dbu-aw-none" data-aw-none>Nothing to choose here.</p>`}</div>
        </div>
        <div class="dbu-aw-side">
          <div class="dbu-aw-box dbu-aw-options"><div class="dbu-aw-h">Options</div>${options}</div>
          <div class="dbu-aw-buttons"><button type="submit" data-action="confirm" class="dbu-aw-declare">Declare</button>
            <button type="submit" data-action="cancel">Cancel</button></div>
        </div>
      </div>
    </div>
  </div>`;

  // The most the Ki Wager may be as the window stands: the Profile picked, what pays it (its chip) - Life's, Divine Ki's or Ki's ceiling.
  const wagerCeiling = root => {
    const picked = noProfile ? "" : (String(root.querySelector('input[name="profile"]:checked')?.value ?? "").split("|")[1] ?? "");
    const poolOf = name => root.querySelector(`input[type="hidden"][name="${name}"]`)?.value ?? "ki";
    const fromLife = Boolean((PROFILES[picked]?.wagerFromLife || second?.wagerFromLife) || anyLife) && (poolOf("wagerPool") === "lp");
    const fromDivine = !fromLife && Boolean(actor?.system?.divineKi?.active) && (poolOf("wagerPool") === "dkp");
    const own = withProfile(picked);
    return capped(fromLife ? maxLifeWager(actor, own) : maxKiWager(actor, own, { divine: fromDivine }));
  };

  const chosen = await attackWindowWait(actor, {
    classes: ["dbu-dialog", "dbu-attack-window"],
    window: { title: `${maneuver.name} - ${noProfile ? "Ki Wager" : "Profile"}`, resizable: false },
    // Fixed (the user's): its size set, never stretched - made larger or not once seen in Foundry.
    position: { width: 900, height: 580 },
    content,
    render: async (event, dialog) => {
      // Bound to the window's content, not the window: drawn again for another Maneuver (attackWindowWait), what was bound goes with it.
      const root = dialog.element.querySelector(".dbu-aw") ?? dialog.element;
      // A Signature's own fields in the Effects (use-maneuver.mjs askTechniqueDeclaration `build`), wired first - their chips their own.
      await win.renderEffects?.(root);
      // Opened again to make what its Declaration card declared (the user's, 2026-12-05): as it was answered - its questions' rows once
      // they are drawn (bindAttackAsks).
      if (win.restore) restoreAttackWindowForm(root, win.restore, { only: name => !name.startsWith("ask-") });
      // The Ki Wager held to its most as it is typed (the user's, 2026-12-04), and again as the Profile or what pays it changes - before
      // the pools are drawn from it.
      const wagerBox = root.querySelector('input[name="kiWager"]');
      const clampWager = () => {
        if (!wagerBox) return;
        const most = wagerCeiling(root);
        // All Out's, written by the window (paintAllOut).
        if (wagerBox.readOnly) {
          wagerBox.dataset.most = String(most);
          return;
        }
        wagerBox.max = String(most);
        const typed = Math.floor(Number(wagerBox.value));
        if (Number.isFinite(typed) && (typed > most)) wagerBox.value = String(most);
      };
      wagerBox?.addEventListener("input", clampWager);
      root.addEventListener("change", clampWager);
      clampWager();
      bindProfileTabs(root);
      bindAttackPools(root);
      // Opened again as declared: the Foundation tab of the Profile it was declared with, wherever this client last looked.
      if (win.restore) {
        const pane = root.querySelector('input[name="profile"]:checked')?.closest("[data-profile-pane]");
        if (pane?.hidden) root.querySelector(`[data-profile-tab="${CSS.escape(pane.dataset.profilePane)}"]`)?.click();
      }
      bindAttackWindow(root, win);
      bindAttackAsks(root, win);
      // The chips: what could pay each, read as they are clicked - the Profile picked, the wager typed.
      const pickedCost = () => {
        const picked = root.querySelector('input[name="profile"]:checked');
        return picked ? (Number(picked.dataset.cost) || 0) : (noProfile ? maneuverKiCost(maneuver, {}, actor) : 0);
      };
      const pickedSpared = () => {
        const from = root.querySelector('input[name="profile"]:checked')?.dataset ?? divinePriceData(maneuver, maneuver?.signature?.profile, actor);
        return divineSparedAs(from.divineTerms, pickedCost());
      };
      const pickedFoundation = () => String(root.querySelector('input[name="profile"]:checked')?.value ?? "").split("|")[0] || "";
      const typedWager = () => Math.max(0, Math.floor(Number(root.querySelector('input[name="kiWager"]')?.value)) || 0);
      const lifeAllowed = () => lifeAlways || ("life" in (root.querySelector('input[name="profile"]:checked')?.dataset ?? {}));
      wireKiChips(root, actor, {
        wagerPool: () => ({ use: "wager", amount: typedWager(), lifeWager: lifeAllowed(), title: "the Ki Wager" }),
        costPool: () => ({ use: "cost", amount: pickedCost(), divineLess: pickedSpared(), evilResource: evilPoints, foundation: pickedFoundation(),
          // The Stored Ki for an Unarmed attack alone.
          store: (maneuver?.attacking && /^$|\|unarmed$/.test(root.querySelector('select[name="awWeapon"]')?.value ?? "")) ? suctionStore : null, title: "the Ki Point Cost" })
      });
    },
    buttons: [
      {
        action: "confirm",
        label: "Declare",
        callback: (event, button, dialog) => {
          const root = dialog.element;
          // Another Attacking Maneuver or Signature picked: the window opens again on it (use-maneuver.mjs).
          const switched = String(root.querySelector('input[name="awSwitch"]')?.value ?? "");
          if (switched) return { switchTo: switched };
          // "energy|simple": the Foundation tab it was chosen under, and the Profile.
          const [foundation = "", picked = ""] = noProfile ? [] : String(root.querySelector('input[name="profile"]:checked')?.value ?? "").split("|");
          const profile = noProfile ? "" : picked;
          if (!noProfile && !profile) return null;
          if (foundation) PROFILE_TABS.set(actor?.uuid ?? "", foundation);

          // Clamped here as well as on the input: `min` on a number field is advice to
          // the browser, not a guarantee, and a typed number gets through it.
          // Paid in Life only if asked for and the Profile chosen allows it - the box is
          // drawn for the whole list, and ticking it under another Profile means nothing.
          const poolOf = name => root.querySelector(`input[type="hidden"][name="${name}"]`)?.value ?? "ki";
          const wagerFromLife = Boolean((PROFILES[profile]?.wagerFromLife || second?.wagerFromLife) || anyLife)
            && (poolOf("wagerPool") === "lp");
          // Or in Divine Ki, where it is not Life: no more than there is of it.
          const wagerFromDivine = !wagerFromLife && Boolean(actor?.system?.divineKi?.active) && (poolOf("wagerPool") === "dkp");
          const own = withProfile(profile);
          const ceiling = capped(wagerFromLife ? maxLifeWager(actor, own) : maxKiWager(actor, own, { divine: wagerFromDivine }));
          // All or Nothing pins the floor to whatever the ceiling turned out to be.
          const floor = forcedFullWager(features) ? ceiling : Math.min(wagerMin, ceiling);

          const typed = Math.floor(Number(root.querySelector('input[name="kiWager"]').value));
          const wagered = Number.isFinite(typed)
            ? Math.min(Math.max(typed, floor), ceiling)
            : floor;
          // Desperation's Life Points on top of it (not with a wager already in Life): held to the box's most.
          const desperateBox = root.querySelector('input[name="desperationLife"]');
          const desperationLife = (desperateBox && !desperateBox.disabled && !wagerFromLife)
            ? Math.min(Math.max(0, Math.floor(Number(desperateBox.value)) || 0), Number(desperateBox.max) || 0) : 0;
          const kiWager = wagered + desperationLife;
          // The Ki Point Cost's chip: Narrative Stamina, Divine Ki, Evil Points, Stored Ki - or Ki (`costPool`).
          const costPool = piloting ? "ki" : poolOf("costPool");
          const payStamina = costPool === "ns";
          // The Ki Wager's own chip where it is Ki or Narrative Stamina - paid apart where unlike the Cost's (use-maneuver.mjs).
          const wagerPool = (piloting || wagerFromLife || wagerFromDivine) ? "" : poolOf("wagerPool");
          // What the rest of the window answered: the Advantages' numbers, the Modifier Maneuvers ticked and their questions, the
          // Weapon - each read where it is asked (declareAttack, use-maneuver.mjs), nothing asked again.
          const shown = element => !element.closest("[hidden]");
          const featuresTyped = Object.fromEntries([...root.querySelectorAll('input[name^="feature-"]')].filter(shown)
            .map(input => [input.name.slice(8), Math.max(0, Math.floor(Number(input.value)) || 0)]));
          const modifiers = [...root.querySelectorAll('input[name="awModifier"]:checked')].map(input => ({ id: input.value,
            note: String(root.querySelector(`input[name="modnote-${input.value}"]`)?.value ?? "").trim(),
            aim: root.querySelector(`input[name="modaim-${input.value}"]:checked`)?.value ?? "" }));
          const weaponSelect = root.querySelector('select[name="awWeapon"]');
          const weapon = (weaponSelect && shown(weaponSelect)) ? weaponSelect.value : (weaponSelect ? "" : undefined);
          return { profile, kiWager, wagerFromLife, wagerFromDivine, payStamina, costPool, ...(wagerPool ? { wagerPool } : {}),
            ...(desperationLife ? { desperationLife } : {}),
            ...(root.querySelector('input[name="offGuard"]')?.checked ? { offGuard: true } : {}),
            ...(foundation ? { foundation } : {}),
            // The whole window as answered - its Declaration card keeps it, to open it again so to be made (attackWindowForm).
            form: attackWindowForm(root),
            window: { features: featuresTyped, ...(Array.isArray(win.modifiers) ? { modifiers } : {}),
              ...((weapon !== undefined) ? { weapon } : {}),
              // A Signature's own fields, as its window read them (askTechniqueDeclaration `preset`).
              ...(win.readEffects ? { technique: win.readEffects(root) } : {}),
              // The Super Profiles its effects put on it (use-maneuver.mjs superProfileRows).
              ...(win.readMulti ? { multi: win.readMulti(root) } : {}),
              // Elemental Blade's, under the Weapon picked.
              ...(win.bladeOptions ? { blade: [...root.querySelectorAll('select[name="awBlade"]')].find(shown)?.value ?? "" } : {}),
              // The questions asked once it is declared, as their rows were answered (declareQuestion).
              ...(win.probeAsks ? { asked: Object.fromEntries([...root.querySelectorAll(
                '[data-aw-asks] [name^="ask-"], [data-aw-asks-options] [name^="ask-"]')].filter(shown).map(input =>
                [input.name.slice(4), (input.type === "checkbox") ? input.checked : input.value])) } : {}) } };
        }
      },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });

  return (chosen && (typeof chosen === "object")) ? chosen : null;
}

/**
 * The attack window as it was answered (the user's, 2026-12-05: the Declaration stage): every named field - boxes ticked, radios picked,
 * selects, numbers, the pay chips' hidden fields - and Earthling-Raised's search, kept on its Declaration card to be given back as it is
 * opened again to be made (restoreAttackWindowForm). The Maneuver switch left out.
 */
/**
 * The attack window's Ki Point Cost box (the owner's, 2026-12-10: it counts the Modifier Maneuvers' Ki): the attack's price as its writers
 * keep it on the box (`data-written`, `data-value`, `data-base-tip` - the Profile picked's, then the preview's as it will be paid), and each
 * Modifier ticked on top - "2(bT)+2(T) [8]", each on its hover. The pools take the Modifiers' Ki apart (bindAttackPools), never this box.
 */
function paintAttackCost(root) {
  const box = root?.querySelector?.("[data-aw-cost]");
  if (!box || !("value" in box.dataset)) return;
  const ticked = [...(root.querySelectorAll?.('input[name="awModifier"]:checked') ?? [])].filter(each => Number(each.dataset.ki) > 0);
  const name = each => String(each.closest("label")?.querySelector("span")?.textContent ?? "").trim();
  const extra = ticked.reduce((sum, each) => sum + (Number(each.dataset.ki) || 0), 0);
  const written = `${box.dataset.written ?? ""}${ticked.map(each => `+${each.dataset.written || (Number(each.dataset.ki) || 0)}`).join("")}`;
  box.textContent = `${written} [${(Number(box.dataset.value) || 0) + extra}]`;
  const lines = ticked.map(each => Handlebars.escapeExpression(`${name(each)}: +${Number(each.dataset.ki) || 0} KP`));
  const tip = [box.dataset.baseTip ?? "", ...lines].filter(Boolean).join("<br>");
  if (tip) box.dataset.tooltip = tip;
  else delete box.dataset.tooltip;
}

/**
 * The key a field is kept under in attackWindowForm: its name - a box that shares its name with others (the Modifier Maneuvers'
 * `awModifier`, one per Modifier, told apart by value) its name and value, else the last box of the name stood for all of them
 * (found 2026-12-06: a Called Shot ticked came back unticked on the Declaration's Make Attacking Maneuver, Triggered's box after it).
 */
export function attackFormKey(element) {
  const shared = (element.type === "checkbox") && element.hasAttribute("value") && (element.value !== "on");
  return shared ? `${element.name}=${element.value}` : element.name;
}

export function attackWindowForm(root) {
  const form = {};
  for (const element of root?.querySelectorAll?.("input[name], select[name], textarea[name]") ?? []) {
    if (element.name === "awSwitch") continue;
    if (element.type === "checkbox") form[attackFormKey(element)] = element.checked;
    else if (element.type === "radio") { if (element.checked) form[element.name] = element.value; }
    else form[element.name] = element.value;
  }
  const search = root?.querySelector?.("[data-earthling-search]");
  if (search) form["@earthling"] = { value: search.value ?? "", picked: search.dataset.picked ?? "" };
  return form;
}

/**
 * A kept form put back on the window (attackWindowForm): each field it names as it was - a pay chip through setKiChip, a select only to
 * a value it still offers. `only` picks which fields (its questions' rows are drawn later). Whether anything changed.
 */
export function restoreAttackWindowForm(root, form, { only = null } = {}) {
  if (!root || !form) return false;
  let changed = false;
  for (const element of root.querySelectorAll("input[name], select[name], textarea[name]")) {
    const key = attackFormKey(element);
    if (!Object.hasOwn(form, key) || (only && !only(element.name))) continue;
    const want = form[key];
    if (element.type === "checkbox") {
      if (element.checked !== Boolean(want)) { element.checked = Boolean(want); changed = true; }
    }
    else if (element.type === "radio") {
      // A group put back only where what was picked can still be - else left as the window drew it, never with nothing picked.
      const pickable = [...root.querySelectorAll(`input[type="radio"][name="${CSS.escape(element.name)}"]`)]
        .some(each => (each.value === want) && !each.disabled);
      if (!pickable) continue;
      const on = element.value === want;
      if (element.checked !== on) { element.checked = on; changed = true; }
    }
    else if (element.type === "hidden") {
      const chip = element.parentElement?.querySelector(`[data-ki-chip="${CSS.escape(element.name)}"]`);
      if (chip && (chip.dataset.pool !== want)) { setKiChip(chip, String(want)); changed = true; }
      else if (!chip && (element.value !== String(want))) { element.value = String(want); changed = true; }
    }
    else if (element.tagName === "SELECT") {
      if ([...element.options].some(option => option.value === String(want)) && (element.value !== String(want))) {
        element.value = String(want); changed = true;
      }
    }
    else if (element.value !== String(want)) { element.value = String(want); changed = true; }
  }
  const search = root.querySelector("[data-earthling-search]");
  if (search && form["@earthling"] && (!only || only("@earthling"))) {
    search.value = form["@earthling"].value ?? "";
    if (form["@earthling"].picked) search.dataset.picked = form["@earthling"].picked;
    changed = true;
  }
  return changed;
}

/**
 * A scrollbar that takes no room (the user's, 2026-12-04: the Profiles' column fits just without one): the box's own hidden, a thin
 * thumb drawn over its edge in its place, shown only while it scrolls and gone a moment after.
 */
export function overlayScrollbar(box) {
  if (!box) return;
  box.classList.add("dbu-aw-overlay-scroll");
  const thumb = document.createElement("div");
  thumb.className = "dbu-aw-thumb";
  box.appendChild(thumb);
  let fade = null;
  const place = () => {
    const room = box.scrollHeight - box.clientHeight;
    if (room <= 0) { thumb.style.height = "0"; return false; }
    const height = Math.max(20, Math.round(box.clientHeight * (box.clientHeight / box.scrollHeight)));
    thumb.style.height = `${height}px`;
    thumb.style.top = `${box.scrollTop + Math.round((box.scrollTop / room) * (box.clientHeight - height))}px`;
    return true;
  };
  box.addEventListener("scroll", () => {
    if (!place()) return;
    thumb.classList.add("active");
    clearTimeout(fade);
    fade = setTimeout(() => thumb.classList.remove("active"), 700);
  }, { passive: true });
  place();
}

/**
 * A row of the attack window shown while another field says so ("name" ticked, "name=value" picked, "name!=value" anything else picked,
 * "name>=N" a number at least N, "name~value" the box of that value ticked - a Modifier Maneuver's); its section only while one is.
 */
function syncWhen(root) {
  // One condition: "name" ticked, "name=value", "name!=value", "name>=N", "name~value"; several joined by "&" all hold.
  const holds = when => {
    // A question asked only once another is answered so (Hate Empowerment's, past 2 Revenge Points; Artillery Shot's Magnitude, a shape
    // picked): drawn under it, shown while that answer stands.
    const compare = /^([^!>=~]+)(>=|!=)(.*)$/.exec(when);
    if (compare) {
      const input = root.querySelector(`[name="${compare[1]}"]`);
      return Boolean(input) && !input.closest?.("[hidden]") && ((compare[2] === ">=")
        ? ((Number(input.value) || 0) >= (Number(compare[3]) || 0)) : (input.value !== compare[3]));
    }
    if (when.includes("~")) {
      const [field, value] = when.split("~");
      return [...root.querySelectorAll(`input[name="${field}"]`)].some(input => (input.value === value) && input.checked);
    }
    const [field, wanted] = when.split("=");
    const input = root.querySelector(`[name="${field}"]`);
    // A field itself hidden answers nothing - Karmic Assault's pick while Ascended Signature is unticked.
    return Boolean(input) && !input.closest?.("[hidden]") && ((input.type === "checkbox") ? input.checked : (input.value === wanted));
  };
  for (const row of root.querySelectorAll("[data-aw-when]")) row.hidden = !row.dataset.awWhen.split("&").every(holds);
  for (const auto of root.querySelectorAll("[data-aw-auto]")) auto.hidden = ![...auto.querySelectorAll("[data-aw-when]")].some(row => !row.hidden);
}

/** The amounts of the attack window whose most moves with its answers (`mostOf`): each held to what it now is, and said. */
export function paintMosts(root, mosts = {}) {
  for (const input of root.querySelectorAll("[data-aw-most]")) {
    const now = mosts[input.dataset.awMost];
    if (!Number.isFinite(now)) continue;
    const most = Math.max(0, Math.min(Math.floor(now), Number(input.dataset.awMostCap) || 0));
    input.max = String(most);
    if ((Number(input.value) || 0) > most) input.value = String(most);
    const said = input.closest(".dbu-respond-option")?.querySelector("[data-aw-most-said]");
    if (said) said.textContent = String(most);
  }
}

/**
 * The attack window's rows for the questions asked once it is declared (use-maneuver.mjs declarationAsks): probed again as its Profile,
 * Foundation, Weapon or wager change, each answer kept where its row stays; the last probe started is the one drawn.
 */
function bindAttackAsks(root, win = {}) {
  const box = root?.querySelector?.("[data-aw-asks]");
  if (!box || !win.probeAsks) return;
  let turn = 0;
  let previewTurn = 0;
  // Its questions' kept answers, put back as their rows are drawn (opened again to be made).
  let restoring = win.restore ?? null;
  let restorePasses = 0;
  // The preliminary Strike and Wound redrawn with it (use-maneuver.mjs previewRolls) - and as any of its rows is answered (the user's,
  // 2026-12-04: an effect ticked changed nothing there). The last one asked for is the one drawn.
  const preview = async state => {
    const mine = ++previewTurn;
    const strike = root.querySelector("[data-aw-strike]");
    const wound = root.querySelector("[data-aw-wound]");
    if (!win.previewRolls || !strike || !wound) return;
    let shown = null;
    try { shown = await win.previewRolls(state); }
    catch (err) { console.error("DBU TTRPG | the attack window's Strike and Wound", err); }
    if (mine !== previewTurn) return;
    const { formulaHtml } = await import("./breakdown.mjs");
    strike.innerHTML = shown ? formulaHtml(shown.strike) : "-";
    wound.innerHTML = shown ? formulaHtml(shown.wound) : "-";
    // What stops it being made as answered (the user's, 2026-12-05): said in red above Declare, which is held till it is changed.
    const declare = root.querySelector('button[data-action="confirm"]');
    let blocked = root.querySelector("[data-aw-blocked]");
    if (declare && !blocked) {
      blocked = document.createElement("div");
      blocked.className = "dbu-aw-blocked";
      blocked.dataset.awBlocked = "";
      blocked.hidden = true;
      declare.parentElement?.insertBefore(blocked, declare);
    }
    if (declare) declare.disabled = Boolean(shown?.blocked);
    if (blocked) { blocked.textContent = shown?.blocked ?? ""; blocked.hidden = !shown?.blocked; }
    // All Out's Ki Wager in its box; one no more, drawn again with what was typed.
    if (paintAllOut(root, shown?.allOut ?? null)) {
      preview(stateNow());
      return;
    }
    paintLiveCost(root, shown?.cost?.value ?? NaN);
    paintMosts(root, shown?.mosts ?? {});
    // Its Ki Point Cost as it will be paid (the user's, 2026-12-05: Spiritual Apprentice's 0 not shown): its real value in the brackets,
    // marked where an effect changed it, and what did on its hover beside its workings.
    const costShown = root.querySelector("[data-aw-cost]");
    if (costShown && shown?.cost) {
      if (!("written" in costShown.dataset)) costShown.dataset.written = String(costShown.textContent ?? "").replace(/\s*\[[^\]]*\]\s*$/, "");
      costShown.dataset.value = String(shown.cost.value);
      costShown.classList.toggle("dbu-aw-cost-changed", shown.cost.notes.length > 0);
      const [, profile = ""] = String(root.querySelector('input[name="profile"]:checked')?.value ?? "").split("|");
      let workings = "";
      try { workings = win.costTip ? win.costTip(profile) : ""; } catch { workings = ""; }
      const said = shown.cost.notes.map(note => Handlebars.escapeExpression(note));
      if (workings || said.length) costShown.dataset.baseTip = [workings, ...said].filter(Boolean).join("<br>");
      paintAttackCost(root);
    }
  };
  // What the window says so far.
  const stateNow = () => {
    const [foundation = "", profile = ""] = String(root.querySelector('input[name="profile"]:checked')?.value ?? "").split("|");
    const weaponSelect = root.querySelector('select[name="awWeapon"]');
    // What pays its Ki Point Cost and its Ki Wager, by their chips - as declareAttack reads them (a wager's "Life" chip is there only where it may).
    const poolOf = name => root.querySelector(`input[type="hidden"][name="${name}"]`)?.value ?? "ki";
    const wagerPool = poolOf("wagerPool");
    // All Out's as it is declared: no more than the usual most (its own amount is worked out from there, asAllOut).
    const wagerBox = root.querySelector('input[name="kiWager"]');
    const typedNow = wagerBox?.readOnly ? Math.min(Number(wagerBox.value) || 0, Number(wagerBox.dataset.most) || 0) : (Number(wagerBox?.value) || 0);
    return { profile, foundation, kiWager: typedNow,
      pools: { costPool: poolOf("costPool"), wagerFromLife: wagerPool === "lp", wagerFromDivine: wagerPool === "dkp",
        ...(["lp", "dkp"].includes(wagerPool) ? {} : { wagerPool }) },
      weapon: (weaponSelect && !weaponSelect.closest("[hidden]")) ? weaponSelect.value : "",
      features: Object.fromEntries([...root.querySelectorAll('input[name^="feature-"]')].filter(input => !input.closest("[hidden]"))
        .map(input => [input.name.slice(8), Math.max(0, Math.floor(Number(input.value)) || 0)])),
      // The rows answered so far, and a Signature's own fields - what one of them adds (an Advantage Earthling-Raised picks).
      answers: Object.fromEntries([...root.querySelectorAll('[data-aw-asks] [name^="ask-"], [data-aw-asks-options] [name^="ask-"]')]
        .map(input => [input.name.slice(4), (input.type === "checkbox") ? input.checked : input.value])),
      // The Super Profiles its Options picked, Elemental Blade's - as declareAttack reads them.
      ...(win.readMulti ? { multi: win.readMulti(root) } : {}),
      ...(win.bladeOptions ? { blade: [...root.querySelectorAll('select[name="awBlade"]')].find(element => !element.closest("[hidden]"))?.value ?? "" } : {}),
      // The Modifier Maneuvers ticked - Called Shot's Strike, a Feint's - as declareAttack reads them.
      ...(Array.isArray(win.modifiers) ? { modifiers: [...root.querySelectorAll('input[name="awModifier"]:checked')].map(input => ({ id: input.value,
        aim: root.querySelector(`input[name="modaim-${input.value}"]:checked`)?.value ?? "" })) } : {}),
      ...(win.readEffects ? { technique: win.readEffects(root) } : {}) };
  };
  const run = async () => {
    const mine = ++turn;
    const state = stateNow();
    preview(state);
    let found = [];
    try { found = await win.probeAsks(state); }
    catch (err) { console.error("DBU TTRPG | the attack window's questions", err); }
    if (mine !== turn) return;
    const other = root.querySelector("[data-aw-asks-options]");
    const fields = () => [...box.querySelectorAll('[name^="ask-"]'), ...(other?.querySelectorAll('[name^="ask-"]') ?? [])];
    const kept = Object.fromEntries(fields().map(input => [input.name, (input.type === "checkbox") ? input.checked : input.value]));
    box.innerHTML = declareRowsHtml(found);
    if (other) {
      other.innerHTML = declareRowsHtml(found, "options");
      const section = other.closest("[data-aw-other]");
      if (section) section.hidden = !other.children.length;
    }
    for (const input of fields()) {
      if (!(input.name in kept)) continue;
      if (input.type === "checkbox") input.checked = Boolean(kept[input.name]);
      else input.value = kept[input.name];
    }
    // Opened again to be made: its rows as its declaration answered them, once - drawn again where one of them changes what is asked.
    if (restoring) {
      const reprobed = [...root.querySelectorAll("[data-aw-reprobe] [name]")].map(input => [input.name, input.type === "checkbox" ? input.checked : input.value]);
      restoreAttackWindowForm(root, restoring, { only: name => name.startsWith("ask-") });
      const again = reprobed.some(([name, was]) => { const input = root.querySelector(`[data-aw-reprobe] [name="${CSS.escape(name)}"]`);
        return input && ((input.type === "checkbox" ? input.checked : input.value) !== was); });
      if (!again || (restorePasses += 1) > 2) restoring = null;
      syncWhen(root);
      if (again && restoring) { run(); return; }
      preview(stateNow());
    }
    syncWhen(root);
    const none = root.querySelector("[data-aw-none]");
    if (none) none.hidden = Boolean(box.children.length);
  };
  root.addEventListener("change", event => {
    // A [Triggered] row's pick or number set: its box ticked - a number back to 0, unticked.
    const lead = event.target?.closest?.(".dbu-respond-option")?.querySelector?.(':scope > input[type="checkbox"]');
    if (lead && (lead !== event.target) && ["SELECT", "INPUT"].includes(event.target.tagName)) {
      lead.checked = (event.target.type === "number") ? ((Number(event.target.value) || 0) > 0) : true;
    }
    if (event.target?.closest?.("[data-aw-asks], [data-aw-asks-options]")) {
      syncWhen(root);
      // One whose answer changes what else is asked - Ascended Signature's, an Ultimate's questions with it; else the Strike and Wound.
      if (event.target.closest("[data-aw-reprobe]")) run();
      else preview(stateNow());
    }
    else run();
  });
  root.addEventListener("click", event => { if (event.target?.closest?.("[data-profile-tab]")) run(); });
  // A search's pick (search.mjs), and what is typed in one a moment after - an Advantage Earthling-Raised adds.
  root.addEventListener("dbu-pick", () => run());
  let typing = null;
  root.addEventListener("input", event => {
    // Any number of the window held to its most as it is typed, as the Ki Wager is (the user's, 2026-12-04: Risky Bet's) - the Ki Wager
    // by its own, whose most moves with the Profile and the chips.
    if (event.target?.matches?.('input[type="number"]') && (event.target.name !== "kiWager") && (event.target.max !== "")) {
      const most = Number(event.target.max);
      const typed = Math.floor(Number(event.target.value));
      if (Number.isFinite(most) && Number.isFinite(typed) && (typed > most)) event.target.value = String(most);
    }
    // A [Triggered] row's number as it is typed - its box ticked then, not only once it is left (Enter may declare first).
    if (event.target?.matches?.('input[type="number"]')) {
      const lead = event.target.closest(".dbu-respond-option")?.querySelector?.(':scope > input[type="checkbox"]');
      if (lead) lead.checked = (Number(event.target.value) || 0) > 0;
      // The Strike and Wound with it, a moment after.
      clearTimeout(typing);
      typing = setTimeout(() => preview(stateNow()), 250);
      return;
    }
    if (!event.target?.matches?.('input[type="text"]') || event.target.closest("[data-aw-asks], [data-aw-asks-options]")) return;
    clearTimeout(typing);
    typing = setTimeout(run, 300);
  });
  run();
}

/** The attack window handed over as another Maneuver or Signature is picked in it: { dialog, actorUuid } - redrawn, not reopened. */
let handedWindow = null;

/**
 * The attack window opened - or, where one was just handed over for another Maneuver or Signature picked in it, that very window drawn
 * again with this one (the user's, 2026-12-04: it closed and opened again). DialogV2.wait's promise, kept by hand: Declare and Cancel
 * close it; a switch (`{ switchTo }`) leaves it open and hands it on, its content set aside till the next use draws it.
 */
async function attackWindowWait(actor, config) {
  return new Promise(resolve => {
    const handed = (handedWindow?.actorUuid === actor?.uuid) && handedWindow.dialog?.rendered ? handedWindow.dialog : null;
    handedWindow = null;
    const own = { resolve, render: config.render };
    const submit = async (result, dialog) => {
      const current = dialog._attackWindow;
      dialog._attackWindow = null;
      if (result && (typeof result === "object") && result.switchTo) {
        dialog.element?.classList.add("dbu-aw-busy");
        handedWindow = { dialog, actorUuid: actor?.uuid };
        current?.resolve(result);
        return;
      }
      current?.resolve(result);
      await dialog.close();
    };
    // Its content and buttons kept on the window itself (Foundry's options are read-only - the user's report, 2026-12-04): drawn from
    // there (attackWindowClass), its buttons calling whichever use's are current.
    const buttonsOf = list => Object.fromEntries((list ?? []).map(button => [button.action, button]));
    if (handed) {
      handed._awContent = (foundry.utils.cleanHTML ?? (html => html))(String(config.content ?? ""));
      handed._awButtons = buttonsOf(config.buttons);
      handed._attackWindow = own;
      handed.element?.classList.remove("dbu-aw-busy");
      handed.render({ force: true, window: { title: config.window?.title ?? "" } });
      return;
    }
    const { render, ...rest } = config;
    let dialog = null;
    const delegate = button => ({ ...button, callback: (event, target, app) => {
      const own = dialog?._awButtons?.[button.action]?.callback;
      return own ? own(event, target, app) : undefined;
    } });
    dialog = new (attackWindowClass())({ ...rest, buttons: (config.buttons ?? []).map(delegate), submit, form: { closeOnSubmit: false } });
    dialog._awButtons = buttonsOf(config.buttons);
    dialog._attackWindow = own;
    dialog.addEventListener("render", event => dialog._attackWindow?.render?.(event, dialog));
    dialog.addEventListener("close", () => {
      const current = dialog._attackWindow;
      dialog._attackWindow = null;
      if (handedWindow?.dialog === dialog) handedWindow = null;
      current?.resolve(null);
    });
    dialog.render({ force: true });
  });
}

/**
 * The attack window's class: a DialogV2 whose content can be drawn again for another Maneuver - its options cannot be written, so the
 * content handed to it (`_awContent`) stands in for the first. Made once Foundry's classes are there.
 */
let attackWindowType = null;
function attackWindowClass() {
  if (attackWindowType) return attackWindowType;
  const DialogV2 = foundry.applications.api.DialogV2;
  attackWindowType = class AttackWindow extends DialogV2 {
    async _renderHTML(context, options) {
      const form = await super._renderHTML(context, options);
      const content = form?.querySelector?.(".dialog-content");
      if (content && (this._awContent !== undefined)) content.innerHTML = this._awContent;
      return form;
    }
  };
  return attackWindowType;
}

/** A window handed over for another Maneuver, not taken up by its use (it asked something else, or stopped): closed now. */
export async function releaseAttackWindow(actor) {
  const handed = handedWindow;
  if (!handed || (handed.actorUuid !== actor?.uuid)) return;
  handedWindow = null;
  await handed.dialog?.close?.();
}

/**
 * The attack window's own parts at work (pickProfile): another Attacking Maneuver or Signature picked opens the window again on it; the
 * Profile picked shows the Advantages that Profile asks for and the Weapons of its Foundation; a Modifier Maneuver ticked shows its
 * question.
 */
function bindAttackWindow(root, win = {}) {
  if (!root) return;
  overlayScrollbar(root.querySelector(".dbu-aw-pick"));
  const submit = value => {
    const hidden = root.querySelector('input[name="awSwitch"]');
    if (!hidden) return;
    hidden.value = value;
    root.querySelector('button[data-action="confirm"]')?.click();
  };
  root.querySelector('select[name="awManeuver"]')?.addEventListener("change", event => submit(event.target.value));
  for (const radio of root.querySelectorAll('input[name="awTechnique"]')) {
    radio.addEventListener("change", () => { if (radio.checked && !radio.defaultChecked) submit(`technique:${radio.value}`); });
  }
  const sync = () => {
    const [foundation = "", profile = ""] = String(root.querySelector('input[name="profile"]:checked')?.value ?? "").split("|");
    // The Ki Point Cost of the Profile picked: as written, its real value in brackets.
    const picked = root.querySelector('input[name="profile"]:checked');
    const costShown = root.querySelector("[data-aw-cost]");
    if (costShown && picked) {
      costShown.dataset.written = picked.dataset.costWritten ?? "";
      costShown.dataset.value = String(picked.dataset.cost ?? 0);
    }
    if (costShown && win.costTip) {
      try { costShown.dataset.baseTip = win.costTip(picked ? profile : ""); }
      catch (err) { console.error("DBU TTRPG | the Ki Point Cost's workings", err); }
    }
    paintAttackCost(root);
    for (const row of root.querySelectorAll("[data-aw-profiles]")) row.hidden = !row.dataset.awProfiles.split(" ").includes(profile);
    const weapons = root.querySelector("[data-aw-weapons]");
    const select = weapons?.querySelector("select");
    if (select) {
      let any = false;
      for (const option of select.options) {
        if (!option.value) continue;
        option.hidden = Boolean(foundation) && (option.dataset.foundation !== foundation);
        any ||= !option.hidden;
      }
      if (select.selectedOptions[0]?.hidden) select.value = "";
      weapons.hidden = !any;
    }
    for (const box of root.querySelectorAll('input[name="awModifier"]')) {
      const note = root.querySelector(`[data-aw-modnote="${box.value}"]`);
      if (note) note.hidden = !box.checked;
    }
    syncWhen(root);
  };
  root.addEventListener("change", sync);
  root.addEventListener("click", event => { if (event.target?.closest?.("[data-profile-tab]")) sync(); });
  sync();
}

/**
 * A Maneuver's own Ki Point cost, before anything is declared.
 *
 * `kiCostPerBaseTier` is the "2(bT)" notation, and it was being read for the Defend
 * options and nowhere else - so a Maneuver written with it cost nothing at all. The two
 * are alternatives rather than additions: a Maneuver states its price one way or the
 * other.
 */
/**
 * The Tier of Power a Ki Point Cost is counted at. Breakthrough: "When you temporarily increase your Tier of Power, you do not
 * increase your Ki Point Costs" - the current Tier, but never above the Base Tier (actor-character.mjs kiCostTier).
 */
export function kiCostTier(actor) {
  const system = actor?.system;
  const own = Number(system?.kiCostTier);
  if (Number.isFinite(own) && own > 0) return own;
  return Math.max(1, Math.min(Number(system?.tierOfPower) || 1, Number(system?.baseTierOfPower) || Number(system?.tierOfPower) || 1));
}

function surchargeKiCost(maneuver, profileId, actor) {
  if (!profileId) return 0;
  const perTier = maneuver.profileSurcharge?.[profileId] ?? 0;
  return perTier * kiCostTier(actor);
}

const kiSpentBy = maneuver => getTrait(maneuver?.id ?? "")?.kiSpent === true;

function baseKiCost(maneuver, actor) {
  // "KP Cost: Max Capacity (ignoring any reductions to your Max Capacity)" - its file's `kiCostMaxCapacity`.
  if (actor && (getTrait(uniqueLibraryOf(actor, maneuver) || maneuver.id || "")?.kiCostMaxCapacity === true)) return Number(actor.system?.capacity?.unreduced ?? actor.system?.capacity?.max) || 0;
  // And what each earlier use this Encounter added - Namekian Biology's Healing Surge, 2(bT) more each time.
  const grown = (Number(maneuver.kiCostGrowsPerBaseTier) || 0) * (actor?.system?.baseTierOfPower ?? 1)
    * (actor?.system?.usedManeuvers ?? []).filter(entry => entry === `encounter:${maneuver.id}.grown`).length;
  // What an effect has them spend, made with a Maneuver here (`kiSpent: true` in its file - Experienced Fighter (2)): no Ki Point Cost, so the Tiers as they are.
  if (kiSpentBy(maneuver)) {
    return ((Number(maneuver.kiCostPerTier) || 0) * Math.max(1, Number(actor?.system?.tierOfPower) || 1))
      + ((Number(maneuver.kiCostPerBaseTier) || 0) * Math.max(1, Number(actor?.system?.baseTierOfPower) || 1));
  }
  if (maneuver.kiCostPerBaseTier) {
    return (maneuver.kiCostPerBaseTier * (actor?.system?.kiCostBaseTier ?? actor?.system?.baseTierOfPower ?? 1)) + grown;
  }
  // "2(T)" - at the Tier a Ki Point Cost is counted at: a Breakthrough does not raise it (kiCostTier).
  if (maneuver.kiCostPerTier) {
    return maneuver.kiCostPerTier * kiCostTier(actor);
  }
  return maneuver.kiCost ?? 0;
}

/**
 * The most Energy Charges an attack made with this Profile can hold.
 *
 * Seven for everything but Mega Flare, which is built to hold ten - "the maximum number
 * of Energy Charges for this Profile is 10".
 */
export function maxEnergyCharges(profileId, fallback, actor = null) {
  // Raised by effects (`energyCharges.max`) - Saiyan Elite (1)'s, one for each Health Threshold you are below.
  const most = (PROFILES[profileId]?.maxEnergyCharges ?? fallback)
    + Math.max(0, Number(actor?.system?.effects?.slots?.["energyCharges.max"]?.add) || 0);
  // Power of the Hera (1): "Increase the maximum amount of Energy Charges you can apply to your Attacking Maneuver by your
  // maximum amount of Power stacks."
  if (actor?.system?.effects?.slots?.["charges.byPowerMax"] !== true) return most;
  return most + (Number(resourceLimits(actor).power) || 0);
}

/**
 * What choosing this Profile would actually cost, which is what a picker shows.
 *
 * The whole price of the attack under that Profile - the Maneuver's own cost, the
 * Profile's, whatever effects do to it, and the Minimum Ki Point Cost underneath it -
 * rather than the Profile's share alone. The share was what a player was shown and
 * never quite what they were charged, and the Minimum is where the two come apart in
 * the case that matters: once everything else has cut the price to the bone, what you
 * pay is the floor, and the floor is the Profile's.
 *
 * No wager in it, because none has been declared at the moment of choosing.
 */
function profileOptionCost(maneuver, profileId, actor) {
  return maneuverKiCost(maneuver, { profile: profileId }, actor);
}

/**
 * A Ki Point Cost as it is written (the user's, 2026-12-04: "4(T)", its real value beside it in brackets): the Maneuver's own, its
 * surcharge for this Profile and the Profile's listed cost where the Maneuver's does not cover it - before anything takes off or adds.
 */
export function kiCostWritten(maneuver, profileId = "") {
  const profile = PROFILES[profileId];
  let perTier = (Number(maneuver?.kiCostPerTier) || 0) + (Number(maneuver?.profileSurcharge?.[profileId]) || 0);
  let flat = maneuver?.kiCostPerTier || maneuver?.kiCostPerBaseTier ? 0 : (Number(maneuver?.kiCost) || 0);
  if (profile && !maneuver?.kiCostCoversProfile) {
    perTier += Math.max(0, (Number(profile.kiCostPerTier) || 0) - ((maneuver?.signature && profile.signatureDiscountPerTier) || 0));
    flat += Number(profile.kiCost) || 0;
  }
  // A second Profile's own discount - Blitz's on a Multi-Profile Signature Technique.
  perTier = Math.max(0, perTier - otherProfilesDiscountPerTier(maneuver, { profile: profileId }));
  const parts = [...(perTier ? [`${perTier}(T)`] : []), ...(maneuver?.kiCostPerBaseTier ? [`${maneuver.kiCostPerBaseTier}(bT)`] : []),
    ...(flat ? [String(flat)] : [])];
  return parts.join(" + ") || "0";
}

/**
 * Whether another Absolute Attack may be made: "You can't do more than 2 Absolute
 * Attacks during a single Combat Round."
 *
 * Counted when the attack is made rather than when it misses. An Absolute Attack is an
 * Attacking Maneuver that is Absolute, and doing one is making one - the property is
 * not something the attack acquires later by failing. The other reading, counting only
 * the ones that actually missed, would let a character throw them all round and spend
 * the two on whichever happened to need them.
 *
 * @returns {null|string} null if one may be made, otherwise why not
 */
/**
 * Why a Minion may not make this Attacking Maneuver (the rulebook's Minion Rules), in a Combat Encounter: Minion Acts - "cannot
 * use Attacking Maneuvers unless they have access to the Act Phase of their Turn" - and Single Attack - "cannot use more than
 * one Attacking Maneuver during each Combat Round".
 *
 * @returns {null|string} null if it may, otherwise why not
 */
export function whyNotMinionAttack(actor, maneuver) {
  if ((actor?.type !== "minion") || !maneuver?.attacking || !globalThis.game?.combat?.started) return null;
  if (!commandedNow(actor) && !actsFreely(actor)) return `${actor.name} is a Minion: no Attacking Maneuver without its Act Phase - its Master's Command.`;
  // Special Minions ignore the Single Attack rule.
  if (actor.system?.specialMinion || actor.system?.duplicate) return null;
  if ((Number(actor.system?.attacksThisRound) || 0) >= 1) return `${actor.name} is a Minion: one Attacking Maneuver a Combat Round.`;
  return null;
}

/**
 * Maneuvers of Minions (Minion Rules): "Some Maneuvers and Unique Abilities will have a section underneath detailing their
 * interaction with Minions" - its "–Minions:" line as printed: "free", "non-minion", "n/a", or "" for none. A Unique Ability's
 * from its own file.
 */
export function minionLine(actor, maneuver) {
  const library = uniqueLibraryOf(actor, maneuver);
  const text = String(getTrait(library || maneuver?.id || "")?.text ?? "");
  return text.match(/[–-]\s*Minions:\s*(Free|Non-Minion|N\/A)/i)?.[1]?.toLowerCase() ?? "";
}

/** The library id of the Unique Ability a Maneuver is, or "" for one that is not. */
export function uniqueLibraryOf(actor, maneuver) {
  return String(actor?.items?.get?.(maneuver?.itemId ?? "")?.system?.unique?.libraryId ?? "");
}

/** The verbs an effect makes Minions with, and the Unique Abilities that make theirs in their own code (chat.mjs). */
const MINION_VERBS = /\b(miniMajin|broodMinion|glassKnights|yakiSwarm|pokoMinion|copyClone)\s*\(/;
const MINION_MAKING_UAS = Object.freeze(["multi-form-technique", "super-ghost-kamikaze-attack", "copy-clone"]);

/** Whether a Maneuver makes Minions - a Unique Ability that does, or one whose effects call a verb that does. */
export function makesMinions(actor, maneuver) {
  const library = uniqueLibraryOf(actor, maneuver);
  if (MINION_MAKING_UAS.includes(library)) return true;
  return MINION_VERBS.test(String(getTrait(library || maneuver?.id || "")?.script ?? ""));
}

/**
 * Non-Minion: "This Maneuver cannot be used by a Minion (even Special or Duplicate Minions)." And a Duplicate: "Duplicate
 * Minions also cannot ... use the Empower Maneuver". Nor one that makes Minions: "Minions: Minions cannot create or be the Master
 * of a Minion" - a Duplicate's, copied from its Master, included.
 */
export function whyNotMinionManeuver(actor, maneuver) {
  if ((actor?.type !== "minion") || !maneuver) return null;
  // Assimilation (3): a Goop's Absorb, its Non-Minion tag ignored.
  if ((maneuver.id === "absorb") && goopAbsorbs(actor)) return null;
  if (minionLine(actor, maneuver) === "non-minion") return `${actor.name} is a Minion: ${maneuver.name} is Non-Minion.`;
  if (makesMinions(actor, maneuver)) return `${actor.name} is a Minion: a Minion cannot create a Minion (${maneuver.name}).`;
  if (actor.system?.duplicate && (maneuver.id === "empower")) return `${actor.name} is a Duplicate: no Empower Maneuver.`;
  // From Goop (5): "A Goop cannot use any Maneuvers except the Movement Maneuver" - Battle Goo (3): "Your Goops gain access to
  // (and can use) the Basic Attack Maneuver and Intervene Maneuver".
  if (actor.getFlag?.("dbu-ttrpg", "minionKind") === "goop") {
    const battle = globalThis.game?.actors?.get?.(masterOf(actor))?.system?.effects?.slots?.["battleGoo.maneuvers"] === true;
    if (![...GOOP_MANEUVERS, ...(battle ? BATTLE_GOO_MANEUVERS : [])].includes(maneuver.id)) {
      return `${actor.name} is a Goop: no Maneuver but the Movement Maneuver${battle ? ", the Basic Attack and the Intervene" : ""}.`;
    }
  }
  return null;
}

/** Weapon Shift: "You cannot use the following Maneuvers: Feature Thrust, Grapple, Launch, Pin, Terrain Lift, Throw, Toss, No Effort, and Blockade." */
export const WEAPON_SHAPE_BARRED = Object.freeze(["feature-thrust", "grapple", "launch", "pin", "terrain-lift", "throw", "toss", "no-effort",
  "blockade"]);

/** The Shapeshift a character is a Weapon through (Weapon Shift), or null. */
export function weaponShapeOf(actor) {
  return Array.from(actor?.items ?? []).find(item => (item.type === "maneuver") && item.system?.unique?.shapeshift
    && item.system.unique.applied && (item.system.unique.shapeForm === "weapon")) ?? null;
}

/**
 * Weapon Shift, the shape taken: "You cannot use the following Maneuvers: [nine]. You cannot use any Special Maneuvers, except those
 * granted access to by your Skills. You cannot use any Unique Abilities that are Standard Maneuvers" - Shapeshift itself kept, used again
 * to put the shape off. "While you are wielded as a Weapon, you cannot use the Movement Maneuver."
 */
export function whyNotWeaponShape(actor, maneuver) {
  const shape = weaponShapeOf(actor);
  if (!shape || !maneuver) return null;
  const said = `${actor.name} is a Weapon (Weapon Shift)`;
  if (WEAPON_SHAPE_BARRED.includes(maneuver.id)) return `${said}: no ${maneuver.name}.`;
  if (maneuver.special && !(actor.system?.specialManeuvers ?? []).find(entry => entry.maneuver === maneuver.id)?.open) {
    return `${said}: no Special Maneuver but those a Skill opens.`;
  }
  if (uniqueLibraryOf(actor, maneuver) && (maneuver.type === "standard") && (maneuver.itemId !== shape.id)) {
    return `${said}: no Unique Ability that is a Standard Maneuver.`;
  }
  if ((maneuver.id === "movement") && shape.system.unique.shapeWielder) return `${said}, wielded: no Movement Maneuver.`;
  return null;
}

/** Assimilation (3): "Your Goops gain access to (and can use) the Absorb Maneuver ignoring the (Non-Minion) tag" - their Master's. */
export function goopAbsorbs(actor) {
  if (actor?.getFlag?.("dbu-ttrpg", "minionKind") !== "goop") return false;
  return globalThis.game?.actors?.get?.(masterOf(actor))?.system?.effects?.slots?.["assimilation.goopAbsorb"] === true;
}

/** A Goop's one Maneuver, and Battle Goo's two more. */
const GOOP_MANEUVERS = Object.freeze(["movement"]);
const BATTLE_GOO_MANEUVERS = Object.freeze(["basic-attack", "intervene"]);

/** The Unique Abilities that make Duplicates of their user. */
const SELF_DUPLICATING_UAS = Object.freeze(["multi-form-technique", "super-ghost-kamikaze-attack"]);

/** Angel's Unique Rule: "Angels cannot be Minions" - no Duplicate of an Angel made: refused before it is paid. */
export function whyNoAngelDuplicate(actor, maneuver, target = null, cannot = () => false) {
  const library = uniqueLibraryOf(actor, maneuver);
  const of = SELF_DUPLICATING_UAS.includes(library) ? actor : (library === "copy-clone") ? target : null;
  // A Fusion: any of its Races (fusion.mjs racesOf).
  return (of && racesOf(of).some(race => cannot(race))) ? `${of.name} is an Angel: Angels cannot be Minions (${maneuver.name}).` : null;
}

/**
 * Copy Clone: "Target a Character (except a Fusion) on the Battlefield who is not at Long Range ... You cannot target a Character
 * whose Tier of Power is higher than yours." Why not this one, or null. Never a Fusion (whyNotCopyingFusion).
 */
export function whyNotCopyClone(actor, maneuver, target) {
  // Copy Clone and Copy Being: "Target a Character (except a Fusion)".
  if (whyNotCopyingFusion(actor, maneuver, [target])) return whyNotCopyingFusion(actor, maneuver, [target]);
  if (uniqueLibraryOf(actor, maneuver) !== "copy-clone") return null;
  if (!target || !["character", "minion", "adversary"].includes(target.type)) return `${maneuver.name}: target a Character.`;
  if (atLongRange(actor, target)) return `${maneuver.name}: ${target.name} is at Long Range.`;
  if ((Number(target.system?.tierOfPower) || 1) > (Number(actor.system?.tierOfPower) || 1)) {
    return `${maneuver.name}: ${target.name}'s Tier of Power is higher than ${actor.name}'s.`;
  }
  return null;
}

/** Copy Clone and Copy Being: "Target a Character (except a Fusion)" - a Fusion among those aimed at, refused. */
export function whyNotCopyingFusion(actor, maneuver, targets = []) {
  if (!["copy-clone", "copy-being"].includes(uniqueLibraryOf(actor, maneuver))) return null;
  const fusion = targets.find(target => target?.type === "fusion");
  return fusion ? `${maneuver.name}: ${fusion.name} is a Fusion - "Target a Character (except a Fusion)".` : null;
}

/** A Duplicate: "Duplicate Minions also cannot ... target their Master with any Unique Ability or Special Maneuver". */
export function whyNotAtMaster(actor, maneuver, targets = []) {
  if ((actor?.type !== "minion") || !actor.system?.duplicate || !maneuver) return null;
  if (!maneuver.special && !uniqueLibraryOf(actor, maneuver)) return null;
  const master = masterOf(actor);
  return (master && targets.some(target => target?.id === master))
    ? `${actor.name} is a Duplicate: ${maneuver.name} cannot target its Master.` : null;
}

/**
 * Limited Control (Minion Rules): "You can only possess a single Minion during a Combat Encounter (Minion Talents increase this
 * number). Your maximum number of Minions you can possess outside of a Combat Encounter is equal to the number you can possess
 * inside of a Combat Encounter plus your base Tier of Power." What a Talent adds to the first: the `minions.combat` Slot.
 */
export function minionCaps(actor) {
  // Ruler (1): "There is no limit to the number of Minions you may possess, but only up to 10 of your Minions may be in a Combat
  // Encounter at any one time (Defeated Minions do not count towards this limit)."
  if (actor?.system?.effects?.slots?.["minions.ruler"] === true) return { combat: 10, outside: Infinity, notDefeated: true };
  const combat = Math.max(0, applySlot(actor?.system?.effects?.slots, "minions.combat", 1));
  return { combat, outside: combat + Math.max(1, Number(actor?.system?.baseTierOfPower) || 1) };
}

/**
 * Limited Control, kept by what makes Minions (the user's: refused, not only warned): how many more Minions a Master may have
 * made now - their maximum in the Combat Encounter they are in, counting their Minions in it, and their maximum outside of one,
 * counting every Minion of theirs. Mass Multi-Form's (`outsideCap`) are not counted; Ruler's Defeated ones not, in a Combat.
 */
export function minionRoom(master) {
  if (!master) return 0;
  const caps = minionCaps(master);
  const actors = globalThis.game?.actors;
  const held = minionsOf(master).map(id => actors?.get?.(id)).filter(minion => minion && !minion.getFlag?.("dbu-ttrpg", "outsideCap"));
  const combat = globalThis.game?.combats?.contents?.find?.(each => each.combatants.some(entry => entry.actorId === master.id)) ?? null;
  const inIt = combat ? held.filter(minion => combat.combatants.some(entry => entry.actorId === minion.id)
    && (!caps.notDefeated || !minion.system?.defeated)).length : 0;
  return Math.max(0, Math.min(caps.outside - held.length, combat ? (caps.combat - inIt) : Infinity));
}

/**
 * Why a Maneuver that makes Minions cannot be used now for want of room (minionRoom), or null - before anything is paid. Multi-Form
 * Technique asks its own, its Mass Multi-Form's outside the maximum (use-maneuver.mjs askMultiForm).
 */
export function whyNoMinionRoom(actor, maneuver) {
  if (!makesMinions(actor, maneuver) || (uniqueLibraryOf(actor, maneuver) === "multi-form-technique")) return null;
  if (minionRoom(actor) >= 1) return null;
  const most = minionCaps(actor);
  return `${actor.name} may possess no more Minions (${most.combat} in a Combat Encounter, ${most.outside} outside of one): ${maneuver.name}.`;
}

/** A Master and their Minions but this one: whose uses of a limited Maneuver may be this one's too. */
function minionFamily(actor) {
  const actors = globalThis.game?.actors;
  if (!actors || !actor) return [];
  const master = isMinion(actor) ? actors.get?.(masterOf(actor)) : actor;
  if (!master) return [];
  return [master.id, ...minionsOf(master)].filter(id => id !== actor.id).map(id => actors.get?.(id)).filter(Boolean);
}

/**
 * Whether one of the family's uses of a limited Maneuver counts against another's. Special Allowance: "When using Special
 * Maneuvers or Unique Abilities, Masters and Minions make use of the same [x/Round] or [x/Encounter] limitations" - but a "Free"
 * one: "This Maneuver ignores the Special Allowance rule." And a Duplicate: "Duplicate Minions and their Masters make use of the
 * [x/Encounter] limitations" - any Maneuver's, between the Master and their Duplicates.
 */
function sharesLimit(actor, partner, maneuver) {
  if ((maneuver.special || uniqueLibraryOf(actor, maneuver)) && (minionLine(actor, maneuver) !== "free")) return true;
  const side = who => (who.type !== "minion") || Boolean(who.system?.duplicate);
  return (maneuver.usageLimit?.per === "encounter") && side(actor) && side(partner);
}

/** A partner's uses of the same Maneuver - a Unique Ability by the one of theirs from the same file. */
function partnerSpent(actor, partner, maneuver) {
  const library = uniqueLibraryOf(actor, maneuver);
  const theirs = library ? Array.from(partner.items ?? []).find(item => item.system?.unique?.libraryId === library) : null;
  if (library && !theirs) return 0;
  const same = theirs ? { ...maneuver, id: theirs.id } : maneuver;
  return (partner.system?.usedManeuvers ?? []).filter(entry => usedIs(entry, same)).length;
}

export function whyNotAnotherAbsolute(actor, maneuver) {
  if (!maneuver?.absolute || !maneuver?.attacking) return null;

  const { used = 0, max = 0 } = actor?.system?.absoluteAttacks ?? {};
  return (used < max)
    ? null
    : `${actor.name} has already made ${max} Absolute Attacks this Combat Round.`;
}

/**
 * The Maneuver the once-a-Profile-a-round rule is about.
 *
 * Named rather than flagged on the schema because the rule names it: "when using a Basic
 * Attack Maneuver". A Maneuver that behaves like one but is not it - a Signature
 * Technique with the Crushing Profile - is not limited by this, and may use a Profile
 * the same round a Basic Attack did.
 */
const BASIC_ATTACK = "basic-attack";

/**
 * Whether an attack - or the Maneuver it is made through - counts as the Basic Attack Maneuver's for its maker's effects: the
 * Basic Attack itself, or a 'Full Power' Signature Technique (Nameless Horde (4): "considered to have been used through the Basic
 * Attack Maneuver as well for all of your effects"). Not for the once-a-Profile-a-Round rule, a rule and not an effect - nor for
 * anybody else's effects (Dimensional Hole's "targeted by the Basic Attack Maneuver").
 */
export function throughBasicAttack(attackOrManeuver) {
  const id = attackOrManeuver?.maneuverId ?? attackOrManeuver?.id ?? "";
  return (id === BASIC_ATTACK) || Boolean(attackOrManeuver?.fullPower);
}

/** "...except for the Simple Profile." One exemption, in one place. */
const UNLIMITED_THROUGH_BASIC_ATTACK = Object.freeze(new Set(["simple"]));

/** What the picker puts on a row it will not let you choose. */
export const PROFILE_SPENT_LABEL = "used this round";

/**
 * Why this Profile cannot be used through this Maneuver, if it cannot.
 *
 * A sentence rather than a flag, because it is said out loud in two places - on the
 * picker's row and in the refusal if something reaches the attack another way.
 *
 * @returns {string} the reason, or "" when there is none
 */
export function whyNotThisProfile(actor, maneuver, profileId) {
  if (!actor || !profileId) return "";
  // Whatever the Maneuver: "you cannot use ... any Profile aside from Simple (Physical)".
  if (onlySimple(actor, profileId)) {
    return `${actor.name} cannot use any Profile but Simple right now.`;
  }
  if (maneuver?.id !== BASIC_ATTACK) return "";
  // Profile Buyout (an Optional Rule, the owner's): through the Basic Attack, the Multi-Foundation Profiles, those bought, and those an
  // effect gives ("Profiles gained through effects do not need to be obtained through spending Technique Points").
  if (optionalRule("profileBuyout") && !profileHeldUnderBuyout(actor, profileId)) {
    return `${actor.name} has not bought the ${PROFILES[profileId]?.label ?? profileId} Profile (Profile Buyout).`;
  }
  if (UNLIMITED_THROUGH_BASIC_ATTACK.has(profileId)) return "";

  // Once a Round - more where an effect says so: Glass Combat's Glass Profile "an additional time".
  const spent = actor.system?.basicAttackProfiles ?? [];
  const allowed = 1 + Math.max(0, Number(actor.system?.effects?.slots?.[`basicAttack.${profileId}.uses`]?.add) || 0);
  if (spent.filter(id => id === profileId).length < allowed) return "";

  const label = PROFILES[profileId]?.label ?? profileId;
  return `${actor.name} has already used the ${label} Profile through a Basic Attack `
    + "this Combat Round.";
}

/** Under Profile Buyout, whether a Profile is theirs for the Basic Attack: a Multi-Foundation one, one an effect gives, or one bought. */
export function profileHeldUnderBuyout(actor, profileId) {
  const profile = PROFILES[profileId];
  if (!profile) return true;
  return ((profile.foundations ?? []).length > 1) || Boolean(profile.accessSlot) || profilesBought(actor).includes(profileId);
}

/** Whether this Profile is closed to them because only Simple is left open. */
export function onlySimple(actor, profileId) {
  return (profileId !== "simple")
    && !permits(actor?.system?.effects?.slots, "profiles.nonSimple");
}

/**
 * Record a Profile as used through a Basic Attack.
 *
 * Only while a Combat Round is running, which the caller decides: outside an Encounter
 * there are no rounds, so nothing would ever clear this and a Profile used once out of
 * combat would be spent for ever.
 *
 * Nothing to do for the Simple Profile, or for any other Maneuver - both of which are
 * checked here rather than at the call site, so the rule is stated once.
 */
export async function recordProfileUse(actor, maneuver, profileId) {
  if (!actor || !profileId) return;
  if (maneuver?.id !== BASIC_ATTACK) return;
  if (UNLIMITED_THROUGH_BASIC_ATTACK.has(profileId)) return;

  // Once - or as many times as an effect allows it, so the second Glass Combat gives is counted too.
  const spent = actor.system?.basicAttackProfiles ?? [];
  const allowed = 1 + Math.max(0, Number(actor.system?.effects?.slots?.[`basicAttack.${profileId}.uses`]?.add) || 0);
  if (spent.filter(id => id === profileId).length >= allowed) return;

  await actor.update({ "system.basicAttackProfiles": [...spent, profileId] });
}

/**
 * The KP Cost a Profile *lists*, before anything reduces it.
 *
 * Kept apart from what the Profile ends up adding to the price, because the Minimum Ki
 * Point Cost is half of this and half of nothing else: "cannot be reduced to lower than
 * 1/2 of the listed KP Cost of that Attacking Maneuver's Profile". A reduction that
 * lowers the price does not lower the floor under it, or the floor would follow the
 * price down and stop being a floor at all.
 *
 * Every Physical Profile is written in the "4(T)" notation, so it grows with the Tier
 * of Power.
 */
export function profileListedKiCost(profileId, actor) {
  const profile = PROFILES[profileId];
  if (!profile) return 0;

  const tier = kiCostTier(actor);
  return (profile.kiCost ?? 0) + ((profile.kiCostPerTier ?? 0) * tier);
}

/**
 * The Profiles on an attack but its main one - Multi-Profile's second (a Technique's, Elemental Blade's), those applied on top (God
 * Strike's) - as chat.mjs extraProfilesOf reads them on the card.
 */
function otherProfilesOf(maneuver, declared) {
  return [...new Set([maneuver?.secondProfile ?? "", ...(declared?.appliedProfiles ?? [])])]
    .filter(id => id && (id !== declared?.profile) && PROFILES[id]);
}

/**
 * What those other Profiles take off a Signature Technique's price (the user's, 2026-12-05: Multi-Profile with Blitz): Multi-Profile
 * applies a Profile "but do not apply its Ki Point Cost" - its effects all the same, Blitz's "If this Attacking Maneuver is a Signature
 * Technique, reduce the KP Cost by 2(T)" among them. Per Tier.
 */
export function otherProfilesDiscountPerTier(maneuver, declared) {
  if (!maneuver?.signature) return 0;
  return otherProfilesOf(maneuver, declared).reduce((sum, id) => sum + (Number(PROFILES[id].signatureDiscountPerTier) || 0), 0);
}

/**
 * What a Profile adds to the price.
 *
 * The listed cost, less what Blitz takes back as a Signature Technique - "reduce the KP
 * Cost by 2(T)" - and never below nothing. That discount is a reduction like any other,
 * so it is subject to the Minimum and does not move it.
 */
export function profileKiCost(profileId, maneuver, actor) {
  const profile = PROFILES[profileId];
  if (!profile) return 0;

  const tier = kiCostTier(actor);
  const discount = (maneuver?.signature && profile.signatureDiscountPerTier)
    ? profile.signatureDiscountPerTier * tier
    : 0;

  return Math.max(0, profileListedKiCost(profileId, actor) - discount);
}

/**
 * The Minimum Ki Point Cost: what an Attacking Maneuver costs however much is taken off
 * it. Half the Profile's listed cost, rounded down.
 *
 * The floor is read off the listed cost alone, so nothing that changes the price changes
 * it. Drained making every attack cost 2(T) more raises what you pay and leaves the
 * floor exactly where it was - which only shows when reductions are in play too, and is
 * the whole point of the rule.
 *
 * The Slot can only be worth having if something may lower it, and something does:
 * Perfect Ki Control, an Aspect, says "Your Minimum Ki Point Cost for your Attacking
 * Maneuvers is 2(T), this cannot increase the Minimum Ki Point Cost for an Attacking
 * Maneuver" - a ceiling on the minimum rather than a new value for it, written
 * `attack.kiCost.minimum max= 2(T)`.
 */
export function minimumAttackKiCost(profileId, actor) {
  const listed = profileListedKiCost(profileId, actor);
  const half = Math.floor(listed / 2);
  return Math.max(0, applySlot(actor?.system?.effects?.slots, "attack.kiCost.minimum", half));
}

/**
 * What an attack's payment is never brought under, whatever is taken off it as it is paid (Divine Ki's discounts, spendManeuverCost): its Minimum
 * Ki Point Cost, and the Ki Wager paid in the same go - no part of the cost those lower.
 */
export function attackKiFloor(maneuver, declared, actor) {
  if (!maneuver?.attacking || !declared) return 0;
  return minimumAttackKiCost(declared.profile, actor) + attackKiApart(declared);
}

/** What of an attack's payment is no Ki Point Cost, lowered by nothing: its Ki Wager paid in the same go, and what an effect had them spend on it (`kiSpent`). */
export function attackKiApart(declared) {
  const wager = (declared?.wagerFromLife || declared?.wagerFromDivine) ? 0 : Math.max(0, (Number(declared?.kiWager) || 0) - desperationLifeOf(declared));
  return wager + (Number(declared?.kiSpent) || 0);
}

/**
 * What is taken off an Attacking Maneuver's Ki Point Cost where Divine Ki Points pay it: any attack's (`attack.divineKiCost` - Cosmic Flow (3)), and half
 * its Profile's Ki Point Cost where only the other half is to be paid (`profile.<id>.divineHalf`). The first lowers the `cost`, never under its `floor`
 * (attackKiFloor); the half is no lowering of it - "you only need to pay 1/2" - and may go under (the owner's, 2027-01-01): of what the cost came to, and
 * none of what is no Ki Point Cost in it (`apart`, attackKiApart). `cut`: what else lowers it, paid so.
 */
export function divineCostLess(actor, profileId, { cost = Number.POSITIVE_INFINITY, floor = 0, apart = 0, cut = 0 } = {}) {
  return divineSpared(cost, { ...divineTerms(actor, profileId, cut), floor, apart });
}

/**
 * An attack's price paid by name alone - a Duel's Initiating Attack, what joins a United Attack -, with what spendManeuverCost asks of one: its Profile, its
 * Minimum Ki Point Cost, and the Ki Wager paid in the same go (`apart`).
 */
export function paidAsAttack(actor, name, profileId, apart = 0) {
  return { name, attacking: true, divineProfile: profileId ?? "", kiApart: apart, kiFloor: minimumAttackKiCost(profileId, actor) + apart };
}

/** What an attack's price takes of the Capacity: half of what is paid where Divine Ki pays it - what that spares it apart -, all of it else. */
export function costCapacityOf(actor, maneuver, declared, price) {
  if ((declared?.costPool !== "dkp") || !actor?.system?.divineKi?.active) return price;
  const less = maneuver?.attacking ? divineCostLess(actor, declared.profile, { cost: price, floor: attackKiFloor(maneuver, declared, actor), apart: attackKiApart(declared) }) : 0;
  return Math.ceil((price - less) / 2);
}

/** What Divine Ki takes off a Profile's attack: `cut`, off its Ki Point Cost, and `half`, what of it only half is to be paid of. */
function divineTerms(actor, profileId, more = 0) {
  const slots = actor?.system?.effects?.slots ?? {};
  return { cut: Math.max(0, -(Number(slots["attack.divineKiCost"]?.add) || 0)) + more,
    half: (slots[`profile.${profileId}.divineHalf`] === true) ? profileListedKiCost(profileId, actor) : 0 };
}

/** What is spared of a cost by those terms: the cut first, held at the floor; then half of what is left of the Profile's, what is paid rounded down. */
function divineSpared(cost, { cut = 0, half = 0, floor = 0, apart = 0 } = {}) {
  const off = Math.min(cut, Math.max(0, cost - floor));
  const share = Math.max(0, Math.min(half, cost - off - apart));
  return off + (share - Math.floor(share / 2));
}

/** What of a Ki Wager is paid in Ki with the price: none made in Life or in Divine Ki, nor Desperation's Life Points. */
export function wagerPaidInKi(declared) {
  return (declared?.wagerFromLife || declared?.wagerFromDivine) ? 0 : Math.max(0, (Number(declared?.kiWager) || 0) - desperationLifeOf(declared));
}

/** What of an attack's price is no Ki Point Cost, so still paid where something else pays that, or nothing does: its Ki Wager and its `kiSpent`. */
export function apartFromKiCost(declared) {
  return wagerPaidInKi(declared) + (Number(declared?.kiSpent) || 0);
}

/** What a Maneuver costs in Ki once its declared Profile is taken into account. */
/**
 * God Strike's own price: "The DKP Cost of this Maneuver equals 1/4 (rounded up) of the KP Cost of that Profile" - the
 * Profile it applies. Apart from the Basic Attack's, which pays its own Profile as ever.
 */
export function godStrikeCost(maneuver, actor) {
  const applied = maneuver?.godStrikeProfile ?? "";
  return (maneuver?.godStrike && PROFILES[applied]) ? Math.ceil(profileKiCost(applied, maneuver, actor) / 4) : 0;
}

/**
 * A Signature Technique with Efficiency or Inefficiency put on it, or taken off, for this use alone - its price made again as its build's
 * would be (the user's, 2026-12-05): Earthling-Raised's, Quick Thinking's, Flexible Technique's Advantage added; Employed for Skill's
 * taken off ("se recalcula el precio sin efficiency"). 4(T) a rank, what it adds to its Profile's never below nothing ("cannot be less
 * than that of the Profile") - from its parts (kiCostParts) where its definition has them. Taken off only what Employed for Skill says it
 * took (`trimmed`); its build's own ranks are in its price already.
 */
function withUseEfficiency(maneuver, declared) {
  if (!maneuver?.signature || maneuver.signatureTechnique || !Array.isArray(declared?.advantages) || !Array.isArray(maneuver.advantages)) {
    return maneuver;
  }
  const count = (list, id) => (list ?? []).filter(each => each === id).length;
  // So many more than its build's (fewer, where negative) - fewer only as far as Employed for Skill took them.
  const more = id => Math.max(count(declared.advantages, id) - count(maneuver.advantages, id), -count(declared.trimmed, id));
  const efficiency = more("efficiency");
  const inefficiency = more("inefficiency");
  if (!efficiency && !inefficiency) return maneuver;
  const own = Number(maneuver.kiCostPerTier) || 0;
  const parts = maneuver.kiCostParts;
  if (parts?.fixed) return maneuver;
  // As technique.mjs techniqueKiPerTier sums its parts: 1/5 of its TP less 4(T) an Efficiency, 4(T) more an Inefficiency, never below
  // nothing; its Super Profile's on top, a Fused Technique's off.
  const next = parts
    ? Math.max(0, Math.max(0, parts.x - (4 * Math.max(0, parts.efficiency + efficiency)) + (4 * Math.max(0, parts.inefficiency + inefficiency)))
      + parts.superPart - parts.off)
    : Math.max(0, own - (4 * efficiency) + (4 * inefficiency));
  const named = (id, n) => (n ? `${id}${(Math.abs(n) > 1) ? ` (${Math.abs(n)})` : ""}${(n < 0) ? " taken off" : ""}` : "");
  const label = [named("Efficiency", efficiency), named("Inefficiency", inefficiency)].filter(Boolean).join(", ");
  const change = next - own;
  return { ...maneuver, kiCostPerTier: next,
    ...(Array.isArray(maneuver.kiCostSplit) && maneuver.kiCostSplit.length
      ? { kiCostSplit: [...maneuver.kiCostSplit, { label: `${label}, this use`, written: `${(change > 0) ? "+" : ""}${change}(T)`, perTier: change }] }
      : {}) };
}

export function maneuverKiCost(maneuver, declared, actor, trace = null) {
  // Efficiency put on it for this use (Earthling-Raised's...), as its build's would be.
  maneuver = withUseEfficiency(maneuver, declared);
  // One path whether or not a Profile has been declared. It used to fork, and the
  // branch that answers "what does this cost" for the sheet had quietly lost the
  // half that applies to Attacking Maneuvers - so Drained raising the price of every
  // attack was true when you paid and invisible when you looked.
  // The Profile's own cost, except where the Maneuver's stated price already covers it.
  // Every Attacking Maneuver but one pays both: "KP Cost: Varies (uses the Ki Point Cost of
  // the chosen Profile)" is the Basic Attack's line, and its own cost is nothing. The Tail
  // Attack states a price and names the Profiles that price buys, so adding the Profile's
  // on top would charge for it twice.
  const forProfile = (declared && !maneuver.kiCostCoversProfile)
    ? profileKiCost(declared.profile, maneuver, actor)
    : 0;

  const base = baseKiCost(maneuver, actor)
    + surchargeKiCost(maneuver, declared?.profile, actor)
    + forProfile;

  const slots = actor?.system?.effects?.slots;
  // `trace` (the user's, 2026-12-04: the Ki Point Cost's hover): each step that moves the price, by what moved it - an effect's own
  // name where a Slot did it (Slow Starter, Spirit Control, Perfect Ki Control...). Nothing in the price itself changes.
  const tracing = Array.isArray(trace);
  if (tracing) kiCostBaseParts(maneuver, declared, actor, forProfile, trace);
  const mark = (label, before, written = "") => {
    if (tracing && (cost !== before)) trace.push({ label, value: cost - before, ...(written ? { written } : {}) });
  };
  const markSlot = (key, before, fallback) => {
    if (!tracing || (cost === before)) return;
    const parts = (slots?.[key]?.parts ?? []).filter(part => part.source);
    const adds = parts.filter(part => part.op === "add" && Number.isFinite(Number(part.value)));
    if (adds.length && (adds.length === parts.length) && (adds.reduce((sum, part) => sum + Number(part.value), 0) === (cost - before))) {
      for (const part of adds) trace.push({ label: part.source, value: Number(part.value), ...(part.written ? { written: part.written } : {}) });
      return;
    }
    trace.push({ label: [...new Set(parts.map(part => part.source))].join(", ") || fallback, value: cost - before });
  };
  let before = 0;

  // A named Maneuver can be discounted on its own; an Attacking one also takes whatever
  // applies to attacks in general.
  let cost = applySlot(slots, `${maneuver.id}.kiCost`, base);
  markSlot(`${maneuver.id}.kiCost`, base, maneuver.name);
  // Spent by an effect, no Ki Point Cost: nothing that changes those changes it.
  if (kiSpentBy(maneuver)) return Math.max(0, cost);
  // A Unique Ability named by the file it comes from (`time-freeze.kiCost`): its own id is its Item's.
  const library = uniqueLibraryOf(actor, maneuver);
  if (library && (library !== maneuver.id)) {
    before = cost;
    cost = Math.max(0, applySlot(slots, `${library}.kiCost`, cost));
    markSlot(`${library}.kiCost`, before, maneuver.name);
  }
  // Elemental Demon (Demon Realm Elite (4)): "Reduce the Ki Point Cost of your Favored Elements by 2(T)".
  before = cost;
  if (declared?.profile && favoredElement(actor, declared.profile)) cost += Number(slots?.["favored.kiCost"]?.add) || 0;
  markSlot("favored.kiCost", before, "Favored Element");
  before = cost;
  // Every Maneuver's - Slow Starter (2)'s 1(T) off while Holding Back - never below nothing.
  if (actor && (Number(slots?.["maneuvers.kiCost"]?.add) || 0)) cost = Math.max(0, applySlot(slots, "maneuvers.kiCost", cost));
  markSlot("maneuvers.kiCost", before, "Every Maneuver's");
  before = cost;
  // A God Maneuver's Divine Ki Point Cost - Diving into Instinct (3)'s L(bT) off - never below nothing. Not one only its own Transformation
  // reaches (a Domain Maneuver's `ownTransformationOnly` - the owner's, 2026-12-19).
  if (actor && maneuver.godManeuver && !getTrait(maneuver.id)?.ownTransformationOnly && (Number(slots?.["godManeuvers.kiCost"]?.add) || 0)) {
    cost = Math.max(0, applySlot(slots, "godManeuvers.kiCost", cost));
  }
  markSlot("godManeuvers.kiCost", before, "God Maneuvers'");
  before = cost;
  // A Unique Ability's, by its type - God of Magic's 2(T) off every Magical one.
  // Never below nothing, here as in the steps after it: what it went past nothing by was given back by the next one's own line of the hover.
  if (actor && maneuver.uniqueType) cost = Math.max(0, applySlot(slots, `unique.${maneuver.uniqueType}.kiCost`, cost));
  markSlot(`unique.${maneuver.uniqueType}.kiCost`, before, "Unique Abilities of its type");
  before = cost;
  // Any Unique Ability's - Bag of Tricks' 1(T) off - never below nothing.
  if (actor && (maneuver.tags ?? []).includes("uniqueAbility") && (Number(slots?.["unique.kiCost"]?.add) || 0)) {
    cost = Math.max(0, applySlot(slots, "unique.kiCost", cost));
  }
  markSlot("unique.kiCost", before, "Unique Abilities");
  before = cost;
  // The Energy Charge Maneuver, used once already this Combat Round - Energy Core's 1(T) off the next.
  if (actor && maneuver.charge && (actor.getFlag?.("dbu-ttrpg", "energyChargeRound") === roundNow())) {
    cost = applySlot(slots, "energyCharge.again.kiCost", cost);
  }
  markSlot("energyCharge.again.kiCost", before, "Energy Charge again");
  before = cost;
  // A Signature Technique's, any of them - Inherited Creativity's 1(T) off.
  // Or the Basic Attack, while a Custom Buff counts it as one for a Trait's or a Talent's effects - which these three are.
  const asSignature = Boolean(maneuver.signature && !maneuver.signatureTechnique) || customBuffBasicIsSignature(actor?.system, maneuver.id);
  if (actor && asSignature) cost = applySlot(slots, "signature.kiCost", cost);
  markSlot("signature.kiCost", before, "Signature Techniques");
  before = cost;
  // And one of a Foundation - Supreme Fist's 2(T) off a Physical one.
  if (actor && asSignature && declared?.foundation) {
    cost = applySlot(slots, `signature.kiCost.${declared.foundation}`, cost);
  }
  markSlot(`signature.kiCost.${declared?.foundation}`, before, "Signature Techniques of its Foundation");
  before = cost;
  // And one of a Favored Element's Profile - Eye of the Dragon's Way of the Elements, 2(T) off.
  if (actor && asSignature && favoredElement(actor, declared?.profile)) {
    cost = applySlot(slots, "signature.favoredKiCost", cost);
  }
  markSlot("signature.favoredKiCost", before, "Favored Element");

  if (actor && maneuver.attacking) {
    before = cost;
    cost = applySlot(slots, "attack.kiCost", cost);
    markSlot("attack.kiCost", before, "Attacking Maneuvers");
    before = cost;
    // And whatever applies to attacks of its Attack Type alone - the Magic Staff's, wielded.
    if (declared?.foundation) cost = applySlot(slots, `attack.kiCost.${declared.foundation}`, cost);
    markSlot(`attack.kiCost.${declared?.foundation}`, before, "Attacks of its Foundation");
    before = cost;
    // And whatever applies to its Profile alone - Profile Focus's 1(T) off.
    if (declared?.profile) cost = applySlot(slots, `profileKiCost.${declared.profile}`, cost);
    markSlot(`profileKiCost.${declared?.profile}`, before, "Its Profile's");
    before = cost;
    // And the Weapon it is made with - Efficient's "have their Ki Point Cost reduced by 2(T)".
    cost += Number(declared?.weapon?.kiCost) || 0;
    mark(declared?.weapon?.name ? `${declared.weapon.name}` : "Its Weapon", before);
    before = cost;
    // Giga Flare: "2(T) per Action spent through its effects", asked at declaration.
    cost += Number(declared?.kiSurcharge) || 0;
    mark("Added as it was declared", before);
    before = cost;
    // Elemental Blade's Multi-Profile, paid on the attack (the user's ruling) - less the Super
    // Profile it stood in for, where the Technique had one.
    cost += Number(declared?.multiProfileKi) || 0;
    mark("Elemental Blade's Multi-Profile", before);
    before = cost;
    // Karmic Assault's Super Profile, paid as any Super Profile is (the user's ruling).
    cost += Number(declared?.superProfileKi) || 0;
    mark("Its Super Profile, this use", before);
    before = cost;
    // Back Flip: "If this Attacking Maneuver has the Charging Assault Advantage ... the KP Cost of
    // this Maneuver is reduced by 1(T)" - a discount on the use, which may go under the Profile.
    const features = declared?.advantages ?? maneuver.advantages ?? [];
    if (features.includes("back-flip") && features.includes("charging-assault")) {
      cost -= kiCostTier(actor);
    }
    mark("Back Flip", before, "-1(T)");
    before = cost;
    // Overwhelming Assault: "Reduce the Ki Point Cost for that Attacking Maneuver by 4(T)" - held to the Minimum below.
    if (declared?.overwhelm?.ki) cost -= 4 * kiCostTier(actor);
    mark("Overwhelming Assault", before, "-4(T)");
    before = cost;
    // Its other Profiles' own discount (the user's, 2026-12-05): Blitz as Multi-Profile's second on a Signature Technique - "reduce the KP
    // Cost by 2(T)" - its effects applied though its Ki Point Cost is not. Held to the Minimum below, as Blitz's own is.
    const otherOff = otherProfilesDiscountPerTier(maneuver, declared);
    if (otherOff) cost -= otherOff * kiCostTier(actor);
    mark(otherProfilesOf(maneuver, declared).filter(id => PROFILES[id].signatureDiscountPerTier)
      .map(id => `${PROFILES[id].label} (its other Profile)`).join(", "), before, `-${otherOff}(T)`);
    before = cost;
    // Multi-Type Master: the one it handed over - 1(T) off for each of Multi-Type Attacker's stacks on its Foundation.
    if (declared?.foundation && (actor.getFlag?.("dbu-ttrpg", "multiTypeMasterNext") === roundNow())) {
      cost -= (Number(actor.getFlag?.("dbu-ttrpg", "multiType")?.[declared.foundation]) || 0) * kiCostTier(actor);
    }
    mark("Multi-Type Master", before);
    before = cost;

    // Minimum Ki Point Cost, applied last: the price is whatever everything did to it,
    // but never less than half what the Profile lists. Last because it is a floor under
    // the finished price and not one more term in it - putting it anywhere earlier lets
    // the next reduction walk straight through it.
    // Not Planet Burst's: its price is its Narrative Stamina, its Profile's none (villainous.mjs).
    if (maneuver.id !== "planet-burst") cost = Math.max(cost, minimumAttackKiCost(declared?.profile, actor));
    // The Minimum, and what changed it where something did (Perfect Ki Control's 2(T)).
    const floorBy = [...new Set((slots?.["attack.kiCost.minimum"]?.parts ?? []).map(part => part.source).filter(Boolean))].join(", ");
    if (tracing && (cost !== before)) trace.push({ label: `Minimum Ki Point Cost${floorBy ? ` (${floorBy})` : ""}`, value: cost - before, floor: cost });
    before = cost;
    // And what is taken off it past that floor (`attack.kiCost.uncapped` - a Custom Buff's "Ki Point Cost Attacks (no cap)"),
    // or put on it - never below nothing.
    if (Number(slots?.["attack.kiCost.uncapped"]?.add) || 0) cost = Math.max(0, applySlot(slots, "attack.kiCost.uncapped", cost));
    markSlot("attack.kiCost.uncapped", before, "Past the Minimum");
  }

  // A Unique Ability's: "If a Unique Ability's Ki Point Cost (before modifications) is 4(T) or higher, you
  // cannot reduce it below 1/2 of its Ki Point Cost."
  before = cost;
  if ((maneuver.tags ?? []).includes("uniqueAbility")) {
    const listed = baseKiCost(maneuver, actor);
    const tier = kiCostTier(actor);
    // An Advancement's change to it - Efficient Barrier's 2(T) off - still held to the floor below.
    cost += (Number(maneuver.kiCostPerTierChange) || 0) * Math.max(1, tier);
    // Unique Monstrosity (2): "Reduce the Ki Point Cost of the Unique Ability you chose for the first effect of Unique Monstrosity by
    // 2(T)" - the one it gave.
    const given = actor?.items?.get?.(actor.items.get?.(maneuver.itemId ?? "")?.flags?.["dbu-ttrpg"]?.grantedBy ?? "");
    if (given?.flags?.["dbu-ttrpg"]?.sourceId === "unique-monstrosity") cost -= 2 * Math.max(1, tier);
    cost += (Number(maneuver.kiCostPerBaseTierChange) || 0) * Math.max(1, actor?.system?.baseTierOfPower ?? 1);
    const floor = (listed >= 4 * Math.max(1, tier)) ? Math.ceil(listed / 2) : 0;
    mark("Its Advancements and grants", before);
    before = cost;
    cost = Math.max(cost, floor);
    if (tracing && (cost !== before)) trace.push({ label: "Half its listed cost at least", value: cost - before, heldUp: true });
  }
  before = cost;

  // The wager is Ki spent on the attack like any other, so it is paid here - which is
  // also what takes it out of Capacity. A Talent that cheapens Attacking Maneuvers
  // discounts the Maneuver, never the wager: the wager is what you chose to spend, and
  // the Minimum is a floor under the price rather than under what you choose to add.
  // Unless it is paid in Life, which is not Ki: Elemental (Dark) takes it out of the
  // Life Points instead, through `spendLifeWager`.
  // Straining Time Freeze: "Increase the Ki Point Cost of all Maneuvers during your Frozen Turn by 2(T)."
  if (actor?.getFlag?.("dbu-ttrpg", "frozenTurn")?.straining) cost += 2 * kiCostTier(actor);
  mark("Straining Time Freeze", before, "+2(T)");
  before = cost;
  // A Custom Buff's "Ki Point Cost Multiplier" (the user's): the cost once more for each - 1 the double, 2 the triple - of
  // every Maneuver, on the price as everything else left it. Never the wager chosen on top; never below nothing.
  const again = Number(slots?.["maneuvers.kiCost.times"]?.add) || 0;
  if (again) cost = Math.max(0, cost + Math.floor(Math.max(0, cost) * again));
  markSlot("maneuvers.kiCost.times", before, "Ki Point Cost Multiplier");
  before = cost;
  // Last Resort (2): "you do not have to pay the Ki Point Cost for that instance" - its cost, not the wager chosen on top.
  if (declared?.lastResort) cost = 0;
  // Spiritual Warrior (5): the Basic Attack's, the wager still paid.
  if (declared?.spiritualFree) cost = 0;
  mark(declared?.lastResort ? "Last Resort" : "Spiritual Warrior", before);
  before = cost;
  // What an effect has you spend on it - "you may spend 2(bT) Ki Points to..." - is no part of its Ki Point Cost: nothing lowers it, no Minimum takes it
  // in, and it is paid where the Cost is not (the owner's, 2026-12-27).
  cost = Math.max(0, cost) + (Number(declared?.kiSpent) || 0);
  mark("Ki Points spent on its effects", before);
  // A wager in Life or in Divine Ki is paid on its own (spendLifeWager), not with the cost - and Desperation's Life Points with it.
  return Math.max(0, cost) + ((declared?.wagerFromLife || declared?.wagerFromDivine) ? 0
    : Math.max(0, (declared?.kiWager ?? 0) - desperationLifeOf(declared)));
}

/**
 * Desperation (an Optional Rule, the owner's): the Life Points added to an attack's Ki Wager - counted in `kiWager`, so every effect reading
 * the wager reads all of it; taken out again where Ki or Divine Ki is paid (maneuverKiCost, spendLifeWager).
 */
export function desperationLifeOf(declared) {
  return Math.max(0, Math.floor(Number(declared?.desperationLife) || 0));
}

/** Whether Desperation was used this Combat Encounter - once per Combat Encounter; outside one, open. */
export function desperationUsed(actor) {
  return Boolean(game.combat?.id) && (actor?.getFlag?.("dbu-ttrpg", "desperationUsed") === game.combat.id);
}

/**
 * A Ki Point Cost's first parts, for its hover (maneuverKiCost `trace`): a Signature Technique's own by its parts (technique.mjs
 * techniqueKiSplit - "TP Cost", Efficiency...), anything else's own as written; its surcharge for the Profile; the Profile's listed cost,
 * and a Signature Technique's discount off it (Blitz's).
 */
function kiCostBaseParts(maneuver, declared, actor, forProfile, trace) {
  const tier = kiCostTier(actor);
  const own = baseKiCost(maneuver, actor);
  if (Array.isArray(maneuver.kiCostSplit) && maneuver.kiCostSplit.length) {
    let shown = 0;
    for (const part of maneuver.kiCostSplit) {
      trace.push({ label: part.label, written: part.written || `${part.perTier}(T)`, value: part.perTier * tier, ...(part.floor ? { heldUp: true } : {}) });
      shown += part.perTier * tier;
    }
    if (own !== shown) trace.push({ label: "Changed for this use", value: own - shown });
  }
  else if (own) trace.push({ label: maneuver.name ?? "Its own", written: kiCostWritten(maneuver), value: own });
  const surcharge = surchargeKiCost(maneuver, declared?.profile, actor);
  if (surcharge) trace.push({ label: `${maneuver.name} with ${PROFILES[declared.profile]?.label ?? "its Profile"}`, value: surcharge,
    written: `+${maneuver.profileSurcharge?.[declared.profile]}(T)` });
  if (!forProfile && !(declared?.profile && !maneuver.kiCostCoversProfile)) return;
  const profile = PROFILES[declared?.profile];
  if (!profile) return;
  const listed = profileListedKiCost(declared.profile, actor);
  if (listed) trace.push({ label: `${profile.label} Profile`, value: listed,
    written: (profile.kiCostPerTier ? `${profile.kiCostPerTier}(T)` : "") + (profile.kiCost ? `${profile.kiCostPerTier ? " + " : ""}${profile.kiCost}` : "") });
  if (forProfile !== listed) trace.push({ label: `${profile.label} on a Signature Technique`, value: forProfile - listed,
    ...(profile.signatureDiscountPerTier ? { written: `-${profile.signatureDiscountPerTier}(T)` } : {}) });
}

/**
 * A Maneuver's Ki Point Cost before any reductions - Spiritual Elite (2)'s: what makes it up and what raises it, at the character's Tier;
 * nothing that lowers it (an effect's, Efficiency, Blitz's own), nor what a minimum gives back of that. Its Ki Wager is none of it.
 */
export function unreducedKiCost(maneuver, declared, actor) {
  const trace = [];
  maneuverKiCost(maneuver, { ...(declared ?? {}), kiWager: 0, lastResort: false, spiritualFree: false }, actor, trace);
  return trace.reduce((sum, part) => sum + ((part.heldUp || (part.floor !== undefined)) ? 0 : Math.max(0, Number(part.value) || 0)), 0);
}

/** The Ki Point Cost's hover: its workings as a table (breakdown.mjs) - the cost alone, no Ki Wager. */
export function kiCostTip(maneuver, declared, actor) {
  const trace = [];
  const total = maneuverKiCost(maneuver, { ...(declared ?? {}), kiWager: 0 }, actor, trace);
  const lines = trace.map(part => (part.floor !== undefined) ? floorLine(true, part.floor, part.label) : partLine(part));
  return breakdownTable(lines, total);
}

/**
 * What changes the Ki Point Cost of a whole group of Maneuvers right now, for the chips beside the Maneuvers and Unique Abilities tabs' titles (the user's,
 * 2027-01-01): "All" wherever something changes every Maneuver; each other group only with something of its own, its number the whole of what it pays more or less,
 * "All" in it. What changes one Maneuver, Profile or Weapon alone stays on its row, whose cost has all of this in it already - these are only to be read.
 */
export function kiCostModifications(actor) {
  const slots = actor?.system?.effects?.slots ?? {};
  const own = (...keys) => keys.flatMap(key => {
    const slot = slots[key];
    if (!slot) return [];
    const named = (slot.parts ?? []).filter(part => Number.isFinite(Number(part.value)));
    const adds = named.filter(part => (part.op === "add") && Number(part.value)).map(part => ({ label: part.source, value: Number(part.value), written: part.written }));
    const rest = (Number(slot.add) || 0) - adds.reduce((sum, part) => sum + part.value, 0);
    const times = Number(slot.multiply ?? 1);
    return [...adds, ...(rest ? [{ label: "Other effects", value: rest }] : []),
      ...((times !== 1) ? [{ label: [...new Set(named.filter(part => part.op === "multiply").map(part => part.source))].join(", "), times }] : [])];
  });
  const again = Number(slots["maneuvers.kiCost.times"]?.add) || 0;
  const all = [...own("maneuvers.kiCost"),
    ...(actor?.getFlag?.("dbu-ttrpg", "frozenTurn")?.straining ? [{ label: "Straining Time Freeze", value: 2 * kiCostTier(actor), written: "+2(T)" }] : []),
    ...(again ? [{ label: [...new Set((slots["maneuvers.kiCost.times"].parts ?? []).map(part => part.source).filter(Boolean))].join(", ") || "Ki Point Cost Multiplier",
      times: 1 + again }] : [])];
  const chip = (label, mine, parts = [...all, ...mine]) => {
    if (!mine.length) return null;
    const add = Math.floor(parts.reduce((sum, part) => sum + (part.value ?? 0), 0));
    const times = Number(parts.reduce((by, part) => by * (part.times ?? 1), 1).toFixed(3));
    const value = [(add || (times === 1)) ? `${(add > 0) ? "+" : (add < 0) ? "\u2212" : ""}${Math.abs(add)}` : "", (times !== 1) ? `\u00d7${times}` : ""].filter(Boolean).join(" ");
    const lines = parts.map(part => (part.times === undefined) ? partLine(part)
      : { ...partLine({ label: part.label, value: 0, written: "" }), shown: `\u00d7${part.times}` });
    return { label, value, tone: ((add > 0) || (!add && (times > 1))) ? "more" : (add || (times !== 1)) ? "less" : "", tip: breakdownTable(lines, value.replace("\u2212", "-")) };
  };
  const attacking = own("attack.kiCost", "attack.kiCost.uncapped");
  const signature = own("signature.kiCost");
  const under = (label, mine, ...beneath) => chip(label, mine, [...all, ...beneath.flat(), ...mine]);
  const unique = own("unique.kiCost"), technical = own("unique.technical.kiCost"), magical = own("unique.magical.kiCost");
  const same = JSON.stringify(technical) === JSON.stringify(magical);
  return {
    maneuvers: [chip("All", all, all), chip("Attacking", attacking),
      ...FOUNDATION_KEYS.map(([key, label]) => under(label, own(`attack.kiCost.${key}`), attacking)),
      under("Signature", signature, attacking),
      ...FOUNDATION_KEYS.map(([key, label]) => under(`${label} Signature`, own(`signature.kiCost.${key}`), attacking, own(`attack.kiCost.${key}`), signature)),
      chip("God Maneuvers", own("godManeuvers.kiCost"))].filter(Boolean),
    unique: [chip("All", all, all), ...(same ? [chip("Unique Abilities", [...unique, ...technical])]
      : [chip("Technical", [...unique, ...technical]), chip("Magical", [...unique, ...magical])])].filter(Boolean)
  };
}
const FOUNDATION_KEYS = [["physical", "Physical"], ["energy", "Energy"], ["magic", "Magic"]];

/**
 * What may be made where an effect has them use the Power Up, beside it: a Maneuver "considered the Power Up Maneuver for any effects"
 * (`asPowerUp` - Divine Flame), open to them, with a use left and its Cost held (the owner's, 2026-12-25).
 */
export function standInsForPowerUp(actor) {
  return allManeuvers().filter(each => each.asPowerUp && !whyNotSpecial(actor, each) && (maneuverUsesLeft(actor, each) > 0)
    && (!each.godManeuver || ((Number(actor?.system?.divineKi?.value) || 0) >= maneuverKiCost(each, null, actor))));
}

/**
 * How many uses of a limited Maneuver a character has left. A Maneuver with no limit
 * is always available, so it reports Infinity rather than a number to compare.
 */
export function maneuverUsesLeft(actor, maneuver) {
  if (!maneuver.usageLimit) return Infinity;
  // Mimicry Program (3): "You may use the Copy Being Unique Ability any number of times per Combat Encounter".
  if ((actor?.system?.effects?.slots?.["mimicry.copyAny"] === true)
    && (actor.items?.get?.(maneuver.itemId ?? "")?.system?.unique?.libraryId === "copy-being")) return Infinity;
  // Nice Shooting (4): "You may use the Signature Technique Maneuver any number of times per Combat Round" - the Maneuver; each Technique's
  // own limit still holds.
  if ((maneuver.id === "signature-technique") && (actor?.system?.effects?.slots?.["niceShooting.unlimited"] === true)) return Infinity;

  const spent = (actor.system.usedManeuvers ?? []).filter(entry => usedIs(entry, maneuver)).length
    // And a Master's or a Minion's of theirs, where the Minion Rules share the limit.
    + minionFamily(actor).filter(partner => sharesLimit(actor, partner, maneuver))
      .reduce((sum, partner) => sum + partnerSpent(actor, partner, maneuver), 0);
  // And what an effect adds to it - Energizing Training's Surge "an additional time".
  const more = Math.max(0, applySlot(actor.system.effects?.slots, `${maneuver.id}.uses`, 0));
  let left = Math.max(0, maneuver.usageLimit.amount + more - spent);
  // One that only makes another (header makes) - "use the Power Up Maneuver as an Instant Maneuver": none of that one's uses left, none
  // of this one's, so nothing is paid for it.
  const made = maneuver.makes ?? getManeuver(maneuver.id)?.makes;
  if (made && (made !== maneuver.id) && getManeuver(made)) {
    left = Math.min(left, maneuverUsesLeft(actor, getManeuver(made)) || (((made === "power-up") && standInsForPowerUp(actor).length) ? 1 : 0));
  }
  // A second limit over the first - Divine Movement's "[1/Round, 3/Encounter]" - counted on its own.
  return maneuver.encounterLimit
    ? Math.min(left, effectUsesLeft(actor, maneuver, "encounter", { amount: maneuver.encounterLimit }))
    : left;
}

/**
 * Whether a recorded use is a use of this Maneuver.
 *
 * A use is written with the period it is counted against - `round:energy-cancel` - so
 * that a new Combat Round can clear the ones it owns and leave the per-Encounter ones
 * alone. A bare id is a use recorded before that was true, and still counts: a Maneuver
 * has one limit, so there is never more than one form of its own entry in the list.
 */
function usedIs(entry, maneuver) {
  return (entry === maneuver.id) || (entry === `${maneuver.usageLimit.per}:${maneuver.id}`);
}

/**
 * Record one use of a limited Maneuver.
 *
 * Written with its period, because that is what tells a new Round which uses it hands
 * back. Without it every use looked alike, the Round could not tell them apart, and a
 * Maneuver limited to once per Round was in practice once per Encounter.
 */
/**
 * Reserved Tail (4): "If you use the Tail Attack Maneuver, you may spend all of your stacks of Reserved Force to increase the
 * Strike Roll by 1(T) and increase the Wound Roll by x(T), where x is equal to the number of Reserved Force stacks spent on this
 * Attacking Maneuver." Asked as it is declared, once a Round.
 */
export async function askReservedTail(actor, maneuver, declared) {
  if (!declared || (maneuver?.id !== "tail-attack") || (actor?.system?.effects?.slots?.["reservedTail.spend"] !== true)) return declared;
  const stacks = Number(actor.system.resources?.reservedforce?.stacks) || 0;
  if (!stacks || (actor.getFlag?.("dbu-ttrpg", "reservedTailRound") === roundNow())) return declared;
  const tier = Math.max(1, Number(actor.system.tierOfPower) || 1);
  const yes = await declareQuestion(actor, declared, { key: "reservedTail", slot: "reservedTail.spend", title: `${actor.name} - Reserved Tail`,
    tip: "Once a Round: every stack spent", text: `${stacks} Reserved Force: Strike +1(T), Wound +${stacks}(T)?` });
  if (!yes) return declared;
  await actor.setFlag("dbu-ttrpg", "reservedTailRound", roundNow());
  const { setResource } = await import("./chat.mjs");
  await setResource(actor, "reservedforce", 0);
  return { ...declared,
    strikeExtra: [...(declared.strikeExtra ?? []), { label: "Reserved Tail", written: "+1(T)", value: tier }],
    woundExtra: [...(declared.woundExtra ?? []), { label: `Reserved Tail (${stacks})`, written: `+${stacks}(T)`, value: stacks * tier }] };
}

/**
 * Angelic Technique (2): "If you use the Basic Attack Maneuver while in the Healthy Health Threshold, you may apply an Advantage
 * with a TP Cost of 10 or less to that Attacking Maneuver." Asked as it is declared, once a Round - carried on the attack as a
 * Technique's would be (chat.mjs postAttack, `borrowed`).
 */
export async function askAngelicAdvantage(actor, maneuver, declared) {
  if (!declared || !throughBasicAttack(maneuver) || (actor?.system?.effects?.slots?.["angelic.advantage"] !== true)) return declared;
  if (effectThreshold(actor) !== "healthy") return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "angelicAdvantageRound") === round) return declared;
  const { featureOpen } = await import("./technique.mjs");
  const choices = traitsOfKind("signature", "advantages").filter(each => (Number(each.tpCost) || 0) && (Number(each.tpCost) <= 10) && featureOpen(each, actor))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!choices.length) return declared;
  const picked = await declareQuestion(actor, declared, { key: "angelicAdvantage", slot: "angelic.advantage", kind: "choice", none: "none",
    title: `${actor.name}: Angelic Technique - an Advantage (10 TP or less)`, tip: "Once a Round.",
    options: [{ value: "none", label: "None" }, ...choices.map(each => ({ value: each.id, label: `${each.name} (${each.tpCost} TP)` }))] });
  if (!picked || (picked === "none")) return declared;
  await actor.setFlag("dbu-ttrpg", "angelicAdvantageRound", round);
  return { ...declared, angelicAdvantage: picked };
}

/**
 * Masterful Integration (1): "When making an Attacking Maneuver, you may destroy an Integrated Item to apply an Energy Charge to that
 * Attacking Maneuver." Asked as it is declared, once a Round: which - a Weapon broken, Apparel broken, an Accessory gone - and then
 * (2), (3) on what was destroyed.
 */
export async function askMasterfulCharge(actor, declared) {
  if (!declared || (actor?.system?.effects?.slots?.["masterful.charge"] !== true)) return declared;
  const round = `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
  if (actor.getFlag?.("dbu-ttrpg", "masterfulRound") === round) return declared;
  const { isIntegrated, integratedKind } = await import("./integrated.mjs");
  const items = Array.from(actor.items ?? []).filter(item => isIntegrated(item) && !item.system?.crafted?.destroyed);
  if (!items.length) return declared;
  const picked = await declareQuestion(actor, declared, { key: "masterful", slot: "masterful.charge", kind: "choice", none: "none",
    title: `${actor.name}: Masterful Integration - an Energy Charge`, tip: "Once a Round.",
    options: [...items.map(item => ({ value: item.id, label: `Destroy ${item.name}` })), { value: "none", label: "No" }] });
  const item = items.find(each => each.id === picked);
  if (!item) return declared;
  // The window's preview: the Charge shown, nothing destroyed - the Item is a document of its own, past what the rehearsal holds back.
  if (declared.dry) return { ...declared, integrationCharge: true };
  await actor.setFlag("dbu-ttrpg", "masterfulRound", round);
  await destroyIntegrated(actor, item);
  if (["weapon", "apparel"].includes(integratedKind(item))) await masterfulMove(actor, item);
  return { ...declared, integrationCharge: true };
}

/** An Integrated Item destroyed: a Weapon broken, Apparel broken (Break Value 0), each off; an Accessory, having no broken, gone. */
export async function destroyIntegrated(actor, item) {
  const { brokenChanges } = await import("./gear.mjs");
  const kind = item.system?.crafted?.kind;
  if (kind === "apparel") return item.update({ ...brokenChanges(item, getTrait), "system.equipped": false, "system.layer": "" });
  if (kind === "weapon") return item.update({ "system.crafted.destroyed": true, "system.equipped": false });
  return item.delete();
}

/**
 * Masterful Integration (2), (3): "When you destroy an Integrated Apparel (Weapon) through your own effects, you may apply one of its
 * Apparel (Weapon) Qualities to another applicable Apparel (Weapon) you have Integrated." Asked, once an Encounter each: which
 * Quality, onto which - over its Slots warned, as any Quality is.
 */
export async function masterfulMove(actor, destroyed) {
  const kind = destroyed?.system?.crafted?.kind;
  if (!["apparel", "weapon"].includes(kind) || (actor?.system?.effects?.slots?.[`masterful.${kind}`] !== true)) return;
  const encounter = game.combat?.id ?? "none";
  const flag = `masterful${kind[0].toUpperCase()}${kind.slice(1)}Encounter`;
  if (actor.getFlag?.("dbu-ttrpg", flag) === encounter) return;
  const { isIntegrated } = await import("./integrated.mjs");
  const qualities = (destroyed.system.crafted.qualities ?? []).filter(entry => entry?.id);
  const others = Array.from(actor.items ?? []).filter(item => (item.id !== destroyed.id) && isIntegrated(item)
    && (item.system?.crafted?.kind === kind) && !item.system.crafted.destroyed);
  if (!qualities.length || !others.length) return;
  const { askPlayerChoice } = await import("./chat.mjs");
  const at = await askPlayerChoice(actor, `${actor.name}: Masterful Integration - ${destroyed.name}'s Quality`,
    [...qualities.map((entry, index) => ({ value: String(index), label: entry.name || getTrait(entry.id)?.name || entry.id })),
      { value: "none", label: "None" }]);
  const quality = qualities[Number(at)];
  if (!quality || (at === "none")) return;
  const ontoId = (others.length === 1) ? others[0].id : await askPlayerChoice(actor, `${actor.name}: Masterful Integration - onto which`,
    others.map(item => ({ value: item.id, label: item.name })));
  const onto = others.find(item => item.id === ontoId);
  if (!onto) return;
  await actor.setFlag("dbu-ttrpg", flag, encounter);
  const { composeEffects } = await import("./gear.mjs");
  const crafted = { ...onto.system.crafted, qualities: [...(onto.system.crafted.qualities ?? []), { ...quality }] };
  crafted.effects = composeEffects(crafted, onto.system.crafted.effects ?? "", { getTrait });
  await onto.update({ "system.crafted.qualities": crafted.qualities, "system.crafted.effects": crafted.effects });
  ui.notifications.info(`${onto.name}: ${quality.name || getTrait(quality.id)?.name || quality.id} (Masterful Integration).`);
}

/**
 * Ferocious Fighter (4): "[1/Encounter] While in the Feral State, you may use the Signature Technique Maneuver, ignoring the 1st
 * effect of the Wild level of the Feral State." A Signature Technique refused only for that: asked, once an Encounter - its mark
 * held for that Maneuver (states/feral.dbu), taken off as it is concluded (chat.mjs reservedEnds).
 */
export async function askFerocious(actor, maneuver, preset = undefined) {
  const slots = actor?.system?.effects?.slots ?? {};
  // Another effect's the same (`feral.signatureOnce`), its own once an Encounter: whichever is had and not used yet.
  const encounter = game.combat?.id ?? "none";
  const through = [{ flag: "ferociousEncounter", slot: "ferocious.signature", name: "Ferocious Fighter" },
    { flag: "feralSignatureEncounter", slot: "feral.signatureOnce", name: "Signature Technique" }]
    .find(each => (slots[each.slot] === true) && (actor.getFlag?.("dbu-ttrpg", each.flag) !== encounter));
  if (!(maneuver?.tags ?? []).includes("signature") || !through
    || !((Number(actor.system?.states?.feral) || 0) > 0) || (slots.signatureTechniques !== false)) return false;
  // Made from its Declaration card: as it was answered there, not asked again (use-maneuver.mjs useManeuver `make.ferocious`).
  if (preset === false) return false;
  const yes = (preset === true) || await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"],
    window: { title: `${actor.name} - ${through.name}` },
    content: '<p data-tooltip="Once an Encounter: Wild\'s first effect ignored for this Maneuver">Use it, Feral?</p>', rejectClose: false });
  if (!yes) return false;
  await actor.setFlag("dbu-ttrpg", through.flag, encounter);
  const { setCondition } = await import("./conditions.mjs");
  await setCondition(actor, "ferocious-mark", 1);
  await actor.setFlag("dbu-ttrpg", "ferociousThrough", through.flag);
  return through.flag;
}

/** Ferocious Fighter (4) asked, and the Signature Technique not used after all - or called off (chat.mjs cancelByInstantaneousControl): its mark off, its once an Encounter back. */
export async function ferociousUndo(actor, flag = "ferociousEncounter") {
  const { setCondition } = await import("./conditions.mjs");
  await setCondition(actor, "ferocious-mark", 0);
  await actor.unsetFlag("dbu-ttrpg", (typeof flag === "string") ? flag : "ferociousEncounter");
}

/** This Combat Round's, for what reads whether one was had in it. */
function roundNow() {
  return `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`;
}

/** The Energy Charge Maneuver used this Combat Round - Energy Core's "If you've already used ... once". */
export async function noteEnergyCharge(actor) {
  if (actor?.getFlag?.("dbu-ttrpg", "energyChargeRound") !== roundNow()) await actor?.setFlag?.("dbu-ttrpg", "energyChargeRound", roundNow());
  // Declared, as any Maneuver is - its own way past the rest of the use flow, which said so to nobody: what answers the
  // Energy Charge Maneuver being used is offered and fired here (Overwhelming Assault's stack of Overwhelm, the user's
  // report). Every door to it - in sequence, out of it, Cyclone's - comes through here.
  // Sign of Mastery (5): how many this turn, yours, with the Favored Technique declared - read as it ends (chat.mjs favoredTurnEnd).
  if (actor?.system?.effects?.slots?.["favoredTechnique.afterCharges"] === true) {
    const { isTheirTurnNow } = await import("./durations.mjs");
    const { countsAsFavored } = await import("./favored.mjs");
    if (isTheirTurnNow(actor) && countsAsFavored(actor, actor.system.charging?.maneuverId ?? "")) {
      const held = actor.getFlag?.("dbu-ttrpg", "favoredCharges");
      const combat = game.combat?.id ?? "none";
      await actor.setFlag("dbu-ttrpg", "favoredCharges", { combat, n: ((held?.combat === combat) ? (Number(held.n) || 0) : 0) + 1 });
    }
  }
  const maneuver = { id: "energy-charge", name: "Energy Charge", tags: [] };
  const { answerDeclare } = await import("./chat.mjs");
  await answerDeclare(actor, { maneuver, targets: [] });
  const { fireMoment } = await import("./effects/moments-runtime.mjs");
  await fireMoment(actor, "declare-maneuver", { maneuver, targets: [] }, { quiet: true });
  await primeCriticalPoint(actor);
}

/**
 * Critical Point (2): "If you use the Energy Charge Maneuver, you may spend 3(bT) Ki Points. If you do and use the declared
 * Attacking Maneuver for that use of the Energy Charge Maneuver during this Combat Round, increase the Strike and Wound
 * Rolls of that Attacking Maneuver by 2(T)." Asked, once a Round; paid, the Round marked - read as the declared one is
 * thrown (use-maneuver.mjs).
 */
async function primeCriticalPoint(actor) {
  if ((actor?.system?.effects?.slots?.["charge.criticalPoint"] !== true)
    || (actor.getFlag?.("dbu-ttrpg", "criticalPointRound") === roundNow())) return;
  const ki = 3 * Math.max(1, Number(actor.system.baseTierOfPower) || 1);
  if ((Number(actor.system.ki?.value) || 0) < ki) return;
  const yes = await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"],
    window: { title: `${actor.name} - Critical Point` },
    content: `<p>${ki} Ki Points: 2(T) on the declared Attacking Maneuver's Strike and Wound Rolls this Combat Round?</p>`,
    rejectClose: false });
  if (!yes || !await spendManeuverCost(actor, { name: "Critical Point" }, ki)) return;
  await actor.setFlag("dbu-ttrpg", "criticalPointRound", roundNow());
}

export async function recordManeuverUse(actor, maneuver) {
  await countEncounterUse(actor, maneuver);
  const { entries, flags } = maneuverUseRecord(maneuver);
  if (!entries.length && foundry.utils.isEmpty(flags)) return;
  await actor.update({ ...flags, "system.usedManeuvers": [...actor.system.usedManeuvers, ...entries] });
}

/** Whether a Unique Ability goes without its Ki Point Cost, itself named (`unique.freeOf.<id>`): asked, once a Combat Encounter. */
async function freeUnique(actor, maneuver, cost) {
  const id = uniqueLibraryOf(actor, maneuver);
  const now = game.combat?.id ?? "none";
  if (!id || (actor.system?.effects?.slots?.[`unique.freeOf.${id}`] !== true) || (actor.getFlag?.("dbu-ttrpg", `freeUnique-${id}`) === now)) return false;
  const { askPlayerChoice } = await import("./chat.mjs");
  if ((await askPlayerChoice(actor, `${actor.name}: ${maneuver.name}`, [{ value: "free", label: `Without its Ki Point Cost, ${cost} (1/Encounter)` },
    { value: "pay", label: `Pay ${cost} Ki Points` }])) !== "free") return false;
  await actor.update({ [`flags.dbu-ttrpg.freeUnique-${id}`]: now });
  return true;
}

/** Whether a Unique Ability goes without its Ki Point Cost for a word in its name (`unique.freeNamed.time`): asked, once a Combat Encounter. */
async function freeNamedUnique(actor, maneuver, cost) {
  const slots = actor.system?.effects?.slots ?? {};
  const named = Object.keys(slots).filter(key => key.startsWith("unique.freeNamed.") && (slots[key] === true))
    .map(key => key.slice("unique.freeNamed.".length)).find(word => new RegExp(`\\b${word}\\b`, "i").test(String(maneuver.name ?? "")));
  const now = game.combat?.id ?? "none";
  if (!named || (actor.getFlag?.("dbu-ttrpg", "freeNamedUnique") === now)) return false;
  const { askPlayerChoice } = await import("./chat.mjs");
  if ((await askPlayerChoice(actor, `${actor.name}: ${maneuver.name}`, [{ value: "free", label: `Without its Ki Point Cost, ${cost} (1/Encounter)` },
    { value: "pay", label: `Pay ${cost} Ki Points` }])) !== "free") return false;
  await actor.update({ "flags.dbu-ttrpg.freeNamedUnique": now });
  return true;
}

/**
 * How many times a Maneuver whose file asks for it (`countsUses: true`) has been used this Combat Encounter - what `usedTimesThisEncounter`
 * reads: apart from the limits, which only a Maneuver with one counts. Then what answers it (`uses-counted`).
 */
async function countEncounterUse(actor, maneuver) {
  const id = uniqueLibraryOf(actor, maneuver) || maneuver?.id || "";
  if ((getTrait(id)?.countsUses !== true) || !game.combat?.started) return;
  const held = actor.getFlag?.("dbu-ttrpg", "encounterUses");
  const uses = (held?.combat === game.combat.id) ? { ...(held.uses ?? {}) } : {};
  uses[id] = (Number(uses[id]) || 0) + 1;
  await actor.update({ "flags.dbu-ttrpg.encounterUses": { combat: game.combat.id, uses } });
  const { fireMoment } = await import("./effects/moments-runtime.mjs");
  await fireMoment(actor, "uses-counted", { maneuver });
}

/**
 * What one use of a Maneuver writes (recordManeuverUse): its /Round and /Encounter entries and the flags it leaves - apart from writing
 * them, so an attack's can wait on its card till its Strike and defences are rolled (use-maneuver.mjs `pendingUse`).
 */
export function maneuverUseRecord(maneuver) {
  if (!maneuver?.usageLimit && !maneuver?.kiCostGrowsPerBaseTier) return { entries: [], flags: {} };
  return {
    entries: [...(maneuver.usageLimit ? [`${maneuver.usageLimit.per}:${maneuver.id}`] : []),
      ...(maneuver.encounterLimit ? [`encounter:${maneuver.id}.encounter`] : []),
      // Each use this Encounter, for a cost that grows with them (baseKiCost).
      ...(maneuver.kiCostGrowsPerBaseTier ? [`encounter:${maneuver.id}.grown`] : [])],
    // Reserved Tail (1): the Round of a Tail Attack, for the end of that Round.
    flags: (maneuver.id === "tail-attack") ? { "flags.dbu-ttrpg.tailAttackRound": roundNow() } : {}
  };
}

/**
 * How many times one effect *inside* a Maneuver can still be used.
 *
 * A second limit under the first: Dirty Trick is 1/Round and its third effect is "once per
 * Combat Encounter". Counted against its own name - `encounter:dirty-trick.tragedy` - so
 * neither limit can spend the other, and so `usedIs` goes on matching only the Maneuver's.
 *
 * The period is part of the entry, which is what tells a new Combat Round that this is not
 * one of the uses it hands back.
 */
export function effectUsesLeft(actor, maneuver, effect, { per = "encounter", amount = 1 } = {}) {
  const entry = `${per}:${maneuver.id}.${effect}`;
  const spent = (actor.system.usedManeuvers ?? []).filter(used => used === entry).length;
  return Math.max(0, amount - spent);
}

/** Record one use of an effect with a limit of its own. */
export async function recordEffectUse(actor, maneuver, effect, { per = "encounter" } = {}) {
  const entry = `${per}:${maneuver.id}.${effect}`;
  await actor.update({ "system.usedManeuvers": [...actor.system.usedManeuvers, entry] });
}

/** "[1/Encounter]", as the rules write it in a Maneuver's name. */
export function usageLimitLabel(maneuver) {
  if (!maneuver.usageLimit) return "";
  const { amount, per } = maneuver.usageLimit;
  return `${amount}/${per.charAt(0).toUpperCase()}${per.slice(1)}`
    + (maneuver.encounterLimit ? `, ${maneuver.encounterLimit}/Encounter` : "");
}


/** Loaded maneuver definitions, keyed by id. Populated by loadManeuvers(). */
const maneuvers = new Map();

/** Every loaded Maneuver, in the order the file lists them. */
export function allManeuvers() {
  return [...maneuvers.values()];
}

/** A Maneuver definition, or undefined if the id is unknown. */
export function getManeuver(id) {
  return maneuvers.get(id);
}

/**
 * Load the Maneuver list. Unlike races, these live in a single file: a Maneuver is
 * a rule rather than something a group is expected to extend piecemeal.
 */
/** "1/encounter" as the shape the rest of the system reads. */
function parseLimit(text) {
  const match = String(text ?? "").match(/^(\d+)\s*\/\s*(round|encounter)$/i);
  return match ? { amount: Number(match[1]), per: match[2].toLowerCase() } : null;
}

/** A Maneuver file's `foundation:` beside its `profile:` - that Profile held to that Foundation (`profileFoundation`). */
function heldToFoundation({ profile: fixed, foundation }) {
  return (foundation && fixed && (fixed !== "any")) ? { profileFoundation: { [fixed]: String(foundation) } } : {};
}

export async function loadManeuvers() {
  maneuvers.clear();

  // Read from the files under traits/maneuvers/, the same place a homebrew Maneuver
  // goes. The registry is still keyed by id, because several rules name a Maneuver
  // rather than owning one - Cross Counter grants "basic-attack", and the cost of a
  // Defend option is asked for without anyone holding the Maneuver.
  const definitions = traitsOfKind("maneuvers").map(trait => ({
    ...trait,
    // A Foundation named beside its Profile - the Bite Attack's "Simple Profile and Physical Foundation": that Profile held to it.
    ...heldToFoundation(trait),
    actionCost: trait.actionCost ?? 1,
    actionCostMax: trait.actionCostMax ?? 0,
    actionCostOpen: Boolean(trait.actionCostOpen),
    kiCost: trait.kiCost ?? 0,
    attacking: Boolean(trait.attacking),
    requiresTarget: Boolean(trait.requiresTarget),
    defend: Boolean(trait.defend),
    intervene: Boolean(trait.intervene),
    united: Boolean(trait.united),
    duel: Boolean(trait.duel),
    duelEscape: Boolean(trait.duelEscape),
    exploit: Boolean(trait.exploit),
    empower: Boolean(trait.empower),
    dance: Boolean(trait.dance),
    spendsAllActions: Boolean(trait.spendsAllActions),
    noAttackThisRound: Boolean(trait.noAttackThisRound),
    grapple: Boolean(trait.grapple),
    launch: Boolean(trait.launch),
    choke: Boolean(trait.choke),
    suplex: Boolean(trait.suplex),
    movement: Boolean(trait.movement),
    pin: Boolean(trait.pin),
    // `asPowerUp`: "considered the Power Up Maneuver for any effects" (Divine Flame) - what answers a Power Up answers it, its stack of
    // Power dropped first too (the owner's, 2026-12-19: "everyone plays it so").
    powerUp: Boolean(trait.powerUp || trait.asPowerUp),
    asPowerUp: Boolean(trait.asPowerUp),
    signatureTechnique: Boolean(trait.signatureTechnique),
    thrust: Boolean(trait.thrust),
    blockade: Boolean(trait.blockade),
    suddenStop: Boolean(trait.suddenStop),
    reflect: Boolean(trait.reflect),
    // A list, however the header wrote it: `coerce` splits on commas and leaves a lone
    // value a string, and a Modifier that names one Maneuver is the ordinary case.
    baseManeuver: [].concat(trait.baseManeuver ?? []),
    baseForbids: [].concat(trait.baseForbids ?? []),
    damageCategoryShift: trait.damageCategoryShift ?? 0,
    strikePerTier: trait.strikePerTier ?? 0,
    woundPerTier: trait.woundPerTier ?? 0,
    asks: trait.asks ?? "",
    targetsApparel: Boolean(trait.targetsApparel),
    delays: Boolean(trait.delays),
    special: Boolean(trait.special),
    analysis: Boolean(trait.analysis),
    intuit: Boolean(trait.intuit),
    powerDrain: Boolean(trait.powerDrain),
    sense: Boolean(trait.sense),
    terrify: Boolean(trait.terrify),
    transfiguration: Boolean(trait.transfiguration),
    treatment: Boolean(trait.treatment),
    repair: Boolean(trait.repair),
    tailAttack: Boolean(trait.tailAttack),
    kiCostCoversProfile: Boolean(trait.kiCostCoversProfile),
    // The library's copy is nobody's, so it holds no variant: the choice belongs to a
    // character's own Item. Its Profiles are derived from that all the same, so the
    // library's copy offers the Simple Profile and the sheet prices it correctly.
    tailVariant: "",
    ...(trait.tailAttack ? tailProfiles("") : {}),
    outsideDiminishing: Boolean(trait.outsideDiminishing),
    dirtyTrick: Boolean(trait.dirtyTrick),
    feint: Boolean(trait.feint),
    holdingBack: Boolean(trait.holdingBack),
    insult: Boolean(trait.insult),
    internalAttack: Boolean(trait.internalAttack),
    togglesState: trait.togglesState ?? "",
    fromTrait: trait.fromTrait ?? "",
    fromEffect: Number(trait.fromEffect) || 0,
    surgeKind: trait.surgeKind ?? "",
    adversaryActionCost: Number(trait.adversaryActionCost) || 0,
    makes: String(trait.makes ?? "").trim(),
    magicTrick: Boolean(trait.magicTrick),
    exploitOnLoss: Boolean(trait.exploitOnLoss),
    gainsDestructiveArea: Boolean(trait.gainsDestructiveArea),
    clashDefenderSaves: [].concat(trait.clashDefenderSaves ?? []),
    // A list however the header wrote it, like `clashDefenderSkills`: one Saving Throw
    // named is a string and two are a list.
    clashSaves: [].concat(trait.clashSaves ?? []),
    moveSkill: trait.moveSkill ?? "",
    movePerRank: trait.movePerRank ?? 0,
    says: trait.says ?? "",
    // A list however the header wrote it, like `baseManeuver` above: one Skill named is a
    // string and two are a list, and "(Bluff vs Intuition/Perception)" is the only entry
    // so far that writes two.
    clashDefenderSkills: [].concat(trait.clashDefenderSkills ?? []),
    kiCostPerTier: trait.kiCostPerTier ?? 0,
    // "Each time you use this effect after the first, increase the Ki Point Cost by 2(bT) for the remainder of the Combat
    // Encounter" - Namekian Biology's third effect.
    kiCostGrowsPerBaseTier: Number(trait.kiCostGrowsPerBaseTier) || 0,
    // `coerce` splits a header on commas and leaves a single value a string, so
    // `tags: signature` arrived as the word rather than a list of one and every reader
    // asking `tags.includes(...)` saw the letters instead. No file had ever written a
    // tag, which is why it went unnoticed - and the first one that needs to is this
    // Maneuver, since the rule that forbids Signature Techniques reads exactly that tag.
    tags: [].concat(trait.tags ?? []),
    // Kept as written: "All adjacent Opponents" is a range the table reads, not one the
    // system measures. It had been sitting in a Maneuver file since Energy Charge was
    // written and nothing had ever carried it this far.
    //
    // Joined rather than taken as it comes, because `coerce` splits a header value on
    // commas - and the first Exploitable line with a comma in it arrived as two strings,
    // which is a sentence that has stopped being one. A file should write this folded; the
    // join is what keeps a file that does not from breaking something three modules away.
    exploitable: [].concat(trait.exploitable ?? []).join(", "),
    surge: Boolean(trait.surge),
    charge: Boolean(trait.charge),
    cancelCharge: Boolean(trait.cancelCharge),
    noEffort: Boolean(trait.noEffort),
    throws: Boolean(trait.throws),
    // Joined back, since `coerce` splits a header on commas and every entry here is one.
    efforts: [].concat(trait.efforts ?? []).map(String).filter(Boolean),
    usageLimit: parseLimit(trait.usageLimit),
    // An Optional Rule's (optional-rules.mjs): every character has it, listed only while that rule is in play - Burst of Power's Stamina.
    optionalRule: String(trait.optionalRule ?? "").trim(),
    // The least Power Threshold that has access to it - Dimension Shatter's (whyNotSpecial) - and what a Modifier says on its Base Maneuver's card.
    powerThreshold: Number(trait.powerThreshold) || 0,
    cardNote: [].concat(trait.cardNote ?? []).join(", ").trim(),
    // Both halves of the Clash. The second was written into the Item and not into this,
    // so the library's own copy of a Maneuver disagreed with the copy a character holds -
    // which nothing read yet, and would have.
    clash: trait.clashSkill
      ? {
          skill: trait.clashSkill,
          defenderSkills: [].concat(trait.clashDefenderSkills ?? [])
        }
      : null
  }));

  for (const maneuver of definitions) {
    if (!maneuver?.id || !maneuver?.name) {
      console.warn("DBU TTRPG | A maneuver is missing an id or a name; skipping.", maneuver);
      continue;
    }
    if (!MANEUVER_TYPES[maneuver.type]) {
      console.warn(`DBU TTRPG | Maneuver "${maneuver.id}" has an unknown type "${maneuver.type}"; skipping.`);
      continue;
    }
    if (maneuver.profile && (maneuver.profile !== "any") && !PROFILES[maneuver.profile]) {
      console.warn(`DBU TTRPG | Maneuver "${maneuver.id}" has an unknown profile "${maneuver.profile}"; skipping.`);
      continue;
    }
    if (maneuvers.has(maneuver.id)) {
      console.warn(`DBU TTRPG | Maneuver id "${maneuver.id}" is defined more than once; keeping the first.`);
      continue;
    }
    maneuvers.set(maneuver.id, maneuver);
  }

  console.log(`DBU TTRPG | Loaded ${maneuvers.size} maneuver(s)`);
}
