/**
 * A Clash's journal (module/clash-journal.mjs): what a settling changes on either side of the Clash, kept so a reroll that turns the
 * Clash can put it back (the owner's, 2026-12-20). The hooks are stubbed and fired by hand, as Foundry fires them on the client making the
 * change; the documents are plain objects holding `_source`.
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
// A forced replacement stands for the value itself here: the stub's update replaces whatever it is given whole.
// As Foundry 14's: its JSON is the operator's, not its value - read through the static `get`.
const INNER = Symbol("value");
class ForcedReplacement {
  static create(value) { const made = new ForcedReplacement(); made[INNER] = foundry.utils.deepClone(value); return made; }
  static get(value) { return (value instanceof ForcedReplacement) ? value[INNER] : value; }
  toJSON() { return { "__$OPERATOR$__": "ForcedReplacement", value: this[INNER] }; }
}
globalThis.foundry.data = { operators: { ForcedReplacement } };
const hooks = {};
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };
globalThis.game = { user: { id: "gm" } };

let failures = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
}

const J = await import(modUrl("clash-journal.mjs"));

// --- Keys -------------------------------------------------------------------------------------------------------------------------
check("a change noted under its whole system field, its one flag, or its top-level field; bookkeeping left out",
  [J.journalKeyOf("system.life.value"), J.journalKeyOf("flags.dbu-ttrpg.timeHolds.0.uuid"), J.journalKeyOf("name"),
   J.journalKeyOf("system.-=conditions"), J.journalKeysOf({ system: { life: { value: 3 }, conditions: { shaken: 1 } }, _id: "x", "flags.dbu-ttrpg.a": 1 })],
  ["system.life", "flags.dbu-ttrpg.timeHolds", "name", "system.conditions", ["system.life", "system.conditions", "flags.dbu-ttrpg.a"]]);

// --- Stub documents ---------------------------------------------------------------------------------------------------------------
const docs = new Map();
const find = uuid => docs.get(uuid) ?? null;
function makeDoc(uuid, source, parent = null) {
  const doc = { uuid, _source: foundry.utils.deepClone(source), parent, items: new Map(), deleted: false };
  const apply = changes => {
    for (const [key, value] of Object.entries(foundry.utils.flattenObject(changes))) {
      if (key.includes("-=")) {
        const parts = key.split(".");
        const last = parts.pop().replace(/^-=/, "");
        const holder = foundry.utils.getProperty(doc._source, parts.join("."));
        if (holder) delete holder[last];
      } else if (value === undefined) {
        // Foundry leaves a key written as undefined as it was: only "-=key" takes one off.
        continue;
      } else foundry.utils.setProperty(doc._source, key.replace(/\.forced$/, ""), foundry.utils.deepClone(value));
    }
  };
  doc.update = async changes => {
    hooks.preUpdateActor?.(doc, changes);
    apply(changes);
  };
  // Forced replacements come through flattenObject as `<key>.forced.<inner>`: put the whole object back where it is written that way.
  const plain = doc.update;
  doc.update = async changes => {
    const forced = Object.entries(changes).filter(([, value]) => value instanceof ForcedReplacement);
    if (!forced.length) return plain(changes);
    hooks.preUpdateActor?.(doc, changes);
    for (const [key, value] of forced) foundry.utils.setProperty(doc._source, key, foundry.utils.deepClone(ForcedReplacement.get(value)));
    apply(Object.fromEntries(Object.entries(changes).filter(([key]) => !forced.some(([k]) => k === key))));
  };
  doc.delete = async () => { hooks.preDeleteItem?.(doc); doc.deleted = true; docs.delete(uuid); parent?.items.delete(uuid.split(".").pop()); };
  doc.toObject = () => ({ ...foundry.utils.deepClone(doc._source), _id: uuid.split(".").pop() });
  doc.createEmbeddedDocuments = async (type, list) => {
    for (const data of list) {
      const item = makeDoc(`${uuid}.Item.${data._id}`, data, doc);
      doc.items.set(data._id, item);
      hooks.createItem?.(item, {}, "gm");
    }
  };
  docs.set(uuid, doc);
  return doc;
}

// --- A settling journaled, then played back -----------------------------------------------------------------------------------------
{
  const goku = makeDoc("Actor.goku", { system: { life: { value: 50, max: 80 }, conditions: {} }, flags: { "dbu-ttrpg": {} } });
  const frieza = makeDoc("Actor.frz", { system: { life: { value: 40 }, conditions: { shaken: 1 } }, flags: { "dbu-ttrpg": {} } });
  const bystander = makeDoc("Actor.by", { system: { life: { value: 10 } } });
  const sword = makeDoc("Actor.frz.Item.sw", { name: "Sword", system: { equipped: true } }, frieza);
  frieza.items.set("sw", sword);

  const journal = J.startJournal(["Actor.goku", "Actor.frz"]);
  await frieza.update({ "system.life.value": 30 });
  await frieza.update({ "system.life.value": 25 });
  await frieza.update({ "system.conditions": foundry.data.operators.ForcedReplacement.create({ shaken: 1, prone: 1 }) });
  await goku.update({ "flags.dbu-ttrpg.held": { uuid: "Actor.frz" } });
  await bystander.update({ "system.life.value": 1 });
  // An Item's own change is an Item's (preUpdateItem); disarmed: deleted.
  hooks.preUpdateItem(sword, { "system.equipped": false });
  sword._source.system.equipped = false;
  await sword.delete();
  // One made on Goku.
  await goku.createEmbeddedDocuments("Item", [{ _id: "mark", name: "Mark" }]);
  // Set aside: a Grapple's own (withoutJournal).
  await J.withoutJournal(() => goku.update({ "system.life.value": 49 }));
  const kept = J.stopJournal(journal, find);

  check("journaled: each key once, its first value before and its value after; not the bystander's; not what was set aside; an Item "
    + "deleted and one made",
    [kept.mixed, kept.entries.map(entry => [entry.kind, entry.uuid ?? entry.parentUuid, entry.key ?? "", entry.before ?? null, entry.after ?? null])],
    [false, [["update", "Actor.frz", "system.life", { value: 40 }, { value: 25 }],
      ["update", "Actor.frz", "system.conditions", { shaken: 1 }, { shaken: 1, prone: 1 }],
      ["update", "Actor.goku", "flags.dbu-ttrpg.held", null, { uuid: "Actor.frz" }],
      ["update", "Actor.frz.Item.sw", "system.equipped", true, false],
      ["delete", "Actor.frz", "", null, null],
      ["create", "Actor.goku.Item.mark", "", null, null]]]);

  // Since then: Goku's flag changed again by something else - left as it is.
  goku._source.flags["dbu-ttrpg"].held = { uuid: "Actor.other" };
  const back = await J.revertJournal(kept, find);
  check("played back: Life Points and Conditions as they were, the Item made again as it was, the one made deleted; the flag changed since "
    + "left (one), the bystander untouched; the Item made again first, so its own change is put back on it too",
    [back, frieza._source.system.life, frieza._source.system.conditions, Boolean(frieza.items.get("sw")), frieza.items.get("sw")?._source?.system?.equipped,
     docs.has("Actor.goku.Item.mark"), goku._source.flags["dbu-ttrpg"].held, bystander._source.system.life.value, goku._source.system.life.value],
    [{ reverted: 5, left: 1, mixed: false }, { value: 40 }, { shaken: 1 }, true, true, false, { uuid: "Actor.other" }, 1, 49]);
}

// --- A key that held nothing before: deleted on the way back ------------------------------------------------------------------------
{
  const vegeta = makeDoc("Actor.veg", { system: { states: {} }, flags: { "dbu-ttrpg": { other: 1 } } });
  const journal = J.startJournal(["Actor.veg"]);
  await vegeta.update({ "flags.dbu-ttrpg.berserkRound": "c1:2" });
  // Written as it already was: nothing to put back, not kept.
  await vegeta.update({ "flags.dbu-ttrpg.other": 1 });
  // Set aside, then not: what comes after is journaled again.
  await J.withoutJournal(async () => {});
  await vegeta.update({ "system.states": { raging: 1 } });
  // An Item made on them by another user's own client: theirs, not this one's.
  hooks.createItem({ uuid: "Actor.veg.Item.p", parent: vegeta }, {}, "player");
  const kept = J.stopJournal(journal, find);
  const keys = kept.entries.map(entry => `${entry.kind}:${entry.key ?? entry.uuid}`);
  await J.revertJournal(kept, find);
  check("a flag the settling added: taken off again (the key gone, not left empty), the others kept; one written as it was not kept; journaled "
    + "again after a pause; another user's Item not this client's",
    [vegeta._source.flags["dbu-ttrpg"], "berserkRound" in vegeta._source.flags["dbu-ttrpg"], keys, vegeta._source.system.states],
    [{ other: 1 }, false, ["update:flags.dbu-ttrpg.berserkRound", "update:system.states"], {}]);
}

// --- Two settlings at once: both mixed, nothing put back ------------------------------------------------------------------------------
{
  const a = makeDoc("Actor.a", { system: { life: { value: 9 } } });
  const b = makeDoc("Actor.b", { system: { life: { value: 9 } } });
  const one = J.startJournal(["Actor.a"]);
  const two = J.startJournal(["Actor.b"]);
  await a.update({ "system.life.value": 1 });
  await b.update({ "system.life.value": 2 });
  const keptOne = J.stopJournal(one, find);
  const keptTwo = J.stopJournal(two, find);
  const back = await J.revertJournal(keptOne, find);
  // A third, alone after both ended: not mixed.
  const three = J.startJournal(["Actor.a"]);
  const keptThree = J.stopJournal(three, find);
  const backUnknown = await J.revertJournal({ ...keptOne, unknown: 2 }, find);
  check("two settlings at once: both mixed, nothing put back (Items made through the GM counted left too); one alone after them, not mixed; "
    + "nothing changed, nothing kept",
    [keptOne.mixed, keptTwo.mixed, back, backUnknown, a._source.system.life.value, keptThree.mixed, keptThree.entries.length],
    [true, true, { reverted: 0, left: 1, mixed: true }, { reverted: 0, left: 3, mixed: true }, 1, false, 0]);
}

// --- A change relayed to the GM: what it will hold worked out here; put back key by key -----------------------------------------------
{
  check("afterChanges: a value; a key taken off (legacy); a forced replacement whole; an object key by key; a key not its own left alone",
    [J.afterChanges("system.life", { value: 9, max: 20 }, { "system.life.value": 4 }),
     J.afterChanges("flags.dbu-ttrpg.held", { a: 1 }, { "flags.dbu-ttrpg.-=held": null }),
     J.afterChanges("system.conditions", { shaken: 1, prone: 1 }, { "system.conditions": ForcedReplacement.create({ broken: 1 }) }),
     J.afterChanges("system.conditions", { shaken: 1 }, { system: { conditions: { prone: 1 } } }),
     J.afterChanges("system.life", { value: 9 }, { "system.ki.value": 1 })],
    [{ value: 4, max: 20 }, undefined, { broken: 1 }, { shaken: 1, prone: 1 }, { value: 9 }]);
  check("backTo: a key it did not have taken off; an object back key by key, the keys it gained taken off; a value as it was",
    [J.backTo("flags.dbu-ttrpg.held", undefined, { a: 1 }), J.backTo("system.conditions", { shaken: 1 }, { shaken: 2, prone: 1 }),
     J.backTo("system.life", { value: 9, max: 20 }, { value: 4, max: 20 }), J.backTo("system.timed", [1], [1, 2]),
     J.backTo("flags.dbu-ttrpg.hold", { a: 1 }, null)],
    [{ "flags.dbu-ttrpg.-=held": null }, { "system.conditions.-=prone": null, "system.conditions.shaken": 1 }, { "system.life.value": 9 },
     { "system.timed": [1] }, { "flags.dbu-ttrpg.hold": { a: 1 } }]);

  // A player's client settling: Cell is not theirs - his changes relayed (noteRelayed), an Item of his deleted through the GM
  // (noteRelayedDelete), one made through the GM (noteRelayedCreate). The GM's writes land after the settling ends.
  const cell = makeDoc("Actor.cell", { system: { life: { value: 70 }, conditions: { shaken: 1 } } });
  const ring = makeDoc("Actor.cell.Item.ring", { name: "Ring", system: {} }, cell);
  cell.items.set("ring", ring);
  const gohan = makeDoc("Actor.gohan", { system: { life: { value: 30 } } });
  const journal = J.startJournal(["Actor.cell", "Actor.gohan"]);
  J.noteRelayed(cell, { "system.life.value": 60 });
  J.noteRelayed(cell, { "system.life.value": 55 });
  // Onward from what was relayed, not from what this client still holds: the Maximum beside the 55.
  J.noteRelayed(cell, { "system.life.max": 99 });
  J.noteRelayed(cell, { "system.conditions": ForcedReplacement.create({ shaken: 1, prone: 1 }) });
  J.noteRelayedDelete(ring);
  J.noteRelayedCreate(cell);
  const krillin = makeDoc("Actor.krillin", { system: { life: { value: 5 } } });
  J.noteRelayed(krillin, { "system.life.value": 1 });
  J.noteRelayedCreate(krillin);
  const kept = J.stopJournal(journal, find);
  check("relayed: noted with what it will hold (worked out onward, 70 to 60 to 55); a deletion with the Item as it is; an Item made counted; "
    + "not one who is no side of it",
    [kept.entries.map(entry => [entry.kind, entry.key ?? "", entry.before ?? null, entry.after ?? null]), kept.unknown],
    [[["update", "system.life", { value: 70 }, { value: 55, max: 99 }], ["update", "system.conditions", { shaken: 1 }, { shaken: 1, prone: 1 }],
      ["delete", "", null, null]], 1]);
  // The GM's writes land.
  cell._source.system.life.value = 55;
  cell._source.system.life.max = 99;
  cell._source.system.conditions = { shaken: 1, prone: 1 };
  await ring.delete();
  // Played back on a client that owns neither: through the relays (io), the made Item counted left.
  const calls = [];
  const io = { update: async (doc, changes) => { calls.push(["update", doc.uuid, changes]); await doc.update(changes); },
    create: async (parent, data) => { calls.push(["create", parent.uuid, data._id]); await parent.createEmbeddedDocuments("Item", [data]); },
    remove: async doc => { calls.push(["remove", doc.uuid]); await doc.delete(); } };
  // A Clash settling on this client meanwhile: marked mixed, and the play-back kept out of it.
  const other = J.startJournal(["Actor.cell"]);
  const back = await J.revertJournal(kept, find, io);
  const otherKept = J.stopJournal(other, find);
  check("played back through the relays: the Ring made again, Cell's Life Points and Conditions back (Prone taken off by key); the Item made "
    + "through the GM left; another settling meanwhile marked mixed, the play-back not in it",
    [back, calls, cell._source.system.life.value, cell._source.system.conditions, otherKept.mixed, otherKept.entries.length],
    [{ reverted: 3, left: 1, mixed: false },
     [["create", "Actor.cell", "ring"], ["update", "Actor.cell", { "system.life.-=max": null, "system.life.value": 70, "system.conditions.-=prone": null }]],
     70, { shaken: 1 }, true, 0]);
}

// --- A whole object relayed: sent as what changes in it ---------------------------------------------------------------------------------
{
  // Two stacks gained one after the other on one not yours: the second worked out from a copy without the first - sent as its own key only.
  const piccolo = makeDoc("Actor.pic", { system: { resources: { power: { stacks: 1 } }, conditions: { prone: 1 }, life: { value: 5 } } });
  check("relayed: a forced whole object sent key by key against this client's copy (a key it lost taken off), the rest as it was",
    [J.relayedChanges(piccolo, { "system.resources": ForcedReplacement.create({ power: { stacks: 1 }, tension: { stacks: 2 } }), "system.life.value": 4 }),
     J.relayedChanges(piccolo, { "system.conditions": ForcedReplacement.create({ shaken: 1 }) }),
     J.relayedChanges(piccolo, { "system.resources": ForcedReplacement.create({ power: { stacks: 1 } }) })],
    [{ "system.resources.tension": { stacks: 2 }, "system.life.value": 4 }, { "system.conditions.-=prone": null, "system.conditions.shaken": 1 }, {}]);
  // Not forced: merged where it lands anyway - sent as it is. Forced but no object (a list): still forced, whole.
  const merged = J.relayedChanges(piccolo, { "system.resources": { power: { stacks: 1 } } });
  const list = J.relayedChanges(piccolo, { "system.timed": ForcedReplacement.create([{ key: "a" }]) });
  check("relayed: an object not forced sent as it is; a forced list kept forced",
    [merged, list["system.timed"] instanceof ForcedReplacement], [{ "system.resources": { power: { stacks: 1 } } }, true]);
}

// --- Through the GM: waited for before the Clash is settled again ----------------------------------------------------------------------
{
  const buu = makeDoc("Actor.buu", { system: { life: { value: 80 } } });
  const sword = makeDoc("Actor.buu.Item.sw", { name: "Sword", system: {} }, buu);
  buu.items.set("sw", sword);
  const journal = J.startJournal(["Actor.buu"]);
  await buu.update({ "system.life.value": 20 });
  await sword.delete();
  const kept = J.stopJournal(journal, find);
  // Written 150 ms later, as the GM's write comes back.
  const later = io => ({ ...io, wait: 1000 });
  const slow = later({ update: (doc, changes) => { setTimeout(() => doc.update(changes), 150); },
    create: (parent, data) => { setTimeout(() => parent.createEmbeddedDocuments("Item", [data]), 400); }, remove: doc => doc.delete() });
  const back = await J.revertJournal(kept, find, slow);
  const right = [buu._source.system.life.value, Boolean(buu.items.get("sw"))];
  // Never coming back: said late.
  await buu.update({ "system.life.value": 20 });
  const kept2 = { entries: [{ kind: "update", uuid: "Actor.buu", key: "system.life", before: { value: 80 }, after: { value: 20 } }], mixed: false };
  const lost = await J.revertJournal(kept2, find, { update: () => {}, create: () => {}, remove: () => {}, wait: 200 });
  check("through the GM: the Item back (400 ms later) and the Life Points back (150 ms) before it returns; never come back: said late",
    [back, right, lost], [{ reverted: 2, left: 0, mixed: false }, [80, true], { reverted: 1, left: 0, mixed: false, late: true }]);
}

// --- Wired where a Clash is settled ---------------------------------------------------------------------------------------------------
{
  const CHAT = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("wired: settled for the first time, journaled; turned, played back before it is settled again; a Grapple's and winEffects kept out; "
    + "the reroll marks it",
    [CHAT.includes("const journal = (message && clash?.result && !clash.journal) ? startJournal(parties.map(party => party.uuid)) : null;"),
     CHAT.includes("if (journal) await message.setFlag(SCOPE, CLASH_FLAG, { ...message.getFlag(SCOPE, CLASH_FLAG), journal: stopJournal(journal) });"),
     CHAT.includes("    const back = await revertJournal(clash.journal ?? kept, uuid => fromUuidSync(uuid), {"),
     CHAT.includes("} else if (clash && kept && !clash.journal) clash = { ...clash, journal: kept };"),
     CHAT.includes("await withoutJournal(() => settleGrapple(message, clash));"),
     CHAT.includes("await withoutJournal(() => settleWinEffects(message, clash));"),
     CHAT.includes("...grappleTurned(clash, result), ...winEffectsTurned(clash, result),\n    ...clashTurned(clash, result) } });"),
     // The relays note what they send while a Clash settles here; the play-back goes through them.
     CHAT.includes("  noteRelayed(actor, changes);\n") && CHAT.includes("changes: deletionsAsKeys(relayedChanges(actor, changes)) });"),
     CHAT.includes("  noteRelayedDelete(actor.items?.get?.(itemId));"), CHAT.includes("  noteRelayedCreate(actor);"),
     CHAT.includes("update: (doc, changes) => ((doc.documentName === \"Item\") ? requestItemUpdate(doc, changes)\n        : doc.isOwner ? doc.update(changes, { dbuUndone: true }) : requestActorUpdate(doc, changes)),"),
     CHAT.includes("create: (parent, data) => requestCreateItem(parent, data, { keepId: true }),"),
     CHAT.includes('case "updateItem": return fromUuidSync(request.itemUuid ?? "")?.update(deletionsAsOperators(request.changes ?? {}));'),
     CHAT.includes("?.createEmbeddedDocuments(\"Item\", [request.data], request.options ?? {});")],
    [true, true, true, true, true, true, true, true, true, true, true, true, true, true]);
  // Turned and played back: its journal let go, so the Clash settled again keeps a journal of its own - a second reroll can turn it back.
  check("wired: a turned Clash's journal let go (a new one kept as it is settled again); what goes through the GM waited for (3 seconds), "
    + "and said where it had not come back",
    [CHAT.includes("    clash = { ...clash, turned: null, journal: null };\n  } else if (clash && kept && !clash.journal)"),
     CHAT.includes("      remove: doc => requestDeleteItem(doc.parent, doc.id),\n      // What went through the GM, waited for (3 seconds at most) before the Clash is settled again.\n      wait: 3000"),
     CHAT.includes("    if (message && back.late) {")], [true, true, true]);
}

console.log(failures ? `${failures} failing` : "all passing");
process.exitCode = failures ? 1 : 0;
