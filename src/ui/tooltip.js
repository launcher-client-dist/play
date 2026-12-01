// The tooltips: a dark box by the mouse with what the thing under it is (world/look.js writes the lines).
//   - an item (the equipment, a bag or the depot's window, a trade's offer, a shop's row, an item lying on the ground):
//     its name at once from the page's table, then its stats, rarity, weight and the rest when the server's look answer
//     comes (asked for once the mouse has stayed on it a moment; a shop's row has no item behind it: the table only)
//   - a creature or a player: its name; holding Alt the look is asked for and its answer shown ("You see ... (Level: 12).
//     She is a Mage."), as the desktop does with Alt and the mouse over it
// A touch screen has no hover: an item's sheet (ui/itemsheet.js) shows the same lines, and a finger held on a player,
// an NPC or a monster shows its look in a card by the finger (app.js; a monster is attacked too, as before).
// Everything is written with textContent.
import { itemTipLines, creatureLookLines, tipPlace, LookCache, LOOK_DWELL_MS } from "../world/look.js";
import { lookItemRequest, lookCreatureRequest } from "../net/lookrecs.js";
import { slotPos, windowPos, SLOT_X } from "../net/itemrecs.js";
import { settings } from "../world/options.js";

export const CARD_MS = 4000;   // a touch screen's look card stays this long (or until the next touch)
const NOWHERE = { x: SLOT_X, y: 0, z: 0 };

// where an item is, as the look request names it
export function lookPos(at) {
  if (!at) return NOWHERE;
  if (at.kind === "slot") return slotPos(at.slot);
  if (at.kind === "window") return windowPos(at.index, at.slot ?? 255);
  return at.pos || NOWHERE;
}

// lines -> the box's children
export function renderLines(box, lines) {
  const rows = lines.map((l) => {
    const row = document.createElement("div");
    row.className = "og-tip-line";
    for (const p of l.parts) {
      const sp = document.createElement("span");
      sp.textContent = p.text;
      if (p.color) sp.style.color = p.color;
      row.append(sp);
    }
    return row;
  });
  box.replaceChildren(...rows);
}

export class Tooltips {
  // root: the world's element; s: the GameSession; view: view/scene.js's; items: the page's item table
  constructor(root, s, view, { items = {}, lang = "pt", touch = false, inventory = null, send = (rec) => s.conn?.send([rec]) } = {}) {
    Object.assign(this, { root, s, view, items, lang, touch, inventory });
    this.opts = settings();
    this.shift = false;
    this.looks = new LookCache(send);
    s.world.on((rec) => {
      this.looks.onRecord(rec);
      // an item whose count changed: its look is asked for again next time
      if (rec.type === "UpdateInventory" || rec.type === "ContainerAdd" || rec.type === "ContainerUpdate") this.looks.forget("item", rec.itemId ?? rec.item?.itemId);
      // (after the windows' redraw, a frame later)
      if (["UpdateInventory", "OpenContainer", "CloseContainer", "ContainerAdd", "ContainerRemove", "ContainerUpdate", "UpdateStats", "EntityDisappear"].includes(rec.type)) setTimeout(() => this.recheck(), 50);
    });
    this.looks.on(() => this.redraw());
    this.box = document.createElement("div");
    this.box.className = "og-tip";
    this.box.hidden = true;
    this.box.setAttribute("role", "tooltip");
    root.append(this.box);
    this.cur = null;    // {key, kind: "item" | "creature", el?, item?, at?, id?, x, y}
    this.alt = false;
    this.timer = null;
    if (touch) return;  // (a touch screen: the sheet and the card only)
    // the items in the page's windows: whatever carries an item under the mouse
    document.addEventListener("pointerover", (ev) => this.overDom(ev));
    // (an element redrawn away under the mouse: the one now under it takes over)
    document.addEventListener("pointermove", (ev) => {
      if (!this.cur?.el) return;
      if (this.cur.el.isConnected) { this.follow(ev.clientX, ev.clientY); return; }
      this.hide(); this.overDom(ev);
    });
    document.addEventListener("pointerout", (ev) => { if (this.cur?.el && ev.target.closest?.("[data-tip], .inv-item") === this.cur.el && !this.cur.el.contains(ev.relatedTarget)) this.hide(); });
    document.addEventListener("pointerdown", () => this.hide(), true);   // (a press: a drag, a use, a click: the box goes)
    // the world: a creature or a ground item under the mouse (one pick a frame)
    const c = view.canvas;
    c.addEventListener("mousemove", (ev) => { this.mouse = { x: ev.clientX, y: ev.clientY, buttons: ev.buttons }; this.alt = ev.altKey; this.schedule(); });
    c.addEventListener("mouseleave", () => { this.mouse = null; if (this.cur && !this.cur.el) this.hide(); });
    // Alt: held, the look; the browser's own use of the key (its menu) is kept away
    addEventListener("keydown", (ev) => { if (ev.key === "Alt") { ev.preventDefault(); if (!this.alt) { this.alt = true; this.refreshWorld(); } } });
    addEventListener("keyup", (ev) => { if (ev.key === "Alt") { ev.preventDefault(); this.alt = false; this.refreshWorld(); } });
    addEventListener("blur", () => { this.alt = false; this.shift = false; this.hide(); });
    // Shift held: the boxes when the Options keep them for Shift
    const shift = (ev) => { if (ev.key === "Shift" && this.shift !== (ev.type === "keydown")) { this.shift = ev.type === "keydown"; this.redraw(); } };
    addEventListener("keydown", shift); addEventListener("keyup", shift);
  }
  shiftOnly() { return !this.touch && !!this.opts?.get("tooltipShift"); }

