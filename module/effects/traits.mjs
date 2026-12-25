/**
 * Loading Traits from files.
 *
 * One file per Trait, so adding one is copying a file and editing it - which is the
 * whole point. The folder a file sits in says two things at once: what the Trait
 * attaches to, and where it sits on the Priority ladder. Those turn out to be the same
 * ordering, which is why the tree mirrors the rulebook's list rather than inventing one.
 *
 * Discovery goes through an index rather than by scanning the directory, and that is a
 * constraint rather than a preference: `FilePicker.browse` needs the FILES_BROWSE
 * permission, whose default role is TRUSTED, so an ordinary player cannot use it.
 * Fetching a file by name needs no permission at all. The index is generated at release
 * rather than maintained by hand.
 */

import { PRIORITY, applySlot } from "./interpreter.mjs";
import { useCombatConditionCheck, useResourceCeiling, useTraitLookup, useWeatherProfiles } from "./conditions.mjs";

const ROOT = "systems/dbu-ttrpg/traits";

/** Which folder means which kind of Trait, and what Priority that carries. */
export const KINDS = Object.freeze({
  aspects: { label: "Aspect", priority: PRIORITY.aspect },
  states: { label: "State", priority: PRIORITY.state },
  transformations: { label: "Transformation Trait", priority: PRIORITY.transformation },
  races: { label: "Racial Trait", priority: PRIORITY.racial },
  // Racial Factors: "Factor Traits are considered Racial Traits" - their Priority, and taken from the same list.
  // traits/factors/<factor>.dbu is the Factor; traits/factors/<factor>/... its Factor Traits.
  factors: { label: "Factor Trait", priority: PRIORITY.racial },
  // Other Traits - Evolution, Bestial and Monstrous: given by Racial Traits, Racial Factors and Transformations, each its
  // own Item in a list of its own (the user's). traits/other/<group>/<trait>.dbu. At a Racial Trait's Priority.
  other: { label: "Other Trait", priority: PRIORITY.racial },
  talents: { label: "Talent", priority: PRIORITY.talent },
  conditions: { label: "Combat Condition", priority: PRIORITY.condition },
  // What the ground you are standing on does to you. At base Priority, like a Karmic
  // Effect and for the same reason: a Light Level only adds and multiplies, and nothing
  // is competing with it for a Slot. The day a Battlefield rule sets or forbids something,
  // that is the line to look at.
  battlefields: { label: "Battlefield", priority: PRIORITY.base },
  // An Environmental Quality is a Battlefield rule in every way that matters, and it lives
  // in a folder of its own for the reason the others do not: four searches already run
  // over traits/battlefields/ and each has to say which files are its own. A fifth in the
  // same folder is a fifth chance for a header to be forgotten.
  qualities: { label: "Environmental Quality", priority: PRIORITY.base },
  // The four ranks of High Environment. Their own folder for the same reason: the
  // searches over traits/battlefields/ each have to say which files are theirs, and a
  // sixth in that folder is a sixth chance for a header to be forgotten.
  high: { label: "High Environment", priority: PRIORITY.base },
  maneuvers: { label: "Maneuver", priority: PRIORITY.base },
  // Adventuring Maneuvers: "used exclusively outside of Combat Encounters", each with a Time Cost
  // and a Session Limit. Nothing is gathered from these as effects - the Adventure tab reads them.
  adventuring: { label: "Adventuring Maneuver", priority: PRIORITY.base },
  // Unique Abilities: a file each, its Advancements and Restrictions in a folder named for it -
  // `unique/afterimage-technique/wild-sense.dbu`. Copied onto the character as a Maneuver Item when gained;
  // nothing is gathered from the file itself.
  unique: { label: "Unique Ability", priority: PRIORITY.base },
  // Gear: the Items a character can be given, copied from here onto the character when
  // they gain one. Nothing is gathered from these as effects yet - a file here is read by
  // the Add Item window and by the Item's own sheet.
  gear: { label: "Gear", priority: PRIORITY.base },
  // The pieces an Item is built from rather than picked from a list - an Apparel's Category
  // and Qualities, and a Weapon's. The subfolder says which: `crafting/apparel-categories/
  // armor.dbu`, `crafting/weapon-qualities/artisan.dbu`. Read by the Item's own sheet.
  crafting: { label: "Crafting Option", priority: PRIORITY.base },
  // A Vehicle's own (vehicles.mjs): `vehicles/qualities/<id>.dbu`, the Vehicle Qualities - nothing gathered from them as effects;
  // what each does to a Vehicle's numbers is said in its header and read by vehicles.mjs.
  vehicles: { label: "Vehicle Quality", priority: PRIORITY.base },
  // A Karmic Effect is bought with a Karma Point rather than granted by anything, so
  // it sits at base Priority - nothing else is competing with it for a Slot.
  karma: { label: "Karmic Effect", priority: PRIORITY.base },
  // A feature of a Signature Technique rather than a Trait a character holds: a
  // Signature Technique is built by its owner out of Advantages and Disadvantages,
  // paid for in TP. The subfolder says which of the two a file is - `signature/
  // advantages/x.dbu` and `signature/disadvantages/y.dbu` - so the pair live under one
  // roof and are read the same way.
  //
  // Base Priority, because these do not compete for a Slot with anything: an Advantage
  // applies to the Technique that bought it and to nothing else.
  signature: { label: "Signature Technique Feature", priority: PRIORITY.base }
});

