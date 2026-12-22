/**
 * Optional Rules (the owner's, 2026-12-20; dbu-rpg.com/minor-optional-rules/, the link they gave): rules the ARC adds to a campaign.
 *
 * Which are in play is the world's, not a character's: "an ARC should inform their players of which Optional Rules are active for their
 * campaign". One world setting, changed by the GM alone; every player sees it (the Settings tab's Optional Rules view, its Add window
 * read-only for them). Each rule's own code asks `optionalRule(key)`.
 *
 * Groups: one collapsible list each on that view - the Minor Optional Rules first; more pages of them come later (the owner's).
 * Left out by the owner (2026-12-20), easy enough by hand: Style Change Rules, Full Power Mastery, Ping Pong Rules, United Transformation
 * Rules.
 */

export const OPTIONAL_RULES_SETTING = "optionalRules";
const SCOPE = "dbu-ttrpg";

/** Every Optional Rule built, by group: `short` for its toggle, `text` its own words (verbatim) for its hover. */
export const OPTIONAL_RULE_GROUPS = [
  {
    key: "minor",
    label: "Minor Optional Rules",
    rules: [
      { key: "profileBuyout", name: "Profile Buyout", short: "+10 TP; other Profiles for the Basic Attack bought at 2 TP each",
        button: { action: "profileBuyout", label: "Buy Profiles", tip: "Which Profiles this character has bought for the Basic Attack" },
        text: "At Character Creation, you gain an additional 10 TP, but only have access to the Multi-Foundation Profiles for the sake of any Attacking Maneuver made through the Basic Attack Maneuver. To obtain access to other Profiles for use through the Basic Attack Maneuver, you must spend 2 Technique Points for each Profile you wish to obtain.\n\nProfiles gained through effects do not need to be obtained through spending Technique Points.\n\nYou must still meet the Foundation’s Attribute Score Prerequisite to use its corresponding Profiles, and you may still use any Profile you would normally have access to for the creation of Signature Techniques." },
      { key: "offGuard", name: "Off-Guard Rules", short: "Outside combat, an unseen attack: a Clash, lost = Guard Down and double Damage",
        text: "When a Character isn’t empowering themselves with Ki, the body is a surprisingly fragile thing. Outside of a Combat Encounter, if your Character did not see an attack coming (narratively, your ARC decides but you may spend 1 Karma Point to overrule their decision), you must make a Clash (Impulsive/Corporeal) against your Attacker. If you win, proceed with the Attacking Maneuver as usual. If they win, you suffer from the Guard Down Combat Condition against this Attacking Maneuver and the amount of Damage you take from this Attacking Maneuver is doubled. If this Attacking Maneuver knocks you through the Injured or Critical Health Thresholds, you are Defeated.\n\nSome ARCs may allow the Attacking Maneuver to outright Defeat an Opponent, regardless of Damage." },
      { key: "stamina", name: "Stamina Rules", short: "Stamina Thresholds by Ki Points, and Burst of Power",
        text: "In combat, Characters can tire and not be able to showcase their full abilities. To represent this, keep track of your current Ki Points in comparison to your Maximum Ki Points (before Ki Multiplier is applied). As your Ki Points are reduced, you may pass through Stamina Thresholds, which hinder your abilities. Below are the list of Stamina Thresholds:\n\nEnergetic. If your Ki Points are above 1/2 of your Maximum Ki Points, you are in this Stamina Threshold, which suffers no penalties.\nWorn. If your Ki Points are below 1/2 of your Maximum Ki Points, you are in this Stamina Threshold. While in this Stamina Threshold, reduce your Wound Rolls by 1(bT).\nTired. If your Ki Points are below 1/4 of your Maximum Ki Points, you are in this Stamina Threshold. While in this Stamina Threshold, reduce your Combat Rolls by 1(bT) and your Stress Bonus by 1.\nExhausted. If your Ki Points are below 1/10th of your Maximum Ki Points, you are in this Stamina Threshold. While in this Stamina Threshold, reduce your Combat Rolls by 2(bT) and your Stress Bonus by 1(bT).\nDire. If your Ki Points are below 1/20th of your Maximum Ki Points, you are in this Stamina Threshold. While in this Stamina Threshold, reduce your Combat Rolls by 3(bT) and your Stress Bonus by 2(bT).\n\nBurst of Power [1/Encounter]: You push through your fatigue and operate at full capacity for but a moment in time.\n–Action Cost: Instant\n–KP Cost: N/A\n–Exploitable: N/A\n–Effect: Ignore the effects of your Stamina Threshold until the end of your turn." },
      { key: "desperation", name: "Desperation Rules", short: "Once an Encounter, Life Points added to a Ki Wager",
        text: "If an Opponent’s base Tier of Power is higher than yours, once per Combat Encounter, you may spend your Life Points in addition to your Ki Points for a Ki Wager on an Attacking Maneuver. You cannot spend more than 1/2 of your Capacity Rate in Life Points through this effect." },
      { key: "overkill", name: "Overkill Rules", short: "Over 1/3 of Max Life Points in one attack: no on-Defeated effects",
        text: "If an Attacking Maneuver deals Damage more than 1/3 (rounded up) of your Maximum Life Points, you cannot trigger any effects that would occur upon being Defeated by that Attacking Maneuver." },
      { key: "limitBreakingTraining", name: "Limit-Breaking Training", short: "Results of Training outside the Awakening Limit, up to 1(bT)",
        text: "When Characters undergo Training, if you wish for their Training to be more effective and the effects lasting longer, you may give them a stack of the Results of Training Lesser Awakening. This stack of Results of Training does not count towards your Awakening Limit.\n\nYou can only gain 1(bT) stacks of Results of Training through this means.\n\nIf this Optional Rule is in play, Results of Training should only be able to be gained through Training, otherwise a Character may be unable to gain these stacks of Results of Training and fall behind other Characters.\n\nThis Optional Rule should be used with caution, as it may dramatically increase the power of Characters. Remember to adjust your Adversaries accordingly." },
      { key: "greaterEnhancement", name: "Greater Enhancement", short: "One mastered Enhancement made Transcendent, with Dedicated Power",
        button: { action: "greaterEnhancement", label: "Choose", tip: "Which of this character's Enhancements gains the Transcendent Aspect" },
        text: "Once per Character, you may select one of your mastered Enhancements that does not possess the Transcendent Aspect and apply the Transcendent Aspect to it. If you do, its Transcendent Trait becomes the one listed below. You cannot select an Enhancement that has the Beyond, Graded, Peaked, Limited, or Fading Aspects." },
      { key: "factorRestoration", name: "Factor Restoration", short: "The Factor Restoration Lesser Awakening: Secondary Racial Traits back",
        text: "At Character Creation (with permission from your ARC) or gained when you would otherwise gain an Awakening, you may use up one of your Lesser Awakenings for your Awakening Limit (or 1 Awakening Point if you’re using the Awakening Point Variant Rule) to regain the Racial Trait you exchanged for a Factor’s Factor Trait. You can only apply this effect if you exchanged a Secondary Racial Trait for that Factor Trait.\n\nWhen you regain a Racial Trait through this rule, select an Attribute (except FO/MA). Increase your Attribute Modifiers (FO/MA/your selected Attribute) by 1." },
      { key: "earnedScaling", name: "Earned Scaling", short: "Higher Scales only as the ARC grants them",
        button: { action: "earnedScaling", label: "Higher Scales", tip: "The Higher Scales granted to each of this character's mastered Scaling Transformations" },
        text: "For Forms with the Scaling Aspect, this Optional Rule requires them to be earned. To gain a Higher Scale, you must be granted that through your ARC – typically in a style akin to gaining a level of Mastery or a new Transformation.\n\nThis Optional Rule is done mostly so that progression of Scaling forms falls more in line with that of staged Transformations." },
      { key: "tension", name: "Tension", short: "Stress Bonus by Health Threshold; Legend Realized held back",
        text: "These rules exist to help newer ARCs manage a flow of the game at higher Tier of Powers by giving benefits and drawbacks to when players make use of their Transformations to discourage instantly going all out.\n\nBelow are the rules in play with this set of Optional Rules:\n\nReduce your Stress Bonuses by 4, but for each Health Threshold you are below, increase your Stress Bonus by 2.\nWithin the first 3 Combat Rounds, entering a Form does not give Legend Realized, but you still count as having gained Legend Realized for that Transformation.\nYou cannot gain Legend Realized or activate a Burst Limit for an Unmastered Transformation unless you are below the Injured Health Threshold.\nThe first time you would gain Legend Realized in a Combat Encounter while below the Injured Health Threshold, double the amount of Life Points regained from this use of Legend Realized." }
    ]
  }
];

