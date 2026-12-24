/**
 * Minion No More: More than a Minion and the Stand Out Traits it gives (the site's update, 2026-12-18).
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
globalThis.ui = { notifications: { warn: () => {}, error: () => {}, info: () => {} } };

const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () =>
  JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") };
};

const { loadTraits } = await import(modUrl("effects/traits.mjs"));
const { default: DBUCharacterData } = await import(modUrl("data/actor-character.mjs"));
const ALLIES = await import(modUrl("allies.mjs"));
const TYPES = await import(modUrl("actor-types.mjs"));
await loadTraits();

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");

/** What a model's parent has to be: a DataModel - the Actor, with its type. */
class ActorStub extends DataModel {
  static defineSchema() { return {}; }
}

const { getTrait } = await import(modUrl("effects/traits.mjs"));
const { compile } = await import(modUrl("effects/parser.mjs"));
const RACES = await import(modUrl("races.mjs"));
{
  const keep = foundry.utils.fetchJsonWithTimeout;
  foundry.utils.fetchJsonWithTimeout = async url => JSON.parse(read("races", String(url).split("/races/")[1]));
  await RACES.loadRaces();
  foundry.utils.fetchJsonWithTimeout = keep;
}

/** A racial Item with that file's script - `$choice`s written in as given - and that Option chosen, as adding it makes one. */
function itemOf(id, { fill = {}, option = null, n = 0 } = {}) {
  const trait = getTrait(id), chosen = option ? getTrait(option) : null;
  let script = String(trait.script ?? "");
  for (const token of ["$choice4", "$choice3", "$choice2", "$choice"]) if (token in fill) script = script.replaceAll(token, fill[token]);
  return { id: `i${n}`, uuid: `A.i${n}`, type: "racial", name: trait.name, flags: { "dbu-ttrpg": { sourceId: trait.id } },
    system: { script: [script, chosen ? `#@ option ${chosen.id} | ${chosen.name}\n${chosen.script}\n#@ end` : ""].filter(Boolean).join("\n\n"),
      chosen: chosen ? [{ key: "option", value: chosen.id, label: chosen.name }] : [] } };
}

/** A character of that race with these Items, prepared - at that share of its Life Points. */
function build(race, items, { lifeShare = 1 } = {}) {
  const parent = new ActorStub({}, { strict: false });
  Object.assign(parent, { type: "character", items, getFlag: () => undefined, uuid: "A.c", id: "c", documentName: "Actor" });
  const make = life => {
    const model = new DBUCharacterData({ powerLevel: 10, race, ...(life === null ? {} : { life: { value: life } }) }, { strict: false, parent });
    parent.system = model;
    model.prepareBaseData?.();
    model.prepareDerivedData();
    return model;
  };
  const first = make(null);
  return make(Math.floor(first.life.max * lifeShare));
}
const add = (model, key) => Number(model.effects.slots[key]?.add) || 0;
const STAND_OUT = ["stand-out-guy", "stand-out-alien", "stand-out-animal", "stand-out-arlian", "stand-out-creature", "stand-out-oni",
  "stand-out-robot", "stand-out-saibaman", "stand-out-tuffle", "stand-out-zooner"];