/** The two halves of a Signature Technique's design, as the folders name them. */
export const SIGNATURE_SIDES = Object.freeze(["advantages", "disadvantages"]);

/**
 * One Advantage or Disadvantage by id, or undefined.
 *
 * Kept apart from getTrait so a caller asking for an Advantage cannot be handed a
 * Combat Condition that happens to share a name.
 */
export function getSignatureFeature(id, side = null) {
  const trait = traits.get(id);
  if (!trait || (trait.kind !== "signature")) return undefined;
  if (side && (trait.owner !== side)) return undefined;
  return trait;
}

/** Everything loaded, keyed by id. */
const traits = new Map();

/** One Trait definition, or undefined. */
export function getTrait(id) {
  return traits.get(id);
}

/** Every Trait definition there is. */
export function allTraits() {
  return [...traits.values()];
}

/** A published Combat Condition - not a mark (`combatCondition: no`) - for conditions.mjs's questions. */
export function combatConditionKey(key) {
  const trait = traits.get(key);
  return (trait?.kind === "conditions") && (trait.combatCondition !== false);
}
useCombatConditionCheck(combatConditionKey);
// And a Resource's ceiling, for `roomFor` - Power of the Hera's.
useResourceCeiling((name, actor) => resourceLimits(actor)[name] ?? 0);
// And the files themselves, for what a predicate reads off them - the Light Level's (lightNormalOrHigher).
useTraitLookup(id => getTrait(id));
useWeatherProfiles(() => traitsOfKind("battlefields").filter(trait => trait.weather === true).map(trait => String(trait.profile ?? "")));

/**
 * The Resources the library declares, and the most of each that may be held.
 *
 * A Trait declares one in its header - `resource: recovery`, `resourceMax: 3` - and the
 * effects that raise it name it as a Slot. This is what joins the two: the Slot says how
 * many, the header says how many are allowed, and without the header a Resource has no
 * ceiling at all rather than a ceiling of zero.
 *
 * A character is asked for, because a ceiling is not always a number the file can state:
 * "the maximum you can possess is equal to your base Tier of Power" differs per character
 * and changes as they grow. Without one, a Resource bounded that way comes back unbounded -
 * both places that clamp have a character, so nothing reaches that.
 *
 * @returns {Record<string, number>} resource name to its maximum, 0 meaning no maximum
 */
