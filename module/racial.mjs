/**
 * Racial Traits on a character.
 *
 * A Racial Trait is written as a file under `traits/races/<race>/`, and taken by hand from the Traits tab - this
 * character's race's or any other's (the user's ruling). Taken, it becomes an Item of the character's own (type
 * `racial`), its script copied from the file: edited on its Effect tab, it changes how it acts on that character, and
 * the file is never touched.
 *
 * What a file may say besides its script:
 *
 *   category: body | mind           "split between the Body and Mind Categories"
 *   importance: primary | secondary "separated into Primary or Secondary Traits"
 *   subrace: <subrace id>           a Subrace Trait (Primary)
 *   order: 1                        where it stands among its race's, as the race's page prints them (the user's)
 *   options: 1                      an Option effect: choose that many of its Options when it is added
 *   optionEffect: 3                 which of its printed effects that Option effect is - "3rd effect" on the Item
 *   choose: knowledge               a choice its script reads as `$choice` - Knowledge (any) or an Elemental Profile
 *   grantsUnique: <ids>             Unique Abilities it gives - "You do not need to meet the Requirements to use these
 *                                   Unique Abilities and you do not need to spend any Technique Points to gain them"
 *   uniqueRestrictions: <ids>       Restrictions those come with - God of Time's Straining and Difficult Time Freeze
 *   grantsUniqueInstead: 20         one already had, another of that TP Cost or less chosen instead on its Options tab - Psychic's
 *   grantsTalent: <ids>             Talents it gives - kept if the Trait is lost ("you do not lose that Talent")
 *   talentsGoWithIt: true           ...unless its text keeps them only "while you possess" it (From Goop (2)): gone with the Trait
 *   grantsOther: bestial            an Other Trait of that group, chosen on its Options tab - `grantsOtherCount` of them, of
 *                                   `grantsOtherFrom` alone where it names some (Feline Build's two of four)
 *   dragonBall: true                Personified Dragon Ball's set - its name, Size Category (Nano to Small) and stars - asked
 *                                   as it is added, kept on the Item (`dragonBall` flag)
 *   pastLife: true                  Lingering Power's Past Life, asked as it is added - its Skill, Attribute, Talent and base Tier
 *                                   (`$pastSkill`, `$pastAttribute` in its script; the Talent given; the Tier on its flag)
 *   grantsWeapon: chosen            the Weapon Category its `choose: weaponCategory` names (Integrated Weapon's); with
 *   grantsWeaponQualities: <ids>    Qualities on it in no Slot
 *   grantsRacialOf: possessor       a Racial Trait of the Character possessing them (Overtaken's), `grantsRacialFirst: <trait>` alone where that one is not
 *                                   had yet; none while nobody possesses them (Tuffle Hybrid (4))
 *   grantsTransformationWith: <awakening> <id>   that Transformation too, where they have that Awakening as this is gained (Tuffle Hybrid (5))
 *   grantsWeaponDesign: true        that Weapon a design of its owner's: not Integrated, built on its Item's sheet as any other, marked with
 *                                   the Trait's id (`flags.design`) - `weapon.noDesignPenalty`, `wieldsDesign("<trait>")`, `drawDesign(<trait>)`
 *                                   read it (Danger of the Demon God's Divine Tool)
 *   grantsTalentIfManeuver: a=b     the Talent b, where the Maneuver a is open to them already (Ghost's Frequent Flyer)
 *   grantsOtherOptions: a=b         the Other Trait a granted with its Option b, not asked (Troll's Thick Hide); and
 *   grantsOtherChoices: a=b         with its `choose:` answered b (Plant Monster's Elemental (Plantlife))
 *   grantsTalentChoiceFrom: <ids>   a Talent of those Talent Categories, chosen on its Options tab (Protector of the Dragon Ball's);
 *                                   an Option's too, kept under its Trait (Pack Animal's Teamwork Talent);
 *                                   `any` for a Talent of any of them (From the Stars')
 *   grantsPerk: Skill Improvement   (a Trait's or an Option's) a Character Perk of each Choice named at Power Level 1 on the Progression
 *                                   tab, named for it and gone with it - Clever's "Gain an additional Skill Improvement at Character Creation"
 *   choose4: <kind>                 (after choose, choose2, choose3) a fourth, `$choice4` - More than a Minion (2)'s; `choose: attribute`
 *                                   an Attribute
 *   optionsFollow: <trait id>       its Options chosen by another Trait's: the one whose `follows:` names the Option that Trait had
 *                                   chosen, not asked (Difference in Shell's Choice, by Pieces of the Hive's) - asked where it has none
 *   platingBonusPerBaseTier: 1      (an Option's) its Natural Armor's Apparel Bonus that many (bT) higher - `platingBonusWhile:
 *                                   allyBeside` with an Ally adjacent alone (Difference in Shell's King and Queen)
 *   grantsFactorTraitOf: <factor>   a Factor Trait of that Factor, chosen on its Options tab - gone with it (Robot Ripoff's of Alternate
 *                                   Upbringing)
 *   grantsRacialOf: <race>          a Racial Trait of that Race chosen on its Options tab, marked till then - `grantsRacialImportance:
 *                                   secondary` of those alone - gone with it (Majin Genes' Majin Secondary Trait)
 *   grantedLifeCost: 1              the Racial Life Modifier that much lower for each Trait it gave still had (Bestial Presence's)
 *   holdsState / zeroScore          (a Trait's or an Option's) a State it keeps you in; an Attribute Score it holds at 0 (Savage's)
 *   holdsStateLevel: 2              that State at that Level at least (Stand Out Animal's Savage: Unhinged)
 *   requiresRace: <race>            (an Other Trait's) its Race Prerequisite, said in the picker and never enforced (the Stand Out Traits)
 *   grantsTechniques: full-power    Nameless Horde (4)'s 'Full Power' Signature Techniques, made as it is added (full-power.mjs) -
 *                                   gone with it
 *   grantsGear: majin-dama          a Special Item it makes as it is added - Neko Majin-Dama's Integrated Majin-Dama - gone
 *                                   with it while still on the sheet
 *   addendum: >                     its Addendum effect's text box, shown as written in the Item's Options tab
 *   tail: true                      a tail it may lose - the Options tab's Tail lost box (the `tailed` question)
 *
 * An Option is a file of its own beside it, `traits/races/<race>/<trait>/<option>.dbu`, marked `optionOf: <trait>`; its
 * script is added to the Trait's between `#@ option` markers, and it may say `choose`, `grantsUnique`, `grantsTalent`.
 *
 * A Racial Factor's Factor Traits are Racial Traits ("Factor Traits are considered Racial Traits"), written the same way
 * under `traits/factors/<factor>/`, and taken from the same list after every race's. The Factor itself is
 * `traits/factors/<factor>.dbu`: its `requirement:`, `maximumFactor:` and `prerequisites:`, shown beside its Factor
 * Traits and never enforced - nor which Trait one replaces (the user's: the system does not control which Racial Traits a
 * character has).
 */

import { allTraits, getTrait, printedLines, traitsOfKind } from "./effects/traits.mjs";
import { isCharacter, isMinion } from "./actor-types.mjs";
import { getRace, isMinionRace, racialSavingThrows, subraceName } from "./races.mjs";
import { racesOf } from "./fusion.mjs";
import { grantedTechniqueItems, isTechniqueData, techniqueItemsFrom, whyNoNewTechnique } from "./full-power.mjs";
import { traitAside, transformationQuestion } from "./aside.mjs";
import { unset } from "./deletions.mjs";

/** The Item type a Racial Trait is. */
export const RACIAL_TYPE = "racial";

/** A link written in a Trait's text as `[label](url)`. */
const LINK = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;

/** A Trait's text with its links as their labels - for a tooltip, which shows no link. */
export function plainText(text) {
  return String(text ?? "").replace(LINK, "$1");
}

/**
 * An Option effect's line: "(2)-[Option]:" - choose one - or "(3)-[Multi-Option/2]:" - choose two; with other Keywords beside it too,
 * S-Cells' "(3)-[Permanent, Option]:".
 */
const OPTION_LINE = /^(\(\d+\)-\[(?:[^\]]*?,\s*)?(?:Option|Multi-Option\/\d+)(?:\s*,[^\]]*)?\]):/;

/** Which Option effect an Option is of: its own `optionEffect:`, or its Trait's. */
function optionEffectOf(option, trait = null) {
  return Number(option?.optionEffect) || Number((trait ?? getTrait(option?.optionOf ?? ""))?.optionEffect) || 0;
}

/** Whether an Option chosen on an Item is one of that Option effect's - any, where its Trait says none. */
function optionBelongs(option, item, effect) {
  const mine = optionEffectOf(option, getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? ""));
  return !mine || (mine === effect);
}

/**
 * A Racial Trait's Option effects, as its text prints them, each with how many are chosen and its Options: "(2)-[Option]"
 * one, "(3)-[Multi-Option/2]" two. One with no such line - an older file - is its `optionEffect:` and `options:`.
 */
export function optionGroupsOf(trait) {
  const options = racialOptionsOf(trait?.id);
  if (!options.length) return [];
  const groups = printedLines(trait.text || "").map(line => /^\((\d+)\)-\[(?:[^\]]*?,\s*)?(Option|Multi-Option\/(\d+))(?:\s*,[^\]]*)?\]:/.exec(line))
    .filter(Boolean).map(match => ({ effect: Number(match[1]), count: Number(match[3]) || 1 }));
  if (!groups.length) groups.push({ effect: Number(trait.optionEffect) || 0, count: Math.max(1, Number(trait.options) || 1) });
  return groups.map(group => ({ ...group, options: options.filter(option => (groups.length === 1)
    || (optionEffectOf(option, trait) === group.effect)) })).filter(group => group.options.length);
}

/**
 * An Option's own printed lines, shown under its Option effect: its file's, but for those its Trait prints under a Choice
 * effect - Artificial Warrior's Options each carry their (5) too, which is shown under the (5) alone (the user's).
 */
function optionOwnLines(option, lines) {
  const squash = text => String(text).replace(/^[*\u2022]\s*/, "").replace(/\s+/g, " ").trim();
  const underChoice = new Set();
  for (let at = 0, inChoice = false; at < lines.length; at++) {
    if (/^\(\d+\)-/.test(lines[at])) inChoice = /^\(\d+\)-\[Choice\]/.test(lines[at]);
    else if (inChoice && /^[*\u2022]/.test(lines[at])) underChoice.add(squash(lines[at]));
  }
  // An Option with no text of its own (Bestial Build's Thick Hide and Slender - the user's, 2026-12-13: nothing shown once chosen): its
  // line in its Trait's list, "* Thick Hide [Passive]: ...".
  if (!String(option?.text ?? "").trim()) {
    const name = String(option?.name ?? "").trim();
    const listed = lines.find(each => name && each.replace(/^[*\u2022]\s*/, "").startsWith(`${name} [`));
    return listed ? [listed.replace(/^[*\u2022]\s*/, "")] : [];
  }
  // Its file's lines are one paragraph, read as one printed line: what the Choice prints is taken out of it.
  const own = printedLines(option?.text ?? "");
  const kept = own.map(line => {
    let text = squash(line);
    for (const each of underChoice) if (each && (text !== each) && text.includes(each)) text = text.replace(each, " ").replace(/\s+/g, " ").trim();
    return underChoice.has(text) ? "" : text;
  }).filter(Boolean);
  return kept.length ? kept : own;
}

/** One printed line as HTML: escaped, its links made links. */
function lineHtml(text) {
  return Handlebars.escapeExpression(text).replace(LINK, (whole, label, url) =>
    `<a href="${url}" target="_blank" rel="noopener">${label}</a>`);
}

/**
 * The Options a Choice effect is read by: the Item's own - Warrior of Two Worlds' - or, where its Trait says `choiceOf:`,
 * those chosen on that other Trait of the character's (Eye of the Dragon's, by Quick to Master's Way).
 */
function choicePicked(item) {
  const of = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.choiceOf;
  const source = of ? Array.from(item?.parent?.items ?? []).find(each => each.flags?.["dbu-ttrpg"]?.sourceId === of) : item;
  return (source?.system?.chosen ?? []).filter(entry => entry.key === "option").map(entry => getTrait(entry.value))
    .filter(Boolean);
}

/**
 * A Racial Trait Item's text as shown on the Traits tab: its printed lines, and where it has an Option effect, that line
 * with only what was chosen under it - "(3)-[Option]:" and the Option's own line - not the whole list (the user's).
 * With `live` (the character's sheet): as the site prints it, and what stands now (liveLines). Without, as printed - what
 * reads it for "(N)-" (the sheet's [Constant] lines, the harnesses) keeps it.
 */
export function racialTraitLines(item, live = null) {
  // Rewritten on its Description tab (traitRewritten): that, as written - no uses left or real values drawn into it.
  const own = traitRewritten(item);
  if (own) return [{ html: own, bullet: false, gap: false, rewritten: true }];
  const out = exchangedNamed(item, printedTraitLines(item));
  return live ? liveLines(out, live) : out;
}

/** What a piece of HTML says, tags, entities and spacing aside - a saved editor's copy told from the text it opened on. */
export function htmlWords(html) {
  return String(html ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#0?39;|&apos;/g, "'").replace(/\s+/g, " ").trim();
}

/**
 * A Trait's or Talent's text as its Description tab's editor opens on it (the user's, 2026-12-15: as a Maneuver's, 2026-12-03): its
 * printed lines - what its row unfolds to - a paragraph each, what was chosen for it in them. Its Addendum box not in it (shown apart).
 */
export function traitTextHtml(item) {
  // A list's "*" said "•", as its row draws it.
  return exchangedNamed(item, printedTraitLines(item)).filter(line => line.html && !line.gap && !line.addendum)
    .map(line => `<p>${line.bullet ? line.html.replace(/^[*\u2022]\s*/, "\u2022 ") : line.html}</p>`).join("");
}

/**
 * Its text rewritten on its Description tab (marked `descriptionRewritten` as it is saved there changed - item-talent-sheet.mjs): the HTML
 * saved; "" otherwise - and then its printed text stands, following its file. Emptied, the printed text again. The description an Item was
 * gained with is never read as a rewrite.
 */
export function traitRewritten(item) {
  if (!item?.flags?.["dbu-ttrpg"]?.descriptionRewritten) return "";
  const own = String(item?.system?.description ?? "").trim();
  if (!own || (htmlWords(own) === htmlWords(traitTextHtml(item)))) return "";
  return own;
}

/**
 * A Factor Trait exchanged for a Racial Trait (race-traits.mjs `exchangedFor`): what it replaced named in brackets after its name, as a
 * Factor Trait that replaces a Primary prints it - "Dormant Saiya Power (Body) [Blood of the Warrior]:" (the user's, 2026-11-27). Not where
 * its text names one already (Alternative Warrior Race's "[Powerful Physique]").
 */
function exchangedNamed(item, lines) {
  const replaced = getTrait(String(item?.flags?.["dbu-ttrpg"]?.exchangedFor ?? ""));
  if (!replaced || !item?.system?.factor) return lines;
  const at = lines.findIndex(line => line.html && !line.gap && !line.addendum);
  if (at < 0) return lines;
  const head = /^([^:]*?\))(\s*):/.exec(lines[at].html);
  if (!head || /\[[^\]]*\]\s*$/.test(head[1])) return lines;
  const named = `${head[1]} [${lineHtml(replaced.name)}]:`;
  return lines.map((line, index) => (index === at) ? { ...line, html: named + line.html.slice(head[0].length) } : line);
}

/**
 * The text a Trait's Item shows: a Transformation's Trait's read from its file every time, as its script is (transformations.mjs
 * transformationTraitScript) - a fix to its file reaches a character who has it already (the user's, 2026-11-29); any other's, its own
 * Item's, as it was copied in.
 */
export function traitTextOf(item) {
  const own = String(item?.system?.text ?? "");
  if (!item?.system?.transformation) return own;
  const file = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  return (file?.text !== undefined) ? String(file.text) : own;
}

function printedTraitLines(item) {
  const picked = (item?.system?.chosen ?? []).filter(entry => entry.key === "option")
    .map(entry => getTrait(entry.value)).filter(Boolean);
  const choices = choicePicked(item);
  const file = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  const addendum = String(file?.addendum ?? "").trim();
  // The box's own text, where an Item made before it had a place of its own still carries it after its Addendum effect - left out,
  // shown folded below instead.
  const printed = printedLines(traitTextOf(item));
  const lines = [];
  for (let at = 0, inBox = false; at < printed.length; at++) {
    if (/^\(\d+\)-/.test(printed[at])) inBox = false;
    const own = (addendum && /^\(\d+\)-\[Addendum\]/.test(printed[at])) ? printed[at].replace(/(box below\.).*$/, "$1") : printed[at];
    if (!inBox) lines.push(own);
    if (addendum && /^\(\d+\)-\[Addendum\]/.test(printed[at])) inBox = true;
  }
  const out = [];
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at];
    const option = picked.length && OPTION_LINE.exec(line);
    // A Choice effect - "Depending on your choice for the Option effect of this Trait, gain the following effect" - shows
    // the one that goes with the Option chosen (Warrior of Two Worlds'), or with another Trait's (Eye of the Dragon's).
    const choice = choices.length && /^(\(\d+\)-\[Choice\]):/.exec(line);
    if (!option && !choice) {
      out.push({ html: lineHtml(line), bullet: /^[*\u2022]/.test(line), gap: !line });
      continue;
    }
    out.push({ html: lineHtml(`${(option || choice)[1]}:`), bullet: false, gap: false });
    // The list after it - blank lines around it, and what follows it up to the next effect (Construct's "You are
    // Unnatural") - read off, and left out but what was chosen.
    const list = [];
    while ((at + 1 < lines.length) && !/^\(\d+\)-/.test(lines[at + 1])) list.push(lines[++at]);
    if (option) {
      // Only this Option effect's own - Technological Being has two (the user's).
      const effect = Number(/\d+/.exec(option[1])[0]);
      const mine = picked.filter(each => optionBelongs(each, item, effect));
      for (const chosen of mine) {
        out.push({ html: lineHtml(`*${optionOwnLines(chosen, lines).join(" ")}`), bullet: true, gap: false });
      }
      // Fewer chosen than it asks - one left blank (the user's, 2026-11-28): the rest of its list still shown, what may yet be chosen.
      const asks = optionGroupsOf(file).find(group => group.effect === effect)?.count ?? 1;
      if (mine.length < asks) {
        for (const entry of list.filter(each => each && !mine.some(chosen => each.replace(/^[*•]\s*/, "").startsWith(`${chosen.name} [`)))) {
          out.push({ html: lineHtml(entry), bullet: /^[*•]/.test(entry), gap: false });
        }
      }
    }
    else {
      for (const entry of list.filter(each => choices.some(chosen =>
        each.replace(/^[*\u2022]\s*/, "").startsWith(`${chosen.name} [`)))) {
        out.push({ html: lineHtml(entry), bullet: true, gap: false });
      }
    }
    if (list.length && !list[list.length - 1]) out.push({ html: "", bullet: false, gap: true });
  }
  // Its Addendum effect's text box - Roomy Biology's "Inner Room" - after its effects, folded: opened by its title (the user's). One that
  // is an Option's alone (`addendumOption` - Artificial Warrior's Pursuit of Perfection) only where that Option is the one chosen.
  const boxOption = String(file?.addendumOption ?? "").trim().toLowerCase();
  if (addendum && (!boxOption || picked.some(chosen => String(chosen.name ?? "").trim().toLowerCase() === boxOption))) {
    out.push({ addendum: { title: String(file.addendumTitle ?? "Addendum"),
      lines: printedLines(addendum).map(line => ({ html: lineHtml(line), bullet: /^[*\u2022]/.test(line), gap: !line })) } });
  }
  return out;
}

/**
 * The Maneuvers a Trait's own effects open - `allow maneuver.<id>` in its file or in its chosen Options' (Class Up's Choice
 * Maneuvers, the user's 2026-11-27) - listed under it on the Traits tab as a `fromTrait` Maneuver is.
 */
export function maneuversOpenedBy(item) {
  const files = [getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? ""),
    ...(item?.system?.chosen ?? []).filter(entry => entry.key === "option").map(entry => getTrait(entry.value))].filter(Boolean);
  return new Set(files.flatMap(file => [...String(file.script ?? "").matchAll(/\ballow\s+maneuver\.([\w-]+)\s*;/g)].map(match => match[1])));
}

/**
 * One printed effect of a Trait's (or Talent's) Item, as its text has it - "(4)-[Triggered, 1/Encounter]: When you target
 * ..." - for the hover wherever that effect is chosen (the user's). An Option or Choice effect with what was chosen for
 * it. "" where the text has no such line.
 */
export function effectLineOf(item, n) {
  const number = Number(n);
  if (!item || !number) return "";
  const lines = printedLines(traitTextOf(item));
  const at = lines.findIndex(line => line.startsWith(`(${number})-`));
  if (at < 0) return "";
  const line = lines[at];
  const kind = /^(\(\d+\)-\[(?:[^\]]*?,\s*)?(Option|Multi-Option\/\d+|Choice)(?:\s*,[^\]]*)?\]):/.exec(line);
  const picked = (kind?.[2] === "Choice") ? choicePicked(item)
    : (item.system?.chosen ?? []).filter(entry => entry.key === "option").map(entry => getTrait(entry.value)).filter(Boolean);
  // Its list too - "you may either:" and each "*" under it, up to the next effect (the user's, 2026-12-13: Dangerous Grab (5)'s hover
  // stopped at "either:").
  if (!kind || !picked.length) {
    const list = [];
    for (let next = at + 1; (next < lines.length) && !/^\(\d+\)-/.test(lines[next]); next++) {
      if (/^[*\u2022]/.test(lines[next])) list.push(lines[next].replace(/^[*\u2022]\s*/, "\u2022 "));
    }
    return plainText([line, ...list].join(" "));
  }
  if (kind[2] !== "Choice") {
    return plainText(`${kind[1]}: ${picked.filter(option => optionBelongs(option, item, number))
      .map(option => optionOwnLines(option, lines).join(" ")).join(" ")}`);
  }
  // Its own list, up to the next effect - Class of the Watcher has two Choice effects, one after the other.
  const after = lines.slice(at + 1);
  const end = after.findIndex(each => /^\(\d+\)-/.test(each));
  const bullets = (end < 0 ? after : after.slice(0, end)).filter(each => /^[*\u2022]/.test(each))
    .map(each => each.replace(/^[*\u2022]\s*/, ""))
    .filter(each => picked.some(option => each.startsWith(`${option.name} [`)));
  return plainText(`${kind[1]}: ${bullets.join(" ")}`);
}

/** A triggered effect's printed line, from the registry entry offering it - its Item and its `effect N`. */
export function entryEffectLine(entry) {
  const item = entry?.sourceUuid ? fromUuidSync(entry.sourceUuid) : null;
  const n = entry?.program?.blocks?.[0]?.modifiers?.effect;
  if (n) return changedEffectLine(item, effectLineOf(item, n)) || effectLineOf(item, n);
  // A text not written as numbered effects - an older Talent's, Power of the Z-Warrior's - is shown whole.
  const lines = printedLines(traitTextOf(item));
  return lines.some(line => /^\(\d+\)-/.test(line)) ? "" : plainText(lines.join(" "));
}

/**
 * An effect that only changes another's Keywords, whose own block does that other effect so changed - Wild Side Awakened (2) running
 * Majin Mishaps (4) at [1/Round, 3/Encounter]: on its box's hover, what it does - that effect's line, its Keywords as changed, and by
 * what (the user's, 2026-12-12: "what does this do?"). "" for any other line, or where the effect it names is not found.
 */
export function changedEffectLine(item, line) {
  const match = KEYWORD_CHANGE.exec(String(line ?? "").trim());
  if (!match) return "";
  const [, by, ordinal, named, lose, gain = ""] = match;
  const n = Number(/^(\d+)/.exec(ordinal)?.[1]) || ORDINAL_WORDS[ordinal.toLowerCase()] || 0;
  const name = named.replace(/\s+(?:Factor\s+)?(?:Trait|Talent)$/i, "").trim().toLowerCase();
  const isNamed = each => String(each ?? "").trim().toLowerCase() === name;
  // Theirs first, then its file - the first of that name with that effect (Majin Mishaps' counter mark shares its name).
  const own = [...Array.from(item?.parent?.items ?? []).filter(each => isNamed(each.name) || isNamed(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.name)),
    ...allTraits().filter(trait => isNamed(trait.name)).map(trait => ({ system: { text: trait.text ?? "" } }))]
    .map(each => effectLineOf(each, n)).find(Boolean) ?? "";
  const head = /^\((\d+)\)-\[([^\]]*)\]:\s*/.exec(own);
  if (!head) return "";
  const keywords = changedKeywords(head[2], [{ lose: lose.trim(), gain: gain.trim() }]);
  return `${named.trim()} (${head[1]})-[${keywords}]: ${own.slice(head[0].length)} (${item?.name ?? "This"} (${by}) changes its Keywords)`;
}

/** A character's Trait's printed effect, by the Trait's id - its own Item's text, or the file's. */
export function traitEffectLine(actor, traitId, n) {
  const item = Array.from(actor?.items ?? []).find(each => each.flags?.["dbu-ttrpg"]?.sourceId === traitId);
  return effectLineOf(item ?? { system: { text: getTrait(traitId)?.text ?? "" } }, n);
}

/**
 * Which Traits write a Slot, and in which numbered effect - {id, n}, read once off their scripts (a block's `[... effect N]` header and
 * the names its lines use).
 */
let slotWriters = null;
function writersOf(slot) {
  if (!slotWriters) {
    slotWriters = new Map();
    for (const trait of allTraits()) {
      let n = 0;
      let said = 0;
      for (const raw of String(trait.script ?? "").split(/\r?\n/)) {
        const line = raw.trim();
        // A block's number - its header's `effect N`, else the "# (N) ..." comment that opens it.
        const comment = /^#\s*\((\d+)\)/.exec(line);
        if (comment) n = said = Number(comment[1]) || 0;
        if (!line || line.startsWith("#")) continue;
        if (line.startsWith("[")) {
          n = Number(/\beffect\s+(\d+)/.exec(line)?.[1]) || said;
          said = 0;
          continue;
        }
        for (const [name] of line.matchAll(/[A-Za-z]\w*(?:\.\w+)+/g)) {
          const list = slotWriters.get(name) ?? [];
          if (!list.some(entry => (entry.id === trait.id) && (entry.n === n))) list.push({ id: trait.id, n });
          slotWriters.set(name, list);
        }
      }
    }
  }
  return slotWriters.get(slot) ?? [];
}

/**
 * The printed effect that gives a Slot - a question's hover in the attack window (the user's, 2026-12-04: "la linea del efecto con el
 * hover"): the one of the character's own Traits that writes it, else the only one there is; "" where none says.
 */
export function slotEffectLine(actor, slot) {
  const writers = writersOf(slot);
  if (!writers.length) return "";
  const owned = new Set(Array.from(actor?.items ?? []).map(item => item.flags?.["dbu-ttrpg"]?.sourceId).filter(Boolean));
  const pick = writers.find(entry => owned.has(entry.id)) ?? writers.find(entry => entry.n) ?? writers[0];
  const numbered = pick.n ? traitEffectLine(actor, pick.id, pick.n) : "";
  if (numbered) return numbered;
  // A text not written as numbered effects is shown whole.
  const lines = printedLines(getTrait(pick.id)?.text ?? "");
  return lines.some(line => /^\(\d+\)-/.test(line)) ? "" : plainText(lines.join(" "));
}

/** A list header - `a, b` or a single value - as a list. */
const listOf = raw => [].concat(raw ?? []).flatMap(entry => String(entry).split(",")).map(id => id.trim()).filter(Boolean);

/** Every Racial Trait there is to take, a Racial Factor's Factor Traits with them - their Options are not. */
export function racialTraitFiles() {
  return [...traitsOfKind("races"), ...traitsOfKind("factors").filter(trait => trait.owner)]
    .filter(trait => !trait.optionOf);
}

/** A Racial Trait's Options - or a Talent's - in the order its text lists them (their `order:`), not by name (the user's). */
export function racialOptionsOf(id) {
  return [...traitsOfKind("races"), ...traitsOfKind("factors"), ...traitsOfKind("talents"), ...traitsOfKind("other"),
    ...traitsOfKind("transformations")]
    .filter(trait => trait.optionOf === id)
    .sort((a, b) => (orderOf(a) - orderOf(b)) || a.name.localeCompare(b.name));
}

/** A Racial Factor, by its id - its own file, traits/factors/<factor>.dbu. */
export function racialFactor(id) {
  const factor = id ? getTrait(id) : null;
  return ((factor?.kind === "factors") && !factor.owner) ? factor : null;
}

