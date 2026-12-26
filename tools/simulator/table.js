/**
 * The table: two or more characters on tokens side by side, a Combat Encounter, and somebody who answers every window, presses the cards' buttons and
 * writes it all down. A fight (fights/) is a list of what to do, through `sim`. README.md says what each of these is for.
 */
const text = element => (element?.innerText ?? element?.textContent ?? "").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
const line = element => text(element).replace(/\n/g, " / ");
const isForm = item => (item.type === "transformation") && item.system.active;

const sim = window.sim = {
  log: [], windows: new Map(), cards: new Map(), pressed: new Map(),
  /** Answers given beforehand: `{ title: /re/, do: async (app, element) => "what was done", keep }` - `keep`, not used up by one window. */
  answers: [],
  /** Every effect a window offers ticked, but those `never` matches (a regular expression). False: none. */
  tick: true, never: null,
  /** Whoever's defence is failed on purpose, by name. */
  failing: null,
  /** The dice: null as they fall; from 0, the lowest face, to 1, the highest; or a list of them, taken in order. */
  luck: null,
  /** How long is waited for what a step sets off: 1, or less for many fights in a row on a computer with room to spare. */
  pace: 1,
  /** Which of several this one is (`&runs=1-20`), and what a fight says came of it - the first line of its log. */
  run: 0, result: ""
};

sim.note = (...said) => { sim.log.push(said.join(" ")); };

// A page out of sight has its timers slowed to one a second; a worker's are not.
{
  const worker = new Worker(URL.createObjectURL(new Blob(["onmessage = event => setTimeout(() => postMessage(event.data[0]), event.data[1])"])));
  const due = new Map();
  let count = 0;
  worker.onmessage = event => { due.get(event.data)?.(); due.delete(event.data); };
  sim.wait = ms => new Promise(resolve => { due.set(++count, resolve); worker.postMessage([count, ms]); });
}

/** Until nothing has been written, said or opened for `quiet` ms - `most` at the longest. */
let beat = 0, answering = 0, lastHook = "";
sim.idle = async (quiet = 300, most = 15000) => {
  quiet = Math.max(150, quiet * sim.pace);
  const start = Date.now();
  const from = beat;
  let last = "", since = start, before = start, slow = 0;
  while (Date.now() - start < most) {
    const now = `${sim.log.length}:${sim.windows.size}:${beat}`;
    // A pause of the page's own is no quiet - a few of them: a computer with much to do makes every one long.
    if ((now !== last) || ((Date.now() - before > 140) && (++slow <= 25))) { last = now; since = Date.now(); }
    before = Date.now();
    if ((Date.now() - since > quiet) && !answering) return true;
    await sim.wait(40);
  }
  sim.note(`  (still busy: ${beat - from} writes, the last ${lastHook}; windows: ${[...sim.windows.values()].map(app => app.title).join(", ") || "none"}; being answered: ${answering})`);
  return false;
};

// --- Windows ------------------------------------------------------------------------------------------------------------------------

const visible = element => {
  for (let at = element; at && !at.classList?.contains("window-content"); at = at.parentElement) {
    if (at.hidden || (getComputedStyle(at).display === "none")) return false;
  }
  return true;
};
const buttonsOf = app => [...app.element.querySelectorAll("button[data-action]")].filter(button => !button.closest(".window-header"));
const labelOf = input => text(input.closest("label"));

/** Press a window's button, by its action. */
sim.press = (app, action) => {
  const button = buttonsOf(app).find(each => each.dataset.action === action);
  if (!button) throw new Error(`no button "${action}" in "${app.title}"`);
  button.click();
};
const change = (input, value) => {
  input.value = value;
  for (const event of ["input", "change"]) input.dispatchEvent(new Event(event, { bubbles: true }));
};

async function answerWindow(app) {
  const element = app.element, title = app.title, said = line(element.querySelector(".window-content")).slice(0, 900);
  const offered = [...new Set(buttonsOf(app).map(button => text(button).slice(0, 80)))].join(", ");
  const at = sim.answers.findIndex(each => each.title.test(title));
  const given = sim.answers[at];
  if (given && !given.keep) sim.answers.splice(at, 1);
  // One that says nothing leaves the window to be answered as any other.
  const how = (given ? await given.do(app, element) : null) ?? await answerItself(app, element);
  sim.note("WINDOW", title, "|", said, "| buttons", offered, "=>", how);
}

