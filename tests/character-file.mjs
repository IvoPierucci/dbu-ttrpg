/**
 * A character saved to a .json file and brought back (Settings' Export / Import, the owner's, 2026-12-22): on Foundry's own Actor document,
 * the character's real data model and Items - the whole of it carried, over another or as a new one, nothing of the one replaced left behind.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const appUrl = p => pathToFileURL(path.join(APP, p)).href;
const modUrl = p => pathToFileURL(path.join(ROOT, "module", p)).href;
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

// Foundry's shared code - its real documents, fields and operators.
globalThis.CONST = {};
globalThis.foundry = {};
await import(appUrl("common/primitives/_module.mjs"));
globalThis.CONST = { ...await import(appUrl("common/constants.mjs")) };
const F = globalThis.foundry;
F.CONST = globalThis.CONST;
F.utils = { ...await import(appUrl("common/utils/_module.mjs")) };
F.data = { ...await import(appUrl("common/data/_module.mjs")) };
F.abstract = { ...await import(appUrl("common/abstract/_module.mjs")) };
F.documents = { ...await import(appUrl("common/documents/_module.mjs")) };
F.packages = { ...await import(appUrl("common/packages/_module.mjs")) };
F.applications = { api: { HandlebarsApplicationMixin: c => c, ApplicationV2: class {}, DialogV2: class {} }, sheets: {} };
const said = [];
globalThis.ui = { notifications: { info: text => said.push(text), warn: text => said.push(text), error: text => said.push(text) } };
globalThis.Hooks = { on() {}, once() {}, call: () => true, callAll() {}, onError() {} };
globalThis.logger = console;
globalThis.Handlebars = createRequire(path.join(APP, "package.json"))("handlebars");

const TRAITS = path.join(ROOT, "traits");
F.utils.fetchJsonWithTimeout = async url => String(url).includes("/races/")
  ? JSON.parse(read("races", String(url).split("/races/")[1])) : JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  return fs.existsSync(file) ? { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") } : { ok: false, status: 404 };
};

const actors = [];
actors.get = id => actors.find(each => each.id === id);
const own = JSON.parse(read("system.json"));
const types = own.documentTypes;
globalThis.game = { system: { id: "dbu-ttrpg", version: own.version, documentTypes: types }, modules: new Map(), world: { id: "here" }, version: "14.360", release: { version: "14.360", generation: 14 }, settings: { get: (scope, key) => (key === "prototypeTokenOverrides") ? { base: {}, character: {}, minion: {}, adversary: {}, fusion: {} } : false }, combat: null,
  user: { id: "uuuuuuuuuuuuuuuu", isGM: true, can: () => true }, users: [], actors, model: Object.fromEntries(Object.entries(types).map(([name, kinds]) =>
    [name, Object.fromEntries(Object.keys(kinds).map(key => [key, {}]))])) };
const model = async file => (await import(modUrl(`data/${file}.mjs`))).default;
const character = await model("actor-character");

// A default that is a list or an object is a function making a new one: given as it is, everybody who lacks the field has the same one, and Foundry
// writes into it - a Power Up's clock was on every character who had never had one (found in the simulator, 2026-12-22).
{
  const shared = [];
  const seen = new Set();
  const walk = (field, at) => {
    if (!field || seen.has(field)) return;
    seen.add(field);
    if (field.initial && (typeof field.initial === "object")) shared.push(at);
    for (const [name, inner] of Object.entries(field.fields ?? {})) walk(inner, `${at}.${name}`);
    if (field.element) walk(field.element, `${at}[]`);
  };
  const files = fs.readdirSync(path.join(ROOT, "module", "data")).filter(file => file.endsWith(".mjs")).map(file => file.slice(0, -4));
  let models = 0;
  for (const file of files) {
    const each = await model(file);
    if (typeof each?.defineSchema !== "function") continue;
    models++;
    for (const [name, field] of Object.entries(each.defineSchema())) walk(field, `${file}.${name}`);
  }
  check("no list or object given as a default is shared between characters or Items", [shared, models], [[], files.length]);
}

/**
 * The Actor as a client has it. What it writes makes the whole trip, by Foundry's own functions in the order its client and server backends
 * call them: read by the client, sent as JSON, taken by the server's copy, and its answer, as JSON again, by the client's.
 */
const wire = value => JSON.parse(JSON.stringify(value));
const updates = [], created = [];
const database = { getFlagScopes: () => ["core", "world", "dbu-ttrpg"] };
class TestItem extends F.documents.BaseItem {
  static get database() { return database; }
  get actor() { return this.parent; }
}
class TestActor extends F.documents.BaseActor {
  static get database() { return database; }
  static get implementation() { return this; }
  static async fromImport(source) { return this.fromSource(source, { strict: true }); }
  static async create(data, options) {
    created.push(options);
    const actor = new this({ ...data, _id: F.utils.randomID() });
    actors.push(actor);
    return actor;
  }
  get isToken() { return false; }
  async update(changes, options = {}) {
    updates.push(options);
    const recursive = options.recursive;
    const state = document => ({ creation: false, model: document, source: document._source });
    const asked = TestActor.cleanData(changes, { migrate: true, partial: true }, state(this));
    const sent = wire(this.updateSource(asked, { clean: true, dryRun: true, fallback: false, recursive }));
    const server = new TestActor(this.toObject());
    const answer = wire(server.updateSource(TestActor.cleanData(sent, { copy: false, migrate: false, partial: true }, state(server)), { clean: false, recursive }));
    this.updateSource(TestActor.cleanData(answer, { copy: false, migrate: false, partial: true }, state(this)), { clean: { copy: false, migrate: false }, recursive });
    this.reset();
    if (JSON.stringify(comparable(server)) !== JSON.stringify(comparable(this))) throw new Error("The server's copy and the client's differ.");
    return this;
  }
  async createEmbeddedDocuments(kind, data) {
    const items = data.map(each => ({ _id: F.utils.randomID(), ...each }));
    this.updateSource({ items });
    this.reset();
    return items.map(each => this.items.get(each._id));
  }
  async updateEmbeddedDocuments(kind, data) {
    this.updateSource({ items: data });
    this.reset();
  }
}
globalThis.Actor = TestActor;
globalThis.Item = TestItem;
globalThis.CONFIG = { Token: { movement: { actions: {} } }, Canvas: {}, Actor: { documentClass: TestActor, dataModels: { character, minion: character, adversary: character, fusion: character } },
  Item: { documentClass: TestItem, dataModels: { talent: await model("item-talent"), racial: await model("item-racial"), maneuver: await model("item-maneuver"),
    gear: await model("item-gear"), transformation: await model("item-transformation") } } };
actors.fromCompendium = document => {
  const { ownership, ...data } = document.toObject();
  return { ...data, ownership: { default: 0, uuuuuuuuuuuuuuuu: 3 } };
};

