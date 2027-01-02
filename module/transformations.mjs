/**
 * Transformations: Awakenings, Enhancements, Forms and Evolved Stages (the plan, approved 2026-11-19).
 *
 * Each one is a folder of its own under traits/transformations/<type>/ - its file of the same name, its Transformation Traits in
 * `traits/`, whatever else is its own beside them (effects/traits.mjs transformationPlace) - so that adding one is writing its
 * folder, and nothing here or anywhere in module/ names one.
 *
 * On a character a Transformation is an Item of its own (data/item-transformation.mjs) holding only what is the character's: in
 * use or not, Grade, Stacks, Mastery, what was chosen. What the rules say about it is read from its file here, every time.
 *
 * Aspects (the user's, 2026-11-19): never written into a Transformation. Each Aspect is one file, traits/aspects/<id>.dbu,
 * written against `$level` and `$param`; a Transformation only names them in its `aspects:` header, as its page does, and
 * combineAspects() puts every one in use together - the same for every Transformation there is.
 */

import { unset } from "./deletions.mjs";
import { allTraits, getTrait, resourceDefinitions, traitsOfKind } from "./effects/traits.mjs";
import { effectDepth } from "./custom-buffs.mjs";
import { RETIRED_TRAITS, optionalRule } from "./optional-rules.mjs";
import { transformationQuestion, useTransformationGate, useTransformationQuestion } from "./aside.mjs";
import { FUSION_AWAKENINGS, FUSION_MAX_BASE_TIER } from "./fusion.mjs";

export const TRANSFORMATION_TYPE = "transformation";

/** The four kinds, in the tab's order, with what their sections are called. */
export const TRANSFORMATION_KINDS = Object.freeze({
  awakening: "Awakenings",
  enhancement: "Enhancements",
  form: "Forms",
  evolved: "Evolved Stages"
});

/** Which type the folder a Transformation sits in means, where its own `type:` does not say. */
const FOLDER_KINDS = Object.freeze({
  awakenings: "awakening",
  enhancements: "enhancement",
  "forms/alternate": "form",
  "forms/legendary": "form",
  evolved: "evolved"
});

/** The seven Attributes as a Transformation's table names them. */
export const BONUS_ATTRIBUTES = Object.freeze({
  AG: "agility", FO: "force", TE: "tenacity", SC: "scholarship", IN: "insight", MA: "magic", PE: "personality"
});

const listOf = value => String(value ?? "").split(",").map(each => each.trim()).filter(Boolean);
const numbersOf = value => listOf(value).map(Number).filter(Number.isFinite);

// --- Files ---------------------------------------------------------------------------------------------------------------

/** Every Transformation there is - their own files, not their Traits. */
export function transformationFiles() {
  return traitsOfKind("transformations").filter(file => !file.owner && file.transformation);
}

/** A Transformation's file by its id, or null. */
export function transformationFile(id) {
  const file = getTrait(String(id ?? ""));
  return (file && (file.kind === "transformations") && !file.owner && file.transformation) ? file : null;
}

/** A Transformation Item's file, or null. */
export function fileOf(item) {
  return transformationFile(item?.system?.transformationId);
}

/** Awakening, Enhancement, Form or Evolved Stage - its `type:`, or what its folder says. */
export function kindOf(file) {
  const own = String(file?.type ?? "").trim().toLowerCase();
  if (own in TRANSFORMATION_KINDS) return own;
  return FOLDER_KINDS[file?.transformationFolder] ?? "";
}

/** A Form's Form Type - Alternate or Legendary - from its `subtype:` or its folder. */
export function formTypeOf(file) {
  const own = String(file?.subtype ?? "").trim().toLowerCase();
  if ((own === "alternate") || (own === "legendary")) return own;
  if (file?.transformationFolder === "forms/legendary") return "legendary";
  if (file?.transformationFolder === "forms/alternate") return "alternate";
  return "";
}

/** Its Transformation Traits' files, in their order: those in its folder's `traits/`. */
export function traitFilesOf(file) {
  if (!file) return [];
  // Not an Option of one of them (`optionOf`), which is chosen as that one is gained.
  return traitsOfKind("transformations").filter(each => (each.owner === file.transformation) && !each.optionOf)
    .sort((a, b) => ((Number(a.order) || 0) - (Number(b.order) || 0)) || String(a.name).localeCompare(String(b.name)));
}

/**
 * Every Transformation Trait a Transformation has, its Variant's inheritance included: "A Variant inherits all of the Traits of
 * the Transformation it is a Variant of, except those it replaces (the original's name in brackets)" - and (the user's,
 * 2026-11-16) its own Burst Limit, Mastery, Transcendent or Legendary Trait replaces the original's, which it inherits only where
 * it has none of its own; one with Peaked inherits no Mastery Trait. In the original's order, each replaced one where it stood.
 */
export function traitFilesFor(file, depth = 0) {
  return withBroughtTraits(withCarriedTraits(file, traitFilesForVariant(file, depth)));
}

/**
 * The names of the Traits a Transformation's own take the place of - "Pink Flame of Divinity (Blue Flame of Power)" - and, through the
 * Variants it is of, what those took the place of in turn: Super Saiyan Blue's Blue Flame of Power was "(Red Flame of Life)", so Super
 * Saiyan Rosé's Pink Flame of Divinity takes Red Flame of Life's place too.
 */
export function replacedNamesOf(file) {
  const names = new Set(traitFilesForVariant(file).map(trait => String(trait.replaces ?? "").toLowerCase()).filter(Boolean));
  for (let original = file?.variantOf ? transformationFile(file.variantOf) : null, depth = 0; original && (depth < 4);
    original = original.variantOf ? transformationFile(original.variantOf) : null, depth++) {
    for (const trait of traitFilesOf(original)) {
      if (names.has(String(trait.name).toLowerCase()) && trait.replaces) names.add(String(trait.replaces).toLowerCase());
    }
  }
  return names;
}

/**
 * A Form of a higher Stage that may be held without the lower one (`carriesStage: <form>` - Super Saiyan Rosé: "does not require access to
 * the lower stage Transformation in its Transformation Line"): it carries that Form's Traits all the same (the owner's, 2026-12-19: not
 * requiring it is not not inheriting) - not its Mastery Traits, which want that Form Mastered, nor those its own take the place of. Set
 * aside while a Form of that Stage is held (traitAsideAlone), which it then inherits from as any higher Stage does.
 */
function withCarriedTraits(file, list) {
  const carried = file?.carriesStage ? transformationFile(String(file.carriesStage).trim()) : null;
  if (!carried) return list;
  const ids = new Set(list.map(trait => trait.id));
  const replaced = replacedNamesOf(file);
  const more = traitFilesFor(carried).filter(trait => (trait.slot !== "mastery") && !ids.has(trait.id)
    && !replaced.has(String(trait.name).toLowerCase()));
  return [...list, ...more];
}

/** Whether a Trait of a Transformation is one it carries from a lower Stage (`carriesStage`), not one of its own. */
function carriedTrait(ownerFile, trait) {
  if (!ownerFile?.carriesStage || !trait) return false;
  return !withBroughtTraits(traitFilesForVariant(ownerFile)).some(each => each.id === trait.id)
    || traitFilesFor(transformationFile(String(ownerFile.carriesStage).trim())).some(each => each.id === trait.id);
}

/**
 * A Trait of it that brings another Trait along (`bringsTrait: <trait id>` - Empowered by Pain (1): "Gain the Song of Hope Legendary Trait
 * if you do not already possess it"): that one had with it, after the rest. One held through another Transformation too counts once
 * (transformationTraitAside's Double Dip).
 */
function withBroughtTraits(list) {
  const ids = new Set(list.map(trait => trait.id));
  const brought = list.flatMap(trait => String(trait.bringsTrait ?? "").split(",").map(id => id.trim()).filter(Boolean))
    .filter(id => !ids.has(id)).map(id => getTrait(id)).filter(Boolean);
  // And a group of another's, of which some are chosen (`bringsGroup: <transformation id> <group>` - Splendid Form (4): "Gain access to a Brilliant
  // Evolution Trait (see - Brilliant Evolution)").
  const grouped = list.flatMap(trait => String(trait.bringsGroup ?? "").split(",").map(each => each.trim().split(/\s+/)).filter(([id, group]) => id && group))
    .flatMap(([id, group]) => traitFilesOf(transformationFile(id)).filter(trait => trait.group === group)).filter(trait => !ids.has(trait.id));
  return [...list, ...brought.filter((trait, index) => brought.findIndex(other => other.id === trait.id) === index), ...grouped];
}

function traitFilesForVariant(file, depth = 0) {
  const own = traitFilesOf(file);
  const original = (depth < 4) && file?.variantOf ? transformationFile(file.variantOf) : null;
  if (!original) return own;
  const replacing = new Map(own.filter(trait => trait.replaces).map(trait => [String(trait.replaces).toLowerCase(), trait]));
  const ownSlots = new Set(own.map(trait => trait.slot).filter(slot => slot && (slot !== "trait")));
  const peaked = parseAspects(file.aspects).some(aspect => aspect.id === "peaked");
  const merged = [];
  for (const trait of traitFilesForVariant(original, depth + 1)) {
    const instead = replacing.get(String(trait.name).toLowerCase());
    if (instead) merged.push(instead);
    else if ((trait.slot && (trait.slot !== "trait") && ownSlots.has(trait.slot)) || (peaked && (trait.slot === "mastery"))) continue;
    else merged.push(trait);
  }
  return [...merged, ...own.filter(trait => !merged.includes(trait))];
}

// --- Aspects ---------------------------------------------------------------------------------------------------------------

/** An Aspect's id from its name: "Enhanced Save" is enhanced-save. */
export function aspectId(name) {
  return String(name ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * One Aspect as a page writes it: "Growth (LV3)", "Rampaging (LV G)", "Growth (Level G)", "Draining 2", "Enhanced Save
 * (Impulsive/Corporeal)", "Variant (Evil Aura)". A Mastery Trait's change to them leads with a sign: "-Draining", "+Natural (LV1)". "M levels of
 * the Scaling Aspect (max. 2)" is "+Scaling (LV M, max 2)": `most`.
 *
 * @returns {{id: string, name: string, level: string|null, params: string[], sign: number, most?: number}}
 */
export function parseAspect(entry) {
  let text = String(entry ?? "").trim();
  let sign = 0;
  if (/^[+-]/.test(text)) {
    sign = (text[0] === "-") ? -1 : 1;
    text = text.slice(1).trim();
  }
  let name = text;
  let level = null;
  let most = null;
  let params = [];
  const bracketed = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(text);
  if (bracketed) {
    name = bracketed[1];
    const inner = bracketed[2].trim();
    const levelled = /^(?:LV|Level)\s*([\w]+)(?:\s*,\s*max\.?\s*(\d+))?$/i.exec(inner);
    if (levelled) {
      level = levelled[1];
      if (levelled[2]) most = Number(levelled[2]);
    }
    else params = inner.split("/").map(each => each.trim()).filter(Boolean);
  }
  else {
    const trailing = /^(.*?)\s+(\d+|[GMSZ])$/.exec(text);
    if (trailing) {
      name = trailing[1];
      level = trailing[2];
    }
  }
  return { id: aspectId(name), name: name.trim(), level, params, sign, ...((most === null) ? {} : { most }) };
}

/** A list of them, split on the commas outside brackets. */
export function parseAspects(text) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const character of String(text ?? "")) {
    if (character === "(") depth++;
    if (character === ")") depth = Math.max(0, depth - 1);
    if ((character === ",") && !depth) {
      parts.push(current);
      current = "";
    }
    else current += character;
  }
  parts.push(current);
  return parts.map(each => each.trim()).filter(Boolean).map(parseAspect);
}

/** An Aspect's own file - traits/aspects/<id>.dbu, its id `aspect-<id>` (a State of the same name has the bare one) - or null. */
export function aspectFile(id) {
  const file = getTrait(`aspect-${aspectId(id)}`);
  return (file?.kind === "aspects") ? file : null;
}

/**
 * An Awakening's Stacks: its own - or, one whose file says they are a Combat Condition's stacks (`stacksFromCondition:` - Absorption's,
 * Unified's, kept as the marks the Absorb and Unify Maneuvers give), that Condition's on its character.
 */
/**
 * Its Maximum No of Stacks as its file writes it - a number, or one against the Tier: "1(bT)" a Stack for each base Tier of Power (Factor
 * Restoration's), "1(T)" for each Tier of Power. Over it is warned, never refused.
 */
export function maxStacksOf(file, actor = null) {
  return stacksWritten(file?.maxStacks, actor);
}

/**
 * The most of its Stacks an Optional Rule gives while it takes them out of the Awakening Limit (`outsideLimitMax:` - "You can only gain 1(bT)
 * stacks of Results of Training through this means"), or 0 where none does. Over it said, never refused.
 */
export function outsideLimitMost(file, actor = null) {
  return (file?.outsideLimitRule && file.outsideLimitMax && optionalRule(file.outsideLimitRule)) ? stacksWritten(file.outsideLimitMax, actor) : 0;
}

function stacksWritten(value, actor) {
  const written = String(value ?? "").trim();
  const tiered = /^(\d+)\s*\((bT|T)\)$/.exec(written);
  if (tiered) {
    const tier = (tiered[2] === "bT") ? Number(actor?.system?.baseTierOfPower) : Number(actor?.system?.tierOfPower);
    return Number(tiered[1]) * Math.max(1, tier || 1);
  }
  return Number(written) || 1;
}

/**
 * The choices a Stack each makes, where its file says (Factor Restoration's, the Optional Rule) - made as any row choice is, on its row or on
 * its Trait's pencil (`choicesOn:`, the Options tab; the owner's, 2026-12-21: "no me deja elegir nada en option"), one a Stack it has:
 * `regainsExchanged: true` - which Secondary Racial Trait exchanged for a Factor Trait is had again (`regained<N>`, race-traits.mjs
 * regainedTraits); `bonusPerStack: AG/TE/...` - which of those Attributes has its Attribute Modifier Bonus 1 higher (`stackBonus<N>`,
 * bonusesOf); `choicePerStack: <key> | <Label> | value=Label; ... | not the last` - any other, `<key><N>` (Results of Training (4)'s Combat Roll),
 * which its Traits' scripts count: `$count.<key>.<value>` (rowWritten). "Not the last": the one the Stack before or after chose, said on it -
 * never refused. A Stack lost leaves its choice unread; gained again, it is there to change.
 */
function stackChoicesOf(item, file) {
  if (!file || (!file.regainsExchanged && !file.bonusPerStack && !file.choicePerStack)) return [];
  const stacks = stacksOf(item, file);
  const choices = [];
  // Exchanged Secondary Racial Traits: those Factor Traits stand for (`exchangedFor`) - not one another Stack has back already.
  const exchanged = Array.from(item?.parent?.items ?? []).filter(each => (each.type === "racial") && each.system?.factor && !each.system?.transformation)
    .map(each => ({ id: String(each.flags?.["dbu-ttrpg"]?.exchangedFor ?? ""), factor: each.name }))
    .filter(({ id }) => id && (getTrait(id)?.importance === "secondary"));
  const codes = String(file.bonusPerStack ?? "").split("/").map(each => each.trim().toUpperCase()).filter(each => each in BONUS_ATTRIBUTES);
  for (let stack = 1; stack <= stacks; stack++) {
    if (file.regainsExchanged) {
      const key = `regained${stack}`;
      const chosen = rowChoice(item, key);
      const elsewhere = new Set(Array.from({ length: stacks }, (_, at) => at + 1).filter(other => other !== stack)
        .map(other => rowChoice(item, `regained${other}`)).filter(Boolean));
      choices.push({ key, label: (stacks > 1) ? `Racial Trait regained (Stack ${stack})` : "Racial Trait regained", other: "", chosen,
        options: exchanged.filter(({ id }) => (id === chosen) || !elsewhere.has(id))
          .map(({ id, factor }) => ({ value: id, label: `${getTrait(id)?.name ?? id} (for ${factor})` })) });
    }
    if (codes.length) {
      const key = `stackBonus${stack}`;
      choices.push({ key, label: (stacks > 1) ? `Attribute +1 (Stack ${stack})` : "Attribute +1", other: "", chosen: rowChoice(item, key),
        options: codes.map(code => ({ value: code, label: BONUS_ATTRIBUTES[code].replace(/^./, letter => letter.toUpperCase()) })) });
    }
    if (file.choicePerStack) {
      const [name, label = name, list = "", rule = ""] = [].concat(file.choicePerStack).join(", ").split("|").map(part => part.trim());
      const beside = (rule === "not the last") ? [stack - 1, stack + 1].filter(other => (other >= 1) && (other <= stacks))
        .map(other => ({ other, value: rowChoice(item, `${name}${other}`) })) : [];
      const key = `${name}${stack}`;
      choices.push({ key, label: (stacks > 1) ? `${label} (Stack ${stack})` : label, other: "", chosen: rowChoice(item, key),
        options: list.split(";").map(part => part.split("=").map(each => each.trim())).filter(([value]) => value).map(([value, shown]) => {
          const taken = beside.find(each => each.value === value);
          return { value, label: `${shown || value}${taken ? ` - Stack ${taken.other}'s, not twice in a row` : ""}` };
        }) });
    }
  }
  return choices;
}

export function stacksOf(item, file = fileOf(item)) {
  if (file?.stacksFromCondition) return Math.max(0, Number(item?.parent?.system?.conditions?.[file.stacksFromCondition]) || 0);
  return Math.max(0, Number(item?.system?.stacks) || 0);
}

/** G, Z, S and M for one Transformation Item: its Grade, Stacks, Stage and Mastery. */
export function lettersOf(item, file = fileOf(item)) {
  return {
    G: Math.max(1, Number(item?.system?.grade) || 1),
    Z: stacksOf(item, file),
    S: Math.max(0, Number(file?.stage) || 0),
    M: Math.max(0, Number(item?.system?.mastery) || 0)
  };
}

/** A level as written - "3", "G" - as a number for this Item; one where an Aspect without levels has none. */
function levelOf(written, letters) {
  if (written === null || written === undefined || written === "") return null;
  if (/^\d+$/.test(String(written))) return Number(written);
  return letters[String(written).toUpperCase()] ?? 0;
}

/** A Grade's own line in a Transformation's file - `grade2: stress 10; AG 3(T); aspects Straining` - as its parts. */
export function gradeRow(file, grade) {
  const raw = String(file?.[`grade${Number(grade) || 1}`] ?? "").trim();
  const row = { bonuses: {}, aspects: [], values: {} };
  if (!raw) return row;
  for (const part of raw.split(";").map(each => each.trim()).filter(Boolean)) {
    const [key, ...rest] = part.split(/\s+/);
    const value = rest.join(" ");
    const attributes = key.split("/").map(each => each.toUpperCase());
    if (attributes.every(each => each in BONUS_ATTRIBUTES)) {
      for (const each of attributes) row.bonuses[BONUS_ATTRIBUTES[each]] = value;
    }
    else if (key.toLowerCase() === "aspects") row.aspects = parseAspects(value);
    else row.values[key] = value;
  }
  return row;
}

/**
 * The Aspects one Transformation Item has now: those its file names, its Grade's, and what its Traits had change about them
 * (a Mastery Trait's `aspects: -Draining, +Natural (LV1)`), each with its level for this Item - what it is in use as aside.
 */
export function aspectsOf(item, items = item?.parent?.items) {
  const file = fileOf(item);
  if (!file) return [];
  const letters = lettersOf(item, file);
  const own = [...parseAspects(file.aspects), ...gradeRow(file, letters.G).aspects, ...chosenAspects(item, file),
    // Given it as it was entered, until it is left (giveAspectWhileIn - Bursting Transformation (3)'s Bursting).
    ...parseAspects(rowChoice(item, "givenAspects"))];
  const changes = Array.from(items ?? []).filter(each => (each.type === "racial") && (each.system?.transformation === item.id)
    && !transformationTraitAside(each, items))
    .flatMap(each => {
      const trait = getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "");
      // [Acclimated] (an Evolved Stage's, the user's 2026-11-16): "If the Original Form is Mastered: Remove the Rampaging Aspect from this
      // Evolved Stage" - `aspectsAcclimated:`, read only while the Form it is on is Mastered.
      // `aspectsAcclimatedFully:` while it is Fully Mastered (Berserk Controlled (1)) - on top of the other: Barrier Form (1)'s "by 1", then "by 2
      // instead", is a level in each.
      const original = (kindOf(file) === "evolved") ? originalFormOf(Array.from(items ?? []).filter(other => other.id !== item.id)) : null;
      const acclimated = [...(isMastered(original) ? parseAspects(trait?.aspectsAcclimated) : []),
        ...(isFullyMastered(original) ? parseAspects(trait?.aspectsAcclimatedFully) : [])];
      return [...parseAspects(trait?.aspects), ...acclimated];
    });
  // On a Form of a Line with Stages, what its file says of its Aspects there (`stagedAspects: -Scaling` - Empowered Staged Forms).
  if (file.stagedAspects && stagedOn(item, items)) changes.push(...parseAspects(file.stagedAspects));
  // Given by a Trait of another of them in use - Divine Candidate (1): "All of your Transformations with the God Ki Aspect gain the
  // Perfect Ki Control Aspect" (`grantsAspect: Perfect Ki Control`, `grantsAspectIf: God Ki` - what the one given it must have).
  const ownIds = new Set(own.map(aspect => aspect.id));
  const given = Array.from(items ?? []).filter(each => (each.type === "racial") && each.system?.transformation
    && (each.system.transformation !== item.id) && !transformationTraitAside(each, items))
    .map(each => getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")).filter(trait => trait?.grantsAspect)
    .filter(trait => !trait.grantsAspectIf || ownIds.has(aspectId(trait.grantsAspectIf)))
    .flatMap(trait => parseAspects(trait.grantsAspect).map(aspect => ({ ...aspect, sign: 1 })));
  // Given to this one by any Trait or Talent had - `grantsAspectTo:` (aspectsGivenTo).
  given.push(...aspectsGivenTo(item, file, items).map(aspect => ({ ...aspect, sign: 1 })));
  const held = new Map();
  for (const aspect of [...own.map(each => ({ ...each, sign: 1 })), ...changes, ...given]) {
    const said = levelOf(aspect.level, letters);
    const level = ((said !== null) && aspect.most) ? Math.min(said, aspect.most) : said;
    const had = held.get(aspect.id);
    if (aspect.sign < 0) {
      if (!had) continue;
      // "-Draining" takes it all; "-Draining (LV1)" a level of it.
      if ((level === null) || (had.level === null)) held.delete(aspect.id);
      else if (had.level - level <= 0) held.delete(aspect.id);
      else held.set(aspect.id, { ...had, level: had.level - level });
      continue;
    }
    // "Choose between 0~3 levels of the Growth Aspect": none of it at 0.
    if ((level === 0) && /^\d+$/.test(String(aspect.level ?? ""))) continue;
    if (!had) held.set(aspect.id, { id: aspect.id, name: aspect.name, level, params: [...aspect.params] });
    else held.set(aspect.id, { ...had, level: (had.level === null) ? level : had.level + (level ?? 0),
      params: [...new Set([...had.params, ...aspect.params])] });
  }
  return [...held.values()];
}

/** The most levels of an Aspect a Transformation's own Traits let it reach (`aspectMax: Growth 4` - Super Giant Form (2)), 0 where none says. */
function aspectMostOf(item, items, id) {
  return Math.max(0, ...items.filter(each => (each.type === "racial") && (each.system?.transformation === item.id) && !transformationTraitAside(each, items))
    .map(each => String(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.aspectMax ?? "").match(/^(.+?)\s+(\d+)$/))
    .map(said => (said && (aspectId(said[1]) === id)) ? Number(said[2]) : 0));
}

/**
 * Every Aspect in use on a character, put together as the rules say: "Aspects that are shared are not duplicated, unless they
 * have levels, which are added together (up to their maximum)" - and an Aspect marked `solo` in its file, whose levels are not
 * added between Transformations, the highest of them. What goes in brackets is put together (Enhanced Save's Saves).
 *
 * @returns {Array<{id, name, level, params, from: string[], items: object[], file: object|null}>}
 */
export function combineAspects(actor) {
  const items = Array.from(actor?.items ?? []);
  const combined = new Map();
  for (const item of transformationsInUse(actor)) {
    for (const aspect of aspectsOf(item, items)) {
      const file = aspectFile(aspect.id);
      const had = combined.get(aspect.id);
      if (!had) {
        combined.set(aspect.id, { ...aspect, from: [item.name], items: [item], file });
        continue;
      }
      had.from.push(item.name);
      had.items.push(item);
      had.params = [...new Set([...had.params, ...aspect.params])];
      // "All" has the others in it: Enhanced Save (All) beside (Impulsive) gave Impulsive twice - "Aspects that are shared are not duplicated".
      if (had.params.some(param => aspectId(param) === "all")) had.params = had.params.filter(param => aspectId(param) === "all");
      if ((had.level !== null) || (aspect.level !== null)) {
        had.level = file?.solo ? Math.max(had.level ?? 0, aspect.level ?? 0) : (had.level ?? 0) + (aspect.level ?? 0);
      }
    }
  }
  for (const aspect of combined.values()) {
    const max = Math.max(Number(aspect.file?.max) || 0, ...aspect.items.map(item => aspectMostOf(item, items, aspect.id)));
    if (max && (aspect.level !== null)) aspect.level = Math.min(aspect.level, max);
  }
  return [...combined.values()];
}

/** An Aspect's level among those in use - 0 where it is not in use; 1 for one in use that has no levels. */
export function aspectLevel(actor, id) {
  const found = combineAspects(actor).find(aspect => aspect.id === aspectId(id));
  return found ? (found.level ?? 1) : 0;
}

/** Whether an Aspect is in use. */
export function hasAspect(actor, id) {
  return aspectLevel(actor, id) > 0;
}

/**
 * One Aspect's script, with what it is in use as written in: `$level` its level, a line naming `$param` once for each of
 * its bracketed parts ("save.$param += 1(T);" for Impulsive and Corporeal - "All" is `all`), `$agBonus` the highest Agility
 * Modifier Bonus of the Transformations it came from (High Speed's). Empty where the Aspect has no script (yet).
 */
export function aspectScript(aspect) {
  let script = String(aspect?.file?.script ?? "");
  if (!/^\s*\[/m.test(script)) return "";
  // `$param` camel-cased for a Slot's name (save.$param - corporeal), `$paramId` as an id (a State's - Innate State (Radiant God): radiant-god).
  const params = (aspect.params ?? []).map(each => ({ camel: aspectId(each).replace(/-([a-z])/g, (all, letter) => letter.toUpperCase()),
    id: aspectId(each) }));
  script = script.split("\n").flatMap(line => line.includes("$param")
    ? params.map(param => line.replaceAll("$paramId", param.id).replaceAll("$param", param.camel)) : [line])
    .join("\n");
  const agility = (aspect.items ?? []).map(item => bonusesOf(item).agility).filter(Boolean)
    .sort((a, b) => (b.coefficient / (b.halved ? 2 : 1)) - (a.coefficient / (a.halved ? 2 : 1)))[0];
  script = script.replaceAll("$agBonus", agility ? bonusWritten(agility) : "0");
  // Draining's T: "the highest Tier of Power Requirement for any Transformation(s) you are currently in".
  const owner = aspect.items?.[0]?.parent;
  // Not an Awakening's: had, not entered (topTierInUse).
  const topReq = Math.max(1, topTierInUse(owner));
  script = script.replaceAll("$topReq", String(topReq));
  // Absorbed Apparel: "the Apparel Bonus of the highest piece of Apparel you had equipped" as it was entered (its row's `absorbedBonus`).
  const absorbed = Math.max(0, ...(aspect.items ?? []).map(item => Number(rowChoice(item, "absorbedBonus")) || 0));
  script = script.replaceAll("$absorbedBonus", String(absorbed));
  return script.replaceAll("$level", String(aspect.level ?? 1));
}

// --- Attribute Modifier Bonuses ------------------------------------------------------------------------------------------------

/** A table's cell - "+1(T)", "+2", "G(T)", "*" - as a coefficient and its unit, for one Item. Null for "–" or nothing. */
export function readBonus(written, letters) {
  const text = String(written ?? "").replace(/\s+/g, "").replace(/^\+/, "");
  if (!text || /^[-–—]$/.test(text) || (text === "N/A")) return null;
  // "-1(T)" too - Muscular Form's Agility.
  const match = /^([-–]?)([0-9]+|[GMSZ])(\((?:b)?T\))?$/i.exec(text);
  if (!match) return null;
  const amount = /^\d+$/.test(match[2]) ? Number(match[2]) : (letters[match[2].toUpperCase()] ?? 0);
  return { coefficient: match[1] ? -amount : amount, unit: (match[3] ?? "").replace(/[()]/g, "") };
}

/** A bonus as the effects language writes it: 2(T), 3(bT), 1 - halved by Weakening, floor(7(T) / 2); one below nothing, 0 - 1(T). */
export function bonusWritten(bonus) {
  const size = Math.abs(bonus.coefficient);
  const whole = bonus.unit ? `${size}(${bonus.unit})` : String(size);
  const said = bonus.halved ? `floor(${whole} / 2)` : whole;
  return (bonus.coefficient < 0) ? `0 - ${said}` : said;
}

/** A bonus as the sheet shows it: 7(T), or 7(T) ÷ 2 where Weakening halves it. */
export function bonusShown(bonus) {
  const whole = bonus.unit ? `${bonus.coefficient}(${bonus.unit})` : String(bonus.coefficient);
  return bonus.halved ? `${whole} ÷ 2` : whole;
}

/**
 * A Transformation Item's Attribute Modifier Bonuses now, by Attribute: its file's table (`bonuses: AG +1(T), FO +1(T)`), a "*"
 * filled from its Grade's line; an Awakening's once for each Stack ("the Attribute Bonuses are added together for each Stack").
 * Higher Scales and Prelude: "+1(T) per Higher Scale (except SC/IN/PE)"; Prelude "-1(T) (min. 1(T))".
 */
export function bonusesOf(item, file = fileOf(item)) {
  if (!file) return {};
  const letters = lettersOf(item, file);
  const row = gradeRow(file, letters.G);
  const table = {};
  for (const part of listOf(file.bonuses)) {
    const [key, ...rest] = part.split(/\s+/);
    const attributes = key.split("/").map(each => each.toUpperCase());
    if (!attributes.every(each => each in BONUS_ATTRIBUTES)) continue;
    for (const each of attributes) table[BONUS_ATTRIBUTES[each]] = rest.join("");
  }
  for (const [attribute, value] of Object.entries(row.bonuses)) table[attribute] = value;
  // Monstrous Ascension (1): "Choose an Attribute (AG/TE or FO+MA). Increase the Attribute Modifier Bonus of that Attribute(s) by 1(T)" -
  // `bonusChosen: <choice> 1(T)`, its value the Attributes ("ag", "fo-ma").
  const [bonusKey, bonusAmount] = String(file.bonusChosen ?? "").split(/\s+/);
  const extraFor = new Map();
  if (bonusKey) {
    for (const code of String(rowChoice(item, bonusKey)).split("-").map(each => each.toUpperCase()).filter(each => each in BONUS_ATTRIBUTES)) {
      extraFor.set(BONUS_ATTRIBUTES[code], readBonus(bonusAmount, letters));
    }
  }
  for (const [attribute, extra] of extraFor) {
    const had = readBonus(table[attribute], letters);
    if (!extra) continue;
    table[attribute] = had ? `${had.coefficient + extra.coefficient}(${had.unit || extra.unit})` : bonusWritten(extra);
  }
  const scales = scalesOf(item, item?.parent?.items);
  const awakening = kindOf(file) === "awakening";
  const bonuses = {};
  for (const [attribute, written] of Object.entries(table)) {
    const bonus = readBonus(written, letters);
    if (!bonus || !bonus.coefficient) continue;
    // Once a Stack - but none for one a Trait gives without it (freeStacksOf).
    if (awakening) bonus.coefficient *= Math.max(0, letters.Z - freeStacksOf(item, file));
    if (bonus.unit === "T") {
      if (scales && !["scholarship", "insight", "personality"].includes(attribute)) bonus.coefficient += scales;
      if (item?.system?.prelude && (bonus.coefficient > 0)) bonus.coefficient = Math.max(1, bonus.coefficient - 1);
    }
    if (bonus.coefficient) bonuses[attribute] = bonus;
  }
  // Raised as it was entered, until it is left or not entered (`boost` on its row, `{"force": 2}` in (T)) - Enhanced Transformation (2)'s
  // "Attribute Modifier Bonus (FO/MA) ... by 2(T)".
  const boost = (() => { try { return JSON.parse(rowChoice(item, "boost") || "{}"); } catch { return {}; } })();
  for (const [attribute, amount] of Object.entries(boost)) {
    if (!(Number(amount) > 0) || !Object.values(BONUS_ATTRIBUTES).includes(attribute)) continue;
    const had = bonuses[attribute] ?? { coefficient: 0, unit: "T" };
    bonuses[attribute] = { coefficient: had.coefficient + Number(amount), unit: had.unit || "T" };
  }
  addOwnBonuses(bonuses, item, file, letters);
  // `bonusPerStack:` (Factor Restoration (2)): "select an Attribute ... Increase the Attribute Modifier Bonus of this Transformation for the
  // selected Attribute by 1 (after calculating stacks)" - one chosen for each Stack it has (stackChoicesOf).
  if (file.bonusPerStack) {
    for (let stack = 1; stack <= Math.max(0, letters.Z); stack++) {
      const attribute = BONUS_ATTRIBUTES[rowChoice(item, `stackBonus${stack}`)];
      if (!attribute) continue;
      const had = bonuses[attribute] ?? { coefficient: 0, unit: "" };
      bonuses[attribute] = { coefficient: had.coefficient + 1, unit: had.unit };
    }
  }
  // Fused Transformation (4): "Increase the Attribute Modifier Bonus (AG/FO/TE/MA) of your Fused Form ... Alternate Form: 1(T), Legendary
  // Form: 2(T)" (`fusedFormBonus: alternate 1; legendary 2` on the Fusion Modifier).
  if ((kindOf(file) === "form") && item?.parent) {
    const rule = Array.from(item.parent.items ?? []).map(each => getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.fusedFormBonus).find(Boolean);
    if (rule && fusedFormIds(item.parent).includes(file.id)) {
      const amount = Number(new RegExp(`${formTypeOf(file) || "alternate"}\\s+(\\d+)`).exec(String(rule))?.[1]) || 0;
      for (const attribute of ["agility", "force", "tenacity", "magic"].filter(() => amount)) {
        const had = bonuses[attribute] ?? { coefficient: 0, unit: "T" };
        bonuses[attribute] = { coefficient: had.coefficient + amount, unit: had.unit || "T" };
      }
    }
  }
  // "+N in the three Attributes with the highest Attribute Scores" of each of its Characters (`bonusesPerOwner: top3 N` - an
  // Absorbed Character's +1 a stack, the Possessing Character's or the Past Life's +2). A tie: the first of them.
  const [rule, amount] = String(file.bonusesPerOwner ?? "").split(/\s+/);
  if (rule === "top3") {
    for (const owner of ownersOf(item, file)) {
      const scores = (owner.scores ? Object.entries(owner.scores)
        : Object.entries(owner.actor?.system?.attributes ?? {}).map(([key, value]) => [key, Number(value?.score) || 0]))
        .sort((a, b) => b[1] - a[1]).slice(0, 3);
      for (const [attribute] of scores) {
        const had = bonuses[attribute] ?? { coefficient: 0, unit: "" };
        bonuses[attribute] = { coefficient: had.coefficient + (Number(amount) || 1), unit: had.unit };
      }
    }
  }
  // Weakening, last: "If your current Ki Point Pool is below 1/4 of your Maximum Ki Point Pool while in this Transformation, reduce this
  // Transformation's Attribute Modifier Bonuses (after all calculations) by 1/2" - each bonus's whole value halved, rounded down (`halved`:
  // floor(7(T) / 2), not 3(T)). An Evolved Stage's with its Original Form's Aspects (the owner's: it inherits them). "You do not suffer this
  // effect if you have entered this Transformation through the effects of the Heartbeat Aspect."
  if (weakened(item)) for (const bonus of Object.values(bonuses)) bonus.halved = true;
  return bonuses;
}

/**
 * What its own Traits - and the Options chosen on them - put on its Attribute Modifier Bonuses while they apply, `bonusesAdd:` (entries parted by
 * ";", their conditions as `grantsAspectTo`'s): "AG/TE 1(T)" (Transforming Class Up (2)'s Options), "AG 1(T) if mastered", and "AG/FO/MA 1(T) per
 * power max 3" - once for each stack of that Resource, 3 at most (Principles of Kaioken (3)). `bonusesFromOriginal: 1(T)`: that much in each
 * Attribute its Original Form has a bonus to and it has none itself (Cha-La Head Cha-La (2)). And its file's `stagedBonus:`, where its Original
 * Form is of a Line with Stages (stagedOn). What the sheet's row, High Speed and Weakening read - not a script's `<attribute>.mod`.
 */
function addOwnBonuses(bonuses, item, file, letters) {
  const items = item?.parent?.items;
  if (!items) return;
  const put = (attribute, coefficient, unit) => {
    const had = bonuses[attribute] ?? { coefficient: 0, unit };
    bonuses[attribute] = { ...had, coefficient: had.coefficient + coefficient, unit: had.unit || unit };
    if (!bonuses[attribute].coefficient) delete bonuses[attribute];
  };
  const add = (written, times = 1) => {
    const [codes, ...amount] = String(written).trim().split(/\s+/);
    const read = readBonus(amount.join(""), letters);
    if (!read || !times) return;
    for (const code of codes.split("/").map(each => each.toUpperCase()).filter(each => each in BONUS_ATTRIBUTES)) {
      put(BONUS_ATTRIBUTES[code], read.coefficient * times, read.unit);
    }
  };
  if (file.stagedBonus && stagedOn(item, items)) for (const entry of headerEntries(file.stagedBonus)) add(entry);
  for (const value of ownTraitHeaders(item, items, "bonusesAdd", { options: true })) {
    for (const entry of headerEntries(value)) {
      const [said, when = ""] = entry.split(/\s+if\s+/i);
      if (when && !headerCondition(item, file, letters, when)) continue;
      const [amount, per = ""] = said.split(/\s+per\s+/i);
      const [resource, , most] = per.trim().split(/\s+/);
      const stacks = resource ? Math.max(0, Number(item.parent.system?.resources?.[resource.toLowerCase()]?.stacks) || 0) : 1;
      add(amount, resource ? Math.min(stacks, Number(most) || stacks) : 1);
    }
  }
  if (kindOf(file) !== "evolved") return;
  for (const value of ownTraitHeaders(item, items, "bonusesFromOriginal")) {
    const on = originalFormOf(Array.from(items).filter(each => each.id !== item.id));
    const read = readBonus(value, letters);
    if (!on || !read) continue;
    for (const [attribute, bonus] of Object.entries(bonusesOf(on))) {
      if ((bonus.coefficient > 0) && !bonuses[attribute]) put(attribute, read.coefficient, read.unit);
    }
  }
}

/** Whether Weakening halves a Transformation's Attribute Modifier Bonuses now: its Aspect (its Original's too), Ki below 1/4, not by Heartbeat. */
export function weakened(item) {
  const ki = item?.parent?.system?.ki;
  // The Maximum of the last preparation where there is one (actor-character.mjs `_dbuKiMax`), as kiBelowQuarter reads it.
  const max = Number(item?.parent?._dbuKiMax ?? ki?.max) || 0;
  // "While in this Transformation": not one out of use (its row shows it whole).
  if (!ki || !inUse(item) || heartbeatOf(item) || !(Number(ki.value) < max / 4)) return false;
  return aspectsWithOriginal(item, item.parent?.items).some(aspect => aspect.id === "weakening");
}

/**
 * The Characters an Awakening is held through - each stack's own (the Absorbed, the Merged), read off its character's flag
 * (`ownersFromFlag:` - the Absorb and Unify Maneuvers' lists) - or the one chosen on its row (`ownerChoice: true` - the Possessing
 * Character, the Past Life). Each { uuid, name, temporary, actor }.
 */
export function ownersOf(item, file = fileOf(item)) {
  const find = uuid => (uuid && globalThis.fromUuidSync) ? globalThis.fromUuidSync(uuid) : null;
  if (file?.ownersFromFlag) {
    return Array.from(item?.parent?.getFlag?.("dbu-ttrpg", file.ownersFromFlag) ?? [])
      .map(entry => ({ uuid: entry?.uuid ?? "", name: entry?.name ?? "", temporary: Boolean(entry?.temporary), actor: find(entry?.uuid),
        // A DNA Copy's Attribute Scores, as they were when it was taken.
        ...(entry?.dna ? { dna: true, scores: entry.scores ?? {} } : {}) }));
  }
  if (file?.ownerChoice) {
    const uuid = (item?.system?.choices ?? []).find(entry => entry?.key === "owner")?.value ?? "";
    const actor = find(uuid);
    return uuid ? [{ uuid, name: actor?.name ?? uuid, temporary: false, actor }] : [];
  }
  return [];
}

/**
 * A Combat Condition's stacks gained that an Awakening is made of (`stacksFromCondition:`): its Item made where the character has none,
 * so its Traits and bonuses come with it (the Absorb and Unify Maneuvers').
 */
export async function ensureConditionAwakening(actor, conditionKey) {
  const file = transformationFiles().find(each => each.stacksFromCondition === conditionKey);
  if (!actor || !file || transformationItems(actor).some(item => item.system?.transformationId === file.id)) return null;
  return addTransformation(actor, file.id);
}

/** One of an Awakening's Characters let go (Release): off its list, a stack of its Condition with it. */
export async function releaseOwner(actor, itemId, uuid, place = -1) {
  const item = actor?.items.get(itemId);
  const file = fileOf(item);
  if (!item || !file?.ownersFromFlag) return;
  const list = Array.from(actor.getFlag("dbu-ttrpg", file.ownersFromFlag) ?? []);
  // The one on the chip pressed: a Character Absorbed and a DNA Copy of them are two of one uuid.
  const at = (list[place]?.uuid === uuid) ? place : list.findIndex(entry => entry?.uuid === uuid);
  if (at < 0) return;
  list.splice(at, 1);
  await actor.setFlag("dbu-ttrpg", file.ownersFromFlag, list);
  if (file.stacksFromCondition) {
    const { setCondition } = await import("./conditions.mjs");
    await setCondition(actor, file.stacksFromCondition, Math.max(0, (Number(actor.system.conditions?.[file.stacksFromCondition]) || 0) - 1));
  }
}

/** Its bonuses as a script of their own, so that each is named in the hovers by the Transformation it comes from. */
export function bonusScript(item, file = fileOf(item)) {
  const lines = Object.entries(bonusesOf(item, file)).map(([attribute, bonus]) => `${attribute}.mod += ${bonusWritten(bonus)};`);
  return lines.length ? `[passive]\n${lines.join("\n")}` : "";
}

// --- In use ------------------------------------------------------------------------------------------------------------------

/** A character's Transformation Items, in the order they were added. */
export function transformationItems(actor) {
  return Array.from(actor?.items ?? []).filter(item => item.type === TRANSFORMATION_TYPE)
    .sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0));
}

