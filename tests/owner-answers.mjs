/**
 * The owner's answers of 2026-12-27 to the readings that waited for them, run (docs/RULINGS.md).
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
globalThis.foundry.data.operators = { ForcedReplacement: { create: value => value } };
const { default: DataModel } = await import(appUrl("common/abstract/data.mjs"));
globalThis.foundry.abstract = { DataModel, TypeDataModel: DataModel };
globalThis.ui = { notifications: { warn: () => {}, error: () => {}, info: () => {} } };
globalThis.Handlebars = { escapeExpression: String };
globalThis.game = { combat: null, users: { activeGM: null } };

const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () =>
  JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") };
};

const { loadTraits } = await import(modUrl("effects/traits.mjs"));
const { default: DBUCharacterData } = await import(modUrl("data/actor-character.mjs"));
await loadTraits();

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

class ActorStub extends DataModel {
  static defineSchema() { return {}; }
}

// Built up, so nothing below bottoms out at nothing and passes by measuring nothing.
function progressionTo(powerLevel) {
  const rows = [{ lvl: 1, choice: "Skill Improvement", locked: true, attributes: {}, skillRanks: [] }];
  for (let lvl = 2; lvl <= powerLevel; lvl++) {
    rows.push({ lvl, choice: "Attribute Addition", locked: false,
      attributes: { force: 1, tenacity: 1, agility: 2, insight: 2 }, skillRanks: [] });
  }
  return rows;
}

function character({ conditions = {}, adventuring = false, powerLevel = 30 } = {}) {
  const parent = new ActorStub({}, { strict: false });
  parent.items = [];
  const model = new DBUCharacterData({ powerLevel, progression: progressionTo(powerLevel), conditions, adventuring },
    { parent, strict: false });
  parent.system = model;
  model.prepareBaseData?.();
  model.prepareDerivedData();
  return model;
}

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const CHAT = read("module", "chat.mjs"), USE = read("module", "use-maneuver.mjs"), GEAR = read("module", "gear.mjs");
/** One top-level function out of a module, sliced so it can be run. */
const source = (text, name) => {
  let at = text.indexOf(`function ${name}(`);
  if (at < 0) throw new Error(`no ${name}`);
  if (text.slice(at - 6, at) === "async ") at -= 6;
  return text.slice(at, text.indexOf("\n}\n", at) + 2);
};
const { getTrait } = await import(modUrl("effects/traits.mjs"));

// --- Slowed and Pinned ------------------------------------------------------------------------------------------------------------
{
  const whole = character();
  const speeds = [1, 2, 3].map(stacks => character({ conditions: { slowed: stacks } }).speed);
  const near = (value, share) => Math.abs(value - (whole.speed.normal * share)) <= 1;
  check("Slowed: 1/4 of the whole Speed for each stack - three quarters, a half, a quarter", speeds.map((speed, at) => near(speed.normal, [0.75, 0.5, 0.25][at])), [true, true, true]);
  const pinned = character({ conditions: { pinned: 1 } });
  check("Pinned: 1 Action, the Counter Actions as usual", [pinned.actions.standard, pinned.actions.counter], [1, whole.actions.counter]);
}

// --- A price for each Action ------------------------------------------------------------------------------------------------------
{
  const M = await import(modUrl("maneuvers.mjs"));
  const actor = { items: [], flags: {}, getFlag: () => undefined, system: { tierOfPower: 1, baseTierOfPower: 1, conditions: {}, resources: {}, effects: { slots: { "godManeuvers.kiCost": { add: -2, parts: [] } } } } };
  const pulse = { id: "probe", godManeuver: true, kiPerAction: true, kiCost: 6, tags: [] };
  const one = M.kiCostForActions(pulse, null, actor, 1);
  check("what is taken off a price for each Action, once", [6 - one, M.kiCostForActions(pulse, null, actor, 3) - one], [6 - M.maneuverKiCost(pulse, null, actor), 12]);
}

