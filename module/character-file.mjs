/**
 * A character saved to a .json file and brought back from one - Settings' Export and Import (the owner's, 2026-12-22).
 *
 * The file is Foundry's own (the Actors list's "Export Data" writes the same, and reads this one): the whole Actor as it is kept - its
 * system data, Items, flags, token - with the world, system and version it came from. Brought in, it either takes the place of a character
 * already there - the same Actor, so its tokens, owners and folder stay - or makes a new one.
 *
 * Items keep their ids either way: what one gave another (`grantedBy`), a Transformation's Traits, a Fusion's all name each other by them.
 */

import { CHARACTER_TYPES } from "./actor-types.mjs";

const SYSTEM = "dbu-ttrpg";
const TYPE_LABELS = Object.freeze({ character: "Character", minion: "Minion", adversary: "Adversary", fusion: "Fusion" });
/** A kind of sheet with its article: "a Character", "an Adversary". */
const kindOf = type => `${(type === "adversary") ? "an" : "a"} ${TYPE_LABELS[type] ?? type}`;

/**
 * What answers a character changing in play, told this is not that (the update's options): a race changed puts every Factor Trait by
 * (race-traits.mjs), Life and Ki written are written to an Avatar's owner (combat.mjs) and to the other of a Fusion of Ki. The rest read what
 * was before the write from their "pre" hooks, which `noHook` leaves out: no Threshold crossed, no State entered.
 */
export const IMPORT_OPTIONS = Object.freeze({ diff: false, recursive: false, noHook: true, dbuRaceReset: true, dbuMirror: true, dbuKiLink: true });

/** Save a character to a file, by Foundry's own export. */
export function exportCharacter(actor) {
  return actor?.exportToJSON();
}

/**
 * A file's text read: `{ data }`, or `{ refused }` saying why it is not a character of this system. No Foundry call here - what is wrong
 * inside a character is Foundry's to say, as it is brought in.
 */
export function readCharacterFile(text) {
  let data = null;
  try { data = JSON.parse(String(text ?? "").replace(/^\uFEFF/, "")); }
  catch { return { refused: "That file is not a .json file, or it is damaged." }; }
  if (!data || (typeof data !== "object") || Array.isArray(data) || !data.name || !data.type || (typeof data.system !== "object") || !data.system) {
    return { refused: "That .json file holds no character." };
  }
  const from = String(data._stats?.exportSource?.systemId ?? data._stats?.systemId ?? "");
  if (from && (from !== SYSTEM)) return { refused: `That file is from another game system (${from}).` };
  if (!CHARACTER_TYPES.includes(data.type)) return { refused: `That file holds something else (${data.type}), not a character.` };
  return { data };
}

/** What the window says of a file: whose it is, how much it holds, the version it was saved with - and whether that one is newer than this. */
export function fileSummary(data, { version = "", raceName = id => id } = {}) {
  const race = data.system?.race ? raceName(data.system.race) : "";
  const saved = String(data._stats?.exportSource?.systemVersion ?? data._stats?.systemVersion ?? "");
  const items = Array.isArray(data.items) ? data.items.length : 0;
  return { name: data.name, type: TYPE_LABELS[data.type] ?? data.type, saved, items,
    line: [TYPE_LABELS[data.type] ?? data.type, race, `Power Level ${Number(data.system?.powerLevel) || 1}`, `${items} Item${(items === 1) ? "" : "s"}`]
      .filter(Boolean).join(" · "),
    newer: Boolean(saved && version) && newerVersion(saved, version) };
}

/** Whether version `a` is after `b`. */
function newerVersion(a, b) {
  const [x, y] = [a, b].map(each => String(each).split(".").map(part => Number.parseInt(part, 10) || 0));
  for (let at = 0; at < Math.max(x.length, y.length); at++) if ((x[at] ?? 0) !== (y[at] ?? 0)) return (x[at] ?? 0) > (y[at] ?? 0);
  return false;
}

/** Why a file may not take the place of this character, or "". Another kind of sheet has other tabs and rules: its own, a new one. */
export function overRefusal(actor, data) {
  if (actor?.isToken) return "This is a token's copy: open the character from the Actors list to replace it.";
  if (data.type !== actor?.type) {
    return `This sheet is ${kindOf(actor?.type)} and the file ${kindOf(data.type)}: it can only come in as a new one.`;
  }
  return "";
}

/**
 * Its ties to others - Allies, Minions, a Minion's Master, by their id in the world it was saved in - with those of this world alone. A new one
 * takes no Minion: a Minion has one Master, whom it has already where it is here.
 */
export function tiesKept(system, exists, { fresh = false } = {}) {
  const out = { ...system };
  for (const key of ["allies", "alliesHidden", "minions"]) {
    if (Array.isArray(out[key])) out[key] = (fresh && (key === "minions")) ? [] : out[key].filter(id => exists(id));
  }
  if (out.master && !exists(out.master)) out.master = "";
  return out;
}

/** A file's data as Foundry takes it: read and mended by its own rules (its older versions' too), without what is the world's it left. */
async function prepared(data, { fresh = false } = {}) {
  const document = await Actor.implementation.fromImport(foundry.utils.deepClone(data));
  const made = game.actors.fromCompendium(document);
  for (const key of ["_id", "folder", "sort"]) delete made[key];
  made.system = tiesKept(made.system, id => Boolean(game.actors.get(id)), { fresh });
  return made;
}

