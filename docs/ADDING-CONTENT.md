# Adding content

Most game content is a `.dbu` file under `traits/`. The language is documented in
[`WRITING-EFFECTS.txt`](../WRITING-EFFECTS.txt), and each folder's README lists its header fields. Below are the recipes
that have worked, with the steps people tend to miss.

## The steps every time

1. **Get the rules text from an owner.** Copy it verbatim into `text:` (and `description:` for the flavour line).
2. **Copy a similar file next to it** and edit it. A file of the same kind is the best template: a Talent from
   `traits/talents/`, a Racial Trait from `traits/races/<race>/`, a Transformation from `traits/transformations/`.
3. **Write the script** effect by effect. Mark each block with its printed number:
   `[passive, effect 2]` or `[triggered/power, 1/round, effect 5]`. Put a comment above it saying what it does. Where
   code does part of it, say where (`# (3) ... (chat.mjs postAttackOffers)`). Where nothing does, say why it is
   "the table's".
   The sheet reads the text too (`racial.mjs` `racialTraitLines(item, live)`): keep each effect's "(N)-[keywords]:" as printed and
   give its blocks that `effect N` - that is how its uses left and its Automatic are shown in the right line. Amounts written as
   the page writes them ("1(T)", "G(T)", "1/2 (rounded up) of your Maximum Life Points") get their value in brackets by
   themselves; a character value the text names and the sheet does not know yet goes in `STAT_NAMES` there.
   An effect that changes another's Keywords is read off its text too (`keywordChangesOf`), and the other effect is shown with the
   Keywords it has now, the printed ones on hover - as long as the line is written "The 3rd effect of Wild and Wondrous loses the
   [1/Encounter] Keyword and gains the [1/Round] Keyword." with no condition in front ("While in Symbiosis, ..." is not read); the
   changing effect then ends with "[Change displayed on the named effect's Keywords]". This is
   display only: what the change does is still the script's to build.
4. **Register the file:** run `python tools/reindex.py --write`, which adds new files to `traits/index.json` and drops
   deleted ones.
5. **Check it.** Run `bash tests/check.sh`. Its `compile-traits` harness compiles every file and names any that fail,
   with the line. Add a check for what you built to the area's harness (see [`tests/README.md`](../tests/README.md)).
   Then reload Foundry and try it on a test character: the sheet's hovers show each Slot's parts by source.
6. **Commit** as [`CLAUDE.md`](../CLAUDE.md) describes, saying what was your own reading.

## What exists to reuse

Before writing new code, search for what already exists:
- **Slots:** every value an effect may change, in `module/effects/slots.mjs`. Search by the rule's words: `wound`,
  `soakValue`, `damageReduction`, `strike.<foundation>`, `dice.extra.category`...
- **Predicates:** what an `if (...)` can ask, in `module/effects/conditions.mjs`.
- **Moments:** what a Triggered or Automatic block can answer, in `module/effects/moments.mjs`.
- **Verbs:** what a script can do, in `module/effects/verbs.mjs`. Each verb's `doc` names its first user.
- **Similar effects:** grep `traits/` for the same wording. Many rules repeat (Direct Hit's Damage Category,
  "spend Life Points up to X on the Wound", "as an Out-of-Sequence Maneuver"...).

## When the language can't say it

Add the smallest **general** piece, named for what it does, never for one Trait.

| New piece | Where it goes |
|---|---|
| A **Slot** (a value) | `module/effects/slots.mjs`, plus **its reader**, the code that uses the value. A Slot nobody reads does nothing. That has been the cause of every "it does nothing" report so far. A flag Slot uses `ops: ["allow", "set"]`. |
| A **predicate** (a question) | `module/effects/conditions.mjs` **and** `module/effects/parser.mjs` (`PREDICATE_NAMES` if it takes arguments, `BARE_PREDICATES` if not). Without the parser entry it silently never applies. |
| A **verb** (an action) | `module/effects/verbs.mjs` (argument counts, which arguments are bare names, a `doc`) **and** a `case` in `runVerb` in `module/effects/moments-runtime.mjs`. The implementation usually goes in `module/chat.mjs`. |
| A **Moment** (a trigger) | `module/effects/moments.mjs`, plus a `fireMoment(actor, "<id>", context)` where it happens. If the player chooses, also an `offerTriggers(...)` or an Apply effects button on the card of that moment. |
| A **header field** | Read it where it is used, through `getTrait(id).<field>`. Document it in that folder's README. |

