/**
 * Features on the map (Battlefields, Battle Terrain; the user's, 2026-12-15).
 *
 * "Features are the buildings, plateaus, and unfortunately unattended trucks that litter the battlefield. Each Feature occupies a number
 * of Squares decided by your ARC in whatever shape they desire."
 *
 * One Actor, "Feature", in the Features folder - its sheet is the Feature's sheet - and every Feature on a map an unlinked token of it:
 * its Hardness Rank, Life Points and Feature Qualities on that token alone, so a Combat that raises a wall of Glass Soldiers adds nothing to
 * the Actors list. Its Squares are its token's: one rectangle each, a stranger shape several Features. Destroyed, its token is taken off.
 *
 * A player may not make or take off tokens, so what changes the map goes through the GM (`requestFeature`), as the zones do.
 */

import { featureQuality, hardnessValue, HARDNESS_RANKS } from "./features.mjs";
import { isCharacter } from "./actor-types.mjs";

const SCOPE = "dbu-ttrpg";
const CHANNEL = `system.${SCOPE}`;

/** The folder its one Actor is kept in, and that Actor's name. */
export const FEATURE_FOLDER = "Features";
export const FEATURE_BASE = "Feature";
export const FEATURE_IMG = "icons/svg/ruins.svg";

/** Whether an Actor - or what a token stands for - is a Feature. */
export function isFeature(actor) {
  return actor?.type === "feature";
}

/** Whether a token is a Feature's. */
export function isFeatureToken(token) {
  const document = token?.document ?? token;
  return isFeature(document?.actor) || (document?.flags?.[SCOPE]?.feature === true);
}

/* -------------------------------------------- */
/*  What a Feature is                           */
/* -------------------------------------------- */

/**
 * What is worked out of what a Feature keeps.
 *
 * "Each Feature's Life Points are equal to their Hardness Rank." Resilient: "Double the Life Points of this Feature." Glass: "This
 * Feature is encased in glass, increasing its Hardness Rank by 1" - so its Life Points with it, and held at 5, the last Hardness Rank there
 * is (my reading). Over all of it, what World Forging's reinforcement added.
 */
export function featureReading(system) {
  const qualities = [...new Set(system?.qualities ?? [])];
  const baseRank = Math.min(5, Math.max(0, Math.floor(Number(system?.rank) || 0)));
  const glass = qualities.includes("glass");
  const resilient = qualities.includes("resilient");
  const rank = Math.min(5, baseRank + (glass ? 1 : 0));
  const extra = Math.max(0, Math.floor(Number(system?.extraLife) || 0));
  const lifeMax = (rank * (resilient ? 2 : 1)) + extra;
  const entry = HARDNESS_RANKS.find(each => each.rank === rank) ?? HARDNESS_RANKS[0];
  return { baseRank, rank, glass, resilient, extra, lifeMax, qualities, material: entry.material, rankText: entry.text,
    // "Features cannot have a Hardness value of 0, but the Squares themselves can." Warned, never refused.
    warning: (rank === 0) ? "Features cannot have a Hardness value of 0, but the Squares themselves can." : "",
    workings: [`Hardness Rank ${baseRank}`, glass ? (baseRank < 5 ? "+1 Glass" : "Glass (held at 5)") : "",
      resilient ? "x2 Resilient" : "", extra ? `+${extra} more` : ""].filter(Boolean).join(" ") };
}

/**
 * Its Feature Qualities with others given it. "If this Feature Quality is applied through an effect, remove all other Feature Qualities on
 * this Feature" - Glass and Metallic, given by an effect, take the place of every other; what comes with them in the same effect stays
 * (Glassification's "Glass and Reflective").
 */
export function withQualities(current, added, { byEffect = true } = {}) {
  const adding = [...new Set(added ?? [])].filter(key => featureQuality(key));
  const clearing = byEffect && adding.some(key => ["glass", "metallic"].includes(key));
  return [...new Set([...(clearing ? [] : (current ?? [])), ...adding])];
}

/**
 * "When anything collides with a Feature, it takes Collision Damage. However, the Damage inflicted is equal to 1/2 (rounded up) of the Tier
 * of Power of the Character whose Maneuver or Effect caused the Collision."
 */
