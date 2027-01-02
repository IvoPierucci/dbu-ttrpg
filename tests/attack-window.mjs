/**
 * The attack window (the user's sketch and mockup v6, 2026-12-03): one window of fixed size in place of pickProfile's and the windows
 * after it. Run here against a stubbed DialogV2: its parts drawn from what the use knows (use-maneuver.mjs attackWindowOf), its size
 * fixed, another Maneuver or Signature picked answered as a switch, and what it answers read where each question used to open.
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

const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () => JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") };
};

// The window as it is opened: its options kept, and - where a test says so - its Declare pressed on a stand-in for its form.
let opened = [];
let press = null;
// The attack window is a DialogV2 kept by hand (maneuvers.mjs attackWindowWait): rendered, its Declare pressed where a test says so,
// else closed; other windows through wait.
class DialogStub {
  // Its options frozen, as Foundry's are (the user's report, 2026-12-04: written to on a switch, the window froze).
  constructor(options) { this.options = Object.freeze({ ...options }); this.listeners = {}; this.rendered = false; opened.push(options); }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  async render() {
    this.rendered = true;
    if (!press) return this.close();
    const result = await this.options.buttons.find(button => button.action === "confirm").callback(null, null, { element: press });
    await this.options.submit(result, this);
  }
  async close() { this.rendered = false; for (const fn of this.listeners.close ?? []) fn(); }
  static async wait(options) {
    opened.push(options);
    return press ? options.buttons.find(button => button.action === "confirm").callback(null, null, { element: press }) : null;
  }
}
globalThis.foundry.applications = { api: { DialogV2: DialogStub } };

const { loadTraits } = await import(modUrl("effects/traits.mjs"));
const M = await import(modUrl("maneuvers.mjs"));
const { default: DBUCharacterData } = await import(modUrl("data/actor-character.mjs"));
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

class ActorStub extends DataModel { static defineSchema() { return {}; } }
const parent = new ActorStub({}, { strict: false });
Object.assign(parent, { type: "character", name: "Goku", uuid: "Actor.goku", items: [], getFlag: () => undefined });
parent.items.contents = parent.items;
const model = new DBUCharacterData({ powerLevel: 12, race: "saiyan" }, { strict: false, parent });
parent.system = model;
model.prepareBaseData?.();
model.prepareDerivedData();

const win = {
  maneuvers: [{ value: "maneuver:b", label: "Basic Attack" }, { value: "door", label: "Signature Technique", selected: true }],
  signatures: [{ itemId: "k", name: "Kamehameha", note: "13 KP", selected: true },
    { itemId: "f", name: "Final Flash", note: "no uses left this encounter", disabled: true }],
  modifiers: [{ id: "cs", name: "Called Shot", price: "1 standard Action(s)", asks: "Which area?",
    aims: [{ value: "", label: "Them", tip: "" }, { value: "apparel", label: "A piece of Apparel", tip: "" }] }],
  weapons: [{ value: "w1:0", label: "Power Pole", foundation: "physical" }]
};
const basic = M.getManeuver("basic-attack");

// --- Drawn --------------------------------------------------------------------------------------------------------------------
{
  opened = [];
  await M.declareAttack({ ...basic, itemId: "b", advantages: ["charging-assault"] }, DBUCharacterData.FOUNDATIONS, parent, { window: win });
  const [options] = opened;
  const html = String(options?.content ?? "");
  check("one window, fixed: 900 by 580, not resizable, its own class",
    [options?.position, options?.window?.resizable, options?.classes], [{ width: 900, height: 580 }, false, ["dbu-dialog", "dbu-attack-window"]]);
  check("its zones: the Maneuver, which Signature and the Profile, the Modifier Maneuvers; the pools; the Ki box; Effects; Options; its buttons",
    ['<select name="awManeuver">', 'name="awTechnique" value="k" checked', 'name="awTechnique" value="f"',
      '<div class="dbu-aw-box dbu-aw-modifiers">', '<div class="dbu-aw-top"><div class="dbu-attack-pools"',
      '<div class="dbu-aw-box dbu-aw-ki">', '<div class="dbu-aw-box dbu-aw-effects">', '<div class="dbu-aw-box dbu-aw-options">',
      '<button type="submit" data-action="confirm" class="dbu-aw-declare">Declare</button>'].map(bit => html.includes(bit))
      .concat(/name="awTechnique" value="f"\s+disabled/.test(html)),
    Array(10).fill(true));
  check("Options: the Weapon, Charging Assault's number, Called Shot's question hidden till it is ticked",
    [html.includes('<option value="w1:0" data-foundation="physical">Power Pole</option>'), html.includes('name="feature-'),
     html.includes('data-aw-modnote="cs" hidden')], [true, true, true]);
}

// --- Answered -----------------------------------------------------------------------------------------------------------------
{
  // A stand-in for the window's form: what each control holds.
  const form = values => ({ querySelector: sel => {
    if (sel === 'input[name="awSwitch"]') return { value: values.switchTo ?? "" };
    if (sel === 'input[name="profile"]:checked') return values.profile ? { value: values.profile, dataset: {} } : null;
    if (sel === 'input[name="kiWager"]') return { value: String(values.wager ?? 0) };
    if (sel === 'select[name="awWeapon"]') return { value: values.weapon ?? "", closest: () => null };
    if (sel.startsWith('input[name="modaim-')) return { value: values.aim ?? "" };
    if (sel.startsWith('input[name="modnote-')) return { value: values.note ?? "" };
    if (sel.startsWith('input[type="hidden"]')) return { value: "ki" };
    return null;
  }, querySelectorAll: sel => {
    if (sel === 'input[name="awModifier"]:checked') return (values.modifiers ?? []).map(value => ({ value }));
    if (sel === 'input[name^="feature-"]') return Object.entries(values.features ?? {})
      .map(([field, value]) => ({ name: `feature-${field}`, value: String(value), closest: () => null }));
    return [];
  } });
  press = form({ switchTo: "technique:f" });
  check("another Signature picked: nothing declared, a switch", await M.declareAttack({ ...basic, itemId: "b" }, DBUCharacterData.FOUNDATIONS,
    parent, { window: win }), { switchTo: "technique:f" });
  // The window kept open for it, drawn again by the next use: the same one, not another (the user's, 2026-12-04).
  const before = opened.length;
  press = form({ profile: "physical|simple", wager: 0 });
  await M.declareAttack({ ...basic, itemId: "b" }, DBUCharacterData.FOUNDATIONS, parent, { window: win });
  check("another Maneuver picked: the same window drawn again with it, none opened", opened.length, before);
  await M.releaseAttackWindow(parent);
  press = form({ profile: "physical|simple", wager: 2, weapon: "w1:0", modifiers: ["cs"], aim: "apparel", note: "the arm",
    features: { squaresCharged: 3 } });
  const declared = await M.declareAttack({ ...basic, itemId: "b", advantages: ["charging-assault"] }, DBUCharacterData.FOUNDATIONS, parent,
    { window: win });
  press = null;
  check("Declare: the Profile, the wager, and what else it answered carried for where each was asked",
    [declared?.profile, declared?.foundation, declared?.kiWager, declared?.windowPicks],
    ["simple", "physical", 2, { modifiers: [{ id: "cs", note: "the arm", aim: "apparel" }], weapon: "w1:0" }]);
  check("and the Advantage's number typed there, not asked in a window of its own", [declared?.squaresCharged, opened.length > 0], [3, true]);
  // Its Declaration (the user's, 2026-12-05): the window answered and nothing else - its whole form kept for its card.
  await M.releaseAttackWindow(parent);
  press = form({ profile: "physical|simple", wager: 2 });
  const declaredOnly = await M.declareAttack({ ...basic, itemId: "b" }, DBUCharacterData.FOUNDATIONS, parent, { window: win, declareOnly: true });
  press = null;
  check("declared only: what the window answered, marked so, its form kept - nothing else asked",
    [declaredOnly?.declaredOnly, declaredOnly?.profile, declaredOnly?.kiWager, typeof declaredOnly?.form], [true, "simple", 2, "object"]);
}

// The Declaration stage (the user's, 2026-12-05): which uses go through it, and its card.
{
  const U = await import(modUrl("use-maneuver.mjs"));
  const CH = await import(modUrl("chat.mjs"));
  const basic = M.getManeuver("basic-attack");
  check("staged: an Attacking Maneuver of one's own in sequence; not out of sequence, made, handed over by an effect, nor a Counter",
    [U.declarationStaged(basic, {}), U.declarationStaged(basic, { outOfSequence: true }), U.declarationStaged(basic, { make: { messageId: "m" } }),
     U.declarationStaged(basic, { via: "exploit" }), U.declarationStaged({ ...basic, type: "counter" }, {}),
     U.declarationStaged({ id: "x", name: "Power Up", type: "standard" }, {})],
    [true, false, false, false, false, false]);
  let made = null;
  const hadChat = globalThis.ChatMessage;
  globalThis.ChatMessage = { create: async data => { made = data; return { id: "card", setFlag: async () => {} }; }, getSpeaker: () => ({}) };
  const target = { uuid: "Actor.vegeta", name: "Vegeta" };
  await CH.postDeclaration(parent, { ...basic, advantages: ["homing"] }, { profile: "simple", foundation: "physical", kiWager: 3, form: { kiWager: "3" } },
    { target, use: { itemId: "b", maneuverId: "basic-attack", targetUuid: target.uuid } });
  globalThis.ChatMessage = hadChat;
  const declaration = made?.flags?.["dbu-ttrpg"]?.declaration;
  check("its card: not made, the window's form and how to use it again kept, the attack as far as known - no attack, no Maneuver card's name",
    [declaration?.made, declaration?.form, declaration?.use?.itemId, declaration?.attack?.profile, declaration?.attack?.kiWager,
     declaration?.attack?.targets, Boolean(made?.flags?.["dbu-ttrpg"]?.attack), String(made?.content ?? "").includes("dbu-maneuver-name")],
    [false, { kiWager: "3" }, "b", "simple", 3, [{ uuid: "Actor.vegeta", name: "Vegeta" }], false, false]);
  const CHAT = read("module", "chat.mjs");
  const USE = read("module", "use-maneuver.mjs");
  check("made on it: the window opened again as declared, the same card carrying on as the attack, no Instant past it",
    [USE.includes("if (make?.form) attackWindow.restore = make.form;"),
     USE.includes("...(make?.messageId ? { declarationCard: game.messages?.get(make.messageId) ?? null } : {}) })"),
     CHAT.includes("const card = declarationCard ? await carryDeclaration(declarationCard, cardData, actor) : await ChatMessage.create(cardData);"),
     CHAT.includes("...(declarationCard ? { declaredFirst: true } : {}),"), CHAT.includes("&& !found?.declaredFirst && (!attack ||")],
    [true, true, true, true, true]);
  check("made on its Declaration card: a Genetic Donor's use named on it as stampManeuverUse would have on a new card",
    CHAT.includes("const genetic = (use?.genetic && (use.actorUuid === attacker?.uuid)) ? { [GENETIC_USE_FLAG]: { actorUuid: use.actorUuid, ...use.genetic } } : {};"), true);
  check("United Attack on a Declaration: kept there, joined as it is made",
    [CHAT.includes('await requestEdit(message, { type: "declarationJoined", entry });'), CHAT.includes("for (const entry of declaration.united ?? []) {")],
    [true, true]);
  const MAN = read("module", "maneuvers.mjs");
  check("declared only, handed back as such (a switch in its window to one declared is not counted where it began); a Counter's boost "
    + "ended as it is made; the declared Profile's tab shown; a radio group put back only where its pick still can be",
    [USE.includes("if (ferocious) await ferociousUndo(actor, ferocious);") && USE.includes("    return DECLARED;"),
     USE.includes("if (!outOfSequence && !declareOnly) await (await import(\"./chat.mjs\")).endCounterBoost(actor);"),
     MAN.includes("if (pane?.hidden) root.querySelector(`[data-profile-tab=\"${CSS.escape(pane.dataset.profilePane)}\"]`)?.click();"),
     MAN.includes(".some(each => (each.value === want) && !each.disabled);")], [true, true, true, true]);
  check("Declare held while it cannot be made as answered, and why (the preview's `blocked`)",
    [USE.includes("const short = priceShort(actor, made, answered, due + modifiersKi);"),
     read("module", "maneuvers.mjs").includes("if (declare) declare.disabled = Boolean(shown?.blocked);")], [true, true]);
}

// --- Wired --------------------------------------------------------------------------------------------------------------------
{
  const USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs"), CSS = read("styles", "dbu-ttrpg.css");
  check("the use: its parts (attackWindowOf), a switch made again, the Signature by default, the Weapon and Modifiers as answered",
    [USE.includes("const attackWindow = await attackWindowOf(actor, maneuver, { switchable, target: targetActor, weaponAsked, throwAs: throwingTechniques });"),
     USE.includes("const items = Array.from(actor.items ?? []).filter(item => (item.type === \"maneuver\") && usable(item));"),
     USE.includes('if (to.startsWith("technique:")) return await useTechnique(actor, to.slice("technique:".length), { targetUuid });'),
     USE.includes(": defaultTechnique(actor);"), USE.includes("const chosen = await askWeapon(actor, declared, declared.windowPicks?.weapon, maneuver);"),
     USE.includes("const modifiers = await askModifiers(actor, maneuver, targetActor, declared?.windowPicks?.modifiers);")],
    [true, true, true, true, true, true]);
  check("declareAttack: a switch passed back, the Advantages' numbers from the window, the rest carried",
    [MAN.includes("if (picked?.switchTo) return { switchTo: picked.switchTo };"), MAN.includes("const typed = picked.window?.features;"),
     MAN.includes("...answers, ...allInMark, ...windowPicks,")], [true, true, true]);
  check("its size fixed in the CSS, Foundry's footer hidden - the buttons in the right column",
    [CSS.includes(".application.dbu-dialog.dbu-attack-window { max-width: none; max-height: 100vh; }"),
     CSS.includes(".dbu-attack-window .form-footer { display: none; }")], [true, true]);
}

// --- Stage 2: a Signature Technique's own questions in the Effects ----------------------------------------------------------
{
  const USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs"), KP = read("module", "ki-pools.mjs");
  check("its fields built for the window (`build`) and answered there (`preset`) - its own window only for a joiner's United Attack",
    [USE.includes('if (build) return (fields.length || optionFields.length) ? { html: fields.length ? `<div class="dbu-respond-options" data-technique-fields>${fields.join("")}</div>` : "",'),
     USE.includes("const fields = await askTechniqueDeclaration(actor, maneuver, provisionalDeclared(maneuver), targetActor, { build: true,"),
     USE.includes('const got = (preset && (typeof preset === "object")) ? preset : await foundry.applications.api.DialogV2.wait({'),
     USE.includes("{ preset: declared.windowPicks?.technique });"),
     MAN.includes("await win.renderEffects?.(root);"), MAN.includes("...(win.readEffects ? { technique: win.readEffects(root) } : {}),")],
    [true, true, true, true, true, true]);
  check("the Energy Charges offered as it is used - Zooner-Raised, Nice Shooting, Technician, Signature Amplifier, Combat Cat - fields, not windows",
    [USE.includes('charge("zoonerCharge", "Zooner-Raised: an Energy Charge"'), USE.includes('charge("niceShooting", "Nice Shooting: an Energy Charge"'),
     USE.includes('charge("technicianFree", "Technician: every Disadvantage on it ignored"'), USE.includes('charge("amplifierCharge", "Signature Amplifier: an Energy Charge"'),
     USE.includes('<select name="combatCat">'), USE.includes("window: { title: `${actor.name} - Zooner-Raised` }"),
     USE.includes("window: { title: `${actor.name} - Combat Cat` }")], [true, true, true, true, true, false, false]);
  check("a chip wired once - the Signature's Homing chip by its own, not again by the window's", KP.includes("if (chip.dataset.kiWired) continue;"), true);
}

// --- Stage 3: the Super Profiles an effect puts on it, rows in the Effects; a Multi-Profile's second Profile in the Options ----
{
  const U = await import(modUrl("use-maneuver.mjs"));
  const flags = {};
  const time = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "multiProfile.time": true } }, tierOfPower: 2 }),
    getFlag: (scope, key) => flags[key], setFlag: async (scope, key, value) => { flags[key] = value; } });
  const technique = { id: "kamehameha", name: "Kamehameha", itemId: "k", signature: {}, profile: "beam", superProfile: "" };
  const draft = { profile: "beam", foundation: "energy", advantages: [], kiWager: 0 };
  const rows = await U.superProfileRows(time, technique, draft);
  check("Time Control (3) offered: its row in the Effects, a box; no Multi-Profile section to show (its Profile is fixed)",
    [Boolean(rows?.effects.includes('name="awTime"')), rows?.options, rows?.read({ querySelector: () => ({ checked: true }) })],
    [true, "", { time: true }]);
  // Barrier Focus (6): the same with the Barrier Blow Profile - once an Encounter, each its own use.
  const blow = Object.assign(Object.create(time), { system: Object.assign(Object.create(model), { effects: { slots: { "multiProfile.barrierBlow": true } }, tierOfPower: 4, kiCostTier: 2 }) });
  const blowRows = await U.superProfileRows(blow, technique, draft);
  const blown = await U.timeProfileMulti(blow, technique, draft, true, "barrierBlow");
  check("Multi-Profile with Barrier Blow: a box of its own; taken, that Profile its second and 1(T) Ki, used for the Encounter - Time's left as it was",
    [Boolean(blowRows?.effects.includes('name="awBarrierBlow"')), blowRows?.read({ querySelector: () => ({ checked: true }) }), blown.maneuver.superProfile, blown.maneuver.secondProfile,
     blown.declared.superProfileKi, U.timeProfileOffer(blow, technique, draft, "barrierBlow"), flags.barrierBlowMulti?.count, flags.timeMulti ?? null],
    [true, { barrierBlow: true }, "multi-profile", "barrierBlow", 2, null, 1, null]);
  check("nothing offered: no rows", await U.superProfileRows(parent, technique, draft), null);
  opened = [];
  const timed = await U.timeProfileMulti(time, technique, { ...draft, kiWager: 4 }, true);
  check("answered in the window: Multi-Profile with Time, its use counted, the wager kept - no window of its own",
    [timed.maneuver.superProfile, timed.maneuver.secondProfile, Boolean(flags.timeMulti), opened.length], ["multi-profile", "time", true, 0]);
  const skipped = await U.timeProfileMulti(time, technique, draft, false);
  check("left unticked: nothing changes", skipped.maneuver.superProfile, "");

  opened = [];
  await M.declareAttack({ ...basic, itemId: "b" }, DBUCharacterData.FOUNDATIONS, parent, { window: { ...win,
    multiEffects: '<label class="dbu-respond-option"><select name="awKarmic"></select></label>',
    multiOptions: '<label class="dbu-aw-opt" data-aw-when="awKarmic=multi-profile"><span>Karmic Assault</span></label>' } });
  const html = String(opened[0]?.content ?? "");
  check("drawn: its rows first in the Effects, the second Profile in an Options section of its own that hides itself",
    [html.includes('<div class="dbu-aw-h">Effects</div><label class="dbu-respond-option"><select name="awKarmic">'),
     html.includes('<div class="dbu-aw-sec" data-aw-auto><div class="dbu-aw-sec-title">Multi-Profile</div>')], [true, true]);
  const USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs");
  check("each answer handed to its own function; read from the window",
    ["karmicAssault(actor, maneuver, declared, declared.windowPicks?.multi?.karmic)",
     "mimicryMultiProfile(actor, maneuver, declared, declared.windowPicks?.multi?.mimicry)",
     "uniqueTechniqueMulti(actor, maneuver, declared, declared.windowPicks?.multi?.unique)",
     "glassFocusMulti(actor, maneuver, declared, declared.windowPicks?.multi?.glass)",
     "timeProfileMulti(actor, maneuver, declared, declared.windowPicks?.multi?.time)",
     "grantedSuperProfile(actor, maneuver, declared, declared.windowPicks?.multi?.granted)"].map(bit => USE.includes(bit))
      .concat(MAN.includes("...(win.readMulti ? { multi: win.readMulti(root) } : {}),"),
        MAN.includes('for (const row of root.querySelectorAll("[data-aw-when]")) row.hidden = !row.dataset.awWhen.split("&").every(holds);')), Array(8).fill(true));
}

// --- Stage 3: Elemental Blade's question, under the Weapon that has it ----------------------------------------------------
{
  opened = [];
  await M.declareAttack({ ...basic, itemId: "b" }, DBUCharacterData.FOUNDATIONS, parent, { window: { ...win,
    bladeOptions: '<label class="dbu-aw-opt" data-aw-when="awWeapon=w1:0"><span>Elemental Blade</span><select name="awBlade"></select></label>' } });
  const html = String(opened[0]?.content ?? "");
  check("drawn in the Weapon's section, after its select",
    /<select name="awWeapon">[\s\S]*<\/select><label class="dbu-aw-opt" data-aw-when="awWeapon=w1:0"><span>Elemental Blade/.test(html), true);
  const USE = read("module", "use-maneuver.mjs");
  check("offered only on an attack with a Super Profile of its own; answered there, its wager kept",
    [USE.includes("const blades = (weapons && own) ? weapons.flatMap(entry => {"),
     USE.includes('const keep = ["own", "blade"].includes(answer) ? answer : await foundry.applications.api.DialogV2.wait({'),
     USE.includes("out = await wagerAgain(actor, next, before, out, blade, { quiet });")], [true, true, true]);
}

// --- Stage 4: the questions asked once it is declared, rows of the Effects (declareQuestion) -------------------------------
{
  const flags = {};
  const injurer = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "wound.injuring": true, "wound.riskyBet": true } }, baseTierOfPower: 2, tierOfPower: 2 }),
    getFlag: (scope, key) => flags[key], setFlag: async (scope, key, value) => { flags[key] = value; } });
  const probe = [];
  opened = [];
  let confirmed = 0;
  globalThis.foundry.applications.api.DialogV2.confirm = async () => { confirmed++; return true; };
  const probed = await M.askInjuring(injurer, { profile: "simple", probe });
  await M.askRiskyBet(injurer, { profile: "simple", probe });
  check("probed: each question noted - Injuring Wound a box, Risky Bet a number up to 4(bT) - nothing asked, nothing done",
    [probe.map(entry => [entry.key, entry.kind, entry.max]), confirmed, Boolean(flags.injuringRound), probed.strikeExtra],
    [[["injuring", "confirm", 0], ["riskyBet", "amount", 8]], 0, false, undefined]);
  const rows = M.declareRowsHtml(probe);
  check("drawn: a box and a number, its text without the question mark, its tip",
    [rows.includes('<input type="checkbox" name="ask-injuring"/><span class="dbu-respond-name">Injuring Wound</span>'),
     rows.includes('<span class="dbu-respond-source">Strike -1(bT), Wound +2(bT)</span>'), rows.includes('data-tooltip="(2)-'),
     rows.includes('<input type="number" name="ask-riskyBet" value="0" min="0" max="8"/>')], [true, true, true, true]);
  const answered = await M.askInjuring(injurer, { profile: "simple", windowPicks: { asked: { injuring: true } } });
  check("answered in the window: taken, its Round spent, no window",
    [answered.strikeExtra?.[0]?.value, answered.woundExtra?.[0]?.value, Boolean(flags.injuringRound), confirmed], [-2, 4, true, 0]);
  delete flags.injuringRound;
  const left = await M.askInjuring(injurer, { profile: "simple", windowPicks: { asked: { injuring: false } } });
  check("left unticked: nothing", [left.strikeExtra, Boolean(flags.injuringRound), confirmed], [undefined, false, 0]);
  await M.askInjuring(injurer, { profile: "simple", windowPicks: { asked: {} } });
  check("not in the window (it did not draw it): its own window, as before", confirmed, 1);
  const USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs");
  check("the chain in one place, probed from the window with the Profile and Weapon picked; answered rows read back",
    [USE.includes("    declared = await declarationAsks(actor, maneuver, declared, targetActor);"),
     USE.includes("attackWindow.probeAsks = async state => {"), USE.includes("await declarationAsks(actor, maneuver, draft, targetActor);"),
     MAN.includes("bindAttackAsks(root, win);"), MAN.includes("box.innerHTML = declareRowsHtml(found);"),
     MAN.includes("blade: picked.window.blade, asked: picked.window.asked } } : {};")], [true, true, true, true, true, true]);
  check("every ask of the chain through declareQuestion - none opens its own window directly",
    ["askEyeWeapon", "askCategoryWound", "askHeavyWound", "askDualWound", "askTwinWeapon", "askMasterfulCharge", "askReservedTail",
     "askAngelicAdvantage", "askJuryRigWound", "askProfileFocus", "askWarriorTension", "askRevenge", "askSpiritualFree", "askInjuring",
     "askRiskyBet", "askAngryWarrior", "askApoplecticBeast", "askFerociousAssault", "askLifelessWeapon", "askCasteKing", "askGlassApply",
     "askGlassSurge", "askShardCharge", "duelingStrikeRow"].filter(name => {
      const at = MAN.search(new RegExp(`export async function ${name}\\(`));
      const next = MAN.slice(at + 1).search(/\nexport async function |\n\/\*\*/);
      const body = MAN.slice(at, at + 1 + next);
      return /DialogV2\.(confirm|wait)|askPlayer(Choice|Amount)\(/.test(body);
    }), []);
}

// --- Stage 4: Damage Attribute in the Options' Other; Land-Based Beast, Burrowed Strike, Revenge Bomber -----------------------
{
  const flags = {};
  const bomber = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "revenge.finalChance": true } }, life: { value: 30 }, threshold: { key: "healthy" } }),
    getFlag: (scope, key) => flags[key], setFlag: async (scope, key, value) => { flags[key] = value; } });
  const probe = [];
  await M.askRevengeBomber(bomber, { profile: "clearing", probe });
  // [Triggered] (the user's, 2026-12-04): its box first, its pick only the ways to take it - "No" is the box unticked.
  check("Revenge Bomber probed: its box first, a pick of the ways to take it", [probe[0]?.key, probe[0]?.kind, probe[0]?.none,
    M.declareRowsHtml(probe).includes('<input type="checkbox" name="ask-revengeBomber-on"/>'), M.declareRowsHtml(probe).includes('value="no"')],
    ["revengeBomber", "choice", "no", true, false]);
  const taken = await M.askRevengeBomber(bomber, { profile: "clearing", windowPicks: { asked: { revengeBomber: "yes" } } });
  check("answered: Self-Explosion, its Encounter spent", [taken.selfExplosion, Boolean(flags.revengeBomber)], [true, true]);
  check("a row's place: the Options' Other for the Damage Attribute",
    [M.declareRowsHtml([{ key: "damageAttribute", kind: "choice", name: "Damage Attribute", options: [{ value: "own", label: "Force +3" }],
      none: "own", place: "options" }], "options").includes('name="ask-damageAttribute"'),
     M.declareRowsHtml([{ key: "damageAttribute", kind: "choice", name: "x", options: [], none: "", place: "options" }]).length], [true, 0]);
  const USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs");
  check("probed in the order they are asked, the Advantages' numbers with them; the Other section drawn and read",
    [USE.includes("Object.assign(draft, state.features ?? {});"), USE.includes("await askLandBeast(actor, draft);"),
     USE.includes("if (offers.length) await askDamageAttribute(actor, draft.foundation, offers, draft);"),
     USE.includes("    await askLandBeast(actor, declared);"), USE.includes("const chosen = await askDamageAttribute(actor, declared.foundation, offers, declared);"),
     MAN.includes('section("Other", `<div class="dbu-aw-other" data-aw-asks-options></div>`, " data-aw-other hidden")'),
     MAN.includes("'[data-aw-asks] [name^=\"ask-\"], [data-aw-asks-options] [name^=\"ask-\"]'")], Array(7).fill(true));
}

// --- Stage 4: a window of buttons or a yes-or-no as a row (declareWait, declareConfirm) - the AoEs, Burst Fire, Weapon Arts -------
{
  const options = { classes: ["dbu-dialog"], window: { title: "Mage" },
    content: `<p data-tooltip="Once a Round. A Standard AoE.">2 Ki: a Cone or a Line?</p>`,
    buttons: [{ action: "cone", label: "Cone" }, { action: "line", label: "Line" }, { action: "no", label: "No" }, { action: "cancel", label: "Cancel" }] };
  const probe = [];
  check("probed: its buttons a pick (Cancel left out), its words and tooltip read off its content",
    [await M.declareWait(parent, { probe }, "area-mageAreaRound", options), probe[0]?.options.map(each => each.value), probe[0]?.text, probe[0]?.tip],
    ["no", ["cone", "line", "no"], "2 Ki: a Cone or a Line?", "Once a Round. A Standard AoE."]);
  check("answered", await M.declareWait(parent, { windowPicks: { asked: { "area-mageAreaRound": "line" } } }, "area-mageAreaRound", options), "line");
  let waited = null;
  const wait = globalThis.foundry.applications.api.DialogV2.wait;
  globalThis.foundry.applications.api.DialogV2.wait = async given => { waited = given; return "cone"; };
  check("not drawn: that very window", [await M.declareWait(parent, {}, "area-mageAreaRound", options), waited === options], ["cone", true]);
  globalThis.foundry.applications.api.DialogV2.wait = wait;
  const MAN = read("module", "maneuvers.mjs"), USE = read("module", "use-maneuver.mjs");
  check("the AoEs and Magnitudes bought, Artillery Shot, Elemental Expert's Compressed Element; Burst Fire, the Weapon Category, Weapon Arts, Mighty Magic",
    [MAN.includes("const shape = await declareWait(actor, declared, `area-${flag}`, {"), MAN.includes('const shape = await declareWait(actor, declared, "artillery", {'),
     MAN.includes('const shape = await declareWait(actor, declared, "anyArea", {'), MAN.includes("const steps = Number(await declareWait(actor, declared, flag, {"),
     MAN.includes("const shape = await declareWait(actor, declared, flag, {"), MAN.includes('await declareConfirm(actor, declared, "compressedShot", {'),
     USE.includes('const chosen = await declareWait(actor, declared, "burstFire", {'), USE.includes('declareWait(actor, declared, "weaponCategory", {'),
     USE.includes("  declared = await askWeaponArts(actor, maneuver, declared, targetActor);"), USE.includes('key: "mightyMagic", slot: "warlock.annihilation", kind: "choice"'),
     USE.includes("await askBoughtAreas(actor, maneuver, draft, { target: targetActor });"), USE.includes("await magicSuperProfile(actor, maneuver, draft);")], Array(12).fill(true));
}

