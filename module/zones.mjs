/**
 * Zones: the Squares of an Area of Effect that keep something for a while - smoke, fire, glass - drawn on the map.
 *
 * Each one is a Foundry Region (v14), its Squares a list and what it is in its `zone` flag. The Environmental Quality is never written on a
 * character: whoever stands in it has it and whoever leaves it does not, read off where their token is (environments.mjs `qualitiesOf`).
 *
 * Where there is no map to draw on - Foundry v13, no token on a scene, a scene of no square grid - `zonesOpen` says so, and whoever opens one
 * falls back to a mark on those standing there, as it was before there were zones.
 *
 * A Sphere is a square of Squares, as the site's picture has it: "everything within a number of Squares from the Target Square".
 */

import { SPHERE_RADIUS } from "./guidance.mjs";
import { airtightOver } from "./bubble.mjs";

const SCOPE = "dbu-ttrpg";

/** Deep Space: "AoEs on another rank of High Environment can never target a Character who is in the Deep Space Environment." */
const DEEP_SPACE = 4;

/** How many ranks of High Environment away a Magnitude reaches: "Minor or Standard ... the same rank", higher 1, Destructive 2. */
const RANK_REACH = Object.freeze({ minor: 0, standard: 0, large: 1, huge: 1, destructive: 2 });

/** A Quality's colour on the map: its file's `zoneColor`, grey where it says none. */
async function colourOf(quality) {
  const { getTrait } = await import("./effects/traits.mjs");
  const colour = String(getTrait(quality)?.zoneColor ?? "");
  return /^[0-9a-f]{6}$/i.test(colour) ? `#${colour}` : "#9aa0a6";
}

const MAGNITUDES = Object.freeze(Object.keys(SPHERE_RADIUS));

/* -------------------------------------------- */
/*  Squares                                     */
/* -------------------------------------------- */

/** The Magnitude so many steps past one named, held to the list's ends. */
export function magnitudeStep(magnitude, steps = 0) {
  const at = Math.max(0, MAGNITUDES.indexOf(String(magnitude ?? "").toLowerCase()));
  return MAGNITUDES[Math.max(0, Math.min(MAGNITUDES.length - 1, at + Math.round(Number(steps) || 0)))];
}

/** The Squares of a Sphere, its Target Square among them: `[row, column]` each. */
export function sphereSquares([row, column], magnitude = "standard") {
  const radius = SPHERE_RADIUS[magnitude] ?? SPHERE_RADIUS.standard;
  const squares = [];
  for (let i = row - radius; i <= row + radius; i++) for (let j = column - radius; j <= column + radius; j++) squares.push([i, j]);
  return squares;
}

/** The Squares a token occupies. */
export function tokenSquares(token, grid = token?.parent?.grid?.size) {
  if (!token || !(grid > 0)) return [];
  // A hair of tolerance: a token a pixel over a line does not stand on the next Square.
  const first = value => Math.floor((value / grid) + 0.01);
  const last = (value, size) => Math.ceil(((value / grid) + size) - 0.01) - 1;
  const squares = [];
  for (let i = first(token.y); i <= last(token.y, token.height ?? 1); i++) {
    for (let j = first(token.x); j <= last(token.x, token.width ?? 1); j++) squares.push([i, j]);
  }
  return squares;
}

/**
 * The Target Square of what is centred on a token: its middle one. "If they must initiate an AoE with the central or Target Square on
 * themselves, they can use any Square they occupy" - the middle of a larger one, picked for them (my reading).
 */
export function middleSquare(token, grid = token?.parent?.grid?.size) {
  const squares = tokenSquares(token, grid);
  return squares[Math.floor(squares.length / 2) - (((token?.width ?? 1) % 2) ? 0 : Math.floor((token?.width ?? 1) / 2))] ?? squares[0] ?? null;
}

/** How far a Square is from the nearest of a token's: 0 on it. */
export function squaresFrom(token, [row, column], grid = token?.parent?.grid?.size) {
  return Math.min(...tokenSquares(token, grid).map(([i, j]) => Math.max(Math.abs(i - row), Math.abs(j - column))));
}

/* -------------------------------------------- */
/*  What a zone does to whoever is in it        */
/* -------------------------------------------- */

/** Whether a zone reaches a rank of High Environment, from the one it was opened on - 0 the ground. */
export function zoneReachesRank(zone, rank = 0) {
  const own = Number(zone?.rank) || 0;
  if (own === rank) return true;
  if ((own === DEEP_SPACE) || (rank === DEEP_SPACE)) return false;
  return Math.abs(own - rank) <= (RANK_REACH[zone?.magnitude] ?? 0);
}