**An effect in code that asks which Health Threshold its own holder is in** reads `effectThreshold(actor)` or `effectDepth(actor.system)`
(`module/custom-buffs.mjs`), never `actor.system.threshold.key`: an effect may have theirs find them in another (`alwaysCritical`, a Custom
Buff). Another's effect about them, and the rules (Penalties, Steadfast Checks, Stress Tests, crossing one), read the real one.

## Recipes

### A Talent
`traits/talents/<id>.dbu` with `talentCategory:`, `prerequisites:`, `text:` and a script. Talents are given by
Progression rows or by Racial Traits; the sheet lists them by category (`module/talent-categories.mjs`).

### A Racial, Factor or Other Trait
- `traits/races/<race>/<id>.dbu`, with `category: body|mind`, `importance: primary|secondary`, `order:`.
- `traits/factors/<factor>/` for Factor Traits. `traits/other/<group>/` for Evolution, Bestial, Monstrous, Vocation...
- Options are their own files beside the Trait.
- A Trait can grant things through headers: `grantsTransformation:`, `grantsRacialOf:`, `grantsUnique:`...
- **Nothing it asks opens a window as it is gained** (RULINGS): a choice of its own, or what it gives by choice, is a row of its Options tab,
  marked till chosen - racial.mjs `grantGapsOf` (the mark; a `spec` with its `label` and `options` is all Set Racial Options needs),
  `grantRowsOf` (the row), `changeChoice` (written). What was done as it was asked must be done there: no other way chooses it.
  `grantsTransformation: chosen` gives the one its `choose:` was answered with (`choose: godKiTransformation` - Awoken Embers (1)).
- A State "until you leave this Transformation": `enterStateWhileIn(<state>)`, in its Trait or an Aspect - left as it is, however it is left.
- A State "until you leave the <Line> Transformation Line": `enterStateWhileLine(<state>, <line>)` - no clock, left with the Line.
- "Spend X Ki Points to enter A ... you may spend Y more to enter B instead": `enterStateForKi(<a>, X, <duration>, <b>, X+Y)` - asked which,
  each offered only where its Ki can be paid (Will of the Warrior (4) with Proud Heritage (4)).
- "If you target all the Opponents in your Combat Encounter with it and win the Clash against all of them": `areaClash(..., allWon)`, and a
  `[triggered/area-clash-all-won]` block for what follows (Saiyan Superiority (3)(4)).
- "Use a Healing Surge ... if this brings your Life Points above a Health Threshold ..., the Power Up out of sequence": `healingSurgeThenPowerUp()`.

### A Unique Ability
`traits/unique/<id>.dbu`. Its Advancements and Restrictions go in `traits/unique/<id>/<child>.dbu`
(`advancement: true` / `restriction: true`). The character's Item keeps only what was chosen; everything else is read
from the file every time, so editing the file reaches existing characters. See `module/unique.mjs`.

### A Maneuver
`traits/maneuvers/<id>.dbu`, with `type:`, `actionCost:`, `kiCost...`, `usageLimit:`, and `special: true` for a
Special Maneuver. An effect that has you "spend x Ki Points", made a Maneuver of: `kiSpent: true` too (no Ki Point Cost: nothing lowers it).

