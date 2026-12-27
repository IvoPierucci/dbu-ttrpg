/**
 * The Evolved Stages of the site's Evolved Stages menu (the owner's, 2026-12-23): each on a Form it may go on, on Foundry's own documents and the
 * character's real data model - none of its effects failing, what it asks and gives as its page says, and the engine's pieces built for them.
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
  async update(changes) { await this.parent.updateEmbeddedDocuments("Item", [{ ...F.utils.expandObject(changes), _id: this.id }]); return this.parent.items.get(this.id); }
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

const { loadTraits, getTrait, allTraits: getTraits } = await import(modUrl("effects/traits.mjs"));
await loadTraits();
await (await import(modUrl("races.mjs"))).loadRaces();
await (await import(modUrl("maneuvers.mjs"))).loadManeuvers();

const T = await import(modUrl("transformations.mjs"));
const RT = await import(modUrl("effects/moments-runtime.mjs"));
const REG = await import(modUrl("effects/registry.mjs"));
const CHAT = await import(modUrl("chat.mjs"));
const COND = await import(modUrl("effects/conditions.mjs"));
game.combat = { id: "c1", started: true, round: 2, turn: 0, turns: [], combatants: [] };
game.users.activeGM = game.user;
Object.defineProperty(TestActor.prototype, "isOwner", { configurable: true, get: () => true });
globalThis.canvas = { tokens: { placeables: [] } };
globalThis.fromUuidSync = uuid => actors.find(each => each.uuid === uuid) ?? null;

function comparable(actor) {
  const { _id, _stats, ownership, folder, sort, items, system: { allies, alliesHidden, minions, ...system }, ...rest } = actor.toObject();
  const ordered = value => Array.isArray(value) ? value.map(ordered) : (value && (typeof value === "object"))
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])])) : value;
  return ordered({ ...rest, system, items: items.map(({ _stats: stats, ownership: owned, ...item }) => item).sort((a, b) => a._id.localeCompare(b._id)) });
}
const rid = () => F.utils.randomID();
const worked = actor => {
  const plain = actor.reset.bind(actor), work = () => { actor.system.prepareBaseData?.(); actor.system.prepareDerivedData(); };
  actor.reset = () => { plain(); work(); };
  work();
  return actor;
};
/** A Transformation as an Item with its Traits' - `options`: the Options chosen, by the Trait's id. */
const itemsOf = (id, { active = true, mastery = 0, grade = 1, choices = [], options = {} } = {}) => {
  const file = T.transformationFile(id), at = rid();
  return [{ _id: at, name: file.name, type: "transformation", system: { transformationId: id, active, mastery, grade, choices } },
    ...T.traitFilesFor(file).map(trait => ({ _id: rid(), name: trait.name, type: "racial", flags: { "dbu-ttrpg": { sourceId: trait.id } },
      system: { script: trait.script ?? "", transformation: at, chosen: [].concat(options[trait.id] ?? []).map(value => ({ key: "option", value, label: getTrait(value).name })) } }))];
};
const being = (items = [], system = {}, race = "saiyan") => { const actor = worked(new TestActor({ _id: rid(), name: "One", type: "character",
  system: { race, powerLevel: 22, ...system }, items }));
  // Twice, as any change brings it: what one preparation settles - the Health Threshold - the next one's effects read.
  actor.reset();
  actors.push(actor); return actor; };
const mostOf = id => T.masteryMax(T.transformationFile(id));
/** In that Evolved Stage on a Form - Fully Mastered unless said. */
const on = (stage, form = "monster-form", { mastery = mostOf(form), system = {}, extra = [], race, ...rest } = {}) =>
  being([...itemsOf(form, { mastery }), ...itemsOf(stage, rest), ...extra], system, race);
const inForm = (form = "monster-form", mastery = mostOf(form), system = {}, extra = []) => being([...itemsOf(form, { mastery }), ...extra], system);
const stageItem = actor => T.transformationItems(actor).find(each => T.kindOf(T.fileOf(each)) === "evolved" && each.system.active);
const aspects = actor => T.aspectsOf(stageItem(actor), actor.items).map(each => `${each.id}${each.level ? ` ${each.level}` : ""}`);
const slotOf = (actor, key) => { const slot = actor.system.effects.slots[key]; return (slot === true) ? true : (Number(slot?.add) || 0); };
const NEW = ["awakened-potential", "awakened-wings", "barrier-form", "dark-ki-unleashed", "empowered-form", "furious-form", "muscular-form", "over-full-power", "path-of-control",
  "path-of-might", "path-of-resilience", "path-of-speed", "path-of-the-heart", "path-of-the-scholar", "power-of-a-demon-god", "power-of-a-god", "power-stressed", "principles-of-kaioken",
  "rampage-form", "serene-form", "style-of-formation", "supreme-form", "transforming-class-up", "splendid-evolution", "namekian-glare", "super-tuffle", "tuffleized-form",
  "berserk-controlled", "condensed-legend", "super-saiyan-resurgence", "resplendent-watcher"];

// --- Every one of them ---------------------------------------------------------------------------------------------------------------------
{
  const amiss = [], bonus = {};
  for (const id of NEW) {
    const file = T.transformationFile(id);
    if (!file) { amiss.push(`${id}: no file`); continue; }
    for (const mastery of [0, mostOf("monster-form")]) {
      const actor = on(id, "monster-form", { mastery });
      for (const error of actor.system.effects.errors ?? []) amiss.push(`${id} (${mastery}): ${JSON.stringify(error).slice(0, 160)}`);
      if (!stageItem(actor)) amiss.push(`${id}: not in use`);
    }
  }
  check("each of the 31 read, in use on a Form, Mastered or not, none of its effects failing", amiss, []);
  check("Peaked every one: none may be Mastered", NEW.filter(id => T.masteryMax(T.transformationFile(id)) !== 0), []);
}

// --- What they ask: their Tier of Power and Stress Test Requirements, and the Form they go on -----------------------------------------------------
{
  const tierOn = (stage, form) => { const actor = on(stage, form); return T.tierRequirementOf(stageItem(actor), undefined, actor.items); };
  const tierOf = form => parseInt(T.transformationFile(form).tier, 10);
  check("\"Equal to Original Form or 4+ (whichever is higher)\"; \"+1 higher\"; a number of its own; the same",
    [tierOn("power-of-a-god", "super-saiyan-1"), tierOn("power-of-a-god", "monster-form") >= 4, tierOn("super-tuffle", "super-saiyan-1") - tierOf("super-saiyan-1"),
      tierOn("supreme-form", "super-saiyan-1"), tierOn("path-of-control", "super-saiyan-1") - tierOf("super-saiyan-1")], [4, true, 1, 7, 0]);
  const add = (stage, form, grade) => { const actor = on(stage, form, { grade }); return T.evolvedAdd(stageItem(actor), {}, actor.items); };
  check("Empowered Staged Forms: on a Stage of a Line, more Stress and a higher Tier - none of it on a Form of no Line; no Scaling there, 2(T) more",
    [["monster-form", "super-saiyan-1", "super-saiyan-2"].map(form => [add("empowered-form", form), tierOn("empowered-form", form)]),
      ["monster-form", "super-saiyan-1"].map(form => { const actor = on("empowered-form", form); return [aspects(actor).includes("scaling 2"), T.bonusesOf(stageItem(actor)).force.coefficient]; })],
    [[[9, 4], [13, 4], [11, 5]], [[true, 1], [false, 3]]]);
  check("Namekian Glare: +4(G) and G(T), a Grade each; its 2nd Grade below a base Tier of Power 5 said",
    [[1, 2].map(grade => add("namekian-glare", "monster-form", grade)), [1, 2].map(grade => T.bonusesOf(stageItem(on("namekian-glare", "monster-form", { grade }))).force.coefficient),
      [16, 22].map(powerLevel => /Grade 2 asks a base Tier of Power of 5/.test((actor => T.aspectWarnings(actor, stageItem(actor)))(on("namekian-glare", "monster-form", { grade: 2, system: { powerLevel } }))))],
    [[4, 8], [1, 2], [true, false]]);
  const why = (stage, form, mastery = mostOf(form)) => (actor => T.evolvedUnmet(stageItem(actor), actor.items))(on(stage, form, { mastery }));
  check("what a Prerequisite says of the Original Form, read: Mastered, its Form Type, an Aspect it has or must not have",
    [why("over-full-power", "monster-form"), /not Fully Mastered/.test(why("over-full-power", "monster-form", 0)), /not a Legendary Form/.test(why("supreme-form", "monster-form")), why("supreme-form", "super-saiyan-blue"),
      why("power-of-a-god", "monster-form"), /has the God Ki Aspect/.test(why("power-of-a-god", "super-saiyan-blue")), /has the Super Saiyan Form Aspect/.test(why("super-saiyan-resurgence", "super-saiyan-1")),
      why("super-saiyan-resurgence", "monster-form"), /has not the Super Saiyan Form Aspect/.test(why("condensed-legend", "monster-form")), why("condensed-legend", "super-saiyan-1"),
      why("dark-ki-unleashed", "monster-form", 0)], ["", true, true, "", "", true, true, "", true, "", ""]);
  const met = (stage, scores) => T.prerequisiteMet({ type: "character", items: [], system: { race: "saiyan", attributes: Object.fromEntries(Object.entries(scores).map(([key, score]) => [key, { score }])) } },
    T.transformationFile(stage).prerequisites);
  check("and of the character: an Attribute Score of 10+, either of two, stacks of an Awakening, a Race with what cannot be told",
    [met("path-of-control", { insight: 12 }), met("path-of-control", { insight: 3 }), met("path-of-might", { force: 3, magic: 11 }),
      met("path-of-might", { force: 3, magic: 3 }), met("super-tuffle", {}), met("dark-ki-unleashed", {})], [true, false, true, false, false, false]);
  const beside = (stage, other) => { const actor = being([...itemsOf("monster-form"), ...itemsOf(stage), ...itemsOf(other)]); return T.aspectWarnings(actor, stageItem(actor)); };
  check("not in conjunction with another, said beside it: 'Kaioken' in the name, any (Supreme Form's) - and nothing where it may",
    [/not in conjunction with Kaioken/.test(beside("principles-of-kaioken", "kaioken")), /not in conjunction with Enraged/.test(beside("supreme-form", "enraged")), /conjunction/.test(beside("path-of-might", "kaioken"))],
    [true, true, false]);
  const [full, over, supreme, god] = ["full-power-evolved", "over-full-power", "supreme-form", "power-of-a-god"].map(id => (item => item)(being(itemsOf(id)).items.contents[0]));
  check("Supreme Pinnacle: over one with Pinnacle and whatever that one is on; over one without it, alone", [T.stagesKeptWith(supreme, [full, god]).length, T.stagesKeptWith(supreme, [god]).length,
    T.stagesKeptWith(over, [full, god]).length], [2, 0, 1]);
}

// --- [Acclimated], and Aspects and bonuses that come and go ---------------------------------------------------------------------------------
{
  const at = (stage, mastery, system = {}, form = "monster-form", rest = {}) => aspects(on(stage, form, { mastery, system, ...rest }));
  const most = mostOf("monster-form");
  check("Barrier Form: Draining a level lower Mastered, gone Fully Mastered; Rampage Form's Rampaging ignored, not lost; Berserk Controlled's four gone",
    [at("barrier-form", 0).filter(each => each.startsWith("draining")), at("barrier-form", 1).filter(each => each.startsWith("draining")), at("barrier-form", most).filter(each => each.startsWith("draining")),
      at("rampage-form", most).includes("rampaging 2"), at("berserk-controlled", most).filter(each => /exhausting|straining|draining|fading/.test(each)), at("berserk-controlled", 0).filter(each => /exhausting|straining|draining|fading/.test(each)).length],
    [["draining 2"], (most > 1) ? ["draining 1"] : [], [], true, [], 4]);
  check("Furious Form Armored, Serene Form with Perfect Ki Control, at their State's 2nd level; Over Full Power's without Full Power beneath",
    [[1, 2].map(raging => at("furious-form", 0, { states: { raging } }).includes("armored")), [1, 2].map(mindful => at("serene-form", 0, { states: { mindful } }).includes("perfect-ki-control")),
      at("over-full-power", most).includes("perfect-ki-control"), (actor => T.aspectsOf(T.transformationItems(actor).find(each => each.system.transformationId === "over-full-power"), actor.items).some(each => each.id === "perfect-ki-control"))(
        being([...itemsOf("monster-form", { mastery: most }), ...itemsOf("full-power-evolved"), ...itemsOf("over-full-power")]))], [[false, true], [false, true], true, false]);
  const kaioken = power => T.bonusesOf(stageItem(on("principles-of-kaioken", "monster-form", { system: { resources: { power: { stacks: power, max: 9 } } } }))).force?.coefficient ?? 0;
  check("Principles of Kaioken: 1(T) a stack of Power, 3 at most", [0, 1, 2, 5].map(kaioken), [0, 1, 2, 3]);
  const muscular = superStacks => { // Beside another Evolved Stage with nothing on Agility: its Original Form is beneath one either way.
    const other = on("path-of-control", "monster-form", { system: { superStacks } }).system, actor = on("muscular-form", "monster-form", { system: { superStacks } }).system;
    return [actor.superStackCount, actor.attributes.agility.mod - other.attributes.agility.mod]; };
  const tier = being().system.tierOfPower;
  check("Muscular Form: Agility 1(T) lower, put back with exactly 1 Super Stack (Bulky's)", [muscular(0), muscular(1)], [[1, 0], [2, -tier]]);
  const option = id => on("empowered-form", "monster-form", { options: { "empowered-form-cha-la-head-cha-la": `cha-la-head-cha-la-${id}` } });
  check("Cha-La Head Cha-La's Options: an Aspect, and an Attribute Modifier Bonus 1(T) higher", [["super-survivor", "high-speed", "agility"], ["limit-break-x-survivor", "armored", "tenacity"], ["mystical-adventure", "perfect-ki-control", "insight"]]
    .map(([id, aspect, attribute]) => (actor => [aspects(actor).includes(aspect), T.bonusesOf(stageItem(actor))[attribute].coefficient])(option(id))).concat([[aspects(option("dragon-soul-mindful")).filter(each => /mindful|innate/.test(each)).length,
      aspects(option("we-gotta-power")).some(each => /armored|high-speed/.test(each))]]), [[true, 2], [true, 2], [true, 2], [2, false]]);
  const classed = option => { const actor = being([...itemsOf("monster-form"), ...itemsOf("transforming-class-up"), ...itemsOf("class-up", { options: { "class-up-class-selection": `class-up-${option}` } }).map(each =>
    (each.type === "transformation") ? { ...each, system: { ...each.system, stacks: 1 } } : each)], { life: { value: 5 } });
    return [T.bonusesOf(stageItem(actor)), slotOf(actor, "dice.extra.dodge.category"), slotOf(actor, "maneuver.transforming-class-up-hero")]; };
  check("Transforming Class Up by the Class: Hero's Agility and Tenacity, its Dodge dice and its Surge below Injured; Berserker's three", [(([bonuses, dice, open]) => [bonuses.agility?.coefficient, bonuses.tenacity?.coefficient, dice, open])(classed("hero")),
    (([bonuses, dice, open]) => [bonuses.force.coefficient, bonuses.magic.coefficient, bonuses.tenacity?.coefficient, dice, open])(classed("berserker"))], [[1, 1, 1, true], [2, 2, 1, 0, 0]]);
}

