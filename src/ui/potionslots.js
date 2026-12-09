// A touch screen's potion slots, by the left thumb: each slot holds an item type the player picks (a long press on the
// slot, or a tap on an empty one, lists the usable items the page sees in the bags and the equipment: potions, food,
// anything with a use); a tap uses one of that type. The use is the desktop's own item hotkey: the same use request a
// right click sends, with no item id and the hotkey's mark for a place, so the server uses a carried item of that type
// wherever it lies (a closed bag too) and answers with the count held ("Using one of 5 ...") or "not found". The slot
// shows the count (the bags the page sees, else the server's last count), greyed at none, and a potion's exhaustion
// (world/conditions.js: the clocks a drunk potion starts) as a shade. The slots are kept per character in the browser.
// The screen layout edit moves, scales or hides them (ui/panellayout.js).
import { rightClickItem, QUEST_NONE } from "../net/itemrecs.js";
import { freeWindow, itemName } from "../world/items.js";
import { FLAGS } from "../world/itemopts.data.js";
import { isDepotWindow } from "../world/depot.js";
import { EXHAUST_S } from "../world/conditions.js";
import { LONG_MS } from "./touchwalk.js";

export const SLOT_COUNT = 2;
export const HOTKEY_X = 2 ** 31;           // the place an item hotkey's use carries (x; the server tests it)
export const MSG_HOTKEY_INFO = 62, MSG_HOTKEY_NOT_FOUND = 63;
const USABLE = new Set([...(FLAGS.use || []), ...(FLAGS.food || [])]);
export const isUsable = (type) => USABLE.has(type);

// the item hotkey's use of a type (the request the desktop's hotbar sends for an item)
export const hotkeyUse = (type, index = 0) => rightClickItem(0, type, index, QUEST_NONE, { x: HOTKEY_X, y: 0, z: 0 });
// the same use from a spell bar's item slot (ui/fight.js): a bag that a use would open goes to the first free window
export const itemUse = (type, windows) => hotkeyUse(type, freeWindow(windows));

// the slots kept per character: [type | null, ...]
const keyOf = (name) => `og.potions.${name || "?"}`;
export function loadSlots(store, name, n = SLOT_COUNT) {
  let v = null;
  try { v = JSON.parse(store?.getItem(keyOf(name)) || "null"); } catch { v = null; }
  const out = Array.from({ length: n }, (_, i) => (Number.isInteger(v?.[i]) && v[i] > 0 ? v[i] : null));
  return out;
}
export function saveSlots(store, name, slots) { try { store?.setItem(keyOf(name), JSON.stringify(slots)); } catch { /* memory only */ } }

// every item the page sees the character carry: the equipment and the open bags (the depot's windows are not carried),
// nested bags' items as their windows show them -> Map type -> count
export function carriedCounts(world) {
  const out = new Map();
  const add = (it) => { if (it && it.itemType) out.set(it.itemType, (out.get(it.itemType) || 0) + (it.count || 1)); };
  for (const it of world.inventory?.values?.() || []) add(it);
  for (const w of world.windows?.values?.() || []) if (!isDepotWindow(w)) for (const it of w.items || []) add(it);
  return out;
}
// the usable types the page sees carried, in the order they lie -> [{type, count}]
export function usableCarried(world) {
  return [...carriedCounts(world)].filter(([t]) => isUsable(t)).map(([type, count]) => ({ type, count }));
}
// a server's Message about an item hotkey -> {type, left} (left: how many are carried after this use; 0 when none was
// found), or null
export function hotkeyAnswer(rec) {
  if (rec?.type !== "Message") return null;
  const a = (rec.args || []).map((x) => (Array.isArray(x) ? x[1] : x));
  if (rec.kind === MSG_HOTKEY_INFO && a.length >= 3) return { type: a[0], left: Math.max(0, (a[2] | 0) - 1) };
  if (rec.kind === MSG_HOTKEY_NOT_FOUND && a.length >= 1) return { type: a[0], left: 0 };
  return null;
}
// which exhaustion clock a potion type starts (by its English name: the health and the mana potions), or null
export function clockOf(items, type) {
  const n = String(items?.[String(type)]?.en || "");
  return /mana potion/i.test(n) ? "manaPot" : /health potion/i.test(n) ? "healthPot" : null;
}

const WORDS = {
  pt: { pick: "Escolha o item deste espaço", none: "Nenhum item usável na mochila. Abra a mochila e tente de novo.", clear: "Esvaziar", close: "Fechar", slot: "Espaço de poção", empty: "vazio" },
  en: { pick: "Choose this slot's item", none: "No usable item in your bag. Open your bag and try again.", clear: "Clear", close: "Close", slot: "Potion slot", empty: "empty" },
  es: { pick: "Elige el objeto de esta ranura", none: "Ningún objeto usable en la mochila. Abre la mochila y vuelve a intentarlo.", clear: "Vaciar", close: "Cerrar", slot: "Ranura de poción", empty: "vacía" },
  zh: { pick: "选择此栏位的物品", none: "背包中没有可使用的物品。打开背包后再试一次。", clear: "清空", close: "关闭", slot: "药水栏位", empty: "空" },
};

