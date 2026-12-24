/**
 * The Android's Energy Core and Super Regeneration (the owner's check, 2026-12-24): whose effects may take their Ki Points - nobody else's - and
 * whose may - their own; Power Battery's numbers.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const appUrl = p => pathToFileURL(path.join(APP, p)).href;
const modUrl = p => pathToFileURL(path.join(ROOT, "module", p)).href;

globalThis.CONST = {};
globalThis.foundry = {};
await import(appUrl("common/primitives/_module.mjs"));
globalThis.foundry.utils = { ...await import(appUrl("common/utils/_module.mjs")) };
globalThis.foundry.data = await import(appUrl("common/data/_module.mjs"));
const { default: DataModel } = await import(appUrl("common/abstract/data.mjs"));
globalThis.foundry.abstract = { DataModel, TypeDataModel: DataModel };
globalThis.Handlebars = createRequire(pathToFileURL(path.join(APP, "main.js")))("handlebars");
globalThis.game = { combat: null, users: { activeGM: null }, settings: { get: () => undefined } };
globalThis.ui = { notifications: { warn: () => {}, error: () => {}, info: () => {} } };
globalThis.canvas = { tokens: { placeables: [] } };
const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () => JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") };
};
const { loadTraits, getTrait } = await import(modUrl("effects/traits.mjs"));
const { default: DBUCharacterData } = await import(modUrl("data/actor-character.mjs"));
const { compile } = await import(modUrl("effects/parser.mjs"));
const { PREDICATES } = await import(modUrl("effects/conditions.mjs"));
await loadTraits();

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const CHAT = read("module", "chat.mjs"), USE = read("module", "use-maneuver.mjs"), COMBAT = read("module", "combat.mjs");
/** One top-level function out of a module, sliced so it can be run. */
const source = (text, name) => {
  let at = text.indexOf(`function ${name}(`);
  if (at < 0) throw new Error(`no ${name}`);
  if (text.slice(at - 6, at) === "async ") at -= 6;
  return text.slice(at, text.indexOf("\n}\n", at) + 2);
};

class ActorStub extends DataModel { static defineSchema() { return {}; } }

/** A Trait's Item as adding it makes one: its script with what was picked, an Option's added between markers. */
function traitItem(id, n = 0, { option = "", choice = "", optionChoice = "" } = {}) {
  const trait = getTrait(id), chosen = option ? getTrait(option) : null;
  return { id: `r${n}`, uuid: `A.r${n}`, type: "racial", name: trait.name, flags: { "dbu-ttrpg": { sourceId: id } },
    system: { script: [String(trait.script).replaceAll("$choice", choice || "x"),
      chosen ? `#@ option ${chosen.id} | ${chosen.name}\n${String(chosen.script).replaceAll("$choice", optionChoice || "x")}\n#@ end` : ""].filter(Boolean).join("\n\n"),
      chosen: chosen ? [{ key: "option", value: chosen.id, label: chosen.name }] : [] } };
}

/** A Character with these Items, prepared - with those Attribute Scores set on the way, and that share of its Life Points. */
function being(race, items, { lifeShare = 1, attributes = null, ...more } = {}) {
  const parent = new ActorStub({}, { strict: false });
  Object.assign(parent, { type: "character", items, getFlag: () => undefined, uuid: "Actor.b", name: "B" });
  const progression = attributes ? [{ lvl: 3, stepType: "Attribute Addition", choice: "Attribute Addition", attributes }] : [];
  const make = life => {
    const model = new DBUCharacterData({ powerLevel: 10, race, progression, ...more, ...(life === null ? {} : { life: { value: life } }) },
      { strict: false, parent });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    return model;
  };
  const first = make(null);
  return (lifeShare === 1) ? first : make(Math.floor(first.life.max * lifeShare));
}
const add = (model, key) => Number(model.effects.slots[key]?.add) || 0;
const blocks = id => compile(getTrait(id).script).program.blocks.filter(b => b.mode !== "passive").map(b => `${b.mode}/${b.moment}`);