// --- Stage 4: the price (Energy Control, Spiritual Apprentice) and the Triggered effects of its declaration ---------------------
{
  const rows = M.declareRowsHtml([{ key: "trigger-abc", kind: "confirm", name: "Saiyans Are a True Warrior Race", text: "", none: false },
    { key: "battleBorn", kind: "amount", name: "Battle Born", when: "ask-trigger-abc", max: 6, none: 0, text: "Energy Charges" }]);
  check("a Triggered effect a box; its amount shown only while it is ticked",
    [rows.includes('name="ask-trigger-abc"'), rows.includes('data-aw-when="ask-trigger-abc"><span class="dbu-respond-name">Battle Born</span>')],
    [true, true]);
  const CHAT = read("module", "chat.mjs"), USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs");
  check("answerDeclare: probed, a box each; answered, what was ticked armed - what the window did not draw asked as before",
    [CHAT.includes("context.probe.push({ key, kind: \"confirm\", name: entry.sourceName"),
     CHAT.includes('if (ticked.length) await actor.update({ "system.armedTalents": [...new Set([...(actor.system.armedTalents ?? []), ...ticked])] });'),
     CHAT.includes('if (rest.length) await prepareRoll(actor, rest, context?.maneuver?.name ?? "Maneuver", "", { rolling: false });'),
     USE.includes("...(declared?.windowPicks?.asked ? { answers: declared.windowPicks.asked } : {}),")], [true, true, true, true]);
  check("answerDeclare probed with what pays it, its Element and whose Energy Charge it has: what asks after them is a row there, not a window after",
    [MAN.includes('pools: { costPool: poolOf("costPool"), wagerFromLife: wagerPool === "lp", wagerFromDivine: wagerPool === "dkp",'),
     USE.includes("...(state.pools ?? {}), probe: [] };"), USE.includes('divinePaid: (draft.costPool === "dkp") && (price > 0), favoredProfile:'),
     USE.includes('? { chargedBy: getTrait(raisedByOf(actor)[0])?.name ?? "" } : {}),'),
     USE.includes('...(profiles.includes("glass") ? { glass: true } : {}),')], [true, true, true, true, true]);
  check("Biological Weapon's and Battle Born's amounts typed there",
    [USE.includes("bioWeaponCharges(actor, declared.windowPicks?.asked?.bioWeapon)"),
     USE.includes("battleBornCharges(actor, declaring.slots, declared.windowPicks?.asked)"),
     CHAT.includes("export async function bioWeaponCharges(actor, answer = undefined) {"),
     CHAT.includes("export async function battleBornCharges(actor, slots, answers = undefined, pay = undefined) {")], [true, true, true, true]);
  check("its price: Energy Control's 2(T) a box, Spiritual Apprentice a pick - probed with the rest, after the AoEs",
    [CHAT.includes('const cost = await declareQuestion(actor, declared, { key: "energyControlCost"'),
     USE.includes("    price = await askSpiritualApprentice(actor, maneuver, declared, price);"),
     USE.includes("await askSpiritualApprentice(actor, maneuver, draft, Math.max(0, price - control.discount));"),
     MAN.includes("[name^=\"ask-\"]')].filter(shown).map(input =>")], [true, true, true, true]);
}

// --- Stage 4: a Called Shot's own questions, under its box ----------------------------------------------------------------------
{
  const probe = [];
  await M.declareConfirm(parent, { probe, probeWhen: "awModifier~cs" }, "pinpointCalled", { window: { title: "Goku - Pinpoint Combat" },
    content: "<p>The Called Shot for 2 stacks of Critical Eye instead of its Action?</p>" });
  check("drawn under the Called Shot's box (`probeWhen`)", [probe[0]?.when, M.declareRowsHtml(probe).includes('data-aw-when="awModifier~cs"')],
    ["awModifier~cs", true]);
  const USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs");
  check("applyModifiers split: its questions (calledShotChoices) each the window's, its payment apart; probed as though it were ticked",
    [USE.includes("({ applied, byEyes, byAdaptation, lightKi, unreduced, byStacks } = await calledShotChoices(actor, applied, { maneuver, declared }));"),
     USE.includes('byEyes = await declareConfirm(actor, declared, "pinpointCalled", {'), USE.includes('byAdaptation = await declareConfirm(actor, declared, "cerealianCalled", {'),
     USE.includes('&& await declareConfirm(actor, declared, "attentiveCalled", {'), USE.includes('if (await declareConfirm(actor, declared, "lightCalled", {'),
     USE.includes('unreduced = await declareConfirm(actor, declared, "scarletUnreduced", {'), USE.includes("probeWhen: `awModifier~${calledBox.id}`"),
     MAN.includes('if (when.includes("~")) {')], Array(8).fill(true));
}