/** Whether one is in use: an Awakening always ("Awakenings: permanent"), any other when it is Active. */
export function inUse(item) {
  const file = fileOf(item);
  if (!file) return false;
  if (fusionLeftOut(item)) return false;
  if (kindOf(file) === "awakening") return stacksOf(item, file) > 0;
  return Boolean(item.system?.active);
}

/**
 * The Form an Evolved Stage in use is on: the Form you are in (the user's, 2026-11-19) - a Null Stage too, which is not a Form for
 * Stacking but takes Evolved Stages as one. Null where you are in no Form.
 */
export function originalFormOf(items) {
  return Array.from(items ?? []).find(each => (each.type === TRANSFORMATION_TYPE) && each.system?.active && (kindOf(fileOf(each)) === "form")) ?? null;
}

/**
 * What else changes as one Transformation is put in use or by, ticked by hand (the user's) - the changes to the others; null where it
 * may not be done:
 * - an Evolved Stage is ticked and unticked as an Enhancement is, on whatever Form you are in - none, and it may not be entered.
 *   Another Evolved Stage put by, but where either is Pinnacle - one alone kept beside it (stagesKeptWith; `beside`, those entered with it);
 * - a Form puts any other Form by - an Evolved Stage in use stays, on the Form now in use;
 * - an Enhancement puts any other Enhancement by - but a Transcended one, which counts as a Form (the owner's, 2026-12-11: "only with a
 *   Form, or a Transcended Enhancement"): it puts the Form by and any other Transcended one, and keeps an Enhancement; a Form puts a
 *   Transcended one by ("Transcended takes the Form's place", the user's, 2026-11-12). `transcended`: as it is entered, not as it was;
 * - the last Form put by takes the Evolved Stages with it.
 */
export function inUseChanges(items, item, on, { transcended, beside = [] } = {}) {
  const kind = kindOf(fileOf(item));
  const all = Array.from(items ?? []).filter(each => (each.type === TRANSFORMATION_TYPE) && (each.id !== item.id));
  const kindOfEach = each => kindOf(fileOf(each));
  const putBy = list => list.map(each => ({ _id: each.id, "system.active": false }));
  if (on && (kind === "evolved")) {
    if (!originalFormOf(all)) return null;
    const stages = all.filter(each => each.system?.active && (kindOfEach(each) === "evolved"));
    const kept = stagesKeptWith(item, stages, beside);
    return putBy(stages.filter(each => !kept.includes(each)));
  }
  const transcendedOf = each => (kindOfEach(each) === "enhancement") && Boolean(each.system?.transcended);
  const asForm = each => (kindOfEach(each) === "form") || transcendedOf(each);
  const enteredTranscended = (kind === "enhancement") && Boolean(transcended ?? item.system?.transcended);
  if (on && ((kind === "form") || enteredTranscended)) {
    const formsLeft = all.filter(each => each.system?.active && asForm(each));
    // The Form left with no other taking its place: its Evolved Stages with it.
    const stagesLeft = enteredTranscended && formsLeft.some(each => kindOfEach(each) === "form")
      ? all.filter(each => each.system?.active && (kindOfEach(each) === "evolved")) : [];
    // One Unique to another Form ("only on the Form listed in brackets, and its Variants") cannot go on the one entered: left with the Form
    // it was on (the owner's, 2026-12-19 - from True Ultra Instinct into Ultra Instinct “Complete”, True Ultra Instinct is left).
    const misfits = (kind === "form") ? all.filter(each => each.system?.active && (kindOfEach(each) === "evolved") && !stagesLeft.includes(each)
      && !uniqueFits(fileOf(each), fileOf(item))) : [];
    // The Form in use entered again, its Evolved Stages in use: "if you want to enter a lower Stage ... use the Transformation Maneuver as
    // usual" - an Evolved Stage is a Stage above its Form (the owner's, 2026-12-19: from True Ultra Instinct back to Ultra Instinct “Sign”).
    // Those Stages left. (Its Higher Scales changed is offered only with no Stage on it.)
    const lowered = ((kind === "form") && item.system?.active) ? all.filter(each => each.system?.active && (kindOfEach(each) === "evolved")
      && !stagesLeft.includes(each) && !misfits.includes(each)) : [];
    return putBy([...formsLeft, ...stagesLeft, ...misfits, ...lowered]);
  }
  if (on && (kind === "enhancement")) {
    const others = all.filter(each => each.system?.active && (kindOfEach(each) === "enhancement") && !transcendedOf(each));
    // More Enhancements beside it while one in use says so (`extraEnhancements: N except <Aspect>` - My Ultra Instinct (2): "an additional
    // Enhancement (except if that Enhancement has the Beyond Aspect) in conjunction to this Transformation in addition to Autonomous Ultra
    // Instinct"): the one Enhancement used anyway - one a Form in use is Linked to first (Autonomous Ultra Instinct, itself Beyond), else the
    // one entered - and N more beside it, none with an Aspect excepted.
    const { count, except } = extraEnhancementsOf(all.filter(each => each.system?.active));
    if (!count) return putBy(others);
    const excepted = each => aspectsOf(each, items).some(aspect => except.includes(aspect.id));
    const links = all.filter(each => each.system?.active).flatMap(each => aspectsOf(each, items).filter(aspect => aspect.id === "linked"))
      .flatMap(aspect => aspect.params).map(aspectId);
    const linked = each => links.some(link => (each.system?.transformationId === link) || (aspectId(each.name) === link));
    const base = linked(item) ? item : (others.find(linked) ?? item);
    if ((base !== item) && excepted(item)) return putBy(others);
    const kept = new Set((base !== item) ? [base] : []);
    let room = count - ((base !== item) ? 1 : 0);
    for (const each of others) {
      if ((room <= 0) || kept.has(each) || excepted(each)) continue;
      kept.add(each);
      room -= 1;
    }
    return putBy(others.filter(each => !kept.has(each)));
  }
  if (!on && (kind === "form") && !originalFormOf(all)) {
    return putBy(all.filter(each => each.system?.active && (kindOfEach(each) === "evolved")));
  }
  return [];
}

/**
 * Whether one entered is a higher Stage of the Line of one left - no Exhausting for it (the owner's, 2026-12-19: "everyone plays it so",
 * though Exhausting's exception names only a higher Tier of Power Requirement).
 */
export function higherStageOf(into, left, items = []) {
  const line = into ? lineOf(fileOf(into), items) : "";
  return Boolean(line) && (line === lineOf(fileOf(left), items)) && (stageOf(fileOf(into), items) > stageOf(fileOf(left), items));
}

/**
 * Whether a Transformation is had - itself, or a Variant of it ("their name counts as that Transformation's name for any effects and
 * prerequisites"): what an Option's `needsTransformation` asks (Blue Saiyan (4)).
 */
export function transformationHeld(items, id) {
  const wanted = String(id ?? "").trim();
  if (!wanted) return true;
  return Array.from(items ?? []).some(each => (each.type === TRANSFORMATION_TYPE)
    && ((each.system?.transformationId === wanted) || (String(fileOf(each)?.variantOf ?? "") === wanted)));
}

/** The Form a Unique Evolved Stage goes on alone (`evolvedType: Unique (<Form>)`) - "" for a Generic one. */
function uniqueFormOf(file) {
  const unique = /unique\s*\(([^)]+)\)/i.exec(String(file?.evolvedType ?? ""));
  return unique ? unique[1].trim() : "";
}

/** Whether an Evolved Stage may go on a Form: a Generic one, any; a Unique one, the Form in its brackets and its Variants. */
export function uniqueFits(stageFile, formFile) {
  const wanted = uniqueFormOf(stageFile);
  if (!wanted) return true;
  return [formFile?.id, formFile?.name, formFile?.variantOf].map(each => aspectId(String(each ?? ""))).includes(aspectId(wanted));
}

/**
 * Of the Enhancements in use, those that stay as a Form enters its Linked one: as many more as what is entered allows beside it (`extraEnhancements` - My
 * Ultra Instinct (2), True Ultra Instinct entered together with its Form). "Upon entering this Form, you also enter the listed Enhancement" comes first; "if you were
 * already using an Enhancement, you leave that Enhancement to enter the listed" is for one who may not have both (the owner's, 2027-01-01).
 */
export function besideLinked(enhancements, entering, items) {
  const { count, except } = extraEnhancementsOf(entering);
  return Array.from(enhancements ?? []).filter(each => !aspectsOf(each, items).some(aspect => except.includes(aspect.id))).slice(0, count);
}

/**
 * The Enhancements left with those leaving as another is entered, where one of them says so (`leavesEnhancements:` - My Ultra Instinct
 * (5)): every one in use but the one entered and those it is Linked to - "before you ... properly enter this Transformation, leave the Form
 * you were in", then its Linked Enhancement entered again (the owner's, 2026-12-19). [] where none of those leaving says so.
 */
export function enhancementsLeftWith(items, leavingIds, into = null) {
  const list = Array.from(items ?? []);
  const leaving = Array.from(leavingIds ?? []);
  if (!leaving.some(id => fileOf(list.find(each => each.id === id))?.leavesEnhancements)) return [];
  const links = into ? aspectsOf(into, list).filter(aspect => aspect.id === "linked").flatMap(aspect => aspect.params).map(aspectId) : [];
  return list.filter(each => (each.type === TRANSFORMATION_TYPE) && inUse(each) && (kindOf(fileOf(each)) === "enhancement")
    && (each.id !== into?.id) && !leaving.includes(each.id)
    && !links.some(link => (each.system?.transformationId === link) || (aspectId(each.name) === link))).map(each => each.id);
}

/** The Enhancements more than one that those in use allow beside another (`extraEnhancements: N except <Aspect>, <Aspect>`), and those excepted. */
export function extraEnhancementsOf(list) {
  let count = 0;
  const except = [];
  for (const each of Array.from(list ?? [])) {
    const [, number, rest] = /^(\d+)\s*(?:except\s+(.+))?$/i.exec(String(fileOf(each)?.extraEnhancements ?? "").trim()) ?? [];
    count += Number(number) || 0;
    if (rest) except.push(...rest.split(",").map(aspectId).filter(Boolean));
  }
  return { count, except };
}

/**
 * Pinnacle: "this Evolved Stage may be applied on top of another Evolved Stage of the same Original Form ... it cannot be applied on top
 * of another Evolved Stage with the Pinnacle Aspect"; at level 2 "you may choose whether to apply it" - so two with it go together where
 * one of them is at level 2, its own left aside (my reading). Whether two Evolved Stages may be used together.
 */
export function evolvedTogether(a, b) {
  // "applied as the stage above an Evolved Stage with the Pinnacle Aspect, ignoring the limits applied by the Stacking Evolved Stages rules"
  // (`overPinnacle:` - Supreme Pinnacle).
  if ([[a, b], [b, a]].some(([one, other]) => fileOf(one)?.overPinnacle && pinnacleOf(other))) return true;
  const [pa, pb] = [pinnacleOf(a), pinnacleOf(b)];
  return Boolean(pa || pb) && !(pa && pb && (pa < 2) && (pb < 2));
}

/** An Evolved Stage's level of the Pinnacle Aspect, 0 without it. */
function pinnacleOf(each) {
  const found = parseAspects(fileOf(each)?.aspects).find(aspect => aspect.id === "pinnacle");
  return found ? (Number(found.level) || 1) : 0;
}

/**
 * Of the Evolved Stages in use, the one that stays as `entered` is entered: one on top of one other and no more (the owner's, 2026-12-22 -
 * Super Saiyan Blue Evolved, Perfected Constraint and Full Power are not all used at once), whatever goes with each of them. Of several that
 * go with it, one entered along with it (`beside`, their ids) first, then the one of the lowest level of Pinnacle - the one beneath (my reading).
 */
export function stagesKeptWith(entered, stages, beside = []) {
  // Over one with Pinnacle, whatever that one is on top of stays too (`overPinnacle:`).
  if (fileOf(entered)?.overPinnacle && Array.from(stages ?? []).some(each => pinnacleOf(each))) return Array.from(stages);
  return Array.from(stages ?? []).filter(each => evolvedTogether(entered, each))
    .sort((a, b) => (Number(beside.includes(b.id)) - Number(beside.includes(a.id))) || (pinnacleOf(a) - pinnacleOf(b))).slice(0, 1);
}

/** Those in use. */
export function transformationsInUse(actor) {
  return transformationItems(actor).filter(inUse);
}

/**
 * Whether a Transformation's Traits apply now: it is in use; or it is a lower Stage of the Line of a Form in use ("each Stage
 * inherits the Traits of the Stages before it"); or it is the Original Form of an Evolved Stage in use.
 */
function traitsInUse(owner, items) {
  if (inUse(owner)) return true;
  const file = fileOf(owner);
  const line = lineOf(file, items);
  const list = Array.from(items ?? []).filter(each => each.type === TRANSFORMATION_TYPE);
  const stage = stageOf(file, items);
  const higher = line ? list.filter(each => inUse(each) && (lineOf(fileOf(each), items) === line) && (stageOf(fileOf(each), items) > stage)) : [];
  if (!higher.length) return false;
  // Multiple per Stage: "in a higher Stage you choose which of them you inherit from" - only the one chosen (inheritedOf).
  return (inheritedOf(list, line, stage, higher, items)?.id === owner.id) ? "inherited" : false;
}

/**
 * The S a Transformation's Traits read (the user's, 2026-11-29): a Form's, the highest Stage of its Line in use, 1 higher with an Evolved
 * Stage in use on it - however many: a Pinnacle one "is still only treated as 1 Stage higher than the original Transformation for
 * calculating S" (Evolved Stages); an Evolved Stage's, its Original Form's so counted. Another's, its own.
 */
function stageLetter(owner, items, own) {
  const kind = kindOf(fileOf(owner));
  const evolved = Array.from(items ?? []).some(each => (each.type === TRANSFORMATION_TYPE) && inUse(each)
    && (kindOf(fileOf(each)) === "evolved")) ? 1 : 0;
  if (kind === "evolved") {
    const original = originalFormOf(items);
    return original ? Math.max(stageOf(fileOf(original), items), stageInUseAbove(original, items)) + evolved : own;
  }
  if (kind !== "form") return own;
  const above = stageInUseAbove(owner, items);
  return (inUse(owner) || (above > 0)) ? Math.max(own, above) + evolved : own;
}

/** The highest Stage in use of a Transformation's own Line - a higher one inheriting its Traits - or 0. */
function stageInUseAbove(owner, items) {
  const line = owner ? lineOf(fileOf(owner), items) : "";
  if (!line) return 0;
  return Math.max(0, ...Array.from(items ?? []).filter(each => (each.type === TRANSFORMATION_TYPE) && inUse(each)
    && (lineOf(fileOf(each), items) === line)).map(each => stageOf(fileOf(each), items)));
}

/**
 * Multiple per Stage: of the Transformations had at one Stage of a Line (Super Saiyan 1, Superior Super Saiyan), the one a higher Stage in use
 * inherits from - its row's choice (`inherit<Stage>`), asked as it is entered (askInheritance); the first had, where none was chosen.
 */
function inheritedOf(list, line, stage, higher, items) {
  const same = list.filter(each => (lineOf(fileOf(each), items) === line) && (stageOf(fileOf(each), items) === stage)
    && (kindOf(fileOf(each)) === "form"));
  if (same.length < 2) return same[0] ?? null;
  const chosen = higher.map(each => rowChoice(each, `inherit${stage}`)).find(Boolean);
  return same.find(each => each.id === chosen) ?? same[0];
}

/** Entering a higher Stage with several had at a lower one: which it inherits from, asked - the last choice first - and kept on its row. */
async function askInheritance(actor, item) {
  const items = Array.from(actor?.items ?? []);
  const file = fileOf(item);
  const line = lineOf(file, items);
  const top = stageOf(file, items);
  if (!line || (kindOf(file) !== "form")) return;
  const list = items.filter(each => each.type === TRANSFORMATION_TYPE);
  for (let stage = 1; stage < top; stage++) {
    const same = list.filter(each => (lineOf(fileOf(each), items) === line) && (stageOf(fileOf(each), items) === stage) && (kindOf(fileOf(each)) === "form"));
    if (same.length < 2) continue;
    const last = rowChoice(item, `inherit${stage}`);
    const ordered = [...same].sort((a, b) => (a.id === last) ? -1 : (b.id === last) ? 1 : 0);
    const { askPlayerChoice } = await import("./chat.mjs");
    const picked = await askPlayerChoice(actor, `${item.name}: Stage ${stage} - which one's Traits it inherits`,
      ordered.map(each => ({ value: each.id, label: each.name })));
    if (picked) await setRowChoice(actor.items.get(item.id), `inherit${stage}`, picked);
  }
}

/**
 * A Transformation Trait set aside, and why - or "" where it applies (aside.mjs asks this). "Outside of the Transformation you
 * don't have its Traits" (the user's), save the Legendary Trait while the Form is Legendary, and an Awakening's, which are always
 * had; the Stacks and the Mastery its number in brackets asks for; a Stage's Mastery Traits once the higher Stage is Mastered too.
 *
 * One with [Permanent] or [Constant] effects is not set aside outside it: its other effects are left out instead
 * (effectsOutside).
 *
 * The same Trait had through two Transformations - Song of Hope through Super Saiyan God and its Variant, True Super Saiyan God, both
 * Legendary - counts once (Double Dip: "the same Trait counts once per character"): the first of them that applies, the others "double".
 */
export function transformationTraitAside(item, items = item?.parent?.items) {
  const own = traitAsideAlone(item, items);
  if (own) return own;
  const list = Array.from(items ?? []);
  const sourceId = item?.flags?.["dbu-ttrpg"]?.sourceId ?? "";
  if (!sourceId) return "";
  const at = list.indexOf(item);
  const twin = list.some((other, index) => (other !== item) && (other.type === "racial") && other.system?.transformation
    && (other.system.transformation !== item.system?.transformation) && ((other.flags?.["dbu-ttrpg"]?.sourceId ?? "") === sourceId)
    && ((at < 0) || (index < at)) && !traitAsideAlone(other, list));
  return twin ? "double" : "";
}

/** transformationTraitAside, a Trait held once. */
function traitAsideAlone(item, items = item?.parent?.items) {
  const list = Array.from(items ?? []);
  const owner = list.find(each => each.id === item?.system?.transformation);
  if (!owner) return "transformation";
  if (RETIRED_TRAITS.includes(item.flags?.["dbu-ttrpg"]?.sourceId)) return "retired";
  const ownerFile = fileOf(owner);
  if (!ownerFile) return "transformation";
  const trait = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  // Carried from a lower Stage (`carriesStage`) while a Form of that Stage is held: that Form's are inherited instead.
  if (carriedTrait(ownerFile, trait)) {
    const line = lineOf(ownerFile, list);
    const stage = stageOf(transformationFile(String(ownerFile.carriesStage).trim()), list);
    if (list.some(each => (each.type === TRANSFORMATION_TYPE) && (each.id !== owner.id) && (kindOf(fileOf(each)) === "form")
      && (lineOf(fileOf(each), list) === line) && (stageOf(fileOf(each), list) === stage))) return "carried";
  }
  const kind = kindOf(ownerFile);
  if (trait?.stacks && (stacksOf(owner, ownerFile) < Number(trait.stacks))) return "stacks";
  if (trait?.mastery && ((Number(owner.system?.mastery) || 0) < Number(trait.mastery))) return "mastery";
  // Its own Transcendent Trait: not had till the Mastery it adds is reached, its last (masteryMax:
  // the second, past any Difficult) - Transcended or not (the owner's, 2026-12-21). One another Transformation gives (`transcendentFor:` -
  // Immensely Wrathful's) is had while that one is Transcended, no Mastery asked (the owner's): below.
  if ((trait?.slot === "transcendent") && !trait.transcendentFor && ((Number(owner.system?.mastery) || 0) < masteryMax(ownerFile, list))) return "mastery";
  // A Super Awakening's Grand Awakening: "inactive until it is activated" (grandOn) - its Grand Trigger effect, by number, kept meanwhile.
  if ((trait?.slot === "grand") && !grandOn(owner)) return numbersOf(trait.grandTrigger).length ? "" : "grand";
  // The Transcendent Trait of another Transformation, given by this one (`transcendentFor:`): only while that one is in use, Transcended.
  if (trait?.transcendentFor && !transcendedNow(list, trait.transcendentFor)) return effectsOutside(trait, item, list).length ? "" : "transcended";
  if (kind === "awakening") return "";
  // "A Legendary Trait applies only while the Form is Legendary" (the user's, 2026-11-16) - Pure Form's once Pure Chaos makes it one.
  if (trait?.slot === "legendary") return (formTypeFor(owner, list) === "legendary") ? "" : "legendary";
  const using = traitsInUse(owner, list);
  // A lower Stage's Mastery Trait, inherited: "If a Form has higher Stages, those higher Stages will not be able to benefit from the effects
  // of that Transformation's Mastery Trait until they are also Mastered" (Transformation Rules, Mastery and Stages) - once the higher Stage
  // in use is Mastered too (Peaked counts as Mastered), it applies.
  if ((using === "inherited") && trait?.mastery && !higherStageInUseMastered(owner, list)) return "mastery";
  // Inherited, but a higher Stage in use has one in its place ("Blue Flame of Power (Red Flame of Life)" - `replaces:`).
  if ((using === "inherited") && replacedByHigherStage(owner, trait, list)) return effectsOutside(trait, item, list).length ? "" : "replaced";
  // Prelude: "you do not benefit from the last Transformation Trait of this Transformation while in this Transformation (any Permanent
  // effects are still in effect)".
  if (using && preludeDrops(owner, ownerFile, trait)) return effectsOutside(trait, item, list).length ? "" : "prelude";
  if (using && ((trait?.slot !== "transcendent") || owner.system?.transcended)) return "";
  return effectsOutside(trait, item, list).length ? "" : "outside";
}