const { loadTraits, getTrait } = await import(modUrl("effects/traits.mjs"));
await loadTraits();
await (await import(modUrl("races.mjs"))).loadRaces();
await (await import(modUrl("maneuvers.mjs"))).loadManeuvers();
const CF = await import(modUrl("character-file.mjs"));

const id = letter => letter.repeat(16);
const racial = (at, source, extra = {}) => ({ _id: id(at), name: getTrait(source).name, type: "racial",
  flags: { "dbu-ttrpg": { sourceId: source, ...extra } }, system: { script: getTrait(source).script, chosen: extra.chosen ?? [] } });
const { coreManeuverItems } = await import(modUrl("use-maneuver.mjs"));
const goneOnPurpose = coreManeuverItems({})[0].system.maneuverId;
const goku = new TestActor({ _id: id("g"), name: "Goku", type: "character", folder: null, ownership: { default: 0, ssssssssssssssss: 3 }, img: "worlds/there/goku.webp",
  system: { race: "saiyan", powerLevel: 12, life: { value: 33 }, ki: { value: 21 }, allies: [id("m"), id("z")], alliesHidden: [id("z")], minions: [id("m")],
    resources: { battlebornstrike: { stacks: 2, max: 3 } }, states: { superior: 1 }, conditions: { prone: 1 } },
  flags: { "dbu-ttrpg": { raceTraitsSet: "saiyan", automatic: [`${id("a")}#1`], coreGranted: [goneOnPurpose] } },
  items: [racial("a", "saiyan-heritage", { chosen: [{ key: "option", value: "tailed", label: "Tailed" }] }),
    { _id: id("t"), name: "Oozaru", type: "transformation", flags: { "dbu-ttrpg": { grantedBy: id("a"), grantedByOption: "tailed" } }, system: { transformationId: "oozaru", mastery: 1 } },
    racial("o", "oozaru-furious-beast"), { _id: id("p"), name: "Gi", type: "gear", system: {} }] });
goku.updateSource({ items: [{ _id: id("o"), system: { transformation: id("t") } }] });
const file = JSON.stringify({ ...goku.toObject(), _stats: { coreVersion: "14.360", systemId: "dbu-ttrpg",
  exportSource: { systemId: "dbu-ttrpg", systemVersion: own.version, worldId: "there" } } }, null, 2);

/** An Actor's data but what is its own world's: which it is, whose, where, and its ties. Keys in order, its Items by id. */
function comparable(actor) {
  const { _id, _stats, ownership, folder, sort, items, system: { allies, alliesHidden, minions, ...system }, ...rest } = actor.toObject();
  const ordered = value => Array.isArray(value) ? value.map(ordered) : (value && (typeof value === "object"))
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
  return ordered({ ...rest, system, items: items.map(({ _stats: stats, ownership: owned, ...item }) => item).sort((a, b) => a._id.localeCompare(b._id)) });
}

// --- Reading a file ---------------------------------------------------------------------------------------------------------------
{
  const read = CF.readCharacterFile(file);
  check("a character's file read; what it says of it", [Boolean(read.data), CF.fileSummary(read.data, { version: own.version, raceName: () => "Saiyan" })],
    [true, { name: "Goku", type: "Character", saved: own.version, items: 4, line: "Character · Saiyan · Power Level 12 · 4 Items", newer: false }]);
  const refused = value => CF.readCharacterFile((typeof value === "string") ? value : JSON.stringify(value)).refused ?? "";
  check("refused, saying why: not a .json, no character in it, a Talent, a vehicle, another system's",
    [refused("hola"), refused([]), refused({ name: "x", type: "talent", system: {} }), refused({ name: "x", type: "vehicle", system: {} }),
     refused({ name: "x", type: "character", system: {}, _stats: { systemId: "dnd5e" } })].map(text => text.split(":")[0]),
    ["That file is not a .json file, or it is damaged.", "That .json file holds no character.", "That file holds something else (talent), not a character.",
     "That file holds something else (vehicle), not a character.", "That file is from another game system (dnd5e)."]);
  check("one saved with a newer version said so; one with none taken", [CF.fileSummary({ name: "x", type: "character", _stats: { systemVersion: "0.10.0" } }, { version: "0.9.9" }).newer,
    CF.fileSummary({ name: "x", type: "character", _stats: { systemVersion: "0.9.9" } }, { version: "0.10.0" }).newer,
    CF.fileSummary({ name: "x", type: "character" }, { version: "0.10.0" }).saved], [true, false, ""]);
  check("in a character's place: the same kind alone, never a token's copy", [CF.overRefusal({ type: "character" }, { type: "character" }),
    CF.overRefusal({ type: "adversary" }, { type: "character" }), Boolean(CF.overRefusal({ type: "character", isToken: true }, { type: "character" }))],
    ["", "This sheet is an Adversary and the file a Character: it can only come in as a new one.", true]);
}

const minion = new TestActor({ _id: id("m"), name: "Saibaman", type: "minion", system: {} });
actors.push(minion);

// --- Over another -----------------------------------------------------------------------------------------------------------------
const old = new TestActor({ _id: id("v"), name: "Yamcha", type: "character", ownership: { default: 1, kkkkkkkkkkkkkkkk: 3 }, sort: 500,
  system: { race: "earthling", powerLevel: 3, resources: { power: { stacks: 4 }, battlebornstrike: { stacks: 1 } }, states: { raging: 2 } },
  flags: { "dbu-ttrpg": { raceTraitsSet: "earthling", defeatSettled: true, timed: [{ key: "x" }] }, other: { kept: 1 } },
  items: [{ _id: id("w"), name: "Wolf Fang Fist", type: "maneuver", system: {} }, { _id: id("a"), name: "The same id", type: "talent", system: {} }] });
actors.push(old);
{
  await CF.importOver(old, JSON.parse(file));
  check("over another: all of it the file's - Items by their ids, States, Resources, flags - and nothing of the one there before", comparable(old), comparable(goku));
  check("but which Actor it is, whose, and its place in the list", [old.id, old.ownership, old.sort], [id("v"), { default: 1, kkkkkkkkkkkkkkkk: 3 }, 500]);
  check("what one Item gave another still named", [old.items.get(id("t")).flags["dbu-ttrpg"].grantedBy, old.items.get(id("o")).system.transformation], [id("a"), id("t")]);
  check("its ties: those of this world alone", [old.system.allies, old.system.alliesHidden, old.system.minions], [[id("m")], [], [id("m")]]);
  check("written once, whole, told apart from play: no pre-hooks, no race changed, no Avatar or Fusion of Ki answered",
    [updates.length, updates[0]], [1, { diff: false, recursive: false, noHook: true, dbuRaceReset: true, dbuMirror: true, dbuKiLink: true }]);
}

