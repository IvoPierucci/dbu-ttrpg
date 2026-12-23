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
check("every Minor Optional Rule kept, in the page's order, then the Variant Rules (the owner's link, 2026-12-21) - Style Change, Full Power Mastery, Ping Pong and United Transformation left out",
  R.OPTIONAL_RULE_KEYS,
  ["profileBuyout", "offGuard", "stamina", "desperation", "overkill", "limitBreakingTraining", "greaterEnhancement", "factorRestoration",
    "earnedScaling", "tension", "awakeningPoints", "withoutLimit", "alternateLife"]);
check("each has its name, its short line and its own words",
  R.OPTIONAL_RULE_GROUPS.flatMap(group => group.rules).every(rule => rule.name && rule.short && (rule.text.length > 100)), true);
check("the Minor ones are their own group, as the page is", R.OPTIONAL_RULE_GROUPS.map(group => [group.key, group.label]),
  [["minor", "Minor Optional Rules"], ["variant", "Variant Rules"]]);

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
  [["minor", 1, ["overkill"], 10], ["variant", 0, [], 3]]);
{
  const before = store.get("dbu-ttrpg.optionalRules");
  await R.setOptionalRule("tension", true);
  check("a change stores a new object - the one Foundry held is never changed in place",
    [before, store.get("dbu-ttrpg.optionalRules")], [{ overkill: true }, { overkill: true, tension: true }]);
  await R.setOptionalRule("tension", false);
}

// --- The Add window: the GM's clicks only -------------------------------------------------------------------------------------------
const SOURCE = read("module", "optional-rules.mjs");
const SHEET = read("module", "sheets", "actor-character-sheet.mjs");
check("the Add window: a player's click does nothing; one write at a time", SOURCE.includes("if (!pressed || !gm || busy) return;"), true);
check("each window of this file writes one click at a time (a second read the value before the first was written)",
  [SOURCE.includes("if (!pressed || pressed.disabled || !editable || busy) return;"), (SOURCE.match(/finally \{ busy = false; \}/g) ?? []).length], [true, 4]);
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
    CHAT.includes("const lifeGain = kiOnly ? 0 : (roll.total + extra) * both * (shedding ? 2 : 1) * (tensionFirst ? 2 : 1);"),
    CHAT.includes("...(tensionFirst ? { [`flags.${SCOPE}.tensionLegend`]: game.combat.id } : {}),")], [true, true, true]);
check("Tension: no Burst Limit offered for an Unmastered Transformation unless below Injured",
  [CHAT.includes('const held = optionalRule("tension") && !belowInjured(actor.system?.threshold?.key) && !isMastered(actor.items.get(entered) ?? {});'),
    CHAT.includes("|| ((transformationOwnerOf(actor, entry.sourceId) === entered) && !held));")], [true, true]);

// --- Stamina ----------------------------------------------------------------------------------------------------------------------
await R.setOptionalRule("stamina", false);
check("Stamina: below 1/2, 1/4, 1/10, 1/20 of the Maximum before Ki Multiplier - exactly the fraction is the Threshold above",
  [50, 49, 25, 24, 10, 9, 5, 4, 0].map(ki => R.staminaThreshold(ki, 100)?.key ?? "energetic"),
  ["energetic", "worn", "worn", "tired", "tired", "exhausted", "exhausted", "dire", "dire"]);
check("Stamina: no Maximum to measure against, no Threshold", R.staminaThreshold(0, 0), null);
const { compile } = await import(modUrl("effects/parser.mjs"));
check("Stamina: each Threshold's penalties a script that compiles",
  R.STAMINA_THRESHOLDS.map(each => compile(`[passive]\n${each.script}`).errors.length), [0, 0, 0, 0]);
check("Stamina: Worn the Wound Roll alone; the others every Combat Roll and the Stress Bonus",
  R.STAMINA_THRESHOLDS.map(each => each.script), ["wound -= 1(bT);", "combatRolls -= 1(bT);\nstressBonus -= 1;",
    "combatRolls -= 2(bT);\nstressBonus -= 1(bT);", "combatRolls -= 3(bT);\nstressBonus -= 2(bT);"]);
const tired = { _dbuKiMaxBase: 100, system: { ki: { value: 20, max: 200 }, baseTierOfPower: 2, conditions: {} } };
check("Stamina: nothing on the sheet while the rule is not in play", R.staminaView(tired), null);
await R.setOptionalRule("stamina", true);
const view = R.staminaView(tired);
check("Stamina: measured against the Maximum before Ki Multiplier (100, not the 200 doubled); Tired at base Tier 2 - Combat Rolls -2, Stress -1",
  [view.key, view.label, view.combat, view.wound, view.stress, view.rows.map(row => [row.label, row.at, row.here])],
  ["tired", "Tired", 2, 0, 1, [["Worn", 50, false], ["Tired", 25, true], ["Exhausted", 10, false], ["Dire", 5, false]]]);
