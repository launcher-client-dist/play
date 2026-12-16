// The tooltips: a dark box by the mouse with what the thing under it is (world/look.js writes the lines).
//   - an item (the equipment, a bag or the depot's window, a trade's offer, a shop's row, an item lying on the ground):
//     its name at once from the page's table, then its stats, rarity, weight and the rest when the server's look answer
//     comes (asked for once the mouse has stayed on it a moment; a shop's row has no item behind it: the table only)
//   - a prop with words of its own (a temple's portal: what its right click does), as the desktop shows them
//   - a creature or a player: its name; holding Alt (the left or the right one) the look is asked for at once and its
//     answer drawn over the creature's head, above its name plate ("You see ... (Level: 12). She is a Mage."), as the
//     desktop does with Alt and the mouse over it; the line stays while the mouse stays on that creature (Alt let go too)
//     and goes when the mouse leaves it or the page loses the focus. The Options' "Hold shift to show tooltip" leaves it
//     alone (it is no tooltip on the desktop either).
// A touch screen has no hover: an item's sheet (ui/itemsheet.js) shows the same lines, and a finger held on a player,
// an NPC or a monster shows its look in a card by the finger (app.js; a monster is attacked too, as before).
// Everything is written with textContent.
import { itemTipLines, creatureLookLines, lookLineText, isAltKey, tipPlace, LookCache, LOOK_DWELL_MS } from "../world/look.js";
import { lookItemRequest, lookCreatureRequest } from "../net/lookrecs.js";
import { slotPos, windowPos, SLOT_X } from "../net/itemrecs.js";
import { settings } from "../world/options.js";
import { itemRunes } from "../world/runes.js";

export const CARD_MS = 4000;   // a touch screen's look card stays this long (or until the next touch)
const NOWHERE = { x: SLOT_X, y: 0, z: 0 };

// where an item is, as the look request names it
export function lookPos(at) {
  if (!at) return NOWHERE;
  if (at.kind === "slot") return slotPos(at.slot);
  if (at.kind === "window") return windowPos(at.index, at.slot ?? 255);
  return at.pos || NOWHERE;
}

