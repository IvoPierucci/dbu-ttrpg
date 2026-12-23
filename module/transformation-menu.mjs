/**
 * Add a Transformation (the owner's design, 2026-12-23): a small window in the shape of dbu-rpg.com's Transformation Catalog menu - its type, its
 * Race, its name, a column each, opened as the mouse goes over it; each column scrolls by itself. A name clicked is added there and then, and the
 * window stays for the next. A name typed leaves only the types and Races that have something of that name, and those names in them.
 *
 * Nothing is refused: one whose Racial Requirement the character does not meet is dimmed, its "!" red; its Prerequisite is on the "!" too.
 */

import { isAdversary } from "./actor-types.mjs";
import { racesOf } from "./fusion.mjs";
import { optionalRule } from "./optional-rules.mjs";
import { addTransformation, adversaryOnly, aspectId, fileOf, formTypeOf, kindOf, parseAspects, prerequisiteMet, racialRequirementOf, racialUnmet,
  transformationFiles, transformationItems } from "./transformations.mjs";

/** The first column: the site's sections, in its order. */
export const MENU_TYPES = Object.freeze([
  ["lesser", "Lesser Awakenings"], ["greater", "Greater Awakenings"], ["super", "Super Awakenings"],
  ["standard", "Standard Enhancements"], ["transcendent", "Transcendent Enhancements"],
  ["alternate", "Alternate Forms"], ["legendary", "Legendary Forms"], ["evolved", "Evolved Stages"]
]);

/** Where the window opens for the section of the sheet it is opened from. */
const FIRST_OF_KIND = Object.freeze({ awakening: "lesser", enhancement: "standard", form: "alternate", evolved: "evolved" });

/** How long the mouse rests on a type or a Race before it opens (ms): the ones crossed on the way to the next column do not. */
const HOVER = 110;

/** Which section of the menu a Transformation is listed under. */
export function menuType(file) {
  const kind = kindOf(file);
  if (kind === "awakening") {
    const own = String(file.subtype ?? "").trim().toLowerCase();
    return ["greater", "super"].includes(own) ? own : "lesser";
  }
  if (kind === "enhancement") return parseAspects(file.aspects).some(aspect => aspect.id === "transcendent") ? "transcendent" : "standard";
  if (kind === "form") return (formTypeOf(file) === "legendary") ? "legendary" : "alternate";
  return kind;
}

/**
 * The Race a Transformation is listed under, or "" for Any Race: its `menuRace:` where its file says one - the site's place for it, where that is not
 * its Racial Requirement -, or its Racial Requirement. An Evolved Stage has none of its own: its one Form's (Unique), or what its Prerequisites ask - a Race, a Factor of one, or a Transformation of one by its name.
 */
export function menuRace(file, files = transformationFiles()) {
  const said = String(file?.menuRace ?? "").trim() || racialRequirementOf(file);
  const any = /^any\b/i;
  if (said || (kindOf(file) !== "evolved")) return any.test(said) ? "" : said;
  const raceOf = name => {
    const named = files.find(each => (each !== file) && (kindOf(each) !== "evolved") && (aspectId(each.name) === aspectId(name)));
    return named ? menuRace(named, files) : "";
  };
  const unique = /^unique\s*\((.+)\)$/i.exec(String(file.evolvedType ?? "").trim())?.[1];
  if (unique) return raceOf(unique);
  const races = [...new Set(files.map(each => String(each.racial ?? "").trim()).filter(race => race && !/^(any|same as)\b/i.test(race)))];
  for (const clause of String(file.prerequisites ?? "").split(",").map(each => each.trim())) {
    const race = races.find(each => new RegExp(`(^|\\s)${each} (Race|Factor)\\b`, "i").test(clause)) ?? raceOf(clause);
    if (race) return race;
  }
  return "";
}

/**
 * A section's names under one Race, by name: a later Stage of a Line beneath its first, where that one is listed there. A Variant stands among the
 * rest, not beneath the one it is a Variant of (the owner's, 2026-12-23).
 */