{
  const shut = { items: new Map(), update: async () => undefined };
  check("refused by Foundry: nothing said done", await CF.importOver(shut, JSON.parse(file)), null);
}

// The commonest: over the very same character, saved before - its Items there by the same ids. What it has gained since goes, all of it.
{
  const now = new TestActor(goku.toObject());
  actors.push(now);
  now.updateSource({ name: "Goku, later", system: { powerLevel: 15, resources: { kaioken: { stacks: 2 } } }, flags: { "dbu-ttrpg": { newer: 1 } },
    items: [{ _id: id("a"), name: "Changed", flags: { "dbu-ttrpg": { newer: 1 }, other: { x: 1 } }, system: { chosen: [], text: "changed" } },
      { _id: id("t"), system: { mastery: 9, choices: [{ key: "choice:x", value: "y" }] } }, { _id: id("n"), name: "Gained since", type: "gear", system: {} }] });
  await CF.importOver(now, JSON.parse(file));
  check("over the same character: back as it was saved, nothing gained since left on it or on its Items", comparable(now), comparable(goku));
}

// --- As a new one -----------------------------------------------------------------------------------------------------------------
{
  const made = await CF.importNew(JSON.parse(file), null);
  check("as a new one: the same, another Actor, its owner whoever brought it in - and no Minion, who has its Master already",
    [JSON.stringify(comparable(made)) === JSON.stringify(comparable(goku)), made.id !== goku.id, made.ownership, made.system.minions, made.system.allies],
    [true, true, { default: 0, uuuuuuuuuuuuuuuu: 3 }, [], [id("m")]]);
  check("made as it is, not as from nothing: its Life and Ki, its Items' ids", [created, made.system.life.value, made.system.ki.value, made.items.has(id("a"))],
    [[{ noHook: true, keepEmbeddedIds: true }], 33, 21, true]);
  check("a Minion's Master of another world let go; one of this world's kept", [CF.tiesKept({ master: id("q") }, key => key === id("v")).master,
    CF.tiesKept({ master: id("v") }, key => key === id("v")).master], ["", id("v")]);
}

// --- Saved with an older version --------------------------------------------------------------------------------------------------
{
  const older = JSON.parse(file);
  older._stats.exportSource.systemVersion = "0.1.0";
  older.items[0].system.script = "[passive]\nstrike += 1;";
  const fortitude = getTrait("fortitude");
  older.items.push({ _id: id("f"), name: fortitude.name, type: "talent", flags: { "dbu-ttrpg": { sourceId: "fortitude", fromTrait: "x" } }, system: { script: "[passive]\nstrike += 1;", chosen: [] } });
  const made = await CF.importNew(older, null);
  const names = made.items.filter(item => item.type === "maneuver").map(item => item.system.maneuverId);
  check("one saved with an older version: its Traits' effects as their files are now, their choices kept, and the Core Maneuvers it lacked - not one taken off on purpose",
    [made.items.get(id("a")).system.script.includes(getTrait("saiyan-heritage").script.trim().slice(0, 60)), made.items.get(id("a")).system.chosen.map(entry => entry.value),
     names.length > 10, names.includes(goneOnPurpose), made.items.get(id("f")).system.script === "[passive]\nstrike += 1;"], [true, ["tailed"], true, false, false]);
  // Its files out of reach: in, and what is left to do said.
  const reach = TestActor.prototype.updateEmbeddedDocuments;
  TestActor.prototype.updateEmbeddedDocuments = async () => { throw new Error("no"); };
  const complain = console.error;
  console.error = () => {};
  const still = await CF.importNew(older, null);
  TestActor.prototype.updateEmbeddedDocuments = reach;
  console.error = complain;
  check("one that could not be brought up to its files: in all the same, and said", [still?.name, said.at(-1).includes("is in, but")], ["Goku", true]);
}

