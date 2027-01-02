/**
 * Every value an effect is allowed to change.
 *
 * The list is closed on purpose. A Slot exists only because some line of the pipeline
 * reads it, so a name that is not here is an authoring error rather than an effect
 * that quietly does nothing - which is exactly the bug the old string `key` had.
 *
 * Each Slot declares the phase it is resolved in. The phases exist because amounts are
 * written in (T) and (bT), and those are themselves derived: a Slot resolved before the
 * Tier of Power is known may only use (bT), which follows from Power Level alone. The
 * compiler checks that, so an amount can never read a value that is not settled yet.
 */

/** When a Slot is resolved, relative to the character's derived data pass. */
import { SENSES } from "../senses.mjs";

export const PHASES = Object.freeze({
  /** Before the Tiers are known. Amounts may use (bT) but never (T). */
  TIER: "tier",
  /**
   * The Attribute Modifiers, ahead of the bulk so that what reads one there - Powerful Physique's "1/4 of your Force
   * Modifier", Spinning's Agility Modifier - reads it finished. Conditions may read Scores and the Tiers.
   */
  MODS: "mods",
  /** The bulk of the pipeline. Everything is available. */
  CORE: "core",
  /** After Might, Wound and the Thresholds are settled. */
  LATE: "late",
  /** Not derived at all: collected at a Moment during an exchange. */
  REACTIVE: "reactive",
  /**
   * Before anything else: what lowers the Weather Tier a character feels - the Brace
   * Maneuver's. Worked out ahead of the rest because a Weather felt at 0 is one whose effects
   * are not gathered at all. Conditions may read Scores and Skill Ranks; nothing derived.
   */
  WEATHER: "weather",
  /**
   * Not the character's at all: what a built Item's own script says about the piece itself -
   * its Break Value, its Hardness, what it lets its wearer ignore. Worked out on the piece,
   * from its Effects alone, and never folded into anyone's numbers.
   */
  PIECE: "piece",
  /**
   * Not the character's either: what a Weapon's own script says about an attack made with it -
   * "All Attacking Maneuvers made with this Weapon ..." - worked out on the Weapon, for that
   * attack, when it is declared, and never folded into anyone's numbers. What a Weapon does
   * while it is merely wielded - the Magic Staff's Use Magic, Warding's Damage Reduction - is
   * written against the character's own Slots, as any worn Item's is.
   */
  WEAPON: "weapon"
});

/** What kind of value a Slot holds, which decides how contributions combine. */
export const KINDS = Object.freeze({
  NUMBER: "number",
  /** A dice formula, e.g. "2d10". Contributions are appended, never summed. */
  DICE: "dice",
  /** True or false. Only `set`, `allow` and `forbid` make sense. */
  FLAG: "flag"
});

const N = KINDS.NUMBER;
const D = KINDS.DICE;
const F = KINDS.FLAG;

/** Operations a numeric Slot normally accepts. */
const NUMERIC = ["add", "multiply", "set", "min", "max"];

/**
 * The Slot table.
 *
 * `fanOut` names other Slots a contribution also lands on: writing to `combatRolls`
 * contributes to Strike, Dodge and Wound at once, because those three *are* the Combat
 * Rolls and the sheet has to show the total already made.
 */