check("Stamina: Dire at base Tier 2 - Combat Rolls -6, Stress -4; Worn - the Wound -2 alone",
  [R.staminaView({ ...tired, system: { ...tired.system, ki: { value: 3 } } }), R.staminaView({ ...tired, system: { ...tired.system, ki: { value: 40 } } })]
    .map(each => [each.key, each.combat, each.wound, each.stress]), [["dire", 6, 0, 4], ["worn", 0, 2, 0]]);
const bursting = R.staminaView({ ...tired, system: { ...tired.system, conditions: { [R.BURST_OF_POWER_MARK]: 1 } } });
check("Stamina: Burst of Power - its Threshold said, ignored, nothing taken off", [bursting.key, bursting.ignored, bursting.combat, bursting.stress],
  ["tired", true, 0, 0]);
check("Stamina: an odd Maximum - the line at the Ki Points it begins below, rounded up (37.5 -> below 38)",
  R.staminaView({ ...tired, _dbuKiMaxBase: 75 }).rows[0].at, 38);
const REG = read("module", "effects", "registry.mjs");
check("Stamina: its penalties gathered as a program named for its Threshold, none while the rule is out or Burst of Power holds",
  [REG.includes("entries.push(...staminaPrograms(actor, report));"), REG.includes('if (!optionalRule("stamina") || !actor?.system?.ki) return [];'),
    REG.includes("if ((Number(actor.system.conditions?.[BURST_OF_POWER_MARK]) || 0) > 0) return [];"),
    REG.includes("sourceName: `Stamina (${here.label})`")], [true, true, true, true]);
const BURST = read("traits", "maneuvers", "burst-of-power.dbu");
check("Burst of Power: an Instant, 1/Encounter, every character's, listed while Stamina is in play; its mark till the end of the turn",
  [/^type: instant$/m.test(BURST), /^usageLimit: 1\/encounter$/m.test(BURST), /^source: Core Rule$/m.test(BURST), /^optionalRule: stamina$/m.test(BURST),
    BURST.includes("gain(burst-of-power-mark);\nexpires(burst-of-power-mark, turn);"), R.BURST_OF_POWER_MARK],
  [true, true, true, true, true, "burst-of-power-mark"]);
check("an Optional Rule's Maneuver: read from its file, hidden while its rule is out",
  [read("module", "maneuvers.mjs").includes('optionalRule: String(trait.optionalRule ?? "").trim(),'),
    SHEET.includes("if (rule && !optionalRule(rule)) return true;")], [true, true]);