const T = await import(modUrl("transformations.mjs"));
const transformation = (id, more = {}) => ({ id: `t-${id}`, _id: `t-${id}`, uuid: `A.t-${id}`, type: "transformation", name: T.transformationFile(id).name, flags: {},
  system: { transformationId: id, active: true, grade: 1, mastery: 0, stacks: 1, choices: [], ...more } });
const awakening = (id, stacks) => [transformation(id, { stacks }), ...T.traitFilesOf(T.transformationFile(id)).map((each, n) => ({ id: `u${n}`, uuid: `A.u${n}`, type: "racial", name: each.name,
  flags: { "dbu-ttrpg": { sourceId: each.id } }, system: { transformation: `t-${id}`, script: each.script, chosen: [] } }))];
const core = option => traitItem("energy-core", 1, { option });

/** Every .dbu under a folder. */
function dbuFiles(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? dbuFiles(path.join(folder, entry.name)) : entry.name.endsWith(".dbu") ? [path.join(folder, entry.name)] : []);
}

// --- Power Battery ---------------------------------------------------------------------------------------------------------------------
{
  const of = (items, ki) => being("android", items, { ki: { value: ki } });
  const none = of([], 5), low = of([core("power-battery")], 5), high = of([core("power-battery")], 1000);
  const form = of([transformation("super-saiyan-1")], 5), both = of([core("power-battery"), transformation("super-saiyan-1")], 5);
  const bT = none.baseTierOfPower;
  check("Power Battery: Ki Multiplier always - the Maximum twice, the Max Capacity half more", [low.ki.max / none.ki.max, low.capacity.max / none.capacity.max], [2, 1.5]);
  check("(4): Attacking Maneuvers 2(T) cheaper; no Ki Points through a Ki Surge nor Combat Recovery", [add(low, "attack.kiCost"), low.effects.slots["ki.noRegain"] === true, add(none, "attack.kiCost")], [-2 * none.tierOfPower, true, 0]);
  const free = dbuFiles(TRAITS).filter(file => { const text = fs.readFileSync(file, "utf8"); const script = text.slice(text.indexOf("\n---"));
    return /using\("combat-recovery"\)/.test(script) && /ki\.value \+=/.test(script) && !script.includes("kiLocked"); });
  check("... nor what another effect adds to a Combat Recovery's", free.map(file => path.basename(file)), []);
  check("(5): Ki Points past the Max Capacity, Combat Rolls and Soak Value 1(bT)", [low.combat.strike - none.combat.strike, high.combat.strike - low.combat.strike, high.combat.dodge - low.combat.dodge, high.soakValue - low.soakValue],
    [0, bT, bT, bT]);
  check("(4): in a Form, Ki Multiplier once and Combat Rolls 1(bT) instead of a second", [both.ki.max === form.ki.max, both.capacity.max === form.capacity.max, both.combat.strike - form.combat.strike, both.combat.dodge - form.combat.dodge],
    [true, true, bT, bT]);
}

// --- Super Regeneration ----------------------------------------------------------------------------------------------------------------
{
  const of = (stacks, lifeShare = 1) => being("majin", [traitItem("rubbery-body", 5), ...(stacks ? awakening("super-regeneration", stacks) : [])], { lifeShare });
  const none = of(0), one = of(1), two = of(2), hurt = of(2, .4), T1 = none.tierOfPower;
  const surgency = model => Number(model.effects.slots.surgency?.add) || 0;
  check("Untiring (2): Surgency Z(T)", [surgency(one) - surgency(none), surgency(two) - surgency(none)], [T1, 2 * T1]);
  check("Unending (1): one more Triggered/Defeated effect, at 2 Stacks; (2): Rubbery Body (2) doubled while Healthy alone",
    [add(one, "defeated.uses"), add(two, "defeated.uses"), two.soakValue - hurt.soakValue, two.defenseValue - hurt.defenseValue], [0, 1, T1, T1]);
  const untiring = getTrait("super-regeneration-untiring").script;
  check("Untiring (3), (4): Ki Points on a Healing Surge, once a Round, half the Surgency; Z(bT) Life and Ki Points at the start of the turn", [blocks("super-regeneration-untiring"),
    /\[triggered\/healing-surge, 1\/round, effect 3\]\nki\.value \+= floor\(surgency \/ 2\);/.test(untiring), /\[triggered\/start-of-turn, effect 4\]\nlife\.value \+= \$Z \* 1\(bT\);\nki\.value \+= \$Z \* 1\(bT\);/.test(untiring)],
    [["triggered/healing-surge", "triggered/start-of-turn"], true, true]);
  check("(1), and Energy Core's: their Ki Points nobody else's to take", [one.effects.slots["ki.protected"] === true, none.effects.slots["ki.protected"] === true,
    being("android", [core("infinite-energy")]).effects.slots["ki.protected"] === true, being("android", []).effects.slots["ki.protected"] === true], [true, false, true, false]);
}