/** Whether a higher Stage of its Line in use - the one inheriting its Traits - is Mastered (Mastery and Stages). */
function higherStageInUseMastered(owner, items) {
  const list = Array.from(items ?? []);
  const line = lineOf(fileOf(owner), list);
  if (!line) return false;
  const stage = stageOf(fileOf(owner), list);
  return list.some(each => (each.type === TRANSFORMATION_TYPE) && inUse(each) && (lineOf(fileOf(each), list) === line)
    && (stageOf(fileOf(each), list) > stage) && isMastered(each));
}

/**
 * Whether a Trait a lower Stage passes up its Line is taken the place of by a higher Stage in use - one of its Traits `replaces:` it by name
 * ("Blue Flame of Power (Red Flame of Life)", Super Saiyan Blue's over Super Saiyan God's).
 */
function replacedByHigherStage(owner, trait, items) {
  if (!trait?.name) return false;
  const list = Array.from(items ?? []);
  const line = lineOf(fileOf(owner), list);
  if (!line) return false;
  const stage = stageOf(fileOf(owner), list);
  const name = String(trait.name).toLowerCase();
  return list.some(each => (each.type === TRANSFORMATION_TYPE) && inUse(each) && (lineOf(fileOf(each), list) === line)
    && (stageOf(fileOf(each), list) > stage) && replacedNamesOf(fileOf(each)).has(name));
}

/**
 * Whether a Transformation named in a header - its id or its name - is in use, Transcended. A Trait one Transformation gives as another's
 * Transcendent Trait (`transcendentFor: <transformation>` - an Awakening's "<Transformation> Transcendent Trait") applies only then.
 */
export function transcendedNow(items, target) {
  const list = Array.from(items ?? []);
  return list.some(each => (each.type === TRANSFORMATION_TYPE) && each.system?.transcended && inUse(each)
    && namesTransformation(target, fileOf(each), list));
}

/** Whether a Trait had - not one of its own - is a Transcendent Trait for this Transformation (`transcendentFor:`). */
function transcendentGiven(file, items) {
  const list = Array.from(items ?? []);
  return list.some(each => (each.type === "racial")
    && namesTransformation(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.transcendentFor ?? "", file, items));
}

/**
 * Prelude's: the Trait it leaves out - "the last Transformation Trait of this Transformation" in its own list (the user's): not a Mastery,
 * Legendary, Burst Limit or Transcendent Trait, nor one of a group chosen, nor a lower Stage's - while it is entered with Prelude.
 */
export function preludeDrops(owner, file, trait) {
  if (!owner?.system?.prelude || !trait || !file) return false;
  const own = traitFilesOf(file).filter(each => (!each.slot || (each.slot === "trait")) && !each.group);
  return own.length > 0 && (own[own.length - 1].id === trait.id);
}

/**
 * The effects of a Transformation Trait that hold outside its Transformation: its [Permanent] and its [Constant] ones, by number - and those
 * another Trait had, not set aside, keeps for it (`keepsEffect: <trait id> N` - Back to Basics (2)'s "You gain access to the Option effect you
 * chose for the 3rd effect of S-Cells"). A [Permanent] Option keeps the choice, not its effects (the user's, 2026-11-21).
 */
export function effectsOutside(trait, item = null, items = item?.parent?.items) {
  const own = [...numbersOf(trait?.permanent), ...numbersOf(trait?.constant)];
  if (!trait || !items) return own;
  const kept = [];
  for (const each of Array.from(items)) {
    if ((each.type !== "racial") || (item && (each.id === item.id))) continue;
    // Its own file's, and an Option chosen on it's (Blue Saiyan (4)'s Blue Classic: "You gain access to the Option effect you chose for the
    // 3rd effect of S-Cells").
    const givers = [getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? ""),
      ...(each.system?.chosen ?? []).filter(entry => entry?.key === "option").map(entry => getTrait(entry.value))];
    for (const giver of givers) {
      if (!giver?.keepsEffect || (giver.id === trait.id)) continue;
      const [id, ...numbers] = String(giver.keepsEffect).trim().split(/\s+/);
      if (id !== trait.id) continue;
      if (each.system?.transformation && transformationTraitAside(each, items)) continue;
      kept.push(...numbers.map(Number).filter(Boolean));
    }
  }
  return [...own, ...kept];
}

/**
 * The Transformations through which that effect of a Trait is kept for the character (`keepsEffect` - effectsOutside), by the Item that keeps it:
 * entering one of them is entering it for what answers that (registry.mjs answersEntering) - Golden Whiskers' "1st ... effect of I'm Shining!!".
 */
export function keptThrough(actor, itemId, number) {
  const items = Array.from(actor?.items ?? []);
  const id = items.find(each => each.id === itemId)?.flags?.["dbu-ttrpg"]?.sourceId ?? "";
  if (!id || !number) return [];
  return items.filter(each => (each.type === "racial") && each.system?.transformation && (each.id !== itemId)
    && [each.flags?.["dbu-ttrpg"]?.sourceId ?? "", ...(each.system?.chosen ?? []).filter(entry => entry?.key === "option").map(entry => entry.value)]
      .some(giver => (([kept, ...numbers]) => (kept === id) && numbers.map(Number).includes(Number(number)))(String(getTrait(giver)?.keepsEffect ?? "").trim().split(/\s+/)))
    && !transformationTraitAside(each, items)).map(each => traitThrough(actor, each.system.transformation)).filter(Boolean);
}

/**
 * A Transformation Trait's program, with only what applies now: all of it in use; outside, only its [Permanent] and [Constant]
 * effects (each block written `effect N`).
 */
export function transformationTraitProgram(item, program, items = item?.parent?.items) {
  if (!item?.system?.transformation) return program;
  const owner = Array.from(items ?? []).find(each => each.id === item.system.transformation);
  const trait = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  if ((trait?.slot === "grand") && owner && !grandOn(owner)) {
    const trigger = new Set(numbersOf(trait.grandTrigger));
    return { ...program, blocks: (program.blocks ?? []).filter(block => trigger.has(Number(block.modifiers?.effect) || 0)) };
  }
  if (trait?.transcendentFor && !transcendedNow(items, trait.transcendentFor)) {
    const kept = new Set(effectsOutside(trait, item, items));
    return { ...program, blocks: (program.blocks ?? []).filter(block => kept.has(Number(block.modifiers?.effect) || 0)) };
  }
  if (owner && (kindOf(fileOf(owner)) === "awakening")) return program;
  if (trait?.slot === "legendary") return (formTypeFor(owner, items) === "legendary") ? program : { ...program, blocks: [] };
  const using = owner ? traitsInUse(owner, items) : false;
  if (using && !preludeDrops(owner, fileOf(owner), trait) && ((trait?.slot !== "transcendent") || owner.system?.transcended)
    && !((using === "inherited") && replacedByHigherStage(owner, trait, items))) return program;
  const kept = new Set(effectsOutside(trait, item, items));
  return { ...program, blocks: (program.blocks ?? []).filter(block => kept.has(Number(block.modifiers?.effect) || 0)) };
}

/**
 * How much higher Z is for the effects of an Awakening's Traits - Cycle of Pain and Power (3): "Increase Z for all the effects of the Traits
 * for the Zenkai Awakening by 1 for each Health Threshold you are below" (its Trait's `raisesZ: zenkai`) - as their effects find them.
 */
function lettersRaised(owner, items) {
  const id = fileOf(owner)?.id;
  if (!id) return 0;
  const raising = Array.from(items ?? []).some(each => (each.type === "racial")
    && [].concat(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.raisesZ ?? []).includes(id) && !transformationTraitAside(each, items));
  // Or by a number, whatever Threshold: "Increase Z by 1 for the effects of Unlocked Potential" (`raisesZBy: unlocked-potential 1` - Potential
  // of the Form (1)).
  const more = Array.from(items ?? []).filter(each => each.type === "racial")
    .map(each => [each, String(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.raisesZBy ?? "").trim().split(/\s+/)])
    .filter(([each, [named]]) => (named === id) && !transformationTraitAside(each, items)).reduce((sum, [, [, n]]) => sum + (Number(n) || 1), 0);
  return (raising ? effectDepth(owner.parent?.system) : 0) + more;
}

/**
 * A Transformation Trait Item's script: its file's, read every time (the plan - a file put right reaches every character that has
 * it), with what was chosen for it as it was gained written in ($choice, $choice2, $choice3; each Option chosen, as its own
 * `#@ option` part) and its Transformation's G, Z, S and M ($G, $Z, $S, $M). An Item whose file is gone keeps its own.
 */
export function transformationTraitScript(item, items = item?.parent?.items) {
  const trait = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  if (!trait) return String(item?.system?.script ?? "");
  const chosen = Array.from(item.system?.chosen ?? []);
  const pick = key => chosen.find(entry => entry?.key === key)?.value;
  const written = (source, script) => {
    let text = String(script ?? "");
    for (const [token, key] of [["$choice4", `${source.id}#4`], ["$choice3", `${source.id}#3`], ["$choice2", `${source.id}#2`], ["$choice", source.id]]) {
      const value = pick(key);
      if (value !== undefined) text = text.replaceAll(token, value);
      // Not chosen yet (the user's, 2026-12-03 - nothing asked as it is gained): each block naming it left out whole - a `requires` of it
      // never dropped alone - the rest working.
      else text = text.split(/\n(?=\s*\[)/).filter(block => !block.includes(token)).join("\n");
    }
    return text.trim();
  };
  const parts = [written(trait, trait.script)];
  for (const entry of chosen.filter(each => each?.key === "option")) {
    const option = getTrait(entry.value);
    if (option) parts.push(`#@ option ${option.id} | ${option.name}\n${written(option, option.script)}\n#@ end`);
  }
  const owner = Array.from(items ?? []).find(each => each.id === item.system?.transformation);
  const letters = lettersOf(owner, fileOf(owner));
  // S, inherited by a higher Stage of its Line in use, is that Stage's - Stand Against Evil's S(T) in Super Saiyan 2 is 2(T) - and each
  // Evolved Stage in use raises it by 1 (the user's, 2026-11-29): "S" is the Transformation Stage you are in, not the one the Trait was
  // first written for. One Evolved Stage or a Pinnacle atop another, 1 all the same.
  letters.S = stageLetter(owner, items, letters.S);
  letters.Z += lettersRaised(owner, items);
  // "For each level of the Rampaging Aspect this Transformation possesses" - $aspect.<id>, its level on its Transformation (0 without it).
  const levels = owner ? aspectsOf(owner, items) : [];
  // The choice made for the Original Form it is on (originalChoicesOf) - none, the blocks naming it left out.
  const perOriginal = text => {
    if (!text.includes("$originalChoice")) return text;
    const on = originalFormOf(Array.from(items ?? []).filter(each => each.id !== owner?.id));
    const value = on ? rowChoice(owner, `original-${on.system?.transformationId}`) : "";
    return value ? text.replaceAll("$originalChoice", value) : text.split(/\n(?=\s*\[)/).filter(block => !block.includes("$originalChoice")).join("\n");
  };
  // "The Attribute Modifier Bonus of this Transformation" (Storm of Love (6)) - `$amb`, the highest it gives, its Higher Scales' with it.
  const amb = () => Math.max(0, ...Object.values(owner ? bonusesOf(owner) : {}).map(bonus => Number(bonus.coefficient) || 0));
  return rowWritten(owner, fileOf(owner), perOriginal(parts.filter(Boolean).join("\n\n")))
    .replace(/\$amb\b/g, () => String(amb()))
    .replace(/\$aspect\.([a-z0-9-]+)/g, (all, id) => String((found => found ? (found.level ?? 1) : 0)(levels.find(aspect => aspect.id === id))))
    .replace(/\$([GZSM])\b/g, (all, letter) => String(letters[letter] ?? 0))
    // An Adversary's PCC - an Adversary Transformation's "PCC(bT)" and "PCC/Encounter" (adversary.mjs adversaryGains); 0 for anyone else.
    .replace(/\$PCC\b/g, String(Number(owner?.parent?.system?.adversaryGains?.pcc) || 0))
    // Its Higher Scales - True God of Wisdom (2)'s "the Transformation's Attribute Modifier Bonus (MA)": those it counts (scalesOf), the most
    // it may have beneath an Evolved Stage.
    .replace(/\$scales/g, String(scalesOf(owner, owner?.parent?.items)))
    // The highest Tier of Power Requirement of the others in use beside it - Angelic Technique's "of any Transformation used in
    // conjunction with this Transformation"; 0 alone.
    .replace(/\$besideTier\b/g, String(Math.max(0, ...transformationItems({ items }).filter(inUse)
      .filter(each => (each.id !== owner?.id) && (kindOf(fileOf(each)) !== "awakening")).map(each => tierRequirementOf(each, fileOf(each), items)))))
    // Its own Tier of Power Requirement - Over Full Power's "1/2 (rounded up) of the Tier of Power Requirement of this Transformation".
    .replace(/\$tierReq\b/g, () => String(owner ? tierRequirementOf(owner, fileOf(owner), items) : 0))
    // The Transformation the Trait is of - Dark Saiya Power's "this Transformation".
    .replace(/\$self\b/g, String(owner?.system?.transformationId ?? ""));
}

useTransformationGate((item, items) => transformationTraitAside(item, items));

// --- A Super Awakening's Grand Awakening (Transformation Rules: "Grand Awakening", "Grand Trigger", "Full Awakening Maneuver") -----------

/** This Combat Encounter, as a key; "" outside one - a Grand Trigger and a Grand Awakening are an Encounter's. */
function encounterKey() {
  return globalThis.game?.combat?.started ? String(globalThis.game.combat.id ?? "") : "";
}

/** Its Grand Trigger met this Combat Encounter: the Full Awakening Maneuver open. */
export function grandMet(item) {
  const key = encounterKey();
  return Boolean(key) && (item?.flags?.["dbu-ttrpg"]?.grandMet === key);
}

/** Its Grand Awakening active: "until the end of the Combat Encounter" it was activated in. */
export function grandOn(item) {
  const key = encounterKey();
  return Boolean(key) && (item?.flags?.["dbu-ttrpg"]?.grandOn === key);
}

/** A Super Awakening of theirs whose Grand Trigger is met this Encounter - "you can only have 1 Super Awakening". */
function grandReady(actor) {
  return transformationItems(actor).find(item => (kindOf(fileOf(item)) === "awakening") && grandMet(item)) ?? null;
}

// This Pain Will Make Me Stronger...! (2): a Trait had whose file says `alwaysCritical: true` - a Grand Awakening's while it is active.
useTransformationQuestion("alwaysCritical", actor => {
  const items = Array.from(actor?.items ?? []);
  return items.some(item => {
    const trait = (item.type === "racial") ? getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "") : null;
    return (trait?.alwaysCritical === true) && !transformationTraitAside(item, items)
      && ((trait.slot !== "grand") || grandOn(items.find(each => each.id === item.system?.transformation)));
  });
});

useTransformationQuestion("grandTriggerMet", actor => Boolean(grandReady(actor)));

/**
 * The Grand Trigger met (its Trait's `grandTrigger` effect's script, `grandTrigger()`): the Super Awakening the Trait is of marked for this
 * Combat Encounter - the Full Awakening Maneuver open - and said. Nothing outside a Combat Encounter.
 */
export async function grandTrigger(actor, use) {
  const key = encounterKey();
  const trait = actor?.items?.get?.(use?.sourceId ?? "");
  const owner = trait?.system?.transformation ? actor.items.get(trait.system.transformation) : null;
  if (!key || !owner || grandMet(owner)) return;
  await owner.update({ "flags.dbu-ttrpg.grandMet": key });
  globalThis.ui?.notifications?.info(`${actor.name}: ${owner.name}'s Grand Trigger is met - the Full Awakening Maneuver is open this Encounter.`);
}

/**
 * The Full Awakening Maneuver used: "activate the Grand Awakening until the end of the Combat Encounter and regain Life Points and Ki Points
 * equal to 1/4 (rounded up) of your Maximum Life Points and Maximum Ki Points"; then what answers it (the `full-awakening` Moment).
 */
export async function fullAwakening(actor) {
  if (!encounterKey()) return globalThis.ui?.notifications?.warn("The Full Awakening Maneuver is a Combat Encounter's: none is under way.");
  // Opened by hand - Debug's Maneuver Access, its Grand Trigger missed (the user's, 2026-11-27: a way around it mid-game) - their Super
  // Awakening all the same ("you can only possess a single Super Awakening"), its Grand Trigger marked met as it is.
  const forced = grandReady(actor) ? null : transformationItems(actor).find(item => (kindOf(fileOf(item)) === "awakening")
    && (String(fileOf(item)?.subtype ?? "").toLowerCase() === "super") && (stacksOf(item, fileOf(item)) > 0));
  const owner = grandReady(actor) ?? forced;
  if (!owner) return globalThis.ui?.notifications?.warn(`${actor?.name ?? "This character"} has no Super Awakening.`);
  await owner.update({ "flags.dbu-ttrpg.grandOn": encounterKey(), ...(forced ? { "flags.dbu-ttrpg.grandMet": encounterKey() } : {}) });
  const { life, ki } = actor.system;
  // "Double the amount of Life Points you regain through the Full Awakening Maneuver" - its Grand Awakening's own, active now.
  const times = (actor.system.effects?.slots?.["fullAwakening.doubleLife"] === true) ? 2 : 1;
  await actor.update({ "system.life.value": Math.min(life.ceiling ?? life.max, (Number(life.value) || 0) + (times * Math.ceil((Number(life.max) || 0) / 4))),
    "system.ki.value": Math.min(ki.ceiling ?? ki.max, (Number(ki.value) || 0) + Math.ceil((Number(ki.max) || 0) / 4)) });
  globalThis.ui?.notifications?.info(`${actor.name}: ${owner.name}'s Grand Awakening is active until the end of the Encounter${
    forced ? " (its Grand Trigger not met: opened by hand)" : ""}.`);
  const { fireMoment } = await import("./effects/moments-runtime.mjs");
  // What is the player's (set Triggered) asked in a window first, as any Moment's.
  await (await import("./chat.mjs")).offerTriggers(actor, "full-awakening", {});
  await fireMoment(actor, "full-awakening", {});
}

/**
 * How a Transformation Trait Item stands now, for the list of them: "in" (all of it applies), "permanent" (its Transformation not
 * in use: its [Permanent] effects alone), "constant" (not in use, with a [Constant] effect to use from outside it), "aside".
 */
export function traitStanding(item, items = item?.parent?.items) {
  if (transformationTraitAside(item, items)) return "aside";
  const list = Array.from(items ?? []);
  const owner = list.find(each => each.id === item?.system?.transformation);
  const trait = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  const file = fileOf(owner);
  if ((kindOf(file) === "awakening") || ((trait?.slot === "legendary") && (formTypeFor(owner, list) === "legendary"))) return "in";
  const using = traitsInUse(owner, list);
  if (using && !preludeDrops(owner, file, trait) && !((using === "inherited") && replacedByHigherStage(owner, trait, list))) return "in";
  return numbersOf(trait?.constant).length ? "constant" : "permanent";
}

// --- What the tab shows ------------------------------------------------------------------------------------------------------

/**
 * Its Racial Requirement - "Same as the 1st Stage of this Transformation Line" read off that Stage: the one had among `items` (an Earthling's
 * Descended Super Saiyan under Super Saiyan 2), or else the one that is no Variant.
 */
export function racialRequirementOf(file, items = []) {
  const own = String(file?.racial ?? "").trim();
  if (!/^same as/i.test(own) || !file?.line) return own;
  const firsts = files => files.filter(each => each && (String(each.line ?? "") === String(file.line)) && ((Number(each.stage) || 0) === 1));
  const had = firsts(transformationItems({ items }).map(item => fileOf(item)));
  const first = (had.length ? had : firsts(transformationFiles()));
  return String((first.find(each => !each.variantOf) ?? first[0])?.racial ?? own).trim();
}

/**
 * Whether a Transformation is an Adversary's alone - its Prerequisite "This character is an Adversary" (the Adversary Transformations).
 * Left out of a Character's Add window (the user's, 2026-11-28); one had already - a Character that was an Adversary - stays as it is.
 */
export function adversaryOnly(file) {
  return String(file?.prerequisites ?? "").toLowerCase().includes("this character is an adversary");
}

/**
 * What of a Transformation's requirements a character does not meet - its Racial Requirement, its Prerequisites where they can be told, its
 * Tier of Power Requirement - said, never refused (Awoken Embers (1)'s offer), or "".
 */
export function requirementsUnmet(actor, file, races = [actor?.system?.race ?? ""]) {
  const said = [];
  const racial = racialUnmet(file, races.filter(Boolean), actor?.items);
  if (racial) said.push(racial);
  if (prerequisiteMet(actor, file?.prerequisites) === false) said.push("its Prerequisite not met");
  const tier = parseInt(String(file?.tier ?? ""), 10);
  if (Number.isFinite(tier) && ((Number(actor?.system?.tierOfPower) || 0) < tier)) said.push(`Tier of Power ${tier}+`);
  return said.join(", ");
}

/** Why a character's Races do not meet its Racial Requirement - said, never refused (the user's) - or "". */
export function racialUnmet(file, races = [], items = []) {
  const need = racialRequirementOf(file, items);
  if (!need || /^any\b/i.test(need) || (kindOf(file) === "evolved")) return "";
  const wanted = aspectId(need);
  return races.map(race => aspectId(race)).includes(wanted) ? "" : `not a${/^[aeiou]/i.test(need) ? "n" : ""} ${need}`;
}

/**
 * The most it may be Mastered: once, a time more for each level of Difficult, and once more for a Transcendent Trait - its own, or one a
 * Trait had gives it (`transcendentFor:`, the character's Items given). None if Peaked.
 */
export function masteryMax(file, items = []) {
  const aspects = parseAspects(file?.aspects);
  if (aspects.some(aspect => aspect.id === "peaked") || (kindOf(file) === "awakening")) return 0;
  const difficult = Number(aspects.find(aspect => aspect.id === "difficult")?.level) || 0;
  const transcendent = (traitFilesOf(file).some(trait => trait.slot === "transcendent") || transcendentGiven(file, items)) ? 1 : 0;
  return 1 + difficult + transcendent;
}

/** Its number of Grades, or 0 for one not Graded. */
export function gradesOf(file) {
  return Math.max(0, Number(file?.grades) || 0);
}

/** Its Stress Test Requirement as written for its Grade now - its Grade's line first. */
export function stressOf(item, file = fileOf(item)) {
  const row = gradeRow(file, lettersOf(item, file).G);
  return String(row.values.stress ?? file?.stress ?? "");
}

// --- Adding and removing -------------------------------------------------------------------------------------------------------

/**
 * Give a character a Transformation: its Item, then its Transformation Traits as Items of their own. A Trait of a `group` (Traits
 * of which one is chosen - Super Saiyan Style) is not made here: chosen on its row.
 */
export async function addTransformation(actor, id) {
  const file = transformationFile(id);
  if (!actor || !file) return null;
  const sort = Math.max(0, ...transformationItems(actor).map(item => Number(item.sort) || 0)) + 1000;
  const [item] = await actor.createEmbeddedDocuments("Item", [{
    name: file.name,
    type: TRANSFORMATION_TYPE,
    img: file.img || "icons/magic/lightning/bolt-strike-blue.webp",
    sort,
    system: { transformationId: file.id, active: false, stacks: (kindOf(file) === "awakening") ? 1 : 0 }
  }]);
  if (!item) return null;
  await makeTraits(actor, item, file);
  await stackPerks(actor, file, 0, stacksOf(item, file));
  await matchGroupTraits(actor);
  // Spiritual Apprentice (2)'s for the first Stack: said - no window opens as something is had (the owner's); one more Stack asks it.
  if (file.freeUniquePerStack) globalThis.ui?.notifications?.info(`${file.name}: one of its Unique Abilities without its TP Cost - add it on the Unique Abilities tab and tick Free on its sheet.`);
  return item;
}

/**
 * "Upon gaining a stack of this Awakening, gain a Character Perk to spend immediately" (`perkPerStack: true`, or how many - Results of Training
 * (2), Results of Intense Training (2)'s 2): on the Progression tab for each Stack gained, at the Power Level of then, its kind the player's; a Stack lost, its own gone with it. Nothing opened.
 */
async function stackPerks(actor, file, before, after) {
  const each = (file?.perkPerStack === true) ? 1 : Math.max(0, Math.floor(Number(file?.perkPerStack) || 0));
  if (!actor || !each || (before === after)) return;
  const { default: DBUCharacterData } = await import("./data/actor-character.mjs");
  const source = stack => `${file.name} (Stack ${stack})`;
  const perks = foundry.utils.deepClone(actor._source?.system?.characterPerks ?? []);
  const stackOf = perk => (String(perk.source ?? "").startsWith(`${file.name} (Stack `) ? Number.parseInt(String(perk.source).slice(file.name.length + 8), 10) || 0 : 0);
  const next = perks.filter(perk => stackOf(perk) <= after);
  for (let stack = before + 1; stack <= after; stack++) {
    for (let held = next.filter(perk => perk.source === source(stack)).length; held < each; held++) {
      next.push({ source: source(stack), lvl: Math.max(1, Number(actor.system?.powerLevel) || 1), choice: "", talent: "",
        attributes: Object.fromEntries(Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS).map(key => [key, 0])),
        technique: 0, skillRanks: Array(DBUCharacterData.SKILL_RANK_SLOTS).fill("") });
    }
  }
  await actor.update({ "system.characterPerks": next });
  const gained = (after - before) * each;
  if (gained > 0) ui.notifications.info(`${file.name}: ${(gained > 1) ? `${gained} Character Perks` : "a Character Perk"} to choose on the Progression tab.`);
}

/** Its Traits, as Items - each through the Racial Traits' own adding (Options asked, what it grants given). */
async function makeTraits(actor, item, file) {
  const { addRacialTrait } = await import("./racial.mjs");
  for (const trait of traitFilesFor(file).filter(each => !each.group)) {
    await addRacialTrait(actor, trait, { transformation: item.id });
  }
}

/**
 * The Stacks of an Awakening its character's Traits give free (`grantsFreeStack: spirit-control` - People of the Spirit (1), Yardrat-Raised (1), Genetic
 * Focus: Yardrat (2)): "This stack of Spirit Control does not count towards your Awakening Limit, and you do not gain the Attribute Modifier Bonus
 * from this stack". One a Trait, no more than it has.
 */
export function freeStacksOf(item, file = fileOf(item)) {
  const items = Array.from(item?.parent?.items ?? []);
  const given = items.filter(each => (each.type === "racial") && (String(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.grantsFreeStack ?? "") === file?.id)).length;
  return Math.min(given, Math.max(0, Number(item?.system?.stacks) || 0));
}

/** That Stack given as the Trait is gained, and taken as it goes: the Awakening with it where it was all it had. */
export async function giveFreeStack(actor, id) {
  const had = transformationItems(actor).find(item => item.system?.transformationId === id);
  return had ? had.update({ "system.stacks": (Number(had.system.stacks) || 0) + 1 }) : addTransformation(actor, id);
}

export async function takeFreeStack(actor, id) {
  const had = transformationItems(actor).find(item => item.system?.transformationId === id);
  if (!had) return;
  const left = (Number(had.system.stacks) || 0) - 1;
  return (left > 0) ? had.update({ "system.stacks": left }) : removeTransformation(actor, had.id);
}

/** Take a Transformation away, with its Traits and whatever they gave (those `grantedBy` them). */
export async function removeTransformation(actor, itemId) {
  const items = Array.from(actor?.items ?? []);
  const leaving = items.find(each => each.id === itemId);
  if (leaving) await stackPerks(actor, fileOf(leaving), stacksOf(leaving), 0);
  const traits = items.filter(each => each.system?.transformation === itemId).map(each => each.id);
  const given = items.filter(each => traits.includes(each.flags?.["dbu-ttrpg"]?.grantedBy)).map(each => each.id);
  const ids = [itemId, ...traits, ...given].filter(id => actor.items.has(id));
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
  await releaseStates(actor);
}

// --- Awakenings ---------------------------------------------------------------------------------------------------------------

/** The Awakening Limit by base Tier of Power (Lesser, Greater): "1 -> 2/1, 2 -> 3/1, 3 -> 4/2, 4 -> 5/2, 5 -> 6/3, 6 -> 7/3, 7 -> 7/4". */
export const AWAKENING_LIMIT = Object.freeze({ 1: [2, 1], 2: [3, 1], 3: [4, 2], 4: [5, 2], 5: [6, 3], 6: [7, 3], 7: [7, 4] });

/** Minions' "Minion Awakening Limit" by their Master's base Tier of Power: [Lesser, Greater]. "Minions cannot gain Super Awakenings." */
export const MINION_AWAKENING_LIMIT = Object.freeze({ 1: [1, 0], 2: [1, 1], 3: [2, 1], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [4, 3] });

/**
 * A Fusion's Awakening left out: "when a Fusion is created, choose which Awakenings they have access to from that list until the Fusion
 * ends" - unticked on its Fusion tab (`fusionOff`), it is not had: not in use, its Traits aside, not counted.
 */
export function fusionLeftOut(item) {
  return Boolean(item?.flags?.["dbu-ttrpg"]?.fusionOff) && (item?.parent?.type === "fusion");
}

/**
 * How many Lesser and Greater Awakenings count toward the Awakening Limit, and the Limit - said, never refused (the user's). Each
 * Stack one; a Temporary Awakening's not ("does not count towards your Awakening Limit"); nor one whose file says it is free of
 * it beside another the character has (`limitFreeWith:` - Class Up beside Class Avatar).
 */
export function awakeningCount(actor) {
  const items = transformationItems(actor);
  const had = new Set(items.map(item => item.system?.transformationId));
  const count = { lesser: 0, greater: 0, super: 0 };
  for (const item of items) {
    const file = fileOf(item);
    if (kindOf(file) !== "awakening") continue;
    if (fusionLeftOut(item)) continue;
    if (listOf(file.limitFreeWith).some(id => had.has(id))) continue;
    // Nor one an Optional Rule takes out of it (`outsideLimitRule:` - Limit-Breaking Training's Results of Training).
    if (file.outsideLimitRule && optionalRule(file.outsideLimitRule)) continue;
    const type = String(file.subtype ?? "").toLowerCase();
    if (!(type in count)) continue;
    count[type] += Math.max(0, (Number(item.system?.stacks) || 0) - (Number(item.system?.temporaryStacks) || 0) - freeStacksOf(item, file));
  }
  const base = Math.min(7, Math.max(1, Number(actor?.system?.baseTierOfPower) || 1));
  // An Adversary "ignores the Awakening Limit"; a Fusion has its own ("Fusion Awakenings": "up to its own limit by base Tier of Power").
  if (actor?.type === "adversary") return { lesser: count.lesser, greater: count.greater, lesserMax: null, greaterMax: null, none: true,
    noneWhy: "Adversary" };
  // A Duplicate has its Master's, whatever they are; another Minion "the Minion Awakening Limit" by its Master's base Tier of Power, and
  // no Super Awakening - said, never refused.
  if ((actor?.type === "minion") && actor.system?.duplicate) {
    return { lesser: count.lesser, greater: count.greater, lesserMax: null, greaterMax: null, none: true, noneWhy: "Duplicate: its Master's" };
  }
  if (actor?.type === "minion") {
    const master = globalThis.game?.actors?.get?.(String(actor.system?.master ?? ""));
    const masterBase = Math.min(7, Math.max(1, Number(master?.system?.baseTierOfPower) || base));
    const [lesser, greater] = MINION_AWAKENING_LIMIT[masterBase];
    return { lesser: count.lesser, greater: count.greater, lesserMax: lesser, greaterMax: greater, minion: true, super: count.super };
  }
  const [lesser, greater] = (actor?.type === "fusion") ? FUSION_AWAKENINGS[Math.min(FUSION_MAX_BASE_TIER, base)] : AWAKENING_LIMIT[base];
  // "You can only have 1 Super Awakening": more of them said, beside the Limit.
  return { lesser: count.lesser, greater: count.greater, lesserMax: lesser, greaterMax: greater,
    ...((count.super > 1) ? { supers: count.super } : {}) };
}