/** One saved with another version of the system: the Maneuvers it did not have yet, and its Traits' and Talents' effects as their files are now. */
async function broughtUpToDate(actor, saved) {
  if (saved === String(game.system.version)) return;
  try {
    const { coreManeuverItems } = await import("./use-maneuver.mjs");
    const { refreshTraitScripts } = await import("./race-traits.mjs");
    const { refreshTalentScripts } = await import("./talents.mjs");
    const given = new Set(actor.getFlag(SYSTEM, "coreGranted") ?? []);
    const held = new Set(actor.items.filter(item => item.type === "maneuver").flatMap(item => [item.system.maneuverId, item.name]));
    const missing = coreManeuverItems({ adversary: actor.type === "adversary" })
      .filter(entry => ![entry.system?.maneuverId, entry.name].some(key => held.has(key)) && !given.has(entry.system?.maneuverId));
    if (missing.length) await actor.createEmbeddedDocuments("Item", missing);
    await refreshTraitScripts(actor);
    await refreshTalentScripts(actor);
    await (await import("./gear.mjs")).mendGearEffects(actor, (await import("./effects/traits.mjs")).getTrait);
  } catch (error) {
    // In all the same: only this is left to do, by hand.
    console.error("DBU TTRPG | Bringing up to their files the Traits and Talents of", actor.name, error);
    ui.notifications.warn(`${actor.name} is in, but its Traits and Talents could not be brought up to this version: use Settings' Refresh buttons.`);
  }
}

/**
 * The file in place of a character there: all of it, but which Actor it is, whose, and where it is kept.
 *
 * An Item there already by the same id - the same character's, saved before - is one Foundry changes key by key, whatever is told of the
 * Actor: what it has gained since would stay, and one of another type stop it all. Its data and flags are written whole. In one write, so
 * there is no moment with half of each.
 */
export async function importOver(actor, data) {
  const made = await prepared(data);
  delete made.ownership;
  const whole = value => foundry.data.operators.ForcedReplacement.create(value);
  made.items = made.items.map(item => (actor.items.has(item._id) ? { ...item, system: whole(item.system), flags: whole(item.flags ?? {}) } : item));
  // Refused - not theirs to change, data Foundry will not take - it answers nothing, and says why itself: no success to tell of.
  if (!await actor.update(made, { ...IMPORT_OPTIONS })) return null;
  await broughtUpToDate(actor, fileSummary(data).saved);
  return actor;
}

/** The file as a new character, beside `folder`'s, its owner whoever brings it in. */
export async function importNew(data, folder = null) {
  const made = await prepared(data, { fresh: true });
  // `noHook`: what a character made from nothing is given (its first Life and Ki, the Core Maneuvers) this one has.
  const actor = await Actor.implementation.create({ ...made, folder }, { noHook: true, keepEmbeddedIds: true });
  if (actor) await broughtUpToDate(actor, fileSummary(data).saved);
  return actor ?? null;
}

/** A .json file picked from the player's computer: its text, or null where none was. */
export function pickFile() {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => resolve(input.files?.[0] ? foundry.utils.readTextFromFile(input.files[0]) : null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/**
 * Settings' Import: the file picked, then what it holds and where it goes - in this character's place, all of it lost but in the copy saved
 * first (ticked), or as a new one, for whoever may make Actors. What was made or changed, or null.
 */
export async function importCharacter(actor) {
  const text = await pickFile();
  if (text === null) return null;
  const { data, refused } = readCharacterFile(text);
  if (refused) {
    ui.notifications.warn(refused);
    return null;
  }
  const { raceName } = await import("./racial.mjs");
  const about = fileSummary(data, { version: String(game.system.version ?? ""), raceName });
  const why = overRefusal(actor, data);
  const mayMake = Boolean(game.user.can("ACTOR_CREATE"));
  if (why && !mayMake) {
    ui.notifications.warn(`${why} You may not make Actors in this world: ask the ARC.`);
    return null;
  }
  const escape = Handlebars.escapeExpression;
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"], window: { title: `Import ${about.name}` }, position: { width: 460 },
    content: `<p><b>${escape(about.name)}</b><br>${escape(about.line)}</p>
      ${about.saved ? `<p class="dbu-respond-hint">Saved with version ${escape(about.saved)} of the system.${
        about.newer ? " This world's is older: what is new in it may be lost." : ""}</p>` : ""}
      ${why ? `<p class="dbu-respond-hint">${escape(why)}</p>`
        : `<p class="dbu-respond-hint">Replacing ${escape(actor.name)} loses everything it has now.</p>
      <label class="dbu-respond-option"><input type="checkbox" name="copy" checked/>
        <span class="dbu-respond-name">Save a copy of ${escape(actor.name)} first</span></label>`}`,
    buttons: [
      ...(why ? [] : [{ action: "over", label: `Replace ${actor.name}`,
        callback: (event, button, dialog) => ({ over: true, copy: Boolean(dialog.element.querySelector('[name="copy"]')?.checked) }) }]),
      ...(mayMake ? [{ action: "new", label: "As a new character", callback: () => ({ over: false }) }] : []),
      { action: "cancel", label: "Cancel", default: true, callback: () => null }],
    rejectClose: false
  });
  if (!picked || (typeof picked !== "object")) return null;
  try {
    if (picked.over && picked.copy) exportCharacter(actor);
    const made = picked.over ? await importOver(actor, data) : await importNew(data, actor.folder?.id ?? null);
    if (!made) return null;
    ui.notifications.info(picked.over ? `${made.name} brought in from the file.` : `${made.name} made from the file.`);
    if (!picked.over) made.sheet?.render(true);
    return made;
  } catch (error) {
    console.error("DBU TTRPG | Import", error);
    ui.notifications.error(`${about.name} could not be brought in: ${error.message}`);
    return null;
  }
}
