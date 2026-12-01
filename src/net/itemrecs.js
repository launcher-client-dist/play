// The items' records, byte for byte as the
// server's codec writes and reads them: the equipment slots (UpdateInventory), the container windows (OpenContainer,
// CloseContainer, UpdateContainer's Add / Remove / Update), a creature's outfit (CreatureOutfit: the hands, the
// colours), and the player's requests: use an item (RightClickItem), the nine moves, close a window, its parent bag.
import { Reader, Writer } from "./bytes.js";
import { TAG, registerServer, readOutfit } from "./records.js";

// An item entry's flag bits differ by record: INV in UpdateInventory and UpdateContainer, OPEN in OpenContainer.
export const INV_BITS = { rarity: 0x02, enchant: 0x10, count: 0x04 };
export const OPEN_BITS = { rarity: 0x01, enchant: 0x04, count: 0x02 };

// ContainerEntry: u32 id, u8 flags, u16 itemType, [rarity u8], [enchant u8], [count u16] (an absent count is 1)
function entry(r, bits, id = r.u32()) {
  const flags = r.u8();
  if (flags & ~(bits.rarity | bits.enchant | bits.count)) throw new Error(`item entry: flags ${flags}`);
  const itemType = r.u16();
  const rarity = flags & bits.rarity ? r.u8() : 0;
  const enchant = flags & bits.enchant ? r.u8() : 0;
  const count = flags & bits.count ? r.u16() : 1;
  return { itemId: id, itemType, count, rarity, enchant };
}

// UpdateInventory (42): u8 slot - 1, u32 id; an id of 0 empties the slot (and ends the record); else the entry's tail
function updateInventory(r) {
  const slot = r.u8() + 1, id = r.u32();
  if (id === 0) return { type: "UpdateInventory", slot, itemId: 0, itemType: 0, count: 1, rarity: 0, enchant: 0 };
  return { type: "UpdateInventory", slot, ...entry(r, INV_BITS, id) };
}
// OpenContainer (35): u32 containerId, u8 flags (0x01 a child container, 0x02 lies on the map), u16 itemType,
// u8 windowIndex, u8 n, n entries (OPEN bits)
function openContainer(r) {
  const containerId = r.u32(), flags = r.u8(), itemType = r.u16(), index = r.u8(), n = r.u8();
  const contents = [];
  for (let i = 0; i < n; i++) contents.push(entry(r, OPEN_BITS));
  return { type: "OpenContainer", containerId, itemType, index, contents, flags };
}
// CloseContainer (36, both ways): u8 windowIndex
const closeContainer = (r) => ({ type: "CloseContainer", index: r.u8() });
// UpdateContainer (39): u8 kind (0 Add: u8 window, an entry, put at slot 0; 1 Remove: u8 window, u8 slot; 2 Update:
// u8 window, u8 slot, the entry as it is now)
function updateContainer(r) {
  const kind = r.u8(), index = r.u8();
  if (kind === 0) return { type: "ContainerAdd", index, item: entry(r, INV_BITS) };
  if (kind === 1) return { type: "ContainerRemove", index, slot: r.u8() };
  if (kind === 2) { const slot = r.u8(); return { type: "ContainerUpdate", index, slot, item: entry(r, INV_BITS) }; }
  throw new Error(`UpdateContainer kind ${kind}`);
}
// CreatureOutfit (15): u32 id (plain), the Outfit block (actor type, variant, hands, flags, the colours)
function creatureOutfit(r) {
  const entityId = r.u32();
  return { type: "CreatureOutfit", entityId, outfit: readOutfit(r) };
}

registerServer(TAG.UPDATE_INVENTORY, updateInventory);
registerServer(TAG.OPEN_CONTAINER, openContainer);
registerServer(TAG.CLOSE_CONTAINER, closeContainer);
registerServer(TAG.UPDATE_CONTAINER, updateContainer);
registerServer(TAG.CREATURE_OUTFIT, creatureOutfit);

// ---- positions: an equipment slot and a window slot travel as positions with x = 2^31 (ogsdk act.slot_pos,
// window_pos; on the wire x, z, y: (2^31, slot, 0) and (2^31, window | 0x40, slot))
export const SLOT_X = 2 ** 31;
export const slotPos = (slot) => ({ x: SLOT_X, y: 0, z: slot });
export const windowPos = (index, slot = 255) => ({ x: SLOT_X, y: slot, z: index | 0x40 });
export const QUEST_NONE = 0xffff;   // RightClickItem's tag for a bag (no quest prop)