/** With nothing said beforehand: what is offered ticked, and the button that goes ahead. */
async function answerItself(app, element) {
  await sim.wait(120);
  // A Maneuver handed over out of sequence is left: a fight that wants it says so in `sim.answers`.
  if (/a Standard Maneuver out of sequence/.test(app.title)) { sim.press(app, "cancel"); return "cancel"; }
  // Whoever is hit, their own window first.
  if (/^Hit - /.test(app.title)) {
    for (const button of element.querySelectorAll(".dbu-respond-who-target [data-choose]")) {
      button.click();
      for (let n = 0; (n < 100) && !/Change/.test(text(button)); n++) await sim.wait(60);
    }
    sim.press(app, "confirm");
    return "chosen, done";
  }
  const boxes = [...element.querySelectorAll(".window-content input[type=checkbox]")];
  if (sim.failing && app.title.startsWith(`Declare Defense - ${sim.failing}`)) {
    const willing = boxes.find(box => labelOf(box).startsWith("Willing failure"));
    if (willing && !willing.checked) { willing.click(); sim.note("   fails on purpose"); }
  }
  if (sim.tick) {
    for (const box of boxes) {
      if (box.disabled || box.checked || !visible(box) || /^(Willing failure|Triggered|Karmic Desperation)/.test(labelOf(box))) continue;
      const what = line(box.closest("label, .dbu-effect, li, div")).slice(0, 140);
      if (sim.never?.test(what)) continue;
      box.click();
      sim.note("   ticked:", what || box.name);
      await sim.wait(15);
    }
  }
  const actions = buttonsOf(app).filter(button => !button.disabled).map(button => button.dataset.action);
  const pick = actions.find(action => /^(yes|ok|confirm|use|take|roll|apply|ready|go|done|strike|make|enter)$/i.test(action))
    ?? actions.find(action => !/cancel|close|no$|none|skip|pass/i.test(action)) ?? actions[0];
  if (pick) sim.press(app, pick);
  else app.close();
  return pick ?? "closed";
}

Hooks.once("init", () => {
  const own = CONFIG.Dice.randomUniform;
  CONFIG.Dice.randomUniform = () => {
    const luck = Array.isArray(sim.luck) ? sim.luck.shift() : sim.luck;
    return ((luck === undefined) || (luck === null)) ? own() : Math.min(0.9999, Math.max(0, 1 - luck));
  };
});

Hooks.once("ready", () => {
  for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem", "createChatMessage", "updateChatMessage", "updateCombat"]) Hooks.on(hook, () => { beat++; lastHook = hook; });
  Hooks.on("createChatMessage", message => {
    const holder = document.createElement("div");
    holder.innerHTML = message.content;
    if (text(holder)) sim.note("CARD", line(holder).slice(0, 900));
  });
  // The cards as they are drawn, their buttons with them.
  Hooks.on("renderChatMessageHTML", (message, html) => { queueMicrotask(() => sim.cards.set(message.id, html)); });
  for (const kind of ["info", "warn", "error"]) {
    const own = ui.notifications[kind].bind(ui.notifications);
    ui.notifications[kind] = (message, options) => {
      // Not of the page's own: its size, and no map drawn.
      if (!/RESOLUTION|SceneViewCanvas/.test(message)) sim.note(kind.toUpperCase(), String(message));
      return own(message, { ...options, permanent: false });
    };
  }
  const opened = async app => {
    if (!(app instanceof foundry.applications.api.DialogV2) || sim.windows.has(app.id)) return;
    sim.windows.set(app.id, app);
    answering++;
    await sim.wait(30);
    try { await answerWindow(app); }
    catch (error) { sim.note("TABLE ERROR", app.title, error.stack); }
    finally { answering--; }
  };
  for (const hook of ["renderDialogV2", "renderApplicationV2"]) Hooks.on(hook, opened);
  for (const hook of ["closeDialogV2", "closeApplicationV2"]) Hooks.on(hook, app => sim.windows.delete(app.id));
});

// --- The log ------------------------------------------------------------------------------------------------------------------------

