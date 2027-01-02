/**
 * The attack Profile picker as the user designed it (2026-11-15): the Ki Wager on top, Wager Life Points beside it only while a
 * Profile allowing it is picked; a tab per Foundation - the Multi-Foundation Profiles in each, named and made with its Foundation
 * ("Energy Simple"), then its own; the Foundation taken from the tab, never asked after.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.argv[2];
const MAN = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};
const fn = name => {
  const at = MAN.indexOf(`function ${name}(`);
  if (at < 0) throw new Error(`no function ${name}`);
  return MAN.slice(at, MAN.indexOf("\n}\n", at) + 3);
};

globalThis.Handlebars = { escapeExpression: text => String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;") };
// A row as profileOption draws it, reduced to what the tabs hand it.
const profileOption = (profile, maneuver, actor, state, limits, { value, label }) => {
  const selected = state.first && !profile.spent;
  if (selected) state.onFirst();
  return `<row value="${value}" label="${label}"${selected ? " checked" : ""}/>`;
};
const { profileTabs, openProfileTab, profileTabsHtml, PROFILE_TABS } = new Function("profileOption", "favoredElement", "FOUNDATION_NOTES",
  `const PROFILE_TABS = new Map();\n${["profileTabs", "openProfileTab", "profileTabsHtml"].map(fn).join("\n")}
   return { profileTabs, openProfileTab, profileTabsHtml, PROFILE_TABS };`)(profileOption, (actor, id) => id === "elementalDark",
  { physical: "Physical note", energy: "Energy note", magic: "Magic note" });

const FOUNDATIONS = { physical: { label: "Physical" }, energy: { label: "Energy" }, magic: { label: "Magic" } };
const P = (id, label, foundations, extra = {}) => ({ id, label, foundations, ...extra });
const pool = [P("simple", "Simple", ["physical", "energy", "magic"]), P("combination", "Combination", ["physical", "energy", "magic"]),
  P("blitz", "Blitz", ["physical"]), P("beam", "Beam", ["energy"]), P("elementalDark", "Elemental (Dark)", ["magic"]),
  P("elementalFire", "Elemental (Fire)", ["magic"])];
const tabs = profileTabs({}, FOUNDATIONS, {}, pool, {});
check("a tab per Foundation: the Multi-Foundation Profiles in each, then its own, counted",
  tabs.map(tab => [tab.key, tab.multi.map(p => p.id), tab.own.map(p => p.id), tab.count]),
  [["physical", ["simple", "combination"], ["blitz"], 3], ["energy", ["simple", "combination"], ["beam"], 3],
   ["magic", ["simple", "combination"], ["elementalDark", "elementalFire"], 4]]);
check("one a Maneuver pins to a Foundation, in that tab alone",
  profileTabs({ profileFoundation: { combination: "physical" } }, FOUNDATIONS, {}, pool, {}).map(tab => tab.multi.map(p => p.id)),
  [["simple", "combination"], ["simple"], ["simple"]]);
const shut = profileTabs({}, FOUNDATIONS, {}, pool, { magic: "Magic Score below 3", energy: "Force below 3" });
check("a shut Foundation's tab: its reason, its Favored Elements alone - none, nothing",
  shut.map(tab => [tab.key, tab.reason, tab.count, tab.own.map(p => p.id)]),
  [["physical", "", 3, ["blitz"]], ["energy", "Force below 3", 0, []], ["magic", "Magic Score below 3", 1, ["elementalDark"]]]);

const html = profileTabsHtml(tabs, "energy", {}, {}, {});
check("drawn: the open tab active, its pane shown, the others hidden; no count on a tab (the user's, 2026-12-04)",
  [/data-profile-tab="energy"[^>]*>Energy<\/button>/.test(html), /class="dbu-profile-tab active"[^>]*data-profile-tab="energy"/.test(html),
   /data-profile-pane="energy">/.test(html), /data-profile-pane="physical" hidden>/.test(html)], [true, true, true, true]);
check("the Multi-Foundation rows named and valued with the tab's Foundation; its own by their names; the first in the open tab picked",
  [html.includes('<row value="energy|simple" label="Energy Simple" checked/>'), html.includes('<row value="physical|simple" label="Physical Simple"/>'),
   html.includes('<row value="energy|beam" label="Beam"/>'), (html.match(/ checked\/>/g) ?? []).length,
   html.includes("Any Foundation &middot; made as Energy")], [true, true, true, 1, true]);
const shutHtml = profileTabsHtml(shut, "physical", {}, {}, {});
check("a shut tab greyed with its reason; one with nothing to offer disabled",
  [/class="dbu-profile-tab dbu-profile-tab-shut"\s*data-profile-tab="energy" data-tooltip="Force below 3" disabled>/.test(shutHtml),
   /class="dbu-profile-tab dbu-profile-tab-shut"\s*data-profile-tab="magic" data-tooltip="Magic Score below 3">/.test(shutHtml)], [true, true]);

PROFILE_TABS.set("Actor.goku", "magic");
check("the tab that opens: the one last chosen from, while it offers something; else the first that does",
  [openProfileTab({ uuid: "Actor.goku" }, tabs), openProfileTab({ uuid: "Actor.goku" }, shut.map(tab => (tab.key === "magic") ? { ...tab, count: 0 } : tab)),
   openProfileTab({ uuid: "Actor.vegeta" }, tabs)], ["magic", "physical", "physical"]);

// Wired in the picker and the declaration.
const pick = /async function pickProfile\([^)]*\) \{[\s\S]*?\n\}/.exec(MAN)?.[0] ?? "";
const declare = /export async function declareAttack\([^)]*\) \{[\s\S]*?\n\}/.exec(MAN)?.[0] ?? "";
// The Ki Wager's and the Ki Point Cost's chips (ki-pools.mjs; the user's, 2026-11-28) in place of Wager Life Points, Wager Divine Ki and
// Pay with Narrative Stamina.
check("the Ki Point Cost's row on top, then the Ki Wager, a chip beside each - Life Points while the Profile picked allows them; the Ki Point Cost's chip; the tabs bound; the Foundation answered by the tab",
  // In the attack window (the user's, 2026-12-03): the pools on top, the Cost and the Wager in one box above the Effects.
  [pick.includes('        attackPoolsHtml(maneuver, actor)}</div>') && pick.includes('<div class="dbu-aw-box dbu-aw-ki">${wager}</div>'), pick.includes('${chipFor("wagerPool", costStart, lifeAlways ? "data-life-always " : "")}')
     // One row now (the user's, 2026-12-04): the Cost as written with its real value, and its chip, beside the Wager.
     && pick.includes('<span class="dbu-wager-cost"><span>Ki Point Cost</span><span class="dbu-aw-cost-pay"><span class="dbu-aw-cost" data-aw-cost${(noProfileCost !== null)')
     // The Cost's row above the Wager's (the user's, 2026-11-29), read top to bottom.
     && (pick.indexOf("<span>Ki Point Cost</span>") < pick.indexOf("<span>Ki Wager</span>")),
   pick.includes("bindProfileTabs(root);\n      bindAttackPools(root);") && pick.includes("wireKiChips(root, actor, {"),
   pick.includes("String(root.querySelector('input[name=\"profile\"]:checked')?.value ?? \"\").split(\"|\")"),
   pick.includes("if (foundation) PROFILE_TABS.set(actor?.uuid ?? \"\", foundation);"),
   declare.includes("const foundation = (tabFoundation && available.includes(tabFoundation))")], [true, true, true, true, true, true]);
check("a row says whether its Profile allows a Life wager, for the box beside the Ki Wager",
  MAN.includes('data-cost-written="${Handlebars.escapeExpression(kiCostWritten(maneuver, profile.id))}"${profile.wagerFromLife ? " data-life" : ""}'), true);

// The tabs at work, on a small DOM: a tab shows its pane and picks its first row where the picked one is not in it; the Life box follows.
{
  const el = (attrs = {}) => ({ dataset: { ...(attrs.dataset ?? {}) }, hidden: Boolean(attrs.hidden), checked: Boolean(attrs.checked),
    disabled: Boolean(attrs.disabled), name: attrs.name ?? "", classList: { set: new Set(attrs.cls ?? []), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); } },
    listeners: {}, addEventListener(type, f) { this.listeners[type] = f; }, children: attrs.children ?? [],
    querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; },
    querySelectorAll(sel) { return (attrs.find ?? (() => []))(sel, this); } });
  const radio = (value, life = false, pane) => { const r = el({ name: "profile", dataset: life ? { life: "" } : {} }); r.value = value; r.pane = pane; return r; };
  const radios = [radio("physical|simple", false, "physical"), radio("physical|blitz", false, "physical"),
    radio("magic|simple", false, "magic"), radio("magic|elementalDark", true, "magic")];
  // One group, as a browser keeps radios of one name: ticking one unticks the rest.
  for (const r of radios) {
    let on = false;
    Object.defineProperty(r, "checked", { get: () => on, set: value => { if (value) for (const o of radios) if (o !== r) o.uncheck(); on = Boolean(value); } });
    r.uncheck = () => { on = false; };
  }
  radios[0].checked = true;
  const panes = ["physical", "magic"].map(key => el({ dataset: { profilePane: key }, hidden: key !== "physical",
    find: (sel, self) => radios.filter(r => (r.pane === key) && (sel.includes(":checked") ? r.checked : sel.includes(":not(:disabled)") ? !r.disabled : true)) }));
  const tabButtons = ["physical", "magic"].map(key => el({ dataset: { profileTab: key }, cls: (key === "physical") ? ["active"] : [] }));
  const chip = el({ dataset: { pool: "lp" } });
  const root = el({ find: sel => {
    if (sel === '[data-ki-chip="wagerPool"]') return [chip];
    if (sel === "[data-profile-tab]") return tabButtons;
    if (sel === "[data-profile-pane]") return panes;
    const pane = /\[data-profile-pane="(\w+)"\]/.exec(sel); if (pane) return panes.filter(p => p.dataset.profilePane === pane[1]);
    if (sel === 'input[name="profile"]:checked') return radios.filter(r => r.checked);
    return [];
  } });
  const setKiChip = (each, pool) => { each.dataset.pool = pool; };
  new Function("setKiChip", `${fn("bindProfileTabs")}; return bindProfileTabs;`)(setKiChip)(root);
  const before = chip.dataset.pool;
  tabButtons[1].listeners.click({ preventDefault() {} });
  const afterTab = [panes.map(p => p.hidden), radios.filter(r => r.checked).map(r => r.value), tabButtons.map(t => t.classList.set.has("active"))];
  radios.forEach(r => { r.checked = r.value === "magic|elementalDark"; });
  chip.dataset.pool = "lp";
  root.listeners.change({ target: { name: "profile" } });
  const withDark = chip.dataset.pool;
  radios.forEach(r => { r.checked = r.value === "magic|simple"; });
  root.listeners.change({ target: { name: "profile" } });
  check("at work: the wager's chip off Life Points where the Profile allows none; a tab shows its pane and picks its first row; Elemental (Dark) keeps it; another puts it back to Ki",
    [before, afterTab, withDark, chip.dataset.pool],
    ["ki", [[true, false], ["physical|simple", "magic|simple"].filter(v => v === "magic|simple"), [false, true]], "lp", "ki"]);
}

// The pools on top (the user's): now and after, paid as the system pays; a number short red, nothing said.
{
  const make = new Function("staminaForKi", "asksStamina", "maneuverKiCost", `const pilotedBy = () => null;\n${fn("divineSpared")}\n${fn("divineSparedAs")}\n${fn("attackPoolsHtml")}\n${fn("bindAttackPools")}
    return { attackPoolsHtml, bindAttackPools };`);
  const run = ({ system, stamina = 0, ask = false, cost = 9, wager = 0, ticks = {}, lifeShown = false, god = false }) => {
    const { attackPoolsHtml, bindAttackPools } = make(() => stamina, () => ask && stamina > 0, () => 0);
    const html = attackPoolsHtml({ profile: "any", godManeuver: god }, { system });
    const dataset = {};
    for (const [, key, value] of html.matchAll(/data-([a-z-]+)="([^"]*)"/g)) dataset[key.replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = value;
    const box = { dataset, innerHTML: "" };
    // What each chip is set to: the wager's (Life, Divine Ki), the cost's (Divine Ki, Narrative Stamina).
    const inputs = { wagerPool: { value: ticks.life ? "lp" : (ticks.divine ? "dkp" : (ticks.wagerStamina ? "ns" : "ki")) },
      costPool: { value: ticks.costDivine ? "dkp" : (ticks.stamina ? "ns" : "ki") } };
    const root = { addEventListener() {}, querySelector: sel => {
      if (sel === "[data-attack-pools]") return box;
      if (sel === 'input[name="profile"]:checked') return { dataset: { cost: String(cost) } };
      if (sel === 'input[name="kiWager"]') return { value: String(wager) };
      const name = /name="(\w+)"/.exec(sel)?.[1];
      return inputs[name] ?? null;
    } };
    bindAttackPools(root);
    // Life Points are always shown now (the attack window, the user's 2026-12-03): read where a wager takes some of them.
    return [...box.innerHTML.matchAll(/dbu-attack-pool (\w+)( short)?"><em>[^<]+<\/em>(-?\d+)<span[^>]*>&rarr;<\/span><b>(-?\d+)<\/b>/g)]
      .map(m => [m[1], Number(m[3]), Number(m[4]), Boolean(m[2])]).filter(row => (row[0] !== "life") || lifeShown || (row[1] !== row[2]));
  };
  const base = { ki: { value: 52, max: 70 }, capacity: { max: 14, spent: 4 }, life: { value: 84, max: 96 }, divineKi: {}, narrativeStamina: {} };
  check("Ki and Capacity: the cost and the wager off both; Capacity short, its number red",
    run({ system: base, cost: 9, wager: 3 }), [["ki", 52, 40, false], ["capacity", 10, -2, true]]);
  check("God Ki, Spend Divine Ki on: the cost in Divine Ki, the Divine wager too - each at half its Capacity, rounded up; Ki untouched",
    run({ system: { ...base, divineKi: { active: true, value: 40, max: 79 } }, cost: 9, wager: 5, ticks: { divine: true, costDivine: true } }),
    [["ki", 52, 52, false], ["capacity", 10, 2, false], ["divine", 40, 26, false]]);
  check("the cost's chip on Ki: the cost in Ki, the Divine Ki untouched",
    run({ system: { ...base, divineKi: { active: true, value: 5, max: 79 } }, cost: 9 }),
    [["ki", 52, 43, false], ["capacity", 10, 1, false], ["divine", 5, 5, false]]);
  check("the cost's chip on Narrative Stamina (an Elite's on Auto starts there): first for what Ki pays, off the Capacity too; its Capacity ignored, never red",
    run({ system: { ...base, capacity: { max: 14, spent: 20, ignored: true }, narrativeStamina: { max: 36 } }, stamina: 36, cost: 9, wager: 3,
      ticks: { stamina: true, wagerStamina: true } }),
    [["ki", 52, 52, false], ["capacity", -6, -6, false], ["stamina", 36, 24, false]]);
  // Two instances of paying (the user's, 2026-11-29): each chip its own - the Cost in Stamina and the wager in Ki, or the other way.
  check("the Cost and the Ki Wager each by its own chip: the Cost's Stamina and the wager's Ki; the Cost's Ki and the wager's Stamina",
    [run({ system: { ...base, narrativeStamina: { max: 36 } }, stamina: 36, cost: 9, wager: 3, ticks: { stamina: true } }),
     run({ system: { ...base, narrativeStamina: { max: 36 } }, stamina: 36, cost: 9, wager: 3, ticks: { wagerStamina: true } })],
    [[["ki", 52, 49, false], ["capacity", 10, 7, false], ["stamina", 36, 27, false]],
     [["ki", 52, 43, false], ["capacity", 10, 1, false], ["stamina", 36, 33, false]]]);
  check("on Ki: not the Stamina",
    run({ system: { ...base, narrativeStamina: { max: 36 } }, stamina: 36, ask: true, cost: 9 }).map(row => row.slice(0, 3)),
    [["ki", 52, 43], ["capacity", 10, 1], ["stamina", 36, 36]]);
  check("the wager's chip on Life Points: the wager off Life, still off the Capacity; on Ki, off the Ki",
    [run({ system: base, cost: 9, wager: 5, ticks: { life: true } }), run({ system: base, cost: 9, wager: 5 })],
    [[["ki", 52, 43, false], ["capacity", 10, -4, true], ["life", 84, 79, false]], [["ki", 52, 38, false], ["capacity", 10, -4, true]]]);
  check("a God Maneuver: its cost always in Divine Ki",
    run({ system: { ...base, divineKi: { active: true, value: 40, max: 79 } }, cost: 10, god: true }),
    [["ki", 52, 52, false], ["capacity", 10, 5, false], ["divine", 40, 30, false]]);
  check("Life Points always shown, untouched where no wager takes them", run({ system: base, cost: 9, wager: 3, lifeShown: true }),
    [["ki", 52, 40, false], ["capacity", 10, -2, true], ["life", 84, 84, false]]);
  check("on the window, above the Ki Wager; every row its cost",
    [MAN.includes('        attackPoolsHtml(maneuver, actor)}</div>'),
     MAN.includes("bindProfileTabs(root);\n      bindAttackPools(root);"),
     MAN.includes('value="${Handlebars.escapeExpression(value)}" data-cost="${cost}"\n           data-cost-written=')], [true, true, true]);
}

// The Ki Point Cost as written, its real value beside it in brackets (the user's, 2026-12-04); its numbers in attack-window.
check("shown for the Profile picked, as it changes", MAN.includes("costShown.dataset.value = String(picked.dataset.cost ?? 0);") && MAN.includes("    paintAttackCost(root);"), true);

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
