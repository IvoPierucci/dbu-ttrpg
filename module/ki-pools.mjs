/**
 * What pays Ki (the user's, 2026-11-28): Ki Points and what may stand in for them - Divine Ki, an Adversary's Narrative Stamina, an Evil
 * Technique's Evil Points, an Energy-Suction Device's Stored Ki, Life Points for a Ki Wager that may be paid in them. Beside every place a
 * price in Ki is paid, a chip with the initials of what pays it: "Ki" to begin with. Clicked, it goes on to the next that could pay it -
 * Ki, DKP, Ki again (the user's, 2026-12-04: cycled, no window); those that cannot are skipped, named on its hover with why. With
 * nothing else to pay with, it is "Ki" and the click does nothing. A price paid where no chip was drawn asks a window of them
 * (askKiPool) - not where Ki is all there is.
 *
 * One payment, one pool: the whole price from what was chosen (God Ki's "you cannot also contribute to that instance of paying Ki using
 * normal Ki Points"), but the Narrative Stamina, which pays as far as it goes and the rest in Ki (adversary.mjs payKiWithStamina).
 * Colours in the stylesheet (.dbu-ki-chip[data-pool]).
 */

import { asksStamina, staminaForKi, staminaLeft } from "./adversary.mjs";

export const KI_POOLS = Object.freeze({
  ki: { label: "Ki", name: "Ki Points" },
  dkp: { label: "DKP", name: "Divine Ki Points" },
  ns: { label: "NS", name: "Narrative Stamina" },
  ep: { label: "EP", name: "Evil Points" },
  sk: { label: "SK", name: "Stored Ki" },
  lp: { label: "LP", name: "Life Points" }
});

const SCOPE = "dbu-ttrpg";

/** What is said of a payment once made - Divine Ki spent (chat.mjs divineSpent: the divine-spent Moment). */
export const KI_SAID = { divineSpent: async (actor, n) => (await import("./chat.mjs")).divineSpent(actor, n) };

/**
 * What could pay a price, each `{ id, label, name, left, ok, why }` - Ki first, always. `use`: "cost" (a Maneuver's Ki Point Cost),
 * "wager" (a Ki Wager) or "effect" (any other price in Ki). `capacity`: what of it the Capacity counts (Divine Ki at half the Rate).
 * `maneuver`/`foundation`: an Evil Technique's Evil Points, an Energy or Magic attack's Stored Ki; `lifeWager`: Life may pay this wager.
 */
