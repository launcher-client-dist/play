// Moving items with taps on a touch screen (no DOM: the rules; ui/inventory.js and ui/itemsheet.js draw and send).
// - Tap to pick, tap to place: a tap on an item holds it (highlighted, with a hint line); the next tap on a slot, a
//   container window, one of its cells or the bag button moves it there, the same move a drag sends. A tap on the held
//   item again lets go (two taps on it in quick succession still use it, as the double tap always did); a tap off the
//   windows lets go. A tap on another item while one is held holds that one instead, unless that item is a place the
//   held one can go, as a drag onto it would: a worn slot the held item fits (a swap), the worn backpack (into it), a
//   stack of the same kind (they join), a bag (into it).
// - The long press sheet's moves: Equip (an item that can be worn, not worn yet), Move to backpack (an item not in the
//   backpack already), Drop (to the ground at the feet).
// - A stack of more than one asks how many (-, +, All, OK), starting with all of it.
// A mouse keeps its drag exactly as before: none of this runs for it.
import { SLOT_BACKPACK, groundSpot } from "../world/items.js";

export const TAP_WORDS = {
  pt: { hint: "Toque onde colocar", cancel: "Cancelar", equip: "Equipar", toBackpack: "Para a mochila", drop: "Largar no chão",
    howMany: "Quantos?", all: "Tudo", ok: "OK" },
  en: { hint: "Tap where it goes", cancel: "Cancel", equip: "Equip", toBackpack: "Move to backpack", drop: "Drop",
    howMany: "How many?", all: "All", ok: "OK" },
  es: { hint: "Toca dónde va", cancel: "Cancelar", equip: "Equipar", toBackpack: "A la mochila", drop: "Soltar en el suelo",
    howMany: "¿Cuántos?", all: "Todo", ok: "OK" },
  zh: { hint: "点击放置的位置", cancel: "取消", equip: "装备", toBackpack: "放入背包", drop: "丢在地上",
    howMany: "数量？", all: "全部", ok: "确定" },
};

// taps move items only for a finger on a touch device (a mouse, or a finger on a page with a mouse as its main
// pointer, keeps what it did)
export const tapMoves = (pointerType, touch) => !!touch && pointerType === "touch";

const info = (table, type) => table?.[String(type)] || null;
const stackable = (table, type) => (info(table, type)?.stack ?? 1) > 1;
const isBag = (table, type) => (info(table, type)?.bag ?? 0) > 0;
// the slots an item can be worn in (the items table's)
export const wornIn = (table, type) => info(table, type)?.slots || [];

// the amount a picker keeps in range (1..count)
export const clampCount = (n, count) => Math.max(1, Math.min(Math.max(1, count | 0), Math.round(Number(n)) || 1));
// the picker's buttons: -, +, All
export const stepCount = (n, step, count) => clampCount(n + step, count);
// whether a move of this stack asks how many first
export const asksCount = (item) => (item?.count ?? 1) > 1;

// a tap on an item: what it does, given what is held (held: {item, at, since} or null)
//   {act: "hold"}             hold this item (nothing held, or the tapped one is no place for the held one)
//   {act: "use"}              the held item tapped again quickly: the double tap's use
//   {act: "letgo"}            the held item tapped again
//   {act: "move", to}         the held item goes onto the tapped one's place
export function tapOnItem(held, at, item, table, now, doubleMs) {
  if (!held) return { act: "hold" };
  if (held.item.itemId === item.itemId) return now - held.since < doubleMs ? { act: "use" } : { act: "letgo" };
  const type = held.item.itemType;
  if (at.kind === "slot") {
    if (at.slot === SLOT_BACKPACK && isBag(table, item.itemType)) return { act: "move", to: { kind: "slot", slot: at.slot } };   // (into the worn bag)
    if (wornIn(table, type).includes(at.slot)) return { act: "move", to: { kind: "slot", slot: at.slot } };   // (a swap)
    return { act: "hold" };
  }
  if (at.kind === "window") {
    const joins = item.itemType === type && stackable(table, type);
    if (joins || isBag(table, item.itemType)) return { act: "move", to: { kind: "window", index: at.index, slot: at.slot } };
    return { act: "hold" };
  }
  return { act: "hold" };
}