/**
 * What is had instead of a stack of an Awakening as a Temporary one - On the Brink (3): "If you trigger the 4th effect of Born for Battle,
 * instead of gaining a stack of Zenkai as a Temporary Awakening, enter the Surging State until the end of your next turn. If you do, ignore
 * the 2nd effect of the Surging State" (its Trait's `temporaryInstead: zenkai = surging`): the State, or "".
 */
export function temporaryInstead(actor, id) {
  const items = Array.from(actor?.items ?? []);
  for (const item of items.filter(each => each.type === "racial")) {
    const [awakening, state] = String(getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.temporaryInstead ?? "").split("=").map(part => part.trim());
    if (state && (awakening === id) && !transformationTraitAside(item, items)) return state;
  }
  return "";
}

/** A stack of an Awakening as a Temporary Awakening of a level (Born for Battle (4)'s Zenkai), or the Awakening itself so. */
export async function gainTemporaryAwakening(actor, id, level = 1) {
  const file = transformationFile(id);
  if (!actor || !file || (kindOf(file) !== "awakening")) return null;
  const had = transformationItems(actor).find(item => item.system?.transformationId === file.id);
  if (!had) {
    const item = await addTransformation(actor, file.id);
    return item?.update({ "system.temporaryStacks": 1, "system.temporary": Math.max(1, level) });
  }
  return had.update({ "system.stacks": (Number(had.system.stacks) || 0) + 1,
    "system.temporaryStacks": (Number(had.system.temporaryStacks) || 0) + 1,
    "system.temporary": Math.max(Number(had.system.temporary) || 0, level) });
}

/** One stack of a Temporary Awakening taken back - what gave it undone (the Ultra Divine Water's Check turned round); the last, the Awakening with it. */
export async function loseTemporaryStack(actor, item) {
  const stacks = (Number(item?.system?.stacks) || 0) - 1, temporary = Math.max(0, (Number(item?.system?.temporaryStacks) || 0) - 1);
  if (!item || !actor?.items?.get(item.id)) return;
  if (stacks <= 0) return removeTransformation(actor, item.id);
  return item.update({ "system.stacks": stacks, "system.temporaryStacks": temporary, ...(temporary ? {} : { "system.temporary": 0 }) });
}

/**
 * "Temporary Awakenings last until the end of the Combat Encounter": a Level 2's Stacks go "without discussion"; a Level 1's the ARC
 * may let stay - kept, said on its row with Keep and End (keepTemporary, endTemporary).
 */
export async function endTemporaryAwakenings(actor) {
  // Not one had with a Possession (Tuffle Hybrid (3)): it goes as that ends (chat.mjs endPossession).
  for (const item of transformationItems(actor).filter(each => ((Number(each.system?.temporaryStacks) || 0) > 0) && !each.getFlag?.("dbu-ttrpg", "withPossession"))) {
    if ((Number(item.system.temporary) || 0) >= 2) await endTemporary(actor, item.id);
  }
}

/** A Temporary Awakening's Stacks kept: no longer temporary. */
export async function keepTemporary(actor, itemId) {
  return actor?.items.get(itemId)?.update({ "system.temporaryStacks": 0, "system.temporary": 0 });
}

/** A Temporary Awakening's Stacks ended - the Awakening with them where they were all it had. */
export async function endTemporary(actor, itemId) {
  const item = actor?.items.get(itemId);
  if (!item) return;
  const left = (Number(item.system.stacks) || 0) - (Number(item.system.temporaryStacks) || 0);
  if (left <= 0) return removeTransformation(actor, item.id);
  return item.update({ "system.stacks": left, "system.temporaryStacks": 0, "system.temporary": 0 });
}

// --- Traits of which some are chosen ---------------------------------------------------------------------------------------------

/**
 * The groups of Traits of which some are chosen on a Transformation (`group:` - Demonic Traits, Super Saiyan Style, Perfect Traits,
 * Domain Traits): how many (its file's `groupPicks: <group> Z` - Perfection's one a Stack - else one), those chosen (its Trait Items)
 * and those that may be.
 */
export function groupsOf(item, items = item?.parent?.items) {
  const file = fileOf(item);
  if (!file) return [];
  const letters = lettersOf(item, file);
  const counts = Object.fromEntries(listOf(file.groupPicks).map(entry => entry.split(/\s+/))
    .map(([group, count]) => [group, /^\d+$/.test(count ?? "") ? Number(count) : (letters[String(count ?? "").toUpperCase()] ?? 1)]));
  const all = traitFilesFor(file).filter(trait => trait.group);
  const groups = [...new Set(all.map(trait => trait.group))];
  const owned = Array.from(items ?? []).filter(each => (each.type === "racial") && (each.system?.transformation === item.id));
  return groups.map(group => {
    const members = all.filter(trait => trait.group === group);
    const chosen = owned.filter(each => members.some(trait => trait.id === each.flags?.["dbu-ttrpg"]?.sourceId));
    const had = new Set(chosen.map(each => each.flags?.["dbu-ttrpg"]?.sourceId));
    return { group, label: String(members[0]?.groupLabel ?? group), picks: counts[group] ?? 1,
      chosen: chosen.map(each => ({ itemId: each.id, name: each.name })),
      offered: members.filter(trait => !had.has(trait.id)).map(trait => ({ id: trait.id, name: trait.name,
        prerequisite: (/\(\d+\)-\[Prerequisite\]:\s*([^\n]*)/.exec(String(trait.text ?? "")) ?? [])[1] ?? "" })) };
  });
}

/** One of a group's Traits chosen: made as its Transformation's Traits are. */
export async function chooseGroupTrait(actor, itemId, traitId) {
  const trait = getTrait(traitId);
  if (!actor || !trait?.group || !actor.items.has(itemId)) return null;
  const { addRacialTrait } = await import("./racial.mjs");
  return addRacialTrait(actor, trait, { transformation: itemId });
}

/**
 * A group's Trait that goes by what another Trait gave: "The Trait you gain must have the name of the Evolution Trait you selected for the 3rd effect of
 * Overwhelming Fighter in brackets after the name" (`goesWith: <giving Trait> <Trait given>` on each of the group's): chosen by itself as the
 * Transformation is added and as that Trait is given or changed (dbu-ttrpg.mjs). None given - no Overwhelming Fighter - it stays as chosen by hand.
 */
export async function matchGroupTraits(actor) {
  const items = Array.from(actor?.items ?? []);
  const sourceOf = each => each?.flags?.["dbu-ttrpg"]?.sourceId ?? "";
  const given = (giver, id) => items.some(each => (each.type === "racial") && (sourceOf(each) === id)
    && (sourceOf(items.find(other => other.id === each.flags["dbu-ttrpg"].grantedBy)) === giver));
  for (const item of transformationItems(actor)) {
    const pool = traitFilesFor(fileOf(item)).filter(trait => trait.group && trait.goesWith);
    const wanted = pool.find(trait => given(...String(trait.goesWith).trim().split(/\s+/)));
    if (!wanted) continue;
    const held = items.filter(each => (each.type === "racial") && (each.system?.transformation === item.id) && pool.some(trait => trait.id === sourceOf(each)));
    if ((held.length === 1) && (sourceOf(held[0]) === wanted.id)) continue;
    const { removeRacialTrait } = await import("./racial.mjs");
    for (const each of held.filter(other => sourceOf(other) !== wanted.id)) await removeRacialTrait(actor, each.id);
    if (!held.some(each => sourceOf(each) === wanted.id)) await chooseGroupTrait(actor, item.id, wanted.id);
  }
}

/**
 * A group's Traits picked on the pencil of the Trait that asks for them (`picksGroup: <group>` - Master of Magic's Wizarding Traits, Fiendish
 * Power's Demonic Trait; the user's, 2026-12-15, as Monster Form's choices on Monstrous Ascension): that Trait's Item of this Transformation,
 * or null - none had yet, the group stays on its row.
 */
export function groupPickerOf(item, group, items = item?.parent?.items) {
  return Array.from(items ?? []).find(each => (each.system?.transformation === item?.id)
    && (String(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.picksGroup ?? "").trim() === group)) ?? null;
}

/**
 * For a Trait's Item that picks its Transformation's group (groupPickerOf): its Transformation, the group (groupsOf - its label and how many),
 * the group's Traits' files, and those picked; null for any other.
 */
export function groupPlanOf(trait, items = trait?.parent?.items) {
  const wanted = String(getTrait(trait?.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.picksGroup ?? "").trim();
  if (!wanted) return null;
  const list = Array.from(items ?? []);
  const owner = list.find(each => each.id === trait.system?.transformation);
  const group = owner ? groupsOf(owner, list).find(each => each.group === wanted) : null;
  if (!group) return null;
  const pool = traitFilesFor(fileOf(owner)).filter(each => each.group === wanted).sort((a, b) => a.name.localeCompare(b.name));
  const picked = list.filter(each => (each.type === "racial") && (each.system?.transformation === owner.id))
    .map(each => each.flags?.["dbu-ttrpg"]?.sourceId).filter(id => pool.some(file => file.id === id));
  return { owner, group, pool, picked, choose: group.picks };
}

/** Its group's Traits set to those picked: one dropped taken off, one new made (chooseGroupTrait). Whether any changed. */
export async function setGroupPicks(trait, picks) {
  const plan = groupPlanOf(trait);
  const actor = trait?.parent ?? trait?.actor;
  if (!plan || !actor) return false;
  const { removeRacialTrait } = await import("./racial.mjs");
  let changed = false;
  for (const id of plan.picked.filter(each => !picks.includes(each))) {
    const held = Array.from(actor.items).find(each => (each.system?.transformation === plan.owner.id) && (each.flags?.["dbu-ttrpg"]?.sourceId === id));
    if (held) { await removeRacialTrait(actor, held.id); changed = true; }
  }
  for (const id of picks.filter(each => !plan.picked.includes(each))) {
    if (await chooseGroupTrait(actor, plan.owner.id, id)) changed = true;
  }
  return changed;
}

// How many of its group are still to pick, and what they are called - for the Trait's mark (racial.mjs unansweredOf; no import there).
useTransformationQuestion("groupPicksMissing", (trait, items) => (plan => plan ? Math.max(0, plan.choose - plan.picked.length) : 0)(groupPlanOf(trait, items)));
useTransformationQuestion("groupPickLabel", (trait, items) => groupPlanOf(trait, items)?.group.label ?? "");

// --- Entering and leaving (stage 4) ----------------------------------------------------------------------------------------------

/** The Transformations the Transformation Maneuver can enter: Enhancements, Forms and Evolved Stages had. */
export function enterableItems(actor) {
  return transformationItems(actor).filter(item => ["enhancement", "form", "evolved"].includes(kindOf(fileOf(item))));
}

/** A Tier of Power Requirement as a number: "2+" is 2; an Evolved Stage's "+1"/"Same as Original" read off its Original. */
export function tierRequirementOf(item, file = fileOf(item), items = item?.parent?.items, original = undefined) {
  const written = writtenTier(item, file);
  const own = /^(\d+)/.exec(written);
  let tier = own ? Number(own[1]) : 0;
  if (kindOf(file) === "evolved") {
    // "Relative to the Original Form's Tier of Power Requirement - before what changes it, its Higher Scales" (the user's, 2026-11-12):
    // "+1 higher than that of Original Form", "Same as Original Form" ("Equal to Original Form" - Perfected Constraint's); a number of its
    // own (Golden Oozaru's 3+) is that number.
    const on = (original !== undefined) ? original : originalFormOf(Array.from(items ?? []).filter(each => each.id !== item?.id));
    const base = on ? (Number(/^(\d+)/.exec(writtenTier(on))?.[1]) || 0) : 0;
    const plus = /\+\s*(\d+)/.exec(written);
    if (plus && !own) tier = base + Number(plus[1]);
    else if (/same|equal/i.test(written)) tier = base;
    // "Equal to Original Form or 4+ (whichever is higher)" - Power of a God's.
    tier = Math.max(tier, Number(/\bor\s+(\d+)\+/i.exec(written)?.[1]) || 0, stagedValue(file, "stagedTier", stagedOn(item, items, on ?? undefined)));
  }
  const scales = scalesOf(item, items);
  return Math.max(0, tier + scales - (item?.system?.prelude ? 1 : 0));
}

/**
 * One Transformation's own Stress Test Requirement at a Grade, with Higher Scales and Prelude: its Grade's line or its file's; Scaling
 * "+2 a Higher Scale", Prelude "-3"; an Evolved Stage's "+N" over its Original Form's (the Form you are in). NaN where none is written.
 */
export function ownStressRequirement(item, { grade, scales, prelude } = {}, items = item?.parent?.items, original = undefined) {
  const file = fileOf(item);
  if (kindOf(file) === "evolved") {
    const on = (original !== undefined) ? original : originalFormOf(Array.from(items ?? []).filter(each => each.id !== item?.id));
    // Its Original beneath it at the most Higher Scales it may have (scalesOf).
    return on ? ownStressRequirement(on, { scales: mostScales(on, items) }, items) + evolvedAdd(item, { grade, scales, prelude }, items, on) : NaN;
  }
  const g = Math.max(1, Number(grade ?? item?.system?.grade) || 1);
  const written = String(gradeRow(file, g).values.stress ?? file?.stress ?? "").trim();
  const base = Number(/^-?\d+/.exec(written)?.[0]);
  const s = Math.max(0, Number(scales ?? scalesOf(item, items)) || 0);
  // Pure Chaos (1): "Increase the Stress Test Requirement of this Transformation by 9" - its Traits that apply (`stressAdd:`).
  const added = ownTraitHeaders(item, items, "stressAdd").reduce((sum, value) => sum + (Number(value) || 0), 0);
  // Never under 0, as no value is (the owner's, 2026-12-26).
  return Math.max(0, base + added + (2 * s) - ((prelude ?? item?.system?.prelude) ? 3 : 0) - stressTakenOff(item, items));
}

/** The files of the Options chosen on a Trait's Item. */
function optionsChosenOn(item) {
  return Array.from(item?.system?.chosen ?? []).filter(entry => entry?.key === "option").map(entry => getTrait(entry.value)).filter(Boolean);
}

/** A header's values on the Transformation Traits of one Transformation that apply now - set aside, not (a Mastery not reached). */
function ownTraitHeaders(item, items, key, { options = false } = {}) {
  return Array.from(items ?? []).filter(each => (each.type === "racial") && (each.system?.transformation === item?.id))
    // `options`: those of the Options chosen on them too.
    .flatMap(each => [getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? ""), ...(options ? optionsChosenOn(each) : [])].map(trait => [each, trait]))
    .filter(([each, trait]) => (trait?.[key] !== undefined) && (trait.slot !== "legendary") && !transformationTraitAside(each, items))
    .map(([, trait]) => trait[key]);
}

/**
 * An Evolved Stage's own part of a Stress Test Requirement: "Its Stress Test Requirement is a sum over the Original Form's" - its "+N",
 * with its own Higher Scales and Prelude, less what others take off it.
 */
export function evolvedAdd(item, { grade, scales, prelude } = {}, items = item?.parent?.items, original = undefined) {
  const file = fileOf(item);
  const g = Math.max(1, Number(grade ?? item?.system?.grade) || 1);
  const written = String(gradeRow(file, g).values.stress ?? file?.stress ?? "").trim();
  // And what it asks on a Form of a Line with Stages, by which it is (`stagedStress:` - Empowered Staged Forms).
  const add = (Number(/\+\s*(\d+)/.exec(written)?.[1]) || 0) + stagedValue(file, "stagedStress", stagedOn(item, items, original ?? undefined));
  const s = Math.max(0, Number(scales ?? item?.system?.scales) || 0);
  return Math.max(0, add + (2 * s) - ((prelude ?? item?.system?.prelude) ? 3 : 0) - stressTakenOff(item, items));
}

/**
 * What a Trait or Talent had takes off one Transformation's Stress Test Requirement (`stressFor: <transformation id> N`, a list) -
 * Searing Anger's "Reduce the Stress Test Requirement for Seething Fury by 2"; a Transformation Trait's while it applies (True God of
 * Time's 4 off Time Power, in Divinity Unleashed). An Evolved Stage's from a Trait of the Form it is on (`stressForOn:` - Legendary
 * Super Saiyan's "the Legendary Evolved Stage with this Transformation as its Original Form").
 */
export function stressTakenOff(item, items = item?.parent?.items) {
  const id = item?.system?.transformationId;
  if (!id) return 0;
  const sum = list => list.reduce((total, rest) => total + (Number(/-?\d+/.exec(rest)?.[0]) || 0), 0);
  const file = fileOf(item);
  let off = sum(grantsFor(items, "stressFor", file));
  if (kindOf(file) === "evolved") {
    const on = originalFormOf(Array.from(items ?? []).filter(each => each.id !== item.id));
    if (on) off += sum(grantsFor(items, "stressForOn", file, each => each.system?.transformation === on.id));
  }
  // Dark Saiya Power (2): its own Requirement lower beside another of a Racial Requirement (`stressBeside: saiyan 3`) - read off its own
  // Traits whether they apply yet or not: the Requirement is asked before it is in use.
  for (const each of Array.from(items ?? []).filter(other => (other.type === "racial") && (other.system?.transformation === item.id))) {
    const [race, n] = String(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.stressBeside ?? "").trim().split(/\s+/);
    if (race && racialBeside(items, race, id)) off += Number(n) || 0;
  }
  return Math.abs(off);
}

/**
 * What the Traits and Talents a character has say of one Transformation in a header that names it first - `stressFor: seething-fury 2`,
 * `grantsAspectTo: evil-saiyan Natural (LV2)` - the rest of each entry naming that one. A Transformation Trait set aside, or a Racial Trait
 * set aside, says nothing.
 */
function grantsFor(items, key, file, only = null, item = null) {
  const out = [];
  for (const each of Array.from(items ?? [])) {
    if (!["racial", "talent"].includes(each.type) || (only && !only(each))) continue;
    const trait = getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    // Its own file's, and those of the Options chosen on it (Cha-La Head Cha-La (5)'s "Empowered Form gains the Armored Aspect").
    const said = [trait, ...optionsChosenOn(each)].map(one => one?.[key]).filter(Boolean);
    if (!said.length) continue;
    if (each.system?.transformation && transformationTraitAside(each, items)) continue;
    for (const entry of said.flatMap(headerEntries)) {
      const named = namedEntry(entry);
      if (!named) continue;
      // "$choice": the one its `choose:` was answered with (Refined Control (8)'s Transformation) - none chosen, nothing.
      if (named.target === "$choice") named.target = (each.system?.chosen ?? []).find(chosen => chosen.key === trait.id)?.value ?? "";
      if (!named.target) continue;
      // "This": the Transformation the Trait is of - a Variant's inherited Trait its own ("This Transformation gains the Armored Aspect").
      const own = /^this$/i.test(named.target) ? Boolean(item && each.system?.transformation && (each.system.transformation === item.id))
        : namesTransformation(named.target, file, items);
      if (own) out.push(named.rest);
    }
  }
  return out;
}

/** A header's entries, parted by ";" - a value with commas in it comes as a list, put back together. */
function headerEntries(value) {
  return [].concat(value ?? []).join(", ").split(";").map(part => part.trim()).filter(Boolean);
}

/**
 * One entry naming a Transformation, then what is said of it: "Pure Form = Prelude" (its name or its id, then "="), or the older
 * "pure-form Prelude" (its id, then the rest). Null where it is neither.
 */
function namedEntry(entry) {
  const at = entry.indexOf("=");
  if (at > 0) return { target: entry.slice(0, at).trim(), rest: entry.slice(at + 1).trim() };
  const [first, ...rest] = entry.split(/\s+/);
  return first ? { target: first, rest: rest.join(" ") } : null;
}

/**
 * Whether a Transformation is of that Line for the effects of a character's Traits - a Talent is one (the owner's, 2026-12-22): its own Line, or
 * the one an Aspect of it counts it in (`countsAsLine:` - Super Saiyan Form's).
 */
export function countsInLine(file, line, items = []) {
  const wanted = aspectId(line);
  return Boolean(file && wanted) && linesFor(file, items).includes(wanted);
}

/** Every Line a Transformation is of for a character's Traits: its own, and those its Aspects count it in - what a Trait choosing a Line offers. */
export function linesFor(file, items = []) {
  return [...new Set([lineOf(file, items), ...parseAspects(file?.aspects).map(aspect => aspectFile(aspect.id)?.countsAsLine)].filter(Boolean))];
}

/**
 * Whether a name in a header means this Transformation: its id (pure-form), its name (Pure Form), any of a Line ("line:metamorphosis"),
 * or any at all ("any").
 */
export function namesTransformation(target, file, items = []) {
  const wanted = String(target ?? "").trim();
  if (!wanted || !file) return false;
  if (wanted.toLowerCase() === "any") return true;
  // "higher-stages": a higher Stage of the Form you are in - an Evolved Stage among them (Powerful Heartbeat (1)'s "While in a Form with
  // higher Stages (including Evolved Stages)").
  if (wanted.toLowerCase() === "higher-stages") return higherStageOfInUse(file, items);
  if (/^line:/i.test(wanted)) return countsInLine(file, wanted.slice(5), items);
  // "Condensed Legend is considered to be the Legendary Evolved Stage for all of your effects" (`countsAs: <id>`).
  return [file.id, aspectId(file.name), ...[].concat(file.countsAs ?? []).map(aspectId)].includes(aspectId(wanted));
}

/** Whether this one is a higher Stage of a Form in use - of its Line, a higher Stage; or an Evolved Stage, a Form being in use. */
function higherStageOfInUse(file, items) {
  const list = Array.from(items ?? []);
  const forms = list.filter(each => (each.type === TRANSFORMATION_TYPE) && inUse(each) && (kindOf(fileOf(each)) === "form"));
  if (!forms.length || !file) return false;
  if (kindOf(file) === "evolved") return true;
  if (kindOf(file) !== "form") return false;
  const line = lineOf(file, list);
  return Boolean(line) && forms.some(each => (each.system?.transformationId !== file.id) && (lineOf(fileOf(each), list) === line)
    && (stageOf(fileOf(each), list) < stageOf(file, list)));
}

/**
 * The Aspects every Trait and Talent had gives this Transformation (`grantsAspectTo:`, entries parted by ";"): "<Transformation> = <Aspect(s)>",
 * the Transformation by its name or its id (Pure Form, pure-form), any of a Line ("line:pure-majin") or "any"; the Aspects as a page
 * writes them ("Natural (LV1)", "Enhanced Save (Cognitive)", several parted by ","). And after them, when: "if mastered", "if fully
 * mastered", "if has <Aspect>" - Absolute Chaos (3)'s "Upon mastering Pure Form, it gains the Natural (LV1) Aspect. Increase the level of
 * this Aspect by 1 if it is Fully Mastered". The older "<id> <Aspect>" too (Heart of Evil's).
 */
function aspectsGivenTo(item, file, items) {
  const letters = lettersOf(item, file);
  const own = new Set([...parseAspects(file.aspects), ...gradeRow(file, letters.G).aspects].map(aspect => aspect.id));
  const out = [];
  for (const rest of grantsFor(items, "grantsAspectTo", file, null, item)) {
    const [aspects, when = ""] = rest.split(/\s+if\s+/i);
    if (when.trim() && !headerCondition(item, file, letters, when, own)) continue;
    out.push(...parseAspects(aspects));
  }
  return out;
}

/**
 * The "if ..." of a header's entry about a Transformation: "mastered", "fully mastered", "original mastered" and "original fully mastered" (the
 * Form an Evolved Stage is on), "has <Aspect>" - of its own (`own`).
 */
function headerCondition(item, file, letters, when, own = null, all = item?.parent?.items) {
  const condition = when.trim();
  const lower = condition.toLowerCase();
  if (lower === "mastered") return isMastered(item);
  if (lower === "fully mastered") return isFullyMastered(item);
  const original = () => originalFormOf(Array.from(all ?? []).filter(each => each.id !== item?.id));
  if (lower === "original mastered") return isMastered(original());
  if (lower === "original fully mastered") return isFullyMastered(original());
  if (lower.startsWith("has ")) return Boolean(own?.has(aspectId(condition.slice(4))));
  // Anything else, as the effects language reads it - "inState(\"undying\")", "demonicpower.stacks >= 2", "$G >= 3" (its Grade,
  // Stacks, Stage or Mastery written in). Read as the character's Items are gathered: what is worked out later in the same preparing
  // - the Size - is not there yet; a State, a Resource, a Condition is.
  const written = rowWritten(item, file, condition).replace(/\$([GZSM])\b/g, (all, letter) => String(letters[letter] ?? 0));
  return transformationQuestion("scriptCondition", item?.parent, written) === true;
}

/**
 * The Stage an Evolved Stage's Original Form is of, where that Form is of a Transformation Line with multiple Stages - "discounting Null Stages and
 * Evolved Stages" (Empowered Staged Forms); 0 where it is not. `original`: the Form it would go on, where it is not in use yet.
 */
function stagedOn(item, items, original = undefined) {
  if (kindOf(fileOf(item)) !== "evolved") return 0;
  const on = original ?? originalFormOf(Array.from(items ?? []).filter(each => each.id !== item?.id));
  const line = on ? lineOf(fileOf(on), items) : "";
  if (!line) return 0;
  const stages = new Set(transformationFiles().filter(file => (kindOf(file) === "form") && (lineOf(file, items) === line))
    .map(file => stageOf(file, items)).filter(stage => stage > 0));
  return (stages.size > 1) ? stageOf(fileOf(on), items) : 0;
}

/** What its file says for the Stage its Original Form is of - `stagedStress: 4, 2, 1`, `stagedTier: 0, 5, 6` - the last of them past the end. */
function stagedValue(file, key, stage) {
  const list = [].concat(file?.[key] ?? []).join(",").split(",").map(each => Number(each) || 0);
  return (stage && file?.[key]) ? list[Math.min(stage, list.length) - 1] : 0;
}

/**
 * The Stress Test Requirement to enter one, as the rules put it together: "the Requirement of the Transformation with the highest Stress
 * Test Requirement is increased by 1/2 (rounded up) of the Requirement of the others used with it" - those still in use once it is
 * entered, and, into an Enhancement, the one in use it takes the place of: left only once this one is entered, so all of them count (the
 * owner's, 2026-12-23 - what makes reverting first, Enhancement Swap (1), worth it; `outgoing`); Step-by-Step - from a Form into another of a higher Tier of Power Requirement, 1 lower (2 within its Line); none to roll
 * where it and every other in use have the Natural Aspect. Each part said, for its window.
 */
export function stressRequirementFor(actor, item, options = {}) {
  const items = Array.from(actor?.items ?? []);
  const file = fileOf(item);
  const kind = kindOf(file);
  // Evolved Stages entered together with the Form (`stages`, the Transformation window's): one Stress Test, the Form's and each Stage's
  // added - an Evolved Stage is a Form (the owner's, 2026-12-11); or more Stages with one, on the Form in use (Pinnacle). Those in use that
  // do not go with them, left.
  const stages = ["form", "evolved"].includes(kind) ? Array.from(options.stages ?? []).filter(each => each && (each.id !== item.id)) : [];
  const stageIds = new Set(stages.map(each => each.id));
  const leaving = new Set((inUseChanges(items, item, true, { transcended: options.transcended }) ?? [])
    .filter(change => change["system.active"] === false).map(change => change._id));
  for (const id of enhancementsLeftWith(items, [...leaving], item)) leaving.add(id);
  // Two Evolved Stages at most (stagesKeptWith): two entered leave every other, one keeps one of those in use.
  const entered = [item, ...stages].filter(each => kindOf(fileOf(each)) === "evolved");
  const stagesInUse = transformationItems(actor).filter(each => inUse(each) && (kindOf(fileOf(each)) === "evolved") && !leaving.has(each.id)
    && !entered.includes(each));
  const kept = !entered.length ? stagesInUse : (entered.length > 1) ? [] : stagesKeptWith(entered[0], stagesInUse);
  for (const each of stagesInUse) if (!kept.includes(each)) leaving.add(each.id);
  const others = transformationItems(actor).filter(each => (each.id !== item.id) && inUse(each) && !leaving.has(each.id) && !stageIds.has(each.id)
    && (kindOf(fileOf(each)) !== "awakening"));
  // An Enhancement into another: the one left goes once the new one is in. Not a Transcended one, in a Form's place - Forms change by Step-by-Step.
  const plain = each => (kindOf(fileOf(each)) === "enhancement") && !each.system?.transcended;
  // And those what is entered leaves as it comes in (enterTransformation): the Enhancement its Linked one replaces, one used beside the last Form
  // alone - counted among the others already.
  {
    const linked = [item, ...stages].flatMap(one => aspectsOf(one, items)).filter(aspect => aspect.id === "linked").flatMap(aspect => aspect.params).map(aspectId);
    const isLinked = each => linked.includes(each.system?.transformationId) || linked.includes(aspectId(each.name));
    const stay = besideLinked(others.filter(each => plain(each) && !isLinked(each)), [item, ...stages], items);
    if (transformationItems(actor).some(each => isLinked(each) && !inUse(each))) {
      for (const each of others) if (plain(each) && !isLinked(each) && !stay.includes(each)) leaving.add(each.id);
    }
    for (const id of alongsideLeaving(actor, [...leaving], item.id)) leaving.add(id);
  }
  // What was Linked to one of them goes too, once this one is in - so counted, as the Enhancement it was Linked to is.
  const unlinked = new Set(linkedLeaving(actor, [...leaving], item));
  for (const id of unlinked) leaving.add(id);
  const swapping = (kind === "enhancement") && !(options.transcended ?? item.system?.transcended);
  const outgoing = transformationItems(actor).filter(each => leaving.has(each.id) && inUse(each)
    && ((plain(each) && (swapping || others.includes(each))) || (unlinked.has(each.id) && others.includes(each))));
  const worked = combinedRequirement([...new Set([item, ...stages, ...others, ...outgoing])], items, item, { ...options, outgoing: outgoing.map(each => each.id) });
  let { requirement } = worked;
  const parts = [...worked.parts];
  const rows = [...worked.rows];
  // Step-by-Step: in a Form, into another Form of a higher Tier of Power Requirement - 2 lower within its Line. An Evolved Stage is "always
  // 1 Stage higher than its Original Form" and "a part of its Line": from the Form it is on, 2 lower where it asks a higher Tier of Power
  // than all of what it goes on (my reading).
  const formOf = list => list.find(each => kindOf(fileOf(each)) === "form") ?? null;
  const nowIn = transformationItems(actor).filter(each => (each.id !== item.id) && inUse(each));
  if (kind === "form") {
    const from = formOf(nowIn);
    if (from && (enteringTier(item, options, items) > tierRequirementOf(from, fileOf(from), items))) {
      const lines = stepLinesOf(item, items);
      const sameLine = stepLinesOf(from, items).some(line => lines.includes(line));
      requirement -= sameLine ? 2 : 1;
      parts.push(`Step-by-Step -${sameLine ? 2 : 1}`);
      rows.push({ label: `Step-by-Step (${from.name} into ${item.name}${sameLine ? ", same Line" : ""})`, value: -(sameLine ? 2 : 1) });
    }
  }
  // An Evolved Stage entered with its Form steps up from nothing: none of its own (my reading).
  if (kind === "evolved") {
    const under = nowIn.filter(each => ["form", "evolved"].includes(kindOf(fileOf(each))));
    const top = Math.max(0, ...under.map(each => tierRequirementOf(each, fileOf(each), items)));
    if (under.length && (Math.max(...[item, ...stages].map(each => tierRequirementOf(each, fileOf(each), items, formOf(under)))) > top)) {
      requirement -= 2;
      parts.push("Step-by-Step -2");
      rows.push({ label: "Step-by-Step (an Evolved Stage over its Form)", value: -2 });
    }
  }
  // Natural: every one of them; "an Evolved Stage does not gain ... Natural" from its Original. Narrative Transformation (1): the Form or
  // Line chosen (`naturalForChosen:`) - "You do not need to roll Stress Tests for that Transformation or Transformation Line unless you are
  // using another Transformation in conjunction with them".
  const together = [...new Set([item, ...stages, ...others, ...outgoing])];
  const natural = together.every(each => aspectsOf(each, items).some(aspect => aspect.id === "natural"))
    || (oneTransformation(together) && together.some(each => narrativeFor(each, items)));
  return { requirement: Math.max(0, requirement), parts, rows, natural, automatic: newLevelPasses(together), leaving: [...leaving], outgoing: outgoing.map(each => each.id), unlinked: [...unlinked] };
}

