// The Blood Night's moon at the top right, left of the minimap, as the desktop's: blue from an hour before it starts, red
// while it runs (world/bloodmoon.js's rule), its tooltip under it while the mouse is over it (a finger: a tap shows it a
// few seconds) with the countdown or the time left counting down; while it runs the world's light turns a little red
// (the view's setBlood). Every night the night symbol too (world/bloodmoon.js's hours), between that moon and the minimap,
// with no tooltip. The pictures are the assets site's HUD folder's; without them plain round stand-ins.
import { bloodState, tipLines, nightShown } from "../world/bloodmoon.js";

const TICK_MS = 250;
// the places, in the sprites' pixels (2 screen pixels each at the desktop's size, 1 on a small screen): the night symbol's
// right edge this far left of the minimap, the Blood Night's moon's right edge this far left of the night symbol, both
// tops this far under the minimap's top
const NIGHT_GAP = 8, MOON_GAP = 5, TOP = 2.5;

export class BloodMoon {
  // root: the world's element; s: the GameSession; ui: loadUi()'s (hudSprite); clock: net/clockrec.js's GameClock;
  // view: view/scene.js's (setBlood); anchor(): the minimap's box element (the moon sits left of it), or null
  // ev: the world event heard before this was made (it comes right after the login)
  constructor(root, s, { ui = {}, lang = "pt", clock, view = null, anchor = () => null, touch = false, ev = null } = {}) {
    Object.assign(this, { root, s, ui, lang, clock, view, anchor, touch });
    this.ev = ev;        // the last world event
    this.st = null;      // the moon now: null | {phase, left}
    this.el = document.createElement("div");
    this.el.className = "blood-moon";
    this.el.hidden = true;
    this.img = document.createElement("img");
    this.img.alt = "";
    this.img.draggable = false;
    this.el.append(this.img);
    this.night = document.createElement("div");
    this.night.className = "night-moon";
    this.night.hidden = true;
    this.nightImg = document.createElement("img");
    this.nightImg.alt = "";
    this.nightImg.draggable = false;
    this.nightImg.onerror = () => { this.nightImg.removeAttribute("src"); this.night.classList.add("bare"); };
    const nightSrc = this.ui.hudSprite?.("night");
    if (nightSrc) this.nightImg.src = nightSrc; else this.night.classList.add("bare");
    this.night.append(this.nightImg);
    this.tipEl = document.createElement("div");
    this.tipEl.className = "blood-tip og-tipbox";
    this.tipEl.hidden = true;
    root.append(this.night, this.el, this.tipEl);
    this.over = false;
    this.el.addEventListener("mouseenter", () => { this.over = true; this.draw(); });
    this.el.addEventListener("mouseleave", () => { this.over = false; this.draw(); });
    this.el.addEventListener("pointerup", (e) => {   // (a finger: the tooltip a few seconds)
      if (e.pointerType === "mouse") return;
      this.over = true; this.draw();
      clearTimeout(this._tapT);
      this._tapT = setTimeout(() => { this.over = false; this.draw(); }, 4000);
    });
    s.world.on((rec) => { if (rec.type === "GlobalEvent") { this.ev = rec; this.draw(); } });
    this.timer = setInterval(() => this.draw(), TICK_MS);
  }

  // the moon, its place and its tooltip now
  draw() {
    const now = this.clock?.read?.();
    this.night.hidden = !nightShown(now);
    const st = bloodState(this.ev, now);
    const was = this.st?.phase || null;
    this.st = st;
    this.view?.setBlood?.(st?.phase === "on");
    this.el.hidden = !st;
    this.place();
    if (!st) { this.tipEl.hidden = true; return; }
    if (st.phase !== was) {
      const src = this.ui.hudSprite?.(st.phase === "on" ? "bloodmoon_on" : "bloodmoon_warn");
      if (src) this.img.src = src; else this.img.removeAttribute("src");
      this.el.classList.toggle("bare", !src);
      this.el.classList.toggle("on", st.phase === "on");
    }
    if (!this.over) { this.tipEl.hidden = true; return; }
    const lines = tipLines(st, this.s.world.me?.level, this.lang);
    const title = document.createElement("b");
    title.textContent = lines[0];
    this.tipEl.replaceChildren(title, ...lines.slice(1).map((l) => { const d = document.createElement("div"); d.textContent = l; return d; }));
    this.tipEl.hidden = false;
    // (under the moon, its right edge a little left of it, as the desktop's)
    const box = this.root.getBoundingClientRect(), m = this.el.getBoundingClientRect();
    const w = this.tipEl.offsetWidth;
    this.tipEl.style.left = `${Math.max(8, Math.min(m.left - box.left - 40 - w, box.width - w - 8))}px`;
    this.tipEl.style.top = `${m.bottom - box.top + 6}px`;
  }
  // left of the minimap (its top), else at the top right corner: the night symbol nearest it, the Blood Night's moon left
  // of it; with no night symbol the moon takes its place (its right edge where the symbol's would be), as the desktop's
  place() {
    if (this.night.hidden && this.el.hidden) return;
    const a = this.anchor?.(), box = this.root.getBoundingClientRect();
    const r = a && !a.hidden && a.offsetParent ? a.getBoundingClientRect() : null;
    const k = (this.night.offsetWidth || this.el.offsetWidth * 16 / 21 || 32) / 16;   // (screen pixels per sprite pixel)
    const right = r ? box.right - r.left + NIGHT_GAP * k : 8, top = r ? r.top - box.top + TOP * k : 8;
    this.night.style.right = `${Math.round(right)}px`;
    this.night.style.top = `${Math.round(top)}px`;
    this.el.style.right = `${Math.round(this.night.hidden ? right : right + (16 + MOON_GAP) * k)}px`;
    this.el.style.top = `${Math.round(top)}px`;
  }
  // (the tests read it)
  state() { return { ev: this.ev, st: this.st, shown: !this.el.hidden, night: !this.night.hidden, tip: this.tipEl.hidden ? "" : this.tipEl.innerText || this.tipEl.textContent, src: this.img.getAttribute("src") || "" }; }
}
