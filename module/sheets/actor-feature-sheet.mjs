const { ActorSheetV2 } = foundry.applications.sheets;
const { HandlebarsApplicationMixin } = foundry.applications.api;

import { COLLISION_DAMAGE, FEATURE_QUALITIES, HARDNESS_RANKS } from "../features.mjs";
import { featureReading } from "../feature-tokens.mjs";

/**
 * A Feature's sheet (the user's, 2026-12-15): one page, no tabs. Its name and picture; its material and Hardness Rank; its Life Points;
 * its Feature Qualities, each with its own text on hover; Floating; who made it. Then what the rules say a Feature is, to look up.
 */
export default class DBUFeatureSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["dbu-ttrpg", "feature"],
    position: { width: 480, height: 620 },
    window: { resizable: true },
    actions: {
      editImage: DBUFeatureSheet._onEditImage,
      toggleQuality: DBUFeatureSheet._onToggleQuality
    },
    form: { submitOnChange: true }
  };

  static PARTS = {
    sheet: { template: "systems/dbu-ttrpg/templates/parts/feature-sheet.hbs", scrollable: [""] }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const system = actor.system;
    const reading = system.reading ?? featureReading(system);
    context.actor = actor;
    context.system = system;
    context.reading = reading;
    context.editable = this.isEditable;
    context.isBase = Boolean(actor.getFlag("dbu-ttrpg", "featureBase")) && !actor.isToken;
    context.lifePercent = reading.lifeMax ? Math.min(100, Math.max(0, Math.round((system.life.value / reading.lifeMax) * 100))) : 0;
    context.ranks = HARDNESS_RANKS.map(entry => ({ value: entry.rank, label: `${entry.rank} - ${entry.material}`, tip: entry.text,
      selected: entry.rank === reading.baseRank }));
    context.qualities = FEATURE_QUALITIES.map(quality => ({ key: quality.key, name: quality.name, text: quality.text,
      on: reading.qualities.includes(quality.key) }));
    const creator = system.creator ? fromUuidSync(system.creator, { strict: false }) : null;
    context.creator = creator?.name ?? (system.creator ? "(not found)" : "");
    context.collision = COLLISION_DAMAGE;
    return context;
  }

  /**
   * A Feature whose Life Points were full stays full as its Hardness Rank or Qualities change - a Feature is made whole; one already hit
   * keeps what it has left.
   */
  _prepareSubmitData(event, form, formData, updateData) {
    const data = super._prepareSubmitData(event, form, formData, updateData);
    return this.#keepFull(data);
  }

  #keepFull(data) {
    const system = this.actor.system;
    const wasFull = (Number(system.life.value) || 0) >= (system.reading?.lifeMax ?? 0);
    const next = { ...system.toObject(), ...(foundry.utils.expandObject(data).system ?? {}) };
    const touched = ["rank", "qualities", "extraLife"].some(key => foundry.utils.hasProperty(foundry.utils.expandObject(data), `system.${key}`));
    if (wasFull && touched && !foundry.utils.hasProperty(foundry.utils.expandObject(data), "system.life.value")) {
      foundry.utils.setProperty(data, "system.life.value", featureReading(next).lifeMax);
    }
    return data;
  }

  static async _onEditImage(event, target) {
    const picker = new foundry.applications.apps.FilePicker.implementation({ type: "image", current: this.actor.img,
      callback: path => this.actor.update({ img: path }) });
    return picker.browse();
  }

  /** A Feature Quality ticked or not - by the ARC's hand, so Glass and Metallic take nothing else off ("applied through an effect"). */
  static async _onToggleQuality(event, target) {
    const key = target.dataset.key;
    const held = new Set(this.actor.system.qualities ?? []);
    if (held.has(key)) held.delete(key);
    else held.add(key);
    return this.actor.update(this.#keepFull({ system: { qualities: [...held] } }));
  }
}
