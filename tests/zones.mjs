/**
 * Zones: the Squares of an Area of Effect kept on the map (module/zones.mjs) - who is in one, what it gives them, and how one is opened, run
 * out and taken off. Run against scenes made of plain objects: a Region is its flag and its parent here.
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const appUrl = p => pathToFileURL(path.join(APP, p)).href;
const modUrl = p => pathToFileURL(path.join(ROOT, "module", p)).href;
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");

globalThis.CONST = {};
globalThis.foundry = {};
await import(appUrl("common/primitives/_module.mjs"));
globalThis.foundry.utils = { ...await import(appUrl("common/utils/_module.mjs")) };
globalThis.foundry.data = { ...await import(appUrl("common/data/_module.mjs")) };
const { default: DataModel } = await import(appUrl("common/abstract/data.mjs"));
globalThis.foundry.abstract = { DataModel, TypeDataModel: DataModel };
globalThis.ui = { notifications: { warn: () => {}, error: () => {}, info: () => {} } };

const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () =>
  JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") };
};

const { loadTraits, getTrait, traitsOfKind } = await import(modUrl("effects/traits.mjs"));
await loadTraits();
const Z = await import(modUrl("zones.mjs"));
const { qualitiesOf } = await import(modUrl("environments.mjs"));
const { KINDS } = await import(modUrl("durations.mjs"));

let failures = 0;
function check(what, got, wanted) {
  const same = JSON.stringify(got) === JSON.stringify(wanted);
  if (!same) failures++;
  console.log(`${same ? "ok   " : "FAIL "} ${what}${same ? "" : `\n        expected ${JSON.stringify(wanted)}\n        got      ${JSON.stringify(got)}`}`);
}

// --- The Squares --------------------------------------------------------------------------------------------------------------------
check("a Sphere is a square of Squares: 3, 7, 9, 11 and 13 across, its Target Square among them",
  ["minor", "standard", "large", "huge", "destructive"].map(each => [Z.sphereSquares([10, 10], each).length, Z.sphereSquares([10, 10], each).map(String).includes("10,10")]),
  [[9, true], [49, true], [81, true], [121, true], [169, true]]);
check("a Magnitude larger, held at Destructive", [Z.magnitudeStep("standard", 1), Z.magnitudeStep("huge", 5), Z.magnitudeStep("standard", 0)], ["large", "destructive", "standard"]);

const token = (x, y, width = 1, height = width) => ({ x: x * 100, y: y * 100, width, height });
check("the Squares a token stands on - a pixel over a line is not the next one", [Z.tokenSquares(token(2, 3), 100), Z.tokenSquares(token(2, 3, 2), 100).length,
  Z.tokenSquares({ x: 200.5, y: 300, width: 1, height: 1 }, 100)], [[[3, 2]], 4, [[3, 2]]]);
check("centred on its middle Square", [Z.middleSquare(token(2, 3), 100), Z.middleSquare(token(0, 0, 3), 100), Z.tokenSquares(token(0, 0, 4), 100).map(String)
  .includes(String(Z.middleSquare(token(0, 0, 4), 100)))], [[3, 2], [1, 1], true]);
check("how far a Square is from one's nearest", [Z.squaresFrom(token(0, 0), [0, 6], 100), Z.squaresFrom(token(0, 0, 4), [5, 6], 100), Z.squaresFrom(token(0, 0), [0, 0], 100)], [6, 3, 0]);

// --- What it gives --------------------------------------------------------------------------------------------------------------------
const zone = (quality, magnitude, at, extra = {}) => ({ quality, magnitude, at, squares: Z.sphereSquares([10, 10], magnitude), ...extra });
const alone = id => getTrait(id)?.appliedAlone === true;
const smoke = zone("obscured", "standard", 1);
const give = (zones, squares, who = {}) => Z.zoneQualities(zones, squares, { alone, ...who }).qualities;
check("in it, at its edge, out of it; ANY of a large one's Squares", [give([smoke], [[10, 10]]), give([smoke], [[13, 13]]), give([smoke], [[14, 13]]),
  give([smoke], [[14, 14], [13, 13]])], [["obscured"], ["obscured"], [], ["obscured"]]);
check("ranks of High Environment: Standard its own, Large and Huge 1 away, Destructive 2, Deep Space never from another",
  [["standard", 0, 1], ["large", 0, 1], ["large", 0, 2], ["huge", 1, 0], ["destructive", 0, 2], ["destructive", 0, 3], ["destructive", 3, 4], ["standard", 4, 4]]
    .map(([magnitude, own, rank]) => Z.zoneReachesRank({ magnitude, rank: own }, rank)), [false, true, false, true, true, false, false, true]);
check("whoever it spares is not touched by it, anyone else is", [give([zone("frozen", "standard", 1, { spares: ["A"] })], [[10, 10]], { uuid: "A" }),
  give([zone("frozen", "standard", 1, { spares: ["A"] })], [[10, 10]], { uuid: "B" })], [[], ["frozen"]]);
const glass = zone("glass", "minor", 2);
check("Glass takes off every other Quality there before it, not one put there after, and only on its own Squares",
  [Z.zoneQualities([smoke, glass], [[10, 10]], { alone }), give([smoke, glass, zone("aflame", "minor", 3)], [[10, 10]]), give([glass, smoke], [[12, 12]]),
    Z.zoneQualities([smoke, glass], [[10, 11], [10, 12]], { alone })],
  [{ qualities: ["glass"], alone: true }, ["glass", "aflame"], ["obscured"], { qualities: ["glass", "obscured"], alone: false }]);

// --- On a scene --------------------------------------------------------------------------------------------------------------------------
const scene = { id: "s", uuid: "Scene.s", grid: { size: 100, type: 1 }, tokens: [], regions: [] };
const character = (id, x, y, extra = {}) => {
  const actor = { id, uuid: `Actor.${id}`, name: id, system: { conditions: {}, battlefield: { qualities: [], ...extra } } };
  actor.system.parent = actor;
  const own = { ...token(x, y), actorLink: true, actorId: id, actor, parent: scene };
  scene.tokens.push(own);
  return { actor, own };
};
globalThis.CONST.GRID_TYPES = { SQUARE: 1 };
globalThis.CONST.REGION_VISIBILITY = { ALWAYS: 2 };
globalThis.game = { release: { generation: 14 }, scenes: Object.assign([scene], { active: scene }), combat: null };
scene.regions = [{ id: "r", uuid: "Scene.s.Region.r", parent: scene, flags: { "dbu-ttrpg": { zone: { ...smoke, owner: "Actor.a" } } } }];
const { actor: a, own: aToken } = character("a", 10, 10);
const { actor: b, own: bToken } = character("b", 20, 20, { qualities: ["aflame"] });
const now = actor => qualitiesOf(actor.system, null, getTrait);
const before = [now(a), now(b)];
bToken.x = 1300;
bToken.y = 1300;
const walkedIn = now(b);
aToken.x = 0;
check("the Quality is the Square's: had in it, gained walking in, lost walking out; the player's own ticks kept",
  [before, walkedIn, now(a)], [[["obscured"], ["aflame"]], ["aflame", "obscured"], []]);
check("who is in it, and the zones one stands in", [Z.actorsIn(scene, smoke.squares).map(each => each.id), Z.zonesAt(b).map(each => each.id), Z.zonesAt(a).length], [["b"], ["r"], 0]);
const open = (change, undo) => { change(); const found = Boolean(Z.zonesOpen(a)); undo(); return found; };
check("drawn only where it can be: not in Foundry v13, nor off a square grid, nor with no token - the marks there", [Boolean(Z.zonesOpen(a)),
  open(() => { game.release.generation = 13; }, () => { game.release.generation = 14; }), open(() => { scene.grid.type = 2; }, () => { scene.grid.type = 1; }),
  Boolean(Z.zonesOpen({ id: "x", uuid: "Actor.x" }))], [true, false, false, false]);

// --- Opened, run out, taken off ------------------------------------------------------------------------------------------------------------
const CHAT = read("module", "chat.mjs").replace(/\r\n/g, "\n"), DUR = read("module", "durations.mjs"), COM = read("module", "combat.mjs");
check("on the clock as a thing of its own, the Encounter's end taking off what is left, a player's through the GM where they may not",
  [KINDS.ZONE, DUR.includes('if (entry.kind === KINDS.ZONE) return (await import("./zones.mjs")).closeZone(entry.key);'), COM.includes("await encounterZonesEnd(combat.id);"),
    CHAT.includes('case "zone": return applyZone(request.zone);')], ["zone", true, true, true]);
const made = [];
scene.regions.get = id => scene.regions.find(region => region.id === id);
scene.createEmbeddedDocuments = async (type, data) => { made.push(...data); };
scene.deleteEmbeddedDocuments = async (type, ids) => { made.push(ids); };
game.scenes.get = () => scene;
check("asked for by somebody else, nothing but a zone is made or taken off", [await Z.applyZone({ op: "open", sceneId: "s", data: { _id: "n", behaviors: [1] } }),
  await Z.applyZone({ op: "close", sceneId: "s", id: "none" }), made.length, await Z.applyZone({ op: "open", sceneId: "s", data: { _id: "n", flags: { "dbu-ttrpg": { zone: smoke } } } }),
  await Z.applyZone({ op: "close", sceneId: "s", id: "r" }), made.length], [false, false, 0, true, true, 2]);

// --- Whose they are --------------------------------------------------------------------------------------------------------------------------
const boil = id => getTrait(`boiling-rage-${id}`).script;
check("Boiling Rage: a Magnitude more, Destructive as it is entered, its Instant in an Obscured Square alone",
  [boil("scalding-assault").includes("steamCloud.magnitude += 1;"), boil("vigorous-boil").includes('steamCloud("destructive");'),
    /if \(onSquare\("obscured"\)\) \{\s*allow maneuver\.simmering-temper-step;/.test(boil("simmering-temper")),
    getTrait("simmering-temper-step").stepsBetween], [true, true, true, "obscured"]);
check("the Smoke Bomb: a Destructive Sphere, thrown as far; its Square picked before anything is paid",
  [getTrait("smoke-bomb").areaMagnitude, getTrait("smoke-bomb").areaReach, (text => text.indexOf("await pickBurst(") < text.indexOf("await spendActions("))(
    read("module", "sheets", "actor-character-sheet.mjs").split("static async _onBurstGear(")[1])], ["destructive", "destructive", true]);
const colours = ["aflame", "bouncy", "dangerous", "desolated", "electrified", "frozen", "glass", "metallic", "obscured", "poisonous"].map(id => String(getTrait(id)?.zoneColor ?? ""));
check("every Quality has its colour", colours.every(each => /^[0-9a-f]{6}$/i.test(each)), true);

// --- What is seen over them (zone-effects.mjs) -----------------------------------------------------------------------------------------------
const FX = await import(modUrl("zone-effects.mjs"));
const effectOf = id => getTrait(id)?.zoneEffect ?? "";
check("smoke over the Obscured, and flames, frost, sparks and fumes; every effect a file names is one there is",
  [["obscured", "aflame", "frozen", "electrified", "poisonous"].map(effectOf), traitsOfKind("battlefield").map(each => each.zoneEffect).filter(Boolean).every(each => FX.EFFECTS[each])],
  [["smoke", "fire", "frost", "sparks", "fumes"], true]);
const cloud = magnitude => FX.effectLayers("smoke", Z.sphereSquares([10, 10], magnitude), 100)[0];
const inside = (layer, box) => (layer.area.x >= box.x * 100) && (layer.area.y >= box.y * 100) && (layer.area.width > 0)
  && (layer.area.x + layer.area.width <= (box.x + box.width) * 100) && (layer.area.y + layer.area.height <= (box.y + box.height) * 100);
check("it starts within its own Squares, one Square's too, and is no wider than they are", [inside(cloud("standard"), FX.boxOf(Z.sphereSquares([10, 10], "standard"))),
  Object.keys(FX.EFFECTS).every(effect => FX.effectLayers(effect, [[4, 7]], 100).every(layer => inside(layer, { x: 7, y: 4, width: 1, height: 1 })
    && (layer.scale[1] * layer.pixels <= 100)))], [true, true]);
check("more of it in a larger one, never past the most; then each puff is larger", [cloud("minor").count < cloud("standard").count, cloud("destructive").count,
  cloud("destructive").scale[1] > cloud("standard").scale[1]], [true, 240, true]);
check("half as much where Foundry runs on low performance, and no flicker in its photosensitive mode", [FX.effectLayers("smoke", Z.sphereSquares([10, 10], "standard"), 100,
  { share: 0.5 })[0].count * 2 === cloud("standard").count, FX.effectLayers("sparks", [[1, 1]], 100).length, FX.effectLayers("sparks", [[1, 1]], 100, { calm: true }).length], [true, 2, 1]);
check("a Quality with none has its colour alone", FX.effectLayers(effectOf("glass"), [[1, 1]], 100), []);

// --- Protective Bubbles (bubble.mjs): Barrier Life Points in place of Life Points, a Sphere that moves with its maker --------------------------------
{
  const B = await import(modUrl("bubble.mjs"));
  const was = { canvas: globalThis.canvas, game: globalThis.game };
  const scene = { id: "s", grid: { size: 100 } };
  const someone = (name, square, { blp = 0, made = null, tier = 2 } = {}) => {
    const actor = { name, uuid: `Actor.${name}`, isOwner: true, documentName: "Actor", items: [], flags: { bubble: made }, getFlag: (scope, key) => actor.flags[key],
      setFlag: async (scope, key, value) => { actor.flags[key] = value; }, system: { might: 7, tierOfPower: tier, resources: blp ? { protectivebubble: { stacks: blp, max: 35 } } : {} } };
    // A whole object put in place of the one there (conditions.mjs replaceObject), read out of Foundry's operator.
    actor.update = async changes => { if (changes["system.resources"]) actor.system.resources = { ...foundry.data.operators.ForcedReplacement.get(changes["system.resources"]) }; };
    const token = { document: { x: square * 100, y: 0, width: 1, height: 1, parent: scene }, actor };
    actor.getActiveTokens = () => [token];
    return { actor, token };
  };
  const maker = someone("Maker", 0, { blp: 30 }), beside = someone("Beside", 3), far = someone("Far", 9);
  globalThis.canvas = { grid: { size: 100 }, tokens: { placeables: [maker.token, beside.token, far.token] } };
  globalThis.game = { ...was.game, user: { isGM: true }, users: { activeGM: null } };
  try {
    const left = who => who.actor.system.resources.protectivebubble?.stacks ?? 0;
    const first = await B.bubbleTakes(maker.actor, 12, far.actor);
    check("Damage from outside it: the Bubble's Barrier Life Points in place of Life Points - whose, never how many",
      [first.left, left(maker), first.said], [0, 18, "Maker's Protective Bubble takes the Damage."]);
    const collision = await B.bubbleTakes(maker.actor, 5);
    check("Collision Damage too, nobody's doing", [collision.left, left(maker)], [0, 13]);
    const own = await B.bubbleTakes(maker.actor, 5, maker.actor);
    check("their own attack at themselves is from within it", [own.left, left(maker)], [5, 13]);
    const over = await B.bubbleTakes(maker.actor, 20, far.actor);
    check("over what is left: destroyed, the rest goes through - none after", [over.left, left(maker), over.said, (await B.bubbleTakes(maker.actor, 4, far.actor)).left],
      [7, 0, "Maker's Protective Bubble takes the Damage and is destroyed - the rest goes through.", 4]);

    // Their Squares alone, or a Sphere: Large, 4 Squares each way.
    maker.actor.system.resources = { protectivebubble: { stacks: 30 } };
    check("without Massive Bubble, nobody beside them is in it", [(await B.bubbleTakes(beside.actor, 9, far.actor)).left, left(maker)], [9, 30]);
    maker.actor.flags.bubble = { magnitude: "large" };
    check("a Large Sphere: one 3 Squares away is, one 9 away is not; an attacker within it goes past it",
      [(await B.bubbleTakes(beside.actor, 9, far.actor)).left, left(maker), (await B.bubbleTakes(far.actor, 9, null)).left, (await B.bubbleTakes(maker.actor, 9, beside.actor)).left, left(maker)],
      [0, 21, 9, 9, 21]);
    beside.token.document.x = 400;
    const edge = (await B.bubbleTakes(beside.actor, 9, far.actor)).left;
    beside.token.document.x = 500;
    check("its edge: 4 Squares away the last within it", [edge, left(maker), (await B.bubbleTakes(beside.actor, 9, far.actor)).left], [0, 12, 9]);
    beside.token.document.x = 300; maker.actor.system.resources = { protectivebubble: { stacks: 21 } };
    // Two over one: their own first, what is over to the next.
    beside.actor.system.resources = { protectivebubble: { stacks: 4 } };
    check("in two of them: their own first, then the other's", [(await B.bubbleTakes(beside.actor, 10, far.actor)).left, left(beside), left(maker)], [0, 0, 15]);

    // Airtight: Battle Environments and Environmental Qualities ignored by whoever is in it (gear.mjs groundIgnored).
    const { groundIgnored } = await import(modUrl("gear.mjs"));
    const ground = who => Object.values(groundIgnored([], getTrait, who.actor));
    const open = [ground(maker), ground(beside)];
    maker.actor.flags.bubble = { magnitude: "large", airtight: true };
    check("Airtight Bubble: everyone within it ignores the ground, nobody outside of it", [open, ground(maker), ground(beside), ground(far)],
      [[[false, false], [false, false]], [true, true], [true, true], [false, false]]);

    // Its zone round its maker's token as it moves, by the GM's client alone.
    const gm = {};
    globalThis.game = { ...was.game, user: gm, users: { activeGM: gm } };
    const moved = [];
    const region = zone => ({ flags: { "dbu-ttrpg": { zone } }, update: async changes => { moved.push(changes); } });
    const at = { x: 1000, y: 500, width: 1, height: 1, actor: maker.actor, parent: { grid: { size: 100 },
      regions: [region({ follows: "Actor.Maker", magnitude: "large" }), region({ owner: "Actor.Maker", quality: "obscured", magnitude: "large" })] } };
    await Z.zonesFollow(at);
    globalThis.game.user = {};
    await Z.zonesFollow(at);
    const squares = moved[0]?.["flags.dbu-ttrpg.zone.squares"] ?? [];
    check("a Sphere that follows a token: its Squares round it again - a zone left where it was opened, not; no other client's doing",
      [moved.length, squares.length, squares.map(String).includes("5,10"), squares.map(String).includes("9,14"), squares.map(String).includes("10,10"), moved[0]?.shapes?.[0]?.offsets?.length],
      [1, 81, true, true, false, 81]);
    check("no Quality comes of it", Z.zoneQualities([{ quality: "", magnitude: "large", squares: [[5, 10]] }], [[5, 10]]).qualities, []);
  } finally { globalThis.canvas = was.canvas; globalThis.game = was.game; }
}

console.log(failures ? `\n${failures} failing` : "\nall passing");
process.exit(failures ? 1 : 0);
