import DBUCharacterData from "./data/actor-character.mjs";
import { isCharacter, isMinion } from "./actor-types.mjs";
import { initiativeOrder, masterOf, minionsOf } from "./allies.mjs";
import DBUCharacterSheet from "./sheets/actor-character-sheet.mjs";
import DBUVehicleData from "./data/actor-vehicle.mjs";
import DBUVehicleSheet from "./sheets/actor-vehicle-sheet.mjs";
import DBUFeatureData from "./data/actor-feature.mjs";
import DBUFeatureSheet from "./sheets/actor-feature-sheet.mjs";
import { registerFeatureHooks } from "./feature-tokens.mjs";
import { registerVehicleHooks } from "./vehicles.mjs";
import { registerTokenSizeHooks } from "./token-size.mjs";
import { registerAlwaysStateHooks } from "./always-states.mjs";
import DBUTalentData from "./data/item-talent.mjs";
import DBURacialData from "./data/item-racial.mjs";
import { registerRacialHooks } from "./racial.mjs";
import { registerAspectHooks, registerTransformationHooks } from "./transformations.mjs";
import { registerIntegratedHooks } from "./integrated.mjs";
import { registerNaturalArmorHooks } from "./natural-armor.mjs";
import { registerAssimilationHooks } from "./assimilation.mjs";
import { registerKiFusionHooks } from "./fusion-of-ki.mjs";
import { registerTokenMarks } from "./token-marks.mjs";
import DBUTalentSheet from "./sheets/item-talent-sheet.mjs";
import DBUManeuverData from "./data/item-maneuver.mjs";
import DBUManeuverSheet from "./sheets/item-maneuver-sheet.mjs";
import DBUGearData from "./data/item-gear.mjs";
import DBUTransformationData from "./data/item-transformation.mjs";
import DBUGearSheet from "./sheets/item-gear-sheet.mjs";
import { registerChatHooks, registerManeuverSocket } from "./chat.mjs";
import { registerDebugTools } from "./effects/debug.mjs";
import { forget, forgetAll } from "./effects/registry.mjs";
import { coreManeuverItems, oneModeAtATime, registerHotbarDrop, registerMacroApi } from "./use-maneuver.mjs";
import { loadRaces, racialAttributeIncrease, racialLifeModifier } from "./races.mjs";
import { loadManeuvers } from "./maneuvers.mjs";
import { contentLoading } from "./content-ready.mjs";
import { registerRaceTraitHooks, resetRaceTraits } from "./race-traits.mjs";
import { getTrait, loadTraits } from "./effects/traits.mjs";
import { shapesFavored } from "./favored.mjs";
import { payKiWithStamina } from "./adversary.mjs";
import { holdRegains, registerCombatHooks, registerBreathHooks, registerDefeatHooks, registerWornBreathHooks, registerRacialLifeHooks }
  from "./combat.mjs";
import { registerConditionHooks } from "./conditions.mjs";
import { registerPowerLossHooks } from "./durations.mjs";
import { registerZoneHooks } from "./zones.mjs";
import { registerBubbleHooks } from "./bubble.mjs";
import { registerZoneEffects, zoneEffectsAgain } from "./zone-effects.mjs";
import { levelLifePoints, registerOptionalRules } from "./optional-rules.mjs";
import { placesChanged } from "./gravity.mjs";
import { registerPlaces } from "./planets.mjs";

// A sheet that cannot be worked out is left half-made - no Wound, no dice - and everything after fails on it (the user's: a Respond
// that broke on a target's Defense). Said once, by name, with the error that stopped it, so it can be found.
{
  const prepare = DBUCharacterData.prototype.prepareDerivedData;
  const said = new Set();
  // The sheets being worked out right now, by their token's (or their own) uuid. Working one out reads the tokens on the scene -
  // Allies within reach - and asking an unlinked token for its actor while that very actor is still being made makes another,
  // whose working out asks again: "Maximum call stack size exceeded" on loading a scene (the user's, Sereh's token). The copy made
  // inside is left unworked - the one being made is the one kept.
  const preparing = new Set();
  DBUCharacterData.prototype.prepareDerivedData = function (...args) {
    const key = this.parent?.token?.uuid ?? this.parent?.uuid ?? null;
    if (key && preparing.has(key)) return;
    if (key) preparing.add(key);
    try {
      return prepare.apply(this, args);
    } catch (error) {
      const name = this.parent?.name ?? "A character";
      console.error(`DBU TTRPG | ${name}'s sheet could not be worked out`, error);
      const key = `${this.parent?.uuid ?? name}:${error?.message ?? error}`;
      if (!said.has(key) && globalThis.ui?.notifications) {
        said.add(key);
        ui.notifications.error(`DBU TTRPG | ${name}'s sheet could not be worked out - see the console (F12).`);
      }
      throw error;
    } finally {
      if (key) preparing.delete(key);
    }
  };
}