export function menuNames(files) {
  const byName = (a, b) => String(a.name).localeCompare(String(b.name));
  const under = new Map();
  const tops = files.filter(file => {
    const first = ((Number(file.stage) > 1) && file.line) ? files.find(each => (each.line === file.line) && (Number(each.stage) === 1) && !each.variantOf) : null;
    if (!first) return true;
    under.set(first, [...(under.get(first) ?? []), file]);
    return false;
  });
  return tops.sort(byName).flatMap(file => [{ file, under: false }, ...(under.get(file) ?? [])
    .sort((a, b) => ((Number(a.stage) || 1) - (Number(b.stage) || 1)) || byName(a, b)).map(each => ({ file: each, under: true }))]);
}

/** A name as it is looked for: no capitals, accents or curled quotes - "rose" finds Rosé. */
const plain = text => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').trim().toLowerCase();

/** Those entries whose name holds what is typed - all of them for nothing typed. */
export function menuFound(entries, query = "") {
  const typed = plain(query);
  return typed ? entries.filter(({ file }) => plain(file.name).includes(typed)) : entries;
}

/** Of those found, the one of that very name; or the ones whose name begins with what is typed; or, where none does, all of them. */
export function menuBest(found, query = "") {
  const typed = plain(query);
  const exact = found.filter(({ file }) => plain(file.name) === typed);
  const begin = found.filter(({ file }) => plain(file.name).startsWith(typed));
  return exact.length ? exact : begin.length ? begin : found;
}

/** Every Transformation that may be offered to that character, with where it is listed - an Adversary's to one alone, an Optional Rule's in play. */
export function menuEntries(actor) {
  const files = transformationFiles().filter(file => (isAdversary(actor) || !adversaryOnly(file)) && (!file.optionalRule || optionalRule(file.optionalRule)));
  return files.map(file => ({ file, type: menuType(file), race: menuRace(file, files) }));
}

const plural = race => !race ? "Any Race" : /(shinjin|tribe)$/i.test(race) ? race : `${race}s`;

/** What its "!" says, and whether it is not met: its Racial Requirement, its Prerequisite. Null for none. */
function asks(actor, file) {
  const unmet = racialUnmet(file, racesOf(actor).length ? racesOf(actor) : [actor.system.race].filter(Boolean), actor.items);
  const written = String(file.prerequisites ?? "").trim();
  const prerequisite = /^(n\/a|none)?$/i.test(written) ? "" : written;
  if (!unmet && !prerequisite) return null;
  return { unfit: Boolean(unmet), unmet: Boolean(unmet) || (prerequisiteMet(actor, prerequisite) === false),
    said: [unmet ? `Racial Requirement: ${racialRequirementOf(file, actor.items)} - it may still be added` : "", prerequisite ? `Prerequisite: ${prerequisite}` : ""]
      .filter(Boolean).join("\n") };
}

let MenuApp = null;

