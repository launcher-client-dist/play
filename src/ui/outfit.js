// The Outfit window (the outfit by pieces, stage 1; world/outfitpieces.js), as the desktop's: not a window but the character
// itself, the camera brought closer to it, with the controls around it:
//  - over it the shirt, "<Outfit> Level n" between the ◄ ► arrows (the outfits this character may wear), and Front / Back (the
//    character turned to face the camera or to show its back: no drag turns it any more, Huttmer 2026-12-15);
//  - to its left the pieces: a tab per slot (Corpo, Cabeça, Costas, Ombros, Tronco, Pés) and the slot's pieces, each free, locked
//    (a padlock, how to unlock it) or hidden (the team's only, marked); Corpo's pieces are today's levels (a pick is the level);
//  - to its right the five colour rows (Hair, Skin, Main, Second, Detail: the palettes' swatches);
//  - under it Done and Cancel.
// Every pick shows on the character at once (only on this screen: nothing is sent until Done). Done: with no Outfit
// Change left "You don't have any Outfit Change charges" and the window stays; else the question with the charges left,
// and Yes sends the outfit (world/outfitwin.js) and closes. Cancel, Escape and the Open Outfit key put the worn outfit
// back and close. While it is open the walk keys and clicks on the world do nothing.
// Opened by the top bar's Outfit button (after Traits, as the desktop's bar) and the Open Outfit key (Minus).
// The server answers a change with the Outfit Changes left and the new outfit, drawn on everyone in view.
import { OUTFIT } from "../world/outfit.data.js";
import * as OW from "../world/outfitwin.js";
import { outfitRequest, outfitsHello } from "../net/outfitrecs.js";
import { piecesHello, piecesOpen, piecesClose, piecesWear } from "../net/piecerecs.js";
import * as OP from "../world/outfitpieces.js";
import { spendText, fill, rich, plain } from "./charopts.js";
import { keys } from "../world/hotkeys.js";
import { heldTraits } from "../net/traitrecs.js";
import { menuName } from "./menu.js";
import { zoomOf, wheelZoom } from "../view/deskzoom.js";
import { yawFor } from "../world/facing.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
// the camera: the closest the wheel goes while the window is open, the farthest after it closes (as the desktop's)
export const OPEN_ZOOM = zoomOf(1), CLOSED_ZOOM = zoomOf(0);
// a drag's turn: degrees a pixel (the right button on a mouse, a finger on a touch screen)
export const TURN_PER_PX = 0.5;

// one of the desktop's own pictures (world/outfit.data.js's atlas), at `scale` times its pixels
export function spriteEl(name, scale = 2) {
  const s = OUTFIT.sprites, r = s?.rects?.[name];
  const e = el("span", `of-sprite of-sprite-${name}`);
  if (!r) return e;
  e.style.width = `${r[2] * scale}px`; e.style.height = `${r[3] * scale}px`;
  e.style.backgroundImage = `url("${s.atlas}")`;
  e.style.backgroundSize = `${s.size[0] * scale}px ${s.size[1] * scale}px`;
  e.style.backgroundPosition = `${-r[0] * scale}px ${-r[1] * scale}px`;
  return e;
}

export class OutfitWindow {
  // root: the world's element; s: the GameSession; view: the world's view (zoom, the character's turn)
  constructor(root, s, view, { lang = "pt", touch = false, toolbar = null, toast = () => {}, send = (recs) => s.conn.send(recs) } = {}) {
    Object.assign(this, { root, s, view, lang, touch, toast, send });
    this.W = OW.words(lang);
    this.flags = 0;          // EnterGame's flags (a developer or a gamemaster: every level, no charge needed)
    this.sent = [];
    this.pick = null;        // {actorType, level, colors} while open
    this.held = [];          // the levels a profession's reward gave (OutfitUnlock)
    this.list = null;        // the server's piece list (OutfitPieceList), else the one made from today's rules
    this.piecesOn = false;   // the server speaks pieces (it sent OutfitPieces or a list on this connection)
    this.tab = 0;            // the slot shown
    this.focus = null;       // the piece pointed at (its how-to line)
    this.back = false;       // Back pressed: the character shows its back
    this.el = null;
    this.dialog = null;
    this.button = this.makeButton();
    const bar = toolbar || root.querySelector?.(".toolbar");
    const traits = bar?.querySelector?.(".traits-button");
    if (traits) traits.after(this.button); else (bar || root).append(this.button);
    s.world.on?.((rec) => this.onRecord(rec));
    if (s.world.entered) this.hello();
    // the keys: Open Outfit opens and closes it; while open Escape closes it and the walk keys do nothing
    addEventListener("keydown", (ev) => this.onKey(ev), true);
  }

