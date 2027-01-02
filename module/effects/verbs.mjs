/**
 * Things an effect can do, as opposed to values it can change.
 *
 * A Slot is a number or a flag that some line of the pipeline reads. A verb is an act:
 * losing a Condition, taking a Surge, leaving a State. They are declared here rather
 * than only existing as cases in a switch, for the same reason the Slots are a closed
 * list - a name nobody implements has to be an authoring error caught when it is
 * written, not a warning in the console during a fight.
 *
 * The list is kept free of Foundry so that both the compiler and the runtime can read
 * it: the compiler checks names against it, and the runtime dispatches on them.
 */

/**
 * Which of a verb's arguments are names rather than amounts.
 *
 * A bare word in an argument list is a word - the name of a Condition, a State, a
 * Resource, a duration - and it used to be read as a path off the character, find
 * nothing, and resolve to 0. `expires(recovery, start-of-next-turn)` reached the runtime
 * as `expires(0, 0)`, which refuses on its first line and says nothing, so no duration
 * written in a file had ever been set.
 *
 * Declared per verb rather than guessed from the shape of the argument, because the shape
 * does not say: `enterState(superior, tierOfPower)` wants a word and then a number, and
 * both are bare words on the page.
 */
export const VERBS = Object.freeze({
  remove: {
    args: [0, 1],
    names: [0],
    doc: "Take a Combat Condition off. With no name, the one carrying this effect."
  },
  gain: {
    args: [1, 2],
    names: [0],
    doc: "Gain a Combat Condition, optionally several stacks of it. On top of what is "
       + "already held, which is what gaining one means - the Condition's own maximum "
       + "still caps it."
  },
  steadfastEnter: {
    args: [2, 3],
    names: [1, 2],
    doc: "Make a Steadfast Check, the amount added to its Dice Score (-2 takes 2 off); passed, enter the named State - or, named `life`, "
       + "your Life Points 1 (Dormant Saiya Power's) - for "
       + "the duration named after it - Saiyan Heritage's Undying \"until the end of your next turn\" (next-turn)."
  },
  trigger: {
    args: [1, 1],
    names: [0],
    doc: "Fire a Moment: what answers the named one answers it now - Saiyan Heritage's 2nd effect firing heritage, which "
       + "Born for Battle's 3rd answers."
  },
  raiseTo: {
    args: [2, 6],
    names: [1, 2, 3, 4, 5],
    doc: "Set each named Resource to at least this many stacks, past its ceiling, never lowering one - Born for Battle's "
       + "\"set the number of Battle Born stacks on each Combat Roll to 3, regardless of the limit\"."
  },
  gainOneOf: {
    args: [2, 6],
    names: [0, 1, 2, 3, 4, 5],
    doc: "Gain a stack of one of these Resources, the character's player choosing which - Born for Battle's \"apply it "
       + "to either Strike, Dodge, or Wound (you decide)\". One already at its ceiling is not offered."
  },
  takeOneCondition: {
    args: [2, 8],
    names: [0, 1, 2, 3, 4, 5, 6, 7],
    doc: "One of these marks or Conditions, chosen by whoever plays the character - or none - in place of any other of them "
       + "held: the Stance Maneuver's \"Your maximum number of concurrent Stances is 1\" (conditions.mjs takeOneCondition)."
  },
  temporaryAwakening: {
    args: [1, 2],
    names: [0],
    doc: "Gain a stack of the named Awakening (its file's id) as a Temporary Awakening of the level after it (1 by default) - Born "
       + "for Battle (4)'s Zenkai: till the end of the Combat Encounter, outside the Awakening Limit (transformations.mjs)."
  },
  gainGear: {
    args: [1, 1],
    names: [0],
    doc: "Gain a Basic Item, by its file's id - Snack Fiend's Snack, on the Gear tab."
  },
  reduceOpponentLife: {
    args: [1, 1],
    names: [0],
    doc: "The Opponent the Moment names - who lost the Clash - loses Life Points equal to the named Attribute's Modifier: "
       + "Psychic's \"reduce that Opponent's Life Points by your Insight Modifier\"."
  },
  lifeForStacks: {
    args: [2, 3],
    names: [0, 2],
    doc: "Life Points spent for as many stacks of a Resource: which, at most how many (bT) - how many, asked; `all`, as many as there is room for "
       + "(chat.mjs lifeForStacks) - Disorientating Darkness (5)."
  },
  upkeepWhileIn: {
    args: [3, 3],
    names: [0, 1],
    wantsUse: true,
    doc: "A State this effect holds you in while in its Transformation (enterStateWhileIn): so many stacks of a Resource spent, or it is left - asked "
       + "where they are held, left where they are not (chat.mjs upkeepWhileIn) - Disorientating Darkness (6)."
  },
  clashForEither: {
    args: [5, 9],
    wantsUse: true,
    names: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    doc: "clashForCondition with a second Condition after the first: gained in its place by one who had the first already as the Clash is won."
  },
  enterStateSpared: {
    args: [1, 3],
    names: [0, 2],
    doc: "enterState, a State's second effect ignored for it - the Surging State's Fatigued (chat.mjs enterSurgingSpared)."
  },
  drawDesign: {
    args: [1, 1],
    names: [0],
    doc: "A copy of the Weapon the Trait so named had you design, whole and in hand, every other copy of it destroyed (racial.mjs drawDesign)."
  },
  allyEmpowers: {
    args: [1, 1],
    wantsUse: true,
    doc: "The Ally targeted by the Maneuver being declared may Empower you out of sequence, as if so many Actions were spent - a button for them on its "
       + "card (Power of Love (5); chat.mjs allyEmpowers)."
  },
  markGiver: {
    args: [2, 2],
    names: [0],
    doc: "On the Ally whose Empower this Moment answers (empowered): that mark, so much, until the end of their turn or the start of their next, "
       + "whichever is last (Power of Love (6); chat.mjs markGiver)."
  },
  clashForStacks: {
    args: [4, 4],
    names: [0, 1, 2],
    wantsUse: true,
    doc: "clashForCondition with one Saving Throw, the Condition's stacks an amount: which, until when, the Saving Throw, how much - Storm of Love (2)'s "
       + "Love-Struck (chat.mjs clashForCondition)."
  },
  legendForKi: {
    args: [0, 0],
    doc: "2d10(T) Ki Points, the roll considered a Legend Realized for every effect of yours - what raises and what answers one - no Power Level "
       + "added, no Life Points (Resplendent Energy (2); chat.mjs legendRealized)."
  },
  drainingNow: {
    args: [0, 0],
    doc: "What the Draining Aspect takes from your Ki Points, taken now - \"apply the reduction to your Ki Points from the effects of Draining\" "
       + "(Shining Evolution (5)(6)). Its own script, by whatever halves or moves it (traits/aspects/draining.dbu)."
  },
  legendAgain: {
    args: [0, 0],
    doc: "What entering this Form gave through Legend Realized, gained again - Under Pressure (2)'s doubling (chat.mjs legendAgain)."
  },
  legendShared: {
    args: [1, 1],
    names: [0],
    doc: "Legend Realized not gained: `allies` - your Allies within a Standard Sphere regain 1/2 its Dice Score as Life and Ki Points; "
       + "`opponents` - your Opponents there lose as many Life Points. Entering a Form just gave one: taken back, its Dice Score used; else "
       + "rolled (Inspiring, Overwhelming Transformation (2); chat.mjs legendShared)."
  },
  enteredGains: {
    args: [1, 1],
    names: [0],
    doc: "The Transformation just entered (the transform Moment's) gains that Aspect until it is left - Bursting acting now (Bursting "
       + "Transformation (3); transformations.mjs giveAspectWhileIn)."
  },
  ignoreAspectForKarma: {
    args: [1, 2],
    names: [0, 1],
    doc: "1 Karma Point: that Aspect ignored until the start of your next turn, and the Condition it gave (the second name) taken off - Rampaging's own."
  },
  ignoreAspectHere: {
    args: [1, 1],
    names: [0],
    doc: "That Aspect ignored on the Mastered Transformations just entered that have it, for as long as they are in use - Bulky's (`ignoresAspect`)."
  },
  sayNearest: {
    args: [2, 2],
    names: [0],
    doc: "Says whom that Condition is against: the nearest Opponent - with a 2, the nearest Character (Rampaging). Said alone: the table keeps whom."
  },
  rollToIgnoreAspect: {
    args: [1, 2],
    names: [0],
    doc: "1d10 less that Aspect's level: the number given or more (7 unwritten), that Aspect ignored until the start of your next turn "
       + "(Self Control (2); chat.mjs rollToIgnoreAspect)."
  },
  legendRealized: {
    args: [0, 0],
    names: [],
    doc: "Legend Realized, granted by an effect - a Talent's - under none of the Transformation Maneuver's limits "
       + "(chat.mjs legendRealized): 2d10(T) + the Power Level, restored as Life and Ki Points."
  },
  kiForLife: {
    args: [0, 0],
    names: [],
    doc: "Discarded Divinity's: \"spend Ki Points up to an amount equal to 1/2 of your Max Capacity to regain an equal "
       + "number of Life Points\" - how much asked of whoever plays them (chat.mjs kiForLife)."
  },
  comfortForOverwhelm: {
    args: [0, 0],
    names: [],
    doc: "Comfortable Count's: every stack of Comfort for as many of Overwhelm (to its most) - and with more Comfort than "
       + "Overwhelm's most, the Power Up or the Transformation Maneuver offered out of sequence (chat.mjs)."
  },
  rulerAllies: {
    args: [0, 0],
    names: [],
    doc: "Ruler's: 2 stacks of Overwhelm spent, and the Allies ticked as within a Large Sphere around you Ruled - Soak "
       + "Value and Combat Rolls 1(T) higher - until the start of your next turn (chat.mjs rulerAllies)."
  },
  shardCarriers: {
    args: [0, 0],
    names: [],
    doc: "Glass Shards (1)'s: each the attack hit a Shard Carrier till the start of your next turn (chat.mjs shardCarriers)."
  },
  shardStrike: {
    args: [0, 0],
    names: [],
    doc: "Glass Shards (5)'s: a Shard Carrier picked, a Basic Attack of the Glass Profile at them offered (chat.mjs shardStrike)."
  },
  shardBurst: {
    args: [0, 0],
    names: [],
    doc: "Glass Shards (6)'s: a Shard Carrier picked, a Clash, and Glass around them (chat.mjs shardBurst)."
  },
  debuff: {
    args: [0, 0],
    doc: "Spirit of Namek's Debuffer: a Studied Opponent picked, a Clash (Cognitive) - won, Impediment till the end of this "
       + "turn (chat.mjs debuff)."
  },
  lifeBurn: {
    args: [0, 0],
    doc: "Spirit of Namek's Life Burn: a quarter of the Maximum Life Points off it and the Life Points, Combat Rolls 2(T) "
       + "till a Steadfast Check is failed (chat.mjs lifeBurn)."
  },
  namekianTechnique: {
    args: [0, 0],
    doc: "Namekian Techniques (4): an Opponent picked - Studied, the Basic Attack or a Signature Technique out of sequence at "
       + "them; not, Studied for the Round (chat.mjs namekianTechnique)."
  },
  studyAll: {
    args: [0, 0],
    doc: "Every other Character on the scene Studied by you till the end of the next Combat Round - Giant's Vantage's \"All other "
       + "Characters are Studied\" (chat.mjs studyAll)."
  },
  enterLinked: {
    args: [1, 1],
    names: [0],
    wantsUse: true,
    doc: "The Transformation this effect's belongs to Linked to this Enhancement as it is entered: had - or given while that one is in use - "
       + "and entered beside it, any other Enhancement left (chat.mjs enterLinked) - Unsealed Instinct's Autonomous Ultra Instinct."
  },
  studyCharacter: {
    args: [0, 0],
    doc: "Intelligent Fighter (2): a Character who attacked this Round picked - Studied till the end of the next (chat.mjs "
       + "studyCharacter)."
  },
  reabsorbGoops: {
    args: [1, 1],
    doc: "From Goop: your Goops ticked and Defeated, half their Life Points back - 0 one for each Action spent and none made this "
       + "Turn (6), 1 any number (7) (chat.mjs reabsorbGoops)."
  },
  copyClone: {
    args: [0, 0],
    doc: "Copy Clone: a Duplicate Minion of the Character targeted, yours, made beside you (chat.mjs copyClone)."
  },
  yakiMaster: {
    args: [0, 0],
    doc: "Yaki Master (2): not Bonded, a Yaki of yours asked - its Act Phase this Combat Round and a Counter Action more (chat.mjs yakiMaster)."
  },
  consumeBrood: {
    args: [0, 0],
    doc: "Consumable Minions: your Brood Parent Minions ticked and Defeated, a quarter of their Ki back (up) (chat.mjs consumeBrood)."
  },
  pokoMinion: {
    args: [0, 0],
    doc: "Poko Priest: a Namekian Minion made beside you, the Dark Vassal Factor and its 2(bT) Attribute Points said (chat.mjs pokoMinion)."
  },
  commandMinions: {
    args: [0, 0],
    doc: "Command: Minions of yours picked, up to the Standard Actions left - those Actions lost, each Minion its Act Phase "
       + "this Combat Round and a Counter Action more (chat.mjs commandMinions)."
  },
  spectatorCheer: {
    args: [0, 0],
    doc: "Spectator (1): an Ally picked, their Combat Rolls 1(bT) till the start of your next turn (chat.mjs spectatorCheer)."
  },
  spectatorLeft: {
    args: [0, 0],
    doc: "Spectator left: its Ally's bonus off (chat.mjs spectatorLeft)."
  },
  motivatingPerformance: {
    args: [0, 0],
    doc: "Motivating Performance: the Allies within a Sphere ticked - Motivated, a quarter of your Personality Modifier, while "
       + "you are Hyped (chat.mjs motivatingPerformance)."
  },
  analyticFighter: {
    args: [1, 1],
    names: [0],
    doc: "Analytic Fighter: the named Option's (damageAnalysis, weak, offensive, defensive, critical, teamwork) - its mark on the one "
       + "Analyzed, and its Clash where it has one (chat.mjs analyticFighter)."
  },
  silentFootsteps: {
    args: [0, 0],
    doc: "Silent Footsteps (1): a Skill Clash (Stealth vs Perception) at each Opponent - won, Hidden from them till the end of "
       + "your next turn or your attack at them (chat.mjs silentFootsteps)."
  },
  yoinkGrenade: {
    args: [0, 0],
    doc: "Yoink (2): a Grenade of yours given to the one Snatched from - the Throw at them with it as their next turn begins "
       + "(chat.mjs yoinkGrenade)."
  },
  yoinkGuard: {
    args: [0, 0],
    doc: "Yoink (3): Guard Down on the one Snatched from, against your next Attacking Maneuver at them this turn (chat.mjs "
       + "yoinkGuard)."
  },
  enhancedMark: {
    args: [0, 0],
    doc: "Enhanced Search (5): a Character picked, a Clash (Perception/Clairvoyance vs Stealth/Concealment) - won, Marked till "
       + "the start of your next turn (chat.mjs enhancedMark)."
  },
  standardOutOfSequence: {
    args: [0, 0],
    doc: "A Standard Maneuver of 1 Action of the character's choice, out of sequence (chat.mjs "
       + "standardOutOfSequence). Unspent where none is picked."
  },
  wildCards: {
    args: [1, 1],
    // Its mode a word, not an amount (2026-12-12: read as one, "pick" was looked up on the character and nothing switched).
    names: [0],
    doc: "Whimsical Majin's Wild Cards: pick (one on, entering it), swap (one for another), all (Wild Round), turnEnd (its count kept) - "
       + "chat.mjs wildCards."
  },
  surgeOutOfSequence: {
    args: [0, 0],
    doc: "A Surge of the character's choice, the Surge Maneuver out of sequence (Honorable Demon (4); chat.mjs surgeOutOfSequence)."
  },
  swaggerChoose: {
    args: [0, 0],
    doc: "Swaggering Wager (1): up to 3 of its effects, asked, till the start of your next turn (chat.mjs swaggerChoose)."
  },
  swaggerSpend: {
    args: [0, 0],
    doc: "Swaggering Wager (3): Swagger spent on one of its effects, asked (chat.mjs swaggerSpend)."
  },
  sakeDrink: {
    args: [0, 0],
    doc: "Experienced Drunk (3): a Sake Bottle's Drink out of sequence - 1 Alcohol, no Action (chat.mjs sakeDrink)."
  },
  sakeBottle: {
    args: [0, 0],
    doc: "Experienced Drunk (4): a Sake Bottle gained - or one held refilled, if the player says so (chat.mjs sakeBottle)."
  },
  variableFighter: {
    args: [0, 0],
    doc: "Variable Fighter (2): the other kind of attack's Wound 1(T) till the start of your next turn (chat.mjs variableFighter)."
  },
  weaponFixer: {
    args: [0, 0],
    doc: "Weapon Fixer (1), (2): Ki for twice as many of a Weapon's Life Points, a destroyed one whole till the Encounter ends "
       + "(chat.mjs weaponFixer)."
  },
  steadyAction: {
    args: [0, 0],
    doc: "Steady Momentum (2): an Action more this Combat Round (chat.mjs steadyAction)."
  },
  undyingDetermination: {
    args: [0, 0],
    doc: "Undying Determination (2): Life Points 1 above their least, held there, no Threshold penalties till the end of your "
       + "next turn (chat.mjs undyingDetermination)."
  },
  undyingEnds: {
    args: [0, 0],
    doc: "Undying Determination (3): Life Points to their least, and Defeated (chat.mjs undyingEnds)."
  },
  battleEdge: {
    args: [0, 0],
    doc: "Battle at the Edge (2): a 1d10; 7 or more, Life Points 1 under the Critical Health Threshold (chat.mjs battleEdge)."
  },
  bagOfTricks: {
    args: [0, 0],
    doc: "Bag of Tricks (3): a Unique Ability of Standard Actions out of sequence, its Actions 1 fewer, offered on your latest "
       + "card (chat.mjs bagOfTricks)."
  },
  desperateRally: {
    args: [0, 0],
    doc: "Desperate Support (2): Rallied on every Ally on the scene, Combat Rolls 1(bT), till the next Combat Round ends "
       + "(chat.mjs desperateRally)."
  },
  eternalRival: {
    args: [0, 0],
    doc: "Eternal Rival (3): ticked by both Rivals this Round - both Surging till it ends, one Focus (chat.mjs eternalRival)."
  },
  opportunist: {
    args: [0, 0],
    doc: "Opportunist (1): the Exploit at the Opponent an Ally knocked through, offered on your latest card (chat.mjs "
       + "opportunist)."
  },
  mentalWarfare: {
    args: [0, 0],
    doc: "Mental Warfare (2): the Insult out of sequence at the Opponent knocked through, offered on your latest card (chat.mjs "
       + "mentalWarfare)."
  },
  terrifyingPresence: {
    args: [0, 0],
    doc: "Terrifying Presence (2): the Terrify out of sequence, offered on your latest card (chat.mjs terrifyingPresence)."
  },
  teamBrace: {
    args: [0, 0],
    doc: "Team Survivalist (3): Braced on every Ally within your Melee Range, on your clock (chat.mjs teamBrace)."
  },
  instantCraft: {
    args: [0, 0],
    doc: "Instant Craft (2): a Basic Item asked, the Create's card at its DC - made, gone as the Encounter ends (chat.mjs "
       + "instantCraft)."
  },
  slowStarter: {
    args: [0, 0],
    doc: "Slow Starter (3): the Holding Back Maneuver out of sequence (chat.mjs slowStarter)."
  },
  warmUpPower: {
    args: [0, 0],
    doc: "Warm Up (2): the Power Up and the Transformation out of sequence, offered on your latest card (chat.mjs warmUpPower)."
  },
  jumpStartPower: {
    args: [0, 0],
    doc: "Jump Start (1): the Power Up out of sequence (chat.mjs jumpStartPower)."
  },
  jumpStart: {
    args: [0, 0],
    doc: "Jump Start (2): your turn now, your Initiative above everyone's for this Round (chat.mjs jumpStart)."
  },
  gainKarma: {
    args: [1, 1],
    doc: "Gain that many Karma Points - never past the most a Character may hold (Metamoran Style (5); karma.mjs gainKarma)."
  },
  oneActionOutOfSequence: {
    args: [0, 0],
    doc: "A Maneuver of yours with an Action Cost of 1 Action, picked, out of sequence (Metamoran Style (4); fusion-traits.mjs)."
  },
  bioFusionGrow: {
    args: [0, 0],
    doc: "Bio-Fusion (1): asked, the base Size Category 1 above the largest among the Fused Characters - or 2, with 3+ of them "
       + "(fusion-traits.mjs)."
  },
  mergedTuffleForgo: {
    args: [0, 0],
    doc: "Merged Tuffle (1): asked, the Fused Characters' Apparel taken off for Combat Rolls and Damage Reduction 2(bT) "
       + "(fusion-traits.mjs)."
  },
  allOutTransform: {
    args: [0, 0],
    doc: "All-Out Start (1): the Transformation out of sequence (chat.mjs allOutTransform)."
  },
  allOutStart: {
    args: [0, 0],
    doc: "All-Out Start (2): All-Out, Soak Value and Combat Rolls 1(bT), for 2 Combat Rounds (chat.mjs allOutStart)."
  },
  adamantineStrike: {
    args: [0, 0],
    doc: "Adamantine Muscle (2): the Basic Attack out of sequence, Physical or Energy, its Wound a quarter back as Life (chat.mjs "
       + "adamantineStrike)."
  },
  lionsHeart: {
    args: [0, 0],
    doc: "Lion's Heart (2): the Surge Maneuver out of sequence, a Healing Surge (chat.mjs lionsHeart)."
  },
  lightningPower: {
    args: [0, 0],
    doc: "Lightning Surge (3): the Power Up and the Transformation out of sequence, offered on your latest card (chat.mjs "
       + "lightningPower)."
  },
  juryRig: {
    args: [0, 0],
    doc: "Counter Jury-rigging (2): a Weapon and a 1-Slot Quality it takes, asked - on it till the Round turns over (chat.mjs "
       + "juryRig)."
  },
  dynamicHypeEnds: {
    args: [0, 0],
    doc: "Hyped gone: the Option asked at that Hype and Dynamic Hype (2)'s second no longer in use (chat.mjs dynamicHypeEnds)."
  },
  motivatedLeft: {
    args: [0, 0],
    doc: "Hyped gone: Motivating Performance's Motivated off whoever it was given to (chat.mjs motivatedLeft)."
  },
  explosivePerformance: {
    args: [0, 0],
    doc: "Explosive Performance: the Opponents your last Maneuver hit - Life Points less your Personality Modifier and half "
       + "your Might (chat.mjs explosivePerformance)."
  },
  multiTypeStart: {
    args: [0, 0],
    doc: "Multi-Type Specialist (2): Multi-Type Attacker's stack, any Foundation, outside its limit (chat.mjs multiTypeStart)."
  },
  speedblitz: {
    args: [0, 0],
    doc: "Speedblitz (3): the Movement or the Basic Attack out of sequence, which asked (chat.mjs speedblitz)."
  },
  personalEscape: {
    args: [0, 0],
    doc: "Personal Space (2): a Grapple Check to escape, counted as an Action spent (use-maneuver.mjs escapeGrapple)."
  },
  judoStrike: {
    args: [0, 0],
    doc: "Judo Training (2): the Basic Attack or the Launch out of sequence, which asked (chat.mjs judoStrike)."
  },
  rageStrike: {
    args: [0, 0],
    doc: "Raging, Apoplectic (1): the Basic Attack out of sequence, once a Round (chat.mjs rageStrike)."
  },
  surgingFocus: {
    args: [0, 0],
    doc: "Surging (1): the Focus, an Opponent picked as the State is entered (chat.mjs surgingFocus)."
  },
  surgingSpare: {
    args: [0, 0],
    doc: "No Fatigued on leaving Surging this time - its second effect ignored (chat.mjs surgingSpare)."
  },
  goof: {
    args: [0, 0],
    doc: "The Goof Special Maneuver (Gadabout): an Opponent out of Long Range picked, a Clash (Morale) - won, a 1d4 Combat "
       + "Condition till the start of your next turn (chat.mjs goof)."
  },
  hocusPocus: {
    args: [0, 0],
    doc: "The Hocus Pocus Special Maneuver (Gadabout): a 1d10 and its effect (chat.mjs hocusPocus)."
  },
  gadaboutPower: {
    args: [0, 0],
    doc: "Gadabout (2): a 1d10 at the Power Up - 3 or less, its stack taken back; 4+, another (chat.mjs gadaboutPower)."
  },
  gadaboutTurn: {
    args: [0, 0],
    doc: "Gadabout (3): a 1d10 as the turn begins - a 1, 3 Tension or the turn skipped; 8+, a Standard Maneuver out of "
       + "sequence (chat.mjs gadaboutTurn)."
  },
  dancerHype: {
    args: [0, 0],
    doc: "Dancer (4): the Hype Maneuver out of sequence, a stack of Tension spent once it is (chat.mjs dancerHype)."
  },
  rangerMove: {
    args: [0, 0],
    doc: "Ranger (4): 4(bT) Ki paid, then the Movement Maneuver out of sequence (chat.mjs rangerMove)."
  },
  whack: {
    args: [0, 0],
    doc: "The Whack Special Maneuver (Priest): a stack of Tension, an Opponent below Injured and out of Long Range picked - "
       + "once each an Encounter - and a Clash (Strike vs Strike/Dodge); won, a 1d10 - a 10, Defeated (chat.mjs whack)."
  },
  boom: {
    args: [0, 0],
    doc: "The Boom Special Maneuver (Mage): up to 2 stacks of Tension asked, then the Basic Attack offered out of sequence - "
       + "the Simple Profile of the Magic Foundation, a Standard Sphere on a Square (chat.mjs boom)."
  },
  shedCondition: {
    args: [0, 9],
    names: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    doc: "A stack of one Combat Condition you suffer from taken off - which, asked where there are several - but the ones "
       + "named (Battle Tension's: not Pinned, Suffocating, Stress Exhaustion or Transfigured). None, its use unspent."
  },
  integrateMajinDama: {
    args: [0, 0],
    doc: "Neko Majin-Dama (3): a Majin-Dama you possess and not Integrated - which, where several - Integrated, Active where it "
       + "fits (majin-dama.mjs). None chosen, its use unspent."
  },
  expelMajinDama: {
    args: [0, 0],
    doc: "Neko Majin-Dama (4): an Integrated Majin-Dama - which, where several - expelled for 1 Action, dropped or Equipped "
       + "(majin-dama.mjs). None chosen, its use unspent."
  },
  cutthroatShove: {
    args: [0, 0],
    doc: "Cutthroat Teamwork (2): an Ally on an adjacent Square picked, a Might Clash against them - won, they may be moved "
       + "within a Large Sphere centred on you (chat.mjs cutthroatShove). None beside you, its use unspent."
  },
  glassSoldiers: {
    args: [0, 0],
    names: [],
    doc: "Warriors of Glass (1)'s: how many Glass Soldiers asked, 2(bT) Ki each, paid and said (chat.mjs glassSoldiers)."
  },
  greedySleep: {
    args: [0, 0],
    doc: "Greedy Rabbit (6): a Clash (Cognitive/Morale) at the targeted Opponent - won, Sleeping (chat.mjs greedySleep)."
  },
  threeEyesDrop: {
    args: [0, 0],
    doc: "Three-Eyes (6): Life 1 below the Critical line, its Check passed, no Reduced Momentum; then a Ki Surge out of sequence (chat.mjs threeEyesDrop)."
  },
  heroSwitch: {
    args: [0, 0],
    doc: "Switch to a Hero (2): the Avatar in your place on the Battlefield and in the Initiative Order till the Encounter ends (chat.mjs heroSwitch)."
  },
  tamagamiIntegrate: {
    args: [0, 0],
    doc: "Protector of the Dragon Ball (1): a Dragon Ball you hold Integrated - one at most (chat.mjs tamagamiIntegrate)."
  },
  cyberCopy: {
    args: [0, 0],
    doc: "Mimicry Program (1): a Cyber Copy of the one just Grappled - 3 at most, one replaced past it (chat.mjs cyberCopy)."
  },
  mutantIntegrate: {
    args: [0, 0],
    doc: "Mutant Core (3): an Item Integrated, a tenth of the Maximum Ki Points back (chat.mjs mutantIntegrate)."
  },
  mutantConsume: {
    args: [0, 0],
    doc: "Mutant Core (4): an Integrated Item destroyed for the Power Up or a Surge, out of sequence - 3 an Encounter (chat.mjs mutantConsume)."
  },
  trollPower: {
    args: [0, 0],
    doc: "Troll (4): Feral till the end of your next turn - Feral already, Surging till the start of it, asked (chat.mjs trollPower)."
  },
  actionOnRoll: {
    args: [2, 2],
    wantsUse: true,
    doc: "Roll that die (`1d10`); at that number or more, an Action - the roll shown with its result (Blessed by Fate (6): \"Roll a 1d10. On a "
       + "result of 10, gain 1 Action\" is `actionOnRoll(1d10, 10)`)."
  },
  demonGenesRoll: {
    args: [0, 0],
    doc: "Demon Genes (1), (3) and its Option: the 1d10 - Superior or Impediment till the end of the turn; at a 1 the Adaptation Points or "
       + "Fatigued (chat.mjs demonGenesRoll)."
  },
  heranGenesTrade: {
    args: [0, 0],
    doc: "Heran Genes (5): up to 2 stacks of Power lost, how many asked - an Adaptation Point each (chat.mjs heranGenesTrade)."
  },
  shadowGenesTrade: {
    args: [0, 0],
    doc: "Shadow Dragon Genes (2): up to 8(bT) Life Points lost, how many asked - as many Ki Points (chat.mjs shadowGenesTrade)."
  },
  bioBerserk: {
    args: [0, 0],
    doc: "Bio-Berserker (3): a 1d10 - at a 1, Compelled at a random Opponent in your Field of Aggression (chat.mjs bioBerserk)."
  },
  undeadRise: {
    args: [0, 0],
    doc: "Undead Survival (4): a Healing Surge, then the Undying State till the Combat Encounter ends (chat.mjs undeadRise)."
  },
  sadisticKi: {
    args: [0, 0],
    doc: "Sadistic Demon Lord: Ki Points equal to your Might, once a Round between a Combat Condition inflicted and a Defeat (chat.mjs sadisticKi)."
  },
  demonicGod: {
    args: [0, 0],
    doc: "Demonic God: a Counter Action for the Basic Attack, the Signature Technique or a 1-Action Unique Ability, out of sequence (chat.mjs demonicGod)."
  },
  supercomputerAlly: {
    args: [0, 0],
    doc: "Mental Supercomputer (2): an Ally, asked - its Combat Rolls 1(T) till the start of your next turn (chat.mjs supercomputerAlly)."
  },
  nanomachineDefeat: {
    args: [0, 0],
    doc: "Nanomachine Repair (2): Ki lost now, how many asked up to your Surgency; at your next turn, as much Life and up again (chat.mjs nanomachineDefeat)."
  },
  onboardFocus: {
    args: [0, 0],
    doc: "Onboard Computer (3): an Opponent, and the Strike or the Dodge against them 1(T) this Round (chat.mjs onboardFocus)."
  },
  recoloredSurge: {
    args: [0, 1],
    names: [0],
    doc: "Gold Kinkanman (healing), Silver Ginnanman (ki): an Ally's Surge out of sequence, 2x(bT) more (chat.mjs recoloredSurge)."
  },
  markedEnergyCharge: {
    args: [2, 2],
    names: [0],
    doc: "The Energy Charge Maneuver out of sequence at no Ki Point Cost, the attack it charges marked with that Maneuver's `chargeMark:` header, and "
       + "how many Energy Charges in all (chat.mjs markedEnergyCharge) - Concentrated Blue's."
  },
  maneuverOutOfSequence: {
    args: [1, 3],
    names: [0, 1, 2],
    doc: "A Maneuver of yours out of sequence, by its id - Petite Genius (3)'s Movement (chat.mjs maneuverOutOfSequence). After it, any of: "
      + "uncounted (its limit neither asked nor counted), each-turn (once during each Turn), determined (the Determined State for its duration)."
  },
  powerUpWithMore: {
    args: [1, 1],
    doc: "The Power Up out of sequence, and so many stacks of Power more from that use of it, once it is made (chat.mjs powerUpWithMore)."
  },
  dnaAbsorb: {
    args: [0, 0],
    doc: "DNA Absorption (2): a DNA Copy chosen, a stack of Absorption with it till the Encounter ends (chat.mjs dnaAbsorb)."
  },
  useBack: {
    args: [1, 1],
    names: [0],
    doc: "The latest use of a limited Maneuver given back, by its id (chat.mjs useBack)."
  },
  blueprintPower: {
    args: [0, 0],
    doc: "Combat Blueprint (1): Power stacks spent, asked - 2(bT) Life and Ki Points each; 2 or more, an Adaptation Point (chat.mjs blueprintPower)."
  },
  supporterEmpower: {
    args: [0, 0],
    doc: "Minion Supporter (2): the Empower as if 1 Action at one of your Minions, asked - its Combat Rolls 1(T) (chat.mjs supporterEmpower)."
  },
  sacrificeMinion: {
    args: [0, 0],
    doc: "Sacrificial Minion (2): one of your Minions, not Special, Defeated - then one of three effects, asked (chat.mjs sacrificeMinion)."
  },
  markMinion: {
    args: [0, 0],
    doc: "Minion Mark (1): one of your Minions, not Special, asked - a Marked Minion, your base Tier its stacks (chat.mjs markMinion)."
  },
  coordinateMinion: {
    args: [0, 0],
    doc: "Minion Coordinator (2): one of your Minions, asked - Superior till the end of its turn (chat.mjs coordinateMinion)."
  },
  broodClearing: {
    args: [0, 0],
    doc: "Exploiting Minions: the Basic Attack of the Clearing Profile out of sequence (chat.mjs broodClearing)."
  },
  zoonerKiSurge: {
    args: [0, 0],
    doc: "Stand Out Zooner (5): a stack of Focus Fatigue off, then a Ki Surge out of sequence (chat.mjs zoonerKiSurge)."
  },
  zoonerHealingSurge: {
    args: [0, 0],
    doc: "Stand Out Zooner (4): 3(bT) Ki and a stack of Focus Fatigue, a Healing Surge out of sequence without your Surgency (chat.mjs zoonerHealingSurge)."
  },
  standOutOniSurge: {
    args: [0, 0],
    doc: "Stand Out Oni (6): a Ki Surge out of sequence; made, each Ally in your Area of Rule regains your Surgency in Ki (chat.mjs standOutOniSurge)."
  },
  regainLifeOrKi: {
    args: [0, 1],
    doc: "Life or Ki Points, which asked, equal to your Surgency - 1/N of it with a number (Beautiful Pink Flame (4)'s 4) (chat.mjs regainLifeOrKi)."
  },
  standOutRobotRegain: {
    args: [0, 0],
    doc: "Stand Out Robot (3): half your Surgency in Life or Ki, asked - Aid Robot's Allies within a Large Sphere instead (chat.mjs standOutRobotRegain)."
  },
  saibaRegain: {
    args: [0, 0],
    doc: "Stand Out Saibaman (5): Life Points up to your Surgency, how many asked (chat.mjs saibaRegain)."
  },
  gravityMove: {
    args: [0, 0],
    doc: "Raised Gravity (3): the Movement out of sequence - ended beside an Opponent, claimed on its card (chat.mjs gravityMove)."
  },
  mindsetShed: {
    args: [0, 0],
    doc: "Shooting Mindset (4): stacks of Focus Fatigue off, 4(bT) Ki Points each, how many asked (chat.mjs mindsetShed)."
  },
  gripBomb: {
    args: [0, 0],
    doc: "Desperate Grip (3): the Signature Technique Maneuver out of sequence - the Saibaman Bomb (chat.mjs gripBomb)."
  },
  grappleStrike: {
    args: [0, 0],
    doc: "Surprise Tactics (3): the Grapple Maneuver out of sequence (chat.mjs grappleStrike)."
  },
  nearestStrike: {
    args: [0, 0],
    doc: "Savagery (2): the Basic Attack out of sequence at the closest Opponent, asked among ties (chat.mjs nearestStrike)."
  },
  guardRobot: {
    args: [0, 0],
    doc: "Guard Robot: a Might Clash with an Opponent - won, Compelled at you (chat.mjs guardRobot)."
  },
  aidRobot: {
    args: [0, 0],
    doc: "Aid Robot: 2(bT) Life and Ki to every Ally within a Large Sphere - twice that with 2+ stacks of Power (chat.mjs aidRobot)."
  },
  employedStrength: {
    args: [0, 0],
    doc: "Employed for Strength: a Might Clash with every Opponent within your Area of Rule - won, their Life Points by your Force "
       + "Modifier (chat.mjs employedStrength)."
  },
  employedSpeed: {
    args: [0, 0],
    doc: "Employed for Speed: a move within your Area of Rule offered on your latest card, no Exploit (chat.mjs employedSpeed)."
  },
  employedSmarts: {
    args: [0, 0],
    doc: "Employed for Smarts: Ki to every Ally within your Area of Rule, then an Ally's Power Up offered (chat.mjs employedSmarts)."
  },
  weaponizedPower: {
    args: [0, 0],
    doc: "Weaponized Vitality (3): the Power Up offered out of sequence on the latest card (chat.mjs weaponizedPower)."
  },
  casteKnightStrike: {
    args: [0, 0],
    doc: "Caste Combat's Knight: the Basic Attack offered out of sequence, no Single Attack asked (chat.mjs casteKnightStrike)."
  },
  castePawnStrike: {
    args: [0, 0],
    doc: "Caste Combat's Pawn: the Basic Attack offered on the Defeated card - Full Wager, and Power Shot (2) but for a Minion "
       + "(chat.mjs castePawnStrike)."
  },
  timeSkip: {
    args: [0, 0],
    doc: "Time-Skip: the Movement or the Basic Attack out of sequence - or, with Time to Make the Donuts, a Time-Skipped Signature Technique - "
       + "with what Beyond the Time and the Advancements bought add (chat.mjs timeSkip)."
  },
  timeLag: {
    args: [0, 0],
    doc: "Time Lag: a Clash at the Opponent targeted - won, Lagged and Slowed, kept while you pay for it each turn (chat.mjs timeLag)."
  },
  thresholdForKi: {
    args: [1, 1],
    doc: "Your Life Points brought to 1 below your next Health Threshold, as many Ki Points regained - at most so many (bT) (chat.mjs "
       + "thresholdForKi) - Realized Superiority (4)."
  },
  clashForCondition: {
    args: [4, 9],
    wantsUse: true,
    names: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    doc: "A Clash of Saving Throws at an Opponent - asked, or the one the Moment names - that leaves a Condition: which, until when (start, end, "
       + "their-end, none), how far (melee, near - not at Long Range -, any), the Saving Throws, and past `vs` the target's (chat.mjs clashForCondition)."
  },
  clashesToHold: {
    args: [1, 1],
    wantsUse: true,
    names: [0],
    doc: "Three Clashes (Cognitive vs Impulsive/Corporeal/Cognitive/Morale) at the Character targeted, all won: that Condition, kept (chat.mjs)."
  },
  releaseHeld: {
    args: [1, 1],
    names: [0],
    doc: "One you hold with that Condition let go, for Ki Points equal to your Max Capacity before any Ki Multiplier (chat.mjs releaseHeld)."
  },
  basicAttackBackAt: {
    args: [0, 0],
    wantsUse: true,
    doc: "Targeted by a Basic Attack: a Clash at its maker - won, the attack's only target is them, its rolls Urgent, no AoE (chat.mjs)."
  },
  decideInitiative: {
    args: [0, 0],
    doc: "The Initiative Order of everyone this Combat Round, decided by the player; back to their own after it (chat.mjs decideInitiative)."
  },
  steadfastReset: {
    args: [1, 5],
    wantsUse: true,
    names: [1, 2, 3, 4],
    doc: "A Steadfast Check with that on its Dice Score: made, Life and Ki Points to their maximum, every Resource lost, every Transformation in "
       + "use without the Natural Aspect left - but those named (chat.mjs steadfastReset)."
  },
  exploitMark: {
    args: [0, 0],
    wantsUse: true,
    doc: "An Opponent, asked: until the start of your next turn, any Maneuver they use triggers your Exploit (chat.mjs exploitMark)."
  },
  uniqueAsInstant: {
    args: [0, 0],
    doc: "A Unique Ability of yours, a Standard Maneuver of 1 Action, as an Instant - which, asked (chat.mjs uniqueAsInstant)."
  },
  recoveryAsIf: {
    args: [1, 2],
    wantsUse: true,
    names: [1],
    doc: "Combat Recovery out of sequence, as if that many Actions were spent, offered on the Moment's card (chat.mjs recoveryAsIf); `noExploit`, it "
       + "triggers none."
  },
  watcherRegain: {
    args: [1, 1],
    doc: "Skill of the Watcher (4)'s Life and Ki Points, where an effect changes them - asked (chat.mjs watcherRegain)."
  },
  timeSeal: {
    args: [0, 0],
    doc: "Time Seal: 3 Clashes (Cognitive vs Impulsive/Corporeal/Cognitive/Morale) at the Opponent targeted - a stack of Slowed till the end "
       + "of your next turn for each won, all three won till the Combat Encounter ends (chat.mjs timeSeal)."
  },
  hakai: {
    args: [0, 0],
    doc: "Hakai: a Feature, an Item, a Weapon or piece of Apparel another has equipped, or a Character destroyed - which, asked, of what is targeted "
       + "(chat.mjs hakai)."
  },
  timeReversion: {
    args: [0, 0],
    doc: "Time Reversion: a Clash (Cognitive vs Impulsive/Corporeal/Cognitive/Morale) at the maker of the latest Attacking Maneuver not yet "
       + "resolved, made with 1 Action or as an Instant - won, it is cancelled, its Ki and Resources back (chat.mjs timeReversion)."
  },
  freeUnique: {
    args: [1, 1],
    names: [0],
    doc: "A Unique Ability of yours by its id, used without paying its Ki Point Cost - Time Has Stopped's Time Freeze (chat.mjs freeUnique)."
  },
  grandTrigger: {
    args: [0, 0],
    wantsUse: true,
    doc: "A Super Awakening's Grand Trigger met: the Full Awakening Maneuver open this Combat Encounter (transformations.mjs grandTrigger) - "
       + "Boundless Majin (1)'s."
  },
  fullAwakening: {
    args: [0, 0],
    doc: "The Full Awakening Maneuver: the Grand Awakening active till the Encounter ends, 1/4 (rounded up) of the Maximum Life and Ki "
       + "Points back (transformations.mjs fullAwakening)."
  },
  offerOneOf: {
    args: [1, 5],
    names: [0, 1, 2, 3, 4],
    wantsUse: true,
    doc: "Buttons on the card of the moment (the Transformation Maneuver's, entering): one of these Maneuvers of yours out of sequence - one "
       + "taken, the others gone (chat.mjs offerOneOf) - Scarlet Multiplier's."
  },
  offerPowerUpInto: {
    args: [2, 2],
    names: [0, 1],
    wantsUse: true,
    doc: "The Power Up out of sequence, a button on the card of the moment; used, the State named entered for so long: "
       + "`offerPowerUpInto(superior, start-of-next-turn)` - Unleash It All (5), All-Out Super Saiyan (7)."
  },
  offerDeterminedOneOf: {
    args: [1, 5],
    names: [0, 1, 2, 3, 4],
    wantsUse: true,
    doc: "offerOneOf's buttons, the Attacking Maneuver taken made in the Determined State for its duration (Unleashed Rage (1)'s)."
  },
  offerChargedOneOf: {
    args: [2, 6],
    names: [1, 2, 3, 4, 5],
    wantsUse: true,
    doc: "offerOneOf's buttons, the number first: that many Energy Charges applied to the Attacking Maneuver taken (Directed Wrath (4)'s "
       + "\"apply 1 Energy Charge to that Attacking Maneuver\")."
  },
  regainAnyway: {
    args: [2, 2],
    doc: "So many Life and Ki Points regained, whatever forbids regaining Life Points - Scarlet Multiplier's \"ignoring the first effect "
       + "of Crimson Sacrifice\" (chat.mjs regainAnyway)."
  },
  paymentOnLeave: {
    args: [1, 1],
    names: [0],
    doc: "As that Transformation of yours is left: the Drained Combat Condition and 1/4 (rounded up) of your Maximum Life Points lost - "
       + "Power and Payment's (transformations.mjs leftTransformation)."
  },
  shedForAdversaryActions: {
    args: [0, 9],
    names: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    doc: "Any number of Adversary Actions, asked (no more than those left, nor the Combat Condition stacks held but the ones named): "
       + "as many stacks shed, one at a time - each stack its own Condition (moments-runtime.mjs)."
  },
  inflictedLosesKi: {
    args: [1, 1],
    names: [0],
    wantsUse: true,
    doc: "Whoever the Moment says gained the Combat Condition (`inflictedUuid`) loses Ki Points equal to the named Attribute's "
       + "Modifier of yours - `highest` for your highest (Archetypal Trickster (5)'s)."
  },
  lifeBelowNextThreshold: {
    args: [0, 2],
    names: [0, 1],
    doc: "Your Life Points set to 1 lower than the line of the next Health Threshold down - or, already below the Health Threshold "
       + "named (Injured unless one is), to their lowest, Defeated (moments-runtime.mjs) - Desolated's at the end of your turn. A second word, `knocked`: as being knocked "
       + "through it, the Apparel's Break Value 1 lower too (Pride of Sadala (4)'s). No Reduced Momentum either way."
  },
  enterStateWhileLine: {
    args: [2, 2],
    names: [0, 1],
    wantsUse: true,
    doc: "Enter a State until you leave a Transformation Line - `enterStateWhileLine(blazing-god, divine-saiyan)`, Saiyan God (6)'s: no "
       + "clock; left (a level down) as the last Transformation of that Line in use is, not into another Stage of it "
       + "(transformations.mjs leftTransformation)."
  },
  enterStateForKi: {
    args: [5, 5],
    names: [0, 2, 3],
    doc: "Ki Points for a State, or more of them for another instead, asked which - `enterStateForKi(raging, 4(bT), turn, superior, 6(bT))`, "
       + "Will of the Warrior (4) with Proud Heritage (4): the second offered only where its price can be paid; none paid, nothing done "
       + "(moments-runtime.mjs)."
  },
  healingSurgeThenPowerUp: {
    args: [0, 0],
    wantsUse: true,
    doc: "The Surge Maneuver out of sequence, a Healing Surge - and where it takes you above a Health Threshold you were under, the Power Up "
       + "Maneuver out of sequence offered on your latest card (chat.mjs healingSurgeThenPowerUp) - Pride on the Line's."
  },
  leaveTransformation: {
    args: [1, 1],
    names: [0],
    doc: "That Transformation of yours left, if it is in use, as any is left (its Aspects' leaving with it) - Completion of Ultra Instinct (1)'s "
       + "\"leave this Transformation\" (transformations.mjs leaveTransformations)."
  },
  lossOnLeave: {
    args: [2, 2],
    names: [0],
    doc: "As that Transformation of yours is left: Life and Ki Points reduced by 1/N of their Maximums, never to their minimum (1 left) - "
       + "`lossOnLeave(<transformation>, 4)`, Completion of Ultra Instinct (2)'s (transformations.mjs leftTransformation)."
  },
  lifeToThresholdTop: {
    args: [0, 0],
    doc: "Your Life Points set to the highest value of the Health Threshold the Moment's Steadfast Check was for - your own one otherwise "
       + "(Understanding of Ultra Instinct (4)'s; moments-runtime.mjs)."
  },
  conditionOnLeave: {
    args: [3, 4],
    names: [0, 1, 3],
    doc: "As that Transformation of yours is left: stacks of a Combat Condition gained - `conditionOnLeave(<transformation>, <condition>, "
       + "<stacks>, <duration>)`, the duration as `expires` takes it (transformations.mjs leftTransformation)."
  },
  instantOneOf: {
    args: [1, 3],
    names: [0, 1, 2],
    doc: "One of these Maneuvers of yours, out of sequence - which, asked where there are several (chat.mjs instantOneOf): a Maneuver "
       + "used \"as an Instant Maneuver\" (Exponential Power (1), Speed Star (1))."
  },
  areaClash: {
    args: [2, 6],
    names: [0, 1, 2, 3, 4, 5],
    doc: "A Clash at every Opponent within a Sphere AoE centered on you (`minor`, `standard` ...) - or, `targets`, at the Opponents you "
       + "target (a Sphere on a Square you target, Guerilla Combat's: which it takes in, the table's): `might`, `strike` (Strike vs "
       + "Strike/Dodge), `cognitive`, or "
       + "`cognitiveVsMorale` (theirs Cognitive or Morale); won, each outcome - a Condition till the start of your next turn, or "
       + "`halfMight` (their Life Points 1/2 of your Might lower), `fullMight` (by all of it), or none where winning only moves them (the table's) (chat.mjs areaClash; `impulsiveVsCorporeal` too) - Darkness Mixer's, Focused Evil (5)'s. `turn` among them: "
       + "what is won lasts till the end of this turn instead; `exploit`: lost, that Opponent's Exploit offered; `allWon`: where the Sphere "
       + "takes in every Opponent of the Combat Encounter, the `area-clash-all-won` Moment once every one is won (Saiyan Superiority (3)(4))."
  },
  stopTranscended: {
    args: [1, 1],
    names: [0],
    doc: "That Transformation of yours no longer Transcended - Evil of Legend (4)'s (chat.mjs stopTranscended)."
  },
  adaptationOffer: {
    args: [2, 3],
    names: [0, 2],
    doc: "A Maneuver of yours offered out of sequence on the attack's card, by its id, so many Adaptation Points paid as it is taken; "
       + "`atTarget` at the Opponent of the Moment, `atAttacker` at whoever attacked you, `noExploit` with no Exploit from it (chat.mjs adaptationOffer) - Genetic Aggressor's "
       + "and Genetic Agility's."
  },
  surgeRevive: {
    args: [0, 0],
    doc: "Chosen on the Defeated card: at the start of your next turn a Healing Surge out of sequence and up again - not where the "
       + "attack that Defeated you dealt more than 1/3 of your Maximum Life Points (chat.mjs surgeRevive, combat.mjs) - Karyon Core's."
  },
  smallDuplicates: {
    args: [0, 0],
    doc: "A Duplicate Minion for each Action spent on the Maneuver, base Size Small - or one smaller than yours, yours Small or less "
       + "(chat.mjs smallDuplicates) - Junior Creation's."
  },
  basicStrike: {
    args: [0, 0],
    doc: "The Basic Attack out of sequence - Pieces of the Hive (1)'s (chat.mjs basicStrike); at the Opponent knocked through a Health Threshold, where that is what it answers."
  },
  injuryTransfer: {
    args: [0, 0],
    doc: "Injury Transfer: your Life Points and the targeted Ally's swapped, yours higher; your Thresholds fallen under failed (chat.mjs)."
  },
  spendBattleBorn: {
    args: [0, 2],
    names: [0],
    doc: "A stack of Battle Born spent, which asked - then `power-up` out of sequence, a `healing-surge`, `ki-capacity` (1/4 of the Max "
       + "Capacity back as Ki and Capacity) or `divine-battle-born` (a stack of it); nothing more with none named. A number after it: that "
       + "many stacks, each asked, all given back if one is not. What counts as Battle Born pays too (chat.mjs spendBattleBorn, battleBornPays)."
  },
  recoveryForCounters: {
    args: [2, 2], wantsUse: true,
    doc: "Combat Recovery out of sequence, as if so many Actions were spent - the first number - and one more for each Counter Action spent on it, up to the "
       + "second, how many asked (Prismatic Light (6); chat.mjs recoveryForCounters)."
  },
  studiedAllySurging: {
    args: [0, 0], wantsUse: true,
    doc: "A willing Ally you Studied, asked: Surging until the end of their turn, no Fatigued as it ends (Glowing Gaze (6); chat.mjs studiedAllySurging)."
  },
  defeatKnocked: {
    args: [0, 0],
    doc: "Whoever this Moment says was knocked through: their Life Points to their minimum, and Defeated (Flash of Dominance (3); chat.mjs defeatKnocked)."
  },
  superiorOrSurgingInferior: {
    args: [1, 1], names: [0], wantsUse: true,
    doc: "The Superior State, or the Surging State with this Round's Inferior its Focus, which asked, for that duration (Tuffle Supremacy (1); chat.mjs)."
  },
  leaveAfterAttack: {
    args: [0, 0], wantsUse: true,
    doc: "The Transformation this effect is of left once the attack being made is over, as leaving it by any means (chat.mjs leaveAfterAttack, leaveOwed)."
  },
  gainUpTo: {
    args: [2, 2], names: [0],
    doc: "Up to so many stacks of a Resource, how many asked - one alone, not asked (moments-runtime.mjs)."
  },
  lendStateForStacks: {
    args: [4, 4], names: [0, 1, 3], wantsUse: true,
    doc: "The Ally targeted enters that State, its level the stacks of a Resource spent on it - up to so many, how many asked - for that duration (chat.mjs lendStateForStacks)."
  },
  oweStacks: {
    args: [1, 2], names: [0],
    doc: "So many stacks of a Resource lost once the attack being made - yours, or one at you - is over (Chosen by Power (5)(6); chat.mjs oweStacks)."
  },
  moreEnergyCharge: {
    args: [0, 2], names: [0],
    doc: "Another Energy Charge from this use of the Energy Charge Maneuver, on the attack it charges - for so many stacks of a Resource, spent once it is there (Tuffle Supremacy (4))."
  },
  noteWhileIn: {
    args: [0, 0], wantsUse: true,
    doc: "Noted on the Transformation this effect is of until it is left: its Traits' scripts read `$row.noted`, 1 meanwhile (Cha-La Head Cha-La (4))."
  },
  startTechnique: {
    args: [1, 1], wantsUse: true,
    doc: "A Signature Technique made now, of that TP Cost or less, no Technique Points spent - its builder opened, gone at the start of your next turn "
       + "(Prismatic Light (3); combat.mjs turnTechniquesEnd)."
  },
  oweBattleBorn: {
    args: [1, 1],
    doc: "So many stacks of Battle Born lost once the attack being made is over (Back to Basics (4); chat.mjs settleOwedBattleBorn)."
  },
  classUpChoice: {
    args: [0, 0],
    doc: "Class Up (3)'s Choice effect of the Option chosen - Hero, Elite or Berserker - not counting toward its once an Encounter (Greater Super Class (3), "
       + "Super Saiyan Class (3))."
  },
  regainExtraDice: {
    args: [0, 1],
    wantsUse: true,
    doc: "The Tier of Power Extra Dice rolled, 1/N of your Surgency (all of it with no N) added: as many Life Points regained (Super Saiyan Class "
       + "(4); chat.mjs regainExtraDice)."
  },
  extraBonusMomentum: {
    args: [0, 0],
    doc: "An Action more from Bonus Momentum this Combat Round (Sparking Momentum (4))."
  },
  offerTail: {
    args: [0, 1],
    names: [0],
    doc: "The Tail Attack offered out of sequence on a card, its Profile the one named (Rampaging Assault (5): powered)."
  },
  ragingAndOrFeral: {
    args: [0, 0],
    doc: "The Raging and/or the Feral State till the end of your turn - which, asked (Monkey Mastery (4))."
  },
  rerollInitiative: {
    args: [0, 0],
    doc: "Your Initiative rerolled for this Combat Round - Directed Chaos (3)'s nudge asked (Erratic Majin (6))."
  },
  mightToOpponentsNear: {
    args: [0, 1],
    doc: "Every Opponent within that many Squares - a Huge Sphere's 4 - their Life Points down by your Might (Fiendish Power (6))."
  },
  spiritualHealing: {
    args: [0, 0],
    doc: "2d10(bT) + your Might Life and Ki Points to the Character targeted - yourself, none targeted (Spiritual Healing)."
  },
  freeSurge: {
    args: [0, 0],
    doc: "A Surge, its kind asked, counting toward no Surge Maneuver's limit (Class Up's Elite (3))."
  },
  berserkerStrike: {
    args: [0, 0],
    doc: "The Basic Attack or the Signature Technique Maneuver out of sequence, an Energy Charge on it - both offered on one card (Class Up's Berserker (3))."
  },
  divineSummoning: {
    args: [0, 0],
    doc: "Divine Summoning: which of your Minions, ticked - 2(bT) Divine Ki each past the first; True God of Many (6)'s Power Up offered."
  },
  cleanseNear: {
    args: [0, 0],
    doc: "A Combat Condition (not Suffocating or Pinned) off yourself or an adjacent Ally - which, asked (True God of Wisdom (5))."
  },
  borrowMagicalUnique: {
    args: [0, 0],
    doc: "A Magical Unique Ability not had, asked - had until you leave the Form you are in (True God of Magic (6))."
  },
  setStateLevel: {
    args: [2, 2],
    names: [0],
    doc: "That State's level set to the number, where you are in it at a higher one (True God of Peace (7): Mindful to Calm)."
  },
  divineHealing: {
    args: [0, 0],
    doc: "Divine Healing: 2d10(bT) + your Surgency Life Points, as a use of Combat Recovery (chat.mjs divineHealing)."
  },
  domainOutOfSequence: {
    args: [1, 1],
    names: [0],
    doc: "A Special Maneuver (`special`) or a Unique Ability (`unique`) of yours that is a Standard Maneuver of 1 Action, out of sequence - "
       + "which, asked (Divine Wisdom, Divine Spell)."
  },
  domainStrike: {
    args: [1, 1],
    names: [0],
    doc: "The Basic Attack out of sequence, offered on a card: `weapon` an Armed Attack (Divine Weapon), `element` of your Favored Element "
       + "(Divine Element)."
  },
  freezeAttack: {
    args: [0, 0],
    doc: "A Frozen Turn of 1 Action, for the Basic Attack, for the Ally targeted or yourself (Freeze Attack; chat.mjs freezeAttack)."
  },
  kiToAlliesNear: {
    args: [1, 1],
    doc: "Ki Points to every Ally within that many Squares, 1/2 of your Surgency each (Divine Role (4); chat.mjs kiToAlliesNear)."
  },
  basicStrikeNoRecovery: {
    args: [0, 0],
    doc: "The Basic Attack out of sequence - and no Combat Recovery for you this Combat Round once it is made (Divine Role (5))."
  },
  basicStrikeThrough: {
    args: [0, 0],
    doc: "The Basic Attack out of sequence, made through the Maneuver whose `[on used]` this is - Coup de Grace (2)'s, read by Unending "
       + "Pressure (3)'s `madeThrough` (chat.mjs basicStrike)."
  },
  overwhelmHeal: {
    args: [2, 2],
    doc: "Life Points for the Overwhelm just spent (overwhelm-spent's `spent`): the first number (bT) a stack, no more than the second (bT) "
       + "a Combat Round - Suppression of Power (6)'s; Ki Points too, half as many, with `overwhelmHeal.ki` (chat.mjs overwhelmHeal)."
  },
  superiorOrSurging: {
    args: [0, 0],
    doc: "The Superior State till the start of your next turn - the Surging State instead, where already Superior (Unending Pressure (4))."
  },
  legendLowerStage: {
    args: [0, 0],
    doc: "Legend Realized as if entering a lower Stage of the Line you are in, not yet had this Encounter - which, asked (Mutant's "
       + "Resilience (4); chat.mjs legendLowerStage)."
  },
  pawnSurge: {
    args: [0, 0],
    doc: "Pawn (Pieces of the Hive): the Natural Armor broken, then a Ki Surge (chat.mjs pawnSurge)."
  },
  insectShellDouble: {
    args: [0, 0],
    doc: "Insect Shell (4): the Natural Armor's Apparel Bonus doubled till the start of your next turn (chat.mjs insectShellDouble)."
  },
  ferociousBreak: {
    args: [0, 0],
    doc: "Ferocious Assault (2): every Opponent the attack hit a stack of Broken till the start of your next turn (chat.mjs ferociousBreak)."
  },
  bestialPresence: {
    args: [0, 0],
    doc: "Bestial Presence (2): a Clash (Intimidation vs Intuition/Intimidation) against every Opponent within a Destructive Sphere; "
       + "won, Broken and Shaken till the start of your next turn (chat.mjs bestialPresence)."
  },
  namelessStrike: {
    args: [0, 0],
    doc: "Nameless Horde (5): the Basic Attack out of sequence - or a 'Full Power' Signature Technique (chat.mjs namelessStrike)."
  },
  starsAnswer: {
    args: [0, 0],
    doc: "From the Stars (3): the Power Up or the Basic Attack out of sequence, which asked - the Basic Attack at whoever's Attacking "
       + "Maneuver Defeated the Ally, else the nearest Opponent (chat.mjs starsAnswer)."
  },
  starsFall: {
    args: [0, 0],
    doc: "From the Stars (4): Defeated, nothing answering it; an Ally asked - Combat Rolls 1(T) for the Combat Encounter, not "
       + "stacking (chat.mjs starsFall)."
  },
  lingeringPower: {
    args: [0, 0],
    doc: "Lingering Power (5): Combat Rolls 2(bT) by the Past Life's base Tier, till the end of your next turn (chat.mjs lingeringPower)."
  },
  knockedJustBelow: {
    args: [0, 0],
    doc: "Whoever the Moment knocked through a Health Threshold - on your own threshold Moment, you: their Life Points set to 1 lower than "
       + "the line of the Health Threshold they are now in (\"set their Life Points to 1 lower than that threshold\")."
  },
  lifeJustBelow: {
    args: [1, 1],
    names: [0],
    doc: "Your Life Points set to 1 lower than the line of the Health Threshold named - up from Defeated too (Lone Warrior (5)'s \"set "
       + "your Life Points to 1 below the Critical Health Threshold\"; moments-runtime.mjs)."
  },
  lifeToKi: {
    args: [1, 2],
    wantsUse: true,
    names: [1],
    doc: "Your Life Points lowered by an amount you choose, up to the one given, to regain as many Ki Points; `safe` after it: any Health "
       + "Threshold it knocks you through passed without a Steadfast Check, and no Reduced Momentum (Future Super Saiyan's Stand "
       + "Against Evil (3); chat.mjs lifeToKi). `knocked` after it: the Ki Points past the Maximum too, no Reduced Momentum, and your effects "
       + "triggered as if an Opponent you choose had knocked you through (Cycle of Pain and Power (4))."
  },
  spendAdversaryActions: {
    args: [1, 2],
    names: [0, 1],
    doc: "Spend an Elite's or a Villain's Adversary Actions - `all` of those left, or `any` number of them, asked - adding how "
       + "many as stacks of the Resource named after. None to spend, nothing spent."
  },
  gainStamina: {
    args: [1, 1],
    doc: "Regain this much Narrative Stamina, never past its most."
  },
  spendStamina: {
    args: [1, 1],
    doc: "Spend this much Narrative Stamina; without enough, refused and nothing spent."
  },
  multiplyStamina: {
    args: [1, 1],
    doc: "Multiply the Narrative Stamina held - \"double your Narrative Stamina\" (2); past its most, until "
       + "the next Combat Round refills it."
  },
  outOfSequenceOn: {
    args: [1, 1],
    doc: "Manage's Out of Sequence on, at that many Actions - an effect giving an Out-of-Sequence Maneuver (use-maneuver.mjs outOfSequenceGranted)."
  },
  divineKiOrSuperior: {
    args: [0, 0],
    doc: "Realm of the Gods (4): 4(bT) Divine Ki Points regained, or 2(bT) spent for the Superior State till the start of your next turn - or both "
       + "with `realm.both` (chat.mjs divineKiOrSuperior)."
  },
  outOfSequenceForDivine: {
    args: [2, 2],
    // Words, not amounts (2026-12-12 sweep: read as amounts they were looked up on the character and came to nothing).
    names: [1],
    doc: "Divine Ki Points paid, then a Maneuver of yours out of sequence - given back where it is not used (chat.mjs outOfSequenceForDivine)."
  },
  instantModeOn: {
    args: [1, 2],
    // Words, not amounts (2026-12-12 sweep: read as amounts they were looked up on the character and came to nothing).
    names: [1],
    doc: "Manage's As Instant on, that many Actions off each one's Action Cost, and whose it is - Wild Round's 0 (use-maneuver.mjs instantGranted)."
  },
  instantModeOff: {
    args: [1, 1],
    // Words, not amounts (2026-12-12 sweep: read as amounts they were looked up on the character and came to nothing).
    names: [0],
    doc: "Manage's As Instant off, where the effect named turned it on (Wild Round's, at the start of your next turn)."
  },
  fillResourceFor: {
    args: [2, 2],
    // Words, not amounts (2026-12-12 sweep: read as amounts they were looked up on the character and came to nothing).
    names: [0, 1],
    doc: "A Resource to its most, each stack gained on the clock named - Improved Power (6)'s Power, till the end of your next turn."
  },
  enterStateOneOf: {
    args: [3, 3],
    // Words, not amounts (2026-12-12 sweep: read as amounts they were looked up on the character and came to nothing).
    names: [0, 1, 2],
    doc: "One of two States, which asked, for the duration named - Overflowing Power (4)'s Superior or Surging till the end of your turn."
  },
  fillResource: {
    args: [1, 6],
    names: [0, 1, 2, 3, 4, 5],
    doc: "Each named Resource to its most - Emperor (4)'s \"maximize your Overwhelm stacks\". Nothing to fill, nothing spent."
  },
  goldenFruitPower: {
    args: [0, 0],
    doc: "Golden Fruit (3): God Ki till the end of your next turn - in it already, Superior (chat.mjs goldenFruitPower)."
  },
  mutationRally: {
    args: [1, 1],
    names: [0],
    doc: "Captain (3), Tactician (3): an Ally not at Long Range - Combat Rolls a quarter of the named Modifier (personality, scholarship), "
       + "rounded up, till the start of your next turn (chat.mjs mutationRally)."
  },
  tuffleLegacy: {
    args: [0, 1],
    names: [0],
    doc: "Tuffle-Raised (3), Need for Revenge (4) - `spite`: an Ally - 2x(bT) Life and Ki Points, Combat Rolls x(bT) till the end of their "
      + "next turn, x that Resource's stacks (chat.mjs tuffleLegacy)."
  },
  wildChildAccess: {
    args: [0, 0],
    doc: "Wild Child (4): one of your Pseudo-Bestial Traits, till the start of your next turn (chat.mjs wildChildAccess)."
  },
  wildChildFeral: {
    args: [0, 0],
    doc: "Wild Child (5): Feral till the end of your next turn - Feral already, every Pseudo-Bestial Trait (chat.mjs wildChildFeral)."
  },
  neoTuffleFocus: {
    args: [0, 0],
    doc: "Neo-Tuffle-Raised (1), (2): an Opponent chosen this Round - and, Injured, Surging with them its Focus (chat.mjs neoTuffleFocus)."
  },
  shadowRaisedSphere: {
    args: [0, 0],
    doc: "Shadow Dragon-Raised (3): 3(bT) Ki, a Might Clash at each Opponent in a Sphere - won, Impaired (chat.mjs demonRaisedSphere)."
  },
  shinjinRest: {
    args: [0, 0],
    doc: "Shinjin-Raised (3): 2(bT) Life and Ki Points for each Counter Action left (chat.mjs shinjinRest)."
  },
  namekianFocus: {
    args: [0, 0],
    doc: "Namekian-Raised (4): an Opponent chosen - your Combat Rolls at and against them 1(T) this Round (chat.mjs namekianFocus)."
  },
  angelRaisedStart: {
    args: [0, 0],
    doc: "Angel-Raised (4): a Counter Action for the Movement or the Power Up Maneuver out of sequence (chat.mjs angelRaisedStart)."
  },
  arcosianHit: {
    args: [0, 0],
    doc: "Arcosian-Raised (1): Wound 1(T) till the end of your turn, counted this Round (chat.mjs arcosianHit)."
  },
  demonRaisedSphere: {
    args: [0, 0],
    doc: "Demon-Raised (3): 3(bT) Ki, a Might Clash at each Opponent in a Sphere around you - won, Impediment (chat.mjs demonRaisedSphere)."
  },
  wereChoice: {
    args: [0, 0],
    doc: "Were-Beast (4): the Normal Trait or the Were-Traits for this Combat Round, asked (chat.mjs wereChoice)."
  },
  terrifyingVisage: {
    args: [0, 0],
    doc: "Terrifying Visage (3): the Power Up or the Transformation Maneuver out of sequence, which asked (chat.mjs terrifyingVisage)."
  },
  innateWeapon: {
    args: [0, 0],
    doc: "Innate Weaponry (1): a Weapon of Craftsmanship Grade 4, its Category asked (chat.mjs innateWeapon)."
  },
  lightConsume: {
    args: [0, 0],
    doc: "Light Consumption (1): a Clash at an Opponent with Power, or in a Light Dependent Transformation - won, it is gone, as Light Stacks (chat.mjs lightConsume)."
  },
  lightDigest: {
    args: [0, 0],
    doc: "Light Consumption (3): Ki Points as many as the Light Stacks, then the Light Stacks halved (chat.mjs lightDigest)."
  },
  lightBurn: {
    args: [0, 0],
    doc: "Light Consumption (4): Life Points as many as the Light Stacks - past 2(bT), 1/5 of the Maximum (chat.mjs lightBurn)."
  },
  shedPlates: {
    args: [0, 0],
    doc: "Petrification Plating (4): every Plate off, Combat Rolls 1(T) each till the start of your next turn (chat.mjs shedPlates)."
  },
  shedding: {
    args: [0, 0],
    doc: "Shedding Transformation (2): Life Points 1, then the Transformation out of sequence or Legend Realized (chat.mjs shedding)."
  },
  spectralEnter: {
    args: [0, 0],
    doc: "Spectral Monster (1): the Incorporeal Special State (chat.mjs spectralEnter)."
  },
  spectralExit: {
    args: [0, 0],
    doc: "Spectral Monster (2): out of the Incorporeal Special State, during your turn (chat.mjs spectralExit)."
  },
  bloodlustFeed: {
    args: [1, 1],
    doc: "Bloodlust (1): that many stacks of Bloodlust, the Round marked as fed (chat.mjs bloodlustFeed)."
  },
  bloodlustStarve: {
    args: [0, 0],
    doc: "Bloodlust (3): the Round ends unfed - a stack lost (chat.mjs bloodlustStarve)."
  },
  broodMinion: {
    args: [0, 0],
    doc: "Brood Parent (1): a Duplicate Minion a Size Category smaller, said (chat.mjs broodMinion)."
  },
  dissipate: {
    args: [0, 0],
    doc: "Dissipating Dodge (1): placed - in an Opponent's Melee Range, an Impulsive Clash; won, Guard Down (chat.mjs dissipate)."
  },
  quillBurst: {
    args: [0, 0],
    doc: "Treacherous Spikes (4): a Clash (Corporeal/Impulsive) at each targeted Opponent - won, 9(bT) off their Life, the Quillset's Break Value 1 (chat.mjs quillBurst)."
  },
  weatherSurge: {
    args: [0, 0],
    doc: "Weather Resilient (3): in the chosen Battle Weather, a Surge (chat.mjs weatherSurge)."
  },
  grippyGrab: {
    args: [0, 0],
    doc: "Grippy Grabbers (3): a Grapple Check at the one you hold - won, their Life by your Might or the Launch (chat.mjs grippyGrab)."
  },
  grappleFollowUp: {
    args: [0, 0],
    wantsUse: true,
    doc: "Answering grappling: the Basic Attack at the one Grappled, the Launch, or a Might Clash for Broken and Impaired - asked (chat.mjs grappleFollowUp)."
  },
  regenerateSurge: {
    args: [0, 0],
    doc: "Regenerating Beast (2): a Healing Surge, none this Round before or after (chat.mjs regenerateSurge)."
  },
  alternateSight: {
    args: [0, 0],
    doc: "Alternate Sight (4): a Perception Clash at the targeted Opponent - won, your next attack at them this Round (chat.mjs alternateSight)."
  },
  arborealSurge: {
    args: [0, 0],
    doc: "Arboreal (2)'s Ki Surge (chat.mjs arborealSurge) - its 2 stacks of Sunlight are its Maneuver's price."
  },
  uproot: {
    args: [0, 0],
    doc: "Arboreal (4): no longer Rooted - during your turn alone (chat.mjs uproot)."
  },
  bloodSteadfast: {
    args: [0, 0],
    doc: "Blood in the Water (2): 2 off the knocked Opponent's Steadfast Check (chat.mjs bloodSteadfast)."
  },
  yakiSwarm: {
    args: [0, 0],
    doc: "Yaki Swarm (1): 1 or 2 Yaki, 4(bT) Ki each - paid and said (chat.mjs yakiSwarm)."
  },
  kindheartedBoost: {
    args: [0, 0],
    doc: "Kindhearted Saiyan (2): a stack of Battle Born spent - the targeted Ally's Combat Rolls 1(T) till the start of your next turn (chat.mjs kindheartedBoost)."
  },
  battleBornMove: {
    args: [0, 0],
    doc: "Saiyan Soul (3): up to 2 Battle Born stacks moved from one Combat Roll to another (chat.mjs battleBornMove)."
  },
  tuffleFusion: {
    args: [0, 0],
    doc: "Tuffle Fusion (2): the Impulsive/Corporeal Clash at the target, then the Cognitive one - both won, the Fusion said (chat.mjs tuffleFusion)."
  },
  felineRallyKi: {
    args: [0, 0],
    doc: "Feline Rally (2): each Ally on the scene 3(bT) Ki Points (chat.mjs felineRallyKi)."
  },
  catBurglarCopy: {
    args: [0, 0],
    doc: "Cat Burglar (4): one of the Snatched Opponent's Signature Techniques, Copied as Quick Learner's (chat.mjs catBurglarCopy)."
  },
  progenitor: {
    args: [0, 0],
    doc: "Namekian Progenitor (2): the Dead Special State, out of the Combat Encounter (chat.mjs progenitor)."
  },
  miniMajin: {
    args: [1, 1],
    doc: "Mini Majin: a Duplicate Minion a Size Category smaller - the number its Ki per base Tier (0 free) - paid and said (chat.mjs miniMajin)."
  },
  aiiieee: {
    args: [0, 0],
    doc: "AIIIEEEEEEE (3): Life Points 1, then a Clash (Bluff vs Perception/Intuition) at each Opponent - won, Hidden (chat.mjs aiiieee)."
  },
  glassKnights: {
    args: [0, 0],
    names: [],
    doc: "Autonomous Glass Soldiers (1)'s: how many Glass Knights, 4(bT) Ki each - Copy in the Mirror's Glass Copies among them - paid and said (chat.mjs glassKnights)."
  },
  glassDecorations: {
    args: [0, 0],
    names: [],
    doc: "Glass Decorations (2), (3)'s: how many Glass Features, 2(bT) Ki each, and Sharp or Reflective on them, paid and said (chat.mjs glassDecorations)."
  },
  glassSoldiersMove: {
    args: [0, 0],
    names: [],
    doc: "Warriors of Glass (3)'s: how far the Glass Soldiers may move, said (chat.mjs glassSoldiersMove)."
  },
  glassification: {
    args: [0, 0],
    names: [],
    doc: "Glassification's: each Action's target asked - a Square or a Character - and each settled (chat.mjs glassification)."
  },
  experiencedFighter: {
    args: [0, 0],
    names: [],
    doc: "Experienced Fighter (2)'s: at the Maneuver's target, one of its three asked and held (chat.mjs experiencedFighter)."
  },
  clearConditions: {
    args: [0, 9],
    names: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    doc: "Every Combat Condition on you taken off - a published one, not a mark - but the ones named (Earthling Resolve's)."
  },
  rescueByPressure: {
    args: [0, 0],
    names: [],
    doc: "Demonic Resilience's: a Pressure Check - a success passes the Steadfast Check that failed (chat.mjs rescueSteadfast)."
  },
  pressureCheck: {
    args: [0, 0],
    names: [],
    doc: "Demonic Pressure's Pressure Check: 1d10 rolled in chat, 4+ a success - a stack of Demonic Power; 3 or less a "
       + "stack of Demonic Fatigue (chat.mjs pressureCheck)."
  },
  knockedProneClash: {
    args: [0, 0],
    names: [],
    doc: "Demonic Combat's: a Might Clash at whoever this Moment says was knocked through - won, they are knocked Prone "
       + "(chat.mjs knockedProneClash)."
  },
  demonicImpediment: {
    args: [0, 0],
    names: [],
    doc: "Demonic Combat's: an Opponent not at Long Range picked, 4(bT) Ki paid, and a Clash (Cognitive) at them - won, "
       + "Impediment till the end of your turn (chat.mjs demonicImpediment)."
  },
  wrathSteadfast: {
    args: [0, 0],
    names: [],
    doc: "Wrath of the Dragon (4): 2 off the Steadfast Check of whoever this Moment says was knocked through - kept on them "
       + "till it is rolled (chat.mjs wrathSteadfast)."
  },
  impairFailed: {
    args: [0, 0],
    names: [],
    doc: "Wrath of the Dragon (5): a stack of Impaired on whoever this Moment says failed, till the start of your next turn "
       + "(chat.mjs impairFailed)."
  },
  mastersPlace: {
    args: [0, 0],
    names: [],
    doc: "Masters of Movement (3): placed on any Square - the map's; the Grappled, a Clash (Cognitive) at the Grappler first "
       + "(chat.mjs mastersPlace)."
  },
  mastersPlaceAny: {
    args: [0, 0],
    names: [],
    doc: "Masters of Movement (4): you or an Ally, or nobody, asked - placed the same way (chat.mjs mastersPlace)."
  },
  freeFlowingStance: {
    args: [0, 0],
    names: [],
    doc: "Free Flowing Stance (1): in the Stance till the start of your next turn, a stack for each Action spent (chat.mjs "
       + "freeFlowingStance)."
  },
  failSteadfastKnocked: {
    args: [0, 0],
    names: [],
    doc: "Critical Wound (2): whoever this Moment says was knocked through fails their Steadfast Check for that Health "
       + "Threshold without rolling (chat.mjs steadfastFailedBy)."
  },
  buddySystem: {
    args: [0, 0],
    names: [],
    doc: "Buddy System (2): a Buddy of your choice - not a Special one - gained as from the Gear tab, and a Karma Point paid "
       + "once it is (chat.mjs buddySystem)."
  },
  pacifistMend: {
    args: [0, 0],
    names: [],
    doc: "Spiritual Pacifist (5): the Ally this Moment says was Empowered regains a quarter of the Ki they gained, rounded up, "
       + "in Life Points (chat.mjs pacifistMend)."
  },
  pacifistEmpower: {
    args: [0, 0],
    names: [],
    doc: "Spiritual Pacifist (6): which Ally asked, and the Empower at them as if 9,001 Actions were spent (chat.mjs "
       + "pacifistEmpower)."
  },
  warriorEmpower: {
    args: [0, 0],
    names: [],
    doc: "Spiritual Warrior (6): your Bonded Ally's player asked how much Ki, as if 2 Actions were spent - as many Life Points "
       + "yours (chat.mjs warriorEmpower)."
  },
  conduitPower: {
    args: [0, 0],
    names: [],
    doc: "Conduit of Spirit (3): Impaired till the start of your next turn; a willing Ally asked - Superior till the end of "
       + "their next turn (chat.mjs conduitPower)."
  },
  bondTo: {
    args: [0, 0],
    names: [],
    doc: "Power of the Weak (4): Bonded to the Ally this Moment says was Empowered, till Bonded to another (chat.mjs bondTo)."
  },
  impairKnocked: {
    args: [0, 0],
    names: [],
    doc: "A stack of Impaired on whoever this Moment says was knocked through, till the start of your next turn, on your clock "
       + "(chat.mjs impairKnocked) - Draconic Physique's Elemental Dragon."
  },
  ragingOrSuperior: {
    args: [0, 1],
    names: [0],
    doc: "The Raging State till the end of your turn - or, where an effect offers the Superior State instead (the `superior-instead` "
       + "Moment's button: Automatic, it; Triggered, asked which), Superior till the start of your next turn (chat.mjs ragingOrSuperior). "
       + "Golden Power (3)'s, Full Power of the Super Saiyan (5)'s."
  },
  chaosDie: {
    args: [0, 1],
    names: [0],
    doc: "Roll the Chaos Die (chat.mjs rollChaosDie): its result its mark's stacks till the end of the Combat Round, then the `chaos-die` "
       + "Moment. `start` - the one at the start of the Combat Round, once a Round whatever gives it."
  },
  stressTest: {
    args: [0, 0],
    doc: "A Stress Test to remain in the Transformations you are in, against their Requirement together (chat.mjs forcedStressTest) - "
       + "the Straining Aspect's \"at the start of each of your turns\"."
  },
  transformationOutOfSequence: {
    args: [0, 2],
    names: [0, 1],
    wantsUse: true,
    doc: "The Transformation Maneuver out of sequence (chat.mjs allOutTransform) - Emperor (5)'s, Second Phase (2)'s. Its argument, where "
       + "it is granted for one thing only: what it may enter (transformations.mjs intoTerms) - \"This\" (the Trait's Transformation), an id "
       + "or \"line:<line>\", \"aspect:<id>\", \"enhancement\"/\"form\", \"noLong\", \"grade:<n>\", \"untranscended\", \"keeps:entered\", \"tierOfThis\" "
       + "(the Trait's Transformation's Tier of Power Requirement or higher); "
       + "the window lists only that, and none of theirs, nothing (Deep Red (6)'s \"This grade:6\"). A second word, divineLegend: Divine Ki "
       + "Points equal to the Dice Score of the Legend Realized entering it gave (Divine Stepping Stone (2))."
  },
  leaveForPower: {
    args: [1, 1],
    names: [0],
    wantsUse: true,
    doc: "The Trait's own Transformation left, with no Stress Exhaustion, and the Power Up and the Transformation Maneuver offered out of "
       + "sequence on your latest card (chat.mjs leaveForPower) - Unleash Your Power (1)'s. Its argument: what `enteredThrough` then asks for."
  },
  offerTransformationInto: {
    args: [1, 1],
    names: [0],
    wantsUse: true,
    doc: "The Transformation Maneuver out of sequence for one thing only, a button on the card of the moment (chat.mjs offerTransformationInto) "
       + "- its argument as transformationOutOfSequence's: Specialized Transformation (3)'s \"$choice noLong keeps:entered\"."
  },
  markKnocked: {
    args: [2, 3],
    names: [0, 2],
    wantsUse: true,
    doc: "A Combat Condition's stacks on whoever this Moment says was knocked through - till the end of your next turn, "
       + "on your clock (chat.mjs markKnocked) - Scarlet Spotter's 2 Broken; a third word `start`, till the start of it instead "
       + "(Golden Beast's Broken)."
  },
  followAlly: {
    args: [0, 0],
    names: [],
    doc: "Patient Sniper's: an Ally with a lower Initiative picked, and your Initiative set just after theirs for this "
       + "Combat Round - put back as the next begins (chat.mjs followAlly)."
  },
  hazyDragon: {
    args: [0, 0],
    names: [],
    doc: "Hazy Dragon: up to 4 Negative Energy, how many asked, spent - a Sphere around you the Bog Environment, Magnitude 1 more "
       + "for each after the first, said for the map (chat.mjs hazyDragon). None, its use unspent."
  },
  nobleDragon: {
    args: [0, 0],
    names: [],
    doc: "Noble Dragon: a Morale Clash at the one targeted - won, both Compelled till the start of your next turn, and Noble "
       + "Compelled on you (chat.mjs nobleDragon)."
  },
  negativeEnergy: {
    args: [0, 0],
    names: [],
    doc: "Negative Ki (1): how many 2(bT) of Life Points to lose, up to 8(bT), asked - a Negative Energy for each (chat.mjs "
       + "negativeEnergy)."
  },
  negativeClash: {
    args: [0, 0],
    names: [],
    doc: "Negative Ki (2): Opponents not at Long Range picked, a Negative Energy spent for each - a Morale Clash at each, won, "
       + "Impaired till the start of your next turn (chat.mjs negativeClash)."
  },
  struckLoseKi: {
    args: [1, 1],
    wantsUse: true,
    doc: "Every Character the attack just hit (the `hit-character` Moment's `struck`) loses that many Ki Points (chat.mjs reduceKiPoints) - "
       + "Forced Spirit Fission's."
  },
  parasiteDrain: {
    args: [0, 0],
    names: [],
    doc: "Parasitic Biology (3): this Round's Inferior, hit - 2(bT) off their Ki Points, 1(bT) more for each Revenge Point spent on "
       + "the attack (chat.mjs parasiteDrain)."
  },
  bioBondTo: {
    args: [0, 0],
    doc: "Genetic Focus: Yardrat (3): Bio-Bonded to the Ally Empowered, till Bio-Bonded to another (chat.mjs bioBondTo)."
  },
  chooseSpecimen: {
    args: [0, 0],
    names: [],
    doc: "Genetic Focus: Neo-Tuffle (2): an Opponent on the scene, asked, your Inferior Specimen till the Combat Round ends (chat.mjs "
       + "askSpecimen)."
  },
  chooseInferior: {
    args: [0, 0],
    names: [],
    doc: "Tuffle Superiority (1): an Opponent on the scene, asked of whoever plays them, their Inferior till the Combat Round "
       + "ends - and (4)'s Surging offered (chat.mjs askInferior)."
  },
  chooseEnemy: {
    args: [0, 0],
    names: [],
    doc: "Burning Hatred's: an Opponent on the scene, asked of whoever plays them, their Enemy until another is chosen - "
       + "and Compelled till the end of the Combat Round (chat.mjs askEnemy)."
  },
  lockOn: {
    args: [0, 0],
    names: [],
    doc: "Lock On's: an Opponent on the scene, asked of whoever plays them, their Target till the start of their next turn."
  },
  turnTechnique: {
    args: [0, 0],
    names: [],
    wantsUse: true,
    doc: "Technique Dedication (5)'s: a Signature Technique made now, of the Favored Technique's Foundation and of its TP Cost or less - no "
       + "Technique Points spent - its builder opened for whoever plays them, gone at the end of their turn (combat.mjs)."
  },
  encounterTechnique: {
    args: [0, 0],
    names: [],
    doc: "Inherited Creativity's: a Signature Technique made now - no Technique Points spent, up to the base Tier's TP cap, "
       + "no Disadvantages - its builder opened for whoever plays them, gone at the end of the Combat Encounter."
  },
  steadfastPass: {
    args: [0, 0],
    names: [],
    doc: "The failed Steadfast Check this answers, passed instead - Primitive Durability's \"you can instead choose to pass "
       + "it automatically\" - asked as it fails (steadfast-failed)."
  },
  steamCloud: {
    args: [0, 1],
    names: [0],
    doc: "Steaming Fury (2)'s: the Squares of a Sphere around you Obscured till the end of your next turn - a zone on the map (zones.mjs). "
       + "Standard, larger by `steamCloud.magnitude`; its argument, a Magnitude named instead - Vigorous Boil's \"destructive\". With no map "
       + "to draw it on, the Smoked mark on you and everyone in it."
  },
  surge: {
    args: [0, 6],
    names: [0],
    doc: "Take a Surge. Name \"healing\" or \"ki\" to force which, or neither to be asked. A number after it multiplies "
       + "the Life Points a Healing Surge gives back - Majin Regeneration's \"double the amount\" - and a third, a die rolled "
       + "once per Tier of Power on top - Revenge Bomber's 1d6(T) (6). A fourth, Life Points per base Tier for each Health "
       + "Threshold below - From Goop's 2(bT) (4). A fifth multiplies the Surgency for that Surge - Super Majin (8)'s \"double your "
       + "Surgency for the duration of that Healing Surge\"."
  },
  leaveState: {
    args: [0, 1],
    names: [0],
    doc: "Leave a State. With no name, every State - which is what returning to your "
       + "Normal State means."
  },
  expires: {
    args: [2, 3],
    names: [0, 1],
    doc: "Put something you hold on a clock: a Resource, a Combat Condition or a State, "
       + "and then \"turn\", \"next-turn\", \"start-of-turn\", \"start-of-next-turn\" "
       + "or \"encounter\". It is taken off when that moment arrives. A number after "
       + "the duration puts that many stacks on clocks of their own, which is what a rule "
       + "handing out several at once needs."
  },
  enterState: {
    args: [1, 3],
    // The name and the duration. The level between them is a number.
    names: [0, 2],
    doc: "Enter a State. A level after the name, and a duration after that - \"turn\", "
       + "\"next-turn\", \"start-of-turn\", \"start-of-next-turn\" or \"encounter\". "
       + "With no duration it stays until something takes it off."
  },
  enterStateWhileIn: {
    args: [1, 2],
    names: [0],
    wantsUse: true,
    doc: "Enter a State \"until you leave this Transformation\", a level after its name if not the first - in a Transformation's Trait or "
       + "an Aspect. Left (its level taken back) as that Transformation is, however it is left, and with the Encounter "
       + "(transformations.mjs releaseStates)."
  },
  enterStateLevel: {
    args: [2, 3],
    names: [0, 2],
    doc: "Enter a named level of a State - \"enter the first level of the Instinctual Special State\": up to that level where "
       + "you are lower, nothing where you are at it or above (enterState raises a level each time). A duration after it, as enterState's."
  },
  grantOutOfSequence: {
    args: [0, 1],
    names: [0],
    doc: "Offer an Out-of-Sequence Maneuver. Offered rather than played: it is still "
       + "the player's to take."
  },
  reroll: {
    args: [0, 0],
    doc: "Roll the Base Die again and keep the better of the two. Karmic Chance, "
       + "which is taken after the first result is seen."
  },
  mightClash: {
    args: [0, 1],
    names: [0],
    doc: "Make a Might Clash against whoever is named, or against whoever inflicted "
       + "the Condition carrying this effect."
  }
});

/** Whether a verb exists, and whether it was given a workable number of arguments. */
export function checkVerb(name, count) {
  const verb = VERBS[name];
  if (!verb) return `"${name}" is not something an effect can do.`;

  const [least, most] = verb.args;
  if (count < least) return `"${name}" needs at least ${least} argument(s).`;
  if (count > most) return `"${name}" takes at most ${most} argument(s).`;
  return null;
}
