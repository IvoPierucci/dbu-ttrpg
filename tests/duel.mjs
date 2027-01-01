// The Duel Maneuver: the requirement, the Duel Clash rows, the sequence of Clashes, and the wiring.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const appUrl = p => pathToFileURL(path.join(APP, p)).href;
const modUrl = p => pathToFileURL(path.join(ROOT, "module", p)).href;
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");

globalThis.CONST = {};
globalThis.foundry = {};
await import(appUrl("common/primitives/_module.mjs"));
globalThis.foundry.utils = { ...await import(appUrl("common/utils/_module.mjs")) };
globalThis.ui = { notifications: { warn: () => {}, error: () => {}, info: () => {} } };
globalThis.Handlebars = { escapeExpression: text => String(text) };
const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () => JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  return fs.existsSync(file) ? { ok: true, text: async () => fs.readFileSync(file, "utf8") } : { ok: false };
};

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

const traits = await import(modUrl("effects/traits.mjs"));
await traits.loadTraits();
const D = await import(modUrl("duel.mjs"));
const U = await import(modUrl("united-attack.mjs"));

// --- The file ----------------------------------------------------------------------------------------
{
  const trait = traits.getTrait("duel");
  check("the Maneuver is loaded: a Counter, handed to the code", [trait?.name, trait?.type, trait?.duel],
    ["Duel", "counter", true]);
  check("its text as given", String(trait?.text ?? "").includes("Whoever wins at least 2 Duel Clashes wins the Duel Maneuver"),
    true);
}

// --- Who may enter -----------------------------------------------------------------------------------
{
  const who = (uuid, baseTier = 2) => ({ uuid, name: uuid, system: { baseTierOfPower: baseTier } });
  const attack = (over = {}) => ({ attackerUuid: "a", attackerName: "Goku", targets: [{ uuid: "v" }, { uuid: "p" }],
    energyCharges: 0, kiWager: 0, result: null, ...over });
  check("2+ Energy Charges let anyone in", D.duelRequirement(attack({ energyCharges: 2 }), who("v", 9)), "");
  check("one Charge and no wager do not", Boolean(D.duelRequirement(attack({ energyCharges: 1 }), who("v"))), true);
  check("a Ki Wager of 10(bT) of whoever enters", [D.duelRequirement(attack({ kiWager: 20 }), who("v", 2)),
    Boolean(D.duelRequirement(attack({ kiWager: 20 }), who("p", 3)))], ["", true]);
  check("the wager it was declared with, once the Duel has given it back",
    D.duelRequirement(attack({ kiWager: 0, duel: { originalWager: 20 } }), who("p", 2)), "");
  check("a target may", D.whyNotDuel(who("v"), attack({ energyCharges: 3 })), "");
  check("somebody else may not", Boolean(D.whyNotDuel(who("x"), attack({ energyCharges: 3 }))), true);
  check("nor after it resolved", Boolean(D.whyNotDuel(who("v"), attack({ energyCharges: 3, result: {} }))), true);
  check("nor a Fake Out loser", Boolean(D.whyNotDuel(who("v"), attack({ energyCharges: 3, fakeOutLosers: ["v"] }))), true);
  check("nor without a Counter Action", Boolean(D.whyNotDuel(who("v"), attack({ energyCharges: 3 }), { counterLeft: 0 })),
    true);
  const running = attack({ energyCharges: 3, duel: { initiatorUuid: "v", initiatorName: "Vegeta", joined: [], united: [],
    clashes: [], wagers: [], outcome: null } });
  check("another target may join it", D.whyNotDuel(who("p"), running), "");
  check("but not twice", Boolean(D.whyNotDuel(who("v"), running)), true);
  check("and not once the Clashes have begun",
    Boolean(D.whyNotDuel(who("p"), { ...running, duel: { ...running.duel, wagers: [{ uuid: "v", amount: 0 }] } })), true);
  check("Energy and Magic are one Foundation", [D.duelFoundations("magic"), D.duelFoundations("physical")],
    [["energy", "magic"], ["physical"]]);
}

