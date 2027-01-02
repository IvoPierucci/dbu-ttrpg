/**
 * The stimuli a Triggered or Automatic effect can answer.
 *
 * Unlike the Slots, this list is deliberately open: the rulebook has triggers that are
 * specific to one Trait, and we do not know them all. Adding one has to cost a row here
 * and a line where it fires - never a change to the parser, the interpreter, or any of
 * the places effects are consumed.
 *
 * Each Moment declares what it puts within reach. Reading something a Moment does not
 * provide is a compile error, so an effect that asks for incoming damage where there is
 * none is caught when it is written rather than in the middle of a fight.
 *
 * A few carry a limit of their own, which belongs to the trigger and not to any one
 * effect: Threshold fires once per Threshold per Encounter no matter how many effects
 * are waiting on it. That is independent of an effect's own x/Round or x/Encounter, and
 * both are enforced.
 */

/** Context an effect may read, by Moment. */
const CTX = {
  ATTACK: "attack",
  ATTACKER: "attacker",
  TARGET: "target",
  MANEUVER: "maneuver",
  TARGETS: "targets",
  ROLL: "roll",
  CLASH: "clash",
  DAMAGE: "damage",
  CATEGORY: "damageCategory",
  RESULT: "result",
  AMOUNT: "amount",
  THRESHOLD: "threshold",
  STATE: "state"
};

