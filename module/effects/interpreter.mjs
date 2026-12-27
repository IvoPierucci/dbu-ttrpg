/**
 * Running effects.
 *
 * Two entry points, because the rulebook has two kinds of timing. Passives are folded
 * into the character's derived data, phase by phase, and are recomputed from scratch on
 * every pass. Reactives are gathered at a named Moment during an exchange.
 *
 * Nothing here knows about Foundry. It is handed a list of compiled programs with the
 * Priority of whatever granted them, and it hands back what each Slot came to.
 */

import { VERBS } from "./verbs.mjs";
import { getSlot, CONFLICTING, KINDS, PHASES } from "./slots.mjs";
import { resolveAmount, resolveDice } from "./amounts.mjs";
import { evaluate } from "./conditions.mjs";

/**
 * The Priority ladder, ascending, exactly as the rulebook lists it.
 *
 * It only breaks ties. Two effects that add to the same Slot both apply and the numbers
 * add up; Priority decides between two that *contradict* - two that set a value, two
 * that impose a floor, one that forbids against one that allows.
 */
export const PRIORITY = Object.freeze({
  base: 0,
  aspect: 1,
  state: 2,
  // "Transformation Traits of a Core Transformation": an old term, no longer used (the owner's, 2026-12-27).
  coreTransformation: 3,
  transformation: 4,
  racial: 5,
  talent: 6,
  condition: 7,
  unique: 8,
  // A Custom Buff (custom-buffs.mjs): what the player wrote in by hand to put a value right - over everything else where two
  // contradict (the user's). Not a rung of the rulebook's ladder.
  custom: 9
});

/**
 * Fold every passive of one phase into a bag of Slot values.
 *
 * @param {Array} entries  {program, priority, level, sourceId, sourceName}
 * @param {string} phase   which Slots to resolve now
 * @param {object} scope   {data, errors, benefitsFrom, rulings}
 * @returns {{slots: object, active: Array}}
 */
export function applyPassives(entries, phase, scope) {
  const contributions = new Map();
  const active = [];

  for (const entry of entries) {
    for (const b of entry.program?.blocks ?? []) {
      if (b.mode !== "passive") continue;
      if (!levelReached(b, entry)) continue;

      const blockScope = { ...scope, level: entry.level ?? 0, stacks: entry.stacks ?? 1,
        intended: Boolean(entry.intended), phase };

      // A block repeated per stack applies once for each one, so "for each Stack,
      // halve your Max Capacity" needs no exponent written into the amount.
      const times = b.modifiers?.perStack ? (entry.stacks ?? 0) : 1;
      if (times <= 0) continue;

      // Counted as active only if it actually contributed something: a block whose
      // condition did not hold has run without doing anything, and reporting it as
      // active would make `explain` say the opposite of what happened.
      let contributed = false;
      for (let i = 0; i < times; i++) {
        run(b.statements, {
          ...blockScope,
          collect: (slot, op, value, kind, written) => {
            contributed = true;
            gather(contributions, slot, op, value, kind, entry, b, phase, scope, written);
          }
        });
      }

      if (contributed) active.push({ sourceId: entry.sourceId, sourceName: entry.sourceName,
        block: b.index, text: b.text });
    }
  }

  return { slots: resolveAll(contributions, scope), active };
}

/**
 * Gather everything that answers a Moment.
 *
 * Returns the Slot values the same way passives do, plus the parts and flags the
 * exchange needs, so a caller adds them to a roll without knowing where they came from.
 */
