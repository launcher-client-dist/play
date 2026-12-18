// An NPC shop's rules on the page, no DOM (measured on the desktop client in the sandbox: WEB-TOWN-DEPOT's relay logs).
// The desktop opens the trade window itself (the NPC's "trade" line; no record) and works out the NPC's offers and prices
// from its own actor table: every offer row has a sell price (the NPC sells at), a buy price (it buys at) and a stock; the black market
// NPCs' rows change with the game's day (the clock record's ticks). A deal is one record:
//   NpcDialogRequest(7 Buy | 6 Sell, npc, tx, u16 gold (a Buy: your gold offered; a Sell: the sale's total), u8 n, n x (u32 id, u16 type, u16 amount, u16 price,
//     Position where it lies), [Buy only: u16 the NPC's gold, u8 m, m x (u16 type, u16 amount, u16 price)])
// and the server answers the items and gold moved, then NpcDialogReply(state, error). The gold fields are never checked
// (the server only logs them): the desktop puts its gold stack in "You" and the NPC's total.
import { Writer } from "../net/bytes.js";
import { TAG } from "../net/records.js";
import { NPC_STATE } from "../net/dialogrecs.js";
import { slotPos, windowPos } from "../net/itemrecs.js";
import { SHOPS, FISH_SPECIES } from "./shops.data.js";
import { salePrice } from "./fishing.js";

export const GOLD = 76;
export const TICKS_PER_HOUR = 150000, TICKS_PER_DAY = 3600000;
const BLUE_MAGE = 253, OZRID = 130, TIM = 129, TIM_MOST = 8;
const f32 = Math.fround;

// the shop's errors (NpcDialogReply.error): the server's refusals of a deal
export const SHOP_ERROR = { 3: "referee", 4: "item", 5: "amount", 6: "dontBuy", 7: "dontSell", 8: "price", 11: "weight", 12: "room", 13: "gold", 17: "notEmpty" };
// a refused deal's line: the NPC answers it with one of its own refusal lines, as on the desktop: the second for not
// enough capacity (11), the third for no room (12), the fourth for not enough gold (13), its first ("I cannot do that")
// for every other refusal
export const refusalLine = (error) => ({ 11: 1, 12: 2, 13: 3 })[error] ?? 0;

// `lerp(v, top, t)` in float32, truncated, & 0xFFFF (Tim's prices)
function lerp(v, top, t) {
  const low = f32(0.5 * v), span = f32(f32(top * v) - low);
  return Math.trunc(f32(low + span * t)) & 0xffff;
}
function timOffers(d, chance) {
  const c = d + (10 | (d & 1));
  const q = chance === 0 ? 0.5 : f32(c / f32(chance));
  return Math.trunc(q) === q;
}

// what an NPC offers at game tick `ticks`: Map item type -> {sell, buy, stock} (the server's prices(), row by row)
export function prices(actor, ticks, shops = SHOPS) {
  const rows = shops[actor] || [];
  const day = (Math.floor(ticks / TICKS_PER_DAY) % 30) + 1;
  const hour = Math.floor(ticks / TICKS_PER_HOUR) % 24;
  const d = hour >= 17 ? day : day - 1;
  const out = new Map();
  let timSells = 0;
  for (const [t, a0r, a1r, a2, chance = 0] of rows) {
    if (actor === BLUE_MAGE && (a2 === 0 || day % a2 !== 0)) continue;
    if (actor === OZRID && (a2 === 0 || ((d % a2) + a2) % a2 !== 0)) continue;
    let a0 = a0r, a1 = a1r;
    if (actor === TIM) {
      if (timSells >= TIM_MOST || !timOffers(d, chance)) continue;
      const t01 = Math.min(Math.max(f32(Math.abs(a2 - d) * f32(0.05)), 0), 1);
      a0 = lerp(a0, 2.0, t01); a1 = lerp(a1, 1.5, t01);
      if (a0 > 0) timSells++;
    }
    out.set(t, { sell: a0, buy: a1, stock: a2 });
  }
  return out;
}
export const isTrader = (actor, shops = SHOPS) => !!shops[actor];

