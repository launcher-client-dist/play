// An item slot's rune mark: a small pip in each rune's colour at the slot's top left corner, one per rune the item carries
// (world/runes.js says which and their colours). The desktop tints the slot in the rune's colour (and shows the rune's
// icon on an equipment slot while Shift is held); a pip per rune keeps the slot's own look and shows a second rune too.
import { runeColor, validEnchant } from "../world/runes.js";

// runes: [enchant...] -> the pips' element, or null for none
export function runePips(runes) {
  const list = (runes || []).filter(validEnchant);
  if (!list.length) return null;
  const box = document.createElement("span");
  box.className = "rune-pips";
  box.dataset.runes = list.join(",");
  for (const e of list) {
    const p = document.createElement("span");
    p.className = "rune-pip";
    p.style.setProperty("--rune", runeColor(e).pip);
    box.append(p);
  }
  return box;
}
