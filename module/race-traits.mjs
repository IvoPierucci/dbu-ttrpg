/**
 * A character's Racial Traits by its race (the user's, 2026-11-27 - in place of the 2026-10 ruling that they were added by hand).
 *
 * "You gain access to all Primary & Secondary Racial Traits listed on your race, unless otherwise stated": choosing a race (and a
 * Subrace) puts its Primary, Secondary and Subrace Traits on the character. A race that says how many Secondary Traits are chosen
 * (`secondaryChoices` in races/<race>.json - the Majins' 4) has them picked on the Progression tab instead (`system.racialPicks`). A
 * Minion that is not a Duplicate nor of a Minion Race (Minion Creation, Step 2) has its Primary Traits and picks two of its Secondary and
 * Subrace Traits - one Subrace Trait at most - the same way; a Minion Race's keeps them all.
 *
 * A Racial Trait is exchanged for a Factor Trait from its row (its exchange button): a Secondary for a Factor Trait that takes a Secondary's
 * place, a Primary only for one that names it ("From Goop (Body) [Majin Regeneration]"). The Factor Trait remembers what it stands for
 * (`flags.dbu-ttrpg.exchangedFor`), and gives it back as it is restored. Changing the race puts every one of the old race's and its Factor
 * Traits by for the new race's. While something sets `restoreReplaced.<factor>` ("regain access to the Racial Trait that you replaced with
 * the Factor Trait from the Mutation Factor" - Greater Mutation (3), Mastered Reincarnated (1)), that Factor's exchanged Traits are kept
 * and the race Traits they replaced are had again beside them; once it is no longer set, put by again.
 *
 * Not a Fusion's (its own window), nor a Duplicate's (its Master's copied) - nor an Other, a Villainous or a Transformation Trait, nor one
 * another Trait gave.
 */

import { unset } from "./deletions.mjs";
import { getTrait, traitsOfKind } from "./effects/traits.mjs";
import { getRace, isMinionRace } from "./races.mjs";
import { addRacialTrait, answered, changeChoice, changeRacialOption, emptyGrantRows, factorOf, grantAuto, grantPage, grantSpecsOf, grantTitle,
  minionRacialUnfit, optionGroupsOf, ownedRacialTraits, racialFactor, factorName, racialItemFrom, racialTraitFiles, racialTraitUnfit, removeRacialTrait,
  replacedTraitOf, traitPage, traitPageable, unansweredOf } from "./racial.mjs";
import { askPages } from "./race-window.mjs";
import { RETIRED_TRAITS } from "./optional-rules.mjs";

const SCOPE = "dbu-ttrpg";

/** Whether this character's Racial Traits come from its race: a Character, an Adversary, a Minion not a Duplicate - with a race. */
export function managesRaceTraits(actor) {
  if (!actor?.system?.race) return false;
  if (!["character", "adversary", "minion"].includes(actor.type)) return false;
  return !((actor.type === "minion") && actor.system?.duplicate);
}

/** A race's own Racial Trait files (no Factor's). */
function raceFiles(race) {
  return racialTraitFiles().filter(file => !factorOf(file) && (file.owner === race));
}

/**
 * What its race gives: `auto` the Traits it has by itself, `pool` those picked on the Progression tab, `choose` how many, `picked` the
 * ids picked, `wanted` all it should have; `minion` whether picked by Minion Creation's rule. Null where its race does not say.
 */
export function raceTraitPlan(actor) {
  if (!managesRaceTraits(actor)) return null;
  const race = actor.system.race;
  const subrace = String(actor.system.subrace ?? "");
  const files = raceFiles(race);
  const primary = files.filter(file => !file.subrace && (file.importance !== "secondary"));
  const secondary = files.filter(file => !file.subrace && (file.importance === "secondary"));
  const ownSubrace = files.filter(file => file.subrace && subrace && (file.subrace === subrace));
  const minion = (actor.type === "minion") && !isMinionRace(race);
  const choose = minion ? 2 : Math.max(0, Number(getRace(race)?.secondaryChoices) || 0);
  const auto = minion ? primary : (choose ? [...primary, ...ownSubrace] : [...primary, ...secondary, ...ownSubrace]);
  const pool = minion ? [...secondary, ...ownSubrace] : (choose ? secondary : []);
  const picked = Array.from(actor.system.racialPicks ?? []).filter(id => pool.some(file => file.id === id));
  return { race, auto, pool, choose, minion, picked, wanted: [...auto.map(file => file.id), ...picked] };
}

/** A race's own Racial Trait Item - not a Factor's, an Other's, a Transformation's, nor one another Trait gave. */
export function isRaceTraitItem(item) {
  if ((item?.type !== "racial") || item.system?.other || item.system?.transformation || item.system?.factor) return false;
  if (item.flags?.[SCOPE]?.grantedBy) return false;
  return getTrait(item.flags?.[SCOPE]?.sourceId ?? "")?.kind === "races";
}