export function collisionDamageToFeature(tierOfPower) {
  return Math.ceil(Math.max(1, Number(tierOfPower) || 1) / 2);
}

/**
 * "If a Feature collides with another Feature, compare their Hardness Rank. The Feature with the lower Hardness Rank is destroyed." Which
 * of the two: "a", "b", or "" where their Ranks are the same - neither is lower, so neither (my reading).
 */
export function featureOnFeature(a, b) {
  const one = featureReading(a).rank;
  const two = featureReading(b).rank;
  return (one === two) ? "" : ((one < two) ? "a" : "b");
}

/** What a new Feature keeps: its Life Points full. */
export function featureSystem({ rank = 1, qualities = [], material = "", extraLife = 0, floating = false, creator = "", source = "",
  encounter = "", card = "" } = {}) {
  const system = { rank: Math.min(5, Math.max(0, Math.floor(Number(rank) || 0))), qualities: [...new Set(qualities)], material,
    extraLife: Math.max(0, Number(extraLife) || 0), floating: Boolean(floating), creator, source, encounter, card };
  return { ...system, life: { value: featureReading(system).lifeMax } };
}

/** A name for one: its material, else its Hardness Rank's, and what made it. */
function featureName(system, source = "") {
  const reading = featureReading(system);
  const what = system.material || reading.material.split(",")[0];
  return `${what.charAt(0).toUpperCase()}${what.slice(1)}${source ? ` (${source})` : ""}`;
}

/* -------------------------------------------- */
/*  Its one Actor                               */
/* -------------------------------------------- */

/** The Actor every Feature is a token of, or null. */
export function baseFeature() {
  return Array.from(globalThis.game?.actors ?? []).find(actor => isFeature(actor) && actor.getFlag(SCOPE, "featureBase")) ?? null;
}

/** That Actor, made the first time it is needed - by a GM, in the Features folder. Everyone may see a Feature's sheet. */
export async function ensureBaseFeature() {
  const held = baseFeature();
  if (held || !game.user.isGM) return held;
  const folder = game.folders.find(each => (each.type === "Actor") && (each.name === FEATURE_FOLDER))
    ?? await Folder.create({ name: FEATURE_FOLDER, type: "Actor" });
  return Actor.create({ name: FEATURE_BASE, type: "feature", img: FEATURE_IMG, folder: folder.id,
    ownership: { default: globalThis.CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }, flags: { [SCOPE]: { featureBase: true } },
    system: featureSystem({ rank: 1 }),
    prototypeToken: prototypeOf() });
}

/** A Feature's token, as made: unlinked, no vision, never turning, its Life Points the bar shown. */
function prototypeOf() {
  return { actorLink: false, name: FEATURE_BASE, texture: { src: FEATURE_IMG }, lockRotation: true, sight: { enabled: false },
    displayName: globalThis.CONST.TOKEN_DISPLAY_MODES.HOVER,
    displayBars: globalThis.CONST.TOKEN_DISPLAY_MODES.HOVER, bar1: { attribute: "life" }, bar2: { attribute: null } };
}

/**
 * The token of one Feature: the Actor's prototype, at its place, its own Feature kept in its delta. Whoever plays the character who made
 * it owns it, as the GM does.
 */
export function featureTokenData(base, { x = 0, y = 0, width = 1, height = 1, system = {}, name = "", owners = [] } = {}) {
  const made = featureSystem(system);
  const ownership = owners.length ? { ...(base?.ownership ?? { default: globalThis.CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }),
    ...Object.fromEntries(owners.map(id => [id, globalThis.CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER])) } : null;
  const label = name || featureName(made, made.source);
  return foundry.utils.mergeObject(prototypeOf(), {
    actorId: base?.id ?? null, name: label, x, y, width: Math.max(1, Math.floor(Number(width) || 1)),
    height: Math.max(1, Math.floor(Number(height) || 1)), texture: { src: made.qualities.includes("glass") ? "icons/svg/ice-shield.svg" : FEATURE_IMG },
    flags: { [SCOPE]: { feature: true } },
    delta: { name: label, system: made, ...(ownership ? { ownership } : {}) }
  });
}

