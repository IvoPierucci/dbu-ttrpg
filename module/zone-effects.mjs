/**
 * What a zone on the map (zones.mjs) looks like: smoke over the Obscured, flames over the Aflame. Foundry v14's own particles, with textures
 * painted here, so no image and no module comes with it. The Region under it still says which Squares exactly.
 *
 * Drawn by each client for the scene it is looking at; nothing of it is saved. Which effect a Quality has is its file's `zoneEffect`, one of
 * EFFECTS; its colour, where the effect has none of its own, the file's `zoneColor`.
 */

import { zoneOf } from "./zones.mjs";

const SCOPE = "dbu-ttrpg";
export const SETTING = "zoneEffects";

/**
 * Each effect's layers. Sizes and speeds in Squares, so a scene's grid size changes nothing of how it looks.
 *
 *   texture   painted below, or a Foundry file
 *   density   how many at once for each Square; `least` at the least, however small the zone
 *   across    how wide one is, [least, most] - held to the zone's own width, so one Square's smoke stays about it
 */
export const EFFECTS = Object.freeze({
  smoke: [
    { texture: "puff", density: 2.2, least: 12, across: [1.5, 2.6], lifetime: [5000, 9000], alpha: [0.75, 1], rise: [-0.07, 0.03], sway: 0.05, spin: 10,
      tint: 0xFFFFFF }
  ],
  fumes: [
    { texture: "puff", density: 1.6, least: 9, across: [0.8, 1.8], lifetime: [3000, 5500], alpha: [0.5, 0.8], rise: [-0.1, 0], sway: 0.05, spin: 14 }
  ],
  fire: [
    { texture: "puff", density: 5, least: 18, across: [0.3, 0.75], lifetime: [600, 1300], alpha: [0.45, 0.8], rise: [-0.75, -0.3], sway: 0.12, spin: 30,
      glow: true, tint: [0xFFD060, 0xFF8A20, 0xC02808] },
    { texture: "dot", density: 1, least: 4, across: [0.05, 0.11], lifetime: [900, 1800], alpha: [0.7, 1], rise: [-1.1, -0.5], sway: 0.3, spin: 0,
      glow: true, tint: 0xFFC860 }
  ],
  frost: [
    { texture: "puff", density: 0.4, least: 5, across: [1.2, 2.4], lifetime: [5000, 8000], alpha: [0.15, 0.3], rise: [-0.03, 0.03], sway: 0.04, spin: 5,
      tint: 0xDDF4FF },
    { texture: "ui/particles/snow.png", pixels: 64, density: 1.6, least: 6, across: [0.12, 0.26], lifetime: [2200, 4200], alpha: [0.6, 1], rise: [0.08, 0.25],
      sway: 0.15, spin: 40, tint: 0xFFFFFF }
  ],
  // Short and few: a flicker of it, not a flash - and none for whoever set Foundry's photosensitive mode (effectLayers).
  sparks: [
    { texture: "bolt", density: 0.45, least: 2, across: [0.6, 1.1], lifetime: [220, 420], alpha: [0.6, 0.95], rise: [0, 0], sway: 0, spin: 0, glow: true,
      flicker: true, turn: true },
    { texture: "dot", density: 0.8, least: 3, across: [0.05, 0.1], lifetime: [400, 900], alpha: [0.6, 1], rise: [-0.4, 0.4], sway: 0.4, spin: 0, glow: true }
  ]
});

/** How wide a painted texture is, in pixels. */
const PIXELS = 128;

/** How many particles a zone has at the most, whatever its size. */
const MOST = 240;

/** The box round a list of Squares, `[row, column]` each, in Squares. */
export function boxOf(squares) {
  const rows = squares.map(([i]) => i), columns = squares.map(([, j]) => j);
  const x = Math.min(...columns), y = Math.min(...rows);
  return { x, y, width: Math.max(...columns) - x + 1, height: Math.max(...rows) - y + 1 };
}