Hooks.once("init", () => {
  // Whether the characters' tokens were linked to their sheets once (the user's) - done by the active GM at ready, then never again.
  game.settings.register("dbu-ttrpg", "charactersLinked", { scope: "world", config: false, type: Boolean, default: false });
  // The race gives its Racial Traits now (race-traits.mjs): the characters made before had theirs taken off once (resetRaceTraits).
  game.settings.register("dbu-ttrpg", "raceTraitsReset", { scope: "world", config: false, type: Boolean, default: false });
  // The system version the world's characters' Talents and Racial Traits were last brought up to their files for (contentRefresh below).
  game.settings.register("dbu-ttrpg", "contentRefreshedFor", { scope: "world", config: false, type: String, default: "" });
  // The Optional Rules in play in this world (optional-rules.mjs): the GM's, every player sees them.
  registerOptionalRules();
  // The planets and the Dimensions of this world, and which everybody is in (planets.mjs): the GM's.
  registerPlaces(placesChanged);
  console.log("DBU TTRPG | Initializing system");

  // Register the character data model for the "character" Actor type
  CONFIG.Actor.dataModels.character = DBUCharacterData;
  // A Minion is a Character with its own rules (the rulebook's Minion Rules) - the same model, which reads its type.
  CONFIG.Actor.dataModels.minion = DBUCharacterData;
  // And an Adversary (the Adversaries page; adversary.mjs): the same model again, which reads its type.
  CONFIG.Actor.dataModels.adversary = DBUCharacterData;
  // And a Fusion (the Fusion page; fusion.mjs): the same model, which reads its type - no Progression, its Fused Characters' instead.
  CONFIG.Actor.dataModels.fusion = DBUCharacterData;
  // A Vehicle (the Vehicles page; vehicles.mjs): a model and a sheet of its own, nothing of a Character's in it (the user's).
  CONFIG.Actor.dataModels.vehicle = DBUVehicleData;
  // A Feature (Battlefields, Battle Terrain; feature-tokens.mjs): one Actor, every Feature on a map an unlinked token of it (the user's).
  CONFIG.Actor.dataModels.feature = DBUFeatureData;

  // "Their place in Initiative is directly after their Master, in the order among Initiative, of their Initiative Value."
  CONFIG.Combat.documentClass = class DBUCombat extends CONFIG.Combat.documentClass {
    _sortCombatants(a, b) {
      return initiativeOrder(a, b);
    }
  };
  CONFIG.Item.dataModels.talent = DBUTalentData;
  CONFIG.Item.dataModels.racial = DBURacialData;
  CONFIG.Item.dataModels.maneuver = DBUManeuverData;
  CONFIG.Item.dataModels.gear = DBUGearData;
  // A Transformation a character has (transformations.mjs): read on the Transformations tab, never opened on a sheet of its own.
  CONFIG.Item.dataModels.transformation = DBUTransformationData;

  // Initiative. Without this, Foundry has no formula to roll at all, and the button in
  // the Combat Tracker does nothing - which is exactly how it behaved.
  //
  // `@initiativeBonus` reads off the prepared character: Actor#getRollData returns
  // `system`, so the derived value is what the formula sees, effects included.
  //
  // Initiative Advantage is deliberately not in here. There is a Slot for it and a rule
  // behind it, but not one written down in this system yet, and guessing at how it
  // breaks a tie would put a rule in the game that is not in the book.
  // A Botch's or a Critical's window, asked of the player whose character it is, wherever the roll is made.
  CONFIG.queries["dbu-ttrpg.outcomeTriggers"] = async ({ actorUuid, kind, context }) => {
    const { showOutcomeWindow } = await import("./chat.mjs");
    return showOutcomeWindow(fromUuidSync(actorUuid), kind, context ?? {});
  };

  // A sheet opened for the player whose character it is - Inherited Creativity's Technique, made on the GM's client.
  CONFIG.queries["dbu-ttrpg.openSheet"] = async ({ uuid, note }) => {
    if (note) ui.notifications.info(note);
    return fromUuidSync(uuid)?.sheet?.render(true);
  };

  // A choice an effect asks for, of the player whose character it is - Born for Battle's Strike, Dodge or Wound.
  CONFIG.queries["dbu-ttrpg.choose"] = async (data) => {
    const { showChoice } = await import("./chat.mjs");
    return showChoice(data);
  };

  // An amount an effect asks for, of the player whose character it is - Discarded Divinity's Ki for Life Points.
  CONFIG.queries["dbu-ttrpg.amount"] = async (data) => {
    const { showAmount } = await import("./chat.mjs");
    return showAmount(data);
  };

  // A Moment of the character whose player it is, set off by another's roll - an Ally's Lucky (Blessed by Fate).
  CONFIG.queries["dbu-ttrpg.fireMoment"] = async ({ actorUuid, moment }) => {
    const actor = fromUuidSync(actorUuid);
    if (!actor?.isOwner) return 0;
    const { fireMoment } = await import("./effects/moments-runtime.mjs");
    return (await fireMoment(actor, moment, {}, { quiet: false }))?.fired ?? 0;
  };

  CONFIG.Combat.initiative = {
    // `@initiativeDie`: the Base Die, or Improved Initiative's twice.
    formula: "@initiativeDie + @initiativeBonus",
    decimals: 0
  };

  // Register the character sheet using the v13+/v14 ApplicationV2 sheet registration API
  const DocumentSheetConfig = foundry.applications.apps.DocumentSheetConfig;
  DocumentSheetConfig.unregisterSheet(foundry.documents.Actor, "core", foundry.appv1.sheets.ActorSheet);
  DocumentSheetConfig.registerSheet(foundry.documents.Actor, "dbu-ttrpg", DBUCharacterSheet, {
    types: ["character", "minion", "adversary", "fusion"],
    makeDefault: true,
    label: "DBU Character Sheet"
  });
  DocumentSheetConfig.registerSheet(foundry.documents.Actor, "dbu-ttrpg", DBUVehicleSheet, {
    types: ["vehicle"],
    makeDefault: true,
    label: "DBU Vehicle Sheet"
  });
  DocumentSheetConfig.registerSheet(foundry.documents.Actor, "dbu-ttrpg", DBUFeatureSheet, {
    types: ["feature"],
    makeDefault: true,
    label: "DBU Feature Sheet"
  });

  DocumentSheetConfig.unregisterSheet(foundry.documents.Item, "core", foundry.appv1.sheets.ItemSheet);
  DocumentSheetConfig.registerSheet(foundry.documents.Item, "dbu-ttrpg", DBUTalentSheet, {
    // A Racial Trait is written and edited as a Talent is: its Effect tab is the whole of what it does.
    types: ["talent", "racial"],
    makeDefault: true,
    label: "DBU Talent Sheet"
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, "dbu-ttrpg", DBUManeuverSheet, {
    types: ["maneuver"],
    makeDefault: true,
    label: "DBU Maneuver Sheet"
  });

  DocumentSheetConfig.registerSheet(foundry.documents.Item, "dbu-ttrpg", DBUGearSheet, {
    types: ["gear"],
    makeDefault: true,
    label: "DBU Gear Sheet"
  });

  registerChatHooks();
  registerHotbarDrop();
  registerCombatHooks();
  registerVehicleHooks();
  registerFeatureHooks();
  registerTokenSizeHooks();
  registerAlwaysStateHooks();
  registerDefeatHooks();
  registerRacialLifeHooks();
  registerRacialHooks();
  registerRaceTraitHooks();
  registerTransformationHooks();
  registerPowerLossHooks();
  registerZoneHooks(getTrait);
  registerBubbleHooks();
  registerZoneEffects(getTrait);
  registerAspectHooks();
  registerIntegratedHooks();
  registerNaturalArmorHooks();
  registerAssimilationHooks();
  registerKiFusionHooks();
  // A Duplicate Minion's token crossed by its gray "DUPLICATE" band.
  registerTokenMarks();
  registerBreathHooks();
  // An Adversary's Narrative Stamina, paying Ki Points in their place as each payment is written (adversary.mjs).
  Hooks.on("preUpdateActor", (actor, changes, options) => { payKiWithStamina(actor, changes, options); });
  // Out of Sequence and As Instant never on together: the one turned on turns the other off (use-maneuver.mjs oneModeAtATime).
  Hooks.on("preUpdateActor", (actor, changes) => { oneModeAtATime(actor, changes); });
  registerWornBreathHooks();
  registerConditionHooks();
});

// Recovering above a Health Threshold clears the Steadfast Check recorded there, so
// that dropping back down calls for a fresh one rather than reusing the old result.
Hooks.on("preUpdateActor", (actor, changes, options) => {
  if (!isCharacter(actor)) return;
  // What may not be regained is not: held here first, this hook running before the one that holds it (combat.mjs) - the Checks above were
  // cleared for Life Points that never rose.
  if (!options.dbuForceUp && !options.dbuRegainAnyway) holdRegains(actor, changes);

  const life = foundry.utils.getProperty(changes, "system.life.value");
  if (life === undefined) return;

  const threshold = DBUCharacterData.thresholdKey(life, actor.system.life.thresholdMax ?? actor.system.life.max);
  for (const key of DBUCharacterData.thresholdsAbove(threshold)) {
    if (actor.system.thresholdChecks[key]) {
      foundry.utils.setProperty(changes, `system.thresholdChecks.${key}`, "");
    }
  }
});

// Races are files under races/, so loading them is asynchronous. Hooks are not
// awaited, so an Actor may already have been prepared against an empty registry by
// the time the files arrive; re-preparing afterwards settles any Life totals that
// were computed with no Racial Life Modifier.
// Registered at both points, guarded against running twice: setup is where the socket
// is reliably available, and ready is the backstop for the case where it was not.
Hooks.once("ready", registerManeuverSocket);

// The three placeholder Maneuvers taken out on 2026-10-10 (1a286da) - Jump, Thumb War, Crouch - still held as Items by characters made
// before then (the user's: "ya no son necesarias"). Taken off them once the world is ready, by the active GM: the world's characters,
// and the unlinked tokens' own.
export const RETIRED_MANEUVERS = Object.freeze(["jump", "thumb-war", "crouch"]);
// Every character's token linked to the sheet on the Actors list, once (the user's: two sheets of one character, each changed apart) -
// the prototype and every token already on a scene; what was kept on a token alone is let go, the list's sheet kept. Minions are left
// as they are.
Hooks.once("ready", async () => {
  if (!game.user.isGM || (game.user !== game.users.activeGM) || game.settings.get("dbu-ttrpg", "charactersLinked")) return;
  const characters = new Set([...(game.actors ?? [])].filter(actor => isCharacter(actor) && !isMinion(actor)).map(actor => actor.id));
  let linked = 0;
  for (const actor of game.actors ?? []) {
    if (!characters.has(actor.id) || actor.prototypeToken?.actorLink) continue;
    await actor.update({ "prototypeToken.actorLink": true }).catch(error => console.error("DBU TTRPG | Linking", actor.name, error));
    linked++;
  }
  for (const scene of game.scenes ?? []) {
    const tokens = [...(scene.tokens ?? [])].filter(token => !token.actorLink && characters.has(token.actorId));
    if (!tokens.length) continue;
    await scene.updateEmbeddedDocuments("Token", tokens.map(token => ({ _id: token.id, actorLink: true })))
      .catch(error => console.error("DBU TTRPG | Linking tokens on", scene.name, error));
    linked += tokens.length;
  }
  await game.settings.set("dbu-ttrpg", "charactersLinked", true);
  if (linked) ui.notifications.info(`DBU TTRPG: ${linked} character token(s) linked to their sheets on the Actors list.`);
});

// An unlinked token's actor holds its world actor's Items as well as its own: only its own are touched there - its delta's (the user's:
// deleting the world actor's through the token, already gone, left the token's sheet with every Item twice and "does not exist").
Hooks.once("ready", async () => {
  if (!game.user.isGM || (game.user !== game.users.activeGM)) return;
  const sources = [...(game.actors ?? [])].map(actor => ({ actor, items: Array.from(actor.items ?? []) }));
  for (const scene of game.scenes ?? []) {
    for (const token of scene.tokens ?? []) {
      if (token.actorLink || !token.actor) continue;
      const own = Array.from(token.delta?.items ?? []);
      if (own.length) sources.push({ actor: token.actor, items: own });
    }
  }
  for (const { actor, items } of sources) {
    const ids = items.filter(item => (item.type === "maneuver")
      && RETIRED_MANEUVERS.includes(item.system?.maneuverId || item.flags?.["dbu-ttrpg"]?.sourceId)).map(item => item.id)
      .filter(id => actor.items?.has?.(id));
    if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids).catch(error => console.error("DBU TTRPG | Retired Maneuvers", error));
    // A Genetic Donor's Unique Ability copied before "Not owned" existed: not owned (the user's).
    const donors = items.filter(item => (item.flags?.["dbu-ttrpg"]?.genetic?.kind === "unique")
      && item.system?.unique && !item.system.unique.notOwned && actor.items?.has?.(item.id))
      .map(item => ({ _id: item.id, "system.unique.notOwned": true }));
    if (donors.length) await actor.updateEmbeddedDocuments("Item", donors).catch(error => console.error("DBU TTRPG | Not owned", error));
  }
});