/** The users who play a character, by its uuid - who own what it makes. */
function ownersOf(creatorUuid) {
  const creator = creatorUuid ? fromUuidSync(creatorUuid, { strict: false }) : null;
  if (!creator) return [];
  return Array.from(game.users ?? []).filter(user => !user.isGM && creator.testUserPermission?.(user, "OWNER")).map(user => user.id);
}

/* -------------------------------------------- */
/*  Through the GM                              */
/* -------------------------------------------- */

/** Make, change or take off Features: here where this client may, through the GM where not. */
export async function requestFeature(request) {
  if (mayApplyFeature(request)) return applyFeature(request);
  if (!game.users.activeGM) {
    ui.notifications.warn("Features on the map need a GM connected.");
    return false;
  }
  game.socket.emit(CHANNEL, { type: "feature", request });
  return true;
}

/** Whether this client may do it itself: a GM always; an owner may change their own Feature, never make or take one off. */
export function mayApplyFeature({ op, sceneId, id }) {
  if (game.user.isGM) return true;
  if (!["update", "move"].includes(op)) return false;
  return Boolean(game.scenes.get(sceneId)?.tokens.get(id)?.actor?.isOwner);
}

/** On the client that may: the tokens made, changed or taken off - a Feature's alone. */
export async function applyFeature({ op, sceneId, tokens = [], id = "", ids = [], changes = {}, x = 0, y = 0 }) {
  const scene = game.scenes.get(sceneId);
  if (!scene) return false;
  if (op === "create") {
    const base = await ensureBaseFeature();
    if (!base) return false;
    const data = tokens.map(each => featureTokenData(base, { ...each, owners: ownersOf(each.system?.creator) }));
    return Boolean((await scene.createEmbeddedDocuments("Token", data)).length);
  }
  if (op === "update") {
    const token = scene.tokens.get(id);
    if (!isFeatureToken(token) || !token.actor) return false;
    await token.actor.update(changes);
    return true;
  }
  if (op === "move") {
    const token = scene.tokens.get(id);
    if (!isFeatureToken(token)) return false;
    await token.update({ x, y }, { animate: false });
    return true;
  }
  if (op === "delete") {
    const gone = [id, ...ids].filter(each => isFeatureToken(scene.tokens.get(each)));
    if (gone.length) await scene.deleteEmbeddedDocuments("Token", gone);
    return Boolean(gone.length);
  }
  return false;
}

/* -------------------------------------------- */
/*  Made                                        */
/* -------------------------------------------- */

/**
 * Put Features on the map, each where its maker clicks - the token on the cursor till then; Escape lets the rest go. How many were put.
 *
 * @param {Actor|null} maker     whose they are, or none (the ARC's)
 * @param {object} options       `count`; `rank`, `qualities`, `material`, `width`, `height`, `extraLife`, `floating`; `source`, what made them
 */
export async function placeFeature(maker, { count = 1, width = 1, height = 1, source = "", name = "", warned = null, ...made } = {}) {
  const canvas = globalThis.canvas;
  if (!canvas?.ready || !canvas.scene) {
    ui.notifications.warn("Features are put on a scene: open one first.");
    return 0;
  }
  const system = featureSystem({ ...made, source, creator: maker?.uuid ?? "", encounter: game.combat?.started ? game.combat.id : "" });
  const base = baseFeature();
  // The preview is this user's to move - Foundry places only tokens one owns; the token made is the GM's to build (`applyFeature`).
  const preview = Array.from({ length: Math.max(1, count) }, () => featureTokenData(base, { width, height, system, name,
    owners: game.user.isGM ? [] : [game.user.id] }));
  ui.notifications.info(`${source || "Feature"}: click where ${(count > 1) ? `each of the ${count}` : "it"} goes. Escape stops.`);
  let placed = [];
  try {
    // `warned(square)`: what is wrong with a Square, said - and the Feature put there all the same (warned, never refused).
    placed = await canvas.tokens.placeTokens(preview, { create: false, allowRotation: false, ...(warned ? { preConfirm: ({ document }) => {
      const size = canvas.grid.size;
      const said = warned([Math.floor((document.y + 1) / size), Math.floor((document.x + 1) / size)]);
      if (said) ui.notifications.warn(said);
      return true;
    } } : {}) });
  } catch (error) {
    console.warn("DBU TTRPG | Placing a Feature", error);
  }
  if (!placed?.length) return 0;
  const tokens = placed.map(token => ({ x: token.x, y: token.y, width: token.width, height: token.height, system, name }));
  await requestFeature({ op: "create", sceneId: canvas.scene.id, tokens });
  return tokens.length;
}

