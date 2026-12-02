// The Outfit window, as the desktop's: not a window but the character itself, the camera brought closer to it, with
// the controls around it:
//  - over it the shirt, "<Outfit> Level n" between the ◄ ► arrows, and the level boxes under the title (level 2's and
//    level 3's, each only when that level is open); the arrows go through the outfits this character may wear;
//  - beside it the five colour rows (Hair, Skin, Main, Second, Detail: the palettes' swatches; the worn one is not
//    marked) and "[right-click and drag to rotate]" (a mouse: the right-drag turns the character, not the camera; a
//    finger: a drag turns it);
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
  hello() { if (this.saidHello) return; this.saidHello = true; this.send([outfitsHello()]); }

  onRecord(rec) {
    if (rec.type === "EnterGame") { this.flags = rec.flags | 0; this.saidHello = false; this.held = []; this.hello(); this.close(); }
    else if (rec.type === "OutfitUnlock") { this.held = rec.looks; if (this.isOpen) this.draw(); }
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

  open() {
    if (this.isOpen || !this.s.world.entered) return;
    this.pick = this.worn();
    if (this.view?.S) this.view.S.zoom = OPEN_ZOOM;
    this.arrowed = false;
    // the character turns to face the camera (only here: nothing is sent); closed, it turns back to its own facing
    const me = this.view?.actorOf?.(this.s.world.meId), cy = ((this.view?.S?.yaw || 0) * Math.PI) / 180;
    this.yaw0 = yawFor(-Math.sin(cy), -Math.cos(cy), me?.rest || undefined);
    this.turn = 0;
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
    if (this.view?.S) this.view.S.zoom = CLOSED_ZOOM;
    this.view?.holdYaw?.(this.s.world.meId, null);
    this.button.classList.remove("on");
  }

  build() {
    const win = el("div", `outfit-win${this.touch ? " touch" : ""}`);
    win.setAttribute("role", "dialog");
    win.setAttribute("aria-label", plain(this.W.UIOutfit));
    // the world under it takes no click: a drag turns the character
    const shield = el("div", "of-shield");
    this.wireTurn(shield);
    const head = el("div", "of-head");
    const shirt = spriteEl("shirt", 2);
    const row = el("div", "of-title-row");
    const left = el("button", "of-arrow of-left"); left.type = "button"; left.append(spriteEl("left", 2)); left.setAttribute("aria-label", "◄");
    const right = el("button", "of-arrow of-right"); right.type = "button"; right.append(spriteEl("right", 2)); right.setAttribute("aria-label", "►");
    left.onclick = () => this.stepOutfit(-1);
    right.onclick = () => this.stepOutfit(1);
    this.titleEl = el("div", "of-title og-outline");
    row.append(left, this.titleEl, right);
    this.boxesEl = el("div", "of-boxes");
    head.append(shirt, row, this.boxesEl);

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
    if (!this.touch) colors.append(el("div", "of-hint og-outline", this.W.UIRightClickDragRotate));

    const buttons = el("div", "of-buttons");
    const done = el("button", "og-btn og-btn-small of-done", this.W.UIDone); done.type = "button"; done.onclick = () => this.done();
    const cancel = el("button", "og-btn og-btn-small of-cancel", this.W.UICancel); cancel.type = "button"; cancel.onclick = () => this.cancel();
    buttons.append(done, cancel);
    win.append(shield, head, colors, buttons);
    this.root.append(win);
    this.el = win;
  }

  draw() {
    if (!this.el || !this.pick) return;
    const p = this.pick, ctx = this.ctx();
    this.titleEl.textContent = OW.title(p.actorType, p.level, this.lang);
    this.boxesEl.replaceChildren(...OW.boxes(p.actorType, p.level, ctx, this.arrowed).map((b, i) => {
      const box = el("button", `of-box og-check${b.ticked ? " on" : ""}`);
      box.type = "button";
      box.hidden = !b.shown;
      box.dataset.level = String(i + 2);
      box.setAttribute("role", "checkbox");
      box.setAttribute("aria-checked", String(b.ticked));
      box.setAttribute("aria-label", OW.title(p.actorType, i + 2, this.lang));
      box.onclick = () => { this.pick.level = OW.press(i, this.pick.level, this.pick.actorType, this.ctx()); this.draw(); };
      return box;
    }));
  }

  stepOutfit(dir) {
    const ctx = this.ctx(), a = OW.step(this.pick.actorType, dir, ctx);
    if (a === this.pick.actorType) return;
    this.pick.actorType = a;
    this.pick.level = OW.topLevel(a, ctx);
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
    this.sent.push(rec);
    this.send([rec]);
    this.close();
  }

  // a drag on the world turns the character (the right button on a mouse, a finger on a touch screen)
  wireTurn(shield) {
    let drag = null;
    shield.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "mouse" ? ev.button !== 2 : !ev.isPrimary) return;
      drag = { x: ev.clientX, id: ev.pointerId };
      shield.setPointerCapture?.(ev.pointerId);
      ev.preventDefault();
    });
    shield.addEventListener("pointermove", (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      this.turn -= (ev.clientX - drag.x) * TURN_PER_PX;   // (a drag to the right turns it anticlockwise, seen from above)
      drag.x = ev.clientX;
      this.view?.holdYaw?.(this.s.world.meId, this.yaw0 + (this.turn * Math.PI) / 180);
    });
    const end = (ev) => { if (drag && ev.pointerId === drag.id) drag = null; };
    shield.addEventListener("pointerup", end);
    shield.addEventListener("pointercancel", end);
    shield.addEventListener("contextmenu", (ev) => ev.preventDefault());
    // (the wheel still zooms while it is open)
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
