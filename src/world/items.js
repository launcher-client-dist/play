// The items' rules on the page, no DOM: which request a drag or a right-click sends, how much of a stack moves, the
// weight line, an item's name in the page's language. The server decides every outcome (a refusal is a Message: 30
// CantEquip, 20 capacity, 21 room, 31 CantThrow...); the page asks and shows what the server sends back.
import {
  slotPos, windowPos, QUEST_NONE, rightClickItem, moveMapToMap, moveMapToInventory, moveMapToContainer, moveInventoryToMap,
  moveInventoryToInventory, moveInventoryToContainer, moveContainerToMap, moveContainerToInventory, moveContainerToContainer,
} from "../net/itemrecs.js";

// the equipment slots (the server's numbers and the items' canEquipInto), laid out as the
// paper doll: [slot, key, row, column]
export const SLOTS = [
  [1, "necklace", 0, 0], [2, "head", 0, 1], [3, "backpack", 0, 2],
  [4, "left", 1, 0], [5, "body", 1, 1], [6, "right", 1, 2],
  [7, "ring", 2, 0], [8, "legs", 2, 1], [9, "ammo", 2, 2],
  [10, "feet", 3, 1],
];
export const SLOT_BACKPACK = 3;

// an item's name: the page's language (en, pt, es), English when the table has none
export function itemName(table, type, lang = "en") {
  const it = table && table[String(type)];
  if (!it) return `#${type}`;
  // (an item that teaches a spell carries it after its name, as the desktop writes it: "Green Spellbook: Dash")
  return it.spell ? `${it[lang] || it.en}: ${it.spell}` : it[lang] || it.en;
}

// how much of a stack a drag moves: all of it; with Ctrl one; with Shift half (rounded up) -- the page's own split
// (the desktop's split asks for a number: not ported)
export function moveCount(count, { ctrl = false, shift = false } = {}) {
  if (count <= 1) return 1;
  if (ctrl) return 1;
  if (shift) return Math.ceil(count / 2);
  return count;
}

// the weight line: UpdateStats' capacity is what is left to carry, maxCapacity the most (probed: a 35-weight helmet
// dropped raised capacity 149 -> 184 of 225): the load is the difference
export function weightLine(skills) {
  if (!skills || skills.maxCapacity == null) return null;
  const max = skills.maxCapacity, free = skills.capacity, used = Math.max(0, max - free);
  return { used: Math.round(used), max: Math.round(max), free: Math.round(free), text: `${Math.round(used)}/${Math.round(max)}` };
}

// a window index no window uses (0..63), for a container a right-click may open
export function freeWindow(windows) {
  for (let i = 0; i < 64; i++) if (!windows.has(i)) return i;
  return 0;
}

// where a dragged item comes from or goes to:
//   {kind: "slot", slot}            an equipment slot
//   {kind: "window", index, slot}   a window's slot (slot 255: anywhere in it, the server's choice)
//   {kind: "ground", pos}           a map cell (its standing position)
const placeOf = (p) => (p.kind === "slot" ? slotPos(p.slot) : p.kind === "window" ? windowPos(p.index, p.slot ?? 255) : p.pos);

// the move request of a drag (one of the nine), or null for no move (the same place)
export function moveRequest(from, to, itemId, count) {
  if (from.kind === to.kind && from.kind === "slot" && from.slot === to.slot) return null;
  if (from.kind === "window" && to.kind === "window" && from.index === to.index && from.slot === to.slot) return null;
  const k = `${from.kind}>${to.kind}`;
  switch (k) {
    case "ground>ground": return moveMapToMap(from.pos, itemId, count, to.pos);
    case "ground>slot": return moveMapToInventory(from.pos, itemId, count, to.slot);
    case "ground>window": return moveMapToContainer(from.pos, itemId, count, placeOf(to));
    case "slot>ground": return moveInventoryToMap(from.slot, itemId, count, to.pos);
    case "slot>slot": return moveInventoryToInventory(from.slot, itemId, count, to.slot);
    case "slot>window": return moveInventoryToContainer(from.slot, itemId, count, placeOf(to));
    case "window>ground": return moveContainerToMap(placeOf(from), itemId, count, to.pos);
    case "window>slot": return moveContainerToInventory(placeOf(from), itemId, count, to.slot);
    case "window>window": return moveContainerToContainer(placeOf(from), itemId, count, placeOf(to));
    default: return null;
  }
}

// a right-click: use the item where it is (eat, drink, open a bag in window `index`, read)
export function useRequest(at, item, index) {
  return rightClickItem(item.itemId, item.itemType, index, QUEST_NONE, placeOf(at));
}
