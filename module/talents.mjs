/**
 * Seeding the world with the Talents that ship with the system.
 *
 * A character's Talents are the Talent Items they own, not entries here: this only puts
 * the published ones into the compendium so a GM can drag them onto a character instead
 * of typing each in by hand. They come from the files under `traits/talents/`, which is
 * also where someone writing their own puts theirs.
 */

import { getTrait, traitsOfKind } from "./effects/traits.mjs";
import { isCharacter } from "./actor-types.mjs";
import { compareTalents, talentCategoryOf } from "./talent-categories.mjs";

/** Every Talent written - not a Talent's Options, which are files beside it (Show Stopping Performance's). */
function talentFiles() {
  return traitsOfKind("talents").filter(trait => !trait.optionOf);
}

/**
 * Talents are taken on the Progression tab (the user's, 2026-10-15): a Talent Addition row - fixed, or a Character Perk made
 * one - names a Talent by its file's id, and once its Level is reached the Talent is on the character, made from its file and
 * marked as the Progression tab's (`fromProgression`). Another picked, the row emptied, or the Level left behind, it goes.
 * Not added by hand, nor removed from the Traits tab: only a Racial Trait gives one besides (`fromTrait`), and keeps it.
 */
export const FROM_PROGRESSION = "fromProgression";

/** What the reached Talent Addition rows name, in row order. */
export function progressionTalentIds(system) {
  const level = Number(system?.powerLevel) || 1;
  // An Adversary's Quickplay, on: its 3(bT) Talents in place of the table's (adversary.mjs) - the Character Perks' still.
  const quick = system?.adversary?.quickplay;
  if (quick?.on && (system?.parent?.type === "adversary")) {
    return [...(quick.talents ?? []).filter(Boolean),
      ...(system?.characterPerks ?? []).filter(perk => (perk.choice === "Talent Addition") && perk.talent
        && ((Number(perk.lvl) || level) <= level)).map(perk => perk.talent)];
  }
  return [...(system?.progression ?? [])
    .filter(entry => (entry.choice === "Talent Addition") && ((Number(entry.lvl) || 1) <= level) && entry.talent),
    // And each Character Perk's reached.
    ...(system?.characterPerks ?? []).filter(perk => (perk.choice === "Talent Addition") && perk.talent
      && ((Number(perk.lvl) || level) <= level))]
    .map(entry => entry.talent);
}

/**
 * The character's Talents made to match their Progression tab: each reached row's Talent made where it is missing, each the
 * tab gave and no row names any more removed. A row written before this - an owned Talent's Item id - is turned into that
 * Talent's file id, and the Talent is the tab's from then on; so is one added by hand before, once a row names it.
 */