/**
 * An effect's layers worked out for one zone, in pixels: how many particles, where they start, how large and how fast.
 *
 * @param {string} effect    one of EFFECTS
 * @param {number[][]} squares
 * @param {number} grid      pixels a Square
 * @param {object} [options]  `colour`, for a layer with none of its own; `calm`, no flicker; `share`, how many of them, 1 all
 */
export function effectLayers(effect, squares, grid, { colour = 0xFFFFFF, calm = false, share = 1 } = {}) {
  if (!squares?.length || !(grid > 0)) return [];
  const box = boxOf(squares);
  const side = Math.min(box.width, box.height);
  return (EFFECTS[effect] ?? []).filter(layer => !(calm && layer.flicker)).map(layer => {
    // Past the most of them, each larger instead: a wide cloud has no holes.
    const larger = (layer.pixels || (layer.across[1] < 1)) ? 1 : Math.max(1, (squares.length * layer.density) / MOST);
    const across = layer.across.map(size => Math.min(size * larger, side));
    // Started so far in that most of one stays over the zone's own Squares.
    const inset = Math.min(side * 0.45, across[1] * 0.28);
    return { texture: layer.texture, pixels: layer.pixels ?? PIXELS, glow: layer.glow === true, turn: layer.turn === true,
      count: Math.max(1, Math.round(Math.min(MOST, Math.max(layer.least, squares.length * layer.density)) * share)),
      area: { x: (box.x + inset) * grid, y: (box.y + inset) * grid, width: (box.width - (2 * inset)) * grid, height: (box.height - (2 * inset)) * grid },
      scale: across.map(size => (size * grid) / (layer.pixels ?? PIXELS)), lifetime: layer.lifetime, alpha: layer.alpha, spin: layer.spin,
      velocity: { x: [-layer.sway * grid, layer.sway * grid], y: layer.rise.map(speed => speed * grid) }, tint: layer.tint ?? colour };
  });
}

/* -------------------------------------------- */
/*  Textures                                    */
/* -------------------------------------------- */

const painted = new Map();

/** A texture painted once and kept: a lumpy puff, a soft dot or a jagged bolt, white for a tint to colour. Three of each, so no two look alike. */
function texturesOf(name) {
  if (name.includes("/")) return [name];
  if (painted.has(name)) return painted.get(name);
  const made = [0, 1, 2].map(() => {
    const sheet = document.createElement("canvas");
    sheet.width = sheet.height = PIXELS;
    const pen = sheet.getContext("2d");
    const blob = (x, y, radius, strength, shade = 255) => {
      const fade = pen.createRadialGradient(x, y, 0, x, y, radius);
      fade.addColorStop(0, `rgba(${shade},${shade},${shade},${strength})`);
      fade.addColorStop(0.5, `rgba(${shade},${shade},${shade},${strength * 0.45})`);
      fade.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
      pen.fillStyle = fade;
      pen.fillRect(0, 0, PIXELS, PIXELS);
    };
    const middle = PIXELS / 2;
    if (name === "dot") blob(middle, middle, middle, 1);
    else if (name === "bolt") {
      const points = [];
      for (let step = 0; step <= 6; step++) points.push([8 + (step * (PIXELS - 16) / 6), middle + ((step % 6) ? ((Math.random() - 0.5) * 60) : 0)]);
      for (const [width, strength] of [[12, 0.15], [6, 0.35], [2, 1]]) {
        pen.lineWidth = width;
        pen.strokeStyle = `rgba(255,255,255,${strength})`;
        pen.lineJoin = pen.lineCap = "round";
        pen.beginPath();
        points.forEach(([x, y], at) => at ? pen.lineTo(x, y) : pen.moveTo(x, y));
        pen.stroke();
      }
    }
    else {
      blob(middle, middle, middle * 0.8, 0.4);
      for (let lump = 0; lump < 9; lump++) {
        const angle = Math.random() * Math.PI * 2, out = Math.random() * middle * 0.5;
        blob(middle + (Math.cos(angle) * out), middle + (Math.sin(angle) * out), middle * (0.25 + (Math.random() * 0.22)), 0.4,
          // Some lumps in shadow: it has a body, and is seen on a pale map and a dark one.
          130 + Math.floor(Math.random() * 126));
      }
    }
    return PIXI.Texture.from(sheet);
  });
  painted.set(name, made);
  return made;
}