// The Cooking furniture and tools on sale, as the desktop adds them: Margery at Basile's market (83) sells the Stove and the
// Larder after her own goods, Margery at the Basile Inn (149) the Cooking Pot, the Steel Pan and the Water Barrel; nobody buys them back.
// [actor, item type, sell]. The prices equal the server's (its cooking stations' sellers): a price the two sides disagree
// on refuses the buy, so a change here is a change there. Shown only while the page draws the Cooking window, the
// server's professions list marks Cooking active (the server sells them only then) and the item table has the item.
export const COOKING_SKILL = 3;
export const COOK_SHOP_ADDS = [[83, 61653, 450], [83, 61654, 400], [149, 61591, 40], [149, 61592, 600], [149, 61674, 300]];
// -> the rows to add to `actor`'s table: [[item type, {sell, buy, stock}]]
export function cookShopRows(actor, { on = false, skills = null, items = null } = {}) {
  if (!on || !skills?.list?.skills?.some((k) => k.skill === COOKING_SKILL && k.active)) return [];
  return COOK_SHOP_ADDS.filter(([a, type]) => a === actor && items && items[String(type)]).map(([, type, sell]) => [type, { sell, buy: 0, stock: 0 }]);
}

// Our items stock NPCs sell always, as the desktop adds them after their own goods (the server's monsters LOOT_ADD rows, sold
// always): Hester (89) and Joan (184) the Traveler's Belt, never bought back; Seymour (49) the Evil Spellbook: Summon Skeleton,
// bought back at 35. [actor, item type, sell, buy, stock]: a price the
// two sides disagree on refuses the buy, so a change here is a change there.
export const ALWAYS_SHOP_ADDS = [[89, 61910, 800, 0, 5], [184, 61910, 800, 0, 5], [49, 62001, 400, 35, 10],
  // NPCs that pay for our items (buy only: no sell price, no stock; the server pays its own price, these rows make the item offerable and show it)
  [56, 61407, 0, 1100, 0],
  [114, 61407, 0, 550, 0], [114, 61417, 0, 400, 0], [114, 61416, 0, 450, 0],
  [51, 61417, 0, 400, 0],
  [298, 61404, 0, 300, 0],
  [229, 61416, 0, 450, 0],
  [120, 61406, 0, 450, 0], [120, 61421, 0, 150, 0],
  [78, 61406, 0, 450, 0],
  [49, 61421, 0, 100, 0]];
// -> the rows to add to `actor`'s table: [[item type, {sell, buy, stock}]]
export function alwaysShopRows(actor, { items = null } = {}) {
  return ALWAYS_SHOP_ADDS.filter(([a, type]) => a === actor && items && items[String(type)]).map(([, type, sell, buy, stock]) => [type, { sell, buy, stock }]);
}

