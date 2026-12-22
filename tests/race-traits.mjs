/**
 * A character's Racial Traits by its race (the user's, 2026-11-27): what each race gives by itself, what is picked on the Progression tab
 * (the Majins' 4, a Minion's 2), what a race Trait may be exchanged for, and the wiring - the sheet, the hooks, the one-time reset.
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
globalThis.Handlebars = { escapeExpression: String };
globalThis.game = { combat: null, users: { activeGM: null } };

// The traits' and the races' files, as Foundry would fetch them.
globalThis.foundry.utils.fetchJsonWithTimeout = async url => JSON.parse(fs.readFileSync(String(url).includes("/races/")
  ? path.join(ROOT, "races", String(url).split("/races/")[1]) : path.join(ROOT, "traits", "index.json"), "utf8"));
globalThis.fetch = async url => {
  const relative = String(url).replace("systems/dbu-ttrpg/", "");
  const file = path.join(ROOT, relative);
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8"), json: async () => JSON.parse(fs.readFileSync(file, "utf8")) };
};
const warn = console.warn;
console.warn = () => {};
const { loadTraits, getTrait } = await import(modUrl("effects/traits.mjs"));
const { loadRaces, getRace } = await import(modUrl("races.mjs"));
await loadTraits();
await loadRaces();
console.warn = warn;
const RT = await import(modUrl("race-traits.mjs"));

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

const actor = (type, system, items = []) => ({ type, system: { racialPicks: [], ...system }, items, getFlag: () => undefined });
const ids = files => files.map(file => file.id).sort();
const item = (sourceId, extra = {}) => ({ id: `i-${sourceId}`, type: "racial", system: { ...(extra.system ?? {}) },
  flags: { "dbu-ttrpg": { sourceId, ...(extra.flags ?? {}) } } });

check("races read: the Majins pick 4 Secondary Racial Traits", getRace("majin")?.secondaryChoices, 4);

const saiyan = RT.raceTraitPlan(actor("character", { race: "saiyan" }));
check("a Saiyan: all its Primary and Secondary by itself, nothing to pick", [ids(saiyan.auto), saiyan.pool.length, saiyan.choose],
  [["blood-of-the-warrior", "born-for-battle", "powerful-physique", "saiyan-heritage", "warriors-pride"], 0, 0]);

const majin = RT.raceTraitPlan(actor("character", { race: "majin", racialPicks: ["bouncy-physique", "majin-malice", "born-for-battle"] }));
check("a Majin: its 2 Primary by itself, 4 of its 16 Secondary picked - a pick not its race's not counted",
  [ids(majin.auto), majin.pool.length, majin.choose, majin.picked, majin.wanted.length],
  [["majin-regeneration", "rubbery-body"], 16, 4, ["bouncy-physique", "majin-malice"], 4]);

const namekian = RT.raceTraitPlan(actor("character", { race: "namekian", subrace: "warrior-clan" }));
check("a Namekian of the Warrior Clan: its Subrace Trait, not the Dragon Clan's", [ids(namekian.auto).includes("refined-combat"),
  ids(namekian.auto).includes("spirit-of-namek")], [true, false]);

const minion = RT.raceTraitPlan(actor("minion", { race: "saiyan" }));
check("a Saiyan Minion: its Primary by itself, 2 of its Secondary (and Subrace) Traits picked", [ids(minion.auto), minion.pool.length, minion.choose, minion.minion],
  [["born-for-battle", "saiyan-heritage"], 3, 2, true]);
check("not a Duplicate's (its Master's copied), nor a Fusion's, nor one with no race",
  [RT.raceTraitPlan(actor("minion", { race: "saiyan", duplicate: true })), RT.raceTraitPlan(actor("fusion", { race: "saiyan" })),
   RT.raceTraitPlan(actor("character", { race: "" }))], [null, null, null]);

// Exchanging: a Primary only for a Factor Trait that names it; a Secondary for a Secondary Factor Trait.
const goopy = actor("character", { race: "majin", subrace: "", effects: { slots: {} } }, [item("majin-regeneration"), item("rubbery-body"), item("bouncy-physique")]);
const regeneration = RT.exchangeChoices(goopy, goopy.items[0]);
const bouncy = RT.exchangeChoices(goopy, goopy.items[2]);
check("Majin Regeneration may be exchanged (From Goop names it), Rubbery Body not, a Secondary always",
  [RT.exchangeable(goopy, goopy.items[0]), RT.exchangeable(goopy, goopy.items[1]), RT.exchangeable(goopy, goopy.items[2])], [true, false, true]);
check("its choices: Traces of Majin and From Goop for Majin Regeneration (both name it); for a Secondary, Secondary Factor Traits - a Saiyan's dimmed with why",
  [regeneration.choices.map(choice => choice.id), bouncy.choices.length > 10, bouncy.choices.every(choice => getTrait(choice.id)?.importance === "secondary"),
   bouncy.choices.some(choice => (choice.id === "warrior-of-two-worlds") && Boolean(choice.why))],
  [["traces-of-majin", "from-goop"], true, true, true]);
const exchanged = { id: "i-from-goop", type: "racial", system: { factor: "primordial-majin" },
  flags: { "dbu-ttrpg": { sourceId: "from-goop", exchangedFor: "majin-regeneration" } } };
check("an exchanged Factor Trait stands for what it replaced: exchangeable again, to restore it", [RT.slotOf(exchanged), RT.exchangeable(goopy, exchanged),
  RT.exchangeChoices(goopy, exchanged).original?.id], ["majin-regeneration", true, "majin-regeneration"]);

// Greater Mutation (3) / Mastered Reincarnated (1): `restoreReplaced.<factor>` keeps the exchanged Factor Trait and has the race Trait again.
{
  const brute = { id: "i-brute", type: "racial", system: { factor: "mutation" }, flags: { "dbu-ttrpg": { sourceId: "brute", exchangedFor: "powerful-physique" } } };
  const saiyanItems = () => RT.raceTraitPlan(actor("character", { race: "saiyan" })).auto.filter(file => file.id !== "powerful-physique").map(file => item(file.id));
  const without = actor("character", { race: "saiyan", effects: { slots: {} } }, [...saiyanItems(), brute]);
  const withIt = actor("character", { race: "saiyan", effects: { slots: { "restoreReplaced.mutation": true } } }, [...saiyanItems(), brute]);
  const both = actor("character", { race: "saiyan", effects: { slots: {} } }, [...saiyanItems(), brute, item("powerful-physique")]);
  const bothOn = actor("character", { race: "saiyan", effects: { slots: { "restoreReplaced.mutation": true } } }, [...saiyanItems(), brute, item("powerful-physique")]);
  const other = actor("character", { race: "saiyan", effects: { slots: { "restoreReplaced.reincarnated": true } } }, [...saiyanItems(), brute]);
  check("a replaced race Trait back while its Factor is restored: Brute kept, Powerful Physique given; put by again when not; another Factor's restoring does nothing",
    [RT.raceTraitChanges(without), RT.raceTraitChanges(withIt), RT.raceTraitChanges(both), RT.raceTraitChanges(bothOn), RT.raceTraitChanges(other),
     [...RT.restoredFactors(withIt)]],
    [{ remove: [], add: [] }, { remove: [], add: ["powerful-physique"] }, { remove: ["i-powerful-physique"], add: [] }, { remove: [], add: [] },
     { remove: [], add: [] }, ["mutation"]]);
  check("the race Trait had again does not exchange (its Factor Trait's row does)", [RT.exchangeable(bothOn, bothOn.items.at(-1)), RT.exchangeable(bothOn, brute)],
    [false, true]);
  check("written: Greater Mutation (3) allows restoreReplaced.mutation; Mastered Reincarnated (1) restoreReplaced.reincarnated; the hooks on a Transformation had or put by",
    [/\[passive, effect 3\]\s*allow restoreReplaced\.mutation;/.test(getTrait("greater-mutation-evolutionary-peak")?.script ?? read("traits", "transformations", "awakenings", "greater-mutation", "traits", "evolutionary-peak.dbu")),
     read("traits", "transformations", "awakenings", "inherited-life", "traits", "mastered-reincarnated.dbu").includes("allow restoreReplaced.reincarnated;"),
     read("module", "race-traits.mjs").includes('Hooks.on("createItem", transformationChanged);')], [true, true, true]);
  // The user's report, 2026-11-29: Greater Mutation gave nothing back - its Item is made before its Traits, so the hook read no
  // restoreReplaced as it came. Asked as a Trait of a Transformation comes, changes or goes too, and as a Transformation changes.
  const RTS = read("module", "race-traits.mjs");
  check("asked as a Transformation's Trait is made too - after the Transformation's Item - and as either changes",
    [RTS.includes('const ofTransformation = (item?.type === "transformation") || ((item?.type === "racial") && Boolean(item.system?.transformation));'),
     RTS.includes('Hooks.on("updateItem", transformationChanged);'), RTS.includes('Hooks.on("deleteItem", transformationChanged);'),
     RTS.includes("const userId = rest.at(-1);")], [true, true, true, true]);
}

// Were-Beast (2): the race Trait exchanged for it is its Normal Trait - kept, marked, its choices with it (the review's, 2026-12-22: the exchange
// took it off, and (4) had nothing to give back).
{
  const RAC = await import(modUrl("racial.mjs"));
  const earthling = () => {
    let made = 0;
    const list = [];
    list.get = id => list.find(each => each.id === id);
    const flagged = doc => Object.assign(doc, {
      getFlag: (scope, key) => doc.flags?.[scope]?.[key],
      setFlag: async (scope, key, value) => { doc.flags = { ...(doc.flags ?? {}), [scope]: { ...(doc.flags?.[scope] ?? {}), [key]: value } }; return doc; },
      unsetFlag: async (scope, key) => { delete doc.flags?.[scope]?.[key]; return doc; },
      update: async changes => { for (const [key, value] of Object.entries(changes)) globalThis.foundry.utils.setProperty(doc, key, value); return doc; } });
    const it = flagged({ id: "e", uuid: "Actor.e", name: "E", type: "character", flags: {}, items: list,
      system: { race: "earthling", subrace: "", racialPicks: [], racialTraits: [], effects: { slots: {} } } });
    it.createEmbeddedDocuments = async (kind, data) => data.map(each => {
      const doc = flagged({ ...globalThis.foundry.utils.deepClone(each), id: `e${++made}`, actor: it, parent: it });
      list.push(doc);
      return doc;
    });
    it.deleteEmbeddedDocuments = async (kind, gone) => { for (const id of gone) list.splice(list.findIndex(each => each.id === id), 1); };
    return it;
  };
  const who = earthling();
  await RT.syncRaceTraits(who);
  const sourceOf = each => each.flags?.["dbu-ttrpg"]?.sourceId;
  const row = id => who.items.find(each => sourceOf(each) === id);
  const slot = RT.raceTraitPlan(who).auto.find(file => file.importance === "secondary").id;
  const marks = () => who.items.filter(each => each.flags["dbu-ttrpg"].normalTrait).map(sourceOf);
  const steady = () => { const changes = RT.raceTraitChanges(who); return changes.remove.length + changes.add.length; };
  const first = row(slot).id;
  await row(slot).setFlag("dbu-ttrpg", "marked", "as it was");
  await RT.exchangeRaceTrait(who, first, "were-beast");
  const kept = [row(slot)?.id === first, row(slot)?.flags["dbu-ttrpg"].marked, marks(), row("were-beast").flags["dbu-ttrpg"].exchangedFor === slot, steady(),
    (await RAC.choiceRowsOf(row("were-beast"))).some(each => each.which === "normal"), RAC.pendingOf(row("were-beast")).label.includes("Normal Trait")];
  await RT.exchangeRaceTrait(who, row("were-beast").id, "part-beast");
  const other = [Boolean(row(slot)), Boolean(row("were-beast")), row("part-beast").flags["dbu-ttrpg"].exchangedFor === slot, marks(), steady()];
  await RT.exchangeRaceTrait(who, row("part-beast").id, "were-beast");
  const again = [Boolean(row(slot)), Boolean(row("part-beast")), marks(), steady()];
  // One exchanged before this: the race Trait given back as its Traits are put right, and marked.
  who.items.splice(who.items.indexOf(row(slot)), 1);
  await who.items.find(each => ![slot, "were-beast"].includes(sourceOf(each))).setFlag("dbu-ttrpg", "normalTrait", true);
  await RT.syncRaceTraits(who);
  const old = [Boolean(row(slot)), marks(), steady()];
  await RT.exchangeRaceTrait(who, row("were-beast").id, "");
  const restored = [Boolean(row(slot)), Boolean(row("were-beast")), marks(), steady()];
  check("exchanged for Were-Beast: the race Trait kept as it was, marked, nothing to choose; another Factor Trait after it takes it off; back again; one made before mended; restored, a Trait as any",
    [kept, other, again, old, restored],
    [[true, "as it was", [slot], true, 0, false, false], [false, false, true, [], 0], [true, false, [slot], 0], [true, [slot], 0], [true, false, [], 0]]);
}

// An exchanged Factor Trait listed where the race Trait it replaced stood, not last (the user's, 2026-11-27).
{
  const RAC = await import(modUrl("racial.mjs"));
  const auto = RT.raceTraitPlan(actor("character", { race: "saiyan" })).auto.map(file => file.id);
  const at = auto.indexOf("powerful-physique");
  const brute = { id: "i-brute", name: "Brute", type: "racial", system: { factor: "mutation" }, flags: { "dbu-ttrpg": { sourceId: "brute", exchangedFor: "powerful-physique" } } };
  const rows = [brute, ...auto.filter(id => id !== "powerful-physique").map(id => ({ ...item(id, { system: { race: "saiyan" } }), name: getTrait(id).name }))];
  const listed = RAC.ownedRacialTraits(actor("character", { race: "saiyan", effects: { slots: {} } }, rows)).map(row => row.flags["dbu-ttrpg"].sourceId);
  const order = RAC.ownedRacialTraits(actor("character", { race: "saiyan", effects: { slots: {} } }, auto.map(id => ({ ...item(id, { system: { race: "saiyan" } }), name: getTrait(id).name }))))
    .map(row => row.flags["dbu-ttrpg"].sourceId);
  check("Brute, exchanged for Powerful Physique, listed in its place", [at >= 0, listed.indexOf("brute") === order.indexOf("powerful-physique")], [true, true]);
}

// A race's window (race-window.mjs; the user's, 2026-11-27): its own Traits' questions, a page a Trait - nothing else's. Enhanced Organism
// exchanges Functional Purpose for an Alternate Upbringing Trait.
{
  const RTS = read("module", "race-traits.mjs"), RW = read("module", "race-window.mjs"), RACSRC = read("module", "racial.mjs");
  check("Enhanced Organism names the exchange; chosen, Functional Purpose is exchanged for an Alternate Upbringing Factor Trait; not chosen, nothing",
    [getTrait("enhanced-organism")?.exchangesRaceTrait, getTrait("enhanced-organism")?.exchangeFactor,
     RT.forcedExchange("functional-purpose", [[{ key: "option", value: "construct" }], [{ key: "option", value: "enhanced-organism" }]]),
     RT.forcedExchange("functional-purpose", [[{ key: "option", value: "construct" }]]), RT.forcedExchange("technological-being", [[{ key: "option", value: "enhanced-organism" }]])],
    ["functional-purpose", "alternate-upbringing", "alternate-upbringing", "", ""]);
  const android = RT.raceTraitPlan(actor("character", { race: "android" })).auto;
  const keys = answers => RT.racePages(null, android, answers).map(page => page.key);
  const being = { choices: {}, options: { 2: ["enhanced-organism"], 3: ["surging-power", "hyper-resilience"] }, optionChoices: { "enhanced-organism": "impulsive" } };
  check("the Android's pages: a page a Trait that asks, Functional Purpose last; Enhanced Organism chosen, its page becomes which Alternate Upbringing Trait - and that Trait's own page where it asks (Majin-Raised)",
    [keys(new Map()).at(-1), keys(new Map()).includes("trait:technological-being"),
     keys(new Map([["trait:technological-being", being]])).at(-1),
     keys(new Map([["trait:technological-being", being], ["exchange:functional-purpose", "majin-raised"]])).at(-1),
     keys(new Map([["trait:technological-being", being], ["exchange:functional-purpose", "earthling-raised"]])).at(-1)],
    ["trait:functional-purpose", true, "exchange:functional-purpose", "trait:majin-raised", "exchange:functional-purpose"]);
  // No window as a Trait is gained any more (the user's, 2026-12-03): a race's Traits given unanswered - as the window closed at once - and
  // any other Trait the same (racialItemFrom with empty answers); the window stays for Set Racial Options.
  check("the race's own Traits given with no window, any other Trait with nothing asked; the pages window kept for Set Racial Options",
    [RTS.includes("if (fixed.length) await addRaceTraitFiles(actor, fixed);"), RTS.includes("const answers = new Map();")
       && RTS.includes("const answers = await askPages(`${actor.name} - Racial Options`, pagesFor);"),
     !RW.includes("DialogV2.wait ="), !RACSRC.includes("DialogV2.wait ="),
     RACSRC.includes("answers: { choices: presetChoice ? { 1: presetChoice } : {}, options: {}, optionChoices: {} } });"),
     RW.includes('<span class="dbu-wizard-step">${shown + 1} of ${pages.length}</span>'), RW.includes('next.innerHTML = last ? `Done <i class="fa-solid fa-check"></i>`'),
     RW.includes("if (pagesFor(answers).length <= (shown + 1)) return close();"), RW.includes("if (value === NOT_YET) {")],
    [true, true, true, true, true, true, true, true, true]);
}

// Its answers written in (racialItemFrom `answers`): nothing asked; null - the window closed before its page - the Trait given all the
// same, what was not answered empty; Set Racial Options finds just that (unansweredOf). "A Skill you have 2+ Skill Ranks in" may be None.
{
  const RAC = await import(modUrl("racial.mjs"));
  const asked = [];
  globalThis.CSS = { escape: String };
  globalThis.foundry.applications = { api: { DialogV2: { wait: async config => { asked.push(config.window?.title); return null; } } } };
  const purpose = await RAC.racialItemFrom(getTrait("functional-purpose"), null,
    { answers: { choices: { 1: "stealth", 2: "" }, options: { 2: ["destroyer"] }, optionChoices: {} } });
  const being = await RAC.racialItemFrom(getTrait("technological-being"), null, { answers: { choices: {},
    options: { 2: ["enhanced-organism"], 3: ["surging-power", "hyper-resilience"] }, optionChoices: { "enhanced-organism": "impulsive" } } });
  const closed = await RAC.racialItemFrom(getTrait("technological-being"), null, { answers: null });
  const closedPurpose = await RAC.racialItemFrom(getTrait("functional-purpose"), null, { answers: null });
  const asOwn = await RAC.racialItemFrom(getTrait("technological-being"), null);
  delete globalThis.foundry.applications;
  const item = made => ({ type: "racial", system: made.data.system, flags: made.data.flags });
  const gaps = made => RAC.unansweredOf(item(made)).map(gap => (gap.kind === "option") ? `option ${gap.group.effect}:${gap.missing}` : `choice ${gap.which}`);
  check("answered: Functional Purpose's Rank given, its Critical Target to None left out, Destroyer; Technological Being's three Options and Enhanced Organism's Save; nothing asked",
    [purpose.data.system.script.includes("skill.stealth.ranks += 1;"), purpose.data.system.script.includes("criticalTarget"),
     purpose.data.system.chosen.map(entry => [entry.key, entry.value]), gaps(purpose),
     being.data.system.chosen.filter(entry => entry.key === "option").map(entry => entry.value), being.data.system.script.includes("save.racial.impulsive"), gaps(being)],
    [true, false, [["functional-purpose", "stealth"], ["functional-purpose#2", ""], ["option", "destroyer"]], [],
     ["enhanced-organism", "surging-power", "hyper-resilience"], true, []]);
  check("closed: given with nothing chosen and nothing asked, its unanswered found; a Trait not from a race's window asks in its own windows as before (closed there: not given)",
    [Boolean(closed), closed.data.system.chosen, closed.data.system.script.includes("#@ option"), gaps(closed), closedPurpose.data.system.script, gaps(closedPurpose),
     asOwn, asked.length > 0],
    [true, [], false, ["option 2:1", "option 3:2"], "", ["choice 1", "choice 2", "option 2:1"], null, true]);
  check("None: a choice answered empty leaves out every line naming it", [RAC.fillChoice("a $choice2;\nb $choice;", "$choice2", ""), RAC.fillChoice("a $choice2;", "$choice2", "x")],
    ["b $choice;", "a x;"]);
  const P = read("templates", "parts", "actor-progression.hbs");
  check("Set Racial Options beside the Racial Grants' title while any is left, through the same window",
    [P.includes('data-action="setRacialOptions"'), P.includes("{{#if racialUnanswered}}"),
     read("module", "sheets", "actor-character-sheet.mjs").includes("setRacialOptions: DBUCharacterSheet._onSetRacialOptions,"),
     read("module", "race-traits.mjs").includes("const answers = await askPages(`${actor.name} - Racial Options`, pagesFor);")],
    [true, true, true, true]);
}

// No duplicates (the user's, 2026-11-28): a character's syncs one after another, each working out what is still missing; a Trait had
// already by the time its window is answered not given again.
{
  let order = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const fake = { uuid: "Actor.dup", type: "character", system: { race: "" }, items: [], getFlag: () => undefined, setFlag: async () => {} };
  const first = RT.syncRaceTraits(fake).then(() => order.push("first"));
  const second = RT.syncRaceTraits(fake).then(() => order.push("second"));
  await Promise.all([first, second]);
  const RTS = read("module", "race-traits.mjs");
  check("a second sync waits for the first; a Trait had already (or a Factor Trait in its place) skipped as the window's answers are given",
    [order, RTS.includes("const run = before.catch(() => {}).then(() => syncNow(actor, options));"),
     RTS.includes("if (had(file.id) || (extra.exchangedFor && had(extra.exchangedFor))) return;")], [["first", "second"], true, true]);
}

// Functional Purpose's pencil (the user's, 2026-11-28): its 1st choice's Rank, already in the Skills, counted once for the 2+ Ranks list.
{
  const RAC = await import(modUrl("racial.mjs"));
  const rowsWith = async ranks => {
    const owner = { system: { skills: { investigation: { ranks } } } };
    const item = { actor: owner, flags: { "dbu-ttrpg": { sourceId: "functional-purpose" } },
      system: { chosen: [{ key: "functional-purpose", value: "investigation" }, { key: "functional-purpose#2", value: "" }] } };
    return (await RAC.choiceRowsOf(item))[1].options.map(option => option.value);
  };
  check("2nd choice: Investigation at 1 Rank (the Trait's own) not offered; at 2 (one more of its own) offered; None always",
    [await rowsWith(1), await rowsWith(2)], [[""], ["", "investigation"]]);
}

// The user's, 2026-11-28: Enhanced Organism's "additional" Saving Throw not the Android's own Cognitive; a Multi-Option's second pick added
// beside the first; Functional Purpose kept where its exchange was not said, and asked by Set Racial Options.
{
  const RAC = await import(modUrl("racial.mjs"));
  const androidActor = { type: "character", system: { race: "android", racialPicks: [] }, items: [], getFlag: () => undefined };
  const with_ = async save => (await RAC.racialItemFrom(getTrait("technological-being"), androidActor, { answers: { choices: {},
    options: { 2: ["enhanced-organism"], 3: ["surging-power", "hyper-resilience"] }, optionChoices: { "enhanced-organism": save } } }))
    .data.system.chosen.filter(entry => entry.key === "option").map(entry => entry.value);
    const willpower = await RAC.racialItemFrom({ ...getTrait("saiyan-genes") }, androidActor, { answers: { choices: { 1: "cognitive" }, options: {}, optionChoices: {} } });
  check("only an \"additional\" Save leaves the race's own out (chooseExceptRacial): a Gene's \"Any\" may be the Android's Cognitive",
    [getTrait("enhanced-organism").chooseExceptRacial, willpower.data.system.chosen.map(entry => entry.value)], [true, ["cognitive"]]);
check("Enhanced Organism's Save: Impulsive taken, Cognitive (the Android's own) not offered - the Option left unanswered",
    [await with_("impulsive"), await with_("cognitive")], [["enhanced-organism", "surging-power", "hyper-resilience"], ["surging-power", "hyper-resilience"]]);
  const being = { id: "i-tb", type: "racial", system: { chosen: [{ key: "option", value: "enhanced-organism" }] }, flags: { "dbu-ttrpg": { sourceId: "technological-being" } } };
  const purpose = { id: "i-fp", type: "racial", system: { chosen: [] }, flags: { "dbu-ttrpg": { sourceId: "functional-purpose" } } };
  const withEO = { ...androidActor, items: [being, purpose] };
  check("Functional Purpose held with Enhanced Organism chosen: an exchange owed, so Set Racial Options lists it",
    [RT.owedExchange(withEO, purpose), RT.owedExchange(withEO, being)], ["alternate-upbringing", ""]);
  const RACSRC = read("module", "racial.mjs"), RTS = read("module", "race-traits.mjs");
  check("wired: a Multi-Option's second pick beside the first; Functional Purpose given where its exchange was not said; its exchange page in Set Racial Options",
    [RACSRC.includes("const old = replacing || ((sameEffect.length >= asks) ? (sameEffect[0] ?? \"\") : \"\");"),
     RTS.includes("    else await give(file);"),
     RTS.includes("if (picked && actor.items.get(swap.item.id) && await exchangeRaceTrait(actor, swap.item.id, picked)) written++;")],
    [true, true, true]);
}

// An Option effect left short (the user's, 2026-11-28): its text still lists what may yet be chosen; full, only what was chosen.
{
  const RAC = await import(modUrl("racial.mjs"));
  const text = getTrait("technological-being").text;
  const shown = chosen => RAC.racialTraitLines({ type: "racial", flags: { "dbu-ttrpg": { sourceId: "technological-being" } },
    system: { text, chosen: chosen.map(value => ({ key: "option", value })) } }).map(line => line.html).join(" ");
  const one = shown(["enhanced-organism", "surging-power"]);
  const full = shown(["enhanced-organism", "surging-power", "hyper-resilience"]);
  check("Technological Being with one of its (3) two: Surging Power and the rest of the list (Weapon Ports...); with both, only those two",
    [one.includes("Surging Power"), one.includes("Weapon Ports"), one.includes("Construct"), full.includes("Weapon Ports"), full.includes("Hyper Resilience")],
    [true, true, false, false, true]);
  globalThis.CSS = { escape: String };
  const RACSRC = read("module", "racial.mjs");
  check("its page lets an Option effect be left short, never over", [RACSRC.includes("const right = ticked.length <= Number(box.dataset.count);")], [true]);
}

// What a race's own Traits give by choice (the user's, 2026-11-28): pages of the race's window, and rows of the Trait's pencil.
{
  const RAC = await import(modUrl("racial.mjs"));
  const plan = race => RT.raceTraitPlan(actor("character", { race })).auto;
  const keys = (race, answers = new Map()) => RT.racePages(actor("character", { race }), plan(race), answers).map(page => page.key);
  const monster = { choices: {}, options: { 1: ["two-bestial-traits"] }, optionChoices: {} };
  const uncannyEffect = RAC.optionGroupsOf(getTrait("uncanny-monster"))[0]?.effect;
  const bio = new Map([["trait:uncanny-monster", { choices: {}, options: { [uncannyEffect]: ["two-bestial-traits"] }, optionChoices: {} }]]);
  const being = new Map([["trait:technological-being", { choices: {}, options: { 2: ["construct"], 3: ["extension-feature", "weapon-ports"] }, optionChoices: {} }]]);
  check("pages for what is given by choice: the Animals' Bestial Traits, Uncanny Monster's two Bestial as chosen, Weapon Ports' Weapons - Extension Feature's one Monstrous Trait given without asking",
    [keys("animal").filter(key => key.startsWith("grant:")), keys("bio-android", bio).filter(key => key.startsWith("grant:")),
     keys("android", being).filter(key => key.startsWith("grant:")), RAC.grantAuto(null, RAC.grantSpecsOf(getTrait("technological-being"), ["extension-feature"])[0])],
    [["grant:beast-of-a-kind:other:bestial:", "grant:bestial-presence:other:bestial:"], ["grant:uncanny-monster:other:bestial:two-bestial-traits"],
     ["grant:technological-being:weapons:weapon-ports"], ["extension-attack"]]);
  // The pencil: Uncanny Monster with Two Bestial Traits, one given - two rows, the first that one, the second empty; each listing the
  // Bestial Traits not had, but its own.
  const uncanny = { id: "i-um", type: "racial", flags: { "dbu-ttrpg": { sourceId: "uncanny-monster" } },
    system: { chosen: [{ key: "option", value: "two-bestial-traits" }] } };
  const arboreal = { id: "i-arb", type: "racial", flags: { "dbu-ttrpg": { sourceId: "arboreal", grantedBy: "i-um", grantedByOption: "two-bestial-traits" } }, system: {} };
  const owner = { type: "character", system: { race: "bio-android" }, items: [uncanny, arboreal] };
  uncanny.actor = owner;
  // One box for the two, its window - as the Wild Cards are picked (the user's, 2026-12-13): Arboreal picked in its row, not "had".
  const rows = (await RAC.choiceRowsOf(uncanny)).filter(row => row.pick);
  const umPlan = RAC.otherGrantPlan(uncanny, RAC.grantSpecsOf(getTrait("uncanny-monster"), ["two-bestial-traits"])[0]);
  check("its pencil: one box for the Bestial Traits the Option gives - the one given named, one left; Arboreal picked, not had; what is missing found",
    [rows.map(row => [row.which, row.current, row.left, row.choose]), umPlan.places, umPlan.had.includes("arboreal"), umPlan.pool.some(trait => trait.id === "arboreal"),
     RAC.unansweredOf(uncanny).filter(gap => gap.kind === "grant").map(gap => [gap.spec.key, gap.missing])],
    [[["grantpick|other:bestial:two-bestial-traits", getTrait("arboreal").name, 1, 2]], ["arboreal", ""], false, true,
     [["other:bestial:two-bestial-traits", 1]]]);
}

// An Option with no text of its own shows its line from its Trait's list once chosen (the user's, 2026-12-13: Bestial Build's Thick Hide
// showed nothing).
{
  const RAC = await import(modUrl("racial.mjs"));
  const build = option => RAC.racialTraitLines({ flags: { "dbu-ttrpg": { sourceId: "bestial-build" } },
    system: { text: getTrait("bestial-build").text, chosen: [{ key: "option", value: option }] } }).map(line => line.html ?? "");
  const hide = build("thick-hide");
  check("Bestial Build with Thick Hide: its (2) and Thick Hide's own line under it, Slender's not",
    [hide.some(html => html.includes("Thick Hide [Passive]: Increase your Soak Value by 2(T)")), hide.some(html => html.includes("Slender [Passive]")),
     build("slender").some(html => html.includes("Slender [Passive]: Increase your Defense Value"))], [true, false, true]);
}

// A Trait's Description tab: one editor on what its row unfolds to; rewritten there, that is what the row shows; emptied, its text again
// (the user's, 2026-12-15: as a Maneuver's).
{
  const RAC = await import(modUrl("racial.mjs"));
  const file = getTrait("bestial-build");
  const item = (description, rewritten) => ({ flags: { "dbu-ttrpg": { sourceId: "bestial-build", ...(rewritten ? { descriptionRewritten: true } : {}) } },
    system: { text: file.text, description, chosen: [{ key: "option", value: "thick-hide" }] } });
  const html = RAC.traitTextHtml(item(file.description));
  const plain = item(file.description);
  const mine = item("<p>My own hide.</p>", true);
  const ITS = read("module", "sheets", "item-talent-sheet.mjs"), TD = read("templates", "parts", "talent-description.hbs");
  check("its editor opens on its printed text (the Option chosen in it); the description it was gained with is no rewrite; rewritten, the row shows it; the same as its text, or emptied, its text",
    [html.startsWith("<p>Bestial Build:"), html.includes("<p>\u2022 Thick Hide [Passive]"), RAC.traitRewritten(plain), RAC.racialTraitLines(plain).length > 1,
     RAC.traitRewritten(mine), RAC.racialTraitLines(mine).map(line => line.html), RAC.traitRewritten(item(html, true)), RAC.traitRewritten(item("", true))],
    [true, true, "", true, "<p>My own hide.</p>", ["<p>My own hide.</p>"], "", ""]);
  check("wired: the tab's one editor on descriptionValue, its text box gone; a submit carrying it unchanged saves nothing, a rewrite marked",
    [TD.includes("{{formInput fields.description value=descriptionValue enriched=enrichedDescription"), TD.includes("{{#each textLines as |line|}}"),
     ITS.includes("context.descriptionValue = traitRewritten(this.item) || traitTextHtml(this.item) || String(this.item.system.description ?? \"\");"),
     ITS.includes('foundry.utils.setProperty(data, "flags.dbu-ttrpg.descriptionRewritten", Boolean(htmlWordsOf(written)));'),
     ITS.includes("context.textLines = racialTraitLines(this.item).filter(line => line.addendum);")], [true, true, true, true, true]);
}

// Refresh Racial Traits brings a Trait's text up to date too, as its script (the site's update, 2026-12-17): Violent Rebuke's old (1).
{
  const file = getTrait("violent-rebuke");
  const oldText = file.text.replace(" If you do, while in a Form or Transcendent Enhancement, increase your Surgency by 1(T). If your base Tier of Power is 4+, double this bonus.", "");
  const written = [];
  const item = { id: "vr", type: "racial", flags: { "dbu-ttrpg": { sourceId: "violent-rebuke" } }, system: { text: oldText, script: file.script, chosen: [] } };
  const actor = { type: "character", system: { race: "neo-tuffle" }, items: [item], updateEmbeddedDocuments: async (type, changes) => { written.push(...changes); } };
  item.actor = actor; item.parent = actor;
  await RT.refreshTraitScripts(actor);
  check("Refresh Racial Traits: an old text made its file's again",
    [written.length, written[0]?._id, String(written[0]?.["system.text"] ?? "").includes("If your base Tier of Power is 4+, double this bonus.")], [1, "vr", true]);
}

// Last check (2026-11-28): a granted Other Trait with questions of its own gets its page; one window's grant pages do not offer twice.
{
  const RTS = read("module", "race-traits.mjs"), RACSRC = read("module", "racial.mjs");
  check("a granted Other Trait's own page (Bestial Build's Option) and its answers given through; a Trait chosen on another page not offered; rows kept by grantSlot",
    [RTS.includes("pages.push({ key: `granted:${id}`, title: `${file.name} - ${other.name}`,"), RACSRC.includes("function traitAnswerOf(grants, id) {"),
     RTS.includes("build: () => grantPage(spec, file, actor, { exclude }) });"), RACSRC.includes("function grantRows(given, count) {"),
     RTS.includes("const empty = emptyGrantRows(item, spec);")], [true, true, true, true, true]);
}

// Every race given headless (2026-11-28): a Unique Ability of either Type it gives (Namekian Techniques' Telekinesis) and a Talent it gives
// that asks something get their pages too; a page short of a choice leaves that part empty, never asks.
{
  const RAC = await import(modUrl("racial.mjs"));
  const keys = id => RAC.grantSpecsOf(getTrait(id)).map(spec => spec.key);
  const tele = Object.entries(getTrait("namekian-techniques") ?? {}).some(([key, value]) => (key === "grantsUnique") && String(value).includes("telekinesis"));
  globalThis.foundry.applications = { api: { DialogV2: { wait: async () => { throw new Error("asked"); } } } };
  const short = await RAC.racialItemFrom(getTrait("skills-of-a-genius"), null, { answers: { choices: { 1: "investigation" }, options: {}, optionChoices: {} } });
  delete globalThis.foundry.applications;
  check("Telekinesis's Type a page; Skills of a Genius answered short given with its first Skill only, nothing asked",
    [!tele || keys("namekian-techniques").includes("type:telekinesis"), short.data.system.chosen.map(entry => entry.key), short.data.system.script],
    // Its blocks naming a choice out, the rest kept (unansweredOwn - the user's, 2026-12-03).
    [true, ["skills-of-a-genius"], await RAC.unansweredOwn(getTrait("skills-of-a-genius"))]);
}

// Its text names what it replaced in brackets, as a Primary's Factor Trait prints it - not where it names one already.
{
  const RAC = await import(modUrl("racial.mjs"));
  const first = (id, exchangedFor) => RAC.racialTraitLines({ type: "racial", system: { factor: getTrait(id).owner, text: getTrait(id).text, chosen: [] },
    flags: { "dbu-ttrpg": { sourceId: id, exchangedFor } } })[0]?.html ?? "";
  check("an exchanged Factor Trait's text: \"Dormant Saiya Power (Body) [Blood of the Warrior]:\"; Alternative Warrior Race keeps its own [Powerful Physique]",
    [first("dormant-saiya-power", "blood-of-the-warrior").startsWith("Dormant Saiya Power (Body) [Blood of the Warrior]: "),
     first("alternative-warrior-race", "warriors-pride").startsWith("Alternative Warrior Race (Body) [Powerful Physique]: "),
     first("dormant-saiya-power", "").startsWith("Dormant Saiya Power (Body): ")], [true, true, true]);
}

const SHEET = read("module", "sheets", "actor-character-sheet.mjs");
const ENTRY = read("module", "dbu-ttrpg.mjs");
const TRAITS = read("templates", "parts", "actor-traits.hbs");
check("wired: Add Racial Trait only with Debug's toggle; the exchange button in place of the cross on a race Trait; the picks on Progression; the hooks; the reset once",
  [TRAITS.includes("{{#if system.debug.showAddRacialTrait}}"), TRAITS.includes('data-action="exchangeRacialTrait"'),
   read("templates", "parts", "actor-progression.hbs").includes('data-action="pickRacialTraits"'),
   read("templates", "parts", "actor-settings.hbs").includes('name="system.debug.showAddRacialTrait"'),
   SHEET.includes("exchangeRacialTrait: DBUCharacterSheet._onExchangeRacialTrait,"), ENTRY.includes("  registerRaceTraitHooks();"),
   ENTRY.includes('game.settings.get("dbu-ttrpg", "raceTraitsReset")')],
  [true, true, true, true, true, true, true]);

check("the exchange window is Add Racial Trait's (a search over the list, the Factor beside each, the race Trait to restore first); no cross on a race Trait; Settings' Refresh Racial Traits",
  [SHEET.includes('window: { title: `${this.actor.name} - Exchange ${item.name}` },'), SHEET.includes('placeholder="Type a Factor Trait"'),
   TRAITS.includes("{{else if entry.removable}}"), SHEET.includes("removable: !exchangeable(this.actor, item) && !isRaceTraitItem(item),"),
   read("templates", "parts", "actor-settings.hbs").includes('data-action="refreshRacialTraits"'), typeof RT.refreshRaceTraits],
  [true, true, true, true, true, "function"]);

{
  const start = SHEET.indexOf("  static async _onPickRacialTraits() {");
  const body = SHEET.slice(start, SHEET.indexOf("\n  }\n", start));
  check("the picks drawn in the Racial Skill Ranks' window: tiles by Category, each saying Secondary or Subrace; full slots shut the rest; written as it closes",
    [start > 0, body.includes('overlay.className = "dbu-benefit-overlay";'), body.includes('class="dbu-benefit-toggle'),
     body.includes('<span class="step">${kindOf(file)}</span>'), body.includes("const shut = !on && (picks.length >= plan.choose);"),
     body.includes('this.actor.update({ "system.racialPicks": picks })'), body.includes("DialogV2")],
    [true, true, true, true, true, true, false]);
}

console.log(failed ? `\n${failed} failing` : "\n0 failing");
if (failed) process.exitCode = 1;