/**
 * The Transformation Lines a Form counts in for Step-by-Step: its own, and those a Transformation's [Permanent] effect puts every Form with an
 * Aspect in (`stepLineForAspect: <aspect> <line>`) - Divine Aura (1)'s "All Forms with the God Ki Aspect are considered to be a part of the
 * Beyond God Transformation Line for the effects of Step-by-Step Transformation".
 */
export function stepLinesOf(item, items = item?.parent?.items) {
  const lines = [lineOf(fileOf(item), items)];
  for (const each of Array.from(items ?? [])) {
    if (each.type !== "racial") continue;
    const [aspect, line] = String(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.stepLineForAspect ?? "").trim().split(/\s+/);
    if (aspect && line && aspectsOf(item, items).some(had => had.id === aspect)) lines.push(line);
  }
  return [...new Set(lines.filter(Boolean))];
}

/**
 * The Tier of Power Requirement one is entered at, with the Higher Scales and Prelude chosen for it (not those it was last left with); a Form
 * with Evolved Stages, at the highest of them all - the Form at the most Higher Scales it may have (scalesOf).
 */
export function enteringTier(item, options = {}, items = item?.parent?.items) {
  const file = fileOf(item);
  const stored = Math.max(0, Number(item?.system?.scales) || 0);
  const stages = Array.from(options.stages ?? []);
  const scales = (stages.length && (kindOf(file) === "form")) ? mostScales(item, items) : Math.max(0, Number(options.scales ?? stored) || 0);
  const prelude = (options.prelude ?? item?.system?.prelude) ? 1 : 0;
  const own = tierRequirementOf(item, file, items) - scalesOf(item, items) + (item?.system?.prelude ? 1 : 0) + scales - prelude;
  const original = (kindOf(file) === "form") ? item : undefined;
  return Math.max(own, ...stages.map(stage => tierRequirementOf(stage, fileOf(stage), items, original)));
}

/**
 * Whether these are one Transformation, none used in conjunction with another: one alone, or a Form and the Evolved Stages on it - "an Evolved Stage
 * is the Form as such ... not two Transformations at once, a single one with the Evolved Stage's effects added" (the owner's, 2026-12-24).
 */
function oneTransformation(list) {
  return (list.length === 1) || (Boolean(list.length) && list.every(each => ["form", "evolved"].includes(kindOf(fileOf(each)))));
}

/**
 * New Level of Power, an Enhancement's or a Form's: "You automatically succeed at any Stress Tests for that Transformation as long as it is not a
 * Stress Test to be used in conjunction with another Transformation" - to enter it or to remain in it; a Form's or an Evolved Stage's, for both.
 */
function newLevelPasses(list) {
  return oneTransformation(list) && list.some(each => each.system?.newLevel);
}

/**
 * New Level of Power, a Form's: "double any Life and Ki Points regained through Legend Realized upon entering that Transformation" - the Form in use
 * with its Evolved Stages one Transformation: whichever of them has it, one entered on the Form in use too (the owner's, 2026-12-24).
 */
export function formDoubled(actor) {
  return transformationsInUse(actor).some(each => each.system?.newLevel && ["form", "evolved"].includes(kindOf(fileOf(each))));
}

/**
 * The Stress Test Requirement of those in use now - for a Stress Test to remain in them (one forced on failing a Steadfast Check, Straining's).
 */
export function stressRequirementInUse(actor) {
  const items = Array.from(actor?.items ?? []);
  const using = transformationsInUse(actor).filter(each => kindOf(fileOf(each)) !== "awakening");
  if (!using.length) return { requirement: NaN, parts: [], natural: true };
  const worked = combinedRequirement(using, items, null, {});
  // Narrative Transformation (1): alone in the one chosen, "you do not need to roll Stress Tests for that Transformation" - to remain in it either.
  const natural = using.every(each => aspectsOf(each, items).some(aspect => aspect.id === "natural")) || (oneTransformation(using) && using.some(each => narrativeFor(each, items)));
  return { ...worked, natural, automatic: newLevelPasses(using) };
}

/**
 * Those used together as one Requirement: "the Requirement of the Transformation with the highest Stress Test Requirement is increased by
 * 1/2 (rounded up) of the Requirement of the others used with it" (the site's text, 2026-12-23). A Form and the Evolved Stages on it are one ("counts as its Original
 * Form for all effects") - the Form's and each Evolved Stage's sum on it (Pinnacle: "the two sums", the user's). One whose file says it
 * is added whole (`stressWhole:` - Autonomous Ultra Instinct's "added completely onto any Transformation used in conjunction with it,
 * rather than being halved, even when it has the lower") is added whole, less `stressLessPerTier:` times the highest Tier of Power
 * Requirement of the others.
 */
function combinedRequirement(list, items, entered, options) {
  const optionsFor = each => ((entered && (each.id === entered.id)) ? options : {});
  const form = list.find(each => kindOf(fileOf(each)) === "form") ?? null;
  const evolved = list.filter(each => kindOf(fileOf(each)) === "evolved");
  const entries = [];
  if (form) {
    // Beneath an Evolved Stage, the Form at the most Higher Scales it may have (scalesOf) - each of them +2.
    const scales = evolved.length ? mostScales(form, items) : undefined;
    const value = ownStressRequirement(form, (scales === undefined) ? optionsFor(form) : { ...optionsFor(form), scales }, items)
      + evolved.reduce((sum, each) => sum + evolvedAdd(each, optionsFor(each), items, form), 0);
    entries.push({ name: [form, ...evolved].map(each => each.name).join(" + "), value, whole: false, item: form, highest: scales || 0 });
  }
  for (const each of list.filter(one => !["form", "evolved"].includes(kindOf(fileOf(one))))) {
    entries.push({ name: each.name, value: ownStressRequirement(each, optionsFor(each), items), whole: Boolean(fileOf(each)?.stressWhole),
      item: each });
  }
  const valid = entries.filter(entry => Number.isFinite(entry.value));
  for (const entry of valid.filter(one => one.whole)) {
    const per = Number(fileOf(entry.item)?.stressLessPerTier) || 0;
    const rest = valid.filter(one => one !== entry);
    if (per && rest.length) {
      const top = Math.max(0, ...rest.flatMap(one => (one.item === form) ? [form, ...evolved] : [one.item])
        .map(each => tierRequirementOf(each, fileOf(each), items, form)));
      // 0 at the least: Autonomous Ultra Instinct's 12 less 14 beside Full Power on Ultra Instinct "Sign" takes nothing off the others.
      entry.value = Math.max(0, entry.value - per * top);
      entry.less = per * top;
    }
  }
  const halved = valid.filter(entry => !entry.whole || (valid.length === 1)).sort((a, b) => b.value - a.value);
  const whole = valid.filter(entry => entry.whole && (valid.length > 1));
  const parts = [];
  // The same, as label and what it adds - for the Transformation window's Stress Test list.
  const rows = [];
  const named = entry => `${entry.name}${options?.outgoing?.includes(entry.item?.id) ? ", still in use as you enter" : ""}${entry.highest ? ` (its highest Higher Scales, ${entry.highest})` : ""}`;
  let requirement = halved[0]?.value ?? 0;
  if (halved.length) {
    parts.push(`${halved[0].name} ${halved[0].value}`);
    rows.push({ label: named(halved[0]), value: halved[0].value, entered: halved[0].item === entered });
  }
  for (const other of halved.slice(1)) {
    requirement += Math.ceil(other.value / 2);
    parts.push(`half of ${other.name}'s ${other.value}`);
    rows.push({ label: `${named(other)} (half of ${other.value})`, value: Math.ceil(other.value / 2), entered: other.item === entered });
  }
  for (const other of whole) {
    requirement += other.value;
    parts.push(`${other.name}'s ${other.value} whole${other.less ? ` (less ${other.less})` : ""}`);
    rows.push({ label: `${named(other)}, whole${other.less ? ` (less ${other.less})` : ""}`, value: other.value, entered: other.item === entered });
  }
  if (!valid.length) requirement = NaN;
  return { requirement, parts, rows };
}

/**
 * Linked: "You cannot enter this Transformation if you cannot enter the listed Enhancement or do not have access to it" (the site's update,
 * 2026-12-17) - said, never refused: for each Enhancement in its brackets, why it cannot be entered - not had, its Tier of Power Requirement
 * above yours, its Prerequisite not met. [] where nothing stands in the way.
 */
export function linkedBlocked(actor, item) {
  const items = Array.from(actor?.items ?? []);
  const tier = Number(actor?.system?.tierOfPower) || 1;
  return aspectsOf(item, items).filter(aspect => aspect.id === "linked").flatMap(aspect => aspect.params).map(name => {
    const held = transformationItems(actor).find(each => (each.system?.transformationId === aspectId(name)) || (aspectId(each.name) === aspectId(name)));
    if (!held) return `${name}, which you do not have`;
    if (tierRequirementOf(held, fileOf(held), items) > tier) return `${held.name}, its Tier of Power Requirement above yours`;
    if (prerequisiteMet(actor, fileOf(held)?.prerequisites) === false) return `${held.name}, its Prerequisite not met`;
    return "";
  }).filter(Boolean);
}

/**
 * Entered: in use with what was chosen - Grade, Higher Scales, Prelude, Transcended - and what that puts by (inUseChanges). Null where
 * it may not be (an Evolved Stage in no Form).
 */
export async function enterTransformation(actor, item, { grade, scales, prelude, transcended, intoTier, beside, stageIds } = {}) {
  // Without the Transcendent Aspect, never Transcended - whatever it was last left at, with an Aspect it had then.
  if (item.system?.transcended && !aspectsOf(item, actor.items).some(aspect => aspect.id === "transcendent")) transcended = false;
  const changes = inUseChanges(Array.from(actor.items), item, true, { transcended, beside });
  if (!changes) return null;
  const own = { _id: item.id, "system.active": true };
  if (grade !== undefined) own["system.grade"] = Math.max(1, Number(grade) || 1);
  if (scales !== undefined) own["system.scales"] = Math.max(0, Number(scales) || 0);
  if (prelude !== undefined) own["system.prelude"] = Boolean(prelude);
  if (transcended !== undefined) own["system.transcended"] = Boolean(transcended);
  // Linked: "Upon entering this Form, you also enter the listed Enhancement in brackets ... If you were already using an Enhancement, you
  // leave that Enhancement to enter the listed Enhancement" - the one had of that name.
  const linked = aspectsOf(item, actor.items).filter(aspect => aspect.id === "linked").flatMap(aspect => aspect.params)
    .map(name => transformationItems(actor).find(each => (each.system?.transformationId === aspectId(name)) || (aspectId(each.name) === aspectId(name))))
    .filter(each => each && (each.id !== item.id) && (kindOf(fileOf(each)) === "enhancement"));
  for (const enhancement of linked) {
    if (enhancement.system?.active) continue;
    changes.push({ _id: enhancement.id, "system.active": true });
    const others = transformationItems(actor).filter(each => each.system?.active && (each.id !== enhancement.id)
      && (kindOf(fileOf(each)) === "enhancement") && !each.system?.transcended);
    // But what the Evolved Stages entered with it (`stageIds`) let it have beside that one.
    const stay = besideLinked(others, [item, ...(stageIds ?? []).map(id => actor.items.get(id)).filter(Boolean)], actor.items);
    for (const other of others) if (!stay.includes(other)) changes.push({ _id: other.id, "system.active": false });
  }
  // Left with one of these: what was used beside it only (`onlyAlongside`) - not where the one entered is that.
  const goes = () => changes.filter(change => change["system.active"] === false).map(change => change._id);
  for (const id of alongsideLeaving(actor, goes(), item.id)) {
    if (!changes.some(change => change._id === id)) changes.push({ _id: id, "system.active": false });
  }
  // And what was Linked to one of these.
  for (const id of linkedLeaving(actor, goes(), item)) {
    if (!changes.some(change => change._id === id)) changes.push({ _id: id, "system.active": false });
  }
  const leaving = changes.filter(change => change["system.active"] === false).map(change => actor.items.get(change._id)).filter(Boolean);
  await actor.updateEmbeddedDocuments("Item", [own, ...changes]);
  await releaseStates(actor);
  // Multiple per Stage: a lower Stage held twice - which one this inherits from, asked.
  await askInheritance(actor, actor.items.get(item.id));
  // What leaving those does - Exhausting, Fading - but into a higher Tier of Power Requirement, Exhausting's exception.
  for (const left of leaving) await leftTransformation(actor, left, { into: item, intoTier });
  // Bursting: "Upon entering this Transformation, destroy your Top Layer of Apparel" - as the Transformation Maneuver enters it (a tick on its
  // row destroys nothing). Its Apparel Bonus kept on its row (Style of Super Saiyan (4)'s).
  if (aspectsOf(actor.items.get(item.id), actor.items).some(aspect => aspect.id === "bursting")) await burstTopLayer(actor, actor.items.get(item.id));
  return actor.items.get(item.id);
}

/** The States `leavesStates:` names on its file or on a Trait of it, left with it - its row unticked on the sheet too. */
export async function leaveItsStates(actor, item) {
  const ownTraits = Array.from(actor.items ?? []).filter(each => each.system?.transformation === item.id)
    .map(each => getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? ""));
  const statesLeft = [fileOf(item)?.leavesStates, ...ownTraits.map(trait => trait?.leavesStates)]
    .flatMap(spec => String(spec ?? "").split(",")).map(each => each.trim().toLowerCase()).filter(Boolean);
  if (!statesLeft.some(key => (Number(actor.system.states?.[key]) || 0) > 0)) return;
  const { runVerbNamed } = await import("./effects/moments-runtime.mjs");
  for (const key of new Set(statesLeft)) if ((Number(actor.system.states?.[key]) || 0) > 0) await runVerbNamed(actor, "leaveState", [key]);
}

/**
 * Left - by the Revert Maneuver, a failed Stress Test, or another taking its place: what its Aspects do as it is left. Exhausting:
 * "Stress Exhaustion and Impediment until the end of your next turn" - not into one of a higher Tier of Power Requirement through the
 * Transformation Maneuver. Fading 1: not again this Encounter (said); Fading 2: access lost.
 */
export async function leftTransformation(actor, item, { into = null, intoTier = undefined, toNormal = false, unexhausted = false } = {}) {
  const items = Array.from(actor.items);
  const aspects = aspectsOf(item, items);
  const level = id => aspects.find(aspect => aspect.id === id)?.level ?? (aspects.some(aspect => aspect.id === id) ? 1 : 0);
  // Into a Form with Evolved Stages: the highest Tier of Power Requirement of them all (`intoTier`, enteringTier).
  const higher = into && ((Number.isFinite(intoTier) ? intoTier : tierRequirementOf(into, fileOf(into), items))
    > tierRequirementOf(item, fileOf(item), items));
  // Unlimited Power (4) left behind: Ki Points past the Maximum brought down to it.
  if ((actor.system.effects?.slots?.["ki.overMax"] !== true) && ((Number(actor.system.ki?.value) || 0) > (Number(actor.system.ki?.max) || 0))) {
    await actor.update({ "system.ki.value": Number(actor.system.ki?.max) || 0 });
  }
  if (level("exhausting") && !higher && !higherStageOf(into, item, items)) {
    const { untilNextTurnEnds } = await import("./durations.mjs");
    if (!unexhausted) await untilNextTurnEnds(actor, "stress-exhaustion", "Exhausting");
    await untilNextTurnEnds(actor, "impediment", "Exhausting");
    // "Upon gaining this Combat Condition, return to your Normal State": whatever else was in use - where it is left by itself (`toNormal`: the Revert
    // Maneuver, an effect), not for one being entered, nor where what leaves it says what stays (a failed Stress Test, No Energy).
    if (toNormal && !into && !unexhausted) await returnToNormal(actor);
    // Into another that is no exception to it: that one left too, once entered - but one with the Natural Aspect (the owner's, 2026-12-27).
    else if (into) EXHAUSTED_INTO.add(actor.uuid);
  }
  // Power and Payment: "After leaving this Transformation, gain the Drained Combat Condition and reduce your Life Points by 1/4 (rounded up)
  // of your Maximum Life Points" - owed by its Burst Limit (`paymentOnLeave`).
  const owed = Array.from(actor.getFlag?.("dbu-ttrpg", "paymentOnLeave") ?? []);
  if (owed.includes(item.system?.transformationId)) {
    await actor.setFlag("dbu-ttrpg", "paymentOnLeave", owed.filter(id => id !== item.system?.transformationId));
    const { setCondition } = await import("./conditions.mjs");
    await setCondition(actor, "drained", Math.max(1, Number(actor.system.conditions?.drained) || 0));
    const lost = Math.ceil((Number(actor.system.life?.max) || 0) / 4);
    await (await import("./chat.mjs")).payOwnLife(actor, lost);
    ui.notifications?.info(`${actor.name}: ${item.name} left - Drained, and ${lost} Life Points lost.`);
  }
  // A State entered "until you leave the <Line> Transformation Line" (`enterStateWhileLine` - Saiyan God (6)'s Blazing God): a level down as
  // the last Transformation of that Line in use is left - not into another Stage of it, nor while another of it is in use.
  const whileLine = Array.from(actor.getFlag?.("dbu-ttrpg", "statesWhileLine") ?? []);
  const lineLeft = lineOf(fileOf(item), items);
  if (lineLeft && whileLine.some(entry => entry.line === lineLeft)) {
    const stays = (into && (lineOf(fileOf(into), items) === lineLeft))
      || items.some(each => (each.type === TRANSFORMATION_TYPE) && (each.id !== item.id) && inUse(each) && (lineOf(fileOf(each), items) === lineLeft));
    if (!stays) {
      await actor.setFlag("dbu-ttrpg", "statesWhileLine", whileLine.filter(entry => entry.line !== lineLeft));
      const { lowerState } = await import("./conditions.mjs");
      for (const entry of whileLine.filter(each => each.line === lineLeft)) await lowerState(actor, entry.state, 1);
    }
  }
  // Life and Ki Points owed on leaving it (`lossOnLeave` - Completion of Ultra Instinct (2)): 1/N of each Maximum, never to the minimum.
  const losses = Array.from(actor.getFlag?.("dbu-ttrpg", "lossOnLeave") ?? []);
  const loss = losses.find(entry => entry.id === item.system?.transformationId);
  if (loss) {
    await actor.setFlag("dbu-ttrpg", "lossOnLeave", losses.filter(entry => entry !== loss));
    const part = Math.max(1, Number(loss.part) || 1);
    // "This cannot reduce your Life or Ki Points to their minimum value": 1 above it at the least - Ki's 0, Life's its minimum (0, or below
    // it where Life may go under 0); never raised by it.
    const lower = (value, lost, least) => Math.max(Math.min(value, least + 1), value - lost);
    const life = Number(actor.system.life?.value) || 0;
    const ki = Number(actor.system.ki?.value) || 0;
    // Life Points of one's own doing, as Power and Payment's (chat.mjs setOwnLife): Dead's half, the Apparel, Reduced Momentum.
    const { ownLifeLoss } = await import("./conditions.mjs");
    await (await import("./chat.mjs")).setOwnLife(actor, lower(life, ownLifeLoss(actor, Math.floor((Number(actor.system.life?.max) || 0) / part)), Number(actor.system.life?.min) || 0),
      { "system.ki.value": lower(ki, Math.floor((Number(actor.system.ki?.max) || 0) / part), 0) });
    ui.notifications?.info(`${actor.name}: ${item.name} left - Life and Ki Points down by 1/${part} of their Maximums.`);
  }
  // Conditions owed on leaving it (`conditionOnLeave`): gained, on their clock.
  const onLeave = Array.from(actor.getFlag?.("dbu-ttrpg", "conditionsOnLeave") ?? []);
  const due = onLeave.filter(entry => entry.id === item.system?.transformationId);
  if (due.length) {
    await actor.setFlag("dbu-ttrpg", "conditionsOnLeave", onLeave.filter(entry => !due.includes(entry)));
    const { runVerbNamed } = await import("./effects/moments-runtime.mjs");
    for (const entry of due) {
      await runVerbNamed(actor, "gain", [entry.key, entry.stacks]);
      if (entry.duration) await runVerbNamed(actor, "expires", [entry.key, entry.duration, entry.stacks]);
    }
    ui.notifications?.info(`${actor.name}: ${item.name} left - ${due.map(entry => `${entry.stacks} ${entry.key}`).join(", ")}.`);
  }
  // A State that lasts only while this one is used - `leavesStates:` on its file or on a Trait of it (Future Super Saiyan's Desperate Hero
  // "until ... you leave this Transformation"): left with it.
  await leaveItsStates(actor, item);
  // And one entered through a lower Stage's Trait this one had (Super Saiyan 2's Stand Against Evil): left where nothing in use has that Trait now.
  for (const owner of transformationItems(actor).filter(each => (each.id !== item.id) && higherStageOf(item, each, items) && !traitThrough(actor, each.id))) {
    const theirs = [fileOf(owner)?.leavesStates, ...Array.from(actor.items ?? []).filter(each => each.system?.transformation === owner.id)
      .map(each => getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.leavesStates)].flatMap(spec => String(spec ?? "").split(","))
      .map(each => each.trim().toLowerCase()).filter(key => key && ((Number(actor.system.states?.[key]) || 0) > 0));
    if (!theirs.length) continue;
    const { runVerbNamed } = await import("./effects/moments-runtime.mjs");
    for (const key of new Set(theirs)) await runVerbNamed(actor, "leaveState", [key]);
  }
  // A Resource had only while this one is used (`leavesResources:` on a Trait of it) - Focused Power: gone with it, its clocks too.
  const ownTraits = Array.from(actor.items ?? []).filter(each => each.system?.transformation === item.id)
    .map(each => getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? ""));
  const resourcesLeft = ownTraits.flatMap(trait => String(trait?.leavesResources ?? "").split(",")).map(each => each.trim().toLowerCase())
    .filter(key => key && ((Number(actor.system.resources?.[key]?.stacks) || 0) > 0));
  if (resourcesLeft.length) {
    const { replaceObject } = await import("./conditions.mjs");
    await actor.update({ "system.resources": replaceObject(Object.fromEntries(Object.entries(actor.system.resources ?? {})
      .filter(([key]) => !resourcesLeft.includes(key)))),
      "system.timed": (actor.system.timed ?? []).filter(entry => !((entry.kind === "resource") && resourcesLeft.includes(entry.key) && !entry.on)) },
    { dbuPowerKept: true });
  }
  // Left as another is entered: every Enhancement left with it (`leavesEnhancements:` - My Ultra Instinct (5): "If you leave this
  // Transformation, leave all Enhancements you are currently in") - a Form Linked to one left too (leaveTransformations) - but the one
  // entered and its Linked Enhancement, left and entered again (enhancementsLeftWith). Left otherwise, leaveTransformations has done it.
  if (into) {
    const ids = enhancementsLeftWith(actor.items, [item.id], into);
    if (ids.length) await leaveTransformations(actor, ids);
  }
  // Had only while this one is in use - Unsealed Instinct's "access to Autonomous Ultra Instinct while in the True Angel Transformation"
  // (`whileIn`, chat.mjs enterLinked): left with it, and taken back.
  for (const held of transformationItems(actor).filter(each => each.flags?.["dbu-ttrpg"]?.whileIn === item.id)) {
    if (held.system?.active) await leaveTransformations(actor, [held.id]);
    if (actor.items.has(held.id)) await removeTransformation(actor, held.id);
  }
  if (level("fading") >= 2) return removeTransformation(actor, item.id);
  if (level("fading") === 1) await item.update({ "system.choices": [...(item.system.choices ?? []).filter(entry => entry.key !== "fadedIn"),
    { key: "fadedIn", value: String(globalThis.game?.combat?.id ?? "none") }] });
}

/**
 * The Transformation in use a Trait's effects are had through, by its owner's id: its own - or, that one not in use, the higher Stage of its Line that
 * inherits its Traits (Super Saiyan 2's Golden Power). "" for neither.
 */
export function traitThrough(actor, ownerId) {
  const items = Array.from(actor?.items ?? []);
  const owner = items.find(each => each.id === ownerId);
  if (!owner) return "";
  const using = transformationsInUse(actor);
  if (using.some(each => each.id === ownerId)) return ownerId;
  return using.find(each => higherStageOf(each, owner, items))?.id ?? "";
}

/** The Transformations in use that have an Aspect - naming this State in its brackets, where it names any - among those given. */
export function aspectOwners(actor, id, state = "", among = null) {
  const items = Array.from(actor?.items ?? []);
  return transformationsInUse(actor).filter(item => !among || among.includes(item.id))
    .filter(item => aspectsOf(item, items).some(aspect => (aspect.id === id) && (!aspect.params.length || !state || aspect.params.some(param => aspectId(param) === state))))
    .map(item => item.id);
}

/**
 * What was entered, for the Triggered/Transform effects that answer it: those named, whatever came into use with them (a Linked Enhancement), and -
 * an Evolved Stage among them - the Form it is on, which it is, with more Traits ("If you use the Transformation Maneuver to enter an Evolved Stage
 * of Pure Form while in ... Pure Form ..., you may ignore the 1st effect of Erratic Majin", a Triggered/Transform of the Form's).
 */
export function enteredWith(actor, ids, before = []) {
  const now = transformationsInUse(actor).filter(item => kindOf(fileOf(item)) !== "awakening");
  const entered = new Set([...ids, ...now.map(item => item.id).filter(id => !before.includes(id))]);
  if (now.some(item => entered.has(item.id) && (kindOf(fileOf(item)) === "evolved"))) {
    const form = originalFormOf(now.filter(item => kindOf(fileOf(item)) !== "evolved"));
    if (form) entered.add(form.id);
  }
  return [...entered];
}

/**
 * The States had "until you leave this Transformation" (moments-runtime.mjs enterStateWhileIn) whose Transformation is in use no more: their clocks off
 * and what each added taken back - out of the State where nothing else has them in it. What went, for a Stress Test turned round to put back
 * (restoreStates).
 */
export async function releaseStates(actor) {
  const held = actor?.system?.timed ?? [];
  const using = new Set(transformationsInUse(actor).map(item => item.id));
  // Unleash Dormant Power's Stress Bonus, "until they leave that Transformation": gone with it, not kept for the next time it is entered.
  const lent = actor?.getFlag?.("dbu-ttrpg", "stressLent");
  if (lent?.through?.length && !lent.through.some(id => using.has(id))) await actor.update({ "flags.dbu-ttrpg.stressLent": null });
  const gone = held.filter(entry => (entry.kind === "state") && entry.transformation && !using.has(entry.transformation));
  if (!gone.length) return [];
  await actor.update({ "system.timed": held.filter(entry => !gone.includes(entry)) });
  const { lowerState, stateSumOf } = await import("./conditions.mjs");
  // "Ignore the 2nd effect of the Surging State" of the Transformation left: the State left with it is left so too, no longer in use as it is asked.
  const spared = gone.filter(entry => (entry.key === "surging") && ignoredWith(actor, entry.transformation, "surging 2"));
  if (spared.length && (stateSumOf(actor, "surging") <= gone.filter(entry => entry.key === "surging").reduce((sum, entry) => sum + Math.max(1, Number(entry.levels) || 1), 0))) {
    await actor.update({ "flags.dbu-ttrpg.surgingSpared": true });
  }
  for (const entry of gone) await lowerState(actor, entry.key, Math.max(1, Number(entry.levels) || 1));
  return gone.map(entry => ({ ...entry }));
}

/**
 * What a State lost past what its Transformations gave (`states`, releaseStates') as they were left - `leavesStates:` takes it whole, Explosive
 * Fury (5)'s Raging: each clock it had, then the levels with none. As restoreStates takes them, `takenWith` one of those left.
 */
export function statesTaken(before, now, states, itemId, lines = []) {
  // One had until a Line is left (`statesWhileLine`), gone with it: a level each, its mark with it.
  const byLine = (before?.lines ?? []).filter(entry => !lines.some(left => (left.line === entry.line) && (left.state === entry.state)));
  const out = byLine.map(entry => ({ kind: "state", key: entry.state, levels: 1, takenWith: itemId, whileLine: entry.line }));
  for (const [key, level] of Object.entries(before?.states ?? {})) {
    let gone = (Number(level) || 0) - (Number(now?.[key]) || 0)
      - [...states, ...byLine.map(entry => ({ key: entry.state }))].filter(entry => entry.key === key)
        .reduce((sum, entry) => sum + Math.max(1, Number(entry.levels) || 1), 0);
    for (const entry of (before.timed ?? []).filter(each => (each.kind === "state") && (each.key === key) && !each.transformation && !each.on)) {
      if (gone <= 0) break;
      const levels = Math.min(gone, Math.max(1, Number(entry.levels) || 1));
      out.push({ ...entry, levels, takenWith: itemId });
      gone -= levels;
    }
    if (gone > 0) out.push({ kind: "state", key, levels: gone, takenWith: itemId, noClock: true });
  }
  return out;
}

/** Those put back, with the Transformations they are had through (chat.mjs unsettleStress). */
export async function restoreStates(actor, entries) {
  const { raiseState, stateSumOf } = await import("./conditions.mjs");
  for (const entry of entries ?? []) {
    // As many levels as were taken - a State already in is raised one at a time otherwise.
    const added = await raiseState(actor, entry.key, stateSumOf(actor, entry.key) + Math.max(1, Number(entry.levels) || 1), { upTo: true });
    const { takenWith, noClock, whileLine, ...clock } = entry;
    if (added && whileLine) {
      await actor.setFlag("dbu-ttrpg", "statesWhileLine", [...Array.from(actor.getFlag?.("dbu-ttrpg", "statesWhileLine") ?? []), { state: entry.key, line: whileLine }]);
    }
    else if (added && !noClock) await actor.update({ "system.timed": [...(actor.system.timed ?? []), { ...clock, levels: added }] });
  }
}

/** The Forms and Enhancements in use beside one - an Awakening is not "used in conjunction" with it. */
function alongsideOf(actor, item) {
  return transformationsInUse(actor).filter(each => (each.id !== item?.id) && (kindOf(fileOf(each)) !== "awakening"));
}

/**
 * `onlyAlongside:` (Super Kaioken's Multiplied Power (3)): "If you would leave a Transformation used in conjunction with this Transformation,
 * leave this Transformation too" - those in use with it, kept, as one beside them is left. Not the one entered.
 */
function alongsideLeaving(actor, leavingIds, enteringId = null) {
  const leaving = new Set(leavingIds);
  if (!transformationItems(actor).some(each => leaving.has(each.id) && (kindOf(fileOf(each)) !== "awakening"))) return [];
  return transformationsInUse(actor).filter(each => fileOf(each)?.onlyAlongside && !leaving.has(each.id) && (each.id !== enteringId))
    .map(each => each.id);
}

/**
 * Leave Transformations - the Revert Maneuver's, a failed Stress Test's: put by, and what leaving each does. The States left with them (releaseStates).
 * `unexhausted`: "but they do not gain Stress Exhaustion" (Light Consumption (1)) - Exhausting's Impediment all the same.
 */
export async function leaveTransformations(actor, ids, { toNormal = false, unexhausted = false } = {}) {
  const leavingIds = new Set(ids);
  for (let size = -1; size !== leavingIds.size;) {
    size = leavingIds.size;
    // Linked: "If you have to leave the Linked Enhancement due to any effects, also leave this Transformation."
    for (const each of linkedTo(actor, leavingIds)) leavingIds.add(each.id);
    // One left that says so (`leavesEnhancements:` - My Ultra Instinct (5)), or an Evolved Stage put by with its Form: every Enhancement too.
    const going = [...leavingIds].map(id => actor.items.get(id)).filter(Boolean);
    const withThem = going.flatMap(left => (inUseChanges(Array.from(actor.items), left, false) ?? []).map(change => actor.items.get(change._id)));
    if ([...going, ...withThem].some(each => fileOf(each)?.leavesEnhancements)) {
      for (const each of transformationsInUse(actor)) if (kindOf(fileOf(each)) === "enhancement") leavingIds.add(each.id);
    }
  }
  for (const id of alongsideLeaving(actor, [...leavingIds])) leavingIds.add(id);
  ids = [...leavingIds];
  const items = ids.map(id => actor.items.get(id)).filter(Boolean);
  if (!items.length) return;
  const extra = items.flatMap(item => inUseChanges(Array.from(actor.items), item, false) ?? []);
  await actor.updateEmbeddedDocuments("Item", [...items.map(item => ({ _id: item.id, "system.active": false, "system.prelude": false })),
    ...extra]);
  const states = await releaseStates(actor);
  for (const item of items) await leftTransformation(actor, actor.items.get(item.id) ?? item, { toNormal, unexhausted });
  return states;
}

