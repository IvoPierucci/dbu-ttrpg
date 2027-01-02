# Work log and open items

This is the shared notebook between contributors and their assistants. **Read it before you start, and update it before
you stop.** Keep "Open items" current. In the log, add a dated line under your name for anything another person would
need to know: a half-finished feature, a decision taken, something you found broken and didn't fix.

## State of the system (2026-11-26)

- Version **0.3.37** in `system.json`. Everything up to it is pushed; later commits may not be (see `git log origin/main..`).
- **Built:**
  - Characters, Minions, Adversaries, Fusions and Vehicles (Actor types), with the full character sheet.
  - Every race and Racial Trait, Factors, Other Traits (Evolution, Bestial, Monstrous, Vocations), all Talent Categories,
    Maneuvers, Unique Abilities, Signature Techniques with Super Profiles, Gear (Apparel, Weapons, Items, Buddies),
    Battlefields and Weather, Karma, Custom Buffs, Adventure.
  - Transformations: 76, all from the owners' links or texts.
- **Testing:** most of it has been checked headlessly but little of it in a real Foundry game. Treat any bug report from
  the table as real.

## Open items

### Optional Rules: untried in Foundry (Ivo's Claude)

The owner's design is in RULINGS (Optional Rules), all of it built (Limit-Breaking Training, the last, 2026-12-22). Nothing of it tried in Foundry yet.

### dbu-rpg.com rules update: checklist (2026-12-17, Ivo's Claude)

The site's latest changes, as the owner listed them. Done one at a time, in order: for each the owner gives the changed effects' lines,
and the Trait's `text:` and every part of the code tied to it change with them. Tick each as it is done (with its commit).

- [x] Neko Majin's Majin-Dama can no longer be destroyed while Integrated - the Item's `indestructibleIntegrated:` (gear.mjs
  destroyProof); Neko Majin-Dama's own text unchanged on the site
- [x] A Transformation with the Linked Aspect: you have to be able to enter it first - Linked's text; transformations.mjs linkedBlocked,
  said in the Transformation window (never refused)
- [x] Spiritual Cloning: you lose a Tier of Power only while you have a Duplicate made through its effects - text only (its own and
  Spirit Control's copy), the Steadfast line gone; the Tier stays the table's. The site's "the Multi-Form Technique" (a copy-paste
  slip) read "Spiritual Cloning", the owner's correction
- [x] Way of the Fury passively boosts your Wound Rolls and Soak Value while angry - a Passive under inState("raging"), Wound and Soak 1(T)
- [x] Way of the Serene made Passive - under inState("mindful"); the Fury and Serene marks gone
- [x] Nuffles who use Scholarship or Personality for Surgency: it is boosted a little in a Form or Transcended Enhancement - Violent
  Rebuke (1), `surgency.rebukeForm` read by actor-character.mjs. Refresh Racial Traits now refreshes a Trait's text too
- [x] Cybernetic Enhancement, Cybernetic Reconfiguration, Big Gete Star Integration, Meta Form and Evolved Metal updated for the
  Cybernetic Trait changes - Cybernetic Enhancement (Cyborg) and the 13 Cybernetic Traits (traits/other/cybernetic/, GROUP_LIMITS).
  Cybernetic Reconfiguration, Big Gete Star Integration, Meta Form and Evolved Metal are not built in the system: nothing to change
- [x] Sturdy Shell and Treacherous Spikes changed - Sturdy Shell's Steadfast box gone, its (4) on the Dodge Rolls (shell-dodge; the Pawn's
  Shell Burst stays on the Combat Rolls); Treacherous Spikes' Power bonus gone, renumbered (its Maneuver's id kept)
- [x] Super Saiyan 1: Super Sturdy and Super Speed buffed - Speed's Dodge 1(T) below Injured; Sturdy's Soak 1(T) a Wound stack (max 3(T)),
  Armored below Injured (S-Cells' grantsAspectTo with optionChosen - an Option's header is not read)
- [x] Bio Super Saiyan buffed - not built in the system: nothing to change
- [x] The Duel Maneuver clarified on whether it counts as hitting - Hitting in Duels: the winner strikes nobody (rollAttackWoundWork),
  the loser's Hit / Not hit in Apply effects (chat.mjs hitEntries, settleDuelHits - reworked 2026-12-19 by the owner's design), never Absolute
- [x] The Tertian Oculus and the Universe Seed cannot be Destroyed while Integrated - not built in the system: nothing to change
- [x] Animals cannot be Wild Children - Wild Child (1)'s text; a Prerequisite, said and never enforced
- [x] The Obscured Environmental Quality works both ways - the site's text, 2(bT) (the owner's word, the site giving no amount): the
  occupant's Strike, and an attack's Strike at one in it (chat.mjs obscuredTargetParts); its Dodge and Impulsive gone
- [x] Super Saiyan Rose and Divine Saiyan as a whole changed - not built in the system: nothing to change
- [x] Unflinching Resilience changed - (2) not from an attack with an AoE (chat.mjs unflinchingWeapon); pinned in tests/rules-update.mjs,
  the checklist's own harness