/** Written as the fight goes, a step at a time, so that one that stalls can be read. */
let logName = "", started = 0;
const save = ended => {
  const failed = sim.log.filter(each => /^(STOPPED|FAILED|TABLE ERROR)/.test(each)).length;
  sim.done = `${ended ? "" : "(playing) "}${sim.result ? `${sim.result} | ` : ""}${logName}: ${sim.log.length} lines, ${simErrors.length} errors, ${failed} failed steps, ${
    Math.round((Date.now() - started) / 1000)}s`;
  return fetch(`/log/${logName}`, { method: "POST", body: [sim.done, ...sim.log, "", "=== ERRORS", ...simErrors].join("\n") });
};

// --- What changed -------------------------------------------------------------------------------------------------------------------

const WATCHED = {
  Tier: "tierOfPower", Life: "life.value", LifeMax: "life.max", Ki: "ki.value", KiMax: "ki.max", DivineKi: "divineKi.value", CapacitySpent: "capacity.spent",
  CapacityMax: "capacity.max", Strike: "combat.strike", Dodge: "combat.dodge", WoundPhysical: "combat.wound.physical", WoundEnergy: "combat.wound.energy",
  WoundMagic: "combat.wound.magic", Soak: "soakValue", DefenseValue: "defenseValue", DamageReduction: "damageReduction", Surgency: "surgency", Might: "might",
  StressBonus: "stressBonus", CriticalTarget: "criticalTarget", ExtraDice: "dice.extra.formula", GreaterDice: "dice.greater.formula",
  AG: "attributes.agility.mod", FO: "attributes.force.mod", TE: "attributes.tenacity.mod", IN: "attributes.insight.mod", MA: "attributes.magic.mod",
  Actions: "actions.standard", CounterActions: "actions.counter", Karma: "karma"
};

/** The Transformations in use, by name. */
sim.forms = actor => actor.items.filter(isForm).map(item => item.name + ((item.system.grade > 1) ? ` G${item.system.grade}` : "")).join(" + ");

/** What a character is now, a value a line: the numbers watched, States, Conditions, Resources and what is on a clock. */
sim.state = actor => {
  const system = actor.system;
  const state = Object.fromEntries(Object.entries(WATCHED).map(([label, path]) => [label, foundry.utils.getProperty(system, path)]));
  state.Transformations = sim.forms(actor);
  for (const [key, level] of Object.entries(system.states ?? {})) if (level) state[`State ${key}`] = level;
  for (const [key, stacks] of Object.entries(system.conditions ?? {})) if (stacks) state[`Condition ${key}`] = stacks;
  for (const [key, held] of Object.entries(system.resources ?? {})) if (held?.stacks) state[`Resource ${key}`] = held.stacks;
  for (const entry of system.timed ?? []) {
    const label = `Clock ${entry.key}`;
    state[label] = [state[label], entry.edge + ((entry.edges > 1) ? ` x${entry.edges}` : "")].filter(Boolean).join(", ");
  }
  return state;
};
const changed = (before, now) => [...new Set([...Object.keys(before), ...Object.keys(now)])]
  .filter(key => JSON.stringify(before[key]) !== JSON.stringify(now[key])).map(key => `${key} ${before[key] ?? "-"} → ${now[key] ?? "-"}`).join(", ");

/** One thing done, named in the log, with what it changed on each character and any error it gave. */
sim.step = async (label, run) => {
  sim.note(`\n### ${label}`);
  const before = sim.fighters.map(sim.state), errors = simErrors.length;
  let result;
  try { result = await run(); }
  catch (error) { sim.note("FAILED", error.stack); }
  await sim.idle();
  sim.fighters.forEach((actor, at) => {
    const said = changed(before[at], sim.state(actor));
    if (said) sim.note("  Δ", actor.name, ":", said);
  });
  for (const error of simErrors.slice(errors)) sim.note("  !!", error);
  await save(false);
  return result;
};

/** Where numbers come from: the Slots whose name matches, each with its parts. */
sim.why = (actor, slots = /^(strike|dodge|wound|soakValue|damageReduction|tierOfPower)$/) => sim.note("  why", actor.name, Object.entries(actor.system.effects.slots)
  .filter(([key]) => slots.test(key)).map(([key, value]) => `${key} = ${value?.parts ? value.parts.map(part => `${part.source}: ${part.value ?? part.add}`).join(", ")
    : JSON.stringify(value)}`).join(" ; "));

