/**
 * The second dbu-rpg.com rules update (the owner's list and the site's texts, 2026-12-23; docs/WORKLOG.md): what each change does, run
 * on a prepared Character where it is a number, pinned where it is wiring - so the next change can't silently undo it.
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

// --- Punching Up: 2(T), however much larger -----------------------------------------------------------------------------------
{
  const up = new Function(`${source(CHAT, "punchingUp")}\nreturn punchingUp;`)();
  const sized = steps => ({ system: { size: { steps } } });
  const called = [{ id: "called-shot" }];
  check("Punching Up: 2+ Size Categories larger, a Called Shot and no AoE - yes or no, not how many",
    [up(sized(0), sized(1), null, called), up(sized(0), sized(2), null, called), up(sized(0), sized(4), null, called), up(sized(0), sized(4), null, []),
     up(sized(0), sized(4), { shape: "sphere" }, called), up(sized(0), null, null, called)], [false, true, true, false, false, false]);
  check("its Wound 2(T)", CHAT.includes('...(attack.punchingUp ? [{ label: "Punching Up", written: "+2(T)", value: 2 * Math.max(1, attacker.system.tierOfPower ?? 1) }] : []),'), true);
}

/** Both there, the first before the second - indexOf alone passes with the first gone. */
function inOrder(text, first, second) {
  return text.includes(first) && text.includes(second) && (text.indexOf(first) < text.indexOf(second));
}

// --- Arboreal (2): 2 stacks of Sunlight, its price - asked before anything is paid (use-maneuver.mjs `stacksCost`) ---------------------
{
  const file = getTrait("arboreal-second-effect");
  const USE = read("module", "use-maneuver.mjs").replace(/\r\n/g, "\n");
  check("Arboreal (2): a Ki Surge for 2 Sunlight, refused with fewer and nothing paid",
    [file.stacksCost, file.script.includes("arborealSurge();"), source(CHAT, "arborealSurge").includes("sunlight"),
     inOrder(USE, "spends ${Number(costCount) || 1} stacks of ${costName} - ${actor.name} has not got them.", "const notNow = whyNotUsable(actor, maneuver);")],
    ["sunlight 2", true, false, true]);
}

// --- Companion and Researcher don't stack --------------------------------------------------------------------------------------
{
  const purpose = option => traitItem("functional-purpose", 0, { option });
  const both = [purpose("companion"), { ...purpose("researcher"), id: "r1", uuid: "A.r1" }];
  const rolls = attributes => { const model = being("android", both, { attributes }); return [add(model, "strike") / model.baseTierOfPower, add(model, "initiative") / model.baseTierOfPower]; };
  const base = being("android", []);
  const [pe, sc] = [base.attributes.personality.score, base.attributes.scholarship.score];
  check("tied, neither; one higher, its own alone", [rolls({ personality: 30 - pe, scholarship: 30 - sc }), rolls({ personality: 31 - pe, scholarship: 30 - sc }),
    rolls({ personality: 30 - pe, scholarship: 31 - sc })], [[0, 0], [1, 1], [1, 1]]);
}

// --- Counter Elemental: the Favored Element its own Trait chose ----------------------------------------------------------------
{
  const model = being("majin", [traitItem("elemental-assault", 0, { choice: "elementalFire", option: "counter-elemental", optionChoice: "elementalWater" })]);
  const parts = new Function("favoredElement", `${source(CHAT, "favoredParts")}\nreturn favoredParts;`)(() => true);
  const labels = profile => parts({ system: model }, { profile }, "wound").map(part => part.label);
  check("Counter Elemental: 3(T) on the one chosen, on no other Favored Element; the Vulnerability kept",
    [labels("elementalFire"), labels("elementalWind"), parts({ system: model }, { profile: "elementalFire" }, "strike").length, model.effects.slots["vulnerable.elementalWater"]],
    [["Favored Element", "Counter Elemental"], ["Favored Element"], 1, true]);
}

// --- Ferocious Assault (2): below Injured --------------------------------------------------------------------------------------
{
  const block = compile(getTrait("ferocious-assault").script).program.blocks.find(b => b.moment === "hit-opponent");
  check("Ferocious Assault (2): below the Injured Health Threshold, Bruised with Stand Out Animal (3)",
    [Boolean(block), getTrait("ferocious-assault").script.includes('requires (belowThreshold("injured") || (belowThreshold("bruised") && holdsTrait("stand-out-animal"))) && hitThroughBasicAttack;')],
    [true, true]);
}

// --- Need for Revenge (1): an Ally's first Defeat ------------------------------------------------------------------------------
{
  check("Need for Revenge (1): an Ally Defeated again this Combat Encounter gives none",
    [PREDICATES.defeatedFirstTime({ context: { defeatedFirst: true } }), PREDICATES.defeatedFirstTime({ context: { defeatedFirst: false } }),
     compile(getTrait("need-for-revenge").script).errors.length, COMBAT.includes("const by = { defeatedUuid: actor.uuid, defeatedFirst, knockerUuid: knockedBy };")],
    [true, false, 0, true]);
}

// --- Possess: not with what it gives ---------------------------------------------------------------------------------------------
check("Possess: whoever has the Awakening it gives cannot use it", [getTrait("possess").givesAwakening, getTrait("possess").text.includes("If you have the Overtaken Awakening, you cannot use this Special Maneuver."),
  USE.includes('.heldTransformation(actor, getTrait(maneuver.id)?.givesAwakening ?? "");')], ["overtaken", true, true]);
{
  const T = await import(modUrl("transformations.mjs"));
  const has = id => ({ items: [{ id: "t", type: "transformation", sort: 0, system: { transformationId: id } }] });
  check("whoever has the Overtaken Awakening, told by its Item", [T.heldTransformation(has("overtaken"), "overtaken")?.id, T.heldTransformation(has("zenkai"), "overtaken"), T.heldTransformation(has("zenkai"), "")], ["t", null, null]);
  // A Stress Test failed in Enraged and passed again: the Raging taken whole comes back - its Transformation's level, a clocked one, one with neither.
  const clock = { kind: "state", key: "raging", edge: "end", levels: 1 };
  check("States taken whole as a Transformation was left: what its own clock did not give, kept to be put back",
    [T.statesTaken({ states: { raging: 3, mindful: 1 }, timed: [clock] }, { mindful: 1 }, [{ key: "raging", levels: 1 }], "E"), T.statesTaken({ states: { raging: 1 }, timed: [] }, {}, [{ key: "raging", levels: 1 }], "E")],
    [[{ ...clock, takenWith: "E" }, { kind: "state", key: "raging", levels: 1, takenWith: "E", noClock: true }], []]);
}