/** A Factor Trait Item of theirs - by an exchange or not. */
function isFactorTraitItem(item) {
  return (item?.type === "racial") && Boolean(item.system?.factor) && !item.system?.other && !item.system?.transformation
    && !item.flags?.[SCOPE]?.grantedBy;
}

/**
 * The character's Racial Traits as its race says: those it should not have put by, those it is missing given (asked their Options as any
 * added one is). An exchanged Factor Trait stands for the one it replaced. `raceChanged`: every Factor Trait put by too.
 */
export function syncRaceTraits(actor, options = {}) {
  // One at a time for a character (the user's, 2026-11-28: duplicates): a race chosen syncs from its update and again as its sheet
  // redraws, and the race's window waits on its answers meanwhile - a second run would give the same Traits twice. Each waits for the
  // one before, then works out what is still missing.
  const key = actor?.uuid ?? actor?.id ?? "";
  const before = syncing.get(key) ?? Promise.resolve();
  const run = before.catch(() => {}).then(() => syncNow(actor, options));
  syncing.set(key, run);
  run.finally(() => { if (syncing.get(key) === run) syncing.delete(key); });
  return run;
}

const syncing = new Map();

async function syncNow(actor, { raceChanged = false } = {}) {
  const changes = raceTraitChanges(actor, { raceChanged });
  if (!changes) return false;
  for (const id of changes.remove) if (actor.items.get(id)) await removeRacialTrait(actor, id);
  // Its race's own Traits in their window (the user's); those picked on the Progression tab - the Majins' 4, a Minion's 2 - each asking
  // in its own windows, as before.
  const picked = new Set(raceTraitPlan(actor)?.picked ?? []);
  const fixed = changes.add.filter(id => !picked.has(id)).map(id => getTrait(id)).filter(Boolean);
  if (fixed.length) await addRaceTraitFiles(actor, fixed);
  for (const id of changes.add.filter(each => picked.has(each))) {
    const file = getTrait(id);
    if (file) await addRacialTrait(actor, file);
  }
  await markNormalTraits(actor);
  await actor.setFlag(SCOPE, "raceTraitsSet", actor.system.race);
  return true;
}

/**
 * The Factor a race Trait must be exchanged for, by an Option already chosen - in `chosen` lists (Items' `system.chosen`): Enhanced
 * Organism's "You must exchange the Functional Purpose Racial Trait for the Factor Trait" (`exchangesRaceTrait: functional-purpose`,
 * `exchangeFactor: alternate-upbringing` in the Option's header). "" where none.
 */
export function forcedExchange(traitId, chosen) {
  for (const entry of chosen.flat()) {
    if (entry?.key !== "option") continue;
    const option = getTrait(entry.value);
    if (option && (String(option.exchangesRaceTrait ?? "") === traitId) && option.exchangeFactor) return String(option.exchangeFactor);
  }
  return "";
}

/** The page asking which of a Factor's Traits takes a race Trait's place (its window, race-window.mjs). */
function exchangePage(file, factor) {
  const escape = Handlebars.escapeExpression;
  const offered = racialTraitFiles().filter(each => factorOf(each) === factor).sort((a, b) => a.name.localeCompare(b.name));
  const name = factorName(factor);
  return {
    html: `<p class="dbu-respond-hint">${escape(file.name)} is exchanged for a Factor Trait of ${escape(name)}: which?</p>
      <select name="factor">${offered.map(each => `<option value="${escape(each.id)}">${escape(each.name)}</option>`).join("")}</select>`,
    wire: () => {},
    read: root => root.querySelector('[name="factor"]')?.value ?? ""
  };
}

/** A race's own Traits, ordered: one an Option may exchange away last, once the Options that might are chosen. */
function exchangeLast(files) {
  const away = new Set([...traitsOfKind("races"), ...traitsOfKind("factors")].map(each => String(each.exchangesRaceTrait ?? "")).filter(Boolean));
  return [...files.filter(file => !away.has(file.id)), ...files.filter(file => away.has(file.id))];
}

/** The Options its window's answers chose, as `system.chosen` entries - what forcedExchange reads. */
function chosenIn(answers) {
  return [...answers.values()].flatMap(answer => Object.values(answer?.options ?? {}).flat().map(value => ({ key: "option", value })));
}

/**
 * The pages of a race's window for these Traits and the answers so far: a page a Trait that asks something (traitPageable); in place of
 * one an Option chose to exchange away, a page for which of that Factor's Traits, and that Trait's own page if it asks anything.
 */