// --- What a character does ----------------------------------------------------------------------------------------------------------

/** A Maneuver of theirs, by its name or its id. */
sim.maneuver = (actor, name) => {
  const found = actor.items.find(item => (item.type === "maneuver") && ((item.name === name) || (item.system.maneuverId === name)));
  if (!found) throw new Error(`${actor.name} has no Maneuver "${name}": ${actor.items.filter(item => item.type === "maneuver").map(item => item.name).join(", ")}`);
  return found;
};
sim.target = who => {
  game.user.targets.clear();
  if (who) game.user.targets.add(sim.tokens.find(token => token.actor === who));
};
const played = async (actor, name, target) => {
  sim.target(target);
  const result = await game.dbu.useManeuver(actor.uuid, sim.maneuver(actor, name).id);
  await sim.idle(400);
  return result;
};

/** Use a Maneuver, on somebody or on nobody. */
sim.use = (actor, name, target = null) => sim.step(`${actor.name} uses ${name}${target ? ` on ${target.name}` : ""}`, async () => {
  const done = await played(actor, name, target);
  if (!done) sim.note("  (not used)");
  return done;
});

/** Into these - the Form first, its Evolved Stages, or an Enhancement - at that Grade. The Stress Test passed, unless `luck` says otherwise. */
sim.transform = (actor, names, { grade = 1, luck = 1 } = {}) => sim.step(`${actor.name} transforms: ${names.join(" + ")}`, async () => {
  const own = sim.luck;
  sim.luck = luck;
  sim.answers.unshift({ title: / - Transformation/, do: async app => {
    for (const name of names) {
      const rows = [...app.element.querySelectorAll("button.dbu-tf-row")];
      const row = rows.find(each => text(each.querySelector(".name")) === name);
      if (!row) {
        sim.note(`  no "${name}" here:`, rows.map(each => text(each.querySelector(".name"))).join(", "));
        sim.press(app, "cancel");
        return "cancel";
      }
      row.click();
      await sim.wait(60);
    }
    for (let at = 1; at < grade; at++) {
      const more = [...app.element.querySelectorAll(".dbu-tf-detail button")].find(button => (text(button) === "+") && !button.disabled);
      if (!more) break;
      more.click();
      await sim.wait(60);
    }
    sim.note("  detail:", line(app.element.querySelector(".dbu-tf-detail")).slice(0, 1200));
    sim.press(app, "transform");
    return "transform";
  } });
  const waiting = sim.answers[0];
  try { return await played(actor, "transformation"); }
  finally {
    sim.answers = sim.answers.filter(each => each !== waiting);
    sim.luck = own;
  }
});

/** The Energy Charge Maneuver, on that attack. */
sim.charge = (actor, attack) => sim.step(`${actor.name} charges ${attack}`, async () => {
  const waiting = { title: /^Energy Charge$/, do: async (app, element) => {
    [...element.querySelectorAll("input[type=radio]")].find(radio => labelOf(radio).startsWith(attack))?.click();
    sim.press(app, "confirm");
    return attack;
  } };
  sim.answers.unshift(waiting);
  try { return await played(actor, "energy-charge"); }
  finally { sim.answers = sim.answers.filter(each => each !== waiting); }
});

