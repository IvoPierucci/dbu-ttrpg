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

/** A value that is Foundry's deletion operator (Foundry 14's `_del`, or a ForcedDeletion). */
function isDeletion(value) {
  const Op = globalThis.foundry?.data?.operators?.ForcedDeletion;
  return Boolean(value && ((value === globalThis._del) || ((typeof Op === "function") && (value instanceof Op))));
}

/** A value that is a forced replacement (conditions.mjs replaceObject). */
function isForced(value) {
  const Op = globalThis.foundry?.data?.operators?.ForcedReplacement;
  return Boolean(value && (typeof Op === "function") && (value instanceof Op));
}

/**
 * A forced replacement's own value - Foundry's `ForcedReplacement.get` (its JSON is the operator's, `{__$OPERATOR$__, value}`, not the
 * value), copied.
 */
function forcedValue(value) {
  const Op = globalThis.foundry?.data?.operators?.ForcedReplacement;
  return clone((typeof Op?.get === "function") ? Op.get(value) : value);
}

/**
 * What `key` will hold once `changes` lands on a document holding `before` there - worked out here, for a change relayed to the GM
 * (requestActorUpdate): it is written on another client, after this settling has ended. Deletions ("-=key" or the operator), a forced
 * replacement whole, an object key by key.
 */
export function afterChanges(key, before, changes) {
  const holder = {};
  if (before !== undefined) foundry.utils.setProperty(holder, key, clone(before));
  const put = (path, value) => {
    const legacy = /^(.*?)\.?-=([^.]+)$/.exec(path);
    if (legacy || isDeletion(value)) {
      const at = legacy ? (legacy[1] ? `${legacy[1]}.${legacy[2]}` : legacy[2]) : path;
      const parts = at.split(".");
      const parent = parts.length > 1 ? foundry.utils.getProperty(holder, parts.slice(0, -1).join(".")) : holder;
      if (parent && (typeof parent === "object")) delete parent[parts[parts.length - 1]];
      return;
    }
    if (isForced(value)) return foundry.utils.setProperty(holder, path, forcedValue(value));
    if (value && (typeof value === "object") && !Array.isArray(value)) {
      for (const [inner, each] of Object.entries(value)) put(`${path}.${inner}`, each);
      return;
    }
    foundry.utils.setProperty(holder, path, clone(value));
  };
  for (const [path, value] of Object.entries(changes ?? {})) put(path, value);
  return clone(foundry.utils.getProperty(holder, key));
}

/**
 * Noted for every journal recording - a key once, its first value before. `relayed`: a change this client sends to the GM to make (it does
 * not own the document): its value after worked out now (afterChanges), the GM's write landing after the settling ends - and, noted again
 * for the same key, worked out onward from the last.
 */
function note(doc, changes, { relayed = false } = {}) {
  for (const journal of ACTIVE) {
    if (journal.paused || !partyOf(journal, doc)) continue;
    for (const key of journalKeysOf(changes)) {
      const id = `${doc.uuid}|${key}`;
      const had = journal.entries.find(entry => (entry.kind === "update") && (`${entry.uuid}|${entry.key}` === id));
      if (had) {
        if (relayed || had.relayed) had.after = afterChanges(key, ("after" in had) ? had.after : clone(foundry.utils.getProperty(doc._source ?? doc, key)), changes);
        if (relayed) had.relayed = true;
        continue;
      }
      const before = clone(foundry.utils.getProperty(doc._source ?? doc, key));
      journal.entries.push({ kind: "update", uuid: doc.uuid, key, before, ...(relayed ? { relayed: true, after: afterChanges(key, before, changes) } : {}) });
    }
  }
}

/** A change this client relays to the GM (chat.mjs requestActorUpdate): noted, as its own would be by the hooks. */
export function noteRelayed(doc, changes) {
  if (ACTIVE.size && doc) note(doc, changes, { relayed: true });
}

/** An Item this client asks the GM to delete (chat.mjs requestDeleteItem): noted with what it is now. */
export function noteRelayedDelete(item) {
  if (!ACTIVE.size || !item) return;
  for (const journal of ACTIVE) {
    if (!journal.paused && partyOf(journal, item)) journal.entries.push({ kind: "delete", parentUuid: item.parent?.uuid ?? "", data: item.toObject() });
  }
}

/** An Item this client asks the GM to make (chat.mjs requestCreateItem): which one is not known here - counted, the table's to take back. */
export function noteRelayedCreate(actor) {
  if (!ACTIVE.size || !actor) return;
  for (const journal of ACTIVE) if (!journal.paused && partyOf(journal, actor)) journal.unknown = (journal.unknown ?? 0) + 1;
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
  const journal = { parties: new Set(parties.filter(Boolean)), entries: [], paused: 0, mixed: false };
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
    if ((entry.kind !== "update") || entry.relayed) return entry;
    const doc = find(entry.uuid);
    const source = doc ? (doc._source ?? doc) : (deletedAs(entry.uuid) ?? {});
    return { ...entry, after: clone(foundry.utils.getProperty(source, entry.key)) };
  }).filter(entry => (entry.kind !== "update") || !same(entry.before, entry.after));
  return { entries, mixed: Boolean(journal.mixed), ...(journal.unknown ? { unknown: journal.unknown } : {}) };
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

/** `{ "<path>": deletion }` as the Foundry running asks for it (Foundry 14's operator, or the legacy key) - deletions.mjs unset, without its import. */
function unsetKey(path) {
  const Op = globalThis.foundry?.data?.operators?.ForcedDeletion;
  const op = globalThis._del ?? ((typeof Op === "function") ? new Op() : null);
  if (op) return { [path]: op };
  const at = String(path).lastIndexOf(".");
  return { [`${String(path).slice(0, at + 1)}-=${String(path).slice(at + 1)}`]: null };
}