// lines -> the box's children; iconOf(item type) -> a picture's URL for a line that names one (a rune's line: the rune's
// picture before its words, as the desktop's tooltip shows the rune's icon)
export function renderLines(box, lines, iconOf = null) {
  const rows = lines.map((l) => {
    const row = document.createElement("div");
    row.className = "og-tip-line";
    const url = l.icon != null && iconOf ? iconOf(l.icon) : null;
    if (url) {
      const img = document.createElement("img");
      img.className = "og-tip-icon"; img.src = url; img.alt = ""; img.draggable = false;
      row.append(img);
    }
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
    this.iconOf = inventory?.icon ? (t) => inventory.icon(t) : null;   // (a rune line's picture)
    this.opts = settings();
    this.shift = false;
    this.looks = new LookCache(send);
    s.world.on((rec) => {
      this.looks.onRecord(rec);
      // an item whose count changed: its look is asked for again next time
      if (rec.type === "UpdateInventory" || rec.type === "ContainerAdd" || rec.type === "ContainerUpdate") this.looks.forget("item", rec.itemId ?? rec.item?.itemId);
      // (after the windows' redraw, a frame later)
      if (["UpdateInventory", "OpenContainer", "CloseContainer", "ContainerAdd", "ContainerRemove", "ContainerUpdate", "UpdateStats", "EntityDisappear"].includes(rec.type)) setTimeout(() => this.recheck(), 50);
      if (rec.type === "ItemRunes") this.redraw();   // (a second rune came or went: the open box says it)
    });
    this.looks.on(() => { this.redraw(); this.drawLook(); });
    this.lookId = null;   // the creature whose look line is shown over its head (Alt with the mouse on it)
    this.box = document.createElement("div");
    this.box.className = "og-tip";
    this.box.hidden = true;
    this.box.setAttribute("role", "tooltip");
    root.append(this.box);
    this.cur = null;    // {key, kind: "item" | "creature" | "prop", el?, item?, at?, id?, lines?, x, y}
    this.propTip = null;   // (x, y) -> {key, lines} | null: a prop's own words under a screen point (the page sets it)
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
    c.addEventListener("mouseleave", () => { this.mouse = null; this.setLook(null); if (this.cur && !this.cur.el) this.hide(); });
    // Alt: held, the look; the browser's own use of the key (its menu, which a lone Alt opens on Windows) is kept away
    addEventListener("keydown", (ev) => { if (isAltKey(ev)) { ev.preventDefault(); if (!this.alt) { this.alt = true; this.refreshWorld(); } } });
    addEventListener("keyup", (ev) => { if (isAltKey(ev)) { ev.preventDefault(); this.alt = false; this.refreshWorld(); } });
    addEventListener("blur", () => { this.alt = false; this.shift = false; this.setLook(null); this.hide(); });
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
    this.point({ key: `dom:${item.itemId ?? `t${item.itemType}`}`, kind: "item", el, item, at: el._at, sale: el._tipSale ?? null, x: ev.clientX, y: ev.clientY });
  }

  // ---- the world
  schedule() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => { this.frame = 0; this.refreshWorld(); });
  }
  refreshWorld() {
    const m = this.mouse;
    if (this.cur?.el) { this.setLook(null); return; }   // (a window's item is under the mouse)
    if (!m || m.buttons) { this.setLook(null); if (this.cur) this.hide(); return; }   // (a drag: the camera's or an item's)
    const w = this.s.world;
    // Alt: oneself too ("You see yourself"); without it the character is passed over (but one whose look is up keeps it)
    const id = this.view.pickEntity(m.x, m.y, this.alt || this.lookId === w.meId ? null : w.meId, 6);
    const cr = id != null ? (id === w.meId ? { id, name: w.me?.name } : w.creatures.get(id)) : null;
    // the look over the head: Alt on a creature asks for it at once (the desktop sends it as the mouse comes onto one with
    // Alt held); it stays while the mouse stays on that creature, and goes with the mouse
    if (cr && this.alt) { this.setLook(id); this.looks.ask("creature", id, lookCreatureRequest(id)); } else if (!cr || id !== this.lookId) this.setLook(null);
    if (cr) { this.point({ key: `c:${id}:${this.alt ? 1 : 0}`, kind: "creature", id, name: cr.name, x: m.x, y: m.y }); return; }
    const iid = this.view.pickItem?.(m.x, m.y);
    const it = iid != null ? w.items.get(iid) : null;
    if (it) { this.point({ key: `g:${iid}`, kind: "item", item: { itemId: it.id, itemType: it.itemType, count: it.count ?? 1, enchant: it.enchant || 0 }, at: { kind: "ground", pos: it.pos }, x: m.x, y: m.y }); return; }
    // a prop that says what it is or what its click does (propTip: the page gives it; -> {key, lines} or null)
    const pt = this.propTip ? this.propTip(m.x, m.y) : null;
    if (pt) { this.point({ key: `p:${pt.key}`, kind: "prop", lines: pt.lines, titled: !!pt.titled, x: m.x, y: m.y }); return; }
    if (this.cur) this.hide();
  }

  // ---- pointing at a thing: its lines now, its look asked for after a moment
  point(t) {
    if (this.cur && this.cur.key === t.key) { if (t.el) this.cur.el = t.el; this.follow(t.x, t.y); return; }   // (the same item redrawn: its new element)
    this.cur = t;
    clearTimeout(this.timer);
    this.redraw();
    if (t.kind === "item" && t.item.itemId != null) this.timer = setTimeout(() => { if (this.cur === t) this.ask(t); }, LOOK_DWELL_MS);
  }
  // the creature whose look is drawn over its head (null: none), and the line as its look answer has it now
  setLook(id) {
    if (id === this.lookId) return;
    this.lookId = id;
    this.drawLook();
    this.redraw();
  }
  drawLook() {
    const id = this.lookId, look = id != null ? this.looks.get("creature", id) : null;
    this.view.setLookLine?.(id, look ? lookLineText(look, this.s.world.meId, { lang: this.lang }) : null);
  }
  ask(t) {
    if (t.kind === "item") this.looks.ask("item", t.item.itemId, lookItemRequest(t.item.itemId, lookPos(t.at)));
    else this.looks.ask("creature", t.id, lookCreatureRequest(t.id));
  }
  // the character's traits for an item's stat lines (world/look.js traitExtras): the trait tree's held ranks, and
  // whether another held item turns an orb's part into Magic (an off-hand item, a staff or a wand in a hand); on the
  // Season tree, whether the other hand turns a glove's Glove Passion into Magic (a staff, an orb, a wand or an artifact)
  traitView(item) {
    const tree = this.traitTree?.();
    if (!tree) return {};
    const held = [4, 6].map((s) => this.s.world.inventory?.get(s));
    const hands = held.filter((it) => it && it.itemId !== item?.itemId);
    const tipOf = (it) => this.items?.[String(it.itemType)]?.tip || {};
    // (an orb or artifact held in one hand beside an empty one gets no Magic Collector part: the server's rule, and the desktop's
    // since its tooltip stopped asking the game's hand check there)
    const inHand = item?.itemId != null && held.some((it) => it?.itemId === item.itemId);
    const collector = inHand && !hands.length ? null : hands.some((it) => { const k = tipOf(it); return !!k.o || k.a === 2 || k.a === 26; });
    const gloveMagic = hands.some((it) => { const k = tipOf(it); return k.a === 2 || k.a === 26 || k.o === 2 || k.o === 5; });
    return { traits: { num: (t) => tree.state(t).current?.number ?? 0, has: (t) => tree.holds(t) }, collector, season: !!tree.data?.season, gloveMagic };
  }
  lines(t) {
    if (t.kind === "prop") return t.lines;
    if (t.kind === "item") {
      const look = t.item.itemId != null ? this.looks.get("item", t.item.itemId) : null;
      return itemTipLines(this.items, t.item, look, { lang: this.lang, touch: this.touch, sale: t.sale ?? null, runes: itemRunes(t.item, look, this.s?.world?.runes2), ...this.traitView(t.item) });
    }
    // (its look drawn over its head: no box by the mouse, as the desktop shows none)
    if (t.id === this.lookId && this.looks.get("creature", t.id)) return [];
    return t.name ? [{ parts: [{ text: t.name, color: "#D8E0E8" }] }] : [];
  }
  redraw() {
    const t = this.cur;
    if (!t) return;
    const lines = this.lines(t);
    // (the Options' "Hold shift to show tooltip": the box only while Shift is held)
    if (!lines.length || (this.shiftOnly() && !this.shift)) { this.box.hidden = true; return; }
    renderLines(this.box, lines, this.iconOf);
    // (a prop's hint: plain lines, or a heading over them)
    this.box.classList?.toggle("og-tip-plain", t.kind === "prop" && !t.titled);
    this.box.classList?.toggle("og-tip-titled", t.kind === "prop" && !!t.titled);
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
    const draw = () => {
      const look = item.itemId != null ? this.looks.get("item", item.itemId) : null;
      renderLines(into, itemTipLines(this.items, item, look, { lang: this.lang, touch: true, runes: itemRunes(item, look, this.s?.world?.runes2), ...this.traitView(item) }).slice(1), this.iconOf);
    };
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
