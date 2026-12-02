// The Outfit window's rules, as the desktop's (no DOM: the page and node's tests share it):
// - the outfits in the arrows' order: Squire, Mage, Rogue, Knight, Adventurer, Vanguard, Jester, Paladin; the Paladin only
//   with its quest, the Jester only with its trait; the arrows skip the others and wrap round;
// - an outfit's level 1 is always open; level 2 and level 3 each with their own quest (the game's "Outfit" quests), or
//   held from a profession's reward (the server's OutfitUnlock list); a developer or a gamemaster has every level of
//   every outfit (the Paladin and the Jester still need their quest and trait);
// - the level boxes under the title: one for level 2, one for level 3, each shown only when that level is open; the
//   level-2 box ticked from level 2 up, the level-3 box at level 3; a press on the level-2 box goes 1 -> 2, else back to
//   1; a press on the level-3 box goes 3 -> 2 (1 when level 2 is not open), else to 3;
// - another outfit picked with the arrows: its highest open level;
// - the colour rows: hair (10), skin (4), main (17), second (the main row's 17), detail (9); a swatch's colour is the
//   palette's own;
// - Done: no Outfit Change left: "You don't have any Outfit Change charges" (the window stays); else the question with
//   the charges left, and Yes sends the outfit chosen (even unchanged: the server spends one charge either way).
import { OUTFIT } from "./outfit.data.js";

export const OUTFIT_CHANGE_ITEM = 2;   // the account item the change spends
export const STAFF_FLAGS = 0x03;       // EnterGame's flags: a developer (1) or a gamemaster (2): every level, no charge needed
export const ROWS = [["hair", "UIHairColor"], ["skin", "UISkinColor"], ["main", "UIMainColor"], ["main", "UISecondColor"], ["detail", "UIDetailColor"]];

export const ORDER = OUTFIT.order;
export const palette = (slot) => OUTFIT.palettes[OUTFIT.slots[slot]] || [];

// who is choosing: ctx = {quests: Set|array, traits: Set|array, held: [[actor, level]], flags}
const has = (s, v) => (s instanceof Set ? s.has(v) : Array.isArray(s) && s.includes(v));
export const isStaff = (ctx) => ((ctx?.flags | 0) & STAFF_FLAGS) !== 0;

// may this outfit be shown at all (the Paladin's quest, the jester's trait)
export function wearable(actor, ctx) {
  if (actor === OUTFIT.paladin[0]) return has(ctx?.quests, OUTFIT.paladin[1]);   // (staff too)
  if (actor === OUTFIT.jester[0]) return has(ctx?.traits, OUTFIT.jester[1]);
  return ORDER.includes(actor);
}

// is this level (1..3) of the outfit open
export function levelOpen(actor, level, ctx) {
  if (level === 1) return true;
  if (level !== 2 && level !== 3) return false;
  if (isStaff(ctx)) return true;
  const q = OUTFIT.levels[String(actor)];
  if (q && has(ctx?.quests, q[level - 2])) return true;
  return (ctx?.held || []).some(([a, l]) => a === actor && l === level);
}

export const topLevel = (actor, ctx) => (levelOpen(actor, 3, ctx) ? 3 : levelOpen(actor, 2, ctx) ? 2 : 1);

// the outfits the arrows go through, in order
export const shown = (ctx) => ORDER.filter((a) => wearable(a, ctx));

// the next outfit with the arrows (dir +1 right, -1 left), wrapping; one not in the list starts from the first; on the
// jester's look they do nothing
export function step(actor, dir, ctx) {
  if (actor === OUTFIT.jester[0]) return actor;   // (the jester's look: the arrows stay put until Done or Cancel)
  const list = shown(ctx);
  if (!list.length) return actor;
  const i = list.indexOf(actor);
  if (i < 0) return list[0];
  return list[(i + (dir < 0 ? -1 : 1) + list.length) % list.length];
}

// the level boxes: [level-2 box, level-3 box], each {shown, ticked}; after an arrow level 2's box shows too when only
// level 3 is open
export function boxes(actor, level, ctx, arrowed = false) {
  return [
    { shown: levelOpen(actor, 2, ctx) || (arrowed && levelOpen(actor, 3, ctx)), ticked: level >= 2 },
    { shown: levelOpen(actor, 3, ctx), ticked: level === 3 },
  ];
}

// a press on a box (0: level 2's, 1: level 3's) -> the new level
export function press(box, level, actor, ctx) {
  if (box === 0) return level === 1 ? 2 : 1;
  if (level === 3) return levelOpen(actor, 2, ctx) ? 2 : 1;
  return 3;
}

// the colours of a slot's palette nearest to a colour (the swatch a worn colour is): its index, or -1
export function swatchOf(slot, c) {
  const p = palette(slot);
  let best = -1, d = 0.002 * 3;
  p.forEach((e, i) => { const x = Math.abs(e[0] - c[0]) + Math.abs(e[1] - c[1]) + Math.abs(e[2] - c[2]); if (x < d) { d = x; best = i; } });
  return best;
}

// the title: "<name> Level n", the words in the page's language, the outfit's name in English in every language
export function title(actor, level, lang = "en") {
  const W = OUTFIT.words[lang] || OUTFIT.words.en;
  const n = OUTFIT.names[String(actor)];
  return String(W.OutfitLevel).replace("{0}", n?.en || String(actor)).replace("{1}", String(level));
}

export const words = (lang) => OUTFIT.words[lang] || OUTFIT.words.en;
export const chargesLeft = (items) => (items || []).find(([t]) => t === OUTFIT_CHANGE_ITEM)?.[1] || 0;

// what Done sends: the chosen outfit with the worn hands, no flags (as the desktop builds it), the level as the variant
export function chosen(worn, pick) {
  return { leftHand: worn?.leftHand | 0, rightHand: worn?.rightHand | 0, flags: 0, actorType: pick.actorType,
    variant: Math.max(0, Math.min(2, (pick.level | 0) - 1)), colors: pick.colors.map((c) => [c[0], c[1], c[2]]) };
}