// an item's icon (the assets' picture: ui.itemIcon gives its address), or null
export function iconOf(ui, type) {
  if (!ui.items?.[String(type)]?.icon || !ui.itemIcon) return null;
  const src = ui.itemIcon(type);
  if (typeof src !== "string") return src || null;
  const img = document.createElement("img");
  img.src = src; img.alt = ""; img.draggable = false;
  return img;
}

export class PotionSlots {
  // root: the world's element; s: the GameSession; ui: the page's pieces (items, itemIcon); inventory: ui/inventory.js's
  // (openBackpack, for the list); store: localStorage or none
  constructor(root, s, { ui = {}, lang = "pt", inventory = () => null, store = null, now = () => Date.now(), later = (f, ms) => setTimeout(f, ms) } = {}) {
    Object.assign(this, { root, s, ui, lang, inventory, store, now, later });
    this.W = WORDS[lang] || WORDS.en;
    this.name = null;
    this.slots = Array(SLOT_COUNT).fill(null);
    this.told = new Map();   // type -> the server's last count (an item hotkey's answer)
    this.sent = [];          // (the tests read these)
    this.el = document.createElement("div");
    this.el.className = "potion-slots";
    this.buttons = [];
    for (let i = 0; i < SLOT_COUNT; i++) this.buttons.push(this.makeButton(i));
    this.el.append(...this.buttons);
    root.append(this.el);
    this.sheet = null;
    s.world.on?.((rec) => this.hear(rec));
    this.load();
  }
  // the character's slots (again after a login as another)
  load() {
    const name = this.s.world.me?.name || null;
    if (!name || name === this.name) return;
    this.name = name;
    this.slots = loadSlots(this.store, name);
    this.draw();
  }
  set(i, type) {
    this.slots[i] = type ?? null;
    saveSlots(this.store, this.name, this.slots);
    this.draw();
  }
  hear(rec) {
    if (rec.type === "EnterGame") { this.name = null; this.later(() => this.load(), 0); return; }
    const h = hotkeyAnswer(rec);
    if (h) { this.told.set(h.type, h.left); this.draw(); return; }
    if (/^(Container|Inventory|Window)/.test(rec.type || "")) this.draw();
  }
  // the count shown for a type: what the page sees in the open bags when the backpack is open, else the server's last
  // count, else nothing (unknown)
  countOf(type) {
    const w = this.s.world;
    const seen = carriedCounts(w).get(type) || 0;
    const bagOpen = this.inventory()?.backpackWindow?.() != null;
    if (bagOpen) return seen;
    if (this.told.has(type)) return this.told.get(type);
    return seen || null;
  }
  // a tap: one of the slot's type used (an empty slot: its list)
  use(i) {
    const type = this.slots[i];
    if (type == null) { this.pick(i); return null; }
    if (this.s.world.dead) return null;
    const rec = hotkeyUse(type, freeWindow(this.s.world.windows));
    this.sent.push(rec);
    this.s.conn.send([rec]);
    // (the count drops at once where the server's last count is what is shown; its answer corrects it)
    if (this.told.has(type)) this.told.set(type, Math.max(0, this.told.get(type) - 1));
    this.draw();
    return rec;
  }
  makeButton(i) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "potion-slot empty";
    b.setAttribute("aria-label", `${this.W.slot} ${i + 1}`);
    const shade = document.createElement("span"); shade.className = "potion-cd";
    const face = document.createElement("span"); face.className = "potion-face";
    const count = document.createElement("span"); count.className = "potion-count";
    b.append(face, shade, count);
    // a tap uses the slot; a long press (the phone buzzes once it is long enough) offers the bag's items when the finger
    // lifts. A press's length is the finger's own (its down and up times), so a busy moment of the page never turns a
    // tap into a long press.
    let timer = 0, long = false, id = null, downAt = null;
    b.addEventListener("pointerdown", (e) => {
      if (id != null) return;
      e.preventDefault(); e.stopPropagation();
      id = e.pointerId; long = false; downAt = e.timeStamp ?? null;
      try { b.setPointerCapture(id); } catch { /* fine */ }
      b.classList.add("on");
      timer = setTimeout(() => { if (id != null) { long = true; b.classList.add("held"); navigator.vibrate?.(15); } }, LONG_MS);
    });
    const end = (e, cancel) => {
      if (e.pointerId !== id) return;
      id = null;
      clearTimeout(timer);
      b.classList.remove("on", "held");
      if (cancel) return;
      const held = downAt != null && e.timeStamp != null ? e.timeStamp - downAt >= LONG_MS : long;
      if (held) this.pick(i); else this.use(i);
    };
    b.addEventListener("pointerup", (e) => end(e, false));
    b.addEventListener("pointercancel", (e) => end(e, true));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    return b;
  }
  draw() {
    const items = this.ui.items || {};
    this.buttons.forEach((b, i) => {
      const type = this.slots[i];
      const face = b.querySelector(".potion-face"), count = b.querySelector(".potion-count");
      b.classList.toggle("empty", type == null);
      b.dataset.type = type == null ? "" : String(type);
      if (type == null) {
        face.replaceChildren(document.createTextNode("+"));
        count.textContent = "";
        b.classList.remove("none");
        b.setAttribute("aria-label", `${this.W.slot} ${i + 1}: ${this.W.empty}`);
        return;
      }
      const icon = iconOf(this.ui, type);
      if (icon) face.replaceChildren(icon); else face.replaceChildren(document.createTextNode(itemName(items, type, this.lang).slice(0, 3)));
      const n = this.countOf(type);
      count.textContent = n == null ? "" : String(n);
      b.classList.toggle("none", n === 0);
      b.setAttribute("aria-label", `${this.W.slot} ${i + 1}: ${itemName(items, type, this.lang)}${n == null ? "" : ` (${n})`}`);
    });
    this.shade();
  }
  // a drunk potion's exhaustion over the slots of its kind, redrawn each frame while one runs
  shade() {
    if (this._shading) return;
    const step = () => {
      const clocks = this.s.world.clocks || {}, t = this.now();
      let any = false;
      this.buttons.forEach((b, i) => {
        const k = this.slots[i] != null ? clockOf(this.ui.items, this.slots[i]) : null;
        const left = k && clocks[k] ? (clocks[k] - t) / 1000 : 0;
        const frac = left > 0 ? Math.min(1, left / EXHAUST_S) : 0;
        b.querySelector(".potion-cd").style.height = `${Math.round(frac * 100)}%`;
        b.classList.toggle("cooling", frac > 0);
        if (frac > 0) any = true;
      });
      this._shading = any;
      if (any && typeof requestAnimationFrame === "function") requestAnimationFrame(step);
    };
    step();
  }

  // ---- the list a long press opens: the usable items carried, a tap puts one in the slot
  pick(i) {
    this.closeSheet();
    const inv = this.inventory();
    if (inv && inv.backpackWindow?.() == null) inv.openBackpack?.();   // (the bag's items: the server opens it, the list follows)
    const sheet = document.createElement("div");
    sheet.className = "potion-sheet";   // (its own opaque look: the game panel's middle shows the world through)
    sheet.dataset.slot = String(i);
    this.sheet = sheet;
    this.root.append(sheet);
    const fill = () => {
      if (this.sheet !== sheet) return;
      const items = this.ui.items || {};
      const title = document.createElement("div"); title.className = "potion-sheet-title"; title.textContent = this.W.pick;
      const list = document.createElement("div"); list.className = "potion-sheet-list";
      const got = usableCarried(this.s.world);
      for (const { type, count } of got) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "potion-choice";
        b.dataset.type = String(type);
        const icon = iconOf(this.ui, type);
        const label = document.createElement("span"); label.textContent = `${itemName(items, type, this.lang)} (${count})`;
        if (icon) b.append(icon);
        b.append(label);
        b.onclick = () => { this.set(i, type); this.closeSheet(); };
        list.append(b);
      }
      if (!got.length) { const p = document.createElement("div"); p.className = "potion-sheet-none"; p.textContent = this.W.none; list.append(p); }
      const row = document.createElement("div"); row.className = "potion-sheet-row";
      const clear = document.createElement("button"); clear.type = "button"; clear.className = "og-btn og-btn-small potion-clear"; clear.textContent = this.W.clear;
      clear.onclick = () => { this.set(i, null); this.closeSheet(); };
      const close = document.createElement("button"); close.type = "button"; close.className = "og-btn og-btn-small potion-close"; close.textContent = this.W.close;
      close.onclick = () => this.closeSheet();
      row.append(clear, close);
      sheet.replaceChildren(title, list, row);
    };
    fill();
    // (the backpack's window comes with the server's answer: the list is drawn again then, for a moment)
    let n = 0;
    const again = () => { if (this.sheet === sheet && n++ < 8) { fill(); this.later(again, 250); } };
    this.later(again, 250);
  }
  closeSheet() { this.sheet?.remove(); this.sheet = null; }
}
