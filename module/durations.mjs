/**
 * How long something lasts.
 *
 * Four wordings come up constantly, and they are really three:
 *
 *   until the end of your turn
 *   until the end of your next turn
 *   until the start of your turn
 *   until the start of your next turn
 *
 * One rule covers all four: **"your turn" and "your next turn" both mean the next turn
 * of yours that still has that edge ahead of it.** The start of your turn is never ahead
 * of you while you are standing in it - it already happened - so the two start-of
 * durations are the same duration written two ways, always. The two end-of ones differ
 * only for something gained during your own turn, and then by a whole Combat Round.
 *
 * So the wording is turned into a count of edges the moment the clock is set, rather
 * than kept as words and interpreted later. The question "is it my turn right now" has
 * an answer then and only then.
 *
 * A skipped turn is still your turn: you lost it, it did not stop existing. Both of its
 * edges arrive, which is what stops a Defeated character lying in the Initiative Order
 * from keeping every buff on them for the rest of the Encounter.
 */

import { conditionClocked, conditionGainedLast, lowerState, noteConditionGained, setCondition, replaceObject, stateSumOf, writeOn } from "./conditions.mjs";

/** The edges a duration can end on. */
export const EDGES = Object.freeze({
  START: "start",
  END: "end",
  /**
   * The Combat Round, rather than anybody's turn in it.
   *
   * "Until the end of the Combat Round" is a duration the turn edges cannot express: it
   * ends at the same moment for everybody, whoever is standing where in the order. Storm
   * Weather's Impediment is the first to ask for it.
   *
   * Counted at the start of each Round, which is the end of the one before it and the same
   * moment from here - nothing happens between the two, and a Round with no start after it
   * is a Round the Encounter ended in.
   */
  ROUND: "round",

  /** The whole Combat Encounter, which ends when the Encounter does. */
  ENCOUNTER: "encounter"
});

/** What kinds of thing can be put on a clock. */
export const KINDS = Object.freeze({
  STATE: "state",
  CONDITION: "condition",
  RESOURCE: "resource",
  /**
   * Stacks of Damage Over Time. Not a Combat Condition and not a Resource - it is a count
   * of its own on the character - and it needs a clock of its own because the rules leave
   * how long a stack lasts to whatever handed it out: "over a period of time decided by
   * the effect". Sharp is the first effect to decide.
   */
  DOT: "dot",
  /** Stat Drain: a Signature Disadvantage's lingering penalty, not a Condition. */
  DRAIN: "drain",
  /** A zone on the map (zones.mjs), its Region's uuid the key: gone from it as the clock runs out. */
  ZONE: "zone"
});

/**
 * How many edges of that kind have to pass before this runs out.
 *
 * The whole of the rule, in one place. `next` is whether the wording said "your *next*
 * turn"; `theirTurn` is whether they are standing in their own turn as it is set.
 *
 *   - a start edge is never ahead of you during your own turn, so it is always one:
 *     the start of the turn you are in has already happened
 *   - an end edge is ahead of you during your own turn, so "your turn" means this one
 *     and "your next turn" means the one after it
 *   - outside your turn both mean the turn that is coming, and are the same
 */
export function edgesToWait(edge, { next = false, theirTurn = false } = {}) {
  if (edge === EDGES.ENCOUNTER) return 0;
  // A Round edge is ahead of you whoever you are: it is not your turn that ends it. One
  // for this Round, two for the next.
  if (edge === EDGES.ROUND) return next ? 2 : 1;
  if (edge === EDGES.START) return 1;
  return (next && theirTurn) ? 2 : 1;
}

/**
 * Put something on a clock.
 *
 * Whatever it is has to be applied separately - this records when it comes off, not what
 * it does. Two clocks on the same thing are two entries: one effect's Superior running
 * out must not take away another's.
 */