  // ---- the page's windows
  overDom(ev) {
    if (ev.pointerType && ev.pointerType !== "mouse") return;
    const el = ev.target.closest?.("[data-tip], .inv-item");
    if (!el || el === this.cur?.el) return;
    if (this.cur?.el && !this.cur.el.isConnected) this.hide();
    const item = el._tipItem || el._item;
    if (!item) return;
    if (this.inventory?.drag?.moved) return;
    this.point({ key: `dom:${item.itemId ?? `t${item.itemType}`}`, kind: "item", el, item, at: el._at, x: ev.clientX, y: ev.clientY });
  }

  // ---- the world
  schedule() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => { this.frame = 0; this.refreshWorld(); });
  }
  refreshWorld() {
    const m = this.mouse;
    if (this.cur?.el) return;   // (a window's item is under the mouse)
    if (!m || m.buttons) { if (this.cur) this.hide(); return; }   // (a drag: the camera's or an item's)
    const w = this.s.world;
    // Alt: oneself too ("You see yourself"); without it the character is passed over
    const id = this.view.pickEntity(m.x, m.y, this.alt ? null : w.meId, 6);
    const cr = id != null ? (id === w.meId ? { id, name: w.me?.name } : w.creatures.get(id)) : null;
    if (cr) { this.point({ key: `c:${id}:${this.alt ? 1 : 0}`, kind: "creature", id, name: cr.name, x: m.x, y: m.y }); return; }
    const iid = this.view.pickItem?.(m.x, m.y);
    const it = iid != null ? w.items.get(iid) : null;
    if (it) { this.point({ key: `g:${iid}`, kind: "item", item: { itemId: it.id, itemType: it.itemType, count: it.count ?? 1 }, at: { kind: "ground", pos: it.pos }, x: m.x, y: m.y }); return; }
    if (this.cur) this.hide();
  }

  // ---- pointing at a thing: its lines now, its look asked for after a moment
  point(t) {
    if (this.cur && this.cur.key === t.key) { if (t.el) this.cur.el = t.el; this.follow(t.x, t.y); return; }   // (the same item redrawn: its new element)
    this.cur = t;
    clearTimeout(this.timer);
    this.redraw();
    const asks = t.kind === "item" ? t.item.itemId != null : this.alt;
    if (asks) this.timer = setTimeout(() => { if (this.cur === t) this.ask(t); }, LOOK_DWELL_MS);
  }
  ask(t) {
    if (t.kind === "item") this.looks.ask("item", t.item.itemId, lookItemRequest(t.item.itemId, lookPos(t.at)));
    else this.looks.ask("creature", t.id, lookCreatureRequest(t.id));
  }
  lines(t) {
    if (t.kind === "item") {
      const look = t.item.itemId != null ? this.looks.get("item", t.item.itemId) : null;
      return itemTipLines(this.items, t.item, look, { lang: this.lang, touch: this.touch });
    }
    const look = this.alt ? this.looks.get("creature", t.id) : null;
    if (look) return creatureLookLines(look, this.s.world.meId, { lang: this.lang });
    return t.name ? [{ parts: [{ text: t.name, color: "#D8E0E8" }] }] : [];
  }
  redraw() {
    const t = this.cur;
    if (!t) return;
    const lines = this.lines(t);
    // (the Options' "Hold shift to show tooltip": the box only while Shift is held)
    if (!lines.length || (this.shiftOnly() && !this.shift)) { this.box.hidden = true; return; }
    renderLines(this.box, lines);
    this.box.hidden = false;
    this.follow(t.x, t.y);
  }
  follow(x, y) {
    if (!this.cur) return;
    this.cur.x = x; this.cur.y = y;
    const r = this.root.getBoundingClientRect();
    const p = tipPlace(x - r.left, y - r.top, this.box.offsetWidth, this.box.offsetHeight, r.width, r.height);
    this.box.style.left = `${p.left}px`; this.box.style.top = `${p.top}px`;
  }
  // an item's element taken away under the mouse (a redraw, a move): the box goes with it
  recheck() { if (this.cur?.el && !this.cur.el.isConnected) this.hide(); }
  hide() {
    clearTimeout(this.timer);
    this.cur = null;
    this.box.hidden = true;
  }

  // ---- a touch screen
  // an item's sheet: the lines in `into`, asked for at once, kept up to date while `into` is shown
  fillSheet(into, item, at) {
    // (the sheet's own head has the name: the lines after it)
    const draw = () => renderLines(into, itemTipLines(this.items, item, item.itemId != null ? this.looks.get("item", item.itemId) : null, { lang: this.lang, touch: true }).slice(1));
    draw();
    if (item.itemId == null) return;
    this.looks.ask("item", item.itemId, lookItemRequest(item.itemId, lookPos(at)));
    const off = this.looks.on((kind, id) => { if (!into.isConnected) { off(); return; } if (kind === "item" && id === item.itemId) draw(); });
  }
  // a finger held on a creature: its look in a card by the finger, until the next touch or CARD_MS
  lookCard(id, x, y) {
    const w = this.s.world, cr = id === w.meId ? { name: w.me?.name } : w.creatures.get(id);
    this.hideCard();
    const card = document.createElement("div");
    card.className = "og-tip og-tip-card";
    card.setAttribute("role", "status");
    renderLines(card, cr?.name ? [{ parts: [{ text: cr.name, color: "#D8E0E8" }] }] : []);
    this.root.append(card);
    const place = () => {
      const r = this.root.getBoundingClientRect();
      const p = tipPlace(x - r.left, y - r.top - 60, card.offsetWidth, card.offsetHeight, r.width, r.height, { gap: 0 });
      card.style.left = `${p.left}px`; card.style.top = `${p.top}px`;
    };
    place();
    this.card = card;
    const off = this.looks.on((kind, cid, look) => {
      if (this.card !== card) { off(); return; }
      if (kind === "creature" && cid === id) { renderLines(card, creatureLookLines(look, w.meId, { lang: this.lang })); place(); }
    });
    const known = this.looks.get("creature", id);
    if (known) renderLines(card, creatureLookLines(known, w.meId, { lang: this.lang }));
    else this.looks.ask("creature", id, lookCreatureRequest(id));
    place();
    this.cardTimer = setTimeout(() => this.hideCard(), CARD_MS);
    // (the next touch anywhere puts it away; this touch's own lift does not)
    setTimeout(() => addEventListener("pointerdown", this.cardAway = () => this.hideCard(), { once: true, capture: true }), 0);
  }
  hideCard() {
    clearTimeout(this.cardTimer);
    if (this.cardAway) { removeEventListener("pointerdown", this.cardAway, { capture: true }); this.cardAway = null; }
    this.card?.remove();
    this.card = null;
  }
}
