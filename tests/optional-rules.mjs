/**
 * Optional Rules (module/optional-rules.mjs; the owner's, 2026-12-20): which are in play is one world setting, changed by the GM alone and
 * seen by every player; the Settings tab's two views, chosen at its top; a collapsible list a group, with its Add window.
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const require = createRequire(`${APP}/package.json`);
const Handlebars = require("handlebars");
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
const modUrl = p => pathToFileURL(path.join(ROOT, "module", p)).href;

let failures = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
}

// --- The setting --------------------------------------------------------------------------------------------------------------------
const store = new Map();
const registered = {};
let reset = 0;
let rendered = 0;
const actor = { reset: () => { reset++; }, sheet: { rendered: true, render: () => { rendered++; } } };
globalThis.game = {
  user: { isGM: false },
  actors: [actor],
  settings: {
    register: (scope, key, config) => { registered[`${scope}.${key}`] = config; store.set(`${scope}.${key}`, config.default); },
    get: (scope, key) => { if (!(`${scope}.${key}` in registered)) throw new Error("not registered"); return store.get(`${scope}.${key}`); },
    set: async (scope, key, value) => { store.set(`${scope}.${key}`, value); registered[`${scope}.${key}`].onChange?.(value); return value; }
  }
};

const R = await import(modUrl("optional-rules.mjs"));

check("before the setting is registered, no rule is in play (nothing throws)", [R.optionalRule("stamina"), R.optionalRules()], [false, {}]);
R.registerOptionalRules();
const config = registered["dbu-ttrpg.optionalRules"];
check("one world setting, not in Foundry's own settings menu, empty by default",
  [config.scope, config.config, config.type === Object, config.default], ["world", false, true, {}]);
check("every Minor Optional Rule kept, in the page's order - Style Change, Full Power Mastery, Ping Pong and United Transformation left out",
  R.OPTIONAL_RULE_KEYS,
  ["profileBuyout", "offGuard", "stamina", "desperation", "overkill", "limitBreakingTraining", "greaterEnhancement", "factorRestoration",
    "earnedScaling", "tension"]);
check("each has its name, its short line and its own words",
  R.OPTIONAL_RULE_GROUPS.flatMap(group => group.rules).every(rule => rule.name && rule.short && (rule.text.length > 100)), true);
check("the Minor ones are their own group, as the page is", R.OPTIONAL_RULE_GROUPS.map(group => [group.key, group.label]),
  [["minor", "Minor Optional Rules"]]);

check("a player cannot put a rule in play", [await R.setOptionalRule("stamina", true), R.optionalRule("stamina")], [false, false]);
game.user.isGM = true;
check("the GM can", [await R.setOptionalRule("stamina", true), R.optionalRule("stamina"), R.optionalRules()], [true, true, { stamina: true }]);
check("and every character is worked out again, its open sheet drawn again", [reset, rendered], [1, 1]);
check("a key that is no rule is refused", [await R.setOptionalRule("pingPong", true), R.optionalRules()], [false, { stamina: true }]);
await R.setOptionalRule("overkill", true);
await R.setOptionalRule("stamina", false);
check("taken out, it is gone from what is stored", R.optionalRules(), { overkill: true });
check("the view: each group's rules, which are in play, and how many",
  R.optionalRuleGroupsView().map(group => [group.key, group.count, group.active.map(rule => rule.key), group.rules.length]),
  [["minor", 1, ["overkill"], 10]]);
{
  const before = store.get("dbu-ttrpg.optionalRules");
  await R.setOptionalRule("tension", true);
  check("a change stores a new object - the one Foundry held is never changed in place",
    [before, store.get("dbu-ttrpg.optionalRules")], [{ overkill: true }, { overkill: true, tension: true }]);
  await R.setOptionalRule("tension", false);
}

// --- The Add window: the GM's clicks only -------------------------------------------------------------------------------------------
const SOURCE = read("module", "optional-rules.mjs");
check("the Add window: a player's click does nothing", SOURCE.includes("if (!pressed || !gm) return;"), true);
check("the Add window: a player's toggles read-only, not greyed out", SOURCE.includes('${gm ? "" : " readonly"}'), true);
check("the setting changed: every character re-prepared, the tokens' own too", SOURCE.includes("canvas?.tokens?.placeables"), true);

// --- Overkill ---------------------------------------------------------------------------------------------------------------------
check("Overkill: more than 1/3 of the Maximum Life Points, rounded up - 34 of 100 (1/3 is 34), not 34 itself",
  [R.overkills(34, 100), R.overkills(35, 100), R.overkills(41, 120), R.overkills(40, 120), R.overkills(5, 0)], [false, true, true, false, false]);
const CHAT = read("module", "chat.mjs");
const COMBAT = read("module", "combat.mjs");
check("Overkill: the Damage written with what silences the Defeat - only while the rule is in play, Complete Annihilation's first",
  CHAT.includes(': ((optionalRule("overkill") && overkills(damage, target.system.life?.max)) ? { dbuSilenced: "Overkill" } : {})),'), true);
check("Overkill: nothing on Defeated offered - beginDefeat silenced as by Complete Annihilation, its card naming why",
  [COMBAT.includes('silencedBy: (typeof options.dbuSilenced === "string") ? options.dbuSilenced : "" });'),
    COMBAT.includes('`${silencedBy || "Complete Annihilation"}: no Triggered/Defeated effect can answer it.`'),
    COMBAT.includes("if (!silenced) await fireMoment(actor, \"defeated\", { damage: 0 });")], [true, true, true]);

// --- Tension ----------------------------------------------------------------------------------------------------------------------
check("Tension: Stress Bonus -4, +2 a Health Threshold below - Healthy -4, Bruised -2, Injured 0, Critical +2",
  ["healthy", "bruised", "injured", "critical"].map(R.tensionStress), [-4, -2, 0, 2]);
check("below the Injured Health Threshold: Injured or Critical (a Threshold is a line)",
  ["healthy", "bruised", "injured", "critical"].map(R.belowInjured), [false, false, true, true]);
const DATA = read("module", "data", "actor-character.mjs");
check("Tension: in the Stress Bonus while it is in play, its own line on the hover",
  [DATA.includes('const tension = optionalRule("tension") ? tensionStress(this.threshold.key) : null;'),
    DATA.includes('...((tension === null) ? [] : [{ label: "Tension", value: tension }])')], [true, true]);
check("Tension: an Unmastered Transformation's Legend Realized only below Injured - not counted as had either",
  CHAT.includes('if (tension && item && !T.isMastered(item) && !belowInjured(actor.system?.threshold?.key)) return;'), true);
check("Tension: the first 3 Combat Rounds - counted as had, not rolled (after it is written down)",
  /legendRealized`\]: \{ encounter, names: \[\.\.\.names, key\],\s*kinds: kind \? \[\.\.\.kinds, kind\] : kinds \} \}\);[\s\S]{0,300}if \(tension && encounter && \(\(Number\(game\.combat\?\.round\) \|\| 0\) <= 3\)\) return;/.test(CHAT), true);
check("Tension: the first Legend Realized of the Encounter below Injured doubles its Life Points, once an Encounter",
  [CHAT.includes('&& (actor.getFlag?.(SCOPE, "tensionLegend") !== game.combat.id);'),
    CHAT.includes("const lifeGain = (roll.total + extra) * both * (shedding ? 2 : 1) * (tensionFirst ? 2 : 1);"),
    CHAT.includes("...(tensionFirst ? { [`flags.${SCOPE}.tensionLegend`]: game.combat.id } : {}),")], [true, true, true]);
check("Tension: no Burst Limit offered for an Unmastered Transformation unless below Injured",
  [CHAT.includes('const held = optionalRule("tension") && !belowInjured(actor.system?.threshold?.key) && !isMastered(actor.items.get(entered) ?? {});'),
    CHAT.includes("|| ((transformationOwnerOf(actor, entry.sourceId) === entered) && !held));")], [true, true]);

// --- The sheet ----------------------------------------------------------------------------------------------------------------------
const SHEET = read("module", "sheets", "actor-character-sheet.mjs");
check("the sheet's actions: the view and the Add window",
  [SHEET.includes("settingsSection: DBUCharacterSheet._onSettingsSection,"), SHEET.includes("addOptionalRules: DBUCharacterSheet._onAddOptionalRules,")],
  [true, true]);
check("the view kept on the sheet, not the actor; Optional Rules or Settings",
  SHEET.includes('this.#settingsSection = (target.dataset.key === "optional") ? "optional" : "settings";'), true);
check("the setting registered at init", read("module", "dbu-ttrpg.mjs").includes("registerOptionalRules();"), true);

// --- The template -------------------------------------------------------------------------------------------------------------------
Handlebars.registerHelper("eq", (a, b) => a === b);
const template = Handlebars.compile(read("templates", "parts", "actor-settings.hbs"));
const base = { tabs: { settings: { cssClass: "active" } }, system: { debug: {} }, editable: true, allies: [], minionsList: [], specialties: [] };
const settingsView = template({ ...base, settingsSection: { settings: true, optional: false }, optionalRuleGroups: R.optionalRuleGroupsView() });
check("the Settings view: the selector at the top, Settings active; the settings below; no Optional Rules list",
  [/dbu-tf-section active" data-action="settingsSection" data-key="settings"/.test(settingsView), settingsView.includes("Trait lists"),
    settingsView.includes("dbu-optional-group")], [true, true, false]);
const groups = R.optionalRuleGroupsView().map(group => ({ ...group, open: true }));
const optionalView = template({ ...base, isGM: false, settingsSection: { settings: false, optional: true }, optionalRuleGroups: groups });
check("the Optional Rules view: Optional Rules active; the settings not there",
  [/dbu-tf-section active" data-action="settingsSection" data-key="optional"/.test(optionalView), optionalView.includes("Trait lists")],
  [true, false]);
check("a collapsible list for the Minor Optional Rules, how many are in play by its name, its Add button in its title",
  [/<details class="trait-group dbu-optional-group" data-section="optional-minor"/.test(optionalView),
    /Minor Optional Rules\s*<span class="trait-count">1<\/span>\s*<button type="button" class="edit-toggle" data-action="addOptionalRules" data-group="minor"/.test(optionalView)],
  [true, true]);
check("closed by its owner, it stays closed", /data-section="optional-minor"\s*>/.test(template({ ...base, settingsSection: { optional: true },
  optionalRuleGroups: groups.map(group => ({ ...group, open: false })) })), true);
check("open unless closed", SHEET.includes("open: this.#openSections[`optional-${group.key}`] ?? true"), true);
check("in it, the rules in play - only those", [optionalView.includes('data-optional-rule="overkill"'), optionalView.includes('data-optional-rule="stamina"')],
  [true, false]);
check("a player's Add hover says the ARC chooses", optionalView.includes("the ARC chooses them"), true);
const none = template({ ...base, settingsSection: { settings: false, optional: true },
  optionalRuleGroups: groups.map(group => ({ ...group, active: [], count: 0 })) });
check("none in play: said", none.includes("None in play."), true);

if (failures) console.log(`${failures} FAIL`);
else console.log("all optional-rules checks pass");
