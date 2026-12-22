/**
 * Planets and Dimensions (the owner's, 2026-12-22; dbu-rpg.com/planets/ and /dimensions/, the links they gave): the places a campaign goes to, and
 * which of them everybody is in now.
 *
 * One world setting, changed by the GM alone. A player sees the planet and the Dimension they are in - never the list, nor the GM's notes: what
 * the ARC has ready is the ARC's. Nothing is imported here, so that environments.mjs may ask it.
 *
 * What a planet does by itself: its Gravity Intensity (gravity.mjs), the Unbreathable Environment of an Inhospitable one (environments.mjs
 * environmentIdOf), and the Lifeforce that Energy Gathering draws (use-maneuver.mjs postGathering).
 */

export const PLACES_SETTING = "places";
const SCOPE = "dbu-ttrpg";

/** The Planet Attributes, 1 to 6 - from 0 for those marked "(ZA)". */
export const PLANET_ATTRIBUTES = [
  { key: "size", name: "Planet Size", min: 1,
    text: "Planet Size governs the general size of a planet. The higher the value, the larger the planet is. Depending on the value of the Planet Size, a different Gravity Intensity (see — Gravity) will be applied to the planet:\n\n1~3) Gravity Intensity of 0.\n4~5) Gravity Intensity of 1.\n6) Gravity Intensity of 2." },
  { key: "flora", name: "Flora", min: 0,
    text: "This Planet Attribute represents the amount of plant life on the planet. The higher the value, the more abundant a planet is with plantlife. At a value of 1, there is scarce plantlife that is barely seen, while at a value of 6, the entire planet may be overrun and be practically a jungle world." },
  { key: "fauna", name: "Fauna", min: 0,
    text: "This Planet Attribute represents the amount of animal life on the planet. The higher the value, the more animal species and diversity are present on the planet. At a value of 1, there are few living creatures on the planet, while at a value of 6, the entire planet is overburdened by its overflowing populace and may be reaching the point of a collapse." },
  { key: "advancement", name: "Level of Advancement", min: 0,
    text: "This Planet Attribute represents how advanced the people of the planet are. The higher the value, the more technologically advanced they may be. This Planet Attribute’s value is 0 if there is no Fauna.\n\nLevel of Advancement does not contribute to Lifeforce Calculation." }
];

/** The Planet Factors, in the page's own words. */
export const PLANET_FACTORS = [
  { key: "gravity", name: "Abnormal Gravity",
    text: "This planet has an abnormally high gravity for its size.\n–Effect: Increase this planet’s Gravity Intensity by up to 3. If you wish to randomize the increase, roll a 1d6 and halve the Dice Score to decide how much higher the Gravity Intensity is." },
  { key: "ravaged", name: "Ravaged Environment",
    text: "This planet has been dealt a serious blow, potentially due to conflicts, intense weather, or pollution.\n–Effect: Halve this planet’s maximum Lifeforce." },
  { key: "fauna", name: "Powerful Fauna",
    text: "The animals of this planet are particularly powerful. If a planet possesses this Planet Factor, make sure any Animals encountered on this planet are of a relatively higher Power Level (compared to fauna of other worlds).\n–Effect: Increase the value of the Fauna Planet Attribute by 2 for the sake of calculating this planet’s Lifeforce." },
  { key: "stars", name: "Multiple Stars",
    text: "This planet has multiple stars nearby.\n–Effect: Increase the maximum Lifeforce of this planet by 4." },
  { key: "inhospitable", name: "Inhospitable",
    text: "This planet does not have an atmosphere that supports most forms of life.\n–Effect: This planet is an Unbreathable Environment (see — Battle Environments). Characters who need to breathe will die on this planet unless wearing a piece of Apparel or being inside of a Vehicle/Base that ignores the effects of an Unbreathable Environment." }
];

const MOST = 6;
const whole = (value, min, max) => Math.min(max, Math.max(min, Math.floor(Number(value) || 0)));

// --- What a planet comes to -----------------------------------------------------------------------------------------------------------

export const hasFactor = (planet, key) => (planet?.factors ?? []).includes(key);

/** Its Level of Advancement: 0 with no Fauna. */
export function advancementOf(planet) {
  return (Number(planet?.fauna) || 0) ? (Number(planet?.advancement) || 0) : 0;
}

/** Its Gravity Intensity: by its size, and up to 3 more where it is Abnormal. */
export function planetGravity(planet) {
  if (!planet) return 0;
  const size = Number(planet.size) || 1;
  return ((size <= 3) ? 0 : (size <= 5) ? 1 : 2) + (hasFactor(planet, "gravity") ? whole(planet.abnormal ?? 1, 0, 3) : 0);
}

/**
 * Its Maximum Lifeforce: "add up all of its Planet Attributes (except Level of Advancement) and double it". The halving of a Ravaged one comes
 * after Multiple Stars' 4 - Calculation Priority: a multiplication or a division after every other change (the owner's, 2026-12-22).
 */
