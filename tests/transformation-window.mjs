/**
 * The Transformation Maneuver's window (the owner's design and mockup, 2026-12-11; transformation-window.mjs). Run here against a stubbed
 * DialogV2 and a stand-in for its element: opened at its fixed size, clicked as a player would, and what it draws and answers read -
 * the Forms' Evolved Stages unfolding, Pinnacle's several, what leaves and what stays, Step-by-Step, Exhausting, the Higher Scales of the
 * Form in use, a Tier above yours greyed, the Aspects & Effects' hovers - and askTransformation / postTransformation carrying it on.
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
globalThis.Handlebars = { escapeExpression: s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;") };
globalThis.game = { combat: null, user: { targets: new Set() }, users: {}, settings: { get: () => false } };
// The overlay scrollbar's thumb (maneuvers.mjs overlayScrollbar) - made, never seen here.
globalThis.document = { createElement: () => ({ className: "", classList: { add() {}, remove() {} }, style: {} }) };

const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () => JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") };
};

// The window: its options kept; rendered on a stand-in element, the clicks of `script` played on it, its Transform pressed.
let opened = null;
let script = [];
let seen = [];
const node = () => ({ innerHTML: "", disabled: false, classList: { add() {}, remove() {} }, style: {}, appendChild() {}, addEventListener() {},
  contains: () => true, scrollHeight: 0, clientHeight: 0, scrollTop: 0, replaceChildren() {} });
class DialogStub {
  static async wait(options) {
    opened = options;
    const nodes = Object.fromEntries([".dbu-tf-list-body", ".dbu-tf-detail-body", ".dbu-tf-cost", ".dbu-tf-list", ".dbu-tf-detail",
      ".dbu-tf-maneuver", ".window-title", 'button[data-action="transform"]'].map(sel => [sel, node()]));
    const listeners = {};
    const root = { querySelector: sel => nodes[sel] ?? null, addEventListener: (type, fn) => (listeners[type] ??= []).push(fn) };
    options.render(null, { element: root });
    const look = () => ({ list: nodes[".dbu-tf-list-body"].innerHTML, detail: nodes[".dbu-tf-detail-body"].innerHTML,
      cost: nodes[".dbu-tf-cost"].innerHTML, blocked: nodes['button[data-action="transform"]'].disabled,
      foot: nodes[".dbu-tf-maneuver"].innerHTML, title: nodes[".window-title"].textContent });
    seen = [look()];
    for (const step of script) {
      if (step.click !== undefined) {
        const dataset = (step.click === "byname") ? { byname: "" } : String(step.click).includes(":") ? { step: step.click } : { pick: step.click };
        for (const fn of listeners.click ?? []) fn({ target: { closest: () => ({ dataset, disabled: false }) } });
      } else if (step.flag) {
        for (const fn of listeners.change ?? []) fn({ target: { dataset: { flag: step.flag }, checked: step.checked ?? true } });
      } else if (step.field) {
        for (const fn of listeners.change ?? []) fn({ target: { dataset: { field: step.field }, value: step.value } });
      }
      seen.push(look());
    }
    return options.buttons.find(button => button.action === "transform").callback();
  }
}
globalThis.foundry.applications = { api: { DialogV2: DialogStub } };

const { loadTraits, getTrait } = await import(modUrl("effects/traits.mjs"));
const M = await import(modUrl("maneuvers.mjs"));
const T = await import(modUrl("transformations.mjs"));
const { default: DBUTransformationData } = await import(modUrl("data/item-transformation.mjs"));
const W = await import(modUrl("transformation-window.mjs"));
await loadTraits();
await M.loadManeuvers();

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");

let ids = 0;
const transformation = (id, system = {}) => {
  const file = T.transformationFile(id);
  return { id: `t${++ids}`, name: file.name, type: "transformation", sort: ids, flags: {},
    system: new DBUTransformationData({ transformationId: id, ...system }, { strict: false }) };
};
const traitItem = (owner, traitId) => ({ id: `r${++ids}`, name: getTrait(traitId).name, type: "racial", flags: { "dbu-ttrpg": { sourceId: traitId } },
  system: { transformation: owner.id, script: getTrait(traitId).script, chosen: [] } });
const character = (list, { tier = 4 } = {}) => {
  const items = [...list];
  items.get = id => items.find(each => each.id === id);
  const actor = { name: "Goku", system: { tierOfPower: tier, stressBonus: 9, ki: { value: 50, max: 80 } }, items, getFlag: () => undefined };
  for (const item of items) item.parent = actor;
  return actor;
};
const open = async (actor, steps, options = {}) => {
  script = steps;
  return W.transformationWindow(actor, { name: "Transformation" }, { rolls: true, overwhelm: 0, enhancedOpen: false, ...options });
};
const strip = html => String(html).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// --- Opened -------------------------------------------------------------------------------------------------------------------
const ss1 = transformation("super-saiyan-1", { active: true, mastery: 1 });
const ss2 = transformation("super-saiyan-2", { mastery: 1 });
const fp = transformation("full-power-evolved");
const pc = transformation("perfected-constraint");
const kk = transformation("kaioken", { active: true, grade: 2 });
const light = transformation("lightspeed-mode");
const goku = character([ss1, ss2, fp, pc, kk, light]);
{
  await open(goku, []);
  check("one window, fixed: 860 by 600, not resizable, its own class",
    [opened.position, opened.window.resizable, opened.classes], [{ width: 860, height: 600 }, false, ["dbu-dialog", "dbu-tf-window"]]);
  const list = strip(seen[0].list);
  check("In use, Forms, Enhancements and one by name; nothing picked, Transform held",
    [list.startsWith("In use Super Saiyan 1 in use"), list.includes("Forms Stress Super Saiyan 2"), list.includes("Enhancements Stress Lightspeed Mode"),
     list.endsWith("Another, by name…"), seen[0].blocked], [true, true, true, true, true]);
  check("an Enhancement not Transcended says what it replaces", seen[0].list.includes("replaces Kaioken"), true);
  check("no Evolved Stage shown till its Form is clicked", list.includes("Full Power"), false);
  check("a Form's line says its Form Type and Stage; a Stress written by Grade is a dash, not NaN",
    [list.includes("Alternate Form · Stage 2"), list.includes("NaN")], [true, false]);
}

// --- A Form clicked: its Evolved Stages unfold; Pinnacle keeps two -----------------------------------------------------------------
{
  const answer = await open(goku, [{ click: ss2.id }, { click: fp.id }, { click: pc.id }]);
  const [, onForm, oneStage, both] = seen;
  check("Super Saiyan 2 clicked: picked, its Stages unfolded under it - those it fits",
    [onForm.list.includes(`data-pick="${fp.id}"`), onForm.list.includes(`data-pick="${pc.id}"`), strip(onForm.detail).includes("Super Saiyan 1 → Super Saiyan 2")],
    [true, true, true]);
  check("from Super Saiyan 1: Step-by-Step 2 lower (same Line), Super Saiyan 1 leaves, Kaioken stays",
    [strip(onForm.detail).includes("Step-by-Step (Super Saiyan 1 into Super Saiyan 2, same Line) -2"),
     strip(onForm.detail).includes("One Form at a time: entering Super Saiyan 2, you leave Super Saiyan 1."), strip(onForm.detail).includes("Kaioken stays")],
    [true, true, true]);
  check("Full Power then Perfected Constraint: both kept (Full Power is Pinnacle), entered with the Form as one Stress Test",
    [strip(both.detail).includes("Super Saiyan 2 + Full Power + Perfected Constraint"), strip(both.detail).includes("Pinnacle: on top of another"),
     strip(both.detail).includes("one Stress Test"), strip(oneStage.cost)], [true, true, true, "1 Action · enters 2 Transformations"]);
  check("what it answers: the Form, its Stages, their names, the highest Tier entered",
    [answer.itemId, answer.stageIds, answer.name, answer.intoTier, answer.form],
    [ss2.id, [fp.id, pc.id], "Super Saiyan 2 + Full Power + Perfected Constraint", T.enteringTier(ss2, { stages: [fp, pc] }, goku.items), true]);
  check("its Requirement the one stressRequirementFor works out",
    answer.requirement, T.stressRequirementFor(goku, ss2, { stages: [fp, pc], grade: 1, prelude: false, transcended: false }).requirement);
}
{
  // Two that do not go together: the second in place of the first; the Form clicked again, back to it alone; again, nothing.
  const answer = await open(goku, [{ click: ss2.id }, { click: pc.id }, { click: pc.id }, { click: ss2.id }]);
  check("a Stage clicked again is unpicked; the Form clicked again with none picked folds it", [strip(seen[3].cost), seen[4].blocked, answer],
    ["1 Action · enters 1 Transformation", true, null]);
}

// --- The Form in use: its Stages on it, it stays -----------------------------------------------------------------------------------
{
  const answer = await open(goku, [{ click: ss1.id }, { click: fp.id }]);
  check("Super Saiyan 1 in use clicked: its Stages open, nothing picked (no Scaling) - choose a Stage, it stays",
    [strip(seen[1].detail), seen[1].list.includes(`data-pick="${fp.id}"`)], ["Choose an Evolved Stage of Super Saiyan 1 - it stays in use.", true]);
  check("Full Power on it: Super Saiyan 1 stays, Step-by-Step 2 lower over its Form, entered alone",
    [strip(seen[2].detail).includes("Super Saiyan 1 + Full Power"), strip(seen[2].detail).includes("Step-by-Step (an Evolved Stage over its Form) -2"),
     answer.itemId, answer.stageIds, answer.name], [true, true, fp.id, [], "Full Power"]);
}

// --- Down to the Form in use: a lower Stage (the owner's, 2026-12-19) -----------------------------------------------------------------
{
  const fpOn = transformation("full-power-evolved", { active: true });
  const kk2 = transformation("kaioken", { active: true, grade: 2 });
  const ss1b = transformation("super-saiyan-1", { active: true, mastery: 1 });
  const answer = await open(character([ss1b, fpOn, kk2]), [{ click: ss1b.id }]);
  check("Super Saiyan 1 clicked with Full Power on it: picked - down to it alone, Full Power leaves, Kaioken stays, its Stress Test as usual",
    [strip(seen[1].detail).includes("A lower Stage: down to Super Saiyan 1 alone, its Evolved Stages left"), strip(seen[1].detail).includes("Full Power leaves"),
     strip(seen[1].detail).includes("Kaioken stays"), seen[1].blocked, answer.itemId, answer.stageIds, answer.name],
    [true, true, true, false, ss1b.id, [], "Super Saiyan 1"]);
  const pc2 = transformation("perfected-constraint");
  const back = await open(character([ss1b, fpOn, kk2, pc2]), [{ click: ss1b.id }, { click: pc2.id }, { click: pc2.id }]);
  check("a Stage picked on it and unpicked: back down to Super Saiyan 1 alone",
    [strip(seen[2].detail).includes("Super Saiyan 1 + Perfected Constraint"), strip(seen[3].detail).includes("A lower Stage: down to Super Saiyan 1 alone"),
     back.itemId, back.stageIds], [true, true, ss1b.id, []]);
  const sign = transformation("ultra-instinct-sign", { active: true, mastery: 2 });
  const trueUI = transformation("true-ultra-instinct", { active: true });
  const aui = transformation("autonomous-ultra-instinct", { active: true, mastery: 1 });
  const kk3 = transformation("kaioken", { active: true, grade: 1 });
  await open(character([sign, trueUI, aui, kk3], { tier: 6 }), [{ click: sign.id }]);
  const detail = strip(seen[1].detail);
  const signLow = transformation("ultra-instinct-sign", { active: true });
  const auiLow = transformation("autonomous-ultra-instinct", { active: true });
  const completeHeld = transformation("ultra-instinct-complete");
  await open(character([signLow, auiLow, completeHeld], { tier: 6 }), [{ click: completeHeld.id }]);
  check("into Complete from Sign: no Exhausting for leaving Sign - a higher Stage of its Line (the owner's)",
    strip(seen[1].detail).includes("Exhausting: none - Ultra Instinct “Sign” is left for a higher Stage of its Line."), true);
  await open(character([sign, trueUI, aui, kk3], { tier: 6 }), [{ click: sign.id }]);
  check("from True Ultra Instinct down to Sign: True leaves, so every Enhancement (My Ultra Instinct (5)) but Autonomous Ultra Instinct, "
    + "which Sign's Linked enters again",
    [detail.includes("True Ultra Instinct leaves"), detail.includes("Kaioken leaves"), detail.includes("Autonomous Ultra Instinct stays")], [true, true, true]);
}

// --- Enhancements: they don't stack, but a Transcended one counts as a Form ------------------------------------------------------
{
  await open(goku, [{ click: light.id }, { flag: "transcended" }]);
  check("Lightspeed Mode: Kaioken leaves; Transcended, Kaioken stays and Super Saiyan 1 leaves",
    [strip(seen[1].detail).includes("Kaioken leaves"), strip(seen[1].detail).includes("They don't stack: entering it, you leave Kaioken."),
     strip(seen[2].detail).includes("Kaioken stays"), strip(seen[2].detail).includes("Super Saiyan 1 leaves") || seen[2].detail.includes("form leaves")],
    [true, true, true, true]);
  check("its Transcended box hovers the Transcendent Aspect's text, under Aspects & Effects",
    [seen[1].detail.includes("Aspects &amp; Effects"), seen[1].detail.includes(Handlebars.escapeExpression(String(T.aspectFile("transcendent").text).trim()))],
    [true, true]);
}

// --- The Form in use with Scaling: another number of its Higher Scales --------------------------------------------------------------
{
  const pb = transformation("power-boost", { active: true, mastery: 1, scales: 0 });
  const initial = traitItem(pb, "power-boost-initial-power");
  const ssj = transformation("super-saiyan-1");
  const ssj2 = transformation("super-saiyan-2");
  const boosted = character([pb, initial, ssj, ssj2]);
  const most = T.mostScales(pb, boosted.items);
  const answer = await open(boosted, [{ click: pb.id }]);
  check("Power Boost in use clicked: picked for its Higher Scales, one up; the path and the cost say so",
    [strip(seen[1].detail).includes("Power Boost · Higher Scale 0 → Power Boost · Higher Scale 1"), strip(seen[1].cost).endsWith("Higher Scales 0 → 1"),
     answer.itemId, answer.scales, seen[0].list.includes(`in use · Higher Scale 0/${most}`)], [true, true, pb.id, 1, true]);
  // Exhausting: Power Boost left for Super Saiyan 1 (Tier 2, not higher) - said; for Super Saiyan 2 (Tier 3) - none. Without Initial
  // Power, which takes its Exhausting off.
  const plain = transformation("power-boost", { active: true });
  await open(character([plain, ssj, ssj2]), [{ click: ssj.id }, { click: ssj2.id }]);
  check("Exhausting: leaving Power Boost for Tier 2 warned, for Tier 3 none; Step-by-Step 1 lower into another Line",
    [strip(seen[1].detail).includes("Exhausting: leaving Power Boost - Stress Exhaustion and Impediment"),
     strip(seen[2].detail).includes("Exhausting: none - Power Boost is left for a higher Tier of Power Requirement (3 over 2)."),
     strip(seen[2].detail).includes("Step-by-Step (Power Boost into Super Saiyan 2) -1")], [true, true, true]);
  // At its highest: Transform held.
  const top = transformation("power-boost", { active: true, mastery: 1, scales: most });
  const topTrait = traitItem(top, "power-boost-initial-power");
  await open(character([top, topTrait]), [{ click: top.id }]);
  check("at its highest Higher Scale: Transform held, and why", [seen[1].blocked, strip(seen[1].detail).includes("At its highest Higher Scale")], [true, true]);
}

// --- Above your Tier of Power: greyed and warned, enterable ----------------------------------------------------------------------
{
  const low = character([transformation("super-saiyan-2")], { tier: 2 });
  const [only] = low.items;
  const answer = await open(low, [{ click: only.id }]);
  check("Super Saiyan 2 at Tier 2: its row greyed, the warning said, and it may still be entered",
    [seen[0].list.includes("above") && seen[0].list.includes("Tier 3 - above yours"),
     strip(seen[1].detail).includes("Tier of Power Requirement 3, above yours (2) - you may enter it anyway."), seen[1].blocked, answer.itemId],
    [true, true, false, only.id]);
}

// --- Enhanced Transformation: its tick on a Form, hovering its line; +2 on the Stress Test ----------------------------------------
{
  await open(goku, [{ click: ss2.id }, { flag: "enhanced" }], { enhancedOpen: true });
  const line = (/^\(2\)-.*$/m.exec(getTrait("enhanced-transformation").text) ?? [""])[0];
  check("Enhanced Transformation's box hovers its (2) line; ticked, +2 on the Stress Test and 3 Actions",
    [seen[1].detail.includes(Handlebars.escapeExpression(`Enhanced Transformation ${line}`)), strip(seen[2].detail).includes("Enhanced Transformation 2"),
     strip(seen[2].cost).startsWith("3 Actions")], [true, true, true]);
}

// --- What functions as it: Divine Pulse, Holy Transformation ------------------------------------------------------------------------
{
  script = [{ click: ss2.id }];
  await W.transformationWindow(goku, { ...M.getManeuver("divine-pulse"), maneuverId: "divine-pulse" }, { rolls: true, actionsSpent: 2 });
  check("Divine Pulse with 2 Actions: the Stress Bonus 2 lower on the roll, and 2 Actions counted",
    [strip(seen[1].detail).includes("Roll 1d10 + 9 − 2 (Stress Bonus, Divine Pulse: 1 lower for each Action spent)"), strip(seen[1].cost).startsWith("2 Actions")],
    [true, true]);
  script = [{ click: ss2.id }];
  await W.transformationWindow(goku, { ...M.getManeuver("holy-transformation"), maneuverId: "holy-transformation" }, { rolls: false });
  check("Holy Transformation: no Stress Test; a Transformation without the God Ki Aspect flagged and warned, still enterable",
    [strip(seen[1].detail).includes("Holy Transformation: no Stress Test."), seen[0].list.includes("no God Ki Aspect"),
     strip(seen[1].detail).includes("Holy Transformation enters a Transformation with the God Ki Aspect - Super Saiyan 2 has none."), seen[1].blocked],
    [true, true, true, false]);
}

// --- The Maneuver picked at its foot (the owner's, 2026-12-11) ---------------------------------------------------------------------
{
  const def = id => ({ ...M.getManeuver(id), itemId: `m-${id}` });
  const choice = (id, extra = {}) => ({ itemId: `m-${id}`, maneuver: def(id), name: M.getManeuver(id).name, blocked: "", least: 1, most: 1,
    limit: "", usesLeft: null, price: 0, perAction: false, pool: "Ki Point", stressPerAction: Number(M.getManeuver(id).stressPerAction) || 0,
    noStressTest: Boolean(M.getManeuver(id).noStressTest), entersAspect: String(M.getManeuver(id).entersAspect ?? ""),
    text: String(M.getManeuver(id).text ?? "").trim(), ...extra });
  const choices = [choice("transformation"), choice("divine-pulse", { most: 2, price: 4, prices: [4, 7], perAction: true, pool: "Divine Ki Point", limit: "1/Round", usesLeft: 1 }),
    choice("holy-transformation", { blocked: "no uses left this encounter" })];
  script = [{ click: ss2.id }, { field: "man", value: "m-divine-pulse" }, { click: "actions:1" }, { click: "actions:1" }];
  const answer = await W.transformationWindow(goku, def("transformation"), { rolls: true, choices });
  check("at its foot: the Maneuvers that function as it, the one used picked, one with no uses left said and not picked; no Actions for it",
    [seen[0].foot.includes('<option value="m-transformation" selected>Transformation</option>'),
     seen[0].foot.includes('<option value="m-holy-transformation" disabled>Holy Transformation - no uses left this encounter</option>'),
     seen[0].foot.includes('data-step="actions:1"')], [true, true, false]);
  check("Divine Pulse picked: its Actions beside it, its title, the Stress Bonus 1 lower, 1 Action and its Divine Ki in the footer",
    [seen[2].foot.includes('data-step="actions:1"'), seen[2].title, strip(seen[2].detail).includes("Roll 1d10 + 9 − 1 (Stress Bonus, Divine Pulse: 1 lower for each Action spent)"),
     strip(seen[2].cost).startsWith("1 Action · Divine Ki Point Cost 4")], [true, "Goku - Divine Pulse", true, true]);
  check("2 Actions, no more: 2 lower, its price as it is paid - what is taken off it, once -, and what it answers",
    [strip(seen[4].detail).includes("Roll 1d10 + 9 − 2"), strip(seen[4].cost).startsWith("2 Actions · Divine Ki Point Cost 7"),
     answer.maneuverItemId, answer.actionsSpent], [true, true, "m-divine-pulse", 2]);
  check("its hover the Maneuver's own text", seen[2].foot.includes(Handlebars.escapeExpression(String(M.getManeuver("divine-pulse").text).trim())), true);
}
{
  const use = read("module", "use-maneuver.mjs");
  const chat = read("module", "chat.mjs");
  check("no Actions window before it; the Maneuvers offered; another picked held to its uses, its Special/God lock and what permits it",
    [use.includes("  if (maneuver.transforms) return least;"),
     // Granted for one thing only (maneuver.into, 2026-12-12): no other Maneuver at its foot.
     use.includes("const into = await askTransformation(actor, maneuver, actionsSpent, { choices: maneuver.into ? [] : await transformingChoices(actor, maneuver), vet });"),
     use.includes("if (maneuverUsesLeft(actor, picked) <= 0) {"), use.includes("const why = whyNotSpecial(actor, picked);"),
     use.includes("if (!permitted(actor, picked, { outOfSequence })) return false;"),
     use.includes("const needed = (outOfSequence ? enhanced : actions) + longLevel;")],
    [true, true, true, true, true, true]);
  // Held before anything is spent: the vet asked as the window closes, ahead of Enhanced Transformation's 2 Actions and its once an Encounter.
  const askAt = chat.indexOf("export async function askTransformation(");
  const vetAt = chat.indexOf("if (vet && !await vet(maneuver, actionsSpent + enhancedActions, longActions, enhancedActions)) return null;", askAt);
  const spendAt = chat.indexOf("if (await spendActions(actor, 2) === false) return false;", askAt);
  check("the Maneuver picked and its Actions held to its limits before Enhanced Transformation spends anything", [vetAt > askAt, vetAt < spendAt], [true, true]);
  check("and nothing spent before the Stress Test's window is answered", chat.indexOf("if (!ready || !await payEnhanced()) return null;", askAt)
    > chat.indexOf("const ready = await prepareRoll(actor, [], `${name}: Stress Test`", askAt), true);
  check("askTransformation goes on with the Maneuver and Actions picked - what is rolled, said and paid",
    [chat.includes("if (picked && (picked.itemId !== (maneuver.itemId ?? \"\"))) maneuver = picked.maneuver;"),
     chat.includes("rolls = !maneuver.noStressTest;"), chat.includes("return { name, roll: true, requirement: asked.requirement, parts, automatic, ...entering, ...chosenManeuver };")],
    [true, true, true]);
}

// --- A Graded one: its Grade chosen in Aspects & Effects, its Stress Test and Tier its Grade's --------------------------------------
{
  const k1 = transformation("kaioken", { grade: 1 });
  const s1 = transformation("super-saiyan-1");
  const graded = character([s1, k1]);
  const answer = await open(graded, [{ click: k1.id }, { click: "grade:1" }, { click: "grade:1" }]);
  check("Kaioken's row says its Grades; picked, a Grade box (the Graded Aspect's text on hover) - Grade 3: its Stress 10",
    [seen[0].list.includes("Grades 1~6"), seen[1].detail.includes('data-step="grade:1"'),
     seen[1].detail.includes(Handlebars.escapeExpression(String(T.aspectFile("graded").text).trim())),
     strip(seen[3].detail).includes("Kaioken 10"), answer.grade, answer.requirement], [true, true, true, true, 3, 10]);
  await open(graded, [{ click: k1.id }, { click: "grade:1" }, { click: "grade:1" }, { click: "grade:1" }]);
  check("its Grade's label and what it needs said beside it: Grade 3 x4; Grade 4 x10, needs Mastery 1 (not refused)",
    [strip(seen[3].detail).includes("1~6 · x4"), strip(seen[4].detail).includes("1~6 · x10 · needs Mastery 1 (said, not refused)"), seen[4].blocked],
    [true, true, false]);
  const k2 = transformation("kaioken", { active: true, grade: 2 });
  const inUse = character([k2]);
  const again = await open(inUse, [{ click: k2.id }, { click: "grade:1" }]);
  check("Kaioken in use: G2 on its row; picked, from its Grade - one up, Grade 3, its path G2 → G3",
    [seen[0].list.includes(">G2<"), strip(seen[2].detail).includes("Kaioken G2 → Kaioken G3"), again.grade], [true, true, 3]);
}

// --- One by name ------------------------------------------------------------------------------------------------------------------
{
  const answer = await open(goku, [{ click: "byname" }, { field: "name", value: "Super Saiyan Blue" }, { field: "typedRequirement", value: "20" }]);
  check("Another, by name: its name and Requirement typed", [answer.itemId, answer.name, answer.requirement], ["", "Super Saiyan Blue", 20]);
}

// --- Carried on -------------------------------------------------------------------------------------------------------------------
{
  const chat = read("module", "chat.mjs");
  check("askTransformation opens it, and enters its Stages with the Form (postTransformation), Exhausting against the Tier entered",
    [chat.includes('(await import("./transformation-window.mjs")).transformationWindow(actor, maneuver, { rolls, overwhelm, enhancedOpen,\n    actionsSpent, choices });'),
     chat.includes("for (const id of into.stageIds ?? []) {"), chat.includes("if (stage) await T.enterTransformation(actor, stage, { intoTier: into.intoTier, beside: [item?.id, ...into.stageIds].filter(Boolean) });"),
     chat.includes("stageIds: stageItems.map(each => each.id), intoTier: asked.intoTier,"), chat.includes("const name = asked.name || item?.name;")],
    [true, true, true, true, true]);
  const css = read("styles", "dbu-ttrpg.css");
  check("its columns scroll on their own; a row above your Tier greyed",
    [css.includes(".dbu-tf-window .dbu-tf .dbu-tf-list, .dbu-tf-window .dbu-tf .dbu-tf-detail { overflow-y: auto; min-height: 0; position: relative; }"),
     css.includes(".application.dbu-dialog .window-content .dbu-tf button.dbu-tf-row.above { opacity: 0.5; }")], [true, true]);
  // Its rules are its own (the user's, 2026-12-12: a sheet row with a long Prerequisite pushed right - its head's justify-content leaked onto
  // the sheet's Transformations, which share dbu-tf-head, dbu-tf-list, dbu-tf-detail, dbu-tf-row, dbu-tf-chip): none unscoped.
  const sheetClasses = [...new Set([...read("templates", "parts", "actor-transformations.hbs").matchAll(/\b(dbu-tf-[a-z-]+)/g)].map(match => match[1]))];
  const windowBlock = css.slice(css.indexOf("/* The Transformation Maneuver's window"));
  const leaking = windowBlock.split("\n").filter(line => /^[^ /}@]/.test(line) && line.includes("{"))
    .flatMap(line => line.split("{")[0].split(",").map(part => part.trim()))
    .filter(selector => sheetClasses.some(name => new RegExp(`^\\.${name}(?![\\w-])`).test(selector)));
  check("its rules scoped to it: none of the sheet's own classes styled unscoped", leaking, []);
  // Nor under `.dbu-tf` alone - the sheet's Transformations panel is a `.dbu-tf` too (the user's, 2026-12-14: its list held to a fixed
  // height with a scroll of its own, by the window's `height: 100%`): under the window's own `.dbu-tf-window`.
  const rootLoose = windowBlock.split("\n").filter(line => /^[^ /}@]/.test(line) && line.includes("{"))
    .flatMap(line => line.split("{")[0].split(",").map(part => part.trim())).filter(selector => /^\.dbu-tf(?![\w-])/.test(selector));
  check("none under `.dbu-tf` alone, which the sheet's panel is too", rootLoose, []);
}

// --- Granted for one thing only (the user's, 2026-12-12: "hacelo generico") -------------------------------------------------------
// Specialized Transformation (3), Deep Red (6), True Power of the Saiyan Race (4), Enhanced Fusion (4), Fake Moon...: the window lists only
// what it may enter (transformations.mjs intoTerms / intoMatches; maneuver.into).
{
  const only = async (into, steps = []) => {
    script = steps;
    return W.transformationWindow(goku, { name: "Transformation", into, intoBy: "Specialized Transformation" }, { rolls: true });
  };
  const answer = await only("super-saiyan-2 noLong");
  const list = strip(seen[0].list);
  check("by its id: that one alone listed and picked as it opens, nothing by name, said in its head",
    [list.includes("Super Saiyan 2"), list.includes("Lightspeed Mode"), list.includes("Another, by name"), answer?.itemId,
     opened.content.includes("Through <b>Specialized Transformation</b> - only what it names")],
    [true, false, false, ss2.id, true]);
  await only("aspect:super-saiyan-form");
  check("by an Aspect: the Forms with it, not an Enhancement without", [strip(seen[0].list).includes("Super Saiyan 2"), strip(seen[0].list).includes("Lightspeed Mode")],
    [true, false]);
  const graded = await only("kaioken grade:6", [{ click: kk.id }]);
  const most = T.gradesOf(T.fileOf(kk));
  check("held to a Grade: Kaioken in use picked, at that Grade (or its highest), no steps for it",
    [graded?.itemId, graded?.grade, seen[1].detail.includes('data-step="grade:1"')], [kk.id, Math.min(6, most), false]);
  await only("enhancement untranscended");
  check("Enhancements only: no Form listed", [strip(seen[0].list).includes("Super Saiyan 2"), strip(seen[0].list).includes("Lightspeed Mode")], [false, true]);
  await only("wrathful");
  check("none of theirs: said so", [strip(seen[0].list).includes("Nothing of yours Specialized Transformation may enter."), T.intoOpen(goku, "wrathful"),
    T.intoOpen(goku, "super-saiyan-2")], [true, false, true]);
  // What an effect hands it: "This" the Trait's own Transformation, "keeps:entered" the one the Moment entered.
  const deep = traitItem(kk, "kaioken-deep-red");
  goku.items.push(deep);
  check("resolveInto: This the Trait's Transformation, keeps:entered the one entered; This with none behind it matches nothing",
    [T.resolveInto(goku, "This grade:6", { sourceId: deep.id }), T.resolveInto(goku, "$x keeps:entered", null, { enteredId: "t9" }),
     T.intoOpen(goku, T.resolveInto(goku, "This", { sourceId: "missing" }))],
    ["kaioken grade:6", "$x keeps:t9", false]);
  goku.items.pop();
  const R = read("module", "transformation-window.mjs");
  check("one it would leave that must stay is said; never Transcended where it says",
    [R.includes("if (kept && leaving.has(kept.id)) warns.push(`Entering it leaves ${esc(kept.name)} - ${esc(intoBy)} enters one that can be used with it (the table may let it).`);"),
     R.includes('has(pick, "transcendent") && !into?.untranscended) opts.push(')], [true, true]);
  const scriptOf = id => getTrait(id)?.script ?? "";
  check("its effects: Specialized Transformation, Concentrated Power, Scalding Assault, That Actually Hurt, Enhanced Fusion, Deep Red, True Power",
    [scriptOf("specialized-transformation").includes('offerTransformationInto("$choice noLong keeps:entered");'),
     scriptOf("immensely-wrathful-concentrated-power-of-the-great-ape").includes('offerTransformationInto("wrathful");'),
     /transformationOutOfSequence\("This"\);/.test(scriptOf("boiling-rage-scalding-assault")),
     /transformationOutOfSequence\("This"\);/.test(scriptOf("seething-fury-that-actually-hurt")),
     scriptOf("enhanced-fusion").includes('transformationOutOfSequence("enhancement untranscended");'),
     scriptOf("kaioken-deep-red").includes('transformationOutOfSequence("This grade:6");'),
     scriptOf("full-power-super-saiyan-true-power-of-the-saiyan-race").includes('transformationOutOfSequence("aspect:super-saiyan-form");')],
    Array(7).fill(true));
  // Deep Red (5) (the user's, 2026-12-12): "elegis cualquier grado menos el sexto" - Kaioken in use at 6, any lower.
  kk.system.grade = 6;
  const lower = await only("kaioken gradeBelow:6", [{ click: "grade:1" }, { click: "grade:-1" }]);
  kk.system.grade = 2;
  check("a Grade below the one named: Kaioken in use picked as it opens at 5, never above it, lower ones open",
    [lower?.itemId, seen[0].detail.includes("lower than 6"), seen[1].detail.includes("<b>5</b>"), lower?.grade], [kk.id, true, true, 4]);
  check("Deep Red (5): ending the turn in the 6th Grade, a button for the Transformation Maneuver, its Grades lower",
    [scriptOf("kaioken-deep-red").includes('[automatic/end-of-turn, effect 5]\nrequires $G >= 6;\nofferTransformationInto("This gradeBelow:6");')], [true]);
  // Power of the Bottle (1), Mad Dog Attack (1): a State's place taken (insteadOfState), asked as it would be entered.
  const RT = read("module", "effects", "moments-runtime.mjs");
  const chatNow = read("module", "chat.mjs");
  check("a State's place taken: asked as an effect would enter it, the Transformation Maneuver into the Trait's own; the Sake Bottle's Drink named",
    [getTrait("drunken-fist-power-of-the-bottle").insteadOfState, getTrait("feral-fist-mad-dog-attack").insteadOfState,
     RT.includes("&& await (await import(\"../chat.mjs\")).stateTakenInstead(actor, key, fromGear)) return false;"),
     chatNow.includes("const used = await allOutTransform(actor, { into, intoBy: definition.name });"),
     (chatNow.match(/enterState\(actor, "drunk", 1, "start-of-next-turn", item\.name, \{ fromGear: "sake-bottle" \}\)/g) ?? []).length,
     read("module", "sheets", "actor-character-sheet.mjs").includes('item.name, { fromGear: "sake-bottle" });')],
    ["drunk from:sake-bottle", "feral", true, true, 1, true]);
  const chat = read("module", "chat.mjs");
  check("Fake Moon: a Transformation Maneuver button on its card for each on the scene with a Blutz Wave one, only those",
    [chat.includes('const into = "aspect:blutz-wave";'), chat.includes("oneOf: { id: \"transformation\", into, intoBy: maneuver.name } }));")], [true, true]);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
