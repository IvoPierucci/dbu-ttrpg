/**
 * Sign of Mastery (4) where the Favored Technique is not made through the attack window: a Duel's Initiating Attack (chat.mjs
 * askInitiatingAttack) and a United Attack (united-attack.mjs joinUnitedAttack). Which of its Disadvantages is ignored is a list on the
 * Technique's own row there - the one that keeps it from being used picked already, where one does.
 *
 * Whether one may be, and what it is of, is technique-use.mjs's.
 */

import { disadvantagesOf, ignoringDisadvantage, mayIgnoreDisadvantage, waivedDisadvantage } from "./technique-use.mjs";
import { featureDef } from "./technique.mjs";

const escape = text => Handlebars.escapeExpression(String(text ?? ""));

/** What may be ignored on it now: {ids, forced} - `forced` where it could not be used otherwise, `ids` that one alone. */
export function ignorableNow(actor, technique, via) {
  const forced = waivedDisadvantage(actor, technique, { via });
  if (forced) return { ids: [forced], forced: true };
  return { ids: mayIgnoreDisadvantage(actor, technique) ? disadvantagesOf(technique) : [], forced: false };
}

/** Its features and what was taken off them with that one ignored, as a declaration carries them: Inefficiency's Ki off with it. */
export function declaredIgnoring(technique, id) {
  const had = technique.advantages ?? [];
  return { advantages: ignoringDisadvantage(technique, id).advantages ?? [], ...(id ? { trimmed: had.filter(each => each === id) } : {}) };
}

/** The list on its row - "" where nothing may be ignored. `costOf`: its Ki with that one ignored, for the row's. */
export function ignorePick(technique, { ids, forced }, costOf, tip = "") {
  if (!ids.length) return "";
  const option = (id, label) => `<option value="${escape(id)}" data-ki="${costOf(id)}">${escape(label)}</option>`;
  return `<select data-ignore="${escape(technique.itemId)}" data-tooltip="${escape(`${tip}${forced ? " - it cannot be used otherwise" : ""}`)}">${
    forced ? "" : option("", "Ignore a Disadvantage")}${ids.map(id => option(id, `${featureDef(id)?.name ?? id} ignored`)).join("")}</select>`;
}

/** The lists wired: one changed picks its Technique, and its row says the Ki it now costs. */
export function wireIgnorePicks(root) {
  for (const select of root.querySelectorAll("[data-ignore]")) {
    select.addEventListener("change", () => {
      const row = select.closest("label");
      const radio = row?.querySelector('input[type="radio"]');
      if (radio && !radio.disabled) radio.checked = true;
      const note = row?.querySelector(".dbu-technique-note");
      if (note) note.textContent = `${select.selectedOptions[0]?.dataset.ki ?? 0} KP`;
    });
  }
}

/** Which was picked on that Technique's row, or "". */
export function ignorePicked(root, itemId) {
  return [...root.querySelectorAll("[data-ignore]")].find(select => select.dataset.ignore === itemId)?.value ?? "";
}

/** Its once a Round, spent. */
export async function spendIgnored(actor) {
  await actor.setFlag("dbu-ttrpg", "ignoredDisadvantageRound", `${game.combat?.id ?? "none"}:${game.combat?.round ?? 0}`);
}