// --- The Factor, its Factor Trait, the Stand Out Traits --------------------------------------------------------------------------
{
  const factor = getTrait("minion-no-more"), trait = getTrait("more-than-a-minion");
  check("Minion No More (Any Minion Race, 1, You are not a Minion.): More than a Minion - Body, compiling; 2 Attributes and 2 Skills chosen; a Stand Out Trait",
    [[String(factor.requirement).trim(), Number(factor.maximumFactor), factor.prerequisites, Boolean(String(factor.note ?? "").trim())],
     [trait.owner, trait.category, trait.choose, trait.choose2, trait.choose3, trait.choose4, trait.grantsOther, Number(trait.grantsOtherCount),
      trait.grantsPerk ?? "", trait.optionsByRace ?? ""]],
    [["Any Minion Race", 1, "You are not a Minion.", true],
     ["minion-no-more", "body", "attribute", "attribute", "skill", "skill", "stand-out", 1, "", ""]]);
  const RACIAL = await import(modUrl("racial.mjs"));
  check("the 10 Stand Out Traits: Other Traits of their group, Body, in the page's order, compiling; a Race's Prerequisite said, never refused",
    [STAND_OUT.map((id, at) => [getTrait(id)?.kind, getTrait(id)?.owner, getTrait(id)?.category, Number(getTrait(id)?.order), compile(getTrait(id).script).errors.length]),
     RACIAL.OTHER_GROUPS["stand-out"], RACIAL.otherTraitUnfit(getTrait("stand-out-alien"), "alien"), RACIAL.otherTraitUnfit(getTrait("stand-out-alien"), "robot"),
     RACIAL.otherTraitUnfit(getTrait("stand-out-guy"), "robot")],
    [STAND_OUT.map((id, at) => ["other", "stand-out", "body", at + 1, 0]), "Stand Out", "", "Prerequisite: Alien Race", ""]);
  const animal = ["stand-out-savage", "stand-out-pack-animal", "stand-out-clever", "stand-out-mystical"];
  const robot = ["stand-out-assault-robot", "stand-out-guard-robot", "stand-out-friend-robot", "stand-out-aid-robot"];
  check("Stand Out Animal's and Robot's (4): the Option Beast of a Kind (2) or Purpose (2) chose, followed - compiling",
    [getTrait("stand-out-animal").optionsFollow, animal.map(id => [getTrait(id)?.optionOf, getTrait(id)?.follows, compile(getTrait(id)?.script ?? "x").errors.length]),
     getTrait("stand-out-robot").optionsFollow, robot.map(id => [getTrait(id)?.optionOf, getTrait(id)?.follows, compile(getTrait(id)?.script ?? "x").errors.length]),
     [getTrait("stand-out-savage").holdsState, Number(getTrait("stand-out-savage").holdsStateLevel)]],
    ["beast-of-a-kind", animal.map((id, at) => ["stand-out-animal", ["savage-animal", "pack-animal", "clever", "mystical-animal"][at], 0]),
     "purpose", robot.map((id, at) => ["stand-out-robot", ["assault-robot", "guard-robot", "friend-robot", "aid-robot"][at], 0]), ["feral", 2]]);
  // Pack Animal: an Option's own Talent choice, kept under its Trait (racial.mjs talentChoiceSource) - asked as a Trait's is.
  check("Pack Animal: a Teamwork Talent chosen as its Trait's own would be - the spec with the Option, none without; Stand Out Guy any",
    [RACIAL.talentChoiceSource(getTrait("stand-out-animal"), ["stand-out-pack-animal"]).grantsTalentChoiceFrom,
     RACIAL.grantSpecsOf(getTrait("stand-out-animal"), ["stand-out-pack-animal"]).some(spec => spec.kind === "talent"),
     RACIAL.grantSpecsOf(getTrait("stand-out-animal"), ["stand-out-clever"]).some(spec => spec.kind === "talent"),
     RACIAL.grantSpecsOf(getTrait("stand-out-guy"), []).some(spec => spec.kind === "talent")],
    ["teamwork", true, false, true]);
  check("the old Options by race gone, and what only they used",
    [Boolean(getTrait("mtm-alien")), Boolean(getTrait("mtm-zooners")), /optionsByRace/.test(read("module", "racial.mjs")),
     /moreThanMinion|tufflePoint|data-tuffle-point/.test(read("module", "data", "actor-character.mjs") + read("module", "sheets", "actor-character-sheet.mjs")
       + read("templates", "parts", "actor-progression.hbs"))],
    [false, false, false, false]);
}