export function maxLifeforce(planet) {
  if (!planet) return 0;
  const sum = (Number(planet.size) || 0) + (Number(planet.flora) || 0) + (Number(planet.fauna) || 0) + (hasFactor(planet, "fauna") ? 2 : 0);
  const max = (sum * 2) + (hasFactor(planet, "stars") ? 4 : 0);
  return hasFactor(planet, "ravaged") ? Math.floor(max / 2) : max;
}

/** What it has left: its maximum till any is drawn. */
export function lifeforceOf(planet) {
  const max = maxLifeforce(planet);
  return (planet?.lifeforce === null || planet?.lifeforce === undefined) ? max : whole(planet.lifeforce, 0, max);
}

// --- Which there are, and which is this ---------------------------------------------------------------------------------------------

/** Everything kept: `{ planets, planet, dimensions, dimension }` - the last of each pair, the id of the one everybody is in ("" for none). */
export function places() {
  let stored = null;
  try { stored = globalThis.game?.settings?.get?.(SCOPE, PLACES_SETTING); }
  catch { stored = null; }
  return { planets: Array.from(stored?.planets ?? []), planet: String(stored?.planet ?? ""),
    dimensions: Array.from(stored?.dimensions ?? []), dimension: String(stored?.dimension ?? "") };
}

/** The planet everybody is on, or null. */
export function planetHere() {
  const all = places();
  return all.planets.find(each => each.id === all.planet) ?? null;
}

/** The Dimension everybody is in, or null: the normal world. */
export function dimensionHere() {
  const all = places();
  return all.dimensions.find(each => each.id === all.dimension) ?? null;
}

/** On a planet with nothing to breathe - but where it is said there is, inside a dome or a base (`breathable`, on their Battlefields tab). */
export function airless(system) {
  return hasFactor(planetHere(), "inhospitable") && (system?.battlefield?.breathable !== true);
}

/** Why nobody Soars in this Dimension, or "": its Dimension Rule, the page's own example. */
export function dimensionGrounds() {
  const here = dimensionHere();
  return here?.noFlying ? `${here.name}: nobody can fly through the use of ki here.` : "";
}

// --- Changing them: the GM's --------------------------------------------------------------------------------------------------------

/** One after another: a second change read what the first had not written yet, and undid it. */
let writing = Promise.resolve();
export function changePlaces(work) {
  if (!game.user?.isGM) return Promise.resolve(false);
  const next = writing.catch(() => null).then(async () => {
    const all = JSON.parse(JSON.stringify(places()));
    if (await work(all) === false) return false;
    await game.settings.set(SCOPE, PLACES_SETTING, all);
    return true;
  });
  writing = next;
  return next;
}

const newId = () => globalThis.foundry?.utils?.randomID?.() ?? Math.random().toString(36).slice(2, 18);

/** A planet, of middling Attributes till said; what `data` gives. */
export function newPlanet(data = {}) {
  return { id: newId(), name: "New planet", size: 3, flora: 3, fauna: 3, advancement: 3, factors: [], abnormal: 1, custom: [], lifeforce: null, notes: "", ...data };
}
export function newDimension(data = {}) {
  return { id: newId(), name: "New Dimension", rules: [], noFlying: false, notes: "", ...data };
}

const listOf = (all, kind) => (kind === "dimension") ? all.dimensions : all.planets;

export function addPlace(kind) {
  return changePlaces(all => { listOf(all, kind).push((kind === "dimension") ? newDimension() : newPlanet()); });
}
export function removePlace(kind, id) {
  return changePlaces(all => {
    const key = (kind === "dimension") ? "dimensions" : "planets";
    all[key] = all[key].filter(each => each.id !== id);
    if (all[kind] === id) all[kind] = "";
  });
}
/** There, everybody: a planet's or a Dimension's id - "" for none. */
export function goTo(kind, id) {
  return changePlaces(all => { all[(kind === "dimension") ? "dimension" : "planet"] = listOf(all, kind).some(each => each.id === id) ? id : ""; });
}

/** One thing of a planet or a Dimension said by hand: an Attribute, a Factor ticked, its name, its notes, a rule of the GM's own. */
export function writePlace(kind, id, field, value) {
  return changePlaces(all => {
    const place = listOf(all, kind).find(each => each.id === id);
    if (!place) return false;
    const [name, at, part] = String(field).split(".");
    const attribute = PLANET_ATTRIBUTES.find(each => each.key === name);
    if ((kind === "planet") && attribute) place[name] = whole(value, attribute.min, MOST);
    else if (name === "factor") place.factors = value ? [...new Set([...(place.factors ?? []), at])] : (place.factors ?? []).filter(each => each !== at);
    else if (name === "abnormal") place.abnormal = whole(value, 0, 3);
    else if (name === "noFlying") place.noFlying = Boolean(value);
    else if (["custom", "rules"].includes(name)) {
      const list = place[name] ??= [];
      if (at === "add") list.push({ name: "", text: "" });
      else if (part === "remove") list.splice(Number(at), 1);
      else if (list[Number(at)] && ["name", "text"].includes(part)) list[Number(at)][part] = String(value ?? "").trim();
      else return false;
    }
    else if (["name", "notes"].includes(name)) place[name] = String(value ?? "").trim() || ((name === "name") ? place.name : "");
    else return false;
    // No more than it can hold now; its maximum still where none was drawn.
    if ((kind === "planet") && (place.lifeforce !== null) && (place.lifeforce !== undefined)) place.lifeforce = lifeforceOf(place);
  });
}