export async function syncProgressionTalents(actor) {
  if (!actor?.isOwner || (!isCharacter(actor))) return;
  const owned = Array.from(actor.items ?? []).filter(item => item.type === "talent");
  const sourceOf = item => item.flags?.["dbu-ttrpg"]?.sourceId ?? "";
  const rows = actor.system.progression ?? [];
  const adopted = new Set();
  let rewritten = false;
  const fixed = rows.map(entry => {
    const item = entry.talent ? actor.items.get(entry.talent) : null;
    if (item?.type !== "talent") return entry;
    rewritten = true;
    if (sourceOf(item)) adopted.add(item.id);
    return { ...entry, talent: sourceOf(item) };
  });
  const wanted = new Set(progressionTalentIds({ powerLevel: actor.system.powerLevel, progression: fixed,
    characterPerks: actor.system.characterPerks }));

  // A Fusion's copies of its Fused Characters' Talents are theirs, not this tab's - a Fusion has no Progression (fusion-make.mjs),
  // and the copy still carries the flag of the row that gave it to them.
  const fusedCopy = item => Boolean(item.flags?.["dbu-ttrpg"]?.fusedCopy);
  const ours = item => !fusedCopy(item) && (adopted.has(item.id) || Boolean(item.flags?.["dbu-ttrpg"]?.[FROM_PROGRESSION]));
  const removed = owned.filter(item => ours(item) && !wanted.has(sourceOf(item))).map(item => item.id);
  const kept = owned.filter(item => !removed.includes(item.id));
  // Held already, not by a Racial Trait - the tab's from now on.
  const adopt = kept.filter(item => wanted.has(sourceOf(item)) && !ours(item) && !item.flags?.["dbu-ttrpg"]?.fromTrait && !fusedCopy(item))
    .map(item => item.id);
  const held = new Set(kept.map(sourceOf));
  // What a Talent asks as it is gained - Elementalist's Elemental Profile - asked of whoever made the change; backed out of,
  // not given (asked again the next time the tab is touched).
  const { answeredTalent } = await import("./racial.mjs");
  const created = [];
  for (const trait of [...wanted].filter(id => !held.has(id)).map(id => getTrait(id)).filter(each => (each?.kind === "talents") && !each.optionOf)) {
    const data = await answeredTalent(itemFrom(trait), trait, actor);
    if (!data) continue;
    data.flags["dbu-ttrpg"][FROM_PROGRESSION] = true;
    created.push(data);
  }

  if (rewritten) await actor.update({ "system.progression": fixed });
  const marks = [...adopted, ...adopt].filter(id => !removed.includes(id))
    .map(id => ({ _id: id, [`flags.dbu-ttrpg.${FROM_PROGRESSION}`]: true }));
  if (marks.length) await actor.updateEmbeddedDocuments("Item", marks);
  // One that added Options to another - Dynamic Hype's - lost: those Options with it.
  const { automateAll, addGrantedOptions, dropGrantedOptions } = await import("./racial.mjs");
  for (const item of owned.filter(each => removed.includes(each.id))) {
    const file = getTrait(sourceOf(item));
    if (file?.grantsOptions) await dropGrantedOptions(actor, file);
  }
  if (removed.length) await actor.deleteEmbeddedDocuments("Item", removed);
  if (!created.length) return;
  // Their Triggered effects start Automatic, as a Racial Trait's do - each in turn, the list being one flag.
  const made = (await actor.createEmbeddedDocuments("Item", created)) ?? [];
  for (const item of made) await automateAll(actor, item);
  // What one gives - 3D Scan Mode's Integrated Scouter - made with it, gone with it (racial.mjs, its deleteItem hook).
  for (const item of made) await grantTalentGear(actor, item, getTrait(sourceOf(item)));
  // And what adds Options to another - Dynamic Hype's - asked once that other is there too.
  for (const item of made) {
    const file = getTrait(sourceOf(item));
    if (file?.grantsOptions) await addGrantedOptions(actor, file);
  }
}

/**
 * The Talents with nowhere to come from: neither a reached Talent Addition row of the Progression tab (`fromProgression`) nor a
 * Racial Trait still held (`fromTrait` - its file's id, or an older Item's id). "You do not lose that Talent" as the Trait goes, by
 * the rule; here it goes all the same (the user's: given again by adding the Trait back and taking it off). Read after the tab is
 * synced, so one a row names is the tab's by then.
 */
export function orphanTalents(items) {
  const list = Array.from(items ?? []);
  const held = new Set(list.filter(item => item.type === "racial")
    .flatMap(item => [item.id, item.flags?.["dbu-ttrpg"]?.sourceId].filter(Boolean)));
  // A Fusion's copies come from its Fused Characters, not from a row or a Trait of its own: never orphans (fusion-make.mjs).
  return list.filter(item => (item.type === "talent") && !item.flags?.["dbu-ttrpg"]?.[FROM_PROGRESSION]
    && !item.flags?.["dbu-ttrpg"]?.fusedCopy && !held.has(item.flags?.["dbu-ttrpg"]?.fromTrait ?? ""));
}

/**
 * A held Talent made again from its file (the user's, 2026-12-19: "los textos de los efectos siguen usando la version vieja"): a Talent's
 * text and script are copied to its Item as it is gained, so a file changed since - the site's update - left the character's old. Its
 * text, Addendum, Prerequisites and Category its file's again; its script rebuilt with what was chosen for it kept (`chosen`: its own
 * choices and Options, answered from there - nothing asked), as a Racial Trait's is (racial.mjs refreshedTraitScript). An older Item whose
 * choice was never recorded keeps its script. Its Description, where rewritten on its tab, kept. The Item's changes, or null for none.
 */
