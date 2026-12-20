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
globalThis.foundry.data = { operators: { ForcedReplacement: { create: value => ({ forced: value }) } } };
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
    const forced = Object.entries(changes).filter(([, value]) => value && (typeof value === "object") && ("forced" in value));
    if (!forced.length) return plain(changes);
    hooks.preUpdateActor?.(doc, changes);
    for (const [key, value] of forced) foundry.utils.setProperty(doc._source, key, foundry.utils.deepClone(value.forced));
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
  check("two settlings at once: both mixed, nothing put back; one alone after them, not mixed; nothing changed, nothing kept",
    [keptOne.mixed, keptTwo.mixed, back, a._source.system.life.value, keptThree.mixed, keptThree.entries.length],
    [true, true, { reverted: 0, left: 1, mixed: true }, 1, false, 0]);
}

// --- Wired where a Clash is settled ---------------------------------------------------------------------------------------------------
{
  const CHAT = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
  check("wired: settled for the first time, journaled; turned, played back before it is settled again; a Grapple's and winEffects kept out; "
    + "the reroll marks it",
    [CHAT.includes("const journal = (message && clash?.result && !clash.journal) ? startJournal(parties.map(party => party.uuid)) : null;"),
     CHAT.includes("if (journal) await message.setFlag(SCOPE, CLASH_FLAG, { ...message.getFlag(SCOPE, CLASH_FLAG), journal: stopJournal(journal) });"),
     CHAT.includes("    const back = await revertJournal(clash.journal ?? kept);"),
     CHAT.includes("} else if (clash && kept && !clash.journal) clash = { ...clash, journal: kept };"),
     CHAT.includes("await withoutJournal(() => settleGrapple(message, clash));"),
     CHAT.includes("await withoutJournal(() => settleWinEffects(message, clash));"),
     CHAT.includes("...grappleTurned(clash, result), ...winEffectsTurned(clash, result),\n    ...clashTurned(clash, result) } });")],
    [true, true, true, true, true, true, true]);
}

console.log(failures ? `${failures} failing` : "all passing");
process.exitCode = failures ? 1 : 0;
