// A shop of the server's own NPCs (NpcShop 0x4F19, ours: the travelling trader's goods), as the desktop reads it:
//   u8 version (1) | u16 actorType | u8 n (0..8) | n x ( u16 itemType | u32 sellPrice | u32 buyPrice | u16 stock )
// little-endian, exactly 4 + 12 n bytes. The server sends it after the type's NpcDef, again whenever the goods change, and in
// the answer to a Start with the trader, only to a client that said "shop 1" on our own channel after its marks (client.js).
// An item is for sale when its sell price is above 0, bought when its buy price is; n = 0: he sells nothing now. Refused whole,
// as the desktop refuses it: another version, a short or long record, more than 8 goods, a stock actor type (below 332), an item
// 0 or Gold, a price past 2^31 - 1 (an item the item table lacks is refused where the table is known: world/shop.js).
// Importing this file is what makes the page read the record.
import { registerServer } from "./records.js";

export const TAG_NPC_SHOP = 0x4f19;
export const SHOP_LINE = "shop 1";          // said once per login on our own channel: this page reads NpcShop format 1
export const NPC_SHOP_VERSION = 1, NPC_SHOP_MOST = 8, FIRST_OWN_TYPE = 332;
const GOLD = 76, MAX_PRICE = 0x7fffffff;

// -> {type: "NpcShop", actorType, goods: [{itemType, sell, buy, stock}]}; a refused record throws (the page logs it, keeps
// nothing of it)
export function readNpcShop(r) {
  const size = r.left();
  if (size < 4) throw new Error("NpcShop: short");
  const version = r.u8(), actorType = r.u16(), n = r.u8();
  if (version !== NPC_SHOP_VERSION) throw new Error(`NpcShop: version ${version}`);
  if (n > NPC_SHOP_MOST) throw new Error(`NpcShop: ${n} goods`);
  if (size !== 4 + 12 * n) throw new Error(`NpcShop: ${size < 4 + 12 * n ? "short" : "long"} (${size} bytes for ${n} goods)`);
  if (actorType < FIRST_OWN_TYPE) throw new Error(`NpcShop: stock type ${actorType}`);
  const goods = [];
  for (let i = 0; i < n; i++) {
    const itemType = r.u16(), sell = r.u32(), buy = r.u32(), stock = r.u16();
    if (itemType === 0) throw new Error("NpcShop: item 0");
    if (itemType === GOLD) throw new Error("NpcShop: a Gold row");
    if (sell > MAX_PRICE || buy > MAX_PRICE) throw new Error(`NpcShop: price past 2^31 - 1 (item ${itemType})`);
    goods.push({ itemType, sell, buy, stock });
  }
  return { type: "NpcShop", actorType, goods };
}
registerServer(TAG_NPC_SHOP, readNpcShop);
