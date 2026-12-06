// An NPC's shop window (world/shop.js has the rules): opened when the NPC's dialog reaches a trade node (ui/talk.js's
// onTrade), as the desktop's trade window opens on the NPC's "trade". Two lists: what the NPC sells (its price, an
// amount, Buy) and what it buys from the open bags (its price, an amount, Sell). A Buy or a Sell is one request, laid
// out as the desktop's (the gold stacks offered as "You"); the server moves the items and gold and answers
// NpcDialogReply (0: done; else a refusal: the NPC says its own line for that refusal, as on the desktop (not enough gold,
// no room, not enough capacity, or its "I cannot do that"), in the chat and over its head (ui/talk.js's trade hooks), and
// the window's status line, always in view under the list, repeats it; an NPC with no such line: the page's own words).
// Closes with the talk.
import { prices, forSale, buyRequest, sellRequest, goldRows, goldHeld, GOLD, SHOP_ERROR, isTrader, paidFor, refusalLine } from "../world/shop.js";
import { NPC_STATE } from "../net/dialogrecs.js";
import { GameClock } from "../net/clockrec.js";

import { wordsFor } from "./words.js";
export const WORDS = {
  pt: { buy: "Comprar", sell: "Vender", close: "Fechar", gold: "Ouro", each: "cada", nothing: "Nada para vender aqui.",
    stock: "Estoque", done: "Feito.", errors: { gold: "Ouro insuficiente.", room: "Sem espaço na mochila.", weight: "Peso demais.",
      dontSell: "Não vende isso.", dontBuy: "Não compra isso.", price: "O preço mudou.", amount: "Acabou o estoque.", item: "Item não encontrado." } },
  en: { buy: "Buy", sell: "Sell", close: "Close", gold: "Gold", each: "each", nothing: "Nothing to sell here.",
    stock: "Stock", done: "Done.", errors: { gold: "Not enough gold.", room: "No room in the bag.", weight: "Too heavy.",
      dontSell: "Not sold here.", dontBuy: "Not bought here.", price: "The price changed.", amount: "Out of stock.", item: "Item not found." } },
  es: { buy: "Comprar", sell: "Vender", close: "Cerrar", gold: "Oro", each: "c/u", nothing: "Nada para vender aquí.",
    stock: "Existencias", done: "Listo.", errors: { gold: "Oro insuficiente.", room: "No hay espacio en la mochila.", weight: "Demasiado peso.",
      dontSell: "No vende eso.", dontBuy: "No compra eso.", price: "El precio cambió.", amount: "Se agotaron las existencias.", item: "Objeto no encontrado." } },
};

export class ShopWindow {
  // root: the world's element; s: the GameSession; inv: the Inventory (names, icons, the bag); talk: the NpcTalk (its tx,
  // its trade hooks); send(records[])
  constructor(root, s, inv, talk, { lang = "pt", send = (recs) => s.conn.send(recs) } = {}) {
    Object.assign(this, { root, s, inv, talk, send });
    this.W = wordsFor(WORDS, lang);
    this.clock = new GameClock(s.world);
    this.el = document.createElement("div");
    this.el.className = "shop-panel og-panel";
    this.el.hidden = true;
    root.append(this.el);
    this.npcId = null;
    this.tab = "buy";
    this.amounts = new Map();   // "buy:type" | "sell:itemId" -> amount
    this.sent = [];             // (the tests read the requests sent)
    this.status = "";
    s.world.on((rec) => {
      if (this.npcId == null) return;
      if (rec.type === "NpcDialogReply" && (rec.state === NPC_STATE.buy || rec.state === NPC_STATE.sell)) this.replied(rec);
      if (["OpenContainer", "CloseContainer", "ContainerAdd", "ContainerRemove", "ContainerUpdate"].includes(rec.type)) this.dirty = true;
    });
  }