// ---- the server's own NPCs' shops (NpcShop, net/npcshoprec.js: the travelling trader)
// The shop of the NPC `npcId`: the one of its own actor type (a page shown his type of ours), else the one the server
// answered our Start with him by (a page shown him as his body: the World's shopLinks, ui/talk.js); null: none
export function npcShopOf(world, npcId) {
  const c = world.creatures?.get(npcId) || world.unseen?.get(npcId);
  if (!c) return null;
  const own = world.npcShops?.get(c.actorType);
  if (own) return own;
  const linked = world.shopLinks?.get(npcId);
  return linked != null ? world.npcShops?.get(linked) ?? null : null;
}
// An NpcShop answering a Start: how long after the Start it still counts as that NPC's (the server sends it in the same
// batch as its answer)
export const START_LINK_MS = 3000;
// the window's table of a shop: Map item type -> {sell, buy, stock}, as prices() gives a stock NPC's. A good sold out
// (stock 0) is not for sale (still bought when he buys it), as the desktop lists it. `items`: the game's item table, when
// known: a shop with an item it lacks is refused whole (null)
export function npcShopTable(shop, items = null) {
  if (!shop) return null;
  const known = items && Object.keys(items).length > 0;   // (an item table not loaded yet refuses nothing)
  if (known) for (const g of shop.goods) if (!items[String(g.itemType)]) return null;
  return new Map(shop.goods.map((g) => [g.itemType, { sell: g.stock === 0 ? 0 : g.sell, buy: g.buy, stock: g.stock }]));
}
// he buys something (a buy price above 0): the window takes our items for a Sell only then
export const buysAny = (table) => [...(table?.values() || [])].some((p) => p.buy > 0);
// what an NPC really pays a unit of `item` bought at `buy`: a fish (a species of fishing) by its rarity, round half up of
// the price times the rarity's multiplier; anything else its price
const FISH = new Set(FISH_SPECIES);
export const paidFor = (item, buy) => (FISH.has(item.itemType) ? salePrice(buy, item.rarity || 0) : buy);
// the NPC's offers to buy from (sell > 0), in its order, and what it buys from us (buy > 0)
export const forSale = (table) => [...table].filter(([, p]) => p.sell > 0).map(([type, p]) => ({ type, ...p }));
export const buysType = (table, type) => (table.get(type)?.buy || 0);

const where = (at) => (at.kind === "slot" ? slotPos(at.slot) : at.kind === "window" ? windowPos(at.index, at.slot) : at.pos);

// a Buy: `offered` your rows put in the window ([{itemId, itemType, count, price, at}]: the gold stacks, price 0),
// `wanted` the NPC's rows ([{type, amount, price}])
export function buyRequest(npcId, tx, offered, wanted) {
  const w = new Writer().u8(NPC_STATE.buy).u32(npcId).i64(BigInt(tx));
  const gold = offered.filter((o) => o.itemType === GOLD).reduce((n, o) => n + o.count, 0);
  w.u16(Math.min(gold, 0xffff)).u8(offered.length);
  for (const o of offered) w.u32(o.itemId).u16(o.itemType).u16(o.count).u16(o.price ?? 0).pos(where(o.at));
  const total = wanted.reduce((n, r) => n + r.amount * r.price, 0);
  w.u16(Math.min(total, 0xffff)).u8(wanted.length);
  for (const r of wanted) w.u16(r.type).u16(r.amount).u16(r.price);
  return [TAG.NPC_DIALOG, w.done()];
}
// a Sell: your rows with the NPC's buy price each ([{itemId, itemType, count, price, at}]); the first gold field is the
// sale's total, as the desktop sends it (measured: 3 eggplants at 4 -> 12)
export function sellRequest(npcId, tx, offered) {
  const w = new Writer().u8(NPC_STATE.sell).u32(npcId).i64(BigInt(tx));
  const total = offered.filter((o) => o.itemType !== GOLD).reduce((n, o) => n + o.count * (o.price ?? 0), 0);
  w.u16(Math.min(total, 0xffff)).u8(offered.length);
  for (const o of offered) w.u32(o.itemId).u16(o.itemType).u16(o.count).u16(o.price ?? 0).pos(where(o.at));
  return [TAG.NPC_DIALOG, w.done()];
}

// the gold stacks a buy offers (the desktop's: the gold put in "You"), from the open bag windows: [{itemId, ..., at}]
export function goldRows(windows) {
  const out = [];
  for (const [index, w] of [...windows].sort((a, b) => a[0] - b[0])) {
    w.items.forEach((it, slot) => { if (it.itemType === GOLD) out.push({ itemId: it.itemId, itemType: GOLD, count: it.count, price: 0, at: { kind: "window", index, slot } }); });
  }
  return out;
}
export const goldHeld = (windows) => goldRows(windows).reduce((n, r) => n + r.count, 0);
