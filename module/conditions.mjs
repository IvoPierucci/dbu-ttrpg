/**
 * Combat Conditions, as the character carries them.
 *
 * A Condition is not an Item and is not owned - you have it or you do not - so it lives
 * on the character as a name and a number of stacks, and everything it *does* comes from
 * the file of the same name under traits/conditions. That split is what lets the GM hand
 * one out with a checkbox while its rules stay in one editable place.
 *
 * `[on applied]` and `[on removed]` are fired from here rather than from whoever changed
 * the Condition, because there are three ways to change one - the sheet, an effect, and
 * a GM editing the Actor directly - and a Condition that only fires from one of them is
 * worse than one that never fires at all.
 */

import { holdersOf, holdersWithout } from "./holders.mjs";
import { unset } from "./deletions.mjs";
import { traitAside } from "./aside.mjs";
import { isCharacter } from "./actor-types.mjs";
import { combatConditionKey, getTrait, traitsOfKind } from "./effects/traits.mjs";
import { fireMoment } from "./effects/moments-runtime.mjs";
import { opponentsOnScene } from "./allies.mjs";

/**
 * Write a whole ObjectField, removals included.
 *
 * Handing `actor.update` a plain object does *not* remove what is missing from it.
 * ObjectField#_updateDiff diffs the new value against the old and merges the
 * difference, and a key that is simply absent produces no difference at all - so the
 * update comes back empty, nothing changes, and no re-render is even triggered. The
 * checkbox unticks itself in the browser while the character keeps the Condition.
 *
 * ForcedReplacement says "this object, exactly" and skips the diff entirely.
 */
export function replaceObject(value) {
  return foundry.data.operators.ForcedReplacement.create(value);
}

/**
 * Every mark this folder holds, in the order the sheet lists them.
 *
 * Most of them are Combat Conditions and a couple are not. Hyped and Analyzed are marks
 * a Maneuver puts on somebody - "you become Hyped!", "they become Analyzed" - and neither
 * entry calls them Combat Conditions, where the ones that mean it say "gains the
 * Impediment Combat Condition". They live here because this is where a mark with a clock
 * on it lives and everything that puts one on or takes one off is keyed to this folder;
 * `combatCondition: no` is how one says it is not one of the published eighteen, so the
 * checklist can be the eighteen.
 */
export function allConditions() {
  return traitsOfKind("conditions").map(trait => ({
    key: trait.id,
    name: trait.name,
    description: trait.description ?? "",
    text: trait.text ?? "",
    // A Condition with a maximum above one stacks; the rest are simply on or off.
    maxStacks: Number(trait.maxStacks) || 1,
    // True unless the file says otherwise, because almost every one of them is.
    combatCondition: trait.combatCondition !== false
  }));
}

/** The published Combat Conditions, which is what the checklist on the sheet is. */
export function combatConditionsFor(actor) {
  return conditionsFor(actor).filter(condition => condition.combatCondition);
}

/**
 * The marks this character is carrying that are not Combat Conditions.
 *
 * Said where the sheet says what you are in the middle of rather than in a checklist of
 * their own: there are two of them, neither is something you tick, and both are things a
 * Maneuver did to somebody a moment ago.
 */
export function marksFor(actor) {
  return conditionsFor(actor).filter(mark => !mark.combatCondition && mark.active);
}

/** What a character has, as the sheet wants to render it. */
export function conditionsFor(actor) {
  const held = actor.system?.conditions ?? {};

  return allConditions().map(condition => ({
    ...condition,
    stacks: Number(held[condition.key]) || 0,
    active: (Number(held[condition.key]) || 0) > 0,
    stacking: condition.maxStacks > 1
  }));
}

/**
 * Every State the system knows, and where the character stands in each.
 *
 * A State is the same shape as a Condition but its number is a level rather than a
 * count of stacks, and most of its effects scale with it. Kept in this file because
 * they are the same machinery pointed at a different folder.
 */
export function statesFor(actor) {
  const held = actor.system?.states ?? {};

  return traitsOfKind("states").map(trait => {
    const level = Number(held[trait.id]) || 0;
    return {
      key: trait.id,
      name: trait.name,
      description: trait.description ?? "",
      text: trait.text ?? "",
      levels: Number(trait.levels) || 1,
      level,
      active: level > 0,
      levelled: (Number(trait.levels) || 1) > 1,
      // A Special State: entered only through an effect, never for the story (the user's terminology).
      special: trait.specialState === true,
      // One of them anybody may come to be in - Entrusted, Spectator - rather than only through a Trait that names it.
      anyone: trait.anyoneMayEnter === true,
      // A Transformation's own (its folder's states/ - Berserk, Flow, Desperate Hero): whose, for who may be offered it.
      transformation: trait.transformation ?? ""
    };
  });
}