/* -------------------------------------------- */
/*  On the map                                  */
/* -------------------------------------------- */

/** The generators running, by their Region's id. */
const running = new Map();

const wanted = () => globalThis.game?.settings?.get(SCOPE, SETTING) !== false;

/** A zone's effect begun, where its Quality has one and this client wants them. */
function begin(region, getTrait) {
  const zone = zoneOf(region);
  const Generator = globalThis.foundry?.canvas?.animation?.ParticleGenerator;
  if (!zone || !Generator || !wanted() || running.has(region.id) || !canvas.ready || (region.parent !== canvas.scene)) return;
  const file = getTrait(zone.quality);
  const colour = parseInt(file?.zoneColor, 16);
  const layers = effectLayers(String(file?.zoneEffect ?? ""), zone.squares, canvas.grid.size, { colour: Number.isFinite(colour) ? colour : 0xFFFFFF,
    calm: canvas.photosensitiveMode === true, share: (canvas.performance?.mode <= globalThis.CONST.CANVAS_PERFORMANCE_MODES.LOW) ? 0.5 : 1 });
  if (!layers.length) return;
  running.set(region.id, layers.map(layer => {
    const generator = new Generator({ mode: "effect", manual: false, count: layer.count, initial: 1,
      // As many a second as die in one, so it neither thins out nor comes in waves.
      spawnRate: Math.max(2, (layer.count * 2000) / (layer.lifetime[0] + layer.lifetime[1])),
      area: new PIXI.Rectangle(layer.area.x, layer.area.y, layer.area.width, layer.area.height), textures: texturesOf(layer.texture), particleAnchor: { x: 0.5, y: 0.5 },
      lifetime: layer.lifetime, fade: { in: 0.3, out: 0.45 }, alpha: layer.alpha, scale: layer.scale, velocity: layer.velocity,
      rotation: { spread: (layer.turn || layer.spin) ? Math.PI : 0, speed: layer.spin ? [-layer.spin, layer.spin] : 0 },
      tint: Array.isArray(layer.tint) ? { curve: layer.tint.map((value, at) => ({ time: at / (layer.tint.length - 1), value })) } : layer.tint,
      blend: layer.glow ? PIXI.BLEND_MODES.ADD : PIXI.BLEND_MODES.NORMAL });
    generator.start();
    return generator;
  }));
}

/** One ended: let fade, or gone at once. */
function end(id, { hard = false } = {}) {
  const generators = running.get(id) ?? [];
  running.delete(id);
  for (const generator of generators) {
    generator.stop({ hard });
    if (!hard) {
      fading.add(generator);
      setTimeout(() => { if (fading.delete(generator)) generator.stop({ hard: true }); }, FADES);
    }
  }
}

/** Those let fade, and for how long at the most: a canvas taken down takes them with it. */
const fading = new Set();
const FADES = 9000;

function endAll() {
  for (const id of [...running.keys()]) end(id, { hard: true });
  for (const generator of fading) generator.stop({ hard: true });
  fading.clear();
}

/** Every zone of the scene looked at: called again as the files are read (dbu-ttrpg.mjs), which the map may be up before. */
let beginAll = () => {};
export const zoneEffectsAgain = () => { if (globalThis.canvas?.ready) beginAll(); };

export function registerZoneEffects(getTrait) {
  beginAll = () => { for (const region of canvas.scene?.regions ?? []) begin(region, getTrait); };
  game.settings.register(SCOPE, SETTING, { name: "Zone effects", hint: "Smoke, flames and the like over the zones on the map. Off, their Squares are coloured alone.",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => { endAll(); zoneEffectsAgain(); } });
  Hooks.on("canvasReady", () => { endAll(); beginAll(); });
  Hooks.on("canvasTearDown", endAll);
  Hooks.on("createRegion", region => begin(region, getTrait));
  Hooks.on("updateRegion", region => { if (running.has(region.id)) { end(region.id); begin(region, getTrait); } });
  Hooks.on("deleteRegion", region => end(region.id));
}