/** What of a character's Resources outlives a Combat Encounter: the ones whose file says they keep. */
export function keptResources(resources = {}) {
  const known = resourceDefinitions();
  return Object.fromEntries(Object.entries(resources ?? {}).filter(([key]) => known[key]?.keeps));
}

export function resourceLimits(actor = null) {
  const limits = {};
  for (const [name, definition] of Object.entries(resourceDefinitions())) {
    limits[name] = resourceCeiling(definition, actor);
  }
  return limits;
}

/**
 * The most of one Resource a character may hold.
 *
 * `resourceMax` where the rule states a number, and `resourceMaxFrom` where it names
 * something about the character instead - a path off their prepared data, so it is the
 * value the sheet shows rather than one worked out a second time.
 *
 * Floored at nothing and rounded down: a ceiling is a count of stacks.
 */
export function resourceCeiling(definition, actor = null) {
  // What an effect does to it - `<name>.max`: Legendary Saiyan's "Increase the maximum number of Battle Born stacks for
  // your Wound Rolls by 2".
  const raised = base => {
    const slots = actor?.system?.effects?.slots;
    if (!definition?.name || !slots?.[`${definition.name}.max`]) return base;
    return Math.max(0, Math.floor(applySlot(slots, `${definition.name}.max`, base)));
  };
  // Focused Power: no most is given for it (`power.focused`).
  if ((definition?.name === "power") && (actor?.system?.effects?.slots?.["power.focused"] === true)) return 0;
  // Another Resource's, whatever raises it - Greed of the Hera's "equal to your maximum number of Power stacks".
  if (definition?.maxOf) {
    const other = resourceDefinitions()[definition.maxOf];
    return raised((other && (other.name !== definition.name)) ? resourceCeiling(other, actor) : 0);
  }
  if (!definition?.maxFrom) return raised(definition?.max ?? 0);
  if (!actor?.system) return 0;
  // And how many of it - Lifeforce's "3x your number of Skill Ranks in Clairvoyance".
  return raised(Math.max(0, Math.floor((Number(foundry.utils.getProperty(actor.system, definition.maxFrom)) || 0)
    * (Number(definition.maxTimes) || 1))));
}

/**
 * Everything the library says about each Resource, the ceiling included.
 *
 * The same header that gives the ceiling gives the rest of it: which Trait declares the
 * Resource, and what to call it in front of a player. `resourceLabel:` names it where
 * the rules name it - "Power is a Resource", says the Power Up Maneuver - and the key
 * capitalised stands in where they do not, since the Resources the rulebook never named
 * are bookkeeping this system keeps for an effect that lasts.
 *
 * @returns {Record<string, {id: string, max: number, label: string, source: string,
 *                           description: string, internal: boolean}>}
 */