export function kiPayers(actor, { amount = 0, capacity = amount, use = "effect", maneuver = null, foundation = "", lifeWager = false,
  evilResource = "", store = null, stamina = null, divineLess = 0 } = {}) {
  const system = actor?.system ?? {};
  const need = Math.max(0, Number(amount) || 0);
  const counted = Math.max(0, Number(capacity) || 0);
  const capLeft = Number(system.capacity?.remaining);
  const capOk = n => system.capacity?.ignored || !Number.isFinite(capLeft) || (n <= capLeft);
  const capWhy = n => `${n} Capacity, ${Math.max(0, capLeft)} left this Round`;
  const out = [];
  const ki = Number(system.ki?.value) || 0;
  const kiOk = (ki >= need) && capOk(counted);
  out.push({ id: "ki", ...KI_POOLS.ki, left: ki, ok: kiOk,
    why: (ki < need) ? `${need} Ki Points, ${ki} held` : (kiOk ? "" : capWhy(counted)) });
  // Divine Ki: where it may be used as Ki - in God Ki, or what lets it be used out of it (actor-character.mjs divineKi.active).
  const divine = system.divineKi;
  if (divine?.active && (use !== "lifeOnly")) {
    const held = Number(divine.value) || 0;
    // Less where Divine Ki pays it (`divineLess` - maneuvers.mjs divineCostLess).
    const due = Math.max(0, need - (Number(divineLess) || 0));
    const half = Math.ceil(Math.min(counted, due) / 2);
    const ok = (held >= due) && capOk(half);
    out.push({ id: "dkp", ...KI_POOLS.dkp, left: held, ok, why: (held < due) ? `${due} Divine Ki Points, ${held} held` : (ok ? "" : capWhy(half)) });
  }
  // Had but not usable as Ki now - a way into God Ki, not in it: shown greyed with why, so the chip says it rather than doing nothing.
  else if (divine?.access && (use !== "lifeOnly")) {
    out.push({ id: "dkp", ...KI_POOLS.dkp, left: Number(divine.value) || 0, ok: false, why: "only in the God Ki State" });
  }
  // Narrative Stamina: as far as it goes, the rest in Ki - an Elite's or a Villain's (adversary.mjs staminaForKi). A Ki Wager too, its
  // own instance of paying (the user's, 2026-11-29): "can be used in the place of Ki Points".
  const ns = Number(stamina ?? staminaForKi(actor)) || 0;
  if (ns > 0) {
    const rest = Math.max(0, need - ns);
    const ok = (ki >= rest) && capOk(Math.max(0, counted - Math.min(ns, need)));
    out.push({ id: "ns", ...KI_POOLS.ns, left: ns, ok, why: ok ? "" : `${rest} Ki Points beside the Stamina, ${ki} held` });
  }
  // An Evil Technique's Ki Point Cost in half as many Evil Points.
  if ((use === "cost") && evilResource) {
    const held = Number(system.resources?.[evilResource]?.stacks) || 0;
    const half = Math.floor(need / 2);
    out.push({ id: "ep", ...KI_POOLS.ep, left: held, ok: held >= half, why: (held >= half) ? "" : `${half} Evil Points, ${held} held` });
  }
  // An Energy-Suction Device's Stored Ki for an Energy or Magic attack - all of the price.
  if ((use === "cost") && store) {
    const held = Number(store.system?.charges) || 0;
    const fits = (store.system?.paysAttacks ?? []).includes(foundation);
    out.push({ id: "sk", ...KI_POOLS.sk, left: held, ok: fits && (held >= need) && (need > 0),
      why: !fits ? "an Energy or Magic attack only" : ((held >= need) ? "" : `${need} Stored Ki, ${held} held`) });
  }
  // Life Points, for a wager its Profile lets be paid in them.
  if ((use === "wager") && lifeWager) {
    const life = Number(system.life?.value) || 0;
    out.push({ id: "lp", ...KI_POOLS.lp, left: life, ok: capOk(counted), why: capOk(counted) ? "" : capWhy(counted) });
  }
  return out;
}

/** The chip: its initials, the pool it is set to in a hidden field of that name. */
export function kiChipHtml(name, pool = "ki", { tooltip = "" } = {}) {
  const escape = globalThis.Handlebars?.escapeExpression ?? (text => String(text ?? ""));
  const own = KI_POOLS[pool] ? pool : "ki";
  return `<button type="button" class="dbu-ki-chip" data-ki-chip="${escape(name)}" data-pool="${own}"
    data-tooltip="${escape(tooltip || `Paid with ${KI_POOLS[own].name} - click for the next`)}">${KI_POOLS[own].label}</button>`
    + `<input type="hidden" name="${escape(name)}" value="${own}"/>`;
}

/** A chip set to a pool - its initials, its colour, its hidden field - and told to the window (a change event). */
export function setKiChip(chip, pool, payers = null) {
  if (!chip || !KI_POOLS[pool]) return;
  chip.dataset.pool = pool;
  chip.textContent = KI_POOLS[pool].label;
  chip.dataset.tooltip = payers ? kiChipTip(pool, payers) : `Paid with ${KI_POOLS[pool].name} - click for the next`;
  const field = chip.parentElement?.querySelector(`input[type="hidden"][name="${CSS.escape(chip.dataset.kiChip)}"]`);
  if (field) field.value = pool;
  chip.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * The chips of a window, each with what it pays: `specs[name]()` -> kiPayers' options, read as it is clicked (the Profile picked, the
 * wager typed). Nothing else to pay with: the click does nothing.
 */
export function wireKiChips(root, actor, specs = {}) {
  for (const chip of root?.querySelectorAll?.("[data-ki-chip]") ?? []) {
    // Once each: the attack window wires a Signature's fields (Energy Control's Homing chip) before its own.
    if (chip.dataset.kiWired) continue;
    chip.dataset.kiWired = "1";
    const payersNow = () => {
      const spec = specs[chip.dataset.kiChip];
      return kiPayers(actor, spec ? spec() : {});
    };
    // Its hover as the pointer reaches it: what it cycles through, and what is skipped and why.
    chip.addEventListener("pointerenter", () => { chip.dataset.tooltip = kiChipTip(chip.dataset.pool, payersNow()); });
    chip.addEventListener("click", event => {
      event.preventDefault();
      const payers = payersNow();
      const next = nextKiPool(payers, chip.dataset.pool);
      if (next && (next !== chip.dataset.pool)) setKiChip(chip, next, payers);
    });
  }
}