// --- Sides and the attack's fate ---------------------------------------------------------------------
{
  const attack = { attackerUuid: "a", attackerName: "Goku", united: [{ uuid: "k", name: "Krillin" }],
    duel: { initiatorUuid: "v", initiatorName: "Vegeta", joined: [{ uuid: "n", name: "Nappa" }],
      united: [{ uuid: "r", name: "Raditz" }], wagers: [{ uuid: "a" }, { uuid: "n" }], outcome: null } };
  const sides = D.duelSides(attack);
  check("the attacker and their United Attack joiners on one side", sides.attacker.map(e => e.uuid), ["a", "k"]);
  check("the initiator, who joined, and who United-Attacked them on the other", sides.defender.map(e => e.uuid),
    ["v", "n", "r"]);
  check("each side's primary", [sides.attacker[0].primary, sides.defender[0].primary], [true, true]);
  check("the wagers still owed", D.duelWaitingOn(attack).map(e => e.uuid), ["k", "v", "r"]);
  check("running until it has an outcome", [D.duelRunning(attack), D.endedByDuel(attack)], [true, false]);
  check("the attack goes on when the attacker wins",
    D.endedByDuel({ ...attack, duel: { ...attack.duel, outcome: "attacker" } }), false);
  check("and is over when the initiator wins or it ties",
    ["defender", "tie"].map(outcome => D.endedByDuel({ ...attack, duel: { ...attack.duel, outcome } })), [true, true]);
}

// --- Wagers ------------------------------------------------------------------------------------------
{
  const actor = (max, ki) => ({ system: { capacity: { max }, ki: { value: ki } } });
  check("a primary: 1/3 of Max Capacity, whatever is left of it", D.duelWagerCap(actor(45, 100), { primary: true }), 15);
  check("the Duel Wager on top", D.duelWagerCap(actor(45, 100), { primary: true, bonus: 6 }), 21);
  check("no more than the pool that pays it holds, Divine Ki as well as Ki", D.duelWagerCap(actor(45, 2), { primary: true, held: 14 }), 14);
  {
    const chat = read("module", "chat.mjs");
    check("the window's most is the fullest pool's, paid from the chip's, and a tie gives it back to that pool", [
      chat.includes("held: kiHeldMost(actor) });"), chat.includes('reason: "the Duel\'s Ki Wager", capacity: 0, pool: asked.pool })'),
      chat.includes('divine: entry.pool === "dkp", stamina: entry.stamina, uncounted: true }));')], [true, true, true]);
  }
  check("everyone else: 1/10", D.duelWagerCap(actor(45, 100)), 4);
  check("never more Ki than they have", D.duelWagerCap(actor(45, 9), { primary: true }), 9);
  check("a joiner doubled (Teamwork), and doubled by two effects each its own (Teamwork and the Fusion of Ki): 2 and 4 times", [D.duelWagerCap(actor(45, 100), { doubled: true }), D.duelWagerCap(actor(45, 100), { doubled: 4 })], [8, 16]);
}

// --- A primary's roll --------------------------------------------------------------------------------
{
  const actor = { system: { tierOfPower: 3, superStacks: 2, states: { raging: 1, mindful: 0, surging: 1 },
    attributes: { force: { mod: 6 }, magic: { mod: 9 } }, resources: { power: { stacks: 2 } } } };
  check("the higher of Force or Magic", D.duelAttribute(actor), { label: "Magic", value: 9 });
  check("Power's passive raises the Wound, so its stacks count", D.woundResources().includes("power"), true);
  check("and one whose passive only takes away is left out (Arrogance, Holding Back)",
    D.woundResources(), ["overwhelm", "heroicstyle", "calculatingstyle", "battlebornwound", "power", "grudge", "battlecreation", "warriorblood", "concentratedki", "bloodlust", "progresswound", "allout", "bottomlesswound", "divinebattleborn", "superpower", "overmaximum"]);
  const rows = D.duelWagerRows({ ...actor, system: { ...actor.system, states: { raging: 2, mindful: 1, surging: 1 } } },
    { charges: 3, powerShotRanks: 1, allies: 2, resourceStacks: D.woundResourceStacks(actor, ["power"]) });
  check("Duel Wager: 1(T) more to wager for each ally, Power Shot, Energy Charge, Super Stack, Level of Raging or Mindful, Wound stack",
    rows.map(row => [row.label, row.value]),
    [["United Duel allies 2", 6], ["Power Shot 1", 3], ["Energy Charges 3", 9],
     ["Super Stacks 2", 6], ["Raging 2, Mindful 1", 9], ["Wound stacks 2", 6]]);
  const supers = system => D.duelWagerRows({ system: { tierOfPower: 3, ...system } }).map(row => [row.label, row.value]);
  check("a Super Stack an effect gives (Muscular Warrior, Bulky) counts there too; none where none may be had (Synthetic Muscle)",
    [supers({ superStacks: 0, superStackCount: 1 }), supers({ superStacks: 2, superStackCount: 2, effects: { slots: { "synthetic.noSuperStacks": true } } })],
    [[["Super Stacks 1", 3]], []]);
  check("the wager's window shows what an effect puts on the Clash (Blue Flame of Power (1)), as the roll has it",
    read("module", "chat.mjs").includes("parts: [...duelSideRows(attack, side), ...duelClashBonus(roller)] })"), true);
  check("and the Clash itself only the Modifier", D.duelClashRows(actor).map(row => [row.label, row.value]), [["Magic Modifier", 9]]);
  check("nothing extra is nothing but the Modifier", D.duelClashRows({ system: { tierOfPower: 1,
    attributes: { force: { mod: 4 } } } }).map(row => row.value), [4]);
}

