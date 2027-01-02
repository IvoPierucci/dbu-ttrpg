/**
 * The Favored Technique: which of a character's Signature Techniques it is - its Talent's choice - and the Advantages given to it: the
 * Talent's own (Favored Technique (2)) and those of any Trait that chooses one for it (its file's `choose: favoredAdvantage`).
 *
 * Read by the Technique itself (data/item-maneuver.mjs, technique.mjs) and by its attack, so nothing here asks Foundry for anything.
 */

import { getTrait } from "./effects/traits.mjs";

const TALENT = "favored-technique";
const SCOPE = "dbu-ttrpg";

const chosenOf = (item, key) => (item?.system?.chosen ?? []).find(entry => entry.key === key)?.value ?? "";

function talentOf(actor) {
  return Array.from(actor?.items ?? []).find(each => (each.type === "talent") && (each.flags?.[SCOPE]?.sourceId === TALENT)) ?? null;
}

/** The Item id of the character's Favored Technique, or "" - none chosen yet. */
export function favoredTechniqueId(actor) {
  return chosenOf(talentOf(actor), TALENT);
}

/** Favored Technique (1): whether this Item is the character's Favored Technique. */
export function isFavoredTechnique(actor, itemId) {
  return Boolean(itemId) && (favoredTechniqueId(actor) === itemId);
}

/** The Advantage that has another Technique count as the Favored one, too. */
const VARIANT = "technique-variant";

/** Technique Variant's Requirement: "the same Foundation as your Favored Technique, but is not your Favored Technique". */
export function variantFits(actor, itemId, foundation) {
  const id = favoredTechniqueId(actor);
  const favored = Array.from(actor?.items ?? []).find(each => each.id === id)?.system?.signature?.foundation ?? "";
  return Boolean(id) && (itemId !== id) && Boolean(favored) && (favored === foundation);
}

/**
 * Whether a Technique counts as the Favored one for an effect of theirs: it is, or has Technique Variant - "also considered your Favored
 * Technique for your effects (except effects that refer to your Favored Technique's TP Cost or would modify the Advantages possessed by this
 * Signature Technique)": those ask isFavoredTechnique.
 */
export function countsAsFavored(actor, itemId) {
  if (!itemId) return false;
  if (isFavoredTechnique(actor, itemId)) return true;
  const item = Array.from(actor?.items ?? []).find(each => each.id === itemId);
  const has = (item?.system?.signature?.features ?? []).some(entry => entry?.id === VARIANT) || (item?.system?.advantages ?? []).includes(VARIANT);
  return has && variantFits(actor, itemId, item.system?.signature?.foundation ?? "");
}

/** Every Technique of theirs that counts as the Favored one, itself first. */
export function favoredTechniques(actor) {
  const id = favoredTechniqueId(actor);
  return Array.from(actor?.items ?? []).filter(each => (each.type === "maneuver") && countsAsFavored(actor, each.id))
    .sort((a, b) => (b.id === id) - (a.id === id));
}

/** What a Technique is worth, told by technique.mjs as it loads: this file and the character's data are read before it. */
let worthOf = null;
export function useTechniqueWorth(read) {
  worthOf = read;
}

/** The TP Cost of the character's Favored Technique, or 0 - Technique Dedication (3), (5). */
export function favoredTechniqueTP(actor, slots = actor?.system?.effects?.slots) {
  const item = Array.from(actor?.items ?? []).find(each => each.id === favoredTechniqueId(actor));
  return (item?.system?.signature?.profile && worthOf) ? Math.max(0, Number(worthOf(item, slots)) || 0) : 0;
}

/** Whether an Item is one an Advantage of the Favored Technique hangs on - read again as it comes, goes or is chosen anew. */
export function shapesFavored(item) {
  const id = item?.flags?.[SCOPE]?.sourceId ?? "";
  return (id === TALENT) || (getTrait(id)?.choose === "favoredAdvantage");
}

/**
 * The Advantages given to this Item as the Favored Technique, each once: {id, choice, given} - `choice` the Advantage's own (Trick Attack's
 * Skill), `given` what gave it. [] where it is not the Favored Technique - another's copy of it never is.
 */
export function favoredGifts(item) {
  const actor = item?.parent;
  if (!actor?.items || !item.id || !isFavoredTechnique(actor, item.id)) return [];
  const talent = talentOf(actor);
  const gifts = [{ id: chosenOf(talent, `${TALENT}#2`), choice: chosenOf(talent, `${TALENT}#3`), given: "Favored Technique" }];
  for (const each of Array.from(actor.items)) {
    const trait = (each.type === "racial") ? getTrait(each.flags?.[SCOPE]?.sourceId ?? "") : null;
    if (trait?.choose !== "favoredAdvantage") continue;
    gifts.push({ id: chosenOf(each, trait.id), choice: chosenOf(each, `${trait.id}#3`), given: trait.name });
  }
  return gifts.filter((gift, at) => gift.id && (gifts.findIndex(other => other.id === gift.id) === at));
}

/**
 * The Disadvantage a Trait that chose this Technique as its own puts on it, whole and not to be taken off (`chosenTechniqueGives: <id> <ranks> <choice>` -
 * "must possess 2 Ranks of the Restriction - Transformation Disadvantage ... which cannot be removed by any means"): at its own TP Cost.
 */
export function chosenTechniqueGifts(item) {
  if (!item?.id) return [];
  return Array.from(item.parent?.items ?? []).filter(each => each.type === "racial").flatMap(each => {
    const trait = getTrait(each.flags?.[SCOPE]?.sourceId ?? "");
    if (!trait?.chosenTechniqueGives || !(each.system?.chosen ?? []).some(entry => (entry.key === trait.id) && (entry.value === item.id))) return [];
    const [id, ranks, choice = ""] = String(trait.chosenTechniqueGives).trim().split(/\s+/);
    return [{ id, ranks: Math.max(1, Number(ranks) || 1), choice, given: trait.name }];
  }).filter((gift, at, all) => all.findIndex(other => other.id === gift.id) === at);
}