export function collectReactive(entries, moment, scope, { mode = null } = {}) {
  const contributions = new Map();
  const parts = [];
  const spent = [];

  for (const entry of entries) {
    for (const b of entry.program?.blocks ?? []) {
      if ((b.mode !== "triggered") && (b.mode !== "automatic")) continue;
      // Asked for one kind at a time when the caller says so. What a player chooses has
      // to have happened before what fires by itself is looked at, because the second
      // can be conditioned on the first - "if you did not use the second effect" is a
      // question with no answer until the player has had their say.
      if (mode && (b.mode !== mode)) continue;
      if (!matchesMoment(b, moment)) continue;
      if (!levelReached(b, entry)) continue;

      // A triggered effect is offered; an automatic one is not. Whoever called this
      // decides which of the two it is asking for.
      if ((b.mode === "triggered") && !entry.armed) continue;
      if (!entry.available) continue;

      const blockScope = { ...scope, level: entry.level ?? 0, stacks: entry.stacks ?? 1,
        intended: Boolean(entry.intended), use: { sourceId: entry.sourceId, block: b.index, name: entry.sourceName ?? "" } };
      if (b.requires && !evaluate(b.requires, blockScope)) continue;

      // Repeated per stack, exactly as a passive is: Slowed taking an Action away for
      // each stack gained is written once and applied as many times as it was gained.
      const times = b.modifiers?.perStack ? (entry.stacks ?? 0) : 1;
      if (times <= 0) continue;

      // Whether it did anything at all: an Automatic block whose every `if` failed changed nothing, and counting it as
      // having answered put an "Automatic" card in chat for nothing - Quick Sleep's, at every start of a turn.
      let did = false;
      const queued = scope.queue?.length ?? 0;
      for (let i = 0; i < times; i++) {
        run(b.statements, {
          ...blockScope,
          collect: (slot, op, value, kind) => {
            did = true;
            gather(contributions, slot, op, value, kind, entry, b, PHASES.REACTIVE, scope);
          }
        });
      }
      if ((b.mode === "automatic") && !did && ((scope.queue?.length ?? 0) === queued)) continue;

      // The effect's own label carries into the roll's breakdown, so a player can see
      // which Trait moved the number without anyone building a UI for it.
      parts.push({ label: entry.sourceName, block: b.index });
      spent.push({ sourceId: entry.sourceId, block: b.index, mode: b.mode, moment: b.moment });
    }
  }

  return { slots: resolveAll(contributions, scope), parts, spent };
}

/** Whether a block waiting on a level has reached it. */
function levelReached(b, entry) {
  const from = b.modifiers?.fromLevel;
  if (!from) return true;
  return (entry.level ?? 0) >= from;
}