// --- The Clashes -------------------------------------------------------------------------------------
{
  const start = { wins: { attacker: 0, defender: 0 }, clashes: [], wagers: [], total: 0, outcome: null };
  const w = (a, d) => [{ uuid: "a", side: "attacker", amount: a }, { uuid: "v", side: "defender", amount: d }];
  let step = D.settleDuelClash(start, { attacker: 30, defender: 25, wagers: w(5, 3) });
  check("a Clash won: a win, and its wagers kept", [step.winner, step.duel.wins, step.duel.total, step.duel.outcome],
    ["attacker", { attacker: 1, defender: 0 }, 8, null]);
  step = D.settleDuelClash(step.duel, { attacker: 20, defender: 20, wagers: w(4, 6) });
  check("a tie before the third: wagers back, redone", [step.winner, step.refund.length, step.duel.total,
    step.duel.wins], ["tie", 2, 8, { attacker: 1, defender: 0 }]);
  step = D.settleDuelClash(step.duel, { attacker: 20, defender: 22, wagers: w(0, 2) });
  check("one each", [step.duel.wins, step.duel.outcome], [{ attacker: 1, defender: 1 }, null]);
  const third = D.settleDuelClash(step.duel, { attacker: 18, defender: 18, wagers: w(10, 12) });
  check("a tie on the third: over, nothing given back, every wager counted",
    [third.duel.outcome, third.refund, third.duel.total], ["tie", [], 32]);
  check("and everyone loses half of it, rounded down", D.duelTieLoss({ total: 33 }), 16);
  const won = D.settleDuelClash(step.duel, { attacker: 30, defender: 18, wagers: w(1, 0) });
  check("two wins take it", [won.duel.outcome, won.duel.total], ["attacker", 11]);
  const sweep = D.settleDuelClash(D.settleDuelClash(start, { attacker: 1, defender: 2, wagers: [] }).duel,
    { attacker: 1, defender: 2, wagers: [] });
  check("two straight and there is no third", [sweep.duel.outcome, sweep.duel.clashes.length], ["defender", 2]);
  check("Power Duel: Might plus every wager", D.powerDuelWound({ system: { might: 12 } }, { total: 30 }), 42);
}

// --- United Attack in a Duel -------------------------------------------------------------------------
{
  const entry = { name: "Krillin", wound: 4, modifier: 9, attributeLabel: "Force" };
  check("1/2 of the Modifier on an attack", U.unitedWoundParts({ united: [entry] }).map(part => part.value), [4]);
  check("1/4 once it went through a Duel", U.unitedWoundParts({ united: [entry], duel: {} }).map(part => [part.label, part.value]),
    [["United Attack (Krillin, 1/4 Force)", 2]]);
  check("and on the card its winner rolls", U.unitedWoundParts({ united: [entry], fromDuel: true }).map(part => part.value), [2]);
}