// The Variant Rules (dbu-rpg.com/variant-rules/, the owner's link, 2026-12-21): "change aspects of how the system works" - their own list.
OPTIONAL_RULE_GROUPS.push({
  key: "variant",
  label: "Variant Rules",
  rules: [
    { key: "awakeningPoints", name: "Awakening Points", short: "Awakening Points in place of the Awakening Limit: Lesser 1, Greater 2",
      text: "Instead of following the usual Awakening Limit, you gain Awakening Points based on your base Tier of Power that are spent upon gaining an Awakening. You cannot gain an Awakening if that would reduce your Awakening Points below 0.\n\nAwakening Points only concern your Lesser (worth 1 Awakening Point) and Greater (worth 2 Awakening Points) Awakenings. Your Super Awakening exists outside of Awakening Points, but you can only possess a single Super Awakening.\n\nBase Tier of Power / Awakening Points: 1 - 4, 2 - +1, 3 - +3, 4 - +1, 5 - +3, 6 - +1, 7 - +2" },
    { key: "withoutLimit", name: "Without Limit", short: "No Score Limit, no Signature Technique TP Limits, no Awakening Limit",
      text: "Ignore the Score Limit for your Attributes, the Technique Point Limits for your Signature Techniques, and the Awakening Limit.\n\nThis particular Variant Rule is not recommended for most games, and only those with a very experienced ARC who can plan around removing the usual limiters of the system that exist to control build strength and maintain a degree of balance between different build-styles. This Variant Rule is only for those ARCs and players who want a story of boundless strength, with all attempts at restraint thrown to the wayside." },
    { key: "alternateLife", name: "Alternate Life Point Generation", short: "2d10 Life Points each Power Level after the first, in place of 12",
      button: { action: "alternateLife", label: "Life Rolls", tip: "This character's Life Points Roll for each Power Level" },
      text: "For every Power Level after the first, roll a 2d10 and gain that amount of Life Points instead of the usual 12.\n\nThis Variant Rule is for those daredevils who would risk their very own Life Points. Not recommended for games that have players prone to jealousy or fear. It may be worth considering applying this Variant Rule on a player-by-player basis, but only for those who wish to gamble." }
  ]
});