/** A Racial Factor's name, from its id - one the site keeps as Homebrew (`homebrew: yes`), said. */
export function factorName(id) {
  const factor = racialFactor(id);
  return factor ? `${factor.name}${factor.homebrew ? " (Homebrew)" : ""}` : (id ?? "");
}

/** What a Racial Factor asks for, as its page lists it - shown, never enforced. */
export function factorSummary(id) {
  const factor = racialFactor(id);
  if (!factor) return "";
  const said = value => [].concat(value ?? []).join(", ").trim();
  return [plainText(factor.description ?? "").trim(),
    said(factor.requirement) ? `Racial Requirement: ${said(factor.requirement)}` : "",
    said(factor.maximumFactor) ? `Maximum Factor: ${said(factor.maximumFactor)}` : "",
    said(factor.prerequisites) ? `Prerequisite(s): ${said(factor.prerequisites)}` : "",
    plainText(said(factor.note))].filter(Boolean).join(" \u00b7 ");
}

/** The Factor a Trait's file or Item is a Factor Trait of, or "". */
export function factorOf(trait) {
  if (trait?.system) return String(trait.system.factor ?? "");
  return (trait?.kind === "factors") ? String(trait.owner ?? "") : "";
}

/** A race, as the words a Factor's text names it by: its id and its name, lower case. */
function raceWords(race) {
  return [String(race ?? ""), raceName(race)].map(word => word.trim().toLowerCase()).filter(Boolean);
}

/**
 * A Racial Factor's Racial Requirement, read: "Any", with what it excepts - "Any (Except Android, Robot, or
 * Bio-Android)" - or the races it names ("Saiyan").
 */
function requirementOf(factor) {
  const text = [].concat(factor?.requirement ?? []).join(", ").trim();
  // One of them, where the Factor says several: "Saibamen" is the Saibaman's.
  const names = list => list.split(/,|\bor\b|\band\b/i).map(each => each.trim().toLowerCase().replace(/men$/, "man")).filter(Boolean);
  // "Any Minion Race" (Minion No More's): a Minion Race, whichever - not any race.
  if (/^any minion races?$/i.test(text)) return { any: false, races: [], except: [], minionRaces: true };
  const any = /^any\b/i.exec(text);
  if (any) return { any: true, races: [], except: names((/\(except([^)]*)\)/i.exec(text) ?? [])[1] ?? "") };
  return { any: false, races: names(text), except: [] };
}

/**
 * Whether a Factor Trait is one this race may take, by its Factor's Racial Requirement, a race it is for alone ("Saiyan
 * Factor Trait") and its Factor's `nameExcludesRace` - Alternate Upbringing's "if your Race is in the name of that Factor
 * Trait". Only to order the list: nothing is refused (the user's).
 */
function factorTraitFits(factorId, onlyRace, name, race, slots = null) {
  const factor = racialFactor(factorId);
  const words = raceWords(race);
  if (!factor || !words.length) return false;
  if (onlyRace && !words.includes(String(onlyRace).toLowerCase())) return false;
  const { any, races, except, minionRaces } = requirementOf(factor);
  // "Gain the Alternate Upbringing Factor, ignoring its Racial Requirements" (Enhanced Organism's).
  const ignored = slots?.[`factor.ignoreRequirement.${factorId}`] === true;
  if (minionRaces) return ignored || isMinionRace(race);
  if (!ignored && (any ? except.some(each => words.includes(each)) : !races.some(each => words.includes(each)))) return false;
  if (factor.nameExcludesRace && words.includes(String(name ?? "").replace(/-Raised$/i, "").trim().toLowerCase())) return false;
  return true;
}

/**
 * Where a Trait's group stands (the user's order): this character's race's; then the Racial Factors for their race alone,
 * and those for any race they may take; then every other race's; then every other Racial Factor's.
 */
function groupRank(trait, race, slots = null) {
  const factor = factorOf(trait);
  // Another race's: the common races first, then the Minion Races - each by name (the user's).
  if (!factor) {
    const owner = (trait?.system ? trait.system.race : trait?.owner) ?? "";
    return (owner === race) ? 0 : isMinionRace(owner) ? 3.5 : 3;
  }
  const onlyRace = trait?.system ? trait.system.race : trait?.race;
  if (!factorTraitFits(factor, onlyRace, trait?.name, race, slots)) return 4;
  return requirementOf(racialFactor(factor)).any ? 2 : 1;
}

/** Its group's name, to order by: the race's, or the Racial Factor's. */
function groupName(trait) {
  const factor = factorOf(trait);
  return factor ? factorName(factor) : raceName(trait?.system ? trait.system.race : trait?.owner);
}

/** A race's display name, from its id. */
export function raceName(id) {
  return getRace(id)?.name ?? id ?? "";
}

/** 1st, 2nd, 3rd, 4th ... */
export function ordinal(n) {
  const tens = n % 100;
  const suffix = ((tens >= 11) && (tens <= 13)) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
  return `${n}${suffix}`;
}

/** Where a Racial Trait stands among its race's - its `order:`, as the race's page prints them; unnumbered ones last. */
function orderOf(trait) {
  const order = Number(trait?.order);
  return Number.isFinite(order) ? order : Number.MAX_SAFE_INTEGER;
}

/**
 * Every Racial Trait there is, in the order the picker and the list show them (the user's): this character's race's; the
 * Racial Factors for their race alone, then those for any race they may take; every other race's; every other Racial
 * Factor's - races and Factors each by their own name (not the Trait's), each one's Traits in the order its page prints
 * them.
 */
/**
 * Why a Racial Trait is not one this character would take, or "" - another race's, a Racial Factor whose Racial
 * Requirement they do not meet, another Subrace's. Only said, and shown dimmed on the Add Racial Trait list: it may be
 * taken all the same (the user's).
 */
export function racialTraitUnfit(trait, race, subrace = "", slots = null) {
  const rank = groupRank(trait, race, slots);
  if (rank === 3) return "Another race's";
  if (rank === 4) return "Its Racial Factor's Racial Requirement is not met";
  if (trait?.subrace && subrace && (trait.subrace !== subrace)) return "Another Subrace's";
  return "";
}

/**
 * Minion Creation, Step 2: "they only possess the Primary Racial Traits (ignoring Subrace Traits) for that Race and either two
 * Secondary Racial Traits or one Secondary Racial Trait and one Subrace Trait." A Minion's own race's (not a Duplicate's - a copy of
 * its Master's): why one more Secondary or Subrace Trait is past that, or "". `held` the Trait files it has. Said, and dimmed on the
 * Add Racial Trait list; taken all the same if picked. None for a Minion Race (Minion Races): it "maintains all of their Race's Racial
 * Traits, instead of having to choose between them".
 */
export function minionRacialUnfit(trait, actor, held = []) {
  // A Racial Factor for no Minion - Minion No More's "Prerequisite(s): You are not a Minion." (its `notMinion`): dimmed on a Minion's list.
  // A Fusion of Minions too ("the resultant Fusion is also a Minion").
  if (isMinion(actor) && (racialFactor(factorOf(trait))?.notMinion === true)) return "Its Racial Factor's Prerequisite is not met: you are a Minion";
  if ((actor?.type !== "minion") || actor.system?.duplicate || factorOf(trait) || isMinionRace(actor.system?.race)) return "";
  const race = actor.system?.race ?? "";
  const kindOf = each => (each?.subrace ? "subrace" : ((each?.importance === "secondary") ? "secondary" : "primary"));
  const kind = kindOf(trait);
  if ((kind === "primary") || ((trait?.owner ?? "") !== race)) return "";
  const others = held.filter(each => each && (each.id !== trait.id) && !factorOf(each) && ((each.owner ?? "") === race)).map(kindOf);
  if (others.filter(each => each !== "primary").length >= 2) {
    return "A Minion has two Secondary Racial Traits, or one and a Subrace Trait, at most";
  }
  if ((kind === "subrace") && others.includes("subrace")) return "A Minion has one Subrace Trait at most";
  return "";
}

/** The same for an Other Trait: Evolution Traits are the Arcosians' alone (the user's). */
export function otherTraitUnfit(trait, race) {
  // A race, or a Fusion's Races (fusion.mjs racesOf) - fit where any is.
  if ((trait?.owner === "evolution") && ![race].flat().includes("arcosian")) return "Arcosians' alone";
  // A Stand Out Trait's "[Prerequisite]: Alien Race" (`requiresRace:`) - said, never enforced.
  const wanted = listOf(trait?.requiresRace);
  if (wanted.length && !wanted.some(each => [race].flat().includes(each))) {
    return `Prerequisite: ${wanted.map(each => each.charAt(0).toUpperCase() + each.slice(1)).join(" or ")} Race`;
  }
  return "";
}

/** Ordered for the picker: the character's own race's first - a Fusion's, any of its Races' (an array) - then by race name. */
export function racialTraitsInOrder(race, traits = racialTraitFiles(), slots = null) {
  const races = [race].flat().length ? [race].flat() : [""];
  const rank = trait => Math.min(...races.map(each => groupRank(trait, each, slots)));
  return traits.slice().sort((a, b) =>
    (rank(a) - rank(b))
    || groupName(a).localeCompare(groupName(b))
    || (orderOf(a) - orderOf(b))
    || a.name.localeCompare(b.name));
}

/** What the rules call a Racial Trait: its Category (Body/Mind), and Primary or Secondary - a Subrace's is Primary. */
export function racialTraitKind(trait) {
  const importance = trait?.subrace ? "primary" : String(trait?.importance ?? "");
  return [String(trait?.category ?? ""), importance].filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" · ");
}

/**
 * The race (and Subrace) a Racial Trait belongs to, as read - a Factor Trait's Racial Factor, "Ancient Saiyan (Factor)",
 * and the race it is for alone where it is: "Mutation (Factor) - Saiyan".
 */
export function racialTraitRace(race, subrace = "", factor = "") {
  if (factor) return [`${factorName(factor)} (Factor)`, race ? raceName(race) : ""].filter(Boolean).join(" - ");
  return [raceName(race), subrace ? (subraceName(race, subrace) || subrace) : ""].filter(Boolean).join(" - ");
}

/** The Racial Trait Items a character has, in the picker's order: own race's first, then by race name, then as printed. */
export function ownedRacialTraits(actor) {
  // A Fusion's: every one of its Races' first (fusion.mjs racesOf).
  const races = racesOf(actor).length ? racesOf(actor) : [actor?.system?.race];
  const slots = actor?.system?.effects?.slots;
  const fileOf = item => getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  // A Factor Trait that replaces a Racial Trait of theirs by name - From Goop's "[Majin Regeneration]" - stands where that one would (the
  // user's): its race's group, its order. One exchanged from a race Trait's row stands where that one did, whichever it was (the
  // user's, 2026-11-27: `exchangedFor`).
  const place = item => {
    const replaced = getTrait(item.flags?.["dbu-ttrpg"]?.exchangedFor ?? "") || races.map(race => replacedTraitOf(fileOf(item), race)).find(Boolean);
    return replaced ? { rank: 0, group: groupName(replaced), order: orderOf(replaced) + 0.5 }
      : { rank: Math.min(...races.map(race => groupRank(item, race, slots))), group: groupName(item), order: orderOf(fileOf(item)) };
  };
  return Array.from(actor?.items ?? []).filter(item => (item.type === RACIAL_TYPE) && !isOtherTrait(item) && !item.system?.transformation)
    .sort((a, b) => {
      const [one, two] = [place(a), place(b)];
      return (one.rank - two.rank) || one.group.localeCompare(two.group) || (one.order - two.order) || a.name.localeCompare(b.name);
    });
}

/** The Racial Trait of this race a Factor Trait names in brackets to replace - "From Goop (Body) [Majin Regeneration]:" - or null. */
/**
 * Biological Weapon (1): "Upon gaining this Factor Trait, create and gain a Signature Technique with a TP Cost up to the maximum TP Cost
 * for a Signature Technique at your current base Tier of Power" - on the Techniques list, that many of its TP free (none of yours spent
 * up to it), opened to be built. Kept as gained: nothing takes it away with the Trait.
 */
async function grantSignature(actor, item, name) {
  const { tierTpCap } = await import("./technique.mjs");
  const cap = tierTpCap(actor.system?.baseTierOfPower);
  const [made] = await actor.createEmbeddedDocuments("Item", [{ name, type: "maneuver", img: "icons/magic/lightning/bolt-strike-blue.webp",
    flags: { "dbu-ttrpg": { grantedSignature: item.id } },
    system: { type: "standard", attacking: true, requiresTarget: true, tags: ["signature"], signature: { level: "super", freeTP: cap } } }]);
  // Said, its sheet not opened: nothing opens by itself as a Trait is gained (the owner's, 2026-12-22).
  if (made) ui.notifications.info(`${item.name}: ${made.name} is on your Techniques, to build - up to ${cap} TP, none of yours spent.`);
}

export function replacedTraitOf(file, race) {
  if (!file || !factorOf(file) || !race) return null;
  // Up to its first "(Category) [Trait]:" - its name may have a colon of its own (Genetic Focus: Android).
  const named = /^[^\n]*?\)\s*\[([^\]]+)\]\s*:/.exec(String(file.text ?? "").trim())?.[1]?.trim().toLowerCase();
  if (!named) return null;
  return racialTraitFiles().find(each => !factorOf(each) && (each.owner === race) && (String(each.name).toLowerCase() === named)) ?? null;
}

/**
 * The Other Traits' groups, as their lists name them: Evolution Traits are the Arcosians' own; Vocations are any race's -
 * Vocation Training gives one, and so does Konatsian-Raised (the user's).
 */
export const OTHER_GROUPS = Object.freeze({
  evolution: "Evolution · Arcosian",
  villainous: "Villainous",
  vocation: "Vocation",
  bestial: "Bestial",
  monstrous: "Monstrous",
  // Given by the Cyborg Factor Trait (Cybernetic Enhancement) - the site's update, 2026-12-17.
  cybernetic: "Cybernetic",
  // Given by More than a Minion (Minion No More) - the site's update, 2026-12-18.
  "stand-out": "Stand Out",
  // Given by Settings' Fission (fission.mjs), and anybody's to pick (the owner's, 2026-12-22).
  fission: "Fission",
  "pseudo-bestial": "Pseudo-Bestial · Wild Child",
  // A Fusion's: given as it is fused (fusion-make.mjs), never picked.
  "fusion-method": "Fusion Method",
  "fusion-modifier": "Fusion Modifier",
  // A Fusion of the Metamoran Fusion Dance gone wrong: Plump or Frail (fusion-dance.mjs).
  "fusion-dance": "Fusion Dance"
});

/** The Other Traits' groups given by fusing - its Method Trait, its Fusion Modifiers, Plump or Frail - never offered in the picker. */
export const FUSION_TRAIT_GROUPS = Object.freeze(["fusion-method", "fusion-modifier", "fusion-dance"]);

/**
 * Bestial Limit: "You cannot benefit from more than 4 Bestial Traits at any one time. If an effect would give you access to an
 * additional Bestial Trait(s), you must choose a Bestial Trait(s) to stop applying the effects of while you possess that Bestial
 * Trait(s)."
 */
export const BESTIAL_LIMIT = 4;

/**
 * The Other Traits' groups held to a number at once: the Bestial Limit, and the Cybernetic Limit (the site's update, 2026-12-17) - "You
 * cannot benefit from more than 4 Cybernetic Traits at any one time", in the same words. Set aside the same way (`bestialOff`).
 */
export const GROUP_LIMITS = Object.freeze({ bestial: BESTIAL_LIMIT, cybernetic: 4 });

/** An Other Trait Item's group, by its own or its file's. */
function otherGroupOf(item) {
  if (item?.type !== RACIAL_TYPE) return "";
  return item.system?.other || getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.owner || "";
}

/** A Bestial Trait's Item. */
export function isBestial(item) {
  return otherGroupOf(item) === "bestial";
}

/**
 * Set aside by the Bestial Limit - its flag names the Bestial Trait it gave way to, "while you possess" that one: off while that
 * one is still held (registry.mjs, which skips it), applied again once it is gone.
 */
export function bestialOff(item, items) {
  const by = item?.flags?.["dbu-ttrpg"]?.bestialOff;
  return Boolean(by) && Array.from(items ?? []).some(other => other.id === by);
}

/**
 * A Bestial Trait gained past the 4: which stops applying, asked of whoever made the change - any of them, the new one too; backed
 * out of, the new one. Again while more than 4 apply.
 */
export async function bestialLimit(actor, added) {
  // And the Cybernetic Limit, the same (GROUP_LIMITS).
  const group = otherGroupOf(added);
  const most = GROUP_LIMITS[group];
  if (!actor || !most) return;
  const { askPlayerChoice } = await import("./chat.mjs");
  for (;;) {
    const applying = Array.from(actor.items ?? []).filter(item => (otherGroupOf(item) === group) && !traitAside(item, actor.items, actor));
    if (applying.length <= most) return;
    const picked = await askPlayerChoice(actor, `${actor.name}: ${otherGroupName(group)} Limit - ${most} at most; which stops applying?`,
      applying.map(item => ({ value: item.id, label: (item.id === added.id) ? `${item.name} (just gained)` : item.name })));
    const off = applying.find(item => item.id === picked) ?? applying.find(item => item.id === added.id);
    if (!off) return;
    await off.setFlag("dbu-ttrpg", "bestialOff", added.id);
  }
}

/** An Other Trait's group, as named - or the folder's name where it is a new one. */
export function otherGroupName(group) {
  const key = String(group ?? "");
  return OTHER_GROUPS[key] ?? (key.charAt(0).toUpperCase() + key.slice(1));
}

/**
 * Villainous Traits (the Adversaries page): an Adversary's, by its Category - the page's examples, files in
 * traits/other/villainous/, and those of the ARC's own making, a name and a text (the user's). Kept apart from the Other
 * Traits' list and picker: theirs is a list of its own, above the Racial Traits and on the Adversary tab.
 */
export const VILLAINOUS = "villainous";

/** Whether a racial Item is a Villainous Trait. */
export function isVillainous(item) {
  return (item?.system?.other === VILLAINOUS) || (getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.owner === VILLAINOUS);
}

/** The Villainous Traits an Adversary has, in the order they were gained. */
export function ownedVillainousTraits(actor) {
  return Array.from(actor?.items ?? []).filter(item => (item.type === RACIAL_TYPE) && isVillainous(item))
    .sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0));
}

/** The page's example Villainous Traits, for the picker, by name. */
export function villainousTraitFiles() {
  return traitsOfKind("other").filter(trait => trait.owner === VILLAINOUS).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * A Villainous Trait of the ARC's own (the user's): "make dynamic Villainous Traits that fit your specific Adversary" - its name
 * and its text, nothing it does by itself: its numbers are written as Custom Buffs.
 */
export async function addCustomVillainousTrait(actor, name, text) {
  const title = String(name ?? "").trim();
  if (!title) return null;
  const body = String(text ?? "").trim();
  const [made] = await actor.createEmbeddedDocuments("Item", [{ name: title, type: RACIAL_TYPE,
    img: "icons/sundries/books/book-red-exclamation.webp",
    flags: { "dbu-ttrpg": { villainousCustom: true } },
    system: { description: body, text: body ? `${title}: ${body}` : title, script: "", other: VILLAINOUS } }]);
  return made ?? null;
}

/** Whether a racial Item is an Other Trait - Evolution, Bestial, Monstrous - by its group or its file's folder. */
export function isOtherTrait(item) {
  return Boolean(item?.system?.other) || (getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.kind === "other");
}

/** The Other Traits a character has: by group, as named above, then by name. */
export function ownedOtherTraits(actor) {
  const group = item => item.system?.other || getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.owner || "";
  const rank = item => { const at = Object.keys(OTHER_GROUPS).indexOf(group(item)); return (at < 0) ? 99 : at; };
  return Array.from(actor?.items ?? []).filter(item => (item.type === RACIAL_TYPE) && isOtherTrait(item) && !isVillainous(item)
    && !item.system?.transformation)
    .sort((a, b) => (rank(a) - rank(b)) || a.name.localeCompare(b.name));
}

/** Every Other Trait there is, for its picker: by group, then by name. */
export function otherTraitsInOrder() {
  const rank = trait => { const at = Object.keys(OTHER_GROUPS).indexOf(trait.owner ?? ""); return (at < 0) ? 99 : at; };
  // Not an Option of one - Bestial Build's Thick Hide - which is chosen as that one is gained.
  // Nor a Villainous Trait: an Adversary's, offered on its own (villainousTraitFiles).
  // Nor a Fusion's Method Trait or Fusion Modifier: given as it is fused (fusion-make.mjs).
  return traitsOfKind("other").filter(trait => !trait.optionOf && (trait.owner !== VILLAINOUS) && !FUSION_TRAIT_GROUPS.includes(trait.owner))
    .sort((a, b) => (rank(a) - rank(b)) || a.name.localeCompare(b.name));
}

/** A label as a choice's value: "Enormous" -> "enormous". */
const slug = label => String(label ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * `uniqueRestrictionChoices: <restriction>=<choice>; ...` - what a Restriction it gives with a Unique Ability is applied with, written
 * by its giver: Vampire's Specific Form, "Small Size Category and Winged Beast Bestial Trait" (`specific-form=small|winged-beast`).
 */
function restrictionChoicesOf(trait) {
  return Object.fromEntries(String(trait?.uniqueRestrictionChoices ?? "").split(";").map(each => each.split("=").map(part => part.trim()))
    .filter(([key, value]) => key && value));
}

/** What a `choose:` header offers, as [value, label] pairs - Shapeshift's window too (chat.mjs shapeOffers). */
export async function choicesFor(kind, source = null, { actor = null, earlier = [], counted = [] } = {}) {
  // A Skill, any - or one the character has 2+ Skill Ranks in, the Rank just chosen counted (Functional Purpose's) - less
  // what `chooseExcept:` names ("You cannot choose Perception for either choice").
  if ((kind === "skill") || (kind === "skillRanked")) {
    const { default: DBUCharacterData } = await import("./data/actor-character.mjs");
    const except = new Set(listOf(source?.chooseExcept).map(each => each.toLowerCase()));
    // Or only those of one Attribute - Intelligent Fighter's "a Skill that uses Insight as its Attribute" - or of either of two (Skills
    // of a Genius's "Skills that use Scholarship or Insight").
    const attributes = listOf(source?.chooseAttribute).map(each => each.toLowerCase());
    // `counted`: Ranks the character's Skills already show from this very choice (its Trait on them already - its pencil), not counted twice.
    const ranks = key => (Number(actor?.system?.skills?.[key]?.ranks) || 0) + earlier.filter(each => each === key).length
      - counted.filter(each => each === key).length;
    const skills = Object.entries(actor?.system?.skillTable ?? DBUCharacterData.SKILLS).filter(([key]) => !except.has(key.toLowerCase()))
      .filter(([, skill]) => !attributes.length || attributes.includes(skill.attribute))
      .filter(([key]) => (kind === "skill") || (ranks(key) >= 2))
      // A second Skill chosen after a first is another one - Practiced's "2 different Skills".
      .filter(([key]) => (kind !== "skill") || !earlier.includes(key))
      .map(([key, skill]) => [key, skill.label]);
    // "A Skill you have 2+ Skill Ranks in": None too, applying it to no Skill - never the question refused for having none (the user's,
    // 2026-11-27). Its lines with that choice left out of the script (fillChoice).
    return (kind === "skillRanked") ? [["", "None"], ...skills] : skills;
  }
  // An Attribute - More than a Minion (2)'s "choose 2 Attributes": a second one another one.
  if (kind === "attribute") {
    const { default: DBUCharacterData } = await import("./data/actor-character.mjs");
    return Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS).filter(key => !earlier.includes(key))
      .map(key => [key, key.charAt(0).toUpperCase() + key.slice(1)]);
  }
  // Its own list, written beside it - `choices: Tiny, Enormous` (Alternate Scale Structure's).
  if (kind === "list") return listOf(source?.choices).map(label => [slug(label), label]);
  // "Select an additional Saving Throw to apply your Racial Saving Throw Bonus to" (Enhanced Organism's).
  if (kind === "savingThrow") {
    const { default: DBUCharacterData } = await import("./data/actor-character.mjs");
    // "An additional Saving Throw" (`chooseExceptRacial: true` - Enhanced Organism's): not one its race's Racial Saving Throw Bonus applies
    // to already - the Android's Cognitive (the user's, 2026-11-28). Any other - Willpower's, a Gene's "Any" - offers them all.
    const own = new Set((actor && (source?.chooseExceptRacial === true)) ? racialSavingThrows(actor.system?.race, actor.system?.racialSavingThrow) : []);
    return Object.keys(DBUCharacterData.SAVING_THROWS).filter(key => !own.has(key))
      .map(key => [key, key.charAt(0).toUpperCase() + key.slice(1)]);
  }
  if (kind === "knowledge") {
    const { default: DBUCharacterData } = await import("./data/actor-character.mjs");
    return Object.entries(actor?.system?.skillTable ?? DBUCharacterData.SKILLS).filter(([key]) => key.startsWith("knowledge"))
      .map(([key, skill]) => [key, skill.label]);
  }
  // Profile Focus: "a Profile from your Focused Foundation" - Archetype Focus's, where it is had; any Profile where it is not.
  if (kind === "focusedProfile") {
    const { PROFILES, profileOpen } = await import("./maneuvers.mjs");
    const focus = Array.from(actor?.items ?? []).find(item => (item.type === "talent")
      && (item.flags?.["dbu-ttrpg"]?.sourceId === "archetype-focus"));
    const foundation = (focus?.system?.chosen ?? []).find(entry => entry.key === "archetype-focus")?.value ?? "";
    // Only a Profile open to them - not the Glass or Time Profile without what gives it (the user's, 2026-12-03).
    return Object.entries(PROFILES).filter(([key, profile]) => profile.label && Array.isArray(profile.foundations)
      && (!foundation || profile.foundations.includes(foundation)) && profileOpen(actor, key)).map(([key, profile]) => [key, profile.label]);
  }
  // Awoken Embers (1)'s "a Transformation with the God Ki Aspect that you meet the Racial Requirement, Prerequisites, and Tier of Power
  // Requirements for": every one not had - those whose requirements are not met said beside the name, never left out (requirements are
  // warned about), nor an Adversary's own.
  if (kind === "godKiTransformation") {
    const T = await import("./transformations.mjs");
    const had = new Set(T.transformationItems(actor).map(item => item.system?.transformationId));
    const races = racesOf(actor).length ? racesOf(actor) : [actor?.system?.race ?? ""];
    return T.transformationFiles().filter(file => !had.has(file.id) && !T.adversaryOnly(file)
      && T.parseAspects(file.aspects).some(aspect => aspect.id === "god-ki"))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      .map(file => { const why = actor ? T.requirementsUnmet(actor, file, races) : ""; return [file.id, why ? `${file.name} (${why})` : file.name]; });
  }
  // Divine Candidate's "select and gain access to a God Maneuver of your choice".
  if (kind === "godManeuver") {
    const { traitsOfKind } = await import("./effects/traits.mjs");
    // Not a Trait's own effect paid as one (Golden Fruit's `fromTrait`), nor one that exists only within its own Transformation (a Domain
    // Maneuver's `ownTransformationOnly` - the owner's, 2026-12-19): a God Maneuver anyone may have.
    return traitsOfKind("maneuvers").filter(each => each.godManeuver && !each.fromTrait && !each.ownTransformationOnly && !each.grantedOnly)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(each => [each.id, each.name]);
  }
  // "A Fully Mastered Form or Enhancement with the Transcendent Aspect" of yours - Refined Control (8)'s - or None, for later: any Form (an Evolved
  // Stage is one), or an Enhancement with that Aspect, which is an Enhancement's alone (the owner's report, 2026-12-22: no Form was
  // offered). One not Fully Mastered said so, after the rest - never left out.
  if (kind === "transcendentMastered") {
    const T = await import("./transformations.mjs");
    const items = Array.from(actor?.items ?? []);
    const fits = T.transformationItems(actor).filter(item => (which => ["form", "evolved"].includes(which)
      || ((which === "enhancement") && T.aspectsOf(item, items).some(aspect => aspect.id === "transcendent")))(T.kindOf(T.fileOf(item))));
    return [["", "None (later)"], ...fits.filter(item => T.isFullyMastered(item)).map(item => [T.fileOf(item).id, item.name]),
      ...fits.filter(item => !T.isFullyMastered(item)).map(item => [T.fileOf(item).id, `${item.name} (not Fully Mastered)`])];
  }
  // A Foundation - Super Specialist's "select a Foundation".
  if (kind === "foundation") return [["physical", "Physical"], ["energy", "Energy"], ["magic", "Magic"]];
  // Narrative Transformation (1)'s "Select a Form or Transformation Line you possess": the Forms had, and their Lines.
  if (kind === "formOrLine") {
    const T = await import("./transformations.mjs");
    const forms = T.transformationItems(actor).map(item => T.fileOf(item)).filter(file => T.kindOf(file) === "form");
    const lines = [...new Set(forms.flatMap(file => T.linesFor(file, actor?.items)))];
    return [...forms.map(file => [file.id, file.name]),
      ...lines.map(line => [`line:${line}`, `${line.replace(/(^|-)\w/g, c => c.toUpperCase()).replace(/-/g, " ")} Line`])];
  }
  // Specialized Transformation (1)'s "select one Transformation or Transformation Line": the Forms, Enhancements and Evolved Stages had -
  // what is entered with a Stress Test - and the Lines of the Forms.
  if (kind === "transformationOrLine") {
    const T = await import("./transformations.mjs");
    const files = T.transformationItems(actor).map(item => T.fileOf(item)).filter(file => ["form", "enhancement", "evolved"].includes(T.kindOf(file)));
    const lines = [...new Set(files.filter(file => T.kindOf(file) === "form").flatMap(file => T.linesFor(file, actor?.items)))];
    return [...files.map(file => [file.id, file.name]),
      ...lines.map(line => [`line:${line}`, `${line.replace(/(^|-)\w/g, c => c.toUpperCase()).replace(/-/g, " ")} Line`])];
  }
  // Category Specialist's "Select a Weapon Category" - not the Shield, which is no attack's.
  if (kind === "weaponCategory") {
    const { traitsOfKind } = await import("./effects/traits.mjs");
    return traitsOfKind("crafting", "weapon-categories").filter(each => each.weaponType && (each.id !== "shield"))
      .sort((a, b) => a.name.localeCompare(b.name)).map(each => [each.id, each.name]);
  }
  // Unique Technique's "a Profile of the same Foundation as your Favored Technique" - any Profile where none is chosen yet.
  if (kind === "uniqueProfile") {
    const { PROFILES, profileOpen } = await import("./maneuvers.mjs");
    const favored = Array.from(actor?.items ?? []).find(item => (item.type === "talent")
      && (item.flags?.["dbu-ttrpg"]?.sourceId === "favored-technique"));
    const techniqueId = (favored?.system?.chosen ?? []).find(entry => entry.key === "favored-technique")?.value ?? "";
    const foundation = actor?.items?.get?.(techniqueId)?.system?.signature?.foundation ?? "";
    return Object.entries(PROFILES).filter(([key, profile]) => profile.label && Array.isArray(profile.foundations)
      && (!foundation || profile.foundations.includes(foundation)) && profileOpen(actor, key)).map(([key, profile]) => [key, profile.label]);
  }
  // Favored Technique's "select one of your Signature Techniques".
  if (kind === "ownTechnique") {
    return Array.from(actor?.items ?? []).filter(item => (item.type === "maneuver") && (item.system.tags ?? []).includes("signature")
      && !item.system.signatureTechnique).sort((a, b) => a.name.localeCompare(b.name)).map(item => [item.id, item.name]);
  }
  // And its "an Advantage with a Technique Point Cost of 10 or less" - its first rank's.
  // `favoredAdvantage`: such a one for the Favored Technique, chosen by a Trait (favored.mjs) - "applicable to your Favored Technique": those
  // whose Requirement it does not meet, or that it has already, last and saying so, none left out.
  if ((kind === "advantageUpTo10") || (kind === "favoredAdvantage")) {
    const { traitsOfKind } = await import("./effects/traits.mjs");
    const { featureOpen } = await import("./technique.mjs");
    const offered = traitsOfKind("signature", "advantages").filter(each => (Number(each.tpCost) || 0) && (Number(each.tpCost) <= 10) && featureOpen(each, actor))
      .sort((a, b) => a.name.localeCompare(b.name));
    const { favoredTechniqueId } = await import("./favored.mjs");
    const technique = (kind === "favoredAdvantage") ? actor?.items?.get?.(favoredTechniqueId(actor)) : null;
    if (!technique) return offered.map(each => [each.id, each.name]);
    const { featureProblem, signatureOf } = await import("./technique.mjs");
    const sig = signatureOf(technique);
    const had = new Set((sig.features ?? []).filter(entry => entry.given !== source?.name).map(entry => entry.id));
    const said = each => had.has(each.id) ? "already on it" : (featureProblem(each.id, sig, { actor }) ? "Requirement not met" : "");
    return offered.map(each => [each.id, each.name, said(each)]).sort((a, b) => Boolean(a[2]) - Boolean(b[2]))
      .map(([id, name, why]) => [id, why ? `${name} (${why})` : name]);
  }
  // Synchronized Combatants' "Choose a Character": any in the world but yourself.
  // Chosen Rival's "(except a Minion)".
  if ((kind === "character") || (kind === "characterNotMinion")) {
    return Array.from(globalThis.game?.actors ?? []).filter(other => (isCharacter(other)) && (other.id !== actor?.id))
      .filter(other => (kind === "character") || !other.system?.minion)
      .sort((a, b) => a.name.localeCompare(b.name)).map(other => [other.id, other.name]);
  }
  // A Battle Weather - Weather Resilient's.
  if (kind === "weather") {
    return traitsOfKind("battlefields").filter(trait => trait.weather === true).map(trait => [trait.id, trait.name]);
  }
  if (kind === "elementalProfile") {
    const { PROFILES } = await import("./maneuvers.mjs");
    return Object.entries(PROFILES).filter(([, profile]) => /elemental/i.test(profile.label ?? ""))
      .map(([key, profile]) => [key, profile.label]);
  }
  return [];
}