// The Core Maneuvers a character is missing - one added to the system after it was made, as Class Up's Choice Maneuvers were for
// characters older than the Transformations (the user's, 2026-11-27): given once the world is ready, by the active GM, as Settings'
// "Add core maneuvers" does. Each one given is remembered (`coreGranted`), so one deleted on purpose is not given again.
Hooks.once("ready", async () => {
  if (!game.user.isGM || (game.user !== game.users.activeGM)) return;
  await contentLoaded;
  for (const actor of game.actors ?? []) {
    if (!isCharacter(actor)) continue;
    const core = coreManeuverItems({ adversary: actor.type === "adversary" });
    const ids = core.map(entry => entry.system?.maneuverId).filter(Boolean);
    const given = new Set(actor.getFlag("dbu-ttrpg", "coreGranted") ?? []);
    if (ids.every(id => given.has(id))) continue;
    const held = new Set(Array.from(actor.items).filter(item => item.type === "maneuver").map(item => item.system?.maneuverId || item.name));
    const missing = core.filter(entry => !held.has(entry.system?.maneuverId) && !held.has(entry.name) && !given.has(entry.system?.maneuverId));
    try {
      if (missing.length) await actor.createEmbeddedDocuments("Item", missing);
      await actor.setFlag("dbu-ttrpg", "coreGranted", [...new Set([...given, ...ids])]);
    } catch (error) {
      console.error("DBU TTRPG | Core Maneuvers for", actor.name, error);
    }
  }
});