// --- Stage 4: what is asked once the attack is made (chat.mjs postAttackOffers), drawn by the window --------------------------------
{
  const CHAT = read("module", "chat.mjs"), USE = read("module", "use-maneuver.mjs");
  check("one list of offers, read by postAttack and probed by the window; each asked through declareQuestion",
    [CHAT.includes("export async function postAttackOffers(actor, maneuver, { reflecting = null, everyone = [], foundation = \"\", modifiers = [],"),
     CHAT.includes("const postAsk = async key => (postOffers.has(key) ? declareQuestion(actor, { windowPicks }, postOffers.get(key)) : false);"),
     ...["combatMode", "suitCharge", "gambit", "nekoWound", "neoGreater", "oniCharges", "beatdown", "arcosianShift", "feast", "scaldingLife", "amplifyLife", "amplifyCharge", "evilPoints", "evilCategory", "monsterSpeed", "punchSizes", "beyondLethal", "toppling", "pierceQuarter",
       "bioBerserker", "zoonerCalled", "mindsetCalled"].map(key => CHAT.includes(`postAsk("${key}")`)),
     USE.includes("for (const offer of plain) await declareQuestion(actor, draft, offer);"),
     USE.includes("if (!known.has(offer.key)) await declareQuestion(actor, draft, { ...offer, when: `awModifier~${calledBox.id}` });")],
    Array(26).fill(true));
  const between = CHAT.slice(CHAT.indexOf("export async function postAttack(actor, target, maneuver,"),
    CHAT.indexOf("const clawed = reflecting ? null : actor.getFlag?.(SCOPE, \"clawsTarget\");"));
  check("none of them opens its own window there any more - but Minion Army's, the Master's", (between.match(/DialogV2\.confirm|askPlayerAmount\(/g) ?? []).length, 0);
}

// --- Stage 5: the preliminary Strike and Wound at the top -----------------------------------------------------------------------
{
  globalThis.fromUuidSync ??= () => null;
  globalThis.canvas ??= { tokens: { placeables: [] } };
  const CH = await import(modUrl("chat.mjs"));
  const physical = CH.attackPreview(parent, { maneuverId: "basic-attack", profile: "simple", foundation: "physical", kiWager: 0 });
  check("a Basic Attack's: its Strike the Physical Strike, its Wound the Physical Wound - the very parts its windows show",
    [physical.strike.base, physical.strike.parts.find(part => part.label === "Physical Strike")?.value === model.combat.strike,
     physical.wound.parts.some(part => /^Wound/.test(part.label)),
     physical.wound.parts.find(part => /^Wound/.test(part.label))?.value, physical.strike.dice.length > 0],
    [DBUCharacterData.BASE_DIE, true, true, model.combat.wound.physical, true]);
  const energy = CH.attackPreview(parent, { maneuverId: "basic-attack", profile: "blast", foundation: "energy", kiWager: 0 });
  check("another Foundation, another Wound", energy.wound.parts.find(part => /^Wound/.test(part.label))?.value, model.combat.wound.energy);
  // Concentrated Blue (dbu-rpg.com/super-saiyan-blue-evolved/, the owner's link, 2026-12-22): what a charge's mark puts on its attack.
  {
    check("the mark, from its Maneuver's headers; none where it has none", [CH.chargeMarkOf("concentrated-blue"), CH.chargeMarkOf("energy-charge"), CH.chargeMarkOf("")],
      [{ id: "concentrated-blue", name: "Infused with Blue", denies: true, duel: 2 }, null, null]);
    check("a Triggered effect answering being targeted with or hit by an attack, as its line says - not one for hitting, a defence used, a Clash lost, a [Passive]",
      ["(2)-[Triggered, 1/Round]: If you are hit by an Opponent's Attacking Maneuver, increase", "(2)-[Triggered, 1/Round]: When targeted by an Attacking Maneuver, spend",
       "(6)-[Triggered, 1/Round]: If you get hit by an Attacking Maneuver, regain", "Defender [Triggered, 1/Round]: When you are hit by an attack from",
       "(2)-[Triggered]: If you hit an Opponent with a Magic Attack, spend", "(3)-[Triggered]: If you use the Direct Hit option of the Defend Maneuver",
       "(2)-[Triggered, 1/Round]: If you make a Strike or Dodge Roll against an Opponent and lose the Clash", "(1)-[Passive]: If you are hit by an Attacking Maneuver", "(3)-[Triggered, 1/Round]: If an adjacent Ally is hit by an Attacking Maneuver, you may",
       "(6)-[Triggered, 1/Round]: If you or an Ally is targeted by an Attacking Maneuver", "(2)-[Triggered/Start of Turn]: If you have not been hit by an Attacking Maneuver"]
        .map(CH.answersAttackLine), [true, true, true, true, false, false, false, false, false, true, false]);
    const was = globalThis.fromUuidSync;
    const side = (uuid, allies = []) => ({ documentName: "Actor", name: uuid, uuid, id: uuid.split(".")[1], type: "character", items: [], getFlag: () => undefined, system: { allies, effects: { slots: { "goblin.drop": true, "fate.lowerWound": true } },
      tierOfPower: 2, baseTierOfPower: 2, resources: { chance: { stacks: 1 } }, life: { value: 1, max: 100, min: 0 }, threshold: { key: "critical" } } });
    const blue = side("Actor.blue", ["friend"]), foe = side("Actor.foe"), friend = side("Actor.friend", ["blue"]);
    globalThis.fromUuidSync = uuid => [blue, foe, friend].find(each => each.uuid === uuid) ?? null;
    const marked = { attackerUuid: "Actor.blue", chargeMark: CH.chargeMarkOf("concentrated-blue") }, usual = { attackerUuid: "Actor.blue" };
    check("denied to an Opponent of its maker's alone, by a marked attack alone",
      [CH.answersDenied(marked, foe), CH.answersDenied(marked, friend), CH.answersDenied(marked, blue), CH.answersDenied(usual, foe)], [true, false, false, false]);
    const own = { hit: true, defense: "dodge" };
    check("Apply effects: what being hit lets them spend, none of it against a marked one", [CH.hitSpends(foe, usual, own).map(row => row.key), CH.hitSpends(foe, marked, own).map(row => row.key)],
      [["goblin", "fated"], []]);
    globalThis.fromUuidSync = was;
    const UM = await import(modUrl("use-maneuver.mjs"));
    const item = everyRound => ({ id: "cb", name: "Concentrated Blue", getFlag: () => undefined, flags: {}, _stats: {},
      parent: { system: { effects: { slots: everyRound ? { "concentrated-blue.everyRound": true } : {} } } }, system: { maneuverId: "concentrated-blue", limit: { amount: 1, per: "encounter" }, tags: [] } });
    check("Deeper Blue (3): its 1/Encounter a 1/Round while it holds", [UM.definitionOf(item(false)).usageLimit.per, UM.definitionOf(item(true)).usageLimit.per], ["encounter", "round"]);
    const CHAT = read("module", "chat.mjs"), USE = read("module", "use-maneuver.mjs");
    check("and where each of theirs is answered: their windows, the hit settled, their roll, the Re-do offers, Fleet-Footed's and Power of the Weak's buttons",
      [CHAT.includes('return ((side === "target") && answersDenied(attack, actor)) ? found.filter(entry => !answersAttackEntry(entry)) : found;'),
       (CHAT.match(/hitAnswering\(attack, (?:target|actor)\)/g) ?? []).length, CHAT.includes("skipBlocks: deniedBlocks(attack, roller)"),
       (CHAT.match(/\(!denied && /g) ?? []).length, (CHAT.match(/Buttons\(message, answering, container\);/g) ?? []).length,
       USE.includes('const chargeMark = fromCharge ? (actor.system.charging.mark ?? "") : "";\n  const charges ='),
       USE.includes('if (maneuver.chargeMark) await actor.update({ "system.charging.mark": maneuver.chargeMark });')],
      [true, 3, true, 5, 16, true, true]);
  }
  // Spiritual Elite (2): 1/4 of the Ki Point Cost before any reductions - at the character's Tier (it was read at Tier 1), what raises it in,
  // what lowers it, its minimum and its Ki Wager out.
  {
    const cost = slots => ({ uuid: "s", items: [], getFlag: () => undefined, system: { tierOfPower: 7, baseTierOfPower: 7, effects: { slots } } });
    const slot = (source, value) => ({ add: value, multiply: 1, set: null, min: null, max: null, parts: [{ source, op: "add", value }] });
    const basicAttack = M.getManeuver("basic-attack");
    const technique = { ...basicAttack, id: "t", signature: true, kiCostPerTier: 5, kiCostSplit: [{ label: "TP Cost", perTier: 5 },
      { label: "Efficiency", perTier: -4 }, { label: "Inefficiency", perTier: 4 }] };
    const lowered = { "attack.kiCost": slot("Balanced Warrior", -7) };
    const raised = { "attack.kiCost": { ...slot("Drained", 7), parts: [{ source: "Drained", op: "add", value: 14 }, { source: "Balanced Warrior", op: "add", value: -7 }] } };
    check("the unreduced cost: the Profile's at their Tier; nothing lowered, the Ki Wager out; what raises it in; a Technique's own Efficiency and Blitz's discount out",
      [M.unreducedKiCost(basicAttack, { profile: "beam" }, cost({})), M.unreducedKiCost(basicAttack, { profile: "beam", kiWager: 30 }, cost(lowered)),
       M.maneuverKiCost(basicAttack, { profile: "beam", kiWager: 0 }, cost(lowered)), M.unreducedKiCost(basicAttack, { profile: "beam" }, cost(raised)),
       M.unreducedKiCost(technique, { profile: "blitz" }, cost(lowered)), M.unreducedKiCost(basicAttack, { profile: "beam" }, cost({ "attack.kiCost": slot("Free", -90) })),
       M.unreducedKiCost(basicAttack, { profile: "simple" }, cost(lowered))], [56, 56, 49, 70, 91, 56, 0]);
    const kept = parent.system.effects.slots["wound.quarterKiCost"];
    parent.system.effects.slots["wound.quarterKiCost"] = true;
    const shown = CH.attackPreview(parent, await CH.previewAttack(parent, basicAttack, { profile: "beam", foundation: "energy", kiWager: 0, charges: 0 }, {}));
    check("and its quarter on the Wound", [shown.wound.parts.find(part => /^Spiritual Elite/.test(part.label))?.value], [Math.floor(8 * M.kiCostTier(parent) / 4)]);
    if (kept === undefined) delete parent.system.effects.slots["wound.quarterKiCost"]; else parent.system.effects.slots["wound.quarterKiCost"] = kept;
    // Dangerous Amplification (2): the Ki Point Cost as paid - its wager out, but only what of it was paid.
    const CHAT = read("module", "chat.mjs");
    check("the cost paid: as recorded, else worked out; Dangerous Amplification's limit; the card's own with Genki's and Blazing God's wagers left in",
      [CH.attackKiCost({ kiCostPaid: 40, kiWager: 90, paid: { ki: 60 } }), CH.attackKiCost({ kiWager: 20, paid: { ki: 60 } }),
       CHAT.includes("const most = Math.floor(Math.min(Number(kiCost) || 0, life));") && CHAT.includes("damageAttribute, kiCost: kiCostPaid ?? 0,"),
       CHAT.includes("- (wagerFromLife ? 0 : Math.max(0, kiWager - desperationLifeOf({ desperationLife }) - (Number(finalChanceLife) || 0)))) : null;") && CHAT.includes("...((kiCostPaid !== null) ? { kiCostPaid } : {}),"),
       CHAT.includes("...(reflecting ? {} : { baseKiCost: unreducedKiCost(maneuver, { profile, foundation, advantages, weapon, appliedProfiles,"),
       read("module", "use-maneuver.mjs").includes('name="transformed"${inAFormOrTranscended(actor) ? " checked" : ""}/>')], [40, 40, true, true, true, true]);
  }
  // Divine Healing "is considered a use of Combat Recovery for all of your effects": 1/2 of your Surgency more where Combat Recovery is raised
  // so (the user's, 2026-12-15: Surgency twice), doubled by Cosmic Flow (6)'s mark, spent. Dice fixed at 7.
  {
    const was = { roll: globalThis.Roll, chat: globalThis.ChatMessage, users: globalThis.game.users };
    globalThis.game.users = Object.assign([], { activeGM: null });
    globalThis.Roll = class { constructor(formula) { this.formula = formula; } async evaluate() { this.total = 7 + Number(/\+ (\d+)/.exec(this.formula)?.[1] ?? 0); return this; }
      async toMessage(data) { this.said = data; } };
    globalThis.ChatMessage = { getSpeaker: () => ({}) };
    const healer = (slots, conditions = {}) => {
      const writes = [];
      const actor = { name: "Kai", uuid: "Actor.kai", isOwner: true, items: [], getFlag: () => undefined,
        system: { baseTierOfPower: 2, surgency: 6, life: { value: 10, max: 200 }, divineKi: { value: 0, max: 50 }, threshold: { key: "healthy" },
          effects: { slots }, conditions }, update: async changes => { writes.push(changes); } };
      return { actor, writes };
    };
    const lifeOf = async (slots, conditions) => { const { actor, writes } = healer(slots, conditions); await CH.divineHealing(actor);
      return writes.map(each => each["system.life.value"]).filter(value => value !== undefined)[0]; };
    check("Divine Healing: 2d10(bT) + Surgency; with Combat Recovery's 1/2 Surgency, 3 more; doubled with Cosmic Flow (6)'s mark",
      [await lifeOf({}), await lifeOf({ "combatRecovery.halfSurgency": { add: 1 } }), await lifeOf({ "combatRecovery.halfSurgency": { add: 1 } }, { "recovery-doubled": 1 }),
       // Two Traits that raise it, both (2026-12-27).
       await lifeOf({ "combatRecovery.halfSurgency": { add: 2 } })],
      [10 + 13, 10 + 16, 10 + 32, 10 + 19]);
    globalThis.Roll = was.roll; globalThis.ChatMessage = was.chat; globalThis.game.users = was.users;
  }
  // Barrier Blow: the Base Die an additional time on the Wound - no Botch on it, a Critical Result of its own, the Critical Extra Dice for each die
  // that scores one; and 1/4 (rounded up) of the Might. Rolled with the dice given.
  {
    const was = { roll: globalThis.Roll, chat: globalThis.ChatMessage, users: globalThis.game.users };
    let faces = [];
    const dieOf = expression => ({ expression, faces: Number(/d(\d+)/.exec(expression)?.[1]), number: 1, total: faces.length ? faces.shift() : 0, results: [] });
    globalThis.Roll = class {
      constructor(formula, data = {}) { this.formula = formula; this.data = data; }
      async evaluate() {
        this.dice = [...this.formula.matchAll(/\d+d\d+(?:kh)?/g)].map(found => dieOf(found[0]));
        this.total = this.dice.reduce((sum, die) => sum + die.total, 0) + (Number(this.data.bonus) || 0);
        return this;
      }
    };
    globalThis.game.users = Object.assign([], { activeGM: null });
    const fighter = (natural = 0) => ({ name: "Kid", uuid: "Actor.kid", isOwner: true, items: [], getFlag: () => undefined, update: async () => {}, getActiveTokens: () => [],
      system: { baseTierOfPower: 1, tierOfPower: 1, criticalTarget: 10, might: 9, botch: { penalty: 2 }, talentUses: { round: [], encounter: [] }, armedTalents: [], resources: {},
        dice: { extra: { formula: "" }, critical: { formula: "1d8" } }, effects: { slots: natural ? { "wound.natural": { add: natural, parts: [] } } : {}, programs: [] } } });
    const wound = async (dice, natural = 0) => { faces = [...dice];
      const rolled = await CH.rollSide(fighter(natural), [{ label: "Wound", value: 5 }], { extraDice: [{ label: "Base Die again", baseAgain: true, formula: "1d10" }], criticalDice: "1d8",
        combatRoll: true, collect: false, slot: "wound" });
      return [rolled.total, rolled.outcome]; };
    check("the Base Die twice: neither Critical; the second alone; the first alone; both - the Critical Extra Dice twice, one Critical Result; a 1 on the second no Botch; the first a "
      + "Botch and the second Critical, both; what raises the Natural Result raises it too, never past 10",
      [await wound([4, 6]), await wound([4, 10, 3]), await wound([10, 4, 3]), await wound([10, 10, 3, 5]), await wound([4, 1]), await wound([1, 10, 3]), await wound([4, 9, 3], 2)],
      [[15, ""], [22, "critical"], [22, "critical"], [33, "critical"], [10, ""], [17, "botch"], [24, "critical"]]);
    // Its first Base Die replaced, or moved, once rolled (Karmic Chance, Experienced Drunk): the second's Critical Result stands, the first's comes and
    // goes with it, and what one brings once (Critical Perfection's 4).
    const judged = async (dice, then, how = {}, slots = {}) => { faces = [...dice]; const who = fighter(); Object.assign(who.system.effects.slots, slots);
      const side = await CH.rollSide(who, [{ label: "Wound", value: 5 }], { extraDice: [{ label: "Base Die again", baseAgain: true, formula: "1d10" }], criticalDice: "1d8", combatRoll: true, collect: false, slot: "wound", ...(how.unless ? { botchUnlessCritical: true } : {}) });
      faces = [...then];
      const next = await CH.rerollBaseDie(who, side, { forced: true, ...(how.shift ? { shift: how.shift } : {}) });
      return [side.total, next.total, next.outcome]; };
    const perfection = { "critical.rollBonus": { add: 4, parts: [] } };
    check("the first Base Die replaced: to a common one, to a Critical Result, to a Botch; both Critical and the first replaced; moved up, and up to a Critical Result",
      [await judged([4, 10, 3], [6]), await judged([4, 10, 3], [10, 5]), await judged([4, 10, 3], [1]), await judged([10, 10, 3, 5], [6]), await judged([4, 10, 3], [], { shift: 1 }), await judged([9, 10, 3], [5], { shift: 1 })],
      [[22, 24, "critical"], [22, 33, "critical"], [22, 17, "botch"], [33, 26, "critical"], [22, 23, "critical"], [27, 33, "critical"]]);
    check("what a Critical Result brings: once, with either; none left once neither is, and with the one a new Base Die scores",
      [await judged([4, 10, 3], [6], {}, perfection), await judged([4, 10, 3], [10, 5], {}, perfection), await judged([10, 4, 3], [6], {}, perfection), await judged([6, 4], [10, 3], {}, perfection)],
      [[26, 28, "critical"], [26, 37, "critical"], [26, 15, ""], [15, 26, "critical"]]);
    check("a Profile whose anything short of a Critical Result is a Botch: the second's is one", [await judged([4, 10, 3], [6], { unless: true }), await judged([4, 6], [7], { unless: true })],
      [[22, 24, "critical"], [13, 16, "botch"]]);
    globalThis.Roll = was.roll; globalThis.ChatMessage = was.chat; globalThis.game.users = was.users;
    const might = Math.ceil(model.might / 4);
    const blow = CH.attackPreview(parent, { maneuverId: "basic-attack", profile: "barrierBlow", foundation: "energy", kiWager: 0 });
    const beside = CH.attackPreview(parent, { maneuverId: "x", profile: "blast", secondProfile: "barrierBlow", foundation: "energy", kiWager: 0 });
    check("1/4 of the Might, rounded up, on its Wound, and the die in its formula - as a second Profile too; none on another's",
      [blow, beside, energy].map(each => [each.wound.parts.find(part => /Might/.test(part.label))?.value ?? 0, each.wound.dice.length - energy.wound.dice.length]),
      [[might, 1], [might, 1], [0, 0]]);
  }
  // A Triggered effect set Automatic, in a window that always asks (the Power Up's): ticked already (the user's, 2026-12-14).
  {
    const was = globalThis.fromUuidSync;
    const owner = { getFlag: (scope, key) => (key === "automatic") ? ["I1#3"] : [] };
    globalThis.fromUuidSync = uuid => (uuid === "Item.I1") ? { parent: owner } : null;
    const SRC = read("module", "chat.mjs");
    check("an effect set Automatic ticked in its window, one not set unticked; every window's trigger box asks it",
      [CH.automaticTicked({ sourceUuid: "Item.I1", blockId: "I1#3" }), CH.automaticTicked({ sourceUuid: "Item.I1", blockId: "I1#4" }),
       (SRC.match(/\$\{automaticTicked\((?:entry|effect)\)\}/g) ?? []).length], [" checked", "", 6]);
    globalThis.fromUuidSync = was;
  }
  // A Grapple Check rerolled (the user's, 2026-12-14): settled again where the winner turns, with the winner it was settled for.
  {
    const side = total => ({ total, natural: 5 });
    const settled = { grapple: { kind: "start", applied: true }, result: { challenger: side(8), defender: side(12) } };
    check("a Grapple Check rerolled: the other side winning now - settled again, undoing the first; the same side, nothing; not settled yet, nothing",
      [CH.grappleTurned(settled, { challenger: side(14), defender: side(12) }), CH.grappleTurned(settled, { challenger: side(10), defender: side(12) }),
       CH.grappleTurned({ ...settled, grapple: { kind: "start", applied: false } }, { challenger: side(14), defender: side(12) }),
       CH.grappleTurned({ result: settled.result }, { challenger: side(14), defender: side(12) })],
      [{ grapple: { kind: "start", applied: false, undo: "defender" } }, {}, {}, {}]);
  }
  // A Clash's win effects rerolled into the other side's win (the user's, 2026-12-20): settled again, what the first settling left taken back -
  // Life Points given back, the stacks of each Condition it gave taken off with their clocks (not another's), its hold let go, the State a Level.
  {
    const side = total => ({ total, natural: 5 });
    const won = { winEffects: { applied: true, conditions: ["shaken"] }, result: { challenger: side(14), defender: side(8) } };
    check("win effects rerolled: the other side winning now - settled again, the side it was settled for to undo; the same side, nothing; not "
      + "settled yet, nothing; none, nothing",
      [CH.winEffectsTurned(won, { challenger: side(14), defender: side(18) }), CH.winEffectsTurned(won, { challenger: side(16), defender: side(8) }),
       CH.winEffectsTurned({ ...won, winEffects: { ...won.winEffects, applied: false } }, { challenger: side(4), defender: side(8) }),
       CH.winEffectsTurned({ result: won.result }, { challenger: side(4), defender: side(8) })],
      [{ winEffects: { applied: false, conditions: ["shaken"], undo: "challenger" } }, {}, {}, {}]);
    const actorStub = (uuid, system, flags = {}) => {
      const a = { documentName: "Actor", uuid, id: uuid.split(".").pop(), name: uuid, isOwner: true, type: "character", system, flags,
        items: [] };
      a.getFlag = (scope, key) => a.flags[key];
      a.update = async changes => {
        for (const [key, value] of Object.entries(changes)) {
          if (key === "system.life.value") a.system.life.value = value;
          else if (key === "system.conditions") a.system.conditions = { ...value };
          else if (key === "system.timed") a.system.timed = [...value];
          else if (key === "system.states") a.system.states = { ...value };
          else if (key.startsWith("flags.dbu-ttrpg.")) a.flags[key.split(".").pop()] = value;
        }
      };
      return a;
    };
    // The ones not its own first - another's, another source's - and one more of its own than it gave (a second Shaken clock, kept).
    const goku = actorStub("Actor.goku", { life: { value: 50 }, conditions: {}, states: {}, timed: [
      { kind: "condition", key: "shaken", edge: "end", edges: 1, source: "Saiyan Superiority", on: "Actor.other" },
      { kind: "condition", key: "shaken", edge: "start", edges: 1, source: "Focused Evil", on: "Actor.frz" },
      { kind: "condition", key: "shaken", edge: "end", edges: 1, source: "Saiyan Superiority", on: "Actor.frz" },
      { kind: "condition", key: "broken", edge: "end", edges: 1, source: "Saiyan Superiority", on: "Actor.frz" },
      { kind: "condition", key: "shaken", edge: "end", edges: 2, source: "Saiyan Superiority", on: "Actor.frz" }] },
      { timeHolds: [{ uuid: "Actor.frz", cost: 2 }] });
    const frieza = actorStub("Actor.frz", { life: { value: 30 }, conditions: { shaken: 1, broken: 1 }, states: { berserk: 1 }, timed: [] });
    const people = { "Actor.goku": goku, "Actor.frz": frieza };
    const was = { from: globalThis.fromUuidSync, chat: globalThis.ChatMessage };
    const notes = [];
    globalThis.fromUuidSync = uuid => people[uuid] ?? null;
    globalThis.ChatMessage = { create: async data => { notes.push(data.content ?? ""); return {}; }, getSpeaker: () => ({}) };
    try {
      await CH.undoWinEffects({ speaker: {} }, { winEffects: {} }, "challenger",
        { lifeLost: 12, conditions: { shaken: 1, broken: 1 }, clockOn: "Actor.goku", source: "Saiyan Superiority", hold: true, state: "" },
        goku, frieza);
      await CH.undoWinEffects({ speaker: {} }, { winEffects: {} }, "challenger", null, goku, frieza);
      await CH.undoWinEffects({ speaker: {} }, { winEffects: {} }, "defender", null, goku, frieza);
    } finally { globalThis.fromUuidSync = was.from; globalThis.ChatMessage = was.chat; }
    check("win effects undone: 12 Life Points back; Shaken and Broken off; their clocks on Goku off, not another's nor another source's; the "
      + "hold let go; said, and where nothing was kept, said the table's; the defender's side, nothing said",
      [frieza.system.life.value, frieza.system.conditions, goku.system.timed.map(entry => `${entry.key}:${entry.on}:${entry.source}`), goku.flags.timeHolds,
       notes.length, /taken back/.test(notes[0] ?? ""), /the table's/.test(notes[1] ?? "")],
      [42, {}, ["shaken:Actor.other:Saiyan Superiority", "shaken:Actor.frz:Focused Evil", "shaken:Actor.frz:Saiyan Superiority"], [], 2, true, true]);
    // End to end: an area Clash's Shaken and Broken till the end of this turn and 5 Life Points, won, settled; rerolled into a loss, settled
    // again - all of it back as it was.
    const vegeta = actorStub("Actor.veg", { life: { value: 40 }, conditions: {}, states: {}, timed: [] });
    const nappa = actorStub("Actor.nap", { life: { value: 3, max: 100 }, conditions: {}, states: {}, timed: [] });
    const crowd = { "Actor.veg": vegeta, "Actor.nap": nappa };
    let flag = { challengerUuid: "Actor.veg", defenderUuid: "Actor.nap", maneuverName: "Saiyan Superiority",
      winEffects: { applied: false, conditions: ["shaken", "broken"], until: "end-now", lifeLoss: 5 }, result: { challenger: side(14), defender: side(8) } };
    const card = { speaker: {}, getFlag: () => flag, setFlag: async (scope, key, value) => { flag = value; } };
    const was2 = { from: globalThis.fromUuidSync, chat: globalThis.ChatMessage, game: globalThis.game };
    globalThis.fromUuidSync = uuid => crowd[uuid] ?? null;
    globalThis.ChatMessage = { create: async () => ({}), getSpeaker: () => ({}) };
    globalThis.game = { ...was2.game, messages: { contents: [] }, users: { activeGM: null } };
    let afterWin, afterTurn;
    try {
      await CH.settleWinEffects(card, flag);
      afterWin = [nappa.system.life.value, { ...nappa.system.conditions }, vegeta.system.timed.length, flag.winEffects.done?.lifeLost,
        flag.winEffects.done?.conditions];
      const turned = { ...flag, result: { challenger: side(14), defender: side(18) } };
      flag = { ...turned, ...CH.winEffectsTurned(flag, turned.result) };
      await CH.settleWinEffects(card, flag);
      afterTurn = [nappa.system.life.value, { ...nappa.system.conditions }, vegeta.system.timed.length, flag.winEffects.applied, flag.winEffects.done ?? null];
    } finally { globalThis.fromUuidSync = was2.from; globalThis.ChatMessage = was2.chat; globalThis.game = was2.game; }
    check("an area Clash won: 5 Life Points off 3 (to 0 - 3 kept as lost), Shaken and Broken with their two clocks, kept as done; rerolled into "
      + "a loss and settled again: all of it back (3, not 5), nothing kept",
      [afterWin, afterTurn], [[0, { shaken: 1, broken: 1 }, 2, 3, { shaken: 1, broken: 1 }], [3, {}, 0, true, null]]);
    // Hakai's Clashes: lost, the lesser loss all the same; rerolled into a win, that given back and the greater taken. A piece of theirs destroyed
    // with it, and put back where the Clash turns. And the Destruction Profile's Maximum Life Points, kept as one mark on one clock.
    {
      const beerus = actorStub("Actor.beer", { life: { value: 40, max: 40 }, conditions: {}, states: {}, timed: [], effects: { slots: {} } });
      const toppo = actorStub("Actor.topp", { life: { value: 90, max: 100 }, conditions: {}, states: {}, timed: [], effects: { slots: {} } });
      const sword = { id: "sword", name: "Sword", type: "gear", system: { equipped: true, crafted: { kind: "weapon", destroyed: false } } };
      toppo.items = Object.assign([sword], { get: id => (id === "sword") ? sword : undefined });
      const plain = toppo.update;
      const write = async (who, changes) => { for (const one of changes ?? []) for (const [path, value] of Object.entries(one)) if (path !== "_id") foundry.utils.setProperty(who.items.get(one._id), path, value); };
      toppo.update = async changes => { await write(toppo, changes.items); return plain(changes); };
      toppo.updateEmbeddedDocuments = async (type, changes) => write(toppo, changes);
      const cast = { "Actor.beer": beerus, "Actor.topp": toppo };
      const held = { from: globalThis.fromUuidSync, chat: globalThis.ChatMessage, game: globalThis.game };
      const said = [];
      globalThis.fromUuidSync = uuid => cast[uuid] ?? null;
      globalThis.ChatMessage = { create: async data => { said.push(data.content); return {}; }, getSpeaker: () => ({}) };
      globalThis.game = { ...held.game, messages: { contents: [] }, users: { activeGM: null } };
      const played = async (winEffects, first, second) => {
        let kept = { challengerUuid: "Actor.beer", defenderUuid: "Actor.topp", maneuverName: "Hakai", winEffects: { applied: false, ...winEffects }, result: first };
        const on = { speaker: {}, getFlag: () => kept, setFlag: async (scope, key, value) => { kept = value; } };
        await CH.settleWinEffects(on, kept);
        const one = [toppo.system.life.value, sword.system.crafted.destroyed, sword.system.equipped];
        const turned = { ...kept, result: second };
        kept = { ...turned, ...CH.winEffectsTurned(kept, second) };
        await CH.settleWinEffects(on, kept);
        return [one, [toppo.system.life.value, sword.system.crafted.destroyed, sword.system.equipped]];
      };
      let feature, piece, eroded, hakaiPlayed;
      try {
        const won = { challenger: side(14), defender: side(8) }, lost = { challenger: side(14), defender: side(18) };
        feature = await played({ lifeLoss: 30, lifeLossLost: 10 }, lost, won);
        toppo.system.life.value = 90;
        piece = await played({ lifeLoss: 24, destroys: "sword" }, won, lost);
        await CH.erodeMaxLife({ speaker: {} }, toppo, 12, "Destruction");
        await CH.erodeMaxLife({ speaker: {} }, toppo, 8, "Destruction");
        eroded = [toppo.system.conditions["life-eroded"], toppo.system.timed.length, said.some(each => /erased/.test(each))];
        toppo.system.life.max = 5;
        await CH.erodeMaxLife({ speaker: {} }, toppo, 5, "Destruction");
        eroded.push(said.some(each => /erased from existence/.test(each)), toppo.system.life.value);
        // Hakai itself, played: a Character two base Tiers lower next to its user, who has the Karma Points and pays them; then once an Encounter;
        // a Feature 2 Squares from them, destroyed, and the Clash at who stands by it.
        const scene = { id: "s", grid: { size: 100 }, tokens: [] };
        const put = (who, x, more = {}) => { const token = { actor: who, name: who.name, parent: scene, x, y: 0, width: 1, height: 1, id: who.id, ...more };
          token.document = token; scene.tokens.push(token); who.getActiveTokens = () => [token]; return token; };
        put(beerus, 0);
        const aim = put(toppo, 100);
        Object.assign(beerus.system, { baseTierOfPower: 6, might: 12 });
        Object.assign(toppo.system, { baseTierOfPower: 4, karma: 3, threshold: { key: "healthy" } });
        const rock = put({ documentName: "Actor", uuid: "Actor.rock", id: "rock", name: "Rock", type: "feature", items: [], getFlag: () => undefined,
          system: { rank: 2, qualities: [], life: { value: 10 } } }, 300);
        const was3 = { dialog: foundry.applications?.api?.DialogV2, canvas: globalThis.canvas, notify: globalThis.ui };
        const offered = [], answers = ["erase", "karma", "no", "feature"];
        foundry.applications = { ...(foundry.applications ?? {}), api: { ...(foundry.applications?.api ?? {}), DialogV2: { wait: async ({ buttons }) => {
          offered.push(buttons.map(each => each.action)); return answers.shift(); } } } };
        globalThis.canvas = { ...(was3.canvas ?? {}), grid: { size: 100 }, scene, tokens: { placeables: scene.tokens } };
        globalThis.ui = { notifications: { info: () => {}, warn: () => {} } };
        const cards = [], user = { isGM: true, active: true, targets: new Set([aim]) };
        globalThis.ChatMessage = { create: async data => { cards.push(data); return {}; }, getSpeaker: () => ({}) };
        globalThis.game = { ...held.game, user, messages: { contents: [] }, combat: { id: "c" },
          users: { activeGM: user, find: () => user } };
        const write2 = beerus.setFlag;
        beerus.setFlag = async (scope, key, value) => { beerus.flags[key] = value; };
        const plainUpdate = toppo.update;
        toppo.update = async changes => { if ("system.karma" in changes) toppo.system.karma = changes["system.karma"]; return plainUpdate(changes); };
        scene.deleteEmbeddedDocuments = async () => { scene.gone = true; };
        globalThis.game.scenes = { get: () => scene };
        scene.tokens.get = id => scene.tokens.find(each => each.id === id);
        try {
          await CH.hakai(beerus);
          const paid = [toppo.system.karma, cards.length, /not erased/.test(cards[0]?.content ?? "")];
          await CH.hakai(beerus);
          user.targets = new Set([rock]);
          await CH.hakai(beerus);
          const clash = cards.at(-1)?.flags?.["dbu-ttrpg"]?.clash?.winEffects;
          hakaiPlayed = [offered, paid, [clash?.lifeLoss, clash?.lifeLossLost], Boolean(scene.gone)];
        } finally {
          foundry.applications.api.DialogV2 = was3.dialog; globalThis.canvas = was3.canvas; globalThis.ui = was3.notify; beerus.setFlag = write2;
        }
      } finally { globalThis.fromUuidSync = held.from; globalThis.ChatMessage = held.chat; globalThis.game = held.game; }
      check("Hakai played: erased but for 2 Karma Points, once an Encounter; a Feature destroyed, 3x its Hardness Value (4(bT), theirs) won and it lost",
        hakaiPlayed, [[["piece:sword", "erase", "item", "no"], ["karma", "erased"], ["piece:sword", "item", "no"], ["feature", "item", "no"]], [1, 1, true], [48, 16], true]);
      check("Hakai's Feature Clash lost: 10 Life Points; rerolled into a win: those back, 30 taken. A Weapon destroyed and 24 Life Points won; rerolled "
        + "into a loss, both back", [feature, piece], [[[80, false, true], [60, false, true]], [[66, true, false], [90, false, true]]]);
      check("the Destruction Profile's Damage off the Maximum: 12 and 8, one mark of 20 on one clock; down to 0, erased, said, and no more Life Points than that", eroded, [20, 1, false, true, 5]);
    }
    // Every other outcome: marked turned, each settled one settled again, the winner's and loser's Moments answered again - not a Grapple's
    // or winEffects' (their own), nor Express Ticket's or Judo's (the winner's own buttons); none where the card holds no journal.
    const settledAll = { journal: { entries: [], mixed: false }, result: { challenger: side(14), defender: side(8) }, winAnswered: true, uniqueWon: true,
      thrust: { applied: true, push: 2 }, terrify: { applied: true }, snare: { applied: false }, grapple: { applied: true },
      winEffects: { applied: true }, express: { applied: true }, judo: { applied: true }, ready: ["a", "b"] };
    check("a Clash rerolled into the other side's win: its settled outcomes to settle again, turned for the side it was settled for; the "
      + "same winner, nothing; no journal, nothing",
      [CH.clashTurned(settledAll, { challenger: side(14), defender: side(18) }), CH.clashTurned(settledAll, { challenger: side(9), defender: side(8) }),
       CH.clashTurned({ ...settledAll, journal: null }, { challenger: side(14), defender: side(18) })],
      [{ thrust: { applied: false, push: 2 }, terrify: { applied: false }, turned: "challenger", winAnswered: false, uniqueWon: false }, {}, {}]);
    const SRCW = read("module", "chat.mjs");
    check("wired: the settling takes back what was left first, and keeps what it leaves (`done`)",
      [SRCW.includes("  if (undo) await undoWinEffects(message, clash, undo, done, challenger, target);\n  if (whoWonClash(clash.result) !== \"challenger\") {"),
       SRCW.includes("  await message.setFlag(SCOPE, CLASH_FLAG, { ...now, winEffects: { ...now.winEffects, done: kept } });"),
       SRCW.includes("await message.setFlag(SCOPE, CLASH_FLAG, { ...clash, winEffects: { ...clash.winEffects, applied: true, undo: null, done: null } });")],
      [true, true, true]);
  }
  // Petrification Plating (2): "reduce the Combat Rolls of any Opponent you are grappling as the Grappler by 1(bT)" for each Plate - an
  // Opponent's, not an Ally's (the user's, 2026-12-14: an Ally grappled was the case).
  {
    const grappler = { documentName: "Actor", id: "rock", uuid: "Actor.rock", name: "Rock", type: "character",
      system: { allies: [], effects: { slots: { "plating.grip": true } }, resources: { plate: { stacks: 2 } }, baseTierOfPower: 2 } };
    const was = { uuid: globalThis.fromUuidSync, grapple: model.grapple, id: parent.id, doc: parent.documentName, allies: model.allies };
    globalThis.fromUuidSync = uuid => (uuid === "Actor.rock") ? grappler : was.uuid?.(uuid) ?? null;
    Object.assign(parent, { id: "goku", documentName: "Actor" });
    model.grapple = { role: "grappled", partner: "Actor.rock" };
    const plated = side => side.parts.find(part => part.label === "Petrification Plating (Rock)")?.value ?? 0;
    const opposed = CH.attackPreview(parent, { maneuverId: "basic-attack", profile: "simple", foundation: "physical", kiWager: 0 });
    grappler.system.allies = ["goku"];
    const allied = CH.attackPreview(parent, { maneuverId: "basic-attack", profile: "simple", foundation: "physical", kiWager: 0 });
    check("Petrification Plating: an Opponent it grapples -1(bT) a Plate on their Strike and Wound; an Ally it grapples, nothing",
      [plated(opposed.strike), plated(opposed.wound), plated(allied.strike), plated(allied.wound)], [-4, -4, 0, 0]);
    globalThis.fromUuidSync = was.uuid;
    model.grapple = was.grapple;
    Object.assign(parent, { id: was.id, documentName: was.doc });
  }
  opened = [];
  await M.declareAttack({ ...basic, itemId: "b" }, DBUCharacterData.FOUNDATIONS, parent, { window: { ...win, previewRolls: async () => null } });
  const html = String(opened[0]?.content ?? "");
  check("drawn at the top, beside the pools", [html.includes('<span class="dbu-aw-h">Strike</span><span class="dbu-formula" data-aw-strike>'),
    html.includes('<span class="dbu-aw-h">Wound</span><span class="dbu-formula" data-aw-wound>'),
    html.indexOf("data-aw-strike") < html.indexOf('<div class="dbu-attack-pools"')], [true, true, true]);
  const USE = read("module", "use-maneuver.mjs");
  check("from the window's draft, a Signature Technique's read as the card reads it",
    [USE.includes("attackWindow.previewRolls = async state => {"), USE.includes("let made = allOut?.maneuver ?? rehearsed.maneuver;") && USE.includes("const shown = attackPreview(actor, await previewAttack(actor, made, lifeOnIt ?")],
    [true, true]);
}

// --- Stage 6: the Maneuver used once its Strike and the defences are rolled --------------------------------------------------------
{
  const M2 = M;
  check("what one use writes, apart from writing it", [M2.maneuverUseRecord({ id: "kamehameha-wave", usageLimit: { per: "round", amount: 1 }, encounterLimit: 2 }),
    M2.maneuverUseRecord({ id: "basic-attack" })],
    [{ entries: ["round:kamehameha-wave", "encounter:kamehameha-wave.encounter"], flags: {} }, { entries: [], flags: {} }]);
  const USE = read("module", "use-maneuver.mjs"), CHAT = read("module", "chat.mjs");
  check("an attack's uses noted on its card - its Ki and Actions paid now - and written once its Strike and defences are rolled, or its Wound reached",
    [USE.includes("const deferUse = Boolean(declared) && !atFeature && !held;"), USE.includes("  await recordUse(maneuver);"),
     USE.includes("if (entries.length) await recordUse(maneuver, entries);"),
     USE.includes("if (deferUse && (pendingUse.entries.length || !foundry.utils.isEmpty(pendingUse.flags))) declared = { ...declared, pendingUse };"),
     CHAT.includes("...(pendingUse && !reflecting ? { pendingUse } : {}),"),
     CHAT.includes("  // Its Strike rolled and every defence against it: the Maneuver used now (the user's, 2026-12-03).\n  await settlePendingUse(message, attack);"),
     CHAT.includes("  // A Wound reached without the exchange (a Duel won in its place, a hit taken for granted): the Maneuver used by now.\n  await settlePendingUse(message, attack);"),
     USE.indexOf("if (!outOfSequence) await payActions(actor, maneuver, actionsSpent);") < USE.indexOf("const deferUse = Boolean(declared)")],
    Array(8).fill(true));
}

// --- The Ki Point Cost as written, its real value beside it (the user's, 2026-12-04) ----------------------------------------------
{
  check("as written: the Profile's listed cost, a Maneuver's own covering it, per base Tier, nothing",
    [M.kiCostWritten({ id: "basic-attack" }, "blitz"), M.kiCostWritten({ id: "x", kiCostPerTier: 3, kiCostCoversProfile: true }, "blitz"),
     M.kiCostWritten({ id: "x", kiCostPerBaseTier: 2 }), M.kiCostWritten({ id: "x" })],
    [`${M.PROFILES.blitz.kiCostPerTier}(T)`, "3(T)", "2(bT)", "0"]);
  opened = [];
  press = null;
  await M.declareAttack({ ...basic, itemId: "b" }, DBUCharacterData.FOUNDATIONS, parent, { window: win });
  const html = String(opened[0]?.content ?? "");
  check("one row: the Cost with its chip, then the Wager with its own; every Profile row its cost as written",
    [html.includes('<div class="dbu-wager dbu-wager-top dbu-wager-row">'), html.indexOf("data-aw-cost") < html.indexOf("<span>Ki Wager</span>"),
     /data-cost-written="\d+\(T\)"/.test(html)], [true, true, true]);
}

// --- The Ki box as wide as its row, the Capacity beside it (the user's, 2026-12-04) --------------------------------------------------
{
  const MAN = read("module", "maneuvers.mjs"), CSS = read("styles", "dbu-ttrpg.css");
  check("its row: the Ki box then the Capacity's place; the Capacity drawn there, not with the pools on top; the Wager four digits wide",
    [MAN.includes('<div class="dbu-aw-kirow"><div class="dbu-aw-box dbu-aw-ki">${wager}</div><div class="dbu-aw-cap" data-attack-capacity></div></div>'),
     MAN.includes("if (capacityBox) capacityBox.innerHTML = capacity;"), CSS.includes('.dbu-aw-ki input[name="kiWager"] { width: calc(4ch + 26px); }')],
    [true, true, true]);
}

// --- The Profiles' scrollbar takes no room, shown only while scrolling (the user's, 2026-12-04) -------------------------------------
{
  const MAN = read("module", "maneuvers.mjs"), CSS = read("styles", "dbu-ttrpg.css");
  check("the native one hidden, a thin thumb over the edge that fades a moment after scrolling stops",
    [MAN.includes('overlayScrollbar(root.querySelector(".dbu-aw-pick"));'), MAN.includes("fade = setTimeout(() => thumb.classList.remove(\"active\"), 700);"),
     CSS.includes(".dbu-aw-overlay-scroll { position: relative; scrollbar-width: none; }"),
     CSS.includes(".dbu-aw-pick .dbu-profile-picker { max-height: none; overflow: visible; padding-right: 0; }")], [true, true, true, true]);
}

// --- The Ki Wager's hint under it alone, the Ki box narrower (the user's, 2026-12-04) ----------------------------------------------
{
  const MAN = read("module", "maneuvers.mjs");
  check("the Wager and its chip on a line, its hint under them, both in a column of their own beside the Cost",
    [MAN.includes('<span class="dbu-wager-side"><span class="dbu-wager-line"><label class="dbu-wager-ki"><span>Ki Wager</span>'),
     MAN.includes(" in Life)</span>` : \"\"}</em></span>")], [true, true]);
}

// --- The Ki box holds still; the Wager's hint by the Profile picked (the user's, 2026-12-04) ------------------------------------------
{
  const MAN = read("module", "maneuvers.mjs"), CSS = read("styles", "dbu-ttrpg.css");
  check("Life's most and Full Wager's shown while the Profile picked brings them; no \"added to the Wound Roll\"; chips and cost a set width",
    [MAN.includes('`<span data-wager-life${lifeAlways ? " data-always" : " hidden"}> (${lifeMax} in Life)</span>`'),
     MAN.includes('(profile.grantsAdvantage === "full-wager") ? " data-full" : ""'),
     MAN.includes("if (part && !(\"always\" in part.dataset)) part.hidden = !(key in pickedData);"),
     MAN.includes("added to the Wound Roll</em>"),
     CSS.includes(".dbu-aw-ki .dbu-ki-chip { width: 38px; min-width: 38px; padding: 0; margin: 0; }")], [true, true, true, false, true]);
}

// --- A number asked in the window beside its name, four digits wide (the user's, 2026-12-04) ----------------------------------------
{
  const CSS = read("styles", "dbu-ttrpg.css");
  check("an Advantage's in the Options, an effect's in the Effects; a row hidden stays hidden",
    [CSS.includes('.dbu-aw-opt:not([hidden]):has(> input[type="number"]) { display: grid;'),
     CSS.includes('.application.dbu-dialog.dbu-attack-window .dbu-respond-option input[type="number"] { flex: 0 0 auto; width: calc(4ch + 26px); }')],
    [true, true]);
}

// --- The Ki Point Cost's text no wider than "99(T) [999]" (the user's, 2026-12-04) --------------------------------------------------
check("the chip right after the cost; the room for \"99(T) [999]\" kept after it, before the Ki Wager",
  read("styles", "dbu-ttrpg.css").includes(".dbu-aw-ki .dbu-aw-cost-pay { display: inline-flex; align-items: center; gap: 6px; min-width: calc(11ch + 44px); font-weight: bold; }"), true);

// --- The Ki Wager capped as it is typed (the user's, 2026-12-04) -------------------------------------------------------------------
{
  const MAN = read("module", "maneuvers.mjs");
  check("its most from the Profile picked and its chip; held there as it is typed and as either changes, before the pools are drawn",
    [MAN.includes("return capped(fromLife ? maxLifeWager(actor, own) : maxKiWager(actor, own, { divine: fromDivine }));"),
     MAN.includes("if (Number.isFinite(typed) && (typed > most)) wagerBox.value = String(most);"),
     MAN.indexOf("root.addEventListener(\"change\", clampWager);") < MAN.indexOf("      bindAttackPools(root);")], [true, true, true]);
}

// --- The Ki Point Cost's workings on hover (the user's, 2026-12-04) ------------------------------------------------------------------
{
  const caster = { name: "Goku", getFlag: () => undefined, items: { get: () => null }, system: { tierOfPower: 3, baseTierOfPower: 3,
    effects: { slots: {
      "attack.kiCost": { add: -3, parts: [{ op: "add", value: -3, written: "-1(T)", source: "Spirit Control" }] },
      "maneuvers.kiCost": { add: -3, parts: [{ op: "add", value: -3, written: "-1(T)", source: "Slow Starter" }] } } } } };
  const technique = { id: "kamehameha", name: "Kamehameha", signature: true, attacking: true, kiCostPerTier: 6, profile: "blast",
    kiCostSplit: [{ label: "TP Cost", written: "50/5(T)", perTier: 10 }, { label: "Efficiency", written: "-4(T)", perTier: -4 }] };
  const trace = [];
  const total = M.maneuverKiCost(technique, { profile: "blast" }, caster, trace);
  check("a Signature's: TP Cost and Efficiency by name, its Profile, each effect by its own name - and they add up to the price",
    [trace.map(part => part.label).filter(label => ["TP Cost", "Efficiency", "Slow Starter", "Spirit Control"].includes(label)),
     trace.some(part => /Profile$/.test(part.label)), trace.reduce((sum, part) => sum + part.value, 0) === total],
    [["TP Cost", "Efficiency", "Slow Starter", "Spirit Control"], true, true]);
  const tip = M.kiCostTip(technique, { profile: "blast" }, caster);
  check("drawn as a workings table, the wager left out", [tip.includes('class="dbu-breakdown"'), tip.includes("50/5(T)"), tip.includes(`[${total}]`)],
    [true, true, true]);
  const MAN = read("module", "maneuvers.mjs");
  check("shown on the cost's text for the Profile picked", MAN.includes("try { costShown.dataset.baseTip = win.costTip(picked ? profile : \"\"); }"), true);
}

// A Technique's own cost, part by part, adds up to what it charges (technique.mjs techniqueKiSplit, techniqueKiPerTier).
{
  const TQ = await import(modUrl("technique.mjs"));
  const sigs = [{ level: "super", profile: "blast", features: [{ id: "efficiency", ranks: 1 }] },
    { level: "ultimate", profile: "beam", features: [{ id: "inefficiency", ranks: 2 }], superProfile: "multi-profile", secondProfile: "blast" },
    { level: "super", profile: "simple", features: [{ id: "efficiency", ranks: 3 }] }];
  check("the parts sum to its price per Tier, whatever its Efficiency, Inefficiency or Super Profile",
    sigs.map(sig => TQ.techniqueKiSplit(sig).reduce((sum, part) => sum + part.perTier, 0) === TQ.techniqueKiPerTier(sig)), [true, true, true]);
  check("named: TP Cost, then Efficiency or Inefficiency by name", TQ.techniqueKiSplit(sigs[1]).map(part => part.label).slice(0, 2),
    ["TP Cost", "Inefficiency (2)"]);
}

// --- Earthling-Raised on one row, its box first (the user's, 2026-12-04) -------------------------------------------------------------
{
  const USE = read("module", "use-maneuver.mjs"), CSS = read("styles", "dbu-ttrpg.css");
  check("its box, its name, its search beside them; unticked, nothing taken; typing ticks it",
    [USE.includes('<div class="dbu-respond-option dbu-ua-search dbu-aw-search-row"${tip(...raisedBy)}>'),
     USE.includes("if (on && !on.checked) return \"\";"), USE.includes("if (earthlingOn && String(input.value ?? \"\").trim()) earthlingOn.checked = true;"),
     CSS.includes(".dbu-respond-option.dbu-ua-search.dbu-aw-search-row { flex-direction: row; align-items: center; }")], [true, true, true, true]);
}

// An effect's row unticked, dimmed (the user's, 2026-12-04).
check("an Effects row with its box unticked dimmed", read("styles", "dbu-ttrpg.css")
  .includes('.dbu-aw-effects .dbu-respond-option:has(> input[type="checkbox"]:not(:checked)) { opacity: 0.5; }'), true);

// The window polished (the user's, 2026-12-04): its boxes alike as cards, a Profile's name and cost on one line, its Category under.
{
  const CSS = read("styles", "dbu-ttrpg.css");
  check("the polish block there, a Profile's cost kept on its name's line",
    [CSS.includes("The attack window, polished (the user's, 2026-12-04"),
     CSS.includes(".dbu-attack-window .dbu-aw-pick .dbu-profile-cost { grid-column: 3; grid-row: 1; }")], [true, true]);
}

// Ascended Signature in the Options (the user's, 2026-12-04): a box, unticked where the Technique has it, ticked where an option added it.
{
  const U = await import(modUrl("use-maneuver.mjs"));
  const USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs");
  const row = { key: "ascendedSignature", kind: "confirm", name: "Ascended Signature", text: "As an Ultimate", place: "options" };
  check("its row: a box in the Options, ticked to begin with where `on`, its answer probing the window again",
    [M.declareRowsHtml([row], "options").includes('<input type="checkbox" name="ask-ascendedSignature"/>'),
     M.declareRowsHtml([{ ...row, on: true, reprobe: true }], "options").includes('data-aw-reprobe><input type="checkbox" name="ask-ascendedSignature" checked/>'),
     M.declareRowsHtml([row]), MAN.includes("if (event.target.closest(\"[data-aw-reprobe]\")) run();")], [true, true, "", true]);
  const probe = [];
  await M.declareQuestion(parent, { probe }, { key: "ascendedSignature", place: "options", on: true, reprobe: true, title: "Ascended Signature" });
  check("probed: noted with `on` and `reprobe`", [probe[0]?.on, probe[0]?.reprobe, probe[0]?.place], [true, true, "options"]);
  check("asked in the window, not before it: its own window gone from where the Technique is picked; answered before Karmic Assault",
    [USE.includes("const ascend = await foundry.applications.api.DialogV2.wait({\n        classes: [\"dbu-dialog\"], window: { title: `${technique.name} - Ascended Signature` },"),
     USE.includes("ascendOffer = { owned: (technique.advantages ?? []).includes(\"ascended-signature\"), chosen: chosenAscend, bought };"),
     USE.indexOf("const ascends = await askAscension(actor, maneuver, declared, Boolean(ascendOffer?.owned),")
       < USE.indexOf("const assaulted = await karmicAssault(actor, maneuver, declared, declared.windowPicks?.multi?.karmic);"),
     USE.includes("await askAscension(actor, maneuver, draft, Boolean(ascendOffer?.owned), ascensionTaken(state.technique, state.answers));")],
    [false, true, true, true]);
  // Violent Monster (7) and Legacy of the Scholars (2) are [Triggered]: rows of the Effects; taken, the box on the right ticked to begin with.
  check("Violent Monster's and Legacy's Ascended Signature: [Triggered] rows of the Effects, their answer probing again; paid once declared",
    [USE.includes('return [{ key: "violentAscend", slot: "chosenTechnique.ascend", title: "Violent Monster", text: "Ascended Signature on it - once an Encounter",'),
     USE.includes('return offer.bought ? [{ key: "scholarsAscend", slot: "scholars.ascend", title: "Legacy of the Scholars", text: "Ascended Signature on it - 2 Revenge Points",'),
     USE.includes("if (await declareQuestion(actor, declared, { ...trigger, reprobe: true })) return trigger.key;"),
     USE.includes('return ascensionGiven(picks) || ["violentAscend", "scholarsAscend"].some(key => Boolean(answers?.[key]));'),
     USE.includes('if (triggered === "scholarsAscend") await (await import("./chat.mjs")).spendRevenge(actor, 2);'),
     USE.includes("ascensionGiven(declared.windowPicks?.technique) || Boolean(triggered));")], [true, true, true, true, true, true]);
  check("ticked to begin with only where an option added it (Earthling-Raised, Quick Thinking, the efficient box)",
    [USE.includes('return declareQuestion(actor, declared, { key: "ascendedSignature", place: "options", on: Boolean(given), reprobe: true,'),
     USE.includes('[picks.earthling, picks.quickThinking, picks.efficientAdvantage].includes("ascended-signature")')], [true, true]);
  check("an Ultimate's own fields drawn on a Super that may ascend, shown while the box is ticked",
    USE.includes(`const onlyUltimate = (maybeUltimate && !technique.ultimate) ? ' data-aw-when="ask-ascendedSignature" hidden' : "";`), true);
  const technique = { id: "kamehameha", name: "Kamehameha", itemId: "k", signature: {}, level: "super", profile: "beam", superProfile: "" };
  const draft = { profile: "beam", foundation: "energy", advantages: [], kiWager: 0 };
  const rows = await U.superProfileRows(parent, technique, draft, { maybeUltimate: true });
  check("Karmic Assault on a Super that may ascend: its row hidden till Ascended Signature is ticked, read as nothing while hidden",
    [Boolean(rows?.effects.includes(' data-aw-when="ask-ascendedSignature" hidden')),
     rows?.read({ querySelector: () => ({ value: "giga-flare", checked: true, closest: () => ({}) }) }).karmic,
     rows?.read({ querySelector: () => ({ value: "giga-flare", checked: true, closest: () => null }) }).karmic],
    [true, { id: "", second: "" }, { id: "giga-flare", second: "", extra: 0 }]);
  // Giga Flare's and Super Combination's extra Actions in the Options (the user's, 2026-12-04), while it is picked.
  check("Karmic Assault's extra Actions: rows of their own section in the Options, shown while Giga Flare or Super Combination is picked",
    [Boolean(rows?.karmicOptions.includes('data-aw-when="awKarmicOn&awKarmic=giga-flare"><span>Extra Actions</span>')),
     Boolean(rows?.karmicOptions.includes('data-aw-when="awKarmicOn&awKarmic=super-combination"><span>Extra Actions</span>')),
     rows?.read({ querySelector: selector => ({ value: selector.includes("awKarmicGiga") ? "2" : "giga-flare", checked: true, closest: () => null }) }).karmic,
     read("module", "maneuvers.mjs").includes('+ section("Karmic Assault", win.karmicOptions ?? "", " data-aw-auto")')],
    [true, true, { id: "giga-flare", second: "", extra: 2 }, true]);
  check("once declared: the window's number taken, asked in a window only where there was none; a field hidden answers nothing",
    [USE.includes("const typed = declared.windowPicks?.multi?.karmic?.extra;"), USE.includes("Number(typed ?? await askPlayerAmount("),
     MAN.includes('return Boolean(input) && !input.closest?.("[hidden]") && ((input.type === "checkbox") ? input.checked : (input.value === wanted));')],
    [true, true, true]);
}

// The last windows of an attack turned into its rows (the user's, 2026-12-04: "arreglalos a todos").
{
  const USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs");
  check("a Signature's own Giga Flare / Super Combination extra Actions: numbers in the Options' Super Profile section, not the Effects",
    [/optionFields\.push\(`<label class="dbu-aw-opt"><span>Extra Actions<\/span>\s*<input type="number" name="gigaFlare"/.test(USE),
     /optionFields\.push\(`<label class="dbu-aw-opt"><span>Extra Actions<\/span>\s*<input type="number" name="superCombination"/.test(USE),
     USE.includes('<span class="dbu-respond-name">Giga Flare: extra Actions</span>'),
     MAN.includes('+ section(win.techniqueOptionsTitle ?? "Super Profile", win.techniqueOptions ?? "")')], [true, true, false, true]);
  check("Two-Step Strike: a [Triggered] row of the Effects, the Thrust made once declared before the rest - no window before the attack window",
    [USE.includes('const push = await declareQuestion(actor, declared, { key: "twoStepStrike", title: "Two-Step Strike",'),
     USE.includes("await askTwoStep(actor, maneuver, draft, twoStepThrust, targetActor);"),
     USE.includes("await askTwoStep(actor, maneuver, declared, twoStepThrust, targetActor);"),
     USE.includes("window: { title: `${maneuver.name} - Two-Step Strike` },")], [true, true, true, false]);
  check("an Advantage added for this use that asks a choice (Trick Attack's Skill): the choice beside it in its row, read; a window only where none was",
    [USE.includes('${choiceSelect("earthling", earthlingOffered.map(entry => entry.def))}</div>`);'),
     USE.includes('${choiceSelect("quickThinking", thinkingOffered.map(entry => entry.def))}'),
     USE.includes('${choiceSelect("efficientAdvantage", efficientOffered.map(entry => entry.def))}'),
     USE.includes('${choiceSelect("creativeCondition", conditionDef ? [conditionDef] : [])}'),
     USE.includes("for (const type of [\"change\", \"input\", \"dbu-pick\"]) root.addEventListener(type, follow);"),
     USE.includes("const typed = answers.choices?.[field];"), USE.includes("delete answers.choices;"),
     (USE.match(/window: \{ title: `Quick Thinking - \$\{thought.name\}` \}/g) ?? []).length], [true, true, true, true, true, true, true, 0]);
}

// Employed for Skill: a row of two picks in the Effects, no window after declaring (the user's, 2026-12-04).
{
  const trimmer = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "employed.skillTrim": true } }, tierOfPower: 2 }) });
  const probe = [];
  await M.askEmployedSkill(trimmer, { advantages: ["homing", "homing", "efficiency"], probe });
  const row = M.declareRowsHtml(probe);
  check("probed: one row, two selects of its Advantages (each once)",
    [probe[0]?.kind, probe[0]?.count, probe[0]?.options.filter(option => option.value === "a:homing").length,
     row.includes('<select name="ask-employedSkill-0">'), row.includes('<select name="ask-employedSkill-1">')], ["picks", 2, 1, true, true]);
  const trimmed = await M.askEmployedSkill(trimmer, { advantages: ["homing", "homing", "efficiency"],
    windowPicks: { asked: { "employedSkill-0": "a:homing", "employedSkill-1": "a:homing" } } });
  check("answered in the window: Homing picked twice - two ranks off, +4(T) Wound",
    [trimmed?.declared.advantages, trimmed?.declared.woundExtra?.[0]?.written, trimmed?.declared.woundExtra?.[0]?.value, trimmed?.kiPerTier],
    [["efficiency"], "+4(T)", 8, 0]);
  const none = await M.askEmployedSkill(trimmer, { advantages: ["homing"], windowPicks: { asked: { "employedSkill-0": "", "employedSkill-1": "" } } });
  check("nothing picked: nothing taken off, no window", none, null);
}

