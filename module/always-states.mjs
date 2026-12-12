/**
 * States an effect keeps on: "You are always in the God Ki Special State" (the Slot `godKi.always`).
 *
 * A State is what the character holds, not what is derived from them, so an effect that is only ever read cannot enter one: after anything
 * of theirs changes, the active GM's client enters it where it is not had - not while Defeated - and leaves it as the effect goes.
 */

/** Which State each Slot keeps on. */
const ALWAYS = Object.freeze({ "godKi.always": "god-ki" });

const syncing = new Set();

/** The character's States as those effects say. Remembered on them (`alwaysStates`), so only what was entered here is left here. */
export async function syncAlwaysStates(actor) {
  if (!actor?.system?.effects || syncing.has(actor.uuid)) return;
  const kept = actor.getFlag?.("dbu-ttrpg", "alwaysStates") ?? [];
  const wanted = Object.entries(ALWAYS).filter(([slot]) => actor.system.effects.slots?.[slot] === true).map(([, state]) => state);
  if (!kept.length && !wanted.length) return;
  const has = state => (Number(actor.system.states?.[state]) || 0) > 0;
  const enter = actor.system.defeated ? [] : wanted.filter(state => !has(state));
  const leave = kept.filter(state => !wanted.includes(state));
  if (!enter.length && !leave.length && (kept.length === wanted.length)) return;
  syncing.add(actor.uuid);
  try {
    const { setState } = await import("./conditions.mjs");
    for (const state of enter) await setState(actor, state, 1);
    for (const state of leave) if (has(state)) await setState(actor, state, 0);
    await actor.setFlag("dbu-ttrpg", "alwaysStates", wanted);
  } finally {
    syncing.delete(actor.uuid);
  }
}

export function registerAlwaysStateHooks() {
  const sync = document => {
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;
    const actor = (document?.documentName === "Item") ? document.parent : document;
    if (actor?.documentName === "Actor") syncAlwaysStates(actor);
  };
  Hooks.on("updateActor", sync);
  for (const event of ["createItem", "updateItem", "deleteItem"]) Hooks.on(event, sync);
}