/** An attack's window filled in: `foundation`, `profile` (/re/), `wager` (a number or "max"), `ticks` (true, or /re/ for some), `not` (/re/ for none of those). */
const filled = ({ foundation, profile, wager, ticks = false, not = null, choose = {} }) => async (app, element) => {
  const said = [];
  // Until it is all there: its lists are drawn after it opens, and later the more the computer has to do.
  for (let n = 0, last = -1, same = 0; (n < 60) && (same < 4); n++) {
    await sim.wait(150);
    const now = element.querySelectorAll("input, select, button").length;
    same = (now === last) ? same + 1 : 0;
    last = now;
  }
  if (foundation) { element.querySelector(`[data-profile-tab="${foundation}"]`)?.click(); await sim.wait(80); }
  if (profile) {
    const radio = [...element.querySelectorAll("input[name=profile]")].find(each => !each.disabled && profile.test(labelOf(each)));
    if (radio) { radio.click(); await sim.wait(80); }
    else said.push(`no Profile ${profile}`);
  }
  // Twice: one ticked may show another.
  for (let n = 0; ticks && (n < 2); n++) {
    for (const box of element.querySelectorAll("input[type=checkbox]")) {
      const label = labelOf(box).replace(/\n/g, " ");
      if (box.disabled || box.checked || (box.name === "awModifier") || !visible(box) || not?.test(label) || ((ticks !== true) && !ticks.test(label))) continue;
      box.click();
      said.push(`ticked ${label.slice(0, 90) || box.name}`);
      await sim.wait(40);
    }
  }
  // Its lists, by their names, set to the option that reads so - `choose: { awGranted: /Annihilation/ }`.
  for (const [name, wanted] of Object.entries(choose)) {
    const list = element.querySelector(`select[name="${name}"]`), pick = [...(list?.options ?? [])].find(option => !option.disabled && wanted.test(option.text));
    if (!pick) { said.push(`no ${wanted} in ${name}`); continue; }
    change(list, pick.value);
    said.push(`${name}: ${pick.text}`);
    await sim.wait(80);
  }
  const ki = element.querySelector("input[name=kiWager]");
  if ((wager !== undefined) && ki) {
    const most = Number(/max\s*(\d+)/.exec(text(ki.closest("div")))?.[1] ?? ki.max) || 0;
    change(ki, (wager === "max") ? most : Math.min(wager, most));
    said.push(`wager ${ki.value} of ${most}`);
    await sim.wait(80);
  }
  // A wager that leaves no room for the Profile's own Cost: lowered by what is short, not the attack given up.
  const refused = () => buttonsOf(app).find(button => button.dataset.action === "confirm")?.disabled;
  // Its button and its totals follow a moment after what was changed (maneuvers.mjs preview), so each look waits for them.
  if (ki && (Number(ki.value) > 0)) await sim.wait(400);
  for (let n = 0; (n < 5) && refused(); n++) {
    const field = element.querySelector("input[name=kiWager]"), had = Number(field?.value) || 0;
    said.push(`refused: ${text(element.querySelector("[data-aw-blocked]")) || "?"}`);
    if (!had) break;
    const short = Math.max(0, ...[...element.innerText.matchAll(/→\s*-(\d+)/g)].map(found => Number(found[1])));
    change(field, Math.max(0, had - (short || Math.ceil(had / 2))));
    said.push(`wager lowered to ${field.value}`);
    // Counted anew behind it, and dropped where changed again before it is done: a moment, or some seconds of a busy computer.
    const was = text(element.querySelector("[data-aw-blocked]"));
    for (let k = 0; (k < 40) && refused() && (text(element.querySelector("[data-aw-blocked]")) === was); k++) await sim.wait(200);
  }
  sim.note("  offered:", [...element.querySelectorAll("input[type=checkbox]")].filter(visible)
    .map(box => `[${box.checked ? "x" : " "}]${box.disabled ? " (off)" : ""} ${labelOf(box).replace(/\n/g, " ").slice(0, 110)}`).join(" ; "));
  // What cannot be paid, or may not be used now: its button off.
  if (refused()) {
    sim.press(app, "cancel");
    return [...said, "not to be had: cancel"].join("; ");
  }
  sim.press(app, "confirm");
  return [...said, "confirm"].join("; ");
};

const openButtons = (id, wanted) => [...(sim.cards.get(id)?.querySelectorAll("button") ?? [])]
  .filter(button => !button.closest(".message-header") && !button.hidden && !button.disabled && wanted.test(text(button)));
/** A card's text and buttons, by its message's id. */
sim.card = id => ({ text: line(sim.cards.get(id)?.querySelector(".message-content")), buttons: openButtons(id, /./).map(line) });
const showCards = (from, most = 2200) => { for (const message of game.messages.contents.slice(from)) sim.note("  card", JSON.stringify(sim.card(message.id)).slice(0, most)); };

const ATTACK_ORDER = [/^(Deal|No) Damage/i, /Make Attacking/i, /Declare Defense/i, /Strike Roll|^Roll\b(?! Wound)/i, /^Apply effects/i, /^Roll Wound/i, /Steadfast/i];