/**
 * Whether one Trait is actually on this character right now, whatever kind it is.
 *
 * Asked by anything that turns on a Trait being held rather than on what the Trait does -
 * the first of those being a Maneuver an effect hands you, which is listed while that
 * effect holds and not otherwise.
 *
 * One question with a branch per kind, because each kind is held in a different place: a
 * State and a Condition are counts in a bag, a Racial Trait is an id in a list, and a
 * Talent is an Item. A kind nobody has taught this yet answers no rather than yes, which
 * is the safe direction: an effect that never appears is a bug somebody reports, and one
 * that never goes away is a rule nobody can get out of.
 *
 * @returns {boolean}
 */
export function traitActive(actor, id) {
  if (!actor || !id) return false;

  const trait = getTrait(id);
  if (!trait) return false;

  switch (trait.kind) {
    case "states":
      return (Number(actor.system?.states?.[id]) || 0) > 0;
    case "conditions":
      return (Number(actor.system?.conditions?.[id]) || 0) > 0;
    case "races":
    case "factors":
    case "other":
      // Held, but not applying right now - a Pseudo-Bestial Trait without access, a Were-Trait out of its Round (aside.mjs).
      if (Array.from(actor.items ?? []).some(item => (item.type === "racial") && (item.flags?.["dbu-ttrpg"]?.sourceId === id)
        && traitAside(item, actor.items, actor))) return false;
      // An Option chosen on one counts as had - Infinite Energy's Maneuver (Energy Core's).
      return (actor.system?.racialTraits ?? []).includes(id) || (trait.optionOf
        && Array.from(actor.items ?? []).some(item => (item.type === "racial")
          && (item.system?.chosen ?? []).some(entry => (entry.key === "option") && (entry.value === id))));
    case "talents":
      return (actor.items ?? []).some(item =>
        (item.type === "talent") && (item.flags?.["dbu-ttrpg"]?.sourceId === id));
    default:
      return false;
  }
}

/** Readied Minions (Minion Rules): "Minions cannot enter the Spectator Special State through any means." Said, and refused. */
function neverEnters(actor, key) {
  if (!actor?.system?.minion || (key !== "spectator")) return false;
  ui.notifications?.warn(`${actor.name} is a Minion: it never enters the Spectator State.`);
  return true;
}

/**
 * A write on a character by whoever may: through the GM (chat.mjs requestActorUpdate) where they are not this client's - Conduit of Spirit's
 * Superior on an Ally another player plays, a clock somebody else keeps. Written straight, Foundry refused it and what was being settled stopped
 * halfway, its price paid.
 */
export async function writeOn(actor, changes, options = {}) {
  if (actor?.isOwner !== false) return actor?.update(changes, options);
  return (await import("./chat.mjs")).requestActorUpdate(actor, changes, options);
}

/** Enter a State at a level, or leave it. */
export async function setState(actor, key, level) {
  const definition = statesFor(actor).find(s => s.key === key);
  if (!definition) {
    ui.notifications?.warn(`"${key}" is not a State this system knows.`);
    return false;
  }

  const wanted = Math.min(definition.levels, Math.max(0, Math.round(Number(level) || 0)));
  if ((wanted > 0) && neverEnters(actor, key)) return false;
  const states = { ...actor.system.states };

  if (wanted <= 0) delete states[key];
  else states[key] = wanted;

  // Set outright - by hand, or left: what entering effects had summed is this now, and a State left takes its clocks with it.
  await writeOn(actor, { "system.states": replaceObject(states), ...stateSumChange(key, wanted) });
  if (wanted <= 0) {
    const { clockOff, KINDS } = await import("./durations.mjs");
    await clockOff(actor, KINDS.STATE, [key]);
  }
  return true;
}

/**
 * The levels the effects that entered a State have put on you, summed past the State's most (the user's ruling): "Whenever you
 * enter a State, unless said otherwise, it is the first level; an effect that enters you into a State with levels while you are
 * in it raises its level for the duration it would enter you for. Leaving it while another effect had raised it - because it
 * entered you into the State you were in - is going down a level, the sum of the effects entering you into it having fallen."
 * Kept on the character beside the level itself, which is the sum held to the State's most.
 */
function stateSumChange(key, sum) {
  return (sum > 0) ? { [`flags.dbu-ttrpg.stateSums.${key}`]: sum } : { ...unset(`flags.dbu-ttrpg.stateSums.${key}`) };
}

export function stateSumOf(actor, key) {
  return Math.max(Number(actor.getFlag?.("dbu-ttrpg", "stateSums")?.[key]) || 0, Number(actor.system.states?.[key]) || 0);
}

