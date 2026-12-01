// The camera under a mouse and keys, as the desktop client's camera:
//  - right-drag: the mouse's sideways movement feeds a turn speed that decays by 20 a second (a slide that stops by
//    itself); the turn is the yaw only (no pitch), not snapped. About SENS_DEG_PER_PX degrees a pixel, in all.
//  - Q / E: a 45-degree step that eases over 1/STEP_RATE seconds and lands on a multiple of 45; held, the next step
//    starts when the last ends, so the view keeps turning smoothly. A tap is one eased step.
//  - a right click that did not move stays the click it was (the ground menu / the use of a prop).
// (ui/touchcam.js keeps the phone's two-finger twist.)

export const STEP_RATE = 10;        // steps a second: the desktop's 0.2 * sensitivity clamped to 5..20 (10 when unset); ASSUMED 10
export const PX_TO_SPEED = 0.1;     // the desktop's "Mouse X" axis: 0.1 a pixel (Unity's default axis)
export const TURN_GAIN = 100;       // 2 * sensitivity (ASSUMED 50) degrees a second per unit of speed
export const DECAY = 20;            // the speed decays like exp(-20 t)
export const CLICK_SLOP = 4;        // pixels a right press may move and still be a click
export const DEG_PER_PX = (TURN_GAIN * PX_TO_SPEED) / DECAY;   // 0.5
// the Options' camera speed (0..100, 50 by default: the numbers above) -> the key steps a second and the drag's gain, as
// the desktop's; 0 turns the drag off. Its "Invert camera direction" turns the drag the other way.
export const stepRate = (sens) => Math.min(20, Math.max(5, 0.2 * sens));
export const turnGain = (sens) => 2 * sens;

const norm = (d) => ((d % 360) + 360) % 360;
export const snap45 = (d) => norm(Math.round(d / 45) * 45);
const ease = (t) => t * t * (3 - 2 * t);   // (the desktop's curve is a function of its own; a smoothstep stands in)

export class DeskCam {
  // S: the view's state ({yaw}); the caller drives frame(dt) (the page's loop), or start() runs its own
  // opts: world/options.js's Options (the camera speed, the drag's direction), or none: the defaults
  constructor(S, opts = null) {
    this.S = S;
    this.opts = opts;
    this.vel = 0;            // the drag's turn speed
    this.step = null;        // {from, to, t}
    this.keys = new Set();   // "q" / "e" held
    this.tapped = new Set(); // pressed since the last step began
    this.drag = null;        // {x, y, moved}
    this.swallow = false;    // the next contextmenu was a drag's end
  }
  // ---- Q / E
  keyDown(k) { if (k === "q" || k === "e") { this.keys.add(k); this.tapped.add(k); } }   // (a tap shorter than a frame still counts)
  keyUp(k) { this.keys.delete(k); }
  clearKeys() { this.keys.clear(); this.tapped.clear(); }
  nextAmount() {
    const q = this.keys.has("q") || this.tapped.has("q"), e = this.keys.has("e") || this.tapped.has("e");
    this.tapped.clear();
    return q === e ? 0 : q ? -45 : 45;
  }
  // ---- right-drag
  pointerDown(x, y) { this.drag = { x, y, moved: false }; this.swallow = false; }
  pointerMove(x, y, dx) {
    const d = this.drag;
    if (!d) return;
    if (!d.moved && Math.hypot(x - d.x, y - d.y) > CLICK_SLOP) d.moved = true;
    if (d.moved) this.vel += dx * PX_TO_SPEED;
  }
  pointerUp() { if (this.drag?.moved) this.swallow = true; this.drag = null; }
  // the contextmenu after a drag is no click
  takeSwallow() { const s = this.swallow; this.swallow = false; return s; }
  // ---- a frame of dt seconds
  frame(dt) {
    dt = Math.min(Math.max(dt, 0), 0.25);
    if (!this.step) {
      const a = this.nextAmount();
      if (a) this.step = { from: this.S.yaw, to: snap45(this.S.yaw + a), a, t: 0 };
    }
    if (this.step) {
      const st = this.step;
      st.t = Math.min(1, st.t + stepRate(this.sens()) * dt);
      // the shortest way, in the key's own direction
      this.S.yaw = norm(st.from + st.a * ease(st.t));
      if (st.t >= 1) { this.S.yaw = st.to; this.step = null; }
    }
    // (the slide integrated exactly over the frame, so a slow frame turns as far as many fast ones: the desktop's
    // per-frame update at 60 fps comes to the same)
    const k = 1 - Math.exp(-DECAY * dt);
    if (Math.abs(this.vel) > 0.01) this.S.yaw = norm(this.S.yaw + (turnGain(this.sens()) * (this.opts?.get("invertScroll") ? -1 : 1) * this.vel * k) / DECAY);
    this.vel -= this.vel * k;
    if (Math.abs(this.vel) <= 0.01) this.vel = 0;
  }
  sens() { const v = this.opts?.get("cameraSensitivity"); return Number.isFinite(v) ? v : 50; }
  get turning() { return !!this.step || this.vel !== 0; }

  // the page: the canvas's mouse, and a loop
  attach(canvas, now = () => performance.now(), raf = requestAnimationFrame) {
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.button !== 2) return;
      this.pointerDown(e.clientX, e.clientY);
    });
    addEventListener("pointermove", (e) => {
      if (!this.drag || !(e.buttons & 2)) return;
      this.pointerMove(e.clientX, e.clientY, e.movementX || 0);
    });
    addEventListener("pointerup", (e) => { if (e.button === 2) this.pointerUp(); });
    addEventListener("pointercancel", () => { this.drag = null; });
    // before the other right-click handlers (capture): a drag's end opens no menu and uses nothing
    canvas.addEventListener("contextmenu", (e) => {
      if (this.takeSwallow()) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    let last = now();
    const loop = () => { const t = now(); this.frame((t - last) / 1000); last = t; raf(loop); };
    raf(loop);
    return this;
  }
}
