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
  CHAT.includes("if (!(dealt > 0) || !attacker || !target || own.noPunchingDown || (punchingGap(attacker, target) < punchingLeast(attacker)) || delayedHold(attack, own, target)) return 0;"));
// A hit for no Damage has its button (the owner's, 2026-12-24: found by Giuliano's Claude): what answers a hit, or taking none, is done as it is
// dealt - with no button none of it was heard.
{
  const cut = name => { const from = CHAT.indexOf(`export function ${name}(`); return CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2).replace("export ", ""); };
  const label = new Function(`${cut("damageButtonLabel")}\nreturn damageButtonLabel;`)();
  const same = (what, got, wanted) => check(what, JSON.stringify(got) === JSON.stringify(wanted));
  same("a button for Damage, for none, and for Goblin's; none for one an Ally stood in front of, nor for a Vehicle dealt none, nor on a card from before it",
    [label({ damage: 5 }, "Blue"), label({ damage: 0, downThen: false }, "Blue"), label({ damage: 0, goblinDropped: true }, "Blue"), label({ damage: 0, shieldedBy: "Red" }, "Blue"),
     label({ damage: 0, downThen: false }, "Car", { vehicle: true }), label({ damage: 3 }, "Car", { vehicle: true }), label(null, "Blue"), label({ damage: 0 }, "Blue")],
    ["Deal Damage - Blue", "No Damage - Blue", "Deal Damage - Blue", "", "", "Deal Damage - Car", "", ""]);
  // Its window only for a choice there is: at none, what answers taking Damage is no choice.
  const held = { "opponent-damage": [], "hit-unharmed": [] };
  const choices = new Function("held", `const DAMAGE_MOMENTS = { taken: ["opponent-damage"], none: ["hit-unharmed"] }, reactiveFor = () => [], answeredWithCounter = () => false,
    requiresMet = () => true, staminaLeft = () => 0, fromUuidSync = () => null, areOpponents = () => false, divineHealingOpen = () => false,
    hitContext = () => ({}), unarmedTriggers = (who, moment) => held[moment] ?? [];\n${cut("dealDamageChoices")}\nreturn dealDamageChoices;`)(held);
  const any = damage => Boolean(choices({ system: {} }, { damage }).any);
  const seen = [any(0), any(4)]; held["opponent-damage"] = [{ blockId: "a" }]; seen.push(any(0), any(4));
  held["opponent-damage"] = []; held["hit-unharmed"] = [{ blockId: "b" }]; seen.push(any(0));
  same("dealt at a click, or its window: nothing held; what answers taking Damage, at none and at some; what answers taking none", seen, [false, false, false, true, true]);
  check("a Power Duel's Shaken once: at no Damage as the Wound is settled, else as it is dealt",
    CHAT.includes("if (attacker && attack.powerDuel && !own.duelShaken) await powerDuelShaken(attacker, target);"));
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
// What was dealt stays dealt, whatever copy of the attack is written after it - and the Damage is not taken again from it.
{
  const cut = head => { const from = CHAT.indexOf(head); return CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2).replace("export ", ""); };
  const kept = new Function(`${/const asDealt = .*/.exec(CHAT)[0]}\n${cut("export function dealtKept(")}\nreturn dealtKept;`)();
  const of = (...targets) => ({ result: { wound: { total: 9 }, targets } }), line = (uuid, more = {}) => ({ uuid, damage: 10, ...more });
  const same = (what, got, wanted) => check(what, JSON.stringify(got) === JSON.stringify(wanted));
  same("two of an area at once: both dealt, each as it left it",
    kept(of(line("A", { applied: true, damage: 4 }), line("B")), of(line("A"), line("B", { applied: true }))).result.targets,
    [line("A", { applied: true, damage: 4 }), line("B", { applied: true })]);
  const again = of(line("A", { damage: 3 }));
  same("a Re-do Wound changes who has not; an attack not rolled yet, or none on the card, written as it is",
    [kept(of(line("A")), again) === again, kept({ result: { targets: [line("A", { applied: true })] } }, again) === again, kept(undefined, again) === again], [true, true, true]);
  same("one who stepped in, the same", kept({ interventions: [{ uuid: "C", allyUuid: "A", outcome: { applied: true } }] },
    { interventions: [{ uuid: "C", allyUuid: "A", outcome: { damage: 5 } }] }).interventions, [{ uuid: "C", allyUuid: "A", outcome: { applied: true } }]);
  same("done since an older copy that had it under way: done, for what it came to - who was hit and who stepped in",
    [kept(of(line("A", { applied: true, dealing: false, took: 4 })), of(line("A", { applied: true, dealing: true, duelShaken: true }))).result.targets[0],
     kept({ interventions: [{ uuid: "C", allyUuid: "A", outcome: { applied: true, spill: { damage: 5 } } }] }, { interventions: [{ uuid: "C", allyUuid: "A", outcome: { applied: true, spill: { damage: 30 } } }] }).interventions[0].outcome.spill.damage],
    [line("A", { applied: true, dealing: false, duelShaken: true, took: 4 }), 5]);
  // Each deals by its own line alone, on the card as it stands; the whole attack is written at once, never held back behind another (a Strike's
  // result, and the use it was made through settled beside it: the second, waiting, would have sent the card back without its result).
  check("nobody's Damage written with the whole attack; the whole attack never queued",
    !/replaceTarget\(attack, target\.uuid, \{ applied: true/.test(CHAT) && !cut("async function applyAttack(").includes("queuedEdit"));
  check("its Damage changed while the window was open: asked again on what it is now, nothing spent before",
    CHAT.includes("return dealDamageWindow(message, target, fresh);")
    && (CHAT.indexOf("return dealDamageWindow(message, target, fresh);") < CHAT.indexOf("for (const blockId of chosen.before) await spendTriggeredEffect(target, blockId);")));
  check("its Damage not taken by one who has",
    CHAT.includes("await message.setFlag(SCOPE, ATTACK_FLAG, dealtKept(attackOn(message), attack));")
    && CHAT.includes("if (!own || own.applied || dealtAlready(message, target.uuid, attack)) return;"));
}
// Its button left for later: what was so as the Wound was rolled. And a Duel's: neither its winner's "if you hit" nor, Not hit chosen, its loser's.
{
  const deal = CHAT.slice(CHAT.indexOf("async function applyAttackDamage("), CHAT.indexOf("await techniqueAfterDamage(message, attack, attacker, target"));
  check("Defeated by another since: no Death intent; none dealt is not what Defeated them", deal.includes("if (wasDefeated && (own.downThen ?? (damage > 0)) && armsUser")
    && deal.includes("...((((damage > 0) || own.goblinDropped) && !wasDefeated)\n      ? { [`flags.${SCOPE}.lastAttackDamage`]"));
  check("a Duel's loser who chose Not hit answers no hit; its winner has hit nobody",
    ["offerSlimy(", "offerTeamReliance(", "unflinchingWeapon(", "offerBouncyMove(", "offerPhysiqueStrike("]
      .every(name => deal.split("\n").some(row => row.includes(name) && row.includes("if (felt")))
    && deal.split("\n").some(row => row.includes("if (hits && ") && row.includes("oniBreak("))
    // Worded on the hit and its Damage both.
    && ["if (hits && armsUser) await timePrisonOffer(", "if (felt && (revengeGained > 0)", "if ((damage > 0) && hits && armsUser && (armsUser.uuid !== target.uuid) && isCalledShot(attack))",
      "if ((damage > 0) && felt && armsUser && (armsUser.uuid !== target.uuid) && areOpponents(armsUser, target))"].every(row => deal.includes(row)));
}
// The Moments of a hit go to all: every effect answering one that says "hit" `requires !hitUncounted`, one that says the Damage, or none, does not.
{
  const root = path.join(process.argv[2], "traits"), wrong = [], seen = { hit: 0, not: 0 };
  const files = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(each => each.isDirectory() ? files(path.join(dir, each.name)) : each.name.endsWith(".dbu") ? [path.join(dir, each.name)] : []);
  for (const file of files(root)) {
    const [text, script = ""] = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").split(/\n---+\n/);
    for (const [, moment, effect, body] of script.matchAll(/^\[triggered\/(hit-unharmed|hit-not-knocked|hit-below-soak|heavy-hit|opponent-damage|damage-by-attack)[^\]]*?(?:effect (\d+))?\]\n([^[]*)/gm)) {
      const said = text.split("\n").find(row => effect && row.includes(`(${effect})-[`)) ?? text;
      const hit = /If you (are|get) hit/.test(said) || (/dangerous-counter/.test(file) && (effect === "4"));
      seen[hit ? "hit" : "not"]++;
      if (hit !== body.includes("!hitUncounted")) wrong.push(`${path.basename(file)} (${effect ?? "?"}) ${moment}`);
    }
  }
  check(`Not hit chosen, by what each effect says: ${seen.hit} on the hit, ${seen.not} on the Damage${wrong.length ? ` - wrong: ${wrong.join(", ")}` : ""}`, !wrong.length && (seen.hit >= 10) && (seen.not >= 6));
}
// Worded on the hit alone: outside what asks for Damage. And who took theirs is never lost to another client's write (attackOn).
{
  const deal = CHAT.slice(CHAT.indexOf("async function applyAttackDamage("), CHAT.indexOf("await techniqueAfterDamage(message, attack, attacker, target"));
  check("Time Prison, Dark Saiya Power (4): two spaces in, asked at 0 Damage; Rubbery Body off a hit that landed; Mimicry of Bestial Resilience (2) off an Absolute miss too",
    ["\n  if (hits && armsUser) await timePrisonOffer(", "\n  if (felt && !denied && armsUser && (armsUser.uuid !== target.uuid)) await berserkClash(", '\n  if (hits && (attack.foundation === "physical")) {\n    offerRubberyMove(',
      "\n  if (struck && armsUser && (armsUser.uuid !== target.uuid)) await pseudoAfterHit("].every(row => deal.includes(row)));
  const cut = (head, end) => { const from = CHAT.indexOf(head); return CHAT.slice(from, CHAT.indexOf(end, from) + end.length).replace("export ", ""); };
  const { attackOn, dealtKey } = new Function(`const SCOPE = "s", ATTACK_FLAG = "attack", DEALT_FLAG = "dealt";\n${cut("const dealtKey = ", ";\n")}\n${cut("function steppedDealt(", "\n}\n")}\n${cut("const steppedMark = ", ";\n")}\n${
    cut("export function attackOn(", "\n}\n")}\nreturn { attackOn, dealtKey };`)();
  const card = (attack, dealt) => ({ getFlag: (scope, key) => ({ attack, dealt })[key] });
  const attack = { result: { wound: {}, targets: [{ uuid: "Actor.a", damage: 9 }, { uuid: "Actor.b", damage: 9 }] }, interventions: [{ uuid: "Actor.c", allyUuid: "Actor.d", outcome: { damage: 3 } }] };
  const seen = attackOn(card(attack, { [dealtKey("Actor.a")]: { applied: true, damage: 4 }, [dealtKey("Actor.c", "Actor.d")]: { applied: true } }));
  check("left out of the attack by a write beside theirs, still dealt; nobody else; none noted, the attack itself",
    JSON.stringify([seen.result.targets, seen.interventions[0].outcome.applied, attackOn(card(attack, undefined)) === attack, attackOn(card(undefined, {}))])
    === JSON.stringify([[{ uuid: "Actor.a", damage: 4, applied: true }, { uuid: "Actor.b", damage: 9 }], true, true, null]));
}
// Claimed first, taken once; what is not Damage now is not asked for; what an attack's Damage, or another's effect, takes off the Life Points is told.
{
  const cut = head => { const from = CHAT.indexOf(head); return CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2).replace("export ", ""); };
  const deal = cut("async function applyAttackDamage(");
  check("noted on the card before anything of it is done", deal.indexOf("await claimDealt(message, target.uuid, { ...lineMarks, dealing: true }, attack.stepped)") > 0
    && ["setCondition(target, \"guard-down\", 0)", "bubbleTakes(", "studiedShield(", '"system.life.value": lifeAfter'].every(each => deal.indexOf(each) > deal.indexOf("await claimDealt(")));
  const run = new Function("console", "ui", `const TAKING = new Set();\n${cut("async function takingOnce(")}\nreturn takingOnce;`)({ error: () => null }, { notifications: { error: () => null } });
  let done = 0; const slow = () => new Promise(end => setTimeout(() => { done++; end(true); }, 5));
  await Promise.all([run({ id: "m" }, "A", slow), run({ id: "m" }, "A", slow), run({ id: "m" }, "B", slow)]);
  await run({ id: "m" }, "A", async () => { throw new Error("no"); }); await run({ id: "m" }, "A", slow);
  check("two presses at once, taken once; another's own; again after one that failed", done === 3);
  const held = new Function("fromUuidSync", "isAbsoluteMiss", "areOpponents", `${cut("function delayedHold(")}\nreturn delayedHold;`)(() => ({ side: "a" }), own => Boolean(own?.absolute) && !own.hit, (a, b) => a.side !== b.side);
  const late = { technique: { features: ["delayed"] } }, foe = { side: "b" };
  check("Delayed holds an Opponent it hit: not a miss, an Ally, nor as it is detonated", JSON.stringify([held(late, { hit: true }, foe), held(late, { hit: false, absolute: true }, foe),
    held(late, { hit: true }, { side: "a" }), held({ ...late, detonation: true }, { hit: true }, foe), held({}, { hit: true }, foe)]) === "[true,false,false,false,false]");
  check("nothing spent on a Damage Delayed holds, or a Protective Bubble takes whole; the Stamina gone only as it is taken",
    cut("export async function damageAnswers(").includes("if (delayedHold(attack, line, target)) return { damage: rolled, workedDamage: worked };")
    && cut("export function dealDamageChoices(").includes("if (attack && (delayedHold(attack, own, target) ||") && !cut("async function takeAsChosen(").includes("narrativeStamina.value"));
  check("Sleeping's end told: an attack's Damage, who stepped in, their Ally's excess, any other's effect - not one's own",
    deal.includes("await lifeTaken(") && cut("export async function reduceLifePoints(").includes("if (wakes) await lifeTaken(target, taken);")
    && cut("async function lifeTaken(").includes('answerFor(target, "damage-applied"'));
  check("Terrain Slam at those it missed as the attack is concluded, once each", cut("async function frozenTurnAfterAttack(").includes("if (line.weaponHit || line.buddyHit || !(line.hit || isAbsoluteMiss(line))) await terrainSlam(")
    && cut("async function terrainSlam(").includes('?.[dealtKey(target.uuid)]) return;'));
}
// Whoever Intervened is damaged as anyone is; every attack's hit is its maker's last Maneuver's; a Condition's Life Points wake, one's own cost does not.
{
  const cut = head => { const from = CHAT.indexOf(head); return CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2); };
  // The way of anyone it hit (steppedAttack): theirs the only line of the attack, the Ally's excess theirs, Damage and no hit.
  const stepped = new Function("targetResult", "duelStepped", `${cut("export function steppedAttack(").replace("export ", "")}\nreturn steppedAttack;`)((attack, uuid) => attack.result.targets.find(each => each.uuid === uuid) ?? null, () => ({}));
  const entry = { uuid: "B", name: "Blue", allyUuid: "S", allyName: "Sereh", outcome: { damage: 30, soak: 4, reduction: 1, category: "lethal", spill: { uuid: "S", name: "Sereh", damage: 6 } } };
  const made = hit => ({ attackerUuid: "R", absolute: !hit, targetUuid: "S", targets: [{ uuid: "S" }, { uuid: "T" }], modifiers: [{ id: "called-shot", atApparel: true }], result: { wound: { total: 40 }, targets: [{ uuid: "S", hit, shieldedBy: "Blue" }, { uuid: "T", hit: true }] } });
  const mine = stepped(made(true), entry), over = stepped(made(true), entry, { spill: true }), missed = stepped(made(false), entry);
  check("one who stepped in: their Damage, Soak and Category, at them alone, no Called Shot at what the Ally wears",
    JSON.stringify([mine.targetUuid, mine.result.targets.length, mine.result.targets[0].hit, mine.result.targets[0].damage, mine.result.targets[0].damageCategory, mine.modifiers[0].atApparel, mine.result.wound.total])
    === JSON.stringify(["B", 1, true, 30, "lethal", false, 40]));
  check("the excess on their Ally, no hit; an Absolute Attack's miss still one", JSON.stringify([over.targetUuid, over.result.targets[0].damage, over.result.targets[0].excess, over.stepped.spill,
    missed.result.targets[0].hit, missed.result.targets[0].absolute]) === JSON.stringify(["S", 6, true, true, false, true]));
  const dealtLine = new Function(`${cut("function steppedDealt(")}\nreturn steppedDealt;`)();
  check("a Bubble's part off the excess; the excess dealt apart", JSON.stringify([dealtLine(entry, { took: 26 }).outcome.spill.damage, dealtLine(entry, { took: 26 }).outcome.applied, Boolean(dealtLine(entry).outcome.spill.applied),
    dealtLine(entry, { spill: true }).outcome.spill.applied, Boolean(dealtLine(entry, { spill: true }).outcome.applied)]) === "[2,true,false,true,false]");
  // What is over is known only once they are done; none of it where they stand (Dragon of Light, God of Many), less by what they regained.
  check("the excess: under way, not yet; done, theirs; none where they were not Defeated; less by what they regained",
    JSON.stringify([dealtLine(entry).outcome.dealing, dealtLine(entry, { took: 30 }).outcome.dealing, dealtLine(entry, { took: 30, standing: true }).outcome.spill.damage, dealtLine(entry, { took: 30, lost: 27 }).outcome.spill.damage,
      dealtLine(entry, { took: 30 }).outcome.spill.damage]) === "[true,false,0,3,6]"
    && CHAT.includes("(spill && (!entry.outcome.applied || (entry.outcome.dealing && (entry.outcome.took === undefined)) || !(took.damage > 0)))"));
  check("not said to be Defeated where they stand", dealtLine({ ...entry, outcome: { ...entry.outcome, defeated: true } }, { took: 30, standing: true }).outcome.defeated === false);
  // The last of them done on a client the card is not written by: the held Defeat goes, by what the card will say.
  {
    const come = new Function(`${cut("function damageToCome(")}\nreturn damageToCome;`)();
    const here = new Function(`const interventions = attack => attack.interventions ?? [];\n${cut("function steppedDealt(")}\n${/const endedHere = [\s\S]*?;\n/.exec(CHAT)[0]}\nreturn endedHere;`)();
    const now = more => ({ result: { targets: [] }, interventions: [{ ...entry, outcome: { ...entry.outcome, applied: true, dealing: true, ...more } }] }), whose = { uuid: "B", allyUuid: "S" };
    check("whoever stepped in done, none over; some over still to come; the excess done; a Delayed Technique's hold", JSON.stringify([come(now({})), come(here(now({}), whose, { took: 30, lost: 24 })), come(here(now({}), whose, { took: 30, lost: 30 })),
      come(here(now({ dealing: false, took: 30 }), { ...whose, spill: true }, { took: 6 })), come(here({ ...now({}), interventions: [{ ...entry, outcome: { damage: 30, spill: null } }] }, whose))]) === "[true,false,true,false,false]");
    const life = deal => deal.indexOf('stepped: attack.stepped, ...result, dealing: true }') > deal.indexOf('"system.life.value": lifeAfter') && deal.indexOf('...result, dealing: true }') < deal.indexOf("await lifeTaken(");
    check("what is over known as their Life Points are written, before anything more is asked", life(cut("async function applyAttackDamage(")));
  }
  check("the excess dealt keeps what it was, its Ally standing or not", JSON.stringify([dealtLine(entry, { spill: true, took: 6, standing: true }).outcome.spill.damage, dealtLine(entry, { spill: true, took: 4 }).outcome.spill.took]) === "[6,4]");
  const elsewhere = stepped({ targetUuid: "T1", targetName: "T1", result: { wound: { total: 40 }, targets: [{ uuid: "S", hit: true }] }, modifiers: [] }, entry);
  check("in front of somebody an Area caught: not the one a Grenade was thrown at", elsewhere.targetUuid === "T1" && elsewhere.targets[0].uuid === "B");
  check("a hold on the Ally's attack waits for the excess, and goes on where there is none after all", CHAT.includes("if (!over) await releaseHolds(attack, attack.stepped.allyUuid);") && CHAT.includes("> 0))) await releaseHolds(attack, line.uuid);"));
  check("no answer to taking none from a hit a Delayed Technique holds", CHAT.includes("if (!who || delayedHold(attack, line, who)) continue;"));
  check("the last Maneuver's hits, a Basic Attack's too", cut("async function applyAttackDamage(").includes("await lastHit(message, attack, own, target);")
    && !cut("async function techniqueAfterDamage(").includes("lastManeuver"));
  const RT = fs.readFileSync(path.join(process.argv[2], "module", "effects", "moments-runtime.mjs"), "utf8");
  check("Poisoned, Compelled wake; a Backlash and Holstein Shock are one's own", RT.includes("if (sapped > 0) await (await import(\"../chat.mjs\")).lifeTaken(actor, sapped);")
    && CHAT.includes(", Backlash`, own: true });") && CHAT.includes("own: true, momentum: !controlled });"));
}
// A Defeat held for the attack waits on whoever is still taking theirs, not on one done.
{
  const cut = head => { const from = CHAT.indexOf(head); return CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2); };
  const come = new Function(`${cut("function damageToCome(")}\nreturn damageToCome;`)(), of = more => ({ result: { targets: [{ uuid: "A", damage: 5, ...more }] } });
  check("under way: still to come; done, Delayed, or their own: not", JSON.stringify([come(of({})), come(of({ applied: true, dealing: true })), come(of({ applied: true, dealing: false })),
    come(of({ applied: true, delayed: true })), come(of({ applied: true, dealing: true }), "A")]) === "[true,true,false,false,false]");
  check("what a Punisher Guard's or Divine Counter's Basic Attack held goes on where another took its blow", CHAT.includes("settledTargets.filter(each => each.shieldedBy || each.weaponHit || each.buddyHit)")
    && CHAT.includes("await punishRelease(attack.punish.cardId, false);\n  if (attack.divineCounter?.attackerUuid"));
}
// Life Points of one's own: one way to pay them (payOwnLife), whatever effect asks.
{
  const cut = head => { const from = CHAT.indexOf(head); return CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2).replace("export ", ""); };
  const paid = async (life, amount, slots = {}, extra = {}) => {
    const said = [], data = { THRESHOLDS: { healthy: 0, bruised: 0 }, thresholdKey: value => ((value > 50) ? "healthy" : "bruised") };
    const pay = new Function("DBUCharacterData", "typicalMinion", "requestActorUpdate", "sayApparelBreak", "reducedMomentum", `${cut("export function crossesThreshold(")}\n${cut("export async function setOwnLife(")}\n${
      cut("export async function payOwnLife(").replace('await import("./conditions.mjs")', "{ ownLifeLoss: (who, n) => (who.system.effects.slots[\"life.ownLossHalved\"] ? Math.floor(n / 2) : n) }")}\nreturn payOwnLife;`)(
      data, () => false, async (who, changes) => said.push(changes["system.life.value"], changes["flags.dbu-ttrpg.ownDefeat"]), async () => said.push("apparel"), async () => said.push("reduced"));
    return [(await pay({ system: { life: { value: life, max: 100, min: 0 }, effects: { slots } } }, amount, {}, extra)).lost, ...said];
  };
  check("paid: through a line, Apparel and Reduced Momentum; not through one, neither; waived, the Apparel alone; Dead's half; no lower than the least, one's own Defeat",
    JSON.stringify([await paid(60, 20), await paid(90, 20), await paid(60, 20, {}, { momentum: false }), await paid(60, 20, { "life.ownLossHalved": true }), await paid(10, 40)])
    === JSON.stringify([[20, 40, false, "apparel", "reduced"], [20, 70, false], [20, 40, false, "apparel"], [10, 50, false, "apparel", "reduced"], [10, 0, true]]));
  const all = ["maneuvers", "use-maneuver", "transformations"].map(name => fs.readFileSync(path.join(process.argv[2], "module", `${name}.mjs`), "utf8")).join("\n") + CHAT;
  check("no cost in Life Points written by hand", !/"system\.life\.value": [^\n]*(ownLifeLoss|- (cost|spent|wager|lost))\b/.test(all.replace(/await actor\.update\(\{ "system\.life\.value": value - lost,/, "")));
  const RT = fs.readFileSync(path.join(process.argv[2], "module", "effects", "moments-runtime.mjs"), "utf8");
  check("a script's too, but Kaioken's", RT.includes('if (lifeOwn && !by && (slots["life.noReduced"] !== true)) await chat.reducedMomentum(actor);')
    && [["kaioken", "crimson-sacrifice"], ["super-kaioken", "multiplied-power"]].every(([folder, name]) => fs.readFileSync(path.join(process.argv[2], "traits", "transformations", "enhancements", folder, "traits", `${name}.dbu`), "utf8").includes("allow life.noReduced;")));
}
// What an attack goes through of a Soak Value and a Damage Reduction: whoever Intervened, and the excess, as a hit.
{
  const cut = head => { const from = CHAT.indexOf(head); return CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2); };
  const past = new Function("DAMAGE_CATEGORIES", "profileSoakIgnored", "profileFor", `${cut("function pastPiercing(")}\nreturn pastPiercing;`)(
    { standard: { soakMultiplier: 1 }, direct: { soakMultiplier: 0.5 } }, (who, attack) => attack.insight ?? 0, attack => ({ ignoresHalfDamageReduction: attack.concentrated }));
  const at = (attack, more = {}) => Object.values(past({}, attack, { base: 20, category: "standard", held: 10, ...more }));
  check("nothing gone through; a Category; Piercing's quarter; a Profile's Soak; Armor-Piercing; Concentrated and Bludgeoning; all of it, Scarlet Spotter's; what is not pierced",
    JSON.stringify([at({}), at({}, { category: "direct" }), at({ weapon: { soakIgnored: 0.25 } }), at({ insight: 6 }), at({}, { pierced: 4 }), at({ concentrated: true }, { pierced: 4 }),
      at({ concentrated: true, weapon: { damageReductionIgnored: 0.5 } }), at({ ignoresDamageReduction: true }, { other: 3 }), at({}, { pierced: 40, other: 3 })])
    === JSON.stringify([[20, 10], [10, 10], [15, 10], [14, 10], [20, 6], [20, 3], [20, 0], [20, 0], [20, 3]]));
  check("a Delayed Technique's hit spends nothing it will lose; its detonation keeps its Category's steps, a Duel's loser their word", CHAT.includes("const kept = (attack.detonation && Number.isFinite(attack.raisedSteps)) ? attack.raisedSteps : null;")
    && CHAT.includes("if (!reachedHere || delayedHold(attack, entry.own, target)") && CHAT.includes('"beingHitStep", "beingHitAsked", "duelHit", "duelSettled", "duelAutoCounted"].filter(key =>') && CHAT.includes("applied: false, ...hitThen(target) })),"));
}
// Blessed by Fate (4)'s second Wound Roll: made with the attacker's parts - a list of the loop's own of the same name hid the function, and the roll threw.
{
  const from = CHAT.indexOf("async function rollAttackWoundWork("), work = CHAT.slice(from, CHAT.indexOf("\n}\n", from));
  check("nothing in the Wound's own work hides the functions it calls", !/(?:const|let) (woundParts|woundDice|rollSide|damageAnswers|beingHitParts|damageTaken)\b/.test(work) && work.includes("() => rollWound({ ...woundOptions, collect: false, carried: spentOn })"));
  check("the second is the first made again: the same parts, read before Overwhelm is spent, a Critical Result's own on both", work.indexOf("const madeOf = woundParts(attacker, attack);") < work.indexOf("let wound = await rollWound();")
    && (work.match(/woundParts\(attacker, attack\)/g) ?? []).length === 1 && work.indexOf("Brutal Kata (Critical)") < work.indexOf("    return wound;\n  };"));
}
// Dragon of Light (6): Life Points regained, never Damage prevented (found by the passes, 2026-12-24: the Damage came out lower, or none).
{
  const from = CHAT.indexOf("async function lightRescue("), body = CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2);
  const rescue = (life, damage, held) => new Function("game", "alliesWithin", "SPHERE_RADIUS", "SCOPE", "askPlayerChoice", "requestActorUpdate", `${body}\nreturn lightRescue;`)(
    { combat: { id: "c" } }, () => [{ name: "Haze", getFlag: () => null, system: { baseTierOfPower: 2, resources: { negativeenergy: { stacks: held } } } }], { large: 4 }, "dbu-ttrpg", async () => "yes", async () => {})(
      { name: "Trunks", system: { life: { value: life, max: 100, min: 0 }, effects: { slots: {} } } }, damage);
  check("Dragon of Light: what they regain, the Damage left alone; not asked where they stand; no more than they are missing",
    (await rescue(10, 30, 10)) === 40 && (await rescue(40, 30, 10)) === 0 && (await rescue(95, 200, 10)) === 5);
  const deal = CHAT.slice(CHAT.indexOf("async function applyAttackDamage("));
  check("and it is written with the Damage", deal.includes("const settled = target.system.life.value + regained - losing;") && deal.includes("  const damage = shielded;"));
  check("the last attack's Damage noted only as it Defeats them, gone with any other loss", deal.includes("(lifeAfter <= least) ? { damage: Number(damage) || 0, round: roundKey() } : null")
    && (CHAT.match(/"flags\.dbu-ttrpg\.lastAttackDamage": null/g) ?? []).length === 2);
}
// One press of a card's loss of Life Points, taken once.
check("Express Ticket's, the spikes' and the Collision's button: marked, then taken", CHAT.includes('takingOnce(message, "express", async () => {') && CHAT.includes('takingOnce(message, "spikes", async () => {')
  && CHAT.includes('return takingOnce(message, "collision", async () => {'));