/**
 * Entered by an effect: out of it, at `level` (the first, unless the effect says); in it, a level higher. What it added, for its
 * clock to take back as it ends (lowerState) - or 0, where it is no State this system knows.
 */
export async function raiseState(actor, key, level = 1, { upTo = false } = {}) {
  const definition = statesFor(actor).find(s => s.key === key);
  if (!definition) {
    ui.notifications?.warn(`"${key}" is not a State this system knows.`);
    return 0;
  }
  if (neverEnters(actor, key)) return 0;
  const inIt = (Number(actor.system.states?.[key]) || 0) > 0;
  // `upTo`: "enter the second level of" it - up to that level where lower, nothing where at it or above (the owner's, 2026-12-19: Reaching a
  // Deeper Instinct (6) names a level, so it raises none).
  const added = upTo ? Math.max(0, Math.round(Number(level) || 1) - (inIt ? stateSumOf(actor, key) : 0))
    : (inIt ? 1 : Math.max(1, Math.round(Number(level) || 1)));
  if (!added) return 0;
  const sum = (inIt ? stateSumOf(actor, key) : 0) + added;
  const states = { ...actor.system.states, [key]: Math.min(definition.levels, sum) };
  await writeOn(actor, { "system.states": replaceObject(states), ...stateSumChange(key, sum) });
  return added;
}

/** An effect that entered a State ended: what it added taken off the sum - a level down, or out of it at none. */
export async function lowerState(actor, key, by = 1) {
  const definition = statesFor(actor).find(s => s.key === key);
  if (!definition || !((Number(actor.system.states?.[key]) || 0) > 0)) return false;
  const sum = Math.max(0, stateSumOf(actor, key) - Math.max(1, Number(by) || 1));
  const states = { ...actor.system.states };
  if (sum > 0) states[key] = Math.min(definition.levels, sum);
  else delete states[key];
  await writeOn(actor, { "system.states": replaceObject(states), ...stateSumChange(key, sum) });
  return true;
}

/**
 * Defeated (Damage & Recovery): "When you become Defeated, you instantly leave any Transformation or State you are currently in at
 * the time of Defeat" - every Form and Enhancement in use, then every State but the Dead Special State, which is what being dead is; their
 * clocks with them.
 */
export async function leaveAllOnDefeat(actor) {
  const T = await import("./transformations.mjs");
  const using = T.transformationsInUse(actor).filter(item => T.kindOf(T.fileOf(item)) !== "awakening").map(item => item.id);
  if (using.length) await T.leaveTransformations(actor, using);
  const held = Object.keys(actor?.system?.states ?? {}).filter(key => (key !== "dead") && ((Number(actor.system.states[key]) || 0) > 0));
  for (const key of held) await setState(actor, key, 0);
}

/**
 * Dead (2): "Halve any Life Points you lose through your own effects (this still counts as having lost the full amount for your
 * effects)." What a Life cost of your own takes of you, really - rounded down.
 */
export function ownLifeLoss(actor, amount) {
  const whole = Math.max(0, Number(amount) || 0);
  return (actor?.system?.effects?.slots?.["life.ownLossHalved"] === true) ? Math.floor(whole / 2) : whole;
}

/** Leave every State at once, which is what returning to your Normal State means. */
export async function clearStates(actor) {
  if (foundry.utils.isEmpty(actor.system.states ?? {})) return true;
  await writeOn(actor, { "system.states": replaceObject({}) });
  return true;
}

/** In or out, at level one. */
export async function toggleState(actor, key) {
  const current = Number(actor.system.states?.[key]) || 0;
  return setState(actor, key, current > 0 ? 0 : 1);
}

/**
 * Put a Condition on a character, take it off, or change how many stacks it has.
 *
 * Zero or less means removing it outright rather than storing a zero, so that
 * `system.conditions` only ever holds what the character actually has.
 */
/**
 * What is holding a Combat Condition in place, if anything.
 *
 * Said rather than silently refused: a toggle on the sheet that does nothing looks
 * exactly like a bug, and this one is a rule.
 *
 * @returns {string} the reason it cannot be removed, or "" when nothing holds it
 */