// --- Another's effects on their Ki Points ------------------------------------------------------------------------------------------------
{
  const RUNTIME = read("module", "effects", "moments-runtime.mjs");
  const target = protectedBy => ({ uuid: "T", name: "T", isOwner: true, system: { ki: { value: 30 }, capacity: { spent: 0 }, effects: { slots: protectedBy ? { "ki.protected": true } : {} } } });
  const world = who => {
    const writes = (actor, changes) => { for (const [path, value] of Object.entries(changes)) { const parts = path.split("."), last = parts.pop(); parts.reduce((at, part) => (at[part] ??= {}), actor)[last] = value; } };
    const game = { ui: { notifications: { info: () => {}, warn: () => {} } }, requestActorUpdate: async (actor, changes) => writes(actor, changes), ChatMessage: { create: async () => {}, getSpeaker: () => ({}) } };
    const reduce = new Function(...Object.keys(game), `${source(CHAT, "reduceKiPoints")}\nreturn reduceKiPoints;`)(...Object.values(game));
    return { ...game, reduceKiPoints: reduce, fromUuidSync: () => who, areOpponents: () => true, askPlayerChoice: async () => "yes", roundKey: () => "c:1", SCOPE: "dbu-ttrpg", settledNote: async () => {},
      reduceLifePoints: async (actor, amount) => ({ taken: amount }), payEffectKi: async () => true, canPayKi: () => true, boughtTraits: () => [{ drainsKi: true }], getTrait: () => null, boundTo: () => who, BIND_FLAG: "bind",
      whoWonClash: () => "challenger", DANCES: { weird: { label: "Weird Dance" } }, CLASH_FLAG: "clash" };
  };
  const run = async (name, protectedBy, ...args) => {
    const who = target(protectedBy), env = world(who);
    await new Function(...Object.keys(env), `${source(CHAT, name)}\nreturn ${name};`)(...Object.values(env))(...args);
    return [who.system.ki.value, who.system.capacity.spent];
  };
  const user = { name: "U", system: { baseTierOfPower: 2, attributes: { personality: { mod: 5 } }, effects: { slots: { "neoTuffleGenes.parasite": true } } }, items: { get: () => ({ name: "Binding", system: { unique: {} } }) },
    getFlag: (scope, key) => (key === "inferior") ? { uuid: "T", round: "c:1" } : null };
  const both = async (name, ...args) => [await run(name, false, ...args), await run(name, true, ...args)];
  check("Parasitic Biology (3): 2(bT) off an Inferior, none off one protected", await both("parasiteDrain", user, { struck: ["T"] }), [[26, 0], [30, 0]]);
  check("Genes of a Parasite: three times the Adaptation Points (bT), none off one protected", await both("parasiteGenesFor", user, { result: { strike: { adapted: 3 } } }, [{ uuid: "T" }]), [[12, 0], [30, 0]]);
  const danced = { getFlag: () => null, setFlag: async () => {} };
  const dance = async guarded => {
    const who = target(guarded), env = world(who);
    await new Function(...Object.keys({ ...env, fromUuidSync: 0 }), `${source(CHAT, "settleDanceModifier")}\nreturn settleDanceModifier;`)(...Object.values({ ...env, fromUuidSync: uuid => (uuid === "U") ? user : who }))(
      danced, { challengerUuid: "U", defenderUuid: "T", danceEffect: { effect: "weird" } });
    return [who.system.ki.value, who.system.capacity.spent];
  };
  check("Weird Dance: Ki Points and Capacity, the Capacity alone of one protected", [await dance(false), await dance(true)], [[25, 5], [30, 5]]);
  const squeeze = async guarded => {
    const who = target(guarded), env = world(who);
    await new Function(...Object.keys(env), `${source(CHAT, "squeeze")}\nreturn squeeze;`)(...Object.values({ ...env, fromUuidSync: () => user }))({ getFlag: () => ({ binderUuid: "U", itemId: "i" }), setFlag: async () => {} }, { ki: 1, life: 10, volley: false });
    return who.system.ki.value;
  };
  check("Psycho Thread: half the Life Points lost, none off one protected", [await squeeze(false), await squeeze(true)], [25, 30]);
  // Forced Spirit Fission: a quarter (rounded up) of the Might off everybody hit, as the Moment's verb does it.
  {
    const at = RUNTIME.indexOf('case "struckLoseKi": {'), body = RUNTIME.slice(at + 'case "struckLoseKi": '.length, RUNTIME.indexOf('case "parasiteDrain"')).replace(/await import\([^)]*\)/, "chat");
    const hit = [target(false), target(true)];
    hit[1].uuid = "P";
    const env = world(null);
    await new Function("actor", "args", "context", "call", "chat", "fromUuidSync", "UNSPENT", `return (async () => ${body})();`)({ uuid: "U", name: "U" }, [3], { struck: ["T", "P", "U"] }, null, env,
      uuid => ({ T: hit[0], P: hit[1], U: { uuid: "U", system: { ki: { value: 9 } } } })[uuid], "unspent");
    check("Forced Spirit Fission: Ki Points off everybody hit, none off one protected", hit.map(who => who.system.ki.value), [27, 30]);
    // Whom a hit is told of: everybody but its maker; the Opponents for what says so; nobody for the winner of a Duel. Once, whichever client.
    const people = { A: { uuid: "A" }, O: { uuid: "O", foe: true }, F: { uuid: "F" } };
    const told = async (attack, { kept = null } = {}) => {
      const log = [], flags = kept ? { hitAnswer: kept } : {};
      const env2 = { HIT_ANSWERS: new Map(), SCOPE: "s", attackTargets: each => each.targets, targetResult: (each, uuid) => each.hits.includes(uuid) ? { hit: true } : {}, fromUuidSync: uuid => people[uuid], areOpponents: who => Boolean(who.foe),
        requestEdit: async (card, edit) => { flags[edit.type] = edit.answer; }, runtime: { fireMoment: async (actor, moment, context) => { log.push([moment, context.struck.join("")]); } } };
      const body = ["detonatedHit", "wonInDuel", "opponentsStruck", "struckBy", "answerHit"].map(name => source(CHAT, name)).join("\n") + `\nasync function answerHitNow(message, attack, attacker, struck, script, answer) {${source(CHAT, "answerHitNow").split("  // Answered from the Wound's window where")[0]
        .replace(/^[^{]*\{/, "").replace(/await import\([^)]*\)/, "runtime")} answers.push(struck.map(each => each.uuid).join("")); return answer; }`;
      const answers = [];
      const { answerHit, opponentsStruck } = new Function(...Object.keys(env2), "answers", `${body}\nreturn { answerHit, opponentsStruck };`)(...Object.values(env2), answers);
      const card = { id: "m", getFlag: (scope, key) => flags[key] };
      await answerHit(card, attack, people.A, opponentsStruck(attack, people.A)); await answerHit(card, attack, people.A, opponentsStruck(attack, people.A));
      return [log, answers, Boolean(flags.hitAnswer)];
    };
    const hitting = (...hits) => ({ targets: ["A", "O", "F"].map(uuid => ({ uuid })), hits });
    check("a hit is answered once: everybody hit for what says any Character, the Opponents for the rest", [await told(hitting("O", "F")), await told(hitting("F"))], [[[["hit-character", "OF"]], ["O"], true], [[["hit-character", "F"]], [""], true]]);
    check("... not again on another client, nor for the winner of a Duel", [await told(hitting("O"), { kept: { marks: {} } }), (await told({ ...hitting("O"), fromDuel: true })).slice(0, 2), (await told({ ...hitting("O"), duelLosers: ["O"] })).slice(0, 2)], [[[], [], true], [[], [""]], [[], [""]]]);
    check("... nor a Delayed Technique's detonation: its hit was answered as it hit", (await told({ ...hitting("O"), detonation: true, result: { targets: [{ defenseLabel: "Imminent" }] } })).slice(0, 2), [[], []]);
    // The Wound's questions: what asks for an Opponent hit, and what making the attack is enough for - gathered and answered alike.
    const asked = async (name, struck, attack = {}) => {
      const log = [], names = ["spendCriticalEye", "spendBlasterKi", "geniusWoundKi", "parasiteGenesFor", "burningFuryBreak", "assassinateCategory", "impalingCategory", "styleGreed", "furiousFlexAsk", "battleBornAsked",
        "cerealianWoundFor", "monsterSpeedAsk", "punchSizesAsked", "lifeOnWoundAsked", "evilPointsAsked", "evilCategoryAsked", "beyondLethalPierce"];
      const ask = Object.fromEntries(names.map(each => [each, async () => { log.push(each); return ["spendCriticalEye", "lifeOnWoundAsked", "beyondLethalPierce"].includes(each) ? {} : null; }]));
      const body = (name === "hitQuestions") ? source(CHAT, name) : source(CHAT, name).replace(/await \(await import\([^)]*\)\)\.fireMoment/, "await (async () => {})").replace("  if (!struck.length) return answer;", "  return answer;");
      await new Function(...names, "wonInDuel", "struckBy", `let askScript = null;\nconst anyoneHit = attack => !attack.nobody;\n${source(CHAT, "detonatedHit")}\n${body}\nreturn ${name};`)(...names.map(each => ask[each]), () => true, () => [])(...((name === "hitQuestions") ? [{}, attack, struck] : [{}, attack, {}, struck, null, { marks: {} }]));
      return log.sort().join(" ");
    };
    const some = [{ uuid: "O" }], gone = { detonation: true, result: { targets: [{ defenseLabel: "Imminent" }] } };
    check("... nothing of the Damage Category for an Absolute Attack that hit nobody", [await asked("hitQuestions", [], { nobody: true }), await asked("hitQuestions", [], { nobody: true }) === await asked("answerHitNow", [], { nobody: true })],
      ["cerealianWoundFor evilPointsAsked lifeOnWoundAsked monsterSpeedAsk punchSizesAsked", true]);
    check("a detonation keeps what its hit was answered with against each - Overwhelming Pressure - and nothing its recorded Wound Roll has in it",
      CHAT.includes("hitAnswer: { marks: {}, searing: false, pressure: Boolean(said.pressure), pressureMost: Boolean(said.pressureMost), unseen: Number(said.unseen) || 0 }"), true);
    check("... none at a detonation, either way", [await asked("hitQuestions", some, gone), await asked("answerHitNow", some, gone)], ["", ""]);
    check("the questions a Wound's window gathers are those it then answers, an Opponent hit or not", [await asked("hitQuestions", some) === await asked("answerHitNow", some), await asked("hitQuestions", []) === await asked("answerHitNow", []), await asked("hitQuestions", [])],
      [true, true, "beyondLethalPierce cerealianWoundFor evilCategoryAsked evilPointsAsked lifeOnWoundAsked monsterSpeedAsk punchSizesAsked"]);
    const fission = getTrait("spirit-fission-mark");
    check("... 1/4 (rounded up) of the Might, till the end of the turn it was used in", [fission?.script.includes("struckLoseKi(ceil(might / 4));"), compile(fission?.script ?? "x").errors.length,
      getTrait("forced-spirit-fission").script.includes("expires(spirit-fission-mark, turn);")], [true, 0, true]);
  }
  // One bought before its file said more: brought up to it; written over by hand, its player's.
  {
    const { refreshTraitScripts } = await import(modUrl("race-traits.mjs"));
    const refreshed = async script => {
      const item = { id: "u", type: "maneuver", name: "Forced Spirit Fission", flags: {}, system: { tags: ["uniqueAbility"], unique: { libraryId: "forced-spirit-fission" }, script } }, done = [];
      await refreshTraitScripts({ items: Object.assign([item], { get: () => item }), system: {}, getFlag: () => null, deleteEmbeddedDocuments: async () => {}, updateEmbeddedDocuments: async (type, changes) => { done.push(...changes); } });
      return done.find(change => change._id === "u")?.["system.script"]?.includes("spirit-fission-mark") ?? null;
    };
    check("a Unique Ability had already: its file's where that only says more", [await refreshed("[passive]\nsave.cognitive += 1(bT);\nwound += 1(bT);\n"), await refreshed("[passive]\nwound += 9(bT);"), await refreshed(getTrait("forced-spirit-fission").script)], [true, null, null]);
  }
  // Combat Recovery's Life and Ki Points, whoever adds to them: doubled and halved alike.
  const adders = dbuFiles(TRAITS).filter(file => { const text = fs.readFileSync(file, "utf8"), script = text.slice(text.indexOf("\n---")); return /using\("combat-recovery"\)/.test(script) && /ki\.value \+=/.test(script); });
  check("what adds to a Combat Recovery is doubled by Cosmic Flow (6) and halved by Limitless (3) with it", [adders.length, adders.filter(file => { const text = fs.readFileSync(file, "utf8"); return !text.includes("recovery-doubled") || !text.includes("kiRegainHalved"); }).map(file => path.basename(file))], [4, []]);
  // Power Drain: regained is what was lost, not what was asked.
  const drained = async guarded => {
    const who = target(guarded), env = world(who), me = { uuid: "U", name: "U", system: { might: 20, ki: { value: 5, max: 100 } } };
    who.system.ki.value = 6;
    await new Function("env", "actionCostOf", "postManeuver", `${source(USE, "drainFrom").replace("export ", "").replace(/await import\("\.\/chat\.mjs"\)/g, "env")}\nreturn drainFrom;`)(env, () => ({ amount: 1 }), async () => {})(me, who, { name: "Power Drain" }, 1);
    return [who.system.ki.value, me.system.ki.value];
  };
  check("Power Drain: as much back as they lost, nothing off one protected", [await drained(false), await drained(true)], [[0, 11], [6, 5]]);
  check("Tricky Foe (5), Energy Drain, Power Drain: through the same door", [RUNTIME.slice(RUNTIME.indexOf('case "inflictedLosesKi"')).slice(0, 900).includes("return reduceKiPoints(inflicted, amount,"),
    source(CHAT, "rollEnergyDrain").includes("await reduceKiPoints(target, total,"), source(USE, "drainFrom").includes("await reduceKiPoints(grappled, total,")], [true, true, true]);
  // Their own to spend: nothing of a payment asks the protection.
  const modules = folder => fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? modules(path.join(folder, entry.name)) : entry.name.endsWith(".mjs") ? [path.join(folder, entry.name)] : []);
  const files = modules(path.join(ROOT, "module")).map(file => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"));
  check("what they spend themselves is theirs: the protection asked at that one door alone, in all the code", files.reduce((sum, text) => sum + (text.match(/"ki\.protected"/g) ?? []).length, 0), 1);
  // Every other write that lowers somebody else's: each known - a gift asked of its giver (warriorEmpower, empowerAlliesLend, justTakeIt), a cost raised
  // (settleCatsPaw, the owner's), an absorption settled again, a Vehicle's. A new drain written on its own fails here: it goes through reduceKiPoints.
  const lowering = new Set();
  for (const text of files) {
    for (const match of text.matchAll(/(\w+(?:\.\w+)*)(?:, |\.update\()\{ ?"system\.ki\.value": ([^\n]*)/g)) {
      const written = match[2].split('"system.')[0];
      if (["actor", "this.actor"].includes(match[1]) || !/Math\.max\(0,| - /.test(written)) continue;
      lowering.add([...text.slice(0, match.index).matchAll(/\n(?:export )?(?:async )?function (\w+)/g)].at(-1)?.[1] ?? "?");
    }
  }
  check("nothing else lowers another's on its own", [...lowering].sort(), ["empowerAlliesLend", "energyShield", "justTakeIt", "reduceKiPoints", "settleCatsPaw", "settleWoundAgain", "spendVehicleCost", "warriorEmpower"]);
}

console.log(failed ? `\n${failed} failing` : "\nall good");
process.exit(failed ? 1 : 0);