/** The Features one card made, on every scene. */
export function featuresOfCard(card) {
  if (!card) return [];
  return Array.from(game.scenes ?? []).flatMap(scene => Array.from(scene.tokens ?? [])
    .filter(token => isFeatureToken(token) && (token.actor?.system?.card === card)));
}

/** Life Points more for each Feature a card made - its most with them (World Forging's reinforcement). */
export async function reinforceCard(card, more) {
  for (const token of featuresOfCard(card)) {
    const system = token.actor.system;
    await requestFeature({ op: "update", sceneId: token.parent.id, id: token.id, changes: {
      "system.extraLife": (Number(system.extraLife) || 0) + more, "system.life.value": (Number(system.life.value) || 0) + more } });
  }
}

/**
 * A Feature carried - Terrain Lift's - put down: the token it was moved to where its holder clicks, or, a Square lifted, a Feature of
 * that Hardness Rank made there ("it is now a Feature of the same Hardness Rank that occupies 1 Square"). Whether it was put down.
 */
export async function placeCarried(actor, held) {
  const token = held?.tokenUuid ? fromUuidSync(held.tokenUuid, { strict: false }) : null;
  if (!token) return Boolean(await placeFeature(actor, { rank: held?.rank ?? 1, source: "Terrain Lift" }));
  const canvas = globalThis.canvas;
  if (!canvas?.ready || (canvas.scene?.id !== token.parent.id)) return false;
  ui.notifications.info(`${token.name}: click where it is put down. Escape keeps holding it.`);
  const placed = await canvas.tokens.placeTokens([{ ...token.toObject(), _id: null }], { create: false, allowRotation: false }).catch(() => []);
  if (!placed?.length) return false;
  await requestFeature({ op: "move", sceneId: token.parent.id, id: token.id, x: placed[0].x, y: placed[0].y });
  await requestFeature({ op: "update", sceneId: token.parent.id, id: token.id, changes: { "system.carriedBy": "" } });
  return true;
}

/** The Hardness Ranks a random one is drawn from: wood to reinforced metals - Katchin is no stray boulder, and sand is no Feature. */
export const RANDOM_RANKS = Object.freeze([1, 2, 3, 4]);

/**
 * The GM's: Features of their own making - Rank, Qualities, Squares and how many asked; put each where the GM clicks, or scattered at
 * random over the scene (the user's, 2026-12-17). At random, the Rank may be drawn for each, and the Squares be each one's largest.
 */
export async function askNewFeature() {
  const ranks = HARDNESS_RANKS.map(entry => `<option value="${entry.rank}" ${(entry.rank === 2) ? "selected" : ""}>${entry.rank} - `
    + `${foundry.utils.escapeHTML(entry.material)}</option>`).join("")
    + `<option value="random">Random (${RANDOM_RANKS[0]}-${RANDOM_RANKS.at(-1)}), each its own</option>`;
  const { FEATURE_QUALITIES } = await import("./features.mjs");
  const qualities = FEATURE_QUALITIES.map(quality => `<label class="dbu-feature-pick" data-tooltip="${foundry.utils.escapeHTML(quality.text)}">`
    + `<input type="checkbox" name="q-${quality.key}"/> ${quality.name}</label>`).join("");
  const asked = await foundry.applications.api.DialogV2.input({
    window: { title: "New Feature" },
    classes: ["dbu-dialog", "dbu-feature-dialog"],
    content: `<div class="form-group"><label>Material</label><input type="text" name="material" placeholder="Wall, boulder, truck..."/></div>
      <div class="form-group"><label>Hardness Rank</label><select name="rank">${ranks}</select></div>
      <div class="form-group"><label>Squares</label><span class="dbu-feature-size"><input type="number" name="width" value="1" min="1" step="1"/>
        <span>×</span><input type="number" name="height" value="1" min="1" step="1"/></span></div>
      <div class="form-group"><label>How many</label><input type="number" name="count" value="1" min="1" step="1"/></div>
      <div class="form-group"><label>Where</label><select name="where"><option value="click">Where I click, one by one</option>
        <option value="random">At random on the map</option></select></div>
      <div class="form-group"><label data-tooltip="At random: each one from 1×1 up to the Squares above">Random size</label><input type="checkbox" name="randomSize"/></div>
      <div class="form-group"><label>Floating</label><input type="checkbox" name="floating"/></div>
      <fieldset class="dbu-feature-qualities"><legend>Feature Qualities</legend>${qualities}</fieldset>`
  });
  if (!asked) return 0;
  const made = { material: String(asked.material ?? "").trim(), floating: Boolean(asked.floating),
    qualities: FEATURE_QUALITIES.filter(quality => asked[`q-${quality.key}`]).map(quality => quality.key) };
  const width = Math.max(1, Math.floor(Number(asked.width) || 1));
  const height = Math.max(1, Math.floor(Number(asked.height) || 1));
  const randomRank = asked.rank === "random";
  if ((asked.where === "random") || randomRank || asked.randomSize) {
    return scatterFeatures({ ...made, randomRank, rank: Number(asked.rank) || 0, width, height, randomSize: Boolean(asked.randomSize),
      count: Math.min(SCATTER_MOST, Number(asked.count) || 1), atRandom: asked.where === "random" });
  }
  return placeFeature(null, { ...made, rank: Number(asked.rank) || 0, width, height, count: Math.min(20, Number(asked.count) || 1) });
}