// --- Their texts put right by the owner (2026-12-23), where the page names no unit --------------------------------------------------------------
{
  const said = [["over-full-power", "power-beyond-the-limit", "Increase your Tier of Power Extra Dice Category by 1/2 (rounded up) of the Tier of Power Requirement"], ["path-of-the-heart", "chosen-by-the-heart", "of your Personality Modifier."],
    ["path-of-the-scholar", "chosen-by-the-mind", "of your Scholarship Modifier."]];
  check("Over Full Power (1) in Dice Categories, the Heart's and the Scholar's (1) by the Modifier - on the Transformation and on its Trait", said.map(([id, trait, text]) =>
    [getTrait(id).text, getTrait(`${id}-${trait}`).text].map(each => String(each).includes(text))), [[true, true], [true, true], [true, true]]);
}

// --- Numbers --------------------------------------------------------------------------------------------------------------------------------
const part = (actor, slot, source) => (actor.system.effects.slots[slot]?.parts ?? []).filter(each => each.source === source).reduce((sum, each) => sum + (Number(each.value) || 0), 0);
{
  const tier = being().system.tierOfPower, base = being().system.baseTierOfPower;
  const res = (key, stacks) => ({ resources: { [key]: { stacks, max: 9 } } });
  const might = stacks => { const actor = on("path-of-might", "monster-form", { system: res("superpower", stacks) }); return [part(actor, "wound", "Chosen by Power"), part(actor, "might", "Chosen by Power"), slotOf(actor, "maneuver.path-of-might-clash")]; };
  check("Path of Might: 1(T) of Wound and Might with a stack of Super Power, twice that with 3; its Clash only with one", [0, 1, 3].map(might), [[0, 0, 0], [tier, tier, true], [2 * tier, 2 * tier, true]]);
  const [plain, supreme] = [on("path-of-control", "super-saiyan-blue"), on("supreme-form", "super-saiyan-blue")].map(actor => actor.system);
  check("Supreme Form: the base Tier of Power 1 higher, a Ki Point Cost's Tier as it was; the Critical Target of Combat Rolls 3 lower",
    [supreme.baseTierOfPower - plain.baseTierOfPower, supreme.tierOfPower - plain.tierOfPower, supreme.kiCostTier - plain.kiCostTier, supreme.kiCostBaseTier - plain.kiCostBaseTier, slotOf(on("supreme-form"), "criticalTarget.combat")], [1, 1, 0, 0, -3]);
  const born = (strike, dodge, wound) => ({ resources: { battlebornstrike: { stacks: strike, max: 9 }, battleborndodge: { stacks: dodge, max: 9 }, battlebornwound: { stacks: wound, max: 9 } } });
  const condensed = system => { const actor = on("condensed-legend", "super-saiyan-1", { system }); return [part(actor, "might", "Power Redefined"), actor.system.surgency]; };
  const [few, many] = [condensed(born(2, 1, 1)), condensed(born(3, 3, 2))];
  const strong = on("condensed-legend", "super-saiyan-1", { system: born(3, 3, 2) }).system;
  check("Condensed Legend: Might 1(T) with 4+ Battle Born; Surgency by half the Might with 8+", [few[0], many[0], many[1] - few[1]], [tier, tier, Math.floor(strong.might / 2)]);
  const legend = on("condensed-legend", "super-saiyan-1");
  check("Condensed Legend counts as Legendary for one's effects", [T.namesTransformation("legendary-evolved", T.transformationFile("condensed-legend"), legend.items), T.inTransformationOf(legend, "legendary-evolved")], [true, true]);
  const z = (...more) => { const actor = being([...itemsOf("monster-form", { mastery: 9 }), ...itemsOf("unlocked-potential").map(each => (each.type === "transformation") ? { ...each, system: { ...each.system, stacks: 2 } } : each), ...more]);
    return [slotOf(actor, "combatRoll.naturalUp"), slotOf(actor, "combatRoll.naturalUpBonus")]; };
  check("Awakened Potential: Unlocked Potential's Z 1 higher, and 1(T) with its Natural Result", [z(), z(...itemsOf("awakened-potential"))], [[2, 0], [3, tier]]);
  const love = on("style-of-formation", "super-saiyan-1");
  const asked = (await import(modUrl("maneuvers.mjs"))).favoredDamage;
  love.system.attributes.personality.mod = 50; love.system.attributes.force.mod = 10;
  check("Style of Formation: the Personality Modifier the Damage Attribute where it is the higher, its Tier of Power Requirement in (T) on the Wound; not where it is not",
    [(made => [made.damageAttribute, made.woundExtra?.[0].value])(asked(love, { foundation: "physical", profile: "simple" })), (love.system.attributes.force.mod = 99, asked(love, { foundation: "physical", profile: "simple" }).damageAttribute ?? null)],
    [[{ label: "Personality Modifier", value: 50 }, T.tierRequirementOf(stageItem(love), undefined, love.items) * tier], null]);
  // Rock the Dragon: had out of Empowered Form, open only in its Original Form, the one it would be applied on top of.
  const waiting = form => slotOf(being([...itemsOf(form, { mastery: 9 }), ...itemsOf("empowered-form", { active: false })]), "maneuver.rock-the-dragon-transformation");
  check("Rock the Dragon (2) and the God Ki of Consistent Divine Power (1): in that Evolved Stage's Original Form alone", [waiting("super-saiyan-1"), waiting("super-saiyan-blue")], [true, 0]);
  const berserk = active => { const actor = being([...itemsOf("monster-form"), ...itemsOf("berserk-controlled", { active })], { states: { berserk: 1 } }); return [slotOf(actor, "maneuver.berserk-controlled-transformation"),
    actor.system.effects.slots.signatureTechniques ?? null, slotOf(actor, "strike")]; };
  check("Berserk Controlled: out of it, the way in open; in it, Signature Techniques not forbidden and the Berserk State's 1(bT) turned round", [berserk(false).slice(0, 2), berserk(true).slice(0, 2), berserk(true)[2] - berserk(false)[2]],
    [[true, false], [0, null], 2 * base]);
  const surged = stage => { const actor = on(stage, "monster-form", { system: { states: { surging: 1 } } }); return actor.system.effects.slots["condition.compelled"] ?? null; };
  check("Rampage Form: Compelled may be had while Surging", [surged("path-of-might"), surged("rampage-form")], [false, null]);
  // A God Maneuver for each Original Form Fully Mastered.
  const god = choices => { const actor = on("power-of-a-god", "monster-form", { choices }); return [T.rowChoicesOf(stageItem(actor)).map(each => [each.key, each.label]), slotOf(actor, "maneuver.god-strike")]; };
  check("Power of a God (1): a God Maneuver chosen for each Form Fully Mastered it goes on, open on that one", [god([]), god([{ key: "choice:original-monster-form", value: "god-strike" }])[1], T.rowChoicesOf(stageItem(on("power-of-a-god", "monster-form", { mastery: 0 }))).length],
    [[[["original-monster-form", "God Maneuver (Monster Form)"]], 0], true, 0]);
}

// --- Supreme Form's Legendary Trait, had out of it too: its Prerequisite makes it Legendary ------------------------------------------------------
{
  const { coreManeuverItems } = await import(modUrl("use-maneuver.mjs"));
  const out = being(itemsOf("supreme-form", { active: false }));
  check("Instant Kill: open in the Normal State, a Modifier every character has the Item of", [slotOf(out, "maneuver.instant-kill"), COND.evaluate({ type: "predicate", name: "normalState", args: [] }, { data: out.system, errors: [] }),
    coreManeuverItems({}).filter(each => each.system.maneuverId === "instant-kill").map(each => [each.system.type, each.system.baseManeuver, each.system.special ?? null])], [true, true, [["modifier", ["attacking"], true]]]);
}

// --- What answers a Moment ---------------------------------------------------------------------------------------------------------------------
{
  const base = being().system.baseTierOfPower, tier = being().system.tierOfPower;
  const entryOf = (actor, moment, effect) => REG.reactiveFor(actor).filter(entry => (String(entry.program.blocks[0].moment) === moment) && (!effect || (Number(entry.program.blocks[0].modifiers?.effect) === effect)));
  const fire = async (actor, moment, context = {}, effect = 0) => CHAT.fireChosen(actor, moment, context, entryOf(actor, moment, effect).map(entry => entry.blockId));
  const preview = (actor, effect, context) => { const [entry] = entryOf(actor, "declare-maneuver", effect); return CHAT.declarationMomentPreview(actor, context, { answers: { [`trigger-${entry.blockId}`]: true }, entries: [entry] }); };
  const attack = { attackingManeuver: true, maneuver: { id: "x", attacking: true, signature: true, ultimate: true } };
  check("on a declaration: the Damage Attribute again, a hit, Agility and Charging Assault, Lethal, Energy Charges by the Health Thresholds below",
    [preview(on("muscular-form"), 3, attack).damageAttributeAgain, preview(on("supreme-form"), 8, attack).autoHit,
      (made => [made.damageAttribute?.label, made.advantages])(preview(on("path-of-speed", "monster-form", { system: { resources: { speedblitz: { stacks: 1, max: 2 } } } }), 5, attack)),
      preview(on("over-full-power"), 7, attack).charges, preview(on("supreme-form"), 5, attack).charges],
    [1, true, ["Agility Modifier", ["charging-assault"]], 1, 1]);
  // Lost, a Clash another opened: won instead, for its price.
  const barrier = on("barrier-form", "monster-form", { system: { ki: { value: 40 } } }), foe = being();
  const before = barrier.system.ki.value;
  const fired = await fire(barrier, "clash-lost", { clashCategory: "save", clashSave: "corporeal", attackerUuid: foe.uuid }, 4);
  check("Protection from Harm (4): 5(bT) Ki Points, that Clash won - not one answered with another Save, nor again this Round",
    [fired.slots["clash.winInstead"], before - barrier.system.ki.value, (await fire(barrier, "clash-lost", { clashCategory: "save", clashSave: "corporeal", attackerUuid: foe.uuid }, 4)).fired], [true, 5 * base, 0]);
  await barrier.update({ "system.ki.value": 40 });
  const evaluates = (actor, moment, effect, context) => COND.evaluate(entryOf(actor, moment, effect)[0].program.blocks[0].requires, { data: actor.system, context, errors: [] });
  check("its question: the Save it was answered with", [["save", "morale"], ["save", "cognitive"], ["might", ""]].map(([clashCategory, clashSave]) => evaluates(barrier, "clash-lost", 4, { clashCategory, clashSave })), [false, true, false]);
  // Super Power spent on an attack: lost once it is over.
  const mighty = on("path-of-might", "monster-form", { system: { resources: { superpower: { stacks: 3, max: 3 } } } });
  await fire(mighty, "declare-maneuver", attack, 5);
  const held = mighty.system.resources.superpower.stacks;
  await CHAT.settleOwedBattleBorn({ attackerUuid: mighty.uuid, targets: [] });
  check("Chosen by Power (5): the stack held for the attack, lost once it is over", [held, mighty.system.resources.superpower.stacks], [3, 2]);
  // Entered from its Original Form.
  const empowered = on("empowered-form");
  const rolls = actor => part(actor, "soakValue", "Cha-La Head Cha-La");
  const were = rolls(empowered);
  await fire(empowered, "transform", { fromOriginal: true, enteredIds: [stageItem(empowered).id] }, 4);
  empowered.reset();
  check("Cha-La Head Cha-La (4): entered from its Original Form, 1(T) until it is left", [were, rolls(empowered), evaluates(empowered, "transform", 4, {})], [0, tier, false]);
  // Condensed Legend: Growth until it is left.
  const grown = on("condensed-legend", "super-saiyan-1");
  await fire(grown, "transform", { enteredId: stageItem(grown).id, enteredIds: [stageItem(grown).id] }, 7);
  check("Condensed Legend (7): Growth 1 while it is in use", [aspects(grown).includes("growth 1"), grown.system.size?.key ?? grown.system.size?.category ?? ""].slice(0, 1), [true]);
  // Berserk Controlled (6): the lowest up to 2.
  const born = on("berserk-controlled", "monster-form", { system: { resources: { battlebornstrike: { stacks: 2, max: 2 }, battleborndodge: { stacks: 0, max: 2 }, battlebornwound: { stacks: 1, max: 2 } } } });
  await fire(born, "transform", { enteredIds: [stageItem(born).id] }, 6);
  check("True Nature of the Saiyans (6): the Combat Roll with the fewest stacks up to 2, the others left", ["strike", "dodge", "wound"].map(roll => born.system.resources[`battleborn${roll}`].stacks), [2, 2, 1]);
  // The marks: on for what they are for.
  const hearty = on("path-of-the-heart");
  const personality = hearty.system.attributes.personality.mod;
  await fire(hearty, "hype", {}, 3);
  check("Chosen by the Heart (3): the Personality Modifier 2(T) higher, on the clock of the next turn's end", [hearty.system.attributes.personality.mod - personality, hearty.system.timed.map(each => each.key)], [2 * tier, ["chosen-heart-mark"]]);
  const loving = on("style-of-formation", "monster-form", { system: { resources: { love: { stacks: 3, max: 3 } } } });
  const loved = loving.system.attributes.personality.mod;
  await fire(loving, "power", {}, 8);
  check("Inherited Love (8): 1(T) for each of 3 stacks of Love", [loving.system.attributes.personality.mod - loved, loving.system.timed.length], [3 * tier, 3]);
}