/** A parameterised Moment answers its own name; the parameter says about whom. */
function matchesMoment(b, moment) {
  if (!b.moment) return false;
  const bare = String(b.moment).split(/[(/]/)[0];
  if (bare !== String(moment).split(/[(/]/)[0]) return false;
  // And the one it names: `left-state/superior` is leaving Superior, not leaving any State (the user's report: Arrogant
  // Declaration's answered leaving the Spectator State) - where the Moment fired names one too.
  const wanted = momentParameter(b.moment);
  const fired = momentParameter(moment);
  return !wanted || !fired || (wanted === fired);
}

/** What a Moment names after its slash - `state/raging`'s "raging" - or "". */
function momentParameter(moment) {
  return (/\/(.+)$/.exec(String(moment))?.[1] ?? "").trim().toLowerCase();
}

// --- Statements ----------------------------------------------------------------

function run(statements, scope) {
  for (const s of statements ?? []) {
    switch (s.type) {
      case "assign": {
        const slot = getSlot(s.slot, scope.data);
        if (!slot) {
          scope.errors?.push(`Unknown slot "${s.slot}".`);
          break;
        }
        // Not worked out in a phase it cannot land in: what it reads may not be settled yet there - Powerful Physique's
        // Force Modifier read before the Modifiers are, and reported as missing.
        if (!reachesPhase([s], scope)) break;
        // A Ki Point Cost's (T) at no more than the Base Tier: "When you temporarily increase your Tier of Power, you do not
        // increase your Ki Point Costs" (Breakthrough; amounts.mjs).
        const at = /kiCost/i.test(String(s.slot)) ? { ...scope, kiCost: true } : scope;
        const value = (slot.kind === KINDS.DICE)
          ? resolveDice(s.amount, at)
          : resolveAmount(s.amount, at);
        scope.collect(slot, s.op, value, slot.kind, writtenAmount(s.amount, side => resolveAmount(side, at), scope.level));
        break;
      }

      case "if":
        // Not asked in a phase where neither branch could land anything: the answer would
        // change nothing, and asking it may read something not worked out yet - a Skill's
        // Ranks, before the Skills are - which is an error for no reason at all.
        if (!reachesPhase([...(s.then ?? []), ...(s.else ?? [])], scope)) break;
        run(evaluate(s.condition, scope) ? s.then : s.else, scope);
        break;

      case "forbid": {
        // `allow` and `forbid` are one node with a flag on it, and this read the node and
        // not the flag: every `allow` in a file was collected as a forbid, which is the
        // opposite of the word. The parser has known it since the language was written
        // and nothing had ever written one, because nothing needed granting until Special
        // Maneuvers did.
        const op = s.allow ? "allow" : "forbid";
        scope.collect(
          getSlot(s.what, scope.data) ?? { key: s.what, kind: KINDS.FLAG, ops: [op] },
          op, true, KINDS.FLAG);
        break;
      }

      case "call":
        // Verbs act on the world rather than on a Slot, so they are queued for whoever
        // asked - the interpreter has no business applying damage or removing a State.
        //
        // A word in a position the verb declares as a name is passed through as the word.
        // Read as an amount it is a path off the character, finds nothing, and comes out
        // as 0 - which is what every duration written in a file was doing.
        scope.queue?.push({
          verb: s.verb,
          args: (s.args ?? []).map((a, index) => verbArgument(s.verb, index, a, scope)),
          // Which effect called it, for a verb that says it wants to know (`wantsUse`: a use counted later, as a choice is taken).
          ...((scope.use && VERBS[s.verb]?.wantsUse) ? { use: scope.use } : {})
        });
        break;

      default:
        scope.errors?.push(`Unknown statement "${s.type}".`);
    }
  }
}

/**
 * One argument of a verb: a word where the verb says that position is a name, and an
 * amount everywhere else.
 *
 * A quoted string is already a name and needs nothing; this is for the bare words the
 * files are written in, which is all of them - "expires(recovery, start-of-next-turn)"
 * rather than "expires(\"recovery\", \"start-of-next-turn\")".
 */
function verbArgument(verb, index, amount, scope) {
  const names = VERBS[verb]?.names ?? [];
  if (names.includes(index) && (amount?.type === "path")) return amount.path;
  return resolveAmount(amount, scope);
}

/**
 * Whether any of these statements could land something in the phase being run. Always, at a
 * Moment or where no phase is said; and for anything that is not a plain Slot - a verb, or a
 * name the system does not know, which has an error of its own to report.
 */
function reachesPhase(statements, scope) {
  if (!scope.phase || (scope.phase === PHASES.REACTIVE)) return true;
  return statements.some(s => {
    if (s.type === "if") return reachesPhase([...(s.then ?? []), ...(s.else ?? [])], scope);
    if ((s.type !== "assign") && (s.type !== "forbid")) return true;
    const slot = getSlot(s.type === "assign" ? s.slot : s.what, scope.data);
    if (!slot?.phase) return true;
    const targets = slot.fanOut?.length ? slot.fanOut.map(key => getSlot(key, scope.data)) : [slot];
    return targets.some(target => !target?.phase || (target.phase === scope.phase));
  });
}

/**
 * An amount as its file writes it (the user's: a hover's left column is what the effect gives - "1(T)", "2(bT)", "3" - its right one
 * what that came to): a plain number or one per Tier, base Tier or Weather Tier, a subtraction of one; "" for anything worked out
 * further (a path, a sum, a call), which the number alone then stands for.
 */
export function writtenAmount(amount, resolve = null, level = null) {
  const simple = a => ((a?.type === "flat") && (typeof a.value === "number")) ? String(a.value)
    : (a?.type === "perTier") ? `${a.value}(T)` : (a?.type === "perBaseTier") ? `${a.value}(bT)`
    : (a?.type === "perWeatherTier") ? `${a.value}(WT)` : "";
  if (!amount) return "";
  // A Level per Tier - Raging's `L(T)` - the Level written in: "2(T)" at Level 2 (the user's).
  if ((amount.type === "level") && amount.scale && Number.isFinite(Number(level))) return `${Number(level)}(${amount.scale})`;
  // A count times the Tier itself - Power Up's `power.stacks * tierOfPower` - the count written in: "2(T)" for two stacks (the user's).
  const tierPath = { tierOfPower: "T", baseTierOfPower: "bT" };
  if ((amount.type === "binary") && (amount.op === "*") && resolve) {
    const [tier, count] = (amount.left?.type === "path") && tierPath[amount.left.path] ? [amount.left, amount.right]
      : (amount.right?.type === "path") && tierPath[amount.right.path] ? [amount.right, amount.left] : [null, null];
    if (tier) {
      const times = Number(resolve(count));
      if (Number.isFinite(times)) return `${Math.round(times * 100) / 100}(${tierPath[tier.path]})`;
    }
  }
  // One per Tier times a count - the Jacket's `1(bT) * $slots` - the count worked out and written in: "2(bT)" for two Slots (the user's).
  const scale = { perTier: "T", perBaseTier: "bT", perWeatherTier: "WT" };
  const hasTier = a => Boolean(a) && ((a.type in scale) || ["left", "right", "then", "else"].some(key => hasTier(a[key]))
    || (a.args ?? []).some(hasTier));
  if ((amount.type === "binary") && (amount.op === "*") && resolve) {
    const [tiered, count] = (amount.left?.type in scale) ? [amount.left, amount.right] : [amount.right, amount.left];
    if ((tiered?.type in scale) && !hasTier(count)) {
      const times = Number(resolve(count));
      if (Number.isFinite(times)) return `${Math.round(tiered.value * times * 100) / 100}(${scale[tiered.type]})`;
    }
  }
  // `x -= 2(T)` is stored as adding (0 - 2(T)).
  if ((amount.type === "binary") && (amount.op === "-") && (amount.left?.type === "flat") && (amount.left.value === 0)) {
    const right = simple(amount.right);
    return right ? `-${right}` : "";
  }
  return simple(amount);
}

function gather(contributions, slot, op, value, kind, entry, b, phase, scope, written = "") {
  // During the derived pass a Slot only lands in its own phase, which is what keeps the
  // ordering honest. At a Moment there is no ordering left to protect - every value is
  // settled - so a reactive block may name any Slot, and the caller decides which of
  // them it reads.
  if ((phase !== PHASES.REACTIVE) && slot.phase && (slot.phase !== phase)) return;

  // A Slot that is a fact of its own as well as what it fans out to - `unnatural`, which Natural Healing Hands asks by
  // name - lands on itself too.
  const targets = slot.fanOut?.length ? [...(slot.keepsSelf ? [slot.key] : []), ...slot.fanOut] : [slot.key];
  for (const key of targets) {
    if (!contributions.has(key)) contributions.set(key, { kind, entries: [] });
    contributions.get(key).entries.push({
      op, value, written,
      priority: entry.priority ?? PRIORITY.base,
      source: entry.sourceName,
      // And which - `condition:poisoned`, `quality:aflame` - for a reader asking what kind of thing it was (Superior
      // Durability's).
      sourceId: entry.sourceId ?? "",
      block: b.index,
      clamp: slot.clamp
    });
  }
}

// --- Resolution ----------------------------------------------------------------

function resolveAll(contributions, scope) {
  const out = {};
  for (const [key, { kind, entries }] of contributions) {
    out[key] = (kind === KINDS.DICE) ? resolveDiceSlot(entries)
      : (key === "diceAdvantage") ? resolveAdvantage(entries)
      : (kind === KINDS.FLAG) ? resolveFlag(entries, scope)
      : resolveNumber(entries, scope);
  }
  return out;
}

/**
 * A numeric Slot, in the order the rulebook lays down.
 *
 * Everything additive first, then whichever contradicting operation won on Priority,
 * then the multiplications - Calculation Priority says a multiply or divide "is applied
 * after all other modifications to said value". Doing it any other way changes results
 * silently, which is why it is a rule of the engine rather than a decision per effect.
 */
function resolveNumber(entries, scope) {
  const conflicting = entries.filter(e => CONFLICTING.includes(e.op));

  return {
    // Who did what, in the order it was gathered, so a finished number can be taken
    // apart again. The totals below are what the arithmetic reads; this is what a
    // reader asking "where did the 14 come from" reads, and it costs one array.
    //
    // Which of these actually bit is not decided here - a `set` that lost on Priority
    // is still a contribution somebody made, and saying so is more use than silently
    // dropping it.
    parts: entries.map(e => ({ op: e.op, value: e.value, written: e.written ?? "", source: e.source ?? "", sourceId: e.sourceId ?? "", block: e.block,
      // Of those that contradict, whose Priority (joinSlots).
      ...(CONFLICTING.includes(e.op) ? { priority: e.priority ?? 0 } : {}) })),
    // Dice rolled onto a number - Combat Recovery's `life.value += 1d10(bT)` - are added as what they rolled; a dice Slot
    // keeps its dice as dice (its value is not a number), and is left to whatever rolls them.
    add: entries.filter(e => (e.op === "add") || ((e.op === "add-dice") && (typeof e.value === "number")))
      .reduce((total, e) => total + e.value, 0),
    // Multiplications are kept apart rather than folded in, because they have to land
    // on the finished value: "when an effect multiplies or divides a value, that is
    // applied after all other modifications to said value". Halving a Soak Value means
    // halving the whole thing, not halving what one effect added to it.
    multiply: entries.filter(e => e.op === "multiply").reduce((total, e) => total * e.value, 1),
    // Only the highest-Priority contradiction applies; among equals, the last one in.
    set: highest(conflicting.filter(e => e.op === "set"))?.value ?? null,
    min: highest(conflicting.filter(e => e.op === "min"))?.value ?? null,
    max: highest(conflicting.filter(e => e.op === "max"))?.value ?? null,
    clamp: entries.find(e => e.clamp)?.clamp ?? null
  };
}

/**
 * What two passes of one Moment put on the same Slots, together: what the player chose, then what fires by itself. One laid over the other, an Automatic
 * effect took the place of a Triggered one that wrote the same Slot - an Energy Charge from each came to one, both used (found 2026-12-27).
 * Numbers added and multiplied, dice beside dice; of two that contradict - a value set, a minimum, a maximum - the higher Priority's.
 */
export function joinSlots(chosen, byItself) {
  const out = { ...(chosen ?? {}) };
  const rank = (slot, op) => Math.max(-1, ...(slot.parts ?? []).filter(part => part.op === op).map(part => Number(part.priority) || 0));
  const settled = (first, later, op) => ((later[op] ?? null) === null) ? (first[op] ?? null)
    : (((first[op] ?? null) === null) || (rank(later, op) >= rank(first, op))) ? later[op] : first[op];
  for (const [key, later] of Object.entries(byItself ?? {})) {
    const first = out[key];
    if (Array.isArray(first) && Array.isArray(later)) out[key] = [...first, ...later];
    else if (first && later && (typeof first === "object") && (typeof later === "object") && !Array.isArray(first) && !Array.isArray(later)) {
      out[key] = { ...first, ...later, parts: [...(first.parts ?? []), ...(later.parts ?? [])], add: (Number(first.add) || 0) + (Number(later.add) || 0),
        multiply: (first.multiply ?? 1) * (later.multiply ?? 1), set: settled(first, later, "set"), min: settled(first, later, "min"),
        max: settled(first, later, "max"), clamp: later.clamp ?? first.clamp ?? null };
    }
    else out[key] = later;
  }
  return out;
}

/**
 * Put a Slot's contributions onto the value the pipeline worked out.
 *
 * The order is the rulebook's: everything additive, then whichever contradiction won,
 * then the multiplications, then the Slot's own hard limits.
 */
/**
 * Whether something an effect can take away is still allowed.
 *
 * A permission is absent until some effect has an opinion about it, so "not mentioned"
 * and "allowed" are the same answer - only an explicit forbid says no.
 */
export function permits(slots, key) {
  return slots?.[key] !== false;
}

/**
 * Whether something nobody has until an effect gives it has been given.
 *
 * The other way round from `permits`, and deliberately not the same question. Almost
 * everything in these rules is yours until something takes it away, which is why "not
 * mentioned" and "allowed" are one answer there. A Special Maneuver is the opposite:
 * "you cannot use any Special Maneuvers until you have gained access to them through an
 * effect", so not mentioned is no.
 *
 * The same Slot answers both, which is right - one key for one Maneuver, said either
 * way. An effect that grants access writes `allow maneuver.x` and one that takes it away
 * writes `forbid maneuver.x`, and a Special Maneuver has to pass both questions.
 */
export function granted(slots, key) {
  return slots?.[key] === true;
}

export function applySlot(slots, key, base) {
  const c = slots?.[key];
  if (!c || (typeof c !== "object") || Array.isArray(c)) return base;

  let value = base + (c.add ?? 0);
  if (c.set !== null && c.set !== undefined) value = c.set;
  if (c.min !== null && c.min !== undefined) value = Math.max(value, c.min);
  if (c.max !== null && c.max !== undefined) value = Math.min(value, c.max);
  value *= (c.multiply ?? 1);

  // Rounded down, which is what the rulebook does everywhere it does not say otherwise -
  // and it says "(rounded up)" explicitly on the one Ki Wager that goes the other way.
  // Only after the multiply, since that is the only thing here that makes a fraction.
  if (!Number.isInteger(value)) value = Math.floor(value);

  if (c.clamp) value = Math.min(Math.max(value, c.clamp[0]), c.clamp[1]);

  return value;
}

function highest(entries) {
  if (!entries.length) return null;
  return entries.reduce((best, e) => (e.priority >= best.priority) ? e : best);
}

/**
 * Dice are appended, never summed: two effects adding 1d6 give you two dice.
 *
 * Each keeps the name of whatever granted it. A player looking at a fistful of dice
 * wants to know which rule handed them each one, and that was known here and thrown
 * away - the formula went on alone and the roll could only call them all "extra".
 */
function resolveDiceSlot(entries) {
  return entries
    .filter(e => e.value)
    .map(e => ({ formula: e.value, source: e.source ?? "" }));
}

/**
 * Dice Priority, which is its own rule and not a sum.
 *
 * Several effects granting the better of two dice do not stack, and effects pulling in
 * opposite directions cancel out entirely - "regardless of the amount of effects in
 * either direction". So this is a sign, not a total.
 */
function resolveAdvantage(entries) {
  const up = entries.some(e => e.op === "dice-up");
  const down = entries.some(e => e.op === "dice-down");
  if (up && down) return 0;
  return up ? 1 : down ? -1 : 0;
}

/** A flag is decided by Priority alone: forbid and allow are contradictions. */
function resolveFlag(entries, scope) {
  const decided = highest(entries.filter(e => CONFLICTING.includes(e.op)));
  if (!decided) return entries.some(e => e.value);
  if (decided.op === "forbid") return false;
  if (decided.op === "allow") return true;
  return Boolean(decided.value);
}