/** Ask a `choose:` - one of its values, or null when backed out of. */
export async function askChoice(source, kind = source.choose, context = {}) {
  const offered = await choicesFor(kind, source, context);
  if (!offered.length) {
    ui.notifications.warn(`${source.name}: nothing to choose for "${kind}".`);
    return null;
  }
  const escape = Handlebars.escapeExpression;
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: source.name },
    content: `<select name="choice">${offered.map(([value, label]) =>
      `<option value="${escape(value)}">${escape(label)}</option>`).join("")}</select>`,
    buttons: [
      { action: "confirm", label: "Choose", default: true,
        callback: (event, button, dialog) => dialog.element.querySelector('select[name="choice"]')?.value ?? "" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  const pair = offered.find(([value]) => value === chosen);
  return pair ? { value: pair[0], label: pair[1] } : null;
}

/**
 * A Trait's or a Talent's two or three `choose:` (`choose`, `choose2`, `choose3`) asked in one window, a select each, as the Wild Cards
 * are (the user's, 2026-11-28: Godly Training's 3 God Maneuvers, then Functional Purpose's two). Each later list follows what the earlier
 * ones are set to - Functional Purpose's "a Skill you have 2+ Skill Ranks in" counts the Rank just picked above it - the page of its
 * race's window (traitPage), drawn in a window of its own. Two of one list, each a different one. `togetherChoices` says which are asked
 * so: not Favored Technique's Advantage, which asks a choice of its own after it.
 */
export function togetherChoices(source) {
  const kinds = [source?.choose, source?.choose && source.choose2, source?.choose && source.choose2 && source.choose3,
    source?.choose && source.choose2 && source.choose3 && source.choose4].filter(Boolean);
  return ((kinds.length > 1) && !kinds.includes("advantageUpTo10")) ? kinds.length : 0;
}

/** The answers by which ({1, 2, 3}, as traitPage's `choices`), or null when backed out of. */
export async function askTogether(source, actor) {
  const page = await traitPage(source, actor, []);
  if (!page) return null;
  const kinds = [source.choose, source.choose2, source.choose3, source.choose4].slice(0, togetherChoices(source));
  const answers = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"], window: { title: source.name }, content: page.html,
    render: (event, dialog) => page.wire(dialog.element),
    buttons: [{ action: "confirm", label: "Choose", default: true, callback: (event, button, dialog) => page.read(dialog.element, true) },
      { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  if (!answers?.choices) return null;
  const picked = kinds.map((kind, at) => [kind, answers.choices[at + 1] ?? ""]);
  if (picked.some(([kind, value], at) => value && picked.slice(0, at).some(([other, earlier]) => (other === kind) && (earlier === value)))) {
    ui.notifications.warn(`${source.name}: choose a different one each time.`);
    return null;
  }
  return answers.choices;
}

/** Ask an Option effect: "choose one of the following effects" - or two, a Multi-Option's. The ids chosen, or null. */
export async function askOptions(trait, options, count = Math.max(1, Number(trait.options) || 1), effect = 0) {
  const escape = Handlebars.escapeExpression;
  const type = (count === 1) ? "radio" : "checkbox";
  const chosen = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${trait.name} - ${effect ? `${ordinal(effect)} effect` : "Option"}` },
    position: { width: 460 },
    content: `<p class="dbu-respond-hint">Choose ${count}.</p>${options.map((option, index) => `
      <label class="dbu-respond-option" data-tooltip="${escape(plainText(option.text ?? option.description ?? ""))}">
        <input type="${type}" name="option" value="${escape(option.id)}" ${(index === 0) && (count === 1) ? "checked" : ""}/>
        <span class="dbu-respond-name">${escape(option.name)}</span>
        <span class="dbu-respond-source">${escape(plainText(option.description ?? ""))}</span></label>`).join("")}`,
    buttons: [
      { action: "confirm", label: "Choose", default: true, callback: (event, button, dialog) =>
        [...dialog.element.querySelectorAll('input[name="option"]:checked')].map(input => input.value) },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  if (!Array.isArray(chosen)) return null;
  if (chosen.length !== count) {
    ui.notifications.warn(`${trait.name}: choose ${count}.`);
    return null;
  }
  return chosen;
}

/**
 * A Talent's `choose:` answered as it is gained (Elementalist's), and its Option effects as a Racial Trait's are (Show Stopping
 * Performance's "Upon gaining this Talent, select an effect"): its Item's data with the scripts written in and the choices
 * kept - or null when backed out of. One with nothing to choose, as it was.
 */
export async function answeredTalent(data, trait, actor, answers = null) {
  // Nothing asked as it is gained (the user's, 2026-12-03): left unanswered, chosen on its Options tab and marked till then (pendingOf).
  if (answers === undefined) answers = null;
  const groups = optionGroupsOf(trait);
  if (!trait?.choose && !groups.length) return data;
  const chosen = [];
  // `answers`: its page's on its race's window (a Talent a race's Trait gives - Skills of a Genius's three Skills); null, left empty.
  // Its choice not made: only the lines naming it left out (unansweredOwn) - an Option-only Talent's own effects kept whole.
  const script = (answers === null) ? await unansweredOwn({ ...trait, script: data.system.script })
    : await answered({ ...trait, script: data.system.script }, chosen, actor, "", answers?.choices ?? null);
  if (script === null) return null;
  const scripts = [script];
  for (const group of groups) {
    const picked = (answers !== undefined) ? (answers?.options?.[group.effect] ?? []) : await askOptions(trait, group.options, group.count, group.effect);
    if (!picked) return null;
    for (const id of picked) {
      const option = group.options.find(entry => entry.id === id);
      if (!option) continue;
      chosen.push({ key: "option", value: option.id, label: option.name });
      const own = await answered(option, chosen, actor, "", (answers !== undefined) ? { 1: answers?.optionChoices?.[id] ?? "" } : null);
      if (own === null) return null;
      scripts.push(`#@ option ${option.id} | ${option.name}\n${own}\n#@ end`);
    }
  }
  return { ...data, system: { ...data.system, script: scripts.filter(Boolean).join("\n\n"), chosen } };
}

/**
 * What a Trait's or a Talent's own `choose:` (and `choose2:`, `choose3:`) was answered with, as rows its sheet can change: which,
 * what is chosen, and what may be. The Option's own choices are its Option's, not these.
 */
/**
 * What a Racial or Factor Trait Item was given unanswered (its window closed - the user's, 2026-11-27): each choice of its own not made
 * (`{kind: "choice", which}`), each Option effect with fewer Options chosen than it asks (`{kind: "option", group, missing}`). Empty
 * where all is answered - by Set Racial Options or by its pencil, a choice at a time.
 */
export function unansweredOf(item) {
  const file = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  if (!file) return [];
  const chosen = item.system?.chosen ?? [];
  const has = key => chosen.some(entry => entry.key === key);
  const gaps = [];
  if (file.choose && !has(file.id)) gaps.push({ kind: "choice", which: 1 });
  if (file.choose2 && !has(`${file.id}#2`)) gaps.push({ kind: "choice", which: 2 });
  if (file.choose3 && !has(`${file.id}#3`)) gaps.push({ kind: "choice", which: 3 });
  // A fourth - More than a Minion (2)'s 2 Attributes and 2 Skills.
  if (file.choose3 && file.choose4 && !has(`${file.id}#4`)) gaps.push({ kind: "choice", which: 4 });
  // Options another Trait names (optionsFollow) are given, not asked: not counted.
  if (!file.optionsFollow) {
    for (const group of optionGroupsOf(file)) {
      const had = group.options.filter(option => chosen.some(entry => (entry.key === "option") && (entry.value === option.id))).length;
      if (had < group.count) gaps.push({ kind: "option", group, missing: group.count - had });
    }
  }
  // And what it gives that is chosen, not given yet - on the character (grantGapsOf).
  gaps.push(...grantGapsOf(item, file));
  // And its Wild Cards not picked yet (Wild and Wondrous's), how many.
  if (file.wildCardsOf) {
    const missing = wildCountOf(file) - chosen.filter(entry => String(entry.key).startsWith(`${file.id}#wild`) && entry.value).length;
    if (missing > 0) gaps.push({ kind: "wild", missing });
  }
  // And its Transformation's group's Traits it picks (`picksGroup` - Master of Magic's Wizarding Traits), how many not yet.
  const groupMissing = Number(transformationQuestion("groupPicksMissing", item, item?.parent?.items)) || 0;
  if (groupMissing > 0) gaps.push({ kind: "group", missing: groupMissing, label: String(transformationQuestion("groupPickLabel", item, item?.parent?.items) || "Traits") });
  // And its Transformation's choices made on it (`choicesOn` - Monstrous Ascension's for Monster Form), each not made.
  const rowMissing = Number(transformationQuestion("rowChoicesMissing", item, item?.parent?.items)) || 0;
  for (let at = 0; at < rowMissing; at++) gaps.push({ kind: "choice", which: `row${at + 1}` });
  return gaps;
}

/**
 * What is still to choose on a Trait or Talent Item, for the sheet's mark (the user's, 2026-12-03 - nothing is asked as it is gained):
 * `{label: "Choose an Option", effects: [4], tip}` - `effects` the printed effects to frame - or null where nothing is. From
 * unansweredOf; an Item older than its Options being recorded (its script holds them, `chosen` names none) not counted.
 */
export function pendingOf(item) {
  const gaps = unansweredOf(item).filter(gap => !((gap.kind === "option") && String(item?.system?.script ?? "").includes("#@ option")
    && !(item.system?.chosen ?? []).some(entry => entry.key === "option")));
  if (!gaps.length) return null;
  const said = [];
  const choices = gaps.filter(gap => gap.kind === "choice").length;
  for (const gap of gaps) {
    if (gap.kind === "option") said.push((gap.missing > 1) ? `${gap.missing} Options` : "an Option");
    if (gap.kind === "wild") said.push((gap.missing > 1) ? `${gap.missing} Wild Cards` : "a Wild Card");
    // "Wizarding Traits": "a Wizarding Trait", "2 Wizarding Traits".
    if (gap.kind === "group") said.push((gap.missing > 1) ? `${gap.missing} ${gap.label}` : `a ${String(gap.label).replace(/s$/, "")}`);
    if (gap.kind !== "grant") continue;
    const { spec, missing } = gap;
    said.push((spec.kind === "other") ? `${missing} ${otherGroupName(spec.group)} Trait${(missing === 1) ? "" : "s"}`
      : (spec.kind === "unique") ? "a Unique Ability" : (spec.kind === "factor") ? "a Factor Trait" : (spec.kind === "talent") ? "a Talent"
      : spec.label ? `a ${spec.label}` : "a choice");
  }
  // Only its own choices: "Make a choice" - "Choose a choice" said nothing.
  const label = said.length ? `Choose ${[...(choices ? [(choices > 1) ? `${choices} choices` : "a choice"] : []), ...said].join(", ")}`
    : ((choices > 1) ? `Make ${choices} choices` : "Make a choice");
  return { label, effects: gaps.filter(gap => gap.kind === "option").map(gap => gap.group.effect),
    tip: "Not chosen yet - the pencil opens its sheet, to choose there. What depends on it does nothing till then." };
}

export async function choiceRowsOf(item) {
  const file = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  // And the Racial Trait a `grantsRacialOf` gave (Majin Genes').
  const talentRow = await talentChoiceRow(item, file) ?? racialGrantRow(item, file);
  // The Wild Cards (Whimsical Majin's) are their own row: one box, its window (wildCardsRow, wildCardsWindow).
  if (file?.wildCardsOf) return grantRowsOf(item, file);
  // And what it gives that is chosen - an Other Trait, a Unique Ability, a Factor Trait (grantRowsOf).
  const grantRows = await grantRowsOf(item, file);
  if (!file?.choose) return [...(talentRow ? [talentRow] : []), ...grantRows];
  const actor = item.actor ?? null;
  const chosen = item.system.chosen ?? [];
  const first = chosen.find(entry => entry.key === file.id)?.value ?? "";
  const second = chosen.find(entry => entry.key === `${file.id}#2`)?.value ?? "";
  const third = file.choose3 ? (chosen.find(entry => entry.key === `${file.id}#3`)?.value ?? "") : "";
  const fourth = (file.choose3 && file.choose4) ? (chosen.find(entry => entry.key === `${file.id}#4`)?.value ?? "") : "";
  // Its own part on the character already (every choice made - fillChoice), the Rank its 1st choice gives is in the Skills' Ranks: the
  // 2+ Ranks list counts it once (the user's, 2026-11-28: Functional Purpose offered its 1st Skill at 1 Rank).
  const complete = Boolean(first) && (!file.choose2 || chosen.some(entry => entry.key === `${file.id}#2`))
    && (!file.choose3 || chosen.some(entry => entry.key === `${file.id}#3`))
    && (!(file.choose3 && file.choose4) || chosen.some(entry => entry.key === `${file.id}#4`));
  const counted = (complete && item.actor) ? [first] : [];
  const row = async (which, kind, current, earlier) => ({ which, current,
    label: (which === 4) ? "4th choice" : (which === 3) ? "3rd choice" : (which === 2) ? "2nd choice" : (file.choose2 ? "1st choice" : "Choice"),
    options: (await choicesFor(kind, file, { actor, earlier, counted: (which === 1) ? [] : counted }))
      // What it has now stays offered, whatever the list says of it today.
      .concat((current && !(await choicesFor(kind, file, { actor, earlier, counted: (which === 1) ? [] : counted })).some(([value]) => value === current))
        ? [[current, chosen.find(entry => entry.value === current)?.label?.split(": ").pop() ?? current]] : [])
      .map(([value, label]) => ({ value, label, selected: value === current })) });
  return [await row(1, file.choose, first, [second, third, fourth].filter(Boolean)),
    ...(file.choose2 ? [await row(2, file.choose2, second, [first, third, fourth].filter(Boolean))] : []),
    ...(file.choose3 ? [await row(3, file.choose3, third, [first, second, fourth].filter(Boolean))] : []),
    ...((file.choose3 && file.choose4) ? [await row(4, file.choose4, fourth, [first, second, third].filter(Boolean))] : []),
    ...(talentRow ? [talentRow] : []), ...grantRows];
}

/**
 * What a Trait's Talent choice reads its Categories from: its own `grantsTalentChoiceFrom`, or a chosen Option's (Stand Out Animal's Pack
 * Animal: "a Teamwork Talent") - kept under the Trait's own key (`<id>#talent`) and marked the Trait's either way.
 */
export function talentChoiceSource(file, optionIds = []) {
  if (!file || listOf(file.grantsTalentChoiceFrom).length) return file;
  const option = optionIds.map(id => getTrait(id)).find(each => listOf(each?.grantsTalentChoiceFrom).length);
  return option ? { ...file, grantsTalentChoiceFrom: option.grantsTalentChoiceFrom } : file;
}

/** The Talents a `grantsTalentChoiceFrom` offers this character - those not had, but the one it gave - by name. */
async function talentChoices(file, actor, keep = "") {
  const fromCategories = listOf(file?.grantsTalentChoiceFrom);
  if (!fromCategories.length) return [];
  const { talentCategoryOf } = await import("./talent-categories.mjs");
  const had = new Set(Array.from(actor?.items ?? []).filter(each => each.type === "talent").map(each => each.flags?.["dbu-ttrpg"]?.sourceId));
  return traitsOfKind("talents").filter(talent => (fromCategories.includes("any") || fromCategories.includes(talentCategoryOf(talent)?.id))
    && ((talent.id === keep) || !had.has(talent.id))).sort((a, b) => a.name.localeCompare(b.name));
}

/** From Goop (2)'s and every `grantsTalentChoiceFrom`'s: the Talent it gave, as a row of its Options tab - changeable. */
async function talentChoiceRow(item, file) {
  const source = talentChoiceSource(file, chosenOptions(item).map(option => option.id));
  if (!listOf(source?.grantsTalentChoiceFrom).length) return null;
  const current = (item.system.chosen ?? []).find(entry => entry.key === `${file.id}#talent`)?.value ?? "";
  const offered = await talentChoices(source, item.actor ?? null, current);
  return { which: "talent", current, label: "Talent",
    options: offered.map(talent => ({ value: talent.id, label: talent.name, selected: talent.id === current })) };
}

/**
 * A choice changed on the sheet: the Item's own script written again from its file with the new answer, the Options' blocks
 * after it kept as they were, and what was chosen recorded. False where nothing changed.
 */
export async function changeChoice(item, which, value) {
  const file = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  // The Talent a `grantsTalentChoiceFrom` gave: the old one off, the new one on, as it was given (marked the Trait's).
  if (which === "talent") return changeTalentChoice(item, file, value);
  // The Racial Trait a `grantsRacialOf` gave: the old one off, the new one on.
  if (which === "racial") return changeRacialGrant(item, file, value);
  if ((which === "normal") || (which === "instead")) return changeOwnGrant(item, file, which, value);
  if (which === "costume") return Boolean(await changeDefaultCostume(item, value));
  // A Wild Card: the same, by its number.
  if (String(which).startsWith("wild")) return changeWildCard(item, file, Number(String(which).slice(4)) || 0, value);
  // What it gives that is chosen (grantRowsOf).
  if ((which === "unique") || (which === "factor") || String(which).startsWith("other|")) return changeGrant(item, file, which, value);
  if (!file?.choose) return false;
  const key = (which === 4) ? `${file.id}#4` : (which === 3) ? `${file.id}#3` : (which === 2) ? `${file.id}#2` : file.id;
  const kind = (which === 4) ? file.choose4 : (which === 3) ? file.choose3 : (which === 2) ? file.choose2 : file.choose;
  if (!kind) return false;
  const offered = await choicesFor(kind, file, { actor: item.actor ?? null });
  // None ("") only where it is offered - a Skill with 2+ Ranks.
  if (!value && !offered.some(([each]) => each === "")) return false;
  const label = offered.find(([each]) => each === value)?.[1] ?? value;
  let chosen = [...(item.system.chosen ?? []).filter(entry => entry.key !== key), { key, value, label: `${file.name}: ${label}` }];
  const first = chosen.find(entry => entry.key === file.id)?.value ?? "";
  const second = chosen.find(entry => entry.key === `${file.id}#2`)?.value ?? "";
  const third = file.choose3 ? (chosen.find(entry => entry.key === `${file.id}#3`)?.value ?? "") : "";
  const fourth = (file.choose3 && file.choose4) ? (chosen.find(entry => entry.key === `${file.id}#4`)?.value ?? "") : "";
  // Favored Technique's Advantage's own choice, asked again - of the Advantage, or of the Technique a `feature` choice reads.
  if (file.choose2 === "advantageUpTo10") {
    const third = await favoredFeatureChoice(file, item.actor ?? null, first, second);
    if (third === null) return false;
    chosen = [...chosen.filter(entry => entry.key !== `${file.id}#3`), ...(third ? [third] : [])];
  }
  // A Trait's Advantage for the Favored Technique, the same.
  else if (file.choose === "favoredAdvantage") {
    const { favoredTechniqueId } = await import("./favored.mjs");
    const own = await favoredFeatureChoice(file, item.actor ?? null, favoredTechniqueId(item.actor), first);
    if (own === null) return false;
    chosen = [...chosen.filter(entry => entry.key !== `${file.id}#3`), ...(own ? [own] : [])];
  }
  // Its own part: the file's script with both answers written in - a list's flags too; none while one is still unanswered (a race's
  // Trait whose window was closed, answered a choice at a time).
  const has = each => chosen.some(entry => entry.key === each);
  const whole = has(file.id) && (!file.choose2 || has(`${file.id}#2`)) && (!file.choose3 || has(`${file.id}#3`))
    && (!(file.choose3 && file.choose4) || has(`${file.id}#4`));
  // One still to make: the lines naming a choice left out, the rest working meanwhile (unansweredOwn).
  let own = whole ? String(file.script ?? "").trim() : await unansweredOwn(file);
  if (file.choose3 && file.choose4) own = fillChoice(own, "$choice4", fourth);
  if (file.choose3) own = fillChoice(own, "$choice3", third);
  if (file.choose2) own = fillChoice(own, "$choice2", second);
  const flags = (file.choose === "list") ? (await choicesFor("list", file)).map(([each]) => each).sort((a, b) => b.length - a.length) : [];
  own = flags.reduce((text, each) => text.replaceAll(`$${each}`, (each === first) ? "1" : "0"), fillChoice(own, "$choice", first));
  // And what an Option put after it, as it is.
  const script = String(item.system.script ?? "");
  const at = script.indexOf("#@ option");
  const tail = (at >= 0) ? `

${script.slice(at).trim()}` : "";
  const before = (item.system.chosen ?? []).find(entry => entry.key === file.id)?.value ?? "";
  await item.update({ "system.script": `${own}${tail}`, "system.chosen": chosen });
  if (key === file.id) await givenByChoice(item, file, before, value);
  return true;
}

async function changeTalentChoice(item, file, value) {
  const actor = item.actor;
  if (!actor || !value) return false;
  const key = `${file.id}#talent`;
  const old = (item.system.chosen ?? []).find(entry => entry.key === key)?.value ?? "";
  if (old === value) return false;
  const talent = (await talentChoices(talentChoiceSource(file, chosenOptions(item).map(option => option.id)), actor, old))
    .find(each => each.id === value);
  if (!talent) return false;
  const gone = Array.from(actor.items).filter(each => (each.type === "talent") && old && (each.flags?.["dbu-ttrpg"]?.sourceId === old)
    && (each.flags?.["dbu-ttrpg"]?.fromTrait === file.id)).map(each => each.id);
  // The Options the old one added to another Talent (Dynamic Hype's), before it goes.
  if (gone.length && getTrait(old)?.grantsOptions) await dropGrantedOptions(actor, getTrait(old));
  if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone);
  const { talentItemFrom } = await import("./talents.mjs");
  const data = await answeredTalent(talentItemFrom(talent), talent, actor);
  if (!data) return false;
  data.flags["dbu-ttrpg"].fromTrait = file.id;
  const [made] = (await actor.createEmbeddedDocuments("Item", [data])) ?? [];
  if (made) await automateAll(actor, made);
  if (made) await talentGives(actor, made, talent);
  await item.update({ "system.chosen": [...(item.system.chosen ?? []).filter(entry => entry.key !== key),
    { key, value, label: `${file.name}: ${talent.name}` }] });
  return true;
}

/**
 * Favored Technique (2): the Advantage chosen, where it asks a choice of its own - Trick Attack's Skill, Condition's Condition -
 * that choice, of the Technique chosen: its row (`<id>#3`), "" where it asks none, or null when backed out of.
 */
async function favoredFeatureChoice(source, actor, techniqueId, advantageId) {
  if (((source?.choose2 !== "advantageUpTo10") && (source?.choose !== "favoredAdvantage")) || !advantageId) return "";
  const { featureDef, featureChoiceOptions } = await import("./technique.mjs");
  const def = featureDef(advantageId);
  if (!def?.choose) return "";
  const sig = actor?.items?.get?.(techniqueId)?.system?.signature ?? null;
  const offered = featureChoiceOptions(def, { ranks: 1, sig, actor });
  if (!offered.length) return "";
  const escape = Handlebars.escapeExpression;
  const picked = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"],
    window: { title: `${source.name}: ${def.name}` },
    content: `<select name="choice">${offered.map(([value, label]) =>
      `<option value="${escape(value)}">${escape(label)}</option>`).join("")}</select>`,
    buttons: [
      { action: "confirm", label: "Choose", default: true,
        callback: (event, button, dialog) => dialog.element.querySelector('select[name="choice"]')?.value ?? "" },
      { action: "cancel", label: "Cancel" }
    ],
    rejectClose: false
  });
  const pair = offered.find(([value]) => value === picked);
  return pair ? { key: `${source.id}#3`, value: pair[0], label: `${source.name}: ${def.name} - ${pair[1]}` } : null;
}

