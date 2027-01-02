/**
 * Making a Moment happen.
 *
 * A passive is folded into derived data and recomputed forever; a reactive effect
 * *occurs*. It changes what a character has, once, and that has to be written down. So
 * this is the half of the engine that touches the world, and it is deliberately the only
 * part that does - the interpreter stays a pure function of the character's data, which
 * is what makes it checkable and what keeps `prepareDerivedData` free of side effects.
 *
 * An Automatic effect fires on its own and says so in chat, because a number moving with
 * no explanation is worse than no automation at all. A Triggered one only fires if it was
 * armed beforehand, which is the player's decision and belongs to the roll dialog.
 */

import { holdBy } from "../holders.mjs";
import { answersEntering, goneEntries, reactiveFor, usesRunning } from "./registry.mjs";
import { collectReactive, applySlot, joinSlots } from "./interpreter.mjs";
import { getTrait, resourceLimits } from "./traits.mjs";
import { getMoment } from "./moments.mjs";
import { payersOf, stacksTaken } from "./conditions.mjs";

/**
 * Slots that name something stored rather than something derived.
 *
 * A passive writing to `life.max` is recomputed from nothing every time the sheet is
 * prepared. A reactive effect taking Life Points away has to actually take them, or the
 * next preparation puts them straight back.
 */
const STATEFUL = {
  // Regained never past the most there may be - Skill of the Watcher's 2(bT) a Counter Action.
  "life.value": { path: "system.life.value", read: a => a.system.life.value, cap: a => a.system.life.ceiling ?? a.system.life.max },
  "ki.value": { path: "system.ki.value", read: a => a.system.ki.value, cap: a => a.system.ki.ceiling ?? a.system.ki.max },
  "divineKi.value": { path: "system.divineKi.value", read: a => Number(a.system.divineKi?.value) || 0,
    cap: a => Number(a.system.divineKi?.max) || 0 },
  // The same, where the effect says it "can allow you to exceed your maximum" - God Class Up (3)'s.
  "divineKi.past": { path: "system.divineKi.value", read: a => Number(a.system.divineKi?.value) || 0 },
  // Counter Actions turned into Actions this Round - Celestial Potential's.
  "actions.fromCounter": { path: "system.actionsSpent.fromCounter",
    read: a => Number(a.system.actionsSpent?.fromCounter) || 0 },
  // Counter Actions gained this Round, held as the converted ones are - the Round's own allowance is the rest.
  "actions.counterGained": { path: "system.actionsSpent.converted",
    read: a => Number(a.system.actionsSpent?.converted) || 0 },
  // Counter Actions spent this Round - Divine Physique's Superior.
  "actions.counterSpent": { path: "system.actionsSpent.counter",
    read: a => Number(a.system.actionsSpent?.counter) || 0 },
  "capacity.spent": { path: "system.capacity.spent", read: a => a.system.capacity.spent },

  // Actions left, which is not a number the character holds: what is held is how many
  // were spent, and what is left is the round's own allowance less that. So this one
  // reads forwards and writes backwards - an effect that hands you an Action is an
  // effect that unspends one, and an effect that takes them all away has spent them.
  //
  // It was declared and written by nobody, which made "you lose all of your Actions" a
  // line that compiled and did nothing.
  "actions.remaining": {
    path: "system.actionsSpent.standard",
    read: a => Math.max(0, (a.system.actions?.standard ?? 0) - (a.system.actionsSpent?.standard ?? 0)),
    // One gained with none spent is one more than the Round's own (`actionsSpent.gained`): held to none spent, it was lost - Lightning
    // Initiative (3), Entrusted, Unpredictable (7) at the start of a Round or a turn (found reviewing, 2026-12-26).
    writes: (a, left) => actionsLeftChanges(a, left)
  }
};

/** What leaves a character with that many Actions this Combat Round: fewer spent, then more gained. */
export function actionsLeftChanges(actor, left) {
  const allowed = Number(actor.system.actions?.standard) || 0, wanted = Math.max(0, Math.round(Number(left) || 0));
  return { "system.actionsSpent.standard": Math.max(0, allowed - wanted),
    ...((wanted > allowed) ? { "system.actionsSpent.gained": (Number(actor.system.actionsSpent?.gained) || 0) + wanted - allowed } : {}) };
}

/**
 * Fire one Moment for one character.
 *
 * @param {Actor} actor
 * @param {string} moment   a key from moments.mjs, parameter and all
 * @param {object} context  what this Moment puts within reach
 * @returns {Promise<{slots: object, fired: number}>} what was collected, and how many
 *   effects answered. The count matters on its own: an effect whose whole body is a
 *   verb - Prone standing you up - changes no Slot at all, and judging it by the Slots
 *   alone reads as nothing having happened.
 */
export async function fireMoment(actor, moment, context = {}, { only = null, stacks = null, quiet = false, blocks = null } = {}) {
  if (!actor) return {};

  const nothing = { slots: {}, fired: 0 };

  const definition = getMoment(moment);
  if (!definition) {
    console.warn(`DBU TTRPG | Nothing in this system knows the moment "${moment}".`);
    return nothing;
  }

  // A Moment can carry a limit of its own, which belongs to the trigger rather than to
  // any effect using it: Threshold fires once per Threshold per Encounter however many
  // effects are waiting on it.
  if (definition.limit && !momentAvailable(actor, definition, context)) return nothing;

  // Taken off, it is held no longer: its own file says what that does (registry.mjs goneEntries). Quiet: the card that says it ran out is another's.
  if ((moment === "on-removed") && only) {
    const gone = await runPass(actor, moment, definition, goneEntries(actor, only, stacks ?? 1), context, "automatic", true);
    return gone.fired ? { slots: gone.slots, fired: gone.fired } : nothing;
  }

  let entries = spectatorHeld(actor, moment, reactiveFor(actor).filter(entry => entry.available && entry.armed));

  // `on applied` is about the thing being applied, not about everything the character
  // happens to be carrying, so a Moment can be narrowed to one source.
  if (only) entries = entries.filter(entry => entry.sourceId === only);
  // What the thing it answers denies them (chat.mjs hitContext).
  if (context?.without?.length) entries = entries.filter(entry => !context.without.includes(entry.blockId));
  // Entering a Transformation: what is that one's, not what another in use with it does as it is entered (registry.mjs answersEntering).
  if (moment === "transform") entries = entries.filter(entry => answersEntering(actor, entry, context.enteredIds));

  // Answering a Moment that has already happened - what was ticked on its card: those blocks alone, and nothing that
  // answered it by itself the first time (Born for Battle's Battle Born at an even Round, gained once). What only comes
  // into reach as they run - a State they enter - still answers.
  const answered = blocks ? new Set(entries.filter(entry => !blocks.includes(entry.blockId)).map(entry => entry.blockId)) : null;
  if (blocks) entries = entries.filter(entry => blocks.includes(entry.blockId));

  // And how many stacks it is about can differ from how many are held: what an effect
  // does on being applied is done for the stacks just gained.
  if (stacks !== null) entries = entries.map(entry => ({ ...entry, stacks }));

  if (!entries.length) return nothing;

  // Two passes, and the order between them is a rule rather than a convenience: what the
  // player chose happens first, and only then is what fires by itself looked at.
  //
  // The Spectator State is what asks for it. Its second effect is the player's - leave
  // the State - and its third is automatic and reads "if you did not use the second
  // effect". Collected together, the third was gathered up before the second had run and
  // fired whatever the player did; and since using the second leaves the State, the
  // third is a Spectator effect on somebody who is no longer a Spectator.
  //
  // So the character is re-read between the two. Anything the first pass did - a State
  // left, a Condition gone, a number changed - is true before the second pass decides
  // whether it applies at all.
  const chosen = await runPass(actor, moment, definition, entries, context, "triggered", quiet);
  const byItself = await runPass(actor, moment, definition,
    reactiveAgain(actor, entries, { only, stacks, answered, moment, entered: context.enteredIds }), context, "automatic", quiet);

  const fired = chosen.fired + byItself.fired;
  if (!fired) return nothing;

  return { slots: joinSlots(chosen.slots, byItself.slots), fired, ...((chosen.declined || byItself.declined) ? { declined: true } : {}) };
}

/**
 * The same list, read off the character again.
 *
 * The first pass can have changed what the second is even looking at - left a State,
 * taken a Condition off - and an entry list gathered before that is a list of things
 * that were true a moment ago.
 */
/**
 * Spectator (5): "You cannot trigger any [Triggered/Start of Turn] or [Triggered/Start of Combat Round] effects, except those
 * from the Spectator State." Those left out while it is had - Automatic or not, a Triggered effect is still one.
 */
export function spectatorHeld(actor, moment, entries) {
  if (!["start-of-turn", "start-of-round"].includes(String(moment))) return entries;
  if (!((Number(actor?.system?.states?.spectator) || 0) > 0)) return entries;
  return entries.filter(entry => (entry.sourceId === "state:spectator")
    || (String(entry.program?.blocks?.[0]?.mode ?? "") !== "triggered"));
}

function reactiveAgain(actor, before, { only = null, stacks = null, answered = null, moment = "", entered = null }) {
  let entries = spectatorHeld(actor, moment, reactiveFor(actor).filter(entry => entry.available && entry.armed));
  if (only) entries = entries.filter(entry => entry.sourceId === only);
  if (moment === "transform") entries = entries.filter(entry => answersEntering(actor, entry, entered));
  if (answered) entries = entries.filter(entry => !answered.has(entry.blockId));
  if (stacks !== null) entries = entries.map(entry => ({ ...entry, stacks }));
  return entries;
}

/** These Triggered entries run for a Moment - for a test. */
export function runPassFor(actor, moment, entries, context = {}) {
  return runPass(actor, moment, getMoment(moment), entries, context, "triggered", true);
}

/** One half of a Moment: everything of one kind that answers it. */
async function runPass(actor, moment, definition, entries, context, mode, quiet = false) {
  const nothing = { slots: {}, fired: 0 };
  if (!entries.length) return nothing;

  const scope = { data: actor.system, errors: [], context, queue: [] };
  const { slots, spent } = collectReactive(entries, moment, scope, { mode });

  for (const message of scope.errors) {
    console.warn(`DBU TTRPG | ${actor.name}: ${message}`);
  }
  if (!spent.length) return nothing;

  // A stack it would give gained as another's instead (Maximum the Overwhelm (1)) - before anything is written.
  if (moment !== "instead-of-stack") await gainedInstead(actor, entries, slots);

  // Life and Ki as they were, to say what the effects gave back once it is written (the user's).
  const pools = quiet ? null : { life: Number(actor.system.life?.value) || 0, ki: Number(actor.system.ki?.value) || 0 };
  // What a Triggered effect spends of Ki is a price, the player's to pay with what pays Ki (the user's, 2026-11-28): asked in the
  // chip's window where something besides Ki could (ki-pools.mjs). An Automatic one's Ki taken (the Draining Aspect's) is a loss.
  // Counted as used while they run (registry.mjs usesLeft), till their uses are written below - from before anything is written: a stack it gives
  // is itself a Moment, and one that answers gaining a stack answered its own, a 1/Encounter over and over (Plant Monster (7), 2026-12-25).
  // Its own taken off after, from what is there then: a pass begun inside another and ended after it (a State entered, its own effects) put the outer
  // one's back for good, and every 1/Round of it read as used for the rest of the session (found going over the owner's characters, 2026-12-22).
  const own = spent.map(use => `${use.sourceId}#${use.block}`);
  usesRunning.set(actor.uuid, [...(usesRunning.get(actor.uuid) ?? []), ...own]);
  const ranOut = () => {
    const still = [...(usesRunning.get(actor.uuid) ?? [])];
    for (const id of own) { const at = still.indexOf(id); if (at >= 0) still.splice(at, 1); }
    if (still.length) usesRunning.set(actor.uuid, still);
    else usesRunning.delete(actor.uuid);
  };
  let price;
  try { price = await writeStateful(actor, slots, { paying: mode === "triggered" }); }
  catch (error) { ranOut(); throw error; }
  const regained = pools ? regainedLines(actor, slots, pools) : [];
  // A verb that did nothing because the player chose nothing - Patient Sniper's "None" - leaves its use unspent.
  const declined = new Set();
  // A stack asked where to go and not answered (gainOneOf): a message of its own with a button to place it - gone from the chat
  // once every stack on it is placed (the user's).
  const unplaced = [];
  // `alone`: all there was to it - a Surge not to be had then leaves the use; beside something else, had all the same, it does not.
  const alone = (scope.queue.length === 1) && !Object.keys(slots).length;
  try {
    for (const call of scope.queue) {
      const result = await runVerb(actor, { ...call, alone }, context);
      if (result === UNSPENT) declined.add(call.verb);
      if (result?.unplaced) unplaced.push(result.unplaced);
      // What a verb has to say - whom a Condition is against (sayNearest) - with the rest of it.
      if (result?.says && pools) regained.push(`<li>${Handlebars.escapeExpression(result.says)}</li>`);
    }
  } finally {
    ranOut();
  }
  if (unplaced.length) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="dbu-check"><ul class="dbu-auto-list">${unplaced.map((each, at) => unplacedLine(actor, each, at)).join("")}</ul></div>`,
      flags: { "dbu-ttrpg": { unplacedCount: unplaced.length } } });
  }
  const counted = declined.size ? spent.filter(use => !callsAny(entries, use, declined)) : spent;
  // Nothing chosen of all there was: its price back, not told as spent ("None" cost In the Realm of Angels (2) its Divine Ki).
  if (counted.length) await price.said();
  else await price.unpaid();

  await recordUses(actor, counted, definition, context, spent);
  // Quiet where the caller says what it did on a card of its own - a Maneuver's Life and Ki, by source (chat.mjs gainsHtml).
  if (!quiet) await announce(actor, entries, spent, moment, regained);

  return { slots, fired: spent.length, declined: declined.size > 0 };
}

/**
 * "Instead of a stack of Overwhelm, you may gain a stack of Over-Maximum through the 3rd effect of Aerodynamic": each stack a Trait's script is about
 * to give, asked of what answers it (instead-of-stack, `insteadOf("aerodynamic", 3)`) - answered, one stack less of what was coming.
 */
async function gainedInstead(actor, entries, slots) {
  for (const [key, slot] of Object.entries(slots)) {
    if (!RESOURCE_STACKS.test(key) || !((Number(slot?.add) || 0) > 0)) continue;
    for (const part of slot.parts ?? []) {
      if ((part.op !== "add") || !((Number(part.value) || 0) >= 1)) continue;
      const through = actor.items?.get?.(part.sourceId)?.flags?.["dbu-ttrpg"]?.sourceId ?? "";
      const effect = Number(entries.find(entry => entry.blockId === `${part.sourceId}#${part.block}`)?.program?.blocks?.[0]?.modifiers?.effect) || 0;
      if (!through || !effect) continue;
      const context = { through, effect, resource: RESOURCE_STACKS.exec(key)[1] };
      if (!reactiveFor(actor).some(entry => entry.available && (entry.program.blocks?.[0]?.moment === "instead-of-stack"))) return;
      await (await import("../chat.mjs")).offerTriggers(actor, "instead-of-stack", context);
      const answered = await fireMoment(actor, "instead-of-stack", context, { quiet: true });
      if (!answered?.fired) continue;
      part.value -= 1;
      slot.add -= 1;
    }
  }
}

/**
 * A Slot named "<name>.stacks" is how an effect raises or lowers a Resource.
 *
 * The only Slot pattern that ends that way, and the only thing that ever put a Resource
 * on a character - which it did not do, until it did.
 */
const RESOURCE_STACKS = /^(\w+)\.stacks$/;

/**
 * What the Moment did to the Resources, as one update to the bag that holds them.
 *
 * Written whole with a ForcedReplacement, because that is the only way a removal sticks
 * on an ObjectField: merged in the ordinary way, a key that has gone is a key that was
 * simply not mentioned, and it stays.
 *
 * A Resource at nothing is removed rather than left at zero. `hasResource` asks whether
 * the character has one at all, and a duration takes one away by deleting its key - so a
 * zero left lying about is a Resource that is still there as far as both are concerned.
 */
