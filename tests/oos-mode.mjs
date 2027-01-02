/**
 * The Maneuvers tab's Out of Sequence (the user's, 2026-11-15): in place of a button on each Maneuver, a toggle in Manage with the
 * most Actions beside it; "OOS" on the rows within it; the next one used goes out of sequence and the toggle off. Effects that gave
 * an Out-of-Sequence Maneuver (Genetic Focus: Majins (6), Winged Beast (4)) turn it on at 1. Hide Maneuvers, the list Manage was,
 * in a window of its own.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const require = createRequire(path.join(APP, "package.json"));
const Handlebars = require("handlebars");
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

const UM = read("module", "use-maneuver.mjs"), CH = read("module", "chat.mjs");
const SH = read("module", "sheets", "actor-character-sheet.mjs"), TP = read("templates", "parts", "actor-maneuvers.hbs");
const fn = (src, name) => {
  const at = src.indexOf(`export function ${name}(`);
  if (at < 0) throw new Error(`no function ${name}`);
  return src.slice(at, src.indexOf("\n}\n", at) + 3).replace(/^export /, "");
};
const { outOfSequenceMode, fitsOutOfSequence, outOfSequenceGranted } = new Function("OOS_MODE",
  `${["outOfSequenceMode", "fitsOutOfSequence", "outOfSequenceGranted"].map(name => fn(UM, name)).join("\n")}
   return { outOfSequenceMode, fitsOutOfSequence, outOfSequenceGranted };`)("outOfSequenceMode");

const actor = mode => ({ getFlag: (scope, key) => ((key === "outOfSequenceMode") ? mode : undefined) });
check("the mode as held: off by default, at least 1 Action, whole numbers",
  [outOfSequenceMode(actor(undefined)), outOfSequenceMode(actor({ on: true, actions: 2 })), outOfSequenceMode(actor({ on: true, actions: "0" })),
   outOfSequenceMode(actor({ on: true, actions: 2.7 }))],
  [{ on: false, actions: 1 }, { on: true, actions: 2 }, { on: true, actions: 1 }, { on: true, actions: 2 }]);

const on2 = { on: true, actions: 2 };
const m = (type, actionCost, extra = {}) => ({ type, actionCost, actionCostMax: 0, actionCostOpen: false, ...extra });
check("what fits: a Standard Maneuver of that many Actions or fewer; off, nothing; Instant/Counter never; an open cost never; a range by its most",
  [fitsOutOfSequence(m("standard", 1), on2), fitsOutOfSequence(m("standard", 2), on2), fitsOutOfSequence(m("standard", 3), on2),
   fitsOutOfSequence(m("standard", 1), { on: false, actions: 9 }), fitsOutOfSequence(m("instant", 0), on2), fitsOutOfSequence(m("counter", 1), on2),
   fitsOutOfSequence(m("standard", 1, { actionCostOpen: true }), on2), fitsOutOfSequence(m("standard", 1, { actionCostMax: 3 }), on2),
   fitsOutOfSequence(m("standard", 1, { actionCostMax: 2 }), on2)],
  [true, true, false, false, false, false, false, false, true]);
check("an effect's grant: on, at that many Actions", outOfSequenceGranted(1), { "flags.dbu-ttrpg.outOfSequenceMode": { on: true, actions: 1 } });

const owned = UM.slice(UM.indexOf("export async function useOwnedManeuver("), UM.indexOf("\n}\n", UM.indexOf("export async function useOwnedManeuver(")));
check("used from the sheet or the hotbar: out of sequence where it fits - a Signature Technique by its door - and the toggle off after",
  [owned.includes("const outOfSequence = Boolean(door) && fitsOutOfSequence(definitionOf(door), mode);"),
   owned.includes("useTechnique(actor, item.id, { atFeature, outOfSequence })"), owned.includes("useManeuver(actor, definitionOf(item), { atFeature, outOfSequence })"),
   owned.includes("if (used && outOfSequence) await actor.setFlag(\"dbu-ttrpg\", OOS_MODE, { on: false, actions: mode.actions });")],
  [true, true, true, true]);
check("Genetic Focus: Majins (6) and Winged Beast (4) turn it on at 1; their buttons and Demonic Creativity's gone",
  [CH.includes("...outOfSequenceGranted(1) });"), UM.includes('await actor.update({ ...outOfSequenceGranted(1), "flags.dbu-ttrpg.wingedEncounter": encounter });'),
   ["majinOutOfSequence", "wingedOutOfSequence", "creativeOutOfSequence", "focusMajinOOS", "wingedSoared"].map(word => SH.includes(word) || TP.includes(word) || UM.includes(word) || CH.includes(word)),
   read("traits", "races", "demon", "demonic-creativity.dbu").includes("allow demonicPower.outOfSequence;")],
  [true, true, [false, false, false, false, false], false]);
check("the sheet: each row asks it; Manage carries it; Hide Maneuvers a window of its own",
  [SH.includes("outOfSequence: fitsOutOfSequence(maneuver, outOfSequenceMode(this.actor)),"), SH.includes("outOfSequence: outOfSequenceMode(this.actor),\n        instant: instantMode(this.actor) };"),
   SH.includes('maneuverHide: windowIs === "maneuverHide" };')], [true, true, true]);

// Drawn.
const template = Handlebars.compile(TP);
const row = { itemId: "m1", name: "Basic Attack", playable: true, actionLabel: "1 Action", kiCost: 0 };
const render = (extra = {}) => template({ tabs: { maneuvers: { cssClass: "" } }, editable: true,
  maneuverGroups: [{ key: "standard", label: "Standard", active: true, count: 2,
    maneuvers: [{ ...row, outOfSequence: true }, { ...row, itemId: "m2", name: "Power Up", outOfSequence: false }] }],
  maneuverManage: { label: "Standard", picks: [{ itemId: "m1", name: "Basic Attack", shown: true }], outOfSequence: { on: true, actions: 2 } },
  combatWindow: {}, ...extra });
const list = render();
check("the rows: OOS on the one within it alone, no button for it",
  [(list.match(/class="maneuver-oos dbu-mchip"/g) ?? []).length, /data-action="\w+OutOfSequence"/.test(list)], [1, false]);
const manage = render({ combatWindow: { maneuvers: true } });
check("Manage: the toggle ticked, its Actions, Hide Maneuvers and Close; not the list",
  [manage.includes('name="flags.dbu-ttrpg.outOfSequenceMode.on" checked'), /name="flags\.dbu-ttrpg\.outOfSequenceMode\.actions" value="2"/.test(manage),
   manage.includes('data-window="maneuverHide">Hide Maneuvers</button>'), manage.includes('data-action="pickManeuver"')],
  [true, true, true, false]);
const hide = render({ combatWindow: { maneuverHide: true } });
check("Hide Maneuvers: the list as it was, Show all, Back to Manage, Close",
  [hide.includes("Hide Maneuvers &middot; Standard"), hide.includes('data-action="pickManeuver" data-id="m1" checked'),
   hide.includes('data-action="showAllManeuvers"'), hide.includes('data-window="maneuvers">Back</button>'), hide.includes("outOfSequenceMode.on")],
  [true, true, true, true, false]);

// --- As Instant (the user's, 2026-11-28): a toggle beside it, its Action Cost less a box, an Instant button on each Standard Maneuver ---
const { instantMode, fitsAsInstant, instantActionCost, instantGranted } = new Function("INSTANT_MODE",
  `${["instantMode", "fitsAsInstant", "instantActionCost", "instantGranted"].map(name => fn(UM, name)).join("\n")}
   return { instantMode, fitsAsInstant, instantActionCost, instantGranted };`)("instantMode");
const holder = mode => ({ getFlag: (scope, key) => ((key === "instantMode") ? mode : undefined) });
check("As Instant as held: off by default, nothing taken off by default, whole Actions, what turned it on",
  [instantMode(holder(undefined)), instantMode(holder({ on: true, reduce: 1, source: "wild-round" })), instantMode(holder({ on: true, reduce: -2 }))],
  [{ on: false, reduce: 0, source: "" }, { on: true, reduce: 1, source: "wild-round" }, { on: true, reduce: 0, source: "" }]);
const on0 = { on: true, reduce: 0 }, on1 = { on: true, reduce: 1 };
check("its button: a Standard Maneuver of a set cost, while on; its cost less the box, none below nothing (Wild Round's 0: the whole of it)",
  [fitsAsInstant(m("standard", 2), on0), fitsAsInstant(m("standard", 1), { on: false, reduce: 0 }), fitsAsInstant(m("instant", 0), on0),
   fitsAsInstant(m("standard", 1, { actionCostOpen: true }), on0), fitsAsInstant(m("standard", 1, { actionCostMax: 3 }), on0),
   instantActionCost(m("standard", 2), on0), instantActionCost(m("standard", 2), on1), instantActionCost(m("standard", 1), { on: true, reduce: 3 })],
  [true, false, false, false, false, 2, 1, 0]);
check("an effect's grant: on, that many off, whose", instantGranted(0, "wild-round"),
  { "flags.dbu-ttrpg.instantMode": { on: true, reduce: 0, source: "wild-round" } });
check("used by its button: made as an Instant, the cost paid as it is; the sheet's rows and Unique Abilities ask it",
  [UM.includes('const used = await useManeuver(actor, { ...maneuver, type: "instant" }, technique ? { techniqueId: item.id } : {});'),
   UM.includes('if (used && cost && game.combat?.started) await spendActions(actor, cost, "standard");'),
   SH.includes("instantMode: fitsAsInstant(maneuver, instantMode(this.actor)),"), SH.includes("instantMode: !grantedBy && fitsAsInstant(definitionOf(item), instantMode(actor)),"),
   read("templates", "parts", "actor-unique-abilities.hbs").includes('data-action="useAsInstant"')], [true, true, true, true, true]);
const instantRows = render({ maneuverGroups: [{ key: "standard", label: "Standard", active: true, count: 1, maneuvers: [{ ...row, instantMode: true }] }] });
const instantManage = render({ combatWindow: { maneuvers: true },
  maneuverManage: { label: "Standard", picks: [], outOfSequence: { on: false, actions: 1 }, instant: { on: true, reduce: 1 } } });
check("drawn: the row's name makes it an Instant - no Instant button beside it (the owner's, 2026-12-21); Manage's As Instant ticked, its box",
  [instantRows.includes('class="maneuver-name rollable" data-action="useAsInstant" data-item-id="m1"'),
   instantRows.includes('class="maneuver-control" data-action="useAsInstant"'), instantManage.includes('name="flags.dbu-ttrpg.instantMode.on" checked'),
   /name="flags\.dbu-ttrpg\.instantMode\.reduce" value="1"/.test(instantManage),
   read("templates", "parts", "actor-unique-abilities.hbs").includes('class="maneuver-control" data-action="useAsInstant"')], [true, false, true, true, false]);

// Its card says it (the user's report, 2026-11-29: a Maneuver used out of sequence through Manage posted "Standard"): out of sequence is
// carried on the Maneuver, and every card's type read off it - not only the attack's. Run here, the card's line as postManeuver works it.
{
  const from = CH.indexOf("export async function postManeuver(");
  const lines = CH.slice(CH.indexOf("  // Used out of sequence, however its card is posted", from), CH.indexOf("  const cost = (type.action", from));
  const labelOf = new Function("MANEUVER_TYPES", "maneuver", "asOutOfSequence", `${lines}; return label;`);
  const TYPES = { standard: { label: "Standard Maneuver" }, instant: { label: "Instant Maneuver" }, outOfSequence: { label: "Out-of-Sequence" } };
  check("a card's type: Out-of-Sequence when used so - Manage's toggle on the Maneuver, or the caller's word; else its own; an Instant one Instant",
    [labelOf(TYPES, { type: "standard", usedOutOfSequence: true }, false), labelOf(TYPES, { type: "standard" }, true),
     labelOf(TYPES, { type: "standard" }, false), labelOf(TYPES, { type: "instant" }, false)],
    ["Out-of-Sequence", "Out-of-Sequence", "Standard Maneuver", "Instant Maneuver"]);
  check("the use marks it as it begins", UM.includes("if (outOfSequence) maneuver = { ...maneuver, usedOutOfSequence: true };"), true);
}

// Out of Sequence and As Instant never on together (the owner's, 2026-12-21): the one turned on turns the other off; the lists tinted.
{
  const getProperty = (object, key) => key.split(".").reduce((at, part) => at?.[part], object);
  const setProperty = (object, key, value) => {
    const parts = key.split(".");
    const last = parts.pop();
    const holder = parts.reduce((at, part) => (at[part] ??= {}), object);
    holder[last] = value;
  };
  const oneModeAtATime = new Function("foundry", "OOS_MODE", "INSTANT_MODE", "MARVELOUS_MODE", `${fn(UM, "oneModeAtATime")}; return oneModeAtATime;`)(
    { utils: { getProperty, setProperty } }, "outOfSequenceMode", "instantMode", "marvelousMode");
  const holding = (oos, instant, marvelous = false) => ({ getFlag: (scope, key) => ({ outOfSequenceMode: { on: oos, actions: 1 },
    instantMode: { on: instant, reduce: 0 }, marvelousMode: { on: marvelous } })[key] });
  const run = (who, changes) => { oneModeAtATime(who, changes); return changes; };
  const flagsOf = changes => changes.flags["dbu-ttrpg"];
  check("Out of Sequence turned on (by hand or an effect) turns As Instant off",
    flagsOf(run(holding(false, true), { flags: { "dbu-ttrpg": { outOfSequenceMode: { on: true, actions: 1 } } } })).instantMode, { on: false });
  check("As Instant turned on turns Out of Sequence off",
    flagsOf(run(holding(true, false), { flags: { "dbu-ttrpg": { instantMode: { on: true, reduce: 0, source: "" } } } })).outOfSequenceMode, { on: false });
  check("Manage's form ticking As Instant while Out of Sequence was on: the one that was off before wins",
    flagsOf(run(holding(true, false), { flags: { "dbu-ttrpg": { outOfSequenceMode: { on: true, actions: 1 }, instantMode: { on: true, reduce: 0 } } } })),
    { outOfSequenceMode: { on: false, actions: 1 }, instantMode: { on: true, reduce: 0 } });
  check("the other off already: nothing written for it; neither turned on: nothing touched",
    [flagsOf(run(holding(false, false), { flags: { "dbu-ttrpg": { outOfSequenceMode: { on: true, actions: 2 } } } })),
      run(holding(true, true), { system: { ki: { value: 3 } } })],
    [{ outOfSequenceMode: { on: true, actions: 2 } }, { system: { ki: { value: 3 } } }]);
  check("Marvelous Magic's mode turned on turns Out of Sequence and As Instant off; either of them turned on turns it off",
    [flagsOf(run(holding(true, true), { flags: { "dbu-ttrpg": { marvelousMode: { on: true } } } })),
      flagsOf(run(holding(false, false, true), { flags: { "dbu-ttrpg": { instantMode: { on: true, reduce: 0 } } } }))],
    [{ marvelousMode: { on: true }, outOfSequenceMode: { on: false }, instantMode: { on: false } }, { instantMode: { on: true, reduce: 0 }, marvelousMode: { on: false } }]);
  check("registered where the update is made", read("module", "dbu-ttrpg.mjs").includes('Hooks.on("preUpdateActor", (actor, changes) => { oneModeAtATime(actor, changes); });'), true);
  check("the Maneuvers lists soft yellow with As Instant on, soft blue with Out of Sequence on, the mode's word by the title",
    [TP.includes('<section class="panel{{#if maneuverManage.outOfSequence.on}} dbu-mode-oos{{else if maneuverManage.instant.on}} dbu-mode-instant{{/if}}">'),
      /\.panel\.dbu-mode-instant \.maneuver-list\.dbu-clist \{ background: #3a3523;/.test(read("styles", "dbu-ttrpg.css")),
      /\.panel\.dbu-mode-oos \.maneuver-list\.dbu-clist \{ background: #22303f;/.test(read("styles", "dbu-ttrpg.css"))], [true, true, true]);
}

// Marvelous Magic (4) - the Warlock's: a mode of the Unique Abilities tab in place of a button on each (the owner's, 2026-12-21).
{
  const { marvelousMode, fitsMarvelous } = new Function("game", "MARVELOUS_MODE", `${fn(UM, "marvelousMode")}\n${fn(UM, "marvelousUse")}\n${fn(UM, "fitsMarvelous")}
    return { marvelousMode, fitsMarvelous };`)({ combat: { id: "c1", round: 2 } }, "marvelousMode");
  const warlock = (on, usedRound, slot = true) => ({ system: { effects: { slots: { "unique.magicalInstant": slot } } },
    getFlag: (scope, key) => ({ marvelousMode: { on }, magicalInstantRound: usedRound })[key] });
  check("Marvelous Magic: only with Marvelous Magic (4); on; used this Combat Round",
    [marvelousMode(warlock(true, "c1:2", false)), marvelousMode(warlock(true, "c1:1")), marvelousMode(warlock(false, "c1:2"))].map(mode => [mode.open, mode.on, mode.used]),
    [[false, false, true], [true, true, false], [true, false, true]]);
  const ua = (type, cost) => ({ system: { type, actionCost: cost } });
  check("Marvelous Magic: a Magical Unique Ability, a Standard Maneuver of 1 Action - no other",
    [fitsMarvelous(ua("standard", 1), "magical"), fitsMarvelous(ua("standard", 2), "magical"), fitsMarvelous(ua("standard", 1), "physical"), fitsMarvelous(ua("instant", 1), "magical")],
    [true, false, false, false]);
  const UT = read("templates", "parts", "actor-unique-abilities.hbs");
  check("Marvelous Magic: its button at the TP row's right; its rows in the yellow box, used as Instants; no Instant button on each any more",
    [UT.includes('class="edit-toggle technique-summary-right dbu-marvelous{{#if uniqueAbilities.marvelous.on}} on{{/if}}" data-action="marvelousMagic"'),
      UT.includes('{{#if row.marvelous}} dbu-marvelous-row{{/if}}'), UT.includes('data-action="marvelousUse" data-item-id="{{row.itemId}}"'),
      UT.includes('data-action="magicalInstant"'), SH.includes("if (marvelous.on) rows.sort((a, b) => Number(Boolean(b.marvelous)) - Number(Boolean(a.marvelous)));")],
    [true, true, true, false, true]);
  check("Marvelous Magic: used, the mode off and the Combat Round's use written",
    SH.includes('return this.actor.update({ [`flags.dbu-ttrpg.${own ? "magicalInstantRound" : "anyInstantRound"}`]: mode.round, [`flags.dbu-ttrpg.${MARVELOUS_MODE}.on`]: false });'), true);
  // Freezing Tactics (1)'s (Brilliant Evolution, 2026-12-23): the same mode, any Unique Ability - a use of its own.
  const both = (magicalUsed, anyUsed, magical = true) => ({ system: { effects: { slots: { "unique.magicalInstant": magical, "unique.anyInstant": true } } },
    getFlag: (scope, key) => ({ marvelousMode: { on: true }, magicalInstantRound: magicalUsed, anyInstantRound: anyUsed })[key] });
  check("a Unique Ability of any type as an Instant: beside Marvelous Magic one of each a Round, alone named for what it is",
    [["", ""], ["c1:2", ""], ["", "c1:2"], ["c1:2", "c1:2"]].map(([m, a]) => (mode => [mode.used, fitsMarvelous(ua("standard", 1), "technical", mode), fitsMarvelous(ua("standard", 1), "magical", mode)])(marvelousMode(both(m, a))))
      .concat([[marvelousMode(both("", "", false)).name, marvelousMode(both("", "", false)).what]]),
    [[false, true, true], [false, true, true], [false, false, true], [true, false, false], ["Unique Ability as an Instant", "Unique Ability"]]);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