export async function lasting(actor, { kind, key, edge, next = false, source = "",
                                       on = "", until = "", extra = 0, levels = 0, transformation = "" }) {
  if (!actor || !kind || !key) return false;

  // A Condition the effect added nothing to, some of it on no clock - ticked by the table, or had for good: not put on this one.
  if (kind === KINDS.CONDITION) {
    const about = (on && (on !== actor.uuid)) ? fromUuidSync(on) : actor;
    const added = about ? conditionGainedLast(about, key) : undefined;
    if (added > 0) conditionClocked(about, key);
    else if (added === 0) {
      // Stacks that are an amount (`stacksAnAmount`) are one thing on one clock, not one each.
      const { getTrait } = await import("./effects/traits.mjs");
      const held = Number(about.system?.conditions?.[key]) || 0;
      if (((getTrait(key)?.stacksAnAmount === true) ? Math.min(1, held) : held) > clocksAbout(about, kind, key)) return false;
    }
  }

  const entry = {
    kind,
    key,
    edge,
    // `extra` edges past the ones the wording counts - "increase the duration ... by 1 Combat
    // Round" for each, Segmented Weight's.
    edges: edgesToWait(edge, { next, theirTurn: isTheirTurnNow(actor) }) + Math.max(0, Number(extra) || 0),
    source,
    // A second way for this clock to run out, beside the edge it is counting: "until the
    // end of your turn or until they are hit by an Attacking Maneuver (whichever comes
    // first)". The edge goes on counting either way - this is only the other half of the
    // "whichever", and whichever arrives first is the one that ends it.
    ...(until ? { until } : {}),
    // Whose thing this is, where that is not the character keeping the clock. "They
    // suffer from Guard Down until the end of your turn" is one rule split across two
    // characters: the edges counted are yours and the Condition is theirs.
    ...(on && (on !== actor.uuid) ? { on } : {}),
    // A State's: the levels the effect that entered it added, taken back as it ends.
    ...((kind === KINDS.STATE) && (Number(levels) > 0) ? { levels: Number(levels) } : {}),
    // And the Transformation it lasts with, where it is had till that one is left (transformations.mjs releaseStates).
    ...(transformation ? { transformation } : {})
  };

  // Relayed when the character keeping the clock is not this client's. Elemental (Dark)
  // is the first to set one from the other side: the Damage is applied by whoever plays
  // the one who took it, and the clock is the attacker's.
  const changes = { "system.timed": [...(actor.system.timed ?? []), entry] };
  await writeOn(actor, changes);
  return true;
}

/**
 * A Combat Condition "until the end of your next turn" that is had or not, never more of: Stress Exhaustion, and the Impediment the Exhausting
 * Aspect gives with it. Had already on a turn's clock, that clock is this one now - the later of the two; had with none, or for the whole
 * Encounter, it is left as it is.
 */
export async function untilNextTurnEnds(actor, key, source = "") {
  const held = (Number(actor?.system?.conditions?.[key]) || 0) > 0;
  const clocks = (actor?.system?.timed ?? []).filter(entry => (entry.kind === KINDS.CONDITION) && (entry.key === key) && !entry.on);
  if (held && (!clocks.length || clocks.some(entry => entry.edge === EDGES.ENCOUNTER))) return true;
  if (!held && ((await setCondition(actor, key, 1)) === false)) return false;
  if (clocks.length) await clockOff(actor, KINDS.CONDITION, [key]);
  await lasting(actor, { kind: KINDS.CONDITION, key, edge: EDGES.END, next: true, source });
  return true;
}

/**
 * Whether it is this character's turn right now.
 *
 * The one question the wording cannot answer for itself, and the reason a duration is
 * turned into a count when it is set rather than when it is read.
 */
export function isTheirTurnNow(actor) {
  const combatant = game.combat?.combatant;
  if (!game.combat?.started || !combatant) return false;
  return combatant.actor?.uuid === actor.uuid;
}

/**
 * A turn edge has arrived for this character: take a step off every clock waiting on it,
 * and take away whatever ran out.
 *
 * @returns {Promise<string[]>} what ran out, named, so the table can be told.
 */