// --- Two Health Thresholds at once -----------------------------------------------------------------------------------------------
{
  const crossed = minion => new Function("DBUCharacterData", "typicalMinion", `${source(CHAT, "crossesThreshold")}\nreturn crossesThreshold;`)(DBUCharacterData, () => minion);
  const being = { system: { life: { max: 100 } } };
  check("the Health Thresholds passed, each counted: none, one, two, all three; none rising; a Minion's one line",
    [crossed(false)(being, 90, 80), crossed(false)(being, 90, 40), crossed(false)(being, 90, 20), crossed(false)(being, 100, 1), crossed(false)(being, 10, 90), crossed(true)(being, 100, 1)], [0, 1, 2, 3, 0, 1]);
  const { craftedReading } = await import(modUrl("gear.mjs"));
  const wrote = [];
  const piece = (id, layer, left, spares = false) => ({ id, name: id, system: { layer, equipped: true, crafted: { breakLost: 3 - left, category: "armor" } }, reading: { breakValue: 3, breakLeft: left, sparesFirstBreak: spares } });
  const run = (items, options, started = true) => new Function("game", "topLayerPiece", "craftedReading", "writeActor", "grantDoffBonus", "isNaturalArmor", `${source(GEAR, "breakApparel")}\nreturn breakApparel;`)(
    { combat: { started } }, list => list[0] ?? null, crafted => items.find(item => item.system.crafted === crafted).reading, async (actor, changes) => wrote.push(changes), async () => "", () => false)({ items, system: { usedManeuvers: [] } }, null, options);
  check("two at once: 2 off the Top Layer; the next one's once it breaks; Joint Protection keeps one of them; Breaker's doubled, each",
    [await run([piece("A", "top", 3)], { times: 2 }), await run([piece("A", "top", 1), piece("B", "middle", 3)], { times: 2 }), await run([piece("A", "top", 3, true)], { times: 2 }),
     await run([piece("A", "top", 3), piece("B", "middle", 3)], { amount: 2, times: 2 }), await run([piece("A", "top", 1), piece("B", "middle", 3)], {})],
    ["A loses 2 Break Value: 1/3.", "A breaks, and is taken off. B loses 1 Break Value: 2/3.", "A keeps its Break Value: Joint Protection. A loses 1 Break Value: 2/3.",
     "A breaks, and is taken off.", "A breaks, and is taken off."]);
  check("... the reading they stand for is the piece's own", typeof craftedReading, "function");
}

// --- Charging, and out of sequence -----------------------------------------------------------------------------------------------
{
  const blast = { id: "i1", name: "Kamehameha", flags: { "dbu-ttrpg": { sourceId: "" } }, system: { tags: ["signature"] } };
  const actor = { name: "Goku", system: { charging: { maneuverId: "i1" } }, items: { get: id => ((id === "i1") ? blast : null) } };
  const why = new Function(`${source(USE, "whyNotWhileCharging")}\nreturn whyNotWhileCharging;`)();
  check("charging: no Basic Attack out of sequence; the Power Up, the Technique charged and its door, yes; charging nothing, all",
    [why(actor, { id: "basic-attack", attacking: true }), why(actor, { id: "power-up", type: "standard" }), why(actor, { itemId: "i1", attacking: true }), why(actor, { signatureTechnique: true, attacking: true }),
     why({ ...actor, system: {} }, { id: "basic-attack", attacking: true })].map(Boolean), [true, false, false, false, false]);
  check("wired: at the door of an offer, and a Standard Maneuver let through out of sequence", [CHAT.includes(".whyNotWhileCharging(actor, maneuver);"), USE.includes('((maneuver.type === "standard") && !outOfSequence)')], [true, true]);
}

