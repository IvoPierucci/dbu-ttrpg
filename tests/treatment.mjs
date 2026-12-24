/**
 * The Treatment Maneuver: the first thing here that puts Life Points on somebody else.
 *
 * The healing: "2d10(bT) plus your Skill Bonus in Medicine", halved where the poison is taken off with it, capped at their maximum -
 * and what is reported is what actually went on. The poison: asked of a Poisoned Ally alone, nothing rolled for it (the site's text,
 * 2026-12-23).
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
globalThis.Handlebars = { escapeExpression: String };
globalThis.game = { combat: null, users: { activeGM: null } };

const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () =>
  JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") };
};

const { loadTraits, getTrait } = await import(modUrl("effects/traits.mjs"));
const { loadManeuvers, getManeuver, whyNotSpecial, MANEUVER_TYPES } =
  await import(modUrl("maneuvers.mjs"));
const { maneuverItemFrom, definitionOf } = await import(modUrl("use-maneuver.mjs"));
const { default: DBUCharacterData } = await import(modUrl("data/actor-character.mjs"));
await loadTraits();
await loadManeuvers();

const TRAIT = fs.readFileSync(path.join(TRAITS, "maneuvers", "treatment.dbu"), "utf8");
const USE = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
const INDEX = JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

/** One top-level function out of a module, sliced so it can be run. */
function source(text, name) {
  let at = text.indexOf(`function ${name}(`);
  if (at < 0) throw new Error(`no ${name}`);
  if (text.slice(at - 6, at) === "async ") at -= 6;
  return text.slice(at, text.indexOf("\n}\n", at) + 2);
}

// --- The Maneuver as the rulebook lists it -----------------------------------------------------
{
  check("listed", INDEX.traits.includes("maneuvers/treatment.dbu"), true);

  const tr = getManeuver("treatment");
  check("loaded as a Standard Maneuver", tr?.type, "standard");
  check("costing two Actions", tr.actionCost, 2);
  check("which is what a Standard Maneuver spends",
    MANEUVER_TYPES.standard.action, "standard");
  check("once a Combat Round", tr.usageLimit, { amount: 1, per: "round" });
  check("it is Special", tr.special, true);
  check("aimed at somebody", tr.requiresTarget, true);
  check("and it is not an attack", Boolean(tr.attacking), false);
  check("no Ki, which is what N/A means", tr.kiCost, 0);
  check("and none per Tier either", tr.kiCostPerTier ?? 0, 0);
  check("it is the flag it is", tr.treatment, true);
  check("its Exploitable line is carried as printed",
    tr.exploitable, "All adjacent Opponents.");

  for (const line of [
    "Target an Ally within your Melee Range",
    "Increase their Life Points by\n  2d10(bT) plus your Skill Bonus in Medicine",
    "you can reduce the amount of Life Points they gain by 1/2 to remove the\n  Combat Condition."
  ]) {
    check(`the entry says "${line.slice(0, 44).replace(/\n\s+/g, " ")}"`,
      TRAIT.includes(line), true);
  }

  const item = maneuverItemFrom(tr);
  check("the Item carries the flag", item.system.treatment, true);
  check("and reading it back gives it up",
    definitionOf({ id: "x", name: tr.name,
      system: { ...item.system, maneuverId: tr.id } }).treatment, true);

  // "2 Skill Ranks in Medicine give the Treatment Maneuver" - which was the obvious guess,
  // and the guess was worth nothing until it was said: the Dirty Trick is a Clash made with
  // Bluff and Bluff opens the Feint instead.
  check("Medicine is the Skill that opens it",
    DBUCharacterData.SKILLS.medicine.specialManeuver, "treatment");
  check("its healing reads a Bonus off it, and it opens no Clash",
    [source(USE, "healAlly").includes("skills?.medicine?.bonus"), tr.clash ?? null], [true, null]);

  const ranks = (n) => ({
    name: "Tizi",
    system: {
      effects: { slots: {} },
      specialManeuvers: [{ maneuver: "treatment", skill: "Medicine", ranks: n, needs: 2,
                           open: n >= 2 }]
    }
  });
  check("one Rank short, and the reason says by how much",
    whyNotSpecial(ranks(1), tr), "Treatment opens at 2 Ranks of Medicine, and Tizi has 1.");
  check("two Ranks opens it", whyNotSpecial(ranks(2), tr), null);
}