// `covered`: a price past what is held, paid with another Resource too (conditions.mjs payersOf) - the whole of it, for who asks.
function resourceUpdates(actor, slots, covered = {}) {
  const names = Object.keys(slots)
    .map(key => RESOURCE_STACKS.exec(key))
    .filter(Boolean)
    .map(match => match[1]);
  if (!names.length) return null;

  const limits = resourceLimits(actor);
  let held = { ...(actor.system.resources ?? {}) };
  let changed = false;

  for (const name of names) {
    const current = held[name]?.stacks ?? 0;
    // The declared ceiling, or none at all where the Trait declares no maximum: a
    // Resource nobody bounded is unbounded, not bounded at zero.
    const max = limits[name] ?? held[name]?.max ?? 0;
    const raw = Math.round(applySlot(slots, `${name}.stacks`, current));
    const stacks = Math.max(0, max ? Math.min(raw, max) : raw);

    // Spent past what is held, with something else to pay for it: the whole price settled below, its own and that together.
    if ((raw < 0) && payersOf(actor, name).length) {
      covered[name] = current - raw;
      continue;
    }
    if (stacks === current) continue;
    changed = true;

    if (stacks > 0) held[name] = { stacks, max };
    else delete held[name];
  }
  // Once every one is written: another may be gained by the same script.
  for (const [name, price] of Object.entries(covered)) {
    held = stacksTaken(actor, name, price, held);
    changed = true;
  }

  return changed ? held : null;
}

/** Put what the Moment changed onto the character. */
// `paying`: the Ki it takes is a price (a Triggered effect's), paid as the player says (the user's, 2026-11-28).
// What was spent is told (`said`) once its verbs have run, and given back (`unpaid`) where the player chose nothing.
async function writeStateful(actor, slots, { paying = false } = {}) {
  const updates = {};
  const taken = key => (paying && !(slots[key]?.parts ?? []).some(part => part.op === "set"))
    ? -(slots[key]?.parts ?? []).filter(part => (part.op === "add") && (Number(part.value) < 0)).reduce((sum, part) => sum + Number(part.value), 0) : 0;
  // Divine Ki its script takes: a price, spent as any (Blue Saiyan (3), In the Realm of Angels (2)).
  const divinePrice = taken("divineKi.value");
  // A price in Ki: what its script took off, and what pays it - the rest given back to the Ki Points and taken from the pool chosen.
  let kiPrice = 0;
  if (paying && ("ki.value" in slots) && !(slots["ki.value"]?.parts ?? []).some(part => part.op === "set")) {
    kiPrice = -(slots["ki.value"]?.parts ?? []).filter(part => (part.op === "add") && (Number(part.value) < 0))
      .reduce((sum, part) => sum + Number(part.value), 0);
  }
  let kiPool = "ki";
  if (kiPrice > 0) {
    const { askPlayersKiPool } = await import("../ki-pools.mjs");
    kiPool = (await askPlayersKiPool(actor, { amount: kiPrice, capacity: 0 })) || "ki";
  }

  // Resources first, since the rest of this is one update and this is part of it.
  const covered = {};
  const resources = resourceUpdates(actor, slots, covered);
  // Gained, where that is a Moment of its own - Comfort's - answered once written.
  const gained = resources ? [...new Set([...GAINED_MOMENTS, ...Object.keys(resources).filter(name => asksStacksGained(actor, name))])].filter(name =>
    (Number(resources[name]?.stacks) || 0) > (Number(actor.system.resources?.[name]?.stacks) || 0)) : [];
  // How many of each, read before they are written.
  const counts = Object.fromEntries(gained.map(name => [name,
    (Number(resources[name]?.stacks) || 0) - (Number(actor.system.resources?.[name]?.stacks) || 0)]));
  if (resources) {
    // Reached dynamically, like every other call from here into conditions.mjs: that
    // module imports fireMoment from this one, and a static import back closes the
    // circle.
    const { replaceObject } = await import("../conditions.mjs");
    updates["system.resources"] = replaceObject(resources);
    // Stacks gone take their clocks with them - Greed of the Hera's Power, lost at the start of the turn; Conduit of Spirit (3)'s one: a
    // clock left behind would take a stack gained later off before its own time.
    const { clocksSpent } = await import("../durations.mjs");
    const timed = actor.system.timed ?? [];
    const running = Object.entries(actor.system.resources ?? {}).reduce((list, [name, held]) => {
      const left = Number(resources[name]?.stacks) || 0;
      return (left < (Number(held?.stacks) || 0)) ? clocksSpent(list, name, left) : list;
    }, timed);
    if (running !== timed) updates["system.timed"] = running;
  }

  for (const [key, { path, read, writes, cap }] of Object.entries(STATEFUL)) {
    if (!(key in slots)) continue;

    const before = read(actor);
    let raised = applySlot(slots, key, before);
    // Superior Durability (2): "Halve the amount of Life Points you would lose from the effects of a Combat Condition,
    // Environmental Qualities, or Damage Over Time" - what those took, half of it given back (the loss rounded down).
    if ((key === "life.value") && (actor.system.effects?.slots?.["life.lossHalved"] === true)) {
      const lost = -(slots[key]?.parts ?? []).filter(part => (part.op === "add") && (Number(part.value) < 0)
        && /^(condition|quality|battlefield|high):/.test(part.sourceId ?? "")).reduce((sum, part) => sum + Number(part.value), 0);
      if (lost > 0) raised += lost - Math.floor(lost / 2);
    }
    // Dead (2): what your own effects take - not a Condition's, a Quality's, the Battlefield's - halved, rounded down.
    if ((key === "life.value") && (actor.system.effects?.slots?.["life.ownLossHalved"] === true)) {
      const own = -(slots[key]?.parts ?? []).filter(part => (part.op === "add") && (Number(part.value) < 0)
        && !/^(condition|quality|battlefield|high):/.test(part.sourceId ?? "")).reduce((sum, part) => sum + Number(part.value), 0);
      if (own > 0) raised += own - Math.floor(own / 2);
    }
    // Undead Survival (3): "While you are in the Undying State, you cannot regain Life Points through the effects of any of your
    // Traits" - what your own effects add, left off; a Condition's, a Quality's, the Battlefield's are not yours.
    if ((key === "life.value") && (actor.system.effects?.slots?.["undead.noTraitHealing"] === true)
      && ((Number(actor.system.states?.undying) || 0) > 0)) {
      const healed = (slots[key]?.parts ?? []).filter(part => (part.op === "add") && (Number(part.value) > 0)
        && !/^(condition|quality|battlefield|high):/.test(part.sourceId ?? "")).reduce((sum, part) => sum + Number(part.value), 0);
      if (healed > 0) raised -= healed;
    }
    // Its Ki price paid elsewhere (`kiPool`): given back to the Ki Points, taken from that pool below.
    if ((key === "ki.value") && (kiPrice > 0) && (kiPool !== "ki")) {
      const elsewhere = (kiPool === "ns") ? Math.min(kiPrice, Number(actor.system.narrativeStamina?.value) || 0) : kiPrice;
      raised += elsewhere;
      if (kiPool === "dkp") updates["system.divineKi.value"] = Math.max(0, (Number(actor.system.divineKi?.value) || 0) - elsewhere);
      if (kiPool === "ns") updates["system.narrativeStamina.value"] = Math.max(0, (Number(actor.system.narrativeStamina?.value) || 0) - elsewhere);
    }
    // Raised no further than the most there may be; what was already above it is left.
    const settled = (cap && (raised > before)) ? Math.min(raised, Math.max(before, cap(actor))) : raised;
    if (writes) {
      Object.assign(updates, writes(actor, settled));
      continue;
    }
    // Life Points are the one value with a stated exception to the floor, and even that
    // has to be granted by something - the Undying State.
    const negative = (key === "life.value")
      && !!actor.system.effects?.slots?.["life.allowNegative"];
    // Survivor's least, below nothing - and its (7): "If one of your effects would ... set your amount of Life Points to 1
    // while your Life Points are below 0, instead set your Life Points to 1 above your lowest possible amount" - Undying's.
    const least = (key === "life.value") ? Math.min(0, Number(actor.system.life?.min) || 0) : 0;
    let value = Math.round(settled);
    if (least && (before < 0) && (slots[key]?.set === 1)) value = least + 1;
    updates[path] = negative ? value : Math.max(least, value);
  }

  // The Ki Points held before this was written (ki-regained, below).
  const kiHeldBefore = Number(actor.system.ki?.value) || 0;
  // Adaptation Points spent by the script - adaptation-spent, how many (Genetic Focus: Angel's).
  const spentAdaptation = resources ? Math.max(0, (Number(actor.system.resources?.adaptation?.stacks) || 0)
    - (Number(resources.adaptation?.stacks) || 0)) : 0;
  // And Overwhelm spent - taken off, not set to nothing as Overwhelming Fighter (2) loses it: overwhelm-spent (Suppression of Power (6)).
  const overwhelmParts = slots["overwhelm.stacks"]?.parts ?? [];
  const spentOverwhelm = (resources && overwhelmParts.length && !overwhelmParts.some(part => part.op === "set"))
    ? (covered.overwhelm ?? Math.max(0, (Number(actor.system.resources?.overwhelm?.stacks) || 0) - (Number(resources.overwhelm?.stacks) || 0))) : 0;
  // And Evil Points taken off - Power of Evil (4)'s evil-points-spent.
  const evilParts = slots["evilpoints.stacks"]?.parts ?? [];
  const spentEvil = (resources && evilParts.length && !evilParts.some(part => part.op === "set"))
    ? Math.max(0, (Number(actor.system.resources?.evilpoints?.stacks) || 0) - (Number(resources.evilpoints?.stacks) || 0)) : 0;
  // The Life Points as they were, and what of them their own effects take - not a Condition's, a Quality's, the Battlefield's (below).
  const lifeWas = Number(actor.system.life?.value) || 0;
  const lifeOwn = (slots["life.value"]?.parts ?? []).some(part => (part.op === "add") && (Number(part.value) < 0) && !/^(condition|quality|battlefield|high):/.test(part.sourceId ?? ""));
  // Whose doing it is, should it leave them at their least (Revenge Bomber (3)) - and not the last attack's (Karyon Core (2)).
  if (updates["system.life.value"] < lifeWas) {
    updates["flags.dbu-ttrpg.ownDefeat"] = lifeOwn && (updates["system.life.value"] <= Math.min(0, Number(actor.system.life?.min) || 0));
    if (actor.getFlag?.("dbu-ttrpg", "lastAttackDamage")) updates["flags.dbu-ttrpg.lastAttackDamage"] = null;
  }
  // The pools a price came from, as they were.
  const had = { "system.ki.value": Number(actor.system.ki?.value) || 0, "system.divineKi.value": Number(actor.system.divineKi?.value) || 0,
    "system.narrativeStamina.value": Number(actor.system.narrativeStamina?.value) || 0 };
  // A Life Point Cost that takes you through a Health Threshold, answered as if an Opponent's attack had (`life.asKnocked` - Deep Red (7)).
  const by = ((slots["life.asKnocked"] === true) && Number.isFinite(updates["system.life.value"]))
    ? await (await import("../chat.mjs")).knockedAsOnce(actor, updates["system.life.value"]) : "";
  if (!foundry.utils.isEmpty(updates)) await actor.update(updates, { ...((kiPrice > 0) ? { dbuNoStamina: true } : {}), ...(by ? { dbuKnockedAs: by } : {}) });
  // Life Points a Combat Condition takes - Poisoned's, Compelled's: ends Sleeping (chat.mjs lifeTaken). What a Trait of theirs costs them does not.
  const sapped = (Number.isFinite(updates["system.life.value"]) ? slots["life.value"]?.parts ?? [] : [])
    .filter(part => (Number(part.value) < 0) && /^condition:(poisoned|compelled)$/.test(part.sourceId ?? "")).reduce((sum, part) => sum - Number(part.value), 0);
  if (sapped > 0) await (await import("../chat.mjs")).lifeTaken(actor, sapped);
  // Through a Health Threshold by it: "Apparel loses 1 Break Value"; and "If you reduce your Life Points below a Health Threshold through your own effects",
  // Reduced Momentum - but Kaioken's (2), said in its script (`life.noReduced`), and Deep Red (7)'s, answered as an Opponent's.
  if (!actor.dbuRehearsal && (updates["system.life.value"] < lifeWas)) {
    const chat = await import("../chat.mjs");
    const lines = chat.crossesThreshold(actor, lifeWas, updates["system.life.value"]);
    if (lines) {
      await chat.sayApparelBreak(actor, 1, lines);
      if (lifeOwn && !by && (slots["life.noReduced"] !== true)) await chat.reducedMomentum(actor);
    }
  }
  if (gained.length) await stacksGained(actor, gained, counts);
  if (spentAdaptation) await (await import("../chat.mjs")).answerFor(actor, "adaptation-spent", { spent: spentAdaptation });
  if (spentOverwhelm) await (await import("../chat.mjs")).answerFor(actor, "overwhelm-spent", { spent: spentOverwhelm });
  if (spentEvil) await (await import("../chat.mjs")).answerFor(actor, "evil-points-spent", { spent: spentEvil });
  // Ki Points regained - ki-regained (Spiritual Master (2)).
  const kiAfter = updates["system.ki.value"];
  const kiBefore = kiHeldBefore;
  if (Number.isFinite(kiAfter) && Number.isFinite(kiBefore) && (kiAfter > kiBefore)) {
    await (await import("../chat.mjs")).answerFor(actor, "ki-regained", { regained: kiAfter - kiBefore });
  }
  const divine = divinePrice + (((kiPrice > 0) && (kiPool === "dkp")) ? kiPrice : 0);
  return {
    // Divine Ki spent on it, said (chat.mjs divineSpent).
    said: async () => { if (divine > 0) await (await import("../chat.mjs")).divineSpent(actor, divine); },
    unpaid: async () => {
      if (!(divinePrice > 0) && !(kiPrice > 0)) return;
      const back = Object.fromEntries(Object.entries(had).filter(([path, before]) => Number(updates[path]) < before));
      if (Object.keys(back).length) await actor.update(back, { dbuNoStamina: true });
    }
  };
}

/**
 * Verbs act on the world, which is why the interpreter only queues them.
 *
 * Adding one costs a case here and a line in the author's guide, and nothing else.
 */
/**
 * Stacks of these Resources just gained: Battle Born's - on any of its three Combat Rolls - is a Moment (`battle-born`),
 * what is the player's asked in a window first (Primitive Durability's "If you gain a stack of Battle Born").
 */
// `through`: the Trait they came through, where who gives them says so (gainedThrough).
export async function stacksGained(actor, names, counts = {}, through = "") {
  const { offerTriggers } = await import("../chat.mjs");
  // Adaptation Points gained this Combat Round, how many - Biological Weapon (3)'s `adaptationTwiceThisRound`.
  if (names.includes("adaptation") && globalThis.game?.combat?.started) {
    const round = `${game.combat.id}:${game.combat.round ?? 0}`;
    const held = actor.getFlag?.("dbu-ttrpg", "adaptationRound");
    const count = ((held?.round === round) ? (Number(held.count) || 0) : 0) + Math.max(1, Number(counts.adaptation) || 1);
    await actor.setFlag?.("dbu-ttrpg", "adaptationRound", { round, count });
  }
  // Overwhelm's - Redirected Energy's "Upon gaining a stack of Overwhelm" - and Demonic Power's - Demons of the Makyo
  // Star's - with how many.
  // And Power's - Greed of the Hera's "Each time you gain a stack(s) of Power".
  for (const [name, moment] of [["overwhelm", "overwhelm-gained"], ["demonicpower", "demonic-power-gained"],
    ["power", "power-gained"], ["negativeenergy", "negative-energy-gained"], ["sunlight", "sunlight-gained"],
    // Spite - Stand Out Tuffle (6)'s "If you gain a stack of Spite".
    ["spite", "spite-gained"],
    // Adaptation Points - Offensive Design's "If you gain an Adaptation Point".
    ["adaptation", "adaptation-gained"]]) {
    if (!names.includes(name)) continue;
    const context = { gained: Math.max(1, Number(counts[name]) || 1), ...(through ? { through } : {}) };
    await offerTriggers(actor, moment, context);
    await fireMoment(actor, moment, context);
  }
  // Any other whose effects ask for it by its name (`stacks-gained/<resource>`).
  for (const name of names.filter(each => asksStacksGained(actor, each))) {
    const context = { gained: Math.max(1, Number(counts[name]) || 1), ...(through ? { through } : {}) };
    await offerTriggers(actor, `stacks-gained/${name}`, context);
    await fireMoment(actor, `stacks-gained/${name}`, context);
  }
  // Comfort's - Comfortable Count's "If you gain a stack of Comfort".
  if (names.includes("comfort")) {
    await offerTriggers(actor, "comfort-gained");
    await fireMoment(actor, "comfort-gained");
  }
  if (!names.some(name => String(name).startsWith("battleborn"))) return;
  await offerTriggers(actor, "battle-born");
  return fireMoment(actor, "battle-born");
}