export function racePages(actor, files, answers, held = []) {
  const pages = [];
  // A Trait's own page, then a page for each thing it gives by choice (the user's, 2026-11-28) - an Other Trait, a Unique Ability, a
  // Talent, its Dragon Ball, Installed Weapons - its Options' as its page chose them; one with nothing to choose given without asking.
  const pagesOf = file => {
    if (traitPageable(file)) pages.push({ key: `trait:${file.id}`, title: file.name, build: () => traitPage(file, actor, optionGroupsOf(file)) });
    for (const spec of grantSpecsOf(file, optionsIn(answers.get(`trait:${file.id}`)))) {
      if (grantAuto(actor, spec)) continue;
      const key = `grant:${file.id}:${spec.key}`;
      // The Other Traits chosen on its other pages not offered again - two Traits giving Bestial Traits would give one twice.
      const exclude = [...answers.entries()].filter(([each, value]) => (each !== key) && each.startsWith("grant:") && Array.isArray(value)).flatMap(([, value]) => value);
      pages.push({ key, title: `${file.name} - ${grantTitle(spec)}`, build: () => grantPage(spec, file, actor, { exclude }) });
    }
    // And each Other Trait chosen there (or given without asking) that asks something of its own - Bestial Build's Option: its page.
    for (const spec of grantSpecsOf(file, optionsIn(answers.get(`trait:${file.id}`))).filter(each => each.kind === "other")) {
      for (const id of [].concat(grantAuto(actor, spec) ?? answers.get(`grant:${file.id}:${spec.key}`) ?? [])) {
        const other = getTrait(id);
        if (other && traitPageable(other)) pages.push({ key: `granted:${id}`, title: `${file.name} - ${other.name}`,
          build: () => traitPage(other, actor, optionGroupsOf(other)) });
      }
    }
  };
  for (const file of exchangeLast(files)) {
    const factor = forcedExchange(file.id, [...held, ...chosenIn(answers)]);
    if (factor) {
      const key = `exchange:${file.id}`;
      pages.push({ key, title: `${file.name} - exchanged`, build: async () => exchangePage(file, factor) });
      const replacing = getTrait(answers.get(key) ?? "");
      if (replacing) pagesOf(replacing);
      continue;
    }
    pagesOf(file);
  }
  return pages;
}

/** The Options a Trait's page chose. */
function optionsIn(answer) {
  return Object.values(answer?.options ?? {}).flat();
}

/** What a Trait gives by choice, as its window answered it (addRacialTrait `grants`): by key; those given without asking, all. */
function grantsIn(actor, file, answers) {
  const out = { traits: {} };
  for (const spec of grantSpecsOf(file, optionsIn(answers.get(`trait:${file.id}`)))) {
    const auto = grantAuto(actor, spec);
    const answer = auto ?? answers.get(`grant:${file.id}:${spec.key}`);
    if (answer !== undefined) out[spec.key] = answer;
    // The Other Traits' own pages (`granted:<id>`).
    if (spec.kind === "other") for (const id of [].concat(answer ?? [])) if (answers.has(`granted:${id}`)) out.traits[id] = answers.get(`granted:${id}`);
  }
  return out;
}

/**
 * A race's own Traits given (the user's, 2026-11-27): their Options and choices asked first in one window, a page a Trait, Last and
 * Next between them (race-window.mjs) - then made with those answers. One an Option chose to exchange for a Factor's (forcedExchange) is
 * not given: the Factor Trait its window chose is, remembering it (`exchangedFor`). Closed before all is answered, every Trait is given
 * all the same, what was not answered left empty: Set Racial Options asks it later. What a Trait asks as it is made (a Weapon, a Unique
 * Ability) and what its page cannot draw ask in their own windows.
 */
export async function addRaceTraitFiles(actor, files) {
  const held = Array.from(actor.items ?? []).map(item => item.system?.chosen ?? []);
  // Not asked in a window as they are given any more (the user's, 2026-12-03): every Trait given, what it asks left unanswered and marked
  // on the sheet (racial.mjs pendingOf), its pencil - or Set Racial Options, all in one window - to choose. As the window closed at once.
  const answers = new Map();
  const made = [];
  // Had already - given while the window waited - not given again: by its file, or a Factor Trait standing in its place (not one whose
  // Factor gives the replaced Trait back - restoredFactors).
  const restored = restoredFactors(actor);
  const regained = regainedTraits(actor);
  const had = id => Array.from(actor.items ?? []).some(item => (item.type === "racial") && !item.system?.transformation
    && ((String(item.flags?.[SCOPE]?.sourceId ?? "") === id)
      || ((String(item.flags?.[SCOPE]?.exchangedFor ?? "") === id) && !restored.has(factorOf(item)) && !regained.has(id))));
  const give = async (file, extra = {}) => {
    if (had(file.id) || (extra.exchangedFor && had(extra.exchangedFor))) return;
    // Nothing asked (the user's, 2026-12-03): every Trait with no answers - its own effects kept, its choices left (racial.mjs) - one its
    // page could not draw too, which was asked in its own windows.
    const answer = { choices: {}, options: {}, optionChoices: {} };
    const data = await racialItemFrom(file, actor, { answers: answer });
    if (!data) return;
    Object.assign(data.data.flags[SCOPE], extra);
    const item = await addRacialTrait(actor, file, { made: data, grants: grantsIn(actor, file, answers) });
    if (item) made.push(item);
  };
  for (const file of exchangeLast(files)) {
    const factor = forcedExchange(file.id, [...held, ...chosenIn(answers)]);
    if (!factor) {
      await give(file);
      continue;
    }
    // Not said which (its window closed first): the race Trait itself kept, its questions left - Set Racial Options asks which then
    // (the user's, 2026-11-28: "si no se eligió, sigue teniendo Functional Purpose").
    const replacing = getTrait(answers.get(`exchange:${file.id}`) ?? "");
    if (replacing) await give(replacing, { exchangedFor: file.id });
    else await give(file);
  }
  return made;
}

