/**
 * Protective Bubbles (a Unique Ability whose file says `bubble: true`): Barrier Life Points worn down in place of the Life Points of whoever is
 * in one.
 *
 * Its Barrier Life Points are its maker's Resource `protectivebubble` - 0, none; what it is like - its Sphere, whether it is airtight - their
 * flag `bubble`. Who is in it is read from where the tokens stand, round its maker's: it moves with them. A Sphere is drawn on the map as a zone
 * that follows its maker's token (zones.mjs `follows`).
 *
 * And a Ki Entity (the Resource `kientity`, its Life Points): what stands in for its maker's own Life Points alone, against Attacking Maneuvers - the
 * blow that destroys it taken whole, "you do not take Damage from Attacking Maneuvers".
 */

import { SPHERE_RADIUS } from "./guidance.mjs";
import { withinSquares } from "./allies.mjs";

const SCOPE = "dbu-ttrpg";

/** The Resource its Barrier Life Points are. */
export const BUBBLE = "protectivebubble";

/** A character's own Protective Bubble, as it stands - or null. `magnitude`: its Sphere, "" for the Squares they occupy alone. */
export function bubbleOf(actor) {
  const blp = Number(actor?.system?.resources?.[BUBBLE]?.stacks) || 0;
  if (blp <= 0) return null;
  const made = actor.getFlag?.(SCOPE, "bubble") ?? {};
  return { owner: actor, blp, magnitude: SPHERE_RADIUS[made.magnitude] ? made.magnitude : "", airtight: made.airtight === true };
}

/** The Resource a Ki Entity's Life Points are. */
export const KI_ENTITY = "kientity";

/** The Life Points of a character's Ki Entity as it stands, 0 without one - or where nothing lets it stand now (`kiEntity.held`: its Transformation left). */
export function kiEntityLife(actor) {
  return (actor?.system?.effects?.slots?.["kiEntity.held"] === true) ? Math.max(0, Number(actor.system.resources?.[KI_ENTITY]?.stacks) || 0) : 0;
}

/** Whether somebody is within a Protective Bubble: whoever made it, and - a Sphere - whoever stands in it. */
export function insideBubble(bubble, actor) {
  if (!bubble || !actor) return false;
  if (bubble.owner.uuid === actor.uuid) return true;
  return Boolean(bubble.magnitude) && withinSquares(bubble.owner, actor, SPHERE_RADIUS[bubble.magnitude] - 1);
}

/** Every Protective Bubble a character is in: their own first, then the others' on the scene. */
export function bubblesOver(actor) {
  if (!actor) return [];
  const others = (globalThis.canvas?.tokens?.placeables ?? []).map(token => token.actor).filter(other => other && (other.uuid !== actor.uuid));
  return [bubbleOf(actor), ...[...new Map(others.map(other => [other.uuid, other])).values()].map(bubbleOf).filter(bubble => bubble?.magnitude)]
    .filter(bubble => bubble && insideBubble(bubble, actor));
}

/** Airtight Bubble: "All Characters within your Protective Bubble ignore the effects of any Battle Environments and Environmental Qualities." */
export function airtightOver(actor) {
  return bubblesOver(actor).some(bubble => bubble.airtight);
}

/**
 * Damage somebody would take, received by the Protective Bubbles they are in: Collision Damage (`attacker` null), or an Attacking Maneuver's made
 * by a Character outside of it. A Bubble at 0 is destroyed; what is over passes on - to the next one they are in, then to them.
 *
 * `said` names whose and what became of it, never its Barrier Life Points: 5x a Might is the way to it.
 *
 * @returns {Promise<{left: number, said: string}>}
 */
export async function bubbleTakes(target, damage, attacker = null) {
  let left = Math.max(0, Math.floor(Number(damage) || 0));
  const said = [];
  for (const bubble of left ? bubblesOver(target) : []) {
    if (!left) break;
    if (attacker && insideBubble(bubble, attacker)) continue;
    const taken = Math.min(bubble.blp, left);
    left -= taken;
    await setBarrierLife(bubble.owner, bubble.blp - taken);
    said.push(`${bubble.owner.name}'s Protective Bubble takes the Damage${(taken < bubble.blp) ? "."
      : ` and is destroyed${left ? " - the rest goes through" : ""}.`}`);
  }
  return { left, said: said.join(" ") };
}