const TABLE = [
  // --- Named by the rulebook, using its own words ------------------------------
  {
    key: "threshold",
    label: "Knocked through a Health Threshold",
    provides: [CTX.THRESHOLD],
    // "This effect only occurs once for each Health Threshold during a single Combat
    // Encounter" - the limit belongs to the trigger, not to the effect using it.
    limit: { per: "encounter", each: "threshold", amount: 1 },
    // It waits for the Maneuver that caused it to finish.
    after: "maneuver",
    parameterised: true,
    doc: "Fires after the Maneuver that pushed you through finishes. Name a Threshold "
       + "to answer only that one."
  },
  {
    key: "defeated",
    label: "Reduced to your minimum Life Points",
    provides: [CTX.DAMAGE],
    limit: { per: "encounter", amount: 1 },
    parameterised: true,
    doc: "Fires before you are registered as Defeated, so something can still save you. "
       + "Only one effect of this kind per Encounter. Name a character to answer their "
       + "defeat instead of your own."
  },
  {
    key: "lethal-damage",
    label: "Damage would reduce your Life Points to 0 or below",
    provides: [CTX.DAMAGE],
    doc: "Offered on the Defeated card beside `defeated`, to the one at nothing - but not the Triggered/Defeated Keyword's: "
       + "not held to its one an Encounter, nor spending it, nor shut by what shuts that Keyword (the user's: Lion's Heart's)."
  },
  {
    key: "defeat-resolved",
    label: "Defeated, once it is settled",
    provides: [],
    doc: "After the defeat stands. This is when you leave any Transformation or State - "
       + "deliberately separate from `defeated`, which fires before it is settled."
  },
  { key: "start-of-encounter", label: "The Combat Encounter begins", provides: [],
    doc: "Fires when you enter the Encounter, so joining late still earns it." },
  { key: "start-of-round", label: "The Combat Round begins", provides: [] },
  { key: "tail-reach", label: "A Tail Attack reaches past your Melee Range", provides: [],
    doc: "Never fired: what a Triggered/Automatic toggle needs to stand on - Elongated Tail's reach, asked or taken as "
       + "the Tail Attack is aimed (maneuvers.mjs tailReach)." },
  { key: "rapid-movement", label: "You take Rapid Movement", provides: [],
    doc: "Fired as Rapid Movement is taken (use-maneuver.mjs takeRapidMovement) - Footwork's Defense Value. What is the "
       + "player's is asked in a window first." },
  { key: "surge-threshold", label: "A Healing Surge takes you above a Health Threshold you were under", provides: [],
    doc: "Fired once a Healing Surge's Life Points are back, where they cross a Health Threshold upward (chat.mjs takeSurge) - "
       + "Lightning Surge's. What is the player's is asked in a window first." },
  { key: "holding-back-lost", label: "You lose all stacks of Holding Back", provides: [],
    doc: "Fired in a Combat as the last stack of Holding Back goes, by whatever took it (dbu-ttrpg.mjs) - not as the "
       + "Encounter's start clears every Resource. Slow Starter's. What is the player's is asked in a window first." },
  { key: "brace", label: "You use the Brace Maneuver", provides: [],
    doc: "Fired as the Brace Maneuver is used, after its own effect (use-maneuver.mjs) - Team Survivalist's. What is the "
       + "player's is asked in a window first." },
  { key: "hype", label: "You use the Hype Maneuver", provides: [],
    doc: "Fired as the Hype Maneuver is used, after its own effect and before its card (use-maneuver.mjs) - Show Stopping "
       + "Performance's Options. What is the player's is asked in a window first." },
  { key: "energy-control-cost", label: "A Signature Technique or a Technical Unique Ability is about to be paid for",
    provides: [],
    doc: "Never fired: Energy Control (1)'s block is its Triggered/Automatic button, read by its window (chat.mjs "
       + "energyControlAsk) - with Technique Master (2), Automatic takes the 2(T) without asking." },
  { key: "unflinching-weapon", label: "Hit by an Armed Attack with a Physical Weapon for no Damage", provides: [],
    doc: "Never fired: Unflinching Resilience (2)'s block is its Triggered/Automatic button, read where the hit is settled "
       + "(chat.mjs unflinchingWeapon)." },
  { key: "superior-instead", label: "An effect would put you in the Raging State", provides: [],
    doc: "Never fired: This is a Super Saiyan (4)'s and Deeper into the Depths (4)'s block is its Triggered/Automatic button - \"you may enter "
       + "the Superior State instead of the Raging State\" - read where Golden Power (3) or Full Power of the Super Saiyan (5) is used "
       + "(chat.mjs ragingOrSuperior): Automatic, Superior; Triggered, asked which." },
  { key: "swagger-ended", label: "The effects chosen through Swaggering Wager end", provides: [],
    doc: "Never fired: Swaggering Wager (2)'s block is its Triggered/Automatic button, read as they end (chat.mjs swaggerEnds)." },
  { key: "concentrated-flare", label: "The Power Flare option of the Defend Maneuver is rolled", provides: [],
    doc: "Never fired: Concentrated Energy (3)'s block is its Triggered/Automatic button, read as the Power Flare is rolled "
       + "(chat.mjs concentratedFlare)." },
  { key: "overkill-damage", label: "An Attacking Maneuver's Damage would exceed your remaining Life Points", provides: [],
    doc: "Asked of whoever plays them once an attack's Damage is worked out, past their Life Points (chat.mjs overkillAnswer) - "
       + "Undying Determination's halving." },
  { key: "insult-won", label: "You win the Morale Clash for the Insult Maneuver", provides: [],
    doc: "Fired as the Insult's Clash is won and its Conditions on (chat.mjs settleInsult), its target named as `opponentUuid` - "
       + "Taunt's. What is the player's is asked in a window first." },
  { key: "snatch-won", label: "You take an Item with the Snatch Maneuver", provides: [],
    doc: "Fired as a Snatch's Clash is won and the Item taken (chat.mjs settlePickpocket), the one it was taken from named as "
       + "`opponentUuid` - Yoink's. What is the player's is asked in a window first." },
  { key: "analysis", label: "You use the Analysis Maneuver", provides: [],
    doc: "Fired once its target is Analyzed (use-maneuver.mjs), the target named as `opponentUuid` - Analytic Fighter's Options. "
       + "What is the player's is asked in a window first." },
  { key: "ally-critical-scored", label: "An Ally scores a Critical Result on a Combat Roll", provides: [],
    doc: "Fired on each of the roller's Allies holding an effect for it, as critical-scored is on the roller (chat.mjs rollSide) - "
       + "Dragon of Light (5). What is the player's is asked in a window first." },
  { key: "ally-hype", label: "An Ally uses the Hype Maneuver", provides: [],
    doc: "Fired on each of the user's Allies once the Hype's card is made (chat.mjs allyHyped) - Team Pose's Ki. What is the "
       + "player's is asked in a window first." },
  { key: "grappling", label: "You enter a Grapple as the Grappler", provides: [],
    doc: "Fired for the Grappler as a Grapple begins (chat.mjs beginGrapple) - Elongated Tail's Overwhelm. What is the "
       + "player's is asked in a window first." },
  { key: "stretch", label: "A Physical Attack or Grapple reaches past your Melee Range", provides: [],
    doc: "Never fired: what a Triggered/Automatic toggle needs to stand on - Rubbery Body's stretch, asked or taken as "
       + "the attack is aimed (maneuvers.mjs stretchReach)." },
  { key: "burrow", label: "A Physical Attack could go through the ground", provides: [],
    doc: "Never fired: what Burrowed Strike's Triggered/Automatic toggle stands on - asked or taken as the attack is "
       + "aimed (maneuvers.mjs burrowReach)." },
  { key: "temporary-awakening", label: "An effect gives you a Temporary Awakening", provides: [], parameterised: true,
    doc: "Fired as `temporaryAwakening(<id>)` is run, whether it gave the Awakening or what is had instead (On the Brink (3)'s Surging State) - "
       + "`temporary-awakening/zenkai`, Born for Battle (4)'s." },
  { key: "battle-born", label: "You gain a stack of Battle Born", provides: [],
    doc: "Fired as Born for Battle's stacks are gained (gainOneOf) or raised (raiseTo) - Primitive Durability's 3rd. What "
       + "is the player's is asked in a window first." },
  { key: "direct-hit", label: "You use the Direct Hit option of the Defend Maneuver", provides: [],
    doc: "Read where the hit is settled (chat.mjs): what answers it changes the Damage Category for your Damage alone - "
       + "Damage Inhibitor's 2nd. Automatic, or ticked in Respond." },
  { key: "guard-or-direct-hit", label: "You use the Direct Hit or Guard options of the Defend Maneuver", provides: [],
    doc: "Read where the Damage is settled (chat.mjs): the Damage Reduction it adds holds for that attack - Damage "
       + "Inhibitor's 3rd. Automatic, or ticked in Respond." },
  { key: "defeat-opponent", label: "You Defeat an Opponent with an Attacking Maneuver", provides: [],
    doc: "Fired for whoever made the Attacking Maneuver whose Damage Defeated them (combat.mjs, as knock-through), with who "
       + "it was (`defeatedLockOn` asks whether they were your Lock On Target). Asked in a window first where Triggered." },
  { key: "light-damage", label: "You would take less Damage than 1/2 your Soak Value from an Attacking Maneuver", provides: [],
    doc: "Read where an attack's Damage on you is settled (chat.mjs): what answers it - Hyper Resilience's - takes it all "
       + "away. Automatic, or ticked in the On being hit window." },
  { key: "area-clash-all-won", label: "You win every Clash of an area Clash that took in every Opponent of the Combat Encounter", provides: [],
    doc: "Fired once the last Clash of an area Clash kept as one group (`areaClash(..., allWon)`: its Sphere took in every Opponent of the "
       + "Combat Encounter not Defeated) is settled, every one won (chat.mjs areaGroupSettled) - Saiyan Superiority (4)'s. What is the "
       + "player's is asked in a window first." },
  { key: "unique-clash-won", label: "You win a Clash for the effects of a Unique Ability", provides: [],
    doc: "Fired for whoever won a Clash a Unique Ability called for - theirs or the one they answered - with who lost "
       + "(chat.mjs uniqueClashWon) - Psychic's. What is the player's is asked in a window first." },
  { key: "unique-concluded", label: "A Unique Ability is concluded, its Clash won", provides: [],
    doc: "Fired for whoever used it once all it does is done - Energy Drain's last Wound Roll (chat.mjs energyDrainConcluded); which, "
       + "`concludedUnique(id)`. What is the player's is asked in a window first." },
  { key: "sunlight-gained", label: "You gain a stack of Sunlight", provides: [],
    doc: "Fired as Arboreal's Sunlight is gained (moments-runtime.mjs stacksGained) - its (6)." },
  { key: "life-for-ki", label: "You trade Life Points for Ki through Shadow Dragon Genes", provides: [],
    doc: "Fired once Shadow Dragon Genes (2) has traded, `lostBT` the Life Points lost in base Tiers (chat.mjs shadowGenesTrade) - its "
       + "(5) and (6). What is the player's is asked in a window first." },
  { key: "cerealian-critical", label: "Your Critical Strike hits, Cerealian Genes' 3rd effect free", provides: [],
    doc: "Fired as an attack whose Strike Roll was a Critical Result hits, for one with Cerealian Genes' 3rd effect and Genetic Focus: "
       + "Cerealian's 2nd (chat.mjs cerealianWoundFor). What is the player's is asked in a window first." },
  { key: "demon-genes-superior", label: "You enter the Superior State through Demon Genes' 1d10", provides: [],
    doc: "Fired as its roll puts you in Superior (chat.mjs demonGenesRoll) - Phantom Genes'. What is the player's is asked in a window "
       + "first." },
  { key: "chaos-die", label: "Your Chaos Die is rolled", provides: [],
    doc: "Fired once the Chaos Die is kept, its result in `natural` (chat.mjs rollChaosDie) - Unpredictable's (1) and (3), Directed Chaos (4), "
       + "Sensation of Purity (3). What is the player's is asked in a window first." },
  { key: "demon-genes-rolled", label: "Your Demon Genes 1d10 is rolled", provides: [],
    doc: "Fired once Demon Genes' 1d10 is read, its Natural Result as changed by its Option in `natural` (chat.mjs demonGenesRoll) - "
       + "its (2). What is the player's is asked in a window first." },
  { key: "targeted-by-attack", label: "You are targeted by an Attacking Maneuver", provides: [],
    doc: "Fired for each one an attack is aimed at as it is declared, its maker aside (chat.mjs postAttack) - Majin Genes'. What is "
       + "the player's is asked in a window first." },
  { key: "adaptation-on-roll", label: "You spend Adaptation Points on a Combat Roll", provides: [],
    doc: "Fired as Adaptation Points are spent on a Combat Roll of yours, before it is rolled (`spent`, how many; `strikeSpent`, those on "
       + "its attack's Strike, where this is its Wound; `rollKind`, `attackRoll`; chat.mjs rollSide) - and on an attack's Wound Roll where "
       + "only its Strike had them - Genetic Focus: Angel's (5), Arcosian Genes', Konatsian Genes' (1). What is the player's is asked in a "
       + "window first." },
  { key: "adaptation-wound-damage", label: "Your Wound Roll with Adaptation Points spent on it deals Damage", provides: [],
    doc: "Fired once an attack's Damage is worked out, where Adaptation Points were spent on its Wound Roll and a target of it takes "
       + "Damage - once an attack (`spent`; chat.mjs rollAttackWoundWork) - Genetic Focus: Arcosian's (4). What is the player's is "
       + "asked in a window first." },
  { key: "saiyan-genes-passed", label: "You pass the Steadfast Check of Saiyan Genes' 4th effect", provides: [],
    doc: "Fired once that Steadfast Check is made and its Life and Adaptation Points are set (chat.mjs saiyanGenesPassed) - its (5). "
       + "What is the player's is asked in a window first." },
  { key: "adaptation-on-hit", label: "You spend Adaptation Points as you are hit", provides: [],
    doc: "Fired as Adaptation Points are spent on Damage Reduction as a hit is settled (`spent`; chat.mjs adaptationReductionFor) - "
       + "Konatsian Genes' (2). What is the player's is asked in a window first." },
  { key: "adaptation-spent", label: "You spend Adaptation Points", provides: [],
    doc: "Fired as Adaptation Points are spent, by an effect's script or a spending asked (`spent`, how many) - not lost, as Demon "
       + "Genes' (3) loses them (chat.mjs setResource, moments-runtime.mjs writeStateful) - Genetic Focus: Angel's. What is the "
       + "player's is asked in a window first." },
  { key: "plating-reduced", label: "Your Natural Armor has its Break Value reduced", provides: [],
    doc: "Fired as a piece of Natural Armor of yours loses Break Value or is destroyed, by whoever lowered it (natural-armor.mjs) - "
       + "Arcosian Genes' Genetic Survivor. What is the player's is asked in a window first." },
  { key: "adaptation-gained", label: "You gain an Adaptation Point", provides: [],
    doc: "Fired as Artificial Warrior's Adaptation Points are gained, by an effect or by Combat Blueprint (1) (moments-runtime.mjs "
       + "stacksGained) - Offensive Design's. What is the player's is asked in a window first." },
  { key: "spite-gained", label: "You gain a stack of Spite", provides: [],
    doc: "Fired as Need for Revenge's Spite is gained (moments-runtime.mjs stacksGained) - Stand Out Tuffle (6)'s. What is the player's is "
       + "asked in a window first." },
  { key: "comfort-gained", label: "You gain a stack of Comfort", provides: [],
    doc: "Fired as Comfortable Count's Comfort is gained (moments-runtime.mjs stacksGained). What is the player's is asked "
       + "in a window first." },
  { key: "botch-scored", label: "A Botch Result scored on a Combat Roll", provides: [],
    doc: "Once a roll, its outcome known - what does something of its own; `botch` is for what changes the roll itself, and nothing else of it is carried out "
       + "(chat.mjs outcomeTurn). Fury Infusement (5)." },
  { key: "critical-scored", label: "A Critical Result scored on a Combat Roll", provides: [],
    doc: "Fired once a Combat Roll of yours came out a Critical Result - and when one is declared so (chat.mjs rollSide, "
       + "declareStrikeCritical) - Evolved Right Eye's Critical Eye. An attack's Strike or Wound names its `foundation` "
       + "(Archetype Focus's). What is the player's is asked in a window first." },
  { key: "inflict-condition", label: "You inflict a Combat Condition on an Opponent", provides: [],
    doc: "Fired for whoever put a Combat Condition on an Opponent, while something between them was being settled (chat.mjs "
       + "conditionGained) - its context `inflictedUuid` (who gained it) and `condition`. What is the player's is asked in a window first." },
  { key: "inflict-shaken", label: "You inflict the Shaken Combat Condition on an Opponent", provides: [],
    doc: "Fired for whoever put Shaken on someone else - Terrify, the Bluff Attack, a Dirty Trick, a Technique's Condition, "
       + "Power Duel, and every mark kept on its giver's clock (chat.mjs shakenBy) - Terrifying Pressure's. What is the "
       + "player's is asked in a window first." },
  { key: "demonic-power-gained", label: "You gain a stack of Demonic Power", provides: [],
    doc: "Fired as Demonic Power is gained, with how many as `gained` (moments-runtime.mjs stacksGained) - Demons of the "
       + "Makyo Star's. What is the player's is asked in a window first." },
  { key: "heavy-hit", label: "An Opponent's Attacking Maneuver deals you 1/4 of your Maximum Life Points or more", provides: [],
    doc: "Fired for whoever an Opponent's Attacking Maneuver hit for Damage of a quarter (rounded up) of their Maximum Life "
       + "Points or more, once it is applied (chat.mjs applyAttackDamage) - Fight against Power's. What is the player's is "
       + "asked in a window first." },
  { key: "opponent-damage", label: "An Opponent's Attacking Maneuver deals you Damage", provides: [],
    doc: "Fired for whoever an Opponent's Attacking Maneuver dealt Damage to, once it is applied (chat.mjs applyAttackDamage) - "
       + "Energy of Revenge's. What is the player's is asked in a window first." },
  { key: "damage-by-attack", label: "You receive Damage from an Attacking Maneuver, anyone's", provides: [],
    doc: "Fired for whoever an Attacking Maneuver dealt Damage to, an Ally's too, once it is applied (chat.mjs applyAttackDamage) - Crazed Battle Lust's. "
       + "\"From an Opponent's Attacking Maneuver\" is opponent-damage. What is the player's is asked in Deal Damage's window." },
  { key: "attack-damage", label: "An Attacking Maneuver deals you Damage", provides: [],
    doc: "Fired for whoever an Attacking Maneuver dealt Damage to, whoever made it, once it is applied and its Health Threshold crossed "
       + "(chat.mjs applyAttackDamage) - Pride of Sadala's. Ticked in Deal Damage, its `requires` read for the Life Points the Damage leaves." },
  { key: "draining-ki", label: "Your Draining Attack gives back more than 5(bT) Ki Points from one of your Tier of Power or higher", provides: [],
    doc: "Fired for whoever made a Draining Attack that gave them back more than 5(bT) Ki Points - their base Tier - from an Opponent of their "
       + "Tier of Power or higher (chat.mjs applyAttackDamage) - Uncanny Monster's." },
  { key: "hit-not-knocked", label: "You are hit by an Attacking Maneuver and not knocked through a Health Threshold by it", provides: [],
    doc: "Fired for whoever an Attacking Maneuver hit, once its Damage (if any) is applied, where it knocked them through no Health Threshold "
       + "(chat.mjs applyAttackDamage) - Genetic Survivor's." },
  { key: "hit-below-soak", label: "You are hit by an Attacking Maneuver and receive less Damage than your Soak Value", provides: [],
    doc: "Fired for whoever an Attacking Maneuver hit, once its Damage (if any) is applied, where it was below the Soak Value that attack "
       + "met - as the Damage Category and the attack's own changes left it (chat.mjs applyAttackDamage) - Directed Wrath (4)'s. What is "
       + "the player's is asked in a window first; `attackerUuid` who made it, `cardId` its card." },
  { key: "counter-maneuver", label: "You are about to pay for a Counter Maneuver", provides: [],
    doc: "Fired as a Counter Maneuver's Counter Action(s) would be spent - its id as `maneuverId`, a Defend's Option as `defence` (chat.mjs "
       + "payCounter): what answers it with `counter.free` waives them (Mind over Monkey (3), Frenzied Assault (4)...). Answered only where "
       + "its requires hold, so its once a Round is counted only for the one it made free." },
  { key: "evil-points-spent", label: "You spend Evil Points", provides: [],
    doc: "Fired with how many as `spent` - set by hand (chat.mjs setResource) or taken off by a script (moments-runtime.mjs writeStateful) - "
       + "Power of Evil (4)'s." },
  { key: "defeat-escaped", label: "A Triggered/Defeated effect of yours used, and you are not Defeated after it", provides: [],
    doc: "Fired once an effect answering your Defeat left you standing (combat.mjs beginDefeat, chat.mjs on the Defeated card) - "
       + "Genetic Zenkai's." },
  { key: "defeat-ended", label: "You stop being Defeated, for any reason", provides: [],
    doc: "Fired as Life Points written leave you Defeated no longer in a Combat Encounter (combat.mjs registerDefeatHooks) - an Ally's healing and Will to "
       + "Survive, an effect of yours, a hand on the sheet; not a roll taken back, nor a Defeat still held till an attack is over. Mind Power ~ Ki (4)'s." },
  { key: "damaged-opponent", label: "Your Attacking Maneuver deals an Opponent Damage", provides: [],
    doc: "Fired for whoever made the Attacking Maneuver, once it dealt an Opponent of theirs Damage (chat.mjs applyAttackDamage), with them as "
       + "`targetUuid` - Genetic Aggressor's." },
  { key: "command-used", label: "You use the Command Maneuver on at least 1 Minion", provides: [],
    doc: "Fired for whoever used the Command Maneuver, once the Minions it targeted are Commanded (chat.mjs commandMinions), with how many "
       + "as `minions` - Master of Minions'." },
  { key: "minion-damage", label: "One of your Minions deals an Opponent Damage", provides: [],
    doc: "Fired for a Minion's Master as the Minion's Attacking Maneuver hits an Opponent of it for Damage, once it is applied (chat.mjs "
       + "applyAttackDamage), with the Minion as `minionUuid` - Ruler's." },
  { key: "ally-defeated", label: "An Ally is Defeated", provides: [],
    doc: "Fired for each Ally on the scene of whoever is Defeated, with them as `defeatedUuid`, whose Attacking Maneuver did it as "
       + "`knockerUuid` - a Minion's too, told by `defeatedMinion` (combat.mjs); `defeatedFirstTime`, their first Defeat this Combat Encounter (`defeatedFirst`) - Battle Tension's, From the Stars'. What is the "
       + "player's is asked in a window first." },
  { key: "ally-knocked", label: "An Ally is knocked through a Health Threshold", provides: [],
    doc: "Fired for each Ally on the scene of whoever is knocked through a Health Threshold, by anything, with them as `knockedUuid` "
       + "(combat.mjs announceThreshold) - Pieces of the Hive's (knockedBeside). What is the player's is asked in a window first." },
  { key: "opponent-knocked", label: "Someone is knocked through a Health Threshold by an Attacking Maneuver", provides: [],
    doc: "Fired for whoever has an effect answering it as anybody is knocked through a Health Threshold by an Attacking "
       + "Maneuver, with `knockedUuid` and `knockerUuid` (combat.mjs) - Wrath of the Dragon's (you or an Ally: knockedNear), "
       + "Mental Warfare's (anybody's), Opportunist's (an Ally's: knockedByAlly). What is the player's is asked in a window first." },
  { key: "opponent-steadfast-failed", label: "An Opponent fails a Steadfast Check", provides: [],
    doc: "Fired for whoever has an effect answering it as anybody fails a Steadfast Check, with `failedUuid` (chat.mjs "
       + "steadfastFailed) - Wrath of the Dragon's. What is the player's is asked in a window first." },
  { key: "empowered", label: "You are given Ki Points through the Empower Maneuver", provides: [],
    doc: "Fired for whoever is Empowered, once the Ki Points are theirs (use-maneuver.mjs transferKi): how many as `given`, the Actions spent on it as "
       + "`actionsSpent`, `givenByMinion` asked (Storm of Love (1), Power of Love (6)). Not where Genki takes them as its Ki Wager." },
  { key: "empowered-ally", label: "You give Ki Points to an Ally through the Empower Maneuver", provides: [],
    doc: "Fired for whoever Empowered, once the Ki is given, with who as `allyUuid` (use-maneuver.mjs transferKi) - Power of "
       + "the Weak's Bond. What is the player's is asked in a window first." },
  { key: "botch-seen", label: "A Botch Result is scored on a Combat Roll", provides: [],
    doc: "Fired for whoever has an effect answering it, as anybody's Combat Roll comes to a Botch Result, with whose as "
       + "`botcherUuid` (chat.mjs rollSide) - Karmic Reflection's. What is the player's is asked in a window first." },
  { key: "negative-energy-gained", label: "You gain Negative Energy", provides: [],
    doc: "Fired as Negative Energy is gained, with how many as `gained` (moments-runtime.mjs stacksGained) - Negative Ki's. "
       + "What is the player's is asked in a window first." },
  { key: "power-gained", label: "You gain a stack of Power", provides: [],
    doc: "Fired as Power is gained, with how many as `gained` (moments-runtime.mjs stacksGained) - Greed of the Hera's. "
       + "What is the player's is asked in a window first." },
  { key: "ki-regained", label: "You regain Ki Points", provides: [],
    doc: "Fired as Ki Points are regained - by an effect's script, a Ki Surge, Legend Realized - with how many as `regained` (moments-runtime.mjs "
       + "writeStateful, chat.mjs takeSurge, legendRealized) - Spiritual Master (2)'s. What is the player's is asked in a window first." },
  { key: "pressure-passed", label: "You succeed at a Pressure Check", provides: [],
    doc: "Fired once a Pressure Check succeeds, with the Demonic Power held before it as `powerBefore` (chat.mjs pressureCheck) - Fiendish Power "
       + "(6)'s, Fiendish Mastery (4)'s. What is the player's is asked in a window first." },
  { key: "counter-used", label: "You used a Counter Maneuver", provides: [],
    doc: "Fired once a Counter Maneuver is used, whatever it holds for its duration held (chat.mjs counterUsed) - what it gives there and then, "
       + "Class of the Watcher (3)'s Ki Points. What is the player's is asked in a window first; `maneuverId` which." },
  { key: "counter-spent", label: "You spend Counter Actions", provides: [],
    doc: "Fired as Counter Actions are spent, with how many as `spent` and this Combat Round's as `counterTotal` (combat.mjs spendActions) - "
       + "Divine Entity (3)'s, True Divinity (3)'s. What is the player's is asked in a window first." },
  { key: "overwhelm-spent", label: "You spend stacks of Overwhelm", provides: [],
    doc: "Fired as Overwhelm is spent - not lost, as Overwhelming Fighter (2) loses it - by an effect's script, a Maneuver's price or a "
       + "spending asked, with how many as `spent` (chat.mjs setResource, moments-runtime.mjs writeStateful) - Suppression of Power (6)'s. "
       + "What is the player's is asked in a window first." },
  { key: "overwhelm-transformation", label: "You spend Overwhelm on the Transformation Maneuver (Emperor (3))", provides: [],
    doc: "Fired once Emperor (3)'s Overwhelm is spent in the Transformation Maneuver's window, with how many as `spent` (chat.mjs) - "
       + "Mutant's Resilience (3)'s. What is the player's is asked in a window first." },
  { key: "instead-of-stack", label: "You would gain a stack through an effect", provides: [],
    doc: "Fired as a Trait's script is about to give a stack of a Resource - `insteadOf(\"aerodynamic\", 3)`: which Trait, which of its effects "
       + "(moments-runtime.mjs gainedInstead). Answered, what its script gives is gained in that stack's place - \"Instead of a stack of Overwhelm, "
       + "you may gain a stack of Over-Maximum through the 3rd effect of Aerodynamic\". What is the player's is asked in a window first." },
  { key: "overwhelm-gained", label: "You gain a stack of Overwhelm", provides: [],
    doc: "Fired as Overwhelm is gained, with how many as `gained` (moments-runtime.mjs stacksGained) - Redirected Energy's - and, where it is said, "
       + "the Trait it came through (`gainedThrough`) - Comfort in Brilliance (2)'s. "
       + "What is the player's is asked in a window first." },
  { key: "hit-concluded", label: "An Attacking Maneuver of yours that hit an Opponent is concluded", provides: [CTX.ATTACK],
    doc: "Fired once an Attacking Maneuver of yours that hit any number of Opponents has made its Wound Roll (chat.mjs "
       + "rollAttackWound), its Ki Point Cost as `attack.kiCost` - Redirected Energy's. What is the player's is asked in a "
       + "window first." },
  { key: "hit-unharmed", label: "You are hit by an Attacking Maneuver and take no Damage", provides: [],
    doc: "Fired for whoever an Attacking Maneuver hit for no Damage, once its Damage is settled (chat.mjs answerFor) - "
       + "Bio-Suit's Overwhelm. What is the player's is asked in a window first." },
  { key: "dodged-attack", label: "You dodge an Attacking Maneuver", provides: [],
    doc: "Fired for whoever's Dodge Roll beat an Attacking Maneuver's Strike - Angelic Defense's Dodge again among them "
       + "(chat.mjs answerFor) - Aerodynamic's Overwhelm. What is the player's is asked in a window first." },
  { key: "stacks-gained", label: "You gain a stack of that Resource", provides: [], parameterised: true,
    doc: "Fired as an effect gives you stacks of the Resource so named - triggered/stacks-gained/damacharge -, how many as `gained` (moments-runtime.mjs "
       + "stacksGained) - Mastered Mimicry (5)'s. Overwhelm, Power, Adaptation Points... have a Moment of their own." },
  { key: "steadfast-made", label: "You succeed at the Steadfast Check of one of your effects", provides: [], parameterised: true,
    doc: "Fired once the Steadfast Check an effect had you make (`steadfastEnter`) is passed and what it gives is given, written with what it named - "
       + "triggered/steadfast-made/life, Dormant Saiya Power (2)'s - Awoken Saiya Power (4), (6)." },
  { key: "would-gain", label: "You would gain a Combat Condition", provides: [], parameterised: true,
    doc: "Asked as it would be gained, written with the Condition's name - triggered/would-gain/fatigued (conditions.mjs setCondition, chat.mjs "
       + "gainedInstead): taken, what it does is had instead and the Condition is not gained. Sparking Limit Break (4)'s. Always the player's (WINDOW_MOMENTS)." },
  { key: "turn-begun", label: "Your turn has begun, what you chose at its start chosen", provides: [],
    doc: "Fired once a turn, after the turn's card is answered - or, unanswered, as its first Maneuver is used or it ends (chat.mjs turnSettled): for "
       + "what asks whether something was used at its start (`blockUsed`) - Explosive Fury (6)'s." },
  { key: "clash-lost", label: "You lose a Clash another Character opened", provides: [],
    doc: "Asked as it is lost, before its card says so (chat.mjs lostClashWon): what answers it with `clash.winInstead` wins it - Protection from Harm (4)'s for "
       + "5(bT) Ki Points, Chosen by Power (8)'s for a stack of Super Power. Its category and the Saving Throw it was answered with are `clashWith`'s." },
  { key: "not-hit", label: "An Attacking Maneuver that targets you does not hit you", provides: [],
    doc: "Fired for whoever an Attacking Maneuver did not hit, by a Dodge, a Parry or whatever else (chat.mjs notHitBy) - after dodged-attack where it "
       + "was a Dodge Roll - its maker as `attackerUuid` (`dodgedOpponent`), and whether it was an Absolute's half that reached them "
       + "(`absoluteMiss`). Angelic Instinct (2)'s." },
  { key: "legend-realized", label: "You benefit from Legend Realized", provides: [],
    doc: "Fired once Legend Realized has restored its Life and Ki Points (chat.mjs legendRealized) - Survivor's Plating. "
       + "What is the player's is asked in a window first." },
  { key: "hit-opponent", label: "You hit an Opponent with an Attacking Maneuver", provides: [],
    doc: "Fired once an Attacking Maneuver of yours has hit any number of Opponents, as its Wound Roll is about to be made "
       + "(chat.mjs rollAttackWound) - Overwhelming Fighter's Overwhelm. What is the player's is asked in a window first." },
  { key: "hit-character", label: "You hit any Character with an Attacking Maneuver", provides: [],
    doc: "As hit-opponent, an Ally hit too: `struck`, everyone it hit (chat.mjs answerHit). Not the winner of a Duel's - Forced Spirit "
       + "Fission's Ki Points lost." },
  { key: "knock-through", label: "You knock an Opponent through a Health Threshold", provides: [],
    doc: "Fired for whoever made the Attacking Maneuver whose Damage knocked them through (combat.mjs announceThreshold) - "
       + "Inherited Aggression's. What is the player's is asked in a window first." },
  { key: "steadfast-passed", label: "You pass the Steadfast Check for a Health Threshold", provides: [],
    doc: "Fired once the Steadfast Check for a Health Threshold is passed - rolled, or passed by an effect after failing "
       + "(chat.mjs rollSteadfastCheck) - Surprising Resilience's Overwhelm. What is the player's is asked in a window first." },
  { key: "steadfast-failed", label: "You fail a Steadfast Check", provides: [],
    doc: "Asked as the Check fails, before its card (chat.mjs rescueSteadfast): what turns it into a pass (steadfastPass) "
       + "- Primitive Durability's 5th." },
  { key: "heritage", label: "You trigger Saiyan Heritage's 2nd effect", provides: [],
    doc: "Fired by the effect itself (trigger(heritage)) - what Born for Battle's 3rd effect answers." },
  { key: "end-of-round", label: "The Combat Round ends", provides: [],
    doc: "Before the next one begins and anything comes back - Skill of the Watcher's Counter Actions still held." },
  { key: "start-of-turn", label: "Your turn begins", provides: [],
    doc: "Fires even when the turn is then skipped - for being Defeated, for Slowed at "
       + "three stacks, for anything answering this that takes the turn away. A skipped "
       + "turn is still your turn: you lost it, it did not stop existing. Durations "
       + "measured from this edge end on it either way." },
  { key: "opponent-start-of-turn", label: "An Opponent's turn begins", provides: [],
    doc: "Offered on that turn's own card (combat.mjs announceTurn adds whoever answers it to its subjects) - \"At the start of an "
       + "Opponent's Turn\". Always chosen: never by itself." },
  { key: "power", label: "You use the Power Up Maneuver", provides: [] },
  { key: "transform", label: "You enter this Transformation", provides: [] },
  { key: "apparel-burst", label: "You destroy a piece of Apparel through the Bursting Aspect", provides: [],
    doc: "Fired as Bursting destroys your Top Layer, entering a Transformation (transformations.mjs burstTopLayer), `pieceName` the piece - "
       + "Bursting Transformation (2)'s. What is the player's is asked in a window first." },
  { key: "revert-all", label: "You use the Revert Maneuver to leave all of your active Forms and Enhancements", provides: [],
    doc: "Fired once the Revert Maneuver has left every Form, Enhancement and Evolved Stage in use (use-maneuver.mjs) - Relax to Recover "
       + "(3)'s. What is the player's is asked in a window first." },
  {
    key: "state",
    label: "You enter a State",
    provides: [CTX.STATE],
    parameterised: true,
    doc: "Written as the State's own name, e.g. triggered/raging."
  },
  {
    key: "state-level",
    label: "You reach a higher Level of a State",
    provides: [],
    parameterised: true,
    doc: "Written as the State's own name, e.g. triggered/state-level/raging - a State already entered gone up a Level "
       + "(conditions.mjs). `from 3` on the block reads the Level reached - Raging's Apoplectic."
  },
  {
    key: "left-condition",
    label: "A Condition is taken off you",
    provides: [],
    parameterised: true,
    doc: "Written as the Condition's own name, e.g. triggered/left-condition/courage-mark - the last stack gone. Answerable "
       + "by anything, as left-state is (conditions.mjs) - Heart of Courage's."
  },
  {
    key: "left-state",
    label: "You leave a State",
    provides: [CTX.STATE],
    parameterised: true,
    doc: "Written as the State's own name, e.g. automatic/left-state/superior. The "
       + "other end of entering one, and answerable by anything - `on-removed` is the "
       + "State's own Moment about itself and only its own effects hear it."
  },

  // --- From the flow of combat this system already implements ------------------
  { key: "declare-maneuver", label: "A Maneuver is declared", provides: [CTX.MANEUVER, CTX.TARGETS] },
  { key: "on-used", label: "This Maneuver is used", provides: [CTX.MANEUVER, CTX.TARGETS],
    doc: "What a Maneuver does when it is used, written in its own file as `[on used]`. "
       + "Only that Maneuver's own script hears it - it is about this Maneuver, not "
       + "about every Maneuver you play, which is what `declare-maneuver` is for." },
  { key: "combat-roll", label: "A Combat Roll is about to be made", provides: [CTX.ROLL] },
  {
    key: "clash-resolved",
    label: "A roll is read, and you know what it came to",
    provides: [CTX.CLASH, CTX.ROLL],
    doc: "After the dice are read - which is the point of it. It fires for a lone "
       + "Skill roll or Steadfast Check as well as for a Clash; the clash context is "
       + "there only when there was one, so an effect that needs it says so and rules "
       + "itself out of the rest. Karmic Boost and "
       + "Karmic Chance are chosen once the result is in, so they need a moment that "
       + "comes after the dice rather than before them. Reads clash.lost (you are the "
       + "side that lost), clash.answering (you did not start it), clash.margin (how "
       + "far behind), and one of clash.combatRoll / clash.skill / clash.save / "
       + "clash.might for the kind of roll it was settled on. A Clash is always the "
       + "same kind on both sides."
  },
  { key: "clash-win", label: "You win a Clash", provides: [CTX.CLASH] },
  { key: "clash-lose", label: "You lose a Clash", provides: [CTX.CLASH] },
  { key: "defending", label: "You Defend against an attack", provides: [CTX.ATTACK, CTX.ATTACKER] },
  { key: "hit", label: "Your attack connects", provides: [CTX.ATTACK, CTX.TARGET],
    doc: "Hitting for no damage is still a hit: Soak and Damage Reduction taking the "
       + "Wound Roll down to nothing is not a miss. An Absolute Attack deals Damage "
       + "without hitting and does not fire this - \"it does not count as hitting a "
       + "Character with an Attacking Maneuver ... for any of the attacking Character's "
       + "effects\", and the Damage it deals does not count either. For the one it reached "
       + "it is a hit (the owner's ruling)." },
  { key: "miss", label: "Your attack fails", provides: [CTX.ATTACK, CTX.TARGET],
    doc: "Failing to hit at all: the Strike lost, the target dodged, an Intervene "
       + "deflected it, or a Defend Maneuver avoided it completely. An Absolute Attack "
       + "that deals Damage anyway has still missed. An Ally taking the hit through "
       + "Intervene is not a miss on the first target - the target changed." },
  { key: "being-hit", label: "An attack connects on you", provides: [CTX.ATTACK, CTX.ATTACKER] },
  { key: "before-wound", label: "Before the Wound Roll", provides: [CTX.ATTACK, CTX.CATEGORY] },
  { key: "damage-applied", label: "Your Life Points are reduced by Damage, or by another's effect", provides: [CTX.DAMAGE, CTX.ATTACKER],
    doc: "Fired for whoever loses Life Points to an attack's Damage, Collision Damage, Damage Over Time, Poisoned, Compelled or another's effect - "
       + "never of their own doing (chat.mjs lifeTaken) - Sleeping's end." },
  { key: "end-of-turn", label: "Your turn ends", provides: [],
    doc: "The other edge of the same turn, and it fires on a skipped turn too." },
  { key: "steadfast-check", label: "You make a Steadfast Check", provides: [CTX.RESULT] },
  { key: "botch", label: "You score a Botch Result on a Combat Roll", provides: [CTX.ROLL],
    doc: "Read once the Natural Result is - Celestial Potential's. What answers it turns the Botch's penalty into its own." },
  { key: "critical", label: "You score a Critical Result on a Combat Roll", provides: [CTX.ROLL],
    doc: "Read once the Natural Result is, with the Critical Extra Dice - Celestial Potential's 2(T) more." },
  { key: "healing-surge", label: "You take a Healing Surge", provides: [CTX.AMOUNT] },
  { key: "lucky-higher", label: "Your Lucky reroll comes out higher than the first", provides: [],
    doc: "Fired on whoever's Lucky it was as a d10 rerolled through Lucky's (1) is higher than the first (chat.mjs luckyHigher) - Blessed by "
       + "Fate (1)'s stack of Chance. Not where its reroll was paid with Chance, nor once its Natural Result was raised with Chance." },
  { key: "divine-spent", label: "You spend Divine Ki Points", provides: [],
    doc: "Fired as Divine Ki Points are spent - a Maneuver's price, a Ki Wager, a roll's, a Clash's (chat.mjs divineSpent) - with `spent`: "
       + "Godly Training (3)'s Ki Points." },
  { key: "power-spent", label: "You spend stacks of Power", provides: [],
    doc: "Fired as stacks of Power are spent for an effect - a Healing Surge's (Paranormal Power (3)), a Clash's (Overflowing Power (2)) - with "
       + "`spent`, how many: High Majin Power (3)'s Ki Points." },
  { key: "damage-cut", label: "You would receive Damage from an Attacking Maneuver - lowered by an amount", provides: [],
    doc: "Offered in Take Damage's \"Before the Damage\" (chat.mjs dealDamageWindow): ticked, it fires there and the Damage taken is lowered by "
       + "what it wrote in `damage.cut` - Unending (3)'s \"reduce the Damage by your Surgency\". Always the player's (WINDOW_MOMENTS)." },
  { key: "near-damage-cut", label: "You or an Ally would receive Damage from an Opponent's Attacking Maneuver", provides: [],
    doc: "A button on the attack's card for whoever holds it, from its Wound Roll till that Damage is dealt (chat.mjs nearDamageButtons): "
       + "pressed, it fires and the Damage is lowered by what it wrote in `damage.cut` - Paragon (3)'s. Always the player's (WINDOW_MOMENTS)." },
  { key: "near-damage-raise", label: "An Opponent would receive Damage from your or an Ally's Attacking Maneuver", provides: [],
    doc: "The same button, on the other side (chat.mjs nearDamageButtons): the Damage raised by what it wrote in `damage.raise` - "
       + "Renegade (3)'s. Always the player's (WINDOW_MOMENTS)." },
  { key: "surge-maneuver", label: "You use the Surge Maneuver", provides: [],
    doc: "Fired as the Surge Maneuver's Surge is chosen, before what it gives back is worked out (chat.mjs takeSurge) - Evolutionary "
       + "Peak (4)'s `surge.regainedTimes`. What is the player's is asked in a window first." },
  { key: "uses-counted", label: "A Maneuver counted this Combat Encounter is used", provides: [],
    doc: "Fired as a Maneuver whose file says `countsUses: true` is used in a Combat Encounter, once it is counted (maneuvers.mjs "
       + "countEncounterUse) - what a Grand Trigger of so many uses answers (`usedTimesThisEncounter`)." },
  { key: "full-awakening", label: "You use the Full Awakening Maneuver", provides: [],
    doc: "Fired once the Grand Awakening is active and its Life and Ki are back (transformations.mjs fullAwakening) - Boundless Majin (7)'s." },
  { key: "ki-surge", label: "You take a Ki Surge", provides: [CTX.AMOUNT],
    doc: "Fired once its Ki and Capacity are back (chat.mjs takeSurge), `surgeManeuver` where it was the Surge Maneuver's - "
       + "Never Surrender's. What is the player's is asked in a window first." },
  { key: "counter-maneuver", label: "You use a Counter Maneuver", provides: [CTX.ATTACK] },
  { key: "counter-window", label: "You could act out of sequence", provides: [CTX.ATTACK] },

  // --- Gaining and losing something --------------------------------------------
  // Written `[on applied]` and `[on removed]` rather than with a slash, because that is
  // how they read on a Condition: the thing they answer is the Condition itself.
  { key: "on-applied", label: "This is applied to you", provides: [],
    doc: "Fires once when the Condition, State or Transformation carrying it is gained. "
       + "Not per stack - gaining a second stack does not fire it again." },
  { key: "on-removed", label: "This is taken off you", provides: [],
    doc: "Fires once when it is lost, whether that was waited out, cured or cancelled." }
];

const MOMENTS = new Map(TABLE.map(moment => [moment.key, Object.freeze(moment)]));

/**
 * Look a Moment up.
 *
 * A parameterised Moment is written `defeated(Focus)` or `threshold/bruised`; the name
 * before the parameter is what is looked up, and the parameter says who or what it is
 * about rather than naming a different Moment.
 */
export function getMoment(key) {
  const bare = String(key).split(/[(/]/)[0];
  const moment = MOMENTS.get(bare);
  if (!moment) return undefined;

  const parameter = String(key).match(/[(/]([^)]+)\)?$/)?.[1] ?? null;
  if (parameter && !moment.parameterised) return undefined;

  return parameter ? Object.freeze({ ...moment, parameter }) : moment;
}

/** Whether a Moment puts a piece of context within reach. */
export function provides(moment, what) {
  return (moment.provides ?? []).includes(what);
}

/** Every Moment, for the reference list and the tests. */
export function allMoments() {
  return [...MOMENTS.values()];
}

export { CTX };