// ---- the player's requests
// RightClickItem (31): u32 id, u16 itemType, u8 windowIndex (where a container it opens goes), u16 tag, P position
export const rightClickItem = (id, itemType, index, tag, pos) =>
  [TAG.RIGHT_CLICK_ITEM, new Writer().u32(id).u16(itemType).u8(index).u16(tag).pos(pos).done()];
// the moves: P from (or u8 slot), u32 id, u16 count, P to (or u8 slot)
const pp = (tag) => (from, id, count, to) => [tag, new Writer().pos(from).u32(id).u16(count).pos(to).done()];
const ps = (tag) => (from, id, count, slot) => [tag, new Writer().pos(from).u32(id).u16(count).u8(slot).done()];
const sp = (tag) => (slot, id, count, to) => [tag, new Writer().u8(slot).u32(id).u16(count).pos(to).done()];
export const moveMapToMap = pp(TAG.MOVE_MAP_TO_MAP);
export const moveMapToInventory = ps(TAG.MOVE_MAP_TO_INVENTORY);
export const moveMapToContainer = pp(TAG.MOVE_MAP_TO_CONTAINER);
export const moveInventoryToMap = sp(TAG.MOVE_INVENTORY_TO_MAP);
export const moveInventoryToInventory = (from, id, count, to) =>
  [TAG.MOVE_INVENTORY_TO_INVENTORY, new Writer().u8(from).u32(id).u16(count).u8(to).done()];
export const moveInventoryToContainer = sp(TAG.MOVE_INVENTORY_TO_CONTAINER);
export const moveContainerToMap = pp(TAG.MOVE_CONTAINER_TO_MAP);
export const moveContainerToInventory = ps(TAG.MOVE_CONTAINER_TO_INVENTORY);
export const moveContainerToContainer = pp(TAG.MOVE_CONTAINER_TO_CONTAINER);
export const closeContainerRequest = (index) => [TAG.CLOSE_CONTAINER, new Writer().u8(index).done()];
export const upClickContainer = (index) => [TAG.UP_CLICK_CONTAINER, new Writer().u8(index).done()];
// LootContainer (38, Loot All): u8 windowIndex, u8 blackCount, u8 whiteCount, then the black entries and the white
// entries, each u16 itemType, u8 rarityFlags (a set bit: a rarity the entry leaves out)
export function lootContainerRequest(index, black = [], white = []) {
  const w = new Writer().u8(index).u8(black.length).u8(white.length);
  for (const [type, flags] of [...black, ...white]) w.u16(type).u8(flags & 31);
  return [TAG.LOOT_CONTAINER, w.done()];
}

// ---- the item options, books and move up (as the desktop sends them)
export const TAG_ITEM_TEXT = 33, TAG_ROTATE_ITEM = 74, TAG_MOVE_ITEM_UP = 81;
const BIT31 = 0x80000000;
// ItemText (33, server -> client: a book or a sign opened): P position, S text, u16 itemType, u32 id (bit 31: the use came
// from a hotkey, not part of the id)
function itemText(r) {
  const pos = r.pos(), text = r.pstr(), itemType = r.u16(), raw = r.u32();
  return { type: "ItemText", itemId: raw & 0x7fffffff, itemType, text, pos, fromHotkey: (raw & BIT31) !== 0 };
}
registerServer(TAG_ITEM_TEXT, itemText);
// ItemTextRequest (33): u32 id, u16 itemType, S text (a book's Done)
export const itemTextRequest = (id, itemType, text) => [TAG_ITEM_TEXT, new Writer().u32(id).u16(itemType).pstr(text).done()];
// RotateItem (74): u32 id with bit 31 set for a turn to the right, P the item's place on the map
export const rotateItemRequest = (id, right, pos) =>
  [TAG_ROTATE_ITEM, new Writer().u32(right ? (id | BIT31) >>> 0 : id & 0x7fffffff).pos(pos).done()];
// MoveItemUp (81): P where the item lies (its window cell), u32 id
export const moveItemUpRequest = (pos, id) => [TAG_MOVE_ITEM_UP, new Writer().pos(pos).u32(id).done()];

export { Reader };