const TABLE = [
  // --- Power -------------------------------------------------------------------
  // Resolved before the Tiers, since the Tier of Power is what they feed.
  { key: "tierOfPower", phase: PHASES.TIER, kind: N, ops: NUMERIC,
    doc: "Current Tier of Power. Breakthrough still caps it at two above the Base Tier." },
  { key: "life.perLevel", phase: PHASES.TIER, kind: N, ops: NUMERIC,
    doc: "Life Points gained per Power Level." },
  // "If any effect changes your Racial Life Modifier, it applies retroactively" - and in a Combat Encounter, the Life
  // Points with it (combat.mjs registerRacialLifeHooks).
  { key: "racialLifeModifier", phase: PHASES.TIER, kind: N, ops: NUMERIC,
    doc: "The Racial Life Modifier, counted for every Power Level." },
  { key: "ki.perLevel", phase: PHASES.TIER, kind: N, ops: NUMERIC,
    doc: "Ki Points gained per Power Level." },
  // "Reduce your Size Category by 1." A number of Categories up or down the list from the
  // one the character was built with, because that is how every rule that moves somebody's
  // Size states it. Settled in the Tier pass, which is the one that has run by the time the
  // Size is resolved - so an effect that moves it may be written in (bT) and never in (T).
  { key: "size.steps", phase: PHASES.TIER, kind: N, ops: NUMERIC,
    doc: "Size Categories up or down from the one you chose. Negative is smaller. Clamped "
       + "to the ends of the list: nothing is smaller than Nano or larger than Colossal." },
  { key: "life.allowNegative", phase: PHASES.TIER, kind: F, ops: ["set"],
    doc: "Lets damage take Life Points below zero, as the Undying State does." },

  // --- Your Minions -------------------------------------------------------------
  // The Master's, given to each of their Minions as it is prepared (allies.mjs minionGifts) - at the Master's Tiers.
  // Spiritual Elite (3): how many more Allies an Empower may have give its target their Surgency in Ki (chat.mjs empowerAlliesLend).
  { key: "empower.allies", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Allies an Empower may call on, once a Round, each to give its target Ki Points equal to their Surgency." },
  { key: "minions.combatRolls", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your Minions' Combat Rolls (Leader, Leader's Insignia, God of Many)." },
  { key: "minions.recoveryDice", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "More d8(T)s on your Minions' Recovery Period roll (Minion Coordinator; combat.mjs recoveryPeriods)." },
  { key: "minions.wound", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your Minions' Wound Rolls (Master of Minions)." },
  { key: "minions.soakValue", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your Minions' Soak Value (Marauding Captain (2))." },
  { key: "minions.lifeMax", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your Minions' Maximum Life Points, after their quarter (Leader)." },
  { key: "minions.lifePerLevel", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your Minions' Maximum Life Points for each Power Level reached, after all calculations (Spiritual Leadership (3))." },
  { key: "goops.lifePerLevel", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your Goops' Life Points for each Power Level reached, after all other calculations (Battle Goo (2))." },
  // Limited Control: "You can only possess a single Minion during a Combat Encounter (Minion Talents increase this number)".
  { key: "minions.combat", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "How many Minions you may possess in a Combat Encounter - 1, and what Battle Goo (1), Tuffle Parasite (1) add." },
  { key: "minions.ruler", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Ruler (1): no limit on your Minions, up to 10 of them not Defeated in a Combat Encounter." },
  { key: "battleGoo.maneuvers", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Battle Goo (3): your Goops may use the Basic Attack and Intervene Maneuvers - destroyed after an Intervene." },
  { key: "yaki.bondedRolls", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Yaki Swarm (3): a Yaki of yours Bonded to you, its Combat Rolls higher." },
  { key: "yaki.bond", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Yaki Swarm (2): your Yaki may become Bonded through Power of the Weak (4), Minions though they are." },
  { key: "yakiMaster.allBonded", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Yaki Master (1): not Bonded yourself, every Yaki of yours Bonded for Yaki Swarm (3)." },
  { key: "brood.drain", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Draining Minions: your Brood Parent Minions have the Power Drain Maneuver." },
  { key: "leadership.minionActs", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Spiritual Leadership (2): a Minion of yours you are Bonded to does not skip its Act Phase." },

  // --- Attributes --------------------------------------------------------------
  { key: "attributeScoreCap", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The Attribute Score Limit for the Base Tier of Power (not raised by the current Tier's)." },

  // --- Pools -------------------------------------------------------------------
  // The pools as they stand, rather than what they can reach. These are written by
  // effects that happen rather than by effects that are true: Poisoned taking a tenth of
  // your Life at the end of your turn belongs here, not on the maximum. Reactive on
  // purpose - a passive writing to one of these would be undone by the next preparation.
  { key: "life.value", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Life Points you have now." },
  { key: "ki.value", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Ki Points you have now." },
  // Golden Fruit (2)'s "Regain 4(bT) Divine Ki Points".
  { key: "divineKi.value", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Divine Ki Points you have now - never past their most." },
  { key: "divineKi.past", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Divine Ki Points regained past their most, where the effect allows it (God Class Up (3))." },
  { key: "capacity.spent", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Capacity used this round. Adding to it spends Capacity." },

  { key: "life.max", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Maximum Life Points." },
  { key: "life.maxLost", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Maximum Life Points taken for now, off the Maximum once everything else has made it (actor-character.mjs) - Life Burned, Life Eroded." },
  { key: "ki.max", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Maximum Ki Points." },
  { key: "capacity.flat", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to Max Capacity before the multiplier, as the rules order it." },
  { key: "capacity.maxFraction", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Extra Max Capacity, as a fraction of it: 0.25 is \"increase your Max Capacity "
       + "by 1/4\". Added rather than multiplied, so two of them are a half and not a "
       + "quarter twice over." },
  // Discarded Divinity's "you cannot Ki Wager a number of Ki Points that exceed 1/4 of your Max Capacity".
  // Unending Power (5)'s "You cannot Ki Wager more than 1/10th of your Maximum Ki Points".
  { key: "kiWager.kiShare", phase: PHASES.CORE, kind: N, ops: ["set"],
    doc: "The same as a share of the Maximum Ki Points: 0.1 is a tenth (maneuvers.mjs wagerShareCap)." },
  { key: "kiWager.capacityShare", phase: PHASES.CORE, kind: N, ops: ["set"],
    doc: "The most that may be Ki Wagered - in Ki or in Life - as a share of the Max Capacity: 0.25 is a quarter. "
       + "A ceiling beside the others, Full Wager's lifted half included (maneuvers.mjs maxKiWager)." },
  // Aerodynamic's "Treat your Size Category as 1 Category lower for calculating the bonus or penalty from your Size
  // Category to your Defense Value". Before the Size is read.
  // With the Size itself, as size.steps is: the Soak Value's Size bonus is settled there, before the bulk.
  { key: "goblin.soakAsLarge", phase: PHASES.TIER, kind: F, ops: ["allow", "set"],
    doc: "Smaller than Large, your Soak Value's Size bonus or penalty as Large's (Goblin (1); actor-character.mjs)." },
  { key: "size.defenseSteps", phase: PHASES.TIER, kind: N, ops: ["add"],
    doc: "Size Categories up (or down, negative) the Defense Value's Size bonus or penalty is read at, the Size itself "
       + "unmoved (actor-character.mjs size.defenseModifier)." },
  // Aerodynamic's "Reduce the Ki Point Cost for using your Boosted Speed through the Movement Maneuver by 2(T)".
  { key: "movement.boostedKiCost", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Boosted Speed's 3(T) through the Movement Maneuver (maneuvers.mjs movementKiCost)." },
  { key: "capacity.multiplier", phase: PHASES.CORE, kind: N, ops: ["multiply"],
    doc: "Multiplies Max Capacity, after every flat change." },
  { key: "surge.life.dice", phase: PHASES.CORE, kind: D, ops: ["add-dice"],
    doc: "Extra dice on the Life Points regained by a Healing Surge." },
  { key: "surge.ki.amount", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Extra Ki Points regained by a Ki Surge." },

  // --- Defence -----------------------------------------------------------------
  { key: "soakValue", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your Soak Value. Floors at your Tier of Power, then at zero." },
  { key: "soakValue.external", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Soak changed by something outside you, applied after your own." },
  { key: "soakValue.base", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Soak before any calculation, so before the Damage Category multiplier." },
  { key: "damageReduction", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Damage Reduction. Taken off the Wound Roll like Soak, but the Damage Category "
       + "neither reduces nor ignores it, and a multiplier on Soak does not touch it. "
       + "Harder to come by than Soak, and worth more for it." },
  { key: "damageReduction.pierced", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "How much of the target's Damage Reduction this one attack gets past. Written "
       + "by the attacker, and lasts only for that attack." },
  { key: "defenseValue", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Defense Value." },
  { key: "might", phase: PHASES.LATE, kind: N, ops: NUMERIC,
    doc: "Might, which is what a Might Clash rolls. Not what a Wound Roll is made of - "
       + "the two are separate terms, and an effect raising one raises only that one." },
  // A Stress Test is 1d10 plus this, so the Stress Bonus *is* the Dice Score of one -
  // there is no second number for the roll. Vile Weather reduces the Dice Score and this
  // is what it reduces.
  { key: "stressBonus", phase: PHASES.LATE, kind: N, ops: NUMERIC,
    doc: "Stress Bonus, which is the Dice Score of a Stress Test above the die." },
  { key: "awareness", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Awareness." },
  { key: "surgency", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Surgency." },
  // An Awakening's "For each time you have taken this Awakening, increase your Narrative Stamina by PCC(bT)." Read where
  // its most is worked out (actor-character.mjs), so the Round's refill (combat.mjs newRoundFor) carries it.
  { key: "area.orAnotherTarget", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Once a Round, an attack with no AoE: a Standard AoE of your choice, or one more Character targeted - asked (Circle of Light (1); maneuvers.mjs "
       + "askAreaOrTarget)." },
  { key: "area.again", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Once a Round, an attack with an AoE, but one area.orAnotherTarget gave: that AoE applied once more, on different Squares - asked (Circle of Light (2))." },
  { key: "area.anyAdded", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "\"You may apply an AoE of your choice to that Attacking Maneuver\" - a Standard Sphere, Cone or Line asked on an attack with none "
       + "(maneuvers.mjs askAnyAddedArea)." },
  { key: "area.anyAddedFree", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "The same with no limit and no price - Foe of the People (3) - whatever another effect asks for its own." },
  { key: "area.anyAddedRound", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "area.anyAdded once a Round." },
  { key: "area.anyAddedAdversaryCost", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Adversary Actions area.anyAdded costs - refused without them." },
  { key: "area.destructiveAdded", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "\"That Attacking Maneuver gains a Destructive AoE of your choice\" - asked on an attack with none, for nothing." },
  { key: "damage.vsMinions.multiplier", phase: PHASES.CORE, kind: N, ops: ["multiply"],
    doc: "Multiplies the Damage a Minion suffers from your Attacking Maneuvers - \"Minions suffer double Damage\" (*= 2)." },
  { key: "chargingAssault.capPerTier", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the 2 of the Charging Assault Advantage's Wound Roll bonus cap 2(T) - \"can be as high as 6(T)\" (+= 4)." },
  { key: "combatRecovery.halfSurgency", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Combat Recovery's Life and Ki Points regained each raised by 1/2 of your Surgency, that many times (+= 1 a Trait; traits/maneuvers/combat-recovery.dbu)." },
  { key: "combatRecovery.quarterSurgency", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "The same raised by 1/4 (rounded up) of your Surgency, that many times (Holy Light (3))." },
  { key: "combatRecovery.alliesRegain", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Combat Recovery, once a Round: every Ally within that many Squares between (3 a Large Sphere, 1 more a Magnitude) regains Life and Ki Points, 1/2 of "
       + "your Surgency, where no attack through the Exploit it opened hit you - offered on its card (Holy Light (4); chat.mjs recoveryToAllies)." },
  { key: "united.teamworkMultiplier", phase: PHASES.CORE, kind: N, ops: ["multiply"],
    doc: "Multiplies the Teamwork Talent (2)'s 1(T) on the United Attack (united-attack.mjs) - \"Double the bonuses\" (*= 2)." },
  { key: "clash.adversaryBump", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A Saving Throw or Skill Clash against an Opponent: a box, an Adversary Action for the Dice Score 1(T) or 2 higher respectively (chat.mjs adversaryBumpOpen)." },
  { key: "allyDamage.basicAttack", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "An Ally's Attacking Maneuver dealing an Opponent Damage: the Basic Attack out of sequence at that Opponent, offered on its card once a Round (chat.mjs offerAllyDamageBasic)." },
  { key: "speed.byForce", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Your Speeds worked out with your Force Modifier in place of your Agility Modifier." },
  { key: "adversaryLife.multiplier", phase: PHASES.CORE, kind: N, ops: ["multiply"],
    doc: "Multiplies the Maximum Life Points increase your Adversary Category gives (not its Ki)." },
  { key: "narrativeStamina.multiplier", phase: PHASES.CORE, kind: N, ops: ["multiply"],
    doc: "Multiplies the Narrative Stamina an Elite or a Villain gains each Combat Round, after every flat change (a halving: *= 0.5)." },
  { key: "narrativeStamina.max", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Narrative Stamina an Elite or Villain Adversary gains at the start of each Combat Round." },
  { key: "energyCharges.max", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the most Energy Charges an Attacking Maneuver of yours can hold (maneuvers.mjs maxEnergyCharges) - Saiyan Elite (1)'s, "
       + "1 for each Health Threshold you are below." },
  { key: "desperateBattle.ruling", phase: PHASES.TIER, kind: F, ops: ["allow"],
    doc: "The Combat Encounter treated as a Desperate Battle while your Opponents not Defeated outnumber your Allies not Defeated and you, "
       + "or an Opponent's Base Tier of Power exceeds yours - the `desperateBattle` question (conditions.mjs) - Lone Warrior (1)'s Ruling." },
  { key: "haste", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Haste." },
  { key: "meleeRange", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Melee Range, in Squares beyond the adjacent ones. 0 reaches only what you touch." },

  // --- Rolls -------------------------------------------------------------------
  // Named as the rulebook names them: "increase your Wound Rolls by 2(T)" is `wound`.
  { key: "strike", phase: PHASES.LATE, kind: N, ops: NUMERIC, doc: "Strike Rolls." },
  { key: "dodge", phase: PHASES.LATE, kind: N, ops: NUMERIC, doc: "Dodge Rolls." },
  { key: "parry", phase: PHASES.LATE, kind: N, ops: NUMERIC,
    doc: "Added on top of Strike, but only when Strike is rolled defensively as a Parry." },
  { key: "wound", phase: PHASES.LATE, kind: N, ops: NUMERIC,
    doc: "Wound Rolls, which are the Damage Attribute the attack's Foundation names. "
       + "Raising Might does not raise this." },
  { key: "initiative", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Initiative Bonus." },
  // Warrior of Two Worlds' - each read where the Wound Roll of an attack is worked out (chat.mjs woundParts).
  // Enhanced Reflexes': "apply your Greater Dice to this Dodge Roll" - ticked for it (chat.mjs rollSide).
  { key: "dodge.greaterDice", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "The Greater Dice on this Dodge Roll." },
  { key: "strike.signature", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Strike Roll of an Attacking Maneuver made through the Signature Technique Maneuver (3D Scan Mode's; "
       + "technique-attack.mjs techniqueStrikeParts)." },
  { key: "wound.signature", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Wound Roll of an Attacking Maneuver made through the Signature Technique Maneuver alone." },
  // Saibabrute (3): "Increase your Damage Attribute for Physical and Energy Attacks by x(bT)" - wherever it is applied (chat.mjs woundBase).
  { key: "damageAttribute.physical", phase: PHASES.CORE, kind: N, ops: ["add"], doc: "Added to the Damage Attribute of a Physical Attack." },
  { key: "damageAttribute.energy", phase: PHASES.CORE, kind: N, ops: ["add"], doc: "Added to the Damage Attribute of an Energy Attack." },
  { key: "lifeModifier.gained", phase: PHASES.TIER, kind: N, ops: ["add"],
    doc: "Added to the Racial Life Modifier for what reads it, not to the Maximum Life Points - \"this does not retroactively increase your "
       + "Life Points\" (Recolored Saibaman's; actor-character.mjs)." },
  { key: "areaOfRule.magnitude", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Magnitudes added to the Oni's Area of Rule, a Standard Sphere (Employed for Size's; guidance.mjs areaOfRuleGap)." },
  { key: "wound.packFlank", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Wound Roll against an Opponent with 2+ of your Allies within their Melee Range (Pack Animal's; chat.mjs "
       + "packFlankParts)." },
  { key: "wound.basicAttack", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Wound Roll of an Attacking Maneuver made through the Basic Attack Maneuver - a 'Full Power' Signature "
       + "Technique's too (Nameless Horde (1); chat.mjs twoWorldsWoundParts)." },
  { key: "signature.favoredKiCost", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The KP Cost of a Signature Technique of a Favored Element's Profile (Eye of the Dragon's; maneuvers.mjs maneuverKiCost)." },
  { key: "wound.signatureNoCapacity", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to a Signature Technique's Wound Roll made with no Capacity left (Last Resort's; chat.mjs twoWorldsWoundParts)." },
  { key: "wound.perThresholdOrAlly", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Wound Roll once for each Health Threshold you, or the Ally deepest below, is below - whichever "
       + "is more (Inherited Fury)." },
  { key: "clash.disarm", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your side of the Disarm Maneuver's Clash (Weapon Specialist's; chat.mjs CLASH_ROLLS.strike)." },
  { key: "clash.morale", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your side of any Clash answered with the Morale Saving Throw (Improved Taunt's; chat.mjs moraleClashParts)." },
  { key: "roll.luckyCritical", phase: PHASES.REACTIVE, kind: F, ops: ["allow", "set"],
    doc: "Lucky (3): a Botch turned into a Critical Result, its Natural Result 3 higher (chat.mjs rollSide)." },
  { key: "strike.absolute", phase: PHASES.REACTIVE, kind: F, ops: ["allow", "set"],
    doc: "Answering botch: the attack whose Strike Roll it was becomes an Absolute Attack (chat.mjs outcomeTurn, resolveAttackWork)." },
  { key: "ragingTalent.level", phase: PHASES.MODS, kind: N, ops: NUMERIC,
    doc: "The L of their Raging Talents, over the Raging State's Level (actor-character.mjs ragingTalentLevel)." },
  { key: "mindfulTalent.level", phase: PHASES.MODS, kind: N, ops: NUMERIC,
    doc: "The L of their Mindful Talents, over the Mindful State's Level (actor-character.mjs mindfulTalentLevel)." },
  { key: "brawler.grappleUnlimited", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Brawler (2)'s Grapple neither held to the Maneuver's [1/Round] nor counted towards it (chat.mjs brawlerGrapple)." },
  { key: "exploit.onEnterMelee", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "An Opponent entering your Melee Range by a Movement of their own triggers your Exploit - offered on its card (chat.mjs enteredExploits)." },
  { key: "exploit.grapple", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Grapple Maneuver in place of the Basic Attack through the Exploit, asked (chat.mjs takeOutOfSequence)." },
  { key: "powerbomb.doubleMight", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Might doubled for a Signature Technique's Powerbomb, once an Encounter - ticked beside it (use-maneuver.mjs askTechniqueDeclaration)." },
  { key: "clash.saveDefending", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Your Saving Throws in a Clash an Opponent initiated (Attentive Warrior's; chat.mjs saveDefendingParts)." },
  { key: "strike.magicNonElemental", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Strike of a Magic Attack not of an Elemental Profile (Magic Caster's; chat.mjs strikeParts)." },
  { key: "wound.vsLarger", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Wound against each Opponent of a larger Size Category (Miniature Warrior's; chat.mjs largerParts)." },
  { key: "ingenuity.devices", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Ingenuity a Device you make records (Instant Craft's; gear.mjs recordedFrom)." },
  { key: "maneuvers.kiCost", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Ki Point Cost of every Maneuver (Slow Starter's; maneuvers.mjs maneuverKiCost)." },
  { key: "godManeuvers.kiCost", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Divine Ki Point Cost of every God Maneuver, never below nothing (Diving into Instinct (3)'s -L(bT); maneuvers.mjs "
       + "maneuverKiCost)." },
  { key: "conditions.immune", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "No Combat Condition gained (marks aside) but those an effect allows by name - `allow condition.<name>` (Deeper than Instinct (1)'s "
       + "\"except Suffocating, Stress Exhaustion, or Pinned\"; conditions.mjs setCondition)." },
  { key: "physical.anyRange", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Physical Attacks that do not possess an AoE made at Opponents outside your Melee Range (Secret of the Self-Centered (9)'s; "
       + "maneuvers.mjs whyNotInReach)." },
  { key: "absolute.missIgnore", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "An Absolute Attack that targeted and missed you: none of its Damage taken, offered on its card once a Combat Round (Reaching a "
       + "Deeper Instinct (5)'s; chat.mjs absoluteIgnoreOpen)." },
  { key: "basicAttack.autoDodge", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Hit by an Attacking Maneuver made through the Basic Attack Maneuver: your Dodge Roll succeeded instead, offered on its card once a "
       + "Combat Encounter (Instinctual Combat (2)'s; chat.mjs autoDodgeOpen)." },
  { key: "flip.extraRanks", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Acrobatics Ranks more counted for the Flip's effects, past the maximum (Acrobat Star's; use-maneuver.mjs moveRanks)." },
  { key: "stealthStrike.extraUses", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Times more a Round Stealth Strike (2) may be used (Master Assassin's; chat.mjs stealthStrikeClashes)." },
  { key: "clash.corporealForCognitive", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "In a Clash an Opponent initiated, the Corporeal Save offered where the Cognitive is (Hard as Steel (4)'s; chat.mjs savesOffered)." },
  { key: "clash.cognitiveForAny", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "In a Saving Throw Clash another Character initiated, the Cognitive Save offered whatever it asks for (Pride of Sadala (3)'s; "
       + "chat.mjs savesOffered)." },
  { key: "wound.vsObscured", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Wound against each one hit suffering from the Obscured Environmental Quality's effects (Scalding Assault (3)'s; "
       + "chat.mjs)." },
  { key: "lifeOnWound.upToSurgency", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Once a Round, an attack made at an Opponent: Life Points up to your Surgency spent on its Wound Roll, a row of the attack window "
       + "(Scalding Assault (6)'s; chat.mjs postAttackOffers)." },
  { key: "wager.anyFromLife", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Any Ki Wager may be paid in Life Points, out of Capacity as Ki would be (Simmering Temper (4)'s; maneuvers.mjs)." },
  { key: "wound.vsOblivious", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Wound against each one hit who was Oblivious of you as it hit (Assassinate's; chat.mjs)." },
  { key: "strike.vsOblivious", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Strike against each Character Oblivious of you - you Hidden from them (Stealth Strike's; chat.mjs obliviousParts)." },
  { key: "strike.vsSmaller", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Strike against each Opponent of a smaller Size Category (Tremendous Warrior's; chat.mjs smallerParts)." },
  { key: "strike.flanking", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Strike against an Opponent with an Ally of yours on a Square adjacent (Flexible Flanker's; chat.mjs "
       + "flankerParts)." },
  { key: "wound.flanking", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Wound against an Opponent with an Ally of yours on a Square adjacent (Flexible Flanker's; chat.mjs "
       + "flankerParts)." },
  { key: "wound.armed", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to an Armed Attack's Wound Roll (Weapon Arts'; chat.mjs variableParts)." },
  { key: "strike.armed", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to an Armed Attack's Strike Roll (Innate Weaponry's; chat.mjs variableParts)." },
  { key: "strike.armedSingle", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to an Armed Attack's Strike while only 1 Weapon is wielded (Variable Champion's; chat.mjs variableParts)." },
  { key: "strike.unarmedWielding", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to an Unarmed Attack's Strike while a Weapon is wielded (Variable Fighter's; chat.mjs variableParts)." },
  { key: "charges.category", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Dice Categories every Energy Charge's dice are raised by (Shooting Mindset's; chat.mjs postAttack)." },
  { key: "charges.armedCategory", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Dice Categories an Armed Attack's Energy Charges are raised by (Weapon Master's; chat.mjs postAttack)." },
  { key: "weapon.qualitySlots", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Quality Slots each of your Weapons has beyond its Grade's (Variety Specialist's; gear.mjs craftedReading)." },
  { key: "criticalTarget.armed", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Critical Target of an Armed Attack's Strike Roll (Critical Specialist's; chat.mjs)." },
  { key: "copied.max", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Copied Techniques held at once beyond Quick Learner's 1 (Copy Index's; chat.mjs copyTechnique)." },
  { key: "wound.dueling", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Wound of an attack made with the one Weapon wielded, of the Standard Size (Dueling Specialist's; gear.mjs "
       + "weaponAttack)." },
  { key: "wound.signatureVsShaken", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to a Signature Technique's Wound against each one with the Shaken Combat Condition (Terrifying Technique's; "
       + "chat.mjs shakenTechniqueParts)." },
  { key: "wound.vsGrappled", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Wound against each target in a Grapple (Heel's; chat.mjs heelParts)." },
  { key: "wound.perTargetThreshold", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Wound against each target once for each Health Threshold they are below (Inherited Aggression)." },
  { key: "wound.perLeastTargetThreshold", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Wound once for each Health Threshold the target is below - of several, the one below the fewest, for them all (Violent Monster (3))." },
  { key: "life.talentsDoubled", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "What Talents add to the Maximum Life Points for each Power Level counted twice (Android's Construct; actor-character.mjs)." },
  { key: "techniquePoints.perSkillImprovement", phase: PHASES.TIER, kind: N, ops: ["add"],
    doc: "Technique Points more from each Skill Improvement, as Gifted Student's (Inherited Creativity)." },
  { key: "signature.tpCost", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to what each Signature Technique takes from the character, after all else (Earthling-Raised's 2 off)." },
  { key: "energyCharge.again.kiCost", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The Energy Charge Maneuver's Ki Point Cost once it has been used this Combat Round (Energy Core's 1(T) off)." },
  { key: "signature.kiCost", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The Ki Point Cost of your Signature Techniques (Inherited Creativity's 1(T) off)." },

  // Writing here lands on all three, because those three are the Combat Rolls.
  // "Increase all of your Grapple Checks made as the Grappled by 1(T)." The Grappled is
  // always the Defender of a Grapple Check, whoever opened it, so this is read there - and
  // only there, which is what makes it different from `strike`.
  { key: "grapple.all", phase: PHASES.LATE, kind: N, ops: NUMERIC,
    doc: "Every Grapple Check you make, as the Grappler or the Grappled - Four Witches Grip." },
  { key: "grapple.defending", phase: PHASES.LATE, kind: N, ops: NUMERIC,
    doc: "Grapple Checks you make as the Grappled. Not the ones you make as the Grappler, "
       + "which are Strike Rolls like any other." },
  { key: "combatRolls", phase: PHASES.LATE, kind: N, ops: NUMERIC,
    fanOut: ["strike", "dodge", "wound"],
    doc: "Every Combat Roll. Contributes to Strike, Dodge and Wound at once - a Parry "
       + "gets it through Strike. Saving Throws and Skill Checks are not Combat Rolls." },
  { key: "combatRolls.dice", phase: PHASES.LATE, kind: D, ops: ["add-dice"],
    doc: "Dice added to every Combat Roll, as the Superior State's Greater Dice." },

  { key: "roll.total", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "A finished roll of yours, after it has been made and read. Karmic Boost "
       + "adds to one; changing it can change the Clash it settled." },
  { key: "roll.dice", phase: PHASES.REACTIVE, kind: D, ops: ["add-dice"],
    doc: "Dice added to a roll after the fact, rolled when the effect is taken." },
  { key: "clash.succeed", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Turns a Clash you lost into one you won, whatever the totals said. Karmic "
       + "Save is the one thing in the rules that does this." },
  // Warding Weapon: "increase your Dice Score in any Clash initiated by an Opponent by 1(T)" -
  // their attack's Strike against your Dodge or Parry, and every Clash they open, whatever it
  // rolls. Never one you opened.
  { key: "clash.defending", phase: PHASES.LATE, kind: N, ops: NUMERIC,
    doc: "Added to your Dice Score in any Clash an Opponent opened - their attack against your "
       + "Dodge or Parry included." },
  // Lingering Instincts (1): "While you have no Counter Actions, all Combat Rolls you make in response to an Opponent's
  // Attacking Maneuver have their Dice Score increased by 1(T)" - whether none is left asked as the roll is made.
  { key: "responding.noCounterActions", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to every Combat Roll made answering an Opponent's Attacking Maneuver - the Dodge, a Parry's or another "
       + "defence's Strike, Power Flare's Wound - while no Counter Action is left (chat.mjs respondingParts)." },
  // Lingering Instincts (2).
  // The answers to adaptation-on-roll and adaptation-on-hit, read where the roll or the hit is (chat.mjs rollSide, adaptationReductionFor).
  { key: "arcosianWound.plating", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Arcosian Genes' Genetic Aggressor: the Plating's Apparel Bonus on this Wound Roll (chat.mjs rollSide)." },
  { key: "arcosianDodge.plating", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Arcosian Genes' Genetic Agility: half the Plating's Apparel Bonus on this Dodge Roll (chat.mjs rollSide)." },
  { key: "konatsianWound.depth", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Konatsian Genes (1): 1(T) on this Wound Roll for each Health Threshold below (chat.mjs rollSide)." },
  { key: "konatsianSoak.depth", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Konatsian Genes (2): Soak 1(T) for each Health Threshold below, for this attack (chat.mjs adaptationReductionFor)." },
  { key: "cerealianWound.free", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Genetic Focus: Cerealian (2): Cerealian Genes (3)'s 3(T) on the Wound Roll without its Adaptation Point (chat.mjs cerealianWoundFor)." },
  { key: "phantomGenes.remove", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Demon Genes' Phantom Genes: Impaired, Broken, Impediment or Guard Down off, which asked (chat.mjs demonGenesRoll)." },
  { key: "battleCreation.three", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Saiyan Genes (5): Battle Creation to 3, its mark letting 3 stand till the Encounter ends (chat.mjs saiyanGenesPassed)." },
  { key: "focusAngel.natural", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Genetic Focus: Angel (5): Adaptation Points spent on a Combat Roll - its Natural Result 1 more each, 2 at most (chat.mjs rollSide)." },
  { key: "battleBornCharges.per", phase: PHASES.REACTIVE, kind: N, ops: ["set"],
    doc: "Ticked as an Attacking Maneuver is declared: Energy Charges on it for so many stacks of Battle Born each - how many, asked; that "
       + "many stacks lost once the attack is over (chat.mjs battleBornCharges) - Saiyans Are a True Warrior Race (7)'s 2." },
  { key: "battleBornCharges.max", phase: PHASES.REACTIVE, kind: N, ops: ["set"],
    doc: "The most Energy Charges battleBornCharges.per gives (its max. 3)." },
  { key: "bioWeapon.charges", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Biological Weapon (4): ticked as a Signature Technique is declared - how many Adaptation Points, asked; half as many Energy "
       + "Charges, 1(bT) Ki Points each (use-maneuver.mjs, chat.mjs bioWeaponCharges)." },
  { key: "adaptationSpend.roll", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Artificial Warrior (2): before a Combat Roll, how many Adaptation Points - typed on its row of the roll's window; 1(T) on its Dice Score each "
       + "(chat.mjs rollAmountOf, rollSide)." },
  { key: "lingering.nine", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "This Strike or Dodge Roll: a Counter Action spent, its Natural Result 9, no Critical or Botch, and 1 more for "
       + "each effect that would have raised its Natural Result or lowered its Critical Target (chat.mjs rollSide)." },
  // Frigid Tricks' "Increase the Dice Score of any Clash you make through a Unique Ability which uses your Might or Saving
  // Throws by 1(T)".
  { key: "clash.defendingMightOrSave", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to your Dice Score in a Might or Saving Throw Clash an Opponent opened against you (chat.mjs "
       + "defendingClashBonus) - Battle Tension's." },
  { key: "clash.otherOpenedMightOrSave", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to your Dice Score in a Might or Saving Throw Clash another Character opened against you, an Ally too (chat.mjs "
       + "otherOpenedClashBonus) - Diving into Instinct (4)'s." },
  { key: "skills.allBonus", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Skill Bonus of every Skill - Thief's." },
  { key: "skills.allNatural", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Natural Result of every roll made using a Skill, a Check or a Clash - Skills of a Genius's." },
  { key: "unique.kiCost", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to every Unique Ability's Ki Cost, never below nothing (Bag of Tricks'; maneuvers.mjs maneuverKiCost)." },
  { key: "clash.uniqueAny", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to your side of any Clash but a Skill Clash a Unique Ability of yours opens against an Opponent - a Skill "
       + "Clash's Natural Result 1 instead (Bag of Tricks'; chat.mjs bagClashBonus, bagNatural)." },
  { key: "clash.unique", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to a Might or Saving Throw Clash a Unique Ability of yours opens (chat.mjs uniqueClashBonus)." },
  { key: "defend.byTension", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Martial Artist (3): the Defend made free with a stack of Tension, spent with it, and its Guard set to 2(T) before "
       + "any other modification (chat.mjs)." },
  { key: "defend.noSurcharge", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Legacy of the Scholars (3): the Guard option's Ki not raised by the attack's Energy Charges (maneuvers.mjs "
       + "defendOptionCost)." },
  { key: "defend.divineCost", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Divine Ki Points the Defend made free costs instead of its Counter Action (Godly Combat (4); chat.mjs)." },
  { key: "damageReduction.whileHit", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Hit: Damage Reduction for the duration of that Attacking Maneuver, ticked as it hits (chat.mjs whileHitReductionFor) - Radiant God (3)'s." },
  { key: "defend.free", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "The Defend Maneuver costs no Counter Action for this attack." },

  { key: "baseDie", phase: PHASES.REACTIVE, kind: N, ops: ["set", "add"],
    doc: "The Base Die's Natural Result. Setting it skips rolling it, but does not "
       + "protect from a Botch: the Natural Result is whatever it ends up being." },
  { key: "criticalTarget", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Lowest Natural Result that scores a Critical. Never below 7." },
  { key: "botchRange", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Highest Natural Result that scores a Botch. Starts at 1." },
  // Vile Weather widens the Botch Range "for a Combat Roll", and nothing else: a Skill
  // Check made in the poison is no likelier to go wrong than one made in clean air.
  { key: "botchRange.combat", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Highest Natural Result that scores a Botch on a Combat Roll, where that is "
       + "wider than the ordinary one. Vile Weather sets it to 2(WT)." },
  { key: "botchRange.notWound", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Botch Range of every roll but a Wound Roll - Raging's (chat.mjs botchRangeFor)." },
  { key: "botch.penalty", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "What a Botch costs: 2 flat on Skill rolls, 2(bT) on everything else." },
  { key: "willingFailure", phase: PHASES.REACTIVE, kind: F, ops: ["set", "allow", "forbid"],
    doc: "Whether this roll may be failed on purpose. An Urgent Roll forbids it." },

  // --- What you are allowed to do ----------------------------------------------
  // Written with `forbid`, and declared here for the same reason every other Slot is:
  // a name nobody reads is an effect that does nothing, and it has to be caught when
  // it is written rather than discovered at the table.
  { key: "maneuvers", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Using Maneuvers at all, Counter Maneuvers included. Sleeping and Slowed "
       + "at three stacks forbid this." },
  { key: "attackingManeuvers", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Using Attacking Maneuvers. Pinned forbids this." },
  // Said to the table rather than enforced, and the only two of these that are. This
  // system does not move anybody - the players move the tokens - and it does not track
  // who you were told to attack, which is a thing the table settled it would rather
  // handle itself. Both are still worth writing: a Condition that forbids something
  // silently is a Condition nobody reads.
  { key: "movement", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "The Movement Maneuver, the Soar Maneuver, and moving through your own "
       + "effects. Staggered and Pinned forbid this. Said to the table, not enforced: "
       + "nothing here moves a token." },
  { key: "transformations", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Entering an Enhancement or a Form. Stress Exhaustion forbids this." },
  { key: "signatureTechniques", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Using a Signature Technique." },
  { key: "specialManeuvers", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Using Special Maneuvers at all, as a class - which is a different question from "
       + "`maneuver.<id>`, the Slot that grants or closes one by name. The Spectator State "
       + "forbids the class." },
  // "Your Movement Maneuver does not provoke the Exploit Maneuver." Said to the table
  // rather than measured - nothing here watches a token leave a Melee Range - but it does
  // decide whether the card offers the Exploit, which is the only place an Exploit is ever
  // offered from.
  { key: "movement.provokes", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Whether your Movement Maneuver provokes the Exploit Maneuver. Forbidding it "
       + "stops the card offering one." },
  { key: "uniqueAbilities", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Using a Unique Ability." },
  { key: "nonPhysicalAttacks", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Attacking Maneuvers of any Attack Type other than Physical." },
  // "You cannot use ... Ki Wagers, or any Profile aside from Simple (Physical)" - the
  // Ki-Sealing Handcuff's. The Physical half is `nonPhysicalAttacks`; these are the rest.
  { key: "kiWagers", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Ki Wagering on an Attacking Maneuver at all, in Ki or in Life. Forbidding it "
       + "takes the most you may wager to nothing." },
  { key: "profiles.nonSimple", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Every Profile but Simple. Forbidding it leaves Simple the only one offered." },
  { key: "attacksOnOthers", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Attacking anyone but the target you were given. Compelled forbids this. Said "
       + "to the table, not enforced: who you were told to attack is not tracked, which "
       + "is a thing the table chose to keep." },
  // Taken off the Weather Tier the character feels, before the Weather's effects are
  // gathered - so a Tier brought to 0 is a Weather whose effects are not gathered at all.
  { key: "weather.tiers", phase: PHASES.WEATHER, kind: N, ops: NUMERIC,
    doc: "How many Weather Tiers lower every Battle Weather counts for you. The Brace "
       + "Maneuver writes 1, or 2 at 4+ Ranks in Survival. A Tier reduced to 0 is a "
       + "Weather whose effects you ignore." },
  { key: "defeat", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Being registered as Defeated at all. The Undying State forbids it, which is "
       + "what lets Life Points go negative without the fight ending." },
  { key: "diceAdvantage", phase: PHASES.REACTIVE, kind: N, ops: ["dice-up", "dice-down"],
    doc: "Rolling two Base Dice and taking the better or worse. These do not stack, "
       + "and opposing ones cancel out entirely - see Dice Priority." },

  // --- Dice --------------------------------------------------------------------
  { key: "dice.extra.category", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Tier of Power Extra Dice, as a category step." },
  { key: "dice.greater.category", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Greater Dice, as a category step." },
  { key: "dice.critical.category", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Critical Extra Dice, as a category step. Capped using the Base Tier." },
  // Artful Strike (1): "Increase the Dice Category of your Critical Result Extra Dice by 1 Category for your Strike Rolls."
  { key: "dice.critical.strike.category", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Critical Extra Dice of a Strike Roll alone, as a category step - held to the same ceiling as every other raise." },
  // Cunning Dodge (1): "... by 1 Category for your Dodge Rolls."
  { key: "dice.critical.dodge.category", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Critical Extra Dice of a Dodge Roll alone, as a category step - held to the same ceiling as every other raise." },
  // Bruising Wound (1): "... by 1 Category for your Wound Rolls."
  { key: "dice.critical.wound.category", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Critical Extra Dice of a Wound Roll alone, as a category step - held to the same ceiling as every other raise." },
  { key: "dice.extra.instances", phase: PHASES.CORE, kind: N, ops: NUMERIC, clamp: [0, 2],
    doc: "Not read by any roll - kept so an old script still compiles. The Tier of Power Extra Dice applied again (or one instance "
       + "taken off) is `dice.extra.times` (chat.mjs rollOwnDice, extraTimes)." },

  // --- Economy -----------------------------------------------------------------
  { key: "attack.kiCost", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Ki Point Cost of every Attacking Maneuver." },
  { key: "attack.kiCost.minimum", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The least an Attacking Maneuver can be reduced to. Half the Profile's listed "
       + "KP Cost by default, and read off that alone - anything that raises the price "
       + "leaves the floor where it was. Perfect Ki Control lowers it with "
       + "`max= 2(T)`, which is how \"this cannot increase the Minimum\" is written." },
  // "Your Attacking Maneuvers that possess a Ki Wager equal to or exceeding 1/4 of your Max Capacity" (rounded down) - Full Force Super
  // Saiyan 2's Strike and Wound, Sparking Momentum's Damage Category; read where the attack is declared and rolled (chat.mjs heavyWager).
  { key: "strike.heavyWager", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Strike Rolls of your Attacking Maneuvers with a Ki Wager of 1/4 of your Max Capacity or more." },
  { key: "wound.heavyWager", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Wound Rolls of your Attacking Maneuvers with a Ki Wager of 1/4 of your Max Capacity or more." },
  { key: "attack.damageCategory.heavyWager", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Damage Categories up for your Attacking Maneuvers with a Ki Wager of 1/4 of your Max Capacity or more." },
  // Limitless (2): "Increase the Wound Roll of any Attacking Maneuver you make with a Ki Wager by 1/2 of the amount of Ki Points spent on the
  // Ki Wager"; Back to Basics' for a Signature Technique alone.
  { key: "wound.halfWager", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Half the Ki Points wagered on an Attacking Maneuver added to its Wound Roll." },
  { key: "wound.halfWagerSignature", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Half the Ki Points wagered on a Signature Technique added to its Wound Roll." },
  { key: "attack.kiWager.min", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The least you may Ki Wager on an Attacking Maneuver. Compelled forces one." },
  { key: "actions.standard", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Standard Actions." },
  { key: "actions.counter", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Counter Actions." },
  // "Convert up to 2 of your Counter Actions into Actions" - this Combat Round's, at a moment (Celestial Potential's).
  { key: "actions.fromCounter", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Counter Actions turned into Actions this Combat Round, at a moment." },
  // "Gain 2 Counter Actions" - this Combat Round's, at a moment (Skill of the Watcher's), never past six.
  { key: "actions.counterGained", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Counter Actions gained this Combat Round, at a moment." },
  // "Spend a Counter Action to enter the Superior State" - Divine Physique's, at the Power Up.
  { key: "actions.counterSpent", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Counter Actions spent this Combat Round, at a moment." },
  // Divine Physique (3): "While you are in the Superior State, you are considered to be in the Healthy Health Threshold
  // ... for all of your effects." Before the bulk, so what the bulk asks of the Threshold reads it.
  // Read where the Size is, which is before the Core phase: in that one they came too late for the Size's own Defense Value (Giant
  // Gene's and Tremendous Lord's had - an Enormous one's Defense was still Enormous's). Exact, so ahead of the flags' pattern.
  { key: "giantGene.size", phase: PHASES.TIER, kind: F, ops: ["allow", "set"],
    doc: "Large for the Defense Value from the Size Category and for Punching Up, at Enormous or larger (Giant Gene (2), (3))." },
  { key: "tremendous.size", phase: PHASES.TIER, kind: F, ops: ["allow", "set"],
    doc: "Large for the Defense Value from the Size Category, greater than Large; for an Opponent's Punching Up (Tremendous Lord (1))." },
  // This is a Super Saiyan (4)'s button carries this, nothing reads it: what it says is its Moment's (chat.mjs ragingOrSuperior).
  { key: "raging.superiorInstead", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Superior State offered in place of the Raging State an effect gives (This is a Super Saiyan (4)). Its block is a button." },
  // The Chaos Die's (chat.mjs rollChaosDie).
  { key: "chaos.die", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Chaos Die rolled at the start of each Combat Round (Erratic Majin (7); Internalized Chaos's and Sensation of Purity's outside it)." },
  { key: "chaos.nudge", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A stack of Channeled Chaos for 1 more or less on the Chaos Die, asked as it is rolled (Unpredictable (4))." },
  { key: "chaos.reroll", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Chaos Die rerolled, once a Combat Encounter, asked as it is rolled (Chaotic Entity (3))." },
  // The Possess Maneuver's (chat.mjs settlePossessing, settlePossessHold).
  { key: "roomy.possessHold", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Possess Maneuver's second Clash at you never lost (Roomy Biology (2))." },
  { key: "mutualism.noControl", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Winning the Possess Maneuver: whether to take control of them, asked (Mutualism (6))." },
  { key: "tuffleParasite.minion", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Winning the Possess Maneuver at a Minion not Special: it becomes yours - said (Tuffle Parasite (3))." },
  // Violent Monster's Vile Technique (technique-use.mjs chosenTechniqueTrait).
  { key: "wound.perTargetThresholdChosen", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "More Wound for each Health Threshold the target is below, on the Technique a Trait chose as its own (Violent Monster (4))." },
  { key: "chosenTechnique.ascend", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Ascended Signature Advantage offered on the Technique a Trait chose, once a Combat Encounter (Violent Monster (7))." },
  { key: "light.glowing", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Light Source: your Square's Light Level 1 higher, not past Normal (the Glowing Aspect's; the Minor Sphere around you the table's)." },
  // Appointed God's Traits (traits/transformations/forms/legendary/suppressed-divinity, divinity-unleashed).
  { key: "divineRole.aura", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Allies within a Large Sphere AoE centered on you: Combat Rolls 1(T) - your Tier (Divine Role (3); actor-character.mjs allyRolls)." },
  { key: "divineRole.huge", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Divine Role (3)'s Sphere a Magnitude larger - Huge (Cosmic Flow (2))." },
  { key: "exploit.alliesTargeted", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "An Opponent's Attacking Maneuver at an Ally of yours within a Huge Sphere AoE centered on you: your Exploit Maneuver, offered on "
       + "its card (Cosmic Flow (1))." },
  { key: "maneuver.divineKiCostOnce", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Any Maneuver's Ki Point Cost, where Divine Ki Points pay it - asked as it is paid, once a Combat Round (God Class Up's Hero, "
       + "Triggered: -1(T) a Power stack). Read in maneuvers.mjs spendManeuverCost." },
  { key: "energyCharge.divineExtra", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Energy Charge Maneuver paid in Divine Ki Points: an additional Energy Charge, asked (God Class Up's Berserker)." },
  { key: "lifeCost.asKnocked", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Knocked through a Health Threshold by paying Kaioken's Life Point Cost: your effects may answer it as an Opponent's Attacking Maneuver, once an Encounter (Deep Red (7))." },
  { key: "life.noReduced", phase: PHASES.REACTIVE, kind: F, ops: ["allow", "set"],
    doc: "The Life Points this very block takes give no Reduced Momentum, a Health Threshold passed by them - Kaioken's Life Point Cost." },
  { key: "life.asKnocked", phase: PHASES.REACTIVE, kind: F, ops: ["allow", "set"],
    doc: "The Life Points this same block takes: through a Health Threshold with them, whose attack your effects answer it as is asked, once an Encounter (moments-runtime.mjs)." },
  { key: "counter.determined", phase: PHASES.REACTIVE, kind: F, ops: ["allow", "set"],
    doc: "Answering counter-maneuver: in the Determined State for that Counter Maneuver and the attack it hands over (Directed Anger (4); chat.mjs counterFree)." },
  { key: "attack.divineKiCost", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "An Attacking Maneuver's Ki Point Cost, where Divine Ki Points pay it (Cosmic Flow (3): -2(T)) - never under its Minimum Ki Point Cost." },
  { key: "wound.divineWager", phase: PHASES.LATE, kind: N, ops: ["add"],
    doc: "Added to the Wound Roll of an Attacking Maneuver with a Ki Wager of 2(T) or more in Divine Ki Points (Divine Aura (3); chat.mjs "
       + "divineWoundParts)." },
  { key: "wound.halfDivineWager", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Half the Divine Ki Points wagered on an Attacking Maneuver added to its Wound Roll (Cosmic Flow (4))." },
  { key: "combatRecovery.counterActions", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Counter Actions spent as if they were Actions for Combat Recovery - how many, asked (True Divinity (2))." },
  { key: "cosmicFlow.recovery", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Combat Recovery gives Divine Ki Points too, 1/2 of your Surgency (Cosmic Flow (5); combat-recovery.dbu)." },
  { key: "cosmicFlow.whole", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Cosmic Flow (5)'s Divine Ki Points your whole Surgency (Divine Entity (2))." },
  { key: "divinePeace.costOff", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Divine Peace's Divine Ki Point Cost lower (True God of Peace (6): L(T))." },
  { key: "divineJudgement.injuredFree", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Divine Judgement in the Injured Health Threshold, once an Encounter: no Divine Ki Point Cost, an Energy Charge (True God of Judgement (6))." },
  { key: "divineMuscle.standard", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Divine Muscle, once an Encounter: the attack's Damage Category Standard for you - already Standard, your Soak Value doubled "
       + "(True God of Power (5))." },
  { key: "divineHealing.injuredFree", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Divine Healing below the Injured Health Threshold, once an Encounter: no Divine Ki Point Cost, its Life Points doubled (True God of Survival (6))." },
  { key: "divineWeapon.damageTwice", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Divine Weapon's Basic Attack: your Damage Attribute applied an additional time (True God of War (5))." },
  { key: "favored.double", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Favored Element's Strike and Wound bonus doubled (True God of an Element (3))." },
  { key: "divineArmament", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A wielded Weapon's attack paid in Divine Ki Points: your Greater Dice on its Strike and Wound Rolls (True God of War (3), Divine Armament)." },
  { key: "materialize.freeWeapon", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Magical Materialization making a Weapon: no Ki Point Cost (True God of War (4))." },
  { key: "magical.roundWound", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Combat Round you used a Magical Unique Ability: your Magic Attacks' Wound 1/4 (rounded up) of your Magic Modifier (True God of Magic (5))." },
  { key: "minions.shareCounter", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Your Minions may spend your Counter Actions as if they were their own (True God of Many (5); combat.mjs spendActions)." },
  { key: "summoning.powerUp", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Divine Summoning, once an Encounter: each Minion moved by it, the Power Up out of sequence (True God of Many (6))." },
  { key: "freezeAttack.lend", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Freeze Attack on an Ally, once an Encounter: your Damage Attribute on their attacks in that Frozen Turn (True God of Time (7))." },
  // Spirit Control's Traits.
  { key: "attack.freeOnce", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Once an Encounter, an Attacking Maneuver without paying its Ki Point Cost - its Ki Wager still paid - asked (Spiritual Apprentice (7))." },
  { key: "wound.quarterKiCost", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Wound 1/4 of the Attacking Maneuver's Ki Point Cost before any reductions (Spiritual Elite (2))." },
  { key: "timeControl.noDrain", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Time Control (4)'s Life Points at the start of the turn not lost - Dominion Over Time (4)." },
  // Time-Skipper's Beyond the Time.
  { key: "timeSkip.freeVsLower", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "An Attacking Maneuver through Time-Skip at an Opponent of an equal or lower Power Level: Time-Skip's Ki given back (chat.mjs timeSkip) - (4)." },
  { key: "timeSkip.anySquare", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "The Movement through Time-Skip, once an Encounter: anywhere, then the Basic Attack - Simple, no Ki Wager, hitting - asked (chat.mjs timeSkip) - (5)." },
  { key: "timeSkip.lethal", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "An Attacking Maneuver through Time-Skip, once an Encounter: its Damage Category Lethal, never reduced, asked (chat.mjs timeSkip) - (6)." },
  // Ki past the Maximum; dice and Wound put on one attack as it is declared; Golden Oozaru's Size.
  { key: "fullAwakening.doubleLife", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "The Life Points the Full Awakening Maneuver gives back doubled (transformations.mjs fullAwakening)." },
  { key: "ki.overMax", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Your Ki Points may exceed your Maximum: nothing regained is held to it (`ki.ceiling`) - Unlimited Power (4)." },
  { key: "attack.strikeDice", phase: PHASES.REACTIVE, kind: D, ops: ["add-dice"],
    doc: "Answering its declaration: dice on this Attacking Maneuver's Strike Roll (use-maneuver.mjs momentDice) - Crimson Sacrifice (5)." },
  { key: "attack.woundDice", phase: PHASES.REACTIVE, kind: D, ops: ["add-dice"],
    doc: "Answering its declaration: dice on this Attacking Maneuver's Wound Roll - Crimson Sacrifice (5)." },
  { key: "attack.woundAdd", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Answering its declaration: so much on this Attacking Maneuver's Wound Roll - Crimson Sacrifice (5)'s G(T)." },
  { key: "attack.strikeAdd", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Answering its declaration: so much on this Attacking Maneuver's Strike Roll - Saiyan Inheritance (4)'s Inherited Resolve." },
  { key: "targeted.counterGuard", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Targeted by an Attacking Maneuver: for a Counter Action, so much on your Combat Rolls and Soak Value for it - a box in Declare "
       + "Defense (chat.mjs counterGuardOption) - Saiyan Inheritance (4)'s Inherited Freedom." },
  { key: "punchingDown.asColossal", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Your Size Category Colossal for Punching Down (chat.mjs punchGap) - Golden Beast (2), in the Raging or Superior State." },
  { key: "wound.punchSizes", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "An attack all of whose targets qualify for Punching Down: 1(T) on its Wound for each Size Category you are larger than the largest, "
       + "a row of the attack window (chat.mjs postAttackOffers) - Golden Beast (5), with 6+ Battle Born." },
  // The Destruction Profile's, and what goes with it.
  { key: "profile.destruction", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Access to the Destruction Profile." },
  { key: "wound.minimumNatural", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "The least Natural Result of your Wound Rolls (chat.mjs rollSide), as `strikeDodge.minimumNatural` is the others'." },
  { key: "surging.everyFocus", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "All Opponents are your Focus for the effects of the Surging State (maneuvers.mjs isFocusOf): none picked as it is entered." },
  { key: "damagedOpponent.first", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Something of theirs answers Damage once an attack, however many Opponents it deals it to (`firstDamaged`): which attack it was is kept "
       + "(chat.mjs firstDamagedBy)." },
  // Time Power's Traits.
  { key: "profile.time", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Access to the Time Profile - Time Control (1)." },
  { key: "profile.barrierBlow", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Access to the Barrier Blow Profile." },
  { key: "multiProfile.barrierBlow", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A Signature Technique, once an Encounter: Multi-Profile with the Barrier Blow Profile, asked (use-maneuver.mjs timeProfileMulti)." },
  { key: "barrier.wound", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Wound Roll of the Barrier Unique Ability (chat.mjs barrierParts)." },
  { key: "multiProfile.time", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A Signature Technique, once an Encounter: Multi-Profile with the Time Profile, asked (use-maneuver.mjs timeProfileMulti) - Time Control (3)." },
  { key: "multiProfile.timeMore", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "multiProfile.time once a Round and twice an Encounter instead - Dominion Over Time (3)." },
  { key: "combatRolls.vsSlowed", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Combat Rolls against an Opponent suffering from the Slowed Combat Condition (chat.mjs tacticianParts) - The Frozen Time (1)." },
  { key: "timeFreeze.extraAction", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Actions more for the Frozen Turn of the Time Freeze Unique Ability (chat.mjs postTimeFreeze) - The Frozen Time (3)." },
  // Any Counter Maneuver without its Counter Action (chat.mjs payCounter).
  { key: "counter.free", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Answering counter-maneuver: this Counter Maneuver used without spending its Counter Action(s) - which one, and the Defend's "
       + "Option, by counterManeuver(id) and defendingWith(option) (chat.mjs payCounter)." },
  // Drunken Fist's, Feral Fist's, Wrathful's, Enraged's, Seething Fury's Traits.
  { key: "dodge.botchCritical", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A Botch on a Dodge Roll a Critical instead, its Natural Result as it is (chat.mjs rollSide) - Unpredictable Combat (3)." },
  { key: "exploit.mayDecline", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Triggering an Exploit Maneuver, once a Round: not, asked (chat.mjs offerExploits) - Unpredictable Combat (6)." },
  { key: "stacksOnRoll.toppling", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "An attack made at an Opponent: Toppling spent, a row of the attack window - 1(T) a stack on its Strike and Wound (chat.mjs postAttackOffers) - "
       + "Power of the Bottle (4)." },
  { key: "surgency.halfMight", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "1/2 of your Might on your Surgency - Power Redefined (5) (actor-character.mjs)." },
  { key: "wound.vsInferior", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to a Wound Roll against this Round's Inferior - Parasitic Transformation (3) (chat.mjs superiorityParts)." },
  { key: "damageReduction.vsInferior", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Damage Reduction against this Round's Inferior's attack - Parasitic Transformation (4)." },
  { key: "evilPoints.woundCategory", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "5(bT) Evil Points spent on the Wound Roll through Power of Evil (2): that attack's Damage Category 1 higher, asked, once a Round - Controlled Dark Ki (5)." },
  { key: "evilPoints.reductionCategory", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "5(bT) Evil Points spent through Power of Evil (3): that attack's Damage Category 1 lower for you, once a Round - Controlled Dark Ki (6)." },
  { key: "stacksOnRoll.speedBlitz", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Targeted by an attack: a stack of Speed Blitz on the Dodge Roll, a box of Declare Defense - 2(T) (chat.mjs dodgeStackRows) - Chosen by the Speed (3)." },
  { key: "strike.vsEnemy", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to your Strike Rolls against your Enemy - Burning Hatred (1)'s (Burning Brilliantly (1); chat.mjs enemyStrikeParts)." },
  { key: "unique.actionLess", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Once an Encounter, a Unique Ability that is a Standard Maneuver for 1 Action less - an Instant Maneuver where that leaves none: the Unique Abilities "
       + "tab's mode (Circle of Light (3); use-maneuver.mjs marvelousMode)." },
  { key: "unique.anyInstant", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Once a Round, a Unique Ability that is a Standard Maneuver of 1 Action as an Instant Maneuver - the Unique Abilities tab's mode, as Marvelous "
       + "Magic (4)'s, of any type (Freezing Tactics (1); use-maneuver.mjs marvelousMode)." },
  { key: "soakValue.whileHit", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Answering being hit: so much more Soak Value for that Attacking Maneuver (Shining Evolution (3); chat.mjs whileHitSoakFor)." },
  { key: "attack.damageAttributeHalved", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Answering its declaration: the Damage Attribute halved for this Attacking Maneuver, rounded down (Shining Evolution (4); chat.mjs woundBase)." },
  { key: "strike.vsFocus", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to a Strike Roll at your Focus - the Surging State's - Rampant Beast (4) (chat.mjs focusStrikeParts)." },
  { key: "combatRoll.naturalUpBonus", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to a Combat Roll whose Natural Result `combatRoll.naturalUp` raised - Potential of the Form (3)." },
  { key: "wound.chargeForStackAlways", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "`wound.chargeForStack.<resource>` without its once a Round - once an attack all the same: an Energy Charge to each." },
  { key: "feral.signatureOnce", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Once an Encounter, the Signature Technique Maneuver in the Feral State, Wild (1) ignored for it (maneuvers.mjs askFerocious)." },
  { key: "feral.signatureAlways", phase: PHASES.TIER, kind: F, ops: ["allow"],
    doc: "The Signature Technique Maneuver in the Feral State, Wild (1) ignored for it (states/feral.dbu reads it)." },
  { key: "strike.declareBotch", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Once an Encounter, a Strike Roll of yours a Botch Result after rolling it, an Energy Charge on that attack if it still hits - Fury Infusement (6) (chat.mjs NUDGERS)." },
  { key: "wound.declareCritical", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Once an Encounter, a Wound Roll of yours a Critical Result after rolling it, Calm (2) ignored for it - Focused State of Mind (6) (chat.mjs NUDGERS)." },
  { key: "analysis.extraTargets", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Opponents more the Analysis Maneuver may target, asked - Chosen by the Mind (2) (chat.mjs askAnalysisPlan)." },
  { key: "clash.scholarshipInstead", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A Might or Saving Throw Clash an Opponent opened: Scholarship in place of what it rolls with, asked, once a Round - Chosen by the Mind (4) (chat.mjs scholarshipInstead)." },
  { key: "powerFlare.wound", phase: PHASES.LATE, kind: N, ops: ["add"],
    doc: "Added to the Wound Roll of the Defend's Power Flare option - Chosen by Power (6)'s Might, held on its mark." },
  { key: "studied.allyGaze", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "What the Allies you Studied get on their Wound Rolls and Surgency - Glowing Gaze (5) (actor-character.mjs studiedGaze)." },
  { key: "attack.takeForAlly", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Once a Round, an adjacent Ally targeted by an attack with no AoE: its target instead of them, a button on its card - Chosen by Durability (5) (chat.mjs stepInButtons)." },
  { key: "signature.asCounter", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Your Signature Techniques Counter Maneuvers for your effects - Prismatic Light (2) (use-maneuver.mjs)." },
  { key: "ragingTalent.lifeAsKi", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Life Points a Raging Talent of yours takes regained as Ki Points - Fury Infusement (4) (chat.mjs ragingLifeAsKi)." },
  { key: "clash.winInstead", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Answering `clash-lost`: that Clash won instead (chat.mjs lostClashWon)." },
  { key: "attack.damageAttributeAgain", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Answering its declaration: your Damage Attribute so many times more on this Attacking Maneuver - Bulging Strength (3) (chat.mjs declaredSlots)." },
  { key: "attack.hits", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Answering its declaration: this Attacking Maneuver hits its targets automatically - Standing at the Peak (8) (chat.mjs declaredSlots)." },
  { key: "attack.lethal", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Answering its declaration: this Attacking Maneuver's Damage Category Lethal, not to be reduced - Instant Kill (chat.mjs declaredSlots)." },
  { key: "stacksOnRoll.ferocityDodge", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Targeted by an Opponent's attack: Ferocity on the Dodge Roll, a row of Declare Defense - 1(T) a stack (chat.mjs dodgeStackRows) - Mad Dog Attack (6)." },
  { key: "stacksOnRoll.ferocityWound", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Hitting an Opponent, once a Round: Ferocity on the Wound Roll, in its window - 1(T) a stack (chat.mjs ferocityOnWound) - Mad Dog Attack (7)." },
  { key: "punchingDown.sameSize", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Punching Down applied to every Character of your Size Category or lower (King's Standing (1); chat.mjs punchingLeast)." },
  { key: "size.asGigantic", phase: PHASES.TIER, kind: F, ops: ["allow"],
    doc: "Your Size Category Gigantic for Punching Down, your Melee Range and your Soak Value (Divine Shadow)." },
  { key: "kiEntity.held", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A Ki Entity of yours may stand: without it, it is gone (bubble.mjs kiEntityOf)." },
  { key: "punchingDown.sizeSteps", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Your Size Category so many larger for Punching Down (chat.mjs) - Compressed Oozaru (2)'s G." },
  { key: "conditions.guardDownHidden", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Your Guard Down no Combat Condition for your Opponents' effects (chat.mjs conditioned) - Directed Anger (1)." },
  { key: "superProfileOffer.favored", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "The Favored Technique, once an Encounter: All Out or Complete Annihilation offered on it - its KP paid, its Prerequisite still "
       + "applying (use-maneuver.mjs grantedSuperProfile) - Sign of Mastery (6)." },
  { key: "favoredTechnique.strike", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Favored Technique's Strike Roll (technique-attack.mjs) - Sign of Mastery (1)." },
  { key: "favoredTechnique.wound", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Favored Technique's Wound Roll (technique-attack.mjs) - Sign of Mastery (1)." },
  { key: "favoredTechnique.chargeCategory", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Dice Categories the Favored Technique's Energy Charges are raised by (technique-attack.mjs techniqueAttack) - Sign of Mastery (2)." },
  { key: "favoredTechnique.ignoreDisadvantage", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "One of the Favored Technique's Disadvantages ignored for an attack, chosen, once a Round (technique-use.mjs, use-maneuver.mjs "
       + "askTechniqueDeclaration) - Sign of Mastery (4)." },
  { key: "favoredTechnique.techniquePoints", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Technique Points more, as many as the Favored Technique's TP Cost (actor-character.mjs) - Technique Dedication (3)." },
  { key: "superProfileOffer.favoredCharged", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "The Favored Technique with 3+ Energy Charges, once an Encounter: Complete Annihilation offered on it (use-maneuver.mjs "
       + "grantedSuperProfile) - Technique Dedication (4)." },
  { key: "favoredTechnique.afterCharges", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Your turn ended with 3+ uses of Energy Charge on the Favored Technique: that Technique out of sequence, once an Encounter (chat.mjs "
       + "favoredTurnEnd) - Sign of Mastery (5)." },
  { key: "superProfileOffer.desperate", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "An Attacking Maneuver, once an Encounter: All Out or Complete Annihilation offered on it - its KP paid, its Prerequisite still "
       + "applying (use-maneuver.mjs grantedSuperProfile) - That Actually Hurt! (4)." },
  // Kaioken's, Doping's Traits.
  { key: "life.noRegain", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "No Life Points regained: no write raises them (combat.mjs) but a Defeat stood up from by force, or what says it ignores this "
       + "(`regainAnyway`) - Crimson Sacrifice (1)." },
  { key: "lifeOnWound.upToKiCost", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Making an Attacking Maneuver: Life Points up to its Ki Point Cost, as much on its Wound Roll; more than 8(bT) of them once an "
       + "Encounter, an Energy Charge too - rows of the attack window (chat.mjs postAttackOffers) - Dangerous Amplification (2)(4)." },
  // Autonomous Ultra Instinct's and True Angel's Traits.
  { key: "strikeDodge.minimumNatural", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "The least Natural Result of your Strike and Dodge Rolls (chat.mjs rollSide) - Angelic Technique (3), Sharpened Instinct (3)." },
  { key: "mindful.tranquilInstead", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "In the Realm of Angels (3)'s Tranquil level of the Mindful State instead of Zen - Sharpened Instinct (2)." },
  { key: "exploit.onlyGuardDown", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "You trigger no Exploit Maneuver unless suffering from Guard Down or Impediment (chat.mjs offerExploits) - In the Realm of Angels (1)." },
  { key: "incoming.evadeAll", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Every Attacking Maneuver that targets you dodged, whatever the Dodge Roll - not one of a Character in the Determined State "
       + "(chat.mjs, as the hit is decided) - Angelic Trumpets'." },
  { key: "hit.notHitOnce", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Hit by an Attacking Maneuver, once a Round: not hit instead, offered on its card - an Absolute Attack's usual effects not "
       + "applied either - Law-Defying Battle (4)." },
  { key: "attack.determined", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Answering its declaration: this Attacking Maneuver made in the Determined State - it hits automatically, no turn skipped "
       + "(use-maneuver.mjs) - Law-Defying Battle (5)." },
  { key: "superProfileOffer.completeAnnihilation", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A Signature Technique, once a Round: the Complete Annihilation Super Profile offered on it - its KP paid, its Prerequisite "
       + "still applying (use-maneuver.mjs grantedSuperProfile) - Law-Defying Battle (7)." },
  // Evil Aura's and Evil Saiyan's Traits.
  { key: "evilPoints.onWound", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Making an Attacking Maneuver: up to 5(bT) Evil Points, as much on its Wound Roll - a row of the attack window (chat.mjs postAttackOffers) - Power of Evil (2)." },
  { key: "evilPoints.onReduction", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Targeted by an Attacking Maneuver: up to 5(bT) Evil Points, as much Damage Reduction against it - a row of Declare Defense (chat.mjs "
       + "evilGuardOption) - Power of Evil (3)." },
  { key: "wound.tenthWager", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "The Wound Roll of an Attacking Maneuver with a Ki Wager of 1/10th of the Max Capacity or more (chat.mjs) - Villainous Form (4)'s G(T)." },
  { key: "surging.noFatigue", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "The Surging State's 2nd effect ignored: no Fatigued as it ends (its `surgingSpared`) - Focused Evil (2)." },
  { key: "berserk.clash", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Hit with a Physical Attack with no AoE by a Saiyan not Mindful, once a Round: a Clash (Cognitive) asked - won, they enter the "
       + "Berserk State (chat.mjs berserkClash) - Dark Saiya Power (4)." },
  { key: "burst.battleBorn", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Its Burst Limit used: a stack of Battle Born too, read by the Burst Limit's own script - Evil of Legend (5)." },
  // Perfection's Perfect Traits.
  { key: "exploit.whenTargeted", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "How many times a Round an Opponent's Attacking Maneuver aimed at you triggers your Exploit (chat.mjs offerTargetedExploits)." },
  { key: "watcher.forgoLife", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Skill of the Watcher (4): its Life Points forgone for twice its Ki Points, asked (chat.mjs watcherRegain)." },
  { key: "watcher.divineKi", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Skill of the Watcher (4)'s Ki Points regained in the God Ki State: as many Divine Ki Points, asked (chat.mjs watcherRegain)." },
  { key: "watcher.surgencyFromBruised", phase: PHASES.TIER, kind: F, ops: ["allow"],
    doc: "A Surgency given below the Injured Health Threshold, given below the Bruised one instead - read by the script that gives it." },
  { key: "power.focused", phase: PHASES.TIER, kind: F, ops: ["allow"],
    doc: "Your stacks of Power are stacks of Focused Power: still Power for whatever reads or spends them, but with no most, no clock of their "
       + "own and none of the Power Up Maneuver's Combat Rolls and Max Capacity (power-up.dbu, durations.mjs edgeReached, effects/traits.mjs "
       + "resourceCeiling, the sheet's name for them) - All-Out Power's." },
  { key: "steamCloud.magnitude", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "How many Magnitudes larger Steaming Fury (2)'s Sphere is - Scalding Assault (2)'s 1 (chat.mjs steamCloud)." },
  { key: "extraPower.everyRound", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A stack of Power more given once a Combat Encounter, given once a Round instead - read by the script that gives it." },
  { key: "allOut.tireless", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "No Fatigued from leaving the Superior State an effect entered - read by the script that gives it." },
  { key: "godKi.always", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Always in the God Ki Special State: entered whenever it is not had, and left with the effect (always-states.mjs)." },
  { key: "godKi.enterSurging", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "The Surging State in place of the God Ki State, asked, where a script that enters it reads this." },
  { key: "frozenTurn.action", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Answering Time Freeze's declaration: so many Actions more in that Frozen Turn (chat.mjs postTimeFreeze)." },
  { key: "criticalTarget.woundArmed", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The Critical Target of an Armed Attack's Wound Roll (chat.mjs rollSide)." },
  { key: "critical.woundArmed", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "An Armed Attack's Wound Roll, where it scores a Critical Result (chat.mjs rollSide)." },
  { key: "strike.charged", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Strike of an Attacking Maneuver with 1 or more Energy Charges (chat.mjs strikeParts)." },
  { key: "strike.force", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Strike of an Attacking Maneuver whose Damage Attribute is Force (chat.mjs madeWithForce)." },
  { key: "combatRecovery.oneActionUnexploited", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Combat Recovery used with only 1 Action, once an Encounter: no Exploit from it, asked (chat.mjs offerExploits)." },
  { key: "minions.keptAtOne", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Your Minions an Attacking Maneuver would Defeat, once an Encounter: their Life Points 1 instead, asked (chat.mjs minionKeptAtOne)." },
  { key: "attack.natural", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Answering its declaration: added to the Natural Result of its Strike and Wound Rolls (chat.mjs declaredSlots)." },
  { key: "weapon.designNatural", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Natural Result of the Strike and Wound Rolls made with the Weapon a Trait had you design (gear.mjs designNatural)." },
  { key: "wound.copied", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Wound Rolls of your Copied Techniques (chat.mjs woundParts)." },
  { key: "adaptationWound.extraDice", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Answering adaptation-on-roll on a Wound Roll: the Tier of Power Extra Dice once more on it (chat.mjs rollSide) - Mixed S-Cells (4)." },
  { key: "weapon.noDesignPenalty", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "The Weapon a Trait had you design (`grantsWeaponDesign`) takes no Weapon Penalty (gear.mjs weaponAttack)." },
  { key: "attack.categoryUp", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Answering its declaration: so many Damage Categories more on this Attacking Maneuver (chat.mjs momentCategoryOf)." },
  { key: "attack.lethalWound", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "With `attack.categoryUp`: so much on its Wound Roll instead, where it was Lethal already (chat.mjs alreadyLethalParts)." },
  { key: "empowered.offersAt", phase: PHASES.LATE, kind: N, ops: ["add"],
    doc: "Given that many Ki Points or more through an Empower: the Hype or the Power Up Maneuver out of sequence, on its card, once a Round (Power of "
       + "Love (7); chat.mjs empoweredOffers)." },
  { key: "counterCharges.max", phase: PHASES.REACTIVE, kind: N, ops: ["set"],
    doc: "Answering its declaration: Energy Charges for Counter Actions, one each - how many, asked, up to this (chat.mjs counterCharges)." },
  { key: "worldForging.categories", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Difficulty Categories beyond Qualified World Forging counts more than it passed (chat.mjs forgedHardness)." },
  { key: "worldForging.hardnessMost", phase: PHASES.CORE, kind: N, ops: ["set", "min"],
    doc: "The most a Feature made through World Forging may have of Hardness Rank, where more than its own (chat.mjs forgedHardness)." },
  { key: "worldForging.reinforce", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A Counter Action on World Forging's card: the Feature's Life Points 1/2 of your base Tier of Power more (chat.mjs forgeButtons)." },
  { key: "worldForging.telekinesis", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "A Counter Action on World Forging's card, once a Round: Telekinesis at that Feature as an Instant (chat.mjs forgeButtons)." },
  { key: "critical.rollBonus", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "A Combat Roll's Dice Score where it scores a Critical Result (chat.mjs rollSide) - Critical Perfection (1)'s 1(T)." },
  { key: "combatRoll.naturalUp", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "How many times a Round a Combat Roll's Natural Result may go 1 higher after seeing it, offered on the attack's card (chat.mjs "
       + "NUDGERS) - Critical Perfection (2)'s once." },
  { key: "basicAttack.adaptationDodge", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Hit by a Basic Attack of one not Determined, once an Encounter: your maximum number of Adaptation Points spent to dodge it "
       + "instead, offered on its card - an Absolute Attack's Wound Roll not applied either (Perfect Defense (2))." },
  { key: "adaptation.ultimateCharge", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "3+ Adaptation Points spent on an Ultimate Signature Technique's Wound Roll, once an Encounter: an Energy Charge's dice on it, "
       + "asked (chat.mjs rollSide) - Perfect Offense (2)." },
  // Monster Form's Traits.
  { key: "monster.highSpeedWound", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "An attack made after moving your Boosted Speed this Combat Round, once a Round: the Wound 1/2 of your Boosted Speed, a row of the "
       + "attack window (Monstrous Ascension (4), High Speed chosen)." },
  { key: "strike.vsLower", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Strike Rolls where every target is below a lower Health Threshold than you (Violent Monster (2))." },
  // Super Demon's Traits.
  { key: "punchingDown.category", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Punching Down's Extra Dice so many Dice Categories larger - d6, d8, d10, d12 (Gigantic Demon, Accelerated Growth (1))." },
  { key: "favored.kiCost", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "The Ki Point Cost of an attack of a Favored Element (Elemental Demon - Demon Realm Elite (4): -2(T))." },
  { key: "demonicBattle.powerUp", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Inflicting a Combat Condition on an Opponent, once a Round: the Power Up out of sequence, asked (Demonic Battle (5))." },
  { key: "demonicPower.asActions", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Demonic Power spent as Actions for a Magical Unique Ability of 1 Action, once a Round, asked (Demon Realm Elite (3))." },
  { key: "pressure.bonus", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "The Pressure Check's Dice Score (Fallen Idol's Superiority (3))." },
  { key: "pressure.makyanAction", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Demons of the Makyo Star (4) taken on a Pressure Check, once a Round: 2 more off it - succeeding, an Action (Makyan Might (5))." },
  { key: "handOff.superior", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Combat Condition handed to an Opponent by Fallen Idol (4), once an Encounter: Superior till the start of your next turn (Fallen Idol's "
       + "Superiority (5))." },
  { key: "demonicPressure.keepOnce", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "At the start of your turn, once an Encounter: Demonic Pressure (3) ignored - your Demonic Power and Fatigue kept, asked (Fiendish Evolution (2))." },
  { key: "fiendish.mastered", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Fiendish Power (6) as Fiendish Mastery (3) writes it - its own once an Encounter set aside." },
  // Pure Form's Traits.
  { key: "size.soakPunchAsMedium", phase: PHASES.TIER, kind: F, ops: ["allow", "set"],
    doc: "Smaller than Medium: Medium for your Soak Value's Size and for Punching Down (Erratic Majin (4))." },
  { key: "initiative.chaosNudge", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Initiative rerolled after this Round's Chaos Die: its Dice Score up or down by half that die (rounded up)(bT), asked (Directed Chaos (3))." },
  { key: "chaos.keepOnEvolved", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Entering an Evolved Stage of Pure Form: Erratic Majin (1) ignored (Controlled Chaos (4))." },
  { key: "chaos.halveDamage", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Damage from an Attacking Maneuver: a stack of Channeled Chaos spent to halve it, asked in Take Damage (Pure Chaos (5))." },
  // How many times more the Surge Maneuver's Surge gives its Life or Ki Points back - written at the surge-maneuver Moment, read where the
  // Surge is worked out (chat.mjs takeSurge): Evolutionary Peak (4)'s "double the amount", 1.
  // How much a Damage about to be taken is lowered by - written at the damage-cut Moment, read in Take Damage (chat.mjs dealDamageWindow).
  { key: "damage.cut", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Damage from an Attacking Maneuver lowered by this, ticked in Take Damage's Before the Damage (Unending (3))." },
  { key: "damage.raise", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Damage an Opponent is about to take raised by this, a button on the attack's card (chat.mjs nearDamageButtons - Renegade (3))." },
  { key: "surge.regainedTimes", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Times more of what the Surge Maneuver's Surge gives back (chat.mjs takeSurge)." },
  { key: "surge.healingReroll", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Healing Surge rerolled after seeing it, once a Round, asked (Chaotic Entity (2))." },
  // Oozaru's Traits.
  { key: "battleBorn.divineInstead", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Song of Hope (1): Born for Battle (1)'s stack may be a stack of Divine Battle Born instead - offered beside Strike, Dodge and Wound "
       + "(born-for-battle.dbu reads it with flagged)." },
  { key: "regain.none", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "No Life, Ki or Divine Ki Points regained - no write raises them (combat.mjs registerDefeatHooks) - Radiant God (4)'s." },
  { key: "clash.cognitiveTwice", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Clash an Opponent opened, answered with your Cognitive Save: that side rolled twice, the higher kept (chat.mjs CLASH_ROLLS.save) - "
       + "Will of the Warrior (1)'s." },
  { key: "raging.superiorForKi", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "An effect's Ki Points for the Raging State may buy the Superior State instead, for more (the script's enterStateForKi) - read by the "
       + "script as `flagged` - Proud Heritage (4)'s." },
  { key: "embers.double", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Awoken Embers (4)'s Divine Ki Points as your turn begins twice as many - Saiyan God (5)'s, in the Blazing God State (read there)." },
  { key: "surge.kiAsHealing", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Red Flame of Life (4): a Ki Surge an effect names may be a Healing Surge instead - asked (chat.mjs takeSurge)." },
  { key: "battleBorn.woundOnly", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Every stack of Battle Born gained put on the Wound Rolls, not asked (Furious Beast (4)) - not with battleBorn.free." },
  { key: "battleBorn.free", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Furious Beast (4) ignored (Monkey Mayhem (2))." },
  // Super Saiyan's Traits.
  { key: "attack.halfDivineWager", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "This attack: half the Divine Ki Points wagered on it added to its Wound Roll (chat.mjs halfWagerParts) - Blue Flame of Power (4)'s." },
  { key: "attack.freeWager", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "This attack: a Ki Wager as large as its Ki Point Cost, not paid for (use-maneuver.mjs, its `freeWager`) - a Ki Wager to every effect "
       + "that reads one, kept apart (`wagerUnpaid`) where Ki spent on a Ki Wager or Divine Ki wagered is read (chat.mjs halfWagerParts) - "
       + "Blazing God (2)'s." },
  { key: "attack.fullWager", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Every Attacking Maneuver of yours with the Full Wager Advantage - its Ki Wager limited by your remaining Capacity alone (Limitless (1))." },
  { key: "kiRegain.halved", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Ki Points regained through Ki Surges and Combat Recovery halved (Limitless (3)) - not with kiRegain.kept." },
  { key: "kiRegain.kept", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Limitless (3)'s halving ignored (Even Further Beyond (2))." },
  // Full Power Super Saiyan's Traits.
  { key: "battleBorn.reduction", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Hit by an Attacking Maneuver: Damage Reduction 1(T) for every 2 stacks of Battle Born, asked - a stack lost once it is over (Full "
       + "Power of the Super Saiyan (3))." },
  { key: "battleBorn.wound", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Hitting an Opponent: the Wound Roll 1(T) for every 2 stacks of Battle Born, asked - a stack lost once it is over (Full Power of the "
       + "Super Saiyan (4))." },
  { key: "divineKi.halfMore", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Maximum Divine Ki Points half again (God of a Domain (2))." },
  { key: "clash.vsOpponent", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Might and Saving Throws for a Clash an Opponent opened at you (Ascended Divine Magic (3))." },
  // Metamorphosis's Traits (traits/transformations/forms/alternate/*-suppression, true-form).
  { key: "legend.extraD6", phase: PHASES.LATE, kind: N, ops: ["add"],
    doc: "That many d6 more on Legend Realized's roll (Suppression of Power (5): 1d6(T))." },
  { key: "attack.damageCategory.signature", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Damage Categories up for your Signature Techniques, as they are declared (Overwhelming Strike (1))." },
  { key: "wound.signaturePerCategory", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "More Wound on your Signature Techniques for each step of their Damage Category as declared - Standard 1, Direct 2, Lethal 3 "
       + "(Overwhelming Strike (2), the user's)." },
  { key: "attack.beyondLethalPierce", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "An Attacking Maneuver whose Damage Category as declared goes beyond Lethal may ignore every target's Damage Reduction, a row "
       + "of the attack window, once a Combat Encounter (Coup de Grace (4), the user's)." },
  { key: "overwhelmHeal.ki", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Life Points regained by Overwhelm spent (Suppression of Power (6)) give Ki Points too, half as many (Mutant's Resilience (1))." },
  { key: "overwhelm.endSpend", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "At the end of your turn, once an Encounter: all your Overwhelm spent for 3(bT) Life Points each - asked in a window before it is lost "
       + "(Overwhelming Mutant (3), the user's)." },
  { key: "overwhelm.endKeep", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "At the end of your turn, once an Encounter: your Overwhelm kept - Overwhelming Fighter (2) not triggered - asked in a window "
       + "(Overwhelming Mutant (4), the user's)." },
  { key: "legend.extra", phase: PHASES.LATE, kind: N, ops: ["add"],
    doc: "Life and Ki Points more from Legend Realized (Monstrous Ascension (2): half the chosen Attribute's Modifier)." },
  { key: "legend.double", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "Legend Realized's Life and Ki Points doubled, by itself (Percentage of Power (3))." },
  { key: "legend.carried", phase: PHASES.CORE, kind: F, ops: ["allow"],
    doc: "`legend.double` had as a Transformation is left by itself, kept for the Form entered through the Transformation Maneuver that leaving it "
       + "gave, once a Combat Encounter (Unleash Your Power (2); chat.mjs leaveForPower)." },
  { key: "legend.narrativeDouble", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Legend Realized's Life and Ki Points doubled, asked as it is applied, once a Combat Encounter (Narrative Transformation (2))." },
  { key: "stress.lifeForTwo", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Stress Test into a Transformation with the Super Saiyan Form Aspect failed by 2 or less: 1/10th of your Maximum Life Points "
       + "for +2, asked after the roll (Unstoppable Legend's)." },
  { key: "stress.oneMore", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Stress Test into an Enhancement through the Transformation Maneuver failed by 1: passed, asked after the roll, once a Combat Encounter "
       + "(Enhancement Swap (2); chat.mjs stressOneMore)." },
  { key: "transform.enhancementSwap", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "An Enhancement left through the Revert Maneuver: the Transformation Maneuver out of sequence into another one, offered on its card, once a "
       + "Combat Round (Enhancement Swap (1); chat.mjs enhancementSwap)." },
  { key: "stress.desperate", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Stress Test failed: your Life Points halved for 1 on its Dice Score for every Health Threshold you are then below - the Steadfast "
       + "Checks of those crossed passed, no Reduced Momentum - asked where it makes it, once a Combat Encounter (Desperate Transformation (2); "
       + "chat.mjs desperateHalving)." },
  { key: "stressBonus.noThresholdPenalty", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "The Stress Bonus not lowered by Health Threshold Penalties - the Steadfast failures (Under Pressure (1); actor-character.mjs)." },
  { key: "transform.enhanced", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Into a Form, 2 Actions more for its Stress Test Requirement 2 higher and its Attribute Modifier Bonus (FO/MA) 2(T) higher until it "
       + "is left or not entered - a tick in the Transformation Maneuver's window, once a Combat Encounter (Enhanced Transformation (2))." },
  { key: "inspiring.aura", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Allies on a Square adjacent to you: Wound Rolls 1(T) - your Tier (Inspiring Transformation (1); actor-character.mjs allyWound)." },
  { key: "overwhelming.aura", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Opponents on a Square adjacent to you: Soak Value 1(T) lower - your Tier (Overwhelming Transformation (1); actor-character.mjs "
       + "opponentSoak)." },
  { key: "heartbeat.stressBonus", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "The Stress Bonus counted higher for whether Heartbeat may be used (Powerful Heartbeat (2); transformations.mjs heartbeatRefused)." },
  { key: "heartbeat.charge", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Transformation entered through Heartbeat in your Attacking Maneuver's Strike window: an Energy Charge on it, asked, once a Combat "
       + "Encounter (Powerful Heartbeat (3); chat.mjs attackerStage)." },
  { key: "stress.rescue", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "A Stress Test failed may be passed instead, once a Combat Encounter (Divine Fusion Method (5); chat.mjs postTransformation)." },
  { key: "wound.fusedTechnique", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Added to the Fused Technique's Wound Roll once for each Fused Character (Shared Heritage (4); chat.mjs twoWorldsWoundParts)." },
  { key: "fusion.ownPartner", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Its own Partner (Power of Friendship (3); effects/conditions.mjs partnerOf)." },
  { key: "fusion.ownRival", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Its own Rival (The Mightiest Fusion (3); effects/conditions.mjs rivalOf)." },
  // Employed for Size (Afterlife Officials (4)): the same.
  { key: "employed.sizeAsLarge", phase: PHASES.TIER, kind: F, ops: ["allow", "set"],
    doc: "Large for the Defense Value from the Size Category and for Punching Up, at Enormous or larger (Employed for Size's)." },
  // Arrogant and Unstoppable (2): "treat yourself as if you are in the Healthy Health Threshold for all of your effects".
  { key: "threshold.asHealthy", phase: PHASES.TIER, kind: F, ops: ["allow", "set"],
    doc: "Healthy wherever an effect of yours asks the Health Threshold (conditions.mjs belowThreshold, trulyHealthy)." },
  { key: "threshold.healthyInSuperior", phase: PHASES.TIER, kind: F, ops: ["allow", "set"],
    doc: "In the Superior State, Healthy as well wherever an effect asks the Health Threshold (conditions.mjs belowThreshold)." },
  { key: "actions.perRound", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Actions gained each Combat Round." },
  { key: "actions.remaining", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Actions left this round. Changed as they are spent or taken away." },
  // Both Speeds at once. "Reduce your Speeds and Defense Value by 2(WT)" names them
  // together, and there is no reason for a file to know how many there are.
  //
  // Applied outside the two named ones, so a halving written here lands on the finished
  // Speed - the same shape `save.all` has.
  { key: "speed.all", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Both Speeds. Applied after the one named for a single Speed." },
  { key: "speed.normal", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Speed." },
  { key: "speed.boosted", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Boosted Speed." },

  // --- Damage ------------------------------------------------------------------
  { key: "attack.energyCharges", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC, clamp: [0, 7],
    doc: "Energy Charges on this Attacking Maneuver. Never more than seven." },
  { key: "damage.category.shift", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Steps the Damage Category of your attack. Summed first, clamped last." },
  { key: "incoming.damage.category.shift", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Steps the Damage Category of attacks made against you." },
  { key: "wound.total", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "The finished Wound Roll, after it is rolled. Guard halves this." },
  { key: "wound.dice", phase: PHASES.REACTIVE, kind: D, ops: ["add-dice"],
    doc: "Dice added to the Wound Roll, as an Energy Charge does." },
  { key: "damage.dealt", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Damage you deal, once Soak has been taken off." },
  { key: "incoming.damage", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC,
    doc: "Damage you receive. Not asked at all when the Wound Roll less your Soak Value "
       + "and Damage Reduction came to nothing: there is no Damage then, so there is "
       + "nothing here to change - an effect that increases what you take takes more of "
       + "something rather than conjuring it." },
  { key: "attack.autoHit", phase: PHASES.CORE, kind: F, ops: ["set"],
    doc: "Your Attacking Maneuvers hit regardless of the Clash. A standing property "
       + "while it lasts - the Determined State - rather than something that happens." },
  { key: "incoming.autoHit", phase: PHASES.CORE, kind: F, ops: ["set"],
    doc: "Attacking Maneuvers aimed at you hit regardless of the Clash, as a Sleeping "
       + "character is." },

  // --- Range -------------------------------------------------------------------
  { key: "range.melee", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Melee Range, in squares." },
  { key: "range.attack", phase: PHASES.CORE, kind: N, ops: NUMERIC, doc: "Attack range, in squares." },
  { key: "area.size", phase: PHASES.REACTIVE, kind: N, ops: NUMERIC, doc: "Area of Effect magnitude." },

  // --- Initiative and turns ----------------------------------------------------
  { key: "initiative.advantage", phase: PHASES.CORE, kind: F, ops: ["set"], doc: "Initiative Advantage." },
  { key: "turn.outOfOrder", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Lets you act outside the Initiative Order." },
  { key: "skipTurn", phase: PHASES.CORE, kind: F, ops: ["set"],
    doc: "Your turn in the Initiative Order is skipped, for as long as this lasts - "
       + "Slowed at three stacks. Read off the prepared character when the turn comes "
       + "round, so it has to be settled by then." },
  { key: "turn.skip", phase: PHASES.REACTIVE, kind: F, ops: ["set"],
    doc: "Skips the turn that is beginning right now, once. Deliberately not the same "
       + "as skipTurn: the Determined State skips one turn and ends in the same breath, "
       + "so a standing property would be gone before it was read." },

  // --- Attacks per round -------------------------------------------------------
  { key: "attacks.free", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Attacking Maneuvers each round before Diminishing Offense begins." },
  { key: "attacks.freeMore", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Stacks of Diminishing Offense not gained, past those attacks - Three Eyes (4)'s first each Combat Round, whatever they are set to (Multiple Arms' 4)." },
  { key: "wrestler.grip", phase: PHASES.CORE, kind: N, ops: ["add"],
    doc: "Size Categories more for Gigantic Grip alone - Wrestler (1)'s 1, Resilient Foe (4)'s 1 (maneuvers.mjs gripDifference)." },
  { key: "plating.mend", phase: PHASES.REACTIVE, kind: N, ops: ["add"],
    doc: "Break Value back on the Natural Armor the Trait that writes it gave - Survivor's Plating, Treacherous Spikes' Quillset (natural-armor.mjs)." },
  { key: "diminishing.offense.perStack", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "What one stack of Diminishing Offense costs your Strike Rolls." },
  { key: "diminishing.offense.penalty", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The penalty from Diminishing Offense as it lands - Angelic Offense halves it." },
  { key: "diminishing.defense.perAttack", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Stacks of Diminishing Defense gained per attack aimed at you." },
  { key: "diminishing.defense.onPhysicalHit", phase: PHASES.CORE, kind: F, ops: ["set"],
    doc: "Once a Combat Round, a Physical Attack that hits gives its target the Diminishing Defense of "
       + "one more Attacking Maneuver - Multiple Arms." },
  { key: "combination.extraRoll", phase: PHASES.CORE, kind: F, ops: ["set"],
    doc: "Once a Combat Round, one more of Combination's follow-up Strike Rolls - Multiple Arms." },
  { key: "basicAttack.asInstant", phase: PHASES.CORE, kind: F, ops: ["set"],
    doc: "Once a Combat Round, the Basic Attack as an Instant Maneuver for 2 Counter Actions - Multiple Arms." },
  { key: "weapons.wielded", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Weapons you can wield at once - two, four in Multiple Arms." },
  { key: "diminishing.defense.reduction", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Taken off the total penalty from Diminishing Defense - Desperate Dodge's." },
  { key: "diminishing.defense.penalty", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The penalty from Diminishing Defense as it lands, after what takes it down - Angelic Defense halves it." },

  // --- Damage Over Time --------------------------------------------------------
  { key: "dot", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Stacks of DOT you hold. Each costs you Life Points at the start of your turn. "
       + "Not a Combat Condition, though it stacks like one." },
  { key: "dot.perStack", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "What one stack of DOT costs at the start of your turn. 1(bT) by default." },

  // --- Super Stacks ------------------------------------------------------------
  // The count is resolved in CORE because everything it feeds - the Soak Value, and
  // the two roll bonuses read off the sheet - is settled from CORE onwards.
  // Settled in the Tier pass, so that how many are had (`superStackCount`) is known as the Attribute Modifiers are worked out - Bulging Strength (1)'s
  // "While you only possess 1 Super Stack, increase the Attribute Modifier Bonus (AG) ... by 1(T)".
  { key: "superStacks", phase: PHASES.TIER, kind: N, ops: NUMERIC,
    doc: "Super Stacks you possess. Never counts for more than 3, however many are "
       + "granted." },
  { key: "superStack.musclePenalty", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The Muscle Penalty your Super Stacks cost your Strike and Dodge Rolls. "
       + "1(bT) per stack, and 1(bT) more at three. Zero while you hold none, so an "
       + "effect adding to it adds to nothing." },
  { key: "superStack.muscleRelief", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Taken off the Muscle Penalty while no Health Threshold Penalty is suffered (Muscular Warrior's; actor-character.mjs)." },
  { key: "superStack.steelSoak", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Soak Value, twice with 3 Super Stacks (Steel Muscle's; actor-character.mjs)." },
  { key: "superStack.steelReduction", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Damage Reduction with 2+ Super Stacks (Steel Muscle's; actor-character.mjs)." },
  { key: "superStack.compactDefense", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Defense Value with exactly 1 Super Stack (Compact Muscle's; actor-character.mjs)." },
  { key: "superStack.compactSteadfast", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Steadfast Checks' Dice Score with exactly 1 Super Stack (Compact Muscle's; actor-character.mjs)." },
  { key: "superStack.solidBulk", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The Soak Value your Super Stacks grant: 1(bT) per stack." },
  { key: "superStack.massivePower", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "What your Super Stacks add to the Wound Rolls of your Physical and Energy "
       + "Attacks: 1/4 of your Force Modifier per stack, each quarter rounded down." },

  // --- Thresholds --------------------------------------------------------------
  { key: "threshold.penalty", phase: PHASES.LATE, kind: N, ops: NUMERIC,
    doc: "What failed Steadfast Checks cost your Combat Rolls." },
  // Every Saving Throw at once. "Reduce the Dice Score of your Saving Throws by 1(WT)"
  // names all of them, and writing the four out in a file would be a list that quietly
  // misses the fifth if one is ever added.
  //
  // Applied outside `save.<x>`, so a halving written here lands on the finished Saving
  // Throw rather than on the Attribute Score it started as.
  { key: "save.all", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Every Saving Throw. Applied after the one named for a single Throw." },

  // "While you are wearing this Accessory, ignore Unbreathable Environments" - the Space
  // Helmet. Not the same as being Unnatural: that stops the Suffocating, and this stops the
  // Environment being Unbreathable for you at all - no Check, no Held Breath to lose.
  { key: "unbreathableEnvironments", phase: PHASES.CORE, kind: F,
    ops: ["allow", "forbid", "set"],
    doc: "Whether an Unbreathable Environment is Unbreathable for you. Forbidding it ignores "
       + "them: no Survival Check, no Held Breath, no Suffocating from them." },
  { key: "unnatural", phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    // "A Character that is Unnatural cannot gain the Suffocating or Poisoned Combat
    // Conditions." Which is two immunities the system already has, so this fans out to
    // them rather than being a third thing to read: `forbid unnatural` and everything
    // that already respects an immunity respects this one.
    fanOut: ["condition.suffocating", "condition.poisoned"],
    // And a fact of its own: Natural Healing Hands' "you cannot target Unnatural characters" asks it by name.
    keepsSelf: true,
    doc: "Unnatural biology. Forbidding it makes the character immune to Suffocating and "
       + "Poisoned at once - which is the whole of what being Unnatural is." },

  { key: "steadfast.target", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "What a Steadfast Check has to meet. 6 by default." },
  // "Increase the Natural Result for all Steadfast Checks and Saving Throws by 2" - Legacy.
  // The die, not the total: what a Critical and a Botch of a Saving Throw are read off.
  { key: "steadfast.natural", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Natural Result of your Steadfast Checks." },
  { key: "saves.natural", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Natural Result of every Saving Throw you roll." },
  // Drunk's "Increase the Natural Result of your Strike and Dodge Rolls by L" - read where those are rolled (rollSide).
  { key: "strike.natural", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Natural Result of every Strike Roll you make - attacking, Parrying, or in a Clash." },
  { key: "parry.natural", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Natural Result of a Parry's Strike Roll (Zen Counter's; chat.mjs DEFENCES.parry)." },
  { key: "skill.minimumNatural", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "The least a Skill Check's Natural Result may be - Practiced's 4 (chat.mjs skillMinimum)." },
  { key: "dodge.natural", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Natural Result of every Dodge Roll you make." },
  // Feral's "Increase the Natural Result of your Strike and Wound Rolls ... by L".
  { key: "wound.natural", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "Added to the Natural Result of every Wound Roll you make." },
  { key: "steadfast.dice", phase: PHASES.CORE, kind: N, ops: NUMERIC,
    doc: "What is added to the Dice Score of your Steadfast Checks. Hot Weather takes "
       + "1(WT) off it." },

  { key: "steadfast.noIncrease", phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    doc: "Nothing of yours increases the Dice Score of your Steadfast Checks - Flow (2)'s; what lowers it still does." },

  // --- The piece itself ----------------------------------------------------------------------
  //
  // Written in a built Item's own Effects - a piece of Apparel's - and read off that piece:
  // what it is, rather than what it does to whoever wears it. `piece.breakValue += 3;`.
  { key: "piece.apparelBonus", phase: PHASES.PIECE, kind: N, ops: NUMERIC,
    doc: "Added to this piece's Apparel Bonus, per base Tier - Dense Armor's 1." },
  { key: "piece.breakValue", phase: PHASES.PIECE, kind: N, ops: NUMERIC,
    doc: "Added to the most this piece's Break Value can be - Durable's 3." },
  { key: "piece.hardnessValue", phase: PHASES.PIECE, kind: N, ops: NUMERIC,
    doc: "This piece's Hardness Value, set outright - Hefty Plating's `= 4`." },
  { key: "piece.armorDamageReduction", phase: PHASES.PIECE, kind: N, ops: NUMERIC,
    doc: "What the Armor Category's Damage Reduction from this piece is multiplied by - "
       + "Sleek Design's `*= 1/2`." },
  { key: "piece.countsForPenalty", phase: PHASES.PIECE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Whether this piece counts towards the Apparel Penalty. `= false` for Lightweight, "
       + "Sleek Design and Standard Clothing." },
  { key: "piece.unbreakable", phase: PHASES.PIECE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "This piece's Break Value is never reduced - Unbreakable." },
  { key: "piece.sparesFirstBreak", phase: PHASES.PIECE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "The first loss of Break Value from full each Combat Encounter does not happen - "
       + "Joint Protection." },
  { key: "piece.wornOverArmor", phase: PHASES.PIECE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "This piece may go on over Armor - the Jacket." },
  { key: "piece.doffsWithNoEffort", phase: PHASES.PIECE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "This piece may be Doffed through the No-Effort Maneuver - Loose." },
  { key: "piece.doffRounds", phase: PHASES.PIECE, kind: N, ops: NUMERIC,
    doc: "Combat Rounds this piece's first Doff Bonus of an Encounter lasts longer - "
       + "Segmented Weight's 1 for each of its Quality Slots." },
  { key: "piece.sizeIsWearers", phase: PHASES.PIECE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "This piece's Size Category is always its wearer's - Stretching." },
  { key: "piece.spikes", phase: PHASES.PIECE, kind: F, ops: ["allow", "forbid", "set"],
    doc: "A Physical blow landing on this piece costs the one who struck its Apparel Bonus in "
       + "Life Points, if adjacent - Spiked." },
  { key: "piece.thrownMightClash", phase: PHASES.PIECE, kind: F,
    ops: ["allow", "forbid", "set"],
    doc: "Hitting a Character with this piece through the Throw Maneuver opens a Might Clash, "
       + "won to knock them Prone - Hefty Plating." },
  { key: "piece.waivesWeightsWhileHoldingBack", phase: PHASES.PIECE, kind: F,
    ops: ["allow", "forbid", "set"],
    doc: "The Weights take nothing off its wearer's Combat Rolls while they Hold Back - "
       + "Training Support." },
  { key: "piece.ignoresEnvironments", phase: PHASES.PIECE, kind: F,
    ops: ["allow", "forbid", "set"],
    doc: "Its wearer ignores the Battle Environment's effects - Environmental Protection." },
  { key: "piece.ignoresEnvironmentalQualities", phase: PHASES.PIECE, kind: F,
    ops: ["allow", "forbid", "set"],
    doc: "Its wearer ignores their Square's Environmental Qualities - Environmental Protection." },

  // --- A Weapon, and an attack made with it -----------------------------------------------------
  //
  // Written in a Weapon's own Effects, and read off that Weapon when an attack is declared with
  // it: "Attacking Maneuvers made with this Weapon ...". `weapon.wound += 2(T);`.
  { key: "weapon.strike", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Added to the Strike Roll of an attack made with it." },
  { key: "weapon.wound", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Added to the Wound Roll of an attack made with it." },
  { key: "weapon.strikeNatural", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Added to the Natural Result of the Strike Roll of an attack made with it - Targeting "
       + "System." },
  { key: "weapon.kiCost", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Added to the Ki Point Cost of an attack made with it - Efficient's -2(T)." },
  { key: "weapon.energyCharges", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Energy Charges an attack made with it gains - High Power's." },
  { key: "weapon.damageCategory", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Steps the Damage Category of an attack made with it - Dimension Blade's." },
  { key: "weapon.meleeRange", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Added to the Melee Range for an attack made with it - Extending's 3." },
  { key: "weapon.magnitude", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Magnitudes added to the Area of Effect of an attack made with it - High Power's." },
  { key: "weapon.damageReductionIgnored", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "The part of the target's Damage Reduction an attack made with it ignores - "
       + "Bludgeoning's 1/2. Read as written, the fraction being the point." },
  { key: "weapon.soakIgnored", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "The part of the target's Soak Value, before any reductions, an attack made with it "
       + "ignores - Piercing's 1/4, rounded up." },
  { key: "weapon.diminishingAtDeclaration", phase: PHASES.WEAPON, kind: F,
    ops: ["allow", "forbid", "set"],
    doc: "Its Diminishing Defense is applied at Attack Declaration - Slashing." },
  { key: "weapon.lifePerLevel", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Life Points the Weapon gains for each of its wielder's Power Levels, beyond the 8 "
       + "every Weapon does - the Shield's x, Durable's 2." },
  { key: "weapon.hardnessRank", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Its Hardness Rank, thrown, where it is not the 2 every Weapon has - Super Heavy's 4. Its "
       + "Hardness Value is the Rank's, at the base Tier of the one it hits." },
  { key: "weapon.block", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Wielding it gives access to the Block Special Maneuver - the Shield." },
  { key: "weapon.staggering", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "An attack made with it that knocks an Opponent through a Health Threshold opens a Might "
       + "Clash that knocks them Prone - Staggering." },
  { key: "weapon.lastingWounds", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "An attack made with it that deals Damage leaves a stack of DOT until the start of the "
       + "attacker's next turn - Lasting Wounds." },
  { key: "weapon.ignoresLongRange", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "An attack made with it takes no Long Range penalty - Far Sight." },
  { key: "weapon.longRangeStrike", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Added to its Strike against each Opponent 9+ Squares away - Long Range Weapon." },
  { key: "weapon.wholeBattlefield", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "The whole Battlefield is the Melee Range for an attack made with it - Elongation." },
  { key: "weapon.scholarshipDamage", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "The Damage Attribute of an attack made with it is Scholarship - High-Tech." },
  { key: "weapon.breaker", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Apparel hit with it loses twice the Break Value, and a Weapon hit with it takes 1/4 "
       + "(rounded up) more Damage - Breaker." },
  { key: "weapon.unbreakable", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Nothing reduces its Life Points, and it is never broken - Unbreakable." },
  { key: "weapon.regenerates", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Whole again at the end of every Combat Encounter, broken or not - Regenerating." },
  { key: "weapon.selfDamage", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "The part of its own maximum Life Points each attack made with it costs it - Dimension "
       + "Blade's 1/10. Read as written, the fraction being the point." },
  { key: "weapon.throwing", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Thrown with the Throw Maneuver and hitting, its Category and Qualities apply - Throwing "
       + "Weapon." },
  { key: "weapon.barrage", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Thrown, the Combination Profile (Physical) may be used instead of the Simple - Barrage "
       + "Weapon." },
  { key: "weapon.returns", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "Thrown, it may be taken in hand again at once; at 2, with the Homing Advantage - "
       + "Boomerang's Slots." },
  { key: "weapon.copies", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Thrown, a copy goes and it stays in hand - three Throws a Combat Round - Multi-Storage." },
  { key: "weapon.quickDraw", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Drawn, 1(T) on the next Attacking Maneuver's Strike if it is the next Maneuver; put away, "
       + "2(T) on the next attack with it's Wound - Quick Draw." },
  { key: "weapon.burstFire", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "An attack made with it may spend any number of Actions, an Energy Charge for each - Burst "
       + "Fire." },
  { key: "weapon.concealed", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "The first Armed Attack with it each Combat Round opens a Clash (Stealth vs Perception) "
       + "for Guard Down - Concealed." },
  { key: "weapon.snacks", phase: PHASES.WEAPON, kind: N, ops: NUMERIC,
    doc: "How many Snacks it gives, an Action each, a Combat Encounter - Shishkebab's Slots." },
  { key: "weapon.remoteAll", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "A Remote Control for every Item of the type it is attuned to, not one - Controller "
       + "Weapon at 2 Slots." },
  { key: "weapon.telekinetic", phase: PHASES.WEAPON, kind: F, ops: ["allow", "forbid", "set"],
    doc: "Held by the mind: not counted among the two Weapons wielded, and an attack made with it "
       + "may come from anywhere in a Large Sphere around its wielder - Telekinetic." }
];

/**
 * Slots whose name carries a parameter - one Attribute, one Skill, one Defend option.
 *
 * The name is checked against what the character actually has rather than a hardcoded
 * list, so a Skill added to the data model needs no change here.
 */
const PATTERNS = [
  { match: /^instantRound\.[a-z0-9-]+$/, phase: PHASES.CORE, kind: F, ops: ["allow", "set"], valid: () => true,
    doc: "That Maneuver (by id) as an Instant Maneuver, once a Combat Round - its own Instant button on the Maneuvers tab (Relax to Recover (2))." },
  // The Villainous Traits' (traits/other/villainous/): Statstick (2)'s Adversary Table twice (actor-character.mjs); Dauntless (1)'s
  // no Bonus Momentum for knocking them through (chat.mjs); Wild Swings (2)'s Absolute Attack, asked (chat.mjs askWildSwings).
  { match: /^(statstick\.double|statstick\.noSpecial|dauntless\.noBonus|wildSwings\.absolute)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    valid: () => true, doc: "A Villainous Trait's: read where it applies." },
  // Blessed by Fate's Chance: (3) Lucky again for 2 stacks, (4) an Opponent's Wound Roll twice and the lower, (5) a Lucky reroll's Natural
  // Result up a stack each (chat.mjs luckyRerollOptions, fatedWound, chanceNaturalOptions).
  { match: /^fate\.(luckyAgain|lowerWound|natural)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    valid: () => true, doc: "Blessed by Fate's uses of Chance: read where Lucky, a Wound Roll and a reroll's Natural Result are settled." },
  // Warlock's Wizarding Traits: AoEs asked on an attack as it is declared (maneuvers.mjs askBoughtAreas) - Baneful Black Magic (3), Elemental
  // Expert (4), Mighty Magic (2).
  { match: /^warlock\.(baneArea|elementalArea|mightyArea|elementalSpare|compressedShot|cataclysmic|annihilation)$/, phase: PHASES.CORE, kind: F,
    ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "A Wizarding Trait's offer on an attack, asked as it is declared (maneuvers.mjs askBoughtAreas, use-maneuver.mjs magicSuperProfile)." },
  // Power Boost: Overflowing Power (2)'s Power on a Clash, High Power (1)'s Draining halved, Initial Power (4)'s Power kept a Round.
  // Godly Powers: Divine Ki Points' uses - on a Strike or Dodge Roll, a Might Clash, from a Ki Surge, a Ki Wager's Wound doubled, usable out of
  // God Ki, Realm of the Gods (4)'s both, Godly Training (2)'s Wound (an attack's, from its declaration).
  { match: /^(roll\.divineSpend|clash\.divineMight|surge\.kiToDivine|wound\.divineWagerDouble|divineKi\.usable|realm\.both)$/, phase: PHASES.CORE,
    kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Godly Powers' Divine Ki: spent on a Strike or Dodge Roll (chat.mjs rollSide) or a Might Clash (clashStage), gained from a Ki Surge "
       + "(takeSurge), a Divine Ki Wager's Wound once more, the Divine Ki Points usable outside God Ki (actor-character.mjs)." },
  { match: /^exploit\.techniqueOf\.([\w-]+)$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "The Signature Technique Maneuver in place of the Basic Attack through the Exploit, with a Technique of 2 ranks of Restricted - Transformation that name "
       + "that one (Divine Shadow; chat.mjs takeOutOfSequence)." },
  { match: /^profile\.([a-zA-Z]+)\.divineHalf$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "That Profile's Ki Point Cost paid in Divine Ki Points: only half of it paid (maneuvers.mjs divineCostLess), under the attack's Minimum too." },
  { match: /^attack\.divineWound$/, phase: PHASES.REACTIVE, kind: F, ops: ["allow", "set"], valid: () => true,
    doc: "Written at declare-maneuver: the Divine Ki Points spent on this attack's Ki Point Cost and its Strike Roll on its Wound (Godly Training (2))." },
  { match: /^clash\.godlyWin$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Times an Encounter (once a Round) a Might or Saving Throw Clash an Opponent out of God Ki opened is won, asked (chat.mjs godlyWins)." },
  { match: /^advantage\.access\.([a-z0-9-]+)$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "Access to an Advantage whose file asks for it (`access:` - technique.mjs featureOpen): Technique Variant, Technique Dedication (2)'s." },
  { match: /^clash\.otherOpenedSave\.(corporeal|impulsive|cognitive|morale)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "Added to that Saving Throw in a Clash another Character opened against you, an Ally too (chat.mjs otherOpenedClashBonus) - "
       + "Pride of Sadala (2)'s." },
  { match: /^clash\.autoWin\.(corporeal|impulsive|cognitive|morale)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "set"], valid: () => true,
    doc: "A Clash another Character opened, answered with that Saving Throw of yours, won whatever is rolled (chat.mjs resolveClash) - Frenzied Assault (2)'s." },
  { match: /^clash\.winLost\.(corporeal|impulsive|cognitive|morale)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Times an Encounter a lost Clash made with that Saving Throw, opened by another Character, is won instead, asked (chat.mjs "
       + "lostSaveWon) - Pride of Sadala (6)'s." },
  { match: /^state\.keep\.([a-z0-9-]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Times an Encounter that State, about to be left at the end of your turn, is kept until the end of your next, asked (durations.mjs "
       + "edgeReached) - Pride of Sadala (5)'s." },
  // Majin Power: Paranormal Power (3)'s Power on a Healing Surge; Initial Majin Power (4)'s dice a Category larger for 2+; Maximum Majin
  // Power (3)'s Basic Attack or Signature Technique after one (chat.mjs takeSurge).
  { match: /^surge\.(powerSpend|powerCategory|powerAttack)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Majin Power's: stacks of Power spent on a Healing Surge for 3(bT) Life Points each, and what spending them there opens (chat.mjs takeSurge)." },
  { match: /^(clash\.powerSpend|draining\.toLife|power\.keepForLife)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Power Boost's: up to 2 stacks of Power spent on a Clash an Opponent opened on your Saving Throws (chat.mjs); the Draining Aspect's "
       + "Ki Points taken from the Life Points instead (Withdrawn Aura (2)); stacks of Power running "
       + "out kept for 3(bT) Life Points each (Withdrawn Aura (5), durations.mjs edgeReached)." },
  { match: /^power\.delayLoss$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Times an Encounter stacks of Power running out may be kept a Combat Round more, asked (durations.mjs edgeReached) - Initial Power (4)." },
  // Whimsical Majin: Wild Side Awakened's mark on the keywords it changes, Majin Mishaps (2)'s reroll.
  { match: /^(whimsical\.mastered|mishap\.reroll)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Whimsical Majin's: Wild Side Awakened held (its Traits' changed keywords), Majin Mishaps (2)'s Strike or Dodge again (chat.mjs)." },
  // A mark gained for the duration of each Counter Maneuver you use - Majin Mishaps (1)'s (maneuvers.mjs recordManeuverType), off as the
  // attack it answered is done or the turn ends.
  { match: /^counterMark\.([\w-]+)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "The Condition (a mark) named, gained for the duration of each Counter Maneuver you use." },
  // Wild Side Awakened (4): the Wound of an attack made as an Instant or Out-of-Sequence Maneuver.
  { match: /^wound\.instantOrOutOfSequence$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to the Wound Roll of an Attacking Maneuver made as an Instant or Out-of-Sequence Maneuver (chat.mjs profileWoundParts)." },
  // Elemental Expert (2): the Squares an Elemental Profile marks, for so many Combat Rounds rather than till the start of your next turn.
  { match: /^elementalSquares\.rounds$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "The Combat Rounds the Squares marked by a Profile with 'Elemental' in its name stay so (chat.mjs squareClock)." },
  // Marvelous Magic (2): every Advancement of that type's Unique Abilities so many TP cheaper (unique.mjs uniqueTPOf).
  { match: /^unique\.(technical|magical)\.advancementTpCost$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to the TP Cost of each Advancement of a Unique Ability of that type - never below nothing." },
  // Marvelous Magic (4), Magic Touch (4), Wondrous White Magic (2)(3)(5)(6): what they open.
  { match: /^(unique\.magicalInstant|transfiguration\.lostAttack|healingHands\.(surgency|reach|allyRises|guardian))$/, phase: PHASES.CORE,
    kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Read where it is offered: the Unique Abilities tab's Instant, the Transfiguration's lost Clash, Healing Hands' window and card." },
  { match: /^regainExtraDice\.fullSurgency$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Life Points regained by the Tier of Power Extra Dice and a part of the Surgency: the whole of it (Golden Class (4); chat.mjs regainExtraDice)." },
  { match: /^unique\.freeOf\.[a-z][a-z0-9-]*$/, phase: PHASES.CORE, kind: F, ops: ["allow", "set"], valid: () => true,
    doc: "That Unique Ability, by its id, without its Ki Point Cost once an Encounter: asked as it is paid (maneuvers.mjs freeUnique)." },
  { match: /^strike\.magicProfile\.([\w-]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to the Strike of a Magic Attack of that Profile (chat.mjs profileSlotStrike) - Mighty Magic (1)." },
  // A Resource's `resourceOverflowWhen`: while set, it takes the stacks another it overflows can no longer hold (moments-runtime.mjs
  // gainOneOf) - Bottomless Combat Prowess (3)'s, in the Flow State.
  { match: /^overflow\.[A-Za-z]+$/, phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    valid: () => true, doc: "A Resource taking what another can no longer hold: read by gainOneOf." },
  // A Resource's `resourceLowestWhen`: while set, a stack goes onto the lowest of its file's alone (moments-runtime.mjs gainOneOf) - the Flow State's.
  { match: /^lowest\.[A-Za-z]+$/, phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    valid: () => true, doc: "A stack onto the lowest of a file's Resources alone: read by gainOneOf." },
  // A Factor's replaced race Traits had again beside its Factor Traits (race-traits.mjs restoredFactors) - Greater Mutation (3)'s
  // `restoreReplaced.mutation`, Mastered Reincarnated (1)'s `restoreReplaced.reincarnated`.
  { match: /^restoreReplaced\.[a-z][a-z-]*$/, phase: PHASES.CORE, kind: F, ops: ["allow", "set"],
    valid: () => true, doc: "A Factor's replaced race Traits had again: read by race-traits.mjs." },
  // One Combat Roll's dice alone - a Custom Buff's (custom-buffs.mjs), after the spreadsheet's "ToP Extra Dice Cat. (Strike)",
  // "Greater Dice (Dodge)", "Extra d6 (Wound)": the Tier of Power Extra Dice of a Strike, a Dodge or a Wound Roll a Category
  // higher (actor-character.mjs `dice.extraStrike`); those dice, or the Greater Dice, applied again to every Combat Roll or to
  // that one; and dice added to that roll (chat.mjs rollOwnDice, where the roll is made and where its window is drawn).
  { match: /^dice\.extra\.(strike|dodge|wound)\.category$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "Tier of Power Extra Dice of a Strike, Dodge or Wound Roll alone, as a category step - under the same ceiling." },
  { match: /^dice\.(extra|greater)\.times(\.(strike|dodge|wound))?$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "How many more times the Tier of Power Extra Dice, or the Greater Dice, are applied - to every Combat Roll, or to "
       + "a Strike, Dodge or Wound Roll alone." },
  { match: /^(strike|dodge|wound)\.extraDice$/, phase: PHASES.LATE, kind: D, ops: ["add-dice"], valid: () => true,
    doc: "Dice added to every Strike, Dodge or Wound Roll - as `combatRolls.dice` is to all three." },
  // More of a Custom Buff's, each read where the roll is made (chat.mjs): an Unarmed Attack's Strike and Wound; a Wound Roll's
  // Critical Target and Natural Result by its Foundation; a Signature Technique's Critical Targets, its dice and its Tier of
  // Power Extra Dice again; its Energy Charges a Category higher; the Damage Attribute of a Magic Attack, how many more times
  // it is applied, and which Attribute it is.
  { match: /^(strike|wound)\.unarmed$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to an Unarmed Attack's Strike or Wound Roll - as `strike.armed` and `wound.armed` are to an Armed one's." },
  { match: /^criticalTarget\.wound\.(physical|energy|magic)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "The Critical Target of the Wound Roll of an Attacking Maneuver of that Foundation - its own floor still under it." },
  { match: /^wound\.natural\.(physical|energy|magic)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "Added to the Natural Result of the Wound Roll of an Attacking Maneuver of that Foundation." },
  { match: /^criticalTarget\.signature\.(strike|wound)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "The Critical Target of a Signature Technique's Strike or Wound Roll - its own floor still under it." },
  { match: /^signature\.((strike|wound)\.)?extraDice$/, phase: PHASES.LATE, kind: D, ops: ["add-dice"], valid: () => true,
    doc: "Dice added to a Signature Technique's Strike and Wound Rolls, or to the one named." },
  { match: /^dice\.extra\.times\.signature(\.(strike|wound))?$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "How many more times the Tier of Power Extra Dice are applied to a Signature Technique's Strike and Wound Rolls, or to the one named." },
  { match: /^charges\.signatureCategory$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "Dice Categories a Signature Technique's Energy Charges are raised by." },
  // And three read where an attack is declared, paid for or measured: the Squares until an Opponent is at Long Range, 9 as the
  // rules have it (maneuvers.mjs atLongRange); what is taken off an Attacking Maneuver's Ki Point Cost past its Minimum
  // (maneuverKiCost); and the Damage Category of every Attacking Maneuver, in steps (chat.mjs, as it is declared).
  { match: /^(longRange\.squares|attack\.kiCost\.uncapped|attack\.damageCategory)$/, phase: PHASES.CORE, kind: N, ops: ["add"],
    valid: () => true,
    doc: "Squares more, or fewer, until an Opponent is at Long Range; an Attacking Maneuver's Ki Point Cost, under its Minimum "
       + "too; the Damage Category of every Attacking Maneuver, as steps." },
  // A Custom Buff's "Ki Point Cost Multiplier", "Duel Clash Bonus" and "Might for Clashes" (the user's): every Maneuver's Ki
  // Point Cost once more for each - 1 the double, 2 the triple (maneuvers.mjs maneuverKiCost); the Dice Score of your side of a
  // Duel's Clash (chat.mjs rollDuelClash); and of a Might Clash - a roll against another's, never a Might Check against a
  // Difficulty (clashParts).
  { match: /^(maneuvers\.kiCost\.times|clash\.duel|clash\.might)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "How many more times every Maneuver's Ki Point Cost is paid; added to your Duel Clashes; added to your Might Clashes." },
  // "Ignore all penalties to your Wound Rolls" - a Custom Buff's "No Wound Penalties", beside the Strike's and the Dodge's
  // (Masterful Strike's, Masterful Dodge's; chat.mjs strikePenaltiesIgnored).
  { match: /^wound\.ignorePenalties$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Every penalty to a Wound Roll left off it, and what effects took off the Wound the sheet carries given back." },
  { match: /^damageAttribute\.(magic|times)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to the Damage Attribute of a Magic Attack; or how many more times the Damage Attribute is applied to a Wound Roll." },
  { match: /^damageAttribute\.use\.(agility|force|tenacity|scholarship|insight|magic|personality|surgency)$/, phase: PHASES.CORE,
    kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "That Attribute's Modifier - or Surgency - is the Damage Attribute of every Attacking Maneuver that names none of its own." },
  // "Some effects may designate a Profile as a Favored Element" - `favored.elementalEarth = true;`, Telekinesis's.
  { match: /^favored\.(elemental\w+)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    valid: () => true,
    doc: "That Elemental Profile is a Favored Element: usable below Magic 3, the Force Modifier as its Damage Attribute, "
       + "Strike 1(T) and Wound 2(T) with it." },
  // One Foundation's: "your Energy Strike", "your Physical Wound Rolls" - on top of the Strike or Wound every Foundation
  // shares, read where an attack, a Parry or a Clash names that Foundation.
  { match: /^signature\.kiCost\.(physical|energy|magic)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "The Ki Point Cost of your Signature Techniques of that Foundation (Supreme Fist's; maneuvers.mjs maneuverKiCost)." },
  { match: /^strike\.(physical|energy|magic)$/, phase: PHASES.LATE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "That Foundation's Strike Rolls only - Physical, Energy or Magic Strike." },
  { match: /^wound\.(physical|energy|magic)$/, phase: PHASES.LATE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "That Foundation's Wound Rolls only - Physical, Energy or Magic Wound." },
  // One Foundation's, against one target alone: adjacent to you, or outside your Melee Range - Enhanced Shot's (chat.mjs
  // rangeParts).
  { match: /^(strike|wound)\.(physical|energy|magic)\.(adjacent|outsideMelee)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "That Foundation's Strike or Wound Rolls against an adjacent Opponent, or one outside your Melee Range." },
  // The Combat Roll a piece narrows its Category's effects to - Focal's choice.
  { match: /^piece\.narrows\.(strike|dodge|wound)$/, phase: PHASES.PIECE, kind: F,
    ops: ["allow", "forbid", "set"],
    valid: () => true,
    doc: "The only Combat Roll this piece's Category reaches, and its Doff Bonus - Focal." },
  // Controller Weapon: "this Weapon can be treated as the Remote Control Basic Item. Select what
  // this Remote Control is attuned to" - by the file the Items it reaches are made from.
  { match: /^weapon\.remote\.([\w-]+)$/, phase: PHASES.WEAPON, kind: F,
    ops: ["allow", "forbid", "set"],
    valid: () => true,
    doc: "A Remote Control for the Items made from that file - `weapon.remote.bomb`." },
  // Karmic Edge: "Apply an Energy Charge to all Attacking Maneuvers using this Weapon against
  // Opponents whose Alignment matches the chosen Alignments" - Good/Pure Good or Evil/Pure Evil.
  { match: /^weapon\.karmicEdge\.(good|evil)$/, phase: PHASES.WEAPON, kind: F,
    ops: ["allow", "forbid", "set"],
    valid: () => true,
    doc: "An attack made with it gains an Energy Charge against a Good or Evil Opponent." },
  // The Ki Point Cost of the Attacking Maneuvers of one Attack Type - the Magic Staff's "reduce
  // the Ki Point Cost of your Magic Attacks ... by 2(T)".
  { match: /^divineFocus\.(elemental[\w-]*)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "set"], valid: () => true,
    doc: "Your Divine Focus: that Favored Element's Attacking Maneuvers with an AoE a Magnitude larger; without one, an additional target - "
       + "said (True God of an Element's God of Focus)." },
  { match: /^profileKiCost\.([\w-]+)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "Added to the Ki Point Cost of an Attacking Maneuver of that Profile (Profile Focus's; maneuvers.mjs)." },
  { match: /^attack\.kiCost\.(physical|energy|magic)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "Ki Point Cost of every Attacking Maneuver of that Attack Type." },
  // A Battle Weather, by its id, felt this many Weather Tiers lower - Weather Resistant.
  { match: /^piece\.resistsWeather\.([\w-]+)$/, phase: PHASES.PIECE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "How many Weather Tiers lower its wearer feels one Battle Weather, by its id." },
  // Skilled Ogre (1): "Increase the Skill Bonus of all Skills that use that Attribute by 1."
  // Every Specialty of Craft or of Knowledge, the Core ones and those a character added - Smart Buddy's "your Knowledge Skill".
  { match: /^skills\.family\.(craft|knowledge)$/, phase: PHASES.LATE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "A bonus to rolls of every Specialty of that Skill - Craft's or Knowledge's, those added on the Settings tab too." },
  { match: /^skills\.of\.(\w+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: (data, [k]) => k in (data.attributes ?? {}),
    doc: "Added to the Skill Bonus of every Skill that Attribute governs (Skilled Ogre's)." },
  { match: /^(\w+)\.score$/, phase: PHASES.TIER, kind: N, ops: ["add"],
    valid: (data, [k]) => k in (data.attributes ?? {}),
    doc: "An Attribute Score." },
  { match: /^(\w+)\.mod$/, phase: PHASES.MODS, kind: N, ops: NUMERIC,
    valid: (data, [k]) => k in (data.attributes ?? {}),
    doc: "An Attribute Modifier." },
  { match: /^skill\.(\w+)$/, phase: PHASES.LATE, kind: N, ops: NUMERIC,
    valid: (data, [k]) => k in (data.skills ?? {}),
    doc: "A bonus to rolls using that Skill." },
  // Checked against the Skill table rather than the derived Skills, because this is a
  // CORE Slot and the Skills are worked out after the CORE phase has run. Reading the
  // derived object meant asking a question whose answer was always "no" this early, so
  // every `skill.<name>.bonus` an effect wrote was dropped as an unknown Slot - Blinded's
  // Perception halving, Sleeping's two, Holding Back's Concealment bonus and Liquid's
  // Stealth among them. None of them had ever applied.
  // Every Skill governed by one Attribute - "all Skill Checks that use your Personality
  // Score". By the Attribute rather than a list of Skills, so a Skill added under it is
  // not quietly missed. On the roll, as `skill.<name>` is, and applied round it.
  { match: /^skills\.(\w+)$/, phase: PHASES.LATE, kind: N, ops: NUMERIC,
    valid: (data, [k]) => k in (data.attributes ?? {}),
    doc: "A bonus to rolls of every Skill that uses that Attribute Score." },
  // What a Skill's Checks do to their own Natural Result - "increase the Natural Result
  // of any Perception Skill Check by 1". The die, not the total: it is what a Critical
  // and a Botch are read off, which a bonus to the roll never reaches.
  // "Reduce the Critical Target of your Performance Skill Checks by 1" - Para Para Dance's. A move from the character's
  // own Critical Target, held to the same floor.
  // "You may use your Insight Score instead of your Magic Score to calculate the Skill Bonus for the Use Magic Skill"
  // (Psychic's) - `allow skill.useMagic.from.insight`: the higher of the two.
  // Karmic Reflection's "For calculating your Morale Save, use the higher of your Magic or Force Score" -
  // `allow save.morale.from.magic`: the highest of them.
  { match: /^save\.(impulsive|corporeal|cognitive|morale)\.from\.(\w+)$/, phase: PHASES.CORE, kind: F,
    ops: ["allow", "forbid", "set"], valid: (data, [, attribute]) => attribute in (data.attributes ?? {}),
    doc: "This Saving Throw may be worked out from that Attribute's Score instead, where it is the higher." },
  { match: /^skill\.(\w+)\.from\.(\w+)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    valid: (data, [k, attribute]) => (k in (data.skillTable ?? data.skills ?? data.constructor?.SKILLS ?? {})) && (attribute in (data.attributes ?? {})),
    doc: "That Skill's Skill Bonus may be worked out from that Attribute's Score instead, where it is the higher." },
  { match: /^skill\.(\w+)\.criticalTarget$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: (data, [k]) => k in (data.skillTable ?? data.skills ?? data.constructor?.SKILLS ?? {}),
    doc: "Added to the Critical Target of that Skill's Checks - negative is easier." },
  { match: /^skill\.(\w+)\.natural$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: (data, [k]) => k in (data.skillTable ?? data.skills ?? data.constructor?.SKILLS ?? {}),
    doc: "Added to the Natural Result of that Skill's Checks." },
  // The same, only on a Check relying on one sense - "made relying on sight", "related to
  // your hearing". Whether one is, is the player's to say when they roll it - asked only
  // while this is not zero. The senses are those in senses.mjs.
  { match: /^skill\.(\w+)\.natural\.(\w+)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: (data, [k, sense]) => (k in (data.skillTable ?? data.skills ?? data.constructor?.SKILLS ?? {}))
      && (sense in SENSES),
    doc: "Added to the Natural Result of that Skill's Checks made relying on that sense: "
       + "sight or hearing." },
  // A Skill Rank an effect gives - Divine Magic's "At Character Creation, gain a Skill Rank in each of the following
  // skills" - counted with the Progression tab's.
  { match: /^skill\.(\w+)\.ranks$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "Skill Ranks an effect gives in that Skill, counted with the ones picked." },
  // Something granted rather than permitted - set true by `allow`, read as granted: "You can sense God Ki" (God Ki's
  // Concealment cannot win outright against it), and Skill of the Watcher's (5) Power Up out of sequence, offered after
  // an Exploit's Damage or a Defend's none.
  // And a way into the God Ki State (`godKi.access`), which shows its Divine Ki on the header before it is entered (the user's).
  { match: /^(sense\.godKi|godKi\.access|powerUp\.afterExploitOrDefend|surgency\.magic|exploit\.onNoDamage|combatRecovery\.flowOfCombat|freedom\.turnStart)$/,
    phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Sensing God Ki; the Power Up offered after an Exploit's Damage or a Defend's none; Surgency from the Magic "
       + "Modifier where higher (Cosmic Efficiency); the Exploit offered when an attack left you without Damage, and "
       + "Combat Recovery out of sequence at the start of a turn with none taken (Flow of Combat); a Standard Maneuver of 1 Action "
       + "out of sequence for a Counter Action at the start of a turn (Inherited Freedom)." },
  // "For each Health Threshold you are below, increase your Wound Rolls, Soak Value and Surgency by 1(T)" (Blood of the
  // Warrior's): written once, counted where each is worked out.
  { match: /^(wound|soakValue|surgency)\.perThreshold$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to it once for each Health Threshold the character is below." },
  // Powerful Physique's 4th: hit by an Attacking Maneuver, the Basic Attack back once it is done.
  { match: /^basicAttack\.afterHit$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Hit by an Opponent's Attacking Maneuver, the Basic Attack offered on its card once it is done, the Force "
       + "Modifier on its Wound Roll - once per Encounter." },
  // Rubbery Body's: the Pin's Might Clash, held down; Damage taken from a Direct or Lethal attack; the stretch a Physical
  // Attack or a Grapple may take; and Majin Regeneration's Life Points per Threshold on a Healing Surge.
  { match: /^(might\.againstPin|incoming\.damage\.directOrHigher|meleeRange\.stretch|surge\.life\.perThreshold)$/,
    phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "The Dice Score of a Might Clash when targeted by the Pin Maneuver; Damage received from an Attacking Maneuver "
       + "of Direct or higher; Squares a Physical Attack or Grapple may reach past the Melee Range, asked; Life Points a "
       + "Healing Surge gives back for each Health Threshold below." },
  // A Signature Technique with the Efficiency Advantage or 2+ ranks of Homing: an Advantage of up to 10 TP added, once a Round - a box in
  // its declaration window (use-maneuver.mjs askTechniqueDeclaration; Refined Control (6)).
  { match: /^signature\.efficientAdvantage$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid"], valid: () => true,
    describe: () => "An Advantage of up to 10 TP on a Signature Technique with Efficiency or 2+ ranks of Homing, once a Round." },
  { match: /^(collision\.halved|draining\.half)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Effects halving the same thing, each on what the other left - two are a quarter (the owner's, 2026-12-27): Collision Damage received "
       + "(Rubbery Body, Tough Warrior, Damage Inhibitor); the Ki Points the Draining Aspect takes (High Power (1), Dead (3))." },
  { match: /^(rubbery\.move|bouncy\.moveAway|bouncy\.afterCollision|burrowed\.strike|burrowed\.diminishing|disarming\.onMiss|disarming\.onHit|disarming\.onCounter|malice\.backlash|mentality\.signature|quickSleep\.recovery|quickLearner\.\w+|revenge\.\w+|snack\.double|transfiguration\.beam|snackFiend\.superior|signature\.earthlingRaised|ki\.protected|concealment\.autoSucceed|kiMultiplier\.always|ki\.noRegain|powerBattery\.overCapacity|protector\.intervene|angelic\.redodge|angelic\.offenseClash|angelic\.counterAttack|superior\.noExtraDamage|life\.belowZero|overwhelm\.assault|overwhelm\.lastResource|tail\.elongated|tail\.grapple|signature\.asInstant|longRange\.ignore|criticalEye\.spend|strike\.declareCritical|calledShot\.byCriticalEye|exploit\.inStead|exploit\.allyTurnNatural|exploit\.sniper|calledShot\.ignoreDamageReduction|exploit\.unscathed|strike\.criticalAtCharges|charge\.criticalPoint|pressure\.gamble|pressure\.handOff|pressure\.whenTargeted|resolve\.reroll|steadfast\.lifeSpend|signature\.lifeWager|signature\.lastResort|combatRecovery\.experienced|signature\.earthlingBoth|damageReduction\.soak|damageReduction\.apparelBonus|profile\.glass|surging\.glassAttack|movement\.glassInstant|glass\.applyToAttack|glassification\.freeSquares|glassification\.healAllies|shards\.homing|clash\.vsShardCarrier|glassification\.shardReach|shards\.charge|glassification\.encounterStart|steadfast\.heartOfGlass|signature\.warriorCharge|armed\.eyeOfTheDragon|demonicPower\.outOfSequence|signature\.conditionByPower|pressure\.twice|greed\.aoeStrike|greed\.area|greed\.magnitude|greed\.reduction|brigand\.flanking|brigand\.allyStrike|charges\.byPowerMax|powerUp\.heraKnock|greed\.ultimateCharges|cutthroat\.aoeWound|cutthroat\.allyClash|cutthroat\.powerUp|galaxy\.holdPower|entrusted\.signature|questing\.empowered|questing\.lifeWound|courage\.winClash|entrusted\.tensionCharges|warrior\.tension|mage\.area|mage\.magnitude|martial\.area|priest\.farHeal|thief\.instant|thief\.clashTension|ranger\.afterMove|studied\.opponentRolls|studied\.allyRolls|studied\.shield|telepathic\.warning|telepathic\.studied|refined\.vsStudied|refined\.handToHand|refined\.blaster|refined\.grappler|refined\.defender|refined\.fleet|refined\.protector|refined\.trusted|refined\.channeler|refined\.caster|refined\.supporter|refined\.healer|refined\.bestower|spirit\.studiedAllies|nekoDama\.renew|nekoDama\.reroll|mimicry\.copyManeuver|mimicry\.owner|mimicry\.multiProfile|feline\.copiedCounter|quickThinking\.keptCopied|quickThinking\.advantage|whimsical\.uniqueNatural|whimsical\.trickReach|whimsical\.trickRanks|whimsical\.trickProne|whimsical\.trickAll|tuffle\.revengeSpend|apparel\.singleLayer|superiority\.inferior|superiority\.surging|scholars\.greaterDice|scholars\.ascend|surgency\.scholarshipOrPersonality|surgency\.rebukeForm|rebuke\.strike|hate\.charge|hate\.soak|hate\.instant|parasite\.kiPerRevenge|parasite\.drain|negative\.natural|sinister\.exploit|draconic\.vsImpaired|draconic\.exploitWound|draconic\.nobleImpair|draconic\.terrifyImpair|karmic\.steadfast|karmic\.invert|wrath\.criticalWound|wrath\.impairedNatural|empower\.anyRange|empower\.spiritInstant|empower\.maximum|weak\.targeted|bond\.wound|bond\.soak|masters\.besideStrike|masters\.besidePowerUp|conduit\.shift|conduit\.mirror|warrior\.weakSoak|warrior\.bondStrike|warrior\.freeBasic|pacifist\.bondRolls|pacifist\.freeIntervene|pacifist\.power|strike\.artfulCritical|strike\.focusedReroll|strike\.baseDieTwice|strike\.ignorePenalties|balanced\.defender|balanced\.mind|buddy\.twoActive|buddy\.collectorCall|buddy\.dismissInstead|exploit\.onConditioned|counter\.wild|counter\.fierce|counter\.perfectWild|counter\.perfectParry|crossCounter\.jolt|crossCounter\.full|exploit\.onPowerUp|exploit\.byAllies|counter\.shockTornado|wound\.bruisingCritical|wound\.injuring|wound\.baseDieTwice|dodge\.cunningCritical|dodge\.instinctualReroll|dodge\.baseDieTwice|dodge\.ignorePenalties|diminishing\.firstFree|reduction\.byKi|wound\.riskyBet|life\.lossHalved|reduction\.byKiCategory|charge\.pointBlank|artillery\.area|blaster\.woundKi|blaster\.chargeOrMagnitude|blaster\.category|brawler\.pinnedAction|brawler\.grapple|wrestler\.mightClash|judo\.inGrapple|suplex\.ground|humanShield\.redirect|personalSpace\.grapple|personalSpace\.move|initiative\.baseDieTwice|calledShot\.byAdvantage|movement\.noExploitFromSlower|initiative\.patientShare|taiChi\.mightClash|taiChi\.mightReroll|magicBlaster\.charge|magicBlaster\.area|assimilation\.\w+|magicCaster\.charge|elementalist\.area|magicMaster\.woundKi|magicMaster\.category|magicWarrior\.energyAccess|magicWarrior\.damage|zenCounter\.rolls|footwork\.follow|powerOfMovement\.move|powerOfMovement\.assault|fleetOfFoot\.strike|highSpeed\.wound|multiType\.switch|multiType\.gambitDice|multiType\.gambitCharges|multiType\.master|enhancedFist\.powerShot|charge\.ironFist|rapidFist\.diminishing|supremeFist\.woundKi|supremeFist\.category|angry\.natural|burningFury\.broken|momentum\.noReduced|apoplectic\.lifeWound|tremendous\.missDice|sizeMatters\.absolute|sizeDoesntMatter\.absolute|allSizes\.powerUp|dynamicHype\.twice|teamPose\.allyHype|flexible\.secondTarget|flexible\.twoOptions|juryRig\.analysisWound|concealment\.byStealth|stealthStrike\.clash|assassinate\.category|flip\.asInstant|flip\.standUp|snatch\.weapons|treatment\.self|treatment\.removeCondition|senses\.higherBonus|terrifyingSpeed\.terrify|terrify\.presence|dirtyTrick\.desperateInstant|lastDitch\.followUp|brace\.noExploit|weather\.alliesSpared|feintMaster\.attack|feintMaster\.autoWin|trickster\.allyStrike|trickster\.multi|soar\.asInstant|frequentFlyer\.soarFollow|focused\.physical|focused\.energy|focused\.magic|archetype\.defense|precisionKata\.wound|brutalKata\.wound|profileFocus\.critical|hefty\.absolute|herculean\.signature|herculean\.ultimate|superStack\.adamantine|flexibleMuscle\.autoPass|insult\.sphere|supporting\.defender|empower\.halfCapacity|powerGifter\.offer|united\.doubleWager|united\.teamwork|sync\.freeIntervene|sync\.followPower|sync\.freeUnited|sync\.danceExpert|rival\.followPower|desperate\.defeated|desperate\.spectator|energyControl\.cost|energyControl\.homing|techniqueMaster\.sameOnce|techniqueMaster\.freeControl|favored\.technique|flexible\.technique|powerful\.technique|unique\.multiProfile|terrifyingTechnique\.terrify|perfectMimicry\.use|copyIndex\.retain|advancedLearner\.tpOff|advancedLearner\.copyUnique|armory\.points|lucky\.reroll|lucky\.allies|highRisk\.forgo|fortitude\.reroll|steadfast\.baseDieTwice|damage\.halvedOverkill|damage\.toOneLife|painResistant\.deny|steadyMomentum\.bonus|weapon\.noPenalty|dueling\.strike|lightWeapons\.calledShot|heavyWeapons\.wound|iaijutsu\.sheathe|iaijutsu\.draw|dualWielding\.either|twin\.wound|twin\.charge|criticalSpecialist\.wound|criticalSpecialist\.category|variety\.grab|variety\.equip|weaponMaster\.strike|variableChampion\.strike|concentrated\.flare|drunk\.dodgeNudge|feral\.woundNudge|ferocious\.signature|furious\.flex|apparel\.noEquip|willpower\.save\.\w+|save\.baseDieTwice|practiced\.charge|swagger\.gain|unflinching\.weapon|masterful\.charge|masterful\.apparel|masterful\.weapon|unify\.androids|unify\.sameSet|unify\.asShadowDragon|life\.ownLossHalved|honorbound\.desperation|angelic\.advantage|angelic\.thresholdsAbove|guidance\.dodge|guidance\.counter|guidance\.move|guidance\.range|guidance\.huge|watchful\.counter|attendant\.surgency|attendant\.allyReach|reservedTail\.spend|mysticalGaze\.exploit|mysticalGaze\.criticalEye|spotter\.strike|spotter\.category|spotter\.calledShot|hedge\.bets|honorable\.superior|honorable\.powerUp|experienced\.ironGuard|experienced\.mysticPower|champion\.allies|champion\.share|glass\.copies|glass\.decorationQuality|marauding\.minions|corsair\.clash|styleGreed\.greed|styleGreed\.heal|party\.rolls|party\.charge|party\.reduction|weaponArts\.category|innerRoom\.store|telepathic\.teamworkWound|telepathic\.teamworkStrike|catsPaw\.attack|catsPaw\.charge|catsPaw\.technique|feline\.surgency|feline\.surge|nineLives\.surge|catBurglar\.dama|catBurglar\.thievery|scholar\.inferior|scholar\.revenge|tailResistance\.ignore|tailProficiency\.attack|kindhearted\.soak|observation\.defend|observation\.attack|watcher\.extraAlly|watcher\.attack|watcher\.defend|leadership\.bondMinion|twinned\.partner|twinned\.rolls|arboreal\.rootedClash|burrowing\.underground|movement\.burrowInstant|claws\.prone|resisted\.[A-Za-z0-9-]+|fangs\.savage|fangs\.venomous|grippy\.charge|impaling\.wound|impaling\.blockade|impaling\.category|landBeast\.charge|retractable\.counter|silk\.binding|silk\.craft|shell\.collision|shell\.burst|shell\.dodge|tailBeast\.strike|movement\.underwaterInstant|winged\.afterSoar|adaptive\.double|dissipating\.nano|elementalAssault\.counter|elementalAssault\.chosen\.[A-Za-z0-9-]+|elementalAssault\.infusion|vulnerable\.[A-Za-z0-9-]+|extension\.grapple|extension\.noGuardDown|extension\.mystic|feast\.heal|feast\.lifeWound|light\.counter|plating\.grip|plating\.spend|ravaging\.strike|ravaging\.wound|shedding\.legend|slimy\.store|slimy\.counter|spectral\.counter|elastic\.reduction|elastic\.reflect|elastic\.launch|elastic\.directHit|angelRaised\.clash|angelRaised\.defend|arcosianRaised\.category|cerealianRaised\.wound|cerealianRaised\.broken|cerealianRaised\.exploit|glassTribeRaised\.surge|heranRaised\.flank|heranRaised\.move|heranRaised\.knock|majinRaised\.bluff|nekoRaised\.copiedWound|nekoRaised\.copiedKi|neoTuffleRaised\.surging|neoTuffleRaised\.greater|oniRaised\.break|oniRaised\.charges|saiyanRaised\.strike|shadowRaised\.exploit|shinjinRaised\.counter|pseudoHunger\.signature|movement\.pseudoInstant|pseudoResilience\.basic|pseudoSenses\.strike|pseudoFangs\.pierce|pseudoClaws\.diminishing|pseudoClaws\.prone|pseudoTail\.criticalSeven|yardratRaised\.empower|yardratRaised\.heal|zoonerRaised\.calledShot|zoonerRaised\.charge|brute\.soak|giantGene\.size|giantGene\.wound|giantGene\.calledShot|speedster\.exploitDefense|speedster\.turnMove|speedster\.freeBoost|speedster\.rapidAttack|speedster\.double|technician\.chargeDie|technician\.charge|technician\.free|emperor\.stress|tremendous\.size|tremendous\.soak|tremendous\.transform|armorPlating\.category|exoskeleton\.soak|rocket\.boost|amplifier\.powerShot|amplifier\.charge|synthetic\.noSuperStacks|synthetic\.greaterDice|synthetic\.again|heartOfEvil\.stress|heartOfEvil\.clash|sadistic\.ki|resilientDemon\.soak|racialLife\.mayGoNegative|undead\.noTraitHealing|undead\.collapse|bioBerserker\.exploit|bioBerserker\.attribute|devil\.anyUnique|fairy\.skill|fairy\.save|genie\.surge|ghost\.categories|goblin\.soakAsLarge|goblin\.drop|troll\.punchDown|vampire\.feed|vampire\.bite|mutantCore\.healthy|mimicry\.copyAny|tamagami\.kiHalf|tamagami\.drop|honorbound\.clash|colossal\.soak|colossal\.punch|dormantSaiya\.bruised|threeEyes\.defense|diluted\.category|fromGoop\.goop|dragonLike\.vsStudied|dragonLord\.fury|dragonLord\.rage|combatCat\.might|combatCat\.greater|combatCat\.signature|altWarrior\.escape|disguised\.vsImpaired|light\.kiInstead|light\.allyNatural|light\.rescue|namelessHorde\.\w+|fightOrFlight\.\w+|ferociousAssault\.\w+|casteCombat\.\w+|monstrousVitality\.\w+|employed\.\w+|lifeAmongDead\.\w+|skilledOgre\.\w+|beatdown\.\w+|lifeless\.\w+|purpose\.\w+|combatMode\.\w+|fullMetal\.\w+|surprise\.\w+|recolored\.\w+|petite\.\w+|genius\.\w+|teamReliance\.\w+|suit\.\w+|niceShooting\.\w+|raisedGravity\.\w+|shootingMindset\.\w+|standOut\.\w+|minionMark\.\w+|sacrificial\.\w+|minionArmy\.\w+|minionSupporter\.\w+|adaptationSpend\.hit|blueprint\.\w+|offensiveDesign\.\w+|arcosianGenes\.\w+|majinGenes\.\w+|namekianGenes\.\w+|androidCybernetics\.\w+|cerealianGenes\.\w+|demonGenes\.\w+|earthlingGenes\.\w+|heranGenes\.\w+|nekoMajinGenes\.\w+|neoTuffleGenes\.\w+|shadowDragonGenes\.\w+|shinjinGenes\.\w+|yardratGenes\.\w+|focusArcosian\.\w+|focusCerealian\.\w+|focusDemon\.\w+|focusEarthling\.\w+|focusGlass\.\w+|focusHerans\.\w+|focusKonatsians\.\w+|focusMajins\.\w+|focusNamekians\.\w+|focusNeoTuffle\.\w+|focusShinjin\.\w+|focusYardrat\.\w+|konatsianSuperior\.\w+|defensiveDesign\.\w+)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    valid: () => true,
    doc: "Moving one hit with a Physical Attack or put in a Grapple, once a Round "
       + "(Rubbery Body's); moving away when hit, and the Movement after Collision Damage (Bouncy Physique's); a Physical "
       + "Attack through the ground, and 2(bT) Ki to double Diminishing Defense on a Simple one (Burrowed Strike's)." },
  // Majin Malice's: a Healing Surge given as Ki Points and Capacity; and the Power Up's Out-of-Sequence Maneuver.
  { match: /^(surge\.asKi|malice\.outOfSequence|costume\.mend|wound\.pressure|wound\.pressureMost|wound\.overwhelmDouble|wound\.oblivious|tail\.reachTaken|soak\.bySize|reduction\.taiChi|taiChi\.wound|miniature\.noPunchingDown)$/, phase: PHASES.REACTIVE, kind: F, ops: ["set"], valid: () => true,
    doc: "A Healing Surge's Life Points given as Ki Points and Capacity instead, the Capacity past its Max; the Basic "
       + "Attack, a Signature Technique or the Energy Charge out of sequence for 5(bT) Life Points." },
  // Elastic Tentacle's: this attack's Diminishing Defense doubled, ticked as it hits.
  { match: /^attack\.doublesDiminishing$/, phase: PHASES.REACTIVE, kind: F, ops: ["set"], valid: () => true,
    doc: "The Diminishing Defense this Attacking Maneuver gave the ones it hit, doubled - not on top of another increase." },
  // Denizen of the Demon Realm's: the Pressure Check's Dice Score while an Opponent suffers a Combat Condition you inflicted.
  { match: /^pressure\.inflicted$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to a Pressure Check while an Opponent suffers from a Combat Condition you inflicted (chat.mjs pressureCheck)." },
  // Demonic Combat's: the Wound against one suffering from a Combat Condition, and Damage Reduction against their attack.
  // Jolt Counter (1): the Wound Roll of Cross Counter's Basic Attack (chat.mjs, its offer).
  // Master of Openings (1): an attack made through the Exploit (chat.mjs strikeParts).
  { match: /^unique\.freeNamed\.[a-z]+$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "A Unique Ability with that word in its name, once a Combat Encounter without its Ki Point Cost, asked (maneuvers.mjs freeNamedUnique)." },
  // And Exploit Expert (1)'s Wound Roll.
  { match: /^(strike|wound)\.viaExploit$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "Added to the Strike or Wound Roll of an Attacking Maneuver made through the Exploit Maneuver." },
  // And Full Counter (1)'s Damage Reduction, Cross Counter chosen.
  { match: /^crossCounter\.(wound|damageReduction)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "Added to the Wound Roll of the Basic Attack the Cross Counter option of the Defend Maneuver gives." },
  // Beat-down Tactics (1): `clash.mightVsConditioned`, your side of a Might Clash against one (chat.mjs beatdownClashBonus).
  { match: /^clash\.mightVsConditioned$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to your side of a Might Clash against an Opponent suffering from a Combat Condition." },
  // Taunt (1): `damageReduction.vsCompelled`, against the attack of one with the Compelled Combat Condition (chat.mjs).
  { match: /^damageReduction\.vsCompelled$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to the Damage Reduction against the attack of one with the Compelled Combat Condition." },
  { match: /^(wound|damageReduction|combatRolls)\.vsConditioned$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to the Wound against one suffering from a Combat Condition, or to the Damage Reduction against such a "
       + "one's attack (chat.mjs conditioned)." },
  // Pinpoint Combat's "Increase the Wound Rolls of your Called Shots and Exploit Maneuvers by 2(T)".
  { match: /^wound\.calledOrExploit$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to the Wound Roll of an attack made with the Called Shot, or through the Exploit Maneuver - once." },
  // Evolved Right Eye's "Reduce the Critical Target for your Combat Rolls by 1": a Strike, a Dodge, a Wound.
  { match: /^criticalTarget\.combat$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "The Critical Target of a Combat Roll alone - its own floor still under it (chat.mjs rollSide)." },
  // Glass Combat's: the Glass Profile "an additional time per Combat Round through the Basic Attack Maneuver".
  { match: /^basicAttack\.([\w-]+)\.uses$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "More uses of that Profile through the Basic Attack each Combat Round (maneuvers.mjs whyNotThisProfile)." },
  // And its Surging 1(T): the Strike Roll of an attack of that Profile - main, second or applied.
  // Category Specialist: `strike.preferred.<category>` - the Strike with a Weapon of it; `preferred.<category>` - which it is.
  { match: /^strike\.preferred\.([\w-]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to a Strike made with a Weapon of that Weapon Category (Category Specialist's; gear.mjs weaponAttack)." },
  { match: /^preferred\.([\w-]+)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "Category Specialist's Preferred Category (maneuvers.mjs askCategoryWound)." },
  { match: /^strike\.profile\.([\w-]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to the Strike Roll of an Attacking Maneuver of that Profile (chat.mjs profileSlotStrike)." },
  // Way of the Serene's: "Your Dodge Rolls have their Critical Target reduced by 1".
  // And Focused Strike's (1): "Reduce the Critical Target of your Strike Rolls by 1."
  // And Injuring Wound's (1): "Reduce the Critical Target of your Wound Rolls by 1."
  { match: /^criticalTarget\.(dodge|strike|wound)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "The Critical Target of a Dodge, Strike or Wound Roll alone - its own floor still under it (chat.mjs rollSide)." },
  // Transfiguration Beam's: the Strike Roll's Critical Target for an attack of that Foundation.
  { match: /^criticalTarget\.(physical|energy|magic)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "The Critical Target of the Strike Roll of an Attacking Maneuver of that Foundation - its own floor still under it." },
  // Bouncy Physique's "Increase your Strike Rolls by 2(T) when using the Reflect Maneuver": one Maneuver's Strike Roll.
  { match: /^([a-z][\w-]*)\.strike$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "The Strike Roll of an Attacking Maneuver made with that Maneuver, by its id - `reflect.strike`." },
  // "Apply your Racial Saving Throw Bonus to Cognitive as well as Corporeal" (Warrior's Pride's).
  // Construct's: "Ignore the penalties for the Bruised or Injured Health Thresholds, but reduce your Steadfast Checks by 3
  // for the Critical Health Threshold and double its penalties" - a failure there costing nothing, or twice.
  { match: /^threshold\.(ignore|double)\.(bruised|injured|critical)$/, phase: PHASES.CORE, kind: F,
    ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "A Steadfast Check failed at that Health Threshold costs nothing (ignore), or twice what it would (double)." },
  { match: /^steadfast\.dice\.(bruised|injured|critical)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "Added to the Steadfast Check for that Health Threshold alone." },
  // Alternate Scale Structure's: "That selected Size Category becomes your base Size Category".
  { match: /^size\.(?:base|form|growth)\.(\w+)$/, phase: PHASES.TIER, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "The Size Category the character is built as, in place of the one picked on the sheet." },
  // Enhanced Organism's: "Gain the Alternate Upbringing Factor, ignoring its Racial Requirements".
  { match: /^factor\.ignoreRequirement\.([\w-]+)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"],
    valid: () => true, doc: "That Racial Factor's Racial Requirement does not apply to them (it only orders the list)." },
  { match: /^save\.racial\.(\w+)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "That Saving Throw gets the Racial Saving Throw Bonus too: 1(T), and its Critical Target 1 lower." },
  // "You automatically succeed all Steadfast Checks for the Bruised Health Threshold" (Saiyan Heritage's) - and never fail
  // one for it.
  { match: /^steadfast\.autoPass\.(\w+)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "That Health Threshold's Steadfast Check passed, and never failed - whatever would fail it." },
  // "Your minimum Action Cost for Combat Recovery is 1 Action" - the least a Maneuver priced in a range may be given.
  { match: /^(\w[\w-]*)\.actionCost\.minimum$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "The least Action Cost that Maneuver may be given." },
  // God of War's "add the Weapon Assisted Advantage to that Signature Technique without spending Technique Points".
  { match: /^technique\.free\.([\w-]+)$/, phase: PHASES.CORE, kind: F, ops: ["allow", "forbid", "set"], valid: () => true,
    doc: "A Signature Technique feature whose TP the character does not pay - its TP still the Technique's." },
  // God of Magic's "Reduce the TP Cost of all Magical Unique Abilities by 3 TP and ... the KP Cost ... by 2(T)".
  { match: /^unique\.(technical|magical)\.(tpCost|kiCost)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC, valid: () => true,
    doc: "The TP or KP Cost of every Unique Ability of that type. The TP never below half the listed cost." },
  { match: /^skill\.(\w+)\.bonus$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: (data, [k]) => k in (data.skillTable ?? data.skills ?? data.constructor?.SKILLS ?? {}),
    doc: "The Skill Bonus itself, as the sheet shows it." },
  // The same shape and the same fix: a CORE Slot whose values are derived later still.
  // Nothing in the library writes one yet, so this was latent rather than biting.
  { match: /^save\.(\w+)$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: (data, [k]) => k in (data.savingThrows ?? data.constructor?.SAVING_THROWS ?? {}),
    doc: "A Saving Throw." },
  { match: /^maneuver\.([\w-]+)$/, phase: PHASES.CORE, kind: F,
    ops: ["allow", "forbid", "set"],
    valid: () => true,
    doc: "Using one named Maneuver, by its id - `forbid maneuver.energy-charge`. For a "
       + "rule that names Maneuvers one by one rather than by what they are." },
  { match: /^defend\.(\w+)\.kiCost$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "Ki Point Cost of one option of the Defend Maneuver." },
  { match: /^intervene\.(\w+)\.kiCost$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "Ki Point Cost of one option of the Intervene Maneuver: defenseWall, deflect "
       + "or distantDeflect." },
  { match: /^(\w[\w-]*)\.kiCost$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "Ki Point Cost of one named Maneuver." },
  { match: /^steadfast\.spend\.([a-z0-9]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "So many stacks of the Resource named offered on your Steadfast Check's window, 1 to its Dice Score each - once a Round "
       + "(chat.mjs) - Rebellious Spirit (7)'s `steadfast.spend.rebellion += 1`." },
  { match: /^clash\.spend\.([a-z0-9]+)\.(defending|special|might)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "So many stacks of the Resource named offered on a Clash's window, each 1(T) on its Dice Score (2 on a Skill Clash) - once a "
       + "Round each: `defending`, a Clash an Opponent opened at you; `special`, one your Special Maneuver opened at an Opponent (chat.mjs "
       + "resourceClashOpen) - Rebellious Spirit (8), (9). `might`: any Might Clash against an Opponent, every time - Insightful Warrior's "
       + "Insightful Might." },
  { match: /^clash\.spendTiers\.([a-z0-9]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "How many (T) each stack of that Resource spent on a Clash gives, where not 1 (chat.mjs resourceClashOpen) - Insightful Might's "
       + "2(T) on a Might Clash." },
  { match: /^(\w[\w-]*)\.uses$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "Uses of one named Maneuver's limit, beyond its own - Energizing Training's \"use the Surge "
       + "Maneuver an additional time during each Combat Encounter\" is `surge.uses += 1`." },
  { match: /^(\w[\w-]*)\.encounterUses$/, phase: PHASES.CORE, kind: N, ops: ["set"], valid: () => true,
    doc: "That Maneuver so many times an Encounter in place of its once - \"loses the [1/Encounter] Keyword and gains the [M/Encounter] Keyword\" (use-maneuver.mjs byItsRound)." },
  { match: /^wound\.chargeForStack\.(\w+)$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "Your Attacking Maneuver deals an Opponent Damage while you hold a stack of that Resource of its own: an Energy Charge on it - its dice on the Wound Roll made - the "
       + "stack lost. In Re-do Wound, before the Damage is dealt; once a Round, once an attack (chat.mjs stackChargeOptions)." },
  { match: /^united\.lends\.([\w-]+)\.for\.(\w+)$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "An Ally joined your attack with the United Attack Maneuver: for a stack of that Resource, they enter that State for its duration - a button on its card, once "
       + "an Encounter (chat.mjs unitedLendButtons)." },
  { match: /^clash\.duelCharges(\d+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to your Duel Clashes with an Attacking Maneuver of yours that has so many Energy Charges or more (chat.mjs duelSideRows)." },
  { match: /^(\w[\w-]*)\.everyRound$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "One named Maneuver's [1/Encounter] a [1/Round] (use-maneuver.mjs byItsRound) - Deeper Blue (3)'s Concentrated Blue." },
  // An Attribute of yours as an attack's Damage Attribute (chat.mjs declaredSlots), an Advantage on it for this use, and one that may be taken for
  // every attack with what its Wound gains then (maneuvers.mjs favoredDamage) - Chosen by the Speed (2)(5), Inherited Love (2)(3).
  { match: /^attack\.damageAttribute\.(agility|force|tenacity|scholarship|insight|magic|personality)$/, phase: PHASES.REACTIVE, kind: F, ops: ["set"], valid: () => true,
    doc: "Answering its declaration: that Attribute's Modifier this Attacking Maneuver's Damage Attribute." },
  { match: /^attack\.advantage\.([\w-]+)$/, phase: PHASES.REACTIVE, kind: F, ops: ["set"], valid: () => true,
    doc: "Answering its declaration: that Advantage on this Attacking Maneuver, for this use." },
  { match: /^damageAttribute\.may\.(agility|force|tenacity|scholarship|insight|magic|personality)$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "That Attribute's Modifier may be your Damage Attribute: taken where it is the higher (maneuvers.mjs favoredDamage)." },
  { match: /^damageAttribute\.mayMore\.(agility|force|tenacity|scholarship|insight|magic|personality)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "That Attribute's Modifier so much higher where it is the Damage Attribute through `damageAttribute.may` (Source of Love (4))." },
  { match: /^damageAttribute\.mayWound\.(agility|force|tenacity|scholarship|insight|magic|personality)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to the Wound Roll of an attack made with that Attribute as its Damage Attribute through `damageAttribute.may`." },
  { match: /^wound\.vsSuffering\.([\w-]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to your Wound Rolls against a Character suffering from that Combat Condition (Terrifying Brilliance (1); chat.mjs sufferingWoundParts)." },
  { match: /^clash\.through\.([\w-]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to your Dice Score in the Clashes the effect so named opens - its verb's `through-<name>` (chat.mjs throughClashBonus)." },
  { match: /^nekoDama\.rerollFor\.(\w+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Neko Majin-Dama (7)'s reroll for so many stacks of that Resource, not one of its x an Encounter (chat.mjs damaRerollOption)." },
  { match: /^dice\.extra\.timesOver$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "How many more times the Tier of Power Extra Dice are applied to every Combat Roll \"ignoring the Tier of Power Limit\" - `dice.extra.times` is held "
       + "to one additional time between all that adds to it (chat.mjs limitedTimes)." },
  { match: /^dice\.extra\.timesVs\.([\w-]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "How many more times the Tier of Power Extra Dice are applied to your Combat Rolls against an Opponent suffering from that Combat Condition - "
       + "a Strike or Wound that reaches others as well rolls them apart, for that one alone (chat.mjs sufferingDice, sufferingDiceApart)." },
  { match: /^conditionKept\.([\w-]+)$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "That Combat Condition is not taken off your Opponents by an effect: only by its own end, or the GM's hand (conditions.mjs keptByOpponent)." },
  { match: /^weapon\.criticalVs\.([\w-]+)$/, phase: PHASES.WEAPON, kind: N, ops: ["set"], valid: () => true,
    doc: "The Critical Target of the Strike and Wound Rolls of an attack made with this Weapon that targets an Opponent suffering from that Combat "
       + "Condition (chat.mjs sharpTarget)." },
  { match: /^designQuality\.([\w-]+)$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "The Weapon a Trait had you design has that Quality in effect (read by the Quality's own file, `flagged`)." },
  { match: /^combatRolls\.vsSuffering\.([\w-]+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Added to your Combat Rolls against an Opponent suffering from that Combat Condition (chat.mjs tacticianParts)." },
  { match: /^mark\.([\w-]+)$/, phase: PHASES.CORE, kind: F, ops: ["allow"], valid: () => true,
    doc: "A mark one Trait puts up for a Maneuver's own script to read (`flagged(\"mark.<name>\")`) - Royal Blue's on Divine Flame, Deeper Blue "
       + "(4)'s on Concentrated Blue." },
  { match: /^threshold\.(\w+)\.at$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "Where one Health Threshold falls." },
  { match: /^stackCharges\.(\w+)$/, phase: PHASES.REACTIVE, kind: N, ops: ["set"], valid: () => true,
    doc: "Answering its declaration: Energy Charges for stacks of that Resource, one each - how many, asked, up to this (Powerful Love (3); chat.mjs "
       + "stackCharges)." },
  { match: /^(strike|dodge)\.rerollFor\.(\w+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "For so many stacks of that Resource, once a Round: your Strike again at an Opponent it missed (in the Wound's window), your Dodge again against an "
       + "Opponent's attack that hit you, no Counter Maneuver used on it (Re-do effects) - Striking Love (4)'s, Wild Love (4)'s." },
  { match: /^calledShot\.forStack\.(\w+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "The Called Shot for so many stacks of that Resource in place of its Action, asked, once a Round (Striking Love (3); use-maneuver.mjs calledShotChoices)." },
  { match: /^exploit\.undoneFor\.(\w+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "An Opponent's attack through the Exploit at you never triggered, for so many stacks of that Resource, once a Round: a button on its card before it is "
       + "rolled, what it cost them given back (Wild Love (3); chat.mjs exploitUndoneButtons)." },
  { match: /^(\w+)\.paidWith\.(\w+)$/, phase: PHASES.CORE, kind: N, ops: ["add"], valid: () => true,
    doc: "Each stack of the second Resource may be spent as so many of the first - `overwhelm.paidWith.overmaximum += 2` (Maximum the Overwhelm (1); "
       + "conditions.mjs payersOf). What spends asks `stacksFree`, and takes the first's own stacks first." },
  { match: /^(\w+)\.stacks$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "How many of a Resource you hold." },
  { match: /^(\w+)\.max$/, phase: PHASES.CORE, kind: N, ops: NUMERIC,
    valid: () => true,
    doc: "The most of a Resource you can hold." },
  // Immunity, written as forbidding the Condition itself: `forbid condition.compelled`.
  { match: /^condition\.(\w[\w-]*)$/, phase: PHASES.CORE, kind: F,
    ops: ["allow", "forbid", "set"],
    valid: () => true,
    doc: "Gaining one named Combat Condition. Forbidding it is immunity to it." }
];

/** Exact Slots, by name. */
const SLOTS = new Map(TABLE.map(slot => [slot.key, Object.freeze(slot)]));

/**
 * Look a Slot up by name, parameterised ones included.
 *
 * Returns undefined for a name the system does not know, which every caller treats as
 * an authoring error rather than a no-op.
 */
export function getSlot(key, data = null) {
  const exact = SLOTS.get(key);
  if (exact) return exact;

  for (const pattern of PATTERNS) {
    const found = key.match(pattern.match);
    if (!found) continue;
    // A pattern that names something the character does not have is still unknown:
    // `skill.stelth` must fail rather than silently become a Slot of its own.
    if (data && !pattern.valid(data, found.slice(1))) continue;
    return Object.freeze({ ...pattern, key, params: found.slice(1) });
  }

  return undefined;
}

/**
 * Whether an operation is allowed on a Slot.
 *
 * Adding dice to a number Slot is allowed wherever adding a number is: the dice are
 * rolled and the total is the number. "Regain 1d10(bT) Life and Ki Points" is the shape,
 * and it is a number by the time anything reads it.
 */
export function allowsOperation(slot, operation) {
  if (slot.ops.includes(operation)) return true;
  return (operation === "add-dice") && (slot.kind === KINDS.NUMBER) && slot.ops.includes("add");
}

/** Every exact Slot, for the sheet's reference list and for the tests. */
export function allSlots() {
  return [...SLOTS.values()];
}

/**
 * Operations that contradict rather than accumulate.
 *
 * Priority only breaks ties, and only between these: two effects that set a value, two
 * that impose a floor, one that forbids against one that allows. Adds and multiplies
 * never disagree - they all apply.
 */
export const CONFLICTING = Object.freeze(["set", "min", "max", "allow", "forbid"]);
