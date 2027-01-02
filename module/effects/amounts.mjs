/**
 * Turning an amount into a number.
 *
 * One implementation, deliberately. The old code worked out `flat + perTier*T +
 * perBaseTier*bT` in four different places and three of them left out `flat` and
 * `perBaseTier` entirely, so those fields silently did nothing on the effects that used
 * them. Reading `perTier` without a default also produced NaN whenever a row omitted
 * it. Both of those stop being possible when there is only one place that does the sum.
 */


import { opponentsWithin, SPHERE_RADIUS } from "../guidance.mjs";
import { effectDepth } from "../custom-buffs.mjs";

/** Functions an amount may call. */
export const FUNCTIONS = {
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
  floor: value => Math.floor(value),
  ceil: value => Math.ceil(value),
  round: value => Math.round(value),
  abs: value => Math.abs(value)
};

/**
 * Resolve an amount to a number.
 *
 * `scope` carries the character's derived data, the level of the source when it has one
 * (a State's level, an Aspect's level on that Transformation), and the Moment's context
 * when the effect is reactive.
 */
/**
 * The Tier of Power a (T) is counted at: the current one - but a Ki Point Cost's (`scope.kiCost`, interpreter.mjs) at no more
 * than the Base Tier. Breakthrough: "When you temporarily increase your Tier of Power, you do not increase your Ki Point Costs."
 */
function tierFor(scope, fallback = 0) {
  if (scope?.kiCost && Number.isFinite(scope.data?.kiCostTier)) return scope.data.kiCostTier;
  return scope?.data?.tierOfPower ?? fallback;
}

export function resolveAmount(amount, scope) {
  if (amount == null) return 0;

  switch (amount.type) {
    case "flat":
      return amount.value ?? 0;

    case "perTier":
      return (amount.value ?? 0) * tierFor(scope);

    case "perBaseTier":
      return (amount.value ?? 0) * (scope.data?.baseTierOfPower ?? 0);

    // "If an effect has a number with (WT) after it, this means that the number is
    // multiplied by the Weather Tier." Nothing when the character is standing in no
    // Battle Weather, which is what a Weather's effects coming to nothing means.
    case "perWeatherTier":
      return (amount.value ?? 0) * feltWeatherTier(scope.data);

    case "level": {
      const level = scope.level ?? 0;
      if (amount.scale === "T") return level * tierFor(scope);
      if (amount.scale === "bT") return level * (scope.data?.baseTierOfPower ?? 0);
      if (amount.scale === "WT") {
        return level * feltWeatherTier(scope.data);
      }
      return level;
    }

    case "path":
      return resolvePath(amount.path, scope);

    case "binary": {
      const left = resolveAmount(amount.left, scope);
      const right = resolveAmount(amount.right, scope);
      switch (amount.op) {
        case "+": return left + right;
        case "-": return left - right;
        case "*": return left * right;
        case "/": return right === 0 ? 0 : left / right;
        case "%": return right === 0 ? 0 : left % right;
        default:
          scope.errors?.push(`Unknown operator "${amount.op}".`);
          return 0;
      }
    }

    case "ternary":
      return resolveAmount(
        evaluateCondition(amount.condition, scope) ? amount.then : amount.else, scope
      );

    case "call": {
      const fn = FUNCTIONS[amount.fn];
      if (!fn) {
        scope.errors?.push(`Unknown function "${amount.fn}".`);
        return 0;
      }
      return fn(...(amount.args ?? []).map(arg => resolveAmount(arg, scope)));
    }

    case "boolean":
      return amount.value ? 1 : 0;

    case "name":
      // Passed straight through. A verb such as gain("Prone", 2) needs the word, and it
      // was being resolved to 0 here, which quietly dropped it.
      return amount.value;

    case "dice": {
      // Rolled, and the total is the number. The rulebook writes half its recoveries as
      // dice - "regain 1d10(bT) Life and Ki Points" - and refusing them here meant every
      // one of those had to be written in code instead of in its own file.
      //
      // A Slot that holds dice takes the formula; this is the other caller, the one that
      // wanted a number, and a number is what a rolled handful of dice is.
      // Each die rolled here first: Foundry 12+ refuses dice in evaluateSync ("terms that cannot be synchronously evaluated") -
      // Combat Recovery's 1d10(bT) threw in Foundry 14 (found 2026-11-29). What is left for the Roll is plain arithmetic.
      const formula = diceRolled(resolveDice(amount, scope));
      if (!formula) return 0;

      const roll = new Roll(formula);
      // Synchronous on purpose: an amount is resolved in the middle of folding effects
      // into derived data, and there is nowhere in that to await. Foundry's own
      // evaluateSync is exactly for this.
      roll.evaluateSync();
      return roll.total;
    }

    default:
      scope.errors?.push(`Unknown amount "${amount.type}".`);
      return 0;
  }
}