// --- Fission (the owner's, 2026-12-22): two copies, each with its Trait; and the Traits themselves ------------------------------------------
{
  const { reactiveFor } = await import(modUrl("effects/registry.mjs")), { applySlot } = await import(modUrl("effects/interpreter.mjs"));
  const FI = await import(modUrl("fission.mjs")), RACIAL = await import(modUrl("racial.mjs"));
  const before = JSON.stringify(goku.toObject());
  goku.updateSource({ system: { minions: [id("m")] }, items: [racial("x", "paragon")] });
  const whole = goku.toObject();
  const made = await FI.splitCharacter(goku);
  const sources = actor => Array.from(actor.items).map(item => item.flags["dbu-ttrpg"]?.sourceId).filter(Boolean);
  check("two made, (Good) and (Evil) after the name (the owner's), their tokens too; Pure Good and Pure Evil", made.map(each => [each.name, each.prototypeToken.name, each.prototypeToken.actorLink, each.type, each.system.alignment]),
    [["Goku (Good)", "Goku (Good)", true, "character", 2], ["Goku (Evil)", "Goku (Evil)", true, "character", -2]]);
  check("Paragon the good one's, Renegade the evil one's - one Fission Trait each, whatever the one split had", made.map(each => sources(each).filter(key => ["paragon", "renegade"].includes(key))),
    [["paragon"], ["renegade"]]);
  const rest = actor => {
    const { name, prototypeToken, system: { alignment, ...system }, items, ...other } = comparable(actor);
    return JSON.stringify({ ...other, system, items: items.filter(item => !["paragon", "renegade"].includes(item.flags["dbu-ttrpg"]?.sourceId)) });
  };
  check("all the rest the same - Items by their ids, choices, Life and Ki - with no Minion, who has its Master; its owners theirs",
    [made.map(each => rest(each) === rest(goku)), made.map(each => each.system.minions), made.map(each => each.ownership)],
    [[true, true], [[], []], [goku.ownership, goku.ownership]]);
  check("the one split as it was", JSON.stringify(goku.toObject()), JSON.stringify(whole));
  game.user.can = () => false;
  const count = actors.length;
  check("made by nobody who may not make Actors; a Fusion does not split", [await FI.splitCharacter(goku), actors.length - count, FI.maySplit({ type: "fusion" }), FI.maySplit({ type: "adversary" })],
    [null, 0, false, true]);
  game.user.can = () => true;
  check("anybody's to pick from the Other Traits, a group of their own", [RACIAL.otherTraitsInOrder().filter(trait => trait.owner === "fission").map(trait => [trait.name, RACIAL.otherTraitUnfit(trait, ["saiyan"])]),
    RACIAL.otherGroupName("fission")], [[["Paragon", ""], ["Renegade", ""]], "Fission"]);

  // Their numbers, on the character itself: a base Tier of Power of 3, and of 1.
  // Worked out as Foundry does it, now and at each change.
  const worked = actor => {
    const plain = actor.reset.bind(actor), work = () => { actor.system.prepareBaseData?.(); actor.system.prepareDerivedData(); };
    actor.reset = () => { plain(); work(); };
    work();
    return actor;
  };
  const at = (powerLevel, trait) => worked(new TestActor({ _id: F.utils.randomID(), name: trait || "Plain", type: "character", system: { race: "saiyan", powerLevel },
    items: trait ? [racial("x", trait)] : [] }));
  const numbers = actor => { const s = actor.system; return [s.tierOfPower, s.baseTierOfPower, s.soakValue, s.combat.strike, s.combat.wound.physical]; };
  const parts = (actor, slot) => (actor.system.effects.slots[slot]?.parts ?? []).filter(part => ["Paragon", "Renegade"].includes(part.source)).map(part => part.value);
  const [plain, good, evil, plainLow, goodLow, evilLow] = [[12, ""], [12, "paragon"], [12, "renegade"], [1, ""], [1, "paragon"], [1, "renegade"]].map(each => at(...each));
  check("(1) a Tier of Power 1 lower; (2) 2(bT) of Soak Value, or of Wound Rolls - the base Tier's", [numbers(plain).slice(0, 2), numbers(good).slice(0, 2), numbers(evil).slice(0, 2), parts(good, "soakValue"),
    parts(evil, "wound"), parts(good, "wound"), parts(evil, "soakValue"), parts(good, "combatRolls")], [[3, 3], [2, 3], [2, 3], [6], [6], [], [], []]);
  check("(1) of a base Tier of 1: Combat Rolls 2 lower instead", [plainLow, goodLow, evilLow].map(each => [each.system.tierOfPower, parts(each, "strike"), parts(each, "dodge"), parts(each, "tierOfPower")]),
    [[1, [], [], []], [1, [-2], [-2], []], [1, [-2], [-2], []]]);

  // (3), on the attack's card.
  globalThis.canvas = { tokens: { placeables: [] }, grid: { size: 100 } };
  globalThis.fromUuidSync = uuid => actors.find(each => each.uuid === uuid) ?? null;
  const CHAT = await import(modUrl("chat.mjs"));
  const friend = at(12, ""), foe = at(12, "");
  friend.updateSource({ name: "Friend", system: { allies: [good.id, evil.id] } });
  actors.push(good, evil, friend, foe);
  const attackOf = (attacker, target, own = {}) => ({ attackerUuid: attacker.uuid, targets: [{ uuid: target.uuid, name: target.name }], targetUuid: target.uuid, targetName: target.name, foundation: "physical",
    profile: "simple", result: { wound: { total: 90 }, targets: [{ uuid: target.uuid, hit: true, damage: 50, workedDamage: 50, ...own }] } });
  const offers = (attack, ...holders) => CHAT.nearDamageOffers(attack, holders).map(each => [each.holder.name, each.target.name, each.raise]);
  check("Paragon (3): an Opponent's attack on them or an Ally - not on anybody else, nor an Ally's attack", [offers(attackOf(foe, good), good), offers(attackOf(foe, friend), good), offers(attackOf(friend, foe), good), offers(attackOf(good, foe), good)],
    [[["paragon", "paragon", false]], [["paragon", "Friend", false]], [], []]);
  check("Renegade (3): their attack or an Ally's, on an Opponent", [offers(attackOf(evil, foe), evil), offers(attackOf(friend, foe), evil), offers(attackOf(foe, evil), evil), offers(attackOf(foe, friend), evil)],
    [[["renegade", foe.name, true]], [["renegade", foe.name, true]], [], []]);
  check("only while there is Damage, worked out and not dealt; an Absolute Attack's miss is no Damage for its maker's effects, but is for an Ally's",
    [offers(attackOf(foe, good, { damage: 0 }), good), offers(attackOf(foe, good, { applied: true }), good), offers({ ...attackOf(foe, good), result: { targets: [] } }, good),
     offers(attackOf(evil, foe, { hit: false, absolute: true }), evil), offers(attackOf(friend, foe, { hit: false, absolute: true }), evil).length], [[], [], [], [], 1]);
  const again = await CHAT.damageAnswers(foe, attackOf(evil, foe), { total: 90 }, 50, { nearDamage: [{ value: 20 }, { value: -5 }] });
  const none = await CHAT.damageAnswers(foe, attackOf(evil, foe), { total: 90 }, 0, { nearDamage: [{ value: 20 }] });
  const halved = await CHAT.damageAnswers(foe, attackOf(evil, foe), { total: 90 }, 50, { nearDamage: [{ value: 20 }], undyingHalved: true });
  check("kept as the Wound is settled again: added before anything halves it, never to no Damage", [[again.damage, again.workedDamage], none.damage, halved.damage], [[65, 50], 0, 35]);

  // The Wound Roll is not the Damage (the owner's): a Guard halves the Wound Roll, then Soak and Damage Reduction, and what is left is the Damage -
  // which is what these change, whole.
  const guarded = attackOf(evil, foe, { defense: "guard", effectiveWound: 45, soak: 20, reduction: 5, damage: 20, workedDamage: 20 });
  const behind = await CHAT.damageAnswers(foe, guarded, { total: 90 }, 20, { ...guarded.result.targets[0], nearDamage: [{ value: 17 }] });
  check("a Guard's half is the Wound Roll's: what is added to the Damage is not halved with it", behind.damage, 37);

  // Pressed: half their Might, once a Round.
  const message = { id: "m1", attack: attackOf(foe, friend), getFlag: () => message.attack, setFlag: async (scope, key, value) => { message.attack = value; }, isOwner: true, isAuthor: true,
    update: async changes => { message.attack = F.utils.getProperty(F.utils.expandObject(changes), `flags.dbu-ttrpg.${Object.keys(F.utils.expandObject(changes).flags["dbu-ttrpg"])[0]}`); } };
  game.messages = { get: key => (key === message.id) ? message : null };
  await CHAT.takeNearDamage(message, CHAT.nearDamageOffers(message.attack, [good])[0]);
  const line = message.attack.result.targets[0], half = Math.floor(good.system.might / 2);
  check("pressed: the Damage half their Might lower, said by its name; not again this Round", [half > 0, line.damage, line.nearDamage, offers(attackOf(foe, friend), good)],
    [true, 50 - half, [{ name: "Paragon (paragon)", value: -half }], []]);
  // Pressed again on an older card, its use spent: nothing changed, and not left armed - it was offered no more that Encounter.
  message.attack = attackOf(foe, friend);
  const spent = reactiveFor(good).find(entry => entry.program.blocks[0].moment === "near-damage-cut");
  await CHAT.takeNearDamage(message, { holder: good, target: friend, entry: spent, moment: "near-damage-cut", raise: false });
  await good.update({ "system.talentUses.round": [] });
  check("pressed again with its use spent: said, nothing changed; the next Round offered as ever", [message.attack.result.targets[0].damage, good.system.armedTalents.length, /already/.test(said.at(-1)),
    offers(attackOf(foe, friend), good).length], [50, 0, true, 1]);

  // Split in the middle of a fight: the original's ties to others are its own.
  const tied = new TestActor({ _id: F.utils.randomID(), name: "Tied", type: "character", system: { race: "saiyan", grapple: { partner: foe.uuid, role: "grappler" }, states: { superior: 1, "fusion-of-ki": 1 } },
    flags: { "dbu-ttrpg": { possessedBy: { uuid: foe.uuid }, kiLink: "x", fusionOfKi: { max: 9 }, countedOn: { itemId: "x" }, automatic: ["a#1"] } } });
  const freed = FI.halfData(tied, FI.HALVES[0]);
  check("a copy holds nobody, is held by nobody, possessed by nobody, in no Fusion of Ki - its own choices and States kept", [freed.system.grapple, freed.system.states["fusion-of-ki"] ?? 0, freed.system.states.superior,
    Object.keys(freed.flags["dbu-ttrpg"])], [{ partner: "", role: "" }, 0, 1, ["automatic"]]);

  // What Take Damage's Before the Damage ticks the same way: it lowered nothing (found here) - Refined Control (7), 1/2 of the Surgency.
  const refined = worked(new TestActor({ _id: F.utils.randomID(), name: "Refined", type: "character", system: { race: "saiyan", powerLevel: 12 }, items: [racial("x", "master-of-ki-refined-control")] }));
  const cut = reactiveFor(refined).find(entry => entry.program.blocks[0].moment === "damage-cut");
  const fired = await CHAT.fireChosen(refined, "damage-cut", {}, [cut.blockId]);
  check("a Damage's cut ticked in Take Damage lowers it, and is spent", [applySlot(fired.slots, "damage.cut", 0), refined.system.talentUses.round.includes(cut.blockId), refined.system.armedTalents.length],
    [Math.floor(refined.system.surgency / 2), true, 0]);

  // --- Found going over the owner's characters' Transformations (2026-12-22) ---------------------------------------------------------------
  const RT = await import(modUrl("effects/moments-runtime.mjs")), ST = await import(modUrl("conditions.mjs")), REG = await import(modUrl("effects/registry.mjs"));
  const one = (system = {}, items = []) => { const actor = worked(new TestActor({ _id: F.utils.randomID(), name: "One", type: "character", system: { race: "saiyan", powerLevel: 12, ...system }, items })); actors.push(actor); return actor; };
  game.combat = { id: "c1", started: true, round: 2, turn: 0, turns: [], combatants: [] };
  // Asked and written on this client: its user the GM, and everybody's owner.
  game.users.activeGM = game.user;
  const owned = Object.getOwnPropertyDescriptor(TestActor.prototype, "isOwner");
  Object.defineProperty(TestActor.prototype, "isOwner", { configurable: true, get: () => true });
  // [on removed]: what is gone is among nobody's effects, and nothing of the kind ever answered.
  const surged = one(), over = one();
  await RT.fireMoment(surged, "on-removed", { state: "surging" }, { only: "state:surging", stacks: 1 });
  game.combat.started = false;
  await RT.fireMoment(over, "on-removed", { state: "surging" }, { only: "state:surging", stacks: 1 });
  game.combat.started = true;
  check("Surging left: Fatigued till the end of the next turn - not where the Encounter ended with it", [surged.system.conditions.fatigued ?? 0, surged.system.timed.length, over.system.conditions.fatigued ?? 0], [1, 1, 0]);
  // Two passes at once, the first ended before the second: nothing left counted as used.
  const twice = one({}, [racial("x", "master-of-ki-refined-control")]);
  const entry = { ...reactiveFor(twice).find(each => each.program.blocks[0].moment === "damage-cut"), armed: true, available: true };
  await Promise.all([1, 2].map(() => RT.runPassFor(twice, "damage-cut", [entry])));
  check("effects run at once leave none of theirs counted as running", REG.usesRunning.get(twice.uuid) ?? [], []);
  // Stacks spent take their clocks.
  const clock = edges => ({ kind: "resource", key: "power", edge: "end", edges, source: "power" });
  const powered = one({ resources: { power: { stacks: 3, max: 3 } }, timed: [clock(2), clock(1), clock(2)] });
  await CHAT.setResource(powered, "power", 1);
  check("Power spent: the soonest clocks with it, one a stack", [powered.system.resources.power.stacks, powered.system.timed.map(each => each.edges)], [1, [2]]);
  // A State put back to a level.
  const angry = one({ states: { raging: 3 }, timed: [{ kind: "state", key: "raging", edge: "end", edges: 2, levels: 1, source: "x" }, { kind: "state", key: "raging", edge: "encounter", edges: 1, levels: 1, source: "raging", transformation: "t" },
    { kind: "state", key: "raging", edge: "encounter", edges: 1, levels: 1, source: "Fury", transformation: "t" }] });
  await RT.runVerbNamed(angry, "setStateLevel", ["raging", 1]);
  check("back to a State's 1st level: its sum with it, and only the clock of what is left", [angry.system.states.raging, ST.stateSumOf(angry, "raging"), angry.system.timed.map(each => each.source)], [1, 1, ["raging"]]);
  // Determined for an attack: the State itself, once.
  const sure = one();
  await CHAT.determinedForAttack(sure);
  await CHAT.determinedForAttack(sure);
  check("Determined for the duration of an Attacking Maneuver: in the State, on the turn's clock at the latest", [sure.system.states.determined, sure.system.timed.length, sure.system.effects.slots["attack.autoHit"] !== undefined], [1, 1, true]);
  // In the Realm of Angels (2): "None" is no price.
  const divine = one({ conditions: { shaken: 1, fatigued: 1 }, divineKi: { value: 60, filled: "c1" } }, [racial("x", "autonomous-ultra-instinct-in-the-realm-of-angels")]);
  const shed = { ...reactiveFor(divine).find(each => each.program.blocks[0].moment === "start-of-turn"), armed: true, available: true };
  const picks = ["none", "shaken"], left = [];
  F.applications.api.DialogV2 = { wait: async () => picks.shift() };
  for (let n = 0; n < 2; n++) { await RT.runPassFor(divine, "start-of-turn", [shed]); left.push([divine.system.divineKi.value, divine.system.conditions.shaken ?? 0]); }
  check("Divine Ki paid by an effect: given back where nothing was chosen, spent where something was", left, [[60, 1], [60 - 3 * divine.system.baseTierOfPower, 0]]);
  // --- What was left to the table, built (the owner's, 2026-12-22) ---------------------------------------------------------------------------
  {
  const { evaluate: holds } = await import(modUrl("effects/conditions.mjs")), GU = await import(modUrl("guidance.mjs")), LI = await import(modUrl("light.mjs"));
  const blocksOf = (actor, moment) => reactiveFor(actor).filter(each => String(each.program.blocks[0].moment) === moment);
  const asks = (actor, entry, context = {}) => { const need = entry.program.blocks[0].requires;
    return !need || Boolean(holds(need, { data: actor.system, context, errors: [], use: { sourceId: entry.sourceId, block: entry.program.blocks[0].index } })); };
  globalThis.ChatMessage ??= { create: async () => null, getSpeaker: () => ({}) };
  // Explosive Fury (6): the turn begun without (1), back to Angry - not with it, nor under a Burst Limit's mark.
  const fury = (more = {}) => one({ states: { raging: 2 }, ...more }, [racial("x", "enraged-explosive-fury")]);
  const calm = fury(), again = fury(), held = fury({ conditions: { "burst-rage-mark": 1 } });
  const furyId = blocksOf(again, "turn-begun")[0].sourceId;
  await again.update({ "system.talentUses.round": [`${furyId}#2`] });
  for (const each of [calm, again, held]) await RT.fireMoment(each, "turn-begun", {}, { quiet: true });
  check("Explosive Fury (6): back to Angry where (1) was not used at the turn's start - used, or in a Burst Limit, not", [calm, again, held].map(each => each.system.states.raging), [1, 2, 2]);
  // Used for real: (1) armed as the turn starts, then the turn begun.
  const real = fury();
  await real.update({ "system.armedTalents": [blocksOf(real, "start-of-turn")[0].blockId] });
  await RT.fireMoment(real, "start-of-turn", {}, { quiet: true });
  const after1 = [real.system.states.raging, real.system.conditions["guard-down"] ?? 0, real.system.talentUses.round.length];
  await RT.fireMoment(real, "turn-begun", {}, { quiet: true });
  check("... (1) used as the turn starts: a level up, counted, and kept", [after1, real.system.states.raging], [[3, 1, 1], 3]);
  check("... owed while the turn's card has something to choose, and settled once", [(await CHAT.turnChosen(calm)).length, Boolean(calm.getFlag("dbu-ttrpg", "turnOwes")), await (async () => {
    await calm.update({ "system.states.raging": 2 }); await CHAT.turnSettled(calm); const once = calm.system.states.raging; await calm.update({ "system.states.raging": 2 }); await CHAT.turnSettled(calm); return [once, calm.system.states.raging]; })()], [0, true, [1, 2]]);
  // Frenzied Assault (2).
  const wins = level => { const slots = one({ states: { raging: level } }, [racial("x", "enraged-frenzied-assault")]).system.effects.slots; return ["cognitive", "morale", "corporeal"].map(save => slots[`clash.autoWin.${save}`] === true); };
  check("Frenzied Assault (2): Cognitive and Morale Clashes won from the 3rd Level of Raging", [wins(2), wins(3)], [[false, false, false], [true, true, false]]);
  // Directed Anger (4).
  const cross = one({}, [racial("x", "enraged-directed-anger")]), anger = blocksOf(cross, "counter-maneuver")[0];
  const kiThen = cross.system.ki.value;
  const paidFor = await RT.runPassFor(cross, "counter-maneuver", [{ ...anger, armed: true, available: true }], { maneuverId: "defend", defence: "crossCounter" });
  check("Directed Anger (4): a Cross Counter, not a Guard: 5(bT) Ki for Determined", [asks(cross, anger, { maneuverId: "defend", defence: "crossCounter" }), asks(cross, anger, { maneuverId: "defend", defence: "guard" }),
    kiThen - cross.system.ki.value, paidFor.slots["counter.determined"]], [true, false, 5 * cross.system.baseTierOfPower, true]);
  await CHAT.determinedForAttack(cross);
  await CHAT.determinedAttackEnds(cross);
  check("... out of the State as it is done", [cross.system.states.determined ?? 0, cross.system.timed.length], [0, 0]);
  // A declaration not made after all: Determined for it left with its clock - or the next would not enter it.
  const undone = one();
  const UMN = await import(modUrl("use-maneuver.mjs")), taken = UMN.declarationSnapshot(undone);
  await CHAT.determinedForAttack(undone);
  await UMN.undoDeclaration(undone, taken);
  const leftBehind = [undone.system.states.determined ?? 0, undone.system.timed.length];
  await CHAT.determinedForAttack(undone);
  check("an attack declared and not made: out of Determined, its clock gone, and the next one in it", [leftBehind, undone.system.states.determined, updates.some(each => each.dbuUndone) || undone.system.timed.length === 1], [[0, 0], 1, true]);
  // Sparking Limit Break (4), (5).
  const spark = one({ ki: { value: 10 } }, [racial("x", "full-force-super-saiyan-2-sparking-limit-break")]);
  const answers = ["gain", null];
  F.applications.api.DialogV2 = { wait: async options => answers.shift() ?? options.buttons[0].action };
  await ST.setCondition(spark, "fatigued", 1);
  const gainedIt = spark.system.conditions.fatigued ?? 0;
  await ST.setCondition(spark, "fatigued", 0);
  const kiHad = spark.system.ki.value;
  await ST.setCondition(spark, "fatigued", 1);
  const instead = [spark.system.conditions.fatigued ?? 0, spark.system.ki.value - kiHad];
  await ST.setCondition(spark, "fatigued", 1);
  check("Sparking Limit Break (4): Fatigued, or Ki Points 1/2 of the Surgency - once an Encounter, then nothing asked", [gainedIt, instead, spark.system.conditions.fatigued, answers.length],
    [1, [0, Math.floor(spark.system.surgency / 2)], 1, 0]);
  const first = blocksOf(spark, "start-of-turn")[0];
  const inOrder = (turn, before) => { game.combat.turns = [{ actor: before }, { actor: spark }]; game.combat.turn = turn; return asks(spark, first); };
  check("... (5) only while nobody else has taken their turn this Round - a Defeated one's is none", [inOrder(1, cross), inOrder(0, cross), inOrder(1, { uuid: "z", system: { defeated: true } })], [false, true, true]);
  game.combat.turns = [];
  game.combat.turn = 0;
  // Power to the Limit (2).
  const limit = one({ resources: { power: { stacks: 2, max: 3 } } }, [racial("x", "full-power-evolved-power-to-the-limit")]), more = blocksOf(limit, "power")[0];
  const open = [asks(limit, more)];
  await limit.setFlag("dbu-ttrpg", "lastRoundUses", { combat: "c1", round: 1, ids: [more.blockId] });
  open.push(asks(limit, more));
  game.combat.round = 3;
  open.push(asks(limit, more));
  game.combat.round = 2;
  check("Power to the Limit (2): not the Round after it was used", open, [true, false, true]);
  // Desperate Hero (4).
  const cutOf = (value, damage, minion) => character.overDeepestThreshold(value, damage, 100, minion);
  check("Damage past what leaves them 1 below the lowest Threshold crossed", [cutOf(80, 20), cutOf(80, 45), cutOf(80, 60), cutOf(80, 200), cutOf(80, 31), cutOf(20, 5), cutOf(80, 70, true)], [0, 14, 4, 129, 0, 0, 14]);
  const hero = one({ states: { "desperate-hero": 1 } }), cutting = blocksOf(hero, "damage-cut")[0], full = hero.system.life.value;
  const lowered = await CHAT.fireChosen(hero, "damage-cut", { damage: full }, [cutting.blockId]);
  check("Desperate Hero (4): the Damage lowered by it, once an Encounter; not offered where it crosses none", [full - applySlot(lowered.slots, "damage.cut", 0), asks(hero, cutting, { damage: 1 }), hero.system.talentUses.encounter.includes(cutting.blockId)],
    [full - (Math.floor(hero.system.life.max * .1) - 1), false, true]);
  // Deep Red (7).
  const red = one(), enemy = one();
  enemy.updateSource({ name: "Foe" });
  game.combat.combatants = [{ actor: red }, { actor: enemy }];
  F.applications.api.DialogV2 = { wait: async options => options.buttons[0].action };
  const lifeMax = red.system.life.max;
  await red.update({ "system.life.value": lifeMax });
  check("Deep Red (7): knocked through by its cost, whose attack it is as if by, asked - once an Encounter, and not where nothing is crossed",
    [await CHAT.knockedAsOnce(red, lifeMax - 1), await CHAT.knockedAsOnce(red, Math.floor(lifeMax * .4)), await CHAT.knockedAsOnce(red, 1)], ["", enemy.uuid, ""]);
  game.combat.combatants = [];
  // Glowing, and the nearest: on a scene.
  const token = (actor, x) => { const made = { actor, document: { x: x * 100, y: 0, width: 1, height: 1, parent: { grid: { size: 100 } } } }; actor.getActiveTokens = () => [made]; return made; };
  const lamp = one(), near = one({ battlefield: { lightLevel: -2 } }), away = one({ battlefield: { lightLevel: -2 } });
  lamp.system.effects.slots["light.glowing"] = true;
  canvas.tokens.placeables = [token(lamp, 0), token(near, 1), token(away, 3)];
  check("Glowing: a Light Level higher for whoever is beside them, not further; never past Normal", [near, away].map(each => LI.lightLevelOf(each.system, getTrait)), [-1, -2]);
  check("the nearest Character, whatever their side", GU.nearestCharacters(lamp).map(each => each.uuid), [near.uuid]);
  canvas.tokens.placeables = [];
  }

  // Paid in Divine Ki, 2(T) lower - never under the attack's Minimum, nor into its wager (the owner's).
  const MAN = await import(modUrl("maneuvers.mjs"));
  const aura = one({ divineKi: { value: 200, filled: "c1" }, states: { "god-ki": 1 } }, [racial("x", "god-like-state-divine-aura")]);
  const T7 = aura.system.tierOfPower, attackPaid = async (profile, kiWager = 0) => {
    const maneuver = { id: "basic-attack", name: "Basic Attack", attacking: true, costPool: "dkp" }, declared = { profile, kiWager };
    const price = Math.max(1, MAN.profileListedKiCost(profile, aura)) + kiWager;
    const before = aura.system.divineKi.value;
    await MAN.spendManeuverCost(aura, { ...maneuver, kiFloor: MAN.attackKiFloor(maneuver, declared, aura) }, price);
    await aura.update({ "system.capacity.spent": 0 });
    return before - aura.system.divineKi.value;
  };
  const least = id => MAN.minimumAttackKiCost(id, aura), listed = id => MAN.profileListedKiCost(id, aura);
  check("Divine Aura (2): a Powered 2(T) lower; one that costs little at its Minimum; the wager paid whole", [
    [await attackPaid("powered"), await attackPaid("combination"), await attackPaid("combination", 5)],
    [listed("powered") - 2 * T7 >= least("powered"), listed("combination") - 2 * T7 < least("combination")]],
    [[listed("powered") - 2 * T7, least("combination"), least("combination") + 5], [true, true]]);
  delete game.users.activeGM;
  if (owned) Object.defineProperty(TestActor.prototype, "isOwner", owned);
  else delete TestActor.prototype.isOwner;
  game.combat = null;
}