export async function edgeReached(actor, edge) {
  const held = actor.system.timed ?? [];
  if (!held.length) return [];

  const kept = [];
  const done = [];
  // Whether this edge changed anything at all - a step taken off a clock counts, not only
  // a clock running out. Without this the step was computed and thrown away, so a
  // duration of two edges never became one and never ended: "until the end of your next
  // turn" lasted for ever.
  let moved = false;

  // Focused Power (`power.focused`) is lost as the effect that makes it so says, not by the Power Up's clock.
  const focused = actor.system.effects?.slots?.["power.focused"] === true;

  for (const entry of held) {
    if (entry.edge !== edge) {
      kept.push(entry);
      continue;
    }

    moved = true;
    if (focused && (entry.kind === KINDS.RESOURCE) && (entry.key === "power") && !entry.on) continue;
    const left = Math.max(0, (entry.edges ?? 1) - 1);
    if (left > 0) kept.push({ ...entry, edges: left });
    else done.push(entry);
  }

  if (!moved) return [];

  // The list is written first. Taking the thing off can re-derive the character and fire
  // Moments of its own, and an entry still sitting on the clock while that happens is an
  // entry that can be counted down twice.
  await actor.update({ "system.timed": kept });

  // A step was taken and nothing ran out, which is the ordinary case for anything with
  // more than one edge to wait.
  if (!done.length) return [];

  // Initial Power (4): "If you would lose any Power stacks ... you may choose to delay losing those Power stacks for 1 Combat Round" - so many
  // times an Encounter (`power.delayLoss`), asked; kept, on a clock to the end of the next Combat Round. (Lost any other way: the
  // Power-lost hook, registerPowerLossHooks.)
  const powerDone = done.filter(entry => (entry.kind === KINDS.RESOURCE) && (entry.key === "power") && !entry.on && !entry.delayed);
  if (powerDone.length && await powerDelayed(actor, powerDone.length)) {
    const fresh = actor.system.timed ?? [];
    await actor.update({ "system.timed": [...fresh, ...powerDone.map(entry => ({ ...entry, edge: EDGES.ROUND, edges: 2, delayed: true }))] });
    done.splice(0, done.length, ...done.filter(entry => !powerDone.includes(entry)));
  }

  // Withdrawn Aura (5): "If you would lose any number of Power Stacks, you may spend 3(bT) Life Points for each stack of Power. If you do, you
  // do not lose those stacks of Power until the end of your next turn" - asked; kept on a clock to the end of your next turn, once a stack.
  const lifeDone = done.filter(entry => (entry.kind === KINDS.RESOURCE) && (entry.key === "power") && !entry.on && !entry.lifeKept);
  if (lifeDone.length && await powerKeptForLife(actor, lifeDone.length)) {
    const fresh = actor.system.timed ?? [];
    await actor.update({ "system.timed": [...fresh, ...lifeDone.map(entry => ({ ...entry, edge: EDGES.END, edges: 1, lifeKept: true }))] });
    done.splice(0, done.length, ...done.filter(entry => !lifeDone.includes(entry)));
  }

  // Pride of Sadala (5): "If you would leave the Superior State at the end of your turn, remain in the Superior State until the end of your
  // next turn instead" - asked, only where what runs out now takes them out of it; kept on a clock to the end of the next.
  if (edge === EDGES.END) {
    const states = done.filter(entry => (entry.kind === KINDS.STATE) && !entry.on);
    for (const key of new Set(states.map(entry => entry.key))) {
      const ending = states.filter(entry => entry.key === key);
      if (!(await stateKept(actor, key, ending.reduce((sum, entry) => sum + Math.max(1, Number(entry.levels) || 1), 0)))) continue;
      await actor.update({ "system.timed": [...(actor.system.timed ?? []), ...ending.map(entry => ({ ...entry, edge: EDGES.END, edges: 1 }))] });
      done.splice(0, done.length, ...done.filter(entry => !ending.includes(entry)));
    }
  }

  const ran = [];
  for (const entry of done) {
    await takeOff(actor, entry);
    ran.push(entry.source || entry.key);
  }
  return ran;
}

/**
 * Stacks of Power lost any other way than their clock - spent on an effect, taken off by one (the user's, 2026-11-28: "también debería salir
 * cuando un efecto te lo saca o lo gastás"): Initial Power (4) asked - not where Overflowing Power (2) spent them (`dbuOverflowing`) - then
 * Withdrawn Aura (5). Kept, they are given back, the clocks of as many off and their own on: to the end of the next Combat Round (Initial
 * Power) or of your next turn (Withdrawn Aura). Not as an Encounter starts or ends, nor out of one.
 */
