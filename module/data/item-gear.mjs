const { fields } = foundry.data;

import { GEAR_TYPES } from "../gear.mjs";

/**
 * A piece of Gear, as an Item a character owns.
 *
 * A copy of a file in traits/gear/, made when the character gains it. The name and the
 * description are the player's to change; the rest says what the file said, so a renamed
 * Item is still the same Item to the rules.
 */
export default class DBUGearData extends foundry.abstract.TypeDataModel {

  /**
   * A built Item's Qualities were ids before each carried its Slots; read as the entry each
   * would have been, taking its least.
   */
  static migrateData(source) {
    const qualities = source?.crafted?.qualities;
    if (Array.isArray(qualities) && qualities.some(entry => typeof entry === "string")) {
      source.crafted.qualities = qualities.map(entry =>
        (typeof entry === "string") ? { id: entry, slots: 0 } : entry);
    }
    return super.migrateData(source);
  }

  static defineSchema() {
    return {
      /**
       * The file this Item came from. Kept so its entry can be read from the file while the
       * file exists, and so a rule that names an Item finds it whatever it was renamed to.
       */
      gearId: new fields.StringField({ required: true, blank: true, initial: "" }),

      /** Which of the four Item Types it is. */
      itemType: new fields.StringField({
        required: true, blank: false, initial: "basic", choices: Object.keys(GEAR_TYPES)
      }),

      /** [Tech], [Med], [Food] - the tags after its name. */
      tags: new fields.ArrayField(
        new fields.StringField({ required: true, blank: false }),
        { required: true, initial: () => [] }
      ),

      /** The Craft DC, as the entry writes it. */
      craftDC: new fields.StringField({ required: true, blank: true, initial: "" }),

      /** The player's own words for it. */
      description: new fields.HTMLField({ required: true, blank: true, initial: "" }),

      /** The rulebook's entry, as the file had it when this was given. */
      text: new fields.StringField({ required: true, blank: true, initial: "" }),

      source: new fields.StringField({ required: true, blank: true, initial: "" }),

      // --- An Item that records something from its maker and goes off - the Bomb ------------

      /** Which Attribute's Modifier it records when made, or blank for none. */
      records: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** The Modifier it recorded. Editable: the maker is not always the one holding it. */
      recorded: new fields.NumberField({ required: false, nullable: true, integer: true, initial: null }),

      /** The triggers it can be set to, and the one it is. */
      triggers: new fields.ArrayField(
        new fields.StringField({ required: true, blank: false }),
        { required: true, initial: () => [] }
      ),
      trigger: new fields.StringField({ required: true, blank: true, initial: "" }),

      /** What placing it costs, in Actions. */
      placeCost: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
      /** Whether it is out on the Battlefield, waiting to go off. */
      placed: new fields.BooleanField({ required: true, initial: false }),
      /** A Timed one's Combat Rounds still to pass. */
      countdown: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),

      /** The Basic Attack it makes when it goes off, if it goes off. */
      detonation: new fields.SchemaField({
        profile: new fields.StringField({ required: true, blank: true, initial: "" }),
        foundation: new fields.StringField({ required: true, blank: true, initial: "" }),
        autoHit: new fields.BooleanField({ required: true, initial: false })
      }),

      /** A Special Basic Item, which only the ARC hands out and nothing crafts. */
      special: new fields.BooleanField({ required: true, initial: false }),

      /** Tied to a Character, and which - the Teleport Remote - and whether it moves
       *  its holder to them or them to its holder. */
      assignsCharacter: new fields.BooleanField({ required: true, initial: false }),
      assigned: new fields.SchemaField({
        uuid: new fields.StringField({ required: true, blank: true, initial: "" }),
        name: new fields.StringField({ required: true, blank: true, initial: "" })
      }),
      teleports: new fields.BooleanField({ required: true, initial: false }),

      /** Put on somebody and locked there - the Ki-Sealing Handcuff - and the Key's pair. */
      lock: new fields.SchemaField({
        locks: new fields.BooleanField({ required: true, initial: false }),
        cost: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
        unlockCost: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
        skills: new fields.ArrayField(new fields.StringField({ blank: false })),
        against: new fields.StringField({ required: true, blank: true, initial: "" }),
        condition: new fields.StringField({ required: true, blank: true, initial: "" }),
        mark: new fields.StringField({ required: true, blank: true, initial: "" }),
        id: new fields.StringField({ required: true, blank: true, initial: "" }),
        gave: new fields.BooleanField({ required: true, initial: false })
      }),
      /** A Key: the lock it opens. */
      keyFor: new fields.StringField({ required: true, blank: true, initial: "" }),

      /** A State offered on entering another, until an edge of the turn, once - the
       *  Bloodstained Accessory - and whether that once is spent. */
      entersOn: new fields.SchemaField({
        from: new fields.StringField({ required: true, blank: true, initial: "" }),
        state: new fields.StringField({ required: true, blank: true, initial: "" }),
        edge: new fields.StringField({ required: true, blank: true, initial: "" }),
        spent: new fields.BooleanField({ required: true, initial: false })
      }),

      /** Built rather than picked from a list - an Apparel: which kind, its Category, its
       *  Craftsmanship Grade, the Size it was made for, and its Qualities by id. Any number
       *  of Qualities: over its Slots is said, not refused. */
      crafted: new fields.SchemaField({
        kind: new fields.StringField({ required: true, blank: true, initial: "" }),
        category: new fields.StringField({ required: true, blank: true, initial: "" }),
        // The Elemental Profile an Elemental Tool was made for: that Element Favored while it is wielded (maneuvers.mjs favoredElement).
        element: new fields.StringField({ required: true, blank: true, initial: "" }),
        grade: new fields.NumberField({ required: true, integer: true, min: 1, max: 5, initial: 1 }),
        size: new fields.StringField({ required: true, blank: true, initial: "" }),
        // Each Quality, and the Slots it was given where it takes a range - 0 for its least.
        qualities: new fields.ArrayField(new fields.SchemaField({
          id: new fields.StringField({ required: true, blank: false }),
          slots: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
          // What was chosen for it when it was added - Beautiful Attire's Skill.
          choice: new fields.StringField({ required: true, blank: true, initial: "" }),
          // Switched on by the player on the Item, for a Quality whose effect waits on
          // something the table keeps - Team Outfit's teammates.
          on: new fields.BooleanField({ required: true, initial: false }),
          // The name its owner gave it, for one that takes one - Dynamic.
          name: new fields.StringField({ required: true, blank: true, initial: "" }),
          // Taking no Quality Slot - "without occupying a Quality Slot", Combat Plating's Armed.
          // The player's to tick on the Item, ticked by what gives one so.
          free: new fields.BooleanField({ required: true, initial: false }),
          // Put on by its Natural Armor's Option - Combat Plating's Armed - and so taken off by
          // it as another Option is chosen, whatever was done to its Free since.
          granted: new fields.BooleanField({ required: true, initial: false })
        })),
        // Its own pseudo-code, which is what the piece does: its Category and Qualities write
        // their parts into it when chosen, and its owner may write anything else. Null for a
        // piece made before Items had Effects of their own - read as what its Category and
        // Qualities would write, and written down the first time its sheet is opened.
        effects: new fields.StringField({ required: false, nullable: true, blank: true,
          initial: null }),
        // Break Value lost, off the most it can be - so a Quality raising the most (Durable)
        // raises what is left with it. Broken at 0 left; repaired back to none lost.
        breakLost: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
        // A Weapon broken, its Life Points brought to 0 - repaired. Not written for a piece of
        // Apparel any more: destroyed is broken for it (the user's), its Break Value 0 (gear.mjs
        // brokenChanges) - an old mark still read as broken, and cleared as it is repaired.
        destroyed: new fields.BooleanField({ required: true, initial: false }),
        // A Weapon's Attack Type - "Physical/Energy/Magic" - and its Weapon Size.
        weaponType: new fields.StringField({ required: true, blank: true, initial: "" }),
        weaponSize: new fields.StringField({ required: true, blank: true, initial: "" }),
        // A Weapon's Life Points lost, off the most it can have - which moves with its
        // wielder's Power Level, so what is left moves with it.
        lifeLost: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
        // The Category a Flexible Weapon is using until the end of its wielder's turn, and the
        // Size a Variable one is being wielded at - blank for its own.
        activeCategory: new fields.StringField({ required: true, blank: true, initial: "" }),
        activeSize: new fields.StringField({ required: true, blank: true, initial: "" }),
        // A Weapon a Shifting Buddy became: its Life Points fixed at the Buddy Attribute, and the
        // Buddy it is, by its Item id - destroyed with it, and gone at the end of the Round.
        lifeFixed: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
        fromBuddy: new fields.StringField({ required: true, blank: true, initial: "" }),
        // A Weapon Poisoned with a Poison Vial's Drop, until the Combat Encounter ends.
        poisoned: new fields.BooleanField({ required: true, initial: false }),
        // A Weapon put away in a Sheath/Holster the character has, by that Accessory's id.
        sheathedIn: new fields.StringField({ required: true, blank: true, initial: "" }),
        // What drawing it or putting it away left for the next attack: Quick Draw's Strike on
        // the next Attacking Maneuver, the Sheath/Holster's on the next Armed Attack with it this
        // Combat Round (and which Round), Quick Draw's Wound on the next attack with it.
        drawn: new fields.SchemaField({
          quick: new fields.BooleanField({ required: true, initial: false }),
          sheath: new fields.BooleanField({ required: true, initial: false }),
          round: new fields.NumberField({ required: true, integer: true, initial: 0 }),
          sheathedWound: new fields.BooleanField({ required: true, initial: false })
        })
      }),

      /** Shrinks its wearer to a Size named outright - the Micro Band - and where they are. */
      shrink: new fields.SchemaField({
        to: new fields.ArrayField(new fields.StringField({ blank: false })),
        cost: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
        now: new fields.StringField({ required: true, blank: true, initial: "" })
      }),

      /** An Attribute that may stand in for the Damage Attribute, and on what attacks -
       *  the Hologram Projector's Personality, on a Signature Technique. */
      damageAttribute: new fields.SchemaField({
        attribute: new fields.StringField({ required: true, blank: true, initial: "" }),
        when: new fields.StringField({ required: true, blank: true, initial: "" })
      }),

      /** Made for one Character, and which - the Eyeglasses' Intended Character. */
      declaresIntended: new fields.BooleanField({ required: true, initial: false }),
      intended: new fields.SchemaField({
        uuid: new fields.StringField({ required: true, blank: true, initial: "" }),
        name: new fields.StringField({ required: true, blank: true, initial: "" })
      }),

      /**
       * A Buddy: whether it is Active, destroyed (kept, like a destroyed piece of Apparel), or
       * kept from being called until the Encounter ends - saved with a Karma Point, or dismissed
       * by an Annoyed Zen-O. And what was chosen for it when it was gained: its Original Buddy,
       * where it is a Greater one that says "Any"; an Assault Buddy's Profile and Foundation; a
       * Skill Buddy's Skill; a Ride Buddy's Flyin' or Dodgin'; a Signature Technique; a Spirit.
       * And what a Shifting Buddy became, and in which Combat Round.
       */
      buddy: new fields.SchemaField({
        active: new fields.BooleanField({ required: true, initial: false }),
        destroyed: new fields.BooleanField({ required: true, initial: false }),
        locked: new fields.BooleanField({ required: true, initial: false }),
        original: new fields.StringField({ required: true, blank: true, initial: "" }),
        profile: new fields.StringField({ required: true, blank: true, initial: "" }),
        foundation: new fields.StringField({ required: true, blank: true, initial: "" }),
        skill: new fields.StringField({ required: true, blank: true, initial: "" }),
        ride: new fields.StringField({ required: true, blank: true, initial: "" }),
        technique: new fields.StringField({ required: true, blank: true, initial: "" }),
        spiritUuid: new fields.StringField({ required: true, blank: true, initial: "" }),
        spiritName: new fields.StringField({ required: true, blank: true, initial: "" }),
        shiftedTo: new fields.StringField({ required: true, blank: true, initial: "" }),
        shiftRound: new fields.NumberField({ required: true, integer: true, initial: 0 }),
        shiftProfile: new fields.StringField({ required: true, blank: true, initial: "" })
      }),

      /** An Accessory or a piece of Apparel being worn, or a Weapon being wielded. Its effects
       *  apply only while it is. */
      equipped: new fields.BooleanField({ required: true, initial: false }),

      /** Integrated - part of the character: Active while `equipped`, Inactive otherwise (integrated.mjs). And the Apparel it
       *  is part of, an Armed piece's Weapon - possessed only while that piece is worn. */
      integrated: new fields.BooleanField({ required: true, initial: false }),
      integratedWith: new fields.StringField({ required: true, blank: true, initial: "" }),

      /** The Layer a piece of Apparel is worn on - top, middle or bottom - while it is. */
      layer: new fields.StringField({ required: true, blank: true, initial: "",
        choices: ["", "top", "middle", "bottom"] }),

      /** Portions of several kinds, how many of each are left, and what eating one does -
       *  the Medibugs - with the dice for how many are shared out. */
      portionsDice: new fields.StringField({ required: true, blank: true, initial: "" }),
      portions: new fields.ArrayField(
        new fields.SchemaField({
          key: new fields.StringField({ required: true, blank: false }),
          label: new fields.StringField({ required: true, blank: true, initial: "" }),
          count: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
          full: new fields.BooleanField({ required: true, initial: false }),
          dot: new fields.BooleanField({ required: true, initial: false }),
          removes: new fields.ArrayField(
            new fields.StringField({ required: true, blank: false }),
            { required: true, initial: () => [] }
          ),
          gains: new fields.StringField({ required: true, blank: true, initial: "" })
        }),
        { required: true, initial: () => [] }
      ),

      /** A Maneuver holding it gives access to, and what it changes about that Maneuver -
       *  the Energy-Suction Device's Power Drain. */
      grantsManeuver: new fields.StringField({ required: true, blank: true, initial: "" }),
      drainsAnywhere: new fields.BooleanField({ required: true, initial: false }),
      storesDrain: new fields.BooleanField({ required: true, initial: false }),
      paysAttacks: new fields.ArrayField(
        new fields.StringField({ required: true, blank: false }),
        { required: true, initial: () => [] }
      ),

      /** One of a set - a Dragon Ball: the sizes a set may be, this one's, which ball it
       *  is, and the least Actions gathering them all takes to use. */
      set: new fields.SchemaField({
        min: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        max: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        size: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        number: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        actionsMin: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
      }),

      /** The sizes it comes in, "Label=dice", and the one it is. */
      sizes: new fields.ArrayField(
        new fields.SchemaField({
          label: new fields.StringField({ required: true, blank: false }),
          dice: new fields.StringField({ required: true, blank: false })
        }),
        { required: true, initial: () => [] }
      ),
      size: new fields.StringField({ required: true, blank: true, initial: "" }),

      /** Full Life and Ki and every Combat Condition off but these - a Senzu Bean - and
       *  whether it may be fed to a Defeated character beside you. */
      restore: new fields.SchemaField({
        full: new fields.BooleanField({ required: true, initial: false }),
        keeps: new fields.ArrayField(
          new fields.StringField({ required: true, blank: false }),
          { required: true, initial: () => [] }
        ),
        feedsDefeated: new fields.BooleanField({ required: true, initial: false })
      }),

      /** Charges it is made with: the dice rolled for them, what they are called, and how
       *  many are left - the Poison Vial's 1d6 Poison Drops. */
      chargesDice: new fields.StringField({ required: true, blank: true, initial: "" }),
      chargesLabel: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** A charge spent for an effect only said on the card: its button, and what it says. */
      chargeUseLabel: new fields.StringField({ required: true, blank: true, initial: "" }),
      chargeUseNote: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** Charges made at so many per base Tier of its maker - the Jetpack's 30(bT) Ki - and
       *  the most it holds. */
      chargesPerBaseTier: new fields.NumberField({ required: true, integer: true, min: 0,
        initial: 0 }),
      chargesMax: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
      /** Its charges pay for the Movement Maneuver's Ki instead of the character's. */
      paysMovement: new fields.BooleanField({ required: true, initial: false }),
      charges: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),