// The Combat tab and the header, rendered.
{
  Handlebars.registerHelper("numberFormat", (value, options) => { const n = Number(value) || 0; return (options.hash.sign && (n >= 0)) ? `+${n}` : String(n); });
  Handlebars.registerHelper("checked", value => (value ? "checked" : ""));
  const combat = Handlebars.compile(read("templates", "parts", "actor-combat.hbs"));
  const ctx = { tabs: { combat: { cssClass: "active" } }, system: { threshold: { key: "bruised", label: "Bruised", penalty: 2 } },
    steadfastBoxes: [{ key: "bruised", label: "Bruised", at: 150, here: true }, { key: "injured", label: "Injured", at: 100 },
      { key: "critical", label: "Critical", at: 50 }], threshold: {}, steadfast: {}, combatRolls: {}, capacity: {}, aptitudes: {} };
  const on = combat({ ...ctx, stamina: view, penaltyCell: { total: 4, stress: 1, tip: "t" } });
  const off = combat({ ...ctx, stamina: null, penaltyCell: { total: 2, stress: 0, tip: "t" } });
  check("the Combat tab: the Stamina Threshold box beside the Health Threshold's; its names above the Health Thresholds', the one stood in marked",
    [on.includes("<em>Stamina Threshold</em><span>Tired"), /<tr class="dbu-stamina-row">[\s\S]*?<\/tr>\s*<tr>\s*<th scope="col" class="here">Bruised/.test(on),
      /<th scope="col" class="here" data-tooltip="Tired: Combat Rolls -1\(bT\), Stress Bonus -1">Tired <span>\(&lt;25\)<\/span>/.test(on)], [true, true, true]);
  check("the Penalties cell: the Stamina Combat Rolls summed in, the Stress beside it; neither without the rule",
    [/class="dbu-penalty" data-tooltip="t">-4 &middot; Stress -1<\/td>/.test(on), /class="dbu-penalty" data-tooltip="t">-2<\/td>/.test(off),
      off.includes("Stamina Threshold"), off.includes("dbu-stamina-row")], [true, true, false, false]);
  const header = Handlebars.compile(read("templates", "parts", "actor-header.hbs"));
  const bar = header({ actor: { name: "A", img: "" }, system: { life: {}, ki: {}, divineKi: {} }, capacity: {},
    kiLines: [{ label: "Worn", at: 50, percent: 25 }, { label: "Dire", at: 5, percent: 2.5 }] });
  check("the header's Ki bar: a mark where each Stamina Threshold begins, as tall as the bar, its name on hover alone (the owner's, 2026-12-22)",
    [bar.includes('<span class="dbu-pool-line bare" style="left: 25%"'), bar.includes('<span class="dbu-pool-line bare" style="left: 2.5%"'),
      bar.includes('data-tooltip="Worn below 50 Ki Points"'), /<em>(Worn|Dire)/.test(bar),
      /\.dbu-pool-line\.bare \{\s*top: 0;\s*bottom: 0;\s*width: 9px;/.test(read("styles", "dbu-ttrpg.css"))], [true, true, true, false, true]);
  check("the sheet: the Ki lines against the Maximum as it is (doubled or not), the Penalties cell's sum",
    [SHEET.includes("percent: Math.min(100, (row.at / kiMax) * 100) })) : [];"),
      SHEET.includes("context.penaltyCell = { total: health + (stamina?.combat ?? 0), stress: stamina?.stress ?? 0, tip: tips.join(\"<br>\") };")],
    [true, true]);
}
await R.setOptionalRule("stamina", false);

// --- Desperation ------------------------------------------------------------------------------------------------------------------
{
  const MAN = read("module", "maneuvers.mjs");
  const USE = read("module", "use-maneuver.mjs");
  check("Desperation: a box 'LP extra Ki Wager' in the attack window's Options, while the rule is in play; at most 1/2 of the Capacity Rate",
    [MAN.includes('+ (optionalRule("desperation") ? section("Desperation", (() => {'),
      MAN.includes("const most = Math.floor((Number(actor?.system?.capacity?.max) || 0) / 2);"),
      MAN.includes('<span>LP extra Ki Wager</span><input type="number" name="desperationLife" value="0" min="0" max="${most}"${used ? " disabled" : ""}/>')],
    [true, true, true]);
  check("Desperation: read held to the box's most, added to the Ki Wager (every effect reads the whole wager), kept apart as desperationLife",
    [MAN.includes("? Math.min(Math.max(0, Math.floor(Number(desperateBox.value)) || 0), Number(desperateBox.max) || 0) : 0;"),
      MAN.includes("const kiWager = wagered + desperationLife;"), MAN.includes("...(desperationLife ? { desperationLife } : {}),")], [true, true, true]);
  check("Desperation: its Life Points not paid as Ki - the Ki Point Cost, the wager paid apart, a Divine Ki wager",
    [MAN.includes(": Math.max(0, (declared?.kiWager ?? 0) - desperationLifeOf(declared)));"),
      USE.includes(": Math.max(0, (Number(declared?.kiWager) || 0) - desperationLifeOf(declared));"),
      MAN.includes("const divine = declared?.wagerFromDivine ? Math.max(0, (declared.kiWager ?? 0) - desperate) : 0;"),
      MAN.includes("const wageredDivine = declared?.wagerFromDivine ? Math.max(0, (Number(declared?.kiWager) || 0) - desperationLifeOf(declared)) : 0;")],
    [true, true, true, true]);
  check("Desperation: paid out of the Life Points, none of the Capacity; once a Combat Encounter",
    [MAN.includes('await actor.update({ "system.life.value": Math.max(0, life - ownLifeLoss(actor, desperate)),'),
      MAN.includes('...(game.combat?.id ? { "flags.dbu-ttrpg.desperationUsed": game.combat.id } : {}) });'),
      MAN.includes('return Boolean(game.combat?.id) && (actor?.getFlag?.("dbu-ttrpg", "desperationUsed") === game.combat.id);')],
    [true, true, true]);
  check("Desperation: a second Profile asking the wager again (wagerAgain) holds its Life Points back from the ceiling, and adds them again",
    [USE.includes("const current = Math.max(0, (Number(declared.kiWager) || 0) - desperate);"),
      USE.includes("return { ...declared, kiWager: Math.max(Math.min(floor, ceiling), Math.min(current, ceiling)) + (declared.wagerFromLife ? 0 : desperate) };"),
      USE.includes("return { ...declared, kiWager: wager + (fromLife ? 0 : desperate), wagerFromLife: fromLife, ...(fromLife ? { desperationLife: 0 } : {}) };")],
    [true, true, true]);
  // The two pure pieces, cut out and run.
  const cut = (name) => { const at = MAN.indexOf(`export function ${name}(`); return MAN.slice(at, MAN.indexOf("\n}\n", at) + 2).replace("export ", ""); };
  const fns = new Function("game", `${cut("desperationLifeOf")}\n${cut("desperationUsed")}\nreturn { desperationLifeOf, desperationUsed };`);
  const inCombat = fns({ combat: { id: "c1" } });
  const outside = fns({ combat: null });
  const usedIn = id => ({ getFlag: () => id });
  check("Desperation: what was added, a whole number, never below nothing",
    [inCombat.desperationLifeOf({ desperationLife: 7.6 }), inCombat.desperationLifeOf({ desperationLife: -3 }), inCombat.desperationLifeOf({})], [7, 0, 0]);
  check("Desperation: used in this Encounter, shut; in another, or outside one, open",
    [inCombat.desperationUsed(usedIn("c1")), inCombat.desperationUsed(usedIn("c0")), outside.desperationUsed(usedIn("c1"))], [true, false, false]);
}

// --- Off-Guard -------------------------------------------------------------------------------------------------------------------
{
  const MAN = read("module", "maneuvers.mjs");
  const USE = read("module", "use-maneuver.mjs");
  const CH = read("module", "chat.mjs");
  check("Off-Guard: a tick in the attack window's Options while the rule is in play, outside a Combat Encounter alone; read as offGuard",
    [MAN.includes('+ ((optionalRule("offGuard") && !game.combat?.started) ? section("Off-Guard", `<label class="dbu-aw-opt"'),
      MAN.includes('<input type="checkbox" name="offGuard"/><span>They did not see it coming</span></label>'),
      MAN.includes(`...(root.querySelector('input[name="offGuard"]')?.checked ? { offGuard: true } : {}),`)], [true, true, true]);
  check("Off-Guard: a Clash (Impulsive/Corporeal) card each target, the target making it against the attacker, aimed at this attack",
    [USE.includes("if (card && declared?.offGuard) {"), USE.includes("await postSaveClash(target, actor, { maneuverName: `${maneuver.name} (Off-Guard)`, clashLabel: \"Off-Guard\","),
      USE.includes('saves: ["impulsive", "corporeal"], techniqueClash: { kind: "off-guard", attackMessageId: card.id, applied: false } });')],
    [true, true, true]);
  check("Off-Guard: settled apart - the attacker (the Defender) winning writes them on the attack and puts Guard Down on them; a reroll the other way takes them off",
    [CH.includes('if (tc.kind === "off-guard") return settleOffGuard(message, clash, tc);'), CH.includes('const caught = whoWonClash(clash.result) === "defender";'),
      CH.includes("else losers.delete(target.uuid);"),
      CH.includes("requestEdit(attackMessage, { type: \"attack\", attack: { ...attack, offGuardLosers: [...losers], offGuardSet: [...set] } });")],
    [true, true, true, true]);
  check("Off-Guard: its Damage doubled where it is worked out (the card and Deal Damage show it), after any halving",
    [CH.includes('const offGuard = (attack.offGuardLosers ?? []).includes(target.uuid) ? 2 : 1;'),
      CH.includes("const dealt = (ghostly || consumed) ? 0 : ((resistedBy ? Math.floor(unresisted / 2) : unresisted) * offGuard);")], [true, true]);
  check("Off-Guard: knocked through Injured or Critical by it - Defeated, their Life to its least; its Guard Down off as the Damage is dealt",
    [CH.includes('&& ["injured", "critical"].includes(DBUCharacterData.thresholdKey(floor, target.system.life.max, typicalMinion(target)));'),
      CH.includes("const lifeAfter = offGuardDown ? Math.min(floor, Number(target.system.life?.min) || 0) : floor;"),
      CH.includes('"system.life.value": lifeAfter,'),
      CH.includes('if (offGuarded && (attack.offGuardSet ?? []).includes(target.uuid)) await (await import("./conditions.mjs")).setCondition(target, "guard-down", 0);')],
    [true, true, true, true]);
}

// --- The sheet ----------------------------------------------------------------------------------------------------------------------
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

// --- Profile Buyout -------------------------------------------------------------------------------------------------------------
{
  const buyer = { getFlag: (scope, key) => ((scope === "dbu-ttrpg") && (key === "profilesBought")) ? ["blitz", "beam", "blitz", ""] : undefined };
  await R.setOptionalRule("profileBuyout", false);
  check("Profile Buyout: nothing bought counts while the rule is not in play (what was bought kept on the character)",
    [R.profilesBought(buyer), R.profileBuyoutSpent(buyer)], [[], 0]);
  await R.setOptionalRule("profileBuyout", true);
  check("Profile Buyout: each Profile once, 2 TP each; the rule gives 10", [R.profilesBought(buyer), R.profileBuyoutSpent(buyer), R.PROFILE_BUYOUT_TP],
    [["blitz", "beam"], 4, 10]);
  check("Profile Buyout: its button in the Optional Rules list", R.OPTIONAL_RULE_GROUPS[0].rules[0].button.action, "profileBuyout");
  const MAN = read("module", "maneuvers.mjs");
  const DATA2 = read("module", "data", "actor-character.mjs");
  check("Profile Buyout: through the Basic Attack, only the Multi-Foundation, an effect's (Glass, Time) and the bought - said on the picker's row",
    [MAN.includes('if (optionalRule("profileBuyout") && !profileHeldUnderBuyout(actor, profileId)) {'),
      MAN.includes("return ((profile.foundations ?? []).length > 1) || Boolean(profile.accessSlot) || profilesBought(actor).includes(profileId);")],
    [true, true]);
  check("Profile Buyout: +10 Total TP; the Profiles off TP Left with the Unique Abilities and Techniques; said on its hover",
    [DATA2.includes('+ (optionalRule("profileBuyout") ? PROFILE_BUYOUT_TP : 0);'),
      SHEET.includes("const together = spent + (techniques?.spent ?? 0) + profiles;"),
      read("templates", "parts", "actor-progression.hbs").includes("{{#if tpSummary.profiles}}, {{tpSummary.profiles}} on Profiles (Profile Buyout){{/if}}")],
    [true, true, true]);
  check("Profile Buyout: the window - the Multi-Foundation fixed, an effect's left out, a Foundation's Score said and its Profiles still bought",
    [SHEET.includes('const groups = [{ label: "Multi-Foundation", note: "yours already, for the Basic Attack", fixed: true,'),
      SHEET.includes("const why = whyNotThisFoundation(this.actor, key, foundation.label);"),
      SOURCE.includes('await actor.setFlag(SCOPE, "profilesBought", [...bought]);') || read("module", "optional-rules.mjs").includes('await actor.setFlag(SCOPE, "profilesBought", [...bought]);')],
    [true, true, true]);
  const withButton = template({ ...base, editable: true, settingsSection: { optional: true },
    optionalRuleGroups: R.optionalRuleGroupsView().map(group => ({ ...group, open: true })) });
  check("Profile Buyout in play: its row in the list, its Buy Profiles button", /data-optional-rule="profileBuyout"[\s\S]*?data-action="profileBuyout"[^>]*>Buy Profiles<\/button>/.test(withButton), true);
  await R.setOptionalRule("profileBuyout", false);
}

// --- Greater Enhancement ---------------------------------------------------------------------------------------------------------
{
  const TR = read("module", "transformations.mjs");
  const DP = read("traits", "transformations", "enhancements", "greater-enhancement", "traits", "dedicated-power.dbu");
  check("Greater Enhancement: Dedicated Power a Transcendent Trait, its Aspect and Tier of Power Requirement for the one it is put on, the rule's",
    [/^slot: transcendent$/m.test(DP), /^ownerAspects: Transcendent$/m.test(DP), /^optionalRule: greaterEnhancement$/m.test(DP), /^tierRequirementPlus: 1$/m.test(DP),
      DP.includes("agility.mod += 1(T);\nforce.mod += 1(T);\ntenacity.mod += 1(T);\nmagic.mod += 1(T);"), DP.includes("surgency += 1(T);"),
      DP.includes("capacity.maxFraction += 0.25;")], [true, true, true, true, true, true, true]);
  check("Greater Enhancement: its text the page's, a line an effect",
    DP.includes("  (4)-[1/Encounter]: As a Standard Maneuver with an Action Cost of 1 Action, activate the Burst Limit for this Transformation."), true);
  check("Greater Enhancement: the Aspect given while the rule is in play; one more Mastery for it; its Tier of Power 1 higher while Transcended",
    [TR.includes("given.push(...attachedTraits(item, items).filter(trait => trait.ownerAspects && (!trait.optionalRule || optionalRule(trait.optionalRule)))"),
      TR.includes('&& attachedTraits(owner, list).some(trait => trait.slot === "transcendent"));'),
      TR.includes('const plus = attachedTraits(item, items).filter(trait => trait.tierRequirementPlus && ((trait.slot !== "transcendent") || item?.system?.transcended))'),
      TR.includes("return Math.max(0, tier + scales + plus - (item?.system?.prelude ? 1 : 0));")], [true, true, true, true]);
  check("Greater Enhancement: Dedicated Power set aside while its rule is out of play - Transcended or not",
    TR.includes('if (trait?.optionalRule && !optionalRule(trait.optionalRule)) return "optional";'), true);
  check("Greater Enhancement: once per Character - Dedicated Power taken off whichever had it, put on the one chosen",
    [read("module", "optional-rules.mjs").includes('const old = Array.from(actor?.items ?? []).filter(each => (each.type === "racial") && (each.flags?.[SCOPE]?.sourceId === DEDICATED_POWER))'),
      read("module", "optional-rules.mjs").includes("await addRacialTrait(actor, trait, { transformation: itemId });"), R.DEDICATED_POWER],
    [true, true, "greater-enhancement-dedicated-power"]);
  const holder = { items: [{ type: "racial", flags: { "dbu-ttrpg": { sourceId: R.DEDICATED_POWER } }, system: { transformation: "enh1" } }] };
  check("Greater Enhancement: the one chosen read from where Dedicated Power is", [R.greaterEnhancementOf(holder), R.greaterEnhancementOf({ items: [] })], ["enh1", ""]);
  check("Greater Enhancement: the window's rows - the Enhancements, one that does not qualify said (unmastered, Transcendent, Beyond...)",
    [SHEET.includes('const barred = { transcendent: "Transcendent already", beyond: "Beyond", graded: "Graded", peaked: "Peaked", limited: "Limited", fading: "Fading" };'),
      SHEET.includes('if (item.id === chosen) ids.delete("transcendent");'), R.OPTIONAL_RULE_GROUPS[0].rules.find(rule => rule.key === "greaterEnhancement").button.action],
    [true, true, "greaterEnhancement"]);
}

// --- Earned Scaling ---------------------------------------------------------------------------------------------------------------
{
  const TR = read("module", "transformations.mjs");
  check("Earned Scaling: the most Higher Scales held to what was granted while the rule is in play (none granted, none)",
    [TR.includes('return optionalRule("earnedScaling") ? Math.min(most, earnedScalesOf(item)) : most;'),
      TR.includes('return Math.max(0, Math.floor(Number(item?.flags?.["dbu-ttrpg"]?.earnedScales) || 0));')], [true, true]);
  check("Earned Scaling: the window - a mastered Scaling Transformation a row, a button a Higher Scale it could have without the rule",
    [SHEET.includes("const rows = transformationItems(this.actor).filter(item => isMastered(item))"),
      SHEET.includes(".map(item => ({ id: item.id, label: item.name, most: mostScalesUnearned(item, items) })).filter(row => row.most > 0);"),
      read("module", "optional-rules.mjs").includes('if (granted(item.id) === scale) await item.unsetFlag(SCOPE, "earnedScales");'),
      R.OPTIONAL_RULE_GROUPS[0].rules.find(rule => rule.key === "earnedScaling").button.action], [true, true, true, "earnedScaling"]);
}

// --- Factor Restoration ----------------------------------------------------------------------------------------------------------
{
  const TR = read("module", "transformations.mjs");
  const RT = read("module", "race-traits.mjs");
  const FR = read("traits", "transformations", "awakenings", "factor-restoration", "factor-restoration.dbu");
  const RH = read("traits", "transformations", "awakenings", "factor-restoration", "traits", "reclaimed-heritage.dbu");
  check("Factor Restoration: a Lesser Awakening, Body, Any race, 1(bT) Stacks, Tier 1+, FO +1 MA +1 - offered while its rule is in play",
    [/^type: awakening$/m.test(FR), /^subtype: lesser$/m.test(FR), /^origin: body$/m.test(FR), /^racial: Any$/m.test(FR), /^maxStacks: 1\(bT\)$/m.test(FR),
      /^tier: 1\+$/m.test(FR), /^bonuses: FO \+1, MA \+1$/m.test(FR), /^optionalRule: factorRestoration$/m.test(FR)],
    [true, true, true, true, true, true, true, true]);
  check("Factor Restoration: each Stack asks the race Trait had again and the Attribute (not FO/MA) raised",
    [/^regainsExchanged: true$/m.test(FR), /^bonusPerStack: AG\/TE\/SC\/IN\/PE$/m.test(FR)], [true, true]);
  check("Factor Restoration: its text a line an effect, the owner's effects in the system's words",
    [RH.includes("\n  (1)-[Passive]: For each stack of this Awakening, regain access to a Secondary Racial Trait you exchanged for a Factor Trait.\n"),
      RH.includes("\n  (2)-[Passive]: When you gain a stack of this Awakening, select an Attribute (except FO/MA). Increase the Attribute Modifier Bonus of this Transformation for the selected Attribute by 1 (after calculating stacks).\n"),
      FR.includes("Racial Requirement: Any / Transformation Type: Awakening / Awakening Type: Lesser / Awakening Origin: Body / Prerequisite(s): You are missing a Secondary Racial Trait due to exchanging it for a Factor Trait / Maximum No of Stacks: 1(bT) / Tier of Power Requirement. 1+\n")],
    [true, true, true]);
  check("Factor Restoration: its choices on Reclaimed Heritage's Options tab (the owner's, 2026-12-21), one each a Stack; read a Stack each",
    [/^choicesOn: factor-restoration-reclaimed-heritage$/m.test(FR), TR.includes(".concat(stackChoicesOf(item, file), originalChoicesOf(item, file));"),
      TR.includes("const attribute = BONUS_ATTRIBUTES[rowChoice(item, `stackBonus${stack}`)];"), TR.includes("askStackPicks")], [true, true, true, false]);
  // stackChoicesOf, cut out and run on a character with two exchanged Secondary Racial Traits and a Primary one.
  {
    const at = TR.indexOf("function stackChoicesOf(");
    const stackChoicesOf = new Function("stacksOf", "rowChoice", "getTrait", "BONUS_ATTRIBUTES",
      `${TR.slice(at, TR.indexOf("\n}\n", at) + 2)}\nreturn stackChoicesOf;`)(
      (item) => item.system.stacks, (item, key) => String(item.system.choices.find(entry => entry.key === `choice:${key}`)?.value ?? ""),
      id => ({ "keen-sense": { name: "Keen Sense", importance: "secondary" }, "tough": { name: "Tough", importance: "secondary" },
        "core": { name: "Core", importance: "primary" } })[id],
      { AG: "agility", FO: "force", TE: "tenacity", SC: "scholarship", IN: "insight", MA: "magic", PE: "personality" });
    const factor = (name, exchangedFor) => ({ type: "racial", name, system: { factor: "f" }, flags: { "dbu-ttrpg": { exchangedFor } } });
    const item = { system: { stacks: 2, choices: [{ key: "choice:regained1", value: "tough" }] },
      parent: { items: [factor("Wild Sense", "keen-sense"), factor("Hard Hide", "tough"), factor("Odd Core", "core"),
        { type: "racial", name: "Own", system: {}, flags: {} }] } };
    const choices = stackChoicesOf(item, { regainsExchanged: true, bonusPerStack: "AG/TE/SC/IN/PE" });
    check("Factor Restoration: a Racial Trait and an Attribute a Stack - the Secondary ones exchanged, not one another Stack has back; not FO/MA",
      choices.map(choice => [choice.key, choice.label, choice.chosen, choice.options.map(option => option.value)]),
      [["regained1", "Racial Trait regained (Stack 1)", "tough", ["keen-sense", "tough"]],
        ["stackBonus1", "Attribute +1 (Stack 1)", "", ["AG", "TE", "SC", "IN", "PE"]],
        ["regained2", "Racial Trait regained (Stack 2)", "", ["keen-sense"]],
        ["stackBonus2", "Attribute +1 (Stack 2)", "", ["AG", "TE", "SC", "IN", "PE"]]]);
    check("Factor Restoration: the Racial Trait's option names the Factor Trait it was exchanged for", choices[0].options[0].label, "Keen Sense (for Wild Sense)");
    check("none for a Transformation whose file asks none", stackChoicesOf(item, {}), []);
  }
  check("Factor Restoration: the race Trait had again beside its Factor Trait, as a restored Factor's is",
    [RT.includes("if (!restored.has(factorOf(item)) && !regained.has(slot)) held.add(slot);"),
      RT.includes("&& !restored.has(factorOf(item)) && !regained.has(id))));"),
      RT.includes('const id = String((item.system?.choices ?? []).find(entry => entry?.key === `choice:regained${stack}`)?.value ?? "");')], [true, true, true]);
  // maxStacksOf, cut out and run.
  const at = TR.indexOf("export function maxStacksOf(");
  const maxStacksOf = new Function(`${TR.slice(at, TR.indexOf("\n}\n", at) + 2).replace("export ", "")}\n${
    (from => TR.slice(from, TR.indexOf("\n}\n", from) + 2))(TR.indexOf("function stacksWritten("))}\nreturn maxStacksOf;`)();
  check("a Maximum No of Stacks against the Tier: 1(bT) at base Tier 3 is 3, 1(T) the Tier, a number as it is, none written 1",
    [maxStacksOf({ maxStacks: "1(bT)" }, { system: { baseTierOfPower: 3, tierOfPower: 5 } }), maxStacksOf({ maxStacks: "1(T)" }, { system: { baseTierOfPower: 3, tierOfPower: 5 } }),
      maxStacksOf({ maxStacks: 3 }), maxStacksOf({}), maxStacksOf({ maxStacks: "1(bT)" }, null)], [3, 5, 3, 1, 1]);
  check("the Transformations tab's list: an Optional Rule's Awakening only while that rule is in play",
    fs.readFileSync(path.join(ROOT, "module", "transformation-menu.mjs"), "utf8").includes("&& (!file.optionalRule || optionalRule(file.optionalRule)))"), true);
}

// --- Awakening Points (a Variant Rule) ------------------------------------------------------------------------------------------
{
  const AW = { 1: [2, 1], 2: [3, 1], 3: [4, 2], 4: [5, 2], 5: [6, 3], 6: [7, 3], 7: [7, 4] };
  const MINION = { 1: [1, 0], 2: [1, 1], 3: [2, 1], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [4, 3] };
  const FUSION = { 1: [3, 1], 2: [4, 2], 3: [5, 3], 4: [6, 3], 5: [7, 4], 6: [8, 5], 7: [10, 6] };
  const total = table => Object.values(table).map(([lesserMax, greaterMax]) => R.awakeningPointsLeft({ lesserMax, greaterMax, lesser: 0, greater: 0 }));
  check("Awakening Points: the page's table is the Awakening Limit's Lesser + 2 x Greater - 4, 5, 8, 9, 12, 13, 15", total(AW), [4, 5, 8, 9, 12, 13, 15]);
  check("Awakening Points: a Minion's and a Fusion's worked out from theirs the same way (the owner's)", [total(MINION), total(FUSION)],
    [[1, 3, 4, 6, 7, 9, 10], [5, 8, 11, 12, 15, 18, 22]]);
  check("Awakening Points: a Lesser Stack 1, a Greater one 2; below 0 kept, not stopped",
    [R.awakeningPointsLeft({ lesserMax: 4, greaterMax: 2, lesser: 3, greater: 1 }), R.awakeningPointsLeft({ lesserMax: 2, greaterMax: 1, lesser: 3, greater: 2 })], [3, -3]);
  check("Awakening Points: the Transformations tab's chip in place of the counts, not for an Adversary (no Limit); the Fusion tab's too",
    [SHEET.includes('...((optionalRule("awakeningPoints") && !limit.none) ? { points: { left: awakeningPointsLeft(limit), over: awakeningPointsLeft(limit) < 0 } } : {})'),
      read("templates", "parts", "actor-transformations.hbs").includes("Remaining Awakening Points: {{tf.awakeningLimit.points.left}}</span>"),
      SHEET.includes('const points = (optionalRule("awakeningPoints") && !unlimited) ? awakeningPointsLeft(limit) : null;'),
      read("templates", "parts", "actor-fusion.hbs").includes("Remaining Awakening Points: {{f.awakenings.points.left}}")], [true, true, true, true]);
  check("Awakening Points: a Minion's said as Minion Awakening Points, not its Limit, while the rule is in play",
    read("templates", "parts", "actor-transformations.hbs").includes("{{#if tf.awakeningLimit.points}}Minion Awakening Points{{else}}Minion Awakening Limit{{/if}}, by its Master's base Tier of Power"), true);
}

// --- Without Limit (a Variant Rule) ----------------------------------------------------------------------------------------------
{
  const IM = read("module", "sheets", "item-maneuver-sheet.mjs");
  const PROG = read("templates", "parts", "actor-progression.hbs");
  check("Without Limit: an Attribute Addition's Score cap lifted as an Adversary's is - Skill Ranks untouched (not in the rule)",
    SHEET.includes('const withoutLimit = optionalRule("withoutLimit") && (benefit?.kind === "attributes");'), true);
  check("Without Limit: the Score cap not said on Progression",
    [SHEET.includes('context.withoutLimit = optionalRule("withoutLimit");'), PROG.includes("{{#unless racialGrants}}{{#unless withoutLimit}}"),
      PROG.includes('Attribute Scores{{#unless withoutLimit}} <span class="dbu-score-cap">&middot; cap {{system.attributeScoreCap}}</span>{{/unless}}')],
    [true, true, true]);
  check("Without Limit: no Signature Technique TP Limit - none said, nothing over it",
    [IM.includes("const cap = unlimited ? null : tierTpCap(baseTier);"), IM.includes("over: ((cap !== null) && (tp > cap)) ?"),
      read("templates", "parts", "technique-creation.hbs").includes("{{#if technique.reading.cap}} / {{technique.reading.cap}}{{/if}}")], [true, true, true]);
  check("Without Limit: no Awakening Limit said - the counts, Awakening Points, the one Super Awakening; the Fusion's neither",
    [SHEET.includes('awakeningLimit: ((this.#transformationSection === "awakening") && !optionalRule("withoutLimit")) ?'),
      SHEET.includes('const points = (optionalRule("awakeningPoints") && !unlimited) ? awakeningPointsLeft(limit) : null;'),
      read("templates", "parts", "actor-fusion.hbs").includes("{{#unless f.awakenings.unlimited}}<span class=\"panel-note")], [true, true, true]);
}

// --- Alternate Life Point Generation (a Variant Rule) ----------------------------------------------------------------------------
{
  const roller = { flags: { "dbu-ttrpg": { lifeRolls: { 2: 15, 3: 4, 5: 0, 31: 20 } } } };
  await R.setOptionalRule("alternateLife", false);
  check("Alternate Life: not in play, the usual 12 a Level (none worked out)", R.levelLifePoints(roller, 5), null);
  await R.setOptionalRule("alternateLife", true);
  check("Alternate Life: each Level after the first its roll, 12 where none (or 0) is written, up to the Level reached",
    [R.levelLifePoints(roller, 1), R.levelLifePoints(roller, 3), R.levelLifePoints(roller, 5), R.levelLifePoints({}, 4)], [0, 19, 43, 36]);
  await R.setOptionalRule("alternateLife", false);
  const DATA3 = read("module", "data", "actor-character.mjs");
  check("Alternate Life: the Maximum Life Points' Levels after the first from it, the rest as ever",
    [DATA3.includes("+ ((levelLife === null) ? (DBUCharacterData.LIFE_PER_LEVEL * (powerLevel - 1)) : levelLife)"),
      DATA3.includes("levelLife: levelLifePoints(this.parent, this.powerLevel)")], [true, true]);
  const OR = read("module", "optional-rules.mjs");
  check("Alternate Life: its window - Level 1 fixed, a box each other Level with a translucent 12, a 2d10 button beside it, nothing in chat",
    [OR.includes('? `<tr><td>1</td><td class="dbu-life-roll-fixed">-</td><td></td></tr>`'), OR.includes('placeholder="12" data-life-level="${level}"'),
      OR.includes('<i class="fa-solid fa-dice-d10"></i><i class="fa-solid fa-dice-d10"></i>'), OR.includes('const roll = await new Roll("2d10").evaluate();'),
      OR.includes("toMessage"), R.OPTIONAL_RULE_GROUPS[1].rules.find(rule => rule.key === "alternateLife").button.action,
      SHEET.includes("openLifeRollsWindow(this, DBUCharacterData.MAX_POWER_LEVEL);")], [true, true, true, true, false, "alternateLife", true]);
}

if (failures) console.log(`${failures} FAIL`);
else console.log("all optional-rules checks pass");