/** The most Features scattered at once. */
export const SCATTER_MOST = 50;

/**
 * Where Features scattered at random go: for each size asked, a Square inside the scene where all it covers is free - no token on it,
 * no Feature scattered before it. Rows and columns counted as zones.mjs counts them. Fewer than asked when the scene is too full: each
 * found carries `index`, which of `sizes` it is.
 *
 * @param {object} area      `{ row, column, rows, columns }` - the scene's first Square and how many
 * @param {object[]} sizes   `{ width, height }` of each Feature
 * @param {Array} taken      `[row, column]` of the Squares already occupied
 * @param {Function} random  0 to 1, as Math.random
 */
export function scatterSquares(area, sizes, taken = [], random = Math.random) {
  const occupied = new Set(taken.map(String));
  const placed = [];
  for (const [index, { width = 1, height = 1 }] of sizes.entries()) {
    const free = [];
    for (let row = area.row; row <= area.row + area.rows - height; row++) {
      for (let column = area.column; column <= area.column + area.columns - width; column++) {
        let clear = true;
        for (let i = 0; clear && (i < height); i++) for (let j = 0; clear && (j < width); j++) if (occupied.has(String([row + i, column + j]))) clear = false;
        if (clear) free.push([row, column]);
      }
    }
    if (!free.length) continue;
    const [row, column] = free[Math.min(free.length - 1, Math.floor(random() * free.length))];
    for (let i = 0; i < height; i++) for (let j = 0; j < width; j++) occupied.add(String([row + i, column + j]));
    placed.push({ index, row, column, width, height });
  }
  return placed;
}

/** A whole number from 1 to `most`. */
const upTo = (most, random) => 1 + Math.min(most - 1, Math.floor(random() * most));

/**
 * The GM's New Feature with something left to chance: each Feature's Rank drawn when asked, its size drawn up to the Squares asked,
 * and - `atRandom` - its place too; otherwise each is put where the GM clicks, as any other. How many were put.
 */
