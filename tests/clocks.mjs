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
const { EDGES, KINDS, allTimedEnded, clockOff, clocksSpent, edgeReached, encounterEnded, lasting, untilNextTurnEnds } = await import(modUrl("durations.mjs"));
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

// --- What ends takes off only what it gave (2026-12-27) ----------------------------------------------------------------------------
{
  const CHAT = await import(modUrl("chat.mjs"));
  const flagged = (actor, flags) => {
    foundry.utils.setProperty(actor, "flags.dbu-ttrpg", flags);
    actor.getFlag = (scope, key) => actor.flags?.[scope]?.[key];
    return actor;
  };
  // `extra`: beside the Grapple. Theirs, not this client's, where `away`: what is written on them goes to the GM and is not back yet.
  const ended = async ({ conditions, flags = {}, charging = "", away = false }) => {
    const holder = flagged(who("holder", { "guard-down": 1 }), {});
    const held = flagged(who("held", conditions), flags);
    holder.system.grapple = { partner: held.uuid, role: "grappler" };
    held.system.grapple = { partner: holder.uuid, role: "grappled" };
    held.system.charging = { maneuverId: charging };
    const sent = [];
    const users = globalThis.game.users;
    if (away) {
      held.isOwner = false;
      globalThis.game.users = { activeGM: {} };
      globalThis.game.socket = { emit: (channel, request) => sent.push(...Object.keys(request.changes ?? {})) };
    }
    await CHAT.endGrapple(holder, held);
    globalThis.game.users = users;
    return away ? sent : [has(held, "guard-down"), has(held, "pinned"), held.system.grapple.partner, has(holder, "guard-down")];
  };
  check("a Grapple over: its Guard Down and its Pinned off both", await ended({ conditions: { "guard-down": 1, pinned: 1 }, flags: { grapplePinned: true } }), [0, 0, "", 0]);
  check("a Binding's Pinned stays", await ended({ conditions: { "guard-down": 1, pinned: 1 }, flags: { boundBy: { condition: "pinned" } } }), [0, 1, "", 0]);
  check("and with the Grapple's Pin on it too", await ended({ conditions: { "guard-down": 1, pinned: 1 }, flags: { grapplePinned: true, godBoundBy: { by: "x" } } }), [0, 1, "", 0]);
  check("a held Energy Charge keeps its Guard Down", await ended({ conditions: { "guard-down": 1 }, charging: "m" }), [1, 0, "", 0]);
  check("another's character: the Guard Down is asked off though its Grapple reads as on still",
    (await ended({ conditions: { "guard-down": 1 }, away: true })).some(key => key.includes("guard-down")), true);

  check("a Net's Pinned stays too", await ended({ conditions: { "guard-down": 1, pinned: 1 }, flags: { grapplePinned: true, snaredBy: { condition: "pinned" } } }), [0, 1, "", 0]);

  // Angelic Offense's own clock does not keep it on another's character: relayed, it reads as there still.
  {
    const target = flagged(who("angelic", { "guard-down": 1 }), { angelicGuardDown: "c:1" });
    target.system.timed = [{ kind: KINDS.CONDITION, key: "guard-down", edge: EDGES.ROUND, edges: 1, source: "Angelic Offense" }];
    target.isOwner = false;
    const sent = [], users = globalThis.game.users;
    globalThis.game.users = { activeGM: {} };
    globalThis.game.socket = { emit: (channel, request) => sent.push(...Object.keys(request.changes ?? {})) };
    await CHAT.endAngelicGuardDown(target);
    globalThis.game.users = users;
    check("Angelic Offense's Guard Down goes with its attack, whoever settles it", sent.some(key => key.includes("system.conditions")), true);
  }

  // Internal Assault: another effect's Impediment outlasts it, and its clock's end does not end it.
  {
    const target = flagged(who("debilitated", { debilitated: 1, impediment: 1, staggered: 1 }), { debilitatedBy: { by: "Actor.assaulter", itemId: "i" } });
    const assaulter = who("assaulter");
    const item = { id: "i", system: { unique: { applied: false, boundUuid: target.uuid } } };
    target.system.timed = [{ kind: KINDS.CONDITION, key: "impediment", edge: EDGES.END, edges: 1 }];
    const clocked = target.system.timed;
    await edgeReached(target, EDGES.END);
    const kept = has(target, "impediment");
    target.system.timed = clocked;
    await CHAT.endDebilitation(assaulter, item, { said: false });
    check("a clock's end leaves Internal Assault's Impediment; its own end leaves the clock's", [kept, has(target, "impediment"), has(target, "staggered"), has(target, "debilitated")], [1, 1, 0, 0]);
  }

  // A clock run out while a charge gives it too.
  const charging = who("charging");
  charging.system.charging = { maneuverId: "" };
  await setCondition(charging, "guard-down", 1);
  await lasting(charging, { kind: KINDS.CONDITION, key: "guard-down", edge: EDGES.END });
  charging.system.charging.maneuverId = "m";
  await edgeReached(charging, EDGES.END);
  const kept = has(charging, "guard-down");
  charging.system.charging.maneuverId = "";
  await (await import(modUrl("combat.mjs"))).stopCharging(charging);
  check("a clock's end leaves the charge's Guard Down; the charge's takes it", [kept, has(charging, "guard-down")], [1, 0]);

  // Somebody gone from the Encounter: what others have on their clock runs out with the Round, whom they held is let go.
  {
    const COMBAT = await import(modUrl("combat.mjs"));
    for (const deleted of [false, true]) {
      const enemy = who("enemy"), hero = flagged(who("hero"), { godBoundBy: { by: "Actor.enemy" } });
      flagged(enemy, { godBind: { targetUuid: hero.uuid } });
      globalThis.ChatMessage ??= { create: async () => null, getSpeaker: () => ({}) };
      await setCondition(hero, "impediment", 1);
      await lasting(enemy, { kind: KINDS.CONDITION, key: "impediment", edge: EDGES.END, next: true, on: hero.uuid });
      await setCondition(hero, "pinned", 1);
      await COMBAT.leavesEncounter(enemy, { deleted });
      // Gone from the map with its token.
      if (deleted) globalThis.canvas.tokens.placeables = globalThis.canvas.tokens.placeables.filter(token => token.actor !== enemy);
      const now = [has(hero, "impediment"), has(hero, "pinned"), hero.system.timed.map(entry => `${entry.key}:${entry.edge}:${entry.on ?? ""}`), enemy.system.timed.length];
      await edgeReached(hero, EDGES.ROUND);
      check(`gone from the Encounter${deleted ? ", their token deleted" : ""}: their clock on another ends with the Round, their God Bind now`, [now, has(hero, "impediment")],
        [[1, 0, [`impediment:${EDGES.ROUND}:`], deleted ? 1 : 0], 0]);
    }
  }

  // Their token deleted: whom their Binding and Internal Assault held, free.
  {
    const COMBAT = await import(modUrl("combat.mjs"));
    const caught = flagged(who("caught", { pinned: 1, "guard-down": 1, debilitated: 1, impediment: 1, staggered: 1 }), { boundBy: [{ by: "Actor.webber", itemId: "b", condition: "pinned", web: true }],
      debilitatedBy: [{ by: "Actor.webber", itemId: "d" }] });
    const webber = flagged(who("webber"), {});
    webber.items = [["b", { binds: true }], ["d", { debilitates: true }]].map(([id, unique]) => ({ id, system: { unique: { ...unique, applied: true, boundUuid: caught.uuid } } }));
    await COMBAT.leavesEncounter(webber, { deleted: true });
    check("a Binding and an Internal Assault end with their maker's token", ["pinned", "guard-down", "debilitated", "impediment", "staggered"].map(key => has(caught, key)), [0, 0, 0, 0, 0]);
  }

  // Counted in Rounds already, or the Encounter's: as they were. Two leaving at once, both on the same one: neither's lost.
  {
    const COMBAT = await import(modUrl("combat.mjs"));
    const { clocksHandedOver } = await import(modUrl("durations.mjs"));
    const given = clocksHandedOver({ uuid: "Actor.x", system: { timed: [{ kind: KINDS.CONDITION, key: "a", edge: EDGES.ROUND, edges: 2, on: "Actor.y" },
      { kind: KINDS.CONDITION, key: "b", edge: EDGES.ENCOUNTER, edges: 0, on: "Actor.y" }, { kind: KINDS.CONDITION, key: "c", edge: EDGES.START, edges: 1, on: "Actor.y" },
      { kind: KINDS.CONDITION, key: "own", edge: EDGES.END, edges: 1 }] } });
    check("only what waited for a turn of theirs becomes the Round's", [...given.values()].flat().map(entry => `${entry.key}:${entry.edge}:${entry.edges}`),
      [`a:${EDGES.ROUND}:2`, `b:${EDGES.ENCOUNTER}:0`, `c:${EDGES.ROUND}:1`]);
    const victim = who("victim", { impediment: 1, staggered: 1 }), leavers = ["impediment", "staggered"].map(key => {
      const leaver = who(`leaver-${key}`);
      leaver.system.timed = [{ kind: KINDS.CONDITION, key, edge: EDGES.END, edges: 1, on: victim.uuid }];
      return leaver;
    });
    const write = victim.update;
    victim.update = async changes => { await new Promise(done => setTimeout(done, 5)); return write(changes); };
    await Promise.all(leavers.map(leaver => COMBAT.leavesEncounter(leaver, { deleted: true })));
    check("two tokens deleted at once: both their clocks handed over", victim.system.timed.map(entry => entry.key).sort(), ["impediment", "staggered"]);
  }

  // A Resource's stacks gone take the soonest clocks with them, however they went.
  const clock = (key, edges, more = {}) => ({ kind: KINDS.RESOURCE, key, edge: EDGES.END, edges, ...more });
  const running = [clock("power", 2), clock("power", 1), clock("other", 1), clock("power", 1, { on: "Actor.x" })];
  check("one of two spent: the older's clock with it, nobody else's", [clocksSpent(running, "power", 1).map(entry => `${entry.key}${entry.edges}${entry.on ?? ""}`), clocksSpent(running, "power", 2) === running],
    [["power2", "other1", "power1Actor.x"], true]);
  check("an effect's stacks taken off, and a spent one's, both so", [fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8").includes("clocksSpent(list, name, left)"),
    fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").includes("clocksSpent(timed, name, capped)")], [true, true]);

  // An attack's Strike dice, the first and those made again.
  {
    const text = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n");
    const at = text.indexOf("function attackStrikeDice(");
    const dice = (attack, { times = 0, armament = "" } = {}) => new Function("armamentFormula", "extraTimes", "effectSignature", "tierDice",
      `${text.slice(at, text.indexOf("\n}\n", at) + 3)}; return attackStrikeDice;`)(() => armament, () => times, () => false, () => "1d4")({}, attack);
    check("nothing on it: the roll's usual dice; Divine Armament and a declaration's beside them; Impediment takes the Tier's off", [dice({}),
      dice({ momentDice: { strike: [{ source: "Crimson Sacrifice", formula: "1d6" }] } }, { armament: "1d8" }).map(each => each.formula), dice({}, { armament: "1d8", times: -1 }).map(each => each.formula)],
      [null, ["1d4", "1d8", "1d6"], ["1d8"]]);
    const chases = text.match(/if \(chased\) await postHostileChase\(attack, attacker\);/g) ?? [];
    check("Hostile Chase on every Strike Roll of it: the first, Homing, Focused Strike, Majin Mishaps, the additional ones", chases.length, 5);
    const from = text.indexOf("function chaseTurned(");
    const turned = (rolls, attack = {}) => new Function("fromUuidSync", `${text.slice(from, text.indexOf("\n}\n", from) + 3)}; return chaseTurned;`)(() => ({}))(
      { attackerUuid: "A", technique: { features: ["hostile-chase"] }, ...attack }, rolls);
    const pair = (before, after) => [{ outcome: before }, { outcome: after }];
    check("... and on one rolled again: a Strike a Botch now, a Dodge a Critical now - once, and not what it was already", [turned({ strike: pair("", "botch") }), turned({ dodge: pair("", "critical") }),
      turned({ strike: pair("botch", "botch") }), turned({ dodge: pair("critical", "") }), turned({ strike: pair("", "botch") }, { hostileChased: true }), turned({})], [true, true, false, false, false, false]);
  }

  // An Exploit's attack, whichever it is, and what it took; an area's targets as those it was aimed at.
  {
    const text = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n"), USE = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
    const part = (from, to = "\n}\n") => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)) + to.length);
    check("a Signature Technique through the Exploit is one of its attacks", [part("async function takeTechniqueOffer(").includes("viaExploit: true,"), USE.includes("...(exploit ?? {}),")], [true, true]);
    check("nobody Defeated or Sleeping is offered an Exploit, or takes one", [part("async function offerExploits(").includes('if (other.system?.defeated || !permits(other.system?.effects?.slots, "maneuvers")) continue;'),
      text.includes('if (!(await import("./use-maneuver.mjs")).permitted(actor, maneuver)) return;')], [true, true]);
    const adding = part("async function addAreaTargets(");
    check("added to an area: the Vehicle for its crew, its Pilot's answer, Hidden's count", [adding.includes("vehicleTargets(null, chosen.caught"), adding.includes("vehicleDefences(addedActors)"), adding.includes("await countHiddenAttack(attacker, other);")], [true, true, true]);
    const { vehicleTargets } = await import(modUrl("vehicle-crew.mjs"));
    const worldActors = globalThis.game.actors, car = { uuid: "Actor.car", name: "Car", type: "vehicle", system: { crew: { pilot: "Actor.pilot", passengers: ["Actor.rider"] } } };
    globalThis.game.actors = [car];
    known.set("Actor.pilot", { uuid: "Actor.pilot", name: "Pilot" }); known.set("Actor.rider", { uuid: "Actor.rider", name: "Rider" }); known.set("Actor.foe", { uuid: "Actor.foe", name: "Foe" });
    const caught = vehicleTargets(null, ["pilot", "rider", "foe"].map(id => ({ uuid: `Actor.${id}`, name: id }))).extraTargets.map(entry => entry.uuid);
    globalThis.game.actors = worldActors;
    check("a Pilot and a Passenger caught: their Vehicle, once", caught, ["Actor.car", "Actor.foe"]);
    const steadfast = part("export async function rollSteadfastCheck(");
    check("a Steadfast Check written before what failing it does", steadfast.lastIndexOf("await actor.update(updates);") < steadfast.lastIndexOf("await steadfastFailed("), true);
  }

  // What is put on a Ki Point Cost, in (T): at the cost's own Tier, never the one a Transformation gives (2026-12-27).
  {
    const files = ["chat.mjs", "use-maneuver.mjs"].map(name => fs.readFileSync(path.join(ROOT, "module", name), "utf8"));
    check("no Super Profile, Giga Flare, Massive Barrier or Energy Control priced at the Tier of Power as it is", [
      files.some(text => /superProfileKiPerTier\([^)]*\)(?: - was\))? \* tier\b/.test(text)), files.some(text => /gigaFlare \* tier\b|2 \* extra \* tier\b/.test(text)),
      /massiveKiPerTier\) \|\| 0\) \* tier\b/.test(files[0]), /Math\.min\(2 \* tier, Number\(price\)\)/.test(files[0])], [false, false, false, false]);
  }

  // Two effects giving Energy Charges for Battle Born on one attack: each its own price and maximum (found 2026-12-27: one of the two won).
  {
    const { compile } = await import(modUrl("effects/interpreter.mjs")).then(async found => found.compile ? found : import(modUrl("effects/parser.mjs")));
    const saiyan = flagged(who("saiyan"), {});
    saiyan.system.resources = { battlebornstrike: { stacks: 8 } };
    const entry = (id, per, max) => ({ blockId: `${id}#0`, sourceId: id, sourceName: id, available: true, armed: true, priority: 0, mode: "triggered",
      program: compile(`[triggered/declare-maneuver]\nbattleBornCharges.per = ${per};\nbattleBornCharges.max = ${max};\n`).program });
    const both = [entry("elite", 2, 3), entry("basics", 1, 2)];
    const out = answers => CHAT.declarationMomentPreview(saiyan, {}, { answers, entries: both }).charges;
    check("up to 3 and up to 2 more, each as typed for it", [out({ "battleBorn-elite": 9, "battleBorn-basics": 9 }), out({ "battleBorn-elite": 1 }), out({ "battleBorn-basics": 2 })], [5, 1, 2]);
    // 3 stacks: 2 of them the one's Charge, 1 the other's - none pays twice.
    saiyan.system.resources = { battlebornstrike: { stacks: 3 } };
    check("a stack pays for one Charge alone", out({ "battleBorn-elite": 9, "battleBorn-basics": 9 }), 2);
    const { wagerShareCap } = await import(modUrl("maneuvers.mjs"));
    const wager = slots => wagerShareCap({ system: { capacity: { max: 56 }, ki: { max: 158 }, effects: { slots } } });
    check("a Ki Wager held to 1/10 of the Maximum Ki Points, to 1/4 of the Max Capacity, to the lower of both", [wager({ "kiWager.kiShare": { set: 0.1 } }),
      wager({ "kiWager.capacityShare": { set: 0.25 } }), wager({ "kiWager.kiShare": { set: 0.1 }, "kiWager.capacityShare": { set: 0.25 } }), wager({})], [15, 14, 14, Infinity]);
  }

  // A Feint not paid for: neither whom it was at nor Feint Master (3)'s use kept.
  {
    const feinter = flagged(who("feinter"), {}), mark = who("mark");
    feinter.system.effects.slots["feintMaster.autoWin"] = true;
    feinter.setFlag = (scope, key, value) => feinter.update({ [`flags.${scope}.${key}`]: value });
    globalThis.game.combat = { id: "c", started: true, round: 1 };
    globalThis.Handlebars ??= { escapeExpression: text => String(text) };
    const dialogs = globalThis.foundry.applications;
    globalThis.foundry.applications = { api: { DialogV2: { confirm: async () => true } } };
    const won = await CHAT.askFeintMaster(feinter, mark);
    const asked = [won, feinter.getFlag("dbu-ttrpg", "feintedAt"), feinter.getFlag("dbu-ttrpg", "feintMasterEncounter")];
    await CHAT.feintKept(feinter, mark, won);
    globalThis.foundry.applications = dialogs;
    const kept = [feinter.getFlag("dbu-ttrpg", "feintedAt")?.uuids, feinter.getFlag("dbu-ttrpg", "feintMasterEncounter")];
    globalThis.game.combat = null;
    check("Feint Master's use taken once the Feint is paid for, not as it is asked", [asked, kept], [[true, null, null], [["Actor.mark"], "c"]]);
    const { unitedWagerCap } = await import(modUrl("united-attack.mjs"));
    check("a joiner's Ki Wager within what holds all of theirs", unitedWagerCap({ system: { capacity: { max: 56 }, ki: { max: 80 }, effects: { slots: { "kiWager.kiShare": { set: 0.1 } } } } }), 8);
  }

  // Two of them on the same one: each its own, the other's end lets nobody go.
  {
    const relay = globalThis.ChatMessage;
    globalThis.ChatMessage = { create: async () => null, getSpeaker: () => ({}) };
    const assault = (name, target) => {
      const caster = flagged(who(name), {});
      const item = { id: `${name}-i`, isOwner: true, system: { unique: { applied: true, boundUuid: target.uuid } }, update: async changes => { item.system.unique.applied = changes["system.unique.applied"]; } };
      return { caster, item, entry: { by: caster.uuid, itemId: item.id } };
    };
    const held = flagged(who("held-by-two", { debilitated: 1, impediment: 1, staggered: 1, pinned: 1 }), {});
    const one = assault("one", held), two = assault("other", held);
    held.flags = { "dbu-ttrpg": { debilitatedBy: [one.entry, two.entry], boundBy: [{ ...one.entry, condition: "pinned" }, { ...two.entry, condition: "pinned" }], godBoundBy: [] } };
    const now = () => [has(held, "debilitated"), has(held, "pinned"), held.getFlag("dbu-ttrpg", "debilitatedBy").length, held.getFlag("dbu-ttrpg", "boundBy").length];
    await CHAT.endDebilitation(one.caster, one.item, { said: false });
    await CHAT.releaseBinding(one.caster, one.item, { said: false });
    const after = now();
    two.item.system.unique.boundUuid = held.uuid;
    await CHAT.endDebilitation(two.caster, two.item, { said: false });
    two.item.system.unique.boundUuid = held.uuid;
    await CHAT.releaseBinding(two.caster, two.item, { said: false });
    globalThis.ChatMessage = relay;
    check("two Internal Assaults and two Bindings: the first ended, the second holds; both ended, free", [after, now()], [[1, 1, 1, 1], [0, 0, 0, 0]]);
    const { holdersOf, holdersWith } = await import(modUrl("holders.mjs"));
    const marked = flags => ({ getFlag: () => flags });
    check("a mark from before the list is one; the same holder again is not two", [holdersOf(marked({ by: "a" }), "boundBy").length, holdersOf(marked(null), "boundBy").length,
      holdersWith(marked([{ by: "a", itemId: "1", turns: 3 }]), "boundBy", { by: "a", itemId: "1", turns: 0 })], [1, 0, [{ by: "a", itemId: "1", turns: 0 }]]);
  }

  // A Transformation's Size replaces a Factor's, larger or not.
  {
    const data = fs.readFileSync(path.join(ROOT, "module", "data", "actor-character.mjs"), "utf8").replace(/\r\n/g, "\n");
    const at = data.indexOf("    const namedSize = kind =>"), last = 'namedSize("growth") ?? ""));', body = data.slice(at, data.indexOf(last, at) + last.length);
    const size = (slots, what = "sizeKeys[grownAt]") => new Function("sizeKeys", "pickedSize", `${body} return ${what};`).call({ effects: { slots } }, ["small", "medium", "large", "enormous", "gigantic"], "medium");
    check("Pure Form's Small over a Giant Gene's Enormous; two bases, the larger; none, the one picked", [size({ "size.base.enormous": true, "size.form.small": true }),
      size({ "size.base.enormous": true, "size.base.gigantic": true }), size({})], ["small", "gigantic", "medium"]);
    check("Growth over the Transformation's own Size, never lower, and not the base", [size({ "size.form.small": true, "size.growth.large": true }), size({ "size.base.gigantic": true, "size.growth.large": true }),
      size({ "size.growth.large": true }, "chosenSize")], ["large", "gigantic", "medium"]);
  }

  // An effect chosen and one that fires by itself on the same Slot, in one Moment: both.
  {
    const { joinSlots } = await import(modUrl("effects/interpreter.mjs"));
    const part = (value, sourceId) => ({ op: "add", value, sourceId });
    const slot = (add, sourceId, more = {}) => ({ parts: [part(add, sourceId)], add, multiply: 1, set: null, min: null, max: null, clamp: null, ...more });
    const both = joinSlots({ charge: slot(1, "chosen"), dice: [{ formula: "1d6" }], flag: true, half: slot(0, "a", { multiply: 0.5 }), only: slot(2, "x") },
      { charge: slot(1, "itself"), dice: [{ formula: "1d8" }], half: slot(0, "b", { multiply: 0.5, max: 4 }) });
    check("what was chosen and what fires by itself, together", [both.charge.add, both.charge.parts.map(each => each.sourceId), both.dice.length, both.flag, both.half.multiply, both.half.max, both.only.add],
      [2, ["chosen", "itself"], 2, true, 0.25, 4, 2]);
    const RT = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
    check("so in fireMoment and in the attack window's preview", [RT.includes("slots: joinSlots(chosen.slots, byItself.slots), fired,"),
      /const slots = joinSlots\(collectReactive\(held, "declare-maneuver"/.test(fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"))], [true, true]);
  }

  // Two different effects doing the same thing are two (found 2026-12-27: one Slot, one of them lost).
  {
    const slots = { "stackCharges.love": { set: 3, parts: [] }, "stackCharges.energyburst": { set: 7, parts: [] } };
    const crasher = flagged(who("crasher"), {});
    crasher.system.resources = { love: { stacks: 2 }, energyburst: { stacks: 5 } };
    const charges = await CHAT.stackCharges(crasher, slots, { "stackCharges-love": 2, "stackCharges-energyburst": 4 });
    check("Energy Charges for Love and for Energy Burst on one attack: both, each its own stacks", [charges, crasher.system.resources.love?.stacks ?? 0, crasher.system.resources.energyburst.stacks], [6, 0, 1]);
    const { gripDifference } = await import(modUrl("maneuvers.mjs"));
    const sized = grip => ({ system: { size: { steps: 0 }, effects: { slots: grip ? { "wrestler.grip": { add: grip } } : {} } } });
    check("Wrestler and Resilient Foe: 2 Size Categories larger for Gigantic Grip", [gripDifference(sized(2), sized(0)), gripDifference(sized(1), sized(1)), gripDifference(sized(0), sized(1))], [2, 0, -1]);
    const { mendPlating } = await import(modUrl("natural-armor.mjs"));
    const mended = [];
    const armor = (id, grantedBy) => ({ id, type: "gear", flags: { "dbu-ttrpg": { naturalArmor: true, grantedBy } }, system: { equipped: true, crafted: { kind: "apparel", category: "armor", grade: 3, qualities: [], breakLost: 2 } },
      update: async changes => { mended.push([id, changes["system.crafted.breakLost"]]); } });
    const arcosian = who("arcosian");
    arcosian.items = Object.assign([armor("plating", "survivor"), armor("exoskeleton", "metallic")], { contents: [] });
    await mendPlating(arcosian, { "plating.mend": { add: 1, parts: [{ op: "add", value: 1, sourceId: "survivor" }] } });
    check("Survivor's Break Value on its own Plating, not on the Exoskeleton", mended, [["plating", 1]]);
    const MAIN = fs.readFileSync(path.join(ROOT, "module", "dbu-ttrpg.mjs"), "utf8"), DATA = fs.readFileSync(path.join(ROOT, "module", "data", "actor-character.mjs"), "utf8");
    check("Sturdy Shell's and Pawn's each their own once an Encounter; Three Eyes' stack beside Multiple Arms' 4", [MAIN.includes('dodge ? "shellDodgeEncounter" : "shellBurstEncounter"'),
      DATA.includes('+ withEffects(this, "attacks.freeMore", 0)')], [true, true]);
  }

  // Mystic Power (2)'s Unique Ability put away: readied still, nothing on them.
  {
    const mage = flagged(who("mage"), { readied: { kind: "mystic", round: "none:0", combatId: "none" } });
    const readied = await CHAT.mysticPowerOn(mage);
    const on = [has(mage, "mystic-power-mark"), mage.system.timed.length, mage.getFlag("dbu-ttrpg", "readied")];
    await CHAT.mysticPowerBack(mage, readied);
    check("Mystic Power's Unique Ability not used after all: its mark and clock off, readied again", [on, has(mage, "mystic-power-mark"), mage.system.timed.length, mage.getFlag("dbu-ttrpg", "readied")?.kind],
      [[1, 1, null], 0, 0, "mystic"]);
    const text = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("nothing marked before an offer's own way stays marked where it comes to nothing; Enhanced Transformation paid once its Stress Test is answered", [
      (text.match(/return marksBack\(/g) ?? []).length, text.includes("if (!ready || !await payEnhanced()) return null;"), text.includes("answered: () => { closed ??= declarationSnapshot(actor); }")], [4, true, true]);
  }

  // Deeper Enhancement bought twice: a clock for each stack, and cast again it is what was bought, not added.
  const caster = who("caster"), ally = who("ally");
  Object.assign(caster.system, { ki: { value: 50 }, capacity: { spent: 0 }, usedManeuvers: [], tierOfPower: 1 });
  globalThis.ChatMessage = { create: async () => null, getSpeaker: () => ({}) };
  globalThis.Handlebars ??= { escapeExpression: text => String(text) };
  const enhance = extra => CHAT.postEnhance(caster, { name: "Magical Enhancement" }, { allyUuid: ally.uuid, extra, moreActions: 0, moreKi: 0, unleashKi: 0, unleash: "" });
  await enhance(2);
  const twice = [has(ally, "deeper-enhanced"), ally.system.timed.length];
  await enhance(1);
  const again = [has(ally, "deeper-enhanced"), ally.system.timed.length];
  await enhance(2);
  await edgeReached(ally, EDGES.END);
  check("Deeper Enhancement: every stack off at the end of their turn", [twice, again, has(ally, "deeper-enhanced"), has(ally, "magically-enhanced")], [[2, 3], [1, 2], 0, 0]);

  const COMBAT = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
  const ending = COMBAT.slice(COMBAT.indexOf("export async function endEncounterFor("));
  check("an Encounter over: out of a Grapple with what it gave, the last Round's counts gone, nobody held by one who pays each turn", [
    ending.indexOf("await outOfGrapple(actor);") < ending.indexOf("...NOT_GRAPPLING"), ending.includes('"system.diminishingDefense": 0,'),
    ending.includes("await godBindRelease(actor, { said: false });"), ending.includes("await releaseTimeHolds(actor);")], [true, true, true, true]);
  check("the first Round begun, none has ended: no Held Breath, False Moon or Timed Item counted", ["if (roundOver) await loseBreath(", "if (roundOver) await tickFalseMoons(",
    "if (roundOver && updates.length)"].map(each => COMBAT.includes(each)), [true, true, true]);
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