// --- A price is spent only on what is had (found reviewing them, 2026-12-23) ----------------------------------------------------------------------
{
  const chargeOn = async charges => {
    const actor = on("super-tuffle", "monster-form", { system: { resources: { revengepoints: { stacks: 4, max: 9 } } } });
    await actor.createEmbeddedDocuments("Item", [{ _id: rid(), name: "Basic Attack", type: "maneuver", flags: { "dbu-ttrpg": { sourceId: "basic-attack" } }, system: { attacking: true } }]);
    const held = Array.from(actor.items).find(each => each.name === "Basic Attack");
    await actor.update({ "system.charging": { maneuverId: held.id, profile: "simple", foundation: "", charges, uses: 1 } });
    const entry = REG.reactiveFor(actor).find(each => (each.sourceName === "Tuffle Supremacy") && (Number(each.program.blocks[0].modifiers?.effect) === 4));
    await CHAT.fireChosen(actor, "declare-maneuver", { maneuver: { id: "energy-charge" } }, [entry.blockId]);
    return [actor.system.charging.charges, actor.system.resources.revengepoints.stacks];
  };
  check("Tuffle Supremacy (4): a Charge more for 2 Revenge Points; at the most one can hold, neither", [await chargeOn(1), (([charges, left]) => [charges > 1, left])(await chargeOn(40))], [[2, 2], [true, 4]]);
  check("Tuffle Supremacy (3): its Revenge Points and its use back where nothing is taken; Sparks of Red (4), Dangerous Amplification: none with no Power Up left",
    [getTrait("tuffle-supremacy-instant").stacksCost, getTrait("tuffle-supremacy-instant").handsOver, ...["principles-of-kaioken-power-up", "amplified-power-up"].flatMap(id => [getTrait(id).makes, getTrait(id).handsOver])],
    ["revengepoints 2", "all", "power-up", "all", "power-up", "all"]);
  const winged = on("awakened-wings", "monster-form"), slow = on("awakened-potential", "monster-form", { system: { conditions: { slowed: 1 } } }), quick = on("awakened-potential", "monster-form");
  const { compile } = await import(modUrl("effects/parser.mjs"));
  const asks = who => COND.evaluate(compile('[automatic/knock-through]\nrequires knockedSuffers("slowed");\nremove(slowed);').program.blocks[0].requires, { data: winged.system, context: { knockedUuid: who.uuid }, errors: [] });
  check("Temporal Ascension (6): Slowed for the one hit while Slowed alone, not another it knocked through", [asks(slow), asks(quick)], [true, false]);
}

{
  const actor = on("path-of-might", "monster-form", { system: { resources: { superpower: { stacks: 1, max: 3 } } } });
  const before = [COND.freeStacks(actor, "superpower"), slotOf(actor, "maneuver.path-of-might-clash")];
  await CHAT.oweStacks(actor, "superpower", 1);
  actor.reset();
  check("Chosen by Power (5)(6): a stack spent and not lost yet is held - its (2) with it - and pays for nothing else",
    [before, [COND.freeStacks(actor, "superpower"), slotOf(actor, "maneuver.path-of-might-clash") || null], Boolean(part(actor, "might", "Chosen by Power"))], [[1, true], [0, null], true]);
  const { UNSPENT } = RT;
  globalThis.ui ??= {}; ui.notifications = { ...(ui.notifications ?? {}), info: () => {} };
  game.user.targets = new Set([{ actor }]);
  check("Chosen by Power (4): one Opponent, and nobody to Clash with uses nothing up", [(await CHAT.areaClash(actor, "might", "oneTarget", ["broken", "turn"])) === UNSPENT, getTrait("path-of-might-clash").handsOver], [true, "all"]);
}

{
  const spent = [{ "life.value": { parts: [{ op: "add", value: -24, source: "Sparks of Red" }] } }];
  const line = CHAT.gainsHtml({ system: { life: { value: 76 }, ki: { value: 10 } } }, { life: 100, ki: 10 }, spent);
  check("a card says the Life Points a Maneuver took as -24", [line.includes(">-24 Life Points<"), line.includes("+-")], [true, false]);
}

check("Parasitic Transformation (5): the Basic Attack offered at the Inferior who hit you, whoever is targeted", getTrait("tuffleized-form-parasitic-transformation").script.includes("adaptationOffer(basic-attack, 0, atAttacker);"), true);

