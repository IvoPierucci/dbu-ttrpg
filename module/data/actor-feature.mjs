import { featureReading } from "../feature-tokens.mjs";

const fields = foundry.data.fields;

/**
 * A Feature (Battlefields, Battle Terrain; the user's, 2026-12-15): "the buildings, plateaus, and unfortunately unattended trucks that
 * litter the battlefield". An Actor type of its own so it has a sheet - but only one Actor, "Feature", in the Features folder: every
 * Feature on a map is an unlinked token of it, its own Hardness, Life Points and Feature Qualities kept on that token (feature-tokens.mjs),
 * so a Combat that makes a dozen of them adds nothing to the Actors list.
 *
 * Kept: its material, Hardness Rank, Life Points spent, Feature Qualities, whether it is Floating, and who and what made it. Worked out:
 * its Hardness Rank with Glass, its Life Points' most, and the names a Character's carry where what reads a target reads it.
 */
export default class DBUFeatureData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    const int = (initial, min = 0, max) => new fields.NumberField({ required: true, integer: true, nullable: false, initial, min,
      ...(max !== undefined ? { max } : {}) });
    const text = () => new fields.StringField({ required: true, blank: true, initial: "" });
    return {
      material: text(),
      // "Features cannot have a Hardness value of 0, but the Squares themselves can" - 0 is kept, and warned on the sheet: a Square
      // lifted by Terrain Lift is "a Feature of the same Hardness Rank".
      rank: int(1, 0, 5),
      life: new fields.SchemaField({ value: int(1) }),
      // Life Points over its Hardness Rank - World Forging's reinforcement.
      extraLife: int(0),
      // Feature Qualities, by key (features.mjs FEATURE_QUALITIES).
      qualities: new fields.ArrayField(new fields.StringField({ required: true, blank: false })),
      // "This Feature can exist in a High Environment even if it has no Feature on the rank of High Environment below it."
      floating: new fields.BooleanField({ required: true, initial: false }),
      // Who made it (an Actor's uuid), with what, and in which Combat Encounter - for the button that clears a Combat's Features.
      creator: text(),
      source: text(),
      encounter: text(),
      // The chat card that made it - World Forging's reinforcement reaches the Features of its card.
      card: text(),
      // Terrain Lift: who holds it now.
      carriedBy: text(),
      description: new fields.HTMLField({ required: true, blank: true, initial: "" })
    };
  }

  prepareDerivedData() {
    const reading = featureReading(this);
    this.reading = reading;
    this.hardnessRank = reading.rank;
    this.life.max = reading.lifeMax;
    this.destroyed = (Number(this.life.value) || 0) <= 0;
    // No Character: nothing that reads a token's actor finds anything of one, rather than failing.
    this.effects = { slots: {}, parts: {}, programs: [] };
    this.conditions = {};
    this.defeated = false;
    this.dice = { extra: { formula: "" }, critical: { formula: "" } };
    this.rollModifiers = {};
    this.threshold = { key: "healthy", penalty: 0 };
    this.actions = { counter: 0, counterLeft: 0, standard: 0 };
    this.states = {};
    this.battlefield = {};
    this.resources = {};
    this.timed = [];
    this.minion = false;
  }
}
