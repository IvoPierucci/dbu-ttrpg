/**
 * A Racial or Other Trait held but not applying right now - its effects not gathered, what it gave not in use. No imports: the
 * effects' own gathering asks it (registry.mjs).
 *
 * - The Bestial Limit's (racial.mjs bestialLimit): set aside while the Bestial Trait it gave way to is held.
 * - Were-Beast's (Beast-Man): the Were-Traits apply only in a Combat Round they were chosen for (4); the Normal Trait not in one.
 * - Wild Child's: a Pseudo-Bestial Trait applies only while you have access to it - (4), (5) - till the start of your next turn.
 * - Disguised Shadow's (2): Personified Dragon Ball's Bestial Trait, not in the Normal State (transformations.mjs inNormalState).
 * - Shapeshift's (chat.mjs applyShape): a Body-Category Secondary Racial Trait exchanged for a Bestial Trait, while the shape holds; and
 *   a Bestial Trait it gave, once it does not (its Shapeshift ended, or gone).
 *
 * The reason, or "".
 */
/**
 * A Transformation Trait's own question - is its Transformation in use, with the Stacks and the Mastery it asks for? - asked of
 * transformations.mjs, which registers it (useTransformationGate) so that this file still imports nothing.
 */
let transformationGate = null;

/**
 * What the effects language asks of Transformations (effects/conditions.mjs), answered by transformations.mjs, which registers each - so
 * that neither this file nor conditions.mjs imports it.
 */
const transformationQuestions = new Map();
export function useTransformationQuestion(name, answer) {
  transformationQuestions.set(name, answer);
}
export function transformationQuestion(name, ...args) {
  const answer = transformationQuestions.get(name);
  return answer ? answer(...args) : false;
}

/** Whether one is at Long Range from the other, asked by the effects language - maneuvers.mjs atLongRange, which registers itself. */
let longRange = null;
export function useLongRange(answer) {
  longRange = answer;
}
export function longRangeBetween(actor, target) {
  return longRange ? longRange(actor, target) : false;
}

export function useTransformationGate(gate) {
  transformationGate = gate;
}

export function traitAside(item, items, actor = item?.parent) {
  const flags = item?.flags?.["dbu-ttrpg"] ?? {};
  const list = Array.from(items ?? []);
  // A Transformation's Trait (transformations.mjs): "outside of the Transformation you don't have its Traits" (the user's).
  if (item?.system?.transformation) return transformationGate ? transformationGate(item, list, actor) : "transformation";
  // Given by a Transformation's Trait - Monstrous Ascension's "a Monstrous Trait ... a Bestial Trait to gain access to while in this
  // Transformation": had while that Trait applies, not outside it.
  const giver = flags.grantedBy ? list.find(other => other.id === flags.grantedBy) : null;
  if (giver?.system?.transformation && (transformationQuestion("traitApplies", giver, list) !== true)) return "transformation";
  // Given by a Transformation itself - a Metamorphosis Stage's Evolution Traits, "to possess while in that Stage": had while it is in use.
  if ((giver?.type === "transformation") && (transformationQuestion("itemInUse", giver) !== true)) return "transformation";
  // And counted once (Double Dip) where it is had already - the Evolution Trait Overwhelming Fighter gave picked for a Transformation too, or picked twice.
  if (giver?.type === "transformation") {
    const sourceOf = other => other?.flags?.["dbu-ttrpg"]?.sourceId ?? "";
    const given = other => list.find(each => each.id === other?.flags?.["dbu-ttrpg"]?.grantedBy)?.type === "transformation";
    const at = list.indexOf(item);
    if (list.some((other, index) => (other !== item) && (other.type === "racial") && sourceOf(other) && (sourceOf(other) === flags.sourceId)
      && (given(other) ? ((at >= 0) && (index < at) && !traitAside(other, items, actor)) : !traitAside(other, items, actor)))) return "double";
  }
  // A Wild Card (Whimsical Majin's Wild and Wondrous): had while it is switched on, not otherwise (chat.mjs wildCards).
  if (flags.wildCard && !flags.wildOn) return "wild";
  // A Villainous Trait switched off - by hand, or by a Weakpoint hit: had, and doing nothing (the user's).
  if (flags.villainousOff) return "villainous";
  if (flags.bestialOff && list.some(other => other.id === flags.bestialOff)) return "bestial";
  // Shapeshift: "Exchange one of your Body-Category Secondary Racial Traits for a Bestial Trait of your choice" - the one exchanged
  // off while a Shapeshift in use lists it; the one it gave off once that Shapeshift is not in use (or gone).
  if ((item?.type === "racial") && list.some(other => (other.type === "maneuver") && other.system?.unique?.shapeshift
    && other.system.unique.applied && (other.system.unique.shapeSwaps ?? []).some(swap => swap?.racial === item.id))) return "shapeshift";
  if (flags.shapeshiftGiven && !(giver?.system?.unique?.shapeshift && giver.system.unique.applied)) return "shapeshift";
  if (flags.wereTrait || flags.normalTrait) {
    const chosen = actor?.getFlag?.("dbu-ttrpg", "wereChoice");
    const round = `${globalThis.game?.combat?.id ?? "none"}:${globalThis.game?.combat?.round ?? 0}`;
    // Or a Custom Buff's "Get Were-Traits" switched on: the Were-Traits whatever the Round's choice, out of an Encounter too.
    // Read off its rows - no imports here.
    const forced = Array.from(actor?.system?.customBuffs ?? []).some(buff => buff?.active && (buff.effect === "wereTraits"));
    const were = forced || ((chosen?.round === round) && (chosen.kind === "were"));
    if (flags.wereTrait && !were) return "were";
    if (flags.normalTrait && were) return "normal";
  }
  if ((item?.system?.other === "bestial") && flags.grantedBy
    && (list.find(other => other.id === flags.grantedBy)?.flags?.["dbu-ttrpg"]?.sourceId === "personified-dragon-ball")
    && list.some(other => (other.type === "racial") && (other.flags?.["dbu-ttrpg"]?.sourceId === "disguised-shadow"))
    && (transformationQuestion("normalState", actor ?? item?.parent) === true)) return "disguised";
  if (item?.system?.other === "pseudo-bestial") {
    const access = actor?.getFlag?.("dbu-ttrpg", "pseudoAccess");
    if (!access?.all && !(access?.ids ?? []).includes(item.id)) return "pseudo";
  }
  return "";
}
