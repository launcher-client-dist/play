// A phone's on-screen stick: a ring at its resting spot (style.css: faint while untouched, solid while held), its knob
// follows the thumb inside the ring, and the character walks the way the knob points, as the camera faces (up the stick
// is ahead on the screen). Let go: the knob comes back and the walk stops. The finger held on the ground still walks too
// (ui/touchwalk.js); the stick is a second way, not a replacement.
//
// A thumb that leaves the ring keeps the stick: while it stays down, the knob stands on the rim toward it and the walk
// follows it from the ring's own middle, wherever the thumb went (over another control, to the screen's edge). The walk
// stops when it lifts, is cancelled, or the page loses the screen. A thumb that slipped off and comes down again beside
// the ring, or a press that just misses the ring, is the stick's too, never the world's (a finger held on the ground
// there would walk toward that spot of ground, down in the screen's corner: another way than the stick pointed):
//   - a touch on the world within STICK_HALO px of the ring is the stick's;
//   - for REGRAB_MS after the stick was let go, a touch on the world within REGRAB_REACH ring radii of its middle too.
// A touch on another control (a potion slot, the attack button) stays that control's.
import { screenDir } from "./touchwalk.js";

export const STICK_DEAD = 0.22;   // a knob within this share of the ring's radius: standing (a resting thumb)
export const STICK_HALO = 28;     // px round the ring: a touch on the world there is the stick's
export const REGRAB_MS = 700;     // after the stick was let go: a touch on the world near it takes the stick again
export const REGRAB_REACH = 2.4;  // ... within this many ring radii of its middle

// whether a touch on the world at (x, y) is the stick's: ring {cx, cy, r} (CSS px; r 0: the stick is not shown),
// sinceLetGo: ms since the stick was last let go (Infinity: never)
export function stickClaims(ring, x, y, sinceLetGo = Infinity) {
  if (!ring || !(ring.r > 0)) return false;
  const d = Math.hypot(x - ring.cx, y - ring.cy);
  if (d <= ring.r + STICK_HALO) return true;
  return sinceLetGo >= 0 && sinceLetGo < REGRAB_MS && d <= ring.r * REGRAB_REACH;
}

// the knob's offset from the ring's centre (CSS px) -> where it is drawn (clamped to the ring) and its share of the radius
export function knobAt(dx, dy, radius) {
  const d = Math.hypot(dx, dy);
  const k = d > radius && d > 0 ? radius / d : 1;
  return { x: dx * k, y: dy * k, share: radius > 0 ? Math.min(1, d / radius) : 0 };
}

export class Stick {
  // root: the world's element; view: view/scene.js's (S.yaw: the camera's turn); onStart(): a walk began (the page stops
  // its route and its chase, as for a held key); world: the world's canvas (a touch on it beside the ring is the stick's);
  // onClaimEnd(): a touch taken from the world was let go (the page swallows the tap the browser may still send there)
  constructor(root, view, { onStart = () => {}, world = view?.canvas || null, onClaimEnd = () => {}, now = () => performance.now(), doc = globalThis.document, win = globalThis } = {}) {
    Object.assign(this, { view, onStart, world, onClaimEnd, now });
    this.el = document.createElement("div");
    this.el.className = "stick";
    this.el.setAttribute("aria-hidden", "true");   // (a thumb's control: the keyboard and a screen reader walk otherwise)
    this.knob = document.createElement("div");
    this.knob.className = "stick-knob";
    this.el.append(this.knob);
    root.append(this.el);
    this.held = null;   // {id, cx, cy, r, dx, dy, claimed}
    this.letGoAt = -Infinity;
    const opts = { passive: false };
    this.el.addEventListener("pointerdown", (e) => this.down(e), opts);
    this.el.addEventListener("pointermove", (e) => this.move(e), opts);
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) this.el.addEventListener(t, (e) => this.up(e), opts);
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
    // a touch on the world beside the ring: the stick's, before the world's own walk and camera see it
    doc?.addEventListener?.("pointerdown", (e) => {
      if (e.pointerType !== "touch" || !this.world || e.target !== this.world) return;
      if (!stickClaims(this.ring(), e.clientX, e.clientY, this.now() - this.letGoAt)) return;
      e.stopPropagation();
      this.down(e, true);
    }, { capture: true, passive: false });
    // the page hidden or another window in front: no lift may ever come
    win?.addEventListener?.("blur", () => this.letGo());
    doc?.addEventListener?.("visibilitychange", () => { if (doc.hidden) this.letGo(); });
  }
  // the ring on the screen: {cx, cy, r} (r 0 while the stick is hidden)
  ring() {
    const b = this.el.getBoundingClientRect();
    return { cx: b.left + b.width / 2, cy: b.top + b.height / 2, r: b.width / 2 };
  }
  // a finger down on the ring (or, claimed, on the world beside it). A finger while another holds the stick takes it:
  // two thumbs on one stick mean nothing, and a hold whose lift never came must not keep walking
  down(e, claimed = false) {
    const ring = this.ring();
    if (!(ring.r > 0)) return;
    if (this.held && this.held.id === e.pointerId) return;
    if (this.held) this.letGo();
    e.preventDefault?.();
    this.held = { id: e.pointerId, ...ring, dx: 0, dy: 0, started: false, claimed };
    try { this.el.setPointerCapture(e.pointerId); } catch { /* fine */ }
    this.el.classList.add("on");
    this.move(e);
  }
  move(e) {
    const h = this.held;
    if (!h || e.pointerId !== h.id) return;
    e.preventDefault?.();
    // (from the ring's own middle, wherever the finger is: off the ring the knob stands on the rim toward it)
    const k = knobAt(e.clientX - h.cx, e.clientY - h.cy, h.r);
    h.dx = k.x; h.dy = k.y; h.share = k.share;
    this.knob.style.transform = `translate(calc(-50% + ${k.x.toFixed(1)}px), calc(-50% + ${k.y.toFixed(1)}px))`;
    if (!h.started && k.share > STICK_DEAD) { h.started = true; this.onStart(); }
  }
  up(e) {
    if (!this.held || e.pointerId !== this.held.id) return;
    this.letGo();
  }
  // the stick let go (a lift, a cancel, the page hidden, the stick hidden): the walk stops
  letGo() {
    const h = this.held;
    if (!h) return;
    this.held = null;
    this.letGoAt = this.now();
    try { this.el.releasePointerCapture?.(h.id); } catch { /* gone already */ }
    this.el.classList.remove("on");
    this.knob.style.transform = "";
    if (h.claimed) this.onClaimEnd();
  }
  // the stick not shown (the Movement option's "Tap to walk only"): let go, and no touch is its own
  setOff(off) { if (off) this.letGo(); this.el.classList.toggle("off", !!off); }
  // a walk by the stick runs (held, and pushed past the dead zone once): a finger on the world then turns the camera
  get walking() { return !!this.held?.started; }
  // each frame: the direction to walk (x east, z north), or null (untouched, or the knob near the centre)
  dir() {
    const h = this.held;
    if (!h || !(h.share > STICK_DEAD)) return null;
    return screenDir(h.dx, h.dy, this.view?.S?.yaw ?? 0, 0.5);
  }
}