  // the top bar's button (its icon and tooltip: ui/menu.js, the desktop's own picture; a phone: the menu's list)
  makeButton() {
    const b = el("button", "outfit-button og-btn og-btn-small og-outline", menuName("outfit", this.lang));
    b.type = "button";
    b.onclick = () => (this.isOpen ? this.cancel() : this.open());
    return b;
  }

  // "outfits 1": the levels a profession's reward gave are told to the page
  // "pieces hello 1 <lang>": the server then tells this page every player's addon pieces (and answers the window's lines)
  hello() { if (this.saidHello) return; this.saidHello = true; this.send([outfitsHello(), piecesHello(this.lang)]); }

  onRecord(rec) {
    if (rec.type === "EnterGame") { this.flags = rec.flags | 0; this.saidHello = false; this.held = []; this.list = null; this.piecesOn = false; this.hello(); this.close(); }
    else if (rec.type === "OutfitUnlock") { this.held = rec.looks; if (this.isOpen) this.draw(); }
    else if (rec.type === "OutfitPieces" && !rec.unknown) { this.piecesOn = true; }
    else if (rec.type === "OutfitPieceList" && !rec.unknown) {
      this.piecesOn = true;
      const first = !this.list || this.list.local;
      this.list = rec;
      if (this.isOpen && first && this.pick && this.pick.actorType === this.worn().actorType) this.pick.slots = OP.wornFromList(rec, this.pick.actorType);
      if (this.isOpen) this.draw();
    }
    else if (rec.type === "UpdateAccountItems" && this.dialog) this.ask();
  }

  get isOpen() { return !!this.el; }
  ctx() {
    const me = this.s.world.me || {};
    return { quests: this.s.world.quests || new Set(), traits: me.traits?.words ? heldTraits(me.traits.words) : new Set(), held: this.held, flags: this.s.world.enterFlags ?? this.flags };
  }
  worn() {
    const me = this.s.world.me || {};
    return { actorType: me.actorType, level: (me.variant | 0) + 1, colors: (me.colors && me.colors.length === 5 ? me.colors : OW.ROWS.map((_, i) => OW.palette(i)[0] || [1, 1, 1])).map((c) => [...c]) };
  }
  // the look the page draws for this character now: the pick while open (closed: the worn one, the server's)
  preview() {
    const p = this.pick;
    return p ? { actorType: p.actorType, variant: p.level - 1, colors: p.colors } : null;
  }
  // the list the window shows: the server's, else the one made from today's rules
  pieces() { return this.list && !this.list.local ? this.list : OP.localList(this.ctx(), this.lang); }
  // the addon pieces this character wears on an outfit (the server's list, else what the world was told)
  wornSlots(actor) {
    if (this.list && !this.list.local) return OP.wornFromList(this.list, actor);
    return new Map(this.s.world.wornPieces?.of?.(this.s.world.meId, actor) || []);
  }

  open() {
    if (this.isOpen || !this.s.world.entered) return;
    this.pick = this.worn();
    this.pick.slots = this.wornSlots(this.pick.actorType);
    this.tab = 0; this.focus = null; this.back = false; this.colorsTab = false;
    // the cards' pictures are drawn in the colours the window opened with (a swatch does not redraw them all)
    this.cardColors = this.pick.colors.map((c) => c.map((v) => +(+v).toFixed(4)).join(",")).join(",");
    if (this.view?.S) this.view.S.zoom = OPEN_ZOOM;
    this.arrowed = false;
    if (this.piecesOn) this.send([piecesOpen()]);
    // the character turns to face the camera (only here: nothing is sent); closed, it turns back to its own facing
    const me = this.view?.actorOf?.(this.s.world.meId), cy = ((this.view?.S?.yaw || 0) * Math.PI) / 180;
    this.yaw0 = yawFor(-Math.sin(cy), -Math.cos(cy), me?.rest || undefined);
    this.view?.holdYaw?.(this.s.world.meId, this.yaw0);
    this.build();
    this.draw();
    this.button.classList.add("on");
  }
  // Cancel, Escape, the key: the worn outfit back, nothing sent
  cancel() { this.close(); }
  close() {
    if (!this.el) return;
    this.closeAsk();
    this.el.remove();
    this.el = null;
    this.pick = null;
    if (this.piecesOn) this.send([piecesClose()]);
    if (this.view?.S) this.view.S.zoom = CLOSED_ZOOM;
    this.view?.holdYaw?.(this.s.world.meId, null);
    this.button.classList.remove("on");
  }

