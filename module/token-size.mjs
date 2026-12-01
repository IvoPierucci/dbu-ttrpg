/**
 * A character's token as big as its Size Category (the user's, 2026-12-01).
 *
 * The Size page gives each Size Category the Squares it takes up - "1" from Nano to Large, "2x2" Enormous, "4x4" Gigantic, "7x7"
 * Colossal (DBUCharacterData.SIZES). The Size worked out in prepareDerivedData already counts everything that moves it - a
 * Transformation, a Shapeshift, a Ball Form, a Ki Avatar ("considered Gigantic ... for all rules detailed on the Size page", so its
 * Squares too: our reading). This keeps the tokens to it, the way vehicles.mjs keeps a Vehicle's.
 *
 * - Only when the Size's Squares differ from the token's. The Size page's Squares are the rule, so a token sized by hand is put back
 *   to them the next time the actor changes.
 * - Grown or shrunk about its centre, in whole Squares on a square grid, so a token that grows and shrinks back lands where it was.
 * - On the client of whoever made the change, one change at a time per actor, so two quick changes can't shift a token twice.
 * - Tiny and Nano stay at one Square: the Size page gives them one. Drawing them smaller would be cosmetic, not the rules.
 */

import DBUCharacterData from "./data/actor-character.mjs";

/** The token's width and height, in Squares, for a Size Category - "2x2" is 2 by 2, "1" is one Square. */
export function footprintOf(sizeKey) {
  const [cols, rows] = String(DBUCharacterData.SIZES[sizeKey]?.squares ?? "1").split("x").map(part => Number(part) || 1);
  return { width: cols, height: rows ?? cols };
}

/**
 * How far a token's corner moves, in pixels, to keep its centre when it goes from `from` Squares to `to` across one axis. On a square
 * grid it moves whole Squares only - half the difference, towards zero - so going and coming back cancel out (1 -> 4 moves it back
 * one Square, 4 -> 1 forward one). Gridless, it moves exactly half.
 */
export function shiftFor(from, to, gridSize, square = true) {
  const half = (from - to) / 2;
  return (square ? Math.trunc(half) : half) * gridSize;
}

/** The token update that brings it to `footprint`, or null when it already is. */
export function resizeOf(token, footprint, grid = { size: 100, square: true }) {
  if ((token.width === footprint.width) && (token.height === footprint.height)) return null;
  return {
    _id: token.id ?? token._id,
    width: footprint.width,
    height: footprint.height,
    x: Math.round(token.x + shiftFor(token.width, footprint.width, grid.size, grid.square)),
    y: Math.round(token.y + shiftFor(token.height, footprint.height, grid.size, grid.square))
  };
}

const SIZED_TYPES = new Set(["character", "minion", "adversary", "fusion"]);
const queued = new Map();

/** Bring an actor's prototype token and its placed tokens to its Size. */
export async function syncTokenSize(actor) {
  if (!actor || !SIZED_TYPES.has(actor.type) || !actor.isOwner) return;
  const sizeKey = actor.system?.size?.key;
  if (!sizeKey) return;
  const footprint = footprintOf(sizeKey);
  // An unlinked token's actor is its own: only that token.
  const tokens = actor.isToken ? [actor.token].filter(Boolean) : Array.from(actor.getDependentTokens?.({ linked: true }) ?? []);
  if (!actor.isToken) {
    const proto = actor.prototypeToken;
    if (proto && ((proto.width !== footprint.width) || (proto.height !== footprint.height))) {
      await actor.update({ "prototypeToken.width": footprint.width, "prototypeToken.height": footprint.height });
    }
  }
  for (const token of tokens) {
    const scene = token.parent;
    // Only a token still on its scene: the dependents can hold stale ones, without an id (as Actor#getActiveTokens checks).
    if (!scene || !token.id || (scene.tokens?.get(token.id) !== token) || !token.isOwner) continue;
    const update = resizeOf(token, footprint, { size: scene.grid?.size ?? 100, square: !scene.grid?.isGridless });
    if (update) await scene.updateEmbeddedDocuments("Token", [update]);
  }
}

/** One at a time per actor: a change waits for the one before it, then reads the Size afresh. */
function queueSync(actor) {
  if (!actor || !SIZED_TYPES.has(actor.type)) return;
  const key = actor.uuid;
  const next = (queued.get(key) ?? Promise.resolve())
    .then(() => syncTokenSize(actor))
    .catch(error => console.error("DBU TTRPG | Token size", actor.name, error));
  queued.set(key, next);
  next.finally(() => { if (queued.get(key) === next) queued.delete(key); });
}

/** The actor a changed document belongs to - itself, its Item's, or an Item's Active Effect's. */
function ownerActor(document) {
  let at = document;
  while (at && (at.documentName !== "Actor")) at = at.parent;
  return at ?? null;
}

export function registerTokenSizeHooks() {
  const mine = userId => userId === game.user.id;
  Hooks.on("updateActor", (actor, change, options, userId) => { if (mine(userId)) queueSync(actor); });
  for (const kind of ["Item", "ActiveEffect"]) {
    for (const event of ["create", "update", "delete"]) {
      Hooks.on(`${event}${kind}`, (document, ...rest) => { if (mine(rest.at(-1))) queueSync(ownerActor(document)); });
    }
  }
  // A token put down from an actor whose prototype was never synced (built before this): its Size, from the start.
  Hooks.on("preCreateToken", (token, data, options, userId) => {
    const actor = token.actor;
    if (!mine(userId) || !actor || !SIZED_TYPES.has(actor.type) || !actor.system?.size?.key) return;
    const footprint = footprintOf(actor.system.size.key);
    if ((token.width !== footprint.width) || (token.height !== footprint.height)) token.updateSource(footprint);
  });
}