/** Whether an effect of theirs answers that Resource gained (`stacks-gained/<resource>`). */
function asksStacksGained(actor, name) {
  return reactiveFor(actor).some(entry => String(entry.program.blocks?.[0]?.moment ?? "") === `stacks-gained/${name}`);
}

/** The Resources whose stacks gained are a Moment where an effect writes them - Comfort's. */
const GAINED_MOMENTS = Object.freeze(["comfort", "overwhelm", "demonicpower", "power", "negativeenergy", "sunlight", "adaptation"]);

/** A character an effect named, by uuid or by name, or nothing. */
function named(who) {
  if (!who) return null;
  return fromUuidSync(String(who))
    ?? game.actors?.find(a => a.name === String(who))
    ?? null;
}

async function runVerb(actor, call, context) {
  const verb = call?.verb;
  const args = call?.args ?? [];

  switch (verb) {
    case "remove":
      return removeCondition(actor, args[0] ?? context.condition);

    case "gain":
      return gainCondition(actor, args[0], args[1] ?? 1);

    case "steadfastEnter": {
      // A Steadfast Check with this added to its Dice Score; made, the State, for the duration.
      const { die, bonus = 0, target, natural = 0 } = actor.system.steadfast ?? {};
      const modifier = Number(args[0]) || 0;
      const roll = await new Roll([die, natural ? `${natural}` : "", bonus ? `${bonus}` : "", modifier ? `${modifier}` : ""]
        .filter(Boolean).join(" + ").replace("+ -", "- ")).evaluate();
      // Failed, what may pass it instead is asked first (chat.mjs rescueSteadfast) - Primitive Durability's.
      const { rescueSteadfast, steadfastCheckFlag } = await import("../chat.mjs");
      const rescued = (roll.total >= target) ? "" : await rescueSteadfast(actor, roll.total, target);
      const passed = (roll.total >= target) || Boolean(rescued);
      // Its die on the card, for what may change it after - turned round, the State entered or left with it.
      const base = `Steadfast Check - needing ${target}`;
      await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }),
        flavor: `${base} - ${rescued ? `failed, passed by ${rescued}` : (passed ? "passed" : "failed")}`,
        flags: { "dbu-ttrpg": { check: steadfastCheckFlag(actor, roll, natural,
          { target, base, passed, ...((args[1] && !["life", "saiyan-genes"].includes(String(args[1]))) ? { enter: [String(args[1]), args[2] ?? null] } : {}) }) } } });
      // Dormant Saiya Power (2): "If you succeed, set your Life Points to 1."
      if (passed && (String(args[1]) === "life")) {
        await actor.update({ "system.life.value": 1 });
        const { answerFor } = await import("../chat.mjs");
        return void await answerFor(actor, "steadfast-made/life", {});
      }
      // Saiyan Genes (4), (5): Life 1 under the Critical Health Threshold, Adaptation Points to their Maximum, Battle Creation to 3 asked.
      if (passed && (String(args[1]) === "saiyan-genes")) return (await import("../chat.mjs")).saiyanGenesPassed(actor);
      if (passed && args[1]) return enterState(actor, args[1], 1, args[2] ?? null);
      return;
    }

    case "reduceOpponentLife": {
      const opponent = context?.opponentUuid ? fromUuidSync(context.opponentUuid) : null;
      const amount = Number(actor.system.attributes?.[String(args[0] ?? "")]?.mod) || 0;
      if (!opponent || (amount <= 0)) return;
      const { reduceLifePoints } = await import("../chat.mjs");
      return reduceLifePoints(opponent, amount, { reason: actor.name });
    }

    case "allyEmpowers": return (await import("../chat.mjs")).allyEmpowers(actor, Math.max(1, Number(args[0]) || 1), call.use, context);
    case "markGiver": return (await import("../chat.mjs")).markGiver(actor, String(args[0] ?? ""), Number(args[1]) || 0, context);
    case "clashForStacks": return (await import("../chat.mjs")).clashForCondition(actor, [args[0], args[1], "any", args[2]], context, call.use,
      Math.max(1, Math.floor(Number(args[3]) || 1)));
    case "legendForKi": return (await import("../chat.mjs")).legendRealized(actor, { kiOnly: true });
    case "drainingNow": {
      const before = { ki: Number(actor.system.ki?.value) || 0, life: Number(actor.system.life?.value) || 0 };
      await fireMoment(actor, "start-of-turn", {}, { only: "aspect:draining", quiet: true });
      const took = [["Ki", before.ki - (Number(actor.system.ki?.value) || 0)], ["Life", before.life - (Number(actor.system.life?.value) || 0)]].filter(([, n]) => n > 0);
      return took.length ? { says: `Draining: ${took.map(([pool, n]) => `${n} ${pool} Points lost`).join(", ")}` } : undefined;
    }
    case "legendAgain": return (await import("../chat.mjs")).legendAgain(actor);
    case "legendShared": return (await import("../chat.mjs")).legendShared(actor, String(args[0] ?? "allies"));
    case "ignoreAspectForKarma": return (await import("../chat.mjs")).ignoreAspectForKarma(actor, String(args[0] ?? ""), String(args[1] ?? ""));
    case "ignoreAspectHere": return (await import("../transformations.mjs")).ignoreAspectHere(actor, String(args[0] ?? ""), context?.enteredIds ?? null);
    case "sayNearest": {
      if (!((Number(actor.system?.conditions?.[String(args[0])]) || 0) > 0)) return;
      const { nearestOpponents, nearestCharacters } = await import("../guidance.mjs");
      const near = ((Number(args[1]) || 1) >= 2) ? nearestCharacters(actor) : nearestOpponents(actor);
      return near.length ? { says: `${getTrait(String(args[0]))?.name ?? args[0]} against ${near.map(each => each.name).join(" or ")}` } : undefined;
    }
    case "rollToIgnoreAspect": return (await import("../chat.mjs")).rollToIgnoreAspect(actor, String(args[0] ?? ""), Number(args[1]) || 7);
    case "enteredGains": {
      const item = actor.items?.get?.(String(context?.enteredId ?? ""));
      if (!item) return UNSPENT;
      return (await import("../transformations.mjs")).giveAspectWhileIn(actor, item, String(args[0] ?? ""));
    }
    case "legendRealized": {
      const { legendRealized } = await import("../chat.mjs");
      return legendRealized(actor);
    }

    case "kiForLife": {
      const { kiForLife } = await import("../chat.mjs");
      return kiForLife(actor);
    }

    case "comfortForOverwhelm": {
      const { comfortForOverwhelm } = await import("../chat.mjs");
      return comfortForOverwhelm(actor);
    }

    case "rulerAllies": {
      const { rulerAllies } = await import("../chat.mjs");
      return rulerAllies(actor);
    }

    case "shardCarriers": {
      const { shardCarriers } = await import("../chat.mjs");
      return shardCarriers(actor, context?.struck ?? []);
    }

    case "shardStrike": {
      const { shardStrike } = await import("../chat.mjs");
      return shardStrike(actor);
    }

    case "shardBurst": {
      const { shardBurst } = await import("../chat.mjs");
      return shardBurst(actor);
    }

    case "debuff": return (await import("../chat.mjs")).debuff(actor);
    case "lifeBurn": return (await import("../chat.mjs")).lifeBurn(actor);
    case "namekianTechnique": return (await import("../chat.mjs")).namekianTechnique(actor);
    case "studyCharacter": return (await import("../chat.mjs")).studyCharacter(actor);
    case "studyAll": return (await import("../chat.mjs")).studyAll(actor);
    case "grandTrigger": return (await import("../transformations.mjs")).grandTrigger(actor, call?.use);
    case "fullAwakening": return (await import("../transformations.mjs")).fullAwakening(actor);
    case "enterLinked": return (await import("../chat.mjs")).enterLinked(actor, String(args[0] ?? ""), call?.use ?? null);
    case "spectatorCheer": return (await import("../chat.mjs")).spectatorCheer(actor);
    case "commandMinions": return (await import("../chat.mjs")).commandMinions(actor);
    case "reabsorbGoops": return (await import("../chat.mjs")).reabsorbGoops(actor,
      (Number(args[0]) === 1) ? Infinity : Math.max(1, Math.min(3, Number(context?.actionsSpent) || 1)), { newOnes: Number(args[0]) === 1 });
    case "pokoMinion": return (await import("../chat.mjs")).pokoMinion(actor);
    case "yakiMaster": return (await import("../chat.mjs")).yakiMaster(actor);
    case "copyClone": return (await import("../chat.mjs")).copyClone(actor, context?.targets?.[0] ?? null);
    case "consumeBrood": return (await import("../chat.mjs")).consumeBrood(actor);
    case "spectatorLeft": return (await import("../chat.mjs")).spectatorLeft(actor);
    case "motivatingPerformance": return (await import("../chat.mjs")).motivatingPerformance(actor);
    case "motivatedLeft": return (await import("../chat.mjs")).motivatedLeft(actor);
    case "dynamicHypeEnds": return (await import("../chat.mjs")).dynamicHypeEnds(actor);
    case "juryRig": return (await import("../chat.mjs")).juryRig(actor);
    case "lightningPower": return (await import("../chat.mjs")).lightningPower(actor);
    case "lionsHeart": return (await import("../chat.mjs")).lionsHeart(actor);
    case "healingSurgeThenPowerUp": return (await import("../chat.mjs")).healingSurgeThenPowerUp(actor, call?.use ?? null);
    case "adamantineStrike": return (await import("../chat.mjs")).adamantineStrike(actor);
    case "allOutTransform": return (await import("../chat.mjs")).allOutTransform(actor);
    case "gainKarma": return (await import("../karma.mjs")).gainKarma(actor, Number(args[0]) || 0);
    case "oneActionOutOfSequence": return (await import("../fusion-traits.mjs")).oneActionOutOfSequence(actor);
    case "bioFusionGrow": return (await import("../fusion-traits.mjs")).bioFusionGrow(actor);
    case "mergedTuffleForgo": return (await import("../fusion-traits.mjs")).mergedTuffleForgo(actor);
    case "allOutStart": return (await import("../chat.mjs")).allOutStart(actor);
    case "jumpStartPower": return (await import("../chat.mjs")).jumpStartPower(actor);
    case "jumpStart": return (await import("../chat.mjs")).jumpStart(actor);
    case "warmUpPower": return (await import("../chat.mjs")).warmUpPower(actor);
    case "slowStarter": return (await import("../chat.mjs")).slowStarter(actor);
    case "instantCraft": return (await import("../chat.mjs")).instantCraft(actor);
    case "teamBrace": return (await import("../chat.mjs")).teamBrace(actor);
    case "terrifyingPresence": return (await import("../chat.mjs")).terrifyingPresence(actor);
    case "mentalWarfare": return (await import("../chat.mjs")).mentalWarfare(actor, context?.knockedUuid);
    case "opportunist": return (await import("../chat.mjs")).opportunist(actor, context?.knockedUuid);
    case "eternalRival": return (await import("../chat.mjs")).eternalRival(actor);
    case "desperateRally": return (await import("../chat.mjs")).desperateRally(actor);
    case "bagOfTricks": return (await import("../chat.mjs")).bagOfTricks(actor);
    case "battleEdge": return (await import("../chat.mjs")).battleEdge(actor);
    case "undyingDetermination": return (await import("../chat.mjs")).undyingDetermination(actor);
    case "steadyAction": return (await import("../chat.mjs")).steadyAction(actor);
    case "weaponFixer": return (await import("../chat.mjs")).weaponFixer(actor);
    case "surgeOutOfSequence": return (await import("../chat.mjs")).surgeOutOfSequence(actor);
    case "standardOutOfSequence": return (await import("../chat.mjs")).standardOutOfSequence(actor);
    case "wildCards": return (await import("../chat.mjs")).wildCards(actor, String(args[0] ?? ""));
    case "swaggerChoose": return (await import("../chat.mjs")).swaggerChoose(actor);
    case "swaggerSpend": return (await import("../chat.mjs")).swaggerSpend(actor);
    case "sakeDrink": return (await import("../chat.mjs")).sakeDrink(actor);
    case "sakeBottle": return (await import("../chat.mjs")).sakeBottle(actor);
    case "variableFighter": return (await import("../chat.mjs")).variableFighter(actor, Boolean(context?.armed));
    case "undyingEnds": return (await import("../chat.mjs")).undyingEnds(actor);
    case "enhancedMark": return (await import("../chat.mjs")).enhancedMark(actor);
    case "yoinkGrenade": return (await import("../chat.mjs")).yoinkGrenade(actor, context);
    case "yoinkGuard": return (await import("../chat.mjs")).yoinkGuard(actor, context);
    case "silentFootsteps": return (await import("../chat.mjs")).silentFootsteps(actor);
    case "analyticFighter": return (await import("../chat.mjs")).analyticFighter(actor, args[0], context);
    case "explosivePerformance": return (await import("../chat.mjs")).explosivePerformance(actor);
    case "rageStrike": return (await import("../chat.mjs")).rageStrike(actor);
    case "judoStrike": return (await import("../chat.mjs")).judoStrike(actor);
    case "speedblitz": return (await import("../chat.mjs")).speedblitz(actor);
    case "multiTypeStart": return (await import("../chat.mjs")).multiTypeStart(actor);
    case "personalEscape": return (await import("../use-maneuver.mjs")).escapeGrapple(actor, { free: true });
    case "surgingFocus": return (await import("../chat.mjs")).surgingFocus(actor);
    case "surgingSpare": return (await import("../chat.mjs")).surgingSpare(actor);
    case "goof": return (await import("../chat.mjs")).goof(actor);
    case "hocusPocus": return (await import("../chat.mjs")).hocusPocus(actor);
    case "gadaboutPower": return (await import("../chat.mjs")).gadaboutPower(actor);
    case "gadaboutTurn": return (await import("../chat.mjs")).gadaboutTurn(actor);

    case "dancerHype": {
      const { dancerHype } = await import("../chat.mjs");
      return dancerHype(actor);
    }

    case "rangerMove": {
      const { rangerMove } = await import("../chat.mjs");
      return rangerMove(actor);
    }

    case "whack": {
      const { whack } = await import("../chat.mjs");
      return whack(actor);
    }

    case "boom": {
      const { boom } = await import("../chat.mjs");
      return boom(actor);
    }

    case "shedCondition": {
      const { keptByOpponent } = await import("../conditions.mjs");
      const besides = args.map(name => String(name).toLowerCase());
      const held = Object.entries(actor.system?.conditions ?? {}).filter(([key, stacks]) => ((Number(stacks) || 0) > 0)
        && !besides.includes(key) && (getTrait(key)?.kind === "conditions") && (getTrait(key)?.combatCondition !== false)
        && !keptByOpponent(actor, key));
      if (!held.length) return UNSPENT;
      const { askPlayerChoice } = await import("../chat.mjs");
      const key = (held.length === 1) ? held[0][0] : await askPlayerChoice(actor, `${actor.name}: a stack off`,
        [...held.map(([each]) => ({ value: each, label: getTrait(each)?.name ?? each })), { value: "none", label: "None" }]);
      const stacks = held.find(([each]) => each === key)?.[1];
      if (stacks === undefined) return UNSPENT;
      const { setCondition } = await import("../conditions.mjs");
      return setCondition(actor, key, (Number(stacks) || 0) - 1);
    }

    case "integrateMajinDama": {
      const { integrateMajinDama } = await import("../majin-dama.mjs");
      return integrateMajinDama(actor);
    }
    case "expelMajinDama": {
      const { expelMajinDama } = await import("../majin-dama.mjs");
      return expelMajinDama(actor);
    }
    case "cutthroatShove": {
      const { cutthroatShove } = await import("../chat.mjs");
      return cutthroatShove(actor);
    }
    case "glassSoldiers": {
      const { glassSoldiers } = await import("../chat.mjs");
      return glassSoldiers(actor);
    }

    case "mutationRally": return (await import("../chat.mjs")).mutationRally(actor, args[0]);
    case "tuffleLegacy": return (await import("../chat.mjs")).tuffleLegacy(actor, String(args[0] ?? "grudge"));
    case "wildChildAccess": return (await import("../chat.mjs")).wildChildAccess(actor);
    case "wildChildFeral": return (await import("../chat.mjs")).wildChildFeral(actor);
    case "neoTuffleFocus": return (await import("../chat.mjs")).neoTuffleFocus(actor);
    case "shadowRaisedSphere": return (await import("../chat.mjs")).demonRaisedSphere(actor, "shadow");
    case "shinjinRest": return (await import("../chat.mjs")).shinjinRest(actor);
    case "namekianFocus": return (await import("../chat.mjs")).namekianFocus(actor);
    case "angelRaisedStart": return (await import("../chat.mjs")).angelRaisedStart(actor);
    case "arcosianHit": return (await import("../chat.mjs")).arcosianHit(actor);
    case "demonRaisedSphere": return (await import("../chat.mjs")).demonRaisedSphere(actor);
    case "wereChoice": return (await import("../chat.mjs")).wereChoice(actor);
    case "terrifyingVisage": return (await import("../chat.mjs")).terrifyingVisage(actor);
    case "innateWeapon": return (await import("../chat.mjs")).innateWeapon(actor);
    case "lightConsume": return (await import("../chat.mjs")).lightConsume(actor, context?.targets?.[0] ?? null);
    case "lightDigest": return (await import("../chat.mjs")).lightDigest(actor);
    case "lightBurn": return (await import("../chat.mjs")).lightBurn(actor);
    case "shedPlates": return (await import("../chat.mjs")).shedPlates(actor);
    case "shedding": return (await import("../chat.mjs")).shedding(actor);
    case "spectralEnter": return (await import("../chat.mjs")).spectralEnter(actor);
    case "spectralExit": return (await import("../chat.mjs")).spectralExit(actor);
    case "bloodlustFeed": return (await import("../chat.mjs")).bloodlustFeed(actor, Number(args[0]) || 1);
    case "bloodlustStarve": return (await import("../chat.mjs")).bloodlustStarve(actor);
    case "broodMinion": return (await import("../chat.mjs")).broodMinion(actor);
    case "dissipate": return (await import("../chat.mjs")).dissipate(actor);
    case "quillBurst": return (await import("../chat.mjs")).quillBurst(actor);
    case "weatherSurge": return (await import("../chat.mjs")).weatherSurge(actor);
    case "grappleFollowUp": return (await import("../chat.mjs")).grappleFollowUp(actor, call?.use ?? null, context);
    case "grippyGrab": return (await import("../chat.mjs")).grippyGrab(actor);
    case "regenerateSurge": return (await import("../chat.mjs")).regenerateSurge(actor);
    case "alternateSight": return (await import("../chat.mjs")).alternateSight(actor, context?.targets?.[0] ?? null);
    case "arborealSurge": return (await import("../chat.mjs")).arborealSurge(actor);
    case "uproot": return (await import("../chat.mjs")).uproot(actor);
    case "bloodSteadfast": return (await import("../chat.mjs")).bloodSteadfast(actor, context?.knockedUuid);
    case "yakiSwarm": return (await import("../chat.mjs")).yakiSwarm(actor);
    case "kindheartedBoost": return (await import("../chat.mjs")).kindheartedBoost(actor, context?.targets?.[0] ?? null);
    case "battleBornMove": return (await import("../chat.mjs")).battleBornMove(actor);
    case "tuffleFusion": return (await import("../chat.mjs")).tuffleFusion(actor, context?.targets?.[0] ?? null);
    case "felineRallyKi": return (await import("../chat.mjs")).felineRallyKi(actor);
    case "catBurglarCopy": return (await import("../chat.mjs")).catBurglarCopy(actor, context?.opponentUuid ?? "");
    case "progenitor": return (await import("../chat.mjs")).progenitor(actor);
    case "miniMajin": return (await import("../chat.mjs")).miniMajin(actor, Number(args[0]) || 0);
    case "aiiieee": return (await import("../chat.mjs")).aiiieee(actor);
    case "glassKnights": return (await import("../chat.mjs")).glassKnights(actor);
    case "glassDecorations": return (await import("../chat.mjs")).glassDecorations(actor);
    case "glassSoldiersMove": {
      const { glassSoldiersMove } = await import("../chat.mjs");
      return glassSoldiersMove(actor);
    }

    case "glassification": {
      const { glassification } = await import("../chat.mjs");
      return glassification(actor, Number(context?.actionsSpent) || 1);
    }

    case "experiencedFighter": {
      const { experiencedFighter } = await import("../chat.mjs");
      return experiencedFighter(actor, context?.targets?.[0] ?? null);
    }

    case "clearConditions": {
      // Earthling Resolve (3): "remove all Combat Conditions afflicting you (except Suffocating)".
      const besides = args.map(name => String(name).toLowerCase());
      const { setCondition } = await import("../conditions.mjs");
      for (const [key, stacks] of Object.entries(actor.system?.conditions ?? {})) {
        if (!((Number(stacks) || 0) > 0) || besides.includes(key)) continue;
        const trait = getTrait(key);
        if ((trait?.kind !== "conditions") || (trait.combatCondition === false)) continue;
        await setCondition(actor, key, 0);
      }
      return;
    }

    case "rescueByPressure": {
      const { rescueByPressure } = await import("../chat.mjs");
      return rescueByPressure(actor);
    }

    case "pressureCheck": {
      const { pressureCheck } = await import("../chat.mjs");
      return pressureCheck(actor);
    }

    case "knockedProneClash": {
      const { knockedProneClash } = await import("../chat.mjs");
      return knockedProneClash(actor, context?.knockedUuid);
    }

    case "demonicImpediment": {
      const { demonicImpediment } = await import("../chat.mjs");
      return demonicImpediment(actor);
    }

    case "wrathSteadfast": {
      const { wrathSteadfast } = await import("../chat.mjs");
      return wrathSteadfast(actor, context?.knockedUuid);
    }
    case "impairFailed": {
      const { impairKnocked } = await import("../chat.mjs");
      return impairKnocked(actor, context?.failedUuid, "Wrath of the Dragon");
    }
    case "mastersPlace":
    case "mastersPlaceAny": {
      const { mastersPlace } = await import("../chat.mjs");
      return mastersPlace(actor, verb === "mastersPlaceAny");
    }
    case "freeFlowingStance": {
      const { freeFlowingStance } = await import("../chat.mjs");
      return freeFlowingStance(actor, Number(context?.actionsSpent) || 1);
    }
    case "failSteadfastKnocked": {
      const { steadfastFailedBy } = await import("../chat.mjs");
      return steadfastFailedBy(actor, context?.knockedUuid, context?.threshold);
    }
    case "buddySystem": {
      const { buddySystem } = await import("../chat.mjs");
      return buddySystem(actor);
    }
    case "pacifistMend": {
      const { pacifistMend } = await import("../chat.mjs");
      return pacifistMend(actor, context?.allyUuid, context?.gained);
    }
    case "pacifistEmpower": {
      const { pacifistEmpower } = await import("../chat.mjs");
      return pacifistEmpower(actor);
    }
    case "warriorEmpower": {
      const { warriorEmpower } = await import("../chat.mjs");
      return warriorEmpower(actor);
    }
    case "conduitPower": {
      const { conduitPower } = await import("../chat.mjs");
      return conduitPower(actor);
    }
    case "bioBondTo": return (await import("../chat.mjs")).bioBondTo(actor, context?.allyUuid);
    case "bondTo": {
      const { bondTo } = await import("../chat.mjs");
      return bondTo(actor, context?.allyUuid);
    }
    case "impairKnocked": {
      const { impairKnocked } = await import("../chat.mjs");
      return impairKnocked(actor, context?.knockedUuid);
    }
    case "ragingOrSuperior": {
      const { ragingOrSuperior } = await import("../chat.mjs");
      return ragingOrSuperior(actor);
    }
    case "chaosDie": {
      const { rollChaosDie } = await import("../chat.mjs");
      return rollChaosDie(actor, { start: String(args[0] ?? "") === "start" });
    }
    case "stressTest": {
      const { forcedStressTest } = await import("../chat.mjs");
      return forcedStressTest(actor, "Straining");
    }
    case "transformationOutOfSequence": {
      const { allOutTransform } = await import("../chat.mjs");
      // Granted for one thing only (its argument, transformations.mjs intoTerms): none of theirs it may enter, nothing.
      if (!args[0]) return allOutTransform(actor);
      const T = await import("../transformations.mjs");
      const into = T.resolveInto(actor, String(args[0]), call?.use ?? null, context);
      // `lend` (Deeper than Instinct (2)'s "even if you do not have access to it"): the one named, not had, given for now - had while it is in
      // use (`whileIn` itself: taken back as it is left, transformations.mjs leftTransformation), and taken back at once if not entered.
      const lent = await T.lendInto(actor, into);
      if (!T.intoOpen(actor, into)) {
        if (lent) await T.removeTransformation(actor, lent.id);
        return UNSPENT;
      }
      // What an earlier entering's Legend Realized gave, put by: one that fails its Stress Test, or gives none, finds none.
      const legend = String(args[1] ?? "") === "divineLegend";
      if (legend && actor.getFlag?.("dbu-ttrpg", "legendEntered")) await actor.unsetFlag("dbu-ttrpg", "legendEntered");
      const entered = await allOutTransform(actor, { into, intoBy: call?.use?.name ?? "" });
      if (lent && actor.items.has(lent.id) && !actor.items.get(lent.id)?.system?.active) await T.removeTransformation(actor, lent.id);
      // "gain Divine Ki Points equal to the Dice Score of your Legend Realized roll" - Divine Stepping Stone (2).
      if (legend && (entered !== UNSPENT)) await (await import("../chat.mjs")).divineFromLegend(actor);
      return entered;
    }
    case "leaveForPower": return (await import("../chat.mjs")).leaveForPower(actor, String(args[0] ?? ""), call?.use ?? null);
    case "markKnocked": {
      const { markKnocked } = await import("../chat.mjs");
      return markKnocked(actor, context?.knockedUuid, String(args[0] ?? ""), Number(args[1]) || 1, String(args[2] ?? "end"), call?.use?.name ?? "");
    }

    case "knockedJustBelow": {
      // Whoever the Moment knocked through a Health Threshold (`knockedUuid`): their Life Points set to 1 lower than the line
      // of the Health Threshold they are now in - "set their Life Points to 1 lower than that threshold".
      // Or, on your own threshold Moment, you - "regain Life Points until you are 1 Life Point below that Health Threshold".
      const knocked = context?.knockedUuid ? fromUuidSync(context.knockedUuid) : (context?.threshold ? actor : null);
      if (!knocked?.system?.life) return UNSPENT;
      const { default: DBUCharacterData } = await import("../data/actor-character.mjs");
      const keys = Object.keys(DBUCharacterData.THRESHOLDS);
      const at = keys.indexOf(String(knocked.system.threshold?.key ?? "healthy"));
      if (at < 1) return UNSPENT;
      const held = knocked.system.life, max = Number(held.thresholdMax ?? held.max) || 0;
      const line = Math.floor(max * DBUCharacterData.THRESHOLDS[keys[at - 1]].above);
      // No higher than they can be: Maximum Life Points taken leave the line where it was.
      const set = Math.max(0, Math.min(line - 1, Number(held.ceiling ?? held.max) || 0));
      if (set === (Number(knocked.system.life.value) || 0)) return;
      const { requestActorUpdate } = await import("../chat.mjs");
      return requestActorUpdate(knocked, { "system.life.value": set });
    }

    case "inflictedLosesKi": {
      const inflicted = context?.inflictedUuid ? fromUuidSync(context.inflictedUuid) : null;
      if (!inflicted?.system?.ki) return UNSPENT;
      const named = String(args[0] ?? "highest").toLowerCase();
      const mods = Object.values(actor.system?.attributes ?? {}).map(attribute => Number(attribute?.mod) || 0);
      const amount = Math.max(0, (named === "highest") ? Math.max(0, ...mods) : (Number(actor.system?.attributes?.[named]?.mod) || 0));
      if (!amount) return UNSPENT;
      const { reduceKiPoints } = await import("../chat.mjs");
      return reduceKiPoints(inflicted, amount, { reason: call?.use?.name || actor.name });
    }

    case "lifeBelowNextThreshold": {
      // Your own Life Points set to 1 lower than the line of the next Health Threshold down - or, already below the one named, to their
      // lowest (Defeated, where Defeat is allowed) - an Environmental Quality's at the end of a turn (Desolated's).
      const life = actor.system?.life;
      if (!life) return UNSPENT;
      const { default: DBUCharacterData } = await import("../data/actor-character.mjs");
      const keys = Object.keys(DBUCharacterData.THRESHOLDS);
      const at = keys.indexOf(String(actor.system.threshold?.key ?? "healthy"));
      const below = keys.indexOf(String(args[0] ?? "injured").toLowerCase());
      const max = Number(life.thresholdMax ?? life.max) || 0;
      const line = DBUCharacterData.nextThresholdLine(Number(life.value) || 0, max, Boolean(actor.system.typicalMinion));
      const set = ((below >= 0) && (at > below)) || (line === null)
        ? (Number(life.min) || 0)
        : Math.min(Number(life.value) || 0, line - 1);
      if (set === (Number(life.value) || 0)) return;
      const { requestActorUpdate, sayApparelBreak } = await import("../chat.mjs");
      const written = await requestActorUpdate(actor, { "system.life.value": set });
      // `knocked` - "trigger any effects that would occur for being knocked through a Health Threshold": the Steadfast Check and what answers
      // it come of the Life Points written (combat.mjs announceThreshold); the Apparel's Break Value is taken here, a line crossed either way.
      if (line !== null) await sayApparelBreak(actor);
      return written;
    }

    case "lifeJustBelow": {
      // Your Life Points 1 lower than the line of the Health Threshold named - where it begins, which is the one above it's `above`
      // (Critical's line, Injured's 1/10) - up from Defeated too: Lone Warrior (5).
      const life = actor.system?.life;
      if (!life) return UNSPENT;
      const { default: DBUCharacterData } = await import("../data/actor-character.mjs");
      const keys = Object.keys(DBUCharacterData.THRESHOLDS);
      const at = keys.indexOf(String(args[0] ?? "critical").toLowerCase());
      if (at < 1) return UNSPENT;
      const set = Math.min(Math.floor((Number(life.thresholdMax ?? life.max) || 0) * DBUCharacterData.THRESHOLDS[keys[at - 1]].above) - 1, Number(life.ceiling ?? life.max) || 0);
      if (set === (Number(life.value) || 0)) return;
      return actor.update({ "system.life.value": set }, { dbuForceUp: true });
    }

    case "lifeToKi": {
      const { lifeToKi } = await import("../chat.mjs");
      return lifeToKi(actor, Number(args[0]) || 0, String(args[1] ?? ""), { ...context, use: call?.use ?? null });
    }

    case "followAlly": {
      const { followAlly } = await import("../chat.mjs");
      return followAlly(actor);
    }

    case "hazyDragon": {
      const { hazyDragon } = await import("../chat.mjs");
      return hazyDragon(actor);
    }
    case "nobleDragon": {
      const { nobleDragon } = await import("../chat.mjs");
      return nobleDragon(actor, context);
    }
    case "negativeEnergy": {
      const { negativeEnergy } = await import("../chat.mjs");
      return negativeEnergy(actor);
    }
    case "negativeClash": {
      const { negativeClash } = await import("../chat.mjs");
      return negativeClash(actor);
    }
    case "struckLoseKi": {
      const { reduceKiPoints } = await import("../chat.mjs");
      const amount = Math.max(0, Math.floor(Number(args[0]) || 0));
      const struck = [...new Set(context?.struck ?? [])].map(uuid => fromUuidSync(uuid)).filter(who => who?.system?.ki && (who.uuid !== actor.uuid));
      if (!amount || !struck.length) return UNSPENT;
      for (const who of struck) await reduceKiPoints(who, amount, { reason: call?.use?.name || actor.name });
      return;
    }
    case "parasiteDrain": {
      const { parasiteDrain } = await import("../chat.mjs");
      return parasiteDrain(actor, context);
    }
    // Whom, asked of whoever plays them - not waited for (the user's, 2026-12-11: Lock On held the turn's card till it was answered). What
    // is chosen is only kept (their Target, Enemy, Inferior), read later; nothing on the turn's or the Round's card waits on it.
    case "chooseSpecimen": return askedApart((await import("../chat.mjs")).askSpecimen(actor), "Genetic Focus: Neo-Tuffle");
    case "chooseInferior": {
      const { askInferior } = await import("../chat.mjs");
      return askedApart(askInferior(actor), "Tuffle Superiority");
    }
    case "chooseEnemy": {
      const { askEnemy } = await import("../chat.mjs");
      return askedApart(askEnemy(actor), "Burning Hatred");
    }

    case "lockOn": {
      const { askLockOn } = await import("../chat.mjs");
      return askedApart(askLockOn(actor), "Lock On");
    }

    case "turnTechnique": {
      const { favoredTechniqueId, favoredTechniqueTP } = await import("../favored.mjs");
      const favored = actor.items?.get?.(favoredTechniqueId(actor));
      const named = call?.use?.name || "A Technique for this turn";
      const cap = favoredTechniqueTP(actor);
      if (!favored || !cap) {
        ui.notifications.warn(`${actor.name}: ${named} - no Favored Technique chosen, or it is not built yet.`);
        return UNSPENT;
      }
      const foundation = favored.system.signature.foundation ?? "";
      const [item] = await actor.createEmbeddedDocuments("Item", [{
        name: `${favored.name} (this turn)`, type: "maneuver", img: favored.img ?? "icons/magic/lightning/bolt-strike-blue.webp",
        flags: { "dbu-ttrpg": { turnTechnique: { foundation, cap } } },
        system: { type: "standard", attacking: true, requiresTarget: true, tags: ["signature"], signature: { level: "super", foundation } }
      }]);
      const { openForPlayer } = await import("../chat.mjs");
      return openForPlayer(actor, item, `${named}: build its Signature Technique - ${foundation ? `${foundation[0].toUpperCase()}${foundation.slice(1)}, ` : ""}up to ${cap} TP, `
        + "no Technique Points spent. Gone at the end of the turn.");
    }

    case "encounterTechnique": {
      const { tierTpCap } = await import("../technique.mjs");
      const cap = tierTpCap(actor.system.baseTierOfPower);
      const [item] = await actor.createEmbeddedDocuments("Item", [{
        name: "Inherited Creativity Technique", type: "maneuver", img: "icons/magic/lightning/bolt-strike-blue.webp",
        flags: { "dbu-ttrpg": { encounterTechnique: true } },
        system: { type: "standard", attacking: true, requiresTarget: true, tags: ["signature"], signature: { level: "super" } }
      }]);
      const { openForPlayer } = await import("../chat.mjs");
      return openForPlayer(actor, item,
        `Inherited Creativity: build its Signature Technique - up to ${cap} TP, no Disadvantages, no Technique Points spent.`);
    }

    case "steadfastPass":
      // Nothing of its own: what asked for it (chat.mjs rescueSteadfast) passes the Check once it has answered.
      return;

    case "trigger": {
      // What answers it and is left to the player (Triggered) is offered in a window on their client first.
      const moment = String(args[0] ?? "");
      const { offerTriggers } = await import("../chat.mjs");
      await offerTriggers(actor, moment);
      return fireMoment(actor, moment, context);
    }

    case "spendAdversaryActions": {
      // An Elite's or a Villain's Adversary Actions (the Counter Actions they have in their place): `all` of those left, or
      // `any` number of them, asked. How many were spent, added as stacks of the Resource named after - what the rest of
      // the effect reads (a Numb to count down, Energy Charges to add). None spent, nothing done.
      if (!actor.system?.adversaryNarrative) return UNSPENT;
      const { actionsLeft, spendActions } = await import("../combat.mjs");
      const left = game.combat?.started ? actionsLeft(actor, "counter") : (Number(actor.system.actions?.counter) || 0);
      if (left <= 0) return UNSPENT;
      let spent = left;
      if (String(args[0] ?? "all") === "any") {
        const { askPlayerAmount } = await import("../chat.mjs");
        spent = Math.max(0, Math.min(left, Math.floor(Number(await askPlayerAmount(actor, `${actor.name}: Adversary Actions`, left,
          `Adversary Actions to spend (${left} left)`)) || 0)));
      }
      if (!spent) return UNSPENT;
      if (game.combat?.started) await spendActions(actor, spent, "counter");
      if (args[1]) {
        const name = String(args[1]).toLowerCase();
        const { setResource } = await import("../chat.mjs");
        await setResource(actor, name, (Number(actor.system.resources?.[name]?.stacks) || 0) + spent);
      }
      return;
    }

    case "shedForAdversaryActions": {
      // Any number of Adversary Actions, asked - no more than those left nor the Combat Condition stacks held (but the ones named):
      // as many stacks shed, one at a time, which asked as shedCondition asks it. Each stack its own Condition (Stable Foe (6)'s).
      if (!actor.system?.adversaryNarrative) return UNSPENT;
      const besides = args.map(name => String(name).toLowerCase());
      const stacksHeld = Object.entries(actor.system?.conditions ?? {}).filter(([key, stacks]) => ((Number(stacks) || 0) > 0)
        && !besides.includes(key) && (getTrait(key)?.kind === "conditions") && (getTrait(key)?.combatCondition !== false))
        .reduce((sum, [, stacks]) => sum + (Number(stacks) || 0), 0);
      const { actionsLeft, spendActions } = await import("../combat.mjs");
      const left = game.combat?.started ? actionsLeft(actor, "counter") : (Number(actor.system.actions?.counter) || 0);
      const most = Math.min(left, stacksHeld);
      if (most <= 0) return UNSPENT;
      const { askPlayerAmount } = await import("../chat.mjs");
      const spent = Math.max(0, Math.min(most, Math.floor(Number(await askPlayerAmount(actor, `${actor.name}: Combat Conditions off`, most,
        "Adversary Actions to spend, a stack off each", { note: `${left} Adversary Action${(left === 1) ? "" : "s"} left, ${stacksHeld} stack${(stacksHeld === 1) ? "" : "s"} held` })) || 0)));
      if (!spent) return UNSPENT;
      if (game.combat?.started) await spendActions(actor, spent, "counter");
      for (let shed = 0; shed < spent; shed++) await runVerbNamed(actor, "shedCondition", besides);
      return;
    }

    case "gainStamina":
    case "spendStamina":
    case "multiplyStamina": {
      // Narrative Stamina - an Elite's or a Villain's, refilled to its most each Combat Round (combat.mjs newRoundFor):
      // regained (never past that most), spent (refused without enough of it), or multiplied ("double
      // your Narrative Stamina", past its most until the Round refills it).
      if (!actor.system?.adversaryNarrative) return UNSPENT;
      const held = Number(actor.system.narrativeStamina?.value) || 0;
      const most = Number(actor.system.narrativeStamina?.max) || 0;
      const amount = Math.max(0, Math.floor(Number(args[0]) || 0));
      let next = held;
      if (verb === "gainStamina") next = Math.max(held, Math.min(most, held + amount));
      else if (verb === "spendStamina") {
        if (held < amount) {
          ui.notifications.warn(`${actor.name} has ${held} Narrative Stamina; this needs ${amount}.`);
          return UNSPENT;
        }
        next = held - amount;
      } else next = Math.floor(held * (Number.isFinite(Number(args[0])) ? Math.max(0, Number(args[0])) : 1));
      // None to lose, all of it lost: done all the same (Superior Being (5)).
      if (next === held) return ((verb === "spendStamina") || ((verb === "multiplyStamina") && !held)) ? undefined : UNSPENT;
      return actor.update({ "system.narrativeStamina.value": next });
    }

    case "outOfSequenceOn": {
      const { outOfSequenceGranted } = await import("../use-maneuver.mjs");
      return actor.update(outOfSequenceGranted(Math.max(1, Number(args[0]) || 1)));
    }
    case "divineKiOrSuperior": return (await import("../chat.mjs")).divineKiOrSuperior(actor);
    case "outOfSequenceForDivine": return (await import("../chat.mjs")).outOfSequenceForDivine(actor, Number(args[0]) || 0, String(args[1] ?? ""));
    case "instantModeOn": {
      const { instantGranted } = await import("../use-maneuver.mjs");
      return actor.update(instantGranted(Number(args[0]) || 0, String(args[1] ?? "")));
    }
    case "instantModeOff": {
      const { instantMode, INSTANT_MODE } = await import("../use-maneuver.mjs");
      const mode = instantMode(actor);
      if (!mode.on || (mode.source !== String(args[0] ?? ""))) return UNSPENT;
      return actor.setFlag("dbu-ttrpg", INSTANT_MODE, { on: false, reduce: mode.reduce, source: "" });
    }
    case "fillResourceFor": {
      const { resourceCeiling, resourceDefinitions } = await import("./traits.mjs");
      const name = String(args[0] ?? "").toLowerCase();
      const most = Number(resourceCeiling(resourceDefinitions()[name], actor)) || 0;
      const had = Number(actor.system.resources?.[name]?.stacks) || 0;
      if (!most || (had >= most)) return UNSPENT;
      const held = { ...(actor.system.resources ?? {}) };
      held[name] = { ...(held[name] ?? {}), stacks: most, max: Math.max(Number(held[name]?.max) || 0, most) };
      const { replaceObject } = await import("../conditions.mjs");
      await actor.update({ "system.resources": replaceObject(held) });
      await expiresAt(actor, name, args[1], most - had);
      return stacksGained(actor, [name]);
    }
    case "enterStateForKi": {
      // Will of the Warrior (4) with Proud Heritage (4): "Spend 4(bT) Ki Points to enter the Raging State" - or "2(bT) additional Ki Points to
      // enter the Superior State instead". Which, asked; each only where something can pay it. Paid as a script's Ki price is (writeStateful):
      // from the pool the player picks - Ki, Divine Ki, the Narrative Stamina - with nothing counted on the Capacity.
      const { askPlayerChoice } = await import("../chat.mjs");
      const { getTrait } = await import("./traits.mjs");
      const { canPayKi, payKi } = await import("../ki-pools.mjs");
      const options = [[String(args[0] ?? ""), Math.max(0, Number(args[1]) || 0)], [String(args[3] ?? ""), Math.max(0, Number(args[4]) || 0)]]
        .filter(([state, cost]) => state && (!cost || canPayKi(actor, cost, 0)));
      if (!options.length) return UNSPENT;
      const picked = (options.length === 1) ? options[0][0] : await askPlayerChoice(actor, `${actor.name}: which State`, [
        ...options.map(([state, cost]) => ({ value: state, label: `${getTrait(state)?.name ?? state} (${cost} Ki Points)` })),
        { value: "none", label: "Neither" }]);
      const chosen = options.find(([state]) => state === picked);
      if (!chosen) return UNSPENT;
      if (chosen[1] && !(await payKi(actor, chosen[1], { capacity: 0, reason: getTrait(chosen[0])?.name ?? chosen[0] }))) return UNSPENT;
      return enterState(actor, chosen[0], 1, args[2]);
    }
    case "enterStateOneOf": {
      const { askPlayerChoice } = await import("../chat.mjs");
      const { getTrait } = await import("./traits.mjs");
      const states = [String(args[0] ?? ""), String(args[1] ?? "")].filter(Boolean);
      const picked = await askPlayerChoice(actor, `${actor.name}: which State`, [...states.map(id => ({ value: id, label: getTrait(id)?.name ?? id })),
        { value: "none", label: "Neither" }]);
      if (!states.includes(picked)) return UNSPENT;
      return enterState(actor, picked, 1, args[2]);
    }
    case "fillResource": {
      // To its most - Emperor (4)'s. None below it, nothing done and nothing spent.
      const { resourceCeiling, resourceDefinitions } = await import("./traits.mjs");
      const definitions = resourceDefinitions();
      const held = { ...(actor.system.resources ?? {}) };
      const gained = [];
      for (const name of args.map(each => String(each).toLowerCase())) {
        const most = Number(resourceCeiling(definitions[name], actor)) || 0;
        if (!most || ((Number(held[name]?.stacks) || 0) >= most)) continue;
        gained.push(name);
        held[name] = { ...(held[name] ?? {}), stacks: most, max: Math.max(Number(held[name]?.max) || 0, most) };
      }
      if (!gained.length) return UNSPENT;
      const { replaceObject } = await import("../conditions.mjs");
      await actor.update({ "system.resources": replaceObject(held) });
      return stacksGained(actor, gained);
    }
    case "greedySleep": return (await import("../chat.mjs")).greedySleep(actor);
    case "threeEyesDrop": return (await import("../chat.mjs")).threeEyesDrop(actor);
    case "heroSwitch": return (await import("../chat.mjs")).heroSwitch(actor);
    case "tamagamiIntegrate": return (await import("../chat.mjs")).tamagamiIntegrate(actor);
    case "cyberCopy": return (await import("../chat.mjs")).cyberCopy(actor, context);
    case "mutantIntegrate": return (await import("../chat.mjs")).mutantIntegrate(actor);
    case "mutantConsume": return (await import("../chat.mjs")).mutantConsume(actor);
    case "trollPower": return (await import("../chat.mjs")).trollPower(actor);
    case "bioBerserk": return (await import("../chat.mjs")).bioBerserk(actor);
    case "demonGenesRoll": return (await import("../chat.mjs")).demonGenesRoll(actor);
    case "actionOnRoll": {
      // The die rolled and shown; at the number or more, an Action.
      const roll = await new Roll(String(args[0] ?? "1d10")).evaluate();
      const at = Number(args[1]) || 10;
      const gained = (Number(roll.total) || 0) >= at;
      await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }),
        flavor: `${call?.use?.name || "An effect"} - ${gained ? "an Action gained" : `no Action (${at} needed)`}` });
      if (gained) await actor.update(actionsLeftChanges(actor, STATEFUL["actions.remaining"].read(actor) + 1));
      return gained;
    }
    case "heranGenesTrade": return (await import("../chat.mjs")).heranGenesTrade(actor);
    case "shadowGenesTrade": return (await import("../chat.mjs")).shadowGenesTrade(actor);
    case "undeadRise": return (await import("../chat.mjs")).undeadRise(actor);
    case "sadisticKi": return (await import("../chat.mjs")).sadisticKi(actor);
    case "demonicGod": return (await import("../chat.mjs")).demonicGod(actor);
    case "supercomputerAlly": return (await import("../chat.mjs")).supercomputerAlly(actor);
    case "nanomachineDefeat": return (await import("../chat.mjs")).nanomachineDefeat(actor);
    case "onboardFocus": return (await import("../chat.mjs")).onboardFocus(actor);
    case "lingeringPower": return (await import("../chat.mjs")).lingeringPower(actor);
    case "namelessStrike": return (await import("../chat.mjs")).namelessStrike(actor);
    case "recoloredSurge": return (await import("../chat.mjs")).recoloredSurge(actor, String(args[0] ?? "healing"));
    case "gripBomb": return (await import("../chat.mjs")).gripBomb(actor);
    case "gravityMove": return (await import("../chat.mjs")).gravityMove(actor);
    case "zoonerKiSurge": return (await import("../chat.mjs")).zoonerKiSurge(actor);
    case "zoonerHealingSurge": return (await import("../chat.mjs")).zoonerHealingSurge(actor);
    case "standOutOniSurge": return (await import("../chat.mjs")).standOutOniSurge(actor);
    case "standOutRobotRegain": return (await import("../chat.mjs")).standOutRobotRegain(actor);
    case "regainLifeOrKi": return (await import("../chat.mjs")).regainLifeOrKi(actor, Number(args[0]) || 1);
    case "saibaRegain": return (await import("../chat.mjs")).saibaRegain(actor);
    case "broodClearing": return (await import("../chat.mjs")).broodClearing(actor);
    case "coordinateMinion": return (await import("../chat.mjs")).coordinateMinion(actor);
    case "markMinion": return (await import("../chat.mjs")).markMinion(actor);
    case "sacrificeMinion": return (await import("../chat.mjs")).sacrificeMinion(actor);
    case "supporterEmpower": return (await import("../chat.mjs")).supporterEmpower(actor);
    case "blueprintPower": return (await import("../chat.mjs")).blueprintPower(actor);
    case "mindsetShed": return (await import("../chat.mjs")).mindsetShed(actor);
    case "markedEnergyCharge": return (await import("../chat.mjs")).markedEnergyCharge(actor, String(args[0] ?? ""), Number(args[1]) || 1);
    case "maneuverOutOfSequence": return (await import("../chat.mjs")).maneuverOutOfSequence(actor, ...args.map(each => String(each ?? "")));
    case "powerUpWithMore": return (await import("../chat.mjs")).powerUpWithMore(actor, Number(args[0]) || 1);
    case "dnaAbsorb": return (await import("../chat.mjs")).dnaAbsorb(actor);
    case "useBack": return (await import("../chat.mjs")).useBack(actor, String(args[0] ?? ""));
    case "grappleStrike": return (await import("../chat.mjs")).grappleStrike(actor);
    case "nearestStrike": return (await import("../chat.mjs")).nearestStrike(actor);
    case "guardRobot": return (await import("../chat.mjs")).guardRobot(actor);
    case "aidRobot": return (await import("../chat.mjs")).aidRobot(actor);
    case "employedStrength": return (await import("../chat.mjs")).employedStrength(actor);
    case "employedSpeed": return (await import("../chat.mjs")).employedSpeed(actor);
    case "employedSmarts": return (await import("../chat.mjs")).employedSmarts(actor);
    case "weaponizedPower": return (await import("../chat.mjs")).weaponizedPower(actor);
    case "casteKnightStrike": return (await import("../chat.mjs")).casteKnightStrike(actor);
    case "castePawnStrike": return (await import("../chat.mjs")).castePawnStrike(actor);
    case "basicStrike": return (await import("../chat.mjs")).basicStrike(actor, "", context);
    case "adaptationOffer": return (await import("../chat.mjs")).adaptationOffer(actor, String(args[0] ?? ""), Number(args[1]) || 0,
      String(args[2] ?? ""), context);
    case "surgeRevive": return (await import("../chat.mjs")).surgeRevive(actor);
    case "timeSkip": return (await import("../chat.mjs")).timeSkip(actor, context);
    case "timeLag": return (await import("../chat.mjs")).timeLag(actor);
    case "thresholdForKi": return (await import("../chat.mjs")).thresholdForKi(actor, Number(args[0]) || 0);
    case "lifeForStacks": return (await import("../chat.mjs")).lifeForStacks(actor, String(args[0] ?? ""), Number(args[1]) || 0, String(args[2] ?? "") === "all");
    case "upkeepWhileIn": return (await import("../chat.mjs")).upkeepWhileIn(actor, String(args[0] ?? ""), String(args[1] ?? ""), Math.max(0, Number(args[2]) || 0), call?.use ?? null);
    case "clashForEither": return (await import("../chat.mjs")).clashForCondition(actor, [args[0], ...args.slice(2)], context, call?.use ?? null, 0, String(args[1] ?? ""));
    case "enterStateSpared": return (await import("../chat.mjs")).enterSurgingSpared(actor, () => enterState(actor, args[0], args[1], args[2]));
    case "drawDesign": return (await import("../racial.mjs")).drawDesign(actor, String(args[0] ?? ""));
    case "clashForCondition": return (await import("../chat.mjs")).clashForCondition(actor, args, context, call?.use ?? null);
    case "clashesToHold": return (await import("../chat.mjs")).clashesToHold(actor, String(args[0] ?? ""), context?.maneuver ?? call?.use ?? null);
    case "releaseHeld": return (await import("../chat.mjs")).releaseHeld(actor, String(args[0] ?? ""));
    case "basicAttackBackAt": return (await import("../chat.mjs")).basicAttackBackAt(actor, context?.maneuver ?? call?.use ?? null);
    case "decideInitiative": return (await import("../chat.mjs")).decideInitiative(actor);
    case "steadfastReset": return (await import("../chat.mjs")).steadfastReset(actor, Number(args[0]) || 0,
      args.slice(1).map(each => String(each ?? "")).filter(Boolean), call?.use ?? null);
    case "exploitMark": return (await import("../chat.mjs")).exploitMark(actor, call?.use ?? null);
    case "uniqueAsInstant": return (await import("../chat.mjs")).uniqueAsInstant(actor);
    case "recoveryForCounters": return (await import("../chat.mjs")).recoveryForCounters(actor, Number(args[0]) || 1, Number(args[1]) || 0, call?.use ?? null);
    case "studiedAllySurging": return (await import("../chat.mjs")).studiedAllySurging(actor, call?.use?.name ?? "");
    case "defeatKnocked": return (await import("../chat.mjs")).defeatKnocked(actor, context?.knockedUuid);
    case "superiorOrSurgingInferior": return (await import("../chat.mjs")).superiorOrSurgingInferior(actor, String(args[0] ?? "turn"), call?.use?.name ?? "");
    case "leaveAfterAttack": return (await import("../chat.mjs")).leaveAfterAttack(actor, call?.use ?? null, context?.maneuver ?? null);
    case "lendStateForStacks": return (await import("../chat.mjs")).lendStateForStacks(actor, String(args[0] ?? ""), String(args[1] ?? ""), Number(args[2]) || 1,
      String(args[3] ?? ""), context?.targets?.[0] ?? null, call?.use ?? null);
    case "gainUpTo": {
      const name = String(args[0] ?? "").toLowerCase();
      const { resourceCeiling, resourceDefinitions } = await import("./traits.mjs");
      const definition = resourceDefinitions()[name], had = Number(actor.system.resources?.[name]?.stacks) || 0;
      const most = Math.min(Math.max(0, Math.floor(Number(args[1]) || 0)),
        definition ? Math.max(Number(actor.system.resources?.[name]?.max) || 0, resourceCeiling(definition, actor)) - had : Infinity);
      if (most <= 0) return UNSPENT;
      const { askPlayerAmount, setResource } = await import("../chat.mjs");
      const gained = (most === 1) ? 1 : Math.min(most, Math.max(0, Math.floor(Number(await askPlayerAmount(actor, `${actor.name}: ${definition?.label ?? name}`, most, "Stacks gained")) || 0)));
      if (!gained) return UNSPENT;
      await setResource(actor, name, had + gained);
      return stacksGained(actor, [name], { [name]: gained });
    }
    case "oweStacks": return (await import("../chat.mjs")).oweStacks(actor, String(args[0] ?? ""), Number(args[1]) || 1);
    case "moreEnergyCharge": {
      // Its price, a Resource and how many, once the Charge is there: at the most one can hold, or its window closed, none is taken.
      const [stack, many] = [String(args[0] ?? ""), Math.max(1, Number(args[1]) || 1)];
      const held = () => Number(actor.system.resources?.[stack]?.stacks) || 0;
      if (stack && (held() < many)) return UNSPENT;
      if (!await (await import("../use-maneuver.mjs")).declareCharge(actor)) return UNSPENT;
      const C = stack ? await import("../chat.mjs") : null;
      if (stack === "revengepoints") await C.spendRevenge(actor, many);
      else if (stack) await C.setResource(actor, stack, held() - many);
      return undefined;
    }
    case "noteWhileIn": {
      // Kept on the Transformation this effect is of, until it is left (`$row.noted`).
      const T = await import("../transformations.mjs");
      const trait = actor.items?.get?.(String(call?.use?.sourceId ?? ""));
      const owner = actor.items?.get?.(trait?.system?.transformation ?? "");
      return owner ? T.setRowChoice(owner, "noted", "1") : UNSPENT;
    }
    case "startTechnique": {
      const cap = Math.max(1, Number(args[0]) || 1);
      const named = call?.use?.name || "A Technique till your next turn";
      const [item] = await actor.createEmbeddedDocuments("Item", [{
        name: `${named} (until your next turn)`, type: "maneuver", img: "icons/magic/lightning/bolt-strike-blue.webp",
        flags: { "dbu-ttrpg": { turnTechnique: { foundation: "", cap, until: "start" } } },
        system: { type: "standard", attacking: true, requiresTarget: true, tags: ["signature"], signature: { level: "super" } }
      }]);
      const { openForPlayer } = await import("../chat.mjs");
      return openForPlayer(actor, item, `${named}: build its Signature Technique - up to ${cap} TP, no Technique Points spent. Gone at the start of your next turn.`);
    }
    case "recoveryAsIf": return (await import("../chat.mjs")).recoveryAsIf(actor, Math.max(1, Number(args[0]) || 1), call?.use ?? null, context,
      { noExploit: String(args[1] ?? "") === "noExploit" });
    case "watcherRegain": return (await import("../chat.mjs")).watcherRegain(actor, Number(args[0]) || 0);
    case "timeSeal": return (await import("../chat.mjs")).timeSeal(actor);
    case "hakai": return (await import("../chat.mjs")).hakai(actor);
    case "timeReversion": return (await import("../chat.mjs")).timeReversion(actor);
    case "freeUnique": return (await import("../chat.mjs")).freeUnique(actor, String(args[0] ?? ""));
    case "regainAnyway": return (await import("../chat.mjs")).regainAnyway(actor, Number(args[0]) || 0, Number(args[1]) || 0);
    case "paymentOnLeave": return actor.setFlag("dbu-ttrpg", "paymentOnLeave", [...new Set([...(actor.getFlag?.("dbu-ttrpg", "paymentOnLeave") ?? []),
      String(args[0] ?? "")])]);
    case "leaveTransformation": {
      const T = await import("../transformations.mjs");
      const held = T.transformationsInUse(actor).filter(each => each.system?.transformationId === String(args[0] ?? ""));
      if (!held.length) return UNSPENT;
      return T.leaveTransformations(actor, held.map(each => each.id), { toNormal: true });
    }
    case "enterStateWhileLine": {
      const state = String(args[0] ?? "").toLowerCase();
      const line = String(args[1] ?? "").replace(/^line:/i, "").toLowerCase();
      if (!state || !line) return UNSPENT;
      if (!await enterState(actor, state, 1, "", call?.use?.name ?? "")) return UNSPENT;
      const held = Array.from(actor.getFlag?.("dbu-ttrpg", "statesWhileLine") ?? []);
      return actor.setFlag("dbu-ttrpg", "statesWhileLine", [...held, { state, line }]);
    }
    case "lossOnLeave": {
      const entry = { id: String(args[0] ?? ""), part: Math.max(1, Number(args[1]) || 1) };
      const owed = (actor.getFlag?.("dbu-ttrpg", "lossOnLeave") ?? []).filter(each => each.id !== entry.id);
      return actor.setFlag("dbu-ttrpg", "lossOnLeave", [...owed, entry]);
    }
    case "lifeToThresholdTop": {
      // "set your Life Points to the highest value for that Health Threshold": the Life at which it still is that one - its line, the one
      // above's `above` (1/2 for Bruised), as thresholdKey reads it.
      const life = actor.system?.life;
      if (!life) return UNSPENT;
      const { default: DBUCharacterData } = await import("../data/actor-character.mjs");
      const keys = Object.keys(DBUCharacterData.THRESHOLDS);
      const max = Number(life.thresholdMax ?? life.max) || 0;
      const own = DBUCharacterData.thresholdKey(Number(life.value) || 0, max, Boolean(actor.system?.typicalMinion));
      const key = keys.includes(String(context?.threshold ?? "")) ? String(context.threshold) : own;
      const at = keys.indexOf(key);
      if (at < 1) return UNSPENT;
      let set = Math.floor(max * DBUCharacterData.THRESHOLDS[keys[at - 1]].above);
      while ((set > 0) && (DBUCharacterData.thresholdKey(set, max, Boolean(actor.system?.typicalMinion)) !== key)) set -= 1;
      set = Math.min(set, Number(life.ceiling ?? life.max) || 0);
      if (set <= (Number(life.value) || 0)) return;
      return actor.update({ "system.life.value": set }, { dbuForceUp: true });
    }
    case "conditionOnLeave": {
      const entry = { id: String(args[0] ?? ""), key: String(args[1] ?? ""), stacks: Math.max(1, Number(args[2]) || 1),
        duration: String(args[3] ?? "") };
      const owed = (actor.getFlag?.("dbu-ttrpg", "conditionsOnLeave") ?? []).filter(each => !((each.id === entry.id) && (each.key === entry.key)));
      return actor.setFlag("dbu-ttrpg", "conditionsOnLeave", [...owed, entry]);
    }
    case "instantOneOf": return (await import("../chat.mjs")).instantOneOf(actor, args.map(each => String(each ?? "")).filter(Boolean));
    case "offerOneOf": return (await import("../chat.mjs")).offerOneOf(actor, args.map(each => String(each ?? "")).filter(Boolean),
      call?.use ?? null, context);
    case "offerTransformationInto": return (await import("../chat.mjs")).offerTransformationInto(actor, String(args[0] ?? ""), call?.use ?? null, context);
    case "offerPowerUpInto": return (await import("../chat.mjs")).offerOneOf(actor, ["power-up"], call?.use ?? null, context, 0,
      { thenState: { state: String(args[0] ?? ""), until: String(args[1] ?? "") } });
    case "offerDeterminedOneOf": return (await import("../chat.mjs")).offerOneOf(actor, args.map(each => String(each ?? "")).filter(Boolean),
      call?.use ?? null, context, 0, { determined: true });
    case "offerChargedOneOf": return (await import("../chat.mjs")).offerOneOf(actor, args.slice(1).map(each => String(each ?? "")).filter(Boolean),
      call?.use ?? null, context, Number(args[0]) || 0);
    // Opened by a Special Maneuver's script: its Clashes so marked (`bySpecial`) - what Rebellious Spirit (9)'s Rebellion may be spent on.
    case "areaClash": return (await import("../chat.mjs")).areaClash(actor, String(args[0] ?? ""), String(args[1] ?? "standard"),
      args.slice(2).map(each => String(each ?? "")).filter(Boolean), { bySpecial: Boolean(context?.maneuver?.special), maneuverId: String(context?.maneuver?.id ?? "") });
    case "stopTranscended": return (await import("../chat.mjs")).stopTranscended(actor, String(args[0] ?? ""));
    case "smallDuplicates": return (await import("../chat.mjs")).smallDuplicates(actor, Number(context?.actionsSpent) || 1);
    // The Domain Maneuvers (Divinity Unleashed's God of a Domain (3)).
    case "divineHealing": return (await import("../chat.mjs")).divineHealing(actor, context?.maneuver ?? null);
    case "divineSummoning": return (await import("../chat.mjs")).divineSummoning(actor);
    // Full Power Super Saiyan's Battle Born spent; Class Up's Choice effects.
    case "spendBattleBorn": return (await import("../chat.mjs")).spendBattleBorn(actor, String(args[0] ?? ""), Number(args[1]) || 1);
    case "freeSurge": return (await import("../chat.mjs")).freeSurge(actor);
    case "spiritualHealing": return (await import("../chat.mjs")).spiritualHealing(actor);
    case "mightToOpponentsNear": return (await import("../chat.mjs")).mightToOpponentsNear(actor, Number(args[0]) || 4);
    case "rerollInitiative": return (await import("../chat.mjs")).rerollInitiative(actor);
    case "ragingAndOrFeral": return (await import("../chat.mjs")).ragingAndOrFeral(actor);
    case "offerTail": return (await import("../chat.mjs")).offerTail(actor, String(args[0] ?? "powered"));
    case "extraBonusMomentum": return (await import("../chat.mjs")).extraBonusMomentum(actor);
    case "oweBattleBorn": return (await import("../chat.mjs")).oweBattleBorn(actor, Number(args[0]) || 1);
    case "regainExtraDice": return (await import("../chat.mjs")).regainExtraDice(actor, Number(args[0]) || 1, call?.use?.name);
    case "classUpChoice": return (await import("../chat.mjs")).classUpChoice(actor);
    case "berserkerStrike": return (await import("../chat.mjs")).berserkerStrike(actor);
    case "injuryTransfer": return (await import("../chat.mjs")).injuryTransfer(actor);
    case "cleanseNear": return (await import("../chat.mjs")).cleanseNear(actor);
    case "borrowMagicalUnique": return (await import("../chat.mjs")).borrowMagicalUnique(actor);
    // A State's level set, where it is in it at a higher one - True God of Peace (7)'s "set your level of the Mindful State to Calm".
    case "setStateLevel": {
      const key = String(args[0] ?? "");
      const level = Math.max(1, Number(args[1]) || 1);
      if (!((Number(actor.system?.states?.[key]) || 0) > level)) return;
      // The sum with it (conditions.mjs setState) - written alone, the next raise or fall brought the old one back - and the clocks of the levels
      // left: those kept, one a level, what lasts longest first, so that none of the rest takes this one down later.
      const { setState } = await import("../conditions.mjs");
      const order = entry => (entry.transformation ? 0 : (entry.edge === "encounter") ? 1 : 2);
      const mine = (actor.system.timed ?? []).filter(entry => (entry.kind === "state") && (entry.key === key) && !entry.on).sort((a, b) => order(a) - order(b));
      // Entered by something without a clock - by hand, by a Trait: that one is what is kept.
      const clocked = mine.reduce((sum, entry) => sum + Math.max(1, Number(entry.levels) || 1), 0);
      const { stateSumOf } = await import("../conditions.mjs");
      let room = Math.max(0, level - Math.max(0, stateSumOf(actor, key) - clocked));
      const kept = new Map();
      for (const entry of mine) {
        const levels = Math.min(room, Math.max(1, Number(entry.levels) || 1));
        room -= levels;
        if (levels > 0) kept.set(entry, { ...entry, levels });
      }
      const timed = (actor.system.timed ?? []).filter(entry => !mine.includes(entry) || kept.has(entry)).map(entry => kept.get(entry) ?? entry);
      await setState(actor, key, level);
      return actor.update({ "system.timed": timed });
    }
    case "domainOutOfSequence": return (await import("../chat.mjs")).domainOutOfSequence(actor, String(args[0] ?? ""));
    case "domainStrike": return (await import("../chat.mjs")).domainStrike(actor, String(args[0] ?? ""));
    case "freezeAttack": return (await import("../chat.mjs")).freezeAttack(actor, context?.maneuver ?? null);
    // Divine Role (4): Ki to the Allies within so many Squares; (5): the Basic Attack, no Combat Recovery this Round after it.
    case "kiToAlliesNear": return (await import("../chat.mjs")).kiToAlliesNear(actor, Number(args[0]) || 0);
    case "basicStrikeNoRecovery": return (await import("../chat.mjs")).basicStrikeNoRecovery(actor);
    // The Basic Attack out of sequence, made through the Maneuver whose `[on used]` this is - Coup de Grace (2)'s (Unending Pressure (3)).
    case "basicStrikeThrough": return (await import("../chat.mjs")).basicStrike(actor, String(context?.maneuver?.id ?? ""));
    // Suppression of Power (6): Life Points for the Overwhelm just spent, so many (bT) a stack, no more than so many (bT) a Combat Round.
    case "overwhelmHeal": return (await import("../chat.mjs")).overwhelmHeal(actor, Number(context?.spent) || 0, Number(args[0]) || 0, Number(args[1]) || 0);
    // Unending Pressure (4): Superior till the start of your next turn - Surging instead, where already Superior.
    case "superiorOrSurging": {
      const already = (Number(actor.system?.states?.superior) || 0) > 0;
      return enterState(actor, already ? "surging" : "superior", 1, "start-of-next-turn");
    }
    // Mutant's Resilience (4): Legend Realized as if entering a lower Stage of the Line you are in, not yet had this Encounter - which, asked.
    case "legendLowerStage": return (await import("../chat.mjs")).legendLowerStage(actor);
    case "pawnSurge": return (await import("../chat.mjs")).pawnSurge(actor);
    case "insectShellDouble": return (await import("../chat.mjs")).insectShellDouble(actor);
    case "ferociousBreak": return (await import("../chat.mjs")).ferociousBreak(actor, context);
    case "bestialPresence": return (await import("../chat.mjs")).bestialPresence(actor);
    case "starsAnswer": return (await import("../chat.mjs")).starsAnswer(actor, context);
    case "starsFall": return (await import("../chat.mjs")).starsFall(actor);
    case "goldenFruitPower": return (await import("../chat.mjs")).goldenFruitPower(actor);
    case "raiseTo": {
      // To at least this many, past any ceiling, never lower - Born for Battle's 3.
      const floor = Math.max(0, Number(args[0]) || 0);
      const held = { ...(actor.system.resources ?? {}) };
      const gained = [];
      for (const name of args.slice(1).map(each => String(each).toLowerCase())) {
        if ((Number(held[name]?.stacks) || 0) < floor) gained.push(name);
        held[name] = { ...(held[name] ?? {}), stacks: Math.max(Number(held[name]?.stacks) || 0, floor),
          max: Math.max(Number(held[name]?.max) || 0, floor) };
      }
      const { replaceObject } = await import("../conditions.mjs");
      await actor.update({ "system.resources": replaceObject(held) });
      return stacksGained(actor, gained);
    }

    case "gainOneOf": {
      // "You must apply it to either Strike, Dodge, or Wound (you decide)" - asked of whoever plays the character.
      const { resourceCeiling, resourceDefinitions } = await import("./traits.mjs");
      const definitions = resourceDefinitions();
      const held = actor.system.resources ?? {};
      // Its ceiling as an effect leaves it - Legendary Saiyan's 4 on the Wound.
      const ceiling = name => resourceCeiling(definitions[name], actor) || Infinity;
      const asking = args.map(name => String(name).toLowerCase()).filter(name => definitions[name]);
      const stacksOf = name => Number(held[name]?.stacks) || 0;
      // "Only ... if it has the lowest number of Progress stacks amongst your Combat Rolls" (`resourceLowestWhen`): among all of them, a tie the player's.
      const fewest = asking.some(name => definitions[name].lowestWhen && (actor.system.effects?.slots?.[definitions[name].lowestWhen] === true))
        ? Math.min(...asking.map(stacksOf)) : null;
      const open = asking.filter(name => (stacksOf(name) < ceiling(name)) && ((fewest === null) || (stacksOf(name) === fewest)));
      const { askPlayerChoice } = await import("../chat.mjs");
      if (!open.length) {
        // Every one full: a Resource that takes what these can no longer hold, while its flag Slot is set (`resourceOverflowOf`,
        // `resourceOverflowWhen`) - "you can only apply a ... stack to a Combat Roll if it has the lowest number of ... stacks amongst
        // your Combat Rolls (if there's a tie, you choose)" - Bottomless Combat Prowess (3)'s.
        const asked = args.map(name => String(name).toLowerCase());
        const slots = actor.system.effects?.slots ?? {};
        const spill = Object.values(definitions).filter(each => each.overflowOf && asked.includes(each.overflowOf) && each.overflowWhen
          && (slots[each.overflowWhen] === true) && ((Number(held[each.name]?.stacks) || 0) < ceiling(each.name)));
        if (!spill.length) return;
        const count = each => Number(held[each.name]?.stacks) || 0;
        const lowest = spill.filter(each => count(each) === Math.min(...spill.map(count)));
        const into = (lowest.length === 1) ? lowest[0].name : await askPlayerChoice(actor, `${actor.name}: ${lowest[0].source || "a stack"}`,
          lowest.map(each => ({ value: each.name, label: each.label })));
        if (!into) return;
        const { replaceObject } = await import("../conditions.mjs");
        await actor.update({ "system.resources": replaceObject({ ...held, [into]: { stacks: (Number(held[into]?.stacks) || 0) + 1,
          max: Math.max(Number(held[into]?.max) || 0, resourceCeiling(definitions[into], actor)) } }) });
        await stacksGained(actor, [into]);
        return { placed: into };
      }
      // Furious Beast (4): "If you would gain a stack of Battle Born, you must apply it to your Wound Rolls" - not with Monkey Mayhem (2).
      const woundOnly = (actor.system.effects?.slots?.["battleBorn.woundOnly"] === true) && (actor.system.effects?.slots?.["battleBorn.free"] !== true)
        && open.includes("battlebornwound");
      const chosen = woundOnly ? "battlebornwound" : (open.length === 1) ? open[0] : await askPlayerChoice(actor,
        `${actor.name}: ${definitions[open[0]].source || "a stack"}`,
        open.map(name => ({ value: name, label: definitions[name].label })));
      // Not answered - closed, or its two minutes run out on the player's client: the stack left unplaced, said in the chat with a
      // button that asks again (the user's: Born for Battle (2)'s, applied by the GM, lost without a word).
      if (!chosen) return { unplaced: { names: args.map(name => String(name).toLowerCase()), source: definitions[open[0]].source || "" } };
      const next = { ...held, [chosen]: { stacks: (Number(held[chosen]?.stacks) || 0) + 1,
        max: Math.max(Number(held[chosen]?.max) || 0, resourceCeiling(definitions[chosen], actor)) } };
      const { replaceObject } = await import("../conditions.mjs");
      await actor.update({ "system.resources": replaceObject(next) });
      await stacksGained(actor, [chosen]);
      return { placed: chosen };
    }

    case "surge": {
      // The kind is forced when the effect names one: "use a Ki Surge" is not an offer
      // of either Surge.
      const { takeSurge } = await import("../chat.mjs");
      // Put away, or not to be had now (no other Healing Surge this Combat Round): nothing done, its use kept - where it was all there was.
      return (await takeSurge(actor, { source: "an effect", kind: args[0] ?? null, lifeMultiplier: Number(args[1]) || 1,
        extraDie: Number(args[2]) || 0, lifePerThresholdBT: Number(args[3]) || 0, surgencyShare: Number(args[4]) || 1,
        surgencyAdd: Number(args[5]) || 0 })) || (call?.alone === false) ? undefined : UNSPENT;
    }

    case "takeOneCondition": {
      const { takeOneCondition } = await import("../conditions.mjs");
      return takeOneCondition(actor, args.map(String));
    }

    case "temporaryAwakening": {
      const { gainTemporaryAwakening, temporaryInstead } = await import("../transformations.mjs");
      const id = String(args[0] ?? "");
      const state = temporaryInstead(actor, id);
      if (state) {
        const enter = () => enterState(actor, state, 1, "next-turn");
        if (state === "surging") await (await import("../chat.mjs")).enterSurgingSpared(actor, enter);
        else await enter();
      }
      else await gainTemporaryAwakening(actor, id, Number(args[1]) || 1);
      // Triggered, whichever it gave (This Pain Will Make Me Stronger...! (1)).
      await fireMoment(actor, `temporary-awakening/${id}`, {});
      return;
    }

    case "gainGear": {
      const { getTrait } = await import("./traits.mjs");
      const definition = getTrait(String(args[0] ?? ""));
      if (!definition) return;
      const { gearItemFrom } = await import("../gear.mjs");
      return actor.createEmbeddedDocuments("Item", [gearItemFrom(definition, actor)]);
    }

    case "steamCloud": {
      const { steamCloud } = await import("../chat.mjs");
      return steamCloud(actor, String(args[0] ?? ""));
    }

    case "leaveState":
      return leaveState(actor, args[0] ?? context.state);

    case "expires":
      return expiresAt(actor, args[0], args[1], args[2] ?? 1);

    case "enterState":
      // No source name to hand it: a verb is run from a queue and the entry that queued
      // it is not carried here. The State's own name is what the card will say ran out,
      // which is the thing a reader wants anyway.
      return enterState(actor, args[0], args[1], args[2]);

    case "enterStateWhileIn":
      return enterStateWhileIn(actor, args[0], args[1], call?.use, context);

    case "enterStateLevel":
      // "Enter the second level of the X State": up to that level, none raised past it.
      return enterState(actor, args[0], args[1], args[2], "", { upTo: true });

    case "mightClash": {
      // Opened for real now that the system has Might Clashes. It used to print a line
      // saying one could be made and do nothing, so Pinned spent an Action on a
      // notification - the verb was declared, called, and had no clash behind it.
      //
      // Who it is against: whoever the effect names, and otherwise whoever the player
      // has targeted. Who pinned you is not recorded - a Combat Condition is a name and
      // a number of stacks and nothing else - and it is a thing the table knows, so it
      // is asked for by targeting rather than tracked.
      const against = named(args[0]) ?? game.user?.targets?.first()?.actor ?? null;
      if (!against) {
        ui.notifications?.warn(
          `${actor.name} needs an opponent for the Might Clash. Target a token first.`
        );
        return;
      }

      // Caught in a Net by the one they are Clashing with: "substitute your Might with this
      // recorded Scholarship Modifier for any Might Clashes made through ... the Pinned
      // Combat Condition inflicted through it." The note is on them while it lasts.
      const snared = actor.getFlag?.("dbu-ttrpg", "snaredBy");
      const netted = snared && (snared.by === against.uuid)
        && ((Number(actor.system?.conditions?.[snared.condition]) || 0) > 0);

      // Held by their Binding: "For every Turn that an Opponent ends with the Pinned Combat Condition through the
      // effects of your Binding, increase the Dice Score of their Might Clash through the effects of the Pinned
      // Combat Condition by 1(T) - using their Tier of Power" - and winning frees them.
      const bound = holdBy(actor, "boundBy", against.uuid);
      const binding = bound && (bound.condition === "pinned")
        && ((Number(actor.system?.conditions?.pinned) || 0) > 0);
      const turns = binding ? (Number(bound.turns) || 0) : 0;
      // Held by their God Bind: won, freed.
      const godBound = holdBy(actor, "godBoundBy", against.uuid);
      const godBinding = godBound && ((Number(actor.system?.conditions?.pinned) || 0) > 0);

      // The site's update (checklist, 2026-12-18): the Pinned Character "can spend 1 Action ... to force the character who inflicted this
      // Combat Condition to initiate a Might Clash against them" - the one who pinned them its challenger, the Pinned the defender; "If
      // they win" is the defender's win (chat.mjs settleBindEscape, godBindEscape).
      const { postMightClash } = await import("../chat.mjs");
      return postMightClash(against, actor, {
        maneuverName: "Might Clash (Pinned)",
        reason: `${against.name} against ${actor.name}, who breaks free if they win`,
        ...(binding ? { bindEscape: { applied: false, itemId: bound.itemId } } : {}),
        ...(godBinding ? { godBindEscape: { applied: false } } : {}),
        ...(turns ? { rowsFor: { [actor.uuid]: [{ label: `${bound.itemName}, ${turns} turn${(turns === 1) ? "" : "s"} held`,
          value: turns * Math.max(1, actor.system.tierOfPower ?? 1) }] } } : {}),
        ...(netted
          ? { mightFor: { [against.uuid]: snared.might },
              mightLabel: `${snared.itemName} (Scholarship)` }
          : {})
      });
    }

    case "grantOutOfSequence":
      // Offered rather than taken: an Out-of-Sequence Maneuver is still the player's to
      // play, and there is no dialog here to make them play it.
      ui.notifications?.info(`${actor.name} may act out of sequence.`);
      return;

    default:
      console.warn(`DBU TTRPG | Nothing in this system knows the verb "${verb}".`);
  }
}