/** A part's script with its `choose:` answered - `$choice` replaced - and the choice recorded. */
export async function answered(source, chosen, actor = null, preset = "", presets = null) {
  let script = String(source.script ?? "").trim();
  if (!source.choose) return script;
  // Named by what gives it - Plant Monster's Elemental (Plantlife) - not asked, where it is among those offered. `presets` ({1, 2, 3}):
  // answered already, on the Trait's page of its race's window (traitPage) - "" a None.
  const given = async (which, kind, earlier) => {
    // Given a page's answers, one not there is left unanswered - never asked in a window of its own.
    if (presets && !(which in presets)) return null;
    const value = presets?.[which];
    if (value === undefined) return undefined;
    const pair = (await choicesFor(kind, source, { actor, earlier })).find(([each]) => each === value);
    return pair ? { value: pair[0], label: pair[1] } : null;
  };
  const named = preset ? (await choicesFor(source.choose, source, { actor })).find(([value]) => value === preset) : null;
  // Two or three choices, none given yet: asked together, in one window (askTogether) - then read as a page's answers.
  if (!named && !presets && togetherChoices(source)) {
    presets = await askTogether(source, actor);
    if (!presets) return null;
  }
  const asked = (which, kind, context) => askChoice(source, kind, context);
  const first = named ? { value: named[0], label: named[1] } : await given(1, source.choose, []);
  const choice = (first !== undefined) ? first : await asked(1, source.choose, { actor });
  if (!choice) return null;
  chosen.push({ key: source.id, value: choice.value, label: `${source.name}: ${choice.label}` });
  if (source.choose === "favoredAdvantage") {
    const { favoredTechniqueId } = await import("./favored.mjs");
    const own = await favoredFeatureChoice(source, actor, favoredTechniqueId(actor), choice.value);
    if (own === null) return null;
    if (own) chosen.push(own);
  }
  // A second choice after it - `choose2:`, `$choice2` - asked with the first known (Functional Purpose's).
  if (source.choose2) {
    const preset2 = await given(2, source.choose2, [choice.value]);
    const second = (preset2 !== undefined) ? preset2 : await asked(2, source.choose2, { actor, earlier: [choice.value] });
    if (!second) return null;
    chosen.push({ key: `${source.id}#2`, value: second.value, label: `${source.name}: ${second.label}` });
    script = fillChoice(script, "$choice2", second.value);
    // Favored Technique's Advantage, where it asks a choice of its own.
    const third = await favoredFeatureChoice(source, actor, choice.value, second.value);
    if (third === null) return null;
    if (third) chosen.push(third);
    // A third after both - `choose3:`, `$choice3` - Skills of a Genius's "select 3 Skills".
    if (source.choose3) {
      const preset3 = await given(3, source.choose3, [choice.value, second.value]);
      const last = (preset3 !== undefined) ? preset3 : await asked(3, source.choose3, { actor, earlier: [choice.value, second.value] });
      if (!last) return null;
      chosen.push({ key: `${source.id}#3`, value: last.value, label: `${source.name}: ${last.label}` });
      // And a fourth - `choose4:`, `$choice4` - More than a Minion (2)'s 2 Attributes and 2 Skills. Filled before `$choice3`'s shorter token
      // could reach it.
      if (source.choose4) {
        const preset4 = await given(4, source.choose4, [choice.value, second.value, last.value]);
        const fourth = (preset4 !== undefined) ? preset4 : await asked(4, source.choose4, { actor, earlier: [choice.value, second.value, last.value] });
        if (!fourth) return null;
        chosen.push({ key: `${source.id}#4`, value: fourth.value, label: `${source.name}: ${fourth.label}` });
        script = fillChoice(script, "$choice4", fourth.value);
      }
      script = fillChoice(script, "$choice3", last.value);
    }
  }
  // A list's: each of its values a number too - `$tiny` 1 where Tiny was chosen, 0 where it was not.
  const flags = (source.choose === "list") ? (await choicesFor("list", source)).map(([value]) => value)
    .sort((a, b) => b.length - a.length) : [];
  return flags.reduce((text, value) => text.replaceAll(`$${value}`, (value === choice.value) ? "1" : "0"),
    fillChoice(script, "$choice", choice.value));
}

/**
 * A Trait's or Talent's own script with its choice not made yet (the user's, 2026-12-03 - nothing asked as it is gained): every block
 * naming a choice left out whole - not a line of it, which could drop a `requires` and make the rest answer anything (Archetype
 * Focus (2)'s `ofFoundation("$choice")`) - the rest of its effects working meanwhile. Where what is left does not compile, none of it,
 * as before: its pencil writes it whole once chosen (changeChoice).
 */
export async function unansweredOwn(source) {
  const script = String(source?.script ?? "").trim();
  if (!source?.choose) return script;
  const flags = (source.choose === "list") ? (await choicesFor("list", source)).map(([value]) => value).filter(Boolean) : [];
  const names = [/\$choice/, ...flags.map(value => new RegExp(`\\$${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`))];
  const kept = blocksOf(script).filter(block => !names.some(name => name.test(block))).join("\n").trim();
  // Nothing but its comments left: nothing.
  if (!kept.split(/\r?\n/).some(line => line.trim() && !line.trim().startsWith("#"))) return "";
  const { compile } = await import("./effects/parser.mjs");
  return compile(kept).errors.length ? "" : kept;
}

/** A script cut where each block opens (its `[...]` header) - what comes before the first, the first piece. */
function blocksOf(script) {
  const pieces = [[]];
  for (const line of String(script).split("\n")) {
    if (/^\s*\[/.test(line)) pieces.push([]);
    pieces[pieces.length - 1].push(line);
  }
  return pieces.map(piece => piece.join("\n"));
}

/** A choice written into a script - or, answered None (""), every line naming it left out. */
export function fillChoice(script, token, value) {
  if (value) return String(script).replaceAll(token, value);
  return String(script).split("\n").filter(line => !line.includes(token)).join("\n");
}

/**
 * A Trait's own questions as one page of its race's window (race-window.mjs; the user's, 2026-11-27): its choices (`choose`, `choose2`,
 * `choose3` - a later one's list following the earlier ones on the page, as Functional Purpose's 2+ Ranks counts the Rank just chosen)
 * and each Option effect, an Option's own choice in a list beside its name. `{html, wire(root), read(root, pressed)}`: `read` gives
 * {choices: {n: value}, options: {effect: [ids]}, optionChoices: {id: value}} - or NOT_YET while an Option effect has more ticked than
 * it asks (marked red where `pressed`); fewer may be left blank. Null where nothing is asked, or where something cannot be drawn on a page
 * (Favored Technique's Advantage, an Option's second choice): those ask in their own windows as they are given. `which` the choices to
 * ask (Set Racial Options: those still missing), `known` those already made.
 */
export const NOT_YET = Symbol.for("dbu-ttrpg.notYet");

/** Whether a Trait's questions can be drawn on its page (traitPage) - and so whether its race's window asks them. */
export function traitPageable(trait, groups = optionGroupsOf(trait)) {
  if (!trait || trait.optionsFollow) return false;
  const kinds = [trait.choose, trait.choose && trait.choose2, trait.choose && trait.choose2 && trait.choose3,
    trait.choose && trait.choose2 && trait.choose3 && trait.choose4].filter(Boolean);
  if (kinds.includes("advantageUpTo10")) return false;
  if (groups.some(group => group.options.some(option => option.choose2 || (option.choose === "advantageUpTo10")))) return false;
  return Boolean(kinds.length || groups.length);
}

export async function traitPage(trait, actor, groups, { which = [1, 2, 3, 4], known = {} } = {}) {
  const kindOf = n => (n === 1) ? trait.choose : (n === 2) ? (trait.choose && trait.choose2) : (n === 3) ? (trait.choose && trait.choose2 && trait.choose3)
    : (trait.choose && trait.choose2 && trait.choose3 && trait.choose4);
  const asked = which.filter(n => kindOf(n));
  if (asked.some(n => kindOf(n) === "advantageUpTo10")) return null;
  if (groups.some(group => group.options.some(option => option.choose2 || (option.choose === "advantageUpTo10")))) return null;
  if (!asked.length && !groups.length) return null;
  const escape = Handlebars.escapeExpression;
  // Each asked choice's list by the answers before it - the page's or those already made: keyed by the page's earlier answers, "a|b".
  const lists = {};
  const build = async (at, picked) => {
    if (at >= asked.length) return;
    const n = asked[at];
    const earlier = [1, 2, 3, 4].filter(m => m < n).map(m => picked[m] ?? known[m]).filter(Boolean);
    const key = asked.slice(0, at).map(m => picked[m]).join("|");
    const pairs = await choicesFor(kindOf(n), trait, { actor, earlier });
    (lists[n] ??= {})[key] = pairs;
    for (const [value] of pairs) await build(at + 1, { ...picked, [n]: value });
  };
  await build(0, {});
  const optionPairs = {};
  for (const group of groups) for (const option of group.options) if (option.choose) optionPairs[option.id] = await choicesFor(option.choose, option, { actor });
  const select = (name, pairs) => `<select name="${name}">${pairs.map(([value, label]) =>
    `<option value="${escape(value)}">${escape(label)}</option>`).join("")}</select>`;
  const label = n => (n === 4) ? "4th choice" : (n === 3) ? "3rd choice" : (n === 2) ? "2nd choice" : (trait.choose2 ? "1st choice" : "Choice");
  const parts = asked.map(n => `<label class="dbu-respond-option dbu-together-choice"><span class="dbu-respond-name">${label(n)}</span>${
    select(`choice${n}`, (n === asked[0]) ? (lists[n]?.[""] ?? []) : [])}</label>`);
  for (const group of groups) {
    const type = (group.count === 1) ? "radio" : "checkbox";
    parts.push(`<div class="dbu-together-group" data-effect="${group.effect}" data-count="${group.count}">
      <p class="dbu-respond-hint">${escape(group.effect ? `${ordinal(group.effect)} effect` : "Option")}: choose ${group.count}.</p>
      ${group.options.map((option, index) => `<label class="dbu-respond-option" data-tooltip="${escape(plainText(option.text ?? option.description ?? ""))}">
        <input type="${type}" name="option-${group.effect}" value="${escape(option.id)}" ${(index === 0) && (group.count === 1) ? "checked" : ""}/>
        <span class="dbu-respond-name">${escape(option.name)}</span>
        <span class="dbu-respond-source">${escape(plainText(option.description ?? ""))}</span>
        ${optionPairs[option.id] ? select(`optchoice-${option.id}`, optionPairs[option.id]) : ""}</label>`).join("")}</div>`);
  }
  const fill = (element, pairs) => {
    if (!element) return;
    const keep = element.value;
    element.innerHTML = pairs.map(([value, text]) => `<option value="${escape(value)}">${escape(text)}</option>`).join("");
    if (pairs.some(([value]) => value === keep)) element.value = keep;
  };
  return {
    html: `<div class="dbu-together">${parts.join("")}</div>`,
    wire: root => {
      const field = n => root.querySelector(`[name="choice${n}"]`);
      // Each later choice's list follows the earlier ones on the page.
      const follow = () => asked.forEach((n, at) => {
        if (at) fill(field(n), lists[n]?.[asked.slice(0, at).map(m => field(m)?.value ?? "").join("|")] ?? []);
      });
      for (const n of asked) field(n)?.addEventListener("change", follow);
      follow();
    },
    read: (root, pressed = false) => {
      const options = {};
      const optionChoices = {};
      let short = false;
      for (const box of root.querySelectorAll(".dbu-together-group")) {
        const ticked = [...box.querySelectorAll("input:checked")].map(input => input.value);
        // Fewer than it asks may be left blank - asked again by Set Racial Options, its list still shown in its text (the user's,
        // 2026-11-28); more is not.
        const right = ticked.length <= Number(box.dataset.count);
        if (pressed) box.querySelector(".dbu-respond-hint")?.classList.toggle("dbu-wizard-needs", !right);
        if (!right) short = true;
        options[box.dataset.effect] = ticked;
        for (const id of ticked) {
          const pick = root.querySelector(`[name="optchoice-${CSS.escape(id)}"]`);
          if (pick) optionChoices[id] = pick.value;
        }
      }
      if (short) return NOT_YET;
      const choices = {};
      for (const n of asked) choices[n] = root.querySelector(`[name="choice${n}"]`)?.value ?? "";
      return { choices, options, optionChoices };
    }
  };
}

/**
 * What a Trait gives that is chosen (the user's, 2026-11-28): an Other Trait of a group (`grantsOther` - the Trait's or a chosen Option's;
 * `grantsOtherCount`, `grantsOtherFrom`), a Unique Ability of a TP Cost or less (`grantsUniqueChoice`), a Talent (`grantsTalentChoiceFrom`),
 * a Factor Trait (`grantsFactorTraitOf`), its Dragon Ball (`dragonBall`), Installed Weapons (an Option's `installsWeapons`). Each a spec
 * with its `key` - the key its answer goes by (addRacialTrait `grants`).
 */
export function grantSpecsOf(trait, optionIds = []) {
  if (!trait) return [];
  const specs = [];
  for (const group of listOf(trait.grantsOther)) specs.push({ kind: "other", key: `other:${group}:`, group, option: "",
    count: Math.max(1, Number(trait.grantsOtherCount) || 1), from: listOf(trait.grantsOtherFrom) });
  let unique = Number(trait.grantsUniqueChoice) || 0;
  let uniqueType = String(trait.grantsUniqueChoiceType ?? "");
  for (const id of optionIds) {
    const option = getTrait(id);
    if (!option) continue;
    for (const group of listOf(option.grantsOther)) specs.push({ kind: "other", key: `other:${group}:${option.id}`, group, option: option.id,
      count: Math.max(1, Number(option.grantsOtherCount) || 1), from: listOf(option.grantsOtherFrom) });
    if (Number(option.installsWeapons) > 0) specs.push({ kind: "weapons", key: `weapons:${option.id}`, option: option.id });
    if (Number(option.grantsUniqueChoice) > 0) {
      unique = Number(option.grantsUniqueChoice);
      uniqueType = String(option.grantsUniqueChoiceType ?? "");
    }
  }
  if (unique) specs.push({ kind: "unique", key: "unique", most: unique, type: uniqueType });
  // A Unique Ability it gives that is either Type (Telekinesis): which, asked. A Talent it gives that asks something (Skills of a Genius).
  const options = optionIds.map(id => getTrait(id)).filter(Boolean);
  for (const id of new Set([...listOf(trait.grantsUnique), ...options.flatMap(option => listOf(option.grantsUnique))])) {
    if (getTrait(id)?.uaType === "both") specs.push({ kind: "uaType", key: `type:${id}`, unique: id });
  }
  for (const id of new Set([...listOf(trait.grantsTalent), ...options.flatMap(option => listOf(option.grantsTalent))])) {
    if (traitPageable(getTrait(id))) specs.push({ kind: "talentQuestions", key: `talent:${id}`, talent: id });
  }
  // Or a chosen Option's (talentChoiceSource).
  if (listOf(talentChoiceSource(trait, optionIds)?.grantsTalentChoiceFrom).length) specs.push({ kind: "talent", key: "talent", options: optionIds });
  if (trait.grantsFactorTraitOf) specs.push({ kind: "factor", key: "factor", factor: String(trait.grantsFactorTraitOf) });
  if (trait.dragonBall) specs.push({ kind: "dragonBall", key: "dragonBall" });
  return specs;
}

/**
 * A granted Other Trait's own answers from its race's window (`grants.traits` by id): its page's answer, null where its page was left
 * (nothing asked, its questions empty), undefined where it asks nothing a page could draw (asked in its own windows).
 */
function traitAnswerOf(grants, id) {
  if (!traitPageable(getTrait(id))) return undefined;
  return grants?.traits?.[id] ?? null;
}

/** The Other Traits a spec offers: of its group (and its list), not had - but `keep`. */
export function otherGrantOffered(actor, spec, keep = [], exclude = []) {
  const had = new Set([...Array.from(actor?.items ?? []).map(each => each.flags?.["dbu-ttrpg"]?.sourceId), ...exclude]);
  // Not an Option of one of them (Stand Out Robot's Aid Robot, Stand Out Animal's Savage): chosen with that one, as otherTraitsInOrder.
  return traitsOfKind("other", spec.group).filter(trait => !trait.optionOf && (keep.includes(trait.id) || !had.has(trait.id))
    && (!spec.from.length || spec.from.includes(trait.id))).sort((a, b) => a.name.localeCompare(b.name));
}

/** The Factor Traits a `grantsFactorTraitOf` offers: that Factor's, not had - but `keep`. */
function factorGrantOffered(actor, factor, keep = "") {
  const had = new Set(Array.from(actor?.items ?? []).map(each => each.flags?.["dbu-ttrpg"]?.sourceId));
  return traitsOfKind("factors").filter(each => (each.owner === factor) && !each.optionOf && ((each.id === keep) || !had.has(each.id)))
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.name.localeCompare(b.name));
}

/** The Unique Abilities a character holds, by their file. */
async function heldUniques(actor) {
  const { isUniqueAbility } = await import("./unique.mjs");
  return new Set(Array.from(actor?.items ?? []).filter(isUniqueAbility).map(each => each.system.unique?.libraryId));
}

/**
 * Whether a spec needs asking: an Other Trait spec whose list has no more than it gives (Extension Feature's Extension Attack) is given
 * without asking - `auto` the ids; the rest asked.
 */
export function grantAuto(actor, spec) {
  if (spec.kind !== "other") return null;
  const offered = otherGrantOffered(actor, spec);
  return (spec.from.length && (offered.length <= spec.count)) ? offered.map(each => each.id) : null;
}

/** A spec's title on its page: "a Bestial Trait", "a Unique Ability". */
export function grantTitle(spec) {
  if (spec.kind === "other") return (spec.count > 1) ? `${spec.count} ${otherGroupName(spec.group)} Traits` : `a ${otherGroupName(spec.group)} Trait`;
  if (spec.kind === "unique") return "a Unique Ability";
  if (spec.kind === "talent") return "a Talent";
  if (spec.kind === "factor") return `a ${factorName(spec.factor)} Factor Trait`;
  if (spec.label) return `a ${spec.label}`;
  if (spec.kind === "weapons") return "Installed Weapons";
  if (spec.kind === "uaType") return `${getTrait(spec.unique)?.name ?? spec.unique}'s Type`;
  if (spec.kind === "talentQuestions") return getTrait(spec.talent)?.name ?? spec.talent;
  return "your Dragon Ball";
}

/**
 * A spec's page for its race's window (race-window.mjs): `{html, wire, read}` - read giving its answer (ids, an id, the Dragon Ball) or
 * NOT_YET (the same Trait twice, two Weapons of one Type). `count` how many rows (Set Racial Options: those still missing).
 */
export async function grantPage(spec, trait, actor, { count = spec.count ?? 1, exclude = [] } = {}) {
  const escape = Handlebars.escapeExpression;
  const select = (name, pairs, blank = true) => `<select name="${name}">${blank ? '<option value="">-</option>' : ""}${pairs.map(([value, label]) =>
    `<option value="${escape(value)}">${escape(label)}</option>`).join("")}</select>`;
  const row = (label, inner) => `<label class="dbu-respond-option dbu-together-choice"><span class="dbu-respond-name">${escape(label)}</span>${inner}</label>`;
  const one = name => ({ wire: () => {}, read: root => root.querySelector(`[name="${name}"]`)?.value ?? "" });
  if (spec.kind === "other") {
    // Not one chosen on another page of the same window (`exclude` - the Animals' two Traits giving Bestial Traits).
    // What it asks for and the character lacks - a Stand Out Trait's Race - said beside its name, never refused.
    const races = racesOf(actor);
    const pairs = otherGrantOffered(actor, spec, [], exclude).map(each => {
      const why = otherTraitUnfit(each, races);
      return [each.id, why ? `${each.name} (${why})` : each.name];
    });
    const name = otherGroupName(spec.group);
    return { html: `<p class="dbu-respond-hint">${escape((count > 1) ? `Choose ${count} ${name} Traits, different.` : `Choose a ${name} Trait.`)}</p>
      ${Array.from({ length: count }, (each, at) => row((count > 1) ? `${name} Trait ${at + 1}` : `${name} Trait`, select(`grant${at}`, pairs))).join("")}`,
    wire: () => {},
    read: (root, pressed) => {
      const ids = Array.from({ length: count }, (each, at) => root.querySelector(`[name="grant${at}"]`)?.value ?? "").filter(Boolean);
      const twice = new Set(ids).size !== ids.length;
      if (pressed) root.querySelector(".dbu-respond-hint")?.classList.toggle("dbu-wizard-needs", twice);
      return twice ? NOT_YET : ids;
    } };
  }
  if (spec.kind === "unique") {
    const said = value => [].concat(value ?? []).join(", ");
    const most = uniqueChoiceMost(actor, trait?.id, spec.most);
    const pairs = uniqueChoiceOffered(most, await heldUniques(actor), spec.type).map(each => [each.id,
      `${each.name} - ${Number(each.tpCost) || 0} TP${said(each.prerequisite) ? ` - ${said(each.prerequisite)}` : ""}`]);
    return { html: `<p class="dbu-respond-hint">${escape(`A ${spec.type ? `${spec.type.charAt(0).toUpperCase()}${spec.type.slice(1)} ` : ""}Unique Ability of ${Number.isFinite(most) ? `${most} TP or less` : "any TP Cost"}.`)}</p>
      ${row("Unique Ability", select("grant", pairs))}`, ...one("grant") };
  }
  if (spec.kind === "talent") {
    const { talentCategoryOf } = await import("./talent-categories.mjs");
    const pairs = (await talentChoices(talentChoiceSource(trait, spec.options ?? []), actor))
      .map(each => [each.id, `${each.name} (${talentCategoryOf(each)?.label ?? ""})`]);
    return { html: row("Talent", select("grant", pairs)), ...one("grant") };
  }
  if (spec.kind === "factor") {
    return { html: row("Factor Trait", select("grant", factorGrantOffered(actor, spec.factor).map(each => [each.id, each.name]))), ...one("grant") };
  }
  // A Racial Trait, a Normal Trait, another Unique Ability, a Default Costume (grantGapsOf): what may be chosen, on the spec.
  if (spec.label) {
    return { html: row(spec.label, select("grant", spec.options.map(each => [each.value, each.label]))), ...one("grant") };
  }
  if (spec.kind === "uaType") {
    return { html: row("Type", select("grant", [["magical", "Magical"], ["technical", "Technical"]], false)), ...one("grant") };
  }
  if (spec.kind === "talentQuestions") {
    const talent = getTrait(spec.talent);
    return traitPage(talent, actor, optionGroupsOf(talent));
  }
  if (spec.kind === "dragonBall") {
    const sizes = [["nano", "Nano"], ["tiny", "Tiny"], ["small", "Small"]];
    return { html: `${row("Set", '<input type="text" name="set" value="" placeholder="Which set of Dragon Balls"/>')}
      ${row("Size Category", select("size", sizes, false))}${row("Stars", '<input type="number" name="stars" value="1" min="1" max="7"/>')}`,
    wire: () => {},
    read: root => ({ set: String(root.querySelector('[name="set"]')?.value ?? "").trim(), size: root.querySelector('[name="size"]')?.value ?? "small",
      stars: Math.min(7, Math.max(1, Math.floor(Number(root.querySelector('[name="stars"]')?.value) || 1))) }) };
  }
  // Installed Weapons: as many as the Option makes, of different Weapon Types.
  const option = getTrait(spec.option);
  const many = Number(option?.installsWeapons) || 1;
  const { WEAPON_TYPES } = await import("./gear.mjs");
  const ofType = String(option?.installsWeaponType ?? "");
  const categories = traitsOfKind("crafting", "weapon-categories").filter(each => each.weaponType && (each.id !== "shield")
    && (!ofType || (each.weaponType === ofType)));
  const pairs = categories.map(each => [each.id, `${each.name} (${WEAPON_TYPES[each.weaponType]?.label ?? each.weaponType})`]);
  return { html: `<p class="dbu-respond-hint">${escape(`Grade ${Number(option?.installsWeaponGrade) || 2}${(many > 1) ? " - different Weapon Types" : ""}.`)}</p>
    ${Array.from({ length: many }, (each, at) => row(`Weapon ${at + 1}`, select(`grant${at}`, pairs, false))).join("")}`,
  wire: () => {},
  read: (root, pressed) => {
    const ids = Array.from({ length: many }, (each, at) => root.querySelector(`[name="grant${at}"]`)?.value ?? "");
    const types = ids.map(id => categories.find(each => each.id === id)?.weaponType);
    const same = (many > 1) && (new Set(types).size !== types.length);
    if (pressed) root.querySelector(".dbu-respond-hint")?.classList.toggle("dbu-wizard-needs", same);
    return same ? NOT_YET : ids;
  } };
}

/** The Other Traits `item` gave for one spec - its own, or its Option's - in the order given. */
function grantedOthers(actor, item, spec) {
  const ofGroup = new Set(traitsOfKind("other", spec.group).map(each => each.id));
  return Array.from(actor?.items ?? []).filter(each => (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)
    && ofGroup.has(each.flags?.["dbu-ttrpg"]?.sourceId)
    && (String(each.flags?.["dbu-ttrpg"]?.grantedByOption ?? "") === spec.option));
}

/**
 * Those Other Traits by row (`count` of them, null where empty): each where its `grantSlot` puts it - changed on its pencil, it keeps its
 * row - and one given before rows were kept in the first empty.
 */
function grantRows(given, count) {
  const rows = Array(count).fill(null);
  const loose = [];
  for (const each of given) {
    const at = each.flags?.["dbu-ttrpg"]?.grantSlot;
    if (Number.isInteger(at) && (at < count) && !rows[at]) rows[at] = each;
    else loose.push(each);
  }
  for (let at = 0; at < count; at++) if (!rows[at]) rows[at] = loose.shift() ?? null;
  return rows;
}

/** The rows of an Other Trait spec still empty on `item` (Set Racial Options fills those). */
export function emptyGrantRows(item, spec) {
  return grantRows(grantedOthers(item?.actor, item, spec), spec.count).map((each, at) => (each ? -1 : at)).filter(at => at >= 0);
}

/** The Unique Ability `item` gave by its choice: one it gave that is none it names. */
function grantedUniqueChoice(actor, item, file) {
  const named = new Set([...listOf(file?.grantsUnique), ...chosenOptions(item).flatMap(option => listOf(option.grantsUnique))]);
  return Array.from(actor?.items ?? []).find(each => (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id) && each.system?.unique
    && !named.has(each.system.unique.libraryId)) ?? null;
}

/** The Factor Trait `item` gave (`grantsFactorTraitOf`). */
function grantedFactorTrait(actor, item, file) {
  return Array.from(actor?.items ?? []).find(each => (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id) && (each.type === "racial")
    && (factorOf(getTrait(each.flags?.["dbu-ttrpg"]?.sourceId ?? "")) === String(file?.grantsFactorTraitOf ?? ""))) ?? null;
}

/** A choice answered "None", kept on the Item: a Normal Trait lost in the exchange, no other Unique Ability wanted. */
const NONE = "none";
const answeredNone = (item, key) => (item?.system?.chosen ?? []).some(entry => (entry.key === key) && (entry.value === NONE));

/**
 * Were-Beast (2)'s Normal Trait (`asksNormalTrait`), "the Secondary Racial Trait you exchanged for this Factor Trait": `{current, options}` -
 * which of the character's own Racial Traits, or None, the one exchanged not kept. Null for any other Trait; and where it was exchanged on
 * the Trait's row, the Normal Trait that one, marked (race-traits.mjs markNormalTraits) - nothing to choose.
 */
function normalTraitChoice(actor, item, file) {
  if (!file?.asksNormalTrait) return null;
  const own = ownedRacialTraits(actor).filter(each => (each.id !== item.id) && !each.system?.factor);
  const marked = own.find(each => each.flags?.["dbu-ttrpg"]?.normalTrait);
  const exchanged = String(item.flags?.["dbu-ttrpg"]?.exchangedFor ?? "");
  if (exchanged && (marked?.flags?.["dbu-ttrpg"]?.sourceId === exchanged)) return null;
  return { current: marked?.id ?? (answeredNone(item, `${file.id}#normal`) ? NONE : ""),
    options: [...own.map(each => ({ value: each.id, label: each.name })), { value: NONE, label: "None" }] };
}

