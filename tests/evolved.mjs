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

const { loadTraits, getTrait } = await import(modUrl("effects/traits.mjs"));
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
      CH.includes("for (const effect of found.options.filter(each => each.wonToo)) {"), CH.includes("energyCharges: (Number(attack.energyCharges) || 0) + given.charge")], [true, true, true, true]);
  check("a flag's effect named by its own name (Frenzied Assault's Clash said \"Exploit\"), a Clash lost asked of what wins it, an Ally's place taken on an attack's card, stacks back with what is not taken",
    [CH.includes('if (typeof slot !== "boolean") return "Exploit";'), CH.includes("|| await lostClashWon(clash, challenger, defender,"), CH.includes("    stepInButtons(message, container, attack);\n"),
      UM.includes("const [stack, many] = String(getTrait(maneuver.id)?.stacksCost")], [true, true, true, true]);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
