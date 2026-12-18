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
  CHAT.includes("  if ((target?.system?.effects?.slots?.[\"unflinching.weapon\"] !== true) || !attacker || (attacker.uuid === target.uuid)) return;\n  if (attackArea(attack)) return;"),
  read("traits", "talents", "unflinching-resilience.dbu").includes("This effect does not trigger if the Attacking Maneuver possessed an AoE.")],
  [true, true]);

// 3D Scan Mode (3): "If it is destroyed, it is repaired upon leaving a Combat Encounter" - a Talent's `grantsGearRepaired`, read as a
// Combat Encounter is deleted.
check("3D Scan Mode (3): its Scouter repaired upon leaving a Combat Encounter", [
  /grantsGearRepaired: yes/.test(read("traits", "talents", "3d-scan-mode.dbu")),
  read("module", "talents.mjs").includes('"system.crafted.destroyed": false,\n    "system.crafted.breakLost": 0 })));'),
  read("module", "combat.mjs").includes("const repaired = await repairGrantedGear(actor);")], [true, true, true]);

console.log(failed ? `\n${failed} failing` : "\nall good");
process.exit(failed ? 1 : 0);
