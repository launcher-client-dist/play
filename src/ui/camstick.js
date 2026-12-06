// A touch device's camera stick: a second on-screen stick, at the right thumb, that only moves the camera. Sideways turns
// it (the yaw goes on turning while the knob is held over; the farther, the faster), up and down zoom it (up: closer, down:
// farther, within the desktop's wheel range). Let go: the knob comes back and the camera settles on the nearest 45-degree
// step (the Spin Camera keys' views), unless the Options' "Camera stick settles on 45" switch is off. It is its own element,
// off the world: the walk finger and the walk stick go on under the other thumb. "Invert camera direction" turns it the
// other way, as it does the desktop's drag. The screen layout edit moves, scales or hides it (ui/panellayout.js).
import { knobAt } from "./stick.js";
import { snapYaw } from "./touchcam.js";
import { tOf, zoomOf } from "../view/deskzoom.js";

export const YAW_DEAD = 0.2;      // the knob's sideways share under this: no turn (a resting thumb)
export const ZOOM_DEAD = 0.45;    // its up / down share under this: no zoom (a sideways push that wanders a little up or down)
export const YAW_MAX = 150;       // degrees a second with the knob at the ring's edge sideways
export const ZOOM_RATE = 0.9;     // the zoom's 0..1 range a second with the knob at the edge up or down

// one axis' share past its dead zone, 0..1 again (signed)
const past = (v, dead) => (Math.abs(v) <= dead ? 0 : Math.sign(v) * ((Math.abs(v) - dead) / (1 - dead)));
// the knob's offset (CSS px, right and down) on a ring of `radius` -> the turn (degrees a second, + : the yaw grows, as the
// desktop's mouse to the right) and the zoom (the 0..1 range a second, + : closer)
export function camRates(dx, dy, radius, invert = false) {
  if (!(radius > 0)) return { yaw: 0, zoom: 0 };
  const k = knobAt(dx, dy, radius);
  const sx = k.x / radius, sy = k.y / radius;
  const turn = past(sx, YAW_DEAD), zoom = past(-sy, ZOOM_DEAD);
  return { yaw: (invert ? -1 : 1) * YAW_MAX * turn * Math.abs(turn) ** 0.5, zoom: ZOOM_RATE * zoom };
}
// a frame of dt seconds under those rates -> the camera {yaw, zoom}
export function camStep(S, rates, dt) {
  const yaw = (((S.yaw + rates.yaw * dt) % 360) + 360) % 360;
  const zoom = rates.zoom ? zoomOf(tOf(S.zoom) + rates.zoom * dt) : S.zoom;
  return { yaw, zoom };
}

export class CamStick {
  // root: the world's element; view: view/scene.js's (S: yaw, zoom); invert(): the Options' "Invert camera direction";
  // snap(): whether a let go settles on 45 degrees
  constructor(root, view, { invert = () => false, snap = () => true } = {}) {
    Object.assign(this, { view, invert, snap });
    this.el = document.createElement("div");
    this.el.className = "cam-stick";
    this.el.setAttribute("aria-hidden", "true");   // (a thumb's control: the keys and the mouse turn the camera otherwise)
    this.knob = document.createElement("div");
    this.knob.className = "stick-knob";
    this.el.append(this.knob);
    root.append(this.el);
    this.held = null;   // {id, cx, cy, r, dx, dy, turned}
    const opts = { passive: false };
    this.el.addEventListener("pointerdown", (e) => this.down(e), opts);
    this.el.addEventListener("pointermove", (e) => this.move(e), opts);
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) this.el.addEventListener(t, (e) => this.up(e), opts);
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  down(e) {
    if (this.held) return;
    e.preventDefault();
    e.stopPropagation();
    const b = this.el.getBoundingClientRect();
    this.held = { id: e.pointerId, cx: b.left + b.width / 2, cy: b.top + b.height / 2, r: b.width / 2, dx: 0, dy: 0, turned: false };
    try { this.el.setPointerCapture(e.pointerId); } catch { /* fine */ }
    this.el.classList.add("on");
    this.move(e);
  }
  move(e) {
    const h = this.held;
    if (!h || e.pointerId !== h.id) return;
    e.preventDefault?.();
    const k = knobAt(e.clientX - h.cx, e.clientY - h.cy, h.r);
    h.dx = k.x; h.dy = k.y;
    this.knob.style.transform = `translate(calc(-50% + ${k.x.toFixed(1)}px), calc(-50% + ${k.y.toFixed(1)}px))`;
  }
  up(e) {
    const h = this.held;
    if (!h || e.pointerId !== h.id) return;
    this.held = null;
    this.el.classList.remove("on");
    this.knob.style.transform = "";
    if (h.turned && this.snap()) this.view.S.yaw = snapYaw(this.view.S.yaw);
  }
  // each frame (dt seconds): the camera moved by the knob
  frame(dt) {
    const h = this.held;
    if (!h) return;
    dt = Math.min(Math.max(dt, 0), 0.1);
    const rates = camRates(h.dx, h.dy, h.r, !!this.invert());
    if (!rates.yaw && !rates.zoom) return;
    if (rates.yaw) h.turned = true;
    const c = camStep(this.view.S, rates, dt);
    this.view.S.yaw = c.yaw;
    this.view.S.zoom = c.zoom;
  }
  get active() { return !!this.held; }
  // its own loop (the page's frames)
  attach(now = () => performance.now(), raf = requestAnimationFrame) {
    let last = now();
    const loop = () => { const t = now(); this.frame((t - last) / 1000); last = t; raf(loop); };
    raf(loop);
    return this;
  }
}