/**
 * The Qualities these Squares have from the zones over them, and whether one applied alone ("remove all other Environmental Qualities" -
 * Glass, Metallic) covers them all, so nothing else put there stays. "ANY of the Squares they occupy": each Square asked for itself.
 *
 * @param {object[]} zones      the zones' flags
 * @param {Array} squares       the Squares stood on
 * @param {object} who          their rank of High Environment, their uuid, and `alone(id)`: whether a Quality is applied alone
 */
export function zoneQualities(zones, squares, { rank = 0, uuid = "", alone = () => false } = {}) {
  const reaching = zones.filter(zone => zone?.quality && zoneReachesRank(zone, rank)).sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0))
    .map(zone => ({ ...zone, has: new Set((zone.squares ?? []).map(String)) }));
  const found = new Set();
  let swept = squares.length > 0;
  for (const square of squares) {
    let here = [];
    let cleared = false;
    for (const zone of reaching) {
      if (!zone.has.has(String(square))) continue;
      if (alone(zone.quality)) {
        here = [];
        cleared = true;
      }
      here.push(zone);
    }
    swept &&= cleared;
    // "You are unaffected by the effects of your chosen Environmental Quality" - Environment Shift's user.
    for (const zone of here) if (!uuid || !(zone.spares ?? []).includes(uuid)) found.add(zone.quality);
  }
  return { qualities: [...found], alone: swept };
}

/* -------------------------------------------- */
/*  On the map                                  */
/* -------------------------------------------- */

export function zoneOf(region) {
  return region?.flags?.[SCOPE]?.zone ?? null;
}

/** Whether zones can be drawn on a scene: Regions shown to everyone (v14), on a square grid. */
function drawable(scene) {
  return Boolean(scene?.regions) && (Number(globalThis.game?.release?.generation) >= 14)
    && (scene.grid?.type === globalThis.CONST?.GRID_TYPES?.SQUARE);
}

/**
 * An actor's token: on the Combat's scene, the active one, or the one looked at. The same on every client, so that each works out the same
 * character.
 */
export function zoneToken(actor) {
  if (!actor || !globalThis.game?.scenes) return null;
  if (actor.token) return actor.token;
  const scenes = [globalThis.game.combat?.scene, globalThis.game.scenes.active, globalThis.canvas?.scene].filter(Boolean);
  for (const scene of new Set(scenes)) {
    const token = Array.from(scene.tokens ?? []).find(each => each.actorLink && (each.actorId === actor.id));
    if (token) return token;
  }
  return null;
}

/** Whether a zone can be opened by, or at, this character: their token on a scene it can be drawn on. Their token then, or null. */
export function zonesOpen(actor) {
  const token = zoneToken(actor);
  return (token && drawable(token.parent)) ? token : null;
}

/** The Qualities a character's Square has from the zones it is in (environments.mjs `qualitiesOf`). */
export function zoneQualitiesOf(system, getTrait) {
  const actor = system?.parent;
  const token = zoneToken(actor);
  const zones = Array.from(token?.parent?.regions ?? []).map(zoneOf).filter(Boolean);
  if (!zones.length) return { qualities: [], alone: false };
  return zoneQualities(zones, tokenSquares(token), { rank: Number(system.battlefield?.highEnvironment) || 0, uuid: actor.uuid,
    alone: id => getTrait?.(id)?.appliedAlone === true });
}

/** The zones a character stands in, as Regions - each with its Quality and whose it is, for the sheet. */
export function zonesAt(actor) {
  const token = zoneToken(actor);
  const here = new Set(tokenSquares(token).map(String));
  const rank = Number(actor?.system?.battlefield?.highEnvironment) || 0;
  return Array.from(token?.parent?.regions ?? []).filter(region => {
    const zone = zoneOf(region);
    // Not one that puts no Quality on them - a Protective Bubble's, drawn alone.
    return zone?.quality && zoneReachesRank(zone, rank) && (zone.squares ?? []).some(square => here.has(String(square)));
  });
}

/** Everyone whose token stands in these Squares. */
export function actorsIn(scene, squares, { rank = 0, magnitude = "standard" } = {}) {
  const has = new Set(squares.map(String));
  // A Feature's token is no one (feature-tokens.mjs).
  const caught = Array.from(scene?.tokens ?? []).filter(token => token.actor && (token.actor.type !== "feature") && tokenSquares(token).some(square => has.has(String(square)))
    && zoneReachesRank({ rank, magnitude }, Number(token.actor.system?.battlefield?.highEnvironment) || 0)).map(token => token.actor);
  return [...new Map(caught.map(actor => [actor.uuid, actor])).values()];
}

