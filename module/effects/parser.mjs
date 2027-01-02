/**
 * Turning tokens into a program.
 *
 * Recursive descent, and deliberately forgiving in one way: it **collects** errors
 * instead of throwing on the first. An author who mistyped three slot names should be
 * told about all three, not made to save four times to find them.
 */

import { tokenize, T } from "./lexer.mjs";
import * as A from "./ast.mjs";
import { validateProgram } from "./ast.mjs";

/** Block keywords that say what mode the effect is in. */
const MODES = ["passive", "triggered", "automatic"];

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.i = 0;
    this.errors = [];
  }

  /**
   * The cursor never runs off the end.
   *
   * Past the last token every read is EOF and `next` stops advancing, so a file that
   * ends mid-statement produces an error like any other mistake. This parser exists to
   * collect problems rather than throw them: a Trait that threw here would take
   * `prepareDerivedData` down with it and leave the whole character unusable, which is
   * a much worse answer than "line 3: this block is never closed".
   */
  peek(offset = 0) {
    return this.tokens[Math.min(this.i + offset, this.tokens.length - 1)];
  }

  next() {
    const token = this.peek();
    if (this.i < this.tokens.length - 1) this.i++;
    return token;
  }

  atEnd() { return this.peek().type === T.EOF; }

  is(type, value) {
    const t = this.peek();
    return (t.type === type) && ((value === undefined) || (t.value === value));
  }

  accept(type, value) {
    if (!this.is(type, value)) return null;
    return this.next();
  }

  expect(type, value, what) {
    const t = this.accept(type, value);
    if (t) return t;
    this.fail(what ?? `Expected ${value ?? type}.`);
    return null;
  }

  fail(message, token = this.peek()) {
    this.errors.push({ message, line: token?.line, column: token?.column });
  }

  /** Skip to the end of the current statement, so one mistake does not cascade. */
  recover() {
    while (!this.atEnd() && !this.is(T.PUNCT, ";") && !this.is(T.BRACKET, "[")) this.next();
    this.accept(T.PUNCT, ";");
  }

  // --- Program --------------------------------------------------------------

  parseProgram() {
    const blocks = [];
    while (!this.atEnd()) {
      if (!this.is(T.BRACKET, "[")) {
        this.fail("Every effect starts with its keyword in brackets, like [passive].");
        this.recover();
        continue;
      }
      const b = this.parseBlock(blocks.length + 1);
      if (b) blocks.push(b);
    }
    return A.program(blocks);
  }

  parseBlock(index) {
    this.expect(T.BRACKET, "[");

    const header = [];
    while (!this.atEnd() && !this.is(T.BRACKET, "]")) header.push(this.next());
    this.expect(T.BRACKET, "]", "This effect's keywords are never closed with ].");

    const b = this.readHeader(header, index);

    const statements = [];
    let requires = null;
    while (!this.atEnd() && !this.is(T.BRACKET, "[")) {
      // `requires` is the condition for the effect being available at all, which the
      // sheet reads to grey a Maneuver out and say why. An `if` inside the body is a
      // plain branch and cannot serve for that - it would run and do nothing.
      if (this.is(T.WORD, "requires")) {
        this.next();
        requires = this.parseExpression();
        this.accept(T.PUNCT, ";");
        continue;
      }
      const s = this.parseStatement();
      if (s) statements.push(s);
    }

    return A.block({ ...b, index, requires, statements });
  }

  /** The bracketed keywords: the mode, the moment, the budget and the modifiers. */
  readHeader(tokens, index) {
    const groups = [[]];
    for (const t of tokens) {
      if ((t.type === T.PUNCT) && (t.value === ",")) groups.push([]);
      else groups[groups.length - 1].push(t);
    }

    let mode = "passive";
    let moment = null;
    const budget = {};
    const modifiers = {};

    for (const group of groups) {
      if (!group.length) continue;

      // A comma is not required between keywords: `[passive per stack]` is one group
      // holding two of them, and reading only the first silently dropped the rest -
      // which is exactly the quiet failure this language exists to prevent. So a group
      // is walked rather than assumed to hold one keyword.
      let at = 0;
      while (at < group.length) {
        const first = group[at];
        const rest = group.slice(at + 1);
        const word = String(first.value);
        // How many tokens this keyword consumed, set by whichever branch takes it.
        let took = 1;

        // `triggered/combat-roll`, and `defeated(Focus)` for the ones that name a subject.
        if (MODES.includes(word)) {
          mode = word;
          if (rest[0] && (rest[0].value === "/")) {
            moment = String(rest[1]?.value ?? "");
            took = 3;
            if (rest[2]?.value === "(") {
              moment += `(${rest[3]?.value ?? ""})`;
              took = 6;
            }
            else if (rest[2]?.value === "/") {
              moment += `/${rest[3]?.value ?? ""}`;
              took = 5;
            }
          }
          at += took;
          continue;
        }

        // `1/round`, `2/encounter`
        if ((first.type === T.NUMBER) && (rest[0]?.value === "/")) {
          const per = String(rest[1]?.value ?? "");
          if ((per === "round") || (per === "encounter")) budget[per] = first.value;
          else this.fail(`"${per}" is not a period; use round or encounter.`, first);
          at += 3;
          continue;
        }

        // `1 + $M/encounter`: a limit a Mastery raises ("Increase the [x/Encounter] Keyword by M").
        if ((first.type === T.NUMBER) && (rest[0]?.value === "+") && (rest[1]?.type === T.NUMBER) && (rest[2]?.value === "/")) {
          const per = String(rest[3]?.value ?? "");
          if ((per === "round") || (per === "encounter")) budget[per] = first.value + rest[1].value;
          else this.fail(`"${per}" is not a period; use round or encounter.`, first);
          at += 5;
          continue;
        }

        switch (word) {
          case "before": modifiers.before = true; break;
          case "first":
            // Once, and the Encounter is the span that resets. Parsed and then honoured
            // by nobody until now, which made it a keyword that silently did nothing.
            modifiers.first = true;
            budget.encounter ??= 1;
            break;
          case "armed": budget.armed = true; break;
          // `outOfSequence` - it hands over an Out-of-Sequence Maneuver: never Automatic (the user's: it would spend the
          // trigger on a Surge that gives nothing, and take the one Out-of-Sequence Maneuver that trigger allows).
          case "outOfSequence": modifiers.outOfSequence = true; break;
          // `chosen` - asked as it happens, never Automatic: the player picks the moment (the user's: Warrior's Pride's
          // Superior, once an Encounter, is not always wanted the first time it could be).
          case "chosen": modifiers.chosen = true; break;
          // `anyTransformation` - a Transformation's Triggered/Transform that answers entering any, not its own alone ("Upon entering a
          // Transformation with..." - registry.mjs answersEntering).
          case "anyTransformation": modifiers.anyTransformation = true; break;
          // `toggle` - the other way: answering a moment a window offers (a Maneuver declared), it gets the
          // Triggered/Automatic button all the same - Automatic, it answers by itself; Triggered, the window asks (the
          // user's: Heroic Style's and Calculating Style's).
          case "toggle": modifiers.toggle = true; break;
          // `startsTriggered` - its Triggered/Automatic button starts on Triggered as it is gained, where every other starts
          // Automatic (the user's: Ferocious Fighter's Feral every turn).
          case "startsTriggered": modifiers.startsTriggered = true; break;
          // `effect 4` - which of the Trait's printed effects, "(4)-[Triggered]", this block is: how it is named on the
          // sheet (the user's).
          case "effect":
            modifiers.effect = Number(rest[0]?.value ?? 0);
            took = 2;
            break;
          case "per":
            if (rest[0]?.value === "stack") { modifiers.perStack = true; took = 2; }
            else this.fail('"per" is followed by "stack".', first);
            break;
          case "from":
            modifiers.fromLevel = Number(rest[0]?.value ?? 0);
            modifiers.levelled = true;
            took = 2;
            break;
          case "after":
            modifiers.after = String(rest[0]?.value ?? "");
            took = 2;
            break;
          case "costs":
            // `costs 1 counter` - a Counter Action, paid as it is ticked in its window - an Action converted into one
            // where the player says, as anywhere a Counter Action is paid (Divine Physique's).
            if (String(rest[1]?.value ?? "").startsWith("counter")) {
              budget.counter = Number(rest[0]?.value ?? 1);
              took = 3;
              break;
            }
            budget.actions = Number(rest[0]?.value ?? 1);
            modifiers.activated = true;
            // `costs 1 action`, with the noun spelled out the way the rulebook says it.
            took = (String(rest[1]?.value ?? "").startsWith("action")) ? 3 : 2;
            break;
          case "on":
            // `[on applied]`, `[on removed]` and `[on used]` are moments of their own.
            mode = "automatic";
            moment = { removed: "on-removed", used: "on-used" }[rest[0]?.value] ?? "on-applied";
            took = 2;
            break;
          case "instant":
          case "standard":
          case "counter":
            if (rest[0]?.value === "maneuver") {
              modifiers.grantsManeuver = word;
              modifiers.activated = true;
              took = 2;
            }
            else this.fail(`"${word}" here is followed by "maneuver".`, first);
            break;
          default:
            this.fail(`"${word}" is not a keyword this system knows.`, first);
        }

        at += took;
      }
    }

    return { mode, moment, budget: Object.keys(budget).length ? budget : null, modifiers };
  }

  // --- Statements -----------------------------------------------------------

  parseStatement() {
    if (this.is(T.WORD, "if")) return this.parseIf();
    if (this.is(T.WORD, "forbid") || this.is(T.WORD, "allow")) return this.parseForbid();

    // Either an assignment to a Slot, or a verb call.
    if (this.is(T.WORD)) {
      const name = this.peek();
      if (this.peek(1)?.type === T.PAREN && this.peek(1)?.value === "(") {
        const call = this.parseCall();
        this.accept(T.PUNCT, ";");
        return A.invoke(call.fn, call.args);
      }

      this.next();
      const op = this.accept(T.OPERATOR);
      if (!op) {
        this.fail(`"${name.value}" is not doing anything. Did you mean to change it, with += or =?`, name);
        this.recover();
        return null;
      }

      const operation = { "+=": "add", "-=": "add", "*=": "multiply", "=": "set",
                          "min=": "min", "max=": "max", "/=": "multiply" }[op.value];
      if (!operation) {
        this.fail(`"${op.value}" cannot be used to change a value.`, op);
        this.recover();
        return null;
      }

      let amount = this.parseAmount();
      // `-=` is an add of the negative, and `/=` a multiply by the reciprocal, so the
      // engine only ever has to know about two directions instead of four.
      if (op.value === "-=") amount = A.binary("-", A.flat(0), amount);
      if (op.value === "/=") amount = A.binary("/", A.flat(1), amount);

      this.accept(T.PUNCT, ";");
      const dice = (amount?.type === "dice");
      return A.assign(String(name.value), dice ? "add-dice" : operation, amount);
    }

    this.fail("This is not something an effect can do.");
    this.recover();
    return null;
  }

  parseIf() {
    this.next();
    this.expect(T.PAREN, "(", "An if needs its condition in brackets.");
    const condition = this.parseExpression();
    this.expect(T.PAREN, ")", "This condition is never closed.");

    const then = this.parseBody();
    let otherwise = [];
    if (this.accept(T.WORD, "else")) otherwise = this.parseBody();

    return A.branch(condition, then, otherwise);
  }

  /** A body is either braces, or the single statement that follows. */
  parseBody() {
    if (!this.accept(T.BRACE, "{")) {
      const one = this.parseStatement();
      return one ? [one] : [];
    }
    const statements = [];
    while (!this.atEnd() && !this.is(T.BRACE, "}")) {
      const s = this.parseStatement();
      if (s) statements.push(s);
    }
    this.expect(T.BRACE, "}", "This block is never closed with }.");
    return statements;
  }

  parseForbid() {
    const kind = String(this.next().value);
    const parts = [];
    while (!this.atEnd() && !this.is(T.PUNCT, ";")) parts.push(this.next());
    this.accept(T.PUNCT, ";");

    // Everything after the verb describes what is being forbidden. It is kept as
    // written rather than parsed into a shape, because what each one means belongs to
    // the rule it names and not to the grammar.
    const what = parts.map(t => (t.type === T.STRING) ? `"${t.value}"` : String(t.value)).join(" ");
    return A.forbid(what, { allow: kind === "allow" });
  }

  parseCall() {
    const name = String(this.next().value);
    this.expect(T.PAREN, "(");
    const args = [];
    while (!this.atEnd() && !this.is(T.PAREN, ")")) {
      args.push(this.parseAmount());
      if (!this.accept(T.PUNCT, ",")) break;
    }
    this.expect(T.PAREN, ")", `The arguments to ${name} are never closed.`);
    return { fn: name, args };
  }

  // --- Amounts --------------------------------------------------------------

  parseAmount() { return this.parseTernary(); }

  parseTernary() {
    const condition = this.parseAdditive();
    if (!this.accept(T.PUNCT, "?")) return condition;
    const then = this.parseAmount();
    this.expect(T.PUNCT, ":", "A ? needs a : and a second amount.");
    const otherwise = this.parseAmount();
    return A.ternary(asCondition(condition), then, otherwise);
  }

  parseAdditive() {
    let left = this.parseMultiplicative();
    while (this.is(T.OPERATOR, "+") || this.is(T.OPERATOR, "-")) {
      const op = String(this.next().value);
      left = A.binary(op, left, this.parseMultiplicative());
    }
    return left;
  }

  parseMultiplicative() {
    let left = this.parseUnary();
    while (this.is(T.OPERATOR, "*") || this.is(T.OPERATOR, "/") || this.is(T.OPERATOR, "%")) {
      const op = String(this.next().value);
      left = A.binary(op, left, this.parseUnary());
    }
    return left;
  }

  parseUnary() {
    if (this.accept(T.OPERATOR, "-")) return A.binary("-", A.flat(0), this.parseUnary());

    if (this.is(T.NUMBER)) {
      const value = this.next().value;
      const scale = this.accept(T.SCALE);
      if (!scale) return A.flat(value);
      if (scale.value === "T") return A.perTier(value);
      // "(WT)" - multiplied by the Weather Tier of the Battle Weather this character is
      // standing in. Written on a Battle Weather's own effects, where the Tier is the one
      // that Weather was set at.
      if (scale.value === "WT") return A.perWeatherTier(value);
      return A.perBaseTier(value);
    }

    if (this.is(T.DICE)) {
      const formula = String(this.next().value);
      const scale = this.accept(T.SCALE);
      return A.dice(formula, scale ? String(scale.value) : null);
    }

    if (this.is(T.STRING)) return { type: "name", value: String(this.next().value) };

    if (this.accept(T.PAREN, "(")) {
      const inner = this.parseAmount();
      this.expect(T.PAREN, ")", "This bracket is never closed.");
      return inner;
    }

    if (this.is(T.WORD)) {
      const word = String(this.peek().value);
      if ((word === "true") || (word === "false")) {
        this.next();
        return A.boolean(word === "true");
      }

      if (word === "L") {
        this.next();
        const scale = this.accept(T.SCALE);
        return A.level(scale ? String(scale.value) : null);
      }

      // The three sets of dice the character already has, by name. Written as a word
      // rather than a formula because what they come to depends on the character.
      if (NAMED_DICE[word]) { this.next(); return A.dice(null, null, NAMED_DICE[word]); }

      if (this.peek(1)?.type === T.PAREN && this.peek(1)?.value === "(") {
        const call = this.parseCall();
        // A word followed by brackets is either arithmetic or a question. Which one it
        // is depends on the name, and only the engine knows that list.
        return PREDICATE_NAMES.has(call.fn)
          ? A.predicate(call.fn, call.args.map(unwrapName))
          : A.call(call.fn, call.args);
      }

      this.next();
      return BARE_PREDICATES.has(word) ? A.predicate(word) : A.path(word);
    }

    this.fail("An amount was expected here.");
    this.next();
    return A.flat(0);
  }

  // --- Conditions -----------------------------------------------------------

  parseExpression() { return this.parseOr(); }

  parseOr() {
    let left = this.parseAnd();
    while (this.accept(T.OPERATOR, "||")) left = A.logical("||", left, this.parseAnd());
    return left;
  }

  parseAnd() {
    let left = this.parseNot();
    while (this.accept(T.OPERATOR, "&&")) left = A.logical("&&", left, this.parseNot());
    return left;
  }

  parseNot() {
    if (this.accept(T.OPERATOR, "!")) return A.not(this.parseNot());
    return this.parseComparison();
  }

  parseComparison() {
    if (this.accept(T.PAREN, "(")) {
      const inner = this.parseExpression();
      this.expect(T.PAREN, ")", "This condition is never closed.");
      return inner;
    }

    const left = this.parseAdditive();
    const op = ["==", "!=", "<", "<=", ">", ">="].find(o => this.is(T.OPERATOR, o));
    if (!op) return asCondition(left);

    this.next();
    return A.compare(op, left, this.parseAdditive());
  }
}