export async function scatterFeatures({ count = 1, rank = 2, randomRank = false, width = 1, height = 1, randomSize = false, atRandom = true,
  random = Math.random, ...made } = {}) {
  const canvas = globalThis.canvas;
  if (!canvas?.ready || !canvas.scene) {
    ui.notifications.warn("Features are put on a scene: open one first.");
    return 0;
  }
  const encounter = game.combat?.started ? game.combat.id : "";
  const each = Array.from({ length: Math.max(1, count) }, () => ({
    width: randomSize ? upTo(width, random) : width, height: randomSize ? upTo(height, random) : height,
    rank: randomRank ? RANDOM_RANKS[upTo(RANDOM_RANKS.length, random) - 1] : rank }));
  if (!atRandom) {
    let put = 0;
    for (const one of each) {
      const done = await placeFeature(null, { ...made, ...one, count: 1 });
      if (!done) break;
      put += done;
    }
    return put;
  }
  const size = canvas.grid.size;
  const rect = canvas.dimensions.sceneRect;
  const area = { row: Math.ceil((rect.y - 0.5) / size), column: Math.ceil((rect.x - 0.5) / size) };
  area.rows = Math.floor((rect.y + rect.height + 0.5) / size) - area.row;
  area.columns = Math.floor((rect.x + rect.width + 0.5) / size) - area.column;
  const { tokenSquares } = await import("./zones.mjs");
  const taken = Array.from(canvas.scene.tokens).flatMap(token => tokenSquares(token));
  const spots = scatterSquares(area, each, taken, random);
  const tokens = spots.map(spot => ({ x: spot.column * size, y: spot.row * size, width: spot.width, height: spot.height, name: "",
    system: featureSystem({ ...made, rank: each[spot.index].rank, source: "", creator: "", encounter }) }));
  if (tokens.length < each.length) ui.notifications.warn(`Room on the scene for ${tokens.length} of the ${each.length} Features.`);
  if (!tokens.length) return 0;
  await requestFeature({ op: "create", sceneId: canvas.scene.id, tokens });
  ui.notifications.info(`${tokens.length} Feature${(tokens.length === 1) ? "" : "s"} scattered on the map.`);
  return tokens.length;
}

/**
 * Feature Qualities given by an effect to every Feature with a Square among these: Glass or Metallic taking the place of the others
 * (`withQualities`), and its Life Points as full as they were - one whole stays whole, one hit keeps what it lost. How many.
 */
export async function qualitiesInSquares(scene, squares, added) {
  const { tokenSquares } = await import("./zones.mjs");
  const has = new Set(squares.map(String));
  const hit = Array.from(scene?.tokens ?? []).filter(token => isFeatureToken(token) && token.actor
    && tokenSquares(token).some(square => has.has(String(square))));
  for (const token of hit) {
    const system = token.actor.system;
    const qualities = withQualities(system.qualities, added);
    const lost = Math.max(0, featureReading(system).lifeMax - (Number(system.life.value) || 0));
    const life = Math.max(0, featureReading({ ...system.toObject(), qualities }).lifeMax - lost);
    await requestFeature({ op: "update", sceneId: scene.id, id: token.id, changes: { "system.qualities": qualities, "system.life.value": life } });
  }
  return hit.length;
}

/* -------------------------------------------- */
/*  Hit, and destroyed                          */
/* -------------------------------------------- */

/**
 * The Features a character may have hit: those beside their token - a Square of it next to one of theirs - and those targeted. Nearest
 * first; the targeted before the rest.
 */
export function featuresBeside(actor) {
  const targeted = targetedFeatures();
  return [...targeted.filter(each => each.actor), ...tokensBeside(actor).filter(each => isFeatureToken(each) && each.actor && !targeted.includes(each))];
}

/** The tokens with a Square next to one of theirs, or on it. */
function tokensBeside(actor) {
  const token = actor?.token ?? Array.from(globalThis.canvas?.scene?.tokens ?? []).find(each => each.actorLink && (each.actorId === actor?.id));
  const size = token?.parent?.grid?.size;
  if (!token || !size) return [];
  const squares = token2squares(token, size);
  return Array.from(token.parent.tokens).filter(each => (each !== token)
    && token2squares(each, size).some(([i, j]) => squares.some(([a, b]) => Math.max(Math.abs(i - a), Math.abs(j - b)) <= 1)));
}

/** The Characters this one may be moved into, as featuresBeside has the Features: those targeted, then those beside them. Each once. */
export function charactersBeside(actor, user = game.user) {
  const found = [...Array.from(user?.targets ?? []).map(token => token.document), ...tokensBeside(actor)]
    .filter(each => each && !isFeatureToken(each)).map(each => each.actor).filter(each => isCharacter(each) && (each.uuid !== actor?.uuid));
  return [...new Map(found.map(each => [each.uuid, each])).values()];
}

