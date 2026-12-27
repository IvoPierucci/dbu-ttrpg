/**
 * Who holds a character - each Binding, each Internal Assault's Debilitated, each God Bind on them, an entry each: `boundBy`, `debilitatedBy`,
 * `godBoundBy` on whoever is held. One alone was kept, and a second one's took the first's place: its holder's upkeep no longer asked, or paid
 * for nothing, and the first let go as the second ended (found 2026-12-27). No imports: read from anywhere.
 */

/** Every one of that kind on them. A mark from before the list is one entry. */
export function holdersOf(actor, mark) {
  const held = actor?.getFlag?.("dbu-ttrpg", mark);
  return Array.isArray(held) ? held.filter(Boolean) : held ? [held] : [];
}

const theirs = (entry, by, itemId) => (entry?.by === by) && (!itemId || !entry.itemId || (entry.itemId === itemId));

/** That holder's own entry, or null. */
export const holdBy = (actor, mark, by, itemId = "") => holdersOf(actor, mark).find(entry => theirs(entry, by, itemId)) ?? null;

/** The list with that holder's entry on it - once -, and without it. */
export const holdersWith = (actor, mark, entry) => [...holdersWithout(actor, mark, entry.by, entry.itemId), entry];
export function holdersWithout(actor, mark, by, itemId = "") {
  return holdersOf(actor, mark).filter(entry => !theirs(entry, by, itemId));
}
