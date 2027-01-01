/**
 * The Energy Charge's list of Attacking Maneuvers (the user's: every one carried was offered - Bite Attack, God Strike and the rest
 * they have no access to): the Basic Attack and their Signature Techniques alone ("through either the Basic Attack Maneuver or Signature
 * Technique Maneuver" - the owner's, 2027-01-01), those the character can use, and not the Signature Technique Maneuver.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.argv[2];
const UM = fs.readFileSync(path.join(ROOT, "module", "use-maneuver.mjs"), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

const at = UM.indexOf("  // Only an Attacking Maneuver can be fed");
const block = UM.slice(UM.indexOf("  const techniques = new Set(signatureTechniquesOf(actor)", at), UM.indexOf(".map(item => ({ id: item.id, name: item.name }));", at))
  + ".map(item => item.name);";
const optionsFor = new Function("actor", "definitionOf", "traitActive", "whyNotSpecial", "signatureTechniquesOf", `${block}\nreturn options;`);

const item = (name, system = {}) => ({ id: name, name, type: "maneuver", system: { attacking: true, ...system } });
const items = [
  item("Strike", { maneuverId: "basic-attack" }), item("Throw"), item("Reflect"),
  item("Bite Attack", { fromTrait: "bestial-bite" }),            // a Trait's effect - not on them
  item("Tail Attack", { fromTrait: "saiyan-tail" }),             // a Trait's effect - on them
  item("God Strike", { godManeuver: true }), item("Divine Attack", { godManeuver: true }),
  item("Mimicry of the Whipping Tail", { special: true }),       // a Special Maneuver nothing has opened
  item("Signature Technique", { signatureTechnique: true }),
  item("Kamehameha", { tags: ["signature"] }),
  item("Lent Technique", { tags: ["signature"], fromTrait: "gone" }), // a Trait's - not on them
  item("Buddy's Technique", { tags: ["signature"] }),            // a Warrior Buddy's: thrown through the Buddy alone
  item("Power Up", { attacking: false })
];
const techniquesOf = actor => actor.items.filter(it => (it.system.tags ?? []).includes("signature") && (it.name !== "Buddy's Technique"))
  .map(it => ({ itemId: it.id }));
const definitionOf = it => ({ ...it.system, name: it.name, id: it.id });
const on = new Set(["saiyan-tail"]);
const traitActive = (actor, id) => on.has(id);
const whyNotSpecial = (actor, d) => (d.godManeuver || d.special) ? "no access" : null;
check("offered: the Basic Attack, whatever its Item is called, and the Signature Techniques they can use; no Tail Attack, Throw nor Reflect; not the door",
  optionsFor({ items }, definitionOf, traitActive, whyNotSpecial, techniquesOf), ["Strike", "Kamehameha"]);
check("nor a God Maneuver, God Ki opening them",
  optionsFor({ items }, definitionOf, traitActive, () => null, techniquesOf), ["Strike", "Kamehameha"]);
check("the Techniques as the Signature Technique Maneuver lists them, by their Item",
  UM.includes("const techniques = new Set(signatureTechniquesOf(actor).map(technique => technique.itemId));"), true);
check("the Maneuvers tab's own rule, the same helpers",
  [UM.includes('const { traitActive } = await import("./conditions.mjs");'),
   UM.includes("return !(definition.fromTrait && !traitActive(actor, definition.fromTrait)) && !whyNotSpecial(actor, definition);")], [true, true]);

// DialogV2.wait answers Cancel with the button's own name: it was read as the Item chosen (an error), or as the Profile - charged with, and paid.
{
  const MAN = fs.readFileSync(path.join(ROOT, "module", "maneuvers.mjs"), "utf8").replace(/\r\n/g, "\n");
  const from = MAN.indexOf("export async function pickProfileOnly(");
  check("Cancel, in either of its windows: nothing declared",
    [UM.includes("  if (!actor.items.get(chosen)) return false;\n\n  // The Profile is part of"),
     MAN.slice(from, MAN.indexOf("\n}\n", from)).includes("return PROFILES[chosen] ? chosen : null;")], [true, true]);
}

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
