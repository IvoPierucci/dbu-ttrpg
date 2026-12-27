// The errors found by playing fights with this system's own code outside Foundry (the owners' report, 2026-12-25): what each one was, held here so
// that none comes back. What an area's own harness already looks at is there; this is the rest.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const appUrl = p => pathToFileURL(path.join(APP, p)).href;
const modUrl = p => pathToFileURL(path.join(ROOT, "module", p)).href;
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const CHAT = read("module", "chat.mjs"), USE = read("module", "use-maneuver.mjs"), MAN = read("module", "maneuvers.mjs"), COMBAT = read("module", "combat.mjs");

globalThis.CONST = {};
globalThis.foundry = {};
await import(appUrl("common/primitives/_module.mjs"));
globalThis.foundry.utils = { ...await import(appUrl("common/utils/_module.mjs")) };
globalThis.foundry.data = { ...await import(appUrl("common/data/_module.mjs")) };
globalThis.foundry.data.operators = { ForcedReplacement: { create: value => value } };
globalThis.foundry.abstract = { DataModel: class {}, TypeDataModel: class {} };
globalThis.ui = { notifications: { warn: () => {}, error: () => {}, info: () => {} } };
globalThis.game = { combat: null, user: {} };
globalThis.Handlebars = { escapeExpression: each => String(each) };

let failed = 0;
function check(what, got, wanted) {
  const same = JSON.stringify(got) === JSON.stringify(wanted);
  if (!same) failed++;
  console.log(`${same ? "ok   " : "FAIL "} ${what}${same ? "" : `\n        expected ${JSON.stringify(wanted)}\n        got      ${JSON.stringify(got)}`}`);
}
/** A function of chat.mjs, its own text. */
const source = name => {
  const at = CHAT.search(new RegExp(`^(export )?(async )?function ${name}\\(`, "m"));
  return CHAT.slice(at, CHAT.indexOf("\n}\n", at) + 3).replace(/^export /, "");
};