/**
 * The Factors whose replaced race Traits are had again (`restoreReplaced.<factor>` set by an effect of theirs - Greater Mutation (3)'s
 * `restoreReplaced.mutation`).
 */
/**
 * The race Traits kept beside the Factor Trait they were exchanged for, as its Normal Trait (`asksNormalTrait` - Were-Beast (2): "the Secondary
 * Racial Trait you exchanged for this Factor Trait becomes known as your 'Normal Trait'", had again by (4)): their ids.
 */
export function normalSlots(actor) {
  return new Set(Array.from(actor?.items ?? []).filter(item => isFactorTraitItem(item)
    && getTrait(item.flags?.[SCOPE]?.sourceId ?? "")?.asksNormalTrait).map(item => String(item.flags?.[SCOPE]?.exchangedFor ?? "")).filter(Boolean));
}

/** Each of them marked the Normal Trait, and it alone. */
async function markNormalTraits(actor, slots = normalSlots(actor)) {
  if (!slots.size) return;
  for (const item of Array.from(actor.items)) {
    const normal = isRaceTraitItem(item) && slots.has(String(item.flags?.[SCOPE]?.sourceId ?? ""));
    if (normal && !item.flags?.[SCOPE]?.normalTrait) await item.setFlag(SCOPE, "normalTrait", true);
    if (!normal && item.flags?.[SCOPE]?.normalTrait) await item.unsetFlag(SCOPE, "normalTrait");
  }
}

/**
 * The race Traits a Transformation has given back, one a Stack (`regainsExchanged: true` - Factor Restoration's, an Optional Rule: "For each
 * stack of this Awakening, regain access to a Secondary Racial Trait you exchanged for a Factor Trait"): chosen as each Stack was gained
 * on its row or its Trait's Options tab (transformations.mjs stackChoicesOf), one a Stack it has. Had again beside the Factor Trait, as
 * restoredFactors' are. And the Normal Traits (normalSlots).
 */
export function regainedTraits(actor) {
  const ids = normalSlots(actor);
  for (const item of actor?.items ?? []) {
    if ((item.type !== "transformation") || !getTrait(item.system?.transformationId ?? "")?.regainsExchanged) continue;
    const stacks = Math.max(0, Number(item.system?.stacks) || 0);
    for (let stack = 1; stack <= stacks; stack++) {
      const id = String((item.system?.choices ?? []).find(entry => entry?.key === `choice:regained${stack}`)?.value ?? "");
      if (id) ids.add(id);
    }
  }
  return ids;
}

export function restoredFactors(actor) {
  const slots = actor?.system?.effects?.slots ?? {};
  return new Set(Object.keys(slots).filter(key => key.startsWith("restoreReplaced.") && (slots[key] === true))
    .map(key => key.slice("restoreReplaced.".length)));
}

/**
 * What syncRaceTraits does, worked out: the Item ids to `remove` and the Trait ids to `add`. An exchanged Factor Trait first stands for the
 * race Trait it replaced - unless its Factor is restored (restoredFactors), when it is kept and that race Trait is had too. Then each race
 * Trait wanted is kept once, any other put by; what is missing given. `raceChanged`: every Factor Trait put by too. Null where its race
 * does not say.
 */
export function raceTraitChanges(actor, { raceChanged = false } = {}) {
  const plan = raceTraitPlan(actor);
  if (!plan) return null;
  const wanted = new Set(plan.wanted);
  const restored = restoredFactors(actor);
  // And one a Stack of Factor Restoration's gives back (regainedTraits).
  const regained = regainedTraits(actor);
  const items = Array.from(actor.items ?? []);
  const held = new Set();
  const taken = new Set();
  const remove = [];
  for (const item of items) {
    if (!isFactorTraitItem(item)) continue;
    const slot = String(item.flags?.[SCOPE]?.exchangedFor ?? "");
    if (slot && wanted.has(slot) && !taken.has(slot)) {
      taken.add(slot);
      if (!restored.has(factorOf(item)) && !regained.has(slot)) held.add(slot);
      continue;
    }
    if (slot || raceChanged) remove.push(item.id);
  }
  for (const item of items) {
    if (!isRaceTraitItem(item)) continue;
    const source = String(item.flags?.[SCOPE]?.sourceId ?? "");
    if (wanted.has(source) && !held.has(source)) held.add(source);
    else remove.push(item.id);
  }
  return { remove, add: plan.wanted.filter(id => !held.has(id)) };
}