/**
 * Resolve a dice amount to a formula string.
 *
 * "1d10" scaled per Tier becomes "3d10" at Tier 3: the count multiplies, the die does
 * not change. Written `1d10(T)` in the rulebook and in a script.
 */
/**
 * A dice formula with every die rolled - "2d10kh" its higher one - each term put as its total, through Foundry's own random source.
 */
export function diceRolled(formula, random = globalThis.CONFIG?.Dice?.randomUniform ?? Math.random) {
  return String(formula ?? "").replace(/(\d*)d(\d+)(k[hl]?)?(\d*)/gi, (all, count, faces, keep, kept) => {
    const each = Array.from({ length: Math.max(1, Number(count) || 1) }, () => Math.max(1, Math.ceil((1 - random()) * Number(faces))));
    if (!keep) return `(${each.reduce((sum, die) => sum + die, 0)})`;
    const sorted = [...each].sort((a, b) => (/l/i.test(keep) ? a - b : b - a));
    return `(${sorted.slice(0, Math.max(1, Number(kept) || 1)).reduce((sum, die) => sum + die, 0)})`;
  });
}

export function resolveDice(amount, scope) {
  if (amount?.type !== "dice") return "";

  // Named dice are whatever the character has right now. An empty formula is the honest
  // answer when they have none - at Tier 1 there are no Greater Dice to add.
  if (amount.from) return scope.data?.dice?.[amount.from]?.formula ?? "";

  const [count, faces] = String(amount.formula).split("d");
  const n = Number(count) || 0;
  if (!faces) return "";

  const multiplier = (amount.scale === "T") ? (scope.data?.tierOfPower ?? 1)
    : (amount.scale === "bT") ? (scope.data?.baseTierOfPower ?? 1)
    : (amount.scale === "WT") ? (scope.data?.battlefield?.weather?.tier ?? 0)
    : 1;

  const total = n * multiplier;
  return total > 0 ? `${total}d${faces}` : "";
}

/**
 * The Weather Tier a character feels: the one set, less what they wear against it. The set
 * one where nothing has worked it out.
 */
function feltWeatherTier(data) {
  const weather = data?.battlefield?.weather;
  const felt = Number(weather?.felt);
  return Number.isFinite(felt) ? felt : (Number(weather?.tier) || 0);
}

/**
 * Read a value off the character or the Moment's context.
 *
 * Character paths are read from prepared data, so `insight.score` and `life.max` mean
 * what the sheet shows. Context paths (`attack.`, `incoming.`, ...) come from whatever
 * the Moment put within reach; the compiler has already refused any that the Moment
 * does not provide, so anything arriving here is legal to ask for.
 */