  build() {
    const win = el("div", `outfit-win${this.touch ? " touch" : ""}`);
    win.setAttribute("role", "dialog");
    win.setAttribute("aria-label", plain(this.W.UIOutfit));
    // the world under it takes no click (no drag turns the character: Front / Back do)
    const shield = el("div", "of-shield");
    this.wireShield(shield);
    const head = el("div", "of-head");
    const shirt = spriteEl("shirt", 2);
    const row = el("div", "of-title-row");
    const left = el("button", "of-arrow of-left"); left.type = "button"; left.append(spriteEl("left", 2)); left.setAttribute("aria-label", "◄");
    const right = el("button", "of-arrow of-right"); right.type = "button"; right.append(spriteEl("right", 2)); right.setAttribute("aria-label", "►");
    left.onclick = () => this.stepOutfit(-1);
    right.onclick = () => this.stepOutfit(1);
    this.titleEl = el("div", "of-title og-outline");
    row.append(left, this.titleEl, right);
    const P = OP.words(this.lang);
    this.viewEl = el("div", "of-views");
    this.frontBtn = el("button", "og-btn og-btn-small of-front", P.front); this.frontBtn.type = "button"; this.frontBtn.onclick = () => this.face(false);
    this.backBtn = el("button", "og-btn og-btn-small of-back", P.back); this.backBtn.type = "button"; this.backBtn.onclick = () => this.face(true);
    this.viewEl.append(this.frontBtn, this.backBtn);
    head.append(shirt, row);

    // the pieces: a tab per slot, the slot's pieces, the pointed piece's line
    const pieces = el("div", "of-pieces");
    this.tabsEl = el("div", "of-tabs");
    this.tabBtns = OP.SLOTS.map((sl) => {
      const t = el("button", "og-btn og-btn-small of-tab", sl.name[this.lang] || sl.name.en);
      t.type = "button"; t.dataset.slot = String(sl.id);
      t.onclick = () => { this.tab = sl.id; this.focus = null; this.colorsTab = false; this.draw(); };
      this.tabsEl.append(t);
      return t;
    });
    // a phone: the colours are one more tab (the screen has no room for both panels); a big screen never shows it
    const ct = el("button", "og-btn og-btn-small of-tab of-tab-colors", P.colors);
    ct.type = "button"; ct.onclick = () => { this.colorsTab = true; this.focus = null; this.draw(); };
    this.tabsEl.append(ct);
    this.colorsTabBtn = ct;
    this.gridEl = el("div", "of-grid");
    this.lineEl = el("div", "of-line og-outline");
    pieces.append(this.tabsEl, this.gridEl, this.lineEl);

    const colors = el("div", "of-colors");
    this.swatches = OW.ROWS.map(([, word], slot) => {
      colors.append(el("div", "of-row-name og-outline", this.W[word]));
      const line = el("div", `of-row of-row-${slot}`);
      const cells = OW.palette(slot).map((c, i) => {
        const b = el("button", "of-sw");
        b.type = "button";
        b.dataset.slot = String(slot);
        b.dataset.index = String(i);
        b.style.setProperty("--c", `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(",")})`);
        b.setAttribute("aria-label", `${plain(this.W[word])} ${i + 1}`);
        b.onclick = () => this.setColor(slot, i);
        line.append(b);
        return b;
      });
      colors.append(line);
      return cells;
    });

    const buttons = el("div", "of-buttons");
    const done = el("button", "og-btn og-btn-small of-done", this.W.UIDone); done.type = "button"; done.onclick = () => this.done();
    const cancel = el("button", "og-btn og-btn-small of-cancel", this.W.UICancel); cancel.type = "button"; cancel.onclick = () => this.cancel();
    buttons.append(this.viewEl, done, cancel);
    win.append(shield, head, pieces, colors, buttons);
    this.root.append(win);
    this.el = win;
  }