// --- Power Flare: its Wound Roll before the attacker's -------------------------------------------------------------------------------
{
  // The card a stub: each relay written on it as chat.mjs writes it.
  const play = async ({ pays = true, line = {}, other = "" } = {}) => {
    const log = [], attack = { attackerUuid: "A", result: { targets: [{ uuid: "D", defense: "powerFlare", defenceFoundation: "magic", ...line }] } };
    const own = () => attack.result.targets[0];
    const names = ["game", "maxKiWager", "payEffectKi", "applyHitSpends", "armHitTicks", "flareWound", "fromUuidSync", "requestEdit", "attackSettles", "targetResult", "SCOPE", "ATTACK_FLAG"];
    const answer = new Function(...names, `const flaring = new Set();\n${source(CHAT, "flareClaimed")}\n${source(CHAT, "answerFlare")}\nreturn answerFlare;`)(
      { user: { id: "me" }, users: { get: () => ({ active: true }) } }, () => 12, async (actor, ki) => { log.push(`paid ${ki}`); return pays; }, async () => { log.push("spent"); }, async () => { log.push("ticked"); },
      async (target, attacker, at, mine) => { log.push(`rolled ${mine.defenceFoundation} ${mine.defenceWager} ${mine.concentratedFlare}`); return { total: 30 }; }, uuid => ({ uuid }),
      async (message, edit) => {
        if (edit.type === "flareClaim") own().flareClaim = edit.by ? { by: other || edit.by, at: Date.now() } : null;
        if (edit.type === "flareWager") Object.assign(own(), { flareWagered: true, defenceWager: edit.wager });
        if (edit.type === "flareWound") own().counterWound = edit.counterWound;
      }, async () => {}, (at, uuid) => at?.result?.targets?.find(each => each.uuid === uuid) ?? null, "x", "y");
    const done = await answer({ id: "m", getFlag: () => attack }, attack, { actor: { uuid: "D" }, wager: 9, spends: { flareDouble: true }, triggers: ["t"], entry: { flare: true, own: { ...own() } } });
    return [done, log, own().counterWound?.total ?? null, own().flareWagered ?? false, own().flareClaim ?? null];
  };
  const full = await play();
  check("Power Flare: its Ki Wager paid, what is spent and ticked beside it done, then its Wound Roll made with them",
    full.slice(0, 4), [true, ["paid 9", "spent", "ticked", "rolled magic 9 true"], 30, true]);
  check("its Ki Wager not paid: nothing spent, ticked nor rolled, and free to be answered again", await play({ pays: false }), [false, ["paid 9"], null, false, null]);
  check("answered already, or being answered by whoever else has its window open: nothing paid nor rolled here", [(await play({ line: { flareWagered: true } })).slice(0, 2), (await play({ other: "gm" })).slice(0, 2)],
    [[true, []], [true, []]]);
  check("Saviour's Clash settles won or lost: the attack waits on it",
    inOrder(CHAT, "if (clash.winEffects.saviour) return settleSaviour(", "if (clash.winEffects.exploitOnLoss) {"), true);
  check("not by the picker's Done for one nobody chose for", CHAT.includes("&& !entry.duel && !entry.flare && !picks.has(entry.actor.uuid)"), true);
  check("at once as Apply effects is confirmed, before the rest of the answers are kept; its button Roll Wound",
    [inOrder(CHAT, "if (!await answerFlare(message, attack, choice)) refused.add(choice);", 'await requestEdit(message, { type: "hitPending", uuid: choice.actor.uuid'),
     CHAT.includes('class="dbu-aw-declare">${fromPicker ? "Save" : entry.flare ? "Roll Wound" : "Ready"}</button>')], [true, true]);
  const rows = CHAT.slice(CHAT.indexOf("    ${followUpRows(attack)}\n"), CHAT.indexOf("    ${absorbRow(attack)}"));
  check("the attacker's Wound waits on it and takes it as rolled - made then only where nobody answered; its row above theirs",
    [source(CHAT, "hitAwaits").includes('if ((own.defense === "powerFlare") && (!own.flareWagered || (!own.counterWound && flareClaimed(own)))) return true;'),
     CHAT.includes("const counterWound = own.counterWound ?? (defence.answersWound ? await flareWound(target, attacker, attack, own) : null);"),
     inOrder(rows, "flareRows", 'attackSide("Wound"')], [true, true, true]);
}

// --- The Transformation Maneuver handed over on a card: its own door ------------------------------------------------------------------
{
  const log = [];
  const take = new Function("domainOutOfSequence", "ownOutOfSequence", "requestEdit", "requestActorUpdate", "ui", "game", "SCOPE", "roundKey",
    `${source(CHAT, "takeOneOf")}\nreturn takeOneOf;`)(async () => "unspent", async (actor, id) => { log.push(id); return { id: "card" }; },
    (message, edit) => { log.push(edit.type); }, async (actor, changes) => { log.push(changes); }, { notifications: { warn: () => log.push("warned") } }, { combat: { id: "c1" } }, "dbu-ttrpg", () => "c1:1");
  await take({}, { uuid: "A", name: "A", getFlag: () => "c0" }, { id: "transformation" }, { encounterFlag: "fullPowerStart" });
  await take({}, { uuid: "A", name: "A", getFlag: () => "c1" }, { id: "transformation" }, { encounterFlag: "fullPowerStart" });
  check("offered on a card, the Transformation Maneuver is used - its window, once an Encounter - not merely posted",
    [log, CHAT.includes('if (offer.oneOf || (!offer.ownOutOfSequence && getManeuver(offer.maneuverId ?? "")?.transforms)) {')],
    [["transformation", { "flags.dbu-ttrpg.fullPowerStart": "c1" }, "offerTaken", "warned"], true]);
}

