// The trade between two players (world/social.js keeps it): the window the desktop shows, "You" and the partner, eight
// cells each, Offer Trade and Cancel, its X, and the desktop's line about Shift + click under them (a touch screen: the
// page's own line about dragging). An item goes in from the bag by a drag onto "You", Shift + click, or a tap
// on a touch screen (ui/inventory.js asks `add`); a right click (a tap) on one of ours in "You" takes it out. Offer Trade
// accepts the offers as they are (any change clears both acceptances, the server's rule); Cancel takes our acceptance
// back (the window stays: the desktop's); the X ends the trade. The bytes are the desktop's (WEB-TOWN-MENU's logs).
import { tradeAddItem, tradeRemoveItem, tradeAccept, closeTrade, MSG } from "../net/socialrecs.js";
import { slotPos, windowPos } from "../net/itemrecs.js";
import { countText } from "../world/items.js";

import { wordsFor } from "./words.js";
import { itemOptWords } from "../world/itemopts.js";
import { closeX } from "./closex.js";
import { runePips } from "./runepips.js";
export const TRADE_CELLS = 8;
export const WORDS = {
  pt: { you: "Você", offer: "Oferecer", cancel: "Cancelar", close: "Fechar", accepted: "aceitou", hint: "Arraste itens da mochila para cá",
    done: "Troca feita.", cancelled: "Troca cancelada.", failed: "A troca falhou." },
  en: { you: "You", offer: "Offer trade", cancel: "Cancel", close: "Close", accepted: "accepted", hint: "Drag items from the bag here",
    done: "Trade done.", cancelled: "Trade cancelled.", failed: "The trade failed." },
  es: { you: "Tú", offer: "Ofrecer", cancel: "Cancelar", close: "Cerrar", accepted: "aceptó", hint: "Arrastra objetos de la mochila aquí",
    done: "Comercio hecho.", cancelled: "Comercio cancelado.", failed: "El comercio falló." },
  zh: { you: "你", offer: "发起交易", cancel: "取消", close: "关闭", accepted: "已接受", hint: "把背包里的物品拖到这里",
    done: "交易完成。", cancelled: "交易已取消。", failed: "交易失败。" },
};
// where an item lies, as TradeAddItem carries it (the moves' positions: a window's slot, an equipment slot)
export const posOf = (at) => (at.kind === "slot" ? slotPos(at.slot) : windowPos(at.index, at.slot ?? 255));

export class TradeWindow {
  // root: the world's element; s: the GameSession; social: world/social.js's; inv: the Inventory (icons, names)
  constructor(root, s, social, inv, { lang = "pt", touch = false, send = (recs) => s.conn.send(recs), say = () => {} } = {}) {
    Object.assign(this, { root, s, social, inv, send, say, touch });
    this.W = wordsFor(WORDS, lang);
    this.shiftLine = itemOptWords(lang).UIShiftLeftClick;   // (the desktop's line under the buttons: a mouse's Shift + click)
    this.sent = [];
    this.el = document.createElement("div");
    this.el.className = "trade-panel og-panel";
    this.el.hidden = true;
    root.append(this.el);
    s?.world?.on?.((rec) => { if (rec.type === "ItemRunes") this.dirty = true; });   // (a second rune came or went)
    social.on((rec) => {
      this.dirty = true;
      if (rec.type === "Message") {
        const t = rec.kind === MSG.tradeDone ? this.W.done : rec.kind === MSG.tradeCancelled ? this.W.cancelled : rec.kind === MSG.tradeFailed ? this.W.failed : null;
        if (t) this.say(t);
      }
    });
  }
  get open() { return !!this.social.trade; }
  do(rec) { this.sent.push(rec); this.send([rec]); }
  // our item into the offer (the whole stack, or `count`)
  add(at, item, count = item.count ?? 1) {
    if (!this.open) return false;
    this.do(tradeAddItem(item.itemId, count, posOf(at)));
    return true;
  }
  remove(itemId) { if (this.open) this.do(tradeRemoveItem(itemId)); }
  accept(yes) { if (this.open) this.do(tradeAccept(yes)); }
  close() { if (this.open) this.do(closeTrade()); }

  tick() { if (this.dirty) this.draw(); }
  draw() {
    this.dirty = false;
    const t = this.social.trade;
    this.root.classList.toggle("trade-open", !!t);   // (a phone shows the bag alone beside the trade: style.css)
    if (!t) { this.el.hidden = true; return; }
    const W = this.W;
    const name = this.s.world.creatures.get(t.partner)?.name || "?";
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const btn = (label, fn, cls = "") => { const b = el("button", `og-btn og-btn-small ${cls}`, label); b.type = "button"; b.onclick = fn; return b; };
    const side = (label, list, mine, ok) => {
      const box = el("div", `trade-side${ok ? " ok" : ""}`);
      box.append(el("div", "trade-label", ok ? `${label} ✓ ${W.accepted}` : label));
      const grid = el("div", "trade-grid og-well");
      if (mine) grid.dataset.trade = "mine";
      for (let i = 0; i < TRADE_CELLS; i++) {
        const cell = el("div", "trade-cell og-slot");
        const it = list[i];
        if (it) {
          const item = el("div", "trade-item");
          item.dataset.item = it.itemId; item.dataset.type = it.itemType;
          item.dataset.name = `${this.inv.name(it.itemType)}${it.count > 1 ? ` (${it.count})` : ""}`;
          item.setAttribute("aria-label", item.dataset.name);
          item.dataset.tip = ""; item._tipItem = it;   // (its tooltip: ui/tooltip.js)
          item.append(this.inv.iconEl(it.itemType, 2, false, it.count ?? 1));
          const pips = runePips(this.inv.runesOf ? this.inv.runesOf(it) : []);   // (its runes: ui/runepips.js)
          if (pips) item.append(pips);
          if (it.count > 1) item.append(el("span", "trade-count", countText(it.count)));
          if (mine) {   // a right click, or a tap: back out of the offer
            item.oncontextmenu = (ev) => { ev.preventDefault(); this.remove(it.itemId); };
            item.onclick = (ev) => { if (ev.pointerType === "touch" || document.documentElement.classList.contains("touch")) this.remove(it.itemId); };
          }
          cell.append(item);
        }
        grid.append(cell);
      }
      box.append(grid);
      return box;
    };
    const head = el("div", "trade-head");
    head.append(el("span", "trade-title", name), closeX(() => this.close(), { cls: "trade-x" }));
    const sides = el("div", "trade-sides");
    sides.append(side(W.you, t.mine, true, t.accepted), side(name, t.theirs, false, t.partnerAccepted));
    const acts = el("div", "trade-acts");
    acts.append(t.accepted ? btn(W.cancel, () => this.accept(false), "trade-cancel") : btn(W.offer, () => this.accept(true), "og-btn-gold trade-offer"));
    const hint = el("div", "trade-hint", this.touch ? W.hint : this.shiftLine);
    this.el.replaceChildren(head, sides, acts, hint);
    this.el.hidden = false;
  }
}
