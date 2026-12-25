/**
 * Gravity, and the Power Threshold of the Dimensions (the owner's, 2026-12-22; dbu-rpg.com/gravity/ and /dimensions/, the links they gave).
 *
 * What a character suffers is the Gravity Intensity of where they are - the planet's (planets.mjs), or the one set on their Battlefields tab: a
 * gravity chamber, a ship - less their Gravity Acclimatization. Its penalties are gathered as any effect's (registry.mjs gravityPrograms).
 */

import { isAdversary } from "./actor-types.mjs";
import { airless, dimensionGrounds, planetGravity, planetHere } from "./planets.mjs";
import { formTierOf } from "./transformations.mjs";

export const MOST_GRAVITY = 6;
/** Each Gravity Intensity, as many times Earth's. */
export const GRAVITY_TIMES = ["1~4x", "5~10x", "11~50x", "51~100x", "101~200x", "201~500x", "501x+"];

const rank = value => Math.min(MOST_GRAVITY, Math.max(0, Math.floor(Number(value) || 0)));

/**
 * The Gravity Intensity here for them. `from`: "hand", "planet" or "". A planet's does not reach its Local Space, nor the depth of it (my reading:
 * "battles that are in space, but still around a planet").
 */
export function gravityHere(actor) {
  const battlefield = actor?.system?.battlefield ?? {};
  const set = String(battlefield.gravity ?? "");
  if (set !== "") return { intensity: rank(set), from: "hand", name: "" };
  const planet = planetHere();
  if (!planet || ((Number(battlefield.highEnvironment) || 0) >= 3)) return { intensity: 0, from: "", name: "" };
  return { intensity: rank(planetGravity(planet)), from: "planet", name: planet.name };
}

/**
 * Their Gravity Acclimatization: the ARC's to say, 0 to 6, and "While in a Form or a Transcended Enhancement, increase your Gravity
 * Acclimatization by 1/2 (rounded up) of that Transformation's Tier of Power Requirement" - not a Null Stage's (the owner's). An Adversary
 * nobody said it of is unaffected: "their GA should be generally sufficient to be unaffected by all environments they will be present in".
 */
export function acclimatizationOf(actor) {
  const set = String(actor?.system?.gravityAcclimatization ?? "");
  const unaffected = (set === "") && isAdversary(actor);
  const base = rank(set);
  const form = Math.ceil(formTierOf(actor) / 2);
  return { base, form, unaffected, total: base + form };
}

/** The Gravity Intensity they suffer: the place's less their Acclimatization, never below 0. */
export function gravityOf(actor) {
  const here = gravityHere(actor);
  const own = acclimatizationOf(actor);
  return { ...here, acclimatization: own, suffered: own.unaffected ? 0 : Math.max(0, here.intensity - own.total) };
}

/** Its penalties as a line of script a value: the table's row. */
export function gravityScript(suffered) {
  const n = rank(suffered);
  if (!n) return "";
  return `[passive]\nspeed.all -= ${n}(bT);\ncombatRolls -= ${n}(bT);\nskills.allBonus -= ${n};\nstressBonus -= ${n};`;
}

/** Why they cannot Soar here, or "" - "If you are suffering from a Gravity Intensity of 2+", or this Dimension's rule. */
export function soarRefused(actor) {
  const { suffered } = gravityOf(actor);
  if (suffered >= 2) return `${actor.name} suffers from a Gravity Intensity of ${suffered}: no Soar Maneuver at 2 or more.`;
  return dimensionGrounds();
}

/**
 * The end of their turn: at 2+ out of a High Environment and "return to the ground"; at 3+ knocked Prone - one who lies there already is not
 * knocked Prone again (the owner's). What happened, said on the turn's card (combat.mjs).
 */
export async function gravityTurnEnd(actor) {
  if (!actor?.system || actor.system.defeated) return [];
  const { suffered } = gravityOf(actor);
  const said = [];
  if ((suffered >= 2) && ((Number(actor.system.battlefield?.highEnvironment) || 0) > 0)) {
    await actor.update({ "system.battlefield.highEnvironment": 0 });
    said.push(`Gravity Intensity ${suffered}: back on the ground`);
  }
  if ((suffered >= 3) && !((Number(actor.system.conditions?.prone) || 0) > 0)) {
    const { setCondition } = await import("./conditions.mjs");
    if (await setCondition(actor, "prone", 1) !== false) said.push(`Gravity Intensity ${suffered}: knocked Prone`);
  }
  return said;
}

/** Knocked Prone at a Gravity Intensity of 4+: "reduce your Life Points by 1/4 (rounded up) of your Maximum Life Points" (conditions.mjs). */
export async function gravityOnProne(actor) {
  if (!actor?.system?.life || actor.system.defeated) return;
  const { suffered } = gravityOf(actor);
  if (suffered < 4) return;
  const { reduceLifePoints } = await import("./chat.mjs");
  await reduceLifePoints(actor, Math.ceil((Number(actor.system.life.max) || 0) / 4), { reason: `Knocked Prone at a Gravity Intensity of ${suffered}`, wakes: false });
}