// --- Duel Escape -------------------------------------------------------------------------------------
{
  const trait = traits.getTrait("duel-escape");
  check("the Maneuver is loaded: a Counter, handed to the code", [trait?.name, trait?.type, trait?.duelEscape],
    ["Duel Escape", "counter", true]);
  check("its text as given", String(trait?.text ?? "").includes("you still lose the Ki Point Cost of your Maneuver"), true);
  check("asked first, and nothing is wagered while it is open",
    ["pending", "clash", "declined", "failed", undefined].map(escape => D.duelEscapeOpen({ escape })),
    [true, true, false, false, false]);
  const attack = { actionCost: 1, attacksCounted: 2, outOfSequence: false,
    duel: { returned: [{ uuid: "a", amount: 12, life: false }, { uuid: "k", amount: 0 }] } };
  check("won: the Action Cost back, its Diminishing Offense off, and the wagers given back taken again",
    D.duelEscapeUndo(attack), { actions: 1, attacksCounted: 2, wagers: [{ uuid: "a", amount: 12, life: false }] });
  {
    const system = { ki: { value: 50, max: 60 }, divineKi: { value: 20, max: 40 }, life: { value: 30, max: 90 }, capacity: { spent: 25, max: 45 } };
    check("a wager goes back to the pool that paid it as the Duel starts - Divine Ki at half the Capacity - and is taken from it on an escape", [
      D.wagerReturnChanges(system, { amount: 15 }), D.wagerReturnChanges(system, { amount: 15, divine: true }), D.wagerReturnChanges(system, { amount: 15, life: true }),
      D.wagerReturnChanges(system, { amount: 15 }, -1), D.wagerReturnChanges(system, { amount: 15, divine: true }, -1), D.wagerReturnChanges(system, { amount: 15, life: true }, -1)],
      [{ "system.ki.value": 60, "system.capacity.spent": 10 }, { "system.divineKi.value": 35, "system.capacity.spent": 17 }, { "system.life.value": 45, "system.capacity.spent": 10 },
       { "system.ki.value": 35, "system.capacity.spent": 40 }, { "system.divineKi.value": 5, "system.capacity.spent": 33 }, { "system.life.value": 15, "system.capacity.spent": 40 }]);
    const chat = read("module", "chat.mjs");
    check("both ways through it, the Divine Ki wager marked", [chat.includes("await requestActorUpdate(who, wagerReturnChanges(who.system, entry));"),
      chat.includes("await requestActorUpdate(who, wagerReturnChanges(who.system, entry, -1));"), read("module/duel.mjs").includes("(attack?.wagerFromDivine && !life) ? { divine: true }")],
      [true, true, true]);
  }
  check("an Out-of-Sequence attack spent no Action to give back",
    D.duelEscapeUndo({ ...attack, outOfSequence: true }).actions, 0);
  check("an escaped Duel is an attack that is over",
    D.endedByDuel({ duel: { outcome: "escaped" } }), true);
  const CHAT = read("module", "chat.mjs");
  check("an Impulsive Clash against the initiator", CHAT.includes('saves: ["impulsive"],\n    duelEscape: { attackMessageId: message.id, applied: false }'),
    true);
  check("settled where every Clash is", CHAT.includes("if (clash.duelEscape && clash.result && !clash.duelEscape.applied) {"), true);
  check("a tie is the defender's: only a win for the challenger escapes",
    CHAT.includes('const won = whoWonClash(clash.result) === "challenger";\n  if (!won) {'), true);
  check("the attack records what it spent", CHAT.includes("outOfSequence: Boolean(asOutOfSequence),\n          // Made as an Instant Maneuver - Wild Side Awakened (4) reads it.\n          ...(((maneuver.type === \"instant\") && !asOutOfSequence) ? { madeInstant: true } : {}),\n          attacksCounted: counts,"),
    true);
  check("no wager button while the attacker has not answered",
    CHAT.includes("if (!duelRunning(attack) || duelEscapeOpen(attack.duel)) return;"), true);
}