/**
 * Take a Combat Condition off a character.
 *
 * Imported late rather than at the top, because conditions.mjs imports this module for
 * fireMoment - and a verb runs long after both are loaded, so there is nothing to gain
 * by tying the two together at parse time.
 */
export async function removeCondition(actor, name) {
  if (!name) return;
  const { setCondition } = await import("../conditions.mjs");
  return setCondition(actor, String(name).toLowerCase(), 0);
}

/** Put one on, at a number of stacks. */
export async function gainCondition(actor, name, stacks = 1) {
  if (!name) return;
  const { setCondition } = await import("../conditions.mjs");

  // Gained, so on top of what they already have. `setCondition` takes an absolute number,
  // and this handed it the amount gained - so "gain a stack of the Broken Combat
  // Condition" set a character already Broken twice back down to once.
  //
  // It never showed, because every Condition anything gained until now caps at one stack:
  // Braced and Hyped are marks, and setting a mark to one and adding one to it are the
  // same thing. The Lava Environment is the first to hand out a stack of something that
  // stacks, and Fatigued - which caps at two - has been quietly refusing its second since
  // Surging was written.
  const key = String(name).toLowerCase();
  const held = Number(actor.system?.conditions?.[key]) || 0;
  const done = await setCondition(actor, key, held + stacks);
  // Stress Exhaustion an effect gives (Completion of Ultra Instinct (1)): "Upon gaining this Combat Condition, return to your Normal State."
  if ((key === "stress-exhaustion") && (done !== false) && !held) await (await import("../transformations.mjs")).returnToNormal(actor);
  return done;
}