// The race gives its Racial Traits (the user's, 2026-11-27): the world's characters made before had them by hand - "quitáselos, lo re
// colocan a mano". Once, by the active GM, after the content is loaded: their race and Factor Traits taken off, given their race's again as
// whoever plays them next opens their sheet (race-traits.mjs).
Hooks.once("ready", async () => {
  if (!game.user.isGM || (game.user !== game.users.activeGM) || game.settings.get("dbu-ttrpg", "raceTraitsReset")) return;
  await contentLoaded;
  const reset = await resetRaceTraits([...(game.actors ?? [])]).catch(error => { console.error("DBU TTRPG | Racial Traits reset", error); return 0; });
  await game.settings.set("dbu-ttrpg", "raceTraitsReset", true);
  if (reset) ui.notifications.info(`DBU TTRPG: the race now gives its Racial Traits - ${reset} character(s) get their race's as their sheet is next opened; Factor Traits and picks are made again.`);
});

// A Talent's and a Racial or Other Trait's text and script are copied to its Item as it is gained, so a file changed since - the site's
// update - stayed old on the characters who had it (the user's, 2026-12-19: "los textos de los efectos siguen usando la version vieja,
// actualiza los textos"). Once a system version, by the active GM after the content is loaded: every character's made again from their
// files, their choices and Options kept (race-traits.mjs refreshTraitScripts, talents.mjs refreshTalentScripts) - as Settings' Refresh
// Racial Traits and the Traits tab's Refresh talents do for one. A Transformation's Traits and the Maneuvers read their files already.
Hooks.once("ready", async () => {
  if (!game.user.isGM || (game.user !== game.users.activeGM)) return;
  const version = String(game.system?.version ?? "");
  if (game.settings.get("dbu-ttrpg", "contentRefreshedFor") === version) return;
  await contentLoaded;
  const { refreshTraitScripts } = await import("./race-traits.mjs");
  const { refreshTalentScripts } = await import("./talents.mjs");
  // And what a Quality of theirs should not say (gear.mjs ownParts).
  const { mendGearEffects } = await import("./gear.mjs");
  let items = 0;
  let characters = 0;
  for (const actor of game.actors ?? []) {
    if (!isCharacter(actor)) continue;
    try {
      const changed = (await refreshTraitScripts(actor)) + (await refreshTalentScripts(actor)) + (await mendGearEffects(actor, getTrait));
      if (changed) { items += changed; characters++; }
    } catch (error) {
      console.error("DBU TTRPG | Bringing up to their files the Traits and Talents of", actor.name, error);
    }
  }
  await game.settings.set("dbu-ttrpg", "contentRefreshedFor", version);
  if (items) ui.notifications.info(`DBU TTRPG ${version}: ${items} Talent(s), Racial Trait(s) and piece(s) of gear on ${characters} character(s) brought up to their files.`);
});

// Compiled effects are cached by the content they came from, so a stale entry cannot
// happen - an edit produces a different key. These only bound how much is kept.
Hooks.on("updateItem", item => forget(item.uuid));

// Apparel grown out of: "If, while wearing a piece of Apparel, your Size Category would increase
// to be 2+ Size Categories larger than the Size Category for that piece of Apparel, that piece of
// Apparel is destroyed." A Size moves with the character and with what they carry - a State, a
// Micro Band - so asked after either changes, by the client that changed it, once.
{
  const outgrowing = async (actor, userId) => {
    if ((userId !== game.user.id) || (!isCharacter(actor))) return;
    const { destroyOutgrown } = await import("./gear.mjs");
    await destroyOutgrown(actor, Object.keys(DBUCharacterData.SIZES), getTrait);
  };
  Hooks.on("updateActor", (actor, changes, options, userId) => outgrowing(actor, userId));
  Hooks.on("updateItem", (item, changes, options, userId) => outgrowing(item.parent, userId));
  Hooks.on("createItem", (item, options, userId) => outgrowing(item.parent, userId));
  Hooks.on("deleteItem", (item, options, userId) => outgrowing(item.parent, userId));
}
Hooks.on("deleteItem", item => forget(item.uuid));

