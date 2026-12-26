/**
 * The only part of the engine that knows Foundry exists.
 *
 * Everything else takes plain data and hands plain data back. This is where a character
 * turns into a list of compiled programs, which is the seam that makes the engine
 * agnostic to where an effect came from: today it walks Talent Items, and when Races,
 * Forms and Conditions arrive it walks those too - without a single consuming call site
 * changing.
 */

import { grantedUniques, uniqueScriptOf } from "../unique.mjs";
import { traitAside, useTransformationQuestion } from "../aside.mjs";
import { customBuffMarks, customBuffName, customBuffScript, effectThreshold } from "../custom-buffs.mjs";
import { BURST_OF_POWER_MARK, optionalRule, staminaThreshold } from "../optional-rules.mjs";
import { legacyToProgram } from "./migrate.mjs";
import { compile as compileScript } from "./parser.mjs";
import { PRIORITY } from "./interpreter.mjs";
import { getTrait, traitsOfKind } from "./traits.mjs";
import { environmentIdOf, isAirborne, qualitiesOf } from "../environments.mjs";
import { gravityOf, gravityScript } from "../gravity.mjs";
import { shelteredBy } from "../vehicle-crew.mjs";
import { lightLevelOf } from "../light.mjs";
import { attributeShareScript } from "../fusion-of-ki.mjs";
import { keptThrough, traitThrough, aspectScript, aspectsOf, bonusScript, combineAspects, kindOf, fileOf, inUseScript, inAForm, traitFilesFor, transformationsInUse, transformationTraitProgram,
  transformationTraitScript } from "../transformations.mjs";
import { accessoriesInEffect, apparelPenaltyPieces, apparelQualitiesInEffect, categoryApplies, craftedReading,
  effectParts, effectsOf, groundIgnored, pieceTokens, scriptWithPiece,
  topLayerPiece, wieldedWeapons, formScript, activeForm, buddiesOf, buddyScript,
  buddyHeader } from "../gear.mjs";

/**
 * Compiled programs, keyed by the source and a hash of what it contained.
 *
 * Keying on the content rather than the id alone makes a stale entry impossible by
 * construction: an edit produces a different key, so nothing has to remember to clear
 * anything. The hooks below only bound how much is kept, they do not fix correctness.
 */
const cache = new Map();

const hashes = new Map();
function hash(text) {
  // Kept by the text itself (the user's: working the effects out was slow) - the same text, the same hash; bounded.
  const known = hashes.get(text);
  if (known !== undefined) return known;
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = ((h << 5) - h + text.charCodeAt(i)) | 0;
  }
  const made = h.toString(36);
  if (hashes.size > 5000) hashes.clear();
  hashes.set(text, made);
  return made;
}

/**
 * Compile one source, reusing the last result when nothing changed.
 *
 * A script is what a Trait carries now. The old typed rows are still understood, so a
 * Talent written before the language existed keeps working - but nothing produces them
 * any more, and `migrateData` gives most of them a script before this is ever reached.
 */
function compile(uuid, { script, rows }, report) {
  const key = `${uuid}#${hash(script || JSON.stringify(rows ?? []))}`;
  const cached = cache.get(key);
  if (cached) return cached;

  let built;
  if (script) {
    const { program, errors } = compileScript(script);
    built = { program, errors };
  }
  else {
    const problems = [];
    const program = legacyToProgram(rows, message => problems.push({ message }));
    built = { program, errors: problems };
  }

  cache.set(key, built);
  // Reported by line where the parser knew one, so an author is pointed at the mistake
  // rather than told the Trait is broken.
  built.errors.forEach(e => report(e.line ? `line ${e.line}: ${e.message}` : e.message));
  return built;
}