/** The wordings a duration can be written in, and the edges they come to. */
async function clockFor(duration) {
  const { EDGES } = await import("../durations.mjs");
  return {
    "turn": { edge: EDGES.END, next: false },
    "next-turn": { edge: EDGES.END, next: true },
    "start-of-turn": { edge: EDGES.START, next: false },
    "start-of-next-turn": { edge: EDGES.START, next: true },
    // "Until the end of this Combat Round" - High Speed Ace's.
    "round": { edge: EDGES.ROUND, next: false },
    "encounter": { edge: EDGES.ENCOUNTER, next: false }
  }[String(duration).toLowerCase()] ?? null;
}

/**
 * Put something the character already holds on a clock.
 *
 * The kind is worked out from what they are holding rather than named, because an effect
 * saying "this lasts until the start of your next turn" is not also saying what sort of
 * thing it is - the file already said that when it granted it.
 */
/**
 * A question whose answer nothing after it waits on - asked, not awaited, so a turn's or a Round's card is not held till it is answered;
 * a failure said in the console rather than lost.
 */
function askedApart(asking, name) {
  Promise.resolve(asking).catch(error => console.error(`DBU TTRPG | ${name}: the question failed`, error));
}

export async function expiresAt(actor, name, duration, stacks = 1) {
  if (!actor || !name) return false;

  const clock = await clockFor(duration);
  if (!clock) {
    console.warn(`DBU TTRPG | "${duration}" is not a duration this system knows.`);
    return false;
  }

  const key = String(name).toLowerCase();
  const { KINDS, lasting } = await import("../durations.mjs");

  // States first, then Conditions, then Resources - the order they are checked in makes
  // no practical difference, since a name is one of the three and not two of them.
  const kind = actor.system.states?.[key] ? KINDS.STATE
    : actor.system.conditions?.[key] ? KINDS.CONDITION
    : actor.system.resources?.[name] ? KINDS.RESOURCE
    : null;

  if (!kind) {
    console.warn(`DBU TTRPG | ${actor.name} is not holding "${name}", so nothing was put on a clock.`);
    return false;
  }

  // One clock per stack. A Condition's or a Resource's clock takes one stack off, so two
  // stacks gained together need two - and a single clock would leave the second one on
  // for ever.
  const each = { kind, key: (kind === KINDS.RESOURCE) ? name : key, ...clock, source: name };
  const many = Math.max(1, Math.round(Number(stacks) || 1));

  let set = false;
  for (let n = 0; n < many; n += 1) set = await lasting(actor, each) || set;
  return set;
}