// --- The Power Threshold ------------------------------------------------------------------------------------------------------------

/** "adding together your current Tier of Power and the Tier of Power Requirement of any Form or Transcended Enhancement you are currently in". */
export function powerThresholdOf(actor) {
  const tier = Math.max(0, Number(actor?.system?.tierOfPower) || 0), form = formTierOf(actor);
  return { tier, form, total: tier + form };
}
export const SHATTER_THRESHOLD = 8;
export const CLASH_THRESHOLD = 10;

/** Dimensional Clash: "If 2+ Characters with a Power Threshold of 10+ engage in a Duel Maneuver, if any of their Duel Clashes are a tie" - for the card. */
export function dimensionalClash(actors) {
  return actors.filter(actor => actor && (powerThresholdOf(actor).total >= CLASH_THRESHOLD)).length >= 2;
}

// --- The Gravity view, and what a change of place asks ------------------------------------------------------------------------------

/** The Gravity and the Dimensions views' numbers for this character. */
export function gravityView(actor) {
  const now = gravityOf(actor), own = now.acclimatization, bT = Math.max(1, Number(actor?.system?.baseTierOfPower) || 1);
  const auto = gravityHere({ system: { battlefield: { ...actor.system.battlefield, gravity: "" } } });
  const set = String(actor.system.battlefield?.gravity ?? ""), mine = String(actor.system.gravityAcclimatization ?? "");
  const rows = GRAVITY_TIMES.map((times, value) => ({ value: String(value), label: `${value} · ${times}` }));
  const threshold = powerThresholdOf(actor);
  return { ...now, form: own.form, total: own.total, unaffected: own.unaffected, times: GRAVITY_TIMES[now.intensity],
    choices: [{ value: "", label: auto.from ? `${auto.name}'s (${auto.intensity})` : "No planet (0)", chosen: set === "" },
      ...rows.map(row => ({ ...row, chosen: row.value === set }))],
    own: [...(isAdversary(actor) ? [{ value: "", label: "Unaffected", chosen: mine === "" }] : []),
      ...rows.map(row => ({ value: row.value, label: row.value, chosen: (row.value === mine) || ((mine === "") && !isAdversary(actor) && (row.value === "0")) }))],
    penalties: [["Speed", now.suffered * bT, `${now.suffered}(bT)`], ["Combat Rolls", now.suffered * bT, `${now.suffered}(bT)`],
      ["Skill Bonuses", now.suffered, ""], ["Stress Bonus", now.suffered, ""]].map(([label, value, written]) => ({ label, value, written })),
    rules: [now.suffered >= 2 ? "You cannot Soar. At the end of your turn, out of a High Environment and back on the ground." : "",
      now.suffered >= 3 ? "At the end of your turn you are knocked Prone." : "",
      now.suffered >= 4 ? "Knocked Prone, you lose 1/4 of your Maximum Life Points." : ""].filter(Boolean),
    threshold: { ...threshold, shatter: threshold.total >= SHATTER_THRESHOLD, clash: threshold.total >= CLASH_THRESHOLD },
    airless: hasNoAir(), breathable: actor.system.battlefield?.breathable === true };
}
const hasNoAir = () => airless(null);

/**
 * The places changed: every character worked out again, their open sheets drawn again; and, by the active GM, the breath of those there - the
 * players' characters and whoever has a token on the scene or stands in the Encounter - as walking into or out of an Unbreathable Environment.
 */
let felt = null;
export async function placesChanged() {
  // What a character feels of the place: where only a name or the GM's notes changed, nobody is worked out again - the sheets drawn alone.
  const here = planetHere();
  const now = JSON.stringify([planetGravity(here), here?.name ?? "", airless(null)]);
  const same = now === felt;
  felt = now;
  const actors = new Set(Array.from(game.actors ?? []));
  const present = new Set(Array.from(game.actors ?? []).filter(actor => actor.hasPlayerOwner));
  for (const token of (globalThis.canvas?.tokens?.placeables ?? [])) if (token.actor) { actors.add(token.actor); present.add(token.actor); }
  for (const combatant of (game.combat?.combatants ?? [])) if (combatant.actor) { actors.add(combatant.actor); present.add(combatant.actor); }
  for (const actor of actors) {
    try { if (!same) actor.reset?.(); } catch (error) { console.error("DBU TTRPG | Planets: a character could not be worked out again", error); }
    if (actor.sheet?.rendered) actor.sheet.render();
  }
  if (same || !game.users?.activeGM || (game.users.activeGM !== game.user)) return;
  const { breathWhereTheyAre } = await import("./breath.mjs");
  for (const actor of actors) await breathWhereTheyAre(actor, { present: present.has(actor) });
}