// --- Divine Ki Points full from the start (the owner's, 2026-12-22): "siempre que lo activo, esta vacio" ------------------------------------
{
  const { divineKiTouched } = await import(modUrl("combat.mjs"));
  const work = actor => { actor.system.prepareBaseData?.(); actor.system.prepareDerivedData(); return actor; };
  const make = (divineKi, powerLevel = 10) => work(new TestActor({ _id: F.utils.randomID(), name: "x", type: "character", system: { race: "saiyan", powerLevel, ...(divineKi ? { divineKi } : {}) } }));
  const pool = actor => [actor.system.divineKi.value, actor.system.divineKi.max];
  const fresh = make(null), old = make({ value: 0 }), grown = make({ value: 79 }, 20), spent = make({ value: 5, filled: "outside" }), empty = make({ value: 0, filled: "c1" });
  check("full, never touched - a character from before too, and as its Maximum grows; what is spent stays spent, to nothing",
    [fresh, old, grown].map(actor => pool(actor)[0] === pool(actor)[1]).concat([fresh.system.divineKi.max > 0, pool(spent)[0], pool(empty)[0]]), [true, true, true, true, 5, 0]);
  const touched = (actor, system) => F.utils.getProperty(divineKiTouched(actor, { system }), "system.divineKi.filled");
  game.combat = { id: "c9" };
  check("spent in an Encounter, marked with it - so God Ki entered again there does not fill it", touched(fresh, { divineKi: { value: 10 } }), "c9");
  game.combat = null;
  check("the first of it spent marks it; the sheet's field sent as it stands does not, nor another change; a filling's own mark kept",
    [touched(fresh, { divineKi: { value: 10 } }), touched(fresh, { divineKi: { value: fresh.system.divineKi.value } }), touched(fresh, { powerLevel: 3 }),
     touched(fresh, { divineKi: { value: 10, filled: "c2" } }), touched(spent, { divineKi: { value: 1 } })], ["outside", undefined, undefined, "c2", undefined]);
}

