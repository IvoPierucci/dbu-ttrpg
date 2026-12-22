const { ItemSheetV2 } = foundry.applications.sheets;
const { HandlebarsApplicationMixin } = foundry.applications.api;

import { compile } from "../effects/parser.mjs";
import { getTrait, printedLines, traitsOfKind } from "../effects/traits.mjs";
import { MANEUVER_TYPES, PROFILES, SUPER_PROFILES, TAIL_VARIANTS, entryHtml, getManeuver, maneuverEntry, profileOpen } from "../maneuvers.mjs";
import { pickedName, wireNameSearch } from "../search.mjs";
import { maneuverOptionRows, setManeuverOption } from "../maneuver-options.mjs";
import DBUCharacterData from "../data/actor-character.mjs";
import { optionalRule } from "../optional-rules.mjs";
import {
  LEVELS, choiceLabel, composeTechniqueEffects, featureCatalogue, featureChoiceOptions, featureDef, featureEntryTP, featureProblem,
  featureTP, isUltimate, maxRanks, profileKiPerTier, signatureOf, superProfileKiPerTier,
  superProfileProblem, techniqueKiPerTier, techniqueTP, techniqueTPCharged, tierTpCap, turnTechniqueProblem, godFinisherProblem
} from "../technique.mjs";

/**
 * Sheet for a Maneuver Item.
 *
 * Mostly a form over its costs and behaviour, since that is what a Maneuver mostly is.
 * The script tab is there for the ones that carry an effect of their own - and it is
 * the same editor, with the same errors, as a Talent's.
 *
 * A Signature Technique is built here instead, the way an Apparel is built on its own sheet:
 * Description, Sig Creation (its level, Foundation and Profile, and what it all costs), Adv &
 * Disadv (what it was built out of) and Effects (the pseudo-code its features write).
 */