// A window's Base Die is the one rolled: twice, the highest kept, where an effect says so (Willpower (2), Critical Wound (1)).
{
  const die = new Function("DBUCharacterData", `${source("baseDieFormula")}; return baseDieFormula;`)({ BASE_DIE: "1d10" });
  const holder = { system: { effects: { slots: { "save.baseDieTwice": true } } } };
  check("a window shows the Base Die as it is rolled: 2d10kh for a Saving Throw with Willpower, 1d10 for the rest",
    [die(holder, "save"), die(holder, "strike"), die({}, "save"),
     /base: DBUCharacterData\.BASE_DIE,\s+dice: combatDiceGroups\(/.test(CHAT), CHAT.includes('baseDieFormula(actor, (kind.family === "save") ? "save"')],
    ["2d10kh", "1d10", "1d10", false, true]);
}

const { parseScript, compile } = await import(modUrl("effects/parser.mjs"));
const blocks = (...parts) => {
  const text = read("traits", ...parts);
  return compile(text.slice(text.indexOf("\n---") + 4)).program.blocks;
};
const { changesWound, chosenAsItHappens, dodgeOnly } = await import(modUrl("effects/registry.mjs"));
const { fromOutcome, withoutOutcome } = await import(modUrl("breakdown.mjs"));

// --- "When making any Combat Roll": the Wound Roll too.
const combatRoll = (...parts) => blocks(...parts).find(block => block.moment === "combat-roll");
check("any Combat Roll's effects are offered on the Wound Roll - not a Dodge's, nor a Strike or Dodge's alone",
  [["talents", "power-of-the-z-warrior.dbu"], ["races", "bio-android", "artificial-warrior.dbu"], ["races", "android", "technological-being", "enhanced-reflexes.dbu"],
    ["races", "angel", "lingering-instincts.dbu"]].map(parts => changesWound(combatRoll(...parts))), [true, true, false, false]);
check("... a Dodge's still known for one", dodgeOnly(combatRoll("races", "android", "technological-being", "enhanced-reflexes.dbu")), true);
check("... in the Wound's window, none where the Wound was recorded and is not rolled",
  /if \(!Number\.isFinite\(attack\.fixedWound\)\) \{\n    triggers\.push\(\.\.\.triggersFor\(attacker, \["combat-roll"\]\)\.filter\(entry => changesWound\(/.test(source("woundStage")), true);

// --- What costs a Counter Action is never Automatic: it answered by itself without being paid for.
const costing = [["transformations", "awakenings", "raid-boss", "traits", "foe-of-the-people.dbu"], ["races", "angel", "divine-physique.dbu"],
  ["transformations", "enhancements", "adversary-burst", "traits", "villainous-crash.dbu"]].map(parts => blocks(...parts).find(block => block.budget?.counter));
check("an effect at a Counter Action's price is chosen as it happens, never Automatic", costing.map(chosenAsItHappens), [true, true, true]);

// --- A roll's Base Die replaced after something else moved it.
globalThis.Roll = class { constructor(formula) { this.formula = formula; } async evaluate() { this.total = Roll.next.shift(); this.dice = []; return this; } };
const DATA = { BASE_DIE: "1d10", BOTCH_PENALTY: 2 };
const tools = { DBUCharacterData: DATA, fromOutcome, withoutOutcome, partLine: line => ({ kind: "part", ...line }), noteLine: text => ({ kind: "note", source: text }),
  diceLine: (roll, label) => ({ kind: "dice", label, value: roll.total }), keepTheFirstRoll: async () => false, breakdownText: () => "", LUCKY: 0,
  applySlot: (slots, key, base) => base + (slots?.[key]?.add ?? 0), luckyHigher: async () => false };
const roller = new Function(...Object.keys(tools), `${["swapBaseRow", "isSwapRow", "shiftNatural", "rerollBaseDie", "criticalBrings", "criticalMoreLine", "onCriticalLine", "applyAfterTheFact"].map(source).join("\n")}
return { rerollBaseDie, applyAfterTheFact };`)(...Object.values(tools));
const actor = { system: { criticalTarget: 10, botchRange: 1, dice: { critical: { formula: "1d10" } }, botch: { penalty: 2 } } };
// 6 on the die, 20 more: 26. A Karmic Effect's 1d6 - 4 -, then Karmic Chance's 8 in place of the 6.
Roll.next = [4];
const lent = await roller.applyAfterTheFact(actor, { natural: 6, beforeOutcome: 26, total: 26, outcome: "", lines: [], rules: {} }, { slots: { "roll.dice": [{ formula: "1d6" }], "roll.total": { add: 3 } }, queue: [] });
Roll.next = [8];
const again = await roller.applyAfterTheFact(actor, lent, { slots: {}, queue: [{ verb: "reroll" }] });
check("Karmic Chance after another Karmic Effect: what that one added stays", [lent.total, again.total], [33, 35]);
// A Critical Result with 5 more from what answered it: gone with it, and back with another.
const critical = { natural: 10, beforeOutcome: 30, total: 45, outcome: "critical", lines: [fromOutcome({ kind: "part", label: "Critical, more", value: 5 })], rules: { onCriticalAnswered: 5 } };
Roll.next = [4];
const lost = await roller.applyAfterTheFact(actor, critical, { slots: {}, queue: [{ verb: "reroll", forced: true }] });
Roll.next = [10, 7];
const kept = await roller.applyAfterTheFact(actor, critical, { slots: {}, queue: [{ verb: "reroll", forced: true }] });
check("what answered a Critical Result goes with it, its row and its value, and comes back with another",
  [lost.total, lost.lines.some(line => line.label === "Critical, more"), kept.total, kept.lines.filter(line => line.label === "Critical, more").length], [24, false, 42, 1]);
// Wrath of the Dragon (1)'s 2(T) on a Critical Wound Roll, and the Energy Charge it applied: gone with it, back with another - and with one declared so.
{
  const parts = { criticalParts: [{ label: "Wrath of the Dragon", value: 4 }], chargedRoll: { value: 6, line: fromOutcome({ kind: "dice", label: "Energy Charge", value: 6 }) } };
  const wound = { natural: 10, beforeOutcome: 30, total: 47, outcome: "critical", lines: [fromOutcome({ kind: "part", label: "Wrath of the Dragon", value: 4 }), parts.chargedRoll.line], rules: parts };
  Roll.next = [4];
  const off = await roller.applyAfterTheFact(actor, wound, { slots: {}, queue: [{ verb: "reroll", forced: true }] });
  Roll.next = [10, 7];
  const still = await roller.applyAfterTheFact(actor, wound, { slots: {}, queue: [{ verb: "reroll", forced: true }] });
  Roll.next = [7];
  const declared = await roller.applyAfterTheFact(actor, { natural: 5, beforeOutcome: 25, total: 25, outcome: "", lines: [], rules: { criticalParts: parts.criticalParts } }, { slots: {}, queue: [{ verb: "declareCritical", label: "x" }] });
  const rows = side => side.lines.filter(line => ["Wrath of the Dragon", "Energy Charge"].includes(line.label)).length;
  check("what a Critical Result brings a Wound Roll, on every way of settling it again", [off.total, rows(off), still.total, rows(still), declared.total, rows(declared)], [24, 0, 47, 2, 36, 1]);
  // "Regardless of your Natural Result" (Profile Focus (2)), and neither "regardless of all Effects" (Lingering Instincts): so whatever the new die says.
  Roll.next = [4, 7];
  const forced = await roller.applyAfterTheFact(actor, { natural: 6, beforeOutcome: 26, total: 33, outcome: "critical", lines: [], rules: { forceCritical: true } }, { slots: {}, queue: [{ verb: "reroll", forced: true }] });
  Roll.next = [10];
  const neither = await roller.applyAfterTheFact(actor, { natural: 9, beforeOutcome: 29, total: 29, outcome: "", lines: [], rules: { noOutcome: true } }, { slots: {}, queue: [{ verb: "reroll", forced: true }] });
  check("a Critical declared for the attack stays one through a reroll; Lingering Instincts' roll never becomes one", [forced.outcome, forced.total, neither.outcome, neither.total], ["critical", 31, "", 30]);
  const alike = new Function("breakdownText", `${source("chargedAsFirst")}\nreturn chargedAsFirst;`)(() => "");
  const first = { total: 40, rules: { chargedRoll: { value: 6, line: { label: "Energy Charge" } } } }, second = { total: 30, lines: [], rules: {} };
  alike(first, second);
  alike(first, second);
  check("the Energy Charge a Critical Wound applied is on its second roll too, once", [second.total, second.lines.length], [36, 1]);
  check("nothing puts a Critical Result's own on a roll from outside it", [CHAT.includes("primedCritical"), (CHAT.match(/criticalBrings\(side\.rules\)/g) ?? []).length], [false, 5]);
}
check("... and is kept with the roll for that", [CHAT.includes('...(((outcome === "critical") && turned) ? { onCriticalAnswered: turned } : {}),'),
  (CHAT.match(/lines\.push\(partLine\(\{ label: "Critical, more"/g) ?? []).length], [true, 0]);
check("a Natural Result moved by anything comes out of the total with the die it was on, and moves the new one",
  [CHAT.includes("beforeOutcome: roll.total + (natural - rolled) +"), CHAT.includes("naturalAdd: (Number(naturalAdd) || 0) + (Number(ownNatural) || 0) + (Number(baseDie?.add) || 0),")], [true, true]);
const dice = new Function("diceTermCount", "extraDiceLine", "baseDieLine", "fromOutcome", "DBUCharacterData", `${source("rolledDice")}\nreturn rolledDice;`)(
  () => 1, (terms, label) => (terms.length ? { label, shown: terms.map(term => term.total) } : null), (die, how) => ({ die, ...how }), line => line, DATA);
check("a Base Die that is stated is none of the dice rolled: no other left off the card",
  [dice({ dice: [{ total: 3 }, { total: 5 }] }, { rolled: 10, natural: 10, forcedNatural: 10 }, [{ label: "Extra dice", formula: "1d6" }, { label: "Greater dice", formula: "1d8" }]).slice(1),
    dice({ dice: [{ total: 9 }, { total: 5 }] }, { rolled: 9, natural: 9, forcedNatural: null }, [{ label: "Extra dice", formula: "1d6" }]).slice(1)],
  [[{ label: "Extra dice", shown: [3] }, { label: "Greater dice", shown: [5] }], [{ label: "Extra dice", shown: [5] }]]);

// --- "Until the end of your next turn": Stress Exhaustion, Exhausting's Impediment.
const DUR = read("module", "durations.mjs");
const till = DUR.slice(DUR.indexOf("export async function untilNextTurnEnds("), DUR.indexOf("\n}\n", DUR.indexOf("export async function untilNextTurnEnds(")) + 3).replace("export ", "");
const kinds = { KINDS: { CONDITION: "condition" }, EDGES: { END: "end", ENCOUNTER: "encounter" } };
const clocked = async (held, timed, refused = false) => {
  const who = { system: { conditions: held ? { x: 1 } : {}, timed: [...timed] } };
  const run = new Function("KINDS", "EDGES", "setCondition", "clockOff", "lasting", `${till}\nreturn untilNextTurnEnds;`)(kinds.KINDS, kinds.EDGES,
    async (a, key, n) => (refused ? false : (a.system.conditions[key] = n)), async a => { a.system.timed = []; }, async (a, entry) => { a.system.timed.push({ edge: entry.edge, next: entry.next }); });
  await run(who, "x", "test");
  return [who.system.conditions.x ?? 0, who.system.timed.map(entry => entry.edge + (entry.next ? " next" : ""))];
};
const clock = edge => ({ kind: "condition", key: "x", edge });
check("gained with its clock; again, the later clock alone; one held for good, or for the Encounter, left; refused, no clock",
  [await clocked(false, []), await clocked(true, [clock("end")]), await clocked(true, []), await clocked(true, [clock("encounter")]), await clocked(false, [], true)],
  [[1, ["end next"]], [1, ["end next"]], [1, []], [1, ["encounter"]], [0, []]]);
check("every Stress Exhaustion given is given that way", [/setCondition\(actor, "stress-exhaustion", 1\)/.test(CHAT + read("module", "transformations.mjs")),
  (CHAT.match(/untilNextTurnEnds\(actor, "stress-exhaustion"/g) ?? []).length, (read("module", "transformations.mjs").match(/untilNextTurnEnds\(actor, "(stress-exhaustion|impediment)"/g) ?? []).length], [false, 2, 3]);
check("Slowed: 1 Action less a stack, once", blocks("conditions", "slowed.dbu").map(block => block.mode === "passive"), [true, true]);
check("Life Points that may not be regained clear no Steadfast Check", read("module", "dbu-ttrpg.mjs").includes("  if (!options.dbuForceUp && !options.dbuRegainAnyway) holdRegains(actor, changes);\n\n  const life"), true);

// --- What an AoE hit, told to what is asked as to what answers.
const hit = source("answerHitNow");
check("an attack that hit is told the same way to what is offered and what answers it",
  [hit.includes('await offerTriggers(attacker, "hit-opponent", told);'), hit.includes('await fireMoment(attacker, "hit-opponent", told);')], [true, true]);

// --- Maneuvers.
check("Planet Burst: no \"No Duel\" once somebody answered with one", CHAT.includes("!attack.duel && !(attack.pending ?? []).some(entry => getManeuver(entry.answer?.counter)?.duel)) {"), true);
check("a Technique charged is the one its Maneuver opens on", USE.includes("  const held = charged ? techniques.find(technique => technique.itemId === charged) : null;\n  if (held) return held;"), true);
check("Time Reversion is played from the sheet", USE.includes('(maneuver.tags ?? []).includes("uniqueAbility") && !maneuver.answersAny) {')
  && read("traits", "transformations", "enhancements", "time-power", "unique", "time-reversion.dbu").includes("[on used]\ntimeReversion();")
  && read("module", "sheets", "actor-character-sheet.mjs").includes('playable: !["counter", "outOfSequence"].includes(item.system.type) || definitionOf(item).answersAny,'), true);
const villain = read("module", "villainous.mjs");
check("One-Man Army's Maneuver is no second Instant", villain.indexOf('"system.instantPlayed": { held: false') < villain.indexOf('useManeuver(actor, { ...plan.chosen, type: "instant"')
  && villain.includes('"system.instantPlayed": { held: false'), true);
const massive = read("traits", "transformations", "awakenings", "corruption", "maneuvers", "massive-blow.dbu");
check("Massive Blow: of any Profile, 5(T) over it, its AoE asked - its file, its Item and the window alike",
  [/^profile: any$/m.test(massive), /^kiCostPerTier: 5$/m.test(massive), /^gainsDestructiveArea: true$/m.test(massive), read("module", "data", "item-maneuver.mjs").includes("gainsDestructiveArea: new fields.BooleanField("),
    MAN.includes("gainsDestructiveArea: Boolean(trait.gainsDestructiveArea),"), USE.includes("gainsDestructiveArea: Boolean(item.system.gainsDestructiveArea || old),"), USE.includes("gainsDestructiveArea: Boolean(definition.gainsDestructiveArea),"),
    MAN.includes('maneuver.gainsDestructiveArea ? { ...slots, "area.destructiveAdded": true } : slots')], Array(8).fill(true));
check("a number read off a Slot is worked out, not the Slot itself made a number (Resilient Foe's price, Spiritual Elite's Allies)",
  [/Number\(\w*[sS]lots(Now)?\??\.?\["[^"]+"\]\)/.test(CHAT + MAN + USE), /Number\([\w.?]*effects\?\.slots\?\.\["[^"]+"\]\)/.test(CHAT + MAN + USE)], [false, false]);

// --- An effect that gives what sets it off: once, not until it has run out of numbers.
const RUN = read("module", "effects", "moments-runtime.mjs");
const pass = RUN.slice(RUN.indexOf("async function runPass("));
check("an effect counts as used before what it gives is written", [pass.indexOf("usesRunning.set(actor.uuid, [...(usesRunning.get(actor.uuid) ?? []), ...own]);") > 0,
  pass.indexOf("usesRunning.set(actor.uuid, [...") < pass.indexOf("await writeStateful(actor, slots,"), pass.includes("catch (error) { ranOut(); throw error; }")], [true, true, true]);

// --- Traits and gear.
check("no file asks for a Battlefield by a folder there is none of", /traitsOfKind\("battlefield"\)/.test(CHAT), false);
check("Controlled Monster (4): oneself is no Opponent", CHAT.includes("filter(other => other && (other.uuid !== actor.uuid) && !other.system?.defeated && areOpponents(other, actor));\n  return others.length > 0 && others.every("), true);
check("whoever answers another's knocking through is found by what they have, not by a list of names", COMBAT.includes('!triggersFor(other, ["opponent-knocked"]).length) continue;') && !COMBAT.includes("const answering = new Set("), true);
{
  const aimed = [], people = { foe: { uuid: "foe", side: 1 }, ally: { uuid: "ally", side: 0 } };
  const strike = new Function("ownOutOfSequence", "fromUuidSync", "areOpponents", "load", `${source("basicStrike").replace(/await import\([^)]*\)/, "load")}\nreturn basicStrike;`)(
    async (who, id, through, { targetUuid }) => { aimed.push(targetUuid); return true; }, uuid => people[uuid] ?? null, (one, other) => one.side !== other.side, { UNSPENT: "unspent" });
  for (const knockedUuid of ["foe", "ally", ""]) await strike({ uuid: "me", side: 0 }, "", { knockedUuid });
  check("... at the Opponent knocked through, no target taken for an Ally's (Pieces of the Hive) or for nobody's", aimed, ["foe", "", ""]);
}
check("a Healing Surge says whether it is the Surge Maneuver's", CHAT.includes('fireMoment(actor, "healing-surge", surgeContext, { quiet: true })'), true);
check("Superior Being (5) loses what Narrative Stamina is left", read("traits", "transformations", "awakenings", "weak-slayer", "traits", "superior-being.dbu").includes("\nmultiplyStamina(0);"), true);
const { shiftProblem } = await import(modUrl("gear.mjs"));
const buddy = shiftRound => ({ id: "b", system: { buddy: { shiftRound }, script: "" } });
check("a Shifting Buddy never shifted may in the first Round; one that did, not in the next",
  [shiftProblem({ system: {} }, buddy(0), () => null, 1), shiftProblem({ system: {} }, buddy(1), () => null, 2) !== "", shiftProblem({ system: {} }, buddy(1), () => null, 3)], ["", true, ""]);
const RACIAL = read("module", "racial.mjs");
check("an Option changed takes what follows it along", RACIAL.includes("if (answering) await changeRacialOption(follower, answering.id);"), true);
check("a Factor for the \"Saibamen\" is the Saibaman's", RACIAL.includes('.replace(/men$/, "man")'), true);
check("Super Weapon (2) asks of the last Maximum there was", read("traits", "transformations", "awakenings", "super-android", "traits", "super-weapon.dbu").includes("if (kiBelowQuarter) {"), true);

// --- The owner's answers to it (2026-12-25), and the two rules it found missing.
const revenge = blocks("races", "tuffle", "need-for-revenge.dbu");
check("Need for Revenge (1): the first Health Threshold of the Encounter alone; each Ally's first Defeat, however many",
  [revenge.find(block => block.moment === "threshold").budget, revenge.find(block => block.moment === "ally-defeated").budget], [{ encounter: 1 }, null]);
const mind = blocks("transformations", "awakenings", "lone-warrior", "traits", "mind-power-ki.dbu");
check("Mind Power ~ Ki (4): up from Defeated for any reason - told as Life Points are written, not as a roll is taken back", [mind.some(block => block.moment === "defeat-ended"),
  mind.some(block => block.moment === "defeat-escaped"), /if \(!now\) \{[\s\S]{0,700}!options\.dbuUndone && !options\.dbuMirror[\s\S]{0,200}answerFor\(actor, "defeat-ended", \{\}\)/.test(COMBAT)], [true, false, true]);
// Its Break Value lowered with its owner's own write, or alone: told either way, once, and not as it is mended.
{
  const hooks = {}, told = [];
  globalThis.Hooks = { on: (name, work) => { (hooks[name] ??= []).push(work); } };
  const text = read("module", "natural-armor.mjs"), at = text.indexOf("export function registerNaturalArmorHooks()");
  new Function("isNaturalArmor", "isCharacter", "naturalArmorGrade", "load", `${text.slice(at, text.indexOf("\n}\n", at) + 3).replace("export ", "").replace(/await import\([^)]*\)/g, "load")}\nregisterNaturalArmorHooks();`)(
    () => true, () => true, () => 1, { answerFor: async (who, moment) => { told.push(moment); } });
  game.user = { id: "me" };
  const item = { id: "n", system: { crafted: { grade: 1, breakLost: 0 } } }, owner = { items: [item], updateEmbeddedDocuments: async () => {} };
  item.parent = owner;
  const write = async (kind, doc, changes, to) => {
    const options = {};
    for (const work of hooks[`preUpdate${kind}`] ?? []) work(doc, changes, options);
    item.system.crafted.breakLost = to;
    for (const work of hooks[`update${kind}`] ?? []) await work(doc, changes, options, "me");
    return told.splice(0).length;
  };
  check("Natural Armor's Break Value lowered: told however it is written, once - not mended, nor another change of its owner's",
    [await write("Actor", owner, { items: [{ _id: "n" }] }, 1), await write("Item", item, {}, 2), await write("Actor", owner, { items: [{ _id: "n" }] }, 0), await write("Actor", owner, { system: {} }, 0)], [1, 1, 0, 0]);
}
check("Knockback: away from the Target Square where it is an AoE", CHAT.includes('const awayFrom = attackArea(attack) ? "the Target Square of its AoE" : "you";')
  && (CHAT.match(/in a straight line away from \$\{awayFrom\}/g) ?? []).length === 2, true);
// Two of base Tier 3 and 1, the one moved by a Launching attack: 4(bT) each - 12 doubled, and 4.
{
  const people = {}, notes = [], clashes = [];
  const person = (uuid, base, isOwner = true) => (people[uuid] = { uuid, name: uuid, isOwner, items: [{ type: "maneuver", system: { movement: true } }], system: { baseTierOfPower: base, conditions: {}, actionsSpent: {}, life: { value: 100 } } });
  let pick = "take", left = 1;
  const setCondition = async (who, key, n) => { who.system.conditions[key] = n; return true; };
  const world = { hardnessValue: (rank, base) => 2 * rank * base, CHARACTER_COLLISION_RANK: 2, CHARACTER_COLLISION: "", OOS_OFFERS_FLAG: "o", SCOPE: "s", CLASH_FLAG: "c", Handlebars, fromUuidSync: uuid => people[uuid],
    ChatMessage: { create: async data => { notes.push(data); }, getSpeaker: () => ({}) }, game: { combat: { started: true } }, actionsWithin: () => left, actionsLeft: () => left,
    askPlayerChoice: async (who, title, options) => (options.some(each => each.value === pick) ? pick : null), spendActions: async who => { who.system.actionsSpent.counter = 1; return true; },
    requestActorUpdate: async (who, changes) => { for (const [key, value] of Object.entries(changes)) foundry.utils.setProperty(who, key, value); }, recordManeuverType: async () => {},
    postMightClash: async (one, two, what) => { clashes.push([one.uuid, two.uuid, what.winEffects.collisionInto]); }, collisionAmount: (who, amount) => amount,
    takeCollision: async (who, amount) => { who.system.life.value -= amount; return { taken: amount }; }, bouncyMovementOffer: () => null, settledNote: async (card, text) => { notes.push(text); }, whoWonClash: result => result, load: { setCondition } };
  const text = ["answerCollision", "counterSpentFor", "collideCharacters", "undergoCollision", "settleCollisionInto"].map(source).join("\n").replace(/await import\([^)]*\)/g, "load");
  const run = new Function(...Object.keys(world), `${text}\nreturn { collideCharacters, settleCollisionInto };`)(...Object.values(world));
  const life = () => ["A", "B"].map(id => [people[id].system.life.value, people[id].system.conditions.prone ?? 0]);
  const hit = async (choice, counters = 1, causer = true) => {
    person("A", 3); person("B", 1); person("C", 2);
    pick = choice; left = counters; clashes.length = 0;
    const done = await run.collideCharacters(people.A, people.B, { doubled: true, doubledBy: "Launching", causer: causer ? people.C : null, claim: async () => true });
    return [life(), done === null, clashes.length, people.B.system.actionsSpent.counter ?? 0];
  };
  check("Character Collision: both take it, by each one's own Tier, and fall; out of the way, neither, and something else may yet be hit",
    [await hit("take"), await hit("clash", 0), await hit("move")], [[[[76, 1], [96, 1]], false, 0, 0], [[[76, 1], [96, 1]], false, 0, 0], [[[100, 0], [100, 0]], true, 0, 1]]);
  check("... stopped outright where no Character is behind it", await hit("clash", 1, false), [[[100, 0], [100, 0]], false, 0, 1]);
  const clashed = await hit("clash");
  const told = clashes[0][2], message = { flag: null, getFlag() { return this.flag; }, async setFlag(scope, key, value) { this.flag = value; } };
  const clash = result => ({ result, winEffects: { collisionInto: told } });
  await run.settleCollisionInto(message, clash("defender"), people.B, null, null);
  const lostIt = life();
  await run.settleCollisionInto(message, clash("challenger"), people.B, "defender", message.flag.winEffects.done);
  check("... a Might Clash at whoever is behind it: lost, both do; rerolled and won, all of it given back", [clashed, clashes[0].slice(0, 2), lostIt, life()],
    [[[[100, 0], [100, 0]], false, 1, 1], ["B", "C"], [[76, 1], [96, 1]], [[100, 0], [100, 0]]]);
}

// --- The Flow State as written (the owner's, 2026-12-25): no limit on Progress, the fewest alone, left by itself.
{
  const flow = blocks("transformations", "awakenings", "pure-progress", "states", "flow.dbu");
  const written = JSON.stringify(flow);
  check("Flow (2)(3): nothing added to a Steadfast Check, a stack onto the lowest alone, no limit in the way", ["steadfast.noIncrease", "lowest.progress"].map(key => written.includes(`"${key}"`)), [true, true]);
  const runtime = read("module", "effects", "moments-runtime.mjs");
  const cut = runtime.slice(runtime.indexOf("const asking = args.map("), runtime.indexOf("const { askPlayerChoice }", runtime.indexOf("const asking = args.map(")));
  const names = ["progressstrike", "progressdodge", "progresswound"];
  const open = (stacks, inFlow) => new Function("args", "definitions", "held", "actor", "ceiling", `${cut}\nreturn open;`)(names, Object.fromEntries(names.map(name => [name, { lowestWhen: "lowest.progress" }])),
    Object.fromEntries(names.map((name, at) => [name, { stacks: stacks[at] }])), { system: { effects: { slots: inFlow ? { "lowest.progress": true } : {} } } }, () => (inFlow ? 99 : 2)).map(name => name.slice(8));
  check("... whichever is not full outside it; in it the lowest, a tie the player's", [open([2, 1, 0], false), open([5, 4, 4], true), open([3, 3, 3], true), open([2, 2, 3], true)],
    [["dodge", "wound"], ["dodge", "wound"], ["strike", "dodge", "wound"], ["strike", "dodge"]]);
  const text = read("module", "conditions.mjs"), at = text.indexOf("export function leavesByItself(");
  const leaves = new Function("getTrait", `${text.slice(at, text.indexOf("\n}\n", at) + 3).replace("export ", "")}\nreturn leavesByItself;`)(key => (key === "flow" ? { leavesWhen: ["noLife", "kiBelowQuarter"] } : {}));
  const left = (life, ki, max, before) => leaves({ system: { life: { value: life }, ki: { value: ki, max }, states: { flow: 1, raging: 1 } } }, before);
  check("Flow (4): left with no Life Points, or as Ki Points go down under 1/4 - not at 1/4, nor as they rise, nor as the Maximum does", [left(0, 100, 100, { life: 9, ki: 100 }), left(50, 24, 100, { life: 50, ki: 60 }),
    left(50, 25, 100, { life: 50, ki: 60 }), left(50, 20, 100, { life: 50, ki: 10 }), left(50, 40, 200, { life: 50, ki: 40 })], [["flow"], ["flow"], [], [], []]);
  check("... which its file says", /^leavesWhen: noLife, kiBelowQuarter$/m.test(read("traits", "transformations", "awakenings", "pure-progress", "states", "flow.dbu")), true);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
