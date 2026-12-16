// An NPC's trade window (world/shop.js has the rules), as the desktop draws it: opened when the NPC's dialog reaches a
// trade node (ui/talk.js's onTrade). Two grids of eight cells, "You" and the NPC. What we put in "You" decides what the
// NPC shows: with gold there, its goods, each with its price (a click picks one: its frame lights; Offer Trade buys it);
// with only our items there, the gold it pays for them (Offer Trade sells them). The button over "You" moves all our
// gold in (or back); the small pictures over the NPC's grid are the kinds of item it trades. An item goes into "You"
// from a bag by a drag, Shift + click or a tap (ui/inventory.js asks `add`, as for a trade between players); a click on
// one of ours in "You" takes it back. A Buy or a Sell is one request, laid out as the desktop's; the server moves the
// items and gold and answers NpcDialogReply (0: done; else a refusal: the NPC says its own line for it, as on the
// desktop (not enough gold, no room, not enough capacity, or its "I cannot do that"), in the chat and over its head
// (ui/talk.js's trade hooks); the window's status line, always in view under the button, repeats it, and the offer
// goes back, as the desktop's window empties). Closes with the talk.
import { prices, forSale, buyRequest, sellRequest, goldRows, goldHeld, GOLD, SHOP_ERROR, isTrader, paidFor, refusalLine, npcShopOf, npcShopTable } from "../world/shop.js";
import { NPC_STATE } from "../net/dialogrecs.js";
import { countText } from "../world/items.js";
import { GameClock } from "../net/clockrec.js";

import { wordsFor } from "./words.js";
export const SHOP_CELLS = 8;
// the window's words: the desktop's own (its text tables: UIOfferTrade, UIShiftLeftClick, TradeGoldInfo, TradeBarAmount, "You"); the
// refusals' fallbacks and the touch hint are the page's
export const WORDS = {
  pt: { you: "Você", bar: "{0}x {1} por {2} de ouro.", offer: "Oferecer Troca", hint: "[shift + clique esquerdo para mover rapidamente]", touchHint: "Toque num item da mochila para oferecê-lo",
    quickGold: "Mover Ouro Rapidamente", close: "Fechar", gold: "Ouro", done: "Feito.", amount: "Quantidade",
    errors: { gold: "Ouro insuficiente.", room: "Sem espaço na mochila.", weight: "Peso demais.",
      dontSell: "Não vende isso.", dontBuy: "Não compra isso.", price: "O preço mudou.", amount: "Acabou o estoque.", item: "Item não encontrado." } },
  en: { you: "You", bar: "{0}x {1} for {2} gold.", offer: "Offer Trade", hint: "[shift left-click to quick move]", touchHint: "Tap an item in your bag to offer it",
    quickGold: "Quick Move Gold", close: "Close", gold: "Gold", done: "Done.", amount: "Amount",
    errors: { gold: "Not enough gold.", room: "No room in the bag.", weight: "Too heavy.",
      dontSell: "Not sold here.", dontBuy: "Not bought here.", price: "The price changed.", amount: "Out of stock.", item: "Item not found." } },
  es: { you: "Tú", bar: "{0}x {1} por {2} de oro.", offer: "Ofrecer Trato", hint: "[shift + clic izquierdo para mover rápido]", touchHint: "Toca un objeto de la mochila para ofrecerlo",
    quickGold: "Mover Oro Rápido", close: "Cerrar", gold: "Oro", done: "Listo.", amount: "Cantidad",
    errors: { gold: "Oro insuficiente.", room: "No hay espacio en la mochila.", weight: "Demasiado peso.",
      dontSell: "No vende eso.", dontBuy: "No compra eso.", price: "El precio cambió.", amount: "Se agotaron las existencias.", item: "Objeto no encontrado." } },
  zh: { you: "你", bar: "{0}个{1}，{2}金币。", offer: "提出交易", hint: "[Shift + 鼠标左键快速移动]", touchHint: "点击背包中的物品来出售",
    quickGold: "快速移动金币", close: "关闭", gold: "金币", done: "完成。", amount: "数量",
    errors: { gold: "金币不足。", room: "背包没有空间。", weight: "太重了。",
      dontSell: "这里不卖这个。", dontBuy: "这里不收这个。", price: "价格已变动。", amount: "已售罄。", item: "未找到该物品。" } },
};