/**
 * Psychic (4)'s "If you already had access to that Unique Ability, you may instead gain access to a Unique Ability with a TP Cost of 20 or
 * less" (`grantsUniqueInstead`): `{current, options}`, None among them ("you may") - null where what it names came from it, or is not had.
 * Its Prerequisites the table's.
 */
function uniqueInsteadChoice(actor, item, file) {
  const most = Number(file?.grantsUniqueInstead) || 0;
  if (!most) return null;
  const uniques = Array.from(actor?.items ?? []).filter(each => each.system?.unique?.libraryId);
  const given = grantedUniqueChoice(actor, item, file);
  const already = listOf(file.grantsUnique).some(id => uniques.some(each => (each.system.unique.libraryId === id)
    && (each.flags?.["dbu-ttrpg"]?.grantedBy !== item.id)));
  if (!given && !already) return null;
  const current = String(given?.system?.unique?.libraryId ?? "");
  const held = new Set(uniques.map(each => each.system.unique.libraryId).filter(id => id !== current));
  const said = value => [].concat(value ?? []).join(", ");
  return { current: current || (answeredNone(item, `${file.id}#instead`) ? NONE : ""),
    options: [...uniqueChoiceOffered(most, held, "", current).map(each => ({ value: each.id,
      label: `${each.name} - ${Number(each.tpCost) || 0} TP${said(each.prerequisite) ? ` - ${said(each.prerequisite)}` : ""}` })), { value: NONE, label: "None" }] };
}

/** The Normal Trait or the other Unique Ability chosen on the pencil: the one before let go, the new one marked or given. */
async function changeOwnGrant(item, file, which, value) {
  const actor = item?.actor;
  const choice = !actor ? null : (which === "normal") ? normalTraitChoice(actor, item, file) : uniqueInsteadChoice(actor, item, file);
  if (!choice || !value || (choice.current === value) || !choice.options.some(each => each.value === value)) return false;
  if (which === "normal") {
    for (const each of ownedRacialTraits(actor).filter(other => other.flags?.["dbu-ttrpg"]?.normalTrait)) await each.unsetFlag("dbu-ttrpg", "normalTrait");
    if (value !== NONE) await actor.items.get(value)?.setFlag("dbu-ttrpg", "normalTrait", true);
  } else {
    const had = grantedUniqueChoice(actor, item, file);
    if (had) await actor.deleteEmbeddedDocuments("Item", [had.id]);
    if (value !== NONE) {
      const { uniqueItemFrom } = await import("./unique.mjs");
      await actor.createEmbeddedDocuments("Item", [freeUnique(uniqueItemFrom, getTrait(value), item)]);
    }
  }
  const key = `${file.id}#${which}`;
  await item.update({ "system.chosen": [...(item.system.chosen ?? []).filter(entry => entry.key !== key),
    ...((value === NONE) ? [{ key, value: NONE, label: `${file.name}: no ${(which === "normal") ? "Normal Trait" : "other Unique Ability"}` }] : [])] });
  return true;
}

/**
 * What it gave that was chosen, as rows of its pencil (the user's, 2026-11-28: Uncanny Monster's Bestial and Monstrous Traits could not be
 * chosen again): each Other Trait it gives - one row each - the Unique Ability it gives by choice, the Factor Trait it gives. Changing
 * one takes the old off and gives the new (changeChoice).
 */