/**
 * Awakening Points (a Variant Rule, the owner's): what is left of them - the Awakening Limit's own Lesser and Greater counted as 1 and 2
 * Points each (the Character table, 4/5/8/9/12/13/15, is exactly that; a Minion's and a Fusion's worked out from theirs the same way - the
 * owner's, 2026-12-21), less 1 a Lesser Stack and 2 a Greater one. Below 0 said, never refused. `limit` is awakeningCount's.
 */
export function awakeningPointsLeft(limit) {
  const total = (Number(limit?.lesserMax) || 0) + (2 * (Number(limit?.greaterMax) || 0));
  return total - (Number(limit?.lesser) || 0) - (2 * (Number(limit?.greater) || 0));
}

/**
 * Alternate Life Point Generation (a Variant Rule): "For every Power Level after the first, roll a 2d10 and gain that amount of Life Points
 * instead of the usual 12" - what each Level after the first gives, up to the one reached: its roll written (the character's flag
 * `lifeRolls`, by Level), 12 where none is. The rule not in play: null - the usual 12 a Level.
 */
export function levelLifePoints(actor, powerLevel) {
  if (!optionalRule("alternateLife")) return null;
  const rolls = actor?.flags?.[SCOPE]?.lifeRolls ?? {};
  let total = 0;
  for (let level = 2; level <= Math.max(1, Number(powerLevel) || 1); level++) {
    const rolled = Math.floor(Number(rolls[level]));
    total += (Number.isFinite(rolled) && (rolled > 0)) ? rolled : 12;
  }
  return total;
}

/**
 * Alternate Life Point Generation's window (the owner's design): a table - Level, Life Points Roll - of Levels 1 to 30; Level 1 fixed ("after
 * the first"), each other a box (a translucent 12 where nothing is written, the default) and, beside it, a 2d10 button writing its roll in the
 * box - nothing in chat. Written as it changes (`lifeRolls.<Level>`), taken off when emptied.
 */