// --- Enhancement Swap ------------------------------------------------------------------------------------------------------------------
{
  const swap = getTrait("enhancement-swap");
  const model = being("earthling", [{ id: "t", uuid: "A.t", type: "talent", name: swap.name, flags: { "dbu-ttrpg": { sourceId: swap.id } }, system: { script: swap.script } }]);
  const offers = [];
  const offer = new Function("requestEdit", "roundKey", "SCOPE", "stub", `${source(CHAT, "enhancementSwap").replace("export ", "")
    .replace('await import("./transformations.mjs")', "stub")}\nreturn enhancementSwap;`)((card, edit) => { offers.push(edit.offer); }, () => "c:1", "dbu-ttrpg",
    { kindOf: file => file.kind, fileOf: item => item.file, intoOpen: (actor, into) => into === "enhancement not:kaioken" });
  const actor = { uuid: "A", name: "A", system: { effects: { slots: model.effects.slots } }, getFlag: () => "c:0" };
  const item = (kind, id) => ({ file: { kind }, system: { transformationId: id } });
  await offer({}, actor, [item("form", "super-saiyan-1")]);
  await offer({}, actor, [item("form", "super-saiyan-1"), item("enhancement", "kaioken")]);
  await offer({}, { ...actor, getFlag: () => "c:1" }, [item("enhancement", "kaioken")]);
  check("Enhancement Swap: a Transformation Talent, compiling; an Enhancement left, another offered on the Revert's card - not for a Form, nor twice a Round",
    [swap.talentCategory, compile(swap.script).errors.length, model.effects.slots["stress.oneMore"], offers.map(each => [each.oneOf.into, each.grants.roundFlag])],
    ["transformation", 0, true, [["enhancement not:kaioken", "enhancementSwapRound"]]]);
  check("(2): 1 more on the Stress Test where it makes it, into an Enhancement, once an Encounter",
    [CHAT.includes("if (await stressHelped(actor, into, roll.total)) return entered();"),
     source(CHAT, "stressOneMore").includes('if (!item || (T.kindOf(T.fileOf(item)) !== "enhancement")) return false;')], [true, true]);
}

// --- Burst Recovery, stacked Stress Tests rounded up ---------------------------------------------------------------------------------
{
  const T = await import(modUrl("transformations.mjs"));
  const enhancement = getTrait("drunken-fist") ? "drunken-fist" : "enraged";
  const run = async (transcended, ki) => {
    const actor = { name: "A", system: { ki }, items: [{ id: "e", type: "transformation", sort: 0, system: { transformationId: enhancement, active: true, transcended } }],
      update: async changes => { actor.system.ki.value = changes["system.ki.value"]; } };
    return [await T.burstRecovery(actor), actor.system.ki.value];
  };
  check("Burst Recovery: half the Maximum Ki Points in a Transcended Enhancement, none past the Maximum, none out of one",
    [await run(true, { value: 10, max: 101 }), await run(true, { value: 80, max: 100 }), await run(false, { value: 10, max: 100 })], [[50, 60], [20, 100], [0, 10]]);
  {
    // Its Ki Points regained answer what regaining them does (`ki-regained`), on whoever is a character of the game.
    const code = fs.readFileSync(path.join(ROOT, "module", "transformations.mjs"), "utf8").replace(/\r\n/g, "\n");
    const told = [];
    const actor = { system: { ki: { value: 10, max: 100 } }, getFlag: () => null, update: async () => {} };
    const own = source(code, "burstRecovery").replace(/await import\([^)]*chat\.mjs[^)]*\)/, "({ answerFor: async (who, moment, context) => { told.push([who === actor, moment, context.regained]); } })");
    await new Function("told", "actor", "transformationsInUse", "transformationItems", "inUse", "kindOf", "fileOf", `${own}\nreturn burstRecovery(actor);`)(told, actor,
      () => [{ system: { transcended: true, active: true } }], () => [{ system: { transcended: true, active: true } }], () => true, () => "enhancement", () => ({}));
    check("... and what regaining Ki Points sets off is answered", told, [[true, "ki-regained", 50]]);
  }
  check("on any Burst Limit used, never in a window's rehearsal", read("module", "effects", "moments-runtime.mjs")
    .includes("if (!actor.dbuRehearsal && spent.some(use => burstLimitBlock(actor, use.sourceId, use))) await (await import(\"../transformations.mjs\")).burstRecovery(actor);"), true);
}

// --- Found by the twenty passes (2026-12-23) -----------------------------------------------------------------------------------------
{
  // A won Deflect with the Wound Roll confirmed already: nothing rolled, nobody else's answer played.
  const rolled = [];
  const run = attack => new Function("owesWound", "fromUuidSync", "playerOf", "game", "targetResults", "woundRoller", "setTimeout", "rollAttackWound", "hitEntries", "applyHitChoice", "requestEdit", "SCOPE", "ATTACK_FLAG", "concludeTurned",
    `const hitClaimed = new Set();\n${source(CHAT, "runHitAnswers")}\nreturn runHitAnswers;`)(at => !(at.interventions ?? []).some(entry => entry.deflected), uuid => ({ uuid }), () => "me", { user: "me", users: {} },
    () => [], () => ({ uuid: "A" }), task => task(), async () => { rolled.push("wound"); }, () => [], async () => {}, async () => { rolled.push("answer"); }, "s", "a", () => { rolled.push("concluded"); })({ id: "m", getFlag: () => attack }, attack);
  run({ woundHeld: true, result: { targets: [] }, interventions: [{ deflected: true }], hitPending: [{ id: "1", uuid: "B" }] });
  const none = [...rolled];
  run({ woundHeld: true, result: { targets: [] }, interventions: [{ deflected: false }], hitPending: [] });
  check("a Deflect won once the Wound is confirmed: no Wound Roll, no other answer, the attack concluded; one lost, the Wound", [none, rolled], [["concluded"], ["concluded", "wound"]]);
  check("a Block's roll and one who steps in are written onto the card as it stands, not over what was spent before",
    [source(CHAT, "blockStage").includes('requestEdit(message, { type: "attackPart", uuid: target.uuid, changes: { block } });'), CHAT.includes('requestEdit(message, { type: "attackPart", intervention: entry });'),
     CHAT.includes('case "attackPart": return queuedEdit(')], [true, true, true]);
  check("a new attack made of another starts with no answers kept and no Wound confirmed", (CHAT.match(/ready: \[\], defences: \[\], interventions: \[\],(?! hitPending: \[\], woundHeld: false, concluded: false, pendingUse: null, overwhelmSpent: 0, concentratedEnds: false, chargesTaken: true)/g) ?? []).length, 0);
  const T = await import(modUrl("transformations.mjs"));
  check("a State had until a Line is left comes back with its mark", T.statesTaken({ states: { "blazing-god": 1 }, timed: [], lines: [{ state: "blazing-god", line: "divine-saiyan" }] }, {}, [], "E", []),
    [{ kind: "state", key: "blazing-god", levels: 1, takenWith: "E", whileLine: "divine-saiyan" }]);
  // Entering a Form with a Linked Enhancement, or leaving the Form one is used beside alone: the Enhancement in use said to leave - counted still.
  const mk = (id, more = {}) => ({ id: `t-${id}`, name: T.transformationFile(id).name, type: "transformation", sort: 0, flags: {}, system: { transformationId: id, grade: 1, mastery: 0, choices: [], ...more } });
  const into = (items, item) => { const actor = { system: {}, items, getFlag: () => undefined }; for (const each of items) each.parent = actor; const worked = T.stressRequirementFor(actor, item); return [worked.requirement, worked.outgoing]; };
  const sign = mk("ultra-instinct-sign"), linked = mk("autonomous-ultra-instinct"), kaioken = mk("kaioken", { active: true });
  const alone = into([kaioken, sign], sign), replaced = into([kaioken, sign, linked], sign);
  check("into a Form with a Linked Enhancement: the one in use leaves, and counts as it did", [alone[1], replaced[1], replaced[0] === alone[0]], [[], ["t-kaioken"], true]);
}