// --- While charging an attack: that one, or a Power Duel (the owner's, 2027-01-01) ----------------------------------------------
{
  const profiles = { simple: { foundations: ["physical", "energy", "magic"] }, crushing: { foundations: ["physical"] } };
  const items = new Map([["b", { id: "b", name: "Basic Attack", system: { maneuverId: "basic-attack" } }], ["t", { id: "t", name: "Galick Gun", system: { tags: ["signature"] } }]]);
  const of = (charging, foundation) => { const one = D.chargedForDuel({ items, system: { charging } }, D.duelFoundations(foundation), profiles); return one && [one.itemId, one.basic, one.foundations, one.heldTo]; };
  check("nothing charged, nothing held to it", [of({ maneuverId: "" }, "energy"), of(undefined, "energy")], [null, null]);
  check("a Basic Attack charged: its Profile's Foundations of the Duel's; held to one; none of them", [of({ maneuverId: "b", profile: "simple", charges: 3 }, "energy"),
    of({ maneuverId: "b", profile: "simple", foundation: "magic", charges: 1 }, "energy"), of({ maneuverId: "b", profile: "crushing", charges: 1 }, "energy")],
    [["b", true, ["energy", "magic"], ""], ["b", true, ["magic"], "magic"], ["b", true, [], ""]]);
  check("a Signature Technique charged: itself, no Basic Attack beside it; its Foundation its own, but where it was charged as one", [of({ maneuverId: "t", profile: "simple", charges: 2 }, "magic"), of({ maneuverId: "t", profile: "simple", foundation: "magic" }, "magic")],
    [["t", false, [], ""], ["t", false, [], "magic"]]);
  const CHAT = read("module", "chat.mjs");
  check("asked so, every other one shut, and its Energy Charges with it", [CHAT.includes("const charged = chargedForDuel(actor, group, PROFILES);"),
    CHAT.includes('const why = ((charged && (charged.itemId !== technique.itemId)) ? charged.why : "")'), CHAT.includes("if (initiating.itemId && (actor.system.charging?.maneuverId === initiating.itemId)) {"),
    CHAT.includes('((charged?.itemId === technique.itemId) ? charged.heldTo : "") || technique.profileFoundation?.[technique.profile];')], [true, true, true, true]);
}

// --- Where it is wired -------------------------------------------------------------------------------
{
  const CHAT = read("module", "chat.mjs");
  const USE = read("module", "use-maneuver.mjs");
  const COMBAT = read("module", "combat.mjs");
  check("played from the Respond dialog", CHAT.includes("if (maneuver.duel) return enterDuel(message, actor);"), true);
  check("nothing resolves while it runs",
    CHAT.includes("if (!attackIsReady(attack) || (attack.pending ?? []).length || duelRunning(attack) || endedByDuel(attack) || attack.sacrifice?.pending\n"), true);
  check("the others wait for its winner",
    CHAT.includes("const waiting = unresolved && (duelRunning(attack) || Boolean(duelSideOf(attack, actor.uuid)));"), true);
  check("the attacker gets their wager back", CHAT.includes("const returned = [...initialWagerEntries(attack, joinersWager),"), true);
  // Each part of it for the pool that paid it (2026-12-26).
  {
    const of = attack => D.initialWagerEntries({ attackerUuid: "a", ...attack }, attack.joiners ?? 0);
    check("the initial wager by what paid it: Divine Ki; Desperation's Life Points apart, no Capacity; the joiners' and what nobody paid left out", [
      of({ kiWager: 30, wagerFromDivine: true, joiners: 10 }), of({ kiWager: 18, desperationLife: 8 }), of({ kiWager: 25, wagerNotPaid: 25 }),
      of({ kiWager: 20, wagerStamina: 12 })],
      [[{ uuid: "a", amount: 20, life: false, divine: true }], [{ uuid: "a", amount: 10, life: false }, { uuid: "a", amount: 8, life: true, uncounted: true }],
        [{ uuid: "a", amount: 0, life: false }], [{ uuid: "a", amount: 20, life: false, stamina: 12 }]]);
    check("what of a wager the Narrative Stamina paid: apart in it, beside a cost in it, paid with the cost", [
      D.wagerFromStamina({ wager: 10, stamina: 6, costPool: "dkp", wagerPool: "ns" }), D.wagerFromStamina({ wager: 10, cost: 8, stamina: 8, costPool: "ns", wagerPool: "ki" }),
      D.wagerFromStamina({ wager: 10, cost: 8, stamina: 12, costPool: "ns", wagerPool: "ns" })], [6, 0, 4]);
    const system = { ki: { value: 10, max: 100 }, capacity: { spent: 20 }, narrativeStamina: { value: 3 }, life: { value: 40, max: 100, min: 0 }, divineKi: { value: 5, max: 50 } };
    check("given back there: the Stamina with no Capacity, the Life Points of Desperation with none", [
      D.wagerReturnChanges(system, { amount: 20, stamina: 12 }), D.wagerReturnChanges(system, { amount: 8, life: true, uncounted: true }),
      D.wagerReturnChanges(system, { amount: 6, divine: true, uncounted: true })], [
      { "system.ki.value": 18, "system.capacity.spent": 12, "system.narrativeStamina.value": 15 }, { "system.life.value": 48 }, { "system.divineKi.value": 11 }]);
    check("kept on the attack and on whoever joins it", [CHAT.includes("{ desperationLife: desperationLifeOf({ desperationLife }) }"), CHAT.includes("wagerNotPaid: (Number(freeWager) || 0)"),
      read("module", "united-attack.mjs").includes("...(wagerDivine ? { wagerFromDivine: true } : {}),")], [true, true, true]);
  }
  check("both kinds of Diminishing for the initiator",
    /"system\.attacksThisRound": \(Number\(actor\.system\.attacksThisRound\) \|\| 0\) \+ 1,\s*"system\.diminishingDefense"/.test(CHAT),
    true);
  check("Capacity to 0 for everyone in it",
    CHAT.includes('for (const who of everyone) await requestActorUpdate(who, { "system.capacity.spent": who.system.capacity.max });'),
    true);
  check("the losing side is hit with no roll", CHAT.includes('? "Lost the Duel"') && CHAT.includes('defence: "duel"'), true);
  check("the attack carries every wager", CHAT.includes("kiWager: duelTotal(duel),"), true);
  check("Power Duel's Shaken, until the winner is knocked through a Threshold",
    CHAT.includes("until: `threshold:${winner.uuid}`") && COMBAT.includes("await endedBy(other, `threshold:${actor.uuid}`);"),
    true);
  check("Power Duel at Standard", CHAT.includes('{ profile: "simple", foundation: attack.foundation, kiWager: 0'), true);
  check("not played from the sheet", USE.includes("if (maneuver.duel) {"), true);
  check("Transformation Flare's Duel half is said", CHAT.includes("Transformation Flare: ${attack.attackerName} may Transform out of sequence before any Duel roll."),
    true);
}