export function openLifeRollsWindow(sheet, maxLevel = 30) {
  const actor = sheet?.actor;
  if (!actor || !sheet.element) return null;
  const editable = Boolean(sheet.isEditable);
  const rolls = () => actor.flags?.[SCOPE]?.lifeRolls ?? {};
  const overlay = document.createElement("div");
  overlay.className = "dbu-benefit-overlay";
  const rows = Array.from({ length: maxLevel }, (_, at) => at + 1).map(level => (level === 1)
    ? `<tr><td>1</td><td class="dbu-life-roll-fixed">-</td><td></td></tr>`
    : `<tr><td>${level}</td><td><input type="number" min="0" step="1" placeholder="12" data-life-level="${level}"
        value="${Number(rolls()[level]) > 0 ? Math.floor(Number(rolls()[level])) : ""}"${editable ? "" : " disabled"}/></td>
      <td class="dbu-life-roll-dice">${editable ? `<button type="button" data-life-roll="${level}" data-tooltip="Roll 2d10 for Level ${level}"
        aria-label="Roll 2d10 for Level ${level}"><i class="fa-solid fa-dice-d10"></i><i class="fa-solid fa-dice-d10"></i></button>` : ""}</td></tr>`).join("");
  overlay.innerHTML = `<div class="dbu-benefit-window dbu-life-rolls" role="dialog" aria-modal="true">
    <header><h3>Alternate Life Point Generation</h3><span class="dbu-benefit-sub">2d10 each Power Level after the first - 12 where nothing is written</span></header>
    <div class="dbu-benefit-body"><table class="dbu-life-roll-table"><thead><tr><th>Level</th><th>Life Points Roll</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    <footer><button type="button" class="dbu-benefit-close">Close</button></footer></div>`;
  sheet.element.append(overlay);
  const write = async (level, value) => {
    const number = Math.floor(Number(value));
    if (Number.isFinite(number) && (number > 0)) await actor.setFlag(SCOPE, `lifeRolls.${level}`, number);
    else if (rolls()[level] !== undefined) await actor.unsetFlag(SCOPE, `lifeRolls.${level}`);
  };
  overlay.addEventListener("change", event => {
    const box = event.target.closest("[data-life-level]");
    if (box && editable) write(box.dataset.lifeLevel, box.value);
  });
  overlay.addEventListener("click", async event => {
    const button = event.target.closest("[data-life-roll]");
    if (!button || !editable) return;
    const level = button.dataset.lifeRoll;
    const roll = await new Roll("2d10").evaluate();
    const box = overlay.querySelector(`[data-life-level="${level}"]`);
    if (box) box.value = String(roll.total);
    await write(level, roll.total);
  });
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  document.addEventListener("keydown", onKey, true);
  overlay.querySelector(".dbu-benefit-close").addEventListener("click", close);
  overlay.addEventListener("pointerdown", event => { if (event.target === overlay) close(); });
  return overlay;
}

/** Every rule's key. */
export const OPTIONAL_RULE_KEYS = OPTIONAL_RULE_GROUPS.flatMap(group => group.rules.map(rule => rule.key));

/** The rules in play, as stored: `{ <key>: true }`. Before the setting is registered (a harness, the earliest load), none. */
export function optionalRules() {
  try {
    const stored = game.settings.get(SCOPE, OPTIONAL_RULES_SETTING);
    return (stored && (typeof stored === "object")) ? stored : {};
  } catch {
    return {};
  }
}

/** Whether an Optional Rule is in play in this world. */
export function optionalRule(key) {
  return optionalRules()[key] === true;
}

/** An Optional Rule's name, by its key. */
export function optionalRuleName(key) {
  return OPTIONAL_RULE_GROUPS.flatMap(group => group.rules).find(rule => rule.key === key)?.name ?? String(key ?? "");
}

/**
 * Overkill: "If an Attacking Maneuver deals Damage more than 1/3 (rounded up) of your Maximum Life Points, you cannot trigger any effects
 * that would occur upon being Defeated by that Attacking Maneuver." Whether this Damage does - the rule in play or not.
 */
export function overkills(damage, maxLife) {
  const max = Math.max(0, Number(maxLife) || 0);
  return (max > 0) && ((Number(damage) || 0) > Math.ceil(max / 3));
}

/** The Health Thresholds in order, Healthy first: how many a character is below is where theirs stands in it. */
const THRESHOLD_ORDER = ["healthy", "bruised", "injured", "critical"];

/**
 * Tension: "Reduce your Stress Bonuses by 4, but for each Health Threshold you are below, increase your Stress Bonus by 2." Below Bruised
 * (Injured or Critical) is below one more - a Threshold is a line (RULINGS).
 */
export function tensionStress(thresholdKey) {
  return -4 + (2 * Math.max(0, THRESHOLD_ORDER.indexOf(thresholdKey)));
}

/** "below the Injured Health Threshold": Injured or Critical - a Threshold is a line, Injured where it begins. */
export function belowInjured(thresholdKey) {
  return ["injured", "critical"].includes(thresholdKey);
}

/**
 * Stamina Rules: the Stamina Thresholds by Ki Points, against the Maximum Ki Points before Ki Multiplier - "below" each fraction, so exactly
 * 1/2 is still Energetic (my reading). Each one's penalties as a line of script (registry.mjs staminaPrograms); `tip` for its hovers.
 */
export const STAMINA_THRESHOLDS = Object.freeze([
  { key: "worn", label: "Worn", fraction: 1 / 2, script: "wound -= 1(bT);", tip: "Wound Rolls -1(bT)",
    combat: 0, wound: 1, stress: 0, stressPerTier: 0 },
  { key: "tired", label: "Tired", fraction: 1 / 4, script: "combatRolls -= 1(bT);\nstressBonus -= 1;", tip: "Combat Rolls -1(bT), Stress Bonus -1",
    combat: 1, wound: 0, stress: 1, stressPerTier: 0 },
  { key: "exhausted", label: "Exhausted", fraction: 1 / 10, script: "combatRolls -= 2(bT);\nstressBonus -= 1(bT);",
    tip: "Combat Rolls -2(bT), Stress Bonus -1(bT)", combat: 2, wound: 0, stress: 0, stressPerTier: 1 },
  { key: "dire", label: "Dire", fraction: 1 / 20, script: "combatRolls -= 3(bT);\nstressBonus -= 2(bT);",
    tip: "Combat Rolls -3(bT), Stress Bonus -2(bT)", combat: 3, wound: 0, stress: 0, stressPerTier: 2 }
]);