  draw() {
    if (!this.el || !this.pick) return;
    const p = this.pick, ctx = this.ctx(), list = this.pieces(), P = OP.words(this.lang);
    const female = !!this.s.world.me?.female;
    this.titleEl.textContent = OW.title(p.actorType, p.level, this.lang);
    this.frontBtn.classList.toggle("on", !this.back);
    this.backBtn.classList.toggle("on", this.back);
    for (const t of this.tabBtns) t.classList.toggle("on", !this.colorsTab && Number(t.dataset.slot) === this.tab);
    this.colorsTabBtn.classList.toggle("on", !!this.colorsTab);
    this.el.classList.toggle("show-colors", !!this.colorsTab);
    const cards = OP.cards(list, this.tab, p.actorType, female, list.team);
    const chosen = this.tab === 0 ? OP.corpoId(p.actorType, p.level) : (p.slots.get(this.tab) || 0);
    const items = [];
    if (this.tab > 0 && cards.length) items.push(this.card({ id: 0, name: P.none, state: 0, owned: true }, chosen === 0, list.team));
    for (const c of cards) items.push(this.card(c, c.id === chosen, list.team));
    if (!cards.length) items.push(el("div", "of-empty og-outline", P.empty));
    this.gridEl.replaceChildren(...items);
    // the line under the grid: the pointed piece's state and how to unlock it, else the chosen addon's drawing note
    const f = this.focus && (list.pieces || []).find((x) => x.id === this.focus);
    let line = "";
    if (f && OP.cardState(f) === "locked") line = `${P.locked}. ${P.how} ${f.how || "—"}`;
    else if (f && OP.cardState(f) === "hidden") line = `${P.hidden}${f.how ? ` · ${f.how}` : ""}`;
    else if (this.tab > 0 && chosen && !OP.DRAWN.has(chosen)) line = P.noModel;
    this.lineEl.textContent = line;
  }
  // a card's picture: the piece on the character (a Corpo level's own model; an addon on the outfit level it was cut
  // from), drawn by the view in this character's colours -> its key, or null (None: an empty slot; stage 1 has no body
  // without the levels' own hats to draw it on)
  pictureKey(c) {
    const f = this.s.world.me?.female ? "f" : "";
    if (this.tab === 0 && c.level) return `p:${c.actor}${f}_${c.level - 1}:${this.cardColors}`;
    const from = OP.PICTURE_FROM[c.id];
    if (from) return `p:${from[0]}${f}_${from[1] - 1}:${this.cardColors}`;
    return null;
  }
  // a piece's card: its picture, its name under it, its state (a padlock: locked; "oculto": the team's), the chosen one ticked
  card(c, chosen, team) {
    const st = c.id === 0 ? "free" : OP.cardState(c), ok = c.id === 0 || OP.pickable(c, team);
    const b = el("button", `of-card of-${st}${chosen ? " on" : ""}`);
    b.type = "button";
    b.dataset.piece = String(c.id);
    b.dataset.state = st;
    b.setAttribute("aria-pressed", String(chosen));
    const pic = el("span", `of-pic${c.id === 0 ? " of-none" : ""}`, c.id === 0 ? "—" : null);
    const key = this.pictureKey(c), url = key && this.view?.portrait?.(key, (u) => { if (pic.isConnected) pic.style.backgroundImage = `url("${u}")`; });
    if (url) pic.style.backgroundImage = `url("${url}")`;
    b.append(pic);
    if (st === "hidden") b.append(el("span", "of-tag og-outline", "oculto"));
    if (st === "locked") b.append(el("span", "of-lock", "🔒"));
    b.append(el("span", "of-name og-outline", c.name));
    b.title = st === "locked" ? `${OP.words(this.lang).how} ${c.how || "—"}` : st === "hidden" ? OP.words(this.lang).hidden : c.name;
    b.onpointerenter = () => { this.focus = c.id || null; this.draw(); };
    b.onfocus = () => { if (this.focus !== c.id) { this.focus = c.id || null; this.draw(); } };
    b.onclick = () => {
      if (!ok) { this.focus = c.id; this.draw(); return; }
      if (this.tab === 0) this.pick.level = c.level;
      else if (c.id) this.pick.slots.set(this.tab, c.id); else this.pick.slots.delete(this.tab);
      this.draw();
    };
    return b;
  }
  // Front / Back: the character faces the camera, or turns its back to it
  face(back) {
    this.back = back;
    this.view?.holdYaw?.(this.s.world.meId, this.yaw0 + (back ? Math.PI : 0));
    this.draw();
  }