// --- Mecha Mimicry, Homebrew now ----------------------------------------------------------------------------------------------------
{
  const RAC = await import(modUrl("racial.mjs"));
  check("Mecha Mimicry: still there, said to be Homebrew wherever a Factor is named", [RAC.factorName("mecha-mimicry"), RAC.factorName("alternate-upbringing"), RAC.factorName("x")],
    ["Mecha Mimicry (Homebrew)", "Alternate Upbringing", "x"]);
}

// --- Stress Tests: nothing entered at 0 Ki Points ------------------------------------------------------------------------------------
check("the Transformation Maneuver with 0 Ki Points: not refused", source(CHAT, "askTransformation").includes("no Transformation can be entered"), false);
check("the Transformation window: 0 Ki Points said", read("module", "transformation-window.mjs").includes('warns.push("0 Ki Points: no Form nor Enhancement may be entered till you regain some.");'), true);

// --- Cerealian Genes, Weapon Seal --------------------------------------------------------------------------------------------------
check("Cerealian Genes (2): the Short Range Disadvantage open again", [getTrait("cerealian-genes").script.includes("noShortRange"), read("module", "technique.mjs").includes("noShortRange")], [false, false]);
check("Weapon Seal: no Integrated Weapon", CHAT.includes("return weapon && !item.system.integrated && !item.system.crafted.destroyed;"), true);