/** The window - its class made when first wanted (Foundry's API is not there as this module loads headless). */
function menuApp() {
  MenuApp ??= class extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
      classes: ["dbu-tf-menu"],
      window: { title: "Add a Transformation", resizable: true },
      position: { width: 500, height: 280 }
    };

    constructor(actor, { onAdded = null, ...options } = {}) {
      super(options);
      this.actor = actor;
      this.onAdded = onAdded;
      this.entries = menuEntries(actor);
      this.query = "";
      this.adding = new Set();
    }

    /** What is listed now: every one, or those of the name typed. */
    get listed() {
      return menuFound(this.entries, this.query);
    }

    /** The Races of a section: Any Race, the character's own, the others by name. */
    races(type) {
      const mine = racesOf(this.actor).length ? racesOf(this.actor) : [this.actor.system.race];
      const own = new Set(mine.map(aspectId));
      const rank = race => !race ? 0 : own.has(aspectId(race)) ? 1 : 2;
      return [...new Set(this.listed.filter(each => each.type === type).map(each => each.race))]
        .sort((a, b) => (rank(a) - rank(b)) || a.localeCompare(b)).map(race => ({ race, mine: rank(race) === 1, other: rank(race) === 2 }));
    }

    /** A section opened, on the character's own Race where it has one. */
    openType(type, among = null) {
      this.type = type;
      const races = this.races(type).filter(({ race }) => !among || among.some(each => (each.type === type) && (each.race === race)));
      this.race = (races.find(each => each.mine) ?? races[0])?.race ?? "";
    }

    async _renderHTML() {
      const root = document.createElement("div");
      root.className = "dbu-tfm";
      // Beside the row, not over the next one.
      root.dataset.tooltipDirection = "RIGHT";
      root.innerHTML = `<input type="search" class="dbu-tfm-search" autocomplete="off" placeholder="Search by name" aria-label="Search by name"/>
        <div class="dbu-tfm-columns"></div>`;
      let waiting = null;
      const pick = (button, after) => {
        clearTimeout(waiting);
        const { tfmType, tfmRace } = button.dataset;
        if ((tfmType !== undefined) ? (tfmType === this.type) : (tfmRace === this.race)) return;
        waiting = setTimeout(() => {
          if (tfmType !== undefined) this.openType(tfmType);
          else this.race = tfmRace;
          this.draw();
        }, after);
      };
      // Opened by the mouse moving onto it alone: at rest while the rows change beneath it - a name typed -, it is told of what comes under it too.
      let at = "";
      const moved = event => (where => (where !== at) && Boolean(at = where))(`${event.clientX},${event.clientY}`);
      root.addEventListener("mousemove", moved);
      root.addEventListener("mouseover", event => {
        if (!moved(event)) return;
        const button = event.target.closest("[data-tfm-type], [data-tfm-race]");
        if (button) pick(button, HOVER);
        else clearTimeout(waiting);
      });
      root.addEventListener("mouseleave", () => clearTimeout(waiting));
      root.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (button?.dataset.tfmAdd) this.add(button.dataset.tfmAdd);
        else if (button) pick(button, 0);
      });
      root.querySelector("input").addEventListener("input", event => {
        clearTimeout(waiting);
        this.query = event.target.value;
        // Opened where one is of that name, or begins so, or holds it: where it stands if that has one, or the first type that has.
        const best = this.query.trim() ? menuBest(this.listed, this.query) : [];
        if (best.length && !best.some(each => (each.type === this.type) && (each.race === this.race))) {
          const type = [this.type, ...MENU_TYPES.map(([key]) => key)].find(key => best.some(each => each.type === key));
          this.openType(type, best);
        }
        this.draw();
      });
      return root;
    }

    _replaceHTML(result, content) {
      if (!content.querySelector(".dbu-tfm")) content.replaceChildren(result);
      this.columns = content.querySelector(".dbu-tfm-columns");
      this.draw();
    }

    /** Added or taken off elsewhere: what is had, said again. */
    _onFirstRender(context, options) {
      super._onFirstRender?.(context, options);
      const mine = item => { if ((item.type === "transformation") && (item.parent === this.actor)) this.draw(); };
      // Their Race, or what a Prerequisite asks of them, changed; the character gone.
      const theirs = actor => { if (actor === this.actor) this.draw(); };
      const gone = actor => { if (actor === this.actor) this.close(); };
      this.hooks = [["createItem", mine], ["deleteItem", mine], ["updateActor", theirs], ["deleteActor", gone]].map(([name, on]) => [name, Hooks.on(name, on)]);
      this.element.querySelector(".dbu-tfm-search")?.focus();
    }

    _onClose(options) {
      super._onClose?.(options);
      for (const [name, id] of this.hooks ?? []) Hooks.off(name, id);
      OPEN.delete(this.actor.uuid);
    }

    /** The columns as they stand, each where it was scrolled to and the keyboard where it was. */
    draw() {
      if (!this.columns) return;
      const escape = Handlebars.escapeExpression;
      const had = new Set(transformationItems(this.actor).map(item => item.system.transformationId));
      const arrow = '<i class="fa-solid fa-chevron-right dbu-tfm-arrow"></i>';
      const name = (file, under = false) => {
        const asked = asks(this.actor, file);
        const own = had.has(file.id);
        return `<button type="button" class="dbu-tfm-row${under ? " under" : ""}${asked?.unfit ? " other" : ""}${own ? " had" : ""}" data-tfm-add="${escape(file.id)}">
          <span>${escape(file.name)}</span>${asked ? `<i class="fa-solid fa-circle-exclamation dbu-tfm-asks${asked.unmet ? " unmet" : ""}"
            data-tooltip="${escape(asked.said).replace(/\n/g, "<br>")}" aria-label="${escape(asked.said)}"></i>` : ""}
          <i class="fa-solid ${own ? "fa-check" : "fa-plus"} dbu-tfm-add"></i></button>`;
      };
      const column = (kind, rows) => `<div class="dbu-tfm-column ${kind}">${rows}</div>`;
      const listed = this.listed;
      const html = !listed.length ? '<p class="dbu-tfm-none">Nothing by that name.</p>'
        : column("types", MENU_TYPES.filter(([key]) => listed.some(each => each.type === key)).map(([key, label]) =>
          `<button type="button" class="dbu-tfm-row${(key === this.type) ? " open" : ""}" data-tfm-type="${key}"><span>${escape(label)}</span>${arrow}</button>`).join(""))
          + column("races", this.races(this.type).map(({ race, mine, other }) => `<button type="button" class="dbu-tfm-row${(race === this.race) ? " open" : ""}${
            mine ? " mine" : ""}${other ? " other" : ""}" data-tfm-race="${escape(race)}"><span>${escape(plural(race))}</span>${arrow}</button>`).join(""))
          + column("names", menuNames(listed.filter(each => (each.type === this.type) && (each.race === this.race)).map(each => each.file))
            .map(({ file, under }) => name(file, under)).join(""));
      const shown = `${this.type}|${this.race}|${this.query}`;
      const scrolled = Object.fromEntries([...this.columns.children].map(each => [each.classList[1], each.scrollTop]));
      const focused = this.columns.contains(document.activeElement) ? { ...document.activeElement.dataset } : null;
      this.columns.innerHTML = html;
      for (const each of this.columns.children) {
        const kind = each.classList[1];
        if ((kind === "types") || (shown === this.shown) || ((kind === "races") && this.shown?.startsWith(`${this.type}|`))) each.scrollTop = scrolled[kind] ?? 0;
      }
      // What was said of a row that is no longer there.
      if (game.tooltip?.element && !game.tooltip.element.isConnected) game.tooltip.deactivate();
      this.shown = shown;
      if (focused) [...this.columns.querySelectorAll("button")].find(each => Object.entries(focused).every(([key, value]) => each.dataset[key] === value))?.focus();
    }

    /** One added, once: what is had already does nothing. */
    async add(id) {
      if (!this.actor.isOwner || this.adding.has(id) || transformationItems(this.actor).some(item => item.system.transformationId === id)) return;
      this.adding.add(id);
      try {
        const item = await addTransformation(this.actor, id);
        if (item) this.onAdded?.(kindOf(fileOf(item)));
      }
      finally {
        this.adding.delete(id);
      }
      this.draw();
    }
  };
  return MenuApp;
}

/** The one open for each character. */
const OPEN = new Map();

/** Open it for a character - or bring theirs forward, minimized or not. `kind`: the section of the sheet it is opened from; `onAdded(kind)`: one added. */
export async function openTransformationMenu(actor, { kind = "", onAdded = null } = {}) {
  const open = OPEN.get(actor.uuid);
  if (open) return open.render({ force: true });
  const app = new (menuApp())(actor, { onAdded, window: { title: `${actor.name} - Add a Transformation` } });
  if (!app.entries.length) return ui.notifications.info("There are no Transformations to add yet.");
  const first = FIRST_OF_KIND[kind] ?? "lesser";
  app.openType(app.entries.some(each => each.type === first) ? first : app.entries[0].type);
  OPEN.set(actor.uuid, app);
  return app.render({ force: true });
}