/**
 * An attack's Damage taken by their Ki Entity, where one stands: "equal to the Damage you would have received" - past a Bubble, and what of theirs lowers
 * it. All of it, whatever it has left; destroyed, Guard Down until the start of their next turn.
 */
export async function kiEntityTakes(target, damage, attacker) {
  const due = Math.max(0, Math.floor(Number(damage) || 0)), life = (due && attacker) ? kiEntityLife(target) : 0;
  if (!life) return { left: due, said: "" };
  await setBarrierLife(target, life - due, KI_ENTITY);
  if (due >= life) await (await import("./chat.mjs")).guardDownTillNextTurn(target, "Ki Entity destroyed");
  return { left: 0, said: `${target.name}'s Ki Entity takes the Damage${(due < life) ? "." : " and is destroyed: Guard Down."}` };
}

/** How much of an attack's Damage the Protective Bubbles they are in would take, its maker outside of them. */
export function bubbleRoom(target, attacker = null) {
  return bubblesOver(target).filter(bubble => !(attacker && insideBubble(bubble, attacker))).reduce((sum, bubble) => sum + (Number(bubble.blp) || 0), 0);
}

/** Its Barrier Life Points written, by whoever may (chat.mjs requestActorUpdate); at 0, the Bubble gone. */
async function setBarrierLife(owner, blp, resource = BUBBLE) {
  const { replaceObject } = await import("./conditions.mjs");
  const { requestActorUpdate } = await import("./chat.mjs");
  const held = { ...(owner.system.resources ?? {}) };
  if (blp > 0) held[resource] = { ...held[resource], stacks: blp };
  else delete held[resource];
  await requestActorUpdate(owner, { "system.resources": replaceObject(held) });
}

/**
 * One made, or made again: "it gains BLP equal to 5x your Might", never past it - so full. `magnitude`: its Sphere, "" for your Squares alone.
 */
export async function raiseBubble(actor, { magnitude = "", airtight = false } = {}) {
  const { setResource } = await import("./chat.mjs");
  const { closeZone, middleSquare, openZone, sphereSquares, zonesOpen } = await import("./zones.mjs");
  const before = actor.getFlag?.(SCOPE, "bubble")?.zone ?? "";
  if (before) await closeZone(before);
  await setResource(actor, BUBBLE, 5 * Math.max(0, Math.floor(Number(actor.system.might) || 0)));
  await actor.setFlag(SCOPE, "bubble", { magnitude, airtight, zone: "" });
  const token = magnitude ? zonesOpen(actor) : null;
  if (!token) return;
  const zone = await openZone(actor, { quality: "", name: "Protective Bubble", source: actor.name, magnitude, color: "#6fc3ff", follows: actor.uuid,
    squares: sphereSquares(middleSquare(token), magnitude) });
  if (zone) await actor.setFlag(SCOPE, "bubble", { magnitude, airtight, zone });
}

/** A Bubble gone any way at all - destroyed, its Resource taken off by hand, the Combat Encounter over: its zone off the map, by the GM's client. */
export function registerBubbleHooks() {
  Hooks.on("updateActor", async actor => {
    if (globalThis.game.users?.activeGM !== globalThis.game.user) return;
    const made = actor.getFlag?.(SCOPE, "bubble");
    if (!made || bubbleOf(actor)) return;
    if (made.zone) await (await import("./zones.mjs")).closeZone(made.zone);
    await actor.unsetFlag(SCOPE, "bubble");
  });
  // A Ki Entity "exists until you leave this Transformation": gone with what let it stand, not waiting for it to be entered again.
  Hooks.on("updateItem", async item => {
    const actor = item?.parent;
    if ((globalThis.game.users?.activeGM !== globalThis.game.user) || (item.type !== "transformation") || !actor?.system?.resources?.[KI_ENTITY]) return;
    if (!kiEntityLife(actor)) await setBarrierLife(actor, 0, KI_ENTITY);
  });
}