function heldInPlace(actor, key, wanted = 0, letGo = false) {
  // `letGo`: the Grapple just ended, whose own end may be on its way to the GM still - a character not this client's reads as held till it is back.
  if (!letGo && (key === "guard-down") && actor.system?.grapple?.partner) {
    return `${actor.name} cannot remove Guard Down while in a Grapple.`;
  }
  // "This Combat Condition cannot be removed through any means except leaving the
  // Unbreathable Environment." `drowning` is what says this one is the Environment's, and
  // leaving clears it before it clears the Condition - so the rule holds and the way out
  // of it still works.
  if ((key === "suffocating") && actor.system?.battlefield?.drowning) {
    return `${actor.name} cannot stop Suffocating without air to breathe.`;
  }
  // A mark whose file says it `holds:` this Condition - the Taser's Tased: "They cannot
  // remove the Prone Combat Condition inflicted by a Taser until then." Named in the file,
  // so no mark and no Condition is named here.
  for (const [mark, stacks] of Object.entries(actor.system?.conditions ?? {})) {
    if (!((Number(stacks) || 0) > 0)) continue;
    const holding = getTrait(mark);
    const holds = String(holding?.holds ?? "").split(",").map(entry => entry.trim().toLowerCase());
    // Down to so many stacks, where the mark says - "a stack of the Fatigued Combat
    // Condition (that cannot be removed while you're wearing this Accessory)" holds one,
    // and any more above it come off as they would.
    const floor = Number(holding?.holdsStacks) || 0;
    if (holds.includes(key) && !(floor && (wanted >= floor))) {
      const name = getTrait(key)?.name ?? key;
      return `${actor.name} cannot remove ${name} while ${holding.name}.`;
    }
  }
  return "";
}

/**
 * One of several marks chosen - or none - the others taken off (the Stance Maneuver's four Stances, "Your maximum number of
 * concurrent Stances is 1"). Asked of whoever plays the character; the one held is preselected.
 */
export async function takeOneCondition(actor, keys) {
  const { getTrait } = await import("./effects/traits.mjs");
  const options = keys.filter(key => allConditions().some(each => each.key === key));
  if (!actor || !options.length) return;
  const held = options.find(key => (Number(actor.system.conditions?.[key]) || 0) > 0) ?? "";
  const escape = Handlebars.escapeExpression;
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${actor.name} - which one?` },
    content: `<div class="dbu-respond-option"><select name="pick">${options.map(key => `<option value="${escape(key)}"
      ${key === held ? "selected" : ""}>${escape(getTrait(key)?.name ?? key)}</option>`).join("")}<option value="">None</option></select></div>`,
    buttons: [{ action: "take", label: "Take", default: true, callback: (event, button, dialog) => dialog.element.querySelector('[name="pick"]')?.value ?? "" },
      { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  if ((picked === null) || (picked === undefined) || (picked === "cancel")) return;
  for (const key of options) {
    const want = (key === picked) ? 1 : 0;
    if ((Number(actor.system.conditions?.[key]) || 0) !== want) await setCondition(actor, key, want);
  }
}

/**
 * An Opponent on the scene whose effects keep that Combat Condition on them - "cannot be removed by the effects of your Opponents"
 * (`conditionKept.<id>`, Terror of the Demon God (2)) - or null.
 */
export function keptByOpponent(actor, key) {
  return opponentsOnScene(actor).find(other => other.system?.effects?.slots?.[`conditionKept.${key}`] === true) ?? null;
}

function keptThere(actor, key, name) {
  const keeper = keptByOpponent(actor, key);
  return keeper ? `${name} cannot be taken off ${actor.name}: ${keeper.name}'s effects keep it there.` : "";
}

// `ended`: its own end - the clock it was put on by - or the GM's hand: what an Opponent keeps on them (keptByOpponent) goes too.
/**
 * How many stacks the last gain of a Condition really added, by `<actor uuid>:<key>` - what its clock is set for (durations.mjs lasting): one had
 * already, with no clock of its own, is not put on one by an effect that added nothing.
 */
const GAINED_LAST = new Map();

export function conditionGainedLast(actor, key) {
  return GAINED_LAST.get(`${actor?.uuid}:${key}`)?.stacks;
}

/**
 * Whether something else than `but` still gives them this Combat Condition: a clock of its own, a held Energy Charge ("Until you use the chosen
 * Attacking Maneuver"), a Grapple and its Pin, a Binding, a God Bind, a hold through time. What ends takes off only what it gave - a Grapple
 * escaped freed them of a Binding's Pinned, and a held Charge of its Guard Down (found 2026-12-27). `but`: "clock", "charge", "grapple",
 * "binding", "godBind", "time", "debilitate", "heel", "air" - what is ending. A Net's Pinned ends only with the Condition itself.
 */
