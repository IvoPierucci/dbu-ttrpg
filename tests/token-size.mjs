/**
 * A character's token as big as its Size Category (the user's, 2026-12-01): module/token-size.mjs. The Squares from the Size page,
 * the shift that keeps a token's centre, and the hooks that keep tokens to it.
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const appUrl = p => pathToFileURL(path.join(APP, p)).href;
const modUrl = p => pathToFileURL(path.join(ROOT, "module", p)).href;

globalThis.CONST = {};
globalThis.foundry = {};
await import(appUrl("common/primitives/_module.mjs"));
globalThis.foundry.utils = { ...await import(appUrl("common/utils/_module.mjs")) };
globalThis.foundry.data = { ...await import(appUrl("common/data/_module.mjs")) };
globalThis.foundry.data.operators = { ForcedReplacement: { create: value => value } };
const { default: DataModel } = await import(appUrl("common/abstract/data.mjs"));
globalThis.foundry.abstract = { DataModel, TypeDataModel: DataModel };
globalThis.ui = { notifications: { warn: () => {}, error: () => {}, info: () => {} } };
globalThis.Handlebars = { escapeExpression: String };
globalThis.game = { combat: null, users: { activeGM: null } };
const ACTORS = new Map();
globalThis.fromUuidSync = uuid => ACTORS.get(uuid) ?? null;

const TRAITS = path.join(ROOT, "traits");
globalThis.foundry.utils.fetchJsonWithTimeout = async () => JSON.parse(fs.readFileSync(path.join(TRAITS, "index.json"), "utf8"));
globalThis.fetch = async url => {
  const file = path.join(TRAITS, String(url).replace("systems/dbu-ttrpg/traits/", ""));
  if (!fs.existsSync(file)) return { ok: false, status: 404, statusText: "missing" };
  return { ok: true, status: 200, text: async () => fs.readFileSync(file, "utf8") };
};

const S = await import(modUrl("token-size.mjs"));
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}`);
  if (!ok) console.log(`        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
};

check("each Size Category's Squares: one Square from Nano to Large, then 2x2, 4x4, 7x7",
  ["nano", "tiny", "small", "medium", "large", "enormous", "gigantic", "colossal"].map(key => S.footprintOf(key).width),
  [1, 1, 1, 1, 1, 2, 4, 7]);
check("an unknown Size is one Square", S.footprintOf("nonsense"), { width: 1, height: 1 });

const one = { id: "t", x: 500, y: 500, width: 1, height: 1 };
const grown = S.resizeOf(one, S.footprintOf("gigantic"));
check("1 -> 4x4 grows about its centre, a whole Square back", grown, { _id: "t", width: 4, height: 4, x: 400, y: 400 });
check("4x4 -> 1 comes back where it was", S.resizeOf({ ...one, ...grown, id: "t" }, S.footprintOf("medium")),
  { _id: "t", width: 1, height: 1, x: 500, y: 500 });
check("1 -> 2x2 stays at its corner, and back", [S.resizeOf(one, S.footprintOf("enormous")).x,
  S.resizeOf({ ...one, width: 2, height: 2 }, S.footprintOf("large")).x], [500, 500]);
check("gridless: exactly half", S.resizeOf(one, S.footprintOf("gigantic"), { size: 100, square: false }).x, 350);
check("already its Size: no update", S.resizeOf({ ...one, width: 7, height: 7 }, S.footprintOf("colossal")), null);

const src = read("module", "token-size.mjs");
check("the hooks are registered at init", /registerTokenSizeHooks\(\);/.test(read("module", "dbu-ttrpg.mjs")), true);
check("it reads the Size worked out, not the one chosen", /actor\.system\?\.size\?\.key/.test(src), true);
check("only the client that made the change, one at a time per actor",
  [/userId === game\.user\.id/.test(src), /queued\.get\(key\)/.test(src)], [true, true]);
check("only tokens still on their scene - stale dependents have no id", /scene\.tokens\?\.get\(token\.id\) !== token/.test(src), true);
check("Vehicles are left to vehicles.mjs", /SIZED_TYPES = new Set\(\["character", "minion", "adversary", "fusion"\]\)/.test(src), true);
check("no Transformation named", /oozaru|kaioken|ki-avatar/i.test(src.replace(/^ \*.*$/gm, "")), false);

console.log(failed ? `${failed} failing` : "all passing");
process.exit(failed ? 1 : 0);