// What the NPC's grid shows for what lies in "You" (no DOM). offered: [{item, count}]; table: prices()'s.
//   gold offered -> its goods: [{itemType, price}] (each one unit, its price under it)
//   only items   -> the gold it pays: [{itemType: GOLD, count}]
//   nothing      -> []
export function npcSide(offered, table) {
  if (offered.some((o) => o.item.itemType === GOLD)) return forSale(table).map((r) => ({ itemType: r.type, price: r.sell, count: 1 }));
  const total = offered.reduce((n, o) => n + paidFor(o.item, table.get(o.item.itemType)?.buy || 0) * o.count, 0);
  return total > 0 ? [{ itemType: GOLD, count: total }] : [];
}

export class ShopWindow {
  // root: the world's element; s: the GameSession; inv: the Inventory (names, icons, the bag); talk: the NpcTalk (its tx,
  // its trade hooks); send(records[])
  // adds(actor): rows to add after a stock NPC's goods ([[item type, {sell, buy, stock}]]: world/shop.js cookShopRows)
  constructor(root, s, inv, talk, { lang = "pt", touch = false, send = (recs) => s.conn.send(recs), adds = () => [] } = {}) {
    this.adds = adds;
    Object.assign(this, { root, s, inv, talk, send, touch });
    this.W = wordsFor(WORDS, lang);
    this.clock = new GameClock(s.world);
    this.el = document.createElement("div");
    this.el.className = "shop-panel";
    this.el.hidden = true;
    root.append(this.el);
    this.npcId = null;
    this.offer = [];            // what lies in "You": [{itemId, at, count}] (the items themselves are read from the bags)
    this.picked = null;         // the NPC's good chosen: {type, amount}
    this.sent = [];             // (the tests read the requests sent)
    this.status = "";
    s.world.on((rec) => {
      if (this.npcId == null) return;
      if (rec.type === "NpcDialogReply" && (rec.state === NPC_STATE.buy || rec.state === NPC_STATE.sell)) this.replied(rec);
      if (["OpenContainer", "CloseContainer", "ContainerAdd", "ContainerRemove", "ContainerUpdate"].includes(rec.type)) this.dirty = true;
      if (rec.type === "NpcShop" && this.ownShop && rec.actorType === this.ownShop) this.restock();
    });
  }

  get open() { return this.npcId != null; }
  // the NPC `npcId` trades: its offers priced by the game's day (the clock's ticks; before the first, day 1)
  // (an NPC of the server's own, the travelling trader: the goods and prices of his last NpcShop, net/npcshoprec.js)
  show(npcId) {
    const n = this.s.world.creatures.get(npcId);
    if (!n) return false;
    const own = isTrader(n.actorType) ? null : npcShopOf(this.s.world, npcId);
    const table = own ? npcShopTable(own, this.inv.items || null) : isTrader(n.actorType) ? prices(n.actorType, this.clock.read() ?? 0) : null;
    if (!table) return false;
    // (the rows the page's own windows add after a stock NPC's goods: Margery's cooking furniture and tools)
    if (!own) for (const [type, p] of this.adds(n.actorType)) if (!table.has(type)) table.set(type, p);
    this.npcId = npcId;
    this.actor = n.actorType;
    this.ownShop = own ? own.actorType : null;
    this.table = table;
    this.offer = []; this.picked = null;
    this.status = "";
    // (the bag: what we sell, and our gold; a phone's bag floats on its own: the equipment stays shut there)
    if (!this.inv.open && !this.inv.floating?.()) this.inv.toggle(true);
    this.inv.openBackpack?.();
    this.dirty = true;
    this.draw();
    return true;
  }
  close() { this.npcId = null; this.ownShop = null; this.offer = []; this.picked = null; this.el.hidden = true; }
  // his goods changed while the window is open (a sale, his stock, his shop closing): the lists anew, the pick let go, as the
  // desktop rebuilds its window; what lies in "You" stays. A shop the item table refuses now: the window closes
  restock() {
    const t = npcShopTable(this.s.world.npcShops.get(this.ownShop), this.inv.items || null);
    if (!t) { this.close(); return; }
    this.table = t;
    this.picked = null;
    this.dirty = true;
  }