export async function refreshedTalent(actor, item) {
  const trait = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  if (!trait || (trait.kind !== "talents") || trait.optionOf) return null;
  const fresh = itemFrom(trait);
  const chosen = item.system?.chosen ?? [];
  const valueOf = key => chosen.find(entry => entry.key === key)?.value;
  const choices = {};
  for (const [which, key] of [[1, trait.id], [2, `${trait.id}#2`], [3, `${trait.id}#3`], [4, `${trait.id}#4`]]) {
    const value = valueOf(key);
    if (value !== undefined) choices[which] = value;
  }
  const { answeredTalent, optionGroupsOf } = await import("./racial.mjs");
  const picked = new Set(chosen.filter(entry => entry.key === "option").map(entry => entry.value));
  const options = {};
  const optionChoices = {};
  for (const group of optionGroupsOf(trait)) {
    options[group.effect] = group.options.filter(option => picked.has(option.id)).map(option => option.id);
    for (const option of group.options) if (picked.has(option.id) && (valueOf(option.id) !== undefined)) optionChoices[option.id] = valueOf(option.id);
  }
  // Its own choice never made: left unanswered as a new one is (only the lines naming it out) - unless Options were, which that path drops.
  const unanswered = trait.choose && !(1 in choices);
  let script = null;
  if (!(unanswered && picked.size)) {
    const made = await answeredTalent(fresh, trait, actor, unanswered ? null : { choices, options, optionChoices });
    if (made) script = String(made.system.script ?? "");
  }
  const change = {};
  for (const key of ["text", "addendum", "prerequisites", "category", "race"]) {
    if (String(fresh.system[key] ?? "") !== String(item.system?.[key] ?? "")) change[`system.${key}`] = fresh.system[key];
  }
  if ((script !== null) && (script.trim() !== String(item.system?.script ?? "").trim())) change["system.script"] = script;
  if (!item.flags?.["dbu-ttrpg"]?.descriptionRewritten && (String(fresh.system.description ?? "") !== String(item.system?.description ?? ""))) {
    change["system.description"] = fresh.system.description;
  }
  return Object.keys(change).length ? change : null;
}

/** Every Talent a character holds made again from its file (refreshedTalent). How many changed. */
export async function refreshTalentScripts(actor) {
  const changes = [];
  for (const item of Array.from(actor?.items ?? []).filter(each => each.type === "talent")) {
    const change = await refreshedTalent(actor, item);
    if (change) changes.push({ _id: item.id, ...change });
  }
  if (changes.length) await actor.updateEmbeddedDocuments("Item", changes);
  return changes.length;
}

/**
 * The Traits tab's "Refresh talents": the Progression tab synced - what its rows name made, what they no longer name taken off -
 * then each Talent left with nowhere to come from named, and taken off once that is confirmed. What was done, said.
 */
export async function refreshTalents(actor) {
  if (!actor?.isOwner || (!isCharacter(actor))) return;
  const before = new Set(Array.from(actor.items ?? []).filter(item => item.type === "talent").map(item => item.id));
  await syncProgressionTalents(actor);
  const orphans = orphanTalents(actor.items);
  const escape = Handlebars.escapeExpression;
  const confirmed = orphans.length && await foundry.applications.api.DialogV2.confirm({
    window: { title: `${actor.name} - Refresh talents` },
    content: `<p>Neither a Talent Addition row of the Progression tab nor a Racial Trait you hold gives these - remove them?</p>
      <ul>${orphans.map(item => `<li>${escape(item.name)}</li>`).join("")}</ul>`,
    rejectClose: false
  });
  if (confirmed) {
    // One that added Options to another - Dynamic Hype's - lost: those Options with it.
    const { dropGrantedOptions } = await import("./racial.mjs");
    for (const item of orphans) {
      const file = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
      if (file?.grantsOptions) await dropGrantedOptions(actor, file);
    }
    await actor.deleteEmbeddedDocuments("Item", orphans.map(item => item.id).filter(id => actor.items.get(id)));
  }
  const after = new Set(Array.from(actor.items ?? []).filter(item => item.type === "talent").map(item => item.id));
  const added = [...after].filter(id => !before.has(id)).length;
  const removed = [...before].filter(id => !after.has(id)).length;
  // And each one held made again from its file - its text and script as the file now says, its choices kept (refreshedTalent).
  const rewritten = await refreshTalentScripts(actor);
  ui.notifications.info(`${actor.name}: Talents refreshed - ${added} added, ${removed} removed`
    + `${(orphans.length && !confirmed) ? `, ${orphans.length} with no source kept` : ""}${rewritten ? `, ${rewritten} brought up to their files` : ""}.`);
}

/**
 * A Talent's `grantsGear`: the Basic Items it gives as it is gained - at `grantsGearDC`, where the Item's Craft DC is a choice, and
 * Integrated with `grantsGearIntegrated` (Active where there is room) - each marked as given by it.
 */