/**
 * The Feature a target is behind, when the attack's AoE caught it: "Cover does not apply if the Attacking Maneuver has an Area of Effect
 * that includes the Feature as a target. This does not apply if the Feature is Resilient." Their Cover set from it ("Behind" one, its
 * `featureUuid`) and still at its Rank as it was caught - a Rank changed by hand since is Cover from something else. Its name, or "".
 */
export function coverCaughtBy(attack, target) {
  const cover = target?.system?.battlefield?.cover;
  if (!cover?.active || !cover.featureUuid) return "";
  const caught = (attack?.featuresCaught ?? []).find(entry => entry.uuid === cover.featureUuid);
  if (!caught || caught.resilient || (Number(caught.rank) !== Number(cover.rank))) return "";
  return caught.name;
}

/** The Squares a token stands on, as zones.mjs reads them - here without importing it. */
function token2squares(token, size) {
  const row = Math.floor((token.y + 0.5) / size);
  const column = Math.floor((token.x + 0.5) / size);
  return Array.from({ length: Math.max(1, Math.round(token.height)) }, (each, i) => Array.from({ length: Math.max(1, Math.round(token.width)) },
    (other, j) => [row + i, column + j])).flat();
}

/** The Feature tokens targeted now. */
export function targetedFeatures(user = game.user) {
  return Array.from(user?.targets ?? []).map(token => token.document).filter(isFeatureToken);
}

/**
 * Splintering: "If this Feature is destroyed, all Characters within a Minor Sphere AoE (centered on this Feature) receive Collision Damage
 * equal to its Hardness Value." The Squares one away from any of its own (my reading for a Feature of more than one Square), and the
 * Characters there - each with what it costs them, the Hardness Value scaling with their own base Tier of Power.
 */
export async function splinteredBy(token) {
  const reading = featureReading(token.actor?.system);
  if (!reading.qualities.includes("splintering")) return [];
  const { actorsIn, sphereSquares, tokenSquares } = await import("./zones.mjs");
  const squares = tokenSquares(token).flatMap(square => sphereSquares(square, "minor"));
  return actorsIn(token.parent, squares).filter(isCharacter)
    .map(actor => ({ uuid: actor.uuid, name: actor.name, damage: hardnessValue(reading.rank, actor.system.baseTierOfPower ?? 1) }));
}

/**
 * Damage dealt to a Feature: its Life Points less, and taken off the map at 0. What became of it, for the card that did it - its name,
 * what is left, whether it is destroyed, and who its Splintering catches.
 */
export async function damageFeature(token, amount) {
  const document = token?.document ?? token;
  if (!isFeatureToken(document) || !document.actor) return null;
  const before = Number(document.actor.system.life?.value) || 0;
  const left = Math.max(0, before - Math.max(0, Math.floor(Number(amount) || 0)));
  if (left > 0) {
    await requestFeature({ op: "update", sceneId: document.parent.id, id: document.id, changes: { "system.life.value": left } });
    return { name: document.name, left, destroyed: false, splinter: [] };
  }
  return { ...await destroyFeature(document), left: 0 };
}

/**
 * A Feature destroyed: its token taken off, and who its Splintering catches takes it - "receive Collision Damage", so as any Collision's
 * (chat.mjs collisionTaken: none Incorporeal, halved where something halves it, Majin Genes' Adaptation Point asked). Not a choice
 * anybody makes: a Feature Quality, as the Hardness Rank is.
 */
export async function destroyFeature(token) {
  const document = token?.document ?? token;
  const splinter = await splinteredBy(document);
  await requestFeature({ op: "delete", sceneId: document.parent.id, id: document.id });
  if (splinter.length) {
    const { collisionTaken } = await import("./chat.mjs");
    for (const each of splinter) {
      const actor = fromUuidSync(each.uuid, { strict: false });
      if (actor) each.said = await collisionTaken(actor, each.damage, `Collision Damage, ${document.name}'s Splintering`);
    }
  }
  return { name: document.name, destroyed: true, splinter };
}

/** What became of one, said in a line. */
export function featureOutcome(result) {
  if (!result) return "";
  if (!result.destroyed) return `${result.name}: ${result.left} Life Point${(result.left === 1) ? "" : "s"} left.`;
  // Taken, as destroyFeature does it - or only who and how much, where nothing took it.
  const splinter = !result.splinter?.length ? ""
    : result.splinter.every(each => each.said) ? ` Splintering: ${result.splinter.map(each => each.said).join(", ")}.`
    : ` Splintering - Collision Damage to ${result.splinter.map(each => `${each.name} (${each.damage})`).join(", ")}.`;
  return `${result.name} is destroyed.${splinter}`;
}