/** "you can roll a d6 for each Planet Attribute". */
export async function rollAttributes(id) {
  const rolls = [];
  for (const attribute of PLANET_ATTRIBUTES) rolls.push([attribute.key, (await new Roll("1d6").evaluate()).total]);
  return changePlaces(all => {
    const planet = all.planets.find(each => each.id === id);
    if (!planet) return false;
    Object.assign(planet, Object.fromEntries(rolls));
    if (planet.lifeforce !== null) planet.lifeforce = lifeforceOf(planet);
  });
}
/** "roll a 1d6 and halve the Dice Score to decide how much higher the Gravity Intensity is" - rounded down. */
export async function rollAbnormal(id) {
  const { total } = await new Roll("1d6").evaluate();
  return writePlace("planet", id, "abnormal", Math.floor(total / 2));
}

/** Its Lifeforce changed by so much, held between nothing and its maximum. */
export function changeLifeforce(id, by) {
  return changePlaces(all => {
    const planet = all.planets.find(each => each.id === id);
    if (!planet) return false;
    planet.lifeforce = whole(lifeforceOf(planet) + (Number(by) || 0), 0, maxLifeforce(planet));
  });
}
/** "At the end of each month, a planet will regain 1/4 of its Maximum Lifeforce": every one of them - a month passes everywhere. */
export function monthPasses() {
  return changePlaces(all => {
    for (const planet of all.planets) planet.lifeforce = whole(lifeforceOf(planet) + Math.floor(maxLifeforce(planet) / 4), 0, maxLifeforce(planet));
  });
}

// --- The Battlefields tab's views ---------------------------------------------------------------------------------------------------

/** One planet as the sheet shows it. `open(key)`: whether its row is unfolded. */
function planetView(planet, { here = false, open = false } = {}) {
  const factors = planet.factors ?? [];
  return { id: planet.id, name: planet.name, here, open, notes: planet.notes ?? "", gravity: planetGravity(planet), lifeforce: lifeforceOf(planet),
    maxLifeforce: maxLifeforce(planet), airless: factors.includes("inhospitable"), abnormal: whole(planet.abnormal ?? 1, 0, 3),
    abnormals: [0, 1, 2, 3].map(value => ({ value, chosen: value === whole(planet.abnormal ?? 1, 0, 3) })),
    attributes: PLANET_ATTRIBUTES.map(attribute => {
      const value = (attribute.key === "advancement") ? advancementOf(planet) : (Number(planet[attribute.key]) || 0);
      return { ...attribute, value, locked: (attribute.key === "advancement") && !(Number(planet.fauna) || 0),
        choices: Array.from({ length: MOST - attribute.min + 1 }, (_, at) => ({ value: at + attribute.min, chosen: (at + attribute.min) === value })) };
    }),
    factors: PLANET_FACTORS.map(factor => ({ ...factor, on: factors.includes(factor.key), abnormal: factor.key === "gravity" })),
    has: [...PLANET_FACTORS.filter(factor => factors.includes(factor.key)).map(factor => ({ name: factor.name, text: factor.text })),
      ...(planet.custom ?? []).filter(each => each.name || each.text)],
    custom: (planet.custom ?? []).map((each, at) => ({ ...each, at })) };
}

/** The Planets and the Dimensions views: the list the GM's, the one they are in everybody's. */
export function placesView(gm, open = () => false) {
  const all = places();
  const planet = all.planets.find(each => each.id === all.planet);
  const dimension = all.dimensions.find(each => each.id === all.dimension);
  const dimensionView = each => ({ ...each, here: each.id === all.dimension, open: open(`dimension-${each.id}`),
    rules: (each.rules ?? []).map((rule, at) => ({ ...rule, at })), said: (each.rules ?? []).filter(rule => rule.name || rule.text) });
  return { gm,
    planet: planet ? planetView(planet, { here: true }) : null,
    planets: gm ? all.planets.map(each => planetView(each, { here: each.id === all.planet, open: open(`planet-${each.id}`) })) : [],
    dimension: dimension ? dimensionView(dimension) : null,
    dimensions: gm ? all.dimensions.map(dimensionView) : [] };
}

/** Registered at init (dbu-ttrpg.mjs). `changed`: every character worked out again, and what breathing there asks (gravity.mjs placesChanged). */
export function registerPlaces(changed) {
  game.settings.register(SCOPE, PLACES_SETTING, { scope: "world", config: false, type: Object, default: {}, onChange: changed });
}