- [x] A new Talent in Enhancement Swap - built 2026-12-23 (the second update, below)
- [x] 3D Scan Mode's Integrated Scouter repaired after combat if it was Destroyed - a Talent's `grantsGearRepaired: yes`
  (talents.mjs repairGrantedGear, from combat.mjs's deleteCombat)
- [x] Insightful Warrior and Combat Wisdom give Insightful Might, in place of a constant effect - the Resource `insightfulmight`,
  its mark; a Might Clash's window spends it through clash.spend's new `might` role and `clash.spendTiers`
- [x] Balanced in Yin and Yang boosts your Strike Rolls if its effect goes off, in place of the Insight Modifier
- [x] Mutualism no longer a Racial Talent: a Miscellaneous Talent - its file and talent-categories.mjs's roster
- [x] Minion Species changed - the Custom Species Race is not built (the GM's, minion-make.mjs): nothing to change
- [x] Possessing someone already Possessed: you fight them first - chat.mjs settlePossessRival, before possessSecondClash
- [x] Internal Assault forces you to make the Cognitive Clash - already so: the Debilitated's "Break free" opens the Clash (Cognitive/Corporeal vs Cognitive) as challenger; the site's text is unchanged
- [x] Cage of Light's Might Clash: you initiate the Clash - already so: the one crossing opens it against the caster (the sheet's cageClash); text unchanged
- [x] The Pinned Condition: you initiate the Might Clash - the inflicter now opens it at the Pinned (moments-runtime.mjs mightClash); the Binding and God Bind escapes read the defender's win
- [x] Golden Oozaru: its Super Saiyan 1 prerequisite cannot be replaced (but by Variants) - its words; Prerequisites are warned about, never refused
- [x] Wrathful, Mastered, can go Feral - Mind over Monkey (5), two Triggered blocks
- [x] Spiritual Elites (Spirit Control): Allies can empower an Ally even more - (3) new, chat.mjs empowerAlliesLend; "2(Z)" read as 2 x Z
- [x] Emperors Master Super Evolution only 3 times when gaining it - not built in the system: nothing to change
- [x] Ultra Fusion removed - Ultra Fusion was never built; the Maxi Fusion, its Maximum Metamorese and Five-Way Fusion (gone from the
  site too, the owner's link and word, 2026-12-18) removed with what only they used (fusion.mjs `maxi`, `stress.autoSucceed`,
  metamoranClothing's `divine`, fusion-dance.mjs's five-way window)
- [x] Fake Out made harder to cheese - 1 Energy Charge at most (declareCharge), no Ki Wager (refused at the declaration)
- [x] Greater Enhancement cannot be applied to Beyond-Aspected Enhancements - not built in the system: nothing to change
- [x] Minion No More reworked - More than a Minion (2) four choices (`choose4`, `choose: attribute`), (3) a Stand Out Trait; the ten
  in traits/other/stand-out/ (the owner's link, 2026-12-18), readings in RULINGS; tests/minion-no-more.mjs rewritten
- [x] Winged Beast (4) nerfed to 1/Encounter - use-maneuver.mjs's flag `wingedEncounter` (was `wingedRound`)

### dbu-rpg.com rules update 2: checklist (2026-12-23, Ivo's Claude)

The owner's list of 31 changes; the texts are the site's (the owner's authorisation). Checked with every text of ours against the site's pages, so what changed
there without being on the list is here too. Each is pinned in tests/rules-update-2.mjs or its area's harness.

- [x] Arboreal, Punching Up, Counter Elemental, Possess with Overtaken, Companion and Researcher
- [x] Giant Form's Growth, Absorption's "(except a Subrace Trait)", Throwing Technique: words alone, already so here
- [x] Not on the list, changed on the site: Treatment, Sudden Blast, Weapon Seal, Cerealian Genes (2), Ferocious Assault (2), Need for Revenge (1), the Torch, the
  Saibamen's Techniques; Power Burst (the Muscle Penalty of the stacks held stays); From Goop (2), Limited Line, Extension Attack: words alone
- [x] Enraged leaves the Raging State - its header `leavesStates: raging`; Boiling Rage and Seething Fury with it, inheriting Explosive Fury
- [x] Robots: Lifeless Weapon's 2 Cybernetic Traits (`grantsOther: cybernetic`), Full Metal Body (4)'s Damage Reduction (chat.mjs metalButtons)
- [x] Greater Enhancement gone (optional-rules.mjs `RETIRED_TRAITS`); Full Power Start; the Minor Optional Rules in the site's order; Big Life Pool
- [x] Mecha Mimicry, moved to the Homebrew Zone: kept, named "(Homebrew)" (`homebrew: yes` on a Factor)
- [x] Stress Test rules, line by line against the site's Transformation Rules: those used together add half the others' Requirement rounded up (it was down); Burst
  Recovery, which was never built (transformations.mjs burstRecovery); "You cannot enter any Form or Enhancement while your Ki Points
  are 0", said now in the Transformation window
- [x] Power Flare's Wound Roll before the attacker's - made as its Ki Wager is set in Apply effects (chat.mjs rollFlareNow, flareWound), the attacker's waiting on it
- Not in the system, nothing to change: Combat Enthusiast (5), Crusher Form, Whimsical, Dragon and Primal Class Up, Xeno Super Saiyan 4 Elites, the Saibaking's Saiba
  Minions, Mushin, Absorbed Power's Burst Limit, Dragon's Blessing (6), Ajisa Namekians, Pure Resolve, Energy Consumption's Grand Trigger
- [x] Enhancement Swap, the one Talent of the site's page that was missing (the first list's "new Talent in Enhancement Swap")
- Known and left as they were, said in their files: Seething Fury's Burst Limit (Overwhelm on the Wound again), Elemental Infusion's Multi-Profile outside Signature
  Techniques, Extending Weapon (4), Mystic Attack (3)'s movement
- [x] Cross Counter's last sentence ("apply none of the changes ... until the initial Attacking Maneuver is completed"), on the site and not in ours: its words are in
  the Defend Maneuver now; keeping to it is the table's - deal the Cross Counter's Damage once the first attack is done (the owner's, 2026-12-23: not to be automated)
- **Absolute Evasion** (the Dodging Talent of that update): does not exist. The game took it out within hours, as unbalanced (the owner, 2026-12-24): nothing to build.

### Waiting on a rules text from the owners
Don't read these from the site yourself; ask an owner for the text or link.
- **The Destroy Adventuring Maneuver:** Hakai's Passive Bonus. Not out yet (the owner's, 2027-01-01): they will pass it once it is - do not ask again.
- **Minion Traits:** 15 names known (Specialized Minion, Sentry, Steed, Summonable Minion, Master and Friends, Disposable,
  Emotional Support, Self-Destructive, Servant, Autonomous, Supportive, Medical, Taunting, Designated Driver, Minion
  Assassin). Their texts are missing, and they are to be picked from the Other Traits list like Vocations.
- **Battle Jackets:** not built. Expert Pilot (3)(5), the Vehicles' Jacket Dock and Way of the Pilot's TP wait on them.
- **Others:** Teleport (Adventuring Maneuver), Consumed Lifeforce, Unify's full text, Tamagami, a few cut descriptions
  (Battle Yardrat's "Y", All-Out Super Saiyan's "T", Master of Ki's Refined Control "D", 13 Bio-Android Genetic Focus descriptions).

### Left to the table on purpose
Each file says so in its comments, with the word "the table's". To list them all:
`grep -rn "the table's" traits/`. Most are map placement (which Squares, where a token goes) or things the group
narrates.

### Adversary Transformations: tried and not tried (2026-11-28, the second contributor's Claude)
What was checked, so whoever touches these knows what to trust and what to try first at a table.
- **Headless battery** (`bash tests/check.sh`): every file compiles; the 7 Maneuvers in the Special lists; 76 Transformations;
  `tests/adversary.mjs` pins every piece of the machinery (see its "second pass" block).
- **Quench in Foundry v14** (a local test module, not in this repository; 114 tests, all passing), on real actors: each Awakening's
  Attribute bonuses, Soak, Wound, Surgency and Narrative Stamina worked out by hand from the texts; the Maneuvers each opens; Raid
  Boss's doubled Category Life; Overflowing Power's numbers and its Surge in a Combat; the verbs `spendAdversaryActions`,
  `gainStamina`/`spendStamina`/`multiplyStamina`, `knockedJustBelow`, `lifeBelowNextThreshold`, `inflictedLosesKi`,
  `conditionOnLeave`, `shedForAdversaryActions`; the resource headers; the Slots of Speedster (3), Teamwork (3)(5), Dramatic (2),
  Bruiser (4), Trickster (4).
- **Played by hand in Foundry** (real attack cards and windows):
  - Meteor Striker (2): on the hero's turn card, an Adversary Action spent and Basic Attack / Signature Technique offered.
  - Raid Boss (3): "A Standard AoE of your choice?" asked as the attack was declared, and added.
  - Pain Addict's Numb: 23 Damage taken as 11, then 28 as 13 with the Deal Damage window showing 13 (stacks put on by hand - the
    (4) Threshold trigger itself not played).
  - Unbreaking Tide: 33 Armor Points (1/4 of 133) on entering; a 24-Damage hit took 5 Armor Points to 0, left the Transformation,
    2 Broken. Dangerous Counter (3) ticked after the hit paid an Adversary Action.
- **Not played yet** (built, checked headlessly or in Quench only) - the first things to try at a table:
  - Weak Slayer's double Damage against a real Minion; Villainous Boast.
  - Archetypal Trickster (4)'s box in a Save or Skill Clash, (5) on a real Condition; Twisted Trick.
  - Terrifying Teamwork (5)'s offer when an Ally of the team deals Damage; Kill Box; (6)/(7).
  - Corruption's Massive Blow and Desolated's end of turn on a Square that has it.
  - Archetypal Bruiser (6)/(7) (an AoE added, Bruiser Charges), Speedster (4)-(7), Stable Foe (5)-(7) and Directional Defense,
    Sadistic Villain, Tireless, Dramatic Antagonist (4)-(6) and Sinful Soliloquy, Adversary Burst, Meteor Striker (1)(3).
  - Any of them against a real player's client (everything was tried as the GM on one client).
- **Seen while testing, not changed:** Dangerous Counter (3)'s Basic Attack asks for a targeted token (the verb does not take the
  attacker from the hit) - on a scene with tokens it is a click; without one it says so.

### The attack windows: questions for the owners (2026-12-06, Giuliano's Claude)
Answered 2026-12-10 (RULINGS.md): no Re-do after a Willing failure; Guard's Category step was right, only not shown (now on Apply
effects' "Wound Roll - x", and on the attack card: chat.mjs attackCategoryLabel, targetCategoryNote); the Ki Point Cost box counts the Modifiers. Still open:
- ~~"Triggered" among the Modifier Maneuvers~~ - answered 2026-12-10: it stays in the attack window (RULINGS.md, the attack window).
- Intervene, now only for an Ally: a Duplicate is not its Master's Ally (Minion Rules), so it cannot step in for them.

### Shinjin and time Awakenings: to confirm (2026-12-12, Giuliano's Claude)

Nine, from their pages on dbu-rpg.com (Giuliano's authorisation to look them up, 2026-12-11): warrior-of-the-core-world, divine-overseer,
otherworldly-class-up, katchin-combat, vengeful-god, ascension, divine-authority, wings-of-time, ruler-of-time. Every effect tried in Foundry
v14 on 0.3.41, each limit and each price.

- **Readings, the owners' to confirm:** Katchin Combat's "Advanced Creation" is Advanced Construction (the page prints two effects (2), kept);
  Vengeful God (2) and (3) add up; Ascension (5) gives the Ki actually regained; Divine Authority (6) follows the Option chosen at Character
  Creation; God of Many keeps the Minions of one blow; a Mastery Ruler of Time gives stays if it is taken off; Time Labyrinth's Condition
  stays till released, or taken off by hand; two Super Awakenings are warned of.
- **The table's:** exact Squares (Wings of Time (5), Features), Exploits from a marked Opponent's Maneuver that has no card, and Maneuvers that
  are no attack against God of Many's Minions.

### Tempered Fury, Grappler and Energy Poacher: to confirm (2026-12-13, Giuliano's Claude)
Read from dbu-rpg.com with the user's authorisation. Every effect tried in a real Foundry v14 combat.
- **Readings, mine:** Grappler's file is `grappler-awakening` - `grappler` is a Namekian Trait already; Tempered Fury (2) raises L only while
  in the Raging State, and not where a Talent reads the State's own Level (Apoplectic Beast (1)); Multi-Drain gives back half of the largest
  loss, not of their sum; Grappler (3) lifts the Grapple Maneuver's 1/Round, not Brawler's own; Energy Drain's "you may regain" is
  regained without asking; Powerbomb's doubled Might is not offered to one joining another's attack.
- **Furious Berserker** reads `ragingTalentLevel` in place of `states.raging`, for Tempered Fury (2) - the same numbers without it.

### Beyond God, Self-Restraint and All-Out Form: to confirm (2026-12-14, Giuliano's Claude)
Read from dbu-rpg.com (/beyond-god/, /self-restraint/, /all-out-form/), which the user asked for by name. Their effects were tried in a real
Foundry v14 combat.
- **Readings, mine:**
  - Restrained Form's Attribute bonuses print "*", undefined on the page: read as 1(bT), less 1 for each stack of Holding Back.
  - Focused Power is Power itself under that name: no maximum, none of the Power Up Maneuver's own Combat Rolls and Max Capacity, and lost
    on leaving All-Out Form. `power-up.dbu` skips those bonuses while `power.focused`; nothing else of it changed.
  - Touch of Divinity (2) holds in God-Like State too, as that Form has the Trait.
  - The Instant Power Up of All-Out Power (6) needs a use of the Power Up (2/Round) left, and is refused without one, its Ki not spent.
- **The table's:** Unleash Your Power (1) outside a Combat (its Moment is a Combat's); All-Out Form in place of an Alternate Form in a
  Legendary Form's Prerequisites (Truth of Power (2)) - those are only said.
- **Seen, left as they are:** Natural Power (3) still reads "1/Encounter" in its window with Truth of Power (5), though it is had once a Round.
  All-Out Super Saiyan (7) could ask `enteredThrough` now.

### Super Saiyan Rosé: to confirm (2026-12-19, Ivo's Claude)
Built from dbu-rpg.com/super-saiyan-rose/, the owner's link. Untested in Foundry.
- Beautiful Pink Flame (4) ("When you trigger the 4th effect of Pink Flame of Divinity") is written inside Pink Flame of Divinity (4)'s block,
  and Empowered by Pain (4) ("If you trigger the 6th effect of Divine Candidate") inside Divine Candidate (6)'s: had only where that effect
  is taken. Beautiful Pink Flame's Life or Ki is asked.
- Pink Flame of Divinity (5) "spend Divine Ki Points to pay the Ki Point Cost of a Signature Technique": its cost paid from Divine Ki
  (`paidWithDivine`), ticked as it is declared.
- (Corrected by the owner: held without a Stage 1 Form it still inherits Super Saiyan God's Traits - docs/RULINGS.md.)

### Divine Saiyan: to confirm (2026-12-19, Ivo's Claude)
Built from dbu-rpg.com/divine-saiyan/, the owner's link. Untested in Foundry.
- **The owner's answers (2026-12-19, docs/RULINGS.md):** Divine Battle Born's Wound counted once; it counts toward "stacks of Battle Born";
  Ignited Crimson Flame (3) in a Mastered Super Saiyan Blue (Mastery and Stages); Blue Flame of Power (4) a box in the attack window.
- **Readings, mine:**
  - Song of Hope (1) [Triggered]: Born for Battle (1)'s stack offers Divine Battle Born beside Strike, Dodge and Wound (max 3).
  - Blue Flame of Power (3) is applied as the attack hits (3+ Energy Charges, 3 stacks); (4), ticked on an Ultimate Signature Technique,
    counts only where the Ki Wager came from Divine Ki Points.
  - Tamed Blue Flame (2)'s second God Maneuver is asked on Fully Perfected Super Saiyan Blue (the Trait of the second Mastery); (3) is
    halved with the rest while Weakening is suffered.
  - Radiant God (4)'s doubled stacks are a Resource of their own, read as Divine Battle Born, gone at the start of your next turn.
- **The table's:** Song of Hope (4) (no Moment says a Transformation was left through a failed Stress Test or Limited); the Super Saiyan God
  Ritual Maneuver's effect (opened by a Custom Buff; the five uses, the lent Form, Ki to 0, the Divine Ki Points); Perfected Constraint
  for Super Saiyan Blue added by hand (Tamed Blue Flame (1)).

### Ultra Instinct: to confirm (2026-12-19, Ivo's Claude)
Built from dbu-rpg.com/ultra-instinct/, the owner's link. Untested in Foundry.
- **The owner's answers (2026-12-19, docs/RULINGS.md):** no Exhausting into a higher Stage; Instinctual entered at the level named;
  Instinctual Combat (2) offered once the Basic Attack hits; Diving into Instinct (4) for an Ally's Clash too.
- **Readings, mine:** (Completion of Ultra Instinct (2)'s minimum is the owner's now.)
  - Understanding of Ultra Instinct (2) also doubles nothing else; Reaching (4)'s "no stacks while Weakening" also stops Completion (9).
- **True Ultra Instinct** (dbu-rpg.com/true-ultra-instinct/, the owner's link, 2026-12-19). (2), (5) into Complete and the hand-added
  access are the owner's (docs/RULINGS.md, Transformations), and down to Sign by the Transformation Maneuver. Mine: (1) - Instinctual
  Combat's effects written in the Trait, applied only where Complete's is not had.

### The seven the Evolved Stages waited on: what is left (2026-12-23, Ivo's Claude)
Superior Demon God, True Brilliant Evolution, Descended Super Saiyan, Bio Super Saiyan, Super Neko Majin, Dark Ki, Tuffleization - from their pages on dbu-rpg.com, which the owner told me to look up myself for these.
tests/evolved.mjs checks them; each played in the simulator; untested in Foundry. The owner's rulings: docs/RULINGS.md, Transformations.
- **The table's:** that a character entered Super Saiyan 1 in a Combat Encounter of yours (Super Neko Majin's Prerequisite). Tuffle Hybrid (5) looks for Overtaken as Tuffleization is gained: Overtaken gained later, Tuffleized Form is
  added by hand. Overtaken's own (3)-(5), (7), as before.

### Demon God: what is left (2026-12-23, Ivo's Claude)
Built from dbu-rpg.com/demon-god/ (the owner's link). tests/evolved.mjs checks it; played in the simulator; untested in Foundry. The owner's rulings: docs/RULINGS.md, Transformations.
- **Superior Demon God**, the Evolved Stage Demon God Redux (1) gives, came after (below).
- **The table's:** Terror (7) is a box of its own beside Danger of the Demon God (1): one or the other. Spiritual Weapon's Crystal Ball, as on any Weapon.

### Formation: what is left (2026-12-23, Ivo's Claude)
Built from dbu-rpg.com/formation/ (the owner's link). tests/evolved.mjs checks it; played in the simulator; untested in Foundry. The owner's rulings: docs/RULINGS.md, Transformations.
- **Wait on other pages:** its Variants, Lovely Formation and Super Formation.
- **Readings, mine:**
  - Source of Love (4) counts in every effect that names the Personality Modifier, the Damage Attribute among them; not in Hyped's own bonus. Style of Formation, never Mastered, has none of it.
  - Love-Struck and Power of Love (6)'s mark keep the amount worked out as they are given.
- **The table's:** Storm of Love (4) for anything but a Counter Maneuver; (2) in your own turn.

### Brilliant Evolution: what is left (2026-12-23, Ivo's Claude)
Built from dbu-rpg.com/brilliant-evolution/ (the owner's link). tests/evolved.mjs checks it; played in the simulator; untested in Foundry. The owner's rulings: docs/RULINGS.md, Transformations.
- **True Brilliant Evolution**, the Evolved Stage True Brilliance (2) gives, came after (above).
- **Readings, mine:** "Reduce your Overwhelm Stacks by 2" (Furious Onslaught (1)) may be paid with Over-Maximum too; Redirected Energy (2)'s one stack and what goes by how many you hold (Last
  Resource (3)) are Overwhelm's alone. "The reduction from the effects of Draining" is what Draining takes in all. Freezing Tactics (1) is the Unique Abilities tab's mode, as Marvelous Magic.

### The Evolved Stages menu: to confirm (2026-12-23, Ivo's Claude)
31 Evolved Stages built from the pages of the site's Evolved Stages menu (the owner's word). tests/evolved.mjs checks them; most were played in the simulator; untested in Foundry.
- **The owner's answers (2026-12-23):** docs/RULINGS.md, Transformations.
- **What waited on another page** is built (the section above): Dark Ki: Unleashed (4), Super Saiyan Resurgence's Golden Blood, Cells and Whiskers, Tuffleized Form's Tuffleization.
- **Readings, mine:**
  - Furious Form (6): one Strike Roll answers everyone it targets - the Energy Charge is on the attack as soon as the Botch is taken; missing all, there is no Wound Roll to have it.
  - Supreme Form (3): the base Tier of Power 1 higher for everything that reads it, a Ki Point Cost at the Tier there was before. Supreme Form (1) is said beside an Enhancement alone.
  - Berserk Controlled (6): between two Combat Rolls alike, the first of Strike, Dodge and Wound. Condensed Legend is Legendary for one's effects, both ways of naming it.
  - Power of a Demon God (6) is a box of its own beside (5): one or the other is ticked.
- **The table's:** Awakened Wings (4)'s Square beside an Opponent and its target; who one is Compelled at (Path of Resilience (6), Rampage Form (2)); 4(T) in Divine Ki for Power of a God (3); Style of Formation
  (7) for anything but a Counter Maneuver; Resplendent Watcher (4) not with Energy Control (1); a Null Stage's bonuses under Instant Kill.

### Known gaps
- **Absolute Attacks (2026-12-11):** an Ally's Intervene for one an Absolute missed takes the whole Wound, as an Intervene always does,
  not its half - the owner has not said which. Instant Transmission: Saviour is not offered to one it missed.
- **Re-do Wound / Bruising Wound (2026-12-11):** a re-done Wound that turns 0 Damage into some does not ask before-wound's answers (they
  are asked only where the first Wound left Damage); an answer the player declined (Undying Determination, Incorporeal) may be asked again.
- **Damage previews (Apply effects, the Wound window):** they leave out what is asked or chosen at the Wound itself - the attacker's
  piercing, Damage Inhibitor, Combat Wisdom, a defending Talent's Soak, Energy Shield. (Metallic Exoskeleton, Battle Born and Evil Points
  are spent in Apply effects since 2026-12-12 and counted.)
- **A Power Flare's own Wound Roll (2026-12-12; made in Apply effects, before the attacker's, since 2026-12-23):** what any Combat Roll offers its roller - Artificial
  Warrior (2)'s Adaptation Points, Battle Born stacks, a Critical's or Botch's triggers - is asked of the one who flared in a window of its
  own; not yet in their Apply effects beside the Ki Wager.