export async function stillHeldBy(actor, key, but = "") {
  const { clocksAbout, KINDS } = await import("./durations.mjs");
  const flag = name => actor?.getFlag?.("dbu-ttrpg", name);
  const bound = holdersOf(actor, "boundBy");
  const holders = Array.from(globalThis.game?.combat?.combatants ?? []).map(each => each?.actor).filter(Boolean);
  const gives = {
    clock: () => clocksAbout(actor, KINDS.CONDITION, key) > 0,
    // Power of Movement (1): "You do not suffer from the Guard Down Combat Condition through the effects of the Energy Charge Maneuver."
    charge: () => (key === "guard-down") && Boolean(actor.system?.charging?.maneuverId)
      && (actor.system?.effects?.slots?.["powerOfMovement.move"] !== true),
    grapple: () => Boolean(actor.system?.grapple?.partner) && ((key === "guard-down") || ((key === "pinned") && Boolean(flag("grapplePinned")))),
    binding: () => bound.some(each => (each.condition === key) || ((key === "guard-down") && Boolean(each.web))),
    godBind: () => (key === "pinned") && (holdersOf(actor, "godBoundBy").length > 0),
    net: () => flag("snaredBy")?.condition === key,
    // Internal Assault's Debilitated "suffers from the Impediment and Staggered Combat Conditions".
    debilitate: () => ["impediment", "staggered"].includes(key) && (holdersOf(actor, "debilitatedBy").length > 0),
    // Heel (2)'s "until they escape the Grapple", and no air to breathe.
    heel: () => (key === "suffocating") && Boolean(flag("heelChoked")) && Boolean(actor.system?.grapple?.partner),
    air: () => (key === "suffocating") && Boolean(actor.system?.battlefield?.drowning),
    time: () => holders.some(each => Array.from(each.getFlag?.("dbu-ttrpg", "timeHolds") ?? [])
      .some(hold => (hold.uuid === actor.uuid) && (hold.conditions ?? []).includes(key)))
  };
  return Object.entries(gives).some(([kind, asks]) => (kind !== but) && asks());
}

/** `released`: taken off its clock to be set on another (durations.mjs clockOff) - kept through a gain of it that adds nothing (a Doff Bonus's). */
export function noteConditionGained(actor, key, stacks, { released = false } = {}) {
  const added = Math.max(0, Number(stacks) || 0);
  if (!added && GAINED_LAST.get(`${actor?.uuid}:${key}`)?.released) return;
  GAINED_LAST.set(`${actor?.uuid}:${key}`, { stacks: added, released });
}

/** One of those stacks put on its clock. */
export function conditionClocked(actor, key) {
  const left = (conditionGainedLast(actor, key) ?? 0) - 1;
  if (left >= 0) GAINED_LAST.set(`${actor?.uuid}:${key}`, { stacks: left, released: false });
}

export async function setCondition(actor, key, stacks, { ended = false, letGo = false } = {}) {
  const definition = allConditions().find(c => c.key === key);
  if (!definition) {
    ui.notifications?.warn(`"${key}" is not a Combat Condition this system knows.`);
    return false;
  }

  // Immunity, written by a State as `forbid condition.<name>`. Refused out loud: a
  // Condition that silently fails to land looks exactly like a bug.
  const current = Number(actor.system.conditions?.[key]) || 0;
  const wanted = Math.min(definition.maxStacks, Math.max(0, Math.round(Number(stacks) || 0)));

  // Held in place by something that is not a Slot. "While in a Grapple, all Characters
  // suffer from the Guard Down Combat Condition and cannot remove it while in the
  // Grapple" - which is not the same as being immune to it, and is the first rule here
  // that stops a Condition being taken off rather than put on.
  if (wanted < current) {
    const held = heldInPlace(actor, key, wanted, letGo) || (ended ? "" : keptThere(actor, key, definition.name));
    if (held) {
      ui.notifications?.warn(held);
      return false;
    }
  }

  if ((wanted > current) && (actor.system.effects?.slots?.[`condition.${key}`] === false)) {
    ui.notifications?.info(`${actor.name} cannot gain ${definition.name} right now.`);
    return false;
  }
  // "You cannot gain Combat Conditions (except Suffocating, Stress Exhaustion, or Pinned)" - Deeper than Instinct (1): every published one
  // but those allowed by name; a mark is no Combat Condition.
  if ((wanted > current) && (actor.system.effects?.slots?.["conditions.immune"] === true) && combatConditionKey(key)
    && (actor.system.effects?.slots?.[`condition.${key}`] !== true)) {
    ui.notifications?.info(`${actor.name} cannot gain Combat Conditions right now (${definition.name}).`);
    return false;
  }
  // "If you would gain ... you may instead ..." (`triggered/would-gain/<it>`): asked of whoever plays them - on the GM's client where they are not
  // yours. Taken, nothing is gained.
  if ((wanted > current) && combatConditionKey(key) && await (await import("./chat.mjs")).gainedInstead(actor, key, wanted)) return false;
  const conditions = { ...actor.system.conditions };

  if (wanted <= 0) delete conditions[key];
  else conditions[key] = wanted;
  if (wanted < current) GAINED_LAST.delete(`${actor.uuid}:${key}`);
  else noteConditionGained(actor, key, wanted - current);

  // Relayed when the character is not yours. A Condition is often put on somebody by
  // somebody else - Direct Hit rattles the attacker, and it is the attacker's own
  // client that works out there was no Damage - and writing to an Actor you do not own
  // throws, taking whatever was mid-resolution down with it.
  const { requestActorUpdate, conditionGained } = await import("./chat.mjs");
  // Not yours: relayed to the GM, written there and come back a moment later - so only this one key is sent. The whole list, worked out
  // from this client's copy, would undo a Condition relayed a moment before and not yet back (Shaken and then Broken from one area Clash
  // on a player's card: Shaken lost).
  await requestActorUpdate(actor, actor.isOwner ? { "system.conditions": replaceObject(conditions) }
    : ((wanted > 0) ? { [`system.conditions.${key}`]: wanted } : unset(`system.conditions.${key}`)));
  // Patient Sniper (2): a Combat Condition put on them - by whom, where that is being settled.
  if ((wanted > current) && definition.combatCondition) conditionGained(actor, key);
  return true;
}