export function resolvePath(p, scope) {
  const parts = String(p).split(".");
  const root = parts[0];

  // The Weather Tier as this character feels it, where something they wear lowers it -
  // Weather Resistant. Every Weather's script asks it as `battlefield.weather.tier`.
  if (p === "battlefield.weather.tier") return feltWeatherTier(scope.data);

  // How many stacks of the thing carrying this effect the character has. Written plainly
  // as `stacks` because that is how the rulebook says it, and needed by any effect whose
  // amount is not simply repeated per stack.
  if (p === "stacks") return scope.stacks ?? 1;

  // How many Actions the player gave a Maneuver priced in a range - "Variable (2~3
  // Actions)". Readable only in that Maneuver's own script, since it is the answer to a
  // question only that Maneuver asked, and one everywhere else.
  if (p === "actionsSpent") return scope.context?.actionsSpent ?? 1;

  // How many stacks were just gained, where a Moment says - Redirected Energy's "Upon gaining a stack of Overwhelm".
  if (p === "gained") return scope.context?.gained ?? 1;
  // And how many were just spent - Genetic Focus: Angel's "If you spend an Adaptation Point" (adaptation-spent).
  if (p === "spent") return scope.context?.spent ?? 1;
  // And how many Ki Points an Empower gave you (empowered - Power of Love (6)).
  if (p === "given") return Number(scope.context?.given) || 0;
  // What a Maneuver cost as it was paid, in its own `on used` - Divine Flame's Divine Ki Points spent.
  if (p === "paid") return Number(scope.context?.paid) || 0;
  // And how many Ki or Life Points were just regained, where a Moment says - God Class Up's Elite: "regain an amount of Divine Ki Points
  // equal to 1/2 of the Ki Points you regained" (ki-surge, ki-regained).
  if (p === "regained") return scope.context?.regained ?? 0;

  // The Health Thresholds between you and whoever is attacking you, where they are the lower: those they are below that you are above
  // (Saiyan Inheritance (4)'s Inherited Aggression) - 0 for anyone no lower than you.
  if (p === "thresholdsAboveAttacker") {
    const attacker = globalThis.fromUuidSync?.(scope.context?.attackerUuid ?? "");
    return attacker ? Math.max(0, (Number(attacker.system?.threshold?.depth) || 0) - effectDepth(scope.data)) : 0;
  }
  // What so many effects halving the same thing leave it divided by - 1, 2, 4 (the owner's, 2026-12-27): `halved.draining` reads `draining.half`.
  if (root === "halved") return 2 ** Math.max(0, Number(scope.data?.effects?.slots?.[`${parts.slice(1).join(".")}.half`]?.add) || 0);
  // "For each Health Threshold you are below", as their effects find them - read before the Thresholds are settled too.
  if (p === "threshold.depth") return effectDepth(scope.data);

  // How many Life Points you are above the line of the next Health Threshold down (Pride of Sadala (4)'s "within 5(bT) of") - endless at the
  // last. Deal Damage's window asks it for the Life Points its Damage would leave (`lifeAfter`).
  if (p === "lifeOverNextThreshold") {
    const system = scope.data ?? {};
    const value = Number(scope.context?.lifeAfter ?? system.life?.value) || 0;
    const line = system.constructor?.nextThresholdLine?.(value, Number(system.life?.thresholdMax ?? system.life?.max) || 0, Boolean(system.typicalMinion)) ?? null;
    return (line === null) ? Infinity : (value - line);
  }

  // The Damage about to be taken past what leaves you 1 below the lowest Health Threshold it takes you through (Desperate Hero (4); the
  // damage-cut Moment's `damage`).
  if (p === "overDeepestThreshold") {
    const system = scope.data ?? {};
    return system.constructor?.overDeepestThreshold?.(Number(system.life?.value) || 0, Number(scope.context?.damage) || 0, Number(system.life?.thresholdMax ?? system.life?.max) || 0,
      Boolean(system.typicalMinion)) ?? 0;
  }

  // Bio-Berserker (2): the Opponents in your Field of Aggression - a Large Sphere around you - as the scene stands.
  if (p === "fieldOfAggression") return opponentsWithin(scope.data?.parent, SPHERE_RADIUS.large - 1).length;

  const CONTEXTUAL = ["attack", "attacker", "target", "incoming", "clash", "roll",
                      "damage", "burst", "proc"];
  if (CONTEXTUAL.includes(root)) {
    return numeric(foundry.utils.getProperty(scope.context ?? {}, p), p, scope);
  }

  // An Attribute or Skill is written by its own name, so `insight.score` reads
  // attributes.insight.score without the author having to know where it lives.
  const data = scope.data ?? {};
  if (data.attributes?.[root]) {
    return numeric(foundry.utils.getProperty(data.attributes[root], parts.slice(1).join(".")), p, scope);
  }
  if (data.skills?.[root]) {
    return numeric(foundry.utils.getProperty(data.skills[root], parts.slice(1).join(".")), p, scope);
  }

  // Stacks of another Resource counted as this one's "for your effects" (actor-character.mjs stacksAlso) - True Power of the Saiyan Race's
  // Power as Battle Born on the Wound, All-Out Super Saiyan's All-Out Power as Power.
  // Through one another too, each once (All-Out Power as Power, and so as Battle Born on the Wound - the owner's, 2026-12-19: "counts as"
  // gives no second 1(T)).
  if ((parts[1] === "stacks") && (parts.length === 2) && data.stacksAlso?.[root]?.length) return stacksCounted(data, [root]);
  // `<name>.own`: its own stacks alone, nothing that only counts as them - 0 where none is held (ownStacksAtLeast's number).
  if ((parts[1] === "own") && (parts.length === 2) && !(root in data)) return Math.max(0, Number(data.resources?.[root]?.stacks) || 0);
  // A Resource is read as `<name>.stacks` or `<name>.max`.
  if (data.resources?.[root]) {
    return numeric(foundry.utils.getProperty(data.resources[root], parts.slice(1).join(".")), p, scope);
  }

  return numeric(foundry.utils.getProperty(data, p), p, scope);
}

/** These Resources and every other that counts as one of them (`stacksAlso`), through one another too - each once. */
export function resourcesCounted(data, names) {
  const counted = new Set();
  const waiting = [...names];
  while (waiting.length) {
    const next = waiting.shift();
    if (counted.has(next)) continue;
    counted.add(next);
    waiting.push(...(data?.stacksAlso?.[next] ?? []));
  }
  return [...counted];
}

/** Their stacks together. */
export function stacksCounted(data, names) {
  return resourcesCounted(data, names)
    .reduce((sum, name) => sum + (Number(data?.resources?.[name]?.stacks) || 0), 0);
}

/**
 * Anything that is not a number is an error worth hearing about rather than a zero that
 * quietly changes the arithmetic.
 */
function numeric(value, p, scope) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value == null) {
    scope.errors?.push(`"${p}" is not something this character has.`);
    return 0;
  }
  scope.errors?.push(`"${p}" is not a number.`);
  return 0;
}

/** Set by conditions.mjs at load, to break the circular import between the two. */
let evaluateCondition = () => true;
export function useConditionEvaluator(fn) {
  evaluateCondition = fn;
}