  // ---- "You": what we offer
  // the offer as it is now: each entry's item where it lies in the open bags (one gone from them drops out)
  offered() {
    const out = [];
    for (const o of this.offer) {
      let found = null;
      for (const [index, w] of this.s.world.windows) w.items.forEach((it, slot) => { if (it && it.itemId === o.itemId) found = { item: it, at: { kind: "window", index, slot } }; });
      if (found) out.push({ ...found, count: Math.min(o.count, found.item.count ?? 1) });
    }
    return out;
  }
  // an item of ours into "You" (ui/inventory.js: a drag onto the grid, Shift + click, a tap): gold, or what the NPC buys
  add(at, item, count = item.count ?? 1) {
    if (!this.open || at?.kind !== "window") return false;
    const w = this.s.world.windows.get(at.index);
    if (!w || w.itemType === 180 || w.itemType === 280) return false;   // (never from the depot's windows)
    const p = this.table.get(item.itemType);
    if (item.itemType !== GOLD && !(p && p.buy > 0)) { this.status = this.W.errors.dontBuy; this.dirty = true; return false; }
    const old = this.offer.find((o) => o.itemId === item.itemId);
    if (old) old.count = Math.max(1, Math.min(count, item.count ?? 1));
    else if (this.offer.length >= SHOP_CELLS) return false;
    else this.offer.push({ itemId: item.itemId, count: Math.max(1, Math.min(count, item.count ?? 1)) });
    this.changed();
    return true;
  }
  remove(itemId) {
    const n = this.offer.length;
    this.offer = this.offer.filter((o) => o.itemId !== itemId);
    if (this.offer.length !== n) this.changed();
  }
  // the button over "You": all our gold in; pressed with gold already there, it goes back
  quickGold() {
    const mine = this.offered();
    if (mine.some((o) => o.item.itemType === GOLD)) { this.offer = this.offer.filter((o) => !mine.some((m) => m.item.itemId === o.itemId && m.item.itemType === GOLD)); this.changed(); return; }
    for (const g of goldRows(this.s.world.windows)) {
      const w = this.s.world.windows.get(g.at.index);
      if (w && (w.itemType === 180 || w.itemType === 280)) continue;
      if (this.offer.length < SHOP_CELLS && !this.offer.some((o) => o.itemId === g.itemId)) this.offer.push({ itemId: g.itemId, count: g.count });
    }
    this.changed();
  }
  changed() {
    this.status = "";
    if (!this.offered().some((o) => o.item.itemType === GOLD)) this.picked = null;
    if (this.picked) this.picked.amount = Math.min(this.picked.amount, this.most());   // (less gold in "You": no more than it pays for)
    this.talk.trade?.("itemsChanged");
    this.dirty = true;
  }
  // ---- the NPC's side
  theirs() { return npcSide(this.offered(), this.table); }
  // a click on one of its goods: picked (its frame lit); again: let go
  pick(type) {
    this.picked = this.picked?.type === type ? null : { type, amount: 1 };
    this.status = "";
    this.dirty = true;
  }
  // the gold lying in "You"
  goldOffered() { return this.offered().filter((o) => o.item.itemType === GOLD).reduce((n, o) => n + o.count, 0); }
  // the most of the picked good, as the desktop allows: what the gold in "You" pays for, never more than one stack of
  // it, and at least one
  most() {
    if (!this.picked) return 1;
    const stack = Math.max(1, this.inv.items?.[String(this.picked.type)]?.stack || 1), price = this.table.get(this.picked.type)?.sell || 0;
    const pays = price > 0 ? Math.floor(this.goldOffered() / price) : stack;
    const left = this.ownShop ? Math.max(1, this.table.get(this.picked.type)?.stock || 1) : stack;   // (the trader's: no more than he has left)
    return pays < 1 ? 1 : Math.min(stack, pays, left);
  }
  setAmount(n) {
    if (!this.picked) return;
    this.picked.amount = Math.max(1, Math.min(this.most(), n | 0));
    this.dirty = true;
  }
  // Offer Trade: gold offered and a good picked: buy it; only items offered: sell them; gold and nothing picked: the
  // NPC asks which one
  offerTrade() {
    const mine = this.offered(), gold = mine.filter((o) => o.item.itemType === GOLD);
    if (gold.length && this.picked) return this.buy(this.picked.type, this.picked.amount);
    if (gold.length) { const said = this.talk.trade?.("noOffer") || []; this.status = said[0] || ""; this.dirty = true; return null; }
    const items = mine.filter((o) => (this.table.get(o.item.itemType)?.buy || 0) > 0);
    if (!items.length) return null;
    const rec = sellRequest(this.npcId, this.talk._tx(), items.map((o) => ({ itemId: o.item.itemId, itemType: o.item.itemType, count: o.count, price: this.table.get(o.item.itemType).buy, at: o.at })));
    this.sent.push(rec); this.send([rec]);
    this.pending = "sell";
    return rec;
  }