/**
 * Those in use one is to leave for No Energy: "If your Ki Points reach 0, you will instantly leave any Form or Enhancement you are in" - and
 * for those with the God Ki Aspect it "depends on your Divine Ki Points rather than your Ki Points". An Evolved Stage has its Original Form's
 * Aspects; what is Linked to one left is left with it (Ultra Instinct "Sign" and "Complete", with Autonomous Ultra Instinct).
 */
export function outOfEnergy(actor) {
  const empty = pool => (Number(actor?.system?.[pool]?.value) || 0) <= 0;
  const using = transformationsInUse(actor).filter(item => kindOf(fileOf(item)) !== "awakening");
  const out = new Set(using.filter(item => empty(aspectsWithOriginal(item, actor.items).some(aspect => aspect.id === "god-ki") ? "divineKi" : "ki"))
    .map(item => item.id));
  for (let size = -1; size !== out.size;) {
    size = out.size;
    for (const each of linkedTo(actor, out)) out.add(each.id);
  }
  return using.filter(item => out.has(item.id));
}

/** The Enhancements and Forms in use with the Light Dependent Aspect of their own. */
export function lightDependentInUse(actor) {
  return transformationsInUse(actor).filter(item => (kindOf(fileOf(item)) !== "awakening") && aspectsOf(item, actor.items).some(aspect => aspect.id === "light-dependent"));
}

/** Those in use Linked to one of these left ("If you have to leave the Linked Enhancement due to any effects, also leave this Transformation"). */
function linkedTo(actor, leaving) {
  const left = [...leaving].map(id => actor.items.get?.(id) ?? Array.from(actor.items ?? []).find(each => each.id === id)).filter(Boolean);
  return transformationsInUse(actor).filter(each => !leaving.has(each.id) && aspectsOf(each, actor.items).filter(aspect => aspect.id === "linked")
    .flatMap(aspect => aspect.params).map(aspectId).some(link => left.some(one => (one.system?.transformationId === link) || (aspectId(one.name) === link))));
}

/**
 * Another taking a Linked Enhancement's place is having to leave it (the owner's, 2026-12-23: from Ultra Instinct "Sign" and Autonomous Ultra
 * Instinct into Kaioken, Sign is left): what else goes as `item` is entered - with what each takes along, its Evolved Stages, what is used beside
 * it alone, the Enhancements one says it leaves (`leavesEnhancements:`). Never the one entered, nor the Form an Evolved Stage entered goes on.
 */
function linkedLeaving(actor, leavingIds, item) {
  const items = Array.from(actor.items ?? []);
  const stays = new Set([item.id, ...((kindOf(fileOf(item)) === "evolved") ? [originalFormOf(items.filter(each => each.id !== item.id))?.id] : [])].filter(Boolean));
  const leaving = new Set(leavingIds);
  const more = new Set();
  const go = id => { if (id && !stays.has(id) && !leaving.has(id)) { leaving.add(id); more.add(id); } };
  for (let size = -1; size !== more.size;) {
    size = more.size;
    for (const each of linkedTo(actor, leaving)) go(each.id);
    for (const each of [...more].map(id => items.find(one => one.id === id)).filter(Boolean)) {
      for (const change of inUseChanges(items, each, false) ?? []) go(change._id);
    }
    if ([...more].some(id => fileOf(items.find(one => one.id === id))?.leavesEnhancements)) {
      for (const each of transformationsInUse(actor)) if (kindOf(fileOf(each)) === "enhancement") go(each.id);
    }
    if (more.size) for (const id of alongsideLeaving(actor, [...leaving], item.id)) go(id);
  }
  return [...more];
}

/** Whether Fading 1 shut it for this Combat Encounter. */
export function fadedOut(item) {
  const faded = (item?.system?.choices ?? []).find(entry => entry.key === "fadedIn")?.value;
  return Boolean(faded) && (faded === String(globalThis.game?.combat?.id ?? "none"));
}

/** A Form's Stage 0: "despite being a Form and a Transformation, this is considered your Normal State" - none of a Form's usual rules. */
export function isNullStage(file) {
  return (kindOf(file) === "form") && (String(file?.stage ?? "") === "0");
}

/** In a Form for Ki Multiplier: a Form or an Evolved Stage in use - not a Null Stage, which has none of a Form's rules but its Traits. */
export function inAForm(actor) {
  return transformationsInUse(actor).some(item => {
    const file = fileOf(item);
    const kind = kindOf(file);
    return (kind === "evolved") || ((kind === "form") && (String(file?.stage ?? "") !== "0"));
  });
}

/** In a Form - not a Null Stage - an Evolved Stage or a Transcended Enhancement: `inFormOrTranscended`, and Transformation Boost's. */
export function inAFormOrTranscended(actor) {
  return inAForm(actor) || transformationsInUse(actor).some(item => (kindOf(fileOf(item)) === "enhancement") && Boolean(item.system?.transcended));
}

/**
 * The Tier of Power Requirement of the Form or Transcended Enhancement they are in, the highest of them - an Evolved Stage's too, not a Null Stage's
 * (the owner's, 2026-12-22); 0 in none. Gravity Acclimatization's, and the Power Threshold's (gravity.mjs).
 */
export function formTierOf(actor) {
  const items = Array.from(actor?.items ?? []);
  return Math.max(0, ...transformationsInUse(actor).filter(item => {
    const file = fileOf(item), kind = kindOf(file);
    return (kind === "evolved") || ((kind === "form") && !isNullStage(file)) || ((kind === "enhancement") && Boolean(item.system?.transcended));
  }).map(item => Number(tierRequirementOf(item, fileOf(item), items)) || 0));
}

/**
 * The most Higher Scales one may have: "a Higher Scale for each Tier of Power you exceed the original (before any modifications) Tier of
 * Power Requirement ... up to their level of the Scaling Aspect" (Scaling).
 */
export function mostScales(item, items = item?.parent?.items) {
  const most = mostScalesUnearned(item, items);
  // Earned Scaling (an Optional Rule, the owner's): "To gain a Higher Scale, you must be granted that through your ARC" - no more than the
  // Settings tab's Optional Rules list was set to (none set: none).
  return optionalRule("earnedScaling") ? Math.min(most, earnedScalesOf(item)) : most;
}

/** The Higher Scales granted it under Earned Scaling (the Transformation Item's flag `earnedScales`). */
export function earnedScalesOf(item) {
  return Math.max(0, Math.floor(Number(item?.flags?.["dbu-ttrpg"]?.earnedScales) || 0));
}

/** The most Higher Scales as Scaling alone says it - without Earned Scaling's grant. */
export function mostScalesUnearned(item, items = item?.parent?.items) {
  const found = aspectsOf(item, items).find(aspect => aspect.id === "scaling");
  const level = found ? (Number(found.level) || 1) : 0;
  // Its bonuses are worked out as the character is prepared, before its Tier of Power or even its Base Tier is: the Tier its Power Level
  // gives, the first time round (a world loaded) - an effect raising it counted from the next.
  const system = item?.parent?.system;
  const tier = Number(system?.tierOfPower) || Number(system?.baseTierOfPower)
    || Number(system?.constructor?.tierOfPowerFor?.(Number(system?.powerLevel) || 1)) || 1;
  const written = Number(/^(\d+)/.exec(writtenTier(item))?.[1]) || 0;
  return Math.max(0, Math.min(level, tier - written));
}

/**
 * The Higher Scales one counts with: those chosen as it was entered; a Form beneath an Evolved Stage in use, the most it may have - no
 * Higher Scales to choose there (Evolved Stages and Scaling: "applied atop the Transformation accounting for the Scaling Aspect"; the
 * owner's, 2026-12-11).
 */
export function scalesOf(item, items = item?.parent?.items) {
  const own = Math.max(0, Number(item?.system?.scales) || 0);
  if ((kindOf(fileOf(item)) !== "form") || !item?.system?.active) return own;
  const evolvedOn = Array.from(items ?? []).some(each => (each.type === TRANSFORMATION_TYPE) && (each.id !== item.id) && each.system?.active
    && (kindOf(fileOf(each)) === "evolved"));
  return evolvedOn ? mostScales(item, items) : own;
}

/** Its Tier of Power Requirement as its file writes it for its Grade - before Higher Scales, Prelude or an Original. */
function writtenTier(item, file = fileOf(item)) {
  return String(gradeRow(file, lettersOf(item, file).G).values.tier ?? file?.tier ?? "").trim();
}

/** Mastered - once or more, or Peaked ("cannot be Mastered, but counts as Mastered"). */
export function isMastered(item) {
  const file = fileOf(item);
  if (!file) return false;
  return parseAspects(file.aspects).some(aspect => aspect.id === "peaked") || ((Number(item.system?.mastery) || 0) >= 1);
}

/**
 * What Mastering it waits on, or "" (`masteryNeeds: <id>`, `masteryNeeds: <id> fully` - Secret of the Self-Centered (2)'s "To gain mastery of
 * Ultra Instinct "Sign", you must have mastered Autonomous Ultra Instinct"): said as its Mastery is raised, never refused.
 */
export function masteryUnmet(item, items = item?.parent?.items) {
  const [id, how] = String(fileOf(item)?.masteryNeeds ?? "").trim().split(/\s+/);
  if (!id) return "";
  const other = Array.from(items ?? []).find(each => (each.type === TRANSFORMATION_TYPE) && (each.system?.transformationId === id));
  const fully = how === "fully";
  if (other && (fully ? isFullyMastered(other) : isMastered(other))) return "";
  return `${fully ? "Fully Master" : "Master"} ${transformationFile(id)?.name ?? id} first`;
}

/** Fully Mastered: "each level of Difficult is an extra Mastery ... all of them is Fully Mastered" - or Peaked. Not the Transcendent Trait's. */
export function isFullyMastered(item) {
  const file = fileOf(item);
  if (!file) return false;
  const aspects = parseAspects(file.aspects);
  if (aspects.some(aspect => aspect.id === "peaked")) return true;
  const difficult = Number(aspects.find(aspect => aspect.id === "difficult")?.level) || 0;
  return (Number(item.system?.mastery) || 0) >= 1 + difficult;
}

/**
 * A Form's Form Type for one in use: its own - an Evolved Stage's "Transformation Type: Same as Original Form" (`subtype: same`) read off
 * the Form it is on.
 */
export function formTypeFor(item, items = item?.parent?.items) {
  const file = fileOf(item);
  // Pure Chaos (1): "Pure Form becomes a Legendary Form" - one of its Traits that applies (`formTypeBecomes:`).
  const becomes = ownTraitHeaders(item, items, "formTypeBecomes")[0];
  if (becomes) return String(becomes).trim().toLowerCase();
  const own = formTypeOf(file);
  if (own || (kindOf(file) !== "evolved")) return own;
  const on = originalFormOf(Array.from(items ?? []).filter(each => each.id !== item?.id));
  return on ? formTypeFor(on, items) : "";
}

/**
 * Its Aspects with its Original Form's, for an Evolved Stage ("it gains the Aspects of the Original Form ... except Prelude, Natural and
 * Scaling") - what asks whether "a Transformation with the Super Saiyan Form Aspect" is the one in use.
 */
export function aspectsWithOriginal(item, items = item?.parent?.items) {
  const own = aspectsOf(item, items);
  if (kindOf(fileOf(item)) !== "evolved") return own;
  const on = originalFormOf(Array.from(items ?? []).filter(each => each.id !== item?.id));
  const ids = new Set(own.map(aspect => aspect.id));
  const theirs = on ? aspectsOf(on, items).filter(aspect => !["prelude", "natural", "scaling"].includes(aspect.id) && !ids.has(aspect.id)) : [];
  return [...own, ...theirs];
}

/**
 * Why an Evolved Stage does not fit the Form it would go on - said, never refused (the user's): Unique to another Form ("only on the Form
 * listed in brackets, and its Variants"), "Original Form is Mastered", "Fully Mastered <Form>". "" where nothing is amiss.
 */
export function evolvedUnmet(item, items = item?.parent?.items, form = undefined) {
  const file = fileOf(item);
  if (kindOf(file) !== "evolved") return "";
  // `form`: the Form it would go on - the Transformation window's, one clicked and not yet entered.
  const on = form ?? originalFormOf(Array.from(items ?? []).filter(each => each.id !== item?.id));
  if (!on) return "it goes on the Form you are in, and you are in none";
  const onFile = fileOf(on);
  const said = [];
  if (!uniqueFits(file, onFile)) said.push(`Unique to ${uniqueFormOf(file)}`);
  // A Form no Evolved Stage goes on (`noEvolved` - Secret of the Self-Centered (3): "You cannot gain access to or enter an Evolved Stage with
  // this Transformation as the Original Form"), unless a Trait of it it has now lifts that (`liftsNoEvolved`: `noPinnacle`, one without the
  // Pinnacle Aspect - Understanding of Ultra Instinct (3); or that Evolved Stage's id). At Pinnacle LV2 "you can choose whether to apply the
  // Pinnacle Aspect or not when using the Transformation Maneuver to enter it": not applied, it is one without it (Full Power).
  if (onFile?.noEvolved) {
    const lifts = traitFilesFor(onFile).filter(trait => trait.liftsNoEvolved && ((Number(on.system?.mastery) || 0) >= (Number(trait.mastery) || 0)))
      .map(trait => String(trait.liftsNoEvolved).trim());
    const pinnacle = parseAspects(file.aspects).some(aspect => (aspect.id === "pinnacle") && ((Number(aspect.level) || 1) < 2));
    if (!lifts.some(lift => (lift === file.id) || ((lift === "noPinnacle") && !pinnacle))) said.push(`no Evolved Stage on ${on.name}`);
  }
  const prerequisites = String(file.prerequisites ?? "");
  if (/original form is mastered/i.test(prerequisites) && !isMastered(on)) said.push(`${on.name} is not Mastered`);
  // "Fully Mastered <Form>" of the one it is Unique to; "Original Form is (a) fully Mastered" of any. Not another's - "Fully Mastered Dark Ki".
  const fully = /original form is (?:a )?fully mastered/i.test(prerequisites) || (uniqueFormOf(file) && /fully mastered\s+[^,]+/i.test(prerequisites));
  if (fully && !isFullyMastered(on)) said.push(`${on.name} is not Fully Mastered`);
  said.push(...originalUnmet(prerequisites, on, onFile, items));
  return said.join("; ");
}

/**
 * What else a Prerequisite says of the Original Form: "Original Form is a fully Mastered Alternate Form", "has the Glowing Aspect", "does not possess
 * God Ki Aspect", "does not have a Battle Uniform", "is not Potential Unleashed", "not Restrained Form (or any of its variants)", "cannot be
 * Brilliant Evolution or any Stages of Metamorphosis" - each part not met, said.
 */
function originalUnmet(prerequisites, on, onFile, items) {
  const said = [];
  const type = /original form is (?:a )?(?:fully )?mastered (alternate|legendary) form/i.exec(prerequisites);
  if (type && (formTypeFor(on, items) !== type[1].toLowerCase())) said.push(`${on.name} is not ${/^a/i.test(type[1]) ? "an" : "a"} ${type[1]} Form`);
  const theirs = new Set(aspectsOf(on, items).map(aspect => aspect.id));
  // "Original Form (or an Evolved Stage applied to it) has ..." (Legendary's, Condensed Legend's): those of an Evolved Stage in use on it too.
  const has = /original form\s*(\(or an evolved stage applied to it\))?\s*has (?:the )?(.+?) aspect/i.exec(prerequisites);
  if (has) {
    const stages = has[1] ? Array.from(items ?? []).filter(each => (each.type === TRANSFORMATION_TYPE) && each.system?.active && (kindOf(fileOf(each)) === "evolved")) : [];
    if (![theirs, ...stages.map(each => new Set(aspectsOf(each, items).map(aspect => aspect.id)))].some(set => set.has(aspectId(has[2])))) {
      said.push(`${on.name} has not the ${has[2]} Aspect`);
    }
  }
  const lacks = /original form does not (?:have|possess) (?:the |a )?(.+?)(?: aspect)?(?:,|$)/i.exec(prerequisites);
  if (lacks && theirs.has(aspectId(lacks[1]))) said.push(`${on.name} has the ${lacks[1]} Aspect`);
  // By name - a Variant of it counts as it; "any Stages of <Line>" too.
  const barred = [/original form is not ([^,(]+)/i, /,\s*not ([^,(]+)/i, /original form cannot be ([^,(]+)/i].map(shape => shape.exec(prerequisites)?.[1])
    .filter(Boolean).flatMap(each => each.split(/\s+or\s+/i)).map(each => each.replace(/^any stages? of (?:the )?/i, "line:").trim());
  const names = [onFile?.id, onFile?.name, onFile?.variantOf].map(each => aspectId(String(each ?? ""))).filter(Boolean);
  for (const each of barred) {
    const line = each.startsWith("line:");
    if (line ? (lineOf(onFile, items) === aspectId(each.slice(5))) : names.includes(aspectId(each))) said.push(`not on ${line ? `the ${each.slice(5)} Line` : each}`);
  }
  return said;
}

// What the effects language asks of Transformations (conditions.mjs), through aside.mjs so that it imports nothing of them:
// - originalMastered / originalFullyMastered: [Acclimated] - "If the Original Form is Mastered (or Fully Mastered)" - the Form in use;
// - aspectInUse: one with that Aspect in use - an Evolved Stage with its Original's ("While in a Transformation with the Super Saiyan Form
//   Aspect").
useTransformationQuestion("hasForm", actor => transformationItems(actor).some(item => kindOf(fileOf(item)) === "form"));
useTransformationQuestion("originalMastered", actor => isMastered(originalFormOf(actor?.items)));
useTransformationQuestion("originalFullyMastered", actor => isFullyMastered(originalFormOf(actor?.items)));
// - inOriginalOf("$self"): "While in the Original Form for the Power of a God Evolved Stage" - the Original Form is the Form that Evolved Stage is applied on
//   top of (the owner's, 2026-12-23): the one they are in, where it meets what that Stage asks of it, and the Stage not in use yet.
useTransformationQuestion("inOriginalOf", (actor, id) => {
  const items = Array.from(actor?.items ?? []);
  const stage = items.find(each => (each.type === TRANSFORMATION_TYPE) && (each.system?.transformationId === id));
  const on = originalFormOf(items);
  return Boolean(stage && on && !inUse(stage) && !evolvedUnmet(stage, items, on));
});
// - suffersWeakening: "suffering from the effects of the Weakening Aspect" - one in use it halves now (weakened: not by Heartbeat).
useTransformationQuestion("suffersWeakening", actor => transformationsInUse(actor).some(item => weakened(item)));
useTransformationQuestion("aspectInUse", (actor, name) => transformationsInUse(actor)
  .some(item => aspectsWithOriginal(item, actor.items).some(aspect => aspect.id === aspectId(name))));

// - aspectHad: one had with that Aspect, in use or not ("If you have access to a Transformation with the ... Aspect").
useTransformationQuestion("aspectHad", (actor, name) => transformationItems(actor)
  .some(item => aspectsWithOriginal(item, actor.items).some(aspect => aspect.id === aspectId(name))));

// - aspectOnlyThrough: that Aspect in use through the Transformation of this Trait (its Item's id) and no other - "this Transformation loses the Armored
//   Aspect for the duration of that Attacking Maneuver" (Shining Evolution (3)) takes nothing where another in use has it.
useTransformationQuestion("aspectOnlyThrough", (actor, name, traitId) => {
  const owner = Array.from(actor?.items ?? []).find(each => each.id === traitId)?.system?.transformation;
  const having = transformationsInUse(actor).filter(item => aspectsOf(item, actor.items).some(aspect => aspect.id === aspectId(name)));
  return (having.length > 0) && having.every(item => item.id === owner);
});

/** Who left one with Exhausting for another it is suffered for: asked once that one is entered (chat.mjs postTransformation), and forgotten. */
const EXHAUSTED_INTO = new Set();
export const exhaustedEntering = actor => EXHAUSTED_INTO.delete(actor?.uuid);

/** Back to the Normal State (Stress Exhaustion ticked on the sheet): every Enhancement and Form left, but what stays through it - an Awakening, the Natural Aspect. */
export async function returnToNormal(actor) {
  const items = Array.from(actor?.items ?? []);
  const lost = transformationsInUse(actor).filter(item => (kindOf(fileOf(item)) !== "awakening") && !aspectsOf(item, items).some(aspect => aspect.id === "natural"));
  if (lost.length) await leaveTransformations(actor, lost.map(item => item.id));
}

/**
 * The Normal State: "not using an Enhancement or a Form" - a Null Stage "counts as your Normal State" (Restricted - Untransformed's).
 */
export function inNormalState(actor) {
  return !transformationsInUse(actor).some(item => {
    const file = fileOf(item);
    const kind = kindOf(file);
    return (kind === "enhancement") || (kind === "evolved") || ((kind === "form") && (String(file?.stage ?? "") !== "0"));
  });
}

/**
 * In the Transformation a Restricted - Transformation chose: "enhancement" or "form" (a Form not a Null Stage, which is the Normal State;
 * an Evolved Stage, which counts as its Original); "line:<line>", a Form of that Line or counted in it by an Aspect (countsInLine - Super Saiyan
 * Form's, for a Technique's Restricted - Transformation too: the owner's, 2026-12-22); or one by its id - a Variant of it counting as it
 * ("its name counts as the listed one's").
 */
export function inTransformationOf(actor, wanted) {
  const using = transformationsInUse(actor);
  const kinds = item => kindOf(fileOf(item));
  if (wanted === "enhancement") return using.some(item => kinds(item) === "enhancement");
  if (wanted === "form") return using.some(item => (kinds(item) === "evolved")
    || ((kinds(item) === "form") && (String(fileOf(item)?.stage ?? "") !== "0")));
  if (String(wanted).startsWith("line:")) {
    const line = String(wanted).slice(5);
    return using.some(item => (kinds(item) === "form") && countsInLine(fileOf(item), line, actor?.items));
  }
  // A Special Enhancement "is treated as its Initial Enhancement for all effects" (`initial:`) - Super Kaioken as Kaioken.
  return using.some(item => (item.system?.transformationId === wanted) || (String(fileOf(item)?.variantOf ?? "") === wanted)
    || (String(fileOf(item)?.initial ?? "") === wanted) || [].concat(fileOf(item)?.countsAs ?? []).includes(wanted));
}

/**
 * A Transformation Maneuver granted for one thing only (`into`) - Specialized Transformation (3)'s "to enter your Specialized
 * Transformation", Deep Red (6)'s "to enter the 6th Grade of Kaioken", True Power of the Saiyan Race (4)'s "a Transformation with the Super
 * Saiyan Form Aspect", Fake Moon's Blutz Wave: terms parted by spaces, every one to hold. A Transformation by its id or name, a Line
 * ("line:<line>") or "any" (one of them); "aspect:<id>"; "enhancement" / "form"; "noLong" (none with a level of Long Transformation). And what
 * the window holds it to: "grade:<n>" (that Grade), "gradeBelow:<n>" (a Grade lower than it - Deep Red (5)'s), "untranscended" (not
 * Transcended), "tierAtLeast:<n>" (a Tier of Power Requirement that high) and "not:<id>" (not that one; several, parted by commas) - an effect's "tierOfThis", resolveInto -, "keeps:<item id>" (said where entering it would leave that one - "can be used in conjunction with"). The Transformation window lists only what it may enter (transformation-window.mjs).
 */
export function intoTerms(spec) {
  const terms = { names: [], aspects: [], kind: "", noLong: false, grade: 0, gradeBelow: 0, untranscended: false, keeps: "", tier: 0, not: "",
    autoStress: false, lend: false };
  for (const term of String(spec ?? "").trim().split(/\s+/).filter(Boolean)) {
    const at = term.indexOf(":");
    const key = (at > 0) ? term.slice(0, at) : term;
    const value = (at > 0) ? term.slice(at + 1) : "";
    if (key === "aspect") terms.aspects.push(aspectId(value));
    else if (key === "grade") terms.grade = Math.max(1, Number(value) || 1);
    else if (key === "gradeBelow") terms.gradeBelow = Math.max(2, Number(value) || 2);
    else if (key === "tierAtLeast") terms.tier = Math.max(0, Number(value) || 0);
    else if (key === "not") terms.not = value;
    else if (key === "keeps") terms.keeps = value;
    else if ((term === "enhancement") || (term === "form")) terms.kind = term;
    else if (term === "noLong") terms.noLong = true;
    else if (term === "untranscended") terms.untranscended = true;
    // Deeper than Instinct (2): "You automatically succeed at the Stress Test for this Transformation Maneuver" (chat.mjs askTransformation);
    // "even if you do not have access to it" - the one named lent while it is in use (moments-runtime.mjs transformationOutOfSequence).
    else if (term === "autoStress") terms.autoStress = true;
    else if (term === "lend") terms.lend = true;
    else terms.names.push(term);
  }
  return terms;
}

/** Whether a Transformation of theirs is one such a Transformation Maneuver may enter (intoTerms). */
export function intoMatches(actor, item, spec) {
  const terms = (typeof spec === "string") ? intoTerms(spec) : spec;
  const file = fileOf(item);
  if (!terms || !file) return false;
  const items = actor?.items ?? [];
  if (terms.kind && (kindOf(file) !== terms.kind)) return false;
  if (terms.names.length && !terms.names.some(name => namesTransformation(name, file, items))) return false;
  if (terms.aspects.length && !terms.aspects.every(id => aspectsWithOriginal(item, items).some(aspect => aspect.id === id))) return false;
  if (terms.not && terms.not.split(",").includes(item.system?.transformationId)) return false;
  if (terms.tier && (tierRequirementOf(item, file, items) < terms.tier)) return false;
  if (terms.noLong && (longTransformationLevel(actor, item) > 0)) return false;
  return true;
}

/**
 * `lend` among the terms (Deeper than Instinct (2)): each Transformation named that they do not have, added - held only while it is in use
 * (`whileIn` its own id). The first so added, or null.
 */
export async function lendInto(actor, spec) {
  const terms = (typeof spec === "string") ? intoTerms(spec) : spec;
  if (!terms?.lend) return null;
  let first = null;
  for (const name of terms.names) {
    if (!transformationFile(name) || transformationItems(actor).some(each => each.system?.transformationId === name)) continue;
    const item = await addTransformation(actor, name);
    if (!item) continue;
    await item.update({ "flags.dbu-ttrpg.whileIn": item.id, "flags.dbu-ttrpg.lent": true });
    first ??= item;
  }
  return first;
}

/** Whether they have any it may enter - none, nothing offered. */
export function intoOpen(actor, spec) {
  return enterableItems(actor).some(item => intoMatches(actor, item, spec));
}

/**
 * Burst Recovery: "While in a Transcended Enhancement, or upon entering a Transcended Enhancement, if a Burst Limit Trait is triggered,
 * immediately regain Ki Points equal to 1/2 of your Maximum Ki Points" - rounded down.
 */
export async function burstRecovery(actor) {
  if (!transformationsInUse(actor).some(item => (kindOf(fileOf(item)) === "enhancement") && item.system?.transcended)) return 0;
  const ki = actor.system.ki ?? {}, held = Number(ki.value) || 0;
  const gain = Math.min(Math.floor((Number(ki.max) || 0) / 2), Math.max(0, (Number(ki.ceiling ?? ki.max) || 0) - held));
  if (gain <= 0) return 0;
  await actor.update({ "system.ki.value": held + gain });
  ui.notifications?.info(`${actor.name}: Burst Recovery - ${gain} Ki Points regained.`);
  if (typeof actor.getFlag === "function") await (await import("./chat.mjs")).answerFor(actor, "ki-regained", { regained: gain });
  return gain;
}

/** The one of these a character has, by its Transformation's id, or null. */
export function heldTransformation(actor, id) {
  return id ? (transformationItems(actor).find(item => item.system?.transformationId === id) ?? null) : null;
}

/**
 * An effect's `into` as it is offered: "This" the Transformation its Trait is of (a Variant's inherited Trait, its own); "keeps:entered" the
 * one the Moment entered (the transform Moment's `enteredId`). "This" with no Transformation behind it matches nothing.
 */
export function resolveInto(actor, spec, use = null, context = {}) {
  const trait = actor?.items?.get(use?.sourceId ?? "");
  const own = actor?.items?.get(trait?.system?.transformation ?? "");
  return String(spec ?? "").trim().split(/\s+/).filter(Boolean).map(term => {
    if (term === "tierOfThis") return own ? `tierAtLeast:${tierRequirementOf(own, fileOf(own), actor.items)} not:${own.system?.transformationId}` : "";
    if (/^this$/i.test(term)) return own?.system?.transformationId || "no-transformation";
    if (term === "keeps:entered") return context?.enteredId ? `keeps:${context.enteredId}` : "";
    return term;
  }).filter(Boolean).join(" ");
}

/**
 * The Transformation Line a Form is part of "for your effects": its own, or the one a Trait had puts it in - Emperor (2)'s "All of your
 * Forms with a Racial Requirement of Arcosian are considered to be a part of the Metamorphosis Transformation Line" (`formsOfRaceInLine:
 * <race> <line>`).
 */
export function lineOf(file, items = []) {
  const own = String(file?.line ?? "");
  if (own || (kindOf(file) !== "form")) return own;
  // Absolute Chaos (4): "Pure Form becomes part of the Pure Majin Transformation Line" (`addsToLine: Pure Form = pure-majin 1`).
  const added = lineAddedTo(file, items);
  if (added) return added.line;
  const race = aspectId(racialRequirementOf(file, items));
  for (const each of Array.from(items ?? [])) {
    if (!["racial", "talent"].includes(each.type)) continue;
    const [forRace, line] = String(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.formsOfRaceInLine ?? "").split(/\s+/);
    if (forRace && line && (aspectId(forRace) === race)) return line;
  }
  return "";
}

/** A Line, and its Stage there, a Trait had puts a Form in (`addsToLine: <Form> = <line> <stage>`) - or null. */
function lineAddedTo(file, items = []) {
  for (const each of Array.from(items ?? [])) {
    if (!["racial", "talent"].includes(each.type)) continue;
    const trait = getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    for (const entry of headerEntries(trait?.addsToLine)) {
      const named = namedEntry(entry);
      if (!named || !namesTransformation(named.target, file, [])) continue;
      const [line, stage] = named.rest.split(/\s+/);
      if (line) return { line: aspectId(line), stage: Number(stage) || 1 };
    }
  }
  return null;
}

/** Its Stage in its Line - a Trait's `addsToLine:` too. */
export function stageOf(file, items = []) {
  if (String(file?.stage ?? "") !== "") return Number(file.stage) || 0;
  return lineAddedTo(file, items)?.stage ?? 0;
}

/** The highest Tier of Power Requirement among those in use - 0 in none (Conserving Strength's "a Transformation with ... 4+"). */
export function topTierInUse(actor) {
  return Math.max(0, ...transformationsInUse(actor).filter(item => kindOf(fileOf(item)) !== "awakening")
    .map(item => tierRequirementOf(item, fileOf(item), actor?.items)));
}

/**
 * A Transformation deleted any way at all - its Traits with it, and what they gave: kept on no Item it no longer belongs to (a Factor
 * Trait's `grantsTransformation` going, the sidebar).
 */
/**
 * The Wild Cards switched on by its Traits (Wild and Wondrous (2): "gain access to that Wild Card until you leave this Transformation") -
 * the updates that switch them off, for one left. None for any other, nor while its Traits still apply (a higher Stage of its Line in
 * use inheriting them).
 */
export function wildCardsLeft(item, items = item?.parent?.items) {
  const list = Array.from(items ?? []);
  const traits = new Set(list.filter(each => (each.system?.transformation === item?.id) && (traitStanding(each, list) !== "in"))
    .map(each => each.id));
  return list.filter(each => each.flags?.["dbu-ttrpg"]?.wildCard && each.flags?.["dbu-ttrpg"]?.wildOn
    && traits.has(each.flags?.["dbu-ttrpg"]?.grantedBy)).map(each => ({ _id: each.id, "flags.dbu-ttrpg.wildOn": false }));
}

export function registerTransformationHooks() {
  // One left: the Wild Cards its Traits switched on, off (wildCardsLeft) - from the client that left it.
  Hooks.on("updateItem", async (item, changes, options, userId) => {
    if ((item.type !== TRANSFORMATION_TYPE) || !item.parent || (userId !== game.user.id)) return;
    if (foundry.utils.getProperty(changes, "system.active") !== false) return;
    const off = wildCardsLeft(item);
    if (off.length) await item.parent.updateEmbeddedDocuments("Item", off);
  });
  // Ki, or Divine Ki, at 0 in a Form or Enhancement: said to whoever plays them, from the client that brought it there (chat.mjs kiEmptied).
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (userId !== game.user.id) return;
    const emptied = ["system.ki.value", "system.divineKi.value"].some(path => foundry.utils.hasProperty(changes, path)
      && ((Number(foundry.utils.getProperty(changes, path)) || 0) <= 0));
    if (!emptied) return;
    (await import("./chat.mjs")).kiEmptied(actor);
  });
  Hooks.on("deleteItem", async (item, options, userId) => {
    if ((item.type !== TRANSFORMATION_TYPE) || !item.parent || (userId !== game.user.id)) return;
    const actor = item.parent;
    // The Awakening a Possessing Character holds them through gone (the Possess Maneuver's): the possession over (chat.mjs).
    const owner = (item.system?.choices ?? []).find(entry => entry?.key === "owner")?.value;
    if (owner && (actor.getFlag?.("dbu-ttrpg", "possessedBy")?.uuid === owner)) (await import("./chat.mjs")).releasePossession(actor);
    const traits = Array.from(actor.items).filter(each => each.system?.transformation === item.id).map(each => each.id);
    const given = Array.from(actor.items).filter(each => traits.includes(each.flags?.["dbu-ttrpg"]?.grantedBy)
      || (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)).map(each => each.id);
    const ids = [...traits, ...given].filter(id => actor.items.has(id));
    if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
  });
}

// More of what the effects language asks (conditions.mjs):
// - inTransformation(id): that one in use - a Variant of it counting (Tail Proficiency's "While in the Oozaru Transformation");
// - inFormOrTranscended: a Form - not a Null Stage - an Evolved Stage, or a Transcended Enhancement (Transformation Training's);
// - inEnhancement: an Enhancement not Transcended (Enhanced Fusion's "a non-Transcended Enhancement");
// - enhancementsAtLeast(n): that many Enhancements in use together (Enhanced Fusion's "2+ Enhancements");
// - transformedTierAtLeast(n): in one asking that Tier of Power or more (Conserving Strength's).
useTransformationQuestion("inTransformation", (actor, id) => inTransformationOf(actor, String(id ?? "")));
// The Lines one is of, for what offers them without importing any of this (technique.mjs).
useTransformationQuestion("linesFor", (actor, file) => linesFor(file, actor?.items));
useTransformationQuestion("inAForm", actor => inAForm(actor));
useTransformationQuestion("inFormOrTranscended", actor => inAFormOrTranscended(actor));
useTransformationQuestion("inEnhancement", actor => transformationsInUse(actor)
  .some(item => (kindOf(fileOf(item)) === "enhancement") && !item.system?.transcended));
useTransformationQuestion("enhancementsAtLeast", (actor, n) => transformationsInUse(actor)
  .filter(item => kindOf(fileOf(item)) === "enhancement").length >= (Number(n) || 0));
// - awakeningsNamed(words): the Awakenings had whose name holds those words, each once whatever its Stacks - a Fusion's left out not.
useTransformationQuestion("awakeningsNamed", (actor, words) => {
  const wanted = String(words ?? "").trim().toLowerCase();
  return !wanted ? 0 : transformationItems(actor).filter(item => (kindOf(fileOf(item)) === "awakening") && !fusionLeftOut(item)
    && (stacksOf(item) > 0) && String(fileOf(item)?.name ?? "").toLowerCase().includes(wanted)).length;
});
useTransformationQuestion("transformedTierAtLeast", (actor, n) => topTierInUse(actor) >= (Number(n) || 0));
// - racialBeside(race, self): another Form or Enhancement in use beside that one, of that Racial Requirement (Dark Saiya Power's).
useTransformationQuestion("racialBeside", (actor, race, self) => racialBeside(actor?.items, String(race ?? ""), String(self ?? "")));

/** Whether another Form, Enhancement or Evolved Stage in use than `self` has that Racial Requirement - an Evolved Stage its Original's. */
function racialBeside(items, race, self) {
  const wanted = aspectId(race);
  return transformationItems({ items }).filter(inUse).some(item => {
    const file = fileOf(item);
    if (!file || (item.system?.transformationId === self) || (kindOf(file) === "awakening")) return false;
    const own = (kindOf(file) === "evolved") ? fileOf(originalFormOf(items)) : file;
    return aspectId(racialRequirementOf(own, items)) === wanted;
  });
}

/** Whether a Trait had names this one, or its Line, as the one with no Stress Tests alone (`naturalForChosen:` - its choice). */
function narrativeFor(item, items) {
  const file = fileOf(item);
  return Array.from(items ?? []).some(each => {
    if (each.type !== "racial") return false;
    const trait = getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    if (!trait?.naturalForChosen) return false;
    const chosen = (each.system?.chosen ?? []).find(entry => entry?.key === trait.id)?.value ?? "";
    return Boolean(chosen) && ((chosen === file?.id) || (/^line:/.test(chosen) && countsInLine(file, chosen.slice(5), items)));
  });
}

/**
 * Fused Transformation: "Any Forms that are possessed by all Fused Characters are known as the 'Fused Form'" - the ids of those, read off
 * the Fusion's Fused Characters (system.fusion.fused); none where they cannot be read.
 */
export function fusedFormIds(actor) {
  const fused = Array.from(actor?.system?.fusion?.fused ?? []).map(entry => globalThis.fromUuidSync?.(entry?.uuid ?? "")).filter(Boolean);
  if (fused.length < 2) return [];
  const formsOf = each => new Set(transformationItems(each).filter(item => kindOf(fileOf(item)) === "form").map(item => item.system?.transformationId));
  const [first, ...rest] = fused.map(formsOf);
  return [...first].filter(id => rest.every(set => set.has(id)));
}
useTransformationQuestion("normalState", actor => inNormalState(actor));
// An Item given by a Transformation itself (a row's "@other:" choice - a Metamorphosis Stage's Evolution Traits): that one in use.
useTransformationQuestion("itemInUse", item => inUse(item));
// This is a Super Saiyan (3), Deeper into the Depths (3): a Trait of one in use, wholly in use (not by its [Permanent] effects alone), whose
// file says `superiorAsRaging: true`.
useTransformationQuestion("superiorAsRaging", actor => Array.from(actor?.items ?? []).some(each => (each.type === "racial") && each.system?.transformation
  // "If the Original Form is Mastered ... Treat the Superior State as the Raging State" (Golden Resurgence (1)): `if original mastered`.
  && (said => Boolean(said) && (!/^if /i.test(String(said)) || headerCondition(null, null, {}, String(said).slice(3), null, actor.items)))(
    getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.superiorAsRaging) && (traitStanding(each, actor.items) === "in")));

// - enteredKind(id, kind): the one just entered (the transform Moment's `enteredId`) a Form - an Evolved Stage counting - an Enhancement...
useTransformationQuestion("enteredKind", (actor, id, kind) => {
  const item = Array.from(actor?.items ?? []).find(each => each.id === String(id ?? ""));
  const of = kindOf(fileOf(item));
  // "Upon entering an Alternate Form or Empowered Form" (Rock the Dragon (3)): `type:<form type>` a Form of that Form Type; `id:<id>` that one.
  if (item && String(kind).startsWith("type:")) return ["form", "evolved"].includes(of) && (formTypeFor(item, actor.items) === String(kind).slice(5));
  if (item && String(kind).startsWith("id:")) return fileOf(item)?.id === String(kind).slice(3);
  if (item && String(kind).startsWith("aspect:")) {
    // An Evolved Stage has its Original Form's Aspects.
    const items = Array.from(actor.items);
    return [item, ...((of === "evolved") ? [originalFormOf(items.filter(each => each.id !== item.id))] : [])].filter(Boolean)
      .some(each => aspectsOf(each, items).some(aspect => aspect.id === aspectId(String(kind).slice(7))));
  }
  return Boolean(item) && ((of === kind) || ((kind === "form") && (of === "evolved")));
});
// - aspectLost(id): in one that has lost that Aspect - its own file has it, the Transformation as it stands not - by its Mastery or an
//   Acclimated effect (Self Control (1)'s "a Transformation that has lost the Rampaging Aspect due to Mastery or an Acclimated effect").
useTransformationQuestion("aspectLost", (actor, id) => transformationsInUse(actor).some(item => {
  const file = fileOf(item);
  const wanted = aspectId(id);
  const own = [...parseAspects(file?.aspects), ...gradeRow(file, lettersOf(item, file).G).aspects].some(aspect => aspect.id === wanted);
  return own && !aspectsOf(item, actor.items).some(aspect => aspect.id === wanted);
}));

/**
 * Specialized Transformation (2): "When making a Stress Test to enter your Specialized Transformation, or while in your Specialized
 * Transformation, roll twice and take the highest result" - a Talent had with `stressAdvantageForChosen:`, its choice (an id or "line:<id>")
 * this one, or one in use. Whether it does.
 */
export function stressAdvantage(actor, item) {
  const items = Array.from(actor?.items ?? []);
  const chosen = items.filter(each => ["talent", "racial"].includes(each.type)).flatMap(each => {
    const trait = getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    if (!trait?.stressAdvantageForChosen) return [];
    return [(each.system?.chosen ?? []).find(entry => entry?.key === trait.id)?.value ?? ""].filter(Boolean);
  });
  if (!chosen.length) return false;
  const names = each => chosen.some(target => namesTransformation(target, fileOf(each), items));
  return Boolean(item && names(item)) || transformationsInUse(actor).some(names);
}

/**
 * An Aspect given to one in use until it is left (`givenAspects` on its row): Bursting Transformation (3)'s "give that Transformation the
 * Bursting Aspect until you leave it". Bursting acts on entering: given as it is entered, it acts now.
 */
export async function giveAspectWhileIn(actor, item, aspect) {
  if (!actor || !item || !inUse(item)) return;
  const had = rowChoice(item, "givenAspects");
  const wanted = String(aspect ?? "").trim();
  if (!wanted || parseAspects(had).some(each => each.id === aspectId(wanted))) return;
  await setRowChoice(item, "givenAspects", [had, wanted].filter(Boolean).join(", "));
  const fresh = actor.items.get(item.id);
  if ((aspectId(wanted) === "bursting") && aspectsOf(fresh, actor.items).some(each => each.id === "bursting")) await burstTopLayer(actor, fresh);
}

// --- Choices on its row ----------------------------------------------------------------------------------------------------------

/**
 * What a Transformation asks to be chosen "upon gaining access" (Monster Form's Attribute, Aspect, Saves, Growth and Rampaging) - its file's
 * `choice1:` ... `choice9:`, each "key | Label | value=Label; value=Label" - with what its Item holds for each (`system.choices`), on its row.
 */
export function rowChoicesOf(item, file = fileOf(item)) {
  if (!file) return [];
  return Object.keys(file).filter(key => /^choice\d+$/.test(key)).sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)))
    .map(key => [].concat(file[key]).join(", ").split("|").map(part => part.trim()))
    .filter(([key]) => key)
    .map(([key, label = key, list = ""]) => {
      // "@other:evolution" - one of that group of Other Traits (Metamorphosis's Evolution Traits for a Stage), had while it is in use.
      const other = /^@other:/.test(list.trim()) ? list.trim().slice(7).trim() : "";
      return { key, label, other,
        options: other ? traitsOfKind("other", other).filter(trait => !trait.optionOf).sort((a, b) => a.name.localeCompare(b.name))
          .map(trait => ({ value: trait.id, label: trait.name }))
          : list.split(";").map(part => part.trim()).filter(Boolean).map(part => {
            const [value, shown] = part.split("=").map(each => each.trim());
            return { value, label: shown || value };
          }),
        chosen: rowChoice(item, key) };
    })
    // And one a Stack where its file asks (stackChoicesOf).
    .concat(stackChoicesOf(item, file), originalChoicesOf(item, file));
}