async function grantRowsOf(item, file) {
  const actor = item?.actor;
  if (!actor || !file) return [];
  const rows = [];
  for (const spec of grantSpecsOf(file, chosenOptions(item).map(option => option.id))) {
    // Its Other Traits (Monstrous Ascension's Monstrous and Bestial Trait, Uncanny Monster's): one box, their names, its window - as the
    // Wild Cards are picked (the user's, 2026-12-13). `current` its names, "" for none.
    if (spec.kind === "other") {
      const plan = otherGrantPlan(item, spec);
      rows.push({ pick: true, which: `grantpick|${spec.key}`, key: spec.key, current: plan.picked.map(id => getTrait(id)?.name ?? id).join(", "),
        label: `${otherGroupName(spec.group)} Trait${(spec.count > 1) ? "s" : ""}`, left: Math.max(0, plan.choose - plan.picked.length),
        choose: plan.choose });
    }
    if (spec.kind === "unique") {
      const had = grantedUniqueChoice(actor, item, file);
      const current = String(had?.system?.unique?.libraryId ?? "");
      const held = await heldUniques(actor);
      held.delete(current);
      rows.push({ which: "unique", current, label: "Unique Ability",
        options: uniqueChoiceOffered(uniqueChoiceMost(actor, file.id, spec.most), held, spec.type, current).map(each => ({ value: each.id, label: `${each.name} - ${Number(each.tpCost) || 0} TP`,
          selected: each.id === current })) });
    }
    if (spec.kind === "factor") {
      const current = String(grantedFactorTrait(actor, item, file)?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
      rows.push({ which: "factor", current, label: "Factor Trait",
        options: factorGrantOffered(actor, spec.factor, current).map(each => ({ value: each.id, label: each.name, selected: each.id === current })) });
    }
  }
  for (const [which, label, choice] of [["normal", "Normal Trait", normalTraitChoice(actor, item, file)],
    ["instead", "Unique Ability instead", uniqueInsteadChoice(actor, item, file)]]) {
    if (choice) rows.push({ which, label, current: choice.current, options: choice.options.map(each => ({ ...each, selected: each.value === choice.current })) });
  }
  return rows;
}

/**
 * An Other Trait grant (`grantsOther` - its own or its Option's) as one choice: every Trait of its group (its `grantsOtherFrom` list), those had
 * not given by it there (`had`), how many, those given by row (`places`) and picked.
 */
export function otherGrantPlan(item, spec) {
  const actor = item?.actor ?? item?.parent ?? null;
  const mine = grantedOthers(actor, item, spec);
  const places = grantRows(mine, spec.count).map(each => String(each?.flags?.["dbu-ttrpg"]?.sourceId ?? ""));
  const pool = traitsOfKind("other", spec.group).filter(trait => !trait.optionOf && (!spec.from.length || spec.from.includes(trait.id)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const mineIds = new Set(mine.map(each => each.id));
  const owned = new Set(Array.from(actor?.items ?? []).filter(each => !mineIds.has(each.id)).map(each => each.flags?.["dbu-ttrpg"]?.sourceId));
  return { spec, choose: spec.count, places, picked: places.filter(Boolean), pool, had: pool.map(trait => trait.id).filter(id => owned.has(id)) };
}

/** Its Other Traits set to those picked, row by row as the Wild Cards are (wildCardMoves; each by changeGrant). Whether any changed. */
export async function setOtherGrant(item, spec, picks) {
  const file = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  const plan = otherGrantPlan(item, spec);
  let changed = false;
  for (const [which, next] of wildCardMoves(plan.places, picks, plan.choose)) {
    const current = item.actor?.items?.get?.(item.id) ?? item;
    changed = (await changeGrant(current, file, `other|${spec.group}|${spec.option}|${which - 1}`, next)) || changed;
  }
  return changed;
}

/** Its Other Traits' window (traitPickWindow) over `host`, for the grant of that key: what is picked set as it closes. Whether any changed. */
export async function otherGrantWindow(item, key, host) {
  const file = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  const spec = grantSpecsOf(file, chosenOptions(item).map(option => option.id)).find(each => (each.kind === "other") && (each.key === key));
  if (!spec || !host) return false;
  const plan = otherGrantPlan(item, spec);
  if (!plan.pool.length) return false;
  const name = otherGroupName(spec.group);
  // What it asks for and the character lacks - a Stand Out Trait's Race - said, never refused.
  const races = racesOf(item.actor);
  const picks = await traitPickWindow(host, { title: `${item.name} - ${name} Trait${(spec.count > 1) ? "s" : ""}`, noun: `${name} Traits`,
    step: name, pool: plan.pool, picked: plan.picked, had: plan.had, choose: plan.choose, noteOf: trait => otherTraitUnfit(trait, races) });
  return picks ? setOtherGrant(item, spec, picks) : false;
}

/** A grant row changed (grantRowsOf): the one it gave there taken off, the new one given by it ("" - none). False where nothing changed. */
async function changeGrant(item, file, which, value) {
  const actor = item?.actor;
  if (!actor || !file) return false;
  if (which === "unique") {
    const had = grantedUniqueChoice(actor, item, file);
    if (String(had?.system?.unique?.libraryId ?? "") === value) return false;
    const spec = grantSpecsOf(file, chosenOptions(item).map(option => option.id)).find(each => each.kind === "unique");
    const held = await heldUniques(actor);
    const most = uniqueChoiceMost(actor, file.id, spec?.most);
    const picked = value ? uniqueChoiceOffered(most, held, spec?.type ?? "").find(each => each.id === value) : null;
    if (value && !picked) return false;
    if (had) await actor.deleteEmbeddedDocuments("Item", [had.id]);
    if (picked) {
      const { uniqueItemFrom } = await import("./unique.mjs");
      await actor.createEmbeddedDocuments("Item", [chosenUnique(uniqueItemFrom, picked, item,
        { type: spec?.type || "", most, leftover: file.grantsUniqueChoiceLeftover === true })]);
    }
    return true;
  }
  if (which === "factor") {
    const had = grantedFactorTrait(actor, item, file);
    if (String(had?.flags?.["dbu-ttrpg"]?.sourceId ?? "") === value) return false;
    const picked = value ? factorGrantOffered(actor, String(file.grantsFactorTraitOf), "").find(each => each.id === value) : null;
    if (value && !picked) return false;
    if (had) await removeRacialTrait(actor, had.id);
    if (picked) await addRacialTrait(actor, picked, { grantedBy: item.id });
    return true;
  }
  const [, group, option, at] = String(which).split("|");
  const spec = grantSpecsOf(file, chosenOptions(item).map(each => each.id)).find(each => (each.kind === "other") && (each.group === group)
    && (each.option === option));
  if (!spec) return false;
  const old = grantRows(grantedOthers(actor, item, spec), spec.count)[Number(at) || 0] ?? null;
  if (String(old?.flags?.["dbu-ttrpg"]?.sourceId ?? "") === value) return false;
  if (value && !otherGrantOffered(actor, spec).some(each => each.id === value)) return false;
  if (old) await removeRacialTrait(actor, old.id);
  if (value) {
    const given = await giveOtherTrait(actor, item, value, option ? {} : otherPresetsOf(file));
    if (given) await given.setFlag("dbu-ttrpg", "grantSlot", Number(at) || 0);
    if (given && option) await given.setFlag("dbu-ttrpg", "grantedByOption", option);
    if (given && !option && file.wereTraits) await given.setFlag("dbu-ttrpg", "wereTrait", true);
  }
  return true;
}

/** What it gives by choice and has not been given (unansweredOf): an Other Trait spec short of its count, a Unique Ability or Factor
 * Trait not given, a Talent not chosen. Read off the character - none where the Item is on none. */
function grantGapsOf(item, file) {
  const actor = item?.actor;
  if (!actor || !file) return [];
  const gaps = [];
  for (const spec of grantSpecsOf(file, chosenOptions(item).map(option => option.id))) {
    if (spec.kind === "other") {
      const given = grantedOthers(actor, item, spec).length;
      if ((given < spec.count) && (otherGrantOffered(actor, spec).length > 0)) gaps.push({ kind: "grant", spec, missing: spec.count - given });
    }
    if ((spec.kind === "unique") && !grantedUniqueChoice(actor, item, file)) gaps.push({ kind: "grant", spec, missing: 1 });
    if ((spec.kind === "factor") && !grantedFactorTrait(actor, item, file)) gaps.push({ kind: "grant", spec, missing: 1 });
    if ((spec.kind === "talent") && !(item.system?.chosen ?? []).some(entry => entry.key === `${file.id}#talent`)) {
      gaps.push({ kind: "grant", spec, missing: 1 });
    }
  }
  // The Racial Trait of a `grantsRacialOf` (Majin Mania's), where there is one to choose.
  if (file.grantsRacialOf && !(item.system?.chosen ?? []).some(entry => (entry.key === `${file.id}#racial`) && entry.value)
    && racialGrantChoices(file, actor).length) gaps.push({ kind: "grant", missing: 1, spec: { kind: "racial", key: "racial", label: racialGrantLabel(file),
      options: racialGrantChoices(file, actor).map(each => ({ value: each.id, label: each.name })) } });
  // Were-Beast's Normal Trait, Psychic's other Unique Ability, Majin Style's Default Costume.
  for (const [kind, label, choice] of [["normal", "Normal Trait", normalTraitChoice(actor, item, file)],
    ["instead", "Unique Ability instead", uniqueInsteadChoice(actor, item, file)], ["costume", "Default Costume", defaultCostumeRow(item)]]) {
    if (choice && !choice.current) gaps.push({ kind: "grant", missing: 1, spec: { kind, key: kind, label, options: choice.options } });
  }
  return gaps;
}

/**
 * A Racial Trait's file, as the Item a character takes - its Option and choices asked now ("At Character Creation,
 * choose ..."), their scripts written into its own. Null if backed out of anywhere.
 *
 * @returns {Promise<?{data: object, grants: {unique: {id: string, restrictions: string[]}[], talents: string[]}}>}
 */
export async function racialItemFrom(trait, actor = null, { presetOption = "", presetChoice = "", answers = undefined } = {}) {
  const chosen = [];
  // `answers` (a race's own Traits, asked in its window - race-window.mjs; the user's, 2026-11-27): its page's answers, written in, nothing
  // asked; null where the window was closed before its page was answered - the Trait given all the same, what was not answered empty (its
  // own part of the script out, no Option chosen), for Set Racial Options to ask later (unansweredOf). Undefined: asked here, a window
  // a question, as any other Trait is.
  const together = answers;
  let own = (together === null) ? await unansweredOwn(trait) : await answered(trait, chosen, actor, presetChoice, together?.choices ?? null);
  // A page's answer short of a choice: the blocks naming one left out (unansweredOwn), the Trait given all the same - what was answered
  // kept, so only the rest is asked; its pencil writes the whole once every one is made (changeChoice).
  if ((own === null) && together) own = await unansweredOwn(trait);
  if (own === null) return null;
  const scripts = [own];
  const texts = [];
  const unique = listOf(trait.grantsUnique).map(id => ({ id, restrictions: listOf(trait.uniqueRestrictions),
    choices: restrictionChoicesOf(trait) }));
  const talents = listOf(trait.grantsTalent);
  // One chosen of a TP Cost or less - the Trait's own (Denizen of the Demon Realm's) or an Option's (Riches of Mysticism's).
  let uniqueChoice = Number(trait.grantsUniqueChoice) || 0;
  let uniqueChoiceType = String(trait.grantsUniqueChoiceType ?? "");

  // Each Option effect in turn - Technological Being's (2) one, then (3) two.
  // Difference in Shell's Choice: "Depending on your choice for the Option effect of Pieces of the Hive" - that one's, not asked.
  // More than a Minion (3): "Depending on your Race" - the race's, not asked.
  if (!presetOption && trait.optionsFollow) {
    const followed = Array.from(actor?.items ?? []).find(each => each.flags?.["dbu-ttrpg"]?.sourceId === String(trait.optionsFollow));
    const held = (followed?.system?.chosen ?? []).find(entry => entry?.key === "option")?.value ?? "";
    presetOption = racialOptionsOf(trait.id).find(option => held && (String(option.follows ?? "") === held))?.id ?? "";
  }
  for (const group of optionGroupsOf(trait)) {
    const options = group.options;
    // Named by what gives it - Troll's "you must select Thick Hide for its Option effect" - not asked.
    if (together === null) continue;
    const picked = (presetOption && (group.count === 1) && options.some(entry => entry.id === presetOption))
      ? [presetOption] : together ? (together.options?.[group.effect] ?? null) : await askOptions(trait, options, group.count, group.effect);
    if (!picked && together) continue;
    if (!picked) return null;
    for (const id of picked) {
      const option = options.find(entry => entry.id === id);
      const before = chosen.length;
      chosen.push({ key: "option", value: option.id, label: option.name });
      // Its own choice as its page answered it - not there, the Option not chosen either, asked whole later.
      const missing = together && option.choose && !(option.id in (together.optionChoices ?? {}));
      const script = missing ? null : await answered(option, chosen, actor, "",
        together ? { 1: together.optionChoices?.[option.id] ?? "" } : null);
      if ((script === null) && together) {
        chosen.length = before;
        continue;
      }
      if (script === null) return null;
      scripts.push(`#@ option ${option.id} | ${option.name}\n${script}\n#@ end`);
      texts.push(`${option.name}: ${String(option.text ?? "").trim()}`);
      unique.push(...listOf(option.grantsUnique).map(each => ({ id: each, restrictions: listOf(option.uniqueRestrictions),
        option: option.id, advancements: listOf(option.uniqueAdvancements) })));
      talents.push(...listOf(option.grantsTalent));
      if (Number(option.grantsUniqueChoice) > 0) {
        uniqueChoice = Number(option.grantsUniqueChoice);
        uniqueChoiceType = String(option.grantsUniqueChoiceType ?? "");
      }
    }
  }

  return {
    data: {
      name: trait.name,
      type: RACIAL_TYPE,
      img: trait.img || "icons/sundries/books/book-red-exclamation.webp",
      flags: { "dbu-ttrpg": { sourceId: trait.id } },
      system: {
        description: trait.description ?? "",
        text: trait.text ?? "",
        // Its Addendum effect's text box, as written - shown in the Item's Options tab (the user's).
        addendum: String(trait.addendum ?? "").trim(),
        script: scripts.filter(Boolean).join("\n\n"),
        // A Factor Trait's: the race it is for alone ("Saiyan Factor Trait"), where it is for one.
        race: factorOf(trait) ? String(trait.race ?? "") : ((trait.kind === "other") ? "" : (trait.owner ?? "")),
        category: String(trait.category ?? ""),
        importance: trait.subrace ? "primary" : String(trait.importance ?? ""),
        subrace: String(trait.subrace ?? ""),
        factor: factorOf(trait),
        // An Other Trait's group - its folder: Evolution, Bestial, Monstrous.
        other: (trait.kind === "other") ? String(trait.owner ?? "") : "",
        chosen
      }
    },
    grants: { unique, talents,
      // Denizen of the Demon Realm's: one of that type and TP Cost or less, chosen. Marvelous Magic's: what is left of it for its Advancements.
      uniqueChoice, uniqueChoiceType, uniqueChoiceLeftover: trait.grantsUniqueChoiceLeftover === true }
  };
}

/**
 * A Racial Trait Item's script made again from its file (the user's, 2026-11-29: "Refresh Racial Traits" brings a Trait's fixes to a
 * character that has it - a race's own Trait cannot be taken off to be added again): its Option(s) and choices as the Item recorded them
 * (`chosen`), answered from there - nothing asked - and its Past Life's Skill and Attribute written in. The new script, or null where the
 * file is gone. What was written by hand on its Effect tab is replaced, as the file now says.
 */
export async function refreshedTraitScript(actor, item) {
  const trait = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  if (!trait) return null;
  const chosen = item.system?.chosen ?? [];
  const valueOf = key => chosen.find(entry => entry.key === key)?.value;
  const choices = {};
  for (const [which, key] of [[1, trait.id], [2, `${trait.id}#2`], [3, `${trait.id}#3`], [4, `${trait.id}#4`]]) {
    const value = valueOf(key);
    if (value !== undefined) choices[which] = value;
  }
  const picked = new Set(chosen.filter(entry => entry.key === "option").map(entry => entry.value));
  const options = {};
  const optionChoices = {};
  for (const group of optionGroupsOf(trait)) {
    options[group.effect] = group.options.filter(option => picked.has(option.id)).map(option => option.id);
    for (const option of group.options) {
      const value = valueOf(option.id);
      if (picked.has(option.id) && (value !== undefined)) optionChoices[option.id] = value;
    }
  }
  // An Item older than its choices being recorded - a choice its file asks with none kept, an Option with none named - is left as it is:
  // made again, that part would come out empty.
  if (trait.choose && !(1 in choices) && String(item.system?.script ?? "").trim()) return null;
  if (optionGroupsOf(trait).length && !picked.size && String(item.system?.script ?? "").includes("#@ option")) return null;
  const made = await racialItemFrom(trait, actor, { answers: { choices, options, optionChoices } });
  if (!made) return null;
  const past = item.flags?.["dbu-ttrpg"]?.pastLife;
  let script = String(made.data.system.script ?? "");
  if (past) script = script.replaceAll("$pastSkill", past.skill ?? "").replaceAll("$pastAttribute", past.attribute ?? "");
  return script;
}

/**
 * Add a Racial Trait to a character: its Item, and what it gives - each Unique Ability free and without its
 * Requirements, marked as given by it so it goes with it; each Talent, kept if it is ever lost. One already held is not
 * given twice; a Talent or Unique Ability not written yet is named.
 */
export async function addRacialTrait(actor, trait, { grantedBy = "", presetOption = "", presetChoice = "", transformation = "", made: given = null,
  grants = undefined } = {}) {
  // `grants` (its race's window - race-traits.mjs; the user's, 2026-11-28): what it gives that is chosen (grantSpecsOf), answered there by
  // key - nothing asked here; a key missing (the window closed first), none given, its pencil or Set Racial Options to choose later.
  // Undefined: not asked either (the owner's, 2026-12-03, 2026-12-22) - but the Dragon Ball, which has nowhere on a sheet to be set.
  // `made`: its Item's data already asked (race-traits.mjs, all of a race's asked in one window before any is made).
  // Nothing asked as it is gained (the user's, 2026-12-03: "que se haga puramente a mano"): what it asks left unanswered - its own part
  // of the script out, no Option chosen - and marked on the sheet till its pencil chooses it (pendingOf). What another names (a preset
  // Option or choice) given all the same.
  const made = given ?? await racialItemFrom(trait, actor, { presetOption, presetChoice,
    answers: { choices: presetChoice ? { 1: presetChoice } : {}, options: {}, optionChoices: {} } });
  if (!made) return null;
  // Personified Dragon Ball: "select a set of Dragon Balls (including a Size Category from Nano to Small) and a number of
  // stars from among them".
  if (trait.dragonBall) {
    const ball = (grants !== undefined) ? (grants.dragonBall ?? null) : await askDragonBall(trait);
    if (!ball && (grants === undefined)) return null;
    if (ball) made.data.flags["dbu-ttrpg"].dragonBall = ball;
  }
  // Lingering Power (1): the Past Life - and from it the Skill, the Attribute, the Talent and the base Tier its effects read.
  if (trait.pastLife) {
    const past = await askPastLife(actor, trait);
    if (!past) return null;
    made.data.flags["dbu-ttrpg"].pastLife = past;
    made.data.system.script = String(made.data.system.script ?? "").replaceAll("$pastSkill", past.skill)
      .replaceAll("$pastAttribute", past.attribute);
    if (past.talent) made.grants.talents = [...(made.grants.talents ?? []), past.talent];
  }
  // Protector of the Dragon Ball (8): "you may gain a Talent from the Weapon, Magic, Physical, or Energy Talent Categories" - which, asked.
  // Or a chosen Option's - Pack Animal's Teamwork Talent (talentChoiceSource).
  const fromCategories = listOf(talentChoiceSource(trait, (made.data.system.chosen ?? []).filter(entry => entry.key === "option")
    .map(entry => entry.value))?.grantsTalentChoiceFrom);
  if (fromCategories.length) {
    const { talentCategoryOf } = await import("./talent-categories.mjs");
    const had = new Set(Array.from(actor.items ?? []).filter(each => each.type === "talent").map(each => each.flags?.["dbu-ttrpg"]?.sourceId));
    const anyCategory = fromCategories.includes("any");
    const offered = traitsOfKind("talents").filter(talent => (anyCategory || fromCategories.includes(talentCategoryOf(talent)?.id))
      && !had.has(talent.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (offered.length) {
      // Not asked as it is gained (the user's, 2026-12-03): chosen on its Options tab (choiceRowsOf's Talent row), marked till then.
      const picked = grants?.talent ?? "";
      if (offered.some(talent => talent.id === picked)) {
        made.grants.talents = [...(made.grants.talents ?? []), picked];
        // Kept as one of its choices, so its Options tab shows it and may change it (choiceRowsOf, changeChoice).
        made.data.system.chosen = [...(made.data.system.chosen ?? []),
          { key: `${trait.id}#talent`, value: picked, label: `${trait.name}: ${offered.find(talent => talent.id === picked)?.name ?? picked}` }];
      }
    }
  }
  // Ghost (2): "If you already have access to the Soar Maneuver, gain access to the Frequent Flyer Talent" - read before it is gained.
  const [ifManeuver, insteadTalent] = String(trait.grantsTalentIfManeuver ?? "").split("=").map(each => each.trim());
  if (ifManeuver && insteadTalent && (actor.system?.effects?.slots?.[`maneuver.${ifManeuver}`] === true)) {
    made.grants.talents = [...(made.grants.talents ?? []), insteadTalent];
  }
  // Given by another - Bestial Evolution's Bestial Trait - it goes with that one.
  if (grantedBy) made.data.flags["dbu-ttrpg"].grantedBy = grantedBy;
  // A Transformation Trait: belongs to its Transformation Item (transformations.mjs), made and taken away with it.
  if (transformation) made.data.system.transformation = transformation;
  const [item] = await actor.createEmbeddedDocuments("Item", [made.data]);
  if (!item) return null;
  // What it gives by choice not asked either (the user's, 2026-12-03) - its pencil gives it (grantRowsOf), marked till then.
  await giveGrants(actor, item, made.grants, trait.name, grants ?? {});
  await automateAll(actor, item);
  // A Special Item it makes - Neko Majin-Dama's: "At Character Creation, create a Majin-Dama Special Accessory, which is
  // Integrated into your Character".
  // Any other Basic Item, as a Talent's are - at `grantsGearDC`, Integrated with `grantsGearIntegrated` (Onboard Computer's Scouter).
  const otherGear = listOf(trait.grantsGear).filter(id => id !== "majin-dama");
  if (otherGear.length) await (await import("./talents.mjs")).grantTalentGear(actor, item, { ...trait, grantsGear: otherGear.join(",") });
  for (const gearId of listOf(trait.grantsGear)) {
    const { MAJIN_DAMA, damaItemData } = await import("./majin-dama.mjs");
    if (gearId !== MAJIN_DAMA) continue;
    const data = await damaItemData(actor, { grantedBy: item.id });
    if (data) await actor.createEmbeddedDocuments("Item", [data]);
  }
  // A Weapon it makes - Claws': "Create a Physical Weapon of the Slashing Category with a Craftsmanship Grade of 2 ... This Weapon
  // becomes Integrated while you possess this Bestial Trait" - on the Gear tab, gone with it.
  if (trait.grantsWeapon) await grantWeapon(actor, item, trait);
  // Nameless Horde (4): "You have access to the 'Full Power' Signature Techniques" - on the Techniques list, gone with it.
  // Seedling Biology (1): the Saibamen's Signature Techniques, the same way.
  // A Transformation Trait's own, written in its header (Golden Oozaru's Fire Breath, Evil Aura's Evil Techniques).
  const techniques = [...grantedTechniqueItems(String(trait.grantsTechniques ?? ""), item.id), ...techniqueItemsFrom(trait, item.id)];
  if (techniques.length) await actor.createEmbeddedDocuments("Item", techniques);
  // Biological Weapon (1): a Signature Technique made as it is gained.
  if (trait.grantsSignature) await grantSignature(actor, item, String(trait.grantsSignature));
  // Character Perks it gives - More than a Minion (2)'s "an Attribute Addition, a Skill Improvement, and a Talent".
  if (trait.grantsPerk) await grantPerks(actor, item.name, listOf(trait.grantsPerk));
  // Natural Armor it gives - Survivor's Plating - made before its Options, which may put a Quality on it.
  if (trait.naturalArmor) await (await import("./natural-armor.mjs")).grantNaturalArmor(actor, item, String(trait.naturalArmor),
    listOf(trait.naturalArmorQualities));
  // And a Quality on it in no Slot - Sturdy Shell's Dense Armor, Treacherous Spikes' Spiked; Reinforced Suit's two.
  if (trait.naturalArmor) for (const quality of listOf(trait.naturalArmorQuality)) await platingQuality(actor, item, quality, true);
  for (const option of chosenOptions(item)) await madeByOption(actor, item, option, grants);
  if (trait.defaultCostume) await firstDefaultCostume(actor);
  // An Other Trait it gives - Bestial Evolution's "Select and gain a Bestial Trait of your choice": answered on its race's window, else
  // on its Options tab.
  // Fallen Idol's two: one of each group it names.
  // Feline Build's: two, of the four it names.
  const from = listOf(trait.grantsOtherFrom);
  for (const group of listOf(trait.grantsOther)) {
    // Answered on its race's window: those, nothing asked.
    if (grants !== undefined) {
      for (const [at, id] of [].concat(grants[`other:${group}:`] ?? []).entries()) {
        const other = await giveOtherTrait(actor, item, id, otherPresetsOf(trait), traitAnswerOf(grants, id));
        if (other) await other.setFlag("dbu-ttrpg", "grantSlot", at);
        if (other && trait.wereTraits) await other.setFlag("dbu-ttrpg", "wereTrait", true);
      }
      continue;
    }
    for (let n = 0; n < Math.max(1, Number(trait.grantsOtherCount) || 1); n++) {
      const given = await grantOtherTrait(actor, item, group, from, otherPresetsOf(trait));
      if (given) await given.setFlag("dbu-ttrpg", "grantSlot", n);
      // Were-Beast (1): "These are known as your 'Were-Traits'" - applying only in a Round chosen for them (aside.mjs).
      if (given && trait.wereTraits) await given.setFlag("dbu-ttrpg", "wereTrait", true);
    }
  }
  // Robot Ripoff (2): "Gain a Factor Trait from Alternate Upbringing" - answered on its race's window, else on its Options tab; gone with it.
  if (trait.grantsFactorTraitOf && getTrait(grants?.factor ?? "")) await addRacialTrait(actor, getTrait(grants.factor), { grantedBy: item.id });
  // Majin Genes (2), Genetic Focus: Majins (2), Super Majin's Majin Mania (5): "Gain access to a Majin Secondary Trait of your choice" - not
  // asked as it is gained (the user's, 2026-12-22): marked till it is chosen on its Options tab (racialGrantRow); gone with it.
  // Wild and Wondrous (1): "select 3 Majin Secondary Racial Traits that you do not possess. These become known as your Wild Cards" - not
  // asked as it is gained (the user's, 2026-12-13): marked till they are picked on its Options tab (unansweredOf's "wild").
  // Were-Beast (2): "the Secondary Racial Trait you exchanged for this Factor Trait becomes known as your 'Normal Trait'" - which, not
  // asked either: chosen on its Options tab (normalTraitChoice), marked till then.
  // "Gain access to the Evil Saiyan Enhancement" (`grantsTransformation:` - Heart of Evil's, Emperor's every Stage of Metamorphosis): each
  // added where it is not had, gone with the Trait (`grantedBy`).
  // An Option's too - Saiyan Heritage's Tailed: "you have access to the Oozaru Alternate Form".
  // `grantsTransformation: chosen` - the one its `choose:` was answered with (Awoken Embers (1)'s).
  const chosenTransformation = (item.system?.chosen ?? []).find(entry => entry.key === trait.id)?.value ?? "";
  await giveTransformations(actor, item, trait, listOf(trait.grantsTransformation).map(id => ((id === "chosen") ? chosenTransformation : id)));
  for (const option of chosenOptions(item)) await giveTransformations(actor, item, trait, listOf(option.grantsTransformation), option.id);
  // A Stack of an Awakening, outside the Awakening Limit (`grantsFreeStack: spirit-control`).
  if (trait.grantsFreeStack) await (await import("./transformations.mjs")).giveFreeStack(actor, String(trait.grantsFreeStack));
  const [withAwakening, withIt] = String(trait.grantsTransformationWith ?? "").trim().split(/\s+/);
  if (withIt && Array.from(actor.items).some(each => (each.type === "transformation") && (each.system?.transformationId === withAwakening)
    && ((Number(each.system?.stacks) || 0) > 0))) await giveTransformations(actor, item, trait, [withIt]);
  return item;
}

/**
 * What a Transformation's Mastery Traits give (`grantsTransformation` - Demon God Redux (1)'s Superior Demon God), given once so far Mastered: as its
 * Mastery is set (registerRacialHooks), not as the Traits are made with it.
 */
export async function giveMasteryGrants(actor, transformation) {
  for (const item of Array.from(actor?.items ?? []).filter(each => (each.type === RACIAL_TYPE) && (each.system?.transformation === transformation?.id))) {
    const trait = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    if (trait?.slot === "mastery") await giveTransformations(actor, item, trait, listOf(trait.grantsTransformation));
  }
}

/** The Transformations a Trait - or its Option (`option`, its id) - gives: each where it is not had, given by it, gone with it. */
async function giveTransformations(actor, item, trait, ids, option = "") {
  if (!ids.some(Boolean)) return;
  // A Mastery Trait's, not Mastered so far: not yet (giveMasteryGrants).
  if ((trait?.slot === "mastery") && !((Number(actor.items.get(item.system?.transformation ?? "")?.system?.mastery) || 0) >= (Number(trait.mastery) || 1))) return;
  const T = await import("./transformations.mjs");
  for (const id of ids.filter(Boolean)) {
    const already = T.transformationItems(actor).find(each => each.system?.transformationId === id);
    // "If you already have access to the ... Enhancement, master it if it isn't already mastered" (`mastersGranted: true`).
    if (already && (trait?.mastersGranted === true) && !(Number(already.system?.mastery) > 0)) await already.update({ "system.mastery": 1 });
    if (already) continue;
    const given = await T.addTransformation(actor, id);
    if (given) await given.setFlag("dbu-ttrpg", "grantedBy", item.id);
    if (given && option) await given.setFlag("dbu-ttrpg", "grantedByOption", option);
  }
}

/**
 * What a Trait makes of its choice (`grantsTransformation: chosen` - Awoken Embers (1); `grantsWeapon: chosen` - Integrated Weapon), as it is chosen
 * on its Options tab - nothing being asked as it is gained. Chosen again: the Transformation it gave before off, the new one on; its Weapon made
 * the new Category's, its Grade, Qualities and name (but its Category's) kept.
 */
async function givenByChoice(item, file, old, value) {
  const actor = item?.actor;
  if (!actor || (old === value)) return;
  if (listOf(file.grantsTransformation).includes("chosen")) {
    const T = await import("./transformations.mjs");
    const before = T.transformationItems(actor).find(each => old && (each.system?.transformationId === old)
      && (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id));
    if (before) await T.removeTransformation(actor, before.id);
    await giveTransformations(actor, item, file, [value]);
  }
  if (String(file.grantsWeapon) !== "chosen") return;
  const weapon = Array.from(actor.items).find(each => (each.type === "gear") && (each.system?.crafted?.kind === "weapon")
    && (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id));
  const category = getTrait(value);
  if (!weapon) await grantWeapon(actor, item, file);
  else if (category) {
    const { composeEffects } = await import("./gear.mjs");
    const crafted = { ...(weapon.system.crafted.toObject?.() ?? weapon.system.crafted), category: category.id, weaponType: category.weaponType };
    await weapon.update({ ...((weapon.name === getTrait(old)?.name) ? { name: category.name } : {}), "system.crafted.category": category.id,
      "system.crafted.weaponType": category.weaponType, "system.crafted.effects": composeEffects(crafted, weapon.system.crafted.effects ?? "", { getTrait }) });
  }
}

/** A Trait's `grantsWeapon`: that Category's Weapon at `grantsWeaponGrade`, named `grantsWeaponName` - Integrated, Active if room. */
async function grantWeapon(actor, item, trait) {
  const data = await grantedWeaponData(actor, item, trait);
  if (data) await actor.createEmbeddedDocuments("Item", [data]);
}

async function grantedWeaponData(actor, item, trait) {
  // `grantsWeapon: chosen` - the Weapon Category its `choose: weaponCategory` was answered with (Integrated Weapon's).
  const categoryId = (String(trait.grantsWeapon) === "chosen")
    ? ((item.system?.chosen ?? []).find(entry => entry.key === trait.id)?.value ?? "") : String(trait.grantsWeapon);
  const category = getTrait(categoryId);
  if (!category) return null;
  const { craftedItemFrom, composeEffects } = await import("./gear.mjs");
  const data = craftedItemFrom("weapon", actor, getTrait);
  if (!data) return null;
  data.name = String(trait.grantsWeaponName ?? category.name);
  Object.assign(data.system.crafted, { category: category.id, weaponType: category.weaponType,
    grade: Number(trait.grantsWeaponGrade) || 1,
    // And the Qualities it has "in addition", in no Slot - Integrated Weapon's Regenerating.
    qualities: listOf(trait.grantsWeaponQualities).map(id => ({ id, slots: 0, choice: "", on: false, name: "", free: true, granted: true })) });
  data.system.crafted.effects = composeEffects(data.system.crafted, "", { getTrait });
  const { activeIntegrated, INTEGRATED_ACTIVE } = await import("./integrated.mjs");
  data.flags = { "dbu-ttrpg": { grantedBy: item.id } };
  if (trait.grantsWeaponDesign === true) {
    data.flags["dbu-ttrpg"].design = trait.id;
    return data;
  }
  data.system.integrated = true;
  data.system.equipped = activeIntegrated(actor.items.contents, "weapon").length < INTEGRATED_ACTIVE.weapon;
  return data;
}

/**
 * "Create a copy of your Divine Tool and equip it ... destroy all other copies of your Divine Tool except the one you're wielding": the Weapon
 * that Trait had them design (`grantsWeaponDesign`), whole and in hand. The one on their sheet is made whole and wielded - the copy and what is
 * destroyed being the same Weapon, its sheet kept - or, gone from it, one made as another copy is, or anew; every other copy, whoever has it,
 * deleted. Unspent where it is in hand already, or both hands are full.
 */
export async function drawDesign(actor, traitId) {
  const { UNSPENT } = await import("./effects/moments-runtime.mjs");
  const { wieldedWeapons, wieldProblem } = await import("./gear.mjs");
  const { requestDeleteItem } = await import("./chat.mjs");
  const trait = getTrait(traitId);
  const isCopy = item => (item.type === "gear") && (item.flags?.["dbu-ttrpg"]?.design === traitId);
  const items = actor.items.contents ?? Array.from(actor.items);
  const mine = items.filter(isCopy);
  const name = mine[0]?.name ?? trait?.grantsWeaponName ?? "The Weapon";
  if (wieldedWeapons(items).some(isCopy)) {
    ui.notifications.info(`${actor.name} is already wielding ${name}.`);
    return UNSPENT;
  }
  const giver = items.find(item => item.flags?.["dbu-ttrpg"]?.sourceId === traitId);
  // Copies out of their hands: made theirs by the giver it names - not one whose own giver it is (a Fission's other half, a duplicate, another
  // token of the same Actor: their Items' ids are the same).
  const everyone = [...(game.actors?.contents ?? []), ...(canvas?.tokens?.placeables ?? []).map(token => token.actor)].filter(Boolean);
  const away = [...new Map(everyone.filter(other => (other.uuid !== actor.uuid) && !Array.from(other.items ?? []).some(item => item.id === giver?.id))
    .map(other => [other.uuid, other])).values()]
    .flatMap(other => Array.from(other.items ?? []).filter(item => isCopy(item) && giver && (item.flags["dbu-ttrpg"].grantedBy === giver.id))
      .map(item => ({ other, item })));
  const data = mine[0] ? null : (away[0]?.item.toObject() ?? await grantedWeaponData(actor, giver ?? { id: "", system: {} }, trait));
  const problem = wieldProblem(items, mine[0] ? { system: { crafted: { ...mine[0].system.crafted, destroyed: false } } } : data, getTrait, actor.system.weaponsWielded);
  if (problem) {
    ui.notifications.warn(`${name}: ${problem}`);
    return UNSPENT;
  }
  const whole = { "system.crafted.lifeLost": 0, "system.crafted.destroyed": false, "system.crafted.sheathedIn": "", "system.storedIn": "", "system.equipped": true };
  if (mine[0]) await mine[0].update(whole);
  else {
    delete data._id;
    for (const [key, value] of Object.entries(whole)) foundry.utils.setProperty(data, key, value);
    await actor.createEmbeddedDocuments("Item", [data]);
  }
  const extra = mine.slice(1).map(item => item.id);
  if (extra.length) await actor.deleteEmbeddedDocuments("Item", extra);
  for (const { other, item } of away) await requestDeleteItem(other, item.id);
  ui.notifications.info(`${actor.name} wields ${name}${(extra.length + away.length) ? " - every other copy of it destroyed" : ""}.`);
}

/** The Attributes, as the sheet names them. */
const PAST_ATTRIBUTES = ["agility", "force", "tenacity", "scholarship", "insight", "magic", "personality"];

/**
 * Lingering Power (1)-(4): "select a Character that is deceased ... to be your 'Past Life'" - one of this world, or one only named. From
 * one of this world, what (2), (3) and (4) read is offered from it - its Skills with the most Ranks, its Attributes with the highest
 * Score ("if it's a tie, you decide"), its Talents, its base Tier; from one only named, any. Null where backed out of.
 */
export async function askPastLife(actor, trait) {
  const escape = Handlebars.escapeExpression;
  const others = Array.from(globalThis.game?.actors ?? []).filter(other => (isCharacter(other)) && (other.id !== actor?.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const who = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"], window: { title: `${trait.name} - your Past Life` },
    content: `<label class="dbu-respond-option"><span class="dbu-respond-name">Past Life</span>
      <select name="past"><option value="">Not in this world - named</option>${others.map(other =>
        `<option value="${escape(other.id)}">${escape(other.name)}</option>`).join("")}</select></label>
      <label class="dbu-respond-option"><span class="dbu-respond-name">Name</span><input type="text" name="name"/></label>`,
    buttons: [{ action: "next", label: "Next", default: true, callback: (event, button, dialog) => ({
        id: dialog.element.querySelector('[name="past"]')?.value ?? "",
        name: String(dialog.element.querySelector('[name="name"]')?.value ?? "").trim() }) },
      { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  if (!who || (typeof who !== "object")) return null;
  const past = others.find(other => other.id === who.id) ?? null;
  const { default: DBUCharacterData } = await import("./data/actor-character.mjs");
  const skills = Object.entries(DBUCharacterData.SKILLS);
  const most = (entries, value) => {
    const top = Math.max(...entries.map(value));
    return entries.filter(each => value(each) === top);
  };
  // Theirs where they are of this world; any otherwise.
  const skillOffer = past ? most(skills, ([key]) => Number(past.system?.skills?.[key]?.ranks) || 0) : skills;
  const attributeOffer = past ? most(PAST_ATTRIBUTES, key => Number(past.system?.attributes?.[key]?.score) || 0) : PAST_ATTRIBUTES;
  const theirTalents = past ? new Set(Array.from(past.items ?? []).filter(item => item.type === "talent")
    .map(item => item.flags?.["dbu-ttrpg"]?.sourceId).filter(Boolean)) : null;
  const talents = traitsOfKind("talents").filter(talent => !theirTalents || theirTalents.has(talent.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const tier = past ? (Number(past.system?.baseTierOfPower) || 1) : 1;
  const label = key => key.charAt(0).toUpperCase() + key.slice(1);
  const answer = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"], window: { title: `${trait.name} - ${past?.name ?? (who.name || "your Past Life")}` },
    content: `<label class="dbu-respond-option" data-tooltip="Their Skill with the most Skill Ranks - a tie, yours to decide">
        <span class="dbu-respond-name">Skill Rank</span>
        <select name="skill">${skillOffer.map(([key, skill]) => `<option value="${escape(key)}">${escape(skill.label)}</option>`).join("")}</select></label>
      <label class="dbu-respond-option" data-tooltip="Their highest Attribute Score - a tie, yours to decide">
        <span class="dbu-respond-name">Attribute +2</span>
        <select name="attribute">${attributeOffer.map(key => `<option value="${key}">${label(key)}</option>`).join("")}</select></label>
      <label class="dbu-respond-option" data-tooltip="One they possessed - its Prerequisites the table's">
        <span class="dbu-respond-name">Talent</span>
        <select name="talent"><option value="">None</option>${talents.map(talent =>
          `<option value="${escape(talent.id)}">${escape(talent.name)}</option>`).join("")}</select></label>
      <label class="dbu-respond-option" data-tooltip="Their base Tier of Power - Lingering Power's 5th effect">
        <span class="dbu-respond-name">Base Tier</span><input type="number" name="tier" min="1" step="1" value="${tier}"/></label>`,
    buttons: [{ action: "take", label: "Take", default: true, callback: (event, button, dialog) => ({
        skill: dialog.element.querySelector('[name="skill"]')?.value ?? "",
        attribute: dialog.element.querySelector('[name="attribute"]')?.value ?? "",
        talent: dialog.element.querySelector('[name="talent"]')?.value ?? "",
        tier: Math.max(1, Math.floor(Number(dialog.element.querySelector('[name="tier"]')?.value) || 1)) }) },
      { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  if (!answer || (typeof answer !== "object") || !answer.skill || !answer.attribute) return null;
  return { uuid: past?.uuid ?? "", name: past?.name ?? who.name, ...answer };
}

/** The Dragon Ball set asked for - its name, Size Category and stars - or null if backed out of. */
async function askDragonBall(trait) {
  const sizes = [["nano", "Nano"], ["tiny", "Tiny"], ["small", "Small"]];
  const answer = await foundry.applications.api.DialogV2.wait({
    classes: ["dbu-dialog"], window: { title: `${trait.name} - your Dragon Ball` },
    content: `<label class="dbu-respond-option"><span class="dbu-respond-name">Set</span>
        <input type="text" name="set" value="" placeholder="Which set of Dragon Balls"/></label>
      <label class="dbu-respond-option"><span class="dbu-respond-name">Size Category</span>
        <select name="size">${sizes.map(([key, label]) => `<option value="${key}">${label}</option>`).join("")}</select></label>
      <label class="dbu-respond-option"><span class="dbu-respond-name">Stars</span>
        <input type="number" name="stars" value="1" min="1" max="7"/></label>`,
    buttons: [{ action: "take", label: "Confirm", default: true, callback: (event, button, dialog) => ({
      set: String(dialog.element.querySelector('[name="set"]')?.value ?? "").trim(),
      size: dialog.element.querySelector('[name="size"]')?.value ?? "small",
      stars: Math.min(7, Math.max(1, Math.floor(Number(dialog.element.querySelector('[name="stars"]')?.value) || 1))) }) },
      { action: "cancel", label: "Cancel" }],
    rejectClose: false
  });
  return (answer && (typeof answer === "object")) ? answer : null;
}

/**
 * An Other Trait given by a Trait with nothing to choose: the one it names, and only it ("You gain access to the Winged Beast Bestial
 * Trait") - none if had already. One to choose is not asked as it is gained (the user's, 2026-12-03): picked on its Options tab
 * (grantRowsOf), marked till then.
 */
async function grantOtherTrait(actor, item, group, from = [], presets = {}) {
  if (from.length !== 1) return null;
  const named = otherGrantOffered(actor, { group, from })[0];
  return named ? giveOtherTrait(actor, item, named.id, presets) : null;
}

/**
 * An Other Trait given by `item` (grantedBy), with the Option and choice its giver names - not one had already. `answers`: its own
 * questions answered on its race's window (a Bestial Trait with an Option - Bestial Build's); undefined, asked in its own windows.
 */
async function giveOtherTrait(actor, item, id, presets = {}, answers = undefined) {
  const trait = getTrait(id);
  if (!trait || (trait.kind !== "other")) return null;
  if (Array.from(actor.items ?? []).some(each => each.flags?.["dbu-ttrpg"]?.sourceId === id)) return null;
  const presetOption = presets.options?.[trait.id] ?? "";
  const presetChoice = presets.choices?.[trait.id] ?? "";
  const made = (answers !== undefined) ? await racialItemFrom(trait, actor, { presetOption, presetChoice, answers }) : null;
  return addRacialTrait(actor, trait, { grantedBy: item.id, presetOption, presetChoice, ...(made ? { made } : {}) });
}

/**
 * The Racial Traits a `grantsRacialOf` offers this character: that Race's (`grantsRacialImportance`'s alone where it names one - Majin
 * Genes' Secondary), not a Subrace's nor an Option, not had - but the one it gave.
 */
export function racialGrantChoices(file, actor, keep = "") {
  const race = String(file?.grantsRacialOf ?? "");
  if (!race) return [];
  const importance = String(file.grantsRacialImportance ?? "");
  if (race === "possessor") return possessorTraits(file, actor, importance, keep);
  const had = new Set(Array.from(actor?.items ?? []).map(each => each.flags?.["dbu-ttrpg"]?.sourceId));
  return traitsOfKind("races").filter(trait => (trait.owner === race) && !trait.optionOf && !trait.subrace
    && (!importance || (String(trait.importance ?? "") === importance)) && ((trait.id === keep) || !had.has(trait.id)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The Racial Traits of whoever possesses them (`grantsRacialOf: possessor`): of that importance, not had - `grantsRacialFirst` alone, not had yet. */
function possessorTraits(file, actor, importance, keep) {
  const overtaken = Array.from(actor?.items ?? []).find(item => (item.type === "transformation")
    && (item.system?.choices ?? []).some(entry => (entry.key === "owner") && entry.value) && getTrait(item.system?.transformationId ?? "")?.ownerChoice);
  const possessor = fromUuidSync((overtaken?.system?.choices ?? []).find(entry => entry.key === "owner")?.value ?? "");
  if (!possessor) return [];
  const had = new Set(Array.from(actor.items).map(each => each.flags?.["dbu-ttrpg"]?.sourceId));
  const first = String(file.grantsRacialFirst ?? "");
  const theirs = [...new Set(Array.from(possessor.items ?? []).map(each => each.flags?.["dbu-ttrpg"]?.sourceId).filter(Boolean))].map(id => getTrait(id))
    .filter(trait => (trait?.kind === "races") && !trait.optionOf && (!importance || (String(trait.importance ?? "") === importance))
      && ((trait.id === keep) || !had.has(trait.id)));
  const must = (first && !had.has(first)) ? theirs.filter(trait => (trait.id === first) || (trait.id === keep)) : [];
  return (must.length ? must : theirs).sort((a, b) => a.name.localeCompare(b.name));
}

/** What a `grantsRacialOf` gives, said: "Majin Secondary Trait". */
function racialGrantLabel(file) {
  if (file?.grantsRacialOf === "possessor") return "Possessing Character's Primary Racial Trait";
  const race = getRace(String(file?.grantsRacialOf ?? ""))?.name ?? String(file?.grantsRacialOf ?? "");
  const importance = String(file?.grantsRacialImportance ?? "");
  return `${race} ${importance ? `${importance.charAt(0).toUpperCase()}${importance.slice(1)} ` : "Racial "}Trait`;
}

/** The one a `grantsRacialOf` gave, as a row of its Options tab - changeable. */
function racialGrantRow(item, file) {
  if (!file?.grantsRacialOf) return null;
  const current = (item.system.chosen ?? []).find(entry => entry.key === `${file.id}#racial`)?.value ?? "";
  const offered = racialGrantChoices(file, item.actor ?? null, current);
  // Nobody possesses them (`possessor`): nothing to choose, no row.
  if ((file.grantsRacialOf === "possessor") && !offered.length && !current) return null;
  return { which: "racial", current, label: racialGrantLabel(file),
    options: offered.map(trait => ({ value: trait.id, label: trait.name, selected: trait.id === current })) };
}

/** Chosen or changed: the one it gave before taken off, the new one given by it (`grantedRacial`), what is chosen recorded. */
async function changeRacialGrant(item, file, value) {
  const actor = item?.actor;
  if (!actor || !file) return false;
  const key = `${file.id}#racial`;
  const old = (item.system.chosen ?? []).find(entry => entry.key === key)?.value ?? "";
  if (old === value) return false;
  const trait = value ? racialGrantChoices(file, actor, old).find(each => each.id === value) : null;
  if (value && !trait) return false;
  const gone = Array.from(actor.items).filter(each => (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)
    && each.flags?.["dbu-ttrpg"]?.grantedRacial).map(each => each.id);
  if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone);
  if (trait) {
    const given = await addRacialTrait(actor, trait, { grantedBy: item.id });
    if (given) await given.setFlag("dbu-ttrpg", "grantedRacial", true);
  }
  await item.update({ "system.chosen": [...(item.system.chosen ?? []).filter(entry => entry.key !== key),
    ...(trait ? [{ key, value, label: `${file.name}: ${trait.name}` }] : [])] });
  return true;
}

/**
 * The Wild Cards (`wildCardsOf: <race>`, `wildCardsImportance`, `wildCardCount`): that many of those Racial Traits not had, each given
 * by the Trait and marked a Wild Card - had only while switched on (aside.mjs; chat.mjs wildCards). Picked as it is gained, and on its
 * Options tab after, in one box and its window (wildCardsWindow) - Majin Mania (4) changing what is had, chosen again there.
 */
function wildFileOf(file) {
  return { grantsRacialOf: file?.wildCardsOf, grantsRacialImportance: file?.wildCardsImportance ?? "" };
}

function wildCountOf(file) {
  return Math.max(1, Number(file?.wildCardCount) || 3);
}

/**
 * A Trait's Wild Cards as one choice (the user's, 2026-12-12: as the Majins' Secondary Racial Traits are picked): every Trait of its kind
 * (`pool`), those the character has already (`had` - "that you do not possess": an Item of theirs, not one of these Wild Cards, or a
 * Secondary Racial Trait picked on the Progression tab not given yet), how many, and those picked, in their order. Null for a Trait with none.
 */
export function wildCardPlan(item) {
  const file = getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "");
  if (!file?.wildCardsOf) return null;
  const actor = item.actor ?? item.parent ?? null;
  const chosen = item.system?.chosen ?? [];
  const choose = wildCountOf(file);
  const picked = Array.from({ length: choose }, (unused, at) => chosen.find(entry => entry.key === `${file.id}#wild${at + 1}`)?.value ?? "")
    .filter(Boolean);
  const pool = racialGrantChoices(wildFileOf(file), null);
  const items = Array.from(actor?.items ?? []);
  // A pick exchanged for a Factor Trait (race-traits.mjs `exchangedFor`) is not had: the Factor Trait is, in its place.
  const exchanged = new Set(items.map(each => String(each.flags?.["dbu-ttrpg"]?.exchangedFor ?? "")).filter(Boolean));
  const owned = new Set([...items.filter(each => !((each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)
    && each.flags?.["dbu-ttrpg"]?.wildCard)).map(each => each.flags?.["dbu-ttrpg"]?.sourceId),
    ...Array.from(actor?.system?.racialPicks ?? []).filter(id => !exchanged.has(id))]);
  const had = pool.map(trait => trait.id).filter(id => owned.has(id));
  return { file, choose, picked, pool, had };
}

/** Its Options tab's Wild Cards row: their names, one box - "Disarming Demeanor, Dangerous Liquid, Majin Malice" - and how many are left. */
export function wildCardsRow(item) {
  const plan = wildCardPlan(item);
  if (!plan) return null;
  return { names: plan.picked.map(id => getTrait(id)?.name ?? id).join(", "), left: Math.max(0, plan.choose - plan.picked.length),
    choose: plan.choose };
}

/**
 * The Wild Cards picked anew, place by place (`places`: what each Wild Card 1..n holds now, "" for none): each one kept stays where it was,
 * each one dropped goes, each new one takes a free place. The changes - [place, id or ""] - in order.
 */
export function wildCardMoves(places, picks, choose = places.length) {
  const wanted = [...new Set(picks)].filter(Boolean).slice(0, choose);
  const fresh = wanted.filter(id => !places.includes(id));
  const moves = [];
  for (const [at, held] of places.entries()) {
    if (held && wanted.includes(held)) continue;
    const next = fresh.shift() ?? "";
    if (next !== held) moves.push([at + 1, next]);
  }
  return moves;
}

/** The Wild Cards set to those picked (wildCardMoves): each place changed with its Trait (changeWildCard). Whether any was. */
export async function setWildCards(item, picks) {
  const plan = wildCardPlan(item);
  if (!plan) return false;
  const places = Array.from({ length: plan.choose }, (unused, at) => (item.system?.chosen ?? [])
    .find(entry => entry.key === `${plan.file.id}#wild${at + 1}`)?.value ?? "");
  let changed = false;
  for (const [which, next] of wildCardMoves(places, picks, plan.choose)) {
    const current = item.actor?.items?.get?.(item.id) ?? item;
    changed = (await changeWildCard(current, plan.file, which, next)) || changed;
  }
  return changed;
}

/**
 * A window of Traits to pick, drawn as the Secondary Racial Traits' is (the sheet's pickRacialTraits): each a button - by its Category where
 * they have one - as many as `choose`, taken back by choosing it again; one in `had` shut ("you do not possess" - the user's, 2026-12-12),
 * one picked before it was had marked, to be taken back. Over `host` (the sheet it opens on). Resolves to the picks - or null, unchanged.
 * The Wild Cards' (wildCardsWindow), a Trait's Other Traits' (otherGrantWindow).
 */
export function traitPickWindow(host, { title, noun, step, pool, picked = [], had = [], choose = 1, noteOf = null }) {
  const picks = [...picked];
  const escape = Handlebars.escapeExpression;
  const overlay = document.createElement("div");
  overlay.className = "dbu-benefit-overlay";
  overlay.innerHTML = `<div class="dbu-benefit-window" role="dialog" aria-modal="true">
    <header><h3>${escape(title)}</h3><span class="dbu-benefit-sub"></span></header>
    <div class="dbu-benefit-body"></div>
    <footer><button type="button" class="dbu-benefit-close">Close</button></footer></div>`;
  host.append(overlay);
  const body = overlay.querySelector(".dbu-benefit-body");
  const sub = overlay.querySelector(".dbu-benefit-sub");
  const category = file => String(file.category ?? "").replace(/^./, letter => letter.toUpperCase()) || step;
  const groups = [...new Set(pool.map(category))].sort((a, b) => ["Body", "Mind"].indexOf(a) - ["Body", "Mind"].indexOf(b));
  const draw = () => {
    sub.textContent = `${picks.length} of ${choose} ${noun}`;
    body.innerHTML = groups.map(group => `<div><div class="dbu-benefit-label">${escape(group)}</div><div class="dbu-benefit-row skills">${
      pool.filter(file => category(file) === group).map(file => {
        const on = picks.includes(file.id);
        const isHad = had.includes(file.id);
        const shut = !on && (isHad || (picks.length >= choose));
        const tip = [`${file.name} - ${(category(file) === step) ? step : `${category(file)} · ${step}`}`, isHad ? (on ? "You have it already - choose it again to take it back"
          : "You have it already") : "", noteOf ? noteOf(file) : "", plainText(file.description ?? "")].filter(Boolean).join(" - ");
        return `<button type="button" class="dbu-benefit-toggle${on ? " on" : ""}${(on && isHad) ? " over" : ""}" data-toggle="${escape(file.id)}"
          aria-pressed="${on}" ${shut ? "disabled" : ""} data-tooltip="${escape(tip)}"><span class="name">${escape(file.name)}</span>`
          + `<span class="step">${isHad ? "Had" : escape(step)}</span></button>`;
      }).join("")}</div></div>`).join("")
      + `<div class="dbu-benefit-hint">${(picks.length >= choose) ? `All ${choose} chosen: choose one again to take it back.` : ""}</div>`
      + `<div class="dbu-benefit-summary">${picks.length ? `<b>${escape(picks.map(id => getTrait(id)?.name ?? id).join(", "))}</b>` : "Nothing chosen yet."}</div>`;
  };
  body.addEventListener("click", event => {
    const pressed = event.target.closest("[data-toggle]");
    if (!pressed || pressed.disabled) return;
    const id = pressed.dataset.toggle;
    const at = picks.indexOf(id);
    if (at >= 0) picks.splice(at, 1);
    else if ((picks.length < choose) && !had.includes(id)) picks.push(id);
    draw();
    body.querySelector(`[data-toggle="${CSS.escape(id)}"]`)?.focus();
  });
  return new Promise(resolve => {
    const onKey = event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const close = () => {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
      const same = (picks.length === picked.length) && picks.every(id => picked.includes(id));
      resolve(same ? null : picks);
    };
    overlay.querySelector(".dbu-benefit-close").addEventListener("click", close);
    overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
    document.addEventListener("keydown", onKey, true);
    draw();
  });
}

/** The Wild Cards' window over `host` (traitPickWindow): what is picked set as it closes (setWildCards). Whether any changed. */
export async function wildCardsWindow(item, host) {
  const plan = wildCardPlan(item);
  if (!plan?.pool.length || !host) return false;
  const picks = await traitPickWindow(host, { title: `${item.name} - Wild Cards`, noun: "Wild Cards", step: "Secondary", pool: plan.pool,
    picked: plan.picked, had: plan.had, choose: plan.choose });
  return picks ? setWildCards(item, picks) : false;
}


/**
 * The Wild Cards a Trait has chosen (its `#wild<n>` choices) and no Item for: each given now, marked as changeWildCard marks it - a choice
 * recorded with its Racial Trait gone (2026-12-12: chosen on its Options tab, "no Wild Cards chosen yet" as it was entered). How many.
 */
export async function wildCardsGiven(actor) {
  let given = 0;
  for (const item of Array.from(actor?.items ?? [])) {
    const file = getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "");
    if (!file?.wildCardsOf) continue;
    for (let which = 1; which <= wildCountOf(file); which++) {
      const value = (item.system?.chosen ?? []).find(entry => entry.key === `${file.id}#wild${which}`)?.value ?? "";
      if (!value) continue;
      const held = Array.from(actor.items).some(each => (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)
        && (each.flags?.["dbu-ttrpg"]?.wildCard === which));
      if (held) continue;
      const trait = racialGrantChoices(wildFileOf(file), actor, value).find(each => each.id === value);
      if (!trait) continue;
      const made = await addRacialTrait(actor, trait, { grantedBy: item.id });
      if (!made) continue;
      await made.update({ "flags.dbu-ttrpg.wildCard": which, "flags.dbu-ttrpg.wildOn": false });
      given++;
    }
  }
  return given;
}

async function changeWildCard(item, file, which, value) {
  const actor = item?.actor;
  if (!actor || !file?.wildCardsOf || (which < 1) || (which > wildCountOf(file))) return false;
  const key = `${file.id}#wild${which}`;
  const old = (item.system.chosen ?? []).find(entry => entry.key === key)?.value ?? "";
  if (old === value) return false;
  const trait = value ? racialGrantChoices(wildFileOf(file), actor, old).find(each => each.id === value) : null;
  if (value && !trait) return false;
  const gone = Array.from(actor.items).filter(each => (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)
    && (each.flags?.["dbu-ttrpg"]?.wildCard === which)).map(each => each.id);
  if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone);
  if (trait) {
    const given = await addRacialTrait(actor, trait, { grantedBy: item.id });
    if (given) await given.update({ "flags.dbu-ttrpg.wildCard": which, "flags.dbu-ttrpg.wildOn": false });
  }
  const fresh = actor.items.get(item.id) ?? item;
  await fresh.update({ "system.chosen": [...(fresh.system.chosen ?? []).filter(entry => entry.key !== key),
    ...(trait ? [{ key, value, label: `${file.name}: ${trait.name}` }] : [])] });
  return true;
}

/** `grantsOtherOptions: a=b` and `grantsOtherChoices: a=b` - the Option and the choice each granted Other Trait is given with. */
function otherPresetsOf(trait) {
  const pairs = value => Object.fromEntries(listOf(value).map(entry => entry.split("=").map(each => each.trim())).filter(([a, b]) => a && b));
  return { options: pairs(trait.grantsOtherOptions), choices: pairs(trait.grantsOtherChoices) };
}

/**
 * Majin Style's Default Costume as it is gained: a new one where the character has no Apparel; with some, which of it is chosen on the
 * Trait's Options tab (defaultCostumeRow), marked till then - not asked as it is gained (the owner's, 2026-12-22).
 */
async function firstDefaultCostume(actor) {
  const apparel = Array.from(actor.items ?? []).filter(item => (item.type === "gear") && (item.system?.crafted?.kind === "apparel"));
  return apparel.length ? null : newDefaultCostume(actor);
}

/** A new Default Costume: Apparel of Craftsmanship Grade 2 with no Apparel Qualities, marked. */
async function newDefaultCostume(actor) {
  const { craftedItemFrom } = await import("./gear.mjs");
  const data = craftedItemFrom("apparel", actor, getTrait);
  if (!data) return null;
  data.name = "Default Costume";
  data.system.crafted.grade = 2;
  data.flags = { ...(data.flags ?? {}), "dbu-ttrpg": { ...(data.flags?.["dbu-ttrpg"] ?? {}), defaultCostume: true } };
  const [costume] = await actor.createEmbeddedDocuments("Item", [data]);
  return costume;
}

/**
 * The Default Costume row of a Trait's Options tab (`defaultCostume:` - Majin Style's; the user's, 2026-12-12): which of the
 * character's Apparel it is, changeable later - or a new one. Null for any other Trait, or one with no character.
 */
export function defaultCostumeRow(item) {
  const actor = item?.actor ?? item?.parent;
  if (!actor || !getTrait(item.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.defaultCostume) return null;
  const apparel = Array.from(actor.items ?? []).filter(each => (each.type === "gear") && (each.system?.crafted?.kind === "apparel"));
  const marked = apparel.find(each => each.getFlag?.("dbu-ttrpg", "defaultCostume"));
  return { current: marked?.id ?? "", options: [...apparel.map(each => ({ value: each.id, label: each.name, selected: each.id === marked?.id })),
    { value: "new", label: "A new one (Grade 2)", selected: false }] };
}

/** The Default Costume changed on that row: the one picked marked, any other unmarked; "new" makes one. */
export async function changeDefaultCostume(item, value) {
  const actor = item?.actor ?? item?.parent;
  if (!actor || !value) return null;
  const picked = (value === "new") ? null : actor.items.get(value);
  if ((value !== "new") && !picked) return null;
  const others = Array.from(actor.items).filter(each => (each.id !== picked?.id) && each.getFlag?.("dbu-ttrpg", "defaultCostume"));
  if (others.length) await actor.updateEmbeddedDocuments("Item", others.map(each => ({ _id: each.id, ...unset("flags.dbu-ttrpg.defaultCostume") })));
  if (picked) {
    await picked.setFlag("dbu-ttrpg", "defaultCostume", true);
    return picked;
  }
  return newDefaultCostume(actor);
}

/** A Unique Ability given by a Racial Trait: free, marked as given by it. */
function freeUnique(uniqueItemFrom, definition, item, { applied = [], chosenType = "" } = {}) {
  const data = uniqueItemFrom(definition, traitsOfKind("unique", definition.id), { chosenType, applied, choices: {} });
  data.system.unique.free = true;
  data.flags = { ...(data.flags ?? {}), "dbu-ttrpg": { ...(data.flags?.["dbu-ttrpg"] ?? {}), grantedBy: item.id } };
  return data;
}

/**
 * The Unique Abilities a `grantsUniqueChoice` offers: of that type and TP Cost or less, not had - `keep` the one it gave, offered whatever its
 * cost. Not one with no TP Cost ("N/A" - Barrier Bubble, Time Skip...: its Transformation's to give), unless any cost will do.
 */
export function uniqueChoiceOffered(most, held, type = "", keep = "") {
  return traitsOfKind("unique").filter(each => !each.owner && (each.id === keep || (!held.has(each.id)
    && (!Number.isFinite(most) || ((Number(each.tpCost) > 0) && (Number(each.tpCost) <= most))) && (!type || [type, "both"].includes(each.uaType)))))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The TP Cost a Trait's choice of a Unique Ability goes up to: what it says - or any, Devil (3)'s "For the Unique Monstrosity Monstrous Trait,
 * you may select any Unique Ability regardless of the TP Cost".
 */
export function uniqueChoiceMost(actor, traitId, most) {
  return ((traitId === "unique-monstrosity") && (actor?.system?.effects?.slots?.["devil.anyUnique"] === true)) ? Infinity : (Number(most) || 0);
}

/**
 * The Unique Ability a `grantsUniqueChoice` gives, as an Item: of its Type where the choice asks one; what is left of the TP it goes up to for its
 * Advancements where the Trait says so (`grantsUniqueChoiceLeftover` - Marvelous Magic (3)).
 */
function chosenUnique(uniqueItemFrom, picked, item, { type = "", most = 0, leftover = false } = {}) {
  const data = freeUnique(uniqueItemFrom, picked, item, { chosenType: (picked.uaType === "both") ? type : "" });
  if (leftover && Number.isFinite(most)) data.system.unique.advancementBudget = Math.max(0, most - (Number(picked.tpCost) || 0));
  return data;
}

/**
 * What a Racial Trait gives, made on the character: each Unique Ability free and without its Requirements, marked as given
 * by it (and by which Option, where one gave it); each Talent, kept if the Trait is ever lost.
 */
async function giveGrants(actor, item, grants, name, answers = undefined) {
  const { uniqueItemFrom, isUniqueAbility } = await import("./unique.mjs");
  const held = new Set(Array.from(actor.items).filter(isUniqueAbility).map(each => each.system.unique?.libraryId));
  const created = [];
  for (const grant of grants.unique) {
    const definition = getTrait(grant.id);
    if (!definition || (definition.kind !== "unique") || definition.owner) {
      ui.notifications.warn(`${name}: the ${grant.id} Unique Ability is not written yet.`);
      continue;
    }
    if (held.has(definition.id)) {
      // Psychic's: "If you already had access to that Unique Ability, you may instead gain access to a Unique Ability with a
      // TP Cost of 20 or less that you meet the Prerequisites for" - chosen on its Options tab (uniqueInsteadChoice), marked till then.
      ui.notifications.info(`${actor.name} already has ${definition.name}.`);
      continue;
    }
    let chosenType = "";
    if ((definition.uaType === "both") && (answers !== undefined)) chosenType = answers[`type:${definition.id}`] || "magical";
    else if (definition.uaType === "both") {
      chosenType = await foundry.applications.api.DialogV2.wait({
        classes: ["dbu-dialog"],
        window: { title: `${definition.name} - Type` },
        content: "",
        buttons: [{ action: "technical", label: "Technical" }, { action: "magical", label: "Magical" }],
        rejectClose: false
      });
      if (!["technical", "magical"].includes(chosenType)) chosenType = "magical";
    }
    const data = uniqueItemFrom(definition, traitsOfKind("unique", definition.id),
      { chosenType, applied: grant.restrictions, choices: grant.choices ?? {} });
    data.system.unique.free = true;
    // And an Advancement on it, bought and free - Bestower's Unleash Dormant Power (`uniqueAdvancements`).
    if (grant.advancements?.length) {
      data.system.unique.advancements = (data.system.unique.advancements ?? []).map(entry => grant.advancements.includes(entry.key)
        ? { ...entry, bought: true, free: true } : entry);
    }
    data.flags = { ...(data.flags ?? {}), "dbu-ttrpg": { ...(data.flags?.["dbu-ttrpg"] ?? {}), grantedBy: item.id,
      ...(grant.option ? { grantedByOption: grant.option } : {}) } };
    created.push(data);
    held.add(definition.id);
  }

  // "Select any Magical Unique Ability with a TP Cost of 30 or less ... You gain access to that Unique Ability while you
  // possess this Trait" (Denizen of the Demon Realm's) - its Prerequisites shown, the table's.
  if (grants.uniqueChoice) {
    const most = uniqueChoiceMost(actor, item.flags?.["dbu-ttrpg"]?.sourceId, grants.uniqueChoice);
    // Answered on its race's window - else chosen on its Options tab (changeGrant), marked till then.
    const picked = uniqueChoiceOffered(most, held, grants.uniqueChoiceType).find(each => each.id === answers?.unique) ?? null;
    if (picked) {
      created.push(chosenUnique(uniqueItemFrom, picked, item, { type: grants.uniqueChoiceType, most, leftover: grants.uniqueChoiceLeftover }));
      held.add(picked.id);
    }
  }

  const { talentItemFrom } = await import("./talents.mjs");
  const talentsHeld = new Set(Array.from(actor.items).filter(each => each.type === "talent")
    .map(each => each.flags?.["dbu-ttrpg"]?.sourceId));
  for (const id of grants.talents) {
    const talent = getTrait(id);
    if (!talent || (talent.kind !== "talents")) {
      ui.notifications.warn(`${name}: the ${id} Talent is not written yet.`);
      continue;
    }
    if (talentsHeld.has(id)) continue;
    // Marked as a Racial Trait's: the Progression tab neither offers it nor takes it away.
    const asked = (answers !== undefined) && traitPageable(talent) ? (answers[`talent:${id}`] ?? null) : undefined;
    const data = await answeredTalent(talentItemFrom(talent), talent, actor, asked);
    if (!data) continue;
    data.flags["dbu-ttrpg"].fromTrait = item.flags?.["dbu-ttrpg"]?.sourceId ?? item.id;
    created.push(data);
  }
  if (!created.length) return;
  // Its Triggered effects start Automatic, each in turn - the list is one flag.
  for (const made of (await actor.createEmbeddedDocuments("Item", created)) ?? []) {
    if (made.type !== "talent") continue;
    await automateAll(actor, made);
    await talentGives(actor, made, getTrait(made.flags?.["dbu-ttrpg"]?.sourceId ?? ""));
  }
}

/** What a Talent gives as it is gained, whatever gave the Talent: its gear (3D Scan Mode's Scouter), its Options on another (Dynamic Hype's). */
async function talentGives(actor, made, file) {
  if (!file) return;
  if (file.grantsGear) await (await import("./talents.mjs")).grantTalentGear(actor, made, file);
  if (file.grantsOptions) await addGrantedOptions(actor, file);
}

/** The script a Racial Trait Item acts by: its own - a Transformation Trait's, its file's (transformations.mjs). */
async function traitItemScript(item) {
  if (!item?.system?.transformation) return item?.system?.script ?? "";
  const { transformationTraitScript } = await import("./transformations.mjs");
  return transformationTraitScript(item);
}

/**
 * The Triggered effects of a Racial Trait Item that the Traits tab toggles between Triggered and Automatic - not those a
 * window offers as they happen, nor those that cost Actions (a moment's card takes and pays for them) - as block ids.
 */
export async function toggledBlocks(item) {
  const { compile } = await import("./effects/parser.mjs");
  const { chosenAsItHappens } = await import("./effects/registry.mjs");
  return (compile(await traitItemScript(item)).program?.blocks ?? [])
    .filter(block => (block.mode === "triggered") && !block.budget?.actions && !chosenAsItHappens(block))
    .map(block => `${item.id}#${block.index}`);
}

/** Gained - or its Option changed - its toggles start Automatic (the user's). A Talent's too. */
export async function automateAll(actor, item) {
  // But one marked to start Triggered (`startsTriggered`).
  const { compile } = await import("./effects/parser.mjs");
  const later = new Set((compile(await traitItemScript(item)).program?.blocks ?? [])
    .filter(block => block.modifiers?.startsTriggered).map(block => `${item.id}#${block.index}`));
  const ids = (await toggledBlocks(item)).filter(id => !later.has(id));
  if (!actor || !ids.length) return;
  await actor.setFlag("dbu-ttrpg", "automatic", [...new Set([...(actor.getFlag("dbu-ttrpg", "automatic") ?? []), ...ids])]);
}

/**
 * The Option a block of a Racial Trait Item's script came from - the name its `#@ option` marker gives - or "" where it is
 * the Trait's own. Blocks are counted by their headers, a line opening "[" - as the parser numbers them, from 1.
 */
export function optionNameOfBlock(item, index) {
  const script = String(item?.system?.script ?? "");
  const parts = script.split(/(#@ option [^\n]*\n[\s\S]*?\n#@ end)/);
  let counted = 0;
  for (const part of parts) {
    const blocks = (part.match(/^\[[a-z]/gim) ?? []).length;
    if (index <= counted + blocks) return /^#@ option [^|\n]*\|\s*([^\n]*)/.exec(part)?.[1]?.trim() ?? "";
    counted += blocks;
  }
  return "";
}

/**
 * Whether more than one Option is chosen under this Item's effect `n` - a Multi-Option's - so that one of their buttons is
 * named by its Option rather than by the shared line (the user's: Calculating Style beside Surging Power).
 */
export function sharedOptionEffect(item, n) {
  return Boolean(n) && (chosenOptions(item).filter(option => optionBelongs(option, item, Number(n))).length > 1);
}

/** Every Option chosen on a Racial Trait Item, as their files. */
export function chosenOptions(item) {
  return (item?.system?.chosen ?? []).filter(entry => entry.key === "option").map(entry => getTrait(entry.value)).filter(Boolean);
}

/**
 * What an Option makes as it is chosen: Weapon Ports' "At Character Creation, create 2 Weapons with a Craftsmanship Grade
 * of 2 that have different Weapon Types (and are not of the Shield Weapon Category). These Weapons possess the Artisan
 * Weapon Quality" - their Categories asked, made on the Gear tab, marked as that Option's and never damaged or destroyed.
 */
async function madeByOption(actor, item, option, grants = undefined) {
  // Clever's: "Gain an additional Skill Improvement at Character Creation" - a Character Perk at Power Level 1, its Technique Points
  // a Skill Improvement's, written on it as every Perk's are.
  if (option?.grantsPerk) await grantPerks(actor, perkSource(option, item), listOf(option.grantsPerk));
  if (option?.platingQuality) await platingQuality(actor, item, String(option.platingQuality), true);
  // An Other Trait it gives - Extension Feature's "You possess the Extension Attack Monstrous Trait".
  // `grantsOtherCount` of them (Uncanny Monster's two Bestial Traits) - each marked its Option's, so another Option chosen takes it away.
  for (const group of listOf(option?.grantsOther)) {
    if (grants !== undefined) {
      for (const [at, id] of [].concat(grants[`other:${group}:${option.id}`] ?? []).entries()) {
        const given = await giveOtherTrait(actor, item, id, {}, traitAnswerOf(grants, id));
        if (given) await given.setFlag("dbu-ttrpg", "grantedByOption", option.id);
        if (given) await given.setFlag("dbu-ttrpg", "grantSlot", at);
      }
      continue;
    }
    for (let n = 0; n < Math.max(1, Number(option.grantsOtherCount) || 1); n++) {
      const given = await grantOtherTrait(actor, item, group, listOf(option.grantsOtherFrom));
      if (given) await given.setFlag("dbu-ttrpg", "grantedByOption", option.id);
      if (given) await given.setFlag("dbu-ttrpg", "grantSlot", n);
    }
  }
  const count = Number(option?.installsWeapons) || 0;
  if (!count) return;
  const { craftedItemFrom, WEAPON_TYPES } = await import("./gear.mjs");
  // Of one Weapon Type where the Option names one - Extending Weapon's "a Physical Weapon".
  const ofType = String(option.installsWeaponType ?? "");
  const categories = traitsOfKind("crafting", "weapon-categories").filter(each => each.weaponType && (each.id !== "shield")
    && (!ofType || (each.weaponType === ofType)));
  const grade = Number(option.installsWeaponGrade) || 2;
  const qualityIds = listOf(option.installsWeaponQualities).length ? listOf(option.installsWeaponQualities) : ["artisan"];
  const indestructible = String(option.installsIndestructible ?? "") !== "false";
  const escape = Handlebars.escapeExpression;
  const select = n => `<label class="dbu-respond-option"><span class="dbu-respond-name">Weapon ${n}</span>
    <select name="weapon${n}">${categories.map(each => `<option value="${escape(each.id)}">${escape(`${each.name} (${
      WEAPON_TYPES[each.weaponType]?.label ?? each.weaponType})`)}</option>`).join("")}</select></label>`;
  let picked = (grants !== undefined) ? (Array.isArray(grants[`weapons:${option.id}`]) ? grants[`weapons:${option.id}`] : null) : null;
  if ((grants !== undefined) && !picked) return;
  while (!picked) {
    const answer = await foundry.applications.api.DialogV2.wait({
      classes: ["dbu-dialog"], window: { title: `${option.name} - Installed Weapons` },
      content: `<p class="dbu-respond-hint">Grade ${grade}, ${qualityIds.map(id => getTrait(id)?.name ?? id).join(", ")}${(count > 1) ? " - two different Weapon Types" : ""}.</p>
        ${Array.from({ length: count }, (each, index) => select(index + 1)).join("")}`,
      buttons: [{ action: "make", label: "Make them", default: true, callback: (event, button, dialog) =>
        Array.from({ length: count }, (each, index) => dialog.element.querySelector(`[name="weapon${index + 1}"]`)?.value) },
        { action: "cancel", label: "Later, by hand" }],
      rejectClose: false
    });
    if (!Array.isArray(answer)) return;
    const types = answer.map(id => categories.find(each => each.id === id)?.weaponType);
    if ((count === 1) || (new Set(types).size === types.length)) picked = answer;
    else ui.notifications.warn(`${option.name}: two different Weapon Types.`);
  }
  const made = picked.map(id => {
    const category = categories.find(each => each.id === id);
    const data = craftedItemFrom("weapon", actor, getTrait);
    data.name = option.installsWeaponName ? String(option.installsWeaponName) : `${category.name} (Integrated)`;
    Object.assign(data.system.crafted, { category: category.id, weaponType: category.weaponType, grade,
      qualities: qualityIds.map(id => ({ id, slots: 1, choice: "", on: false, name: "" })) });
    // Weapon Ports' "cannot be destroyed through any means" - not Extending Weapon's Prehensile Weapon.
    data.flags = { "dbu-ttrpg": { grantedBy: item.id, grantedByOption: option.id, ...(indestructible ? { installedWeapon: true } : {}) } };
    // "Integrated into your Character" - Active, as two may be (the user's: Active where it fits).
    data.system.integrated = true;
    return data;
  });
  const { composeEffects } = await import("./gear.mjs");
  for (const data of made) data.system.crafted.effects = composeEffects(data.system.crafted, "", { getTrait });
  // Active as far as there is room - two Integrated Weapons at once.
  const { activeIntegrated, INTEGRATED_ACTIVE } = await import("./integrated.mjs");
  const room = Math.max(0, INTEGRATED_ACTIVE.weapon - activeIntegrated(actor.items.contents, "weapon").length);
  made.forEach((data, index) => { data.system.equipped = index < room; });
  await actor.createEmbeddedDocuments("Item", made);
}

/**
 * A Quality an Option gives the Natural Armor its Trait made - Combat Plating's Armed, "without occupying a Quality Slot":
 * put on with its Free ticked, the player's to change - or takes back as another Option is chosen (`granted`).
 */
async function platingQuality(actor, item, id, on) {
  // Its own Natural Armor - or, where it gave none, theirs: Difference in Shell's Qualities on the Insect Shell.
  const plating = Array.from(actor?.items ?? []).find(each => (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)
    && (each.flags?.["dbu-ttrpg"]?.naturalArmor === true))
    ?? Array.from(actor?.items ?? []).find(each => (each.id !== item.id) && (each.flags?.["dbu-ttrpg"]?.naturalArmor === true));
  if (!plating) return;
  const had = (plating.system.crafted?.qualities ?? []).map(entry => ((typeof entry === "string") ? { id: entry } : entry));
  const without = had.filter(entry => !((entry.id === id) && entry.granted));
  if (on && (without.length !== had.length)) return;
  const qualities = on ? [...without, { id, slots: 0, choice: "", on: false, name: "", free: true, granted: true }] : without;
  if (qualities.length === had.length && !on) return;
  const { composeEffects } = await import("./gear.mjs");
  const crafted = { ...plating.system.crafted, qualities };
  await plating.update({ "system.crafted.qualities": qualities,
    "system.crafted.effects": composeEffects(crafted, plating.system.crafted.effects ?? "", { getTrait }) });
}

/** The Option chosen on a Racial Trait Item, where it has an Option effect of one - its id, or "". */
export function racialOptionOf(item) {
  return (item?.system?.chosen ?? []).find(entry => entry.key === "option")?.value ?? "";
}

/** A Saiyan with a Tail: Saiyan Heritage's Tailed Option, the tail not lost (the Options tab's Tail lost box). */
export function hasTail(actor) {
  if (actor?.getFlag?.("dbu-ttrpg", "tailLost")) return false;
  return Array.from(actor?.items ?? []).some(item => (item.type === "racial")
    && (item.flags?.["dbu-ttrpg"]?.sourceId === "saiyan-heritage") && (racialOptionOf(item) === "tailed"));
}

/** Grapple's Tail Restraint is open against them: access to the Tail Attack Maneuver, or a Saiyan with a Tail. */
export function tailToGrab(actor) {
  // Access, not the Item: every character carries the Core Maneuvers, the Tail Attack among them, closed until something
  // opens it - an effect (Elastic Tentacle's) or a Skill.
  return hasTail(actor) || (actor?.system?.effects?.slots?.["maneuver.tail-attack"] === true)
    || Boolean((actor?.system?.specialManeuvers ?? []).find(entry => entry.maneuver === "tail-attack")?.open);
}

/**
 * Another Option for a Racial Trait already had (the user's: "que igual te permita cambiarlo"): its script in place of the
 * old one's between the `#@ option` markers, its choice asked, what was recorded and its wording changed with it; the
 * Unique Abilities the old Option gave go, the new one's are given - Talents given are kept, as on losing the Trait.
 */
export async function changeRacialOption(item, optionId, replacing = "", prepared = null, grants = undefined) {
  const actor = item?.actor;
  const sourceId = item?.flags?.["dbu-ttrpg"]?.sourceId ?? "";
  const options = racialOptionsOf(sourceId);
  const option = options.find(entry => entry.id === optionId);
  const had = chosenOptions(item).map(each => each.id);
  if (!option || had.includes(optionId)) return false;
  // The one it takes the place of: the dropdown's own, or the one chosen for the same Option effect - none while that effect has fewer
  // chosen than it asks (Technological Being's (3) "choose two": the second added beside the first - the user's, 2026-11-28).
  const trait = getTrait(sourceId);
  const effect = optionEffectOf(option, trait);
  const sameEffect = had.filter(id => optionEffectOf(getTrait(id), trait) === effect);
  const asks = optionGroupsOf(trait).find(group => group.effect === effect)?.count ?? 1;
  const old = replacing || ((sameEffect.length >= asks) ? (sameEffect[0] ?? "") : "");

  // `prepared`: its own choices already asked ({script, extra} - Set Racial Options asks them all first).
  const extra = prepared ? [...prepared.extra] : [];
  const script = prepared ? prepared.script : await answered(option, extra);
  if (script === null) return false;
  const chosen = [...(item.system.chosen ?? []).filter(entry => !((entry.key === "option") && (entry.value === old))
    && (entry.key !== old)), { key: "option", value: option.id, label: option.name }, ...extra];
  const marker = new RegExp(`\\n*#@ option ${old} \\|[^\\n]*\\n[\\s\\S]*?\\n#@ end`, "g");
  const kept = (old ? String(item.system.script ?? "").replace(marker, "") : String(item.system.script ?? "")).trimEnd();
  const flags = item.flags?.["dbu-ttrpg"] ?? {};
  await item.update({
    "system.script": `${kept}\n\n#@ option ${option.id} | ${option.name}\n${script}\n#@ end`,
    "system.chosen": chosen,
    // The one in use replaced - Dynamic Hype's: the new one in use.
    ...((old && (flags.primaryOption === old)) ? { "flags.dbu-ttrpg.primaryOption": option.id } : {}),
    ...((old && (flags.secondOption === old)) ? { "flags.dbu-ttrpg.secondOption": "" } : {}),
    ...((old && (flags.askedOption === old)) ? { "flags.dbu-ttrpg.askedOption": "" } : {})
  });

  if (!actor) return true;
  await automateAll(actor, item);
  const gone = Array.from(actor.items).filter(each => (each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)
    && each.flags?.["dbu-ttrpg"]?.grantedByOption && (each.flags["dbu-ttrpg"].grantedByOption === old)).map(each => each.id);
  if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone);
  // And what the old one put on Natural Armor - Combat Plating's Armed.
  const was = old ? getTrait(old) : null;
  if (was?.platingQuality) await platingQuality(actor, item, String(was.platingQuality), false);
  // And its Character Perk, by the name it was given - Clever's Skill Improvement.
  if (was?.grantsPerk) {
    const perks = Array.from(actor._source?.system?.characterPerks ?? []);
    const left = perks.filter(perk => perk.source !== perkSource(was, item));
    if (left.length !== perks.length) await actor.update({ "system.characterPerks": left });
  }
  // `grants`: what it gives by choice, answered already (Set Racial Options' pages) - an Other Trait, Installed Weapons.
  await madeByOption(actor, item, option, grants);
  await giveGrants(actor, item, {
    unique: listOf(option.grantsUnique).map(id => ({ id, restrictions: listOf(option.uniqueRestrictions), option: option.id,
      advancements: listOf(option.uniqueAdvancements) })),
    talents: listOf(option.grantsTalent)
  }, option.name);
  // Saiyan Heritage's Tailed: the Oozaru - gone with the Option, as all it gives (above).
  await giveTransformations(actor, item, trait, listOf(option.grantsTransformation), option.id);
  // What follows this one's Option (`optionsFollow` - Caste Combat's, Combat Blueprint's...) goes on to the one that answers it.
  for (const follower of Array.from(actor.items)) {
    const followerId = follower.flags?.["dbu-ttrpg"]?.sourceId ?? "";
    if (!followerId || (follower.id === item.id) || (String(getTrait(followerId)?.optionsFollow ?? "") !== sourceId)) continue;
    const answering = racialOptionsOf(followerId).find(each => String(each.follows ?? "") === optionId);
    if (answering) await changeRacialOption(follower, answering.id);
  }
  return true;
}

/** The Talent Item a Talent's `grantsOptions:` names - Dynamic Hype's Show Stopping Performance. */
function grantedOptionsTarget(actor, trait) {
  return Array.from(actor?.items ?? []).find(item => (item.type === "talent")
    && (item.flags?.["dbu-ttrpg"]?.sourceId === trait?.grantsOptions)) ?? null;
}

/**
 * A Talent adding Options to another's Option effect - Dynamic Hype (1): "Upon gaining this Talent, select 2 additional effects
 * through the Option effect of Show Stopping Performance. You can only use and benefit from one of these effects at any one
 * time." Asked as it is gained, written into that Talent's Item; the one it had is the one in use (`primaryOption`), the
 * others' blocks left out (registry.mjs activeOptionsOnly) - which one, changed on its Options tab.
 */
export async function addGrantedOptions(actor, trait) {
  const target = grantedOptionsTarget(actor, trait);
  const group = optionGroupsOf(getTrait(trait?.grantsOptions ?? ""))[0];
  if (!target || !group) {
    if (!target) ui.notifications.warn(`${trait?.name}: ${getTrait(trait?.grantsOptions ?? "")?.name ?? trait?.grantsOptions} is not had.`);
    return false;
  }
  const had = chosenOptions(target).map(each => each.id);
  const left = group.options.filter(option => !had.includes(option.id));
  const count = Math.min(left.length, Math.max(1, Number(trait.grantsOptionsCount) || 1));
  if (!count) return false;
  const picked = await askOptions(trait, left, count);
  if (!picked) return false;
  const chosen = [...(target.system.chosen ?? [])];
  const scripts = [String(target.system.script ?? "").trimEnd()];
  for (const id of picked) {
    const option = left.find(entry => entry.id === id);
    chosen.push({ key: "option", value: option.id, label: option.name });
    const own = await answered(option, chosen, actor);
    if (own === null) return false;
    scripts.push(`#@ option ${option.id} | ${option.name}\n${own}\n#@ end`);
  }
  await target.update({ "system.script": scripts.filter(Boolean).join("\n\n"), "system.chosen": chosen,
    "flags.dbu-ttrpg.oneAtATime": true,
    "flags.dbu-ttrpg.primaryOption": target.flags?.["dbu-ttrpg"]?.primaryOption || had[0] || picked[0] });
  await automateAll(actor, target);
  return true;
}

/** That Talent lost: the Option in use kept, the others gone with what they asked, and one at a time no longer. */
export async function dropGrantedOptions(actor, trait) {
  const target = grantedOptionsTarget(actor, trait);
  const flags = target?.flags?.["dbu-ttrpg"] ?? {};
  if (!flags.oneAtATime && !flags.primaryOption) return false;
  // The one in use - on the selector, or else asked at this Hype, or else the first had.
  const primary = flags.primaryOption || flags.askedOption || chosenOptions(target)[0]?.id || "";
  const gone = chosenOptions(target).map(each => each.id).filter(id => id !== primary);
  const script = gone.reduce((text, id) => text.replace(new RegExp(`\\n*#@ option ${id} \\|[^\\n]*\\n[\\s\\S]*?\\n#@ end`, "g"), ""),
    String(target.system.script ?? ""));
  await target.update({ "system.script": script.trim(),
    "system.chosen": (target.system.chosen ?? []).filter(entry => !((entry.key === "option") && gone.includes(entry.value))
      && !gone.includes(entry.key)),
    "flags.dbu-ttrpg.oneAtATime": false, "flags.dbu-ttrpg.primaryOption": "", "flags.dbu-ttrpg.askedOption": "",
    "flags.dbu-ttrpg.secondOption": "" });
  return true;
}

/** Character Perks at Power Level 1, one of each Choice named, under that name - its Technique Points a Skill Improvement's. */
async function grantPerks(actor, source, choices) {
  if (!actor || !choices.length) return;
  const { default: DBUCharacterData } = await import("./data/actor-character.mjs");
  const perks = foundry.utils.deepClone(actor._source?.system?.characterPerks ?? []);
  for (const named of choices) {
    // `any`: a Character Perk of the player's kind, chosen on its row (Genetic Focus: Custom's).
    const choice = (named === "any") ? "" : named;
    perks.push({ source, lvl: 1, choice, talent: "",
      attributes: Object.fromEntries(Object.keys(DBUCharacterData.ATTRIBUTE_ABBREVIATIONS).map(key => [key, 0])),
      technique: (choice === "Skill Improvement") ? DBUCharacterData.SKILL_IMPROVEMENT_TP : 0,
      skillRanks: Array(DBUCharacterData.SKILL_RANK_SLOTS).fill("") });
  }
  await actor.update({ "system.characterPerks": perks });
}

/** What a Character Perk an Option gives is named on the Progression tab: "Clever (Beast of a Kind)". */
function perkSource(option, item) {
  return `${option.name} (${item.name})`;
}

/** The Character Perks a Trait's Options gave, gone with it - by the name each was given. */
async function dropGrantedPerks(actor, item) {
  const named = new Set(chosenOptions(item).filter(option => option.grantsPerk).map(option => perkSource(option, item)));
  // And the Trait's own, under its name - More than a Minion's.
  if (getTrait(item?.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.grantsPerk) named.add(item.name);
  if (!named.size || !actor) return;
  const perks = Array.from(actor._source?.system?.characterPerks ?? []);
  const kept = perks.filter(perk => !named.has(perk.source));
  if (kept.length !== perks.length) await actor.update({ "system.characterPerks": kept });
}

/**
 * A Racial Trait taken off: "If you lose a Racial Trait, through any means, you no longer benefit from its effects" -
 * the Unique Abilities it gave go with it; "if those effects grant you a Talent ... you do not lose that Talent".
 */
export async function removeRacialTrait(actor, itemId) {
  const given = Array.from(actor.items).filter(each => each.flags?.["dbu-ttrpg"]?.grantedBy === itemId).map(each => each.id);
  // Were-Beast's Normal Trait a Trait as any other again.
  if (getTrait(actor.items.get(itemId)?.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.asksNormalTrait) {
    for (const each of Array.from(actor.items).filter(other => other.flags?.["dbu-ttrpg"]?.normalTrait)) await each.unsetFlag("dbu-ttrpg", "normalTrait");
  }
  // Its toggles forgotten with it.
  const automatic = actor.getFlag("dbu-ttrpg", "automatic") ?? [];
  if (automatic.some(id => id.startsWith(`${itemId}#`))) {
    await actor.setFlag("dbu-ttrpg", "automatic", automatic.filter(id => !id.startsWith(`${itemId}#`)));
  }
  const ids = [itemId, ...given].filter(id => actor.items.get(id));
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
}

/** Deleted any other way - from the sidebar, by a macro - what it gave goes too. */
export function registerRacialHooks() {
  // Nameless Horde (2): no Signature Technique gained any other way - Copied, given, dropped on the sheet.
  Hooks.on("preCreateItem", (item, data) => {
    const actor = item.parent;
    if (!actor || (actor.documentName !== "Actor") || !isTechniqueData(data)) return;
    const why = whyNoNewTechnique(actor, data);
    if (!why) return;
    ui.notifications.warn(why);
    return false;
  });
  // Weapon Ports' Installed Weapons "cannot be destroyed through any means": no Life Points lost, no Break Value, never
  // destroyed - whatever writes it.
  Hooks.on("preUpdateItem", (item, changes) => {
    if (!item.flags?.["dbu-ttrpg"]?.installedWeapon) return;
    for (const [key, whole] of [["lifeLost", 0], ["breakLost", 0], ["destroyed", false]]) {
      if (foundry.utils.hasProperty(changes, `system.crafted.${key}`)) foundry.utils.setProperty(changes, `system.crafted.${key}`, whole);
      if (`system.crafted.${key}` in changes) changes[`system.crafted.${key}`] = whole;
    }
  });
  Hooks.on("updateItem", async (item, changes, options, userId) => {
    if ((userId !== game.user.id) || (item.type !== "transformation") || !item.parent || !foundry.utils.hasProperty(changes ?? {}, "system.mastery")) return;
    await giveMasteryGrants(item.parent, item);
  });
  Hooks.on("deleteItem", async (item, options, userId) => {
    // A Talent's too - 3D Scan Mode's Scouter.
    if (((item.type !== RACIAL_TYPE) && (item.type !== "talent")) || !item.parent || (userId !== game.user.id)) return;
    const given = Array.from(item.parent.items).filter(each => each.flags?.["dbu-ttrpg"]?.grantedBy === item.id)
      .map(each => each.id);
    // A Talent kept only "while you possess this Factor Trait" (From Goop (2)'s, its `talentsGoWithIt`) - not the Racial Traits' usual
    // "you do not lose that Talent": gone with it, unless another Item of that Trait is still had.
    const sourceId = item.flags?.["dbu-ttrpg"]?.sourceId ?? "";
    if ((item.type === RACIAL_TYPE) && (getTrait(sourceId)?.talentsGoWithIt === true)
      && !Array.from(item.parent.items).some(each => (each.id !== item.id) && (each.flags?.["dbu-ttrpg"]?.sourceId === sourceId))) {
      given.push(...Array.from(item.parent.items).filter(each => (each.type === "talent") && (each.flags?.["dbu-ttrpg"]?.fromTrait === sourceId))
        .map(each => each.id));
    }
    if (given.length) await item.parent.deleteEmbeddedDocuments("Item", given);
    if ((item.type === RACIAL_TYPE) && getTrait(sourceId)?.grantsFreeStack) {
      await (await import("./transformations.mjs")).takeFreeStack(item.parent, String(getTrait(sourceId).grantsFreeStack));
    }
    await dropGrantedPerks(item.parent, item);
    // And the Qualities its Options put on another's Natural Armor - Difference in Shell's on the Insect Shell.
    if (item.type === RACIAL_TYPE) {
      for (const option of chosenOptions(item).filter(each => each.platingQuality)) {
        await platingQuality(item.parent, item, String(option.platingQuality), false);
      }
    }
  });
}


// --- The text as the site prints it, and what stands now (the user's, 2026-11-27) -------------------------------------------------

/** One part bold in the site's accent, as dbu-rpg.com bolds a Trait's name and each effect's number and keywords. */
const strong = html => `<strong class="dbu-site-strong">${html}</strong>`;

/** A tooltip's text, for an attribute. */
const tip = text => Handlebars.escapeExpression(text);

/**
 * "(1)-[Passive]: The 3rd effect of Wild and Wondrous loses the [1/Encounter] Keyword and gains the [1/Round] Keyword." - one effect
 * changing another's Keywords, as its text says it: the effect, the ordinal, the Trait named, what is lost and what is gained. Written
 * with no condition in front only - Mutualism's "While in Symbiosis, the 9th effect ..." is not read (it is the table's).
 */
const KEYWORD_CHANGE = /^\((\d+)\)-\[[^\]]*\]:\s*The (\w+) effect (?:of )?(?:the )?(.+?) loses (?:the|its) \[?([^\]]+?)\]? Keywords?(?: and gains the \[?([^\]]+?)\]? Keywords?)?\./i;
// "The 3rd and 4th effects of Shining Evolution change their [Automatic] Keywords for the [Triggered] Keyword." - two of a Trait's at once.
const KEYWORDS_CHANGED = /^\((\d+)\)-\[[^\]]*\]:\s*The (\w+) and (\w+) effects of (?:the )?(.+?) change their \[?([^\]]+?)\]? Keywords? for the \[?([^\]]+?)\]? Keywords?\./i;
/** The changes one printed line says: [its number, which effect, of which Trait, the Keyword lost, the one gained] each. */
function keywordChangesIn(line) {
  const one = KEYWORD_CHANGE.exec(line);
  if (one) return [one.slice(1)];
  const two = KEYWORDS_CHANGED.exec(line);
  return two ? [[two[1], two[2], ...two.slice(4)], [two[1], two[3], ...two.slice(4)]] : [];
}
const ORDINAL_WORDS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };

/**
 * The Keywords changed on a character's Traits and Talents by another of theirs that applies now (the user's, 2026-12-12: "show the
 * changed keyword instead of the original"): Item id -> effect number -> [{lose, gain, by}], read off the changing effect's own text -
 * Wild Side Awakened (1) on Wild and Wondrous (3), Tai Chi Expert (1) on Tai Chi Practitioner (2). Only shown: what each change does
 * is its own script's.
 */
export function keywordChangesOf(actor) {
  const out = new Map();
  // Asked of the whole list - a Transformation's Trait finds its Transformation there.
  const all = Array.from(actor?.items ?? []);
  const items = all.filter(item => ["racial", "talent"].includes(item.type));
  for (const item of items) {
    const text = traitTextOf(item);
    if (!/ Keywords?\b/.test(text) || !/\bloses\b|\bchange their\b/.test(text)) continue;
    // Not applying now - a Transformation's Trait outside it, a Wild Card switched off - changes nothing.
    if (traitAside(item, all, actor)) continue;
    if (item.system?.transformation && (transformationQuestion("traitApplies", item, all) !== true)) continue;
    for (const [by, ordinal, named, lose, gain = ""] of printedLines(text).flatMap(line => keywordChangesIn(String(line).trim()))) {
      const n = Number(/^(\d+)/.exec(ordinal)?.[1]) || ORDINAL_WORDS[ordinal.toLowerCase()] || 0;
      const name = named.replace(/\s+(?:Factor\s+)?(?:Trait|Talent)$/i, "").trim().toLowerCase();
      if (!n || !name || (transformationQuestion("ownIgnored", item, Number(by), all) === true)) continue;
      for (const target of items) {
        const names = [target.name, getTrait(target.flags?.["dbu-ttrpg"]?.sourceId ?? "")?.name].map(each => String(each ?? "").trim().toLowerCase());
        if ((target.id === item.id) || !names.includes(name)) continue;
        const effects = out.get(target.id) ?? new Map();
        effects.set(n, [...(effects.get(n) ?? []), { lose: lose.trim(), gain: gain.trim(), by: `${item.name} (${by})`, from: item.id, effect: Number(by) }]);
        out.set(target.id, effects);
      }
    }
  }
  return out;
}

/**
 * An effect's Keywords as changed: each lost one taken out - "Automatic" out of "Automatic/Start of Turn" leaving the rest for what is
 * gained - and what is gained put in its place, once.
 */
export function changedKeywords(keywords, changes = []) {
  let parts = String(keywords).split(/\s*,\s*/).filter(Boolean);
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  for (const change of changes) {
    const gained = String(change.gain ?? "").split(/\s*,\s*/).filter(Boolean);
    let at = parts.findIndex(part => same(part, change.lose));
    let put = gained;
    if (at < 0) {
      // "loses the Automatic Keyword and gains the Triggered Keyword" on "[Automatic/Start of Turn]": its Moment kept.
      at = parts.findIndex(part => part.toLowerCase().startsWith(`${change.lose.trim().toLowerCase()}/`));
      if ((at >= 0) && (gained.length === 1) && !gained[0].includes("/")) put = [`${gained[0]}${parts[at].slice(change.lose.trim().length)}`];
    }
    put = put.filter(each => !parts.some((part, index) => (index !== at) && same(part, each)));
    if (at >= 0) parts.splice(at, 1, ...put);
    else parts.push(...put);
  }
  return parts.join(", ");
}

/**
 * The sheet's lines (`live`): the Trait's name at its start and each effect's "(N)-[keywords]:" bold, as the site has them; in the
 * keywords, the uses left of a limit counted (`live.uses`: effect -> {round, encounter, roundMax, encounterMax}) - all yellow, some
 * spent orange, none red - and "Triggered" said "Automatic" where its button is so (`live.automatic`, effect numbers - "effect|Option" for
 * an Option with a button of its own); and, unless
 * hidden in Settings (`live.realValues`), each amount's value for this character in brackets after it - "1(T) [3]" (realValues).
 */
export function liveLines(lines, live) {
  const first = lines.findIndex(line => line.html && !line.gap && !line.addendum);
  // The effect a line belongs to: an Option's or a Choice's own lines - "Elite [1/Encounter]:" - count that effect's uses.
  let current = 0;
  return lines.map((line, at) => {
    if (!line.html || line.gap || line.addendum) return line;
    let html = line.html;
    let head = "";
    const effect = /^\((\d+)\)-\[([^\]]*)\]:/.exec(html);
    // "*Elite [Passive]:", "• Elite [1/Encounter]:", "Tall Yardrat [Passive]:" - an Option or Choice's line, bold as an effect's (the
    // user's, 2026-11-27); its "*" drawn as the Choice's bullet.
    const option = !effect && (at !== first) && /^(?:[*•]\s*)?([^[<:*•][^[<:]{0,60}?) \[([^\]]*)\]:/.exec(html);
    if (effect) {
      current = Number(effect[1]);
      // Changed by another effect that applies now (keywordChangesOf): the Keywords it has, what was printed and why on hover.
      const changes = live.keywordChanges?.get?.(current);
      const keywords = changes?.length ? changedKeywords(effect[2], changes) : effect[2];
      // A limit the change touches is not the printed one's: its uses are not counted off that one's (Majin Mishaps (4)'s 3/Encounter).
      const touched = new Set((changes ?? []).flatMap(change => [...`${change.lose} ${change.gain}`.matchAll(/\/(Round|Encounter)\b/gi)]
        .map(match => match[1].toLowerCase())));
      const own = live.uses?.get?.(current);
      const counted = (touched.size && own) ? { ...live, uses: new Map(live.uses).set(current, Object.fromEntries(Object.entries(own)
        .filter(([key]) => !touched.has(key.replace(/Max$/, ""))))) } : live;
      const shown = strong(keywordsLive(current, keywords, counted));
      head = `(${strong(effect[1])})-[${(keywords !== effect[2]) ? `<span class="dbu-keyword-changed" data-tooltip="${
        tip(`Printed [${effect[2]}] - changed by ${changes.map(change => change.by).join(", ")}`)}">${shown}</span>` : shown}]:`;
      html = html.slice(effect[0].length);
    }
    else if (option) {
      head = `${/^[*•]/.test(html) ? "• " : ""}${strong(option[1])} [${strong(keywordsLive(current, option[2], live, option[1].trim()))}]:`;
      html = html.slice(option[0].length);
    }
    else if ((at === first) && !line.bullet) {
      // Up to its Category's "(Body) [Replaced]:" where it has one - a name with a colon of its own, "Genetic Focus: Majins (Body)", whole.
      const name = /^([^:<(][^<]{0,80}?\s\([A-Za-z]+\)(?:\s\[[^\]]*\])?):(\s|$)/.exec(html) || /^([^:<(][^:<]{0,80}?):(\s|$)/.exec(html);
      if (name) {
        head = `${strong(name[1])}:`;
        html = html.slice(name[1].length + 1);
      }
    }
    if (live.realValues !== false) html = realValues(html, live);
    // The effect that changes another's Keywords, where that change is shown on the other (the user's, 2026-12-12).
    if (effect && live.changing?.has?.(current)) html += ' <span class="dbu-keyword-shown">[Change displayed on the named effect\'s Keywords]</span>';
    return { ...line, html: head + html };
  });
}

/** An effect's keywords: its limits as what is left, "Triggered" as "Automatic" where set so - an Option's own, where it has a button of its own. */
export function keywordsLive(n, keywords, live, option = "") {
  const uses = live.uses?.get?.(n);
  let html = keywords.replace(/(^|[\s,])([0-9A-Z]+)\/(Round|Encounter)\b/g, (whole, before, count, period) => {
    const key = period.toLowerCase();
    const left = uses?.[key];
    const most = uses?.[`${key}Max`];
    if (!Number.isFinite(left) || !Number.isFinite(most)) return whole;
    const kind = (left >= most) ? "full" : (left > 0) ? "part" : "none";
    return `${before}<span class="dbu-uses-${kind}" data-tooltip="${tip(`${left} of ${most} left this ${period}`)}">${left}</span>/${period}`;
  });
  if (live.automatic?.has?.(n) || (option && live.automatic?.has?.(`${n}|${option}`))) {
    html = html.replace(/\bTriggered\b/g, '<span class="dbu-keyword-auto" data-tooltip="Set to Automatic on its button - it answers by itself">Automatic</span>');
  }
  return html;
}

/** The character's values a Trait's text names - "1/2 of your Max Capacity" - by their printed names. */
const STAT_NAMES = {
  "Surgency": data => data.surgency,
  "Maximum Life Points": data => data.life?.max,
  "Maximum Ki Points": data => data.ki?.max,
  "Max Capacity": data => data.capacity?.max,
  "Maximum Capacity": data => data.capacity?.max,
  "Might": data => data.might,
  "Soak Value": data => data.soakValue,
  "Damage Reduction": data => data.damageReduction,
  "Racial Life Modifier": data => data.racialLifeModifier,
  "Boosted Speed": data => data.speed?.boosted,
  "Speed": data => data.speed?.normal,
  "Stress Bonus": data => data.stressBonus,
  "Power Level": data => data.powerLevel,
  ...Object.fromEntries(["Agility", "Force", "Tenacity", "Scholarship", "Insight", "Magic", "Personality"]
    .map(name => [`${name} Modifier`, data => data.attributes?.[name.toLowerCase()]?.mod]))
};
const STAT_PATTERN = Object.keys(STAT_NAMES).sort((a, b) => b.length - a.length).join("|");

/** "1/2 (rounded up) of", "1/10th of", "double": what it does to a value, and its words for the tooltip. Nothing in front, the value. */
function fractionOf(written, rounding) {
  if (!written) return { apply: value => value, said: "", after: "" };
  if (/^(double|twice)$/i.test(written)) return { apply: value => value * 2, said: "twice ", after: "" };
  const up = /up/.test(rounding ?? "");
  const by = Number(/^1\/(\d+)/.exec(written)?.[1]) || 1;
  return { apply: value => (up ? Math.ceil(value / by) : Math.floor(value / by)), said: `1/${by} of `, after: up ? ", rounded up" : "" };
}

/** "1/2 (rounded up) of " in front of an amount: its fraction and rounding captured. */
const FRACTION = "(?:(1\\/\\d+(?:th)?|double|twice)(?: \\((rounded (?:up|down))\\))? of )";

/**
 * Each amount's value for this character, in brackets after it (the user's spreadsheet's way): "N(T)", "N(bT)", a Transformation's
 * "G(T)", "Z(bT)" (`live.letters`), dice "1d10(bT)" as "[3d10]", "by 2 for every Power Level", and "of your X" / "equal to your X" /
 * "by your X" for the character's values (STAT_NAMES) - each with "1/2 (rounded up) of", "1/10th of", "double" in front. Rounded down
 * unless it says up. What the sentence defines ("x(bT)") or the moment gives ("the Ki Point Cost of that Attacking Maneuver") has none.
 */
export function realValues(html, live) {
  const data = live.actor?.system ?? {};
  const T = Math.max(1, Number(data.tierOfPower) || 1);
  const bT = Math.max(1, Number(data.baseTierOfPower) || 1);
  const letters = live.letters ?? {};
  const bracket = (value, said) => ` <span class="dbu-real-value" data-tooltip="${tip(said)}">[${value}]</span>`;
  // Tier amounts: "1/2 (rounded up) of G(T)", "3(bT)", "1d10(T)" - not "x(T)", "2x(bT)".
  html = html.replace(new RegExp(`(?<![A-Za-z0-9/])${FRACTION}?(\\d+|[GZSM])(?:d(\\d+))?\\((b?)T\\)(?![\\w\\]])`, "g"),
    (whole, fraction, rounding, count, die, base) => {
      const tier = base ? bT : T;
      const tierSaid = `${base ? "base Tier of Power" : "Tier of Power"} ${tier}`;
      const letter = /^[GZSM]$/.test(count);
      if (letter && !Number.isFinite(Number(letters[count]))) return whole;
      const n = letter ? Number(letters[count]) : Number(count);
      const nSaid = letter ? `${count} ${n}` : String(n);
      if (die) return whole + bracket(`${n * tier}d${die}`, `${nSaid}d${die} × ${tierSaid}`);
      const { apply, said, after } = fractionOf(fraction, rounding);
      return whole + bracket(apply(n * tier), `${said}${nSaid} × ${tierSaid}${fraction ? ` = ${n * tier}` : ""}${after}`);
    });
  // "by 2 for every Power Level you possess".
  html = html.replace(/\bby (\d+) for (?:every|each) Power Level(?: you possess| you have reached| reached)?(?![\w\]])/g, (whole, per) =>
    whole + bracket(Number(per) * (Number(data.powerLevel) || 0), `${per} × Power Level ${Number(data.powerLevel) || 0}`));
  // The character's values: "1/2 of your Max Capacity", "equal to your Surgency", "by your Might".
  html = html.replace(new RegExp(`(?:${FRACTION}|\\bequal to |\\bby )your (${STAT_PATTERN})\\b`, "g"),
    (whole, fraction, rounding, name) => {
      const value = Number(STAT_NAMES[name]?.(data));
      if (!Number.isFinite(value)) return whole;
      const { apply, said, after } = fractionOf(fraction, rounding);
      return whole + bracket(apply(value), `${said}${name} ${value}${after}`);
    });
  return html;
}