/** The race Trait a row stands for: its own, or the one an exchanged Factor Trait replaced. "" for any other. */
export function slotOf(item) {
  if (isRaceTraitItem(item)) return String(item.flags?.[SCOPE]?.sourceId ?? "");
  return isFactorTraitItem(item) ? String(item.flags?.[SCOPE]?.exchangedFor ?? "") : "";
}

/** Whether a race Trait may be exchanged: a Secondary always; a Primary only where some Factor Trait names it. */
export function exchangeable(actor, item) {
  if (!managesRaceTraits(actor)) return false;
  const slot = slotOf(item);
  const file = getTrait(slot);
  if (!file) return false;
  if (!isRaceTraitItem(item)) return true;
  // The race Trait had again beside the Factor Trait that replaced it (restoredFactors): that one's row exchanges, not this.
  if (Array.from(actor.items ?? []).some(each => isFactorTraitItem(each) && (String(each.flags?.[SCOPE]?.exchangedFor ?? "") === slot)))
    return false;
  if (file.importance === "secondary") return true;
  return racialTraitFiles().some(each => factorOf(each) && (replacedTraitOf(each, actor.system.race)?.id === slot));
}

/**
 * What a race Trait's row may be exchanged for: every Factor Trait that takes its place - a Secondary's, any Secondary Factor Trait that
 * names none, or one that names it; a Primary's, one that names it - each with why it is not this character's, dimmed and taken all the
 * same ("" where it is). Those fitting first, by Factor. `original` the race Trait, to restore.
 */
export function exchangeChoices(actor, item) {
  const slot = slotOf(item);
  const original = getTrait(slot);
  if (!original) return { original: null, current: null, choices: [] };
  const race = actor.system.race;
  const subrace = String(actor.system.subrace ?? "");
  const slots = actor.system.effects?.slots ?? null;
  const current = isFactorTraitItem(item) ? String(item.flags?.[SCOPE]?.sourceId ?? "") : "";
  const heldIds = new Set(Array.from(actor.items).map(each => String(each.flags?.[SCOPE]?.sourceId ?? "")));
  const heldFiles = Array.from(actor.items).map(each => getTrait(each.flags?.[SCOPE]?.sourceId ?? "")).filter(Boolean);
  const choices = racialTraitFiles().filter(file => factorOf(file) && (file.id !== current)).filter(file => {
    const named = replacedTraitOf(file, race);
    if (named) return named.id === slot;
    return (original.importance === "secondary") && !original.subrace && (file.importance === "secondary");
  }).map(file => {
    const factor = racialFactor(factorOf(file));
    const most = Number([].concat(factor?.maximumFactor ?? [])[0]);
    const fromFactor = heldFiles.filter(each => factorOf(each) === factorOf(file)).length;
    const why = heldIds.has(file.id) ? "Already had"
      : (racialTraitUnfit(file, race, subrace, slots) || minionRacialUnfit(file, actor, heldFiles)
        || ((Number.isFinite(most) && (most > 0) && (fromFactor >= most)) ? `Its Racial Factor's Maximum Factor is ${most}` : ""));
    return { id: file.id, name: file.name, factor: factorName(factorOf(file)), why };
  }).sort((a, b) => (Boolean(a.why) - Boolean(b.why)) || a.factor.localeCompare(b.factor) || a.name.localeCompare(b.name));
  return { original, current, choices };
}

/**
 * Exchanged: the row's Trait put by and the chosen Factor Trait given in its place, remembering what it stands for - or, `choice` "",
 * the race Trait given back.
 */
export async function exchangeRaceTrait(actor, itemId, choice) {
  const item = actor?.items?.get(itemId);
  const slot = item ? slotOf(item) : "";
  const original = getTrait(slot);
  if (!original) return null;
  const file = choice ? getTrait(choice) : original;
  if (!file) return null;
  const beside = () => Array.from(actor.items).find(each => isRaceTraitItem(each) && (String(each.flags?.[SCOPE]?.sourceId ?? "") === slot));
  // Were-Beast: the race Trait is kept as its Normal Trait, its Options and choices with it ("remain as such") - given again where another
  // Factor Trait stood for it.
  const keeps = Boolean(choice && file.asksNormalTrait);
  const wasKept = normalSlots(actor).has(slot);
  if (!keeps || (beside()?.id !== item.id)) await removeRacialTrait(actor, item.id);
  // Restored with the race Trait already had again beside it (restoredFactors, normalSlots): only the Factor Trait goes.
  if (!choice && beside()) return null;
  // Were-Beast's exchanged for another: what it kept goes.
  if (wasKept && !keeps && beside()) await removeRacialTrait(actor, beside().id);
  if (keeps && !beside()) await addRacialTrait(actor, original);
  const made = await addRacialTrait(actor, file);
  if (made && choice) await made.setFlag(SCOPE, "exchangedFor", slot);
  if (keeps) await markNormalTraits(actor);
  return made;
}