export default class DBUManeuverSheet extends HandlebarsApplicationMixin(ItemSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["dbu-ttrpg", "maneuver"],
    position: { width: 540, height: 600 },
    window: { resizable: true },
    actions: {
      dbuChangeTab: DBUManeuverSheet._onChangeTab,
      editImage: DBUManeuverSheet._onEditImage,
      addFeature: DBUManeuverSheet._onAddFeature,
      removeFeature: DBUManeuverSheet._onRemoveFeature,
      rankFeature: DBUManeuverSheet._onRankFeature,
      chooseFeature: DBUManeuverSheet._onChooseFeature,
      resyncTechnique: DBUManeuverSheet._onResyncTechnique,
      toggleUniqueEntry: DBUManeuverSheet._onToggleUniqueEntry,
      addUniqueFeature: DBUManeuverSheet._onAddUniqueFeature
    },
    form: { submitOnChange: true }
  };

  static PARTS = {
    header: { template: "systems/dbu-ttrpg/templates/parts/maneuver-header.hbs" },
    tabs: { template: "systems/dbu-ttrpg/templates/parts/sheet-tabs.hbs" },
    rules: { template: "systems/dbu-ttrpg/templates/parts/maneuver-rules.hbs", scrollable: [""] },
    description: {
      template: "systems/dbu-ttrpg/templates/parts/maneuver-description.hbs",
      scrollable: [""]
    },
    effect: { template: "systems/dbu-ttrpg/templates/parts/maneuver-effect.hbs", scrollable: [""] },
    options: { template: "systems/dbu-ttrpg/templates/parts/maneuver-options.hbs", scrollable: [""] },
    creation: { template: "systems/dbu-ttrpg/templates/parts/technique-creation.hbs", scrollable: [""] },
    features: { template: "systems/dbu-ttrpg/templates/parts/technique-features.hbs", scrollable: [""] },
    techniqueEffects: {
      template: "systems/dbu-ttrpg/templates/parts/technique-effects.hbs", scrollable: [""]
    },
    ua: { template: "systems/dbu-ttrpg/templates/parts/unique-stats.hbs", scrollable: [""] },
    uaFeatures: { template: "systems/dbu-ttrpg/templates/parts/unique-features.hbs", scrollable: [""] }
  };

  tabGroups = { primary: "" };

  static TABS = {
    rules: { id: "rules", group: "primary", label: "Rules" },
    description: { id: "description", group: "primary", label: "Description" },
    effect: { id: "effect", group: "primary", label: "Effect" }
  };

  /** A Maneuver's own choices, made once and kept (maneuver-options.mjs): a tab of its own where it has any, after the Rules. */
  static OPTIONS_TAB = { id: "options", group: "primary", label: "Options" };

  /** A Signature Technique's four, in the user's order. */
  static TECHNIQUE_TABS = {
    description: { id: "description", group: "primary", label: "Description" },
    creation: { id: "creation", group: "primary", label: "Sig Creation" },
    features: { id: "features", group: "primary", label: "Adv & Disadv" },
    techniqueEffects: { id: "techniqueEffects", group: "primary", label: "Effects" }
  };

  /** A Unique Ability's four, in the user's order. The Effects tab is every Maneuver's own. */
  static UNIQUE_TABS = {
    description: { id: "description", group: "primary", label: "Description" },
    ua: { id: "ua", group: "primary", label: "UA" },
    uaFeatures: { id: "uaFeatures", group: "primary", label: "Advancements/Restrictions" },
    effect: { id: "effect", group: "primary", label: "Effects" }
  };

  /** Whether this Maneuver is a Unique Ability: read off the tag. */
  get #unique() {
    return (this.item.system.tags ?? []).includes("uniqueAbility");
  }

  /** The tabs this Maneuver has: a Technique's, a Unique Ability's, or every other Maneuver's. */
  get #tabSet() {
    if (this.#technique) return this.constructor.TECHNIQUE_TABS;
    if (this.#unique) return this.constructor.UNIQUE_TABS;
    if (!maneuverOptionRows(this.item).length) return this.constructor.TABS;
    const { rules, ...rest } = this.constructor.TABS;
    return { rules, options: this.constructor.OPTIONS_TAB, ...rest };
  }

  /** Whether this Maneuver is a Signature Technique of its owner's: read off the tag. */
  get #technique() {
    return (this.item.system.tags ?? []).includes("signature") && !this.item.system.signatureTechnique;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.item = this.item;
    context.system = this.item.system;
    context.isTechnique = this.#technique;
    context.isUnique = this.#unique;
    const tabs = this.#tabSet;
    if (!tabs[this.tabGroups.primary]) {
      this.tabGroups.primary = context.isTechnique ? "creation" : context.isUnique ? "ua" : "rules";
    }
    context.tabs = this._getTabs();
    context.types = Object.entries(MANEUVER_TYPES)
      .map(([value, type]) => ({ value, label: type.label }));
    // formInput needs the field itself to know which editor to build.
    context.fields = this.item.system.schema.fields;

    // Whether this Maneuver is one the rules publish, which decides whose wording the
    // sheet shows: the file's for a published Maneuver, this copy's for one that exists
    // only here. Said on the tab rather than left for somebody to discover by typing
    // into a field and watching nothing change.
    const definition = getManeuver(this.item.system.maneuverId);
    context.publishedEntry = definition?.text
      ? `traits/maneuvers/${this.item.system.maneuverId}.dbu`
      : this.item.system.fromLibrary ? `traits/unique/${this.item.system.unique.libraryId}.dbu` : "";
    // A Unique Ability's wording and script are its file's, and changed there (the user's ruling).
    context.fromFile = Boolean(this.item.system.fromLibrary);

    const { errors } = compile(this.item.system.script, this.item.actor?.system);
    context.errors = errors;

    // Read off the tag, which is where it lives: three rules match on it, and none of
    // them would see a separate field.

    // Its own choices, made once and kept - the Tail Attack's tail, God Strike's Profile, God Finisher's Signature Technique - on its
    // Options tab, as a Trait's (the user's, 2026-12-19); one not made in amber (maneuver-options.mjs). The first use still asks it.
    context.maneuverOptions = maneuverOptionRows(this.item);

    // One editor, opened on what the row reads (the user's, 2026-12-03): their own text where they rewrote it, else the entry -
    // the file's where it has one. Saved, it is what the row shows; emptied, the entry again (maneuvers.mjs maneuverEntry).
    const asItem = { id: this.item.system.maneuverId, text: this.item.system.text, description: this.item.system.description };
    const reading = maneuverEntry(asItem);
    context.descriptionValue = reading.lines.length ? entryHtml(asItem) : (this.item.system.description ?? "");
    context.enrichedDescription = await foundry.applications.ux.TextEditor.implementation
      .enrichHTML(context.descriptionValue, { relativeTo: this.item });

    if (context.isTechnique) context.technique = this.#techniqueContext();
    if (context.isUnique) context.unique = await this.#uniqueContext();
    return context;
  }

  /** What a Unique Ability's UA and Advancements/Restrictions tabs show. */
  async #uniqueContext() {
    const { UNIQUE_TYPES, advancementTPOf, lockedAdvancements, uniqueTPOf } = await import("../unique.mjs");
    const unique = this.item.system.unique;
    const locked = lockedAdvancements(unique, getTrait);
    const system = this.item.system;
    const kind = MANEUVER_TYPES[system.type];
    return {
      // Read, not written: what its file says (the user's ruling).
      typeLabel: UNIQUE_TYPES[unique.uaType]?.label ?? "-",
      maneuverTypeLabel: kind?.label ?? system.type,
      actionLabel: kind?.action ? `${system.actionCost} ${kind.action.charAt(0).toUpperCase()}${kind.action.slice(1)} `
        + `Action${(system.actionCost === 1) ? "" : "s"}` : "N/A",
      kpLabel: system.kiCostPerTier ? `${system.kiCostPerTier}(T)` : system.kiCostPerBaseTier
        ? `${system.kiCostPerBaseTier}(bT)` : (system.kiCost ? String(system.kiCost) : "N/A"),
      types: Object.entries(UNIQUE_TYPES).map(([value, type]) => ({ value, label: type.label, selected: unique.uaType === value })),
      both: unique.uaType === "both",
      chosen: ["technical", "magical"].map(value => ({ value, label: UNIQUE_TYPES[value].label,
        selected: unique.chosenType === value })),
      tp: uniqueTPOf(unique, this.item.actor?.system?.effects?.slots),
      // Genetic Catalogue's copy (the user's): who it is from - shown, never set or taken off by hand.
      geneticDonor: this.item.flags?.["dbu-ttrpg"]?.genetic?.from ?? "",
      // The Adv & Disadv tab's shape (the user's): the search offers what is not had yet - locked ones shown
      // and refused - and a card each for what is. Only what came from the game's files: nothing is made here
      // (the user's ruling), and one made before that is left out once it is not had.
      groups: [
        { label: "Advancements", choices: unique.advancements.filter(entry => !entry.bought && entry.key).map(entry => ({
          value: `adv:${entry.id}`, name: entry.name, label: `${entry.name} (${advancementTPOf(entry)} TP)`,
          blocked: locked.has(String(entry.name).trim().toLowerCase()) ? "Locked by a Restriction" : "" })) },
        { label: "Restrictions", choices: unique.restrictions.filter(entry => !entry.applied && entry.key).map(entry => ({
          value: `res:${entry.id}`, name: entry.name, label: `${entry.name} (-${entry.reduction} TP)`, blocked: "" })) }
      ].filter(group => group.choices.length),
      rows: [
        ...unique.advancements.filter(entry => entry.bought).map(entry => ({ ...entry, list: "advancements",
          side: "Advancement", cost: `${advancementTPOf(entry)} TP`, advancement: true,
          costTip: `${entry.tp} TP listed${Number(entry.tpChange) ? `, ${(entry.tpChange > 0) ? "+" : ""}${entry.tpChange}` : ""}` })),
        ...unique.restrictions.filter(entry => entry.applied).map(entry => ({ ...entry, list: "restrictions",
          side: "Restriction", cost: `-${entry.reduction} TP`, restriction: true }))
      ].map(row => ({ ...row, lines: printedLines(row.text || "").map(line =>
        ({ text: line, bullet: /^[*\u2022]/.test(line), gap: !line })) }))
    };
  }

  /** An Advancement bought or a Restriction applied, from the search. */
  static async _onAddUniqueFeature(event, target) {
    if (!this.isEditable) return;
    const pick = this.#pickedFeature();
    if (!pick) return this.element.querySelector("[data-feature-search]")?.focus();
    const [kind, id] = pick.split(":");
    const list = (kind === "res") ? "restrictions" : "advancements";
    return DBUManeuverSheet._onToggleUniqueEntry.call(this, event, { dataset: { list, id } });
  }

  /**
   * An Advancement bought or given back; a Restriction applied or removed. A locked Advancement is not bought:
   * "Advancements you cannot gain for this Unique Ability while this Restriction is applied to it."
   */
  static async _onToggleUniqueEntry(event, target) {
    const list = (target.dataset.list === "restrictions") ? "restrictions" : "advancements";
    // An Advancement's Free toggle, beside its Bought one.
    const flag = (list === "advancements") ? ((target.dataset.flag === "free") ? "free" : "bought") : "applied";
    const entries = this.item.system.unique[list] ?? [];
    const entry = entries.find(each => each.id === target.dataset.id);
    if (!entry) return;
    if ((list === "advancements") && (flag === "bought") && !entry.bought) {
      const { lockedAdvancements } = await import("../unique.mjs");
      if (lockedAdvancements(this.item.system.unique, getTrait).has(String(entry.name).trim().toLowerCase())) {
        ui.notifications.warn(`${entry.name} is locked by a Restriction applied to ${this.item.name}.`);
        return;
      }
    }
    // A Restriction that asks for a choice - Limited Creation's kind of Item - asks it as it is applied.
    let choice = entry.choice ?? "";
    if ((list === "restrictions") && !entry.applied) {
      const { askRestrictionChoice } = await import("../unique-ask.mjs");
      choice = await askRestrictionChoice(getTrait(entry.key), entry.name);
      if (choice === null) return;
    }
    return this.item.update({ [`system.unique.${list}`]: entries.map(each =>
      (each.id === entry.id) ? { ...each, [flag]: !each[flag], ...((list === "restrictions") ? { choice } : {}) } : each) });
  }

  /** What the three Technique tabs show. */
  #techniqueContext() {
    const sig = signatureOf(this.item);
    const actor = this.item.actor ?? null;
    const tier = actor?.system?.tierOfPower ?? 1;
    const baseTier = actor?.system?.baseTierOfPower ?? 1;

    const foundations = Object.entries(DBUCharacterData.FOUNDATIONS)
      .map(([value, entry]) => ({ value, label: entry.label, chosen: value === sig.foundation }));
    const profiles = Object.entries(PROFILES)
      .filter(([, profile]) => !sig.foundation || (profile.foundations ?? []).includes(sig.foundation))
      // One an effect gives - the Glass Profile - only to whoever has it, or a Technique already built with it.
      .filter(([value, profile]) => !profile.accessSlot || (value === sig.profile)
        || (actor?.system?.effects?.slots?.[profile.accessSlot] === true))
      .map(([value, profile]) => ({ value, label: `${profile.label} (${profile.kiCostPerTier ?? 0}(T))`,
        chosen: value === sig.profile }));
    // A Fused Technique (fusion-make.mjs) keeps its Super Profile though it is an Ultimate: "Apply ... Super Profile".
    const dramatic = (sig.level === "dramatic") || Boolean(this.item.getFlag?.("dbu-ttrpg", "fusedTechnique"));
    // Both lists are always drawn, closed where they do not apply, so nothing on the tab moves when
    // the Level or the Super Profile changes.
    const superProfiles = Object.entries(SUPER_PROFILES).map(([value, entry]) => ({ value, label: entry.label,
      chosen: dramatic && (value === sig.superProfile), tip: entry.text }));
    const multi = dramatic && (sig.superProfile === "multi-profile");
    // The second as the first: one an effect gives only to whoever has it, or one already chosen (the user's, 2026-12-03).
    const secondProfiles = Object.entries(PROFILES).filter(([value]) => value !== sig.profile)
      .filter(([value]) => (value === sig.secondProfile) || profileOpen(actor, value))
      .map(([value, profile]) => ({ value, label: `${profile.label} (${profile.kiCostPerTier ?? 0}(T))`,
        chosen: multi && (value === sig.secondProfile) }));

    // What an effect gives it left out - free, and not the Technique's (the user's).
    const slots = this.item.actor?.system?.effects?.slots;
    const tp = techniqueTP(sig, slots);
    // Without Limit (a Variant Rule): "Ignore ... the Technique Point Limits for your Signature Techniques" - no cap said, nothing over it.
    const unlimited = optionalRule("withoutLimit");
    const cap = unlimited ? null : tierTpCap(baseTier);
    const kiPerTier = techniqueKiPerTier(sig, slots);
    const profileKi = profileKiPerTier(sig.profile);
    const superKi = sig.superProfile ? superProfileKiPerTier(sig.superProfile, sig.secondProfile) : 0;

    const reading = {
      tp,
      free: sig.freeTP,
      charged: techniqueTPCharged(sig, slots),
      cap,
      over: ((cap !== null) && (tp > cap)) ? `Over the ${cap} TP a Technique may be worth at base Tier ${baseTier}.` : "",
      profileKi,
      techniqueKi: kiPerTier - superKi,
      superKi,
      totalPerTier: profileKi + kiPerTier,
      total: (profileKi + kiPerTier) * tier,
      tier,
      superProblem: sig.superProfile ? superProfileProblem(sig.superProfile, sig, { actor }) : "",
      // God Finisher's own: 50 TP at most, Restricted - State (God Ki) on it.
      godProblem: sig.godFinisher ? godFinisherProblem(sig).replace(/^its Signature Technique/, "God Finisher's Technique") : "",
      // Inherited Creativity's: "That Signature Technique cannot possess any Disadvantages."
      encounterProblem: (sig.encounterOnly && sig.features.some(entry => featureDef(entry.id)?.owner === "disadvantages"))
        ? "Inherited Creativity's Technique cannot possess any Disadvantages." : turnTechniqueProblem(sig, slots),
      unbuilt: !sig.profile
    };

    // A printed text as lines: one entry a printed line, a blank one a paragraph break, the bullets the text's own.
    const printed = text => {
      const lines = String(text ?? "").split("\n").map(line => line.trim())
        .map(line => (line ? { text: line, bullet: /^[*•]/.test(line) } : { gap: true }));
      while (lines[0]?.gap) lines.shift();
      while (lines.at(-1)?.gap) lines.pop();
      return lines;
    };
    // What was chosen, its text at the foot of Sig Creation (the user's): the Profile; the Super Profile, a Dramatic Finisher's;
    // the Second Profile, Multi-Profile's.
    const chosenTexts = [
      sig.profile && PROFILES[sig.profile] ? { title: "Profile", name: PROFILES[sig.profile].label, lines: printed(PROFILES[sig.profile].text) } : null,
      dramatic && SUPER_PROFILES[sig.superProfile]
        ? { title: "Super Profile", name: SUPER_PROFILES[sig.superProfile].label, lines: printed(SUPER_PROFILES[sig.superProfile].text) } : null,
      multi && PROFILES[sig.secondProfile]
        ? { title: "Second Profile", name: PROFILES[sig.secondProfile].label, lines: printed(PROFILES[sig.secondProfile].text) } : null
    ].filter(entry => entry?.lines.length);

    // The features on it, each with what it costs and anything wrong with it.
    const rows = sig.features.map((entry, index) => {
      const def = featureDef(entry.id);
      const top = maxRanks(def);
      return {
        index,
        id: entry.id,
        name: def?.name ?? entry.id,
        side: (def?.owner === "disadvantages") ? "Disadvantage" : "Advantage",
        ranks: entry.ranks,
        ranked: top > 1,
        canUp: entry.ranks < top,
        canDown: entry.ranks > 1,
        tp: featureEntryTP(entry),
        // Its TP Cost written over, in the box between it and the cross - blank where it costs what it lists (listedTp).
        listedTp: featureTP(def, entry.ranks),
        tpCost: Number.isFinite(entry.tpCost) ? entry.tpCost : "",
        choose: def?.choose ?? "",
        choiceLabel: entry.choice ? choiceLabel(def, entry.choice) : (def?.choose ? "Not chosen" : ""),
        problem: featureProblem(entry.id, sig, { actor }),
        disadvantage: def?.owner === "disadvantages",
        tip: def?.summary ?? "",
        // Its text as printed, in the card under its controls: one entry a printed line, a blank
        // one a paragraph break, the bullets the text's own.
        lines: String(def?.text ?? "").split("\n").map(line => line.trim())
          .map(line => (line ? { text: line, bullet: /^[*•]/.test(line) } : { gap: true }))
      };
    });
    // Favored Technique (2)'s Advantage is on the build as one an effect gives (technique.mjs givenFeatures): on the list (the user's),
    // no TP, its rank and choice its Talent's - no box, no cross.
    for (const row of rows.filter(each => sig.features[each.index]?.given)) {
      Object.assign(row, { given: sig.features[row.index].given, ranked: false, choose: "", fixedChoice: Boolean(sig.features[row.index].choice) });
    }

    // What can be added: every feature not already on it, greyed where its Requirement fails.
    const catalogue = featureCatalogue(actor);
    const has = new Set(sig.features.map(entry => entry.id));
    const group = (label, list) => ({
      label,
      choices: list.filter(def => !has.has(def.id)).map(def => {
        const problem = featureProblem(def.id, { ...sig, features: [...sig.features, { id: def.id, ranks: 1, choice: "" }] },
          { actor });
        const prices = [].concat(def.tpCostPerRank ?? def.tpCost).join("/");
        return { value: def.id, name: def.name, label: `${def.name} (${prices} TP)`, blocked: problem };
      })
    });

    return {
      levels: Object.entries(LEVELS).map(([value, level]) => ({ value, label: level.label,
        chosen: value === sig.level })),
      foundations,
      profiles,
      superProfiles,
      secondProfiles,
      dramatic,
      multi,
      ultimate: isUltimate(sig.level),
      fromTransformation: sig.fromTransformation,
      freeTP: sig.freeTP,
      reading,
      chosenTexts,
      rows,
      groups: [group("Advantages", catalogue.advantages), group("Disadvantages", catalogue.disadvantages)],
      script: this.item.system.script,
      errors: compile(this.item.system.script, this.item.actor?.system).errors
    };
  }

  _getTabs() {
    const tabs = this.#tabSet;
    return Object.fromEntries(Object.entries(tabs).map(([key, tab]) => [key, {
      ...tab,
      cssClass: this.tabGroups[tab.group] === key ? "active" : ""
    }]));
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#wireFeatureSearch();
    // Its Options tab: kept on the Item as chosen, not submitted with the form (God Finisher's moves a Technique's mark, or makes one).
    for (const select of this.element.querySelectorAll("[data-maneuver-option]")) {
      select.addEventListener("change", event => {
        event.stopPropagation();
        // Drawn again after: God Finisher's changes another Item (its Technique), which redraws nothing here.
        if (this.isEditable) setManeuverOption(this.item, select.dataset.maneuverOption, select.value).then(() => this.render());
      });
    }
    // A feature's TP Cost written over, in its box: kept on the entry, not submitted with the form - blank, what it lists again.
    for (const input of this.element.querySelectorAll("[data-feature-tp]")) {
      input.addEventListener("change", event => {
        event.stopPropagation();
        const index = Number(input.dataset.featureTp);
        const written = String(input.value ?? "").trim();
        const tpCost = (written === "") || !Number.isFinite(Number(written)) ? null : Math.trunc(Number(written));
        const features = signatureOf(this.item).features.map((each, at) => (at === index) ? { ...each, tpCost } : each);
        this.item.update(this.#withFeatures(features));
      });
    }
    // An Advancement's TP Cost Change, written on its card: kept on the entry, not submitted with the form.
    for (const input of this.element.querySelectorAll("[data-advancement-change]")) {
      input.addEventListener("change", event => {
        event.stopPropagation();
        const entries = this.item.system.unique?.advancements ?? [];
        const change = Math.trunc(Number(input.value) || 0);
        this.item.update({ "system.unique.advancements": entries.map(each =>
          (each.id === input.dataset.advancementChange) ? { ...each, tpChange: change } : each) });
      });
    }
  }

  static _onChangeTab(event, target) {
    const { tab, group } = target.dataset;
    this.tabGroups[group] = tab;
    this.changeTab(tab, group, { event, navElement: target, force: true });
  }

  /**
   * Mark this Maneuver as one of the character's Signature Techniques, or unmark it.
   *
   * The tag rather than a field of its own: "any Maneuver tagged signature" is how the
   * rulebook writes the rules that care, and a second place to say the same thing is a
   * second place for it to be wrong. A checkbox cannot post one entry of a list, so it
   * is toggled here instead of submitted.
   */
  // --- The Adv & Disadv tab ---------------------------------------------------------------------

  /** An update that changes the features, with the Effects they write. */
  #withFeatures(features) {
    const sig = signatureOf(this.item);
    return {
      // One an effect gives (Favored Technique's) is read on the build, never written with it.
      "system.signature.features": features.filter(entry => !entry.given).map(({ given, ...entry }) => entry),
      "system.script": composeTechniqueEffects({ ...sig, features }, this.item.system.script ?? "")
    };
  }

  /** The Add search, the way the Apparel sheet's Add Quality search works. */
  #wireFeatureSearch() {
    const input = this.element.querySelector("[data-feature-search]");
    wireNameSearch(input, this.element.querySelector("[data-feature-list]"), { onSubmit: event =>
      (this.#unique ? DBUManeuverSheet._onAddUniqueFeature : DBUManeuverSheet._onAddFeature).call(this, event, input) });
  }

  /** Which feature the search means: the one picked, or the first whose name starts so. */
  #pickedFeature() {
    return pickedName(this.element.querySelector("[data-feature-search]"), this.element.querySelector("[data-feature-list]"));
  }

  /**
   * Add a feature. One whose Requirement is not met is warned about and added anyway, the way an
   * Apparel's Quality over its Slots is: the Requirement is shown on its row until it is met.
   * One that makes a choice - Widespread's shape, Condition's Condition - asks for it now.
   */
  static async _onAddFeature(event, target) {
    if (!this.isEditable) return;
    const pick = this.#pickedFeature();
    if (!pick) return this.element.querySelector("[data-feature-search]")?.focus();
    const def = featureDef(pick);
    if (!def) return;
    const sig = signatureOf(this.item);
    if (sig.features.some(entry => entry.id === pick)) return;
    const choice = def.choose ? await this.#askChoice(def, 1, sig) : "";
    if (choice === null) return;
    const features = [...sig.features, { id: pick, ranks: 1, choice }];
    const problem = featureProblem(pick, { ...sig, features }, { actor: this.item.actor ?? null });
    if (problem) ui.notifications.warn(`${def.name}: ${problem}`);
    return this.item.update(this.#withFeatures(features));
  }

  static async _onRemoveFeature(event, target) {
    if (!this.isEditable) return;
    const index = Number(target.dataset.index);
    const features = signatureOf(this.item).features.filter((entry, at) => at !== index);
    return this.item.update(this.#withFeatures(features));
  }

  /** A rank up or down. Restricted - Weapon's second rank chooses a Weapon instead of a Category. */
  static async _onRankFeature(event, target) {
    if (!this.isEditable) return;
    const index = Number(target.dataset.index);
    const step = Number(target.dataset.step) || 0;
    const sig = signatureOf(this.item);
    const entry = sig.features[index];
    const def = featureDef(entry?.id);
    if (!entry || !def) return;
    const ranks = Math.max(1, Math.min(maxRanks(def), entry.ranks + step));
    if (ranks === entry.ranks) return;
    let choice = entry.choice;
    if ((def.choose === "weapon") && (ranks !== entry.ranks)) {
      choice = await this.#askChoice(def, ranks, sig);
      if (choice === null) return;
    }
    const features = sig.features.map((each, at) => (at === index) ? { ...each, ranks, choice } : each);
    return this.item.update(this.#withFeatures(features));
  }

  static async _onChooseFeature(event, target) {
    if (!this.isEditable) return;
    const index = Number(target.dataset.index);
    const sig = signatureOf(this.item);
    const entry = sig.features[index];
    const def = featureDef(entry?.id);
    if (!def?.choose) return;
    const choice = await this.#askChoice(def, entry.ranks, sig);
    if (choice === null) return;
    const features = sig.features.map((each, at) => (at === index) ? { ...each, choice } : each);
    return this.item.update(this.#withFeatures(features));
  }

  /** Re-sync: the Effects rebuilt from the features alone - what was changed or added is lost. */
  static async _onResyncTechnique() {
    if (!this.isEditable) return;
    const sure = await foundry.applications.api.DialogV2.confirm({
      classes: ["dbu-dialog"],
      window: { title: "Re-sync Effects" },
      content: "<p>All of this Technique's Effects are replaced by what its Advantages and "
        + "Disadvantages write. Anything you changed or added is lost.</p>",
      rejectClose: false
    });
    if (!sure) return;
    return this.item.update({ "system.script": composeTechniqueEffects(signatureOf(this.item), "") });
  }

  /** What a feature may choose, as [value, label] pairs. */
  #choiceOptions(def, ranks, sig) {
    // The one list, shared with what a Technique is given for a single use (Earthling-Raised's).
    return featureChoiceOptions(def, { ranks, sig, actor: this.item.actor });
  }

  /** Ask for a feature's choice. Null when it was cancelled. */
  async #askChoice(def, ranks, sig) {
    if (def.choose === "text") {
      const typed = await foundry.applications.api.DialogV2.prompt({
        classes: ["dbu-dialog"],
        window: { title: def.name },
        content: `<p>${Handlebars.escapeExpression(def.summary ?? "")}</p>
          <input type="text" name="choice" autofocus/>`,
        ok: { label: "Choose", callback: (e, button) => button.form.elements.choice.value },
        rejectClose: false
      });
      return (typeof typed === "string") ? typed.trim() : null;
    }
    const options = this.#choiceOptions(def, ranks, sig);
    if (!options.length) {
      ui.notifications.warn(`${def.name}: nothing to choose from yet.`);
      return "";
    }
    const chosen = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"],
      window: { title: def.name },
      content: "",
      buttons: [
        ...options.map(([value, label]) => ({ action: value, label })),
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    return options.some(([value]) => value === chosen) ? chosen : null;
  }

  /**
   * Keep the build consistent as it is changed on Sig Creation: a Profile that is not of the
   * Foundation chosen is cleared, a Super Profile only stays on a Dramatic Finisher, and a
   * Technique that has a Profile is an Attacking Maneuver tagged `signature`.
   */
  async _processSubmitData(event, form, submitData, options) {
    const sent = foundry.utils.getProperty(submitData, "system.signature");
    if (sent && this.#technique) {
      const now = { ...signatureOf(this.item), ...sent };
      if (now.profile && now.foundation && !(PROFILES[now.profile]?.foundations ?? []).includes(now.foundation)) {
        foundry.utils.setProperty(submitData, "system.signature.profile", "");
      }
      if ((now.level !== "dramatic") && !this.item.getFlag?.("dbu-ttrpg", "fusedTechnique")) {
        foundry.utils.setProperty(submitData, "system.signature.superProfile", "");
        foundry.utils.setProperty(submitData, "system.signature.secondProfile", "");
      }
      if (now.superProfile !== "multi-profile") {
        foundry.utils.setProperty(submitData, "system.signature.secondProfile", "");
      }
      foundry.utils.setProperty(submitData, "system.attacking", true);
    }
    return super._processSubmitData(event, form, submitData, options);
  }

  static async _onEditImage(event, target) {
    if (!this.isEditable) return;
    const attr = target.dataset.edit;
    const picker = new foundry.applications.apps.FilePicker.implementation({
      current: foundry.utils.getProperty(this.document, attr),
      type: "image",
      callback: path => this.document.update({ [attr]: path }),
      top: this.position.top + 40,
      left: this.position.left + 10
    });
    return picker.browse();
  }
}