// --- Who an Exploitable line reaches --------------------------------------------------------------------------------------------
{
  const parent = { id: "s", grid: { size: 100 } };
  const token = (x, history = []) => ({ parent, x: x * 100, y: 0, width: 1, height: 1, movementHistory: history });
  const at = (x, history, meleeRange = 0) => { const doc = token(x, history); return { system: { meleeRange }, getActiveTokens: () => [doc] }; };
  const { squaresBetween } = await import(modUrl("maneuvers.mjs"));
  const between = (a, b) => squaresBetween(a.getActiveTokens()[0], b.getActiveTokens()[0]);
  const reaches = new Function("squaresAway", "whyNotWithinMelee", "atLongRange", "squaresBetween", "SPHERE_RADIUS", `${source(CHAT, "exploitReaches")}\nreturn exploitReaches;`)(
    (a, b) => (b.getActiveTokens().length ? between(a, b) + 1 : null), (a, b) => ((between(a, b) <= a.system.meleeRange) ? null : "far"), (a, b) => between(a, b) >= 10, squaresBetween, { standard: 3 });
  const me = at(5), beside = at(6), two = at(7), reach = at(7, [], 1), far = at(40);
  const lines = ["All adjacent Opponents.", "If you leave the Melee Range of an Opponent.", "All Opponents not at Long Range", "Any Opponent within a Sphere AoE centered on you"];
  check("adjacent; whose Melee Range you are in; not at Long Range; in the Sphere", lines.map(line => [beside, two, reach, far].map(other => reaches(line, me, other))),
    [[true, false, false, false], [true, false, true, false], [true, true, true, false], [true, true, true, false]]);
  const moved = at(20, [{ x: 500, y: 0 }]);
  check("moved already this turn: whose Melee Range you left; one you are only in the Melee Range of, no; no token, the table's", [reaches(lines[1], moved, beside),
    reaches("If you are in the Melee Range of an Opponent", moved, beside), reaches(lines[0], me, { system: {}, getActiveTokens: () => [] })], [true, false, true]);
  const says = ["energy-charge", "movement", "combat-recovery", "ride", "triggered"].map(id => getTrait(id)?.exploitable ?? "").filter(Boolean);
  check("every line the files write names one of them", [says.length > 3, says.every(line => /adjacent|Melee Range|Long Range|Sphere/i.test([].concat(line).join(" ")))], [true, true]);
}