/** The Stamina Threshold these Ki Points stand in, or null - Energetic, or no Maximum to measure against. */
export function staminaThreshold(ki, base) {
  const max = Number(base) || 0;
  if (max <= 0) return null;
  const value = Number(ki) || 0;
  return STAMINA_THRESHOLDS.reduce((found, each) => ((value < (max * each.fraction)) ? each : found), null);
}

/** Burst of Power's mark: "Ignore the effects of your Stamina Threshold until the end of your turn". */
export const BURST_OF_POWER_MARK = "burst-of-power-mark";

/**
 * A character's Stamina, as the sheet shows it: the Threshold they are in, each one's row (the Ki Points it begins below, its penalties on
 * hover) and what it takes off now - nothing while Burst of Power holds. Null while the rule is not in play.
 */
export function staminaView(actor) {
  if (!optionalRule("stamina") || !actor?.system) return null;
  const system = actor.system;
  const base = Number(actor._dbuKiMaxBase ?? system.ki?.max) || 0;
  const bT = Math.max(1, Number(system.baseTierOfPower) || 1);
  const here = staminaThreshold(system.ki?.value, base);
  const ignored = (Number(system.conditions?.[BURST_OF_POWER_MARK]) || 0) > 0;
  const live = (here && !ignored) ? here : null;
  return {
    base,
    key: here?.key ?? "energetic",
    label: here?.label ?? "Energetic",
    ignored: Boolean(here && ignored),
    rows: STAMINA_THRESHOLDS.map(each => ({ key: each.key, label: each.label, at: Math.ceil(base * each.fraction), tip: `${each.label}: ${each.tip}`,
      here: here?.key === each.key })),
    // Every Combat Roll, the Wound Roll among them - as the Health Threshold's penalty is.
    combat: (live?.combat ?? 0) * bT,
    // The Wound Roll alone, beyond that.
    wound: (live?.wound ?? 0) * bT,
    stress: live ? (live.stress + (live.stressPerTier * bT)) : 0
  };
}

/** Profile Buyout: "you gain an additional 10 TP" - and "2 Technique Points for each Profile you wish to obtain". */
export const PROFILE_BUYOUT_TP = 10;
export const PROFILE_BUYOUT_COST = 2;

/** The Profiles a character has bought through Profile Buyout - none while the rule is not in play (kept, for when it is again). */
export function profilesBought(actor) {
  if (!optionalRule("profileBuyout")) return [];
  return [...new Set([].concat(actor?.getFlag?.(SCOPE, "profilesBought") ?? []).filter(Boolean))];
}

/** What they cost: 2 TP each. */
export function profileBuyoutSpent(actor) {
  return profilesBought(actor).length * PROFILE_BUYOUT_COST;
}

/**
 * Profile Buyout's window, in the Skill Improvement window's shape (the owner's): the Profiles by Foundation, clicked to buy or give back -
 * the Multi-Foundation ones fixed, theirs already; a Foundation whose Score is not met said in red, its Profiles bought all the same ("those
 * simply cannot be used"). `groups`: [{ label, note, over, fixed, profiles: [{ id, label }] }], made by the sheet.
 */