/** On or off, keeping whatever stack count it had. */
export async function toggleCondition(actor, key) {
  const current = Number(actor.system.conditions?.[key]) || 0;
  return setCondition(actor, key, current > 0 ? 0 : 1, { ended: Boolean(globalThis.game?.user?.isGM) });
}

/**
 * Fire `[on applied]` and `[on removed]` when what a character has changes.
 *
 * Only on gaining and losing, not on every stack: the rulebook says Slowed applies its
 * lost Actions "immediately (meaning you lose a number of Actions equal to the number of
 * Slowed stacks you gained)", so a stack change fires it for the difference and a
 * Condition already held does not fire it again from nothing.
 */
/**
 * Offer what entering a State lets them enter too, and take it if they say yes.
 *
 * The Bloodstained Accessory: "If you enter the Raging State, you may enter the Determined
 * State until the end of your turn. This effect can only be used once for this Accessory."
 * A choice, so it is asked - of whoever made the change, on their own client - and used up
 * only when taken.
 */
export async function offerStatesOnEntering(actor, entered) {
  const { statesOffered } = await import("./gear.mjs");
  for (const item of statesOffered(Array.from(actor.items ?? []), entered)) {
    const on = item.system.entersOn;
    const name = getTrait(on.state)?.name ?? on.state;
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: item.name },
      content: `<p>Enter ${Handlebars.escapeExpression(name)} until the ${on.edge || "end"} of `
        + "your turn? Once for this Accessory.</p>",
      buttons: [
        { action: "take", label: `Enter ${name}` },
        { action: "leave", label: "Not now" }
      ],
      rejectClose: false
    });
    if (chosen !== "take") continue;

    const added = await raiseState(actor, on.state, 1);
    if (!added) continue;
    const { EDGES, KINDS, lasting } = await import("./durations.mjs");
    await lasting(actor, { kind: KINDS.STATE, key: on.state, levels: added,
      edge: (on.edge === "start") ? EDGES.START : EDGES.END, source: item.name });
    await item.update({ "system.entersOn.spent": true });
  }
}

/**
 * The States held that a change of Life or Ki Points takes away (`leavesWhen:` in a State's file): `noLife`, with none left; `kiBelowQuarter`, Ki Points
 * gone down to less than 1/4 of the Maximum - gone down, not a Maximum gone up past them (a Form entered). `before`, what they were.
 */
export function leavesByItself(actor, before) {
  const life = Number(actor?.system?.life?.value) || 0, ki = Number(actor?.system?.ki?.value) || 0;
  const met = { noLife: (life < before.life) && (life <= 0), kiBelowQuarter: (ki < before.ki) && (ki < ((Number(actor.system.ki?.max) || 0) / 4)) };
  return Object.keys(actor?.system?.states ?? {}).filter(key => ((Number(actor.system.states[key]) || 0) > 0)
    && [].concat(getTrait(key)?.leavesWhen ?? []).some(when => met[String(when).trim()]));
}

/** Whether a character benefits from Ki Multiplier now - in a Form, Power Battery's, the sheet's box. */
export function kiMultipliedNow(actor) {
  return (actor?.system?.debug?.kiMultiplier === true) || (actor?.system?.effects?.slots?.["kiMultiplier.always"] === true);
}

