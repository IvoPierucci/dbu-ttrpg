/**
 * Every name the code uses is in reach where it is used: a variable of one function called from another passes a syntax check and only breaks as
 * it runs (found playing in the simulator, 2026-12-23: `T` of one closure read outside it, a Stress Test passed that entered nothing).
 * ESLint's `no-undef`, from the copy Foundry VTT brings; and a duplicated key or argument, an unreachable line.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2];
const APP = (process.env.FOUNDRY_APP || String.raw`C:\Program Files\Foundry Virtual Tabletop\resources\app`);
const { Linter } = createRequire(pathToFileURL(path.join(APP, "main.js")))("eslint-linter-browserify");

// Foundry's, the browser's.
const GLOBALS = ["foundry", "game", "canvas", "ui", "Hooks", "CONFIG", "CONST", "Actor", "Item", "ChatMessage", "Combat", "Combatant", "Roll", "Handlebars", "Token", "TokenDocument",
  "Folder", "Macro", "Scene", "RegionDocument", "PIXI", "fromUuid", "fromUuidSync", "getDocumentClass", "loadTemplates", "renderTemplate", "document", "window", "globalThis", "console", "setTimeout",
  "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "structuredClone", "fetch", "navigator", "Blob", "File", "FileReader", "FormData", "URL", "URLSearchParams", "CSS", "HTMLElement",
  "Element", "Node", "NodeFilter", "Event", "CustomEvent", "MutationObserver", "ResizeObserver", "IntersectionObserver", "getComputedStyle", "queueMicrotask", "performance", "localStorage", "location",
  "AbortController", "DOMParser", "TextEncoder", "TextDecoder", "btoa", "atob", "crypto", "process", "confirm", "innerWidth", "innerHeight", "Image", "HTMLInputElement", "DragEvent", "KeyboardEvent",
  "MouseEvent", "PointerEvent", "Application", "AudioHelper", "TextEditor", "Dialog", "Collection", "matchMedia"];

const files = [];
const walk = folder => { for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
  if (entry.isDirectory()) walk(path.join(folder, entry.name));
  else if (entry.name.endsWith(".mjs")) files.push(path.join(folder, entry.name));
} };
walk(path.join(ROOT, "module"));

const linter = new Linter({ configType: "flat" });
const config = [{ files: ["**/*.mjs"], languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: Object.fromEntries(GLOBALS.map(name => [name, "readonly"])) },
  linterOptions: { reportUnusedDisableDirectives: "off" },
  rules: { "no-undef": "error", "no-dupe-keys": "error", "no-dupe-args": "error", "no-unreachable": "error", "no-const-assign": "error", "no-dupe-else-if": "error", "no-redeclare": "error" } }];
let failed = 0;
for (const file of files) {
  for (const message of linter.verify(fs.readFileSync(file, "utf8"), config, { filename: path.basename(file) })) {
    failed++;
    console.log(`FAIL  ${path.relative(ROOT, file)}:${message.line} ${message.message} (${message.ruleId ?? "syntax"})`);
  }
}
console.log(failed ? `${failed} failing` : `ok    ${files.length} files: every name in reach, no duplicated key, nothing unreachable`);
process.exit(failed ? 1 : 0);