// --- Pinned: what is drawn on cards, which no harness here reaches ---------------------------------------------------------------------------------
{
  const CH = read("module", "chat.mjs"), UM = read("module", "use-maneuver.mjs");
  // A card not rolled yet stops at "The attacker prepares their Strike": what is there only before the roll and drawn after that was never seen
  // (Human Shield (2)'s, Petite's and an Ally's place taken, 2026-12-23).
  const drawn = CH.slice(CH.indexOf("\nfunction renderAttack(")), stops = drawn.indexOf("// The attacker prepares their Strike before anything is rolled."), after = drawn.slice(stops, drawn.indexOf("\n}\n"));
  const unseen = [...new Set([...after.matchAll(/^  (\w+)\(message, /gm)].map(found => found[1]))].filter(name => {
    const at = CH.search(new RegExp(`^(?:export )?(?:async )?function ${name}\\(`, "m"));
    return (at >= 0) && /\n  if \((?:!attack \|\| )?attack\??\.result(?: \|\||\))/.test(CH.slice(at, CH.indexOf("\n}\n", at)));
  });
  check("no button of an attack not rolled yet drawn past where such a card stops", [stops > 0, drawn.indexOf("stepInButtons(") < stops, unseen], [true, true, []]);
  check("a Botch or a Critical Result taken after the roll: once an Encounter each, the Botch offered on a Strike that hit too, its Energy Charge on the attack",
    [CH.includes('slot: "strike.declareBotch", roll: "Strike Roll", verb: "declareBotch", perEncounter: true'), CH.includes('slot: "wound.declareCritical", roll: "Wound Roll", verb: "declareCritical", perEncounter: true'),
      CH.includes("for (const effect of found.options.filter(each => each.wonToo)) {"), CH.includes("energyCharges: chargesHeld(attack, (Number(turned.energyCharges ?? attack.energyCharges) || 0) + given.charge)")], [true, true, true, true]);
  check("a flag's effect named by its own name (Frenzied Assault's Clash said \"Exploit\"), a Clash lost asked of what wins it, an Ally's place taken on an attack's card, stacks back with what is not taken",
    [CH.includes('if (typeof slot !== "boolean") return "Exploit";'), CH.includes("|| await lostClashWon(clash, challenger, defender,"), CH.includes("    stepInButtons(message, container, attack);\n"),
      UM.includes("const [stack, many] = String(getTrait(maneuver.id)?.stacksCost")], [true, true, true, true]);
}

// --- Brilliant Evolution, and Splendid Evolution as it (the owner's link, 2026-12-23) ---------------------------------------------------------------
{
  const BE = "brilliant-evolution";
  const pairs = getTraits().filter(trait => trait.group === `${BE}-traits`).map(trait => [trait.id, String(trait.goesWith).split(" ")[1]]);
  const racial = (id, extra = {}) => ({ _id: rid(), name: getTrait(id).name, type: "racial", flags: { "dbu-ttrpg": { sourceId: id, ...(extra.grantedBy ? { grantedBy: extra.grantedBy } : {}) } },
    system: { script: getTrait(id).script ?? "", chosen: extra.chosen ?? [], other: getTrait(id).kind === "other" ? getTrait(id).owner : "" } });
  /** An Arcosian in it, with that Brilliant Evolution Trait and the Evolution Trait it goes with; every toggle of theirs Automatic. */
  const shining = (trait = "", { mastery = 0, over = 0, overwhelm = 0, system = {}, splendid = false, survivor = "" } = {}) => {
    const form = splendid ? [...itemsOf("monster-form", { mastery: 9 }), ...itemsOf("splendid-evolution")] : itemsOf(BE, { mastery });
    const items = form.filter(each => (each.type !== "racial") || (getTrait(each.flags["dbu-ttrpg"].sourceId).group !== `${BE}-traits`) || (each.flags["dbu-ttrpg"].sourceId === trait));
    const fighter = racial("overwhelming-fighter"), goes = pairs.find(([id]) => id === trait)?.[1];
    const actor = being([...items, fighter, ...(goes ? [racial(goes, { grantedBy: fighter._id })] : []), ...(survivor ? [racial("survivor", { chosen: [{ key: "option", value: survivor, label: survivor }] })] : [])],
      { powerLevel: 26, resources: { ...(over ? { overmaximum: { stacks: over, max: 2 } } : {}), ...(overwhelm ? { overwhelm: { stacks: overwhelm, max: 4 } } : {}) }, ...system }, "arcosian");
    const flag = actor.getFlag.bind(actor);
    const automatic = REG.reactiveFor(actor).filter(entry => (entry.program.blocks[0].mode === "triggered") && !REG.chosenAsItHappens(entry.program.blocks[0])).map(entry => entry.blockId);
    actor.getFlag = (scope, key) => (key === "automatic") ? automatic : flag(scope, key);
    return actor;
  };
  const stacks = actor => ["overwhelm", "overmaximum"].map(name => Number(actor.system.resources[name]?.stacks) || 0);
  const tier = shining().system.tierOfPower, base = shining().system.baseTierOfPower;

  // Force and Magic of one Score: the lower raised on a Character Perk.
  const even = (({ force, magic }) => ({ characterPerks: [{ source: "x", lvl: 1, choice: "Attribute Addition", attributes: { [(force.score < magic.score) ? "force" : "magic"]: Math.abs(force.score - magic.score) } }] }))(shining().system.attributes);
  check("a Brilliant Evolution Trait for each Evolution Trait, the one in brackets after its name", [pairs.length, pairs.filter(([id, goes]) =>
    !getTrait(id).text.includes(`(${getTrait(goes)?.name})`)).map(([id]) => id), getTraits().filter(trait => (trait.owner === "evolution") && !trait.optionOf && !pairs.some(([, goes]) => goes === trait.id)).map(trait => trait.id)], [19, [], []]);
  const amiss = [];
  for (const [id] of [[""], ...pairs]) for (const splendid of [false, true]) for (const mastery of splendid ? [0] : [0, 2]) for (const over of [0, 2]) {
    const actor = shining(id, { splendid, mastery, over, overwhelm: over, survivor: "power-plating", system: { states: over ? { superior: 1, spectator: 1 } : {} } });
    // Not Stealth's: this harness's model has no Skills.
    for (const error of (actor.system.effects.errors ?? []).filter(each => !/skill\\."?stealth|skill\.stealth/.test(JSON.stringify(each)))) amiss.push(`${id} ${splendid} ${mastery} ${over}: ${JSON.stringify(error).slice(0, 140)}`);
  }
  check("each with it, in Brilliant and in Splendid Evolution, with and without Over-Maximum: none of its effects failing", amiss, []);
  const gains = (id, key, extra = {}) => slotOf(shining(id, { over: 2, ...extra }), key) - slotOf(shining("", { over: 2, ...extra }), key);
  check("what they give: Defense and Speeds while Superior, Soak, the Strike of Bestial Brilliance and by the Health Thresholds below, Minions', the PE and SC of its own bonuses",
    [gains("brilliant-evolution-astounding-speed", "defenseValue", { system: { states: { superior: 1 } } }), gains("brilliant-evolution-astounding-speed", "defenseValue"), gains("brilliant-evolution-balanced-evolution", "soakValue", { system: even }),
      gains("brilliant-evolution-bestial-brilliance", "strike"), gains("brilliant-evolution-last-brilliance", "strike", { system: { life: { value: 1 } } }), gains("brilliant-evolution-ruling-lord", "minions.soakValue"),
      ...["majestic-brilliance", "studious-overlord"].map(name => (bonus => [bonus.personality?.coefficient ?? 0, bonus.scholarship?.coefficient ?? 0])(T.bonusesOf(T.transformationItems(shining(`${BE}-${name}`))[0])))],
    [tier, 0, tier, tier, 3 * tier, tier, [2, 0], [0, 2]]);
  const plated = survivor => (actor => ["soakValue", "defenseValue", "might", "strike"].map(key => part(actor, key, "Brilliant Plating")))(shining("", { over: 2, survivor }));
  check("Brilliant Plating (4), by Survivor's Option, with 2 stacks of Over-Maximum - none with 1", [["dense-plating", "sleek-plating", "power-plating", "combat-plating"].map(plated), part(shining("", { over: 1, survivor: "dense-plating" }), "soakValue", "Brilliant Plating")],
    [[[2 * tier, 0, 0, 0], [0, tier, 0, 0], [0, 0, tier, 0], [0, 0, 0, tier]], 0]);

  // --- Over-Maximum
  const paid = async (over, overwhelm, count) => { const actor = shining("", { over, overwhelm }); await CHAT.spendStacks(actor, "overwhelm", count); return stacks(actor); };
  check("Over-Maximum: 1(T) on the Wound a stack; as 2 Overwhelm each where Overwhelm is spent, Overwhelm first, none wasted", [part(shining("", { over: 2 }), "wound", "Maximum the Overwhelm"), COND.freeStacks(shining("", { over: 1, overwhelm: 1 }), "overwhelm"),
    await paid(2, 4, 2), await paid(1, 1, 2), await paid(2, 0, 4), await paid(2, 0, 2), await paid(2, 1, 4), await paid(1, 1, 3)], [2 * tier, 3, [2, 2], [1, 0], [0, 0], [0, 1], [1, 0], [0, 0]]);
  const hit = async (actor, moment, context = {}) => RT.fireMoment(actor, moment, context, { quiet: true });
  const fighter = shining();
  const steps = [];
  for (let n = 0; n < 3; n++) { await hit(fighter, "hit-opponent", { hits: 1, maneuver: { id: "basic-attack" } }); steps.push(stacks(fighter)); }
  check("Maximum the Overwhelm (1): the stack Overwhelming Fighter (1) gives is Over-Maximum, once a Round - Overwhelm after it", steps, [[0, 1], [1, 1], [2, 1]]);
  const full = shining("", { over: 2 }); await hit(full, "hit-opponent", { hits: 1 });
  check("and at its most the Overwhelm is gained", stacks(full), [1, 2]);
  const asked = shining(); asked.getFlag = (scope, key) => null; const seen = [];
  await RT.stacksGained(asked, ["overwhelm"], { overwhelm: 1 }); check("Triggered, not taken: nothing in its place", [seen, stacks(asked)], [[], [0, 0]]);
  const swapped = async (id, moment, context = {}, system = {}) => { const actor = shining(`${BE}-${id}`, { system }); await hit(actor, moment, context); return stacks(actor); };
  check("the same of the Evolution Traits: Aerodynamic (3), Bio-Suit (2), Majestic Grace (2), Perfect Warrior (2), Ruler (2), Studied Lord (2), Terrifying Pressure (2)",
    [await swapped("astounding-speed", "dodged-attack"), await swapped("brilliant-suit", "hit-unharmed"), await swapped("majestic-brilliance", "declare-maneuver", { maneuver: { id: "hype" } }), await swapped("perfectly-brilliant", "start-of-turn", {}, { life: { value: 9999 } }),
      await swapped("ruling-lord", "minion-damage"), await swapped("studious-overlord", "declare-maneuver", { maneuver: { id: "analysis" } }), await swapped("terrifying-brilliance", "clash-win", { terrify: true })], Array(7).fill([0, 1]));
  check("Balanced Evolution (2) with the Power Up, Last Brilliance (2) at a Threshold, Star-Searing Fury (2) Surging; Empowered Tail: a Tail Attack's Overwhelm doubled, and one knocking through",
    [await (async () => { const actor = shining(`${BE}-balanced-evolution`, { system: even }); await CHAT.fireChosen(actor, "power", {}, REG.reactiveFor(actor).filter(entry => entry.sourceName === "Balanced Evolution").map(entry => entry.blockId)); return stacks(actor)[1]; })(), (await swapped("last-brilliance", "threshold", { threshold: "bruised" }))[1], (await swapped("star-searing-fury", "state/surging"))[1],
      await swapped("empowered-tail", "hit-opponent", { hits: 1, maneuver: { id: "tail-attack" } }), await swapped("empowered-tail", "hit-opponent", { hits: 1, maneuver: { id: "basic-attack" } }),
      (await swapped("empowered-tail", "knock-through", { maneuverId: "tail-attack" }))[1], (await swapped("empowered-tail", "knock-through", { maneuverId: "basic-attack" }))[1],
      (await swapped("kings-standing", "knock-through", { punched: true }))[1], (await swapped("kings-standing", "knock-through", {}))[1]], [1, 1, 1, [1, 1], [0, 1], 1, 0, 1, 0]);
  const comfort = async (gained, through) => { const actor = shining(`${BE}-comfort-in-brilliance`); await RT.stacksGained(actor, ["overwhelm"], { overwhelm: gained }, through); return stacks(actor)[1]; };
  check("Comfort in Brilliance (2): 2+ stacks at once through Comfortable Count", [await comfort(2, "comfortable-count"), await comfort(1, "comfortable-count"), await comfort(3, "")], [1, 0, 0]);

  // --- Shining Evolution
  const declared = { attackingManeuver: true, maneuver: { id: "x", attacking: true, signature: true } };
  const declare = async (options, context = declared) => { const actor = shining("", options); const ki = actor.system.ki.value; const { slots } = await hit(actor, "declare-maneuver", context);
    return [slots["attack.woundAdd"]?.add ?? 0, slots["attack.damageAttributeHalved"] === true, slots["attack.energyCharges"]?.add ?? 0, ki - actor.system.ki.value, stacks(actor)]; };
  const drained = 3 * 2 * 5;
  check("Shining Evolution (4)(5) on a Signature Technique: 1(bT) Ki a stack on its Wound, 2 Overwhelm for 2 Energy Charges; without them what Draining takes; without the Ki the Damage Attribute halved",
    [await declare({ over: 2, overwhelm: 2, system: { ki: { value: 300 } } }), await declare({ system: { ki: { value: 300 } } }), (await declare({ over: 2, overwhelm: 2, system: { ki: { value: base } } })).slice(0, 4)],
    [[2 * base, false, 2, 2 * base, [0, 2]], [0, false, 0, drained, [0, 0]], [0, true, 2, 0]]);
  check("and Burning Brilliance: nothing by itself", await declare({ mastery: 1, over: 2, overwhelm: 2, system: { ki: { value: 300 } } }), [0, false, 0, 0, [2, 2]]);
  check("what Overwhelming Assault has put on the attack already is not there to spend again", (await declare({ overwhelm: 2, system: { ki: { value: 300 } } }, { ...declared, declaredStacks: { overwhelm: 2 } })).slice(2), [0, drained, [2, 0]]);
  const powered = async options => { const actor = shining("", { system: { ki: { value: 300 } }, ...options }); const ki = actor.system.ki.value; await hit(actor, "power"); return [Boolean(actor.system.states.superior), ki - actor.system.ki.value, stacks(actor)]; };
  check("Shining Evolution (6): the Power Up, Superior for 2 Overwhelm - or a stack of Over-Maximum - and Draining without; none of it by itself with Burning Brilliance",
    [await powered({ overwhelm: 3 }), await powered({ over: 1 }), await powered({ over: 1, overwhelm: 1 }), await powered({}), await powered({ mastery: 1, overwhelm: 3 })], [[true, 0, [1, 0]], [true, 0, [0, 0]], [true, 0, [1, 0]], [false, drained, [0, 0]], [false, 0, [3, 0]]]);
  const struck = async (ki, extra = []) => { const actor = shining("", { over: 2, system: { ki: { value: ki } } }); if (extra.length) { await actor.createEmbeddedDocuments("Item", extra); actor.reset(); }
    const before = actor.system.ki.value, foe = being(), attack = { attackerUuid: foe.uuid, result: { targets: [] }, damageCategoryShift: 0, damageCategory: "standard" };
    const own = await CHAT.becomesHit(attack, { uuid: actor.uuid }, actor); return [own.whileHitSoak ?? 0, own.categoryShift, before - actor.system.ki.value]; };
  check("Shining Evolution (3): hit, 1(bT) Ki a stack for as much Soak, Armored on; without the Ki, Armored lost for that attack",
    [await struck(300), await struck(base)], [[2 * base, -1, 2 * base], [0, 0, 0]]);
  check("its Soak among what being hit adds, named", CHAT.beingHitParts(shining(), being(), {}, { whileHitSoak: 8, whileHitSoakLabel: "Shining Evolution" }).soak, [{ label: "Shining Evolution", value: 8 }]);

  // --- Mastery, and what it is on
  const asp = (mastery, trait = "", splendid = false) => (actor => T.aspectsOf(T.transformationItems(actor).find(each => (each.system.transformationId === (splendid ? "splendid-evolution" : BE))), actor.items).map(each => each.id))(shining(trait, { mastery, splendid }));
  const has = (list, ...ids) => ids.map(id => list.includes(id));
  const watched = ["power-high", "weakening", "exhausting", "draining", "perfect-ki-control"];
  check("Mastered once, Power High lost; twice, Weakening, Exhausting and Draining, with Perfect Ki Control", [0, 1, 2].map(mastery => has(asp(mastery), ...watched)),
    [[true, true, true, true, false], [false, true, true, true, false], [false, false, false, false, true]]);
  check("Fury Incarnate (1): Raging and Innate State - on Splendid Evolution too, considered to be it", [asp(0, `${BE}-fury-incarnate`), asp(0, `${BE}-fury-incarnate`, true), asp(0)].map(list => has(list, "raging", "innate-state")),
    [[true, true], [true, true], [false, false]]);
  const { keywordChangesOf } = await import(modUrl("racial.mjs"));
  const mastered = shining("", { mastery: 1 }), target = Array.from(mastered.items).find(each => each.name === "Shining Evolution");
  check("Burning Brilliance's Keywords shown on Shining Evolution (3) to (6)", [...(keywordChangesOf(mastered).get(target.id) ?? new Map())].map(([n, [change]]) => [n, change.lose, change.gain]).sort((a, b) => a[0] - b[0]),
    [3, 4, 5, 6].map(n => [n, "Automatic", "Triggered"]));
  check("Splendid Form: Maximum the Overwhelm its Legendary Trait, a Brilliant Evolution Trait to choose; it is Brilliant Evolution for one's effects", [part(shining("", { splendid: true, over: 2 }), "wound", "Maximum the Overwhelm"),
    T.groupsOf(T.transformationItems(shining("", { splendid: true })).find(each => each.name === "Splendid Evolution")).map(group => [group.group, group.picks, group.offered.length]), T.inTransformationOf(shining("", { splendid: true }), BE)],
    [2 * tier, [[`${BE}-traits`, 1, 19]], true]);
  // Picked for it, an Evolution Trait had already: once (Double Dip).
  const picked = (...ids) => { const fighter = racial("overwhelming-fighter"), form = itemsOf(BE);
    return slotOf(being([...form, fighter, racial("perfect-warrior", { grantedBy: fighter._id }), ...ids.map(id => racial(id, { grantedBy: form[0]._id }))], { powerLevel: 26, life: { value: 9999 } }, "arcosian"), "defenseValue"); };
  const evolutions = [picked(), picked("perfect-warrior"), picked("bio-suit", "bio-suit")];
  check("Brilliant Plating (1): an Evolution Trait had already, picked for it too, counts once", evolutions, [tier, tier, tier]);
  // Chosen by itself.
  const chosen = async (...goes) => { const giver = racial("overwhelming-fighter"), actor = being([giver], { powerLevel: 26 }, "arcosian"); actor.createEmbeddedDocuments = (make => async (kind, data) => make(kind, data.map(each => ({ ...each }))))(actor.createEmbeddedDocuments.bind(actor));
    actor.deleteEmbeddedDocuments = async (kind, ids) => { for (const id of ids) actor.updateSource({ items: [{ _id: id, _delete: true }] }); const kept = actor.toObject().items.filter(each => !ids.includes(each._id)); actor.updateSource({ items: kept }, { recursive: false }); actor.reset(); };
    const out = []; await actor.createEmbeddedDocuments("Item", [racial(goes[0], { grantedBy: giver._id })]); await T.addTransformation(actor, BE);
    const now = () => Array.from(actor.items).map(each => each.flags?.["dbu-ttrpg"]?.sourceId).filter(id => getTrait(id ?? "")?.group === `${BE}-traits`); out.push(now()); return out; };
  check("the Brilliant Evolution Trait of what Overwhelming Fighter gave, chosen by itself as Brilliant Evolution is added", await chosen("ruler"), [[`${BE}-ruling-lord`]]);
  const legend = shining("", { over: 2, system: { ki: { value: 10 }, life: { value: 10 } } }); globalThis.ChatMessage = { getSpeaker: () => ({}), create: async () => null }; globalThis.Roll = class { constructor(formula) { this.formula = formula; } async evaluate() { this.total = 20; return this; } async toMessage() { said.push(this.formula); } };
  await CHAT.legendRealized(legend, { kiOnly: true });
  check("Resplendent Energy (2): 2d10(T) and no Power Level, Ki Points alone - with Maximum the Overwhelm (2)'s 2(bT) a stack", [said.at(-1), legend.system.ki.value - 10, legend.system.life.value], [`${2 * tier}d10`, 20 + 4 * base, 10]);
  // And what a Legend Realized sets off, it does (the owner's, 2026-12-23): Emperor (4)'s Overwhelm, Survivor (3)'s Plating, Fiendish Power (5) - all on its Moment.
  const setOff = async how => { const actor = shining("", { survivor: "power-plating", system: { ki: { value: 10 } } }), flags = actor.getFlag.bind(actor);
    await actor.createEmbeddedDocuments("Item", [racial("emperor"), { _id: rid(), name: "Plating", type: "gear", flags: { "dbu-ttrpg": { naturalArmor: true } }, system: { equipped: true, crafted: { kind: "apparel", breakLost: 1 } } }]);
    const automatic = REG.reactiveFor(actor).filter(entry => String(entry.program.blocks[0].moment) === "legend-realized").map(entry => entry.blockId);
    actor.getFlag = (scope, key) => (key === "automatic") ? automatic : flags(scope, key);
    await CHAT.legendRealized(actor, how); return [automatic.length, stacks(actor)[0], Array.from(actor.items).find(each => each.name === "Plating").system.crafted.breakLost]; };
  check("Resplendent Energy (2) sets off what a Legend Realized does, as one does", [await setOff({ kiOnly: true }), await setOff({})], [[2, 4, 0], [2, 4, 0]]);
  check("every effect answering Legend Realized does so on that Moment", getTraits().filter(trait => /\[triggered\/legend-realized/.test(trait.script ?? "")).map(trait => trait.id).sort(), ["emperor", "super-demon-fiendish-power", "survivor"]);
  const CH = read("module", "chat.mjs"), CB = read("module", "combat.mjs");
  check("wired: the Maneuver and Punching Down behind a knock-through or a Defeat, told to what answers it; the Damage Attribute halved; Strike against the Enemy, Wound against the Shaken",
    [CH.includes('dbuKnockedHow: { maneuverId: attack.maneuverId ?? "", punched: Boolean(own?.punchingDown) },'), (CB.match(/"knock-through", \{ \.\.\.how,/g) ?? []).length, (CB.match(/"defeat-opponent", \{ \.\.\.\(options\.dbuKnockedHow/g) ?? []).length,
      CH.includes("if (attack.technique?.halfDamageAttribute || attack.halfDamageAttribute) {"), CH.includes("...enemyStrikeParts(attacker, target), ...tacticianParts(attacker, target)"), CH.includes("...enemyParts(attacker, target), ...sufferingWoundParts(attacker, target),")],
    [true, 2, 2, true, true, true]);
}

// --- Formation, and Style of Formation with its Forms of Love (the owner's link, 2026-12-23) ---------------------------------------------------------
{
  const FO = "formation", LOVES = ["powerful-love", "wild-love", "striking-love"].map(id => `${FO}-${id}`);
  const loving = (love = "", { mastery = 0, stacks = 0, system = {}, style = false, pe = 0 } = {}) => {
    const form = style ? [...itemsOf("monster-form", { mastery: 9 }), ...itemsOf("style-of-formation")] : itemsOf(FO, { mastery });
    const items = form.filter(each => (each.type !== "racial") || !LOVES.includes(each.flags["dbu-ttrpg"].sourceId) || (each.flags["dbu-ttrpg"].sourceId === love));
    return being(items, { powerLevel: 22, ...(stacks ? { resources: { love: { stacks, max: 3 } } } : {}), ...(pe ? { characterPerks: [{ source: "x", lvl: 1, choice: "Attribute Addition", attributes: { personality: pe } }] } : {}), ...system });
  };
  const plain = loving().system, tier = plain.tierOfPower, base = plain.baseTierOfPower;
  const pe = actor => actor.system.attributes.personality.mod;
  const amiss = [];
  for (const love of ["", ...LOVES]) for (const style of [false, true]) for (const mastery of style ? [0] : [0, 1, 2]) for (const stacks of [0, 3])
    for (const error of loving(love, { style, mastery, stacks, system: stacks ? { conditions: { hyped: 1 } } : {} }).system.effects.errors ?? []) amiss.push(`${love} ${style} ${mastery} ${stacks}: ${JSON.stringify(error).slice(0, 140)}`);
  check("Formation and Style of Formation, each Form of Love, each Mastery, with and without Love: none of its effects failing", amiss, []);
  const asp = (love, options = {}) => (actor => T.aspectsOf(T.transformationItems(actor).find(each => each.system.transformationId === (options.style ? "style-of-formation" : FO)), actor.items)
    .map(each => `${each.id}${each.level ? ` ${each.level}` : ""}${each.params?.length ? ` ${each.params.join("/")}` : ""}`))(loving(love, options));
  check("a Form of Love's Aspects, on Style of Formation too; Source of Love's: Long Transformation M lower, Realization, Scaling M",
    [LOVES.map(love => ["armored", "high-speed", "perfect-ki-control"].filter(id => asp(love).includes(id))), ["armored", "high-speed", "perfect-ki-control"].filter(id => asp(LOVES[0], { style: true }).includes(id)),
      [0, 1, 2].map(mastery => asp("", { mastery }).filter(each => /^(long|real|scal)/.test(each)))],
    [[["armored"], ["high-speed"], ["perfect-ki-control"]], ["armored"], [["long-transformation 2"], ["long-transformation 1", "realization", "scaling 1"], ["realization", "scaling 2"]]]);
  const surgency = mastery => (actor => [part(actor, "surgency", "Power of Love"), Math.ceil((pe(actor) + mastery * tier) / 4)])(loving("", { mastery }));
  check("Power of Love (3): Surgency by a quarter of the Personality Modifier - M(T) higher with Source of Love (4)", [0, 1, 2].map(surgency).map(([got, due]) => got === due), [true, true, true]);
  const hyped = love => { const [on, off] = [{ conditions: { hyped: 1 } }, {}].map(system => loving(love, { system })); const source = getTrait(love)?.name ?? "Power of Love";
    return ["combatRolls", "damageReduction", "wound", "soakValue", "defenseValue", "awareness"].filter(key => part(on, key, source) && !part(off, key, source)); };
  check("while Hyped: Power of Love (4), each Form of Love's (2)", [hyped("").filter(key => key === "damageReduction"), ...LOVES.map(hyped)], [["damageReduction"], ["wound", "soakValue"], ["defenseValue"], ["awareness"]]);
  const { favoredDamage } = await import(modUrl("maneuvers.mjs"));
  const struck = mastery => { const actor = loving("", { mastery }); actor.system.attributes.personality.mod = 50; actor.system.attributes.force.mod = 10; const made = favoredDamage(actor, { foundation: "physical", profile: "simple" }); return [made.damageAttribute?.value, made.woundExtra?.[0]?.value ?? 0]; };
  check("the Personality Modifier as the Damage Attribute: Source of Love (4) M(T) higher, (5) M(T) on its Wound", [struck(0), struck(2)], [[50, 0], [50 + 2 * tier, 2 * tier]]);

  // --- Given Ki through an Empower
  const armed = (actor, moment) => { const ids = REG.reactiveFor(actor).filter(entry => (String(entry.program.blocks[0].moment) === moment) && (entry.program.blocks[0].mode === "triggered")).map(entry => entry.blockId);
    const flag = actor.getFlag.bind(actor); actor.getFlag = (scope, key) => (key === "automatic") ? ids : flag(scope, key); return actor; };
  const giver = being(), given = async (actor, ki, more = {}) => { await RT.fireMoment(armed(actor, "empowered"), "empowered", { allyUuid: giver.uuid, given: ki, actionsSpent: 2, ...more }, { quiet: true }); return actor; };
  const [enough, short, minion] = [await given(loving("", { mastery: 2, system: { life: { value: 5 } } }), 999), await given(loving("", { mastery: 2, system: { life: { value: 5 } } }), 1), await given(loving(), 999, { minion: true })];
  check("Storm of Love (1): a stack of Love for each Action spent on it, none from a Minion's; Faith in Love (2): the Personality Modifier in Life Points for one of as many Ki Points",
    [enough.system.resources.love?.stacks, short.system.resources.love?.stacks, minion.system.resources.love?.stacks ?? 0, enough.system.life.value - 5 === pe(enough) + 2 * tier, short.system.life.value], [2, 2, 0, true, 5]);
  check("Power of Love (6): the giver's Combat Rolls a quarter of it higher, one clock for all of it", [giver.system.conditions["power-of-love-mark"] > 0, giver.system.timed.filter(each => each.key === "power-of-love-mark").length > 0], [true, true]);
  const D = await import(modUrl("durations.mjs"));
  game.combat.combatant = null;
  await D.edgeReached(giver, D.EDGES.END);
  check("gone whole as it runs out", giver.system.conditions["power-of-love-mark"] ?? 0, 0);
  const offered = loving(); check("Power of Love (7): Hype or Power Up on that Empower's card, for as many Ki Points", [CHAT.empoweredOffers(offered, pe(offered)).map(each => each.maneuverId), CHAT.empoweredOffers(offered, pe(offered) - 1)], [["hype", "power-up"], []]);

  // --- Love spent
  const cut = async (countered, stacks = 2) => { const actor = loving(LOVES[0], { stacks }); const [entry] = REG.reactiveFor(actor).filter(each => String(each.program.blocks[0].moment) === "damage-cut");
    const made = await CHAT.fireChosen(actor, "damage-cut", { damage: 90, countered }, [entry.blockId]); return [(made?.slots?.["damage.cut"]?.add ?? 0) === (countered ? 0 : pe(actor)), actor.system.resources.love?.stacks ?? 0]; };
  check("Powerful Love (4): a stack of Love, that Damage the Personality Modifier less - not where a Counter Maneuver answered it", [await cut(false), await cut(true)], [[true, 1], [true, 2]]);
  const charged = loving(LOVES[0], { stacks: 3 }), attack = { attackingManeuver: true, maneuver: { id: "x", attacking: true } };
  const [box] = REG.reactiveFor(charged).filter(each => (String(each.program.blocks[0].moment) === "declare-maneuver") && (each.program.blocks[0].mode === "triggered"));
  check("Powerful Love (3): as many Energy Charges as asked, in the window's preview; spent as it is declared", [CHAT.declarationMomentPreview(charged, attack, { answers: { [`trigger-${box.blockId}`]: true, stackCharges: 2 }, entries: [box] }).charges,
    await CHAT.stackCharges(charged, { "stackCharges.love": { set: 3, parts: [] } }, 2), charged.system.resources.love.stacks], [2, 2, 1]);
  const swell = async (stacks, options = {}) => { const actor = loving("", { stacks, ...options }), before = pe(actor); const [entry] = REG.reactiveFor(actor).filter(each => (String(each.program.blocks[0].moment) === "power") && (each.sourceName === "Storm of Love"));
    await CHAT.fireChosen(actor, "power", {}, [entry.blockId]); actor.reset(); return (pe(actor) - before) / tier; };
  check("Storm of Love (6): 1(T) for each stack of Love, no more than its Attribute Modifier Bonus", [await swell(3), await swell(1)], [1, 1]);

  // --- The Battle Uniform, and Long Transformation for Love
  const uniform = (actor, id) => T.battleUniformOf(T.transformationItems(actor).find(each => each.system.transformationId === id), actor.items);
  const both = mastery => being([...itemsOf(FO, { active: false, mastery }), ...itemsOf("monster-form", { mastery: 9 }), ...itemsOf("style-of-formation")]);
  check("the Battle Uniform: Grade 5 and Resolute Belief with Faith in Love - Style of Formation's the same as Formation's, had or not",
    [uniform(loving(), FO), uniform(loving("", { mastery: 2 }), FO).split(" | ").slice(2), uniform(loving("", { style: true }), "style-of-formation") === uniform(loving(), FO), uniform(both(2), "style-of-formation").split(" | ")[2], uniform(both(0), "style-of-formation").split(" | ")[2]],
    ["Battle Uniform | standard-clothing | 4 | lovely-clothes; durable; combat-ready", ["5", "lovely-clothes; durable; combat-ready; resolute-belief"], true, "5", "4"]);
  const long = mastery => (actor => T.longForStacks(T.transformationItems(actor)[0], actor.items))(loving("", { mastery }));
  check("Source of Love (3): up to M levels of Long Transformation taken on, for Love", [long(0), [long(1), long(2)].map(each => [each?.name, each?.label, each?.most])], [null, [["love", "Love", 1], ["love", "Love", 2]]]);
  const CH = read("module", "chat.mjs"), UM = read("module", "use-maneuver.mjs");
  check("wired: an Exploit undone gives back the Counter Action it took, and a cancelled attack asks no defence",
    [CH.includes("{ exploitPaidBy: counterBy } : {}), exploitCounter: Math.max(0,"), CH.includes("exploitCounter: Number(offer.exploitCounter) || 0,"), CH.includes("...(exploitCounter ? { exploitCounter } : {}),"), CH.includes("if (attack?.icCancelled && !attack.result) return;")], [true, true, true, true]);
  check("wired: the Exploit undone on its card, the Dodge and the Strike again for Love, the Called Shot for Love, the Ally's Empower",
    [CH.includes("    exploitUndoneButtons(message, container, attack);\n"), CH.includes('slotForStacks(slots, "dodge.rerollFor")'), CH.includes('slotForStacks(slots, "strike.rerollFor")'), UM.includes('key.startsWith("calledShot.forStack.")'), CH.includes("if (offer.empowerAs) {")],
    [true, true, true, true, true]);
}

// --- Demon God, and Branded (the owner's link, 2026-12-23) -------------------------------------------------------------------------------------------
{
  const DG = "demon-god", TOOL = "demon-god-danger-of-the-demon-god";
  const G = await import(modUrl("gear.mjs")), R = await import(modUrl("racial.mjs")), K = await import(modUrl("conditions.mjs"));
  const [foe, other] = [being(), being()];
  const token = actor => ({ id: actor.id, actor, x: 0, y: 0, document: { id: actor.id } });
  const demon = (mastery = 0, system = {}) => { const actor = being(itemsOf(DG, { mastery }), system); return actor; };
  const scene = async (branded, act) => {
    await K.setCondition(foe, "branded", branded ? 1 : 0, { ended: true });
    return act();
  };
  const amiss = [];
  const seen = {};
  for (const mastery of [0, 1, 2]) for (const branded of [false, true]) await scene(branded, () => {
    const actor = demon(mastery);
    canvas.tokens.placeables = [actor, foe, other].map(token);
    actor.reset();
    for (const error of actor.system.effects.errors ?? []) amiss.push(`${mastery} ${branded}: ${JSON.stringify(error).slice(0, 160)}`);
    seen[`${mastery} ${branded}`] = [slotOf(actor, "dice.extra.category"), slotOf(actor, "charges.category")];
  });
  check("Demon God, each Mastery, with and without a Branded Opponent: none of its effects failing", amiss, []);
  check("a Branded Opponent: the Extra Dice 2 Categories higher (4), Stabilized Demon God (2)'s Energy Charges M", seen,
    { "0 false": [0, 0], "0 true": [2, 0], "1 false": [0, 0], "1 true": [2, 1], "2 false": [0, 0], "2 true": [2, 2] });
  const own = mastery => (actor => T.aspectsOf(T.transformationItems(actor)[0], actor.items).map(each => `${each.id}${each.level ? ` ${each.level}` : ""}`))(demon(mastery));
  check("its Aspects: Draining gone with the first Mastery Trait, Natural with the second", [0, 1, 2].map(own).map(list => [list.includes("draining 2"), list.some(each => /^draining/.test(each)), list.includes("natural 1"),
    list.includes("god-ki"), list.includes("difficult 1")]), [[true, true, false, true, true], [false, false, false, true, true], [false, false, true, true, true]]);
  check("its Battle Uniform", T.battleUniformOf(T.transformationItems(demon())[0], demon().items), "Battle Uniform | combat-clothing | 5 | divine-apparel; enchanted; dressed-for-violence; demonic-violence");

  // --- Branded
  const base = foe.system.baseTierOfPower;
  const marked = being([], { conditions: { branded: 1 } });
  check("Branded: Combat Rolls and Soak Value 1(bT) lower", ["strike", "dodge", "wound", "soakValue"].map(key => part(marked, key, "Branded")), [-base, -base, -base, -base]);
  const me = demon(2);
  canvas.tokens.placeables = [me, foe, other].map(token);
  await scene(true, async () => {
    check("(2): no effect takes it off an Opponent; its own end does", [await K.setCondition(foe, "branded", 0), foe.system.conditions.branded, await K.setCondition(foe, "branded", 0, { ended: true }), foe.system.conditions.branded ?? 0],
      [false, 1, true, 0]);
  });

  await scene(true, async () => {
    const card = { getFlag: () => null, setFlag: async () => {} };
    globalThis.ChatMessage ??= { create: async () => ({}), getSpeaker: () => ({}) };
    await CHAT.undoWinEffects({ ...card, update: async () => {} }, { winEffects: {} }, "challenger", { conditions: { branded: 1 }, clockOn: "", source: "x" }, me, foe).catch(error => said.push(String(error)));
    check("a Clash won, rerolled and lost: its Branded goes, kept on them or not", foe.system.conditions.branded ?? 0, 0);
  });

  // --- Against one
  await scene(true, () => {
    me.reset();
    const at = targets => CHAT.attackPreview(me, { foundation: "energy", profile: "simple", targets: targets.map(actor => ({ uuid: actor.uuid, name: actor.name })) });
    const dice = shown => ["strike", "wound"].map(kind => shown[kind].parts.filter(part => part.dice).map(part => part.dice === (me.system.dice[kind === "strike" ? "extraStrike" : "extraWound"] ?? me.system.dice.extra).formula));
    check("(3): the Extra Dice once more on the Strike and the Wound at a Branded Opponent, not at another; at both, rolled apart", [dice(at([foe])), dice(at([other])), dice(at([foe, other]))],
      [[[true], [true]], [[], []], [[], []]]);
  });
  await scene(true, async () => {
    const roll = globalThis.Roll; globalThis.Roll = class { constructor(formula) { this.formula = formula; } async evaluate() { this.total = 7; return this; } };
    const apart = others => CHAT.sufferingDiceApart(me, others, "strike");
    check("rolled once, for the Branded alone - none apart where everyone is, or nobody", [(await apart([foe, other])).map(each => [each.uuids, each.part.value]), await apart([foe]), await apart([other])], [[[[foe.uuid], 7]], [], []]);
    globalThis.Roll = roll;
  });
  const { formulaHtml } = await import(modUrl("breakdown.mjs"));
  check("shown among the dice, not in the bonus", formulaHtml({ base: "1d10", dice: [], parts: [{ label: "Flat", value: 3 }, { label: "Again", value: 0, dice: "1d8" }] }).replace(/<[^>]*>/g, ""), "1d10 + 1d8 + 3");

  // --- Devilish Divinity
  const uses = mastery => REG.reactiveFor(demon(mastery)).filter(entry => (entry.program.blocks[0].moment === "start-of-turn") && entry.program.blocks[0].budget?.encounter).map(entry => entry.program.blocks[0].budget.encounter);
  check("(6) 1 + M times an Encounter; Terror (7) once", [0, 1, 2].map(uses), [[1, 1], [1, 2], [1, 3]]);
  const paying = async mastery => { const actor = demon(mastery, { divineKi: { value: 40, filled: true } }); const [entry] = REG.reactiveFor(actor).filter(each => (each.program.blocks[0].moment === "start-of-turn") && /enterStateSpared/.test(JSON.stringify(each.program)));
    const before = actor.system.divineKi.value; await CHAT.fireChosen(actor, "start-of-turn", {}, [entry.blockId]); return [(before - actor.system.divineKi.value) / actor.system.baseTierOfPower, actor.system.states.surging ?? 0]; };
  check("for 6(bT) Divine Ki Points, M(bT) fewer: the Surging State", [await paying(0), await paying(2)], [[6, 1], [4, 1]]);
  const declared = (paid, id = "x") => CHAT.declarationMomentPreview(me, { attackingManeuver: true, divinePaid: paid, targets: [foe], maneuver: { id, attacking: true, tags: (id === "s") ? ["signature"] : [], signature: id === "s" } });
  check("(3) Divine Ki for its Ki Point Cost: 1 on the Natural Result of its Strike and Wound", [declared(true).naturalUp, declared(false).naturalUp ?? 0], [1, 0]);

  // --- Healthy "for all of your effects": none to count either (Last Brilliance's `threshold.depth`)
  const { effectDepth: depthOf, effectThreshold: thresholdOf } = await import(modUrl("custom-buffs.mjs"));
  const { compile: compiled } = await import(modUrl("effects/parser.mjs"));
  const truly = compiled("[passive]\nif (trulyHealthy) {\n    strike += 1;\n}").program.blocks[0].statements[0];
  const trulyOf = data => COND.evaluate(truly.test ?? truly.condition ?? truly.when, { data, errors: [] });
  const hurt = (slots, superior = 0) => ({ threshold: { key: "injured", depth: 2 }, states: { superior }, effects: { slots } });
  check("the Health Thresholds they are below, for their effects: 2 at Injured; none as Healthy; as Healthy too in Superior (Divine Physique (3)), the 2 still - and not truly Healthy", [[{}], [{ "threshold.asHealthy": true }], [{ "threshold.healthyInSuperior": true }, 1]]
    .map(args => [depthOf(hurt(...args)), thresholdOf({ system: hurt(...args) }), trulyOf(hurt(...args))]), [[2, "injured", false], [0, "healthy", true], [2, "injured", false]]);

  // --- Heart of Courage (5): none counted for an Opponent's effects - a mark, no Combat Condition, still
  const brave = conditions => ({ uuid: "Actor.brave", system: { conditions, effects: { slots: {} } } });
  check("suffering from it, for an Opponent's effects: not while Heart of Courage lasts; for their own and with nobody asking, yes", [COND.suffers(brave({ branded: 1 }), "branded", me), COND.suffers(brave({ branded: 1, "courage-mark": 1 }), "branded", me),
    COND.suffers(brave({ branded: 1, "courage-mark": 1 }), "branded"), COND.suffers(brave({ "love-struck": 2, "courage-mark": 1 }), "love-struck", me), COND.suffers(brave({}), "branded", me)], [true, false, true, true, false]);

  // --- A Critical Result a roll is turned into, or out of (Devilish Divinity (4))
  const eager = demon(0), scoring = REG.reactiveFor(eager).filter(entry => entry.program.blocks[0].moment === "critical-scored").map(entry => entry.blockId), flagOf = eager.getFlag.bind(eager);
  eager.getFlag = (scope, key) => (key === "automatic") ? scoring : flagOf(scope, key);
  const turned = (before, after, kind, more = {}) => CHAT.criticalTurned({ attackerUuid: eager.uuid, energyCharges: 2, foundation: "energy", ...more }, eager, { outcome: before }, { outcome: after }, kind);
  check("a roll turned into a Critical Result: the Energy Charge, on the attack for a Strike, once; turned out of it, off", [await turned("", "critical", "strike"), await turned("", "critical", "strike", { criticalCharged: true }), await turned("critical", "critical", "strike"),
    await turned("", "critical", "wound"), await turned("critical", "", "strike", { criticalCharged: true }), await turned("critical", "", "strike"), await turned("", "critical", "strike", { attackerUuid: "Actor.other" })],
    [{ strikeWasCritical: true, criticalCharged: true, energyCharges: 3 }, { strikeWasCritical: true }, {}, { criticalCharged: true }, { criticalCharged: false, energyCharges: 1 }, {}, {}]);

  // --- The Divine Tool
  const { UNSPENT } = RT;
  const file = getTrait(TOOL);
  check("Danger of the Demon God (3): a design of its own, Grade 5, its Qualities in no Slot", [file.grantsWeaponDesign, Number(file.grantsWeaponGrade), String(file.grantsWeaponQualities)], [true, 5, "spiritual-weapon,warding-weapon,demon-edge"]);
  me.items.delete ??= () => {};
  const tools = actor => Array.from(actor.items).filter(item => item.flags?.["dbu-ttrpg"]?.design === TOOL);
  const first = await R.drawDesign(me, TOOL);
  const [tool] = tools(me);
  check("(5) in hand, whole and not Integrated; unspent while it is", [first === UNSPENT, tool.system.equipped, tool.system.integrated, tool.system.crafted.grade, tool.system.crafted.qualities.map(each => [each.id, each.free]), await R.drawDesign(me, TOOL) === UNSPENT],
    [false, true, false, 5, [["spiritual-weapon", true], ["warding-weapon", true], ["demon-edge", true]], true]);
  await tool.update({ "system.equipped": false, "system.crafted.lifeLost": 9, "system.crafted.destroyed": true });
  await R.drawDesign(me, TOOL);
  check("destroyed: a copy whole again, the one there is", tools(me).map(item => [item.system.equipped, item.system.crafted.lifeLost, item.system.crafted.destroyed]), [[true, 0, false]]);
  const twin = worked(new TestActor({ ...me.toObject(), _id: rid(), name: "Twin" }));
  actors.contents = [me, twin];
  await tools(me)[0].update({ "system.equipped": false });
  await R.drawDesign(me, TOOL);
  check("a twin's own left alone - a Fission's other half, a duplicate, another token of it: the same Items' ids", [tools(twin).length, tools(me)[0].system.equipped], [1, true]);
  delete actors.contents;
  me.reset();
  const wielded = (actor, item) => G.weaponAttack(item, actor, { profile: "simple", target: foe, getTrait });
  const [mine, bare] = [wielded(me, tools(me)[0]), wielded(being(), tools(me)[0])];
  check("(4) no Weapon Penalty; Demon Edge's 6 against the Branded while Devilish Divinity (2) is in effect - neither for another", [mine, bare].map(each => [each.strike.some(part => part.label === "Weapon Penalty"), each.criticalVs]),
    [[false, { branded: 6 }], [true, {}]]);
  const CH = read("module", "chat.mjs");
  check("wired: a Strike Roll made again as the first was asked for - Homing, Focused Strike, Majin Mishaps, the Additional Strikes", [(CH.match(/strikeAgain\(attacker, attack, /g) ?? []).length, (CH.match(/\.\.\.again\.rules,/g) ?? []).length,
    (CH.match(/\.\.\.again\.lent/g) ?? []).length, CH.includes("    ...rules\n  };")], [5, 3, 4, true]);
  check("wired: a Critical Result's Energy Charge on the attack, once; Demon Edge on both rolls; Broken in Branded's place", [CH.includes("criticalCharge: attack.criticalCharged ?"), CH.includes("...(strike.criticalCharged ? { criticalCharged: true, energyCharges:"),
    (CH.match(/\)\(sharpTarget\(attacker, attack, /g) ?? []).length, CH.includes("? [either] : named;"),
    (CH.match(/\.\.\.apart\.filter\(each => each\.uuids\.includes\(/g) ?? []).length], [true, true, 2, true, 2]);
  // --- Demonic Violence: the piece's own Bonus while an Opponent is Branded, and what reads it
  const dressed = async branded => scene(branded, () => { const { craftedItemFrom, composeEffects } = G; const data = craftedItemFrom("apparel", me, getTrait);
    Object.assign(data.system.crafted, { category: "combat-clothing", grade: 5, qualities: ["divine-apparel", "enchanted", "dressed-for-violence", "demonic-violence"].map(id => ({ id })) });
    data.system.crafted.effects = composeEffects(data.system.crafted, "", { getTrait }); data.system.equipped = true; data.system.layer = "top";
    const actor = being([data]); canvas.tokens.placeables = [actor, foe].map(token); actor.reset();
    return ["soakValue", "strike", "wound"].map(key => (actor.system.effects.slots[key]?.parts ?? []).filter(each => /Enchanted|Violence/.test(each.source)).reduce((sum, each) => sum + each.value, 0)); });
  const [quiet, violent] = [await dressed(false), await dressed(true)];
  check("Demonic Violence: 1(bT) more on the piece's Bonus with a Branded Opponent - Enchanted's Soak, Dressed for Violence's Strike (half, rounded up) and Wound",
    [quiet, violent], [[4 * base, 2 * base, 4 * base], [5 * base, Math.ceil(5 * base / 2), 5 * base]]);
  canvas.tokens.placeables = [];
}

// --- The seven the Evolved Stages waited on (dbu-rpg.com, read at the owner's word, 2026-12-23) --------------------------------------------------------
{
  const res = held => ({ resources: Object.fromEntries(Object.entries(held).map(([key, stacks]) => [key, { stacks, max: 99 }])) });
  const inIt = (id, { mastery = 0, system = {}, grade = 1, extra = [], race } = {}) => being([...itemsOf(id, { mastery, grade }), ...extra], system, race);
  const itemOf = (actor, id) => T.transformationItems(actor).find(each => each.system.transformationId === id);
  const asp = (actor, id) => T.aspectsOf(itemOf(actor, id), actor.items).map(each => `${each.id}${each.level ? ` ${each.level}` : ""}`);
  const amiss = [];
  const [neko, blood, cells] = ["neko-majin-dama", "dormant-saiya-power", "saiyan-genes"].map(id => (trait => ({ _id: rid(), name: trait.name, type: "racial",
    flags: { "dbu-ttrpg": { sourceId: id } }, system: { script: trait.script ?? "" } }))(getTrait(id)));
  for (const [id, most, extra, held] of [["descended-super-saiyan", 1, [blood], { warriorblood: 2 }], ["bio-super-saiyan", 1, [cells], { battlecreation: 2, adaptation: 4 }],
    ["super-neko-majin", 1, [neko], { damacharge: 2, power: 2 }], ["dark-ki", 2, [], { evilpoints: 20 }], ["tuffleization", 0, [], {}]])
    for (let mastery = 0; mastery <= most; mastery++) for (const grade of (id === "dark-ki") ? [1, 2, 3] : [1])
      for (const error of inIt(id, { mastery, grade, extra, system: res(held) }).system.effects.errors ?? []) amiss.push(`${id} ${mastery}: ${JSON.stringify(error).slice(0, 140)}`);
  const unique = (stage, form, mastery, held) => being([...itemsOf(form, { mastery: 2 }), ...itemsOf(stage, { mastery })], res(held));
  for (const mastery of [0, 1]) for (const error of unique("true-brilliant-evolution", "brilliant-evolution", mastery, { overwhelm: 2, overmaximum: 1 }).system.effects.errors ?? []) amiss.push(`true-brilliant-evolution ${mastery}: ${JSON.stringify(error).slice(0, 140)}`);
  check("each of them, each Mastery and Grade: none of its effects failing", amiss.filter(each => !/not something this character has/.test(each)), []);
  check("the Masteries' Aspects: Draining gone with each one's own, Dark Ki Graded", [asp(inIt("descended-super-saiyan"), "descended-super-saiyan").filter(each => /drain|exhaust/.test(each)).length,
    asp(inIt("descended-super-saiyan", { mastery: 1 }), "descended-super-saiyan").filter(each => /drain|exhaust/.test(each)).length, asp(inIt("bio-super-saiyan", { mastery: 1 }), "bio-super-saiyan").filter(each => /drain|power-high/.test(each)).length,
    asp(inIt("super-neko-majin", { mastery: 1 }), "super-neko-majin").filter(each => /drain|power-high/.test(each)), [0, 1].map(mastery => asp(inIt("dark-ki", { mastery }), "dark-ki").includes("graded"))], [2, 0, 0, ["power-high 2"], [false, true]]);
  check("each a Variant with what it does not replace", ["descended-super-saiyan", "bio-super-saiyan", "super-neko-majin", "dark-ki"].map(id => T.traitFilesFor(T.transformationFile(id)).map(trait => trait.name)),
    [["Awoken Saiya Power", "Golden Power", "One with Saiya Power"], ["Mixed S-Cells", "Golden Power", "Mastered Saiyan Cells"],
      ["I’m Shining!!", "Golden Power", "Mastered Mimicry"], ["Disorientating Darkness", "Power of Evil", "Dark Power Rising", "The Scary Second Level", "The Terrifying Third Level"]]);
  const { resourceLimits } = await import(modUrl("effects/traits.mjs"));
  const bt = being().system.baseTierOfPower, tier = being().system.tierOfPower;
  check("Dark Ki's Evil Points at most: 9(bT), and 10, 12, 15(bT) by Grade once Mastered; Unleashed's 3(bT) more; its Force and Magic by Grade, its Insight with the second Mastery",
    [[0, 1], [1, 1], [1, 2], [2, 3]].map(([mastery, grade]) => (actor => [resourceLimits(actor).evilpoints / bt, T.bonusesOf(itemOf(actor, "dark-ki")).force.coefficient, T.bonusesOf(itemOf(actor, "dark-ki")).insight?.coefficient ?? 0])(inIt("dark-ki", { mastery, grade }))),
    [[9, 1, 0], [10, 1, 0], [12, 2, 0], [15, 3, 1]]);
  const surg = (id, held, extra) => part(inIt(id, { system: res(held), extra }), "surgency", getTrait(id === "bio-super-saiyan" ? "bio-super-saiyan-mixed-s-cells" : "descended-super-saiyan-awoken-saiya-power").name) / tier;
  check("Surgency 1(T) a stack of Warrior Blood, of Battle Creation", [surg("descended-super-saiyan", { warriorblood: 2 }, [blood]), surg("bio-super-saiyan", { battlecreation: 2 }, [cells])], [2, 2]);
  check("I'm Shining!!: S + 1 Dama Charges", resourceLimits(inIt("super-neko-majin", { extra: [neko] })).damacharge, 2);

  // --- Gained, and spent
  const auto = actor => { const ids = REG.reactiveFor(actor).filter(entry => entry.program.blocks[0].mode === "triggered").map(entry => entry.blockId); const flag = actor.getFlag.bind(actor); actor.getFlag = (scope, key) => (key === "automatic") ? ids : flag(scope, key); return actor; };
  const shining = mastery => auto(inIt("super-neko-majin", { mastery, extra: [neko], system: { life: { value: 50 }, ki: { value: 10 } } }));
  const back = async (mastery, moment) => { const actor = shining(mastery), quarter = Math.ceil(actor.system.surgency / 4); await RT.fireMoment(actor, moment, {}, { quiet: true });
    return [actor.system.resources.damacharge?.stacks ?? 0, (actor.system.life.value - 50) / quarter]; };
  check("a Dama Charge at the start of a Combat Round; Mastered Mimicry (5) a quarter of the Surgency for it, (6) twice that at a Health Threshold", [await back(0, "start-of-round"), await back(1, "start-of-round"), (await back(1, "threshold"))], [[1, 0], [1, 1], [1, 2]]);
  const fed = inIt("dark-ki", { system: { ...res({ evilpoints: 1 }), life: { value: 100 } } });
  await CHAT.lifeForStacks(fed, "evilpoints", 3, true);
  check("Life Points for as many Evil Points", [100 - fed.system.life.value, fed.system.resources.evilpoints.stacks], [3 * bt, 1 + 3 * bt]);
  const raged = inIt("dark-ki", { mastery: 1, system: { ...res({ evilpoints: 1 }), states: { raging: 1 }, timed: [{ kind: "state", key: "raging", edge: "encounter", source: "Disorientating Darkness", transformation: "x", levels: 1 }] } });
  await CHAT.upkeepWhileIn(raged, "raging", "evilpoints", 3 * bt, { name: "Disorientating Darkness" });
  check("the Raging State left where its Evil Points are not there", [raged.system.states.raging ?? 0, raged.system.timed.length], [0, 0]);

  const held = REG.reactiveFor(inIt("dark-ki", { system: { ...res({ evilpoints: 30 }), states: { raging: 1 } } })).filter(entry => /raging/.test(JSON.stringify(entry.program)))
    .map(entry => [entry.program.blocks[0].moment, entry.program.blocks[0].modifiers?.effect ?? 0]);
  check("what keeps the Raging State is a block of the same effect", held, [["power", 6], ["start-of-round", 6]]);
  const usesAfter = (stage, moment, index, per) => { const actor = stage === "dark-ki" ? inIt("dark-ki") : on(stage); const block = REG.reactiveFor(actor).find(entry => (entry.program.blocks[0].moment === moment) && !entry.program.blocks[0].budget?.[per] && (entry.program.blocks[0].modifiers?.effect === index));
    actor.updateSource({ system: { talentUses: { [per]: [block.blockId] } } }); actor.reset();
    return REG.reactiveFor(actor).filter(entry => (entry.program.blocks[0].modifiers?.effect === index) && entry.program.blocks[0].budget?.[per]).every(entry => entry.available); };
  check("and takes none of its uses: Dark Ki's Raging State each Combat Round, Prismatic Light (5)'s Counter Action", [usesAfter("dark-ki", "start-of-round", 6, "encounter"), usesAfter("resplendent-watcher", "start-of-round", 5, "round")], [true, true]);
  check("wired: a Surge priced in stacks takes them", read("module", "use-maneuver.mjs").includes("if (stack) await (await import(\"./chat.mjs\")).spendStacks(actor, stack, Number(many) || 1);"), true);

  // --- True Brilliant Evolution, Superior Demon God
  const over = (mastery, held) => unique("true-brilliant-evolution", "brilliant-evolution", mastery, held);
  check("True Brilliant Evolution: Over-Maximum 3 at most, Combat Rolls with one, a Signature Technique's Ki; its Mastery 2 Categories", [resourceLimits(over(0, {})).overmaximum, part(over(0, { overmaximum: 1 }), "strike", "Perfect Evolution") / tier,
    part(over(0, {}), "signature.kiCost", "Perfect Evolution") / tier, [0, 1].map(mastery => part(over(mastery, {}), "dice.extra.category", "Over the Over"))], [3, 1, -1, [0, 2]]);
  const controlled = more => being([...itemsOf("brilliant-evolution", { mastery: 2 }), ...itemsOf("true-brilliant-evolution"), ...more], {}, "arcosian");
  check("Perfect Ki Control on a Signature Technique: 2(T) by Perfect Evolution (2), 4(T) with Refined Control (2)'s doubling beside it - 2(T) on any other attack", [[], itemsOf("master-of-ki")].map(controlled)
    .map(actor => ["attack.kiCost", "signature.kiCost"].map(key => slotOf(actor, key) / actor.system.tierOfPower)), [[-1, -1], [-2, -2]]);
  const [foe] = [being([], { conditions: { branded: 1 } })];
  const demon = being([...itemsOf("demon-god", { mastery: 2 }), ...itemsOf("superior-demon-god")]);
  canvas.tokens.placeables = [demon, foe].map(actor => ({ id: actor.id, actor, x: 0, y: 0, document: { id: actor.id } }));
  demon.reset();
  check("Superior Demon God, an Opponent Branded: Damage Reduction, Greater Dice; Danger of the Demon God's Clashes, the Divine Tool's Natural Result", [part(demon, "damageReduction", "Ascension of a Demon God") / tier, slotOf(demon, "dice.greater.category"),
    slotOf(demon, "clash.through.danger-of-the-demon-god") / tier, slotOf(demon, "weapon.designNatural")], [1, 1, 1, 1]);
  canvas.tokens.placeables = [];
  check("given by the Mastery Trait that says so", ["demon-god-demon-god-redux", "brilliant-evolution-true-brilliance"].map(id => String(getTrait(id).grantsTransformation)), ["superior-demon-god", "true-brilliant-evolution"]);

  // --- The owner's of 2026-12-23: nothing past its most once what allowed it is gone; Life Points spent to the last
  const marked = over(1, { overwhelm: 20, overmaximum: 9 }), limitsOf = actor => ["overwhelm", "overmaximum"].map(key => resourceLimits(actor)[key]);
  await (await import(modUrl("conditions.mjs"))).setCondition(marked, "over-the-over-mark", 1);
  await CHAT.holdToMost(marked);
  const during = ["overwhelm", "overmaximum"].map(key => marked.system.resources[key].stacks);
  await (await import(modUrl("conditions.mjs"))).setCondition(marked, "over-the-over-mark", 0);
  await CHAT.holdToMost(marked);
  check("Over the Over (4): no limit while it lasts, then down to the most", [during, ["overwhelm", "overmaximum"].map(key => marked.system.resources[key].stacks)], [[20, 9], limitsOf(marked)]);
  const last = inIt("dark-ki", { system: { life: { value: 5 } } });
  await CHAT.lifeForStacks(last, "evilpoints", 3, true);
  check("Disorientating Darkness (5): the last Life Point too - Defeated", [last.system.life.value, last.system.resources.evilpoints.stacks, last.system.defeated], [0, 5, true]);
  const HK = read("module", "dbu-ttrpg.mjs");
  check("wired: as a mark, a State, a Transformation, a Health Threshold or a Trait goes", [HK.includes('["conditions", "states", "life"].some(key => key in changes.system)) holdSoon(actor, userId);'), HK.includes('["active", "grade", "mastery", "stacks"].some('),
    HK.includes('if (["transformation", "racial", "talent"].includes(item.type) && item.parent) holdSoon(item.parent, userId);')], [true, true, true]);

  // --- The Tier of Power Limit (the owner's, 2026-12-23): the Extra Dice one additional time at most
  const fight = actor => ["strike", "wound"].map(kind => { const shown = CHAT.attackPreview(actor, { foundation: "energy", profile: "simple", targets: [{ uuid: foe.uuid, name: "x" }] })[kind];
    return [...shown.dice, ...shown.parts.filter(part => part.dice)].filter(each => /^Extra [Dd]ice|again/.test(each.label) || (each.formula === actor.system.dice.extra.formula)).length; });
  const golden = (...ids) => { const actor = being(ids.flatMap(id => itemsOf(id))); canvas.tokens.placeables = [actor, foe].map(each => ({ id: each.id, actor: each, x: 0, y: 0, document: { id: each.id } })); actor.reset(); return actor; };
  check("the Tier of Power Extra Dice: once, once more with Super Saiyan Form, no more with Super Tuffle's as well", [fight(golden()), fight(golden("super-saiyan-1")), fight(golden("super-saiyan-1", "super-tuffle"))], [[1, 1], [2, 2], [2, 2]]);
  check("Demon God's against a Branded Opponent: one of them, not one more past Super Tuffle's", [fight(golden("demon-god")), fight(golden("demon-god", "super-tuffle"))], [[2, 2], [2, 2]]);
  const kill = being([], { conditions: { "instant-kill-supreme-mark": 1 } });
  canvas.tokens.placeables = [];
  check("Instant Kill's 2 ignore the limit", fight(kill), [3, 3]);

  const { giveMasteryGrants } = await import(modUrl("racial.mjs"));
  const reached = async (form, mastery) => { const actor = being(itemsOf(form, { mastery })); await giveMasteryGrants(actor, T.transformationItems(actor)[0]); await giveMasteryGrants(actor, T.transformationItems(actor)[0]); return T.transformationItems(actor).map(each => each.system.transformationId).slice(1); };
  check("the Evolved Stage given as that Mastery is reached, once - not before", [await reached("demon-god", 1), await reached("demon-god", 2), await reached("brilliant-evolution", 1), await reached("brilliant-evolution", 2)],
    [[], ["superior-demon-god"], [], ["true-brilliant-evolution"]]);

  // --- What each asks of whoever has it
  const holder = (race, ids, rest = {}) => being(ids.map(id => { const trait = getTrait(id); return { _id: rid(), name: trait.name, type: "racial", flags: { "dbu-ttrpg": { sourceId: id } }, system: { factor: trait.owner && (trait.kind === "factors") ? trait.owner : "" } }; }), rest, race);
  const asks = (id, actor) => T.requirementsUnmet(actor, T.transformationFile(id), [actor.system.race]).replace(/,? ?Tier of Power \d\+/, "");
  check("what each asks, told as it is: a Demon or a Demon Clansman, an Earthling with Saiyan Ancestry, a Bio-Android with Saiyan Genes, a Neko Majin", [asks("demon-god", holder("demon", [])), asks("demon-god", holder("saiyan", ["heart-of-evil"])), asks("demon-god", holder("saiyan", [])),
    asks("descended-super-saiyan", holder("earthling", ["dormant-saiya-power"])), asks("descended-super-saiyan", holder("saiyan", [])), asks("bio-super-saiyan", holder("bio-android", ["saiyan-genes"])), asks("super-neko-majin", holder("neko-majin", [])),
    asks("tuffleization", holder("neo-tuffle", [], { subrace: "parasite" })), asks("power-of-a-demon-god", holder("saiyan", ["heart-of-evil"]))],
    ["", "", "its Prerequisite not met", "", "not an Earthling, its Prerequisite not met", "", "", "", ""]);
  const second = (race, first) => T.racialUnmet(T.transformationFile("super-saiyan-2"), [race], being(first ? itemsOf(first) : []).items);
  check("Super Saiyan 2, \"same as the 1st Stage\": the one had - a Descended Super Saiyan's Earthling; a Saiyan where none is", [second("earthling", "descended-super-saiyan"), second("earthling", "super-saiyan-1"), second("saiyan", "super-saiyan-1"), second("saiyan", ""), second("neko-majin", "super-neko-majin")],
    ["", "not a Saiyan", "", "", ""]);

  // --- What waited on them
  check("Golden Resurgence's three Options, each keeping its Trait's effect", ["blood", "cells", "whiskers"].map(id => String(getTrait(`golden-resurgence-golden-${id}`).keepsEffect)),
    ["descended-super-saiyan-awoken-saiya-power 5", "bio-super-saiyan-mixed-s-cells 4", "super-neko-majin-im-shining 1 4"]);
  const lent = being([...itemsOf("monster-form"), ...itemsOf("super-saiyan-resurgence", { options: { "super-saiyan-resurgence-golden-resurgence": "golden-resurgence-golden-whiskers" } }), ...itemsOf("super-neko-majin", { active: false })]);
  const entering = id => REG.reactiveFor(lent).filter(entry => entry.program.blocks[0].moment === "transform" && entry.sourceName === "I’m Shining!!").map(entry => REG.answersEntering(lent, entry, [T.transformationItems(lent).find(each => each.system.transformationId === id).id]));
  check("Golden Whiskers: entering Super Saiyan Resurgence gives I'm Shining!! (1)'s Dama Charge - not entering another", [entering("super-saiyan-resurgence"), entering("monster-form")], [[true], [false]]);
  const RK = await import(modUrl("racial.mjs"));
  const keywords = (actor, name) => [...(RK.keywordChangesOf(actor).get(Array.from(actor.items).find(each => each.name === name)?.id) ?? new Map())].map(([n, changes]) => [n, changes.map(each => each.gain)]);
  const feeding = mastery => keywords(being([...itemsOf("monster-form", { mastery }), ...itemsOf("dark-ki-unleashed"), ...itemsOf("dark-ki")]), "Disorientating Darkness");
  check("the Keywords shown on Disorientating Darkness: its 5th's by Controlled Dark Ki, not where that is ignored; its 3rd's by the second Mastery", [feeding(0), feeding(mostOf("monster-form")), keywords(inIt("dark-ki", { mastery: 2 }), "Disorientating Darkness")],
    [[[5, ["Automatic"]]], [], [[3, ["Triggered"]]]]);
  const unleashed = mastery => slotOf(being([...itemsOf("monster-form", { mastery }), ...itemsOf("dark-ki-unleashed"), ...itemsOf("dark-ki", { mastery: 2 })]), "mark.darkness-feeds");
  check("Controlled Dark Ki (4): Disorientating Darkness (5) by itself - not with the Original Form Fully Mastered", [unleashed(0), unleashed(mostOf("monster-form"))], [true, 0]);

  // --- Tuffleization
  const RA = await import(modUrl("racial.mjs"));
  const pair = getTraits().filter(trait => (trait.kind === "races") && (trait.owner === "neo-tuffle") && (trait.importance === "primary") && !trait.optionOf);
  const parasite = being(pair.map(trait => ({ _id: rid(), name: trait.name, type: "racial", flags: { "dbu-ttrpg": { sourceId: trait.id } }, system: { script: trait.script ?? "" } })), {}, "neo-tuffle");
  const host = withIt => being([...itemsOf("tuffleization"), ...itemsOf("overtaken").map(each => (each.type === "transformation") ? { ...each, system: { ...each.system, stacks: 1, choices: [{ key: "owner", value: parasite.uuid }] } } : each),
    ...(withIt ? [{ _id: rid(), name: "Tuffle Superiority", type: "racial", flags: { "dbu-ttrpg": { sourceId: "tuffle-superiority" } }, system: {} }] : [])]);
  const hybrid = getTrait("tuffleization-tuffle-hybrid");
  check("Tuffle Hybrid (4): Tuffle Superiority alone till it is had, then any other Primary Racial Trait of the one possessing them; nobody's, none", [RA.racialGrantChoices(hybrid, host(false)).map(each => each.id),
    RA.racialGrantChoices(hybrid, host(true)).map(each => each.id), RA.racialGrantChoices(hybrid, being(itemsOf("tuffleization"))).length], [["tuffle-superiority"], pair.map(each => each.id).filter(id => id !== "tuffle-superiority").sort(), 0]);
  const rowOf = async actor => (await RA.choiceRowsOf(Array.from(actor.items).find(each => each.name === "Tuffle Hybrid"))).length;
  check("its row on the Options tab only while possessed", [await rowOf(host(false)), await rowOf(being(itemsOf("tuffleization")))], [1, 0]);
  check("its Attribute Modifier Bonus, flat", (bonuses => ["force", "insight", "magic"].map(key => [bonuses[key].coefficient, bonuses[key].perTier ?? false]))(T.bonusesOf(itemsOf("tuffleization").map(each => each)[0] && itemOf(inIt("tuffleization"), "tuffleization"))).map(each => each[0]), [1, 1, 1]);
  const CH = read("module", "chat.mjs");
  check("wired: the Copied Technique's Wound, the Adaptation Points' dice, Majin-Dama's reroll for stacks, an Awakening given with a Possession and gone with it", [CH.includes('slotPart(attacker, "wound.copied", Boolean(attack.copied)'), CH.includes('onRoll?.slots?.["adaptationWound.extraDice"] === true'),
    CH.includes('slotForStacks(actor.system.effects?.slots, "nekoDama.rerollFor")'), CH.includes("givenWithPossession === true"), CH.includes('each.getFlag?.(SCOPE, "withPossession")')], [true, true, true, true, true]);
}

// --- The Add window (transformation-menu.mjs): where each is listed, as the site's Transformation Catalog menu lists them -------------------------
{
  const MENU = await import(modUrl("transformation-menu.mjs"));
  const files = T.transformationFiles(), types = MENU.MENU_TYPES.map(([key]) => key);
  const at = id => (file => [MENU.menuType(file), MENU.menuRace(file)])(T.transformationFile(id));
  check("every one of them has a section", files.filter(file => !types.includes(MENU.menuType(file))).map(file => file.id), []);
  check("by type: an Awakening by its own, an Enhancement by its Aspect, a Form by its Form Type", ["zenkai", "saiyan-elite", "endless-zenkai", "kaioken", "lightspeed-mode", "super-saiyan-1", "demon-god"].map(id => at(id)),
    [["lesser", "Saiyan"], ["greater", "Saiyan"], ["super", "Saiyan"], ["standard", ""], ["transcendent", ""], ["alternate", "Saiyan"], ["legendary", ""]]);
  check("a later Stage by its Line's Race; an Evolved Stage by its one Form's, by a Race, a Factor or a Transformation it asks, by its own word, or Any Race",
    ["super-saiyan-3", "golden-oozaru", "true-brilliant-evolution", "namekian-glare", "legendary-evolved", "super-saiyan-resurgence", "tuffleized-form", "superior-demon-god", "path-of-might", "warrior-of-sadala", "warrior-of-the-core-world"].map(id => at(id)[1]),
    ["Saiyan", "Saiyan", "Arcosian", "Namekian", "Saiyan", "Saiyan", "Neo-Tuffle", "", "", "Saiyan", "Shinjin"]);
  check("Any Race may still have those two: nothing said of theirs", ["warrior-of-sadala", "warrior-of-the-core-world"].map(id => T.racialUnmet(T.transformationFile(id), ["Demon"])), ["", ""]);
  const listed = (type, race) => MENU.menuNames(files.filter(file => (MENU.menuType(file) === type) && (MENU.menuRace(file) === race))).map(each => `${each.under ? ">" : ""}${each.file.id}`);
  check("by name, a Variant among the rest; a later Stage beneath the first of its Line", [listed("alternate", "Saiyan"), listed("standard", "").filter(id => /rage|enraged/.test(id))],
    [["ancestral-super-saiyan", "future-super-saiyan", "oozaru", "super-saiyan-1", ">super-saiyan-2", ">super-saiyan-3", "superior-super-saiyan", "xeno-super-saiyan"], ["boiling-rage", "enraged"]]);
  const hero = being([], {}, "saiyan");
  const found = MENU.menuFound(MENU.menuEntries(hero), " KAIOKEN");
  check("a name typed: only where something of that name is", [found.map(each => `${each.type}/${each.race}/${each.file.id}`).sort(), MENU.menuFound(found, "zzz").length, MENU.menuFound(found).length],
    [["evolved//principles-of-kaioken", "standard//kaioken", "standard//super-kaioken"], 0, 3]);
  check("accents and curled quotes as they are typed", ["rose", 'instinct "sign"', "hair'"].map(typed => MENU.menuFound(MENU.menuEntries(hero), typed).map(each => each.file.id)), [["super-saiyan-rose"], ["ultra-instinct-sign"], []]);
  check("opened first where a name begins so", [MENU.menuBest(found, "kaioken").map(each => each.file.id), MENU.menuBest(found, "aioke").length,
    MENU.menuBest(MENU.menuFound(MENU.menuEntries(hero), "full power"), "Full Power").map(each => each.file.id)], [["kaioken"], 3, ["full-power-evolved"]]);
  check("an Adversary's own not offered to a Character", MENU.menuEntries(hero).filter(({ file }) => T.adversaryOnly(file)).length, 0);
  const SHEET = read("module", "sheets", "actor-character-sheet.mjs"), OWN = read("module", "transformation-menu.mjs"), CSS = read("styles", "dbu-ttrpg.css");
  check("wired: opened by Add on the section shown, that tab gone to what is added; what is had not added twice; each column scrolls by itself, no bar drawn",
    [SHEET.includes("return openTransformationMenu(this.actor, { kind: this.#transformationSection, onAdded: kind => {"), OWN.includes("if (!this.actor.isOwner || this.adding.has(id) || transformationItems(this.actor)"),
      /\.dbu-tfm-column \{[^}]*overflow-y: auto[^}]*scrollbar-width: none/.test(CSS)], [true, true, true]);
  check("its \"!\" takes the mouse, which Foundry's own styles take from an icon in a button", /\.dbu-tfm-asks \{[^}]*pointer-events: auto/.test(CSS), true);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