export async function grantTalentGear(actor, item, file) {
  const ids = String(file?.grantsGear ?? "").split(",").map(id => id.trim()).filter(Boolean);
  if (!ids.length) return;
  const { gearItemFrom, atCraftDC } = await import("./gear.mjs");
  const { activeIntegrated, integratedKind, INTEGRATED_ACTIVE } = await import("./integrated.mjs");
  const { default: DBUCharacterData } = await import("./data/actor-character.mjs");
  const made = [];
  for (const id of ids) {
    const definition = getTrait(id);
    if (!definition) continue;
    const data = gearItemFrom(definition, actor);
    const dc = String(file.grantsGearDC ?? "").trim();
    if (dc && (data.system.craftDCChoices ?? []).includes(dc)) {
      const at = atCraftDC(data.system, dc, DBUCharacterData.DIFFICULTIES);
      data.system.craftDC = at.craftDC;
      data.system.scan = at.scan;
    }
    if (["yes", "true"].includes(String(file.grantsGearIntegrated ?? "").trim().toLowerCase())) {
      data.system.integrated = true;
      const kind = integratedKind({ type: "gear", system: data.system });
      data.system.equipped = Boolean(kind) && (activeIntegrated(actor.items.contents, kind).length < (INTEGRATED_ACTIVE[kind] ?? 0));
    }
    data.flags = { ...(data.flags ?? {}), "dbu-ttrpg": { ...(data.flags?.["dbu-ttrpg"] ?? {}), grantedBy: item.id } };
    made.push(data);
  }
  if (made.length) await actor.createEmbeddedDocuments("Item", made);
}

/**
 * A Talent's `grantsGearRepaired: yes`: what it gave, destroyed, is repaired upon leaving a Combat Encounter - 3D Scan Mode (3)'s "If it
 * is destroyed, it is repaired upon leaving a Combat Encounter" (the site's update, checklist 2026-12-18). Its Break Value whole as well.
 * The pieces repaired, by name.
 */
export async function repairGrantedGear(actor) {
  const items = Array.from(actor?.items ?? []);
  const givers = new Set(items.filter(item => (item.type === "talent")
    && ["yes", "true"].includes(String(getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.grantsGearRepaired ?? "").trim().toLowerCase())).map(item => item.id));
  if (!givers.size) return [];
  const broken = items.filter(item => (item.type === "gear") && givers.has(item.flags?.["dbu-ttrpg"]?.grantedBy ?? "")
    && item.system?.crafted?.destroyed);
  if (!broken.length) return [];
  await actor.updateEmbeddedDocuments("Item", broken.map(item => ({ _id: item.id, "system.crafted.destroyed": false,
    "system.crafted.breakLost": 0 })));
  return broken.map(item => item.name);
}

/**
 * What a Talent Addition row offers: every Talent written, by Category in the published order - but those another row took
 * and those a Racial Trait gave ("You can take each Talent only once").
 */
export function talentChoicesFor(actor, entry) {
  const taken = new Set([...(actor.system.progression ?? []), ...(actor.system.characterPerks ?? [])]
    .filter(other => (other !== entry) && (other.choice === "Talent Addition")).map(other => other.talent).filter(Boolean));
  for (const item of actor.items ?? []) {
    if ((item.type === "talent") && item.flags?.["dbu-ttrpg"]?.fromTrait) taken.add(item.flags["dbu-ttrpg"].sourceId);
  }
  const groups = new Map();
  for (const { trait, label } of sortedTalents()) {
    if (taken.has(trait.id) && (trait.id !== entry.talent)) continue;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push({ value: trait.id, label: trait.name, selected: trait.id === entry.talent });
  }
  return [...groups].map(([label, options]) => ({ label, options }));
}

/**
 * Every Talent file in the published order, each with its Category's label - sorted once, not for every Talent Addition row of every
 * render (the user's: the sheet was slow). The files are read once a session; a different set of them sorts again.
 */
let sortedCache = { key: "", list: [] };
function sortedTalents() {
  const files = talentFiles();
  const key = `${files.length}:${files.map(trait => trait.id).join(",")}`;
  if (sortedCache.key === key) return sortedCache.list;
  const list = [...files].sort(compareTalents).map(trait => {
    const category = talentCategoryOf(trait);
    return { trait, label: category ? (category.raceLabel ? `${category.label} - ${category.raceLabel}` : category.label) : "Other" };
  });
  sortedCache = { key, list };
  return list;
}

