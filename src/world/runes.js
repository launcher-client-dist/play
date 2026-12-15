// The runes an item carries, no DOM: which ones (the item records' enchant byte), their colour, and the tooltip's line for
// each (the rune's name in its colour, then its effect, as the rune's own item text words it). The desktop shows an
// enchanted item's rune in its tooltip (one block: the rune's icon, its name and its effect) and tints the item's slot in
// the rune's colour; the page draws a small pip in that colour on the slot, one per rune.
import { RUNE_TEXTS } from "./runes.data.js";

// the rune item of an enchant type (1..64)
export const RUNE_FIRST = 362;
export const runeItem = (enchant) => RUNE_FIRST + enchant;
export const MAX_ENCHANT = 64;
export const validEnchant = (e) => Number.isInteger(e) && e >= 1 && e <= MAX_ENCHANT;

// a rune's colour word -> the pip's colour and the tooltip name's colour (a lighter one where the pip's would be too dark
// on the tooltip's dark box)
export const RUNE_COLOR = {
  amber: { pip: "#E8A33A", text: "#F0B860" }, blue: { pip: "#3F8CF0", text: "#7FB2F6" }, dark: { pip: "#3A2F4A", text: "#A898C0" },
  green: { pip: "#46C25A", text: "#7AD98A" }, purple: { pip: "#A55BE0", text: "#C08BEA" }, red: { pip: "#E0483A", text: "#F07A70" },
  white: { pip: "#F2F2F2", text: "#F2F2F2" }, yellow: { pip: "#F2D447", text: "#F5DF75" },
};
const NO_COLOR = { pip: "#C8C8C8", text: "#D8E0E8" };
export const runeColor = (enchant) => RUNE_COLOR[RUNE_TEXTS[enchant]?.color] || NO_COLOR;

// the runes an item shows, in order: its enchant byte (the server's records; a look answer's when one came), then its
// second rune (runes2: the world's item id -> {enchant, counts}, the server's ItemRunes record)
export function itemRunes(item, look = null, runes2 = null) {
  const first = look ? look.enchant || 0 : item?.enchant || 0;
  const second = item?.itemId != null ? runes2?.get?.(item.itemId)?.enchant || 0 : 0;
  return [first, second].filter(validEnchant);
}

const pick = (o, lang) => (o ? o[lang] || o.en || "" : "");

// a rune's name: the page's item table's (as the rune item's own tooltip names it), else the rune data's; English in
// every language, as every item name (world/items.js itemName). `lang` stays for the callers.
export function runeName(table, enchant, lang = "en") {
  const row = table?.[String(runeItem(enchant))];
  return (row && row.en) || pick(RUNE_TEXTS[enchant]?.name, "en") || `#${runeItem(enchant)}`;
}
export const runeEffect = (enchant, lang = "en") => pick(RUNE_TEXTS[enchant]?.desc, lang);

// the tooltip's line for each rune: {parts: [name, ": effect"], icon: the rune item (its picture beside the line)}
export function runeLines(table, runes, lang = "en", effectColor = "#90D8B8") {
  return runes.filter(validEnchant).map((e) => {
    const effect = runeEffect(e, lang);
    const parts = [{ text: runeName(table, e, lang), color: runeColor(e).text }];
    if (effect) parts.push({ text: `: ${effect}`, color: effectColor });
    return { parts, icon: runeItem(e) };
  });
}

// the worn runes for the spell numbers: enchant -> count, over the equipment slots' items; a second rune counts only when
// the server says it counts for this player ("counts")
export function wornRunes(inventory, runes2 = null) {
  const runes = new Map();
  const add = (e) => { if (validEnchant(e)) runes.set(e, (runes.get(e) || 0) + 1); };
  for (const it of inventory?.values?.() || []) {
    if (!it) continue;
    add(it.enchant || 0);
    const r2 = it.itemId != null ? runes2?.get?.(it.itemId) : null;
    if (r2?.counts) add(r2.enchant);
  }
  return runes;
}