/**
 * `choicePerOriginal: God Maneuver` on an Evolved Stage - "Upon entering this Transformation with a fully Mastered Original Form for the first time (for that
 * Original Form), select a God Maneuver. You gain access to that God Maneuver while in this Evolved Stage with that Original Form" (Power of a God's (1)):
 * one choice for each Fully Mastered Form had that it may go on, a God Maneuver anybody may have. Written in its Traits' scripts as `$originalChoice` -
 * the one of the Form it is on now, the block left out where there is none.
 */
function originalChoicesOf(item, file) {
  const label = String(file?.choicePerOriginal ?? "").trim();
  if (!label || !item?.parent) return [];
  const items = Array.from(item.parent.items ?? []);
  const options = traitsOfKind("maneuvers").filter(each => each.godManeuver && !each.fromTrait && !each.ownTransformationOnly && !each.grantedOnly)
    .sort((a, b) => a.name.localeCompare(b.name)).map(each => ({ value: each.id, label: each.name }));
  return items.filter(each => (each.type === TRANSFORMATION_TYPE) && (kindOf(fileOf(each)) === "form") && isFullyMastered(each) && !evolvedUnmet(item, items, each))
    .map(each => { const key = `original-${each.system?.transformationId}`; return { key, label: `${label} (${each.name})`, options, chosen: rowChoice(item, key) }; });
}

/**
 * Its row's choices made on one of its Traits' pencil instead (`choicesOn: <Trait id>` - Monster Form's on Monstrous Ascension, the Trait
 * that asks for them; the user's, 2026-12-13): that Trait's Item of it, or null - none had yet, they stay on its row.
 */
export function choicesTraitItem(item, items = item?.parent?.items) {
  const id = String(fileOf(item)?.choicesOn ?? "").trim();
  if (!id) return null;
  return Array.from(items ?? []).find(each => (each.system?.transformation === item?.id) && (each.flags?.["dbu-ttrpg"]?.sourceId === id)) ?? null;
}

/** For a Trait's Item: the Transformation whose row's choices are made on it (choicesTraitItem), or null. */
export function choicesOwnerOf(trait, items = trait?.parent?.items) {
  const owner = Array.from(items ?? []).find(each => each.id === trait?.system?.transformation);
  return (owner && (choicesTraitItem(owner, items)?.id === trait.id)) ? owner : null;
}

// How many of them are still to choose, for the Trait's mark (racial.mjs unansweredOf asks it - no import there).
useTransformationQuestion("rowChoicesMissing", (trait, items) => (owner => owner ? rowChoicesOf(owner).filter(choice => !choice.chosen).length : 0)(
  choicesOwnerOf(trait, items)));

/**
 * A Transformation's Prerequisite, read where it can be (the user's, 2026-12-14: its "!" red where it is not met - a warning, nothing
 * refused): true met, false not, null where it cannot be told ("Can only be obtained through the Unify Maneuver", "Original Form is
 * Mastered"). Each part - parted by "," and "and" - must hold; one written "A or B" - or "A, or B" (Ultra Instinct "Sign"'s) - either. What is in
 * brackets is left out.
 */
export function prerequisiteMet(actor, text) {
  const written = String(text ?? "").replace(/\s*\([^)]*\)/g, "").replace(/,\s*or\s+/gi, " or ")
    // "Demon Race and/or Demon Clansmen Factor": either.
    .replace(/\s+and\/or\s+/gi, " or ")
    // "Force or Magic Score of 10+": the Score of either.
    .replace(/(\w+) or (\w+) Score of (\d+)\+/gi, "$1 Score of $3+ or $2 Score of $3+").trim();
  if (!written || /^(n\/a|none)$/i.test(written)) return true;
  let unknown = false;
  for (const part of written.split(/\s*,\s*|\s+and its\s+|\s+and\s+/i).filter(Boolean)) {
    const either = part.split(/\s+or\s+/i).map(each => prerequisiteClause(actor, each.trim()));
    if (either.some(each => each === true)) continue;
    if (either.every(each => each === false)) return false;
    unknown = true;
  }
  return unknown ? null : true;
}

