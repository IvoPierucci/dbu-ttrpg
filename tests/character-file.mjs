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
    this.updateSource({ items: data.map(each => ({ _id: F.utils.randomID(), ...each })) });
    this.reset();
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

// --- The sheet ----------------------------------------------------------------------------------------------------------------------
{
  const settings = globalThis.Handlebars.compile(read("templates", "parts", "actor-settings.hbs"));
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
