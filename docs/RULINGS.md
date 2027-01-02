# Rulings

How the project owners read rules that the rulebook leaves open, and the conventions the system follows. **Check this
before asking or deciding on your own.** Add a new ruling here when an owner gives one, with its date. Each entry says
the rule and how it is applied in the code.

## Numbers

- **Rounding is down** unless the text says "rounded up". Use `floor` everywhere else; `ceil` only for "rounded up".
- **"1/2 of G(T)" halves the whole amount**, G × T: `ceil($G * 1(T) / 2)`, never `ceil($G / 2) * 1(T)`. Read the
  wording, though: "x(T), where x is 1/2 of Y" halves Y first.
- **Every value is 0 at the least** (the owner's, 2026-12-26), unless something says otherwise: Undying and Survivor say in so many words that your
  Life Points may go under 0. A Dice Score, an Attribute Score, a Soak Value, a Stress Test Requirement: Autonomous Ultra Instinct's 12, less 14 beside
  Full Power, is 0 and takes nothing off the others. A penalty, or a size step down, is no value of its own and stays negative.
- **Doublings stack.** Two *different* effects that each double the same value multiply (×4). Build them as a
  multiplier per source, not a boolean.
- **Halvings too** (the owner's, 2026-12-27): two different effects that each halve the same thing leave a quarter - Collision Damage by Rubbery Body
  and Tough Warrior, the Draining Aspect by Dead (3) and High Power (1). A Slot that counts them (`collision.halved += 1`), never a flag.
- **"Set the Natural Result to 10" is 10** (the owner's, 2026-12-27): nothing moves it, Impaired included, unless the effect says that bonuses and penalties come
  after (Power of the Z-Warrior (2)).
- **"Spend x(T) Ki Points" in an effect is no Ki Point Cost** (the owner's, 2026-12-27, of Like the Dead): that is a Maneuver's. So it is counted at the Tier of Power as it is, a
  Transformation's with it, and nothing that lowers a Ki Point Cost lowers it. *My reading:* on an attack it is paid on top of the Cost, past its Minimum, and still
  paid where the Cost is not (Last Resort) - `kiSpent`, apart from `kiSurcharge`, which is "increase the Ki Point Cost" (Giga Flare).
  All-Out Power (6)'s too, "you may spend 4(bT) Ki Points to use the Power Up Maneuver" (the owner's, 2027-01-01). *My reading:* All-Out Acclimation (3) still lowers it - it names "the amount of
  Ki Points you spend through the 6th effect of All-Out Power".
- **Effect Priority** (the site's text, given by the owner 2026-12-27): "An effect with a higher priority will supersede an effect with a lower priority and thus remain dominant. In
  ascending order of priority, there are: Base values, Aspects, States, Transformation Traits of a Core Transformation, Transformation Traits, Racial Traits, Talents,
  Combat Conditions, Unique Abilities." And: "Multiple effects might occur simultaneously that have set minimums. In this case, always use the minimum set by the effect with the
  highest priority." interpreter.mjs `PRIORITY`, `highest`, `joinSlots`. Its example is King's Stature: Enormous, whatever Size a Stage of Metamorphosis chose. "Core Transformation" is an old term, to be ignored (the owner's): every
  Transformation Trait is on the same rung.
- **Double Dip goes by name, not by effect.**
  - The same Trait, Talent, Quality, Advantage or Disadvantage counts once per character.
  - Two differently named things that both give +2(T) give +4(T).
  - The same Quality on two pieces of gear counts once. A piece's own stats (its Life Points, Hardness, Break Value)
    stay per piece.
- **Skill Bonus** = floor(governing Attribute **Score** / 2) + 2 per Rank + Size step, then effects. Raising the Skill
  Check or the Skill Bonus is the same to the player, so hovers show one sum.
- **The Attribute Score and Skill Rank caps go by the Base Tier of Power** (the second contributor's owner, 2026-11-29). The
  current Tier's changes (Breakthrough, a Transformation) never touch them. A Progression row keeps the cap of the Base Tier at the
  Level it was earned at; the sheet's "Score cap" and "Rank cap" are the Base Tier's now.
- **Sphere AoE radius in Squares:** Minor 1, Standard 3, Large 4, Huge 5, Destructive 6 (`guidance.mjs SPHERE_RADIUS`).

## Keywords

- **[Passive]** applies by itself.
- **[Triggered]** means the player chooses. Build it as a button or a tick in a window. Never apply it automatically,
  and spend its use only when it is used. This is the most common mistake to avoid.
- **[Automatic]** applies by itself at its Moment.
- **[Permanent]** is a Passive that persists outside its Transformation, for example "This is a Super Saiyan (1)"
  (loses Power High, gains Natural). With **[Permanent, Option]**, what persists is *the Option chosen*. The Option's own
  [Passive] effects still work only inside the Transformation.
- **[Constant]** (Transformation Traits only) is a [Triggered] effect that is also offered while you are *outside* the
  Transformation (header `constant: N`).
- **[Acclimated]** (Evolved Stages) applies only while the Original Form is Mastered (or Fully Mastered, if the effect
  says so).
- **Outside a Transformation you don't have its Traits.** Their effects don't apply, and you don't count as having the
  Trait. The exceptions are [Permanent] and [Constant] effects, the Legendary Trait (while the Form *is* Legendary) and
  Awakenings, which always apply.
- **Triggered/Defeated** effects are rare and limited to one per Encounter. A plain "would reduce your Life Points to 0"
  without the /Defeated keyword uses the `lethal-damage` Moment, outside that limit.
- **[Triggered/Threshold] and [Triggered/Defeated] are the character's own** (the owner, 2026-12-03): they answer only being
  knocked through a Threshold yourself, or being Defeated yourself. Another character's Threshold or Defeat is answered by plain
  [Triggered] effects whose text says so (the Taunt Talents, Pure Progress), through their own Moments (`knock-through`,
  `ally-knocked`, `ally-defeated`...). The Threshold and Defeated cards offer nothing of anyone else's (chat.mjs `ownMomentOnly`).

## Out of sequence and chat cards

- **One Out-of-Sequence Maneuver per trigger.** Chains are fine, because each link is its own trigger. An effect that
  grants an Out-of-Sequence Maneuver is never Automatic: it carries the `outOfSequence` block keyword and is chosen as it
  happens.
- **Out-of-Sequence Maneuvers from the sheet:** the Maneuvers tab's **Manage** has a toggle and an Actions box. Never add a
  per-Maneuver "OOS" button.
- **Out of Sequence and As Instant are never on together** (the owner's, 2026-12-21): the one turned on - by hand or by an effect - turns
  the other off, the last wins. While one is on, the Maneuvers tab's lists turn soft yellow (As Instant) or soft blue (Out of Sequence), the
  mode's word by the title.
- **Marvelous Magic** (Warlock's (4), the owner's, 2026-12-21): a button at the right of the Unique Abilities tab's TP row, the Warlock's alone.
  On, every Magical Unique Ability that is a Standard Maneuver of 1 Action sits in a soft yellow box and is made as an Instant; one used, it
  goes off till the next Combat Round (1/Round). It replaces the Instant button each of them had. Never on with Out of Sequence or As
  Instant - the last turned on wins.
- **No Instant buttons for As Instant** (the owner's, 2026-12-21): with As Instant on (the lists yellow), a row's name makes it an Instant
  Maneuver - on the Maneuvers and Unique Abilities tabs alike; no Instant button beside it, as Marvelous Magic's rows.
- **Maneuvers as Instants from the sheet** (the owner, 2026-11-28): Manage's **As Instant**, beside Out of Sequence - a toggle and
  how many Actions it takes off the Action Cost. On, every Standard Maneuver and Unique Ability (a Unique Ability is a Maneuver) has an
  Instant button; it stays on till turned off. An effect turns it on with its own number - Wild Round's 0 ("you must still pay the
  Action Cost") - and off when it ends (`instantModeOn` / `instantModeOff`). Prefer it to a new per-Maneuver Instant button.
- **No extra chat cards.** Offers go on the card that already exists (turn, Round, attack, Transformation). Use the
  `oosOffers` rows or its **Apply effects** button.
- **Entering a Transformation:** its card is the Transform Moment's card.
  - **Apply effects** there lists every Triggered/Transform effect, Burst Limits included. What the player ticks applies
    right then.
  - An effect that hands over Maneuvers out of sequence ("use X, Y or Z") puts one button per Maneuver on that card, using
    `offerOneOf`. Taking one hides the others.
  - What the effect gives (Life, Ki, a State) is given when it is activated, not when the Maneuver is used.
  - **A Transformation Maneuver granted for one thing only lists only that** (the user's, 2026-12-12: "hacelo generico"): its window
    shows what the effect names and nothing else - Specialized Transformation (3) its Transformation or Line, none with Long
    Transformation, one that would leave what you just entered said ("in conjunction with", the table may let it); Deep Red (6) Kaioken
    at its 6th Grade; Scalding Assault (1) and That Actually Hurt (5) their own; Concentrated Power of the Great Ape (5) Wrathful;
    True Power of the Saiyan Race (4) and Fake Moon (a button each for those on the scene) the Super Saiyan Form / Blutz Wave
    Aspect; Enhanced Fusion (4) an Enhancement, never Transcended. No other Maneuver at its foot, nothing by name.
  - **Deep Red (5)** (the user's, 2026-12-12: "es solo transformation maneuver con kaioken pero elegis cualquier grado menos el
    sexto"): ending your turn in the 6th Grade, a button on your latest card (`gradeBelow:6`). Never clicked, the table's - it says "must".
  - **Power of the Bottle (1), Mad Dog Attack (1)** ("instead of entering the Drunk State" / the Feral State): asked as the State would
    be entered by an effect (a Sake Bottle's Drink for the first), a window of two - the State, or the Transformation Maneuver into their
    Transformation. The Transformation window closed, the State is entered as it would have been (our reading). A State ticked by hand
    on the sheet is no effect: nothing asked.
- **Cards roll themselves.** A Check against a known Difficulty is rolled on the card and settles itself. Keep the text
  short: no "Made it / Failed it" buttons, and re-judge it if a reroll changes it.
- **Who sees numbers:** stats that could be worked backwards (Max Life, Soak, Damage Reduction, Might, totals) are shown
  only to that character's Observers and the GM (`maySeeRolls`). An attack's Damage is shown only to the target's
  Observers.
- **Secrets stay with the ARC (GM).** An effect that makes you "aware" of another character's hidden info (Alignment,
  Power Level...) reveals nothing on the card. The GM tells the player or keeps it back.

## How a Trait's text shows on the sheet (the owner's, 2026-11-27)

- **As dbu-rpg.com prints it:** the chat's palette and font; the Trait's name and each effect's number and keywords bold in the
  site's yellow. The name on the folded row is yellow too.
- **Uses left replace the limit's number** in the keywords ("[Triggered, 0/Encounter]"): yellow while all are left, orange once
  some are spent, red at none.
- **"Triggered" reads "Automatic"** (blue, as is its button) while the effect's Triggered/Automatic button is set Automatic.
- **A [Triggered/Start of Turn, 1/Encounter] effect has no Triggered/Automatic button** (the owner, 2026-11-28): it is ticked on the
  turn's card, never Automatic - the block's `chosen`. Its one use is a moment worth choosing: what it makes lasts the whole Encounter
  (Inherited Creativity, Heart of Courage), its State is temporary (Battle Tension, Divine Class, Sparking Limit Break, Violent Mental
  State), or the Action is better saved (Lightning Initiative, Masterful Dodge, Long-Awaited Perfection). Master of Magic (3) and
  Masterful Strike (2) too. Kept Automatic-able: Genetic Focus: Saiyan's (the owner: it is fine as it is).
- **Each amount's value for this character follows it in brackets** - the owner's spreadsheet convention: "1(T) [3]", "Z(bT) [6]",
  "1/2 of your Max Capacity [48]". Rounded down unless the text says up. Shown by default; Settings can hide them.
- The row's buttons are all one height (18px), the row centred on one line.
- **Nothing is asked as a Trait or Talent is gained** (the owner, 2026-12-03): no window for its Options or choices, a race's own
  Traits included. They are chosen by hand on the Item's sheet (its pencil; Set Racial Options still asks a race's in one window),
  and until then the sheet marks it - soft amber, never in the way: the row says what is missing, the effect waiting is framed when
  opened, the list's heading counts them, the Item's Options tab says "Pick one" (racial.mjs `pendingOf`). Meanwhile each block of its
  effects that names the choice is left out whole (never a `requires` alone), the rest working (`unansweredOwn`); an Option effect
  does nothing till an Option is chosen. What a Trait gives by choice the same - a Racial Trait (Super Majin's), an Other Trait, a Factor
  Trait (the owner, 2026-12-22); tests/transformations.mjs gains every Transformation and fails if one opens a window. Still asked as gained, having nowhere on a sheet to be set: Lingering Power's Past Life, Personified
  Dragon Ball's Dragon Ball, Dynamic Hype's two extra Options. Were-Beast's Normal Trait, Majin Style's Default Costume (with Apparel
  already on the Gear tab; with none, a new one is made) and Psychic's other Unique Ability (with Telekinesis already had) are on their
  Options tabs too (the owner, 2026-12-22: "sacalas"). *My reading:* a race Trait exchanged for Were-Beast on its row is the Normal Trait by the
  text - kept beside it, marked, nothing to choose (race-traits.mjs `normalSlots`).

## States, Thresholds, Critical

- **States** are only Mindful, Raging, Superior, Surging and Undying. Everything else (Dead, Determined, Drunk, Feral,
  Entrusted, Spectator, God Ki...) is a **Special State**, entered only through an effect (header `specialState: true`).
- **State levels stack.** Entering a State you are already in raises it a level for that effect's duration; each ending
  lowers it again. Use `enterState` or `raiseState`, never `setState(..., 1)` plus a clock.
- **A State had "until you leave this Transformation"** (the God Ki and Innate State Aspects, Enraged's Explosive Fury (1)) is left with it (2026-12-22): Revert, a
  failed Stress Test, another taking its place, its row unticked. Had through two, it stays while one is in use.
- **Health Thresholds are lines you fall through.** "Below Injured" means Injured or Critical (`belowThreshold("injured")`).
  "Above Injured" means Healthy or Bruised.
- **Critical and Botch:**
  - An effect that "sets the Natural Result to 10" sets it, which scores a Critical. Other effects score a Critical
    "regardless", and the die keeps its number.
  - A roll can be Critical and Botch at once.
  - Natural Result raises affect only the Base Die, and never go above 10.

## Absolute Attacks (the owner's text and ruling, 2026-12-10)

- The rule as the owner gave it: "if you fail to hit a target (or one of their Weapons) ... you still roll the Wound Roll ... and apply
  1/2 of the Dice Score of that roll to the target's Soak Value and Damage Reduction ... This does not count as hitting a Character with
  an Attacking Maneuver, or dealing damage to that Character with an Attacking Maneuver, for any of the **attacking Character's
  effects** ... If you knock a Character through a Health Threshold with an Absolute Attack, treat it still as if it was done through
  your Attacking Maneuver. You can't do more than 2 Absolute Attacks during a single Combat Round." (The code had been built on "for
  any effects".)
- **Ruling (B):** for everyone but its maker - the one it reached, their Allies, anyone else - an Absolute miss **is a hit and Damage
  from an Attacking Maneuver**: their "when hit" and "when you take Damage" effects answer it (chat.mjs applyAttackDamage `struck`).
  Only its maker's own effects read it as no hit and no Damage (`landed`). Knocking through a Health Threshold with it counts as done
  through the attack, for its maker too (Bonus Momentum, Poisoned, Staggering...).
- **Before its Wound** (chat.mjs `absoluteReach`, `reachedBy`): the one it missed is among those hit in Apply effects - their being-hit
  effects, Block, Barrier, Divine Muscle, Tides of Time, an Ally's Intervene - and the Wound waits on them as on anyone hit. Their Re-do
  is only what takes the Absolute off them (Perfect Defense, Law-Defying Battle): a Dodge again is won already. Its half is worked out
  with what they answered (`absoluteOutcome`): a Block's Shield takes it instead, a Barrier's Dice Score comes off, Divine Muscle's Soak
  counts - half again, as the Direct Hit it is treated as. Instant Transmission: Saviour is left out for them (evading still takes half).
- **What comes with being hit counts on its half** (the owner, 2026-12-11: "si cuentan"): "the target's Soak Value and Damage Reduction"
  takes their own Soak and Damage Reduction bonuses for being hit - Iron Guard, King's Stature, Tough Warrior, Artificial Warrior, Tai Chi,
  Greed, Refined Combat, Battle Born, Evil Points and the rest of a hit's target-side parts. Not a defence option's (they Dodged) nor the
  attacker's (Piercing, Bludgeoning); no Damage Category on it. Their being-hit answers (Superior's more Damage) and a hit's Damage steps
  (Hyper Resilience, Undying Determination, Incorporeal...) count on it too.
- **Their being-hit buttons** before its Wound (Petrification Plating, Full Metal Body, Brute, Tremendous Lord, Giant Gene (5), and their
  Allies' Genetic Focus: Yardrat (4), Power of the Weak (6)) are offered to one an Absolute missed - from "si cuentan". Power of the Weak
  (5) is its maker's Ally's and needs a landed hit. Full Metal Body's is Damage Reduction (the site's text, 2026-12-23): off the half. Hit for no Damage by it, their Feline Build / Violent Rebuke / Sinister are offered.
- **One list for what comes with being hit** (the owner, 2026-12-11): chat.mjs `beingHitParts` (and `beingHitAsked` for Battle Born / Evil
  Points) is read by a hit's Damage, an Absolute miss's half and both windows' previews. A new Soak or Damage Reduction bonus for being hit
  goes there and nowhere else; attack-window.mjs fails if a second copy of the sum appears.
- **Taken off** (Perfect Defense (2), Law-Defying Battle (4): `absolute: false`): nothing of it reaches them, and a Strike made again
  does not undo that; taken off everyone it reached and no one hit, no Wound Roll is owed.
- **A Re-do Wound or Bruising Wound** works its half out again against what it met on the Wound (`settleWoundAgain`), what they answered
  standing.

## Shapeshift (the owner's, 2026-12-11)

- **Its window** (chat.mjs `chooseShape`, `shapeWindowHtml`): Change Size - the current Size, then chips (any but Colossal, once); Exchange
  for Bestial Traits - up to three rows "Body-Category Secondary Racial Trait -> Bestial Trait", in the Majin picker's chips; one Action
  an effect, counted in the window (Quick Shift: 1 Action, up to 3 effects; a Reshape at the Actions it was used with). Its Option or
  choice where a Bestial Trait asks one (Bestial Build, Fangs, Elemental Adaptation, Weather Resilient).
- **The exchange is real**: the Racial Trait stops applying (aside.mjs) and the Bestial Trait is given (`grantedBy` the Shapeshift, with
  what it gives - Claws' Weapon) while the shape holds; ended any way, the Bestial Trait is taken off and the Racial Trait applies again.
  The Bestial Limit is asked as for any Bestial Trait gained.
- **Not offered**: a Bestial Trait the character already has, or one taken in another row; the Pseudo-Bestial Traits (Alternate
  Upbringing's alone); a Racial Trait whose text bars it - `noShapeshiftSwap` (Majin Mass-Shift: "You cannot swap this Racial Trait out
  through its effects"), shown and shut.
- **Vehicle Shift / Weapon Shift**: "Become: Effects / A Vehicle / A Weapon" only with those Advancements, at 2+ Actions.
- **Specific Form** keeps its Size and 0~2 Bestial Traits (asked as it is applied, kept as "size|bestial,bestial"); the window fills them
  in and holds to them, the Racial Traits they take the place of the player's. Vampire's is written (`uniqueRestrictionChoices`: Small,
  Winged Beast). *My reading:* already that Size, it is met and costs no effect (Shapeshift's Size is "any other Size Category").

## Characters and sides

- **Allies are the Settings tab's Allies list**, and the relation is mutual. Token disposition never matters.
  - Use `areOpponents(a, b)` for "Opponent", never `!areAllies`. A Minion is on its Master's side.
- **The race gives its Racial Traits (the owner's, 2026-11-27; until then they were added by hand).** Choosing a race (and Subrace) puts
  all its Primary, Secondary and Subrace Traits on the character. A race that says how many Secondary Traits are chosen
  (`secondaryChoices` in its JSON - the Majins' 4) has them picked on the Progression tab. A Minion (not a Duplicate, not of a Minion Race)
  has its Primary Traits and picks two of its Secondary and Subrace Traits there; a Minion Race's keeps all. Changing the race replaces
  every Racial and Factor Trait. A race Trait is exchanged for a Factor Trait from its row - a Secondary for a Secondary Factor Trait, a
  Primary only for one that names it - and restored the same way; Factor Traits not the character's are dimmed with why, never refused.
  Add Racial Trait is hidden, back with Settings' Debug "Show Add Racial Trait". Characters made before had their Racial and Factor Traits
  taken off once, given their race's again as their sheet was next opened; their exchanges and picks were made again by hand.
  "Regain access to the Racial Trait that you replaced with the Factor Trait" (Greater Mutation (3), Mastered Reincarnated (1)): while
  the Awakening is had, the race Trait comes back beside the Factor Trait, which stays; put by again if the Awakening is (my reading).
  A race's Traits ask their Options and choices in one window, Last and Next between them, Done on the last (the owner's, 2026-11-27);
  closed early, every Trait is still given, what was not answered empty, and Set Racial Options (Racial Grants) asks only those -
  gone once all are answered, there or by the pencil (the owner's). A Trait's questions share one page; a choice of "a Skill you have
  2+ Skill Ranks in" (Functional Purpose's) may be None - applied to no Skill - never refused for having none (the owner's). Enhanced Organism chosen: no
  Functional Purpose; which Alternate Upbringing Factor Trait takes its place is asked (the owner's).
- **A token is as big as its Size (the owner's, 2026-12-01).** A character's, Minion's, Adversary's or Fusion's token takes the Squares
  of the Size page - one from Nano to Large, 2x2 Enormous, 4x4 Gigantic, 7x7 Colossal - and follows its Size as it changes, grown and
  shrunk about its centre (`module/token-size.mjs`). The Squares are the rule: a token sized by hand is put back on the actor's next
  change. Tiny and Nano stay one Square, not drawn smaller (the owner's). Ki Avatar's Gigantic counts for the Squares (my reading:
  "for all rules detailed on the Size page").
- **Requirements are warned about, never refused.** This covers Race, Tier of Power, Prerequisites, Quality slots, the
  Awakening Limit and Mastery caps.

## A Clash's Skill, chosen on its card (the owner's, 2026-12-11)

- Where a Clash names two Skills for either side - the defender's "Stealth/Concealment", the challenger's "Perception/Clairvoyance"
  (Enhanced Search (5), Find) - the side chooses as it presses its button on the Clash card, not in a window before the card is made
  (chat.mjs postSkillClash `skills` -> `challengerSkills`, the skill Clash's `choose`).

## Areas of Effect and zones (the second contributor's, 2026-12-14)

Read from dbu-rpg.com/attacking/ and /battle-environments/, which the second contributor allowed for this.
- **Sphere:** a square of Squares round its Target Square: 1 Square out at Minor, 3 Standard, 4 Large, 5 Huge, 6 Destructive
  (guidance.mjs `SPHERE_RADIUS`). No size said: Standard.
- **Cone:** 3, 4, 5 or 6 Squares long, Standard to Destructive, 1, 3, 5... wide by distance. **Line:** 1, 3, 5 or 7 wide, to the
  Battlefield's edge, no partial Squares. Neither is built yet: an attack's AoE still marks whom it targets.
- **Larger characters** are in one if any of their Squares is.
- **High Environment:** Minor and Standard reach their own rank alone, Large and Huge 1 away, Destructive 2; Deep Space never from another.
- **A zone stays where it was opened**: the steam does not follow its user.
- **Foundry v13 stays as it was**: the marks on whoever was there (zones.mjs `zonesOpen`).
- **Readings, the assistant's, to confirm:** an AoE centred on a larger character is centred on their middle Square (the page lets them pick
  any of theirs); a zone's height is its opener's as they opened it; Glass from Glassification, its page giving no duration, lasts till
  the Combat Encounter ends, and so does a Profile's Metallic.

## Features on the map (the second contributor's, 2026-12-15)

Read from dbu-rpg.com/battlefields/ (Battle Terrain), which the second contributor allowed for this.
- **One Actor, "Feature", every Feature an unlinked token of it** - so a Combat adds nothing to the Actors list. Its Squares are its
  token's rectangle; another shape is several Features.
- **Made in a Combat, they stay** on the map: the end of the Encounter's card offers the GM to remove them. Never in Initiative.
- **Readings, the assistant's, to confirm:**
  - "Features cannot have a Hardness value of 0" against World Forging's "default Hardness Rank of 0": Rank 0 is warned, not refused,
    and World Forging's window offers 1 first.
  - Glass's +1 Hardness Rank raises its Life Points with it, held at Rank 5. Resilient doubles them after that.
  - Splintering's Minor Sphere "centered on this Feature": one Square out from any of its Squares.
    Its Collision Damage is taken as it is destroyed, not offered: a Feature Quality, not a [Triggered] effect anybody chooses.
  - Feature on Feature of the same Rank: neither is destroyed.
  - Cover from a Feature is gone when an AoE catches that Feature only if "Behind" it set the Cover and its Rank has not been changed by
    hand since. Any other Cover the attacker or the GM turns off on the card (the user's, 2026-12-16: whether an AoE's Target Square
    gets past Cover is theirs to say). Features caught do not count as targets for what counts targets (Concentrated Strike's).
  - Given Glass or Metallic by an effect, a Feature keeps the Life Points it had lost.
  - Features scattered at random by the GM's New Feature (the user's, 2026-12-17; my reading of what "random" draws from): a random
    Hardness Rank is 1 to 4 - not 0 (no Feature has it) nor 5 (Katchin is no stray boulder); a random size is 1 to the width and 1 to
    the height asked; they go only on Squares with no token, inside the scene. Walls and the map's picture are not read - the GM moves
    or deletes one that landed somewhere odd.

## The dbu-rpg.com rules update checklist (the user's authorisation, 2026-12-18)

- **The site read for the checklist's items.** The user authorised reading the changed pages on dbu-rpg.com for Ivo's checklist
  (WORKLOG, 2026-12-17) instead of pasting each text: bestial-traits, super-saiyan, actions-maneuvers, alternate-upbringing, talents,
  special-maneuvers, unique-abilities, thresholds-conditions, golden-oozaru, wrathful, spirit-control, signature,
  fusion-methods-modifiers. Only the changed rule lines were copied.
- **Readings of mine** (to be confirmed by Ivo):
  - "2(Z)" (Spiritual Elite (3)) is 2 x Z, as "(T)" is x Tier.
  - **A Talent is a Trait** (the owner's, 2026-12-22): what a rule says of "your Traits" or "the effects of your Traits" is for Talents too - so the
    Super Saiyan Form Aspect's Line for Specialized Transformation (transformations.mjs `countsInLine`). A Technique's Restricted - Transformation with
    the Super Saiyan Line takes every Transformation with that Aspect too (the owner's, the same day).
  - **No Resources of our own** (the owner's, 2026-12-22): the Resources list shows only what the rules name. What the system only keeps track of
    says `resourceInternal: true` (or names those of its file that are), and is told where it matters - a roll's hover, the row it counts for.
  - **Super Saiyan Blue Evolved** (readings of mine, 2026-12-22, to be confirmed): "in response to being targeted with or hit by" denies an
    Opponent the Triggered effects whose line says so ("If you are hit by...", "When targeted by...") - not those for a defence used (Direct Hit,
    Guard), a Clash lost, Damage taken or a Health Threshold, nor any Counter Maneuver, nor an Ally's for them. Concentrated Blue is not among
    the God Maneuvers "select a God Maneuver" offers. Cancelled, it gives back all it cost. Each stack of Divine Battle Born Radiant God (4)
    doubles counts for Evolved Blue Saiyan (2) too.
  - "Their Ki Point Cost (before any reductions are applied)" (Spiritual Elite (2)) - **confirmed by the owner (2026-12-22)**: everything that makes the cost up or raises
    it, at the character's Tier; nothing that lowers it, a Technique's own Efficiency and Blitz's discount among them. No Ki Wager
    (maneuvers.mjs `unreducedKiCost`).
  - Pinned's "If they win" is the Pinned's win as the defender, now that the inflicter initiates the Might Clash.
  - Possess at someone already possessed: winning the Clash against their Possessing Character takes off the Overtaken Awakening
    that names them, which ends that possession as losing the Awakening always does.
  - Hitting in Duels - **ruled by the owner (2026-12-19)**: the loser chooses Hit or Not hit in their Apply effects window, before the
    Wound Roll (not a button on the card: some on-hit effects penalize). Hit is the default; once chosen it stands; one or the other,
    never both - Not hit turns off every being-hit effect (the Triggered ones, the window's rows and spends, the card's being-hit
    buttons). No Counter Maneuver in that window: the Duel is the loser's Counter Maneuver for this attack. Effects on "damage you
    receive from an Attacking Maneuver" (Prone, Superior; Power of the Homeworld (3)'s "that target you", Gear Shift's Grades) are the
    Damage calculation, not on-hit, and apply either way. **Armored** says "Attacking Maneuvers that hit you": with Not hit it does
    not apply (the owner: "ahi dice explicitamente on hit"). An Automatic being-hit block worded "that hit you" takes
    `requires !hitUncounted;` as Armored's does; a Triggered one waits on Hit by itself.
    As the Damage is dealt (hit-unharmed, hit-not-knocked, hit-below-soak, heavy-hit, opponent-damage), the Moment is told to all: one worded
    "if you are hit" takes the same `requires`; one worded on the Damage, or on taking none, does not (tests/deal-window.mjs checks each).
  - Fake Out's limits are refused at the declaration and at the second Energy Charge, as a Frozen Turn's Ki Wager is.
- **Obscured** (the owner, 2026-12-18): the site's new text gives no amount - **2(bT)**, as before. My readings: at one in it, the
  attacker's own base Tier; once only where the attacker is in it too ("or").
- **Minion No More's Stand Out Traits** (Ivo's Claude, the owner's link, 2026-12-18) - readings to confirm:
  - Stand Out Tuffle (4)'s undefined "x" is the Spite stacks, as Need for Revenge (1) defines "x" for the Tuffle Racial Traits.
  - "If you hit ... apply an Energy Charge" (Assault Robot) is offered as the attack is declared, as Limitless (5)'s is.
  - Stand Out Saibaman (5)'s "before calculating Damage from an Opponent's Attacking Maneuver" is when the attack connects on you
    (`being-hit`), once an Encounter shared with its "before using an Attacking Maneuver".
  - Stand Out Tuffle (2)'s adjacent Opponent is one in your Melee Range (`opponentInMelee`); its (5) Clash is posted, the swap on a win
    pressed on the card by the player.
  - Stand Out Arlian (4)'s Large Sphere is 3 Squares between, as every Large Sphere around you is.
  - More than a Minion (2)'s two Attributes are different ones, and its two Skills too.
  - Left to the table: Friend Robot (paying an Ally's Ki Point Cost). Pack Animal's Teamwork Talent is chosen on Stand Out Animal's
    pencil - an Option may now carry `grantsTalentChoiceFrom` (the owner, 2026-12-18).

## The second dbu-rpg.com rules update (Ivo's Claude's readings, 2026-12-23)

The owner's list, the texts from the site. Not confirmed one by one:

- **Need for Revenge (1)**, "an Ally ... is Defeated for the first time in a Combat Encounter": each Ally's own first time, not one stack for them all; "knocked through a Health
  Threshold for the first time": each Health Threshold's, as every [Triggered/Threshold] already is.
- **Companion and Researcher**: tied with another Attribute still counts as the highest (the owner's); tied with each other, neither applies ("is higher than").
- **The Saibamen's Techniques** cost the Ki the rules make of them, 11(T) each, not the 13(T) and 9(T) listed - the owner's ruling on the first list's Bomb.
- **Mecha Mimicry**, moved to the site's Homebrew Zone: not taken out - listed as "(Homebrew)", allowed or not the table's.
- **Explosive Fury (5)**, "leave the Raging State": all of it, even what another Transformation still in use gives (Furious Form's Innate State) - as written.
- **The Torch**, "if the Light Level is lower than 1": asked on the Level everything else leaves; a second Torch raises it again only if it is still lower than 1.

## A Maneuver's Options (the owner's, 2026-12-19)

- A Maneuver that asks a choice once and keeps it (Tail Attack, God Strike, God Finisher) has an Options tab, as a Trait's; one not made
  waits in amber, on its row and over the Maneuvers tab whatever the filter (maneuver-options.mjs). The first use still asks it.
- **God Finisher**: "Elegir entre las que ya tengo o crear una nueva" - one of your Signature Techniques that fits (50 TP or less,
  Required State (God Ki)), or a new one. *My reading:* the one it stops using is a Signature Technique as any again, its TP charged.

## Optional Rules (the owner's, 2026-12-20)

From the page the owner gave (dbu-rpg.com/minor-optional-rules/), gone through one by one with them (module/optional-rules.mjs).

- **Where:** the Settings tab has a selector at its top, as the Transformations tab's sections: Settings | Optional Rules. The Optional
  Rules view has a collapsible list per group of rules - the Minor Optional Rules first; more pages come later, each its own list.
- **Turning them on:** the list's title has an Add button opening a window in the Skill Improvement window's shape, a toggle a rule:
  selected = in play. **The world's, for every character; only the ARC (GM) changes it; players open the same window and select nothing.**
- **Left out (easy enough by hand):** Style Change Rules, Full Power Mastery, Ping Pong Rules, United Transformation Rules (the
  Out-of-Sequence already there covers it).
- **Profile Buyout:** a button in the list opens a Skill-Improvement-style window of Profiles by Foundation, bought at 2 TP each; the
  Multi-Foundation ones fixed; a Foundation whose Score 3 is not met can still be bought (warned) - just not used. +10 Total TP; what is
  bought comes off TP Left. The Basic Attack offers the Multi-Foundation, the bought and the effect-given ones; Signature Techniques
  unchanged.
- **Off-Guard:** a toggle in the attack Declaration window's right-hand Options, outside a Combat Encounter only. Ticked: each target gets
  a Clash (Impulsive/Corporeal) card against the attacker, as Fake Out's; the attacker winning = Guard Down against that attack, its
  Damage doubled, Defeated if it knocks them through Injured or Critical. The 1 Karma Point overrule is not built: Karmic Save covers it.
  *My readings:* the target makes the Clash, so they are its challenger and a tie goes to the attacker (the Defender); its Guard Down is
  taken off as the attack's Damage is dealt to them - after a miss it is the table's to take off. "Some ARCs may allow ... outright
  Defeat" is the table's.
- **Stamina:** the Stamina Thresholds as dashed lines on the header's Ki bar, as the Health Thresholds on Life's; no chip by Ki Points.
  On the Combat tab, a row of Worn / Tired / Exhausted / Dire above the Health Threshold table's names, each one's penalties on hover,
  summed into its Penalties cell; the Threshold box has a Stamina Threshold box beside it. Penalties apply by themselves. Burst of Power
  is a Maneuver (every character's, listed while the rule is in play: `optionalRule: stamina` in its file). *My readings:* exactly 1/2
  (and each line) is still the higher Threshold - the text says "below"; the penalties apply in and out of a Combat Encounter alike.
- **Desperation:** a box "LP extra Ki Wager" in the attack window's Options, shown always while the rule is on (the higher base Tier of
  Power is the table's); at most 1/2 of the Capacity Rate; the Life Points do not count against Capacity ("they don't say they do").
- **Overkill:** Damage from one Attacking Maneuver over 1/3 (rounded up) of Max Life Points - the on-Defeated effects' buttons for it do
  not appear, and Automatic ones do not answer. Nothing more on the card.
- **Limit-Breaking Training:** while it is in play, no Stack of Results of Training counts toward the Transformations tab's Lesser Awakening
  count; more than 1(bT) Stacks, a warning of its own. *Confirmed by the owner (2026-12-22):* Results of Training (4)'s "you cannot select a Combat Roll that you
  selected for the last stack" is said on the option and not refused; its Character Perk is at the Power Level its Stack is gained at, and
  goes with that Stack.
- **Greater Enhancement:** gone (the site took it off, 2026-12-23) - the rule, its button and Dedicated Power, taken off whoever had it.
- **Full Power Start** (2026-12-23): a Transformation button for each on the Combat Encounter's card, out of sequence, once. *My readings:* only for whoever has a
  Form or an Enhancement to enter; that it comes before any other effect is the table's, nothing waits for it.
- The Minor Optional Rules are listed in the site's order (alphabetical, 2026-12-23).
- **Factor Restoration:** a Lesser Awakening of its own, in the Transformations list while the rule is on: Body, Any race, 1(bT) stacks,
  Tier of Power 1+, FO +1 MA +1; each stack regains a Secondary Racial Trait exchanged for a Factor Trait and +1 to a chosen Attribute
  (not FO/MA). Its text is the owner's effects in the system's wording (Reclaimed Heritage); each line on one line in the file. Both are
  chosen on Reclaimed Heritage's Options tab, a pair a Stack (the owner's, 2026-12-21 - not a window as it is gained).
  The site's own Lesser Awakening named Reclaimed Heritage is not to be built: it is going to be removed, this rule covering it (the owner's,
  2026-12-22).
- **Earned Scaling:** a button in the list: a row per mastered Transformation with the Scaling Aspect, a button per Higher Scale it could
  have without the rule (1 to 4); none picked = no Higher Scales. The pick is the most it may enter with.
- **Tension:** its four listed effects, by themselves while it is on - nothing more.

## Variant Rules (the owner's, 2026-12-21)

From the page the owner gave (dbu-rpg.com/variant-rules/), gone through one by one with them; a second collapsible list, "Variant Rules",
in the Settings tab's Optional Rules view, with its own Add - the world's, chosen by the GM, as the Minor ones.

- **Awakening Points:** the Transformations tab's "Lesser X of Y · Greater X of Y" become one chip, "Remaining Awakening Points: x" - a
  Lesser Stack 1, a Greater one 2; below 0 never refused, just negative. The points are the Awakening Limit's own Lesser + 2 x Greater (the
  page's table is exactly that: 4, 5, 8, 9, 12, 13, 15), so a Minion's (by its Master's base Tier: 1, 3, 4, 6, 7, 9, 10) and a Fusion's (5, 8,
  11, 12, 15, 18, 22) come from theirs the same way. **Adversaries are not touched at all**; a Duplicate keeps its Master's.
- **Without Limit:** only the mentions of a cap and what stops going past it go - the Attribute Score cap, the Signature Techniques' TP
  Limits, the Awakening Limit (its chips, Remaining Awakening Points, and the "only 1 Super Awakening" warning - part of the Limit).
- **Alternate Life Point Generation:** for everyone. A button beside it in the list opens a table - Level and Life Points Roll, Levels 1-30
  (1 fixed "-": "every Power Level after the first"); a box each, a translucent 12 where nothing is written (the default); a 2d10 dice
  button beside each box writes its roll in the box - nothing in chat. Only the Levels reached count.
- **Big Life Pool** (the site's, 2026-12-23): 40 Life Points more, and 20 a Power Level after the first. *My reading:* with Alternate Life Point Generation too, the
  rolls written count and a Level without one gives 20.

## Character Creation (checked against the owner's link, dbu-rpg.com/character-creation/, 2026-12-22)

- **The Power Level 1 Skill Improvement takes one Skill twice, no more** (the owner's, 2026-09-08): of its 6 Skill Ranks, 5 Skills at the least - never two doubled.
- The rest is the page's: the 30 Levels, 60 / 50 / 20 of Life, Ki and Capacity and 12 / 12 / 4 a Level, 25 TP and then 15. The 20 TP of the first Signature Technique are
  written on it by hand (Free TP).

## Planets, Gravity and Dimensions (the owner's, 2026-12-22)

From the pages the owner gave (dbu-rpg.com/planets/, /gravity/, /dimensions/); module/planets.mjs and module/gravity.mjs.

- **Multiple Stars' 4 first, then Ravaged Environment's half** (Calculation Priority): 20 of Lifeforce is 12.
- **Gravity and Dimensions are views of their own**, beside Planets.
- **Lying Prone already at the end of your turn, you are not knocked Prone again**: no 1/4 of the Life Points a turn.
- **A Null Stage (Divine Acclimation) gives no Gravity Acclimatization.**
- Our reading, not ruled: an Evolved Stage counts as its Form does, the highest Tier of Power Requirement in use is the one taken, for the Gravity Acclimatization and the
  Power Threshold alike; a planet's gravity does not reach Local or Deep Space; an Adversary whose Gravity Acclimatization nobody said is unaffected; the 1/4 is lost
  however one is knocked Prone, not at the end of a turn alone; Energy Gathering takes no more than the planet has left; a month passes on every planet at once;
  Abnormal Gravity's halved die rounds down; an Inhospitable planet is Unbreathable where the Standard Environment is picked.
- The table's: who walks through the Dimensional Crack, whether a tie brings the Dimensional Clash, and every Dimension Rule but "no flying".

## Fission (the owner's, 2026-12-22)

From the page the owner gave (dbu-rpg.com/fission/); module/fission.mjs, traits/other/fission/.

- **A button in Settings: two copies, "(Evil)" and "(Good)" after the name, each with its Fission Trait.** Nothing else of the page by itself.
- **The Fission Traits are anybody's to pick from the Other Traits**, split or not.
- **The Wound Roll is not the Damage**: a Guard halves the Wound Roll, then Soak, Damage Reduction and the rest lower it, and what is left is the Damage. Paragon (3) and
  Renegade (3) change the Damage - whole, never halved by a Guard - and come before what halves or doubles the Damage itself (Calculation Priority; both the owner's).
- Our reading, not ruled: each copy's Alignment is set as its Trait asks (Pure Good, Pure Evil); a copy takes none of the Minions (a Minion has one Master); a Fusion does
  not split. Paragon (3) and Renegade (3) never make Damage where there is none.
- The table's: the 2 Karma Points and the Prerequisites, its Actions or 10 minutes, what each half has less of, the Life-Link, who plays which, Unification - and Paragon (3)
  for whoever takes a hit in another's place (Intervene).

## What the system leaves to the table

- **Things the group says out loud are the table's on purpose.** Examples: who a Compelled character's target is, which
  Squares a cloud covers, where a token is placed. Implement the part that changes numbers; treat the narrated part as
  given; and write "the table's" in the file's comments with the reason.
- **"Typically" rules** (for example, High Environmental Qualities) go in the written rules lists only, never enforced.
- **Rules from the site:** only from a link an owner gives. Never read dbu-rpg.com on your own initiative. Copy the
  text verbatim.

## Transformations

- **A Transcendent Trait waits for its Mastery (the owner's, 2026-12-21).** A Transformation's own Transcendent Trait is not had until the Mastery it adds is reached (its last: the second, past any Difficult ones),
  Transcended or not. One another Transformation gives (`transcendentFor:` - Immensely Wrathful's Wrathful one) is had while that one is
  Transcended, no Mastery asked: its effect says so.
- **Access to a Transformation is added by hand (the owner's, 2026-12-20).** "You gain access to this Alternate Form immediately if
  you master a Legendary Form with the God Ki Aspect" (Divine Acclimation, the Beyond God Line) is not automated: the player adds it
  from the Transformations tab. Do not build an automatic grant on Mastery for this or any like it.
- **Grand Awakenings (2026-11-27, my readings):** a Grand Trigger detected by the system is met by itself (Unkillable Majin's: a
  Healing Surge that leaves you in Bruised, so from Injured or Critical). The Full Awakening Maneuver is a Standard Maneuver (its entry
  gives no Maneuver Type). The Grand Awakening stays active until that Combat Encounter ends.
- **Saiyan Prodigy (2026-11-27, my readings):** Bottomless Battle Born is taken whenever a Battle Born would be lost for being full in
  the Flow State (its "you may" never worth refusing); its bonus counts only in the Flow State. Bottomless Combat Prowess (4) is offered at
  the start of your turn beside Combat Imprinting (1), taken when that gave a stack.

- **Minions and Fusions (2026-11-27, my readings, not yet the owner's):** a Duplicate's Transformations are its Master's as they
  were when it was made, with no Awakening Limit of its own. A new Fusion has every Fused Character's Awakening ticked; the table
  unticks those it does not have, over the Fusion Awakening Limit said and never refused.

- **Lines:** a Stage inherits the Traits of the Stages before it, but not their Attribute bonuses or Aspects.
  - **Their Mastery Traits too, once the higher Stage is Mastered** (Transformation Rules, "Mastery and Stages", the owner's link,
    2026-12-19): "If a Form has higher Stages, those higher Stages will not be able to benefit from the effects of that Transformation's
    Mastery Trait until they are also Mastered" - each still wanting its own Mastery on the lower Stage. (Till 2026-12-19 they were never
    inherited: my own reading, wrong.)
  - **"S" is the Stage in use** (the user's, 2026-11-29): an inherited Trait's S is the highest Stage of its Line in use, not the
    Stage it was written for - Future Super Saiyan's Stand Against Evil gives S(T) = 2(T) in Super Saiyan 2. An Evolved Stage in use
    raises it by 1, however many there are (Evolved Stages, the user's link: a Pinnacle "is still only treated as 1 Stage higher ... for
    calculating S") - so 3 in Super Saiyan 2 with one, 4 at most in Super Saiyan 3; an Evolved Stage's own Traits read its Original
    Form's S so counted.
- **A Triggered/Transform or Automatic/Transform effect answers entering its own Transformation** (2026-12-22), not another entered beside it: Kaioken on Ultra
  Instinct "Sign" gives no 2 Counter Actions again. Entering an Evolved Stage does enter the Form it is on (Controlled Chaos (4) says so of Erratic
  Majin (1) - my reading for the rest), and a higher Stage has the Traits it inherits. Unstoppable Legend (3) says any with an Aspect.
- **A Null Stage counts for Stress Tests** (the owner's, 2026-12-22): Divine Acclimation adds its Stress to an Enhancement's Stress Test and gives Step-by-Step
  into a Form, as any other.
- **The Tier of Power Limit** (the owner's, 2026-12-23): the current Tier of Power is never more than 2 above the base one through any effects, and the Tier of Power Extra Dice are never applied more than one additional
  time through any effects or Aspects - Super Saiyan Form with Super Tuffle, or with Demon God's against a Branded Opponent, is one additional time, not two. Only what says it ignores the limit goes past it (Instant
  Kill in Supreme Form, Mixed S-Cells (4)). My reading: a Custom Buff, written by hand, is not held to it; Impediment takes an instance off what is left after the limit.
- **Nothing stays past its most once what allowed it is gone** (the owner's, 2026-12-23, of Over the Over (4)): as a mark runs out, a State or a Transformation is left, a Health Threshold is healed above or a Trait is
  taken away, stacks held past the maximum are brought down to it - Focused Power, Flow, Evil Points by Grade, Over-Maximum alike (chat.mjs holdToMost).
- **Ki Points nobody else can take** (Energy Core (1), Super Regeneration's Untiring (1); the owner's, 2026-12-24): what another's effect takes off them comes to nothing (chat.mjs
  reduceKiPoints, the one door for it). Not a higher Ki Point Cost of your own Maneuver, whoever raised it - Cat's Paw (1), Drained - which you pay; nor a Battle Environment's
  (Frozen), an Opponent's making or not. Of Weird Dance, the Capacity still goes (*my reading*: the Traits speak of Ki Points).
- **Life Points an effect has you spend may be the last ones**, and Defeat you (the owner's, 2026-12-23, of Disorientating Darkness (5)) - Feast (3)'s too (confirmed, 2026-12-24).
- **When an attack that hit nobody is over** (confirmed by the owner, 2026-12-24): what lasts or is paid "after concluding that Attacking Maneuver" goes at once where its Strike missed; one that hit and was
  turned aside waits while its maker may Strike again - till they go on to another Maneuver (one they may use, its window opened) or the turn passes. With no Combat Encounter running no turn passes: at once. Its costs are taken once.
- **Power Flare against the Wound Roll** (confirmed by the owner, 2026-12-24): what raises or lowers the Wound Roll against the one who flared alone (Analysis, Tai Chi, Blessed by Fate) counts in the comparison.
- **The seven the Evolved Stages waited on** (the owner's, 2026-12-23):
  - Awoken Saiya Power (6): any Steadfast Check, a Health Threshold's or Dormant Saiya Power (2)'s; once an Encounter between them.
  - Mixed S-Cells (4): 2 Adaptation Points on the Strike, or 2 on the Wound - not 1 and 1.
  - I'm Shining!! (4): Neko Majin-Dama's (6) and (7) may be had for Dama Charges with their x uses gone. Mastered Mimicry (5): once for each stack gained.
  - Over the Over (3): strictly, an Over-Maximum could pay as two Overwhelm; there is no gain in it, so it is not offered.
  - Disorientating Darkness (6): each Combat Round, pay the Evil Points or leave the Raging State, the player's choice. Made [Automatic] by Controlled Dark Ki (4), (5) spends all it can, up to 3(bT).
  - Tuffle Hybrid (3): the possessed has Tuffleization as long as the possession lasts.
- **Demon God** (the owner's, 2026-12-23):
  - Terror (2): no effect takes Branded off while a Demon God is on the other side, whoever's it is; its own end does, or the GM's hand.
  - Terror (3): the dice again on the Dodge, Parry and Power Flare against a Branded Opponent too, within the Tier of Power Limit; of an attack at several, against the Branded alone.
  - Terror (6): Broken in Branded's place lasts till the start of your next turn.
  - Devilish Divinity (4): a Critical Result on the Wound Roll rolls the Energy Charge's dice on that same Wound Roll. (5): once a Round between Defeating and knocking through.
  - The Divine Tool's copy is the one on your sheet, whole and in hand; copies on other sheets are deleted. Both hands full, a Weapon is put away first.
- **Formation** (the owner's, 2026-12-23):
  - Storm of Love (6): "cannot be larger than the Attribute Modifier Bonus of this Transformation" is the highest one it gives, its Higher Scales with it - 1(T) with none, whatever the Love.
  - "An amount of Ki Points that matches or exceeds your Personality Modifier" is all the Ally sent through the Empower, even what did not fit under your Maximum.
  - Striking Love (3)'s stack of Love is in place of the Called Shot's Action alone: its Ki Point Cost is paid.
  - Style of Formation's Battle Uniform is as your Formation's stands: with Faith in Love, Craftsmanship Grade 5 and Resolute Belief too.
- **Brilliant Evolution** (the owner's, 2026-12-23):
  - Overwhelm is spent before Over-Maximum, none wasted: 1 and 1 held, 2 spent, the Over-Maximum alone goes.
  - "Instead of a stack of Overwhelm" only while Over-Maximum is under its most: at 2, the Overwhelm is gained. Automatic by default.
  - Empowered Tail (1): a Tail Attack gives a stack of Over-Maximum and one of Overwhelm.
  - Shining Evolution (3): without the Ki Points, Armored is not lost where another Transformation in use has it.
- **Resplendent Energy (2)** (Brilliant Evolution; the owner's, 2026-12-23): an Instant of its own, 2d10(T) Ki Points with no Power Level added. "Considered a Legend Realized for all of your
  effects" is both what raises one and what one sets off: Survivor's Plating, Emperor's Overwhelm, Fiendish Power's Pressure Check (Moment `legend-realized`).
- **The Evolved Stages menu's** (the owner's, 2026-12-23):
  - **The Original Form is the Form an Evolved Stage is applied on top of.** Which one it is may vary, but it is always that one: "while in the Original Form for this Evolved Stage" (Power of a God,
    Power of a Demon God, Empowered Form) is the Form you are in, that Evolved Stage being one it can take and not in use.
  - Over Full Power (1) is in Dice Categories; Path of the Heart (1) and Path of the Scholar (1) go by the Modifier. Their texts say so here, where the site's do not.
  - A Clash won for a price (Barrier Form (4), Path of Might (8)) is asked once it is lost, and paid then.
  - Supreme Form's Legendary Trait is had out of it too, in the Normal State (Instant Kill): it goes on Legendary Forms alone.
- **Pinnacle LV2 left unapplied is an Evolved Stage without Pinnacle** (raised by the owner, 2026-12-26; the Aspect's "you can choose whether to apply
  the Pinnacle Aspect or not"): Full Power goes on Ultra Instinct "Sign" through Understanding of Ultra Instinct (3), and True Ultra Instinct on top of it.
- **Two Evolved Stages at most** (the owner's, 2026-12-22): one with Pinnacle on top of one other - Super Saiyan Blue Evolved, Perfected Constraint and
  Full Power are never all in use on one Form. A third entered puts one by (transformations.mjs `stagesKeptWith`): the one beneath, without Pinnacle,
  stays (which one is my reading).
- **Variants:**
  - A Variant inherits the original's Traits except the ones it replaces (named in brackets).
  - **The same Trait had through two Transformations counts once** (Double Dip): Super Saiyan God and True Super Saiyan God both give Song
    of Hope, a Legendary Trait that applies whenever its Form is Legendary - one copy applies, not both.
  - Its own Burst Limit, Mastery, Transcendent or Legendary Trait replaces the original's. If it has none, it inherits
    the original's.
  - A Peaked Variant inherits no Mastery Trait.
- **What may stack** (the owner's, 2026-12-11): Transformations are usually not used together; one may be stacked only where one of
  them is a **Form** - the Forms carry the Stacking rules - or a **Transcended Enhancement**, which counts as a Form for that rule. Two
  Enhancements, neither Transcended (Kaioken and Boiling Rage), do not stack.
  - **Entering one that cannot stack leaves the other** (the owner's, 2026-12-11): Boiling Rage entered in Kaioken - Kaioken left, Boiling
    Rage in; Super Saiyan 2 entered in Power Boost - Power Boost left. Already so (transformations.mjs inUseChanges: a Form puts the Form
    in use by, an Enhancement the Enhancement in use; stressRequirementFor leaves the Form out, and counts the Enhancement: "From one Enhancement into another", below). A Transcended Enhancement counts as a
    Form: entered, it puts the Form by and keeps an Enhancement; an Enhancement entered keeps it; a Form entered puts it by ("Transcended
    takes the Form's place", the user's, 2026-11-12) - inUseChanges, with `transcended` as it is entered.
  - **A Form stacks with one Enhancement only** (the owner's, 2026-12-11): in Super Saiyan 2 with Kaioken, entering Boiling Rage leaves
    Kaioken - replaced as in base. Already so (inUseChanges).
  - **An Evolved Stage is a Form** (the owner's, 2026-12-11): a Form with extra Traits, taken by its Original Form - not an Enhancement
    on top of one. Entered together with its Form (straight from base or from another Form), it is **one Stress Test** - the Form's and
    each Stage's Requirement added (combinedRequirement). No Step-by-Step of the Stage's own there - nothing was stepped up from (my
    reading); on the Form in use, a Stage asking a higher Tier than it still has its 2 lower.
- **New Level of Power and Evolved Stages** (the owner's, 2026-12-24): an Evolved Stage is the Form as such, joined to it - "not two Transformations at once, a single one with the
  Evolved Stage's effects added". So a Form with its Evolved Stages is not "used in conjunction with another": New Level of Power on either passes their Stress Test by itself, and Narrative
  Transformation (1) needs none for the Form it chose. The same to remain in it ("any Stress Tests for that Transformation"), and entering a Form from another, as the
  one left is not in the sum (both confirmed). Its doubling of Legend Realized "upon entering that Transformation": whichever of them has New Level of Power, entered together or an Evolved
  Stage on the Form in use (the owner's).
- **Evolved Stages and Scaling** (the owner's reading of the Evolved Stages page, 2026-12-11): "it is applied atop the Transformation
  accounting for the Scaling Aspect" - beneath an Evolved Stage there are **no Higher Scales to choose**: its Original Form counts at
  the highest it may have (its Scaling level, up to the Tiers of Power you exceed its original Requirement by) - its bonuses, and
  **+2 Stress Test Requirement each** (and +1 Tier of Power Requirement each) - transformations.mjs mostScales / scalesOf. Step-by-Step
  of a Stage on the Form in use compares the Form as it was, with its chosen Higher Scales (my reading, the owner did not object).
- **Higher Scales changed by the Transformation Maneuver** (the user's, 2026-12-11): not at its highest, the Form in use may be taken to
  another number of its Higher Scales - Scaling's "make a Stress Test for this Transformation with a different number" - from the window
  (the Form in use clicked); down too, as "a different number" says (my reading). Not while an Evolved Stage is on it.
- **Exhausting's exception** - "into one of a higher Tier of Power Requirement": a Form entered with Evolved Stages compares the highest
  of them all, the Form at its most Higher Scales (enteringTier, my reading).
- **A Transformation above your Tier of Power** (the owner's, 2026-12-11): shown greyed with its warning in the Transformation window -
  whoever wants to enter it anyway may.
- **Stacking:** the higher Stress Test Requirement plus half the other's, **rounded up** (the site's text since 2026-12-23; it said nothing before, and was rounded down). Only one Burst Limit per
  Encounter in total.
- **From one Enhancement into another with the Transformation Maneuver** (the owner's, 2026-12-23): the one in use is left only once the new one is entered, so the Stress Test is of
  them all - a Form, the old Enhancement and the new one: the highest, and half of each of the others. Leaving it first with the Revert Maneuver takes it out of the sum, which is
  what Enhancement Swap (1) is for. *My readings:* the same with no Form; not from a Form into another, nor between Transcended Enhancements (in a Form's place), where the one left
  is not counted, as before (Step-by-Step).
- **Linked Enhancements** (the owner's, 2026-12-23): one not yet in use is **not counted** in the Stress Test on entering its Form, though it comes in with it. Another Enhancement
  entered in a Linked one's place is having to leave it: the Transformation Linked to it is **left too** (Ultra Instinct "Sign" with Autonomous Ultra Instinct, into Kaioken: Kaioken alone;
  Dark Ki: Unleashed goes, the Form it was on stays). It is left once the new one is in, so it counts in that Stress Test as the old Enhancement does (confirmed, 2026-12-24).
- **Divine Ki Points start full** (the owner's, 2026-12-22): for everybody, whichever way God Ki is entered or its Transformation put in use, and full again as each Combat
  Encounter begins - not as one ends; what is spent stays spent till then.
- **What pays Ki** (the user's, 2026-11-28): Ki, Divine Ki (DKP), an Adversary's Narrative Stamina (NS), an Evil Technique's Evil
  Points (EP), an Energy-Suction Device's Stored Ki (SK), Life Points for a wager that allows them (LP) - chosen on a chip beside each
  price, never a toggle; where no window is drawn, the chip's window is asked. One payment, one pool (NS as far as it goes, the rest
  in Ki). Negative and Positive Energy pay no Ki. Colours: Ki yellow, DKP light blue (the Angels' hair), NS orange, EP purple, SK
  grey, LP green.
  - **The Ki Point Cost and the Ki Wager are two instances of paying** (the user's, 2026-11-29): each by its own chip - the Cost in
    Narrative Stamina and the wager in Ki, or the other way - Narrative Stamina offered for the wager too. The Cost's row above the
    Wager's in the attack window.
- **What adds an Advantage to a Signature Technique** (the user's, 2026-11-28) is all in its declaration window, and one needing an
  Advantage opens as another adds it there: Energy Control's Homing is a toggle in it; Master of Ki's box opens with Efficiency or the
  Homing that reaches 2 ranks, and its (5) counts them.
- **Several picks from one list** (the user's, 2026-11-28: Godly Powers' God Maneuvers) are asked in **one window**, a select each,
  as the Wild Cards are - never one window per pick (racial.mjs `askTogether`, for any two or three `choose`/`choose2`/`choose3`).
  A later list that depends on an earlier pick follows it in the same window: Functional Purpose's "a Skill you have 2+ Skill Ranks
  in" counts the Rank picked in the first.
- **Burst Limits** (the user's, 2026-11-28): one an Encounter **between all of them**. So a Burst Limit has no Triggered/Automatic
  button and is never Automatic: which one, and when, is the player's to choose on the Transform card. Using one spends every
  other's (`BURST_USE`, registry.mjs `burstLimitBlock`). An Enhancement under New Level of Power counts its own use alone ("may
  trigger its Burst Limit even if one has already been used").
- **Requirements** (Race, Tier of Power, Prerequisites) are never enforced. Entering or staying is the table's.
  - One exception to the offering, not the having (the user's, 2026-11-28): an Adversary Transformation (Prerequisite "This
    character is an Adversary") is left out of a Character's Add window. One already had - an Adversary made a Character - stays.
- **Aspects** exist once each, in `traits/aspects/<id>.dbu`. A Transformation only names them; never write an Aspect's
  effect inside a Trait. Grant one with `grantsAspectTo:`.
- **Kaioken's Life Point Cost** is charged by itself when an Attacking Maneuver is declared.
- **"Until the end of your next turn" for Studied** is kept by the Round: through the end of the next Combat Round.
- **Lone Warrior, Saiyan Elite, Rebellious Spirit, Future Super Saiyan (2026-11-29, my readings, not yet the owner's):**
  - A Desperate Battle counts the Characters in the Combat Encounter (none outside one; a Vehicle is none) - the first condition the
    non-Defeated alone, the second any Opponent there, Defeated too (to the letter, the user's 2026-11-29); asked live, so Desperate Hero is
    left when it stops only as one of your turns starts or ends.
  - Lone Warrior (4): standing up from Defeated by anything but your own [Triggered/Defeated] effect is the table's.
  - Saiyan Elite (8): its heritage Moment while in the Undying State.
  - Rebellious Spirit: (4) "only 1 stack" across several Clashes lost in one go is the table's; (8) is offered on any Clash an Opponent
    opens at you (whether it came from a Special Maneuver or Unique Ability, the player's); (10) does not use up (6)'s once a Round.
  - Guerilla Combat: its Square and Sphere, the Basic Attack after winning every Clash, "Minions: Free" and the early end of Guard Down
    and Staggered are the table's.
  - Desperate Hero's S: the Stage in use (below); Full Power Super Saiyan's 1, raised by its (2). Its (3) target and (4) Damage
    cut are the table's.
- **Transformation Talents (the owner's, 2026-11-30):**
  - Desperate Transformation (2) is offered after every failed Stress Test, even where halving would not make it: a character may want to
    fall to low Life on purpose.
  - Specialized Transformation (2) is also for keeping it: the Stress Tests to remain in what you are in (Straining, a Health
    Threshold's) are rolled twice too. Desperate Transformation (2) is offered there as well (confirmed by the owner,
    2026-12-03).
- **"[1/Encounter]: Use a Surge of your choice as an Instant Maneuver"** (Ideal Condition (4); the owner, 2026-12-22) is an effect with its own use,
  not another use of the Surge Maneuver: a Maneuver of its own (`surge: true`, `special: true`). "You may use the Surge Maneuver an additional
  time" (Second Wind) is `surge.uses`. Neko Majin-Dama (6) and Genetic Focus: Neko Majins (8), the same words, the same way.
- **"A Form or Enhancement with the Transcendent Aspect"** (Master of Ki (8)): any Form, or an Enhancement with that Aspect - it is an
  Enhancement's alone (a "Transcended Enhancement"). *My reading*, after the owner's report (2026-12-22).
- **Ultra Instinct "Sign" and "Complete" (the owner's, 2026-12-19):**
  - **Exhausting into a higher Stage:** leaving a Transformation for a higher Stage of its Line gives no Exhausting (Sign into Complete),
    though the Aspect's exception names only a higher Tier of Power Requirement - "everyone plays it so"; it may be fixed in the rules later.
    The Transformation window says so.
  - **A named level of a State:** "enter the first level of the Instinctual Special State" brings you up to that level and raises none past
    it - unlike "enter the X State", which raises a level when you are in it. In Complete (level 1 by its Innate State) Reaching a Deeper
    Instinct (6) does nothing with 2-3 stacks and brings level 2 with 4+. The verb is `enterStateLevel`.
  - Instinctual Combat (2) is offered once the Basic Attack hits, not as it targets you.
  - Diving into Instinct (4): a Clash opened by any other Character, an Opponent or an Ally.
  - Completion of Ultra Instinct (2), "This cannot reduce your Life or Ki Points to their minimum value": they stop 1 above their minimum at
    the least (Ki's 0; Life's 0, or below it where Life may go under 0).
- **Divine Saiyan (the owner's, 2026-12-19):**
  - **A stack that counts as another gives no second 1(T):** Divine Battle Born "increases your Wound Rolls by 1(T) and ... is considered a
    stack of Battle Born applied to your Wound Roll" - 1(T) a stack, not 2. So True Power of the Saiyan Race's Power as Battle Born. Counted
    by Born for Battle's 1(T) a stack where Battle Born is held on the Wound, by the Trait's own line where none is. "Counts as" chains:
    All-Out Power as Power as Battle Born on the Wound, each stack once.
  - Divine Battle Born counts toward "N stacks of Battle Born" (Blue Saiyan (2), Blue Flame of Power (2), Breakthrough the Limit (3)).
    **In every effect** (the owner's, 2026-12-21): "4+", "6+ stacks of Battle Born" are the three Combat Rolls' together, with whatever counts
    as Battle Born - Divine Battle Born, True Power of the Saiyan Race's Power. `stacksAtLeast` and `<name>.stacks` both read it so. Its own
    stacks alone (`ownStacksAtLeast`) for a maximum reached (Saiyan Soul (2): they do not count toward the limit).
    **They pay for it too** (the owner's, 2026-12-21): a stack of Battle Born lost or spent may be any of them - the player is not made to use
    Battle Born's own (Full Power of the Super Saiyan (3)(4), Saiyans Are a True Warrior Race (7), Back to Basics (4), every "spend a stack of
    Battle Born"). chat.mjs `battleBornPays`. Divine Battle Born may pay for a stack of itself (Ignited Crimson Flame (4),
    Ignited Divine Embers (4)) - but at 3, its most, neither is offered: the stacks would go for nothing.
  - **An Out-of-Sequence Maneuver happens during the one it answers** (the owner's, 2026-12-21): what you took "for the duration of that
    Attacking Maneuver" holds on the Cross Counter you answer it with - Inherited Freedom's and Zen Counter's Combat Rolls, Power of the
    Weak's Strike, the Defense and Soak (Balanced Defender, Combat Observation) - and on any other you make off that attack's card. Not on
    its maker's follow-ups, made after it. chat.mjs `duringAttack`, `carriedMarks`.
  - **No limits of our own** (the owner's, 2026-12-21: "no se que querra hacer la gente, mejor no pongas trabas por buenas que parezcan"): what the
    text allows is offered, however little it would be worth to the player. Ask first rather than hide it.
  - Blue Flame of Power (4) is a box in the attack window, as every Triggered effect of a declared attack is - no window of its own.
  - Divine Flame, "considered the Power Up Maneuver for any effects", lets a stack of Power be dropped first as the Power Up does
    ("everyone plays it so"). And an effect that has you use the Power Up - as an Instant, out of sequence: Blue Saiyan (2) - may be taken
    with it (the owner's, 2026-12-25): asked which, its own Cost paid and its 1/Round used. maneuvers.mjs `standInsForPowerUp`, chat.mjs
    `ownOutOfSequence`.
  - **Not requiring the lower Stage is not not inheriting** (Super Saiyan Rosé, "does not require access to the lower stage"): held
    without a Stage 1 Form it carries Super Saiyan God's Traits all the same - Battle of Gods, Song of Hope - not its Mastery Trait (it
    wants that Form Mastered); with a Stage 1 Form held, it inherits from that one as any higher Stage. Header `carriesStage`.
  - **Replacements chain through Variants:** "Pink Flame of Divinity (Blue Flame of Power)" on a Variant of Super Saiyan Blue, whose Blue
    Flame of Power was "(Red Flame of Life)" - so in Rosé Red Flame of Life is replaced too.
  - **Domain Maneuvers exist only within Divinity Unleashed:** no effect from outside it reaches them - "select a God Maneuver" (Sign,
    Ignited Crimson/Divine Embers, Tamed Blue Flame, Divine Candidate, God Class Up, Godly Powers) never offers one, and what lowers every
    God Maneuver's cost (Diving into Instinct (3)) does not lower theirs. Header `ownTransformationOnly: true`.
- **True Ultra Instinct (the owner's, 2026-12-19):**
  - My Ultra Instinct (2): Autonomous Ultra Instinct is the base Enhancement - an Evolved Stage inherits its Original Form's Aspects, so
    True Ultra Instinct has Linked (Autonomous Ultra Instinct) too - and the additional one may not have the Beyond Aspect.
  - Entered together with Sign while using an Enhancement (the owner's, 2027-01-01): that one stays. Linked's "you also enter the listed Enhancement" comes first, and "you leave that Enhancement"
    is for one who may not have both (transformations.mjs `besideLinked`). Super Kaioken still goes with the Form it was beside - its own (3).
  - Gaining True Ultra Instinct at The Truth of Ultra Instinct (2) is added to the sheet by hand.
  - My Ultra Instinct (5) with Linked and the Transformation Maneuver ("before you apply any effects or properly enter this Transformation,
    leave the Form you were in previously"): from True Ultra Instinct into Ultra Instinct "Complete", you leave True (a Unique Evolved Stage
    goes only on its own Form, so it is left with Sign), so every Enhancement, Autonomous Ultra Instinct too; then Complete is entered and
    its Linked enters Autonomous Ultra Instinct again. On the sheet: Autonomous Ultra Instinct stays, any other Enhancement leaves.
  - An Evolved Stage is a Form in itself, a Stage above the Form it goes on (that it counts as its Original Form besides). Down from it to
    that Form is "a lower Stage": the Transformation Maneuver as usual ("Leaving a Transformation can be done through the Revert Maneuver,
    while if you want to enter a lower Stage or Grade of a Transformation, use the Transformation Maneuver as usual"). From True Ultra
    Instinct back to Sign: True left, so every Enhancement, then Sign entered and its Linked enters Autonomous Ultra Instinct again. The
    Transformation window offers the Form in use, picked alone, for it.
- **Light Consumption (1)** at one in several Transformations with the Light Dependent Aspect: out of each, each one's Light Stacks; left so, Exhausting gives its Impediment
  and no Stress Exhaustion. *My reading*, 2027-01-02.
- **Duel Clash, "of the Initiating Attack's Wound Roll"** (my reading, 2027-01-02): the Tier of Power Extra Dice and the reductions to the Critical Target are each side's own attack's. A Power Duel's side has no
  attack: every Combat Roll's dice, no reduction.
- **Savior from Heaven** (the owner's link, 2027-01-02). "Unstable Battle Born" is the real Battle Born on the Wound, "el que es originalmente asi" - not what an effect says is counted as Battle Born,
  as Divine Battle Born (the owner's). In a script: `battlebornwound.own`; `battlebornwound.stacks` is any. *My readings:*
  - Scarring Light (4), "If you deal Damage to an Opponent ... you may apply an Energy Charge to that Attacking Maneuver": taken once the Wound Roll is seen to deal Damage, before it is dealt - the Energy Charge's
    dice are added to that Wound Roll. Once an attack even with no [1/Round], no more Energy Charges than the attack may have.
  - "Stacks of Battle Born" with no "Unstable" (the 4+ ones, Primal Light (4)'s Critical Target) are any of them, with what counts as Battle Born.
  - Victorious Fighting Buddha (3)'s 2 Categories are beside Awakened to Emptiness (2)'s 1: 3.
  - Primal Light (7) leaves it with what leaving it brings (Exhausting's Stress Exhaustion and Impediment).
  - The third Mastery's base Tier of Power 4+ is the table's, as Pure Form's. So is whether Borrowed Light's Ally is adjacent and willing.
- **Divine Halo** (the owner's link, 2027-01-01). *My readings:*
  - Circle of Light (1)'s "AoE of your choice", which names no Magnitude, a Standard one; (2)'s second AoE reaches others, nobody twice - who stands in either is added with Add targets.
  - Circle of Light (3): a use of the Unique Abilities tab's mode, as Marvelous Magic (4)'s, once an Encounter.
  - Holy Light (1), Pristine Halo (2): the Technique free, as Monster Form's Vile Technique (the owner's) - up to 30 TP, the Disadvantage's own -4 TP counted.
  - Holy Light (6): an effect with its own use, as Ideal Condition (4): Combat Recovery's once a Round neither asked nor spent.
  - Divine Shadow: the blow that destroys the Ki Entity is taken whole, nothing of it passed on ("you do not take Damage from Attacking Maneuvers") - the owner's, 2027-01-01. Collision Damage
    is yours. A Protective Bubble you are in takes its part first, and what of yours lowers the Damage still does ("the Damage you would have received"). A Holy Technique: any with 2 ranks of Restricted - Transformation that name Divine Halo.
- **Power of Destruction** (the owner's link, 2027-01-01), each reading confirmed or put right by the owner the same day:
  - Destroyer's Technique (1)(2)(3) as Autonomous Ultra Instinct's Angelic Technique, the same words.
  - In the Realm of Destroyers (1), half the Destruction Profile's Ki Point Cost in Divine Ki: under the attack's Minimum Ki Point Cost too. "No lo reduce a la mitad, solo podes pagar
    la mitad": the Ki Point Cost is not lowered, only half of it is paid - of what it came to, whatever does lower it first. *My reading:* on a Signature Technique, half of what the Profile costs in it.
  - In the Realm (2), the 2nd effect of Surging ignored: as the Transformation itself is left, too (`ignoresState`, transformations.mjs releaseStates).
  - Hakai's "Sphere AoE", which names no size, a Standard one; the Hardness Value at the base Tier of Power of who loses the Life Points, as Collision Damage's; you are not among "all Characters".
  - **The Health Thresholds are set with the original Maximum Life Points and are not worked out again** when an effect takes Maximum Life Points away: 40 off 100, Bruised still begins
    at 50. `life.thresholdMax` is that Maximum; whatever asks where a Threshold begins reads it, never `life.max`. Life Burn's too (the owner's). An Absolute
    Attack's half takes none.
  - Erased from existence: said on a note, as Zen-O's - the token is the GM's to take off.
- **A Technique used through a Duel or a United Attack is used** (the owner's, 2026-12-21): Sign of Mastery (4)'s "If you use your Favored
  Technique" ignores a Disadvantage there too, the one that keeps it from being used included.
- **Concentration does not keep a Technique out of a Duel** (the owner's, 2026-12-26): it bars the Signature Technique Maneuver alone ("through the
  Signature Technique Maneuver"), and the Duel only says "you can use a Signature Technique" - within an Opponent's Melee Range too. It still
  takes that Maneuver's use of the Round.

- **A Duel gives a wager back to the pool that paid it** (the owner's, 2026-12-26): one made in Divine Ki Points comes back as Divine Ki, and a
  Duel Escape takes it from there again. The Capacity it had used, half, with it. *My readings* (2026-12-26), from the same: Narrative Stamina and Desperation's Life Points come
  back as such; Final Chance's Life Points, Way of the Warrior's, Genki's gathered Energy and what Blazing God (2) adds unpaid were no Ki Points of theirs, and do not come back.
- **Restricted - Weapon and Restricted - Stance** (2026-12-26, *my reading*): refused as the other Restricted ones are, not warned about - "You can only use this Signature
  Technique". Under a Restricted - Weapon the attack window offers no Unarmed.
- **Dangerous Counter (4)** (*my reading*, 2026-12-26): offered as (3) made in the Determined State - one Adversary Action, one Basic Attack - in the place of (3).
- **Performance Enhancer** (*my reading*, 2026-12-26): it has you enter Doping with no Stress Test - its text asks for none. Not had, it is lent till it is left.
- **Superior with Impediment** (2026-12-26): each ignores the other's first effect only where the Impediment reaches them; one ignored already (Plastered, Heart of Courage) takes nothing.
- **Exhausting's Stress Exhaustion** (*my reading*, 2026-12-26; into another, see the answers of 2026-12-27) comes once the Transformation is left, so it halves no Ki Points for that one's Ki Multiplier.
- **Long Shot** (*my reading*, 2026-12-26): "9+ Squares away" is that number, not Long Range: the attacker's Size and Second Sight do not move it.
- **No Energy** (dbu-rpg.com/transformation-rules, read at the owner's word, 2026-12-26): "If your Ki Points reach 0, you will instantly leave any
  Form or Enhancement you are in and suffer from Stress Exhaustion until the end of your next turn (if your Ki Points reached 0 while using a
  Maneuver or due to the Ki Point Cost for that Maneuver, do not leave your Transformations until after concluding that Maneuver). You cannot
  enter any Form or Enhancement while your Ki Points are 0." With the God Ki State's "depends on your Divine Ki Points rather than your Ki Points
  for Transformations with the God Ki Aspect". Asked in a window, never done by itself. **Each Transformation in use looks at its own pool,
  and is left as that one is at 0** (confirmed by the owner, 2026-12-26) - in Super Saiyan Blue and Enraged, 0 Ki leaves Enraged alone and 0 Divine Ki leaves Blue - with what is Linked to it.

## The attack window (the owner's, 2026-12-03)

- **One window, of fixed size**, for using an Attacking Maneuver: not resizable; its measures are set (900x580) and changed only
  once seen in Foundry. Left: the Attacking Maneuver (Basic Attack, the Signature Technique Maneuver and the Maneuvers that act as
  Attacking Maneuvers - **no Unique Ability is one**), then its Profile or which Signature (a fixed-Profile Maneuver shows only its
  own; God Finisher only its designated Signature), then the Modifier Maneuvers - **only Called Shot and Draining Attack**, and **the Triggered Maneuver** (the owner's, 2026-12-10:
  kept there - ticked, the attack is paid and held for its trigger, used free out of sequence before the next turn). **Feint is
  not there**: it is an Instant, used from the card.
- **Top:** the preliminary Strike and Wound, Life, Ki · Capacity · DKP. **One box for the Ki Point Cost and the Ki Wager**, above
  Effects. **No "Changes in your Resources"** column.
- **Effects:** every effect that asks something as it is used or declared is a row, its choice in its own row - Karmic Assault's
  Super Profile (shown only with the Karma Points and on a Signature), Earthling-Raised's Advantage or Energy Charge (it comes from a
  toggled effect), the [Triggered] effects that answer its declaration (ticked there - the player's choice, as always).
- **Options** (right, Declare and Cancel at its foot): a Multi-Profile's second ordinary Profile, the Weapon (Armed or Unarmed),
  the Advantages that ask a number, Other (the Damage Attribute). **Each section only if it has something.**
- **The Maneuver counts as used** - for every effect and its 1/Round limits - **once its Strike is rolled and the defence too.**
  The assistant's reading, not contradicted: its Ki and Actions are still paid as it is declared; only the count of its use waits
  (an attack put away before the Strike was never used).
- **An effect on your own attack that does not say "if you hit" is the attack window's** (the owner's, 2027-01-02): "if you target", "when you make
  (use) an Attacking Maneuver" - a row of it, what it costs spent whether it hits or not. So Scalding Assault (6), Dangerous Amplification (2)(4),
  Power of Evil (2), Controlled Dark Ki (5), Golden Beast (5), Monstrous Ascension (4), Coup de Grace (4). It takes the place of 2026-12-11's, which
  had them in the Wound's window. What reads the Strike (Cerealian Genes (3)'s Critical Result) still waits for it.
  **And the one targeted's is Declare Defense's** (the owner's, the same day): Power of Evil (3), "when you are targeted", with Controlled Dark Ki (6) -
  spent hit or not. My readings: one who Intervenes was not targeted, so it is not theirs; the losers of a Duel, who declared no defence against
  that card, still have it in Apply effects.
- **What an effect spends by the number on a Combat Roll is typed on its own row of that roll's window** (the owner's, 2027-01-03, of Artificial Warrior
  (2)'s Adaptation Points): no box to tick and then a window of its own as it is rolled. In Declare Defense only with an answer that rolls one.
  Each in the window its text asks for: "if you target" the attack window (Power of the Bottle (4)), "if you are targeted" Declare Defense (Mad Dog
  Attack (6), Chosen by the Speed (3)), "if you hit" the Wound's (Mad Dog Attack (7)), "when making a Strike or Dodge Roll" that roll's (Divine
  Energy (2), a Parry's Strike too). Yardrat Genes (2) keeps its window: an Ally is asked of another's roll.
- **Ascended Signature is a box in the Options** (the owner's, 2026-12-04), never a window of its own. **Unticked - as a Super -
  where it is passive** (the Technique's own Advantage); **ticked to begin with where it was applied for this use** - an option
  picked (Earthling-Raised, Quick to Master, Quick Thinking) or a [Triggered] effect taken: **Violent Monster (7) and Legacy of the
  Scholars (2) are rows of the Effects** (once an Encounter; 2 Revenge Points), not the Options - taken, else why take it. What they
  cost is paid once declared, whether or not it then ascends (the assistant's reading: they apply the Advantage). While ticked, what an Ultimate opens shows: Karmic Assault's row, an Ultimate's own fields (Final
  Chance, Transformation Boost, Majin Malice, Angelic Technique, Technique Armory). Its cost - the Revenge Points, Violent Monster's
  once an Encounter - is paid once declared (the assistant's reading: as everything in the window, nothing paid by a box ticked).
  **Karmic Assault's Giga Flare or Super Combination extra Actions** are a number in the Options too (the owner's, 2026-12-04).
- **No window of its own while an attack is declared** (the owner's review, 2026-12-04): a [Triggered] effect is a row of the
  Effects (Two-Step Strike, Employed for Skill, Way of the Pilot), a pick or a number the attack needs is in the Options (a
  Signature's own Giga Flare / Super Combination Actions, the Vehicle Weapon, United Attack's Ally, whose mark the Squares keep), an
  Advantage's own choice sits beside it in its row once picked, a Throwing Technique is in the Attacking Maneuver list and a Barrage
  Weapon's Profile among the Profiles. Their windows stay only where no attack window asked (a joiner's United Attack...). Not
  covered: what is chosen once and kept on the Maneuver (God Strike's Profile, the Tail Attack's variant).
- **The preliminary Strike and Wound follow the window's effects** (the owner's report, 2026-12-04): its declaration rehearsed as
  answered so far, nothing written - on a stand-in that answers no Moment, loses no Life and enters no State (`dbuRehearsal`). Not
  counted there: what is asked once it is made (Combat Mode's Energy Charges...), and a
  [Triggered] effect armed by the declaration (answerDeclare) - both on the real rolls as before.
- **The preliminary Strike and Wound are the attack as postAttack makes it** (the owner's, 2026-12-04): chat.mjs previewAttack reads
  the declaration as postAttack does - its rows, the Modifier Maneuvers ticked, what drawing a Weapon left, the post-declaration offers
  answered from the window's rows, Energy Charges and their Dice, the Damage Category. **A row added to postAttack is added there too**
  (the attack-window harness compares their labels). Minion Army and Blaster Master are not counted.
  Before it, use-maneuver.mjs rehearseDeclaration runs useManeuverOnce's whole declaration chain in its order (`dry`): **a step added
  there that changes the attack is added to the rehearsal too.** Not rehearsed: answerDeclare / declare-maneuver (scripts that may
  reach others - their Slots alone are read since 2026-12-05, chat.mjs declarationMomentPreview), Two-Step Strike's Thrust, Energy Control. A rehearsed step that writes on another (Way of the Pilot's Vehicle) checks
  `declared.dry` and does not.
- **An Advantage added for one use is priced as the build's would be** (the owner's, 2026-12-05): Efficiency added by Earthling-Raised,
  Quick Thinking or Flexible Technique takes 4(T) a rank off the Technique's own part (Inefficiency adds it), never below the Profile's
  (maneuvers.mjs withUseEfficiency). **Taken off by Employed for Skill, the price is made again without it** (the owner's, 2026-12-05) -
  from the Technique's parts (`kiCostParts`), so a build that sat on the Profile's floor rises only past it. My reading: only
  Efficiency's own effect on the price - an added Advantage's TP does not raise the Technique's 1/5-of-TP part.
- **Multi-Profile's second Profile keeps its effects, its Ki Point Cost aside** (the owner's, 2026-12-05): Blitz as the second Profile
  of a Signature Technique takes its "reduce the KP Cost by 2(T)" off the attack's price (maneuvers.mjs otherProfilesDiscountPerTier),
  held to the Minimum as Blitz's own is. The same for any Profile applied on top (God Strike's).
- **The window's Ki Point Cost follows its effects** (the owner's, 2026-12-05): previewRolls prices it as useManeuverOnce does (its effects'
  surcharges, Energy Control - chat.mjs energyControlDiscount -, Spiritual Apprentice), the Ki Wager apart; shown in the brackets, marked,
  each change named on its hover.
- **An attack declared and not made takes nothing** (the owner's report, 2026-12-04): refused after its window closed (out of Melee
  Range, not affordable...), what its effects took is given back - its maker's pools, Resources, uses, Actions, States, flags, and the
  Life Points its own effects paid (`lifePaid`: Apoplectic Beast, Ferocious Assault, Questing Wisdom, Way of the Warrior) - written as a
  giving back, never answered as Ki or Life regained. Not undone: what another character spent (an Ally's Glass Combat), a card already
  posted (Two-Step Strike's Thrust), and Life lost otherwise meanwhile.
- **Declare Defense** (the owner's design, 2026-12-05 - Respond renamed): its window shaped as the attack window, narrower, no Options
  column. Left: the **Counter Maneuver** list (None = the Dodge alone; Afterimage still a Dodge), the Defend's options in the box under
  it, the Counter Actions, **Heartbeat** in its own box at the foot. Right: the roll, the pools, the Ki Point Cost and Capacity, the
  **Effects** - only those of being targeted (Majin Genes (4)'s `targeted-by-attack` too) and of using a Counter (`counter-maneuver`: shown once a Counter is picked, a `requires` naming one with that one; ticked there, nothing asked as it is paid - what frees it fires then, the rest held for its duration), **none set Automatic** (the owner's, 2026-12-05); an option's own (Direct Hit's, Guard's, the Defend's) shown with it; of the Karmic
  Effects **Karmic Desperation alone, a box** (the owner's: the others have nothing to do with a defence). Its **Ki Point Cost "x(T) [y]"**
  as the attack window's (room for 2 digits of x, 3 of y), priced as it will be paid (chat.mjs defendPrice: Guard Down, the attack's
  Energy Charges, Legacy of the Scholars, Martial Artist - with what is ticked). Only the Counters the character can use (an Item of theirs, as the Maneuvers tab lists them; a God Maneuver where granted), and only those answering a declared attack - never the Exploit nor Duel Escape (the attacker's own; a Duel is still the defender's), the Blockade only on a Movement, the Sudden Stop only while moved (the owner's, 2026-12-05): **Intervene** is offered once an Ally is hit, as before. Declare Defense and
  Cancel side by side. (chat.mjs defenseWindowHtml / respondActorWindow; what it answers is read as Respond's was.)
- **Apply effects** (the owner's design, 2026-12-05): the window once a hit lands, in Declare Defense's shape; the card's button keeps its
  name. **Counter Maneuver** list - **None is taking the hit** - with Block, Barrier, Tides of Time and **Divine Muscle** for the one hit
  (Divine Muscle moved here from Declare Defense: "if you are hit"; it still counts as the Direct Hit option), Intervene, Barrier and
  **Instant Transmission: Saviour** for an Ally hit. **One Counter Maneuver for the Maneuver it answers**: all of them count, the
  Intervene and Saviour included - an Ally who stepped in for one cannot step in for another, nor Barrier, on the same attack; what is
  held is shown greyed with what the attack was answered with. No Heartbeat here ("ya es tarde"). The roll box: none picked, **"Wound
  Roll - x"**, x the Soak and Damage Reduction applied, on hover each and what lowers them (Category, Guard's halving...); with Power
  Flare its own Wound Roll, its **Ki Wager picked beside the Ki Point Cost**. Effects: none set Automatic.
- **What being hit lets you spend is in Apply effects** (the user's, 2026-12-12: "es como deberia ser"): Tough Warrior (2)'s Ki - with
  Superior Durability (3)'s Category down at its most -, Artificial Warrior (3)'s Adaptation Points - with Combat Blueprint's Genetic
  Survivor at 2+ -, Greed of the Hera (6)'s Greed, Refined Combat's Defender, Full Power of the Super Saiyan (3)'s Battle Born and Power
  of Evil (3)'s Evil Points on the Damage Reduction, Metallic Exoskeleton (2) / Insect Shell (3)'s Soak through a Direct Hit or Guard,
  Concentrated Energy (3) on a Power Flare's Wound and Blessed by Fate's Extremely Lucky (4) ("on hit": the Wound rolled twice, the
  lower - the user's, 2026-12-12) are rows of the one hit's Effects, each its line on hover,
  the box's Wound showing what they leave; paid as the Wound is confirmed, before it is rolled. No window of their own as the hit is
  settled (that window, on another's client - the GM's after Disarming Demeanor's Go on - left the card waiting on it).
- **Goblin (3) is on hit, and not Damage** (the user's, 2026-12-12: "pasalo a apply effects y que no cuente como daño"): "If you are hit
  ... instead of receiving Damage" - a row of Apply effects, below Injured, once a Round; taken, the attack deals them no Damage (its line
  0, so nothing that answers taking Damage hears it - nor Undying Determination, Numb's halving), and Deal Damage sets their Life to its
  least as a Life Point reduction (a Health Threshold passed still breaks Apparel). "You are hit and take no Damage" (hit-unharmed) does
  hear it - our reading of "instead of receiving Damage".
- **Delayed and an Intervene** (the owner's, 2026-12-24): whoever takes the Wound Roll in an Ally's place takes no Damage either till it is
  detonated; the Imminent is theirs. **A Delayed Technique that won a Duel** holds its Damage all the same, though the winner "does not count this
  Attacking Maneuver as having hit".
- **Reflect** (confirmed by the owner, 2026-12-25): of a Signature Technique thrown back, only what is its Wound Roll's goes with it - its Condition, Sustained and the
  rest say "an Opponent", and it is usually thrown back at its maker or an Ally of theirs.
- **Minion Mark (1)** (the owner's, 2026-12-25): the Minion does have Reduced Momentum for being knocked through a Health Threshold by it.
- **True God of Power (5)** (the owner's, 2026-12-25): against an attack whose Damage Category "cannot be reduced by any means" it does nothing. The Soak Value is doubled
  only where the Category was Standard to begin with.
- **Injury Transfer** (confirmed by the owner, 2026-12-25): the Life Points you swap down are your own doing - Reduced Momentum where they cross a Health Threshold, its
  text waiving only the Steadfast Check. **Shapeshift**'s Vehicle or Weapon destroyed takes 1 Break Value and gives no Reduced Momentum: it is not your doing.
- **A hit for no Damage is still a hit, with its button** (the owner's, 2026-12-24): "No Damage" on the card, for the one hit to press - not settled
  by itself, since a Re-do Wound may still make it Damage. Not for one an Ally stood in front of, nor a Vehicle.
- **What answers the Damage is in Deal Damage** (the user's, 2026-12-12: "los efectos del daño aparecen en el apply effects después",
  the same card's Deal Damage button - no new card): Undying Determination (1) (halved) and Incorporeal (1) (none) are boxes of its
  "Before the Damage", with Hyper Resilience - not a window each as the Wound is rolled. Set
  Automatic (Incorporeal's is, by default), they answer by themselves as before. The attacker's own after the Wound - Feral's Unhinged,
  Offensive Design (4), Giant Gene (4), Colossal Demon (4) - keep their window (the user's, 2026-12-12: "ventana aparte esta bien").
- **Intervene only for an Ally** (the rule's own words, "between your Ally and the Character who used the Attacking Maneuver"; Giuliano's
  Claude, 2026-12-06): chat.mjs shieldableTargets asks `areAllies` - an Opponent is never offered it, a Minion is for its Master (not a
  Duplicate). **A Modifier Maneuver's Ki is on the attack window's Ki and Capacity** (our reading, 2026-12-06): paid apart from the attack's
  price (payModifiers), so the Ki Point Cost box stays the Attacking Maneuver's own.
- **Re-do effects** (the owner's, 2026-12-05): the one hit's **Reroll leaves the card** for a gold "Re-do effects" beside the Effects'
  title. Clicked, the Effects are unticked and the Counter goes back to None; listed are the rerolls of the roll lost (Lucky, Earthling
  Resolve... of the Karmic Effects **only Karmic Boost and Karmic Chance**) and what defends again (Disarming Demeanor, Angelic
  Defense, Majin Mishaps, Alternative Warrior Race, Perfect Defense, Law-Defying Battle, Cunning Dodge, Instinctual Dodge, Artful
  Strike on a Parry - no longer buttons on the card). The window's own button (Ready, "Re-do" in that mode) does it there and then;
  still hit, the card is as before and Apply effects still there. Power Flare: its Wound Roll is made there, before the attacker's (the site's text, 2026-12-23) - the window's button says Roll Wound, and it is not taken back; what rerolls
  it comes with the attacker's Wound, as before. **The Wound Roll
  waits on everyone hit applying effects** (None included), no longer on rerolls - only on those with something there to choose. The
  attacker keeps the card's Reroll; Clash cards and lone Checks keep theirs; the Damage stage's rerolls wait for that stage.
  **No Re-do after a Willing failure** (the owner's, 2026-12-10): a defence failed on purpose is not re-done - no rerolls, no defending
  again, and the Wound Roll does not wait on it.
- **The attacker's Wound Roll window** (the owner's design, 2026-12-10): Declare Defense's and Apply effects' shape. Left: **Hit** - each
  hit with their defence and Damage Category (a Guard's step said), their "Wound - x" **only to an Observer of theirs**, else just the
  Category; each missed. **Additional Strikes** (Combination) **rolled inside, first, as Roll Wound is pressed** (Multiple Arms ticked
  there). **Strike again** - the attacker's Re-do, done at once: the Strike's Reroll (Karmic Boost and Chance), Homing, Focused Strike,
  Majin Mishaps, Evolved Right Eye, Artful Strike - their card buttons gone; with no one hit, a gold **Strike again** on the card opens the
  window for them alone. Right: the Wound and the pools, then Spend on this roll and the Effects. After the roll a gold **Re-do Wound** on
  the card: the Wound's rerolls and Bruising Wound. Kept on the card: Angelic Offense, Brawler, Suplex, Power of the Weak, Cyclone,
  Tremendous Warrior. The mockup's "x(T) [y]" for Spend on this roll is not built: those questions carry no Ki price to add.
- **The Damage window** (the owner's, 2026-12-10): no new window - the same Effects and the Damage expected, and **Divine Healing in a
  section of its own** ("God Maneuver"), apart from the ordinary Effects, there only where it is theirs (God Ki, its Domain, a use left
  this Round, its 2 Counter Actions) and closed where no Damage is taken; ticked, it is used once the Damage from an Opponent is taken -
  its Divine Ki and **its 2 Counter Actions** paid (the card's old offer charged no Counter Actions). **Divine Judgement is not a
  Counter**: an Out-of-Sequence Maneuver, it stays on the attack card with the other Out-of-Sequence offers.
- **Guard lowers the Damage Category one step, and says so** (the owner's, 2026-12-10: the step was right, only its label was missing):
  Apply effects' "Wound Roll - x" reads "Direct -> Standard (Guard)", its hover naming the step; **the attack card names it too** (the
  owner's, 2026-12-10): its head the Category the attack comes to (its own steps in, its Profile's on hover), and the line of one whose
  defence moved it "Guard: Direct -> Standard".
- **The Ki Point Cost box counts the Modifier Maneuvers' Ki** (the owner's, 2026-12-10, answering the second contributor's question):
  not only in their own row and the pools as left - the box reads "2(bT)+2(T) [8]" with a Called Shot ticked, each on its hover
  (maneuvers.mjs paintAttackCost; the pools still take them apart, never from the box).
- **The Declaration stage** (the owner's design, 2026-12-05 - replaces the Strike-time Ki check of 2026-12-04): an Attacking Maneuver
  an Instant may answer (Standard, in sequence, of one's own - use-maneuver.mjs `declarationStaged`) is declared in its window and its
  card posts in **Declaration**: nothing paid or counted (no Ki, Capacity, Actions, 1/Round or 1/Encounter, no declaration effects),
  the window's whole form kept on the card. Its foot: the **Instant** row, and **Make Attacking Maneuver** (its maker's author or a GM),
  which opens the window again as answered - Maneuver and Signature fixed, pools as they are now; **Declare is held, the reason in red,
  while it cannot be made so** (the first window too). Made, it is paid and counted and **the same card** carries on as the attack;
  **no Instant past it**. United Attack joined on a Declaration is kept and joined as it is made. Out of sequence, Reflect, an offer's
  attack: no Declaration, as before. **A withdrawn attack is Instantaneous Control, or the card simply ignored/deleted** - it took
  nothing; the attacker's other Maneuvers are **not blocked** while one is declared (the table polices it).
- **A [Triggered] row's box comes first** (the owner's report, 2026-12-04): ticked, taken. Its pick holds only the ways to take it -
  no "No"/"None" in it - and setting its pick or number ticks the box. **Its hover is the printed line of the effect that offers
  it**, not a summary.

## God Class Up (the owner's, 2026-11-28)

- **Hero is [Triggered, 1/Round]**, not the printed [1/Round]: asked as a Maneuver is paid in Divine Ki Points, once a Combat
  Round - not the first one by itself. The file's text says Triggered.
- **Going over the owner's characters (2026-12-22) - *my readings*:**
  - An Awakening is had, not a Transformation you are "currently in": Draining's Tier of Power Requirement does not count it.
  - A Parry is a Strike Roll of yours: Majin Mishaps (2) rolls it again. "Take no Damage from an attack that targets you" ((3)) holds for one that missed you by any defence, not for an
    Absolute Attack's half.
  - Enhanced Save (All) and Enhanced Save (Impulsive) in use together: 1(T) to every Save, not 2(T) to Impulsive ("Aspects that are shared are not duplicated").
  - "Enter the Zen / Apoplectic level": up to that level, as every named one.
  - Draining in God Ki: half of the Ki Points really lost, rounded down; none where it takes Life Points instead.
  - Surging left as the Encounter ends: no Fatigued.
- **Built from what was the table's (2026-12-22) - *my readings*:**
  - Explosive Fury (6) is settled once the turn's card is answered - or at your first Maneuver, or the turn's end, where it is not.
  - "No other Character has taken their turn yet" (Sparking Limit Break (5)): a Defeated Character's place, passed over, is no turn taken.
  - Desperate Hero (4) leaves you at the Threshold's own line less 1 (Critical at 139: 138), and comes after any other cut of the same Damage (this
    last confirmed by the owner, 2026-12-22).
  - Directed Anger (4): Determined for your defence too, not only for the attack Cross Counter hands you (confirmed by the owner, 2026-12-22).
  - Rampaging's Karma Point takes off the Compelled it has just given. Who Compelled is against is said, not enforced.
  - Rampaging's "Stress Tests become Urgent" changes nothing here: no Stress Test may be failed on purpose.
- **Divine Aura (2), Cosmic Flow (3)** - a Ki Point Cost paid in Divine Ki 2(T) lower - never bring an Attacking Maneuver under its Minimum Ki Point Cost (the owner's, 2026-12-22).
  God Class Up's Hero the same, for an attack - *my reading*.
- **In the Realm of Angels (2)** "remove a Combat Condition" takes 1 stack of it (the owner's, 2026-12-22).
- **Completion of Ultra Instinct (2)**: its 1/4 is of the Maximum Life and Ki Points without the Transformation (the owner's, 2026-12-22).
- **Elite with Godly Training (4)** (Godly Powers): one after the other. Godly Training (4) halves the Ki Surge's Ki for as many Divine
  Ki Points; Elite then gives 1/2 of the Ki Points actually regained - the halved amount. A Ki Surge of 40: 20 Ki, 20 + 10 Divine Ki.
  (chat.mjs takeSurge asks Godly Training before it fires `ki-surge` with what was regained.)
- **"If you would lose stacks of Power"** (Withdrawn Aura (5), Initial Power (4) - the owner, 2026-11-28) counts every way they go: run out
  by their clock, spent on an effect, or taken off by one (durations.mjs edgeReached and registerPowerLossHooks). Initial Power's own
  exception - Overflowing Power (2)'s spending - stays.

- **Durations** (the owner's, 2026-12-27): a Combat Encounter ending ends every duration, those waiting for a turn too - Undying Determination (3)'s "Life Points are reduced to
  their lowest value" with its own; a Combat Condition had from two effects stays till the later duration ends.
- **Health Threshold Penalties** (the owner's, 2026-12-27): what a failed Steadfast Check takes off the Stress Bonus is one of them, so whatever ignores them all ignores it too (Under
  Pressure and Fused Transformation (3) name it so).
- **Answers of 2026-12-27** (the owner's), to the readings the review asked about - run in tests/owner-answers.mjs:
  - **Slowed**: 1/4 of the whole Speed for each stack (three quarters, a half, a quarter left). **Pinned**: 1 Action, the Counter Actions as usual.
  - **Unleash It All (5)**, **All-Out Super Saiyan (7)**: the Superior State once the Power Up offered is used (`offerPowerUpInto`).
  - **Multi-Type Master (1)**: the Foundation of the new attack. **Inspiring / Overwhelming Transformation (2)**: the Legend Realized roll itself is used, its healing forgone.
  - **Exhausting** on passing to another Transformation that is no exception to it: that one is left too, back to the Normal State - but not one with the Natural Aspect.
  - **God Finisher** is not one of the Signature Technique Maneuver's uses in the Round.
  - **A price "for each Action spent"**: what is taken off it is taken off once (Diving into Instinct (3) on a Divine Pulse).
  - **Unleash Dormant Power**: the Stress Bonus is added by itself, for that Transformation Maneuver and then until the Transformation entered is left.
  - **Breaker**: 1/4 more of the Damage after the Damage Reduction. **Shifting Buddy** as a Weapon: a Called Shot hits the Weapon; the Buddy cannot be aimed at.
  - **Two Health Thresholds passed at once** are two: Held Breath, Apparel and Natural Armor lose for each.
  - **Combination** against one who rolled nothing (the Guard): measured against 0, so every additional Strike lands.
  - **A Strike Roll made again** (Combination, Homing, Focused Strike, Majin Mishaps) scores its own Critical or Botch, answered as any; Profile Focus (2) makes it Critical too.
  - **A State had while in a Transformation** stays as the Encounter ends, for as long as that Transformation is in use.
  - **While charging an attack**, no other Attacking Maneuver, out of sequence either (the Exploit's Basic Attack). A Standard Maneuver made out of sequence is no Standard Maneuver for
    that once, so it may be used - a Power Up. Nor a Duel begun with another: the one charged, its Energy Charges with it, or a Power Duel, which uses none (the owner's, 2027-01-01).
  - **Energy Charge**, "through either the Basic Attack Maneuver or Signature Technique Maneuver": those two alone are offered, no Tail Attack, Throw nor God Strike (the owner's, 2027-01-01).
    *My reading:* nor Divine Attack ("as if this was the Basic Attack Maneuver"), nor a Warrior Buddy's Technique, thrown through the Buddy.
  - **The Exploit** is offered by distance, as the Maneuver's line says. *My reading:* the Movement's is offered to those in whose Melee Range you are or were this turn, whether or not you
    leave it; the Triggered Maneuver's "Sphere AoE", which names no size, is a Standard one.
  - **A Vehicle** destroyed, or whose Pilot is Defeated: as with no Pilot.
  - **Free Flowing Stance (2)**: the Stance user's Tier of Power as it is, a Transformation's with it. **Injury Transfer**: up to the Ally's Maximum Life Points, no more.
- **Combat Recovery** with Actions of the Watcher (3) and Incessant Monologue (2): both 1/2 Surgency, added (the owner's, 2026-12-27).
- **Insult**: the Impaired and the Compelled both end at the end of your next turn (the owner's, 2026-12-27).
- **Construct**'s "Life Points from the effects of Talents" (the owner's, 2026-12-27): only what gives Life Points themselves, as Diehard's for each Power Level. The Racial Life Modifier
  is another value that more Life comes of; a Talent that raises it is not doubled.
- **Copyman (2)**: its Racial Life Modifier never gives Life Points (the owner's, 2026-12-27).
- **All Out**, "the amount of Ki Points spent cannot exceed your Max Capacity" (the owner's, 2026-12-31): the limit is the Ki Wager's alone - the attack's cost is apart from it, and what an effect adds
  unpaid (Blazing God (2)) is over it. Paid from the pool its chip says, Divine Ki too (maneuvers.mjs `allOutWager`).
  - Made while Piloting a Vehicle: "set your Capacity to 0" is the Pilot's, the Vehicle's left as it is (the owner's, 2027-01-01). What it wagers is the Vehicle's Ki Points, up to
    the Vehicle's Max Capacity, as the Vehicle pays its Pilot's attacks (the owner's, 2027-01-01).
- **Critical Wound (1) with Barrier Blow** (the owner's, 2026-12-29): "Roll your Base Die twice for any Wound Roll and use the highest result" goes for the additional Base Die too -
  each of the two is rolled twice, the higher kept (chat.mjs `baseDieFormula`, `woundDice`).
- **Archetype Focus (2)**: once an attack, however many of its rolls are Critical (the owner's, 2026-12-27).
- **Telepathy**'s Passive (the owner's, 2026-12-27): while the one who has it stands in the Melee Range of a Character they are linked with, both get the 1(bT) on their Defense Values -
  the other too, with no Telepathy of their own. Each once.
- **What a Signature Technique does to its user "after" it** (Backlash, Stat Drain... 2026-12-27): an attack cancelled (Divine Counter, Time Reversion) was not concluded, so none
  of it (the owner's); one lost in a Duel, tied or escaped was (*my reading*). The Duel's initiator the same,
  won or lost (the owner's, 2026-12-27): "as if you had used your Initiating Attack" - tied or escaped too, *my reading*.
- **As the Encounter ends** (the owner's, 2026-12-27): God Bind, Time Lag and Time Prison end with it. **Somebody gone from the Encounter**: what they had on others, till a turn of theirs, ends with
  the Combat Round.
- **Dedicated Spotter (3)** (the owner's, 2026-12-27): the Ally ticks the Called Shot and its area in their window, and the Spectator makes it one without the Action.
- **An attack's Clashes** (Majin See, Majin Do, Stealth Strike (2), Surprise Tactics - the owner's, 2026-12-27): made too at those its area catches later, as part of the same use.
- **Natural Armor** loses 1 Break Value as its owner is knocked through a Health Threshold (the owner's, 2026-12-25). *My reading:* with Apparel worn over it, that piece loses it
  instead - "it only applies to the Top Layer".
- **Need for Revenge (1)**: the first time in the Encounter that you are knocked through any Health Threshold, and the first time each Ally is Defeated (the owner's, 2026-12-25).
- **Mind Power ~ Ki (4)** "for any reason": an Ally's healing through Will to Survive too (the owner's, 2026-12-25).
- **Flow State** (Pure Progress), as written (the owner's, 2026-12-25). *My reading:* it is left as Ki Points spent or lost go down under 1/4 of the Maximum, not as the
  Maximum goes up past them (a Form entered); of two or three Combat Rolls tied for the fewest Progress, the player picks.
- **Character Collision** - *my readings*: what doubles or halves the Damage (Launching, Sudden Stop) is the moved one's alone; gone out of the way, the one moved may still hit something else;
  from the Battlefields tab nobody is taken to be behind it, so the Counter Action stops it with no Clash.

## Adversary Transformations (the second contributor's owner, 2026-11-28)

- **Melee Range is the adjacent Squares** (the 8 around you): the predicate `opponentInMelee` (conditions.mjs).
- **"You may use your Force Modifier to calculate your Speeds instead of your Agility Modifier"** (Archetypal Bruiser (1)) takes
  the higher of the two by itself: the Slot `speed.byForce` (actor-character.mjs), no choice on the sheet.
- **"Double it again"** doubles what was already doubled: Pain Addict (1)'s +1 is +2 below Injured and +4 below Critical.
- **Spending Adversary Actions for one thing each** (Stable Foe (6), a Combat Condition stack each) asks how many at once and does
  that many: the verb `shedForAdversaryActions` (moments-runtime.mjs).