  // a Buy of `amount` of the NPC's row `type`: the gold in "You" offered (none there: all our gold), the row at its price
  buy(type, amount) {
    const p = this.table.get(type);
    if (!p || p.sell <= 0 || amount < 1) return null;
    const mine = this.offered().filter((o) => o.item.itemType === GOLD).map((o) => ({ itemId: o.item.itemId, itemType: GOLD, count: o.count, price: 0, at: o.at }));
    const rec = buyRequest(this.npcId, this.talk._tx(), mine.length ? mine : goldRows(this.s.world.windows), [{ type, amount, price: p.sell }]);
    this.sent.push(rec); this.send([rec]);
    this.pending = "buy";
    return rec;
  }
  // a Sell of `amount` of our item (from a bag window) at the NPC's buy price
  sell(item, at, amount) {
    const p = this.table.get(item.itemType);
    if (!p || p.buy <= 0 || amount < 1) return null;
    const rec = sellRequest(this.npcId, this.talk._tx(), [{ itemId: item.itemId, itemType: item.itemType, count: amount, price: p.buy, at }]);
    this.sent.push(rec); this.send([rec]);
    this.pending = "sell";
    return rec;
  }
  replied(rec) {
    this.lastReply = rec;
    const err = SHOP_ERROR[rec.error];
    if (rec.error === 0) {
      this.status = this.W.done; this.talk.trade?.("accepted");
      if (this.pending === "sell") this.offer = [];   // (the items are sold: "You" empties; after a Buy the gold stays for the next)
    } else {
      const said = this.talk.trade?.("refused", { line: refusalLine(rec.error) }) || [];
      this.status = said[0] || this.W.errors[err] || `${rec.error}`;
      this.offer = []; this.picked = null;   // (the desktop's window empties: the offer goes back)
    }
    this.pending = null;
    this.dirty = true;
  }

  // our items the NPC buys, from the open windows (not the depot's): [{item, at, price, paid}] (`paid`: what the NPC
  // really pays a unit, a fish's rarity counted; the request carries `price`, the base one, as the desktop's does)
  sellable() {
    const out = [];
    for (const [index, w] of [...this.s.world.windows].sort((a, b) => a[0] - b[0])) {
      if (w.itemType === 180 || w.itemType === 280) continue;
      w.items.forEach((item, slot) => {
        const p = this.table.get(item.itemType);
        if (item.itemType !== GOLD && p && p.buy > 0) out.push({ item, at: { kind: "window", index, slot }, price: p.buy, paid: paidFor(item, p.buy) });
      });
    }
    return out;
  }
  // the kinds of item the NPC trades, for the small pictures over its grid: one item type of each name it sells or buys
  kinds() {
    const seen = new Map();
    for (const [type] of this.table) { const row = this.inv.items?.[String(type)]; const k = row?.en || String(type); if (!seen.has(k)) seen.set(k, type); }
    return [...seen.values()].slice(0, 6);
  }

  // each frame: closes with the talk; redraws when something changed
  tick() {
    if (this.npcId != null && this.talk.npcId !== this.npcId) { this.close(); return; }
    if (this.npcId != null && this.dirty) this.draw();
  }

