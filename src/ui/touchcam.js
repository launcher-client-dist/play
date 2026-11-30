// The camera under two fingers (a touch device): pinch to zoom, twist to turn. The zoom keeps the desktop's range (view/deskzoom.js);
// the turn follows the fingers and, when they lift, settles on the nearest 45-degree step (the keys' Q/E steps: the
// view the game shows). One finger is the walk's (ui/touchwalk.js). A quick tap of two still fingers is onTwoTap(x, y)
// (the spot between them: the page's pointing, ui/point.js).

import { ZOOM_MIN, ZOOM_MAX } from "../view/deskzoom.js";
export { ZOOM_MIN, ZOOM_MAX };

// two fingers' gesture -> the camera: zoom by the spread's ratio (fingers apart = closer), yaw by the twist
export function gesture(start, now, from) {
  const d0 = Math.hypot(start[1].x - start[0].x, start[1].y - start[0].y) || 1;
  const d1 = Math.hypot(now[1].x - now[0].x, now[1].y - now[0].y) || 1;
  const a0 = Math.atan2(start[1].y - start[0].y, start[1].x - start[0].x);
  const a1 = Math.atan2(now[1].y - now[0].y, now[1].x - now[0].x);
  let turn = ((a1 - a0) * 180) / Math.PI;
  turn = ((turn + 540) % 360) - 180;
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, from.zoom * (d0 / d1)));
  return { zoom, yaw: (((from.yaw - turn) % 360) + 360) % 360 };
}
export const TWO_TAP_MS = 250, TWO_TAP_MOVE = 12;   // a two-finger tap: both down and up within this, moved under this
export const snapYaw = (yaw) => ((Math.round(yaw / 45) * 45) % 360 + 360) % 360;

export class TouchCam {
  constructor(canvas, view, { onTwoTap = null } = {}) {
    this.view = view;
    this.onTwoTap = onTwoTap;
    this.fingers = new Map();   // pointerId -> {x, y}
    this.start = null;          // {pts: [a, b], zoom, yaw}
    const opts = { passive: false };
    canvas.addEventListener("pointerdown", (e) => this.down(e), opts);
    canvas.addEventListener("pointermove", (e) => this.move(e), opts);
    for (const t of ["pointerup", "pointercancel"]) canvas.addEventListener(t, (e) => this.up(e), opts);
  }
  pts() { return [...this.fingers.values()].slice(0, 2).map((p) => ({ ...p })); }
  down(e) {
    if (e.pointerType !== "touch") return;
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.fingers.size === 2) { this.start = { pts: this.pts(), zoom: this.view.S.zoom, yaw: this.view.S.yaw, at: Date.now() }; this.moved = 0; }
  }
  move(e) {
    if (!this.fingers.has(e.pointerId)) return;
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!this.start || this.fingers.size < 2) return;
    const now = this.pts();
    this.moved = Math.max(this.moved || 0, ...now.map((p, i) => Math.hypot(p.x - this.start.pts[i].x, p.y - this.start.pts[i].y)));
    const g = gesture(this.start.pts, this.pts(), this.start);
    this.view.S.zoom = g.zoom;
    this.view.S.yaw = g.yaw;
  }
  up(e) {
    if (!this.fingers.delete(e.pointerId)) return;
    if (this.start && this.fingers.size < 2) {
      const [a, b] = this.start.pts;
      if (this.onTwoTap && Date.now() - this.start.at <= TWO_TAP_MS && (this.moved || 0) < TWO_TAP_MOVE) {
        this.view.S.zoom = this.start.zoom;   // (a tap, not a pinch: the camera as it was)
        this.onTwoTap((a.x + b.x) / 2, (a.y + b.y) / 2);
      }
      this.view.S.yaw = snapYaw(this.view.S.yaw);
      this.start = null;
    }
  }
  get active() { return !!this.start; }
}