// A Pilot's: the Vehicle Weapon a pick of the Options, Way of the Pilot an amount row - no windows after declaring (the user's, 2026-12-04).
{
  const USE = read("module", "use-maneuver.mjs"), VEH = read("module", "vehicles.mjs");
  check("the Vehicle Weapon: a pick of the Options (the first to begin with), probed where more than one fits; its window only as a fallback",
    [USE.includes('return declareQuestion(actor, declared, { key: "vehicleWeapon", kind: "choice", place: "options", none: offered[0]?.id ?? "",'),
     USE.includes("if (offered.length > 1) await askVehicleWeapon(actor, vehicle, draft, offered);"),
     USE.includes("const pickedId = (offered.length === 1) ? offered[0].id : await askVehicleWeapon(actor, vehicle, declared, offered);")],
    [true, true, true]);
  check("Way of the Pilot: an amount row of the Effects, probed for a Pilot",
    [VEH.includes('Math.floor(Number(await declareQuestion(actor, declared, { key: "wayOfThePilot", kind: "amount",'),
     VEH.includes("if (!amount || Array.isArray(declared.probe)) return declared;"),
     USE.includes("if (vehicle) await askWayOfThePilot(actor, vehicle, draft, targetActor);")], [true, true, true]);
}

// United Attack's Ally and whose mark the Squares keep: picks of the Options, no windows after declaring (the user's, 2026-12-04).
{
  const USE = read("module", "use-maneuver.mjs"), UA = read("module", "united-attack.mjs");
  check("United Attack: the Ally asked a pick of the Options, the first to begin with; no warning while probed",
    [UA.includes('const picked = await declareQuestion(actor, declared, { key: "unitedPartner", kind: "choice", place: "options", none: partners[0].uuid,'),
     UA.includes("if (!Array.isArray(declared?.probe)) {"), USE.includes("await askUnitedPartner(actor, maneuver, draft);"),
     USE.includes("const partner = await askUnitedPartner(actor, maneuver, declared);")], [true, true, true, true]);
  check("two Profiles that mark the Squares: whose mark a pick of the Options - its own, a second one, its Weapon's Elemental Blade",
    [USE.includes('return declareQuestion(actor, declared, { key: "markFrom", kind: "choice", place: "options", none: marking[0],'),
     USE.includes('const marking = [...new Set([draft.profile, maneuver.secondProfile ?? "", draft.weapon?.elementalBlade ?? ""])]'),
     USE.includes("const pick = await askSquareMark(actor, out, marking, next.name);")], [true, true, true]);
}

// The Throw: Throwing Technique in the Attacking Maneuver list, a Barrage Weapon's Profile among the Profiles (the user's, 2026-12-04).
{
  const USE = read("module", "use-maneuver.mjs");
  check("Throwing Technique: its Techniques in the window's Attacking Maneuver list, picked - the use made again as it through the Throw",
    [USE.includes("maneuvers.push(...throwAs.map(item => ({ value: `throwAs:${item.id}`, label: `${item.name} (Throwing Technique)` })));"),
     USE.includes('if (to.startsWith("throwAs:")) return await useTechnique(actor, to.slice("throwAs:".length), { via: "throw", presetThrown: thrown, targetUuid });'),
     USE.includes("window: { title: `${thrown.name} - Throwing Technique` }"), USE.includes("window: { title: `${thrown.name} - Profile` }")],
    [true, true, false, false]);
}

// The questions asked only once another is answered: probed under it, shown while that answer stands (the user's, 2026-12-04).
{
  const MAN = read("module", "maneuvers.mjs");
  const flags = { inferior: { uuid: "foe", round: `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}` } };
  const tuffle = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "tuffle.revengeSpend": true, "hate.charge": true } }, resources: { revengepoints: { stacks: 3 } }, tierOfPower: 1 }),
    getFlag: (scope, key) => flags[key] });
  const probe = [];
  await M.askRevenge(tuffle, { probe }, { name: "x" }, { uuid: "foe" });
  check("Hate Empowerment: probed under Energy of Revenge, shown from 2 Revenge Points",
    [probe.map(entry => entry.key), probe[1]?.when], [["revenge", "hateCharge"], "ask-revenge-on&ask-revenge>=2"]);
  check("syncWhen reads \"name>=N\" and \"name!=value\"; Twin Weapon (3) under (2)'s box; Artillery's Magnitude under its shape",
    [MAN.includes("const compare = /^([^!>=~]+)(>=|!=)(.*)$/.exec(when);"),
     MAN.includes('...((probing && !assisted) ? { when: "ask-twinWound" } : {}) })) {'),
     MAN.includes('probing ? { ...declared, probeWhen: "ask-artillery-on" } : declared, "artilleryMagnitude", {')], [true, true, true]);
}

// The rows kept to their column (the user's, 2026-12-04: "que el espacio este optimizado"): nothing scrolls sideways, an Effects row wraps
// its note rather than squeeze it, two picks narrower, the Options' Other a name over its pick.
{
  const CSS = read("styles", "dbu-ttrpg.css"), USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs");
  check("the rows kept to their column",
    [CSS.includes(".dbu-attack-window .dbu-aw-effects, .dbu-attack-window .dbu-aw-options { overflow-x: hidden; }"),
     CSS.includes(".dbu-attack-window .dbu-aw-effects .dbu-respond-source { flex: 1 1 auto; min-width: 0; }"),
     CSS.includes(".dbu-attack-window .dbu-aw-effects .dbu-respond-option:has(> select + select) > select { max-width: 112px; }"),
     CSS.includes(".dbu-attack-window .dbu-aw-options .dbu-respond-option > select { flex: 1 1 100%; width: 100%; min-width: 0; }")],
    [true, true, true, true]);
  check("extra Actions named short under a section that names the Super Profile",
    [USE.includes('optionsTitle: SUPER_PROFILES[superProfile]?.label ?? "Super Profile"'),
     MAN.includes('+ section(win.techniqueOptionsTitle ?? "Super Profile", win.techniqueOptions ?? "")'),
     USE.includes("<span>Giga Flare: extra Actions</span>")], [true, true, false]);
}

// A [Triggered] question's box first (the user's, 2026-12-04: Spiritual Apprentice a dropdown with no toggle).
{
  const USE = read("module", "use-maneuver.mjs");
  const spec = { key: "spiritualApprentice", kind: "choice", none: "pay", title: "Goku: Spiritual Apprentice",
    options: [{ value: "free", label: "No Ki Point Cost (12) - once an Encounter" }, { value: "pay", label: "Pay it" }] };
  const probe = [];
  await M.declareQuestion(parent, { probe }, spec);
  const row = M.declareRowsHtml(probe);
  check("one way to take it: its box, what it does beside it - no dropdown",
    [row.includes('<input type="checkbox" name="ask-spiritualApprentice-on"/>'), row.includes("<select"), row.includes("No Ki Point Cost (12)")],
    [true, false, true]);
  check("answered: its box unticked - not taken; ticked - taken",
    [await M.declareQuestion(parent, { windowPicks: { asked: { "spiritualApprentice-on": false } } }, spec),
     await M.declareQuestion(parent, { windowPicks: { asked: { "spiritualApprentice-on": true } } }, spec)], ["pay", "free"]);
  const amount = M.declareRowsHtml([{ key: "riskyBet", kind: "amount", name: "Risky Bet", max: 8 }]);
  check("an amount: its box first too, 0 when unticked",
    [amount.includes('<input type="checkbox" name="ask-riskyBet-on"/><span class="dbu-respond-name">Risky Bet</span>'),
     await M.declareQuestion(parent, { windowPicks: { asked: { "riskyBet-on": false, riskyBet: "5" } } }, { key: "riskyBet", kind: "amount", max: 8 })],
    [true, 0]);
  check("a Signature's own picks and numbers: their box put first as they are drawn, their \"None\" gone; Karmic Assault's and a granted Super Profile's a box",
    [USE.includes("on.name = `${control.name}On`;"), USE.includes("control.querySelector('option[value=\"\"]')?.remove();"),
     USE.includes("if (form.querySelector?.(`[name=\"${name}On\"]`)?.checked === false) return null;"),
     USE.includes('row(`${box("awKarmicOn")}${name("Karmic Assault: a Super Profile")}<select name="awKarmic">'),
     USE.includes('row(`${box("awGrantedOn")}${name("A Super Profile on it")}<select name="awGranted">')], [true, true, true, true, true]);
}

// A question's hover: the printed line of the effect that offers it (the user's, 2026-12-04), found by the Slot it reads.
{
  const R = await import(modUrl("racial.mjs"));
  const named = ["maneuvers.mjs", "use-maneuver.mjs", "chat.mjs"].flatMap(file => [...read("module", file)
    .matchAll(/(?:key: "\w+", slot|[{,] slot): "([\w.]+)"/g)].map(m => m[1]));
  // (A roll's own `slot: "strike"` is not one - an effect's Slot has a dot.)
  const slots = [...new Set(named)].filter(slot => slot.includes("."));
  const missing = slots.filter(slot => !R.slotEffectLine(parent, slot));
  check(`every Slot a question names finds its effect's printed line (${slots.length} of them)`, missing, []);
  check("Spiritual Apprentice's: its (7)", R.slotEffectLine(parent, "attack.freeOnce").startsWith("(7)"), true);
  const probe = [];
  await M.declareQuestion(parent, { probe }, { key: "x", slot: "attack.freeOnce", tip: "Once a Round." });
  check("the row's hover that line, before what the question says of itself", probe[0]?.tip.startsWith("(7)"), true);
}

// What the window read in a browser (2026-12-04 check, the real rows and syncWhen): each question's answer from it.
{
  const asked = { "spiritualApprentice-on": false, "revenge-on": false, revenge: "0", "artillery-on": true, artillery: "cone",
    artilleryMagnitude: "0", "revengeBomber-on": false, revengeBomber: "all", "employedSkill-on": true, "employedSkill-0": "a:homing",
    "employedSkill-1": "", ascendedSignature: true };
  const d = { windowPicks: { asked } };
  check("read back: Spiritual Apprentice not taken, Revenge 0, Artillery's Cone, Revenge Bomber not taken, Employed's one pick, Ascended",
    [await M.declareQuestion(parent, d, { key: "spiritualApprentice", kind: "choice", none: "pay", options: [{ value: "free" }, { value: "pay" }] }),
     await M.declareQuestion(parent, d, { key: "revenge", kind: "amount", max: 4 }),
     await M.declareWait(parent, d, "artillery", { buttons: [{ action: "sphere" }, { action: "cone" }, { action: "line" }, { action: "no" }] }),
     await M.declareQuestion(parent, d, { key: "revengeBomber", kind: "choice", none: "no", options: [{ value: "all" }, { value: "yes" }, { value: "no" }] }),
     await M.declareQuestion(parent, d, { key: "employedSkill", kind: "picks", count: 2, options: [{ value: "a:homing" }, { value: "d:slow" }] }),
     await M.declareQuestion(parent, d, { key: "ascendedSignature" })],
    ["pay", 0, "cone", "no", ["a:homing"], true]);
  check("a Signature's own boxes put only on its own rows", read("module", "use-maneuver.mjs")
    .includes('for (const row of root.querySelectorAll("[data-technique-fields] .dbu-respond-option:not([data-no-toggle])")) {'), true);
  check("a number's box ticked as it is typed, not only once it is left (Enter may declare first)",
    [read("module", "maneuvers.mjs").includes("if (lead) lead.checked = (Number(event.target.value) || 0) > 0;"),
     read("module", "use-maneuver.mjs").includes('if (control.type === "number") control.addEventListener("input", () => { on.checked = (Number(control.value) || 0) > 0; });')],
    [true, true]);
}

// The Strike-time Ki check is gone (the user's, 2026-12-05): an attack is paid as it is made, past its Declaration - nothing priced again
// as its Strike is rolled.
check("no Strike-time Ki check, no declaring again from it", ["attackCostCheck", "REDECLARE_QUERY", "redeclareAttack", "kiRaisedRow", "priceCheck"]
  .some(name => read("module", "chat.mjs").includes(name) || read("module", "use-maneuver.mjs").includes(name)), false);

// Every number of the window held to its most as it is typed (the user's, 2026-12-04: Risky Bet's, as the Ki Wager is).
check("any number of the window capped at its most as typed - the Ki Wager by its own", read("module", "maneuvers.mjs")
  .includes("if (Number.isFinite(most) && Number.isFinite(typed) && (typed > most)) event.target.value = String(most);"), true);

// An attack declared and not made gives back all it took since its window closed (the user's, 2026-12-04: refused out of Melee Range,
// a ticked effect's use spent all the same).
{
  const U = await import(modUrl("use-maneuver.mjs"));
  const flags = { injuringRound: "old" };
  const system = { ki: { value: 50 }, capacity: { spent: 4 }, divineKi: { value: 0 }, narrativeStamina: { value: 3 },
    resources: { revengepoints: { stacks: 3 } }, usedManeuvers: ["a"], talentUses: { round: [], encounter: [] }, actionsSpent: { standard: 0 },
    life: { value: 20, max: 30 }, states: {} };
  let written = null;
  let writtenWith = null;
  const actor = { system, flags: { "dbu-ttrpg": flags }, update: async (changes, options) => { written = changes; writtenWith = options; } };
  const snapshot = U.declarationSnapshot(actor);
  // What the declaration's asks did since: Ki and Capacity spent, a Resource spent and one gained, a use counted, a flag set and one
  // changed, Life lost to another's attack meanwhile.
  Object.assign(system, { ki: { value: 40 }, capacity: { spent: 14 }, resources: { revengepoints: { stacks: 1 }, power: { stacks: 2 } },
    usedManeuvers: ["a", "b"], talentUses: { round: ["x"], encounter: [] }, life: { value: 5, max: 30 } });
  Object.assign(flags, { injuringRound: "now", glassApplyRound: "now" });
  await U.undoDeclaration(actor, snapshot);
  check("not made: each thing it took given back as it was - pools, Resources whole, uses, flags (one set since, unset) - Life left alone",
    [written?.["system.ki.value"], written?.["system.capacity.spent"], written?.["system.resources"], written?.["system.usedManeuvers"],
     written?.["system.talentUses"], written?.["flags.dbu-ttrpg.injuringRound"], "flags.dbu-ttrpg.-=glassApplyRound" in (written ?? {}),
     "system.life.value" in (written ?? {}), "system.narrativeStamina.value" in (written ?? {})],
    [50, 4, { revengepoints: { stacks: 3 } }, ["a"], { round: [], encounter: [] }, "old", true, false, false]);
  check("written as a giving back, not a regaining - Protector of the Dragon Ball, Crimson Sacrifice, High Risk Battler, Vampire, a Stamina payment, a Power lost",
    [writtenWith?.dbuKiRaw, writtenWith?.dbuRegainAnyway, writtenWith?.dbuHighRisk, writtenWith?.dbuVampire, writtenWith?.dbuNoStamina, writtenWith?.dbuPowerKept],
    [true, true, true, true, true, true]);
  // The Life Points its own effects took (Apoplectic Beast's...), as many back - to the most; and a State entered for it (Combat Cat's) left.
  const again = U.declarationSnapshot(actor);
  Object.assign(system, { life: { value: 22, max: 30 }, states: { superior: 1 } });
  await U.undoDeclaration(actor, again, { lifePaid: 6 });
  check("not made: the Life Points its own effects took given back, and a State entered for it left",
    [written?.["system.life.value"], written?.["system.states"]], [28, {}]);
  Object.assign(system, { life: { value: 27, max: 30 }, states: {} });
  await U.undoDeclaration(actor, U.declarationSnapshot(actor), { lifePaid: 6 });
  check("never past their most", written?.["system.life.value"], 30);
  // And what they did going down through a Health Threshold: Reduced Momentum, the Break Value (found by the passes, 2026-12-24).
  {
    const worn = { id: "gi", name: "Gi", system: { equipped: true, layer: "top", crafted: { breakLost: 1 } } }, writes = [], items = [worn]; items.get = id => items.find(item => item.id === id);
    const payer = { name: "Kale", items, flags: {}, system: { life: { value: 20, max: 30 }, momentum: { pending: 0 }, usedManeuvers: [] },
      update: async changes => { writes.push(changes); }, updateEmbeddedDocuments: async (type, changes) => { writes.push(changes); } };
    const hadCard = globalThis.ChatMessage; const cards = []; globalThis.ChatMessage = { create: async data => { cards.push(data.content); }, getSpeaker: () => ({}) };
    const before = U.declarationSnapshot(payer);
    payer.system = { ...payer.system, life: { value: 8, max: 30 }, momentum: { pending: 1 } }; worn.system = { equipped: false, layer: "", crafted: { breakLost: 2 } };
    await U.undoDeclaration(payer, before, { lifePaid: 12 });
    check("not made: no Reduced Momentum for them, the Apparel's Break Value back and worn again - said once",
      [writes.some(each => each["system.life.value"] === 20), writes.some(each => each["system.momentum.pending"] === 0),
       writes.find(Array.isArray)?.[0], cards.length], [true, true, { _id: "gi", "system.crafted.breakLost": 1, "system.equipped": true, "system.layer": "top" }, 1]);
    check("a Doff Bonus the Weights gave as they broke goes too, once an Encounter as before", [/const onBreaking = key => \/\^encounter:\(spare\|doff\)/.test(read("module", "use-maneuver.mjs")),
      read("module", "use-maneuver.mjs").includes('await clockOff(actor, KINDS.CONDITION, ["doff-bonus"]);')], [true, true]);
    writes.length = 0; await U.undoDeclaration(payer, U.declarationSnapshot(payer));
    check("no Life Points paid: neither touched", writes.length, 0);
    globalThis.ChatMessage = hadCard;
  }
  const lifeLoss = /export async function reduceLifePoints\([\s\S]*?\n}\n/.exec(read("module", "chat.mjs"))[0];
  check("what is given back is what was lost, a Dead one's half - not what counts for the Wound Roll", [lifeLoss.includes("return { taken, knockedThrough, lost };"),
    (read("module", "maneuvers.mjs").match(/lifePaid: \(Number\(declared\.lifePaid\) \|\| 0\) \+ lost,/g) ?? []).length, read("module", "use-maneuver.mjs").includes("lifePaid += lost;")], [true, 2, true]);
  {
    const CHM = read("module", "chat.mjs"), one = name => { const from = CHM.indexOf(name); return CHM.slice(from, CHM.indexOf("\n}\n", from)); };
    const oos = one("async function takeOutOfSequence("), offer = one("async function takeOffer("), malice = one("async function maliceOutOfSequence(");
    check("out of sequence as in it: an attack declared and not made takes nothing; Majin Malice's Life Points back where nothing was made of them",
      [oos.includes("if (!went && !undo.made && undo.snapshot)"), offer.indexOf("const asPressed = declarationSnapshot(actor);") < offer.indexOf("actor.setFlag("), offer.lastIndexOf("undo.made = true;") > offer.indexOf("await spendManeuverCost(actor, maneuver, price)"),
       malice.includes("if (!went && !undo.made) await undoDeclaration(actor, before, { lifePaid: lost });")], [true, true, true, true]);
    const since = U.snapshotSince({ ki: 50, actions: { counter: 0 }, flags: { weaponMaster: 1, studied: "a" }, resources: { greed: { stacks: 2 } }, crossing: 1 },
      [[{ ki: 50, actions: { counter: 1 }, flags: { weaponMaster: 2, studied: "a" }, resources: { greed: { stacks: 2 } } }, { ki: 44, actions: { counter: 1 }, flags: { weaponMaster: 2, studied: "b", hurt: true }, resources: {} }]]);
    check("an Exploit closed gives its Counter Action and what was counted before its window back - not what another did to them while it was open",
      since, { ki: 44, actions: { counter: 0 }, flags: { weaponMaster: 1, studied: "b", hurt: true }, resources: {}, crossing: 1 });
    check("the Energy Charge out of sequence declares what it feeds, and costs nothing where it is not", [offer.includes("if (maneuver.charge) {"), offer.includes("ownOutOfSequence(actor, maneuver.id)")], [true, true]);
    check("Life Points given back are never taken for regained ones", [(read("module", "use-maneuver.mjs").match(/\{ \.\.\.GIVEN_BACK \}/g) ?? []).length, one("async function giveBackLeaving(").includes("{ ...GIVEN_BACK }")], [2, true]);
    check("Sleeping ends for Poisoned and Compelled, a Master's Minion Mark; not for Suffocating, Lightning nor Gravity",
      [read("module", "effects", "moments-runtime.mjs").includes("/^condition:(poisoned|compelled)$/"), read("module", "combat.mjs").includes("at Weather Tier ${tier}`, wakes: false }"), read("module", "gravity.mjs").includes("wakes: false }")], [true, true, true]);
  }
  check("True God of Power (5) against a Category that cannot be reduced: neither lowered nor the Soak doubled", [read("module", "chat.mjs").includes("else if (!attack.categoryLocked) standard = true;"),
    read("module", "chat.mjs").includes("Boolean(attack.categoryLocked) ||")], [true, false]);
  // A Vehicle's Life Points Way of the Pilot took, given back - to its most.
  let vehicleWritten = null;
  const vehicle = { uuid: "Actor.ship", isOwner: true, system: { life: { value: 40, max: 50 } }, update: async changes => { vehicleWritten = changes; } };
  const hadUuid = globalThis.fromUuidSync;
  globalThis.fromUuidSync = uuid => ((uuid === "Actor.ship") ? vehicle : null);
  await U.undoDeclaration(actor, U.declarationSnapshot(actor), { vehiclePaid: { uuid: "Actor.ship", amount: 15 } });
  globalThis.fromUuidSync = hadUuid;
  check("not made: the Vehicle's Life Points Way of the Pilot took given back, to its most", vehicleWritten?.["system.life.value"], 50);
  const USE = read("module", "use-maneuver.mjs");
  check("its point kept as its window closes, with the Life Points paid since; given back by useManeuver where it was not made",
    [USE.includes("undo.snapshot = beforeWindow ?? declarationSnapshot(actor);") && USE.includes("beforeWindow ??= sinceAsked(); },")
      // What was taken before the window, back - but for what another changed while it was open; and back, too, as another Maneuver is picked in it.
      && USE.includes("const sinceAsked = () => tookFirst ? snapshotSince(tookFirst[0], [[tookFirst[1], declarationSnapshot(actor)]]) : declarationSnapshot(actor);")
      && USE.includes("if (tookFirst) undo.snapshot = beforeWindow ?? sinceAsked();"), USE.includes("undo.lifePaid = () => Number(declared?.lifePaid) || 0;"),
     USE.includes("if (!used && undo.snapshot) await undoDeclaration(actor, undo.snapshot, { lifePaid: undo.lifePaid?.() ?? 0, vehiclePaid: undo.vehiclePaid?.() ?? null });")], [true, true, true]);
  const MAN = read("module", "maneuvers.mjs");
  check("Apoplectic Beast's and Ferocious Assault's Life Points carried on the attack, and Questing Wisdom's and Way of the Warrior's",
    [(MAN.match(/lifePaid: \(Number\(declared\.lifePaid\) \|\| 0\) \+ lost/g) ?? []).length,
     USE.includes("if (lifePaid) answers.lifePaid = (Number(declared.lifePaid) || 0) + lifePaid;")], [2, true]);
}

// The preliminary Strike and Wound follow the effects answered (the user's, 2026-12-04): their declaration rehearsed - nothing written,
// no window opened.
{
  const U = await import(modUrl("use-maneuver.mjs"));
  const CH = await import(modUrl("chat.mjs"));
  const flags = {};
  let writes = 0;
  const injurer = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "wound.injuring": true, "wound.riskyBet": true } }, tierOfPower: 2, baseTierOfPower: 2 }),
    getFlag: (scope, key) => flags[key], setFlag: async () => { writes++; }, update: async () => { writes++; } });
  const basic = M.getManeuver("basic-attack");
  const draft = { profile: "simple", foundation: "physical", advantages: [], kiWager: 0, probe: [] };
  const asked = { "injuring": true, "riskyBet-on": true, riskyBet: "3" };
  const before = opened.length;
  const rehearsed = (await U.rehearseDeclaration(injurer, basic, draft, { answers: asked }, null)).declared;
  check("rehearsed: Injuring Wound's and Risky Bet's rows on it - nothing written to the character, no window opened",
    [rehearsed.strikeExtra?.length, rehearsed.woundExtra?.map(part => part.value), writes, opened.length - before, "probe" in rehearsed],
    [1, [2 * 2, 6], 0, 0, false]);
  const unticked = (await U.rehearseDeclaration(injurer, basic, draft, { answers: { injuring: false, "riskyBet-on": false, riskyBet: "3" } }, null)).declared;
  check("unticked: nothing on it", [unticked.strikeExtra ?? [], unticked.woundExtra ?? []], [[], []]);
  const shown = CH.attackPreview(injurer, { ...rehearsed, maneuverId: "basic-attack", tags: [] });
  check("the preview reads them: Injuring Wound's Strike and both Wounds in its parts",
    [shown.strike.parts.some(part => /Injuring/.test(part.label ?? "")), shown.wound.parts.filter(part => /Injuring|Risky Bet/.test(part.label ?? "")).length],
    [true, 2]);
  check("its Energy Charges counted as the card will - its own, its Profile's", [CH.previewCharges(injurer, { profile: "simple", charges: 1 }),
    CH.previewCharges(injurer, { profile: "simple" })], [1, 0]);
  // What an effect added is in its own Charges before its Technique and its Damage Category read them, as postAttack adds it.
  const twinned = await CH.previewAttack(injurer, M.getManeuver("basic-attack"), { profile: "simple", foundation: "physical", advantages: [],
    twinCharge: true, greedCharges: 2 }, { held: 1 });
  check("an effect's Energy Charges among its own, as postAttack counts them (held 1, Twin Weapon 1, Power of the Hera 2)",
    [twinned.charges, twinned.energyCharges], [4, 4]);
  // An effect that pays Life Points as it is declared - Apoplectic Beast's - ticked: its row on the Wound, nothing lost, nothing said.
  let posted = 0;
  const hadChat = globalThis.ChatMessage;
  globalThis.ChatMessage = { create: async () => { posted++; }, getSpeaker: () => ({}) };
  const beast = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "apoplectic.lifeWound": true } }, states: { raging: 2 }, tierOfPower: 2, baseTierOfPower: 2, life: { value: 30, max: 30 } }),
    getFlag: (scope, key) => flags[key], setFlag: async () => { writes++; }, update: async () => { writes++; } });
  const raged = (await U.rehearseDeclaration(beast, basic, draft, { answers: { apoplectic: true } }, null)).declared;
  globalThis.ChatMessage = hadChat;
  check("rehearsed: Apoplectic Beast's Wound row - no Life lost, nothing said in the chat, nothing written",
    [raged.woundExtra?.map(part => part.value), posted, writes], [[4], 0, 0]);
  // The whole declaration as useManeuverOnce makes it (the user's, 2026-12-04: "fijate mas"): Revenge Bomber's Life Points on the
  // Ki Wager, the Damage Attribute picked in the Options - no window.
  const bomberFlags = {};
  const bomber = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "revenge.finalChance": true } }, tierOfPower: 2, baseTierOfPower: 2, life: { value: 17, max: 30 }, threshold: { key: "injured" } }),
    getFlag: (scope, key) => bomberFlags[key], setFlag: async () => { writes++; }, update: async () => { writes++; } });
  const openedBefore = opened.length;
  const bombed = await U.rehearseDeclaration(bomber, basic, { ...draft, profile: "clearing", foundation: "energy" },
    { answers: { revengeBomber: "all" } }, null);
  check("rehearsed: Revenge Bomber's Self-Explosion, its Life Points on the Ki Wager - no window, nothing written",
    [bombed.declared.selfExplosion, bombed.declared.kiWager, opened.length - openedBefore, writes], [true, 17, 0, 0]);
  check("it hands back the Maneuver as it would be made, and what the declaration collects",
    [bombed.maneuver?.id, bombed.collected], ["basic-attack", 0]);
  check("Way of the Pilot: the Vehicle's Life Points not taken on a rehearsal, and carried to be given back",
    [read("module", "vehicles.mjs").includes('if (!declared.dry) await requestActorUpdate(vehicle, { "system.life.value": (Number(vehicle.system.life?.value) || 0) - amount });'),
     read("module", "vehicles.mjs").includes("...(declared.dry ? {} : { vehiclePaid: { uuid: vehicle.uuid, amount } }) };")], [true, true]);
  const CHAT = read("module", "chat.mjs");
  check("a rehearsed character answers no Moment, loses no Life, enters no State",
    [CHAT.includes("if (actor.dbuRehearsal) return null;"), CHAT.includes("if (target.dbuRehearsal) return { taken, knockedThrough: false, lost: taken };"),
     read("module", "effects", "moments-runtime.mjs").includes("if (actor?.dbuRehearsal) return false;")], [true, true, true]);
}