// Furious Flex (1): "at least 1 of your pieces of Apparel have been destroyed this Combat Encounter" - a piece broken in one,
// kept on its wearer with the Encounter, by whoever broke it.
Hooks.on("updateItem", async (item, changes, options, userId) => {
  if ((userId !== game.user.id) || !game.combat?.started || (item.system?.crafted?.kind !== "apparel")) return;
  if (!foundry.utils.hasProperty(changes, "system.crafted.breakLost") && !foundry.utils.hasProperty(changes, "system.crafted.destroyed")) return;
  if (item.flags?.["dbu-ttrpg"]?.naturalArmor === true) return shellBroken(item);
  const actor = item.parent;
  if (!actor) return;
  const { craftedReading } = await import("./gear.mjs");
  const reading = craftedReading(item.system.crafted, { getTrait, difficulties: {} });
  if (!item.system.crafted.destroyed && !((Number(reading?.breakValue) || 0) > 0 && (reading.breakLeft === 0))) return;
  if (actor.getFlag("dbu-ttrpg", "apparelBrokenEncounter") !== game.combat.id) await actor.setFlag("dbu-ttrpg", "apparelBrokenEncounter", game.combat.id);
  // Style and Greed (3): "If any piece of your Apparel is destroyed, regain Life and Ki Points equal to 1/2 of your Surgency" -
  // once an Encounter.
  if ((actor.system.effects?.slots?.["styleGreed.heal"] === true) && (actor.getFlag("dbu-ttrpg", "styleGreedEncounter") !== game.combat.id)) {
    const back = Math.floor((Number(actor.system.surgency) || 0) / 2);
    const { life, ki } = actor.system;
    await actor.update({ "system.life.value": Math.min(Number(life.ceiling ?? life.max) || 0, (Number(life.value) || 0) + back),
      "system.ki.value": Math.min(Number(ki.ceiling ?? ki.max) || 0, (Number(ki.value) || 0) + back),
      "flags.dbu-ttrpg.styleGreedEncounter": game.combat.id });
    ui.notifications.info(`${actor.name}: Style and Greed - ${item.name} destroyed, ${back} Life and Ki Points back.`);
  }
});

// Saiyan Tail Resistance (3), Tail Proficiency (4): "If your effect for the Option effect of Saiyan Heritage becomes Tailless, lose
// this Talent and gain another Talent that you meet the Prerequisites for" - its Progression row emptied, which next the player's.
async function taillessTalents(item, userId) {
  if ((userId !== game.user.id) || (item?.type !== "racial") || (item.flags?.["dbu-ttrpg"]?.sourceId !== "saiyan-heritage")) return;
  const actor = item.parent;
  const { racialOptionOf } = await import("./racial.mjs");
  if (!actor || (racialOptionOf(item) !== "tailless")) return;
  const rows = actor.system.progression ?? [];
  const lost = row => Boolean(row.talent) && (getTrait(row.talent)?.tailedOnly === true);
  const names = rows.filter(lost).map(row => getTrait(row.talent)?.name ?? row.talent);
  if (!names.length) return;
  await actor.update({ "system.progression": rows.map(row => (lost(row) ? { ...row, talent: "" } : row)) });
  ui.notifications.info(`${actor.name} is Tailless: ${names.join(", ")} lost - choose another Talent on its Progression row.`);
}
Hooks.on("createItem", (item, options, userId) => taillessTalents(item, userId));
// A Transformation's Trait that goes by the one another Trait gave (`goesWith:` - Brilliant Evolution's by Overwhelming Fighter's): chosen again as that is.
Hooks.on("createItem", async (item, options, userId) => {
  if ((userId !== game.user.id) || (item.type !== "racial") || !item.parent || !item.flags?.["dbu-ttrpg"]?.grantedBy) return;
  await (await import("./transformations.mjs")).matchGroupTraits(item.parent);
});
// The Bestial Limit: a fifth Bestial Trait gained - which stops applying, asked of whoever added it (racial.mjs bestialLimit).
Hooks.on("createItem", async (item, options, userId) => {
  if ((userId !== game.user.id) || (item.type !== "racial") || !item.parent) return;
  const { bestialLimit } = await import("./racial.mjs");
  await bestialLimit(item.parent, item);
});
Hooks.on("updateItem", (item, changes, options, userId) => taillessTalents(item, userId));

// Sturdy Shell (4): "If your Shell is broken, increase your Dodge Rolls by 1/2 of its Apparel Bonus (rounded up) until the end of
// your next turn" - asked, once an Encounter; Shell Dodge, its mark, its stacks that half. Difference in Shell's Pawn: the same on the
// Combat Rolls (Shell Burst).
async function shellBroken(item) {
  const actor = item.parent;
  if (!actor) return;
  const giver = actor.items.get(item.flags?.["dbu-ttrpg"]?.grantedBy ?? "");
  // Sturdy Shell's Shell; the Insect Shell, Difference in Shell's Pawn (the same words).
  if (!["sturdy-shell", "insect-shell"].includes(giver?.flags?.["dbu-ttrpg"]?.sourceId)) return;
  // Two effects, each its own Shell and its own once an Encounter: Sturdy Shell (4)'s Dodge Rolls, Pawn's Combat Rolls.
  const dodge = giver.flags["dbu-ttrpg"].sourceId === "sturdy-shell";
  if (actor.system.effects?.slots?.[dodge ? "shell.dodge" : "shell.burst"] !== true) return;
  const usedFlag = dodge ? "shellDodgeEncounter" : "shellBurstEncounter";
  const { craftedReading } = await import("./gear.mjs");
  const reading = craftedReading(item.system.crafted, { getTrait, difficulties: {}, baseTier: actor.system.baseTierOfPower });
  if (!item.system.crafted.destroyed && !((Number(reading?.breakValue) || 0) > 0 && (reading.breakLeft === 0))) return;
  if (actor.getFlag("dbu-ttrpg", usedFlag) === game.combat.id) return;
  const half = Math.ceil((Number(reading?.bonus) || 0) / 2);
  if (!half) return;
  const mark = dodge ? "shell-dodge" : "shell-burst";
  const { askPlayerChoice } = await import("./chat.mjs");
  if ((await askPlayerChoice(actor, `${actor.name}: ${item.name} broken`,
    [{ value: "yes", label: `${dodge ? "Dodge" : "Combat"} Rolls +${half} till the end of your next turn (once an Encounter)` },
      { value: "no", label: "No" }])) !== "yes") return;
  await actor.setFlag("dbu-ttrpg", usedFlag, game.combat.id);
  const { setCondition } = await import("./conditions.mjs");
  await setCondition(actor, mark, half);
  const { expiresAt } = await import("./effects/moments-runtime.mjs");
  await expiresAt(actor, mark, "next-turn", half);
}

