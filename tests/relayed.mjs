/**
 * Edits relayed to the GM for one card: carried out one after another, in the order they came (chat.mjs queuedEdit) - the user's
 * report, a player's Counter Maneuver answered as a Dodge: its defence and "this answer is done" carried out side by side.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.argv[2];
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

const CHAT = read("module", "chat.mjs");
const at = CHAT.indexOf("const editQueues = new Map();");
const end = CHAT.indexOf("/** Carry out one relayed edit.", at);
const queuedEdit = new Function(`${CHAT.slice(at, end).replace("export function queuedEdit", "function queuedEdit")}; return queuedEdit;`)();

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const order = [];
// The card as the GM holds it: the defence written slowly (a server round trip), "done" reading it at once.
const card = { defences: [] };
const writeDefence = async () => { order.push("defence starts"); const copy = { defences: [...card.defences, "parry"] }; await wait(30);
  card.defences = copy.defences; order.push("defence written"); };
const answerDone = async () => { order.push("done reads"); const seen = [...card.defences]; await wait(5); card.defences = seen; order.push("done written"); };
await Promise.all([queuedEdit("m1", writeDefence), queuedEdit("m1", answerDone)]);
check("one card's relayed edits one after another: the defence written before \"done\" reads the card, and kept",
  [order, card.defences], [["defence starts", "defence written", "done reads", "done written"], ["parry"]]);

const other = [];
await Promise.all([queuedEdit("a", async () => { other.push("a starts"); await wait(20); other.push("a ends"); }),
  queuedEdit("b", async () => { other.push("b starts"); await wait(1); other.push("b ends"); })]);
check("another card's not held up by it", other, ["a starts", "b starts", "b ends", "a ends"]);

const after = [];
await Promise.allSettled([queuedEdit("c", async () => { throw new Error("refused"); }), queuedEdit("c", async () => { after.push("next"); })]);
check("one that fails does not stop the next", after, ["next"]);

check("the GM's socket carries every relayed edit through it",
  CHAT.includes("await queuedEdit(request?.messageId, () => applyRequest(request));"), true);

// What is another player's, written through the GM (2026-12-26): a State an effect enters an Ally into, a clock somebody else keeps, a Resource of an
// Ally's - written straight, Foundry refuses it and what was being settled stops halfway.
{
  const COND = read("module", "conditions.mjs"), DUR = read("module", "durations.mjs"), DESP = read("module", "desperation.mjs"), USE = read("module", "use-maneuver.mjs");
  const start = COND.indexOf("export async function writeOn("), stop = COND.indexOf("\n}\n", start) + 3;
  const sent = [];
  const writeOn = new Function("requestActorUpdate", `${COND.slice(start, stop).replace("export ", "").replace('(await import("./chat.mjs"))', "({ requestActorUpdate })")}; return writeOn;`)(
    (actor, changes) => { sent.push(["relayed", actor.name, changes]); });
  const who = (name, isOwner) => ({ name, isOwner, update: changes => { sent.push(["written", name, changes]); } });
  await writeOn(who("mine", true), { a: 1 });
  await writeOn(who("theirs", false), { b: 2 });
  check("one's own written, another's relayed", sent, [["written", "mine", { a: 1 }], ["relayed", "theirs", { b: 2 }]]);
  const part = (text, name) => text.slice(text.indexOf(`function ${name}(`), text.indexOf("\n}\n", text.indexOf(`function ${name}(`)));
  check("the States, the clocks and the Resources through it", [
    ...["setState", "raiseState", "lowerState", "clearStates"].map(name => part(COND, name).includes("await writeOn(actor,") && !part(COND, name).includes("actor.update(")),
    ...["clockOff", "endedBy", "takeOff"].map(name => part(DUR, name).includes("writeOn(") && !/\b(owner|actor)\.update\(/.test(part(DUR, name))),
    part(CHAT, "setResource").includes("await writeOn(actor,"), part(USE, "revertTransfiguration").includes("await writeOn(target,")], Array(9).fill(true));
  check("Now's Your Chance! reads the attack again before it writes", part(DESP, "nowsYourChance").includes('const now = message.getFlag?.("dbu-ttrpg", "attack") ?? attack;'), true);
}

// "Opponent" is asked as one (docs/RULINGS.md): a Duplicate is neither its Master's Ally nor their Opponent, and `!allies.has` took it for one.
check("nobody listed as an Opponent for not being an Ally", CHAT.split("\n").filter(line => /!allies\.has\(/.test(line)).map(line => line.trim().slice(0, 90)),
  CHAT.split("\n").filter(line => /!allies\.has\(/.test(line) && line.includes("`flags.${SCOPE}.studied`")).map(line => line.trim().slice(0, 90)));

// What the text says and the code left out (2026-12-27).
{
  const GEAR = read("module", "gear.mjs");
  const body = name => { const at = CHAT.indexOf(`function ${name}(`); return CHAT.slice(at, CHAT.indexOf("\n}\n", at)); };
  check("Footwork (3), Angelic Guidance (3): offered off every Movement, whatever Exploit it opens", [body("offerFollowing").includes('"footwork.follow"'),
    body("offerFollowing").includes('"guidance.move"'), body("offerExploits").includes('"footwork.follow"'), CHAT.includes("\n  offerFollowing(card, actor, maneuver);\n")], [true, true, false, true]);
  check("Heran-Raised (2): no Exploit from the Opponent hit - from another, yes", [body("heranOffers").includes("noExploitFrom: target.uuid,"),
    body("offerExploits").includes("(other.uuid === not)"), body("bioBerserkerExploits").includes("(holder.uuid === not)")], [true, true, true]);
  check("Zen Counter (2): asked of a Dodge as of a Defend", [(CHAT.match(/await zenCounterTaken\((actor|target)\)/g) ?? []).length, body("defendAgainst").includes("Object.assign(jolt, await zenCounterTaken(target));"),
    ["playEvasion", "playJudo", "playTechniqueBlock", "playDivineCounter", "playStardust", "playGodBindCounter"].filter(name => !body(name).includes(", ...zen"))], [10, true, []]);
  // Telepathy's Passive (the owner's, 2026-12-27): both of them, while the one who has it is in the other's Melee Range.
  {
    const who = (uuid, telepathy, reach, links) => ({ uuid, reach, system: { baseTierOfPower: 2 }, links, items: telepathy ? [{ type: "maneuver", system: { unique: { telepathy: true } } }] : [] });
    const run = (mine, theirs) => {
      const all = { A: who("A", true, mine, ["B"]), B: who("B", false, theirs, ["A"]) };
      const at = CHAT.indexOf("function telepathyBonus("), stop = CHAT.indexOf("\n}\n", at) + 3;
      const bonus = new Function("telepathyLinks", "fromUuidSync", "whyNotWithinMelee", `${CHAT.slice(at, stop)}; return telepathyBonus;`)(
        actor => actor.links, uuid => all[uuid], actor => (actor.reach >= 2) ? null : "too far");
      return [all.A, all.B].map(each => bonus(each)[0]?.value ?? 0);
    };
    check("Telepathy: 2 Squares away, the other reaching 2 - both; only its owner reaching so far - neither", [run(1, 2), run(2, 1)], [[2, 2], [0, 0]]);
  }
  check("Cerealian-Raised (2): asked, before its use is counted", body("cerealianBroken").indexOf("askPlayerChoice(") < body("cerealianBroken").indexOf("cerealianBrokenRound`]: roundKey()"), true);
  // Items of a character's written as Items: Foundry tells of an Item changed only so.
  const log = [];
  const at = CHAT.indexOf("async function itemsWithActor("), stop = CHAT.indexOf("\n}\n", at) + 3;
  const run = new Function("requestActorUpdate", "game", "changeLost", "requestItemUpdate", `${CHAT.slice(at, stop)}; return itemsWithActor;`)(
    (actor, changes) => { log.push(["actor", changes]); }, { users: { activeGM: true } }, () => {}, (item, changes) => { log.push(["item", item.id, changes]); });
  const whose = isOwner => ({ isOwner, items: { get: id => ({ id }) }, updateEmbeddedDocuments: async (kind, items) => { log.push([kind, items]); } });
  await run(whose(true), { a: 1, items: [{ _id: "x", b: 2 }] }, {});
  await run(whose(false), { items: [{ _id: "y", b: 3 }] }, {});
  check("a character's changes with its Items': each Item's its own, one's own or another's", log, [["actor", { a: 1 }], ["Item", [{ _id: "x", b: 2 }]], ["item", "y", { b: 3 }]]);
  check("a piece broken goes that way", GEAR.includes("if ((actor.isOwner === false) || Array.isArray(changes.items)) {"), true);
}

// Two joining one attack with United Attack, their windows open at once, and a Defense declared meanwhile (2026-12-27): none undoes the other.
{
  const at = CHAT.indexOf("function applyUnitedJoined("), stop = CHAT.indexOf("\n}\n", at) + 3;
  let flag = { attackerUuid: "A", united: [], ready: ["D"] };
  const card = { setFlag: async (scope, key, value) => { flag = value; } };
  const apply = new Function("game", "attackOn", "fromUuidSync", "featureRanks", "POWER_SHOT_MAX_RANKS", "SCOPE", "ATTACK_FLAG", "withJoiner", "maxEnergyCharges", "DBUCharacterData",
    `${CHAT.slice(at, stop)}; return applyUnitedJoined;`)({ messages: { get: () => card } }, () => flag, () => null, () => 0, 3, "s", "attack",
    (attack, entry) => ({ ...attack, united: [...attack.united, entry] }), () => 3, {});
  await apply("M", { uuid: "B", advantages: [] });
  flag = { ...flag, ready: ["D", "E"] };
  await apply("M", { uuid: "C", advantages: [] });
  check("both in it, the Defense there still", [flag.united.map(each => each.uuid), flag.ready], [["B", "C"], ["D", "E"]]);
  check("only who joined is sent, on the attack, the Declaration and the Duel", [CHAT.includes('await requestEdit(message, { type: "unitedJoined", entry });'),
    CHAT.includes("if (!declaration || declaration.made) return applyUnitedJoined(request.messageId, request.entry);"), CHAT.includes('{ type: "unitedJoined", entry, duel: true }')], [true, true, true]);
}

// Two clocks set on another's character one after another (2026-12-27): each sent as itself, not as the list it saw - the second undid the first.
{
  const at = CHAT.indexOf("export function clocksChanged("), stop = CHAT.indexOf("\n}\n", CHAT.indexOf("async function applyClocks(")) + 3;
  const actor = { system: { timed: [{ key: "a", edges: 1 }, { key: "b", edges: 1 }] }, update: async changes => { actor.system.timed = changes["system.timed"]; } };
  const { clocksChanged, applyClocks } = new Function("fromUuidSync", `${CHAT.slice(at, stop).replace("export ", "")}; return { clocksChanged, applyClocks };`)(() => actor);
  const seen = [...actor.system.timed];
  const sent = [clocksChanged(seen, [...seen, { key: "slowed" }]), clocksChanged(seen, [...seen, { key: "guard-down" }]), clocksChanged(seen, [{ key: "a", edges: 2 }, seen[1]])];
  for (const request of sent) await applyClocks("A", request);
  check("each clock its own, whatever the sender had seen; one changed in its place", actor.system.timed.map(entry => `${entry.key}${entry.edges ?? ""}`), ["b1", "slowed", "guard-down", "a2"]);
  check("sent so", CHAT.includes('type: "timed", actorUuid: actor.uuid, ...clocksChanged('), true);
}

// A card's own marks, by whoever pressed its button (2026-12-27): on a card the GM's client posted a player's write was refused, its price paid.
{
  const straight = CHAT.split("\n").filter(line => /\b(message|card)\.setFlag\(SCOPE, (?!CLASH_FLAG|ATTACK_FLAG|MOMENT_FLAG|RESPONSES_FLAG|KARMIC_FLAG|OOS_OFFERS_FLAG|OOS_TAKEN_FLAG|SCAN_FLAG|DECLARATION_FLAG|INSTANTS_ON_FLAG|INSTANTS_PLAYED_FLAG|MANEUVER_USE_FLAG|key,|request\.key)[A-Z_]+_FLAG/.test(line));
  check("no card's mark written straight", straight.map(line => line.trim().slice(0, 100)), []);
  const at = CHAT.indexOf("export function setCardFlag("), stop = CHAT.indexOf("\n}\n", at) + 3;
  const went = [];
  const run = (author, gm) => new Function("SCOPE", "game", "requestEdit", `${CHAT.slice(at, stop).replace("export ", "")}; return setCardFlag;`)("dbu-ttrpg", { user: { isGM: gm } }, (message, request) => went.push(request.type))(
    { isAuthor: author, setFlag: () => went.push("written") }, "bind", {});
  run(true, false); run(false, true); run(false, false);
  check("one's own, or by the GM, written; another's relayed", went, ["written", "written", "cardFlag"]);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