/**
 * Enter a State, optionally on a clock.
 *
 * The counterpart of leaveState, which had no counterpart: nothing could put a State on
 * a character, so every State in the system arrived by somebody ticking a box. The
 * duration is named in the rulebook's own words and turned into edges where that rule
 * lives, rather than being counted here.
 */
export async function enterState(actor, name, level, duration, source = "", { fromGear = "", upTo = false, transformation = "" } = {}) {
  if (!name) return false;
  // A declaration rehearsed (use-maneuver.mjs rehearsalActor): no State entered.
  if (actor?.dbuRehearsal) return false;

  const { raiseState } = await import("../conditions.mjs");
  const key = String(name).toLowerCase();
  // Asked first where a Trait of theirs may take its place - the Transformation Maneuver into its Transformation instead (Power of the
  // Bottle (1)'s Drunk from a Sake Bottle, Mad Dog Attack (1)'s Feral; chat.mjs stateTakenInstead). Taken, no State.
  if (Array.from(actor?.items ?? []).some(item => getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.insteadOfState)
    && await (await import("../chat.mjs")).stateTakenInstead(actor, key, fromGear)) return false;

  // Out of it, its first level unless the effect says; in it already, a level higher for as long as this would have entered you
  // - and down again as that ends (the user's ruling; conditions.mjs raiseState).
  const wanted = Number.isFinite(Number(level)) && (Number(level) > 0) ? Number(level) : 1;
  const added = await raiseState(actor, key, wanted, { upTo });
  if (!added) return false;

  if (!duration) return true;

  const { lasting, EDGES, KINDS } = await import("../durations.mjs");
  const clocks = {
    "turn": { edge: EDGES.END, next: false },
    "next-turn": { edge: EDGES.END, next: true },
    "start-of-turn": { edge: EDGES.START, next: false },
    "start-of-next-turn": { edge: EDGES.START, next: true },
    // "Until the end of this Combat Round" - High Speed Ace's.
    "round": { edge: EDGES.ROUND, next: false },
    "encounter": { edge: EDGES.ENCOUNTER, next: false }
  };

  const clock = clocks[String(duration).toLowerCase()];
  if (!clock) {
    console.warn(`DBU TTRPG | "${duration}" is not a duration this system knows.`);
    return true;
  }

  return lasting(actor, { kind: KINDS.STATE, key, ...clock, levels: added, source: source || key, transformation });
}