// Talents come from the Progression tab: the Talent Addition rows reached, or the Power Level moved - made to match, by
// whoever made the change.
Hooks.on("updateActor", async (actor, changes, options, userId) => {
  if ((userId !== game.user.id) || !changes.system
    || !(("progression" in changes.system) || ("powerLevel" in changes.system) || ("characterPerks" in changes.system)
      // An Adversary's Quickplay, switched or its Talents chosen.
      || ("adversary" in changes.system))) return;
  const { syncProgressionTalents } = await import("./talents.mjs");
  await syncProgressionTalents(actor);
});

// Conduit of Spirit (1): "while you have at least 1 Ally and none of your Allies are Defeated" - read off the others, so read
// again as one of them is hurt or healed, or a token comes, goes or changes side.
// Synchronized Combatants (2): beside your Partner - read again as a token moves, too, or a choice of it changes.
const READ_OFF_OTHERS = new Set(["conduit-of-spirit", "synchronized-combatants", "chosen-rival", "bio-berserker", "from-the-stars",
  "difference-in-shell", "caste-combat", "afterlife-officials", "skilled-ogre", "petite-genius", "stand-out-tuffle", "stand-out-oni"]);
// Attendant's Focus (2): what it gives is read by everyone else - so with one on the scene, everyone is read again.
const READ_BY_OTHERS = new Set(["attendants-focus", "way-of-the-champion", "feline-rally", "kindhearted-saiyan", "life-among-the-dead",
  "bureaucratic-beatdown", "purpose", "recolored-saibaman", "team-reliance", "stand-out-oni"]);
let wasGlowing = false;
function conduitRefresh() {
  const actors = new Set((canvas?.tokens?.placeables ?? []).map(token => token.actor));
  // Somebody who glows, or did a moment ago: the light around them is everyone's (light.mjs besideGlowing).
  const glowing = [...actors].some(actor => actor?.system?.effects?.slots?.["light.glowing"] === true);
  const lit = glowing || wasGlowing;
  wasGlowing = glowing;
  const dim = actor => lit && (((Number(actor.system?.battlefield?.lightLevel) || 0) < 0) || ((Number(actor.system?.conditions?.darkened) || 0) > 0));
  const everyone = [...actors].some(actor => Array.from(actor?.items ?? []).some(item => READ_BY_OTHERS.has(item.flags?.["dbu-ttrpg"]?.sourceId)));
  for (const actor of actors) {
    // The Fusion of Ki: beside your Linked Character (4), and their Attribute Scores (3) - read off them too.
    if (!actor || (!everyone && !dim(actor) && !actor.getFlag?.("dbu-ttrpg", "fusionOfKi")
      && !Array.from(actor.items ?? []).some(item => READ_OFF_OTHERS.has(item.flags?.["dbu-ttrpg"]?.sourceId)))) continue;
    actor.reset();
    if (actor.sheet?.rendered) actor.sheet.render();
  }
}
// What raised a Resource's most gone with a mark, a State, a Transformation, a Trait taken away or a Health Threshold left behind (Galaxy at the
// Brink's): what is held past it brought down (chat.mjs holdToMost) - a moment
// after, by whoever made the change, so that leaving one Transformation for another is over first.
const HOLDING = new Map();
function holdSoon(actor, userId) {
  if ((userId !== game.user.id) || !isCharacter(actor)) return;
  clearTimeout(HOLDING.get(actor.uuid));
  HOLDING.set(actor.uuid, setTimeout(async () => {
    HOLDING.delete(actor.uuid);
    await (await import("./chat.mjs")).holdToMost(actor);
  }, 300));
}
Hooks.on("updateActor", (actor, changes, options, userId) => {
  if (changes.system && ["conditions", "states", "life"].some(key => key in changes.system)) holdSoon(actor, userId);
});
Hooks.on("updateItem", (item, changes, options, userId) => {
  if ((item.type === "transformation") && item.parent && ["active", "grade", "mastery", "stacks"].some(key => foundry.utils.hasProperty(changes ?? {}, `system.${key}`))) {
    holdSoon(item.parent, userId);
  }
});
Hooks.on("deleteItem", (item, options, userId) => {
  if (["transformation", "racial", "talent"].includes(item.type) && item.parent) holdSoon(item.parent, userId);
});

// "While there is a Branded Opponent" (`opponentSuffers`): what a Character on the other side suffers from, or that they are Defeated, is read by
// everyone whose effects ask it - read again as it changes, and as a token comes or goes.
const ASKS_OPPONENTS = new WeakMap();
function asksOpponents(actor) {
  return (actor?.system?.effects?.programs ?? []).some(({ program }) => {
    if (!program) return false;
    if (!ASKS_OPPONENTS.has(program)) ASKS_OPPONENTS.set(program, JSON.stringify(program).includes('"opponentSuffers"'));
    return ASKS_OPPONENTS.get(program);
  }) || Array.from(actor?.items ?? []).some(item => item.system?.equipped && String(item.system?.crafted?.effects ?? "").includes("opponentSuffers("));
}
function opponentsRefresh(changed = null) {
  for (const actor of new Set((canvas?.tokens?.placeables ?? []).map(token => token.actor))) {
    if (!actor || (actor === changed) || !asksOpponents(actor)) continue;
    actor.reset();
    if (actor.sheet?.rendered) actor.sheet.render();
  }
}
Hooks.on("updateActor", (actor, changes) => {
  if (changes.system && (("conditions" in changes.system) || ("defeated" in changes.system) || ("allies" in changes.system))) opponentsRefresh(actor);
});
Hooks.on("createToken", () => opponentsRefresh());
Hooks.on("deleteToken", () => opponentsRefresh());
// And its Resources - Friend Robot's 2+ stacks of Power.
Hooks.on("updateActor", (actor, changes) => { if (changes.system?.life || changes.system?.states || changes.system?.resources) conduitRefresh(); });

// All Sizes Fit Me (2): a Size Category changed - by whatever changed it, by whoever made the change.
async function sizeWatch(actor, userId) {
  if ((userId !== game.user.id) || (!isCharacter(actor))) return;
  const { sizeChangeCheck } = await import("./chat.mjs");
  await sizeChangeCheck(actor);
}
Hooks.on("updateActor", (actor, changes, options, userId) => sizeWatch(actor, userId));
Hooks.on("updateItem", (item, changes, options, userId) => sizeWatch(item.parent, userId));
Hooks.on("createItem", (item, options, userId) => sizeWatch(item.parent, userId));
Hooks.on("deleteItem", (item, options, userId) => sizeWatch(item.parent, userId));