/** Questions the engine answers, as opposed to arithmetic it works out. */
const PREDICATE_NAMES = new Set([
  "bonded",
  // An Opponent within a Sphere centred on you; a target below a Health Threshold.
  "opponentWithin", "targetBelowThreshold",
  "benefiting", "hasResource", "madeThrough", "inState", "hasCondition", "targets", "aoeHits", "attacking",
  // The Foundation of the attack whose roll answered the Moment - Archetype Focus's; the Focused Foundation (Archetype
  // Defense's).
  "ofFoundation", "focusedOn",
  // The Natural Result a Moment carries (Demon Genes').
  "naturalAtLeast", "lostAtLeastBT", "spentAtLeast", "attackSpentAtLeast",
  "wearing", "inEnvironment",
  // Elemental Adaptation's: a Profile some Battle Weather is connected to.
  "weatherConnected", "holdsTrait", "inWeather",
  // Held by other means than a Transformation's Trait; the Condition the Moment says was inflicted.
  "holdsTraitElsewhere", "inflictedIs",
  // Counter Actions still held, that many or more; Actions left this Round, that many or fewer.
  "counterActionsAtLeast", "actionsLeftAtMost",
  // The declared attack of that Profile; of the one an Option of yours chose (God of an Element's).
  "ofProfile", "profileChosenBy", "usedTimesThisEncounter",
  // A Unique Ability's Clash won this Round; the one just concluded (Energy Siphon's).
  "wonUniqueClash", "concludedUnique",
  // Is the Maneuver being declared that one - Cosmic Efficiency's Combat Recovery.
  "using", "usingTechniqueOf", "racialBeside", "counterManeuver", "defendingWith", "hasAdvancement", "powerBeforeAtLeast", "flagged", "alliesNear", "usedThisRound", "counterReached",
  // Resources' stacks between them, and a Health Threshold reached - Blood of the Warrior's.
  // The stack about to be gained through that effect; those gained, through that Trait; made through that Maneuver; an Aspect had here alone (Brilliant Evolution's).
  "insteadOf", "gainedThrough", "byManeuver", "aspectOnlyHere",
  "stacksAtLeast", "stacksFree", "ownStacksAtLeast", "belowThreshold",
  // That Attribute's Score the highest (Caste Combat's Queen).
  "highestScore",
  // The Health Threshold the Moment answers crossed - "[Triggered/Injured]" (From the Stars').
  "knockedThrough",
  // The attack defended against has that many Energy Charges - Legacy of the Scholars'.
  "chargesAtLeast",
  // A Health Threshold's penalties suffered - Parasite-Drained's.
  "penalizedBy",
  // A Special Maneuver already open by other means - Majestic Grace's.
  "accessElsewhere",
  // A Clash won with that Skill - Stealthy Trick's.
  "wonWithSkill",
  // A Combat Condition on you besides the ones named - Earthling Resolve's.
  "conditionedBesides",
  // A Racial Trait's Option chosen - Eye of the Dragon's, by Quick to Master's.
  "optionChosen",
  // Your Square has that Environmental Quality - Body of Glass's Glass.
  "onSquare",
  // Room for another stack of that Resource - Power of the Hera's Power.
  "roomFor",
  // That Talent held, by its id - Tai Chi Expert's, on Tai Chi Practitioner.
  "hasTalent",
  // One Weapon wielded, of that Size (Light Weapons Specialist's).
  "singleWeaponOf",
  // That many Weapons wielded or more (Dual Wielding Specialist's).
  "weaponsWieldedAtLeast", "grantedOthersAtLeast",
  // One with that Aspect in use (Unstoppable Legend's Super Saiyan Form); that Transformation in use; Enhancements, a Tier of Power asked.
  // The Transformation Maneuver that entered it, granted by the effect so named (chat.mjs leaveForPower) - Unleash It All (5).
  "enteredThrough",
  // One of the same Trait's effects used this Round, by its place; an Aspect had through a Mastered Transformation.
  "blockUsed", "aspectMastered",
  "clashWith", "suffersEffectsOf", "attackerSuffers", "struckSuffers", "knockedSuffers", "targetsAllSuffer", "targetsAnySuffer", "chargedThrough", "opponentSuffers", "wieldsDesign", "studying", "ignoresState", "ignoresCondition",
  "aspectInUse", "aspectHad", "inOriginalOf", "inTransformation", "enteredKind", "aspectLost", "enhancementsAtLeast", "awakeningsNamedAtLeast", "transformedTierAtLeast", "ignoresAspect",
  // The Maneuver declared has that many ranks of an Advantage or more (Refined Control's "the Efficiency Advantage or 2+ ranks of Homing").
  "advantageRanksAtLeast"
]);