### A Transformation
- **One folder per Transformation:** `traits/transformations/<awakenings|enhancements|forms/alternate|forms/legendary|evolved>/<id>/`.
  - `<id>.dbu` holds the header (`type`, `subtype`, `racial`, `prerequisites`, `tier`, `stress`, `aspects`, `bonuses`,
    `maxStacks` for Awakenings, `variantOf`, `initial` (a Special Enhancement's Initial Enhancement), `onlyAlongside`, `line`/`stage`,
    `grades`...) and the whole page's text.
  - The Add window (transformation-menu.mjs) lists it by its type and Race by itself: an Evolved Stage under the Race its one Form has or its
    Prerequisites name. `menuRace: Saiyan` where the site's menu has it under another than those say (Warrior of Sadala: Any Race may have it).
  - `traits/<trait>.dbu` holds each Transformation Trait, with `slot: trait|burst|mastery|transcendent|legendary`,
    `mastery: N`, `replaces: <name>` (in a Variant) and `constant: N`. A Super Awakening's Grand Awakening is `slot: grand` with
    `grandTrigger: N` (its Grand Trigger effect, which calls `grandTrigger()` once met; the rest applies only once the Full
    Awakening Maneuver has activated it this Encounter) - Unkillable Majin's Boundless Majin.
  - **Another Transformation's Transcendent Trait given by this one** (an Awakening's "<Transformation> Transcendent Trait"): a
    Trait of this one with `transcendentFor: <id>`. It applies only while that one is in use and Transcended, and that one may be
    Mastered once more. Give that one the Transcendent Aspect with `grantsAspectTo: <id> = Transcendent` - Immensely Wrathful.
  - `unique/`, `maneuvers/`, `conditions/` and `states/` hold anything else it owns.
- **Everything it owns stays in its folder.** `module/` and `templates/` never name it.
- **Aspects:** name them in the header; their effects live in `traits/aspects/`. A Trait that changes Aspects uses
  `aspects: -Draining, +Natural 1` or `grantsAspectTo: This = Armored if states.raging >= 3`.