/** The cards since message `from` taken to their end: each button pressed in the order an attack goes. */
sim.resolve = (from = Math.max(0, game.messages.size - 1), { order = ATTACK_ORDER, most = 14, ...window } = {}) => sim.step("its cards", async () => {
  const waiting = { title: /Profile|Make/i, keep: true, do: filled(window) };
  sim.answers.push(waiting);
  const done = new Set();
  for (let n = 0; n < most; n++) {
    const next = order.flatMap(wanted => game.messages.contents.slice(from).flatMap(message => openButtons(message.id, wanted).map(button => ({ id: message.id, button }))))
      .find(({ id, button }) => !done.has(id + text(button)));
    if (!next) break;
    const label = line(next.button), before = text(sim.cards.get(next.id)), key = next.id + text(next.button);
    done.add(key);
    sim.note("\n  [press]", label);
    next.button.click();
    await sim.idle(/Make|Wound|Apply/.test(label) ? 900 : 600);
    // The card changed, and offers the same again: for somebody else, or the next of several.
    if ((text(sim.cards.get(next.id)) !== before) && (n < most - 2)) done.delete(key);
  }
  sim.answers = sim.answers.filter(each => each !== waiting);
  showCards(from);
});

/**
 * An attack, declared as its window is filled in (`foundation`, `profile`, `wager`, `ticks`, `not`) and taken to its end. `hits`: the one attacked fails
 * their defence on purpose, so that the Wound and the Damage are seen.
 */
sim.attack = async (actor, target, name, { hits = false, ...window } = {}) => {
  const from = game.messages.size, own = sim.failing;
  const waiting = { title: /Profile|Attack|Make/i, keep: true, do: filled(window) };
  sim.answers.push(waiting);
  await sim.step(`${actor.name} attacks ${target.name}: ${name}`, () => played(actor, name, target));
  sim.answers = sim.answers.filter(each => each !== waiting);
  if (hits) sim.failing = target.name;
  await sim.resolve(from, window);
  sim.failing = own;
};

// --- The Encounter ------------------------------------------------------------------------------------------------------------------

/** What the last cards offer whoever's turn it is, or was knocked through a Threshold, or Defeated: Apply effects and Steadfast Checks. */
sim.offers = () => sim.step("what the cards offer", async () => {
  for (let n = 0; n < 9; n++) {
    const next = game.messages.contents.slice(-6).reverse().flatMap(message => openButtons(message.id, /^(Apply effects|Roll Steadfast|Steadfast)/i)
      .map(button => ({ button, id: message.id, key: message.id + text(button) }))).find(({ key }) => (sim.pressed.get(key) ?? 0) < 3);
    if (!next) break;
    const before = text(sim.cards.get(next.id)), said = sim.log.length;
    sim.note("  [press]", line(next.button));
    next.button.click();
    await sim.idle(700);
    // Pressed again only where it did something, and three times at the most.
    const idle = (text(sim.cards.get(next.id)) === before) && (sim.log.length === said + 1);
    sim.pressed.set(next.key, idle ? 3 : (sim.pressed.get(next.key) ?? 0) + 1);
  }
});
sim.next = () => sim.step("next turn", async () => {
  await sim.combat.nextTurn();
  await sim.idle(400);
  sim.note("  Round", sim.combat.round, "- turn of", sim.combat.combatant?.name);
});
/** Turns passed until it is theirs, and what their turn's card offers taken. */
sim.turnOf = async actor => {
  for (let n = 0; (n <= sim.fighters.length * 2) && (sim.combat.combatant?.actor !== actor); n++) await sim.next();
  await sim.offers();
};
/** The table's hand: a character put at that part of their Life Points (0.5, half), to look at a Health Threshold. */
sim.life = (actor, part) => sim.step(`(${actor.name} put at ${Math.round(part * 100)}% Life)`,
  () => actor.update({ "system.life.value": Math.max(1, Math.floor(actor.system.life.max * part)) }));