/**
 * Hooks: the race or Subrace changed - by this client - its Traits put right (a race changed puts every Factor Trait by too); the picks
 * changed, the same.
 */
export function registerRaceTraitHooks() {
  Hooks.on("updateActor", (actor, changes, options, userId) => {
    if ((userId !== game.user.id) || options?.dbuRaceReset || !managesRaceTraits(actor)) return;
    const system = changes.system ?? {};
    if (("race" in system) || ("subrace" in system)) syncRaceTraits(actor, { raceChanged: "race" in system });
    else if ("racialPicks" in system) syncRaceTraits(actor);
  });
  // A Transformation had, changed or put by - or a Trait of one: what gives a replaced race Trait back (restoredFactors) may have come or
  // gone. Its Traits too (the user's report, 2026-11-29: Greater Mutation gave nothing back) - a Transformation's Item is made before them,
  // so as it came the Trait setting `restoreReplaced` was not there yet; and its use or Mastery changing (Mastered Reincarnated's).
  const transformationChanged = (item, ...rest) => {
    const userId = rest.at(-1);
    const actor = item?.parent;
    const ofTransformation = (item?.type === "transformation") || ((item?.type === "racial") && Boolean(item.system?.transformation));
    if ((userId !== game.user.id) || !ofTransformation || !managesRaceTraits(actor) || raceTraitsOwed(actor)) return;
    const changes = raceTraitChanges(actor);
    if (changes && (changes.remove.length || changes.add.length)) syncRaceTraits(actor);
  };
  Hooks.on("createItem", transformationChanged);
  Hooks.on("updateItem", transformationChanged);
  Hooks.on("deleteItem", transformationChanged);
}

/**
 * The world's characters made before (the user's, 2026-11-27: "quitáselos, lo re colocan a mano"): their race and Factor Traits taken
 * off once, by the active GM, and marked to be given their race's again as their sheet is next opened by whoever plays them - who answers
 * any Option asked. What a Trait of theirs gave goes with it; Other, Villainous and Transformation Traits are kept. How many.
 */
export async function resetRaceTraits(actors) {
  let reset = 0;
  for (const actor of actors) {
    if (!managesRaceTraits(actor)) continue;
    const ids = Array.from(actor.items).filter(item => isRaceTraitItem(item) || isFactorTraitItem(item)).map(item => item.id);
    for (const id of ids) if (actor.items.get(id)) await removeRacialTrait(actor, id);
    await actor.update({ "system.racialPicks": [], ...unset(`flags.${SCOPE}.raceTraitsSet`) }, { dbuRaceReset: true });
    reset++;
  }
  return reset;
}

/** Its Racial and Factor Traits with something left unanswered (unansweredOf), in the Traits tab's order. */
export function unansweredRaceTraits(actor) {
  return ownedRacialTraits(actor).filter(item => !item.system?.other && !item.system?.transformation
    && (unansweredOf(item).length || owedExchange(actor, item)));
}

/** The Factor a race Trait it still holds must be exchanged for - Functional Purpose kept with Enhanced Organism chosen - or "". */
export function owedExchange(actor, item) {
  if (!isRaceTraitItem(item)) return "";
  return forcedExchange(String(item.flags?.[SCOPE]?.sourceId ?? ""), Array.from(actor?.items ?? []).map(each => each.system?.chosen ?? []));
}

/**
 * The Progression tab's Set Racial Options (the user's, 2026-11-27): only what was left unanswered, a page a Trait in its race's window
 * (Last, Next, Done) - an Option effect's missing Options with their own choices, and each choice not made - written as the pencil
 * writes them (changeRacialOption, changeChoice). Closed midway, what was answered is written. One whose questions cannot be drawn on a
 * page is answered by its pencil.
 */
