/**
 * What pays Ki (the user's, 2026-11-28): Ki and what stands in for it - Divine Ki, Narrative Stamina, an Evil Technique's Evil Points, an
 * Energy-Suction Device's Stored Ki, Life Points for a wager - chosen on a chip beside each price (module/ki-pools.mjs), asked in the
 * chip's window where no window was drawn, and paid from the one chosen.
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
globalThis.ui = { notifications: { warn: () => {}, error: () => {}, info: () => {} } };
globalThis.Handlebars = { escapeExpression: String };
globalThis.game = { combat: null, users: { activeGM: null } };
// The chip's window, answered as a player would: the pool set here, or put away.
let answer = null;
let asked = 0;
globalThis.foundry.applications = { api: { DialogV2: { wait: async options => {
  asked += 1;
  const element = { querySelector: () => (answer ? { value: answer } : null) };
  return answer ? options.buttons[0].callback({}, {}, { element }) : null;
} } } };

let failed = 0;
function check(label, got, expected) {
  const ok = JSON.stringify(got) === JSON.stringify(expected);
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}${ok ? "" : `\n        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(got)}`}`);
}

const K = await import(modUrl("ki-pools.mjs"));
// Divine Ki said as spent (chat.mjs divineSpent), here counted.
const said = [];
K.KI_SAID.divineSpent = async (actor, n) => { said.push(n); };
const someone = ({ ki = 50, cap = 40, divine = null, stamina = 0, mode = "auto", evil = 0, life = 80 } = {}) => {
  const actor = { name: "Them", isOwner: true, type: stamina > 0 ? "adversary" : "character", system: { ki: { value: ki }, capacity: { spent: 0, remaining: cap }, life: { value: life },
    divineKi: divine === null ? { active: false } : { active: true, value: divine }, adversaryNarrative: stamina > 0,
    adversary: { staminaMode: mode }, narrativeStamina: { value: stamina }, resources: evil ? { evilpoints: { stacks: evil } } : {} } };
  actor.writes = [];
  actor.update = async (changes, options = {}) => {
    actor.writes.push([changes, options]);
    for (const [key, value] of Object.entries(changes)) foundry.utils.setProperty(actor, key, value);
  };
  return actor;
};
const ids = list => list.map(each => [each.id, each.ok]);

check("Ki always, first; Divine Ki with God Ki - at half the Capacity; Narrative Stamina as far as it goes",
  [ids(K.kiPayers(someone(), { amount: 10 })), ids(K.kiPayers(someone({ divine: 30, cap: 6 }), { amount: 10 })),
   ids(K.kiPayers(someone({ ki: 5, stamina: 8 }), { amount: 10 }))],
  [[["ki", true]], [["ki", false], ["dkp", true]], [["ki", false], ["ns", true]]]);
check("short of it: greyed with why",
  K.kiPayers(someone({ ki: 4, divine: 3 }), { amount: 10 }).map(each => each.why), ["10 Ki Points, 4 held", "10 Divine Ki Points, 3 held"]);
check("a chip starts on Ki where it pays, else on what does; the Stamina of an Adversary on Auto",
  [K.kiPoolFor(someone({ divine: 30 }), { amount: 10, capacity: 0 }), K.kiPoolFor(someone({ ki: 4, divine: 30 }), { amount: 10, capacity: 0 }),
   K.kiPoolFor(someone({ stamina: 20 }), { amount: 10 }), K.kiPoolFor(someone({ stamina: 20, mode: "ask" }), { amount: 10 })], ["ki", "dkp", "ns", "ki"]);
check("an Evil Technique's cost: half as many Evil Points; a Stored Ki for an Energy or Magic attack only; Life for a wager its Profile allows",
  [ids(K.kiPayers(someone({ evil: 4 }), { use: "cost", amount: 9, evilResource: "evilpoints" })),
   ids(K.kiPayers(someone(), { use: "cost", amount: 9, foundation: "physical", store: { system: { charges: 20, paysAttacks: ["energy", "magic"] } } })),
   ids(K.kiPayers(someone(), { use: "cost", amount: 9, foundation: "energy", store: { system: { charges: 20, paysAttacks: ["energy", "magic"] } } })),
   ids(K.kiPayers(someone(), { use: "wager", amount: 9, lifeWager: true })), ids(K.kiPayers(someone(), { use: "wager", amount: 9 }))],
  [[["ki", true], ["ep", true]], [["ki", true], ["sk", false]], [["ki", true], ["sk", true]], [["ki", true], ["lp", true]], [["ki", true]]]);

asked = 0;
check("no window where Ki is all there is; an Adversary on Auto with nothing but its Stamina, NS without asking",
  [await K.askKiPool(someone(), { amount: 10 }), await K.askKiPool(someone({ stamina: 20 }), { amount: 10 }), asked], ["ki", "ns", 0]);
answer = "dkp";
check("else the chip's window: the one picked", [await K.askKiPool(someone({ divine: 30 }), { amount: 10 }), asked], ["dkp", 1]);
answer = null;
check("put away: nothing", await K.askKiPool(someone({ divine: 30 }), { amount: 10 }), null);

const paidKi = someone({ divine: 30 });
answer = "ki";
const viaKi = await K.payKi(paidKi, 10, { reason: "Tough Warrior" });
const paidDivine = someone({ divine: 30 });
const viaDivine = await K.payKi(paidDivine, 10, { pool: "dkp" });
check("paid: Ki with its Capacity, Stamina kept out; Divine Ki at half the Capacity",
  [viaKi, paidKi.system.ki.value, paidKi.system.capacity.spent, paidKi.writes[0][1].dbuNoStamina,
   viaDivine, paidDivine.system.divineKi.value, paidDivine.system.capacity.spent, paidDivine.system.ki.value, said],
  ["ki", 40, 10, true, "dkp", 20, 5, 50, [10]]);
check("too little in the one chosen: not paid", [await K.payKi(someone({ ki: 3 }), 10, { pool: "ki" })], [""]);

check("the chip: its initials, its pool in a hidden field of its name",
  K.kiChipHtml("costPool", "dkp").includes('data-ki-chip="costPool" data-pool="dkp"') && K.kiChipHtml("costPool", "dkp").includes('<input type="hidden" name="costPool" value="dkp"/>'), true);

const CSS = read("styles", "dbu-ttrpg.css"), MAN = read("module", "maneuvers.mjs");
check("its colours: Ki yellow, DKP light blue, NS orange, EP purple, SK grey, LP green",
  ['.dbu-ki-chip[data-pool="dkp"] { background: #9fd8f5; }', '.dbu-ki-chip[data-pool="ns"] { background: #e8913a; }',
   '.dbu-ki-chip[data-pool="ep"] { background: #a46ad8; color: #ffffff; }', '.dbu-ki-chip[data-pool="sk"] { background: #9aa0a6; }',
   '.dbu-ki-chip[data-pool="lp"] { background: #5fbf6a; }', "color: #1b1b1b; background: #e8c547;"].every(text => CSS.includes(text)), true);
check("a Maneuver's price: its chip's pool, asked where no window had one; Divine Ki by the chip, not the old toggle",
  [MAN.includes('let pool = maneuver?.costPool ?? "";'), MAN.includes("pool = await askKiPool(actor, { amount: cost,"),
   MAN.includes('const paysDivine = divine?.active && ((pool === "dkp") || maneuver?.godManeuver);'),
   !read("templates", "parts", "actor-maneuvers.hbs").includes('name="system.divineKi.use"')], [true, true, true, true]);

// Stage 2: every effect's price in Ki by what pays it - an amount's chip, or the chip's window at payment; a Triggered script's Ki price.
const CH = read("module", "chat.mjs"), RT = read("module", "effects", "moments-runtime.mjs"), UM = read("module", "use-maneuver.mjs");
check("an effect's Ki price: payEffectKi at each place that pays one; the amount windows' chip; affordability by any pool",
  [(CH.match(/await payEffectKi\(/g) ?? []).length >= 18, (CH.match(/kiPay: true/g) ?? []).length >= 6,
   CH.includes('payer ? kiChipHtml("amountPool") : ""}<span class="dbu-amount-of">of ${max}</span></div>${'),
   CH.includes("const pool = (!short && canPayKi(actor, cost)) ? await askPlayersKiPool(actor, { amount: cost, capacity: cost }, `${item.name} - kept up`) : null;")
     && CH.includes("const paidUp = Boolean(pool) && await payEffectKi(actor, cost,"),
   !CH.includes('"system.ki.value": ki.value - cost, "system.capacity.spent": capacity.spent + cost')],
  [true, true, true, true, true]);
check("a Triggered effect's script spending Ki: its price asked and paid elsewhere where chosen - an Automatic one's a loss",
  [RT.includes('price = await writeStateful(actor, slots, { paying: mode === "triggered" });'),
   RT.includes("kiPool = (await askPlayersKiPool(actor, { amount: kiPrice, capacity: 0 })) || \"ki\";"),
   RT.includes('if (kiPool === "dkp") updates["system.divineKi.value"]')], [true, true, true]);
check("Energy Control's Homing: its chip beside the toggle, its pool to the payment",
  [UM.includes('(await import("./ki-pools.mjs")).kiChipHtml("energyHomingPool")'),
   CH.includes("? { costPool: declared.energyHomingPool } : {}) }, 2 * tier);")], [true, true]);

// Sereh's report (2026-11-29): Godly Powers ticked on, no DKP on the chip. The God Ki Aspect makes Divine Ki pay as Ki while it is in use;
// had but not usable, DKP is shown greyed with why.
const access = someone();
access.system.divineKi = { active: false, access: true, value: 20 };
check("Divine Ki had but not usable: greyed, 'only in the God Ki State'",
  K.kiPayers(access, { amount: 5 }).map(each => [each.id, each.ok, each.why]), [["ki", true, ""], ["dkp", false, "only in the God Ki State"]]);
check("the God Ki Aspect: Divine Ki usable as Ki while its Transformation is in use", read("traits", "aspects", "god-ki.dbu").includes("allow divineKi.usable;"), true);

// The amount window (2026-11-29, Scalding Assault's): what it is for on its own line, the number under it at a width of its own.
check("an amount asked: the label on its own line, the number never squeezed, its chip and its most beside it; Scalding Assault's label short",
  [CH.includes('<div class="dbu-amount"><p class="dbu-amount-label">${escape(label)}</p>'),
   CH.includes('<input type="number" class="dbu-amount-input" name="amount" min="0" max="${max}" step="1" value="${max}" autofocus/>'),
   read("styles", "dbu-ttrpg.css").includes(".application.dbu-dialog .dbu-amount-input { flex: 0 0 72px; width: 72px; min-width: 72px;"),
   CH.includes('"Life Points on the Wound Roll", { note: `Up to your Surgency [${most}] - once a Round` })')], [true, true, true, true]);

// A Called Shot spent on a Signature Technique whose Ki could not be paid (the user's report, 2026-11-29): the price is checked before
// any Modifier is paid.
check("the Maneuver's price checked before its Modifiers are paid - theirs counted with it",
  [UM.includes("const short = crossing ? \"\" : priceShort(actor, maneuver, declared, price + modifiersKi, modifiersKi);"),
   UM.indexOf("const short = crossing ?") < UM.indexOf("if (!await applyModifiers(actor, modifiers, { maneuver, declared })) return false;")],
  [true, true]);

// The chip cycles (the user's, 2026-12-04): a click goes on to the next that can pay, round to Ki; what cannot is skipped, on its hover.
{
  const payers = [{ id: "ki", label: "Ki", ok: true }, { id: "dkp", label: "DKP", ok: true }, { id: "ns", label: "NS", ok: false, why: "too little" },
    { id: "sk", label: "SK", ok: true }];
  check("Ki -> DKP -> SK (NS skipped) -> Ki; alone, Ki stays", [K.nextKiPool(payers, "ki"), K.nextKiPool(payers, "dkp"), K.nextKiPool(payers, "sk"),
    K.nextKiPool([{ id: "ki", ok: true }, { id: "dkp", ok: false }], "ki")], ["dkp", "sk", "ki", "ki"]);
  check("its hover: what pays it, what a click goes through, what is skipped and why", K.kiChipTip("dkp", payers),
    "Paid with Divine Ki Points - click for the next: Ki / DKP / SK - NS: too little");
  const KP = fs.readFileSync(path.join(ROOT, "module", "ki-pools.mjs"), "utf8");
  check("no window from the chip any more", KP.includes("const picked = await pickKiPool(actor, payers, chip.dataset.pool"), false);
  check("a price with no chip (a Triggered effect's, a card's button): the same cycling chip in its small window, no list",
    [KP.includes("content: `<div class=\"dbu-ki-pick\"><p class=\"dbu-respond-hint\">Paid with ${kiChipHtml(\"kiPool\", start,"),
     KP.includes('<input type="radio" name="kiPool"')], [true, false]);
}

// A Ki Wager in Divine Ki (the user's, 2026-12-04): the Divine Ki held, not the Ki, and half the Capacity Rate - twice the Capacity left.
{
  const MAN = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
  const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
  check("its ceiling: the Divine Ki held and twice the Capacity left; the Cost's Capacity halved in the check before paying",
    [MAN.includes("const held = (divine && !vehicle) ? (Number(actor.system.divineKi?.value) || 0) : (ki.value + (vehicle ? 0 : staminaForKi(actor)));"),
     MAN.includes("const room = (divine && !vehicle) ? (2 * capacity.remaining) : capacity.remaining;"),
     MAN.includes("maxKiWager(actor, own, { divine: wagerFromDivine })"),
     UM.includes("const costCapacity = ((declared?.costPool === \"dkp\") && actor.system.divineKi?.active) ? Math.ceil(price / 2) : price;")],
    [true, true, true, true]);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