/**
 * Enter a State "until you leave this Transformation" (`enterStateWhileIn`): on a clock of the Encounter's that names the Transformation it is had
 * through, taken off as that one is left (transformations.mjs releaseStates). An Aspect's (God Ki, Innate State): through each one entered that
 * has it, once each - not again where it is already had through it (a Grade raised, an Evolved Stage on its Form).
 */
export async function enterStateWhileIn(actor, name, level, use, context) {
  const key = String(name ?? "").toLowerCase();
  if (!key) return UNSPENT;
  const T = await import("../transformations.mjs");
  const source = String(use?.sourceId ?? "");
  const aspect = source.startsWith("aspect:");
  const owners = aspect ? T.aspectOwners(actor, source.slice("aspect:".length), key, context?.enteredIds ?? null)
    : [T.traitThrough(actor, Array.from(actor.items ?? []).find(each => each.id === source)?.system?.transformation ?? "")].filter(Boolean);
  let entered = false;
  for (const transformation of owners.length ? owners : aspect ? [] : [""]) {
    if (aspect && (actor.system.timed ?? []).some(entry => (entry.kind === "state") && (entry.key === key)
      && (entry.transformation === transformation) && (entry.source === key))) continue;
    entered = await enterState(actor, key, level, "encounter", aspect ? key : (use?.name ?? ""), { transformation }) || entered;
  }
  return entered || UNSPENT;
}