export function resourceDefinitions() {
  const found = {};
  for (const trait of traits.values()) {
    if (!trait.resource) continue;
    // One, or several from one file - Born for Battle's Battle Born, one for each Combat Roll - their labels and their
    // ceilings in the same order, or one ceiling for all of them.
    const labels = [].concat(trait.resourceLabel ?? []);
    const maxima = [].concat(trait.resourceMax ?? []);
    [].concat(trait.resource).forEach((each, index) => {
    const name = String(each).trim().toLowerCase();
    if (!name) return;
    found[name] = {
      name,
      // The Trait's id, not only its name: the name is for a reader and this is what
      // answers "does this character have the thing that hands this out".
      id: trait.id ?? "",
      max: Math.max(0, Number(maxima[index] ?? maxima[0]) || 0),
      // Where the ceiling is a value about the character rather than a number the rule
      // states. Blank on every Resource whose limit is simply written down.
      maxFrom: trait.resourceMaxFrom ?? "",
      maxTimes: Number(trait.resourceMaxTimes) || 1,
      // Another Resource whose ceiling is this one's.
      maxOf: String(trait.resourceMaxOf ?? "").trim().toLowerCase(),
      label: String(labels[index] ?? "").trim() || (name.charAt(0).toUpperCase() + name.slice(1)),
      source: trait.name ?? "",
      description: trait.description ?? "",
      // Whether this is a Resource the rules name, or one this system keeps because an
      // effect had to last and a Resource is the thing here that takes a clock. The
      // rulebook calls exactly one of them a Resource, and a sheet that lists the rest
      // under that heading teaches a player a word the book does not use.
      // All of its file's (`true`), or those it names - Song of Hope's own count is one of the rules', what it only keeps track of is not.
      internal: (trait.resourceInternal === true)
        || [].concat(trait.resourceInternal ?? []).some(each => String(each).trim().toLowerCase() === name),
      // Not lost when a Combat Encounter ends or begins - Unfamiliar's, which a body keeps.
      keeps: Boolean(trait.resourceKeeps),
      // Set from the sheet, its stacks the table's to give and take - Unfamiliar's.
      manual: Boolean(trait.resourceManual),
      // What it takes in when another is full (`resourceOverflowOf`, in the same order as `resource`), while the flag Slot
      // `resourceOverflowWhen` names is set - Bottomless Combat Prowess (3)'s Bottomless Battle Born, onto the lowest of them
      // (moments-runtime.mjs gainOneOf).
      overflowOf: String([].concat(trait.resourceOverflowOf ?? [])[index] ?? "").trim().toLowerCase(),
      overflowWhen: String(trait.resourceOverflowWhen ?? "").trim(),
      // A stack of one of its file's goes onto one that has the fewest of them alone, while the flag Slot it names is set - the Flow State's Progress.
      lowestWhen: String(trait.resourceLowestWhen ?? "").trim(),
      // A stack spent on each Attacking Maneuver that deals you Damage, the Damage halved (`resourceHalvesDamage: true`, chat.mjs
      // halvingResource).
      halvesDamage: Boolean(trait.resourceHalvesDamage),
      // Lowered by as many Life Points as an Attacking Maneuver's Damage takes off you (`resourceDrainedByDamage: true`), and at 0
      // the Transformation `resourceEmptyLeaves:` names left (chat.mjs drainOnDamage).
      drainedByDamage: Boolean(trait.resourceDrainedByDamage),
      emptyLeaves: String(trait.resourceEmptyLeaves ?? "").trim()
    };
    });
  }
  return found;
}