export function registerPowerLossHooks() {
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (!foundry.utils.hasProperty(changes, "system.resources")) return;
    options.dbuPowerBefore = Number(actor.system?.resources?.power?.stacks) || 0;
  });
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if ((userId !== globalThis.game?.user?.id) || (options.dbuPowerBefore === undefined)) return;
    if (actor.system?.effects?.slots?.["power.focused"] === true) return;
    if (options.dbuPowerClock || options.dbuPowerKept || options.dbuEncounterStart || !globalThis.game?.combat?.started) return;
    // The Encounter's end clears the Resources with its uses.
    if (foundry.utils.hasProperty(changes, "system.talentUses.encounter")) return;
    const lost = options.dbuPowerBefore - (Number(actor.system?.resources?.power?.stacks) || 0);
    if (lost > 0) await powerLost(actor, lost, { overflowing: Boolean(options.dbuOverflowing) });
  });
}

async function powerLost(actor, lost, { overflowing = false } = {}) {
  let kept = null;
  if (!overflowing && await powerDelayed(actor, lost)) kept = { edge: EDGES.ROUND, edges: 2, delayed: true };
  else if (await powerKeptForLife(actor, lost)) {
    kept = { edge: EDGES.END, edges: edgesToWait(EDGES.END, { next: true, theirTurn: isTheirTurnNow(actor) }), lifeKept: true };
  }
  if (!kept) return false;
  const { resourceLimits } = await import("./effects/traits.mjs");
  const held = { ...(actor.system.resources ?? {}) };
  const max = Number(resourceLimits(actor).power) || Number(held.power?.max) || 0;
  held.power = { ...(held.power ?? {}), stacks: (Number(held.power?.stacks) || 0) + lost, ...(max ? { max } : {}) };
  // The clocks of the stacks that went, off; the kept stacks' own, on.
  let dropped = 0;
  const left = (actor.system.timed ?? []).filter(entry => !((entry.kind === KINDS.RESOURCE) && (entry.key === "power") && !entry.on
    && (dropped < lost) && (++dropped > 0)));
  const clock = { kind: KINDS.RESOURCE, key: "power", source: "Power kept", ...kept };
  await actor.update({ "system.resources": replaceObject(held), "system.timed": [...left, ...Array.from({ length: lost }, () => ({ ...clock }))] },
    { dbuPowerKept: true });
  return true;
}

/** Withdrawn Aura (5)'s question: 3(bT) Life Points a stack paid, and kept. */
async function powerKeptForLife(actor, count) {
  if (actor.system?.effects?.slots?.["power.keepForLife"] !== true) return false;
  // Defeated: no Life Points to spend.
  if (actor.system?.defeated) return false;
  const cost = 3 * Math.max(1, Number(actor.system?.baseTierOfPower) || 1) * count;
  const { askPlayerChoice, reduceLifePoints } = await import("./chat.mjs");
  const picked = await askPlayerChoice(actor, `${actor.name}: Withdrawn Aura`, [
    { value: "keep", label: `${cost} Life Points: keep ${count} stack${(count === 1) ? "" : "s"} of Power till the end of your next turn` },
    { value: "lose", label: "Lose them" }]);
  if (picked !== "keep") return false;
  await reduceLifePoints(actor, cost, { reason: "Withdrawn Aura - stacks of Power kept", own: true });
  return true;
}

