/**
 * What a Clash's settling changed, kept so a reroll that turns the Clash can take it back (the owner's, 2026-12-20: "a Clash rerolled into
 * the other side's win after it was settled" - every outcome, not only a Grapple's or a `winEffects`'s).
 *
 * A Clash is settled once it has a result (chat.mjs settleClashEffects): a hundred-odd outcomes, each its own settler. Rather than a way back
 * written for each, the settling is journaled: while it runs, every update this client makes to either side of the Clash - the two Actors and
 * their Items - is noted with what it held before; Items made or deleted on them too. Rerolled into the other side's win (chat.mjs
 * clashTurned), the journal is played back before the Clash is settled again:
 *  - a value is put back only where it still holds what the settling left - changed since, it is left as it is (and said, the table's);
 *  - a journal kept while another Clash was settling beside it ("mixed") cannot tell the two apart: nothing is put back, the table's;
 *  - a Grapple Check's and a `winEffects`'s outcomes have their own way back (grappleTurned, winEffectsTurned) and are kept out of it
 *    (`withoutJournal`), so nothing is taken back twice.
 * Tokens are left out on purpose: a token moved by hand while a settling waited on a question is the GM's, not the Clash's. Chat cards
 * (notes, offers) stay as they are, and what a player's own client did with a Triggered effect is not this client's to journal.
 */

/** The journals recording now. More than one at once: each marked mixed. */
const ACTIVE = new Set();
let registered = false;

/** Keys not taken back: the document's own bookkeeping. */
const SKIP = new Set(["_id", "_stats", "type", "folder", "sort", "ownership"]);

/**
 * The key a change is noted under: a whole field of `system` ("system.conditions", "system.life"), one flag ("flags.dbu-ttrpg.timeHolds"),
 * or a top-level field ("name"). Put back whole - a field replaced by a ForcedReplacement and one changed key by key alike.
 */
export function journalKeyOf(path) {
  const parts = String(path ?? "").split(".").map(part => part.replace(/^-=/, ""));
  if (parts[0] === "flags") return parts.slice(0, 3).join(".");
  if (parts[0] === "system") return parts.slice(0, 2).join(".");
  return parts[0];
}

/** The keys an update's `changes` touches (journalKeyOf), its bookkeeping left out. */
export function journalKeysOf(changes) {
  const flat = foundry.utils.flattenObject(changes ?? {});
  return [...new Set(Object.keys(flat).map(journalKeyOf).filter(key => key && !SKIP.has(key.split(".")[0])))];
}

const clone = value => ((value === undefined) ? undefined : foundry.utils.deepClone(value));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Whether a document belongs to the Clash's two sides: one of them, or an Item one of them holds. */
function partyOf(journal, doc) {
  if (!doc) return false;
  return journal.parties.has(doc.uuid) || journal.parties.has(doc.parent?.uuid ?? "");
}

/** Noted for every journal recording - a key once, its first value before. */
function note(doc, changes) {
  for (const journal of ACTIVE) {
    if (journal.paused || !partyOf(journal, doc)) continue;
    for (const key of journalKeysOf(changes)) {
      const id = `${doc.uuid}|${key}`;
      if (journal.seen.has(id)) continue;
      journal.seen.add(id);
      journal.entries.push({ kind: "update", uuid: doc.uuid, key, before: clone(foundry.utils.getProperty(doc._source ?? doc, key)) });
    }
  }
}

/** The hooks, once: on this client's own updates (pre* hooks run only where the change is made). */
export function registerClashJournal() {
  if (registered || !globalThis.Hooks) return;
  registered = true;
  Hooks.on("preUpdateActor", (actor, changes) => { if (ACTIVE.size) note(actor, changes); });
  Hooks.on("preUpdateItem", (item, changes) => { if (ACTIVE.size) note(item, changes); });
  Hooks.on("createItem", (item, options, userId) => {
    if (!ACTIVE.size || (userId !== game.user?.id)) return;
    for (const journal of ACTIVE) if (!journal.paused && partyOf(journal, item)) journal.entries.push({ kind: "create", uuid: item.uuid });
  });
  Hooks.on("preDeleteItem", item => {
    if (!ACTIVE.size) return;
    for (const journal of ACTIVE) {
      if (!journal.paused && partyOf(journal, item)) journal.entries.push({ kind: "delete", parentUuid: item.parent?.uuid ?? "", data: item.toObject() });
    }
  });
}

