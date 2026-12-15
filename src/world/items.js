// The items' rules on the page, no DOM: which request a drag or a right-click sends, how much of a stack moves, the
// weight line, an item's name in the page's language. The server decides every outcome (a refusal is a Message: 30
// CantEquip, 20 capacity, 21 room, 31 CantThrow...); the page asks and shows what the server sends back.
import {
  slotPos, windowPos, QUEST_NONE, rightClickItem, moveMapToMap, moveMapToInventory, moveMapToContainer, moveInventoryToMap,
  moveInventoryToInventory, moveInventoryToContainer, moveContainerToMap, moveContainerToInventory, moveContainerToContainer,
} from "../net/itemrecs.js";
import { layerNear } from "./path.js";

// the equipment slots (the server's numbers and the items' canEquipInto), laid out as the
// paper doll: [slot, key, row, column]
export const SLOTS = [
  [1, "necklace", 0, 0], [2, "head", 0, 1], [3, "backpack", 0, 2],
  [4, "left", 1, 0], [5, "body", 1, 1], [6, "right", 1, 2],
  [7, "ring", 2, 0], [8, "legs", 2, 1], [9, "ammo", 2, 2],
  [10, "feet", 3, 1],
];
export const SLOT_BACKPACK = 3;

// an item's name: always the English one, in every language, as the desktop shows it (the game's NPC lines name items
// in English too); only the item's description follows the page's language. `lang` stays for the callers.
export function itemName(table, type, lang = "en") {
  const it = table && table[String(type)];
  if (!it) return `#${type}`;
  // (an item that teaches a spell carries it after its name, as the desktop writes it: "Green Spellbook: Dash")
  return it.spell ? `${it.en}: ${it.spell}` : it.en;
}

// Which of an item's count pictures a stack shows, as the desktop picks it: one coin, two, a few, a pile, and above a
// hundred the blue coins. 0 for 1, 1 for 2, 2 for 3-4, 3 for 5-14, 4 for 15-49, 5 for 50-100, 6 for 101-199, 7 for
// 200-299, 8 for 300-499, 9 for 500-1499, 10 for 1500-4999, 11 from 5000.
export function countIndex(n) {
  if (!(n > 1)) return 0;
  if (n < 5) return n === 2 ? 1 : 2;
  if (n < 50) return n > 14 ? 4 : 3;
  if (n < 200) return n > 100 ? 6 : 5;
  if (n < 500) return n > 299 ? 8 : 7;
  if (n > 4999) return 11;
  return n > 1499 ? 10 : 9;
}
// A stack's count as the desktop writes it in a cell: the number itself up to 999, then in thousands with one decimal
// cut off, not rounded (1144 "1.1k", 1999 "1.9k", 2000 "2k", 9999 "9.9k", 10000 "10k").
export function countText(n) {
  const v = Math.floor(Number(n) || 0);
  if (v < 1000) return String(v);
  const tenths = Math.floor(v / 100);
  return `${tenths % 10 ? (tenths / 10).toFixed(1) : tenths / 10}k`;
}
// the count picture of a stack of `count` of an item (the table's "counts": how many it has), or null: the item has
// one picture whatever its count
export function countPicture(table, type, count = 1) {
  const n = table?.[String(type)]?.counts | 0;
  return n > 1 ? Math.min(n - 1, countIndex(count)) : null;
}

// What the world draws for an item lying on the map: its picture; null (a small plain square) for an item the table does
// not know or the server's own wall (it has no picture and nothing else shows it); false (nothing) for an item that has
// no picture because it only stands for a thing the map itself draws: a bookcase, a chest, a barrel, a well. The
// desktop draws nothing for those either.
export const WALL_TYPE = 80;
export function groundPicture(table, type, url) {
  if (url) return url;
  const row = table?.[String(type)];
  return row && row.icon === false && type !== WALL_TYPE ? false : null;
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
//   {kind: "ground", pos}           a map cell: an item's own position, or a drop's spot (groundSpot)
const placeOf = (p) => (p.kind === "slot" ? slotPos(p.slot) : p.kind === "window" ? windowPos(p.index, p.slot ?? 255) : p.pos);

// where a drop on the ground lands, as the desktop names it: the cell, and one above the cell's floor cube (a whole
// number), wherever on the cell the pointer is: a ramp's low or high end, a table's top, the water's bed. The server
// keeps the height it is sent, so a standing height (0.2 lower) would leave the item sunk in the floor on the desktop.
// cellAt(x, z): the grid's cell (or none yet: then the cube under the standing height); x, z: a point on the cell;
// stand: a standing height there (the pointer's hit + STAND, or a character's own height) -> {x, y, z}
export function groundSpot(cellAt, x, stand, z) {
  const cx = Math.round(x), cz = Math.round(z), l = cellAt ? layerNear(cellAt(cx, cz), stand) : null;
  return { x: cx, y: l ? l.f + 1 : Math.round(stand + 0.2), z: cz };
}

// A drag from the map, the server's reach: the item's target lies within DRAG_REACH cubes flat from the item
// (CHESS_REACH for the chess pieces) and under DRAG_FLOORS in height; into the inventory or a bag the
// target is the player. Past it the move is not sent and the game's "Too far away." shows.
export const DRAG_REACH = 6.5, CHESS_REACH = 12, DRAG_FLOORS = 3;
export const CHESS_TYPES = [428, 439];   // (first, last)
export const TOO_FAR = { pt: "Muito longe.", en: "Too far away.", es: "Demasiado lejos.", zh: "距离太远。" };
export function dragInReach(itemType, from, target) {
  if (!from || !target) return true;   // (no place known yet: the server decides)
  const reach = itemType >= CHESS_TYPES[0] && itemType <= CHESS_TYPES[1] ? CHESS_REACH : DRAG_REACH;
  return Math.hypot(from.x - target.x, from.z - target.z) <= reach && Math.abs(from.y - target.y) < DRAG_FLOORS;
}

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
