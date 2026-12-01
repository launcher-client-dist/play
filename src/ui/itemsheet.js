// An item's sheet (a touch screen's long press, or a tap with no depot open): the item's name and count (a phone shows
// no tooltip), the amount to move when it is a stack (the desktop's split: there it is typed while dragging), and what
// to do with it: Use, the quick move to the other side when the depot is open, or "Choose where" (the next tap on a
// slot, a window or the ground puts that amount there); an item lying on the map within reach (a tap on it) has its
// sheet too, with the desktop's rotate rows for a piece of furniture. The moves are the inventory's (ui/inventory.js);
// this only asks.
import { quickTarget } from "../world/depot.js";

import { wordsFor } from "./words.js";
export const TOUCH_HOLD_MS = 450;   // a finger held this long on an item: its sheet
export const DOUBLE_TAP_MS = 300;   // two taps on the same item within this: use it

export const WORDS = {
  pt: { use: "Usar", toDepot: "Para o depósito", toBag: "Para a mochila", where: "Escolher onde", close: "Fechar",
    all: "Tudo", half: "Metade", one: "1", pick: "Toque onde colocar", cancel: "Cancelar", amount: "Quantidade" },
  en: { use: "Use", toDepot: "To the depot", toBag: "To the bag", where: "Choose where", close: "Close",
    all: "All", half: "Half", one: "1", pick: "Tap where to put it", cancel: "Cancel", amount: "Amount" },
  es: { use: "Usar", toDepot: "Al depósito", toBag: "A la mochila", where: "Elegir dónde", close: "Cerrar",
    all: "Todo", half: "Mitad", one: "1", pick: "Toca dónde ponerlo", cancel: "Cancelar", amount: "Cantidad" },
};

// the amount a sheet starts with and keeps in range (1..count)
export const clampAmount = (n, count) => Math.max(1, Math.min(count, Math.round(Number(n)) || 1));

export class ItemSheet {
  constructor(root, inv, { lang = "pt" } = {}) {
    this.inv = inv;
    this.W = wordsFor(WORDS, lang);
    this.el = document.createElement("div");
    this.el.className = "item-sheet og-panel";
    this.el.hidden = true;
    root.append(this.el);
    this.banner = document.createElement("div");
    this.banner.className = "item-pick og-panel";
    this.banner.hidden = true;
    root.append(this.banner);
    this.target = null;   // {item, at, amount}: the next tap places it
    // while choosing where: the next press anywhere is the place (not a walk, not a drag)
    addEventListener("pointerdown", (ev) => this.pickAt(ev), true);
  }

  show(item, at) {
    this.close();
    this.item = item; this.at = at;
    const count = item.count ?? 1;
    this.amount = count;
    const W = this.W, inv = this.inv;
    const b = (label, fn, cls = "") => { const x = document.createElement("button"); x.type = "button"; x.className = `og-btn og-btn-small ${cls}`; x.textContent = label; x.onclick = fn; return x; };
    const head = document.createElement("div");
    head.className = "item-sheet-head";
    const name = document.createElement("span");
    name.className = "item-sheet-name";
    name.textContent = `${inv.name(item.itemType)}${count > 1 ? ` ×${count}` : ""}`;
    head.append(inv.iconEl(item.itemType, 2, false), name);
    const rows = [head];
    // what the item is (a phone has no tooltip): the tooltip's lines, the server's look filling them in (ui/tooltip.js)
    if (inv.tips) { const tip = document.createElement("div"); tip.className = "item-sheet-tip"; inv.tips.fillSheet(tip, item, at); rows.push(tip); }
    if (count > 1) {
      const row = document.createElement("div");
      row.className = "item-sheet-amount";
      const input = document.createElement("input");
      input.type = "number"; input.min = "1"; input.max = String(count); input.value = String(count); input.inputMode = "numeric";
      input.setAttribute("aria-label", W.amount);
      const set = (n) => { this.amount = clampAmount(n, count); input.value = String(this.amount); };
      input.oninput = () => { this.amount = clampAmount(input.value, count); };
      row.append(b("−", () => set(this.amount - 1)), input, b("+", () => set(this.amount + 1)),
        b(W.one, () => set(1)), b(W.half, () => set(Math.ceil(count / 2))), b(W.all, () => set(count)));
      rows.push(row);
    }
    const acts = document.createElement("div");
    acts.className = "item-sheet-acts";
    acts.append(b(W.use, () => { this.close(); inv.use(at, item); }));
    const to = at.kind === "ground" ? null : quickTarget(at, inv.s.world.windows);
    if (to) {
      const toDepot = inv.s.world.windows.get(to.index)?.itemType === 180;
      acts.append(b(toDepot ? W.toDepot : W.toBag, () => { const n = this.amount; this.close(); inv.quickMove(at, item, n); }, "og-btn-gold"));
    }
    acts.append(b(W.where, () => this.choose()), b(W.close, () => this.close()));
    rows.push(acts);
    // the desktop's menu rows for it (an item on the map that turns: Rotate Item Right / Left, ui/itemmenu.js)
    const more = inv.menu?.sheetRows(item, at, () => this.close()) || [];
    if (more.length) { const r = document.createElement("div"); r.className = "item-sheet-acts item-sheet-rotate"; r.append(...more); rows.push(r); }
    // the loot lists (a touch screen's way to the desktop's Ctrl + click and Alt: ui/loot.js)
    if (inv.loot) {
      const lists = document.createElement("div");
      lists.className = "item-sheet-acts item-sheet-loot";
      lists.append(...inv.loot.sheetButtons(item, () => this.close()));
      rows.push(lists);
    }
    this.el.replaceChildren(...rows);
    this.el.hidden = false;
  }

  // "Choose where": the sheet closes and a banner asks for the place; the next press there moves the amount
  choose() {
    this.target = { item: this.item, at: this.at, amount: this.amount };
    this.el.hidden = true;
    const cancel = document.createElement("button");
    cancel.type = "button"; cancel.className = "og-btn og-btn-small"; cancel.textContent = this.W.cancel;
    cancel.onclick = () => this.close();
    const t = document.createElement("span");
    t.textContent = `${this.W.pick} (${this.target.amount})`;
    this.banner.replaceChildren(t, cancel);
    this.banner.hidden = false;
  }
  pickAt(ev) {
    if (!this.target || this.banner.contains(ev.target)) return;
    const to = this.inv.dropTarget(ev.clientX, ev.clientY);
    if (!to) return;   // (a press on nothing: the banner stays)
    ev.preventDefault(); ev.stopImmediatePropagation();
    const { item, at, amount } = this.target;
    this.close();
    if (to.kind === "trade") { this.inv.trade?.add(at, item, amount); return; }   // (our side of a trade: into the offer)
    this.inv.moveTo(at, item, to, amount);
    if (to.kind === "ground") this.inv.justDragged = true;   // (the click after it is no walk)
  }

  close() {
    this.target = null;
    this.el.hidden = true;
    this.banner.hidden = true;
  }
}
