// The item options, books and move up, as the desktop does them (no DOM; ui/itemmenu.js and ui/book.js draw them):
// - the Ctrl + click menu's hint lines, each with the desktop's own condition, in its order;
// - the rotate rows: only for a piece of furniture lying on the map, and only the pieces the server turns;
// - a book's window: Edit when its text is empty and the item takes a text, else Reading (the text between "~" lines, in the
//   page's language when the game has the book's translation); the text saved goes through the game's word filter.
import { WORDS, FLAGS } from "./itemopts.data.js";
import { cleanWord } from "./bannedwords.js";

export { WORDS as ITEMOPT_WORDS };
export const itemOptWords = (lang) => WORDS[lang] || WORDS.en;
const sets = Object.fromEntries(["use", "combine", "food", "ingredient", "learn"].map((k) => [k, new Set(FLAGS[k])]));
const turned = new Map(FLAGS.rotations.flatMap((g) => g.map((t) => [t, g])));

export const MENU_REACH = 2.0;   // a ground item's menu closes when the player is farther than this from it (3-D)
export const OPEN_REACH = 1.5;   // a ground item farther than this (flat) is walked to before its menu opens
export const BOOK_REACH = 1.5;   // a book lying on the map: its window closes past this

// the hint lines (the desktop's order): item {itemType, count}; at: where it lies ({kind: "window"} = inside a container);
// shiftLook: the Options' "Hold shift to show tooltip"
export function hintKeys(item, at, { shiftLook = false } = {}) {
  const t = item.itemType, out = ["ItemDragToMove"];
  if (sets.use.has(t)) out.push("ItemRightClickToUse");
  if (sets.combine.has(t)) out.push("ItemRightClickToCombine");
  if (sets.food.has(t)) out.push("ItemRightClickToEat");
  if (sets.ingredient.has(t)) out.push("ItemIngredient");
  if (sets.learn.has(t)) out.push("ItemRightClickToLearn");
  out.push(shiftLook ? "ItemShiftLook" : "ItemHoverLook");
  if ((item.count ?? 1) > 1) out.push("ItemTypeToSplit");
  if (at?.kind === "window") out.push("ItemHoldAltClick");
  out.push("ItemHoldAlt");
  return out;
}
export const hintLines = (W, item, at, opts) => hintKeys(item, at, opts).map((k) => W[k]);

// the rotate rows: a piece of furniture on the ground that the server turns
export const canRotate = (type, at) => at?.kind === "ground" && turned.has(type);
// the type a turn leads to (the server's answer draws it; the tests use this)
export function turnedType(type, right) {
  const g = turned.get(type);
  if (!g) return type;
  const i = g.indexOf(type);
  return g[(i + (right ? 1 : 3)) % 4];
}

// the text a book takes (0: none)
export const textLength = (type) => FLAGS.text[String(type)] || 0;
// a book's window: "edit" (an empty text in an item that takes one), else "read"
export const bookMode = (text, type) => (text === "" && textLength(type) > 0 ? "edit" : "read");

// the reading text: the game's translation of the book (looked up by its first line) when the page is not in English,
// between the desktop's "~" lines
export function readingText(text, books = null) {
  const first = String(text ?? "").split("\n")[0];
  const shown = books && Object.prototype.hasOwnProperty.call(books, first) ? books[first] : text;
  return `~\n${shown}\n~`;
}

// the game's filter on a written text: split on single spaces, each word whose cleaned form holds a bad entry (and no good
// one) becomes ***; then joined again, and the ends trimmed
export function filterText(text, doc) {
  const { bad = [], good = [], leet = {} } = doc || {};
  const words = String(text ?? "").split(" ").map((raw) => {
    if (!raw || !bad.length) return raw;
    const w = cleanWord(raw, leet);
    if (good.some((g) => w.includes(g))) return raw;
    return bad.some((b) => w.includes(b)) ? "***" : raw;
  });
  return words.join(" ").trim();
}

// "{0}" filled
export const fill0 = (t, v) => String(t ?? "").replace("{0}", v);