// --- On a character -------------------------------------------------------------------------------------------------------------
{
  const plain = build("robot", []);
  const more = build("robot", [itemOf("more-than-a-minion", { fill: { $choice: "agility", $choice2: "insight", $choice3: "perception", $choice4: "stealth" } })]);
  check("More than a Minion: (1) the Racial Life Modifier 2 higher; (2) the two Attributes a Score higher, the two Skills a Rank",
    [more.racialLifeModifier - plain.racialLifeModifier, more.attributes.agility.score - plain.attributes.agility.score,
     more.attributes.insight.score - plain.attributes.insight.score, more.attributes.force.score - plain.attributes.force.score,
     add(more, "skill.perception.ranks"), add(more, "skill.stealth.ranks")],
    [2, 1, 1, 0, 1, 1]);
  const guy = build("robot", [itemOf("stand-out-guy")]);
  const T = guy.tierOfPower, bT = guy.baseTierOfPower;
  check("Stand Out Guy: Wound and Soak 1(T); Life and Ki Points 1 more each Power Level",
    [add(guy, "wound"), add(guy, "soakValue"), add(guy, "life.perLevel"), add(guy, "ki.perLevel"), guy.life.max - plain.life.max > 0], [T, T, 1, 1, true]);
  const robot = build("robot", [itemOf("stand-out-robot")]), creature = build("creature", [itemOf("stand-out-creature")]);
  const saiba = build("saibaman", [itemOf("stand-out-saibaman")]), oni = build("oni", [itemOf("stand-out-oni")]);
  const animal = build("animal", [itemOf("stand-out-animal")]), alien = build("alien", [itemOf("stand-out-alien")]);
  check("Robot: Surgency 1(T) with no Power; Creature: Surgency 1(bT); Saibaman: half its Racial Life Modifier (down) (bT); Oni: the Area of Rule 2 "
    + "Magnitudes larger; Animal: Steadfast Dice 1; Alien: Skill Improvement TP 3",
    [add(robot, "surgency"), add(creature, "surgency"), add(saiba, "surgency"), add(oni, "areaOfRule.magnitude"), add(animal, "steadfast.dice"),
     add(alien, "techniquePoints.perSkillImprovement")],
    [robot.tierOfPower, creature.baseTierOfPower, Math.floor(Math.max(saiba.racialLifeModifier, 0) / 2) * saiba.baseTierOfPower, 2, 1, 3]);
  // Stand Out Animal (3): Fight or Flight (1) from below Bruised.
  const bruised = (items, share) => build("animal", items, { lifeShare: share });
  const fof = itemOf("fight-or-flight", { n: 1 });
  const [without, withIt] = [bruised([fof], 0.4), bruised([fof, itemOf("stand-out-animal", { n: 2 })], 0.4)];
  check("Stand Out Animal (3): at Bruised, Fight or Flight (1)'s Soak - with it, not without",
    [without.threshold?.key, add(without, "soakValue"), add(withIt, "soakValue") > 0], ["bruised", 0, true]);
}