// --- Strike Rolls made again, and what waits on a Transformation -----------------------------------------------------------------
{
  const D = await import(modUrl("durations.mjs"));
  const actor = { items: [{ id: "form", system: { active: true } }, { id: "old", system: { active: false } }], system: { timed: [{ key: "raging", transformation: "form" }, { key: "surging", transformation: "old" }, { key: "superior" }] } };
  check("a State had while in a Transformation: kept as the Encounter ends, that one still in use", D.heldByTransformation(actor).map(entry => entry.key), ["raging"]);
  const counted = new Function("chargesHeld", "requestActorUpdate", `${source(CHAT, "againCounted")}\nreturn againCounted;`)((attack, count) => count, async () => {});
  check("a Critical of a Strike made again: its Energy Charge, once an attack; a Botch turned, an Absolute Attack", [await counted({}, { energyCharges: 1 }, [{ outcome: "critical", criticalCharged: true }, { outcome: "critical", criticalCharged: true }]),
    await counted({}, { energyCharges: 2, criticalCharged: true }, [{ outcome: "critical", criticalCharged: true }]), await counted({ system: {} }, {}, [{ outcome: "botch", madeAbsolute: true }]), await counted({}, {}, [{ outcome: null }])],
    [{ strikeWasCritical: true, criticalCharged: true, energyCharges: 2 }, { strikeWasCritical: true }, { absolute: true }, {}]);
  check("asked for as the first was: its own outcomes answered, a Critical regardless of the Natural Result", [CHAT.includes("rules: { outcomes: true, forceCritical: Boolean(attack?.profileCritical),"),
    CHAT.includes('if (combatRoll && outcomes && (outcome === "critical")) {'), (CHAT.match(/await againCounted\(attacker, attack, /g) ?? []).length], [true, true, 4]);
  // Dead-Link on one of Combination's (the review, 2027-01-01): each of its two dice answered a Botch of its own.
  check("Combination's additional Strikes written on the card as it is after them, not as it was before",
    source(CHAT, "rollFollowUpStrikes").indexOf("attack = message.getFlag(SCOPE, ATTACK_FLAG) ?? attack;") > source(CHAT, "rollFollowUpStrikes").indexOf("rolls.push("), true);
  check("one Strike Roll with Dead-Link: rolled twice by rollSide, answered once", CHAT.includes('rolls.push(await rollSide(attacker, parts(), { ...options, ...(deadLink ? { linked: "low" } : {}) }));'), true);
}

// --- A Vehicle with nobody at its controls, and a Shifting Buddy that is a Weapon ------------------------------------------------
{
  const V = await import(modUrl("vehicles.mjs")), G = await import(modUrl("gear.mjs"));
  const pilot = { uuid: "Actor.p", system: {} }, kept = globalThis.fromUuidSync, actors = globalThis.game.actors;
  globalThis.fromUuidSync = uuid => ((uuid === "Actor.p") ? pilot : null);
  const car = { type: "vehicle", uuid: "Actor.car", system: { crew: { pilot: "Actor.p", passengers: [] }, life: { value: 10, max: 40 } } };
  globalThis.game.actors = [car];
  const now = () => [Boolean(V.pilotOf(car)), Boolean(V.pilotedBy(pilot))];
  const whole = now();
  pilot.system.defeated = true;
  const downed = V.pilotOf(car);
  pilot.system.defeated = false;
  car.system.life.value = 0;
  check("a Vehicle destroyed, or its Pilot Defeated: as with no Pilot", [whole, downed, now()], [[true, true], null, [false, false]]);
  // Asked without vehicles.mjs too, by what pays an attack (the review, 2027-01-01): the one destroyed went on paying.
  const CREW = await import(modUrl("vehicle-crew.mjs"));
  const wreck = CREW.pilotedVehicle(pilot);
  car.system.life.value = 10;
  check("... nor does one destroyed pay its Pilot's attacks", [wreck, CREW.pilotedVehicle(pilot) === car], [null, true]);
  // All Out through a Vehicle: its Ki Points and Max Capacity; the wager off none of its Capacity, paid and given back.
  Object.assign(car.system, { ki: { value: 90, max: 90 }, capacity: { max: 60, spent: 40, remaining: 20 } });
  car.isOwner = true;
  car.update = async changes => { for (const [key, value] of Object.entries(changes)) globalThis.foundry.utils.setProperty(car, key, value); };
  globalThis.fromUuidSync = uuid => ({ "Actor.p": pilot, "Actor.car": car })[uuid] ?? null;
  const { allOutWager } = await import(modUrl("maneuvers.mjs"));
  const wagered = allOutWager(pilot, {}, 10), shot = { id: "shot", name: "Shot", capacityCost: 10 };
  const paid = await V.spendVehicleCost(pilot, car, shot, 10 + wagered), after = [car.system.ki.value, car.system.capacity.spent];
  await V.refundVehicleCost(pilot, shot);
  check("All Out made with a Vehicle", [wagered, paid, after, [car.system.ki.value, car.system.capacity.spent]], [60, true, [20, 50], [90, 40]]);
  globalThis.fromUuidSync = kept;
  globalThis.game.actors = actors;
  check("a Shifting Buddy that is a Weapon now: hit as that Weapon, no Buddy to aim at", /fromBuddy === buddy\.id/.test(source(GEAR, "targetableBuddies")) && (G.targetableBuddies([], getTrait).length === 0), true);
}

// --- Two halving the same thing; what an effect has you spend; Priority ----------------------------------------------------------
{
  const amount = new Function(`${source(CHAT, "collisionHalved")}\n${source(CHAT, "collisionAmount")}\nreturn collisionAmount;`)();
  const hit = (halvings, shell = false) => amount({ system: { effects: { slots: { ...(halvings ? { "collision.halved": { add: halvings } } : {}), ...(shell ? { "shell.collision": true } : {}) } }, naturalArmor: { active: true } } }, 41);
  check("Collision Damage: whole, halved, a quarter by two, an eighth with the Shell", [hit(0), hit(1), hit(2), hit(1, true), hit(2, true)], [41, 20, 10, 10, 5]);
  const { compile } = await import(modUrl("effects/registry.mjs")).then(async R => R.compile ? R : import(modUrl("effects/parser.mjs")));
  const { resolvePath } = await import(modUrl("effects/amounts.mjs"));
  const by = add => resolvePath("halved.draining", { data: { effects: { slots: add ? { "draining.half": { add } } : {} } } });
  check("the Draining Aspect: its Ki whole, by High Power or Dead a half, by both a quarter - and its script compiling", [by(0), by(1), by(2),
    typeof compile === "function" ? compile(getTrait("aspect-draining").script.replaceAll("$level", "1").replaceAll("$topReq", "2")).errors.length : 0], [1, 2, 4, 0]);
  check("each of the effects one of them", ["rubbery-body", "damage-inhibitor", "tough-warrior"].map(id => getTrait(id).script.includes("collision.halved += 1;")), [true, true, true]);

  const M = await import(modUrl("maneuvers.mjs"));
  const raised = { items: [], getFlag: () => undefined, system: { tierOfPower: 4, baseTierOfPower: 2, kiCostTier: 2, conditions: {}, resources: {}, effects: { slots: { "attack.kiCost": { add: -20, multiply: 0.5, parts: [] } } } } };
  const blow = { id: "probe", attacking: true, kiCost: 4, tags: [] };
  const declared = more => M.maneuverKiCost(blow, { profile: "simple", foundation: "physical", ...more }, raised);
  check("Ki Points an effect has you spend: paid whole on top - lowered by nothing, taken in by no Minimum, and with the Cost not paid", [declared({ kiSpent: 6 }) - declared({}), declared({ kiSpent: 6, lastResort: true })], [6, 6]);
  check("Like the Dead's 4(T) at the Tier of Power as it is; so Power of Movement (2)'s 2(T)", [CHAT.includes("offer.like.kiPerTier * Math.max(1, Number(target.system.tierOfPower) || 1);"),
    read("module", "maneuvers.mjs").includes("const ki = 2 * Math.max(1, Number(actor.system.tierOfPower) || 1);")], [true, true]);

  const { joinSlots, PRIORITY } = await import(modUrl("effects/interpreter.mjs"));
  const least = (min, priority) => ({ parts: [{ op: "min", value: min, priority }], add: 0, multiply: 1, set: null, min, max: null, clamp: null });
  check("Priority: the rulebook's ladder; of two minimums the higher one's, whichever comes first and whichever is more", [Object.entries(PRIORITY).sort((a, b) => a[1] - b[1]).map(([key]) => key),
    joinSlots({ a: least(3, PRIORITY.unique) }, { a: least(9, PRIORITY.state) }).a.min, joinSlots({ a: least(9, PRIORITY.state) }, { a: least(3, PRIORITY.unique) }).a.min],
    [["base", "aspect", "state", "coreTransformation", "transformation", "racial", "talent", "condition", "unique", "custom"], 3, 3]);
}

// --- Exhausting into another ------------------------------------------------------------------------------------------------------
{
  const text = read("module", "transformations.mjs");
  check("Exhausting, into another that is no exception: back to the Normal State once entered, one with the Natural Aspect staying", [text.includes("else if (into) EXHAUSTED_INTO.add(actor.uuid);"),
    CHAT.includes("await T.returnToNormal(actor);"), CHAT.indexOf("T.exhaustedEntering(actor);\n    if (item) await T.enterTransformation") > 0,
    /aspect\.id === "natural"/.test(source(text, "returnToNormal"))], [true, true, true, true]);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