// --- The third round of passes, and the owner's two answers (2026-12-23) -------------------------------------------------------------
{
  const T = await import(modUrl("transformations.mjs"));
  const make = (...ids) => {
    const items = ids.map((id, n) => ({ id, _id: id, type: "transformation", sort: n, name: T.transformationFile(id).name, system: { transformationId: id, active: true, grade: 1, scales: 0, mastery: 0, choices: [] } }));
    const list = Object.assign(items, { get: id => items.find(each => each.id === id) });
    const set = (target, key, value) => { const parts = key.split("."); const last = parts.pop(); parts.reduce((at, part) => (at[part] ??= {}), target)[last] = value; };
    const actor = { name: "A", uuid: "A", items: list, system: { tierOfPower: 9, states: {}, conditions: {}, timed: [], life: { value: 50, max: 100 }, ki: { value: 50, max: 100 }, effects: { slots: {} } }, flags: {},
      getFlag: (scope, key) => actor.flags[key], setFlag: async (scope, key, value) => { actor.flags[key] = value; },
      update: async changes => { for (const [key, value] of Object.entries(changes)) set(actor, key, value); },
      updateEmbeddedDocuments: async (type, changes) => { for (const { _id, ...rest } of changes) for (const [key, value] of Object.entries(rest)) set(list.get(_id), key, value); } };
    return actor;
  };
  const off = (actor, ...ids) => { for (const id of ids) actor.items.get(id).system.active = false; return actor; };
  const inUse = actor => actor.items.filter(each => each.system.active).map(each => each.id).sort();
  const into = async (actor, id) => {
    const worked = T.stressRequirementFor(actor, actor.items.get(id), {});
    await T.enterTransformation(actor, actor.items.get(id), {});
    return [worked.leaving.slice().sort(), worked.outgoing.slice().sort(), inUse(actor)];
  };
  const SIGN = "ultra-instinct-sign", AUI = "autonomous-ultra-instinct";
  check("another Enhancement in a Linked one's place: the Form Linked to it left too (the owner's), both counted in the Stress Test",
    await into(off(make(SIGN, AUI, "kaioken"), "kaioken"), "kaioken"), [[AUI, SIGN].sort(), [AUI, SIGN].sort(), ["kaioken"]]);
  check("an Evolved Stage Linked to it: that alone, its Form stays",
    await into(off(make("super-saiyan-1", "dark-ki-unleashed", "dark-ki", "kaioken"), "kaioken"), "kaioken"),
    [["dark-ki", "dark-ki-unleashed"], ["dark-ki", "dark-ki-unleashed"], ["kaioken", "super-saiyan-1"]]);
  check("not Linked: the Form stays, as ever", await into(off(make("super-saiyan-1", "enraged", "kaioken"), "kaioken"), "kaioken"), [["enraged"], ["enraged"], ["kaioken", "super-saiyan-1"]]);
  const alone = off(make(SIGN, AUI), SIGN, AUI);
  check("a Linked Enhancement not yet in use is not counted as its Form is entered (the owner's), and comes in with it",
    [T.stressRequirementFor(alone, alone.items.get(SIGN), {}).rows.some(row => row.label.includes("Autonomous")), (await into(alone, SIGN))[2]], [false, [AUI, SIGN].sort()]);

  // New Level of Power: a Form and its Evolved Stages are one Transformation (the owner's, 2026-12-24).
  const passes = (level, start, id, stages = []) => {
    const actor = off(make(...new Set([...start, id, ...stages])), ...[id, ...stages].filter(each => !start.includes(each)));
    actor.items.get(level).system.newLevel = true;
    return T.stressRequirementFor(actor, actor.items.get(id), { stages: stages.map(each => actor.items.get(each)) }).automatic;
  };
  const SS = "super-saiyan-1", UN = "dark-ki-unleashed";
  check("New Level of Power passes: its Form alone, with its Evolved Stage at once, the Stage on the Form in use, the Form from another; the Stage's own for both",
    [passes(SS, [], SS), passes(SS, [], SS, [UN]), passes(SS, [SS], UN), passes(SS, [SIGN], SS), passes(UN, [], SS, [UN])], [true, true, true, true, true]);
  check("... not in conjunction with an Enhancement, either way", [passes(SS, ["kaioken"], SS), passes("kaioken", [SS], "kaioken"), passes("kaioken", [], "kaioken"), passes("enraged", ["kaioken"], "enraged")], [false, false, true, false]);
  const staying = (level, ...ids) => { const actor = make(...ids); actor.items.get(level).system.newLevel = true; return T.stressRequirementInUse(actor).automatic; };
  const doubled = (level, ...ids) => { const actor = make(...ids); actor.items.get(level).system.newLevel = true; return T.formDoubled(actor); };
  check("... Legend Realized doubled by any of them, a Stage entered on the Form in use too; not by an Enhancement's", [doubled(SS, SS), doubled(SS, SS, UN), doubled(UN, SS, UN), doubled("kaioken", SS, "kaioken"), T.formDoubled(make(SS, UN)),
    CHAT.includes("await legendRealizedByForm(actor, into.name, item, { double: Boolean(item) && T.formDoubled(actor),")], [true, true, true, false, false, true]);
  check("... and to remain in it", [staying(SS, SS, UN), staying(SS, SS, "kaioken"), CHAT.includes("worked.natural || worked.automatic) return true;")], [true, false, true]);

  // What leaving cost, given back where a Stress Test is rerolled into a pass.
  const names = ["SCOPE", "setCondition"];
  const code = ["leavingLedger", "leavingCost", "giveBackLeaving"].map(name => source(CHAT, name)).join("\n").replace(/const \{ setCondition \} = await import\([^)]*\);/, "");
  const ledger = new Function(...names, `const LEAVING_OWED = ["paymentOnLeave", "lossOnLeave", "conditionsOnLeave"], GIVEN_BACK = {}, crossingBefore = () => "before", crossingBack = async (actor, was) => { actor.crossedBack = was; };\n${code}\nreturn { leavingLedger, leavingCost, giveBackLeaving };`)("dbu-ttrpg",
    async (actor, key, count) => { actor.system.conditions[key] = count; });
  const paid = async owed => {
    const actor = make("kaioken");
    actor.flags["dbu-ttrpg"] = actor.flags;
    actor.flags.lossOnLeave = [{ id: "x", part: 4 }];
    actor.system.conditions = { drained: 1 };
    const before = ledger.leavingLedger(actor);
    actor.system.life.value = 25; actor.system.ki.value = 25; actor.flags.lossOnLeave = [];
    Object.assign(actor.system.conditions, { drained: 2, impediment: 1 });
    await ledger.giveBackLeaving(actor, ledger.leavingCost(before, actor), { owed });
    if (actor.crossedBack !== "before") return "what it did going down through a Health Threshold kept";
    return [actor.system.life.value, actor.system.ki.value, actor.system.conditions, actor.flags.lossOnLeave.length];
  };
  check("what leaving a Transformation cost is given back, and owed again where it is in use again - not where it was never entered",
    [await paid(true), await paid(false)], [[50, 50, { drained: 1, impediment: 0 }, 1], [50, 50, { drained: 1, impediment: 0 }, 0]]);
  // A Stress Test turned round again and again, by the real Transformations: as if never entered, then failed as any.
  const steps = async (start, target, turns) => {
    const actor = off(make(...new Set([...start, target])), ...(start.includes(target) ? [] : [target]));
    for (const item of actor.items) item.update = async changes => actor.updateEmbeddedDocuments("Item", [{ _id: item.id, ...changes }]);
    const conditions = { setCondition: async (who, key, count) => { who.system.conditions[key] = count; }, kiMultipliedNow: () => false };
    const body = ["leavingLedger", "leavingCost", "leaveKept", "putBack", "giveBackLeaving", "unsettleStress", "enteredRecord", "stressTestFailed"].map(name => source(CHAT, name)).join("\n")
      .replace(/await import\("\.\/transformations\.mjs"\)/g, "TF").replace(/await import\("\.\/conditions\.mjs"\)/g, "conditions");
    const run = new Function("SCOPE", "TF", "conditions", "fromUuidSync", `const KINDS = {}, clockOff = async () => {}, untilNextTurnEnds = async (actor, key) => conditions.setCondition(actor, key, 1); const LEAVING_OWED = ["paymentOnLeave", "lossOnLeave", "conditionsOnLeave"], GIVEN_BACK = {}, crossingBefore = () => "before", crossingBack = async (actor, was) => { actor.crossedBack = was; };\n${body}\nreturn { unsettleStress, enteredRecord, stressTestFailed };`)(
      "dbu-ttrpg", T, conditions, () => actor);
    const seen = [];
    let done = null;
    for (const pass of turns) {
      if (done) await run.unsettleStress({ actorUuid: "A", kind: "enter", into: { itemId: target }, done });
      const wasExhausted = (actor.system.conditions["stress-exhaustion"] ?? 0) > 0;
      if (pass) done = { success: true, ...(await run.enteredRecord(actor, target, () => T.enterTransformation(actor, actor.items.get(target), {}))).done };
      else { const kept = {}; await run.stressTestFailed(actor, actor.items.get(target), kept); done = { success: false, wasExhausted, ...kept }; }
      seen.push([...inUse(actor), actor.system.conditions["stress-exhaustion"] ? "exhausted" : "", actor.system.conditions.impediment ? "impediment" : ""].filter(Boolean).join(" "));
    }
    return seen;
  };
  for (const [name, start, target] of [["Ultra Instinct Sign into True Ultra Instinct", [SIGN, AUI], "true-ultra-instinct"], ["Super Saiyan into Kaioken", ["super-saiyan-1"], "kaioken"],
    ["Ultra Instinct Sign into Kaioken", [SIGN, AUI], "kaioken"], ["Dark Ki: Unleashed", ["super-saiyan-1"], "dark-ki"]]) {
    const passed = (await steps(start, target, [true]))[0], failed = (await steps(start, target, [false]))[0];
    check(`${name}: a Stress Test turned round however many times ends as one made so at once`,
      [passed === failed, await steps(start, target, [true, false, true, false]), await steps(start, target, [false, true, false, true])], [false, [passed, failed, passed, failed], [failed, passed, failed, passed]]);
  }

  // Overwhelm once an attack, whether its Strike missed first or not.
  const spends = [];
  const flags = {};
  const message = { id: "m", getFlag: (scope, key) => flags[key] };
  const spend = new Function("fromUuidSync", "requestEdit", "SCOPE", "requestActorUpdate", "answerFor", "load", `const OVERWHELM_GONE = new Set();\n${source(CHAT, "spendOverwhelm").replace(/await import\(([^)]*)\)/g, "load")}\nreturn spendOverwhelm;`)(
    uuid => ({ uuid }), async (card, edit) => { flags[edit.key] = true; }, "s", async () => { spends.push("spent"); }, async () => {}, { replaceObject: each => each, freeStacks: () => 5, stacksTaken: () => ({}) });
  const attack = { attackerUuid: "A", overwhelmSpent: 2 };
  await spend(attack, message);
  await spend(attack, message);
  check("Overwhelm: a Strike that missed everybody took it, the Strike again's Wound Roll does not again", [spends.length, flags.overwhelmGone], [1, true]);

  // An attack turned aside before its Wound Roll was confirmed is concluded; one that never hit was already.
  const turned = (held, owed, mark, again = []) => {
    const log = [];
    new Function("owesWound", "concludeTurned", "SCOPE", "targetResults", "woundRoller", "playerOf", "game", "hitClaimed", "message", "attack", "strikeAgainOffers", "fromUuidSync", "frozenTurnOf", "deflection", `${source(CHAT, "strikeAgainOpen")}\n${source(CHAT, "turnedAside")}\n${source(CHAT, "runHitAnswers")}\nrunHitAnswers(message, attack);`)(
      () => owed, () => { log.push("concluded"); }, "s", () => [], () => null, () => null, { user: {}, combat: { started: true } }, new Set(), { id: "m", getFlag: (scope, key) => (key === "woundOwed") && mark }, { attackerUuid: "A", result: { targets: [] }, woundHeld: held }, () => again, uuid => ({ uuid }), () => null, () => null);
    return log.length;
  };
  check("turned aside before it was confirmed: concluded; still owed, never hit, or its attacker may Strike again: not", [turned(false, false, true), turned(false, false, true, [{ blocked: "used" }]),
    turned(false, true, true), turned(false, false, undefined), turned(false, false, true, [{}]), turned(true, false, true)], [1, 1, 0, 0, 0, 1]);

  // A Moment of somebody this client may not write, answered on theirs.
  const fired = async (isOwner, reply) => {
    const asked = [];
    const player = { query: async (name, data) => { asked.push([name, data.moment]); if (reply === "gone") throw new Error("gone"); return reply; } };
    const run = new Function("playerOf", "game", "MOMENT_QUERY", "console", "load", `${source(CHAT, "firedFor").replace(/await import\([^)]*\)/, "load")}\nreturn firedFor;`)(
      () => player, { user: {} }, "q", { warn: () => {} }, { fireMoment: async () => { asked.push("here"); return { fired: 1 }; } });
    return [await run({ isOwner, uuid: "B", name: "B" }, "lucky-higher"), asked];
  };
  check("an Ally's Lucky: its Chance on their client, the reroll never lost for it", [await fired(true), await fired(false, 1), await fired(false, "gone")],
    [[1, ["here"]], [1, [["q", "lucky-higher"]]], [0, [["q", "lucky-higher"]]]]);
  check("... asked where Foundry asks a client", read("module", "dbu-ttrpg.mjs").includes('CONFIG.queries["dbu-ttrpg.fireMoment"] = async ({ actorUuid, moment }) => {'), true);
}
{
  // Defeated: every Form and Enhancement left, every State but Dead.
  const left = [], states = { raging: 2, dead: 1, superior: 0 };
  const run = new Function("setState", "load", `${source(read("module", "conditions.mjs").replace(/\r\n/g, "\n"), "leaveAllOnDefeat").replace(/await import\([^)]*\)/, "load")}\nreturn leaveAllOnDefeat;`)(
    async (actor, key) => { left.push(key); }, { transformationsInUse: () => [{ id: "f", kind: "form" }, { id: "e", kind: "enhancement" }, { id: "a", kind: "awakening" }], fileOf: item => item, kindOf: file => file.kind,
      leaveTransformations: async (actor, ids) => { left.push(...ids); } });
  await run({ system: { states } });
  check("Defeated: every Form and Enhancement left, no Awakening, every State but Dead", left, ["f", "e", "raging"]);
  // Power Flare: against the Wound as it is against them.
  const beats = new Function(`${source(CHAT, "flareBeats")}\nreturn flareBeats;`)();
  check("Power Flare beats the Wound Roll with what is on it against them alone", [beats({ total: 35 }, { total: 40 }, -10), beats({ total: 43 }, { total: 40 }, 6), beats({ total: 41 }, { total: 40 }), beats({ total: 40 }, { total: 40 }), beats(null, { total: 1 })],
    [true, false, true, false, false]);
  check("... everywhere it is asked", /counterWound\.total > wound\.total\)/.test(CHAT), false);
  // Uses marked with no Combat running.
  const COMBAT = read("module", "combat.mjs").replace(/\r\n/g, "\n");
  const loose = new Function("unset", `${source(COMBAT, "looseUses")}\nreturn looseUses;`)(path => ({ [path]: "gone" }));
  const actor = { flags: { "dbu-ttrpg": { a: "none:0", b: { round: "none:0", n: 2 }, c: "none", d: { encounter: "none", round: "none:0", count: 1 }, e: "abc", f: ["none"], g: { until: "none" }, h: "abc:3",
    i: { x: "none:0", y: "abc:1", z: { round: "none:0" } }, j: { combatId: "none", uuids: ["A"] }, k: "none-0", honorboundDefeat: "none:1", l: [{ uuid: "A", combatId: "none" }, { uuid: "B", combatId: "abc" }], desperation: { die: "none", take: "none:0" }, m: { over: { won: "none:0", lost: "abc:2" }, kind: { until: "none" } } } } };
  const short = changes => Object.entries(changes).map(([path, value]) => `${path.replace("flags.dbu-ttrpg.", "")}${value === "gone" ? "" : "=" + JSON.stringify(value)}`);
  check("out of a Combat: New Round gives back once a Round and keeps what is counted for the Encounter; the Encounter's end both, nothing else",
    [short(loose({ flags: { "dbu-ttrpg": { ...actor.flags["dbu-ttrpg"], honorboundDefeat: "none:0", angelicGuardDown: "none:0" } } })), short(loose(actor, { encounter: true }))], [["a", "b", 'd.round=""', "i.x", "i.z", "k", "desperation.take", "m.over.won"],
      ["a", "b", "c", "d", "i.x", "i.z", "j", "k", "honorboundDefeat", 'l=[{"uuid":"B","combatId":"abc"}]', "desperation.die", "desperation.take", "m.over.won"]]);
  check("... after what reads its own", inOrder(source(COMBAT, "endEncounterFor"), '"allOutUntil"', "looseUses(actor, { encounter: true })"), true);
  // Damage still to come: worked out, some, not applied.
  const come = new Function(`${source(CHAT, "damageToCome")}\nreturn damageToCome;`)();
  const line = (uuid, damage, applied = false) => ({ uuid, damage, applied });
  const of = (...targets) => ({ result: { targets } });
  check("a held Defeat waits on Damage still to be taken alone: not on one missed, nor hit for none", [come(of(line("A", 9), line("B", null)), "A"), come(of(line("A", 9), line("B", 4)), "A"), come(of(line("A", 0))), come(of(line("A", 9, true))),
    come({ ...of(line("A", 0)), interventions: [{ outcome: { damage: 12 } }] }), come({ ...of(line("A", 0)), interventions: [{ outcome: { damage: 0, spill: { damage: 3 } } }] }), come({ ...of(line("A", 0)), interventions: [{ outcome: { damage: 12, applied: true } }] })],
    [false, true, false, false, true, true, false]);
  // A Strike against one of those it reaches: what is on it against them, and the distance, kept whoever rolls again.
  const worth = new Function(`${source(CHAT, "strikeAgainst")}\nreturn strikeAgainst;`)();
  check("a Strike rolled again is worth what the first was against them: Lock On in, the distance off, a Technique Block nothing",
    [worth({}, 20, { analysis: 4, longRange: 0 }), worth({}, 20, { longRange: 5 }), worth({ techniqueBlocked: true }, 20, {}), worth({}, 3, { longRange: 5 }), (CHAT.match(/\.total - \((?:Number\()?own\.longRange/g) ?? []).length], [24, 15, 0, 0, 0]);
  // One made anew: the first's dice for some of them alone not again; its line its own from then on.
  const anew = new Function(`${source(CHAT, "strikeAgainst")}\n${source(CHAT, "strikeWorth")}\n${source(CHAT, "struckAgain")}\n${source(CHAT, "keptOff")}\n${source(CHAT, "rowsOnStrike")}\nreturn { strikeWorth, struckAgain, keptOff, rowsOnStrike };`)();
  const branded = { analysis: 9, apartDice: 5, longRange: 2, answer: { total: 25 }, analysisRows: [{ label: "Lock On", value: 4 }, { label: "Terror", value: 5, apart: true }] };
  const struck = anew.struckAgain({}, branded, 24);
  check("a Strike made anew: Lock On on it, Terror's dice not twice; hit, its line keeps it whatever the first is rerolled to",
    [struck.hit, struck.against, anew.rowsOnStrike({ ...branded, ...struck.line }).length, anew.rowsOnStrike(branded).length, anew.strikeWorth({}, { total: 3 }, { ...branded, ...struck.line }), anew.strikeWorth({}, { total: 20 }, branded), anew.struckAgain({}, { ...branded, evades: true }, 99).hit],
    [true, 26, 1, 2, 26, 27, false]);
  check("kept off by an effect: no Strike's to undo", [anew.keptOff({ notHit: "done" }), anew.keptOff({ evades: true }), anew.keptOff({ saviour: { won: true } }), anew.keptOff({}), anew.keptOff(undefined)], [true, true, true, false, false]);
  check("dodged after all, the first Strike is rolled again as any; a defence made again takes no Power Flare with it", [CHAT.includes("if (isAttacker && own.restruck && own.hit) continue;"), CHAT.includes("if (own.restruck && own.hit) continue;"),
    source(CHAT, "redefendWith").includes("counterWound: null, flareWagered: false, flareClaim: null")], [true, true, true]);
  check("... whoever settles it again", (CHAT.match(/keptOff\(own\) \? false/g) ?? []).length, 2);
  // Desperate Transformation's bonus, then what lifts one just short.
  const help = async (total, two, one) => {
    const asked = [];
    const run = new Function("stressLifeForTwo", "stressOneMore", `${source(CHAT, "stressHelped")}\nreturn stressHelped;`)(async () => { asked.push("two"); return two; }, async () => { asked.push("one"); return one; });
    return [await run({}, { requirement: 20 }, total), asked];
  };
  check("a Stress Test just short: Unstoppable Legend's 2 within 2, Enhancement Swap's 1 within 1", [await help(17, true, true), await help(18, false, true), await help(19, false, true)], [[false, []], [false, ["two"]], [true, ["two", "one"]]]);
  check("... after Desperate Transformation's too", CHAT.includes("if (into.lifted && await stressHelped(actor, into, roll.total + into.lifted)) return entered();"), true);
  check("a Power Duel's Shaken is not a Signature Technique's alone", CHAT.includes("  if (attacker && attack.powerDuel && !own.duelShaken) await powerDuelShaken(attacker, target);\n"), true);
  const need = new Function("CLASH_FLAG", "SCOPE", "ATTACK_FLAG", "targetResult", "targetResults", `${source(CHAT, "strikeAgainst")}\n${source(CHAT, "strikeWorth")}\n${source(CHAT, "rerollNeed")}\nreturn rerollNeed;`)("c", "s", "a", (attack, uuid) => attack.result.targets.find(each => each.uuid === uuid),
    attack => attack.result.targets.map(own => ({ uuid: own.uuid, own })));
  const card = { getFlag: (scope, key) => (key === "a") ? { attackerUuid: "Z", result: { wound: { total: 25 }, targets: [{ uuid: "A", woundBonus: 10, counterWound: { total: 30 } }] } } : null };
  check("a Reroll says what it needs with what is on the Wound Roll against them: the one who flared, and the attacker", [need(card, { uuid: "A", stage: "wound" }), need(card, { uuid: "Z", stage: "wound" }),
    need({ getFlag: (scope, key) => (key === "a") ? { attackerUuid: "Z", result: { wound: { total: 20 }, targets: [{ uuid: "A", counterWound: { total: 12 } }, { uuid: "B", counterWound: { total: 30 } }] } } : null }, { uuid: "Z", stage: "wound" })],
    [36, 20, 30]);
  // Grappling: at least one of the targets.
  const { whyNotTechniqueAgainst } = await import(modUrl("technique-use.mjs"));
  const holder = { name: "S", items: [], system: { grapple: { role: "grappler", partner: "A" }, effects: { slots: {} } } }, bomb = { name: "Bomb", advantages: ["grappling"], featureChoices: {} };
  const against = (target, among) => whyNotTechniqueAgainst(holder, bomb, { uuid: target, name: target, system: {} }, { among: among.map(uuid => ({ uuid })) });
  check("Grappling: one of the targets Grappled is enough, none is not", [against("B", ["A", "B"]), Boolean(against("B", ["B"]))], ["", true]);
}
{
  // Survivor (6): below 0, down to its least, and Defeated there - by whatever takes Life Points.
  const down = new Function(`${source(CHAT, "lifeToDefeat")}\nreturn lifeToDefeat;`)();
  const at = (value, min) => down({ system: { life: { value, min } } });
  check("what Defeats takes them to 0, or to their least below it", [at(40, 0), at(40, -25), at(-5, -25), at(-25, -25)], [40, 65, 20, 0]);
  check("no Life Points written floored at 0 where their least may be below it", (CHAT.match(/"system\.life\.value": Math\.max\(0,|: Math\.max\(0, settled\)|: Math\.max\(0, left\)/g) ?? []), []);
}
{
  // Concluding an attack charges once: the Strike again concludes it again.
  const seen = [], flags = {};
  const names = [...new Set([...source(CHAT, "frozenTurnAfterAttack").matchAll(/(?:await |^\s+)([a-zA-Z]+)\(/gm)].map(match => match[1]))].filter(name => !["if", "import", "frozenTurnAfterAttack", "owesWound", "damageToCome", "strikeAgainOpen"].includes(name));
  const stubs = Object.fromEntries(names.map(name => [name, name === "requestEdit" ? async (card, edit) => { flags[edit.key] = true; }
    : name === "attackDurationEnds" ? async attack => { seen.push(attack.niceFatigue); } : name === "multiTypeSwitch" ? async () => { seen.push("switch"); } : async () => {}]));
  const run = new Function(...names, "fromUuidSync", "SCOPE", "ATTACK_FLAG", "frozenTurnOf", "attackTargets", "owesWound", "damageToCome", "strikeAgainOpen", "game", `const CHARGED = new Set();\n${source(CHAT, "frozenTurnAfterAttack")}\nreturn frozenTurnAfterAttack;`)(
    ...names.map(name => stubs[name]), () => ({ isOwner: true }), "s", "attack", () => null, () => [], () => true, () => false, () => false, {});
  const card = { id: "m", getFlag: (scope, key) => flags[key] };
  await run({ niceFatigue: 1 }, card);
  await run({ niceFatigue: 1 }, card);
  await run({ niceFatigue: 1, chargesTaken: true }, { id: "n", getFlag: () => undefined });
  check("Focus Fatigue, Tension...: once an attack, none for one made of another", seen, [1, "switch", 0, 0]);
}
{
  // The Saibamen's Techniques brought up to the list: as the list was, not as a player left them.
  const { refreshTraitScripts } = await import(modUrl("race-traits.mjs"));
  const { grantedTechniqueItems, FORMER_TECHNIQUES } = await import(modUrl("full-power.mjs"));
  const run = async edit => {
    const biology = { id: "bio", type: "racial", flags: { "dbu-ttrpg": { sourceId: "seedling-biology" } }, system: { script: getTrait("seedling-biology").script, text: getTrait("seedling-biology").text } };
    const spit = { id: "spit", ...structuredClone(grantedTechniqueItems("saibaman", "bio").find(each => each.name === "Acid Spit")) };
    const was = FORMER_TECHNIQUES.find(each => each.name === "Acid Spit");
    Object.assign(spit.system.signature, { profile: was.profile, features: was.features.map(([id, ranks]) => ({ id, ranks, choice: "" })) });
    edit(spit);
    const done = [];
    const items = Object.assign([biology, spit], { get: id => [biology, spit].find(each => each.id === id) });
    await refreshTraitScripts({ items, system: {}, getFlag: () => null, deleteEmbeddedDocuments: async () => {}, updateEmbeddedDocuments: async (type, changes) => { done.push(...changes); } });
    const change = done.find(each => each._id === "spit");
    return change ? [change["system.signature.profile"], change["system.script"].includes("mine;")] : null;
  };
  check("Acid Spit as the former list had it: the new one, what was written by hand in its Effects kept; edited: left alone",
    [await run(spit => { spit.system.script = "mine;"; }), await run(spit => { spit.system.signature.features.push({ id: "homing", ranks: 1, choice: "" }); })], [["wave", true], null]);
}
{
  // "All of your remaining Actions": Free Flowing Stance's own, and a Unique Ability's.
  const USE = read("module", "use-maneuver.mjs").replace(/\r\n/g, "\n");
  const line = USE.match(/spendsAllActions: (Boolean\(item\.system\.spendsAllActions\)[^\n]*),\n/)?.[1] ?? "null";
  const of = system => new Function("item", `return ${line};`)({ system });
  check("all your Actions taken: a Maneuver that says so itself, a Unique Ability's, no other", [of({ spendsAllActions: true }), of({ unique: { spendsAllActions: true } }), of({ unique: {} })], [true, true, false]);
  // Need for Revenge (1): the first Defeat of a Combat Encounter alone, kept on whoever was Defeated.
  const COMBAT = read("module", "combat.mjs").replace(/\r\n/g, "\n");
  const at = COMBAT.indexOf('const encounter = game.combat?.id ?? "";', COMBAT.indexOf("Need for Revenge (1)'s."));
  const lines = COMBAT.slice(at, COMBAT.indexOf("for (const ally of allies.values()) {", at));
  const kept = {};
  const actor = { getFlag: (scope, key) => kept[key], setFlag: async (scope, key, value) => { kept[key] = value; } };
  const defeat = id => new Function("game", "actor", `return (async () => { ${lines} return defeatedFirst; })();`)({ combat: id ? { id } : null }, actor);
  check("an Ally's first Defeat: once a Combat Encounter, each out of one", [await defeat("e1"), await defeat("e1"), await defeat("e2"), await defeat(""), await defeat("")], [true, false, true, true, true]);
  // A Defeat held for an attack: told as it begins, not as the Life Points go.
  const told = [];
  const release = new Function("beginDefeat", "tellDefeat", `${source(COMBAT, "releaseFinalChance").replace("export ", "")}\nreturn releaseFinalChance;`)(async () => { told.push("begun"); }, async () => { told.push("told"); });
  const holder = defeated => ({ system: { defeated }, getFlag: () => "m", unsetFlag: async () => { told.push("freed"); } });
  await release(holder(true));
  await release(holder(false));
  check("a held Defeat: told to their Allies as it begins; back above their least by then, nothing", [told, COMBAT.includes('if (now && !options.dbuDefeatHeld) await tellDefeat(actor, options.dbuKnockedBy ?? "");')], [["freed", "told", "begun", "freed"], true]);
  check("an attack turned aside is concluded as its maker goes on to a Maneuver they may use", inOrder(USE, "if (!outOfSequence && !canAffordActions(actor, maneuver)) return false;", "concludeLeftOf(actor, {")
    && inOrder(USE, "concludeLeftOf(actor, {", "if (maneuver.godFinisher && !maneuver.signature) {"), true);
  check("Transcended ticked on the sheet while in use puts by what it does as it is entered",
    read("module", "sheets", "actor-character-sheet.mjs").includes("if (recast) updates.push(...(inUseChanges(transformationItems(this.actor), item, true, { transcended: on }) ?? []));"), true);
}

console.log(failed ? `\n${failed} failing` : "\nall good");
process.exit(failed ? 1 : 0);