// --- Life and Ki Points per Power Level (the owner's, 2026-12-22): what effects give, with what gave it --------------------------------------
{
  const { workingsTable } = await import(modUrl("breakdown.mjs"));
  const holder = (trait, more = {}) => {
    const actor = new TestActor({ _id: F.utils.randomID(), name: "x", type: "character", system: { race: "saiyan", powerLevel: 10, ...more },
      items: trait ? [{ _id: id("x"), name: getTrait(trait).name, type: "talent", flags: { "dbu-ttrpg": { sourceId: trait } }, system: { script: getTrait(trait).script } }] : [] });
    actor.system.prepareBaseData?.();
    actor.system.prepareDerivedData();
    return actor.system;
  };
  const plain = holder(""), tough = holder("fortitude");
  check("none, 0; Fortitude's 2 Life Points a Level, 20 of the Maximum at Power Level 10 - named on the hover",
    [[plain.lifePerLevel, plain.kiPerLevel], tough.lifePerLevel, tough.kiPerLevel, tough.life.max - plain.life.max, /Fortitude/.test(workingsTable(tough, "life.perLevel", { bare: true })),
     /Base/.test(workingsTable(tough, "life.perLevel", { bare: true }))],
    [[0, 0], 2, 0, 20, true, false]);
  const written = holder("", { transformationBonuses: { lifePerLevel: 1, kiPerLevel: 3 } });
  check("one written by hand before counts, and is said", [written.lifePerLevel, written.kiPerLevel, written.ki.max - plain.ki.max, /Written by hand/.test(workingsTable(written, "ki.perLevel"))], [1, 3, 30, true]);
}