// --- Healing somebody else, run ------------------------------------------------------------------
{
  // `healAlly` is where the arithmetic lives. Run with the Roll and the write stubbed, so
  // what is checked is the numbers rather than the plumbing.
  let took = null;
  const rolled = () => took.formula;

  const healAlly = new Function(
    "Roll", "ChatMessage", "stub",
    `${source(USE, "healAlly").replace(
      'const { requestActorUpdate } = await import("./chat.mjs");',
      "const { requestActorUpdate } = stub;")}
     return healAlly;`)(
      class {
        constructor(formula, data) { took.formula = formula; took.data = data; }
        async evaluate() { this.total = TOTAL; }
        async toMessage(options) { took.flavor = options.flavor; }
      },
      { getSpeaker: () => ({}) },
      { requestActorUpdate: (actor, changes) => { took.written = changes; } });

  globalThis.TOTAL = 0;
  const run = async (baseTier, medicine, life, total, halved = false) => {
    globalThis.TOTAL = total;
    took = { formula: "", data: null, written: null, flavor: "" };
    const actor = {
      name: "Tizi",
      system: {
        baseTierOfPower: baseTier,
        skills: { medicine: { bonus: medicine } }
      }
    };
    const ally = { name: "Kuro", system: { life } };
    const ok = await healAlly(actor, ally, { name: "Treatment" }, halved);
    return { ok, ...took };
  };

  // To as high as theirs may go: a raised maximum (life.ceiling), never less than they have.
  check("up to a raised maximum, and no Life Points lost by one already past theirs",
    [(await run(1, 0, { value: 95, max: 99, ceiling: 120 }, 20)).written, (await run(1, 0, { value: 110, max: 99 }, 20)).written], [{ "system.life.value": 115 }, null]);
  // "2d10(bT)" is two dice per Base Tier of Power - the way every (bT) handful is read.
  check("two dice at Base Tier 1", (await run(1, 0, { value: 0, max: 99 }, 7)).formula,
    "2d10 + @bonus");
  check("four at Base Tier 2", (await run(2, 0, { value: 0, max: 99 }, 7)).formula,
    "4d10 + @bonus");
  check("ten at Base Tier 5", (await run(5, 0, { value: 0, max: 99 }, 7)).formula,
    "10d10 + @bonus");
  check("and never none, whatever the sheet says",
    (await run(0, 0, { value: 0, max: 99 }, 7)).formula, "2d10 + @bonus");

  // The Base Tier, not the current one: a Transformation does not make a doctor better at
  // medicine.
  check("read off the Base Tier of Power",
    source(USE, "healAlly").includes("actor.system.baseTierOfPower"), true);
  check("and never the current Tier",
    source(USE, "healAlly").includes("system.tierOfPower"), false);

  // "Plus your Skill Bonus in Medicine" - the Bonus, not a roll of it.
  check("the Medicine Skill Bonus rides the formula",
    (await run(1, 6, { value: 0, max: 99 }, 7)).data, { bonus: 6 });
  check("as a Bonus rather than a roll of the Skill",
    source(USE, "healAlly").includes("skills?.medicine?.bonus"), true);

  // What lands on them.
  check("what was rolled is what they get",
    (await run(1, 0, { value: 10, max: 99 }, 12)).written, { "system.life.value": 22 });
  check("capped at their maximum",
    (await run(1, 0, { value: 95, max: 99 }, 12)).written, { "system.life.value": 99 });
  check("and somebody already full is written nothing at all",
    (await run(1, 0, { value: 99, max: 99 }, 12)).written, null);
  check("which the card says rather than claiming a number that went nowhere",
    (await run(1, 0, { value: 95, max: 99 }, 12)).flavor.includes(
      "regains 4 Life Points - the rest had nowhere to go"), true);
  check("one Life Point is singular",
    (await run(1, 0, { value: 0, max: 99 }, 1)).flavor.includes("regains 1 Life Point"),
    true);

  // Halved with the poison taken off. Rounded down, which the entry does not say - the halvings here that round up say so.
  check("halved to take the poison off",
    (await run(1, 0, { value: 0, max: 99 }, 12, true)).written,
    { "system.life.value": 6 });
  check("and rounded down on an odd number",
    (await run(1, 0, { value: 0, max: 99 }, 13, true)).written,
    { "system.life.value": 6 });
  check("which the card says, with what it was halved from",
    (await run(1, 0, { value: 0, max: 99 }, 13, true)).flavor.includes(
      "(half of 13) and is no longer Poisoned"), true);
  check("and says nothing of the sort when it was not",
    (await run(1, 0, { value: 0, max: 99 }, 13)).flavor.includes("half of"), false);
}

// --- The poison, run --------------------------------------------------------------------------------
{
  // `treatAlly` with the question and the healing stubbed, so what is checked is the branching.
  const log = [];
  const treatAlly = new Function("ui", "askTreatment", "healAlly", "askDoctorRemoval", "stub",
    `${source(USE, "treatAlly").replace('const { setCondition } = await import("./conditions.mjs");', "const { setCondition } = stub;")}
     return treatAlly;`)(
      { notifications: { warn: text => { log.push(`warn:${text}`); } } },
      async () => { log.push("asked"); return ANSWER; },
      async (actor, ally, maneuver, halved) => { log.push(`healed:${halved}`); return true; },
      async () => "",
      { setCondition: async (actor, key, value) => { log.push(`${actor.name}:${key}=${value}`); } });

  let gave = null;
  const run = async (answer, poisoned, ally = true) => {
    globalThis.ANSWER = answer;
    log.length = 0;
    gave = await treatAlly({ uuid: "Actor.tizi", name: "Tizi" },
      ally ? { uuid: "Actor.kuro", name: "Kuro", system: { conditions: poisoned ? { poisoned: 1 } : {} } } : null, { name: "Treatment" });
    return [...log];
  };

  check("an Ally who is not Poisoned is never asked", await run({ cure: true }, false), ["healed:false"]);
  check("a Poisoned one is, healed in full where they say no", await run({ cure: false }, true), ["asked", "healed:false"]);
  check("halved, the poison off, nothing rolled", [await run({ cure: true }, true), gave], [["asked", "healed:true", "Kuro:poisoned=0"], true]);
  check("the question closed: healed in full, the Maneuver being paid for", [await run(null, true), gave], [["asked", "healed:false"], true]);
  check("no target is refused by name", [await run({ cure: false }, false, false), gave],
    [["warn:Tizi needs an Ally to treat. Target a token first."], false]);

  const ask = async picked => new Function("stub", `${source(USE, "askTreatment").replace('const { askPlayerChoice } = await import("./chat.mjs");',
    "const { askPlayerChoice } = stub;")}\nreturn askTreatment;`)({ askPlayerChoice: async () => picked })({ name: "Tizi" }, { name: "Kuro" });
  check("the question's three answers", [await ask("cure"), await ask("heal"), await ask(null)], [{ cure: true }, { cure: false }, null]);
}

console.log(`${failed} failing`);
process.exit(failed ? 1 : 0);
