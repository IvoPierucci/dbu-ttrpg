/**
 * The questions a Unique Ability asks through a window - kept apart from module/unique.mjs, whose rules are
 * read by harnesses with no Foundry to open a window in.
 */

const LABELS = { basic: "Basic Item", apparel: "Apparel", weapon: "Weapon" };

/**
 * What a Restriction asks for when it is applied, where it asks - Limited Creation's "Select either Basic Item,
 * Apparel, or Weapon". "" when it asks nothing; null when the question was put away.
 */
export async function askRestrictionChoice(definition, name) {
  const choices = (Array.isArray(definition?.choices) ? definition.choices : String(definition?.choices ?? "").split(","))
    .map(each => String(each).trim()).filter(Boolean);
  if (!choices.length) return "";
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: name ?? definition?.name ?? "Restriction" },
    content: "",
    buttons: [...choices.map(choice => ({ action: choice, label: LABELS[choice] ?? choice })),
      { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  if (!choices.includes(picked)) return null;
  // Specific Form: "Select a specific Size Category and 0~2 specific Bestial Traits" - kept as "size|bestial,bestial".
  if (definition?.shapeFixed !== true) return picked;
  const bestial = await askFormBestial(definition?.name ?? name ?? "Specific Form");
  if (bestial === null) return null;
  return bestial.length ? `${picked}|${bestial.join(",")}` : picked;
}

/** Specific Form's Bestial Traits: none to two, ticked - the Pseudo-Bestial not among them. Null when put away. */
async function askFormBestial(title) {
  const { traitsOfKind } = await import("./effects/traits.mjs");
  const escape = Handlebars.escapeExpression;
  const offered = traitsOfKind("other").filter(each => (each.owner === "bestial") && !each.optionOf)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${title} - Bestial Traits (0~2)` },
    content: offered.map(each => `<label class="dbu-respond-option"><input type="checkbox" name="${escape(each.id)}"/>
      <span class="dbu-respond-name">${escape(each.name)}</span></label>`).join(""),
    buttons: [{ action: "take", label: "Take", default: true, callback: (event, button, dialog) =>
      offered.filter(each => dialog.element.querySelector(`input[name="${CSS.escape(each.id)}"]`)?.checked).map(each => each.id) },
    { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  if (!Array.isArray(picked)) return null;
  if (picked.length > 2) ui.notifications.warn(`${title}: two Bestial Traits at most - the first two kept.`);
  return picked.slice(0, 2);
}
