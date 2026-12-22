/**
 * Planets and Dimensions (module/planets.mjs; the owner's, 2026-12-22): one world setting, the GM's; what a planet's Attributes and Factors come to;
 * what of it a player sees. Gravity's own numbers are checked on real characters in transformations.mjs.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
let failures = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
}

let stored = {}, registered = null, die = 6;
globalThis.game = { user: { isGM: false }, settings: {
  register: (scope, key, config) => { registered = { scope, key, ...config }; },
  get: () => stored, set: async (scope, key, value) => { await null; stored = value; return value; } } };
globalThis.Roll = class { async evaluate() { return { total: die }; } };
const P = await import(pathToFileURL(path.join(ROOT, "module", "planets.mjs")).href);

P.registerPlaces(() => {});
check("one world setting, the GM's", [registered.scope, registered.config, registered.key], ["world", false, "places"]);

// --- What a planet comes to ---------------------------------------------------------------------------------------------------------
const planet = data => P.newPlanet({ size: 3, flora: 4, fauna: 3, advancement: 2, ...data });
check("Gravity Intensity by Planet Size: 1~3 none, 4~5 one, 6 two", [1, 2, 3, 4, 5, 6].map(size => P.planetGravity(planet({ size }))), [0, 0, 0, 1, 1, 2]);
check("Abnormal Gravity: up to 3 more, only where it has the Factor",
  [P.planetGravity(planet({ size: 6, abnormal: 3 })), P.planetGravity(planet({ size: 6, abnormal: 3, factors: ["gravity"] })), P.planetGravity(planet({ abnormal: 9, factors: ["gravity"] }))], [2, 5, 3]);
check("Maximum Lifeforce: the Attributes but Level of Advancement, doubled; Powerful Fauna 2 more on Fauna; Multiple Stars 4; Ravaged half",
  [[], ["fauna"], ["stars"], ["ravaged"]].map(factors => P.maxLifeforce(planet({ factors }))), [20, 24, 24, 10]);
check("Calculation Priority: the 4 first, then the half (the owner's) - 12, not 14", P.maxLifeforce(planet({ factors: ["stars", "ravaged"] })), 12);
check("no Fauna, no Level of Advancement", [P.advancementOf(planet({})), P.advancementOf(planet({ fauna: 0 }))], [2, 0]);
check("its Lifeforce whole till some is drawn, and never past its maximum", [P.lifeforceOf(planet({})), P.lifeforceOf(planet({ lifeforce: 7 })), P.lifeforceOf(planet({ lifeforce: 90 }))], [20, 7, 20]);

// --- Changing them ------------------------------------------------------------------------------------------------------------------
check("a player changes nothing", [await P.addPlace("planet"), P.places().planets.length], [false, 0]);
game.user.isGM = true;
// All at once: each reads what the one before wrote.
await Promise.all([P.addPlace("planet"), P.addPlace("planet"), P.addPlace("dimension")]);
const [first, second] = P.places().planets;
const other = P.places().dimensions[0];
check("changes made at once are all kept", [P.places().planets.length, P.places().dimensions.length], [2, 1]);
await P.goTo("planet", first.id);
await P.goTo("dimension", other.id);
check("everybody there; an id of nothing, nowhere", [P.planetHere().id === first.id, P.dimensionHere().id === other.id, (await P.goTo("planet", "nobody"), P.planetHere())], [true, true, null]);
await P.goTo("planet", first.id);
await P.writePlace("planet", first.id, "size", "6");
await P.writePlace("planet", first.id, "flora", "9");
await P.writePlace("planet", first.id, "factor.inhospitable", true);
await P.writePlace("planet", first.id, "notes", "The GM's own");
await P.writePlace("planet", first.id, "custom.add");
await P.writePlace("planet", first.id, "custom.0.name", "Two moons");
check("an Attribute held to 0~6, a Factor ticked, one of the GM's own", [P.planetHere().size, P.planetHere().flora, P.planetHere().factors, P.planetHere().custom], [6, 6, ["inhospitable"], [{ name: "Two moons", text: "" }]]);
check("nothing written that is no field of it", [await P.writePlace("planet", first.id, "id", "x"), P.planetHere().id === first.id], [false, true]);
check("no air on it, but where it is said there is", [P.airless({ battlefield: {} }), P.airless({ battlefield: { breathable: true } })], [true, false]);
await P.changeLifeforce(first.id, -5);
await P.monthPasses();
check("30 of Lifeforce, 5 drawn, a month: 1/4 of the maximum back, no more than it holds", [P.maxLifeforce(P.planetHere()), P.lifeforceOf(P.planetHere())], [30, 30]);
await P.changeLifeforce(first.id, -20);
await P.monthPasses();
check("... 20 drawn: 7 back, rounded down", P.lifeforceOf(P.planetHere()), 17);
await P.writePlace("planet", first.id, "flora", 0);
check("its maximum lower, what it holds with it", [P.maxLifeforce(P.planetHere()), P.lifeforceOf(P.planetHere())], [18, 17]);
await P.rollAttributes(second.id);
check("1d6 for each Attribute", P.PLANET_ATTRIBUTES.map(each => P.places().planets[1][each.key]), [6, 6, 6, 6]);
die = 1;
await P.rollAbnormal(second.id);
check("Abnormal Gravity's 1d6 halved, rounded down", P.places().planets[1].abnormal, 0);
check("no Dimension Rule, nobody grounded; No flying, everybody", [P.dimensionGrounds(), (await P.writePlace("dimension", other.id, "noFlying", true), P.dimensionGrounds() !== "")], ["", true]);

// --- Who sees what ------------------------------------------------------------------------------------------------------------------
const mine = P.placesView(true), theirs = P.placesView(false);
check("the GM sees every one; a player the one they are on, and in", [mine.planets.length, theirs.planets.length, theirs.dimensions.length, theirs.planet.name, theirs.dimension.name],
  [2, 0, 0, first.name, other.name]);
const TAB = read("templates", "parts", "actor-battlefields.hbs");
const Handlebars = createRequire(`${APP}/package.json`)("handlebars");
const drawn = (gm, key) => Handlebars.compile(TAB)({ tabs: { battlefields: {} }, system: { battlefield: {} }, placesSection: { [key]: true }, places: P.placesView(gm, () => true),
  gravity: { choices: [], own: [], threshold: { tier: 7, form: 5, total: 12, shatter: true, clash: true } } });
check("a player's tab says none of the GM's notes, nor offers to change anything",
  [drawn(true, "planets").includes("The GM&#x27;s own"), drawn(false, "planets").includes("The GM&#x27;s own"), /data-place-field|placeGo|placeAdd|monthPasses|planetLifeforce/.test(drawn(false, "planets") + drawn(false, "dimensions"))],
  [true, false, false]);
check("each view by itself; the Battlefield as it was", ["battlefield", "planets", "gravity", "dimensions"].map(key => [drawn(true, key).includes('name="system.battlefield.environment"'),
  drawn(true, key).includes('name="system.battlefield.gravity"')]), [[true, false], [false, false], [false, true], [false, false]]);
await P.removePlace("planet", first.id);
check("deleted while on it: on none", [P.planetHere(), P.places().planets.length], [null, 1]);

// Everybody worked out again only where what they feel of the place changed: not for its notes, nor another planet's.
{
  const { placesChanged } = await import(pathToFileURL(path.join(ROOT, "module", "gravity.mjs")).href);
  let resets = 0, drawn = 0;
  game.actors = [{ hasPlayerOwner: true, reset: () => { resets++; }, sheet: { rendered: true, render: () => { drawn++; } } }];
  game.users = {};
  const at = async work => { await work(); await placesChanged(); return [resets, drawn]; };
  const [only] = P.places().planets;
  check("a planet gone to, its notes written, its size: worked out again for the first and the last; the sheet drawn each time",
    [await at(() => P.goTo("planet", only.id)), await at(() => P.writePlace("planet", only.id, "notes", "x")), await at(() => P.writePlace("planet", only.id, "size", 1))], [[1, 1], [1, 2], [2, 3]]);
}

// --- What asks them -----------------------------------------------------------------------------------------------------------------
const UM = read("module", "use-maneuver.mjs"), CB = read("module", "combat.mjs"), CH = read("module", "chat.mjs"), CO = read("module", "conditions.mjs");
check("Energy Gathering draws from the planet, no more than it has left; a player's through the GM; Distant Energy Gatherer asks where",
  [UM.includes("(planet && !elsewhere) ? Math.min(wanted, lifeforceOf(planet)) : wanted"), UM.includes("await chat.requestLifeforce(planet.id, gained);"),
   CH.includes('case "lifeforce": return changeLifeforce('), read("traits", "unique", "energy-gathering", "distant-energy-gatherer.dbu").includes("drawsElsewhere: true")], [true, true, true, true]);
check("the end of a turn, and being knocked Prone, ask the gravity; an Encounter's start the air",
  [CB.includes("gravityTurnEnd(leaving)"), CO.includes('(key === "prone") && (was === 0)) await (await import("./gravity.mjs")).gravityOnProne(actor);'),
   CB.includes("if (airless(actor.system)) await")], [true, true, true]);
check("a tied Duel Clash between two of Power Threshold 10+: said on the card", CH.includes('some(clash => clash.winner === "tie")'), true);

console.log(`\n${failures} failing`);
process.exit(failures ? 1 : 0);
