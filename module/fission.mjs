/**
 * Fission (dbu-rpg.com/fission/, the owner's link, 2026-12-22): Settings' button - two copies of a character, "(Good)" and "(Evil)" after its
 * name, each with its Fission Trait (traits/other/fission/) and its Alignment, Pure Good or Pure Evil. The character split is left as it was.
 *
 * The copies are whole, made as Settings' Import makes a new one (character-file.mjs). The table's: the 2 Karma Points, its Prerequisites, its
 * Actions or minutes; what each half is left without (Transformations, Techniques, another Racial Factor); the Life-Link; who plays which.
 */

import { CHARACTER_TYPES } from "./actor-types.mjs";
import { tiesKept } from "./character-file.mjs";

/** What ties a character to another as it is played - Possessed, a Fusion of Ki, counted on its Master's Unique Ability: the original's alone. */
const TIES = Object.freeze(["possessedBy", "kiLink", "fusionOfKi", "countedOn"]);

export const FISSION_GROUP = "fission";
/** The two halves: what is written after the name, the Trait, the Alignment (data/actor-character.mjs ALIGNMENTS). */
export const HALVES = Object.freeze([
  { suffix: "(Good)", trait: "paragon", alignment: 2 },
  { suffix: "(Evil)", trait: "renegade", alignment: -2 }
]);

/** Whether this sheet splits: a character's of any kind but a Fusion, whose copy would hold the same two Fused Characters. */
export function maySplit(actor) {
  return CHARACTER_TYPES.includes(actor?.type) && (actor.type !== "fusion");
}

/** One half's data: everything of the original's but which Actor it is, its Minions - a Minion has one Master - and a Fission Trait it had. */
export function halfData(actor, half) {
  const source = actor.toObject();
  for (const key of ["_id", "sort"]) delete source[key];
  const name = `${actor.name} ${half.suffix}`;
  const flags = { ...(source.flags ?? {}), "dbu-ttrpg": Object.fromEntries(Object.entries(source.flags?.["dbu-ttrpg"] ?? {}).filter(([key]) => !TIES.includes(key))) };
  // Split in the middle of a fight: held by nobody and holding nobody, whoever the original grapples - and in no Fusion of Ki.
  const played = { grapple: { partner: "", role: "" }, states: Object.fromEntries(Object.entries(source.system?.states ?? {}).filter(([key]) => key !== "fusion-of-ki")) };
  const fission = item => (item.type === "racial") && ((item.system?.other === FISSION_GROUP) || HALVES.some(each => each.trait === item.flags?.["dbu-ttrpg"]?.sourceId));
  return { ...source, name, flags, prototypeToken: { ...(source.prototypeToken ?? {}), name, actorLink: true },
    system: { ...tiesKept(source.system, () => true, { fresh: true }), ...played, alignment: half.alignment },
    items: (source.items ?? []).filter(item => !fission(item)) };
}

/** Split: both made, in the original's folder, its owners theirs. The two Actors, or null where it was not done. */
export async function splitCharacter(actor) {
  if (!maySplit(actor)) return null;
  if (!game.user.can("ACTOR_CREATE")) {
    ui.notifications.warn("You may not make Actors in this world: ask the ARC to split them.");
    return null;
  }
  const { getTrait } = await import("./effects/traits.mjs");
  const { addRacialTrait } = await import("./racial.mjs");
  const made = [];
  for (const half of HALVES) {
    // `noHook`: what a character made from nothing is given, this one has. Its Items' ids kept: they name each other by them.
    const copy = await Actor.implementation.create(halfData(actor, half), { noHook: true, keepEmbeddedIds: true });
    if (!copy) continue;
    await addRacialTrait(copy, getTrait(half.trait));
    made.push(copy);
  }
  if (made.length) ui.notifications.info(`${actor.name} split: ${made.map(each => each.name).join(" and ")}.`);
  return made;
}

/** Settings' Fission: asked before it makes anything. */
export async function askFission(actor) {
  const escape = Handlebars.escapeExpression;
  const go = await foundry.applications.api.DialogV2.confirm({ classes: ["dbu-dialog"], window: { title: `Fission - ${actor.name}` },
    content: `<p>Two characters are made: <b>${HALVES.map(half => escape(`${actor.name} ${half.suffix}`)).join("</b> and <b>")}</b>.</p>
      <p class="dbu-respond-hint">${escape(actor.name)} stays as it is.</p>`, rejectClose: false });
  return go ? splitCharacter(actor) : null;
}