/** Begin journaling a settling: its two sides' uuids. */
export function startJournal(parties = []) {
  registerClashJournal();
  const journal = { parties: new Set(parties.filter(Boolean)), entries: [], seen: new Set(), paused: 0, mixed: false };
  if (ACTIVE.size) {
    journal.mixed = true;
    for (const other of ACTIVE) other.mixed = true;
  }
  ACTIVE.add(journal);
  return journal;
}

/**
 * Stop it: what it kept, as the Clash's card stores it - each update with what it held after, read now (so a change made since can be
 * told from it when it is played back).
 */
export function stopJournal(journal, find = uuid => fromUuidSync(uuid)) {
  ACTIVE.delete(journal);
  // An Item the settling changed and then deleted: what it held after is read off what was kept as it was deleted.
  const deletedAs = uuid => journal.entries.find(each => (each.kind === "delete") && (`${each.parentUuid}.Item.${each.data?._id}` === uuid))?.data;
  const entries = journal.entries.map(entry => {
    if (entry.kind !== "update") return entry;
    const doc = find(entry.uuid);
    const source = doc ? (doc._source ?? doc) : (deletedAs(entry.uuid) ?? {});
    return { ...entry, after: clone(foundry.utils.getProperty(source, entry.key)) };
  }).filter(entry => (entry.kind !== "update") || !same(entry.before, entry.after));
  return { entries, mixed: Boolean(journal.mixed) };
}

/** `work` run with every journal recording now set aside - a Grapple Check's and a `winEffects`'s own way back are theirs. */
export async function withoutJournal(work) {
  const paused = [...ACTIVE];
  for (const journal of paused) journal.paused += 1;
  try {
    return await work();
  } finally {
    for (const journal of paused) journal.paused -= 1;
  }
}

/** One key put back: deleted where it held nothing, replaced whole where it is an object. */
function backTo(key, before) {
  if (before === undefined) {
    const parts = key.split(".");
    return { [`${parts.slice(0, -1).join(".")}.-=${parts[parts.length - 1]}`]: null };
  }
  const isObject = (before !== null) && (typeof before === "object") && !Array.isArray(before);
  const forced = globalThis.foundry?.data?.operators?.ForcedReplacement;
  return { [key]: (isObject && forced) ? forced.create(before) : before };
}

/**
 * Play a journal back (on the GM's client, where a Clash is settled): `{ reverted, left, mixed }` - how many things were put back, how many
 * were left because they changed since, and whether it was mixed (then nothing is put back).
 */
export async function revertJournal(kept, find = uuid => fromUuidSync(uuid)) {
  const entries = kept?.entries ?? [];
  if (kept?.mixed) return { reverted: 0, left: entries.length, mixed: true };
  let reverted = 0;
  let left = 0;
  // Deleted by the settling: made again first, as it was when deleted - so what was changed on it before is put back on it below.
  for (const entry of [...entries].reverse().filter(each => each.kind === "delete")) {
    const parent = find(entry.parentUuid);
    if (parent && !parent.items?.get?.(entry.data?._id)) {
      await parent.createEmbeddedDocuments("Item", [entry.data], { keepId: true });
      reverted += 1;
    } else left += 1;
  }
  const changes = new Map();
  for (const entry of entries.filter(each => each.kind === "update")) {
    const doc = find(entry.uuid);
    if (!doc) { left += 1; continue; }
    if (!same(foundry.utils.getProperty(doc._source ?? doc, entry.key), entry.after)) { left += 1; continue; }
    changes.set(doc, { ...(changes.get(doc) ?? {}), ...backTo(entry.key, entry.before) });
    reverted += 1;
  }
  for (const [doc, update] of changes) await doc.update(update);
  // Made by the settling: deleted, where still there.
  for (const entry of entries.filter(each => each.kind === "create")) {
    const doc = find(entry.uuid);
    if (doc) { await doc.delete(); reverted += 1; } else left += 1;
  }
  return { reverted, left, mixed: false };
}