/**
 * Open a zone. One of the same owner and the same effect (`source`) there already gives way to it, unless `several`.
 *
 * @param {Actor} owner       whose it is, and whose turns its clock counts
 * @param {object} zone       quality, magnitude, squares, source; `spares` (uuids it does nothing to); `rank`, the owner's by default; `color`;
 *                            `follows`, the uuid of whose token it moves with (zonesFollow)
 * @param {object} [clock]    durations.mjs `lasting`'s edge, next and extra; none, till the Combat Encounter ends
 * @returns {Promise<string|null>} its Region's uuid
 */
export async function openZone(owner, zone, clock = null, { several = false } = {}) {
  const token = zonesOpen(owner);
  if (!token || !zone?.squares?.length) return null;
  const scene = token.parent;
  if (!several) {
    for (const region of Array.from(scene.regions)) {
      const held = zoneOf(region);
      if ((held?.owner === owner.uuid) && (held.source === zone.source)) await closeZone(region.uuid);
    }
  }
  const flag = { quality: zone.quality, magnitude: zone.magnitude ?? "", squares: zone.squares.map(square => [...square]), source: zone.source ?? "",
    owner: owner.uuid, spares: [...(zone.spares ?? [])], rank: zone.rank ?? (Number(owner.system?.battlefield?.highEnvironment) || 0),
    ...(zone.follows ? { follows: zone.follows } : {}),
    at: Date.now(), encounter: globalThis.game.combat?.started ? globalThis.game.combat.id : "" };
  const _id = foundry.utils.randomID();
  const data = { _id, name: `${zone.name ?? zone.quality}${zone.source ? ` - ${zone.source}` : ""}`, color: zone.color ?? await colourOf(zone.quality),
    shapes: [{ type: "grid", offsets: flag.squares.map(([i, j]) => ({ i, j })) }],
    visibility: globalThis.CONST.REGION_VISIBILITY.ALWAYS, highlightMode: "coverage", displayMeasurements: false,
    flags: { [SCOPE]: { zone: flag } } };
  const uuid = `${scene.uuid}.Region.${_id}`;
  if (!await (await import("./chat.mjs")).requestZone({ op: "open", sceneId: scene.id, data })) return null;
  if (clock?.edge) {
    const { KINDS, lasting } = await import("./durations.mjs");
    await lasting(owner, { kind: KINDS.ZONE, key: uuid, edge: clock.edge, next: clock.next ?? false, extra: clock.extra ?? 0, source: zone.source ?? "" });
  }
  return uuid;
}

/** Close one: its Region gone, whoever was in it without it, and its clock off whoever opened it. */
export async function closeZone(uuid) {
  const region = fromUuidSync(uuid ?? "", { strict: false });
  if (!zoneOf(region)) return false;
  const owner = fromUuidSync(zoneOf(region).owner ?? "", { strict: false });
  const held = owner?.system?.timed ?? [];
  const kept = held.filter(entry => !((entry.kind === "zone") && (entry.key === uuid)));
  if (owner?.isOwner && (kept.length < held.length)) await owner.update({ "system.timed": kept });
  return (await import("./chat.mjs")).requestZone({ op: "close", sceneId: region.parent.id, id: region.id });
}

/** What opens or closes a Region, on the client that may: the player's own where they can, the GM's where not (chat.mjs requestZone). */
export async function applyZone({ op, sceneId, data, id }) {
  const scene = globalThis.game.scenes.get(sceneId);
  if (!scene) return false;
  if (op === "open") {
    // Nothing but a zone is made for somebody else.
    if (!zoneOf(data) || scene.regions.get(data._id)) return false;
    await scene.createEmbeddedDocuments("Region", [data], { keepId: true });
    return true;
  }
  if (!zoneOf(scene.regions.get(id))) return false;
  await scene.deleteEmbeddedDocuments("Region", [id]);
  return true;
}

/** Whether this client may do it itself. */
export function mayApplyZone({ op, sceneId, id }) {
  if (globalThis.game.user.isGM) return true;
  if (op === "open") return globalThis.game.user.can?.("REGION_CREATE") && !globalThis.game.paused;
  return Boolean(globalThis.game.scenes.get(sceneId)?.regions.get(id)?.canUserModify(globalThis.game.user, "delete"));
}

/** The Combat Encounter over: every zone opened in it gone. */
export async function encounterZonesEnd(combatId) {
  for (const scene of globalThis.game?.scenes ?? []) {
    const ids = Array.from(scene.regions ?? []).filter(region => combatId && (zoneOf(region)?.encounter === combatId)).map(region => region.id);
    if (ids.length) await scene.deleteEmbeddedDocuments("Region", ids);
  }
}

/**
 * Pick a Square on the map, with the Squares round it shown as the cursor moves. The Square, or null where it is let go.
 *
 * @param {object} options   `magnitude`: the Sphere shown round it, or none, the Square alone; `allowed(square)`: what is wrong with one, said
 *                           and not taken; `warned(square)`: said, and taken
 */
