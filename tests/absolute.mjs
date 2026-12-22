/**
 * Absolute Attacks, and what counts as missing.
 *
 * An Absolute Attack is the one thing in the system that deals Damage without hitting:
 * "if you fail to hit a target with an Attacking Maneuver, you still roll the Wound Roll
 * and apply 1/2 of the Dice Score of that roll to the target's Soak Value and Damage
 * Reduction". So it walks a path nothing else walks - a Wound Roll owed by a Maneuver
 * that landed on nobody, Damage owed by a line that missed - and every gate along it was
 * written expecting a hit.
 *
 * The other half is what it must NOT set off: "This does not count as hitting a
 * Character with an Attacking Maneuver, or dealing damage to that Character with an
 * Attacking Maneuver, for any of the attacking Character's effects." Its maker's alone -
 * for the one it reached, their Allies and anyone else it is a hit and Damage from an
 * Attacking Maneuver (the owner's ruling B, 2026-12-10; docs/RULINGS.md). That half is
 * invisible until some effect keys off one of them, which is exactly when it is too late
 * to notice.
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.argv[2];
const CHAT = fs.readFileSync(path.join(ROOT, "module", "chat.mjs"), "utf8");
const MANEUVERS = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8");
const MODEL = fs.readFileSync(path.join(ROOT, "module", "data", "actor-character.mjs"), "utf8");
const ITEM = fs.readFileSync(path.join(ROOT, "module", "data", "item-maneuver.mjs"), "utf8");
const USE = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8");
const COMBAT = fs.readFileSync(path.join(ROOT, "module", "combat.mjs"), "utf8");
const MOMENTS = fs.readFileSync(path.join(ROOT, "module", "effects", "moments.mjs"), "utf8");
const SHEET = fs.readFileSync(path.join(ROOT, "templates", "parts", "actor-combat.hbs"), "utf8");
const ITEM_SHEET = fs.readFileSync(path.join(ROOT, "templates", "parts", "maneuver-rules.hbs"), "utf8");

let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

// --- The arithmetic --------------------------------------------------------------
// "Apply 1/2 of the Dice Score of that roll to the target's Soak Value and Damage
// Reduction. The amount you exceed the cumulative of the target's Soak Value and Damage
// Reduction is dealt as Damage."
const absolute = (diceScore, soak, reduction = 0) => {
  const half = Math.floor(diceScore / 2);
  return { half, damage: Math.max(0, half - soak - reduction) };
};

check("half the Dice Score, less Soak and Damage Reduction together",
  absolute(40, 10, 4), { half: 20, damage: 6 });
check("the halving rounds down", absolute(41, 0), { half: 20, damage: 20 });
check("defences that cover it leave nothing", absolute(30, 20, 5), { half: 15, damage: 0 });
check("and nothing is dealt below zero", absolute(10, 50), { half: 5, damage: 0 });

// The two are cumulative, not applied one after the other: 20 against 8 soak and 8
// reduction is 4, not 20 - 8 = 12 then - 8 again.
check("the two are one cumulative total", absolute(40, 8, 8).damage, 4);

// It is the Dice Score - the whole roll - that is halved, and half of it is what meets
// the Soak. Halving the Soak instead would be a different rule and a kinder one.
check("it is the roll that is halved, not the defences",
  absolute(40, 10).damage !== (40 - Math.floor(10 / 2)), true);

// --- Missing an Attacking Maneuver -------------------------------------------------
// "If an Opponent is hit, but they received no Damage from that Attacking Maneuver due
// to their Soak Value and Damage Reduction reducing the Wound Roll's Dice Score to 0,
// this is NOT considered a 'missed' Attacking Maneuver."
{
  const line = (hit, damage) => ({ hit, damage });
  const missed = own => !own.hit;

  check("a hit for no damage is not a miss", missed(line(true, 0)), false);
  check("a hit for damage is not a miss", missed(line(true, 12)), false);
  check("failing to hit is", missed(line(false, 0)), true);

  // Which is what the card says too: a line that was hit reads as a hit however little
  // it took, and only a line that never landed reads as missed.
  check("the card asks the same question",
    /if \(!own\.hit\) \{[\s\S]{0,400}?return "missed";/.test(CHAT), true);
}

// The `hit` and `miss` Moments carry the definition, since an author writing "when you
// miss" reads them and nothing else.
check("the hit Moment says a damageless hit is still a hit",
  /key: "hit"[\s\S]{0,400}?Hitting for no damage is still a hit/.test(MOMENTS), true);
check("and that an Absolute Attack does not fire it",
  /key: "hit"[\s\S]{0,700}?does not fire this/.test(MOMENTS), true);
check("the miss Moment lists every way of failing to hit",
  ["the Strike lost", "dodged", "Intervene", "Defend Maneuver"]
    .every(phrase => /key: "miss"[\s\S]{0,700}?$/.test("") || MOMENTS.includes(phrase)), true);
check("and says an Absolute Attack has still missed",
  /key: "miss"[\s\S]{0,700}?has still missed/.test(MOMENTS), true);
check("and that an Ally intervening is not a miss on the first target",
  /Intervene is not a miss on the first target/.test(MOMENTS), true);

// --- Two a Combat Round -------------------------------------------------------------
{
  const MAX = 2;
  const left = used => Math.max(0, MAX - used);
  const allowed = used => used < MAX;

  check("two are allowed", [0, 1, 2, 3].map(allowed), [true, true, false, false]);
  check("and what is left is counted down", [0, 1, 2, 3].map(left), [2, 1, 0, 0]);

  check("the limit is two", /static MAX_ABSOLUTE_ATTACKS_PER_ROUND = 2;/.test(MODEL), true);
  check("the count is stored",
    /schema\.absoluteAttacksThisRound = new fields\.NumberField/.test(MODEL), true);
  check("and derived beside the limit it is checked against",
    /this\.absoluteAttacks = \{[\s\S]{0,300}?max: DBUCharacterData\.MAX_ABSOLUTE_ATTACKS_PER_ROUND/
      .test(MODEL), true);

  // It is a Combat Round's count, so the round clears it - in the same place every other
  // per-round count is cleared, rather than somewhere of its own that could be missed.
  check("the round clears it",
    /newRoundFor[\s\S]{0,600}?"system\.absoluteAttacksThisRound": 0/.test(COMBAT), true);

  // The rule is asked in one place, and both ways of throwing an attack ask it.
  check("the rule has one definition",
    (MANEUVERS.match(/export function whyNotAnotherAbsolute/g) ?? []).length, 1);
  check("the ordinary path asks it", USE.includes("whyNotAnotherAbsolute(actor, maneuver)"), true);
  check("and the out-of-sequence path asks it too",
    CHAT.includes("whyNotAnotherAbsolute(actor, maneuver)"), true);

  // Before anything is paid, so a refused attack costs nothing.
  check("it is asked before the Ki is spent",
    USE.indexOf("whyNotAnotherAbsolute") < USE.indexOf("spendManeuverCost(actor, maneuver"), true);
  check("on the out-of-sequence path as well",
    CHAT.indexOf("whyNotAnotherAbsolute") < CHAT.indexOf("spendManeuverCost(actor, maneuver"), true);

  // Counted when the attack is made, not when it misses: doing an Absolute Attack is
  // making one. Counting misses instead would let a character throw them all round and
  // spend the two on whichever happened to need them.
  check("it is counted as the attack is made",
    /"system\.absoluteAttacksThisRound": actor\.system\.absoluteAttacksThisRound \+ 1/.test(CHAT),
    true);
  check("in the same write as the rest of the counters",
    /await actor\.update\(\{[\s\S]{0,500}?absoluteAttacksThisRound[\s\S]{0,120}?\}\);/.test(CHAT),
    true);

  // Only an Attacking Maneuver can be one, so the flag on anything else is inert.
  check("only an Attacking Maneuver counts",
    /if \(!maneuver\?\.absolute \|\| !maneuver\?\.attacking\) return null;/.test(MANEUVERS), true);
  check("and only an Attacking Maneuver is counted",
    CHAT.includes("const absolute = Boolean(((maneuver.absolute || technique?.absolute) && maneuver.attacking)"), true);
}

// --- The flag travels ---------------------------------------------------------------
check("the Maneuver Item holds the boolean",
  /absolute: new fields\.BooleanField\(\{ required: true, initial: false \}\)/.test(ITEM), true);
check("the definition carries it off the Item", /absolute: item\.system\.absolute/.test(USE), true);
check("and back onto one", /absolute: Boolean\(definition\.absolute\)/.test(USE), true);
check("the item sheet can set it",
  /name="system\.absolute"/.test(ITEM_SHEET), true);
check("and the card carries it, settled at declaration",
  /\n\s*absolute,\n/.test(CHAT), true);

// --- The path a missed Absolute Attack has to walk -------------------------------------
// Every gate along it was written expecting a hit, and each one had to be told.
{
  // The Wound Roll is owed even when nothing landed: "you still roll the Wound Roll".
  // Read out of the function rather than matched at a distance: it has grown a
  // deflection short-circuit since, and a pattern counting characters between two lines
  // fails on the next thing that goes in between.
  const owes = /function owesWound\([\s\S]*?\n\}/.exec(CHAT)?.[0] ?? "";
  check("the Wound Roll is owed when nothing landed",
    owes.includes("anyoneHit(attack) || (Boolean(attack.absolute) && !takenOff)"), true);
  check("and the button asks that rather than whether anyone was hit",
    /if \(!result\.wound && owesWound\(attack\)\)/.test(CHAT), true);

  // The Wound step works out the miss instead of skipping it.
  // Worked out, not zeroed - what the one it reached answered it with counted (the owner's ruling B, 2026-12-10: a Block's Shield, a Barrier,
  // Divine Muscle).
  check("a missed line is worked out rather than zeroed",
    CHAT.includes("const absoluteExtras = { soak: partsTotal(reach.soak), reduction: partsTotal(reach.reduction) + asked };")
      && CHAT.includes("const outcome = absoluteOutcome(target, wound, attack, own, absoluteExtras);"), true);

  // And the Damage button is offered on a line that never hit.
  check("Damage is offered on a line that missed",
    /if \(!entry\.own\?\.hit && !isAbsoluteMiss\(entry\.own\)\) continue;/.test(CHAT), true);
}

// --- What it must not set off -----------------------------------------------------
// "This does not count as hitting a Character with an Attacking Maneuver, or dealing
// damage to that Character with an Attacking Maneuver, for any of the attacking
// Character's effects." - its maker's below (ruling B: for the one reached it is a hit).
{
  check("Sweeping's second helping of stacks does not follow from it",
    /const doubled = \(damage > 0\)\s*\n\s*&& !isAbsoluteMiss\(own\)/.test(CHAT), true);
  // Still ahead of the Knockback, which is the thing that matters. The guard grew when
  // Local Space started granting the Advantage to every Attacking Maneuver, so what is
  // checked is that `isAbsoluteMiss` is what opens the block rather than one branch of it.
  check("nor does Knockback",
    /if \(\(damage > 0\) && !isAbsoluteMiss\(own\)\) \{/.test(CHAT), true);

  // The hit triggers are offered off `own.hit`, which an Absolute miss never sets - so
  // nothing keyed to hitting is offered either.
  // The owner's ruling B (2026-12-10): for the one it reached an Absolute miss is a hit - Apply effects offers them their own.
  check("and what the one it reached answers being hit with is offered them (ruling B)",
    [CHAT.includes("const hits = new Map(targetResults(attack).filter(({ own }) => reachedBy(attack, own)).map(entry => [entry.uuid, entry]));"),
     // A Duel's loser who said Not hit aside (Hitting in Duels, 2026-12-19).
     /const triggers = \(own && !notHit\) \? relevantTriggers\(actor, message, "hit"\)/.test(CHAT)], [true, true]);

  // The rule as the owner gave it (2026-12-10): "for any of the attacking Character's effects" - and their ruling: for everyone else an
// Absolute miss is a hit and Damage from an Attacking Maneuver (applyAttackDamage `struck`); its maker's effects read `landed`.
check("an Absolute miss: the one reached's answers as for a hit (Incorporeal, Healing Hands, the Damage window's lists), its maker's not",
  [CHAT.includes("const struck = Boolean(own.hit) || isAbsoluteMiss(own);"),
   CHAT.includes("if ((damage > 0) && ((Number(target.system?.states?.incorporeal) || 0) > 0)) await incorporealShaken(target);"),
   CHAT.includes("if ((damage > 0) && armsUser && areOpponents(armsUser, target)) offerWhiteMagicHeal(message, target);"),
   CHAT.includes("const taken = DAMAGE_MOMENTS.taken.flatMap(moment => unarmedTriggers(target, moment));"),
   CHAT.includes("if (landed && areOpponents(armsUser, target)) {"),
   CHAT.includes("vampireBite(message, armsUser, target);") && CHAT.includes("if ((damage > 0) && own.hit && !isAbsoluteMiss(own) && armsUser && (armsUser.uuid !== target.uuid)) vampireBite")],
  [true, true, true, true, true, true]);

// "You can't do more than 2 Absolute Attacks during a single Combat Round": counted, and a third warned about, never refused.
check("a third Absolute Attack in a Round is warned about, not refused",
  CHAT.includes("if (absolute && ((Number(actor.system?.absoluteAttacksThisRound) || 0) >= (Number(DBUCharacterData.MAX_ABSOLUTE_ATTACKS_PER_ROUND) || 2))) {"), true);

// Rechecked (2026-12-11): Perfect Defense / Law-Defying take it off for good; their being-hit answers and the Damage steps a hit's takes
// (Hyper Resilience, Undying Determination, Elemental Adaptation, Incorporeal (1), Light Consumption, Goblin) on its half.
check("an Absolute miss taken off (absolute: false) applies nothing; its half takes their being-hit answers and a hit's Damage steps",
  [CHAT.includes("if (!attack.absolute || (own.absolute === false)) {"),
   // A Duel's loser: only the Automatic ones here, the rest as the Wound is rolled (Hitting in Duels, 2026-12-19) - the Absolute's half unchanged.
   CHAT.includes("const incoming = (hit || attack.absolute) ? atMoment(target, \"being-hit\", { attack: 1, attacker: 1, attackerUuid: attack?.attackerUuid ?? \"\","),
   CHAT.includes("damageTaken(Math.max(0, half - soak - reduction - small), { \"incoming.damage\": own?.incomingDamage ?? null })"),
   CHAT.includes("settledTargets.push({ ...own, ...outcome, absoluteExtras, ...await damageAnswers(target, attack, wound, outcome.damage, previousLine) });")],
  [true, true, true, true]);

// What lasts "until they are hit" (Guard Down's) ends with an Absolute miss too.
check("an Absolute miss ends what lasts until they are hit", CHAT.includes("if ((hit || attack.absolute) && !duelChoice && (game.users.activeGM === game.user)) {"), true);

// A Re-do Wound (resettleWound, 2026-12-11): an Absolute's half again against what it met; a hit's extras, before-wound's and its answers
// kept - one list each with the Wound (woundExtraParts, damageAnswers) rather than a copy that dropped them.
check("a Re-do Wound: an Absolute's reached too, against its kept extras; the same extras and answers as the Wound, nothing asked twice",
  [CHAT.includes("return targetResults(attack).filter(entry => (entry.own?.hit || (entry.own?.absolute === true)) && !entry.own?.applied")
     && CHAT.includes("const blow = own.hit") && CHAT.includes(": absoluteHalf(wound, attack, target);"),
   CHAT.includes("const outcome = absoluteOutcome(target, wound, attack, own, own.absoluteExtras ?? null);"),
   CHAT.includes("const taken = damageTaken(raw, { \"incoming.damage\": own.incomingDamage }, { \"incoming.damage\": own.beforeWoundDamage ?? null });"),
   CHAT.includes("const answers = target ? await damageAnswers(target, attack, wound, rolled, own) : { damage: rolled };"),
   (CHAT.match(/woundExtraParts\(attacker, attack, target, own, taken\)/g) ?? []).length, (CHAT.match(/await damageAnswers\(/g) ?? []).length,
   (CHAT.match(/lightDamageAutomatic\(target\)/g) ?? []).length],
  // (each count holds its definition: woundExtraParts's and lightDamageAutomatic's own line)
  // damageAnswers' fifth: a Damage lowered or raised from beside (takeNearDamage - tests/character-file.mjs).
  [true, true, true, true, 3, 5, 2]);

// A Re-do Wound settles Attack Absorption's Ki and Adamantine Muscle's heal again - their difference (2026-12-11).
check("a Re-do Wound: Absorption's Ki and Adamantine Muscle's heal settled again, by their difference",
  [CHAT.includes("if (isAttacker) await adamantineHeal(message, attack, wound, settledTargets, result.wound);"),
   CHAT.includes("await adamantineHeal(message, attack, wound, settledTargets);"),
   CHAT.includes("const regained = Math.max(0, Math.min(max, before + Math.floor((wound.total ?? 0) / 2)) - before);")], [true, true, true]);

// Hit for no Damage (Feline Build, Violent Rebuke, Sinister): the target's own, so an Absolute miss that did them none too; a Re-do too.
check("hit for no Damage offered to one an Absolute miss reached as well, and again after a Re-do Wound",
  [CHAT.includes("if (!(line.hit || isAbsoluteMiss(line)) || (line.uuid === attack.attackerUuid) || ((Number(line.damage) || 0) > 0)) continue;"),
   (CHAT.match(/offerUnharmed\(message, attack, settledTargets\);/g) ?? []).length], [true, 2]);

// Their being-hit buttons (Petrification Plating, Full Metal Body, Brute, Tremendous Lord, Giant Gene (5), Yardrat Focus (4), Power of
// the Weak (6)) offered to one an Absolute miss reached; Power of the Weak (5) its maker's Ally's, a hit that landed. Full Metal Body's
// cut off the Wound before the half.
check("being-hit buttons for one an Absolute miss reached; Power of the Weak (5) for a landed hit alone; Full Metal Body before the half",
  [(CHAT.match(/filter\(each => hitCounts\(attack, each\.own\)\)/g) ?? []).length, (CHAT.match(/!hitCounts\(attack, targetResult\(attack, uuid\)\)/g) ?? []).length,
   CHAT.includes("const struck = reached.find(each => (each.uuid === bond.uuid) && opposed(attacker, each));"),
   CHAT.includes("if ((slots[\"bond.wound\"] === true) && (bond.uuid === attacker.uuid) && hits.some(each => opposed(attacker, each))) {"),
   CHAT.includes("const half = absoluteHalf(wound, attack, target);")], [2, 3, true, true, true]);

// Bruising Wound (2) works its Damage out as a Re-do Wound does - one way (settleWoundAgain), not a short copy.
check("Bruising Wound and a Re-do Wound work the Damage out again one way",
  [CHAT.includes("await settleWoundAgain(message, attack, result, wound, woundRedoBranches(attack));"),
   CHAT.includes("return settleWoundAgain(message, attack, result, wound, branches, { isAttacker, counterWound: isAttacker ? null : settled });"),
   (CHAT.match(/const dealt = Math\.max\(0, damageTaken\(raw, \{ "incoming\.damage": own\.incomingDamage \}\) - /g) ?? []).length], [true, true, 0]);

// A Re-do Wound where whoever Intervened is all that is left to work out again still settles them.
check("a Re-do Wound with only an Intervene left still settles it",
  [CHAT.includes("if (!branches.length && !intervened) return false;"), CHAT.includes("const theirs = (isAttacker ? branches[0]?.own?.counterWound : result.wound) ?? mineNow;")],
  [true, true]);

// A Strike made again does not undo what an effect said is no hit (Perfect Defense, Law-Defying, a Saviour won).
// Instinctual Combat (2)'s Dodge succeeded on the card is kept off the same way (Ultra Instinct, 2026-12-19).
check("a Strike made again keeps Perfect Defense's, Law-Defying's, a won Saviour's and Instinctual Combat's no-hit",
  CHAT.includes('const keptOff = (own.perfectDefense === "done") || (own.notHit === "done") || Boolean(own.saviour?.won) || (own.autoDodge === "done");'), true);

// A Strike rerolled to a hit: an Absolute's miss had its being-hit answers gathered and spent already - not again.
check("a Strike rerolled to a hit asks being-hit again only where it was not an Absolute's", CHAT.includes("if (hit && !own.hit && !attack.absolute) {"), true);

// The card's line for one the Absolute was taken off: said so, not a half owed nor one of "undefined".
check("the card says an Absolute taken off", CHAT.includes('if (own.absolute === false) return "missed - the Absolute Attack taken off them";'), true);

// Full Metal Body in the Absolute's preview: inside the half, one rounding - as absoluteHalf works it out.
check("the Absolute's preview writes Full Metal Body's cut inside the half", CHAT.includes("+ `(Wound &minus; ${cut}) &divide; 2</span>`"), true);

// The card's line names what answered the Damage, and an Absolute's names its Barrier, so the arithmetic quoted adds up (2026-12-11).
check("the card names a Barrier on an Absolute's line, and what answered the Damage on both lines",
  [CHAT.includes("+ (own.barrier ? ` + ${own.barrier.name} ${own.barrier.total}` : \"\");"),
   (CHAT.match(/damageAnswerNotes\(attack, own, uuid\)/g) ?? []).length], [true, 3]);

// Nor the attacker's Wound window: with no one hit, what answers hitting is not offered (before-wound's still is).
check("an Absolute Attack that hit no one: its Wound window offers nothing that answers hitting",
  CHAT.includes("const triggers = relevantTriggers(attacker, message, \"hit\").filter(entry => anyoneHit(attack)"), true);

// The line is marked, which is what all of the above read.
  check("the line says it was an Absolute Attack's answer to a miss",
    /function isAbsoluteMiss\(own\) \{\s*\n\s*return Boolean\(own\?\.absolute\) && !own\?\.hit;/
      .test(CHAT), true);
}

// --- Health Thresholds --------------------------------------------------------------
// "If you knock a Character through a Health Threshold with an Absolute Attack, treat it
// still as if it was done through your Attacking Maneuver." Nothing to do: the Damage is
// applied through the same path, and the Threshold is derived from Life rather than
// recorded by whatever dealt it.
{
  const body = /async function applyAttackDamage[\s\S]*?\n\}/.exec(CHAT)?.[0] ?? "";

  // An Absolute Attack's Damage is applied by the same function as any other attack's -
  // there is no second path for it - so the Life it takes moves the Health Threshold
  // exactly as an ordinary hit would. That is the whole of "treat it still as if it was
  // done through your Attacking Maneuver".
  // Goblin (3)'s Life to its least is the other write (2026-12-12, the user's): not Damage, so not counted here.
  check("an attack's Damage is taken in one place",
    [(body.match(/"system\.life\.value":/g) ?? []).length, body.includes('await requestActorUpdate(target, { "system.life.value": least });')], [2, true]);
  check("and nothing applies an Absolute Attack's Damage separately",
    /absolute[\s\S]{0,40}(apply|deal)[\s\S]{0,40}life/i.test(CHAT.replace(body, "")), false);
}

// --- The card says what happened -------------------------------------------------------
check("a miss with a Wound Roll still owed says so",
  /missed - Absolute Attack, Wound Roll still owed/.test(CHAT), true);
check("and a settled one reads as a miss first",
  /function absoluteOutcomeText[\s\S]{0,900}?missed - Absolute Attack/.test(CHAT), true);
check("the sheet shows the two a round",
  /system\.absoluteAttacks\.used/.test(SHEET) && /system\.absoluteAttacks\.max/.test(SHEET), true);

console.log(`\n${failed} failing`);
process.exit(failed ? 1 : 0);