const plainObject = value => Boolean(value) && (typeof value === "object") && !Array.isArray(value);

/**
 * One key put back from what it holds now to what it held before, as a flat update: a key it did not have taken off, an object put back key
 * by key with the keys it gained taken off - so it lands the same written here or relayed to the GM (a forced replacement does not survive
 * the socket).
 */
export function backTo(key, before, now) {
  if (before === undefined) return unsetKey(key);
  if (!plainObject(before) || !plainObject(now)) return { [key]: clone(before) };
  const update = {};
  for (const inner of Object.keys(now)) if (!(inner in before)) Object.assign(update, unsetKey(`${key}.${inner}`));
  for (const [inner, value] of Object.entries(before)) {
    if (!same(value, now[inner])) Object.assign(update, backTo(`${key}.${inner}`, value, now[inner]));
  }
  return update;
}

/**
 * An update to be relayed to the GM (chat.mjs requestActorUpdate), its forced replacements of a whole object turned into what changes in it
 * against `doc` as this client holds it - each key set or taken off. Worked out from this client's copy, a whole object would undo a change
 * relayed a moment before and not yet back (two stacks of a Resource gained one after the other: the first lost). The rest as it was.
 */
export function relayedChanges(doc, changes) {
  const out = {};
  for (const [key, value] of Object.entries(changes ?? {})) {
    if (!isForced(value)) { out[key] = value; continue; }
    const wanted = forcedValue(value);
    const now = foundry.utils.getProperty(doc?._source ?? doc ?? {}, key);
    if (plainObject(wanted) && plainObject(now)) Object.assign(out, backTo(key, wanted, now));
    else out[key] = value;
  }
  return out;
}

/** How a journal is played back by default: on the documents themselves (the client owning them). chat.mjs passes its relays. */
const DIRECT = {
  update: (doc, changes) => doc.update(changes),
  create: (parent, data) => parent.createEmbeddedDocuments("Item", [data], { keepId: true }),
  remove: doc => doc.delete()
};

/**
 * Play a journal back (on the GM's client, where a Clash is settled): `{ reverted, left, mixed }` - how many things were put back, how many
 * were left because they changed since, and whether it was mixed (then nothing is put back).
 */
export async function revertJournal(kept, find = uuid => fromUuidSync(uuid), io = DIRECT) {
  // Another Clash settling on this client meanwhile: what is put back here is not its own - kept out of its journal, and that journal
  // marked mixed (it can no longer tell its own changes from these).
  for (const journal of ACTIVE) journal.mixed = true;
  return withoutJournal(() => playBack(kept, find, io));
}

/** Until `test` holds, looked at every 50 ms, `ms` at most: whether it came to hold. */
async function until(test, ms) {
  const end = Date.now() + Math.max(0, Number(ms) || 0);
  while (!test()) {
    if (Date.now() >= end) return false;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  return true;
}

async function playBack(kept, find, io) {
  const entries = kept?.entries ?? [];
  if (kept?.mixed) return { reverted: 0, left: entries.length + (Number(kept.unknown) || 0), mixed: true };
  let reverted = 0;
  // Items made through the GM, which this client could not name: the table's.
  let left = Number(kept?.unknown) || 0;
  // Relayed to the GM (io.wait): written there and come back here a moment later - waited for, step by step, so the Clash settled again
  // after this reads what was put back, not what the first settling left (a Life Point loss written over the Life Points given back).
  let late = false;
  const landed = async test => { if (!(await until(test, io.wait ?? 0))) late = true; };
  // Deleted by the settling: made again first, as it was when deleted - so what was changed on it before is put back on it below.
  const made = [];
  for (const entry of [...entries].reverse().filter(each => each.kind === "delete")) {
    const parent = find(entry.parentUuid);
    if (parent && !parent.items?.get?.(entry.data?._id)) {
      await io.create(parent, entry.data);
      made.push([parent, entry.data?._id]);
      reverted += 1;
    } else left += 1;
  }
  if (made.length) await landed(() => made.every(([parent, id]) => parent.items?.get?.(id)));
  const changes = new Map();
  const back = [];
  for (const entry of entries.filter(each => each.kind === "update")) {
    const doc = find(entry.uuid);
    if (!doc) { left += 1; continue; }
    const now = foundry.utils.getProperty(doc._source ?? doc, entry.key);
    if (!same(now, entry.after)) { left += 1; continue; }
    changes.set(doc, { ...(changes.get(doc) ?? {}), ...backTo(entry.key, entry.before, clone(now)) });
    back.push([entry.uuid, entry.key, entry.before]);
    reverted += 1;
  }
  for (const [doc, update] of changes) await io.update(doc, update);
  if (back.length) await landed(() => back.every(([uuid, key, before]) => same(foundry.utils.getProperty(find(uuid)?._source ?? find(uuid) ?? {}, key), before)));
  // Made by the settling: deleted, where still there.
  const gone = [];
  for (const entry of entries.filter(each => each.kind === "create")) {
    const doc = find(entry.uuid);
    if (doc) { await io.remove(doc); gone.push(entry.uuid); reverted += 1; } else left += 1;
  }
  if (gone.length) await landed(() => gone.every(uuid => !find(uuid)));
  return { reverted, left, mixed: false, ...(late ? { late: true } : {}) };
}
