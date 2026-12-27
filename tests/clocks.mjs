/**
 * The clocks, run (2026-12-27): each duration its own time, one had already on no clock left alone, all of them off as the Encounter ends; the
 * table stepping a turn back; a Life Modifier's Life Points; what paid for a Maneuver kept where the next is not paid.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const appUrl = p => pathToFileURL(path.join(APP, p)).href;
const modUrl = p => pathToFileURL(path.join(ROOT, "module", p)).href;
globalThis.CONST = {};
globalThis.foundry = {};
await import(appUrl("common/primitives/_module.mjs"));
globalThis.foundry.utils = { ...await import(appUrl("common/utils/_module.mjs")) };
globalThis.foundry.data = { ...await import(appUrl("common/data/_module.mjs")) };
globalThis.foundry.data.operators = { ForcedReplacement: { create: value => ({ replaced: value }) } };
const { default: DataModel } = await import(appUrl("common/abstract/data.mjs"));
globalThis.foundry.abstract = { DataModel, TypeDataModel: DataModel };
globalThis.ui = { notifications: { warn: () => {}, error: () => {}, info: () => {} } };
const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () => JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") };
};
const { getTrait, loadTraits } = await import(modUrl("effects/traits.mjs"));
await loadTraits();
const { EDGES, KINDS, allTimedEnded, clockOff, edgeReached, encounterEnded, lasting, untilNextTurnEnds } = await import(modUrl("durations.mjs"));
const { setCondition } = await import(modUrl("conditions.mjs"));

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

const known = new Map();
globalThis.fromUuidSync = uuid => known.get(uuid) ?? null;
globalThis.game = { user: { isGM: true }, users: { activeGM: null }, combat: null, actors: [] };
globalThis.canvas = { tokens: { placeables: [] } };
globalThis.Hooks = { on: () => {}, callAll: () => {} };
const who = (name, conditions = {}) => {
  const actor = { type: "character", name, uuid: `Actor.${name}`, isOwner: true, items: [], flags: {}, getFlag: () => undefined,
    system: { conditions: { ...conditions }, timed: [], states: {}, resources: {}, effects: { slots: {}, programs: [] } } };
  actor.update = async changes => {
    for (const [key, value] of Object.entries(changes)) foundry.utils.setProperty(actor, key, value?.replaced ?? value);
  };
  known.set(actor.uuid, actor);
  globalThis.canvas.tokens.placeables.push({ actor });
  return actor;
};
const has = (actor, key) => Number(actor.system.conditions?.[key]) || 0;

{
  // Impediment by two effects, one ending first.
  const two = who("two"), keeper = who("keeper");
  await setCondition(two, "impediment", 1);
  await lasting(two, { kind: KINDS.CONDITION, key: "impediment", edge: EDGES.START });
  await setCondition(two, "impediment", 1);
  await lasting(keeper, { kind: KINDS.CONDITION, key: "impediment", edge: EDGES.END, on: two.uuid });
  await edgeReached(two, EDGES.START);
  const between = has(two, "impediment");
  await edgeReached(keeper, EDGES.END);
  check("held by two effects: there till the later ends, whoever keeps its clock", [between, has(two, "impediment")], [1, 0]);

  // Ticked by the table: an effect that added nothing takes nothing off.
  const ticked = who("ticked", { impediment: 1 });
  await setCondition(ticked, "impediment", 1);
  const set = await lasting(ticked, { kind: KINDS.CONDITION, key: "impediment", edge: EDGES.ROUND });
  await edgeReached(ticked, EDGES.ROUND);
  check("had already, on no clock: not put on one, and still there", [set, has(ticked, "impediment")], [false, 1]);

  // Stacks: at its most already, two gained and none added.
  const full = who("full", { broken: 3 });
  await setCondition(full, "broken", 5);
  for (let n = 0; n < 2; n++) await lasting(full, { kind: KINDS.CONDITION, key: "broken", edge: EDGES.START });
  await edgeReached(full, EDGES.START);
  const some = who("some", { broken: 1 });
  await setCondition(some, "broken", 3);
  for (let n = 0; n < 2; n++) await lasting(some, { kind: KINDS.CONDITION, key: "broken", edge: EDGES.START });
  await edgeReached(some, EDGES.START);
  check("stacks: as many off as were added", [has(full, "broken"), has(some, "broken")], [3, 1]);

  // Stacks that are an amount: whole, and as the later of two ends (found 2026-12-27: Studied and Sacrificial Minion left all but one behind).
  const studied = who("studied");
  await setCondition(studied, "studied", 3);
  await lasting(studied, { kind: KINDS.CONDITION, key: "studied", edge: EDGES.ROUND });
  await setCondition(studied, "studied", 3);
  await lasting(studied, { kind: KINDS.CONDITION, key: "studied", edge: EDGES.ROUND, extra: 1 });
  await edgeReached(studied, EDGES.ROUND);
  const still = has(studied, "studied");
  await edgeReached(studied, EDGES.ROUND);
  check("an amount: all of it, once its later clock runs out", [still, has(studied, "studied"),
    ["studied", "spirit-studied", "sacrificial-mark"].filter(id => getTrait(id)?.stacksAnAmount !== true)], [3, 0, []]);

  // Set anew by its own effect (untilNextTurnEnds), or taken off its clock for another (a Doff Bonus's larger one): on a clock still.
  const again = who("again");
  await untilNextTurnEnds(again, "stress-exhaustion", "a");
  await untilNextTurnEnds(again, "stress-exhaustion", "b");
  await setCondition(again, "doff-bonus", 1);
  await lasting(again, { kind: KINDS.CONDITION, key: "doff-bonus", edge: EDGES.END });
  await clockOff(again, KINDS.CONDITION, ["doff-bonus"]);
  await setCondition(again, "doff-bonus", 1);
  await lasting(again, { kind: KINDS.CONDITION, key: "doff-bonus", edge: EDGES.END });
  const clocks = again.system.timed.length;
  await edgeReached(again, EDGES.END);
  await edgeReached(again, EDGES.END);
  check("a clock set anew: one of each, and they end", [clocks, has(again, "stress-exhaustion"), has(again, "doff-bonus")], [2, 0, 0]);

  // The Encounter over: what waited for a turn's edge with it.
  const over = who("over");
  await setCondition(over, "guard-down", 1);
  await lasting(over, { kind: KINDS.CONDITION, key: "guard-down", edge: EDGES.END, next: true, source: "Thrust" });
  await over.update({ "system.dotStacks": 2 });
  await lasting(over, { kind: KINDS.DOT, key: "dot", edge: EDGES.START });
  const ran = await encounterEnded(over);
  check("the Encounter over: everything on a clock goes with it, whatever edge it waited for - what had none stays",
    [ran, has(over, "guard-down"), over.system.dotStacks, over.system.timed, typeof allTimedEnded], [["Thrust", "dot"], 0, 1, [], "function"]);
}

// --- A turn stepped back --------------------------------------------------------------------------------------------------------
{
  const COMBAT = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8").replace(/\r\n/g, "\n");
  const from = COMBAT.indexOf("    const place = state =>"), to = COMBAT.indexOf("    // Battle Goo (3): a Goop that used the Intervene", from);
  const step = new Function("combat", "previous", "current", `return (async () => {\n${COMBAT.slice(from, to)}\nreturn "told"; })();`);
  const flags = {};
  const combat = { getFlag: (scope, key) => flags[key], setFlag: async (scope, key, value) => { flags[key] = value; }, unsetFlag: async (scope, key) => { delete flags[key]; } };
  const at = (round, turn) => ({ round, turn, combatantId: `c${turn}` });
  const told = [];
  for (const [a, b] of [[at(1, 0), at(1, 1)], [at(1, 1), at(1, 2)], [at(1, 2), at(1, 1)], [at(1, 1), at(1, 0)], [at(1, 0), at(1, 1)], [at(1, 1), at(1, 2)],
    [at(1, 2), at(2, 0)], [at(2, 0), at(1, 2)], [at(1, 2), at(2, 0)], [at(2, 0), at(2, 1)]]) told.push(await step(combat, a, b) ?? "nothing");
  check("stepped back, nothing begins or ends - nor again on the way back to where it was; on from there, as ever", told,
    ["told", "told", "nothing", "nothing", "nothing", "nothing", "told", "nothing", "nothing", "told"]);
  flags.turnHandedOn = "c0";
  check("one handed on by its own Initiative moving is no step back", await step(combat, at(2, 2), at(2, 0)), "told");
  check("the Life Points of a Racial Life Modifier changed: not for what is gained \"not retroactively\", and a Minion's share",
    [COMBAT.includes("(Number(actor.system?.racialLifeModifier) || 0) - (Number(actor.system?.lifeModifierGained) || 0);"),
     COMBAT.includes("/ Math.max(1, Number(actor.system.lifeDivisor) || 1));")], [true, true]);
}

// --- Act Again's turn, and a Counter Maneuver's cost spared ------------------------------------------------------------------------
{
  const COMBAT = await import(modUrl("combat.mjs"));
  const foe = who("foe");
  Object.assign(foe.system, { actions: { standard: 3, counter: 3 }, actionsSpent: { standard: 1, counter: 1 }, resources: { adaptation: { stacks: 2 } } });
  const turn = again => { globalThis.game.combat = { id: "c", round: 1, turn: 0, started: true, combatant: { actor: foe, getFlag: (scope, key) => (key === "actAgain") && again } }; };
  const counted = () => [COMBAT.actionsLeft(foe, "standard"), COMBAT.actionsLeft(foe, "counter"), COMBAT.convertibleActions(foe)];
  turn(false);
  const own = counted();
  turn(true);
  const extra = counted();
  await COMBAT.spendActions(foe, 1, "standard");
  const spent = { ...foe.system.actionsSpent };
  await COMBAT.refundActions(foe, 1, "standard");
  check("Act Again's turn: no normal Action spent, the Adversary Actions in their place - counted, spent and given back", [own.slice(0, 2), extra, spent, foe.system.actionsSpent],
    [[2, 2], [2, 2, 0], { standard: 1, counter: 2 }, { standard: 1, counter: 1 }]);
  turn(false);
  foe.system.actionsSpent = { standard: 3, counter: 3 };
  const without = COMBAT.counterWithin(foe);
  foe.system.effects.slots["shinjinGenes.counter"] = true;
  const spared = COMBAT.counterWithin(foe);
  foe.getFlag = (scope, key) => (key === "shinjinCounterRound") ? "c:1" : undefined;
  check("Shinjin Genes (6): a Counter Maneuver with no Counter Action left, once a Round", [without, spared, COMBAT.counterWithin(foe)], [0, 1, 0]);
  globalThis.game.combat = null;
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