export function openProfileBuyoutWindow(sheet, groups) {
  const actor = sheet?.actor;
  if (!actor || !sheet.element) return null;
  const editable = Boolean(sheet.isEditable);
  const escape = text => String(text ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const overlay = document.createElement("div");
  overlay.className = "dbu-benefit-overlay";
  overlay.innerHTML = `<div class="dbu-benefit-window" role="dialog" aria-modal="true">
    <header><h3>Profile Buyout</h3><span class="dbu-benefit-sub"></span></header>
    <div class="dbu-benefit-body"></div>
    <footer><button type="button" class="dbu-benefit-close">Close</button></footer></div>`;
  sheet.element.append(overlay);
  const body = overlay.querySelector(".dbu-benefit-body");
  const sub = overlay.querySelector(".dbu-benefit-sub");
  const names = new Map(groups.flatMap(group => group.profiles.map(profile => [profile.id, profile.label])));
  const overIds = new Set(groups.filter(group => group.over).flatMap(group => group.profiles.map(profile => profile.id)));
  const draw = () => {
    const bought = new Set(profilesBought(actor));
    sub.textContent = `${bought.size} bought · ${bought.size * PROFILE_BUYOUT_COST} TP (the rule gives ${PROFILE_BUYOUT_TP})`;
    body.innerHTML = groups.map(group => `<div><div class="dbu-benefit-label">${escape(group.label)}${group.note
      ? ` · <span class="${group.over ? "dbu-optional-over" : ""}">${escape(group.note)}</span>` : ""}</div>
      <div class="dbu-benefit-row skills">${group.profiles.map(profile => group.fixed
        ? `<button type="button" class="dbu-benefit-toggle on readonly" aria-disabled="true" data-tooltip="A Multi-Foundation Profile: yours already"><span class="name">${escape(profile.label)}</span></button>`
        : `<button type="button" class="dbu-benefit-toggle${bought.has(profile.id) ? " on" : ""}${group.over ? " over" : ""}" data-profile="${escape(profile.id)}"
          aria-pressed="${bought.has(profile.id)}"${editable ? "" : " disabled"}><span class="name">${escape(profile.label)}</span></button>`).join("")}</div></div>`).join("")
      + `<div class="dbu-benefit-summary">${bought.size ? `<b>${escape([...bought].map(id => names.get(id) ?? id).join(", "))}</b>` : "Nothing bought yet."}`
      + `${[...bought].some(id => overIds.has(id)) ? ` <span class="over">- ${escape([...bought].filter(id => overIds.has(id)).map(id => names.get(id) ?? id).join(", "))}: not usable till the Score is met</span>` : ""}</div>`;
  };
  // One write at a time, as the Add window's.
  let busy = false;
  body.addEventListener("click", async event => {
    const pressed = event.target.closest("[data-profile]");
    if (!pressed || pressed.disabled || !editable || busy) return;
    busy = true;
    try {
      const bought = new Set(profilesBought(actor));
      if (bought.has(pressed.dataset.profile)) bought.delete(pressed.dataset.profile);
      else bought.add(pressed.dataset.profile);
      await actor.setFlag(SCOPE, "profilesBought", [...bought]);
    } finally { busy = false; }
    if (overlay.isConnected) draw();
  });
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  document.addEventListener("keydown", onKey, true);
  overlay.querySelector(".dbu-benefit-close").addEventListener("click", close);
  overlay.addEventListener("pointerdown", event => { if (event.target === overlay) close(); });
  draw();
  return overlay;
}

/** Greater Enhancement: "its Transcendent Trait becomes the one listed below" - Dedicated Power, a Trait put on the Enhancement chosen. */
export const DEDICATED_POWER = "greater-enhancement-dedicated-power";

/** The Enhancement Item a character chose for Greater Enhancement - the one holding Dedicated Power - or "". */
export function greaterEnhancementOf(actor) {
  const held = Array.from(actor?.items ?? []).find(each => (each.type === "racial") && (each.flags?.[SCOPE]?.sourceId === DEDICATED_POWER));
  return held?.system?.transformation ?? "";
}

/**
 * Greater Enhancement chosen: "Once per Character" - Dedicated Power taken off whichever had it and put on this one (none: taken off). Its
 * Transcendent Aspect follows it (transformations.mjs aspectsOf, the Trait's `ownerAspects`).
 */
export async function setGreaterEnhancement(actor, itemId) {
  const old = Array.from(actor?.items ?? []).filter(each => (each.type === "racial") && (each.flags?.[SCOPE]?.sourceId === DEDICATED_POWER))
    .map(each => each.id);
  if (old.length) await actor.deleteEmbeddedDocuments("Item", old);
  if (!itemId || !actor.items.get(itemId)) return;
  const { getTrait } = await import("./effects/traits.mjs");
  const trait = getTrait(DEDICATED_POWER);
  if (!trait) return;
  const { addRacialTrait } = await import("./racial.mjs");
  await addRacialTrait(actor, trait, { transformation: itemId });
}

/**
 * Greater Enhancement's window, in the Skill Improvement window's shape: the character's Enhancements, one picked - picked again, none. One
 * that does not qualify (unmastered, Transcendent already, Beyond / Graded / Peaked / Limited / Fading) said in red, chosen all the same
 * (warned, never refused). `rows`: [{ id, label, note, over }], made by the sheet.
 */
export function openGreaterEnhancementWindow(sheet, rows) {
  const actor = sheet?.actor;
  if (!actor || !sheet.element) return null;
  const editable = Boolean(sheet.isEditable);
  const escape = text => String(text ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const overlay = document.createElement("div");
  overlay.className = "dbu-benefit-overlay";
  overlay.innerHTML = `<div class="dbu-benefit-window" role="dialog" aria-modal="true">
    <header><h3>Greater Enhancement</h3><span class="dbu-benefit-sub">Once per Character: the Transcendent Aspect, Dedicated Power its Trait</span></header>
    <div class="dbu-benefit-body"></div>
    <footer><button type="button" class="dbu-benefit-close">Close</button></footer></div>`;
  sheet.element.append(overlay);
  const body = overlay.querySelector(".dbu-benefit-body");
  let busy = false;
  const draw = () => {
    const chosen = greaterEnhancementOf(actor);
    body.innerHTML = rows.length ? `<div class="dbu-benefit-row skills">${rows.map(row => `<button type="button"
      class="dbu-benefit-toggle${(row.id === chosen) ? " on" : ""}${row.over ? " over" : ""}" data-enhancement="${escape(row.id)}"
      aria-pressed="${row.id === chosen}"${editable ? "" : " disabled"}${row.note ? ` data-tooltip="${escape(row.note)}"` : ""}>
      <span class="name">${escape(row.label)}</span>${row.note ? `<span class="step">${escape(row.note)}</span>` : ""}</button>`).join("")}</div>
      <div class="dbu-benefit-summary">${chosen ? `<b>${escape(rows.find(row => row.id === chosen)?.label ?? "")}</b> - Transcendent, Dedicated Power its Trait`
        : "None chosen yet."}</div>`
      : `<div class="dbu-benefit-summary">No Enhancement on this character yet.</div>`;
  };
  body.addEventListener("click", async event => {
    const pressed = event.target.closest("[data-enhancement]");
    if (!pressed || pressed.disabled || !editable || busy) return;
    busy = true;
    try {
      await setGreaterEnhancement(actor, (pressed.dataset.enhancement === greaterEnhancementOf(actor)) ? "" : pressed.dataset.enhancement);
    } finally { busy = false; }
    if (overlay.isConnected) draw();
  });
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  document.addEventListener("keydown", onKey, true);
  overlay.querySelector(".dbu-benefit-close").addEventListener("click", close);
  overlay.addEventListener("pointerdown", event => { if (event.target === overlay) close(); });
  draw();
  return overlay;
}

/**
 * Earned Scaling's window, in the Skill Improvement window's shape (the owner's): a row a mastered Transformation with the Scaling Aspect, a
 * button a Higher Scale it could have without the rule - picked, the most it may be entered with; picked again, or none, no Higher Scales.
 * `rows`: [{ id, label, most }], made by the sheet. Written on the Transformation Item (`earnedScales`).
 */
export function openEarnedScalingWindow(sheet, rows) {
  const actor = sheet?.actor;
  if (!actor || !sheet.element) return null;
  const editable = Boolean(sheet.isEditable);
  const escape = text => String(text ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const overlay = document.createElement("div");
  overlay.className = "dbu-benefit-overlay";
  overlay.innerHTML = `<div class="dbu-benefit-window" role="dialog" aria-modal="true">
    <header><h3>Earned Scaling</h3><span class="dbu-benefit-sub">The Higher Scales the ARC has granted</span></header>
    <div class="dbu-benefit-body"></div>
    <footer><button type="button" class="dbu-benefit-close">Close</button></footer></div>`;
  sheet.element.append(overlay);
  const body = overlay.querySelector(".dbu-benefit-body");
  const granted = id => Math.max(0, Math.floor(Number(actor.items.get(id)?.flags?.[SCOPE]?.earnedScales) || 0));
  const draw = () => {
    body.innerHTML = rows.length ? rows.map(row => `<div><div class="dbu-benefit-label">${escape(row.label)} · up to ${row.most} without the rule</div>
      <div class="dbu-benefit-row skills">${Array.from({ length: row.most }, (_, at) => at + 1).map(scale => `<button type="button"
        class="dbu-benefit-toggle${(granted(row.id) === scale) ? " on" : ""}" data-scaling="${escape(row.id)}" data-scale="${scale}"
        aria-pressed="${granted(row.id) === scale}"${editable ? "" : " disabled"}><span class="name">Higher Scale ${scale}</span></button>`).join("")}</div></div>`).join("")
      + `<div class="dbu-benefit-summary"><b>${escape(rows.map(row => `${row.label}: ${granted(row.id) || "none"}`).join(" · "))}</b></div>`
      : `<div class="dbu-benefit-summary">No mastered Transformation with the Scaling Aspect on this character.</div>`;
  };
  // One write at a time, as the Add window's.
  let busy = false;
  body.addEventListener("click", async event => {
    const pressed = event.target.closest("[data-scaling]");
    if (!pressed || pressed.disabled || !editable || busy) return;
    const item = actor.items.get(pressed.dataset.scaling);
    if (!item) return;
    const scale = Number(pressed.dataset.scale) || 0;
    busy = true;
    try {
      if (granted(item.id) === scale) await item.unsetFlag(SCOPE, "earnedScales");
      else await item.setFlag(SCOPE, "earnedScales", scale);
    } finally { busy = false; }
    if (overlay.isConnected) draw();
  });
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  document.addEventListener("keydown", onKey, true);
  overlay.querySelector(".dbu-benefit-close").addEventListener("click", close);
  overlay.addEventListener("pointerdown", event => { if (event.target === overlay) close(); });
  draw();
  return overlay;
}

/** Every character worked out again, and its open sheet drawn again: what a rule does is read as they are prepared. */
function rulesChanged() {
  const actors = new Set(Array.from(game.actors ?? []));
  for (const token of (globalThis.canvas?.tokens?.placeables ?? [])) if (token.actor) actors.add(token.actor);
  for (const actor of actors) {
    try { actor.reset?.(); } catch (error) { console.error("DBU TTRPG | Optional Rules: a character could not be worked out again", error); }
    if (actor.sheet?.rendered) actor.sheet.render();
  }
}

/** Registered at init (dbu-ttrpg.mjs). */
export function registerOptionalRules() {
  game.settings.register(SCOPE, OPTIONAL_RULES_SETTING, { scope: "world", config: false, type: Object, default: {}, onChange: rulesChanged });
}

/** A rule put in play or taken out - the GM's alone. */
export async function setOptionalRule(key, on) {
  if (!game.user?.isGM || !OPTIONAL_RULE_KEYS.includes(key)) return false;
  const next = { ...optionalRules() };
  if (on) next[key] = true;
  else delete next[key];
  await game.settings.set(SCOPE, OPTIONAL_RULES_SETTING, next);
  return true;
}

/** The Settings tab's Optional Rules view: a list per group, what is in play said in it. */
export function optionalRuleGroupsView() {
  const stored = optionalRules();
  return OPTIONAL_RULE_GROUPS.map(group => {
    const rules = group.rules.map(rule => ({ ...rule, on: stored[rule.key] === true }));
    return { key: group.key, label: group.label, rules, active: rules.filter(rule => rule.on), count: rules.filter(rule => rule.on).length };
  });
}

/**
 * A group's Add window, drawn over the sheet in the Skill Improvement window's shape (the owner's): a toggle a rule, selected = in play.
 * The GM changes them; a player sees the same window and can select nothing.
 */
export function openOptionalRulesWindow(sheet, groupKey) {
  const group = OPTIONAL_RULE_GROUPS.find(each => each.key === groupKey);
  if (!group || !sheet?.element) return null;
  const gm = Boolean(game.user?.isGM);
  const escape = text => String(text ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const overlay = document.createElement("div");
  overlay.className = "dbu-benefit-overlay";
  overlay.innerHTML = `<div class="dbu-benefit-window dbu-optional-window" role="dialog" aria-modal="true">
    <header><h3>${escape(group.label)}</h3><span class="dbu-benefit-sub"></span></header>
    <div class="dbu-benefit-body"></div>
    <footer><button type="button" class="dbu-benefit-close">Close</button></footer></div>`;
  sheet.element.append(overlay);
  const body = overlay.querySelector(".dbu-benefit-body");
  const sub = overlay.querySelector(".dbu-benefit-sub");
  const draw = () => {
    const stored = optionalRules();
    const on = group.rules.filter(rule => stored[rule.key] === true);
    sub.textContent = `${on.length} of ${group.rules.length} in play${gm ? "" : " · the ARC chooses them"}`;
    body.innerHTML = `<div class="dbu-benefit-row dbu-optional-rows">${group.rules.map(rule => `<button type="button"
      class="dbu-benefit-toggle dbu-optional-toggle${(stored[rule.key] === true) ? " on" : ""}${gm ? "" : " readonly"}"
      data-rule="${escape(rule.key)}" aria-pressed="${stored[rule.key] === true}"${gm ? "" : ' aria-disabled="true"'}
      data-tooltip="${escape(rule.text).replace(/\n/g, "<br>")}"><span class="name">${escape(rule.name)}</span><span class="step">${escape(rule.short)}</span></button>`).join("")}</div>
      <div class="dbu-benefit-summary">${on.length ? `<b>${escape(on.map(rule => rule.name).join(", "))}</b>` : "None in play."}</div>`;
  };
  // One write at a time: a second click read the setting before the first was written, and undid it.
  let busy = false;
  body.addEventListener("click", async event => {
    const pressed = event.target.closest("[data-rule]");
    if (!pressed || !gm || busy) return;
    busy = true;
    try { await setOptionalRule(pressed.dataset.rule, !optionalRule(pressed.dataset.rule)); }
    finally { busy = false; }
    if (overlay.isConnected) draw();
  });
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };
  document.addEventListener("keydown", onKey, true);
  overlay.querySelector(".dbu-benefit-close").addEventListener("click", close);
  overlay.addEventListener("pointerdown", event => { if (event.target === overlay) close(); });
  draw();
  return overlay;
}
