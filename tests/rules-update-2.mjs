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

// --- Arboreal (2): 2 stacks of Sunlight ----------------------------------------------------------------------------------------
{
  const run = async held => {
    const log = [];
    const surge = new Function("ui", "setResource", "takeSurge", "stub", `${source(CHAT, "arborealSurge")
      .replace('(await import("./effects/moments-runtime.mjs")).UNSPENT', "stub")}\nreturn arborealSurge;`)(
      { notifications: { warn: () => log.push("warned") } }, async (actor, key, n) => log.push(`${key}=${n}`), async () => { log.push("surge"); return true; }, "unspent");
    await surge({ name: "A", system: { resources: { sunlight: { stacks: held } } } });
    return log;
  };
  check("Arboreal (2): a Ki Surge for 2 Sunlight, refused with fewer", [await run(0), await run(1), await run(2)], [["warned"], ["warned"], ["sunlight=0", "surge"]]);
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
     compile(getTrait("need-for-revenge").script).errors.length, COMBAT.includes("const by = { defeatedUuid: actor.uuid, defeatedFirst, knockerUuid: options.dbuKnockedBy ?? \"\" };")],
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
    CHAT.indexOf("if (clash.winEffects.saviour) return settleSaviour(") < CHAT.indexOf("if (clash.winEffects.exploitOnLoss) {"), true);
  check("not by the picker's Done for one nobody chose for", CHAT.includes("&& !entry.duel && !entry.flare && !picks.has(entry.actor.uuid)"), true);
  check("at once as Apply effects is confirmed, before the rest of the answers are kept; its button Roll Wound",
    [CHAT.indexOf("if (!await answerFlare(message, attack, choice)) refused.add(choice);") < CHAT.indexOf('await requestEdit(message, { type: "hitPending", uuid: choice.actor.uuid'),
     CHAT.includes('class="dbu-aw-declare">${fromPicker ? "Save" : entry.flare ? "Roll Wound" : "Ready"}</button>')], [true, true]);
  const rows = CHAT.slice(CHAT.indexOf("    ${followUpRows(attack)}\n"), CHAT.indexOf("    ${absorbRow(attack)}"));
  check("the attacker's Wound waits on it and takes it as rolled - made then only where nobody answered; its row above theirs",
    [source(CHAT, "hitAwaits").includes('if ((own.defense === "powerFlare") && (!own.flareWagered || (!own.counterWound && flareClaimed(own)))) return true;'),
     CHAT.includes("const counterWound = own.counterWound ?? (defence.answersWound ? await flareWound(target, attacker, attack, own) : null);"),
     rows.indexOf("flareRows") < rows.indexOf('attackSide("Wound"')], [true, true, true]);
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
    [CHAT.includes("if ((roll.total + 1 >= into.requirement) && await stressOneMore(actor, into)) return entered();"),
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
     CHAT.includes('case "attackPart": {')], [true, true, true]);
  check("a new attack made of another starts with no answers kept and no Wound confirmed", (CHAT.match(/ready: \[\], defences: \[\], interventions: \[\],(?! hitPending: \[\], woundHeld: false, concluded: false, pendingUse: null, overwhelmSpent: 0, concentratedEnds: false)/g) ?? []).length, 0);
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
check("the Transformation window: 0 Ki Points said", read("module", "transformation-window.mjs").includes('warns.push("0 Ki Points: no Form nor Enhancement may be entered till you regain some.");'), true);

// --- Cerealian Genes, Weapon Seal --------------------------------------------------------------------------------------------------
check("Cerealian Genes (2): the Short Range Disadvantage open again", [getTrait("cerealian-genes").script.includes("noShortRange"), read("module", "technique.mjs").includes("noShortRange")], [false, false]);
check("Weapon Seal: no Integrated Weapon", CHAT.includes("return weapon && !item.system.integrated && !item.system.crafted.destroyed;"), true);

console.log(failed ? `\n${failed} failing` : "\nall good");
process.exit(failed ? 1 : 0);