/** A State about to be left at the end of your turn, kept till the end of your next (`state.keep.<state>`) - asked, so many times an Encounter. */
async function stateKept(actor, key, levels) {
  const slot = actor.system?.effects?.slots?.[`state.keep.${key}`];
  const most = Math.max(0, Math.trunc(Number(slot?.add) || 0));
  if (!most || !((Number(actor.system.states?.[key]) || 0) > 0) || (stateSumOf(actor, key) > levels)) return false;
  const encounter = globalThis.game?.combat?.id ?? "none";
  const used = actor.getFlag?.("dbu-ttrpg", `stateKept-${key}`) ?? {};
  const spent = (used.encounter === encounter) ? (Number(used.count) || 0) : 0;
  if (spent >= most) return false;
  const label = `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
  const { askPlayerChoice } = await import("./chat.mjs");
  const picked = await askPlayerChoice(actor, `${actor.name}: ${(slot.parts ?? []).map(part => part.source).find(Boolean) ?? label}`, [
    { value: "keep", label: `Stay in the ${label} State until the end of your next turn (${most - spent} left this Encounter)` },
    { value: "leave", label: "Leave it" }]);
  if (picked !== "keep") return false;
  await actor.setFlag("dbu-ttrpg", `stateKept-${key}`, { encounter, count: spent + 1 });
  return true;
}

/** Initial Power (4)'s question, while it has a use left this Encounter: kept, and the use spent. */
async function powerDelayed(actor, count) {
  const most = Math.max(0, Math.trunc(Number(actor.system?.effects?.slots?.["power.delayLoss"]?.add) || 0));
  if (!most) return false;
  const encounter = globalThis.game?.combat?.id ?? "none";
  const used = actor.getFlag?.("dbu-ttrpg", "powerDelay") ?? {};
  const spent = (used.encounter === encounter) ? (Number(used.count) || 0) : 0;
  if (spent >= most) return false;
  const { askPlayerChoice } = await import("./chat.mjs");
  const picked = await askPlayerChoice(actor, `${actor.name}: Initial Power`, [
    { value: "keep", label: `Keep ${count} stack${(count === 1) ? "" : "s"} of Power a Combat Round more (${most - spent} left this Encounter)` },
    { value: "lose", label: "Lose them" }]);
  if (picked !== "keep") return false;
  await actor.setFlag("dbu-ttrpg", "powerDelay", { encounter, count: spent + 1 });
  return true;
}

/**
 * Take off everything that was set to end when this happens to this character.
 *
 * The other half of "whichever comes first". The edge is still counted by `edgeReached`
 * and is untouched by this - a duration with both simply ends at whichever arrives.
 *
 * The clock is not always kept by the character it is about: Dirty Trick's Guard Down is
 * counted by whoever played it and sits on whoever it was played on, because the turn the
 * entry names is the player's. So this looks at the character's own list and then at
 * everybody on the scene for an entry naming them.
 *
 * @returns {Promise<string[]>} what ran out, named, so the table can be told
 */
export async function endedBy(actor, moment) {
  if (!actor || !moment) return [];

  const others = (canvas?.tokens?.placeables ?? [])
    .map(token => token.actor)
    .filter(other => other && (other.uuid !== actor.uuid));

  const ran = [];
  const seen = new Set();

  for (const owner of [actor, ...others]) {
    if (seen.has(owner.uuid)) continue;
    seen.add(owner.uuid);

    const held = owner.system.timed ?? [];
    // Theirs to end: an entry with no `on` is about whoever is keeping it, and one with
    // an `on` is about whoever it names.
    const done = held.filter(entry =>
      (entry.until === moment) && ((entry.on || owner.uuid) === actor.uuid));
    if (!done.length) continue;

    // Written first, as `edgeReached` writes first: taking the thing off re-derives the
    // character and can fire Moments of its own, and an entry still on the list while
    // that happens is an entry that can be ended twice.
    await writeOn(owner, { "system.timed": held.filter(entry => !done.includes(entry)) });

    for (const entry of done) {
      await takeOff(owner, entry);
      ran.push(entry.source || entry.key);
    }
  }

  return ran;
}

/**
 * Drop a clock because the thing it was counting has been undone early.
 *
 * Not the same as running out. `edgeReached` names whatever ran out so the table can be
 * told, and it names it whether or not the thing was still there - so a Condition taken
 * off early leaves a clock that announces itself at the edge for something that has been
 * gone for rounds. This drops the entry instead, and takes nothing off anybody: the caller
 * has already done that, which is why it is calling.
 *
 * Swept the way `endedBy` sweeps, and for the same reason: a clock is not always kept by
 * the character it is about. The Transfiguration's are kept by whoever cast it and name
 * the character who was turned into a teacup.
 *
 * @param {Actor} subject   who the clock is about
 * @param {string} kind     one of KINDS
 * @param {string[]} keys   which keys to drop
 * @returns {Promise<number>} how many entries were dropped
 */
export async function clockOff(subject, kind, keys = []) {
  if (!subject || !kind || !keys.length) return 0;

  const wanted = new Set(keys);
  let dropped = 0;

  for (const owner of clockKeepers(subject)) {
    const held = owner.system.timed ?? [];
    const kept = held.filter(entry => !(
      (entry.kind === kind)
      && wanted.has(entry.key)
      && ((entry.on || owner.uuid) === subject.uuid)));

    if (kept.length === held.length) continue;

    dropped += held.length - kept.length;
    await writeOn(owner, { "system.timed": kept });
  }

  // Taken off to be set anew (untilNextTurnEnds, a Doff Bonus): what was on those clocks is what the next is for.
  if (dropped && (kind === KINDS.CONDITION)) for (const key of wanted) noteConditionGained(subject, key, dropped, { released: true });
  return dropped;
}

/**
 * What somebody leaving the Combat Encounter kept the clock of on others ("until the end of your next turn", their turns gone with them): on each
 * one's own list from here, till the Combat Round ends - or as many Rounds, or the Encounter, where it was those. Left with the one gone it never ran out, not even as
 * the Encounter did (found 2026-12-27). Their own list read at once: a token deleted takes it along.
 */
export function clocksHandedOver(leaver) {
  const held = (leaver?.system?.timed ?? []).filter(entry => entry.on && (entry.on !== leaver.uuid));
  const by = new Map();
  for (const { on, until, ...entry } of held) {
    by.set(on, [...(by.get(on) ?? []), { ...entry, ...(until ? { until } : {}),
      // Counted in Rounds already ("until the end of the next Combat Round"), or the Encounter's: no turn of theirs it waited for - as it was.
      ...([EDGES.ENCOUNTER, EDGES.ROUND].includes(entry.edge) ? {} : { edge: EDGES.ROUND, edges: 1 }) }]);
  }
  return by;
}

/** Whoever may keep a clock about this character: themselves, and everyone on the scene - each once. */
function clockKeepers(subject) {
  const others = (globalThis.canvas?.tokens?.placeables ?? []).map(token => token.actor).filter(Boolean);
  return [...new Map([subject, ...others].map(owner => [owner.uuid, owner])).values()];
}

/**
 * Their clocks with a Resource down to so many stacks: each stack on a clock of its own, those spent take the soonest with them - left behind, they
 * took off stacks gained later (Power spent on a Healing Surge, 2026-12-22; an effect's `power.stacks -= 1`, 2026-12-27).
 */
export function clocksSpent(timed, name, left) {
  const mine = timed.filter(entry => (entry.kind === KINDS.RESOURCE) && (entry.key === name) && !entry.on)
    .sort((a, b) => (Number(a.edges) || 1) - (Number(b.edges) || 1));
  const gone = mine.slice(0, Math.max(0, mine.length - left));
  return gone.length ? timed.filter(entry => !gone.includes(entry)) : timed;
}

/** How many clocks still run on this thing of theirs, whoever keeps them. */
export function clocksAbout(subject, kind, key) {
  return clockKeepers(subject).reduce((sum, owner) => sum + (owner.system?.timed ?? [])
    .filter(entry => (entry.kind === kind) && (entry.key === key) && ((entry.on || owner.uuid) === subject.uuid)).length, 0);
}

/** Everything on a clock that ends with the Encounter, taken off as it ends. */
export async function encounterEnded(actor) {
  const held = actor.system.timed ?? [];
  if (!held.length) return [];

  // Every clock stops with the Encounter, not only the ones counting it: a turn edge that never arrives is a duration that never ends, and there
  // are no more turns. What was on them goes with them (found 2026-12-27: the clock went, and the State or Condition stayed for good) - a zone
  // opened before the Encounter too: left on the map, nothing would ever take it off.
  // But what lasts as long as a Transformation (enterStateWhileIn): it counts no turn, and ends as that one is left (releaseStates) - the owner's, 2026-12-27.
  return allTimedEnded(actor);
}

/** The clocks held for as long as a Transformation still in use is. */
export function heldByTransformation(actor) {
  const items = Array.from(actor?.items ?? []);
  return (actor?.system?.timed ?? []).filter(entry => entry.transformation
    && items.some(item => (item.id === entry.transformation) && (item.system?.active === true)));
}

/**
 * The Turn State's Reset (the user's, 2026-11-28: "que también quite efectos temporales como el Stat Drain"): everything on a clock taken
 * off now, whatever edge it waited for - a State's level, a Condition's or a Resource's stack held for a while, Damage Over Time, Stat
 * Drain - and the clocks stopped. What was put on by hand, with no clock, stays.
 */
export async function allTimedEnded(actor) {
  const kept = heldByTransformation(actor);
  const held = (actor.system.timed ?? []).filter(entry => !kept.includes(entry));
  if (!held.length) return [];
  await actor.update({ "system.timed": kept });
  const ran = [];
  for (const entry of held) {
    await takeOff(actor, entry);
    ran.push(entry.source || entry.key);
  }
  return ran;
}

/**
 * Take one thing off, whatever kind of thing it is.
 *
 * Off whoever it was about, which is usually the character whose clock it was and is not
 * always: an entry naming somebody else is a duration one character keeps over another.
 * A named character who is no longer here leaves nothing to take off - the clock still
 * ran out, and the entry has already been dropped by whoever was counting it.
 */
async function takeOff(owner, entry) {
  const actor = entry.on ? fromUuidSync(entry.on) : owner;
  if (!actor) return false;

  // What the effect that entered it added - a level, in it already - taken back (conditions.mjs raiseState).
  if (entry.kind === KINDS.STATE) return lowerState(actor, entry.key, Math.max(1, Number(entry.levels) || 1));

  if (entry.kind === KINDS.CONDITION) {
    // One stack, not the whole Condition - the same rule a Resource already followed and
    // for the same reason. "Gain 2 stacks of Broken until the start of your next turn" is
    // two clocks, and a clock that cleared the Condition outright would take a third stack
    // off that something else had put on.
    //
    // It never showed, because every Condition anything put on a clock until now caps at
    // one stack: Braced and Hyped are marks, and taking a mark's one stack off and
    // clearing it are the same thing.
    const held = Number(actor.system.conditions?.[entry.key]) || 0;
    if (held <= 0) return false;
    // But one whose stacks are an amount - the Tier of whoever gave it, a quarter of a Modifier - not so many of it (`stacksAnAmount: true`): all of it.
    // Ruler (3)'s 3 left 2 behind for good (found 2026-12-23).
    const { getTrait } = await import("./effects/traits.mjs");
    // Each duration lasts its own time: one held to its most by two effects stays while the other's clock runs.
    const others = clocksAbout(actor, KINDS.CONDITION, entry.key);
    if (getTrait(entry.key)?.stacksAnAmount === true) return others ? false : setCondition(actor, entry.key, 0, { ended: true });
    const left = Math.max(held - 1, Math.min(held, others));
    // The last of it, and something without a clock gives it too - a held Energy Charge's Guard Down, a Binding's Pinned: theirs still.
    if (!left && await (await import("./conditions.mjs")).stillHeldBy(actor, entry.key, "clock")) return false;
    return (left < held) ? setCondition(actor, entry.key, left, { ended: true }) : false;
  }

  if (entry.kind === KINDS.RESOURCE) {
    const resources = { ...(actor.system.resources ?? {}) };
    const held = resources[entry.key];
    if (!held) return false;

    // One stack, not the whole Resource. Each stack is put on a clock of its own where
    // the rule gives it one - "gain a stack of Power until the end of your next turn" -
    // and a stack gained this turn taking away one gained last turn is the bug this
    // avoids. The key goes when the last stack does, because a Resource at nothing is
    // one nobody has.
    const left = Math.max(0, (held.stacks ?? 0) - 1);
    if (left > 0) resources[entry.key] = { ...held, stacks: left };
    else delete resources[entry.key];

    // Run out by its clock - what answers that is asked in edgeReached, not again by the Power-lost hook (registerPowerLossHooks).
    return writeOn(actor, { "system.resources": replaceObject(resources) }, { dbuPowerClock: true });
  }

  if (entry.kind === KINDS.DOT) {
    // One stack an entry, for the same reason a Resource is: two stacks handed out for a
    // Combat Round are two clocks, and a stack that arrived later must not be taken off
    // by a clock that started sooner.
    const left = Math.max(0, (actor.system.dotStacks ?? 0) - 1);
    return writeOn(actor, { "system.dotStacks": left });
  }

  if (entry.kind === KINDS.DRAIN) return writeOn(actor, { "system.statDrain": 0 });

  if (entry.kind === KINDS.ZONE) return (await import("./zones.mjs")).closeZone(entry.key);

  console.warn(`DBU TTRPG | Nothing knows how to take off a "${entry.kind}".`);
  return false;
}

/** Whether this character is holding this thing on a clock. */
export function lastingOn(actor, kind, key) {
  return (actor.system.timed ?? []).some(entry => (entry.kind === kind) && (entry.key === key));
}