/** The ones written without brackets, because they take nothing. */
const BARE_PREDICATES = new Set(["benefitingKiMultiplier", "basicAttackWaiting", "desperateBattle", "clashOpenedAgainst", "allyDefeated", "selfDefeated", "opponentInMelee", "allOpponentsLowerTier", "targetsAllLowerTier", "defending", "isMinion", "attackingManeuver", "paidWithDivine", "favoredAttack", "kiRegainHalved", "evolvedEntered", "inflictedOnOpponent", "opponentsBelowBruised", "knockedConditioned", "opponentsTurn", "ownOrAllyTurn", "targetConditioned", "conditionedOpponentAdjacent", "magicalUniqueThisRound",
  // Bonded to an Ally - Power of the Weak (4)'s (Battle Yardrat's "While you are not Bonded").
  "bonded",
  "intendedForYou", "wieldingWeapon", "adventuring",
  // A Signature Technique being declared (God of Judgment's); your own Frozen Turn (God of Time's).
  "signatureTechnique", "frozenTurn",
  // An even-numbered Combat Round (Born for Battle's); the tail still had (Saiyan Heritage's Tailed); the Default Costume
  // to mend (Majin Style's).
  "evenRound", "tailed", "costumeMendable",
  // Brought to 0 by their own effect (Revenge Bomber's); a Snack eaten this Round (Snack Motivated's).
  "ownDefeat", "snackThisRound",
  // The Movement Maneuver used this Combat Round (Terrifying Speed's); a Battle Weather on you not felt (Survivalist's).
  "movedThisRound", "weatherUnfelt",
  // The Critical Result answered was on a Strike or Wound Roll (Offensive Design's).
  "strikeOrWound", "woundRolled", "dodgeRolled", "evenRound", "bioBondOpen", "attackStrikeRolled", "bySignatureTechnique", "firstDamaged", "attackWoundRolled", "glassForcedCharge",
  // 2+ Adaptation Points gained this Combat Round (Biological Weapon's).
  "adaptationTwiceThisRound",
  // [Acclimated]: the Original Form Mastered, Fully Mastered; the declared attack's Ki Wager 1/4 of the Max Capacity or more.
  "originalMastered", "originalFullyMastered", "grandTriggerMet", "heavyWager", "inFormOrTranscended", "inEnhancement", "inAFormNow", "knockedDefeated", "superiorAsRaging",
  // The Maneuver declared an Attacking Maneuver or a Unique Ability (Reserved Combatant's); a Surge through the Surge Maneuver
  // itself (Never Surrender's).
  "attackOrUnique", "bySurgeManeuver",
  // Ki Multiplier from elsewhere; no Ki regained by Surge or Combat Recovery (Power Battery's).
  "kiMultiplied", "kiLocked",
  // Ki Points above 1/2 of the Maximum before Ki Multiplier (Refined Control's).
  "kiAboveHalfBase",
  // And above 1/2 of the Maximum as it stands (Energy Siphon's); the attack rolled for an Absolute one already (Necessary Anger's).
  "kiAboveHalf", "absoluteAlready",
  // Ki Points below 1/4 of the Maximum, Weakening's line; no Health Threshold Penalty suffered (Ultra Instinct's).
  "kiBelowQuarter", "thresholdUnpenalized", "suffersWeakening",
  // The one Defeated, your Lock On Target; no Counter Action left (Lingering Instincts').
  "defeatedLockOn", "noCounterActions",
  // In a Grapple as the Grappler (Judo Training's); in one at all (Human Shield's).
  "grappler", "inGrapple",
  // In one as the Grappled (Personal Space's).
  "grappledInGrapple",
  // An Initiative Value higher than every Opponent's (Improved Initiative's Initiative Advantage).
  "initiativeAdvantage",
  // Lower than every Opponent's (Patient Fighter's).
  "initiativeBehind",
  // Healthy in truth, and the Superior State's extra Damage waived (Divine Physique's).
  "trulyHealthy", "superiorUnhurt",
  // Natural Armor to mend (Survivor's Plating); an AoE that hit more than one (Overwhelming Pressure's).
  "platingMendable", "aoeHitMany",
  // Your Enemy, Defeated or knocked through (Burning Hatred's).
  "fallenEnemy",
  // An attack that had Punching Down did it; every target Oblivious of you (Brilliant Evolution's).
  "punchedDown", "targetsOblivious",
  // Empowered by a Minion; the Damage's attack answered with a Counter Maneuver (Formation's).
  "givenByMinion", "answeredWithCounter",
  // The Damage from your Inferior's attack (Tuffle Superiority's, on Energy of Revenge); your Inferior hit (Parasitic Biology's).
  "byInferior", "struckInferior",
  // In your Ball Form (Personified Dragon Ball's).
  "inBallForm",
  // An attack's first Critical Result, not its Wound's after its Strike's (Archetype Focus's).
  "firstCritical",
  // Knocked through by your Favored Element's Profile (Draconic Physique's).
  "knockedFavored",
  // A Botch yours or an Opponent's near (Karmic Reflection's).
  "botchNear",
  // Knocked through near you by you or an Ally; failing a Steadfast Check near you (Wrath of the Dragon's).
  "knockedNear", "failedNear",
  // The Ally Empowered open to a Bond (Power of the Weak's).
  "bondOpen",
  // An Ally on the scene, and none of them Defeated (Conduit of Spirit's); and every one of them Defeated (From the Stars').
  "alliesStanding", "alliesAllDefeated",
  // The Attacking Maneuver that hit made through the Basic Attack Maneuver (Ferocious Assault's).
  "hitThroughBasicAttack",
  // The Ally knocked through adjacent to you (Pieces of the Hive's); an Ally adjacent to you (Difference in Shell's); the same with
  // no Rook (Petite Genius's).
  "knockedBeside", "allyBeside", "allyAdjacent",
  // The Clash won with a Skill of yours, any (Skills of a Genius's).
  "wonWithAnySkill",
  // The Ally Defeated a Minion of yours made by Brood Parent (Exploiting Minions').
  "defeatedBrood",
  // The Attacking Maneuver dodged an Opponent's (Caste Combat's Knight).
  "dodgedOpponent", "absoluteMiss",
  // An effect used last Combat Round, one of the same Trait's used this one; the first to act of the Round; an Aspect of a Mastered one.
  "usedLastRound", "noOneActedYet",
  // An Ally, not a Minion, within your Area of Rule (Afterlife Officials'); any Ally (Skilled Ogre's).
  "allyInAreaOfRule", "allyRuled",
  // On a Square adjacent to your Partner, an Ally (Synchronized Combatants').
  "besidePartner",
  // On a Square adjacent to your Linked Character (the Fusion of Ki's).
  "besideKiLink",
  // Two Weapons wielded or more of one Weapon Category (Twin Weapon Specialist's).
  "twinWeapons",
  // No Apparel worn; a piece of yours destroyed this Combat Encounter (Furious Flex's, Naturist's).
  "wearingNoApparel", "apparelDestroyedThisEncounter",
  // A Combat Encounter running (Arrogance's mark, ended in one).
  "inCombat",
  // The Tail Attack Maneuver used in the Combat Round that just ended (Reserved Tail's).
  "tailAttackLastRound",
  // A Combat Condition put on an Opponent this Combat Encounter (Honorable Demon's).
  "inflictedThisEncounter",
  // Arboreal's Normal Light or brighter; Burrowing Beast's Cover.
  "lightNormalOrHigher", "inCover", "inSky", "defeatedMinion", "defeatedFirstTime", "lightNotNormal",
  // An Integrated Majin-Dama held (Feline Rally's, Will of Nine Lives').
  "hasIntegratedDama",
  // The Shaken inflicted, through the Direct Hit option of the Defend Maneuver (Unflinching Resilience's).
  "shakenByDirectHit",
  // Your Rival an Opponent, an Ally, your only Ally standing (Chosen Rival's).
  "rivalOpponent", "rivalAlly", "rivalOnlyAlly",
  // Your Rival in the Combat Encounter, on a Square adjacent to you (Eternal Rival's).
  "rivalInEncounter", "besideRival",
  // The Spectator's Life and Ki given up this Round for Desperate Support (3)'s effect.
  "desperateForgone",
  // A Clash your own Unique Ability opened, won against an Opponent (Bag of Tricks').
  "ownUniqueWon",
  // A Bonded Ally standing (Spiritual Warrior's).
  "bondedAlly",
  // Ki gained through your Empower (Spiritual Pacifist's).
  "kiGained",
  // A Buddy Active (Buddy to Buddies').
  "buddyActive",
  // Knocked through, an Opponent (Beat-down Tactics').
  "knockedOpponent",
  // Knocked through by an Ally of yours, not you (Opportunist's).
  "knockedByAlly",
  // Knocked through by a Critical Wound Roll (Critical Wound's).
  "woundCriticalKnock",
  // A Unique Ability being declared (Frigid Tricks').
  "usingUnique",
  // The largest in the Combat Encounter (King's Stature's).
  "largestInEncounter",
  // Someone Oblivious of you hit (Stealthy Trick's).
  "hitOblivious", "hitHealthy", "hitMagic",
  // Your Terrify's Clash won (Terrifying Pressure's).
  "wonTerrify",
  // Knocked through by a Called Shot or an attack through the Exploit (Scarlet Spotter's).
  "knockedPinpoint",
  // Done by an attack whose Strike was a Critical Result (Critical Point's).
  "byCriticalStrike",
  // An Attacking Maneuver being declared, and the character's own turn (Demonic Pressure's).
  "declaringAttack", "ownTurn",
  // An Attacking Maneuver of the Glass Profile hit with (Glass Shards').
  "glassAttack",
  // An Ally dealt Damage by your attack this Round (Cutthroat Teamwork's).
  "allyHitThisRound",
  // Greed of the Hera's 7th ignored this turn (Galaxy at the Brink's).
  "powerHeld",
  // An Ultimate Signature Technique being declared (Questing Wisdom's).
  "usingUltimate", "usingSignature", "usingCopied", "targetsInferior",
  // Your Surging Focus Defeated; Surging's second effect ignored (Surging's).
  "defeatedFocus", "surgingSpared",
  // Hit by an Opponent's attack, not an Ally's (Superior's).
  "byOpponent",
  // The hit not counted yet - a Duel's loser before they say Hit (Hitting in Duels): what answers "an attack that hits you" waits (Armored's).
  "hitUncounted",
  // Knocked through - you, or an Ally Defeated - by an Opponent's Attacking Maneuver (Tuffle-Raised's).
  "knockedByOpponent",
  "knockedByAttack",
  // The one you knocked through, one you Studied (Demonic Skills').
  "knockedStudied",
  // A Dragon Ball Integrated (Protector of the Dragon Ball's).
  "hasIntegratedDragonBall",
  // At Defeat's Life Points (Undying's).
  "atDefeat",
  // The one Defeated was the one you Studied (Intelligent Fighter's).
  "defeatedStudied", "fromOriginal", "tookDamage", "signatureKnocked",
  // In your Normal State - no Transformation (Disguised Shadow's).
  "normalState",
  // Gigantic, chosen as a stack of the Absorption Awakening was gained, one still held (Natural Dragon's).
  "absorbedGigantic"]);

