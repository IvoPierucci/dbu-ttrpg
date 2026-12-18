/**
 * Features on the map (module/feature-tokens.mjs): one Actor, every Feature an unlinked token of it - what a Feature works out of what it
 * keeps, what a collision and an attack do to it, and the pieces that make and take them off. Run without a canvas: what needs one is read.
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const appUrl = p => pathToFileURL(path.join(APP, p)).href;
const modUrl = p => pathToFileURL(path.join(ROOT, "module", p)).href;
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");

globalThis.foundry = {};
globalThis.CONST = await import(appUrl("common/constants.mjs"));
await import(appUrl("common/primitives/_module.mjs"));
globalThis.foundry.utils = { ...await import(appUrl("common/utils/_module.mjs")) };

const F = await import(modUrl("feature-tokens.mjs"));
const { featureQuality } = await import(modUrl("features.mjs"));

let failures = 0;
function check(what, got, wanted) {
  const same = JSON.stringify(got) === JSON.stringify(wanted);
  if (!same) failures++;
  console.log(`${same ? "ok   " : "FAIL "} ${what}${same ? "" : `\n        expected ${JSON.stringify(wanted)}\n        got      ${JSON.stringify(got)}`}`);
}

// --- What a Feature is ----------------------------------------------------------------------------------------------------------------
const life = system => F.featureReading(system).lifeMax;
check("its Life Points are its Hardness Rank", [0, 1, 2, 3, 4, 5].map(rank => life({ rank })), [0, 1, 2, 3, 4, 5]);
check("Resilient doubles them, Glass is a Rank more (held at 5), reinforcement on top", [life({ rank: 2, qualities: ["resilient"] }),
  life({ rank: 2, qualities: ["glass"] }), life({ rank: 2, qualities: ["glass", "resilient"] }), life({ rank: 5, qualities: ["glass"] }),
  life({ rank: 2, extraLife: 3 })], [4, 3, 6, 5, 5]);
check("Glass raises its Hardness Rank", [F.featureReading({ rank: 2, qualities: ["glass"] }).rank, F.featureReading({ rank: 3 }).rank], [3, 3]);
check("Rank 0 warned, not refused", [Boolean(F.featureReading({ rank: 0 }).warning), F.featureReading({ rank: 1 }).warning], [true, ""]);
check("a new Feature starts whole", [F.featureSystem({ rank: 2, qualities: ["resilient"] }).life.value, F.featureSystem({ rank: 9 }).rank], [4, 5]);

// --- Qualities given by an effect -------------------------------------------------------------------------------------------------------
check("Glass or Metallic by an effect takes the others' place; what comes with it stays", [
  F.withQualities(["sharp", "burning"], ["glass", "reflective"]), F.withQualities(["sharp"], ["metallic"]),
  F.withQualities(["sharp"], ["glass"], { byEffect: false }), F.withQualities(["sharp"], ["burning", "nonsense"])],
  [["glass", "reflective"], ["metallic"], ["sharp", "glass"], ["sharp", "burning"]]);
check("every Quality it names is one the rules have", ["resilient", "glass", "reflective", "sharp", "metallic"].every(key => featureQuality(key)), true);

// --- Collisions -------------------------------------------------------------------------------------------------------------------------
check("what a Feature takes from a collision: 1/2 the Tier of Power of whoever caused it, rounded up",
  [1, 2, 3, 4, 7].map(F.collisionDamageToFeature), [1, 1, 2, 2, 4]);
check("Feature on Feature: the lower Rank is destroyed, neither on the same", [F.featureOnFeature({ rank: 1 }, { rank: 3 }),
  F.featureOnFeature({ rank: 4 }, { rank: 2 }), F.featureOnFeature({ rank: 2 }, { rank: 2 }), F.featureOnFeature({ rank: 2, qualities: ["glass"] }, { rank: 3 })],
  ["a", "b", "", ""]);

// --- Its token --------------------------------------------------------------------------------------------------------------------------
const base = { id: "base0000000000", ownership: { default: 2 } };
const token = F.featureTokenData(base, { x: 100, y: 200, width: 2, height: 3, system: { rank: 2, source: "World Forging" }, owners: ["user1"] });
check("its token: unlinked, of the one Actor, its Squares, its own Feature in its delta", [token.actorLink, token.actorId, token.width, token.height,
  token.delta.system.rank, token.delta.system.life.value, token.flags["dbu-ttrpg"].feature, token.bar1.attribute, token.lockRotation],
  [false, "base0000000000", 2, 3, 2, 2, true, "life", true]);
check("whoever plays its maker owns it", [token.delta.ownership.user1, token.delta.ownership.default,
  F.featureTokenData(base, { system: {} }).delta.ownership], [3, 2, undefined]);
check("named for its material, and what made it", [token.name, F.featureTokenData(base, { system: { rank: 3, material: "steel wall" } }).name],
  ["Stone (World Forging)", "Steel wall"]);
check("a Feature's token is known by its flag and by its Actor", [F.isFeatureToken({ flags: { "dbu-ttrpg": { feature: true } } }),
  F.isFeatureToken({ actor: { type: "feature" } }), F.isFeatureToken({ actor: { type: "character" } })], [true, true, false]);

// --- Who may do what --------------------------------------------------------------------------------------------------------------------
globalThis.game = { user: { isGM: false }, scenes: new Map([["s", { tokens: new Map([["t", { actor: { isOwner: true } }]]) }]]) };
check("a player changes or moves their own Feature, never makes or takes one off", [F.mayApplyFeature({ op: "update", sceneId: "s", id: "t" }),
  F.mayApplyFeature({ op: "move", sceneId: "s", id: "t" }), F.mayApplyFeature({ op: "create", sceneId: "s" }), F.mayApplyFeature({ op: "delete", sceneId: "s", id: "t" })],
  [true, true, false, false]);
game.user.isGM = true;
check("the GM does all of it", F.mayApplyFeature({ op: "delete", sceneId: "s", id: "t" }), true);
check("said in a line", [F.featureOutcome({ name: "Wall", left: 1, destroyed: false }),
  F.featureOutcome({ name: "Wall", destroyed: true, splinter: [{ name: "Goku", damage: 4 }] })],
  ["Wall: 1 Life Point left.", "Wall is destroyed. Splintering - Collision Damage to Goku (4)."]);
check("Splintering taken, said as it was", F.featureOutcome({ name: "Wall", destroyed: true, splinter: [{ name: "Goku", damage: 4,
  said: "Goku loses 4 Life Points" }] }), "Wall is destroyed. Splintering: Goku loses 4 Life Points.");
check("Splintering is Collision Damage, taken as any Collision's", read("module", "feature-tokens.mjs")
  .includes("each.said = await collisionTaken(actor, each.damage, `Collision Damage, ${document.name}'s Splintering`);"), true);

// --- Terrain, not a Character: nobody's Opponent, nobody's Ally --------------------------------------------------------------------------
const { areAllies, areOpponents } = await import(modUrl("allies.mjs"));
const wallActor = { documentName: "Actor", type: "feature", id: "featureBase", system: {} };
const villain = { documentName: "Actor", type: "adversary", id: "villain", system: { allies: [] } };
const hero = { documentName: "Actor", type: "character", id: "hero", system: { allies: [] } };
check("a wall is no Opponent of the Villain beside it - no Sphere at every Opponent takes it in", [areOpponents(wallActor, villain),
  areOpponents(villain, { actor: wallActor }), areAllies(wallActor, hero), areOpponents(hero, villain)], [false, false, false, true]);

// --- Cover, and an AoE that catches what it is ----------------------------------------------------------------------------------------
const behind = { uuid: "Actor.a", system: { battlefield: { cover: { active: true, rank: 4, featureUuid: "Scene.s.Token.wall" } } } };
const caughtWall = { featuresCaught: [{ uuid: "Scene.s.Token.wall", name: "Steel wall", rank: 4, resilient: false }] };
check("an AoE that caught the Feature they are behind takes their Cover", F.coverCaughtBy(caughtWall, behind), "Steel wall");
check("not a Resilient one", F.coverCaughtBy({ featuresCaught: [{ ...caughtWall.featuresCaught[0], resilient: true }] }, behind), "");
check("nor another Feature, nor Cover whose Rank was changed by hand since", [F.coverCaughtBy({ featuresCaught: [{ uuid: "Scene.s.Token.rock",
  name: "Rock", rank: 4 }] }, behind), F.coverCaughtBy(caughtWall, { system: { battlefield: { cover: { ...behind.system.battlefield.cover, rank: 2 } } } }),
  F.coverCaughtBy(caughtWall, { system: { battlefield: { cover: { ...behind.system.battlefield.cover, active: false } } } })], ["", "", ""]);

// --- Scattered at random (the user's, 2026-12-17) ----------------------------------------------------------------------------------------
const first = () => 0;
check("scattered: the first free place a size fits, past what is taken", F.scatterSquares({ row: 0, column: 0, rows: 3, columns: 3 },
  [{ width: 2, height: 2 }], [[0, 0]], first), [{ index: 0, row: 0, column: 1, width: 2, height: 2 }]);
check("scattered: no more than the scene holds, none on another", F.scatterSquares({ row: 0, column: 0, rows: 2, columns: 2 },
  Array.from({ length: 5 }, () => ({ width: 1, height: 1 })), [], first).map(spot => [spot.row, spot.column]), [[0, 0], [0, 1], [1, 0], [1, 1]]);
check("scattered: one too large is skipped, the rest keep which they are", F.scatterSquares({ row: 0, column: 0, rows: 2, columns: 2 },
  [{ width: 3, height: 1 }, { width: 1, height: 1 }], [], first).map(spot => spot.index), [1]);
{
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sizes = Array.from({ length: 30 }, (each, i) => ({ width: 1 + (i % 3), height: 1 + (i % 2) }));
  const spots = F.scatterSquares({ row: 2, column: 3, rows: 12, columns: 14 }, sizes, [[5, 5], [6, 6]], random);
  const covered = spots.flatMap(spot => Array.from({ length: spot.height }, (a, i) => Array.from({ length: spot.width }, (b, j) =>
    String([spot.row + i, spot.column + j]))).flat());
  check("scattered at random: inside the scene, never overlapping, never on a token", [spots.length, new Set(covered).size === covered.length,
    covered.every(key => { const [r, c] = key.split(",").map(Number); return r >= 2 && r < 14 && c >= 3 && c < 17; }),
    covered.includes("5,5") || covered.includes("6,6")], [30, true, true, false]);
}
check("a random Hardness Rank is wood to reinforced metals", [...F.RANDOM_RANKS], [1, 2, 3, 4]);

// --- Wired in ---------------------------------------------------------------------------------------------------------------------------
const MAIN = read("module", "dbu-ttrpg.mjs");
const CHAT = read("module", "chat.mjs");
const USE = read("module", "use-maneuver.mjs");
check("an Actor type of its own, with its sheet and hooks", [Object.keys(JSON.parse(read("system.json")).documentTypes.Actor).includes("feature"),
  JSON.parse(read("lang", "en.json"))["TYPES.Actor.feature"], MAIN.includes("CONFIG.Actor.dataModels.feature = DBUFeatureData;"),
  MAIN.includes('types: ["feature"],'), MAIN.includes("registerFeatureHooks();")], [true, "Feature", true, true, true]);
check("never in Initiative", read("module", "feature-tokens.mjs").includes('Hooks.on("preCreateCombatant"'), true);
check("only Features targeted: the Maneuver at a Feature", [USE.includes("maneuver?.attacking && onlyFeaturesTargeted()) options = { ...options, atFeature: true };"),
  USE.includes("if (!atFeature && !targetUuid && onlyFeaturesTargeted()) atFeature = true;")], [true, true]);
check("the attack's card carries which Features, the end of an Encounter which Combat", [CHAT.includes("featureHit: { features, damage, applied: false"),
  CHAT.includes("...(combatId ? { combatId } : {}),"), read("module", "combat.mjs").includes("await announceEncounterEnd(rounds, combat.id);")], [true, true, true]);
check("a player's change goes through the GM", CHAT.includes('case "feature": return applyFeature(request.request ?? {});'), true);
check("the collision window offers the Features beside, and they take theirs back", [CHAT.includes("const nearby = featuresBeside(target);"),
  CHAT.includes("damageFeature(hitFeature, fragile ? Infinity : chosen.featureDamage)")], [true, true]);
check("the collision window shows a picked Feature's own Qualities ticked", [CHAT.includes('<option value="feature:${at}" data-qualities="${'),
  CHAT.includes("String(select?.selectedOptions?.[0]?.dataset.qualities ?? \"\").split(\" \").filter(Boolean);")], [true, true]);
check("what makes Features puts them on the map", [CHAT.includes('source: "Glass Decorations"'), CHAT.includes('name: "Glass Soldier", source: "Warriors of Glass"'),
  CHAT.includes("const put = await placeFeature(actor, { ...plan, count: forge.count"), CHAT.includes("placeCarried(actor, carriedFeature(actor))"),
  CHAT.includes('qualitiesInSquares(token.parent, sphereSquares(square, magnitude), ["glass", "reflective"])')], [true, true, true, true, true]);
check("whether Cover counts: one reason read by the Dodge and the Damage alike, chosen on the card", [
  CHAT.includes("coverIgnoredBy(attack, target) ? { skip: [\"battlefield:cover\"] } : {})"),
  CHAT.includes("const coverIgnored = actor.system.battlefield?.cover?.active ? coverIgnoredBy(attack, actor) : \"\";"),
  CHAT.includes("if (!result && !committed && (thrower?.isOwner || game.user.isGM)) coverButtons(message, attack, container);"),
  CHAT.includes("return requestEdit(message, { type: \"attack\", attack: { ...now, coverIgnored: [...list] } });")], [true, true, true, true]);
check("an AoE's Add targets offers the Features, hit from the card", [CHAT.includes("if (chosen.features.length) await catchFeatures(message, attack, attacker, chosen.features);"),
  CHAT.includes('await message.setFlag(SCOPE, "featureHit", { features, damage, applied: false'),
  read("module", "sheets", "actor-character-sheet.mjs").includes('"system.battlefield.cover.featureUuid": feature.uuid')], [true, true, true]);
const SHEET = read("module", "sheets", "actor-feature-sheet.mjs");
const CSS = read("styles", "dbu-ttrpg.css");
check("a Feature's Squares on its sheet write its token, or the prototype's (the user's, 2026-12-17)", [
  SHEET.includes("const token = this.actor.isToken ? this.actor.token : this.actor.prototypeToken;"),
  SHEET.includes("if (this.actor.isToken) return this.actor.token.update(change);"), SHEET.includes("return this.actor.update({ prototypeToken: change });"),
  read("templates", "parts", "feature-sheet.hbs").includes('data-size="width" value="{{size.width}}"')], [true, true, true, true]);
check("a Feature's sheet scrolls, and its Qualities read in the page's font", [
  /\.dbu-feature-sheet \{[^}]*min-height: 0; overflow-y: auto;/.test(CSS), /\.dbu-feature-quality \{[^}]*font: inherit; text-transform: none;/.test(CSS),
  CSS.includes(".dbu-ttrpg.feature { --dbu-text: var(--color-light-3, #e7d1b1);")], [true, true, true]);
check("a Feature's token is nobody in a zone", read("module", "zones.mjs").includes('(token.actor.type !== "feature") && tokenSquares(token)'), true);

if (failures) {
  console.log(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll Feature checks passed.");