export function registerConditionHooks() {
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (!isCharacter(actor) || !["life", "ki"].some(pool => foundry.utils.getProperty(changes, `system.${pool}.value`) !== undefined)) return;
    options.dbuPoolsBefore = { life: Number(actor.system.life?.value) || 0, ki: Number(actor.system.ki?.value) || 0 };
  });
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if ((userId !== game.user.id) || !options.dbuPoolsBefore || options.dbuUndone || options.dbuMirror || !isCharacter(actor)) return;
    for (const key of leavesByItself(actor, options.dbuPoolsBefore)) {
      if (await setState(actor, key, 0)) ui.notifications?.info(`${actor.name} leaves the ${getTrait(key)?.name ?? key} State.`);
    }
  });
  Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (!isCharacter(actor)) return;
    // Stashed before the write, since afterwards there is nothing left to compare with.
    if (foundry.utils.hasProperty(changes, "system.conditions")) {
      options.dbuConditionsBefore = foundry.utils.deepClone(actor.system.conditions ?? {});
      // Whether they had Ki Multiplier as it was written: what answers it runs once the Form may be left (Stress Exhaustion's halved Ki Points).
      options.dbuKiMultiplied = kiMultipliedNow(actor);
    }
    if (foundry.utils.hasProperty(changes, "system.states")) {
      options.dbuStatesBefore = foundry.utils.deepClone(actor.system.states ?? {});
    }
  });

  Hooks.on("updateActor", async (actor, changes, options) => {
    if (!isCharacter(actor)) return;

    // One client, or every connected player fires the same Moment. The GM is that one,
    // the same way the combat hooks and the relayed chat edits work.
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;

    if (options.dbuConditionsBefore) {
      await announceChanges(actor, options.dbuConditionsBefore,
        actor.system.conditions ?? {}, "condition", options);
    }
    if (options.dbuStatesBefore) {
      await announceChanges(actor, options.dbuStatesBefore,
        actor.system.states ?? {}, "state", options);
    }
  });

  // Asked of whoever entered the State, where they play the character: the GM's client
  // above announces, and this is a question only the player can answer.
  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if ((!isCharacter(actor)) || !options.dbuStatesBefore) return;
    if ((userId !== game.user.id) || !actor.isOwner) return;
    const now = actor.system.states ?? {};
    for (const key of Object.keys(now)) {
      if (!((Number(options.dbuStatesBefore[key]) || 0) > 0) && ((Number(now[key]) || 0) > 0)) {
        await offerStatesOnEntering(actor, key);
        // Invisible: "[Automatic/Invisible]: You become Hidden to all Opponents."
        if (key === "invisible") await (await import("./hidden.mjs")).hideFromOpponents(actor);
        // God Ki entered in a Combat Encounter: "they will possess their DKP starting from that point forward ... (they
        // still start with their maximum amount of Divine Ki Points)" - once an Encounter.
        // Untouched, it is full already; spent in this one, it is not filled again. Nor out of one: only as one begins (the owner's, 2026-12-22).
        if ((key === "god-ki") && game.combat?.started && actor.system.divineKi?.filled && (actor.system.divineKi.filled !== game.combat.id)) {
          await actor.update({ "system.divineKi.value": actor.system.divineKi.max,
            "system.divineKi.filled": game.combat?.id ?? "outside" });
        }
      }
    }
  });

  Hooks.on("updateActor", async (actor, changes, options) => {
    if (!isCharacter(actor)) return;
    if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;

    // A Condition inflicted through an Item - the Net's Pinned - leaves a note of who and
    // with what. Gone with the Condition, so the next one is Clashed against as usual.
    const snared = actor.getFlag("dbu-ttrpg", "snaredBy");
    if (snared && !((Number(actor.system.conditions?.[snared.condition]) || 0) > 0)) {
      await actor.unsetFlag("dbu-ttrpg", "snaredBy");
    }

    // Internal Assault's: "If a Debilitated Opponent loses the Impediment or Staggered Combat Conditions through any
    // effect, they stop being Debilitated."
    const debilitators = holdersOf(actor, "debilitatedBy");
    for (const debilitated of ["impediment", "staggered"].some(key => !((Number(actor.system.conditions?.[key]) || 0) > 0)) ? debilitators : []) {
      const caster = fromUuidSync(debilitated.by);
      const item = caster?.items?.get(debilitated.itemId);
      const { endDebilitation } = await import("./chat.mjs");
      if (item) await endDebilitation(caster, item);
      else await actor.setFlag("dbu-ttrpg", "debilitatedBy", holdersWithout(actor, "debilitatedBy", debilitated.by, debilitated.itemId));
    }

    // Sealing's: the Sealed mark gone - opened, destroyed, its clock run out - and they come out.
    const sealed = actor.getFlag("dbu-ttrpg", "sealedIn");
    if (sealed && !((Number(actor.system.conditions?.sealed) || 0) > 0)) {
      const { unsealed } = await import("./chat.mjs");
      await unsealed(actor, sealed);
    }

    // Pinned no more, however: what a God Bind and a Grapple's Pin left on them said so goes, or it would keep the next one on them for good.
    if (!((Number(actor.system.conditions?.pinned) || 0) > 0)) {
      const godBinders = holdersOf(actor, "godBoundBy");
      if (godBinders.length) await actor.setFlag("dbu-ttrpg", "godBoundBy", []);
      for (const godBound of godBinders) {
        const binder = fromUuidSync(godBound.by);
        if (binder?.getFlag?.("dbu-ttrpg", "godBind")?.targetUuid === actor.uuid) await binder.setFlag("dbu-ttrpg", "godBind", null);
      }
      if (actor.getFlag("dbu-ttrpg", "grapplePinned")) await actor.setFlag("dbu-ttrpg", "grapplePinned", false);
    }

    // And Binding's: the Condition it put on them gone - Clashed off, taken off the sheet - lets the Binding go.
    for (const bound of holdersOf(actor, "boundBy").filter(each => !((Number(actor.system.conditions?.[each.condition]) || 0) > 0))) {
      const binder = fromUuidSync(bound.by);
      const item = binder?.items?.get(bound.itemId);
      const { releaseBinding } = await import("./chat.mjs");
      if (item?.system?.unique?.applied) await releaseBinding(binder, item, { said: false });
      else await actor.setFlag("dbu-ttrpg", "boundBy", holdersWithout(actor, "boundBy", bound.by, bound.itemId));
    }
  });
}