// The window's Strike and Wound as postAttack makes the attack (the user's, 2026-12-04: "fijate con los efectos de los strike y wound"):
// the rows it adds from the declaration, what it asks once made answered from the window, the Modifier Maneuvers ticked.
{
  const CH = await import(modUrl("chat.mjs"));
  const flags = {};
  const fighter = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "combatMode.charges": true } }, tierOfPower: 2, baseTierOfPower: 2,
    resources: { revengepoints: { stacks: 2 }, power: { stacks: 3 } }, states: {}, threshold: { key: "critical" } }),
    getFlag: (scope, key) => flags[key] });
  const basic = M.getManeuver("basic-attack");
  const declared = { profile: "simple", foundation: "physical", advantages: [], kiWager: 0, eyeWeapon: true, warriorTension: true, revengeSpent: 4,
    modifiers: [{ id: "called-shot", name: "Called Shot", strikePerTier: -2, woundPerTier: 0, damageCategoryShift: 0 }] };
  const made = await CH.previewAttack(fighter, basic, declared, { answers: { combatMode: true } });
  const rows = made.woundExtra.map(part => `${part.label} ${part.value}`);
  check("its declaration's rows as postAttack adds them - Eye of the Dragon's Wound, Warrior's, Energy of Revenge's (as many as held)",
    rows, ["Eye of the Dragon 4", "Warrior 12", "Energy of Revenge (2) 4"]);
  check("what it asks once made, answered in the window: Combat Mode's Energy Charges, one a stack of Power", made.energyCharges, 3);
  const shown = CH.attackPreview(fighter, made);
  check("the Modifier Maneuvers ticked on its Strike (Called Shot's); the Ki Wager with what is free beside it",
    [shown.strike.parts.some(part => (part.label === "Called Shot") && (part.value === -4)),
     CH.attackPreview(fighter, await CH.previewAttack(fighter, basic, { ...declared, kiWager: 3, freeWager: 2 }, {})).wound.parts
       .find(part => part.label === "Ki Wager")?.value], [true, 5]);
  const unasked = await CH.previewAttack(fighter, basic, { profile: "simple", foundation: "physical", advantages: [] }, { answers: { combatMode: false } });
  check("unanswered, nothing of it", [unasked.woundExtra.length, unasked.energyCharges], [0, 0]);
  // Every row it adds is one postAttack adds - the two kept beside each other.
  const CHAT = read("module", "chat.mjs");
  const body = (from, to) => CHAT.slice(CHAT.indexOf(from), CHAT.indexOf(to, CHAT.indexOf(from) + from.length));
  const previewBody = body("export async function previewAttack(", "\nexport function attackPreview(");
  const postBody = body("export async function postAttack(", "\n}\n");
  const labels = [...previewBody.matchAll(/(?:strikeExtra|woundExtra)\.push\(\{ label: ("[^"]+"|`[^`]+`)/g)].map(found => found[1]);
  check("each of its rows written as postAttack writes it", labels.filter(label => !postBody.includes(`label: ${label}`)), []);
  check("as many as postAttack's own (Minion Army's, asked of the Master, aside)", new Set(labels).size,
    new Set([...postBody.matchAll(/(?:strikeExtra|woundExtra) = \[\.\.\.(?:strikeExtra|woundExtra), \{ label: ("[^"]+"|`[^`]+`)/g)]
      .map(found => found[1]).filter(label => !/Minion Army|Super Elastic Body/.test(label))).size);
}

// What answers the declaration, on the preliminary Strike and Wound (the user's, 2026-12-05: Crimson Sacrifice (5)'s G(T) missing there):
// the declare-maneuver Moment read as Slots - ticked in the window, nothing run.
{
  const CH = await import(modUrl("chat.mjs"));
  const { compile } = await import(modUrl("effects/parser.mjs"));
  const { getTrait } = await import(modUrl("effects/traits.mjs"));
  const script = getTrait("kaioken-crimson-sacrifice").script.replaceAll("$G", "1").replaceAll("$M", "0");
  const { program, errors } = compile(script);
  const kaio = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), { tierOfPower: 1, baseTierOfPower: 1 }) });
  const entries = (program.blocks ?? []).filter(b => ["triggered", "automatic"].includes(b.mode)).map(b => ({ sourceId: "cs", sourceName: "Crimson Sacrifice",
    program: { ...program, blocks: [b] }, blockId: `cs#${b.index}`, armed: b.mode === "automatic", available: true }));
  const ultimate = { name: "K", signature: true, ultimate: true, attacking: true };
  const fifth = entries.find(entry => entry.program.blocks[0].mode === "triggered")?.blockId;
  const ticked = CH.declarationMomentPreview(kaio, { maneuver: ultimate, attackingManeuver: true, kiWager: 0, targets: [] },
    { answers: { [`trigger-${fifth}`]: true }, entries });
  const unticked = CH.declarationMomentPreview(kaio, { maneuver: ultimate, attackingManeuver: true, kiWager: 0, targets: [] },
    { answers: { [`trigger-${fifth}`]: false }, entries });
  const notUltimate = CH.declarationMomentPreview(kaio, { maneuver: { ...ultimate, ultimate: false }, attackingManeuver: true, kiWager: 0, targets: [] },
    { answers: { [`trigger-${fifth}`]: true }, entries });
  check("Crimson Sacrifice (5), Grade 1, Tier 1, ticked: G(T) = 1 on the Wound; unticked or not an Ultimate, nothing",
    [errors.length, ticked.momentWound?.value, unticked.momentWound ?? null, notUltimate.momentWound ?? null], [0, 1, null, null]);
  const shown = CH.attackPreview(kaio, await CH.previewAttack(kaio, M.getManeuver("basic-attack"),
    { profile: "simple", foundation: "physical", advantages: [], momentWound: ticked.momentWound }, {}));
  check("on the preliminary Wound, as the card's own row", shown.wound.parts.find(part => part.label === "Crimson Sacrifice")?.value, 1);
  check("the rehearsal reads it as useManeuverOnce's declare-maneuver", read("module", "use-maneuver.mjs")
    .includes("const answered = (await import(\"./chat.mjs\")).declarationMomentPreview(actor, { maneuver, targets: target ? [target] : [],"), true);
}

// The Ki Point Cost as it will be paid, shown in the window (the user's, 2026-12-05: Spiritual Apprentice's 0 not seen).
{
  const CH = await import(modUrl("chat.mjs"));
  const controller = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), {
    effects: { slots: { "energyControl.cost": true } }, tierOfPower: 4, kiCostTier: 2 }), getFlag: () => undefined });
  const technique = { signature: true, attacking: true };
  check("Energy Control's 2(T) off as the window has it: ticked, at most the price; not ticked, or not a Technique, none",
    [CH.energyControlDiscount(controller, technique, 13, { energyControlCost: true }), CH.energyControlDiscount(controller, technique, 3, { energyControlCost: true }),
     CH.energyControlDiscount(controller, technique, 13, {}), CH.energyControlDiscount(controller, { attacking: true }, 13, { energyControlCost: true })],
    [4, 3, 0, 0]);
  const USE = read("module", "use-maneuver.mjs");
  const MAN = read("module", "maneuvers.mjs");
  check("priced as useManeuverOnce: Energy Control, then Spiritual Apprentice (its row's answer, on the stand-in) - the wager apart",
    [USE.includes("const free = await askSpiritualApprentice(rehearsalActor(actor), made, answered, price);"),
     USE.includes("return { ...shown, allOut: allOut?.wager ?? null, cost: { value: listed, notes }, mosts: { kiCost: ownCost }, ...(blocked ? { blocked } : {}) };")], [true, true]);
  check("shown in the Ki Point Cost's brackets, marked, its reasons on its hover",
    [MAN.includes("costShown.dataset.value = String(shown.cost.value);"),
     MAN.includes('costShown.classList.toggle("dbu-aw-cost-changed", shown.cost.notes.length > 0);'),
     read("styles", "dbu-ttrpg.css").includes(".application.dbu-dialog.dbu-attack-window .dbu-aw-cost.dbu-aw-cost-changed {")], [true, true, true]);
  // The owner's, 2026-12-10: the box counts the Modifier Maneuvers' Ki - "x(T)+y(T) [z]", each on its hover; the pools apart.
  check("the Ki Point Cost box counts each Modifier ticked, as written and in its brackets, named on its hover",
    [MAN.includes("box.textContent = `${written} [${(Number(box.dataset.value) || 0) + extra}]`;"),
     MAN.includes("const written = `${box.dataset.written ?? \"\"}${ticked.map(each => `+${each.dataset.written || (Number(each.dataset.ki) || 0)}`).join(\"\")}`;"),
     MAN.includes('data-written="${esc(entry.written ?? \"\")}"'),
     read("module", "use-maneuver.mjs").includes("written: (entry.modifier.kiCostPerTier || entry.modifier.kiCostPerBaseTier) ? kiCostWritten(entry.modifier) : \"\",")],
    [true, true, true, true]);
  check("every box of its rows one size, its two glyphs laid over each other", read("styles", "dbu-ttrpg.css")
    .includes("--checkbox-size: 16px; flex: none; width: 16px; height: 16px; margin: 0 2px 0 0; font-size: 16px; line-height: 16px; position: relative;"), true);
}

// Multi-Profile with Blitz (the user's, 2026-12-05): its Ki Point Cost not applied, its effects are - "If this Attacking Maneuver is a
// Signature Technique, reduce the KP Cost by 2(T)" among them.
{
  const tiered = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), { tierOfPower: 3, baseTierOfPower: 3, kiCostTier: 3,
    effects: { slots: {} } }), getFlag: () => undefined });
  const technique = { id: "t", name: "Rush", signature: true, attacking: true, kiCostPerTier: 6, superProfile: "multi-profile" };
  const declared = { profile: "megaFlare", foundation: "energy", kiWager: 0 };
  const plain = M.maneuverKiCost(technique, declared, tiered);
  const blitzed = M.maneuverKiCost({ ...technique, secondProfile: "blitz" }, declared, tiered);
  const otherSecond = M.maneuverKiCost({ ...technique, secondProfile: "crushing" }, declared, tiered);
  const notTechnique = M.maneuverKiCost({ ...technique, signature: false, secondProfile: "blitz" }, declared, tiered)
    - M.maneuverKiCost({ ...technique, signature: false }, declared, tiered);
  check("a Signature with Blitz as its second Profile: 2(T) less (Tier 3: 6); another second Profile, or no Signature, nothing off",
    [plain - blitzed, plain - otherSecond, notTechnique], [6, 0, 0]);
  check("its written cost with it", [M.kiCostWritten({ ...technique, secondProfile: "blitz" }, "megaFlare"), M.kiCostWritten(technique, "megaFlare")],
    ["8(T)", "10(T)"]);
  const trace = [];
  M.maneuverKiCost({ ...technique, secondProfile: "blitz" }, declared, tiered, trace);
  check("named on the cost's hover", trace.some(part => (part.label === "Blitz (its other Profile)") && (part.value === -6)), true);
}

// Efficiency added for this use (the user's, 2026-12-05: Earthling-Raised's, its price not changed): 4(T) a rank, as its build's.
{
  const tiered = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), { tierOfPower: 2, baseTierOfPower: 2, kiCostTier: 2,
    effects: { slots: {} } }), getFlag: () => undefined });
  const technique = { id: "t", name: "Wave", signature: true, attacking: true, kiCostPerTier: 6, advantages: ["homing"],
    kiCostSplit: [{ label: "TP Cost", written: "30/5(T)", perTier: 6 }] };
  const declared = { profile: "megaFlare", foundation: "energy", kiWager: 0, advantages: ["homing"] };
  const plain = M.maneuverKiCost(technique, declared, tiered);
  const added = M.maneuverKiCost(technique, { ...declared, advantages: ["homing", "efficiency"] }, tiered);
  const built = M.maneuverKiCost({ ...technique, advantages: ["homing", "efficiency"] }, { ...declared, advantages: ["homing", "efficiency"] }, tiered);
  const cheap = M.maneuverKiCost({ ...technique, kiCostPerTier: 2 }, { ...declared, advantages: ["homing", "efficiency"] }, tiered);
  check("Efficiency added for this use: 4(T) off (Tier 2: 8); one in its build, already in its price; never below its Profile's",
    [plain - added, plain - built, M.maneuverKiCost({ ...technique, kiCostPerTier: 2 }, declared, tiered) - cheap], [8, 0, 4]);
  const trace = [];
  M.maneuverKiCost(technique, { ...declared, advantages: ["homing", "efficiency"] }, tiered, trace);
  check("named on the cost's hover", trace.some(part => (part.label === "Efficiency, this use") && (part.value === -8)), true);
  check("the window's Ki Point Cost marked with what this use changed of it, each named", read("module", "use-maneuver.mjs")
    .includes("const notes = workings.filter(part => forThisUse.test(part.label ?? \"\") && part.value)"), true);
  // Taken off by Employed for Skill (the user's, 2026-12-05: "se recalcula el precio sin efficiency"): its price made again from its parts.
  const builtEff = { ...technique, advantages: ["homing", "efficiency"], kiCostPerTier: 2,
    kiCostParts: { fixed: false, x: 6, efficiency: 1, inefficiency: 0, superPart: 0, off: 0 } };
  const keptEff = M.maneuverKiCost(builtEff, { ...declared, advantages: ["homing", "efficiency"] }, tiered);
  const trimmedEff = M.maneuverKiCost(builtEff, { ...declared, advantages: ["homing"], trimmed: ["efficiency"] }, tiered);
  const floored = { ...builtEff, kiCostPerTier: 0, kiCostParts: { fixed: false, x: 3, efficiency: 1, inefficiency: 0, superPart: 0, off: 0 } };
  const flooredOff = M.maneuverKiCost(floored, { ...declared, advantages: ["homing"], trimmed: ["efficiency"] }, tiered)
    - M.maneuverKiCost(floored, { ...declared, advantages: ["homing", "efficiency"] }, tiered);
  const unsaid = M.maneuverKiCost(builtEff, { ...declared, advantages: ["homing"] }, tiered) - keptEff;
  check("Efficiency taken off by Employed for Skill: its price made again without it (Tier 2: 8 more); from a floor its build sat on, only "
    + "what is past it (3(T): 6); fewer in the list with nothing taken off, nothing",
    [trimmedEff - keptEff, flooredOff, unsaid], [8, 6, 0]);
  const trace2 = [];
  M.maneuverKiCost(builtEff, { ...declared, advantages: ["homing"], trimmed: ["efficiency"] }, tiered, trace2);
  check("named on the hover", trace2.some(part => (part.label === "Efficiency taken off, this use") && (part.value === 8)), true);
  check("Employed for Skill keeps what it took off; a Technique's definition its price's parts",
    [read("module", "maneuvers.mjs").includes("declared: { ...declared, advantages: left, trimmed: [...(declared.trimmed ?? []), ...gone],"),
     read("module", "use-maneuver.mjs").includes("kiCostParts: techniqueKiParts(sig, item.actor?.system?.effects?.slots),")], [true, true]);
  check("Flexible Technique's Efficiency priced with them, not taken off twice",
    read("module", "use-maneuver.mjs").includes("if (declared.flexibleEfficiency) maneuver = {"), false);
}

// The Declare Defense window (the user's design, 2026-12-05 - Respond's, renamed): the attack window's shape, narrower, two columns.
{
  const CHAT = read("module", "chat.mjs");
  const CSS = read("styles", "dbu-ttrpg.css");
  check("Declare Defense: the card's button and the window renamed; the attack window's fixed shape, 700 wide, no Options column",
    [CHAT.includes('respond.textContent = "Declare Defense";'), CHAT.includes('classes: ["dbu-dialog", "dbu-attack-window", "dbu-defense-window"],'),
     CHAT.includes("position: { width: 700, height: 540 },"), CSS.includes(".dbu-defense-window .dbu-aw.dbu-dw { grid-template-columns: 220px 1fr; }")],
    [true, true, true, true]);
  check("the Counter Maneuver a list starting at None (the Dodge); the Defend's options in the box under it, each its KP; Heartbeat its own box",
    [CHAT.includes('<div class="dbu-aw-box dbu-aw-maneuver"><div class="dbu-aw-h">Counter Maneuver</div><select name="counter-${id}">'),
     CHAT.includes('`<option value="dodge" data-ki="0" data-note="No Maneuver, no Action - your Dodge Roll.${layout.absolute'),
     CHAT.includes('<div class="dbu-dw-defend" data-dw-defend hidden>'), CHAT.includes('<div class="dbu-aw-box dbu-dw-heart"><div class="dbu-aw-h">Heartbeat</div>')],
    [true, true, true, true]);
  check("an Effect shown with what it answers - Direct Hit's, Guard's or Direct Hit's, the Defend's; the Karmic Effects among the Effects",
    [CHAT.includes('return (moment === "direct-hit") ? "defend:directHit" : (moment === "guard-or-direct-hit") ? "defend:guard|directHit"'),
     CHAT.includes("const triggers = [...element.querySelectorAll(`input[name=\"trigger-${id}\"]:checked`)].filter(shown);"),
     CHAT.includes('effects: `${willing}${balanced}${triggers.filter(askable).length ? triggerRows : ""}${targetedTriggers.map(effect => rowOf(effect)).join("")}${')], [true, true, true]);
  // A Defend option's price as it will be paid (the user's, 2026-12-05: Guard Down, the attack's Energy Charges...), and as written.
  const CHM = await import(modUrl("chat.mjs"));
  const defender = Object.assign(Object.create(parent), { system: Object.assign(Object.create(model), { tierOfPower: 2, baseTierOfPower: 2,
    effects: { slots: {} } }), getFlag: () => undefined, items: Object.assign([], { contents: [] }) });
  check("the Guard's price: 8(bT), +1(bT) an Energy Charge on the attack (at most 4) - written as listed, its real value apart",
    [CHM.defendPrice(defender, { energyCharges: 0 }, "guard"), CHM.defendPrice(defender, { energyCharges: 3 }, "guard"),
     CHM.defendPrice(defender, { energyCharges: 7 }, "guard").ki, CHM.defendPrice(defender, { energyCharges: 3 }, "parry")],
    [{ ki: 16, written: "8(bT)" }, { ki: 22, written: "8(bT)" }, 24, { ki: 0, written: "0" }].map((want, at) => (typeof want === "object")
      ? { ...want, tip: [CHM.defendPrice(defender, { energyCharges: 0 }, "guard"), CHM.defendPrice(defender, { energyCharges: 3 }, "guard"), null,
        CHM.defendPrice(defender, { energyCharges: 3 }, "parry")][at].tip } : want));
  const guardTip = CHM.defendPrice(defender, { energyCharges: 3 }, "guard").tip;
  check("its workings on the Ki Point Cost's hover: what the rule lists, the attack's Energy Charges - adding to what is paid",
    [guardTip.includes("Guard"), guardTip.includes("8(bT)"), guardTip.includes("Energy Charges on the attack (3)"), guardTip.includes("+3(bT)"),
     guardTip.includes("22")], [true, true, true, true, true]);
  check("priced again with the Effects ticked; Karmic Desperation alone, a box; the cost box as the attack window's \"x(T) [y]\"",
    [CHAT.includes("const price = defendPrice(actor, attack, input.value, ticked);"),
     CHAT.includes('const karmic = karmicOptions.filter(effect => effect.key === "karmic-desperation").map(effect => `'),
     CHAT.includes("if (cost) cost.textContent = `[${spend}]${divine ? \" DKP\" : \"\"}`;"),
     CSS.includes(".dbu-dw .dbu-dw-x { display: inline-block; min-width: 6ch; text-align: right; }")], [true, true, true, true]);
  // Only the Counters the character can use (the user's, 2026-12-05: offered with no access, as the attack window's were).
  const defendOnly = Object.assign(Object.create(parent), { items: Object.assign([{ id: "d1", name: "Defend", type: "maneuver",
    system: { maneuverId: "defend", type: "counter" } }], { contents: [] }), system: Object.assign(Object.create(model), { effects: { slots: {} } }) });
  const offeredHere = CHM.counterManeuvers(defendOnly).map(maneuver => maneuver.id);
  check("only the Counters held - Defend's alone, none of the catalogue's other Counters", [offeredHere.includes("defend"),
    offeredHere.length, CHM.counterManeuvers().length > 3], [true, 1, true]);
  check("not what answers something else: the Blockade but on a Movement, the Sudden Stop but while moved, never the Exploit nor Duel Escape",
    CHAT.includes("const answersHere = maneuver => !maneuver.exploit && !maneuver.duelEscape && !maneuver.divineMuscle && (maneuver.id !== \"tides-of-time\") && (!maneuver.blockade || canBlock)"),
    true);
  check("Effects: none set Automatic; using a Counter's (shown once one is picked, its `requires` with the one it names) and being targeted's",
    [CHAT.includes("const askable = effect => !automatic.has(effect.blockId);"),
     CHAT.includes('const counterTriggers = answersAttack ? triggersFor(actor, ["counter-maneuver"]).filter(askable) : [];'),
     CHAT.includes('const targetedTriggers = (answersAttack && !answersDenied(attack, actor)) ? triggersFor(actor, ["targeted-by-attack"]).filter(askable) : [];'),
     CHAT.includes("row.hidden = !usingCounter || Boolean(requires && !evaluateCondition(requires, { data: actor.system, context: counterContext, errors: [] }));")],
    [true, true, true, true]);
  check("answered there, nothing asked once played: being targeted's ticked fired then; a Counter's - what frees it as paid, the rest held "
    + "for its duration; the attack's own asks nothing of a target's Triggered",
    [CHAT.includes('windowMoments: entry.isTarget ? ["counter-maneuver", "targeted-by-attack"] : [],'),
     CHAT.includes('await fireMoment(choice.actor, "targeted-by-attack", { attackerUuid: attack?.attackerUuid ?? "" }, { blocks: targeted });'),
     CHAT.includes("if (context?.answeredInWindow) return;"), CHAT.includes('const inWindow = offersAnswered.moments.has("counter-maneuver");'),
     CHAT.includes('await answerFor(other, "targeted-by-attack", { attackerUuid: actor.uuid, answeredInWindow: true });')],
    [true, true, true, true, true]);
  check("Willing failure's and Balanced Defender's rows in line with the other Effects", CSS.includes(
    ".application.dbu-dialog .dbu-dw .dbu-dw-effects .dbu-respond-aside { margin-left: 0; border-left: 0; }"), true);
  check("its Ki Point Cost and the pools as the answer leaves them; Declare Defense and Cancel side by side",
    [CHAT.includes('<span class="dbu-dw-x" data-dw-written></span>'),
     CSS.includes(".dbu-dw .dbu-dw-buttons { display: flex; gap: 8px; flex: none; }")], [true, true]);
  // Its build read nothing before it was declared (a `const` read early throws, and every character came out "could not be read").
  const buildStart = CHAT.indexOf("  const build = actor => {");
  const buildText = CHAT.slice(buildStart, CHAT.indexOf("  const entries = characters.map(actor => {", buildStart)).replace(/\/\/[^\n]*/g, "");
  const early = [...buildText.matchAll(/^ {4}const (\w+) = /gm)].map(([, name]) => name).filter(name => {
    const declared = buildText.search(new RegExp(`^ {4}const ${name} = `, "m"));
    return new RegExp(`\\b${name}\\b`).test(buildText.slice(0, declared));
  });
  check("Declare Defense's build reads nothing before declaring it", [buildStart > 0, early], [true, []]);
  check("a row hidden is unticked (the roll's box and the price read every box ticked); the Defend not picked with no Counter Action "
    + "but where Karmic Desperation can pay it",
    [CHAT.includes('if (row.hidden) for (const input of row.querySelectorAll("input:checked")) input.checked = false;'),
     CHAT.includes('option.disabled = (counters < 1) && !(("defend" in option.dataset) && desperationOpen) && !counterSpared(actor);')], [true, true]);
}