/**
 * An attack at Features' card (chat.mjs postFeatureAttack): its damage taken off the Features that were targeted, from a button for whoever
 * made it and the GM - once; then what became of each, said on the card.
 */
function renderFeatureHit(message, html) {
  const hit = message.getFlag(SCOPE, "featureHit");
  if (!hit?.features?.length) return;
  const content = html.querySelector(".message-content") ?? html;
  if (hit.applied) {
    const note = document.createElement("div");
    note.className = "dbu-settled-note";
    note.textContent = hit.said || "Applied.";
    content.append(note);
    return;
  }
  if (!game.user.isGM && !message.isAuthor) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dbu-use-button";
  button.textContent = `Apply ${hit.damage} to ${hit.features.map(each => each.name).join(", ")}`;
  button.addEventListener("click", async () => {
    button.disabled = true;
    const lines = [];
    for (const each of hit.features) {
      const token = fromUuidSync(each.uuid, { strict: false });
      lines.push(token ? featureOutcome(await damageFeature(token, hit.damage)) : `${each.name} is no longer on the map.`);
    }
    await message.setFlag(SCOPE, "featureHit", { ...hit, applied: true, said: lines.join(" ") });
  });
  content.append(button);
}

/* -------------------------------------------- */
/*  The Combat's                                */
/* -------------------------------------------- */

/** The Features made in one Combat Encounter, across the scenes. */
export function encounterFeatures(combatId) {
  if (!combatId) return [];
  return Array.from(game.scenes ?? []).flatMap(scene => Array.from(scene.tokens ?? [])
    .filter(token => isFeatureToken(token) && (token.actor?.system?.encounter === combatId)));
}

/** Take them off, scene by scene. */
export async function clearEncounterFeatures(combatId) {
  const tokens = encounterFeatures(combatId);
  const byScene = Map.groupBy(tokens, token => token.parent.id);
  for (const [sceneId, held] of byScene) await requestFeature({ op: "delete", sceneId, ids: held.map(token => token.id) });
  return tokens.length;
}

/** The end of an Encounter's card, for the GM: a button that takes the Features made in it off, while there are any. */
function renderEncounterEnd(message, html) {
  const moment = message.getFlag(SCOPE, "moment");
  if (!game.user.isGM || (moment?.moment !== "end-of-encounter") || !moment.combatId) return;
  const count = encounterFeatures(moment.combatId).length;
  if (!count) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dbu-use-button";
  button.textContent = `Remove this Encounter's Features (${count})`;
  button.dataset.tooltip = "The Features made during this Combat Encounter, taken off the map. Those put there by hand stay.";
  button.addEventListener("click", async () => {
    button.disabled = true;
    const gone = await clearEncounterFeatures(moment.combatId);
    ui.notifications.info(`${gone} Feature${(gone === 1) ? "" : "s"} taken off the map.`);
    button.remove();
  });
  (html.querySelector(".message-content") ?? html).append(button);
}

export function registerFeatureHooks() {
  // "Features" are not Characters: none ever takes a place in Initiative - a whole scene's tokens added to a Combat leave them out.
  Hooks.on("preCreateCombatant", combatant => {
    const token = combatant.token ?? game.scenes.get(combatant.sceneId)?.tokens.get(combatant.tokenId);
    if (isFeatureToken(token) || isFeature(combatant.actor)) return false;
  });
  Hooks.on("renderChatMessageHTML", renderEncounterEnd);
  Hooks.on("renderChatMessageHTML", renderFeatureHit);
  // The GM's button for a Feature of their own, with the token tools.
  Hooks.on("getSceneControlButtons", controls => {
    if (!game.user.isGM) return;
    const tokens = controls.tokens ?? controls.token;
    if (!tokens?.tools) return;
    tokens.tools.dbuFeature = { name: "dbuFeature", title: "New Feature", icon: "fa-solid fa-mountain", button: true,
      order: Object.keys(tokens.tools).length + 1, onChange: () => askNewFeature() };
  });
}
