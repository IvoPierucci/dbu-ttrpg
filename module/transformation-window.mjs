/**
 * The Transformation Maneuver's window (the owner's design, 2026-12-11 - the "Transformation Window" mockup): two columns at a fixed size.
 * Left, what may be entered, grouped - In use, Forms, Enhancements, and one by name; a Form clicked unfolds under it the Evolved Stages
 * that fit it (evolvedUnmet against it), shown while it is picked. Right, what is picked: what you end up in (the path), what leaves and
 * what stays, its Aspects & Effects - each hovering the exact line it comes from - and its Stress Test worked out (stressRequirementFor's
 * rows). Each column scrolls on its own, its scrollbar taking no room (the attack window's, maneuvers.mjs overlayScrollbar).
 *
 * The rules it follows (docs/RULINGS.md, Transformations):
 * - entering one that cannot stack leaves the other - a Form stacks with one Enhancement; a Transcended Enhancement counts as a Form;
 * - an Evolved Stage is a Form: a Form and its Stages are entered together, one Stress Test; on the Form in use, the Stages alone;
 *   two where Pinnacle lets them (stagesKeptWith), one in place of those it does not go with;
 * - beneath an Evolved Stage, no Higher Scales to choose - the Form at the most it may have;
 * - the Form in use, picked again: another number of its Higher Scales (Scaling's "a different number"), not while a Stage is on it;
 * - above your Tier of Power: greyed and warned, still enterable; Exhausting said, and whether the Tier entered is higher;
 * - Step-by-Step, as stressRequirementFor works it.
 *
 * - the Maneuver it is made with picked at the right column's foot (the owner's, 2026-12-11), as the attack window's Attacking Maneuver:
 *   each the character has that functions as the Transformation Maneuver (use-maneuver.mjs transformingChoices) - Divine Pulse's Actions
 *   beside it, each its Stress Bonus 1 lower; Holy Transformation's no Stress Test, and what lacks its God Ki Aspect flagged.
 *
 * What it answers: { itemId, stageIds, name, grade, scales, prelude, transcended, requirement, overwhelm, form, enhanced, intoTier,
 * maneuverItemId, actionsSpent } - askTransformation (chat.mjs) carries on from there; null if closed.
 */

import { getTrait } from "./effects/traits.mjs";

const esc = value => Handlebars.escapeExpression(String(value ?? ""));