check("a Defeat held for an attack nobody dealt is theirs as the Combat ends, before anything is regained", (text => text.indexOf("await releaseFinalChance(actor);") < text.indexOf("await endEncounterFor(actor);"))(
  (all => all.slice(all.indexOf('Hooks.on("deleteCombat"')))(fs.readFileSync(path.join(process.argv[2], "module", "combat.mjs"), "utf8").replace(/\r\n/g, "\n"))));
// Hits that are not plain (found by the passes, 2026-12-24).
{
  const cut = head => { const from = CHAT.indexOf(head); return CHAT.slice(from, CHAT.indexOf("\n}\n", from) + 2).replace("export ", ""); };
  check("every Strike that finds one it had missed does as a hit does", ["async function homingRetry(", "async function focusedRetry(", "async function mishapRestrike("].every(name => { const text = cut(name);
    return text.includes("await becomesHit(attack, own, target)") && text.includes("if (hit) await hitAfterMiss(message, attack, uuid);"); })
    && cut("async function declareStrikeCritical(").includes("await hitAfterMiss(message, attack, line.uuid);") && cut("async function resettleAttack(").includes("await hitAfterMiss(message, attack, entry.uuid);"));
  const broken = async (more, own) => { const said = [];
    await new Function("requestEdit", "fromUuidSync", "targetResult", "techniqueOnHit", "settledNote", `${cut("async function hitAfterMiss(")}\nreturn hitAfterMiss;`)(async (m, r) => said.push(r.type), uuid => (uuid ? { uuid } : null), () => own, async () => { said.push("broken"); return []; }, async () => null)({}, { attackerUuid: "A", ...more }, "B");
    return said.join(); };
  check("the miss's offers gone, Penetration once, none for a Duel's winner", (await broken({}, {})) === "missOffersDropped,broken" && (await broken({}, { onHitDone: true })) === "missOffersDropped" && (await broken({ duelLosers: ["B"] }, {})) === "missOffersDropped");
  const thrown = new Function(`${cut("function reflectedTechnique(")}\nreturn reflectedTechnique;`)()({ itemId: "T", ultimate: true, secondProfile: "cutting", superProfile: "karmic", absolute: true, features: ["powerbomb", "delayed", "homing", "condition", "accurate"], linked: { strike: "high", wound: "low" }, choices: {} });
  check("a Technique thrown back: its Wound Roll's, nothing of the Strike's nor after it", JSON.stringify([thrown.features, thrown.secondProfile, thrown.superProfile, thrown.absolute, thrown.linked]) === JSON.stringify([["powerbomb"], "cutting", "", false, { strike: "", wound: "low" }]));
  check("its Wound Roll made again is the one's it was thrown back from; striking again, the one's who threw it", cut("function woundSides(").includes("uuid: attack.woundBy || attack.attackerUuid,")
    && cut("async function settleWoundAgain(").includes("const attacker = woundRoller(attack);") && cut("async function woundStage(").includes("const attacker = missed ? striker : woundRoller(attack);"));
  const left = new Function("damageButtonLabel", "isVehicle", "fromUuidSync", "interventions", "isAbsoluteMiss", `${cut("function buttonsLeft(")}\nreturn buttonsLeft;`)(own => (own.shieldedBy ? "" : "Deal"), () => false, uuid => uuid, attack => attack.interventions ?? [], line => line.absolute === true);
  check("a Duplicate goes with the last of its attack's Damage, not as its Wound is rolled", left({ result: { targets: [{ uuid: "A", hit: true }, { uuid: "B", hit: true, applied: true }] } }) && !left({ result: { targets: [{ uuid: "A", hit: true }, { uuid: "B", hit: false }] } }, "A") && left({ result: { targets: [{ uuid: "A", hit: true, applied: true, dealing: true }] } })
    && !left({ result: { targets: [{ uuid: "A", hit: true, shieldedBy: "C" }] }, interventions: [{ outcome: { applied: true, damage: 4, spill: { applied: true, damage: 2 } } }] }) && left({ interventions: [{ outcome: { applied: true, damage: 4, spill: { damage: 2 } } }] })
    && cut("async function explodeGhost(").includes("ceasesAfterAttack`]: true"));
  const turned = new Function("answerFor", `${cut("export async function criticalTurned(")}\nreturn criticalTurned;`)(async () => ({ slots: { "attack.energyCharges": { add: 1 } } }));
  const scores = (actor, more, opts) => turned({ attackerUuid: "R", woundBy: "M", energyCharges: 1, ...more }, { uuid: actor }, { outcome: "" }, { outcome: "critical" }, "wound", opts);
  check("a Critical Result on a Wound Roll thrown back is its maker's, not the thrower's, nor a Power Flare's", (await scores("M")).criticalCharged === true && !(await scores("R")).criticalCharged && !(await scores("M", {}, { flare: true })).criticalCharged);
  {
    // What avoiding an attack does - at once, or by a defence made again after (found by the passes, 2026-12-25: a Parry saved by Karma offered no Reflect).
    const told = async (defense, opts, more = {}) => { const said = [];
      const names = ["offerReflect", "offerAbsorb", "offerWildCounter", "offerElasticLaunch", "offerShockTornado", "offerOnMiss", "notHitBy", "offerDisarming", "offerWatcherPowerUp", "offerTornadoStrike", "askMajinRaised"];
      const run = new Function("requestEdit", "missContext", "defenceFor", "targetResult", "replaceTarget", "isAbsoluteMiss", "fromUuidSync", "DODGE_DEFENCES", "absoluteReach", "DEFEND_OPTIONS", "punishResolved", "divineCounterResolved", ...names,
        `${cut("function forMissing(")}\n${cut("async function avoidedOffers(")}\n${cut("async function avoidedAfterAll(")}\nreturn avoidedAfterAll;`);
      const missContext = { uuid: "" };
      await run((m, r) => { if (r.offer) said.push(`${r.offer.maneuverId}@${missContext.uuid}`); }, missContext, () => ({ evade: { offer: "movement", name: "Afterimage" } }), (attack, uuid) => attack.result.targets.find(each => each.uuid === uuid),
        (attack, uuid, change) => attack.result.targets.map(each => (each.uuid === uuid) ? { ...each, ...change } : each), () => false, uuid => uuid, ["dodge"], () => false, { parry: {} }, async () => {}, async () => {},
        ...names.map(name => (...args) => said.push((name === "notHitBy") ? `notHit ${args[2].dodged}` : `${name.replace("offer", "")}${name === "OnMiss" ? "" : `@${missContext.uuid}`}`)))(
        {}, { attackerUuid: "A", result: { targets: [{ uuid: "B", hit: true, defense, ...more }] } }, { uuid: "B", name: "B" }, { answer: { total: 9 } }, opts);
      return said.join(" "); };
    check("a Parry that avoids it after all: all it offers, each tagged with the miss; a Dodge: Afterimage's alone, dodged; hit but for another roll: no Parry's",
      (await told("parry", { parried: true })) === "notHit false Disarming@ OnMiss@ WatcherPowerUp@ TornadoStrike@ movement@B Reflect@B Absorb@B WildCounter@B ElasticLaunch@B ShockTornado@ askMajinRaised@"
      && (await told("dodge", {})) === "notHit true Disarming@ OnMiss@ TornadoStrike@ movement@B askMajinRaised@"
      && (await told("parry", { dodged: true })) === "notHit true Disarming@ OnMiss@ WatcherPowerUp@ TornadoStrike@ movement@B askMajinRaised@");
    {
      const deal = cut("async function applyAttackDamage(");
      const said = [], names = ["offerWatchfulGaze", "offerFlowExploit", "offerUnscathedExploit", "offerAngelicCounter", "offerGravityTechnique", "offerFelineTechnique", "genieOffer", "offerRebuke", "offerRetractable", "offerSinisterUnharmed"];
      new Function("missContext", "fromUuidSync", "absoluteReach", ...names, `${cut("function offerOnMiss(")}\nreturn offerOnMiss;`)({ uuid: "" }, uuid => ({ uuid }), () => true, ...names.map(name => () => said.push(name)))({}, { attackerUuid: "A", absolute: true }, { uuid: "B", hit: false, defense: "dodge", answer: {} }, { uuid: "A" });
      check("an Absolute Attack's miss offers nothing for taking no Damage: its half is still to come", said.join() === "offerWatchfulGaze,offerRebuke,offerRetractable,offerSinisterUnharmed");
      check("Majin-Raised (4) for any miss; Divine Flex not behind a Bubble; Spirit Sword and Aggressive Taunt at an Opponent", (CHAT.match(/  if \(attacker\) askMajinRaised\(attacker, /g) ?? []).length === 2 && deal.includes("!own.buddyHit && !bubble.said && !entity.said)")
        && deal.includes("if (attack.spiritSword && armsUser && areOpponents(armsUser, target)") && deal.includes("if (armsUser && areOpponents(armsUser, target) && (damage > 0) && !isAbsoluteMiss(own)) {\n    await countDamagingAttack("));
      check("Agile Warrior's first attack gives no Diminishing Defense; Sweeping doubles what the Strike gave", CHAT.includes("      else if (!agileFree) {\n        diminished = ") && deal.includes("(own.diminished !== 0)") && deal.includes("(helping * target.system.diminishing.defense.perAttack)"));
      check("Collision Damage claimed before it is taken, the window closed claiming nothing", (text => text.indexOf("if (!chosen) return null;") < text.indexOf("if (claim && !await claim()) return null;") && text.indexOf("if (claim && !await claim())") < text.indexOf("await takeCollision("))(cut("async function askCollisionDamage(")));
      check("the Energy Charge out of sequence takes no Action", fs.readFileSync(path.join(process.argv[2], "module", "use-maneuver.mjs"), "utf8").replace(/\r\n/g, "\n").includes("    if (!outOfSequence) await payActions(actor, maneuver);\n    const divineBefore ="));
      check("Infused with Blue: nothing Triggered that answers being hit, as the button is pressed either", ["offerSlimy(", "berserkClash(", "offerBouncyMove(", "offerPhysiqueStrike(", "unflinchingWeapon("].every(each => new RegExp(`felt && !denied[^\\n]*${each.replace("(", "\\(")}`).test(deal))
        && deal.includes("const uncounted = hitContext(attack, target, own);") && fs.readFileSync(path.join(process.argv[2], "module", "effects", "moments-runtime.mjs"), "utf8").includes("!context.without.includes(entry.blockId)"));
    }
    check("told of not being hit once an attack, its offers each time; one missed already, nothing again", (await told("dodge", {}, { notHitTold: true })) === "Disarming@ OnMiss@ TornadoStrike@ movement@B askMajinRaised@"
      && (await told("dodge", {}, { hit: false })) === "");
    check("every defence made again goes that way", ["async function mishapRedodge(", "async function artfulParry(", "async function redefendWith(", "async function resettleAttack("].every(name => cut(name).includes("await avoidedAfterAll("))
      && (CHAT.match(/await notHitBy\(/g) ?? []).length === 2 && CHAT.includes("shockTornado: true, onMiss: actor.uuid"));
    check("a Ghost goes with its blast's Damage, not another attack's", cut("async function makerCeases(").includes("(attack?.ghostBlast && maker?.getFlag?.(SCOPE, \"ceasesAfterAttack\"))"));
  }
  check("dealt off the Wound Roll it was, whatever a Re-do comes to; an attack on oneself absorbed by nobody", CHAT.includes("Number.isFinite(own.dealtWound)) ? { ...attack.result.wound, total: own.dealtWound }") && cut("async function postHostileChase(").includes("absorbed: null, modifiers:"));
  check("a Vehicle thrown an attack back at is hit as any; Sweeping's second helping is its Pilot's", !CHAT.includes("(!reflecting && everyone.some(isVehicle))") && CHAT.includes("const pilot = doubled ? fromUuidSync((attack.vehicleDodges ?? [])"));
}
console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
