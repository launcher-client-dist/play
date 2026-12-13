// A touch screen's stop button: shown while the character attacks, walks after its target or follows a player, a press
// ends them all (the desktop's Escape / Cancel Attack: the attack off on the server, the walk after it stopped). A tap
// on the ground keeps the desktop's rule (it walks there and stops the chase, the attack goes on), so a ranged character
// can still walk away shooting; this button is the way out. It stands right above the attack button (the same rule
// upright and sideways), stepped left along that row past whatever would sit under it (the menu's column, the camera's
// turn buttons), and follows the attack button when the screen layout edit moves it.

const WORDS = {
  pt: { name: "Parar", tip: "Parar o ataque e de seguir" },
  en: { name: "Stop", tip: "Stop attacking and following" },
  es: { name: "Parar", tip: "Dejar de atacar y de seguir" },
  zh: { name: "停止", tip: "停止攻击和跟随" },
};
// a hand held up, drawn with the attack button's strokes
const HAND = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 17V9.5a1.8 1.8 0 0 1 3.6 0V15M13.6 15V7a1.8 1.8 0 0 1 3.6 0v8M17.2 15V8a1.8 1.8 0 0 1 3.6 0v8M20.8 16v-4.5a1.8 1.8 0 0 1 3.6 0V19c0 5-3.4 9-8.4 9-3.6 0-5.6-1.6-7.4-4.4L5.4 19a1.9 1.9 0 0 1 3.1-2.1L10 19" /></svg>';
export const GAP = 10;   // px between the stop button and the attack button under it
export const LIFT_MS = 400;   // after a press: kept (dimmed) under the finger this long, so the lift of the finger lands on it
export const QUIET_MS = 1500;   // after a press: hidden while the server's answer (its SetTarget 0) is on its way, so a second tap never turns the attack back on

// where the stop button goes: centred over the attack button's box `a` ({x, y, w, h}), GAP above it; below it when
// there is no room above (the screen's top); moved left, clear of any box of `avoid` it would cover (the menu's column
// beside the attack button on an upright phone, the camera's turn buttons beside it on a phone on its side) -> {left, top}
export function stopPlace(a, size, { top = 4, avoid = [] } = {}) {
  let left = Math.round(a.x + a.w / 2 - size / 2);
  let y = Math.round(a.y - GAP - size);
  if (y < top) y = Math.round(a.y + a.h + GAP);
  const hits = (l) => avoid.filter((o) => o.w && o.h && l < o.x + o.w && l + size > o.x && y < o.y + o.h && y + size > o.y);
  for (let n = 0, h = hits(left); h.length && n < 4; n++, h = hits(left)) left = Math.round(Math.min(...h.map((o) => o.x)) - GAP / 2 - size);
  return { left: Math.max(0, left), top: y };
}

export class StopButton {
  // root: the world's element; busy(): whether there is something to stop (an attack, a chase, a follow); stop(): stop
  // it all; anchor(): the attack button's element (null: none)
  // avoid(): the elements it must not cover (default: the menu column's buttons, the camera's turn buttons)
  constructor(root, { busy = () => false, stop = () => {}, anchor = () => null, avoid = () => root.querySelectorAll?.(".dock > :not([hidden]), .turn-buttons .turn-btn") || [], lang = "pt",
    now = () => performance.now() } = {}) {
    Object.assign(this, { busy, stop, anchor, avoid, now });
    this.quietUntil = 0;
    this.hideAt = 0;
    const W = WORDS[lang] || WORDS.en;
    this.el = document.createElement("button");
    this.el.type = "button";
    this.el.className = "stop-button";
    this.el.setAttribute("aria-label", W.tip);
    this.el.title = W.tip;
    this.el.innerHTML = `${HAND}<span class="stop-word">${W.name}</span>`;
    this.el.hidden = true;
    this.presses = 0;   // (the tests read it)
    // (on the finger's down: a busy frame never eats the press, and nothing under it sees the touch; the touch's own click
    // cancelled too, or it would land on the ground under the button once it is hidden and walk there)
    this.el.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); this.press(); }, { passive: false });
    this.el.addEventListener("touchstart", (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); }, { passive: false });
    this.el.addEventListener("click", (e) => { e.stopPropagation(); if (!e.pointerType && e.detail === 0) this.press(); });
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
    root.append(this.el);
    this._at = "";
  }
  press() {
    if (this.now() < this.quietUntil) return;
    this.presses++;
    this.stop();
    this.quietUntil = this.now() + QUIET_MS;
    this.hideAt = this.now() + LIFT_MS;   // (still under the finger a moment: the lift lands on it, not on the ground)
    this.el.classList.add("spent");
  }
  // each frame: shown while busy (not just after a press), placed over the attack button
  draw() {
    const busy = !!this.busy(), t = this.now();
    if (this.hideAt && t < this.hideAt) return;   // (just pressed: kept where it is until the finger is up)
    if (this.hideAt) { this.hideAt = 0; this.el.classList.remove("spent"); }
    if (!busy) this.quietUntil = 0;
    const on = busy && t >= this.quietUntil;
    if (this.el.hidden === on) this.el.hidden = !on;
    if (!on) return;
    const a = this.anchor();
    const r = a && a.offsetParent ? a.getBoundingClientRect() : null;
    const host = this.el.offsetParent?.getBoundingClientRect?.() || { left: 0, top: 0 };
    if (!r || !r.width) { this.el.classList.add("free"); this.el.style.left = this.el.style.top = ""; this._at = ""; return; }   // (no attack button shown: the stylesheet's own place)
    this.el.classList.remove("free");
    const size = this.el.offsetWidth || 56;
    const box = (e) => { const q = e.getBoundingClientRect(); return { x: q.left - host.left, y: q.top - host.top, w: q.width, h: q.height }; };
    const p = stopPlace({ x: r.left - host.left, y: r.top - host.top, w: r.width, h: r.height }, size, { avoid: [...this.avoid()].filter((e) => e.offsetParent).map(box) });
    const at = `${p.left},${p.top}`;
    if (at !== this._at) { this._at = at; this.el.style.left = `${p.left}px`; this.el.style.top = `${p.top}px`; }
  }
}