// Frequent Flyer (4): a Character entering a High Environment - its height before the change, kept for after it. Slow
// Starter (4): the stacks of Holding Back before, the same way.
Hooks.on("preUpdateActor", (actor, changes, options) => {
  if (foundry.utils.hasProperty(changes, "system.battlefield.highEnvironment")) {
    options.dbuHighBefore = Number(actor.system?.battlefield?.highEnvironment) || 0;
  }
  if (foundry.utils.hasProperty(changes, "system.resources") && !options.dbuEncounterStart) {
    options.dbuHoldingBefore = Number(actor.system?.resources?.holdingback?.stacks) || 0;
  }
  // Undying Determination (2): "your Life Points cannot be reduced below that value" - held there while its mark lasts.
  const floor = Number(actor.getFlag?.("dbu-ttrpg", "undyingFloor"));
  if (Number.isFinite(floor) && foundry.utils.hasProperty(changes, "system.life.value")
    && (Number(foundry.utils.getProperty(changes, "system.life.value")) < floor)) {
    foundry.utils.setProperty(changes, "system.life.value", floor);
  }
  // High Risk Battler (2): the Life Points before they are regained.
  if (foundry.utils.hasProperty(changes, "system.life.value") && !options.dbuHighRisk
    && (actor.system?.effects?.slots?.["highRisk.forgo"] === true)) {
    options.dbuLifeBefore = Number(actor.system?.life?.value) || 0;
  }
});
Hooks.on("updateActor", async (actor, changes, options, userId) => {
  if ((userId !== game.user.id) || !("dbuLifeBefore" in options) || options.dbuEncounterStart || options.dbuHighRisk) return;
  const { highRiskForgo } = await import("./chat.mjs");
  await highRiskForgo(actor, options.dbuLifeBefore);
});
Hooks.on("updateActor", async (actor, changes, options, userId) => {
  if ((userId !== game.user.id) || !(Number(options.dbuHoldingBefore) > 0) || !game.combat?.started) return;
  if ((Number(actor.system?.resources?.holdingback?.stacks) || 0) > 0) return;
  // Every stack of Holding Back gone: what answers losing them - Slow Starter's Legend Realized.
  const { answerFor } = await import("./chat.mjs");
  await answerFor(actor, "holding-back-lost");
});
Hooks.on("updateActor", async (actor, changes, options, userId) => {
  if ((userId !== game.user.id) || !("dbuHighBefore" in options) || (!isCharacter(actor))) return;
  const { frequentFlyerCheck } = await import("./chat.mjs");
  await frequentFlyerCheck(actor, options.dbuHighBefore);
});

// Improved Initiative (2), Alert (3): Initiative Advantage read off the Combat's Initiative Values - read again as they change.
const ADVANTAGE_READERS = new Set(["improved-initiative", "alert", "attentive-warrior", "speedblitz", "lightning-initiative",
  "patient-fighter"]);
function initiativeRefresh(combat) {
  for (const actor of new Set(Array.from(combat?.combatants ?? []).map(entry => entry.actor))) {
    if (!actor || !Array.from(actor.items ?? []).some(item => ADVANTAGE_READERS.has(item.flags?.["dbu-ttrpg"]?.sourceId))) continue;
    actor.reset();
    if (actor.sheet?.rendered) actor.sheet.render();
  }
}
Hooks.on("updateCombatant", (combatant, changes) => { if ("initiative" in (changes ?? {})) initiativeRefresh(combatant.parent); });
// Patient Fighter (1): an Initiative rolled at the Encounter's start, by whoever rolled it - not one moved after (turnEvents off).
Hooks.on("updateCombatant", async (combatant, changes, options, userId) => {
  if ((userId !== game.user.id) || (options?.turnEvents === false) || !Number.isFinite(changes?.initiative)) return;
  const { patientFighterShare } = await import("./chat.mjs");
  // Theirs who rolled - or an Ally's of theirs, who rolled before (the last of them to roll has it asked).
  for (const each of Array.from(combatant.parent?.combatants ?? [])) await patientFighterShare(each);
});
// Not everyone rolled as the Encounter starts: with those who have.
Hooks.on("combatStart", async combat => {
  if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;
  const { patientFighterShare } = await import("./chat.mjs");
  for (const each of Array.from(combat.combatants ?? [])) await patientFighterShare(each, { started: true });
});
Hooks.on("createCombatant", combatant => initiativeRefresh(combatant.parent));
Hooks.on("deleteCombatant", combatant => initiativeRefresh(combatant.parent));
Hooks.on("deleteCombat", combat => initiativeRefresh(combat));
Hooks.on("createToken", () => conduitRefresh());
// Favored Technique (2): its Advantage read by the Technique itself - read again as the Talent comes, goes or is chosen anew.
for (const hook of ["createItem", "updateItem", "deleteItem"]) {
  Hooks.on(hook, item => {
    if ((item.flags?.["dbu-ttrpg"]?.sourceId === "powerful-technique") || shapesFavored(item)) item.parent?.reset?.();
  });
}
Hooks.on("deleteToken", () => conduitRefresh());
Hooks.on("updateToken", (token, changes) => {
  if (["x", "y"].some(key => key in (changes ?? {}))) conduitRefresh();
});
// Allies are each character's Allies list now (allies.mjs): read again as one changes.
Hooks.on("updateActor", (actor, changes) => {
  if (changes?.system && ("allies" in changes.system)) conduitRefresh();
});
// Arboreal (5): "If you are moved for any reason while Rooted, you stop being Rooted" - the token moved, by whoever moved it.
Hooks.on("updateToken", async (token, changes, options, userId) => {
  if ((userId !== game.user.id) || !["x", "y"].some(key => key in (changes ?? {}))) return;
  const actor = token.actor;
  if (!((Number(actor?.system?.conditions?.rooted) || 0) > 0)) return;
  const { setCondition } = await import("./conditions.mjs");
  await setCondition(actor, "rooted", 0);
});
// One that may glow, put in use or by.
Hooks.on("updateItem", (item, changes) => { if ((item.type === "transformation") && foundry.utils.hasProperty(changes ?? {}, "system.active")) conduitRefresh(); });
Hooks.on("updateItem", item => { if (READ_OFF_OTHERS.has(item.flags?.["dbu-ttrpg"]?.sourceId)) conduitRefresh(); });

