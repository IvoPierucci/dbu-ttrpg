// The Deal Damage window's sum (the user's: a Gigantic Shapeshift's Punching Down not seen): what the Damage holds past Wound, Soak
// and DR - a Barrier off, Punching Down on - written in it, as on the attack card's line.
import fs from "node:fs";
import path from "node:path";
const CHAT = fs.readFileSync(path.join(process.argv[2], "module", "chat.mjs"), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (label, ok) => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"}  ${label}`); };
const at = CHAT.indexOf("async function dealDamageWindow(");
const win = CHAT.slice(at, CHAT.indexOf("\n}\n", at));
check("Punching Down in the window's sum", win.includes("own.punchingDown} Punching Down</span>"));
check("and a Barrier", win.includes("Number(own.barrier.total) || 0} ${esc(own.barrier.name)}</span>"));
check("as on the card's line", CHAT.includes("const down = own.punchingDown ? ` + Punching Down ${own.punchingDown}` : \"\";"));
check("Punching Down still rolled 2+ Categories down, on Damage there is",
  CHAT.includes("const punchingRoll = ((dealt > 0) && (gap >= punchingLeast(attacker)) && !own.noPunchingDown)"));
// A hit for no Damage has its button (the owner's, 2026-12-24: found by Giuliano's Claude): what answers a hit, or taking none, is done as it is
// dealt - with no button none of it was heard.
{
  const cut = name => { const from = CHAT.indexOf(`export function ${name}(`); return CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2).replace("export ", ""); };
  const label = new Function(`${cut("damageButtonLabel")}\nreturn damageButtonLabel;`)();
  const same = (what, got, wanted) => check(what, JSON.stringify(got) === JSON.stringify(wanted));
  same("a button for Damage, for none, and for Goblin's; none for one an Ally stood in front of, nor for a Vehicle dealt none",
    [label({ damage: 5 }, "Blue"), label({ damage: 0 }, "Blue"), label({ damage: 0, goblinDropped: true }, "Blue"), label({ damage: 0, shieldedBy: "Red" }, "Blue"),
     label({ damage: 0 }, "Car", { vehicle: true }), label({ damage: 3 }, "Car", { vehicle: true }), label(null, "Blue")],
    ["Deal Damage - Blue", "No Damage - Blue", "Deal Damage - Blue", "", "", "Deal Damage - Car", ""]);
  // Its window only for a choice there is: at none, what answers taking Damage is no choice.
  const held = { "opponent-damage": [], "hit-unharmed": [] };
  const choices = new Function("held", `const DAMAGE_MOMENTS = { taken: ["opponent-damage"], none: ["hit-unharmed"] }, reactiveFor = () => [], answeredWithCounter = () => false,
    requiresMet = () => true, staminaLeft = () => 0, fromUuidSync = () => null, areOpponents = () => false, divineHealingOpen = () => false,
    unarmedTriggers = (who, moment) => held[moment] ?? [];\n${cut("dealDamageChoices")}\nreturn dealDamageChoices;`)(held);
  const any = damage => Boolean(choices({ system: {} }, { damage }).any);
  const seen = [any(0), any(4)]; held["opponent-damage"] = [{ blockId: "a" }]; seen.push(any(0), any(4));
  held["opponent-damage"] = []; held["hit-unharmed"] = [{ blockId: "b" }]; seen.push(any(0));
  same("dealt at a click, or its window: nothing held; what answers taking Damage, at none and at some; what answers taking none", seen, [false, false, false, true, true]);
  check("a Power Duel's Shaken once: at no Damage as the Wound is settled, else as it is dealt",
    CHAT.includes("if (attacker && attack.powerDuel && ((Number(own.damage) || 0) > 0)) await powerDuelShaken(attacker, target);"));
}
// Several offers made at once are all on the card (found the same day): each waits for the one before to be written.
{
  const cut = (head, end = "\n}\n") => { const from = CHAT.indexOf(head); return CHAT.slice(from, CHAT.indexOf(end, from) + end.length).replace("export ", ""); };
  let list = [];
  const card = { getFlag: () => list, setFlag: async (scope, key, value) => { await new Promise(done => setTimeout(done, 5)); list = value; } };
  const offer = new Function("game", `const SCOPE = "", OOS_OFFERS_FLAG = "", editQueues = new Map();\n${cut("export function queuedEdit(")}\n${cut("async function applyOffer(")}\nreturn applyOffer;`)(
    { messages: { get: () => card } });
  await Promise.all(["Flow of Combat", "Slimy Consistency", "Genie"].map(name => offer("card", name)));
  check("three offers at once: all three, in order", JSON.stringify(list) === JSON.stringify(["Flow of Combat", "Slimy Consistency", "Genie"]));
}
console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