  draw() {
    this.dirty = false;
    const W = this.W, inv = this.inv;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const btn = (label, fn, cls = "") => { const b = el("button", `og-btn og-btn-small ${cls}`, label); b.type = "button"; b.onclick = fn; return b; };
    const name = this.s.world.creatures.get(this.npcId)?.name || "";
    const mine = this.offered(), theirs = this.theirs();
    this.offer = this.offer.filter((o) => mine.some((m) => m.item.itemId === o.itemId));
    const cellOf = (it, { count = null, price = null, picked = false, onclick = null, tipItem = null, tipSale = null, cls = "" } = {}) => {
      const cell = el("div", "trade-cell og-slot");
      if (!it) return cell;
      const item = el("div", `trade-item ${cls}${picked ? " picked" : ""}`);
      item.dataset.type = it.itemType;
      if (it.itemId != null) item.dataset.item = it.itemId;
      item.dataset.name = inv.name(it.itemType);
      item.setAttribute("aria-label", `${item.dataset.name}${price != null ? ` ${price}` : count > 1 ? ` (${count})` : ""}`);
      item.dataset.tip = ""; item._tipItem = tipItem || it; if (tipSale != null) item._tipSale = tipSale;   // (its tooltip: ui/tooltip.js)
      item.append(inv.iconEl(it.itemType, 2, false, count ?? it.count ?? 1));
      if (price != null) { const p = el("span", "trade-count shop-price"); p.append(inv.iconEl(GOLD, 1, false), el("span", "", String(price))); item.append(p); }
      else if (count > 1) item.append(el("span", "trade-count", countText(count)));
      if (onclick) item.onclick = onclick;
      cell.append(item);
      return cell;
    };
    const side = (label, cells, who) => {
      const box = el("div", `trade-side shop-${who}`);
      const title = el("div", "trade-label shop-label");
      title.append(el("span", "og-icon shop-bagicon"), el("span", "", label));
      if (who === "npc") { const x = btn("×", () => this.close(), "shop-x og-x"); x.title = W.close; x.textContent = ""; title.append(x); }
      // (eight cells; an NPC with more goods than that: more rows, the grid scrolls)
      const n = Math.max(SHOP_CELLS, Math.ceil(cells.length / 4) * 4);
      const grid = el("div", `trade-grid shop-grid${n > SHOP_CELLS ? " shop-many" : ""}`);
      if (who === "you") grid.dataset.trade = "mine";   // (a drag from a bag lands here: ui/inventory.js)
      for (let i = 0; i < n; i++) grid.append(cells[i] || cellOf(null));
      box.append(title, grid);
      return box;
    };
    const top = el("div", "shop-top");
    const gold = btn("", () => this.quickGold(), "shop-goldbtn");
    gold.title = W.quickGold; gold.setAttribute("aria-label", W.quickGold);
    gold.append(inv.iconEl(GOLD, 1, false));
    const kinds = el("div", "shop-kinds");
    for (const t of this.kinds()) kinds.append(inv.iconEl(t, 1, false));
    top.append(gold, kinds);
    const sides = el("div", "trade-sides");
    sides.append(
      side(W.you, mine.map((o) => cellOf(o.item, { count: o.count, cls: "shop-mine", onclick: () => this.remove(o.item.itemId) })), "you"),
      side(name, theirs.map((g) => (g.price != null
        ? cellOf({ itemType: g.itemType }, { price: g.price, picked: this.picked?.type === g.itemType, cls: "shop-good", tipItem: { itemType: g.itemType, count: 1 }, tipSale: g.price, onclick: () => this.pick(g.itemType) })
        : cellOf({ itemType: g.itemType, count: g.count }, { count: g.count, cls: "shop-pay", tipItem: { itemType: g.itemType, count: g.count } }))), "npc"));
    // a good picked: the desktop's line under the grids, how many, the good and what they cost together (the gold in "You"
    // is left as it is); in the warning colour when that is more than the gold in "You"
    let line = null;
    if (this.picked) {
      const n = this.picked.amount, total = n * (this.table.get(this.picked.type)?.sell || 0);
      line = el("div", `shop-line${this.goldOffered() < total ? " short" : ""}`, W.bar.replace("{0}", n).replace("{1}", inv.name(this.picked.type)).replace("{2}", total));
    }
    const acts = el("div", "trade-acts shop-acts");
    const stack = this.picked ? Math.max(1, inv.items?.[String(this.picked.type)]?.stack || 1) : 1;
    if (this.picked && stack > 1) {   // a good that stacks: how many (the desktop: typed on the keyboard)
      const amount = el("span", "shop-amount"), n = this.picked.amount;
      amount.setAttribute("aria-label", W.amount);
      amount.append(btn("−", () => this.setAmount(n - 1)), el("span", "shop-n", String(n)), btn("+", () => this.setAmount(n + 1)));
      acts.append(amount);
    }
    acts.append(btn(W.offer, () => this.offerTrade(), "shop-offer"));
    const hint = el("div", "trade-hint shop-hint", this.touch ? W.touchHint : W.hint);
    const foot = el("div", "shop-status", this.status);
    this.el.replaceChildren(...[top, sides, line, acts, hint, foot].filter(Boolean));
    this.el.hidden = false;
  }
}
