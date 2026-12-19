/**
 * A Maneuver's own choices, made once and kept - an Options tab on its sheet, as a Trait's (the user's, 2026-12-19):
 * - the Tail Attack's tail: "When you first gain access to this Special Maneuver, you may select one of these additional effects";
 * - God Strike's Profile: "Upon gaining access to this God Maneuver, select a Profile";
 * - God Finisher's Signature Technique: "Upon gaining access to this God Maneuver, create a Signature Technique" - one of theirs
 *   that fits (50 TP or less, Required State (God Ki)), or a new one (the user's, 2026-12-19: "Elegir entre las que ya tengo o
 *   crear una nueva").
 * A choice not made yet waits in amber on the sheet's tab and over the character's Maneuvers tab, whichever type is open. The first
 * use still asks one not made (use-maneuver.mjs).
 */

import { PROFILES, TAIL_VARIANTS, profileOpen } from "./maneuvers.mjs";
import { godFinisherProblem, signatureOf } from "./technique.mjs";

/** God Finisher's "Create a new one". */
export const CREATE_TECHNIQUE = "create";

/**
 * Its choices, each `{ key, label, tip, current, options: [{ value, label, selected }] }` - `current` what is chosen, named, "" while
 * not. None for a Maneuver that asks nothing.
 */
export function maneuverOptionRows(item) {
  const system = item?.system ?? {};
  const rows = [];
  const row = (key, label, tip, value, options) => {
    const chosen = options.find(option => option.value === value);
    rows.push({ key, label, tip, current: chosen?.label ?? "", options: options.map(option => ({ ...option, selected: option === chosen })) });
  };
  if (system.tailAttack) {
    row("tail", "Tail", "The additional effect chosen when you first gained access to this Maneuver: the second Profile it may be made "
      + "with, and what that Profile adds to its Ki Point Cost.", system.tailVariant ?? "",
      [...Object.entries(TAIL_VARIANTS).map(([value, variant]) => ({ value, label: `${variant.label} - ${variant.tip}` })),
        { value: "none", label: "None - the Simple Profile only" }]);
  }
  if (system.godStrike) {
    const value = system.godStrikeProfile ?? "";
    row("godStrikeProfile", "Profile", "The Profile selected when you gained access to God Strike. Its DKP Cost is 1/4 (rounded up) of "
      + "this Profile's KP Cost.", value, Object.entries(PROFILES).filter(([key]) => (key === value) || profileOpen(item.actor, key))
      .map(([key, profile]) => ({ value: key, label: profile.label ?? key })));
  }
  if (system.godFinisher && item.actor) {
    const techniques = godFinisherCandidates(item.actor);
    row("godFinisher", "Signature Technique", "The one God Finisher uses, and only through it: 50 TP or less, Required State (God Ki), "
      + "no Technique Points spent on it. One of yours that fits, or a new one built.",
      techniques.find(each => each.system.signature?.godFinisher)?.id ?? "",
      [...techniques.map(each => ({ value: each.id, label: each.name })), { value: CREATE_TECHNIQUE, label: "Create a new one" }]);
  }
  return rows;
}

/** Its choices still waiting - what the amber marks. */
export function maneuverPending(item) {
  return maneuverOptionRows(item).filter(row => !row.current);
}

/**
 * The Signature Techniques God Finisher may use: theirs, 50 TP or less with Required State (God Ki) (technique.mjs godFinisherProblem) -
 * and the one it uses now, whatever it has become.
 */
export function godFinisherCandidates(actor) {
  return Array.from(actor?.items ?? []).filter(item => (item.type === "maneuver") && (item.system.tags ?? []).includes("signature")
    && !item.system.signatureTechnique && (item.system.signature?.godFinisher || !godFinisherProblem(signatureOf(item))));
}

/** One chosen on the sheet. God Finisher's: that Technique its, no other - or a new one made and its builder opened. */
export async function setManeuverOption(item, key, value) {
  if (key === "tail") return item.update({ "system.tailVariant": (value === "none") || TAIL_VARIANTS[value] ? value : "" });
  if (key === "godStrikeProfile") return item.update({ "system.godStrikeProfile": PROFILES[value] ? value : "" });
  const actor = item.actor;
  if ((key !== "godFinisher") || !actor) return;
  // One at a time: the one before is a Signature Technique as any again (its TP its own).
  const before = Array.from(actor.items).filter(each => (each.type === "maneuver") && each.system.signature?.godFinisher && (each.id !== value));
  if (before.length) await actor.updateEmbeddedDocuments("Item", before.map(each => ({ _id: each.id, "system.signature.godFinisher": false })));
  if (value === CREATE_TECHNIQUE) {
    const { createGodFinisherTechnique } = await import("./use-maneuver.mjs");
    return createGodFinisherTechnique(actor, { name: item.name });
  }
  const chosen = actor.items.get(value);
  if (chosen && !chosen.system.signature?.godFinisher) return chosen.update({ "system.signature.godFinisher": true });
}