/** Every Trait of one kind, in name order. Optionally narrowed to one owner. */
export function traitsOfKind(kind, owner = null) {
  return [...traits.values()]
    .filter(t => (t.kind === kind) && (!owner || (t.owner === owner)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Split a file into its header and its script.
 *
 * The header is `key: value` lines, with `>` starting a block of text that runs until
 * the indentation stops. Not YAML - just enough of its shape to be familiar, since the
 * alternative was a script escaped inside a JSON string, which nobody can edit by hand.
 */
export function parseTraitFile(text, path = "") {
  // Read with Windows line endings normalised away first. Every pattern below ends in
  // `$` without the multiline flag, so a trailing carriage return used to mean no key
  // matched at all: the file parsed as nothing but the id taken from its filename, and
  // said nothing about it. One `git checkout` on a machine with core.autocrlf on is
  // enough to do that to every file in the library.
  const whole = String(text).replace(/\r\n?/g, "\n");

  const [head, ...rest] = whole.split(/^---\s*$/m);
  const script = rest.join("---").replace(/^\n/, "");

  const meta = {};
  const lines = head.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) continue;

    const match = line.match(/^([A-Za-z][\w-]*)\s*:\s*(.*)$/);
    if (!match) continue;

    const [, key, value] = match;
    if (value.trim() !== ">") {
      meta[key] = coerce(value.trim());
      continue;
    }

    // A folded block: every following indented line belongs to it, and a blank line
    // inside one is a paragraph break rather than the end of it. It used to end the
    // block, which quietly truncated every multi-paragraph entry in the library - the
    // whole of Condition Recovery and Spectate among them.
    const block = [];
    while (i + 1 < lines.length) {
      const next = lines[i + 1];
      if (/^\s+\S/.test(next)) {
        block.push(next.trim());
        i++;
        continue;
      }
      // A blank line belongs to the block only if the block goes on after it.
      if (!next.trim() && continuesAfter(lines, i + 1)) {
        block.push("");
        i++;
        continue;
      }
      break;
    }
    meta[key] = printedLines(block.join(BREAK)).join(BREAK);
  }

  if (!meta.id) meta.id = path.split("/").pop()?.replace(/\.\w+$/, "") ?? "";
  return { ...meta, script };
}

/** Whether anything indented still follows, past one or more blank lines. */
function continuesAfter(lines, from) {
  for (let i = from; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    return /^\s+\S/.test(lines[i]);
  }
  return false;
}

/** What separates one printed line from the next. */
const BREAK = "\n";

/**
 * What opens a line of its own in published text.
 *
 * The rulebook's stat lines open with an en dash and its sub-effects with a bullet, and
 * a Special State's effects are numbered "(1)-[Passive]". None of those are ours - they
 * are how the entry is printed, and the only reason to recognise them is so that a long
 * file line, wrapped to stay readable, does not become a line break the text never had.
 */
const OPENS_A_LINE = /^(?:[\u2013\u2014*\u2022]|\(\d+\))/;

/**
 * Published text as its own lines again.
 *
 * A line that opens a printed line begins one; anything else is the rest of the line
 * above and is joined back onto it. A blank line stays blank, a paragraph break being
 * part of the entry too. So what comes out is the text as printed, not as wrapped in
 * whatever carried it here - a file, or a template literal in the source.
 *
 * Idempotent, which is what lets both callers use it: a string this has already folded
 * is one where every line either opens with a marker or follows a break, so folding it
 * again changes nothing.
 *
 * @param {string} text
 * @returns {string[]} the printed lines, with "" for each paragraph break
 */
export function printedLines(text) {
  const out = [];
  // The line after a break opens a printed line whether or not it carries a marker:
  // it is the start of a paragraph, which is reason enough.
  let fresh = true;

  for (const piece of String(text ?? "").split(BREAK)) {
    const line = piece.trim();

    if (!line) {
      if (out.length && (out[out.length - 1] !== "")) out.push("");
      fresh = true;
      continue;
    }

    if (fresh || !out.length || OPENS_A_LINE.test(line)) {
      out.push(line);
      fresh = false;
    }
    else out[out.length - 1] += ` ${line}`;
  }

  while (out.length && (out[out.length - 1] === "")) out.pop();
  return out;
}

/** Numbers stay numbers, true/false stay booleans, lists split on commas. */
function coerce(value) {
  if (value === "") return "";
  if ((value === "true") || (value === "yes")) return true;
  if ((value === "false") || (value === "no")) return false;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (value.includes(",")) return value.split(",").map(part => part.trim()).filter(Boolean);
  return value;
}

/** How many Trait files are asked for at once, and how many times one is asked for before it is given up on. */
const LOAD_AT_ONCE = 32;
const LOAD_ATTEMPTS = 2;

/**
 * Read every Trait named by the index.
 *
 * A file that cannot be read is reported by name and skipped: one bad Trait must not
 * take the rest of the system with it, and least of all silently.
 */
/**
 * Where a file under traits/transformations/ belongs (the plan: every Transformation's own things in its own folder, so that
 * taking one away leaves nothing behind). The folder of its type first - awakenings, enhancements, evolved, forms/alternate,
 * forms/legendary - then the Transformation's own folder, holding its file of the same name and, in subfolders named for their
 * kind, what is its: `traits/` its Transformation Traits, `unique/` its Unique Abilities (an Advancement in a folder named for
 * its Unique Ability, as everywhere), `maneuvers/`, `gear/`, `states/`, `signature/`.
 *
 * Read as if it sat in that kind's own folder - a Maneuver of a Transformation's is a Maneuver like any other - with the
 * Transformation it belongs to beside it. Null for any other file.
 *
 * @param {string[]} parts  its path under traits/, split on "/"
 * @returns {{kind: string, owner: string|null, transformation: string, folder: string}|null}
 */
export function transformationPlace(parts) {
  if (parts[0] !== "transformations") return null;
  const at = (parts[1] === "forms") ? 3 : 2;
  const folder = parts.slice(1, at).join("/");
  const transformation = parts[at];
  if (!transformation || (parts.length < at + 2)) return { kind: "", owner: null, transformation: "", folder };
  // Its own file: <type>/<id>/<id>.dbu.
  if (parts.length === at + 2) return { kind: "transformations", owner: null, transformation, folder };
  const inner = parts.slice(at + 1);
  if (inner[0] === "traits") return { kind: "transformations", owner: transformation, transformation, folder };
  return { kind: inner[0], owner: (inner.length > 2) ? inner[1] : null, transformation, folder };
}

export async function loadTraits() {
  traits.clear();

  let index;
  try {
    index = await foundry.utils.fetchJsonWithTimeout(`${ROOT}/index.json`);
  }
  catch (error) {
    console.error("DBU TTRPG | Could not read the trait index; no Traits will be available.", error);
    // Said out loud, not only to the console: with no index nothing works, and the
    // symptom - empty compendiums, no Maneuvers on a sheet - points nowhere near here.
    ui.notifications?.error("DBU TTRPG | traits/index.json could not be read. No Traits are available.");
    return;
  }

  const wanted = Array.isArray(index?.traits) ? index.traits : [];
  // A few at a time, not all at once: asked for together, the browser gives up on the ones past its limit
  // (net::ERR_INSUFFICIENT_RESOURCES) and those Traits are missing for the session. One that fails is asked for again.
  const read = async relative => {
    const response = await fetch(`${ROOT}/${relative}`);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return { relative, text: await response.text() };
  };
  const loaded = new Array(wanted.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < wanted.length) {
      const at = next++;
      const relative = wanted[at];
      for (let attempt = 1; attempt <= LOAD_ATTEMPTS; attempt++) {
        try {
          loaded[at] = await read(relative);
          break;
        }
        catch (error) {
          if (attempt === LOAD_ATTEMPTS) console.error(`DBU TTRPG | Could not read ${relative}.`, error);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(LOAD_AT_ONCE, wanted.length) }, worker));

  for (const file of loaded) {
    if (!file) continue;

    // The folder is the Trait's kind, and the one after it - when there is one - is
    // what it belongs to: traits/races/android/… are the Android's Racial Traits.
    const parts = file.relative.split("/");
    const placed = transformationPlace(parts);
    const kind = placed?.kind ?? parts[0];
    const owner = placed ? placed.owner : ((parts.length > 2) ? parts[1] : null);

    if (!KINDS[kind]) {
      console.warn(`DBU TTRPG | "${file.relative}" is in a folder this system does not know.`);
      continue;
    }

    const trait = parseTraitFile(file.text, file.relative);
    if (!trait.id || !trait.name) {
      console.warn(`DBU TTRPG | "${file.relative}" has no id or no name; skipping.`);
      continue;
    }
    if (traits.has(trait.id)) {
      console.warn(`DBU TTRPG | Trait id "${trait.id}" is defined more than once; keeping the first.`);
      continue;
    }

    traits.set(trait.id, {
      ...trait,
      kind,
      owner,
      // What a file inside a Transformation's folder belongs to - its id - and, the Transformation's own file, its type folder.
      ...(placed ? { transformation: placed.transformation, transformationFolder: placed.folder } : {}),
      priority: KINDS[kind].priority,
      path: file.relative
    });
  }

  const failed = loaded.filter(file => !file).length;
  if (failed) {
    ui.notifications?.warn(`DBU TTRPG | ${failed} trait file(s) could not be read. See the console.`);
  }
  console.log(`DBU TTRPG | Loaded ${traits.size} trait(s) from files`
    + (failed ? `, ${failed} failed` : ""));
}