export async function answerRaceTraitQuestions(actor) {
  const items = unansweredRaceTraits(actor);
  if (!items.length) return 0;
  const askedOf = item => {
    const file = getTrait(item.flags?.[SCOPE]?.sourceId ?? "");
    const chosen = item.system?.chosen ?? [];
    const value = key => chosen.find(entry => entry.key === key)?.value ?? "";
    const gaps = unansweredOf(item);
    const open = group => group.options.filter(option => !chosen.some(entry => (entry.key === "option") && (entry.value === option.id)));
    return { file, groups: gaps.filter(gap => gap.kind === "option").map(gap => ({ ...gap.group, options: open(gap.group), count: gap.missing })),
      which: gaps.filter(gap => gap.kind === "choice").map(gap => gap.which),
      known: { 1: value(file?.id), 2: value(`${file?.id}#2`), 3: value(`${file?.id}#3`), 4: value(`${file?.id}#4`) } };
  };
  // One an Option chose to exchange away (Functional Purpose with Enhanced Organism): which Factor Trait, in place of its own questions.
  const swaps = items.filter(item => owedExchange(actor, item)).map(item => ({ key: `swap:${item.id}`, title: `${item.name} - exchanged`, item,
    build: async () => exchangePage(getTrait(item.flags?.[SCOPE]?.sourceId ?? ""), owedExchange(actor, item)) }));
  const entries = items.filter(item => !owedExchange(actor, item)).map(item => ({ item, ...askedOf(item) })).filter(entry => entry.file);
  // Its own missing questions; then what it gives by choice not given yet (unansweredOf's grants) - and what an Option chosen here gives.
  const pagesFor = answers => [...entries.flatMap(entry => {
    const own = (entry.which.length || entry.groups.length) && traitPageable(entry.file, entry.groups)
      ? [{ key: `item:${entry.item.id}`, title: entry.item.name, entry,
        build: () => traitPage(entry.file, actor, entry.groups, { which: entry.which, known: entry.known }) }] : [];
    const missing = unansweredOf(entry.item).filter(gap => gap.kind === "grant").map(gap => ({ key: `gap:${entry.item.id}:${gap.spec.key}`,
      title: `${entry.item.name} - ${grantTitle(gap.spec)}`, gap, item: entry.item,
      build: () => grantPage(gap.spec, entry.file, actor, { count: gap.missing }) }));
    const fresh = grantSpecsOf(entry.file, optionsIn(answers.get(`item:${entry.item.id}`))).filter(spec => spec.key.includes(":")
      && !grantAuto(actor, spec) && optionsIn(answers.get(`item:${entry.item.id}`)).some(id => spec.key.endsWith(`:${id}`)))
      .map(spec => ({ key: `new:${entry.item.id}:${spec.key}`, title: `${entry.item.name} - ${grantTitle(spec)}`,
        build: () => grantPage(spec, entry.file, actor) }));
    return [...own, ...fresh, ...missing];
  }), ...swaps];
  const pages = pagesFor(new Map());
  const answers = await askPages(`${actor.name} - Racial Options`, pagesFor);
  let written = 0;
  for (const swap of swaps) {
    const picked = answers.get(swap.key);
    if (picked && actor.items.get(swap.item.id) && await exchangeRaceTrait(actor, swap.item.id, picked)) written++;
  }
  for (const page of pages.filter(each => each.entry)) {
    const answer = answers.get(page.key);
    const item = actor.items.get(page.entry.item.id);
    if (!answer || !item) continue;
    for (const [n, picked] of Object.entries(answer.choices ?? {})) {
      if (await changeChoice(actor.items.get(item.id), Number(n), picked)) written++;
    }
    for (const id of Object.values(answer.options ?? {}).flat()) {
      const option = getTrait(id);
      const extra = [];
      const script = option ? await answered(option, extra, actor, answer.optionChoices?.[id] ?? "") : null;
      // What the Option gives by choice: its page's answer, or given without asking - nothing asked in a window of its own.
      const grants = {};
      for (const spec of grantSpecsOf(page.entry.file, [id]).filter(each => each.key.endsWith(`:${id}`))) {
        const value = grantAuto(actor, spec) ?? answers.get(`new:${item.id}:${spec.key}`);
        if (value !== undefined) grants[spec.key] = value;
      }
      if ((script !== null) && await changeRacialOption(actor.items.get(item.id), id, "", { script, extra }, grants)) written++;
    }
  }
  // What it gives by choice and had not been given: each answer written as its pencil would (changeChoice's grant rows).
  for (const page of pagesFor(answers).filter(each => each.gap)) {
    const answer = answers.get(page.key);
    const item = actor.items.get(page.item.id);
    if (!item || (answer === undefined)) continue;
    const spec = page.gap.spec;
    if (spec.kind === "other") {
      const empty = emptyGrantRows(item, spec);
      for (const [at, value] of [].concat(answer).entries()) {
        if ((at < empty.length) && await changeChoice(actor.items.get(item.id), `other|${spec.group}|${spec.option}|${empty[at]}`, value)) written++;
      }
      continue;
    }
    if (answer && await changeChoice(actor.items.get(item.id), spec.kind, answer)) written++;
  }
  return written;
}

/** Whether its sheet, opened by whoever plays it, should give it its race's Traits: none given for its race yet. */
export function raceTraitsOwed(actor) {
  return managesRaceTraits(actor) && (actor.getFlag?.(SCOPE, "raceTraitsSet") !== actor.system.race);
}

/**
 * Settings' Refresh Racial Traits (the user's, 2026-11-27): a Racial or Factor Trait held twice - the same file - taken off but the first,
 * and the race's put right (syncRaceTraits). How many were taken off.
 */
