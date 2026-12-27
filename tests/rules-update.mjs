// The dbu-rpg.com rules update (docs/WORKLOG.md's checklist, 2026-12-17): what each item changed, pinned where no harness of its own
// area covers it - so the next change can't silently undo it. Read-only: the files and lines.
import fs from "node:fs";
import path from "node:path";

const ROOT = process.argv[2];
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const CHAT = read("module", "chat.mjs");

let failed = 0;
function check(what, got, wanted) {
  const same = JSON.stringify(got) === JSON.stringify(wanted);
  if (!same) failed++;
  console.log(`${same ? "ok   " : "FAIL "} ${what}${same ? "" : `\n        expected ${JSON.stringify(wanted)}\n        got      ${JSON.stringify(got)}`}`);
}

// Unflinching Resilience (2): "This effect does not trigger if the Attacking Maneuver possessed an AoE."
check("Unflinching Resilience (2): not from an attack with an AoE", [
  // By its Triggered block's Moment: read off the standing Slots, where nothing Triggered ever is, it never did anything (2026-12-25).
  CHAT.includes("  const answers = target ? triggersFor(target, [\"unflinching-weapon\"]) : [];\n  if (!answers.length || !attacker || (attacker.uuid === target.uuid)) return;\n  if (attackArea(attack)) return;"),
  read("traits", "talents", "unflinching-resilience.dbu").includes("This effect does not trigger if the Attacking Maneuver possessed an AoE.")],
  [true, true]);

// 3D Scan Mode (3): "If it is destroyed, it is repaired upon leaving a Combat Encounter" - a Talent's `grantsGearRepaired`, read as a
// Combat Encounter is deleted.
check("3D Scan Mode (3): its Scouter repaired upon leaving a Combat Encounter", [
  /grantsGearRepaired: yes/.test(read("traits", "talents", "3d-scan-mode.dbu")),
  read("module", "talents.mjs").includes('"system.crafted.destroyed": false,\n    "system.crafted.breakLost": 0 })));'),
  read("module", "combat.mjs").includes("const repaired = await repairGrantedGear(actor);")], [true, true, true]);

// Insightful Warrior and Combat Wisdom: Insightful Might, a Resource - gained at the start of a Round (doubled by Combat Wisdom), lost at
// its end, a stack spent on an attack (a mark) or a Might Clash (the `might` role of clash.spend, 2(T) a stack); Combat Wisdom's Defend.
{
  const warrior = read("traits", "talents", "insightful-warrior.dbu");
  const wisdom = read("traits", "talents", "combat-wisdom.dbu");
  check("Insightful Might: gained, doubled, lost, spent on an attack or a Might Clash; Combat Wisdom's Defend a stack", [
    warrior.includes("resource: insightfulmight"), warrior.includes("[triggered/start-of-round, effect 1]"),
    warrior.includes('if (hasTalent("combat-wisdom")) {\n    insightfulmight.stacks += 2;'),
    warrior.includes("[automatic/end-of-round, effect 2]"), warrior.includes("gain(insightful-might-mark);"),
    warrior.includes("clash.spend.insightfulmight.might += 1;\nclash.spendTiers.insightfulmight += 2;"),
    wisdom.includes("[triggered/defending, effect 3]\nrequires insightfulmight.stacks >= 1;"),
    CHAT.includes('.filter(([[, resource, role]]) => (role === "might") || (marks?.[resource]?.[role] !== round))'),
    CHAT.includes('for (const mark of ["combat-wisdom-mark", "insightful-might-mark"]) {')],
    [true, true, true, true, true, true, true, true, true]);
}

// Balanced in Yin and Yang (1): the Strike Rolls, in place of the Insight Modifier.
check("Balanced in Yin and Yang (1): Strike Rolls 1(T)", [read("traits", "talents", "balanced-in-yin-and-yang.dbu").includes("    strike += 1(T);"),
  read("traits", "talents", "balanced-in-yin-and-yang.dbu").includes("insight.mod")], [true, false]);

// Mutualism: a Miscellaneous Talent, after Lucky as the page lists it - no longer a Neo-Tuffle Racial Talent.
check("Mutualism: Miscellaneous, its Prerequisite the Possess Maneuver", [
  read("traits", "talents", "mutualism.dbu").includes("talentCategory: miscellaneous\nprerequisites: Access to the Possess Special Maneuver"),
  read("module", "talent-categories.mjs").includes('"Lucky", "Mutualism", "Naturist",'),
  read("module", "talent-categories.mjs").includes('talents: ["Tuffle Fusion", "Tuffle Parasite", "Scholar\'s Intellect"] },')], [true, true, true]);

// Possess: someone already possessed - a Clash (Cognitive/Corporeal) against their Possessing Character before the second Clash.
check("Possess: the Possessing Character met first; lost, the next Clash failed; won, the Overtaken Awakening off, then the second Clash", [
  CHAT.includes("if (clash.possessRival && clash.result && !clash.possessRival.applied) await settlePossessRival(message, clash);"),
  CHAT.includes("return postSaveClash(actor, holder, { maneuverName: clash.maneuverName, saves: [\"cognitive\", \"corporeal\"],"),
  CHAT.includes("    return possessLost(actor, target, clash.maneuverName, message);\n  }\n  const overtaken ="),
  CHAT.includes("  if (overtaken) await requestDeleteItem(target, overtaken.id);"),
  read("traits", "maneuvers", "possess.dbu").includes("make a Clash (Cognitive/Corporeal) against the Possessing Character.")],
  [true, true, true, true, true]);

