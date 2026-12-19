const { ItemSheetV2 } = foundry.applications.sheets;
const { HandlebarsApplicationMixin } = foundry.applications.api;

import { compile } from "../effects/parser.mjs";
import { describeFor } from "../effects/debug.mjs";
import { htmlWords as htmlWordsOf } from "../racial.mjs";

/**
 * Sheet for a Talent Item.
 *
 * Its passives are editable as rows, so a Talent that reuses an existing rule can be
 * built here without touching any code.
 */
export default class DBUTalentSheet extends HandlebarsApplicationMixin(ItemSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["dbu-ttrpg", "talent"],
    position: { width: 520, height: 460 },
    window: { resizable: true },
    actions: {
      dbuChangeTab: DBUTalentSheet._onChangeTab,
      editImage: DBUTalentSheet._onEditImage
    },
    form: { submitOnChange: true }
  };

  static PARTS = {
    header: { template: "systems/dbu-ttrpg/templates/parts/talent-header.hbs" },
    tabs: { template: "systems/dbu-ttrpg/templates/parts/sheet-tabs.hbs" },
    description: {
      template: "systems/dbu-ttrpg/templates/parts/talent-description.hbs",
      scrollable: [""]
    },
    // A Racial Trait's Options, between its Description and its Passives (the user's) - a Talent has none.
    options: { template: "systems/dbu-ttrpg/templates/parts/talent-options.hbs", scrollable: [""] },
    passives: { template: "systems/dbu-ttrpg/templates/parts/talent-passives.hbs", scrollable: [""] }
  };

  tabGroups = { primary: "description" };

  /** What its Description editor opened on - a submit carrying it unchanged leaves the stored description be. */
  #shownDescription = "";

  /**
   * The sheet submits on any change (an Option's dropdown, a choice): its Description editor's copy of the printed text with it, which -
   * stored - would stand in for that text after the text changes (an Option chosen). Saved only where it was rewritten.
   */
  _processFormData(event, form, formData) {
    const data = super._processFormData(event, form, formData);
    const written = foundry.utils.getProperty(data, "system.description");
    if (written === undefined) return data;
    if (htmlWordsOf(written) === htmlWordsOf(this.#shownDescription)) {
      if (data.system && typeof data.system === "object") delete data.system.description;
      delete data["system.description"];
      return data;
    }
    // Rewritten - or emptied, its printed text back (racial.mjs traitRewritten).
    foundry.utils.setProperty(data, "flags.dbu-ttrpg.descriptionRewritten", Boolean(htmlWordsOf(written)));
    return data;
  }

  static TABS = {
    description: { id: "description", group: "primary", label: "Description" },
    options: { id: "options", group: "primary", label: "Options" },
    passives: { id: "passives", group: "primary", label: "Passives" }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.item = this.item;
    context.system = this.item.system;
    // formInput needs the field itself to know what editor to build.
    context.fields = this.item.system.schema.fields;
    // One editor, opened on what its row unfolds to (the user's, 2026-12-15: as a Maneuver's): what they rewrote it as, else its printed
    // text. Saved changed, it is what the row shows; emptied, the printed text again (racial.mjs traitRewritten).
    const { racialTraitLines, traitRewritten, traitTextHtml } = await import("../racial.mjs");
    context.descriptionValue = traitRewritten(this.item) || traitTextHtml(this.item) || String(this.item.system.description ?? "");
    this.#shownDescription = context.descriptionValue;
    context.enrichedDescription = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
      context.descriptionValue,
      { relativeTo: this.item }
    );
    context.tabs = this._getTabs();
    // Its Addendum box, folded under the editor - the rest of its text is in it.
    context.textLines = racialTraitLines(this.item).filter(line => line.addendum);
    // A Talent: its Category - the one it says, or its name's - and a Racial Talent's race.
    if (this.item.type === "talent") {
      const { RACIAL_TALENT_GROUPS, TALENT_CATEGORIES, talentCategoryOf } = await import("../talent-categories.mjs");
      const now = talentCategoryOf(this.item);
      context.talentCategories = [{ value: "", label: "-", selected: !now },
        ...TALENT_CATEGORIES.map(category => ({ value: category.id, label: category.label, selected: category.id === now?.id }))];
      context.talentRaces = (now?.id === "racial") ? [{ value: "", label: "-", selected: !now.race },
        ...RACIAL_TALENT_GROUPS.map(group => ({ value: group.race, label: group.label, selected: group.race === now.race }))] : null;
    }
    // A Racial Trait: its race and what the rules call it in place of Prerequisites, and what was chosen for it.
    if (this.item.type === "racial") {
      const { chosenOptions, factorSummary, optionGroupsOf, ordinal, racialOptionOf, racialOptionsOf, racialTraitKind,
        racialTraitRace } = await import("../racial.mjs");
      const { getTrait, printedLines } = await import("../effects/traits.mjs");
      const file = getTrait(this.item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
      const current = racialOptionOf(this.item);
      // An Option that asks for a Transformation had (`needsTransformation:` - Blue Saiyan (4)'s "You can only pick an effect if you have
      // access to the Transformation listed in brackets after its name"): said beside its name where it is not, never refused.
      const { transformationFile } = await import("../transformations.mjs");
      const lacking = option => {
        const id = String(option?.needsTransformation ?? "").trim();
        if (!id || !this.item.actor) return "";
        // A Variant of it too: "their name counts as that Transformation's name for any effects and prerequisites".
        const held = Array.from(this.item.actor.items ?? []).some(each => (each.type === "transformation")
          && ((each.system?.transformationId === id) || (String(transformationFile(each.system?.transformationId)?.variantOf ?? "") === id)));
        return held ? "" : ` - no ${transformationFile(id)?.name ?? id}`;
      };
      // Its Options, where it has an Option effect - the one chosen picked, and the rest there to change to.
      const options = racialOptionsOf(this.item.flags?.["dbu-ttrpg"]?.sourceId ?? "")
        .map(option => ({ value: option.id, label: `${option.name}${lacking(option)}`, selected: option.id === current }));
      context.racial = {
        race: racialTraitRace(this.item.system.race, this.item.system.subrace, this.item.system.factor),
        // A Factor Trait's: what its Racial Factor asks for, shown and never enforced.
        tip: this.item.system.factor ? factorSummary(this.item.system.factor) : "Racial Trait",
        kind: racialTraitKind(this.item.system),
        chosen: (this.item.system.chosen ?? []).filter(entry => entry.key !== "option").map(entry => entry.label)
          .filter(Boolean).join(" \u00b7 "),
        options: options.length ? options : null,
        // Each Option effect, a dropdown for each chosen - Technological Being's (2) one and (3) two - each changing the one
        // it shows.
        optionGroups: file ? optionGroupsOf(file).map(group => {
          const mine = chosenOptions(this.item).map(each => each.id).filter(id => group.options.some(each => each.id === id));
          // As many as were chosen - Dynamic Hype's three.
        return { label: `${ordinal(group.effect)} effect`, selects: Array.from({ length: Math.max(group.count, mine.length) }, (each, index) => ({
            replacing: mine[index] ?? "",
            options: group.options.map(option => ({ value: option.id, label: `${option.name}${lacking(option)}`, selected: option.id === mine[index] }))
          })) };
        }) : [],
        // Which printed effect asks for it - "3rd effect" (the user's).
        optionLabel: Number(file?.optionEffect) ? `${ordinal(Number(file.optionEffect))} effect` : "Option",
        // Its Addendum, as written - for whoever is choosing to read before they choose.
        addendum: String(file?.addendum ?? "").trim()
          ? printedLines(String(file.addendum)).map(line => ({ text: line, bullet: /^[*\u2022]/.test(line), gap: !line }))
          : null,
        addendumTitle: String(file?.addendumTitle ?? "Addendum"),
        // Where it is shown: beside the Options it is for, where the Trait has any - Saiyan Heritage's; folded on its
        // Description otherwise - Demons of the Makyo Star's (the user's).
        addendumOnDescription: Boolean(String(file?.addendum ?? "").trim()) && !(file && optionGroupsOf(file).length),
        // A tail it may lose: kept on the character, the Tailed Option's `tailed`.
        tail: file?.tail === true,
        tailLost: Boolean(this.item.actor?.getFlag?.("dbu-ttrpg", "tailLost"))
      };
    }

    // Its own choices - Practiced's Skills, Elementalist's Profile - changeable on the Options tab, a Talent's and a Racial
    // Trait's alike (the user's); and a Talent's Options, where its file has an Option effect.
    const { choiceRowsOf, defaultCostumeRow, wildCardsRow } = await import("../racial.mjs");
    context.choices = await choiceRowsOf(this.item);
    // Whimsical Majin's Wild Cards: one box, its window - as the Majins' Secondary Racial Traits are picked (the user's, 2026-12-12).
    context.wildCards = wildCardsRow(this.item);
    // Majin Style's Default Costume: which Apparel of the character's it is, changeable (the user's, 2026-12-12).
    context.defaultCostume = defaultCostumeRow(this.item);
    // Its Transformation's choices, made here (`choicesOn` - Monstrous Ascension's for Monster Form; the user's, 2026-12-13).
    if (this.item.system?.transformation) {
      const { choicesOwnerOf, rowChoicesOf, groupPlanOf } = await import("../transformations.mjs");
      // Its Transformation's group's Traits, picked here (`picksGroup` - Master of Magic's Wizarding Traits; the user's, 2026-12-15): one
      // box, their names, its window - as the Wild Cards are picked.
      const plan = groupPlanOf(this.item);
      context.groupPick = plan ? { label: plan.group.label, choose: plan.choose, left: Math.max(0, plan.choose - plan.picked.length),
        names: plan.picked.map(id => plan.pool.find(file => file.id === id)?.name ?? id).join(", ") } : null;
      const owner = choicesOwnerOf(this.item);
      context.rowChoices = owner ? rowChoicesOf(owner).map(choice => ({ key: choice.key, label: choice.label, current: choice.chosen,
        options: choice.options.map(option => ({ ...option, selected: option.value === choice.chosen })) })) : [];
    }
    if (this.item.type === "talent") {
      const { chosenOptions, optionGroupsOf, ordinal } = await import("../racial.mjs");
      const { getTrait } = await import("../effects/traits.mjs");
      const file = getTrait(this.item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
      context.racial = { optionGroups: file ? optionGroupsOf(file).map(group => {
        const mine = chosenOptions(this.item).map(each => each.id).filter(id => group.options.some(each => each.id === id));
        // As many as were chosen - Dynamic Hype's three.
        return { label: `${ordinal(group.effect)} effect`, selects: Array.from({ length: Math.max(group.count, mine.length) }, (each, index) => ({
          replacing: mine[index] ?? "",
          options: group.options.map(option => ({ value: option.id, label: option.name, selected: option.id === mine[index] }))
        })) };
      }) : [] };
      // Dynamic Hype's "only one of these effects at any one time": which is in use.
      const flags = this.item.flags?.["dbu-ttrpg"] ?? {};
      context.inUse = (flags.oneAtATime || flags.primaryOption) ? chosenOptions(this.item)
        .map(option => ({ value: option.id, label: option.name, selected: option.id === flags.primaryOption })) : null;
    }

    // Compiled every time the sheet is drawn, so a mistake is reported as it is made.
    // The character is passed in when there is one, which is what lets a slot name be
    // checked against the Skills and Attributes that actually exist.
    const owner = this.item.actor;
    const { program, errors } = compile(this.item.system.script, owner?.system);
    context.errors = errors;
    context.actorName = owner?.name ?? "";
    context.resolved = (owner && !errors.length) ? describeFor(program, owner) : [];

    return context;
  }

  /** A Racial Trait's Option changed from its dropdown: its script, choice and what it gives changed with it. */
  _onRender(context, options) {
    super._onRender?.(context, options);
    // A tail lost, or regrown: on the character, what Tailed asks.
    this.element.querySelector("input[data-tail-lost]")?.addEventListener("change", async event => {
      event.stopPropagation();
      await this.item.actor?.setFlag("dbu-ttrpg", "tailLost", event.target.checked);
    });
    // A choice of its own changed: its script written again with it.
    for (const select of this.element.querySelectorAll("select[data-choice]")) {
      select.addEventListener("change", async event => {
        event.stopPropagation();
        const { changeChoice } = await import("../racial.mjs");
        // A numbered choice, or the Talent a `grantsTalentChoiceFrom` gave ("talent").
        const which = Number(event.target.dataset.choice) || event.target.dataset.choice;
        const changed = await changeChoice(this.item, which, event.target.value);
        if (!changed) this.render();
      });
    }
    // An Other Trait grant's box (Monstrous Ascension's Monstrous and Bestial Trait): its window over this sheet, set as it closes.
    for (const button of this.element.querySelectorAll("button[data-grant-pick]")) {
      button.addEventListener("click", async event => {
        event.preventDefault();
        event.stopPropagation();
        const { otherGrantWindow } = await import("../racial.mjs");
        if (await otherGrantWindow(this.item, button.dataset.grantPick, this.element)) this.render();
      });
    }
    // Its Transformation's group's box (Master of Magic's Wizarding Traits): its window over this sheet, set as it closes.
    this.element.querySelector("button[data-group-pick]")?.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      const { groupPlanOf, setGroupPicks } = await import("../transformations.mjs");
      const { traitPickWindow } = await import("../racial.mjs");
      const plan = groupPlanOf(this.item);
      if (!plan?.pool.length) return;
      const prerequisite = file => (/\(\d+\)-\[Prerequisite\]:\s*([^\n]*)/.exec(String(file.text ?? "")) ?? [])[1] ?? "";
      const picks = await traitPickWindow(this.element, { title: `${this.item.name} - ${plan.group.label}`, noun: plan.group.label,
        step: plan.group.label.replace(/s$/, ""), pool: plan.pool, picked: plan.picked, choose: plan.choose,
        noteOf: file => (prerequisite(file) ? `Prerequisite: ${prerequisite(file)}` : "") });
      if (picks && await setGroupPicks(this.item, picks)) this.render();
    });
    // The Wild Cards' box: their window over this sheet, what is picked set as it closes.
    this.element.querySelector("button[data-wild-cards]")?.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      const { wildCardsWindow } = await import("../racial.mjs");
      if (await wildCardsWindow(this.item, this.element)) this.render();
    });
    // One of its Transformation's choices made: set on the Transformation (transformations.mjs setRowChoice), what it gives with it.
    for (const select of this.element.querySelectorAll("select[data-row-choice]")) {
      select.addEventListener("change", async event => {
        event.stopPropagation();
        const { choicesOwnerOf, setRowChoice } = await import("../transformations.mjs");
        const owner = choicesOwnerOf(this.item);
        if (owner) await setRowChoice(owner, select.dataset.rowChoice, select.value);
        this.render();
      });
    }
    // The Default Costume picked: that Apparel marked, the one before unmarked - or a new one made.
    this.element.querySelector("select[data-default-costume]")?.addEventListener("change", async event => {
      event.stopPropagation();
      const { changeDefaultCostume } = await import("../racial.mjs");
      await changeDefaultCostume(this.item, event.target.value);
      this.render();
    });
    // The Option in use changed - Dynamic Hype's.
    for (const select of this.element.querySelectorAll("select[data-in-use]")) {
      select.addEventListener("change", async event => {
        event.stopPropagation();
        const value = event.target.value;
        const second = this.item.flags?.["dbu-ttrpg"]?.secondOption;
        await this.item.update({ "flags.dbu-ttrpg.primaryOption": value,
          ...((second === value) ? { "flags.dbu-ttrpg.secondOption": "" } : {}) });
      });
    }
    for (const select of this.element.querySelectorAll("select[data-racial-option]")) {
      select.addEventListener("change", async event => {
        event.stopPropagation();
        const { changeRacialOption } = await import("../racial.mjs");
        const changed = await changeRacialOption(this.item, event.target.value, event.target.dataset.replacing ?? "");
        if (!changed) this.render();
      });
    }
  }

  /** Build the tab configuration used by the shared tabs template. */
  _getTabs() {
    // The Options tab: a Racial Trait's and a Talent's (the user's) - shown on every one, empty where it has none.
    return Object.fromEntries(Object.entries(this.constructor.TABS)
      .filter(([key]) => (key !== "options") || ["racial", "talent"].includes(this.item.type)).map(([key, tab]) => [key, {
      ...tab,
      cssClass: this.tabGroups[tab.group] === key ? "active" : ""
    }]));
  }

  static _onChangeTab(event, target) {
    const { tab, group } = target.dataset;
    this.tabGroups[group] = tab;
    this.changeTab(tab, group, { event, navElement: target, force: true });
  }

  /** Handle clicking the icon to pick a new image. */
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