/** Leave a State - named, or all of them, which is what Defeat does. */
export async function leaveState(actor, name) {
  const { clearStates, setState } = await import("../conditions.mjs");
  if (!name) return clearStates(actor);
  return setState(actor, String(name).toLowerCase(), 0);
}

/**
 * Record that these effects were used, and disarm them.
 *
 * The two lists have the lifetimes their names say: `round` is emptied when a Combat
 * Round turns over and `encounter` when one ends, so a limit needs nothing here beyond
 * writing the id into the right one.
 */
async function recordUses(actor, spent, definition, context, disarmed = spent) {
  const ids = spent.map(use => `${use.sourceId}#${use.block}`);
  // Everything that answered is disarmed, whether its use was counted or not.
  const off = disarmed.map(use => `${use.sourceId}#${use.block}`);
  const armed = (actor.system.armedTalents ?? []).filter(id => !off.includes(id));

  const round = [...(actor.system.talentUses?.round ?? []), ...ids];
  const encounter = [...(actor.system.talentUses?.encounter ?? []), ...ids];
  // A Burst Limit used: the one of the Encounter, every other's spent with it (registry.mjs burstLimitBlock) - not under New Level of Power.
  const { burstLimitBlock, BURST_USE } = await import("./registry.mjs");
  for (const use of spent) if (burstLimitBlock(actor, use.sourceId, use) === "shared") encounter.push(BURST_USE);

  // A Moment with a limit of its own records that it fired, separately from the effects
  // that answered it.
  if (definition.limit) {
    const key = momentKey(definition, context);
    if (definition.limit.per === "round") round.push(key);
    else encounter.push(key);
  }

  const recorded = await actor.update({
    "system.talentUses.round": round,
    "system.talentUses.encounter": encounter,
    "system.armedTalents": armed
  });
  // Burst Recovery: a Burst Limit Trait triggered while in a Transcended Enhancement, or as one is entered.
  if (!actor.dbuRehearsal && spent.some(use => burstLimitBlock(actor, use.sourceId, use))) await (await import("../transformations.mjs")).burstRecovery(actor);
  return recorded;
}

/** Verbs that only put a choice on a card already there - Scarlet Multiplier's buttons. */
const OFFER_VERBS = new Set(["offerOneOf", "offerTransformationInto"]);

/** An effect whose every line only puts a choice on a card. */
function onlyOffers(entry) {
  const statements = entry?.program?.blocks?.[0]?.statements ?? [];
  return statements.length > 0 && statements.every(s => (s.type === "call") && OFFER_VERBS.has(s.verb));
}

/** What a verb answers when the player chose nothing, so its use is not counted (runPass). */
export const UNSPENT = "unspent";

/**
 * A stack left unplaced, as a line of its own message: whose, and a button that asks again where it goes and places it - for
 * whoever owns the character (chat.mjs renderPlaceStack). Its index tells it from another on the same message.
 */
export function unplacedLine(actor, { names = [], source = "" }, at = 0) {
  const escape = Handlebars.escapeExpression;
  const what = source ? `${escape(source)}: a stack` : "A stack";
  return `<li class="dbu-unplaced">${what} not placed <button type="button" class="dbu-place-stack" data-place-index="${at}" `
    + `data-place-actor="${escape(actor.uuid)}" data-place-names="${escape(names.join(","))}">Place it</button></li>`;
}

/** A verb run by name from outside a script - Alternative Warrior Race (4)'s `gainOneOf`, on an attack's card. */
export function runVerbNamed(actor, verb, args = [], context = {}) {
  return runVerb(actor, { verb, args }, context);
}

/** Whether the block that was used calls one of these verbs. */
function callsAny(entries, use, verbs) {
  const block = entries.find(entry => entry.sourceId === use.sourceId)?.program?.blocks
    ?.find(each => each.index === use.block);
  const said = JSON.stringify(block?.statements ?? []);
  return [...verbs].some(verb => said.includes(`"verb":"${verb}"`));
}

/** The id a Moment's own limit is counted under. */
function momentKey(definition, context) {
  const each = definition.limit.each ? `:${context[definition.limit.each] ?? ""}` : "";
  return `moment:${definition.key}${each}`;
}

/** Whether a character may still answer the Defeated Moment this Encounter - its one, or more (`defeated.uses`). */
export function defeatedLeft(actor) {
  const used = (actor?.system?.talentUses?.encounter ?? []).filter(entry => entry === "moment:defeated").length;
  return used < (1 + Math.max(0, applySlot(actor?.system?.effects?.slots, "defeated.uses", 0)));
}

function momentAvailable(actor, definition, context) {
  const list = (definition.limit.per === "round")
    ? actor.system.talentUses?.round : actor.system.talentUses?.encounter;
  const key = momentKey(definition, context);
  const used = (list ?? []).filter(entry => entry === key).length;
  // Raised by an effect - Unending (1)'s "an effect with the [Triggered/Defeated] Keyword an additional time per Combat Encounter":
  // `defeated.uses += 1`.
  return used < ((definition.limit.amount ?? 1) + Math.max(0, applySlot(actor.system?.effects?.slots, `${definition.key}.uses`, 0)));
}

/**
 * Say that an Automatic effect fired.
 *
 * Nobody pressed anything, so without this the table sees a number change and has to
 * guess which Trait did it. Triggered effects are left out: the player armed those, and
 * the roll they belong to already names them in its breakdown.
 */
/**
 * What an effect gave back, said (the user's: Primitive Durability's Life and Legendary Saiyan's Ki on a stack of Battle Born
 * were regained and nowhere told) - "Primitive Durability: 6 Life Points regained", by what wrote it, as much as it came to
 * once capped. The number to whoever may watch the character (chat.mjs hidePrivateBreakdowns, `data-private-of`); the rest
 * read that it was regained.
 */
export function regainedLines(actor, slots, before) {
  const esc = text => globalThis.Handlebars?.escapeExpression?.(text ?? "") ?? String(text ?? "");
  const lines = [];
  for (const [key, pool, label] of [["life.value", "life", "Life Points"], ["ki.value", "ki", "Ki Points"]]) {
    if (!(key in (slots ?? {}))) continue;
    const gained = (Number(actor.system?.[pool]?.value) || 0) - (Number(before?.[pool]) || 0);
    if (gained <= 0) continue;
    const names = [...new Set((slots[key]?.parts ?? []).filter(part => (part.op === "add") && (Number(part.value) > 0))
      .map(part => part.source).filter(Boolean))];
    lines.push(`<li>${esc(names.join(", ") || "An effect")}: <span data-private-of="${esc(actor.uuid)}">${gained} </span>${label} regained</li>`);
  }
  return lines;
}

/**
 * What the Moments named say, held rather than posted - for the card of that Moment to carry (the user's, 2026-12-11: Untiring, Lord of
 * Balance, Majin Mania healing at the start of the turn or the Round, each a card of its own): the turn's card (combat.mjs), the Round's,
 * and what is ticked on them (chat.mjs answerMoment). Null the rest of the time.
 */
let heldSaying = null;

/** Run `run` with what `moments` say held; what they said - lines for a card's list. */
export async function withAnnouncementsHeld(moments, run) {
  const outer = heldSaying;
  const mine = { moments: new Set(moments), lines: [] };
  heldSaying = mine;
  try {
    await run();
  } finally {
    heldSaying = outer;
  }
  return mine.lines;
}

/**
 * The buttons (chat.mjs offerOneOf) of a Moment whose own card is not made yet - the turn's, after its Moment (combat.mjs): kept, for that
 * card, and not put on an older one. Null the rest of the time.
 */
let heldOffers = null;

/** Run `run` with the buttons it offers kept; those, for the card. */
export async function withOffersHeld(run) {
  const outer = heldOffers;
  const mine = heldOffers = [];
  try {
    await run();
  } finally {
    heldOffers = outer;
  }
  return mine;
}

/** Kept for the card to come (withOffersHeld), where there is one to come. */
export function holdOffers(offers) {
  if (!heldOffers) return false;
  heldOffers.push(...offers);
  return true;
}

/** What fired by itself, said - and what it gave back (regainedLines), in the same message: one, not two. */
async function announce(actor, entries, spent, moment, regained = []) {
  const byId = new Map(entries.map(entry => [entry.blockId, entry]));

  const fired = spent
    .map(use => byId.get(`${use.sourceId}#${use.block}`))
    .filter(entry => entry?.program?.blocks?.[0]?.mode === "automatic")
    // What only puts buttons on the card that is there says nothing of its own (no extra chat cards).
    .filter(entry => !onlyOffers(entry));
  // Held for the Moment's own card: its lines, by whose they are - what it gave back, and what fired by itself giving nothing back.
  if (heldSaying?.moments.has(moment)) {
    const who = `<b>${Handlebars.escapeExpression(actor.name)}</b> &middot; `;
    const gave = regained.map(line => line.replace(/^<li>/, `<li>${who}`));
    const silent = fired.filter(entry => !regained.some(line => line.includes(Handlebars.escapeExpression(entry.sourceName))))
      .map(entry => `<li>${who}${Handlebars.escapeExpression(entry.sourceName)} (Automatic)</li>`);
    heldSaying.lines.push(...gave, ...silent);
    return;
  }
  if (!fired.length) {
    if (!regained.length) return;
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="dbu-check"><ul class="dbu-auto-list">${regained.join("")}</ul></div>`
    });
  }

  const lines = fired
    .map(entry => `<li>${Handlebars.escapeExpression(entry.sourceName)}</li>`)
    .join("");
  const label = getMoment(moment)?.label ?? moment;

  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-check">`
      + `<div class="dbu-check-parts">Automatic &middot; ${Handlebars.escapeExpression(label)}</div>`
      + `<ul class="dbu-auto-list">${lines}</ul>`
      + (regained.length ? `<ul class="dbu-auto-list">${regained.join("")}</ul>` : "") + `</div>`
  });
}