  stepOutfit(dir) {
    const ctx = this.ctx(), a = OW.step(this.pick.actorType, dir, ctx);
    if (a === this.pick.actorType) return;
    this.pick.actorType = a;
    this.pick.level = OW.topLevel(a, ctx);
    this.pick.slots = this.wornSlots(a);
    this.arrowed = true;
    this.draw();
  }
  setColor(slot, i) {
    const c = OW.palette(slot)[i];
    if (!c || !this.pick) return;
    this.pick.colors[slot] = [...c];
    this.draw();
  }

  // Done: no charge: the desktop's line, the window stays; else the question with the charges left
  done() {
    if (!this.pick) return;
    if (!OW.isStaff(this.ctx()) && OW.chargesLeft(this.s.world.me?.accountItems) <= 0) {   // (staff: no charge needed)
      this.toast(plain(fill(this.W.IAPNoCharges, this.W.UIOutfitChange))); return;
    }
    this.ask();
  }
  ask() {
    this.closeAsk();
    const W = this.W, left = OW.chargesLeft(this.s.world.me?.accountItems);
    const veil = el("div", "co-veil of-veil");
    const box = el("div", "co-dlg og-panel of-ask");
    box.setAttribute("role", "dialog");
    const body = el("div", "co-text");
    body.append(rich(spendText({ willSpend: W.IAPWillSpend }, W.UIAskOutfit, W.UIOutfitChange, left)));
    const row = el("div", "co-buttons");
    const y = el("button", "og-btn og-btn-gold co-yes", W.UIYes); y.type = "button";
    const n = el("button", "og-btn co-no", W.UINo); n.type = "button";
    y.onclick = () => { this.closeAsk(); this.accept(); };
    n.onclick = () => this.closeAsk();
    row.append(y, n);
    box.append(body, row);
    veil.append(box);
    veil.addEventListener("pointerdown", (ev) => { if (ev.target === veil) this.closeAsk(); });
    this.el.append(veil);
    this.dialog = veil;
    y.focus?.();
  }
  closeAsk() { this.dialog?.remove(); this.dialog = null; }
  // Yes: the outfit chosen, sent (the worn hands with it); the window closes on the worn look, and the server's answer
  // draws the new one
  accept() {
    const me = this.s.world.me || {};
    const rec = outfitRequest(OW.chosen(me.outfit || me, this.pick));
    // a server that speaks pieces: the addon pieces first, in the line that goes with this request (one change, one charge)
    const recs = this.piecesOn ? [piecesWear(this.pick.actorType, OP.wearSlots(this.pick.slots)), rec] : [rec];
    this.sent.push(...recs);
    this.send(recs);
    this.close();
  }

  // the world under the window takes no click and no drag (Front / Back turn the character); the wheel still zooms
  wireShield(shield) {
    shield.addEventListener("pointerdown", (ev) => ev.preventDefault());
    shield.addEventListener("contextmenu", (ev) => ev.preventDefault());
    shield.addEventListener("wheel", (ev) => { ev.preventDefault(); if (this.view?.S) this.view.S.zoom = wheelZoom(this.view.S.zoom, ev.deltaY); }, { passive: false });
  }

  onKey(ev) {
    const t = ev.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ""))) return;
    if (keys().matches(ev, "openOutfit")) {
      if (this.isOpen) this.cancel(); else this.open();
      ev.preventDefault(); ev.stopImmediatePropagation();
      return;
    }
    if (!this.isOpen) return;
    if (ev.key === "Escape") {
      if (this.dialog) this.closeAsk(); else this.cancel();
      ev.preventDefault(); ev.stopImmediatePropagation();
      return;
    }
    // the walk keys (and the arrows) do nothing while it is open
    const walk = /^Arrow/.test(ev.code || ev.key || "") || ["moveUp", "moveDown", "moveLeft", "moveRight"].some((a) => keys().matches(ev, a));
    if (walk) { ev.preventDefault(); ev.stopImmediatePropagation(); }
  }
}