// The Apply effects window (the user's design, 2026-12-05): Declare Defense's shape once a hit lands; Re-do effects in place of the card's Reroll.
{
  const CHAT = read("module", "chat.mjs");
  const CHM = await import(modUrl("chat.mjs"));
  globalThis.fromUuidSync ??= () => null;
  const hit = (defense, extra = {}) => ({ targets: [{ uuid: "A" }, { uuid: "B" }], attackerUuid: "", result: { targets: [{ uuid: "A", hit: true,
    defense, against: 24, damageCategory: "standard", ...extra }, { uuid: "B", hit: true, defense: "dodge", damageCategory: "standard" }] } });
  const defender = { uuid: "A", system: { soakValue: 14, damageReduction: 4, tierOfPower: 2, baseTierOfPower: 2, effects: { slots: {} } },
    getFlag: () => undefined, items: [] };
  const wound = (attack, options) => /data-tooltip="[^"]*">(\d+)<\/span>$/.exec(CHM.hitDamagePreview(defender, attack, attack.result.targets[0], options).line)?.[1];
  check("None picked: \"Wound Roll - x\", x the Soak and Damage Reduction applied - Guard's halving said; Divine Muscle's Soak with Direct Hit's half again",
    [wound(hit("dodge")), CHM.hitDamagePreview(defender, hit("guard"), hit("guard").result.targets[0]).line.includes("&divide; 2"),
     wound(hit("dodge"), { muscle: 4, directHit: true }), wound(hit("dodge", { damageCategory: "direct" }))],
    ["18", true, "31", "11"]);
  const workings = CHM.hitDamagePreview(defender, hit("dodge", { damageCategory: "direct" }), hit("dodge", { damageCategory: "direct" }).result.targets[0]).line;
  check("its hover: each part and what lowers it - the Damage Category", [workings.includes("Soak Value"), workings.includes("Direct Category"),
    workings.includes("Damage Reduction"), workings.includes("taken off their Wound Roll")], [true, true, true, true]);
  check("one Counter Maneuver for the Maneuver it answers: what it was answered with, named - the Intervene, Tides of Time among them",
    [CHM.counterAnsweredWith({ ...hit("dodge"), defences: [{ uuid: "A", defence: "guard" }] }, "A"), CHM.counterAnsweredWith(hit("dodge"), "A"),
     CHM.counterAnsweredWith({ ...hit("dodge"), interventions: [{ uuid: "C", allyUuid: "B" }] }, "C"),
     CHM.counterAnsweredWith(hit("dodge", { tides: "done" }), "A"), CHM.counterAnsweredWith(hit("dodge", { block: { total: 3 } }), "A")],
    ["Guard", "", "Intervene", "Tides of Time", "Block"]);
  const offers = attack => CHM.redoOffers({}, attack, defender).map(offer => `${offer.key}${offer.blocked ? " (blocked)" : ""}`);
  check("Re-do effects' Defend again: what the card's buttons were - Disarming Demeanor's Bluff, then its Dodge or Defend; Law-Defying Battle; "
    + "Alternative Warrior Race's Strike or Dodge; only while hit",
    [offers(hit("dodge", { disarming: "offered", notHit: "offered" })), offers(hit("dodge", { disarming: "redefend" })),
     offers(hit("dodge", { altWarrior: "offered" })), offers(hit("dodge", { notHit: "offered", hit: false }))],
    [["disarming", "notHit"], ["disarming-dodge", "disarming-defend"], ["altWarrior-strike", "altWarrior-dodge"], []]);
  check("the card: no Reroll of the one hit, nor its re-defences' buttons; the Wound Roll waits on everyone hit applying effects, and the attacker's reroll",
    [CHAT.includes("const applying = hitAnswersAwaited(message, attack);"), CHAT.includes("waiting on ${[applying.length ? `${applying.map(actor => actor.name).join(\", \")} applying effects`"),
     !CHAT.includes("function disarmingButtons("), !CHAT.includes("function tidesButtons("), !CHAT.includes("function cunningDodgeButtons("),
     !CHAT.includes("function pendingRerolls(")], [true, true, true, true, true, true]);
  check("Re-do effects: in gold beside the Effects' title; the Counter back to None, the Effects unticked; done there and then, nothing kept",
    [CHAT.includes('<button type="button" class="dbu-hw-redo" data-hw-redo'), CHAT.includes("if (on) for (const box of element.querySelectorAll('input[name=\"hit-trigger\"]:checked')) box.checked = false;"),
     CHAT.includes("if (redo) return runRedo(message, redo);"), CHAT.includes('return (effect.trait || !String(effect.key ?? "").startsWith("karmic-")') ||
     CHAT.includes('|| ["karmic-boost", "karmic-chance"].includes(effect.key));')], [true, true, true, true]);
  check("Divine Muscle answers being hit, not a declared attack; Tides of Time and Instant Transmission: Saviour Counters of Apply effects",
    [CHAT.includes("!maneuver.divineMuscle && (maneuver.id !== \"tides-of-time\") && (!maneuver.blockade || canBlock)"), CHAT.includes('if ((choice.man === "tides") && entry.tides) {'),
     CHAT.includes("if (clash.winEffects.saviour) return settleSaviour(message, clash, challenger);"),
     CHAT.includes("if (own.saviour?.pending || (own.disarming === \"clash\")) return true;")], [true, true, true, true]);
  // Nothing read before it is declared (Declare Defense's build did - every character "could not be read"), in each of its functions.
  const body = name => (name === "hitEntriesEach") ? body("hitEntries").slice(body("hitEntries").indexOf("owned.values()].map(")) : bodyOf(name);
  const bodyOf = name => { const at = CHAT.search(new RegExp(`^(export )?(async )?function ${name}\\(`, "m")); return CHAT.slice(at, CHAT.indexOf("\n}\n", at)); };
  // Only the function's own statements (a closure reading a later name runs later); a property (`entry.counters`) is not the name.
  const readEarly = (text, indent) => [...text.matchAll(new RegExp(`^ {${indent}}const (\\w+) = `, "gm"))].map(([, name]) => name).filter(name => {
    const declared = text.search(new RegExp(`^ {${indent}}const ${name} = `, "m"));
    const before = text.slice(0, declared).split("\n").filter(line => new RegExp(`^ {${indent}}\\S`).test(line)).join("\n")
      .replace(/\/\/[^\n]*/g, "");
    return new RegExp(`(?<![.\\w$])${name}\\b`).test(before);
  });
  check("Apply effects reads nothing before declaring it", [["hitWindowHtml", 2], ["hitActorWindow", 2], ["hitCounters", 2], ["redoOffers", 2], ["hitAwaits", 2],
    ["hitDamagePreview", 2], ["hitEntriesEach", 4], ["counterAnsweredWith", 2]].map(([name, indent]) => [name, body(name).length > 200, readEarly(body(name), indent)]),
    [["hitWindowHtml", true, []], ["hitActorWindow", true, []], ["hitCounters", true, []], ["redoOffers", true, []], ["hitAwaits", true, []],
     ["hitDamagePreview", true, []], ["hitEntriesEach", true, []], ["counterAnsweredWith", true, []]]);
  // Run, not read: a Saiyan of the sheet's own model hit through a Dodge, a Guard, a Power Flare - the window built whole, and who the Wound
  // Roll waits on (its Karma's Boost and Chance are something to choose).
  globalThis.canvas ??= { tokens: { placeables: [] }, scene: null };
  const mkActor = uuid => { const actor = new ActorStub({}, { strict: false }); Object.assign(actor, { type: "character", name: uuid, uuid, id: uuid,
    isOwner: true, items: [], getFlag: () => undefined }); actor.items.contents = actor.items;
    const data = new DBUCharacterData({ powerLevel: 12, race: "saiyan" }, { strict: false, parent: actor });
    actor.system = data; data.prepareBaseData?.(); data.prepareDerivedData(); return actor; };
  const cast = { HA: mkActor("HA"), HB: mkActor("HB") };
  const uuidLookup = globalThis.fromUuidSync;
  globalThis.fromUuidSync = uuid => cast[uuid] ?? uuidLookup?.(uuid) ?? null;
  const built = (defense, extra = {}) => {
    const attack = { attackerUuid: "X", attackerName: "X", maneuverName: "Kamehameha", targets: [{ uuid: "HA", name: "HA" }, { uuid: "HB", name: "HB" }],
      defences: (defense === "dodge") ? [] : [{ uuid: "HA", defence: defense }], ...extra.attack,
      result: { strike: { total: 24 }, targets: [{ uuid: "HA", hit: true, defense, against: 24, damageCategory: "standard",
        ...((defense === "dodge") ? { answer: { total: 21, natural: 6, lines: [] } } : {}), ...extra.own }, { uuid: "HB", hit: false, defense: "dodge" }] } };
    const message = { id: "m", getFlag: (scope, key) => (key === "attack") ? attack : undefined };
    const entry = CHM.hitEntries(message, attack)[0];
    const html = CHM.hitWindowHtml(message, attack, entry);
    return [entry.used, entry.usable, entry.redo?.rerolls?.options.map(option => option.key) ?? null, html.includes("None (take the hit)"),
      html.includes('class="dbu-hw-redo"'), html.includes('name="hit-wager"'), CHM.hitAnswersAwaited(message, attack).map(actor => actor.uuid)];
  };
  check("built for a hit Saiyan: through a Dodge its Karmic Boost and Chance to re-do, and the Wound waits; through a Guard nothing - none waited "
    + "on; through Power Flare its Ki Wager, waited on till kept; kept, nobody",
    [built("dodge"), built("guard"), built("powerFlare"), built("dodge", { attack: { hitPending: [{ uuid: "HA", id: "1", answer: {} }] } })],
    [["", true, ["karmic-boost", "karmic-chance"], true, true, false, ["HA"]], ["Guard", false, null, true, false, false, []],
     ["Power Flare", true, null, true, false, true, ["HA"]], ["", true, ["karmic-boost", "karmic-chance"], true, true, false, []]]);
  // What being hit lets them spend (the user's, 2026-12-12): in Apply effects' Effects, not a window each as the hit is settled - Tough Warrior's
  // Ki (Superior Durability's step at its most), Artificial Warrior's Adaptation Points, Greed of the Hera's Greed; spent, on their line.
  {
    const ha = cast.HA;
    const slots = ha.system.effects.slots;
    Object.assign(slots, { "reduction.byKi": true, "reduction.byKiCategory": true, "greed.reduction": true, "adaptationSpend.hit": true });
    ha.system.resources = { ...(ha.system.resources ?? {}), greed: { stacks: 2 }, adaptation: { stacks: 3 } };
    const attack = { attackerUuid: "X", attackerName: "X", maneuverName: "Kamehameha", damageCategory: "standard", targets: [{ uuid: "HA", name: "HA" }],
      defences: [{ uuid: "HA", defence: "guard" }],
      result: { strike: { total: 24 }, targets: [{ uuid: "HA", hit: true, defense: "guard", against: 24, damageCategory: "standard", categoryShift: 0 }] } };
    let written = null;
    const message = { id: "spend", isAuthor: true, getFlag: (scope, key) => (key === "attack") ? attack : undefined,
      setFlag: async (scope, key, value) => { written = value; } };
    const entry = CHM.hitEntries(message, attack)[0];
    const html = CHM.hitWindowHtml(message, attack, entry);
    const full = 4 * Math.max(1, Number(ha.system.baseTierOfPower) || 1);
    check("hit through a Guard - nothing else to answer - Tough Warrior, Artificial Warrior and Greed of the Hera in its Effects: Apply effects is usable",
      [entry.spends.map(row => row.key), entry.usable, html.includes('name="hit-spend-tough"'), html.includes('name="hit-spend-adapt" min="0" max="3"'),
       html.includes('name="hit-spend-greed" min="0" max="2"'), html.includes(`data-hw-follow="tough" data-hw-at="${full}" hidden`),
       html.includes(CHM.hitSpends(ha, attack, attack.result.targets[0])[0].tip.slice(0, 40).replace(/"/g, "&quot;")),
       // Its chip beside it - what pays its Ki, as its amount window had - read into the answer and handed to payEffectKi.
       html.includes('data-ki-chip="hit-spend-tough-pool"'), read("module", "chat.mjs").includes('pool: spends.toughPool || "ki",')],
      [["tough", "adapt", "greed"], true, true, true, true, true, true, true, true]);
    // And the rest of what being hit lets them spend: Full Power of the Super Saiyan's Battle Born, Power of Evil's Evil Points, the Natural
    // Armor's Soak through a Guard - each in beingHitParts once spent, so the box and the Damage count it.
    Object.assign(slots, { "battleBorn.reduction": true, "evilPoints.onReduction": true, "exoskeleton.soak": true });
    const armorBefore = ha.system.naturalArmor;
    ha.system.naturalArmor = { ...(armorBefore ?? {}), apparelBonus: 5 };
    ha.system.resources = { ...ha.system.resources, battlebornwound: { stacks: 4 }, evilpoints: { stacks: 7 } };
    const more = CHM.hitSpends(ha, attack, attack.result.targets[0]).map(row => row.key);
    const lostDuel = CHM.hitSpends(ha, { ...attack, fromDuel: true }, attack.result.targets[0]).map(row => row.key);
    // Paid with what counts as Battle Born too, picked beside its box (the owner's, 2026-12-21); one kind held, no pick.
    const bornRow = () => CHM.hitSpends(ha, attack, attack.result.targets[0]).find(row => row.key === "battleBorn");
    const alone = bornRow();
    ha.system.resources.power = { stacks: 2 };
    ha.system.stacksAlso = { battlebornwound: ["power"] };
    const both = bornRow();
    delete ha.system.stacksAlso;
    delete ha.system.resources.power;
    check("Full Power of the Super Saiyan (3): Power counted with True Power, and offered as what is lost; alone, no pick",
      [alone.pays, both.value * 2 === alone.value * 3, both.pays.map(pay => pay.value)], [undefined, true, ["battlebornwound", "power"]]);
    const parts = CHM.beingHitParts(ha, null, attack, { uuid: "HA", battleBornReduction: 4, evilReduction: 5, exoSoak: 5 });
    // "When you are targeted" is Declare Defense's (the owner's, 2027-01-02): in Apply effects for a Duel's losers alone.
    check("Power of Evil (3) not in Apply effects, but for a Duel's loser; taken as they were targeted, in the one list - theirs alone, no Soak of it",
      [more.includes("evil"), lostDuel.includes("evil"), ...[ha, { ...ha, uuid: "ZZ", system: ha.system, getFlag: () => undefined }].map(who => { const it = CHM.beingHitParts(who, null, { ...attack,
        balanced: [{ uuid: "HA", value: 7, source: "Power of Evil", written: "", only: "Damage Reduction", lowers: 1 }, { uuid: "HA", value: 2 }] }, { uuid: who.uuid });
        return [it.reduction.filter(part => /Evil|Balanced/.test(part.label)).map(part => part.value), it.soak.filter(part => /Evil|Balanced/.test(part.label)).map(part => part.value)]; })],
      [false, true, [[7], [2]], [[], []]]);
    check("Battle Born and Evil Points on the Damage Reduction, the Natural Armor's Soak through a Guard - in Apply effects; spent, in the one list",
      [["battleBorn", "exoskeleton"].every(key => more.includes(key)),
       parts.reduction.map(part => [part.label, part.value]).filter(([label]) => ["Full Power of the Super Saiyan", "Power of Evil"].includes(label)),
       parts.soak.map(part => [part.label, part.value]).filter(([label]) => label.startsWith("Natural Armor"))],
      [true, [["Full Power of the Super Saiyan", 4], ["Power of Evil", 5]], [["Natural Armor (Direct Hit / Guard)", 5]]]);
    ha.system.naturalArmor = armorBefore;
    for (const key of ["battleBorn.reduction", "evilPoints.onReduction", "exoskeleton.soak"]) delete slots[key];
    // Blessed by Fate (Extremely Lucky (4)) - "if you are hit" - in Apply effects, before the Wound; ticked, the Wound rolled twice, nothing asked.
    slots["fate.lowerWound"] = true;
    ha.system.resources = { ...ha.system.resources, chance: { stacks: 1 } };
    const fateCast = globalThis.fromUuidSync;
    const opponent = mkActor("FX");
    globalThis.fromUuidSync = uuid => (uuid === "X") ? opponent : fateCast(uuid);
    const fateRows = CHM.hitSpends(ha, attack, attack.result.targets[0]).map(row => row.key);
    globalThis.fromUuidSync = fateCast;
    delete slots["fate.lowerWound"];
    const CHF = read("module", "chat.mjs");
    check("the window's Damage preview counts each as it is ticked or typed - Battle Born's and Evil Points' DR, the Natural Armor's Soak too",
      [CHF.includes('battleBornReduction: ticked("battleBorn") ? (entry.spends.find(row => row.key === "battleBorn")?.value ?? 0) : own.battleBornReduction,'),
       CHF.includes('evilReduction: add(own.evilReduction, spent("evil")),'),
       CHF.includes('exoSoak: ticked("exoskeleton") ? (entry.spends.find(row => row.key === "exoskeleton")?.value ?? 0) : own.exoSoak,')], [true, true, true]);
    check("Blessed by Fate in Apply effects for a hit by an Opponent; spent there, the Wound rolled twice with nothing asked",
      [fateRows.includes("fated"), CHF.includes("if (!own.blessedByFate) return 0;"),
       /async function fatedWound[\s\S]*?\n}\n/.exec(CHF)?.[0]?.includes("DialogV2"), CHF.includes("values.blessedByFate = true;")],
      [true, true, false, true]);
    check("the Wound Roll waits on them for it - nothing else theirs to choose through a Guard - and no longer once it is kept",
      [CHM.hitAnswersAwaited(message, attack).map(actor => actor.uuid),
       CHM.hitAnswersAwaited(message, { ...attack, hitPending: [{ uuid: "HA", id: "1", answer: {} }] }).map(actor => actor.uuid)], [["HA"], []]);
    // Spent: written on their line - the Damage Reduction, the Category one down for Superior Durability, marked answered and not offered again.
    const games = globalThis.game.messages;
    globalThis.game.messages = { get: id => (id === message.id) ? message : games?.get?.(id) };
    await CHM.requestEdit(message, { type: "hitSpend", uuid: "HA", values: { toughReduction: full, toughStep: 1, greedReduction: 6 } });
    globalThis.game.messages = games;
    const line = written?.result?.targets?.[0] ?? {};
    check("spent: on their line - Tough Warrior's Damage Reduction, Superior Durability's step taking the Category down, Greed's - answered once",
      [line.toughReduction, line.greedReduction, line.categoryShift, line.damageCategory, line.spendsAnswered,
       CHM.hitSpends(ha, written, line).length],
      [full, 6, -1, M.resolveDamageCategory("standard", -1), true, 0]);
    const CH = read("module", "chat.mjs");
    const body = name => { const at = CH.search(new RegExp(`^async function ${name}\\(`, "m")); return CH.slice(at, CH.indexOf("\n}\n", at)); };
    check("nothing asked as the hit is settled - none of the four opens a window there; paid as the Wound is confirmed, before it is rolled",
      [["toughReductionFor", "greedReductionFor", "adaptationReductionFor", "refinedDefenderFor"].map(name => /askPlayer(Amount|Choice)/.test(body(name))),
       CH.includes("if (entry.own && !cover && Object.values(choice.spends ?? {}).some(Boolean)) await applyHitSpends(message, actor, entry.own, choice.spends);")],
      [[false, false, false, false], true]);
    for (const key of ["reduction.byKi", "reduction.byKiCategory", "greed.reduction", "adaptationSpend.hit"]) delete slots[key];
  }
  // What answers the Damage itself is chosen in Deal Damage's "Before the Damage" (the user's, 2026-12-12) - nothing asked as the Wound is
  // rolled: Incorporeal (none), Undying Determination (halved); Automatic ones still by themselves. Goblin (3) is "if you are hit": a row of
  // Apply effects (the user's, 2026-12-12), and taken no Damage at all - their Life to its least as it is dealt, not as Damage.
  {
    const ha = cast.HA;
    const attack = { attackerUuid: "X", maneuverName: "Kamehameha", profile: "", targets: [{ uuid: "HA" }], result: { targets: [{ uuid: "HA", hit: true }] } };
    const maxLife = Number(ha.system.life?.max) || 0;
    ha.system.states = { ...(ha.system.states ?? {}), incorporeal: 1 };
    // Incorporeal's is Automatic by default (a State's): by itself, none. Set to Triggered, offered instead.
    const automaticGhost = await CHM.damageAnswers(ha, attack, { total: Math.floor(maxLife / 4) - 1 }, 5, null);
    const flagOf = ha.getFlag;
    ha.getFlag = (scope, key) => (key === "triggered") ? ["state:incorporeal#no-damage"] : flagOf?.(scope, key);
    const ghost = await CHM.damageAnswers(ha, attack, { total: Math.floor(maxLife / 4) - 1 }, 5, null);
    ha.system.states.incorporeal = 0;
    ha.system.effects.slots["goblin.drop"] = true;
    const threshold = ha.system.threshold;
    ha.system.threshold = { ...(threshold ?? {}), key: "injured" };
    const goblin = await CHM.damageAnswers(ha, attack, { total: 30 }, 5, null);
    const kept = await CHM.damageAnswers(ha, attack, { total: 30 }, 5, { goblinDropped: true });
    const goblinRow = CHM.hitSpends(ha, attack, { uuid: "HA", hit: true }).find(row => row.key === "goblin");
    ha.system.threshold = { ...(threshold ?? {}), key: "bruised" };
    const goblinHealthy = CHM.hitSpends(ha, attack, { uuid: "HA", hit: true }).some(row => row.key === "goblin");
    ha.system.threshold = threshold;
    delete ha.system.effects.slots["goblin.drop"];
    ha.system.states.incorporeal = 1;
    const offered = CHM.dealDamageChoices(ha, { uuid: "HA", hit: true, damage: 5, ...ghost }, attack);
    ha.system.states.incorporeal = 0;
    ha.getFlag = flagOf;
    check("as the Wound is rolled nothing asked: Incorporeal offered on the line, the Damage left as it is; Goblin taken in Apply effects, no Damage",
      [[automaticGhost.damage, automaticGhost.incorporealNone], [ghost.damage, ghost.incorporealOffer, ghost.incorporealNone],
       [goblin.damage, goblin.goblinDropped], [kept.damage, kept.goblinDropped]],
      [[0, true], [5, true, undefined], [5, undefined], [0, true]]);
    check("Goblin: a choice row of Apply effects below Injured, its line on hover; not above it",
      [goblinRow?.kind, String(goblinRow?.tip ?? "").includes("instead of receiving Damage"), goblinHealthy], ["choice", true, false]);
    check("Deal Damage offers Incorporeal in Before the Damage - its window opened for it; Goblin no longer there",
      [offered.incorporeal, offered.goblin, offered.any], [true, undefined, true]);
    const CH = read("module", "chat.mjs");
    const body = name => { const at = CH.search(new RegExp(`^(export )?(async )?function ${name}\\(`, "m")); return CH.slice(at, CH.indexOf("\n}\n", at)); };
    check("no window as the Wound is rolled for them; ticked in Deal Damage, none / halved / their Life to its least, kept on the line for its notes",
      [/askPlayer(Choice|Amount)/.test(body("damageAnswers") + body("incorporealOpen")),
       CH.includes("if (element.querySelector('input[name=\"before\"]:checked, input[name=\"incorporeal\"]:checked')) return { damage: 0, cancelled: true };"),
       CH.includes("if (overkill) damage = leavesAtOne(choices.overkill.find(entry => entry.blockId === overkill.value)) ? atOne : Math.floor(damage / 2);"),
       !CH.includes('name="goblin"'),
       (CH.match(/await claimDealt\(message, target\.uuid, \{ \.\.\.lineMarks, dealing: true \}, attack\.stepped\)/g) ?? []).length],
      [false, true, true, true, 1]);
    check("Goblin dealt: their Life to its least as a reduction, not Damage (no Damage answers, nor halved); its Deal Damage button kept at 0 Damage",
      [CH.includes("  if (own.goblinDropped) {\n    const least = Number(target.system.life?.min) || 0;"),
       CH.includes('await requestActorUpdate(target, { "system.life.value": least });'),
       CH.includes("if (((Number(own.damage) || 0) > 0) || own.goblinDropped) return `Deal Damage - ${name}`;"),
       CH.includes("const goblin = previous?.goblinDropped ? { damage: 0, dropped: true } : { damage: dealt, dropped: false };"),
       /function goblinOpen\(/.test(CH)],
      [true, true, true, true, false]);
  }
  // The user's, 2026-12-10: no Re-do after a Willing failure; Guard's step down the Category was only not said.
  check("no Re-do after a Willing failure - nothing to re-do, nobody waited on for it",
    [built("dodge", { own: { answer: { total: 0, natural: 6, outcome: "willing", lines: [] } } })], [["", false, null, true, false, false, []]]);
  const guarded = { damageCategory: "direct", targets: [{ uuid: "A" }], attackerUuid: "", result: { targets: [] } };
  const guardLine = CHM.hitDamagePreview(defender, guarded, { uuid: "A", hit: true, defense: "guard", damageCategory: "standard" });
  check("Guard's step down the Damage Category said: Direct to Standard, on the box and on its hover",
    [guardLine.what.includes("Direct &rarr;"), guardLine.what.includes("(Guard)"), guardLine.line.includes("Guard: the Damage Category Direct to Standard")],
    [true, true, true]);
  // The owner's, 2026-12-10: the card names the Damage Category - its own, and where a hit's defence moved it for them.
  const cardAttack = { damageCategory: "standard", damageCategoryShift: 1 };
  check("the card's head: the Category the attack comes to (a Standard Profile one step up: Direct), its Profile's on hover; a Guard's step "
    + "on that one's line, none where it is the attack's own or they were not hit",
    [CHM.attackCategoryLabel(cardAttack).includes(">Direct<"), CHM.attackCategoryLabel(cardAttack).includes("Its Profile&#x27;s: Standard")
      || CHM.attackCategoryLabel(cardAttack).includes("Its Profile's: Standard"),
     CHM.targetCategoryNote(cardAttack, { hit: true, defense: "guard", damageCategory: "standard" }).includes("Guard: Direct \u2192 Standard"),
     CHM.targetCategoryNote(cardAttack, { hit: true, defense: "dodge", damageCategory: "direct" }),
     CHM.targetCategoryNote(cardAttack, { hit: false, defense: "guard", damageCategory: "standard" })],
    [true, true, true, "", ""]);
  // Only what the character has (the user's, 2026-12-10: "Draining aparezca solo si la tenes"): every Core Rule Maneuver is an Item of
  // every character, a Special one (Draining Attack, Dance, Darkness Mixer, Float Mirror) or a God one listed only once something opens it.
  const UMW = await import(modUrl("use-maneuver.mjs"));
  const coreItems = UMW.coreManeuverItems({});
  const holder = flags => { const actor = new ActorStub({}, { strict: false });
    const items = coreItems.map((item, at) => ({ ...item, id: `c${at}`, uuid: `Item.c${at}`, parent: actor, flags: item.flags ?? {}, getFlag: () => undefined,
      system: { ...item.system } }));
    Object.assign(actor, { type: "character", name: "Saiyan", uuid: "Actor.core", id: "core", isOwner: true, items, getFlag: (scope, key) => flags[key] });
    items.contents = items; items.get = id => items.find(each => each.id === id);
    const sheet = new DBUCharacterData({ powerLevel: 12, race: "saiyan" }, { strict: false, parent: actor });
    actor.system = sheet; sheet.prepareBaseData?.(); sheet.prepareDerivedData(); return actor; };
  const modifiersOf = actor => UMW.modifiersFor(actor, UMW.definitionOf(actor.items.find(each => each.name === "Basic Attack"))).map(entry => entry.modifier.name);
  check("the attack window's Modifier Maneuvers: only those held and open - Draining Attack once something grants it (Uncanny Monster's)",
    [modifiersOf(holder({})), modifiersOf(holder({ debugManeuvers: ["draining-attack"] }))],
    [["Called Shot", "Triggered"], ["Called Shot", "Draining Attack", "Triggered"]]);
  check("the Counters a character of core Maneuvers alone can use: no God Maneuver, no Float Mirror, no Tides of Time",
    CHM.counterManeuvers(holder({})).map(maneuver => maneuver.name),
    ["Blockade", "Defend", "Duel", "Duel Escape", "Energy Cancel", "Exploit", "Intervene", "Sudden Stop"]);
  // The Damage window (the user's, 2026-12-10): Divine Healing a section of its own, only where it is theirs; Divine Judgement stays on the
  // card with the other Out-of-Sequence Maneuvers.
  check("Divine Healing: its own section of the Damage window where it is open (God Ki, its Domain, a use, 2 Counter Actions), closed with no "
    + "Damage; used once the Damage from an Opponent is taken, its Counter Actions paid; no longer offered on the card - Divine Judgement still is",
    [CHAT.includes('const healingSection = healingManeuver ? `<div class="dbu-divine-healing" data-healing>${rollSection("God Maneuver",'),
     CHAT.includes('healingBox.querySelectorAll("input").forEach(input => { input.disabled = !damage; if (!damage) input.checked = false; });'),
     CHAT.includes("if (divineHealing && divineHealingOpen(target)) await takeOutOfSequence(message, target, divineHealingOffer(target));"),
     CHAT.includes("reason: \"Hit and Damage taken\", counterCost: Number(healing?.actionCost) || 2 };"),
     CHAT.includes('maneuverId: "divine-healing",\n      maneuverName: healing.name, reason: "Hit and Damage taken" } });'),
     CHAT.includes('requestEdit(message, { type: "offer", offer: { actorUuid: target.uuid, actorName: target.name, maneuverId: "basic-attack",')],
    [true, true, true, true, false, true]);
  // The attacker's Wound Roll window (the user's design, 2026-12-10), run on a Saiyan of the sheet's model: what Strike again offers, and the
  // window prepareRoll draws for it.
  const striker = mkActor("ST");
  cast.ST = striker;
  striker.system.effects = { ...(striker.system.effects ?? {}), slots: { ...(striker.system.effects?.slots ?? {}), "strike.focusedReroll": true } };
  const aoeMiss = { attackerUuid: "ST", attackerName: "ST", maneuverName: "Kamehameha", shardHoming: true, targets: [{ uuid: "HA", name: "HA" }, { uuid: "HB", name: "HB" }],
    result: { strike: { total: 24, natural: 6, outcome: "", lines: [] }, targets: [
      { uuid: "HA", hit: true, defense: "dodge", against: 24, damageCategory: "standard", answer: { total: 21, natural: 5, lines: [] } },
      { uuid: "HB", hit: false, defense: "dodge", against: 24, answer: { total: 27, natural: 9, lines: [] } }] } };
  const aoeMessage = { id: "aoe", getFlag: (scope, key) => (key === "attack") ? aoeMiss : undefined };
  const againKeys = CHM.strikeAgainOffers(aoeMessage, aoeMiss, striker).map(offer => offer.key);
  check("Strike again for a Strike one dodged: its Reroll (Karmic Boost and Chance), Homing and Focused Strike at the one it missed - none at the one hit",
    [againKeys.includes("reroll:karmic-boost"), againKeys.includes("reroll:karmic-chance"), againKeys.includes("homing:HB"), againKeys.includes("focused:HB"),
     againKeys.some(key => key.endsWith(":HA"))], [true, true, true, true, false]);
  check("nothing to Strike again where it hit all and holds nothing for it", CHM.strikeAgainOffers({ id: "one", getFlag: () => undefined },
    { ...aoeMiss, shardHoming: false, result: { ...aoeMiss.result, targets: [aoeMiss.result.targets[0]] } }, mkActor("SZ")), []);
  opened = [];
  await CHM.prepareRoll(striker, [], "Wound Roll - ST", "", { slot: "wound", combatRoll: true, attackingManeuver: true, confirmLabel: "Roll Wound",
    formula: { what: "Wound Roll", base: "1d10", dice: [], parts: [{ label: "Wound", value: 18 }] },
    woundLayout: { left: '<div class="dbu-ww-hits">HIT</div>', pools: '<span class="dbu-attack-pool ki">KI</span>' } });
  const drawn = opened.at(-1) ?? {};
  check("its window: Declare Defense's fixed shape, the caller's left column, the Wound in its box with the pools, Effects, Roll Wound and Cancel",
    [drawn.classes?.includes("dbu-wound-window"), JSON.stringify(drawn.position), String(drawn.content).includes('<div class="dbu-aw-left"><div class="dbu-ww-hits">HIT</div></div>'),
     String(drawn.content).includes("data-roll-formula"), String(drawn.content).includes('<span class="dbu-attack-pool ki">KI</span>'),
     String(drawn.content).includes(">Roll Wound</button>"), String(drawn.content).includes(">Cancel</button>")],
    [true, '{"width":700,"height":540}', true, true, true, true, true]);
  // An Absolute Attack's miss: still half the Wound against their Soak and DR (absoluteOutcome) - said on the Hit list.
  // Observers of both (Foundry's Actor has testUserPermission; the harness's stand-ins are given it).
  for (const each of [cast.HA, cast.HB]) each.testUserPermission = () => true;
  const absoluteLeft = CHM.woundLeftHtml(aoeMessage, { ...aoeMiss, absolute: true }, striker, []);
  check("Absolute: the one it missed shown missed, and reached all the same - half the Wound less their Soak and DR",
    [absoluteLeft.includes("<em>missed</em>"), absoluteLeft.includes("Absolute</span>"), absoluteLeft.includes("Wound &divide; 2")
      || absoluteLeft.includes("half the Wound against their Soak and DR"),
     CHM.woundLeftHtml(aoeMessage, aoeMiss, striker, []).includes("Absolute</span>")], [true, true, true, false]);
  // What comes with being hit counts on its half (the user's, 2026-12-11): Tough Warrior's DR and King's Stature's Soak, named in the hover.
  const withReach = extra => ({ ...aoeMiss, absolute: true, result: { ...aoeMiss.result, targets: aoeMiss.result.targets.map(line =>
    (line.uuid === "HB") ? { ...line, ...extra } : line) } });
  const takenOff = html => Number((html.split("Wound &divide; 2").at(-1).match(/dbu-formula-bonus" data-tooltip="[^"]*">(\d+)<\/span>/) ?? [])[1]);
  const plainHalf = CHM.woundLeftHtml(aoeMessage, withReach({}), striker, []);
  const reachHalf = CHM.woundLeftHtml(aoeMessage, withReach({ toughReduction: 3, sizeSoak: 2 }), striker, []);
  check("Absolute: what comes with being hit (Tough Warrior's DR, King's Stature's Soak) off its half as well, named in the hover",
    [takenOff(reachHalf) - takenOff(plainHalf), reachHalf.includes("Tough Warrior"), plainHalf.includes("Tough Warrior")], [5, true, false]);
  // Spent in Apply effects since 2026-12-12 (hitSpends), not asked as the hit is settled: what was spent before kept as it is settled again.
  check("reached by an Absolute miss as on a hit, once: Refined Defender, Tough / Artificial Warrior, Tai Chi, Greed; Iron Guard spent on it",
    [CHAT.includes("const tough = (hit || attack.absolute) ? await toughReductionFor(target, attack, uuid) : { value: 0, step: 0 };"),
     CHAT.includes("greedReduction: (hit || attack.absolute) ? await greedReductionFor(target, attack, uuid) : 0,"),
     (CHAT.match(/if \(reachedBefore\(attack, before\)\)/g) ?? []).length + (CHAT.match(/return \(?reachedBefore\(attack, before\)/g) ?? []).length,
     CHAT.includes("for (const entry of raisedFor) reached.push((!entry.stepper && shielded.has(entry.uuid)) ? entry : await ironGuarded(entry, entry.attack));"),
     // Battle Born's and Evil Points' Damage Reduction spent in Apply effects since 2026-12-12 (hitSpends), in beingHitParts.
     CHAT.includes("+ (isVehicle(target) ? await (await import(\"./vehicles.mjs\")).energyShield(target) : 0);")], [true, true, 7, true, true]);
  // 6 since 2026-12-19: Radiant God (3)'s Damage Reduction while hit (whileHitReductionFor) kept as it is settled again, the same way.
  // Iron Guard readied: the previews count it as the Wound will (it is spent only there) - its Soak and its Category step, named.
  const ironHolder = mkActor("IG");
  ironHolder.system.soakValue = 10; ironHolder.system.tierOfPower = 2; ironHolder.system.damageReduction = 0;
  const ironLine = { uuid: "IG", hit: true, defense: "dodge", damageCategory: "standard" };
  const ironAttack = { attackerUuid: "X", damageCategory: "standard", targets: [{ uuid: "IG" }], result: { targets: [ironLine] } };
  const plainIron = CHM.hitDamagePreview(ironHolder, ironAttack, ironLine).line;
  // roundKey() with no Combat: "none:0".
  ironHolder.getFlag = (scope, key) => (key === "readied") ? { kind: "iron", combatId: game.combat?.id ?? "none", round: `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}` } : undefined;
  const readiedIron = CHM.hitDamagePreview(ironHolder, ironAttack, ironLine).line;
  const offOf = html => Number((/data-tooltip="[^"]*">(\d+)<\/span>$/.exec(html) ?? [])[1]);
  check("Iron Guard readied: the hit's preview names it (its Soak, its Category step) - nothing spent",
    [CHAT.includes("own = ironGuardPreview(actor, own, attack);"), CHAT.includes("ironGuardPreview(target, own, attack)) : { soak: [], reduction: [] };"),
     plainIron.includes("Iron Guard"), readiedIron.includes("Iron Guard"), offOf(readiedIron) > offOf(plainIron)], [true, true, false, true, true]);
  // Its Damage Reduction as the Wound has it, what is fixed by now: Bludgeoning's half off, Scarlet Spotter's all of it, Full Counter on a Cross Counter.
  ironHolder.getFlag = () => undefined; ironHolder.system.damageReduction = 8;
  const drOf = (attack, line = ironLine) => offOf(CHM.hitDamagePreview(ironHolder, { ...ironAttack, ...attack }, line).line);
  const drPlain = drOf({});
  check("the hit's preview: Scarlet Spotter's DR ignored whole, a Weapon's half ignored, Full Counter on a Cross Counter",
    [drPlain - drOf({ ignoresDamageReduction: true }), drPlain - drOf({ weapon: { damageReductionIgnored: 0.5 } }),
     (() => { ironHolder.system.effects = { slots: { "crossCounter.damageReduction": { add: 4 } } };
       const n = drOf({}, { ...ironLine, defense: "crossCounter" }) - drOf({}); ironHolder.system.effects = { slots: {} }; return n; })()],
    [8, 4, 4]);
  // Divine Muscle ticked by one an Absolute missed: its half, the Soak with Divine Muscle's half again - not a hit's Damage.
  const absMuscle = CHM.woundLeftHtml ? CHAT.includes('if (!entry.own?.hit) return show("Damage &middot; Absolute: half the Wound &middot; Divine Muscle (Direct Hit)"') : false;
  check("Divine Muscle on an Absolute miss previews its half, the Soak half again", [absMuscle,
    CHAT.includes("const directHit = muscle ? Math.floor(allSoak * 1.5) - allSoak : 0;")], [true, true]);
  // The Wound window says what the Wound will do: one Intervened for takes nothing, a Shield takes the blow, Divine Muscle and a Barrier counted.
  const shieldedAttack = { ...aoeMiss, interventions: [{ uuid: "IV", name: "Iv", allyUuid: "HA", effect: "defenseWall" }] };
  const blockedAttack = { ...aoeMiss, result: { ...aoeMiss.result, targets: aoeMiss.result.targets.map(line => (line.uuid === "HA")
    ? { ...line, block: { won: true, itemId: "s", name: "Round Shield" }, barrier: { name: "Barrier", total: 7 } } : line) } };
  const barrierAttack = { ...aoeMiss, result: { ...aoeMiss.result, targets: aoeMiss.result.targets.map(line => (line.uuid === "HA")
    ? { ...line, barrier: { name: "Barrier", total: 7 } } : line) } };
  check("the Wound window: one Intervened for taken in their place, a Shield takes the blow, a Barrier's Dice Score off the Damage",
    [CHM.woundLeftHtml(aoeMessage, shieldedAttack, striker, []).includes("Taken in their place by Iv (Intervene)"),
     CHM.woundLeftHtml(aoeMessage, blockedAttack, striker, []).includes("Round Shield takes the blow"),
     CHM.woundLeftHtml(aoeMessage, barrierAttack, striker, []).includes("Barrier 7</span>"),
     CHM.woundLeftHtml(aoeMessage, { ...aoeMiss, modifiers: [{ atBuddy: { ownerUuid: "HA", itemId: "b", name: "Puar" } }] }, striker, []).includes("Puar takes the blow (Called Shot)")
       && CHAT.includes("const muscleSoak = (Number(muscle?.soak) || 0) + (muscle?.doubleSoak ? Math.max(0, Number(actor?.system?.soakValue) || 0) : 0);")],
    [true, true, true, true]);
  // One the Absolute was taken off (Perfect Defense, Law-Defying): no half shown.
  const takenOffRow = CHM.woundLeftHtml(aoeMessage, { ...aoeMiss, absolute: true, result: { ...aoeMiss.result, targets: aoeMiss.result.targets.map(line =>
    (line.uuid === "HB") ? { ...line, absolute: false } : line) } }, striker, []);
  check("the Wound window: one the Absolute was taken off shows no half", takenOffRow.includes("Absolute</span>"), false);
  // An Absolute miss's row with Divine Muscle and a Barrier: its half, the Soak half again (named), the Barrier off.
  const absMuscleAttack = { ...aoeMiss, absolute: true, defences: [{ uuid: "HB", defence: "directHit", divineMuscle: { soak: 4 } }],
    result: { ...aoeMiss.result, targets: aoeMiss.result.targets.map(line => (line.uuid === "HB") ? { ...line, barrier: { name: "Barrier", total: 5 } } : line) } };
  const absMuscleRow = CHM.woundLeftHtml(aoeMessage, absMuscleAttack, striker, []).split("Wound &divide; 2").at(-1);
  check("an Absolute miss's row: Divine Muscle's Soak and its Direct Hit half again named, the Barrier off",
    [absMuscleRow.includes("Divine Muscle"), absMuscleRow.includes("Direct Hit: Soak half again"), absMuscleRow.includes("Barrier 5</span>")], [true, true, true]);
  // Full Metal Body's Damage Reduction in the hit's preview, by its own name; Party Tactics' beside it.
  const metalLine = CHM.hitDamagePreview(ironHolder, { ...ironAttack, partyReduction: [{ uuid: "IG", value: 6, label: "Full Metal Body" }, { uuid: "IG", value: 3 },
    { uuid: "x", value: 9 }] }, { ...ironLine, defense: "guard" }).line;
  check("the hit's preview: Full Metal Body's Damage Reduction and Party Tactics', each named",
    [/Full Metal Body[^+]*\+6/.test(metalLine), /Party Tactics[^+]*\+3/.test(metalLine), metalLine.includes("+9")], [true, true, false]);
  // One list (the user's, 2026-12-11): a hit's Damage, an Absolute miss's half and both previews read beingHitParts, and nothing else sums them.
  check("what comes with being hit is one list: a hit's Soak and DR, an Absolute's half and both previews take beingHitParts; no second copy",
    [(CHAT.match(/beingHitParts\(/g) ?? []).length, CHAT.includes("const base = target.system.soakValue + soakBonus + muscleSoak + partsTotal(hitParts.soak);"),
     CHAT.includes("+ partsTotal(hitParts.reduction));"), (CHAT.match(/filter\(entry => entry\.uuid === target\.uuid\)\.reduce|\(Number\(own\.toughReduction\) \|\| 0\)|label: "Iron Body"/g) ?? []).length],
    [5, true, true, 0]);
  check("Combination's Strikes rolled as Roll Wound is pressed, Multiple Arms ticked there; the card's Re-do Wound and, with no one hit, Strike again",
    [CHAT.includes("await rollFollowUpStrikes(message, fresh, attacker, { preset: { withArms } });"),
     CHAT.includes("await attackSettles(message, now => Boolean(now?.result?.followUps));"),
     CHAT.includes('if (redo) container.append(rerollButton(message, who, redo.situation, redo.options, "Re-do Wound"));'),
     CHAT.includes("if (chosen.key === BRUISING_REDO) return declareWoundCritical(message, actor);"),
     CHAT.includes("again.addEventListener(\"click\", () => woundStage(message, message.getFlag(SCOPE, ATTACK_FLAG) ?? attack, { missed: true }));")],
    [true, true, true, true, true]);
  // One an Absolute Attack missed (the owner's ruling B, 2026-12-10): hit, for their own effects - in Apply effects; their Re-do only what
  // takes the Absolute off them.
  const absoluteMissed = (extra = {}) => ({ targets: [{ uuid: "HA", name: "HA" }, { uuid: "HB", name: "HB" }], attackerUuid: "X", absolute: true,
    result: { strike: { total: 24 }, targets: [{ uuid: "HA", hit: false, defense: "dodge", against: 24, answer: { total: 27, natural: 9, lines: [] }, ...extra },
      { uuid: "HB", hit: false, defense: "dodge" }] } });
  const reachedEntry = (() => { const attack = absoluteMissed(); const message = { id: "m", getFlag: (scope, key) => (key === "attack") ? attack : undefined };
    return CHM.hitEntries(message, attack).find(each => each.actor.uuid === "HA"); })();
  check("Apply effects: one an Absolute Attack missed is among those hit (their own effects answer it)", [Boolean(reachedEntry), reachedEntry?.isHit], [true, true]);
  const reachOffers = extra => CHM.redoOffers({}, absoluteMissed(extra), cast.HA).map(offer => offer.key);
  check("their Re-do: Perfect Defense and Law-Defying Battle (the Absolute off them), not a Dodge again; nothing once Law-Defying took it off",
    [reachOffers({ notHit: "offered", perfectDefense: "offered", disarming: "offered" }), reachOffers({ notHit: "offered", absolute: false })],
    [["perfectDefense", "notHit"], []]);
  check("Heran-Raised: (2) its maker's hit, not off an Absolute miss; (3)'s knock-through counts one; resourceLimits imported (Perfect Defense)",
    [CHAT.includes("heranOffers(message, armsUser, target, knockedFor, { landed: hits });"),
     CHAT.includes('if (landed && (slots["heranRaised.move"] === true)'),
     CHAT.includes('import { getTrait, resourceDefinitions, resourceLimits, traitsOfKind } from "./effects/traits.mjs";')], [true, true, true]);
  check("its Wound for them: a Block's Shield takes the half; a Barrier's Dice Score and Divine Muscle's Soak off it",
    [CHAT.includes("const blocked = own.block?.won ? struckWeapon(attack, uuid, own) : null;"),
     CHAT.includes("- barrier)") && CHAT.includes("const barrier = Math.max(0, Number(own?.barrier?.total) || 0);"),
     CHAT.includes("const soak = muscle ? Math.floor(withMuscle * 1.5) : own0;")], [true, true, true]);
  check("the Wound Roll, once confirmed, still waits on a Clash an answer posted (Saviour's, the Bluff's); a Re-do's Actions turned only to defend again",
    [CHAT.includes("if (targetResults(attack).some(({ own }) => own?.saviour?.pending || (own?.disarming === \"clash\"))) return;"),
     CHAT.indexOf("if (choice.convert > 0) await convertActions(choice.actor, choice.convert);") > CHAT.indexOf("if (kind === \"reroll\") {")],
    [true, true]);
  check("what using a Counter answers in its Effects, as Declare Defense's: shown with a Counter picked, hidden ones unticked, nothing asked as "
    + "it is paid; the Intervene's written cost; Angelic Defense held without a Counter Action",
    // None for a Duel's loser: the Duel is their Counter Maneuver for this attack (Hitting in Duels, 2026-12-19).
    [CHAT.includes('entry.counterTriggers = loser ? [] : triggersFor(actor, ["counter-maneuver"]).filter(effect => !automatic.has(effect.blockId));'),
     CHAT.includes("if (choice.counterAnswered) offersAnswered.moments = new Set([...answeredBefore, \"counter-maneuver\"]);"),
     CHAT.includes("if (row.hidden) for (const input of row.querySelectorAll(\"input:checked\")) input.checked = false;\n    }\n"),
     CHAT.includes('(game.combat?.started && (actionsWithin(actor, "counter") < 1)) ? "no Counter Action - turn an Action into one" : "");')],
    [true, true, true, true]);
}

check("the Strike and Wound redrawn as a row is answered, and as a number is typed", [read("module", "maneuvers.mjs").includes("else preview(stateNow());"),
  read("module", "maneuvers.mjs").includes("typing = setTimeout(() => preview(stateNow()), 250);")], [true, true]);

// The Declaration's Make Attacking Maneuver opens the window as answered (found 2026-12-06): the Modifier Maneuvers' boxes share one name,
// so each is kept by name and value - a Called Shot ticked, then Triggered's box unticked after it, came back unticked.
{
  const box = (name, value, checked) => ({ name, value, checked, type: "checkbox", tagName: "INPUT",
    hasAttribute: attr => (attr === "value") && (value !== undefined) });
  const fields = [box("awModifier", "cs", true), box("awModifier", "trig", false), { name: "kiWager", type: "number", tagName: "INPUT", value: "6" }];
  const form = M.attackWindowForm({ querySelectorAll: () => fields, querySelector: () => null });
  check("each Modifier Maneuver's box kept by its own value", [form["awModifier=cs"], form["awModifier=trig"], form.kiWager], [true, false, "6"]);
  const fresh = [box("awModifier", "cs", false), box("awModifier", "trig", false), { name: "kiWager", type: "number", tagName: "INPUT", value: "0" }];
  M.restoreAttackWindowForm({ querySelectorAll: () => fresh, querySelector: () => null }, form);
  check("opened again: the Called Shot ticked, Triggered not, the wager as it was", [fresh[0].checked, fresh[1].checked, fresh[2].value],
    [true, false, "6"]);
}
// The Modifier Maneuvers' Ki on the window's Ki and Capacity (found 2026-12-06: Called Shot ticked, 92 -> 92 shown and 4 paid).
check("a Modifier Maneuver's Ki carried on its box, and taken off the Ki and Capacity shown",
  [read("module", "maneuvers.mjs").includes('data-ki="${Number(entry.ki) || 0}"'), read("module", "maneuvers.mjs").includes("const kiSpend = costKi + wagerKi - fromStamina + modifierKi;"),
    read("module", "use-maneuver.mjs").includes("      ki: Number(entry.ki) || 0,")], [true, true, true]);

// --- What the start of a turn or a Round says, on its card (the user's, 2026-12-11: Untiring, Lord of Balance, Majin Mania) -------------
{
  const RT = await import(modUrl("effects/moments-runtime.mjs"));
  const COMBAT = read("module", "combat.mjs");
  const SRC = read("module", "chat.mjs");
  const lines = await RT.withAnnouncementsHeld(["start-of-turn"], async () => {});
  check("held for the card: the turn's Moment, the Round's, what is ticked on them; the card draws them, numbers kept to Observers",
    [Array.isArray(lines), COMBAT.includes('withAnnouncementsHeld(["start-of-turn"], async () => ({ slots } = await fireMoment(actor, "start-of-turn")))'),
     COMBAT.includes('withAnnouncementsHeld(["start-of-round"],'), COMBAT.includes("lines: roundLines"),
     SRC.includes("const said = await withAnnouncementsHeld(onCard ? [card.moment, \"opponent-start-of-turn\"] : [], async () => {"),
     SRC.includes('${(card.lines ?? []).length ? `<ul class="dbu-auto-list">${card.lines.join("")}</ul>` : ""}')],
    [true, true, true, true, true, true]);
}

// --- Whom a start-of-turn / start-of-Round effect picks is asked, not waited for: the turn's card not held (the user's, 2026-12-11: Lock On) ---
{
  const RT = read("module", "effects", "moments-runtime.mjs");
  check("Lock On, Burning Hatred, Tuffle Superiority, Genetic Focus: Neo-Tuffle - asked apart, not awaited",
    ["askedApart(askLockOn(actor)", "askedApart(askEnemy(actor)", "askedApart(askInferior(actor)", "askSpecimen(actor), \"Genetic Focus: Neo-Tuffle\")"]
      .map(text => RT.includes(text)), Array(4).fill(true));
}

// --- A Multi-Option's Options each set Automatic on its own button, and said so alone (the user's, 2026-12-11: Technological Being (3)) ---
{
  const { keywordsLive } = await import(modUrl("racial.mjs"));
  const live = { automatic: new Set(["3|Surging Power"]) };
  const plain = { automatic: new Set([2]) };
  check("one Option of an effect Automatic: its own line says so, the other's still Triggered; an effect's own number still all of it",
    [keywordsLive(3, "Triggered/Power", live, "Surging Power").includes("Automatic"), keywordsLive(3, "Triggered, 2/Round", live, "Hyper Resilience").includes("Automatic"),
     keywordsLive(2, "Triggered", plain).includes("Automatic"), keywordsLive(2, "Triggered", plain, "Any").includes("Automatic")],
    [true, false, true, true]);
}

// --- Wild and Wondrous (2): "Select a Wild Card" - one, not all three ticked at once (the user's, 2026-12-12) --------------------------
{
  const CH = await import(modUrl("chat.mjs"));
  const flags = {};
  const card = (id, on = false) => ({ id, name: `Card ${id}`, flags: { "dbu-ttrpg": { wildCard: 1, wildOn: on } } });
  const actorOf = cards => ({ name: "Sereh", items: cards, getFlag: (scope, key) => flags[key], setFlag: async (scope, key, value) => { flags[key] = value; },
    unsetFlag: async (scope, key) => { delete flags[key]; }, updateEmbeddedDocuments: async () => [] });
  opened = [];
  // Nobody else at the table: their player's screen is this one.
  const usersWere = globalThis.game.users;
  globalThis.game.users = Object.assign([], { activeGM: globalThis.game.user });
  await CH.wildCards(actorOf([card("a"), card("b"), card("c")]), "pick");
  const pick = opened.at(-1);
  // Wild Round's end: two of three lost - the third box shut once two are ticked.
  flags.wildBurst = { left: 1 };
  opened = [];
  await CH.wildCards(actorOf([card("a", true), card("b", true), card("c", true)]), "turnEnd");
  const lose = opened.at(-1);
  const box = value => ({ value, checked: false, disabled: false, listeners: [], addEventListener(type, fn) { this.listeners.push(fn); } });
  const boxes = ["a", "b", "c"].map(box);
  lose.render(null, { element: { querySelectorAll: () => boxes } });
  boxes[0].checked = true; boxes[0].listeners.forEach(fn => fn());
  boxes[1].checked = true; boxes[1].listeners.forEach(fn => fn());
  globalThis.game.users = usersWere;
  check("one Wild Card picked entering it: a choice of one (radios), not boxes; two lost: boxes, the rest shut once two are ticked",
    [(pick.content.match(/type="radio"/g) ?? []).length, /type="checkbox"/.test(pick.content), pick.content.includes("Choose one"),
     (lose.content.match(/type="checkbox"/g) ?? []).length, boxes.map(each => each.disabled)],
    [3, false, true, 3, [false, false, true]]);
}

// --- A Keyword another effect changes is shown changed on the effect it changes (the user's, 2026-12-12: Wild Side Awakened (1)) ----
{
  const { keywordChangesOf, changedKeywords, liveLines, racialTraitLines } = await import(modUrl("racial.mjs"));
  const { getTrait } = await import(modUrl("effects/traits.mjs"));
  const itemOf = (id, type = "talent", extra = {}) => ({ id: `I-${id}`, type, name: getTrait(id).name,
    flags: { "dbu-ttrpg": { sourceId: id } }, system: { text: getTrait(id).text, chosen: [] }, ...extra });
  const items = ["tai-chi-practitioner", "tai-chi-expert", "reserved-combatant", "conserving-strength", "energy-control", "technique-master",
    "mutualism"].map(id => itemOf(id));
  const actor = { items };
  const changes = keywordChangesOf(actor);
  const headOf = id => {
    const item = items.find(each => each.id === `I-${id}`);
    return liveLines(racialTraitLines(item), { keywordChanges: changes.get(item.id) ?? null, realValues: false }).map(line => line.html ?? "");
  };
  check("Tai Chi Expert (1) and Technique Master (2) take the 1/Round off, Conserving Strength (2) gives Reserved Combatant (2) Triggered - shown on theirs, printed on hover",
    [[...(changes.get("I-tai-chi-practitioner")?.keys() ?? [])], [...(changes.get("I-reserved-combatant")?.keys() ?? [])],
     headOf("tai-chi-practitioner").some(html => html.includes("(<strong class=\"dbu-site-strong\">2</strong>)-[<span class=\"dbu-keyword-changed\"")
       && html.includes(">Triggered</strong></span>]") && html.includes("Printed [Triggered, 1/Round] - changed by Tai Chi Expert (1)")),
     headOf("reserved-combatant").some(html => html.includes(">Triggered, 1/Encounter</strong></span>]")),
     headOf("energy-control").some(html => html.includes("dbu-keyword-changed") && html.includes(">Triggered</strong></span>]")),
     headOf("tai-chi-expert").some(html => html.includes("dbu-keyword-changed"))],
    [[2], [2], true, true, true, false]);
  check("lost and gained Keywords: in its place, its Moment kept, none twice; nothing to lose, added",
    [changedKeywords("1/Encounter", [{ lose: "1/Encounter", gain: "1/Round" }]),
     changedKeywords("Triggered, 1/Encounter", [{ lose: "1/Encounter", gain: "1/Round, 3/Encounter" }]),
     changedKeywords("Automatic/Start of Turn", [{ lose: "Automatic", gain: "Triggered" }]),
     changedKeywords("Automatic/Start of Turn", [{ lose: "Automatic/Start of Turn", gain: "Triggered/Start of Turn" }]),
     changedKeywords("Triggered, 1/Round", [{ lose: "1/Round", gain: "" }]),
     changedKeywords("Triggered", [{ lose: "1/Encounter", gain: "1/Round" }])],
    ["1/Round", "Triggered, 1/Round, 3/Encounter", "Triggered/Start of Turn", "Triggered/Start of Turn", "Triggered", "Triggered, 1/Round"]);
  // A Transformation's Trait changes them only while it applies; Mutualism's "While in Symbiosis, ..." is not read (the table's).
  const wild = itemOf("whimsical-majin-wild-side-awakened", "racial", { system: { text: "", chosen: [], transformation: "T-none" } });
  const wondrous = itemOf("whimsical-majin-wild-and-wondrous", "racial");
  check("Wild Side Awakened outside its Transformation changes nothing; Mutualism's conditional one not read",
    [keywordChangesOf({ items: [wild, wondrous] }).size, [...(changes.get("I-mutualism")?.keys() ?? [])].length,
     keywordChangesOf({ items: [itemOf("whimsical-majin-wild-side-awakened", "racial"), wondrous] }).get(wondrous.id)?.get(3)?.[0]?.gain],
    [0, 0, "1/Round"]);
  // In the Transformation, Mastered: its Trait changes them - its Transformation, not a Trait or Talent, read off the whole list.
  await import(modUrl("transformations.mjs"));
  const majin = (active, mastery) => ({ id: "T-majin", type: "transformation", name: "Whimsical Majin", flags: {},
    system: { transformationId: "whimsical-majin", active, mastery } });
  const awakened = itemOf("whimsical-majin-wild-side-awakened", "racial", { system: { text: "", chosen: [], transformation: "T-majin" } });
  const shownIn = owner => keywordChangesOf({ items: [owner, awakened, wondrous] }).get(wondrous.id)?.get(3)?.[0]?.gain ?? "";
  check("Wild Side Awakened in Whimsical Majin, Mastered: Wild and Wondrous (3) [1/Round]; not Mastered, or not in it: printed",
    [shownIn(majin(true, 1)), shownIn(majin(true, 0)), shownIn(majin(false, 1))], ["1/Round", "", ""]);
  // A limit the change touches is not counted off the printed one's uses (Majin Mishaps (4)'s 1/Encounter block is not its 3/Encounter);
  // one it leaves is (Reserved Combatant (2)'s 1/Encounter, its Automatic made Triggered).
  const usesHead = (text, change, uses) => liveLines([{ html: text }, { html: text }], { keywordChanges: new Map([[4, [change]]]),
    uses: new Map([[4, uses]]), realValues: false })[1].html;
  const spent = { round: Infinity, roundMax: Infinity, encounter: 0, encounterMax: 1 };
  check("a changed limit shown as it is, not with the printed one's uses; an unchanged one still counted",
    [usesHead("(4)-[Triggered, 1/Encounter]: x", { lose: "1/Encounter", gain: "1/Round, 3/Encounter", by: "W (2)" }, spent).includes("dbu-uses-"),
     usesHead("(4)-[Triggered, 1/Encounter]: x", { lose: "1/Encounter", gain: "1/Round, 3/Encounter", by: "W (2)" }, spent).includes("1/Round, 3/Encounter"),
     usesHead("(4)-[Automatic, 1/Encounter]: x", { lose: "Automatic", gain: "Triggered", by: "C (2)" }, spent).includes("dbu-uses-none")],
    [false, true, true]);
  // Its own box (Wild Side Awakened (2) runs Majin Mishaps (4) at its new Keywords): on hover, what it does (the user's, 2026-12-12).
  {
    const { changedEffectLine, effectLineOf } = await import(modUrl("racial.mjs"));
    const mishaps = itemOf("whimsical-majin-majin-mishaps", "racial");
    const side = itemOf("whimsical-majin-wild-side-awakened", "racial");
    side.parent = { items: [side, mishaps] };
    const alone = itemOf("whimsical-majin-wild-side-awakened", "racial");
    alone.parent = { items: [alone] };
    const shown = changedEffectLine(side, effectLineOf(side, 2));
    check("Wild Side Awakened (2)'s box says what it does: Majin Mishaps (4) at [Triggered, 1/Round, 3/Encounter]; from its file where not held; another line, nothing",
      [shown.startsWith("Majin Mishaps (4)-[Triggered, 1/Round, 3/Encounter]: If you use a Healing Surge"), shown.endsWith("(Wild Side Awakened (2) changes its Keywords)"),
       changedEffectLine(alone, effectLineOf(alone, 2)).startsWith("Majin Mishaps (4)-[Triggered, 1/Round, 3/Encounter]"), changedEffectLine(side, effectLineOf(side, 3))],
      [true, true, true, ""]);
    // An effect's hover with its list (the user's, 2026-12-13: Dangerous Grab (5) stopped at "you may either:"); the next effect not in it.
    const grab = getTrait("grappler-awakening-dangerous-grab");
    const five = effectLineOf({ system: { text: grab?.text ?? "" } }, 5);
    check("an effect's hover: its line and each '*' under it, up to the next effect",
      [five.startsWith("(5)-[Triggered, 1/Round]: If you successfully enter a Grapple as the Grappler, you may either:"),
       (five.match(/\u2022 /g) ?? []).length, five.includes("Launch Maneuver"), five.includes("(6)-")], [true, 3, true, false]);
    const TFT = read("templates", "parts", "actor-transformations.hbs");
    check("a Transformation's Prerequisite a yellow '!' with it on hover, not its text on the row",
      // Red where not met (transformations.mjs, 2026-12-14): its class says so.
      [TFT.includes('<span class="dbu-tf-prereq{{#if row.prerequisiteUnmet}} unmet{{/if}}" data-tooltip="Prerequisite: {{row.prerequisite}}"'), TFT.includes(">Prerequisite: {{row.prerequisite}}</span>"),
       read("styles", "dbu-ttrpg.css").includes(".dbu-ttrpg .dbu-tf-prereq { color: #e0b04a;")], [true, false, true]);
  }
  // The effect changing them says so at its end (the user's, 2026-12-12), only where the change is shown.
  const changerOf = (id, changing) => liveLines(racialTraitLines(items.find(each => each.id === `I-${id}`)), { changing, realValues: false })
    .map(line => line.html ?? "").filter(html => html.includes("[Change displayed on the named effect's Keywords]"));
  const changingOf = id => new Set([...changes.values()].flatMap(effects => [...effects.values()].flat())
    .filter(change => change.from === `I-${id}`).map(change => change.effect));
  check("Tai Chi Expert (1) and Conserving Strength (2) end with the note; Mutualism, whose change is not shown, without",
    [changerOf("tai-chi-expert", changingOf("tai-chi-expert")).map(html => /^\(<strong[^>]*>(\d+)/.exec(html)?.[1]),
     changerOf("conserving-strength", changingOf("conserving-strength")).map(html => /^\(<strong[^>]*>(\d+)/.exec(html)?.[1]),
     changerOf("mutualism", changingOf("mutualism")).length],
    [["1"], ["2"], 0]);
  const SHEET = read("module", "sheets", "actor-character-sheet.mjs");
  check("the sheet's live lines carry them", [SHEET.includes("keywordChanges: changes.get(item.id) ?? null,"),
    SHEET.includes("const changes = keywordChangesOf(this.actor);"), SHEET.includes(".filter(change => change.from === item.id)")], [true, true, true]);
}

// --- The Absolute Attack by choice (the user's, 2026-12-11): a box in the attack window's Effects, not a window apart ----------------
{
  const CHA = await import(modUrl("chat.mjs"));
  const SRC = read("module", "chat.mjs");
  const chooser = (slots, flags = {}) => ({ uuid: "AB", system: { effects: { slots }, size: { steps: 0 } }, getFlag: (scope, key) => flags[key] });
  const keys = async (who, maneuver = { attacking: true }) => (await CHA.postAttackOffers(who, maneuver, { everyone: [] })).map(offer => offer.key)
    .filter(key => ["heftyAbsolute", "wildSwings", "sizeMatters"].includes(key));
  const both = { "hefty.absolute": true, "wildSwings.absolute": true };
  check("Hefty Muscle and Wild Swings offered as boxes; none for an Absolute already, none spent; their windows apart gone",
    [await keys(chooser(both)), await keys(chooser(both), { attacking: true, absolute: true }),
     await keys(chooser(both, { heftyRound: "none:0", wildSwings: { round: "none:0", count: 2 } })),
     ["askHeftyAbsolute", "askWildSwings", "askSizeMatters"].some(name => SRC.includes(`function ${name}(`)),
     SRC.includes("|| (!reflecting && maneuver.attacking && await heftyAbsoluteTaken())")],
    [["heftyAbsolute", "wildSwings"], [], [], false, true]);
  // The same for the others asked as an attack is made: Blaster Master (2)(3), Magic Master (3), Supreme Fist (3), Surprise Tactics (2).
  const offered = async (who, foundation, everyone = []) => (await CHA.postAttackOffers(who, { attacking: true }, { everyone, foundation }))
    .map(offer => offer.key).filter(key => ["blasterChoice", "categoryUp", "stealthStrike", "surpriseTactics"].includes(key));
  const blasting = { "blaster.chargeOrMagnitude": true, "blaster.category": true, "magicMaster.category": true, "surprise.clash": true };
  check("Blaster Master (2)(3), Magic Master (3) by Foundation, Surprise Tactics with an Opponent aimed at - boxes; spent, none",
    [await offered(chooser(blasting), "energy"), await offered(chooser(blasting), "magic"), await offered(chooser(blasting), "physical"),
     await offered(chooser(blasting, { blasterRound: "none:0", blasterEncounter: "none" }), "energy")],
    [["blasterChoice", "categoryUp"], ["categoryUp"], [], []]);
  // Scalding Assault (6): "If you target an Opponent" - a number in the attack window, up to the Surgency or the Life left; no more asked as it hits.
  const scalding = async ({ everyone = [{ uuid: "OP", system: {} }], life = 30, flags = {}, maneuver = {}, extra = {}, slots = { "lifeOnWound.upToSurgency": true } } = {}) => {
    const who = chooser(slots, flags);
    Object.assign(who.system, { surgency: 20, life: { value: life, min: 0 } });
    return (await CHA.postAttackOffers(who, { attacking: true, ...maneuver }, { everyone, foundation: "physical", ...extra }))
      .filter(offer => offer.key === "scaldingLife").map(offer => [offer.kind, offer.max]);
  };
  check("Scalding Assault (6): offered at an Opponent, up to the Surgency, or the Life Points left",
    [await scalding(), await scalding({ life: 12 })], [[["amount", 20]], [["amount", 12]]]);
  check("... not with nobody or only yourself aimed at, used this Round, below the Raging State's 2nd Level (no Slot), on a Power Duel's card, nor reflecting",
    [await scalding({ everyone: [] }), await scalding({ everyone: [{ uuid: "AB", system: {} }] }), await scalding({ flags: { scaldingLifeRound: "none:0" } }),
     await scalding({ slots: {} }), await scalding({ maneuver: { id: "power-duel" } }), await scalding({ extra: { reflecting: {} } })], [[], [], [], [], [], []]);
  {
    const who = Object.assign(Object.create(parent), { uuid: "AB", system: Object.assign(Object.create(model), { surgency: 20, life: { value: 30, max: 30, min: 0 },
      effects: { slots: { "lifeOnWound.upToSurgency": true } } }), getFlag: () => undefined });
    const shown = async answers => (await CHA.previewAttack(who, M.getManeuver("basic-attack"), { profile: "simple", foundation: "physical", advantages: [] },
      { target: { uuid: "OP", system: {}, getFlag: () => undefined }, answers })).woundExtra?.filter(part => /Scalding/.test(part.label)).map(part => part.value);
    check("... its Life Points on the window's preliminary Wound, held to the most; its box unticked, none",
      [await shown({ "scaldingLife-on": true, scaldingLife: "9" }), await shown({ "scaldingLife-on": true, scaldingLife: "50" }),
       await shown({ "scaldingLife-on": false, scaldingLife: "9" })], [[9], [20], []]);
  }
  check("... paid as the attack is made", SRC.includes("await payOwnLife(actor, spent, { [`flags.${SCOPE}.scaldingLifeRound`]: roundKey() });"), true);
  // "If it does not say on hit, it is the attack window's" (the owner's, 2027-01-02): what says "when you make (use) an Attacking Maneuver".
  const MADE = ["toppling", "amplifyLife", "amplifyCharge", "evilPoints", "evilCategory", "punchSizes", "monsterSpeed", "beyondLethal"];
  const maker = (slots, { flags = {}, system = {} } = {}) => Object.assign(Object.create(parent), { uuid: "AB", getFlag: (scope, key) => flags[key],
    system: Object.assign(Object.create(model), { baseTierOfPower: 2, tierOfPower: 2, life: { value: 60, max: 60, min: 0 }, size: { steps: 0, key: "medium" },
      speed: { boosted: 13 }, resources: {}, effects: { slots } }, system) });
  const small = { uuid: "OP", system: { size: { steps: -3, key: "tiny" } }, getFlag: () => undefined };
  const made = async (who, { everyone = [small], maneuver = {}, kiCost = 20 } = {}) => (await CHA.postAttackOffers(who, { attacking: true, ...maneuver },
    { everyone, foundation: "physical", kiCost })).filter(offer => MADE.includes(offer.key));
  const brief = list => list.map(offer => [offer.key, offer.max ?? null, offer.when ?? ""]);
  const doping = { "lifeOnWound.upToKiCost": true };
  check("Dangerous Amplification (2): up to the Ki Point Cost, or the Life left; (4) under it past 8(bT), once an Encounter; nothing for a free attack",
    [brief(await made(maker(doping))), brief(await made(maker(doping, { system: { life: { value: 9, max: 60, min: 0 } } }))),
     brief(await made(maker(doping, { flags: { amplifiedChargeEncounter: "none" } }))), brief(await made(maker(doping), { kiCost: 0 }))],
    [[["amplifyLife", 20, ""], ["amplifyCharge", null, "ask-amplifyLife-on&ask-amplifyLife>=17"]], [["amplifyLife", 9, ""]], [["amplifyLife", 20, ""]], []]);
  const wicked = { "evilPoints.onWound": true, "evilPoints.woundCategory": true };
  const points = stacks => ({ resources: { evilpoints: { stacks } } });
  check("Power of Evil (2): up to 5(bT) Evil Points; Controlled Dark Ki (5) under it from 5(bT), once a Round; none held, none",
    [brief(await made(maker(wicked, { system: points(14) }))), brief(await made(maker(wicked, { system: points(6) }))),
     brief(await made(maker(wicked, { system: points(14), flags: { evilCategoryRound: "none:0" } }))), brief(await made(maker(wicked)))],
    [[["evilPoints", 10, ""], ["evilCategory", null, "ask-evilPoints-on&ask-evilPoints>=10"]], [["evilPoints", 6, ""]], [["evilPoints", 10, ""]], []]);
  const big = { "wound.punchSizes": true };
  const equal = { ...small, uuid: "EQ", system: { size: { steps: 0, key: "medium" } } };
  check("Golden Beast (5): every one aimed at small enough - not where one is not, nor with nobody",
    [brief(await made(maker(big))), brief(await made(maker(big), { everyone: [small, equal] })), brief(await made(maker(big), { everyone: [] }))], [[["punchSizes", null, ""]], [], []]);
  // Power of the Bottle (4): "If you target an Opponent" - any number of Toppling, on the Strike and the Wound.
  const tipsy = { "stacksOnRoll.toppling": true }, drunk = () => maker(tipsy, { system: { resources: { toppling: { stacks: 3 } } } });
  const poured = await CHA.previewAttack(drunk(), M.getManeuver("basic-attack"), { profile: "simple", foundation: "physical", advantages: [] }, { target: small, answers: { "toppling-on": true, toppling: "2" } });
  check("Power of the Bottle (4): Toppling in the attack window, 1(T) each on the Strike and the Wound; none held or nobody targeted, none",
    [brief(await made(drunk())), brief(await made(maker(tipsy))), brief(await made(drunk(), { everyone: [] })), poured.strikeExtra.map(part => part.value), poured.woundExtra.map(part => part.value)],
    [[["toppling", 3, ""]], [], [], [4], [4]]);
  const swift = { "monster.highSpeedWound": true };
  check("Monstrous Ascension (4): moved the Boosted Speed this Round, once a Round - half of it",
    [(await made(maker(swift, { flags: { boostedRound: "none:0" } }))).map(offer => offer.half), await made(maker(swift)),
     await made(maker(swift, { flags: { boostedRound: "none:0", monsterSpeedRound: "none:0" } }))], [[6], [], []]);
  const grace = { "attack.beyondLethalPierce": true };
  check("Coup de Grace (4): a box till it is used this Encounter; none of them on a Power Duel's card",
    [brief(await made(maker(grace))), await made(maker(grace, { flags: { beyondLethalEncounter: "none" } })),
     await made(maker({ ...doping, ...wicked, ...big, ...swift, ...grace }, { system: points(14), flags: { boostedRound: "none:0" } }), { maneuver: { id: "power-duel" } })],
    [[["beyondLethal", null, ""]], [], []]);
  {
    const shown = async (who, answers, kiCost = 20) => { const it = await CHA.previewAttack(who, M.getManeuver("basic-attack"), { profile: "simple", foundation: "physical", advantages: [] },
      { target: small, answers, kiCost }); return [(it.woundExtra ?? []).map(part => part.value), it.energyCharges, it.damageCategoryShift, Boolean(it.punchSizes)]; };
    const plain = (await shown(maker({}), {}))[2];
    check("... on the preliminary Wound: the Life spent and its Energy Charge only past 8(bT); the Evil Points and their Category only at 5(bT); the sizes",
      [await shown(maker(doping), { "amplifyLife-on": true, amplifyLife: "17", amplifyCharge: true }), await shown(maker(doping), { "amplifyLife-on": true, amplifyLife: "16", amplifyCharge: true }),
       await shown(maker(doping), { "amplifyLife-on": true, amplifyLife: "17", amplifyCharge: true }, 8),
       await shown(maker(wicked, { system: points(14) }), { "evilPoints-on": true, evilPoints: "10", evilCategory: true }),
       await shown(maker(wicked, { system: points(14) }), { "evilPoints-on": true, evilPoints: "9", evilCategory: true }), await shown(maker(big), { punchSizes: true })],
      [[[17], 1, plain, false], [[16], 0, plain, false], [[8], 0, plain, false], [[10], 0, plain + 1, false], [[9], 0, plain, false], [[], 0, plain, true]]);
  }
  {
    // The most that moves with the cost: held to what it now is, never past the Life Points left.
    const said = { textContent: "20" };
    const input = { dataset: { awMost: "kiCost", awMostCap: "15" }, max: "20", value: "12", closest: () => ({ querySelector: () => said }) };
    const root = { querySelectorAll: () => [input] };
    M.paintMosts(root, { kiCost: 9 });
    const lowered = [input.max, input.value, said.textContent];
    M.paintMosts(root, { kiCost: 40 });
    const capped = [input.max, input.value, said.textContent];
    M.paintMosts(root, {});
    check("... its most follows the Ki Point Cost as the window is answered", [lowered, capped, input.max], [["9", "9", "9"], ["15", "9", "15"], "15"]);
    check("... drawn with it", M.declareRowsHtml([{ key: "amplifyLife", kind: "amount", name: "DA", text: "Life", max: 20, mostOf: "kiCost", mostCap: 60 }])
      .includes('max="20" data-aw-most="kiCost" data-aw-most-cap="60"/>'), true);
  }
  // And the Wound's: in its "Spend on this roll" section with the rest (hitQuestions), answered from there (answerHit, askScript).
  const gathered = SRC.slice(SRC.indexOf("async function hitQuestions("), SRC.indexOf("/** A question's name, its asker's own name"));
  check("the Wound's section gathers what says \"if you hit\" or reads the Strike - and nothing that says \"when you make\"",
    ["battleBornAsked(attacker, \"battleBorn.wound\"", "cerealianWoundFor(attacker, attack)", "spendCriticalEye(attacker, attack)", "lifeOnWound", "evilPoints",
     "punchSizes", "beyondLethal", "monsterSpeed"].map(call => gathered.includes(call)), [true, true, true, false, false, false, false, false]);
}

// --- Shapeshift's window (the user's, 2026-12-11) ---------------------------------------------------------------------------------
// The Size once, up to 3 Body-Category Secondary Racial Traits each for a Bestial Trait, one Action an effect; the exchange for real.
{
  const CHS = await import(modUrl("chat.mjs"));
  const { traitAside } = await import(modUrl("aside.mjs"));
  const SRC = read("module", "chat.mjs");
  const racialItem = (id, sourceId, extra = {}) => ({ id, name: sourceId, type: "racial", flags: { "dbu-ttrpg": { sourceId, ...(extra.flags ?? {}) } },
    system: { category: "body", importance: "secondary", other: "", ...(extra.system ?? {}) } });
  const shifter = (() => { const actor = new ActorStub({}, { strict: false }); Object.assign(actor, { type: "character", name: "SH", uuid: "SH", id: "SH",
    isOwner: true, getFlag: () => undefined });
    const data = new DBUCharacterData({ powerLevel: 12, race: "saiyan" }, { strict: false, parent: actor });
    actor.system = data; data.prepareBaseData?.(); data.prepareDerivedData(); return actor; })();
  const list = [racialItem("bw", "blood-of-the-warrior"), racialItem("pp", "powerful-physique"), racialItem("mm", "majin-mass-shift"),
    racialItem("cl", "claws", { system: { category: "", importance: "", other: "bestial" } })];
  list.get = id => list.find(each => each.id === id);
  shifter.items = list;
  const offers = await CHS.shapeOffers(shifter);
  const bestial = id => offers.bestial.find(each => each.id === id);
  check("Shapeshift offers: the Body-Category Secondary Racial Traits (Majin Mass-Shift shut); the Bestial Traits but the Pseudo-Bestial, one had shut; Options and choices",
    [offers.racial.map(each => `${each.id}${each.locked ? " (locked)" : ""}`), offers.bestial.some(each => /mimicry/.test(each.id)), bestial("claws")?.owned,
     bestial("bestial-build")?.options.length, bestial("fangs")?.options.map(([id]) => id), (bestial("elemental-adaptation")?.choices.length ?? 0) > 0,
     (bestial("weather-resilient")?.choices.length ?? 0) > 0],
    [["bw", "pp", "mm (locked)"], false, true, 2, ["savage", "venomous"], true, true]);
  const can = { quick: false, unlimited: false, vehicle: false, weapon: false, fixedSize: "", fixedBestial: [] };
  const empty = () => ({ racial: "", bestial: "", option: "", choice: "" });
  const state = (size, rows) => ({ size, become: "effects", open: null, rows: [...rows, ...Array.from({ length: 3 - rows.length }, empty)] });
  const html = (st, extra = {}) => CHS.shapeWindowHtml(shifter, st, offers, { can, most: 3, ...extra });
  const two = state("large", [{ racial: "pp", bestial: "tail", option: "", choice: "" }]);
  check("its count: one Action an effect (a Size and an exchange, 2); Quick Shift's 1; a Reshape's as it was used; said by name",
    [html(two).includes("<b>2 Actions</b>"), html(two, { can: { ...can, quick: true } }).includes("<b>1 Action</b>"),
     html(two, { fixedActions: 3 }).includes("as it was used"), html(two).includes("<b>Tail</b> for powerful-physique")
       && html(state("", [{ racial: "pp", bestial: "fangs", option: "savage", choice: "" }])).includes("<b>Fangs (Savage)</b> for powerful-physique")],
    [true, true, true, true]);
  check("not taken till whole: nothing, a half exchange, an Option missing, Specific Form's Size or Bestial Trait not in; whole, nothing said",
    [CHS.shapeWhyNot(state("", []), offers, { can, most: 3 }), CHS.shapeWhyNot(state("", [{ racial: "pp", bestial: "", option: "", choice: "" }]), offers, { can, most: 3 }),
     CHS.shapeWhyNot(state("", [{ racial: "pp", bestial: "fangs", option: "", choice: "" }]), offers, { can, most: 3 }),
     CHS.shapeWhyNot(two, offers, { can: { ...can, fixedSize: "small" }, most: 3 })
       + (CHS.shapeWhyNot(state("", [{ racial: "pp", bestial: "tail", option: "", choice: "" }]), offers, { can: { ...can, fixedSize: "medium", fixedSizeHeld: true }, most: 3 }) ? " - held refused" : ""),
     CHS.shapeWhyNot(two, offers, { can: { ...can, fixedBestial: ["winged-beast"] }, most: 3 }), CHS.shapeWhyNot(two, offers, { can, most: 3 }),
     CHS.shapeWhyNot(state("large", [{ racial: "pp", bestial: "tail" }, { racial: "bw", bestial: "claws" }].map(row => ({ ...row, option: "", choice: "" }))), offers, { can, most: 2 })],
    ["Nothing chosen yet.", "An exchange is not chosen whole.", "An exchange is not chosen whole.", "Specific Form's Size must be taken.",
     "Specific Form's Bestial Traits must be taken.", "", "At most 2 effects."]);
  // For real: the exchanged one set aside while its Shapeshift is in use; the one it gave off once it is not.
  const shape = applied => ({ id: "ss", type: "maneuver", system: { unique: { shapeshift: true, applied, shapeSwaps: [{ racial: "pp", bestial: "gv" }] } } });
  const given = racialItem("gv", "tail", { system: { category: "", importance: "", other: "bestial" }, flags: { grantedBy: "ss", shapeshiftGiven: true } });
  check("the exchange for real: the Racial Trait set aside while the shape holds, the Bestial Trait given off once it does not; the rest untouched",
    [traitAside(list.get("pp"), [...list, shape(true), given], shifter), traitAside(list.get("pp"), [...list, shape(false), given], shifter),
     traitAside(given, [...list, shape(true), given], shifter), traitAside(given, [...list, shape(false), given], shifter), traitAside(given, [...list, given], shifter),
     traitAside(list.get("bw"), [...list, shape(true), given], shifter)], ["shapeshift", "", "", "shapeshift", "shapeshift", ""]);
  check("made and taken off with it: the Bestial Trait given by Shapeshift, its Option and choice answered; ended, taken off; the Actions its window's",
    [SRC.includes("return addRacialTrait(actor, trait, { grantedBy: item.id, made, grants: {} });"),
     SRC.includes("for (const id of given) await removeRacialTrait(actor, id);"),
     read("module", "use-maneuver.mjs").includes("actionsSpent = Math.max(1, Number(shaping.actions) || actionsSpent);"),
     read("module", "use-maneuver.mjs").includes("if (maneuver.shapeshift) return least;")], [true, true, true, true]);
  check("Specific Form keeps its Bestial Traits; Vampire's written (Small, Winged Beast); Majin Mass-Shift barred",
    [read("module", "unique-ask.mjs").includes("return bestial.length ? `${picked}|${bestial.join(\",\")}` : picked;"),
     read("traits", "factors", "monster", "vampire.dbu").includes("uniqueRestrictionChoices: specific-form=small|winged-beast"),
     read("module", "racial.mjs").includes("{ chosenType, applied: grant.restrictions, choices: grant.choices ?? {} });"),
     read("traits", "races", "majin", "majin-mass-shift.dbu").includes("noShapeshiftSwap: true")], [true, true, true, true]);
}

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