export async function refreshRaceTraits(actor) {
  const seen = new Set();
  let removed = 0;
  for (const item of Array.from(actor?.items ?? [])) {
    if ((item.type !== "racial") || item.system?.transformation || item.flags?.[SCOPE]?.grantedBy) continue;
    const source = String(item.flags?.[SCOPE]?.sourceId ?? "");
    if (!source) continue;
    if (!seen.has(source)) {
      seen.add(source);
      continue;
    }
    await removeRacialTrait(actor, item.id);
    removed++;
  }
  await syncRaceTraits(actor);
  return removed;
}

/**
 * Every Racial Trait the character has - its race's, a Factor's, an Other Trait - its script made again from its file (racial.mjs
 * refreshedTraitScript), its Option and choices kept: the Refresh Racial Traits button's second half (the user's, 2026-11-29). Not a
 * Transformation's Traits, read from their files every time already. How many changed.
 */
export async function refreshTraitScripts(actor) {
  const { refreshedTraitScript } = await import("./racial.mjs");
  const retired = Array.from(actor?.items ?? []).filter(item => (item.type === "racial") && RETIRED_TRAITS.includes(item.flags?.[SCOPE]?.sourceId)).map(item => item.id);
  // The Enhancement it was on, Transcended by it alone: not so any more.
  const wasOn = new Set(Array.from(actor?.items ?? []).filter(item => retired.includes(item.id)).map(item => item.system?.transformation).filter(id => actor.items.get(id)?.system?.transcended));
  if (retired.length) await actor.deleteEmbeddedDocuments("Item", retired);
  if (wasOn.size) await actor.updateEmbeddedDocuments("Item", [...wasOn].map(id => ({ _id: id, "system.transcended": false })));
  const changes = [];
  for (const item of Array.from(actor?.items ?? [])) {
    if ((item.type !== "racial") || item.system?.transformation) continue;
    const script = await refreshedTraitScript(actor, item);
    // And its text, copied to the Item as it was gained: its file's again (the site's update, 2026-12-17 - a Trait's text changed).
    const text = getTrait(item.flags?.[SCOPE]?.sourceId ?? "")?.text;
    const change = { _id: item.id,
      ...(((script !== null) && (script.trim() !== String(item.system?.script ?? "").trim())) ? { "system.script": script } : {}),
      ...(((text !== undefined) && (String(text) !== String(item.system?.text ?? ""))) ? { "system.text": String(text) } : {}) };
    if (Object.keys(change).length > 1) changes.push(change);
  }
  // The Signature Techniques one gives as listed (`grantsTechniques:`): built again where the list has changed and they are still as
  // it was (FORMER_TECHNIQUES) - the Saibamen's, 2026-12-23. What is written by hand in their Effects stays.
  const { grantedTechniqueItems, FORMER_TECHNIQUES } = await import("./full-power.mjs");
  const { composeTechniqueEffects } = await import("./technique.mjs");
  const built = sig => JSON.stringify([sig?.level, sig?.foundation, sig?.profile, (sig?.features ?? []).map(each => [each.id, Number(each.ranks) || 1, each.choice ?? ""])]);
  const former = FORMER_TECHNIQUES.map(entry => `${entry.name}:${built({ ...entry, features: entry.features.map(([id, ranks, choice = ""]) => ({ id, ranks, choice })) })}`);
  for (const item of Array.from(actor?.items ?? []).filter(each => each.type === "racial")) {
    const set = getTrait(item.flags?.[SCOPE]?.sourceId ?? "")?.grantsTechniques;
    if (!set) continue;
    for (const listed of grantedTechniqueItems(String(set), item.id)) {
      const held = Array.from(actor.items).find(each => (each.type === "maneuver") && (each.name === listed.name) && (each.flags?.[SCOPE]?.grantedBy === item.id));
      if (!held?.system?.signature || !former.includes(`${held.name}:${built(held.system.signature)}`)) continue;
      const { level, foundation, profile, features } = listed.system.signature;
      changes.push({ _id: held.id, "system.signature.level": level, "system.signature.foundation": foundation, "system.signature.profile": profile,
        "system.signature.features": features, "system.script": composeTechniqueEffects(listed.system.signature, held.system.script ?? "") });
    }
  }
  // A Unique Ability's script, copied onto its Item as it was bought: its file's again where that one only says more after it (Forced Spirit
  // Fission's Ki Points, 2026-12-24) - one written over by hand is its player's.
  const said = text => String(text ?? "").split(/\r?\n/).map(line => line.replace(/#.*$/, "").trim()).filter(Boolean).join("\n");
  for (const item of Array.from(actor?.items ?? []).filter(each => (each.type === "maneuver") && (each.system?.tags ?? []).includes("uniqueAbility"))) {
    const file = said(getTrait(item.system.unique?.libraryId ?? "")?.script), held = said(item.system.script);
    if (file && held && (file !== held) && file.startsWith(`${held}\n`)) changes.push({ _id: item.id, "system.script": getTrait(item.system.unique.libraryId).script });
  }
  if (changes.length) await actor.updateEmbeddedDocuments("Item", changes);
  return changes.length + retired.length;
}