/** The pool after this one that could pay it, round to the first - the same where none other can. */
export function nextKiPool(payers, current = "ki") {
  const open = payers.filter(each => each.ok).map(each => each.id);
  if (!open.length) return current;
  const order = payers.map(each => each.id);
  const at = order.indexOf(current);
  for (let step = 1; step <= order.length; step++) {
    const id = order[(Math.max(at, 0) + step) % order.length];
    if (open.includes(id)) return id;
  }
  return current;
}

/** A chip's hover: what pays it now, what a click goes through, and what cannot pay it with why. */
export function kiChipTip(pool, payers) {
  const own = KI_POOLS[pool]?.name ?? "Ki Points";
  const open = payers.filter(each => each.ok);
  const shut = payers.filter(each => !each.ok);
  return [`Paid with ${own}`, (open.length > 1) ? `click for the next: ${open.map(each => each.label).join(" / ")}` : "",
    ...shut.map(each => `${each.label}: ${each.why}`)].filter(Boolean).join(" - ");
}

/**
 * A price paid where no chip was drawn (a Triggered effect's Ki, a card's button): the same chip in a small window of its own - clicked,
 * it cycles as any chip does (the user's, 2026-12-04) - and Pay. The pool chosen, or null.
 */
export async function pickKiPool(actor, payers, current = "ki", title = "") {
  const escape = globalThis.Handlebars?.escapeExpression ?? (text => String(text ?? ""));
  const start = payers.find(each => (each.id === current) && each.ok)?.id ?? payers.find(each => each.ok)?.id ?? "";
  if (!start) return null;
  const held = id => payers.find(each => each.id === id)?.left ?? 0;
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"], window: { title: `${actor?.name ?? ""}: ${title || "Pay with"}` },
    content: `<div class="dbu-ki-pick"><p class="dbu-respond-hint">Paid with ${kiChipHtml("kiPool", start,
      { tooltip: kiChipTip(start, payers) })} <span data-ki-held>${held(start)} held</span></p></div>`,
    render: (event, dialog) => {
      const chip = dialog.element.querySelector("[data-ki-chip]");
      if (!chip) return;
      chip.addEventListener("pointerenter", () => { chip.dataset.tooltip = kiChipTip(chip.dataset.pool, payers); });
      chip.addEventListener("click", clicked => {
        clicked.preventDefault();
        const next = nextKiPool(payers, chip.dataset.pool);
        if (next === chip.dataset.pool) return;
        setKiChip(chip, next, payers);
        const shown = dialog.element.querySelector("[data-ki-held]");
        if (shown) shown.textContent = `${held(next)} held`;
      });
    },
    buttons: [{ action: "pay", label: "Pay", default: true,
      callback: (event, button, dialog) => dialog.element.querySelector('input[name="kiPool"]')?.value ?? "" },
      { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  return payers.some(each => (each.id === picked) && each.ok) ? picked : null;
}

/**
 * A price paid where no window was drawn (the user's: the chip's window there too): asked only where something besides Ki could pay
 * it. "ki" where nothing else can; an Adversary set to Auto with nothing else but its Stamina, "ns" without asking (its setting). Null:
 * put away.
 */
export async function askKiPool(actor, options = {}, title = "") {
  const payers = kiPayers(actor, options);
  const others = payers.filter(each => (each.id !== "ki") && each.ok);
  if (!others.length) return "ki";
  const auto = !asksStamina(actor) && others.some(each => each.id === "ns");
  if (auto && (others.length === 1)) return "ns";
  return pickKiPool(actor, payers, auto ? "ns" : "ki", title);
}

/**
 * The same, asked on the screen of whoever plays them: what comes due on the GM's client as a turn begins - an upkeep, a hold kept, a Triggered effect
 * set Automatic. Null: put away.
 */
export async function askPlayersKiPool(actor, options = {}, title = "") {
  const { askPlayerChoice, playerOf } = await import("./chat.mjs");
  const player = playerOf(actor);
  if (!player || (player === globalThis.game?.user)) return askKiPool(actor, options, title);
  const payers = kiPayers(actor, options).filter(each => each.ok);
  const others = payers.filter(each => each.id !== "ki");
  if (!others.length) return "ki";
  if ((others.length === 1) && (others[0].id === "ns") && !asksStamina(actor)) return "ns";
  const picked = await askPlayerChoice(actor, `${actor.name}: ${title || "Pay with"}`, [...payers.map(each => ({ value: each.id, label: `${each.name} (${each.left} held)` })),
    { value: "none", label: "Not paid" }]);
  return payers.some(each => each.id === picked) ? picked : null;
}

/**
 * A price in Ki paid from the pool chosen - asked where it is not given (askKiPool). `capacity`: what the Capacity counts of it.
 * The pool it was paid from, or "" where it was not (put away, or too little). Ki and the Stamina through the Ki write (the Stamina
 * taking its part as that write is made); Divine Ki at half the Capacity, said as spent (chat.mjs divineSpent).
 */
export async function payKi(actor, amount, { capacity = amount, reason = "", pool = null, through = null } = {}) {
  const need = Math.max(0, Math.floor(Number(amount) || 0));
  if (!actor || !need) return "ki";
  const chosen = pool ?? await askKiPool(actor, { amount: need, capacity }, reason);
  if (!chosen) return "";
  const payer = kiPayers(actor, { amount: need, capacity }).find(each => each.id === chosen);
  if (!payer?.ok) {
    globalThis.ui?.notifications?.warn(`${actor.name}: ${reason ? `${reason} - ` : ""}${payer?.why || "cannot pay it"}.`);
    return "";
  }
  const system = actor.system;
  const write = through ?? ((changes, options) => (actor.isOwner ? actor.update(changes, options)
    : import("./chat.mjs").then(chat => chat.requestActorUpdate(actor, changes))));
  if (chosen === "dkp") {
    await write({ "system.divineKi.value": (Number(system.divineKi?.value) || 0) - need,
      "system.capacity.spent": (Number(system.capacity?.spent) || 0) + Math.ceil(Math.max(0, capacity) / 2) });
    await KI_SAID.divineSpent(actor, need);
    return "dkp";
  }
  // The Narrative Stamina, taken here: the write's own part (adversary.mjs payKiWithStamina) is only for a price the Capacity counts, and a Duel's
  // Ki Wager is none - it came whole out of the Ki Points, under nothing held.
  if (chosen === "ns") {
    const taken = Math.min(need, staminaForKi(actor));
    await write({ "system.ki.value": (Number(system.ki?.value) || 0) - (need - taken),
      "system.capacity.spent": (Number(system.capacity?.spent) || 0) + Math.max(0, Math.max(0, capacity) - taken),
      "system.narrativeStamina.value": staminaLeft(actor) - taken }, { dbuNoStamina: true });
    return chosen;
  }
  await write({ "system.ki.value": (Number(system.ki?.value) || 0) - need,
    "system.capacity.spent": (Number(system.capacity?.spent) || 0) + Math.max(0, capacity) }, { dbuNoStamina: true });
  return chosen;
}

/** Whether a pool other than Ki could pay something of this character's at all - so a chip is worth clicking. */
export function hasOtherKi(actor) {
  return Boolean(actor?.system?.divineKi?.active) || Boolean(actor?.system?.adversaryNarrative);
}

export { SCOPE as KI_SCOPE };

/**
 * The pool a chip starts on for this price: Ki where it can pay it, else the first that can. The Narrative Stamina of an Adversary that
 * is not asked about it (its setting), as askKiPool has it.
 */
export function kiPoolFor(actor, options = {}) {
  const open = kiPayers(actor, options).filter(each => each.ok).map(each => each.id);
  if (open.includes("ns") && !asksStamina(actor)) return "ns";
  return open[0] ?? "ki";
}

/** Whether anything could pay this price - Ki or what stands in for it (a check before a button pays, the Ki alone no more). */
export function canPayKi(actor, amount, capacity = amount) {
  return kiPayers(actor, { amount, capacity }).some(each => each.ok);
}

/** The most any one pool holds to pay with - Ki, Divine Ki, or Ki with the Narrative Stamina - for a question's most. */
export function kiHeldMost(actor) {
  const system = actor?.system ?? {};
  const ki = Number(system.ki?.value) || 0;
  return Math.max(ki, system.divineKi?.active ? (Number(system.divineKi.value) || 0) : 0, ki + (Number(staminaForKi(actor)) || 0));
}
