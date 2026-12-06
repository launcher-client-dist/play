// A phone's on-screen stick: a ring at its resting spot (style.css: faint while untouched, solid while held), its knob
// follows the thumb inside the ring, and the character walks the way the knob points, as the camera faces (up the stick
// is ahead on the screen). Let go: the knob comes back and the walk stops. The finger held on the ground still walks too
// (ui/touchwalk.js); the stick is a second way, not a replacement.
import { screenDir } from "./touchwalk.js";

export const STICK_DEAD = 0.22;   // a knob within this share of the ring's radius: standing (a resting thumb)

// the knob's offset from the ring's centre (CSS px) -> where it is drawn (clamped to the ring) and its share of the radius
export function knobAt(dx, dy, radius) {
  const d = Math.hypot(dx, dy);
  const k = d > radius && d > 0 ? radius / d : 1;
  return { x: dx * k, y: dy * k, share: radius > 0 ? Math.min(1, d / radius) : 0 };
}

export class Stick {
  // root: the world's element; view: view/scene.js's (S.yaw: the camera's turn); onStart(): a walk began (the page stops
  // its route and its chase, as for a held key)
  constructor(root, view, { onStart = () => {} } = {}) {
    Object.assign(this, { view, onStart });
    this.el = document.createElement("div");
    this.el.className = "stick";
    this.el.setAttribute("aria-hidden", "true");   // (a thumb's control: the keyboard and a screen reader walk otherwise)
    this.knob = document.createElement("div");
    this.knob.className = "stick-knob";
    this.el.append(this.knob);
    root.append(this.el);
    this.held = null;   // {id, cx, cy, r, dx, dy}
    const opts = { passive: false };
    this.el.addEventListener("pointerdown", (e) => this.down(e), opts);
    this.el.addEventListener("pointermove", (e) => this.move(e), opts);
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) this.el.addEventListener(t, (e) => this.up(e), opts);
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  down(e) {
    if (this.held) return;
    e.preventDefault();
    const b = this.el.getBoundingClientRect();
    this.held = { id: e.pointerId, cx: b.left + b.width / 2, cy: b.top + b.height / 2, r: b.width / 2, dx: 0, dy: 0, started: false };
    try { this.el.setPointerCapture(e.pointerId); } catch { /* fine */ }
    this.el.classList.add("on");
    this.move(e);
  }
  move(e) {
    const h = this.held;
    if (!h || e.pointerId !== h.id) return;
    e.preventDefault?.();
    const k = knobAt(e.clientX - h.cx, e.clientY - h.cy, h.r);
    h.dx = k.x; h.dy = k.y; h.share = k.share;
    this.knob.style.transform = `translate(calc(-50% + ${k.x.toFixed(1)}px), calc(-50% + ${k.y.toFixed(1)}px))`;
    if (!h.started && k.share > STICK_DEAD) { h.started = true; this.onStart(); }
  }
  up(e) {
    if (!this.held || e.pointerId !== this.held.id) return;
    this.held = null;
    this.el.classList.remove("on");
    this.knob.style.transform = "";
  }
  // a walk by the stick runs (held, and pushed past the dead zone once): a finger on the world then turns the camera
  get walking() { return !!this.held?.started; }
  // each frame: the direction to walk (x east, z north), or null (untouched, or the knob near the centre)
  dir() {
    const h = this.held;
    if (!h || !(h.share > STICK_DEAD)) return null;
    return screenDir(h.dx, h.dy, this.view?.S?.yaw ?? 0, 0.5);
  }
}