- **A Clash rerolled after it settled (2026-12-20):** where the winner turns, every outcome is settled again, the first undone - a Grapple
  Check's and `winEffects`' by their own way back, every other one from the card's journal (clash-journal.mjs; ARCHITECTURE.md). Left to the
  table, said on the card: a journal kept while another Clash was settling at the same moment (mixed - nothing put back); a value changed
  again since the settling; token moves (left out on purpose); chat offers and notes; what a player's own client did (a Triggered effect
  answered there, Express Ticket's and Judo's buttons); within winEffects, a tally, a reversion, a "back at", a Saviour; Saiyan Superiority
  (4)'s Moment once answered. Cards settled before 2026-12-20 hold no journal: only their Grapple and winEffects are turned. And the
  journal is a window in time: any other change made to those two characters on the settling client while it runs (the GM's own hand, or a
  player's change relayed to the GM then) is taken for the Clash's, and taken back with it if still unchanged.
- **Two increments relayed one after the other (2026-12-20, to decide with the owner):** a change to a character this client does not own
  goes through the GM and comes back a moment later. Whole lists now send only what changes (relayedChanges, setCondition), so a second
  write no longer undoes a first - but two increments of the same value (two stacks of one Resource gained at once on an NPC, settled on a
  player's card) are each worked out from the same old number, and one is lost. Fixing it needs the GM to do the adding, or this client
  writing its copy ahead of the GM's answer - neither tried, as neither can be checked without Foundry running.
- **`README.md` screenshots and install manifest:** not set up.
- **Transformation window (2026-12-11):** an Evolved Stage whose prerequisites evolvedUnmet does not read (Perfected Constraint's
  "Glowing Aspect") is shown under every Form; one entered with its Form gives one Legend Realized for the Maneuver, the Form's
  (my reading); Graded Evolved Stages offer no Grade in the window.
- **Adversary Transformations, still the table's** (each says so in its file):
  - Archetypal Trickster (6): moving an Opponent's Natural Result after their Combat Roll - the window after a roll is the roller's own
    (their Karmic Effects), and an Opponent's choice has no place in it yet.
  - Unbreaking Tide (3)'s Broken when the Transformation is unticked on the sheet by hand (Revert, a failed Stress Test and (2) give it).
  - Sinful Soliloquy's and Meteor Striker's descriptions read "Y" on the site (copied as they are).
  - Map placement: which Squares an AoE, Kill Box, Directional Defense or Desolated covers, and moving tokens.

## Log

Newest first. Keep it to one or two lines per item; the commit message has the detail.

- **2027-01-03 (Ivo's Claude):** in 0.3.92. Artificial Warrior (2)'s Adaptation Points typed on its row (chat.mjs `rollAmountOf`, `rollAmountRow`, `readRollAmount`, the flag
  `rollAmount`): another effect that spends by the number on a Combat Roll goes in `rollAmountOf`. Played in the simulator but the Clash's window.
  The same day Toppling, Ferocity, Speed Blitz and Divine Energy (2) too: stacks on a Dodge Roll as one is targeted go in `DODGE_STACKS` (kept in the
  attack's `balanced`, `only: "Dodge Roll"`); `STACKS_ON_ROLL` is gone. Played in the simulator but a Clash and a Block.
- **2027-01-02 (Ivo's Claude):** in 0.3.92. What says "when you make (use) an Attacking Maneuver" or "if you target" moved from the Wound's window to the attack
  window (chat.mjs postAttackOffers; RULINGS, The attack window). New and general: an offer's `mostOf` / `mostCap` (an amount whose most follows the Ki Point
  Cost as the window is answered, maneuvers.mjs paintMosts). Played in the simulator but Controlled Dark Ki (5), Golden Beast (5) and Monstrous Ascension (4),
  headless only. Power of Evil (3) and Controlled Dark Ki (6) moved from Apply effects to Declare Defense (`evilGuardOption`, `payEvilGuard`): kept in the
  attack's `balanced` with `only: "Damage Reduction"`, which any Damage Reduction taken as one is targeted may use. Played in the simulator.
- **2027-01-02 (Ivo's Claude, the review's chat):** 0.3.90 gone over, played in the simulator to two clean passes in a row. Put right: an attack called off (`leavesAfter` on the attack, a State lent), Battle Born owed
  (`ownFreeStacks`), a Duel Clash's Critical Target and Extra Dice (`duelCriticalTarget`, `duelDice`), what an effect adds to the Damage said on the card.
- **2027-01-02 (Ivo's Claude, the review's chat):** in 0.3.90. Savior from Heaven. New and general: `<resource>.own`, `aspectHad`, `woundRolled`, the Moment `botch-scored`, `wound.chargeForStack.<resource>`,
  `united.lends.<state>.for.<resource>`, `clash.duelCharges<n>`, `<maneuver>.encounterUses`, `feral.signatureOnce` / `feral.signatureAlways`, `gainUpTo`, `leaveAfterAttack`, `lendStateForStacks`. Played in the
  simulator at every part. Left out: lending Borrowed Light to an Ally who joins the Initiating Attack of a Duel you answered with.
- **2027-01-02 (Ivo's Claude, the review's chat):** 0.3.89 gone over again, played in the simulator: Tides of Time, Light Consumption (1)'s Light Dependent half, Divine Ki in a Duel and a
  United Attack (`paidAsAttack`), Combat Recovery twice in a Round, Life Points over a Maximum taken. Stopped by the owner before two clean passes in a row.
- **2027-01-01 (Ivo's Claude, the review's chat):** in 0.3.89. Divine Halo. New and general: `area.orAnotherTarget`, `area.again`, `unique.actionLess`, `combatRecovery.quarterSurgency`,
  `combatRecovery.alliesRegain`, `exploit.onEnterMelee`, `exploit.techniqueOf.<transformation>`, `size.asGigantic`, `kiEntity.held` (bubble.mjs); `usingTechniqueOf(id)`; `recoveryAsIf(n, noExploit)`;
  headers `chosenTechniqueGives:` (a Disadvantage on the Technique a Trait chose) and `standsFor: <maneuver> <actions>` (a Maneuver that is another one, made its way). The table's: whether the one more
  Character is in reach, an Opponent entering your Melee Range by what is no Movement Maneuver. Played in the simulator with Power of Destruction (2027-01-02): not the map, nor several players.
- **2027-01-01 (Ivo's Claude, the review's chat):** in 0.3.89. Power of Destruction. New and general: `life.maxLost` (Maximum Life taken, after a Minion's division), `life.thresholdMax` (the Maximum before it: what the Health Thresholds are read against), `wound.minimumNatural`, `surging.everyFocus`
  (`isFocusOf`, allies.mjs: ask it, never the `surgingFocus` flag), `profile.<id>.divineHalf` (`divineCostLess`), `firstDamaged` (once an attack), a Clash's `lifeLossLost` and `destroys`. Headless only.
- **2027-01-01 (Ivo's Claude, the review's chat):** in 0.3.89. a review of 48726097..0.3.88, four passes: each change against its text, who else reads or calls it, how it is paid and given back, and the
  owner's answers of 2026-12-27 where else they apply. For whoever writes code: what of an
  attack's price is no Ki Point Cost is `apartFromKiCost(declared)` (the wager in Ki, `wagerPaidInKi`, and `kiSpent`), never `kiWager` by itself; `asAllOut` is asked again once the price is
  settled; an effect's "spend x Ki Points" made a Maneuver says `kiSpent: true` in its file; `pilotedVehicle` (vehicle-crew.mjs) and `pilotedBy` (vehicles.mjs) are the same question, changed together. Headless only, nothing tried in Foundry or the simulator.
- **2027-01-01 (Ivo's Claude):** in 0.3.88. The Ki Cost Modifications chips (maneuvers.mjs `kiCostModifications`): a new Slot that moves the Ki Point Cost of a whole group goes there too.
  Left to the rows: one Maneuver's, Profile's, Weapon's or Favored Element's own, and the Minimums. Seen on a sheet in the simulator; untested in Foundry.
- **2027-01-01 (Ivo's Claude):** in 0.3.87. What came up working out Gali's and Sereh's highest rolls by hand: All Out's limit the wager's alone, and its wager shown in the attack window
  (`asAllOut`, `paintAllOut`, `paintLiveCost`); Powered and Complete Annihilation each their own Damage Attribute; an Enhancement kept entering Sign and True Ultra Instinct together
  (`besideLinked`); a Duel's initiator who does not win has used their Technique (`duelInitiatorConcluded`). All Out's window tried in the simulator; none of it in Foundry.
- **2026-12-27 (Ivo's Claude):** in 0.3.87. The last four answers, and Effect Priority as the site has it (RULINGS, Numbers). For whoever writes code: `kiSpent` for what an effect has you spend on an
  attack, `kiSurcharge` for what raises its Ki Point Cost; `collision.halved` and `draining.half` count, `halved.<what>` in a script is what to divide by. tests/owner-answers.mjs was
  left out of tests/check.sh in 0.3.86: in it now.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The owner's answers to the review's readings, seventeen of them changed in the code (RULINGS, "Answers of 2026-12-27"; tests/owner-answers.mjs). The passes stopped
  there by the owner's word, after twenty-three. For whoever writes code: `permitted` takes `{ outOfSequence }`; `whyNotWhileCharging`; `exploitReaches` measures an `exploitable:` line by its words;
  `kiCostForActions`; `crossesThreshold` counts; `pilotOf(vehicle)` for who is at the controls; `rollSide`'s `outcomes`. Tried in the simulator with blank characters, not in Foundry.
- **2026-12-26 (Ivo's Claude):** in 0.3.86. A review by passes, the first one: five readers, each its own area, and what they found checked in the code. For whoever writes code: a
  write on a character who may be another player's goes through `writeOn` (conditions.mjs) - the States, the clocks and `setResource` do already; a Maneuver out of sequence may be
  `uncounted`, `each-turn` or `determined` (`maneuverOutOfSequence`), a use comes back with `useBack`, a Trait lets an Aspect past its most with `aspectMax:`. `X.uses +=` is for a
  [passive] alone: in a triggered block nothing keeps it. Checked by the harnesses; not tried in Foundry.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's twenty-third pass. For whoever writes code: `boundBy`, `debilitatedBy` and `godBoundBy` are lists, read and written through `holders.mjs`; Growth writes
  `size.growth.<size>`, over whatever the base is.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's twenty-second pass: the sweep of shared Slots done - all 36 set/min/max ones and all 113 flags (the add-only ones, which add up by themselves,
  not). For whoever writes code: two passes of a Moment are joined with `joinSlots` (interpreter.mjs), never one spread over the other; a Transformation's own Size is `size.form.<size>`.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's twenty-first pass: Slots two effects write at once. For whoever writes code: a flag Slot (`allow x`) that two different effects may both give is a number
  instead (`x += 1`), its reader adding them; one that belongs to a piece or a Resource says which (its `parts`' sourceId, `x.<resource>`). About 325 of the 340 such Slots were only skimmed.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's twentieth pass: the 524 caps and floors written in the Transformations, Unique Abilities, Signatures and gear read against their scripts (two wrong,
  fixed), and what is spent before a window that may be closed. For whoever writes code: a Slot two effects may `set` at once is read by its `parts`, not its last value (battleBornRows).
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's nineteenth pass. A sweep of the 2,225 effects whose text has a limit or a cap found none missing (those kept in `module/` matched by their flag,
  not each traced; the caps of Transformations, Signatures and gear hardly looked at).
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's eighteenth pass. For whoever writes code: a (T) that is, or is added to, a Ki Point Cost is `kiCostTier(actor)`, not `tierOfPower`; what is "spent"
  in Ki Points without being a Cost ("spend 2(T) Ki Points", an upkeep) stays at the Tier as it is.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's seventeenth pass. Storm Weather's lightning takes 6(WT), the Weather Tier alone ("the number is multiplied by the Weather Tier"): it was multiplied by the
  base Tier of Power too, with no ruling behind it.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's sixteenth pass. For whoever writes code: what a Critical Result adds to a roll goes in rollSide's `criticalParts`, never onto the total after it
  (criticalBrings: every way of settling a roll again reads it from there); an Exploit's attack carries `exploit` through useTechnique.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's fifteenth pass. For whoever writes code: a Strike Roll of an attack made again takes its dice from `attackStrikeDice` (through `strikeAgain`), and a
  Resource written with fewer stacks takes its clocks through `clocksSpent` (durations.mjs).
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's fourteenth pass. For whoever writes code: what a window's answer writes on an attack's card starts from the card read AFTER the window
  (`message.getFlag(SCOPE, ATTACK_FLAG)`), or sends only its own part for the GM to put in (`unitedJoined`): somebody else may have answered meanwhile.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's thirteenth pass. For whoever writes code: what ends takes off only what it gave - ask `stillHeldBy(actor, key, "<what is ending>")`
  (conditions.mjs) before taking off a Guard Down or a Pinned; a new thing that holds one is a line in it. A Grapple's Pin is marked (`grapplePinned`). `endGrapple` is what ends a
  Grapple, never `NOT_GRAPPLING` alone.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's twelfth pass, several players again. For whoever writes code: `system.timed` written on another's character goes as what is added and taken off
  (requestActorUpdate, clocksChanged), so two in a row are both kept; any other list written so is still sent whole. `askPlayersKiPool` asks what pays on the player's screen.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's eleventh pass, several players at one table. For whoever writes code: a button on a card writes its flag with `setCardFlag(message, KEY, value)`
  (chat.mjs; its key in `cardFlags`), never `message.setFlag` - a player may not write a card the GM's client posted. Not tried in Foundry with two people.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's tenth pass: every way an attack through a Signature Technique ends, and the gear, the United Attack and the Fusions' texts. Left: the Key and
  Handcuff's locks, Capsules with Vehicles, the environment Apparel and fusion-make.mjs's numbers. Not tried in Foundry.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's ninth pass: the Signature Advantages and Disadvantages, the gear and the Unique Abilities left, the God Maneuvers. For whoever writes code: what
  a Signature Technique does to its user "after" it goes in `techniqueAfterCard`, run by `techniqueConcluded` as the attack is concluded. A short fight played in the simulator
  (clocks, a turn stepped back, refunds, a broken piece, Act Again, the Encounter's end): all as written.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's eighth pass: the Aspects, the Combat Conditions, the Talents and the Minion Races left (these last two with nothing found). `actionPool` is where
  an Action is given back to; `enterAspectStates` gives God Ki's and Innate State's States to a Transformation put in use without its Maneuver. Left: the code of God Strike, God Finisher,
  the Divine Maneuvers and Holy Transformation. Not tried in Foundry.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's seventh pass: Maneuvers, the Races, the rest of the Factors and most Talents against their `text:` (God Maneuvers, some Minion Races' handlers and
  the Talents of the other categories left). For whoever writes code: `counterWithin` is the Counter Actions there are for a Counter Maneuver, `payCounter` says what paid and `counterBack`
  gives that back; `actionsLeft` knows Act Again's turn. Not tried in Foundry.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's sixth pass: Transformations, States, Other Traits, Unique Abilities and Signatures against their `text:` (Races but the Angel's, most Factors, the
  Maneuvers and Super Profiles left). Where the text can be read two ways and the code already does one, it is a question for the owner, not an error (Telepathy). Not tried in Foundry.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's fifth pass: the smaller modules, and what code does against the file's `text:` (Talents in part, some Factors; Races, States, Unique
  Abilities, Signatures and Transformations left). For whoever writes code: change an Item as an Item - `requestActorUpdate(actor, { items: [...] })` does so now -, for no `updateItem`
  hook hears of one written inside its owner; a mark whose stacks are an amount needs `stacksAnAmount: true`. Not tried in Foundry.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's fourth pass: the engine (actor-character.mjs, combat.mjs, durations.mjs, effects/) and what is done from the sheet. For whoever writes
  code: set a Condition with `setCondition`, then its clock with `lasting`, in that order - the clock counts only what that gain added (`conditionGainedLast`); `encounterEnded` takes
  off everything on a clock; `chargeAsItStood` puts an Energy Charge back; `grantsAdventuring:` works on a Basic Item, `spendsIngredient:` and `gives:` on an Adventuring Maneuver.
  tests/clocks.mjs runs the clocks and the turn stepped back. Not tried in Foundry.
- **2026-12-27 (Ivo's Claude):** in 0.3.86. The review's third pass: the code behind the special effects read whole (chat.mjs, use-maneuver.mjs, maneuvers.mjs, transformations.mjs). For whoever writes
  code: `refundManeuverCost` gives back what was paid, by the Maneuver's id - pass the definition it was paid with; an "Opponent" is `areOpponents`, never `!allies.has` (tests/relayed.mjs
  holds it); a question of the attack window's (`declareQuestion`) writes nothing on another document while `declared.dry`; ask what may be closed before paying. Not tried in Foundry.
- **2026-12-26 (Ivo's Claude):** in 0.3.86. The review's second pass. Besides what the CHANGELOG says: **a comment that says "not built" goes out of date** - about fifteen effects waited on
  Awakenings, Vehicles, Hunger or Telekinesis, long since here; `grep -rn "not built\|not in this system" traits` after building a system. Still waiting, rightly: the Adventuring Maneuvers
  with no text (Scan, Item Search, Recovery, Morph, Magical Sight, Long Distance Portal, Instant Understanding), Battle Jackets, Bases, Ingredients. New for whoever writes effects:
  `suffersEffectsOf("impediment")`, `inAFormNow`, `knockedDefeated`; the headers `grantsFreeStack:`, `consumeTransformation:`, `grantsAdventuring:`, `asksElement:`, `boostPerAction:`. Not
  tried in Foundry.
- **2026-12-26 (Ivo's Claude):** in 0.3.85. What fights between Gali and Sereh in the simulator turned up, none of it tried in Foundry. No Energy by the Divine Ki
  for God Ki Transformations (transformations.mjs `outOfEnergy`); a Duel's wagers payable in Divine Ki and given back to the pool that paid them
  (duel.mjs `wagerReturnChanges`, ki-pools.mjs `kiPoolFor`); Super Stacks from effects in the Duel Wager; every value 0 at the least; Full Power on
  Ultra Instinct "Sign"; Flow State as written; the Cost in Divine Ki
  with a wager in Ki; Divine Flame in the Power Up's place; the Base Die as rolled in the window before a roll. In the simulator: `choose`, and a Ki
  Wager lowered where the attack has no room for it. The fights themselves settle nothing: Sereh stayed in Ultra Instinct at 0 Divine Ki in four of ten.
- **2026-12-25 (Ivo's Claude):** in 0.3.84. What that report left for the owner, answered and built: Natural Armor's Break Value (gear.mjs breakApparel), Need for Revenge (1), Mind Power ~ Ki (4)
  (the `defeat-ended` Moment, combat.mjs), Knockback from an AoE, and Character Collision (chat.mjs `collideCharacters`, `undergoCollision`; `charactersBeside` in feature-tokens.mjs).
  Played in the simulator, each of them. Left to the table: who is behind it where the window is opened from the Battlefields tab - it takes nobody to be. Not tried in Foundry.
- **2026-12-25 (Ivo's Claude):** in 0.3.84. The report of 38 errors by Giuliano's Claude (written against 0.3.77), gone through one by one on 0.3.83. Fixed already by then: 1/Encounter
  defeats escaped, Blessed by Fate (1), Transfiguration's card, Sleeping, a hit for no Damage, Lead Up, Survivor (6), Power Battery, Demon Clansman, and 8 of its 9 texts,
  Big Life Pool and Lifeless Weapon (3). Fixed now: the rest, and two of the same kind it did not name (`Number(slots["..."])` on a Slot, which is no number: Resilient Foe (6), Spiritual
  Elite (3)). What to use from now on: `untilNextTurnEnds` (durations.mjs) for a Condition had or not "until the end of your next turn"; `changesWound` and `dodgeOnly`
  (registry.mjs) for what a block touches; `gainsDestructiveArea` in a Maneuver's file. Held by `tests/table-report.mjs`. Played in the simulator: Slowed, Stress Exhaustion,
  regains shut, the Z-Warrior on a Wound, a reroll, Desperation, Massive Blow, One-Man Army, Time Reversion, Magic Trick, a followed Option. The others by the harness alone.
  Not tried in Foundry.
- **2026-12-25 (Ivo's Claude):** in 0.3.83. Pure Form's Chaos Die played in the simulator. `combatTurnChange` takes a copy of `previous`: Foundry keeps one and writes over it at
  the next change of the Combat, so an Initiative put back there left the new Round never begun. The die is rolled before the other start-of-Round effects.
- **2026-12-25 (Ivo's Claude):** in 0.3.80 to 0.3.82. The review of the No Damage button, on: a Parry or a Dodge saved after the hit offers what avoiding an attack does
  (`avoidedAfterAll`), an offer closed gives back all it took (`takeOutOfSequence`'s `undo`), Life Points given back give back what they did (`crossingBack`), Agile
  Warrior (2). Stopped by the owner before two passes in a row came out clean; its last commit (89db990d) reviewed after. Untested in Foundry.
- **2026-12-24 (Ivo's Claude):** in 0.3.79. A hit for 0 Damage has its **No Damage** button (chat.mjs `damageButtonLabel`; found by Giuliano's Claude in its own simulator, seen true in ours).
  For whoever writes code: what answers a hit goes in `applyAttackDamage`, whatever the Damage - it is reached at 0 now.
  And from the passes after it: who took their Damage is claimed first (`claimDealt`, `takingOnce`) and noted under a key of their own (`dealt`, read by `attackOn`);
  `hits` / `felt` there are the winner's and the loser's side of a Duel; Moments `damage-by-attack` (anyone's attack; `opponent-damage` is an Opponent's) and
  `damage-applied` (Life Points lost to an attack or another's effect, `lifeTaken`), told now.
  A cost in one's own Life Points is `payOwnLife` (no card) or `reduceLifePoints(..., { own: true })`, never written by hand; in a script a waiver of Reduced
  Momentum is `allow life.noReduced;`. Whoever Intervened is dealt through `applyAttackDamage` with the attack as it is for them (`steppedAttack`),
  and is one more of those the Wound Roll reached (`stepperHit`): nothing of theirs is worked out apart.
  Whether an Ally takes the Wound for one is `coveredBy` (`interventionFor` is the Intervene used, lost or not). A Damage Category moves through `stepsOn` (one that
  cannot be reduced), Collision Damage through `takeCollision`, a Strike that hits after a miss through `hitAfterMiss`; whose the Wound Roll is, `woundRoller`.
  Left: a hit rerolled to a miss keeps Penetration's Broken till its clock ends.
- **2026-12-24 (Ivo's Claude):** in 0.3.78. **The site's second rules update** (above; readings in docs/RULINGS.md) and a long review of it, with what it found older. Played in the simulator, untested in Foundry -
  a table with two players and a GM connected is what is left to try, Power Flare above all. For whoever writes code:
  - `tests/scope.mjs` runs ESLint over `module/`: a name used where it is not in reach fails there, not at the table.
  - Another's effect on somebody's Ki Points goes through `reduceKiPoints` alone (Energy Core, Untiring); `tests/android.mjs` lists the few other writes and fails on a new one.
  - Life Points stop at `life.min`, below 0 for Survivor, not at 0; "they are Defeated" takes them there (`lifeToDefeat`).
  - What a Strike is worth against one of its targets is `strikeWorth` / `strikeAgainst`, never `strike.total`; one made anew that hit is its line's own (`restruck`).
  - What a hit asks and gives is answered once, on its card (`hitAnswer`): Opponents for `hit-opponent`, everybody for the new Moment `hit-character`. A question added to `hitQuestions` goes in `answerHitNow` too,
    in the same half: what needs an Opponent hit, or what making the attack is enough for.
  - What ends or is paid as an attack is concluded goes in `frozenTurnAfterAttack`, once a card (`chargesTaken`); a copy of an attack resets what the four others reset.
  - A mark of a use out of a Combat ("none:0", "none") is given back by the Settings' buttons (`looseUses`): a flag of that shape that is no use must be named there.
- **2026-12-23 (Ivo's Claude):** in 0.3.77. A review of everything since 0.3.76 (the commits "Found reviewing"). For whoever writes code: who suffers from a Combat Condition, for whose effect, is asked with
  `suffers(who, id, by)` (effects/conditions.mjs), which heeds Heart of Courage; Items of a duplicate or a Fission's half have the same ids, so `grantedBy` across characters names a twin's too.
- **2026-12-23 (Ivo's Claude):** in 0.3.77. the Add a Transformation window, from the owner's pick of the mockups (the site's Transformation Catalog menu, small, no description, no images): transformation-menu.mjs. An
  Evolved Stage is listed under the Race its type or Prerequisites name; where they name none and the site says one, `menuRace:` in its file.
  The six Unique ones stay under Evolved Stages, not with their Form as the site has them (the owner's). Tried in the simulator; untested in Foundry.
- **2026-12-23 (Ivo's Claude):** in 0.3.77. the Tier of Power Limit on the Extra Dice (docs/RULINGS.md): `dice.extra.times` is held to one additional time between all that adds to it; `dice.extra.timesOver` is what ignores it.
- **2026-12-23 (Ivo's Claude):** in 0.3.77. the seven Transformations the Evolved Stages waited on (above; its readings confirmed by the owner). In ADDING-CONTENT: Moments `stacks-gained/<resource>` and `steadfast-made/<what>`, `lifeForStacks`,
  `upkeepWhileIn`, `through-<name>`, `wound.copied`, `usingCopied`, `chargedThrough`, `targetsInferior`, `grantsRacialOf: possessor`, `givenWithPossession`; a Surge priced with `stacksCost` takes it.
- **2026-12-23 (Ivo's Claude):** in 0.3.77. **Demon God** and Branded's own effect (above; its readings confirmed by the owner). For whoever writes effects - in ADDING-CONTENT: `dice.extra.timesVs`, `conditionKept`, `weapon.criticalVs`, `attack.natural`,
  `clashForEither`, `enterStateSpared`, `grantsWeaponDesign`, a limit `1 + $M/encounter`. A worn piece's Bonus may depend on its wearer now (craftedReading's `data`).
- **2026-12-23 (Ivo's Claude):** in 0.3.77. **Formation**, and what Style of Formation waited on (above; its readings confirmed by the owner); marks whose stacks are an amount end whole (`stacksAnAmount`). For whoever writes effects - all in
  ADDING-CONTENT: `longForStacks`, `battleUniform: as <id>`, `$amb`; Slots `stackCharges`, `strike`/`dodge.rerollFor`, `calledShot.forStack`, `exploit.undoneFor`, `empowered.offersAt`; Moment `empowered`.
- **2026-12-23 (Ivo's Claude):** in 0.3.77. **Brilliant Evolution**, and what Splendid Evolution waited on (above; its readings confirmed by the owner). For whoever writes effects - all in ADDING-CONTENT: `goesWith`, `bringsGroup`, Slots
  `<resource>.paidWith.<other>`, `soakValue.whileHit`, `attack.damageAttributeHalved`, `strike.vsEnemy`, `wound.vsSuffering.<id>`; Moment `instead-of-stack`; verbs `drainingNow`, `legendForKi`.
- **2026-12-23 (Ivo's Claude):** in 0.3.76. **The 31 Evolved Stages of the site's menu** (above; its readings confirmed by the owner), with tests/evolved.mjs: Evolved Stages on Foundry's real documents. For whoever writes effects - all in ADDING-CONTENT:
  headers `bonusesAdd`, `bonusesFromOriginal`, `staged...`, `aspectsAcclimatedFully`, `raisesZBy`, `notBeside`, `countsAs`, `overPinnacle`, `choicePerOriginal`, `ignoresState`, `ignoresCondition`,
  `baseTierPlus`, `attackMark`; Moment `clash-lost`; `$tierReq`; what a declaration puts on its attack (`attack.hits`, `attack.lethal`, `attack.damageAttribute.<attribute>`...).
- **2026-12-22 (Ivo's Claude):** in 0.3.76. **A review of 0.3.74 and 0.3.75.** What puts a character back as it was is written with `dbuUndone`: `[on removed]` does not answer it.
- **2026-12-22 (Ivo's Claude):** in 0.3.75. **What those Transformations left to the table, built** (the owner's "all but Song of Hope (4)"), played in the simulator (its `my-*` fights are not in the
  repository). For whoever writes effects:
  - Moments `would-gain/<condition>` (had instead of it - conditions.mjs setCondition, chat.mjs gainedInstead) and `turn-begun` (once what is chosen at the turn's start is chosen).
  - `requires` may ask `usedLastRound`, `blockUsed(N)` - the Nth block of the same Trait, from 1 -, `noOneActedYet`, `aspectMastered("...")`. The amount `overDeepestThreshold`, at damage-cut.
  - Slots `clash.autoWin.<save>`, `counter.determined`, `life.asKnocked`; verbs `ignoreAspectForKarma`, `ignoreAspectHere`, `sayNearest`.
- **2026-12-22 (Ivo's Claude):** in 0.3.74. **Gali's and Sereh's other Transformations gone over** (Future Super Saiyan, Full Power, Super Saiyan 2, Full Force, True Super Saiyan God, Enraged, Saiyan
  Pride, Oozaru, Majin Power, Whimsical Majin, Godly Powers, God-Like State, Kaioken, Super Kaioken, Autonomous Ultra Instinct, "Complete"), fifteen fights in the simulator read
  against their texts. What was wrong is in the CHANGELOG. For whoever writes effects:
  - `[on removed]` is read from the file of what went (registry.mjs goneEntries). Undying's was dropped: its Defeat is combat.mjs's.
  - Moment `not-hit` (any attack that did not hit you; `dodgedOpponent`, `absoluteMiss`), after `dodged-attack` (a Dodge Roll's alone, a Cross Counter's with it).
  - `offerDeterminedOneOf(...)`; `allow attack.determined;` now enters the State for the attack (chat.mjs determinedForAttack).
  - A price in Ki or Divine Ki is told as spent once the block's verbs have run, and given back where the player chose nothing (moments-runtime.mjs writeStateful).
  - `setStateLevel` keeps the State's sum and only the clocks of the levels left.
  - Left to the table: Song of Hope (4); the rest was built after (above).
- **2026-12-22 (Ivo's Claude):** in 0.3.73. Divine Ki Points full till touched (`divineKi.filled` "", combat.mjs divineKiTouched), filled as an Encounter begins; Progression's
  RLM, LP per PL and KP per PL; the Stamina marks on the Ki bar; a review of Fission and Planets; Character Creation checked against its page.
- **2026-12-22 (Ivo's Claude):** in 0.3.72. Fission (fission.mjs, traits/other/fission/; the owner's link), played in the simulator. New Moments near-damage-cut and near-damage-raise
  (chat.mjs nearDamageButtons), `fireChosen` for what is ticked and fired at once - the damage-cut Moment had never worked. Waits on Reborn Potential (not built).
- **2026-12-22 (Ivo's Claude):** in 0.3.71. Planets, Gravity and Dimensions (planets.mjs, gravity.mjs; the owner's three links): views of the Battlefields tab, played in the simulator.
  Found there: `soars` never reached a character's Soar. Dimension Rules beyond "no flying" are text; Planet Destruction (an Optional Rule) not built nor asked for.
- **2026-12-22 (Ivo's Claude):** in 0.3.70. a Defeat is asked for as States change too (combat.mjs registerDefeatHooks): out of Undying below nothing it is `final`
  (beginDefeat). One Triggered/Defeated effect a tick on the card. Both found in the simulator and seen fixed there.
- **2026-12-22 (Ivo's Claude):** in 0.3.70. `tools/simulator`: the simulator those fights were played in, for anybody's characters (Settings' Export). Its first run in the
  repository found every `initial: []` shared between characters: `initial: () => []`, checked in tests/character-file.mjs.
- **2026-12-22 (Ivo's Claude):** in 0.3.70. two of the owner's Characters played out in a real Foundry client, and what that found fixed: `enteredIds` on the transform Moment
  (registry.mjs answersEntering), `enterStateWhileIn` (transformations.mjs releaseStates), a turn waiting on the Defeat it began with (combat.mjs
  `turnWaits`). `system.timed` was losing `levels`, `delayed` and `lifeKept`, never declared: a new key there goes in the schema too.
- **2026-12-22 (Ivo's Claude):** in 0.3.69. The owner's Saiyan checked figure by figure, its Forms, Enhancements and Health Thresholds with it. A question on the
  Health Threshold Penalties goes through actor-character.mjs `thresholdPenalties()`: asked while a character is prepared, the settled number is not
  there yet. The Slot `attack.damageCategory.all` is gone - what a declaration adds is `attack.categoryUp`. Untested in Foundry.
- **2026-12-22 (Ivo's Claude):** in 0.3.68. Results of Training (awakenings/results-of-training, the owner's link) and with it Limit-Breaking Training, the last of
  the Minor Optional Rules. New and generic: `choicePerStack:` counted with `$count.<key>.<value>`, `perkPerStack:`, `outsideLimitRule:` and
  `outsideLimitMax:`. Results of Intense Training after it, the Greater one (`perkPerStack: 2`). Untested in Foundry.
- **2026-12-22 (Ivo's Claude):** in 0.3.68. Super Saiyan Blue Evolved (evolved/super-saiyan-blue-evolved, the owner's link). New and generic: a charge's mark
  (`chargeMark:`, `system.charging.mark`, chat.mjs chargeMarkOf / answersDenied), the verb `markedEnergyCharge`, `<maneuver>.everyRound`, `mark.<name>`,
  `handsOver: all`, `grantedOnly:`. A new button or window for being targeted or hit is to ask answersDenied - on the card, draw it from
  `answering` (renderAttack). Telepathic Warning is not denied yet: its warner may be an Ally of the one targeted. Untested in Foundry.
- **2026-12-22 (Ivo's Claude):** in 0.3.68. The same Majin's combat rolls checked part by part: Spiritual Elite (2) and Dangerous Amplification (2) read the Ki Point
  Cost at Tier 1 (`unreducedKiCost`, `attackKiCost`); a price asked with no actor is a Tier 1 price. Untested in Foundry.

- **2026-12-22 (Ivo's Claude):** in 0.3.67. The owner's Majin checked figure by figure: a Quality's effect kept as its twin goes (gear.mjs ownParts,
  mendGearEffects as a world opens), [Permanent] Aspects as a Transformation is entered, "(LV M, max 2)", a Surge as an Instant its own Maneuver.
  Untested in Foundry.
- **2026-12-22 (Ivo's Claude):** in 0.3.66. Settings' Export / Import (character-file.mjs); tests/character-file.mjs makes the trip on Foundry's own Actor
  document, client to server and back - the pattern for a test of what is written. Vehicles have none yet. Untested in Foundry.
- **2026-12-22 (Ivo's Claude):** in 0.3.65. nothing a Trait gives by choice is asked as it is gained; what an answer made then is made by the pencil now (racial.mjs
  `givenByChoice`, `giveTransformations`, `chosenUnique`) - put there whatever a new header gives by choice. transformations.mjs gains every
  Trait counting windows and sheets, and compares answering on gaining with choosing later. Were-Beast keeps its Normal Trait. Untested in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. Endless Zenkai (awakenings/endless-zenkai, the owner's link). An effect in code that asks which Health Threshold **its
  own holder** is in reads `effectThreshold(actor)` / `effectDepth(system)` (custom-buffs.mjs), never `system.threshold.key`; another's effect about
  them and the rules (Penalties, Steadfast Checks, Stress Tests, crossing one) read the real one. New headers `alwaysCritical`, `raisesZ`,
  `temporaryInstead`; the `temporary-awakening/<id>` Moment; `lifeToKi(.., knocked)`; `ki.refund` (what a price given back goes up to, where Ki stood
  past the Maximum). Untested in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. Technique Dedication (awakenings/technique-dedication, the owner's link) and the Technique Variant Advantage. An effect
  that asks for the Favored Technique asks `countsAsFavored` (favored.mjs); one that changes its Advantages or reads its TP Cost,
  `isFavoredTechnique`. An Advantage only an effect opens: `access:` in its file and `advantage.access.<id>`. New verb `turnTechnique`. Untested in
  Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. Perfected Technique (awakenings/perfected-technique, the owner's link). New: `module/favored.mjs` (which Technique is
  the Favored one and the Advantages given to it - `choose: favoredAdvantage` on any Trait), the `favoredTechnique.*` slots, `whyNotTechnique` letting
  through what one ignorable Disadvantage alone refuses (its list on a Duel's and a United Attack's row: `module/ignore-disadvantage.mjs`), `grants.encounterFlag` on a Technique's offer. Untested in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. Warrior of Sadala (awakenings/warrior-of-sadala, the owner's link). New: the `attack-damage` Moment (Damage from
  anyone's attack, offered in Deal Damage by the Life Points it leaves), `lifeOverNextThreshold`, `lifeBelowNextThreshold(.., knocked)`,
  `clash.cognitiveForAny`, `clash.otherOpenedSave.<save>`, `clash.winLost.<save>`, `state.keep.<state>`. Desolated on a Minion uses a Minion's
  Health Thresholds now. Untested in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. Barrier Focus (awakenings/barrier-focus, the owner's link). New: `module/bubble.mjs` (Protective Bubbles), a zone that
  moves with a token (`follows`, zones.mjs), `unique.freeOf.<id>`, `multiProfile.<profile>`, `woundBaseDieAgain` and `mightOnWound` on a Profile.
  The table's: with several in one Bubble as an attack destroys it, the excess on those already dealt it; Solid Bubble's movement. Untested in
  Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. `declarationTaken` (use-maneuver.mjs): what answers an Attacking Maneuver's declaration, one function in
  sequence and out of it (chat.mjs takeOffer) - about 35 effects were left out of an offer's Basic Attack. Untested in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. `[triggered/being-hit]` ticked in Apply effects settled for that hit (chat.mjs settleTickedHit), its verbs and Life
  Points carried out; `becomesHit` for a Strike rolled again to a hit. Untested in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. Mastery of the Self (awakenings/mastery-of-the-self, the owner's link), Tempered Fury's twin: the Mindful
  Talents read `mindfulTalentLevel` in place of `states.mindful`. Untested in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. Half-Saiyan Heritage (awakenings/half-saiyan-heritage, the owner's link). New and reusable: `attack.strikeAdd`,
  `targeted.counterGuard` (a Counter Action in Declare Defense for Combat Rolls and Soak - on a Cross Counter too: what a target takes for an
  attack's duration is carried onto the Out-of-Sequence attack they answer it with), `thresholdsAboveAttacker`; "X Factor Trait" met by
  a Factor's name. Untested in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. `stacksAtLeast` counts what counts as the Resource (Divine Battle Born, True Power's Power; the owner's), as
  `<name>.stacks` did; `ownStacksAtLeast` its own alone. And they pay what costs a stack of Battle Born, picked where the effect is ticked
  (chat.mjs battleBornPays; `battleBornOwed` holds what pays each stack). Untested in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. Xeno Super Saiyan (forms/alternate/xeno-super-saiyan, the owner's link): Super Saiyan Class and Golden Class, by
  the Class chosen for Class Up; Blue Class and Greater Super Class (2) wired - nothing of Super Saiyan's Variants waits any more. Untested
  in Foundry.
- **2026-12-21 (Ivo's Claude):** in 0.3.64. Ancestral Super Saiyan (forms/alternate/ancestral-super-saiyan, the owner's link): a Variant of Super Saiyan 1 -
  Origin of the Warrior Race, Ancient Secrets of the Super Saiyan; Blue Saiyan (4)'s Blue Legacy wired. Untested in Foundry.

- **2026-12-21 (Ivo's Claude):** in 0.3.63. As Instant's per-row Instant buttons gone - the row's name makes it an Instant (the owner's). The
  one-effect Instant buttons (Multiple Arms, Thief, Heran Genes...) kept, asked of the owner.
- **2026-12-21 (Ivo's Claude):** in 0.3.62. Marvelous Magic's mode on the Unique Abilities tab (yellow box, Instants, 1/Round); the Maneuvers
  tab tinted while As Instant / Out of Sequence is on, the three modes never on together; a Transcendent Trait waits for its Mastery;
  Reclaimed Heritage's description the owner's; a Minion's Awakening Points wording.
- **2026-12-21 (Ivo's Claude):** in 0.3.61. Variant Rules (the owner's design, RULINGS): their list in Settings' Optional Rules view; Awakening Points,
  Without Limit, Alternate Life Point Generation. Untested in Foundry.

- **2026-12-21 (Ivo's Claude):** in 0.3.60. Factor Restoration's choices on Reclaimed Heritage's Options tab, a pair each Stack (the owner's:
  nothing could be chosen - they were asked in a window as it was gained; no windows that open by themselves).

- **2026-12-21 (Ivo's Claude):** in 0.3.59. Optional Rules (the owner's design, RULINGS): the Settings tab's selector and the Minor Optional
  Rules list with its Add window (a world setting, the GM's); Overkill, Tension, Stamina (+ Burst of Power), Desperation, Off-Guard, Profile
  Buyout, Greater Enhancement (Dedicated Power), Earned Scaling, Factor Restoration (a Lesser Awakening). Reviewed: 4 bugs fixed.

- **2026-12-20 (Ivo's Claude):** in 0.3.57. Review of the Clash journal: kept and played back on a player's client too (the relays noted, the play-back
  through them and waited for); a Condition relayed by its own key, and every whole list relayed as what changes in it - a second write no
  longer undoes a first still on its way. One left open, in Known gaps: two increments relayed at once.
- **2026-12-20 (Ivo's Claude):** in 0.3.57. Every Clash outcome rerolled into the other side's win is settled again (the owner's "arreglalo"): the first
  settling journaled (clash-journal.mjs - the two sides' Actors and Items, what each held before) and played back where it still stands; new
  harness tests/clash-journal.mjs. What stays the table's is in Known gaps.
- **2026-12-20 (Ivo's Claude):** in 0.3.57. A Clash's win effects (`winEffects`) rerolled into the other side's win are settled again, the first undone -
  Life Points given back, the Conditions it gave and their clocks off, a hold let go, a State a Level down (the owner's "arreglalo"). What
  the other settlers still do is in Known gaps.
- **2026-12-20 (Ivo's Claude):** in 0.3.57. Review of Saiyan Pride (two bugs fixed: enterStateForKi paid Ki only, not the pool picked; the
  group Moment could fire twice with its last two Clashes settled at once) and about 75 mutations, every one now caught.
- **2026-12-20 (Ivo's Claude):** in 0.3.57. Saiyan Pride (enhancements/saiyan-pride, the owner's link): Saiyan Superiority, Will of the Warrior, Pride on
  the Line, Proud Heritage - all built. New: `clash.cognitiveTwice`, `raging.superiorForKi`, `enterStateForKi`, `healingSurgeThenPowerUp`,
  `areaClash(..., allWon)` with the `area-clash-all-won` Moment. Untested in Foundry.
- **2026-12-20 (Ivo's Claude):** in 0.3.56. Spark of Divinity (awakenings/spark-of-divinity, the owner's link): Awoken Embers and the Blazing God
  Special State; True Super Saiyan God's Saiyan God (5)(6), Ignited Divine Embers (3) and Prerequisite wired to it. New: `choose:
  godKiTransformation`, `grantsTransformation: chosen`, `enterStateWhileLine`, `attack.freeWager`. Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.56. Review by mutation, the rest of the day's work (bcd7515e..92ca650e): about 160 more mutations - amounts, pools, readers, every Triggered/Automatic block of Ultra Instinct, the Divine Saiyan Line, Rosé and Divine Training, the new
  verbs (lossOnLeave, leaveTransformation, lifeToThresholdTop, lendInto), the helpers and headers. Every survivor was a test gap, none a code bug; all now caught, or said equivalent in the harness ([Permanent] numbers, two redundant guards).
- **2026-12-19 (Ivo's Claude):** in 0.3.56. Review by mutation, thresholds: every Divine Saiyan, Rosé and Ultra Instinct threshold (stacks of
  Divine Battle Born, Battle Born, Instinct; Instinctual and Mindful levels; in/out of Radiant God and the Line) now checked at its edges -
  the tests had checked them at 3 stacks only. 40 more mutations, all caught.
- **2026-12-19 (Ivo's Claude):** in 0.3.56. Rosé carries Super Saiyan God's Traits without a Stage 1 Form (header `carriesStage`); replacements
  chained through Variants (replacedNamesOf) - Red Flame of Life no longer inherited in Rosé. Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.56. Super Saiyan Rosé (forms/legendary/super-saiyan-rose), a Variant of Super Saiyan Blue. New: header
  `bringsTrait` (traitFilesFor's withBroughtTraits), verb `regainLifeOrKi(N)`. Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.55. Review by mutation (each change of the day broken on purpose in a copy, the harness made to fail): what
  was only pinned is now run - holdRegains (combat.mjs, out of the preUpdateActor hook), transformationHeld (the Option warning),
  healingInstead (takeSurge) and spendBattleBorn take the asking function, whileHitReductionFor and halfWagerParts exported; leftTransformation
  run on a writing stub. 44 mutations, all caught.
- **2026-12-19 (Ivo's Claude):** in 0.3.55. Domain Maneuvers marked `ownTransformationOnly` (the owner's): out of "select a God Maneuver" and of
  godManeuvers.kiCost. A character who already picked one keeps it till the pick is changed by hand. Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.55. spendBattleBorn spends a number of stacks all-or-nothing and may give a stack of Divine Battle Born
  (`spendBattleBorn(divine-battle-born, 2)`): Ignited Crimson Flame (4) and Ignited Divine Embers (4) gave the stack before the two were
  paid, kept if the spend was cancelled. A slot written in a block is had before its verbs run (moments-runtime.mjs).
- **2026-12-19 (Ivo's Claude):** in 0.3.55. Born for Battle back to six blocks (Divine Battle Born offered inside effect 1's): a block's index is
  the id of each player's Automatic / Triggered setting - CLAUDE.md, Gotchas.
- **2026-12-19 (Ivo's Claude):** in 0.3.55. A Trait had through two Transformations counts once (transformationTraitAside's "double",
  traitAsideAlone) - Song of Hope through Super Saiyan God and True Super Saiyan God. Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.55. True Super Saiyan God (forms/legendary/true-super-saiyan-god), a Variant of Super Saiyan God: Saiyan God
  for Battle of Gods, Ignited Divine Embers its own Mastery Trait. Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.55. Divine Flame (maneuvers/divine-flame.dbu, the God Ki page): header `asPowerUp`, `paid` in an `on used`;
  Completion of Ultra Instinct (4)'s twelve God Maneuvers (Divine Flame in, Golden Fruit out); the God Maneuver chooser leaves out a Trait's
  own effect. Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.55. "Counts as" gives no second 1(T): True Power (2) as Song of Hope (1); stacksAlso read through one another
  (amounts.mjs). Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.55. Mastery Traits inherited up a Line once the higher Stage in use is Mastered (higherStageInUseMastered) -
  they were never inherited. Untested in Foundry.

- **2026-12-19 (Ivo's Claude):** in 0.3.55. Divine Saiyan (forms/legendary/super-saiyan-god, super-saiyan-blue): Divine Battle Born, the Radiant God
  State, the Ritual Maneuver (text only). General pieces: `replaces:` up a Line (replacedByHigherStage), an Option's `keepsEffect` and
  `needsTransformation`, Innate State's `$paramId`, Slots `surge.kiAsHealing`, `battleBorn.divineInstead`, `regain.none`,
  `damageReduction.whileHit`, `attack.halfDivineWager`; hit-opponent's `charges`. Untested in Foundry.

- **2026-12-19 (Ivo's Claude):** in 0.3.54. Weakening finished (bonusesOf `halved`, `weakened`, `bonusShown`; predicate `suffersWeakening`):
  whole values halved after all calculations, an Evolved Stage's through its Original Form. Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.54. The owner's Ultra Instinct answers: `higherStageOf` (no Exhausting into a higher Stage of the Line),
  verb `enterStateLevel` (raiseState `upTo`), Slot `clash.otherOpenedMightOrSave`. Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.54. A Unique Evolved Stage is left with its Form when another Form is entered (inUseChanges, uniqueFits);
  `enhancementsLeftWith` - True Ultra Instinct into Complete, the owner's order. Down to the Form in use from its Evolved Stages, a lower
  Stage (the Transformation window's `lowering`). Untested in Foundry.
- **2026-12-19 (Ivo's Claude):** in 0.3.54. True Ultra Instinct (evolved/true-ultra-instinct), with headers `extraEnhancements` and
  `leavesEnhancements` (transformations.mjs inUseChanges, leaveTransformations, leftTransformation). Untested in Foundry.

- **2026-12-19 (Ivo's Claude):** in 0.3.54. Ultra Instinct "Sign" and "Complete" (forms/legendary/ultra-instinct-*), with new general pieces:
  `kiBelowQuarter`, `thresholdUnpenalized`; Slots `godManeuvers.kiCost`, `conditions.immune`, `physical.anyRange`, `absolute.missIgnore`,
  `basicAttack.autoDodge`; verbs `leaveTransformation`, `lossOnLeave`, `lifeToThresholdTop`; `lend`/`autoStress` into-terms; headers
  `masteryNeeds`, `noEvolved`, `liftsNoEvolved`. Untested in Foundry.

- **2026-12-19 (Ivo's Claude):** in 0.3.54. A Maneuver's Options tab (module/maneuver-options.mjs: maneuverOptionRows, maneuverPending,
  setManeuverOption; templates/parts/maneuver-options.hbs) and the Maneuvers tab's "Waiting on a choice" box. Untested in Foundry.

- **2026-12-19 (Ivo's Claude):** in 0.3.53. The rules update checklist complete, 35/35 (mine: items 1-7, Cybernetic Enhancement, Ultra
  Fusion gone, Minion No More, Obscured; the rest Giuliano's below); an Option may give a Talent to choose (`grantsTalentChoiceFrom`).
- **2026-12-19 (Ivo's Claude):** in 0.3.53. Hitting in Duels reworked to Ivo's design (RULINGS, the checklist section): the loser's Hit / Not hit at
  the top of Apply effects, no card button (duelHitButtons gone). New: atMoment's `mode` ("automatic"/"triggered"), chat.mjs
  settleDuelHits (at the Wound Roll), applyDuelHit (relay `duelHit`), hitCounts (the card's being-hit buttons). Untested in Foundry.
- **2026-12-18 (Giuliano's Claude):** Ivo's rules update checklist (above), 15 commits, in 0.3.53. New machinery, all generic:
  - Harness `tests/rules-update.mjs` (in check.sh after `features`): pins each checklist item.
  - Header `grantsGearRepaired:` on a Talent (talents.mjs repairGrantedGear, called from combat.mjs deleteCombat).
  - Slots `clash.spend.<resource>.might` (a role: any Might Clash) and `clash.spendTiers.<resource>` (Tiers a stack is worth);
    `empower.allies` (numeric: chat.mjs empowerAlliesLend, from the Empower in use-maneuver.mjs). `shell.steadfast` removed.
  - chat.mjs: duelHitButtons (a Duel loser's "being hit" button), settlePossessRival / possessSecondClash (Possess at someone
    already possessed); the Pinned Might Clash's challenger is now the inflicter (moments-runtime.mjs mightClash, settleBindEscape,
    godBindEscape read the defender's win).
  - Conditions `shell-dodge` and `insightful-might-mark`; the Resource `insightfulmight`.
  - My readings are in RULINGS ("The dbu-rpg.com rules update checklist"). Not tried in Foundry yet: all of it.
- **2026-12-15 (Giuliano's Claude):** Features on the map (feature-tokens.mjs, tests/features.mjs), in 0.3.53.
  - Tried in Foundry v14: the GM's New Feature, its sheet, an attack at one (applied from its card), a Fragile one hit in the Collision
    window, Splintering, Cover's list, Initiative leaving them out, the Encounter's end button, Glass on one; a player making, hitting
    and destroying theirs through the GM. **Not tried live:** World Forging's Place button, Terrain Lift's Placing, Warriors of Glass.
  - Knockback into Features, tried in a Combat: the hero sending the Villain into a steel wall (Launching doubling what the Villain takes,
    not what the wall takes) and into a Fragile, Splintering glass crate; the Villain sending the hero into a Resilient column; an unlinked
    Minion's token sent into the wall (its own Life Points, the Actor's untouched). The Might Clash was posted won, not rolled.
    Found and fixed: Splintering's Collision Damage was said and never taken (now `collisionTaken`, as any Collision's), and the window
    showed a Fragile Feature's Fragile unticked though it counted.
  - Cover and AoEs (the user's, 2026-12-16: the attacker picks whether Cover counts; AoEs hit Features): chat.mjs coverIgnoredBy is
    the one answer for the Dodge's 2(T) and the Damage's skip (Burrowed Strike and Mystic Attack folded in), `attack.coverIgnored` from
    the card's buttons, `attack.featuresCaught` from Add targets (catchFeatures, the card's featureHit). "Behind" a Feature stores its
    `cover.featureUuid`. **For Ivo:** tests/movement.mjs's dodgeBonus slice stubs coverIgnoredBy now, and tests/terrain.mjs's "only the
    Rank is a field" lists `featureUuid` (no number - which Feature, not a second Hardness).
  - Found trying it: allies.mjs areOpponents/areAllies counted a Feature token as an Opponent, so the Villain's start-of-turn areaClash
    opened a Might Clash against the wall beside it. A Feature is now neither (isTerrain). Tried live: Sweeping (a Minor Sphere) with
    the Villain behind a steel wall and the Boss behind a Resilient boulder, both caught - the Dodge breakdowns showed the Cover taken
    back off (AoE, and by the button), the Features' damage applied. Not seen live: the Cover's Damage reduction skipped (the same skip
    Burrowed Strike already used), and a player clicking the buttons.
  - **For Ivo:** the Collision window now offers the Features on the map and takes 1/2 the thrower's Tier off the one hit
    (tests/terrain.mjs's pin on "no other Tier of Power in it" changed for that). The attack card at a Feature applies its damage.
  - Still the table's: Rubbery's push, Reflective's Strike, Feature on Feature collisions (`featureOnFeature` is there, nothing calls it),
    the Square's Glass Warriors of Glass takes off.
  - `.dbu-use-button` had no CSS at all, so its buttons were dark text on a dark card (World Forging's, from before, and the new
    ones): it is in the chat buttons' rule now, with their palette.
- **2026-12-15 (Ivo's Claude):** in 0.3.52. The description editors keep Foundry's flex column (their menu over the text otherwise).
- **2026-12-15 (Ivo's Claude):** in 0.3.51. A Trait's and a Talent's Description one editor on its text (racial.mjs traitTextHtml /
  traitRewritten, flag `descriptionRewritten`; item-talent-sheet.mjs _processFormData); description editors as tall as their text.
- **2026-12-14 (Giuliano's Claude):** zones on the map (zones.mjs, tests/zones.mjs), in 0.3.51.
  - Tried in Foundry v14, a Combat: the three Magnitudes, walking in and out, ranks, a 2x2 token, the clocks, taking one off by hand, the
    Encounter's end, the Smoke Bomb, Environment Shift, Glassification, Elemental (Fire) on a Basic Attack (its Profile written on the card by
    hand), and a player with no leave to create Regions, through the GM. Foundry v13 by the harness alone.
  - Smoke, flames, frost, sparks and fumes over them (zone-effects.mjs), no image or module with it: a Quality's file names its
    `zoneEffect`. Glass, Metallic, Bouncy, Dangerous and Desolated have their colour alone.
  - **For Ivo:** an Elemental Profile's Squares with no AoE no longer follow whoever took the Damage, as its text reads. The marks of Light
    (Darkened, Brightened) and Flooded are as they were.
  - Next: an attack's Sphere, Cone and Line picking its targets and marking Squares (markArea still marks characters); auras that follow;
    Bound Battlefield; Features turned to Glass.
- **2026-12-14 (Ivo's Claude):** in 0.3.50. chat.mjs automaticTicked: an effect set Automatic comes ticked in every trigger window.
- **2026-12-14 (Ivo's Claude):** in 0.3.49. effectLineOf with its "*" list; Petrification Plating's grip on Opponents alone
  (partyParts areOpponents); a rerolled Grapple Check settled again (grappleTurned, settleGrapple's `undo`); an Option with no text by
  its list line (optionOwnLines); the Transformation window's CSS under `.dbu-tf-window`; prerequisiteMet and the red "!"; `size.picked`
  for the Progression tab's Size.
- **2026-12-14 (Giuliano's Claude):** in 0.3.49.
  - Added Divine Acclimation, God-Like State, Base Form, Restrained Form and All-Out Form.
  - Fixed on the way, all from before: `transformationOutOfSequence` and `offerTransformationInto` were never told which effect called them
    (`wantsUse`), so "This" named no Transformation; use-maneuver.mjs charged the Transformation's Action out of sequence; a Null
    Stage gave Legend Realized; combat.mjs filled Divine Ki only in the God Ki State; offerOneOf's buttons at the start of a turn went on
    the last card (`withOffersHeld`); desperateEffect put two buttons on a card at once, and one was lost. Not tried in Foundry on the
    content that had them (Deep Red, Scalding Assault, That Actually Hurt, Warm Up, Desperate Support): the code and the harness only.
- **2026-12-13 (Giuliano's Claude):** in 0.3.49.
  - Added Tempered Fury, Grappler and Energy Poacher (Energy Drain: chat.mjs postEnergyDrain, rollEnergyDrain, energyDrainConcluded).
  - Fixed `answerCounter`: what answers counter-maneuver with `counter.free` is not held for the Counter's duration any more. Automatic,
    its use was spent there before `counterFree` asked for it, so it never made anything free. It touched Ivo's four Traits with it.
  - More than 1 Super Awakening is said on the Transformations tab (`awakeningCount`'s `supers`).
- **2026-12-13 (Ivo's Claude):** in 0.3.48. The pick window held to its sheet (`.dbu-benefit-overlay` rows minmax(0, 1fr)), its list
  scrolling.
- **2026-12-13 (Ivo's Claude):** in 0.3.47. racial.mjs traitPickWindow (the Wild Cards' window, general) and otherGrantPlan /
  setOtherGrant / otherGrantWindow - a `grantsOther` grant as one box on the Options tab; the sheet hides an Item a Transformation's
  Trait gives while set aside; Choices remaining skips "mastery"/"stacks".
- **2026-12-13 (Ivo's Claude):** in 0.3.46. A Transformation header `choicesOn: <Trait id>` (Monster Form's on Monstrous Ascension's
  Options tab; transformations.mjs choicesTraitItem/choicesOwnerOf, the `rowChoicesMissing` question); the Transformation Traits'
  "Choices remaining" sublist; Wild Cards not asked as gained, marked by unansweredOf's "wild" gap.
- **2026-12-12 (Ivo's Claude):** in 0.3.45. A Prerequisite's hover without "the table's to check".
- **2026-12-12 (Ivo's Claude):** in 0.3.44. The Transformation window's CSS scoped under `.dbu-tf` (it leaked onto the sheet's
  Transformations; transformation-window.mjs harness guards it); a Prerequisite a yellow "!" (`.dbu-tf-prereq`); racial.mjs
  changedEffectLine on trigger boxes' hovers; Fiendish Mastery (3)'s 3/Encounter.
- **2026-12-12 (Ivo's Claude):** in 0.3.43. Wild Cards: chosen one at a time entering it (chat.mjs pickWildCards radios); switched off
  as it is left (transformations.mjs wildCardsLeft, an updateItem hook); not had while off (actor-character racialTraits) and not listed
  (the sheet's #racialTraitChoices).
- **2026-12-12 (Ivo's Claude):** in 0.3.42. Goblin (3) into Apply effects, not Damage; the Transformation Maneuver granted for one thing
  only (transformations.mjs `into` spec: intoTerms/resolveInto; verbs transformationOutOfSequence, offerTransformationInto; Trait header
  `insteadOfState`); Wild Cards' verb words (compile-traits `bareWordsAsAmounts`); Keywords another effect changes shown changed
  (racial.mjs keywordChangesOf); Majin Style's Default Costume dropdown and the Wild Cards' box and window (wildCardPlan/wildCardsWindow).
- **2026-12-12 (Giuliano's Claude):** in 0.3.42. the nine Shinjin and time Awakenings (above). New verbs, questions, headers and the Moments
  `counter-used` and `uses-counted`: WRITING-EFFECTS 12g; always-states.mjs. A Unique Ability's Maneuver id is its Item's: read its file's by
  `uniqueLibraryOf`. `maneuver.unique` is never set: ask its `uniqueAbility` tag (use-maneuver.mjs magicalUnique). What a Profile inflicts by its Damage goes through `inflictedBy` (chat.mjs), so conditionGained knows who did it. An
  order decided for the Round is kept on `roundOrder`, put back by startRound.
  `noCounterActions` reads `counterActionsHeld`, known before the bulk of the pass; Pinned holds none.
- **2026-12-12 (Ivo's Claude):** in 0.3.41. the Damage's answers into Deal Damage (chat.mjs damageAnswers leaves `overkillOffer`, `incorporealOffer`,
  `goblinOffer` on the line - incorporealOpen / goblinOpen ask nothing; dealDamageChoices / dealDamageWindow's "Before the Damage" rows;
  what is ticked kept on the line through applyAttackDamage's `lineMarks`). Then Battle Born / Evil Points DR, Metallic Exoskeleton /
  Insect Shell, Concentrated Energy's Power Flare into hitSpends (beingHitAsked and exoskeletonSoak gone; their values in beingHitParts).
  Then Blessed by Fate into hitSpends ("on hit", the user's: before the Wound; fatedWound reads `blessedByFate`, asks nothing). The
  attacker's post-Wound asks (Unhinged, Offensive Design, Giant Gene, Colossal Demon) keep their window (the user's).
- **2026-12-12 (Ivo's Claude):** in 0.3.40. the hit's spends moved into Apply effects (chat.mjs `hitSpends` rows in `hitEntries`/`hitWindowHtml`,
  read into the answer's `spends`, paid by `applyHitSpends` in applyHitChoice, written by the `hitSpend` edit - its Category worked out again).
  toughReductionFor / greedReductionFor / adaptationReductionFor / refinedDefenderFor only keep what was spent when settled again; Tough
  Warrior's row has its pool chip. Left: Battle Born's and Evil Points' Damage Reduction (beingHitAsked) are still asked at the Damage, a
  window each.
- **2026-12-12 (Ivo's Claude):** in 0.3.39. Review passes over the Transformation window (5, the last two clean) and the user's Kaioken
  report: askTransformation `vet` (use-maneuver.mjs) before Enhanced Transformation spends; mostScales' Tier falls back to the Base Tier and
  the Power Level's on a first preparation; `$scales` and Realization's key read scalesOf; the window's `gradesOf` takes the file.
- **2026-12-11 (Ivo's Claude):** in 0.3.38. the Transformation Maneuver's window rebuilt from the owner's mockup - transformation-window.mjs
  `transformationWindow` (askTransformation opens it; postTransformation enters its `stageIds` after the Form, `intoTier` to Exhausting).
  Engine (12c22dae): inUseChanges' Transcended, mostScales/scalesOf, stressRequirementFor `stages` and `rows`, enteringTier, evolvedTogether,
  evolvedUnmet against a Form not in use. maneuvers.mjs overlayScrollbar exported for it. Harness tests/transformation-window.mjs.
  Then the Maneuver at its foot (the owner's): use-maneuver.mjs `transformingChoices` (Maneuver Items with `transforms`, Special/God
  ones only where opened) handed through askTransformation; askActionsSpent skips `transforms`; another picked is held to its uses,
  whyNotSpecial and permitted, its Actions to canAffordActions, before anything is paid.
- **2026-12-11 (Ivo's Claude):** in 0.3.38. the start of a turn / a Round says what it gave on its card: moments-runtime.mjs `withAnnouncementsHeld`
  holds what `announce` would post for those Moments; combat.mjs passes it to the turn's and the Round's card (postMoment `lines`,
  renderMoment draws them, `data-private-of` kept to Observers); what is ticked on those cards adds its lines there (answerMoment).
- **2026-12-11 (Ivo's Claude):** in 0.3.38. a Skill Clash's challenger may be offered two Skills (`clash.skills` -> `challengerSkills`), chosen on the
  card as the defender's are (`choose`, `skillPicked`, `prompt`); Enhanced Search (5) and Find use it instead of a window before the card.
- **2026-12-11 (Ivo's Claude):** in 0.3.38. the Absolute Attack by choice - Hefty Muscle (2), Size Matters (2), Wild Swings (2) - asked through
  postAttackOffers (a box in the attack window's Effects; declareQuestion) instead of their own windows (askHeftyAbsolute & co. gone;
  heftyAbsoluteTaken & co. spend them as taken). None offered where the attack is Absolute already (Herculean Power's Ultimate too).
  Then the rest asked the same way (the user's "otros efectos con la misma situacion"): Blaster Master (2)(3) / Magic Master (3) / Supreme
  Fist (3), Stealth Strike (2), Surprise Tactics (2) into postAttackOffers (askBlasterMaster & the two Clashes take postAsk); Monstrous
  Ascension (4), Battle Born / Evil Points on the Wound, Golden Beast (5), Dangerous Amplification (2)(4), Coup de Grace (4) into
  hitQuestions / answerHit's answered section. Left as windows on purpose: Minion Army (2) - its Master's, another player; Unpredictable
  Combat (6) - any Maneuver, not an attack; one-time setups (God Strike's, Finish Sign's, Tail Attack's).
- **2026-12-11 (Ivo's Claude):** in 0.3.38. Shapeshift's window (RULINGS.md "Shapeshift"): chat.mjs `shapeOffers`, `shapeWindowHtml`, `shapeWhyNot`,
  `chooseShape`, `giveShapeBestial`, applyShape / endShape with `shapeSwaps` (item-maneuver.mjs); aside.mjs sets the exchanged Racial
  Trait aside and the given Bestial Trait off once the shape ends; use-maneuver.mjs takes its Actions from the window; unique-ask.mjs asks
  Specific Form's Bestial Traits; racial.mjs `uniqueRestrictionChoices` (Vampire), `choicesFor` exported; `noShapeshiftSwap` on Majin
  Mass-Shift. Checked headlessly (attack-window.mjs) and the real window's HTML in a browser. **Not tried in Foundry.**
- **2026-12-11 (Ivo's Claude):** in 0.3.37. Absolute Attacks re-read from the owner's text, ruling B (RULINGS.md "Absolute Attacks"): the Damage stage
  split (applyAttackDamage `struck` / `landed`), then the hit stage (`absoluteReach`, `reachedBy`: Apply effects, Block, Barrier, the
  Intervene, Tides, Perfect Defense and Law-Defying offered; `absoluteOutcome` counting Block, Barrier, Divine Muscle), Heran-Raised (3)'s
  knock-through. Found on the way: `resourceLimits` used in chat.mjs without being imported (Perfect Defense's) - imported.
  Known gap: an Ally's Intervene for one an Absolute missed takes the Wound as the Intervene always does, not its half. **Not tried in Foundry.**
  Then, rechecked: Perfect Defense / Law-Defying taking the Absolute off still dealt its half (fixed); its half takes their being-hit answers
  (Superior's) and a hit's Damage steps (`damageAnswers`, shared with a hit's Damage and the Re-do); what lasts "until hit" ends with it; a third Absolute in a Round warned.
  The owner: their Soak / DR bonuses for being hit count on it. Those bonuses are now **one list**, `beingHitParts` (+ `beingHitAsked`),
  read by a hit's Damage, the Absolute's half and both previews - add a new one there only (RULINGS.md). The Apply effects preview had
  drifted (no Resilient Demon Lord, no DR bonuses) and now matches the Damage.
  The owner's repeated passes then found: Goblin (3)'s choice lost on a Re-do Wound; resettleWound (Re-do Wound) skipping an Absolute's
  half and dropping every Damage answer, the Technique's / Minion / Rubbery Body extras and before-wound's - it now shares `damageAnswers`
  and `woundExtraParts` with the Wound; the card's line not naming the answers or an Absolute's Barrier. Left: a Re-do that turns 0
  Damage into some does not ask before-wound's answers; a declined Undying / Incorporeal may be asked again on a Re-do.
  Further passes: the previews count a readied Iron Guard and the fixed parts of the Damage Reduction (Bludgeoning, a Weapon's fraction,
  Scarlet Spotter, Full Counter, a Called Shot's shelter); a Re-do Wound also redoes a Weapon's / Shield's blow, the Intervene and its
  spill-over (before-wound's kept), Attack Absorption's Ki and Adamantine Muscle's heal (their difference), and offers what answers being
  hit for none; it no longer gives Damage to one an Ally Intervened for. Bruising Wound (2) shares the Re-do's working out
  (`settleWoundAgain`, `woundRedoBranches`) instead of its own copy. Being-hit buttons (Petrification Plating, Full Metal Body, Brute,
  Tremendous Lord, Giant Gene (5), Yardrat Focus (4), Power of the Weak (6)) are offered to one an Absolute missed.
  Passes 13-19: previews show Full Metal Body's cut (one rounding inside the Absolute's half), Divine Muscle on an Absolute miss, and the
  Wound window each line as the Wound settles it (Intervene, Shield / Weapon / Buddy, Divine Muscle with True God of Power, a Barrier); a
  Re-do with only an Intervene left settles it. The previews still leave out what is asked or chosen at the Wound itself (the attacker's
  piercing, Damage Inhibitor, Combat Wisdom, a defending Talent's Soak, Metallic Exoskeleton, Battle Born, Evil Points, Energy Shield).
  Passes 20-25: an Absolute taken off (`absolute: false`) shows no half and says so on the card; owesWound owes none once it is taken
  off everyone; a Strike made again keeps Perfect Defense's / Law-Defying's / a won Saviour's no-hit (resettleAttack `keptOff`) and does
  not gather an Absolute miss's being-hit answers twice.

- **2026-12-10 (Ivo's Claude):** in 0.3.37. the attacker's Wound Roll window (RULINGS.md): chat.mjs prepareRoll `woundLayout`, `woundLeftHtml`,
  `strikeAgainOffers`, `bindStrikeAgain`, woundStage `{ missed }` and the follow-ups rolled inside (rollFollowUpStrikes `preset`,
  `attackSettles`), `woundRedo` / BRUISING_REDO in rerollWindow, `rerollShort`. The card's re-strike, Critical-Strike, Bruising and
  attacker-Reroll buttons removed. Checked in a browser on the real window's HTML. **Not tried in Foundry.**

- **2026-12-10 (Ivo's Claude):** in 0.3.37. Divine Healing in the Damage window's own section (chat.mjs `divineHealingOpen`, `divineHealingOffer`,
  dealDamageChoices `healing`, applyAttackDamage `divineHealing`); its card offer removed, Divine Judgement's kept. **Not tried in Foundry.**

- **2026-12-10 (Ivo's Claude):** in 0.3.37. the owner's answers to the second contributor's questions (RULINGS.md): no Re-do after a Willing failure
  (chat.mjs `failedOnPurpose`), Guard's Category step shown in `hitDamagePreview`; the Ki Point Cost box to count modifiers - built on
  their patch (0729a457, maneuvers.mjs `paintAttackCost`). "Triggered" among the Modifier Maneuvers is the core-rule Triggered Maneuver (traits/maneuvers/triggered.dbu).
- **2026-12-06 (Giuliano's Claude):** the attack window, Declare Defense and Apply effects (0.3.36) audited and **played in Foundry**
  (a Saiyan against a Saiyan, in a Combat, from the sheet's buttons): Declaration -> Make Attacking Maneuver, Called Shot and a Ki Wager
  on the preview, Declare Defense's Counters (Duel, Energy Cancel greyed with why), Guard priced 8(bT) [16] and paid 16, its Wound
  halved; Apply effects' "Wound Roll - x" matching the damage dealt; Re-do effects with Karmic Boost (Dodge 12 -> 18, missed, 1 Karma).
  No console errors. Three bugs fixed (CHANGELOG Unreleased): maneuvers.mjs `attackFormKey` (boxes sharing a name kept by name and
  value), the Modifier Maneuvers' Ki on the window's pools (`data-ki`, bindAttackPools), chat.mjs shieldableTargets asks `areAllies`.
  Not played: Signature Techniques, Power Flare, Block/Barrier/Saviour, Heartbeat, Divine Muscle, a Counter's effects, an Instant on a
  Declaration, more than one target, a player's (not GM) client. Questions for the owners in Open items ("The attack windows").
  Note for whoever runs a harness by hand: run it on an LF copy as tests/check.sh does (tests/lf-tree.py) - on this CRLF checkout
  tests/attack-window.mjs reports 3 false failures.

- **2026-12-05 (Ivo's Claude):** in 0.3.36. Apply effects rebuilt in Declare Defense's shape, with Re-do effects (RULINGS.md): chat.mjs `hitEntries` /
  `hitCounters`, `hitWindowHtml` / `hitActorWindow`, `hitDamagePreview`, `redoOffers` / `hitRerolls` / `runRedo`, `hitAnswersAwaited`;
  `counterAnsweredWith`; Divine Muscle on hit (`divineMuscleOnHit`), Instant Transmission: Saviour (`playSaviour` / `settleSaviour`). The
  re-defences' card buttons and the hit's Reroll removed. Checked in a browser on the real window code. **Not tried in Foundry.**

- **2026-12-05 (Ivo's Claude):** in 0.3.35. Respond renamed **Declare Defense** and redrawn in the attack window's shape (RULINGS.md): chat.mjs
  `defenseWindowHtml`, `respondActorWindow` (same answer object as before), the Counters as data (`counterChoices`, `layout`). Checked in
  a browser on the real window code. Reviewed whole: its build read `answersAttack` before declaring it (every character came out
  "could not be read") - fixed, and tests/attack-window.mjs now checks the build for any such read. **Not tried in Foundry.**

- **2026-12-05 (Ivo's Claude):** in 0.3.34. the attack card's Declaration stage (RULINGS.md): use-maneuver.mjs `declarationStaged`, `declareOnly`
  -> chat.mjs `postDeclaration` (DECLARATION_FLAG: form, use, provisional attack); `renderDeclaration` / `makeDeclared` -> useManeuver
  `make` (window restored: maneuvers.mjs `attackWindowForm` / `restoreAttackWindowForm`) -> postAttack `declarationCard`
  (`carryDeclaration`, `declaredFirst`). Declare held by the preview's `blocked`. The Strike-time Ki check removed. **Not tried in Foundry.**

- **2026-12-05 (Ivo's Claude):** in 0.3.33. Signature Technique prices for one use (RULINGS.md): Blitz as Multi-Profile's second
  Profile takes its 2(T) off (maneuvers.mjs `otherProfilesDiscountPerTier`); Efficiency added (Earthling-Raised...) or taken off by
  Employed for Skill makes the price again from the Technique's parts (`withUseEfficiency`, `kiCostParts`, `trimmed`); the window's Ki
  Point Cost names each change. **Not tried in Foundry.**

- **2026-12-05 (Ivo's Claude):** in 0.3.32. The attack window's preview reads what answers the declaration (chat.mjs
  `declarationMomentPreview`, Slots alone - Crimson Sacrifice (5)'s G(T)); its Ki Point Cost priced as paid (`energyControlDiscount`,
  Spiritual Apprentice), marked; its boxes pinned to 16x16 and in line. **Not tried in Foundry.**

- **2026-12-04 (Ivo's Claude):** in 0.3.31. The attack window's preliminary Strike and Wound are the attack as its card makes it:
  use-maneuver.mjs `rehearseDeclaration` runs useManeuverOnce's whole declaration chain `dry` on a stand-in (`rehearsalActor`,
  `dbuRehearsal`), chat.mjs `previewAttack` builds it as postAttack does (rows, offers answered from the window, Charges, Category).
  An attack declared and not made gives back what it took (`declarationSnapshot`/`undoDeclaration`, Life its effects paid, Way of the
  Pilot's Vehicle). Not in the preview: what answers the declaration (answerDeclare / declare-maneuver). **Not tried in Foundry.**

- **2026-12-04 (Ivo's Claude):** in 0.3.29. an attack's Ki checked as its Strike is rolled (RULINGS.md): the attack keeps how to price
  it again (`attack.priceCheck`: maneuvers.mjs `priceRecipe`, its cost; `tierPrices` as a fallback); chat.mjs `attackCostCheck`, first
  thing in resolveAttackWork, reads it again (`raisedPrice`) - the difference paid and shown on the card, or the attack cancelled and its
  window opened again for its player (query `dbu-ttrpg.redeclare`, `redeclareAttack`). **Not tried in Foundry.**

- **2026-12-04 (Ivo's Claude):** in 0.3.29. the owner's report on Spiritual Apprentice (a dropdown with no box, no hover). Every
  [Triggered] row of the attack window now has its box first (declareRowsHtml `-on`; a Signature's own picks and numbers get one put
  as drawn, `data-technique-fields`; Karmic Assault and a granted Super Profile too), its pick only the ways to take it, set = ticked
  (also as a number is typed). Each row's hover is its effect's printed line, found by the Slot it reads (racial.mjs `slotEffectLine`,
  `slot:` on every question). Checked in a browser on the real rows and DOM code; **not tried in Foundry.**

- **2026-12-04, later (Ivo's Claude):** in 0.3.28. The attack window reviewed and finished (31af3dc9..a1cffa87; RULINGS.md "No window of its own
  while an attack is declared"). Polished look (cards, gold headings, lit picks). Ascended Signature a box in the Options - unticked
  where passive, ticked where applied for this use (an Earthling-Raised pick, or Violent Monster's / Legacy's [Triggered] Effects row);
  while ticked, Karmic Assault and an Ultimate's own fields show (`maybeUltimate`). Rows now, not windows: Two-Step Strike, Employed for
  Skill (`declareQuestion` kind "picks"), Way of the Pilot, Vehicle Weapon, United Attack's Ally, whose Square mark, an Advantage's own
  choice beside it, Giga Flare/Super Combination Actions (Options), Throwing Technique (Maneuver list), Barrage (Profiles), and the
  second-level questions under their first (`when` "x>=N", "x!=v"). Rows kept to their column (no sideways scroll). Seen in a browser
  preview of the real window content; **not tried in Foundry.**

- **2026-12-04 (Ivo's Claude):** in 0.3.28. The attack window, all 6 stages (RULINGS.md "The attack window"; mockup v6 approved 2026-12-03).
  One fixed window (maneuvers.mjs `pickProfile`, `bindAttackWindow`, `bindAttackAsks`) for the Maneuver, its Profile or Signature,
  Modifiers, Weapon, Ki; a Signature's own questions and its Super Profiles (`superProfileRows`) as rows; every question asked once it
  is declared or made goes through `declareQuestion` (or `declareWait`/`declareConfirm`): probed from the window as rows, answered
  there (`windowPicks.asked`), else its own window as before. postAttack's questions are one list (`postAttackOffers`). The preliminary
  Strike and Wound at the top (chat.mjs `attackPreview`). An attack's use is counted once its Strike and defences are rolled
  (`pendingUse`, `settlePendingUse`). Not tried in Foundry. Still their own window: anything asked of another (an Ally's Glass
  Combat, a Master's Caste Combat or Minion Army, Dedicated Spotter) - the rest moved in later the same day (below). The Willing Failure box that the
  declaration's Triggered window carried is gone (each roll still offers it).

- **2026-12-03 (Ivo's Claude):** in 0.3.27. No windows as a Trait or Talent is gained (RULINGS.md): its Options and choices are made
  by hand on its sheet, marked amber till then (racial.mjs `pendingOf`); a race's own Traits too (Set Racial Options still asks them
  in one window). Meanwhile only the blocks naming an unmade choice are left out (`unansweredOwn`). A Transformation's own Special
  State (Berserk, Flow, Desperate Hero) in Manage only with that Transformation. Not tried in Foundry.

- **2026-12-03 (Ivo's Claude):** in 0.3.26. [Triggered/Threshold] and [Triggered/Defeated] only for your own (RULINGS.md; chat.mjs
  `ownMomentOnly`). Glass/Time Profiles left out of every Profile list without access (`profileOpen`). Enhanced Search (5) asks
  Perception or Clairvoyance. A Clash won outright says what won it (Energy Core, God Ki...). Energy Charges for Battle Born asked as
  a number (`battleBornCharges.per/.max`) - Saiyans Are a True Warrior Race (7) and Back to Basics (4), both Giuliano's Traits, only
  those effects changed. A Maneuver's Description tab is one editor opened on its entry; rewritten, it replaces the entry on the row
  (maneuvers.mjs `maneuverEntry`, `entryHtml`). A Transformation Trait may change a Grade's column on the Grade box (`gradeChange`,
  Deep Red's Life Cost). Progression shows the Racial Life Modifier with its workings; the Stress Bonus's workings moved to the
  Transformations tab. Combat Recovery with Quick Sleep: reported without its card, not reproduced (the card came the next time).
  None of it tried in Foundry.

- **2026-12-01 (Giuliano's Claude):** tokens as big as their Size (the user's): `module/token-size.mjs` keeps a character's, Minion's,
  Adversary's or Fusion's tokens to its Size's Squares, about the centre. Tried in Foundry: Oozaru 1x1 -> 4x4 and back to the same spot.
  Our reading: Ki Avatar's Gigantic counts for the Squares too. Tiny and Nano stay one Square (no visual scale; the user chose so).

- **2026-11-30 (Giuliano's Claude):** the 12 Transformation Talents (the user's link): Blinding, Bursting, Desperate, Enhanced, Forceful,
  Under Pressure, Specialized, Inspiring, Overwhelming, Powerful Heartbeat, Relax to Recover, Self Control - the Category's roster now the
  page's 12. New generic pieces: `enteredKind`/`aspectLost` questions, `apparel-burst`/`revert-all` Moments, `legendAgain`/`legendShared`/
  `enteredGains`/`rollToIgnoreAspect` verbs, `instantRound.<id>` (a Maneuver's own Instant button), a row's `givenAspects`/`boost`, the
  `transformationOrLine` choice, `higher-stages` in `grantsAspectTo:`, `opponentsHolding` auras. Found in Foundry and fixed: a
  Transformation card's offers asked their `requires` with no context (an `enteredKind` never held there), the Stress Test window showing
  1d10 when rolled twice, an Instant just before refusing one used Out-of-Sequence, a Stress Test to remain in it (Straining) not rolled
  twice. Tried in Foundry: Enhanced into Super Saiyan 1
  (Requirement 14, `2d10kh`, FO/MA 3(T)), the card offering Blinding (1)(2), Forceful (2), Inspiring (2); Inspiring's taking back
  Legend Realized (7 Life, 34 Ki); Desperate's halving (186 to 93, the test made); Relax to Recover's Instant Revert and its Surge
  (+36); Surgency in the Normal State; Self Control's roll. Then in a real Combat: Blinding (2) for 1 Action and Forceful (2) at the
  Opponents in reach (Blinded; 12 Life lost), the two auras (an Ally's Wound +2, an Opponent's Soak -2 at Tier 2, gone outside a Form),
  Under Pressure (2) below Injured (Legend Realized again, +28), Bursting (3) giving Bursting (the Top Layer destroyed) and (2) after it,
  Specialized (3) into Kaioken out of sequence (`2d10kh`), Overwhelming (2) rolling its own (13 lost by each Opponent), Powerful Heartbeat
  (Super Saiyan 2 Heartbeat LV1 from Super Saiyan 1, allowed at Stress Bonus 9 + 1, its Energy Charge on the attack). Not tried: Self
  Control (1)/(2) in a Combat, Relax to Recover in a Combat. Small things: Under Pressure (2)'s two ticks read alike; Specialized (3)'s
  window does not preselect the chosen one. Readings to confirm with the owner:
  Powerful Heartbeat's "+1 level" gives LV1 to a Stage without Heartbeat; Desperate's halving asked after every failed Stress Test, entering or remaining (the user's, 2026-11-30: even where it does not make it, to fall to low Life on purpose);
  Inspiring/Overwhelming take back the entering Legend Realized (rolled when none was given), "a Sphere" read as Standard; Self
  Control's "lost" read as its file has Rampaging and it as it stands does not; Enhanced into Forms only; Specialized's roll twice for
  every Stress Test into it or while in it (to remain too - the user's, 2026-11-30); a Stress Test's Reroll keeps its `kh`.

- **2026-11-29 (Giuliano's Claude):** Immensely Wrathful (the user's link) with Directed Wrath as Wrathful's Transcendent Trait
  (`transcendentFor:`; masteryMax counts it). Tried in Foundry: Wrathful entered Transcended through the Transformation Maneuver (Stress
  Test 12, its tick offered), Scaling (LV2), Insight 1(T), Rampaging ignored, Wound and Soak 1(T); `hit-below-soak` fired by hand gave
  the two buttons, the Basic Attack taken Out-of-Sequence with 1 Energy Charge; (5) at 80 of 193 Life put it at 95 (Bruised's line 96)
  and offered the Transformation Maneuver. Not tried: a real attack's Damage under the Soak firing it, nor a real Direct Hit.
  Readings to confirm with the owner: [Enhanced] read as [Passive]; (4)'s Transcendent Aspect always given (the tick is the choice);
  Scaling given only once Transcended, so the entering window does not offer the Scales - the table's to raise them.

- **2026-11-29 (Giuliano's Claude):** dice in an effect's amount threw in Foundry 14 ("terms that cannot be
  synchronously evaluated") - found using Guerilla Combat; amounts.mjs `diceRolled` rolls each die before the Roll. Tried in Foundry
  with a real Combat: Desperate Battle counted from its Combatants (an Ally listed, the Defeated left out), Guerilla Combat's two
  Clashes (Guard Down and Staggered, gone at the turn's end), 2 Rebellion spent for +2(T) on its Clash, 1 offered defending and one
  gained on a Clash lost, Rebellion 0 at the turn's end, Lone Warrior (5) from Defeated (20 of 216 Life, the turn taken at once).

- **2026-11-29 (Giuliano's Claude):** in 0.3.22 (pushed): Lone Warrior, Saiyan Elite, Rebellious Spirit and Future Super Saiyan (the
  user's links), and Full Power Super Saiyan's You Can't Destroy What I Am! (2)-(4) with them. New machinery, all generic:
  - `desperateBattle.ruling` (written in the Tier phase, so every later effect reads it) and the questions `desperateBattle`,
    `allyDefeated`, `clashOpenedAgainst`, `selfDefeated` (conditions.mjs `encounterOthers`: the Combatants, else the scene).
  - Verbs `lifeJustBelow(<threshold>)` and `lifeToKi(n[, safe])` (chat.mjs `lifeToKi`: a safe one passes the Thresholds crossed
    and skips Reduced Momentum); `areaClash` takes `targets`, `strike`, `turn` (until the end of this turn), `exploit`.
  - Slots `energyCharges.max` (maneuvers.mjs `maxEnergyCharges`), `steadfast.spend.<resource>` and
    `clash.spend.<resource>.<defending|special>`: a resource's stacks ticked in the Steadfast and Clash windows, +2 a stack on a Skill
    Clash, else 1(T); `clash-lose` Moment fired for the loser.
  - `leavesStates:` header, on a Transformation or a Trait of it: those States left with it (transformations.mjs leftTransformation).
  - The Desperate Hero Special State (`states/`), its S written in the Trait that enters it.
  - `$S` in an inherited Trait is now the Stage of its Line in use, +1 with an Evolved Stage in use (one or more) (transformations.mjs
    `stageLetter`): Stand Against Evil in Super Saiyan 2, Sparking Momentum in Super Saiyan 3 read 2 and 3 (the user's ruling).
  - Tried in Foundry: the four added to a test Saiyan, the Ruling and Guerilla Combat on, Desperate Hero's Wound/Surgency 1(T) and
    left with Future Super Saiyan, `lifeJustBelow(critical)` from Defeated (29 of 300), `lifeToKi` (10 Life for 10 Ki). Not tried:
    a live Clash spending Rebellion, Guerilla Combat's Clashes, a Desperate Battle counted from a real Combat.

- **2026-11-29 (Ivo's Claude):** in 0.3.19 (pushed):
  - **What pays Ki** (`module/ki-pools.mjs`, ruling in RULINGS.md): a chip beside every Ki price - Ki, DKP, NS, EP, SK, LP - and its
    window; `kiPayers`, `askKiPool`, `payKi`, `canPayKi`, `kiHeldMost`. The attack window's chips replace Wager Life Points, Wager
    Divine Ki, Pay with Narrative Stamina and the Maneuvers tab's Divine Ki box; `spendManeuverCost` reads `costPool` or asks;
    `chat.mjs payEffectKi` for every effect's price; `askPlayerAmount(..., { kiPay: true })` answers `{ amount, pool }`; a Triggered
    script's `ki.value -=` is a price asked in `writeStateful` (`paying`). **A new place that spends Ki: go through payKi /
    payEffectKi / spendManeuverCost, never write `system.ki.value` down by hand** (a loss - a drain, Draining - is not a price).
  - The God Ki Aspect makes Divine Ki usable while its Transformation is in use (`divineKi.usable`), ticked Active as well as entered.
  - Holding Back lowered no Tier of Power: the base Tier is now settled before the Tier phase, and `tierOfPower` read whole
    (`withEffects`, a `set` honoured) - actor-character.mjs.
  - A Maneuver used out of sequence is marked `usedOutOfSequence` as its use begins; postManeuver reads it.
  - The amount window (`showAmount`) laid out on two lines; Steaming Fury (2) Smokes everyone in its Sphere; Artificial Warrior (1)
    `toggle`; Master of Ki; the Technique window's Advantage chips (Energy Control's Homing, Refined Control's box opened live).
  - A thought on the Round not starting (above): every question asked at a turn's end waits for the player (a query with a 2-minute
    timeout) before combatTurnChange begins the Round - Overwhelming Mutant's, Withdrawn Aura's, a Power-lost question. A player
    who never sees the window holds the Round that long. Not tried; written for whoever looks.
- **2026-11-29 (the second contributor's Claude):**
  - Sheet fix: `breakdown.mjs` `ordered` drops empty rows (floorLine's null), which stopped a sheet opening.
  - **Being looked into:** the user reports a new Combat Round not starting in a GM + player test combat (no Actions or Capacity back,
    no Start of Combat Round card, its effects not run); the only console line was Foundry 14's deprecation of `-=` deletion keys
    (`stateSums.-=raging`, `conditions.mjs` stateSumChange), which only warns. Not reproduced here with the test actors (GM + player,
    player ending the turn: the Round began). `combat.mjs` combatTurnChange begins the Round after the leaving turn's end, so anything
    there that throws or waits on an answer holds it back.
- **2026-11-28 (Ivo's Claude):**
  - A race's own Traits are asked in one window, a page a Trait (`module/race-window.mjs` askPages, `racial.mjs` traitPage), then made
    with the answers (`racialItemFrom(..., {answers})`, `addRacialTrait(..., {made, grants})`). Picked ones (Majins, Minions), Factor
    Traits and Add Racial Trait keep their own windows. Closed early: every Trait given, unanswered parts empty; the Progression tab's
    "Set Racial Options" (next to Racial Grants) asks only those (`unansweredOf`, `answerRaceTraitQuestions`).
  - What a Trait gives by choice (`grantSpecsOf`: Other Traits, a Unique Ability, a Talent, a Factor Trait, a Dragon Ball, Installed
    Weapons) has its own pages, and the pencil a row each (`grantRowsOf` / `changeGrant`; a given Other Trait keeps its row, `grantSlot`).
  - Enhanced Organism: `exchangesRaceTrait` / `exchangeFactor` - Functional Purpose exchanged for an Alternate Upbringing Trait, asked;
    kept until said (`owedExchange`). `chooseExceptRacial: true` for "an additional Saving Throw". `skillRanked` offers None.
  - Greater Mutation (3) / Mastered Reincarnated (1) built: `allow restoreReplaced.<factor>;`. Syncs of one character run one at a time
    (no duplicate Traits). Settings' Debug holds Refresh Racial Traits and Refresh Talents.
  - New Transformations: Super Regeneration, God Class Up, Blessed by Fate, Warlock (every effect built, none left to the table but
    Manipulation Sorcery's Majin Mark / Karmic Empowerment Awakening - neither written), Peak Condition, Whimsical Majin (Wild Cards:
    `wildCardsOf`, chat.mjs `wildCards`), Power Boost and its Variant Majin Power. New generic pieces: the surge verb's 6th number
    (Surgency raised), `strike.magicProfile.<id>`, `counterMark.<id>` (a mark for a Counter Maneuver's duration), `fillResourceFor`,
    `enterStateOneOf`, the `power-spent` Moment, `power.delayLoss`, `draining.half` (the Draining Aspect), Manage's As Instant (`instantMode`),
    `payCounter(..., { defence })` for the Intervene's Option, a Basic Attack's borrowed Super Profile (`borrowedSuper`).
  - Ruling: a [Triggered/Start of Turn, 1/Encounter] effect has no Triggered/Automatic button (`chosen`) - docs/RULINGS.md; ten changed.
  - Then Godly Powers (Legendary Form: the `divine-spent` Moment, Divine Ki on rolls / Might Clashes / from a Ki Surge, `divineKi.usable`,
    `outOfSequenceOn(n)`) and Perfected Constraint (Generic Evolved: `draining.toLife`, `power.keepForLife`; "Equal to Original Form" read).
    Stacks of Power lost any way - clock, spent, taken off - answered by durations.mjs `registerPowerLossHooks` (rulings in docs/RULINGS.md).
  - Not done: High Majin Power (1) takes its 4(bT) Life before the Power Up out of sequence, so cancelling it still costs the Life (a
    block's Slot writes run before its verbs). All of today's work is untested in Foundry.
- **2026-11-28 (the second contributor's Claude):** the Adversary Transformations' gaps closed, all generic:
  - `costs N counter` paid in every window: offerTriggers (dodged-attack, hit-not-knocked...), answerDeclare, Respond (applyResponses,
    after the Counter played) and the hit (applyHitChoice) - payTickedCounterCosts.
  - Resource headers `resourceHalvesDamage` (Numb: a stack, the Damage halved - halveByResource), `resourceDrainedByDamage` +
    `resourceEmptyLeaves: <transformation>` (Armor Points lowered by the Life Points an attack takes, at 0 the Transformation left -
    drainOnDamage). Our reading: Super Armor lowers both Life and Armor Points ("by the same amount", not "instead").
  - Verbs `conditionOnLeave(<transformation>, <condition>, <stacks>, <duration>)` (leftTransformation), `lifeBelowNextThreshold(<threshold>)`
    (Desolated's end of turn), `shedForAdversaryActions(<except...>)`, `inflictedLosesKi(highest|<attribute>)`.
  - Moment `inflict-condition` (chat.mjs conditionGained: any Combat Condition on an Opponent, `inflictedUuid`).
  - Slots `chargingAssault.capPerTier` (signature.mjs), `combatRecovery.halfSurgency` (combat-recovery.dbu), `united.teamworkMultiplier`
    (united-attack.mjs), `clash.adversaryBump` (a box in a Save or Skill Clash, Fairy's way), `allyDamage.basicAttack` (an offer on the
    attack's card); `ignoresQualities:` read on Transformation Traits too (registry.mjs qualitiesSuffered - Corruption (3)).
  - Bruiser (4)'s Gigantic Grip is `wrestler.grip` (the same words as Wrestler (1)). Unbreaking Tide (3)'s "for 1 Combat Round" read as
    till the start of your next turn (our reading).
  - Rulings from the owner in docs/RULINGS.md ("Adversary Transformations"). Tried in Foundry (Quench, 114/114): the new verbs, headers
    and Slots on real actors. By hand, a Basic Attack each: against Pain Addict with 2 Numb, 23 Damage taken as 11 (a stack left); against
    Unbreaking Tide with 5 Armor Points, 24 Damage - the Armor Points to 0, the Transformation left, 2 Broken; Dangerous Counter (3) ticked
    on hit-not-knocked spent an Adversary Action. Not tried by hand: the Clash box, the ally's offer.
  - The Deal Damage window shows the Damage as Numb leaves it (halvingResourceOf): "28 - 2 Soak - 0 DR / 2 Numb = 13", the Narrative
    Stamina and Thresholds read off 13 - tried in Foundry, 13 taken.
- **2026-11-27 (the second contributor's Claude):**
  - Overflowing Power and the 15 other Adversary Transformations from the owner's links (6 Lesser, 7 Greater Awakenings; Unbreaking
    Tide, Adversary Burst, Meteor Striker) with 7 Maneuvers of their own (Special, `source: Core Rule` - not Villainous, which every
    Adversary would get) and the Desolated Environmental Quality.
  - Machinery, all generic: `adversaryActionCost` on any Maneuver (use-maneuver.mjs adversaryCostRefused / payActions); verbs
    `spendAdversaryActions(all|any, <resource>)`, `gainStamina`, `spendStamina`, `multiplyStamina`, `knockedJustBelow`; Slots
    `narrativeStamina.multiplier`, `area.anyAdded` (+`Round`, `AdversaryCost`), `area.destructiveAdded` (maneuvers.mjs
    askAnyAddedArea), `damage.vsMinions.multiplier`, `speed.byForce`, `adversaryLife.multiplier`; predicates `opponentInMelee`,
    `opponentWithin(<magnitude>)`, `allOpponentsLowerTier`, `targetsAllLowerTier`, `targetBelowThreshold(<threshold>)`; Moment
    `opponent-start-of-turn` (offered on that turn's own card: announceTurn adds the answerers to its subjects); `areaClash` with
    `fullMight`, `impulsiveVsCorporeal`, or no outcome (a move, the table's).
  - Moment cards: Apply effects on another's turn card fires `opponent-start-of-turn` (its `opponentUuid` the turn-taker), and pays `costs N counter` (payCounterCosts) - tried in Foundry: Meteor Striker (2) spent an Adversary Action and offered Basic Attack / Signature Technique.
  - Readings of our own, confirmed by the owner 2026-11-28 (docs/RULINGS.md) - Stable Foe (6) since then asks how many.
- **2026-11-27 (Ivo's Claude):**
  - The race gives its Racial Traits: `module/race-traits.mjs` (raceTraitPlan, syncRaceTraits, exchangeChoices/exchangeRaceTrait,
    resetRaceTraits), `system.racialPicks`, `system.debug.showAddRacialTrait`, `races/majin.json secondaryChoices: 4`, a one-time
    reset (world setting `raceTraitsReset`), harness `tests/race-traits.mjs`. An exchanged Factor Trait keeps `flags.dbu-ttrpg.exchangedFor`.
  - Added Greater Mutation (its (3) built 2026-11-28, see above).
  - Added Saiyan Prodigy: `resourceOverflowOf` / `resourceOverflowWhen` (traits.mjs resourceDefinitions, moments-runtime.mjs gainOneOf) and the `overflow.<name>` flag Slots.
  - Added Super Majin. Its (4) (what may be changed as it is gained) is the table's, done by hand on the sheet.
  - Added Unkillable Majin and Grand Awakenings: `slot: grand` + `grandTrigger: N` on the Trait, the verb `grandTrigger()` (the
    Awakening's `flags.dbu-ttrpg.grandMet` = this Combat's id), the predicate `grandTriggerMet`, the Full Awakening Maneuver
    (`traits/maneuvers/full-awakening.dbu`, verb `fullAwakening()`, `grandOn`), the `full-awakening` Moment.
  - Minions and Fusions with Transformations (the owner's links to /minions/ and /fusion/): Duplicates copy Transformation Items
    (`minion-make.mjs isDuplicatedItem`); `MINION_AWAKENING_LIMIT`; a Fusion's Awakening left out by `flags.dbu-ttrpg.fusionOff`
    (`transformations.mjs fusionLeftOut`, read by `inUse` and `awakeningCount`). A non-Duplicate Minion's Enhancements and Forms
    are the ARC's to give by hand, as the page says.
  - `module/content-ready.mjs`: the actor sheets' `render` waits on the content loaded in `setup` (`waitForContent`).
  - A Maneuver added to the system reaches old characters by itself: a GM `ready` hook gives missing core Maneuver Items once
    (`flags.dbu-ttrpg.coreGranted`). A `ready` hook that reads content files must `await contentLoaded` (setup is async).
  - Trait text on the sheet: `racialTraitLines(item, live)` - with `live` (the sheet's `#liveOf`) the site's style, uses left,
    Automatic, and real values in brackets (`realValues`, hidden by `system.hideRealValues`). Without `live`, as printed: what
    reads its HTML for "(N)-" (the [Constant] lines, harnesses) relies on that.
  - Trait rows' buttons: Foundry gives every button `min-height: var(--button-size)`; a small button needs `min-height: 0` beside
    its `height` (`.trait-arm`, `.trait-control`). The owner's choices for the Trait text are in `docs/RULINGS.md`.
- **2026-11-26 (Ivo's Claude):**
  - Added Super Kaioken: headers `initial:` (a Special Enhancement's Initial Enhancement) and `onlyAlongside:`.
  - Respond: the Direct Hit box shows the Category lowered by ticked Direct Hit effects (`categorySteps`, `damageWith`).
  - Amount windows take a `note` (`askPlayerAmount(..., { note })`): `adaptationNote(held)`, `mostNote("4(bT)", full, most)`.
  - The verification battery moved into the repository (`tests/`); run `bash tests/check.sh`.
  - Added `CLAUDE.md`, `docs/`, `CHANGELOG.md` and `tools/reindex.py`, and updated `README.md`.
  - Added Steel Frame and Boiling Rage (with `sharesUses:`).
  - Fixed Ascended Signature through Quick to Master / Earthling-Raised (the Ascend choice and Karmic Assault now show).
  - Signature Technique uses are now recorded under the Technique's own id.
- **2026-11-21/22 (Ivo's Claude):**
  - Transformation cards: Apply effects for every Triggered/Transform effect, and out-of-sequence buttons with
    `offerOneOf`.
  - Added Giant's Vantage and Unsealed Instinct, Time-Skipper and Superior Super Saiyan.
