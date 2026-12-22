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