/** The Talent Items a character owns, in the order the Talents are published: by Category, then within it. */
export function ownedTalents(actor) {
  return actor.items
    .filter(item => item.type === "talent")
    .sort(compareTalents);
}

/** Where the published Talents live once imported. */
const PACK = "dbu-ttrpg.talents";

/** What a Trait file becomes as an Item - also a Talent a Racial Trait gives (racial.mjs). */
export function talentItemFrom(trait) {
  return itemFrom(trait);
}

function itemFrom(trait) {
  return {
    name: trait.name,
    type: "talent",
    // Kept so a re-import can recognise this Talent again. Matching by name meant a
    // renamed Talent came back as a duplicate and an edited one could never be updated,
    // because nothing tied the Item to the file it came from.
    flags: { "dbu-ttrpg": { sourceId: trait.id } },
    system: {
      description: trait.description ?? "",
      // Read off its file as a list where it names several ("Artful Strike, Insight Score of 6+") - written back as it reads.
      prerequisites: [].concat(trait.prerequisites ?? []).join(", "),
      // Its Talent Category: the file's `talentCategory:`, or its name's.
      category: talentCategoryOf(trait)?.id ?? "",
      race: talentCategoryOf(trait)?.race ?? "",
      text: trait.text ?? "",
      addendum: trait.addendum ?? "",
      script: trait.script ?? ""
    }
  };
}

/**
 * Fill the Talents compendium from the files, so there is something to drag.
 *
 * The pack ships empty - a compendium is a binary database, not something that can be
 * written by hand - so it is populated here. Talents already in it are left alone: a GM
 * may have edited one, and importing again must not undo that.
 */
export async function importCoreTalents() {
  const pack = game.packs.get(PACK);
  if (!pack) {
    ui.notifications.error("The DBU Talents compendium is missing.");
    return;
  }
  if (pack.locked) {
    ui.notifications.warn("The DBU Talents compendium is locked. Unlock it and try again.");
    return;
  }

  const index = await pack.getIndex({ fields: ["flags.dbu-ttrpg.sourceId"] });
  // getIndex returns a Collection, which is not an Array: it has map and filter but
  // not flatMap, so it is spread before being treated as one.
  const existing = new Set([...index].flatMap(entry =>
    [entry.flags?.["dbu-ttrpg"]?.sourceId, entry.name].filter(Boolean)));

  const available = talentFiles();
  if (!available.length) {
    ui.notifications.error(
      "No Talents were read from traits/talents/. Check the console for why."
    );
    return;
  }

  const missing = available.filter(trait =>
    !existing.has(trait.id) && !existing.has(trait.name));

  if (!missing.length) {
    ui.notifications.info("Every core talent is already in the compendium.");
    return;
  }

  await Item.implementation.createDocuments(missing.map(itemFrom), { pack: PACK });
  ui.notifications.info(`Imported ${missing.length} core talent(s) into the compendium.`);
}

/**
 * Read every Talent back from its file, overwriting what is in the compendium.
 *
 * The counterpart to leaving edits alone above. A file is the source a Trait was
 * written in, so there has to be a way to say "take that version" - and doing it on a
 * button rather than silently means a GM's own edits are never lost by surprise.
 */
export async function reloadCoreTalents() {
  const pack = game.packs.get(PACK);
  if (!pack || pack.locked) {
    ui.notifications.warn("The DBU Talents compendium is missing or locked.");
    return;
  }

  const index = await pack.getIndex({ fields: ["flags.dbu-ttrpg.sourceId"] });
  const byId = new Map([...index]
    .map(entry => [entry.flags?.["dbu-ttrpg"]?.sourceId ?? entry.name, entry._id])
    .filter(([key]) => key));

  const updates = [];
  const creations = [];

  for (const trait of talentFiles()) {
    const id = byId.get(trait.id) ?? byId.get(trait.name);
    if (id) updates.push({ _id: id, ...itemFrom(trait) });
    else creations.push(itemFrom(trait));
  }

  if (updates.length) await Item.implementation.updateDocuments(updates, { pack: PACK });
  if (creations.length) await Item.implementation.createDocuments(creations, { pack: PACK });

  ui.notifications.info(
    `Reloaded ${updates.length} talent(s) from their files, and added ${creations.length}.`
  );
}