// Pinned: the one who inflicted it initiates the Might Clash; the Pinned, defending, breaks free on a win.
{
  const runtime = read("module", "effects", "moments-runtime.mjs");
  check("Pinned: the inflicter initiates the Might Clash, the Pinned's win frees them (Binding, God Bind)", [
    runtime.includes("return postMightClash(against, actor, {"), runtime.includes("return postMightClash(actor, against, {"),
    CHAT.includes("  if (whoWonClash(clash.result) !== \"defender\") return;\n  const binder = fromUuidSync(clash.challengerUuid);"),
    CHAT.includes("    if (whoWonClash(clash.result) === \"defender\") {\n      await godBindRelease(fromUuidSync(clash.challengerUuid), { said: false, won: true });"),
    read("traits", "conditions", "pinned.dbu").includes("to force the character\n  who inflicted this Combat Condition to initiate a Might Clash against them.")],
    [true, false, true, true, true]);
}

// Wrathful, Mastered: Mind over Monkey (5) - the Feral State until the turn's end, as it is entered and at a turn's start.
check("Mind over Monkey (5): Feral until the end of the turn, Triggered on Transform and at the start of the turn", [
  read("traits", "transformations", "enhancements", "wrathful", "traits", "mind-over-monkey.dbu").split("enterState(feral, 1, turn);").length - 1,
  read("traits", "transformations", "enhancements", "wrathful", "wrathful.dbu").includes("(5)-[Triggered/Transform, Triggered/Start of Turn]")], [2, true]);
// Golden Oozaru: its Prerequisite's words.
check("Golden Oozaru: SSJ1 cannot be replaced, except by Variants", read("traits", "transformations", "evolved", "golden-oozaru", "golden-oozaru.dbu")
  .includes("prerequisites: Access to Super Saiyan 1 (cannot be replaced, except by Variants)"), true);

// Spiritual Elite (3): up to 2(Z) Allies give the Empower's target their Surgency in Ki, once a Round.
check("Spiritual Elite (3): empower.allies = 2(Z); the Empower adds what they lend", [
  read("traits", "transformations", "awakenings", "spirit-control", "traits", "spiritual-elite.dbu").includes("empower.allies = $Z * 2;"),
  read("module", "effects", "slots.mjs").includes('{ key: "empower.allies", phase: PHASES.CORE, kind: N, ops: NUMERIC,'),
  CHAT.includes("export async function empowerAlliesLend(actor, target) {"),
  read("module", "use-maneuver.mjs").includes("ally.system.ki.value + sent + lent.total)")], [true, true, true, true]);

// Fake Out: 1 Energy Charge at most, no Ki Wager.
{
  const use = read("module", "use-maneuver.mjs");
  check("Fake Out: no Ki Wager, 1 Energy Charge at most", [
    use.includes("if ((declared?.advantages ?? []).includes(\"fake-out\") && ((Number(declared?.kiWager) || 0) > 0)) {"),
    use.includes("if (fakeOut && (charging.charges >= 1)) {"),
    read("traits", "signature", "advantages", "fake-out.dbu").includes("apply more than 1 Energy Charge to this Attacking Maneuver, Ki Wager on")],
    [true, true, true]);
}

// The characters' Talents and Racial Traits brought up to their files - their text and script copied as gained stayed old (the user's,
// 2026-12-19): once a system version by the active GM, and from the Traits tab's Refresh talents.
{
  const talents = read("module", "talents.mjs");
  const main = read("module", "dbu-ttrpg.mjs");
  check("Talents refreshed from their files; once a version for every character", [
    talents.includes("export async function refreshedTalent(actor, item) {"),
    talents.includes("const made = await answeredTalent(fresh, trait, actor, unanswered ? null : { choices, options, optionChoices });"),
    talents.includes("const rewritten = await refreshTalentScripts(actor);"),
    main.includes('game.settings.register("dbu-ttrpg", "contentRefreshedFor", { scope: "world", config: false, type: String, default: "" });'),
    main.includes("const changed = (await refreshTraitScripts(actor)) + (await refreshTalentScripts(actor)) + (await mendGearEffects(actor, getTrait));")], [true, true, true, true, true]);
}

// S-Cells' own text lists its Options: Super Speed's and Super Sturdy's lines there as their files' (the user's, 2026-12-19 - the list
// kept the old ones after item 9).
{
  const cells = read("traits", "transformations", "forms", "alternate", "super-saiyan-1", "traits", "s-cells.dbu");
  check("S-Cells' Option list: Super Speed and Super Sturdy as the site has them now", [
    cells.includes("increase your Defense Value and Speeds by 1(T). While you are below the Injured Health Threshold, increase your Dodge Rolls by 1(T)."),
    cells.includes("Each stack of Battle Born applied to your Wound Rolls also increases your Soak Value by 1(T) (max. 3(T))."),
    cells.includes("increase your Soak Value by 2(T).")], [true, true, false]);
}

console.log(failed ? `\n${failed} failing` : "\nall good");
process.exit(failed ? 1 : 0);