// --- The sheet ----------------------------------------------------------------------------------------------------------------------
{
  const settings = globalThis.Handlebars.compile(read("templates", "parts", "actor-settings.hbs"));
  check("Settings' Fission: where it may split, for who may change the character", [[true, true], [true, false], [false, true]].map(([editable, maySplit]) =>
    settings({ tabs: { settings: { cssClass: "" } }, system: { debug: {} }, specialties: [], editable, maySplit }).includes('data-action="splitCharacter"')), [true, false, false]);
  const drawn = editable => settings({ tabs: { settings: { cssClass: "" } }, system: { debug: {} }, specialties: [], editable });
  check("Settings' two buttons, for who may change the character", [true, false].map(on => ["exportCharacter", "importCharacter"].map(action => drawn(on).includes(`data-action="${action}"`))),
    [[true, true], [false, false]]);
  const SHEET = read("module", "sheets", "actor-character-sheet.mjs");
  check("their actions, the race's own hook left out of it", ["exportCharacter: DBUCharacterSheet._onExportCharacter,", "importCharacter: DBUCharacterSheet._onImportCharacter,"]
    .map(text => SHEET.includes(text)).concat(read("module", "race-traits.mjs").includes("|| options?.dbuRaceReset ||"), read("module", "combat.mjs").includes("|| options.dbuMirror ||"),
      read("module", "fusion-of-ki.mjs").includes("if (options?.dbuKiLink) return;")), [true, true, true, true, true]);
  // The window: Replace and a new one; another kind of sheet, a new one alone; one who may not make Actors, Replace alone; Cancel changes nothing.
  const asked = [];
  F.applications.api.DialogV2 = { wait: async options => { asked.push(options); return null; } };
  const input = { listeners: {}, addEventListener(name, run) { this.listeners[name] = run; }, click() { this.files = [{}]; this.listeners.change(); } };
  globalThis.document = { createElement: () => input };
  F.utils.readTextFromFile = async () => file;
  const before = JSON.stringify(old.toObject());
  await CF.importCharacter(old);
  await CF.importCharacter(minion);
  game.user.can = () => false;
  await CF.importCharacter(old);
  await CF.importCharacter(minion);
  check("asked where it goes before anything changes", [asked.map(options => options.buttons.map(button => button.action)), asked[0].content.includes('name="copy" checked'),
    asked[1].content.includes('name="copy"'), JSON.stringify(old.toObject()) === before, said.at(-1).includes("ask the ARC")],
    [[["over", "new", "cancel"], ["new", "cancel"], ["over", "cancel"]], true, false, true, true]);
}