console.log(`\n${failed} failing`);
// Hitting in Duels (the site's update, checklist 2026-12-18): the winner strikes nobody for what answers hitting; neither attack Absolute.
// Each loser chooses Hit or Not hit in their Apply effects, Hit by default, once - one or the other; no Counter Maneuver there, the Duel being
// theirs; their Automatic being-hit effects (Armored, Prone, Superior: their Damage calculation) either way (the owner's, 2026-12-19).
{
  const CHAT = read("module", "chat.mjs").replace(/\r\n/g, "\n");
  check("Hitting in Duels: no hit for the winner, never Absolute", [
    CHAT.includes("const struck = duelWon ? [] : targets.filter(({ uuid, own }) => own.hit && (uuid !== attacker.uuid));"),
    CHAT.includes('const onHit = duelWon ? { slots: {} } : atMoment(attacker, "hit", { maneuver: { id: attack.maneuverId } });'),
    CHAT.includes("    if (hit && !duelChoice) {\n      const onHit = await techniqueOnHit(attacker, attack, target);"),
    CHAT.includes("return settleAttack(message, { ...attack, targets, kiWager: duelTotal(duel), absolute: false,"),
    CHAT.includes("    absolute: false,\n    duelLosers: losers.map(who => who.uuid),"),
    read("traits", "maneuvers", "duel.dbu").includes("Hitting in Duels. For effects that trigger when a character is hit")],
    [true, true, true, true, true, true]);
  // An attack charged through a Maneuver that marks it (Concentrated Blue's 'Infused with Blue'): each side's own, on its maker's Duel Clashes.
  {
    const cut = name => { const at = CHAT.indexOf(`function ${name}(`); return CHAT.slice(at, CHAT.indexOf("\n}\n", at) + 2); };
    const rows = new Function("fromUuidSync", "duelClashRows", "getTrait", `${cut("chargeMarkOf")}\n${cut("duelSideRows")}\nreturn duelSideRows;`)(
      uuid => ({ uuid, system: { tierOfPower: 6 } }), () => [{ label: "Force", value: 10 }], traits.getTrait);
    const blue = { name: "Infused with Blue", duel: 2 };
    const duelOf = (mine, theirs) => ({ attackerUuid: "a", ...(mine ? { chargeMark: blue } : {}), duel: { initiatorUuid: "v",
      initiating: theirs ? { chargeMark: "concentrated-blue" } : {} } });
    const extra = (attack, side) => rows(attack, side).slice(1).map(row => [row.label, row.value]);
    check("a marked attack in a Duel: 2(T) for its maker, whoever initiated it; nothing for the other",
      [extra(duelOf(true, false), "attacker"), extra(duelOf(true, false), "defender"), extra(duelOf(false, true), "defender"), extra(duelOf(false, true), "attacker")],
      [[["Infused with Blue", 12]], [], [["Infused with Blue", 12]], []]);
    check("its mark read before the charge is let go of, and on the winner's attack", [
      CHAT.includes("if (actor.system.charging.mark) initiating.chargeMark = actor.system.charging.mark;\n    initiating.charges = await (await import(\"./use-maneuver.mjs\")).collectCharges(actor);"),
      CHAT.includes("...(initiating.chargeMark ? { chargeMark: initiating.chargeMark } : {})")], [true, true]);
  }
  check("Hitting in Duels: the loser's Automatic being-hit effects as it is settled, either way - both ways a Duel is won", [
    CHAT.includes("...(duelChoice ? { hitUncounted: 1 } : {}) }, (duelChoice || hitBefore) ? { mode: \"automatic\" } : hitAnswering(attack, target)) : null;"),
    CHAT.includes("const counted = loser ? atMoment(loser, \"being-hit\", { attack: 1, attacker: 1, attackerUuid: made.attackerUuid ?? \"\", hitUncounted: 1 },"),
    CHAT.includes("if ((hit || attack.absolute) && !duelChoice && (game.users.activeGM === game.user)) {"),
    CHAT.includes("const collected = collectReactive(reactiveFor(actor).filter(entry => !skip.includes(entry.sourceId) && !skipBlocks.includes(entry.blockId)), moment, scope, { mode });")],
    [true, true, true, true]);
  check("Hitting in Duels: chosen in Apply effects - Hit by default, Not hit turns off what answers being hit, no Counter Maneuver", [
    CHAT.includes('<input type="radio" name="hit-duel" value="hit" checked/>'),
    CHAT.includes('<input type="radio" name="hit-duel" value="miss"/>'),
    CHAT.includes("const triggersPicked = (duelHit === false) ? []"),
    CHAT.includes("entry.counters = loser ? [] : hitCounters(attack, entry);"),
    CHAT.includes("entry.counterTriggers = loser ? [] : triggersFor(actor, [\"counter-maneuver\"])"),
    CHAT.includes("entry.spends = (own && !notHit && !covered) ? hitSpends(actor, attack, own)"),
    CHAT.includes('<div class="dbu-aw-box dbu-aw-maneuver"${entry.duelLoser ? " hidden" : ""}>'),
    CHAT.includes("duelHitButtons")],
    [true, true, true, true, true, true, true, false]);
  check("Hitting in Duels: once chosen it stands; Not hit carries nothing out; the card's being-hit buttons wait for Hit", [
    CHAT.includes('  const own = targetResult(attack, uuid);\n  if (typeof own?.duelHit === "boolean") return;'),
    CHAT.includes("    if ((choice.duelHit === false) || refused.has(choice)) continue;\n    await requestEdit(message, { type: \"hitPending\""),
    CHAT.includes("return reachedBy(attack, own) && (!(attack?.duelLosers ?? []).includes(own?.uuid) || (own?.duelHit === true));"),
    (CHAT.match(/filter\(each => hitCounts\(attack, each\.own\)\)/g) ?? []).length,
    (CHAT.match(/!hitCounts\(attack, targetResult\(attack, uuid\)\)/g) ?? []).length],
    [true, true, true, 2, 3]);
  check("Hitting in Duels: Hit settled as the Wound is rolled - the Triggered being-hit answers, the Category they add", [
    CHAT.includes("  await settlePendingUse(message, attack);\n  // Hitting in Duels: what being hit brings each loser who counts it as hitting them - Hit, by default.\n  attack = await settleDuelHits(message, attack);"),
    CHAT.includes("const due = (attack?.result?.targets ?? []).filter(own => losers.includes(own.uuid) && own.hit && (own.duelHit !== false) && !own.duelSettled\n"),
    CHAT.includes("taiChiReduction: taiChiReductionFor(target, attacker, incoming, null, own.uuid) || (Number(own.taiChiReduction) || 0),")
      && CHAT.includes("whileHitReduction: (Number(own.whileHitReduction) || 0) + whileHit.value,"),
    // Off the card as it stands, its use settled just before not written back; the Category from every step, none left at 0.
    CHAT.includes("  attack = message.getFlag(SCOPE, ATTACK_FLAG) ?? attack;\n  const losers = attack?.duelLosers ?? [];"),
    CHAT.includes("damageCategory: resolveDamageCategory(made.damageCategory, categoryShift), categoryShift,")],
    [true, true, true, true, true]);

  // Headless: Prone's Category step is Automatic - counted with the Automatic ones, not with the Triggered.
  const { programsFor, reactiveFor } = await import(modUrl("effects/registry.mjs"));
  const { collectReactive } = await import(modUrl("effects/interpreter.mjs"));
  const actor = { name: "Probe", items: [], system: { conditions: { prone: 1 } } };
  const programs = programsFor(actor, { report: () => {} });
  actor.system = { conditions: { prone: 1 }, states: {}, effects: { slots: {}, programs }, baseTierOfPower: 2, tierOfPower: 2 };
  const shift = mode => collectReactive(reactiveFor(actor), "being-hit", { data: actor.system, errors: [], context: { attack: 1 }, queue: [] },
    { mode }).slots?.["incoming.damage.category.shift"]?.add ?? 0;
  check("Prone's being-hit Category: Automatic (counted for a Duel's loser either way), none among the Triggered", [shift("automatic"), shift("triggered")], [1, 0]);

  // Armored: "Attacking Maneuvers that hit you" - waits on Hit (the owner's, 2026-12-19); the predicate registered both places.
  check("Armored waits on Hit: `!hitUncounted`, registered as a bare predicate and answered from the context", [
    read("traits", "aspects", "armored.dbu").replace(/\r\n/g, "\n").includes("[automatic/being-hit]\nrequires !hitUncounted;\nincoming.damage.category.shift -= 1;"),
    read("module", "effects", "parser.mjs").includes('"hitUncounted",'),
    read("module", "effects", "conditions.mjs").includes("hitUncounted: scope => Boolean(scope.context?.hitUncounted),"),
    CHAT.includes('const counted = atMoment(target, "being-hit", own.duelAutoCounted ? context : { ...context, hitUncounted: 1 }, { mode: "automatic" });')],
    [true, true, true, true]);
  // Hit chosen: Armored's on their line at once, as a hit's is once the Strike lands - the Wound window's preview with it (the owner's,
  // 2026-12-19); not counted twice as the Wound is rolled.
  check("Hit chosen: what asks nothing counted on their line then, the Wound's settling not counting it again", [
    CHAT.includes("changes = { ...changes, duelAutoCounted: true, categoryShift, incomingDamage: hitNow.slots?.[\"incoming.damage\"] ?? null,"),
    CHAT.includes('const counted = atMoment(target, "being-hit", { ...context, hitUncounted: 1 }, { mode: "automatic" });\n    const hitNow = atMoment(target, "being-hit", context, { mode: "automatic" });')],
    [true, true]);
  // Headless: its block from its file - its -1 as anyone's hit, none while the hit is not counted.
  const { compile } = await import(modUrl("effects/parser.mjs"));
  const { program, errors } = compile(read("traits", "aspects", "armored.dbu").split(/^---$/m)[1], {});
  const armored = program.blocks.filter(block => block.mode !== "passive").map(block => ({ sourceId: "aspect-armored", sourceName: "Armored",
    program: { ...program, blocks: [block] }, armed: true, available: true, level: 0, stacks: 1 }));
  const step = context => collectReactive(armored, "being-hit", { data: {}, errors: [], context, queue: [] }, { mode: "automatic" })
    .slots?.["incoming.damage.category.shift"]?.add ?? 0;
  check("Armored's block: compiled, its -1 on a hit, none while the hit is not counted", [errors, step({ attack: 1 }), step({ attack: 1, hitUncounted: 1 })],
    [[], -1, 0]);
}

process.exit(failed ? 1 : 0);