export async function transformationWindow(actor, maneuver, { rolls = true, overwhelm = 0, enhancedOpen = false, actionsSpent = 1,
                                                          choices = [] } = {}) {
  const T = await import("./transformations.mjs");
  const { overlayScrollbar } = await import("./maneuvers.mjs");
  const items = Array.from(actor.items);
  const tier = Number(actor.system.tierOfPower) || 1;
  const stressBonus = Number(actor.system.stressBonus) || 0;
  const all = T.enterableItems(actor);
  const kindOf = item => T.kindOf(T.fileOf(item));
  const byId = id => actor.items.get(id) ?? null;
  const inForm = all.find(item => (kindOf(item) === "form") && item.system?.active) ?? null;
  const stagesInUse = all.filter(item => (kindOf(item) === "evolved") && item.system?.active);
  const has = (item, id) => T.aspectsOf(item, items).some(aspect => aspect.id === id);
  const pinnacleOf = item => {
    const found = T.parseAspects(T.fileOf(item)?.aspects).find(aspect => aspect.id === "pinnacle");
    return found ? (Number(found.level) || 1) : 0;
  };
  // Each row's hover: the exact line of what it comes from - the Aspect's text, the Talent's or Factor's effect.
  const aspectText = id => String(T.aspectFile(id)?.text ?? "").trim();
  const effectLine = (traitId, n) => {
    const trait = getTrait(traitId);
    const line = new RegExp(`^\\(${n}\\)-.*$`, "m").exec(String(trait?.text ?? ""))?.[0];
    return line ? `${trait.name} ${line}` : "";
  };
  const fits = (stage, form) => !T.evolvedUnmet(stage, items, form);
  // A file's Grades (every reader below hands it the file).
  const gradesOf = file => T.gradesOf(file);
  // What functions as the Transformation Maneuver (Divine Pulse, Holy Transformation): the Actions spent on it; the Stress Bonus lower for
  // each (`stressPerAction`); the Aspect what it enters must have (`entersAspect` - Holy Transformation's God Ki), said, never refused.
  // The one used, where it came alone (no choices handed in).
  const alone = { itemId: maneuver.itemId ?? "", maneuver, name: maneuver.name, blocked: "", limit: "", usesLeft: null, price: 0, perAction: false,
    pool: "Ki Point", least: Math.max(1, Number(actionsSpent) || 1), most: Math.max(1, Number(actionsSpent) || 1),
    stressPerAction: Number(maneuver.stressPerAction) || 0, noStressTest: !rolls,
    entersAspect: String(getTrait(String(maneuver.maneuverId ?? maneuver.id ?? ""))?.entersAspect ?? ""), text: "" };
  const choiceList = choices.length ? choices : [alone];
  const current = () => choiceList.find(choice => choice.itemId === state.man) ?? choiceList[0];
  const stressLess = () => current().stressPerAction * state.actions;
  const rollsNow = () => !current().noStressTest;
  const wantedAspect = () => current().entersAspect;
  const wantedName = () => (wantedAspect() ? (T.aspectFile(wantedAspect())?.name ?? wantedAspect()) : "");
  // An Evolved Stage gains its Original's Aspects - the Form it would go on.
  const lacksWanted = (item, form = null) => Boolean(wantedAspect()) && !has(item, wantedAspect()) && !(form && has(form, wantedAspect()));
  const stagesFor = form => all.filter(item => (kindOf(item) === "evolved") && fits(item, form));
  // Granted for one thing only (`maneuver.into`, transformations.mjs intoTerms): only what it may enter is listed - an Evolved Stage by
  // itself or by its Form; a Form with a Stage it may enter, to reach it. Its Grade held where it names one, never Transcended where it says.
  const into = maneuver.into ? T.intoTerms(maneuver.into) : null;
  const intoBy = String(maneuver.intoBy ?? "") || maneuver.name;
  const fitsInto = (item, form = null) => !into || T.intoMatches(actor, item, into) || Boolean(form && T.intoMatches(actor, form, into));
  const reachesInto = form => !into || fitsInto(form) || stagesFor(form).some(stage => T.intoMatches(actor, stage, into));
  const heldGrade = file => (into?.grade && gradesOf(file)) ? Math.min(into.grade, gradesOf(file)) : 0;
  // Its highest Grade there: below the one named (Deep Red (5)'s "a lower Grade"), else the file's.
  const gradeMost = file => (into?.gradeBelow && gradesOf(file)) ? Math.max(1, Math.min(gradesOf(file), into.gradeBelow - 1)) : gradesOf(file);
  const startGrade = item => heldGrade(T.fileOf(item)) || Math.min(gradeMost(T.fileOf(item)) || 1, Math.max(1, Number(item?.system?.grade) || 1));

  const first = choiceList.find(choice => choice.itemId === (maneuver.itemId ?? "")) ?? choiceList[0];
  const state = { man: first.itemId, actions: Math.min(first.most, Math.max(first.least, Number(actionsSpent) || 1)),
    pick: null, form: null, stages: [], grade: 1, scales: 0, prelude: false, transcended: false, enhanced: false,
    byName: false, name: "", typedRequirement: "", typedForm: false, requirement: "", overwhelm: 0 };
  // Granted for one thing only, and one it may enter: that one picked as it opens.
  if (into) {
    // An Enhancement in use too - Deep Red (5)'s Kaioken, to another Grade.
    const only = all.filter(item => (kindOf(item) !== "evolved") && (!item.system?.active || (kindOf(item) === "enhancement")) && fitsInto(item));
    if (only.length === 1) {
      state.pick = only[0].id;
      state.form = (kindOf(only[0]) === "form") ? only[0].id : null;
      state.grade = only[0].system?.active ? startGrade(only[0]) : (heldGrade(T.fileOf(only[0])) || 1);
    }
  }

  // What is entered as it stands: the item the Stress Test is for, the Stages with it, and the options.
  const entering = () => {
    if (state.byName || !state.pick) return null;
    const pick = byId(state.pick);
    if (!pick) return null;
    const stages = state.stages.map(byId).filter(Boolean);
    const onInForm = stages.length && inForm && (state.form === inForm.id);
    const item = stages.length ? (onInForm ? stages[0] : byId(state.form)) : pick;
    const extra = stages.length ? (onInForm ? stages.slice(1) : stages) : [];
    // The Form in use picked alone with Evolved Stages on it: down to it, a lower Stage (the owner's, 2026-12-19) - those Stages left.
    const lowering = Boolean(!stages.length && inForm && (pick.id === inForm.id) && stagesInUse.length);
    const rescaling = Boolean(!stages.length && inForm && (pick.id === inForm.id)) && !lowering;
    const options = { grade: state.grade, prelude: state.prelude, transcended: state.transcended, stages: extra,
      scales: (!stages.length && scalesShown(pick) && !lowering) ? state.scales : undefined };
    return { item, extra, stages, onInForm, rescaling, lowering, options };
  };
  const scalesShown = item => (kindOf(item) !== "evolved") && (T.mostScales(item, items) > 0);

  // --- The list ---------------------------------------------------------------------------------------------------------------
  const tierOfRow = (item, form = null) => (kindOf(item) === "evolved") ? T.tierRequirementOf(item, T.fileOf(item), items, form)
    : T.tierRequirementOf(item, T.fileOf(item), items);
  const replacesOf = item => (item.system?.active || (kindOf(item) !== "enhancement")) ? []
    : (T.inUseChanges(items, item, true) ?? []).filter(change => change["system.active"] === false).map(change => byId(change._id)?.name).filter(Boolean);
  const row = (item, { child = false, form = null } = {}) => {
    const file = T.fileOf(item);
    const kind = kindOf(item);
    const on = (kind === "evolved") ? state.stages.includes(item.id) : (state.pick === item.id);
    const inUse = Boolean(item.system?.active);
    const most = (inForm && (item.id === inForm.id)) ? T.mostScales(item, items) : 0;
    const needs = tierOfRow(item, form);
    const above = needs > tier;
    const replaces = replacesOf(item);
    const pinnacle = pinnacleOf(item);
    const lacks = (kind !== "evolved" || form) && lacksWanted(item, form);
    const stage = T.stageOf(file, items);
    const sub = (kind === "evolved")
      ? [`${String(file?.evolvedType ?? "").trim() || "Evolved Stage"}`, `Tier ${needs}+`]
      : [(kind === "form") ? `${String(T.formTypeFor(item, items) || "").replace(/^\w/, c => c.toUpperCase())} Form${stage ? ` · Stage ${stage}` : ""}`.trim()
        : (gradesOf(file) ? `Grades 1~${gradesOf(file)}` : "Enhancement"), T.isMastered(item) ? "Mastered" : "", `Tier ${needs}+`];
    const own = T.ownStressRequirement(item, {}, items);
    const num = (kind === "evolved") ? `+${T.evolvedAdd(item, {}, items, form ?? undefined)}`
      : ((kind === "enhancement") && inUse && gradesOf(file)) ? `G${Number(item.system?.grade) || 1}` : (Number.isFinite(own) ? own : "—");
    const fixed = inUse && (kind === "evolved");
    return `<button type="button" class="dbu-tf-row dbu-tf-${kind}${on ? " on" : ""}${child ? " child" : ""}${above ? " above" : ""}${fixed ? " fixed" : ""}"
      data-pick="${esc(item.id)}"${above ? ` data-tooltip="Tier of Power Requirement ${needs}, above yours (${tier})"` : ""}${fixed ? " disabled" : ""}>
      <span class="bar"></span><span class="what"><span class="name">${esc(item.name)}</span>${inUse ? `<span class="tag">in use${most
        ? ` · Higher Scale ${T.scalesOf(item, items)}/${most}` : ""}</span>` : ""}${has(item, "exhausting") ? '<span class="tag warn">Exhausting</span>' : ""}${pinnacle
        ? `<span class="tag evolved">Pinnacle${(pinnacle > 1) ? ` LV${pinnacle}` : ""}</span>` : ""}${above ? `<span class="flag">Tier ${needs} - above yours</span>` : ""}${lacks ? `<span class="flag">no ${esc(wantedName())} Aspect</span>` : ""}${replaces.length
        ? `<span class="flag" data-tooltip="Two Enhancements, neither a Form nor Transcended: entering it leaves ${esc(replaces.join(", "))}">replaces ${esc(replaces.join(", "))}</span>` : ""}
        <br><span class="sub">${esc(sub.filter(Boolean).join(" · "))}</span></span><span class="num">${esc(num)}</span></button>`;
  };
  const opened = form => {
    const fitting = stagesFor(form).filter(stage => fitsInto(stage, form));
    return fitting.length ? fitting.map(stage => row(stage, { child: true, form })).join("")
      : `<div class="dbu-tf-hint child">No Evolved Stage of yours fits ${esc(form.name)}.</div>`;
  };
  const listHtml = () => {
    const enhancementsInUse = all.filter(item => (kindOf(item) === "enhancement") && item.system?.active && fitsInto(item));
    const inUse = [(inForm && reachesInto(inForm)) ? row(inForm) + (state.form === inForm.id ? opened(inForm) : stagesInUse.map(stage => row(stage, { child: true, form: inForm })).join("")) : "",
      ...enhancementsInUse.map(item => row(item))].join("");
    const forms = all.filter(item => (kindOf(item) === "form") && !item.system?.active && reachesInto(item))
      .map(item => row(item) + ((state.form === item.id) ? opened(item) : "")).join("");
    const enhancements = all.filter(item => (kindOf(item) === "enhancement") && !item.system?.active && fitsInto(item)).map(item => row(item)).join("");
    const none = (into && !inUse && !forms && !enhancements) ? `<div class="dbu-tf-hint">Nothing of yours ${esc(intoBy)} may enter.</div>` : "";
    return `${none}${inUse ? `<div class="dbu-tf-label"><span>In use</span></div><div class="dbu-tf-group">${inUse}</div>` : ""}
      ${forms ? `<div class="dbu-tf-label"><span>Forms</span><span>Stress</span></div><div class="dbu-tf-group">${forms}</div>` : ""}
      ${enhancements ? `<div class="dbu-tf-label"><span>Enhancements</span><span>Stress</span></div><div class="dbu-tf-group">${enhancements}</div>` : ""}
      ${into ? "" : `<button type="button" class="dbu-tf-byname${state.byName ? " on" : ""}" data-byname>Another, by name…</button>`}`;
  };

  // --- The detail -------------------------------------------------------------------------------------------------------------
  const chip = (text, kind, extra = "") => `<span class="dbu-tf-chip ${kind}${extra}">${esc(text)}</span>`;
  const detailHtml = () => {
    if (state.byName) {
      return `<div class="dbu-tf-box"><div class="dbu-tf-title"><h4>Another, by name</h4></div>
        <label class="dbu-tf-opt"><span>Name</span><input type="text" data-field="name" value="${esc(state.name)}"/></label>
        ${rollsNow() ? `<label class="dbu-tf-opt"><span>Stress Test Requirement</span><input type="number" min="0" step="1" data-field="typedRequirement" value="${esc(state.typedRequirement)}"/></label>` : ""}
        <label class="dbu-tf-opt" data-tooltip="${esc(LEGEND_TIP)}"><span>Form</span><input type="checkbox" data-flag="typedForm" ${state.typedForm ? "checked" : ""}/></label></div>`;
    }
    const now = entering();
    if (!now) {
      const hint = (inForm && (state.form === inForm.id)) ? `Choose an Evolved Stage of ${esc(inForm.name)} - it stays in use.`
        : "Choose a Transformation - a Form opens its Evolved Stages under it.";
      return `<div class="dbu-tf-box"><div class="dbu-tf-hint">${hint}</div></div>`;
    }
    const { item, stages, onInForm, rescaling, lowering, options } = now;
    const pick = byId(state.pick);
    const worked = T.stressRequirementFor(actor, item, options);
    const leaving = new Set(worked.leaving ?? []);
    const form = stages.length ? byId(state.form) : null;
    // The path: from what you are in, to what you will be in; what stays and what leaves beside it.
    const from = inForm ? chip(inForm.name, "form", (leaving.has(inForm.id) ? " leaves" : (rescaling || onInForm || lowering) ? " stays" : "")) : chip("Base", "base");
    const path = [];
    if (rescaling) path.push(`${chip(`${inForm.name} · Higher Scale ${T.scalesOf(inForm, items)}`, "form")}<span class="arrow">→</span>${chip(`${inForm.name} · Higher Scale ${state.scales}`, "form")}`);
    else if (onInForm) path.push(`${chip(inForm.name, "form", " stays")}${stages.map(stage => `<span class="arrow">+</span>${chip(stage.name, "evolved")}`).join("")}`);
    else if (lowering) path.push(from);
    else if (form) path.push(`${from}<span class="arrow">→</span>${chip(form.name, "form")}${stages.map(stage => `<span class="arrow">+</span>${chip(stage.name, "evolved")}`).join("")}`);
    else if (item.system?.active) path.push(`${chip(`${item.name}${gradesOf(T.fileOf(item)) ? ` G${Number(item.system.grade) || 1}` : ""}`, kindOf(item))}<span class="arrow">→</span>${chip(`${item.name}${gradesOf(T.fileOf(item)) ? ` G${state.grade}` : ""}`, kindOf(item))}`);
    else path.push(`${from}<span class="arrow">${(inForm && (kindOf(item) === "enhancement") && !leaving.has(inForm.id)) ? "+" : "→"}</span>${chip(item.name, kindOf(item))}`);
    for (const other of T.transformationsInUse(actor).filter(each => !["awakening", "form"].includes(kindOf(each)) && (each.id !== item.id)
      && !state.stages.includes(each.id))) {
      if (stagesInUse.includes(other) && !leaving.has(other.id)) continue;
      path.push(`<span class="arrow">·</span>${chip(`${other.name}${leaving.has(other.id) ? " leaves" : " stays"}`, kindOf(other), leaving.has(other.id) ? " leaves" : " stays")}`);
    }
    const hints = [];
    if (stages.length) {
      if (stages.length > 1) hints.push("Pinnacle: on top of another Evolved Stage of the same Form - both kept.");
      hints.push(onInForm ? `On ${esc(inForm.name)}, in use - it stays; the Form's Stress and each Stage's added.`
        : `Entered together with ${esc(form.name)}, one Stress Test - the Form's and each Stage's added.`);
      const most = T.mostScales(onInForm ? inForm : form, items);
      if (most) hints.push(`No Higher Scales to choose: ${esc((onInForm ? inForm : form).name)} counts at its highest (${most}) beneath an Evolved Stage - its bonuses, Stress and Tier.`);
    }
    if (lowering) hints.push(`A lower Stage: down to ${esc(inForm.name)} alone, its Evolved Stages left - its Stress Test as usual.`);
    if (rescaling) {
      hints.push((state.scales === T.scalesOf(inForm, items))
        ? `At ${(state.scales === T.mostScales(inForm, items)) ? "its highest" : "the same"} Higher Scale - choose another number, or one of its Evolved Stages below it.`
        : `In it already: the Transformation Maneuver into another number of its Higher Scales - a Stress Test at ${state.scales}; made, it changes to ${state.scales}.`);
    }
    const unlinked = (worked.unlinked ?? []).map(byId).filter(Boolean);
    if (unlinked.length) hints.push(`Linked: its Enhancement left, you leave ${esc(unlinked.map(each => each.name).join(", "))} too.`);
    if (inForm && leaving.has(inForm.id) && !unlinked.includes(inForm)) hints.push(`One Form at a time: entering ${esc((form ?? item).name)}, you leave ${esc(inForm.name)}.`);
    const enhancementsLeft = [...leaving].map(byId).filter(each => each && (kindOf(each) === "enhancement") && !unlinked.includes(each));
    if (enhancementsLeft.length) hints.push(`They don't stack: entering it, you leave ${esc(enhancementsLeft.map(each => each.name).join(", "))}.`);
    // Left only once this one is entered, so in the Stress Test too (the owner's, 2026-12-23).
    const outgoing = (worked.outgoing ?? []).map(byId).filter(Boolean);
    if (outgoing.length && !worked.natural && rollsNow()) hints.push(`${esc(outgoing.map(each => each.name).join(", "))} ${(outgoing.length > 1) ? "count in this Stress Test - leave them first with the Revert Maneuver and they do not" : "counts in this Stress Test - leave it first with the Revert Maneuver and it does not"}.`);
    const tierIn = T.enteringTier(item, options, items);
    const warns = [];
    const enteredAll = rescaling ? [] : [...(form ? [form] : (onInForm ? [] : [item])), ...stages];
    if (wantedAspect() && enteredAll.length && enteredAll.every(each => lacksWanted(each, onInForm ? inForm : form)))
      warns.push(`${esc(current().name)} enters a Transformation with the ${esc(wantedName())} Aspect - ${esc(enteredAll.map(each => each.name).join(" + "))} has none.`);
    if (tierIn > tier) warns.push(`Tier of Power Requirement ${tierIn}, above yours (${tier}) - you may enter it anyway.`);
    // "You cannot enter any Form or Enhancement while your Ki Points are 0" - said, never refused.
    if (enteredAll.length && ((Number(actor.system.ki?.max) || 0) > 0) && ((Number(actor.system.ki?.value) || 0) <= 0))
      warns.push("0 Ki Points: no Form nor Enhancement may be entered till you regain some.");
    // Linked: not entered where its Enhancement cannot be, or is not had (the site's update, 2026-12-17) - said, never refused.
    for (const each of enteredAll) {
      for (const why of T.linkedBlocked(actor, each)) warns.push(`Linked: ${esc(each.name)} cannot be entered without ${esc(why)}.`);
    }
    // Granted for one thing only: a Form alone, where only a Stage of it is that one; one it would leave that must stay ("in conjunction with").
    if (into && enteredAll.length && !enteredAll.some(each => fitsInto(each, onInForm ? inForm : form)))
      warns.push(`${esc(intoBy)} enters ${esc(enteredAll.map(each => each.name).join(" + "))}? Only what it names - choose one of its Evolved Stages.`);
    const kept = into?.keeps ? byId(into.keeps) : null;
    if (kept && leaving.has(kept.id)) warns.push(`Entering it leaves ${esc(kept.name)} - ${esc(intoBy)} enters one that can be used with it (the table may let it).`);
    for (const left of [...leaving].map(byId).filter(each => each && has(each, "exhausting"))) {
      const theirs = T.tierRequirementOf(left, T.fileOf(left), items);
      if (tierIn > theirs) hints.push(`Exhausting: none - ${esc(left.name)} is left for a higher Tier of Power Requirement (${tierIn} over ${theirs}).`);
      else if (T.higherStageOf(form ?? item, left, items)) hints.push(`Exhausting: none - ${esc(left.name)} is left for a higher Stage of its Line.`);
      else warns.push(`Exhausting: leaving ${esc(left.name)} - Stress Exhaustion and Impediment till the end of your next turn (into Tier ${tierIn}, not higher than ${theirs})${has(form ?? item, "natural") ? "" : ", and back to your Normal State"}.`);
    }
    // Aspects & Effects: what may be chosen for it, each hovering its line.
    const opts = [];
    const target = form ?? item;
    const file = T.fileOf(pick);
    // Its Grade's own label (Kaioken's x3) and what it needs (a Mastery, a State) - said, never refused, as the sheet and Heartbeat say it.
    const gradeValues = gradesOf(file) ? (T.gradeRow(file, state.grade).values ?? {}) : {};
    // Held to one by what grants it (Deep Red (6)'s 6th): said, no steps.
    const held = heldGrade(file);
    if (!stages.length && gradesOf(file)) opts.push(`<div class="dbu-tf-opt" data-tooltip="${esc(aspectText("graded"))}"><span>Grade<small>${held ? `${esc(intoBy)}'s` : `1~${gradeMost(file)}${
      (gradeMost(file) < gradesOf(file)) ? ` · ${esc(intoBy)}: lower than ${into.gradeBelow}` : ""}`}${
      gradeValues.label ? ` · ${esc(gradeValues.label)}` : ""}${gradeValues.needs ? ` · needs ${esc(gradeValues.needs)} (said, not refused)` : ""}</small></span>
      ${held ? `<span class="step"><b>${state.grade}</b></span>` : `<span class="step"><button type="button" data-step="grade:-1">−</button><b>${state.grade}</b><button type="button" data-step="grade:1">+</button></span>`}</div>`);
    if (!stages.length && scalesShown(pick) && !lowering) opts.push(`<div class="dbu-tf-opt" data-tooltip="${esc(aspectText("scaling"))}"><span>Higher Scales<small>0~${T.mostScales(pick, items)} · +2 Stress and +1 Tier each</small></span>
      <span class="step"><button type="button" data-step="scales:-1">−</button><b>${state.scales}</b><button type="button" data-step="scales:1">+</button></span></div>`);
    if (!rescaling && !onInForm && has(target, "prelude") && !target.system?.active) opts.push(`<label class="dbu-tf-opt" data-tooltip="${esc(aspectText("prelude"))}"><span>Prelude<small>Tier −1, Stress −3</small></span>
      <input type="checkbox" data-flag="prelude" ${state.prelude ? "checked" : ""}/></label>`);
    if (!stages.length && (kindOf(pick) === "enhancement") && has(pick, "transcendent") && !into?.untranscended) opts.push(`<label class="dbu-tf-opt" data-tooltip="${esc(aspectText("transcendent"))}"><span>Transcended<small>counts as a Form</small></span>
      <input type="checkbox" data-flag="transcended" ${state.transcended ? "checked" : ""}/></label>`);
    // Long Transformation taken on for stacks (Source of Love (3)): as many as its Mastery.
    const longFor = (!rescaling && !onInForm) ? T.longForStacks(target, items) : null;
    state.long = longFor ? Math.min(Number(state.long) || 0, longFor.most) : 0;
    if (longFor) opts.push(`<div class="dbu-tf-opt" data-tooltip="${esc(aspectText("long-transformation"))}"><span>Long Transformation<small>${esc(longFor.source)} · 0~${longFor.most} more, a stack of ${esc(longFor.label || longFor.name)} each</small></span>
      <span class="step"><button type="button" data-step="long:-1">−</button><b>${state.long}</b><button type="button" data-step="long:1">+</button></span></div>`);
    const enhancedHere = enhancedOpen && !rescaling && ["form", "evolved"].includes(kindOf(item));
    if (enhancedHere) opts.push(`<label class="dbu-tf-opt" data-tooltip="${esc(effectLine("enhanced-transformation", 2))}"><span>Enhanced Transformation<small>2 Actions more · once an Encounter</small></span>
      <input type="checkbox" data-flag="enhanced" ${state.enhanced ? "checked" : ""}/></label>`);
    if (rollsNow() && (overwhelm >= 2)) opts.push(`<label class="dbu-tf-opt" data-tooltip="${esc(effectLine("emperor", 3))}"><span>Overwhelm spent<small>1 on the Stress Bonus for every 2</small></span>
      <input type="number" min="0" max="${overwhelm}" step="2" data-field="overwhelm" value="${Number(state.overwhelm) || 0}"/></label>`);
    // The Stress Test: its rows, Enhanced Transformation's 2, the Requirement - typed over if the table says otherwise.
    const rowsOf = [...(worked.rows ?? []), ...((state.enhanced && enhancedHere) ? [{ label: "Enhanced Transformation", value: 2 }] : [])];
    const worked2 = Number.isFinite(worked.requirement) ? worked.requirement + ((state.enhanced && enhancedHere) ? 2 : 0) : NaN;
    if (state.requirementFor !== key()) { state.requirement = Number.isFinite(worked2) ? String(worked2) : ""; state.requirementFor = key(); }
    const spent = Math.floor((Number(state.overwhelm) || 0) / 2);
    const less = stressLess();
    const need = Math.max(1, (Number(state.requirement) || 0) - stressBonus - spent + less);
    const stress = !rollsNow() ? `<div class="dbu-tf-hint">${esc(current().name)}: no Stress Test.</div>`
      : worked.natural ? `<div class="dbu-tf-hint">Natural: no Stress Test.</div>`
      : worked.automatic ? `<div class="dbu-tf-hint">New Level of Power: its Stress Test is passed by itself.</div>`
      : `<div class="dbu-tf-stress"><div class="parts">${rowsOf.map(each => `<div><span>${esc(each.label)}</span><span>${(each.value > 0 && each !== rowsOf[0]) ? "+" : ""}${each.value}</span></div>`).join("")}
          <div class="total"><span>Requirement</span><span>${esc(state.requirement)}</span></div></div>
          <input class="req" type="number" min="0" step="1" data-field="requirement" value="${esc(state.requirement)}" data-tooltip="Worked out - type another if the table says so"/></div>
        <div class="dbu-tf-roll">Roll <b>1d10 + ${stressBonus}${spent ? ` + ${spent}` : ""}${less ? ` − ${less}` : ""}</b> (Stress Bonus${spent ? ", Overwhelm" : ""}${less
          ? `, ${esc(current().name)}: ${current().stressPerAction} lower for each Action spent` : ""}) - <b>${need}+</b> on the die to ${rescaling ? "change it" : "enter it"}.</div>`;
    const title = rescaling ? inForm.name : stages.length ? stages[stages.length - 1].name : item.name;
    const kindLabel = { form: "Form", evolved: "Evolved Stage", enhancement: "Enhancement" }[kindOf(byId(state.stages.at(-1)) ?? item)] ?? "";
    return `<div class="dbu-tf-box"><div class="dbu-tf-title"><h4>${esc(title)}</h4><span class="kind">${esc(kindLabel)}</span></div>
        <div class="dbu-tf-path">${path.join("")}</div>
        ${hints.length ? `<div class="dbu-tf-hint">${hints.join(" ")}</div>` : ""}
        ${warns.map(text => `<div class="dbu-tf-warn">${text}</div>`).join("")}</div>
      ${opts.length ? `<div class="dbu-tf-box"><div class="dbu-tf-label"><span>Aspects &amp; Effects</span></div><div class="dbu-tf-opts">${opts.join("")}</div></div>` : ""}
      <div class="dbu-tf-box"><div class="dbu-tf-label"><span>Stress Test</span><span>Requirement</span></div>${stress}</div>`;
  };
  // What the worked-out Requirement was for: typed over, it stays till the choice changes.
  const key = () => JSON.stringify([state.pick, state.form, state.stages, state.grade, state.scales, state.prelude, state.transcended, state.enhanced]);
  const costHtml = () => {
    const now = entering();
    const plural = n => `${n} Action${(n > 1) ? "s" : ""}`;
    // The Maneuver's own price - Divine Pulse's for each Action spent - in what pays it (a God Maneuver's Divine Ki).
    const choice = current();
    const price = Number(choice.prices?.[state.actions - 1] ?? ((Number(choice.price) || 0) * (choice.perAction ? state.actions : 1))) || 0;
    const cost = price ? ` · ${choice.pool} Cost <b>${price}</b>` : "";
    if (state.byName) return `<b>${plural(state.actions)}</b>${cost} · ${esc(state.name || "a Transformation by name")}`;
    if (!now) return `<b>${plural(state.actions)}</b>${cost} · nothing chosen yet.`;
    // Long Transformation: "an additional Action per level to enter".
    const long = now.rescaling ? 0 : T.longTransformationLevel(actor, now.item) + (Number(state.long) || 0);
    const actions = state.actions + ((state.enhanced && enhancedOpen) ? 2 : 0) + long;
    const count = now.rescaling ? 0 : (now.stages.length ? now.stages.length + (now.onInForm ? 0 : 1) : 1);
    return `<b>${plural(actions)}</b>${long ? ` (Long Transformation ${long})` : ""}${cost} · ${now.rescaling ? `Higher Scales ${T.scalesOf(inForm, items)} → ${state.scales}`
      : `enters ${count} Transformation${(count > 1) ? "s" : ""}`}`;
  };
  // The Maneuver it is made with, at the right column's foot: each the character has that functions as the Transformation Maneuver, its
  // limit beside it and its text on hover; one that may not be used now said so and not picked. Its Actions where they vary.
  const maneuverHtml = () => {
    const choice = current();
    const options = choiceList.map(each => `<option value="${esc(each.itemId)}"${(each.itemId === state.man) ? " selected" : ""}${each.blocked ? " disabled" : ""}>${esc(each.name)}${
      each.limit ? ` · ${esc(each.limit)}${(each.usesLeft !== null) ? ` (${each.usesLeft} left)` : ""}` : ""}${each.blocked ? ` - ${esc(each.blocked)}` : ""}</option>`).join("");
    return `<div class="what" data-tooltip="${esc(choice.text)}"><div class="dbu-tf-label"><span>Maneuver</span></div>
        <select data-field="man">${options}</select></div>
      ${(choice.most > choice.least) ? `<div class="acts" data-tooltip="${esc(choice.text)}"><div class="dbu-tf-label"><span>Actions</span></div>
        <span class="step"><button type="button" data-step="actions:-1">−</button><b>${state.actions}</b><button type="button" data-step="actions:1">+</button></span></div>` : ""}`;
  };
  const ready = () => {
    if (current().blocked) return false;
    if (state.byName) return Boolean(state.name.trim());
    const now = entering();
    if (!now) return false;
    if (now.rescaling && (state.scales === T.scalesOf(inForm, items))) return false;
    return true;
  };

  const content = `<div class="dbu-tf">
      <div class="dbu-tf-head"><span class="pool">Stress Bonus <b>${stressBonus}</b></span><span class="pool">Tier of Power <b>${tier}</b></span>${
        into ? `<span class="pool">Through <b>${esc(intoBy)}</b> - only what it names</span>` : ""}</div>
      <div class="dbu-tf-cols"><div class="dbu-tf-list"><div class="dbu-tf-list-body"></div></div>
        <div class="dbu-tf-right"><div class="dbu-tf-detail"><div class="dbu-tf-detail-body"></div></div><div class="dbu-tf-box dbu-tf-maneuver"></div></div></div>
      <div class="dbu-tf-cost"></div></div>`;
  const answer = () => {
    if (state.byName) return { itemId: "", stageIds: [], name: state.name.trim(), requirement: Number(state.typedRequirement), form: state.typedForm,
      overwhelm: 0, grade: 1, scales: 0, prelude: false, transcended: false, enhanced: false, maneuverItemId: state.man, actionsSpent: state.actions };
    const now = entering();
    if (!now) return null;
    const pick = byId(state.pick);
    return { itemId: now.item.id, stageIds: now.extra.map(each => each.id),
      name: [now.onInForm ? null : (now.stages.length ? byId(state.form) : now.item), ...now.stages].filter(Boolean).map(each => each.name).join(" + "),
      grade: state.grade, scales: now.options.scales ?? 0, prelude: state.prelude, transcended: state.transcended,
      requirement: Number(state.requirement), overwhelm: Number(state.overwhelm) || 0, long: Number(state.long) || 0, form: ["form", "evolved"].includes(kindOf(now.item)),
      enhanced: state.enhanced, intoTier: T.enteringTier(now.item, now.options, items), picked: pick?.id ?? "",
      maneuverItemId: state.man, actionsSpent: state.actions };
  };

  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog", "dbu-tf-window"],
    window: { title: `${actor.name} - ${maneuver.name}`, resizable: false },
    // Fixed (the user's): what unfolds scrolls in its column, the window never grows.
    position: { width: 860, height: 600 },
    content,
    render: (event, dialog) => {
      const root = dialog.element;
      const list = root.querySelector(".dbu-tf-list-body");
      const detail = root.querySelector(".dbu-tf-detail-body");
      const go = root.querySelector('button[data-action="transform"]');
      const draw = () => {
        list.innerHTML = listHtml();
        detail.innerHTML = detailHtml();
        root.querySelector(".dbu-tf-cost").innerHTML = costHtml();
        const foot = root.querySelector(".dbu-tf-maneuver");
        if (foot) foot.innerHTML = maneuverHtml();
        // Its title the Maneuver picked.
        const title = root.querySelector(".window-title");
        if (title) title.textContent = `${actor.name} - ${current().name}`;
        if (go) go.disabled = !ready();
      };
      overlayScrollbar(root.querySelector(".dbu-tf-list"));
      overlayScrollbar(root.querySelector(".dbu-tf-detail"));
      const reset = id => {
        const item = byId(id);
        state.grade = startGrade(item);
        state.scales = (inForm && (id === inForm.id)) ? Math.min(T.mostScales(inForm, items), T.scalesOf(inForm, items) + 1) : 0;
        state.prelude = false; state.transcended = !into?.untranscended && Boolean(item?.system?.active && item.system.transcended); state.enhanced = false;
      };
      root.addEventListener("click", event => {
        const target = event.target.closest("[data-pick], [data-step], [data-byname]");
        if (!target || target.disabled) return;
        if (target.dataset.byname !== undefined) {
          state.byName = !state.byName;
          if (state.byName) { state.pick = null; state.form = null; state.stages = []; }
        } else if (target.dataset.pick) {
          state.byName = false;
          const id = target.dataset.pick;
          const kind = kindOf(byId(id));
          if (inForm && (id === inForm.id)) {
            // The Form in use: its Evolved Stages opened (or folded) - picked for another number of its Higher Scales where it may have
            // them and no Stage is on it.
            const open = state.form === id;
            state.form = open ? null : id;
            state.stages = [];
            // With Evolved Stages on it, picked too: down to it alone (lowering).
            state.pick = (!open && (stagesInUse.length || (T.mostScales(inForm, items) > 0))) ? id : null;
            reset(id);
          } else if ((kind === "form") && (state.form === id) && ((state.pick === id) || state.stages.length)) {
            // The Form picked again: with Stages picked, back to the Form alone; else nothing picked, folded.
            if (state.stages.length) { state.stages = []; state.pick = id; } else { state.pick = null; state.form = null; }
            reset(id);
          } else if (kind === "evolved") {
            // A Stage: picked again, unpicked; else beside those it goes with (Pinnacle), in place of those it does not.
            if (state.stages.includes(id)) state.stages = state.stages.filter(each => each !== id);
            else state.stages = [...T.stagesKeptWith(byId(id), state.stages.map(byId)).map(each => each.id), id];
            // None left on the Form in use: back to what clicking it picks - down to it (lowering), or its Higher Scales.
            state.pick = state.stages.length ? state.stages.at(-1) : ((inForm && (state.form === inForm.id))
              ? ((stagesInUse.length || (T.mostScales(inForm, items) > 0)) ? inForm.id : null) : state.form);
            state.enhanced = false;
          } else {
            state.pick = id;
            state.stages = [];
            state.form = (kind === "form") ? id : null;
            reset(id);
          }
        } else if (target.dataset.step) {
          const [field, delta] = target.dataset.step.split(":");
          if (field === "actions") {
            state.actions = Math.max(current().least, Math.min(current().most, state.actions + Number(delta)));
          } else {
            const pick = byId(state.pick);
            // `long`: held to its most as it is drawn (longForStacks).
            const most = (field === "grade") ? (gradeMost(T.fileOf(pick)) || 1) : (field === "long") ? 9 : T.mostScales(pick, items);
            state[field] = Math.max((field === "grade") ? 1 : 0, Math.min(most, (Number(state[field]) || 0) + Number(delta)));
          }
        }
        draw();
      });
      root.addEventListener("change", event => {
        const flag = event.target.dataset?.flag;
        const field = event.target.dataset?.field;
        if (flag) state[flag] = event.target.checked;
        else if (field) state[field] = event.target.value;
        else return;
        // Another Maneuver: its least Actions.
        if (field === "man") state.actions = current().least;
        // A typed Requirement kept; anything else drawn again.
        if (field === "requirement") {
          state.requirementFor = key();
          root.querySelector(".dbu-tf-detail-body .total span:last-child")?.replaceChildren(String(state.requirement));
          if (go) go.disabled = !ready();
          return;
        }
        if ((field === "name") || (field === "typedRequirement")) { if (go) go.disabled = !ready(); root.querySelector(".dbu-tf-cost").innerHTML = costHtml(); return; }
        draw();
      });
      draw();
    },
    buttons: [
      { action: "transform", label: "Transform", default: true, callback: () => answer() },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  return (picked && (typeof picked === "object")) ? picked : null;
}

/** What "Form" means for one entered by name, on hover. */
const LEGEND_TIP = "Into a Form: the first time this Combat Encounter, Legend Realized - 2d10(T) + your Power Level, "
  + "restored as Life and Ki Points. Not from another Form of the same Form Type and Tier of Power Requirement as one "
  + "that gave it this Encounter (the table's).";