/**
 * Dice the character already has, named rather than written out.
 *
 * The Superior State adds "your Greater Dice" to every Combat Roll, and what those are
 * depends on the Tier of Power - so the amount has to name them rather than state them.
 */
const NAMED_DICE = Object.freeze({
  extraDice: "extra",
  greaterDice: "greater",
  criticalDice: "critical"
});

/** A bare amount used where a condition belongs means "is this true". */
function asCondition(node) {
  if (!node) return node;
  if (["compare", "logical", "not", "predicate"].includes(node.type)) return node;
  return A.compare("!=", node, A.flat(0));
}

/** A predicate's argument is a name, not a number: benefiting("Balanced Warrior"). */
function unwrapName(node) {
  return (node?.type === "name") ? node.value : node;
}

/**
 * Compile a script.
 *
 * @returns {{program, errors}} Errors carry a line and column when they have one.
 */
export function compile(source, data = null) {
  const { tokens, errors: lexErrors } = tokenize(source ?? "");
  const parser = new Parser(tokens);
  const program = parser.parseProgram();

  const errors = [
    ...lexErrors.map(e => ({ message: e.message, line: e.line, column: e.column })),
    ...parser.errors
  ];

  // Only worth checking meaning once it parsed: a file full of syntax errors would
  // otherwise report every slot in it as unknown too.
  if (!errors.length) errors.push(...validateProgram(program, data));

  return { program, errors };
}