      /** A mark it leaves on everyone in the area it bursts in, and until which edge of the
       *  thrower's next turn - the Smoke Bomb's Smoked. */
      areaMark: new fields.SchemaField({
        condition: new fields.StringField({ required: true, blank: true, initial: "" }),
        until: new fields.StringField({ required: true, blank: true, initial: "" })
      }),

      /** A scan, and the Skill Check at the Difficulty that hides from it - the Scout Scope. */
      scan: new fields.SchemaField({
        skill: new fields.StringField({ required: true, blank: true, initial: "" }),
        difficulty: new fields.StringField({ required: true, blank: true, initial: "" }),
        /** Only during a Combat Encounter - the Scouter. */
        combatOnly: new fields.BooleanField({ required: true, initial: false }),
        /** Hiding from it lasts only while the Holding Back stacks do - the Scout Scope. */
        holdingBack: new fields.BooleanField({ required: true, initial: true }),
        /** The Tier a Power Up nearby has to be at to destroy it; 0 for nothing does. */
        breaksAt: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 })
      }),
      /** The Craft DCs it may be made at, and the Tier that destroys it at each. */
      craftDCChoices: new fields.ArrayField(new fields.StringField({ blank: false })),
      breaksAt: new fields.ObjectField({ required: true, initial: () => ({}) }),

      /** The mark it gives whoever holds it lit, and whether it is - the Torch. */
      lightMark: new fields.StringField({ required: true, blank: true, initial: "" }),
      lit: new fields.BooleanField({ required: true, initial: false }),

      /** The files of the Items it can be connected to - the Remote Control's. */
      connects: new fields.ArrayField(
        new fields.StringField({ required: true, blank: false }),
        { required: true, initial: () => [] }
      ),
      /** The Item it is connected to, by its Item id, or blank. */
      connectedTo: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** The pair of what it is connected to, where that is a Collar. */
      connectedPair: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** Paired with whatever connects to it, and the pair - a Collar. */
      paired: new fields.BooleanField({ required: true, initial: false }),
      pairId: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** What setting it off does to its wearer - the Shock Collar. */
      shock: new fields.SchemaField({
        part: new fields.NumberField({ required: true, integer: true, min: 0, initial: 0 }),
        prone: new fields.BooleanField({ required: true, initial: false })
      }),

      /** Whether it is a Capsule, which holds one Basic Item. */
      capsule: new fields.BooleanField({ required: true, initial: false }),
      /** The Capsule this Item is inside, by its Item id, or blank. */
      storedIn: new fields.StringField({ required: true, blank: true, initial: "" }),

      /**
       * A Clash it makes against whoever it catches: the Saving Throw on both sides, the
       * Condition winning leaves, and whether it lasts to the start or the end of the
       * thrower's next turn.
       */
      clash: new fields.SchemaField({
        save: new fields.StringField({ required: true, blank: true, initial: "" }),
        /** Or "strike": a Strike Clash, answered with a Strike or a Dodge - the Taser. */
        roll: new fields.StringField({ required: true, blank: true, initial: "" }),
        /** "melee" where the one aimed at has to be within the user's Melee Range. */
        reach: new fields.StringField({ required: true, blank: true, initial: "" }),
        condition: new fields.StringField({ required: true, blank: true, initial: "" }),
        until: new fields.StringField({ required: true, blank: true, initial: "" }),
        /** A mark that keeps the Condition from being removed, on the same clock. */
        hold: new fields.StringField({ required: true, blank: true, initial: "" }),
        /** "recorded": the first Clash won takes the Recorded Ingenuity off their Life Points. */
        damage: new fields.StringField({ required: true, blank: true, initial: "" }),
        /** A second Clash, the Recorded Ingenuity against this Saving Throw, for the Condition. */
        second: new fields.StringField({ required: true, blank: true, initial: "" })
      }),

      /** Made at a higher Craft DC for a longer reach, and whether it was - the Taser. */
      upgrade: new fields.SchemaField({
        craftDC: new fields.StringField({ required: true, blank: true, initial: "" }),
        reach: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        chosen: new fields.BooleanField({ required: true, initial: false })
      }),

      /**
       * Thrown to catch someone - the Net: the Foundations its Strike may be made with, the
       * mark winning that Strike leaves, and the Condition winning the Might Clash after it.
       */
      snare: new fields.SchemaField({
        foundations: new fields.ArrayField(
          new fields.StringField({ required: true, blank: false }),
          { required: true, initial: () => [] }
        ),
        mark: new fields.StringField({ required: true, blank: true, initial: "" }),
        condition: new fields.StringField({ required: true, blank: true, initial: "" })
      }),

      /** The Conditions using it takes off - the Longevity Supplement's. */
      removes: new fields.ArrayField(
        new fields.StringField({ required: true, blank: false }),
        { required: true, initial: () => [] }
      ),
      /** The Life Points using it heals: dice, and the Tier they scale with - Medicine. */
      heal: new fields.SchemaField({
        dice: new fields.StringField({ required: true, blank: true, initial: "" }),
        scale: new fields.StringField({ required: true, blank: true, initial: "" }),
        /** Ki Points too, rolled for separately - the Snack. */
        ki: new fields.BooleanField({ required: true, initial: false }),
        /** All of them, to their maximum, with no roll - the Ensenji. */
        full: new fields.BooleanField({ required: true, initial: false })
      }),
      /** "You can only use this Basic Item once per Combat Encounter." */
      oncePerEncounter: new fields.BooleanField({ required: true, initial: false }),
      /** Used up when it is used. */
      consumed: new fields.BooleanField({ required: true, initial: false }),
      /**
       * Made by Magical Materialization: "destroyed at the end of a Combat Encounter, unless you spend a Karma
       * Point to preserve that Item". Marked, and the table's to act on (the user's ruling).
       */
      materialized: new fields.BooleanField({ required: true, initial: false }),
      /** What consuming it does that the system cannot, said on the card. */
      consumeNote: new fields.StringField({ required: true, blank: true, initial: "" }),
      /** A Blueprint's record: what Create made - "basic" and its file, or a Weapon's (and so on) name. */
      blueprint: new fields.SchemaField({
        kind: new fields.StringField({ required: true, blank: true, initial: "" }),
        id: new fields.StringField({ required: true, blank: true, initial: "" }),
        name: new fields.StringField({ required: true, blank: true, initial: "" }),
        difficulty: new fields.StringField({ required: true, blank: true, initial: "" })
      }),
      /** A Saving Throw on consuming it, against its DC plus so much per base Tier - Ultra Divine Water. */
      gamble: new fields.SchemaField({
        save: new fields.StringField({ required: true, blank: true, initial: "" }),
        dc: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 }),
        perTier: new fields.NumberField({ required: true, integer: true, initial: 0, min: 0 })
      }),
      /** Its Details, as its entry lists them: "technology", "consumable", "device"... */
      details: new fields.ArrayField(new fields.StringField({ required: true, blank: false }), { initial: () => [] }),

      /** What it does to whoever moves through it, once it is on the ground - Caltrops. */
      hazard: new fields.SchemaField({
        dice: new fields.StringField({ required: true, blank: true, initial: "" }),
        scale: new fields.StringField({ required: true, blank: true, initial: "" }),
        sparesAirborne: new fields.BooleanField({ required: true, initial: false })
      })
    };
  }
}