// a tap on a place with no item, while an item is held (place: {kind: "slot", slot} an empty equipment slot;
// {kind: "window", index, slot} a window or one of its cells; {kind: "bag"} the bag button; null: off the windows)
//   {act: "move", to} | {act: "letgo"} | {act: "none"} (nothing held)
export function tapOnPlace(held, place) {
  if (!held) return { act: "none" };
  if (!place) return { act: "letgo" };
  if (place.kind === "bag") return { act: "move", to: { kind: "slot", slot: SLOT_BACKPACK } };   // (onto the worn backpack: into it)
  return { act: "move", to: place };
}

// where Equip puts an item: a free slot it can be worn in, else the first it can be worn in (the server swaps), never the
// backpack slot when a backpack is worn (a move onto it goes into that bag); null: it cannot be worn
export function equipSlot(type, table, worn) {
  const slots = wornIn(table, type);
  const free = slots.find((s) => !worn.has(s));
  if (free != null) return free;
  return slots.find((s) => s !== SLOT_BACKPACK) ?? null;
}

// the long press sheet's moves for an item, in order: ["equip", "toBackpack", "drop"] as they apply
//   worn: Map slot -> item (the equipment); windows: Map index -> window ({containerId}); quick: the sheet already offers
//   the quick move to the bag (the depot open, the item in it)
export function sheetMoves(item, at, { table, worn, windows, quick = false }) {
  const out = [];
  if (at.kind !== "slot" && equipSlot(item.itemType, table, worn) != null) out.push("equip");
  const bag = worn.get(SLOT_BACKPACK);
  const inBag = at.kind === "window" && windows.get(at.index)?.containerId === bag?.itemId;
  if (bag && bag.itemId !== item.itemId && !inBag && !quick) out.push("toBackpack");
  if (at.kind !== "ground") out.push("drop");
  return out;
}

// Where the held item's line ("Tap where it goes", Cancel) stands: a small box of `size` {w, h} on a `screen` {w, h},
// never over a place the item can go (`hard`: the equipment, the bags' windows, their buttons), over as little as it can
// of the other controls (`soft`: the sticks, the bars, the buttons), and as near a lower corner of the screen as that
// allows (a thumb reaches its Cancel). Rects are {x, y, w, h} in CSS px. -> {x, y} (the box's corner)
export function promptSpot(size, screen, hard = [], soft = [], { step = 8, margin = 6 } = {}) {
  const area = (x, y, r) => Math.max(0, Math.min(x + size.w, r.x + r.w) - Math.max(x, r.x)) * Math.max(0, Math.min(y + size.h, r.y + r.h) - Math.max(y, r.y));
  const maxX = Math.max(margin, screen.w - size.w - margin), maxY = Math.max(margin, screen.h - size.h - margin);
  let best = null;
  for (let y = margin; ; y = Math.min(y + step, maxY)) {
    for (let x = margin; ; x = Math.min(x + step, maxX)) {
      let cost = 0;
      for (const r of hard) cost += area(x, y, r) * 1000;
      for (const r of soft) cost += area(x, y, r) * 10;
      // (how far from the nearer lower corner: where a thumb is)
      const cx = x + size.w / 2, cy = y + size.h / 2;
      cost += Math.hypot(Math.min(cx, screen.w - cx), screen.h - cy);
      if (!best || cost < best.cost) best = { x, y, cost };
      if (x >= maxX) break;
    }
    if (y >= maxY) break;
  }
  return { x: best.x, y: best.y };
}
// what the line keeps off (selectors in the world's element): the places an item can go, and the other controls
export const PROMPT_HARD = ".equip-win, .inv-window, .bag-button, .inv-button, .item-sheet, .count-pick, .item-pick";
export const PROMPT_SOFT = ".stick, .cam-stick, .potion-slots, .attack-button, .turn-buttons, .hotbar, .hud-me, .hud-mapbox, .hud-target, .dock, .chat, .lootbag-button, .boss-bar, .battle-panel";

// the ground cell at the character's feet, named as a drop on the ground names it (the cell's top, a whole number:
// world/items.js groundSpot); pos: the character's standing position; cellAt: the walk grid's cell (or none)
export const feetOf = (pos, cellAt = null) => (pos ? { kind: "ground", pos: groundSpot(cellAt, pos.x, pos.y, pos.z) } : null);