/**
 * Fire what a gain or a loss calls for, one key at a time.
 *
 * `stacks` in an `[on applied]` block is what was *gained*, not the total held, so that
 * "you lose Actions equal to the number of Slowed stacks you gained" comes out right.
 * Entering a State also fires the State's own Moment, which is how an effect answers
 * `triggered/raging` by name.
 */
async function announceChanges(actor, before, after, kind, options = {}) {
  // Put back as it was (a declaration not made, `dbuUndone`), or another's copied (`dbuMirror`, a character brought from a file): it did not end, so
  // what its ending does (Surging's Fatigued) is not done.
  const ended = !options.dbuUndone && !options.dbuMirror && !options.dbuRaceReset;
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const key of keys) {
    const was = Number(before[key]) || 0;
    const now = Number(after[key]) || 0;
    if (was === now) continue;

    const source = `${kind}:${key}`;
    const context = (kind === "state") ? { state: key } : { condition: key, ...(options.dbuKiMultiplied ? { kiMultiplied: true } : {}) };

    if (now > was) {
      await fireMoment(actor, "on-applied", context, { only: source, stacks: now - was });
      // Knocked Prone where the gravity is too much for them (gravity.mjs).
      if ((kind === "condition") && (key === "prone") && (was === 0)) await (await import("./gravity.mjs")).gravityOnProne(actor);
      // Entering a State is a Moment other effects can answer, unlike gaining a
      // Condition - the rulebook writes triggers as `triggered/raging`.
      // What is the player's is asked of them in a window first - Warrior's Pride's Superior on entering Raging.
      if ((kind === "state") && (was === 0)) {
        const { offerTriggers } = await import("./chat.mjs");
        await offerTriggers(actor, `state/${key}`);
        await fireMoment(actor, `state/${key}`, context);
      }
      // A higher Level of one already entered - Raging's Apoplectic, "Triggered/Apoplectic".
      else if ((kind === "state") && (was > 0)) {
        const { offerTriggers } = await import("./chat.mjs");
        await offerTriggers(actor, `state-level/${key}`, { ...context, level: now });
        await fireMoment(actor, `state-level/${key}`, { ...context, level: now });
      }
    }
    else if (now === 0) {
      if (ended) await fireMoment(actor, "on-removed", context, { only: source, stacks: was });
      // And the other end of entering one, which anything may answer. `on-removed` is
      // scoped to the thing being removed, so only Superior's own effects hear that -
      // and "upon leaving the Superior State" is written by things that are not Superior.
      // What is the player's - Comfortable Count's, handing over an Out-of-Sequence Maneuver - asked first.
      if (kind === "state") {
        await (await import("./chat.mjs")).offerTriggers(actor, `left-state/${key}`, context);
        await fireMoment(actor, `left-state/${key}`, context);
      }
      // A Condition's the same way - Heart of Courage (6)'s "After you stop ignoring the effects of Combat Conditions".
      else {
        await (await import("./chat.mjs")).offerTriggers(actor, `left-condition/${key}`, context);
        await fireMoment(actor, `left-condition/${key}`, context);
      }
    }
  }
}