// --- Its window's buttons ---------------------------------------------------------------------------------------------------------
{
  game.user.can = () => true;
  const steps = [];
  let answer = null, copy = true;
  F.applications.api.DialogV2 = { wait: async options => {
    const button = options.buttons.find(each => each.action === answer);
    // As Foundry's own: what the button's callback gives, or its action where that is nothing.
    return button.callback(null, null, { element: { querySelector: () => ({ checked: copy }) } }) ?? button.action;
  } };
  TestActor.prototype.exportToJSON = function() { steps.push(`saved ${this.name}`); };
  Object.defineProperty(TestActor.prototype, "sheet", { configurable: true, get() { return { render: () => steps.push(`opened ${this.name}`) }; } });
  const press = async (action, saveFirst, text = file) => {
    answer = action;
    copy = saveFirst;
    F.utils.readTextFromFile = async () => text;
    const yamcha = new TestActor({ _id: F.utils.randomID(), name: "Yamcha", type: "character", system: { race: "earthling" } });
    Object.defineProperty(yamcha, "folder", { value: { id: id("d") } });
    actors.push(yamcha);
    steps.length = 0;
    const count = actors.length;
    const made = await CF.importCharacter(yamcha);
    return [yamcha.name, made?.name ?? null, actors.length - count, [...steps], made && (made !== yamcha) ? made.toObject().folder : null, said.at(-1)];
  };
  check("Replace, a copy saved first or not; as a new one, in its folder, opened; Cancel, nothing",
    [await press("over", true), await press("over", false), await press("new", true), (await press("cancel", true)).slice(0, 4)],
    [["Goku", "Goku", 0, ["saved Yamcha"], null, "Goku brought in from the file."], ["Goku", "Goku", 0, [], null, "Goku brought in from the file."],
     ["Yamcha", "Goku", 1, ["opened Goku"], id("d"), "Goku made from the file."], ["Yamcha", null, 0, []]]);
  check("a file saved with a byte order mark read; one of no use said, nothing asked", [(await press("over", false, `\uFEFF${file}`))[0], (await press("over", false, "{"))[5]],
    ["Goku", "That file is not a .json file, or it is damaged."]);
  // Refused by Foundry, or data it will not take: nothing said done.
  const kept = TestActor.prototype.update;
  TestActor.prototype.update = async () => undefined;
  const before = said.length;
  const shut = await press("over", false);
  TestActor.prototype.update = kept;
  const complain = console.error;
  console.error = () => {};
  const broken = await press("over", false, JSON.stringify({ ...JSON.parse(file), items: [{ _id: "short", name: "x", type: "talent", system: {} }] }));
  console.error = complain;
  check("refused, or an Item Foundry will not take: the character as it was, and no success told", [shut.slice(0, 2), said.length - before, broken.slice(0, 2), broken[5].startsWith("Goku could not be brought in")],
    [["Yamcha", null], 1, ["Yamcha", null], true]);
  // A name is text, never the page's.
  let shown = "";
  F.applications.api.DialogV2 = { wait: async options => { shown = options.content; return null; } };
  F.utils.readTextFromFile = async () => JSON.stringify({ ...JSON.parse(file), name: "<img src=x onerror=alert(1)>" });
  await CF.importCharacter(old);
  check("a name with markup in it shown as text", [shown.includes("<img"), shown.includes("&lt;img")], [false, true]);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