// --- Wired --------------------------------------------------------------------------------------------------------------------
{
  const RC = read("module", "racial.mjs"), AC = read("module", "data", "actor-character.mjs"), RG = read("module", "effects", "registry.mjs");
  const CH = read("module", "chat.mjs"), US = read("module", "use-maneuver.mjs"), MN = read("module", "maneuvers.mjs"), AL = read("module", "allies.mjs");
  const GE = read("module", "gear.mjs"), MO = read("module", "effects", "moments-runtime.mjs");
  check("wired: a fourth choice; the Stand Out Advantage box; Mystical's AoE or Charge; the Guard Robot's step; the Oni's Wound and Soak to those it "
    + "rules; the Arlian's reach; a Trait's own Apparel Bonus; Savagery's Signature; Petite Genius with Opponents; Spite gained; the Healing Surge "
    + "without Surgency; a State held at a Level",
    [RC.includes("if (file.choose3 && file.choose4 && !has(`${file.id}#4`)) gaps.push({ kind: \"choice\", which: 4 });"),
     RC.includes("script = fillChoice(script, \"$choice4\", fourth.value);"),
     US.includes("const standOut = standOutOffered.find(entry => entry.def.id === answers.standOutAdvantage)?.def;"),
     MN.includes("if ((slots[\"standOut.mystical\"] === true) && favoredElement(actor, declared.profile)) {"),
     CH.includes("- ((attack.guardPlated ?? []).includes(entry.uuid) ? 1 : 0)"), CH.includes("if (!result?.wound) guardRobotButtons(message, answering, container);"),
     AC.includes("const rulers = this.parent ? alliesRuling(this.parent, \"standOut.oniRule\") : [];"),
     RG.includes("script: `[passive]\\nwound += ${value};\\nsoakValue += ${value};`"),
     AL.includes("return reach ? withinSquares(actor, token, reach) : adjacent(actor, token);"),
     GE.includes("getTrait?.(item.flags?.[\"dbu-ttrpg\"]?.sourceId ?? \"\")].filter(Boolean))"),
     CH.includes("if (actor.system?.effects?.slots?.[\"standOut.savageSignature\"] === true) {"),
     CH.includes("const opponentsToo = actor.system?.effects?.slots?.[\"standOut.petiteOpponents\"] === true;"),
     MO.includes("[\"spite\", \"spite-gained\"],"),
     CH.includes("...(Number.isFinite(maneuver.surgencyShare) ? { surgencyShare: maneuver.surgencyShare } : {}) })) {"),
     AC.includes("[held]: Math.max(Math.max(1, Number(def.holdsStateLevel) || 1), Number(this.states?.[held]) || 0)")],
    Array(15).fill(true));
  check("the Racial Traits and States it reaches into: Feral's Signatures, Surging's Fatigued, Savagery (1) in Apparel, the Animal Traits from below "
    + "Bruised, Petite Genius with an Opponent",
    [getTrait("feral").script.includes("!holdsTrait(\"stand-out-creature\")"), getTrait("surging").script.includes("!holdsTrait(\"stand-out-creature\")"),
     getTrait("savagery").script.includes("holdsTrait(\"stand-out-saibaman\")"), getTrait("ferocious-assault").script.includes("holdsTrait(\"stand-out-animal\")"),
     getTrait("fight-or-flight").script.includes("holdsTrait(\"stand-out-animal\")"), getTrait("petite-genius").script.includes("holdsTrait(\"stand-out-tuffle\")"),
     MN.includes("const below = (actor.system.effects?.slots?.[\"standOut.animalBruised\"] === true)")],
    Array(7).fill(true));
}

// --- What waited on Minions: Ruler (2), Exploiting Minions -------------------------------------------------------------------
{
  const COND = await import(modUrl("effects/conditions.mjs"));
  const blocks = id => compile(getTrait(id).script).program.blocks.filter(b => b.mode !== "passive")
    .map(b => `${b.mode}/${b.moment}${b.modifiers?.outOfSequence ? "+oos" : ""}`);
  const brood = { documentName: "Actor", type: "minion", id: "b", uuid: "A.b", system: { master: "boss", minion: true }, getFlag: (s, k) => (k === "minionKind") ? "brood" : undefined };
  const goop = { ...brood, getFlag: (s, k) => (k === "minionKind") ? "goop" : undefined };
  const other = { ...brood, system: { master: "someone", minion: true } };
  const keep = globalThis.fromUuidSync;
  globalThis.fromUuidSync = uuid => ({ "A.b": brood, "A.g": goop, "A.o": other })[uuid] ?? null;
  const ask = uuid => COND.PREDICATES.defeatedBrood({ data: { parent: { id: "boss" } }, context: { defeatedUuid: uuid } });
  const answers = [ask("A.b"), ask("A.g"), ask("A.o")];
  globalThis.fromUuidSync = keep;
  const CH = read("module", "chat.mjs");
  check("Ruler (2): a Minion's Damage to an Opponent, a stack of Overwhelm for its Master; Exploiting Minions: your Brood Minion Defeated - the "
    + "Basic Attack of the Clearing Profile out of sequence, once a Round",
    [blocks("ruler"), compile(getTrait("ruler").script).errors.length, blocks("exploiting-minions"), compile(getTrait("exploiting-minions").script).errors.length,
     answers, read("module", "effects", "parser.mjs").includes('"defeatedBrood",'),
     CH.includes('if (ruler && !duelLoser && areOpponents(armsUser, target)) await answerFor(ruler, "minion-damage", { minionUuid: armsUser.uuid });'),
     CH.includes('return (await useManeuver(actor, { ...basic, profile: "clearing" }, { outOfSequence: true })) ? undefined : UNSPENT;')],
    [["triggered/minion-damage", "triggered/power"], 0, ["triggered/ally-defeated+oos"], 0, [true, false, false], true, true, true]);
}