/** One part of a Prerequisite (prerequisiteMet): true, false, or null where it cannot be told. */
function prerequisiteClause(actor, clause) {
  const items = Array.from(actor?.items ?? []);
  const low = value => String(value ?? "").trim().toLowerCase();
  // "Demon Clansmen" as "Demon Clansman": one and many of them, the same name.
  const slug = value => low(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").replace(/(^|[a-z])men$/, "$1man");
  // Had by name - an Item's, its file's - or not: false only where something of that name exists to be had.
  // A Variant's among them: "their name counts as that Transformation's name for any effects and prerequisites" (Variant) - Ancestral Super
  // Saiyan, Fully Mastered, is a Fully Mastered Super Saiyan 1 (Full Power Super Saiyan's); a Variant of a Variant too.
  const transformationsNamed = name => items.filter(item => {
    if (item.type !== TRANSFORMATION_TYPE) return false;
    const names = [item.name];
    for (let file = fileOf(item), depth = 0; file && (depth < 5); file = file.variantOf ? transformationFile(file.variantOf) : null, depth++) names.push(file.name);
    return names.some(each => low(each) === low(name));
  });
  const byName = name => {
    const wanted = low(name);
    // A Racial Factor by its name alone - "Demon Clansman" (Power of a Demon God's).
    if (items.some(item => (item.system?.factor && (slug(item.system.factor) === slug(name))) || (low(item.name) === wanted) || (low(getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.name) === wanted))
      || transformationsNamed(name).length) return true;
    return allTraits().some(trait => low(trait.name) === wanted) ? false : null;
  };
  let match;
  if (/^this character is an adversary$/i.test(clause)) return actor?.type === "adversary";
  if (/^you are not a minion$/i.test(clause)) return actor?.type !== "minion";
  if (/^(can only be obtained|(?:the )?original form|access to the god ki|not |possesses no effects)/i.test(clause) || /advancement$/i.test(clause)) return null;
  // "Insight Score of 10+" (Path of Control); "2 stacks of Unlocked Potential" (Awakened Potential); "access to the Full Power Evolved Stage for the
  // Original Form" (Over Full Power).
  if ((match = /^(\w+) score of (\d+)\+$/i.exec(clause))) {
    const attribute = actor?.system?.attributes?.[low(match[1])];
    return attribute ? ((Number(attribute.score) || 0) >= Number(match[2])) : null;
  }
  if ((match = /^(\d+) stacks of (?:the )?(.+?)(?: awakening)?$/i.exec(clause))) {
    return transformationsNamed(match[2]).some(held => stacksOf(held) >= Number(match[1]));
  }
  if ((match = /^access to (?:the )?(.+?) evolved stage(?: for the original form)?$/i.exec(clause))) return byName(match[1]);
  if ((match = /^(\d+)\+ skill ranks in (?:the )?(.+?)(?: skill)?$/i.exec(clause))) {
    const skill = Object.values(actor?.system?.skills ?? {}).find(each => low(each?.label) === low(match[2]));
    return skill ? ((Number(skill.ranks) || 0) >= Number(match[1])) : null;
  }
  if ((match = /^you possess (\d+)\+ stacks of (?:the )?(.+?)(?: awakening)?$/i.exec(clause))) {
    return transformationsNamed(match[2]).some(held => stacksOf(held) >= Number(match[1]));
  }
  // Any of an Aspect, none named: "Fully Mastered a Transformation with the God Ki Aspect" (Ultra Instinct "Sign"), "Transformation with the God Ki
  // Aspect" (Divine Acclimation) - one had, with the Aspect as it stands now.
  if ((match = /^(?:(fully mastered|mastered) )?(?:an? |any )?transformation with the (.+?) aspect$/i.exec(clause))) {
    const [, mastered, aspect] = match;
    const enough = !mastered ? () => true : /^fully/i.test(mastered) ? isFullyMastered : isMastered;
    return items.some(item => (item.type === TRANSFORMATION_TYPE) && enough(item) && aspectsOf(item, items).some(each => each.id === slug(aspect)));
  }
  if ((match = /^(fully )?mastered (.+)$/i.exec(clause))) {
    return transformationsNamed(match[2]).some(match[1] ? isFullyMastered : isMastered);
  }
  if ((match = /^(.+?) race$/i.exec(clause))) return slug(actor?.system?.race) === slug(match[1]);
  if ((match = /^(.+?) subrace$/i.exec(clause))) return slug(actor?.system?.subrace) === slug(match[1]);
  if ((match = /^(.+?) factor$/i.exec(clause))) return items.some(item => slug(item.system?.factor) === slug(match[1]));
  // "Half-Saiyan Factor Trait": the Factor's own Trait, where it is the Factor that is named - else a Trait's name, below (Shinjin-Raised).
  if ((match = /^(.+?) factor trait$/i.exec(clause)) && items.some(item => slug(item.system?.factor) === slug(match[1]))) return true;
  if ((match = /^(?:have )?access to (?:the )?(.+?)(?: unique ability| enhancement| transformation| form| awakening)?$/i.exec(clause))) return byName(match[1]);
  if ((match = /^(.+?) (?:talent|racial trait|factor trait|mutation trait|trait|(?:lesser |greater |super )?awakenings?|unique ability)$/i.exec(clause))) {
    return byName(match[1]);
  }
  return byName(clause);
}

/** One of its row's choices, or "". */
export function rowChoice(item, key) {
  return String((item?.system?.choices ?? []).find(entry => entry?.key === `choice:${key}`)?.value ?? "");
}

/**
 * One of its row's choices set (an empty value takes it off). One of Other Traits: that Trait given, the one before taken away; and one
 * of a Transformation in use, what it replaces while in use put right (syncWhileIn).
 */
export async function setRowChoice(item, key, value) {
  // Taken away as it is left: no row any more.
  if (item?.parent?.items?.has?.(item.id) === false) return null;
  const choices = (item.system.choices ?? []).filter(entry => entry?.key !== `choice:${key}`);
  if (value) choices.push({ key: `choice:${key}`, value: String(value) });
  const done = await item.update({ "system.choices": choices });
  const choice = rowChoicesOf(item).find(each => each.key === key);
  if (choice?.other && item.parent) await rowTraitChosen(item, key, value);
  if (choice && item.parent && inUse(item)) await syncWhileIn(item.parent);
  return done;
}

/**
 * An Other Trait chosen on a Transformation's row ("@other:<group>" - Metamorphosis's S Evolution Traits "to possess while in that Stage"):
 * a Racial Trait Item given by the Transformation (`grantedBy`, `rowChoice`), set aside while it is not in use (aside.mjs) and gone with
 * it; the one chosen before for that choice taken away.
 */
async function rowTraitChosen(item, key, value) {
  const actor = item.parent;
  const before = Array.from(actor.items).filter(each => (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)
    && (each.flags["dbu-ttrpg"].rowChoice === key)).map(each => each.id);
  if (before.length) await actor.deleteEmbeddedDocuments("Item", before);
  const trait = value ? getTrait(value) : null;
  if (!trait) return;
  const { addRacialTrait } = await import("./racial.mjs");
  const given = await addRacialTrait(actor, trait, { grantedBy: item.id });
  if (given) await given.setFlag("dbu-ttrpg", "rowChoice", key);
}

/**
 * A Transformation's own script (its file's, after its `---`), run while it is in use (registry.mjs) - Metamorphosis's per-Stage Size -
 * with its row's choices and its G, Z, S and M written in. "" where it has none.
 */
export function inUseScript(item) {
  const file = fileOf(item);
  const script = String(file?.script ?? "");
  if (!/^\s*\[/m.test(script)) return "";
  const letters = lettersOf(item, file);
  return rowWritten(item, file, script).replace(/\$([GZSM])\b/g, (all, letter) => String(letters[letter] ?? 0)).trim();
}

/**
 * What a Transformation in use replaces while it is - Metamorphosis's "for each Stage ... make a choice for the Tail Attack Maneuver to
 * replace the choice you made upon gaining access to the Maneuver while in that Stage" and "a choice for the Option effect of Survivor to
 * replace your Option while in that Stage":
 *   optionWhileIn: survivor = $row.survivor     that Racial Trait's Option
 *   tailWhileIn: $row.tail                      the Tail Attack Maneuver's choice
 * Put in place as one comes into use, what was had before kept on the Item (`heldOption`, `heldTail`) and put back when none in use
 * replaces it any more. An Evolved Stage has none of its own: its Original Form's, in use beneath it, stand (the addendum's). One at a
 * time per character, in order.
 */
const syncing = new WeakMap();
export function syncWhileIn(actor) {
  if (!actor) return Promise.resolve();
  const run = (syncing.get(actor) ?? Promise.resolve()).then(() => syncNow(actor)).catch(error => console.error(error));
  syncing.set(actor, run);
  return run;
}

/** What each Transformation in use asks to replace: { options: Map(trait id -> Option id), tail: variant or "" }. */
export function whileInWanted(actor) {
  const options = new Map();
  let tail = "";
  for (const item of transformationsInUse(actor)) {
    const file = fileOf(item);
    for (const entry of headerEntries(file?.optionWhileIn)) {
      const [trait, value] = rowWritten(item, file, entry).split("=").map(part => part.trim());
      if (trait && value && (value !== "0") && !options.has(trait)) options.set(trait, value);
    }
    const variant = file?.tailWhileIn ? rowWritten(item, file, String(file.tailWhileIn)).trim() : "";
    if (variant && (variant !== "0") && !tail) tail = variant;
  }
  return { options, tail };
}

async function syncNow(actor) {
  const { options, tail } = whileInWanted(actor);
  const { changeRacialOption, racialOptionOf } = await import("./racial.mjs");
  for (const racial of Array.from(actor.items).filter(each => each.type === "racial")) {
    const flags = racial.flags?.["dbu-ttrpg"] ?? {};
    const held = flags.heldOption;
    const now = racialOptionOf(racial);
    const wanted = options.get(flags.sourceId ?? "");
    if (wanted) {
      if (wanted === now) continue;
      if (held === undefined) await racial.setFlag("dbu-ttrpg", "heldOption", now);
      await changeRacialOption(racial, wanted, now);
    }
    else if (held !== undefined) {
      if (held && (held !== now)) await changeRacialOption(racial, held, now);
      await racial.unsetFlag("dbu-ttrpg", "heldOption");
    }
  }
  for (const maneuver of Array.from(actor.items).filter(each => (each.type === "maneuver") && each.system?.tailAttack)) {
    const held = maneuver.flags?.["dbu-ttrpg"]?.heldTail;
    const now = String(maneuver.system.tailVariant ?? "");
    if (tail) {
      if (tail === now) continue;
      await maneuver.update({ "system.tailVariant": tail, ...((held === undefined) ? { "flags.dbu-ttrpg.heldTail": now } : {}) });
    }
    else if (held !== undefined) {
      await maneuver.update({ "system.tailVariant": String(held), ...unset("flags.dbu-ttrpg.heldTail") });
    }
  }
}

/**
 * Its row's choices written into a text: $row.<key> its value, $label.<key> its label, $is.<key>.<value> 1 where that one is chosen and 0
 * where not. One not chosen: nothing. $count.<key>.<value>: of a choice each Stack makes (stackChoicesOf), how many chose that one.
 */
function rowWritten(item, file, text) {
  if (!String(text ?? "").includes("$")) return String(text ?? "");
  const choices = rowChoicesOf(item, file);
  const of = key => choices.find(choice => choice.key === key);
  return String(text)
    .replace(/\$count\.([\w]+)\.([\w-]+)/g, (all, key, value) => String(choices.filter(choice => (choice.chosen === value)
      && choice.key.startsWith(key) && /^\d+$/.test(choice.key.slice(key.length))).length))
    .replace(/\$is\.([\w]+)\.([\w-]+)/g, (all, key, value) => (rowChoice(item, key) === value) ? "1" : "0")
    .replace(/\$label\.([\w]+)/g, (all, key) => (choice => choice?.options.find(option => option.value === choice.chosen)?.label ?? "")(of(key)))
    .replace(/\$row\.([\w]+)/g, (all, key) => rowChoice(item, key) || "0");
}

/**
 * The Aspects its row's choices give it (`aspectsChosen:` - "$label.aspect; Enhanced Save ($label.save1/$label.save2); Growth (LV$row.growth)")
 * - one whose choice is not made yet left out.
 */
function chosenAspects(item, file) {
  return headerEntries(file?.aspectsChosen).map(entry => rowWritten(item, file, entry).trim())
    .filter(entry => entry && !/\(\s*LV\s*\)/i.test(entry))
    .map(entry => entry.replace(/\(\s*\/\s*/, "(").replace(/\s*\/\s*\)/, ")").replace(/\(\s*\)/, "").trim())
    .filter(entry => entry && !/^(enhanced save)$/i.test(entry))
    .flatMap(entry => parseAspects(entry));
}

/**
 * An Aspect ignored "until the start of your next turn" by a roll made at the start of this one (`ignoredAspects` - rollToIgnoreAspect, Self
 * Control (2)): held from that turn of that Combat Round to the start of this character's turn in the next.
 */
export function aspectIgnoredForNow(actor, id) {
  const held = actor?.getFlag?.("dbu-ttrpg", "ignoredAspects")?.[aspectId(id)];
  const combat = globalThis.game?.combat;
  if (!held || !combat || (held.combat !== combat.id)) return false;
  const round = Number(combat.round) || 0;
  return (round === held.round) || ((round === held.round + 1) && ((Number(combat.turn) || 0) < held.turn));
}

/** The Transformations in use with that Aspect. */
function withAspect(actor, id) {
  const items = Array.from(actor?.items ?? []);
  return transformationsInUse(actor).filter(item => aspectsOf(item, items).some(aspect => aspect.id === aspectId(id)));
}

/** Mastered for an Aspect's sake: itself, or - "in the case of an Evolved Stage" - its Original Form. */
function masteredFor(actor, item) {
  return (kindOf(fileOf(item)) === "evolved") ? isMastered(originalFormOf(actor?.items)) : isMastered(item);
}
useTransformationQuestion("aspectMastered", (actor, id) => withAspect(actor, id).some(item => masteredFor(actor, item)));

/** "You may choose to ignore this effect upon entering a Transformation with this Aspect" (Bulky): kept on its row while it is in use - ignored
 * where every one in use with it is so. */
function aspectIgnoredHere(actor, id) {
  const having = withAspect(actor, id);
  return having.length > 0 && having.every(item => rowChoice(item, "ignoredHere").split(",").includes(aspectId(id)));
}

export async function ignoreAspectHere(actor, id, enteredIds = null) {
  for (const item of withAspect(actor, id).filter(each => (!enteredIds || enteredIds.includes(each.id)) && masteredFor(actor, each))) {
    await setRowChoice(item, "ignoredHere", [...new Set([...rowChoice(item, "ignoredHere").split(",").filter(Boolean), aspectId(id)])].join(","));
  }
}

// A Trait or Talent had whose effects say to "Ignore the effects of the <Aspect>" (`ignoresAspect:` - Controlled Monster's Rampaging,
// Overtaken's): its Aspect's own file asks (ignoresAspect).
useTransformationQuestion("ignoresAspect", (actor, id) => aspectIgnoredForNow(actor, id) || aspectIgnoredHere(actor, id) || Array.from(actor?.items ?? []).some(each => {
  if (!["racial", "talent"].includes(each.type)) return false;
  const trait = getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  if (!trait?.ignoresAspect) return false;
  if (each.system?.transformation && (traitStanding(each, actor.items) !== "in")) return false;
  // "If the Original Form is fully Mastered, ignore the effects of the Rampaging Aspect" (Rampant Beast (1)): "Rampaging if original fully mastered".
  const owner = actor.items.get?.(each.system?.transformation ?? "") ?? null;
  return headerEntries(trait.ignoresAspect).some(entry => {
    const [said, when = ""] = entry.split(/\s+if\s+/i);
    return said.split(",").map(aspectId).includes(aspectId(id)) && (!when || headerCondition(owner, fileOf(owner), {}, when));
  });
}));
// Whether one of that Transformation's own Traits ignores it, in use or just left (`surging 2` - releaseStates).
function ignoredWith(actor, itemId, wanted) {
  const owner = actor?.items?.get?.(itemId) ?? null;
  return Boolean(owner) && Array.from(actor.items).some(each => (each.type === "racial") && (each.system?.transformation === itemId)
    && headerEntries(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.ignoresState).some(entry => {
      const [said, when = ""] = entry.split(/\s+if\s+/i);
      return said.split(",").some(one => one.trim().toLowerCase() === wanted) && (!when || headerCondition(owner, fileOf(owner), {}, when));
    }));
}
// "Ignore the 2nd effect of the Surging State", "Ignore the effects of the Impaired Combat Condition" - `ignoresState: surging 2, berserk 1`,
// `ignoresCondition: impaired` on a Trait or Talent that applies (a Trait's [Acclimated] part: "... if original mastered"): the State's and the
// Condition's own script asks.
function ignoredBy(actor, key, wanted) {
  return Array.from(actor?.items ?? []).some(each => {
    if (!["racial", "talent"].includes(each.type)) return false;
    const trait = getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    if (!trait?.[key] || (each.system?.transformation && (traitStanding(each, actor.items) !== "in"))) return false;
    const owner = actor.items.get?.(each.system?.transformation ?? "") ?? null;
    return headerEntries(trait[key]).some(entry => {
      const [said, when = ""] = entry.split(/\s+if\s+/i);
      return said.split(",").some(one => one.trim().toLowerCase() === wanted) && (!when || headerCondition(owner, fileOf(owner), {}, when));
    });
  });
}
useTransformationQuestion("ignoresState", (actor, id, effect) => ignoredBy(actor, "ignoresState", `${id} ${effect}`));
useTransformationQuestion("ignoresCondition", (actor, id) => ignoredBy(actor, "ignoresCondition", id));
// An effect of a Trait's own it ignores for now - "ignore ... the 4th effect of Controlled Dark Ki" (`ownIgnored: 4 if original fully mastered`): what
// it says of another's Keywords is not so then (racial.mjs keywordChangesOf).
useTransformationQuestion("ownIgnored", (item, number, items) => {
  const owner = Array.from(items ?? []).find(each => each.id === item?.system?.transformation) ?? null;
  return headerEntries(getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.ownIgnored).some(entry => {
    const [said, when = ""] = entry.split(/\s+if\s+/i);
    return said.split(",").some(one => Number(one) === Number(number)) && (!when || headerCondition(owner, fileOf(owner), {}, when, null, items));
  });
});
// A Trait given by a Transformation Trait "while you are in this Transformation" (Monstrous Ascension's Monstrous and Bestial Traits):
// whether that one applies wholly now.
useTransformationQuestion("traitApplies", (giver, items) => traitStanding(giver, items) === "in");

// --- Aspects about Apparel: Bursting, Absorbed Apparel, Battle Uniform ---------------------------------------------------------

/** Whether a piece of Apparel has the Free Flowing Quality: "not destroyed by the effects of the Bursting Aspect ... nor replaced by a Battle Uniform". */
function freeFlowing(piece) {
  return (piece?.system?.crafted?.qualities ?? []).some(quality => quality?.id === "free-flowing");
}

/** A piece's Apparel Bonus now. */
async function apparelBonusOfPiece(piece, actor) {
  const { craftedReading } = await import("./gear.mjs");
  return Number(craftedReading(piece?.system?.crafted, { getTrait, difficulties: {}, data: actor?.system ?? null, baseTier: actor?.system?.baseTierOfPower ?? 1 })?.bonus) || 0;
}

/** Bursting: the Top Layer destroyed - not Free Flowing - its Apparel Bonus kept on the row. Said. */
async function burstTopLayer(actor, item) {
  const { topLayerPiece, brokenChanges } = await import("./gear.mjs");
  const top = topLayerPiece(Array.from(actor.items ?? []));
  if (!top || freeFlowing(top)) return;
  const bonus = await apparelBonusOfPiece(top, actor);
  await actor.updateEmbeddedDocuments("Item", [{ _id: top.id, ...brokenChanges(top, getTrait), "system.equipped": false, "system.layer": "" }]);
  await setRowChoice(item, "burstBonus", bonus);
  ui.notifications.info(`${item.name}: Bursting - ${top.name} destroyed (Apparel Bonus ${bonus}).`);
  // What answers a piece of Apparel destroyed through the Bursting Aspect - Bursting Transformation (2)'s.
  await (await import("./chat.mjs")).answerFor(actor, "apparel-burst", { pieceName: top.name });
}

/** The Apparel worn that a Transformation sets aside: equipped, not Integrated, not Natural Armor - and for a Battle Uniform, not Free Flowing. */
function wornApparel(actor, { uniform = false } = {}) {
  return Array.from(actor.items ?? []).filter(piece => (piece.type === "gear") && (piece.system?.itemType === "apparel") && piece.system?.equipped
    && !piece.system?.integrated && !piece.flags?.["dbu-ttrpg"]?.battleUniformOf && !piece.flags?.["dbu-ttrpg"]?.naturalArmor
    && !(uniform && freeFlowing(piece)));
}

/**
 * Its Battle Uniform's line (`battleUniform:`) - "the same as that of Formation" (`battleUniform: as formation` - Inherited Love (4)) that one's - as the Traits
 * its Transformation has and that apply, in use or not, leave it: `battleUniformGrade: 5`, `battleUniformAdds: resolute-belief` (Faith in Love (1)).
 */
export function battleUniformOf(item, items = item?.parent?.items) {
  const named = /^as\s+(\S+)$/i.exec(String(fileOf(item)?.battleUniform ?? "").trim())?.[1];
  const file = named ? transformationFile(named) : fileOf(item);
  const line = String(file?.battleUniform ?? "");
  if (!line) return "";
  const list = Array.from(items ?? []);
  const owner = named ? list.find(each => (each.type === TRANSFORMATION_TYPE) && (each.system?.transformationId === named)) : item;
  const [name, category = "", grade = "1", qualities = ""] = line.split("|").map(part => part.trim());
  const changes = list.filter(each => owner && (each.type === "racial") && (each.system?.transformation === owner.id))
    .map(each => [each, getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")]).filter(([each, trait]) => (trait?.battleUniformGrade || trait?.battleUniformAdds)
      && !transformationTraitAside(each, list)).map(([, trait]) => trait);
  return [name, category, String(Math.max(Number(grade) || 1, ...changes.map(trait => Number(trait.battleUniformGrade) || 0))),
    [qualities, ...changes.map(trait => String(trait.battleUniformAdds ?? ""))].filter(Boolean).join("; ")].join(" | ");
}

/**
 * How many levels of Long Transformation entering it may take on for stacks - "this Transformation may gain up to M levels of the Long Transformation Aspect for
 * the duration of that Maneuver. For each level added, upon successfully entering this Transformation, gain an equal amount of Love stacks" (Source of Love (3) -
 * `longForStacks: love`, M its Mastery): `{ name, label, most, source }`, or null.
 */
export function longForStacks(item, items = item?.parent?.items) {
  const giver = Array.from(items ?? []).filter(each => (each.type === "racial") && (each.system?.transformation === item?.id))
    .map(each => getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")).find(trait => trait?.longForStacks);
  const most = Number(item?.system?.mastery) || 0;
  return (giver && (most >= (Number(giver.mastery) || 1))) ? { name: String(giver.longForStacks).trim(), most, source: giver.name,
    label: resourceDefinitions()[String(giver.longForStacks).trim()]?.label ?? "" } : null;
}

/**
 * Entered: Absorbed Apparel's "You lose all of your equipped Apparel while in this Transformation (it is returned and equipped upon leaving)",
 * the highest Apparel Bonus of it kept; Battle Uniform's "you lose access to your Apparel ... you are equipped with the Apparel described"
 * (`battleUniform:` - "Name | Category | Grade | Qualities", Stretching besides) - a Free Flowing piece kept on. Each piece remembers its Layer
 * and what set it aside.
 */
async function setApparelAside(actor, item) {
  const aspects = aspectsOf(item, actor.items).map(aspect => aspect.id);
  const absorbed = aspects.includes("absorbed-apparel");
  const uniformLine = aspects.includes("battle-uniform") ? battleUniformOf(item, actor.items) : "";
  if (!absorbed && !uniformLine) return;
  const pieces = wornApparel(actor, { uniform: !absorbed });
  if (absorbed && pieces.length) {
    const bonuses = await Promise.all(pieces.map(piece => apparelBonusOfPiece(piece, actor)));
    await setRowChoice(item, "absorbedBonus", Math.max(0, ...bonuses));
  }
  if (pieces.length) await actor.updateEmbeddedDocuments("Item", pieces.map(piece => ({ _id: piece.id, "system.equipped": false, "system.layer": "",
    "flags.dbu-ttrpg.asideFor": { item: item.id, layer: String(piece.system.layer || "top") } })));
  if (uniformLine) {
    const [name, category = "combat-clothing", grade = "1", qualities = ""] = uniformLine.split("|").map(part => part.trim());
    const { craftedItemFrom, composeEffects } = await import("./gear.mjs");
    const data = craftedItemFrom("apparel", actor, getTrait);
    if (!data) return;
    data.name = name || "Battle Uniform";
    const ids = [...new Set([...qualities.split(";").map(each => each.trim()).filter(Boolean), "stretching"])];
    Object.assign(data.system.crafted, { category, grade: Math.max(1, Number(grade) || 1),
      qualities: ids.map(id => ({ id, slots: 0, choice: "", on: false, name: "", free: true, granted: true })) });
    data.system.crafted.effects = composeEffects(data.system.crafted, "", { getTrait });
    data.system.equipped = true;
    data.system.layer = "top";
    data.flags = { "dbu-ttrpg": { battleUniformOf: item.id } };
    await actor.createEmbeddedDocuments("Item", [data]);
  }
}

/** Left: its Battle Uniform gone, and what it set aside worn again on its Layer. */
async function restoreApparel(actor, item) {
  const uniform = Array.from(actor.items ?? []).filter(piece => piece.flags?.["dbu-ttrpg"]?.battleUniformOf === item.id).map(piece => piece.id);
  if (uniform.length) await actor.deleteEmbeddedDocuments("Item", uniform);
  const aside = Array.from(actor.items ?? []).filter(piece => piece.flags?.["dbu-ttrpg"]?.asideFor?.item === item.id);
  if (aside.length) await actor.updateEmbeddedDocuments("Item", aside.map(piece => ({ _id: piece.id,
    "system.equipped": !piece.system?.crafted?.destroyed, "system.layer": piece.flags["dbu-ttrpg"].asideFor.layer, "flags.dbu-ttrpg.asideFor": null })));
  if (rowChoice(item, "absorbedBonus")) await setRowChoice(item, "absorbedBonus", "");
}

// --- Limited --------------------------------------------------------------------------------------------------------------------

/**
 * Limited: "After entering this Transformation through the Transformation Maneuver, you are forced to leave it after N Combat Rounds (N being
 * the level) ... cannot enter it again until the end of your next turn" - the N counted from the Round it was entered (the user's), and said
 * on the card of the Round it runs out at (the user's: a notice). Each line, for that card.
 */
export function limitedNotices(combat) {
  const said = [];
  for (const actor of (combat?.combatants?.contents ?? []).map(each => each.actor).filter(Boolean)) {
    for (const item of transformationsInUse(actor)) {
      const level = aspectsOf(item, actor.items).find(aspect => aspect.id === "limited")?.level ?? 0;
      const [combatId, round] = String(rowChoice(item, "enteredRound")).split(":");
      if (!level || (combatId !== combat.id)) continue;
      if ((Number(combat.round) || 0) - (Number(round) || 0) >= level) {
        said.push(`${actor.name}: ${item.name} is Limited (${level}) - left now; no Stress Exhaustion (but Exhausting's), not entered again till the end of their next turn.`);
      }
    }
  }
  return said;
}

// --- Heartbeat -------------------------------------------------------------------------------------------------------------------

/** What Heartbeat put it in with, where it did: { by: ids put by, grade: the Grade it had } - or null. */
export function heartbeatOf(item) {
  const raw = rowChoice(item, "heartbeat");
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

/**
 * Heartbeat: "If your Stress Bonus is equal to or higher than the Stress Test Requirement - 4 ... you may enter this Transformation for the
 * duration of any Maneuver you use or that targets you" - no Stress Test, no Legend Realized, no Burst Limit (the user's); "you cannot leave
 * a Transformation to enter one through Heartbeat, unless it's a lower Stage of the same Transformation"; a Graded one already in use, a
 * higher Grade; "you may use Heartbeat a number of times per Combat Round equal to its level". Long Transformation "ignores Heartbeat".
 * Why it may not be, or "".
 */
export function heartbeatRefused(actor, item, grade = undefined) {
  const aspects = aspectsOf(item, actor?.items);
  const level = aspects.find(aspect => aspect.id === "heartbeat")?.level ?? 0;
  if (!level) return "it has no Heartbeat";
  // Stress Exhaustion: "you cannot enter any Enhancement or Form".
  if (actor?.system?.effects?.slots?.transformations === false) return "Stress Exhaustion - no Enhancement nor Form entered";
  if (aspects.some(aspect => aspect.id === "long-transformation")) return "Long Transformation ignores Heartbeat";
  const round = `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`;
  const used = actor.getFlag?.("dbu-ttrpg", "heartbeatRound");
  if (((used?.round === round) ? Number(used.n) || 0 : 0) >= level) return `Heartbeat used ${level} time${(level === 1) ? "" : "s"} this Combat Round`;
  const items = Array.from(actor.items ?? []);
  const graded = inUse(item) && gradesOf(fileOf(item));
  if (inUse(item) && !graded) return "it is in use already";
  const changes = graded ? [] : (inUseChanges(items, item, true) ?? null);
  if (!changes) return "an Evolved Stage goes on the Form you are in";
  const file = fileOf(item);
  const line = lineOf(file, items);
  const leaving = changes.filter(change => change["system.active"] === false).map(change => actor.items.get(change._id)).filter(Boolean);
  if (leaving.some(each => !line || (lineOf(fileOf(each), items) !== line) || (stageOf(fileOf(each), items) >= stageOf(file, items)))) {
    return "Heartbeat leaves no Transformation but a lower Stage of the same";
  }
  const requirement = stressRequirementFor(actor, item, (grade !== undefined) ? { grade } : {}).requirement;
  // Powerful Heartbeat (2): "Treat your Stress Bonus as if it was 1 higher for calculating if you can use the effects of the Heartbeat Aspect".
  const bonus = (Number(actor.system?.stressBonus) || 0) + (Number(actor.system?.effects?.slots?.["heartbeat.stressBonus"]?.add) || 0);
  if (Number.isFinite(requirement) && (bonus < requirement - 4)) {
    return `its Stress Test Requirement is ${requirement}: the Stress Bonus must be ${requirement - 4} or more`;
  }
  return "";
}

/**
 * The States its Aspects hold them in while it is in use - God Ki's, Innate State's - for one put in use by no Transformation Maneuver (Heartbeat, a
 * Linked one entered beside another): those are entered by that Maneuver's own Moment. Not one held already through what it took the place of.
 */
export async function enterAspectStates(actor, item, by = []) {
  const { enterStateWhileIn } = await import("./effects/moments-runtime.mjs");
  for (const aspect of aspectsOf(item, Array.from(actor.items ?? [])).filter(each => ["god-ki", "innate-state"].includes(each.id))) {
    for (const key of (aspect.id === "god-ki") ? ["god-ki"] : aspect.params.map(aspectId)) {
      if ((actor.system.timed ?? []).some(entry => (entry.kind === "state") && (entry.key === key) && by.includes(entry.transformation))) continue;
      await enterStateWhileIn(actor, key, undefined, { sourceId: `aspect:${aspect.id}` }, { enteredIds: [item.id] });
    }
  }
}

/** Entered through Heartbeat - for a Maneuver's duration, its use this Round counted; what it put by and its Grade kept to give back. */
export async function heartbeatEnter(actor, item, grade = undefined) {
  const why = heartbeatRefused(actor, item, grade);
  if (why) return void ui.notifications.warn(`${item.name}: ${why}.`);
  const items = Array.from(actor.items ?? []);
  const graded = inUse(item) && gradesOf(fileOf(item));
  const changes = graded ? [] : (inUseChanges(items, item, true) ?? []);
  const by = changes.filter(change => change["system.active"] === false).map(change => change._id);
  const round = `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`;
  const used = actor.getFlag?.("dbu-ttrpg", "heartbeatRound");
  await actor.setFlag("dbu-ttrpg", "heartbeatRound", { round, n: ((used?.round === round) ? Number(used.n) || 0 : 0) + 1 });
  await setRowChoice(item, "heartbeat", JSON.stringify({ by, grade: Number(item.system.grade) || 1, wasIn: inUse(item) }));
  await actor.updateEmbeddedDocuments("Item", [{ _id: item.id, "system.active": true,
    ...((grade !== undefined) ? { "system.grade": Math.max(1, Number(grade) || 1) } : {}) }, ...changes]);
  if (!graded) await enterAspectStates(actor, item, by);
}

/** Its Maneuver over: left again - its Grade as it was, the lower Stage it was entered from back in use. */
export async function heartbeatEnd(actor, item) {
  const held = heartbeatOf(item);
  if (!held) return;
  await setRowChoice(item, "heartbeat", "");
  const updates = held.wasIn ? [{ _id: item.id, "system.grade": held.grade }]
    : [{ _id: item.id, "system.active": false }, ...(held.by ?? []).filter(id => actor.items.has(id)).map(id => ({ _id: id, "system.active": true }))];
  await actor.updateEmbeddedDocuments("Item", updates);
  await releaseStates(actor);
}

// --- Beyond, Blutz Wave: said as one is entered ------------------------------------------------------------------------------

/**
 * Beyond: "cannot be used while you have any stacks of Holding Back, unless it is Fully Mastered"; Blutz Wave: "only ... while you possess the
 * Tailed option of Saiyan Heritage" - said, never refused (the user's). "" where neither applies.
 */
export function aspectWarnings(actor, item) {
  const aspects = aspectsOf(item, actor?.items).map(aspect => aspect.id);
  const said = [];
  if (aspects.includes("beyond") && ((Number(actor?.system?.resources?.holdingback?.stacks) || 0) > 0) && !isFullyMastered(item)) {
    said.push("Beyond: not with Holding Back stacks unless Fully Mastered");
  }
  // "You cannot enter the 2nd Grade of Namekian Glare unless your base Tier of Power is 5+" (`gradeBaseTier: 2 5`).
  const [graded, tierAsked] = String(fileOf(item)?.gradeBaseTier ?? "").trim().split(/\s+/).map(Number);
  if (graded && ((Number(item.system?.grade) || 1) >= graded) && ((Number(actor?.system?.baseTierOfPower) || 1) < tierAsked)) {
    said.push(`${item.name}: its Grade ${graded} asks a base Tier of Power of ${tierAsked}+`);
  }
  if (aspects.includes("blutz-wave") && actor?.getFlag?.("dbu-ttrpg", "tailLost")) said.push("Blutz Wave: you have no tail");
  // Another left for it, that Rampaging holds while Compelled.
  if (!item.system?.active) {
    const left = (inUseChanges(Array.from(actor?.items ?? []), item, true) ?? []).filter(change => change["system.active"] === false).map(change => change._id);
    const held = left.length ? rampagingHold(actor, left) : "";
    if (held) said.push(held.replace(" - said, never refused", ""));
  }
  // A Special Enhancement: "you must have Mastered its Initial Enhancement to use it" (`initial:`).
  const initial = String(fileOf(item)?.initial ?? "");
  if (initial) {
    const had = transformationItems(actor).find(each => each.system?.transformationId === initial);
    if (!isMastered(had)) said.push(`Special Enhancement: its Initial Enhancement ${had?.name ?? transformationFile(initial)?.name ?? initial} is not Mastered`);
  }
  // `onlyAlongside:` - "You can only enter this Transformation if it would be used in conjunction with another Transformation" (Super Kaioken's).
  if (fileOf(item)?.onlyAlongside && !alongsideOf(actor, item).length) said.push(`${item.name}: only with another Transformation in use`);
  // `needsResource:` - "You cannot enter this Transformation unless you have at least 1 stack of Holding Back" (Percentage of Power (1)).
  const needed = String(fileOf(item)?.needsResource ?? "").trim().toLowerCase();
  if (needed && !((Number(actor?.system?.resources?.[needed]?.stacks) || 0) > 0)) {
    said.push(`${item.name}: only with a stack of ${resourceDefinitions()[needed]?.label ?? needed}`);
  }
  said.push(...lineLockWarnings(actor, item), ...notBesideWarnings(actor, item));
  return said.join("; ");
}

/**
 * "You cannot use this Transformation in conjunction with ..." (`notBeside:`, entries parted by ","): a Transformation by its id or name, "name:<word>"
 * - any with that word in its name ("a different Transformation with 'Kaioken' in the name") - or "any" (Supreme Form's; its own Original Form
 * and the Evolved Stage beneath are what it is of, my reading). Either one's file may say it. Those that would stay in use with it; said, never refused.
 */
function notBesideWarnings(actor, item) {
  const items = Array.from(actor?.items ?? []);
  const bars = (one, other) => [].concat(fileOf(one)?.notBeside ?? []).flatMap(each => String(each).split(",")).map(each => each.trim()).filter(Boolean)
    .some(each => /^any$/i.test(each) ? (kindOf(fileOf(other)) === "enhancement")
      : /^name:/i.test(each) ? String(fileOf(other)?.name ?? "").toLowerCase().includes(each.slice(5).trim().toLowerCase())
        : namesTransformation(each, fileOf(other), items));
  const leaving = new Set(item.system?.active ? [] : (inUseChanges(items, item, true) ?? []).filter(change => change["system.active"] === false).map(change => change._id));
  return transformationItems(actor).filter(each => (each.id !== item.id) && inUse(each) && !leaving.has(each.id) && (kindOf(fileOf(each)) !== "awakening")
    && (bars(item, each) || bars(each, item))).map(each => `${item.name}: not in conjunction with ${each.name}`);
}

/**
 * Suppression of Power (3) [Permanent]: "You cannot enter a Transcended Enhancement, cannot enter another Alternate Form unless it is part of
 * the Metamorphosis Transformation Line, and cannot leave any Transformation of this Transformation Line through the Revert Maneuver" - a
 * Trait had whose file says `lineLock: <line>`, its effect not ignored (`ignoresLineLock:` on a Trait wholly in use - Conquered Mutation
 * (3)'s). Said, never refused (the user's). The Lines it locks to.
 */
export function lockedLines(actor) {
  const items = Array.from(actor?.items ?? []);
  const own = each => getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  if (items.some(each => (each.type === "racial") && own(each)?.ignoresLineLock && (!each.system?.transformation || (traitStanding(each, items) === "in")))) return [];
  return [...new Set(items.filter(each => (each.type === "racial") && own(each)?.lineLock
    && !(each.system?.transformation && transformationTraitAside(each, items))).map(each => String(own(each).lineLock).trim()))];
}

/** What Suppression of Power (3) says of entering one. */
export function lineLockWarnings(actor, item) {
  const lines = lockedLines(actor);
  if (!lines.length || !item) return [];
  const file = fileOf(item);
  const kind = kindOf(file);
  const items = Array.from(actor?.items ?? []);
  const said = [];
  if ((kind === "enhancement") && aspectsOf(item, items).some(aspect => aspect.id === "transcendent")) {
    said.push("Suppression of Power: you cannot enter a Transcended Enhancement");
  }
  if ((kind === "form") && (formTypeFor(item, items) === "alternate") && !lines.includes(lineOf(file, items))) {
    said.push("Suppression of Power: you cannot enter an Alternate Form outside its Line");
  }
  return said;
}

/** And of leaving one through the Revert Maneuver: those of a locked Line left - "unless you use it to enter one of this Line with Natural (LV2)". */
export function revertLockWarning(actor, ids) {
  const rampaging = rampagingHold(actor, ids);
  const lines = lockedLines(actor);
  if (!lines.length) return rampaging;
  const items = Array.from(actor?.items ?? []);
  const leaving = ids.map(id => items.find(each => each.id === id)).filter(item => item && lines.includes(lineOf(fileOf(item), items)));
  return [rampaging, leaving.length ? `Suppression of Power: ${leaving.map(item => item.name).join(", ")} cannot be left through the Revert Maneuver, unless into a `
    + "Stage of its Line with Natural (LV2) - said, never refused" : ""].filter(Boolean).join("; ");
}

/** Rampaging: "While you are suffering from the Compelled Combat Condition, you cannot leave this Transformation through the Transformation
 * Maneuver, effects of the Heartbeat Aspect, or Revert Maneuver" - said of those named, or "". */
export function rampagingHold(actor, ids) {
  if (!((Number(actor?.system?.conditions?.compelled) || 0) > 0)) return "";
  const items = Array.from(actor?.items ?? []);
  const held = ids.map(id => items.find(each => each.id === id)).filter(item => item && aspectsOf(item, items).some(aspect => aspect.id === "rampaging"));
  if (!held.length || (transformationQuestion("ignoresAspect", actor, "rampaging") === true)) return "";
  return `Rampaging: ${held.map(item => item.name).join(", ")} cannot be left while Compelled - said, never refused`;
}

/** Long Transformation's level of one - the Actions more and the Exploit it brings. */
export function longTransformationLevel(actor, item) {
  return aspectsOf(item, actor?.items).find(aspect => aspect.id === "long-transformation")?.level ?? 0;
}

/**
 * The hooks Aspects need beyond a Trait's script: a Transformation put in use or by - Absorbed Apparel's and Battle Uniform's Apparel, the
 * Round it was entered (Limited's); the tail lost in one with Blutz Wave - "If your tail is removed, you leave this Transformation and suffer
 * from Stress Exhaustion".
 */
export function registerAspectHooks() {
  Hooks.on("updateItem", async (item, changes, options, userId) => {
    if ((item.type !== TRANSFORMATION_TYPE) || !item.parent || (userId !== game.user.id)) return;
    // A Stack gained of one whose file says `freeUniquePerStack: true` - Spiritual Apprentice (2): one of its Unique Abilities free, asked.
    if (foundry.utils.hasProperty(changes, "system.stacks") && fileOf(item)?.freeUniquePerStack
      && ((Number(changes.system.stacks) || 0) > (Number(options?.dbuStacksBefore) || 0))) {
      await (await import("./chat.mjs")).freeUniqueOfTransformation(item.parent, fileOf(item).id);
    }
    // A Character Perk each, gained or lost with it (`perkPerStack:`).
    if (foundry.utils.hasProperty(changes, "system.stacks") && fileOf(item)?.perkPerStack) {
      await stackPerks(item.parent, fileOf(item), Number(options?.dbuStacksBefore) || 0, stacksOf(item));
    }
    if (!foundry.utils.hasProperty(changes, "system.active")) return;
    const actor = item.parent;
    await syncWhileIn(actor);
    // Left: what was ignored of it while in it (ignoreAspectHere) is not, the next time.
    if (!item.system.active && rowChoice(item, "ignoredHere")) await setRowChoice(item, "ignoredHere", "");
    if (item.system.active) {
      if (game.combat?.started) await setRowChoice(item, "enteredRound", `${game.combat.id}:${game.combat.round ?? 0}`);
      await setApparelAside(actor, item);
    }
    else {
      // What it gave only while in it - True God of Magic (6)'s Unique Ability (`whileIn`).
      const borrowed = Array.from(actor.items).filter(each => each.flags?.["dbu-ttrpg"]?.whileIn === item.id).map(each => each.id);
      if (borrowed.length) await actor.deleteEmbeddedDocuments("Item", borrowed);
      await restoreApparel(actor, item);
      if (rowChoice(item, "enteredRound")) await setRowChoice(item, "enteredRound", "");
      if (rowChoice(item, "burstBonus")) await setRowChoice(item, "burstBonus", "");
      if (rowChoice(item, "givenAspects")) await setRowChoice(item, "givenAspects", "");
      if (rowChoice(item, "boost")) await setRowChoice(item, "boost", "");
      if (rowChoice(item, "noted")) await setRowChoice(item, "noted", "");
    }
  });
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if ((userId !== game.user.id) || !foundry.utils.getProperty(changes, "flags.dbu-ttrpg.tailLost")) return;
    const tailed = transformationsInUse(actor).filter(item => aspectsOf(item, actor.items).some(aspect => aspect.id === "blutz-wave"));
    if (!tailed.length) return;
    const { untilNextTurnEnds } = await import("./durations.mjs");
    await untilNextTurnEnds(actor, "stress-exhaustion", "Blutz Wave");
    await leaveTransformations(actor, tailed.map(item => item.id));
    await returnToNormal(actor);
    ui.notifications.info(`${actor.name}: the tail lost - ${tailed.map(item => item.name).join(", ")} left (Blutz Wave), Stress Exhaustion.`);
  });
}

/**
 * What Heartbeat offers a character now, for a roll window's choice (the user's: on the first roll of a Maneuver's card - the Strike, the
 * answer to an attack, a Clash's side): each Transformation it may enter (its value its id), and a Graded one already in use at each higher
 * Grade ("id:grade").
 */
export function heartbeatOptions(actor) {
  const out = [];
  for (const item of transformationItems(actor)) {
    if (!aspectsOf(item, actor.items).some(aspect => aspect.id === "heartbeat") || heartbeatOf(item)) continue;
    const grades = gradesOf(fileOf(item));
    if (inUse(item) && grades) {
      for (let grade = (Number(item.system.grade) || 1) + 1; grade <= grades; grade++) {
        // A Grade a Mastery opens: offered, what it needs said (the user's: never refused).
        const asks = gradeRow(fileOf(item), grade).values.needs;
        const level = Number(/^Mastery\s+(\d+)$/i.exec(String(asks ?? "").trim())?.[1]) || 0;
        const needs = (level && ((Number(item.system?.mastery) || 0) >= level)) ? "" : asks;
        if (!heartbeatRefused(actor, item, grade)) out.push({ value: `${item.id}:${grade}`, label: `${item.name}, Grade ${grade}${needs ? ` (needs ${needs})` : ""}` });
      }
    }
    else if (!heartbeatRefused(actor, item)) out.push({ value: item.id, label: item.name });
  }
  return out;
}

/** The one chosen in a roll window ("id" or "id:grade") entered through Heartbeat. */
export async function takeHeartbeat(actor, value) {
  const [id, grade] = String(value ?? "").split(":");
  const item = id ? actor?.items?.get(id) : null;
  if (!item) return;
  return heartbeatEnter(actor, item, grade ? Number(grade) : undefined);
}

/**
 * A Condition gained that a Trait in use says to leave on - `leavesOnCondition: absorption-awakening` (Erratic Majin (2)'s "If you gain a stack of
 * Absorption, leave this Transformation") - left, said; not where a Trait in use keeps it (`keepsOnCondition:` - Controlled Chaos (2)).
 */
export async function leaveOnCondition(actor, key) {
  const items = Array.from(actor?.items ?? []);
  const said = each => getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  const inUseTraits = items.filter(each => (each.type === "racial") && each.system?.transformation && (traitStanding(each, items) === "in"));
  if (inUseTraits.some(each => String(said(each)?.keepsOnCondition ?? "").split(",").map(part => part.trim()).includes(key))) return;
  const leaving = [...new Set(inUseTraits.filter(each => String(said(each)?.leavesOnCondition ?? "").split(",").map(part => part.trim()).includes(key))
    .map(each => each.system.transformation))].filter(id => items.find(each => each.id === id)?.system?.active);
  if (!leaving.length) return;
  await leaveTransformations(actor, leaving);
  ui.notifications.info(`${actor.name} leaves ${leaving.map(id => items.find(each => each.id === id)?.name).join(", ")}.`);
}

// The Stacks held before an update, for `freeUniquePerStack` and `perkPerStack` (registerAspectHooks).
globalThis.Hooks?.on?.("preUpdateItem", (item, changes, options) => {
  if ((item?.type === TRANSFORMATION_TYPE) && foundry.utils.hasProperty(changes, "system.stacks")) options.dbuStacksBefore = Number(item.system?.stacks) || 0;
});