  get open() { return this.npcId != null; }
  // the NPC `npcId` trades: its offers priced by the game's day (the clock's ticks; before the first, day 1)
  show(npcId) {
    const n = this.s.world.creatures.get(npcId);
    if (!n || !isTrader(n.actorType)) return false;
    this.npcId = npcId;
    this.actor = n.actorType;
    this.table = prices(this.actor, this.clock.read() ?? 0);
    this.tab = "buy";
    this.status = "";
    this.amounts.clear();
    if (!this.inv.open) this.inv.toggle(true);   // (the bag: what we sell, and our gold)
    this.inv.openBackpack?.();
    this.dirty = true;
    this.draw();
    return true;
  }
  close() { this.npcId = null; this.el.hidden = true; }

  // a Buy of `amount` of the NPC's row `type`: our gold stacks offered, the NPC's row at its price
  buy(type, amount) {
    const p = this.table.get(type);
    if (!p || p.sell <= 0 || amount < 1) return null;
    const rec = buyRequest(this.npcId, this.talk._tx(), goldRows(this.s.world.windows), [{ type, amount, price: p.sell }]);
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
    if (rec.error === 0) { this.status = this.W.done; this.talk.trade?.("accepted"); }
    else {
      const said = this.talk.trade?.("refused", { line: refusalLine(rec.error) }) || [];
      this.status = said[0] || this.W.errors[err] || `${rec.error}`;
    }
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
    const head = el("div", "shop-head");
    const name = this.s.world.creatures.get(this.npcId)?.name || "";
    head.append(el("span", "shop-title", name), el("span", "shop-gold", `${W.gold}: ${goldHeld(this.s.world.windows)}`),
      btn("×", () => this.close(), "shop-x"));
    const tabs = el("div", "shop-tabs");
    for (const [k, label] of [["buy", W.buy], ["sell", W.sell]]) tabs.append(btn(label, () => { this.tab = k; this.dirty = true; this.draw(); }, this.tab === k ? "og-btn-gold" : ""));
    const list = el("div", "shop-list");
    const stepper = (key, max) => {
      const box = el("span", "shop-amount");
      const n = Math.min(this.amounts.get(key) || 1, Math.max(1, max));
      const v = el("span", "shop-n", String(n));
      const set = (x) => { this.amounts.set(key, Math.max(1, Math.min(max, x))); this.dirty = true; this.draw(); };
      box.append(btn("−", () => set(n - 1)), v, btn("+", () => set(n + 1)));
      return [box, n];
    };
    if (this.tab === "buy") {
      for (const r of forSale(this.table)) {
        const row = el("div", "shop-row");
        row.dataset.type = r.type;
        row.dataset.tip = ""; row._tipItem = { itemType: r.type, count: 1 };   // (its tooltip, the table's lines: no item behind a row for sale)
        const [amount, n] = stepper(`buy:${r.type}`, 100);
        row.append(inv.iconEl(r.type, 2, false), el("span", "shop-name", inv.name(r.type)), el("span", "shop-price", `${r.sell} ${W.each}`), amount,
          btn(`${W.buy} (${r.sell * n})`, () => this.buy(r.type, n), "og-btn-gold shop-do"));
        list.append(row);
      }
    } else {
      const rows = this.sellable();
      if (!rows.length) list.append(el("div", "shop-empty", W.nothing));
      for (const { item, at, paid } of rows) {
        const row = el("div", "shop-row");
        row.dataset.item = item.itemId;
        row.dataset.tip = ""; row._tipItem = item; row._at = at;   // (its tooltip: ui/tooltip.js)
        const [amount, n] = stepper(`sell:${item.itemId}`, item.count ?? 1);
        row.append(inv.iconEl(item.itemType, 2, false), el("span", "shop-name", `${inv.name(item.itemType)}${item.count > 1 ? ` ×${item.count}` : ""}`),
          el("span", "shop-price", `${paid} ${W.each}`), amount, btn(`${W.sell} (${paid * n})`, () => this.sell(item, at, n), "og-btn-gold shop-do"));
        list.append(row);
      }
    }
    const foot = el("div", "shop-status", this.status);
    this.el.replaceChildren(head, tabs, list, foot);
    this.el.hidden = false;
  }
}