/** The content files loaded (setup's): what a "ready" hook reading them waits on - Foundry does not wait on an async hook. */
let contentLoaded = Promise.resolve();

Hooks.once("setup", async () => {
  registerManeuverSocket();
  registerDebugTools();
  registerMacroApi();
  // Traits first: the Maneuvers are built from those files, so loading the two at the
  // same time would sometimes find nothing there.
  contentLoaded = (async () => {
    await loadTraits();
    await Promise.all([loadRaces(), loadManeuvers()]);
  })();
  // A sheet opened before this is done waits for it (content-ready.mjs; the user's, 2026-11-27: opened too soon, it was drawn
  // without the rules) - the characters prepared with them included.
  await contentLoading((async () => {
    await contentLoaded;
    for (const actor of game.actors ?? []) actor.prepareData();
    // A Minion reads its Master's effects (allies.mjs minionGifts): again, now every Master's are prepared.
    for (const actor of game.actors ?? []) if (isMinion(actor)) actor.prepareData();
  })());
  // The zones on the map, their effects said by those files.
  zoneEffectsAgain();
  // A card drawn before them, whose buttons read an effect (World Forging's Feature): drawn again.
  (await import("./chat.mjs")).redrawOpenCards();
});

/**
 * "Your Minions": a Minion reads its Master's effects as it is prepared (allies.mjs minionGifts), so whatever changes the Master -
 * their own data, an Item gained, changed or lost - prepares their Minions again, and shows it.
 */
function minionsRefresh(master) {
  if (!master || isMinion(master)) return;
  for (const id of minionsOf(master)) {
    const minion = game.actors?.get(id);
    if (!minion) continue;
    minion.reset();
    if (minion.sheet?.rendered) minion.sheet.render();
  }
}
Hooks.on("updateActor", actor => minionsRefresh(actor));

/**
 * Growing Minions (Minion Creation): "Minions gain a Power Level each time their Master does" - a Minion's Power Level its Master's,
 * set as the two are tied (either Settings list) and as the Master's changes; one set by hand on the Minion put back. The GM's.
 */
Hooks.on("updateActor", async (actor, changes) => {
  if (!game.users.activeGM || (game.users.activeGM !== game.user)) return;
  const system = changes.system ?? {};
  if (!("powerLevel" in system) && !("minions" in system) && !("master" in system)) return;
  const pairs = (actor.type === "minion") ? [[game.actors?.get(masterOf(actor)), actor]]
    : minionsOf(actor).map(id => [actor, game.actors?.get(id)]);
  for (const [master, minion] of pairs) {
    // Copy Clone's: a Duplicate of another Character, at their Power Level.
    // A Fusion of Minions: its Power Level is its Fused Characters' (fusion.mjs), not a Master's.
    if (!master || !minion || minion.getFlag?.("dbu-ttrpg", "copied") || (minion.type === "fusion")) continue;
    // An Adversary Minion: "can be made at any Power Level that seems appropriate" - its own.
    if (minion.system?.adversaryMinion && !minion.system?.duplicate) continue;
    const level = Number(master.system.powerLevel) || 1;
    if ((Number(minion.system.powerLevel) || 1) !== level) await minion.update({ "system.powerLevel": level });
  }
});
Hooks.on("createItem", item => minionsRefresh(item.parent));
Hooks.on("updateItem", item => minionsRefresh(item.parent));
Hooks.on("deleteItem", item => minionsRefresh(item.parent));

// Seed a new character with its progression table and a full Life/Ki pool.
// This runs on the document source before creation, because both depend on data the
// ArrayField's own "initial" option cannot express, and because Life and Ki maximums
// are derived - there is no prepared data to read from yet at this point.
Hooks.on("preCreateActor", (actor, data, options, userId) => {
  if (!isCharacter(actor)) return;

  const updates = {};

  // A character's token is the character (the user's: the token and the Actors list held two sheets of one character): linked, unless
  // it was made unlinked on purpose. A Minion's stays a copy of its own - five Saibamen from one sheet, each its own Life.
  if (!isMinion(actor) && (data.prototypeToken?.actorLink === undefined)) updates["prototypeToken.actorLink"] = true;

  const submitted = data.system?.progression;
  // A Minion's own (Minion Creation's Minion PL) - a Duplicate's comes copied from its Master. A Fusion has none: "you do not follow
  // typical Character Creation rules" - what it has is its Fused Characters' (fusion.mjs).
  const fusion = actor.type === "fusion";
  const progression = fusion ? [] : (submitted?.length) ? submitted
    : DBUCharacterData.buildDefaultProgression({ minion: actor.type === "minion" });
  if (!submitted?.length && !fusion) updates["system.progression"] = progression;
  if (fusion) updates["system.progression"] = [];

  const powerLevel = data.system?.powerLevel ?? 1;
  const race = data.system?.race;
  updates["system.life.value"] = DBUCharacterData.maxLife({
    powerLevel,
    tenacityScore: DBUCharacterData.attributeScore(
      progression, "tenacity", powerLevel, racialAttributeIncrease(race, "tenacity")
    ),
    racialLifeModifier: racialLifeModifier(race),
    levelLife: levelLifePoints(null, powerLevel)
  });
  updates["system.ki.value"] = DBUCharacterData.maxKi({ powerLevel });

  actor.updateSource(updates);

  // Every character carries their own copies of the Core Maneuvers. That is what lets
  // one be dragged to the hotbar, and what makes room in the same list for the
  // Signature Techniques and Unique Abilities bought per character.
  if (!actor.items.size) {
    const starting = coreManeuverItems({ adversary: actor.type === "adversary" });
    if (starting.length) actor.updateSource({ items: starting });
  }
});