- **Two Traits' effects that share one limit:** header `sharesUses: 1 = steaming-fury 3`.
- **A Maximum No of Stacks against the Tier:** `maxStacks: 1(bT)` (or `1(T)`) - Factor Restoration.
- **A choice each Stack** (a row choice per Stack it has - on its row, or on its Trait's Options tab with `choicesOn:`): `regainsExchanged: true`
  - a Secondary Racial Trait exchanged for a Factor Trait had again beside it; `bonusPerStack: AG/TE/SC/IN/PE` - one of those Attributes
  1 higher, after the Stacks.
  `choicePerStack: <key> | <Label> | value=Label; ... | not the last` - any other choice, counted in its Traits' scripts as `$count.<key>.<value>`
  (how many Stacks chose it); "not the last" says beside an option that the Stack before or after has it, never refused - Results of Training.
- **"Upon gaining a stack, gain a Character Perk":** `perkPerStack: true` (or how many: `2`) - one a Stack on the Progression tab, gone with its Stack.
- **Out of the Awakening Limit while an Optional Rule is in play:** `outsideLimitRule: <key>`, and `outsideLimitMax: 1(bT)` the most it gives - said.
- **One that asks a Power Threshold** (Dimension Shatter): `powerThreshold: 8` on a Maneuver hides and refuses it below that (gravity.mjs `powerThresholdOf`).
  `cardNote:` on a Modifier Maneuver is said on its Base Maneuver's card.
- **An Optional Rule's** (`module/optional-rules.mjs`): `optionalRule: <key>` on a Transformation offers it in the Add list only while that
  rule is in play; on a Maneuver, lists it only then (Burst of Power).
- **A Trait the rules no longer have:** its file deleted and its id in optional-rules.mjs `RETIRED_TRAITS` - taken off whoever holds it, at the next version.
- **Choices a Transformation asks** (Monster Form's Attribute, Aspect, Saves): `choice1: key | Label | value=Label; ...` in its header,
  shown on its row. Where one of its Traits is the one that asks them, `choicesOn: <that Trait's id>` moves them to that Trait's pencil
  (its Options tab), marked there till made.
- **Traits of which some are chosen** (`group:` and `groupLabel:` on each, `groupPicks: <group> <count or letter>` on the Transformation -
  Warlock's Wizarding Traits): chosen on its row; where one of its Traits asks for them, `picksGroup: <group>` on that Trait moves them to
  its pencil, a box and window as the Wild Cards', marked there till picked.
- **Burst Limits and other Triggered/Transform effects:**
  - `[triggered/transform, 1/encounter, effect 1]`. The player ticks it with Apply effects on the entering card.
  - It answers entering its own Transformation (an Evolved Stage on it, a higher Stage inheriting it, too), not another used beside it. For "upon entering
    a Transformation with ...", add the keyword `anyTransformation` and ask which: `requires enteredKind("aspect:<id>");` (or "form", "enhancement").
  - If it grants Maneuvers out of sequence, add the `outOfSequence` keyword and use `offerOneOf(power-up, movement, ...)`
    for the buttons; `offerChargedOneOf(N, basic-attack, signature-technique)` puts N Energy Charges on the one taken;
    `offerDeterminedOneOf(basic-attack)` makes it in the Determined State, for its duration.
    `offerPowerUpInto(superior, start-of-next-turn)`: the Power Up, and once it is used that State.
  - "If you would gain X, you may instead ..." is `[triggered/would-gain/x]`: asked as it would be gained.
  - **The Transformation Maneuver granted for one thing only** ("to enter this Transformation", "into one with the X Aspect"): give
    what it may enter as one argument - `offerTransformationInto("...")` for a button on the card, `transformationOutOfSequence("...")`
    to open it at once. Terms parted by spaces, all of them to hold: `This` (the Trait's own Transformation), an id or `line:<line>`,
    `aspect:<id>`, `enhancement`/`form`, `noLong`, `grade:<n>`, `untranscended`, `keeps:entered`. The window then lists only that,
    and nothing is offered when they have none (transformations.mjs `intoTerms`). `gradeBelow:<n>` keeps its Grades lower than n.
  - `lend` among those terms gives the one named for as long as it is in use, where it is not had ("even if you do not have access to
    it"); `autoStress` passes its Stress Test (Deeper than Instinct (2)).
- **Mastery that waits on another's** ("To gain mastery of X, you must have mastered Y"): `masteryNeeds: <id>` (or `<id> fully`) on the
  Transformation, said as its Mastery is raised. **No Evolved Stage on this Form:** `noEvolved: true`; a Trait of it that lifts that once
  had says `liftsNoEvolved: noPinnacle` (any without Pinnacle, or of Pinnacle LV2, which may be left unapplied) or the Evolved Stage's id - Ultra Instinct "Sign".
- **More Enhancements at once:** `extraEnhancements: <N> except <Aspect>` on a Transformation: while it is in use, N Enhancements more
  stay as another is entered, beside the one Linked (or the one entered), none with an excepted Aspect. **Leaving it leaves every
  Enhancement:** `leavesEnhancements: true` (a Form Linked to one leaves too). Both True Ultra Instinct's.
- **A Stage's Trait in place of a lower Stage's** ("Blue Flame of Power (Red Flame of Life)"): `replaces: <name>` - for a Variant, and up a
  Line too (the inherited one set aside while the higher Stage is in use).
- **An Option that keeps another Trait's effect** ("You gain access to the 3rd effect of S-Cells"): `keepsEffect: <trait id> <N>` on the
  Option's file; `needsTransformation: <id>` says beside it, as it is chosen, a Transformation it asks for and is not had.
- **A Choice by another Trait's Option** ("Depending on your choice for the Option effect of Class Selection"): `choiceOf: <that Trait's id>` -
  its text then shows only what goes with the Option chosen. The effect itself asks `optionChosen("<option id>")`.
- **Innate State** enters `$paramId` - the State's id as written (radiant-god); `$param` is camel-cased, for Slot names.
- **"This Maneuver is considered the Power Up Maneuver for any effects"**: `asPowerUp: true` - what answers a Power Up answers it, and a
  stack of Power may be dropped first. An `on used` reads what the Maneuver cost as paid as `paid` (Divine Flame's Ki back).
- **A higher Stage held without the lower one** (Super Saiyan Rosé): `carriesStage: <form id>` - it carries that Form's Traits (not its
  Mastery Traits), set aside while a Form of that Stage is held. A Variant's `replaces:` chains: what the original's Trait replaced is
  replaced too.
- **"Gain the X Trait if you do not already possess it"** (Empowered by Pain's Song of Hope): `bringsTrait: <trait id>` on the Trait that
  says so - the other Trait is had with its Transformation, counted once where another Transformation gives it too.
- **"Regain Life or Ki Points (you decide) equal to 1/N of your Surgency"**: the verb `regainLifeOrKi(N)`, which asks.
- **"Use the Energy Charge Maneuver ... without spending its Ki Point Cost. The declared Attacking Maneuver becomes 'X'"** (Concentrated Blue): the
  verb `markedEnergyCharge(<this Maneuver's id>, <Energy Charges in all>)`, and what the attack carries in the Maneuver's headers - `chargeMark: X`
  (its name), `chargeMarkDenies: true` (no Triggered effect of an Opponent answers being targeted with or hit by it), `chargeMarkDuel: N` (N(T) on
  its maker's Duel Clashes with it).
- **"Loses the [1/Encounter] Keyword and gains the [1/Round] Keyword"**, of a Maneuver: `allow <maneuver id>.everyRound;`.
- **A Trait that changes what a Maneuver's own script does:** `allow mark.<name>;` on the Trait, `if (flagged("mark.<name>"))` in the Maneuver.
- **A stack kept only because an effect has to last** (a doubled count, a lock): `resourceInternal: true` - or the names of those that are, where the
  file declares a real Resource too. The sheet lists only what the rules name (tests/resources.mjs holds every file to it).
- **A God Maneuver only an effect gives by name:** `grantedOnly: true` - "select a God Maneuver" never offers it; a discount on God Maneuvers does.
- **A Maneuver's `source:` is `Core Rule`** (or `Villainous Maneuver`), a Transformation's own too: characters are given the Maneuvers of those alone, so one of any other never
  reaches anybody's list.
- **A Maneuver that costs something and only hands another over:** `handsOver: all` gives back all it cost - its Actions, Ki Points, stacks (`stacksCost`), the Life Points its script took - where that one is not taken.
- **A Maneuver that exists only within its own Transformation** (Divinity Unleashed's Domain Maneuvers): `ownTransformationOnly: true` -
  "select a God Maneuver" never offers it, and effects on every God Maneuver do not reach it.
- **"Spend X to gain Y"** where X is asked (a verb) and Y a stack: a slot in the same block is written *before* its verbs run, so Y would
  be had even if X is cancelled. Give Y from the verb instead - `spendBattleBorn(divine-battle-born, 2)`.
- **"Enter the second level of the X State"** is `enterStateLevel(x, 2, <duration>)`: up to that level, none raised past it.
  `enterState(x, 1, ...)` is "enter the X State", which raises a level when already in it.
  - **"Instead of entering the X State, use the Transformation Maneuver to enter this Transformation":** the header
    `insteadOfState: <state>` (with `from:<gear id>` where only that Gear's use counts - Power of the Bottle's Sake Bottle). Any effect
    entering that State asks first (chat.mjs `stateTakenInstead`).
- **"Always considered to be under the Critical Health Threshold for your effects":** the header `alwaysCritical: true`; on a Grand
  Awakening's Trait, while it is active. **"Increase Z for the effects of the Traits for the X Awakening by 1 for each Health Threshold
  below":** `raisesZ: <awakening id>`. Both Endless Zenkai's.
- **"Instead of gaining a stack of X as a Temporary Awakening, enter the Y State until the end of your next turn":**
  `temporaryInstead: <awakening id> = <state>` (On the Brink). What answers a Temporary Awakening: the Moment `temporary-awakening/<id>`.
- **"After taking Damage from an Attacking Maneuver"**, whoever made it: the Moment `attack-damage` (`opponent-damage` is an Opponent's
  alone; `damage-by-attack`, anyone's, for what does not look at the Life Points left). Its `requires` is read for the Life Points the Damage leaves: `lifeOverNextThreshold <= 5(bT)`.
- **Your Favored Technique** (`module/favored.mjs`): an effect of it asks `countsAsFavored` (a Technique with Technique Variant counts too);
  one that changes its Advantages, or reads its TP Cost, `isFavoredTechnique`. Slots: `favoredTechnique.strike`, `.wound`,
  `.chargeCategory`... "Select an Advantage ... apply it to your Favored Technique" on any Trait: `choose: favoredAdvantage`.
- **An Advantage only an effect gives access to:** `access: effect` in its file (`traits/signature/advantages/`), and
  `allow advantage.access.<id>;` on what gives it.
- **"Create a Signature Technique ... until the end of your turn":** the verb `turnTechnique()`; for the Combat Encounter,
  `encounterTechnique()`.
- **A free Maneuver of an effect that does one thing alone** gives its use back by itself when what it hands over is not taken - its verb
  must return `UNSPENT` then. One that costs something or does more: `handsOver: true` gives its use back all the
  same - not its Ki nor its Actions.
- **The Surging State entered "ignoring its second effect":** `enterSurgingSpared(actor, enter)` (chat.mjs), not `surgingSpare` after it.

- **An Evolved Stage's own** (the Evolved Stages menu's, 2026-12-23):
  - `tier: Equal to Original Form or 4+ (whichever is higher)` is read as written. `aspectsAcclimated:` with its Original Form Mastered, `aspectsAcclimatedFully:` Fully Mastered - on top of the first.
  - **Its Attribute Modifier Bonuses raised by a Trait or an Option of it:** `bonusesAdd: AG/TE 1(T)`, `... if original mastered`, `... per power max 3` - not a script's `agility.mod`, so that its row, High Speed and
    Weakening read them. `bonusesFromOriginal: 1(T)` where its Original Form has a bonus and it has none. On a Form of a Line with Stages: `stagedBonus:`, `stagedAspects:`, `stagedStress: 4, 2, 1` and `stagedTier:` by Stage.
  - `choicePerOriginal: God Maneuver`: one chosen for each Fully Mastered Form it may go on, written in its scripts as `$originalChoice` (Power of a God). `$tierReq`: its Tier of Power Requirement.
  - "While in the Original Form for this Evolved Stage" - the Form it would be applied on top of, the one they are in: `inOriginalOf("$self")`. "If you were in the Original Form before entering it": `requires fromOriginal; noteWhileIn();`, read as `$row.noted` until it is left.
  - "considered to be X for all of your effects": `countsAs: <id>`. "Cannot be used in conjunction with X": `notBeside: <id>`, `name:<word>` or `any` - said. Over a Pinnacle Stage past the limit: `overPinnacle: true`.
- **The if of a header** (`grantsAspectTo`, `bonusesAdd`, `ignoresAspect`, `ignoresState`): `mastered`, `fully mastered`, `original mastered`, `original fully mastered`, `has <Aspect>`, or anything the language asks. An Option's
  file may carry `grantsAspectTo` and `bonusesAdd` too.
- **"Ignore the 2nd effect of the X State", "the effects of the X Combat Condition":** `ignoresState: surging 2, superior 2`, `ignoresCondition: impaired` - that State's or Condition's own script must ask (`ignoresState("surging", 2)`).
- **A Grade that asks a base Tier of Power:** `gradeBaseTier: 2 5` (the 2nd, 5+) - said, never refused. **Superior as Raging for the Raging Aspect:** `superiorAsRaging: true`, or `if <condition>`.
  **The Apparel Bonus of your Plating 1(T) higher:** `platingBonusPerTier: 1`. **An Option chosen for good on a Trait:** `optionEffect: 5` on it (which effect asks), `optionOf: <trait id>` in each Option's file.
- **"Increase Z by 1 for the effects of X":** `raisesZBy: <awakening id> 1`. **The base Tier of Power itself:** `baseTierPlus: 1`, and `kiCostTierLess: 1` for what Ki Point Costs are counted at.
- **A Clash another opened, lost - "you may ... to win that Clash instead":** `[triggered/clash-lost, ..., chosen]`, `requires clashWith("cognitive", "corporeal")` (or `"might"`), its price, `clash.winInstead = true;`.
- **What a declaration puts on its attack:** `attack.damageAttributeAgain += 1`, `attack.hits = true`, `attack.lethal = true` (never reduced), `attack.damageAttribute.agility = true`, `attack.advantage.charging-assault = true`.
  Any time another Attribute may be the Damage Attribute: `allow damageAttribute.may.personality`, its Wound with it `damageAttribute.mayWound.personality`.
- **A stack lost only once the attack is over:** `oweStacks(superpower, 1)` - and what else spends them asks `stacksFree("superpower", 1)`, that one spent already. **A mark of one Attacking Maneuver of yours:** `attackMark: true` in its file (`counterMark: true` for one of a Counter Maneuver of yours).
- **What answers a Critical or a Botch Result:** `critical-scored`, `botch-scored` (`woundRolled`, `strikeOrWound`, `dodgeRolled` ask which roll). The Moments `critical` and `botch` only change the roll itself (`roll.total`) - a stack or
  a Maneuver there is never given. **A Resource's own stacks, without what counts as it:** `<resource>.own`. **The Transformation left once the attack is over:** `leaveAfterAttack();`.
- **For a stack of a Resource** (Formation's Love): `stackCharges.love = 3` answering a declaration, up to 3 Energy Charges; `strike.rerollFor.love += 1`, `dodge.rerollFor.love += 1`, that roll again; `calledShot.forStack.love += 1`, the
  Called Shot without its Action; `exploit.undoneFor.love += 1`, an Exploit at you never triggered. Each once a Round.
- **Given Ki through an Empower:** the Moment `empowered` (`given`, `actionsSpent`, `givenByMinion`); `markGiver(<mark>, amount)` on who gave them; `allyEmpowers(2)`, an Ally's Empower at you.
- **A mark whose stacks are an amount** (a Tier, a quarter of a Modifier): `stacksAnAmount: true` in its file, or its clock takes one off and leaves the rest for good. `clashForStacks(<mark>, start, morale, amount)`.
- **"No larger than the Attribute Modifier Bonus of this Transformation":** `$amb`. A Maneuver's own script knows none of `$M`, `$amb`: write what reads them in the Trait, answering `using("<maneuver>")`.
- **A Battle Uniform the same as another's:** `battleUniform: as formation`; a Trait that changes it, `battleUniformGrade: 5`, `battleUniformAdds: <quality>`. **Long Transformation taken on for stacks:** `longForStacks: love`.
- **"Can be spent as if they were 2 stacks of X":** `overwhelm.paidWith.overmaximum += 2;` - what spends X then asks `stacksFree("overwhelm", 2)`, never `overwhelm.stacks >= 2`, and in code goes through
  `spendStacks` / `stacksTaken`. **"Instead of a stack of X, you may gain a stack of Y through the 3rd effect of Z":** `[triggered/instead-of-stack, 1/round]`, `requires insteadOf("z", 3) && roomFor("y");`.
- **A group's Trait that goes by the one another Trait gave** ("must have the name of the Evolution Trait you selected ... in brackets"): `goesWith: <giving Trait> <Trait given>` on each; chosen by itself.
  **Another Transformation's group:** `bringsGroup: <transformation id> <group>` on the Trait that says so, as `bringsTrait` for one.
- **"Loses the [Automatic] Keyword and gains the [Triggered]", by Mastery:** both blocks written in the Trait, each asking `flagged("mark.<name>")` - the Mastery Trait's `allow mark.<name>;` (Shining Evolution).
- **Hit, so much Soak Value for that attack:** `soakValue.whileHit`, as `damageReduction.whileHit`; an `[automatic/being-hit]` block may take Ki Points. **The Damage Attribute halved:** `attack.damageAttributeHalved = true`.
  **"Apply the reduction from the effects of Draining":** `drainingNow()`. **A roll "considered a Legend Realized" for Ki Points alone:** `legendForKi()`.
- **Against one suffering from a Condition:** `combatRolls.vsSuffering.<id>`, `wound.vsSuffering.<id>`; your Enemy (Burning Hatred), `strike.vsEnemy`; `attackerSuffers`, `struckSuffers`, `knockedSuffers`, `targetsAllSuffer`, `opponentSuffers` ask it. How many Super Stacks: `superStackCount`.
- **"Apply your Tier of Power Extra Dice an additional time":** `dice.extra.times += 1` - one at most between everything that adds to it (the Tier of Power Limit). "Ignoring the Tier of Power Limit": `dice.extra.timesOver`.
- **The Extra Dice again against them** (Demon God's Branded): `dice.extra.timesVs.<id> += 1`, on every Combat Roll. One of an attack's targets suffering from it: `targetsAnySuffer("<id>")`. **A Condition your Opponents' effects cannot take
  off:** `allow conditionKept.<id>`. **"If they already had it, they gain Y instead":** `clashForEither(<id>, <y>, start, near, cognitive)` - `near`, not at Long Range, `clashForCondition`'s too.
- **"Increase the [x/Encounter] by M":** `[triggered/start-of-turn, 1 + $M/encounter]`. **The Natural Result of an attack's Strike and Wound:** `attack.natural += 1`, answering its declaration. **An Energy Charge on a Critical Result:**
  `[triggered/critical-scored]`, `requires strikeOrWound; attack.energyCharges += 1;` - one an attack. **A State with its 2nd effect ignored:** `enterStateSpared(surging, 1, start-of-next-turn)`.
- **Each stack of a Resource gained:** `[triggered/stacks-gained/damacharge]`, how many as `gained`. **The Steadfast Check an effect had you make, passed:** `[triggered/steadfast-made/life]` - what `steadfastEnter` named.
  **Life Points for as many stacks:** `lifeForStacks(evilpoints, 3)`, up to 3(bT), asked; `all`, by itself. **A State held while in it, for a price each Combat Round:** `enterStateWhileIn(raging)`, then `upkeepWhileIn(raging, evilpoints, 3 * 1(bT))`
  in an `[automatic/start-of-round, effect 6]` block. Blocks of one effect share its limit - those that write one: a block with none, carrying the effect on, takes none of its uses.
- **Added to the Clashes one effect opens:** its verb says `through-<name>`, and what adds to them is `clash.through.<name> += 1(T)`. **Copied Techniques:** `wound.copied`, `usingCopied`. **An Energy Charge a Trait's window put on the attack:**
  `chargedThrough("quick-to-master")`. **At your Inferior:** `targetsInferior`. **Something else had while possessed:** `givenWithPossession: true` on an Awakening; `grantsRacialOf: possessor`, a Racial Trait of theirs.
- **"Ignore the Nth effect of" the Trait itself:** `ownIgnored: 4 if original fully mastered` for what its text says of another's Keywords; its blocks ask the same (`originalFullyMastered`).
- **A Weapon you design** (the Divine Tool): `grantsWeapon: slashing`, `grantsWeaponDesign: true`, with `grantsWeaponGrade`, `Name` and `Qualities`; `allow weapon.noDesignPenalty`, `wieldsDesign("<trait>")`, `drawDesign(<trait>)` a copy
  in hand. A Quality in effect while something else is: `allow designQuality.<id>`, asked in its file (`flagged`). A Weapon's Critical Target against one suffering from a Condition: `weapon.criticalVs.<id> = 6`.

### Gear, Qualities and Environments
`traits/gear/`, `traits/crafting/` (Apparel and Weapon Qualities), `traits/qualities/` (Environmental Qualities) and
`traits/battlefields/`. Each folder's README gives its fields.