/** Tokens, a Scene and a Combat for them, the first named first in the Initiative Order; full Life and Ki, their Holding Back put by. */
async function sitDown(names) {
  const { getTrait } = await import("/systems/dbu-ttrpg/module/effects/traits.mjs");
  while (!game.ready || !getTrait("god-ki")) await sim.wait(100);
  sim.fighters = names.map(name => game.actors.getName(name));
  const missing = names.filter((name, at) => !sim.fighters[at]);
  if (missing.length) throw new Error(`Not in characters/: ${missing.join(", ")}. There: ${game.actors.map(actor => actor.name).join(", ")}`);
  // Their numbers settled: the same twice, the content files in.
  for (let last = "", n = 0; n < 60; n++) {
    for (const actor of sim.fighters) actor.reset();
    const now = JSON.stringify(sim.fighters.map(sim.state));
    if (now === last) break;
    last = now;
    await sim.wait(250);
  }
  const scene = await Scene.create({ name: "Table", width: 2000, height: 2000, grid: { size: 100, type: 1, distance: 1, units: "sq" } });
  const made = await scene.createEmbeddedDocuments("Token", sim.fighters.map((actor, at) => ({ name: actor.name, actorId: actor.id, actorLink: true, x: 500 + (at * 100), y: 500,
    width: 1, height: 1, disposition: at ? -1 : 1 })));
  // No map is drawn: tokens enough for what asks who is on it, and where.
  sim.tokens = made.map(token => ({ id: token.id, document: token, scene, isOwner: true, visible: true, controlled: false, targeted: new Set(), renderFlags: { set() {} },
    setTarget() {}, refresh() {}, get actor() { return token.actor; }, get name() { return token.name; }, get x() { return token.x; }, get y() { return token.y; },
    get w() { return token.width * 100; }, get h() { return token.height * 100; }, get center() { return { x: token.x + (token.width * 50), y: token.y + (token.height * 50) }; },
    get bounds() { return new PIXI.Rectangle(token.x, token.y, token.width * 100, token.height * 100); } }));
  for (const token of sim.tokens) Object.defineProperty(token.document, "object", { configurable: true, value: token });
  Object.defineProperty(canvas, "tokens", { configurable: true, value: { placeables: sim.tokens, controlled: [], get: id => sim.tokens.find(token => token.id === id) } });
  Object.defineProperty(canvas, "scene", { configurable: true, get: () => scene });
  Object.defineProperty(canvas, "grid", { configurable: true, value: scene.grid });
  CONFIG.Actor.documentClass.prototype.getActiveTokens = function(linked, document) {
    return sim.tokens.filter(token => token.actor === this).map(token => (document ? token.document : token));
  };
  // Twice: the Maximums may rise with the first.
  for (let n = 0; n < 2; n++) {
    for (const actor of sim.fighters) {
      await actor.update({ "system.life.value": actor.system.life.max, "system.ki.value": actor.system.ki.max,
        "system.resources": foundry.data.operators.ForcedReplacement.create({}) });
    }
  }
  sim.combat = await Combat.create({ scene: null, active: true });
  await sim.combat.createEmbeddedDocuments("Combatant", sim.tokens.map((token, at) => ({ tokenId: token.id, sceneId: scene.id, actorId: token.actor.id, initiative: 100 - at })));
  await sim.combat.activate({ render: false });
  await sim.combat.startCombat();
  await sim.idle(900);
}

// --- The fights asked for: ?fight=one,another - and, of one, how many times: &runs=1-20 ----------------------------------------------

Hooks.once("ready", async () => {
  const query = new URLSearchParams(location.search);
  const asked = (query.get("fight") ?? "").split(",").filter(Boolean);
  const [run = 0, last = 0] = (query.get("runs") ?? "").split("-").filter(Boolean).map(Number);
  if (!asked.length) return;
  const [name, ...rest] = asked;
  started = Date.now();
  logName = name + (run ? `-${run}` : "");
  sim.run = run;
  try {
    const { characters, default: play } = await import(`/sim/fights/${name}.js`);
    await sitDown(characters);
    await play(sim, ...sim.fighters);
  }
  catch (error) { sim.note("STOPPED", error.stack); }
  await save(true);
  // One fight a page: the next begins with nothing of this one's.
  if (run && (run < last)) { location.search = `?fight=${asked.join(",")}&runs=${run + 1}-${last}`; return; }
  if (rest.length) { location.search = `?fight=${rest.join(",")}`; return; }
  const shown = document.createElement("pre");
  shown.style.cssText = "position:fixed;inset:0;z-index:99999;margin:0;padding:16px;overflow:auto;background:#fff;color:#111;font:13px/1.5 monospace;white-space:pre-wrap;user-select:text";
  shown.textContent = [sim.done, `logs/${logName}.txt`, "", ...sim.log].join("\n");
  document.body.append(shown);
});