export async function pickSquare({ label = "", quality = "", magnitude = "", allowed = null, warned = null } = {}) {
  const canvas = globalThis.canvas;
  if (!canvas?.ready || !drawable(canvas.scene)) return null;
  const size = canvas.grid.size;
  const across = magnitude ? ((2 * (SPHERE_RADIUS[magnitude] ?? 0)) + 1) : 1;
  const squareAt = shape => [Math.floor(shape.y / size), Math.floor(shape.x / size)];
  if (label) ui.notifications.info(`${label}: click its Square on the map. Escape lets it go.`);
  const placed = await canvas.regions.placeRegion({ name: label || "Square", color: await colourOf(quality),
    shapes: [{ type: "rectangle", x: size / 2, y: size / 2, width: across * size, height: across * size, anchorX: 0.5, anchorY: 0.5 }],
    visibility: globalThis.CONST.REGION_VISIBILITY.ALWAYS, highlightMode: "coverage" }, { create: false, allowRotation: false,
    ...(allowed ? { preConfirm: ({ document, shape }) => {
      const wrong = allowed(squareAt(shape ?? document.shapes[0]));
      if (wrong) ui.notifications.warn(wrong);
      return !wrong;
    } } : {}) });
  const shape = placed?.shapes?.[0];
  if (!shape) return null;
  const square = squareAt(shape);
  const said = warned?.(square);
  if (said) ui.notifications.warn(said);
  return square;
}

/** A Square of one Quality other than one's own, picked among the zones of it on the map - or null where it is let go. */
export async function pickSquareOf(actor, quality, name = quality) {
  const token = zonesOpen(actor);
  const has = new Set(Array.from(token?.parent?.regions ?? []).map(zoneOf).filter(zone => zone?.quality === quality)
    .flatMap(zone => zone.squares.map(String)));
  return pickSquare({ label: `${actor.name} - ${name}`, quality, allowed: at => has.has(String(at)) ? "" : `${actor.name}: that Square is not ${name}.` });
}

/** Their token put on a Square. */
export async function standOn(actor, [i, j]) {
  const token = zonesOpen(actor);
  const size = token?.parent.grid.size;
  if (token) await token.update({ x: j * size, y: i * size }, { animate: false });
}

/* -------------------------------------------- */
/*  Read again as anything moves                */
/* -------------------------------------------- */

/** What each character's zones last gave them, so only one it changes for is worked out again. */
const lastRead = new WeakMap();

/** Everyone on a scene whose zones are not what they were: worked out again, their sheet with them. */
export function zonesRefresh(scene, getTrait) {
  if (!scene) return;
  for (const actor of new Set(Array.from(scene.tokens ?? []).map(token => token.actor).filter(actor => actor && (actor.type !== "feature")))) {
    const { qualities, alone } = zoneQualitiesOf(actor.system, getTrait);
    const now = `${[...qualities].sort().join()}${alone ? "!" : ""}${airtightOver(actor) ? "~" : ""}`;
    if ((lastRead.get(actor) ?? "") === now) continue;
    lastRead.set(actor, now);
    actor.reset();
    if (actor.sheet?.rendered) actor.sheet.render();
  }
}

/** The zones that move with a token (`follows` - a Protective Bubble's Sphere): round it again, where it stands now. By the GM's client alone. */
export async function zonesFollow(token) {
  if (globalThis.game.users?.activeGM !== globalThis.game.user) return;
  const mine = Array.from(token?.parent?.regions ?? []).filter(region => zoneOf(region)?.follows && (zoneOf(region).follows === token.actor?.uuid));
  for (const region of mine) {
    const squares = sphereSquares(middleSquare(token), zoneOf(region).magnitude);
    await region.update({ shapes: [{ type: "grid", offsets: squares.map(([i, j]) => ({ i, j })) }], [`flags.${SCOPE}.zone.squares`]: squares });
  }
}

export function registerZoneHooks(getTrait) {
  const refresh = scene => zonesRefresh(scene, getTrait);
  for (const hook of ["createRegion", "updateRegion", "deleteRegion"]) Hooks.on(hook, region => { if (zoneOf(region)) refresh(region.parent); });
  for (const hook of ["createToken", "deleteToken"]) Hooks.on(hook, token => refresh(token.parent));
  Hooks.on("updateToken", (token, changes) => {
    if (!["x", "y", "width", "height"].some(key => key in (changes ?? {}))) return;
    refresh(token.parent);
    zonesFollow(token);
  });
  Hooks.on("canvasReady", () => { for (const scene of globalThis.game.scenes) if (Array.from(scene.regions ?? []).some(zoneOf)) refresh(scene); });
}