/** The Option each block of an Item's script came from - its `#@ option` marker's id - by its number, from 1; "" its own. */
function optionIdsByBlock(script) {
  const ids = [];
  for (const part of String(script ?? "").split(/(#@ option [^\n]*\n[\s\S]*?\n#@ end)/)) {
    const id = /^#@ option ([^|\n]*)\|/.exec(part)?.[1]?.trim() ?? "";
    for (const header of part.match(/^\[[a-z]/gim) ?? []) ids.push(id);
  }
  return ids;
}

/**
 * Dynamic Hype (1): "You can only use and benefit from one of these effects at any one time" - an Item with several Options,
 * one at a time (`oneAtATime`): in use, the one on its selector (`primaryOption`), or - none there - the one asked as it is used
 * (`askedOption`: the Hype, the Analysis), and Dynamic Hype (2)'s or Flexible Planning (3)'s (`secondOption`). The others' blocks left out, numbered as they were; those
 * in use answer by themselves, the choice being the asking (the user's: no Triggered/Automatic button) - `inUseOption`.
 */
function activeOptionsOnly(item, program) {
  const flags = item.flags?.["dbu-ttrpg"] ?? {};
  if (!flags.oneAtATime && !flags.primaryOption) return program;
  const active = new Set([flags.primaryOption, flags.askedOption, flags.secondOption].filter(Boolean));
  const ids = optionIdsByBlock(item.system?.script);
  return { ...program, blocks: (program.blocks ?? []).filter(block => !ids[block.index - 1] || active.has(ids[block.index - 1]))
    .map(block => (ids[block.index - 1] ? { ...block, inUseOption: true } : block)) };
}

/**
 * Every program that applies to a character, with the Priority of what granted it.
 *
 * The Priority comes from the kind of source, exactly as the rulebook's ladder orders
 * them - which is also what the folder a Trait lives in will say once Traits are files.
 */
export function programsFor(actor, { report = () => {}, baseTier = 1, skills = {}, minion = false, gifts = null, miniMinions = 0,
  allyRolls = 0, allyWoundSoak = 0, allyWound = 0, opponentSoak = 0, studiedGaze = 0 } = {}) {
  const entries = [];

  // What an Ally's effect gives this one's Combat Rolls, read off them (actor-character.mjs) - Friend Robot's 1(T) within a Large Sphere.
  if (allyRolls) {
    const { program, errors } = compile("ally-rolls", { script: `[passive]\ncombatRolls += ${Number(allyRolls) || 0};` }, report);
    if (!errors.length) {
      entries.push({ program, priority: PRIORITY.base, sourceId: "ally-rolls", sourceUuid: null, sourceName: "An Ally's effects", level: 0, stacks: 1 });
    }
  }
  // And their Wound and Soak - Stand Out Oni (3), an Ally ruling them.
  if (allyWoundSoak) {
    const value = Number(allyWoundSoak) || 0;
    const { program, errors } = compile("ally-wound-soak", { script: `[passive]\nwound += ${value};\nsoakValue += ${value};` }, report);
    if (!errors.length) {
      entries.push({ program, priority: PRIORITY.base, sourceId: "ally-wound-soak", sourceUuid: null, sourceName: "An Ally's effects", level: 0,
        stacks: 1 });
    }
  }

  // An adjacent Ally's Wound Rolls (Inspiring Transformation (1)) and an adjacent Opponent's Soak Value taken down (Overwhelming
  // Transformation (1)) - read off them (actor-character.mjs).
  for (const [id, line, name] of [["studied-gaze", studiedGaze ? `wound += ${Number(studiedGaze) || 0};\nsurgency += ${Number(studiedGaze) || 0};` : "",
    "An Ally's gaze (Studied)"], ["ally-wound", allyWound ? `wound += ${Number(allyWound) || 0};` : "", "An Ally's effects"],
    ["opponent-soak", opponentSoak ? `soakValue -= ${Number(opponentSoak) || 0};` : "", "An Opponent's effects"]]) {
    if (!line) continue;
    const { program, errors } = compile(id, { script: `[passive]
${line}` }, report);
    if (!errors.length) entries.push({ program, priority: PRIORITY.base, sourceId: id, sourceUuid: null, sourceName: name, level: 0, stacks: 1 });
  }

  // What a Master's effects give their Minions (allies.mjs minionGifts) - Combat Rolls and Soak Value; the Life after the quarter.
  // And Mini Minions (Brood Parent): "for each reduction, reduce their Soak Value by an additional 1(T) and increase their
  // Defense Value by 1(T)".
  const lines = [
    gifts?.combatRolls ? `combatRolls += ${gifts.combatRolls};` : "",
    gifts?.soakValue ? `soakValue += ${gifts.soakValue};` : "",
    gifts?.wound ? `wound += ${gifts.wound};` : "",
    miniMinions ? `soakValue -= ${miniMinions}(T);\ndefenseValue += ${miniMinions}(T);` : "",
    ...(gifts?.allows ?? []).map(key => `allow ${key};`)
  ].filter(Boolean);
  if (lines.length) {
    const { program, errors } = compile("minion-gifts", { script: `[passive]\n${lines.join("\n")}` }, report);
    if (!errors.length) {
      entries.push({ program, priority: PRIORITY.base, sourceId: "minion-gifts", sourceUuid: null,
        sourceName: miniMinions && !gifts?.combatRolls && !gifts?.soakValue && !gifts?.allows?.length ? "Mini Minions" : "Master's effects",
        level: 0, stacks: 1 });
    }
  }

  // Weakness (Minion Rules): "if their base Tier of Power is already 1, reduce their Saving Throws and Combat Rolls by 1."
  if (minion && (Number(baseTier) === 1)) {
    const { program, errors } = compile("minion-weakness", { script: "[passive]\ncombatRolls -= 1;\nsave.all -= 1;" }, report);
    if (!errors.length) {
      entries.push({ program, priority: PRIORITY.base, sourceId: "minion-weakness", sourceUuid: null,
        sourceName: "Minion Weakness", level: 0, stacks: 1 });
    }
  }

  for (const item of actor.items ?? []) {
    // Talents and Maneuvers both. A Maneuver's `script` field has existed since the Item
    // was written and nothing ever compiled it - so a Maneuver whose rules needed an
    // effect had to be given a header flag and a branch in the code instead, which is
    // why there are five of those.
    if ((item.type !== "talent") && (item.type !== "maneuver") && (item.type !== "racial")) continue;
    // A Trait not applying right now - the Bestial Limit's, Were-Beast's (aside.mjs).
    if ((item.type === "racial") && traitAside(item, actor.items, actor)) continue;

    // A Unique Ability's script is its own and each Advancement bought and Restriction applied.
    // A Transformation Trait's from its file, every time (transformations.mjs transformationTraitScript).
    const script = (item.type === "maneuver") && (item.system?.tags ?? []).includes("uniqueAbility")
      ? uniqueScriptOf(item.system) : item.system?.transformation ? transformationTraitScript(item, actor.items) : item.system?.script;
    const { program: whole, errors } = compile(
      item.uuid,
      { script, rows: item.system?.effects },
      message => report(`${item.name}: ${message}`)
    );
    // A Trait that does not compile is skipped and named, never applied half-way.
    if (errors.length) continue;
    // A Transformation Trait outside its Transformation: its [Permanent] and [Constant] effects alone (transformations.mjs).
    const program = transformationTraitProgram(item, activeOptionsOnly(item, whole), actor.items);

    // What was ticked as a Counter Maneuver was used holds as a passive for its duration - Skill of the Watcher's
    // (chat.mjs answerCounter).
    const boosted = new Set(actor.getFlag?.("dbu-ttrpg", "counterBoost")?.blocks ?? []);
    const held = boosted.size && program.blocks.some(b => boosted.has(`${item.id}#${b.index}`))
      ? { ...program, blocks: program.blocks.map(b => boosted.has(`${item.id}#${b.index}`)
        ? { ...b, mode: "passive", moment: null } : b) }
      : program;

    entries.push({
      program: held,
      // A Racial Trait - the character's own Item, edited as a Talent is - on its own rung, above a Talent.
      // A Transformation Trait on the Transformations' rung, below a Racial Trait.
      priority: (item.type === "racial") ? (item.system?.transformation ? PRIORITY.transformation : PRIORITY.racial) : PRIORITY.talent,
      sourceId: item.id,
      sourceUuid: item.uuid,
      sourceName: item.name,
      // A Talent has no level and no stacks; States and Conditions will fill these in.
      level: 0,
      stacks: 1
    });
  }

  entries.push(...accessoryPrograms(actor, report));
  entries.push(...apparelPrograms(actor, report));
  entries.push(...weaponPrograms(actor, report));
  entries.push(...buddyPrograms(actor, report, { baseTier, skills }));
  entries.push(...drainPrograms(actor, report));
  entries.push(...karmaPrograms(report));
  entries.push(...statePrograms(actor, report));
  entries.push(...transformationPrograms(actor, report));
  entries.push(...aspectPrograms(actor, report));
  entries.push(...kiFusionPrograms(actor, report));
  entries.push(...conditionPrograms(actor, report));
  entries.push(...battlefieldPrograms(actor, report));
  entries.push(...coverPrograms(actor, report));
  entries.push(...weatherPrograms(actor, report));
  entries.push(...environmentPrograms(actor, report));
  entries.push(...qualityPrograms(actor, report));
  entries.push(...highPrograms(actor, report));
  entries.push(...customBuffPrograms(actor, report));
  entries.push(...staminaPrograms(actor, report));
  entries.push(...gravityPrograms(actor, report));

  return entries;
}

/**
 * Stamina Rules (an Optional Rule, the owner's): the Stamina Threshold the Ki Points stand in, its penalties as a line of script named for
 * it - against the Maximum Ki Points before Ki Multiplier the last preparation kept (actor-character.mjs `_dbuKiMaxBase`). None while Burst
 * of Power holds ("Ignore the effects of your Stamina Threshold until the end of your turn").
 */
function staminaPrograms(actor, report) {
  if (!optionalRule("stamina") || !actor?.system?.ki) return [];
  if ((Number(actor.system.conditions?.[BURST_OF_POWER_MARK]) || 0) > 0) return [];
  const here = staminaThreshold(actor.system.ki.value, actor._dbuKiMaxBase ?? actor.system.ki.max);
  if (!here) return [];
  const { program, errors } = compile(`stamina:${here.key}`, { script: `[passive]\n${here.script}` }, message => report(`Stamina: ${message}`));
  if (errors.length) return [];
  return [{ program, priority: PRIORITY.base, sourceId: `stamina:${here.key}`, sourceUuid: null, sourceName: `Stamina (${here.label})`,
    level: 0, stacks: 1 }];
}

/** Gravity (the owner's, 2026-12-22): the penalties of the Gravity Intensity they suffer, named for it (gravity.mjs). */
function gravityPrograms(actor, report) {
  const { suffered } = gravityOf(actor);
  if (!suffered) return [];
  const { program, errors } = compile(`gravity:${suffered}`, { script: gravityScript(suffered) }, message => report(`Gravity: ${message}`));
  if (errors.length) return [];
  return [{ program, priority: PRIORITY.base, sourceId: "gravity:intensity", sourceUuid: null, sourceName: `Gravity (Intensity ${suffered})`, level: 0, stacks: 1 }];
}

/**
 * The Custom Buffs this character has switched on (custom-buffs.mjs).
 *
 * Each Active row is a line of script of its own, gathered as any Trait's is and named as the row is - so what a player wrote in
 * by hand lands on the value itself and is said in its hovers. Over everything else where two contradict (the user's).
 */
function customBuffPrograms(actor, report) {
  const entries = [];
  for (const buff of actor.system?.customBuffs ?? []) {
    const script = customBuffScript(buff);
    if (!script) continue;
    const name = customBuffName(buff);
    const { program, errors } = compile(`custom-buff:${buff.id}`, { script }, message => report(`${name}: ${message}`));
    if (errors.length) continue;
    entries.push({ program, priority: PRIORITY.custom, sourceId: `custom-buff:${buff.id}`, sourceUuid: null, sourceName: name,
      level: 0, stacks: 1 });
  }
  return entries;
}

/**
 * The Accessories this character is wearing, one of each.
 *
 * "Accessories are Basic Items that can be equipped and apply benefits while equipped."
 * The effect is the file's script, read through the Item's `gearId` - so a renamed pair of
 * gloves is still the gloves, and one taken off or put in a Capsule applies nothing.
 *
 * At a Talent's Priority: the Priority ladder names no Items, and an Item is held the way a
 * Talent is. Every Accessory so far only adds, where Priority changes nothing.
 */
/**
 * The Qualities of the Apparel this character is wearing.
 *
 * Each Quality's script, with what was chosen for it written in, from every piece worn - a
 * Quality its Category does not take is left out. What the wearer must meet is the script's
 * to ask: "If the wearer of a piece of Apparel does not meet a Apparel Quality's Prerequisite,
 * the Apparel Quality's effects remain inactive while they are wearing it."
 *
 * At a Talent's Priority, as the Accessories are.
 */
function apparelPrograms(actor, report) {
  const entries = [];
  // Its Category only from the Top Layer - or whichever Layer worn is highest.
  const top = topLayerPiece(Array.from(actor.items ?? []));
  const worn = apparelQualitiesInEffect(Array.from(actor.items ?? [])).map(({ item }) => {
    // The piece's own Effects, and nothing else: what its Category and Qualities wrote there,
    // and whatever has been written since. A part at a time, so each keeps its own name in the
    // workings.
    // Its wearer's with it, for a Bonus that depends on more than the piece (Demonic Violence's, while an Opponent is Branded).
    const reading = craftedReading(item.system.crafted, { getTrait, difficulties: {}, data: actor.system ?? null,
      category: categoryApplies(item, top, { getTrait }) });
    // What its Effects may name about it: the Armor's multiplier, the Rolls its Weights
    // reach, and whether they are waived right now.
    const tokens = pieceTokens(item, actor, reading, getTrait);
    const parts = effectParts(effectsOf(item.system.crafted, getTrait))
      // "Benefits that you gain while wearing that piece of Apparel as the Top Layer."
      .filter(part => (part.type !== "category") || categoryApplies(item, top, { getTrait }));
    return { item, reading, tokens, parts };
  });
  const kept = doubleDipped(worn);
  for (const { item, reading, tokens, parts } of worn) {
    for (const part of parts) {
      if ((part.type === "quality") && (kept.get(dipKey(part)) !== part)) continue;
      const script = scriptWithPiece(part.key ? part.body : part.text, reading, tokens);
      if (!script.trim()) continue;

      const name = part.name || item.name;
      const { program, errors } = compile(
        `apparel:${item.id}:${part.key ?? "own"}`,
        { script },
        message => report(`${item.name}${part.name ? `, ${part.name}` : ""}: ${message}`)
      );
      if (errors.length) continue;

      entries.push({
        program,
        priority: PRIORITY.talent,
        sourceId: `${item.id}:${part.key ?? "own"}`,
        sourceUuid: item.uuid ?? null,
        sourceName: part.name ? `${name} (${item.name})` : item.name,
        level: 0,
        stacks: 1
      });
    }
  }

  // The Apparel Penalty, one entry for all of it, so the workings name it.
  const penalized = apparelPenaltyPieces(Array.from(actor.items ?? []), getTrait);
  if (penalized > 0) {
    const { program, errors } = compile("apparel-penalty",
      { script: `[passive]\ncombatRolls -= ${penalized} * ceil(1(bT) / 2);` }, report);
    if (!errors.length) {
      entries.push({ program, priority: PRIORITY.base, sourceId: "apparel-penalty",
        sourceUuid: null, sourceName: "Apparel Penalty", level: 0, stacks: 1 });
    }
  }
  return entries;
}

/**
 * What the Weapons this character is wielding do while they are: each one's own Effects, a part
 * at a time - the Magic Staff's "While wielding this Weapon", Warding's Damage Reduction. What
 * they do to an attack made with them is written against `weapon.*` Slots, which nothing here
 * reaches: that is read off the Weapon when the attack is declared.
 *
 * One Quality on both Weapons in hand is gained once, as one on two pieces of Apparel is.
 */
function weaponPrograms(actor, report) {
  const entries = [];
  const held = wieldedWeapons(Array.from(actor.items ?? [])).map(item => ({
    item,
    reading: craftedReading(item.system.crafted, { getTrait, difficulties: {} }),
    // As it is being used: the Category in use and no other - Flexible's.
    parts: effectParts(formScript(effectsOf(item.system.crafted, getTrait),
      activeForm(item.system.crafted), getTrait))
  }));
  const kept = doubleDipped(held);
  for (const { item, reading, parts } of held) {
    for (const part of parts) {
      if ((part.type === "quality") && (kept.get(dipKey(part)) !== part)) continue;
      const script = scriptWithPiece(part.key ? part.body : part.text, reading);
      if (!script.trim()) continue;
      const { program, errors } = compile(`weapon:${item.id}:${part.key ?? "own"}`, { script },
        message => report(`${item.name}${part.name ? `, ${part.name}` : ""}: ${message}`));
      if (errors.length) continue;
      entries.push({
        program,
        priority: PRIORITY.talent,
        sourceId: `${item.id}:${part.key ?? "own"}`,
        sourceUuid: item.uuid ?? null,
        sourceName: part.name ? `${part.name} (${item.name})` : item.name,
        level: 0,
        stacks: 1
      });
    }
  }
  return entries;
}

/**
 * What a character's Buddies do: each one's scripts - its Original Buddy's and its own - with what
 * they name written in. Its Buddy Effect's lines run while it is Active, its Adventure Effect's
 * while its owner is Adventuring; a destroyed one runs nothing. See buddyScript() in gear.mjs.
 */
/**
 * Stat Drain, while it runs: "reduce your Combat Rolls and Soak Value by 1(bT) until the end of
 * your next turn" for each rank. A Disadvantage's lingering effect, not a Combat Condition - held
 * as a number on the character (`statDrain`) with a clock of its own.
 */
function drainPrograms(actor, report) {
  const ranks = Math.max(0, Number(actor.system?.statDrain) || 0);
  if (!ranks) return [];
  const script = `[passive]\ncombatRolls -= ${ranks}(bT);\nsoakValue.external -= ${ranks}(bT);`;
  const { program, errors } = compile("signature:stat-drain", { script },
    message => report(`Stat Drain: ${message}`));
  if (errors.length) return [];
  return [{ program, priority: PRIORITY.talent, sourceId: "stat-drain", sourceUuid: null,
    sourceName: "Stat Drain", level: 0, stacks: 1 }];
}

function buddyPrograms(actor, report, { baseTier = 1, skills = {} } = {}) {
  const entries = [];
  const round = globalThis.game?.combat?.started ? (globalThis.game.combat.round ?? 0) : 0;
  for (const item of buddiesOf(Array.from(actor.items ?? []))) {
    const spiritUuid = item.system?.buddy?.spiritUuid;
    const spirit = (spiritUuid && (buddyHeader(item, getTrait, "spirit") === true))
      ? (globalThis.fromUuidSync?.(spiritUuid) ?? null) : null;
    const script = buddyScript(item, getTrait, { baseTier, round, skills, spirit });
    if (!/^\s*\[/m.test(script)) continue;
    const { program, errors } = compile(`buddy:${item.id}`, { script },
      message => report(`${item.name}: ${message}`));
    if (errors.length) continue;
    entries.push({
      program,
      priority: PRIORITY.talent,
      sourceId: item.id,
      sourceUuid: item.uuid ?? null,
      sourceName: item.name,
      level: 0,
      stacks: 1
    });
  }
  // The Unique Ability an Active Buddy gives access to - the Oracle Fish's Precognition - and so its Passive.
  // Each Active one's - two, with Buddy Collector.
  for (const active of buddiesOf(Array.from(actor.items ?? [])).filter(item => item.system?.buddy?.active && !item.system?.buddy?.destroyed))
  for (const id of grantedUniques(active, actor.items, (item, key) => buddyHeader(item, getTrait, key))) {
    const trait = getTrait(id);
    if (!trait?.script) continue;
    const { program, errors } = compile(`buddy:${active.id}:${id}`, { script: trait.script },
      message => report(`${trait.name}: ${message}`));
    if (errors.length) continue;
    entries.push({ program, priority: PRIORITY.talent, sourceId: `${active.id}:${id}`, sourceUuid: active.uuid ?? null,
      sourceName: `${trait.name} (${active.name})`, level: 0, stacks: 1 });
  }
  return entries;
}

/**
 * Double Dip: "You cannot gain any specific instance of a Trait, Talent, Quality, Advantage or
 * Disadvantage more than once, unless specifically specified otherwise." One Quality worn on
 * several pieces is gained once - from the piece that gives it the most Quality Slots, and the
 * first of those worn where they tie. What was chosen for it does not make another instance: a
 * Talent with a choice is "a single Talent" all the same.
 *
 * Only what the wearer gains: what a Quality makes of its piece - its Break Value, its Hardness,
 * its Size - is read off that piece alone, by pieceSlots(), and is never counted here.
 *
 * A Dynamic Quality is a Quality made at the table, each one its own: one per name.
 *
 * @returns {Map<string, object>}  the one part kept for each Quality, by dipKey()
 */
export function doubleDipped(worn) {
  const best = new Map();
  for (const { item, parts } of worn) {
    for (const part of parts) {
      if (part.type !== "quality") continue;
      const slots = partSlots(item, part);
      const key = dipKey(part);
      if (!best.has(key) || (slots > best.get(key).slots)) best.set(key, { part, slots });
    }
  }
  return new Map(Array.from(best, ([key, { part }]) => [key, part]));
}

/** What makes two Quality parts the same Quality. */
export function dipKey(part) {
  return (part.id === "dynamic-quality") ? `${part.id}|${part.name}` : part.id;
}

/** The Quality Slots the entry behind a part takes: the nth part of an id is its nth entry. */
function partSlots(item, part) {
  const nth = Number(String(part.key).split(":")[2] ?? 1);
  const entry = (item.system?.crafted?.qualities ?? []).filter(q => q.id === part.id)[nth - 1];
  return Number(entry?.slots ?? 1) || 1;
}

function accessoryPrograms(actor, report) {
  const entries = [];
  for (const item of accessoriesInEffect(Array.from(actor.items ?? []))) {
    const trait = getTrait(item.system.gearId);
    if (!trait || (trait.kind !== "gear")) continue;

    const { program, errors } = compile(
      `gear:${trait.id}`,
      { script: trait.script },
      message => report(`${item.name}: ${message}`)
    );
    if (errors.length) continue;

    entries.push({
      program,
      priority: PRIORITY.talent,
      sourceId: item.id,
      sourceUuid: item.uuid ?? null,
      sourceName: item.name,
      level: 0,
      stacks: 1,
      // Whether the wearer is the Character it was declared for.
      intended: Boolean(item.system.intended?.uuid)
        && (item.system.intended.uuid === actor.uuid)
    });
  }
  return entries;
}

/**
 * The Karmic Effects, which everyone has and nobody holds.
 *
 * Unlike a Talent or a Condition these are not on the character at all - anyone with a
 * Karma Point can take one - so they are always present as programs and do nothing until
 * armed, which is what paying for one does.
 */
function karmaPrograms(report) {
  const entries = [];

  for (const trait of traitsOfKind("karma")) {
    // Only files that actually carry an effect; a placeholder holding comments alone
    // would compile to an empty program and sit in every list for no reason.
    if (!/^\s*\[/m.test(trait.script ?? "")) continue;

    const { program, errors } = compile(
      `karma:${trait.id}`,
      { script: trait.script },
      message => report(`${trait.name}: ${message}`)
    );
    if (errors.length) continue;

    entries.push({
      program,
      priority: PRIORITY.base,
      sourceId: `karma:${trait.id}`,
      sourceUuid: null,
      sourceName: trait.name,
      level: 0,
      stacks: 1
    });
  }

  return entries;
}

/**
 * The States a character is in, as programs.
 *
 * Like a Condition, a State is not owned - but unlike one it has a level, and the level
 * is what most of its effects are written against. Raging at level 2 gives Wound +2(T)
 * rather than unlocking a second effect worth +1(T), which is why the level travels with
 * the entry instead of being folded into the amounts.
 */
/**
 * Fusion of Ki (3): "Increase your Attribute Modifiers by 1/4 (rounded up) of the Attribute Scores of those same Attributes from your
 * Linked Character" - read off them at every preparation, named after them in the hovers.
 */
function kiFusionPrograms(actor, report) {
  const link = actor.getFlag?.("dbu-ttrpg", "fusionOfKi");
  if (!link?.uuid || !((Number(actor.system?.states?.["fusion-of-ki"]) || 0) > 0)) return [];
  const partner = globalThis.fromUuidSync?.(link.uuid) ?? null;
  const script = attributeShareScript(partner);
  if (!script) return [];
  const { program, errors } = compile("state:fusion-of-ki:shares", { script }, message => report(`Fusion of Ki: ${message}`));
  if (errors.length) return [];
  return [{ program, priority: PRIORITY.state, sourceId: "state:fusion-of-ki:shares", sourceUuid: null,
    sourceName: `Fusion of Ki (${partner?.name ?? link.name})`, level: 1, stacks: 1 }];
}

/**
 * The Transformations in use, as their Attribute Modifier Bonuses (transformations.mjs bonusesOf) - each named in the hovers by
 * the Transformation it comes from.
 */
function transformationPrograms(actor, report) {
  const entries = [];
  // Ki Multiplier: "While you are in a Form, your Maximum Ki Points are doubled and your Max Capacity increased by 1/2" - a Null Stage is
  // not one for this (transformations.mjs). The same as Power Battery's "always benefit from Ki Multiplier".
  if (inAForm(actor)) {
    const { program, errors } = compile("transformation:ki-multiplier", { script: "[passive]\nallow kiMultiplier.always;" }, report);
    if (!errors.length) entries.push({ program, priority: PRIORITY.transformation, sourceId: "transformation:ki-multiplier", sourceUuid: null,
      sourceName: "Ki Multiplier (in a Form)", level: 0, stacks: 1 });
  }
  // New Level of Power: "while you are in that Transformation, until the end of the Combat Encounter: your Tier of Power increases by 1
  // (Breakthrough) and your Stress Bonus by 1(bT)" - ticked on its row (the user's: the table's to tick), one at a time.
  const lifted = transformationsInUse(actor).find(item => item.system?.newLevel);
  if (lifted) {
    const { program, errors } = compile("transformation:new-level", { script: "[passive]\ntierOfPower += 1;\nstressBonus += 1(bT);" }, report);
    if (!errors.length) entries.push({ program, priority: PRIORITY.transformation, sourceId: "transformation:new-level", sourceUuid: null,
      sourceName: `New Level of Power (${lifted.name})`, level: 0, stacks: 1 });
  }
  for (const item of transformationsInUse(actor)) {
    const script = bonusScript(item);
    if (!script) continue;
    const { program, errors } = compile(`transformation:${item.id}`, { script }, message => report(`${item.name}: ${message}`));
    if (errors.length) continue;
    entries.push({ program, priority: PRIORITY.transformation, sourceId: `transformation:${item.id}`, sourceUuid: item.uuid ?? null,
      sourceName: item.name, level: 0, stacks: 1 });
  }
  // Its own script, while in use - a Metamorphosis Stage's Size (transformations.mjs inUseScript).
  for (const item of transformationsInUse(actor)) {
    const script = inUseScript(item);
    if (!script) continue;
    const { program, errors } = compile(`transformation-own:${item.id}`, { script }, message => report(`${item.name}: ${message}`));
    if (errors.length) continue;
    entries.push({ program, priority: PRIORITY.transformation, sourceId: `transformation-own:${item.id}`, sourceUuid: item.uuid ?? null,
      sourceName: item.name, level: 0, stacks: 1 });
  }
  return entries;
}

/**
 * The Aspects in use, put together (transformations.mjs combineAspects): each Aspect's own file, once, at its combined level -
 * never written into a Transformation (the user's). Named by the Aspect and what it came from.
 */
function aspectPrograms(actor, report) {
  const entries = [];
  for (const aspect of combineAspects(actor)) {
    const script = aspectScript(aspect);
    if (!script) continue;
    const name = `${aspect.file?.name ?? aspect.name} (${aspect.from.join(", ")})`;
    const { program, errors } = compile(`aspect:${aspect.id}`, { script }, message => report(`${name}: ${message}`));
    if (errors.length) continue;
    entries.push({ program, priority: PRIORITY.aspect, sourceId: `aspect:${aspect.id}`, sourceUuid: null, sourceName: name,
      level: aspect.level ?? 1, stacks: 1 });
  }
  return entries;
}

function statePrograms(actor, report) {
  const entries = [];

  for (const [key, level] of Object.entries(actor.system?.states ?? {})) {
    const count = Number(level) || 0;
    if (count <= 0) continue;

    const trait = getTrait(key);
    if (!trait) {
      report(`"${key}" is not a State this system knows.`);
      continue;
    }

    const { program, errors } = compile(
      `state:${key}`,
      { script: trait.script },
      message => report(`${trait.name}: ${message}`)
    );
    if (errors.length) continue;

    entries.push({
      program,
      priority: PRIORITY.state,
      sourceId: `state:${key}`,
      sourceUuid: null,
      sourceName: trait.name,
      level: count,
      stacks: 1
    });
  }

  return entries;
}

/**
 * The Combat Conditions a character has, as programs.
 *
 * A Condition is not an Item and is not owned - you have it or you do not - so it lives
 * as a name and a number of stacks on the character, and its behaviour comes from the
 * file of the same name. That is what lets the GM hand one out with a checkbox without
 * creating a document for it.
 */
/**
 * What the ground this character is standing on does to them.
 *
 * One Light Level at a time, read off the character rather than off a Square: every
 * Battlefield rule here is about one character, and what the rest of the map is doing is
 * the table's. The player sets it, or another effect does.
 *
 * Which Trait is which Level is in the Trait files - `lightLevel: -1` - rather than in a
 * table here, so the number sits beside the rule it carries. Normal is a file with no
 * script, so it contributes nothing and is skipped before it can be reported as active.
 *
 * Not built, and not guessed at: Scale and Light Sources. "Each Square has its Light Level
 * calculated individually" and "each Light Source will present an AoE" are both about
 * Squares, and this system has none - it measures no distances and draws no areas. What a
 * Square is lit like is settled at the table and typed in here.
 */
function battlefieldPrograms(actor, report) {
  // The Level set, less whatever Darkened has taken off it.
  const level = lightLevelOf(actor.system, getTrait);

  // Only the files that declare one. Cover is a Battlefield Trait too and has no Light
  // Level at all - leaving it in the search made the answer depend on how a missing header
  // coerces, which is not a thing to leave to chance.
  const trait = traitsOfKind("battlefields")
    .filter(candidate => (candidate.lightLevel !== undefined)
      && (candidate.weather !== true) && (candidate.environment !== true))
    .find(candidate => Number(candidate.lightLevel) === level);

  if (!trait) {
    // Named rather than ignored, as an unknown Condition is: a Light Level with no file
    // is a file that failed to load, and doing nothing quietly sends you looking in the
    // wrong place.
    report(`Light Level ${level} is not one this system has a Battlefield file for.`);
    return [];
  }

  const { program, errors } = compile(
    `battlefield:${trait.id}`,
    { script: trait.script },
    message => report(`${trait.name}: ${message}`)
  );
  if (errors.length) return [];

  // Normal's file is all commentary and no statements - "no effect" is the rule. A
  // program with no blocks in it would contribute nothing anyway; it is dropped here so
  // it cannot be counted among the entries either.
  //
  // Asked of the compiled program rather than of the file's text: everything after the
  // `---` is the script, comments included, so a file with nothing but comments has a
  // `script` that is not empty and a program that is.
  if (!program?.blocks?.length) return [];

  return [{
    program,
    priority: PRIORITY.base,
    sourceId: `battlefield:${trait.id}`,
    sourceUuid: null,
    // The Level's own name, so the workings say "Dark" rather than a number.
    sourceName: trait.name,
    level: 0,
    stacks: 1
  }];
}

/** The High Environment file for the rank this character is at, or nothing. */
function highTrait(actor) {
  const rank = Number(actor?.system?.battlefield?.highEnvironment) || 0;
  if (!rank) return null;
  return traitsOfKind("high").find(trait => Number(trait.highRank) === rank) ?? null;
}

/**
 * The High Environment this character is in.
 *
 * By rank rather than by id, because a rank is what the rules compare - "for every
 * difference in rank of High Environment" - and the id is only how the file is found.
 *
 * Three of the four have no statements at all: what they do is refuse things, and
 * refusing is done by the headers those files carry rather than by a script. So this
 * gathers next to nothing today and is the door for the day one of them adds a value.
 */
function highPrograms(actor, report) {
  const trait = highTrait(actor);
  if (!trait) return [];

  const { program, errors } = compile(
    `high:${trait.id}`,
    { script: trait.script },
    message => report(`${trait.name}: ${message}`)
  );
  if (errors.length) return [];
  if (!program?.blocks?.length) return [];

  return [{
    program,
    priority: PRIORITY.base,
    sourceId: `high:${trait.id}`,
    sourceUuid: null,
    sourceName: trait.name,
    level: 0,
    stacks: 1
  }];
}

/**
 * The Environmental Qualities of the Square this character is standing in.
 *
 * Several at once, unlike everything else on the Battlefield: a Square can be Aflame and
 * Obscured, and the rules list no exclusions between them that are not the ARC's to
 * enforce. So this gathers a program per Quality rather than choosing one.
 *
 * Both sources at once - what the Environment's own file declares and what the player has
 * ticked - because `qualitiesOf` is the one place that answers "which Qualities does this
 * Square have" and two answers to it would be two lists to keep in step.
 */
function qualityPrograms(actor, report) {
  const ids = qualitiesSuffered(actor);
  if (!ids.length) return [];
  return qualityEntries(actor, ids, report);
}

/**
 * The Environmental Qualities whose effects this character suffers - the ones that become effects on them (qualityPrograms): none for
 * one sheltered from them, nor one a Trait of theirs ignores. Asked by others too - Scalding Assault (3)'s "Characters suffering from
 * the effects of the Obscured Environmental Quality".
 */
export function qualitiesSuffered(actor) {
  if (!actor) return [];
  // Ignored altogether by what they are wearing - Environmental Protection.
  if (groundIgnored(Array.from(actor.items ?? []), getTrait, actor).qualities) return [];
  // In a Vehicle: "Characters within a Vehicle ignore the effects of the Battle Environment and Environment Qualities".
  if (shelteredBy(actor).ground) return [];

  // Gathered whether they are on the ground or above it. A Quality belongs to a Square and
  // a High Environment has Squares of its own - Obscured says so outright: "this
  // Environmental Quality can be applied to Squares within High Environments".
  //
  // What is not gathered while airborne is the Environment's own Qualities, since the
  // Environment is not reaching them either: `qualitiesOf` is asked with no Environment.
  const standing = isAirborne(actor.system)
    ? null
    : getTrait(environmentIdOf(actor.system, getTrait));
  // Steaming Fury's: a Trait or Talent whose file says it ignores one - `ignoresQualities`.
  // And a Transformation Trait of one in use whose file says so - Corruption's Corrupted Body (3), Desolated's.
  const ignoredQualities = new Set([...Array.from(actor.items ?? []).filter(item => ["racial", "talent"].includes(item.type))
    .flatMap(item => [getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.ignoresQualities ?? []].flat()),
    ...transformationsInUse(actor).flatMap(item => traitFilesFor(fileOf(item)).flatMap(trait => [trait?.ignoresQualities ?? []].flat()))]
    .map(each => String(each).trim().toLowerCase()).filter(Boolean));
  return qualitiesOf(actor.system, standing, getTrait).filter(id => !ignoredQualities.has(id));
}

/** Each Quality suffered, its file's effects as an entry. */
function qualityEntries(actor, ids, report) {
  const entries = [];
  for (const id of ids) {
    const trait = getTrait(id);
    if (!trait) {
      report(`"${id}" is not an Environmental Quality this system has a file for.`);
      continue;
    }
    if (trait.envQuality !== true) {
      report(`"${id}" is a Trait, but it is not an Environmental Quality.`);
      continue;
    }

    const { program, errors } = compile(
      `quality:${trait.id}`,
      { script: trait.script },
      message => report(`${trait.name}: ${message}`)
    );
    if (errors.length) continue;
    // Bouncy and Dangerous are collisions and nothing else, so their files have no
    // statements. Dropped here rather than gathered as an entry that contributes nothing.
    if (!program?.blocks?.length) continue;

    entries.push({
      program,
      priority: PRIORITY.base,
      sourceId: `quality:${trait.id}`,
      sourceUuid: null,
      sourceName: trait.name,
      level: 0,
      stacks: 1
    });
  }
  return entries;
}

/**
 * The Battle Environment this character is standing in.
 *
 * Always one, unlike a Weather: a character is standing on something whatever nobody has
 * said, and the Standard Environment is the file that says it does nothing. So there is no
 * early return for an empty id - an empty one is a character whose data predates this, and
 * the Standard Environment is what they are in.
 */
/** Draconic Physique had - or Disguised Shadow, its (5) the same - with Personified Dragon Ball's Hazy Dragon chosen. */
function hazyInBog(actor) {
  const items = Array.from(actor?.items ?? []).filter(item => item.type === "racial");
  return items.some(item => ["draconic-physique", "disguised-shadow"].includes(item.flags?.["dbu-ttrpg"]?.sourceId))
    && items.some(item => (item.system?.chosen ?? []).some(entry => (entry.key === "option") && (entry.value === "hazy-dragon")));
}

function environmentPrograms(actor, report) {
  // Not while they are above it. "Layered above the usual Battle Environments" is what a
  // High Environment is, and the Soar Maneuver says the same thing from the other side:
  // coming down is "to leave the High Environment and enter the Battle Environment of the
  // Square they would be occupying", which is not something you enter if you were in it.
  //
  // The Environment itself is left alone on the character: what is under somebody in the
  // Low Sky is still a Lava Environment, and it is what they land in.
  if (isAirborne(actor.system)) return [];
  // Ignored altogether by what they are wearing - Environmental Protection.
  if (groundIgnored(Array.from(actor.items ?? []), getTrait, actor).environments) return [];
  // In a Vehicle: "Characters within a Vehicle ignore the effects of the Battle Environment" (vehicle-crew.mjs).
  if (shelteredBy(actor).ground) return [];

  const id = environmentIdOf(actor.system, getTrait);
  // Draconic Physique with Hazy Dragon: "Ignore the penalties from the Bog Environment" - its own script stands in.
  if ((id === "bog-environment") && hazyInBog(actor)) return [];

  const trait = traitsOfKind("battlefields").find(candidate => candidate.id === id);
  if (!trait) {
    report(`"${id}" is not a Battle Environment this system has a file for.`);
    return [];
  }
  if (trait.environment !== true) {
    report(`"${id}" is a Battlefield file, but it is not a Battle Environment.`);
    return [];
  }

  const { program, errors } = compile(
    `battlefield:${trait.id}`,
    { script: trait.script },
    message => report(`${trait.name}: ${message}`)
  );
  if (errors.length) return [];
  // The Standard Environment is all commentary and no statements, the way the Normal Light
  // Level is. Dropped here so it is not counted among the entries either.
  if (!program?.blocks?.length) return [];

  return [{
    program,
    priority: PRIORITY.base,
    sourceId: `battlefield:${trait.id}`,
    sourceUuid: null,
    sourceName: trait.name,
    level: 0,
    stacks: 1
  }];
}

/**
 * The Battle Weather this character is standing in.
 *
 * Gathered by id rather than by a number, unlike the Light Level: there is one Light Level
 * scale and every point on it has a file, and Weathers are a list that grows. An id that
 * names nothing is reported rather than ignored, the same way an unknown Condition is.
 *
 * The Tier is not a gate here. "Each Tier gains the effects of the earlier Tiers", so a
 * Weather at Cataclysmic is doing all three sets at once - which the file says for itself
 * with `battlefield.weather.tier >= 2`, one block per Tier. Gating out here would mean
 * choosing which of the three to gather, and the answer is all of them up to the Tier.
 *
 * Kept apart from Cover and the Light Level because none of the three is an alternative to
 * the others: you can be behind a rock, in the dark, in a storm.
 */
/** Whether the Battle Weather set on them reaches them: none high enough, in an Air-Tight Vehicle, or felt as Weather Tier 0. */
export function weatherReaches(actor) {
  return (highTrait(actor)?.noWeather !== true) && !shelteredBy(actor).airTight && (Number(actor?.system?.battlefield?.weather?.felt ?? NaN) !== 0);
}

function weatherPrograms(actor, report) {
  // "Battle Weather cannot exist in this Battle Environment." Cannot exist, so it is not
  // gathered rather than reduced to nothing - a Weather Tier of zero would still be a
  // Weather with a name, and that is Brace's rule and a different one.
  //
  // Left on the character rather than cleared: the storm is still there when they come
  // down, and clearing it would be this system deciding something about the ground.
  if (highTrait(actor)?.noWeather === true) return [];
  // In an Air-Tight Vehicle: "Characters within this Vehicle can ignore the effects of Battle Weather".
  if (shelteredBy(actor).airTight) return [];

  const id = String(actor.system?.battlefield?.weather?.id ?? "");
  if (!id) return [];
  // "If this would treat the Weather Tier as if it was 0 or less, completely ignore the effects
  // of that Battle Weather" - Weather Resistant.
  if (Number(actor.system?.battlefield?.weather?.felt) === 0) return [];

  const trait = traitsOfKind("battlefields").find(candidate => candidate.id === id);
  if (!trait) {
    report(`"${id}" is not a Battle Weather this system has a file for.`);
    return [];
  }
  if (trait.weather !== true) {
    report(`"${id}" is a Battlefield file, but it is not a Battle Weather.`);
    return [];
  }

  const { program, errors } = compile(
    `battlefield:${trait.id}`,
    { script: trait.script },
    message => report(`${trait.name}: ${message}`)
  );
  if (errors.length) return [];
  if (!program?.blocks?.length) return [];

  return [{
    program,
    priority: PRIORITY.base,
    sourceId: `battlefield:${trait.id}`,
    sourceUuid: null,
    sourceName: trait.name,
    level: 0,
    stacks: 1
  }];
}

/**
 * Cover, when the player says they are behind something.
 *
 * The toggle is the whole gate. There is nothing in the Trait's own script that asks
 * whether it applies, the same way a Combat Condition's script does not ask whether the
 * character has it - being gathered is what "you have this" means here, and a rule written
 * in both places is a rule that can disagree with itself.
 *
 * Kept apart from the Light Level above because they are not alternatives: you can be
 * behind a rock in the dark.
 */
function coverPrograms(actor, report) {
  if (!actor.system?.battlefield?.cover?.active) return [];

  const trait = getTrait("cover");
  if (!trait) {
    report("Cover is not a Battlefield file this system has.");
    return [];
  }

  const { program, errors } = compile(
    "battlefield:cover",
    { script: trait.script },
    message => report(`${trait.name}: ${message}`)
  );
  if (errors.length) return [];

  return [{
    program,
    priority: PRIORITY.base,
    sourceId: "battlefield:cover",
    sourceUuid: null,
    sourceName: trait.name,
    level: 0,
    stacks: 1
  }];
}

useTransformationQuestion("conditionFelt", (actor, key) => conditionFelt(actor, key));

/** The Combat Conditions Plastered still feels. */
const PLASTERED_SPARES = Object.freeze(["pinned", "suffocating", "stress-exhaustion", "transfigured"]);

/** And the ones Heart of Courage (5) still feels. */
const COURAGE_SPARES = Object.freeze(["pinned", "prone", "suffocating", "transfigured"]);

/**
 * The Combat Conditions a Trait or Talent the character has lets them ignore - its file's `ignoresConditions`, while in
 * the State its `ignoresConditionsWhile` names, if it names one: Warrior's Pride's Impaired and Fatigued in Superior.
 */
function conditionsIgnored(actor) {
  const ignored = new Set();
  const list = value => (Array.isArray(value) ? value : String(value ?? "").split(",")).map(each => String(each).trim())
    .filter(Boolean);
  for (const item of Array.from(actor.items ?? [])) {
    if (!["racial", "talent"].includes(item.type)) continue;
    const trait = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    if (!trait?.ignoresConditions) continue;
    const state = String(trait.ignoresConditionsWhile ?? "").toLowerCase();
    if (state && !((Number(actor.system?.states?.[state]) || 0) > 0)) continue;
    // Or in the Health Threshold its `ignoresConditionsWhileThreshold` names - Heart of Glass's Fatigued while Healthy.
    const threshold = String(trait.ignoresConditionsWhileThreshold ?? "").toLowerCase();
    if (threshold && (effectThreshold(actor) !== threshold)) continue;
    for (const key of list(trait.ignoresConditions)) ignored.add(key.toLowerCase());
  }
  return ignored;
}

/** Whether the effects of a Combat Condition they have reach them: not at Drunk's Plastered, by Heart of Courage (5), or where a Trait says to ignore it. */
export function conditionFelt(actor, key, ignored = conditionsIgnored(actor)) {
  const trait = getTrait(key);
  // Drunk at Plastered: "Ignore the effects of all Combat Conditions (except Pinned, Suffocating, Stress Exhaustion, and
  // Transfigured)" - a Combat Condition's, not a mark's (`combatCondition: no`).
  if (((Number(actor?.system?.states?.drunk) || 0) >= 2) && (trait?.combatCondition !== false) && !PLASTERED_SPARES.includes(key)) return false;
  // Heart of Courage (5): "Ignore the effects of all Combat Conditions (except Pinned, Prone, Suffocating, or Transfigured)".
  if (((Number(actor?.system?.conditions?.["courage-mark"]) || 0) > 0) && (trait?.combatCondition !== false) && !COURAGE_SPARES.includes(key)) return false;
  return !ignored.has(key);
}

function conditionPrograms(actor, report) {
  const entries = [];
  const ignored = conditionsIgnored(actor);

  // With the marks a Custom Buff holds on by hand - Hyped, Rooted - as if they were had: one stack, their own rule gathered.
  const held = { ...(actor.system?.conditions ?? {}) };
  for (const key of customBuffMarks(actor.system)) if (!((Number(held[key]) || 0) > 0)) held[key] = 1;

  for (const [key, stacks] of Object.entries(held)) {
    const count = Number(stacks) || 0;
    if (count <= 0) continue;

    const trait = getTrait(key);
    if (!trait) {
      // Named rather than ignored: a Condition nothing defines is a file that failed to
      // load, and silently doing nothing sends you looking at the wrong thing.
      report(`"${key}" is not a Combat Condition this system knows.`);
      continue;
    }
    if (!conditionFelt(actor, key, ignored)) continue;

    const { program, errors } = compile(
      `condition:${key}`,
      { script: trait.script },
      message => report(`${trait.name}: ${message}`)
    );
    if (errors.length) continue;

    entries.push({
      program,
      priority: PRIORITY.condition,
      sourceId: `condition:${key}`,
      sourceUuid: null,
      sourceName: trait.name,
      level: 0,
      stacks: count
    });
  }

  return entries;
}

/**
 * The same list, marked up with what a reactive effect needs: whether the character has
 * armed it and whether it has uses left.
 *
 * Arming is per **block**, not per source. A Talent with two triggered effects used to
 * be impossible to arm separately, because both the armed list and the use counters
 * were keyed on the Talent's id.
 */
/**
 * The moments whose Triggered effects are offered in a window as they happen - the Power Up's, a Maneuver declared, a
 * Botch or a Critical on a Combat Roll - and so never Armed or set Automatic beforehand (the user's). A Counter Maneuver's
 * may be: Automatic, it holds without asking; Triggered, its window asks (chat.mjs answerCounter).
 */
export const WINDOW_MOMENTS = Object.freeze(["power", "declare-maneuver", "botch", "critical",
  // And what Respond and a roll's own window already offer - Flow of Combat's (3) in Respond.
  "defending", "combat-roll", "hit", "being-hit", "before-wound", "clash-resolved",
  // A Healing Surge about to be used - Blood of the Warrior's doubled Surgency.
  "healing-surge",
  // Damage about to be taken, lowered by an amount in Take Damage - Unending (3)'s.
  "damage-cut",
  // And lowered or raised by a button on the attack's card, an Ally's too - Paragon (3)'s, Renegade (3)'s.
  "near-damage-cut", "near-damage-raise",
  // A Combat Condition about to be gained, something else had instead - Sparking Limit Break (4)'s.
  "would-gain"]);

/**
 * Chosen as it happens, never set beforehand and never Automatic: what a window offers (WINDOW_MOMENTS), and what hands
 * over an Out-of-Sequence Maneuver (`outOfSequence`) - Born for Battle's Ki Surge, offered on the Threshold's card.
 */
export function chosenAsItHappens(block) {
  // At a Counter Action's price: paid as it is ticked, so answering by itself it was had for nothing.
  if ((block?.mode === "triggered") && (Number(block?.budget?.counter) || 0)) return true;
  // `toggle`: a window's, with the button all the same (the user's: Heroic Style's, Calculating Style's).
  if (block?.modifiers?.toggle) return false;
  return WINDOW_MOMENTS.includes(momentOf(block)) || Boolean(block?.modifiers?.outOfSequence)
    // And what its file says is the player's to time - `chosen`: Warrior's Pride's Superior on entering Raging.
    || Boolean(block?.modifiers?.chosen)
    // Triggered/Defeated: one a Combat Encounter, and few - chosen on the Defeated card's Apply effects (the user's).
    || ((block?.mode === "triggered") && (momentOf(block) === "defeated"));
}

/**
 * A Burst Limit (the user's, 2026-11-28): a Triggered/Transform block of a Trait of the Burst Limit slot. "Only one Burst Limit per Encounter in
 * total" - so it is never Automatic and has no Triggered/Automatic button (which, and when, is the player's to choose), and every one counts
 * the uses of all (`BURST_USE`, written as one is used - moments-runtime.mjs recordUses). "shared" for one; "newLevel" for one of an
 * Enhancement under New Level of Power - "may trigger its Burst Limit even if one has already been used": its own use alone; "" otherwise.
 */
export const BURST_USE = "burst-limit";

export function burstLimitBlock(actor, sourceId, block) {
  if ((block?.mode !== "triggered") || (momentOf(block) !== "transform")) return "";
  const items = Array.from(actor?.items ?? []);
  const item = items.find(each => each.id === sourceId);
  if (getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.slot !== "burst") return "";
  const owner = items.find(each => each.id === item?.system?.transformation);
  return owner?.system?.newLevel ? "newLevel" : "shared";
}

/** The Transformation Item a Trait Item is of - a Burst Limit's, for the card of entering that one alone. */
export function transformationOwnerOf(actor, sourceId) {
  return Array.from(actor?.items ?? []).find(each => each.id === sourceId)?.system?.transformation ?? "";
}

/**
 * Whether a Triggered/Transform effect answers entering these Transformations (`entered`, by Item id): "you use the Transformation Maneuver to
 * enter this Transformation". A Trait's, where its own - or the higher Stage inheriting it - is one of them; an Aspect's, where one of them has it. What is no Transformation's - a
 * Talent's - and an Awakening's answer any, and what says so of its own (`anyTransformation` - Unstoppable Legend (3)'s "Upon entering a
 * Transformation with..."). With an Evolved Stage entered, its Original Form is one of them (transformations.mjs enteredWith).
 */
export function answersEntering(actor, entry, entered) {
  if (!Array.isArray(entered) || !entered.length) return true;
  if (entry?.program?.blocks?.[0]?.modifiers?.anyTransformation) return true;
  const source = String(entry?.sourceId ?? "");
  if (source.startsWith("aspect:")) return entered.some(id => aspectsOf(actor.items.get(id), actor.items).some(aspect => `aspect:${aspect.id}` === source));
  const owner = transformationOwnerOf(actor, source);
  if (!owner || (kindOf(fileOf(Array.from(actor.items).find(each => each.id === owner))) === "awakening")) return true;
  return entered.includes(traitThrough(actor, owner))
    || keptThrough(actor, source, entry?.program?.blocks?.[0]?.modifiers?.effect).some(id => entered.includes(id));
}

/** The Slots a block writes, allows or forbids, whatever `if` they are under. */
function slotsWritten(block) {
  const slots = [];
  const read = list => { for (const s of list ?? []) {
    if (s.type === "if") { read(s.then); read(s.else); }
    else slots.push((s.type === "assign") ? String(s.slot) : (s.type === "forbid") ? String(s.what) : "");
  } };
  read(block?.statements);
  return slots;
}

/** Whether all a block does is change Dodge Rolls. */
export function dodgeOnly(block) {
  const slots = slotsWritten(block);
  return slots.length > 0 && slots.every(slot => /^dodge(\.|$)/.test(slot));
}

/** Whether what a block answers "when making any Combat Roll" with is anything to a Wound Roll: its Base Die, every Combat Roll's or its own. */
export function changesWound(block) {
  return slotsWritten(block).some(slot => /^(baseDie|combatRolls|wound|adaptationSpend\.roll)(\.|$)/.test(slot));
}

/** A block's moment, without its parameter. */
export function momentOf(block) {
  return String(block?.moment ?? "").split(/[(/]/)[0];
}

/**
 * The States' Triggered effects asked in code rather than written as blocks, by the id that code asks after - Feral (1)'s
 * Unhinged (chat.mjs askUnhinged), Incorporeal (1)'s (chat.mjs incorporealAnswer). The user's: these are set like the rest.
 */
export const STATE_CODE_TRIGGERS = Object.freeze({
  feral: [{ id: "state:feral#unhinged", level: 2, effect: 1 }],
  incorporeal: [{ id: "state:incorporeal#no-damage", level: 0, effect: 1 }]
});

/** A State's Triggered effects that may be set Automatic: not what costs Actions, nor what is chosen as it happens. */
export function stateTriggerBlocks(trait) {
  const { program, errors } = compileScript(trait?.script ?? "");
  if (errors.length) return [];
  return (program.blocks ?? []).filter(block => (block.mode === "triggered") && !block.budget?.actions && !chosenAsItHappens(block));
}

let stateDefaults = null;

/** The ids of every State's Triggered effect whose file makes it Automatic until set back (`automaticByDefault`). */
function stateAutomaticByDefault() {
  if (stateDefaults) return stateDefaults;
  const states = traitsOfKind("states");
  const ids = states.filter(trait => trait.automaticByDefault === true).flatMap(trait => [
    ...stateTriggerBlocks(trait).map(block => `state:${trait.id}#${block.index}`),
    ...(STATE_CODE_TRIGGERS[trait.id] ?? []).map(entry => entry.id)
  ]);
  // Kept once the Traits are in - asked before they load, it is asked again.
  if (states.length) stateDefaults = ids;
  return ids;
}

/**
 * Every effect that answers by itself: what the player set Automatic, and a State's Triggered effect its file makes
 * Automatic (the user's: all but Surging's) unless the player set it back to Triggered.
 */
export function automaticIds(actor) {
  const ids = new Set(actor?.getFlag?.("dbu-ttrpg", "automatic") ?? []);
  const back = new Set(actor?.getFlag?.("dbu-ttrpg", "triggered") ?? []);
  for (const id of stateAutomaticByDefault()) if (!back.has(id)) ids.add(id);
  return ids;
}

/**
 * What a State or a Combat Condition does as it is taken off (`[on removed]`): read from its file, since what is no longer held is among no
 * character's programs - asked of those, nothing of the kind ever answered (Surging's Fatigued, found 2026-12-22).
 */
export function goneEntries(actor, source, stacks = 1) {
  const key = String(source ?? "").split(":")[1] ?? "";
  const trait = getTrait(key);
  if (!trait) return [];
  const { program, errors } = compile(String(source), { script: trait.script }, message => console.warn(`DBU TTRPG | ${trait.name}: ${message}`));
  if (errors.length) return [];
  return (program.blocks ?? []).filter(b => b.mode === "automatic").map(b => ({ program: { ...program, blocks: [b] }, priority: PRIORITY.state, sourceId: String(source),
    sourceUuid: null, sourceName: trait.name, level: stacks, stacks, blockId: `${source}#${b.index}`, armed: true, available: true }));
}

export function reactiveFor(actor, options = {}) {
  const armed = new Set(actor.system?.armedEffects ?? actor.system?.armedTalents ?? []);
  // What the player set to Automatic on a Racial Trait (the user's): answers its moment each time, never spent off. And a
  // State's, Automatic until set back.
  const automatic = automaticIds(actor);
  const entries = programsFor(actor, options);
  const shared = sharedUses(actor, entries);

  return entries.flatMap(entry =>
    (entry.program.blocks ?? [])
      .filter(b => (b.mode === "triggered") || (b.mode === "automatic"))
      // A block waiting on a Level - Raging's Apoplectic, `from 3` - only once the State is at it (the user's: offered at every Level
      // reached), as a passive one is (interpreter.mjs levelReached).
      .filter(b => !b.modifiers?.fromLevel || ((Number(entry.level) || 0) >= Number(b.modifiers.fromLevel)))
      .map(b => ({
        ...entry,
        program: { ...entry.program, blocks: [b] },
        blockId: `${entry.sourceId}#${b.index}`,
        armed: (b.mode === "automatic") || armed.has(`${entry.sourceId}#${b.index}`)
          || (automatic.has(`${entry.sourceId}#${b.index}`) && !chosenAsItHappens(b) && !burstLimitBlock(actor, entry.sourceId, b))
          // An Option in use of several, one at a time - Dynamic Hype's: answers by itself, chosen as it was put in use.
          || Boolean(b.inUseOption)
          // A Talent armed under the old per-Talent key still counts, so nothing a
          // player armed before this change quietly stops working.
          || armed.has(entry.sourceId),
        uses: usesLeft(actor, entry.sourceId, b, siblings(entry.program, b), sharedWith(actor, entry, b, shared)),
        available: usesLeft(actor, entry.sourceId, b, siblings(entry.program, b), sharedWith(actor, entry, b, shared)).available,
        budget: b.budget
      }))
  );
}

/** What a block's uses are counted with: what `sharesUses` pairs it with, and - a Burst Limit - every Burst Limit's (BURST_USE). */
function sharedWith(actor, entry, b, shared) {
  const own = shared.get(`${entry.sourceId}#${b.index}`) ?? [];
  return (burstLimitBlock(actor, entry.sourceId, b) === "shared") ? [...own, BURST_USE] : own;
}

/**
 * The other blocks of the same printed effect - `effect 3` on two of them - which share its limit: Warrior's Pride's
 * "[Triggered/Raging, Triggered/Power, 1/Encounter]" is once between the two. Not one with no limit written on it: what only carries the effect
 * on - Prismatic Light (5)'s Counter Action as the next Combat Round starts, what Dark Ki's Raging State costs each - is no use of it.
 */
function siblings(program, b) {
  const number = b.modifiers?.effect;
  if (!number) return [];
  return (program.blocks ?? []).filter(other => (other.index !== b.index) && (other.modifiers?.effect === number)
    && (other.budget?.round || other.budget?.encounter)).map(other => other.index);
}

/**
 * Effects of two Traits that count as one for their limits - `sharesUses: 1 = steaming-fury 3` on a Trait: its 1st effect and that
 * Trait's 3rd spend the same uses (Scalding Assault (1)'s "this still counts towards its [3/Encounter] Keyword"). Each block id of the
 * pair to all of theirs, both ways.
 */
function sharedUses(actor, entries) {
  const shared = new Map();
  const traitOf = entry => getTrait(actor.items?.get?.(entry.sourceId)?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  const blocksOf = (entry, number) => (entry.program.blocks ?? []).filter(b => String(b.modifiers?.effect ?? "") === String(number))
    .map(b => `${entry.sourceId}#${b.index}`);
  for (const entry of entries) {
    const spec = traitOf(entry)?.sharesUses;
    if (!spec) continue;
    for (const part of String(spec).split(";").map(each => each.trim()).filter(Boolean)) {
      const match = part.match(/^(\d+)\s*=\s*([\w-]+)\s+(\d+)$/);
      if (!match) continue;
      const other = entries.find(each => traitOf(each)?.id === match[2]);
      if (!other) continue;
      const ids = [...blocksOf(entry, match[1]), ...blocksOf(other, match[3])];
      for (const id of ids) shared.set(id, [...new Set([...(shared.get(id) ?? []), ...ids])]);
    }
  }
  return shared;
}

/** What is left of one block's own limits - and of its printed effect's other blocks', `also`. */
/** The uses of effects running now, not written yet - by character (moments-runtime.mjs runPass). */
export const usesRunning = new Map();

export function usesLeft(actor, sourceId, b, also = [], sharedIds = []) {
  const written = actor.system?.effectUses ?? actor.system?.talentUses ?? { round: [], encounter: [] };
  // What is running now counts already: its use is written once its verbs are done (moments-runtime.mjs runPass), and what they set off - a State
  // entered - would offer it again (Warrior's Pride (3), from the Power Up and then from the Raging State entered with it).
  const running = [...(usesRunning.get(actor.uuid) ?? [])];
  const uses = running.length ? { round: [...(written.round ?? []), ...running], encounter: [...(written.encounter ?? []), ...running] } : written;
  // And another Trait's effect it counts as one with (sharedUses).
  const ids = [...new Set([`${sourceId}#${b.index}`, ...also.map(index => `${sourceId}#${index}`), ...(sharedIds ?? [])])];

  // Counts recorded under the old per-Talent key still count against the block, so a
  // use spent before this change is not handed back.
  const counts = list => (list ?? []).filter(x => ids.includes(x) || (x === sourceId)).length;

  const perRound = b.budget?.round ?? Infinity;
  // A Triggered/Defeated effect once an Encounter whatever else is said - "you can still only use the same effect once per Combat
  // Encounter" (Unending (1)): its Keyword's own limit, which more uses of the Moment do not lift.
  const defeatedBlock = (b.mode === "triggered") && (String(b.moment ?? "").split(/[(/]/)[0] === "defeated");
  const perEncounter = b.budget?.encounter ?? (defeatedBlock ? 1 : Infinity);
  const spentRound = counts(uses.round);
  const spentEncounter = counts(uses.encounter);

  return {
    round: perRound - spentRound,
    encounter: perEncounter - spentEncounter,
    available: (spentRound < perRound) && (spentEncounter < perEncounter)
  };
}

/**
 * Whether a named Trait is doing anything for this character right now.
 *
 * Written for the `benefiting` condition, which the rulebook phrases as a Trait's name.
 * The visited set comes in through the scope so two Traits naming each other terminate
 * rather than recursing until the stack gives out.
 */
export function benefitsFrom(actor, name, scope, evaluateBlock) {
  const item = (actor.items ?? []).find(i =>
    (i.type === "talent") && (i.name?.toLowerCase() === String(name).toLowerCase()));
  if (!item) return false;

  const { program } = compile(
    item.uuid, { script: item.system?.script, rows: item.system?.effects }, () => {});
  return (program.blocks ?? []).some(b => evaluateBlock(b, scope));
}

/** Drop cached programs for a source that changed, to bound how much is kept. */
export function forget(uuid) {
  for (const key of cache.keys()) {
    if (key.startsWith(`${uuid}#`)) cache.delete(key);
  }
}

/** Clear everything. Used when the world reloads its content. */
export function forgetAll() {
  cache.clear();
}