// --- The race list: the Minion Races under their own divider, last --------------------------------------------------------------
{
  const options = RACES.raceOptions();
  const minion = options.filter(option => option.minionRace).map(option => option.value).sort();
  const SH = read("module", "sheets", "actor-character-sheet.mjs"), TP = read("templates", "parts", "actor-progression.hbs");
  check("the race list: the nine Minion Races marked, given apart, under a \"Minion Races\" group after the rest",
    [minion, SH.includes("context.raceOptions = races.filter(option => !option.minionRace && !(onMinion && option.noMinion && !option.selected));"),
     SH.includes("context.minionRaceOptions = races.filter(option => option.minionRace);"),
     TP.indexOf('<optgroup label="Minion Races">') > TP.indexOf("{{#each raceOptions as |race|}}")],
    [["alien", "animal", "arlian", "creature", "oni", "robot", "saibaman", "tuffle", "zooner"], true, true, true]);
}

// --- Who it is for: a Minion Race, not a Minion ----------------------------------------------------------------------------------
{
  const RACIAL = await import(modUrl("racial.mjs"));
  const trait = getTrait("more-than-a-minion");
  const minion = { type: "minion", system: { race: "saibaman", duplicate: false } };
  const character = { type: "character", system: { race: "saibaman" } };
  check("More than a Minion: dimmed for a race that is no Minion Race and on a Minion's sheet; not on a character of a Minion Race",
    [Boolean(RACIAL.racialTraitUnfit(trait, "saiyan")), RACIAL.racialTraitUnfit(trait, "saibaman"), RACIAL.racialTraitUnfit(trait, "tuffle"),
     RACIAL.minionRacialUnfit(trait, minion, []), RACIAL.minionRacialUnfit(trait, character, []), getTrait("minion-no-more").notMinion],
    [true, "", "", "Its Racial Factor's Prerequisite is not met: you are a Minion", "", true]);
}

// --- Found by its Factor's name ---------------------------------------------------------------------------------------------------
{
  const SE = read("module", "search.mjs"), SH = read("module", "sheets", "actor-character-sheet.mjs");
  const RACIAL = await import(modUrl("racial.mjs"));
  check("Add Racial Trait: a Factor Trait found by its Racial Factor's name too - More than a Minion by \"Minion No More\"",
    [RACIAL.factorName(getTrait("more-than-a-minion").owner),
     SH.includes('${(trait.kind === "factors") ? `data-also="${escape(factorName(trait.owner))}"` : ""}'),
     SE.includes("for (const option of options) option.hidden = !optionMatches(option, input.value);"),
     SE.includes('.find(option => optionMatches(option, input.value))?.dataset.featureOption ?? "";'),
     SE.includes('|| String(option.dataset.also ?? "").split("|").some(name => name && namePrefixMatches(name, typed));')],
    ["Minion No More", true, true, true, true]);
}

// The Stand Out Trait chosen as More than a Minion is gained: the ten, never an Option of one (Aid Robot, Savage) - tried in Foundry
// 2026-12-19, the list held the eight Options too; a Race it asks for and the character lacks said beside its name.
{
  const racial = read("module", "racial.mjs");
  check("the granted Other Trait's list leaves the Options out and says a missing Race", [
    racial.includes("return traitsOfKind(\"other\", spec.group).filter(trait => !trait.optionOf && (keep.includes(trait.id) || !had.has(trait.id))"),
    racial.includes("return [each.id, why ? `${each.name} (${why})` : each.name];"),
    // Its pencil's window, the only place it is chosen but the race's (nothing asked as it is gained, 2026-12-22).
    racial.includes("const pool = traitsOfKind(\"other\", spec.group).filter(trait => !trait.optionOf &&"),
    racial.includes("choose: plan.choose, noteOf: trait => otherTraitUnfit(trait, races) });")], [true, true, true, true]);
}

console.log(failed ? `\n${failed} failing` : "\n0 failing");
