/**
 * Transformations (the plan, approved 2026-11-19): their folders read, their Aspects put together by one function, their
 * Attribute Modifier Bonuses, their Traits applying only as the rules and the user's rulings say - and nothing in module/ or
 * templates/ naming one.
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

// Every warning the loader gives - a Transformation's id clashing with another file's is one.
const warnings = [];
const warn = console.warn;
console.warn = (...args) => { warnings.push(args.join(" ")); };

const { loadTraits, getTrait, traitsOfKind, transformationPlace } = await import(modUrl("effects/traits.mjs"));
const { default: DBUCharacterData } = await import(modUrl("data/actor-character.mjs"));
const { default: DBUTransformationData } = await import(modUrl("data/item-transformation.mjs"));
const T = await import(modUrl("transformations.mjs"));
const { traitAside } = await import(modUrl("aside.mjs"));
await loadTraits();
console.warn = warn;

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

// --- The folders -----------------------------------------------------------------------------------------------------------

check("a Transformation's own file", transformationPlace("transformations/forms/alternate/super-saiyan-1/super-saiyan-1.dbu".split("/")),
  { kind: "transformations", owner: null, transformation: "super-saiyan-1", folder: "forms/alternate" });
check("its Trait", transformationPlace("transformations/awakenings/zenkai/traits/saiyan-spirit.dbu".split("/")),
  { kind: "transformations", owner: "zenkai", transformation: "zenkai", folder: "awakenings" });
check("its Unique Ability, as one anywhere", transformationPlace("transformations/awakenings/spirit-control/unique/gigantification.dbu".split("/")),
  { kind: "unique", owner: null, transformation: "spirit-control", folder: "awakenings" });
check("an Advancement of it, in its Unique Ability's folder",
  transformationPlace("transformations/awakenings/spirit-control/unique/instant-transmission/combat-transmitter.dbu".split("/")),
  { kind: "unique", owner: "instant-transmission", transformation: "spirit-control", folder: "awakenings" });
check("any other file is not one", transformationPlace("races/saiyan/saiyan-heritage.dbu".split("/")), null);

const files = T.transformationFiles();
check("the first group, all 76, read (Superior Super Saiyan and Time-Skipper added 2026-11-21, Boiling Rage, Steel Frame and Super Kaioken 2026-11-26, Unkillable Majin, Super Majin, Saiyan Prodigy and Greater Mutation 2026-11-27, Overflowing Power and the 15 other Adversary Transformations 2026-11-27, Super Regeneration, God Class Up, Blessed by Fate, Warlock, Peak Condition, Whimsical Majin, Power Boost, Majin Power, Godly Powers, Perfected Constraint and Master of Ki 2026-11-28, Lone Warrior, Saiyan Elite, Rebellious Spirit and Future Super Saiyan 2026-11-29, Immensely Wrathful 2026-11-29, seven Shinjin Awakenings, Wings of Time and Ruler of Time 2026-12-11, Tempered Fury, Grappler, Energy Poacher, Beyond God's two, Self-Restraint's two and All-Out Form 2026-12-13, Ultra Instinct's two and True Ultra Instinct 2026-12-19, Divine Saiyan's two and True Super Saiyan God 2026-12-19, Super Saiyan Rosé 2026-12-19, Spark of Divinity 2026-12-20, Saiyan Pride 2026-12-20, Factor Restoration - an Optional Rule's - 2026-12-21, Ancestral and Xeno Super Saiyan, Half-Saiyan Heritage, Mastery of the Self, Barrier Focus, Warrior of Sadala, Perfected Technique, Technique Dedication and Endless Zenkai 2026-12-21, Super Saiyan Blue Evolved, Results of Training and Results of Intense Training 2026-12-22, Brilliant Evolution, Formation, Demon God and the seven the Evolved Stages waited on 2026-12-23, Power of Destruction and Divine Halo 2027-01-01, Savior from Heaven 2027-01-02)", files.length, 175);
check("no id defined twice (no Transformation's clashing with another file's)",
  warnings.filter(each => /defined more than once|has no id|folder this system does not know/.test(each)), []);
check("each one's type from its header or folder",
  Object.fromEntries(["zenkai", "kaioken", "super-saiyan-1", "full-power-super-saiyan", "legendary-evolved"].map(id => [id, T.kindOf(T.transformationFile(id))])),
  { zenkai: "awakening", kaioken: "enhancement", "super-saiyan-1": "form", "full-power-super-saiyan": "form", "legendary-evolved": "evolved" });
check("a Form's Form Type", ["super-saiyan-1", "full-power-super-saiyan"].map(id => T.formTypeOf(T.transformationFile(id))),
  ["alternate", "legendary"]);
check("every one has its page's words and at least one Trait",
  files.filter(file => !String(file.text ?? "").includes("Racial Requirement") && !String(file.text ?? "").includes("Evolved Stage Type")
    || !T.traitFilesOf(file).length).map(file => file.id), []);
check("Super Saiyan 1's Traits, in order", T.traitFilesOf(T.transformationFile("super-saiyan-1")).map(t => [t.name, t.slot, t.mastery ?? 0]),
  [["S-Cells", "trait", 0], ["Golden Power", "trait", 0], ["This is a Super Saiyan", "mastery", 1]]);
check("an Awakening's Traits by their Stacks", T.traitFilesOf(T.transformationFile("zenkai")).map(t => [t.name, t.stacks ?? 0]),
  [["Saiyan Spirit", 0], ["Warrior's Determination", 2], ["On the Brink", 3]]);
check("a [Permanent] effect and a [Constant] one, by number", [getTrait("pure-form-erratic-majin").permanent, getTrait("drunken-fist-power-of-the-bottle").constant],
  [3, 1]);
check("Traits of which one is chosen keep their group", T.traitFilesOf(T.transformationFile("full-power-super-saiyan")).filter(t => t.group).length, 7);

// --- Variants ----------------------------------------------------------------------------------------------------------------

const names = id => T.traitFilesFor(T.transformationFile(id)).map(t => t.name);
check("Evil Saiyan: Evil Aura's Power of Evil inherited, Villainous Form replaced where it stood, its own Burst Limit and Mastery",
  names("evil-saiyan"), ["Dark Saiya Power", "Power of Evil", "Aura Expansion", "Overwhelming Evil Power", "Focused Evil", "Evil of Legend"]);
check("Seething Fury (Peaked): Explosive Fury inherited, no Mastery Trait of Enraged's", names("seething-fury"),
  ["Explosive Fury", "That Actually Hurt!", "You Must Die by My Hand!"]);
check("Great Namekian: Accelerated Growth inherited", names("great-namekian"),
  ["Accelerated Growth", "Namekian Titan", "Giant's Vantage", "Dragon-Sized"]);
check("Feral Fist: Unpredictable Combat inherited", names("feral-fist"), ["Mad Dog Attack", "Unpredictable Combat", "Unforeseen Ferocity"]);

// --- Aspects -----------------------------------------------------------------------------------------------------------------

check("an Aspect as a page writes it", ["Growth (LV3)", "Rampaging (LV G)", "Growth (Level G)", "Draining 2", "Enhanced Save (Impulsive/Corporeal)",
  "-Draining", "+Natural (LV1)", "Variant (Evil Aura)"].map(T.parseAspect),
  [{ id: "growth", name: "Growth", level: "3", params: [], sign: 0 }, { id: "rampaging", name: "Rampaging", level: "G", params: [], sign: 0 },
    { id: "growth", name: "Growth", level: "G", params: [], sign: 0 }, { id: "draining", name: "Draining", level: "2", params: [], sign: 0 },
    { id: "enhanced-save", name: "Enhanced Save", level: null, params: ["Impulsive", "Corporeal"], sign: 0 },
    { id: "draining", name: "Draining", level: null, params: [], sign: -1 }, { id: "natural", name: "Natural", level: "1", params: [], sign: 1 },
    { id: "variant", name: "Variant", level: null, params: ["Evil Aura"], sign: 0 }]);
check("a list split outside brackets", T.parseAspects("Enhanced Save (Impulsive/Corporeal), Raging, Draining (LV1)").map(a => a.id),
  ["enhanced-save", "raging", "draining"]);
check("every Aspect named by the first group has its file",
  [...new Set(files.flatMap(file => T.parseAspects(file.aspects).map(a => a.id)))].filter(id => !T.aspectFile(id)), []);
check("an Aspect's file is not a State's of the same name", [T.aspectFile("raging")?.kind, getTrait("raging")?.kind], ["aspects", "states"]);

check("the Aspects only their Transformation's own kept off the Active Aspects (the user's: Peaked, Pinnacle, Graded, Heartbeat)",
  ["peaked", "pinnacle", "graded", "heartbeat", "super-saiyan-form", "straining"].map(id => T.aspectFile(id)?.bar !== false), [false, false, false, false, true, true]);
check("and the sheet leaves them out of the bar", fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8")
  .includes("aspects: combineAspects(this.actor).filter(aspect => aspect.file?.bar !== false)"), true);

// --- A character -------------------------------------------------------------------------------------------------------------

class ActorStub extends DataModel {
  static defineSchema() { return {}; }
}
let ids = 0;
function transformation(id, system = {}, sort = 0) {
  const file = T.transformationFile(id);
  const model = new DBUTransformationData({ transformationId: id, ...system }, { strict: false });
  return { id: `t${++ids}`, name: file.name, type: "transformation", sort: sort || ids, uuid: `Actor.me.Item.t${ids}`, flags: {},
    system: model };
}
function traitItem(owner, traitId) {
  const file = getTrait(traitId);
  return { id: `r${++ids}`, name: file.name, type: "racial", uuid: `Actor.me.Item.r${ids}`, flags: { "dbu-ttrpg": { sourceId: traitId } },
    system: { transformation: owner.id, script: file.script, chosen: [] } };
}
function progressionTo(powerLevel) {
  const rows = [{ lvl: 1, choice: "Skill Improvement", locked: true, attributes: {}, skillRanks: ["perception", "perception"] }];
  for (let lvl = 2; lvl <= powerLevel; lvl++) rows.push({ lvl, choice: "Attribute Addition", locked: false, attributes: { insight: 1, agility: 1 }, skillRanks: [] });
  return rows;
}
function holding(items, { powerLevel = 12, ...over } = {}) {
  const parent = new ActorStub({}, { strict: false });
  parent.items = items;
  for (const item of items) item.parent = parent;
  parent.uuid = "Actor.me";
  const model = new DBUCharacterData({ powerLevel, progression: progressionTo(powerLevel), ...over }, { parent, strict: false });
  parent.system = model;
  model.prepareBaseData?.();
  model.prepareDerivedData();
  return parent;
}
// Quick to Master (3)'s Way of the Fury and Way of the Serene, Passives now (the site's update, 2026-12-17): while in the State.
{
  const wayOf = (id, states) => {
    const option = getTrait(id);
    const item = { id: `q-${id}`, name: "Quick to Master", type: "racial", flags: { "dbu-ttrpg": { sourceId: "quick-to-master" } },
      system: { script: `#@ option ${id} | ${option.name}\n${option.script}\n#@ end`, chosen: [{ key: "option", value: id }] } };
    const parent = new ActorStub({}, { strict: false });
    parent.items = [item]; item.parent = parent; parent.uuid = "Actor.way";
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), states }, { parent, strict: false });
    parent.system = model; model.prepareBaseData?.(); model.prepareDerivedData();
    return model.effects.slots;
  };
  const add = (slots, key) => Number(slots[key]?.add) || 0;
  const raging = wayOf("way-of-the-fury", { raging: 1 }), calm = wayOf("way-of-the-fury", {});
  const mindful = wayOf("way-of-the-serene", { mindful: 1 }), plain = wayOf("way-of-the-serene", {});
  check("Way of the Fury: Raging, Wound and Soak 1(T); not, nothing. Way of the Serene: Mindful, the Dodge's Critical Target -1 and Natural +1",
    [add(raging, "wound") > 0, add(raging, "soakValue") > 0, add(calm, "wound"), add(calm, "soakValue"),
     add(mindful, "criticalTarget.dodge"), add(mindful, "dodge.natural"), add(plain, "criticalTarget.dodge"),
     ["fury-mark", "serene-mark"].map(id => Boolean(getTrait(id)))],
    [true, true, 0, 0, -1, 1, 0, [false, false]]);
}
// Cyborg (the site's update, 2026-12-17): (2) Racial Life Modifier +2, Surgency +1(bT); (1) for each Cybernetic Trait it gave after the 1st,
// -2 and -1(bT) - with a real character.
{
  const cyborgWith = given => {
    const cy = { id: "CY", name: "Cyborg", type: "racial", flags: { "dbu-ttrpg": { sourceId: "cyborg" } }, system: { script: getTrait("cyborg").script, chosen: [] } };
    const cards = ["armor-plating", "life-support", "rocket-sleeves"].slice(0, given).map((id, at) => ({ id: `CB${at}`, name: id, type: "racial",
      flags: { "dbu-ttrpg": { sourceId: id, grantedBy: "CY" } }, system: { script: "", chosen: [], other: "cybernetic" } }));
    const actor = holding([cy, ...cards]);
    return { life: Number(actor.system.effects.slots.racialLifeModifier?.add) || 0, surgency: Number(actor.system.effects.slots.surgency?.add) || 0,
      bT: Math.max(1, Number(actor.system.baseTierOfPower) || 1) };
  };
  const one = cyborgWith(1), two = cyborgWith(2), three = cyborgWith(3);
  check("Cyborg: 1 Cybernetic Trait, +2 and +1(bT); 2, nothing net; 3, -2 and -1(bT)",
    [[one.life, one.surgency === one.bT], [two.life, two.surgency], [three.life, three.surgency === -three.bT]], [[2, true], [0, 0], [-2, true]]);
}
// Violent Rebuke (1): with Scholarship or Personality the Surgency's Modifier, in a Form or a Transcended Enhancement, Surgency 1(T) - 2(T)
// at base Tier 4+ (the site's update, 2026-12-17). Not with Force the higher; not out of a Form.
{
  const rebukeOf = ({ scholarly = true, form = true, powerLevel = 12 } = {}) => {
    const rebuke = { id: "vr", name: "Violent Rebuke", type: "racial", flags: { "dbu-ttrpg": { sourceId: "violent-rebuke" } },
      system: { script: getTrait("violent-rebuke").script, chosen: [] } };
    const items = [rebuke, ...(form ? [transformation("monster-form", { active: true })] : [])];
    const parent = new ActorStub({}, { strict: false });
    parent.items = items; for (const item of items) item.parent = parent; parent.uuid = "Actor.vr";
    const rows = [{ lvl: 1, choice: "Skill Improvement", locked: true, attributes: {}, skillRanks: ["perception", "perception"] }];
    for (let lvl = 2; lvl <= powerLevel; lvl++) rows.push({ lvl, choice: "Attribute Addition", locked: false,
      attributes: scholarly ? { scholarship: 2 } : { force: 2 }, skillRanks: [] });
    const model = new DBUCharacterData({ powerLevel, progression: rows }, { parent, strict: false });
    parent.system = model; model.prepareBaseData?.(); model.prepareDerivedData();
    const part = (model.effects.workings?.surgency?.parts ?? []).find(each => each.label === "Violent Rebuke (in a Form)");
    return { bonus: Number(part?.value) || 0, tier: Number(model.tierOfPower) || 1, base: Number(model.baseTierOfPower) || 1 };
  };
  const low = rebukeOf({ powerLevel: 6 }), high = rebukeOf({ powerLevel: 40 });
  check("Violent Rebuke (1): Scholarship the Modifier, in a Form, 1(T) - 2(T) at base Tier 4+; out of a Form, or Force the higher, nothing; its text",
    [low.base < 4, low.bonus === low.tier, high.base >= 4, high.bonus === 2 * high.tier, rebukeOf({ form: false }).bonus, rebukeOf({ scholarly: false }).bonus,
     getTrait("violent-rebuke").text.includes("If you do, while in a Form or Transcendent Enhancement, increase your Surgency by 1(T). If your base Tier of Power is 4+, double this bonus.")],
    [true, true, true, true, 0, 0, true]);
}
const partsOf = (actor, key) => (actor.system.effects.slots[key]?.parts ?? []).map(part => [part.source ?? part.label ?? part.sourceName, part.value]);

// Bonuses.
const kaioken = transformation("kaioken", { active: true, grade: 3 });
check("Kaioken's Grade 3 sets its AG/FO/MA (its table's '*')", Object.fromEntries(Object.entries(T.bonusesOf(kaioken)).map(([k, b]) => [k, T.bonusWritten(b)])),
  { agility: "2(T)", force: "2(T)", magic: "2(T)" });
// The Grade box shows a column as it is paid (the user's, 2026-12-03): Kaioken Grade 3's Life Point Cost 4(bT), 3(bT) once Mastered -
// Deep Red's `gradeChange` - and its real value in brackets. The sheet's gradeValueOf run as it is written.
{
  const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
  const from = SH.indexOf("    const tiers = { bT:"), to = SH.indexOf("    const rowOf = item => {", from);
  const capital = text => String(text ?? "").replace(/(^|[\s-])([a-z])/g, (all, gap, letter) => gap + letter.toUpperCase());
  const make = hide => new Function("capital", `${SH.slice(from, to)}; return gradeValueOf;`).call(
    { actor: { system: { baseTierOfPower: 2, tierOfPower: 3, hideRealValues: hide } } }, capital);
  const row = T.gradeRow(T.transformationFile("kaioken"), 3);
  const deep = getTrait("kaioken-deep-red");
  const plain = make(false)("lifeCost", row.values.lifeCost, []), mastered = make(false)("lifeCost", row.values.lifeCost, [deep]);
  check("Kaioken Grade 3 at base Tier 2: Life Cost 4(bT) [8]; Mastered, 3(bT) [6] with Deep Red on hover; hidden brackets; the Dice as printed",
    [plain.text, mastered.text, mastered.tip.includes("Deep Red -1(bT)"), make(true)("lifeCost", row.values.lifeCost, [deep]).text,
     make(false)("dice", row.values.dice, [deep]).text, deep.gradeChange],
    ["Life Cost 4(bT) [8]", "Life Cost 3(bT) [6]", true, "Life Cost 3(bT)", "Dice 1d4", "lifeCost -1(bT)"]);
  check("the sheet hands it only the Traits had - Deep Red from Mastery 1 - and the box shows each with its hover",
    [SH.includes(".map(([key, value]) => gradeValueOf(key, value, own.filter(trait => !offOf(trait)))),"),
     fs.readFileSync(path.join(ROOT, "templates", "parts", "actor-transformations.hbs"), "utf8")
       .includes('{{#if value.tip}} data-tooltip="{{value.tip}}"{{/if}}>{{value.text}}</span>')], [true, true]);
}
check("Lightspeed Mode's G(T) at Grade 2, its AG from its table", Object.fromEntries(Object.entries(T.bonusesOf(transformation("lightspeed-mode", { grade: 2 })))
  .map(([k, b]) => [k, T.bonusWritten(b)])), { agility: "3(T)", force: "2(T)", magic: "2(T)" });
check("an Awakening's bonuses once a Stack", Object.fromEntries(Object.entries(T.bonusesOf(transformation("spirit-control", { stacks: 2 })))
  .map(([k, b]) => [k, T.bonusWritten(b)])), { agility: "2", force: "2", insight: "2", magic: "2" });
check("Higher Scales: +1(T) each but SC/IN/PE; Prelude -1(T), never under 1(T)",
  Object.fromEntries(Object.entries(T.bonusesOf(transformation("super-saiyan-1", { scales: 2, prelude: true }))).map(([k, b]) => [k, T.bonusWritten(b)])),
  { agility: "2(T)", force: "2(T)", tenacity: "2(T)", insight: "1(T)", magic: "2(T)" });

// Aspects put together.
const ssj1 = transformation("super-saiyan-1", { active: true });
const asOne = T.combineAspects({ items: [ssj1, kaioken] });
const aspect = id => asOne.find(a => a.id === id);
check("Enhanced Save's Saves put together (Impulsive/Corporeal and Impulsive)", aspect("enhanced-save").params, ["Impulsive", "Corporeal"]);
check("an Aspect without levels once, from both", [aspect("glowing").level, [...aspect("glowing").from].sort()], [null, ["Kaioken", "Super Saiyan 1"]]);
check("High Speed once, from both that have it", T.combineAspects({ items: [ssj1, kaioken, transformation("lightspeed-mode", { active: true })] })
  .find(a => a.id === "high-speed").from, ["Kaioken", "Lightspeed Mode"]);
const ssj2 = transformation("super-saiyan-2", { active: true });
check("levels added between Transformations (Draining 1 + 2)", T.combineAspects({ items: [ssj1, ssj2] }).find(a => a.id === "draining").level, 3);
check("a level written G is the Grade (Evil Aura's Rampaging at Grade 2)",
  T.combineAspects({ items: [transformation("evil-aura", { active: true, grade: 2 })] }).find(a => a.id === "rampaging").level, 2);
check("capped at the Aspect's maximum (Growth 3 + 3)",
  T.combineAspects({ items: [transformation("oozaru", { active: true }), transformation("giant-form", { active: true, grade: 3 })] }).find(a => a.id === "growth").level, 3);
{
  // Gali's and Sereh's Transformations gone over (2026-12-22).
  const saves = T.combineAspects({ items: [ssj1, transformation("god-like-state", { active: true })] }).find(a => a.id === "enhanced-save");
  check("Enhanced Save (All) beside another's: All alone - shared, not duplicated", [saves.params, T.aspectScript(saves).split("\n").filter(l => l.startsWith("save.")).length], [["All"], 1]);
  const drained = T.aspectScript(T.combineAspects({ items: [ssj2] }).find(a => a.id === "draining"));
  check("Draining in the God Ki State: Divine Ki Points down half of the Ki Points lost with it", [drained.includes('if (inState("god-ki")) {'), drained.includes("divineKi.value -= floor(min(ki.value, floor(3 * ")], [true, true]);
  // Bulky, ignored on entering a Mastered one; Rampaging, for a Karma Point.
  const bulk = transformation("oozaru", { active: true });
  const bulked = { items: [bulk] };
  const { transformationQuestion } = await import(pathToFileURL(path.join(ROOT, "module", "aside.mjs")).href);
  const ignored = value => { bulk.system.choices = value ? [{ key: "choice:ignoredHere", value }] : []; return transformationQuestion("ignoresAspect", bulked, "bulky"); };
  check("Bulky ignored where its row says so, another Aspect not", [ignored(""), ignored("bulky"), ignored("rampaging")], [false, true, false]);
  bulk.system.choices = [];
  const beast = T.aspectScript(T.combineAspects(bulked).find(a => a.id === "rampaging"));
  check("Rampaging: whom it is against said, and a Karma Point to ignore it, entering it and at the turn's start", [beast.includes("sayNearest(compelled, "), beast.split("ignoreAspectForKarma(rampaging, compelled);").length - 1,
    beast.includes("[triggered/start-of-turn, chosen]"), beast.includes("$level")], [true, 2, true, false]);
  const wild = transformation("oozaru", { active: true });
  const compelled = on => ({ system: { conditions: on ? { compelled: 1 } : {} }, items: [wild] });
  const other = transformation("super-saiyan-2");
  check("... for another Form through the Transformation Maneuver, too", [true, false].map(on => { const who = compelled(on); who.items.push(other); return T.aspectWarnings(who, other).includes("Rampaging: "); }), [true, false]);
  check("Rampaging: left while Compelled, said - not otherwise", [true, false].map(on => T.revertLockWarning(compelled(on), [wild.id]).startsWith("Rampaging: ")), [true, false]);
}
check("none from one not in use", T.combineAspects({ items: [transformation("super-saiyan-1")] }), []);
check("an Aspect's script with its Saves written in", T.aspectScript(aspect("enhanced-save")).split("\n").filter(l => l.includes("save")),
  ["save.impulsive += 1(T);", "save.corporeal += 1(T);"]);
check("High Speed's script with the highest AG of those it came from", T.aspectScript(aspect("high-speed")).includes("speed.all += 2(T);"), true);
check("aspectLevel and hasAspect", [T.aspectLevel({ items: [ssj1, ssj2] }, "Draining"), T.hasAspect({ items: [ssj1] }, "raging"),
  T.hasAspect({ items: [ssj1] }, "bulky")], [3, true, false]);

// Prepared: in the hovers, by name.
const prepared = holding([transformation("super-saiyan-1", { active: true })]);
check("its bonuses named by the Transformation", partsOf(prepared, "agility.mod").map(p => p[0]), ["Super Saiyan 1"]);
check("an Aspect named by itself and what it came from", partsOf(prepared, "save.impulsive").map(p => p[0]), ["Enhanced Save (Super Saiyan 1)"]);
check("not in use, nothing", partsOf(holding([transformation("super-saiyan-1")]), "agility.mod"), []);
check("no errors gathering them", (prepared.system.effects.errors ?? []).filter(e => /Super Saiyan|Aspect|Enhanced|Raging/.test(String(e?.message ?? e))), []);

// --- Its Traits --------------------------------------------------------------------------------------------------------------

const off = transformation("super-saiyan-1");
const offPure = transformation("pure-form");
const sCells = traitItem(offPure, "pure-form-erratic-majin");
const golden = traitItem(off, "super-saiyan-1-golden-power");
const mastery = traitItem(off, "super-saiyan-1-this-is-a-super-saiyan");
check("outside it: set aside, save one with a [Permanent] effect", [traitAside(golden, [off, golden]), traitAside(sCells, [offPure, sCells])],
  ["outside", ""]);
const program = { blocks: [{ index: 1, modifiers: { effect: 1 } }, { index: 2, modifiers: { effect: 3 } }] };
check("outside it: of that one, its [Permanent] effect alone", T.transformationTraitProgram(sCells, program, [offPure, sCells]).blocks.map(b => b.index), [2]);
// [Permanent, Option] keeps the choice, its [Passive] effects only in it (the user's, 2026-11-21) - Back to Basics (2) keeps them outside.
{
  const ss1 = transformation("super-saiyan-1");
  const cells = traitItem(ss1, "super-saiyan-1-s-cells");
  const fpss = transformation("full-power-super-saiyan", { active: true });
  const basics = traitItem(fpss, "full-power-super-saiyan-back-to-basics");
  check("S-Cells outside Super Saiyan 1: set aside - but beside Back to Basics in use, its Option (3) kept",
    [traitAside(cells, [ss1, cells]), traitAside(cells, [ss1, cells, fpss, basics]),
     T.transformationTraitProgram(cells, program, [ss1, cells, fpss, basics]).blocks.map(b => b.index)], ["outside", "", [2]]);
}
const on = transformation("super-saiyan-1", { active: true });
const onMastery = traitItem(on, "super-saiyan-1-this-is-a-super-saiyan");
check("in it: a Mastery Trait wants its Mastery", [traitAside(onMastery, [on, onMastery]),
  traitAside(onMastery, [Object.assign(on, { system: new DBUTransformationData({ transformationId: "super-saiyan-1", active: true, mastery: 1 }, { strict: false }) }), onMastery])],
  ["mastery", ""]);
const lower = transformation("super-saiyan-1");
const upper = transformation("super-saiyan-2", { active: true });
const inherited = traitItem(lower, "super-saiyan-1-golden-power");
const lowerMastery = traitItem(Object.assign(lower, { system: new DBUTransformationData({ transformationId: "super-saiyan-1", mastery: 1 }, { strict: false }) }),
  "super-saiyan-1-this-is-a-super-saiyan");
// Mastery and Stages (Transformation Rules, the owner's link, 2026-12-19): "those higher Stages will not be able to benefit from the effects
// of that Transformation's Mastery Trait until they are also Mastered".
const upperMastered = transformation("super-saiyan-2", { active: true, mastery: 1 });
const lowerUnmastered = transformation("super-saiyan-1");
const lowerUnmasteredTrait = traitItem(lowerUnmastered, "super-saiyan-1-this-is-a-super-saiyan");
check("a higher Stage in use: the lower Stage's Traits apply; its Mastery Traits once the higher Stage is Mastered too - and the lower its Mastery",
  [traitAside(inherited, [lower, upper, inherited]), traitAside(lowerMastery, [lower, upper, lowerMastery]),
   traitAside(lowerMastery, [lower, upperMastered, lowerMastery]),
   traitAside(lowerUnmasteredTrait, [lowerUnmastered, upperMastered, lowerUnmasteredTrait])], ["", "mastery", "", "mastery"]);
const zenkai = transformation("zenkai", { stacks: 1 });
check("an Awakening's: always, but those of more Stacks than it has",
  [traitAside(traitItem(zenkai, "zenkai-saiyan-spirit"), [zenkai]), traitAside(traitItem(zenkai, "zenkai-warriors-determination"), [zenkai])], ["", "stacks"]);
const fpssj = transformation("full-power-super-saiyan");
check("a Legendary Form's Legendary Trait: always", traitAside(traitItem(fpssj, "full-power-super-saiyan-true-power-of-the-saiyan-race"), [fpssj]), "");
// A Transcendent Trait: not had till the Mastery it adds, its last (the owner's, 2026-12-21: "no tendría que tener acceso al trascended trait
// hasta tener la 2nda mastery") - then only Transcended.
const evilMost = T.masteryMax(T.transformationFile("evil-saiyan"), []);
const evilAt = (mastery, transcended = false) => (owner => traitAside(traitItem(owner, "evil-saiyan-evil-of-legend"), [owner]))(
  transformation("evil-saiyan", { active: true, mastery, transcended }));
check("a Transcendent Trait: not had below its last Mastery, Transcended or not; at it, only Transcended",
  [evilMost, evilAt(0), evilAt(evilMost - 1, true), evilAt(evilMost), evilAt(evilMost, true)], [2, "mastery", "mastery", "outside", ""]);
check("its Transformation gone: set aside", traitAside(traitItem({ id: "gone" }, "zenkai-saiyan-spirit"), []), "transformation");
check("a Trait of a Transformation not had is not among the Racial Traits had",
  holding([off, golden]).system.racialTraits.includes("super-saiyan-1-golden-power"), false);
// --- The tab, drawn with Foundry's own Handlebars ----------------------------------------------------------------------------

{
  const { createRequire } = await import("node:module");
  const require = createRequire(`${(process.env.FOUNDRY_APP || (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`))}/package.json`);
  const Hbs = require("handlebars");
  Hbs.registerHelper("checked", value => (value ? "checked" : ""));
  const source = fs.readFileSync(path.join(ROOT, "templates", "parts", "actor-transformations.hbs"), "utf8");
  const template = Hbs.compile(source);
  const bonus = (label, value) => ({ label, value: value ? `+${value}` : "+0", up: Boolean(value) });
  const bonuses = values => ["AG", "FO", "TE", "SC", "IN", "MA", "PE"].map((label, at) => bonus(label, values[at]));
  const rows = [
    { line: "Super Saiyan Line", race: "Saiyan" },
    { id: "t1", name: "Super Saiyan 1", kind: "form", inUse: true, active: true, open: true, facts: ["Stage 1"], grades: 0, tier: "2+",
      stress: "12", mastery: 1, masteryMax: 1, bonuses: bonuses(["1(T)", "1(T)", "1(T)", "", "1(T)", "1(T)", ""]),
      evolved: [{ name: "Full Power", active: true }], aspects: [{ label: "Raging" }, { label: "Draining 1" }],
      traits: [{ name: "S-Cells", note: "", lines: [{ html: "S-Cells: The latent power" }] },
        { name: "This is a Super Saiyan", note: "Mastery 1", off: false, lines: [{ html: "This is a Super Saiyan: Your comfort" }] }] },
    { id: "t2", name: "Super Saiyan 2", kind: "form", facts: ["Stage 2"], tier: "3+", stress: "16", mastery: 0, masteryMax: 2, overMastery: false,
      bonuses: bonuses(["2(T)"]), evolved: [], aspects: [], traits: [{ name: "Sparking Momentum", note: "missing Mastery 1", off: true, lines: [] }],
      racialUnmet: "not a Saiyan", prerequisite: "Fully Mastered Super Saiyan 1" }
  ];
  const tab = section => ({ aspects: [{ label: "Raging", from: "Super Saiyan 1" }], stressBonus: 14,
    sections: [{ key: "awakening", label: "Awakenings", count: 1, active: section === "awakening" },
      { key: "form", label: "Forms", count: 2, active: section === "form" }],
    rows, traitGroups: [{ label: "Awakenings", entries: [{ item: { id: "r1", name: "Saiyan Spirit" }, from: "Zenkai", lines: [], triggered: [] }] },
      { label: "Forms", entries: [{ item: { id: "r2", name: "Power to the Limit" }, from: "Full Power", lines: [], triggered: [] }] }],
    constant: [], traitCount: 2 });
  const html = template({ tabs: { transformations: { cssClass: "active" } }, editable: true, openSections: {}, transformationsTab: tab("form") });
  const li = id => html.slice(html.indexOf(`data-tf-id="${id}"`), html.indexOf("</li>", html.indexOf(`data-tf-id="${id}"`)));
  check("the tab drawn: a section a type had, with its count", [...html.matchAll(/data-key="(\w+)">([^<]+)<b>(\d+)<\/b>/g)].map(m => [m[1], m[2], m[3]]),
    [["awakening", "Awakenings", "1"], ["form", "Forms", "2"]]);
  check("a Line's heading, then its Stages", [html.includes('<li class="dbu-tf-line">Super Saiyan Line <span class="dbu-tf-dim">(Saiyan)</span></li>'),
    html.indexOf('data-tf-id="t1"') < html.indexOf('data-tf-id="t2"')], [true, true]);
  check("each row's fields written onto its Item, never the form's (no name=)",
    [li("t1").includes('data-tf-field="active"'), li("t1").includes('data-tf-field="mastery"'), li("t1").includes('data-tf-field="newLevel"'),
     /<input[^>]*\sname=/.test(li("t1"))], [true, true, true, false]);
  check("in use and open drawn so", [html.includes('class="dbu-tf-row in-use maneuver-open" data-tf-id="t1"'),
    html.includes('class="dbu-tf-row" data-tf-id="t2"')], [true, true]);
  check("its seven bonuses, the ones it gives marked", (li("t1").match(/class="dbu-tf-bonus up"/g) ?? []).length, 5);
  check("the sheet's own caret and trash", [li("t1").includes('<span class="maneuver-mark" aria-hidden="true"></span>'),
    li("t1").includes('<i class="fa-solid fa-trash"></i>')], [true, true]);
  check("a Requirement unmet and a Prerequisite said, never refused", [li("t2").includes("not a Saiyan"),
    li("t2").includes("Prerequisite: Fully Mastered Super Saiyan 1")], [true, true]);
  check("a Trait missing its Mastery greyed with why", li("t2").includes('<div class="dbu-tf-trait off">'), true);
  check("the Traits of what is in use under their type, an Evolved Stage's among the Forms",
    [...html.matchAll(/<div class="dbu-tf-dim dbu-tf-subhead">([^<]+)<\/div>/g)].map(m => m[1]), ["Awakenings", "Forms"]);
  check("no \"On:\" for an Evolved Stage, nor its Evolved Stages beside a Form (the user's)", [source.includes("row.on"), source.includes("row.evolved")], [false, false]);
  check("no stray symbols in the template (the user's): no carets, crosses or arrows typed in",
    [...source.matchAll(/[\u25B8\u25BE\u2715\u2192\u00D7]|&times;|&middot;/g)].map(m => m[0]), []);
  check("in English throughout", /[\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1\u00bf]/.test(source), false);
  const empty = template({ tabs: { transformations: { cssClass: "" } }, editable: true, openSections: {},
    transformationsTab: { aspects: [], stressBonus: 0, sections: [], rows: [], traitGroups: [], constant: [], traitCount: 0 } });
  check("none had: no sections, and said", [empty.includes('data-action="transformationSection"'), empty.includes("No Transformations yet")], [false, true]);
  check("the Stress Bonus at the right of the sections' row, not in the Aspects' bar (the user's)",
    [/<nav class="dbu-tf-sections">[\s\S]*Stress Bonus 14<\/span>\s*<\/nav>/.test(html), /<div class="dbu-tf-bar">[\s\S]*?Stress Bonus[\s\S]*?<\/div>/.test(html.slice(0, html.indexOf("<nav")))],
    [true, false]);
}

// --- In use, ticked by hand --------------------------------------------------------------------------------------------------

{
  const off = changes => (changes ?? []).filter(c => c["system.active"] === false).map(c => c._id).sort();
  const f1 = transformation("super-saiyan-1", { active: true });
  const f2 = transformation("super-saiyan-2");
  const fp = transformation("full-power-evolved");
  check("an Evolved Stage ticked as an Enhancement is: the Form you are in stays (the user's)", T.inUseChanges([f1, f2, fp], fp, true), []);
  check("its Original is the Form in use", T.originalFormOf([f1, f2, fp])?.id, f1.id);
  check("in no Form: it may not be entered", T.inUseChanges([f2, fp], fp, true), null);
  const nullStage = transformation("full-suppression", { active: true });
  check("a Null Stage takes it as a Form does", T.inUseChanges([nullStage, fp], fp, true), []);
  const fpOn = transformation("full-power-evolved", { active: true });
  check("another Form ticked: the Form before put by, the Evolved Stage kept (on the new one)", off(T.inUseChanges([f1, f2, fpOn], f2, true)), [f1.id]);
  check("the last Form put by takes the Evolved Stage with it", off(T.inUseChanges([f1, fpOn], f1, false)), [fpOn.id]);
  const legendary = transformation("legendary-evolved");
  const fullForce = transformation("full-force-super-saiyan-2", { active: true });
  const golden = transformation("golden-oozaru");
  check("another Evolved Stage kept where either is Pinnacle (Full Power, Legendary), put by where neither is (Full Force, Golden Oozaru)",
    [off(T.inUseChanges([f1, fpOn, legendary], legendary, true)), off(T.inUseChanges([f1, fullForce, golden], golden, true))], [[], [fullForce.id]]);
  const k = transformation("kaioken", { active: true });
  check("an Enhancement puts another by, and leaves the Forms", off(T.inUseChanges([k, f1], transformation("drunken-fist"), true)), [k.id]);
}

// --- Stage 2: Awakenings --------------------------------------------------------------------------------------------------------

{
  const zenkai = transformation("zenkai", { stacks: 2 });
  const spirit = traitItem(zenkai, "zenkai-saiyan-spirit");
  const script = T.transformationTraitScript(spirit, [zenkai, spirit]);
  check("a Trait's script read from its file, Z written in (Saiyan Spirit at 2 Stacks)",
    [script.includes("min(threshold.depth, 2)"), script.includes("[triggered/steadfast-passed, 2/encounter, effect 4]"), script.includes("$Z")],
    [true, true, false]);
  const prepared = holding([zenkai, spirit]);
  check("and it applies: Steadfast Checks per Threshold below, named by the Trait", partsOf(prepared, "steadfast.dice").map(p => p[0]), ["Saiyan Spirit"]);
  const spiritControl = transformation("spirit-control", { stacks: 2 });
  const apprentice = traitItem(spiritControl, "spirit-control-spiritual-apprentice");
  const withApprentice = holding([spiritControl, apprentice]);
  check("Spiritual Apprentice: 2 Ki a Power Level, Attacking Maneuvers 1(T) cheaper, Surgency Z(bT)",
    [partsOf(withApprentice, "ki.perLevel").length, partsOf(withApprentice, "attack.kiCost").length, partsOf(withApprentice, "surgency").length],
    [1, 1, 1]);
  check("the Spiritual Unique Abilities in Spirit Control's folder, bought as any other", ["instant-transmission", "gigantification",
    "spiritual-healing", "spiritual-cloning", "forced-spirit-fission", "instant-transmission-saviour", "instant-transmission-assault"]
    .map(id => [getTrait(id)?.kind, getTrait(id)?.transformation]), Array(7).fill(["unique", "spirit-control"]));
  check("its Advancements under Instant Transmission", ["combat-transmitter", "masterful-combat-transmitter", "sonic-transmission", "spirit-transporter"]
    .map(id => getTrait(id)?.owner), Array(4).fill("instant-transmission"));

  // The Awakening Limit: each Stack, a Temporary one's not, Class Up free beside Class Avatar.
  const actor = { system: { baseTierOfPower: 1 }, items: [transformation("zenkai", { stacks: 2, temporaryStacks: 1 }),
    transformation("class-up"), transformation("unlocked-potential", { stacks: 2 })] };
  check("the Awakening Limit counted - a Temporary Stack not", T.awakeningCount(actor), { lesser: 2, greater: 2, lesserMax: 2, greaterMax: 1 });
  actor.items.push(transformation("class-avatar"));
  { const two = { system: { baseTierOfPower: 4 }, items: ["divine-authority", "ruler-of-time"].map(id => transformation(id, { stacks: 1 })) };
    check("two Super Awakenings said beside the Limit, one alone not", [T.awakeningCount(two).supers,
      T.awakeningCount({ ...two, items: two.items.slice(1) }).supers], [2, undefined]); }
  check("Class Up free of it beside Class Avatar", [T.awakeningCount(actor).lesser, T.awakeningCount(actor).greater], [1, 3]);
  check("Born for Battle (4): a stack of Zenkai as a Level 1 Temporary Awakening",
    getTrait("born-for-battle").script.includes("temporaryAwakening(zenkai, 1);"), true);
}

// --- Stage 2: the rest of the Awakenings --------------------------------------------------------------------------------------------

{
  check("the Aspects in their own words (the page the user gave)", ["armored", "fading", "weakening"].map(id => /–Effect:/.test(String(T.aspectFile(id)?.text ?? ""))),
    [true, true, true]);
  check("Martial Skill's Stance: a Special Maneuver of its folder, its four Stances marks, its Styles Options",
    [getTrait("stance")?.kind, getTrait("stance")?.special, ["flame-stance", "wind-stance", "wave-stance", "stone-stance"].map(id => getTrait(id)?.kind),
      T.traitFilesOf(T.transformationFile("martial-skill")).map(t => t.name)],
    ["maneuvers", true, ["conditions", "conditions", "conditions", "conditions"], ["Martial Arts Practitioner"]]);
  check("Pure Progress's Flow, a State of its own", getTrait("flow")?.kind, "states");
  check("their Resources declared by their Traits (Combat Imprinting's Progress, Super Weapon's Reserved Energy)",
    ["progressstrike", "progressdodge", "progresswound", "reservedenergy"].map(name => getTrait(name === "reservedenergy"
      ? "super-android-super-weapon" : "pure-progress-combat-imprinting")?.resource?.toString().includes(name)), [true, true, true, true]);
  check("Class Mark, an Apparel Quality of Class Avatar's", [getTrait("class-mark")?.kind, getTrait("class-mark")?.owner], ["crafting", "apparel-qualities"]);
  const perfection = transformation("perfection", { stacks: 2 });
  const groups = T.groupsOf(perfection, [perfection]);
  check("Perfection: one Perfect Trait a Stack, chosen on its row", [groups.length, groups[0]?.picks, groups[0]?.offered.length], [1, 2, 7]);
  // Spiritual Cloning as the site has it now (2026-12-17): the Tier of Power lower only while a Duplicate of it stands; no Steadfast line -
  // in its own file and in Spirit Control's copy.
  check("Spiritual Cloning's text updated in both places, the Steadfast Check line gone",
    ["spiritual-cloning", "spirit-control"].map(id => [getTrait(id).text.includes("While you have a Duplicate Minion created through Spiritual Cloning, reduce the Tier of Power of you and any Duplicate Minions created through Spiritual Cloning by 1"),
      getTrait(id).text.includes("If you fail a Steadfast Check while you have Duplicate Minion(s)")]), [[true, false], [true, false]]);
  // Linked: "You cannot enter this Transformation if you cannot enter the listed Enhancement or do not have access to it" (the site's
  // update, 2026-12-17) - said in the Transformation window, never refused. Divinity Unleashed with True God of Time: Linked (Time Power).
  {
    const unleashed = transformation("divinity-unleashed");
    const godOfTime = traitItem(unleashed, "divinity-unleashed-true-god-of-time");
    const timeFreeze = { id: "tf", name: "Time Freeze", type: "maneuver", system: {}, flags: {} };
    const at = (...more) => ({ type: "character", system: { tierOfPower: 3, race: "", skills: {} }, items: [unleashed, godOfTime, ...more] });
    const timePower = transformation("time-power");
    const WIN = fs.readFileSync(path.join(ROOT, "module", "transformation-window.mjs"), "utf8");
    check("Linked (Time Power): not had, said; had with its Prerequisite (Time Freeze) not met, said; had and met, nothing; in the window",
      [T.linkedBlocked(at(), unleashed), T.linkedBlocked(at(timePower), unleashed), T.linkedBlocked(at(timePower, timeFreeze), unleashed),
       WIN.includes("for (const why of T.linkedBlocked(actor, each)) warns.push(`Linked: ${esc(each.name)} cannot be entered without ${esc(why)}.`);"),
       getTrait("aspect-linked").text.includes("You cannot enter this Transformation if you cannot enter the listed Enhancement or do not have access to it.")],
      [["Time Power, which you do not have"], ["Time Power, its Prerequisite not met"], [], true, true]);
  }
  // Picked on the pencil of the Trait that asks for them (`picksGroup` - the user's, 2026-12-15, as Monster Form's choices): Warlock's
  // Wizarding Traits on Master of Magic's, one a Stack; marked "Choose 2 Wizarding Traits" till picked; the row shows the group no more.
  {
    const RACG = await import(modUrl("racial.mjs"));
    const warlock = transformation("warlock", { stacks: 2 });
    const master = traitItem(warlock, "warlock-master-of-magic");
    const owned = { system: {}, items: [warlock, master] };
    warlock.parent = owned; master.parent = owned;
    const plan = T.groupPlanOf(master);
    const noneLabel = RACG.pendingOf(master)?.label;
    const pickedOne = traitItem(warlock, plan.pool[0].id);
    const withOne = { system: {}, items: [warlock, master, pickedOne] };
    for (const each of withOne.items) each.parent = withOne;
    const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
    const ITS = fs.readFileSync(path.join(ROOT, "module", "sheets", "item-talent-sheet.mjs"), "utf8");
    const OPT = fs.readFileSync(path.join(ROOT, "templates", "parts", "talent-options.hbs"), "utf8");
    check("Warlock's Wizarding Traits on Master of Magic's pencil: 2 a 2 Stacks, marked till picked, one picked counted; not on its row while it is had",
      [plan.group.label, plan.choose, plan.pool.length > 1, T.groupPickerOf(warlock, "wizarding-traits", [warlock, master])?.id === master.id,
       noneLabel, T.groupPlanOf(master, withOne.items).picked, RACG.pendingOf(master)?.label,
       SH.includes("groups: file ? groupsOf(item, all).filter(group => !groupPickerOf(item, group.group, all))"),
       ITS.includes("if (picks && await setGroupPicks(this.item, picks)) this.render();"), OPT.includes("data-group-pick")],
      ["Wizarding Traits", 2, true, true, "Choose 2 Wizarding Traits", [plan.pool[0].id], "Choose a Wizarding Trait", true, true, true]);
    // Each group's asking Trait says so: Fiendish Power, Ascended Divine Magic, A Semi-Perfect Step Forward, Style of Super Saiyan.
    check("every group picked on its asking Trait", ["super-demon-fiendish-power", "divinity-unleashed-ascended-divine-magic",
      "perfection-a-semi-perfect-step-forward", "full-power-super-saiyan-style-of-super-saiyan", "warlock-master-of-magic"].map(id => getTrait(id)?.picksGroup),
      ["demonic-traits", "domain-traits", "perfect-traits", "super-saiyan-style-traits", "wizarding-traits"]);
  }
  const divine = transformation("divine-candidate");
  const training = traitItem(divine, "divine-candidate-divine-training");
  const aui = transformation("autonomous-ultra-instinct", { active: true });
  check("Divine Candidate gives Perfect Ki Control to a Transformation with God Ki",
    T.aspectsOf(aui, [divine, training, aui]).some(a => a.id === "perfect-ki-control"), true);
  check("not to one without God Ki", T.aspectsOf(transformation("kaioken", { active: true }), [divine, training]).some(a => a.id === "perfect-ki-control"), false);
}

// --- Stage 3: Awakenings held through a Character ---------------------------------------------------------------------------------

{
  const piccolo = { uuid: "Actor.piccolo", name: "Piccolo", system: { attributes: { agility: { score: 9 }, force: { score: 14 },
    tenacity: { score: 12 }, scholarship: { score: 4 }, insight: { score: 11 }, magic: { score: 13 }, personality: { score: 5 } } } };
  const seventeen = { uuid: "Actor.seventeen", name: "Android 17", system: { attributes: { agility: { score: 15 }, force: { score: 8 },
    tenacity: { score: 14 }, scholarship: { score: 6 }, insight: { score: 12 }, magic: { score: 3 }, personality: { score: 7 } } } };
  const world = { [piccolo.uuid]: piccolo, [seventeen.uuid]: seventeen };
  const before = globalThis.fromUuidSync;
  globalThis.fromUuidSync = uuid => world[uuid] ?? null;
  const absorption = transformation("absorption");
  const owner = { system: { conditions: { "absorption-awakening": 2 } }, getFlag: (scope, key) => (key === "absorbedWith")
    ? [{ uuid: piccolo.uuid, name: "Piccolo", temporary: true }, { uuid: seventeen.uuid, name: "Android 17" }] : null, items: [absorption] };
  absorption.parent = owner;
  check("Absorption's stacks are the Absorb Maneuver's marks", [T.stacksOf(absorption), T.inUse(absorption)], [2, true]);
  check("each stack's Absorbed Character, and whether it is Temporary", T.ownersOf(absorption).map(o => [o.name, o.temporary]),
    [["Piccolo", true], ["Android 17", false]]);
  check("+1 in each Absorbed Character's three highest Attribute Scores (Piccolo FO MA TE, 17 AG TE IN)",
    Object.fromEntries(Object.entries(T.bonusesOf(absorption)).map(([k, b]) => [k, T.bonusWritten(b)]).sort()),
    { agility: "1", force: "1", insight: "1", magic: "1", tenacity: "2" });
  const overtaken = transformation("overtaken", { choices: [{ key: "owner", value: piccolo.uuid }] });
  check("Overtaken: +2 in the Possessing Character's three highest", Object.fromEntries(Object.entries(T.bonusesOf(overtaken))
    .map(([k, b]) => [k, T.bonusWritten(b)]).sort()), { force: "2", magic: "2", tenacity: "2" });
  check("none chosen, none", T.bonusesOf(transformation("inherited-life")), {});
  globalThis.fromUuidSync = before;
  const unifiedFile = T.transformationFile("unified");
  check("Unified: the Unify Maneuver's marks and Merged Characters", [unifiedFile.stacksFromCondition, unifiedFile.ownersFromFlag],
    ["unified-awakening", "unifiedWith"]);
  check("Absorb and Unify make the Awakening where it is not had", fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8")
    .match(/ensureConditionAwakening\(actor, "(absorption|unified)-awakening"\)/g)?.length, 3);
}

// --- Stage 4: entering and leaving ------------------------------------------------------------------------------------------------

{
  const kk = transformation("kaioken", { grade: 3 });
  check("its own Stress Test Requirement: its Grade's line (Kaioken Grade 3: 10)", T.ownStressRequirement(kk, {}, [kk]), 10);
  check("Higher Scales +2 each, Prelude -3 (Super Saiyan 1: 12 + 4 - 3)",
    T.ownStressRequirement(transformation("super-saiyan-1"), { scales: 2, prelude: true }, []), 13);
  const ssj1 = transformation("super-saiyan-1", { active: true });
  const kaioken = transformation("kaioken", { grade: 1 });
  const actor = { system: {}, items: [ssj1, kaioken] };
  for (const item of actor.items) item.parent = actor;
  const kaiokenOnSsj1 = T.stressRequirementFor(actor, kaioken, { grade: 1 });
  check("with another in use: the highest, and half of the other (SSJ1 12 + Kaioken 6 / 2)", kaiokenOnSsj1.requirement, 15);
  // From one Enhancement into another (the owner's, 2026-12-23): the one left counts too - reverted first, it does not.
  {
    const into = (items, item, options) => {
      const who = { system: {}, items };
      for (const each of items) each.parent = who;
      const worked = T.stressRequirementFor(who, item, options);
      return [worked.requirement, worked.natural, worked.outgoing.length];
    };
    const form = () => transformation("super-saiyan-1", { active: true });
    const old = (more = {}) => transformation("kaioken", { grade: 1, active: true, ...more });
    const next = transformation("enraged");
    const godly = transformation("super-saiyan-2");
    check("a Form + an Enhancement into another Enhancement: the three (12 + 10/2 + 6/2); the old one reverted first, two (12 + 10/2); with no Form, the two (10 + 6/2)",
      [into([form(), old(), next], next), into([form(), old({ active: false }), next], next), into([old(), next], next)], [[20, false, 1], [17, false, 0], [13, false, 1]]);
    const again = old();
    check("the Enhancement in use entered again at another Grade: counted once (12 + 6/2); a Form into another: the Form left is not counted",
      [into([form(), again], again, { grade: 1 }), into([form(), old(), godly], godly)[2]], [[15, false, 0], 0]);
  }
  const ssj2 = transformation("super-saiyan-2");
  const inSsj1 = { system: {}, items: [ssj1, ssj2] };
  for (const item of inSsj1.items) item.parent = inSsj1;
  check("Step-by-Step within its Line: 2 lower (SSJ1 into SSJ2: 16 - 2), the Form left not counted",
    T.stressRequirementFor(inSsj1, ssj2).requirement, 14);
  const fullPower = transformation("full-power-evolved");
  const onSsj1 = { system: {}, items: [ssj1, fullPower] };
  for (const item of onSsj1.items) item.parent = onSsj1;
  check("an Evolved Stage's: its Original's and its sum, one Requirement with the Form (SSJ1 12 + 2), Step-by-Step 2 lower into its higher Tier",
    [T.ownStressRequirement(fullPower, {}, onSsj1.items), T.stressRequirementFor(onSsj1, fullPower).requirement], [14, 12]);
  check("its Tier of Power Requirement: an Evolved Stage's +1 over its Original's", T.tierRequirementOf(fullPower, T.fileOf(fullPower), onSsj1.items), 3);
  const nullStage = transformation("full-suppression");
  const alone = { system: {}, items: [nullStage] };
  nullStage.parent = alone;
  check("Natural, alone: no Stress Test", T.stressRequirementFor(alone, nullStage).natural, true);
  check("not Natural beside one that is not", T.stressRequirementFor(actor, kaioken).natural, false);
  check("the Revert Maneuver: a Core Rule Maneuver that reverts", [getTrait("revert")?.reverts, getTrait("revert")?.source], [true, "Core Rule"]);
  check("the Transformation Maneuver fires Triggered/Transform as it enters one - ticked with Apply effects on its card (the user's, 2026-11-21)",
    ['await card.setFlag(SCOPE, MOMENT_FLAG, { moment: "transform"', '"end-of-turn", "transform"]', '((card.moment === "transform") ? { ...(card.transformContext ?? {}), cardId: message.id } : {})']
      .map(line => fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").includes(line)), [true, true, true]);
  check("Evil Saiyan's Berserk a State, its Aura Tail a Special Maneuver", [getTrait("berserk")?.kind, getTrait("aura-tail")?.special], ["states", true]);
}

// --- Stage 5: Forms, Lines and the Aspects of a moment ------------------------------------------------------------------------------

{
  const ssj1 = transformation("super-saiyan-1", { active: true });
  check("in a Form: Ki Multiplier", [T.inAForm({ items: [ssj1] }), T.inAForm({ items: [transformation("full-suppression", { active: true })] }),
    T.inAForm({ items: [transformation("kaioken", { active: true })] })], [true, false, false]);
  // Transformation Boost's, ticked in the attack window where it holds: a Transcended Enhancement too, a Null Stage never.
  check("in a Form or Transcended Enhancement", [[transformation("super-saiyan-1", { active: true })], [transformation("divine-acclimation", { active: true })],
    [transformation("divine-acclimation", { active: true }), transformation("kaioken", { active: true })], [transformation("kaioken", { active: true, transcended: true })],
    [transformation("super-saiyan-1", { active: false })]].map(items => T.inAFormOrTranscended({ items })), [true, false, false, true, false]);
  const prepared = holding([transformation("super-saiyan-1", { active: true })]);
  check("its Ki Multiplier named in the hovers", (prepared.system.effects.slots["kiMultiplier.always"] === true), true);
  const ssj3 = transformation("super-saiyan-3", { active: true });
  const owner = { items: [ssj3] };
  ssj3.parent = owner;
  const draining = T.combineAspects(owner).find(a => a.id === "draining");
  check("Draining: 3 x its level x the highest Tier of Power Requirement in use (SSJ3: Draining 4, Tier 4)",
    T.aspectScript(draining).includes("ki.value -= floor(3 * 4 * 4 / halved.draining);"), true);
  const innate = T.combineAspects({ items: [transformation("oozaru", { active: true })] }).find(a => a.id === "innate-state");
  check("Innate State: each State in brackets entered", T.aspectScript(innate).split("\n").filter(l => l.startsWith("enterState")),
    ["enterStateWhileIn(feral);", "enterStateWhileIn(raging);"]);
  const growth = T.combineAspects({ items: [transformation("oozaru", { active: true })] }).find(a => a.id === "growth");
  check("Growth 3: Gigantic", T.aspectScript(growth).includes("allow size.growth.gigantic;"), true);
  check("S-Cells' Options found, kept off its Traits", [T.traitFilesOf(T.transformationFile("super-saiyan-1")).map(t => t.name),
    ["s-cells-super-surger", "s-cells-super-speed", "s-cells-super-sturdy", "s-cells-super-specialist"].map(id => getTrait(id)?.optionOf)],
    [["S-Cells", "Golden Power", "This is a Super Saiyan"], Array(4).fill("super-saiyan-1-s-cells")]);
  const weak = transformation("super-saiyan-1", { active: true });
  weak.parent = { system: { ki: { value: 10, max: 100 } }, items: [weak] };
  check("Weakening (none on SSJ1): its bonuses whole", T.bonusWritten(T.bonusesOf(weak).force), "1(T)");
  check("Suppressed Divinity's Unique Abilities given with Divine Role", getTrait("suppressed-divinity-divine-role")?.grantsUnique?.toString(),
    "injury-transfer,space-time-connection");
  check("a Mastery Trait's Aspects - This is a Super Saiyan: Draining and Power High lost, Natural and Heartbeat gained",
    (() => {
      const mastered = transformation("super-saiyan-1", { active: true, mastery: 1 });
      const trait = traitItem(mastered, "super-saiyan-1-this-is-a-super-saiyan");
      return T.aspectsOf(mastered, [mastered, trait]).map(a => a.id).filter(id => ["draining", "power-high", "natural", "heartbeat"].includes(id)).sort();
    })(), ["heartbeat", "natural"]);
  // The site's update (checklist, 2026-12-18): Super Sturdy, the Option chosen, makes Super Saiyan 1 Armored below the Injured Health
  // Threshold - S-Cells' header (an Option's own header is not read). Its "if" is answered by the effects language (conditions.mjs).
  await import(modUrl("effects/conditions.mjs"));
  check("S-Cells' Super Sturdy: Armored below the Injured Health Threshold, not above it, not with another Option", ["injured", "healthy", "speed"]
    .map(state => {
      const ssj1 = transformation("super-saiyan-1", { active: true });
      const cells = traitItem(ssj1, "super-saiyan-1-s-cells");
      cells.system.chosen = [{ key: "option", value: (state === "speed") ? "s-cells-super-speed" : "s-cells-super-sturdy" }];
      const actor = { system: { threshold: { key: (state === "healthy") ? "healthy" : "injured" }, effects: { slots: {} } }, items: [ssj1, cells] };
      ssj1.parent = actor; cells.parent = actor; actor.system.parent = actor;
      return T.aspectsOf(ssj1, [ssj1, cells]).some(a => a.id === "armored");
    }), [true, false, false]);
}

// --- Stage 6: Evolved Stages --------------------------------------------------------------------------------------------------------

{
  const { transformationQuestion } = await import(modUrl("aside.mjs"));
  const FP = await import(modUrl("full-power.mjs"));
  const owner = list => { const actor = { system: { capacity: { max: 40 } }, items: list }; for (const item of list) item.parent = actor; return actor; };
  // Pinnacle: Legendary (Pinnacle 1) on Full Power (Pinnacle 2) together; two without it, one by the other.
  {
    const ssj1 = transformation("super-saiyan-1", { active: true });
    const fp = transformation("full-power-evolved", { active: true });
    const legendary = transformation("legendary-evolved");
    const both = owner([ssj1, fp, legendary]);
    check("Pinnacle: Legendary goes on Full Power (one of them at level 2), the Form kept", T.inUseChanges(both.items, legendary, true), []);
    const golden = transformation("golden-oozaru", { active: true });
    const force = transformation("full-force-super-saiyan-2");
    const pair = owner([transformation("super-saiyan-2", { active: true }), golden, force]);
    check("two Evolved Stages without Pinnacle: the one entered puts the other by",
      T.inUseChanges(pair.items, force, true), [{ _id: golden.id, "system.active": false }]);
    check("the Form, Full Power and Legendary one Stress Test Requirement - both sums (SSJ1 12 + 2 + 5; Same as Original: no Step-by-Step)",
      T.stressRequirementFor(both, legendary).requirement, 19);
    const kk = transformation("kaioken", { grade: 1 });
    const withKaioken = owner([transformation("super-saiyan-1", { active: true }), transformation("full-power-evolved", { active: true }), kk]);
    check("an Enhancement beside a Form and its Evolved Stage: the two as one, then half of the Enhancement's (12 + 2 + 6 / 2)",
      T.stressRequirementFor(withKaioken, kk).requirement, 17);
  }
  // Autonomous Ultra Instinct: added whole, less twice the highest Tier of Power Requirement of the others.
  {
    const aui = transformation("autonomous-ultra-instinct");
    const into = owner([transformation("super-saiyan-1", { active: true }), aui]);
    check("Autonomous Ultra Instinct: SSJ1's 12, and its own 12 less 2 x 2 whole (Angelic Technique (1))",
      T.stressRequirementFor(into, aui).requirement, 20);
    check("alone: its own", T.stressRequirementFor(owner([aui]), aui).requirement, 12);
  }
  // Tier of Power: relative to the Original's as written, not its Higher Scales; its Form Type the Original's ("Same").
  {
    const scaled = transformation("super-saiyan-1", { active: true, scales: 2 });
    const fp = transformation("full-power-evolved", { active: true });
    const actor = owner([scaled, fp]);
    check("Full Power's Tier of Power Requirement: SSJ1's written 2 + 1, its Higher Scales not counted", T.tierRequirementOf(fp), 3);
    check("its Form Type the Original's (Same as Original Form)", T.formTypeFor(fp, actor.items), "alternate");
  }
  // Mastered, Fully Mastered, [Acclimated].
  {
    const ssj2 = transformation("super-saiyan-2", { active: true, mastery: 1 });
    check("Mastered once; Fully Mastered with every Difficult level (SSJ2 Difficult 1: twice); Peaked counts as both",
      [T.isMastered(ssj2), T.isFullyMastered(ssj2), T.isFullyMastered(transformation("full-power-evolved"))], [true, false, true]);
    const rampagingOf = mastery => {
      const form = transformation("super-saiyan-1", { active: true, mastery });
      const legendary = transformation("legendary-evolved", { active: true });
      const trait = traitItem(legendary, "legendary-evolved-unlimited-power");
      const actor = owner([form, legendary, trait]);
      return [T.aspectsOf(legendary, actor.items).some(a => a.id === "rampaging"), transformationQuestion("originalMastered", actor)];
    };
    check("[Acclimated]: Legendary's Rampaging gone and originalMastered once the Form it is on is Mastered", [rampagingOf(0), rampagingOf(1)],
      [[true, false], [false, true]]);
  }
  // What does not fit, said.
  {
    const golden = transformation("golden-oozaru", { active: true });
    const fp = transformation("full-power-evolved", { active: true });
    check("said, not refused: Golden Oozaru on SSJ1 (Unique to Oozaru); Full Power on an unmastered SSJ1",
      [T.evolvedUnmet(golden, owner([transformation("super-saiyan-1", { active: true }), golden]).items),
       T.evolvedUnmet(fp, owner([transformation("super-saiyan-1", { active: true }), fp]).items),
       T.evolvedUnmet(fp, owner([transformation("super-saiyan-1", { active: true, mastery: 1 }), fp]).items)],
      ["Unique to Oozaru", "Super Saiyan 1 is not Mastered", ""]);
  }
  // Stress taken off by another's Trait: Legendary Super Saiyan's 3 off the Legendary on its Form.
  {
    const fpssj = transformation("full-power-super-saiyan", { active: true });
    const style = traitItem(fpssj, "full-power-super-saiyan-legendary-super-saiyan");
    const legendary = transformation("legendary-evolved");
    const actor = owner([fpssj, style, legendary]);
    check("Legendary Super Saiyan (2): the Legendary Evolved Stage on its Form 3 lower (5 - 3)", T.evolvedAdd(legendary, {}, actor.items), 2);
  }
  // Signature Techniques given as a Trait's data.
  {
    const fire = FP.techniqueItemsFrom(getTrait("golden-oozaru-golden-beast"), "r0");
    check("Golden Beast (4): Fire Breath - Super, Magic (Elemental: Fire), 13(T), its four features, Restricted to Golden Oozaru",
      fire.map(item => [item.name, item.system.signature.level, item.system.signature.profile, item.system.signature.fixedKiPerTier,
        item.system.signature.features.map(f => `${f.id}:${f.ranks}:${f.choice}`)]),
      [["Fire Breath", "super", "elementalFire", 13, ["terrain-destruction:2:", "widespread-assault:1:cone", "concentrated-strike:1:",
        "restricted-transformation:2:golden-oozaru"]]]);
    check("Villainous Form (1): the five Evil Techniques", FP.techniqueItemsFrom(getTrait("evil-aura-villainous-form")).map(item => item.name),
      ["Baked Sphere", "Gigantic Ki Blast", "Marbling Drop", "Peeler Storm", "Rage Saucer"]);
  }
  // Restricted - Transformation / Untransformed.
  {
    const nullStage = owner([transformation("full-suppression", { active: true })]);
    const inSsj1 = owner([transformation("super-saiyan-1", { active: true })]);
    const inKaioken = owner([transformation("kaioken", { active: true })]);
    check("the Normal State: a Null Stage is it; Restricted - Transformation by kind, Line and id (a Variant counting as its original)",
      [T.inNormalState(nullStage), T.inNormalState(inSsj1), T.inTransformationOf(inSsj1, "form"), T.inTransformationOf(nullStage, "form"),
       T.inTransformationOf(inSsj1, "line:super-saiyan"), T.inTransformationOf(inSsj1, "enhancement"), T.inTransformationOf(inKaioken, "kaioken"),
       T.inTransformationOf(owner([transformation("evil-saiyan", { active: true })]), "evil-aura")],
      [true, false, true, false, true, false, true, true]);
    const CHT = fs.readFileSync(path.join(ROOT, "module", "technique-use.mjs"), "utf8");
    check("refused as the Technique is used", [CHT.includes("inTransformationOf(actor, wanted)"), CHT.includes("!inNormalState(actor)"),
      getTrait("restricted-transformation")?.choose], [true, true, "transformation"]);
  }
  // The Ki Wager of 1/4 of the Max Capacity.
  {
    const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("a Ki Wager of 1/4 of the Max Capacity: Strike, Wound, Damage Category; half the wager (Limitless)",
      [CH.includes('slotPart(attacker, "strike.heavyWager", heavyWager(attacker, attack)'), CH.includes('slotPart(attacker, "wound.heavyWager"'),
       CH.includes("heavyWager(actor, { kiWager })"), CH.includes("...halfWagerParts(attacker, attack),")], [true, true, true, true]);
    check("Full Force Super Saiyan 2's two Slots read by Item (scripts compiled)", [getTrait("full-force-super-saiyan-2-sparking-limit-break")
      .script.includes("strike.heavyWager += 1(T);"), getTrait("super-saiyan-2-sparking-momentum").script.includes("attack.damageCategory.heavyWager += 1;")],
      [true, true]);
  }
  // Golden Beast (1): failing, the Form kept.
  check("Golden Oozaru fails into the Form it is on (failsInto: original)", [getTrait("golden-oozaru")?.failsInto,
    fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").includes('(String(T.fileOf(each)?.failsInto ?? "") === "original")')],
    ["original", true]);
}


// --- Stage 7: what surrounds them -----------------------------------------------------------------------------------------------

{
  const { transformationQuestion } = await import(modUrl("aside.mjs"));
  const owner = list => { const actor = { system: {}, items: list }; for (const item of list) item.parent = actor; return actor; };
  const racialOf = traitId => ({ id: `r${++ids}`, name: getTrait(traitId).name, type: "racial", flags: { "dbu-ttrpg": { sourceId: traitId } },
    system: { script: getTrait(traitId).script, chosen: [] } });
  // What gives a Transformation, what takes off its Stress, what gives it an Aspect.
  {
    const evil = transformation("evil-saiyan");
    const actor = owner([evil, racialOf("evil-saiyan-of-legend")]);
    check("Evil Saiyan of Legend: Evil Saiyan given, 3 lower (13 - 3), Natural (LV2)",
      [String(getTrait("evil-saiyan-of-legend").grantsTransformation), T.ownStressRequirement(evil, {}, actor.items),
       T.aspectsOf(evil, actor.items).find(a => a.id === "natural")?.level], ["evil-saiyan", 10, 2]);
    check("Emperor: every Stage of Metamorphosis given; Searing Anger, Return to Heritage, Discarded Divinity, Tremendous Lord, Legendary Saiyan, "
      + "True God of Time theirs", ["emperor", "searing-anger", "return-to-heritage", "discarded-divinity", "tremendous-lord", "legendary-saiyan",
        "divinity-unleashed-true-god-of-time"].map(id => String(getTrait(id)?.grantsTransformation ?? "")),
      ["full-suppression,heavy-suppression,partial-suppression,true-form", "seething-fury", "feral-fist", "true-angel", "great-namekian",
       "legendary-evolved", "time-power"]);
    const RAC = fs.readFileSync(path.join(ROOT, "module", "racial.mjs"), "utf8");
    check("given as the Trait is added, gone with it (grantedBy; a Transformation deleted takes its Traits)",
      [RAC.includes("for (const option of chosenOptions(item)) await giveTransformations(actor, item, trait, listOf(option.grantsTransformation), option.id);"), RAC.includes('await given.setFlag("dbu-ttrpg", "grantedBy", item.id);'),
       fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8").includes("export function registerTransformationHooks()"),
       fs.readFileSync(path.join(ROOT, "module", "dbu-ttrpg.mjs"), "utf8").includes("registerTransformationHooks();")], [true, true, true, true]);
  }
  check("Saiyan Heritage's Tailed gives the Oozaru; Tailless in a Form or Enhancement", [String(getTrait("tailed")?.grantsTransformation ?? ""),
    getTrait("tailless")?.script.includes("if (inFormOrTranscended || inEnhancement) {")], ["oozaru", true]);
  // The Awakening Limit of a Fusion and of an Adversary.
  check("a Fusion's Awakening Limit its own table (base Tier 2: 4 / 2); an Adversary's none",
    [(l => [l.lesserMax, l.greaterMax])(T.awakeningCount({ type: "fusion", system: { baseTierOfPower: 2 }, items: [] })),
     T.awakeningCount({ type: "adversary", system: { baseTierOfPower: 2 }, items: [] }).none], [[4, 2], true]);
  // The questions the effects language asks.
  {
    const oozaru = owner([transformation("oozaru", { active: true })]);
    const transcended = owner([transformation("lightspeed-mode", { active: true, transcended: true }), transformation("kaioken", { active: true })]);
    check("inTransformation, inFormOrTranscended, inEnhancement, enhancementsAtLeast, transformedTierAtLeast",
      [transformationQuestion("inTransformation", oozaru, "oozaru"), transformationQuestion("inFormOrTranscended", oozaru),
       transformationQuestion("inFormOrTranscended", transcended), transformationQuestion("inEnhancement", transcended),
       transformationQuestion("enhancementsAtLeast", transcended, 2), transformationQuestion("transformedTierAtLeast", oozaru, 2),
       transformationQuestion("transformedTierAtLeast", owner([transformation("super-saiyan-3", { active: true })]), 4)],
      [true, true, true, true, true, false, true]);
  }
  // The Stress Test to remain.
  check("to remain in them: their Requirement together (SSJ1 12 + Kaioken 6 / 2); none where all are Natural",
    [T.stressRequirementInUse(owner([transformation("super-saiyan-1", { active: true }), transformation("kaioken", { active: true, grade: 1 })])).requirement,
     T.stressRequirementInUse(owner([transformation("full-suppression", { active: true })])).natural], [15, true]);
  {
    const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("forced: a Health Threshold's Steadfast Check failed, Straining at the start of a turn; Ki at 0 said in a window",
      [CH.includes('if (failed.length) await forcedStressTest(actor, "A Steadfast Check failed");'), getTrait("aspect-straining")?.script.includes("stressTest();"),
       fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8").includes('(await import("./chat.mjs")).kiEmptied(actor);')],
      [true, true, true]);
  }
  // No Energy: those with the God Ki Aspect by the Divine Ki, any other by the Ki; what is Linked to one left goes with it.
  {
    const left = (ki, divine, list) => T.outOfEnergy({ ...owner(list), system: { ki: { value: ki }, divineKi: { value: divine } } })
      .map(item => item.system.transformationId).sort();
    const blue = () => [transformation("super-saiyan-blue", { active: true }), transformation("super-saiyan-blue-evolved", { active: true }), transformation("enraged", { active: true })];
    const instinct = () => [transformation("ultra-instinct-sign", { active: true }), transformation("autonomous-ultra-instinct", { active: true })];
    check("No Energy: Blue and its Evolved Stage at 0 Divine Ki, Enraged at 0 Ki; Ultra Instinct with its Linked Enhancement; nothing while both last",
      [left(5, 0, blue()), left(0, 5, blue()), left(0, 0, blue()), left(5, 5, blue()), left(5, 0, instinct()), left(0, 5, instinct()), left(0, 0, [transformation("super-saiyan-1", { active: false })])],
      [["super-saiyan-blue", "super-saiyan-blue-evolved"], ["enraged"], ["enraged", "super-saiyan-blue", "super-saiyan-blue-evolved"], [],
       ["autonomous-ultra-instinct", "ultra-instinct-sign"], ["ultra-instinct-sign"], []]);
    check("asked as either comes to 0", fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8").includes('["system.ki.value", "system.divineKi.value"].some(path =>'), true);
  }
  // New Level of Power.
  {
    const lifted = holding([transformation("super-saiyan-1", { active: true, newLevel: true })]);
    const plain = holding([transformation("super-saiyan-1", { active: true })]);
    check("New Level of Power: Tier of Power 1 higher and the Stress Bonus 1(bT), named in the hovers",
      [lifted.system.tierOfPower - plain.system.tierOfPower, partsOf(lifted, "tierOfPower").some(([source]) => /New Level of Power/.test(String(source)))],
      [1, true]);
  }
  // Power Advantage.
  check("Power Advantage: an Action more the Round it is gained (combat.mjs powerAdvantages)",
    [fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8").includes("const advantaged = [...await powerAdvantages(combat), ...(await import(\"./transformations.mjs\")).limitedNotices(combat)];"),
     fs.readFileSync(path.join(ROOT, "module", "data", "actor-character.mjs"), "utf8").includes("+ powerAdvantageNow(this)),")], [true, true]);
  // Emperor (2): an Arcosian Form part of Metamorphosis.
  check("the Line a Form is part of: its own", T.lineOf(T.transformationFile("heavy-suppression"), []), "metamorphosis");
}

// --- Stage 7: Adversaries and Fusions -------------------------------------------------------------------------------------------

{
  const owner = list => { const actor = { system: {}, items: list }; for (const item of list) item.parent = actor; return actor; };
  // Narrative Transformation (1).
  {
    const oozaru = transformation("oozaru");
    const narrative = { id: `r${++ids}`, name: "Narrative Transformation", type: "racial", flags: { "dbu-ttrpg": { sourceId: "narrative-transformation" } },
      system: { chosen: [{ key: "narrative-transformation", value: "oozaru" }] } };
    const alone = owner([oozaru, narrative]);
    const kk = transformation("kaioken", { active: true });
    const withOther = owner([transformation("oozaru"), kk, { ...narrative, id: `r${++ids}` }]);
    check("Narrative Transformation (1): the Form chosen with no Stress Test alone - with another in use, one",
      [T.stressRequirementFor(alone, oozaru).natural, T.stressRequirementFor(withOther, withOther.items[0]).natural], [true, false]);
  }
  // Fused Transformation (4) and the Fused Forms.
  {
    const a = owner([transformation("super-saiyan-1"), transformation("kaioken")]);
    const b = owner([transformation("super-saiyan-1"), transformation("oozaru")]);
    a.uuid = "Actor.a"; b.uuid = "Actor.b";
    const before = globalThis.fromUuidSync;
    globalThis.fromUuidSync = uuid => ({ "Actor.a": a, "Actor.b": b })[uuid] ?? null;
    const ssj1 = transformation("super-saiyan-1", { active: true });
    const modifier = { id: `r${++ids}`, name: "Fused Transformation", type: "racial", flags: { "dbu-ttrpg": { sourceId: "fused-transformation" } }, system: {} };
    const fusion = { type: "fusion", system: { fusion: { fused: [{ uuid: "Actor.a" }, { uuid: "Actor.b" }] } }, items: [ssj1, modifier] };
    for (const item of fusion.items) item.parent = fusion;
    check("Fused Transformation: the Fused Form (both have SSJ1), its AG/FO/TE/MA 1(T) higher as an Alternate Form",
      [T.fusedFormIds(fusion), T.bonusWritten(T.bonusesOf(ssj1).force), T.bonusWritten(T.bonusesOf(ssj1).insight)], [["super-saiyan-1"], "2(T)", "1(T)"]);
    globalThis.fromUuidSync = before;
  }
  {
    const FM = fs.readFileSync(path.join(ROOT, "module", "fusion-make.mjs"), "utf8");
    check("a Fusion's Transformations: each once, the one Mastered most with its Traits, none in use; Enhanced and Fused Transformation's "
      + "Prerequisites read", [FM.includes("const keptTransformations = new Set("), FM.includes("Object.assign(data.system, { active: false, newLevel: false"),
        FM.includes('"enhanced-fusion": { ok: formSets.every(set => !set.size)'), FM.includes('"fused-transformation": { ok: sharedForms.length > 0')],
      [true, true, true, true]);
    const V = fs.readFileSync(path.join(ROOT, "module", "villainous.mjs"), "utf8");
    check("\"Face Me at Full Power\" and \"Stop Wasting My Time\" no longer waiting", [V.includes("const WAITING"),
      V.includes('if (maneuver.id === "face-me-at-full-power") {'), V.includes('"flags.dbu-ttrpg.stopWastingBy"'),
      getTrait("second-phase").script.includes("transformationOutOfSequence();")], [false, true, true, true]);
  }
}

// --- The Possess Maneuver ------------------------------------------------------------------------------------------------------

{
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  const possess = getTrait("possess");
  check("Possess: a Special Maneuver of 2 Actions once a Round, its Exploit on the first Clash lost, Overtaken the Awakening it gives",
    [possess?.special, possess?.actionCost, possess?.usageLimit, possess?.exploitOnLoss, possess?.givesAwakening, T.kindOf(T.transformationFile(possess?.givesAwakening))],
    [true, 2, "1/round", true, "overtaken", "awakening"]);
  check("its door, its two Clashes, the possession by the GM and its end as the Awakening goes",
    [UM.includes('if (maneuver.id === "possess") {'), CH.includes("if (clash.possessing && clash.result && !clash.possessing.applied)"),
     CH.includes('saves: ["impulsive"],'), CH.includes('case "possess": return possessCharacter('), CH.includes("await T.gainTemporaryAwakening(target, awakening, 2);"),
     fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8").includes('(await import("./chat.mjs")).releasePossession(actor);')],
    [true, true, true, true, true, true]);
  check("given in the Liquid State (Parasitic Biology, Genes of a Parasite) and the Ball Form; Roomy Biology, Mutualism, Tuffle Parasite answer it",
    [getTrait("parasitic-biology").script.includes("allow maneuver.possess;"), getTrait("focus-genes-of-a-parasite").script.includes("allow maneuver.possess;"),
     getTrait("personified-dragon-ball").script.includes("allow maneuver.possess;"), getTrait("roomy-biology").script.includes("allow roomy.possessHold;"),
     getTrait("mutualism").script.includes("allow mutualism.noControl;"), getTrait("tuffle-parasite").script.includes("allow tuffleParasite.minion;")],
    [true, true, true, true, true, true]);
}

// --- Chaotic Majin, Pure Form, Prelude, the Chaos Die ------------------------------------------------------------------------------

{
  const owner = list => { const actor = { system: {}, items: list }; for (const item of list) item.parent = actor; return actor; };
  const racialOf = traitId => ({ id: `r${++ids}`, name: getTrait(traitId).name, type: "racial", flags: { "dbu-ttrpg": { sourceId: traitId } },
    system: { script: getTrait(traitId).script, chosen: [] } });
  // Any Trait's Aspect for a Transformation by its name: Absolute Chaos's.
  {
    const aspectsAt = mastery => {
      const pure = transformation("pure-form", { mastery });
      const actor = owner([pure, racialOf("absolute-chaos")]);
      const held = T.aspectsOf(pure, actor.items);
      return [held.some(a => a.id === "prelude"), held.find(a => a.id === "natural")?.level ?? 0];
    };
    check("Absolute Chaos: Pure Form given Prelude by its name; Natural (LV1) once Mastered, (LV2) Fully Mastered (Difficult 3: 4 Masteries)",
      [aspectsAt(0), aspectsAt(1), aspectsAt(4)], [[true, 0], [true, 1], [true, 2]]);
    check("given by its name or its id, a Line, any", [T.namesTransformation("Pure Form", T.transformationFile("pure-form")),
      T.namesTransformation("pure-form", T.transformationFile("pure-form")), T.namesTransformation("line:super-saiyan", T.transformationFile("super-saiyan-2")),
      T.namesTransformation("any", T.transformationFile("kaioken")), T.namesTransformation("Oozaru", T.transformationFile("kaioken"))],
      [true, true, true, true, false]);
    const pure = transformation("pure-form");
    const chaos = transformation("internalized-chaos", { active: true });
    const actor = owner([chaos, pure, racialOf("absolute-chaos")]);
    check("Absolute Chaos (4): Pure Form the Pure Majin Line's Stage 1 - Step-by-Step 2 lower from Internalized Chaos (12 - 2, alone in it)",
      [T.lineOf(T.fileOf(pure), actor.items), T.stageOf(T.fileOf(pure), actor.items), T.stressRequirementFor(actor, pure).requirement],
      ["pure-majin", 1, 10]);
    check("and both given with it", String(getTrait("absolute-chaos").grantsTransformation), "pure-form,internalized-chaos");
  }
  // Prelude: the last Trait left out, its Permanent effects kept.
  {
    const pure = transformation("pure-form", { active: true, prelude: true });
    const unpredictable = traitItem(pure, "pure-form-unpredictable");
    const erratic = traitItem(pure, "pure-form-erratic-majin");
    const actor = owner([pure, unpredictable, erratic]);
    const plain = transformation("pure-form", { active: true });
    const kept = traitItem(plain, "pure-form-unpredictable");
    owner([plain, kept]);
    check("Prelude: Pure Form's last Trait (Unpredictable) left out, the first kept; without Prelude, had",
      [T.transformationTraitAside(unpredictable, actor.items), T.transformationTraitAside(erratic, actor.items), T.transformationTraitAside(kept, plain.parent.items)],
      ["prelude", "", ""]);
  }
  // Pure Chaos (1): Legendary, 9 more Stress, its Legendary Trait had.
  {
    const at = mastery => {
      const pure = transformation("pure-form", { active: true, mastery });
      const pureChaos = traitItem(pure, "pure-form-pure-chaos");
      const legend = traitItem(pure, "pure-form-sensation-of-purity");
      const actor = owner([pure, pureChaos, legend]);
      return [T.formTypeFor(pure, actor.items), T.ownStressRequirement(pure, {}, actor.items), T.transformationTraitAside(legend, actor.items)];
    };
    check("Pure Chaos (third Mastery): Pure Form Legendary, Stress 12 + 9, Sensation of Purity applying; before it, Alternate",
      [at(2), at(3)], [["alternate", 12, "legendary"], ["legendary", 21, ""]]);
  }
  // The Chaos Die: its mark, read.
  {
    const withDie = (stacks, mastery = 0) => {
      const pure = transformation("pure-form", { active: true, mastery });
      const items = [pure, traitItem(pure, "pure-form-erratic-majin"), traitItem(pure, "pure-form-pure-chaos")];
      const actor = holding(items);
      const plain = holding([transformation("pure-form", { active: true, mastery })]);
      void plain;
      actor.system.conditions = { ...(actor.system.conditions ?? {}), "chaos-die": stacks };
      return actor;
    };
    const die = getTrait("chaos-die");
    check("the Chaos Die: a mark of 6 stacks at most, not a Combat Condition, each result said",
      [die?.kind, Number(die?.maxStacks), String(die?.combatCondition), die?.result6], ["conditions", 6, "false", "Combat Rolls and Soak Value 1(T) higher"]);
    void withDie;
    const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("rolled at the start of the Round once (whatever gives it), rerolled and nudged as asked, then its Moment",
      [CH.includes('if (actor.getFlag?.(SCOPE, "chaosRound") === roundKey()) return;'), CH.includes('await answerFor(actor, "chaos-die", { natural: result });'),
       getTrait("pure-form-erratic-majin").script.includes("chaosDie(start);"), getTrait("internalized-chaos-chaotic-entity").script.includes("allow chaos.reroll;"),
       getTrait("pure-form-unpredictable").script.includes("allow chaos.nudge;")], [true, true, true, true, true]);
    check("Unpredictable (5)(6): asked every Round, never Automatic (the user's)", ["chosen, effect 5]", "chosen, effect 6]"]
      .map(each => getTrait("pure-form-unpredictable").script.includes(`[triggered/start-of-round, ${each}`)), [true, true]);
  }
}

// --- An Aspect given on a condition ----------------------------------------------------------------------------------------------

{
  await import(modUrl("effects/conditions.mjs"));
  const { transformationQuestion } = await import(modUrl("aside.mjs"));
  const armored = (id, system, traitId, actorSystem) => {
    const item = transformation(id, system);
    const trait = traitItem(item, traitId);
    const actor = { system: actorSystem, items: [item, trait] };
    item.parent = actor; trait.parent = actor;
    return T.aspectsOf(item, actor.items).some(a => a.id === "armored");
  };
  check("Pinnacle of Legacy: Armored in the Undying State, not out of it",
    [armored("full-power-super-saiyan", { active: true }, "full-power-super-saiyan-pinnacle-of-legacy", { states: { undying: 1 } }),
     armored("full-power-super-saiyan", { active: true }, "full-power-super-saiyan-pinnacle-of-legacy", { states: {} })], [true, false]);
  check("Fiendish Evolution: Armored with 2+ Demonic Power",
    [armored("super-demon", { active: true, mastery: 2 }, "super-demon-fiendish-evolution", { resources: { demonicpower: { stacks: 2 } } }),
     armored("super-demon", { active: true, mastery: 2 }, "super-demon-fiendish-evolution", { resources: { demonicpower: { stacks: 1 } } })], [true, false]);
  // Fiendish Mastery (3): Fiendish Power (6) "[M/Round, 3/Encounter]" - its 3 an Encounter was missing (2026-12-12).
  {
    const { compile } = await import(modUrl("effects/parser.mjs"));
    const { program } = compile(getTrait("super-demon-fiendish-mastery").script.replaceAll("$M", "2"), {});
    const block = (program.blocks ?? []).find(each => (each.moment === "pressure-passed") && (Number(each.modifiers?.effect) === 3));
    check("Fiendish Mastery (3): Fiendish Power (6) M times a Round, 3 an Encounter", [block?.budget?.round, block?.budget?.encounter], [2, 3]);
  }
  check("Accelerated Growth: Armored from its 3rd Grade - Great Namekian, its Variant, too (This)",
    [armored("giant-form", { active: true, grade: 3 }, "giant-form-accelerated-growth", {}),
     armored("giant-form", { active: true, grade: 2 }, "giant-form-accelerated-growth", {}),
     armored("great-namekian", { active: true, grade: 3 }, "giant-form-accelerated-growth", {})], [true, false, true]);
  check("the Normal State asked of what is in use: a Null Stage is it, a Form is not",
    [transformationQuestion("normalState", { items: [transformation("full-suppression", { active: true })] }),
     transformationQuestion("normalState", { items: [transformation("oozaru", { active: true })] })], [true, false]);
  check("Disguised Shadow: Monster Form given, Absorbed Apparel by name", [String(getTrait("disguised-shadow").grantsTransformation),
    (() => { const mf = transformation("monster-form"); const actor = { items: [mf, { id: "rd", type: "racial", flags: { "dbu-ttrpg": { sourceId: "disguised-shadow" } }, system: {} }] };
      mf.parent = actor; return T.aspectsOf(mf, actor.items).some(a => a.id === "absorbed-apparel"); })()], ["monster-form", true]);
}

// --- Super Saiyan 1: S-Cells' text as chosen; Raging or Superior ------------------------------------------------------------------

{
  const RAC = await import(modUrl("racial.mjs"));
  const sCells = getTrait("super-saiyan-1-s-cells");
  const lines = RAC.racialTraitLines({ system: { text: sCells.text, chosen: [{ key: "option", value: "s-cells-super-surger" }] },
    flags: { "dbu-ttrpg": { sourceId: sCells.id } } }).map(line => String(line.html));
  check("S-Cells' \"(3)-[Permanent, Option]\" shows the Option chosen alone (Super Surger), not the other three",
    [lines.some(line => line.includes("Super Surger")), lines.some(line => /Super Speed|Super Sturdy|Super Specialist/.test(line))], [true, false]);
  check("and it is asked as an Option effect", RAC.optionGroupsOf(sCells).map(group => [group.effect, group.count, group.options.length]), [[3, 1, 4]]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("Golden Power (3) through ragingOrSuperior; This is a Super Saiyan (4) its own button on a Moment never fired; (3) Superior as Raging",
    [getTrait("super-saiyan-1-golden-power").script.includes("ragingOrSuperior();"),
     getTrait("super-saiyan-1-this-is-a-super-saiyan").script.includes("[triggered/superior-instead, effect 4]"),
     CH.includes('const offered = triggersFor(actor, ["superior-instead"]);'), CH.includes("superior = offered.some(entry => automaticIds(actor).has(entry.blockId))"),
     getTrait("aspect-raging").script.includes('(inState("superior") && superiorAsRaging)')], [true, true, true, true, true]);
  const { transformationQuestion } = await import(modUrl("aside.mjs"));
  const asRaging = mastery => {
    const ssj1 = transformation("super-saiyan-1", { active: true, mastery });
    const trait = traitItem(ssj1, "super-saiyan-1-this-is-a-super-saiyan");
    return transformationQuestion("superiorAsRaging", { items: [ssj1, trait] });
  };
  check("Superior as Raging once Mastered, not before", [asRaging(1), asRaging(0)], [true, false]);
}

// --- Monster Form: its choices on its row ------------------------------------------------------------------------------------------

{
  const chose = values => Object.entries(values).map(([key, value]) => ({ key: `choice:${key}`, value }));
  const mf = transformation("monster-form", { active: true, choices: chose({ attribute: "fo-ma", aspect: "raging", save1: "impulsive", save2: "morale",
    growth: "2", rampaging: "0" }) });
  const ascension = traitItem(mf, "monster-form-monstrous-ascension");
  const actor = { system: {}, items: [mf, ascension] };
  mf.parent = actor; ascension.parent = actor;
  const held = T.aspectsOf(mf, actor.items);
  check("Monster Form's six choices on its row", T.rowChoicesOf(mf).map(choice => [choice.key, choice.options.length, choice.chosen]),
    [["attribute", 3, "fo-ma"], ["aspect", 3, "raging"], ["save1", 4, "impulsive"], ["save2", 4, "morale"], ["growth", 4, "2"], ["rampaging", 3, "0"]]);
  check("what they give it: Raging, Enhanced Save (Impulsive/Morale), Growth 2, no Rampaging at 0; Innate State (Raging) with Raging chosen",
    [held.some(a => a.id === "raging"), held.find(a => a.id === "enhanced-save")?.params, held.find(a => a.id === "growth")?.level,
     held.some(a => a.id === "rampaging"), held.find(a => a.id === "innate-state")?.params], [true, ["Impulsive", "Morale"], 2, false, ["Raging"]]);
  check("and +1(T) on Force and Magic (FO+MA chosen), not on the others", (b => [T.bonusWritten(b.force), T.bonusWritten(b.magic), T.bonusWritten(b.agility)])(T.bonusesOf(mf)),
    ["2(T)", "2(T)", "1(T)"]);
  // Made on Monstrous Ascension's pencil, not on its row (the user's, 2026-12-13: `choicesOn`): its Trait holds them, marked till made.
  {
    const RACM = await import(modUrl("racial.mjs"));
    const partly = transformation("monster-form", { active: true, choices: chose({ attribute: "ag", aspect: "bulky" }) });
    const itsTrait = traitItem(partly, "monster-form-monstrous-ascension");
    const other = traitItem(partly, "monster-form-violent-monster");
    const partlyActor = { system: {}, items: [partly, itsTrait, other] };
    partly.parent = partlyActor; itsTrait.parent = partlyActor; other.parent = partlyActor;
    const lone = transformation("monster-form");
    lone.parent = { items: [lone] };
    const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
    const ITS = fs.readFileSync(path.join(ROOT, "module", "sheets", "item-talent-sheet.mjs"), "utf8");
    const OPT = fs.readFileSync(path.join(ROOT, "templates", "parts", "talent-options.hbs"), "utf8");
    check("Monster Form's choices on Monstrous Ascension: its Trait holds them, the others not; 4 of 6 still to make, marked on it; without its Trait yet, on the row",
      [T.choicesTraitItem(partly)?.id === itsTrait.id, T.choicesOwnerOf(itsTrait)?.id === partly.id, T.choicesOwnerOf(other), T.choicesTraitItem(lone),
       RACM.unansweredOf(itsTrait).filter(gap => String(gap.which).startsWith("row")).length, RACM.pendingOf(itsTrait)?.label,
       RACM.unansweredOf(other).filter(gap => String(gap.which).startsWith("row")).length,
       SH.includes("choices: choicesTraitItem(item, all) ? [] : rowChoicesOf(item, file),"), ITS.includes("const owner = choicesOwnerOf(this.item);"),
       OPT.includes('<select data-row-choice="{{choice.key}}">')],
      [true, true, null, null, 4, "Make 4 choices", 0, true, true, true]);
    // Its Monstrous and Bestial Trait: a box each, a window as the Wild Cards' (the user's, 2026-12-13); out of Monster Form, not listed;
    // Unstoppable Monster, a Mastery Trait, not in Choices remaining till Monster Form is Mastered.
    itsTrait.actor = partlyActor;
    const rows = (await RACM.choiceRowsOf(itsTrait)).filter(row => row.pick);
    const { traitAside } = await import(modUrl("aside.mjs"));
    const unstoppable = traitItem(partly, "monster-form-unstoppable-monster");
    const SRC = fs.readFileSync(path.join(ROOT, "module", "racial.mjs"), "utf8");
    // The window held to an Item's sheet, its list scrolling, Close in sight (the user's, 2026-12-13); its hover says "Bestial" once.
    const CSSW = fs.readFileSync(path.join(ROOT, "styles", "dbu-ttrpg.css"), "utf8");
    check("the pick window: one row held to the sheet, the window to it, its list scrolling; the hover's Category not said twice",
      [CSSW.includes("  grid-template-rows: minmax(0, 1fr);\n  grid-template-columns: minmax(0, 1fr);\n  place-items: center;"),
       CSSW.includes("  max-height: 100%;\n  min-height: 0;\n  display: flex;"), CSSW.includes("  overflow-y: auto;\n  min-height: 0;\n  flex: 1 1 auto;"),
       SRC.includes("const tip = [`${file.name} - ${(category(file) === step) ? step : `${category(file)} · ${step}`}`, isHad")],
      [true, true, true, true]);
    check("Monstrous Ascension: a box for its Monstrous Trait and one for its Bestial Trait; out of it they are not listed; a Mastery Trait not Mastered is not waiting",
      [rows.map(row => [row.label, row.choose, row.current]), OPT.includes('data-grant-pick="{{row.key}}"'), ITS.includes("await otherGrantWindow(this.item, button.dataset.grantPick, this.element)"),
       SRC.includes("export async function otherGrantWindow(item, key, host) {"), SRC.includes("export function traitPickWindow(host, {"),
       SH.includes('&& !(!item.system?.transformation && (traitAside(item, this.actor.items, this.actor) === "transformation"))).map(item => ({'),
       traitAside(unstoppable, [partly, itsTrait, unstoppable]),
       SH.includes('traitItems.filter(item => pendingOf(item) && !["mastery", "stacks"].includes(traitAside(item, all, this.actor)))')],
      [[["Monstrous Trait", 1, ""], ["Bestial Trait", 1, ""]], true, true, true, true, true, "mastery", true]);
  }
  // Choices remaining (the user's, 2026-12-13: "it was in Transformations - these are Transformation Traits"): the Transformation Traits'
  // first sublist, before Awakenings, Enhancements and Forms - those waiting on a choice, in use or not, and only there; not on the Traits tab.
  {
    const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
    const TT = fs.readFileSync(path.join(ROOT, "templates", "parts", "actor-traits.hbs"), "utf8");
    const TF = fs.readFileSync(path.join(ROOT, "templates", "parts", "actor-transformations.hbs"), "utf8");
    check("Choices remaining: the Transformation Traits' first sublist, those waiting alone, not in the others; none on the Traits tab",
      [SH.includes('traitGroups: [{ label: "Choices remaining", entries: remaining, remaining: true },'),
       SH.includes('const waiting = new Set(traitItems.filter(item => pendingOf(item) && !["mastery", "stacks"].includes(traitAside(item, all, this.actor)))'),
       SH.includes('traitItems.filter(item => (standing.get(item.id) === "in") && !waiting.has(item.id))'),
       TF.includes("dbu-tf-subhead{{#if group.remaining}} dbu-tf-remaining{{/if}}"), TT.includes("choicesRemaining"), SH.includes("choicesRemaining")],
      [true, true, true, true, false, false]);
  }
  // A Transformation's Prerequisite read where it can be (the user's, 2026-12-14: its "!" red where not met - a warning).
  {
    const bare = { type: "character", system: { race: "saiyan", subrace: "", skills: {} }, items: [] };
    const named = (...names) => ({ ...bare, items: names.map(name => ({ name, type: "talent", system: {}, flags: {} })) });
    const skilled = ranks => ({ ...bare, system: { ...bare.system, skills: { clairvoyance: { label: "Clairvoyance", ranks } } } });
    check("Prerequisites: an Adversary, a Talent, Skill Ranks, a Race or a Factor Trait, a Unique Ability - met or not; one that cannot be told, neither",
      [T.prerequisiteMet({ ...bare, type: "adversary" }, "This character is an Adversary"), T.prerequisiteMet(bare, "This character is an Adversary"),
       T.prerequisiteMet(named("Energy Control"), "Energy Control Talent"), T.prerequisiteMet(bare, "Energy Control Talent"),
       T.prerequisiteMet(skilled(2), "2+ Skill Ranks in the Clairvoyance Skill"), T.prerequisiteMet(skilled(1), "2+ Skill Ranks in the Clairvoyance Skill"),
       T.prerequisiteMet({ ...bare, system: { ...bare.system, race: "shinjin" } }, "Shinjin Race or Shinjin-Raised Factor Trait"),
       T.prerequisiteMet(named("Shinjin-Raised"), "Shinjin Race or Shinjin-Raised Factor Trait"), T.prerequisiteMet(bare, "Shinjin Race or Shinjin-Raised Factor Trait"),
       T.prerequisiteMet(named("Time Freeze"), "Access to the Time Freeze Unique Ability"),
       T.prerequisiteMet(bare, "Can only be obtained through the effects of the Unify Maneuver"), T.prerequisiteMet(bare, "You are not a Minion"),
       T.prerequisiteMet({ ...bare, type: "adversary" }, "This character is an Adversary, Teamwork Talent")],
      [true, false, true, false, true, false, true, true, false, true, null, true, false]);
    // Ultra Instinct "Sign"'s (the owner's report, 2026-12-22: red with a Legendary Form with God Ki Fully Mastered): any Transformation of the
    // Aspect, or God Class Up - "A, or B" either; "Mastered X" read too, and "Transformation with the X Aspect".
    const sign = T.transformationFile("ultra-instinct-sign").prerequisites;
    const having = (...items) => ({ ...bare, items });
    // Every Form and Enhancement with God Ki, Mastered as far as its row goes; the one with Difficult one short of it.
    const godly = T.transformationFiles().filter(file => (T.kindOf(file) !== "awakening") && T.parseAspects(file.aspects).some(aspect => aspect.id === "god-ki"));
    const most = id => T.masteryMax(T.transformationFile(id));
    check("Ultra Instinct \"Sign\": met by a God Ki Transformation Fully Mastered or by God Class Up - not one short of it, nor one without God Ki",
      [godly.length >= 9, godly.filter(file => T.prerequisiteMet(having(transformation(file.id, { mastery: most(file.id) })), sign) !== true).map(file => file.id),
       ...[having(transformation("god-class-up", { stacks: 1 })), having(transformation("super-saiyan-blue", { mastery: 1 })),
        having(transformation("super-saiyan-1", { mastery: 9 })), bare].map(who => T.prerequisiteMet(who, sign))],
      [true, [], true, false, false, false]);
    const complete = T.transformationFile("ultra-instinct-complete").prerequisites, acclimation = T.transformationFile("divine-acclimation").prerequisites;
    check("Mastered Ultra Instinct \"Sign\" for \"Complete\"; Divine Acclimation's Transformation with the God Ki Aspect, Mastered or not",
      [[1, 0].map(mastery => T.prerequisiteMet(having(transformation("ultra-instinct-sign", { mastery })), complete)),
       ["super-saiyan-god", "super-saiyan-1"].map(id => T.prerequisiteMet(having(transformation(id)), acclimation))], [[true, false], [true, false]]);
    // Every Transformation's, read with nothing had: none said met but "You are not a Minion" - none throws.
    const said = T.transformationFiles().filter(file => String(file.prerequisites ?? "").trim() && !/^(n\/a|none)$/i.test(String(file.prerequisites).trim()))
      .map(file => [file.id, T.prerequisiteMet(bare, file.prerequisites)]);
    const TFP = fs.readFileSync(path.join(ROOT, "templates", "parts", "actor-transformations.hbs"), "utf8");
    check("its row's \"!\" red where not met; its hover the Prerequisite alone",
      [TFP.includes('<span class="dbu-tf-prereq{{#if row.prerequisiteUnmet}} unmet{{/if}}" data-tooltip="Prerequisite: {{row.prerequisite}}"'),
       fs.readFileSync(path.join(ROOT, "styles", "dbu-ttrpg.css"), "utf8").includes(".dbu-ttrpg .dbu-tf-prereq.unmet { color: #e06c6c; }"),
       fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8").includes("prerequisiteUnmet: prerequisiteMet(this.actor, prerequisite) === false,")],
      [true, true, true]);
    check("every Transformation's Prerequisite read, with nothing had: none met but not being a Minion",
      said.filter(([, met]) => met === true).map(([id]) => getTrait(id)?.prerequisites), ["You are not a Minion"]);
  }
  // Growth LV3 chosen: Gigantic in Monster Form, its base Size out of it (the user's, 2026-12-14: still Gigantic out of it).
  {
    const grown = active => {
      const form = transformation("monster-form", { active, choices: chose({ attribute: "ag", aspect: "bulky", growth: "3", rampaging: "0" }) });
      return holding([form, traitItem(form, "monster-form-monstrous-ascension")]).system.size?.key;
    };
    check("Monster Form's Growth LV3: Gigantic in it, back out of it", [grown(true), grown(false)], ["gigantic", "medium"]);
    // In it, the Progression tab's picker shows what was picked - Medium - not Growth's base, which the next save kept as the pick.
    const form = transformation("monster-form", { active: true, choices: chose({ attribute: "ag", aspect: "bulky", growth: "3", rampaging: "0" }) });
    const inForm = holding([form, traitItem(form, "monster-form-monstrous-ascension")]).system.size;
    check("in Monster Form with Growth LV3: picked Medium, its base Medium still; the Progression picker reads the pick",
      [inForm.picked, inForm.chosen, fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8")
        .includes("(size?.picked ?? size?.chosen ?? size?.key)) || DBUCharacterData.DEFAULT_SIZE;")], ["medium", "medium", true]);
  }
  const unchosen = transformation("monster-form");
  unchosen.parent = { items: [unchosen] };
  check("nothing chosen: none of it", T.aspectsOf(unchosen, [unchosen]).map(a => a.id).filter(id => ["raging", "enhanced-save", "growth", "rampaging"].includes(id)), []);
  const rampaging = transformation("monster-form", { active: true, choices: chose({ rampaging: "2", attribute: "ag" }) });
  const rampTrait = traitItem(rampaging, "monster-form-monstrous-ascension");
  const rampActor = { system: {}, items: [rampaging, rampTrait] };
  rampaging.parent = rampActor; rampTrait.parent = rampActor;
  const script = T.transformationTraitScript(rampTrait, rampActor.items);
  check("its Traits' scripts with them written in: Rampaging 2 for (3), Agility for (2)",
    [script.includes("soakValue += 2 * 1(T);"), script.includes("if (1 == 1) {\n    legend.extra += floor(agility.mod / 2);"), script.includes("if (0 == 1) {\n    legend.extra += floor(tenacity.mod / 2);")],
    [true, true, true]);
  const { traitAside } = await import(modUrl("aside.mjs"));
  const bestial = { id: "rb", type: "racial", flags: { "dbu-ttrpg": { sourceId: "claws", grantedBy: ascension.id } }, system: { other: "bestial" } };
  const off = transformation("monster-form", { choices: [] });
  const offTrait = { ...traitItem(off, "monster-form-monstrous-ascension") };
  const offBestial = { ...bestial, id: "rb2", flags: { "dbu-ttrpg": { sourceId: "claws", grantedBy: offTrait.id } } };
  check("its Bestial Trait in Monster Form, set aside out of it", [traitAside(bestial, [mf, ascension, bestial]), traitAside(offBestial, [off, offTrait, offBestial])],
    ["", "transformation"]);
  check("Controlled Monster and Overtaken: Rampaging ignored", [String(getTrait("monster-form-controlled-monster").ignoresAspect), String(getTrait("overtaken-i-become-you").ignoresAspect),
    getTrait("aspect-rampaging").script.includes('requires !ignoresAspect("rampaging");')], ["Rampaging", "Rampaging", true]);
}

// --- Violent Monster's Vile Technique ---------------------------------------------------------------------------------------------

{
  const TU = await import(modUrl("technique-use.mjs"));
  const withForm = active => {
    const mf = transformation("monster-form", { active });
    const violent = traitItem(mf, "monster-form-violent-monster");
    violent.system.chosen = [{ key: "monster-form-violent-monster", value: "tech1" }];
    const items = [mf, violent];
    const actor = { name: "Monster", system: { usedManeuvers: [] }, items: Object.assign(items, { get: id => items.find(each => each.id === id) }) };
    mf.parent = actor; violent.parent = actor;
    return actor;
  };
  const vile = { id: "tech1", itemId: "tech1", name: "Vile Blast", advantages: [] };
  const other = { id: "tech2", itemId: "tech2", name: "Plain Blast", advantages: [] };
  check("the Vile Technique: chosen as Favored Technique's; refused out of Monster Form, used in it; another Technique untouched",
    [getTrait("monster-form-violent-monster").choose, TU.whyNotTechnique(withForm(false), vile) !== "", TU.whyNotTechnique(withForm(true), vile),
     TU.whyNotTechnique(withForm(false), other)], ["ownTechnique", true, "", ""]);
  const TQ = await import(modUrl("technique.mjs"));
  const vileItem = { id: "tech1", system: { signature: { level: "super", freeTP: 0 } } };
  const plainItem = { id: "tech2", system: { signature: { level: "super", freeTP: 0 } } };
  const holder = withForm(true);
  holder.items.push(vileItem, plainItem); vileItem.parent = holder; plainItem.parent = holder;
  check("free: 25 TP of it none of the character's, and counted as a Transformation Trait's; another Technique not",
    [TQ.signatureOf(vileItem).freeTP, TQ.signatureOf(vileItem).fromTransformation, TQ.signatureOf(plainItem).freeTP], [25, true, 0]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("(4) its Wound per Threshold doubled on it, (7) Ascended Signature once an Encounter",
    [getTrait("monster-form-violent-monster").script.includes("wound.perTargetThresholdChosen += 1(T);"),
     CH.includes("chosenTechniqueHeld(attacker, attack?.technique?.itemId)"),
     fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8").includes('await actor.setFlag("dbu-ttrpg", "chosenAscendEncounter", game.combat?.id ?? "none");')], [true, true, true]);
}

// --- The Aspects that did nothing yet --------------------------------------------------------------------------------------------

{
  const owner = (list, extra = {}) => { const actor = { system: { stressBonus: 0, ...extra.system }, items: list, getFlag: (s, k) => extra.flags?.[k] }; for (const item of list) item.parent = actor; return actor; };
  // Power High: Guard 1(T) dearer a level - SSJ2's 2.
  const ssj2 = holding([transformation("super-saiyan-2", { active: true })]);
  const plain = holding([]);
  check("Power High: the Guard's Ki Point Cost 1(T) higher a level (SSJ2: Power High 2)",
    (ssj2.system.effects.slots["defend.guard.kiCost"]?.add ?? 0) - (plain.system.effects.slots["defend.guard.kiCost"]?.add ?? 0), 2 * ssj2.system.tierOfPower);
  // Glowing: its own Square's light.
  const { lightLevelOf } = await import(modUrl("light.mjs"));
  check("Glowing: your Square a Light Level higher, not past Normal (SSJ1 glows)",
    [lightLevelOf({ battlefield: { lightLevel: -2 }, effects: { slots: { "light.glowing": true } } }), lightLevelOf({ battlefield: { lightLevel: 0 }, effects: { slots: { "light.glowing": true } } }),
     holding([transformation("super-saiyan-1", { active: true })]).system.effects.slots["light.glowing"]], [-1, 0, true]);
  // Absorbed Apparel: half the Bonus kept, at most 2(T).
  const absorbed = T.aspectScript({ file: getTrait("aspect-absorbed-apparel"), level: null, params: [],
    items: [{ system: { choices: [{ key: "choice:absorbedBonus", value: "5" }] } }] });
  check("Absorbed Apparel: the highest Bonus it took in, written in", absorbed.includes("combatRolls += min(ceil(5 / 2), 2(T));"), true);
  // Heartbeat: Kaioken (3 levels) from its row.
  const kk = transformation("kaioken", { grade: 1 });
  check("Heartbeat: open with the Stress Bonus at the Requirement - 4 (Kaioken 6: 2), not below it; not with Long Transformation (SSJ3)",
    [T.heartbeatRefused(owner([kk], { system: { stressBonus: 2 } }), kk), T.heartbeatRefused(owner([transformation("kaioken")], { system: { stressBonus: 1 } }), transformation("kaioken")) !== "",
     T.heartbeatRefused(owner([transformation("super-saiyan-3")], { system: { stressBonus: 99 } }), transformation("super-saiyan-3"))], ["", true, "it has no Heartbeat"]);
  const kkIn = transformation("kaioken", { active: true, grade: 1 });
  check("in a Graded one already: a higher Grade, not refused for being in use", T.heartbeatRefused(owner([kkIn], { system: { stressBonus: 99 } }), kkIn), "");
  // Limited: True Angel's 3, entered in Round 1 - said at Round 4.
  const angel = transformation("true-angel", { active: true, choices: [{ key: "choice:enteredRound", value: "fight:1" }] });
  const angelActor = owner([angel]); angelActor.name = "Angel";
  const combatAt = round => ({ id: "fight", round, combatants: { contents: [{ actor: angelActor }] } });
  check("Limited: said at the Round it runs out at (True Angel's 3, entered in Round 1: Round 4), not before",
    [T.limitedNotices(combatAt(3)).length, T.limitedNotices(combatAt(4)).length], [0, 1]);
  // Beyond, Blutz Wave.
  check("Beyond with Holding Back stacks, Blutz Wave with no tail - said",
    [T.aspectWarnings(owner([], { system: { resources: { holdingback: { stacks: 1 } } } }), transformation("autonomous-ultra-instinct")),
     T.aspectWarnings(owner([], { flags: { tailLost: true } }), transformation("oozaru"))],
    ["Beyond: not with Holding Back stacks unless Fully Mastered", "Blutz Wave: you have no tail"]);
  check("Long Transformation's level (SSJ3: 2); Divinity Unleashed's Battle Uniform; Style of Super Saiyan (4) by the burst",
    [T.longTransformationLevel(owner([]), transformation("super-saiyan-3")), String(getTrait("divinity-unleashed").battleUniform).split("|")[1].trim(),
     getTrait("full-power-super-saiyan-style-of-super-saiyan").script.includes("combatRolls += ceil($row.burstBonus / 2);")], [2, "combat-clothing", true]);
}

// --- Heartbeat in the roll windows ------------------------------------------------------------------------------------------------

{
  const owner = (list, stressBonus) => { const actor = { system: { stressBonus }, items: Object.assign(list, { get: id => list.find(each => each.id === id) }), getFlag: () => null };
    for (const item of list) item.parent = actor; return actor; };
  const off = transformation("kaioken", { grade: 1 });
  const offActor = owner([off], 99);
  const on = transformation("kaioken", { active: true, grade: 1 });
  const onActor = owner([on], 99);
  check("Heartbeat's choices: Kaioken not in use, itself; in use at Grade 1, every higher Grade (4-6 its Mastery's, said); none with too low a Stress Bonus",
    [T.heartbeatOptions(offActor).map(o => o.label), T.heartbeatOptions(onActor).map(o => o.value.split(":")[1]), T.heartbeatOptions(owner([transformation("kaioken")], 0)).length],
    [["Kaioken"], ["2", "3", "4", "5", "6"], 0]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("offered on the Strike, in Respond (Dodge, Defend, a Counter - the Duel), on a Clash's side; taken before the roll",
    [CH.includes('"", { combatRoll: true, heartbeat: true, attackingManeuver: true'), CH.includes('<select name="heartbeat-${id}"'),
     CH.includes("      heartbeat: true,\n"), CH.includes("if (chosen.heartbeat) await takeHeartbeat(actor, chosen.heartbeat);"),
     CH.includes("for (const choice of chosen) if (choice?.heartbeat) await takeHeartbeat(choice.actor, choice.heartbeat);")], [true, true, true, true, true]);
}

// --- Metamorphosis: each Stage's choices (the Metamorphosis Forms text box) --------------------------------------------------------

{
  const chose = values => Object.entries(values).map(([key, value]) => ({ key: `choice:${key}`, value }));
  const stages = ["full-suppression", "heavy-suppression", "partial-suppression", "true-form"];
  check("each Stage of Metamorphosis asks a Size, a Tail Attack choice, a Survivor Option and S Evolution Traits on its row",
    stages.map(id => T.rowChoicesOf(transformation(id)).map(choice => choice.key)),
    [["size", "tail", "survivor"], ["size", "tail", "survivor", "evolution1"], ["size", "tail", "survivor", "evolution1", "evolution2"],
     ["size", "tail", "survivor", "evolution1", "evolution2", "evolution3"]]);
  const evolution = traitsOfKind("other", "evolution").filter(trait => !trait.optionOf);
  check("an Evolution Trait choice offers every Evolution Trait, by name",
    (choice => [choice.other, choice.options.length, choice.options.every(option => getTrait(option.value)?.owner === "evolution")])(
      T.rowChoicesOf(transformation("true-form")).find(choice => choice.key === "evolution1")),
    ["evolution", evolution.length, true]);
  check("Size: Small, Medium or Large; the Tail Attack's four or none; Survivor's four Options",
    (choices => [choices[0].options.map(o => o.value), choices[1].options.map(o => o.value), choices[2].options.every(o => getTrait(o.value)?.optionOf === "survivor")])(
      T.rowChoicesOf(transformation("heavy-suppression"))),
    [["small", "medium", "large"], ["none", "elongated", "multiple", "spiked", "heavy"], true]);

  // The Size chosen for the Stage in use is the base Size; another Stage's, or none in use, not.
  const large = transformation("true-form", { active: true, choices: chose({ size: "large" }) });
  const small = transformation("heavy-suppression", { active: false, choices: chose({ size: "small" }) });
  const inTrue = holding([large, small]);
  check("in True Form with Large chosen for it: the base Size is Large (its own script, while in use)",
    [T.inUseScript(large).includes("if (1 == 1) {\n    allow size.form.large;"), inTrue.system.size.key, inTrue.system.size.chosen], [true, "large", "large"]);
  const outside = holding([transformation("true-form", { active: false, choices: chose({ size: "large" }) })]);
  check("out of it: the Size you were built as", [outside.system.size.key], ["medium"]);
  const none = transformation("true-form", { active: true });
  check("nothing chosen for it: nothing written", [T.inUseScript(none).includes("if (1 == 1)"), holding([none]).system.size.key], [false, "medium"]);
  check("a Transformation with no script of its own runs none", T.inUseScript(transformation("kaioken", { active: true })), "");

  // What it replaces while in use: Survivor's Option and the Tail Attack's choice - the Stage in use, not another.
  const heavy = transformation("heavy-suppression", { active: true, choices: chose({ survivor: "sleek-plating", tail: "heavy" }) });
  const partial = transformation("partial-suppression", { active: false, choices: chose({ survivor: "power-plating", tail: "spiked" }) });
  const wanted = T.whileInWanted({ items: [heavy, partial] });
  check("in Heavy Suppression: its Survivor Option and Tail Attack choice wanted, not Partial Suppression's",
    [Object.fromEntries(wanted.options), wanted.tail], [{ survivor: "sleek-plating" }, "heavy"]);
  const unchosenWanted = T.whileInWanted({ items: [transformation("true-form", { active: true })] });
  check("nothing chosen for the Stage in use: nothing replaced", [unchosenWanted.options.size, unchosenWanted.tail], [0, ""]);
  check("out of every Stage: nothing replaced (the ones held put back)",
    (w => [w.options.size, w.tail])(T.whileInWanted({ items: [transformation("true-form", { active: false, choices: chose({ survivor: "dense-plating", tail: "heavy" }) })] })), [0, ""]);
  const T_SRC = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
  check("wired: put in place as a Transformation comes into use or leaves it, and as its choice changes in use; held and put back",
    [/hasProperty\(changes, "system\.active"\)\) return;\s*const actor = item\.parent;\s*await syncWhileIn\(actor\);/.test(T_SRC),
     T_SRC.includes("if (choice && item.parent && inUse(item)) await syncWhileIn(item.parent);"),
     T_SRC.includes('await racial.setFlag("dbu-ttrpg", "heldOption", now);'), T_SRC.includes("await changeRacialOption(racial, held, now);"),
     T_SRC.includes('"flags.dbu-ttrpg.heldTail": now'), T_SRC.includes('"system.tailVariant": String(held), ...unset("flags.dbu-ttrpg.heldTail")')],
    [true, true, true, true, true, true]);

  // The Evolution Traits chosen for a Stage: had while that Stage is in use, set aside otherwise, gone with it.
  const stage = transformation("partial-suppression", { active: true });
  const elongated = { id: `r${++ids}`, name: "Elongated Tail", type: "racial", flags: { "dbu-ttrpg": { sourceId: evolution[0].id, grantedBy: stage.id,
    rowChoice: "evolution1" } }, system: { script: evolution[0].script, chosen: [] } };
  check("an Evolution Trait chosen for a Stage applies while in it", traitAside(elongated, [stage, elongated], { items: [stage, elongated] }), "");
  stage.system.active = false;
  check("and is set aside out of it", traitAside(elongated, [stage, elongated], { items: [stage, elongated] }), "transformation");
  check("wired: given and taken on its row, gone with the Transformation, and the registry runs a Transformation's own script",
    [T_SRC.includes("if (choice?.other && item.parent) await rowTraitChosen(item, key, value);"),
     T_SRC.includes('|| (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)).map(each => each.id);'),
     fs.readFileSync(path.join(ROOT, "module", "effects", "registry.mjs"), "utf8").includes("const script = inUseScript(item);")],
    [true, true, true]);
}

// --- Metamorphosis: its Traits' effects (the user's, 2026-11-20) -------------------------------------------------------------------

{
  const stage = (id, system = {}) => transformation(id, system);
  // Suppression of Power (4): 1(T) off the Ki Point Cost in the Full Suppression Stage itself, not in a higher one that inherits it.
  const full = stage("full-suppression", { active: true });
  const inFull = holding([full, traitItem(full, "full-suppression-suppression-of-power")]);
  const fullOff = stage("full-suppression", { active: false });
  const heavy = stage("heavy-suppression", { active: true });
  const inHeavy = holding([fullOff, heavy, traitItem(fullOff, "full-suppression-suppression-of-power")]);
  const tier = inFull.system.tierOfPower;
  check("Suppression of Power (4): 1(T) off Attacking Maneuvers and Unique Abilities in Full Suppression, not in Heavy Suppression",
    [Number(inFull.system.effects.slots["attack.kiCost"]?.add) || 0, Number(inFull.system.effects.slots["unique.kiCost"]?.add) || 0,
     Number(inHeavy.system.effects.slots["attack.kiCost"]?.add) || 0], [-tier, -tier, 0]);
  check("Suppression of Power (5): 1d6(T) on Legend Realized, in any Stage", [Number(inHeavy.system.effects.slots["legend.extraD6"]?.add) || 0],
    [inHeavy.system.tierOfPower]);

  // Suppression of Power (3): said, never refused - and not once Conquered Mutation applies.
  const lock = [fullOff, traitItem(fullOff, "full-suppression-suppression-of-power")];
  const lockActor = { items: lock };
  for (const each of lock) each.parent = lockActor;
  check("Suppression of Power (3): a Transcended Enhancement and an Alternate Form outside the Line said; a Stage of it, nothing",
    [T.lineLockWarnings(lockActor, transformation("lightspeed-mode")).length, T.lineLockWarnings(lockActor, transformation("oozaru")).length,
     T.lineLockWarnings(lockActor, transformation("heavy-suppression")).length, T.lineLockWarnings(lockActor, transformation("kaioken")).length],
    [1, 1, 0, 0]);
  check("and leaving a Stage through the Revert Maneuver said", [T.revertLockWarning(lockActor, [fullOff.id]) !== "", T.revertLockWarning({ items: [] }, [])],
    [true, ""]);
  const trueForm = stage("true-form", { active: true, mastery: 1 });
  const conquered = traitItem(trueForm, "true-form-conquered-mutation");
  const free = { items: [...lock, trueForm, conquered] };
  for (const each of free.items) each.parent = free;
  check("Conquered Mutation (3): in True Form, Mastered, Suppression of Power (3) ignored", [T.lockedLines(free), T.lockedLines(lockActor)],
    [[], ["metamorphosis"]]);
  // Conquered Mutation (2): "All Stages of Metamorphosis gain the Perfect Ki Control Aspect" - Heavy Suppression too.
  const heavyToo = stage("heavy-suppression", { active: false });
  const withHeavy = { items: [trueForm, conquered, heavyToo] };
  for (const each of withHeavy.items) each.parent = withHeavy;
  check("Conquered Mutation (2): Perfect Ki Control on every Stage of the Line - Heavy Suppression's too",
    [T.aspectsOf(heavyToo, withHeavy.items).some(a => a.id === "perfect-ki-control"), T.aspectsOf(trueForm, withHeavy.items).some(a => a.id === "perfect-ki-control")],
    [true, true]);

  // Overwhelming Strike (1)(2): written for the attack's declaration and Wound.
  const strikeTrait = getTrait("heavy-suppression-overwhelming-strike").script;
  check("Overwhelming Strike: Healthy - the Signature Techniques' Damage Category; above Injured - their Wound by it",
    [strikeTrait.includes('if (!belowThreshold("bruised")) {\n    attack.damageCategory.signature += 1;'),
     strikeTrait.includes('if (!belowThreshold("injured")) {\n    wound.signaturePerCategory += 1(T);')], [true, true]);
  const inHeavyHealthy = holding([heavy, traitItem(heavy, "heavy-suppression-overwhelming-strike")]);
  check("and in Heavy Suppression, Healthy: both written", [Number(inHeavyHealthy.system.effects.slots["attack.damageCategory.signature"]?.add) || 0,
    Number(inHeavyHealthy.system.effects.slots["wound.signaturePerCategory"]?.add) || 0], [1, inHeavyHealthy.system.tierOfPower]);

  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  const CB = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
  const MR = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  check("wired: the Signature Technique's Category as declared, x(T) on its Wound by it (Standard 1, Direct 2, Lethal 3)",
    [CH.includes('+ ((!reflecting && technique) ? (Number(actor.system.effects?.slots?.["attack.damageCategory.signature"]?.add) || 0) : 0),'),
     CH.includes("const x = DAMAGE_CATEGORIES[resolveDamageCategory(attack.damageCategory, attack.damageCategoryShift ?? 0)]?.value ?? 1;")], [true, true]);
  check("wired: Overwhelm spent - by a script, setResource, Overwhelming Assault, Ruler - heard (overwhelm-spent); a set, Overwhelming Fighter's loss, not",
    [MR.includes('!overwhelmParts.some(part => part.op === "set")'), MR.includes('answerFor(actor, "overwhelm-spent", { spent: spentOverwhelm })'),
     CH.includes('if ((name === "overwhelm") && !lost && (capped < before)) await answerFor(actor, "overwhelm-spent", { spent: before - capped });'),
     CH.includes('if (had > 0) await answerFor(actor, "overwhelm-spent", { spent: had });'),
     CH.includes('await answerFor(actor, "overwhelm-spent", { spent: 2 });'),
     CH.includes('await answerFor(actor, "overwhelm-transformation", { spent: spentOverwhelm });')], [true, true, true, true, true, true]);
  check("wired: Overwhelming Mutant (3)(4) asked before the turn's end loses the Overwhelm, what is kept put back after it",
    [/const keptOverwhelm = await overwhelmAtTurnEnd\(leaving\);\s*await fireMoment\(leaving, "end-of-turn"\);\s*if \(keptOverwhelm\) await overwhelmKept\(leaving, keptOverwhelm\);/.test(CB)],
    [true]);
  check("wired: a Maneuver priced in stacks refused without them and paid as it is used; the Basic Attack made through it carried",
    [UM.includes("spends ${Number(costCount) || 1} stacks of ${costName} - ${actor.name} has not got them."),
     UM.includes("await spendStacks(actor, costName, Number(costCount) || 1);"),
     CH.includes("...((maneuver.madeThrough && !reflecting) ? { madeThrough: maneuver.madeThrough } : {}),"),
     CH.includes("...(attack.madeThrough ? { madeThrough: attack.madeThrough } : {}) });")], [true, true, true, true]);
  check("wired: Coup de Grace (4) a row of the attack window, read as the attack is made, every Damage Reduction ignored; Legend Realized's d6",
    [CH.includes('else if (await postAsk("beyondLethal")) {') && CH.includes("made.ignoresDamageReduction = true;"),
     CH.includes("|| Boolean(attack.ignoresDamageReduction);"), CH.includes('${d6 ? ` + ${d6}d6` : ""}')], [true, true, true]);
  check("the two Maneuvers: Special, an Instant once a Round, 2 Overwhelm",
    ["coup-de-grace-strike", "mutants-resilience-counter"].map(id => (m => [m?.type, m?.special, m?.usageLimit, m?.stacksCost])(getTrait(id))),
    [["instant", true, "1/round", "overwhelm 2"], ["instant", true, "1/round", "overwhelm 2"]]);
  const COUP_RESOURCES = (await import(modUrl("effects/traits.mjs"))).resourceDefinitions();
  check("Coup de Grace (3): three Resources, one per Combat Roll, gone on leaving the Superior State",
    [[].concat(getTrait("partial-suppression-coup-de-grace").resource).join(","), getTrait("partial-suppression-coup-de-grace").script.includes("[automatic/left-state/superior, effect 3]"),
     ["coupstrike", "coupdodge", "coupwound"].map(name => COUP_RESOURCES[name]?.max ?? null)],
    ["coupstrike,coupdodge,coupwound", true, [1, 1, 1]]);
}

// --- Appointed God: Divine Role, Cosmic Flow, Divine Entity, True Divinity (the table's, built) -------------------------------------

{
  const sup = transformation("suppressed-divinity", { active: true });
  const role = traitItem(sup, "suppressed-divinity-divine-role");
  role.system.chosen = [{ key: "suppressed-divinity-divine-role", value: "divine-flex" }, { key: "suppressed-divinity-divine-role#2", value: "god-bind" }];
  const alone = holding([sup, role]);
  const T1 = alone.system.tierOfPower;
  const sum = (actor, key) => (actor.system.effects.slots[key]?.parts ?? []).filter(part => /Divine Role|Cosmic Flow/.test(part.source ?? part.sourceName ?? ""))
    .reduce((total, part) => total + (Number(part.value) || 0), 0);
  check("Divine Role (3): no Ally near - Wound and Soak 1(T); its aura on, for the Allies near (allyRolls)",
    [sum(alone, "wound"), sum(alone, "soakValue"), alone.system.effects.slots["divineRole.aura"] === true], [T1, T1, true]);
  const supOff = transformation("suppressed-divinity", { active: false });
  const du = transformation("divinity-unleashed", { active: true, mastery: 2 });
  const role2 = traitItem(supOff, "suppressed-divinity-divine-role");
  role2.system.chosen = role.system.chosen;
  const inDu = holding([supOff, du, role2, traitItem(du, "divinity-unleashed-cosmic-flow"), traitItem(du, "divinity-unleashed-god-of-a-domain"),
    traitItem(du, "divinity-unleashed-divine-entity"), traitItem(du, "divinity-unleashed-true-divinity")]);
  const T2 = inDu.system.tierOfPower;
  check("in Divinity Unleashed: the Sphere Huge, Divine Role's half written once (Cosmic Flow (2)), Divine Ki half again",
    [sum(inDu, "wound"), inDu.system.effects.slots["divineRole.huge"] === true, inDu.system.effects.slots["divineKi.halfMore"] === true],
    [T2, true, true]);
  check("Cosmic Flow (1)(3)(4)(5), Divine Entity (2), True Divinity (2): written",
    [inDu.system.effects.slots["exploit.alliesTargeted"], Number(inDu.system.effects.slots["attack.divineKiCost"]?.add), inDu.system.effects.slots["wound.halfDivineWager"],
     inDu.system.effects.slots["cosmicFlow.recovery"], inDu.system.effects.slots["cosmicFlow.whole"], inDu.system.effects.slots["combatRecovery.counterActions"]],
    [true, -2 * T2, true, true, true, true]);
  const CR = getTrait("combat-recovery").script;
  check("Combat Recovery: Cosmic Flow (5)'s Divine Ki, (6)'s doubling and its mark spent",
    [CR.includes('divineKi.value += (flagged("cosmicFlow.whole") ? surgency : floor(surgency / 2)) * (hasCondition("recovery-doubled") ? 2 : 1);'),
     (CR.match(/\* \(hasCondition\("recovery-doubled"\) \? 2 : 1\);/g) ?? []).length, CR.includes("remove(recovery-doubled);")], [true, 6, true]);
  const SRC = name => fs.readFileSync(path.join(ROOT, "module", ...name.split("/")), "utf8");
  check("wired: Counter Actions spent heard; Divine Ki's discount paid; Divine Role (5)'s Combat Recovery shut; True Divinity asked; Ascended Divine Magic's Clash",
    [SRC("combat.mjs").includes('await answerFor(actor, "counter-spent", { spent: amount, counterTotal:'),
     SRC("maneuvers.mjs").includes('DIVINE_PAID.set(`${actor.uuid}:${maneuver.id ?? maneuver.name}`, { cost: paid, capacity: halved, had: Number(divine.value) || 0 });'),
     SRC("use-maneuver.mjs").includes("used Divine Role's Basic Attack this Round: no Combat Recovery till the next."),
     SRC("use-maneuver.mjs").includes('"Counter Actions spent as Actions (True Divinity)"'),
     SRC("chat.mjs").includes("...vsOpponentClashBonus(actor, clash, uuid),"), SRC("chat.mjs").includes("await guardianOffers(card, actor, [target, ...(extraTargets ?? [])]);")],
    [true, true, true, true, true, true]);
}

// --- Divinity Unleashed: the Domain Maneuvers (God of a Domain (3)) -------------------------------------------------------------------

{
  const du = transformation("divinity-unleashed", { active: true });
  const magic = { id: `r${++ids}`, name: "Divine Magic", type: "racial", flags: { "dbu-ttrpg": { sourceId: "divine-magic" } },
    system: { script: getTrait("divine-magic").script, chosen: [{ key: "option", value: "god-of-peace" }] } };
  const peace = holding([du, traitItem(du, "divinity-unleashed-god-of-a-domain"), magic]);
  check("God of a Domain (3): the Domain Maneuver of Divine Magic's Option open - God of Peace's Divine Peace, no other",
    ["divine-peace", "divine-weapon", "freeze-attack"].map(id => peace.system.effects.slots[`maneuver.${id}`] === true), [true, false, false]);
  const M = await import(modUrl("maneuvers.mjs"));
  check("the ten Domain Maneuvers, God Maneuvers; Divine Peace and Divine Muscle answered in Respond, Divine Healing only after the Damage",
    [["divine-peace", "divine-judgement", "divine-muscle", "divine-healing", "divine-wisdom", "divine-weapon", "divine-spell", "divine-summoning",
      "freeze-attack", "divine-element"].every(id => getTrait(id)?.godManeuver === true),
     getTrait("divine-peace").divinePeace, getTrait("divine-muscle").divineMuscle, getTrait("divine-healing").afterDamage],
    [true, true, true, true]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("wired: Respond's Divine Peace and Divine Muscle; Judgement and Healing offered once the Damage is taken; a God Maneuver paid as its offer is "
    + "taken; Divine Muscle's Category and Soak; the Damage Attribute again",
    [CH.includes("if (maneuver.divinePeace) return playDivinePeace(message, actor, maneuver);"),
     // Divine Muscle answers being hit (the user's, 2026-12-05): Apply effects', no longer Respond's.
     CH.includes('if ((choice.man === "muscle") && entry.muscle) return divineMuscleOnHit(message, actor, entry.muscle);'),
     CH.includes("offerDomainAfterDamage(message, target, armsUser, damage);"),
     CH.includes("if (cost && !await spendManeuverCost(actor, { ...(god ?? {}), id: god?.id ?? offer.grants.godCost.id, godManeuver: true }, cost)) return;"),
     CH.includes('damageCategory: defenceFor(attack, uuid)?.divineMuscle?.standard ? "standard"'), CH.includes("+ soakBonus + muscleSoak + partsTotal(hitParts.soak)"),
     CH.includes("const again = Math.max(0, Number(attack.damageAttributeAgain) || 0);"), CH.includes("&& !maneuver.afterDamage);")],
    [true, true, true, true, true, true, true, true]);
}

// --- Divinity Unleashed: the Domain Traits (True God of ...) - what was the table's ----------------------------------------------------

{
  const du = transformation("divinity-unleashed", { active: true, scales: 1 });
  const traits = ["peace", "wisdom", "many", "war", "an-element"].map(name => traitItem(du, `divinity-unleashed-true-god-of-${name}`));
  const actor = holding([du, ...traits]);
  actor.system.states = { ...(actor.system.states ?? {}), mindful: 2 };
  const again = holding([du, ...traits]);
  const T = again.system.tierOfPower;
  const sourced = (who, key, name) => (who.system.effects.slots[key]?.parts ?? []).filter(part => (part.source ?? part.sourceName ?? "").includes(name))
    .reduce((sum, part) => sum + (Number(part.value) || 0), 0);
  check("True God of Wisdom (2): Scholarship and Personality as its Magic - 4(T), and 1(T) a Higher Scale",
    [sourced(again, "scholarship.mod", "True God of Wisdom"), sourced(again, "personality.mod", "True God of Wisdom")], [5 * T, 5 * T]);
  check("True God of Many (2)(3)(5)(6), War (3)(4)(5), an Element (3)(4): written",
    [Number(again.system.effects.slots["minions.combatRolls"]?.add) >= 2 * T, again.system.effects.slots["minions.shareCounter"], again.system.effects.slots["summoning.powerUp"],
     again.system.effects.slots["divineArmament"], again.system.effects.slots["materialize.freeWeapon"], again.system.effects.slots["divineWeapon.damageTwice"],
     again.system.effects.slots["favored.double"], Number(again.system.effects.slots["divine-element.kiCost"]?.add)],
    [true, true, true, true, true, true, true, -2 * again.system.baseTierOfPower]);
  check("True God of an Element (6): its two Options - God of the Elements (three Elemental Profiles), God of Focus",
    [getTrait("true-god-of-an-element-god-of-the-elements")?.optionOf, getTrait("true-god-of-an-element-god-of-the-elements")?.choose3,
     getTrait("true-god-of-an-element-god-of-focus")?.script.includes("allow divineFocus.$choice;")],
    ["divinity-unleashed-true-god-of-an-element", "elementalProfile", true]);
  const peace = getTrait("divinity-unleashed-true-god-of-peace").script;
  check("True God of Peace: L the Mindful level - (4) its Wound back, (5) Strike and Dodge, (6) Divine Peace cheaper, (7) back to Calm, (8) a level up",
    [peace.includes("wound += states.mindful * 1(T);"), peace.includes("strike += states.mindful * 1(T);"), peace.includes("divinePeace.costOff += states.mindful * 1(T);"),
     peace.includes("setStateLevel(mindful, 1);"), peace.includes("enterStateWhileIn(mindful);")], [true, true, true, true, true]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const CB = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
  check("wired: Favored Element doubled; Divine Armament on Strike and Wound; Magic's Round; Time's Damage Attribute lent; a Minion on its Master's Counter Actions; "
    + "the Divine Focus's Magnitude; the borrowed Unique Ability gone with the Form",
    [CH.includes('* ((attacker.system.effects?.slots?.["favored.double"] === true) ? 2 : 1);'), CH.includes("const ownDice = attackStrikeDice(attacker, attack);"),
     CH.includes('label: "Divine Armament", formula: armamentFormula(attacker, attack)'), CH.includes("True God of Magic (a Magical Unique Ability this Round)"),
     CH.includes("Damage Attribute (True God of Time)"), CB.includes('(master.system?.effects?.slots?.["minions.shareCounter"] === true)'),
     CH.includes("+ ((actor.system.effects?.slots?.[`divineFocus.${profile}`] === true) ? 1 : 0))),"),
     fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8").includes('each.flags?.["dbu-ttrpg"]?.whileIn === item.id')],
    [true, true, true, true, true, true, true, true]);
}

// --- Full Power Super Saiyan, Class Up (3): what was the table's ----------------------------------------------------------------------

{
  const fp = transformation("full-power-super-saiyan", { active: true });
  const actor = holding([fp, traitItem(fp, "full-power-super-saiyan-true-power-of-the-saiyan-race"), traitItem(fp, "full-power-super-saiyan-all-out-super-saiyan"),
    traitItem(fp, "full-power-super-saiyan-full-power-of-the-super-saiyan"), traitItem(fp, "full-power-super-saiyan-style-of-super-saiyan")]);
  check("True Power (1) and All-Out (3): Power read as Battle Born on the Wound, All-Out Power as Power (stacksAlso)",
    actor.system.stacksAlso, { battlebornwound: ["power"], power: ["allout"] });
  const A = await import(modUrl("effects/amounts.mjs"));
  const read = (path, resources) => A.resolveAmount({ type: "path", path }, { data: { ...actor.system, resources }, errors: [] });
  check("and read so: Battle Born (Wound) 1 + Power 2; Power 1 + All-Out Power 1; through one another, each once - Battle Born (Wound) 1 + "
    + "Power 2 + All-Out 1",
    [read("battlebornwound.stacks", { battlebornwound: { stacks: 1 }, power: { stacks: 2 } }), read("power.stacks", { power: { stacks: 1 }, allout: { stacks: 1 } }),
     read("battlebornwound.stacks", { battlebornwound: { stacks: 1 }, power: { stacks: 2 }, allout: { stacks: 1 } })], [3, 2, 4]);
  // A stack that counts as Battle Born gives no second 1(T) (the owner's, 2026-12-19): True Power (2)'s 1(T) a Power stack is Born for
  // Battle's where Battle Born is held on the Wound, its own where none is.
  const truePowerWound = resources => {
    const fp2 = transformation("full-power-super-saiyan", { active: true });
    const items = [fp2, traitItem(fp2, "full-power-super-saiyan-true-power-of-the-saiyan-race"), { id: `r${++ids}`, name: "Born for Battle", type: "racial",
      uuid: `Actor.me.Item.r${ids}`, flags: { "dbu-ttrpg": { sourceId: "born-for-battle" } }, system: { script: getTrait("born-for-battle").script, chosen: [] } }];
    const parent = new ActorStub({}, { strict: false });
    parent.items = items;
    for (const item of items) item.parent = parent;
    parent.uuid = "Actor.tp";
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), resources }, { parent, strict: false });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    const slots = model.effects.slots;
    const from = name => (slots.wound?.parts ?? []).filter(part => String(part.source ?? "").includes(name)).reduce((sum, part) => sum + (Number(part.value) || 0), 0);
    return [from("True Power"), from("Born for Battle"), Math.max(1, Number(model.tierOfPower) || 1)];
  };
  const [tpNone, bfbNone, tierTP] = truePowerWound({ power: { stacks: 2 } });
  const [tpHeld, bfbHeld] = truePowerWound({ power: { stacks: 2 }, battlebornwound: { stacks: 1 } });
  check("True Power (2): Power's 1(T) a stack once - its own with no Battle Born on the Wound, Born for Battle's with one",
    [tpNone, bfbNone, tpHeld, bfbHeld], [2 * tierTP, 0, 0, 3 * tierTP]);
  check("All-Out Super Saiyan (4): a level of Draining a stack of All-Out Power",
    [String(getTrait("full-power-super-saiyan-all-out-super-saiyan").grantsAspectTo).split(";").length, getTrait("full-power-super-saiyan-all-out-super-saiyan").resource],
    [3, "allout"]);
  check("Full Power of the Super Saiyan (3)(4) on; (1) the Duel Clash",
    [actor.system.effects.slots["battleBorn.reduction"], actor.system.effects.slots["battleBorn.wound"], getTrait("full-power-super-saiyan-full-power-of-the-super-saiyan").script.includes("clash.duel +=")],
    [true, true, true]);
  check("the Instants: Back to Basics, Pinnacle of Legacy, Limit of the Super Saiyan (two), Greater Super Class, Class Up's three",
    ["back-to-basics-power-up", "pinnacle-of-legacy-power-up", "limit-of-the-super-saiyan-recovery", "limit-of-the-super-saiyan-surge", "greater-super-class-choice",
      "class-up-hero-choice", "class-up-elite-choice", "class-up-berserker-choice"].map(id => [getTrait(id)?.type, getTrait(id)?.special]),
    Array(8).fill(["instant", true]));
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("wired: Battle Born on the hit and on the Damage Reduction, owed and lost as the attack concludes",
    [CH.includes('const bornWound = await battleBornAsked(attacker, "battleBorn.wound", "your Wound Roll");'),
     // The Damage Reduction's in Apply effects since 2026-12-12 (hitSpends), owed as it is taken.
     CH.includes('rows.push({ key: "battleBorn", kind: "choice", name: "Full Power of the Super Saiyan", value: pairs * tier,')
       && CH.includes("await oweBattleBorn(actor, 1, spends.battleBornPays);") && CH.includes('<select name="hit-spend-${row.key}Pays"'),
     // As any attack is concluded, a hit's too: once, in frozenTurnAfterAttack (it stood where nobody was hit alone, 2026-12-21).
     (CH.match(/await settleOwedBattleBorn\(attack\);/g) ?? []).length,
     CH.slice(CH.indexOf("async function frozenTurnAfterAttack("), CH.indexOf("\n}\n", CH.indexOf("async function frozenTurnAfterAttack("))).includes("await settleOwedBattleBorn(attack);")],
    [true, true, 1, true]);
}

// --- Perfection: what was the table's -------------------------------------------------------------------------------------------

{
  const pf = transformation("perfection", { active: true, stacks: 2 });
  const ids = ["critical-perfection", "genetic-zenkai", "junior-creation", "perfect-defense", "perfect-offense", "perfect-guard",
    "long-awaited-perfection", "karyon-core", "a-semi-perfect-step-forward"];
  const actor = holding([pf, ...ids.map(id => traitItem(pf, `perfection-${id}`))]);
  const S = actor.system.effects.slots;
  const TT = actor.system.tierOfPower;
  check("Critical Perfection (1)(2), Perfect Defense (2), Perfect Offense (2), Junior Creation (2): written",
    [Number(S["critical.rollBonus"]?.add), Number(S["combatRoll.naturalUp"]?.add), S["basicAttack.adaptationDodge"], S["adaptation.ultimateCharge"],
     S["maneuver.junior-creation"]], [TT, 1, true, true, true]);
  const jr = getTrait("junior-creation");
  check("Junior Creation's Maneuver: a Special one, 1-3 Actions, 4(bT) Ki each", [jr?.special, jr?.actionCostMax, jr?.kiCostPerBaseTier, jr?.kiPerAction,
    jr?.script.includes("smallDuplicates();")], [true, 3, 4, true, true]);
  const script = id => getTrait(`perfection-${id}`).script;
  check("Genetic Aggressor / Agility (4) offered with their Adaptation Points; Genetic Zenkai (2) on defeat-escaped; Karyon Core (2); "
    + "Long-Awaited Perfection (4); Perfect Guard (2)",
    [script("a-semi-perfect-step-forward").includes("adaptationOffer(basic-attack, 2, atTarget);"),
     script("a-semi-perfect-step-forward").includes("adaptationOffer(movement, 1, noExploit);"),
     script("genetic-zenkai").includes("[triggered/defeat-escaped, 1/encounter, effect 2]"), getTrait("perfection-genetic-zenkai").resource,
     script("karyon-core").includes("surgeRevive();"), script("long-awaited-perfection").includes("actions.remaining += 1;"),
     script("perfect-guard").includes("damageReduction += floor(soakValue / 2);")], [true, true, true, "geneticzenkai", true, true, true]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const CB = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
  check("wired: the Critical's 1(T), the Natural Result up (NUDGERS), Perfect Offense on the Wound, Perfect Defense on the card, "
    + "the Damage an attack dealt, defeat-escaped (both places), the Healing Surge as the turn starts",
    [(CH.includes('label: "On a Critical Result", value }') && CH.includes("const brings = criticalBrings({ onCriticalAnswered: turned, onCritical, criticalParts });")), CH.includes('slot: "combatRoll.naturalUp", roll: "Combat Roll", steps: [1],'),
     CH.includes('label: "Energy Charge (Perfect Offense)", formula: oneCharge'), CH.includes("ultimateRoll: Boolean(attack.technique?.ultimate"),
     CH.includes('add("perfectDefense", "Perfect Defense", `Spend ${Number(resourceLimits(actor).adaptation) || 0} Adaptation Points (your maximum): dodge this `'),
     CH.includes("[`flags.${SCOPE}.lastAttackDamage`]: (lifeAfter <= least) ? { damage: Number(damage) || 0, round: roundKey() } : null } : {}),"),
     CH.includes('if (keyword.length) await answerFor(actor, "defeat-escaped", {});'), CB.includes('if (!silenced) await (await import("./chat.mjs")).answerFor(actor, "defeat-escaped", {});'),
     CB.includes('takeSurge(actor, { source: "Karyon Core", kind: "healing", forceUp: true })')], Array(9).fill(true));
}

// --- Evil Aura, Evil Saiyan: what was the table's -------------------------------------------------------------------------------

{
  const ea = transformation("evil-aura", { active: true, grade: 2 });
  const traits = ["villainous-form", "power-of-evil", "controlled-darkness"].map(id => traitItem(ea, `evil-aura-${id}`));
  const actor = holding([ea, ...traits]);
  const S = actor.system.effects.slots;
  const TT = actor.system.tierOfPower;
  check("Villainous Form (2)(4), Power of Evil (2)(3): written", [S["maneuver.darkness-mixer"], Number(S["wound.tenthWager"]?.add), S["evilPoints.onWound"],
    S["evilPoints.onReduction"]], [true, 2 * TT, true, true]);
  const vf = getTrait("evil-aura-villainous-form");
  check("Villainous Form (1)(3): the Evil Techniques' Force or Magic, half their Ki Point Cost in Evil Points", [vf.givenTechniqueAttribute, vf.givenTechniquePaidWith],
    ["force/magic", "evilpoints"]);
  const dm = getTrait("darkness-mixer");
  check("Darkness Mixer: a Special Modifier on the Power Up, its Clash", [dm?.type, dm?.baseManeuver, dm?.special, dm?.script.includes("areaClash(might, standard, halfMight);")],
    ["modifier", "power-up", true, true]);
  const es = transformation("evil-saiyan", { active: true, transcended: true, mastery: 2 });
  const own = ["dark-saiya-power", "focused-evil", "evil-of-legend", "overwhelming-evil-power"].map(id => traitItem(es, `evil-saiyan-${id}`));
  const saiyan = holding([es, ...own]);
  const SS = saiyan.system.effects.slots;
  check("Dark Saiya Power (3)(4), Focused Evil (2), Evil of Legend (5): written; alone, no Saiyan Transformation beside it",
    [SS["maneuver.dark-saiya-evil-points"], SS["berserk.clash"], SS["surging.noFatigue"], SS["burst.battleBorn"], getTrait("evil-saiyan-dark-saiya-power").stressBeside],
    [true, true, true, true, "saiyan 3"]);
  const T2 = await import(modUrl("transformations.mjs"));
  const ss1 = transformation("super-saiyan-1", { active: true });
  const beside = holding([es, ss1, ...own]);
  check("beside Super Saiyan 1: its Stress Test Requirement 3 lower, the Extra Dice a Category up", [T2.stressTakenOff(es, beside.items) - T2.stressTakenOff(es, saiyan.items),
    Number(beside.system.effects.slots["dice.extra.category"]?.add || 0) - Number(SS["dice.extra.category"]?.add || 0)], [3, 1]);
  const script = getTrait("evil-saiyan-evil-of-legend").script;
  check("Evil of Legend (4): its own id written in", [script.includes("stopTranscended($self);")], [true]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("wired: Evil Points on the Wound and the Damage Reduction, spent heard; the area Clash settled; Berserk's Clash; Battle Born for Evil Points",
    [CH.includes('woundExtra = [...woundExtra, { label: "Power of Evil (Evil Points)", value: spent }];'), CH.includes("+ fullCounter + wiseReduction") && CH.includes('{ label: "Power of Evil", value: Number(own?.evilReduction) || 0 },'),
     CH.includes('await answerFor(actor, "evil-points-spent", { spent: before - capped });'), CH.includes("await withoutJournal(() => settleWinEffects(message, clash));"),
     CH.includes("if (felt && !denied && armsUser && (armsUser.uuid !== target.uuid)) await berserkClash(target, armsUser, attack);"), CH.includes('if (then === "evil-points") {')], Array(6).fill(true));
}

// --- Autonomous Ultra Instinct, True Angel: what was the table's ----------------------------------------------------------------

{
  const aui = transformation("autonomous-ultra-instinct", { active: true, mastery: 1 });
  const ids = ["angelic-instinct", "angelic-technique", "angelic-trumpets", "in-the-realm-of-angels", "sharpened-instinct"];
  const alone = holding([aui, ...ids.map(id => traitItem(aui, `autonomous-ultra-instinct-${id}`))]);
  const ss3 = transformation("super-saiyan-3", { active: true });
  const beside = holding([aui, ss3, ...ids.map(id => traitItem(aui, `autonomous-ultra-instinct-${id}`))]);
  const S = alone.system.effects.slots;
  const B = beside.system.effects.slots;
  const bT = beside.system.baseTierOfPower;
  check("Angelic Technique (2)(3) and Sharpened Instinct (3): alone the least Natural Result 3, no Combat Rolls; beside Super Saiyan 3 (4+) "
    + "5 and Combat Rolls 2(bT); In the Realm (1), Sharpened (2)",
    [Number(S["strikeDodge.minimumNatural"]?.add), Number(B["strikeDodge.minimumNatural"]?.add),
     (B["strike"]?.parts ?? []).filter(part => String(part.source ?? part.sourceName ?? "").includes("Angelic Technique")).reduce((sum, part) => sum + (Number(part.value) || 0), 0),
     S["exploit.onlyGuardDown"], S["mindful.tranquilInstead"]], [3, 5, 2 * bT, true, true]);
  const ta = transformation("true-angel", { active: true });
  const angel = holding([ta, traitItem(ta, "true-angel-law-defying-battle")], { powerLevel: 12 });
  const TS = angel.system.effects.slots;
  check("Law-Defying Battle (2) base Tier of Power 8, (4) (7) written", [angel.system.baseTierOfPower, TS["hit.notHitOnce"], TS["superProfileOffer.completeAnnihilation"]],
    [8, true, true]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  check("wired: the least Natural Result, the Exploit gate, Angelic Trumpets' dodge, not hit on the card, Determined for an attack, Complete Annihilation",
    [CH.includes('actor?.system?.effects?.slots?.["strikeDodge.minimumNatural"]?.add'), CH.includes('slots?.["exploit.onlyGuardDown"] === true'),
     CH.includes("if (evadesAll) {"),
     CH.includes('if (branch.notHit === "offered") add("notHit", "Law-Defying Battle", "Not hit by it instead (once a Round)", () => notHitTaken(message, actor));'),
     UM.includes('declared = { ...declared, autoHit: true, determinedNow: true };'), UM.includes("const annihilating = await grantedSuperProfile(actor, maneuver, declared, declared.windowPicks?.multi?.granted);")],
    Array(6).fill(true));
}

// --- Savior from Heaven (dbu-rpg.com/savior-from-heaven/, the owner's link, 2027-01-02) ------------------------------------------------

{
  const M = await import(modUrl("maneuvers.mjs")), UA = await import(modUrl("united-attack.mjs"));
  const CHS = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n");
  const ids = m => ["primal-light", "awakened-to-emptiness", "scarring-light", "steel-muscles-iron-bones", "monkey-king-pilgrim", "great-sage-equal-to-heaven", "victorious-fighting-buddha"].slice(0, 3 + m);
  const made = (m, born = {}, more = {}) => { const own = transformation("savior-from-heaven", { active: true, mastery: m });
    return holding([own, ...ids(m).map(id => traitItem(own, `savior-from-heaven-${id}`))], { resources: Object.fromEntries(Object.entries(born).map(([key, stacks]) => [key, { stacks, max: 99 }])), ...more }); };
  const slots = who => who.system.effects.slots, tier = made(0).system.tierOfPower, add = (who, key) => Number(slots(who)[key]?.add) || 0;
  const aspects = who => T.aspectsOf(who.items[0], who.items).map(aspect => aspect.id + (aspect.level > 1 ? ` ${aspect.level}` : ""));
  const all = [0, 1, 2, 3, 4].map(m => made(m, { battlebornwound: 5 }));
  check("Savior from Heaven: no script error at any Mastery, with stacks or none", [...all, ...[0, 4].map(m => made(m))].flatMap(who => who.system.effects.errors), []);
  // Unstable Battle Born is Battle Born on the Wound itself; what only counts as it is Battle Born, not Unstable.
  const divine = own => { const form = transformation("savior-from-heaven", { active: true, mastery: 0 });
    return holding([form, ...[...ids(0).map(id => `savior-from-heaven-${id}`), "super-saiyan-god-song-of-hope"].map(id => traitItem(form, id))],
      { resources: { ...(own ? { battlebornwound: { stacks: own, max: 99 } } : {}), divinebattleborn: { stacks: 3, max: 3 } } }); };
  check("Unstable Battle Born: its own stacks alone - 3 Divine Battle Born count for the Critical Target and the 4+, never for Surgency, Soak or the Maneuvers",
    [0, 1].map(own => { const who = divine(own); return [add(who, "surgency") / tier, add(who, "soakValue") / tier, add(who, "criticalTarget.wound"), add(who, "dice.extra.category"),
      slots(who)["maneuver.savior-from-heaven-power-up"] === true]; }), [[1, 1, -3, 0, false], [-1, 0, -4, 1, true]]);
  check("Primal Light (2)(4), Scarring Light (2)(3): Surgency 1(T) a stack lower - none held, 1(T) higher, Soak too; the Wound 1(T) at 2; the Critical Target 1 a stack",
    [[0, 1, 2].map(n => { const who = made(0, n ? { battlebornwound: n } : {}); return [add(who, "surgency") / tier, add(who, "soakValue") / tier, add(who, "wound") / tier, add(who, "criticalTarget.wound")]; }),
     add(made(0, { battlebornstrike: 2 }), "criticalTarget.strike")],
    [[[1, 1, 0, 0], [-1, 0, 0, -1], [-2, 0, 1, -2]], -2]);
  check("its Aspects by Mastery: Draining and Exhausting lost at the 1st, Scaling 1, 2, 2, then 4; Rampaging lost at the 4th; Raging at the 3rd with 2+",
    all.map(who => ["draining", "exhausting", "rampaging", "raging", "scaling", "scaling 2", "scaling 4", "realization"].filter(id => aspects(who).includes(id)).join()),
    ["draining,exhausting,rampaging", "rampaging,scaling,realization", "rampaging,scaling 2,realization", "rampaging,raging,scaling 2,realization", "raging,scaling 4,realization"]);
  check("Great Sage (1)(2)(4): the Stress Test 12, 21 then; the bonuses 1(T), then 2; Surgency no lower; Critical Extra Dice M Categories",
    [[2, 3].map(m => T.ownStressRequirement(all[m].items[0])), [2, 3].map(m => T.bonusesOf(all[m].items[0]).force?.coefficient), add(all[3], "surgency") / tier, [3, 4].map(m => add(all[m], "dice.critical.category"))],
    [[12, 21], [1, 2], 1, [3, 4]]);
  check("4+ Battle Born: the Extra Dice a Category up, 3 with Victorious Fighting Buddha (3); the Power Up M times an Encounter from the 2nd",
    [[0, 4].map(m => add(all[m], "dice.extra.category")), add(made(0, { battlebornwound: 3 }), "dice.extra.category"), [1, 2, 4].map(m => Number(slots(all[m])["savior-from-heaven-power-up.encounterUses"]?.set) || 0)], [[1, 3], 0, [0, 2, 4]]);
  check("its Maneuvers open with a stack alone, by Mastery; the Signature Technique in the Feral State, once an Encounter - always from the 3rd",
    [["power-up", "movement", "borrowed-light"].map(id => [made(2), all[0], all[2]].map(who => slots(who)[`maneuver.savior-from-heaven-${id}`] === true)),
     [0, 3].map(m => slots(made(m, {}, { states: { feral: 1 } })).signatureTechniques === false)],
    [[[false, true, true], [false, false, true], [false, false, true]], [true, false]]);
  // Borrowed Light: Force and Magic 1(T) a stack spent; without the Super Saiyan Form Aspect, what it gives and the Stress Bonus 2 lower.
  const lent = (level, items = []) => holding(items, { states: { "borrowed-light": level } });
  const ssj = transformation("super-saiyan-1", { active: false });
  check("Borrowed Light: Force and Magic 1(T) a stack; the Extra Dice again and the Stress Bonus 2 lower only without access to a Super Saiyan Form",
    [[1, 2].map(level => [add(lent(level), "force.mod"), add(lent(level), "magic.mod")].map(n => n / tier)), [lent(1), lent(1, [ssj])].map(who => [add(who, "dice.extra.times"), add(who, "stressBonus")])],
    [[[1, 1], [2, 2]], [[1, -2], [0, 0]]]);
  // What the Ally lent it adds to the Wound Roll: their Modifier as it is now, never less than as they joined.
  {
    const was = globalThis.fromUuidSync; globalThis.fromUuidSync = () => ({ system: { attributes: { force: { mod: 20 } } } });
    const entry = { uuid: "a", name: "Ally", wound: 5, modifier: 10, attributeLabel: "Force" };
    try { check("an Ally lent Borrowed Light: their Modifier read again on the Wound Roll, 1/4 in a Duel", [[entry], [{ ...entry, lent: "borrowed-light" }]].flatMap(united => [{}, { duel: {} }].map(more =>
      UA.unitedWoundParts({ united, foundation: "physical", ...more })[0].value)), [5, 2, 10, 5]); } finally { globalThis.fromUuidSync = was; }
  }
  // "Any reductions to the Critical Target of the Initiating Attack's Wound Roll are also applied to a Duel Clash": its maker's effects' too (found 2027-01-02).
  {
    const source = CHS.slice(CHS.indexOf("export function duelCriticalTarget("), CHS.indexOf("\n}\n", CHS.indexOf("export function duelCriticalTarget(")) + 2).replace("export ", "");
    const target = new Function("DBUCharacterData", `${source}; return duelCriticalTarget;`)({ CRITICAL_TARGET_MIN: 7 });
    check("a Duel Clash's Critical Target: what comes off the Wound Roll's, by stacks, Profile, Foundation and Signature - to the least it may be; none, its own",
      [target(made(0, { battlebornwound: 2 })), target(made(0, { battlebornwound: 9 })), target(made(0)), target(made(0), { profile: 5 }), target(made(0, { battlebornwound: 2 }), { profile: 5 }),
       target({ system: { criticalTarget: 10, effects: { slots: { "criticalTarget.wound.energy": { add: -1 }, "criticalTarget.signature.wound": { add: -1 } } } } }, { foundation: "energy", signature: true })],
      [8, 7, null, 5, 5, 8]);
  }
  // And its Extra Dice, as many times as that Wound Roll has them - the same for its window.
  {
    const part = name => CHS.slice(CHS.indexOf(`function ${name}(`), CHS.indexOf("\n}\n", CHS.indexOf(`function ${name}(`)) + 2);
    const dice = new Function("fromUuidSync", "effectSignature", "sufferingDice", "extraTimes", `${part("tierDice")}\n${part("duelDice")}\nreturn duelDice;`);
    const roller = { system: { dice: { extra: { formula: "1d10" }, extraWound: { formula: "1d12" } } } };
    const count = (times, side, kind) => dice(() => roller, () => false, () => [], (who, roll) => times[roll ?? "any"] ?? 0)({ duel: { initiating: { kind } } }, side).map(group => group.formula).join("+");
    check("a Duel Clash's Extra Dice: the Wound Roll's, once more or none as it has them; a Power Duel's side, every Combat Roll's - in the roll and in its window",
      [count({}, "attacker", "profile"), count({ wound: 1 }, "attacker", "profile"), count({ wound: -1 }, "defender", "technique"), count({ wound: 1 }, "defender", "power"), (CHS.match(/duelDice\(attack, (side|"attacker"|"defender")\)/g) ?? []).length],
      ["1d12", "1d12+1d12", "", "1d10", 4]);
  }
  check("the Damage line says what an effect adds to it, whose on hover",
    [/- Soak \$\{soak\}\$\{stepped\}\$\{dr\}\$\{added\}/.test(CHS), CHS.includes("const moreParts = [own.incomingDamage, own.beforeWoundDamage].filter(Boolean);")], [true, true]);
  // What an attack owes is on the attack: one called off leaves nothing behind (found 2027-01-02). And a stack the attack owes Battle Born with is spent.
  const { ownFreeStacks } = await import(modUrl("effects/conditions.mjs"));
  const owing = (owed, bag) => ({ system: { resources: bag }, getFlag: (scope, key) => (key === "battleBornOwed") ? owed : undefined });
  check("the Transformation left is the attack's own to say; a State lent ends with an attack called off or never made; Battle Born owed is not there to spend",
    [CHS.includes('await leaveOwed(fromUuidSync(attack?.attackerUuid ?? ""), attack?.leavesAfter, message?.id ?? "");'), CHS.includes("...(leavesAfter ? { leavesAfter } : {}),"),
     /async function cancelByInstantaneousControl[\s\S]{0,900}await lentStatesEnd\(attack\);/.test(CHS), fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8").includes(".lentStateEnds(actor);"),
     [["battlebornwound"], ["", ""], ["battlebornstrike"]].map(owed => ownFreeStacks(owing(owed, { battlebornwound: { stacks: 3 }, battlebornstrike: { stacks: 1 } }), "battlebornwound"))],
    [true, true, true, true, [2, 1, 3]]);
  // The Moments `critical` and `botch` change the roll itself and carry out nothing else: what gives a stack, a Counter Action or a Maneuver answers the
  // scored ones (Ferocity, Focused State of Mind (5), Fury Infusement (5) did nothing, found 2027-01-02).
  check("nothing but a change of the roll answers `critical` or `botch`; Primal Light (5) a Wound Roll's Critical Result alone",
    [(await import(modUrl("effects/traits.mjs"))).allTraits().filter(trait => String(trait.script ?? "").split(/^(?=\[)/m).some(block => /^\[(triggered|automatic)\/(critical|botch)[,\]\s]/.test(block)
      && block.split("\n").slice(1).some(row => /^(?!#|requires |roll\.|allow (roll|strike)\.|\s*$)/.test(row)))).map(trait => trait.id),
     (String(getTrait("savior-from-heaven-primal-light").script).match(/critical-scored, [^\n]*\nrequires woundRolled/g) ?? []).length], [[], 2]);
  check("Scarring Light (4) in Re-do Wound, a stack lost, once an attack; Primal Light (7) leaves it as the attack is over, and what it lent is taken back",
    [/wound\.chargeForStack\./.test(CHS), /attack\.stackCharged \? "Once an attack"/.test(CHS), /await leaveOwed\(/.test(CHS), /await lentStatesEnd\(attack\);/.test(CHS), typeof M.askFerocious], [true, true, true, true, "function"]);
}

// --- Divine Halo (dbu-rpg.com/divine-halo/, the owner's link, 2027-01-01) --------------------------------------------------------------

{
  const M = await import(modUrl("maneuvers.mjs")), B = await import(modUrl("bubble.mjs")), TQ = await import(modUrl("technique.mjs")), UM = await import(modUrl("use-maneuver.mjs"));
  const CHS = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n");
  const ids = mastery => ["circle-of-light", "holy-light", "brilliant-light", ...(mastery > 0 ? ["pristine-halo"] : []), ...(mastery > 1 ? ["manifestation-of-divine-might"] : [])];
  const made = (mastery, more = {}) => { const own = transformation("divine-halo", { active: true, mastery }); return holding([own, ...ids(mastery).map(id => traitItem(own, `divine-halo-${id}`))], more); };
  const plain = made(0), once = made(1), full = made(2), stood = made(2, { resources: { kientity: { stacks: 30 } } });
  const slots = who => who.system.effects.slots, tier = plain.system.tierOfPower;
  check("Divine Halo: its slots by Mastery - Combat Recovery's 1/4, then 1/2; its Allies' Sphere Large, M Magnitudes more; no script error",
    [[plain, once, full].map(who => [who.system.recoveryQuarters, who.system.recoveryHalves, Number(slots(who)["combatRecovery.alliesRegain"]?.add)]),
     Number(slots(plain)["surgency.perThreshold"]?.add) === tier, [plain, once, full, stood].flatMap(who => who.system.effects.errors)],
    [[[1, 0, 3], [1, 0, 4], [0, 1, 5]], true, []]);
  const item = who => who.items[0], bonuses = who => ["agility", "force", "insight", "magic"].map(key => T.bonusesOf(item(who))[key]?.coefficient);
  check("Manifestation of Divine Might (1): the Stress Test 12, 16 then; AG/FO/MA 1(T) more, IN not; Perfect Ki Control with Pristine Halo",
    [[plain, full].map(who => T.ownStressRequirement(item(who))), bonuses(plain), bonuses(full), [plain, once].map(who => T.aspectsOf(item(who)).some(aspect => aspect.id === "perfect-ki-control"))],
    [[12, 16], [1, 2, 1, 2], [2, 3, 1, 3], [false, true]]);
  check("Divine Shadow: opened by the second Mastery; the Ki Entity standing, Melee Range and Soak as Gigantic's, the Exploit with a Holy Technique - none of it without one",
    [[once, full].map(who => slots(who)["maneuver.divine-shadow"] === true), [full, stood].map(who => [who.system.meleeRange, who.system.size.soakModifier / tier, slots(who)["exploit.techniqueOf.divine-halo"] === true]),
     [full, stood].map(who => B.kiEntityLife(who))], [[false, true], [[0, 0, false], [3, 3, true]], [0, 30]]);
  // The Ki Entity against an attack: worn down, then destroyed by a blow larger than it has - all of it taken, Guard Down; none of it against a collision.
  {
    const taker = made(2, { resources: { kientity: { stacks: 30 } } }), done = [];
    Object.assign(taker, { isOwner: true, name: "Shin", type: "character", getFlag: () => undefined, setFlag: async () => {}, update: async changes => {
      if (changes["system.resources"]) { done.push(changes["system.resources"].kientity?.stacks ?? 0); taker.system.resources = { ...changes["system.resources"] }; } else done.push(Object.keys(changes).join()); } });
    const g = globalThis.game; globalThis.game = { ...g, user: { isGM: true, id: "u" }, users: [] };
    try {
      const first = await B.kiEntityTakes(taker, 12, full), fallen = await B.kiEntityTakes(taker, 12, null);
      taker.system.resources = { kientity: { stacks: 18 } };
      const second = await B.kiEntityTakes(taker, 50, full);
      check("the Ki Entity: 12 of an attack's Damage off its 30; a collision's not its; 50 against its 18, destroyed, none passed on; Guard Down",
        [first.left, done[0], fallen.left, second.left, done[1], /destroyed: Guard Down/.test(second.said), done.length > 2], [0, 18, 12, 0, 0, true, true]);
    } finally { globalThis.game = g; }
  }
  // What changes the Soak Value's Size bonus is read with the Size, ahead of the bulk: Erratic Majin (4)'s and Goblin (1)'s were never there for it.
  const small = script => { const trait = { id: "s", type: "racial", name: "S", flags: {}, system: { script, chosen: [] } }; return holding([trait], { size: "small" }).system.size; };
  check("the Size read for the Soak Value: Small's, as Medium's, as Large's", ["", "[passive]\nallow size.soakPunchAsMedium;", "[passive]\nallow goblin.soakAsLarge;"].map(script => small(script).soakModifier / tier), [-1, 0, 1]);
  // Every character is given the Maneuvers of these sources alone (use-maneuver.mjs coreManeuverItems): one of another never reached anybody's list (Divine Halo's two, 2027-01-01).
  if (!M.allManeuvers().length) await M.loadManeuvers();
  check("every Maneuver's source one a character is given by", M.allManeuvers().filter(each => each.source && !["Core Rule", "Villainous Maneuver"].includes(each.source)).map(each => each.id), []);
  check("Divine Shadow and Holy Light's Combat Recovery among a character's Maneuvers", ["divine-shadow", "divine-halo-combat-recovery"].map(id => UM.coreManeuverItems().some(each => each.system.maneuverId === id)), [true, true]);
  // Combat Recovery again in the same Round, by an effect's own use: its Defense Value's 1(T) for every Action of both.
  { const { resourceDefinitions } = await import(modUrl("effects/traits.mjs")), script = getTrait("combat-recovery").script;
    check("five Actions' worth of Combat Recovery in a Round: none of them lost to a maximum", [Number(resourceDefinitions().recovery?.max) >= 6, script.includes("defenseValue -= (recovery.stacks * tierOfPower);")], [true, true]); }
  // Their scripts as they run: the Ki Entity a quarter of the Maximum Life Points; the Burst's Combat Recovery.
  {
    const { compile: compiled } = await import(modUrl("effects/parser.mjs")), { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
    const ran = (id, moment, context = {}) => { const { program, errors } = compiled(getTrait(id).script, full.system), scope = { data: full.system, errors: [], context, queue: [] };
      const { slots: out } = collect([{ program, priority: 4, sourceId: id, sourceName: id, level: 0, stacks: 1, armed: true, available: true }], moment, scope, { mode: null });
      return [out, scope.queue.map(call => [call.verb, ...call.args]), [...errors, ...scope.errors]]; };
    const shadow = ran("divine-shadow", "on-used"), burst = ran("divine-halo-brilliant-light", "transform");
    check("Divine Shadow run: its Ki Entity 1/4 of the Maximum Life Points, for the Encounter; Brilliant Light: as if 3 Actions, no Exploit",
      [Number(shadow[0]["kientity.stacks"]?.add) === Math.floor(full.system.life.max / 4), shadow[1], burst[1], shadow[2], burst[2]],
      [true, [["expires", "kientity", "encounter"]], [["recoveryAsIf", 3, "noExploit"]], [], []]);
  }
  // Light Consumption (1)'s other half (its Trait waited on Transformations): what of theirs depends on light, and it left with no Stress Exhaustion.
  check("the Transformations that depend on light in use: Divine Halo; none left", [T.lightDependentInUse(plain).map(each => each.name.toLowerCase().replace(/ /g, "-")), T.lightDependentInUse(holding([])).length,
    Number(T.tierRequirementOf(item(plain)))], [["divine-halo"], 0, 2]);
  check("and left so: no Stress Exhaustion of the Exhausting Aspect's, its Impediment all the same",
    [CHS.includes("await T.leaveTransformations(target, bright.map(item => item.id), { unexhausted: true });"), fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8").includes('if (!unexhausted) await untilNextTurnEnds(actor, "stress-exhaustion", "Exhausting");')], [true, true]);
  // The Technique chosen: the Disadvantage on it, whatever was stored of it, at its own TP; 30 TP free.
  const technique = { id: "tech", type: "maneuver", name: "Halo Beam", flags: {}, system: { tags: ["signature"], signature: { level: "super", profile: "beam", features: [{ id: "restricted-transformation", ranks: 1, choice: "form" }] } } };
  technique.parent = { items: [...once.items.map(each => ({ ...each, type: each.type, flags: each.flags, system: { ...each.system, chosen: (each.flags?.["dbu-ttrpg"]?.sourceId === "divine-halo-holy-light")
    ? [{ key: "divine-halo-holy-light", value: "tech" }] : [] } })), technique] };
  const sig = TQ.signatureOf(technique);
  check("Holy Light (1): its Technique with 2 ranks of Restricted - Transformation (Divine Halo), in place of what it had, at its -4 TP; free up to 30; a Holy Technique",
    [sig.features.map(each => [each.id, each.ranks, each.choice, each.given]), sig.freeTP, TQ.techniqueTP({ ...sig, features: [] }) - TQ.techniqueTP(sig) <= 4, TQ.techniqueKeptTo(sig, "divine-halo"),
     TQ.techniqueKeptTo({ features: [{ id: "restricted-transformation", ranks: 1, choice: "divine-halo" }] }, "divine-halo")], [[["restricted-transformation", 2, "divine-halo", "Holy Light"]], 30, true, true, false]);
  // And where everything reads what it has: one id a rank on the Item itself - the rank 1 it had of its own gone.
  const { default: ManeuverData } = await import(modUrl("data/item-maneuver.mjs"));
  const derived = { parent: technique, signature: technique.system.signature, advantages: [], usageLimit: "" };
  ManeuverData.prototype.prepareDerivedData.call(derived);
  check("and on the Item, a rank each, as the Maneuver declared carries them (usingTechniqueOf, technique-use.mjs)", derived.advantages, ["restricted-transformation", "restricted-transformation"]);
  check("the Ki Entity after what of theirs lowers the Damage, a Bubble before; entering a Melee Range heeds what triggers no Exploit",
    [CHS.indexOf("await bubbleTakes(target, settledDamage") < CHS.indexOf("await halveByResource(target, bubble.left)"), CHS.indexOf("await halveByResource(target, bubble.left)") < CHS.indexOf("await kiEntityTakes(target, halved"),
     CHS.includes('"movement.provokes") || triggersNoExploit(mover)) return;'), CHS.includes("|| outpacesExploit(mover, holder)) continue;")], [true, true, true, true]);
  const { evaluate } = await import(modUrl("effects/conditions.mjs"));
  const holy = (await import(modUrl("effects/parser.mjs"))).compile(getTrait("divine-halo-pristine-halo").script, once.system).program.blocks.find(block => block.requires).requires;
  const using = (ranks, choice) => evaluate(holy, { data: once.system, errors: [], context: { maneuver: { signature: true, advantages: Array(ranks).fill("restricted-transformation"), featureChoices: { "restricted-transformation": choice } } } });
  check("Pristine Halo (5): a Holy Technique alone - 2 ranks, Divine Halo", [using(2, "divine-halo"), using(1, "divine-halo"), using(2, "golden-oozaru")], [true, false, false]);
  // Circle of Light, asked as it is declared.
  const was = { game: globalThis.game, canvas: globalThis.canvas };
  globalThis.game = { ...was.game, combat: { id: "c", round: 1, started: true }, user: { targets: [] } };
  const other = (uuid, name) => ({ uuid, name, type: "character", system: {}, getFlag: () => undefined, items: [] });
  const foe = other("Actor.foe", "Foe"), second = other("Actor.second", "Second");
  globalThis.canvas = { tokens: { placeables: [foe, second].map(actor => ({ actor })) } };
  try {
    const flags = {}, caster = { uuid: "Actor.me", name: "Me", type: "character", items: [], system: { baseTierOfPower: 2, effects: { slots: slots(plain) } }, getFlag: (scope, key) => flags[key], setFlag: async (scope, key, value) => { flags[key] = value; } };
    const asked = async (profile, answers, more = {}) => { for (const key of Object.keys(flags)) delete flags[key];
      const out = await M.askBoughtAreas(caster, { attacking: true }, { profile, foundation: "energy", windowPicks: { asked: answers }, ...more }, { target: foe });
      return [out.area?.shape ?? "", out.areaTwice === true, (out.extraTargets ?? []).map(each => each.name), Object.keys(flags).sort().join()]; };
    const area = Object.keys(M.PROFILES).find(id => M.PROFILES[id].area);
    check("Circle of Light (1)(2): a Standard AoE, or one more Character, or none, its once a Round; an AoE of its own once more - one (1) gave, never",
      [await asked("simple", { areaOrTarget: "cone", areaAgain: true }), await asked("simple", { areaOrTarget: "Actor.second", areaAgain: true }), await asked("simple", { areaOrTarget: "no", areaAgain: false }),
       (await asked(area, { areaAgain: true })).slice(1)],
      [["cone", false, [], "areaOrTargetRound"], ["", false, ["Second"], "areaOrTargetRound"], ["", false, [], ""], [true, [], "areaAgainRound"]]);
    check("an AoE applied twice says so", M.areaLabel({ shape: "cone", magnitude: "standard", twice: true }).includes("twice"), true);
    // (3): the Unique Abilities tab's mode.
    const ua = (cost, most = 0, type = "standard") => ({ system: { type, actionCost: cost, actionCostMax: most } });
    const mode = UM.marvelousMode({ system: { effects: { slots: { "unique.actionLess": true } } }, getFlag: () => undefined });
    const spent = UM.marvelousMode({ system: { effects: { slots: { "unique.actionLess": true } } }, getFlag: (scope, key) => (key === "uniqueLessEncounter") ? "c" : undefined });
    check("Circle of Light (3): any Standard Unique Ability, once an Encounter; 1 Action less, an Instant where it cost the one, a variable one's off what is spent",
      [[mode.open, mode.used, spent.used], [ua(1), ua(3), ua(1, 0, "instant")].map(each => UM.marvelousUse(each, "technical", mode)),
       [[1], [3], [1, 3]].map(([cost, most]) => { const out = UM.oneActionLess({ type: "standard", actionCost: cost, actionCostMax: most }); return [out.type, out.actionCost, out.actionDiscount ?? 0]; })],
      [[true, false, true], ["less", "less", ""], [["instant", 1, 0], ["standard", 2, 0], ["standard", 1, 1]]]);
  } finally { globalThis.game = was.game; globalThis.canvas = was.canvas; }
  check("its Maneuver stands for Combat Recovery as if 3 Actions; the Burst's with no Exploit; the Allies' on Combat Recovery's card, not where the Exploit hit; the Exploit's Techniques",
    [getTrait("divine-halo-combat-recovery").standsFor, getTrait("divine-halo-brilliant-light").script.includes("recoveryAsIf(3, noExploit);"), CHS.includes("if (hitThroughExploit(card, actor)) {"),
     CHS.includes('technique: { via: "exploit", feature: "exploiting-technique", itemIds: exploitingIds } }));'), CHS.includes("if (!field && !(melee && mayEnterMelee(holder, mover))) continue;")], ["combat-recovery 3", true, true, true, true]);
}

// --- Power of Destruction (dbu-rpg.com/power-of-destruction/, the owner's link, 2027-01-01) --------------------------------------------

{
  const M = await import(modUrl("maneuvers.mjs")), A = await import(modUrl("allies.mjs")), KP = await import(modUrl("ki-pools.mjs")), CH = await import(modUrl("chat.mjs"));
  const pod = (mastery = 0) => transformation("power-of-destruction", { active: true, mastery });
  const ids = mastery => ["destroyers-technique", "in-the-realm-of-destroyers", "destructive-cacophony", ...(mastery > 0 ? ["greater-destroyer"] : []), ...(mastery > 1 ? ["true-destroyer"] : [])];
  const made = (mastery, beside = [], more = {}) => { const own = pod(mastery); return holding([own, ...beside, ...ids(mastery).map(id => traitItem(own, `power-of-destruction-${id}`))], more); };
  const alone = made(0), beside = made(1, [transformation("super-saiyan-3", { active: true })]), full = made(2, [], { states: { surging: 1 } });
  const S = alone.system.effects.slots, B = beside.system.effects.slots, bT = beside.system.baseTierOfPower, file = T.transformationFile("power-of-destruction");
  check("Destroyer's Technique (2)(3)(4): alone the least Natural Result of a Wound Roll 2, no Combat Rolls, the Destruction Profile; beside Super Saiyan 3 (4+), Mastered once, 5 and Combat Rolls 2(bT)",
    [Number(S["wound.minimumNatural"]?.add), S["profile.destruction"], Number(B["wound.minimumNatural"]?.add),
     (B["strike"]?.parts ?? []).filter(part => String(part.source ?? part.sourceName ?? "").includes("Destroyer's Technique")).reduce((sum, part) => sum + (Number(part.value) || 0), 0)],
    [2, true, 5, 2 * bT]);
  check("(1) its Stress Test as Autonomous Ultra Instinct's: whole beside another, less 2 a Tier of theirs; (5) Hakai, had outside it too; its Burst, Determined till the end of the turn",
    [file.stressWhole, Number(file.stressLessPerTier), String(getTrait("power-of-destruction-destroyers-technique").grantsUnique), [].concat(getTrait("power-of-destruction-destroyers-technique").permanent).join(),
     getTrait("power-of-destruction-destructive-cacophony").script.includes("enterState(determined, 1, turn);")], [true, 2, "hakai", "1,5", true]);
  const P = M.PROFILES.destruction;
  check("the Destruction Profile: all Foundations, Lethal, 10(T), an Energy Charge, given by an effect alone", [P.foundations.length, P.damageCategory, P.kiCostPerTier, P.grantsEnergyCharge, P.accessSlot,
    M.profileOpen(alone, "destruction"), M.profileOpen(holding([]), "destruction")], [3, "lethal", 10, 1, "profile.destruction", true, false]);
  // In the Realm (1): half of the Profile's Ki Point Cost paid in Divine Ki, under the attack's Minimum too - the cost is not lowered (the owner's, 2027-01-01).
  const listed = M.profileListedKiCost("destruction", alone);
  check("In the Realm (1): paid in Divine Ki, half of the Destruction Profile's Ki Point Cost; another's whole; of a cost lowered to its Minimum, half of that; the Ki Wager none of it; and the chip asks for the half",
    [M.divineCostLess(alone, "destruction") * 2 === listed, M.divineCostLess(alone, "beam"), M.divineCostLess(holding([]), "destruction"),
     [M.divineCostLess(alone, "destruction", { cost: listed / 2, floor: listed / 2 }) === Math.ceil(listed / 4),
      M.divineCostLess(alone, "destruction", { cost: listed + 7, floor: (listed / 2) + 7, apart: 7 }) * 2 === listed,
      M.divineCostLess({ system: { effects: { slots: { "attack.divineKiCost": { add: -2 * listed } } } } }, "destruction", { cost: listed, floor: listed / 2 }) * 2 === listed].join(),
     KP.kiPayers({ system: { ki: { value: 0 }, capacity: { remaining: 99 }, divineKi: { active: true, value: 6 } } }, { amount: 10, divineLess: 5 }).find(each => each.id === "dkp").ok,
     KP.kiPayers({ system: { ki: { value: 0 }, capacity: { remaining: 99 }, divineKi: { active: true, value: 6 } } }, { amount: 10 }).find(each => each.id === "dkp").ok],
    [true, 0, 0, "true,true,true", true, false]);
  // Paid: what the sheet takes of the Divine Ki Points, its Ki Wager whole beside it.
  {
    const payer = made(0), spent = [];
    Object.assign(payer.system, { divineKi: { active: true, value: 500 }, capacity: { remaining: 999, spent: 0, max: 999 } });
    payer.update = async changes => { spent.push(changes["system.divineKi.value"]); };
    const declared = { profile: "destruction", kiWager: 6 }, least = M.minimumAttackKiCost("destruction", payer), maneuver = { id: "basic-attack", name: "Basic Attack", attacking: true, costPool: "dkp" };
    await M.spendManeuverCost(payer, { ...maneuver, kiFloor: M.attackKiFloor(maneuver, declared, payer), kiApart: M.attackKiApart(declared), divineProfile: "destruction" }, least + 6);
    check("(1) paid at its Minimum Ki Point Cost with a Ki Wager of 6: half of that Minimum and the 6; its Capacity half of them",
      [500 - spent[0], M.costCapacityOf(payer, maneuver, { ...declared, costPool: "dkp" }, least + 6)], [Math.floor(least / 2) + 6, Math.ceil((Math.floor(least / 2) + 6) / 2)]);
  }
  // A Duel's Initiating Attack and a United Attack's joiner pay as an attack does (found 2027-01-02: by name alone, whole); the chip asks for the half.
  {
    const payer = made(0), spent = [], listed = M.profileListedKiCost("destruction", payer);
    Object.assign(payer.system, { divineKi: { active: true, value: listed / 2 }, capacity: { remaining: 999, spent: 0, max: 999 } });
    payer.update = async changes => { spent.push(changes["system.divineKi.value"]); };
    await M.spendManeuverCost(payer, { ...M.paidAsAttack(payer, "Basic Attack", "destruction", 0), costPool: "dkp" }, listed);
    const joined = M.paidAsAttack(payer, "United Attack", "destruction", 9);
    check("paid in a Duel in Divine Ki: half of it, with no more than that held; its floor and what is no Ki Point Cost in it", [spent, joined.kiApart, joined.kiFloor - M.minimumAttackKiCost("destruction", payer), joined.attacking], [[0], 9, 9, true]);
  }
  // The Health Thresholds stay at the Maximum Life Points before any were taken (the owner's, 2027-01-01).
  {
    const whole = holding([]), worn = holding([], { conditions: { "life-eroded": 40 } }), max = whole.system.life.max;
    worn.system.life.value = Math.floor(max / 2);
    check("Maximum Life Points taken: the Maximum lower, the Health Thresholds where they were",
      [max - worn.system.life.max, worn.system.life.thresholdMax === max, CH.crossesThreshold(worn, Math.floor(max / 2) + 1, Math.floor(max / 2))], [Math.min(40, max - 1), true, 1]);
  }
  // Greater Destroyer (2): every Opponent the Focus, for the Surging State alone.
  const foe = { uuid: "Actor.foe", name: "Foe", type: "character", system: {} }, was = { from: globalThis.fromUuidSync, game: globalThis.game };
  globalThis.fromUuidSync = uuid => (uuid === foe.uuid) ? foe : null;
  globalThis.game = { ...was.game, user: { targets: [] } };
  try {
    const attack = { attacking: true };
    check("Greater Destroyer (2): any Opponent is your Focus; without it only the one picked", [A.isFocusOf(full, foe.uuid), A.isFocusOf(alone, foe.uuid), A.isFocusOf(full, full.uuid),
      M.whyNotFocus(full, attack, { profile: "simple" }, foe)], [true, false, false, ""]);
  } finally { globalThis.fromUuidSync = was.from; globalThis.game = was.game; }
  const aspects = mastery => T.aspectsOf(made(mastery).items[0]).map(aspect => aspect.id);
  check("its Masteries: Straining lost, then Natural; a Wound's least 3; Ki Points once an attack", [aspects(0).includes("straining"), aspects(1).includes("straining"), aspects(2).includes("natural"),
    Number(full.system.effects.slots["wound.minimumNatural"]?.add), full.system.effects.slots["damagedOpponent.first"],
    getTrait("power-of-destruction-true-destroyer").script.includes("requires firstDamaged;")], [true, false, true, 3, true, true]);
  // Maximum Life Points taken: off the Maximum as it is, a Minion's too (its own was divided by 4 with the rest).
  const lost = amount => holding([], { conditions: amount ? { "life-eroded": amount } : {} }).system.life.max;
  check("Life Eroded: so many Maximum Life Points less, 1 at least", [lost(0) - lost(7), lost(99999)], [7, 1]);
  const at = (base, key) => ({ system: { baseTierOfPower: base, threshold: { key } } });
  check("Hakai's Character: a lower base Tier of Power and below the Injured Threshold - 2 lower, whatever theirs",
    [[5, "critical"], [4, "bruised"], [4, "injured"], [3, "healthy"]].map(([base, key]) => CH.whyNotErased(at(5, "healthy"), at(base, key)) === ""), [false, false, true, true]);
  const text = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n");
  check("wired: the least Wound, the Maximum Life Points, the Clash lost that still costs, the piece destroyed and put back, the Ki Points' first Opponent",
    [text.includes('actor?.system?.effects?.slots?.["wound.minimumNatural"]?.add'), text.includes("if (landedHere && !eroded && PROFILES[id]?.erodesMaxLife) {"),
     text.includes("const less = Math.max(0, Number(clash.winEffects.lifeLossLost) || 0);"), text.includes("if (done.destroyed?.length) await requestActorUpdate(target, { items: done.destroyed });"),
     text.includes("...(await firstDamagedBy(armsUser, message) ? { firstOfAttack: true } : {}),")], Array(5).fill(true));
}

// --- Ultra Instinct "Sign" and "Complete" (dbu-rpg.com/ultra-instinct/, the user's link, 2026-12-19) ----------------------------------

{
  const sign = T.transformationFile("ultra-instinct-sign");
  const complete = T.transformationFile("ultra-instinct-complete");
  check("Ultra Instinct: a Legendary Line of two Stages, its Traits in order, Instinct and the Instinctual State",
    [T.formTypeOf(sign), T.lineOf(sign), T.stageOf(sign), T.formTypeOf(complete), T.lineOf(complete), T.stageOf(complete),
     T.traitFilesOf(sign).map(t => [t.name, t.slot, t.mastery ?? 0]), T.traitFilesOf(complete).map(t => [t.name, t.slot, t.mastery ?? 0]),
     getTrait("ultra-instinct-sign-reaching-a-deeper-instinct").resource, getTrait("instinctual")?.levels, getTrait("instinctual")?.specialState],
    ["legendary", "ultra-instinct", 1, "legendary", "ultra-instinct", 2,
     [["Secret of the Self-Centered", "trait", 0], ["Reaching a Deeper Instinct", "trait", 0], ["Understanding of Ultra Instinct", "mastery", 1],
      ["The Truth of Ultra Instinct", "mastery", 2], ["Instinctual Movement", "legendary", 0]],
     [["Completion of Ultra Instinct", "trait", 0], ["Surpassing the Gods", "mastery", 1], ["Reaching the Angels", "mastery", 2],
      ["Instinctual Combat", "legendary", 0]], "instinct", 2, true]);

  const SIGN_TRAITS = ["secret-of-the-self-centered", "reaching-a-deeper-instinct", "understanding-of-ultra-instinct", "the-truth-of-ultra-instinct",
    "instinctual-movement"];
  const COMPLETE_TRAITS = ["completion-of-ultra-instinct", "surpassing-the-gods", "reaching-the-angels", "instinctual-combat"];
  // What was chosen as it was gained, as the Item records it (transformations.mjs transformationTraitScript).
  const answered = item => {
    const id = item.flags["dbu-ttrpg"].sourceId;
    item.system.chosen = [[id, "divine-attack"], [`${id}#2`, "divine-roar"], [`${id}#3`, "divine-flex"], [`${id}#4`, "god-bind"]]
      .map(([key, value]) => ({ key, value }));
    return item;
  };
  const uiActor = ({ signOn = true, completeOn = false, completeHeld = false, trueOn = false, mastery = 0, completeMastery = 0, data = {},
    heartbeat = false } = {}) => {
    const aui = transformation("autonomous-ultra-instinct", { active: signOn || completeOn });
    const s = transformation("ultra-instinct-sign", { active: signOn && !completeOn, mastery,
      ...(heartbeat ? { choices: [{ key: "choice:heartbeat", value: JSON.stringify({ by: "x", grade: 1, wasIn: false }) }] } : {}) });
    const c = (completeOn || completeHeld) ? transformation("ultra-instinct-complete", { active: completeOn, mastery: completeMastery }) : null;
    const tu = trueOn ? transformation("true-ultra-instinct", { active: true }) : null;
    const items = [aui, s, ...SIGN_TRAITS.map(id => answered(traitItem(s, `ultra-instinct-sign-${id}`))),
      ...(c ? [c, ...COMPLETE_TRAITS.map(id => traitItem(c, `ultra-instinct-complete-${id}`))] : []),
      ...(tu ? [tu, traitItem(tu, "true-ultra-instinct-my-ultra-instinct")] : [])];
    const parent = new ActorStub({}, { strict: false });
    parent.items = items;
    for (const item of items) item.parent = parent;
    parent.uuid = "Actor.ui";
    // Full Life and Ki unless said: Healthy, and no Weakening.
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 }, ...data },
      { parent, strict: false });
    parent.system = model;
    // Twice, as Foundry does: what the first preparation settles (the Health Threshold) is read by the second.
    for (let pass = 0; pass < 2; pass++) {
      model.prepareBaseData?.();
      model.prepareDerivedData();
    }
    return parent;
  };
  const add = (slots, key) => Number(slots[key]?.add) || 0;
  const from = (slots, key, name) => (slots[key]?.parts ?? []).filter(part => String(part.source ?? "").includes(name))
    .reduce((sum, part) => sum + (Number(part.value) || 0), 0);

  const healthy = uiActor();
  const H = healthy.system.effects.slots;
  const t = Math.max(1, Number(healthy.system.tierOfPower) || 1);
  check("Secret of the Self-Centered: its four God Maneuvers; Extra Dice once more; Diminishing Defense nothing; penalties ignored; Healthy, "
    + "3(T) on Combat Rolls and Soak; Legend Realized by Surgency; Physical Attacks past Melee Range",
    [["divine-attack", "divine-roar", "divine-flex", "god-bind", "god-strike"].map(id => H[`maneuver.${id}`] === true), add(H, "dice.extra.times"),
     [H["strike.ignorePenalties"], H["dodge.ignorePenalties"], H["wound.ignorePenalties"]], from(H, "strike", "Secret of the Self-Centered"),
     from(H, "soakValue", "Secret of the Self-Centered"), from(H, "legend.extra", "Secret of the Self-Centered") > 0, H["physical.anyRange"]],
    [[true, true, true, true, false], 1, [true, true, true], 3 * t, 3 * t, true, true]);
  // No Instinct, no Instinctual, no Mindful: nothing of theirs read into thin air (each read waits on hasResource / inState).
  const quiet = uiActor({ completeOn: true, completeMastery: 2 });
  check("with no Instinct and no State, no script error from Ultra Instinct's",
    (quiet.system.effects.errors ?? []).filter(each => /instinct|mindful/i.test(String(each))), []);
  const pressed = uiActor({ data: { diminishingDefense: 3 } });
  check("... and 3 stacks of Diminishing Defense cost its Dodge nothing", pressed.system.diminishing.defense.penalty, 0);
  const low = uiActor({ data: { ki: { value: 1 } } });
  // Weakening (its Aspect, the page the user gave): Ki below 1/4 - the Attribute Modifier Bonuses halved after all calculations, each
  // whole value rounded down; not where entered through Heartbeat; an Evolved Stage on the Form with it too (it inherits its Aspects).
  {
    const sign = low.items.find(item => item.system?.transformationId === "ultra-instinct-sign");
    const fromSign = (actor, attribute) => (actor.system.effects.slots[`${attribute}.mod`]?.parts ?? [])
      .filter(part => String(part.source ?? "").includes("Ultra Instinct “Sign”")).reduce((sum, part) => sum + (Number(part.value) || 0), 0);
    const signHigh = healthy.items.find(item => item.system?.transformationId === "ultra-instinct-sign");
    // Sign at Mastery 0: Understanding of Ultra Instinct (1) would take its Weakening away.
    const trueLow = uiActor({ trueOn: true, data: { ki: { value: 1 } } }).items.find(item => item.system?.transformationId === "true-ultra-instinct");
    const beat = transformation("ultra-instinct-sign", { active: true,
      choices: [{ key: "choice:heartbeat", value: JSON.stringify({ by: "x", grade: 1, wasIn: false }) }] });
    beat.parent = { system: { ki: { value: 1, max: 100 } }, items: [beat] };
    // Exactly 1/4 is not below it (Weakening's "below 1/4 of your Maximum").
    const quarterSign = (() => { const it = transformation("ultra-instinct-sign", { active: true }); it.parent = { system: { ki: { value: 25, max: 100 } }, items: [it] }; return it; })();
    const justBelow = (() => { const it = transformation("ultra-instinct-sign", { active: true }); it.parent = { system: { ki: { value: 24, max: 100 } }, items: [it] }; return it; })();
    const { evaluate: evaluateCondition } = await import(modUrl("effects/conditions.mjs"));
    const { compile: compileQ } = await import(modUrl("effects/parser.mjs"));
    const quarterQ = value => {
      const { program } = compileQ("[passive]\nif (kiBelowQuarter) {\n    strike += 1;\n}", null);
      const cond = program.blocks[0].statements[0].condition ?? program.blocks[0].statements[0].test;
      return evaluateCondition(cond, { data: { ki: { value, max: 100 } }, context: {}, errors: [] });
    };
    check("Weakening and kiBelowQuarter: 24 of 100 below 1/4, 25 not",
      [T.weakened(justBelow), T.weakened(quarterSign), quarterQ(24), quarterQ(25)], [true, false, true, false]);
    // The Maximum of the last preparation (`_dbuKiMax`) where there is one - not the one being written now.
    const preparedMax = (() => { const it = transformation("ultra-instinct-sign", { active: true });
      it.parent = { _dbuKiMax: 200, system: { ki: { value: 40, max: 100 } }, items: [it] }; return it; })();
    const askOf = (text, data) => {
      const { program } = compileQ(`[passive]\nif (${text}) {\n    strike += 1;\n}`, null);
      const cond = program.blocks[0].statements[0].condition ?? program.blocks[0].statements[0].test;
      return evaluateCondition(cond, { data, context: {}, errors: [] });
    };
    check("Weakening and kiBelowQuarter read the prepared Maximum (40 of 200 below 1/4, though the Maximum written is 100); "
      + "thresholdUnpenalized: no Threshold Penalty, not even 1",
      [T.weakened(preparedMax), askOf("kiBelowQuarter", { ki: { value: 40, max: 100 }, parent: { _dbuKiMax: 200 } }),
       askOf("thresholdUnpenalized", { threshold: { penalty: 0 } }), askOf("thresholdUnpenalized", { threshold: { penalty: 1 } })],
      [true, true, true, false]);
    check("Weakening: Ki below 1/4, Sign's bonuses halved whole - floor(7(T) / 2), FO and IN alike - not with full Ki, not through Heartbeat, "
      + "and True Ultra Instinct's on it too; not Sign's out of use",
      [T.weakened(sign), T.bonusWritten(T.bonusesOf(sign).force), T.bonusShown(T.bonusesOf(sign).force), fromSign(low, "force"), fromSign(low, "insight"),
       fromSign(healthy, "force"), T.weakened(signHigh), T.weakened(beat), T.weakened(trueLow), T.bonusWritten(T.bonusesOf(trueLow).force),
       T.weakened(uiActor({ completeOn: true, data: { ki: { value: 1 } } }).items.find(item => item.system?.transformationId === "ultra-instinct-sign"))],
      [true, "floor(7(T) / 2)", "7(T) ÷ 2", Math.floor(7 * t / 2), Math.floor(3 * t / 2), 7 * t, false, false, true, "floor(1(T) / 2)", false]);
  }
  check("... its penalties not ignored while Weakening is suffered (Ki below 1/4), ignored again once Weakening is lost (Understanding (1)) "
    + "or Sign was entered through Heartbeat (suffersWeakening)",
    [low.system.effects.slots["strike.ignorePenalties"] === true,
     uiActor({ mastery: 1, data: { ki: { value: 1 } } }).system.effects.slots["strike.ignorePenalties"] === true,
     uiActor({ heartbeat: true, data: { ki: { value: 1 } } }).system.effects.slots["strike.ignorePenalties"] === true], [false, true, true]);
  // Said as it is rolled (2026-12-22): Mindful's 1(T) off the Wound given back on the sheet's number and in the attack's own - while Weakening
  // is suffered, in neither.
  {
    const CHAT = await import(modUrl("chat.mjs"));
    const [scene, byUuid] = [globalThis.canvas, globalThis.fromUuidSync];
    globalThis.canvas = { tokens: { placeables: [] } };
    globalThis.fromUuidSync = () => null;
    const calm = uiActor({ data: { states: { mindful: 1 } } });
    const weak = uiActor({ data: { states: { mindful: 1 }, ki: { value: 1 } } });
    const back = (who, slot, later, key) => CHAT.penaltiesGivenBack(who, slot, 50, later, key);
    const off = who => (who.system.effects.slots.wound?.parts ?? []).filter(part => Number(part.value) < 0).reduce((sum, part) => sum + Number(part.value), 0);
    const shown = who => CHAT.attackPreview(who, { maneuverId: "basic-attack", profile: "simple", foundation: "physical", kiWager: 0 }).wound.parts
      .reduce((sum, part) => sum + (Number(part.value) || 0), 0);
    check("Secret of the Self-Centered (6): the Wound on the sheet and in the attack's window as it is rolled, Mindful's 1(T) given back",
      [off(calm), back(calm, "wound", [], "wound.physical"), shown(calm) - calm.system.combat.wound.physical, back(calm, "wound", [{ label: "Health Threshold", value: -3 }], "wound.physical"),
       back(calm, "strike", [{ label: "Diminishing Offense", value: -4 }]), back(calm, "dodge", [{ label: "Muscle Penalty", value: -2 }])],
      [-t, t, t, t + 3, 4, 2]);
    check("... while Weakening is suffered, nothing given back",
      [back(weak, "wound", [{ label: "Health Threshold", value: -3 }], "wound.physical"), shown(weak) - weak.system.combat.wound.physical], [0, 0]);
    Object.assign(globalThis, { canvas: scene, fromUuidSync: byUuid });
  }
  const injured = uiActor({ data: { life: { value: 1 } } });
  const deeper = uiActor({ data: { life: { value: 1 }, states: { instinctual: 1 } } });
  check("Secret of the Self-Centered (7): Critical, nothing; one level of Instinctual, as one Threshold higher - 1(T)",
    [from(injured.system.effects.slots, "strike", "Secret of the Self-Centered"), from(deeper.system.effects.slots, "strike", "Secret of the Self-Centered")],
    [0, t]);
  const stacked = uiActor({ data: { resources: { instinct: { stacks: 4 } } } });
  const K = stacked.system.effects.slots;
  check("Reaching a Deeper Instinct: 4 stacks - 4 Categories of Extra Dice, Steadfast 2, an Absolute's miss ignored; Instinct at most 4",
    [from(K, "dice.extra.category", "Reaching a Deeper Instinct"), from(K, "steadfast.dice", "Reaching a Deeper Instinct"), K["absolute.missIgnore"],
     add(H, "dice.extra.category") === add(uiActor({ signOn: false }).system.effects.slots, "dice.extra.category"),
     getTrait("ultra-instinct-sign-reaching-a-deeper-instinct").resourceMax], [4, 2, true, true, 4]);
  check("Instinctual Movement: Autonomous Ultra Instinct given; no Threshold Penalty, Defense and Soak 1(T), Stress Bonus 1",
    [getTrait("ultra-instinct-sign-instinctual-movement").grantsTransformation, from(H, "defenseValue", "Instinctual Movement"),
     from(H, "soakValue", "Instinctual Movement"), from(H, "stressBonus", "Instinctual Movement")], ["autonomous-ultra-instinct", t, t, 1]);
  const state = uiActor({ data: { states: { instinctual: 2 } } });
  const ST = state.system.effects.slots;
  const bT = Math.max(1, Number(state.system.baseTierOfPower) || 1);
  check("Instinctual 2: God Maneuvers 2(bT) cheaper, Clashes another opened 2(bT), the least Natural Result 2 higher in AUI; no Combat Condition "
    + "but Suffocating, Stress Exhaustion, Pinned",
    [add(ST, "godManeuvers.kiCost"), add(ST, "clash.otherOpenedMightOrSave"), from(ST, "strikeDodge.minimumNatural", "Instinctual"),
     [ST["conditions.immune"], ST["condition.suffocating"], ST["condition.stress-exhaustion"], ST["condition.pinned"], ST["condition.impediment"]]],
    [-2 * bT, 2 * bT, 2, [true, true, true, true, undefined]]);
  const comp = uiActor({ completeOn: true, completeMastery: 2, data: { resources: { instinct: { stacks: 6 } } } });
  const CS = comp.system.effects.slots;
  check("Ultra Instinct “Complete”: Sign's Traits inherited, every God Maneuver, 6 stacks at most, Diminishing Offense nothing, "
    + "Instinctual Movement (2) and Instinctual Combat (1) twice, a Critical 1(T), Natural",
    [from(CS, "strike", "Secret of the Self-Centered"), ["god-strike", "holy-transformation", "divine-counter", "divine-flame"].map(id => CS[`maneuver.${id}`] === true),
     add(CS, "instinct.max"), comp.system.diminishing.offense.penalty, from(CS, "defenseValue", "Instinctual Movement"),
     from(CS, "strike", "Instinctual Combat"), add(CS, "critical.rollBonus"),
     T.aspectsOf(comp.items.find(item => item.system?.transformationId === "ultra-instinct-complete"), comp.items).some(aspect => aspect.id === "natural")],
    [3 * t, [true, true, true, true], 2, 0, 2 * t, 2 * t, t, true]);

  // Secret of the Self-Centered (2)(3), Completion (3): said, never refused.
  const signItem = transformation("ultra-instinct-sign", { active: true });
  const auiFresh = transformation("autonomous-ultra-instinct");
  const auiMastered = transformation("autonomous-ultra-instinct", { mastery: 1 });
  const constraint = transformation("perfected-constraint");
  const pinnacle = transformation("empowered-form");
  const signMastered = transformation("ultra-instinct-sign", { active: true, mastery: 1 });
  check("Mastery waits on Autonomous Ultra Instinct's (Fully, for Complete); no Evolved Stage on Sign till Understanding (1), never one of Pinnacle LV1",
    [T.masteryUnmet(signItem, [signItem, auiFresh]), T.masteryUnmet(signItem, [signItem, auiMastered]),
     T.masteryUnmet(transformation("ultra-instinct-complete"), [auiMastered]),
     T.evolvedUnmet(constraint, [signItem, constraint]), T.evolvedUnmet(constraint, [signMastered, constraint]),
     T.evolvedUnmet(pinnacle, [signMastered, pinnacle]).includes("no Evolved Stage")],
    ["Master Autonomous Ultra Instinct first", "", "Fully Master Autonomous Ultra Instinct first",
     "no Evolved Stage on Ultra Instinct “Sign”", "", true]);
  check("Deeper than Instinct (2): its Transformation Maneuver's terms - the one named, lent, its Stress Test passed",
    T.intoTerms("ultra-instinct-complete lend autoStress"), { names: ["ultra-instinct-complete"], aspects: [], kind: "", noLong: false, grade: 0,
      gradeBelow: 0, untranscended: false, keeps: "", tier: 0, not: "", autoStress: true, lend: true });

  // Each threshold at its edges (review, 2026-12-19): Instinct 1/2/3/4/5/6, Instinctual 1 and 2, Mindful below Tranquil.
  {
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
    const instinctOf = n => ({ resources: n ? { instinct: { stacks: n } } : {} });
    const runUI = (traitId, moment, n, context = {}) => {
      const { program } = compileEffects(getTrait(traitId).script, healthy.system);
      const scope = { data: { ...healthy.system, ...instinctOf(n) }, errors: [], context, queue: [] };
      const { slots, spent } = collect([{ program, priority: 4, sourceId: traitId, sourceName: traitId, level: 0, stacks: 1, armed: true, available: true }],
        moment, scope, { mode: "triggered" });
      return [scope.queue.map(call => [call.verb, call.args]), Number(slots["attack.energyCharges"]?.add) || 0, Number(slots["angelictrumpets.stacks"]?.add) || 0,
        (spent ?? []).length];
    };
    const at = n => { const s = uiActor({ data: instinctOf(n) }).system.effects.slots;
      return [s["absolute.missIgnore"] === true, from(s, "steadfast.dice", "Reaching a Deeper Instinct")]; };
    const reach = "ultra-instinct-sign-reaching-a-deeper-instinct";
    const completion = "ultra-instinct-complete-completion-of-ultra-instinct";
    const surpass = "ultra-instinct-complete-surpassing-the-gods";
    const atk = { attackingManeuver: true };
    const stateAt = level => uiActor({ data: { states: { instinctual: level } } }).system.effects.slots["conditions.immune"] === true;
    const tranquil = level => uiActor({ data: { states: { mindful: level } }, completeHeld: true }).system.effects.slots["basicAttack.autoDodge"] === true;
    check("Reaching (5) at 4 stacks, not 3; (3) Steadfast 1 for 3 stacks (rounded down); (6) nothing at 1, the first level at 2, the second at "
      + "4; Completion (8) a Charge at 2, not 1; (10) at 6, not 5; Surpassing (3) at 6, not 5; Instinctual's immunity at its second level only; "
      + "Instinctual Combat (2) at Tranquil, not below",
      [at(3), at(4), runUI(reach, "start-of-turn", 1)[0], runUI(reach, "start-of-turn", 2)[0], runUI(reach, "start-of-turn", 4)[0],
       // At 1 stack Completion (8) is not even offered (its once a Round not spent on nothing).
       [runUI(completion, "declare-maneuver", 1, atk)[1], runUI(completion, "declare-maneuver", 1, atk)[3]], runUI(completion, "declare-maneuver", 2, atk)[1],
       runUI(completion, "declare-maneuver", 5, atk)[1],
       runUI(completion, "start-of-turn", 5)[2], runUI(completion, "start-of-turn", 6)[2],
       runUI(surpass, "start-of-turn", 5)[0], runUI(surpass, "start-of-turn", 6)[0], [stateAt(1), stateAt(2)], [tranquil(2), tranquil(3)]],
      [[false, 1], [true, 2], [], [["enterStateLevel", ["instinctual", 1, "start-of-next-turn"]]], [["enterStateLevel", ["instinctual", 2, "start-of-next-turn"]]],
       [0, 0], 1, 2, 0, 1, [], [["enterState", ["determined", 1, "turn"]]], [false, true], [false, true]]);
  }

  // Every Triggered and Automatic block of Ultra Instinct's run, on a prepared character (review by mutation, 2026-12-19).
  {
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
    const runOn = (actor, traitId, moment, { data = {}, context = {}, mode = "triggered", level = 0 } = {}) => {
      const script = getTrait(traitId).script.replace(/\$choice\d?/g, "divine-roar");
      const { program } = compileEffects(script, actor.system);
      const scope = { data: { ...actor.system, parent: actor, ...data }, errors: [], context, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: traitId, sourceName: traitId, level, stacks: 1, armed: true, available: true }],
        moment, scope, { mode });
      return { added: key => Number(slots[key]?.add) || 0, queue: scope.queue.map(call => [call.verb, call.args]), errors: scope.errors };
    };
    const reach = "ultra-instinct-sign-reaching-a-deeper-instinct";
    const secret = "ultra-instinct-sign-secret-of-the-self-centered";
    const completion = "ultra-instinct-complete-completion-of-ultra-instinct";
    const understood = uiActor({ mastery: 1 });
    const weak = uiActor({ data: { ki: { value: 1 } } });
    check("Reaching a Deeper Instinct (1): a stack as the Round ends, two with Understanding of Ultra Instinct, none while Weakening is suffered",
      [runOn(healthy, reach, "end-of-round").added("instinct.stacks"), runOn(understood, reach, "end-of-round").added("instinct.stacks"),
       runOn(weak, reach, "end-of-round").added("instinct.stacks")], [1, 2, 0]);
    check("Secret of the Self-Centered (10): 2 Counter Actions as you transform and as your turn begins; Understanding (4): Life to its Threshold's top "
      + "on a Steadfast passed",
      [runOn(healthy, secret, "transform").added("actions.counterGained"), runOn(healthy, secret, "start-of-turn").added("actions.counterGained"),
       runOn(understood, "ultra-instinct-sign-understanding-of-ultra-instinct", "steadfast-passed").queue], [2, 2, [["lifeToThresholdTop", []]]]);
    const lifeMax = Number(healthy.system.life.max) || 1;
    const atLife = pct => uiActor({ data: { life: { value: Math.floor(lifeMax * pct / 100) } } });
    const keyed = [45, 20].map(atLife);
    check("Secret of the Self-Centered (7): Bruised 2(T), Injured 1(T) (Critical nothing, above); (8) Legend Realized by the whole Surgency",
      [keyed.map(actor => [actor.system.threshold?.key, from(actor.system.effects.slots, "strike", "Secret of the Self-Centered")]),
       from(H, "legend.extra", "Secret of the Self-Centered") === Number(healthy.system.surgency)],
      [[["bruised", 2 * t], ["injured", t]], true]);
    const outside = uiActor({ signOn: false, data: { states: { instinctual: 2 } } });
    check("Instinctual: the least Natural Result higher only in Autonomous Ultra Instinct; at its second level, once an Encounter, into Complete "
      + "lent, its Stress Test passed",
      [from(outside.system.effects.slots, "strikeDodge.minimumNatural", "Instinctual"), runOn(healthy, "instinctual", "start-of-turn", { level: 2 }).queue,
       runOn(healthy, "instinctual", "start-of-turn", { level: 1 }).queue],
      [0, [["transformationOutOfSequence", ["ultra-instinct-complete lend autoStress"]]], []]);
    const plainC = uiActor({ completeOn: true });
    const fullC = uiActor({ completeOn: true, completeMastery: 2 });
    check("Completion of Ultra Instinct (1): Raging, out of Complete into Stress Exhaustion till next turn - not otherwise; (2) the loss on leaving "
      + "it (4) unless Surpassing the Gods is had",
      [runOn(plainC, completion, "start-of-turn", { mode: "automatic", data: { states: { raging: 1 } } }).queue,
       runOn(plainC, completion, "start-of-turn", { mode: "automatic", data: { states: { superior: 1 } } }).queue,
       runOn(plainC, completion, "transform", { mode: "automatic" }).queue, runOn(fullC, completion, "transform", { mode: "automatic" }).queue],
      [[["leaveTransformation", ["ultra-instinct-complete"]], ["gain", ["stress-exhaustion"]], ["expires", ["stress-exhaustion", "next-turn"]]], [],
       [["lossOnLeave", ["ultra-instinct-complete", 4]]], []]);
    const into = (actor, n) => runOn(actor, completion, "transform", { data: { resources: n ? { instinct: { stacks: n } } : {} } }).added("instinct.stacks");
    check("Completion (9) into Complete: up to 2 stacks of Instinct (4 with Surpassing the Gods), none while Weakening is suffered; (10) Angelic "
      + "Trumpets till the start of your next turn",
      [into(plainC, 0), into(plainC, 1), into(plainC, 3), into(fullC, 0), into(fullC, 1), into(fullC, 5),
       into(uiActor({ completeOn: true, data: { ki: { value: 1 } } }), 0),
       runOn(fullC, completion, "start-of-turn", { data: { resources: { instinct: { stacks: 6 } } } }).queue],
      [2, 1, 0, 4, 3, 0, 0, [["expires", ["angelictrumpets", "start-of-next-turn"]]]]);
    const offense = actor => actor.system.diminishing.offense.penalty;
    check("Completion (7): Diminishing Offense nothing after 5 attacks - Sign's alone pays it",
      [offense(uiActor({ completeOn: true, completeMastery: 2, data: { attacksThisRound: 5 } })) === 0,
       offense(uiActor({ data: { attacksThisRound: 5 } })) !== 0], [true, true]);
    // Complete always has Perfect Ki Control: the question asked of a character with none in use (no Transformation held) shows it is read.
    const { applyPassives } = await import(modUrl("effects/interpreter.mjs"));
    const angels = parent => {
      const { program } = compileEffects(getTrait("ultra-instinct-complete-reaching-the-angels").script, fullC.system);
      const { slots } = applyPassives([{ program, priority: 4, sourceId: "rta", sourceName: "Reaching the Angels", level: 0, stacks: 1 }], "core",
        { data: { ...fullC.system, parent }, errors: [], context: {} });
      return Number(slots["attack.kiCost"]?.add) || 0;
    };
    check("Reaching the Angels (3): Attacking Maneuvers 1(T) cheaper with Perfect Ki Control in use only (Complete Fully Mastered: in use)",
      [from(fullC.system.effects.slots, "attack.kiCost", "Reaching the Angels"), angels(fullC), angels({ items: [], system: fullC.system })], [-t, -t, 0]);
    // My Ultra Instinct (1)'s Basic Attack dodge where Instinctual Combat is had: the same condition as Instinctual Combat (2)'s, so its guard
    // changes nothing seen (an equivalent mutation) - its Strike and Wound guard is checked above.
  }

  // True Ultra Instinct (dbu-rpg.com/true-ultra-instinct/, the user's link, 2026-12-19): Unique to Sign, there once Sign is Fully Mastered.
  const trueFile = T.transformationFile("true-ultra-instinct");
  const trueItem = transformation("true-ultra-instinct");
  const signFull = transformation("ultra-instinct-sign", { active: true, mastery: 2 });
  check("True Ultra Instinct: a Legendary Evolved Stage, Pinnacle, its one Trait; on Sign Fully Mastered (The Truth of Ultra Instinct (2) had), "
    + "said elsewhere",
    [T.kindOf(trueFile), trueFile.subtype, T.parseAspects(trueFile.aspects).map(aspect => aspect.id), T.traitFilesOf(trueFile).map(t => [t.name, t.slot]),
     T.evolvedUnmet(trueItem, [signFull, trueItem]), T.evolvedUnmet(trueItem, [signItem, trueItem]),
     T.evolvedUnmet(trueItem, [transformation("ultra-instinct-complete", { active: true, mastery: 2 }), trueItem]).includes("Unique to Ultra Instinct “Sign”")],
    ["evolved", "legendary", ["pinnacle", "peaked"], [["My Ultra Instinct", "trait"]], "",
     "no Evolved Stage on Ultra Instinct “Sign”; Ultra Instinct “Sign” is not Fully Mastered", true]);
  // Understanding of Ultra Instinct (3), "an Evolved Stage that does not have the Pinnacle Aspect": Perfected Constraint; Full Power, whose Pinnacle
  // LV2 may be left unapplied; not one of LV1. Full Power beneath True Ultra Instinct, both kept.
  {
    const under = id => T.evolvedUnmet(transformation(id), [signFull, transformation(id)]);
    const full = transformation("full-power-evolved", { active: true }), top = transformation("true-ultra-instinct");
    // Every value 0 at the least: 12 less 2 x 7 is 0, not 2 off Sign's 35, True's 2 and Full Power's 2.
    check("Autonomous Ultra Instinct's Requirement beside Full Power on Sign: 0, never under it", T.stressRequirementInUse({ system: {}, items: [signFull, full,
      transformation("true-ultra-instinct", { active: true }), transformation("autonomous-ultra-instinct", { active: true })] }).requirement, 39);
    check("on Sign Mastered: Perfected Constraint and Full Power; True Ultra Instinct on top of Full Power", [
      under("perfected-constraint"), under("full-power-evolved"), T.evolvedTogether(top, full),
      (T.inUseChanges([signFull, full, top], top, true) ?? []).filter(c => c["system.active"] === false).length], ["", "", true, 0]);
  }
  const trueOn = uiActor({ trueOn: true, data: { attacksThisRound: 5 } });
  const TU = trueOn.system.effects.slots;
  const plain = uiActor({ data: { attacksThisRound: 5 } });
  check("My Ultra Instinct: Instinctual Combat's where it is not had (none where Complete gives it), 2 stacks of Instinct more, Diminishing Offense nothing",
    [from(TU, "strike", "My Ultra Instinct"), from(TU, "wound", "My Ultra Instinct"), add(TU, "instinct.max"), trueOn.system.diminishing.offense.penalty,
     plain.system.diminishing.offense.penalty !== 0,
     from(uiActor({ trueOn: true, completeHeld: true }).system.effects.slots, "strike", "My Ultra Instinct"),
     (trueOn.system.effects.errors ?? []).filter(each => /instinct|mindful/i.test(String(each)))],
    [t, t, 2, 0, true, 0, []]);
  const off = changes => (changes ?? []).filter(c => c["system.active"] === false).map(c => c._id).sort();
  const sOn = transformation("ultra-instinct-sign", { active: true, mastery: 2 });
  const tOn = transformation("true-ultra-instinct", { active: true });
  const auiOn = transformation("autonomous-ultra-instinct", { active: true });
  const kOn = transformation("kaioken", { active: true });
  const fist = transformation("drunken-fist");
  check("My Ultra Instinct (2): one Enhancement more beside Autonomous Ultra Instinct (itself Beyond), never a third; without it, one",
    [off(T.inUseChanges([sOn, tOn, auiOn], fist, true)), off(T.inUseChanges([sOn, tOn, auiOn, kOn], fist, true)),
     off(T.inUseChanges([sOn, tOn, kOn], transformation("autonomous-ultra-instinct"), true)), off(T.inUseChanges([sOn, auiOn], fist, true)),
     T.extraEnhancementsOf([tOn]), T.transformationFile("true-ultra-instinct").leavesEnhancements],
    [[], [kOn.id], [], [auiOn.id], { count: 1, except: ["beyond"] }, true]);
  // Entered together with Sign, an Enhancement in use (the owner's, 2027-01-01): it stays beside Autonomous Ultra Instinct; into Sign alone it leaves, as what goes only
  // beside the Form left does.
  {
    const fresh = () => [transformation("god-like-state", { active: true }), transformation("kaioken", { active: true }), transformation("ultra-instinct-sign", { mastery: 2 }),
      transformation("true-ultra-instinct"), transformation("autonomous-ultra-instinct")];
    const enter = async withTrue => { const items = fresh(); items.get = id => items.find(each => each.id === id) ?? null; items.has = id => Boolean(items.get(id));
      const actor = { uuid: "Actor.link", name: "S", items, system: { tierOfPower: 7, timed: [], states: {} }, flags: {}, getFlag: () => undefined, update: async () => {},
        updateEmbeddedDocuments: async (type, list) => { for (const one of list) if ("system.active" in one) items.get(one._id).system.active = one["system.active"]; } };
      const [, , sign, stage] = items, left = T.stressRequirementFor(actor, sign, { stages: withTrue ? [stage] : [] }).leaving.map(id => items.get(id).system.transformationId);
      await T.enterTransformation(actor, sign, { stageIds: withTrue ? [stage.id] : [] });
      return [left.includes("kaioken"), items.filter(each => each.system.active).map(each => each.system.transformationId).sort()]; };
    check("into Sign and True Ultra Instinct together, Kaioken stays; into Sign alone, it is left for the Linked one", [await enter(true), await enter(false)],
      [[false, ["autonomous-ultra-instinct", "kaioken", "ultra-instinct-sign"]], [true, ["autonomous-ultra-instinct", "ultra-instinct-sign"]]]);
  }
  // From True Ultra Instinct into Complete (the owner's, 2026-12-19): True left with Sign - Unique to it - and with it every Enhancement but
  // Autonomous Ultra Instinct, which Complete's Linked enters again. A Generic Evolved Stage still goes on to the new Form.
  const completeIn = transformation("ultra-instinct-complete");
  const sorted = list => [...list].sort();
  check("into Complete from True Ultra Instinct: Sign and True left, the extra Enhancement too, Autonomous Ultra Instinct entered again; "
    + "reverted, every Enhancement; a Unique Stage fits its Form only",
    [off(T.inUseChanges([sOn, tOn, auiOn, kOn], completeIn, true)), T.enhancementsLeftWith([sOn, tOn, auiOn, kOn], [sOn.id, tOn.id], completeIn),
     sorted(T.enhancementsLeftWith([sOn, tOn, auiOn, kOn], [tOn.id])), T.enhancementsLeftWith([sOn, tOn, auiOn, kOn], [sOn.id], completeIn),
     [T.uniqueFits(trueFile, sign), T.uniqueFits(trueFile, complete), T.uniqueFits(T.transformationFile("full-power-evolved"), complete),
      // "only on the Form listed in brackets, and its Variants": a Variant of it fits too.
      T.uniqueFits(T.transformationFile("full-force-super-saiyan-2"), { id: "a-variant", name: "A Variant", variantOf: "super-saiyan-2" }),
      T.uniqueFits(T.transformationFile("full-force-super-saiyan-2"), T.transformationFile("super-saiyan-3"))]],
    [sorted([sOn.id, tOn.id]), [kOn.id], sorted([auiOn.id, kOn.id]), [], [true, false, true, true, false]]);
  check("back down to Sign (a lower Stage, the Transformation Maneuver - the owner's): True left, Kaioken with it, Sign and Autonomous Ultra "
    + "Instinct stay; a Form in use with no Stage on it re-entered (its Higher Scales) leaves nothing",
    [off(T.inUseChanges([sOn, tOn, auiOn, kOn], sOn, true)), T.enhancementsLeftWith([sOn, tOn, auiOn, kOn], [tOn.id], sOn),
     off(T.inUseChanges([sOn, auiOn], sOn, true))], [[tOn.id], [kOn.id], []]);

  // The owner's, 2026-12-19: no Exhausting into a higher Stage of the Line; Reaching a Deeper Instinct (6) enters a named level, none raised
  // past it; Diving into Instinct (4) for a Clash an Ally opened too.
  check("a higher Stage of its Line: Complete over Sign, Super Saiyan 2 over 1 - not back down, not another Line",
    [T.higherStageOf(transformation("ultra-instinct-complete"), sOn, []), T.higherStageOf(transformation("super-saiyan-2"), transformation("super-saiyan-1"), []),
     T.higherStageOf(sOn, transformation("ultra-instinct-complete"), []), T.higherStageOf(transformation("super-saiyan-2"), sOn, [])],
    [true, true, false, false]);
  {
    const { raiseState } = await import(modUrl("conditions.mjs"));
    const stateActor = level => {
      const actor = { name: "Goku", uuid: "Actor.lv", items: [], system: { states: level ? { instinctual: level } : {} }, flags: {},
        getFlag: (scope, key) => actor.flags[key] };
      actor.update = async changes => {
        if (changes["system.states"]) actor.system.states = { ...changes["system.states"] };
        const sums = Object.entries(changes).find(([key]) => key.startsWith("flags.dbu-ttrpg.stateSums."));
        if (sums) actor.flags.stateSums = { ...(actor.flags.stateSums ?? {}), [sums[0].split(".").pop()]: sums[1] };
      };
      return actor;
    };
    const at = async (level, wanted, upTo) => {
      const actor = stateActor(level);
      const added = await raiseState(actor, "instinctual", wanted, { upTo });
      return [added, Number(actor.system.states.instinctual) || 0];
    };
    check("entering a named level (enterStateLevel): up to it where lower, nothing at it; entering again (enterState) a level higher",
      [await at(1, 1, true), await at(1, 2, true), await at(0, 1, true), await at(2, 1, true), await at(1, 1, false)],
      [[0, 1], [1, 2], [1, 1], [0, 2], [1, 2]]);
  }

  // Today's verbs run (review by mutation, 2026-12-19): lossOnLeave, leaveTransformation, lifeToThresholdTop, Instinctual's immunity, lendInto.
  {
    const MRT = await import(modUrl("effects/moments-runtime.mjs"));
    const { setCondition } = await import(modUrl("conditions.mjs"));
    const { default: CharacterModel } = await import(modUrl("data/actor-character.mjs"));
    const flagged = flags => {
      const actor = { name: "Goku", flags: { ...flags }, getFlag: (scope, key) => actor.flags[key] };
      actor.setFlag = async (scope, key, value) => { actor.flags[key] = value; };
      return actor;
    };
    const owing = flagged({ lossOnLeave: [{ id: "ultra-instinct-complete", part: 2 }, { id: "x", part: 3 }] });
    await MRT.runVerbNamed(owing, "lossOnLeave", ["ultra-instinct-complete", 4]);
    const other = transformation("super-saiyan-1", { active: true });
    const holder = { name: "Goku", items: [other], system: { states: {} } };
    other.parent = holder;
    check("lossOnLeave: owed once, its 1/N kept; leaveTransformation: nothing where the one named is not in use (another is)",
      [owing.flags.lossOnLeave, await MRT.runVerbNamed(holder, "leaveTransformation", ["ultra-instinct-complete"]) === MRT.UNSPENT],
      [[{ id: "x", part: 3 }, { id: "ultra-instinct-complete", part: 4 }], true]);
    // The highest Life of a Threshold, found by reading every value (thresholdKey) - not by its formula.
    const top = (key, max) => { for (let v = max; v >= 0; v--) if (CharacterModel.thresholdKey(v, max) === key) return v; return null; };
    const lowest = (key, max) => { for (let v = 0; v <= max; v++) if (CharacterModel.thresholdKey(v, max) === key) return v; return null; };
    const lifted = async (value, max, context = {}) => {
      const actor = { name: "Goku", system: { life: { value, max }, typicalMinion: false } };
      actor.update = async changes => { actor.system.life.value = changes["system.life.value"]; };
      const result = await MRT.runVerbNamed(actor, "lifeToThresholdTop", [], context);
      return (result === MRT.UNSPENT) ? "unspent" : actor.system.life.value;
    };
    check("lifeToThresholdTop: up to the top of its own Threshold (any Maximum); the Moment's Threshold where it names one; never lowered; "
      + "Healthy has none above",
      [await lifted(lowest("bruised", 100), 100), await lifted(lowest("bruised", 101), 101), await lifted(lowest("injured", 37), 37),
       await lifted(1, 100, { threshold: "injured" }), await lifted(100, 100, { threshold: "bruised" }), await lifted(90, 100)],
      [top("bruised", 100), top("bruised", 101), top("injured", 37), top("injured", 100), 100, "unspent"]);
    // The loop stepping down to the Threshold's own value never runs for a Character (the line's floor is always in it, or below it at a
    // Maximum too small to hold it): kept for safety, an equivalent mutation.
    const immune = slots => ({ name: "Goku", isOwner: true, uuid: "Actor.im", system: { conditions: {}, effects: { slots } },
      update: async () => {} });
    const gained = async (slots, key) => (await setCondition(immune(slots), key, 1).catch(() => "after")) !== false;
    check("Instinctual 2's immunity: no Combat Condition gained but those allowed by name (Pinned); none without it",
      [await gained({ "conditions.immune": true }, "impaired"), await gained({ "conditions.immune": true, "condition.pinned": true }, "pinned"),
       await gained({}, "impaired")], [false, true, true]);
    const made = [];
    const lender = items => {
      const actor = { name: "Goku", items, flags: {}, system: {} };
      actor.createEmbeddedDocuments = async (type, data) => { made.push(data[0]?.system?.transformationId); return [null]; };
      return actor;
    };
    check("lendInto: nothing lent without `lend`, nor one already had (not even made); one not had, made",
      [await T.lendInto(lender([]), "ultra-instinct-complete"), await T.lendInto(lender([transformation("ultra-instinct-complete")]), "ultra-instinct-complete lend autoStress"),
       made.length, (await T.lendInto(lender([]), "ultra-instinct-complete lend autoStress"), made)],
      [null, null, 0, ["ultra-instinct-complete"]]);
    const RTS = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
    check("wired: a lent Transformation taken back where none may be entered and where it was not entered; the counts and levels the verbs pass on",
      [RTS.includes("if (!T.intoOpen(actor, into)) {\n        if (lent) await T.removeTransformation(actor, lent.id);\n        return UNSPENT;"),
       RTS.includes("if (lent && actor.items.has(lent.id) && !actor.items.get(lent.id)?.system?.active) await T.removeTransformation(actor, lent.id);"),
       RTS.includes('case "spendBattleBorn": return (await import("../chat.mjs")).spendBattleBorn(actor, String(args[0] ?? ""), Number(args[1]) || 1);'),
       RTS.includes('case "regainLifeOrKi": return (await import("../chat.mjs")).regainLifeOrKi(actor, Number(args[0]) || 1);'),
       RTS.includes('return enterState(actor, args[0], args[1], args[2], "", { upTo: true });'),
       (await import(modUrl("transformations.mjs"))).lendInto.toString().includes('await item.update({ "flags.dbu-ttrpg.whileIn": item.id, "flags.dbu-ttrpg.lent": true });')],
      [true, true, true, true, true, true]);
  }
  const reaching = getTrait("ultra-instinct-sign-reaching-a-deeper-instinct").script;
  check("Reaching a Deeper Instinct (6) names its levels; Diving into Instinct (4) writes the Clash any other opened",
    [reaching.includes("enterStateLevel(instinctual, 1, start-of-next-turn);"), reaching.includes("enterStateLevel(instinctual, 2, start-of-next-turn);"),
     reaching.includes("enterState(instinctual"), getTrait("instinctual").script.includes("clash.otherOpenedMightOrSave += L(bT);")],
    [true, true, false, true]);

  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const MA = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  const CO = fs.readFileSync(path.join(ROOT, "module", "conditions.mjs"), "utf8");
  const RT = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  const TR = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
  check("wired: the Basic Attack dodged and the Absolute's miss ignored on the card, God Maneuvers' cost, Physical reach, Combat Conditions, "
    + "the loss on leaving, the lent Transformation, its Stress Test passed",
    [CH.includes('autoDodge: (hit && !automatic && autoDodgeOpen(target, attacker, attack)) ? "offered" : null,'),
     CH.includes('absoluteIgnore: (!hit && attack.absolute && absoluteIgnoreOpen(target, attacker)) ? "offered" : null,'),
     CH.includes('|| (own?.autoDodge === "done")'),
     MA.includes('if (actor && maneuver.godManeuver && !getTrait(maneuver.id)?.ownTransformationOnly && (Number(slots?.["godManeuvers.kiCost"]?.add) || 0)) {'),
     MA.includes('if ((actor?.system?.effects?.slots?.["physical.anyRange"] === true) && !(area ?? technique?.area ?? PROFILES[profile]?.area)) return null;'),
     CO.includes('if ((wanted > current) && (actor.system.effects?.slots?.["conditions.immune"] === true) && combatConditionKey(key)'),
     TR.includes('const loss = losses.find(entry => entry.id === item.system?.transformationId);'),
     RT.includes("const lent = await T.lendInto(actor, into);"),
     CH.includes("|| Boolean(item && maneuver.into && T.intoTerms(maneuver.into).autoStress && T.intoMatches(actor, item, maneuver.into));"),
     TR.includes("if ([...going, ...withThem].some(each => fileOf(each)?.leavesEnhancements)) {"),
     TR.includes("const ids = enhancementsLeftWith(actor.items, [item.id], into);"),
     TR.includes("for (const id of enhancementsLeftWith(items, [...leaving], item)) leaving.add(id);"),
     TR.includes('if (level("exhausting") && !higher && !higherStageOf(into, item, items)) {'),
     CH.includes("...defendingClashBonus(actor, clash, uuid), ...otherOpenedClashBonus(actor, clash, uuid),"),
     TR.includes('{ "system.ki.value": lower(ki, Math.floor((Number(actor.system.ki?.max) || 0) / part), 0) });') && TR.includes('setOwnLife(actor, lower(life, ownLifeLoss(actor,'),
     // The offers on the Declare Defense card, and Blue Flame of Power (4)'s half kept off an attack reflected back.
     CH.includes('if (branch.absoluteIgnore === "offered") {'), CH.includes('if (branch.autoDodge === "offered") {'),
     CH.includes('...((halfDivineWager && !reflecting) ? { halfDivineWager: true } : {}),')],
    Array(18).fill(true));
}

// --- Results of Training (dbu-rpg.com/results-of-training/, the owner's link, 2026-12-22) ----------------------------------------------
{
  const file = T.transformationFile("results-of-training");
  const actorWith = (stacks, picks = {}, powerLevel = 12, id = "results-of-training", trainer = "steady-progress") => {
    const item = transformation(id, { stacks });
    item.system.choices = Object.entries(picks).map(([key, value]) => ({ key: `choice:${key}`, value }));
    const trait = traitItem(item, `${id}-${trainer}`);
    const actor = new ActorStub({}, { strict: false });
    actor.items = [item, trait];
    for (const each of actor.items) each.parent = actor;
    actor.uuid = "Actor.rot";
    actor.system = new DBUCharacterData({ powerLevel, progression: progressionTo(powerLevel), life: { value: 99999 }, ki: { value: 99999 } }, { parent: actor, strict: false });
    for (let pass = 0; pass < 2; pass++) { actor.system.prepareBaseData?.(); actor.system.prepareDerivedData(); }
    return { actor, item, trait };
  };
  check("Results of Training: a Lesser Awakening, Body, 7 Stacks", [T.kindOf(file), file.subtype, file.origin, T.maxStacksOf(file), T.traitFilesOf(file).map(trait => trait.name)],
    ["awakening", "lesser", "body", 7, ["Steady Progress"]]);
  const none = actorWith(0).actor.system;
  const three = actorWith(3, { stackBonus1: "AG", stackBonus2: "TE", stackBonus3: "AG", stackRoll1: "strike", stackRoll2: "wound", stackRoll3: "strike", stackRoll4: "strike" });
  const now = three.actor.system, tier = Math.max(1, Number(now.tierOfPower) || 1);
  const by = key => (now.effects.slots[key]?.parts ?? []).filter(part => part.source === "Steady Progress").reduce((sum, part) => sum + (Number(part.value) || 0), 0);
  check("3 Stacks: FO and MA 1 a Stack, Agility 2 and Tenacity 1 as chosen; Strike twice and Wound once 1(T) - a fourth Stack's choice, not had, unread; Life 1/2 of Z rounded up a Level",
    [["agility", "force", "tenacity", "scholarship", "insight", "magic", "personality"].map(key => now.attributes[key].mod - none.attributes[key].mod), by("strike"), by("dodge"), by("wound"),
     by("life.perLevel"), (now.effects.errors ?? []).filter(each => /steady|count/i.test(String(each)))],
    [[2, 3, 1, 0, 0, 3, 0], 2 * tier, 0, tier, 2, []]);
  check("Life of Z at each Stack: 1, 1, 2, 2, 3, 3, 4 a Power Level", [1, 2, 3, 4, 5, 6, 7].map(stacks => actorWith(stacks).actor.system.effects.slots["life.perLevel"]?.add), [1, 1, 2, 2, 3, 3, 4]);
  // Results of Intense Training (dbu-rpg.com/results-of-intense-training/, the owner's link, 2026-12-22).
  {
    const intense = T.transformationFile("results-of-intense-training");
    const at = stacks => actorWith(stacks, {}, 12, "results-of-intense-training", "sudden-leap-in-strength");
    const two = at(2).actor, plain = at(0).actor.system;
    const from = key => (two.system.effects.slots[key]?.parts ?? []).filter(part => part.source === "Sudden Leap in Strength").reduce((sum, part) => sum + (Number(part.value) || 0), 0);
    check("Results of Intense Training: Greater, Body, 4 Stacks; at 2, AG/FO/TE/IN/MA 2, each Combat Roll 2(T), Life 2 a Power Level; toward the Limit whatever the rule",
      [T.kindOf(intense), intense.subtype, intense.origin, T.maxStacksOf(intense), T.traitFilesOf(intense).map(trait => trait.name),
       ["agility", "force", "tenacity", "scholarship", "insight", "magic", "personality"].map(key => two.system.attributes[key].mod - plain.attributes[key].mod),
       ["strike", "dodge", "wound"].map(from), from("life.perLevel"), T.awakeningCount(two).greater, Boolean(intense.outsideLimitRule)],
      ["awakening", "greater", "body", 4, ["Sudden Leap in Strength"], [2, 2, 2, 0, 2, 2, 0], Array(3).fill(2 * Math.max(1, Number(two.system.tierOfPower) || 1)), 2, 2, false]);
  }
  const rows = T.rowChoicesOf(three.item);
  check("on Steady Progress's Options: two choices a Stack; the Combat Roll of the Stack beside it said, still there to pick; what is left to choose counted",
    [T.choicesOwnerOf(three.trait)?.id === three.item.id, rows.map(row => row.key), rows.find(row => row.key === "stackRoll2").options.map(option => option.label),
     T.rowChoicesOf(actorWith(2, { stackBonus1: "AG" }).item).filter(row => !row.chosen).length],
    [true, ["stackBonus1", "stackRoll1", "stackBonus2", "stackRoll2", "stackBonus3", "stackRoll3"],
     ["Strike - Stack 1's, not twice in a row", "Dodge", "Wound"], 3]);
  // Limit-Breaking Training: out of the Limit while it is in play, 1(bT) at most through it - said.
  const settings = globalThis.game.settings;
  const rule = on => { globalThis.game.settings = { get: (scope, key) => ((key === "optionalRules") ? { limitBreakingTraining: on } : settings?.get?.(scope, key)) }; };
  rule(false);
  const usual = [T.awakeningCount(three.actor).lesser, T.outsideLimitMost(file, three.actor)];
  rule(true);
  const outside = [T.awakeningCount(three.actor).lesser, T.outsideLimitMost(file, three.actor)];
  globalThis.game.settings = settings;
  check("Limit-Breaking Training: its Stacks count toward the Limit, or none while the rule is in play - 1(bT) of them at most", [usual, outside],
    [[3, 0], [0, Number(now.baseTierOfPower)]]);
  // (2): a Character Perk each Stack gained, at the Power Level of then - by its Stack; gone with it, the others and everybody else's kept.
  {
    const TR = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
    const at = TR.indexOf("async function stackPerks(");
    const said = [];
    const stackPerks = new Function("foundry", "ui", "DBU", `${TR.slice(at, TR.indexOf("\n}\n", at) + 2).replace('const { default: DBUCharacterData } = await import("./data/actor-character.mjs");', "const DBUCharacterData = DBU;")}\nreturn stackPerks;`)(
      { utils: { deepClone: structuredClone } }, { notifications: { info: text => said.push(text) } }, DBUCharacterData);
    const holder = { _source: { system: { characterPerks: [{ source: "A tournament", lvl: 3, choice: "Skill Improvement" }] } }, system: { powerLevel: 9 },
      async update(changes) { this._source.system.characterPerks = changes["system.characterPerks"]; } };
    const list = () => holder._source.system.characterPerks.map(perk => [perk.source, perk.lvl, perk.choice]);
    await stackPerks(holder, file, 0, 2);
    const two = list();
    holder.system.powerLevel = 10;
    holder._source.system.characterPerks[1].choice = "Talent Addition";
    await stackPerks(holder, file, 2, 3);
    const more = list();
    await stackPerks(holder, file, 3, 1);
    check("a Character Perk a Stack", [two, more, list(), said, (await stackPerks(holder, { name: "Zenkai" }, 0, 3), list().length)],
      [[["A tournament", 3, "Skill Improvement"], ["Results of Training (Stack 1)", 9, ""], ["Results of Training (Stack 2)", 9, ""]],
       [["A tournament", 3, "Skill Improvement"], ["Results of Training (Stack 1)", 9, "Talent Addition"], ["Results of Training (Stack 2)", 9, ""], ["Results of Training (Stack 3)", 10, ""]],
       [["A tournament", 3, "Skill Improvement"], ["Results of Training (Stack 1)", 9, "Talent Addition"]],
       ["Results of Training: 2 Character Perks to choose on the Progression tab.", "Results of Training: a Character Perk to choose on the Progression tab."], 2]);
    // Results of Intense Training's 2 a Stack: the two of a Stack together, gained and lost.
    const pair = { _source: { system: { characterPerks: [] } }, system: { powerLevel: 5 }, update: holder.update };
    const pairs = () => pair._source.system.characterPerks.map(perk => perk.source.replace("Results of Intense Training ", ""));
    await stackPerks(pair, T.transformationFile("results-of-intense-training"), 0, 2);
    const four = pairs();
    await stackPerks(pair, T.transformationFile("results-of-intense-training"), 2, 1);
    check("two a Stack", [four, pairs(), said.at(-1)], [["(Stack 1)", "(Stack 1)", "(Stack 2)", "(Stack 2)"], ["(Stack 1)", "(Stack 1)"],
      "Results of Intense Training: 4 Character Perks to choose on the Progression tab."]);
    check("as it is added, as its Stacks change, as it is taken away", [TR.includes("await stackPerks(actor, file, 0, stacksOf(item, file));"),
      TR.includes("await stackPerks(item.parent, fileOf(item), Number(options?.dbuStacksBefore) || 0, stacksOf(item));"),
      TR.includes("if (leaving) await stackPerks(actor, fileOf(leaving), stacksOf(leaving), 0);")], [true, true, true]);
  }
}

// --- Divine Saiyan: Super Saiyan God and Super Saiyan Blue (dbu-rpg.com/divine-saiyan/, the user's link, 2026-12-19) -------------------

{
  const god = T.transformationFile("super-saiyan-god");
  const blue = T.transformationFile("super-saiyan-blue");
  check("Divine Saiyan: a Legendary Line of two Stages, their Traits in order; Radiant God a Special State; Divine Battle Born, Song of Hope's",
    [T.formTypeOf(god), T.lineOf(god), T.stageOf(god), T.formTypeOf(blue), T.lineOf(blue), T.stageOf(blue),
     T.traitFilesOf(god).map(t => [t.name, t.slot, t.mastery ?? 0]), T.traitFilesOf(blue).map(t => [t.name, t.slot, t.mastery ?? 0]),
     getTrait("radiant-god")?.specialState, getTrait("super-saiyan-god-song-of-hope").resource,
     getTrait("super-saiyan-blue-blue-flame-of-power").replaces],
    ["legendary", "divine-saiyan", 1, "legendary", "divine-saiyan", 2,
     [["Battle of Gods", "trait", 0], ["Red Flame of Life", "trait", 0], ["Ignited Crimson Flame", "mastery", 1], ["Song of Hope", "legendary", 0]],
     [["Blue Saiyan", "trait", 0], ["Blue Flame of Power", "trait", 0], ["Tamed Blue Flame", "mastery", 1],
      ["Fully Perfected Super Saiyan Blue", "mastery", 2], ["Breakthrough the Limit", "legendary", 0]],
     true, ["divinebattleborn", "divinebattlebornextra", "radiantlock"], "Red Flame of Life"]);

  const GOD_TRAITS = ["battle-of-gods", "red-flame-of-life", "ignited-crimson-flame", "song-of-hope"];
  const BLUE_TRAITS = ["blue-saiyan", "blue-flame-of-power", "tamed-blue-flame", "fully-perfected-super-saiyan-blue", "breakthrough-the-limit"];
  const picked = (item, values) => {
    const id = item.flags["dbu-ttrpg"].sourceId;
    item.system.chosen = values.map((value, n) => ({ key: n ? `${id}#${n + 1}` : id, value }));
    return item;
  };
  const dsActor = ({ godOn = true, blueOn = false, godMastery = 0, blueMastery = 0, resources = {}, states = {}, data = {}, extra = [],
    bornForBattle = false, blueOption = "" } = {}) => {
    const g = transformation("super-saiyan-god", { active: godOn && !blueOn, mastery: godMastery });
    const b = transformation("super-saiyan-blue", { active: blueOn, mastery: blueMastery });
    const godItems = GOD_TRAITS.map(id => traitItem(g, `super-saiyan-god-${id}`));
    picked(godItems[2], ["god-strike", "god-bind"]);
    const blueItems = BLUE_TRAITS.map(id => traitItem(b, `super-saiyan-blue-${id}`));
    picked(blueItems[2], ["divine-roar"]);
    picked(blueItems[3], ["divine-pulse"]);
    if (blueOption) blueItems[0].system.chosen = [{ key: "option", value: blueOption, label: blueOption }];
    const born = bornForBattle ? [{ id: `r${++ids}`, name: "Born for Battle", type: "racial", uuid: `Actor.me.Item.r${ids}`,
      flags: { "dbu-ttrpg": { sourceId: "born-for-battle" } }, system: { script: getTrait("born-for-battle").script, chosen: [] } }] : [];
    const items = [g, ...godItems, b, ...blueItems, ...born, ...extra];
    const parent = new ActorStub({}, { strict: false });
    parent.items = items;
    for (const item of items) item.parent = parent;
    parent.uuid = "Actor.ds";
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 },
      resources, states, ...data }, { parent, strict: false });
    parent.system = model;
    for (let pass = 0; pass < 2; pass++) {
      model.prepareBaseData?.();
      model.prepareDerivedData();
    }
    return parent;
  };
  const from = (slots, key, name) => (slots[key]?.parts ?? []).filter(part => String(part.source ?? "").includes(name))
    .reduce((sum, part) => sum + (Number(part.value) || 0), 0);
  const add = (slots, key) => Number(slots[key]?.add) || 0;
  const three = { divinebattleborn: { stacks: 3, max: 3 } };

  const godOnly = dsActor({ resources: three });
  const G = godOnly.system.effects.slots;
  const t = Math.max(1, Number(godOnly.system.tierOfPower) || 1);
  check("Super Saiyan God, 3 Divine Battle Born: Duel Clashes, Soak 1(T); Divine Attack, Breathing, Counter; a Ki Surge may be a Healing one; "
    + "Born for Battle's stack may be Divine; Strike and Dodge 3(T), and its Wound 3(T) with no Battle Born on the Wound",
    [from(G, "clash.duel", "Battle of Gods"), from(G, "soakValue", "Battle of Gods"),
     ["divine-attack", "divine-breathing", "divine-counter", "divine-roar", "divine-flame"].map(id => G[`maneuver.${id}`] === true),
     G["surge.kiAsHealing"], G["battleBorn.divineInstead"], from(G, "strike", "Song of Hope"), from(G, "dodge", "Song of Hope"),
     from(G, "wound", "Song of Hope"), godOnly.system.stacksAlso.battlebornwound],
    [t, t, [true, true, true, false, true], true, true, 3 * t, 3 * t, 3 * t, ["divinebattleborn", "divinebattlebornextra"]]);
  // Divine Flame (dbu-rpg.com/god-ki/, the user's link, 2026-12-19): a God Maneuver, the Power Up for any effects - not its own.
  const MN = await import(modUrl("maneuvers.mjs"));
  if (!MN.allManeuvers().length) await MN.loadManeuvers();
  const flame = MN.allManeuvers().find(m => m.id === "divine-flame");
  check("Divine Flame: a God Maneuver of 1 Action, 2(bT) in Divine Ki, once a Round; the Power Up for any effects (a stack dropped first too - "
    + "the owner's); 2 stacks of Power and Ki back as much as it cost as paid",
    [getTrait("divine-flame").godManeuver, Number(getTrait("divine-flame").actionCost), Number(getTrait("divine-flame").kiCostPerBaseTier),
     getTrait("divine-flame").usageLimit, getTrait("divine-flame").asPowerUp, [flame?.powerUp, flame?.asPowerUp],
     getTrait("divine-flame").script.includes("power.stacks += 2;\nexpires(power, next-turn, 2);\nki.value += paid;")],
    [true, 1, 2, "1/round", true, [true, true], true]);
  const withBorn = dsActor({ resources: { ...three, battlebornwound: { stacks: 1, max: 2 } }, bornForBattle: true });
  check("... with Battle Born on the Wound, Born for Battle counts the Divine ones there - Song of Hope's not twice (the owner's)",
    [from(withBorn.system.effects.slots, "wound", "Born for Battle"), from(withBorn.system.effects.slots, "wound", "Song of Hope")], [4 * t, 0]);
  check("no script error from Divine Saiyan's with no Divine Battle Born",
    (dsActor({ blueOn: true, blueMastery: 2, godMastery: 1 }).system.effects.errors ?? []).filter(each => /divine|battleborn|radiant/i.test(String(each))), []);
  check("Innate State (Radiant God): its State entered by id - multi-word State ids as written (aspectScript's $paramId)",
    T.aspectScript(T.combineAspects({ items: [transformation("super-saiyan-god", { active: true })] }).find(a => a.id === "innate-state"))
      .split("\n").filter(line => line.startsWith("enterState")), ["enterStateWhileIn(radiant-god);"]);

  const blueNow = dsActor({ blueOn: true, blueMastery: 1, resources: { ...three, battlebornstrike: { stacks: 2, max: 2 }, battleborndodge: { stacks: 1, max: 2 } },
    states: { "radiant-god": 1 } });
  const B = blueNow.system.effects.slots;
  check("Super Saiyan Blue, 3 Divine and 3 Battle Born, in Radiant God: Super Saiyan God's Traits inherited but Red Flame of Life (Blue Flame "
    + "of Power in its place); Duel Clashes twice; Energy Charges 2 more; Extra Dice 2 Categories; Damage Reduction 1(T); the Power Up as an "
    + "Instant; Surgency 3(T); Tamed Blue Flame's FO/TE/MA 1(T); its God Maneuver chosen",
    [B["maneuver.divine-breathing"] === true, from(B, "clash.duel", "Battle of Gods"), from(B, "clash.duel", "Blue Flame of Power"),
     add(B, "energyCharges.max"), from(B, "dice.extra.category", "Blue Saiyan") + from(B, "dice.extra.category", "Breakthrough the Limit"),
     from(B, "damageReduction", "Blue Saiyan"), B["maneuver.blue-saiyan-power-up"], B["maneuver.breakthrough-the-limit-charge"],
     from(B, "surgency", "Radiant God"), from(B, "force.mod", "Tamed Blue Flame"), B["maneuver.divine-roar"], B["maneuver.divine-pulse"] === true],
    [false, t, t, 2, 2, t, true, true, 3 * t, t, true, false]);
  const blueWeak = dsActor({ blueOn: true, blueMastery: 1, data: { ki: { value: 1 } }, resources: { ...three }, states: { "radiant-god": 1 } });
  const locked = dsActor({ resources: { ...three, radiantlock: { stacks: 1, max: 1 } } });
  check("Tamed Blue Flame (3) halved while Weakening is suffered (1(T) / 2 each, rounded down); Song of Hope: the Radiant God lock is regain.none, "
    + "not without it",
    [["force.mod", "tenacity.mod", "magic.mod"].map(key => from(blueWeak.system.effects.slots, key, "Tamed Blue Flame")),
     locked.system.effects.slots["regain.none"] === true, G["regain.none"] === true],
    [[Math.floor(t / 2), Math.floor(t / 2), Math.floor(t / 2)], true, false]);
  check("Red Flame of Life's standing in Super Saiyan Blue: set aside, not in",
    T.traitStanding(blueNow.items.find(item => item.flags?.["dbu-ttrpg"]?.sourceId === "super-saiyan-god-red-flame-of-life"), blueNow.items), "aside");
  const superior = dsActor({ godMastery: 1, states: { superior: 1 } });
  const godItem = superior.items.find(item => item.system?.transformationId === "super-saiyan-god");
  check("Ignited Crimson Flame: Fading and Limited lost, Perfect Ki Control gained; its two God Maneuvers; Armored in the Superior State",
    [T.aspectsOf(godItem, superior.items).map(a => a.id).filter(id => ["fading", "limited", "perfect-ki-control", "armored"].includes(id)).sort(),
     ["god-strike", "god-bind"].map(id => superior.system.effects.slots[`maneuver.${id}`] === true),
     T.aspectsOf(dsActor({ godMastery: 1 }).items.find(item => item.system?.transformationId === "super-saiyan-god")).some(a => a.id === "armored")],
    [["armored", "perfect-ki-control"], [true, true], false]);
  // Super Saiyan Blue Evolved (dbu-rpg.com/super-saiyan-blue-evolved/, the owner's link, 2026-12-22): Unique to Super Saiyan Blue.
  {
    const file = T.transformationFile("super-saiyan-blue-evolved");
    check("Super Saiyan Blue Evolved: a Legendary Evolved Stage on Super Saiyan Blue alone, Mastered once; its Traits; its Options",
      [T.kindOf(file), T.formTypeOf(file), file.evolvedType, file.prerequisites, String(file.tier), String(file.stress), T.masteryMax(file),
       T.uniqueFits(file, blue), T.uniqueFits(file, god), T.traitFilesOf(file).map(trait => [trait.name, trait.slot, trait.mastery ?? 0]),
       ["promised-power", "royal-blue"].map(id => getTrait(`evolved-blue-saiyan-${id}`)?.optionOf)],
      ["evolved", "legendary", "Unique (Super Saiyan Blue)", "Fully Mastered Super Saiyan Blue", "6+", "+4", 1, true, false,
       [["Evolved Blue Saiyan", "trait", 0], ["Deeper Blue", "mastery", 1]], Array(2).fill("super-saiyan-blue-evolved-evolved-blue-saiyan")]);
    const evolvedOn = ({ option = "", mastery = 0, stacks = 3 } = {}) => {
      const e = transformation("super-saiyan-blue-evolved", { active: true, mastery });
      const own = ["evolved-blue-saiyan", "deeper-blue"].map(id => traitItem(e, `super-saiyan-blue-evolved-${id}`));
      if (option) own[0].system.chosen = [{ key: "option", value: `evolved-blue-saiyan-${option}`, label: option }];
      const actor = dsActor({ blueOn: true, blueMastery: 2, extra: [e, ...own], resources: stacks ? { divinebattleborn: { stacks, max: 3 } } : {} });
      return { actor, slots: actor.system.effects.slots, item: e, aspects: T.aspectsOf(e, actor.items).map(aspect => aspect.id).sort() };
    };
    const plain = evolvedOn();
    const without = dsActor({ blueOn: true, blueMastery: 2, resources: three });
    const mods = actor => ["agility", "force", "tenacity", "insight", "magic", "scholarship"].map(key => actor.system.attributes[key].mod);
    const tE = Math.max(1, Number(plain.actor.system.tierOfPower) || 1);
    check("on: AG/FO/TE/IN/MA 1(T); the Extra Dice 2 Categories; Wound and Soak 1(T) a stack of Divine Battle Born, none without; Concentrated Blue; Draining",
      [mods(plain.actor).map((mod, n) => mod - mods(without)[n]), from(plain.slots, "dice.extra.category", "Evolved Blue Saiyan"),
       from(plain.slots, "wound", "Evolved Blue Saiyan"), from(plain.slots, "soakValue", "Evolved Blue Saiyan"),
       from(evolvedOn({ stacks: 0 }).slots, "wound", "Evolved Blue Saiyan"), plain.slots["maneuver.concentrated-blue"], plain.aspects,
       (plain.slots.errors ?? plain.actor.system.effects.errors ?? []).filter(each => /blue/i.test(String(each)))],
      [[tE, tE, tE, tE, tE, 0], 2, 3 * tE, 3 * tE, 0, true, ["draining", "pinnacle"], []]);
    const promised = evolvedOn({ option: "promised-power" }), royal = evolvedOn({ option: "royal-blue" });
    check("Promised Power: Bulky and the Muscle Penalty 1(bT) lower - none; Royal Blue: a stack of Power more, Divine Flame's Ki twice; neither the other's",
      [promised.aspects.includes("bulky"), promised.actor.system.superStack.stacks, promised.actor.system.superStack.musclePenalty,
       add(promised.slots, "power.max") - add(plain.slots, "power.max"), royal.aspects.includes("bulky"),
       add(royal.slots, "power.max") - add(plain.slots, "power.max"), royal.slots["mark.divine-flame-double"] === true, plain.slots["mark.divine-flame-double"] === true,
       getTrait("divine-flame").script.includes('if (flagged("mark.divine-flame-double")) {\n    ki.value += paid;\n}')],
      [true, 1, Math.max(0, promised.actor.system.perBaseTier(promised.actor.system.superStack.muscleMultiplier) - promised.actor.system.baseTierOfPower),
       0, false, 1, true, false, true]);
    const mastered = evolvedOn({ mastery: 1 }), fewer = evolvedOn({ mastery: 1, stacks: 2 });
    check("Deeper Blue, Mastered: no Draining, Innate State (Radiant God) - out of it too; Concentrated Blue by the Round; an Energy Charge more at 3 stacks",
      [mastered.aspects, T.aspectsOf(mastered.item, mastered.actor.items).find(aspect => aspect.id === "innate-state")?.params,
       mastered.slots["concentrated-blue.everyRound"], plain.slots["concentrated-blue.everyRound"] === true,
       mastered.slots["mark.concentrated-blue-charge"] === true, fewer.slots["mark.concentrated-blue-charge"] === true],
      [["innate-state", "pinnacle"], ["Radiant God"], true, false, true, false]);
  }
  // Mastery and Stages: Super Saiyan God's Mastery Trait in Super Saiyan Blue once Super Saiyan Blue is Mastered too.
  const armoredIn = actor => T.aspectsOf(actor.items.find(item => item.system?.transformationId === "super-saiyan-blue"), actor.items)
    .some(a => a.id === "armored");
  check("Ignited Crimson Flame (3) in Super Saiyan Blue, Superior: Armored once Super Saiyan Blue is Mastered too (Mastery and Stages)",
    [armoredIn(dsActor({ blueOn: true, godMastery: 1, states: { superior: 1 } })),
     armoredIn(dsActor({ blueOn: true, godMastery: 1, blueMastery: 1, states: { superior: 1 } }))], [false, true]);
  check("Weakening on Super Saiyan Blue below 1/4 Ki (Fully Perfected (1) takes it away)",
    [T.weakened(dsActor({ blueOn: true, data: { ki: { value: 1 } } }).items.find(item => item.system?.transformationId === "super-saiyan-blue")),
     T.weakened(dsActor({ blueOn: true, blueMastery: 2, data: { ki: { value: 1 } } }).items.find(item => item.system?.transformationId === "super-saiyan-blue"))],
    [true, false]);

  // True Super Saiyan God (dbu-rpg.com/true-super-saiyan-god/, the user's link, 2026-12-19): a Variant of Super Saiyan God.
  const trueGodFile = T.transformationFile("true-super-saiyan-god");
  const trueGod = transformation("true-super-saiyan-god", { active: true });
  const trueGodItems = T.traitFilesFor(trueGodFile).map(file => traitItem(trueGod, file.id));
  picked(trueGodItems.find(item => item.flags["dbu-ttrpg"].sourceId === "true-super-saiyan-god-ignited-divine-embers"), ["god-strike", "god-bind"]);
  const trueActor = (() => {
    const items = [trueGod, ...trueGodItems];
    const parent = new ActorStub({}, { strict: false });
    parent.items = items;
    for (const item of items) item.parent = parent;
    parent.uuid = "Actor.tsg";
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 },
      resources: { divinebattleborn: { stacks: 2, max: 3 } } }, { parent, strict: false });
    parent.system = model;
    for (let pass = 0; pass < 2; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
    return parent;
  })();
  const TG = trueActor.system.effects.slots;
  check("True Super Saiyan God: a Variant in the Divine Saiyan Line - Saiyan God for Battle of Gods, its own Mastery Trait; 2 Divine Battle "
    + "Born: Surgency 1(T), Divine Flame and Divine Attack, Song of Hope's Strike inherited; no Fading or Limited; Super Saiyan God's name",
    [trueGodFile.variantOf, T.lineOf(trueGodFile), T.stageOf(trueGodFile), T.traitFilesFor(trueGodFile).map(t => t.name),
     from(TG, "surgency", "Saiyan God"), ["divine-flame", "divine-attack"].map(id => TG[`maneuver.${id}`] === true), from(TG, "strike", "Song of Hope"),
     T.parseAspects(trueGodFile.aspects).some(a => ["fading", "limited"].includes(a.id)), T.inTransformationOf(trueActor, "super-saiyan-god")],
    ["super-saiyan-god", "divine-saiyan", 1, ["Saiyan God", "Red Flame of Life", "Song of Hope", "Ignited Divine Embers"],
     t, [true, true], 2 * t, false, true]);

  // Super Saiyan Blue over True Super Saiyan God (Stage 1 either way): what it inherits, from which.
  const blueOver = ({ god = false, trueGod = true, chosen = "" } = {}) => {
    const b = transformation("super-saiyan-blue", { active: true });
    const g = god ? transformation("super-saiyan-god") : null;
    const tg = trueGod ? transformation("true-super-saiyan-god") : null;
    const items = [b, ...BLUE_TRAITS.map(id => traitItem(b, `super-saiyan-blue-${id}`)),
      ...(g ? [g, ...GOD_TRAITS.map(id => traitItem(g, `super-saiyan-god-${id}`))] : []),
      ...(tg ? [tg, ...T.traitFilesFor(trueGodFile).map(file => traitItem(tg, file.id))] : [])];
    if (chosen) b.system.choices = [{ key: "choice:inherit1", value: (chosen === "true") ? tg.id : g.id }];
    const parent = new ActorStub({}, { strict: false });
    parent.items = items;
    for (const item of items) item.parent = parent;
    parent.uuid = "Actor.bo";
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 },
      resources: { divinebattleborn: { stacks: 3, max: 3 } } }, { parent, strict: false });
    parent.system = model;
    for (let pass = 0; pass < 2; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
    const slots = model.effects.slots;
    return [from(slots, "strike", "Song of Hope"), from(slots, "surgency", "Saiyan God"), from(slots, "soakValue", "Battle of Gods"),
      slots["maneuver.divine-breathing"] === true, from(slots, "clash.duel", "Blue Flame of Power")];
  };
  check("Super Saiyan Blue over True Super Saiyan God: its Traits inherited (Saiyan God's Surgency, Song of Hope's Strike), Red Flame of "
    + "Life replaced by Blue Flame of Power; with Super Saiyan God too, the one chosen inherited - Song of Hope counted once (Double Dip)",
    [blueOver(), blueOver({ god: true, trueGod: false }), blueOver({ god: true }), blueOver({ god: true, chosen: "true" })],
    [[3 * t, t, 0, false, t], [3 * t, 0, t, false, t], [3 * t, 0, t, false, t], [3 * t, t, 0, false, t]]);

  // Born for Battle (1) run at an even Round's start: Divine Battle Born offered with Song of Hope's flag, not without - and its 2nd effect's
  // block still its 3rd (players' settings kept by block place). Ignited Crimson Flame (4): only the spend, the gain inside it.
  {
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
    const runBorn = flag => {
      // An even Round of a started Combat (evenRound asks the game's).
      const hadGame = globalThis.game;
      globalThis.game = { ...(hadGame ?? {}), combat: { started: true, round: 2 } };
      try { return runBornIn(flag); } finally { globalThis.game = hadGame; }
    };
    const runBornIn = flag => {
      const { program } = compileEffects(getTrait("born-for-battle").script, godOnly.system);
      const data = { ...godOnly.system, effects: { ...godOnly.system.effects, slots: flag ? { "battleBorn.divineInstead": true } : {} },
        combatRound: 2 };
      const q = { data, errors: [], context: { round: 2 }, queue: [] };
      collect([{ program, priority: 4, sourceId: "born-for-battle", sourceName: "Born for Battle", level: 0, stacks: 1, armed: true,
        available: true }], "start-of-round", q, { mode: "triggered" });
      return [q.queue.map(call => [call.verb, call.args.length]), program.blocks.map(b => b.moment ?? "")];
    };
    const ignited = (() => {
      const { program } = compileEffects(getTrait("super-saiyan-god-ignited-crimson-flame").script.replaceAll("$choice2", "god-bind").replaceAll("$choice", "god-strike"), godOnly.system);
      const data = { ...godOnly.system, resources: { battlebornstrike: { stacks: 2 } } };
      const q = { data, errors: [], context: {}, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: "ic", sourceName: "Ignited Crimson Flame", level: 0, stacks: 1, armed: true,
        available: true }], "power", q, { mode: "triggered" });
      return [q.queue.map(call => [call.verb, call.args]), Object.keys(slots).filter(key => key.startsWith("divinebattleborn"))];
    })();
    check("Born for Battle (1): 3 Combat Rolls offered, 4 with Song of Hope's flag; its blocks where they stood; Ignited Crimson Flame (4) "
      + "spends two for a Divine Battle Born in one verb, no stack written ahead of it",
      [runBorn(false)[0], runBorn(true)[0], runBorn(false)[1], ignited],
      [[["gainOneOf", 3]], [["gainOneOf", 4]], ["", "start-of-round", "threshold", "heritage", "threshold", "defeated"],
       [[["spendBattleBorn", ["divine-battle-born", 2]]], []]]);
  }

  // Their Triggered effects run: what each writes and queues.
  {
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
    const run = (traitId, moment, { data = {}, context = {}, level = 0 } = {}) => {
      const { program } = compileEffects(getTrait(traitId).script, godOnly.system);
      const scope = { data: { ...godOnly.system, ...data }, errors: [], context, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: traitId, sourceName: traitId, level, stacks: 1, armed: true, available: true }],
        moment, scope, { mode: "triggered" });
      const added = key => Number(slots[key]?.add) || 0;
      return { slots, added, queue: scope.queue.map(call => [call.verb, call.args]), errors: scope.errors };
    };
    const injured = { threshold: { key: "injured", penalty: 2 }, resources: { divinebattleborn: { stacks: 3 } } };
    const doubled = run("radiant-god", "power", { data: injured, level: 1 });
    const healthyPower = run("radiant-god", "power", { data: { resources: { divinebattleborn: { stacks: 3 } } }, level: 1 });
    const bruisedPower = run("radiant-god", "power", { data: { threshold: { key: "bruised", penalty: 1 }, resources: { divinebattleborn: { stacks: 3 } } }, level: 1 });
    const signature = run("radiant-god", "declare-maneuver", { data: { resources: { divinebattleborn: { stacks: 2 } } }, level: 1,
      context: { maneuver: { signature: true, signatureTechnique: false } } });
    const hitNow = run("radiant-god", "being-hit", { data: { resources: { divinebattleborn: { stacks: 2 } } }, level: 1 });
    const blue3 = run("super-saiyan-blue-blue-saiyan", "power", { data: { divineKi: { value: 100, max: 100 } } });
    const blue3poor = run("super-saiyan-blue-blue-saiyan", "power", { data: { divineKi: { value: 1, max: 100 } } });
    const surgency = Number(godOnly.system.surgency) || 0;
    const red5 = run("super-saiyan-god-red-flame-of-life", "healing-surge");
    const song3 = run("super-saiyan-god-song-of-hope", "healing-surge");
    const bT = Math.max(1, Number(godOnly.system.baseTierOfPower) || 1);
    check("Radiant God (4) below Injured with the Power Up: 3 doubled stacks on a clock and the lock - none Healthy; (2) a Signature's Wound "
      + "2(T); (3) Damage Reduction 2(T) while hit; Blue Saiyan (3): 5(bT) Divine Ki for Radiant God - not without it; Red Flame (5), Song of "
      + "Hope (3): half the Surgency in Divine Ki, in Ki",
      [doubled.added("divinebattlebornextra.stacks"), doubled.added("radiantlock.stacks"), doubled.queue, [healthyPower.queue, bruisedPower.queue],
       signature.added("attack.woundAdd"), hitNow.added("damageReduction.whileHit"),
       [blue3.added("divineKi.value"), blue3.queue], blue3poor.queue,
       red5.added("divineKi.value"), song3.added("ki.value")],
      [3, 1, [["expires", ["divinebattlebornextra", "start-of-next-turn", 3]], ["expires", ["radiantlock", "start-of-next-turn"]]], [[], []],
       2 * t, 2 * t, [-5 * bT, [["enterState", ["radiant-god", 1, "start-of-next-turn"]]]], [],
       Math.floor(surgency / 2), Math.floor(surgency / 2)]);
  }

  // And Blue Flame of Power, Breakthrough the Limit, Fully Perfected, Battle of Gods (5), Divine Flame's use.
  {
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
    const run = (traitId, moment, { data = {}, context = {}, mode = "triggered", script = null } = {}) => {
      const { program, errors } = compileEffects(script ?? getTrait(traitId).script, godOnly.system);
      const scope = { data: { ...godOnly.system, ...data }, errors: [], context, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: traitId, sourceName: traitId, level: 0, stacks: 1, armed: true, available: true }],
        moment, scope, { mode });
      return { slots, added: key => Number(slots[key]?.add) || 0, queue: scope.queue.map(call => [call.verb, call.args]), errors: [...errors, ...scope.errors] };
    };
    const three = { resources: { divinebattleborn: { stacks: 3 } } };
    const ultimate = { maneuver: { signature: true, signatureTechnique: false, ultimate: true } };
    const blue3 = run("super-saiyan-blue-blue-flame-of-power", "hit-opponent", { data: three, context: { charges: 3 }, mode: "automatic" });
    const blue3few = run("super-saiyan-blue-blue-flame-of-power", "hit-opponent", { data: three, context: { charges: 2 }, mode: "automatic" });
    const blue4 = run("super-saiyan-blue-blue-flame-of-power", "declare-maneuver", { context: ultimate });
    const blue4sig = run("super-saiyan-blue-blue-flame-of-power", "declare-maneuver", { context: { maneuver: { signature: true, signatureTechnique: false, ultimate: false } } });
    const red6 = run("super-saiyan-god-red-flame-of-life", "power");
    const ignitedScript = getTrait("true-super-saiyan-god-ignited-divine-embers").script.replaceAll("$choice2", "god-bind").replaceAll("$choice", "god-strike");
    const ignited = stacks => run("true-super-saiyan-god-ignited-divine-embers", "power", { script: ignitedScript,
      data: { resources: { battlebornstrike: { stacks: 2 }, ...(stacks ? { divinebattleborn: { stacks } } : {}) } } }).queue;
    const blue5 = run("super-saiyan-blue-blue-flame-of-power", "power", { data: three });
    const blue5not = run("super-saiyan-blue-blue-flame-of-power", "power", { data: { resources: { divinebattleborn: { stacks: 2 } } } });
    const breakthrough = run("super-saiyan-blue-breakthrough-the-limit", "declare-maneuver", { context: ultimate,
      data: { resources: { divinebattleborn: { stacks: 3 }, battlebornstrike: { stacks: 2 } } } });
    const heavy = run("super-saiyan-blue-fully-perfected-super-saiyan-blue", "declare-maneuver", { mode: "automatic",
      data: { capacity: { max: 40 } }, context: { attackingManeuver: true, kiWager: 10 }, script: getTrait("super-saiyan-blue-fully-perfected-super-saiyan-blue").script.replaceAll("$choice", "divine-pulse") });
    const light = run("super-saiyan-blue-fully-perfected-super-saiyan-blue", "declare-maneuver", { mode: "automatic",
      data: { capacity: { max: 40 } }, context: { attackingManeuver: true, kiWager: 9 }, script: getTrait("super-saiyan-blue-fully-perfected-super-saiyan-blue").script.replaceAll("$choice", "divine-pulse") });
    const gods5 = run("super-saiyan-god-battle-of-gods", "threshold");
    const flame = run("divine-flame", "on-used", { context: { paid: 6 }, mode: null });
    const surgency = Number(godOnly.system.surgency) || 0;
    check("Blue Flame of Power (3) the Damage Attribute again on 3+ Charges (not 2); (4) half the Divine Ki wagered on an Ultimate; (5) a Ki "
      + "Surge and Divine Ki at 3 stacks (not 2); Breakthrough (3) 2 Charges for 5 Battle Born; Fully Perfected (3) a Charge on a wager of 1/4 "
      + "Capacity (10 of 40, not 9); Battle of Gods (5) a Healing Surge and a stack; Divine Flame 2 Power on clocks and the Ki paid",
      [blue3.added("attack.damageAttributeAgain") === 1, blue3few.added("attack.damageAttributeAgain") === 1, blue4.slots["attack.halfDivineWager"] === true,
       [blue5.queue, blue5.added("divineKi.value")], blue5not.queue, breakthrough.added("attack.energyCharges"),
       [heavy.added("attack.energyCharges"), light.added("attack.energyCharges")], [gods5.queue, gods5.added("divinebattleborn.stacks")],
       [flame.added("power.stacks"), flame.queue, flame.added("ki.value")], [blue3, blue4, blue5, breakthrough, heavy, gods5, flame].flatMap(r => r.errors),
       blue4sig.slots["attack.halfDivineWager"] === true, red6.queue, [ignited(0), ignited(2), ignited(3)]],
      [true, false, true, [[["surge", ["ki"]]], surgency], [], 2, [1, 0], [[["surge", ["healing"]]], 1],
       [2, [["expires", ["power", "next-turn", 2]]], 6], [],
       false, [["surge", ["healing"]], ["enterState", ["superior", 1, "start-of-next-turn"]]],
       [[["spendBattleBorn", ["divine-battle-born", 2]]], [["spendBattleBorn", ["divine-battle-born", 2]]], []]]);
    // Diving into Instinct (4): on the side the Clash was opened against, by another - an Ally too; Might and Saving Throws only.
    const CHO = await import(modUrl("chat.mjs"));
    const diver = { uuid: "Actor.me", system: { effects: { slots: { "clash.otherOpenedMightOrSave": { add: 4, parts: [{ value: 4, source: "Instinctual" }] } } } } };
    const opened = (category, challengerUuid, uuid = "Actor.me") => CHO.otherOpenedClashBonus(diver, { category, challengerUuid, defenderUuid: "Actor.me" }, uuid);
    check("Instinctual's Clash bonus: Might and Saves opened by another against you (4); not a Skill Clash, not one you opened, not your own side as challenger",
      [opened("might", "Actor.other"), opened("save", "Actor.ally"), opened("skill", "Actor.other"), opened("might", "Actor.me"),
       opened("might", "Actor.other", "Actor.other")],
      [[{ label: "Instinctual", value: 4 }], [{ label: "Instinctual", value: 4 }], [], [], []]);
  }

  // "Select a God Maneuver" (the owner's, 2026-12-19): the God Ki page's twelve - no Domain Maneuver (they exist only within Divinity
  // Unleashed), no Trait's own effect (Golden Fruit); and Diving into Instinct (3)'s cheaper God Maneuvers do not reach a Domain Maneuver.
  {
    const R = await import(modUrl("racial.mjs"));
    const offered = (await R.choicesFor("godManeuver")).map(([id]) => id);
    const MNK = await import(modUrl("maneuvers.mjs"));
    if (!MNK.allManeuvers().length) await MNK.loadManeuvers();
    const cheap = { items: [], system: { effects: { slots: { "godManeuvers.kiCost": { add: -4, parts: [{ value: -4 }] } } }, tierOfPower: 2, baseTierOfPower: 2 } };
    const costOf = id => MNK.maneuverKiCost(MNK.allManeuvers().find(m => m.id === id), null, cheap);
    const plain = { items: [], system: { effects: { slots: {} }, tierOfPower: 2, baseTierOfPower: 2 } };
    const full = id => MNK.maneuverKiCost(MNK.allManeuvers().find(m => m.id === id), null, plain);
    check("Select a God Maneuver: the twelve of the God Ki page, no Domain Maneuver, no Golden Fruit; a cheaper God Maneuver - not a Domain one",
      [offered, costOf("divine-flame") < full("divine-flame"), costOf("divine-healing") === full("divine-healing")],
      [["divine-attack", "divine-breathing", "divine-counter", "divine-flame", "divine-flex", "divine-movement", "divine-pulse", "divine-roar",
        "god-bind", "god-finisher", "god-strike", "holy-transformation"], true, true]);
    const lavish = { items: [], system: { effects: { slots: { "godManeuvers.kiCost": { add: -999, parts: [{ value: -999 }] } } }, tierOfPower: 2, baseTierOfPower: 2 } };
    // Floored where it is made cheaper, not only at the end: what is added after (Straining Time Freeze's 2(T)) is paid in full.
    const strained = actor => ({ ...actor, getFlag: (scope, key) => (key === "frozenTurn") ? { straining: true } : undefined });
    const flameOf = actor => MNK.maneuverKiCost(MNK.allManeuvers().find(m => m.id === "divine-flame"), null, actor);
    // Divine Flame in the Power Up's place, where an effect has you use it (the owner's, 2026-12-25).
    const flaming = ({ slots = { "maneuver.divine-flame": true }, active = true, value = 40, used = [] } = {}) => ({ items: [],
      system: { effects: { slots }, tierOfPower: 2, baseTierOfPower: 2, divineKi: { active, value }, usedManeuvers: used } });
    const standing = given => MNK.standInsForPowerUp(flaming(given)).map(each => each.id);
    const chatText = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n");
    const funnel = chatText.slice(chatText.indexOf("async function ownOutOfSequence("), chatText.indexOf("async function ownOutOfSequence(") + 1900);
    check("an effect's Power Up may be made as Divine Flame - granted, in God Ki, its Cost held - and asked which, at the one place they all go through",
      [standing(), standing({ slots: {} }), standing({ active: false }), standing({ value: 3 }), standing({ value: 4 }),
       funnel.includes("id = await powerUpChosen(actor);")],
      [["divine-flame"], [], [], [], ["divine-flame"], true]);
    const whole = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("the Power Up offered on a card too (Power of the Hera (3)'s): the same question, what it counts counted", [
      whole.includes('if ((offer.maneuverId === "power-up") && !offer.free) {'), (whole.match(/await offerCounted\(actor, offer\);/g) ?? []).length], [true, 2]);
    check("a God Maneuver made cheaper costs nothing at the least, never less - what is added after it paid in full",
      [flameOf(lavish), flameOf(strained(lavish)), flameOf(strained(plain)) - flameOf(plain) > 0], [0, flameOf(strained(plain)) - flameOf(plain), true]);
  }

  // Super Saiyan Rosé (dbu-rpg.com/super-saiyan-rose/, the user's link, 2026-12-19): a Variant of Super Saiyan Blue, Song of Hope brought along.
  {
    const roseFile = T.transformationFile("super-saiyan-rose");
    const roseActor = ({ god = false, trueGod = false, rose = true, mastery = 0, resources = { divinebattleborn: { stacks: 3, max: 3 } }, states = {} } = {}) => {
      const r = transformation("super-saiyan-rose", { active: rose, mastery });
      const g = god ? transformation("super-saiyan-god") : null;
      const tg = trueGod ? transformation("true-super-saiyan-god") : null;
      const items = [r, ...T.traitFilesFor(roseFile).map(file => traitItem(r, file.id)),
        ...(g ? [g, ...GOD_TRAITS.map(id => traitItem(g, `super-saiyan-god-${id}`))] : []),
        ...(tg ? [tg, ...T.traitFilesFor(T.transformationFile("true-super-saiyan-god")).map(file => traitItem(tg, file.id))] : [])];
      for (const item of items.filter(each => each.type === "racial")) {
        const id = item.flags["dbu-ttrpg"].sourceId;
        if (["super-saiyan-rose-pink-flame-of-divinity", "super-saiyan-rose-beautiful-pink-flame"].includes(id)) picked(item, ["divine-roar"]);
      }
      const parent = new ActorStub({}, { strict: false });
      parent.items = items;
      for (const item of items) item.parent = parent;
      parent.uuid = "Actor.rose";
      const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 },
        resources, states }, { parent, strict: false });
      parent.system = model;
      for (let pass = 0; pass < 2; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
      return parent;
    };
    const R = roseActor();
    const RS = R.system.effects.slots;
    const surgencyR = Number(R.system.surgency) || 0;
    const roseItem = R.items.find(item => item.system?.transformationId === "super-saiyan-rose");
    check("Super Saiyan Rosé: a Variant of Super Saiyan Blue in the Divine Saiyan Line - Blue Saiyan inherited, Pink Flame of Divinity for Blue "
      + "Flame of Power, its own Mastery and Legendary Traits; Super Saiyan God's carried (Battle of Gods, Song of Hope - not Red Flame of Life, "
      + "replaced through Blue Flame of Power, nor its Mastery Trait); Duel 1(T), Wound 1/4 Surgency at 3 stacks, Song of Hope's Strike, "
      + "Surgency 2(T) for 3 stacks; its God Maneuver chosen; Power High (LV3), no Weakening",
      [roseFile.variantOf, T.lineOf(roseFile), T.stageOf(roseFile), T.traitFilesFor(roseFile).map(t => t.name),
       from(RS, "clash.duel", "Pink Flame of Divinity"), from(RS, "wound", "Pink Flame of Divinity"), from(RS, "strike", "Song of Hope"),
       from(RS, "surgency", "Empowered by Pain"), RS["maneuver.divine-roar"] === true,
       T.aspectsOf(roseItem, R.items).filter(a => ["power-high", "weakening"].includes(a.id)).map(a => [a.id, a.level])],
      ["super-saiyan-blue", "divine-saiyan", 2, ["Blue Saiyan", "Pink Flame of Divinity", "Beautiful Pink Flame", "Empowered by Pain", "Battle of Gods", "Song of Hope"],
       t, Math.floor(surgencyR / 4), 3 * t, 2 * t, true, [["power-high", 3]]]);
    const both = roseActor({ god: true });
    const overTrue = roseActor({ trueGod: true });
    const lowerOf = actor => { const s = actor.system.effects.slots;
      return [from(s, "clash.duel", "Battle of Gods"), from(s, "soakValue", "Battle of Gods"), from(s, "surgency", "Saiyan God"),
        s["maneuver.divine-breathing"] === true, from(s, "strike", "Song of Hope")]; };
    check("Rosé's Stage 1 (the owner's: not requiring it is not not inheriting): alone, Battle of Gods carried; with Super Saiyan God, its own "
      + "inherited once; with True Super Saiyan God, Saiyan God and no Battle of Gods; never Red Flame of Life (Pink Flame of Divinity through "
      + "Blue Flame of Power); Song of Hope once each way",
      [lowerOf(R), lowerOf(both), lowerOf(overTrue), [...T.replacedNamesOf(roseFile)].sort()],
      [[t, t, 0, false, 3 * t], [t, t, 0, false, 3 * t], [0, 0, t, false, 3 * t], ["blue flame of power", "red flame of life"]]);
    const RM = roseActor({ mastery: 1, states: { "radiant-god": 1 } });
    check("... Song of Hope once with Super Saiyan God held too (Double Dip); Mastered: Power High lost, FO/TE/MA 1(T) in Radiant God",
      [from(both.system.effects.slots, "strike", "Song of Hope"),
       T.aspectsOf(RM.items.find(item => item.system?.transformationId === "super-saiyan-rose"), RM.items).some(a => a.id === "power-high"),
       from(RM.system.effects.slots, "force.mod", "Beautiful Pink Flame")], [3 * t, false, t]);
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
    const run = (traitId, moment, { data = {}, context = {} } = {}) => {
      const { program } = compileEffects(getTrait(traitId).script.replaceAll("$choice", "divine-roar"), R.system);
      const scope = { data: { ...R.system, ...data }, errors: [], context, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: traitId, sourceName: traitId, level: 0, stacks: 1, armed: true, available: true }],
        moment, scope, { mode: "triggered" });
      return { added: key => Number(slots[key]?.add) || 0, queue: scope.queue.map(call => [call.verb, call.args]) };
    };
    const turn = run("super-saiyan-rose-pink-flame-of-divinity", "start-of-turn");
    const turnMastered = run("super-saiyan-rose-pink-flame-of-divinity", "start-of-turn", { data: { parent: RM } });
    const sig = run("super-saiyan-rose-pink-flame-of-divinity", "declare-maneuver", { context: { maneuver: { signature: true, signatureTechnique: false }, divinePaid: true } });
    const sigKi = run("super-saiyan-rose-pink-flame-of-divinity", "declare-maneuver", { context: { maneuver: { signature: true, signatureTechnique: false }, divinePaid: false } });
    const power = run("super-saiyan-rose-pink-flame-of-divinity", "power");
    const threshold = run("super-saiyan-rose-empowered-by-pain", "threshold", { data: { states: { "god-ki": 1 } } });
    const thresholdOut = run("super-saiyan-rose-empowered-by-pain", "threshold", { data: { states: {} } });
    check("Pink Flame of Divinity (4) Divine Ki 1/4 Surgency as the turn begins (Life or Ki too once Beautiful Pink Flame is had); (5) a "
      + "Signature paid in Divine Ki 1/4 Surgency on its Wound, not in Ki; (6) a Ki Surge and Superior; Empowered by Pain (3) in God Ki only",
      [turn.added("divineKi.value"), turn.queue, turnMastered.queue, sig.added("attack.woundAdd"), sigKi.added("attack.woundAdd"), power.queue,
       threshold.added("divineKi.value"), thresholdOut.added("divineKi.value")],
      [Math.floor(surgencyR / 4), [], [["regainLifeOrKi", [4]]], Math.floor(surgencyR / 4), 0,
       [["surge", ["ki"]], ["enterState", ["superior", 1, "start-of-next-turn"]]], Math.floor(surgencyR / 4), 0]);
    const CHM = await import(modUrl("chat.mjs"));
    const candidate = data => {
      const { program } = compileEffects(getTrait("divine-candidate-divine-training").script.replaceAll("$choice", "divine-roar"), R.system);
      const scope = { data, errors: [], context: {}, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: "dc", sourceName: "Divine Training", level: 0, stacks: 1, armed: true, available: true }],
        "state", scope, { mode: "triggered" });
      return Number(slots["divinebattleborn.stacks"]?.add) || 0;
    };
    check("Divine Candidate (6) taken: a stack of Divine Battle Born with Empowered by Pain (4) - not without it; its blocks still five",
      [candidate(R.system), candidate(godOnly.system), (getTrait("divine-candidate-divine-training").script.match(/^\[/gm) ?? []).length], [1, 0, 5]);
    // Negative cases: below 3 stacks, out of Radiant God; Empowered by Pain's `bringsTrait` on its own (no Stage carried).
    const two = roseActor({ resources: { divinebattleborn: { stacks: 2, max: 3 } } });
    const masteredOut = roseActor({ mastery: 1 });
    const powerTwo = run("super-saiyan-rose-pink-flame-of-divinity", "power", { data: { resources: { divinebattleborn: { stacks: 2 } } } });
    check("Pink Flame of Divinity (3) not below 3 stacks, (6) not below 3; Beautiful Pink Flame (3) not out of Radiant God; Song of Hope brought "
      + "by Empowered by Pain alone where no Stage is carried",
      [from(two.system.effects.slots, "wound", "Pink Flame of Divinity"), powerTwo.queue, from(masteredOut.system.effects.slots, "force.mod", "Beautiful Pink Flame"),
       T.traitFilesFor({ ...roseFile, carriesStage: undefined }).map(each => each.name).includes("Song of Hope"),
       T.traitFilesFor({ ...roseFile, carriesStage: undefined }).map(each => each.name).includes("Battle of Gods")],
      [0, [], 0, true, false]);
    const regainer = () => {
      const actor = { name: "R", isOwner: true, system: { surgency: 40, life: { value: 10, max: 100 }, ki: { value: 10, max: 100 } } };
      actor.update = async changes => { for (const [key, value] of Object.entries(changes)) foundry.utils.setProperty(actor, key, value); };
      return actor;
    };
    const toLife = regainer();
    await CHM.regainLifeOrKi(toLife, 4, async () => "life");
    const toKi = regainer();
    await CHM.regainLifeOrKi(toKi, 4, async () => "ki");
    const odd = regainer();
    odd.system.surgency = 42;
    await CHM.regainLifeOrKi(odd, 4, async () => "life");
    check("regainLifeOrKi(4): 1/4 of the Surgency (10) in the one chosen - rounded down (42: 10)",
      [[toLife.system.life.value, toLife.system.ki.value], [toKi.system.life.value, toKi.system.ki.value], odd.system.life.value],
      [[20, 10], [10, 20], 20]);
    const { UNSPENT } = await import(modUrl("effects/moments-runtime.mjs"));
    check("regainLifeOrKi: nothing to regain, or nothing chosen - unspent",
      [await CHM.regainLifeOrKi({ name: "R", system: { surgency: 0 } }, 4, async () => "life") === UNSPENT,
       await CHM.regainLifeOrKi({ name: "R", system: { surgency: 40 } }, 4, async () => null) === UNSPENT], [true, true]);

    // Every remaining block of the Divine Saiyan Line, Rosé and Divine Training run at its edges (review by mutation, 2026-12-19).
    const { applyPassives: passivesOf } = await import(modUrl("effects/interpreter.mjs"));
    const scriptOf = id => getTrait(id).script.replace(/\$choice\d?/g, "divine-roar");
    const fire = (actor, id, moment, { data = {}, context = {}, mode = "triggered" } = {}) => {
      const { program } = compileEffects(scriptOf(id), actor.system);
      const scope = { data: { ...actor.system, parent: actor, ...data }, errors: [], context, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: id, sourceName: id, level: 1, stacks: 1, armed: true, available: true }],
        moment, scope, { mode });
      return { added: key => Number(slots[key]?.add) || 0, slots, queue: scope.queue.map(call => [call.verb, call.args]) };
    };
    const standing = (actor, id, data = {}, phase = "core") => {
      const { program } = compileEffects(scriptOf(id), actor.system);
      return passivesOf([{ program, priority: 4, sourceId: id, sourceName: id, level: 1, stacks: 1 }], phase,
        { data: { ...actor.system, parent: actor, ...data }, errors: [], context: {} }).slots;
    };
    const blueHeld = dsActor({ blueOn: true, resources: { divinebattleborn: { stacks: 3, max: 3 } } });
    const bTR = Math.max(1, Number(R.system.baseTierOfPower) || 1);
    const tR = Math.max(1, Number(R.system.tierOfPower) || 1);
    const born = n => ({ resources: { battlebornstrike: { stacks: Math.min(n, 2) }, battleborndodge: { stacks: Math.max(0, Math.min(n - 2, 2)) },
      battlebornwound: { stacks: Math.max(0, n - 4) } } });
    const ult = { maneuver: { signature: true, signatureTechnique: false, ultimate: true } };
    const sigOnly = { maneuver: { signature: true, signatureTechnique: false, ultimate: false } };
    const through = (n, context = ult) => fire(R, "super-saiyan-blue-breakthrough-the-limit", "declare-maneuver", { data: born(n), context }).added("attack.energyCharges");
    check("Radiant God (2) a Signature only; Blue Saiyan (3) at exactly 5(bT) Divine Ki, not one less; Breakthrough the Limit (3) an Ultimate, "
      + "1 Charge at 2 Battle Born, 2 at 4, 3 at 6 - none at 1, none for a Signature not Ultimate",
      [fire(R, "radiant-god", "declare-maneuver", { context: { maneuver: { signature: false } } }).added("attack.woundAdd"),
       fire(R, "super-saiyan-blue-blue-saiyan", "power", { data: { divineKi: { value: 5 * bTR, max: 999 } } }).queue.length,
       fire(R, "super-saiyan-blue-blue-saiyan", "power", { data: { divineKi: { value: 5 * bTR - 1, max: 999 } } }).queue.length,
       [1, 2, 3, 4, 5, 6].map(n => through(n)), through(6, sigOnly)],
      [0, 1, 0, [0, 1, 1, 2, 2, 3], 0]);
    const perfect = (context, wager = 10) => fire(R, "super-saiyan-blue-fully-perfected-super-saiyan-blue", "declare-maneuver", { mode: "automatic",
      data: { capacity: { max: 40 } }, context: { kiWager: wager, ...context } }).added("attack.energyCharges");
    check("Fully Perfected (2) Superior for the turn as Radiant God is entered, not another State; (3) an Attacking Maneuver only",
      [fire(R, "super-saiyan-blue-fully-perfected-super-saiyan-blue", "state/radiant-god").queue,
       fire(R, "super-saiyan-blue-fully-perfected-super-saiyan-blue", "state/god-ki").queue,
       perfect({ attackingManeuver: true }), perfect({ attackingManeuver: false })],
      [[["enterState", ["superior", 1, "turn"]]], [], 1, 0]);
    check("Beautiful Pink Flame (3) and Pink Flame of Divinity (1) in Super Saiyan Rosé only - not in Super Saiyan Blue",
      [standing(RM, "super-saiyan-rose-beautiful-pink-flame", {}, "mods")["force.mod"]?.add ?? 0,
       standing(blueHeld, "super-saiyan-rose-beautiful-pink-flame", { states: { "radiant-god": 1 } }, "mods")["force.mod"]?.add ?? 0,
       standing(R, "super-saiyan-rose-pink-flame-of-divinity")["maneuver.divine-roar"] === true,
       standing(blueHeld, "super-saiyan-rose-pink-flame-of-divinity")["maneuver.divine-roar"] === true],
      [tR, 0, true, false]);
    const training = "divine-candidate-divine-training";
    const inGodKi = standing(R, training, { states: { "god-ki": 1 } });
    const outGodKi = standing(R, training, { states: {} });
    check("Divine Training (3) Attacking Maneuvers 1(T) cheaper and (4) Surgency 2(T) in God Ki only; (5) God Ki for the turn with the Power Up; "
      + "(6) entering it, a Ki Surge and Divine Ki the whole Surgency",
      [[Number(inGodKi["attack.kiCost"]?.add) || 0, Number(outGodKi["attack.kiCost"]?.add) || 0], [Number(inGodKi.surgency?.add) || 0, Number(outGodKi.surgency?.add) || 0],
       fire(R, training, "power").queue, [fire(R, training, "state/god-ki").queue,
       fire(R, training, "state/god-ki").added("divineKi.value")]],
      [[-tR, 0], [2 * tR, 0], [["enterState", ["god-ki", 1, "turn"]]], [[["surge", ["ki"]]], surgencyR]]);
    // Song of Hope on Rosé, carried: set aside while Super Saiyan God itself is held (its own Song of Hope applies); a lower Stage's Mastery
    // Trait inherited only from a higher Stage in use and Mastered - not one Mastered and held aside.
    const withGod = roseActor({ god: true });
    const roseHeld = withGod.items.find(item => item.system?.transformationId === "super-saiyan-rose");
    const roseSong = withGod.items.find(item => (item.flags?.["dbu-ttrpg"]?.sourceId === "super-saiyan-god-song-of-hope") && (item.system?.transformation === roseHeld.id));
    const gLow = transformation("super-saiyan-god", { mastery: 1 });
    const bUp = transformation("super-saiyan-blue", { active: true });
    const rAside = transformation("super-saiyan-rose", { mastery: 1 });
    const crimsonItem = traitItem(gLow, "super-saiyan-god-ignited-crimson-flame");
    check("Rosé's Song of Hope set aside (carried) with Super Saiyan God held; Ignited Crimson Flame not inherited in Super Saiyan Blue unmastered, "
      + "though a Mastered Rosé is held aside",
      [T.transformationTraitAside(roseSong, withGod.items), T.transformationTraitAside(crimsonItem, [gLow, bUp, rAside, crimsonItem])], ["carried", "mastery"]);
    const signDraining = mastery => { const s = transformation("ultra-instinct-sign", { active: true, mastery });
      const items = [s, traitItem(s, "ultra-instinct-sign-understanding-of-ultra-instinct")];
      return T.aspectsOf(s, items).some(a => a.id === "draining"); };
    const drainingIn = (actor, id) => T.aspectsOf(actor.items.find(item => item.system?.transformationId === id), actor.items).some(a => a.id === "draining");
    const textOf = id => String(getTrait(id)?.text ?? "");
    check("Understanding of Ultra Instinct and Fully Perfected Super Saiyan Blue take Draining away (not had before them); the limits and the "
      + "Divine Battle Born cap as their texts say them",
      [signDraining(0), signDraining(1),
       drainingIn(dsActor({ blueOn: true }), "super-saiyan-blue"), drainingIn(dsActor({ blueOn: true, blueMastery: 2 }), "super-saiyan-blue"),
       ["super-saiyan-god-ritual", "blue-saiyan-power-up", "breakthrough-the-limit-charge"]
         .map(id => textOf(id).toLowerCase().includes(`[${String(getTrait(id)?.usageLimit ?? "none").toLowerCase()}]`)),
       Number(/\(max\. (\d+)\)/.exec(textOf("super-saiyan-god-song-of-hope"))?.[1]) === Number(getTrait("super-saiyan-god-song-of-hope").resourceMax)],
      [true, false, true, false, [true, true, true], true]);
    // Equivalent mutations, said: the [Permanent] numbers of these Traits (their standing asks only whether there are any; their blocks
    // are guarded "while in"), and withCarriedTraits' own-id filter (withBroughtTraits takes a repeated one out after it).
    const crimson = (bb, dbb) => fire(R, "super-saiyan-god-ignited-crimson-flame", "power",
      { data: { resources: { battlebornstrike: { stacks: bb }, ...(dbb ? { divinebattleborn: { stacks: dbb } } : {}) } } }).queue;
    check("Ignited Crimson Flame (4): 2 Battle Born for a Divine one - not with 1, not at 3 Divine (the owner's, 2026-12-21)",
      [crimson(2, 0), crimson(2, 2), crimson(1, 0), crimson(2, 3)],
      [[["spendBattleBorn", ["divine-battle-born", 2]]], [["spendBattleBorn", ["divine-battle-born", 2]]], [], []]);
  }

  // Spark of Divinity (dbu-rpg.com/spark-of-divinity/, the user's link, 2026-12-20): a Greater Awakening, Awoken Embers, the Blazing God
  // Special State; True Super Saiyan God's Prerequisite, Saiyan God (5)(6) and Ignited Divine Embers (3) wired to it.
  {
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { collectReactive: collect, applyPassives } = await import(modUrl("effects/interpreter.mjs"));
    const sparkFile = T.transformationFile("spark-of-divinity");
    check("Spark of Divinity: a Greater Awakening of the Body, Tier 4+, one stack, AG +1 FO +2 TE +1 MA +2; Awoken Embers its Trait; Blazing God "
      + "a Special State",
      [T.kindOf(sparkFile), sparkFile.subtype, sparkFile.origin, sparkFile.tier, Number(sparkFile.maxStacks), sparkFile.bonuses,
       T.traitFilesOf(sparkFile).map(t => t.name), getTrait("blazing-god")?.specialState === true, getTrait("blazing-god")?.automaticByDefault === true],
      ["awakening", "greater", "body", "4+", 1, ["AG +1", "FO +2", "TE +1", "MA +2"], ["Awoken Embers"], true, true]);
    const ssg = transformation("super-saiyan-god", { active: true });
    const godKi = holding([ssg]);
    const none = holding([]);
    const bT = Math.max(1, Number(godKi.system.baseTierOfPower) || 1);
    const tN = Math.max(1, Number(godKi.system.tierOfPower) || 1);
    // Every phase a passive writes in, one bag (Stress Bonus, Combat Rolls and Wound are not all the core's).
    const passive = (actor, id, data = {}) => {
      const { program } = compileEffects(getTrait(id).script, actor.system);
      return Object.assign({}, ...["tier", "mods", "core", "late"].map(phase => applyPassives([{ program, priority: 4, sourceId: id, sourceName: id,
        level: 1, stacks: 1 }], phase, { data: { ...actor.system, parent: actor, ...data }, errors: [], context: {} }).slots));
    };
    const fire = (actor, id, moment, { data = {}, context = {} } = {}) => {
      const { program } = compileEffects(getTrait(id).script, actor.system);
      const scope = { data: { ...actor.system, parent: actor, ...data }, errors: [], context, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: id, sourceName: id, level: 1, stacks: 1, armed: true, available: true }],
        moment, scope, { mode: "triggered" });
      return { added: key => Number(slots[key]?.add) || 0, slots, queue: scope.queue.map(call => [call.verb, call.args]) };
    };
    const embers = "spark-of-divinity-awoken-embers";
    const inGod = passive(none, embers, { states: { "god-ki": 1 } });
    const outGod = passive(none, embers, { states: {} });
    const doubled = { effects: { slots: { "embers.double": true } } };
    check("Awoken Embers (2)(3) in the God Ki State: Stress Bonus 1, Combat Rolls 1(T) - not out of it; (4) 2(bT) Divine Ki in a God Ki "
      + "Transformation (4(bT) with Saiyan God (5)'s flag), not out of one; (5) Blazing God till the start of your next turn, not out of one",
      [[Number(inGod.stressBonus?.add) || 0, Number(inGod.strike?.add) || 0], [Number(outGod.stressBonus?.add) || 0, Number(outGod.strike?.add) || 0],
       fire(godKi, embers, "start-of-turn").added("divineKi.value"), fire(godKi, embers, "start-of-turn", { data: doubled }).added("divineKi.value"),
       fire(none, embers, "start-of-turn").added("divineKi.value"), fire(godKi, embers, "power").queue, fire(none, embers, "power").queue],
      [[1, tN], [0, 0], 2 * bT, 4 * bT, 0, [["enterState", ["blazing-god", 1, "start-of-next-turn"]]], []]);
    const gp = transformation("godly-powers", { active: true });
    const realmed = holding([gp, traitItem(gp, "godly-powers-realm-of-the-gods")]);
    const blazing = (actor, data) => { const s = passive(actor, "blazing-god", data); return [Number(s.wound?.add) || 0, Number(s.soakValue?.add) || 0]; };
    check("Blazing God (1): God Ki's Wound and Soak once more (3(T)); with Realm of the Gods (2) too, four times in all (6(T) more); none out of "
      + "God Ki; (2) a Ki Wager unpaid on an attack paid in Divine Ki only",
      [blazing(none, { states: { "god-ki": 1 } }), blazing(realmed, { states: { "god-ki": 1 }, resources: { power: { stacks: 2 } } }),
       blazing(realmed, { states: { "god-ki": 1 }, resources: { power: { stacks: 1 } } }), blazing(none, { states: {} }),
       fire(none, "blazing-god", "declare-maneuver", { context: { attackingManeuver: true, divinePaid: true } }).slots["attack.freeWager"] === true,
       fire(none, "blazing-god", "declare-maneuver", { context: { attackingManeuver: true, divinePaid: false } }).slots["attack.freeWager"] === true],
      [[3 * tN, 3 * tN], [9 * tN, 9 * tN], [3 * tN, 3 * tN], [0, 0], true, false]);
    const saiyanGod = "true-super-saiyan-god-saiyan-god";
    check("Saiyan God (5) Awoken Embers' doubled in Blazing God only; (6) at 3 Divine Battle Born, Blazing God until the Line is left - not at 2",
      [passive(none, saiyanGod, { states: { "blazing-god": 1 } })["embers.double"] === true, passive(none, saiyanGod, { states: {} })["embers.double"] === true,
       fire(none, saiyanGod, "start-of-turn", { data: { resources: { divinebattleborn: { stacks: 3 } } } }).queue,
       fire(none, saiyanGod, "start-of-turn", { data: { resources: { divinebattleborn: { stacks: 2 } } } }).queue],
      [true, false, [["enterStateWhileLine", ["blazing-god", "divine-saiyan"]]], []]);
    // Ki spent on a Ki Wager, Divine Ki wagered: not what Blazing God (2) added unpaid.
    const CHB = await import(modUrl("chat.mjs"));
    const slotsOf = slots => ({ system: { effects: { slots } }, items: [] });
    const freeAttack = { kiWager: 16, wagerUnpaid: 6, wagerFromDivine: true, halfDivineWager: true };
    check("a free Ki Wager (6 of 16): half the Divine Ki wagered, Limitless's half and Realm of the Gods (1)'s double read the 10 paid, not 16",
      [CHB.halfWagerParts(slotsOf({}), freeAttack).map(p => p.value), CHB.halfWagerParts(slotsOf({ "wound.halfWager": true }), { kiWager: 16, wagerUnpaid: 6 }).map(p => p.value),
       CHB.divineWoundParts(slotsOf({ "wound.divineWagerDouble": true }), freeAttack).map(p => p.value)],
      [[5], [5], [10]]);
    check("Blazing God (2) on an Attacking Maneuver only; Awoken Embers asks a God Ki Transformation and gives the one chosen",
      [fire(none, "blazing-god", "declare-maneuver", { context: { attackingManeuver: false, divinePaid: true } }).slots["attack.freeWager"] === true,
       getTrait(embers).choose, getTrait(embers).grantsTransformation], [false, "godKiTransformation", "chosen"]);
    // Awoken Embers (1): every God Ki Transformation not had, its unmet requirements said beside it.
    const R2 = await import(modUrl("racial.mjs"));
    const earthling = { items: [ssg].map(x => ({ ...x, parent: null })), type: "character", system: { race: "earthling", tierOfPower: 2 } };
    earthling.items = [transformation("super-saiyan-blue")];
    const offered = await R2.choicesFor("godKiTransformation", null, { actor: earthling });
    const labelOf = id => offered.find(([value]) => value === id)?.[1] ?? null;
    const sparked = holding([transformation("spark-of-divinity", { stacks: 1 })], { powerLevel: 40 });
    check("Awoken Embers (1): God Ki Transformations offered (not one had), unmet requirements said - never left out; True Super Saiyan God's "
      + "Prerequisite met with Spark of Divinity",
      [offered.every(([id]) => T.parseAspects(T.transformationFile(id).aspects).some(a => a.id === "god-ki")), labelOf("super-saiyan-blue"),
       labelOf("super-saiyan-god"), T.requirementsUnmet(sparked, T.transformationFile("true-super-saiyan-god"), ["saiyan"]).includes("Prerequisite"),
       T.requirementsUnmet(holding([], { powerLevel: 40 }), T.transformationFile("true-super-saiyan-god"), ["saiyan"]).includes("Prerequisite"),
       ["3", "4", "5"].map(tier => T.requirementsUnmet({ items: [], system: { tierOfPower: Number(tier) } }, { racial: "Any", prerequisites: "N/A", tier: "4+" }))],
      [true, null, "Super Saiyan God (not a Saiyan, Tier of Power 4+)", false, true, ["Tier of Power 4+", "", ""]]);
    // enterStateWhileLine: the State entered with no clock, kept by name and Line.
    const MRS = await import(modUrl("effects/moments-runtime.mjs"));
    const stater = { name: "Goku", uuid: "Actor.sw", items: [], system: { states: {} }, flags: {} };
    stater.getFlag = (scope, key) => stater.flags[key];
    stater.setFlag = async (scope, key, value) => { stater.flags[key] = value; };
    stater.update = async changes => {
      if (changes["system.states"]) stater.system.states = { ...changes["system.states"] };
      const sums = Object.entries(changes).find(([key]) => key.startsWith("flags.dbu-ttrpg.stateSums."));
      if (sums) stater.flags.stateSums = { ...(stater.flags.stateSums ?? {}), [sums[0].split(".").pop()]: sums[1] };
    };
    await MRS.runVerbNamed(stater, "enterStateWhileLine", ["blazing-god", "line:divine-saiyan"]);
    check("enterStateWhileLine: Blazing God entered, kept by its Line, no clock",
      [Number(stater.system.states["blazing-god"]) || 0, stater.flags.statesWhileLine, (stater.flags.timed ?? []).length], [1, [{ state: "blazing-god", line: "divine-saiyan" }], 0]);
    const MNC = await import(modUrl("maneuvers.mjs"));
    check("the Ki Point Cost paid in Divine Ki (Blazing God (2), Pink Flame of Divinity (5), True God of an Element (5)): not a Ki Wager in "
      + "Divine Ki alone, with the cost in Ki",
      [MNC.divineCostPaid({ paid: { divine: 6 }, kiWager: 0 }), MNC.divineCostPaid({ paid: { divine: 10 }, kiWager: 10, wagerFromDivine: true }),
       MNC.divineCostPaid({ paid: { divine: 16 }, kiWager: 10, wagerFromDivine: true }), MNC.divineCostPaid({ paid: { divine: 0, ki: 6 }, kiWager: 4 })],
      [true, false, true, false]);
    const WIN = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
    const RAC = fs.readFileSync(path.join(ROOT, "module", "racial.mjs"), "utf8");
    check("wired: Blazing God (2)'s Ki Wager added unpaid as the attack is declared; `grantsTransformation: chosen` gives the one picked",
      [WIN.includes('if (free) declared = { ...declared, freeWager: (Number(declared.freeWager) || 0) + free, wagerUnpaid: (Number(declared.wagerUnpaid) || 0) + free };'),
       WIN.includes('const free = Math.max(0, maneuverKiCost(maneuver, { ...declared, kiWager: 0 }, actor));'),
       RAC.includes('await giveTransformations(actor, item, trait, listOf(trait.grantsTransformation).map(id => ((id === "chosen") ? chosenTransformation : id)));'),
       WIN.includes('divinePaid: (await import("./maneuvers.mjs")).divineCostPaid(declared),'),
       fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").includes("...((wagerUnpaid && !reflecting) ? { wagerUnpaid: Number(wagerUnpaid) || 0 } : {}),")],
      [true, true, true, true, true]);
    // Ignited Divine Embers (3): Armored on the Divine Saiyan Line in the Blazing God State - not in another.
    const tgOn = transformation("true-super-saiyan-god", { active: true, mastery: 1 });
    const inStates = states => {
      const items = [tgOn, ...T.traitFilesFor(T.transformationFile("true-super-saiyan-god")).map(file => traitItem(tgOn, file.id))];
      const parent = new ActorStub({}, { strict: false });
      parent.items = items;
      for (const item of items) item.parent = parent;
      parent.uuid = "Actor.tg";
      const model = new DBUCharacterData({ powerLevel: 40, progression: progressionTo(40), life: { value: 99999 }, ki: { value: 99999 }, states },
        { parent, strict: false });
      parent.system = model;
      for (let pass = 0; pass < 2; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
      return T.aspectsOf(tgOn, parent.items).some(aspect => aspect.id === "armored");
    };
    check("Ignited Divine Embers (3): True Super Saiyan God Armored in the Blazing God State, not in the Superior one",
      [inStates({ "blazing-god": 1 }), inStates({ superior: 1 })], [true, false]);
  }

  // Saiyan Pride (dbu-rpg.com/saiyan-pride/, the user's link, 2026-12-20): a Standard Enhancement - Saiyan Superiority, Will of the Warrior,
  // Pride on the Line, Proud Heritage.
  {
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { collectReactive: collect, applyPassives } = await import(modUrl("effects/interpreter.mjs"));
    const prideFile = T.transformationFile("saiyan-pride");
    check("Saiyan Pride: a Standard Enhancement, Saiyan, Warrior's Pride its Prerequisite, Tier 1+, Stress 10, Enhanced Save (Morale), Raging, "
      + "Draining (LV1); AG FO TE MA +1(T); its four Traits in order",
      [T.kindOf(prideFile), prideFile.subtype, prideFile.racial, prideFile.prerequisites, prideFile.tier, Number(prideFile.stress),
       T.parseAspects(prideFile.aspects).map(a => [a.id, a.level ?? null]), prideFile.bonuses, T.traitFilesOf(prideFile).map(t => [t.name, t.slot])],
      ["enhancement", "standard", "Saiyan", "Warrior’s Pride Racial Trait", "1+", 10,
       [["enhanced-save", null], ["raging", null], ["draining", "1"]], ["AG +1(T)", "FO +1(T)", "TE +1(T)", "MA +1(T)"],
       [["Saiyan Superiority", "trait"], ["Will of the Warrior", "trait"], ["Pride on the Line", "burst"], ["Proud Heritage", "mastery"]]]);
    const none = holding([]);
    const bT = Math.max(1, Number(none.system.baseTierOfPower) || 1);
    const tN = Math.max(1, Number(none.system.tierOfPower) || 1);
    const passive = (actor, id, data = {}) => {
      const { program } = compileEffects(getTrait(id).script, actor.system);
      return Object.assign({}, ...["tier", "mods", "core", "late"].map(phase => applyPassives([{ program, priority: 4, sourceId: id, sourceName: id,
        level: 1, stacks: 1 }], phase, { data: { ...actor.system, parent: actor, ...data }, errors: [], context: {} }).slots));
    };
    const fire = (actor, id, moment, { data = {}, context = {} } = {}) => {
      const { program } = compileEffects(getTrait(id).script, actor.system);
      const scope = { data: { ...actor.system, parent: actor, ...data }, errors: [], context, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: id, sourceName: id, level: 1, stacks: 1, armed: true, available: true }],
        moment, scope, { mode: "triggered" });
      return { added: key => Number(slots[key]?.add) || 0, slots, queue: scope.queue.map(call => [call.verb, call.args]) };
    };
    const prideHolder = { type: "character", system: { race: "saiyan", tierOfPower: 1 },
      items: [{ type: "racial", name: "Warrior’s Pride", flags: { "dbu-ttrpg": { sourceId: "warriors-pride" } }, system: {} }] };
    check("Saiyan Pride's Prerequisite: met with Warrior's Pride, said unmet without it - and not a Saiyan, said",
      [T.prerequisiteMet(prideHolder, prideFile.prerequisites), T.prerequisiteMet({ items: [], system: {} }, prideFile.prerequisites),
       T.requirementsUnmet(prideHolder, prideFile, ["saiyan"]), T.requirementsUnmet({ items: [], system: { tierOfPower: 1 } }, prideFile, ["earthling"])],
      [true, false, "", "not a Saiyan, its Prerequisite not met"]);
    const sup = "saiyan-pride-saiyan-superiority";
    const will = "saiyan-pride-will-of-the-warrior";
    const heritage = "saiyan-pride-proud-heritage";
    const three = (s) => [Number(s["dice.extra.category"]?.add) || 0, Number(s.wound?.add) || 0, Number(s.soakValue?.add) || 0];
    check("Saiyan Superiority (1)(2) in the Superior State: Extra Dice a Category up, Wound and Soak 1(T) - nothing out of it; Proud Heritage (3) "
      + "a second Category in it only",
      [three(passive(none, sup, { states: { superior: 1 } })), three(passive(none, sup, { states: {} })),
       three(passive(none, heritage, { states: { superior: 1 } })), three(passive(none, heritage, { states: {} }))],
      [[1, tN, tN], [0, 0, 0], [1, 0, 0], [0, 0, 0]]);
    check("Saiyan Superiority (2) at Tier of Power 3 over a base Tier 1: Wound and Soak 3 - the (T), not the (bT)",
      three(passive(none, sup, { states: { superior: 1 }, tierOfPower: 3, baseTierOfPower: 1 })), [1, 3, 3]);
    // Every Triggered block's Moment, its limits, and whether it hands over an Out-of-Sequence Maneuver.
    const blocksOf = id => compileEffects(getTrait(id).script, none.system).program.blocks.filter(b => b.mode !== "passive")
      .map(b => `${b.moment}/${b.budget?.round ?? ""}/${b.budget?.encounter ?? ""}${b.modifiers?.outOfSequence ? "+oos" : ""}`);
    check("the Triggered blocks: Saiyan Superiority (3) 1/Round, (4) 1/Encounter; Will of the Warrior (4) 1/Round, (5) Out-of-Sequence, no "
      + "limit; Pride on the Line once an Encounter, Out-of-Sequence",
      [blocksOf(sup), blocksOf(will), blocksOf("saiyan-pride-pride-on-the-line")],
      [["power/1/", "area-clash-all-won//1"], ["power/1/", "threshold//+oos"], ["transform//1+oos"]]);
    check("Saiyan Superiority (3) with the Power Up: a Large Sphere Clash (Cognitive vs Cognitive/Morale), Shaken and Broken till the end of the "
      + "turn, kept together (allWon); (4) all won: Superior till the end of your next turn",
      [fire(none, sup, "power").queue, fire(none, sup, "area-clash-all-won").queue],
      [[["areaClash", ["cognitiveVsMorale", "large", "shaken", "broken", "turn", "allWon"]]], [["enterState", ["superior", 1, "next-turn"]]]]);
    const bb = (n) => ({ resources: { battlebornstrike: { stacks: Math.min(n, 3) }, battleborndodge: { stacks: Math.max(0, n - 3) } } });
    check("Will of the Warrior (1) the Cognitive Clash rolled twice; (3) Steadfast 1 at 6 Battle Born, not 5",
      [passive(none, will, bb(0))["clash.cognitiveTwice"] === true, Number(passive(none, will, bb(6))["steadfast.dice"]?.add) || 0,
       Number(passive(none, will, bb(5))["steadfast.dice"]?.add) || 0], [true, 1, 0]);
    const ki = (n, extra = {}) => ({ ki: { ...none.system.ki, value: n }, ...extra });
    const flaggedKi = n => ki(n, { effects: { slots: { "raging.superiorForKi": true } } });
    check("Will of the Warrior (4) with the Power Up: 4(bT) Ki Points for Raging till the end of your turn; too few, nothing; with Proud "
      + "Heritage (4) the choice, Superior for 6(bT)",
      [[fire(none, will, "power", { data: ki(4 * bT) }).added("ki.value"), fire(none, will, "power", { data: ki(4 * bT) }).queue],
       fire(none, will, "power", { data: ki(4 * bT - 1) }).queue, fire(none, will, "power", { data: flaggedKi(4 * bT) }).queue,
       fire(none, will, "power", { data: flaggedKi(4 * bT) }).added("ki.value")],
      [[-4 * bT, [["enterState", ["raging", 1, "turn"]]]], [], [["enterStateForKi", ["raging", 4 * bT, "turn", "superior", 6 * bT]]], 0]);
    check("Will of the Warrior (5) Constant: knocked through Injured - the Transformation Maneuver for this one; not through Bruised or Critical",
      [fire(none, will, "threshold", { context: { threshold: "injured", from: "bruised" } }).queue,
       fire(none, will, "threshold", { context: { threshold: "bruised", from: "healthy" } }).queue,
       fire(none, will, "threshold", { context: { threshold: "critical", from: "injured" } }).queue, getTrait(will).constant],
      [[["transformationOutOfSequence", ["This"]]], [], [], 5]);
    check("Pride on the Line: the Healing Surge then the Power Up, once an Encounter; Proud Heritage (2)(4) Superior's 2nd ignored and Raging's Ki "
      + "for Superior; (1) Draining lost, [Permanent]; (5) Superior as Raging",
      [fire(none, "saiyan-pride-pride-on-the-line", "transform").queue, passive(none, heritage)["superior.noExtraDamage"] === true,
       passive(none, heritage)["raging.superiorForKi"] === true, getTrait(heritage).aspects, String(getTrait(heritage).permanent),
       getTrait(heritage).superiorAsRaging === true],
      [[["healingSurgeThenPowerUp", []]], true, true, "-Draining", "1", true]);
    // Will of the Warrior (2): Enhanced Save (Cognitive) at 4+ stacks of Battle Born, put together with its own Enhanced Save (Morale); Proud
    // Heritage (1) takes Draining off.
    const prideAt = (n, mastery = 0) => {
      const on = transformation("saiyan-pride", { active: true, mastery });
      const items = [on, ...T.traitFilesFor(prideFile).map(file => traitItem(on, file.id))];
      const parent = new ActorStub({}, { strict: false });
      parent.items = items;
      for (const item of items) item.parent = parent;
      parent.uuid = "Actor.sp";
      const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 }, ...bb(n) },
        { parent, strict: false });
      parent.system = model;
      for (let pass = 0; pass < 2; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
      const aspects = T.aspectsOf(on, parent.items);
      return [aspects.filter(a => a.id === "enhanced-save").flatMap(a => a.params ?? []).join("/"), aspects.some(a => a.id === "draining")];
    };
    const [at3, at4, mastered] = [prideAt(3), prideAt(4), prideAt(0, 1)];
    const partFrom = (slots, key, name) => (slots[key]?.parts ?? []).filter(part => String(part.source ?? "").includes(name)).reduce((sum, part) => sum + (Number(part.value) || 0), 0);
    // Proud Heritage (5): in Superior, the Raging Aspect's Wound - Mastered only; (2) the Superior State's extra Damage off then.
    const prideModel = (mastery, states) => {
      const on = transformation("saiyan-pride", { active: true, mastery });
      const items = [on, ...T.traitFilesFor(prideFile).map(file => traitItem(on, file.id))];
      const parent = new ActorStub({}, { strict: false });
      parent.items = items;
      for (const item of items) item.parent = parent;
      parent.uuid = "Actor.sph";
      const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 }, states },
        { parent, strict: false });
      parent.system = model;
      for (let pass = 0; pass < 2; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
      return model;
    };
    const ragingWound = model => (model.effects.slots.wound?.parts ?? []).filter(part => String(part.sourceId ?? "") === "aspect:raging").reduce((sum, part) => sum + (Number(part.value) || 0), 0);
    const tP = Math.max(1, Number(prideModel(0, {}).tierOfPower) || 1);
    check("Proud Heritage (5): Superior counts as Raging for the Raging Aspect (2(T) Wound) once Mastered, not before; Raging itself either way; "
      + "(2) Superior's extra Damage off once Mastered",
      [ragingWound(prideModel(1, { superior: 1 })), ragingWound(prideModel(0, { superior: 1 })), ragingWound(prideModel(0, { raging: 1 })),
       prideModel(1, {}).effects.slots["superior.noExtraDamage"] === true, prideModel(0, {}).effects.slots["superior.noExtraDamage"] === true],
      [2 * tP, 0, 2 * tP, true, false]);
    // Out of it (held, not in use): only Will of the Warrior (5) holds - [Constant]; no passive of its Traits, in Superior with 6 Battle Born.
    const prideOut = (() => {
      const off = transformation("saiyan-pride", { active: false, mastery: 1 });
      const items = [off, ...T.traitFilesFor(prideFile).map(file => traitItem(off, file.id))];
      const parent = new ActorStub({}, { strict: false });
      parent.items = items;
      for (const item of items) item.parent = parent;
      parent.uuid = "Actor.spo";
      const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 }, ...bb(6),
        states: { superior: 1 } }, { parent, strict: false });
      parent.system = model;
      for (let pass = 0; pass < 2; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
      const s = model.effects.slots;
      return [s["clash.cognitiveTwice"] === true, s["raging.superiorForKi"] === true, s["superior.noExtraDamage"] === true,
        partFrom(s, "steadfast.dice", "Will of the Warrior"), partFrom(s, "dice.extra.category", "Saiyan Superiority"),
        items.filter(each => each.type === "racial").map(each => T.traitStanding(each, items)), T.effectsOutside(getTrait(will))];
    })();
    check("Saiyan Pride held, not in use: none of its passives (in Superior, 6 Battle Born); Will of the Warrior stands Constant, its 5th outside; Proud Heritage [Permanent]; the rest set aside",
      prideOut, [false, false, false, 0, 0, ["aside", "constant", "aside", "permanent"], [5]]);
    check("Will of the Warrior (2): Enhanced Save takes in Cognitive at 4 Battle Born, not 3; Proud Heritage (1) Mastered: no Draining",
      [/cognitive/i.test(String(at3[0])), /cognitive/i.test(String(at4[0])), /morale/i.test(String(at4[0])), at3[1], mastered[1]],
      [false, true, true, true, false]);
    // The Cognitive Save rolled twice: the defending side, answering with Cognitive, against an Opponent - not an Ally, not the one who opened it.
    const CHP = await import(modUrl("chat.mjs"));
    const hadFrom = globalThis.fromUuidSync;
    const person = (id, allies = [], slots = {}) => ({ documentName: "Actor", id, uuid: `Actor.${id}`, type: "character",
      system: { allies, effects: { slots } } });
    const vegeta = person("veg", [], { "clash.cognitiveTwice": true });
    const foe = person("foe");
    const friend = person("fri", ["veg"]);
    const friendlyVeg = person("veg", ["fri"], { "clash.cognitiveTwice": true });
    const people = { "Actor.veg": vegeta, "Actor.foe": foe, "Actor.fri": friend };
    globalThis.fromUuidSync = uuid => people[uuid] ?? null;
    const clashOf = (challenger, save = "cognitive") => ({ challengerUuid: challenger, defenderUuid: "Actor.veg", saves: [save], defenderSave: save });
    let twice;
    try {
      twice = [CHP.cognitiveTwice(vegeta, clashOf("Actor.foe"), "Actor.veg"), CHP.cognitiveTwice(vegeta, clashOf("Actor.foe", "morale"), "Actor.veg"),
        CHP.cognitiveTwice(friendlyVeg, clashOf("Actor.fri"), "Actor.veg"), CHP.cognitiveTwice(vegeta, { ...clashOf("Actor.foe"), defenderUuid: "Actor.foe" }, "Actor.veg"),
        CHP.cognitiveTwice(person("veg"), clashOf("Actor.foe"), "Actor.veg")];
    } finally { globalThis.fromUuidSync = hadFrom; }
    check("Will of the Warrior (1): rolled twice defending an Opponent's Clash with Cognitive - not Morale, not an Ally's, not opening it, not without it",
      twice, [true, false, false, false, false]);
    // Saiyan Superiority (4): every Opponent of the Combat Encounter in the Sphere; every Clash of the group won.
    const hadGame = globalThis.game;
    const combatOf = list => ({ combatants: { contents: list.map(actor => ({ actor })) } });
    const downed = { ...person("dn"), system: { allies: [], defeated: true, effects: { slots: {} } } };
    const foe2 = person("foe2");
    const msg = (group, challenger, defender, extra = {}) => ({ getFlag: () => ({ winEffects: { group, applied: true }, ...extra,
      result: { challenger: { total: challenger }, defender: { total: defender } } }) });
    const g = { id: "g1", size: 2 };
    let every, allWon;
    try {
      globalThis.game = { ...hadGame, combat: combatOf([vegeta, foe, foe2, downed, friend]) };
      friend.system.allies = ["veg"];
      vegeta.system.allies = ["fri"];
      every = [CHP.everyOpponentOfEncounter(vegeta, [foe, foe2]), CHP.everyOpponentOfEncounter(vegeta, [foe]),
        (() => { globalThis.game = { ...hadGame, combat: null }; return CHP.everyOpponentOfEncounter(vegeta, [foe, foe2]); })()];
      const won = { winEffects: { group: g } };
      globalThis.game = { ...hadGame, messages: { contents: [msg(g, 9, 5), msg(g, 8, 3), msg({ id: "other", size: 1 }, 1, 9)] } };
      allWon = [CHP.areaGroupAllWon(won)];
      globalThis.game = { ...hadGame, messages: { contents: [msg(g, 9, 5)] } };
      allWon.push(CHP.areaGroupAllWon(won));
      const unsettled = { getFlag: () => ({ winEffects: { group: g, applied: false }, result: { challenger: { total: 9 }, defender: { total: 1 } } }) };
      globalThis.game = { ...hadGame, messages: { contents: [msg(g, 9, 5), unsettled] } };
      allWon.push(CHP.areaGroupAllWon(won));
      // The last two settled at once: answered once (its challenger looked up once - a stand-in, nobody to answer).
      globalThis.game = { ...hadGame, messages: { contents: [msg(g, 9, 5), msg(g, 8, 3)] } };
      const hadLookup = globalThis.fromUuidSync;
      let looked = 0;
      globalThis.fromUuidSync = uuid => { if (uuid === "Actor.once") looked += 1; return null; };
      const twin = { challengerUuid: "Actor.once", winEffects: { group: g } };
      try { await Promise.all([CHP.areaGroupSettled(twin), CHP.areaGroupSettled(twin)]); await CHP.areaGroupSettled(twin); }
      finally { globalThis.fromUuidSync = hadLookup; }
      allWon.push(looked);
      // One of them lost: nothing answered, its group never taken.
      const lostGroup = { id: "g2", size: 2 };
      globalThis.game = { ...hadGame, messages: { contents: [msg(lostGroup, 9, 5), msg(lostGroup, 3, 8)] } };
      looked = 0;
      globalThis.fromUuidSync = uuid => { if (uuid === "Actor.once") looked += 1; return null; };
      try { await CHP.areaGroupSettled({ challengerUuid: "Actor.once", winEffects: { group: lostGroup } }); }
      finally { globalThis.fromUuidSync = hadLookup; }
      allWon.push(looked);
      globalThis.game = { ...hadGame, messages: { contents: [msg(g, 9, 5), msg(g, 3, 8)] } };
      allWon.push(CHP.areaGroupAllWon(won), CHP.areaGroupAllWon({ winEffects: {} }));
    } finally { globalThis.game = hadGame; vegeta.system.allies = []; }
    check("Saiyan Superiority (4): the Sphere takes in every Opponent not Defeated (an Ally and the Defeated not counted) - one left out, no; "
      + "out of a Combat, no; all of its group won: yes - one still to settle, or one lost, or no group: no",
      [every, allWon], [[true, false, false], [true, false, false, 1, 0, false, false]]);
    const CHS = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("wired: the save Clash's side rolled twice (linked high); the group kept on each Clash of the area; settled, the group checked",
      [CHS.includes('...(cognitiveTwice(actor, clash, uuid) ? { linked: "high", linkedLabel: "Rolled twice, the higher kept" } : {})'),
       CHS.includes("winEffects: { applied: false, conditions, until, lifeLoss, ...(exploitOnLoss ? { exploitOnLoss } : {}), ...(group ? { group } : {}) },"),
       CHS.includes("  await areaGroupSettled({ ...clash, winEffects: { ...clash.winEffects, applied: true } });")
         && CHS.includes("  if (AREA_GROUPS_ANSWERED.has(clash.winEffects.group.id)) return;\n  AREA_GROUPS_ANSWERED.add(clash.winEffects.group.id);\n  const challenger"),
       CHS.includes('if (at() < before) await offerPowerOrTransform(actor, `${use?.name ?? "Healing Surge"} - above a Health Threshold again`, ["power-up"]);'),
       // Only where asked for (`allWon`), and never taken for a Condition; no Surge taken, nothing offered; the card says the roll set aside.
       CHS.includes('const group = (outcomes.includes("allWon") && everyOpponentOfEncounter(actor, others))'),
       CHS.includes('const conditions = outcomes.filter(each => !["halfMight", "fullMight", "turn", "theirTurn", "exploit", "allWon"].includes(each));'),
       CHS.includes("  const used = await lionsHeart(actor);\n  if (used === UNSPENT) return UNSPENT;\n  if (at() < before)"),
       CHS.includes('    if (linkedLabel) kept.lines = [...(kept.lines ?? []), noteLine(`${linkedLabel} (the other: ${dropped?.total ?? "-"})`)];')],
      [true, true, true, true, true, true, true, true]);
    // enterStateForKi: one choice only where the Ki covers it, paid; too little for either, nothing.
    const MRP = await import(modUrl("effects/moments-runtime.mjs"));
    const kiStater = (value) => {
      const a = { name: "Vegeta", uuid: "Actor.kv", isOwner: true, items: [], system: { states: {}, ki: { value } }, flags: {}, written: [] };
      a.getFlag = (scope, key) => a.flags[key];
      a.setFlag = async (scope, key, v) => { a.flags[key] = v; };
      a.update = async changes => {
        a.written.push(changes);
        if ("system.capacity.spent" in changes) a.capacitySpent = changes["system.capacity.spent"];
        if ("system.ki.value" in changes) a.system.ki.value = changes["system.ki.value"];
        if (changes["system.states"]) a.system.states = { ...changes["system.states"] };
      };
      return a;
    };
    const poor = kiStater(5);
    // On its own turn, where "the end of your turn" and "the end of your next turn" count differently.
    const hadCombat = globalThis.game.combat;
    globalThis.game.combat = { started: true, combatant: { actor: { uuid: "Actor.kv" } } };
    const unspent = await MRP.runVerbNamed(poor, "enterStateForKi", ["raging", 4, "turn", "superior", 6]);
    // Its clock as named: till the end of this turn - the same as enterState(raging, 1, turn) writes.
    const plain = kiStater(5);
    await MRP.runVerbNamed(plain, "enterState", ["raging", 1, "turn"]);
    const later = kiStater(5);
    await MRP.runVerbNamed(later, "enterState", ["raging", 1, "next-turn"]);
    globalThis.game.combat = hadCombat;
    const clockOf = a => JSON.stringify(a.written.flatMap(changes => Object.entries(changes)).filter(([key]) => !/ki\.value|capacity|system\.states/.test(key)));
    check("enterStateForKi: the State on the clock named (\"turn\"), as enterState puts it - on its own turn, not the next turn's",
      [clockOf(poor) === clockOf(plain), clockOf(plain).length > 2, clockOf(plain) === clockOf(later)], [true, true, false]);
    const broke = kiStater(3);
    const none2 = await MRP.runVerbNamed(broke, "enterStateForKi", ["raging", 4, "turn", "superior", 6]);
    check("enterStateForKi: Ki for the first only - it, paid (5 to 1) as a script's price (nothing on the Capacity), Raging entered; Ki for "
      + "neither - nothing paid, unspent",
      [poor.system.ki.value, Number(poor.capacitySpent) || 0, Number(poor.system.states.raging) || 0, unspent === MRP.UNSPENT, broke.system.ki.value,
       none2 === MRP.UNSPENT, Number(broke.system.states.raging) || 0],
      [1, 0, 1, false, 3, true, 0]);
    const MRT = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
    check("enterStateForKi pays from the pool picked (payKi), as a script's Ki price - not the Ki alone",
      [MRT.includes("if (chosen[1] && !(await payKi(actor, chosen[1], { capacity: 0, reason: getTrait(chosen[0])?.name ?? chosen[0] }))) return UNSPENT;"),
       MRT.includes(".filter(([state, cost]) => state && (!cost || canPayKi(actor, cost, 0)));")], [true, true]);
  }

  // Each threshold at its edges: 1, 2 and 3 stacks of Divine Battle Born, in and out of Radiant God and of the Line.
  {
    const dbb = n => (n ? { divinebattleborn: { stacks: n, max: 3 } } : {});
    const godAt = (n, extra = {}) => { const s = dsActor({ resources: dbb(n), ...extra }).system.effects.slots;
      return [from(s, "clash.duel", "Battle of Gods"), from(s, "soakValue", "Battle of Gods"), s["maneuver.divine-attack"] === true,
        s["maneuver.divine-counter"] === true, from(s, "strike", "Song of Hope")]; };
    check("Super Saiyan God at 1, 2, 3 stacks: Duel from 1; Soak and Divine Attack from 2; Divine Counter at 3; Song of Hope's Strike a stack each",
      [godAt(1), godAt(2), godAt(3)],
      [[t, 0, false, false, t], [t, t, true, false, 2 * t], [t, t, true, true, 3 * t]]);
    const outside = dsActor({ godOn: false, resources: dbb(3) }).system.effects.slots;
    const outsideRadiant = dsActor({ godOn: false, resources: dbb(3), states: { "radiant-god": 1 } }).system.effects.slots;
    check("Song of Hope (2) out of the Line and of Radiant God: nothing; in Radiant God, out of the Line: 3(T); Radiant God (1)'s Surgency a stack each",
      [from(outside, "strike", "Song of Hope"), from(outsideRadiant, "strike", "Song of Hope"), from(outsideRadiant, "surgency", "Radiant God"),
       from(dsActor({ godOn: false, resources: dbb(1), states: { "radiant-god": 1 } }).system.effects.slots, "surgency", "Radiant God")],
      [0, 3 * t, 3 * t, t]);
    const blueAt = (n, bb = {}, states = {}) => { const s = dsActor({ blueOn: true, blueMastery: 1, resources: { ...dbb(n), ...bb }, states }).system.effects.slots;
      return [from(s, "dice.extra.category", "Blue Saiyan"), from(s, "dice.extra.category", "Breakthrough the Limit"), s["maneuver.blue-saiyan-power-up"] === true,
        add(s, "energyCharges.max"), s["maneuver.breakthrough-the-limit-charge"] === true, from(s, "force.mod", "Tamed Blue Flame")]; };
    check("Super Saiyan Blue: Extra Dice from 2 stacks (Blue Saiyan, Breakthrough); the Power Up Instant at 6 Battle Born (5 not); Energy "
      + "Charges +1 at 3 Battle Born, +2 at 6; Energy Charge Instant and Tamed Blue Flame's FO only in Radiant God",
      [blueAt(1), blueAt(2), blueAt(2, { battlebornstrike: { stacks: 2 }, battleborndodge: { stacks: 1 } }), blueAt(3, { battlebornstrike: { stacks: 2 } }),
       blueAt(3, { battlebornstrike: { stacks: 2 }, battleborndodge: { stacks: 1 } }, { "radiant-god": 1 })],
      [[0, 0, false, 0, false, 0], [1, 1, false, 0, false, 0], [1, 1, false, 1, false, 0], [1, 1, false, 1, false, 0], [1, 1, true, 2, true, t]]);
    const trueAt = n => {
      const tg2 = transformation("true-super-saiyan-god", { active: true });
      const items = [tg2, ...T.traitFilesFor(trueGodFile).map(file => traitItem(tg2, file.id))];
      const parent = new ActorStub({}, { strict: false });
      parent.items = items;
      for (const item of items) item.parent = parent;
      parent.uuid = "Actor.tg2";
      const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 }, resources: dbb(n) },
        { parent, strict: false });
      parent.system = model;
      for (let pass = 0; pass < 2; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
      return from(model.effects.slots, "surgency", "Saiyan God");
    };
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
    const defendAt = n => {
      const { program } = compileEffects(getTrait("super-saiyan-god-red-flame-of-life").script, godOnly.system);
      const scope = { data: { ...godOnly.system, resources: dbb(n) }, errors: [], context: {}, queue: [] };
      const { slots } = collect([{ program, priority: 4, sourceId: "rf", sourceName: "Red Flame of Life", level: 0, stacks: 1, armed: true, available: true }],
        "defending", scope, { mode: "triggered" });
      return slots["defend.free"] === true;
    };
    check("Saiyan God (3)'s Surgency from 2 stacks; Red Flame of Life (3)'s Defend free at 3, not 2",
      [trueAt(1), trueAt(2), defendAt(2), defendAt(3)], [0, t, false, true]);
  }

  // Blue Saiyan (4)'s Options: another Transformation's effect kept while Super Saiyan Blue is in use (an Option's `keepsEffect`).
  const ss1 = transformation("super-saiyan-1");
  const sCells = traitItem(ss1, "super-saiyan-1-s-cells");
  sCells.system.chosen = [{ key: "option", value: "s-cells-super-speed", label: "Super Speed" }];
  const classic = dsActor({ blueOn: true, blueOption: "blue-saiyan-blue-classic", extra: [ss1, sCells] });
  const classicOff = dsActor({ blueOption: "blue-saiyan-blue-classic", extra: [ss1, sCells] });
  check("Blue Classic: S-Cells (3)'s Option kept in Super Saiyan Blue, not out of it; every Option names the Transformation it needs",
    [T.effectsOutside(getTrait("super-saiyan-1-s-cells"), classic.items.find(i => i.flags?.["dbu-ttrpg"]?.sourceId === "super-saiyan-1-s-cells"), classic.items),
     T.effectsOutside(getTrait("super-saiyan-1-s-cells"), classicOff.items.find(i => i.flags?.["dbu-ttrpg"]?.sourceId === "super-saiyan-1-s-cells"), classicOff.items),
     ["classic", "legacy", "defender", "dominance", "class", "power"].map(id => getTrait(`blue-saiyan-blue-${id}`)?.needsTransformation)],
    [[3], [], ["super-saiyan-1", "ancestral-super-saiyan", "future-super-saiyan", "superior-super-saiyan", "xeno-super-saiyan", "all-out-form"]]);

  // Blue Legacy (the owner's link for Ancestral Super Saiyan, 2026-12-21): Origin of the Warrior Race (5) kept in Super Saiyan Blue.
  const assj = transformation("ancestral-super-saiyan");
  const origin = traitItem(assj, "ancestral-super-saiyan-origin-of-the-warrior-race");
  const legacy = dsActor({ blueOn: true, blueOption: "blue-saiyan-blue-legacy", extra: [assj, origin] });
  const legacyOff = dsActor({ blueOption: "blue-saiyan-blue-legacy", extra: [assj, origin] });
  const originIn = actor => actor.items.find(i => i.flags?.["dbu-ttrpg"]?.sourceId === "ancestral-super-saiyan-origin-of-the-warrior-race");
  check("Blue Legacy: Origin of the Warrior Race (5) kept in Super Saiyan Blue, not out of it",
    [T.effectsOutside(getTrait("ancestral-super-saiyan-origin-of-the-warrior-race"), originIn(legacy), legacy.items),
     T.effectsOutside(getTrait("ancestral-super-saiyan-origin-of-the-warrior-race"), originIn(legacyOff), legacyOff.items)], [[5], []]);

  // Blue Class (Xeno Super Saiyan, the owner's link, 2026-12-21): Super Saiyan Class (4) kept in Super Saiyan Blue - its blocks and no other.
  const xeno = transformation("xeno-super-saiyan");
  const superClass = traitItem(xeno, "xeno-super-saiyan-super-saiyan-class");
  const classIn = actor => actor.items.find(i => i.flags?.["dbu-ttrpg"]?.sourceId === "xeno-super-saiyan-super-saiyan-class");
  const blueClass = dsActor({ blueOn: true, blueOption: "blue-saiyan-blue-class", extra: [xeno, superClass] });
  const blueClassOff = dsActor({ blueOption: "blue-saiyan-blue-class", extra: [xeno, superClass] });
  check("Blue Class: Super Saiyan Class (4) kept in Super Saiyan Blue, not out of it",
    [blueClass, blueClassOff].map(actor => T.effectsOutside(getTrait("xeno-super-saiyan-super-saiyan-class"), classIn(actor), actor.items)), [[4], []]);

  // An Option's needed Transformation: itself, or a Variant of it (Future Super Saiyan for Super Saiyan 1); none, not.
  check("an Option's Transformation had: itself or a Variant of it",
    [T.transformationHeld([transformation("super-saiyan-1")], "super-saiyan-1"), T.transformationHeld([transformation("future-super-saiyan")], "super-saiyan-1"),
     T.transformationHeld([transformation("super-saiyan-2")], "super-saiyan-1")], [true, true, false]);

  // Left for real (leftTransformation, on a character that writes): True Ultra Instinct left as Ultra Instinct "Complete" is entered -
  // Kaioken leaves, Autonomous Ultra Instinct (Complete's Linked) stays; Completion of Ultra Instinct (2)'s loss stops above the minimum.
  {
    globalThis.ui ??= { notifications: { info() {}, warn() {} } };
    const plainItem = (id, active) => ({ id: `p${++ids}`, name: T.transformationFile(id).name, type: "transformation", sort: ids, flags: {},
      system: { transformationId: id, active } });
    const writing = (items, system) => {
      const list = [...items];
      list.get = id => list.find(each => each.id === id);
      const flags = {};
      const actor = { name: "Goku", uuid: "Actor.w", isOwner: true, items: list, system, getFlag: (scope, key) => flags[key],
        setFlag: async (scope, key, value) => { flags[key] = value; }, unsetFlag: async (scope, key) => { delete flags[key]; },
        update: async changes => { for (const [key, value] of Object.entries(changes)) foundry.utils.setProperty(actor, key, value); },
        updateEmbeddedDocuments: async (type, updates) => {
          for (const update of updates) {
            const item = list.get(update._id);
            for (const [key, value] of Object.entries(update)) if (key !== "_id") foundry.utils.setProperty(item, key, value);
          }
        } };
      for (const item of list) item.parent = actor;
      return actor;
    };
    const pool = () => ({ life: { value: 50, max: 100, min: 0 }, ki: { value: 50, max: 100 }, effects: { slots: {} }, states: {}, conditions: {},
      resources: {}, timed: [] });
    const trueLeft = plainItem("true-ultra-instinct", false);
    const complete = plainItem("ultra-instinct-complete", true);
    const auiIn = plainItem("autonomous-ultra-instinct", true);
    const kkIn = plainItem("kaioken", true);
    const actor = writing([plainItem("ultra-instinct-sign", false), trueLeft, complete, auiIn, kkIn], pool());
    await T.leftTransformation(actor, trueLeft, { into: complete });
    const below = pool();
    below.life = { value: -20, max: 100, min: -25 };
    below.ki = { value: 10, max: 100 };
    const completeLeft = plainItem("ultra-instinct-complete", false);
    const losing = writing([completeLeft], below);
    await losing.setFlag("dbu-ttrpg", "lossOnLeave", [{ id: "ultra-instinct-complete", part: 4 }, { id: "x", part: 2 }]);
    await T.leftTransformation(losing, completeLeft);
    check("True Ultra Instinct left into Complete: Kaioken left, Autonomous Ultra Instinct kept; Completion (2)'s loss: Life 1 above its "
      + "minimum (-25), Ki 1 above 0 - its debt cleared, another's kept",
      [kkIn.system.active, auiIn.system.active, losing.system.life.value, losing.system.ki.value, losing.getFlag("dbu-ttrpg", "lossOnLeave")],
      [false, true, -24, 1, [{ id: "x", part: 2 }]]);
    // Saiyan God (6)'s Blazing God: left with the Divine Saiyan Line - not into another Stage of it, nor while another of it is in use.
    const lineState = () => ({ ...pool(), states: { "blazing-god": 1 } });
    const lineFlag = [{ state: "blazing-god", line: "divine-saiyan" }];
    const tssgLeft = Object.assign(plainItem("true-super-saiyan-god", false), { update: async () => {} });
    const out = writing([tssgLeft], lineState());
    await out.setFlag("dbu-ttrpg", "statesWhileLine", lineFlag);
    await T.leftTransformation(out, tssgLeft);
    const godLeft = Object.assign(plainItem("super-saiyan-god", false), { update: async () => {} });
    const blueInto = plainItem("super-saiyan-blue", false);
    const up = writing([godLeft, blueInto], lineState());
    await up.setFlag("dbu-ttrpg", "statesWhileLine", lineFlag);
    await T.leftTransformation(up, godLeft, { into: blueInto });
    const godLeft2 = Object.assign(plainItem("super-saiyan-god", false), { update: async () => {} });
    const beside = writing([godLeft2, plainItem("super-saiyan-blue", true)], lineState());
    await beside.setFlag("dbu-ttrpg", "statesWhileLine", lineFlag);
    await T.leftTransformation(beside, godLeft2);
    const kkLeft = Object.assign(plainItem("kaioken", false), { update: async () => {} });
    const other = writing([kkLeft, plainItem("true-super-saiyan-god", true)], lineState());
    await other.setFlag("dbu-ttrpg", "statesWhileLine", lineFlag);
    await T.leftTransformation(other, kkLeft);
    const stateOf = actor => Number(actor.system.states?.["blazing-god"]) || 0;
    // Explosive Fury (5) (the site's, 2026-12-23): Enraged left, no more Raging, every Level of it - and another left takes nothing with it.
    const enragedLeft = Object.assign(plainItem("enraged", false), { update: async () => {} });
    const furyOf = owner => ({ id: "fury", type: "racial", flags: { "dbu-ttrpg": { sourceId: "enraged-explosive-fury" } }, system: { transformation: owner.id } });
    const angry = writing([enragedLeft, furyOf(enragedLeft)], { ...pool(), states: { raging: 3 } });
    await T.leftTransformation(angry, enragedLeft);
    const enragedHeld = plainItem("enraged", false), kaiokenLeft = Object.assign(plainItem("kaioken", false), { update: async () => {} });
    const still = writing([kaiokenLeft, enragedHeld, furyOf(enragedHeld)], { ...pool(), states: { raging: 2 } });
    await T.leftTransformation(still, kaiokenLeft);
    check("Explosive Fury (5): Enraged left, the Raging State left whole - not as another Transformation is left",
      [Number(angry.system.states?.raging) || 0, Number(still.system.states?.raging) || 0], [0, 2]);
    check("a State until the Divine Saiyan Line is left: gone as True Super Saiyan God is left alone; kept into Super Saiyan Blue (not in use yet), "
      + "with another of the Line in use, and as Kaioken is left",
      [[stateOf(out), out.getFlag("dbu-ttrpg", "statesWhileLine")], [stateOf(up), up.getFlag("dbu-ttrpg", "statesWhileLine").length],
       [stateOf(beside), beside.getFlag("dbu-ttrpg", "statesWhileLine").length], [stateOf(other), other.getFlag("dbu-ttrpg", "statesWhileLine").length]],
      [[0, []], [1, 1], [1, 1], [1, 1]]);
  }

  // Run, not read: Red Flame of Life (4)'s Healing for an effect's Ki Surge, Ignited (4)'s two Battle Born (all given back if one is not
  // answered), Radiant God (3)'s Damage Reduction as it hits, Blue Flame of Power (4)'s half the Divine Ki wagered.
  {
    const CHM = await import(modUrl("chat.mjs"));
    const asked = answer => async () => answer;
    const healer = { name: "Goku", system: { effects: { slots: { "surge.kiAsHealing": true } } } };
    const healing = [await CHM.healingInstead(healer, "ki", "", "x", asked("healing")), await CHM.healingInstead(healer, "ki", "", "x", asked("ki")),
      await CHM.healingInstead(healer, "healing", "", "x", asked("healing")), await CHM.healingInstead(healer, "ki", "surge", "x", asked("healing")),
      await CHM.healingInstead({ name: "Goku", system: { effects: { slots: {} } } }, "ki", "", "x", asked("healing"))];
    const spender = () => {
      const actor = { name: "Goku", items: [], system: { resources: { battlebornstrike: { stacks: 2, max: 2 }, battleborndodge: { stacks: 1, max: 2 } },
        effects: { slots: {} } } };
      actor.update = async changes => { if (changes["system.resources"]) actor.system.resources = JSON.parse(JSON.stringify(changes["system.resources"])); };
      return actor;
    };
    const stacks = actor => ["battlebornstrike", "battleborndodge", "divinebattleborn"].map(key => Number(actor.system.resources[key]?.stacks) || 0);
    const paid = spender();
    await CHM.spendBattleBorn(paid, "divine-battle-born", 2, { ask: asked("battlebornstrike") });
    const cancelled = spender();
    let answers = ["battlebornstrike", null];
    await CHM.spendBattleBorn(cancelled, "divine-battle-born", 2, { ask: async () => answers.shift() });
    // For a Healing Surge not to be had this Combat Round: the stack back, its use kept - as the surge verb's own.
    {
      const was = globalThis.game, MRS = await import(modUrl("effects/moments-runtime.mjs")), locked = spender();
      globalThis.game = { ...(was ?? {}), combat: { id: "c", round: 4, started: true } }; globalThis.ui ??= { notifications: { info() {}, warn() {} } };
      Object.assign(locked, { getFlag: (scope, key) => (key === "regenerateLockRound") ? "c:4" : undefined, isOwner: true });
      const said = [await CHM.spendBattleBorn(locked, "healing-surge", 1, { ask: asked("battlebornstrike") }) === MRS.UNSPENT, stacks(locked),
        await MRS.runVerbNamed(locked, "surge", ["healing"]) === MRS.UNSPENT];
      // Beside something else its effect gives (Battle of Gods (5)'s Divine Battle Born), had all the same: its use spent.
      const { compile: compileS } = await import(modUrl("effects/parser.mjs"));
      const using = async lines => { const holder = spender(); Object.assign(holder, { uuid: "Actor.s", isOwner: true, getFlag: locked.getFlag, id: "s" });
        const { program } = compileS(`[triggered/threshold, effect 1]\n${lines}`);
        const entry = { program, priority: 4, sourceId: "S", sourceName: "S", blockId: "S#1", level: 0, stacks: 1, armed: true, available: true };
        return MRS.runPassFor(holder, "threshold", [entry]); };
      said.push((await using("surge(healing);")).declined, (await using("surge(healing);\nstrike += 1;")).declined);
      globalThis.game = was;
      check("... and for a Power Up whose window is closed", fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").includes('if (then === "power-up") return orBack(await ownOutOfSequence(actor, "power-up"));'), true);
      check("a stack of Battle Born for a Healing Surge that cannot be used now: given back, nothing spent", said, [true, [2, 1, 0], true, true, false]);
    }
    // One stack held, two asked: the first spent, none left for the second - given back, nothing gained.
    globalThis.ui ??= { notifications: { info() {}, warn() {} } };
    const short = spender();
    short.system.resources = { battlebornstrike: { stacks: 1, max: 2 } };
    await CHM.spendBattleBorn(short, "divine-battle-born", 2, { ask: asked("battlebornstrike") });
    const hit = CHM.whileHitReductionFor({ name: "T", system: {} }, { slots: { "damageReduction.whileHit": { add: 6, parts: [{ source: "Radiant God" }] } } },
      { result: { targets: [] } }, "T");
    const wager = { wagerFromDivine: true, kiWager: 10, halfDivineWager: true };
    const oddHalf = CHM.halfWagerParts({ system: { effects: { slots: {} } } }, { ...wager, kiWager: 11 }).map(part => part.value);
    const halves = [CHM.halfWagerParts({ system: { effects: { slots: {} } } }, wager),
      CHM.halfWagerParts({ system: { effects: { slots: { "wound.halfDivineWager": true } } } }, wager),
      CHM.halfWagerParts({ system: { effects: { slots: {} } } }, { ...wager, wagerFromDivine: false })].map(parts => parts.map(part => [part.label, part.value]));
    check("run: Healing for an effect's Ki Surge only where asked and answered so; two Battle Born for a Divine one, all given back if one is "
      + "not answered; Damage Reduction while hit, named; half the Divine Ki wagered, once (Cosmic Flow's in its place), none from Ki",
      [healing, stacks(paid), stacks(cancelled), stacks(short), hit, halves, oddHalf],
      [[true, false, false, false, false], [0, 1, 1], [2, 1, 0], [1, 0, 0], { value: 6, label: "Radiant God" },
       [[["Half the Divine Ki wagered", 5]], [["Half the Divine Ki wagered (Cosmic Flow)", 5]], []], [5]]);
  }

  // Radiant God (4)'s lock (`regain.none`): no Life, Ki or Divine Ki Points raised by an update - lowered, yes; Crimson Sacrifice's Life alone.
  {
    const { holdRegains } = await import(modUrl("combat.mjs"));
    const pools = slots => ({ system: { effects: { slots }, life: { value: 10 }, ki: { value: 10 }, divineKi: { value: 10 } } });
    const write = () => ({ system: { life: { value: 15 }, ki: { value: 15 }, divineKi: { value: 5 } } });
    const raiseDivine = () => ({ system: { divineKi: { value: 20 } } });
    const view = changes => [changes.system.life.value, changes.system.ki.value, changes.system.divineKi.value];
    check("Radiant God (4)'s lock: nothing regained (lowering allowed), Divine Ki not raised either; Crimson Sacrifice's: Life alone; none: all of it",
      [view(holdRegains(pools({ "regain.none": true }), write())), holdRegains(pools({ "regain.none": true }), raiseDivine()).system.divineKi.value,
       view(holdRegains(pools({ "life.noRegain": true }), write())), view(holdRegains(pools({}), write()))],
      [[10, 10, 5], 10, [10, 15, 5], [15, 15, 5]]);
  }

  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const CB = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  check("wired: Healing for an effect's Ki Surge, Damage Reduction while hit, nothing regained, half the Divine Ki wagered once, the hit's "
    + "Energy Charges; Born for Battle's Divine Battle Born",
    [CH.includes('const surgeKind = (await healingInstead(actor, forced, viaManeuver, source)) ? "healing" : kind;'),
     CH.includes("const whileHit = (hit || attack.absolute) ? whileHitReductionFor(target, incoming, attack, uuid) : { value: 0, label: \"\" };"),
     CB.includes("    holdRegains(actor, changes);"),
     CH.includes("const once = attack?.wagerFromDivine && attack?.halfDivineWager && !divine;"),
     UM.includes('if (declaring?.slots?.["attack.halfDivineWager"] === true) declared = { ...declared, halfDivineWager: true };'),
     CH.includes("charges: Number(attack.energyCharges) || 0 };"),
     getTrait("born-for-battle").script.includes("gainOneOf(battlebornstrike, battleborndodge, battlebornwound, divinebattleborn);"),
     // Ignited (4)'s two Battle Born paid before the Divine Battle Born is had - all given back if one is not (chat.mjs spendBattleBorn).
     getTrait("super-saiyan-god-ignited-crimson-flame").script.includes("spendBattleBorn(divine-battle-born, 2);")
       && getTrait("true-super-saiyan-god-ignited-divine-embers").script.includes("spendBattleBorn(divine-battle-born, 2);")
       && !getTrait("super-saiyan-god-ignited-crimson-flame").script.includes("divinebattleborn.stacks += 1"),
     CH.includes('if (then === "divine-battle-born") return setResource(actor, "divinebattleborn",')
       && CH.includes("      await giveBack();\n      return UNSPENT;"),
     // Its blocks as many as before (a block's place is its id, which the player's settings are kept under).
     (getTrait("born-for-battle").script.match(/^\[/gm) ?? []).length === 6,
     UM.includes("paid: fromStore ? 0 : Math.max(0, Number(price) || 0),"),
     UM.includes("if (maneuver.powerUp && ((actor.system.resources?.power?.stacks ?? 0) > 0)) {"),
     !getTrait("ultra-instinct-complete-completion-of-ultra-instinct").script.includes("golden-fruit"),
     // Out of sequence too (chat.mjs takeOutOfSequence).
     (CH.match(/paid: fromStore \? 0 : Math\.max\(0, Number\(price\) \|\| 0\),/g) ?? []).length === 1,
     // An Option's Transformation had through a Variant of it too (item-talent-sheet.mjs, transformationHeld).
     fs.readFileSync(path.join(ROOT, "module", "sheets", "item-talent-sheet.mjs"), "utf8")
       .includes("if (!id || !this.item.actor || transformationHeld(this.item.actor.items, id)) return \"\";")],
    Array(15).fill(true));
}

// --- Kaioken, Lightspeed Mode, Doping, Giant Form: what was the table's ---------------------------------------------------------

{
  const ka = transformation("kaioken", { active: true, grade: 2 });
  const kaioken = holding([ka, ...["crimson-sacrifice", "exponential-power"].map(id => traitItem(ka, `kaioken-${id}`))]);
  const ls = transformation("lightspeed-mode", { active: true, grade: 2, mastery: 1 });
  const light = holding([ls, ...["gear-shift", "ftl", "speed-star"].map(id => traitItem(ls, `lightspeed-mode-${id}`))]);
  const dp = transformation("doping", { active: true });
  const doping = holding([dp, traitItem(dp, "doping-dangerous-amplification")]);
  const KS = kaioken.system.effects.slots, LS = light.system.effects.slots, DS = doping.system.effects.slots;
  check("Crimson Sacrifice (1), Exponential Power (1); Gear Shift (2), FTL (4), Speed Star (1); Dangerous Amplification (2)(3): written",
    [KS["life.noRegain"], KS["maneuver.movement-instant"], Number(LS["dice.extra.strike.category"]?.add), Number(LS["dice.extra.dodge.category"]?.add),
     LS["movement.provokes"]?.forbid ?? LS["movement.provokes"], LS["maneuver.movement-or-basic-instant"], DS["lifeOnWound.upToKiCost"], DS["maneuver.amplified-power-up"]],
    [true, true, 2, 2, false, true, true, true]);
  check("the instants: core Special Maneuvers of no Action", ["movement-instant", "movement-or-basic-instant", "amplified-power-up"]
    .map(id => [getTrait(id)?.type, getTrait(id)?.special, Number(getTrait(id)?.actionCost)]), Array(3).fill(["instant", true, 0]));
  const CB = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
  const TM = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
  check("wired: no Life Points regained but by force or Scarlet Multiplier; Power and Payment as it is left",
    [CB.includes('if (!isCharacter(actor) || options.dbuForceUp || options.dbuRegainAnyway) return;'),
     TM.includes('const owed = Array.from(actor.getFlag?.("dbu-ttrpg", "paymentOnLeave") ?? []);')], [true, true]);
  // Scarlet Multiplier (the user's, 2026-11-21): three buttons on the entering card, one used, the others gone; the regain with it.
  {
    const { collectReactive } = await import(modUrl("effects/interpreter.mjs"));
    const { compile } = await import(modUrl("effects/parser.mjs"));
    const ka2 = transformation("kaioken", { active: true, grade: 2 });
    const who = holding([ka2, traitItem(ka2, "kaioken-scarlet-multiplier")], { powerLevel: 6 });
    const script = getTrait("kaioken-scarlet-multiplier").script.replaceAll("$G", "2");
    const { program } = compile(script, who.system);
    const scope = { data: who.system, errors: [], context: {}, queue: [] };
    collectReactive([{ program, priority: 4, sourceId: "sm", sourceName: "Scarlet Multiplier", level: 0, stacks: 1, armed: true, available: true }],
      "transform", scope, { mode: "triggered" });
    const [regain = {}, call = {}] = scope.queue;
    const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("Scarlet Multiplier, ticked on the entering card: 5 x 3(bT) Life and Ki then, and the Power Up, Movement or Basic Attack offered there",
      [regain.verb, regain.args, call.verb, call.args, call.use?.name, CH.includes("if (offer.oneOf && taken.includes(offer.actorUuid)) continue;"),
       CH.includes("return marksBack(await takeOneOf(message, actor, offer.oneOf ?? { id: offer.maneuverId }, offer.grants, offerMark(offer)));"), CH.includes('fireMoment(actor, "transform", { ...transformContext, cardId: card.id });')],
      ["regainAnyway", [15 * Math.max(1, who.system.baseTierOfPower), 15 * Math.max(1, who.system.baseTierOfPower)],
       "offerOneOf", ["power-up", "movement", "basic-attack"], "Scarlet Multiplier", true, true, true]);
    // And every other Triggered/Transform that hands over a Maneuver out of sequence: a button on that card, as it is activated.
    const offersOf = id => (getTrait(id)?.script ?? "").match(/offer(?:Determined)?OneOf\(([^)]*)\)/)?.[1]
      // The Power Up whose use enters a State (the owner's, 2026-12-27).
      ?? ((getTrait(id)?.script ?? "").includes("offerPowerUpInto(superior, start-of-next-turn);") ? "power-up" : "");
    check("the other Burst Limits and Transform effects: their out-of-sequence Maneuvers buttons on the entering card",
      ["enraged-unleashed-rage", "evil-aura-dark-power-rising", "lightspeed-mode-lightspeed-assault", "seething-fury-you-must-die-by-my-hand",
       "full-power-super-saiyan-all-out-super-saiyan", "divinity-unleashed-true-god-of-wisdom"].map(offersOf),
      ["basic-attack", "power-up", "movement", "basic-attack, signature-technique", "power-up", "any-special"]);
    // Giant's Vantage and Unsealed Instinct (the user's, 2026-11-22): built, so they are ticked on the entering card too.
    const queueOf = (traitId, G) => {
      const { program } = compile(getTrait(traitId).script.replaceAll("$G", String(G)), who.system);
      const q = { data: who.system, errors: [], context: {}, queue: [] };
      collectReactive([{ program, priority: 4, sourceId: "x", sourceName: "X", level: 0, stacks: 1, armed: true, available: true }], "transform", q,
        { mode: "triggered" });
      return q.queue.map(call => [call.verb, call.args]);
    };
    const linkedWith = stacks => {
      const ta = transformation("true-angel", { active: true });
      const trait = traitItem(ta, "true-angel-unsealed-instinct");
      const owner = { system: { resources: { unsealed: { stacks } } }, items: [ta, trait] };
      ta.parent = owner; trait.parent = owner;
      return T.aspectsOf(ta, owner.items).find(each => each.id === "linked")?.params ?? null;
    };
    const gn = transformation("great-namekian", { active: true, grade: 2 });
    const vantage = holding([gn, traitItem(gn, "great-namekian-giants-vantage")], { powerLevel: 6 });
    const drOf = actor => (actor.system.effects.slots["damageReduction"]?.parts ?? []).find(part => String(part.source ?? "").includes("Giant's Vantage"));
    check("Giant's Vantage: every other Character Studied; Unsealed Instinct: Autonomous Ultra Instinct entered as Linked, the Aspect while marked",
      [queueOf("great-namekian-giants-vantage", 2), queueOf("true-angel-unsealed-instinct", 1), linkedWith(1), linkedWith(0), drOf(vantage) ?? null,
       fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8").includes('each.flags?.["dbu-ttrpg"]?.whileIn === item.id')],
      [[["expires", ["giantsvantage", "next-turn"]], ["studyAll", []]], [["expires", ["unsealed", "encounter"]], ["enterLinked", ["autonomous-ultra-instinct"]]], ["Autonomous Ultra Instinct"], null, null, true]);
  }
}

// --- Drunken Fist, Feral Fist, Wrathful, Enraged, Seething Fury: what was the table's -------------------------------------------

{
  const df = transformation("drunken-fist", { active: true });
  const drunk = holding([df, ...["power-of-the-bottle", "unpredictable-combat"].map(id => traitItem(df, `drunken-fist-${id}`))]);
  const wr = transformation("wrathful", { active: true, grade: 2 });
  const wrath = holding([wr, traitItem(wr, "wrathful-compressed-oozaru")]);
  const en = transformation("enraged", { active: true, mastery: 1 });
  const rage = holding([en, traitItem(en, "enraged-directed-anger")]);
  const DS = drunk.system.effects.slots;
  check("Unpredictable Combat (2)(3)(6), Power of the Bottle (4); Compressed Oozaru (2); Directed Anger (1): written",
    [Number(DS["critical.rollBonus"]?.add), DS["dodge.botchCritical"], DS["exploit.mayDecline"], DS["stacksOnRoll.toppling"],
     Number(wrath.system.effects.slots["punchingDown.sizeSteps"]?.add), rage.system.effects.slots["conditions.guardDownHidden"]],
    [drunk.system.tierOfPower, true, true, true, 2, true]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("wired: Toppling spent as the attack is made, on its Strike and its Wound; every attack's Damage Category, Punching Down's Size",
    [CH.includes("strikeExtra = [...strikeExtra, topplingPart(actor, spent)];\n      woundExtra = [...woundExtra, topplingPart(actor, spent)];"),
     CH.includes("strikeExtra.push(topplingPart(actor, toppled));\n    woundExtra.push(topplingPart(actor, toppled));"), !CH.includes("attack.damageCategory.all"),
     CH.includes('slots?.["punchingDown.sizeSteps"]?.add')], [true, true, true, true]);
}

// --- Any Counter Maneuver without its Counter Action (counter-maneuver, counter.free) ---------------------------------------------

{
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  check("every Counter Maneuver paid through payCounter - none left paying its Action Cost straight; the Defend with its Option; from the sheet too",
    [(CH.match(/spendActions\(\w+, maneuver\.actionCost \?\? \d, "counter"\)/g) ?? []).length, (CH.match(/payCounter\(/g) ?? []).length >= 21,
     CH.includes("const freed = !free && await counterFree(target, defend0(), 1, { defence: chosen.defence });"),
     UM.includes('await (await import("./chat.mjs")).payCounter(actor, maneuver,')], [0, true, true, true]);
  const C = await import(modUrl("effects/conditions.mjs"));
  const P = await import(modUrl("effects/parser.mjs"));
  const req = P.compile(`[triggered/counter-maneuver]
requires counterManeuver("defend") && defendingWith("crossCounter");
allow counter.free;`).program.blocks[0].requires;
  const holds = context => Boolean(C.evaluate(req, { data: {}, errors: [], context }));
  check("counterManeuver and defendingWith: the Defend with Cross Counter (however written) - not with Direct Hit, not another Maneuver",
    [holds({ maneuverId: "defend", defence: "crossCounter" }), holds({ maneuverId: "defend", defence: "Cross Counter" }),
     holds({ maneuverId: "defend", defence: "directHit" }), holds({ maneuverId: "sudden-stop" })], [true, true, false, false]);
  check("the four that were the table's: Accelerated Growth (3), Frenzied Assault (4), Mind over Monkey (3), Unpredictable Combat (5)",
    ["giant-form-accelerated-growth", "enraged-frenzied-assault", "wrathful-mind-over-monkey", "drunken-fist-unpredictable-combat"]
      .map(id => getTrait(id)?.script.includes("allow counter.free;")), [true, true, true, true]);
  // Automatic, its use was spent on whatever Counter Maneuver came, before counterFree asked for it.
  const free = P.compile("[triggered/counter-maneuver]\nallow counter.free;").program.blocks[0].statements[0];
  const CT = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const held = CT.slice(CT.indexOf("export async function answerCounter("), CT.indexOf("export function counterUsed("));
  check("what makes a Counter Maneuver free is not held for its duration: answered as it is paid",
    [free.allow, free.what, held.includes('statement.allow && ["counter.free", "counter.determined"].includes(statement.what)')], [true, "counter.free", true]);
}

// --- Found reviewing the Awakenings and Enhancements (2026-12-26) -----------------------------------------------------------------------
{
  const level = (id, grade, trait, aspect) => {
    const item = transformation(id, { active: true, grade, mastery: trait ? 1 : 0 });
    return T.combineAspects({ items: [item, ...(trait ? [traitItem(item, trait)] : [])] }).find(each => each.id === aspect)?.level ?? 0;
  };
  check("Growth past its 3 levels where the Mastery Trait lets it (aspectMax): Giant Form's and Great Namekian's 4th Grade", [
    level("giant-form", 4, "", "growth"), level("giant-form", 4, "giant-form-super-giant-form", "growth"), level("great-namekian", 4, "great-namekian-dragon-sized", "growth")], [3, 4, 4]);
  const giant = transformation("giant-form", { active: true, grade: 4, mastery: 1 });
  check("and the Size with it: Colossal", holding([giant, traitItem(giant, "giant-form-super-giant-form")]).system.effects.slots["size.growth.colossal"], true);
  check("FTL (1): Heartbeat (LV2) from the 2nd Grade, not in the 1st", [level("lightspeed-mode", 1, "lightspeed-mode-ftl", "heartbeat"), level("lightspeed-mode", 2, "lightspeed-mode-ftl", "heartbeat")], [0, 2]);
  const tide = transformation("unbreaking-tide", { active: true });
  const reduction = resources => Number(holding([tide, traitItem(tide, "unbreaking-tide-super-armor")], { resources }).system.effects.slots.damageReduction?.add) || 0;
  check("Super Armor (4): the TE Bonus, 1(T) more with You Can't Win", reduction({ cantwin: { stacks: 1 } }), 2 * reduction({}));
  const TUSE = await import(modUrl("technique-use.mjs"));
  const inStance = (chosen, conditions = {}) => Boolean(TUSE.whyNotTechnique(holding([], { conditions }), { id: "t", itemId: "t", name: "Tech", advantages: ["restricted-stance"],
    featureChoices: { "restricted-stance": chosen } }));
  check("Restricted - Stance: in none, in it, its name as typed before there was a list, in another", [inStance("flame-stance"), inStance("flame-stance", { "flame-stance": 1 }),
    inStance("Flame", { "flame-stance": 1 }), inStance("wind-stance", { "flame-stance": 1 })], [true, false, false, true]);
  const script = id => String(getTrait(id)?.script ?? "");
  check("Quick Foe (4)(6): not of the Round's Movements, once a Turn; Break Free uncounted. Incessant Monologue (4)(5): as if 2 Actions, the use given back", [
    script("archetypal-speedster-quick-foe").includes("maneuverOutOfSequence(movement, uncounted, each-turn);"), script("archetypal-speedster-quick-foe").includes("maneuverOutOfSequence(break-free, uncounted);"),
    script("dramatic-antagonist-incessant-monologue").includes("recoveryAsIf(2);"), script("dramatic-antagonist-incessant-monologue").includes("useBack(sinful-soliloquy);")], [true, true, true, true]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), RT = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  check("carried out: the limit neither asked nor counted, the use taken off the list, Hero's stack once the Power Up is made", [
    CH.includes("const maneuver = (how && uncounted) ? { ...how, usageLimit: null } : how;"), CH.includes("export async function useBack(actor, id) {"),
    CH.includes('if (!await ownOutOfSequence(actor, "power-up")) return UNSPENT;\n  const held =') || CH.includes('if (!await ownOutOfSequence(actor, "power-up")) return UNSPENT;\r\n  const held ='),
    RT.includes('case "useBack":') && RT.includes('case "powerUpWithMore":')], [true, true, true, true]);
}

// --- Found reviewing, the second pass (2026-12-26) ------------------------------------------------------------------------------------
{
  const RT = await import(modUrl("effects/moments-runtime.mjs"));
  const actions = (standard, spent, gained = 0) => ({ system: { actions: { standard }, actionsSpent: { standard: spent, gained } } });
  check("an Action gained: one fewer spent, or one more where none was", [RT.actionsLeftChanges(actions(3, 2), 2), RT.actionsLeftChanges(actions(3, 0), 4), RT.actionsLeftChanges(actions(4, 0, 1), 5),
    RT.actionsLeftChanges(actions(3, 1), 0)], [{ "system.actionsSpent.standard": 1 }, { "system.actionsSpent.standard": 0, "system.actionsSpent.gained": 1 },
    { "system.actionsSpent.standard": 0, "system.actionsSpent.gained": 2 }, { "system.actionsSpent.standard": 3 }]);
  check("and had this Round", holding([], { actionsSpent: { standard: 0, gained: 1 } }).system.actions.standard - holding([]).system.actions.standard, 1);
  const greater = over => JSON.stringify(holding([], over).system.effects.slots["combatRolls.dice"] ?? "").includes("Superior");
  check("Superior (1) given up while suffering from Impediment - not one Plastered ignores already", [greater({ states: { superior: 1 } }),
    greater({ states: { superior: 1 }, conditions: { impediment: 1 } }), greater({ states: { superior: 1, drunk: 2 }, conditions: { impediment: 1 } })], [true, false, true]);
  check("You are Unnatural: forbidden, as its readers ask", ["majin-genes", "ghost", "mummy", "vampire", "undead-survival", "life-support", "rubbery-body", "construct", "lifeless-weapon"]
    .map(id => /forbid unnatural;/.test(getTrait(id)?.script ?? "")), Array(9).fill(true));
  // "Return to your Normal State" is out of the Enhancement and the Form, not out of the States (2026-12-27).
  check("Stress Exhaustion leaves no State: a failed Stress Test leaves the Transformations, the sheet's tick too", [getTrait("stress-exhaustion").script.includes("leaveState("),
    fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8").includes("returnToNormal(this.actor);")], [false, true]);
  check("Villainous Boast a Morale Clash; Widespread Destruction's attack with its Energy Charge", [getTrait("villainous-boast")?.script.includes("areaClash(morale, destructive, shaken, broken);"),
    getTrait("meteor-striker-widespread-destruction")?.script.includes("offerChargedOneOf(1, basic-attack, signature-technique);")], [true, true]);
  {
    const T2 = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8"), CH2 = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("God Ki's and Innate State's States with one put in use by no Transformation Maneuver: Heartbeat's, left with it, and one entered Linked",
      [T2.includes("if (!graded) await enterAspectStates(actor, item, by);"), CH2.includes("await T.enterAspectStates(actor, linked);")], [true, true]);
  }
  check("Stress Exhaustion halves the Ki Points with Ki Multiplier as it was when gained", [/if \(benefitingKiMultiplier\) \{\s*ki\.value = floor\(ki\.value \/ 2\);/.test(getTrait("stress-exhaustion").script),
    fs.readFileSync(path.join(ROOT, "module", "conditions.mjs"), "utf8").includes("options.dbuKiMultiplied = kiMultipliedNow(actor);")], [true, true]);
  const REG = await import(modUrl("effects/registry.mjs"));
  const under = (felt, high = 0) => REG.weatherReaches({ items: [], system: { battlefield: { highEnvironment: high, weather: { id: "storm-weather", tier: 3, felt } } } });
  check("a Battle Weather felt as Tier 0 reaches nobody, lightning too", [under(3), under(1), under(0)], [true, true, false]);
  // People of the Spirit (1): a stack outside the Limit, without its Attribute Modifier Bonus.
  const spirit = (stacks, given) => { const item = transformation("spirit-control", { stacks }); const who = holding([item, ...(given ? [{ id: "ps", name: "x", type: "racial", flags: { "dbu-ttrpg": { sourceId: "people-of-the-spirit" } }, system: {} }] : [])]);
    return [T.awakeningCount(who).lesser, T.bonusesOf(item).agility?.coefficient ?? 0]; };
  check("a stack of Spirit Control given by a Trait: not in the Awakening Limit, no Attribute Modifier Bonus", [spirit(1, false), spirit(1, true), spirit(2, true)], [[1, 1], [0, 0], [1, 1]]);
  const MAN = await import(modUrl("maneuvers.mjs"));
  const tool = (equipped, element = "elementalFire") => ({ system: { effects: { slots: {} } }, items: [{ type: "gear", system: { equipped, crafted: { kind: "weapon", category: "elemental-tool", element } } }] });
  check("an Elemental Tool wielded: its Element Favored", [MAN.favoredElement(tool(true), "elementalFire"), MAN.favoredElement(tool(false), "elementalFire"), MAN.favoredElement(tool(true), "elementalIce")], [true, false, false]);
  check("Transforming Demon gives Super Demon, the Performance Enhancer enters Doping, a Smart Buddy gives Research", [getTrait("transforming-demon").grantsTransformation,
    getTrait("performance-enhancer").consumeTransformation, getTrait("smart-buddy").grantsAdventuring].map(String), ["super-demon", "doping", "research"]);
  // DNA Absorption (2): a DNA Copy's Attribute Scores as they were kept, nobody asked for them.
  const absorbed = transformation("absorption", {});
  const copyOf = { uuid: "Actor.gone", name: "Cell", temporary: true, dna: true, scores: { agility: 9, force: 8, tenacity: 7, insight: 1 } };
  absorbed.parent = { getFlag: (scope, key) => (key === "absorbedWith") ? [copyOf] : undefined, items: [absorbed], system: {} };
  check("a stack of Absorption with a DNA Copy: +1 in its three highest", Object.keys(T.bonusesOf(absorbed)).sort(), ["agility", "force", "tenacity"]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), MN = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  check("what paid a Maneuver before is forgotten as it is paid anew; Combat Recovery as if, on the card to come", [MN.includes("DIVINE_PAID.delete(paidKey);") && MN.includes("forgetVehiclePaid(paidKey);"),
    CH.includes("if (!own && (await import(\"./effects/moments-runtime.mjs\")).holdOffers([offer])) return;")], [true, true]);
}

// --- Time Power: what was the table's -------------------------------------------------------------------------------------------

{
  const tp = transformation("time-power", { active: true, mastery: 1 });
  const actor = holding([tp, ...["time-control", "the-frozen-time", "dominion-over-time", "time-has-stopped"].map(id => traitItem(tp, `time-power-${id}`))]);
  const S = actor.system.effects.slots;
  const TT = actor.system.tierOfPower;
  check("Time Control (1)(3), The Frozen Time (1)(3), Dominion Over Time (2)(3): written",
    [S["profile.time"], S["multiProfile.time"], Number(S["combatRolls.vsSlowed"]?.add), Number(S["timeFreeze.extraAction"]?.add),
     Number(S["time-seal.kiCost"]?.add), Number(S["time-reversion.kiCost"]?.add), S["multiProfile.timeMore"]],
    [true, true, TT, 1, -2 * TT, -2 * TT, true]);
  const M = await import(modUrl("maneuvers.mjs"));
  check("the Time Profile: All Foundations, Standard, 10(T), given by an effect, Slowed and Guard Down on Damage",
    [M.PROFILES.time?.kiCostPerTier, M.PROFILES.time?.damageCategory, M.PROFILES.time?.accessSlot, M.PROFILES.time?.onDamage?.map(each => each.condition)],
    [10, "standard", "profile.time", ["slowed", "guard-down"]]);
  // A Profile an effect gives - Time, Glass - in no list of one without it (the user's, 2026-12-03): Multi-Profile's second, a choice
  // of a Profile (an Advantage's, Profile Focus's, Unique Technique's), Karmic Assault's, Flexible Technique's, God Strike's, a Buddy's.
  {
    const TQ = await import(modUrl("technique.mjs"));
    const listed = who => TQ.featureChoiceOptions({ choose: "profile" }, { actor: who }).map(([id]) => id);
    const bare = holding([]);
    check("Time and Glass offered only to whoever has them: Time Power's holder sees Time and not Glass, one without either sees neither",
      [[listed(actor).includes("time"), listed(actor).includes("glass")], [listed(bare).includes("time"), listed(bare).includes("glass")],
       listed(bare).includes("beam"), M.profileOpen(actor, "time"), M.profileOpen(bare, "time")],
      [[true, false], [false, false], true, true, false]);
    const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
    const UM = read("module", "use-maneuver.mjs"), RC = read("module", "racial.mjs"), IS = read("module", "sheets", "item-maneuver-sheet.mjs"),
      CS = read("module", "sheets", "actor-character-sheet.mjs");
    check("every other list of Profiles asks profileOpen too - a chosen one kept on a sheet",
      [(RC.match(/profile\.foundations\.includes\(foundation\)\) && profileOpen\(actor, key\)\)/g) ?? []).length,
       UM.includes("const seconds = Object.entries(PROFILES).filter(([id]) => (id !== declared.profile) && profileOpen(actor, id))"),
       UM.includes("profile.foundations.includes(declared.foundation) && profileOpen(actor, id))"),
       UM.includes("const profile = await askGodStrikeProfile(maneuver, actor);"),
       IS.includes(".filter(([value]) => (value === sig.secondProfile) || profileOpen(actor, value))"),
       // God Strike's on its Options tab now (maneuver-options.mjs, 2026-12-19).
       read("module", "maneuver-options.mjs").includes(".filter(([key]) => (key === value) || profileOpen(item.actor, key))"),
       (CS.match(/Object\.entries\(PROFILES\)\.filter\(\(\[id\]\) => profileOpen\(actor, id\)\)/g) ?? []).length],
      [2, true, true, true, true, true, 2]);
  }
  check("Time Seal and Time Reversion: given by Time Control, 2 Actions / 2 Counter Actions, 12(T), once an Encounter",
    [getTrait("time-power-time-control").grantsUnique, ["time-seal", "time-reversion"].map(id => [getTrait(id)?.type, Number(getTrait(id)?.actionCost),
      Number(getTrait(id)?.kiCostPerTier), getTrait(id)?.usageLimit])],
    [["time-seal", "time-reversion"], [["standard", 2, 12, "1/encounter"], ["counter", 2, 12, "1/encounter"]]]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("wired: a Profile's Conditions on Damage, Slowed's Combat Rolls, the Frozen Turn's Actions, the tally and the reversion, Time Freeze free",
    [CH.includes("for (const rider of PROFILES[id]?.onDamage ?? [])"), CH.includes('slots?.["combatRolls.vsSlowed"]'),
     CH.includes('slots?.["timeFreeze.extraAction"]?.add'), CH.includes("if (clash.winEffects.tally) return settleTally(message, clash, challenger, target);"),
     CH.includes("if (clash.winEffects.revert) return settleReversion(message, clash, challenger);"), CH.includes("export async function freeUnique(actor, id)")],
    Array(6).fill(true));
}

// --- Ki past the Maximum, Crimson Sacrifice (5), Golden Beast (2)(5) -------------------------------------------------------------

{
  const legendary = transformation("legendary-evolved", { active: true });
  const ss1 = transformation("super-saiyan-1", { active: true, mastery: 1 });
  const over = holding([ss1, legendary, traitItem(legendary, "legendary-evolved-unlimited-power")]);
  const plain = holding([ss1]);
  check("Unlimited Power (4): no Ki ceiling in it; the Maximum outside", [over.system.ki.ceiling > over.system.ki.max * 100, plain.system.ki.ceiling],
    [true, plain.system.ki.max]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("Ki regained held to the ceiling, not the Maximum, everywhere it is regained", [(CH.match(/ki\??\.ceiling \?\?/g) ?? []).length >= 30,
    fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8").includes("cap: a => a.system.ki.ceiling ?? a.system.ki.max")], [true, true]);
  const cs = getTrait("kaioken-crimson-sacrifice").script;
  check("Crimson Sacrifice (5): the Kaioken Dice again and G(T), on an Ultimate as it is declared",
    [cs.includes("requires usingUltimate;"), cs.includes("attack.strikeDice += 1d4;"), cs.includes("attack.woundAdd += $G * 1(T);"),
     CH.includes("...((momentDice && !reflecting) ? { momentDice } : {}),"), CH.includes("...(attack?.momentDice?.strike ?? []).map(die =>")],
    [true, true, true, true, true]);
  const go = transformation("golden-oozaru", { active: true });
  const ooz = transformation("oozaru", { active: true });
  const golden = holding([ooz, go, traitItem(go, "golden-oozaru-golden-beast")]);
  golden.system.states = { ...(golden.system.states ?? {}), raging: 1 };
  const raging = holding([ooz, go, traitItem(go, "golden-oozaru-golden-beast")]);
  check("Golden Beast (2): Colossal for Punching Down only in the Raging or Superior State; (5) wired, worked out as the Wound is rolled",
    [golden.system.effects.slots["punchingDown.asColossal"] ?? false, CH.includes("+ colossalSteps(attacker)"),
     CH.includes("const sizeWound = attack.punchSizes ? punchSizesWound(attacker,")], [false, true, true]);
}

// --- Superior Super Saiyan: a Variant of Super Saiyan 1, and Multiple per Stage ---------------------------------------------------

{
  const T2 = await import(modUrl("transformations.mjs"));
  const file = T2.transformationFile("superior-super-saiyan");
  check("Superior Super Saiyan: Stage 1 of Super Saiyan, a Variant of Super Saiyan 1 - its Traits Crazed Battle Lust (in S-Cells' place), Golden "
    + "Power inherited, its own Mastery Trait; Golden Power in its text",
    [T2.kindOf(file), file.line, Number(file.stage), file.variantOf, T2.traitFilesFor(file).map(t => t.name),
     String(file.text).includes("Golden Power (from Super Saiyan 1, inherited as its Variant)")],
    ["form", "super-saiyan", 1, "super-saiyan-1", ["Crazed Battle Lust", "Golden Power", "Realized Superiority"], true]);
  const sup = transformation("superior-super-saiyan", { active: true });
  const actor = holding([sup, traitItem(sup, "superior-super-saiyan-crazed-battle-lust")]);
  check("Crazed Battle Lust: compiled, applying", [getTrait("superior-super-saiyan-crazed-battle-lust").script.includes("attack.woundAdd += floor(surgency / 2);"),
    Object.keys(actor.system.effects.slots).length > 0], [true, true]);
  // Multiple per Stage: in Super Saiyan 2, only the Stage 1 chosen is inherited.
  const one = transformation("super-saiyan-1");
  const other = transformation("superior-super-saiyan");
  const two = transformation("super-saiyan-2", { active: true });
  const ssTraits = [traitItem(one, "super-saiyan-1-golden-power"), traitItem(other, "superior-super-saiyan-crazed-battle-lust")];
  const items = [one, other, two, ...ssTraits];
  const asideOf = list => ssTraits.map(trait => T2.transformationTraitAside(trait, list) || "applies");
  const defaultPick = asideOf(items);
  two.system.choices = [{ key: "choice:inherit1", value: other.id }];
  const chosen = asideOf(items);
  check("Multiple per Stage: Super Saiyan 2 inherits one Stage 1 - the first had, or the one its row chose", [defaultPick, chosen],
    [["applies", "outside"], ["outside", "applies"]]);
}

// --- Time-Skipper (added 2026-11-21) --------------------------------------------------------------------------------------------

{
  const T2 = await import(modUrl("transformations.mjs"));
  const file = T2.transformationFile("time-skipper");
  check("Time-Skipper: a Greater Awakening of the Mind, 1 Stack, 3+; Beyond the Time giving Time-Skip",
    [T2.kindOf(file), file.subtype, file.origin, Number(file.maxStacks), file.tier, getTrait("time-skipper-beyond-the-time")?.grantsUnique],
    ["awakening", "greater", "mind", 1, "3+", "time-skip"]);
  const ts = transformation("time-skipper", { stacks: 1 });
  const actor = holding([ts, traitItem(ts, "time-skipper-beyond-the-time")]);
  const S = actor.system.effects.slots;
  check("Beyond the Time (4)(5)(6): written", [S["timeSkip.freeVsLower"], S["timeSkip.anySquare"], S["timeSkip.lethal"]], [true, true, true]);
  check("Time-Skip: an Instant, 4(T), once a Round; its six Advancements, Barrage From Time a use more",
    [getTrait("time-skip")?.type, Number(getTrait("time-skip")?.kiCostPerTier), getTrait("time-skip")?.usageLimit,
     ["imperceptible-strike", "barrage-from-time", "time-to-make-the-donuts", "walk-through-time", "time-shift", "time-restraint"].map(id => getTrait(id)?.advancement),
     Number(getTrait("barrage-from-time")?.extraUses)], ["instant", 4, "1/round", Array(6).fill(true), 1]);
  check("Tides of Time, Time Lag, Time Prison: Special Maneuvers; Lagged a status, not a Combat Condition",
    [["tides-of-time", "time-lag", "time-prison"].map(id => [getTrait(id)?.special, getTrait(id)?.type]), getTrait("lagged")?.combatCondition],
    [[[true, "counter"], [true, "standard"], [true, "outOfSequence"]], false]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const TU = fs.readFileSync(path.join(ROOT, "module", "technique-use.mjs"), "utf8");
  check("wired: Time-Skip, a Category locked, Tides of Time on the card and its Ki, the holds paid each turn, Time-Skipped only through it",
    [CH.includes("export async function timeSkip(actor, context = {})"), CH.includes("if (attack.categoryLocked) {"),
     CH.includes('return rewriteBranch(message, actor.uuid, () => ({ tides: "done", damageToKi: true }));'), CH.includes("if (tidesKi) absorbed = (Number(absorbed) || 0) + tidesKi;"),
     fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8").includes("timeHoldsUpkeep(actor);"),
     TU.includes('if (has(technique, "time-skipped") && (via !== "time-skip"))')], Array(6).fill(true));
  const UM2 = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  check("the user's three (2026-11-21): a Technique through Time-Skip carries its extras; Time Lag lost offers the Exploit; free of Pinned, out of the Cage",
    [CH.includes('useTechnique(actor, pick.slice(10), { via: "time-skip", outOfSequence: true, extras })'),
     UM2.includes("if (techniqueExtras) maneuver = { ...maneuver, ...techniqueExtras };"), UM2.includes("techniqueExtras: extras, exploit, portal });"),
     CH.includes('exploitOnLoss: "time-lag"'), CH.includes("if (clash.winEffects.exploitOnLoss) {"),
     CH.includes("export async function escapeTimeHolds(prisoner) {"),
     fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8").includes('(await import("./chat.mjs")).escapeTimeHolds(actor);')], Array(7).fill(true));
}

// --- "1/2 (rounded up) of G(T)": half of G x T, not half of G times T (the user's report, 2026-11-21) ----------------------------

{
  const woundOf = (grade, powerLevel) => {
    const ka = transformation("kaioken", { active: true, grade });
    const who = holding([ka, traitItem(ka, "kaioken-exponential-power")], { powerLevel });
    const part = (who.system.effects.slots["wound"]?.parts ?? []).find(each => String(each.source ?? "").includes("Exponential Power"));
    return [who.system.tierOfPower, Number(part?.value) || 0];
  };
  // Tier 2 (Power Level 5-9), Grade 1: G(T) 2, half 1. Grade 3: 6, half 3. Tier 3 (Level 10), Grade 1: 3, half rounded up 2.
  check("Exponential Power (2): 1/2 (rounded up) of G(T)", [woundOf(1, 6), woundOf(3, 6), woundOf(1, 12)], [[2, 1], [2, 3], [3, 2]]);
  check("and the others written the same way: Super Giant Form (3), FTL (2), Overwhelming Mutant (1), Need for Revenge (3)",
    [getTrait("giant-form-super-giant-form").script.includes("ceil($G * 1(T) / 2)"), getTrait("lightspeed-mode-ftl").script.includes("ceil($G * 1(T) / 2)"),
     getTrait("heavy-suppression-overwhelming-mutant").script.includes("floor($S * 1(T) / 2)"), getTrait("need-for-revenge").script.includes("floor(spite.stacks * 1(T) / 2)")],
    [true, true, true, true]);
}

// --- Ascended Signature given for one use (Quick to Master (2), Earthling-Raised (3)): asked after the window that gives it (2026-11-26)
{
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  const at = UM.indexOf("const asked = await askTechniqueDeclaration(actor, maneuver, declared, targetActor, { preset: declared.windowPicks?.technique });");
  const next = UM.slice(at, at + 4200);
  // Asked in the attack window's Options now (the user's, 2026-12-04; attack-window.mjs) - here only where no window asked it.
  check("an Ascended Signature picked at declaration is asked then: Ascend makes it an Ultimate",
    [at > 0, next.includes('(declared.advantages ?? []).includes("ascended-signature")'),
     next.includes("maneuver = { ...maneuver, ultimate: true, ascended: true };"),
     next.includes("const assaulted = await karmicAssault(actor, maneuver, declared, declared.windowPicks?.multi?.karmic);"),
     next.includes('["giga-flare", "super-combination"].includes(declared.karmicAssault)')], [true, true, true, true, true]);
}

// --- Boiling Rage (the user's link, 2026-11-26): a Variant of Enraged, Scalding Assault in Frenzied Assault's place ---------------
{
  const file = T.transformationFile("boiling-rage");
  const br = transformation("boiling-rage", { active: true, mastery: 1 });
  const armoredAt = level => {
    const trait = traitItem(br, "boiling-rage-simmering-temper");
    const owner = { system: { states: { raging: level } }, items: [br, trait] };
    br.parent = owner; trait.parent = owner;
    return T.aspectsOf(br, owner.items).some(each => each.id === "armored");
  };
  const scripts = ["boiling-rage-scalding-assault", "boiling-rage-vigorous-boil", "boiling-rage-simmering-temper"].map(id => getTrait(id)?.script ?? "");
  const MN = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("Boiling Rage: an Enhancement, Variant of Enraged, Any race, Steaming Fury; its three Traits; Armored in Apoplectic",
    [T.kindOf(file), file.variantOf, file.racial, file.tier, Number(file.stress), getTrait("boiling-rage-scalding-assault")?.replaces,
     getTrait("boiling-rage-vigorous-boil")?.slot, getTrait("boiling-rage-simmering-temper")?.slot, armoredAt(3), armoredAt(2)],
    ["enhancement", "enraged", "Any", "1+", 10, "Frenzied Assault", "burst", "mastery", true, false]);
  check("and its effects written: Wound vs the Obscured, Surgency by Raging, Life on its rise, Life on the Wound, Steam, Life wagers",
    [scripts[0].includes("wound.vsObscured += 2(T);"), scripts[0].includes("surgency += states.raging * 1(T);"),
     scripts[0].includes("[triggered/state-level/raging, 1/round, effect 5]"), scripts[0].includes("allow lifeOnWound.upToSurgency;"),
     scripts[1].includes("steamCloud(\"destructive\");"), scripts[2].includes("allow wager.anyFromLife;"),
     MN.includes('const anyLife = actor?.system?.effects?.slots?.["wager.anyFromLife"] === true;'),
     CH.includes('qualitiesSuffered(target).includes("obscured")'), CH.includes('"lifeOnWound.upToSurgency"] === true')],
    Array(9).fill(true));
  // (1) and Steaming Fury (3) one and the same limit (the user's, 2026-11-26).
  const { usesLeft } = await import(modUrl("effects/registry.mjs"));
  const spent = { system: { talentUses: { round: ["sf#2"], encounter: ["sf#2", "sf#2"] } } };
  const block = { index: 0, budget: { round: 1, encounter: 3 } };
  check("Scalding Assault (1) shares Steaming Fury (3)'s uses: spent by either, gone for both",
    [getTrait("boiling-rage-scalding-assault")?.sharesUses, usesLeft(spent, "sa", block, [], ["sa#0", "sf#2"]).available,
     usesLeft(spent, "sa", block, [], []).available, usesLeft(spent, "sa", block, [], ["sa#0", "sf#2"]).encounter],
    ["1 = steaming-fury 3", false, true, 1]);
}

// --- Steel Frame (the user's link, 2026-11-26): a Lesser Awakening of the Body, 1 Stack, TE +2 ------------------------------------
{
  const file = T.transformationFile("steel-frame");
  const sf = transformation("steel-frame", { stacks: 1 });
  const steel = holding([sf, traitItem(sf, "steel-frame-hard-as-steel")]);
  const plain = holding([]);
  const S = steel.system.effects.slots;
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("Steel Frame: Lesser, Body, 1 Stack; TE +2; Racial Life Modifier +2, Damage Reduction 1(T), Corporeal for Cognitive, Direct Hit's Category",
    [T.kindOf(file), file.subtype, file.origin, Number(file.maxStacks), T.bonusWritten(T.bonusesOf(sf).tenacity),
     steel.system.racialLifeModifier - plain.system.racialLifeModifier, steel.system.damageReduction - plain.system.damageReduction,
     S["clash.corporealForCognitive"], getTrait("steel-frame-hard-as-steel").script.includes("[triggered/direct-hit, 1/round, chosen, effect 5]"),
     CH.includes('(defender?.system?.effects?.slots?.["clash.corporealForCognitive"] === true) && challenger && areOpponents(defender, challenger)')],
    ["awakening", "lesser", "body", 1, "2", 2, steel.system.tierOfPower, true, true, true]);
  // Ticked in Respond, the box above shows the Category it leaves (the user's, 2026-11-26): its Direct Hit step read as settled.
  const { reactiveFor } = await import(modUrl("effects/registry.mjs"));
  const { collectReactive, applySlot } = await import(modUrl("effects/interpreter.mjs"));
  const step = reactiveFor(steel).filter(entry => entry.program.blocks[0].moment === "direct-hit").map(entry => applySlot(collectReactive([{ ...entry, armed: true }],
    "direct-hit", { data: steel.system, errors: [], context: {}, queue: [] }).slots, "incoming.damage.category.shift", 0));
  check("Hard as Steel (5) ticked in Respond: the Direct Hit box one Category lower (chat.mjs directHitStep, categorySteps, damageWith)",
    [step, CH.includes('const { slots } = collectReactive([{ ...entry, armed: true }], "direct-hit", scope);'),
     CH.includes(".reduce((sum, input) => sum + (Number(entry.categorySteps?.[input.value]) || 0), 0) : 0) - (evilLower ? 1 : 0);"),
     CH.includes("const result = ((steps || evilGuard) && roll.damageWith) ? roll.damageWith(key, balanced, steps, evilGuard) : (balanced ? roll[key].balanced : roll[key]);")],
    [[-1], true, true, true]);
}

// --- Super Kaioken (the user's link, 2026-11-26): a Special Enhancement, Initial Enhancement Kaioken, 3 Grades ------------------------
{
  const sk = transformation("super-kaioken", { active: true, grade: 3 });
  const ssj = transformation("super-saiyan-1", { active: true });
  const with3 = holding([ssj, sk, ...T.traitFilesFor(T.transformationFile("super-kaioken")).map(t => traitItem(sk, t.id))]);
  const alone = holding([transformation("super-kaioken", { active: true })]);
  const TM = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
  check("Super Kaioken: Grade 3 AG/FO/MA 3(T), Extra Dice 2 Categories up, Signature Wound G(T); counts as Kaioken; Kaioken not Mastered and alone said",
    [Object.values(T.bonusesOf(sk)).map(T.bonusWritten), partsOf(with3, "dice.extra.category"), partsOf(with3, "wound.signature"),
     T.inTransformationOf(with3, "kaioken"), T.aspectWarnings(with3, sk), T.aspectWarnings(alone, alone.items[0])],
    [["3(T)", "3(T)", "3(T)"], [["Multiplied Power", 2]], [["Power of a Heartbeat", 3 * with3.system.tierOfPower]], true,
     "Special Enhancement: its Initial Enhancement Kaioken is not Mastered",
     "Special Enhancement: its Initial Enhancement Kaioken is not Mastered; Super Kaioken: only with another Transformation in use"]);
  check("Super Kaioken left with the one beside it (onlyAlongside): the Revert's and one put by as another is entered, not the one entered",
    [TM.includes("for (const id of alongsideLeaving(actor, [...leavingIds])) leavingIds.add(id);"),
     TM.includes("for (const id of alongsideLeaving(actor, goes(), item.id)) {"),
     getTrait("super-kaioken-multiplied-power").script.includes("requires attackingManeuver && !hasResource(\"vermilion\");"),
     getTrait("super-kaioken-vermilion-explosion").script.includes("expires(vermilion, turn);") && getTrait("super-kaioken-vermilion-explosion").script.includes("offerOneOf(power-up);")],
    [true, true, true, true]);
}

// --- A Trait's Maneuvers by its Option's `allow` (the user's, 2026-11-27): Class Up's Choice Maneuver under Class Selection ----------------
{
  const RAC = await import(modUrl("racial.mjs"));
  const cu = transformation("class-up", { stacks: 1 });
  const sel = traitItem(cu, "class-up-class-selection");
  sel.system.chosen = [{ key: "option", value: "class-up-elite" }];
  const held = holding([cu, sel]);
  const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
  const TT = fs.readFileSync(path.join(ROOT, "templates", "parts", "actor-transformations.hbs"), "utf8");
  check("Class Selection with Elite opens Class Up: Elite, listed under it; the Transformation Traits list draws a Trait's Maneuvers",
    [[...RAC.maneuversOpenedBy(sel)], held.system.effects.slots["maneuver.class-up-elite-choice"],
     SH.includes("|| (maneuversOpenedBy(item).has(maneuver.id) && (this.actor.system.effects?.slots?.[`maneuver.${maneuver.id}`] === true)))"),
     TT.includes('<ul class="maneuver-list trait-maneuvers">')],
    [["class-up-elite-choice"], true, true, true]);
}

// --- Minions and Fusions (the user's links, 2026-11-27) ------------------------------------------------------------------------------
{
  const MAKE = await import(modUrl("minion-make.mjs"));
  const holder = (type, system, items) => {
    const actor = { type, system, items };
    for (const item of items) item.parent = actor;
    return actor;
  };
  const before = globalThis.game.actors;
  globalThis.game.actors = { get: id => (id === "m1") ? { system: { baseTierOfPower: 3 } } : undefined };
  const minion = holder("minion", { master: "m1", baseTierOfPower: 1 }, [transformation("zenkai", { stacks: 2 }), transformation("unlocked-potential", { stacks: 1 })]);
  const duplicate = holder("minion", { master: "m1", duplicate: true, baseTierOfPower: 1 }, [transformation("zenkai", { stacks: 3 })]);
  globalThis.game.actors = before;
  const cut = transformation("zenkai", { stacks: 2 });
  cut.flags["dbu-ttrpg"] = { fusionOff: true };
  const fusion = holder("fusion", { baseTierOfPower: 3 }, [cut, transformation("unlocked-potential", { stacks: 1 })]);
  const kept = transformation("zenkai", { stacks: 2 });
  kept.flags["dbu-ttrpg"] = { fusionOff: true };
  holder("character", { baseTierOfPower: 3 }, [kept]);
  check("a Duplicate copies its Master's Transformations (in use as they were); a Minion's Awakening Limit by its Master's base Tier; a Duplicate none",
    [MAKE.isDuplicatedItem({ type: "transformation" }),
     (() => { globalThis.game.actors = { get: id => (id === "m1") ? { system: { baseTierOfPower: 3 } } : undefined };
       const limit = T.awakeningCount(minion); globalThis.game.actors = before; return [limit.lesser, limit.lesserMax, limit.greater, limit.greaterMax, limit.minion]; })(),
     [T.awakeningCount(duplicate).none, T.awakeningCount(duplicate).noneWhy]],
    [true, [2, 2, 1, 1, true], [true, "Duplicate: its Master's"]]);
  check("a Fusion's Awakening unticked is not had - not in use, not counted; the flag means nothing on another character",
    [T.inUse(cut), T.awakeningCount(fusion).lesser, T.awakeningCount(fusion).greater, T.inUse(kept)], [false, 0, 1, true]);
}

// --- Unkillable Majin (the user's link, 2026-11-27): the first Super Awakening, its Grand Awakening off until the Full Awakening ------------
{
  const um = transformation("unkillable-majin", { stacks: 1 });
  const items = [um, ...T.traitFilesFor(T.transformationFile("unkillable-majin")).map(t => traitItem(um, t.id))];
  const before = globalThis.game.combat;
  const prepared = () => holding(items).system.effects.slots;
  globalThis.game.combat = { started: true, id: "c1" };
  const off = prepared();
  um.flags["dbu-ttrpg"] = { grandMet: "c1" };
  const met = prepared();
  um.flags["dbu-ttrpg"] = { grandMet: "c1", grandOn: "c1" };
  const on = prepared();
  globalThis.game.combat = { started: true, id: "c2" };
  const nextEncounter = prepared();
  globalThis.game.combat = before;
  const boundless = getTrait("unkillable-majin-boundless-majin");
  check("Unkillable Majin: a Super Awakening of the Body; Always Bouncing Back always; Boundless Majin a Grand Awakening, its (1) the Grand Trigger",
    [T.kindOf(T.transformationFile("unkillable-majin")), T.transformationFile("unkillable-majin").subtype, partsOf(holding(items), "stressBonus").length > 0,
     boundless.slot, boundless.grandTrigger, boundless.script.includes('[automatic/surge-threshold, effect 1]\nrequires belowThreshold("bruised") && !belowThreshold("injured") && !grandTriggerMet;\ngrandTrigger();')],
    ["awakening", "super", true, "grand", 1, true]);
  check("the Grand Awakening: off (its Grand Trigger alone), the Full Awakening open once it is met, all of it on once activated, off again the next Encounter",
    [[off["monstrousVitality.overflow"], off["maneuver.full-awakening"]], [met["monstrousVitality.overflow"], met["maneuver.full-awakening"]],
     [on["monstrousVitality.overflow"], on["wager.anyFromLife"]], nextEncounter["monstrousVitality.overflow"]],
    [[undefined, undefined], [undefined, true], [true, true], undefined]);
}

// --- The Full Awakening opened by hand (Debug's Maneuver Access, the user's 2026-11-27): their Super Awakening activated all the same ------
{
  const { allManeuvers, loadManeuvers, maneuverAccessRows } = await import(modUrl("maneuvers.mjs"));
  if (!allManeuvers().length) await loadManeuvers();
  const dotted = (target, changes) => { for (const [key, value] of Object.entries(changes)) foundry.utils.setProperty(target, key, value); };
  const um = transformation("unkillable-majin", { stacks: 1 });
  um.update = async changes => dotted(um, changes);
  const actor = { name: "Buu", items: [um], system: { life: { value: 10, max: 100, ceiling: 100 }, ki: { value: 0, max: 80, ceiling: 80 } },
    update: async changes => dotted(actor, changes), getFlag: () => undefined };
  um.parent = actor;
  const before = [globalThis.game.combat, globalThis.ui];
  globalThis.game.combat = { started: true, id: "c9" };
  globalThis.ui = { notifications: { info: () => {}, warn: () => {} } };
  await T.fullAwakening(actor).catch(() => {});
  [globalThis.game.combat, globalThis.ui] = before;
  check("its Grand Trigger missed, the Full Awakening still activates their Super Awakening, its Grand Trigger marked; listed in Debug's Maneuver Access",
    [um.flags["dbu-ttrpg"]?.grandOn, um.flags["dbu-ttrpg"]?.grandMet, actor.system.life.value, actor.system.ki.value,
     maneuverAccessRows({ items: [], system: { effects: { slots: {} } }, getFlag: () => [] }).some(row => row.id === "full-awakening")],
    ["c9", "c9", 35, 20, true]);
}

// --- Super Majin (the user's link, 2026-11-27): a Greater Awakening of the Body, 1 Stack -------------------------------------------------
{
  const sm = transformation("super-majin", { stacks: 1 });
  const mania = traitItem(sm, "super-majin-majin-mania");
  const rubbery = { id: "rb1", name: "Rubbery Body", type: "racial", uuid: "Actor.me.Item.rb1", flags: { "dbu-ttrpg": { sourceId: "rubbery-body" } },
    system: { script: getTrait("rubbery-body").script, chosen: [] } };
  const withRubbery = holding([sm, mania, rubbery]);
  const onlyRubbery = holding([rubbery]);
  const without = holding([sm, mania]);
  const S = without.system.effects.slots;
  const MR = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  check("Super Majin: Greater, Body; AG +1, FO +2, TE +1, MA +2; Healthy Combat Rolls and Soak 1(T); Rubbery Body (6) undone where it is had, nothing where not",
    [T.kindOf(T.transformationFile("super-majin")), T.transformationFile("super-majin").subtype,
     Object.fromEntries(Object.entries(T.bonusesOf(sm)).map(([k, b]) => [k, T.bonusWritten(b)])),
     partsOf(without, "soakValue").some(([name]) => name === "Majin Mania"),
     [onlyRubbery.system.effects.slots["incoming.damage.directOrHigher"]?.add, withRubbery.system.effects.slots["incoming.damage.directOrHigher"]?.add,
      S["incoming.damage.directOrHigher"]?.add],
     getTrait("super-majin-majin-mania").grantsRacialOf, getTrait("super-majin-majin-mania").script.includes("surge(healing, 1, 0, 0, 2);"),
     MR.includes("lifePerThresholdBT: Number(args[3]) || 0, surgencyShare: Number(args[4]) || 1,")],
    ["awakening", "greater", { agility: "1", force: "2", tenacity: "1", magic: "2" }, true,
     [5 * onlyRubbery.system.baseTierOfPower, 0, undefined], "majin", true, true]);
}

// --- No window as a Transformation is gained (the user's, 2026-12-22: Super Majin's) - every one of them given to a character ----------------
{
  const RACW = await import(modUrl("racial.mjs"));
  const windows = [], failures = [];
  let gaining = "";
  const kept = globalThis.foundry.applications;
  const ask = async options => { windows.push(`${gaining}: ${options?.window?.title ?? ""}`); return null; };
  globalThis.foundry.applications = { ...kept, api: { ...(kept?.api ?? {}), DialogV2: { wait: ask, confirm: ask, prompt: ask } } };
  // A character that makes, changes and loses its Items; with a piece of Apparel, that nothing asks which.
  const gainer = () => {
    let made = 0;
    const list = [];
    list.get = id => list.find(each => each.id === id);
    list.has = id => Boolean(list.get(id));
    list.contents = list;
    const flagged = doc => Object.assign(doc, {
      getFlag: (scope, key) => doc.flags?.[scope]?.[key],
      setFlag: async (scope, key, value) => { doc.flags = { ...(doc.flags ?? {}), [scope]: { ...(doc.flags?.[scope] ?? {}), [key]: value } }; return doc; },
      unsetFlag: async (scope, key) => { delete doc.flags?.[scope]?.[key]; return doc; },
      update: async changes => { for (const [key, value] of Object.entries(changes)) globalThis.foundry.utils.setProperty(doc, key, value); return doc; } });
    const actor = flagged({ id: "g", uuid: "Actor.g", name: "G", type: "character", isOwner: true, flags: {}, items: list,
      system: { race: "majin", racialTraits: [], effects: { slots: {} }, attributes: {}, skills: {}, talents: [] } });
    actor.createEmbeddedDocuments = async (kind, data) => data.map(each => {
      const doc = flagged({ ...globalThis.foundry.utils.deepClone(each), id: `i${++made}`, actor, parent: actor });
      // A sheet opened by itself is a window too.
      doc.sheet = { render: () => windows.push(`${gaining}: ${doc.name}'s sheet`) };
      doc.system ??= {};
      list.push(doc);
      return doc;
    });
    actor.deleteEmbeddedDocuments = async (kind, ids) => { for (const id of ids) list.splice(list.findIndex(each => each.id === id), 1); };
    return actor;
  };
  const files = T.transformationFiles();
  for (const file of files) {
    gaining = file.id;
    try { await T.addTransformation(gainer(), file.id); } catch (error) { failures.push(`${file.id}: ${error.message}`); }
  }
  check("every Transformation gained: no window opened, none failing", [files.length >= 128, windows, failures], [true, [], []]);

  // Every Racial, Factor and Other Trait too: only what has nowhere on a sheet to be set is asked - with a piece of Apparel, a Racial Trait
  // and Telekinesis had already, that nothing asks which.
  const users = globalThis.game.users;
  globalThis.game.users = [];
  const owning = async () => {
    const actor = gainer();
    await actor.createEmbeddedDocuments("Item", [{ name: "Gi", type: "gear", flags: {}, system: { crafted: { kind: "apparel" } } },
      { name: "Rubbery Body", type: "racial", flags: { "dbu-ttrpg": { sourceId: "rubbery-body" } }, system: { chosen: [], script: "" } },
      { name: "Brute", type: "racial", flags: { "dbu-ttrpg": { sourceId: "brute" } }, system: { chosen: [], script: "", factor: "mutation" } },
      { name: "Telekinesis", type: "maneuver", flags: {}, system: { tags: ["uniqueAbility"], unique: { libraryId: "telekinesis" } } }]);
    return actor;
  };
  const { traitsOfKind: filesOf } = await import(modUrl("effects/traits.mjs"));
  let tried = 0;
  for (const trait of ["races", "factors", "other"].flatMap(kind => filesOf(kind)).filter(each => !each.optionOf)) {
    gaining = trait.id;
    tried++;
    try { await RACW.addRacialTrait(await owning(), trait); } catch (error) { failures.push(`${trait.id}: ${error.message}`); }
  }
  check("every Racial, Factor and Other Trait gained: a window for the Dragon Ball and the Past Life alone, no sheet opened, none failing",
    [tried > 400, windows.splice(0).map(each => each.split(":")[0]).sort(), failures.splice(0)], [true, ["lingering-power", "personified-dragon-ball"], []]);

  // Their Options tab: marked, chosen there, changed there, None where the text allows it.
  const sourceOf = each => each.flags?.["dbu-ttrpg"]?.sourceId ?? each.system?.unique?.libraryId;
  const were = await owning();
  const beast = await RACW.addRacialTrait(were, getTrait("were-beast"));
  const rubber = were.items.find(each => sourceOf(each) === "rubbery-body");
  const normalRow = async () => (await RACW.choiceRowsOf(beast)).find(each => each.which === "normal");
  const wereFirst = [RACW.pendingOf(beast).label.includes("a Normal Trait"), (await normalRow()).current, (await normalRow()).options.map(each => each.label)];
  await RACW.changeChoice(beast, "normal", rubber.id);
  const wereThen = [rubber.flags["dbu-ttrpg"].normalTrait, (await normalRow()).current === rubber.id, RACW.pendingOf(beast).label.includes("a Normal Trait")];
  await RACW.changeChoice(beast, "normal", "none");
  check("Were-Beast's Normal Trait: marked, chosen on its Options tab, or None", [wereFirst, wereThen,
    [rubber.flags["dbu-ttrpg"].normalTrait ?? null, (await normalRow()).current, RACW.pendingOf(beast).label.includes("a Normal Trait")]],
    [[true, "", ["Rubbery Body", "None"]], [true, true, false], [null, "none", false]]);
  const mind = await owning();
  const psychic = await RACW.addRacialTrait(mind, getTrait("psychic"));
  const abilities = () => mind.items.filter(each => (each.type === "maneuver") && each.system.unique).map(sourceOf);
  const insteadRow = async item => (await RACW.choiceRowsOf(item)).find(each => each.which === "instead");
  const [one, two] = (await insteadRow(psychic)).options.map(each => each.value);
  const psychicFirst = [RACW.pendingOf(psychic)?.label, abilities()];
  await RACW.changeChoice(psychic, "instead", one);
  const psychicThen = [abilities().includes(one), RACW.pendingOf(psychic), (await insteadRow(psychic)).current === one,
    (await insteadRow(psychic)).options.filter(each => each.selected).map(each => each.value === one).join()];
  await RACW.changeChoice(psychic, "instead", two);
  const psychicSwap = [abilities().includes(one), abilities().includes(two)];
  await RACW.changeChoice(psychic, "instead", "none");
  const alone = gainer();
  const plainPsychic = await RACW.addRacialTrait(alone, getTrait("psychic"));
  check("Psychic with Telekinesis had already: another Unique Ability chosen on its Options tab, changed there, or None; without it, Telekinesis and no row",
    [psychicFirst, psychicThen, psychicSwap, [abilities(), RACW.pendingOf(psychic)],
     [alone.items.filter(each => each.system.unique).map(sourceOf), await insteadRow(plainPsychic) ?? null, RACW.pendingOf(plainPsychic)]],
    [["Choose a Unique Ability instead", ["telekinesis"]], [true, null, true, "true"], [false, true], [["telekinesis"], null], [["telekinesis"], null, null]]);
  const dressed = await owning();
  const style = await RACW.addRacialTrait(dressed, getTrait("majin-style"));
  const gi = dressed.items.find(each => each.name === "Gi");
  const styleFirst = [RACW.pendingOf(style)?.label, dressed.items.filter(each => each.type === "gear").length];
  await RACW.changeChoice(style, "costume", gi.id);
  check("Majin Style with Apparel had: its Default Costume marked till chosen, none made", [styleFirst, gi.flags["dbu-ttrpg"].defaultCostume, RACW.pendingOf(style)],
    [["Choose a Default Costume", 1], true, null]);
  const bare = gainer();
  const bareStyle = await RACW.addRacialTrait(bare, getTrait("majin-style"));
  check("Majin Style with none: a new Default Costume of Grade 2, nothing to choose",
    [bare.items.filter(each => each.type === "gear").map(each => [each.name, each.system.crafted.grade, each.flags["dbu-ttrpg"].defaultCostume]), RACW.pendingOf(bareStyle)],
    [[["Default Costume", 2, true]], null]);
  // Set Racial Options: a page for each, its title and what may be chosen.
  const pages = [];
  for (const [actor, id] of [[await owning(), "were-beast"], [await owning(), "psychic"], [await owning(), "majin-style"], [gainer(), "majin-genes"]]) {
    const item = await RACW.addRacialTrait(actor, getTrait(id));
    const gap = RACW.unansweredOf(item).filter(each => each.kind === "grant").at(-1);
    const page = await RACW.grantPage(gap.spec, getTrait(id), actor, { count: gap.missing });
    pages.push([RACW.grantTitle(gap.spec).toLowerCase(), gap.spec.options.length > 1,
      gap.spec.options.every(each => page.html.includes(`<option value="${each.value}">`)), page.read({ querySelector: () => ({ value: "x" }) })]);
  }
  check("Set Racial Options asks each on a page", pages, [["a normal trait", true, true, "x"], ["a unique ability instead", true, true, "x"],
    ["a default costume", true, true, "x"], ["a majin secondary trait", true, true, "x"]]);
  // What a Trait names is given with nothing asked; what is to choose is not; a Factor Trait answered on its race's window is.
  const givenBy = async (id, grants) => {
    const actor = gainer();
    const item = await RACW.addRacialTrait(actor, getTrait(id), (grants === undefined) ? {} : { grants });
    return actor.items.filter(each => each.flags?.["dbu-ttrpg"]?.grantedBy === item.id).map(sourceOf);
  };
  const upbringing = filesOf("factors").find(each => (each.owner === "alternate-upbringing") && !each.optionOf).id;
  check("Beyond the Time's Winged Beast given, a Bestial or Monstrous Trait to choose not; Robot Ripoff's Factor Trait where its window named it",
    [await givenBy("wings-of-time-beyond-the-time"), await givenBy("dark-evolution-monstrous-evolution"), await givenBy("robot-ripoff"),
     await givenBy("robot-ripoff", { factor: upbringing })], [["winged-beast"], [], [], [upbringing]]);
  // A Unique Ability of so many TP or less, chosen on the pencil - the one way since nothing is asked as it is gained: what is left of
  // Marvelous Magic (3)'s 25 kept for its Advancements, any TP Cost with Devil (3); never one with no TP Cost, its Transformation's to give.
  const costOf = id => Number(getTrait(id).tpCost) || 0;
  const chooser = async (id, slots = {}) => {
    const actor = gainer();
    actor.system.effects.slots = slots;
    const item = await RACW.addRacialTrait(actor, getTrait(id));
    const offered = (await RACW.choiceRowsOf(item)).find(each => each.which === "unique").options.map(each => each.value);
    return { actor, item, offered };
  };
  const magic = await chooser("warlock-marvelous-magic");
  const cheap = magic.offered.find(id => costOf(id) < 25);
  await RACW.changeChoice(magic.item, "unique", cheap);
  const chosenOne = magic.actor.items.find(each => each.system.unique);
  const odd = await chooser("unique-monstrosity");
  const devil = await chooser("unique-monstrosity", { "devil.anyUnique": true });
  const dear = devil.offered.find(id => costOf(id) > 20);
  await RACW.changeChoice(devil.item, "unique", dear);
  const devilPage = await RACW.grantPage({ kind: "unique", key: "unique", most: 20, type: "" }, getTrait("unique-monstrosity"), devil.actor);
  check("a Unique Ability chosen on the pencil: its cost, what is left of the grant, Devil's any cost; none of no TP Cost",
    [Math.max(...magic.offered.map(costOf)) <= 25, sourceOf(chosenOne) === cheap, chosenOne.system.unique.advancementBudget === (25 - costOf(cheap)),
     Math.max(...odd.offered.map(costOf)), odd.offered.some(id => costOf(id) === 0), odd.offered.includes("barrier-bubble"),
     devil.actor.items.some(each => sourceOf(each) === dear), devilPage.html.includes("Unique Ability of any TP Cost."),
     (await insteadRow(await RACW.addRacialTrait(await owning(), getTrait("psychic")))).options.some(each => each.value === "barrier-bubble")],
    [true, true, true, 20, false, false, true, true, false]);
  // The one it gave listed though it would not be offered now (Devil gone); one of either Type of the Type asked; answered on its race's window.
  devil.actor.system.effects.slots = {};
  const stillListed = (await RACW.choiceRowsOf(devil.item)).find(each => each.which === "unique").options.filter(each => each.selected).map(each => each.value);
  const either = magic.offered.find(id => (getTrait(id).uaType === "both") && (id !== cheap));
  await RACW.changeChoice(magic.item, "unique", either);
  const windowed = gainer();
  await RACW.addRacialTrait(windowed, getTrait("unique-monstrosity"), { grants: { unique: odd.offered[0] } });
  check("a Unique Ability given: listed still where its limit went, of the Type asked, or answered on its race's window",
    [stillListed, magic.actor.items.filter(each => each.system.unique).map(each => [sourceOf(each), each.system.unique.chosenType]),
     windowed.items.filter(each => each.system.unique).map(sourceOf)], [[dear], [[either, "magical"]], [odd.offered[0]]]);
  // What a choice makes is made as it is chosen, there being no asking as it is gained: for every Trait that asks, chosen on its pencil it
  // gives what it would have given answered as it was gained (the review's, 2026-12-22: Tailed gave no Oozaru, Integrated Weapon no Weapon, Awoken
  // Embers no Transformation).
  const { allTraits: every } = await import(modUrl("effects/traits.mjs"));
  const carried = actor => actor.items.map(each => [each.type, sourceOf(each) ?? each.system?.transformationId ?? each.system?.crafted?.category ?? each.name].join(" ")).sort();
  const apart = [];
  let asking = 0;
  for (const trait of every().filter(each => !each.optionOf && !each.dragonBall && !each.pastLife
    && (["races", "factors", "other"].includes(each.kind) || each.transformation) && (each.choose || RACW.optionGroupsOf(each).length))) {
    asking++;
    const [answeredFirst, later] = [gainer(), gainer()];
    const choices = {};
    for (const n of [1, 2, 3, 4]) {
      const kind = trait[(n === 1) ? "choose" : `choose${n}`];
      if (!kind) break;
      const offered = (await RACW.choicesFor(kind, trait, { actor: answeredFirst })).map(([value]) => value)
        .filter(value => value && !Object.values(choices).includes(value));
      if (offered.length) choices[n] = offered[0];
    }
    const groups = RACW.optionGroupsOf(trait);
    const picks = groups.flatMap(group => group.options.slice(0, group.count).map(option => option.id));
    const made = await RACW.racialItemFrom(trait, answeredFirst, { answers: { choices, optionChoices: {},
      options: Object.fromEntries(groups.map(group => [group.effect, group.options.slice(0, group.count).map(option => option.id)])) } });
    await RACW.addRacialTrait(answeredFirst, trait, { made });
    const item = await RACW.addRacialTrait(later, trait);
    for (const id of picks) await RACW.changeRacialOption(item, id);
    for (const [n, value] of Object.entries(choices)) await RACW.changeChoice(item, Number(n), value);
    if (JSON.stringify(carried(answeredFirst)) !== JSON.stringify(carried(later))) apart.push(`${trait.id}: ${carried(answeredFirst)} / ${carried(later)}`);
  }
  windows.splice(0);
  check("every Trait that asks: chosen on its pencil it gives what it would have as it was gained", [asking > 60, apart], [true, []]);
  const tailed = gainer();
  const heritage = await RACW.addRacialTrait(tailed, getTrait("saiyan-heritage"));
  const oozaru = () => tailed.items.some(each => each.system?.transformationId === "oozaru");
  await RACW.changeRacialOption(heritage, "tailed");
  const grew = oozaru();
  await RACW.changeRacialOption(heritage, "tailless", "tailed");
  const ape = gainer();
  await T.addTransformation(ape, "oozaru");
  await RACW.changeRacialOption(await RACW.addRacialTrait(ape, getTrait("saiyan-heritage")), "tailed");
  check("the Oozaru had already: not given twice", ape.items.filter(each => each.system?.transformationId === "oozaru").length, 1);
  const armed = gainer();
  const arm = await RACW.addRacialTrait(armed, getTrait("integrated-weapon"));
  const weapons = () => armed.items.filter(each => each.type === "gear").map(each => [each.name, each.system.crafted.category, each.system.crafted.grade]);
  const kinds = (await RACW.choiceRowsOf(arm))[0].options.map(each => each.value).filter(Boolean);
  await RACW.changeChoice(arm, 1, kinds[0]);
  const armedFirst = weapons();
  armed.items.find(each => each.type === "gear").system.crafted.grade = 6;
  await RACW.changeChoice(arm, 1, kinds[1]);
  const lit = gainer();
  const emberItem = await RACW.addRacialTrait(lit, getTrait("spark-of-divinity-awoken-embers"));
  const forms = () => lit.items.filter(each => each.type === "transformation").map(each => each.system.transformationId);
  await RACW.changeChoice(emberItem, 1, "super-saiyan-god");
  const litFirst = forms();
  await RACW.changeChoice(emberItem, 1, "divinity-unleashed");
  check("chosen again: the Oozaru gone with Tailed; the Integrated Weapon of the new Category, its Grade kept; the other God Ki Transformation in place of the first, its Traits with it",
    [grew, oozaru(), armedFirst, weapons(), litFirst, forms(), lit.items.some(each => String(sourceOf(each)).startsWith("super-saiyan-god-"))],
    [true, false, [[getTrait(kinds[0]).name, kinds[0], 5]], [[getTrait(kinds[1]).name, kinds[1], 6]], ["super-saiyan-god"], ["divinity-unleashed"], false]);
  // Every Majin Secondary Trait had: none left to choose, nothing marked.
  const full = gainer();
  await full.createEmbeddedDocuments("Item", RACW.racialGrantChoices(getTrait("majin-genes"), full).map(each => ({ name: each.name, type: "racial",
    flags: { "dbu-ttrpg": { sourceId: each.id } }, system: { chosen: [] } })));
  check("no Racial Trait left to give: not marked", RACW.pendingOf(await RACW.addRacialTrait(full, getTrait("majin-genes"))), null);
  globalThis.game.users = users;
  // What a choice gives or marks is another Item: the Trait's own sheet is drawn again whatever it was.
  check("a choice made on the Options tab: its sheet drawn again", /await changeChoice\(this\.item, which, event\.target\.value\);\s*this\.render\(\);/
    .test(fs.readFileSync(path.join(ROOT, "module", "sheets", "item-talent-sheet.mjs"), "utf8")), true);

  gaining = "super-majin";
  const majin = gainer();
  await T.addTransformation(majin, "super-majin");
  const own = majin.items.find(each => each.flags?.["dbu-ttrpg"]?.sourceId === "super-majin-majin-mania");
  const before = RACW.pendingOf(own)?.label?.toLowerCase();
  const row = (await RACW.choiceRowsOf(own))[0];
  const given = () => majin.items.filter(each => each.flags?.["dbu-ttrpg"]?.grantedBy === own.id).map(each => each.flags["dbu-ttrpg"].sourceId);
  const nothing = given();
  await RACW.changeChoice(own, "racial", "quick-sleep");
  const first = [given(), RACW.pendingOf(own)];
  await RACW.changeChoice(own, "racial", "majin-mentality");
  check("Super Majin's Racial Trait (Majin Mania (5)): marked, chosen on its Options tab, given by it, changed there - still no window",
    [before, nothing, row.which, row.current, row.options.length > 5, first, given(), RACW.pendingOf(own), windows],
    ["choose a majin secondary trait", [], "racial", "", true, [["quick-sleep"], null], ["majin-mentality"], null, []]);
  globalThis.foundry.applications = kept;
}

// --- Saiyan Prodigy (the user's link, 2026-11-27): a Super Awakening of the Mind; Bottomless Battle Born, what Battle Born cannot hold ------
{
  const { resourceDefinitions } = await import(modUrl("effects/traits.mjs"));
  const sp = transformation("saiyan-prodigy", { stacks: 1 });
  const items = [sp, ...T.traitFilesFor(T.transformationFile("saiyan-prodigy")).map(t => traitItem(sp, t.id))];
  const prepared = (extra = {}) => {
    const parent = new ActorStub({}, { strict: false });
    parent.items = items;
    for (const item of items) item.parent = parent;
    parent.uuid = "Actor.me";
    const model = new DBUCharacterData({ powerLevel: 20, progression: progressionTo(20), ...extra }, { parent, strict: false });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    return parent;
  };
  const full = { battlebornstrike: { stacks: 2, max: 2 }, battleborndodge: { stacks: 2, max: 2 }, battlebornwound: { stacks: 2, max: 2 },
    bottomlessstrike: { stacks: 1, max: 99 } };
  const before = globalThis.game.combat;
  globalThis.game.combat = { started: true, id: "c5" };
  const off = prepared({ resources: full, states: { flow: 1 } });
  sp.flags["dbu-ttrpg"] = { grandMet: "c5", grandOn: "c5" };
  const on = prepared({ resources: full, states: { flow: 1 } });
  const outOfFlow = prepared({ resources: full, states: {} });
  globalThis.game.combat = before;
  sp.flags["dbu-ttrpg"] = {};
  const definitions = resourceDefinitions();
  const MR = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  check("Saiyan Prodigy: Super, Mind; 4+ Battle Born Stress Bonus 1; Bottomless Battle Born overflows Battle Born in the Flow State once its Grand Awakening is on",
    [T.transformationFile("saiyan-prodigy").subtype, partsOf(off, "stressBonus").some(([name]) => name === "Learning through Combat"),
     [off.system.effects.slots["overflow.bottomless"], on.system.effects.slots["overflow.bottomless"], outOfFlow.system.effects.slots["overflow.bottomless"]],
     partsOf(on, "strike").some(([name, value]) => (name === "Bottomless Combat Prowess") && (value === on.system.tierOfPower)),
     [definitions.bottomlesswound?.overflowOf, definitions.bottomlesswound?.overflowWhen],
     MR.includes("const spill = Object.values(definitions).filter(each => each.overflowOf && asked.includes(each.overflowOf) && each.overflowWhen")],
    ["super", true, [undefined, true, undefined], true, ["battlebornwound", "overflow.bottomless"], true]);
}

// --- Greater Mutation (the user's link, 2026-11-27): a Greater Awakening of the Body, 1 Stack -------------------------------------------
{
  const { reactiveFor } = await import(modUrl("effects/registry.mjs"));
  const { collectReactive, applySlot } = await import(modUrl("effects/interpreter.mjs"));
  const gm = transformation("greater-mutation", { stacks: 1 });
  const peak = traitItem(gm, "greater-mutation-evolutionary-peak");
  const actor = holding([gm, peak]);
  const plain = holding([]);
  const times = reactiveFor(actor).filter(entry => entry.program.blocks[0].moment === "surge-maneuver")
    .map(entry => applySlot(collectReactive([{ ...entry, armed: true }], "surge-maneuver", { data: actor.system, errors: [], context: {}, queue: [] }).slots,
      "surge.regainedTimes", 0));
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("Greater Mutation: AG/FO/TE/MA +2; 2 Max Life and Ki a Power Level; Wound and Soak 1(bT); the Surge Maneuver's Surge doubled, asked",
    [Object.values(T.bonusesOf(gm)).map(T.bonusWritten), actor.system.life.max - plain.system.life.max, actor.system.ki.max - plain.system.ki.max > 0,
     partsOf(actor, "soakValue").some(([name, value]) => (name === "Evolutionary Peak") && (value === actor.system.baseTierOfPower)), times,
     CH.includes('const answered = await fire(actor, "surge-maneuver", { kind }, { quiet: true });'),
     CH.includes(": (Math.floor(ki.max / DBUCharacterData.KI_SURGE_FRACTION) + surgency) * regainedTimes;")],
    [["2", "2", "2", "2"], 2 * actor.system.powerLevel, true, true, [1], true, true]);
}

// --- Super Regeneration (the user's link, 2026-11-28): a Lesser Awakening of the Majins, 2 Stacks -------------------------------------
{
  const { reactiveFor, usesLeft } = await import(modUrl("effects/registry.mjs"));
  const { collectReactive, applySlot } = await import(modUrl("effects/interpreter.mjs"));
  const one = transformation("super-regeneration", { stacks: 1 });
  const two = transformation("super-regeneration", { stacks: 2 });
  const withOne = holding([one, traitItem(one, "super-regeneration-untiring"), traitItem(one, "super-regeneration-unending")]);
  const withTwo = holding([two, traitItem(two, "super-regeneration-untiring"), traitItem(two, "super-regeneration-unending")]);
  const plain = holding([]);
  const at = (actor, moment, slot) => reactiveFor(actor).filter(entry => entry.program.blocks[0].moment === moment)
    .map(entry => applySlot(collectReactive([{ ...entry, armed: true }], moment, { data: actor.system, errors: [], context: {}, queue: [] }).slots, slot, 0));
  const slots = actor => actor.system.effects?.slots ?? {};
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), MR = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  check("Super Regeneration: FO/TE/MA +1 a Stack; Ki not another's to take; Surgency Z(T); Z(bT) Life and Ki at the start of the turn; Unending (2) only with 2 Stacks - one more Defeated use, the Damage cut by the Surgency",
    [Object.values(T.bonusesOf(two)).map(T.bonusWritten), slots(withOne)["ki.protected"] === true,
     partsOf(withTwo, "surgency").some(([name, value]) => (name === "Untiring") && (value === 2 * withTwo.system.tierOfPower)),
     at(withTwo, "start-of-turn", "life.value"), applySlot(slots(withOne), "defeated.uses", 0), applySlot(slots(withTwo), "defeated.uses", 0),
     at(withTwo, "damage-cut", "damage.cut")[0] === withTwo.system.surgency],
    [["2", "2", "2"], true, true, [2 * withTwo.system.baseTierOfPower], 0, 1, true]);
  check("its machinery: a Defeated effect once an Encounter by its Keyword; the Defeated Moment's limit raised by defeated.uses; Take Damage's cut",
    [usesLeft({ system: { talentUses: { round: [], encounter: ["x#0"] } } }, "x", { index: 0, mode: "triggered", moment: "defeated" }).available,
     MR.includes("export function defeatedLeft(actor) {"), CH.includes("if ((moment === \"defeated\") && !defeatedLeftOf(actor)) return false;"),
     CH.includes('const { slots } = await fireChosen(target, "damage-cut", { damage, countered: Boolean(attack && answeredWithCounter(attack, target.uuid)) }, [id]);')],
    [false, true, true, true]);
}

// --- God Class Up (the user's link, 2026-11-28): a Lesser Awakening of the Mind, needing Class Up --------------------------------------
{
  const gcu = transformation("god-class-up", { stacks: 1 });
  const file = getTrait("god-class-up-divine-class");
  const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
  const MN = read("module", "maneuvers.mjs"), UM = read("module", "use-maneuver.mjs"), AM = read("module", "effects", "amounts.mjs"), CH = read("module", "chat.mjs");
  check("God Class Up: AG/FO/TE/MA +1; a God Maneuver chosen, open in God Ki; Class Up's Option read (Hero, Elite, Berserker); (3) God Ki or Divine Ki past its most",
    [Object.values(T.bonusesOf(gcu)).map(T.bonusWritten), file.choose, ["class-up-hero", "class-up-elite", "class-up-berserker"].every(id => file.script.includes(`optionChosen("${id}")`)),
     file.script.includes("maneuver.divineKiCostOnce -= power.stacks * 1(T);"), file.script.includes("divineKi.value += floor(regained / 2);"),
     file.script.includes("allow energyCharge.divineExtra;"), file.script.includes("divineKi.past += floor(divineKi.max / 4);"),
     file.script.includes("enterState(god-ki, 1, next-turn);")],
    [["1", "1", "1", "1"], "godManeuver", true, true, true, true, true, true]);
  check("its machinery: a Maneuver paid in Divine Ki cheaper, asked, once a Round (Triggered - the user's); the Energy Charge paid in Divine Ki asks a Charge more; a Ki Surge's Ki regained readable",
    [MN.includes('const onceUsed = (actor.system.talentUses?.round ?? []).includes("divineKiCost:once");') && MN.includes("(God Class Up's Hero - once a Combat Round)?"),
     UM.includes('if ((actor.system.effects?.slots?.["energyCharge.divineExtra"] === true) && ((Number(actor.system.divineKi?.value) || 0) < divineBefore)) {'),
     AM.includes('if (p === "regained") return scope.context?.regained ?? 0;'),
     CH.includes('await answerFor(actor, "ki-surge", { surgeManeuver: viaManeuver === "surge", regained: kiRestored });')],
    [true, true, true, true]);
}

// --- Blessed by Fate (the user's link, 2026-11-28): a Lesser Awakening of the Mind, needing Lucky ---------------------------------------
{
  const bbf = transformation("blessed-by-fate", { stacks: 1 });
  const file = getTrait("blessed-by-fate-extremely-lucky");
  const withIt = holding([bbf, traitItem(bbf, "blessed-by-fate-extremely-lucky")]);
  const slots = withIt.system.effects?.slots ?? {};
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), MR = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  check("Blessed by Fate: AG/TE +1; Chance, 3 at most; (1) a stack as Lucky rolls higher; (3)(4)(5) their flags; (6) a d10, an Action on a 10",
    [Object.values(T.bonusesOf(bbf)).map(T.bonusWritten), [file.resource, file.resourceMax], file.script.includes("[triggered/lucky-higher, effect 1]"),
     [slots["fate.luckyAgain"], slots["fate.lowerWound"], slots["fate.natural"]], file.script.includes("actionOnRoll(1d10, 10);")],
    [["1", "1"], ["chance", 3], true, [true, true, true], true]);
  check("its machinery: Lucky again for 2 Chance (no Chance from it); the lucky-higher Moment on a higher reroll (only where whoever's Lucky it was holds Blessed by Fate); the whole Wound Roll twice and the lower; the Natural Result up a Chance",
    [CH.includes("const LUCKY_CHANCE = \":chance\";"), CH.includes("return { verb: \"reroll\", forced: true, label: option.name, lucky: holder.uuid, noChance: byChance };"),
     CH.includes("return ((await firedFor(holder, \"lucky-higher\")) > 0) && room;") && CH.includes("if (reroll.chanceBack) chanceGained = false;"),
     // Ticked in Apply effects since 2026-12-12 (hitSpends, `blessedByFate`); rolled again here, nothing asked.
     CH.includes("const fated = own.fatedWound ?? await fatedWound(target, attacker, wound, own,") && CH.includes("if (!own.blessedByFate) return 0;") && CH.includes("() => rollWound({ ...woundOptions, collect: false, carried: spentOn }));"),
     CH.includes("if (String(key).startsWith(`${CHANCE_NATURAL}:`)) return takeChanceNatural(message, situation, key);"),
     MR.includes('case "actionOnRoll": {')],
    [true, true, true, true, true, true]);
}

// --- Warlock (the user's link, 2026-11-28): a Lesser Awakening of the Mind; a Wizarding Trait a Stack --------------------------------
{
  const wl = transformation("warlock", { stacks: 3 });
  const file = T.transformationFile("warlock");
  const master = getTrait("warlock-master-of-magic");
  const ids = ["baneful-black-magic", "elemental-expert", "magic-touch", "magical-manipulation", "marvelous-magic", "mighty-magic", "wondrous-white-magic"];
  const withIt = holding([wl, traitItem(wl, "warlock-master-of-magic"), ...ids.map(id => traitItem(wl, `warlock-${id}`))]);
  const slots = withIt.system.effects?.slots ?? {};
  const sorcery = getTrait("manipulation-sorcery");
  check("Warlock: IN/MA +1, 7 Stacks; seven Wizarding Traits one a Stack; Master of Magic's Magic Modifier for Surgency and its Surge Z(bT) higher",
    [Object.values(T.bonusesOf(wl)).map(T.bonusWritten), file.maxStacks, file.groupPicks, ids.every(id => getTrait(`warlock-${id}`)?.group === "wizarding-traits"),
     slots["surgency.magic"], master.script.includes("surge(ki, 1, 0, 0, 1, $Z * 1(bT));")
       && master.script.includes("[triggered/start-of-turn, 1/encounter, chosen, effect 3]")],
    [["3", "3"], 7, "wizarding-traits Z", true, true, true]);
  check("its Wizarding Traits: Magic Wound 2(T), the three AoE flags, Transfiguration 3(T) cheaper, Cognitive 1(T), the UAs, Magical UAs 2 TP cheaper, Simple/Combination Magic Strike, Surgency 2(T)",
    [slots["warlock.baneArea"], slots["warlock.elementalArea"], slots["warlock.mightyArea"], slots["maneuver.transfiguration"],
     getTrait("warlock-magical-manipulation").grantsUnique, getTrait("warlock-marvelous-magic").grantsUniqueChoice,
     getTrait("warlock-mighty-magic").script.includes("strike.magicProfile.simple += 1(T);"),
     getTrait("warlock-wondrous-white-magic").script.includes("surgency += 2(T);"),
     [sorcery?.uaType, sorcery?.kiCostPerTier, [].concat(sorcery?.clashDefenderSaves ?? []).join(",")]],
    [true, true, true, true, ["manipulation-sorcery", "mind-control"], 25, true, true, ["magical", 12, "cognitive,morale"]]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), MN = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8"), UQ = fs.readFileSync(path.join(ROOT, "module", "unique.mjs"), "utf8");
  check("what was the table's, built: Baneful (2) on a Healthy hit, (3) Allies spared; Elemental (1)(2)(3); Magic Touch (4); Marvelous (2)(3)(4); Mighty (3)(4); White Magic (2)(3)(5)(6); Manipulation Sorcery",
    [getTrait("warlock-baneful-black-magic").script.includes("requires hitMagic && hitHealthy;"),
     [slots["warlock.elementalSpare"], slots["elementalSquares.rounds"]?.add, slots["warlock.compressedShot"], slots["transfiguration.lostAttack"]],
     [slots["unique.magical.advancementTpCost"]?.add, getTrait("warlock-marvelous-magic").grantsUniqueChoiceLeftover, slots["unique.magicalInstant"]],
     [slots["warlock.cataclysmic"], slots["warlock.annihilation"]],
     [slots["healingHands.surgency"], slots["healingHands.reach"], slots["healingHands.allyRises"], slots["healingHands.guardian"]],
     sorcery?.manipulates],
    [true, [true, 3, true, true], [-1, true, true], [true, true], [true, true, true, true], true]);
  check("and its machinery: the Damage Attribute again from the hit; Allies left out; the Squares' clock; the lost Clash's Basic Attack; the heal's offers; Allies made and freed; Advancements' TP",
    [CH.includes('answer.marks.damageAttributeAgain = (Number(attack.damageAttributeAgain) || 0) + againOnHit;'),
     CH.includes("...(attack.sparedAllies ?? [])]);") && MN.includes("const spared = (spareKiPerBaseTier && !declared.dry) ? await askSparedAllies(actor, title, spareKiPerBaseTier) : [];"),
     CH.includes('return { edge: "round", extra: rounds - 1, said: `for ${rounds} Combat Rounds` };'),
     CH.includes('grants: { roundFlag: "transfigurationLostRound" } } });'),
     CH.includes('grants: { giverFlag: { uuid: actor.uuid, flag: "whiteRisesRound" } } })));') && CH.includes("offerWhiteMagicHeal(message, target);"),
     CH.includes("await joinAllies(caster, target);") && CH.includes("await freeManipulated(actor);"),
     UQ.includes("const advancements = Math.max(0, bought - Math.max(0, Number(unique?.advancementBudget) || 0));"),
     UM.includes("if (declared && maneuver.attacking) ({ maneuver, declared } = await magicSuperProfile(actor, maneuver, declared));"),
     CH.includes("...(borrowedSuper ? { superProfile: borrowedSuper } : {}) },")],
    [true, true, true, true, true, true, true, true, true]);
  check("its machinery: a Surge's Surgency raised for it; a Magic Attack's Strike by Profile; the AoEs asked as the attack is declared",
    [CH.includes("if (surgencyAdd) surgency = (Number(surgency) || 0) + Number(surgencyAdd);"),
     CH.includes("...((attack?.foundation === \"magic\") ? [`strike.magicProfile.${id}`] : [])"),
     MN.includes('declared = await askShapedArea(actor, declared, { title: "Baneful Black Magic", flag: "warlockBaneEncounter", slot: "warlock.baneArea", encounter: true,'),
     MN.includes('declared = await askMagicBlasterArea(actor, declared, area(), noArea, { title: "Elemental Expert", flag: "warlockElementalRound", slot: "warlock.elementalArea" });'),
     MN.includes('declared = await askShapedArea(actor, declared, { title: "Mighty Magic", flag: "warlockMightyRound", slot: "warlock.mightyArea", shapes: ["line", "cone"] });')
       && MN.includes('["simple", "combination", "megaFlare"].includes(String(declared.profile ?? ""))')],
    [true, true, true, true, true]);
}

// --- Peak Condition (the user's link, 2026-11-28): a Lesser Awakening of the Body -------------------------------------------------------
{
  const pc = transformation("peak-condition", { stacks: 1 });
  const without = holding([]);
  const withIt = holding([pc, traitItem(pc, "peak-condition-ideal-condition")]);
  const slots = withIt.system.effects?.slots ?? {};
  const bT = Math.max(1, Number(withIt.system.baseTierOfPower) || 1), tier = Math.max(1, Number(withIt.system.tierOfPower) || 1);
  check("Peak Condition: AG/FO/TE/MA +1; Surgency 2(bT); Healthy Soak and Defense Value 1(T); 2 Life and Ki a Power Level; a Surge of its own as an Instant, the Surge Maneuver's uses as they were",
    [Object.values(T.bonusesOf(pc)).map(T.bonusWritten), slots["life.perLevel"]?.add, slots["ki.perLevel"]?.add, slots["surge.uses"]?.add ?? 0, slots["maneuver.ideal-condition-surge"] === true,
     (Number(slots["surgency"]?.add) || 0) >= 2 * bT, getTrait("peak-condition-ideal-condition").script.includes("soakValue += 1(T);")
       && getTrait("peak-condition-ideal-condition").script.includes("defenseValue += 1(T);"), Boolean(without && tier)],
    [["1", "1", "1", "1"], 2, 2, 0, true, true, true, true]);
  // "Use a Surge of your choice as an Instant Maneuver" (the owner's, 2026-12-22: no other use of the Surge Maneuver) - Ideal Condition (4),
  // Neko Majin-Dama (6), Genetic Focus: Neko Majins (8): each a Maneuver of its own, either Surge, with its own uses.
  const { allTraits: every, getTrait: file } = await import(modUrl("effects/traits.mjs"));
  const saying = every().filter(trait => /\]: (?:If you have an Integrated Majin Dama, u|U)se a Surge of your choice as an Instant Maneuver/.test(String(trait.text ?? ""))
    && (["races", "factors"].includes(trait.kind) || trait.slot));
  const own = ["ideal-condition-surge", "majin-dama-surge", "genetic-majin-dama-surge"];
  check("those that say it, none adding a use to the Surge Maneuver; their own Maneuvers Instant, once an Encounter, a Surge, open by the Trait alone",
    [saying.map(trait => trait.id).sort(), saying.filter(trait => String(trait.script).replace(/^#.*$/gm, "").includes("surge.uses += ") && !String(trait.script).includes("majin-dama-surge.uses")).map(trait => trait.id),
     own.map(id => [file(id)?.type, file(id)?.usageLimit, file(id)?.surge, file(id)?.special])],
    [["genetic-focus-neko-majins", "neko-majin-dama", "peak-condition-ideal-condition"], [], own.map(() => ["instant", "1/encounter", true, true])]);
  const { maneuverUsesLeft, maneuverUseRecord } = await import(modUrl("maneuvers.mjs"));
  const once = id => ({ id, usageLimit: { amount: 1, per: "encounter" } });
  const left = used => {
    const actor = holding([pc, traitItem(pc, "peak-condition-ideal-condition")]);
    actor.system.usedManeuvers = used.flatMap(id => maneuverUseRecord(once(id)).entries);
    return ["surge", "ideal-condition-surge"].map(id => maneuverUsesLeft(actor, once(id)));
  };
  check("the Surge Maneuver used, Ideal Condition's is left; and the other way", [[], ["surge"], ["ideal-condition-surge"]].map(left),
    [[1, 1], [0, 1], [1, 0]]);
}

// --- Whimsical Majin (the user's link, 2026-11-28): an Enhancement of the Majins, its Wild Cards --------------------------------------
{
  const { traitAside } = await import(modUrl("aside.mjs"));
  const wm = transformation("whimsical-majin", { active: true });
  const wild = traitItem(wm, "whimsical-majin-wild-and-wondrous");
  const secondary = traitsOfKind("races").find(trait => (trait.owner === "majin") && (String(trait.importance ?? "") === "secondary"));
  const card = on => ({ id: on ? "wc1" : "wc2", type: "racial", flags: { "dbu-ttrpg": { sourceId: secondary?.id ?? "", grantedBy: wild.id, wildCard: 1, wildOn: on } },
    system: {} });
  const out = transformation("whimsical-majin", { active: false });
  const outWild = traitItem(out, "whimsical-majin-wild-and-wondrous");
  const outCard = { ...card(true), id: "wc3", flags: { "dbu-ttrpg": { ...card(true).flags["dbu-ttrpg"], grantedBy: outWild.id } } };
  check("Whimsical Majin: a Wild Card had while switched on in it, aside while off, aside outside it",
    [traitAside(card(true), [wm, wild, card(true)]), traitAside(card(false), [wm, wild, card(false)]), traitAside(outCard, [out, outWild, outCard])],
    ["", "wild", "transformation"]);
  // Left: still listed, but not had (the user's, 2026-12-12: "I leave Whimsical Majin and still have the Wild Cards") - not among the
  // Racial Traits had, marked "Wild Card - off" on the sheet, and switched off as it is left (wildCardsLeft).
  const hadOf = items => holding(items).system.racialTraits ?? [];
  const SHEETW = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
  const TRW = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
  check("a Wild Card had in it, switched on; not had switched off, nor outside it; switched off as it is left; marked on the sheet",
    [hadOf([wm, wild, card(true)]).includes(secondary.id), hadOf([wm, wild, card(false)]).includes(secondary.id), hadOf([out, outWild, outCard]).includes(secondary.id),
     T.wildCardsLeft(out, [out, outWild, outCard, card(false)]), T.wildCardsLeft(wild, [wm, wild, card(true)]),
     // Still in it - or its Traits inherited by a higher Stage: kept on.
     T.wildCardsLeft(wm, [wm, wild, card(true)]),
     TRW.includes('if (foundry.utils.getProperty(changes, "system.active") !== false) return;'),
     SHEETW.includes(': item.flags?.["dbu-ttrpg"]?.wildCard ? "Wild Card"'),
     // One not had is not listed at all (the user's, 2026-12-12: "make them disappear if they are not active").
     SHEETW.includes('return items.filter(item => !(item.flags?.["dbu-ttrpg"]?.wildCard && traitAside(item, this.actor.items, this.actor))')],
    [true, false, false, [{ _id: "wc3", "flags.dbu-ttrpg.wildOn": false }], [], [], true, true, true]);
  const mastered = transformation("whimsical-majin", { active: true, mastery: 1 });
  const ids = ["wild-and-wondrous", "majin-mishaps", "wild-round", "wild-side-awakened"];
  const plain = holding([wm, ...ids.map(id => traitItem(wm, `whimsical-majin-${id}`))]).system.effects?.slots ?? {};
  const full = holding([mastered, ...ids.map(id => traitItem(mastered, `whimsical-majin-${id}`))]).system.effects?.slots ?? {};
  check("its Traits: the Wild Card swap once an Encounter (once a Round Mastered); Mishaps' counter mark and reroll; Wild Side Awakened's Surgency and Wound",
    [Object.values(T.bonusesOf(wm)).map(T.bonusWritten), getTrait("whimsical-majin-wild-and-wondrous").wildCardsOf,
     [plain["maneuver.wild-card-swap"], plain["maneuver.wild-card-swap-round"], full["maneuver.wild-card-swap"], full["maneuver.wild-card-swap-round"]],
     [plain["counterMark.mishap-counter-mark"], plain["mishap.reroll"], getTrait("mishap-counter-mark")?.counterMark],
     [Boolean(full["wound.instantOrOutOfSequence"]?.add), full["whimsical.mastered"]]],
    [["1(T)", "1(T)"], "majin", [true, undefined, undefined, true], [true, true, true], [true, true]]);
  // wildCards' mode is a word (2026-12-12: read as an amount, "pick" was looked up on the character - "not something this character has").
  {
    const { compile } = await import(modUrl("effects/parser.mjs"));
    const modes = ["whimsical-majin-wild-and-wondrous", "whimsical-majin-wild-round"].map(id => {
      const { program, errors } = compile(getTrait(id).script.replaceAll("$M", "0"), {});
      const calls = JSON.stringify(program).match(/"verb":"wildCards"[^}]*/g) ?? [];
      return [errors.length, calls.map(call => /"(pick|all|turnEnd)"/.exec(call)?.[1] ?? "?")];
    });
    const { VERBS } = await import(modUrl("effects/verbs.mjs"));
    check("Wild Cards' mode read as a word (the interpreter's verbArgument: a name, not looked up): pick entering it, all and turnEnd for Wild Round",
      [modes, (VERBS.wildCards.names ?? []).includes(0)], [[[0, ["pick"]], [0, ["all", "turnEnd"]]], true]);
    check("a Wild Card chosen on its Options and not given: given as the Wild Cards are read (racial.mjs wildCardsGiven)",
      [fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").includes('await (await import("./racial.mjs")).wildCardsGiven(actor);'),
       fs.readFileSync(path.join(ROOT, "module", "racial.mjs"), "utf8").includes("export async function wildCardsGiven(actor) {")], [true, true]);
    // Picked as the Majins' Secondary Racial Traits are (the user's, 2026-12-12): one box, their names; a window of buttons.
    const RAC = await import(modUrl("racial.mjs"));
    const majinSecondary = traitsOfKind("races").filter(trait => (trait.owner === "majin") && !trait.optionOf && !trait.subrace
      && (trait.importance === "secondary")).map(trait => trait.id);
    const [a, b, c, d] = majinSecondary;
    const wondrousItem = (chosen, extra = []) => {
      const self = { id: "WW", name: "Wild and Wondrous", type: "racial", flags: { "dbu-ttrpg": { sourceId: "whimsical-majin-wild-and-wondrous" } },
        system: { chosen: chosen.map((value, at) => ({ key: `whimsical-majin-wild-and-wondrous#wild${at + 1}`, value })).filter(entry => entry.value) } };
      const cards = chosen.filter(Boolean).map((id, at) => ({ id: `C${at}`, type: "racial", flags: { "dbu-ttrpg": { sourceId: id, grantedBy: "WW", wildCard: at + 1 } } }));
      self.actor = { items: [self, ...cards, ...extra] };
      return self;
    };
    const plan = RAC.wildCardPlan(wondrousItem([a, b, ""], [{ id: "X", type: "racial", flags: { "dbu-ttrpg": { sourceId: d } } }]));
    check("its plan: 3 to pick, those picked in order, every Majin Secondary Racial Trait listed; those had - not as these Wild Cards - marked",
      [plan.choose, plan.picked, plan.pool.length === majinSecondary.length, plan.had, RAC.wildCardPlan({ flags: { "dbu-ttrpg": { sourceId: "majin-style" } }, system: {} })],
      [3, [a, b], true, [d], null]);
    // "Select 3 Majin Secondary Racial Traits that you do not possess" (the user's, 2026-12-12: not to be chosen): one picked on the
    // Progression tab, not given yet, had all the same.
    const picking = wondrousItem(["", "", ""]);
    picking.actor.system = { racialPicks: [c] };
    const SRCW = fs.readFileSync(path.join(ROOT, "module", "racial.mjs"), "utf8");
    // One picked there and exchanged for a Factor Trait is not had: the Factor Trait is, in its place.
    const swapped = wondrousItem(["", "", ""], [{ id: "F", type: "racial", system: { factor: "x" }, flags: { "dbu-ttrpg": { sourceId: "some-factor-trait", exchangedFor: c } } }]);
    swapped.actor.system = { racialPicks: [c, d] };
    check("had, not to be chosen in the window: an Item of theirs, a Secondary picked on the Progression tab - not one exchanged for a Factor Trait; said and shut",
      [RAC.wildCardPlan(picking).had, RAC.wildCardPlan(swapped).had, SRCW.includes("const shut = !on && (isHad || (picks.length >= choose));"),
       SRCW.includes("else if ((picks.length < choose) && !had.includes(id)) picks.push(id);"), SRCW.includes('`<span class="step">${isHad ? "Had" : escape(step)}</span></button>`')],
      [[c], [d], true, true, true]);
    const rowOf = RAC.wildCardsRow(wondrousItem([a, b, ""]));
    check("its row: the names in one box, how many left", [rowOf.names, rowOf.left, RAC.wildCardsRow(wondrousItem(["", "", ""])).names],
      [`${getTrait(a).name}, ${getTrait(b).name}`, 1, ""]);
    check("picked anew: kept ones stay in their place, a dropped one's place takes the new one, a free place the next, none twice",
      [RAC.wildCardMoves([a, b, c], [c, a, d]), RAC.wildCardMoves(["", "", ""], [a, b, c]), RAC.wildCardMoves([a, b, c], [a, b, c]),
       RAC.wildCardMoves([a, b, c], [a]), RAC.wildCardMoves([a, "", c], [b, b, a, c])],
      [[[2, d]], [[1, a], [2, b], [3, c]], [], [[2, ""], [3, ""]], [[2, b]]]);
    const OPT = fs.readFileSync(path.join(ROOT, "templates", "parts", "talent-options.hbs"), "utf8");
    const ITS = fs.readFileSync(path.join(ROOT, "module", "sheets", "item-talent-sheet.mjs"), "utf8");
    const RSRC = fs.readFileSync(path.join(ROOT, "module", "racial.mjs"), "utf8");
    // Gained: no window (the user's, 2026-12-13) - marked yellow till its Wild Cards are picked, "Choose N Wild Cards".
    check("wired: the Options tab's box and its window over the sheet; none as it is gained, marked instead; no Wild Card rows of dropdowns",
      [OPT.includes("data-wild-cards"), ITS.includes("context.wildCards = wildCardsRow(this.item);"),
       ITS.includes("if (await wildCardsWindow(this.item, this.element)) this.render();"),
       /askWildCards|wildCardsWindow\(item\)/.test(RSRC), (await RAC.choiceRowsOf(wondrousItem([a, b, ""]))).some(row => String(row.which).startsWith("wild")),
       RAC.pendingOf(wondrousItem(["", "", ""]))?.label, RAC.pendingOf(wondrousItem([a, "", ""]))?.label, RAC.pendingOf(wondrousItem([a, b, c]))],
      [true, true, true, false, false, "Choose 3 Wild Cards", "Choose 2 Wild Cards", null]);
  }
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), MN = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  check("its machinery: Wild Cards on and off; any Standard as an Instant; the Strike or Dodge again; the counter mark kept and cleared; the hit-for-nothing's maker",
    [CH.includes("export async function wildCards(actor, mode) {") && CH.includes('await actor.setFlag(SCOPE, "wildBurst", { at: now, left: 2 });'),
     fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8").includes('if (used && cost && game.combat?.started) await spendActions(actor, cost, "standard");')
       && getTrait("whimsical-majin-wild-round").script.includes("instantModeOn(0, wild-round);")
       && getTrait("whimsical-majin-wild-round").script.includes("instantModeOff(wild-round);"),
     CH.includes("mishap: (hit && !automatic && ((defense === \"parry\") || DODGE_DEFENCES.includes(defense)) && answer && mishapOpen(target, attacker)) ? \"offered\" : null,")
       && CH.includes("add(`mishap:${branch.uuid}`, `Majin Mishaps at ${nameOf(branch.uuid)}`, \"Trait\", "),
     MN.includes('.filter(([key, value]) => key.startsWith("counterMark.") && (value === true))') && CH.includes("(getTrait(key)?.counterMark === true)"),
     CH.includes('await answerFor(target, "hit-unharmed", { attackerUuid: attack?.attackerUuid ?? "", ...uncounted });'),
     // Gone over (2026-12-22): not hit by any defence; the Threshold's card asking with the one crossed; a Burst Limit never left out of reach.
     getTrait("whimsical-majin-majin-mishaps").script.includes("[triggered/not-hit, 1/round, outOfSequence, effect 3]") && getTrait("autonomous-ultra-instinct-angelic-instinct").script.includes("[triggered/not-hit, effect 2]"),
     CH.includes('threshold: card.threshold ?? "", from: card.thresholdFrom ?? "", knockerUuid: card.knockedBy ?? ""'),
     CH.includes("|| Boolean(burstLimitBlock(actor, entry.sourceId, entry.program.blocks?.[0])))"),
     CH.includes('fireMoment(actor, "steadfast-failed", {}, { blocks: byItself });')
       && fs.readFileSync(path.join(ROOT, "module", "conditions.mjs"), "utf8").includes('if (ended) await fireMoment(actor, "on-removed", context,')
       && fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8").includes("if (determined) extras = { ...(extras ?? {}), determinedFor: true };"),
     fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8").includes("if (card) for (const offer of taken.offered ?? []) await") && getTrait("oozaru-rampaging-assault").script.includes("offerOneOf(throw);")
       && CH.includes("if (attack.determinedNow) await determinedAttackEnds(attacker);") && CH.includes("...(determinedNow ? { determinedNow: true } : {}),") && getTrait("enraged-unleashed-rage").script.includes("offerDeterminedOneOf(basic-attack);")],
    [true, true, true, true, true, true, true, true, true, true]);
}

// --- Power Boost (the user's link, 2026-11-28): an Alternate Form of Power stacks ---------------------------------------------------
{
  const drainingAt = stacks => {
    const pb = transformation("power-boost", { active: true });
    const over = traitItem(pb, "power-boost-overflowing-power");
    const owner = { items: [pb, over], system: { resources: stacks ? { power: { stacks } } : {} } };
    pb.parent = owner; over.parent = owner;
    return T.combineAspects(owner).find(a => a.id === "draining")?.level ?? 0;
  };
  check("Power Boost: Draining a level a stack of Power (LV*)", [drainingAt(0), drainingAt(1), drainingAt(3)], [0, 1, 3]);
  const aspectsAt = mastery => {
    const at = transformation("power-boost", { active: true, mastery });
    const owner = { items: [at, ...["initial-power", "high-power", "maximum-power"].map(id => traitItem(at, `power-boost-${id}`))], system: { resources: {} } };
    for (const item of owner.items) item.parent = owner;
    const all = T.combineAspects(owner);
    return [all.some(a => a.id === "exhausting"), all.find(a => a.id === "scaling")?.level ?? 0, all.some(a => a.id === "realization")];
  };
  check("its Masteries: Exhausting gone, Realization, M levels of Scaling - 2 at most", [aspectsAt(0), aspectsAt(1), aspectsAt(2), aspectsAt(3)],
    [[true, 0, false], [false, 1, true], [false, 2, true], [false, 2, true]]);
  const pb = transformation("power-boost", { active: true, mastery: 3 });
  const ids = ["improved-power", "overflowing-power", "initial-power", "high-power", "maximum-power"];
  const slots = holding([pb, ...ids.map(id => traitItem(pb, `power-boost-${id}`))]).system.effects?.slots ?? {};
  check("its Traits: Power's most 2 higher with Maximum Power; Power on a Save Clash; Draining halved; Power kept M times; the Power Up as an Instant",
    [Object.values(T.bonusesOf(pb)).map(T.bonusWritten), slots["power.max"]?.add, slots["clash.powerSpend"], slots["draining.half"]?.add,
     slots["power.delayLoss"]?.add, slots["maneuver.high-power-power-up"]],
    [["1(T)", "1(T)", "1(T)", "1(T)", "1(T)"], 2, true, 1, 3, true]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), DU = fs.readFileSync(path.join(ROOT, "module", "durations.mjs"), "utf8");
  check("its machinery: Power boxes in a Clash's window; Power kept a Round; the Draining Aspect halved; the Resource filled on its clock",
    [CH.includes("const powered = powerClashOpen(actor, opened);") && CH.includes('if (powerSpent) await setResource(actor, "power", powerHeld - powerSpent, { options: { dbuOverflowing: true } });'),
     DU.includes("if (powerDone.length && await powerDelayed(actor, powerDone.length)) {"),
     getTrait("aspect-draining").script.includes("ki.value -= floor(3 * $level * $topReq / halved.draining);"),
     getTrait("power-boost-improved-power").script.includes("fillResourceFor(power, next-turn);")],
    [true, true, true, true]);
}

// --- Majin Power (the user's link, 2026-11-28): a Variant of Power Boost for Majins -----------------------------------------------------
{
  const file = T.transformationFile("majin-power");
  check("Majin Power: Power Boost's Improved Power, Paranormal Power for Overflowing Power, its own Mastery Traits",
    T.traitFilesFor(file).map(trait => trait.name).sort(),
    ["High Majin Power", "Improved Power", "Initial Majin Power", "Maximum Majin Power", "Paranormal Power"]);
  const aspectsAt = mastery => {
    const at = transformation("majin-power", { active: true, mastery });
    const owner = { items: [at, ...T.traitFilesFor(file).map(trait => traitItem(at, trait.id))], system: { resources: { power: { stacks: 3 } } } };
    for (const item of owner.items) item.parent = owner;
    const all = T.combineAspects(owner);
    return [all.find(a => a.id === "draining")?.level ?? 0, all.some(a => a.id === "exhausting"), all.find(a => a.id === "scaling")?.level ?? 0,
      all.find(a => a.id === "natural")?.level ?? 0];
  };
  check("its Aspects: Draining 1 whatever the Power (not Power Boost's); Mastered, Draining and Exhausting gone, Scaling M (2 at most), Natural at 3",
    [aspectsAt(0), aspectsAt(1), aspectsAt(3)], [[1, true, 0, 0], [0, false, 1, 0], [0, false, 2, 1]]);
  const mp = transformation("majin-power", { active: true, mastery: 3 });
  const slots = holding([mp, ...T.traitFilesFor(file).map(trait => traitItem(mp, trait.id))]).system.effects?.slots ?? {};
  check("its Traits: Power's most 2 higher; Power on a Healing Surge, its Category, its attack; no Power spent on a Save Clash (Overflowing Power's)",
    [slots["power.max"]?.add, slots["surge.powerSpend"], slots["surge.powerCategory"], slots["surge.powerAttack"], slots["clash.powerSpend"]],
    [2, true, true, true, undefined]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("its machinery: Power spent on a Healing Surge, said as spent; the Intervene's Option to what frees a Counter Maneuver",
    [CH.includes('...(poweredLife ? ["@powered[Paranormal Power]"] : [])].join(" + ");') && CH.includes('await answerFor(actor, "power-spent", { spent });'),
     CH.includes("await payCounter(actor, maneuver, maneuver.actionCost ?? 1, { defence: effect })"),
     // Its Ki not there after all: what paid for it back (2026-12-27).
     CH.includes("interveneOptionCost(effect, actor))) {\n    await counterBack(actor, counterPaid, maneuver.actionCost ?? 1);")],
    [true, true, true]);
}

// --- Godly Powers (the user's link, 2026-11-28): a Legendary Form of Divine Ki ---------------------------------------------------------
{
  const file = T.transformationFile("godly-powers");
  const aspectsAt = mastery => {
    const at = transformation("godly-powers", { active: true, mastery });
    const owner = { items: [at, ...T.traitFilesFor(file).map(trait => traitItem(at, trait.id))], system: { resources: {} } };
    for (const item of owner.items) item.parent = owner;
    const all = T.combineAspects(owner);
    return [all.find(a => a.id === "draining")?.level ?? 0, all.find(a => a.id === "scaling")?.level ?? 0, all.find(a => a.id === "natural")?.level ?? 0];
  };
  check("Godly Powers: Legendary, 25, 4+; Draining 2 less M, Scaling M, Natural 2 at the second Mastery", [T.kindOf(file), file.subtype,
    aspectsAt(0), aspectsAt(1), aspectsAt(2)], ["form", "legendary", [2, 0, 0], [1, 1, 0], [0, 2, 2]]);
  const gp = transformation("godly-powers", { active: true, mastery: 2 });
  // Its God Maneuvers chosen as it is gained - written in, as the window does.
  const chosen = trait => { const item = traitItem(gp, trait.id);
    item.system.chosen = [{ key: trait.id, value: "divine-attack" }, { key: `${trait.id}#2`, value: "divine-flex" }, { key: `${trait.id}#3`, value: "divine-pulse" }];
    return item; };
  const slots = holding([gp, ...T.traitFilesFor(file).map(chosen)]).system.effects?.slots ?? {};
  // Ticked Active, not entered through the Maneuver (Sereh's, 2026-11-29): the God Ki Aspect makes its Divine Ki pay as Ki all the same.
  const ticked = holding([gp, ...T.traitFilesFor(file).map(chosen)]).system;
  check("Godly Powers ticked on: its Divine Ki usable as Ki (the God Ki Aspect), no God Ki State entered", [ticked.divineKi?.active, ticked.divineKi?.access,
    (Number(ticked.states?.["god-ki"]) || 0) > 0], [true, true, false]);
  check("its Traits: Divine Ki on a roll, a Might Clash, from a Ki Surge; a Divine wager doubled; both of Realm (4); Superior's 2nd effect gone; a Clash won M times",
    [slots["roll.divineSpend"], slots["clash.divineMight"], slots["surge.kiToDivine"], slots["wound.divineWagerDouble"], slots["realm.both"],
     slots["superior.noExtraDamage"], slots["clash.godlyWin"]?.add, slots["maneuver.among-gods-power-up"],
     [getTrait("godly-powers-godly-training").choose, getTrait("godly-powers-godly-training").choose3]],
    [true, true, true, true, true, true, 2, true, ["godManeuver", "godManeuver"]]);
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), MN = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  const AC = fs.readFileSync(path.join(ROOT, "module", "data", "actor-character.mjs"), "utf8");
  check("its machinery: Divine Ki spent said (price, wager, roll, Clash); its Wound - the price less a Divine wager, and the Strike's; usable out of God Ki; won instead out of God Ki",
    [(MN.match(/divineSpent\(actor, /g) ?? []).length >= 3, CH.includes("const spent = Math.max(0, (Number(attack.paid?.divine) || 0) - wager) + (Number(attack.result?.strike?.divineSpent) || 0);"),
     AC.includes('(this.effects?.slots?.["divineKi.usable"] === true);'), CH.includes("else if (await godlyWins(clash, challenger, defender,"),
     getTrait("godly-powers-godly-training").script.includes("outOfSequenceOn(2);")],
    [true, true, true, true, true]);
  // Its 3 God Maneuvers asked together, in one window, as the Wild Cards are (the user's, 2026-11-28) - any two or three `choose`, each
  // later list following the earlier picks: Functional Purpose's "2+ Skill Ranks" counts the Rank just picked above it.
  const RM = await import(pathToFileURL(path.join(ROOT, "module", "racial.mjs")).href);
  const RC = fs.readFileSync(path.join(ROOT, "module", "racial.mjs"), "utf8");
  globalThis.Handlebars ??= { escapeExpression: text => String(text ?? "") };
  const fields = {};
  const fakeRoot = { querySelector: selector => { const name = /name="([^"]+)"/.exec(selector)?.[1];
    return fields[name] ??= { value: "", options: [], listeners: [], addEventListener(kind, fn) { this.listeners.push(fn); },
      set innerHTML(html) { this.options = [...html.matchAll(/value="([^"]*)"/g)].map(match => match[1]);
        if (!this.options.includes(this.value)) this.value = this.options[0] ?? ""; } }; }, querySelectorAll: () => [] };
  const fp = getTrait("functional-purpose");
  const page = await RM.traitPage(fp, { system: { skills: { acrobatics: { ranks: 1 }, stealth: { ranks: 2 } } } }, []);
  page.wire(fakeRoot);
  const listFor = first => { fields.choice1.value = first; fields.choice1.listeners.forEach(fn => fn()); return fields.choice2.options; };
  const withAcrobatics = listFor("acrobatics"), withBluff = listFor("bluff");
  check("two or three choices asked in one window, the later lists following the first: Functional Purpose's 2+ Ranks counts the Rank just picked",
    [RM.togetherChoices(getTrait("godly-powers-godly-training")), RM.togetherChoices(getTrait("suppressed-divinity-divine-role")),
     RM.togetherChoices(fp), RM.togetherChoices(getTrait("favored-technique")), RM.togetherChoices({ choose: "godManeuver" }),
     withAcrobatics.includes("acrobatics"), withAcrobatics.includes("stealth"), withBluff.includes("acrobatics"), withBluff.includes(""),
     RC.includes("if (!named && !presets && togetherChoices(source)) {"), RC.includes("render: (event, dialog) => page.wire(dialog.element),")],
    [3, 2, 2, 0, 0, true, true, false, true, true, true]);
}

// --- Super Saiyan Form's Extra Dice once more (the user's report, 2026-11-29); Impediment's one instance off -------------------------------
{
  const prepared = conditions => {
    const ssj = transformation("super-saiyan-1", { active: true });
    const parent = new ActorStub({}, { strict: false });
    parent.items = [ssj];
    for (const item of parent.items) item.parent = parent;
    parent.uuid = "Actor.me";
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), conditions }, { parent, strict: false });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    return Number(model.effects.slots["dice.extra.times"]?.add) || 0;
  };
  check("Super Saiyan 1: the Tier of Power Extra Dice applied once more (dice.extra.times, what the rolls read); with Impediment, back to once",
    [prepared({}), prepared({ impediment: 1 })], [1, 0]);
  const CHD = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("the rolls take the own instance off below none (Impediment alone), in the roll and in its window",
    [CHD.includes("&& (extraTimes(actor, combatRollOf(slot), signatureRoll) < 0)) extraDice = \"\";"),
     CHD.includes("const ownOff = !groups && (extraTimes(actor, combatRollOf(slot), signature) < 0);")], [true, true]);
}

// --- A Stress Test's Reroll (the user's report, 2026-11-29: no Reroll on it, Karmic Chance's "any die" among them) ------------------------
{
  const CHR = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n");
  check("a Stress Test's roll a lone Check, what it settled recorded on its card, and judged again by resettleCheck - entering and staying in alike",
    [CHR.includes("get stress() { return [STRESS_FLAG, unsettleStress, settleStress]; }"),
     CHR.includes('settles: { kind: "stress", messageId: outcome.id }, against: { tn: Number(requirement) || 0 } });'),
     (CHR.match(/markStressCheck\(rollMessage,/g) ?? []).length, CHR.includes("return record(card, true, done);") && CHR.includes("return { card, done: { was, leftIds, preludes, cost, cameIds: usedNow.filter(id => !usedBefore.includes(id)), leftStates:"),
     CHR.includes('if (made.done.success) {') && CHR.includes("if (!made.done.wasExhausted) {\n    await (await import(\"./conditions.mjs\")).setCondition(actor, \"stress-exhaustion\", 0);\n    await clockOff("),
     CHR.includes("done: { success, rolled: total, ...kept, wasExhausted, lifted: made.done?.lifted ?? 0 }")],
    [true, true, 3, true, true, true]);
}

// --- Steaming Fury (2) (the user's, 2026-11-29): the Sphere's Squares Obscured - everyone standing in it, Allies too ----------------------
{
  const CHS = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n");
  const from = CHS.indexOf("export async function steamCloud(");
  const body = CHS.slice(from, CHS.indexOf("\n}\n", from) + 2).replace("export async function", "async function");
  const { withinSquares } = await import(modUrl("allies.mjs"));
  const token = (name, x, y) => { const actor = { uuid: `Actor.${name}`, name }; const t = { actor, document: { x, y, width: 1, height: 1, parent: { id: "s" } } };
    actor.getActiveTokens = () => [t]; actor.documentName = "Actor"; return t; };
  const Z = await import(modUrl("zones.mjs"));
  const majin = token("majin", 500, 500), ally = token("ally", 600, 500), foe = token("foe", 700, 600), far = token("far", 1000, 500);
  const marked = [];
  for (const each of [majin, ally, foe, far]) each.actor.system = { effects: { slots: {} } };
  const opened = [];
  let map = null;
  const run = new Function("game", "canvas", "withinSquares", "SPHERE_RADIUS", "markUntilNextTurn", "zonesOpen", "openZone", "magnitudeStep",
    "sphereSquares", "middleSquare", "getTrait", "EDGES", `${body}; return steamCloud;`)({ users: { find: () => null, activeGM: null }, user: { targets: [] } },
    { tokens: { placeables: [majin, ally, foe, far] } }, withinSquares, { standard: 3, large: 4, destructive: 6 },
    async (by, who) => { marked.push(who.name); }, () => map, async (by, zone, clock) => { opened.push([zone.quality, zone.magnitude, zone.squares.length, clock]); return "z"; },
    Z.magnitudeStep, Z.sphereSquares, Z.middleSquare, getTrait, { END: "end" });
  globalThis.canvas = { grid: { size: 100 }, tokens: { placeables: [majin, ally, foe, far] } };
  await run(majin.actor);
  delete globalThis.canvas;
  check("Steaming Fury (2): the Majin and everyone in the Standard Sphere Smoked - the Ally and the Opponent; not one beyond it",
    marked.sort(), ["ally", "foe", "majin"]);
  // On a map it can be drawn on, a zone and no mark: Standard, a Magnitude more with Scalding Assault (2), Destructive where named.
  map = { x: 500, y: 500, width: 1, height: 1, parent: { grid: { size: 100 } } };
  marked.length = 0;
  await run(majin.actor);
  majin.actor.system.effects.slots["steamCloud.magnitude"] = { add: 1 };
  await run(majin.actor);
  await run(majin.actor, "destructive");
  check("and on the map, its Squares: Standard, Large with Scalding Assault (2), Destructive with Vigorous Boil, till the end of your next turn; nobody marked",
    [opened, marked], [[["obscured", "standard", 49, { edge: "end", next: true }], ["obscured", "large", 81, { edge: "end", next: true }],
      ["obscured", "destructive", 169, { edge: "end", next: true }]], []]);
}

// --- Master of Ki (the user's link, 2026-11-28): a Greater Mind Awakening -------------------------------------------------------------
{
  const file = T.transformationFile("master-of-ki");
  const trait = getTrait("master-of-ki-refined-control");
  const mk = transformation("master-of-ki", { active: true, stacks: 1 });
  const slots = holding([mk, ...T.traitFilesFor(file).map(each => traitItem(mk, each.id ?? each))]).system.effects?.slots ?? {};
  check("Master of Ki: a Greater Mind Awakening, Tier 2+, its bonuses; Refined Control a Technique Talent and a Transcendent choice",
    [T.kindOf(file), file.subtype, file.origin, file.tier, file.bonuses, trait.grantsTalentChoiceFrom, trait.choose, trait.grantsAspectTo],
    ["awakening", "greater", "mind", "2+", ["AG +1", "FO +1", "TE +1", "IN +1", "MA +1"], "technique", "transcendentMastered", "$choice = Perfect Ki Control"]);
  check("its Traits: Surgency 1(T); the Advantage box open; (5) on declaring with Efficiency or 2+ Homing; (7) a damage cut; (4) above half before Ki Multiplier",
    [slots["signature.efficientAdvantage"], trait.script.includes('requires usingSignature && (advantageRanksAtLeast("efficiency", 1) || advantageRanksAtLeast("homing", 2));'),
     trait.script.includes("[triggered/damage-cut, 1/round, effect 7]"), trait.script.includes("if (kiAboveHalfBase) {")],
    [true, true, true, true]);
  const C = await import(pathToFileURL(path.join(ROOT, "module", "effects", "conditions.mjs")).href);
  const { compile } = await import(pathToFileURL(path.join(ROOT, "module", "effects", "parser.mjs")).href);
  const ask = (text, scope) => C.evaluate(compile(`[passive]\nrequires ${text};\nsurgency += 1;`).program.blocks[0].requires, { errors: [], ...scope });
  check("advantageRanksAtLeast counts a rank an entry; kiAboveHalfBase reads the Maximum before Ki Multiplier",
    [ask('advantageRanksAtLeast("homing", 2)', { context: { maneuver: { advantages: ["homing", "homing"] } } }),
     ask('advantageRanksAtLeast("homing", 2)', { context: { maneuver: { advantages: ["homing", "efficiency"] } } }),
     ask('advantageRanksAtLeast("efficiency", 1)', { context: { maneuver: { advantages: ["homing", "efficiency"] } } }),
     ask("kiAboveHalfBase", { data: { ki: { value: 60, max: 200 }, parent: { _dbuKiMaxBase: 100 } } }),
     ask("kiAboveHalfBase", { data: { ki: { value: 50, max: 200 }, parent: { _dbuKiMaxBase: 100 } } })],
    [true, false, true, true, false]);
  // (5), (6) in the one window that adds Advantages (the user's, 2026-11-28): the box shown, open only while the attack qualifies with
  // what the window adds - Energy Control's Homing a toggle there, paid with the price, not asked again.
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8"), CHM = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("one window for what adds an Advantage: the efficient box followed live, Energy Control's Homing a toggle, both counted for (5)",
    [UM.includes('root.querySelector("[data-energy-homing]")?.checked ? "homing" : ""];'), UM.includes("const open = (efficiency >= 1) || (homing >= 2);"),
     UM.includes("const efficient = qualifies ? efficientOffered.find(entry => entry.def.id === answers.efficientAdvantage)?.def : null;"),
     UM.includes("answers.energyHomingAsked = true;"), UM.includes("...(declaredAdvantages ? { advantages: declaredAdvantages } : {}),"),
     CHM.includes("const homingAsked = homingAvailable && Boolean(declared?.energyHomingAsked);"),
     ask('advantageRanksAtLeast("homing", 2)', { context: { advantages: ["homing", "homing"], maneuver: { advantages: ["homing"] } } })],
    [true, true, true, true, true, true, true]);
  // (8): the Transformation chosen gains Perfect Ki Control - here a Fully Mastered Lightspeed Mode.
  const ls = transformation("lightspeed-mode", { active: false, grade: 1, mastery: 9 });
  const refined = traitItem(mk, trait.id);
  refined.system.chosen = [{ key: trait.id, value: "lightspeed-mode" }];
  const actor = holding([mk, ls, refined]);
  const lsItem = ls;
  check("(8) the Transformation chosen gains Perfect Ki Control; none chosen, none",
    [T.aspectsOf(lsItem, actor.items).some(aspect => aspect.id === "perfect-ki-control"),
     T.aspectsOf(lsItem, [mk, ls, traitItem(mk, trait.id)]).some(aspect => aspect.id === "perfect-ki-control")], [true, false]);
  // The owner's report, 2026-12-22: no Form could be chosen - the Transcendent Aspect is an Enhancement's alone, asked of a Form too.
  const R8 = await import(modUrl("racial.mjs"));
  const ssj2 = transformation("super-saiyan-2", { mastery: 2 }), ssj3 = transformation("super-saiyan-3", { mastery: 1 }),
    evolved = transformation("golden-oozaru"), kaioken = transformation("kaioken", { mastery: 9 });
  const choosing = traitItem(mk, trait.id);
  const mine = holding([mk, ssj2, ssj3, evolved, kaioken, ls, choosing]);
  choosing.actor = mine;
  choosing.update = async changes => { for (const [key, value] of Object.entries(changes)) globalThis.foundry.utils.setProperty(choosing, key, value); };
  const offered = (await R8.choicesFor("transcendentMastered", trait, { actor: mine })).map(([value, label]) => [value, / \(not Fully Mastered\)$/.test(label)]);
  const controlled = item => T.aspectsOf(item, mine.items).some(aspect => aspect.id === "perfect-ki-control");
  const beforeIt = controlled(ssj2);
  await R8.changeChoice(choosing, 1, "super-saiyan-2");
  check("(8) offers every Form, Evolved Stages too, and a Transcendent Enhancement - no other; one not Fully Mastered last, said so; chosen, it gains the Aspect",
    [offered.slice(1).filter(([, short]) => !short).map(([id]) => id).sort(), offered[0], offered.at(-1), beforeIt, controlled(ssj2), controlled(ssj3),
     choosing.system.chosen.map(entry => entry.value)],
    [["golden-oozaru", "lightspeed-mode", "super-saiyan-2"], ["", false], ["super-saiyan-3", true], false, true, false, ["super-saiyan-2"]]);
}

// --- What is [Permanent] about a Transformation's own Aspects holds as it is entered (Sereh's check, the owner's character, 2026-12-22: Godly
// Powers, Fully Mastered, asked its Stress Test - its Natural (LV2) was read only in it) ------------------------------------------------
{
  const { allTraits: every } = await import(modUrl("effects/traits.mjs"));
  const told = every().filter(trait => trait.transformation && trait.slot && trait.aspects && /\(\d+\)-\[[^\]]*Permanent[^\]]*\]:[^\n]*Aspect/.test(String(trait.text ?? "")));
  check("every Trait whose [Permanent] effect changes its Transformation's Aspects says so (`permanent:`)",
    [told.length > 8, told.filter(trait => !String(trait.permanent ?? "").trim()).map(trait => trait.id)], [true, []]);
  const mastered = (id, mastery) => {
    const own = transformation(id, { mastery });
    return holding([own, ...T.traitFilesFor(T.transformationFile(id)).map(each => traitItem(own, each.id))]);
  };
  const standing = actor => {
    const aspects = T.aspectsOf(actor.items[0], actor.items).map(aspect => `${aspect.id}${aspect.level ? ` ${aspect.level}` : ""}`);
    return ["draining", "exhausting", "realization", "scaling", "natural"].map(id => aspects.find(each => each.split(" ")[0] === id) ?? "").filter(Boolean);
  };
  check("Godly Powers, Majin Power, Power Boost out of use, Mastered: Draining and Exhausting lost, Scaling and Natural had - no Stress Test for the first two",
    [standing(mastered("godly-powers", 2)), standing(mastered("majin-power", 3)), standing(mastered("power-boost", 1)), standing(mastered("godly-powers", 0)),
     ["godly-powers", "majin-power"].map((id, at) => (actor => T.stressRequirementFor(actor, actor.items[0]).natural)(mastered(id, 2 + at)))],
    [["scaling 2", "natural 2"], ["realization", "scaling 2", "natural 1"], ["realization", "scaling 1"], ["draining 2"], [true, true]]);
  // And every other (the owner asked, 2026-12-22): out of use as in it, at each Mastery - but where a [Passive] effect changes them, which holds
  // in it alone. Power Boost had a level of Scaling more out of it, Pure Form more than its "(max. 2)" in and out.
  const unlike = [];
  let compared = 0;
  const scene = globalThis.canvas;
  globalThis.canvas = { tokens: { placeables: [] } };
  for (const file of T.transformationFiles().filter(each => T.kindOf(each) !== "awakening")) {
    for (let mastery = 0; mastery <= T.masteryMax(file); mastery++) {
      compared++;
      const [out, within] = [false, true].map(active => {
        const own = transformation(file.id, { mastery, active });
        const actor = holding([own, ...T.traitFilesFor(file).map(each => traitItem(own, each.id))]);
        return JSON.stringify(T.aspectsOf(own, actor.items).map(aspect => `${aspect.id} ${aspect.level ?? ""}`).sort());
      });
      if (out !== within) unlike.push(file.id);
    }
  }
  if (scene === undefined) delete globalThis.canvas;
  else globalThis.canvas = scene;
  check("every Transformation's Aspects the same out of use as in it, at each Mastery - Evil Aura's, Super Demon's and the Forms of Love's [Passive] ones aside, and Over Full Power's (Full Power beneath it or not)",
    [compared > 100, [...new Set(unlike)].sort()], [true, ["evil-aura", "formation", "over-full-power", "style-of-formation", "super-demon"]]);
  const scaling = (id, mastery) => (actor => T.aspectsOf(actor.items[0], actor.items).find(aspect => aspect.id === "scaling")?.level ?? 0)(mastered(id, mastery));
  check("\"M levels of the Scaling Aspect (max. 2)\": Power Boost, Majin Power, and Pure Form - whose Legendary Chaos gives 2 more",
    [["power-boost", 3], ["majin-power", 3], ["pure-form", 1], ["pure-form", 2], ["pure-form", 3], ["pure-form", 4]].map(([id, mastery]) => scaling(id, mastery)),
    [2, 2, 1, 2, 2, 4]);
  check("each of them told by its text, written so", every().filter(trait => trait.slot && /M levels of the Scaling Aspect \(max\. 2\)/.test(String(trait.text ?? "")))
    .map(trait => [trait.id, String(trait.aspects).includes("+Scaling (LV M,max 2)") || String(trait.aspects).includes("+Scaling (LV M, max 2)")]).sort(),
    [["majin-power-initial-majin-power", true], ["power-boost-initial-power", true], ["pure-form-directed-chaos", true], ["savior-from-heaven-steel-muscles-iron-bones", true]]);
}

// --- Adversary Transformations kept out of a Character's Add window (the user's, 2026-11-28) -------------------------------------------
{
  const only = T.transformationFiles().filter(file => T.adversaryOnly(file)).map(file => file.id).sort();
  const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
  check("the 16 whose Prerequisite is \"This character is an Adversary\" are an Adversary's alone, no other; the Add window offers them to an Adversary only",
    [only.length, only.includes("raid-boss"), only.includes("terrifying-teamwork"), only.includes("adversary-burst"), only.includes("kaioken"),
     // An Optional Rule's offered only while that rule is in play (tests/optional-rules.mjs).
     fs.readFileSync(path.join(ROOT, "module", "transformation-menu.mjs"), "utf8").includes("transformationFiles().filter(file => (isAdversary(actor) || !adversaryOnly(file))")],
    [16, true, true, true, false, true]);
}

// --- Perfected Constraint (the user's link, 2026-11-28): a Generic Evolved Stage on a Glowing Form --------------------------------------
{
  const file = T.transformationFile("perfected-constraint");
  const pc = transformation("perfected-constraint", { active: true });
  const ssj1 = transformation("super-saiyan-1", { active: true });
  check("Perfected Constraint: Evolved, Generic, +4; its Tier the Original's (\"Equal to Original Form\" - Super Saiyan 1's 2)",
    [T.kindOf(file), file.evolvedType, file.stress, T.tierRequirementOf(pc, file, [ssj1, pc], ssj1)], ["evolved", "Generic", "+4", 2]);
  const slots = holding([pc, traitItem(pc, "perfected-constraint-withdrawn-aura")]).system.effects?.slots ?? {};
  check("Withdrawn Aura: Draining from Life; no Reduced Momentum; the Extra and Greater Dice a Category; Power kept for Life",
    [slots["draining.toLife"], slots["momentum.noReduced"], slots["dice.extra.category"]?.add, slots["dice.greater.category"]?.add, slots["power.keepForLife"]],
    [true, true, 1, 1, true]);
  const DU = fs.readFileSync(path.join(ROOT, "module", "durations.mjs"), "utf8");
  check("its machinery: the Draining Aspect's Life; the stacks of Power kept, a clock to the end of the next turn, once a stack",
    [getTrait("aspect-draining").script.includes('if (flagged("draining.toLife")) {') && getTrait("aspect-draining").script.includes("life.value -= floor(3 * $level * $topReq / halved.draining);"),
     DU.includes("...lifeDone.map(entry => ({ ...entry, edge: EDGES.END, edges: 1, lifeKept: true }))")], [true, true]);
  // The user's, 2026-11-28: spent or taken off by an effect too - Initial Power (4) as well, but not Overflowing Power (2)'s spending.
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), DT = fs.readFileSync(path.join(ROOT, "module", "dbu-ttrpg.mjs"), "utf8");
  check("Power lost any other way: asked by a hook, a clock's own and an Encounter's ends left out; Overflowing Power's spending marked; given back with clocks of their own",
    [DU.includes("export function registerPowerLossHooks() {") && DT.includes("registerPowerLossHooks();"),
     DU.includes('return writeOn(actor, { "system.resources": replaceObject(resources) }, { dbuPowerClock: true });'),
     DU.includes("if (options.dbuPowerClock || options.dbuPowerKept || options.dbuEncounterStart || !globalThis.game?.combat?.started) return;"),
     DU.includes("if (!overflowing && await powerDelayed(actor, lost)) kept = { edge: EDGES.ROUND, edges: 2, delayed: true };"),
     CH.includes('await setResource(actor, "power", powerHeld - powerSpent, { options: { dbuOverflowing: true } });')],
    [true, true, true, true, true]);
}

// --- Entering one, and the States had with it (found playing two characters out, 2026-12-22) ------------------------------------------
{
  const { reactiveFor, answersEntering, dodgeOnly, usesLeft, usesRunning } = await import(modUrl("effects/registry.mjs"));
  const enraged = transformation("enraged", { active: true });
  const blue = transformation("super-saiyan-blue", { active: true });
  const legendary = transformation("legendary-evolved", { active: true });
  const kaioken = transformation("kaioken", { active: true, grade: 1 });
  const actor = holding([enraged, blue, legendary, traitItem(enraged, "enraged-explosive-fury"), traitItem(legendary, "legendary-evolved-unstoppable-legend")]);
  actor.items.get ??= function (id) { return this.find(each => each.id === id); };
  const answering = entered => reactiveFor(actor).filter(entry => (entry.program.blocks[0].moment === "transform") && answersEntering(actor, entry, entered))
    .map(entry => entry.sourceId.startsWith("aspect:") ? entry.sourceId : getTrait(actor.items.get(entry.sourceId).flags["dbu-ttrpg"].sourceId).id).sort();
  check("entering one: its own Triggered/Transform effects and its Aspects', not those of another in use with it - but for what answers any",
    [answering([blue.id]), answering([enraged.id])],
    [["aspect:god-ki", "legendary-evolved-unstoppable-legend"],
      ["aspect:innate-state", "enraged-explosive-fury", "legendary-evolved-unstoppable-legend"]]);
  check("... which of them are entered: with an Evolved Stage, the Form it is on too; one that came with it (Linked); none that was in use",
    [T.enteredWith(actor, [legendary.id], [enraged.id, blue.id]), T.enteredWith(actor, [blue.id], [legendary.id]), T.enteredWith(actor, [enraged.id], [blue.id, legendary.id])]
      .map(ids => ids.map(id => actor.items.get(id).name)),
    [["Legendary", "Super Saiyan Blue"], ["Super Saiyan Blue", "Enraged"], ["Enraged"]]);
  const { transformationQuestion: asks } = await import(modUrl("aside.mjs"));
  check("enteredKind of an Aspect: Unstoppable Legend (3) for one with the Super Saiyan Form Aspect alone, an Evolved Stage having its Form's",
    [blue, enraged, legendary].map(each => asks("enteredKind", actor, each.id, "aspect:super-saiyan-form")), [true, false, true]);
  // Super Saiyan 2 inherits Super Saiyan 1's Traits: Golden Power (3) answers entering it, though Super Saiyan 1 is not in use.
  const one = transformation("super-saiyan-1", { active: false, mastery: 1 }), two = transformation("super-saiyan-2", { active: true, mastery: 1 });
  const golden = traitItem(one, "super-saiyan-1-golden-power");
  const line = holding([one, two, golden, transformation("kaioken", { active: true, grade: 1 })]);
  const goldenAnswers = entered => reactiveFor(line).filter(entry => (entry.sourceId === golden.id) && (entry.program.blocks[0].moment === "transform")
    && answersEntering(line, entry, entered)).length;
  check("a lower Stage's Trait, inherited, answers entering the higher Stage - and not Kaioken beside it",
    [T.traitThrough(line, one.id) === two.id, goldenAnswers([two.id]), goldenAnswers([line.items.at(-1).id])], [true, 2, 0]);
  check("whose a State is: Innate State's by what its brackets name, God Ki's by having it, among those entered",
    [T.aspectOwners(actor, "innate-state", "raging"), T.aspectOwners(actor, "innate-state", "mindful"), T.aspectOwners(actor, "god-ki", "god-ki"),
     T.aspectOwners(actor, "god-ki", "god-ki", [enraged.id])], [[enraged.id], [], [blue.id], []]);

  // Left with the Transformation: what each added taken back, and a State another still has them in kept.
  const clock = (key, transformation, levels = 1) => ({ kind: "state", key, edge: "encounter", edges: 0, source: key, transformation, levels });
  const kept = { kind: "state", key: "raging", edge: "end", edges: 1, source: "other", transformation: "", levels: 1 };
  const player = { items: [enraged, blue, kaioken], flags: {}, system: { states: { raging: 3, "god-ki": 1 },
    timed: [clock("raging", enraged.id), clock("raging", enraged.id), clock("god-ki", blue.id), kept] },
    getFlag: () => ({ raging: 3, "god-ki": 1 }),
    update: async function (changes) { for (const [path, value] of Object.entries(changes)) if (path.startsWith("system.")) this.system[path.slice(7)] = value?._replacement ?? value?.value ?? value; } };
  let sums = { raging: 3, "god-ki": 1 };
  player.getFlag = () => sums;
  enraged.system.active = false;
  let gone = null;
  try { gone = await T.releaseStates(player); } catch (error) { gone = String(error); }
  check("leaving Enraged: its two clocks off, nobody else's; said, to be put back should the Stress Test be turned round",
    [Array.isArray(gone) ? gone.map(entry => [entry.key, entry.transformation]) : gone, player.system.timed.map(entry => entry.key)],
    [[["raging", enraged.id], ["raging", enraged.id]], ["god-ki", "raging"]]);
  enraged.system.active = true;
  check("nothing left, nothing off", await T.releaseStates(player), []);
  // Unleash Dormant Power's Stress Bonus (the review, 2027-01-01): "until they leave that Transformation" - it came back each time that one was entered again.
  {
    const lender = through => { const flags = { stressLent: { amount: 2, source: "Unleash Dormant Power", through } };
      return { items: [enraged, blue], system: { timed: [] }, getFlag: (scope, key) => flags[key], update: async changes => { if ("flags.dbu-ttrpg.stressLent" in changes) flags.stressLent = changes["flags.dbu-ttrpg.stressLent"]; } }; };
    const inIt = lender([enraged.id]), entering = lender([]);
    await T.releaseStates(inIt); await T.releaseStates(entering);
    const held = [Boolean(inIt.getFlag("", "stressLent")), Boolean(entering.getFlag("", "stressLent"))];
    enraged.system.active = false;
    await T.releaseStates(inIt);
    enraged.system.active = true;
    const chatText = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("the Stress Bonus lent for a Transformation: kept in it and while it is being entered, gone once it is left; entered by a Reroll, had too",
      [held, inIt.getFlag("", "stressLent"), chatText.includes("if (item && into.stressLent) {"), chatText.includes("if (lent && !lent.through?.length) into = { ...into, stressLent:")], [[true, true], null, true, true]);
  }
  const TF = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8"), CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
  check("however it is left - another entered, reverted, taken away, unticked - and put back by a Stress Test turned round",
    [(TF.match(/await releaseStates\(actor\);/g) ?? []).length, SH.includes('if ((field === "active") || recast) await releaseStates(this.actor);'),
     CH.includes("await T.restoreStates(actor, states.filter(entry => entry.key && back.includes(")], [4, true, true]);

  // A Dodge Roll's alone, not on one's own Strike; and a use counted while it runs.
  const heart = getTrait("super-kaioken-power-of-a-heartbeat"), reflex = getTrait("lingering-instincts");
  const { compile: compileScript } = await import(modUrl("effects/parser.mjs"));
  const rolls = trait => (compileScript(trait.script).program.blocks ?? []).filter(block => block.moment === "combat-roll").map(dodgeOnly);
  check("Power of a Heartbeat (4) changes a Dodge Roll alone; Lingering Instincts (2) a Strike's too",
    [rolls(heart), rolls(reflex), CH.includes('.filter(entry => (side !== "attacker") || !dodgeOnly(entry.program?.blocks?.[0]));')], [[true], [false], true]);
  const once = { index: 2, budget: { encounter: 1 }, mode: "triggered", moment: "power" };
  const user = { uuid: "Actor.once", system: { talentUses: { round: [], encounter: [] } } };
  const before = usesLeft(user, "w", once).available;
  usesRunning.set("Actor.once", ["w#1"]);
  const during = usesLeft(user, "w", once, [1]).available;
  usesRunning.delete("Actor.once");
  check("Warrior's Pride (3): used, it is not offered again by what it sets off before its use is written", [before, during], [true, false]);
}

// --- Gravity, and the Power Threshold (gravity.mjs; the owner's links, 2026-12-22) --------------------------------------------------------
{
  const G = await import(modUrl("gravity.mjs")), P = await import(modUrl("planets.mjs"));
  const { whyNotSpecial, whyNotModify, getManeuver } = await import(modUrl("maneuvers.mjs"));
  const settings = game.settings;
  let places = {};
  game.settings = { ...settings, get: (scope, key) => (key === "places") ? places : settings?.get?.(scope, key) };
  const heavy = P.newPlanet({ size: 6, abnormal: 3, factors: ["gravity"] });
  const standing = (items, battlefield = {}, own = "") => {
    const actor = holding(items);
    Object.assign(actor.system.battlefield, battlefield);
    actor.system.gravityAcclimatization = own;
    return actor;
  };
  const plain = [], blue = () => [transformation("super-saiyan-blue", { active: true })];
  check("no planet, nothing set: no gravity to speak of", G.gravityOf(standing(plain)).suffered, 0);
  places = { planets: [heavy], planet: heavy.id };
  const of = (...args) => { const now = G.gravityOf(standing(...args)); return [now.intensity, now.acclimatization.total, now.suffered]; };
  check("the planet's; less one's Acclimatization, never below 0; another set by hand; none in Local Space",
    [of(plain), of(plain, {}, "2"), of(plain, {}, "6"), of(plain, { gravity: "1" }), of(plain, { gravity: "0" }), of(plain, { highEnvironment: 3 }), of(plain, { highEnvironment: 2 })],
    [[5, 0, 5], [5, 2, 3], [5, 6, 0], [1, 0, 1], [0, 0, 0], [0, 0, 0], [5, 0, 5]]);
  check("in a Form, half its Tier of Power Requirement rounded up (Super Saiyan Blue, 5+: 3); not a Null Stage's (the owner's), nor an Enhancement's unless Transcended",
    [blue(), [transformation("divine-acclimation", { active: true })], [transformation("kaioken", { active: true })],
     [transformation("saiyan-pride", { active: true, transcended: true })], [transformation("super-saiyan-blue", { active: false })]].map(items => of(items)[1]), [3, 0, 0, 1, 0]);
  const adversary = standing(plain);
  adversary.type = "adversary";
  const loose = G.gravityOf(adversary).suffered;
  adversary.system.gravityAcclimatization = "4";
  check("an Adversary nobody said it of is unaffected; said, it is theirs", [loose, G.gravityOf(adversary).suffered], [0, 1]);

  // On the sheet: a character worked out again there.
  const worked = gravity => {
    const parent = new ActorStub({}, { strict: false });
    parent.items = [];
    parent.uuid = "Actor.heavy";
    const model = new DBUCharacterData({ powerLevel: 12, battlefield: { gravity },
      progression: progressionTo(12).map(row => ({ ...row, attributes: { ...row.attributes, force: 1 } })) }, { parent, strict: false });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    return model;
  };
  const light = worked("0"), crushed = worked("2"), bT = light.baseTierOfPower;
  const skill = Object.keys(light.skills)[0];
  check("Gravity Intensity 2: Combat Rolls and Speed 2(bT) lower, Skill Bonuses and Stress Bonus 2 - named for it",
    [light.combat.strike - crushed.combat.strike, light.combat.dodge - crushed.combat.dodge, light.combat.wound.physical - crushed.combat.wound.physical,
     light.stressBonus - crushed.stressBonus, (crushed.effects.slots["skills.allBonus"]?.parts ?? []).filter(part => /^Gravity/.test(part.source)).map(part => part.value),
     (crushed.effects.slots["speed.all"]?.parts ?? []).filter(part => /^Gravity/.test(part.source)).map(part => part.value), (crushed.effects.errors ?? []).filter(each => /gravity/i.test(String(each)))],
    [2 * bT, 2 * bT, 2 * bT, 2, [-2], [-2 * bT], []]);
  check("a Skill's Bonus on the sheet, 2 lower", typeof light.skills[skill].bonus === "number" ? light.skills[skill].bonus - crushed.skills[skill].bonus
    : light.skills[skill].value - crushed.skills[skill].value, 2);
  check("no Soar at 2 or more", [1, 2].map(gravity => G.soarRefused(standing(plain, { gravity: String(gravity) })) !== ""), [false, true]);

  // The end of a turn, and Prone.
  const turned = async (battlefield, conditions = {}) => {
    const actor = standing(plain, battlefield);
    const wrote = [];
    actor.system.conditions = conditions;
    actor.system.defeated = false;
    actor.update = async changes => { wrote.push(changes); };
    actor.isOwner = true;
    try { return [await G.gravityTurnEnd(actor), wrote.length]; } catch (error) { return String(error); }
  };
  check("at the end of a turn: nothing at 1, back on the ground at 2, nothing for one who lies Prone already at 3 (the owner's)",
    [await turned({ gravity: "1", highEnvironment: 1 }), await turned({ gravity: "2", highEnvironment: 1 }), await turned({ gravity: "3" }, { prone: 1 })],
    [[[], 0], [["Gravity Intensity 2: back on the ground"], 1], [[], 0]]);

  // The Power Threshold.
  places = {};
  const tierSeven = items => { const actor = standing(items); actor.system.tierOfPower = 4; return actor; };
  const shatter = getManeuver("dimension-shatter");
  check("Power Threshold: the Tier of Power and the Form's; Dimension Shatter from 8, on the Power Up - and Divine Flame, considered one",
    [G.powerThresholdOf(tierSeven(plain)).total, G.powerThresholdOf(tierSeven(blue())).total, whyNotSpecial(tierSeven(plain), shatter) !== null, whyNotSpecial(tierSeven(blue()), shatter),
     whyNotModify(shatter, getManeuver("power-up")), whyNotModify(shatter, getManeuver("divine-flame")), whyNotModify(shatter, getManeuver("basic-attack")) !== null],
    [4, 9, true, null, null, null, true]);
  check("its price and its words on the card", [shatter.actionCost, shatter.kiCostPerTier, shatter.usageLimit, shatter.cardNote.includes("until the start of their next turn. Move onto it")],
    [1, 8, { amount: 1, per: "round" }, true]);
  game.settings = settings;
}

// --- Burst Limits (the user's, 2026-11-28): one an Encounter between all of them, never Automatic, no button -------------------------
{
  const { reactiveFor, burstLimitBlock, BURST_USE } = await import(modUrl("effects/registry.mjs"));
  const burstAt = (used, newLevel = false) => {
    const kaioken = transformation("kaioken", { active: true, grade: 1, newLevel });
    const actor = holding([kaioken, traitItem(kaioken, "kaioken-scarlet-multiplier")]);
    actor.system.talentUses = { round: [], encounter: used };
    const id = reactiveFor(actor).find(each => each.program.blocks[0].moment === "transform")?.blockId;
    // Set Automatic by hand, as an old sheet might have it.
    actor.getFlag = (scope, key) => ((key === "automatic") ? [id] : undefined);
    const entry = reactiveFor(actor).find(each => each.program.blocks[0].moment === "transform");
    return entry ? [entry.available, entry.armed, burstLimitBlock(actor, entry.sourceId, entry.program.blocks[0])] : null;
  };
  check("Kaioken's Burst Limit: open; spent by another's (the Encounter's one); open under New Level of Power; never Automatic, even set so",
    [burstAt([]), burstAt([BURST_USE]), burstAt([BURST_USE], true)],
    [[true, false, "shared"], [false, false, "shared"], [true, false, "newLevel"]]);
  const MR = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
  check("written as one is used; no Triggered/Automatic button on a Burst Limit",
    [MR.includes('for (const use of spent) if (burstLimitBlock(actor, use.sourceId, use) === "shared") encounter.push(BURST_USE);'),
     SH.includes("&& !burstLimitBlock(this.actor, entry.sourceId, entry.program.blocks[0]))")], [true, true]);
  // A second look (2026-11-28): offered on the card of entering its own Transformation alone, and two ticked at once neither taken;
  // a United Attack joiner's window offers neither Energy Control's Homing nor the efficient Advantage; Automatic declares hear the window's.
  const CHB = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), UMB = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  check("a Burst Limit on the card of its own Transformation alone, one ticked at a time; the joiner's window without them",
    // With its Evolved Stages entered with it (the Transformation window's stageIds), an Evolved Stage entered too.
    [CHB.includes('const transformContext = { evolvedEntered: (T.kindOf(T.fileOf(item)) === "evolved") || Boolean(into.stageIds?.length), enteredId: item.id,'),
     // Tension (an Optional Rule) holds an Unmastered one's back above Injured (optional-rules.mjs harness).
     CHB.includes("|| ((transformationOwnerOf(actor, entry.sourceId) === entered) && !held));"),
     CHB.includes('if (ticked.filter(entry => burstLimitBlock(actor, entry.sourceId, entry.program.blocks?.[0]) === "shared").length > 1) {'),
     UMB.includes("target, { joining: true });"), UMB.includes('const energyHomingOpen = !joining && (actor.system.effects?.slots?.["energyControl.homing"] === true)'),
     (UMB.match(/\.\.\.\(declaredAdvantages \? \{ advantages: declaredAdvantages \} : \{\}\),/g) ?? []).length],
    [true, true, true, true, true, 2]);
  // Energy Control's Homing, unpayable on top of the attack's price: shown off, not to be ticked, and not read (the user's, 2026-11-28).
  check("Energy Control's Homing off where its 2(T) cannot be paid after the attack's price - Ki, Divine Ki, Capacity",
    [UMB.includes("const homingPay = energyHomingOpen ? await energyHomingAffordable(actor, technique, declared) : null;"),
     UMB.includes('<input type="checkbox" name="energyHoming" data-energy-homing${off ? " disabled" : ""}/>'),
     UMB.includes('energyHoming: energyHomingOpen && homingPay.ok && box("energyHoming"),'),
     UMB.includes("if (!homingDivine && (kiAfter < cost)) {"), UMB.includes("if (capacityAfter < capacityNeed) {")],
    [true, true, true, true, true]);
}

// --- What a check of the day's work found (2026-11-28) -------------------------------------------------------------------------------
{
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
  check("Wild Round's count from an earlier entering cleared; its Instants a button on each Standard Maneuver (an Instant cannot follow an Instant); Majin Mishaps' Dodge again only while hit; Cataclysmic as an AoE keeps a Technique's Super Profile and its Ki",
    [CH.includes('if (burst) await actor.unsetFlag(SCOPE, "wildBurst");'),
     SH.includes("instantMode: fitsAsInstant(maneuver, instantMode(this.actor)),") && !CH.includes("export async function standardAsInstant("),
     // Apply effects' Re-do effects (the user's, 2026-12-05): only for the one still hit.
     CH.includes("if (!(branch?.hit || reach) || attack.result.wound) return [];") && CH.includes('if (!branch || (branch.mishap !== "offered") || !branch.hit) return;'),
     UM.includes("const was = (had && !asArea) ? superProfileKiPerTier(had, \"\") : 0;")],
    [true, true, true, true]);
}

// --- Lone Warrior, Saiyan Elite, Rebellious Spirit and Future Super Saiyan (the user's links, 2026-11-29) -----------------------------
{
  const withTraits = (id, system = { active: true, stacks: 1 }) => {
    const item = transformation(id, system);
    return holding([item, ...T.traitFilesFor(T.transformationFile(id)).map(each => traitItem(item, each.id ?? each))]);
  };
  const calm = withTraits("lone-warrior").system.effects.slots;
  globalThis.game.combat = { started: true, combatants: [{ actor: { uuid: "Actor.me" } }, { actor: { uuid: "Actor.f1", type: "character", system: {} } }, { actor: { uuid: "Actor.f2", type: "character", system: {} } }] };
  const lone = withTraits("lone-warrior").system.effects.slots;
  globalThis.game.combat = null;
  check("Lone Warrior: a Lesser Mind Awakening; the Desperate Battle Ruling on; in one, Steadfast +1 die; no Ally Defeated, no Stress; outside one, nothing",
    [T.kindOf(T.transformationFile("lone-warrior")), T.transformationFile("lone-warrior").subtype, T.transformationFile("lone-warrior").origin,
     lone["desperateBattle.ruling"], lone["steadfast.dice"]?.add, lone.stressBonus?.add ?? 0, calm["steadfast.dice"]?.add ?? 0],
    ["awakening", "lesser", "mind", true, 1, 0, 0]);
  const C = await import(modUrl("effects/conditions.mjs"));
  const { compile } = await import(modUrl("effects/parser.mjs"));
  const ask = (text, scope) => C.evaluate(compile(`[passive]\nrequires ${text};\nsurgency += 1;`).program.blocks[0].requires, { errors: [], ...scope });
  const me = { uuid: "Actor.me" };
  const foe = (n, base = 1, defeated = false, type = "character") => ({ uuid: `Actor.foe${n}`, type, system: { baseTierOfPower: base, defeated } });
  const battle = (others, ruling = true, started = true) => {
    globalThis.game.combat = { started, combatants: [me, ...others].map(actor => ({ actor })) };
    const answer = ask("desperateBattle", { data: { parent: me, baseTierOfPower: 1, effects: { slots: { "desperateBattle.ruling": ruling } } } });
    globalThis.game.combat = null;
    return answer;
  };
  // To the letter (the user's, 2026-11-29): the first condition counts the non-Defeated; the second any Opponent faced, Defeated too;
  // Characters in a Combat Encounter only - a Vehicle none, no Combat begun none.
  check("a Desperate Battle: Opponents beyond you and your Allies, the Defeated not counted; one of a higher base Tier, Defeated or not; no Vehicle, no Combat, no Ruling, none",
    [battle([foe(1), foe(2)]), battle([foe(1)]), battle([foe(1, 2)]), battle([foe(1), foe(2, 1, true)]), battle([foe(1), foe(2, 2, true)]),
     battle([foe(1), foe(2, 1, false, "vehicle")]), battle([foe(1), foe(2)], true, false), battle([foe(1), foe(2)], false)],
    [true, false, true, false, true, false, false, false]);
  check("selfDefeated, clashOpenedAgainst read your Defeated and the Clash's opener",
    [ask("selfDefeated", { data: { defeated: true } }), ask("selfDefeated", { data: { defeated: false } }),
     ask("clashOpenedAgainst", { context: { openedAgainst: true } }), ask("clashOpenedAgainst", { context: {} })], [true, false, true, false]);
  const elite = T.transformationFile("saiyan-elite");
  const eliteTrait = getTrait("saiyan-elite-saiyans-are-a-true-warrior-race");
  check("Saiyan Elite: a Greater Body Awakening for Saiyans; Energy Charges +1 a Threshold below, half-price Energy Charge, Undying's heritage Surging",
    [elite.subtype, elite.origin, elite.racial, eliteTrait.script.includes("energyCharges.max"), eliteTrait.script.includes("energy-charge.kiCost *= 0.5;"),
     eliteTrait.script.includes('requires inState("undying");')], ["greater", "body", "Saiyan", true, true, true]);
  // (7): one box, then the number of Energy Charges asked (the user's, 2026-12-03) - not a box for each count.
  {
    const CHT = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    const at = CHT.indexOf("export async function battleBornCharges(");
    const body = CHT.slice(CHT.indexOf("export function battleBornRows("), CHT.indexOf("\n}\n", at) + 2).replace(/export /g, "");
    const { applySlot } = await import(modUrl("effects/interpreter.mjs"));
    const run = async (stacks, answer) => {
      const asked = [], owed = [];
      const fn = new Function("applySlot", "battleBornTotal", "battleBornPays", "askPlayerAmount", "oweBattleBorn", `${body}; return battleBornCharges;`)(applySlot,
        who => Object.values(who.system.resources).reduce((sum, each) => sum + each.stacks, 0), () => [],
        async (who, title, max) => { asked.push(max); return answer; }, async (who, count) => { owed.push(count); });
      const who = { name: "Vegeta", system: { resources: { battlebornstrike: { stacks: stacks[0] }, battleborndodge: { stacks: stacks[1] },
        battlebornwound: { stacks: stacks[2] } } } };
      const charges = await fn(who, { "battleBornCharges.per": { set: 2 }, "battleBornCharges.max": { set: 3 } });
      return [charges, asked, owed];
    };
    check("Saiyans Are a True Warrior Race (7): asked up to 1 a 2 stacks (3 at most); 2 stacks owed each; asked more than allowed, held to it; none, none",
      [await run([2, 1, 2], 2), await run([4, 4, 2], 3), await run([1, 1, 1], 5), await run([2, 0, 0], 0)],
      [[2, [2], [4]], [3, [3], [6]], [1, [1], [2]], [0, [1], []]]);
    const blocks = compile(eliteTrait.script).program.blocks.filter(block => block.moment === "declare-maneuver");
    check("one declare-maneuver block for it, writing battleBornCharges.per 2 and .max 3; read beside Biological Weapon's",
      [blocks.length, eliteTrait.script.includes("battleBornCharges.per = 2;"), eliteTrait.script.includes("battleBornCharges.max = 3;"),
       fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8").includes("+ bioCharges + bornCharges")], [1, true, true, true]);
    // Back to Basics (4) the same way (the user's, 2026-12-03): "up to 2" asked - 1 stack each - not 2 at once.
    const basics = getTrait("full-power-super-saiyan-back-to-basics");
    const basicBlocks = compile(basics.script).program.blocks.filter(block => block.moment === "declare-maneuver");
    check("Back to Basics (4): one box, battleBornCharges.per 1 and .max 2; no Charges written outright",
      [basicBlocks.length, basics.script.includes("battleBornCharges.per = 1;"), basics.script.includes("battleBornCharges.max = 2;"),
       basics.script.includes("attack.energyCharges +=")], [1, true, true, false]);
  }
  {
    const se = transformation("saiyan-elite", { active: true, stacks: 1 });
    const parent = new ActorStub({}, { strict: false });
    parent.items = [se, ...T.traitFilesFor(elite).map(each => traitItem(se, each.id ?? each))];
    for (const item of parent.items) item.parent = parent;
    Object.assign(parent, { uuid: "Actor.me", _dbuLifeMax: 100 });
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 1 } }, { parent, strict: false });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    const low = model.effects.slots;
    check("Saiyan Elite at Critical (1 of 100 Life): Energy Charges +3, Stress Bonus 2; Wound only (3)'s Combat Rolls 1(T), not the Healthy 3(T)",
      [low["energyCharges.max"]?.add, low.stressBonus?.add, model.threshold.key, (low.wound?.parts ?? []).map(part => part.written)], [3, 2, "critical", ["1(T)"]]);
  }
  const rebel = withTraits("rebellious-spirit").system.effects.slots;
  check("Rebellious Spirit: Guerilla Combat opened; its stacks spendable on a Steadfast Check and in a Clash (+1 defending, +2 on a Special)",
    [rebel["maneuver.guerilla-combat"], rebel["steadfast.spend.rebellion"]?.add, rebel["clash.spend.rebellion.defending"]?.add, rebel["clash.spend.rebellion.special"]?.add],
    [true, 1, 1, 2]);
  const fss = T.transformationFile("future-super-saiyan");
  check("Future Super Saiyan: Super Saiyan 1's Variant, Lone Warrior first, Desperate Hero left with it; Full Power Super Saiyan's leaves it too",
    [fss.variantOf, fss.prerequisites, fss.leavesStates, getTrait("full-power-super-saiyan-you-cant-destroy-what-i-am").leavesStates, getTrait("desperate-hero")?.specialState],
    ["super-saiyan-1", "Lone Warrior Awakening", "desperate-hero", "desperate-hero", true]);
  // A Transformation's own Special State in Manage only with access to that Transformation, or while in it (the user's, 2026-12-03).
  {
    const { statesFor } = await import(modUrl("conditions.mjs"));
    const whose = id => statesFor({ system: { states: {} } }).find(state => state.key === id)?.transformation;
    const SHT = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
    check("Berserk, Flow, Desperate Hero: each its Transformation's; Spectator nobody's; Manage offers one only with it had or while in it",
      [whose("berserk"), whose("flow"), whose("desperate-hero"), whose("spectator"),
       SHT.includes("const reachable = state => !state.transformation || state.active || transformationsHad.has(state.transformation);"),
       SHT.includes("special: states.filter(state => state.special && reachable(state)) };")],
      ["evil-saiyan", "pure-progress", "future-super-saiyan", "", true, true]);
  }
  // S is the Stage in use of its Line (the user's, 2026-11-29): Stand Against Evil's S(T) is 1(T) in Future Super Saiyan, 2(T) inherited in
  // Super Saiyan 2.
  {
    const sScript = (inSecond, evolved = false, pinnacle = false) => {
      const first = transformation("future-super-saiyan", { active: !inSecond });
      const second = transformation("super-saiyan-2", { active: inSecond });
      const stage = transformation("perfected-constraint", { active: evolved });
      const atop = transformation("full-power-evolved", { active: pinnacle });
      const trait = traitItem(first, "future-super-saiyan-stand-against-evil");
      return T.transformationTraitScript(trait, [first, second, stage, atop, trait]).match(/wound \+= (\d+) \* 1\(T\);/)?.[1];
    };
    check("Desperate Hero's S: 1 in Future Super Saiyan, 2 inherited in Super Saiyan 2; an Evolved Stage in use 1 higher, 2 and 3; two (a Pinnacle atop) still 1 higher",
      [sScript(false), sScript(true), sScript(false, true), sScript(true, true), sScript(true, true, true)], ["1", "2", "2", "3", "3"]);
  }
  // A Transformation's Trait's text read from its file every time (the user's, 2026-11-29): an Item made before a fix shows the fix; any
  // other Trait its own Item's text.
  {
    const { traitTextOf } = await import(modUrl("racial.mjs"));
    const old = traitItem(transformation("lone-warrior"), "lone-warrior-mind-power-ki");
    old.system.text = "Mind Power ~ Ki: an old copy.";
    const racial = { system: { text: "its own" }, flags: { "dbu-ttrpg": { sourceId: "lone-warrior-mind-power-ki" } } };
    check("a Transformation Trait's text from its file - Lone Warrior's conditions as a list - not its Item's old copy; another Trait's its own",
      [traitTextOf(old).split(String.fromCharCode(10)).map(line => line.trim()).includes("* You are facing an Opponent whose base Tier of Power exceeds yours."),
       traitTextOf(racial)], [true, "its own"]);
  }
  const TR = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8"), MN = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), MR = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  check("their machinery: leavesStates left on leaving; Energy Charges raised by a slot; Life for Ki, safe or not; Life just below a Threshold; a resource's stacks in a Clash; areaClash's turn and Exploit",
    [TR.includes('const statesLeft = [fileOf(item)?.leavesStates, ...ownTraits.map(trait => trait?.leavesStates)]'),
     MN.includes('+ Math.max(0, Number(actor?.system?.effects?.slots?.["energyCharges.max"]?.add) || 0);'),
     CH.includes("export async function lifeToKi(actor, most, mode = \"\", context = {}) {"),
     MR.includes('const set = Math.min(Math.floor((Number(life.thresholdMax ?? life.max) || 0) * DBUCharacterData.THRESHOLDS[keys[at - 1]].above) - 1, Number(life.ceiling ?? life.max) || 0);'),
     CH.includes("...vsOpponentClashBonus(actor, clash, uuid), ...resourceClashBonus(actor, clash, uuid),"),
     CH.includes('const until = outcomes.includes("turn") ? "end-now" : outcomes.includes("theirTurn") ? "their-end" : "start";'),
     CH.includes("offerExploitTo(message, target, challenger,")],
    [true, true, true, true, true, true, true]);
}

// --- A key taken off in an update (the user's console, 2026-11-29): Foundry 14's `_del`, not the legacy "-=" key ----------------------
{
  const D = await import(modUrl("deletions.mjs"));
  const legacy = D.unset("flags.dbu-ttrpg.kiLink");
  class ForcedDeletion {}
  const del = new ForcedDeletion();
  globalThis._del = del;
  globalThis.foundry.data.operators.ForcedDeletion = ForcedDeletion;
  const modern = D.unset("flags.dbu-ttrpg.kiLink");
  const wire = D.deletionsAsKeys({ ...modern, "system.ki.value": 3 });
  const back = D.deletionsAsOperators(wire);
  delete globalThis._del;
  delete globalThis.foundry.data.operators.ForcedDeletion;
  // No legacy deletion key left written in module/ - each through unset.
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name))
    : (entry.name.endsWith(".mjs") && (entry.name !== "deletions.mjs")) ? [fs.readFileSync(path.join(dir, entry.name), "utf8")] : []);
  const left = walk(path.join(ROOT, "module")).join("\n").match(/["`][A-Za-z0-9_.${}\-]*\.-=[A-Za-z0-9_${}]+["`]\]?: null/g) ?? [];
  check("unset: the operator where Foundry has one, the legacy key before it; sent over the socket as the key, made the operator again; none legacy left",
    [legacy, modern["flags.dbu-ttrpg.kiLink"] === del, wire, back["flags.dbu-ttrpg.kiLink"] === del, back["system.ki.value"], left],
    [{ "flags.dbu-ttrpg.-=kiLink": null }, true, { "flags.dbu-ttrpg.-=kiLink": null, "system.ki.value": 3 }, true, 3, []]);
}

// --- Immensely Wrathful (the user's link, 2026-11-29): Wrathful's Transcendent Trait given by an Awakening -------------------------

{
  const { transformationQuestion } = await import(modUrl("aside.mjs"));
  const iwFile = T.transformationFile("immensely-wrathful");
  const cp = getTrait("immensely-wrathful-concentrated-power-of-the-great-ape");
  const dw = getTrait("immensely-wrathful-directed-wrath");
  check("Immensely Wrathful: a Lesser Body Awakening for Saiyans, Tier 2+, Wrathful first; FO, TE, MA +1",
    [T.kindOf(iwFile), iwFile.subtype, iwFile.origin, iwFile.racial, iwFile.tier, iwFile.prerequisites,
     Object.fromEntries(Object.entries(T.bonusesOf(transformation("immensely-wrathful", { stacks: 1 }))).map(([k, b]) => [k, T.bonusWritten(b)]))],
    ["awakening", "lesser", "body", "Saiyan", "2+", "Access to Wrathful Enhancement", { force: "1", tenacity: "1", magic: "1" }]);
  const build = (system, withIW = true) => {
    const w = transformation("wrathful", { grade: 1, ...system });
    const iw = transformation("immensely-wrathful", { stacks: 1 });
    const items = withIW ? [w, iw, traitItem(iw, cp.id), traitItem(iw, dw.id)] : [w];
    return { w, actor: holding(items) };
  };
  const off = build({ active: false }, false);
  const plain = build({ active: false });
  const inW = build({ active: true });
  const up = build({ active: true, transcended: true });
  const has = (one, id) => T.aspectsOf(one.w, one.actor.items).find(aspect => aspect.id === id)?.level ?? (T.aspectsOf(one.w, one.actor.items).some(aspect => aspect.id === id) ? 1 : 0);
  check("Concentrated Power (1), (4): Wrathful 2 lower and Transcendent with it; Directed Wrath (1): Scaling 2 only Transcended",
    [T.stressTakenOff(plain.w, plain.actor.items) - T.stressTakenOff(off.w, off.actor.items), has(off, "transcendent"), has(plain, "transcendent"),
     has(inW, "scaling"), has(up, "scaling")], [2, 0, 1, 0, 2]);
  const dwItem = one => one.actor.items.find(each => each.flags?.["dbu-ttrpg"]?.sourceId === dw.id);
  check("Directed Wrath: set aside until Wrathful is in use Transcended - its Insight 1(T), Rampaging ignored then",
    [T.transformationTraitAside(dwItem(inW), inW.actor.items), T.transformationTraitAside(dwItem(up), up.actor.items),
     Boolean(inW.actor.system.effects.slots["insight.mod"]), Boolean(up.actor.system.effects.slots["insight.mod"]),
     transformationQuestion("ignoresAspect", inW.actor, "Rampaging"), transformationQuestion("ignoresAspect", up.actor, "Rampaging")],
    ["transcended", "", false, true, false, true]);
  check("Wrathful Mastered once more with Directed Wrath had (a Transcendent Trait); once without",
    [T.masteryMax(T.transformationFile("wrathful"), off.actor.items), T.masteryMax(T.transformationFile("wrathful"), plain.actor.items)], [1, 2]);
  check("Concentrated Power (2): Wound and Soak 1(T) only in Wrathful",
    [Boolean(plain.actor.system.effects.slots.wound), (inW.actor.system.effects.slots.wound?.parts ?? []).length > 0,
     (inW.actor.system.effects.slots.soakValue?.parts ?? []).length > 0], [false, true, true]);
  check("Concentrated Power (3), (5), Directed Wrath (3), (4): their Moments and verbs written",
    [cp.script.includes("[triggered/direct-hit, 1/round, chosen, effect 3]"), cp.script.includes("requires knockedByAttack;"),
     cp.script.includes("knockedJustBelow();"), dw.script.includes("allow counter.free;"),
     dw.script.includes("offerChargedOneOf(1, basic-attack, signature-technique);"), dw.script.includes("offerChargedOneOf(2, basic-attack, signature-technique);")],
    Array(6).fill(true));
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const PA = fs.readFileSync(path.join(ROOT, "module", "effects", "parser.mjs"), "utf8");
  const MO = fs.readFileSync(path.join(ROOT, "module", "effects", "moments.mjs"), "utf8");
  const RT = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8");
  check("wired: hit below the Soak met fired, offers on that card; Energy Charges carried to the Maneuver taken; knockedByAttack registered; "
    + "knockedJustBelow on your own threshold Moment",
    [CH.includes('await answerFor(target, "hit-below-soak", { attackerUuid: attack?.attackerUuid ?? "", cardId: message?.id ?? "", ...uncounted });'),
     // `into` carried too since 2026-12-12 (a Transformation Maneuver granted for one thing only).
     CH.includes(': await ownOutOfSequence(actor, oneOf.id, "", { extraCharges: Number(oneOf.charges) || 0, into: oneOf.into ?? "", intoBy: oneOf.intoBy ?? "",\n      determined: Boolean(oneOf.determined) });'),
     CH.includes("{ outOfSequence: true, ...(targetUuid ? { targetUuid } : {}), ...(extraCharges ? { extraCharges } : {}) }) : null;"), PA.includes('"knockedByAttack",'),
     MO.includes('key: "hit-below-soak"'), RT.includes("(context?.threshold ? actor : null);")], Array(6).fill(true));
}

// --- The Transformation Talents (the user's link, 2026-11-30) ------------------------------------------------------------------------

{
  const { transformationQuestion } = await import(modUrl("aside.mjs"));
  const IDS = ["blinding-transformation", "bursting-transformation", "desperate-transformation", "enhanced-transformation", "forceful-transformation",
    "under-pressure", "specialized-transformation", "inspiring-transformation", "overwhelming-transformation", "powerful-heartbeat",
    "relax-to-recover", "self-control"];
  check("the 12 Transformation Talents, each of the Transformation Category, compiled with their text",
    [IDS.map(id => getTrait(id)?.talentCategory), IDS.every(id => getTrait(id)?.script && getTrait(id)?.text.startsWith(getTrait(id).name + ":"))],
    [Array(12).fill("transformation"), true]);
  const talent = (id, chosen = "") => ({ id: `k${++ids}`, name: getTrait(id).name, type: "talent", uuid: `Actor.me.Item.k${ids}`,
    flags: { "dbu-ttrpg": { sourceId: id } }, system: { script: getTrait(id).script.replaceAll("$choice", chosen),
      chosen: chosen ? [{ key: id, value: chosen }] : [] } });
  const slotsOf = items => holding(items).system.effects.slots;
  const has = (slots, key) => (slots[key]?.parts ?? []).length > 0;
  const plain = holding([]);
  const enhanced = holding([talent("enhanced-transformation")]);
  check("Enhanced Transformation (1), (2): Stress Bonus 1; its tick in the Transformation Maneuver's window",
    [enhanced.system.stressBonus - plain.system.stressBonus, enhanced.system.effects.slots["transform.enhanced"]], [1, true]);
  const S0 = slotsOf([talent("desperate-transformation"), talent("under-pressure")]);
  check("Desperate Transformation (2), Under Pressure (1): the halving asked after a failed Stress Test; no Threshold Penalty on the Stress Bonus",
    [S0["stress.desperate"], S0["stressBonus.noThresholdPenalty"]], [true, true]);
  const ss1 = () => transformation("super-saiyan-1", { active: true });
  const inForm = slotsOf([ss1(), talent("forceful-transformation"), talent("bursting-transformation"), talent("inspiring-transformation"),
    talent("overwhelming-transformation")]);
  const outside = slotsOf([talent("forceful-transformation"), talent("bursting-transformation"), talent("inspiring-transformation"),
    talent("overwhelming-transformation")]);
  check("Forceful (1), Bursting (1), Inspiring (1), Overwhelming (1): in a Form Might, Dodge and Soak (no Apparel), the two auras; outside, none",
    [has(inForm, "might"), has(inForm, "dodge"), has(inForm, "soakValue"), inForm["inspiring.aura"], inForm["overwhelming.aura"],
     has(outside, "might"), has(outside, "dodge"), Boolean(outside["inspiring.aura"]), Boolean(outside["overwhelming.aura"])],
    [true, true, true, true, true, false, false, false, false]);
  const relax = slotsOf([talent("relax-to-recover")]);
  const relaxIn = slotsOf([ss1(), talent("relax-to-recover")]);
  check("Relax to Recover (1), (2): Surgency 1(T) in your Normal State only; the Revert's own Instant button",
    [has(relax, "surgency"), has(relaxIn, "surgency"), relax["instantRound.revert"]], [true, false, true]);
  {
    const beat = holding([ss1(), transformation("super-saiyan-2", { active: false }), talent("powerful-heartbeat")]);
    const none = holding([ss1(), transformation("super-saiyan-2", { active: false })]);
    const level = actor => T.aspectsOf(actor.items[1], actor.items).find(aspect => aspect.id === "heartbeat")?.level ?? 0;
    check("Powerful Heartbeat (1), (2), (3): Super Saiyan 2 Heartbeat 1 level higher while in Super Saiyan 1; the Stress Bonus 1 higher for it; "
      + "the Energy Charge asked", [level(beat) - level(none), beat.system.effects.slots["heartbeat.stressBonus"]?.add, beat.system.effects.slots["heartbeat.charge"]],
      [1, 1, true]);
  }
  {
    const wrathful = mastery => transformation("wrathful", { active: true, grade: 1, mastery });
    const lost = (() => { const w = wrathful(1); return holding([w, traitItem(w, "wrathful-mind-over-monkey"), talent("self-control")]); })();
    const kept = (() => { const w = wrathful(0); return holding([w, traitItem(w, "wrathful-mind-over-monkey"), talent("self-control")]); })();
    check("Self Control (1): Wrathful's Rampaging lost by Mind over Monkey (Mastered) - Soak and Wound 1(T); not Mastered, kept - none; (2) its roll",
      [transformationQuestion("aspectLost", lost, "rampaging"), transformationQuestion("aspectLost", kept, "rampaging"), has(lost.system.effects.slots, "soakValue"),
       has(kept.system.effects.slots, "soakValue"), getTrait("self-control").script.includes("rollToIgnoreAspect(rampaging, 7);")],
      [true, false, true, false, true]);
  }
  {
    const chosen = transformation("super-saiyan-1", { active: false });
    const other = transformation("kaioken", { active: false });
    const actor = holding([chosen, other, talent("specialized-transformation", "super-saiyan-1")]);
    check("Specialized Transformation (2): its Stress Test twice into the one chosen; not into another, out of it",
      [T.stressAdvantage(actor, chosen), T.stressAdvantage(actor, other)], [true, false]);
    check("enteredKind: the one just entered a Form, an Enhancement", [transformationQuestion("enteredKind", actor, chosen.id, "form"),
      transformationQuestion("enteredKind", actor, other.id, "form"), transformationQuestion("enteredKind", actor, other.id, "enhancement")], [true, false, true]);
  }
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  const SH = fs.readFileSync(path.join(ROOT, "module", "sheets", "actor-character-sheet.mjs"), "utf8");
  const TR = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
  const AC = fs.readFileSync(path.join(ROOT, "module", "data", "actor-character.mjs"), "utf8");
  const TC = fs.readFileSync(path.join(ROOT, "module", "talent-categories.mjs"), "utf8");
  check("wired: the halving after a failed Stress Test; the Stress Test twice; what Legend Realized gave entering kept; the Enhanced tick and "
    + "its boost; Heartbeat's Energy Charge; the Revert leaving all; the Instant once a Round; Bursting's Moment; the roll to ignore an Aspect; the auras; "
    + "the roster's 12",
    [CH.includes("if (await desperateHalving(actor, into, roll.total)) return entered();"), CH.includes('[into.advantage ? "2d10kh" : DBUCharacterData.BASE_DIE,'),
     CH.includes("return legendRealized(actor, { double, entering: true, carried });"), CH.includes("entering.enhancedBoost = true;"),
     CH.includes('const boosted = (into.enhancedBoost ? 2 : 0) +') && CH.includes('if (item && boosted) await T.setRowChoice(actor.items.get(item.id), "boost", JSON.stringify({ force: boosted, magic: boosted }));'),
     CH.includes('(attacker.system.effects?.slots?.["heartbeat.charge"] === true)'), UM.includes('answerFor(actor, "revert-all");'),
     SH.includes("roundInstant: DBUCharacterSheet._onRoundInstant,"), TR.includes('answerFor(actor, "apparel-burst", { pieceName: top.name });'),
     TR.includes('useTransformationQuestion("ignoresAspect", (actor, id) => aspectIgnoredForNow(actor, id) ||'),
     AC.includes('alliesWithin(this.parent, "inspiring.aura", 0)'), AC.includes('opponentsHolding(this.parent, "overwhelming.aura", 0)'),
     TC.includes('"transformation": ["Blinding Transformation", "Bursting Transformation"') && TC.includes('"Powerful Heartbeat", "Relax to Recover", "Self Control"],')],
    Array(13).fill(true));
  // Found trying them in Foundry: the card's offers asked without what was entered; the window's die; an Instant just before holding one
  // used out of sequence.
  check("the Transformation card's offers asked with what was entered (enteredKind); the Stress Test window showing it rolled twice; an Instant "
    + "before not holding one out of sequence",
    [CH.includes('const asked = (card.moment === "transform") ? { ...(card.transformContext ?? {}) }')
      && CH.includes("evaluateCondition(requires, { data: actor.system, context: asked, errors: [], use: useOf(entry) })"),
     CH.includes('formula: { base: entering.advantage ? "2d10kh" : DBUCharacterData.BASE_DIE,'),
     UM.includes('if ((maneuver.type === "instant") && !outOfSequence) {')],
    [true, true, true]);
  check("Specialized Transformation (2): a Stress Test to remain in it (Straining, a Threshold's) rolled twice too",
    CH.includes('const die = T.stressAdvantage(actor, null) ? "2d10kh" : DBUCharacterData.BASE_DIE;'), true);
  // The user's, 2026-11-30: Desperate offered after every failed one (to fall to low Life on purpose), and to remain in them too; a Reroll
  // of a Stress Test rolled twice keeps the highest.
  check("Desperate Transformation (2): asked after every failed Stress Test - passed only where it makes it - entering and remaining; a "
    + "Stress Test's Reroll keeps its kh",
    [!CH.includes("if (total + below < into.requirement) return false;"), CH.includes("const makes = total + below >= into.requirement;"),
     CH.includes("  return makes;\n}") || CH.includes("  return makes;\r\n}"),
     CH.includes("if (await desperateHalving(actor, staying, roll.total)) {"),
     CH.includes('rules: { die: `${die.number}d${die.faces}${(die.modifiers ?? []).join("")}`')],
    [true, true, true, true, true]);
}

// --- The Transformation window's rules (the owner's, 2026-12-11) ------------------------------------------------------------------

{
  const owner4 = list => { const actor = { system: { tierOfPower: 4 }, items: list }; for (const item of list) item.parent = actor; return actor; };
  const off = changes => (changes ?? []).filter(change => change["system.active"] === false).map(change => change._id);
  // A Transcended Enhancement counts as a Form: it keeps an Enhancement and puts the Form by; an Enhancement keeps it; a Form puts it by.
  const ss1 = transformation("super-saiyan-1", { active: true });
  const kk = transformation("kaioken", { active: true });
  const light = transformation("lightspeed-mode");
  owner4([ss1, kk, light]);
  check("Transcended entered: the Form put by, the Enhancement kept; not Transcended: the Enhancement put by, the Form kept",
    [off(T.inUseChanges([ss1, kk, light], light, true, { transcended: true })), off(T.inUseChanges([ss1, kk, light], light, true))],
    [[ss1.id], [kk.id]]);
  const lightOn = transformation("lightspeed-mode", { active: true, transcended: true });
  const boiling = transformation("kaioken");
  const ss2 = transformation("super-saiyan-2");
  owner4([lightOn, boiling, ss2]);
  check("beside a Transcended one: an Enhancement entered keeps it; a Form entered puts it by",
    [off(T.inUseChanges([lightOn, boiling, ss2], boiling, true)), off(T.inUseChanges([lightOn, boiling, ss2], ss2, true))], [[], [lightOn.id]]);
  // Beneath an Evolved Stage, the Form at the most Higher Scales it may have - bonuses, Stress +2 each, Tier +1 each.
  const pb = transformation("power-boost", { active: true, mastery: 1, scales: 0 });
  const initial = traitItem(pb, "power-boost-initial-power");
  const fp = transformation("full-power-evolved");
  const actor = owner4([pb, initial, fp]);
  const most = T.mostScales(pb, actor.items);
  check("Power Boost at Tier 4 with Scaling (Initial Power): its most Higher Scales, none counted while it is alone",
    [most > 0, T.scalesOf(pb, actor.items)], [true, 0]);
  const entering = T.stressRequirementFor(actor, fp);
  check("Full Power entered on it: the Form at its most Higher Scales (+2 each), the Stage's +2, Step-by-Step 2 lower",
    entering.requirement, 12 + 2 * most + 2 - 2);
  check("and its rows say so", entering.rows.map(row => [row.label, row.value]),
    [[`Power Boost + Full Power (its highest Higher Scales, ${most})`, 12 + 2 * most + 2], ["Step-by-Step (an Evolved Stage over its Form)", -2]]);
  fp.system.active = true;
  check("Full Power in use: Power Boost counts its most Higher Scales - Tier and bonuses",
    [T.scalesOf(pb, actor.items), T.tierRequirementOf(pb, T.fileOf(pb), actor.items)], [most, 2 + most]);
  // On a character prepared the first time (a world loaded): its Tier of Power not worked out yet as its bonuses are - the Base Tier read.
  {
    const firstPb = transformation("power-boost", { active: true, mastery: 2, scales: 0 });
    const firstFp = transformation("full-power-evolved", { active: true });
    const prepared = holding([firstPb, firstFp, traitItem(firstPb, "power-boost-initial-power")], { powerLevel: 20 });
    const most = T.mostScales(firstPb, prepared.items);
    check("beneath Full Power, prepared once: Power Boost's FO 1(T) + its most Higher Scales, at the Tier of Power",
      [most, partsOf(prepared, "force.mod").find(([name]) => name === "Power Boost")?.[1]],
      [2, (1 + 2) * prepared.system.tierOfPower]);
  }
  // What else reads its Higher Scales reads those it counts: a Trait script's $scales, Realization's Legend Realized.
  {
    const TS = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
    const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("$scales and Realization's key read the Higher Scales it counts (scalesOf), not those chosen",
      [TS.includes(".replace(/\\$scales/g, String(scalesOf(owner, owner?.parent?.items)))"),
       CH.includes("realization ? `#${T.scalesOf(item, actor.items)}` : \"\""), /system\??\.scales\) \|\| 0\)\)\s*$/m.test(TS)],
      [true, true, false]);
  }
  // A Form and Evolved Stages entered together: one Stress Test, no Step-by-Step of the Stage's own; the Tier the highest of them.
  const base = transformation("power-boost", { mastery: 1 });
  const baseTrait = traitItem(base, "power-boost-initial-power");
  const pc = transformation("perfected-constraint");
  const fp2 = transformation("full-power-evolved");
  const fresh = owner4([base, baseTrait, pc, fp2]);
  const together = T.stressRequirementFor(fresh, base, { stages: [pc, fp2] });
  check("Power Boost with Perfected Constraint and Full Power from base: 12 + 2 per Higher Scale + 4 + 2, one Requirement",
    [together.requirement, together.rows.length], [12 + 2 * T.mostScales(base, fresh.items) + 4 + 2, 1]);
  check("its Tier entered: the highest of the Form at its most Higher Scales and its Stages",
    T.enteringTier(base, { stages: [pc, fp2] }, fresh.items), Math.max(2 + T.mostScales(base, fresh.items), 3));
  check("Two Evolved Stages together where either is Pinnacle (Full Power LV2), not two without it",
    [T.evolvedTogether(fp2, pc), T.evolvedTogether(pc, transformation("perfected-constraint"))], [true, false]);
  // One on top of one other, no more (the owner's, 2026-12-22): a third puts one by - the one beneath kept, or the one entered along with it.
  {
    const blue = transformation("super-saiyan-blue", { active: true, mastery: 2 });
    const evolved = on => transformation("super-saiyan-blue-evolved", { active: on });
    const constraint = on => transformation("perfected-constraint", { active: on });
    const power = on => transformation("full-power-evolved", { active: on });
    const left = (list, entered, beside) => T.inUseChanges([blue, ...list], entered, true, { beside }).map(change => list.find(each => each.id === change._id).system.transformationId);
    const [be, pc3, fp3] = [evolved(true), constraint(true), power(false)];
    const [be2, pc2, fp1] = [evolved(false), constraint(true), power(true)];
    const [be4, pc4, fp4] = [evolved(true), constraint(false), power(true)];
    check("three Evolved Stages never at once: Full Power entered leaves Blue Evolved, not Constraint; Blue Evolved leaves Full Power; Constraint leaves Full Power",
      [left([be, pc3], fp3), left([pc2, fp1], be2), left([be4, fp4], pc4)],
      [["super-saiyan-blue-evolved"], ["full-power-evolved"], ["full-power-evolved"]]);
    check("... but the one entered along with it stays, before the one that was in use", left([be, pc3], fp3, [be.id]), ["perfected-constraint"]);
    const who = { system: { capacity: { max: 40 } }, items: [blue, be, pc3, fp3] };
    for (const item of who.items) item.parent = who;
    check("... and the Stress Test says who leaves", T.stressRequirementFor(who, fp3).leaving, [be.id]);
  }
  // An Evolved Stage's prerequisites against a Form clicked, not in use.
  check("evolvedUnmet against a Form not in use: Full Power asks its Original Mastered",
    [T.evolvedUnmet(fp2, fresh.items, base), T.evolvedUnmet(fp2, fresh.items, transformation("super-saiyan-1"))],
    ["", "Super Saiyan 1 is not Mastered"]);
  // Exhausting: against the highest Tier entered, passed in.
  const TS = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
  check("Exhausting's exception reads the Tier entered with its Stages (intoTier), passed on by enterTransformation",
    [TS.includes("(Number.isFinite(intoTier) ? intoTier : tierRequirementOf(into, fileOf(into), items))"),
     TS.includes("await leftTransformation(actor, left, { into: item, intoTier });")], [true, true]);
}

// --- Put right while trying the Shinjin and time Awakenings (2026-12-12) --------------------------------------------------------
{
  const CX = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const UX = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  const MX = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  const { uniqueLibraryOf } = await import(modUrl("maneuvers.mjs"));
  const unique = { id: "u1", type: "maneuver", name: "Time Freeze", system: { unique: { libraryId: "time-freeze" } }, flags: {} };
  const uniqueActor = { items: Object.assign([unique], { get: id => ((id === "u1") ? unique : null) }) };
  check("a Unique Ability is known by its file's id, its Maneuver's id being its Item's", uniqueLibraryOf(uniqueActor, { id: "u1", itemId: "u1" }), "time-freeze");
  check("'On used' is heard by the Maneuver's own Item alone: none, none", /usedMoment = !maneuver\.itemId \? null/.test(UX), true);
  check("what the Time Profile does on Damage is inflicted by the attacker (inflict-condition hears it)",
    /await inflictedBy\(message, attacker, async \(\) => \{ for \(const id of \[\.\.\.new Set\(\[attack\.profile/.test(CX), true);
  check("a Maneuver picked as another's effect is one they have: its Trait's active, a Special one opened to them",
    CX.includes("&& !(maneuver.fromTrait && !traitActive(actor, maneuver.fromTrait)) && !whyNotSpecial(actor, maneuver))"), true);
  // Angel-Raised (1): no Counter Actions asked before they are worked out - held, spent, and Pinned's none.
  let tier = 0;
  const raised = (extra = {}) => {
    const item = { id: "ar", name: "Angel-Raised", type: "racial", uuid: "Actor.me.Item.ar", flags: {}, system: { script: getTrait("angel-raised").script, chosen: [] } };
    const parent = new ActorStub({}, { strict: false });
    parent.items = [item];
    item.parent = parent;
    parent.uuid = "Actor.me";
    const model = new DBUCharacterData({ powerLevel: 20, progression: progressionTo(20), ...extra }, { parent, strict: false });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    tier = model.tierOfPower;
    return partsOf(parent, "defenseValue").reduce((total, [, value]) => total + value, 0);
  };
  check("Angel-Raised (1): nothing with a Counter Action held, 1(T) with it spent, and while Pinned",
    [raised(), raised({ actionsSpent: { counter: 1 } }), raised({ conditions: { pinned: 1 } })], [0, tier, tier]);
  check("a Magical Unique Ability is known by its tag (Demon Realm Elite (3), True God of Magic (5)), never by a `unique` a definition has not",
    [/function magicalUnique\(maneuver\) \{\s*return \(maneuver\?\.tags \?\? \[\]\)\.includes\("uniqueAbility"\)/.test(UX), /\bmaneuver\??\.unique\b/.test(UX + MX + CX),
      CX.includes('demonicPowerPays(actor, maneuver, amount, "counter")'), UX.includes("if (demonicPowerMayPay(actor, maneuver, amount)) return true;")], [true, false, true, true]);
  const { rollAttackLine } = { rollAttackLine: CX.slice(CX.indexOf("export function rollAttackLine"), CX.indexOf("/** One titled section of a roll window")) };
  check("the Strike's window names the Damage Category the attack comes to, not its Profile's",
    [rollAttackLine.includes("resolveDamageCategory(attack.damageCategory, attack.damageCategoryShift ?? 0)"), rollAttackLine.includes("DAMAGE_CATEGORIES[attack.damageCategory]")], [true, false]);
}

// --- The Shinjin and time Awakenings (the user's links, 2026-12-11) ------------------------------------------------------------
{
  const MX = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  const CX = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const UX = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  const BX = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
  const kept = globalThis.game.combat;
  globalThis.game.combat = { started: true, id: "c9", round: 1 };
  // One of them held, with the Options chosen, the States and the rest the character is in.
  const held = (id, { options = [], forms = [], extra = {}, grand = false, met = false } = {}) => {
    const main = transformation(id, { stacks: 1 });
    if (grand || met) main.flags["dbu-ttrpg"] = { grandMet: "c9", ...(grand ? { grandOn: "c9" } : {}) };
    const others = forms.map(form => transformation(form, { active: true }));
    const items = [main, ...T.traitFilesFor(T.transformationFile(id)).map(t => traitItem(main, t.id)), ...others,
      ...options.map(option => ({ id: `r${++ids}`, name: "Option", type: "racial", uuid: `Actor.me.Item.r${ids}`, flags: {},
        system: { script: "", chosen: [{ key: "option", value: option }] } }))];
    const parent = new ActorStub({}, { strict: false });
    parent.items = items;
    for (const item of items) item.parent = parent;
    parent.uuid = "Actor.me";
    const model = new DBUCharacterData({ powerLevel: 20, progression: progressionTo(20), ...extra }, { parent, strict: false });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    return parent;
  };
  const allows = (actor, key) => actor.system.effects.slots[key] === true;
  const sum = (actor, key) => partsOf(actor, key).reduce((total, [, value]) => total + value, 0);
  const T4 = held("vengeful-god").system.tierOfPower;

  check("the nine, each its kind, Origin and Tier", ["warrior-of-the-core-world", "divine-overseer", "otherworldly-class-up", "katchin-combat", "vengeful-god",
    "ascension", "divine-authority", "wings-of-time", "ruler-of-time"].map(id => { const f = T.transformationFile(id); return [f?.subtype, f?.origin, f?.tier].join(" "); }),
  ["lesser mind 1+", "lesser mind 2+", "lesser mind 4+", "lesser mind 3+", "greater mind 1+", "greater body 2+", "super mind 4+", "greater body 4+", "super mind 4+"]);

  const overseer = option => held("divine-overseer", { options: [option] });
  check("Divine Overseer (4) reads Divine Magic's Option: War's armed Wound, Survival's Surge, Many's Minions - and none of them without it",
    [sum(overseer("god-of-war"), "wound.armed"), sum(overseer("god-of-survival"), "surge.uses"), allows(overseer("god-of-many"), "minions.keptAtOne"),
      sum(overseer("god-of-peace"), "wound.armed"), allows(overseer("god-of-peace"), "minions.keptAtOne")], [2 * T4, 1, true, 0, false]);
  const vengeful = held("vengeful-god");
  check("Vengeful God: the Exploit's Wound, 2 Exploits a Round when targeted, its Basic Attack for Counter Actions",
    [sum(vengeful, "wound.viaExploit"), sum(vengeful, "exploit.whenTargeted"), allows(vengeful, "maneuver.vengeful-god-basic-attack")], [T4, 2, true]);
  check("Katchin Combat: a Category more, Hardness to 5, 1(T) less for World Forging", [sum(held("katchin-combat"), "worldForging.categories"),
    sum(held("katchin-combat"), "world-forging.kiCost")], [1, -T4]);

  // Each Grand Awakening's Full Awakening Maneuver opens with its Grand Trigger met, and what it gives only once used.
  for (const [id, own] of [["divine-authority", "maneuver.divine-authority-standard-maneuver"], ["ruler-of-time", "maneuver.time-rail"]]) {
    const forms = ["time-power"];
    const closed = held(id, { forms }), open = held(id, { forms, met: true }), on = held(id, { forms, grand: true });
    check(`${id}: Full Awakening once its Grand Trigger is met, its Grand Awakening once used`,
      [closed, open, on].map(actor => [allows(actor, "maneuver.full-awakening"), allows(actor, own)]), [[false, false], [true, false], [true, true]]);
  }
  const wings = forms => held("wings-of-time", { forms });
  check("Wings of Time: Combat Rolls in Time Power alone, its Instant and the free 'Time' Unique Ability always",
    [sum(wings(["time-power"]), "strike") - sum(wings([]), "strike"), allows(wings([]), "maneuver.wings-of-time-step"), allows(wings([]), "unique.freeNamed.time")], [T4, true, true]);
  check("freeNamedUnique asked of a Unique Ability by its tag - the definition has no `unique` of its own",
    MX.includes('(maneuver?.tags ?? []).includes("uniqueAbility") && await freeNamedUnique('), true);
  // Tempered Fury, Grappler and Energy Poacher (dbu-rpg.com, the user's authorisation, 2026-12-13).
  check("the three, each its kind, Origin and Tier", ["tempered-fury", "grappler-awakening", "energy-poacher"]
    .map(id => { const f = T.transformationFile(id); return [f?.name, f?.subtype, f?.origin, f?.tier].join(" "); }),
  ["Tempered Fury lesser mind 1+", "Grappler lesser mind 1+", "Energy Poacher greater mind 1+"]);
  const CG0 = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const tempered = raging => held("tempered-fury", { extra: { states: { raging } } });
  check("Tempered Fury: Wound and Soak in the Raging State alone, and its Raging Talents' L one higher there - nothing out of it",
    [0, 1, 2].map(level => [sum(tempered(level), "wound") - sum(held("grappler-awakening", { extra: { states: { raging: level } } }), "wound"), sum(tempered(level), "ragingTalent.level"),
      tempered(level).system.ragingTalentLevel]), [[0, 1, 0], [T4, 1, 2], [T4, 1, 3]]);
  // Mastery of the Self (the owner's link, 2026-12-21): Tempered Fury's twin for the Mindful State.
  {
    const file = T.transformationFile("mastery-of-the-self"), TRAIT = getTrait("mastery-of-the-self-internal-and-external-control");
    check("Mastery of the Self: a Lesser Mind Awakening for any race, Tier 1+, one Stack, Calm Mind its Prerequisite; AG +1, IN +1",
      [file.subtype, file.origin, file.racial, file.tier, String(file.maxStacks), file.prerequisites, String(file.bonuses).replace(/\s*,\s*/g, ", ")],
      ["lesser", "mind", "Any", "1+", "1", "Calm Mind Talent", "AG +1, IN +1"]);
    const calm = mindful => held("mastery-of-the-self", { extra: { states: { mindful } } });
    const beside = mindful => held("grappler-awakening", { extra: { states: { mindful } } });
    check("(1) Strike and Dodge 1(T) in the Mindful State alone; (2) its Mindful Talents' L one higher there - the State's own Level not; (3) once a Round there",
      [0, 1, 2].map(level => [sum(calm(level), "strike") - sum(beside(level), "strike"), sum(calm(level), "dodge") - sum(beside(level), "dodge"),
        calm(level).system.mindfulTalentLevel, beside(level).system.mindfulTalentLevel, calm(level).system.states.mindful, sum(calm(level), "combatRoll.naturalUp")]),
      [[0, 0, 0, 0, 0, 0], [T4, T4, 2, 1, 1, 1], [T4, T4, 3, 2, 2, 1]]);
    check("every Mindful Talent reads that L: Calm Mind (2), Combat Zen (1), Tranquil Warrior (1), Zen Counter (2)'s uses a Round",
      [["calm-mind", "combat-zen", "tranquil-warrior"].map(id => [getTrait(id).script.includes("mindfulTalentLevel * 1(T);"), /^[^#]*states\.mindful/m.test(getTrait(id).script)]),
       CG0.includes("const level = (held > 0) ? Math.max(held, Number(target.system.mindfulTalentLevel) || 0) : 0;")], [Array(3).fill([true, false]), true]);
    const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
    const { program, errors } = compileEffects(TRAIT.script);
    const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
    const run = (actor, moment, context = {}) => {
      const block = program.blocks.find(each => String(each.moment ?? "").startsWith(moment));
      const scope = { data: actor.system, errors: [], context, queue: [] };
      const { slots } = collect([{ program: { ...program, blocks: [block] }, priority: 4, sourceId: TRAIT.id, sourceName: TRAIT.name, level: 0, stacks: 1, armed: true,
        available: true }], block.moment, scope, { mode: "triggered" });
      return [block.budget, slots["counter.free"] === true, scope.queue.map(call => [call.verb, call.args])];
    };
    const defend = option => ({ maneuverId: "defend", defence: option });
    check("(4) Mindful, once an Encounter: the Parry free - not another Option, nor out of the State",
      [errors, run(calm(1), "counter-maneuver", defend("parry")), run(calm(1), "counter-maneuver", defend("directHit"))[1], run(calm(0), "counter-maneuver", defend("parry"))[1]],
      [[], [{ encounter: 1 }, true, []], false, false]);
    const suffering = conditions => { const actor = calm(1); actor.system.conditions = conditions; return run(actor, "state")[2]; };
    check("(5) entering it: Combat Conditions off but Pinned, Suffocating, Transfigured - its use kept with none other to remove",
      [suffering({ impediment: 1, pinned: 1 }), suffering({ pinned: 1, suffocating: 1, transfigured: 1 }), suffering({})],
      [[["clearConditions", ["pinned", "suffocating", "transfigured"]]], [], []]);
  }
  // "For each Health Threshold you are below", wherever it is read: six of these came to 0 in 0.3.63 (the count was not worked out yet as their
  // Slots were read).
  {
    const three = (main, id, key) => {
      const own = main ? transformation(main, { active: true, stacks: 3 }) : null;
      const item = own ? traitItem(own, id) : { id: "d1", name: getTrait(id).name, type: "racial", flags: { "dbu-ttrpg": { sourceId: id } }, system: { script: getTrait(id).script, chosen: [], text: "" } };
      const parent = new ActorStub({}, { strict: false }), items = own ? [own, item] : [item];
      Object.assign(parent, { items, uuid: "Actor.d", type: "character", name: "X", getFlag: () => undefined });
      for (const each of items) each.parent = parent;
      const model = new DBUCharacterData({ powerLevel: 20, progression: progressionTo(20), life: { value: 1 } }, { parent, strict: false });
      parent.system = model;
      for (let pass = 0; pass < 3; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
      return partsOf(parent, key).reduce((total, [, value]) => total + value, 0) / (key === "steadfast.dice" ? 1 : model.tierOfPower);
    };
    check("each Health Threshold below counted, in Critical 3: Saiyan Spirit (2), Furious Beast, Empowering Fury, Adaptive Toughness, Three-Eyes (1), Genetic Focus: Earthling's Surgency - and That Actually Hurt! (1), as before",
      [three("zenkai", "zenkai-saiyan-spirit", "steadfast.dice"), three("oozaru", "oozaru-furious-beast", "damageReduction"), three("wrathful", "wrathful-empowering-fury", "damageReduction"),
       three(null, "adaptive-toughness", "damageReduction"), three(null, "three-eyes", "wound.signature"), three(null, "genetic-focus-earthling", "surgency"),
       three("seething-fury", "seething-fury-that-actually-hurt", "wound")], Array(7).fill(3));
  }
  // The owner's Saiyan checked figure by figure (2026-12-22). Explosive Fury (3): 1(T) on the Soak Value and the Wound while no Health Threshold
  // Penalty is suffered - it was left to the table; ignored ones (the Furious Level's) are none.
  {
    const fury = (raging, failed, main = "enraged", id = "enraged-explosive-fury", keys = ["soakValue", "wound"]) => {
      const own = transformation(main, { active: true }), item = traitItem(own, id);
      const parent = new ActorStub({}, { strict: false });
      Object.assign(parent, { items: [own, item], uuid: "Actor.f", type: "character", name: "X", getFlag: () => undefined });
      for (const each of parent.items) each.parent = parent;
      const model = new DBUCharacterData({ powerLevel: 20, progression: progressionTo(20), life: { value: failed ? 1 : 99999 }, states: { raging },
        thresholdChecks: failed ? { bruised: "fail", injured: "fail", critical: "fail" } : {} }, { parent, strict: false });
      parent.system = model;
      for (let pass = 0; pass < 3; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
      const of = key => partsOf(parent, key).filter(([source]) => source === getTrait(id).name).reduce((total, [, value]) => total + value, 0) / model.tierOfPower;
      return [...keys.map(of), model.threshold.penalty > 0];
    };
    // "Ignore any Health Threshold Penalties": the 1 each takes off the Stress Bonus is one of them (2026-12-27).
    const stressAt = (raging, failed) => {
      const parent = new ActorStub({}, { strict: false });
      Object.assign(parent, { items: [], uuid: "Actor.s", type: "character", name: "X", getFlag: () => undefined });
      const model = new DBUCharacterData({ powerLevel: 20, progression: progressionTo(20), life: { value: failed ? 1 : 99999 }, states: { raging },
        thresholdChecks: failed ? { bruised: "fail", injured: "fail", critical: "fail" } : {} }, { parent, strict: false });
      parent.system = model;
      for (let pass = 0; pass < 3; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
      return model.stressBonus;
    };
    check("the Stress Bonus: 1 lower for each Threshold failed; not at the Raging State's 3rd Level, which ignores their Penalties",
      [[0, true], [1, true], [3, true]].map(([raging, failed]) => stressAt(raging, failed) - stressAt(raging, false)), [-3, -3, 0]);
    // Asked while the character is prepared, one answer for all: the Defense and the Soak Value (folded before the Thresholds were known) had it
    // whatever was suffered.
    check("Instinctual Movement (2): Defense and Soak Value - neither while penalized; both with the Raging State's 3rd Level ignoring it",
      [[0, false], [0, true], [3, true]].map(([raging, failed]) => fury(raging, failed, "ultra-instinct-sign", "ultra-instinct-sign-instinctual-movement", ["defenseValue", "soakValue"])),
      [[1, 1, false], [0, 0, true], [1, 1, false]]);
    check("Explosive Fury (3): unpenalized; penalized; its penalties ignored at Furious", [fury(1, false), fury(1, true), fury(2, true)],
      [[1, 1, false], [0, 0, true], [1, 1, false]]);
    // "An Attacking Maneuver ... increase the Damage Category of that Attacking Maneuver": on the declaration, where it is read (attack.categoryUp).
    // Two were a [Passive] on every attack, their 1/Round not kept; two wrote a Slot nobody read there.
    const { compile: compileOf } = await import(modUrl("effects/parser.mjs"));
    const block = (id, moment) => (compileOf(getTrait(id).script).program.blocks ?? []).filter(each => String(each.moment ?? "").startsWith(moment)
      && JSON.stringify(each.statements).includes("attack.categoryUp"));
    check("Frenzied Assault (3), That Actually Hurt! (3): chosen, once a Round; Playing with Food (2), Superior Being (3): as the attack is declared",
      ["enraged-frenzied-assault", "seething-fury-that-actually-hurt", "sadistic-villain-playing-with-food", "weak-slayer-superior-being"]
        .map(id => block(id, "declare-maneuver").map(each => [each.mode, each.limit?.per ?? each.budget?.per ?? (/1\/round/.test(getTrait(id).script.split("attack.categoryUp")[0].split("[").at(-1)) ? "round" : "")])),
      [[["triggered", "round"]], [["triggered", "round"]], [["triggered", ""]], [["automatic", ""]]]);
  }
  // Super Saiyan Form: "considered to be in the Super Saiyan Transformation Line for the effects of your Traits" - a Talent is a Trait (the owner's,
  // 2026-12-22): Specialized Transformation with that Line chosen rolls the Stress Test twice for Super Saiyan Blue.
  {
    const names = id => T.namesTransformation("line:super-saiyan", T.transformationFile(id));
    const talent = { type: "talent", flags: { "dbu-ttrpg": { sourceId: "specialized-transformation" } }, system: { chosen: [{ key: "specialized-transformation", value: "line:super-saiyan" }] } };
    const [blueForm, godForm, pride] = ["super-saiyan-blue", "super-saiyan-god", "saiyan-pride"].map(id => transformation(id));
    const actor = { items: [talent, blueForm, godForm, pride] };
    for (const each of actor.items) each.parent = actor;
    const entering = [blueForm, godForm, pride].map(item => T.stressAdvantage(actor, item));
    blueForm.system.active = true;
    check("Super Saiyan Form counts in the Super Saiyan Line for a Trait's or a Talent's effect: Blue, Rosé, Full Power - not God; their own Line and Stage kept",
      [["super-saiyan-1", "super-saiyan-blue", "super-saiyan-rose", "full-power-super-saiyan", "super-saiyan-god", "kaioken"].map(names), entering, T.stressAdvantage(actor, pride),
       T.lineOf(T.transformationFile("super-saiyan-blue")), T.stageOf(T.transformationFile("super-saiyan-blue")), T.inTransformationOf(actor, "line:super-saiyan")],
      [[true, true, true, true, false, false], [true, false, false], true, "divine-saiyan", 2, true]);
    // A Technique's Restricted - Transformation with that Line: any with the Aspect does (the owner's, 2026-12-22), and offers its Line.
    {
      const own = { items: [transformation("super-saiyan-blue")] };
      const TQ = await import(modUrl("technique.mjs"));
      const offered = TQ.featureChoiceOptions(getTrait("restricted-transformation"), { ranks: 2, actor: own }).map(([id]) => id);
      const using = id => ({ items: [transformation(id, { active: true })] });
      check("Restricted - Transformation, the Super Saiyan Line: in Blue, Rosé, Super Saiyan 2 - not in God, nor out of any; its Line offered with Blue alone had",
        [["super-saiyan-blue", "super-saiyan-rose", "super-saiyan-2", "super-saiyan-god"].map(id => T.inTransformationOf(using(id), "line:super-saiyan")),
         T.inTransformationOf(own, "line:super-saiyan"), offered], [[true, true, true, false], false, ["super-saiyan-blue", "line:divine-saiyan", "line:super-saiyan"]]);
    }
    check("the Lines a Trait may choose: theirs and those they count in - Blutz Wave the Great Ape's",
      ["super-saiyan-blue", "super-saiyan-2", "oozaru", "kaioken"].map(id => T.linesFor(T.transformationFile(id))),
      [["divine-saiyan", "super-saiyan"], ["super-saiyan"], ["great-ape"], []]);
  }
  // Endless Zenkai (the owner's link, 2026-12-21).
  {
    const file = T.transformationFile("endless-zenkai");
    check("Endless Zenkai: a Super Mind Awakening for a Saiyan, Tier 4+, one Stack; AG, FO, TE and MA +1(T)",
      [file.subtype, file.origin, file.racial, file.tier, String(file.maxStacks), String(file.bonuses).replace(/\s*,\s*/g, ", ")],
      ["super", "mind", "Saiyan", "4+", "1", "AG +1(T), FO +1(T), TE +1(T), MA +1(T)"]);
    const savedGame = globalThis.game, savedCanvas = globalThis.canvas, savedChat = globalThis.ChatMessage, savedUi = globalThis.ui;
    globalThis.game = { ...(savedGame ?? {}), combat: { id: "ez", round: 2, started: true, combatants: [], combatant: null } };
    globalThis.canvas = { tokens: { placeables: [] } };
    globalThis.ui = { notifications: { info: () => {}, warn: () => {}, error: () => {} } };
    // With Zenkai and its Traits, `share` of the Maximum Life Points left; `grand`: its Grand Awakening active.
    const made = (share, { stacks = 3, grand = false, endless = true, other = [] } = {}) => {
      const own = endless ? transformation("endless-zenkai", { stacks: 1 }) : null;
      if (own) own.flags["dbu-ttrpg"] = { grandMet: "ez", ...(grand ? { grandOn: "ez" } : {}) };
      const lesser = transformation("zenkai", { stacks });
      const items = [...(own ? [own, ...T.traitFilesFor(file).map(t => traitItem(own, t.id))] : []), lesser, ...T.traitFilesFor(T.transformationFile("zenkai")).map(t => traitItem(lesser, t.id)), ...other];
      items.get = id => items.find(each => each.id === id);
      const parent = new ActorStub({}, { strict: false });
      const flags = {};
      Object.assign(parent, { items, uuid: "Actor.me", name: "Broly", type: "character", isOwner: true, getFlag: (scope, key) => flags[key], unsetFlag: async (scope, key) => { delete flags[key]; } });
      for (const item of items) item.parent = parent;
      const model = new DBUCharacterData({ powerLevel: 20, progression: progressionTo(20) }, { parent, strict: false });
      parent.system = model;
      const read = () => { model.prepareBaseData?.(); model.prepareDerivedData(); };
      read();
      model.life.value = Math.floor(model.life.max * share);
      read(); read();
      return Object.assign(parent, { flagsHeld: flags });
    };
    const met = stacks => T.prerequisiteMet({ type: "character", system: { skills: {} }, items: [transformation("zenkai", { stacks })] }, file.prerequisites);
    check("its Prerequisite: 3 stacks of Zenkai", [met(3), met(2)], [true, false]);
    const mine = (actor, key, name = "Cycle of Pain and Power") => partsOf(actor, key).filter(([source]) => source === name).reduce((total, [, value]) => total + value, 0);
    const T4z = made(1).system.tierOfPower;
    check("(1) Stress Bonus 1 below Bruised; (2) Surgency, Soak Value and Wound 1(T) for each Health Threshold below",
      [1, 0.4, 0.2, 0.05].map(share => { const actor = made(share); return [actor.system.threshold.depth, mine(actor, "stressBonus"), mine(actor, "surgency"), mine(actor, "soakValue"), mine(actor, "wound")]; }),
      [0, 1, 2, 3].map(n => [n, n ? 1 : 0, n * T4z, n * T4z, n * T4z]));
    // (3): Zenkai's Z, as its Traits' scripts are written.
    const limit = actor => /steadfast-passed, (\d+)\/encounter/.exec(T.transformationTraitScript(actor.items.find(each => each.flags?.["dbu-ttrpg"]?.sourceId === "zenkai-saiyan-spirit"), actor.items))?.[1];
    check("(3) Zenkai's Z as much higher as the Health Thresholds below - 3 Stacks, then 4, 5, 6; its Steadfast bonus too; the Stacks themselves as they were, and nothing without Endless Zenkai",
      [[1, 0.4, 0.2, 0.05].map(share => limit(made(share))), limit(made(0.05, { endless: false })), mine(made(0.05, { stacks: 1 }), "steadfast.dice", "Saiyan Spirit"), mine(made(0.05, { stacks: 1, endless: false }), "steadfast.dice", "Saiyan Spirit"),
       T.stacksOf(made(0.05).items.find(each => each.system?.transformationId === "zenkai"))], [["3", "4", "5", "6"], "3", 3, 1, 3]);
    // The Grand Awakening.
    const { effectThreshold, effectDepth } = await import(modUrl("custom-buffs.mjs"));
    const { evaluate: ask } = await import(modUrl("effects/conditions.mjs"));
    const { compile: compiled } = await import(modUrl("effects/parser.mjs"));
    const below = (actor, name) => ask(compiled(`[passive]\nif (belowThreshold("${name}")) {\n    soakValue += 1;\n}`).program.blocks[0].statements[0].condition, { data: actor.system, errors: [] });
    const TAZ = await import(modUrl("technique-attack.mjs"));
    const healthy = made(1, { grand: true }), closed = made(1);
    check("Grand (2) always Critical for your effects, whatever your Life Points - in a file and in code, Z with it; the Health Threshold itself, its Penalty and its Checks as they are",
      [[healthy, closed].map(actor => [effectThreshold(actor), effectDepth(actor.system), below(actor, "critical"), mine(actor, "wound"), limit(actor), TAZ.thresholdsBelow(actor)]),
       [healthy.system.threshold.key, healthy.system.threshold.depth, healthy.system.threshold.penalty, healthy.system.threshold.pending.length]],
      [[["critical", 3, true, 3 * T4z, "6", 3], ["healthy", 0, false, 0, "3", 0]], ["healthy", 0, 0, 0]]);
    // Against an attacker in Critical: none lower than one always Critical (Saiyan Inheritance (4)'s "a lower Health Threshold than you").
    const seen = globalThis.fromUuidSync; globalThis.fromUuidSync = () => ({ system: { threshold: { key: "critical", depth: 3 } } });
    const above = actor => ask(compiled("[passive]\nif (thresholdsAboveAttacker >= 1) {\n    soakValue += 1;\n}").program.blocks[0].statements[0].condition, { data: actor.system, context: { attackerUuid: "x" }, errors: [] });
    const compared = [above(healthy), above(closed)]; globalThis.fromUuidSync = seen;
    const orphan = made(0.05); orphan.items.find(each => each.flags?.["dbu-ttrpg"]?.sourceId === "endless-zenkai-cycle-of-pain-and-power").system.transformation = "gone";
    check("no Health Threshold above an attacker's for one always Critical; Zenkai's Z not raised by a Trait that no longer applies", [compared, limit(orphan)], [[false, true], "3"]);
    const grandName = getTrait("endless-zenkai-this-pain-will-make-me-stronger").name;
    check("Grand (3) Combat Rolls and Damage Reduction 1(T), active alone; (4) the Full Awakening's Life Points doubled",
      [healthy, closed].map(actor => [mine(actor, "strike", grandName), mine(actor, "damageReduction", grandName), allows(actor, "fullAwakening.doubleLife")]), [[T4z, T4z, true], [0, 0, false]]);
    check("a Minion's only Health Threshold the Injured, for its effects too", [["bruised", false], ["injured", false], ["healthy", true]].map(([key, alwaysCritical]) =>
      effectDepth({ typicalMinion: true, alwaysCritical, threshold: { key } })), [0, 1, 1]);
    // (4), run: who is asked, what is written.
    const CHZ = await import(modUrl("chat.mjs"));
    const posted = []; globalThis.ChatMessage = { create: async data => { posted.push(data); return data; }, getSpeaker: () => ({}) };
    const asks = []; let answers = [];
    globalThis.game.user = { id: "gm", active: true, isGM: true, targets: new Set() };
    globalThis.game.users = Object.assign([globalThis.game.user], { activeGM: globalThis.game.user });
    const savedApps = globalThis.foundry.applications;
    globalThis.foundry.applications = { ...(savedApps ?? {}), api: { ...(savedApps?.api ?? {}), DialogV2: { wait: async options => { asks.push(options.window.title); return answers.shift(); } } } };
    const foe = { uuid: "Actor.foe", id: "foe", name: "Frieza", type: "character", system: {}, items: [], getFlag: () => undefined };
    globalThis.canvas = { tokens: { placeables: [{ actor: foe }] } };
    const spend = async (share, amount, mode, who = "Actor.foe", kiHeld = null) => {
      const actor = made(share), writes = []; asks.length = 0; answers = [amount, who];
      Object.assign(actor, { testUserPermission: () => false, update: async (changes, options = {}) => { writes.push([changes, options]); } });
      actor.system.ki.value = kiHeld ?? actor.system.ki.max;
      const life = actor.system.life.value, ki = actor.system.ki;
      await CHZ.lifeToKi(actor, Math.floor(actor.system.life.max / 2), mode, { use: { name: "Cycle" } });
      const [changes, options] = writes[0] ?? [{}, {}];
      return [life - changes["system.life.value"], changes["system.ki.value"] - ki.value, changes["flags.dbu-ttrpg.kiPastMax"] === (ki.value + amount), options.dbuKnockedAs ?? "", asks.length, writes.length,
        writes.some(([each]) => "system.momentum.pending" in each)];
    };
    const life = made(1).system.life.max, most = Math.floor(life / 2);
    check("(4) up to half the Maximum Life Points, as many Ki Points - past the Maximum; through a Health Threshold, the Opponent asked and no Reduced Momentum; none crossed, nobody asked; Nobody may be picked; as before without it, the Ki held and Reduced Momentum",
      [await spend(1, most, "knocked"), await spend(1, 5, "knocked"), await spend(1, most, "knocked", "none"), (await spend(1, most, "")).slice(0, 2), (await spend(1, most, "")).at(-1)],
      [[most, most, true, "Actor.foe", 2, 1, false], [5, 5, true, "", 1, 1, false], [most, most, true, "", 2, 1, false], [most, 0], true]);
    check("from less than the Maximum, added to what is held", (await spend(1, 5, "knocked", "none", 7)).slice(0, 3), [5, 5, false]);
    const savedFind = globalThis.fromUuidSync; globalThis.fromUuidSync = () => null;
    const full = async grand => { asks.length = 0; const actor = made(0.2, { grand }), own = actor.items.find(each => each.system?.transformationId === "endless-zenkai"); let back = 0;
      own.update = async () => {}; actor.update = async changes => { if (changes["system.life.value"] !== undefined) back = changes["system.life.value"] - actor.system.life.value; };
      await T.fullAwakening(actor); return [back / Math.ceil(actor.system.life.max / 4), asks.length]; };
    check("the Full Awakening Maneuver: a quarter of the Maximum Life Points back, twice that with the Grand Awakening's - whose Tier of Power, the player's, is asked", [await full(false), await full(true)], [[1, 0], [2, 1]]);
    globalThis.fromUuidSync = savedFind;
    const rich = made(1); rich.system.ki.value = rich.system.ki.max + 40; const kiMax = rich.system.ki.max; rich.flagsHeld.kiPastMax = kiMax + 60;
    rich.system.prepareBaseData?.(); rich.system.prepareDerivedData();
    check("Ki Points past the Maximum: nothing regained takes them down; a price given back goes up to where they were", [rich.system.ki.max, rich.system.ki.ceiling, rich.system.ki.refund], [kiMax, kiMax + 40, kiMax + 60]);
    // Grand Trigger (1): Born for Battle (4), and On the Brink (3) in its place at 3 Stacks.
    const RTZ = await import(modUrl("effects/moments-runtime.mjs"));
    const born = async (stacks, endless = true) => {
      const actor = made(1, { stacks, endless }), did = [];
      const lesser = actor.items.find(each => each.system?.transformationId === "zenkai"), own = actor.items.find(each => each.system?.transformationId === "endless-zenkai");
      if (own) own.flags["dbu-ttrpg"] = {};
      lesser.update = async changes => { did.push(["zenkai", changes["system.stacks"]]); };
      if (own) own.update = async changes => { did.push(["grand", changes["flags.dbu-ttrpg.grandMet"]]); own.flags["dbu-ttrpg"] = { grandMet: changes["flags.dbu-ttrpg.grandMet"] }; };
      actor.update = async changes => { if (changes["system.states"]) did.push(["states", Object.keys(changes["system.states"].get?.() ?? changes["system.states"])]);
        for (const [key, value] of Object.entries(changes)) { const flag = /^flags\.dbu-ttrpg\.(\w+)$/.exec(key)?.[1]; if (flag) actor.flagsHeld[flag] = value; }
        if (changes["system.states"] && !actor.asking) actor.asking = CHZ.surgingFocus(actor); };
      answers = ["Actor.foe2"];
      globalThis.canvas = { tokens: { placeables: [{ actor: foe }, { actor: { ...foe, uuid: "Actor.foe2", id: "foe2", name: "Cooler" } }] } };
      await RTZ.runVerbNamed(actor, "temporaryAwakening", ["zenkai", 1]);
      // Its Focus asked as it is entered (on the update's hook), answered after all else: the pardon standing still.
      if (actor.asking) { await actor.asking; did.push(["spared", actor.flagsHeld.surgingSpared, actor.flagsHeld.surgingFocus, actor.flagsHeld.surgingSparedPreset]); }
      return did;
    };
    check("Born for Battle (4): a stack of Zenkai, the Grand Trigger met with it; at 3 Stacks the Surging State instead (On the Brink (3)), its Fatigued spared - the Grand Trigger met all the same; nothing met without Endless Zenkai",
      [await born(2), await born(3), await born(2, false)], [[["zenkai", 3], ["grand", "ez"]], [["states", ["surging"]], ["grand", "ez"], ["spared", true, "Actor.foe2", false]], [["zenkai", 3]]]);
    const UMZ = await import(modUrl("use-maneuver.mjs"));
    check("a free Maneuver that does one thing alone, its window closed: its use back (S-Cells' Power Up, this one's Life for Ki) - not one that did something else too, or only that",
      ["s-cells-power-up", "endless-zenkai-life-for-ki", "class-up-hero-choice", "ascension-counter-action", "amplified-power-up", ""].map(id => UMZ.doesOneThing(id)), [true, true, true, false, false, false]);
    const TRZ = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8");
    check("the Full Awakening's answers asked where they are the player's, before what is Automatic", TRZ.indexOf('offerTriggers(actor, "full-awakening", {});') > 0
      && (TRZ.indexOf('offerTriggers(actor, "full-awakening", {});') < TRZ.indexOf('fireMoment(actor, "full-awakening", {});')), true);
    const spare = async (states, enters) => { const kept = {}, actor = { isOwner: true, system: { states }, getFlag: (scope, key) => kept[key], update: async changes => { for (const [key, value] of Object.entries(changes)) kept[key.split(".").at(-1)] = value; } };
      return [await CHZ.enterSurgingSpared(actor, async () => enters), kept]; };
    check("Surging entered with its second effect ignored: in it already, at once; not entered, nothing left behind for the next",
      [await spare({ surging: 1 }, true), await spare({}, false)], [[true, { surgingSpared: true }], [false, { surgingSparedPreset: false }]]);
    const CMZ = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
    check("wired: an Opponent chosen answers nothing of theirs; the Ki's mark gone with the Encounter; the Instant once an Encounter; the Tier of Power till the start of your next turn",
      [CMZ.includes("const knocker = (knockedBy && !ownOnly) ? fromUuidSync(knockedBy) : null;") && CMZ.includes("Boolean(!options.dbuKnockedBy && options.dbuKnockedAs), options.dbuKnockedHow ?? {});")
         && fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8").includes("|| (!price && !actionCostOf(maneuver).amount && doesOneThing(maneuver.id)))) {"), CMZ.includes('await actor.unsetFlag("dbu-ttrpg", "kiPastMax");'),
       [getTrait("endless-zenkai-life-for-ki").type, String(getTrait("endless-zenkai-life-for-ki").usageLimit)], getTrait("endless-zenkai-this-pain-will-make-me-stronger").script.includes("expires(endlesszenkai, start-of-next-turn);")],
      [true, true, ["instant", "1/encounter"], true]);
    globalThis.game = savedGame; globalThis.canvas = savedCanvas; globalThis.ChatMessage = savedChat; globalThis.ui = savedUi; globalThis.foundry.applications = savedApps;
  }
  // Technique Dedication (the owner's link, 2026-12-21), and its Technique Variant Advantage.
  {
    const file = T.transformationFile("technique-dedication");
    check("Technique Dedication: a Lesser Mind Awakening for any race, Tier 1+, one Stack, Favored Technique its Prerequisite; FO, IN and MA +1",
      [file.subtype, file.origin, file.racial, file.tier, String(file.maxStacks), file.prerequisites, String(file.bonuses).replace(/\s*,\s*/g, ", ")],
      ["lesser", "mind", "Any", "1+", "1", "Favored Technique Talent", "FO +1, IN +1, MA +1"]);
    const F = await import(modUrl("favored.mjs")), TQ = await import(modUrl("technique.mjs")), TA = await import(modUrl("technique-attack.mjs"));
    const TU = await import(modUrl("technique-use.mjs")), UMD = await import(modUrl("use-maneuver.mjs")), RT = await import(modUrl("effects/moments-runtime.mjs"));
    const CBD = await import(modUrl("combat.mjs"));
    const flags = {};
    const VARIANT = [{ id: "technique-variant", ranks: 1, choice: "" }];
    // T1 the Favored one (Energy, 26 TP), T2 a Variant, T3 a Variant of another Foundation, T4 none.
    const made = (id, both = false) => {
      const actor = held(id);
      const technique = (key, foundation, features) => ({ id: key, type: "maneuver", name: key, flags: {}, parent: actor,
        system: { tags: ["signature"], signature: { level: "super", foundation, profile: "beam", features } } });
      const extra = both ? { id: "sig", type: "racial", name: "Sign of Mastery", flags: { "dbu-ttrpg": { sourceId: "perfected-technique-sign-of-mastery" } }, system: { chosen: [] } } : null;
      const items = [...Array.from(actor.items), { id: "tal", type: "talent", name: "Favored Technique", flags: { "dbu-ttrpg": { sourceId: "favored-technique" } }, system: { chosen: [
        { key: "favored-technique", value: "T1" }, { key: "favored-technique#2", value: "homing" }] } }, ...(extra ? [extra] : []),
        technique("T1", "energy", [{ id: "power-shot", ranks: 3, choice: "" }]), technique("T2", "energy", VARIANT), technique("T3", "magic", VARIANT), technique("T4", "energy", [])];
      items.get = key => items.find(each => each.id === key);
      Object.assign(actor, { name: "Yamcha", type: "character", id: "yam", uuid: "Actor.me", isOwner: true, items, getFlag: (scope, key) => flags[key],
        setFlag: async (scope, key, value) => { flags[key] = value; }, testUserPermission: () => false, update: async () => {} });
      return actor;
    };
    const dedicated = made("technique-dedication"), plain = made("grappler-awakening");
    check("Technique Variant: 7 TP, counts as the Favored Technique where of its Foundation - never itself one, nor of another Foundation, nor without it",
      [getTrait("technique-variant").tpCost, ["T1", "T2", "T3", "T4", ""].map(id => F.countsAsFavored(dedicated, id)), F.isFavoredTechnique(dedicated, "T2"),
       F.favoredTechniques(dedicated).map(each => each.id), ["T1", "T2", "T3"].map(id => F.variantFits(dedicated, id, dedicated.items.get(id).system.signature.foundation))],
      [7, [true, true, false, false, false], false, ["T1", "T2"], [false, true, false]]);
    const sigOf = id => TQ.signatureOf(dedicated.items.get(id));
    check("(2) listed for who has access alone; its Requirement read as the Technique is built; no TP given to it by what the Favored one is given",
      [[dedicated, plain, null].map(actor => TQ.featureCatalogue(actor).advantages.some(each => each.id === "technique-variant")),
       ["T2", "T3"].map(id => TQ.featureProblem("technique-variant", sigOf(id), { actor: dedicated }).startsWith("Requirement")), TQ.featureProblem("technique-variant", sigOf("T2"), { actor: plain }),
       sigOf("T2").features.map(each => each.id)], [[true, false, true], [false, true], "No access to Technique Variant.", ["technique-variant"]]);
    const attackOf = (actor, itemId, advantages = [], foundation = "energy") => ({ technique: TA.techniqueAttack(actor, { itemId, name: itemId, advantages, level: "super" }, { profile: "beam", foundation, charges: 0 }, { targets: [{}], shaken: [] }) });
    const given = attack => [TA.techniqueStrikeParts(dedicated, attack), TA.techniqueWoundParts(dedicated, attack)].map(parts => parts.filter(part => part.label === "History of a Technique").map(part => part.value));
    check("(1) Strike and Wound 1(T) on the Favored Technique and on its Variant - not on one of another Foundation, nor any other",
      [given(attackOf(dedicated, "T1")), given(attackOf(dedicated, "T2", ["technique-variant"])), given(attackOf(dedicated, "T3", ["technique-variant"], "magic")), given(attackOf(dedicated, "T4"))],
      [[[T4], [T4]], [[T4], [T4]], [[], []], [[], []]]);
    const two = { ...dedicated.system.effects.slots, "favoredTechnique.strike": { add: 2 * T4, parts: [{ source: "History of a Technique", value: T4 }, { source: "Sign of Mastery", value: T4 }] } };
    check("both Awakenings' on a row each", TA.techniqueStrikeParts({ system: { tierOfPower: T4, effects: { slots: two } } }, attackOf(dedicated, "T1")).filter(part => part.value === T4).map(part => part.label),
      ["History of a Technique", "Sign of Mastery"]);
    // (3): the character read again, its Techniques there.
    const pointsOf = (actor, more = []) => { const sig = actor.items.get("T1").system.signature, was = sig.features; sig.features = [...was, ...more];
      actor.system.parent.items = actor.items; actor.system.prepareBaseData?.(); actor.system.prepareDerivedData(); sig.features = was; return actor.system.techniquePoints; };
    const base = pointsOf(plain);
    check("(3) as many Technique Points as the Favored Technique's TP Cost - an Advantage put on it later (Accurate, 3) paid back; none without the Trait",
      [F.favoredTechniqueTP(dedicated), pointsOf(dedicated) - base, pointsOf(dedicated, [{ id: "accurate", ranks: 1, choice: "" }]) - base, TQ.techniqueTP(sigOf("T1"))], [26, 26, 29, 26]);
    // (4).
    const savedGame = globalThis.game;
    globalThis.game = { ...(savedGame ?? {}), combat: { id: "fight", round: 1, started: true, combatant: null }, user: { targets: new Set() } };
    const granted = (itemId, superProfile = "") => UMD.grantedSuperProfiles(dedicated, { itemId, signature: true, superProfile }, {}).map(entry => [entry.id, entry.said]);
    const annihilation = [["complete-annihilation", "with 3+ Energy Charges, once an Encounter"]];
    const four = [granted("T1"), granted("T2"), granted("T4")]; flags.favoredChargedEncounter = "fight"; four.push(granted("T1")); delete flags.favoredChargedEncounter;
    const superOf = charges => TA.techniqueAttack(dedicated, { itemId: "T1", name: "T1", advantages: [], level: "super", superProfile: "complete-annihilation" }, { profile: "beam", foundation: "energy", charges }, { targets: [{}], shaken: [] }).superProfile;
    check("(4) Complete Annihilation on the Favored Technique and its Variant, once an Encounter - applying with 3 Energy Charges, not 2", [four, superOf(3), superOf(2)],
      [[annihilation, annihilation, [], []], "complete-annihilation", ""]);
    check("Sign of Mastery (4)'s Disadvantage ignored on the Favored Technique itself, not on a Variant (its own words)",
      (slots => { const actor = { ...dedicated, system: { effects: { slots } }, items: dedicated.items, getFlag: () => undefined };
        return ["T1", "T2"].map(itemId => TU.mayIgnoreDisadvantage(actor, { itemId })); })({ "favoredTechnique.ignoreDisadvantage": true }), [true, false]);
    // (5).
    const built = [], gone = [], opened = [];
    const savedUi = globalThis.ui;
    globalThis.ui = { notifications: { info: text => opened.push(text), warn: text => opened.push(text), error: () => {} } };
    globalThis.game.users = Object.assign([globalThis.game.user], { activeGM: globalThis.game.user });
    dedicated.createEmbeddedDocuments = async (type, [data]) => { built.push(data); return [{ ...data, id: "NEW", sheet: { render: () => opened.push("sheet") } }]; };
    dedicated.deleteEmbeddedDocuments = async (type, ids) => { gone.push(...ids); };
    await RT.runVerbNamed(dedicated, "turnTechnique", []);
    const turn = { ...built[0], id: "NEW", parent: dedicated };
    const priced = features => TQ.signatureOf({ ...turn, system: { signature: { ...turn.system.signature, profile: "beam", features } } });
    check("(5) a Super of the Favored Technique's Foundation made, its builder opened; free; over its TP Cost or of another Foundation, said",
      [[turn.system.signature, turn.flags["dbu-ttrpg"].turnTechnique], opened.includes("sheet"), TQ.techniqueTPCharged(priced([{ id: "power-shot", ranks: 3, choice: "" }])),
       TQ.turnTechniqueProblem(priced([{ id: "power-shot", ranks: 3, choice: "" }])), /26 TP at most/.test(TQ.turnTechniqueProblem(priced([{ id: "power-shot", ranks: 3, choice: "" }, { id: "accurate", ranks: 1, choice: "" }]))),
       /Energy Foundation/.test(TQ.turnTechniqueProblem({ ...priced([]), foundation: "magic" })), TQ.turnTechniqueProblem(sigOf("T1"))],
      [[{ level: "super", foundation: "energy" }, { foundation: "energy", cap: 26 }], true, 0, "", true, true, ""]);
    dedicated.items.push(turn);
    const letGo = []; dedicated.system.charging = { maneuverId: "NEW", charges: 2 };
    dedicated.update = async changes => { letGo.push(...Object.keys(changes).filter(key => key.includes("charging"))); };
    await CBD.turnTechniquesEnd(dedicated); await CBD.turnTechniquesEnd(plain);
    const CMB = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
    check("gone at the end of the turn, it alone, what was charged for it let go - and with the Encounter", [letGo.length > 0, gone, CMB.includes('await turnTechniquesEnd(leaving, "end");') && CMB.includes('await turnTechniquesEnd(actor, "start");'), CMB.includes("await turnTechniquesEnd(actor);\n")], [true, ["NEW"], true, true]);
    // Flexible Technique on a Variant: (2)'s Profile, not (1)'s ranks.
    const flexing = async itemId => { const slots = dedicated.system.effects.slots, was = slots["flexible.technique"]; slots["flexible.technique"] = true;
      const drawn = await UMD.askTechniqueDeclaration(dedicated, { itemId, id: itemId, name: itemId, advantages: [], featureChoices: {} }, { profile: "beam", foundation: "energy", advantages: [] }, null, { build: true });
      if (was === undefined) delete slots["flexible.technique"]; else slots["flexible.technique"] = was;
      return ["flexEfficiency", "flexProfile"].map(name => String(drawn?.html ?? "").includes(`name="${name}"`)); };
    check("Flexible Technique: its Advantages traded on the Favored Technique alone, its Profile changed on a Variant too", [await flexing("T1"), await flexing("T2"), await flexing("T4")], [[true, true], [false, true], [false, false]]);
    globalThis.ui = savedUi; globalThis.game = savedGame;
  }
  // Perfected Technique (the owner's link, 2026-12-21).
  {
    const file = T.transformationFile("perfected-technique"), TRAIT = getTrait("perfected-technique-sign-of-mastery");
    check("Perfected Technique: a Lesser Mind Awakening for any race, Tier 1+, one Stack, Favored Technique its Prerequisite; FO, IN and MA +1",
      [file.subtype, file.origin, file.racial, file.tier, String(file.maxStacks), file.prerequisites, String(file.bonuses).replace(/\s*,\s*/g, ", ")],
      ["lesser", "mind", "Any", "1+", "1", "Favored Technique Talent", "FO +1, IN +1, MA +1"]);
    const F = await import(modUrl("favored.mjs")), TQ = await import(modUrl("technique.mjs")), TA = await import(modUrl("technique-attack.mjs"));
    const TU = await import(modUrl("technique-use.mjs")), UMP = await import(modUrl("use-maneuver.mjs")), CHP = await import(modUrl("chat.mjs"));
    const RC = await import(modUrl("racial.mjs"));
    const flags = {};
    const made = (value, features = [{ id: "power-shot", ranks: 3, choice: "" }], given = "efficiency") => {
      const actor = held("perfected-technique", { extra: value ? { life: { value } } : {} });
      if (value) { actor.system.prepareBaseData?.(); actor.system.prepareDerivedData(); }
      const talent = { id: "tal", type: "talent", name: "Favored Technique", flags: { "dbu-ttrpg": { sourceId: "favored-technique" } }, system: { chosen: [
        { key: "favored-technique", value: "T1" }, { key: "favored-technique#2", value: "homing" }] } };
      const technique = id => ({ id, type: "maneuver", name: id, flags: {}, parent: actor, system: { tags: ["signature"], signature: { level: "super", foundation: "energy", profile: "beam", features } } });
      const items = [...Array.from(actor.items), talent, technique("T1"), technique("T2")];
      items.get = id => items.find(each => each.id === id);
      items.contents = items;
      items.find(each => each.flags?.["dbu-ttrpg"]?.sourceId === TRAIT.id).system.chosen = given ? [{ key: TRAIT.id, value: given }, { key: `${TRAIT.id}#3`, value: "x" }] : [];
      Object.assign(actor, { name: "Tien", type: "character", id: "tien", uuid: "Actor.me", isOwner: true, items, getFlag: (scope, key) => flags[key], testUserPermission: () => false,
        setFlag: async (scope, key, value) => { flags[key] = value; }, unsetFlag: async (scope, key) => { delete flags[key]; },
        update: async changes => { for (const [key, value] of Object.entries(changes)) { const flag = /^flags\.dbu-ttrpg\.([^.]+)$/.exec(key); if (flag) flags[flag[1]] = value; } } });
      return actor;
    };
    const well = made(0), hurt = made(1);
    check("(3) its Advantage given beside the Talent's, no TP, on the Favored Technique alone; its own choice with it; one it has already given nothing more",
      [F.favoredGifts(well.items.get("T1")), F.favoredGifts(well.items.get("T2")).length,
       TQ.signatureOf(well.items.get("T1")).features.map(entry => [entry.id, entry.given ?? "", entry.tpCost ?? null]),
       TQ.signatureOf(made(0, [{ id: "efficiency", ranks: 1, choice: "" }]).items.get("T1")).features.map(entry => entry.id), F.favoredGifts(made(0, [], "").items.get("T1")).map(gift => gift.id)],
      [[{ id: "homing", choice: "", given: "Favored Technique" }, { id: "efficiency", choice: "x", given: "Sign of Mastery" }], 0,
       [["power-shot", "", null], ["homing", "Favored Technique", 0], ["efficiency", "Sign of Mastery", 0]], ["efficiency", "homing"], ["homing"]]);
    check("the same one from the Talent and from a Trait: once", F.favoredGifts(made(0, [], "homing").items.get("T1")).map(gift => [gift.id, gift.given]), [["homing", "Favored Technique"]]);
    const listed = await RC.choicesFor("favoredAdvantage", TRAIT, { actor: well });
    const plain = await RC.choicesFor("advantageUpTo10", TRAIT, { actor: well });
    const marked = listed.map(([, label]) => /\((already on it|Requirement not met)\)$/.test(label));
    check("offered: every Advantage of up to 10 TP, those not applicable or on it already last and said - the one chosen here not",
      [listed.length === plain.length, marked.includes(true) && !marked.slice(marked.indexOf(true)).includes(false), listed.find(([id]) => id === "power-shot")[1].endsWith("(already on it)"),
       listed.find(([id]) => id === "homing")[1].endsWith("(already on it)"), /already/.test(listed.find(([id]) => id === "efficiency")[1])], [true, true, true, true, false]);
    // (1), (2): the attack itself.
    const attackOf = (actor, itemId, declared = {}) => ({ technique: TA.techniqueAttack(actor, { itemId, name: itemId, advantages: [], level: "super" }, { profile: "beam", foundation: "energy", charges: 2, ...declared },
      { targets: [{}], shaken: [] }) });
    const from = (actor, attack) => [TA.techniqueStrikeParts(actor, attack), TA.techniqueWoundParts(actor, attack)].map(parts => parts.filter(part => part.label === "Sign of Mastery").map(part => part.value))
      .concat(attack.technique.chargeCategories);
    check("(1) Strike and Wound 1(T), (2) its Energy Charges a Category up below Injured - the Favored Technique's alone, and not as another through Flexible Technique (2)",
      [from(well, attackOf(well, "T1")), from(hurt, attackOf(hurt, "T1")), from(hurt, attackOf(hurt, "T2")), from(hurt, attackOf(hurt, "T1", { flexibleProfile: true }))],
      [[[T4], [T4], 0], [[hurt.system.tierOfPower], [hurt.system.tierOfPower], 1], [[], [], 0], [[], [], 0]]);
    // (4): what refuses it, and what is picked.
    const savedGame = globalThis.game, savedCanvas = globalThis.canvas;
    globalThis.canvas = { tokens: { placeables: [] } };
    globalThis.game = { ...(savedGame ?? {}), combat: { id: "fight", round: 1, started: true, combatant: { actor: well } }, user: { targets: new Set() } };
    const use = (advantages, itemId = "T1") => ({ id: itemId, itemId, name: "Tri-Beam", advantages, featureChoices: { "restricted-state": "raging" }, level: "super" });
    const both = ["power-shot", "restricted-state", "climax-attack", "climax-attack", "climax-attack"];
    check("(4) the one Disadvantage that keeps it from being used ignored by using it, a Duel's and a United Attack's too: not two, not another Technique, nor an Advantage's",
      [TU.whyNotTechnique(well, use(["restricted-state", "inefficiency"])), TU.waivedDisadvantage(well, use(["restricted-state", "inefficiency"])), Boolean(TU.whyNotTechnique(well, use(both))),
       Boolean(TU.whyNotTechnique(well, use(["restricted-state"], "T2"))), ["duel", "united"].map(via => TU.whyNotTechnique(well, use(["restricted-state"]), { via })),
       TU.ignoringDisadvantage(use(["short-range", "power-shot", "short-range"]), "short-range").advantages, TU.waivedAgainst(well, use(["grappling"]), { uuid: "Actor.foe", name: "Foe", system: {} })],
      ["", "restricted-state", true, true, ["", ""], ["power-shot"], "grappling"]);
    const IG = await import(modUrl("ignore-disadvantage.mjs")), MNI = await import(modUrl("maneuvers.mjs"));
    const slow = { ...use(["power-shot", "inefficiency", "inefficiency", "recoil"]), signature: true, attacking: true, kiCostPerTier: 14 };
    const costOf = id => MNI.maneuverKiCost(slow, { profile: "beam", foundation: "energy", ...IG.declaredIgnoring(slow, id) }, well);
    check("a Duel's or a United Attack's row: any of its Disadvantages, or the one that kept it from being used alone; none on another Technique",
      [IG.ignorableNow(well, slow, "duel"), IG.ignorableNow(well, use(["restricted-state", "recoil"]), "united"), IG.ignorableNow(well, use(["recoil"], "T2"), "duel")],
      [{ ids: ["inefficiency", "recoil"], forced: false }, { ids: ["restricted-state"], forced: true }, { ids: [], forced: false }]);
    const drawn = [IG.ignorableNow(well, slow, "duel"), { ids: ["recoil"], forced: true }, { ids: [], forced: false }].map(each => IG.ignorePick(slow, each, costOf, "Its text"));
    check("its list: none first, each with the Ki it leaves (Inefficiency's 8(T) off); the one that kept it from being used without a none; nothing where nothing may be",
      [costOf("") - costOf("inefficiency"), costOf("") - costOf("recoil"), [...drawn[0].matchAll(/<option value="([^"]*)" data-ki="(\d+)"/g)].map(each => [each[1], Number(each[2])]),
       [...drawn[1].matchAll(/<option value="([^"]*)"/g)].map(each => each[1]), drawn[2]],
      [8 * T4, 0, [["", costOf("")], ["inefficiency", costOf("inefficiency")], ["recoil", costOf("recoil")]], ["recoil"], ""]);
    const CHI = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), UNI = fs.readFileSync(path.join(ROOT, "module", "united-attack.mjs"), "utf8");
    check("wired: what was picked priced, carried on the Duel to its winner's Wound, and its Round's use spent once paid - in both",
      [CHI.includes("cost: entry.costWith(ignored),"), CHI.includes("...ignoringDisadvantage(technique, initiating.ignored ?? \"\")"),
       CHI.indexOf("if (initiating.ignored) await (await import") > CHI.indexOf("paidAsAttack(actor, initiating.name, initiating.profile)"),
       UNI.includes("const cost = choice ? choice.costWith(ignored) : profileCost;"), UNI.indexOf("if (ignored) await spendIgnored(joiner);") > UNI.indexOf("paidAsAttack(joiner, united.name")],
      [true, true, true, true, true]);
    const declared = async (technique, preset) => { const got = await UMP.askTechniqueDeclaration(well, technique, { profile: "beam", foundation: "energy", advantages: technique.advantages }, null, { preset });
      const round = flags.ignoredDisadvantageRound ?? ""; delete flags.ignoredDisadvantageRound; return [got?.advantages ?? null, got?.trimmed ?? null, round]; };
    const costly = use(["power-shot", "inefficiency", "inefficiency"]);
    check("picked in its window: every rank of it off, Inefficiency's Ki with it, the Round's use spent; none picked, nothing; one ignored already, its use spent",
      [await declared(costly, { ignoreDisadvantage: "inefficiency" }), await declared(costly, { ignoreDisadvantage: "" }), await declared(costly, { ignoreDisadvantage: "power-shot" }),
       (await declared(TU.ignoringDisadvantage(use(["restricted-state"]), "restricted-state"), {}))[2]],
      [[["power-shot"], ["inefficiency", "inefficiency"], "fight:1"], [null, null, ""], [null, null, ""], "fight:1"]);
    const freed = async () => { const slots = well.system.effects.slots; slots["technician.charge"] = slots["technician.free"] = true;
      const got = await UMP.askTechniqueDeclaration(well, costly, { profile: "beam", foundation: "energy", advantages: costly.advantages }, null, { preset: { technicianFree: true } });
      delete slots["technician.charge"]; delete slots["technician.free"]; return [got.advantages, got.trimmed]; };
    check("Technician (5), every Disadvantage ignored: Inefficiency's Ki off too", await freed(), [["power-shot"], ["inefficiency", "inefficiency"]]);
    // A row's list, wired: what is picked ticks its Technique - never one that cannot be used - and says its Ki.
    const rowOf = disabled => { const radio = { checked: false, disabled }, note = { textContent: "60 KP" }, heard = {};
      const select = { dataset: { ignore: "T1" }, value: "inefficiency", selectedOptions: [{ dataset: { ki: "20" } }], addEventListener: (type, answer) => { heard[type] = answer; },
        closest: () => ({ querySelector: what => what.startsWith("input") ? radio : note }) };
      const root = { querySelectorAll: () => [select] };
      IG.wireIgnorePicks(root); heard.change(); return [radio.checked, note.textContent, IG.ignorePicked(root, "T1"), IG.ignorePicked(root, "T2")]; };
    check("its row's list, picked", [rowOf(false), rowOf(true)], [[true, "20 KP", "inefficiency", ""], [false, "20 KP", "inefficiency", ""]]);
    flags.ignoredDisadvantageRound = "fight:1";
    check("once a Round", [TU.mayIgnoreDisadvantage(well, use([])), Boolean(TU.whyNotTechnique(well, use(["restricted-state"])))], [false, true]);
    delete flags.ignoredDisadvantageRound;
    // (6).
    const granted = (actor, itemId, superProfile = "") => UMP.grantedSuperProfiles(actor, { itemId, signature: true, superProfile }, {}).map(entry => entry.id);
    const six = [granted(hurt, "T1"), granted(well, "T1"), granted(hurt, "T2")];
    flags.favoredProfileEncounter = "fight"; six.push(granted(hurt, "T1")); delete flags.favoredProfileEncounter;
    check("(6) All Out or Complete Annihilation: the Favored Technique, below Injured, once an Encounter", six, [["all-out", "complete-annihilation"], [], [], []]);
    // (5).
    const edits = [];
    const card = { id: "m1", speaker: { actor: "tien" }, isAuthor: true, isOwner: true, getFlag: () => undefined, setFlag: async (scope, key, value) => { edits.push(value); }, update: async changes => { edits.push(changes); } };
    globalThis.game.messages = { contents: [card], get: () => card };
    globalThis.game.user = { id: "gm", isGM: true, targets: new Set() };
    globalThis.game.users = Object.assign([globalThis.game.user], { activeGM: globalThis.game.user });
    const ended = async (n, spent = "") => { edits.length = 0; flags.favoredCharges = { combat: "fight", n }; if (spent) flags.favoredChargesEncounter = spent;
      await CHP.favoredTurnEnd(well); for (let at = 0; at < 20; at++) await null; delete flags.favoredChargesEncounter;
      return [JSON.stringify(edits).includes('"itemIds":["T1"]'), flags.favoredCharges ?? null]; };
    check("(5) your turn ended with 3 uses of Energy Charge on it: the Favored Technique offered on your latest card - not with 2, nor again this Encounter; the count forgotten",
      [await ended(3), await ended(2), await ended(3, "fight")], [[true, null], [false, null], [false, null]]);
    const CHP2 = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    check("taken: one of those offered alone, its once an Encounter counted then - and refused once it is", [CHP2.includes("? offer.technique.itemIds.includes(item.id)"),
      CHP2.includes("if (used && offer.grants?.encounterFlag) await requestActorUpdate("), CHP2.includes("if (offer.grants?.encounterFlag && (actor.getFlag?.(SCOPE, offer.grants.encounterFlag) === (game.combat?.id ?? \"none\"))) {")], [true, true, true]);
    const MNP = await import(modUrl("maneuvers.mjs"));
    const counted = async (maneuverId, theirs = true) => { delete flags.favoredCharges; well.system.charging = { maneuverId, charges: 1 };
      globalThis.game.combat.combatant = { actor: theirs ? well : { uuid: "Actor.foe" } };
      for (let at = 0; at < 2; at++) await MNP.noteEnergyCharge(well);
      return flags.favoredCharges?.n ?? 0; };
    check("each use in your own turn counted, the Favored Technique's alone", [await counted("T1"), await counted("T2"), await counted("T1", false)], [2, 0, 0]);
    globalThis.game = savedGame; globalThis.canvas = savedCanvas;
  }
  // Warrior of Sadala (the owner's link, 2026-12-21).
  {
    const file = T.transformationFile("warrior-of-sadala"), TRAIT = getTrait("warrior-of-sadala-pride-of-sadala");
    check("Warrior of Sadala: a Lesser Mind Awakening for any race, Tier 1+, one Stack; FO, TE and MA +1",
      [file.subtype, file.origin, file.racial, file.tier, String(file.maxStacks), String(file.bonuses).replace(/\s*,\s*/g, ", ")],
      ["lesser", "mind", "Any", "1+", "1", "FO +1, TE +1, MA +1"]);
    const having = id => ({ type: "character", system: { skills: {} }, items: id ? [{ name: getTrait(id).name, type: "racial", system: {}, flags: {} }] : [] });
    check("its Prerequisite: Warrior's Pride or Saiyan-Raised, either", ["warriors-pride", "saiyan-raised", ""].map(id => T.prerequisiteMet(having(id), file.prerequisites)), [true, true, false]);
    const sadala = (superior = 1, extra = {}) => held("warrior-of-sadala", { extra: { states: superior ? { superior } : {}, ...extra } });
    const slot = (actor, key) => Number(actor.system.effects.slots[key]?.add) || 0;
    check("(1) a Steadfast Check's Dice Score 1 higher; (2) 1(T) on the Cognitive Save; (3), (6) in the Superior State alone; (5) once an Encounter",
      [0, 1].map(level => { const actor = sadala(level); return [sum(actor, "steadfast.dice") - sum(held("grappler-awakening", { extra: { states: level ? { superior: 1 } : {} } }), "steadfast.dice"),
        slot(actor, "clash.otherOpenedSave.cognitive"), allows(actor, "clash.cognitiveForAny"), slot(actor, "clash.winLost.cognitive"), slot(actor, "state.keep.superior")]; }),
      [[1, T4, false, 0, 1], [1, T4, true, 1, 1]]);

    // The Clash itself, run: who opened it, the Save it is answered with, and a lost one won.
    const CHS = await import(modUrl("chat.mjs"));
    const CHT = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    const saved = { game: globalThis.game, find: globalThis.fromUuidSync, dialog: globalThis.foundry.applications?.api?.DialogV2 };
    const proud = sadala(1), plain = sadala(0), foe = { uuid: "Actor.foe", name: "Foe", type: "character", system: {}, flags: {} };
    const flags = {};
    for (const actor of [proud, plain]) Object.assign(actor, { name: "Cabba", isOwner: true, type: "character", getFlag: (scope, key) => flags[key], testUserPermission: () => false,
      setFlag: async (scope, key, value) => { flags[key] = value; },
      update: async changes => { for (const [key, value] of Object.entries(changes)) {
        const flag = /^flags\.dbu-ttrpg\.([^.]+)$/.exec(key);
        if (flag) flags[flag[1]] = value; else if (!key.startsWith("flags.")) foundry.utils.setProperty(actor, key, value);
      } } });
    let answer = "win", asked = [];
    const me = { id: "gm", active: true, isGM: true };
    const users = [me]; users.activeGM = me;
    globalThis.game = { ...(saved.game ?? {}), user: me, users, combat: { id: "fight", round: 1, started: true, combatant: null } };
    globalThis.foundry.applications = { ...(globalThis.foundry.applications ?? {}), api: { ...(globalThis.foundry.applications?.api ?? {}),
      DialogV2: { wait: async options => { asked.push(options.window.title); return answer; } } } };
    let now = proud;
    globalThis.fromUuidSync = uuid => (uuid === "Actor.me") ? now : foe;
    const clash = { category: "save", challengerUuid: "Actor.foe", defenderUuid: "Actor.me", saves: ["morale"], maneuverName: "Terrify" };
    const bonus = (actor, extra = {}, uuid = "Actor.me") => { now = actor; return CHS.otherOpenedClashBonus(actor, { ...clash, ...extra }, uuid).map(part => part.value); };
    check("(2) on the Cognitive Save it is answered with, another's Clash alone - not on another Save, a Might Clash, nor one of your own",
      [bonus(plain, { saves: ["cognitive"] }), bonus(plain), bonus(proud, { defenderSave: "cognitive" }), bonus(plain, { category: "might" }),
       bonus(plain, { saves: ["cognitive"], challengerUuid: "Actor.me" }), bonus(plain, { saves: ["cognitive"], challengerUuid: "Actor.me", defenderUuid: "Actor.foe" })],
      [[T4], [], [T4], [], [], []]);
    const offered = new Function("fromUuidSync", "areOpponents", `${CHT.slice(CHT.indexOf("function savesOffered("), CHT.indexOf("/** Willpower (1)"))}\nreturn savesOffered;`)(
      globalThis.fromUuidSync, () => true);
    const offers = (actor, extra = {}, uuid = "Actor.me") => { now = actor; return offered({ ...clash, ...extra }, uuid); };
    check("(3) the Cognitive Save beside the one asked for, Superior alone, of the one it was opened against",
      [offers(proud), offers(plain), offers(proud, {}, "Actor.foe"), offers(proud, { saves: ["cognitive"] }), offers(proud, { challengerUuid: "Actor.me" })], [["morale", "cognitive"], ["morale"], ["morale"], ["cognitive"], ["morale"]]);
    const lost = { challenger: { total: 20, succeeded: true }, defender: { total: 10, succeeded: false } }, won = { challenger: { total: 5 }, defender: { total: 10 } };
    const winning = async (actor, extra, result = lost) => { now = actor; asked = []; return [await CHS.lostSaveWon({ ...clash, ...extra }, foe, actor, result), asked.length]; };
    const cognitive = { defenderSave: "cognitive" };
    const six = [await winning(proud, {}), await winning(proud, cognitive, won), await winning(plain, { saves: ["cognitive"] })];
    answer = "no"; six.push(await winning(proud, cognitive));
    answer = "win"; six.push(await winning(proud, cognitive), await winning(proud, cognitive));
    check("(6) not with another Save, nor won, nor out of Superior; left, its use kept; won instead, by the Trait's name - and once an Encounter", six,
      [["", 0], ["", 0], ["", 0], ["", 1], ["Pride of Sadala", 1], ["", 0]]);

    // (5): its clock at the end of your turn.
    const D = await import(modUrl("durations.mjs"));
    const end = async (level, timed, reply, edge = "end") => {
      const actor = sadala(level); asked = [];
      Object.assign(actor, { name: "Cabba", isOwner: true, getFlag: proud.getFlag, setFlag: proud.setFlag, testUserPermission: () => false,
        update: async changes => { if (changes["system.timed"]) actor.system.timed = changes["system.timed"]; if (changes["system.states"]) actor.system.states = changes["system.states"].get?.() ?? changes["system.states"]; } });
      actor.system.timed = timed; answer = reply;
      const ran = await D.edgeReached(actor, edge);
      return [asked.length, ran.length, actor.system.timed.map(entry => [entry.edge, entry.edges])];
    };
    const clock = { kind: "state", key: "superior", edge: "end", edges: 1, source: "Warrior's Pride", levels: 1 };
    const five = [await end(1, [{ ...clock, edges: 2 }], "keep"), await end(1, [{ ...clock, edge: "start" }], "keep", "start"), await end(1, [{ ...clock, key: "raging" }], "keep"),
      await end(1, [clock], "leave"), await end(1, [clock], "keep"), await end(1, [clock], "keep")];
    check("(5) asked only as your turn's end takes you out of Superior: not a turn early, at a turn's start, nor of another State; left, its use kept; kept to the end of your next - once an Encounter",
      five, [[0, 0, [["end", 1]]], [0, 1, []], [0, 1, []], [1, 1, []], [1, 0, [["end", 1]]], [0, 1, []]]);

    flags["stateKept-superior"] = null; flags.stateSums = { superior: 2 };
    const deeper = await end(1, [clock], "keep"); flags.stateSums = null;
    check("in it by two effects, one running out leaves them in it: not asked; another's Superior on a clock of theirs: not theirs to keep",
      [deeper, await end(1, [{ ...clock, on: "Actor.foe" }], "keep")], [[0, 1, []], [0, 1, []]]);
    // (4): the line, the window, and the Life Points left.
    const at = value => { const actor = sadala(0); actor.system.life.value = value; return actor; };
    const max = proud.system.life.max, half = Math.floor(max / 2), bT = proud.system.baseTierOfPower;
    Object.assign(proud, { getFlag: () => undefined });
    const block = CHS.dealDamageChoices(proud, { uuid: "Actor.me", hit: true, damage: 10 }, { attackerUuid: "Actor.foe" }).left[0];
    check("(4) once a Round, never Automatic", [block?.program.blocks[0].budget?.round, block?.program.blocks[0].modifiers?.chosen], [1, true]);
    const choices = value => { const actor = at(value); Object.assign(actor, { type: "character", name: "Cabba", getFlag: () => undefined, isOwner: true });
      const choice = CHS.dealDamageChoices(actor, { uuid: "Actor.me", hit: true, damage: 10 }, { attackerUuid: "Actor.foe" });
      return [choice.left.length, choice.any, choice.left.map(entry => choice.meets(entry, 10))[0]]; };
    check("offered in Deal Damage by the Life Points the Damage leaves: within 5(bT) over the next line - further, at the line or in Critical, not",
      [half + 10 + 5 * bT, half + 11, half + 11 + 5 * bT, half + 10 + 5 * bT + 40, 12].map(value => choices(value)),
      [[1, true, true], [1, true, true], [1, false, false], [1, false, false], [1, false, false]]);
    const { fireMoment: fires } = await import(modUrl("effects/moments-runtime.mjs"));
    const dropped = async value => {
      const actor = at(value), written = [];
      Object.assign(actor, { type: "character", name: "Cabba", isOwner: true, getFlag: () => undefined, testUserPermission: () => false,
        update: async changes => { written.push(...Object.keys(changes).filter(key => /life|momentum/.test(key))); for (const [key, to] of Object.entries(changes)) if (key === "system.life.value") actor.system.life.value = to; } });
      // A block's id is its own character's Item's.
      const mine = CHS.dealDamageChoices(actor, { uuid: "Actor.me", hit: true, damage: 1 }, { attackerUuid: "Actor.foe" }).left[0].blockId;
      actor.system.armedTalents = [mine];
      await fires(actor, "attack-damage", {}, { blocks: [mine] });
      return [actor.system.life.value, written];
    };
    check("taken: 1 below the line, its Life Points alone written - no Reduced Momentum; further from it, nothing",
      [await dropped(half + 3), await dropped(half + 5 * bT + 1)], [[half - 1, ["system.life.value"]], [half + 5 * bT + 1, []]]);
    const { default: Data } = { default: proud.system.constructor };
    check("the next line: Healthy's half, Bruised's quarter, Injured's tenth, none in Critical; a Minion's a quarter, then none",
      [100, 50, 25, 10].map(value => Data.nextThresholdLine(value, 100)).concat([100, 25].map(value => Data.nextThresholdLine(value, 100, true)), Data.nextThresholdLine(107, 107)), [50, 25, 10, null, 25, null, 53]);
    check("wired: after the Damage and its Threshold, whoever made it; let go where the Damage came to leave them elsewhere; the Clash's bonus on its hover",
      [CHT.includes('if ((damage > 0) && struck && !target.system.defeated) await answerFor(target, "attack-damage", { attackerUuid: attack.attackerUuid ?? "" });'),
       CHT.includes("const over = [...(chosen.left ?? []), ...(chosen.after ?? [])].filter(id => (target.system.armedTalents ?? []).includes(id));"),
       CHT.includes("const pride = await lostSaveWon(clash, challenger, defender,"),
       fs.readFileSync(path.join(ROOT, "module", "breakdown.mjs"), "utf8").includes("add(`clash.otherOpenedSave.${key}`"), TRAIT.script.includes("lifeBelowNextThreshold(injured, knocked);")],
      [true, true, true, true, true]);
    globalThis.game = saved.game; globalThis.fromUuidSync = saved.find;
    if (saved.dialog) globalThis.foundry.applications.api.DialogV2 = saved.dialog;
  }
  // Barrier Focus (the owner's link, 2026-12-21): Barrier's own Awakening, its Barrier Bubble and the Barrier Blow Profile.
  {
    const file = T.transformationFile("barrier-focus");
    check("Barrier Focus: a Lesser Mind Awakening for any race, Tier 1+, one Stack, the Barrier Unique Ability its Prerequisite",
      [file.subtype, file.origin, file.racial, file.tier, String(file.maxStacks), file.prerequisites], ["lesser", "mind", "Any", "1+", "1", "Access to the Barrier Unique Ability"]);
    const barrier = { name: "Barrier", type: "maneuver", system: { unique: { libraryId: "barrier" } }, flags: {} };
    check("met with Barrier had, not without", [[barrier], []].map(items => T.prerequisiteMet({ type: "character", system: { skills: {} }, items }, file.prerequisites) === true), [true, false]);
    const focus = held("barrier-focus"), hurt = held("barrier-focus", { extra: { life: { value: 1 } } });
    hurt.system.prepareBaseData?.();
    hurt.system.prepareDerivedData();
    check("(1) Barrier Bubble given; (2) the Barrier Blow Profile; (3) 1(T) on Barrier's Wound; (4) the Wound's Critical Target below Injured alone; (5), (6) offered",
      [getTrait("barrier-focus-you-think-a-barrier-will-work").grantsUnique, allows(focus, "profile.barrierBlow"), sum(focus, "barrier.wound"), sum(focus, "criticalTarget.wound"),
       sum(hurt, "criticalTarget.wound"), allows(focus, "unique.freeOf.barrier"), allows(focus, "multiProfile.barrierBlow")], ["barrier-bubble", true, T4, 0, -1, true, true]);
    const { uniqueItemFrom } = await import(modUrl("unique.mjs"));
    const advancements = traitsOfKind("unique").filter(each => each.owner === "barrier-bubble");
    const made = uniqueItemFrom(getTrait("barrier-bubble"), advancements).system;
    check("Barrier Bubble: a Standard Maneuver, 1 Action, 8(T), free; its three Advancements at 7, 15 and 15 TP",
      [made.type, made.actionCost, made.kiCostPerTier, made.unique.tpCost, made.unique.bubble, made.unique.advancements.map(each => [each.name, each.tp]).sort()],
      ["standard", 1, 8, 0, true, [["Airtight Bubble", 7], ["Massive Bubble", 15], ["Solid Bubble", 15]]]);
    // Massive Bubble: Large for 2(bT), a Magnitude more for each 2(bT) - and what was not bought not asked.
    const UB = await import(modUrl("use-maneuver.mjs"));
    const { resourceCeiling, resourceDefinitions } = await import(modUrl("effects/traits.mjs"));
    const bubbler = (bought, answer) => ({ name: "Kid", uuid: "Actor.b", isOwner: true, system: { baseTierOfPower: 3 }, answer,
      items: { get: () => ({ system: { unique: { ...made.unique, advancements: made.unique.advancements.map(each => ({ ...each, bought: bought.includes(each.key) })) } } }) } });
    check("made without Massive Bubble: their Squares, nothing asked, airtight where bought",
      [await UB.askBubble(bubbler([]), { itemId: "i", name: "B" }), await UB.askBubble(bubbler(["airtight-bubble"]), { itemId: "i", name: "B" })],
      [{ extraKi: 0, magnitude: "", airtight: false }, { extraKi: 0, magnitude: "", airtight: true }]);
    check("its Barrier Life Points 5x the Might at the most", resourceCeiling(resourceDefinitions().protectivebubble, { system: { might: 7, effects: { slots: {} } } }), 35);
    // (5) Barrier without its Ki Point Cost, once an Encounter: asked, and not asked again.
    const MNF = await import(modUrl("maneuvers.mjs"));
    const beforeFree = { game: globalThis.game, apps: globalThis.foundry.applications };
    let offeredFree = 0, sayFree = "free"; const freed = {};
    globalThis.game = { ...(beforeFree.game ?? {}), combat: { id: "bf", round: 1, started: true } }; globalThis.game.user = { id: "gm", active: true, isGM: true };
    globalThis.game.users = Object.assign([globalThis.game.user], { activeGM: globalThis.game.user });
    globalThis.foundry.applications = { ...(beforeFree.apps ?? {}), api: { ...(beforeFree.apps?.api ?? {}), DialogV2: { wait: async () => { offeredFree++; return sayFree; } } } };
    const caster = { name: "Kid", uuid: "Actor.k", isOwner: true, testUserPermission: () => false, getFlag: (scope, key) => freed[key], items: { get: () => ({ system: { unique: { libraryId: "barrier" } } }) },
      system: { effects: { slots: { "unique.freeOf.barrier": true } }, ki: { value: 0 }, capacity: { left: 0, max: 0, spent: 0 } },
      update: async changes => { for (const [key, value] of Object.entries(changes)) freed[key.split(".").at(-1)] = value; } };
    const barrierUse = { name: "Barrier", itemId: "b", tags: ["uniqueAbility"] };
    const taken = await MNF.spendManeuverCost(caster, barrierUse, 10), mark = freed["freeUnique-barrier"];
    const second = await MNF.spendManeuverCost(caster, barrierUse, 10).catch(() => "asked no more"), times = offeredFree;
    globalThis.game.combat.id = "next"; const third = await MNF.spendManeuverCost(caster, barrierUse, 10);
    check("(5) had for nothing once an Encounter, asked - not again in it, and again in the next", [taken, mark, second === true, times, third], [true, "bf", false, 1, true]);
    globalThis.game = beforeFree.game; globalThis.foundry.applications = beforeFree.apps;
    const CB2 = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8"), UB2 = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
    check("wired: the Sphere's Ki with the cost and asked before anything is paid; the Damage and the Collision Damage at it; Barrier's Wound in its window and its roll; a free use given back",
      [UB2.includes("+ (Number(bubbling?.extraKi) || 0)"), UB2.indexOf("bubbling = await askBubble(actor, maneuver);") < UB2.indexOf("(Number(bubbling?.extraKi) || 0)"),
       CB2.includes("await bubbleTakes(target, settledDamage, fromUuidSync(attack.attackerUuid ?? \"\"))"), CB2.includes("await bubbleTakes(target, received);"),
       (CB2.match(/barrierParts\(/g) ?? []).length, CB2.includes("unset(`flags.${SCOPE}.freeUnique-${item.system.unique?.libraryId ?? \"\"}`)")], [true, true, true, true, 5, true]);
  }
  const grabbing = partner => held("grappler-awakening", { extra: { grapple: { partner, role: partner ? "grappler" : "" } } });
  check("Grappler: Grapple Checks always, Soak and Wound in a Grapple alone, and its three permissions",
    [["", "Actor.x"].map(partner => ["grapple.all", "soakValue", "wound"].map(key => sum(grabbing(partner), key))),
      ["brawler.grappleUnlimited", "exploit.grapple", "powerbomb.doubleMight"].map(key => allows(grabbing(""), key))],
    [[[T4, 0, 0], [T4, T4, T4]], [true, true, true]]);
  const CG = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("Powerbomb's doubled Might goes from the window to the attack, and the Grapple's follow-up knows what asked",
    [CG.includes("powerbomb = false, powerbombDouble = false"), CG.includes("powerbomb, powerbombDouble, areaFrom"),
      fs.readFileSync(path.join(ROOT, "module", "effects", "verbs.mjs"), "utf8").includes("grappleFollowUp: {\n    args: [0, 0],\n    wantsUse: true,".replaceAll("\n", CG.includes("\r\n") ? "\r\n" : "\n"))],
    [true, true, true]);
  const poacher = (flag = null, ki = undefined) => {
    const made = held("energy-poacher", { extra: ki === undefined ? {} : { ki: { value: ki } } });
    made.getFlag = (scope, key) => (key === "uniqueClashesWon") ? flag : undefined;
    made.system.prepareBaseData?.();
    made.system.prepareDerivedData();
    return made;
  };
  check("Energy Poacher: Surgency in the Round an Energy Drain's Clash was won, not another Round's nor another Unique Ability's",
    [null, { round: "c9:1", ids: ["energy-drain"] }, { round: "c9:0", ids: ["energy-drain"] }, { round: "c9:1", ids: ["mind-reading"] }]
      .map(flag => sum(poacher(flag), "surgency")), [0, 2 * T4, 0, 0]);
  const most = poacher().system.ki.max;
  check("and Combat Rolls with the Ki Points over half their Maximum - at half, not", [Math.floor(most / 2) + 1, Math.floor(most / 2)].map(ki => sum(poacher(null, ki), "strike")), [T4, 0]);
  check("Energy Drain given by its Trait, its four Advancements its own, the Passive Bonuses in their scripts",
    [getTrait("energy-poacher-energy-siphon").grantsUnique, traitsOfKind("unique").filter(each => each.owner === "energy-drain").map(each => each.id).sort(),
      getTrait("energy-drain").script.includes("allow maneuver.power-drain;"), getTrait("defensive-drain").script.includes("allow maneuver.attack-absorption;")],
    ["energy-drain", ["deep-drain", "defensive-drain", "multi-drain", "stress-eater"], true, true]);
  check("a Botch's window offers only what its `requires` lets apply to that roll, and an attack made Absolute by it is one from there on",
    [CX.includes("outcomeTriggers(actor, kind, context).length"), CX.includes("if (strike.madeAbsolute && !attack.absolute) {")], [true, true]);
  check("Energy Drain: its card's Wound Roll once, its Ki Points the target's, concluded once every Clash is done with",
    [CX.includes("!clash?.energyDrain?.won || clash.energyDrain.rolled"), CX.includes("await reduceKiPoints(target, total, { reason: clash.maneuverName })"),
      CX.includes("if ((now.done < now.of) || !now.won) return;")], [true, true, true]);
  const ruler = held("ruler-of-time"), bare = held("vengeful-god");
  check("Ruler of Time (2)(3): a Stress Bonus more, Maximum Ki a fifth more", [sum(ruler, "stressBonus"), ruler.system.ki.max > bare.system.ki.max], [1, true]);
  globalThis.game.combat = kept;

  // God of Time names every Unique Ability that has 'Time' in its name, a new one missing from it said here.
  const timed = traitsOfKind("unique").filter(each => !each.owner && /\btime\b/i.test(each.name ?? "")).map(each => each.id).sort();
  const listed = [...getTrait("divine-authority-actions-of-the-watcher").script.matchAll(/([a-z-]+)\.kiCost -= 2\(T\)/g)].map(m => m[1]);
  check("every Unique Ability with 'Time' in its name is in God of Time's list", [timed.length > 3, timed.filter(id => !listed.includes(id))], [true, []]);

  // The two Moments of theirs: known to the list, and fired where they happen.
  const MO = fs.readFileSync(path.join(ROOT, "module", "effects", "moments.mjs"), "utf8");
  check("counter-used and uses-counted are Moments, and fired", ["counter-used", "uses-counted"].map(key => [MO.includes(`key: "${key}"`),
    [CX, UX, MX].some(text => text.includes(`"${key}"`))]), [[true, true], [true, true]]);
  check("an Initiative Order decided for the Round is put back as the next begins, not as each turn ends",
    [CX.includes("[`flags.${SCOPE}.roundOrder`]: each.getFlag(SCOPE, \"roundOrder\") ??"),
      BX.includes('each.getFlag("dbu-ttrpg", "roundOrder").own ?? null, "flags.dbu-ttrpg.roundOrder": null')], [true, true]);
  // Every Maneuver a Transformation opens reaches the sheet: in the core list, or given by the Maneuver or Unique Ability it is of.
  const opened = files.filter(file => ["divine-authority", "ruler-of-time", "wings-of-time", "vengeful-god", "ascension", "otherworldly-class-up"].includes(file.id))
    .flatMap(file => T.traitFilesOf(file)).flatMap(trait => [...trait.script.matchAll(/allow maneuver\.([a-z-]+);/g)].map(m => m[1]));
  check("every Maneuver they open is a Core Rule one, so it is on the sheet", [opened.length > 6, opened.filter(id => getTrait(id)?.source !== "Core Rule")], [true, []]);
}

// --- Beyond God, Self-Restraint and All-Out Form (the user's, 2026-12-13) ---------------------------------------------------------
{
  const CX = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n");
  const kept = globalThis.game.combat;
  globalThis.game.combat = { started: true, id: "f1", round: 1 };
  // Every Form given, the first of them in use; Power Level 12: base Tier of Power 3.
  const held = (ids, { mastery = 0, power = 0, holding = 0, states = {}, conditions = {}, life = null } = {}) => {
    const all = ids.map((id, at) => transformation(id, { active: at === 0, mastery: at === 0 ? mastery : 0 }));
    const items = [...all, ...all.flatMap(item => T.traitFilesFor(T.transformationFile(item.system.transformationId)).map(t => traitItem(item, t.id))),
      // Everybody's Power Up and, at 2 Ranks of Concealment, Holding Back: their own effects.
      ...["power-up", "holding-back"].map(id => ({ id: `m${++ids}`, name: getTrait(id).name, type: "maneuver", uuid: `Actor.me.Item.m${ids}`,
        flags: { "dbu-ttrpg": { sourceId: id } }, system: { script: getTrait(id).script, tags: [] } }))];
    const parent = new ActorStub({}, { strict: false });
    parent.items = items;
    parent.items.get = id => items.find(item => item.id === id);
    for (const item of items) item.parent = parent;
    parent.uuid = "Actor.me";
    const resources = { ...(power ? { power: { stacks: power, max: 2 } } : {}), ...(holding ? { holdingback: { stacks: holding, max: 3 } } : {}) };
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), resources, states, conditions,
      ...(life === null ? {} : { life: { value: life } }) }, { parent, strict: false });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    if (life === null) { model.life.value = model.life.max; parent._dbuLifeMax = model.life.max; model.prepareBaseData?.(); model.prepareDerivedData(); }
    return parent;
  };
  const slotOf = (actor, key) => actor.system.effects.slots[key];
  const from = (actor, key, name) => (slotOf(actor, key)?.parts ?? []).filter(part => (part.source ?? part.sourceName) === name)
    .reduce((total, part) => total + part.value, 0);
  const bonuses = id => Object.fromEntries(Object.entries(T.bonusesOf(transformation(id))).map(([k, b]) => [k, T.bonusWritten(b)]));

  check("the five: their Line, Stage, Tier of Power and Stress Test Requirement",
    ["divine-acclimation", "god-like-state", "base-form", "restrained-form", "all-out-form"].map(id => { const f = T.transformationFile(id);
      return [f.subtype, f.line, f.stage, f.tier, f.stress].join(" "); }),
    ["alternate beyond-god 0 1+ 6", "alternate beyond-god 1 4+ 22", "alternate self-restraint 0 1+ 8", "alternate self-restraint 1 1+ 2",
      "alternate self-restraint 1 2+ 12"]);
  check("their Attribute Modifier Bonuses - Restrained Form's '*' read as 1(bT)", [bonuses("divine-acclimation"), bonuses("god-like-state"), bonuses("base-form"),
    bonuses("restrained-form"), bonuses("all-out-form")],
    [{}, { agility: "3(T)", force: "3(T)", tenacity: "3(T)", insight: "1(T)", magic: "3(T)" }, { insight: "1(T)" },
      { agility: "1(bT)", force: "1(bT)", tenacity: "1(bT)", insight: "1(bT)", magic: "1(bT)" },
      { agility: "1(T)", force: "1(T)", tenacity: "1(T)", insight: "1(T)", magic: "1(T)" }]);

  // Beyond God.
  const touch = "Touch of Divinity", combat = "Godly Combat";
  check("Divine Acclimation (2): AG/FO/TE/MA 1(T) at 2 stacks of Power, not at 1, not Insight",
    [[1, "agility"], [2, "agility"], [2, "force"], [2, "tenacity"], [2, "magic"], [2, "insight"]]
      .map(([power, key]) => from(held(["divine-acclimation"], { power }), `${key}.mod`, touch)), [0, 3, 3, 3, 3, 0]);
  const god = (states = {}, extra = {}) => held(["god-like-state", "divine-acclimation"], { states, ...extra });
  check("God-Like State: Divine Ki's 2(T) less and 2(T) on the Wound; Healthy, Combat Rolls 1(T) - below Bruised, not; its Null Stage's Trait with it",
    [slotOf(god(), "attack.divineKiCost")?.add, slotOf(god(), "wound.divineWager")?.add, from(god(), "strike", combat), from(god({}, { life: 1 }), "strike", combat),
      from(god({}, { power: 2 }), "agility.mod", touch), slotOf(god(), "superior.noExtraDamage")], [-6, 6, 3, 0, 3, true]);
  check("and in the Superior State: Wound Rolls and Soak Value 1(bT)", [from(god({ superior: 1 }), "wound", combat) - from(god(), "wound", combat),
    from(god({ superior: 1 }), "soakValue", combat), from(god(), "soakValue", combat)], [3, 3, 0]);
  const stone = (mastery, states) => ["condition.impaired", "condition.impediment"].map(key => slotOf(held(["god-like-state"], { mastery, states }), key) ?? null);
  check("Divine Stepping Stone (1): neither Impaired nor Impediment, Mastered and Superior alone", [stone(1, { superior: 1 }), stone(1, {}), stone(0, { superior: 1 })],
    [[false, false], [null, null], [null, null]]);
  const stepping = held(["god-like-state", "godly-powers"]);
  const without = held(["super-saiyan-1", "godly-powers"]);
  // At a Higher Scale, so of a higher Tier of Power Requirement.
  const step = actor => T.stressRequirementFor(actor, actor.items.find(item => item.system.transformationId === "godly-powers"), { scales: 1 }).rows
    .find(row => /Step-by-Step/.test(row.label))?.value;
  check("Divine Aura (1): from God-Like State into another Form with God Ki, Step-by-Step's 2 of one Line - without it, 1", [step(stepping), step(without)], [-2, -1]);
  const itsOwn = stepping.items.find(item => item.flags["dbu-ttrpg"]?.sourceId === "god-like-state-divine-aura");
  const into = T.resolveInto(stepping, "aspect:god-ki form tierOfThis", { sourceId: itsOwn.id });
  const low = held(["god-like-state", "super-saiyan-1"]);
  check("Divine Stepping Stone (2): only a Form with God Ki of its Tier of Power Requirement or higher", [into, T.intoOpen(stepping, into), T.intoOpen(low, into),
    T.intoOpen(stepping, "aspect:god-ki form tierAtLeast:9")], ["aspect:god-ki form tierAtLeast:4 not:god-like-state", true, false, false]);

  const { VERBS } = await import(modUrl("effects/verbs.mjs"));

  // All-Out Power (6): with no uses of the Power Up left it has none itself, so its Ki Points are not spent.
  const M2 = await import(modUrl("maneuvers.mjs"));
  const usedUp = used => M2.maneuverUsesLeft({ system: { usedManeuvers: used, effects: { slots: {} } }, items: [] }, M2.getManeuver("all-out-power-up"));
  check("the Instant Power Up needs a use of the Power Up", [usedUp([]), usedUp(["round:power-up", "round:power-up"])], [1, 0]);

  // Self-Restraint.
  const natural = "Natural Power", share = "Percentage of Power";
  check("Base Form: a Clash against you 1(T), Combat Rolls 1(T) with no Holding Back alone",
    [from(held(["base-form"]), "clash.defendingMightOrSave", natural), from(held(["base-form"]), "strike", natural), from(held(["base-form"], { holding: 1 }), "strike", natural)], [3, 3, 0]);
  const restrained = holding => held(["restrained-form", "base-form"], { holding });
  check("Restrained Form: each stack of Holding Back 1 off AG/FO/TE/MA, not Insight, and 1(T) - of the Tier left - off an attack's Ki",
    [1, 2].map(n => [from(restrained(n), "agility.mod", share), from(restrained(n), "insight.mod", share), slotOf(restrained(n), "attack.kiCost")?.add,
      restrained(n).system.tierOfPower]), [[-1, 0, -2, 2], [-2, 0, -2, 1]]);
  check("and Legend Realized doubled, carried to the Form entered next; none outside it", [slotOf(restrained(1), "legend.double"), slotOf(restrained(1), "legend.carried"),
    slotOf(held(["base-form", "restrained-form"]), "legend.double") ?? null], [true, true, null]);
  const warned = actor => T.aspectWarnings(actor, actor.items.find(item => item.system.transformationId === "restrained-form"));
  check("entered with no Holding Back: said", [warned(held(["base-form", "restrained-form"])), warned(held(["base-form", "restrained-form"], { holding: 1 }))],
    ["Restrained Form: only with a stack of Holding Back", ""]);
  check("leaving it for the Power Up or the Transformation: left before they are offered, its doubling read first and once an Encounter",
    [CX.indexOf("const legendDouble = (slots[\"legend.double\"] === true)") < CX.indexOf("await T.leaveTransformations(actor, [own.id]);"),
      CX.includes('&& (actor.getFlag?.(SCOPE, "legendCarried") !== (game.combat?.id ?? "none"));'),
      CX.includes("const both = ((double || narrative) ? 2 : 1) * (held ? 2 : 1);"),
      getTrait("restrained-form-unleash-your-power").constant, VERBS.leaveForPower.wantsUse], [true, true, true, 2, true]);

  // All-Out Form.
  const { resourceCeiling, resourceDefinitions } = await import(pathToFileURL(path.join(ROOT, "module", "effects", "traits.mjs")).href);
  const out = (extra = {}) => held(["all-out-form", "base-form"], extra);
  const itAll = "Unleash It All", focused = "All-Out Power", truth = "Truth of Power";
  const most = actor => resourceCeiling(resourceDefinitions().power, actor);
  check("All-Out Form: Combat Rolls 1(T), Max Capacity 1/4 more, no Holding Back; Superior, Natural Power once more",
    [from(out(), "strike", itAll), slotOf(out(), "capacity.maxFraction")?.add, resourceCeiling(resourceDefinitions().holdingback, out()),
      from(out({ states: { superior: 1 } }), "strike", itAll), from(out({ states: { superior: 1 } }), "clash.defendingMightOrSave", itAll)], [3, 0.25, 0, 6, 3]);
  check("Focused Power: Wound Rolls 1(T) and a Category of both dice a stack, none of Power Up's own Combat Rolls or Capacity, and no most",
    [from(out({ power: 3 }), "wound", focused), slotOf(out({ power: 3 }), "dice.extra.category")?.add, slotOf(out({ power: 3 }), "dice.greater.category")?.add,
      from(out({ power: 3 }), "strike", "Power Up"), slotOf(out({ power: 3 }), "capacity.maxFraction")?.add, most(out()), most(held(["base-form"]))], [9, 3, 3, 0, 0.25, 0, 2]);
  check("and out of it, Power is Power again", [from(held(["base-form", "all-out-form"], { power: 2 }), "strike", "Power Up"),
    slotOf(held(["base-form", "all-out-form"], { power: 2 }), "power.focused") ?? null], [6, null]);
  // All-Out Power (6): "you may spend 4(bT) Ki Points" - no Ki Point Cost, lowered by nothing (the owner's, 2027-01-01) but All-Out Acclimation (3), its own.
  const instantUp = (mastery, off) => { const a = out({ mastery }); if (off) a.system.effects.slots["maneuvers.kiCost"] = { add: -5 }; return M2.maneuverKiCost(M2.getManeuver("all-out-power-up"), null, a); };
  check("All-Out Power (6): 4(bT) Ki Points, nothing off them but 2M(bT) as it is Mastered", [[0, false], [0, true], [1, true], [2, true]].map(([m, off]) => instantUp(m, off)), [12, 12, 6, 0]);
  const aspects = mastery => T.aspectsOf(out({ mastery }).items[0]).map(aspect => `${aspect.id}${aspect.level ? ` ${aspect.level}` : ""}`).filter(each => !/^enhanced/.test(each)).sort();
  check("its Aspects as it is Mastered", [0, 1, 2].map(aspects), [["difficult 1", "draining 1", "exhausting", "straining"],
    ["difficult 1", "exhausting", "realization", "scaling 1"], ["difficult 1", "realization", "scaling 2"]]);
  check("the Masteries: 2M(bT) off its Power Up, no Fatigued; then 1(T) at 2 stacks, Superior's 2nd effect gone, Natural Power (3) every Round",
    [0, 1, 2].map(mastery => { const a = out({ mastery, power: 2 }); return [slotOf(a, "all-out-power-up.kiCost")?.add ?? 0, slotOf(a, "allOut.tireless") ?? null,
      from(a, "strike", truth), from(a, "soakValue", truth), slotOf(a, "superior.noExtraDamage") ?? null, slotOf(a, "extraPower.everyRound") ?? null]; }),
    [[0, null, 0, 0, null, null], [-6, true, 0, 0, null, null], [-12, true, 3, 3, true, true]]);
  check("Focused Power goes with it, and Fatigued only where its mark was", [getTrait("all-out-form-all-out-power").leavesResources,
    getTrait("all-out-superior-mark").script.includes("expires(fatigued, round);")], ["power", true]);
  globalThis.game.combat = kept;
}

// --- The Transformation Maneuver and its offers: what Beyond God and Self-Restraint's testing turned up (2026-12-14) ---------------
{
  const read = (...parts) => fs.readFileSync(path.join(ROOT, "module", ...parts), "utf8").replace(/\r\n/g, "\n");
  const holder = id => { const items = [transformation(id)]; items.get = key => items.find(item => item.id === key); return { items, system: {} }; };
  check("a Null Stage, your Normal State rather than a Form: no Legend Realized; Divine Ki full at every Encounter's start, whoever's, and not at its end (the owner's, 2026-12-22)",
    [["suppressed-divinity", "godly-powers", "kaioken"].map(id => T.isNullStage(T.transformationFile(id))),
      read("chat.mjs").includes("&& !T.isNullStage(T.fileOf(item)),"),
      read("combat.mjs").split("async function startEncounter(")[1].split("\n}")[0].includes('await actor.update({ "system.divineKi.filled": "" });'),
      read("combat.mjs").split("export async function endEncounterFor(")[1].split("\n}\n")[0].includes("divineKi.filled")],
    [[true, false, false], true, true, false]);

  const UX = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8").replace(/\r\n/g, "\n");
  const entering = UX.slice(UX.indexOf("if (maneuver.transforms) {"), UX.indexOf("const transformed = await postTransformation("));
  check("the Transformation Maneuver out of sequence pays no Action of its own, Long Transformation's alone", [
    entering.includes("if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);"), entering.includes("((outOfSequence ? 0 : Math.max(1, Number(actionsSpent) || 1)) + longLevel)")],
    [true, true]);

  // A verb that reads which effect called it gets it only where it says so: without it "This" was no Transformation, so Deep Red (6)'s
  // 6th Grade, Scalding Assault's and That Actually Hurt's offered nothing.
  const { VERBS } = await import(modUrl("effects/verbs.mjs"));
  const runtime = fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8").replace(/\r\n/g, "\n");
  const reads = runtime.split(/(?=\n    case ")/).filter(part => part.includes("call?.use")).map(part => /\n    case "(\w+)"/.exec(part)?.[1]).filter(Boolean);
  check("every verb that reads the effect calling it says it wants to know", [reads.length > 10, reads.filter(name => VERBS[name]?.wantsUse !== true)], [true, []]);

  const MRT = await import(modUrl("effects/moments-runtime.mjs"));
  const heldNow = await MRT.withOffersHeld(async () => { MRT.holdOffers(["one", "two"]); });
  check("buttons offered as a turn begins, kept for its card", [heldNow, MRT.holdOffers(["late"])], [["one", "two"], false]);
}

// --- Nothing in module/ or templates/ names one --------------------------------------------------------------------------------

const code = [];
for (const dir of ["module", "templates"]) {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => e.isDirectory() ? walk(path.join(d, e.name))
    : (/\.(mjs|hbs)$/.test(e.name) && code.push(fs.readFileSync(path.join(d, e.name), "utf8"))));
  walk(path.join(ROOT, dir));
}
const all = code.join("\n");
const named = files.map(file => file.id).filter(id => new RegExp(`["'\`]${id}["'\`]`).test(all));
check("no Transformation's id written in module/ or templates/", named, []);

// --- The index -----------------------------------------------------------------------------------------------------------------

const listed = JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8")).traits;
const disk = [];
for (const dir of ["transformations", "aspects"]) {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => e.isDirectory() ? walk(path.join(d, e.name))
    : (e.name.endsWith(".dbu") && disk.push(path.relative(TRAITS, path.join(d, e.name)).split(path.sep).join("/"))));
  walk(path.join(TRAITS, dir));
}
check("index.json names every file under transformations/ and aspects/, and no other there",
  [disk.filter(p => !listed.includes(p)), listed.filter(p => /^(transformations|aspects)\//.test(p) && !disk.includes(p))], [[], []]);

// --- Ancestral Super Saiyan (the owner's link, 2026-12-21): a Variant of Super Saiyan 1 ---------------------------------------------------
{
  const file = T.transformationFile("ancestral-super-saiyan");
  check("Ancestral Super Saiyan: a Saiyan's Alternate Form, a Variant of Super Saiyan 1 - Stage 1, Tier 2+, Stress 12, its Aspects and bonuses",
    [file.type, file.subtype, file.racial, file.variantOf, file.line, String(file.stage), file.tier, String(file.stress), file.prerequisites,
     T.parseAspects(file.aspects).map(aspect => aspect.id)],
    ["form", "alternate", "Saiyan", "super-saiyan-1", "super-saiyan", "1", "2+", "12", "Ancient Saiyan Factor",
     ["variant", "enhanced-save", "super-saiyan-form", "raging", "glowing", "light-dependent", "draining"]]);
  const traits = T.traitFilesFor(file).map(trait => trait.id);
  check("Ancestral Super Saiyan: Origin of the Warrior Race in S-Cells' place, its own Mastery Trait; Super Saiyan 1's others inherited",
    [traits.includes("ancestral-super-saiyan-origin-of-the-warrior-race"), traits.includes("super-saiyan-1-s-cells"),
     traits.includes("ancestral-super-saiyan-ancient-secrets-of-the-super-saiyan"), traits.includes("super-saiyan-1-golden-power")], [true, false, true, true]);
  const origin = getTrait("ancestral-super-saiyan-origin-of-the-warrior-race");
  const secrets = getTrait("ancestral-super-saiyan-ancient-secrets-of-the-super-saiyan");
  check("Origin of the Warrior Race: the Armored Aspect in the Undying State; its Power Up Instant; Undying on a Steadfast Check passed and with the Power Up",
    [origin.grantsAspectTo, origin.script.includes("allow maneuver.origin-of-the-warrior-race-power-up;"),
     origin.script.includes("[triggered/steadfast-passed, effect 4]\nenterState(undying, 1, next-turn);"),
     origin.script.includes("[triggered/power, 1/encounter, effect 5]\nenterState(undying, 1, start-of-next-turn);"),
     origin.script.includes("[triggered/steadfast-passed, 1/round, 3/encounter, effect 6]\ngainOneOf(battlebornstrike, battleborndodge, battlebornwound);")],
    ['This = Armored if inState("undying")', true, true, true, true]);
  check("Ancient Secrets: Draining lost, Superior as Raging, Undying's Combat Rolls given back, Superior for Golden Power; (5) left at 1 Life Point",
    [secrets.aspects, secrets.superiorAsRaging, secrets.script.includes("combatRolls += 1(T);"), secrets.script.includes("allow raging.superiorInstead;"),
     secrets.script.includes('[triggered/overkill-damage, 1/encounter, outOfSequence, chosen, effect 5]\nrequires inState("undying") && life.value > 0;\nallow damage.toOneLife;')],
    ["-Draining", true, true, true, true]);
  // Full Power Super Saiyan through it: its Prerequisite, and Pinnacle of Legacy's (the owner's question, 2026-12-21).
  const who = (...items) => ({ items, system: { race: "saiyan" } });
  const met = (id, mastery, text) => T.prerequisiteMet(who(transformation(id, { mastery })), text);
  check("a Variant's name counts as the original's for a Prerequisite: Ancestral Fully Mastered is a Fully Mastered Super Saiyan 1 - not the other way",
    [met("ancestral-super-saiyan", 1, "Fully Mastered Super Saiyan 1"), met("ancestral-super-saiyan", 0, "Fully Mastered Super Saiyan 1"),
     met("future-super-saiyan", 1, "Fully Mastered Super Saiyan 1"), met("ancestral-super-saiyan", 0, "Access to Super Saiyan 1"),
     met("ancestral-super-saiyan", 0, "Access to Ancestral Super Saiyan"), met("super-saiyan-1", 1, "Access to Ancestral Super Saiyan"),
     met("kaioken", 1, "Fully Mastered Super Saiyan 1")], [true, false, true, true, true, false, false]);
  check("either of two of that name will do: Super Saiyan 1 unmastered beside Ancestral Fully Mastered",
    T.prerequisiteMet(who(transformation("super-saiyan-1"), transformation("ancestral-super-saiyan", { mastery: 1 })), "Fully Mastered Super Saiyan 1"), true);
  const CHO = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("an overkill effect taken: left at 1 Life Point where its block allows damage.toOneLife, Out of Sequence on where it is one; halved otherwise",
    [CHO.includes('const leavesAtOne = entry => (entry?.program?.blocks?.[0]?.statements ?? []).some(statement => (statement.type === "forbid") && statement.allow && (statement.what === "damage.toOneLife"));'),
     CHO.includes("base = Math.max(0, Math.min(base, (Number(target.system.life?.value) || 0) - 1));"),
     CHO.includes("await requestActorUpdate(target, outOfSequenceGranted(1));")], [true, true, true]);
}

// --- Xeno Super Saiyan (the owner's link, 2026-12-21): a Variant of Super Saiyan 1 by the Class chosen for Class Up --------------------------
{
  const file = T.transformationFile("xeno-super-saiyan");
  check("Xeno Super Saiyan: a Saiyan's Alternate Form, a Variant of Super Saiyan 1 - Stage 1, Tier 2+, Stress 12, Class Up its Prerequisite",
    [file.type, file.subtype, file.racial, file.variantOf, file.line, String(file.stage), file.tier, String(file.stress), file.prerequisites,
     T.parseAspects(file.aspects).map(aspect => aspect.id)],
    ["form", "alternate", "Saiyan", "super-saiyan-1", "super-saiyan", "1", "2+", "12", "Class Up Awakening",
     ["variant", "enhanced-save", "super-saiyan-form", "raging", "glowing", "light-dependent", "draining", "power-high"]]);
  const traits = T.traitFilesFor(file).map(trait => trait.id);
  check("Xeno Super Saiyan: Super Saiyan Class in S-Cells' place, Golden Class its Mastery Trait, Golden Power inherited",
    [["xeno-super-saiyan-super-saiyan-class", "xeno-super-saiyan-golden-class", "super-saiyan-1-golden-power"].every(id => traits.includes(id)),
     traits.some(id => ["super-saiyan-1-s-cells", "super-saiyan-1-this-is-a-super-saiyan"].includes(id))], [true, false]);

  // A character in it, prepared: the Class chosen, Mastered or not, and what it comes to.
  const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
  const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
  const inXeno = ({ option, mastery = 0, power = 0, born = {}, awakenings = ["class-up"], active = true, extra = () => [] }) => {
    const form = transformation("xeno-super-saiyan", { active, mastery });
    const ups = awakenings.map(id => transformation(id, { stacks: 1 }));
    const selection = traitItem(ups[0], "class-up-class-selection");
    selection.system.chosen = [{ key: "option", value: `class-up-${option}`, label: option }];
    const items = [form, ...T.traitFilesFor(file).map(each => traitItem(form, each.id)), ...ups, selection, ...extra()];
    const parent = new ActorStub({}, { strict: false });
    parent.items = items;
    for (const item of items) item.parent = parent;
    parent.uuid = "Actor.xeno";
    const resources = { power: { stacks: power }, ...Object.fromEntries(Object.entries(born).map(([key, stacks]) => [`battleborn${key}`, { stacks }])) };
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 }, resources },
      { parent, strict: false });
    parent.system = model;
    for (let pass = 0; pass < 2; pass++) { model.prepareBaseData?.(); model.prepareDerivedData(); }
    return parent;
  };
  const T2 = inXeno({ option: "hero" }).system.tierOfPower, bT = inXeno({ option: "hero" }).system.baseTierOfPower;
  const added = (actor, slot, source) => (actor.system.effects.slots[slot]?.parts ?? []).filter(part => part.source === source).reduce((sum, part) => sum + part.value, 0);
  const CLASS = "Super Saiyan Class", GOLD = "Golden Class";
  check("Super Saiyan Class (1): Max Capacity 3(bT) for each Awakening with 'Class Up' in its name - Class Avatar is none",
    [["class-up"], ["class-up", "otherworldly-class-up"], ["class-up", "otherworldly-class-up", "god-class-up"], ["class-up", "class-avatar"]]
      .map(awakenings => added(inXeno({ option: "hero", awakenings }), "capacity.flat", CLASS)), [3 * bT, 6 * bT, 9 * bT, 3 * bT]);
  check("Super Saiyan Class (2): at 4 stacks of Battle Born, not 3 - the Extra Dice a Category higher, Surgency 2(T); (3) its Instant from 6",
    [3, 4, 6].map(strike => { const actor = inXeno({ option: "hero", born: { strike } });
      return [added(actor, "dice.extra.category", CLASS), added(actor, "surgency", CLASS), actor.system.effects.slots["maneuver.super-saiyan-class-choice"] === true]; }),
    [[0, 0, false], [1, 2 * T2, false], [1, 2 * T2, true]]);
  const four = options => { const actor = inXeno(options);
    return [added(actor, "strike", CLASS), added(actor, "soakValue", CLASS), added(actor, "wound", CLASS), added(actor, "dice.extra.wound.category", CLASS),
      added(actor, "dice.extra.category", GOLD), added(actor, "dice.extra.wound.category", GOLD), added(actor, "soakValue", GOLD),
      actor.system.effects.slots["regainExtraDice.fullSurgency"] === true]; };
  check("Super Saiyan Class (4) and Golden Class (4), Hero: 2+ stacks of Power, not 1; Golden Class once Mastered; another Class, none",
    [four({ option: "hero", power: 1, mastery: 1 }), four({ option: "hero", power: 2 }), four({ option: "hero", power: 2, mastery: 1 }), four({ option: "elite", power: 2 })],
    [[0, 0, 0, 0, 0, 0, 0, false], [T2, T2, T2, 0, 0, 0, 0, false], [T2, T2, T2, 0, 1, 0, 0, false], [0, 0, 0, 0, 0, 0, 0, false]]);
  check("(4), Berserker: 2+ stacks of Battle Born on the Wound, not elsewhere - its Extra Dice and 2(T); Golden Class a Category more and Soak 1(bT). Elite: the full Surgency",
    [four({ option: "berserker", born: { strike: 2, wound: 1 } }), four({ option: "berserker", born: { wound: 2 }, mastery: 1 }), four({ option: "elite", mastery: 1 })],
    [[0, 0, 0, 0, 0, 0, 0, false], [0, 0, 2 * T2, 1, 0, 1, bT, false], [0, 0, 0, 0, 0, 0, 0, true]]);
  // What counts as Battle Born counts toward "N+ stacks" of it (the owner's, 2026-12-21): Divine Battle Born, on the Wound, by Song of Hope.
  const withSong = () => { const god = transformation("super-saiyan-god"); return [god, traitItem(god, "super-saiyan-god-song-of-hope")]; };
  const divine = (stacks, strike, more = {}) => { const actor = inXeno({ option: "berserker", extra: more.song === false ? () => [] : withSong });
    actor.system.resources.divinebattleborn = { stacks, max: 3 };
    actor.system.resources.battlebornstrike = { stacks: strike, max: 2 };
    return actor; };
  const { transformationQuestion: ask } = await import(modUrl("aside.mjs"));
  const holds = (written, actor) => { const { errors } = compileEffects(`[passive]\nrequires ${written};\nstrike += 1;`);
    return errors?.length ? errors : ask("scriptCondition", actor, written); };
  const BB = '"battlebornstrike", "battleborndodge", "battlebornwound"';
  check("4+ stacks of Battle Born: 3 Divine and 1 of its own are 4 - not without Song of Hope, nor 3 in all; a stack named twice counted once",
    [holds(`stacksAtLeast(4, ${BB})`, divine(3, 1)), holds(`stacksAtLeast(4, ${BB})`, divine(3, 1, { song: false })), holds(`stacksAtLeast(4, ${BB})`, divine(2, 1)),
     holds(`stacksAtLeast(5, ${BB}, "divinebattleborn")`, divine(3, 1))], [true, false, false, false]);
  check("6+ by the sum, 2+ on the Wound: the same", [holds("max(0, battlebornstrike.stacks + battleborndodge.stacks + battlebornwound.stacks) >= 6", divine(3, 3)),
    holds("battlebornwound.stacks >= 2", divine(2, 0)), holds("battlebornwound.stacks >= 2", divine(1, 2))], [true, true, false]);
  check("its own stacks alone for a maximum (Saiyan Soul (2))",
    [holds(`ownStacksAtLeast(2, ${BB})`, divine(3, 1)), holds(`ownStacksAtLeast(2, ${BB})`, divine(0, 2)),
     /\bstacksAtLeast/.test(getTrait("saiyan-soul").script)], [false, true, false]);
  // And pays what costs a stack of it: "no estas obligado a usar stack of battle born" (the owner's, 2026-12-21) - chat.mjs, run.
  {
    const CHM = await import(modUrl("chat.mjs"));
    const born = (resources, stacksAlso = { battlebornwound: ["divinebattleborn", "power"] }) => {
      const flags = {};
      const actor = { name: "Goku", uuid: "Actor.pays", isOwner: true, items: [], getFlag: (scope, key) => flags[key],
        system: { stacksAlso, effects: { slots: {} }, resources: Object.fromEntries(Object.entries(resources).map(([key, stacks]) => [key, { stacks, max: 9 }])) } };
      actor.update = async changes => {
        if (changes["system.resources"]) actor.system.resources = JSON.parse(JSON.stringify(changes["system.resources"]));
        for (const [key, value] of Object.entries(changes)) {
          if (!key.startsWith("flags.")) continue;
          const name = key.split(".").at(-1).replace(/^-=/, "");
          if (Array.isArray(value)) flags[name] = value;
          else delete flags[name];
        }
        return actor;
      };
      return actor;
    };
    const left = actor => Object.fromEntries(Object.entries(actor.system.resources).map(([key, each]) => [key, each.stacks]));
    const all = { battlebornstrike: 1, battleborndodge: 2, power: 3, divinebattleborn: 2 };
    check("what may pay: its own first, then what counts as it; Power not without True Power",
      [CHM.battleBornPays(born(all)).map(each => each.value), CHM.battleBornPays(born(all, {})).map(each => each.value),
       CHM.battleBornTotal(born(all)), CHM.battleBornTotal(born(all, {}))],
      [["battlebornstrike", "battleborndodge", "divinebattleborn", "power"], ["battlebornstrike", "battleborndodge"], 8, 3]);
    check("each named by its Trait", CHM.battleBornPays(born(all)).find(each => each.value === "divinebattleborn").label, "Divine Battle Born (2)");
    const lost = async (resources, owed) => { const actor = born(resources); await CHM.loseBattleBorn(actor, owed); return left(actor); };
    check("lost: what was picked, then - none said, or none left of it - its own with the most, then what counts as it; nothing below none",
      [await lost(all, ["power"]), await lost(all, [""]), await lost({ power: 1, battlebornstrike: 1 }, ["power", "power"]), await lost({ power: 2 }, [""]),
       await lost({ power: 1 }, ["", ""])],
      [{ ...all, power: 2 }, { ...all, battleborndodge: 1 }, {}, { power: 1 }, {}]);
    const owing = born(all);
    await CHM.oweBattleBorn(owing, 2, "power");
    await CHM.oweBattleBorn(owing, 1);
    check("owed: each stack by what pays it, one effect's beside another's", owing.getFlag("dbu-ttrpg", "battleBornOwed"), ["power", "power", ""]);
    // Lost as the attack is concluded: its maker's and its target's - another player's through the GM.
    {
      const had = { game: globalThis.game, uuid: globalThis.fromUuidSync };
      const maker = Object.assign(born({ power: 2 }), { uuid: "Actor.maker" }), hit = Object.assign(born({ battlebornstrike: 2 }), { uuid: "Actor.hit" });
      const away = Object.assign(born({ battlebornstrike: 2 }), { uuid: "Actor.away", isOwner: false });
      const sent = [];
      globalThis.game = { user: { isGM: false }, users: { activeGM: { id: "gm" } }, socket: { emit: (channel, request) => sent.push(request) } };
      globalThis.fromUuidSync = uuid => ({ "Actor.maker": maker, "Actor.hit": hit, "Actor.away": away })[uuid] ?? null;
      try {
        await CHM.oweBattleBorn(maker, 1, "power");
        await CHM.oweBattleBorn(hit, 1);
        away.getFlag = () => [""];
        await CHM.settleOwedBattleBorn({ attackerUuid: "Actor.maker", targets: [{ uuid: "Actor.hit" }, { uuid: "Actor.away" }] });
        await CHM.settleOwedBattleBorn({ attackerUuid: "Actor.maker", targets: [{ uuid: "Actor.hit" }] });
      } finally { globalThis.game = had.game; globalThis.fromUuidSync = had.uuid; }
      check("owed, lost once as the attack is concluded - another player's asked of the GM", [left(maker), left(hit), left(away), sent],
        [{ power: 1 }, { battlebornstrike: 1 }, { battlebornstrike: 2 }, [{ type: "payOwedBattleBorn", actorUuid: "Actor.away" }]]);
    }
    const spent = born({ battlebornstrike: 1, power: 1, divinebattleborn: 1 });
    const offered = [];
    await CHM.spendBattleBorn(spent, "divine-battle-born", 2, { ask: async (who, title, options) => { offered.push(options.map(each => each.value));
      return (offered.length === 1) ? "power" : "battlebornstrike"; } });
    check("Ignited Crimson Flame (4): a Power and a Battle Born for a Divine one - the Divine itself offered too", [offered, left(spent)],
      [[["battlebornstrike", "divinebattleborn", "power"], ["battlebornstrike", "divinebattleborn"]], { divinebattleborn: 2 }]);
    const divineAlone = async answer => { const actor = born({ divinebattleborn: 3 }); let asked = 0;
      await CHM.spendBattleBorn(actor, "divine-battle-born", 2, { ask: async () => { asked += 1; return answer; } }); return [asked, left(actor)]; };
    check("Divine ones alone held: they may pay, but asked each time - not answered, none spent",
      [await divineAlone("divinebattleborn"), await divineAlone(null)], [[2, { divinebattleborn: 2 }], [1, { divinebattleborn: 3 }]]);
    const one = born({ power: 1 });
    await CHM.spendBattleBorn(one);
    check("a stack of Battle Born spent with Power alone held: the Power's", left(one), {});
    check("Ignited Crimson Flame (4), Ignited Divine Embers (4): offered with any 2 that count, Divine ones too - not at 3 Divine",
      ["super-saiyan-god-ignited-crimson-flame", "true-super-saiyan-god-ignited-divine-embers"].map(id => {
        const asks = /\[triggered\/power, 1\/round, effect 4\]\nrequires (.*);/.exec(getTrait(id).script)[1];
        return [divine(2, 0), divine(1, 1), divine(1, 0), divine(3, 2)].map(actor => holds(asks, actor)); }),
      Array(2).fill([true, true, false, false]));
  }
  const goldAspects = mastery => T.aspectsOf(...(actor => [actor.items[0], actor.items])(inXeno({ option: "hero", mastery }))).map(aspect => aspect.id);
  check("Golden Class (1): Draining and Power High lost once Mastered", [0, 1].map(mastery => ["draining", "power-high"].map(id => goldAspects(mastery).includes(id))),
    [[true, true], [false, false]]);

  // Greater Super Class (2): in Full Power Super Saiyan, Xeno not in use - effect 4 alone, Golden Class's not.
  const fullPower = inXeno({ option: "hero", power: 2, mastery: 1, active: false, born: { strike: 4 }, extra: () => {
    const full = transformation("full-power-super-saiyan", { active: true });
    return [full, traitItem(full, "full-power-super-saiyan-greater-super-class")];
  } });
  check("Greater Super Class (2): Super Saiyan Class (4) in Full Power Super Saiyan - not its (1) or (2), nor Golden Class",
    [added(fullPower, "strike", CLASS), added(fullPower, "capacity.flat", CLASS), added(fullPower, "surgency", CLASS), added(fullPower, "dice.extra.category", GOLD)], [T2, 0, 0, 0]);

  // Elite's Ki Surge: once a Round, the Class chosen; the roll and its Life Points (chat.mjs regainExtraDice, cut out and run).
  const surge = option => { const actor = inXeno({ option });
    const program = compileEffects(getTrait("xeno-super-saiyan-super-saiyan-class").script).program;
    const block = program.blocks.find(each => each.moment === "ki-surge");
    const scope = { data: actor.system, errors: [], context: {}, queue: [] };
    collect([{ program: { ...program, blocks: [block] }, priority: 4, sourceId: "c", sourceName: CLASS, level: 0, stacks: 1, armed: true, available: true }], "ki-surge", scope,
      { mode: "triggered" });
    return [block.budget, scope.queue.length, scope.errors.length]; };
  check("(4), Elite: a Ki Surge, once a Round - no other Class's", [surge("elite"), surge("hero")], [[{ round: 1 }, 1, 0], [{ round: 1 }, 0, 0]]);
  const CHX = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const at = CHX.indexOf("export async function regainExtraDice(");
  const rolled = [];
  class RollStub { constructor(formula, data) { this.formula = formula; this.total = 7 + data.surgency; } async evaluate() { return this; }
    async toMessage(said) { rolled.push([this.formula, said.flavor]); } }
  const regainExtraDice = new Function("Roll", "ChatMessage", "whisperTo", "regainPools", `${CHX.slice(at, CHX.indexOf("\n}\n", at) + 2).replace("export ", "")}; return regainExtraDice;`)(
    RollStub, { getSpeaker: () => ({}) }, () => [], (actor, life) => { actor.system.life.value = Math.min(actor.system.life.max, actor.system.life.value + life); });
  const healed = async (full, value) => { const actor = { system: { surgency: 11, life: { value, max: 100 }, dice: { extra: { formula: "1d6" } },
    effects: { slots: { "regainExtraDice.fullSurgency": full } } } }; await regainExtraDice(actor, 2, CLASS); return actor.system.life.value; };
  check("the roll said by the effect's own name - the queued call's, not the Moment's context",
    fs.readFileSync(path.join(ROOT, "module", "effects", "moments-runtime.mjs"), "utf8").includes("regainExtraDice(actor, Number(args[0]) || 1, call?.use?.name)"), true);
  check("the Tier of Power Extra Dice and 1/2 of the Surgency (rounded down) in Life Points, the whole of it with Golden Class, never past the Maximum",
    [await healed(false, 10), await healed(true, 10), await healed(true, 95), rolled.map(each => each.join(": "))],
    [22, 28, 100, ["1d6 + @surgency: Super Saiyan Class - 12 Life Points", "1d6 + @surgency: Super Saiyan Class - 18 Life Points", "1d6 + @surgency: Super Saiyan Class - 5 Life Points"]]);
}

// --- Half-Saiyan Heritage (the owner's link, 2026-12-21): a Greater Awakening of the Half-Saiyan Factor, by Warrior of Two Worlds' Option --
{
  const file = T.transformationFile("half-saiyan-heritage");
  check("Half-Saiyan Heritage: a Greater Mind Awakening for Saiyans, Tier 2+, one Stack; AG +1, FO +2, TE +1, MA +2",
    [file.type, file.subtype, file.origin, file.racial, file.tier, String(file.maxStacks), T.traitFilesFor(file).map(trait => trait.id)],
    ["awakening", "greater", "mind", "Saiyan", "2+", "1", ["half-saiyan-heritage-saiyan-inheritance"]]);
  const factorItem = (factor, name = "Warrior of Two Worlds") => ({ name, type: "racial", system: { factor }, flags: {} });
  const holds = (items, clause) => T.prerequisiteMet({ type: "character", system: { skills: {} }, items }, clause);
  check("its Prerequisite: a Factor Trait of the Half-Saiyan Factor, by the Factor's name - another Factor's, not",
    [holds([factorItem("half-saiyan")], "Half-Saiyan Factor Trait"), holds([factorItem("mutation")], "Half-Saiyan Factor Trait") === true,
     holds([], "Half-Saiyan Factor Trait") === true], [true, false, false]);

  const TRAIT = "half-saiyan-heritage-saiyan-inheritance", NAME = "Saiyan Inheritance";
  const { compile: compileEffects } = await import(modUrl("effects/parser.mjs"));
  const { collectReactive: collect } = await import(modUrl("effects/interpreter.mjs"));
  const heir = (option, { below = 0, states = {}, resources = {} } = {}) => {
    const row = transformation("half-saiyan-heritage", { stacks: 1 });
    const two = { id: `w${++ids}`, name: "Warrior of Two Worlds", type: "racial", uuid: `Actor.me.Item.w${ids}`, flags: { "dbu-ttrpg": { sourceId: "warrior-of-two-worlds" } },
      system: { factor: "half-saiyan", script: "", chosen: [{ key: "option", value: option, label: option }] } };
    const parent = new ActorStub({}, { strict: false });
    parent.items = [row, traitItem(row, TRAIT), two];
    for (const item of parent.items) item.parent = parent;
    Object.assign(parent, { uuid: "Actor.heir", name: "Gohan" });
    const model = new DBUCharacterData({ powerLevel: 12, progression: progressionTo(12), life: { value: 99999 }, ki: { value: 99999 }, states, resources }, { parent, strict: false });
    parent.system = model;
    for (let pass = 0; pass < 3; pass++) {
      if (pass) model.life.value = [model.life.max, Math.floor(model.life.max * 0.4), Math.floor(model.life.max * 0.2), 1][below];
      model.prepareBaseData?.();
      model.prepareDerivedData();
    }
    return parent;
  };
  const plain = heir("inherited-fury");
  const t = plain.system.tierOfPower;
  const added = (actor, slot) => (actor.system.effects.slots[slot]?.parts ?? []).filter(part => part.source === NAME).reduce((sum, part) => sum + part.value, 0);
  check("(2) Surgency 2(T) at 4 stacks of Battle Born, not 3; (3) the replaced Racial Trait back",
    [added(heir("inherited-fury", { resources: { battlebornstrike: { stacks: 3 } } }), "surgency"), added(heir("inherited-fury", { resources: { battlebornstrike: { stacks: 4 } } }), "surgency"),
     plain.system.effects.slots["restoreReplaced.half-saiyan"]], [0, 2 * t, true]);
  const passives = actor => ["soakValue", "unique.technical.tpCost", "unique.magical.tpCost", "unique.kiCost", "targeted.counterGuard"].map(slot => added(actor, slot));
  check("(4) by the Option: Fury's Soak 2(T) while Raging alone; Creativity's TP 3 and Ki 1(T) less; Freedom's 2(T); Aggression and Resolve none passive",
    [passives(plain), passives(heir("inherited-fury", { states: { raging: 1 } })), passives(heir("inherited-creativity", { states: { raging: 1 } })),
     passives(heir("inherited-freedom")), passives(heir("inherited-aggression")), passives(heir("inherited-resolve"))],
    [[0, 0, 0, 0, 0], [2 * t, 0, 0, 0, 0], [0, -3, -3, -t, 0], [0, 0, 0, 0, 2 * t], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]);

  const { program, errors } = compileEffects(getTrait(TRAIT).script);
  const run = (actor, moment, context = {}) => {
    const block = program.blocks.find(each => each.moment === moment);
    const scope = { data: actor.system, errors: [], context, queue: [] };
    const { slots } = collect([{ program: { ...program, blocks: [block] }, priority: 4, sourceId: TRAIT, sourceName: NAME, level: 0, stacks: 1, armed: true,
      available: true }], moment, scope, { mode: "triggered" });
    return { slots, queue: scope.queue.map(call => call.verb), errors: scope.errors, budget: block.budget };
  };
  const depth = below => heir("inherited-resolve", { below }).system.threshold.depth;
  check("(1) the Power Up below Injured, once an Encounter: a stack of Battle Born - not at Bruised",
    [errors, [1, 2].map(depth), run(heir("inherited-fury", { below: 1 }), "power").queue, run(heir("inherited-fury", { below: 2 }), "power").queue,
     run(plain, "power").budget], [[], [1, 2], [], ["gainOneOf"], { encounter: 1 }]);
  const resolve = (option, below) => { const { slots } = run(heir(option, { below }), "declare-maneuver", { attackingManeuver: true, maneuver: { attacking: true } });
    return [Number(slots["attack.strikeAdd"]?.add) || 0, Number(slots["attack.woundAdd"]?.add) || 0]; };
  check("Inherited Resolve: Strike and Wound 1(T) a Health Threshold below, on an Attacking Maneuver - none Healthy, no other Option's",
    [resolve("inherited-resolve", 0), resolve("inherited-resolve", 1), resolve("inherited-resolve", 3), resolve("inherited-fury", 3)], [[0, 0], [t, t], [3 * t, 3 * t], [0, 0]]);
  const hadUuid = globalThis.fromUuidSync;
  const hit = (option, below, theirs) => {
    globalThis.fromUuidSync = uuid => (uuid === "Actor.foe") ? { system: { threshold: { depth: theirs } } } : null;
    try { return Number(run(heir(option, { below }), "being-hit", { attackerUuid: "Actor.foe" }).slots["damageReduction.whileHit"]?.add) || 0; } finally { globalThis.fromUuidSync = hadUuid; }
  };
  check("Inherited Aggression: Damage Reduction 1(T) for each Health Threshold the attacker is lower - none level with you or above, no other Option's",
    [hit("inherited-aggression", 0, 3), hit("inherited-aggression", 1, 3), hit("inherited-aggression", 2, 2), hit("inherited-aggression", 2, 1), hit("inherited-fury", 0, 3)],
    [3 * t, 2 * t, 0, 0, 0]);

  // Being hit, carried out: ticked in Apply effects it is for this attack (2026-12-21: it stood armed for the next hit, and
  // what gives Life Points never gave them); a Strike rolled again to a hit brings all of it.
  {
    const CHM = await import(modUrl("chat.mjs"));
    const { reactiveFor: answersOf } = await import(modUrl("effects/registry.mjs"));
    const CHO2 = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
    const had = { game: globalThis.game, uuid: globalThis.fromUuidSync, chat: globalThis.ChatMessage };
    const made = (option, traits, { below = 0 } = {}) => {
      const actor = heir(option, { below });
      actor.items.push(...traits.flatMap(([form, id]) => { const row = transformation(form, { active: true, stacks: 1 }); return [row, traitItem(row, id)]; }));
      for (const item of actor.items) item.parent = actor;
      actor.system.prepareBaseData?.();
      actor.system.prepareDerivedData();
      Object.assign(actor, { isOwner: true, getFlag: () => undefined });
      actor.system.life = { value: 50, max: 100, ceiling: 100 };
      actor.system.armedTalents = [];
      actor.system.talentUses = { round: [], encounter: [] };
      actor.update = async changes => {
        for (const [key, value] of Object.entries(changes)) {
          const [root, ...rest] = key.split(".");
          if (root !== "system") continue;
          let at = actor.system;
          for (const step of rest.slice(0, -1)) at = at[step];
          at[rest.at(-1)] = value;
        }
        return actor;
      };
      return actor;
    };
    const cardFor = (actor, line = {}) => {
      const message = { id: "hitcard", isAuthor: true, attack: { attackerUuid: "Actor.foe", damageCategory: "direct", damageCategoryShift: 0,
        targets: [{ uuid: actor.uuid }], result: { strike: { total: 20 }, targets: [{ uuid: actor.uuid, hit: true, defense: "dodge", categoryShift: 0, ...line }] } },
        getFlag(scope, key) { return (key === "attack") ? this.attack : undefined; }, async setFlag(scope, key, value) { this.attack = value; } };
      const foe = { uuid: "Actor.foe", name: "Foe", items: [], system: { threshold: { depth: 3 }, might: 9 }, getFlag: () => undefined };
      globalThis.game = { ...(had.game ?? {}), user: { isGM: true }, users: { activeGM: null }, messages: { get: () => message }, actors: [], combat: null };
      globalThis.fromUuidSync = uuid => ({ "Actor.foe": foe, [actor.uuid]: actor })[uuid] ?? null;
      globalThis.ChatMessage = { create: async () => null, getSpeaker: () => ({}) };
      return message;
    };
    const blockOf = (actor, id) => answersOf(actor).find(entry => (entry.program.blocks[0].moment === "being-hit")
      && (entry.sourceId === actor.items.find(item => item.flags?.["dbu-ttrpg"]?.sourceId === id)?.id))?.blockId;
    const GOLD_POWER = ["super-saiyan-1", "super-saiyan-1-golden-power"], MANIA = ["super-majin", "super-majin-majin-mania"];
    try {
      const actor = made("inherited-aggression", [GOLD_POWER, MANIA], { below: 2 });
      const ids = [TRAIT, GOLD_POWER[1], MANIA[1]].map(id => blockOf(actor, id));
      actor.system.armedTalents = [...ids];
      const message = cardFor(actor);
      await CHM.settleTickedHit(message, actor, ids);
      const line = message.attack.result.targets[0];
      check("ticked in Apply effects: Inherited Aggression's Damage Reduction, Golden Power (2)'s Category one down and Majin Mania (6)'s Life Points on this "
        + "very hit; each used, none left armed for the next",
        [ids.every(Boolean), line.whileHitReduction, line.whileHitLabel, line.categoryShift, line.damageCategory, actor.system.life.value > 50,
         actor.system.armedTalents, [...actor.system.talentUses.round].sort()],
        [true, t, NAME, -1, "standard", true, [], [...ids].sort()]);

      // Armed already as a miss is made a hit: its Category and its Life Points on that line, once - and not a second time on a line answered already.
      const own = made("inherited-fury", [GOLD_POWER, MANIA], { below: 2 });
      const armed = [GOLD_POWER[1], MANIA[1]].map(id => blockOf(own, id));
      own.system.armedTalents = [...armed];
      const second = cardFor(own, { hit: false });
      const first = await CHM.becomesHit(second.attack, second.attack.result.targets[0], own);
      const lifeAfter = own.system.life.value;
      const again = await CHM.becomesHit(second.attack, second.attack.result.targets[0], own);
      check("a miss made a hit: the Category one down and the Life Points, each used once - not on the next hit; a line answered already, not twice",
        [first.damageCategory, first.beingHitAsked, lifeAfter > 50, [...own.system.talentUses.round].sort(), own.system.armedTalents, again.damageCategory,
         own.system.life.value === lifeAfter, await CHM.becomesHit(second.attack, { ...second.attack.result.targets[0], ...first, hit: false }, own)],
        ["standard", true, true, [...armed].sort(), [], "direct", true, {}]);
      // Declared out of sequence as in it (use-maneuver.mjs declarationTaken, one for both): Inherited Resolve ticked in the window of a Cross
      // Counter's Basic Attack, Kaioken's Crimson Sacrifice (4) by itself - none of it was, but in sequence.
      const UMM = await import(modUrl("use-maneuver.mjs"));
      const fighter = made("inherited-resolve", [["kaioken", "kaioken-crimson-sacrifice"]], { below: 2 });
      cardFor(fighter);
      const resolveId = answersOf(fighter).find(entry => (entry.program.blocks[0].moment === "declare-maneuver") && (entry.sourceName === NAME))?.blockId;
      const basic = { id: "basic-attack", name: "Basic Attack", attacking: true, tags: [] };
      const taken = await UMM.declarationTaken(fighter, basic, fighter, { profile: "simple", foundation: "physical", advantages: [], kiWager: 0,
        windowPicks: { asked: { [`trigger-${resolveId}`]: true } } });
      check("an Attacking Maneuver's declaration, whichever way it is made: Inherited Resolve's Strike and Wound, Crimson Sacrifice (4)'s Life Points lost",
        [taken.declared.momentStrike, taken.declared.momentWound?.value, fighter.system.life.value < 50, fighter.system.talentUses.round.includes(resolveId)],
        [{ value: 2 * t, source: NAME }, 2 * t, true, true]);
      check("wired: the attack an offer makes takes it - not a Reflect's, and once",
        [CHO2.includes("const attackDeclared = Boolean(declared && maneuver.attacking && !reflecting);"), CHO2.includes(".declarationTaken(actor, maneuver, target, declared, { actionsSpent: heldActions });"),
         CHO2.includes("const declaredSlots = attackDeclared ? gainedSlots[0] : (await fireMoment(")], [true, true, true]);
      // Energy Charges for stacks of Battle Born (Saiyans Are a True Warrior Race (7)) in the attack window: what they are paid with first, a row
      // under their number where more than one kind could pay - one kind, none; and what was picked is what is owed.
      const elite = made("inherited-fury", [["saiyan-elite", "saiyan-elite-saiyans-are-a-true-warrior-race"]]);
      cardFor(elite);
      const probed = async resources => {
        elite.system.resources = Object.fromEntries(Object.entries(resources).map(([key, stacks]) => [key, { stacks, max: 9 }]));
        elite.system.stacksAlso = { battlebornwound: ["divinebattleborn"] };
        const probe = [];
        await CHM.answerDeclare(elite, { probe, attackingManeuver: true, maneuver: { id: "x", name: "X", attacking: true, signature: true, tags: ["signature"] }, targets: [] });
        return probe.filter(row => /^battleBorn(Pays)?-/.test(row.key)).map(row => [row.key.replace(/-.*$/, ""), row.kind, row.max ?? row.options.map(each => each.value)]);
      };
      check("Battle Born's Energy Charges in the attack window: counted with Divine Battle Born, and what pays first where more than one kind could",
        [await probed({ battlebornstrike: 2, divinebattleborn: 3 }), await probed({ battlebornstrike: 2 })],
        [[["battleBorn", "amount", 2], ["battleBornPays", "choice", ["battlebornstrike", "divinebattleborn"]]], [["battleBorn", "amount", 1]]]);
      check("its number the Charges there may be, 3 at the most - not the stacks held", (await probed({ battlebornstrike: 9 }))[0], ["battleBorn", "amount", 3]);
      await probed({ battlebornstrike: 2, divinebattleborn: 3 });
      let owedNow = null;
      elite.update = async changes => { owedNow = changes["flags.dbu-ttrpg.battleBornOwed"] ?? owedNow; return elite; };
      const chargesHad = await CHM.battleBornCharges(elite, { "battleBornCharges.per": { set: 2 }, "battleBornCharges.max": { set: 3 } }, 2, "divinebattleborn");
      check("and so owed: 2 a Charge, by what was picked", [chargesHad, owedNow], [2, Array(4).fill("divinebattleborn")]);
      const prone = made("inherited-fury", []);
      prone.system.conditions = { ...(prone.system.conditions ?? {}), prone: 1 };
      prone.system.prepareDerivedData();
      const third = cardFor(prone, { hit: false });
      check("and Prone's Category one up, that a Strike rolled again to a hit left out", (await CHM.becomesHit(third.attack, third.attack.result.targets[0], prone)).damageCategory, "lethal");
    } finally {
      globalThis.game = had.game; globalThis.fromUuidSync = had.uuid; globalThis.ChatMessage = had.chat;
    }
  }

  // A Choice effect by another Trait's Option shows what goes with the one chosen, not the whole list: on the sheet and on hover.
  {
    const R = await import(modUrl("racial.mjs"));
    const { allTraits: everyTrait } = await import(modUrl("effects/traits.mjs"));
    const free = heir("inherited-freedom");
    const line = R.effectLineOf(free.items[1], 4);
    const shown = R.racialTraitLines(free.items[1]).map(each => each.html).filter(html => /Inherited (Fury|Aggression|Creativity|Freedom|Resolve) \[/.test(html));
    check("Saiyan Inheritance (4): the chosen Option's line alone", [line.includes("Inherited Freedom [Triggered]"), line.includes("Inherited Fury"), shown.length], [true, false, 1]);
    const named = everyTrait().filter(trait => trait.id).flatMap(trait => [...new Set([...String(trait.text ?? "").matchAll(/^\s*\(\d+\)-\[Choice\]: Depending on your choice for the Option effect of ([^,\n]+),/gm)]
      .map(found => found[1].trim()))].map(name => ({ trait, name }))).filter(({ trait, name }) => (trait.kind !== "transformations" || trait.slot) && (name !== "this Trait") && (name !== trait.name));
    check("every Trait with one names the Trait whose Option it reads (`choiceOf`) - but where it has Options of its own that follow that one (`optionsFollow`)",
      [named.length >= 11, named.filter(({ trait, name }) => !trait.optionsFollow && (getTrait(trait.choiceOf ?? "")?.name !== name)).map(({ trait }) => trait.id)], [true, []]);
    const watcher = traitItem(transformation("otherworldly-class-up", { stacks: 1 }), "otherworldly-class-up-class-of-the-watcher");
    watcher.parent = { items: [watcher, { flags: { "dbu-ttrpg": { sourceId: "class-up-class-selection" } }, system: { chosen: [{ key: "option", value: "class-up-hero" }] } }] };
    const effects = [...String(getTrait("otherworldly-class-up-class-of-the-watcher").text).matchAll(/\((\d+)\)-\[Choice\]/g)].map(found => Number(found[1]));
    check("two Choice effects of one Trait: each its own line", effects.map(n => (R.effectLineOf(watcher, n).match(/Hero \[/g) ?? []).length), effects.map(() => 1));
  }

  // Inherited Freedom in Declare Defense: its box, its price, and what it puts on the attack (chat.mjs, cut out and run).
  const CH = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  const cut = name => { const at = CH.search(new RegExp(`(async )?function ${name}\\(`)); return CH.slice(at, CH.indexOf("\n}\n", at) + 2); };
  const paid = [];
  let counters = 1;
  const { counterGuardOption, payCounterGuard, counterGuardParts, balancedParts } = new Function("SCOPE", "ATTACK_FLAG", "requestEdit", "spendActions", "slotEffectLine", "Handlebars",
    `${["counterGuardOf", "counterGuardOption", "payCounterGuard", "counterGuardParts", "balancedParts"].map(cut).join("\n").replaceAll("answersDenied(attack, actor)", "false").replace('const { spendActions } = await import("./combat.mjs");', "")}
     return { counterGuardOption, payCounterGuard, counterGuardParts, balancedParts };`)("dbu-ttrpg", "attack", async (message, edit) => { message.attack = edit.attack; },
    async (actor, amount, kind) => { paid.push([amount, kind]); return counters-- > 0; }, () => "", { escapeExpression: text => String(text) });
  const card = { attack: { attackerUuid: "Actor.foe", balanced: [{ uuid: "Actor.heir", value: 3 }] }, getFlag() { return this.attack; } };
  const free = Object.assign(heir("inherited-freedom"), { id: "heir" });
  const box = counterGuardOption(free, card.attack, true);
  await payCounterGuard(card, free);
  const again = counterGuardOption(free, card.attack, true);
  check("Inherited Freedom: a box for one targeted - not for another Option, not once taken; a Counter Action paid",
    [box.includes('name="counterGuard-heir"') && box.includes(`data-per="${2 * t}"`), counterGuardOption(plain, card.attack, true), counterGuardOption(free, card.attack, false), again, paid],
    [true, "", "", "", [[1, "counter"]]]);
  check("2(T) on the Combat Rolls that answer it and on the Soak - once each, beside Balanced Defender's; another's not",
    [counterGuardParts(free, card.attack).map(part => part.value), balancedParts(free, card.attack, "Soak").map(part => part.value),
     balancedParts(free, card.attack, "Defense Value").map(part => part.value), counterGuardParts({ uuid: "Actor.other" }, card.attack)],
    [[2 * t], [3, 2 * t], [3], []]);
  const broke = { attack: { attackerUuid: "Actor.foe" }, getFlag() { return this.attack; } };
  await payCounterGuard(broke, free);
  check("no Counter Action left: nothing put on it", broke.attack.balanced ?? null, null);
  // Power of Evil (3) and Controlled Dark Ki (6) in Declare Defense (the owner's, 2027-01-02): their rows, what they spend, what they leave on the attack.
  {
    const spentOn = [], flags = {};
    const evil = new Function("SCOPE", "ATTACK_FLAG", "requestEdit", "requestActorUpdate", "setResource", "slotEffectLine", "slotSource", "Handlebars", "roundKey",
      `${["evilGuardOf", "evilGuardOption", "payEvilGuard", "evilGuardSteps", "readEvilGuard", "carriedMarks"].map(cut).join("\n").replaceAll("answersDenied(attack, actor)", "Boolean(attack.denied)")}
       ${CH.slice(CH.indexOf("const evilLowers ="), CH.indexOf(";", CH.indexOf("const evilLowers =")) + 1)}
       return { evilGuardOption, payEvilGuard, evilGuardSteps, readEvilGuard, carriedMarks };`)("dbu-ttrpg", "attack", async (message, edit) => { message.attack = edit.attack; },
      async (actor, changes) => { Object.assign(flags, { evilReductionRound: changes["flags.dbu-ttrpg.evilReductionRound"] }); },
      async (actor, name, stacks) => { spentOn.push(actor.system.resources[name].stacks - stacks); actor.system.resources[name].stacks = stacks; }, () => "", () => "Controlled Dark Ki",
      { escapeExpression: text => String(text) }, () => "none:0");
    const dark = (stacks, slots = { "evilPoints.onReduction": true, "evilPoints.reductionCategory": true }) => ({ id: "dk", uuid: "Actor.dk", getFlag: (scope, key) => flags[key],
      system: { baseTierOfPower: 2, resources: { evilpoints: { stacks } }, effects: { slots } } });
    const at = { attackerUuid: "Actor.foe" };
    const rows = (who, on = at, answering = true) => { const html = evil.evilGuardOption(who, on, answering);
      return [/name="evilGuard-dk" min="0" max="(\d+)"/.exec(html)?.[1] ?? null, /data-evil-lowers="(\d+)"/.exec(html)?.[1] ?? null]; };
    check("Power of Evil (3): up to 5(bT) Evil Points, the Category from 5(bT); none for its maker, one already rolled, one that lets nothing answer, without the Trait",
      [rows(dark(14)), rows(dark(6)), rows(dark(14, { "evilPoints.onReduction": true })), rows(dark(14), { attackerUuid: "Actor.dk" }), rows(dark(14), at, false),
       rows(dark(14), { ...at, denied: true }), rows(dark(14, {})), rows(dark(0))],
      [["10", "10"], ["6", null], ["10", null], [null, null], [null, null], [null, null], [null, null], [null, null]]);
    const pay = async (stacks, amount, lower, already = {}) => { const who = dark(stacks), on = { attack: { ...at, ...already }, getFlag() { return this.attack; } };
      await evil.payEvilGuard(on, who, amount, lower); return [who.system.resources.evilpoints.stacks, (on.attack.balanced ?? []).map(entry => [entry.value, entry.only, entry.lowers ?? 0]), evil.evilGuardSteps(on.attack, "Actor.dk"), on.attack]; };
    const nine = await pay(14, 9, true), ten = await pay(14, 99, true), again = await pay(14, 10, true);
    check("... spent hit or not, as much Damage Reduction; the Category only from 5(bT), once a Round; not once the Strike is rolled, nor twice on one attack",
      [nine.slice(0, 3), ten.slice(0, 3), again.slice(0, 3), (await pay(14, 5, false, { result: {} })).slice(0, 3), (await pay(4, 4, false, { balanced: ten[3].balanced }))[0]],
      [[5, [[9, "Damage Reduction", 0]], 0], [4, [[10, "Damage Reduction", 1]], 1], [4, [[10, "Damage Reduction", 0]], 0], [14, [], 0], 4]);
    check("... for the duration of that attack: on what they make in answer too, its Category on that one alone",
      [evil.carriedMarks(ten[3]).balanced.map(entry => entry.value), evil.evilGuardSteps(evil.carriedMarks(ten[3]), "Actor.dk")], [[10], 0]);
    const window = (value, ticked) => { const box = { checked: ticked }, row = { dataset: { evilLowers: "10" }, hidden: true, querySelector: () => box };
      return evil.readEvilGuard({ querySelector: what => what.startsWith("[data") ? row : { max: "12", value } }, "dk"); };
    check("... read off the window: the box only from the Evil Points it asks for", [window("10", true), window("9", true), window("99", false)],
      [{ evilGuard: 10, evilLower: true }, { evilGuard: 9, evilLower: false }, { evilGuard: 12, evilLower: false }]);
    check("wired: kept in the answer, carried out with it, its step in the Damage Category, both in the window's Direct Hit and Guard",
      [CH.includes("await payEvilGuard(message, choice.actor, choice.evilGuard, choice.evilLower);"), CH.includes("evilGuard: Number(choice.evilGuard) || 0, evilLower: Boolean(choice.evilLower),"),
       CH.includes("+ stepsOn(attack, -evilGuardSteps(attack, uuid))"), CH.includes("roll.damageWith(key, balanced, steps, evilGuard)"), CH.includes("roll.damageGuarded(key, balanced, steps, evilGuard)")],
      Array(5).fill(true));
  }
  // Stacks and Divine Ki spent on a roll, typed in its window (the owner's, 2027-01-03): Mad Dog Attack (6)(7), Chosen by the Speed (3), Divine Energy (2).
  {
    const set = [], flags = {};
    let asked = 0;
    const foe = { uuid: "Actor.foe" }, W = new Function("SCOPE", "ATTACK_FLAG", "requestEdit", "requestActorUpdate", "setResource", "slotEffectLine", "Handlebars", "roundKey", "answersDenied",
      "areOpponents", "fromUuidSync", "askPlayerAmount",
      `${CH.slice(CH.indexOf("const DODGE_STACKS ="), CH.indexOf("]);", CH.indexOf("const DODGE_STACKS =")) + 3)}
       ${["dodgeStacksOf", "dodgeStackRows", "readDodgeStacks", "payDodgeStacks", "dodgeStackParts", "ferocityOnWound", "topplingPart", "divineRollMost", "divineRollRow", "readDivineRoll"].map(cut).join("\n")}
       return { dodgeStacksOf, dodgeStackRows, readDodgeStacks, payDodgeStacks, dodgeStackParts, ferocityOnWound, topplingPart, divineRollMost, divineRollRow, readDivineRoll };`)("dbu-ttrpg", "attack",
      async (message, edit) => { message.attack = edit.attack; }, async (who, changes) => { Object.assign(flags, { ferocityWoundRound: changes["flags.dbu-ttrpg.ferocityWoundRound"] }); },
      async (who, name, stacks) => { set.push([name, stacks]); who.system.resources[name].stacks = stacks; }, () => "", { escapeExpression: text => String(text) }, () => "none:0",
      attack => Boolean(attack.denied), one => !one.ally, uuid => ((uuid === "Actor.ally") ? { uuid, ally: true } : foe), async () => { asked++; return 2; });
    const who = (slots, resources = {}, more = {}) => ({ id: "w", uuid: "Actor.w", getFlag: (scope, key) => flags[key], system: { tierOfPower: 3, baseTierOfPower: 2, resources, effects: { slots }, ...more } });
    const both = () => who({ "stacksOnRoll.ferocityDodge": true, "stacksOnRoll.speedBlitz": true }, { ferocity: { stacks: 3 }, speedblitz: { stacks: 2 } });
    const at = { attackerUuid: "Actor.foe" }, open = (actor, attack = at) => W.dodgeStacksOf(actor, attack).map(entry => [entry.resource, entry.most, entry.each]);
    check("Mad Dog Attack (6) and Chosen by the Speed (3) as one is targeted: Ferocity 1(T) each, one Speed Blitz for 2(T); Ferocity against an Opponent alone; none for the attacker, nor where nothing may answer",
      [open(both()), open(both(), { attackerUuid: "Actor.ally" }), open(both(), { attackerUuid: "Actor.w" }), open(both(), { ...at, denied: true }), open(who({}, { ferocity: { stacks: 3 } }))],
      [[["ferocity", 3, 3], ["speedblitz", 1, 6]], [["speedblitz", 1, 6]], [], [], []]);
    const rows = W.dodgeStackRows(both(), at, true);
    check("... a number for the one, a box for the other, with an answer that is a Dodge alone", [(rows.match(/type="number"/g) ?? []).length, (rows.match(/type="checkbox"/g) ?? []).length,
      (rows.match(/data-roll-slots="dodge"/g) ?? []).length, W.dodgeStackRows(both(), at, false)], [1, 1, 2, ""]);
    const on = { attack: { ...at }, getFlag() { return this.attack; } }, dodger = both();
    await W.payDodgeStacks(on, dodger, { ferocity: 9, speedblitz: 1 });
    await W.payDodgeStacks(on, dodger, { ferocity: 1, speedblitz: 1 });
    check("... spent as it is carried out, held to those held, once an attack - on the Dodge Rolls that answer it, theirs alone",
      [set.splice(0), W.dodgeStackParts(dodger, on.attack).map(part => [part.label, part.value, part.written]), W.dodgeStackParts(foe, on.attack), balancedParts(dodger, on.attack, "Defense Value")],
      [[["ferocity", 0], ["speedblitz", 1]], [["Mad Dog Attack", 9, "+3(T)"], ["Chosen by the Speed", 6, "+2(T)"]], [], []]);
    const biter = who({ "stacksOnRoll.ferocityWound": true }, { ferocity: { stacks: 3 } });
    check("Mad Dog Attack (7): Ferocity on the Wound with the hit's questions, once a Round", [await W.ferocityOnWound(biter), await W.ferocityOnWound(biter), set.splice(0), asked], [2, 0, [["ferocity", 1]], 1]);
    const god = (value, active = true) => who({ "roll.divineSpend": true }, {}, { divineKi: { value, active } });
    check("Divine Energy (2): up to 4(bT) Divine Ki Points, while they can be spent; on a Strike, a Parry or a Dodge - its row, 0 an answer too",
      [W.divineRollMost(god(30)), W.divineRollMost(god(3)), W.divineRollMost(god(30, false)), W.divineRollRow(god(0)), W.divineRollRow(god(30)).includes('data-roll-slots="strike dodge"'),
       W.readDivineRoll({ querySelector: () => ({ value: "0", max: "8", closest: () => null }) }), W.readDivineRoll({ querySelector: () => ({ value: "5", max: "8", closest: () => ({}) }) })],
      [8, 3, 0, "", true, 0, null]);
    check("wired: nothing of them asked as the roll is made but where no window could say", [CH.includes("async function stacksOnRoll("), CH.includes("Number(typed ? said : await askPlayerAmount(actor, `${actor.name}: Divine Energy`"),
      CH.includes("parts.push(...dodgeStackParts(actor, attack));"), (CH.match(/await ferocityOnWound\(attacker\)/g) ?? []).length], [false, true, true, 2]);
  }
  // Kept on the Cross Counter made in answer, which is Out-of-Sequence: the attack it answers is still going (the owner's, 2026-12-21).
  const { attackAnsweredBy, carriedMarks, carriedRolls } = new Function("SCOPE", "ATTACK_FLAG", "attackTargets",
    `${["attackAnsweredBy", "carriedMarks", "carriedRolls", "counterGuardParts", "weakParts"].map(cut).join("\n")}
     return { attackAnsweredBy, carriedMarks, carriedRolls };`)("dbu-ttrpg", "attack", attack => attack.targets ?? []);
  const answered = { ...card.attack, targets: [{ uuid: "Actor.heir" }], weak: [{ uuid: "Actor.heir", steps: 2, value: 6 }],
    defences: [{ uuid: "Actor.heir", defence: "crossCounter", zenCounter: 3 }] };
  const totals = rolls => [rolls.strike.map(part => [part.label, part.value]), rolls.wound.map(part => [part.label, part.value])];
  check("Cross Counter's attack: Inherited Freedom's and Zen Counter's on its Strike and Wound, Power of the Weak's on its Strike; its Opponent's rolls, none",
    [totals(carriedRolls(free, answered)), totals(carriedRolls({ uuid: "Actor.foe" }, answered)), carriedMarks(null)],
    [[[[NAME, 2 * t], ["Zen Counter", 3], ["Power of the Weak", 6]], [[NAME, 2 * t], ["Zen Counter", 3]]], [[], []], {}]);
  const onIt = { attackerUuid: "Actor.heir", ...carriedMarks(answered) };
  check("and their Soak and Defense on it still; taken again if they are targeted anew",
    [balancedParts(free, onIt, "Soak").map(part => part.value), balancedParts(free, onIt, "Defense Value").map(part => part.value),
     Boolean(counterGuardOption(free, { ...onIt, attackerUuid: "Actor.foe" }, true))], [[3, 2 * t], [3], true]);
  const onCard = { getFlag: () => answered };
  check("only what one of its targets makes in answer - not its maker's follow-up, nor off a card that is no attack",
    [attackAnsweredBy(onCard, free) === answered, attackAnsweredBy(onCard, { uuid: "Actor.foe" }), attackAnsweredBy({ getFlag: () => null }, free)], [true, null, null]);
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  check("wired: carried onto the attack as it is posted and shown in its window, while its offer is taken alone",
    [CH.includes("          ...carriedMarks(answeredAttack),"), CH.includes("    strikeExtra = [...strikeExtra, ...carried.strike];\n    woundExtra = [...woundExtra, ...carried.wound];"),
     CH.includes("    strikeExtra.push(...carried.strike);\n    woundExtra.push(...carried.wound);"), CH.includes("    duringAttack = before;\n")], [true, true, true, true]);
  check("wired: in every roll that responds (respondingParts), carried out after the Counter; the Strike's declared bonus from the window to the roll",
    [CH.includes("const guard = counterGuardParts(actor, attack);"), CH.includes("if (choice.counterGuard) await payCounterGuard(message, choice.actor);"),
     CH.includes('join("")}${byNumber}${evilGuard}${guarded}${karmic}`,'), UM.includes("momentStrike: { value: strikeAdd,"), CH.includes("...((momentStrike && !reflecting) ? { momentStrike } : {}),"),
     CH.includes("out.momentStrike = { value: strikeAdd,"), CH.includes("...(attack?.momentStrike?.value ?")], Array(7).fill(true));
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
