// The desktop camera's zoom, matched to the desktop client 0.2.9. Its zoom t runs
// 0..1 and starts at 0 (the farthest: the view the page draws at zoom 1); the wheel adds 6 * dt per notch
// (about 0.1 a notch at 60 fps), clamped to 0..1. At t the camera sits at lerp(start, maxPos, t) + t * backRange *
// (0, -0.1, -1) in the pivot's space and its pitch is lerp(start pitch, maxRot.x, t * zoomRange). There is no zoom out
// past t = 0: the page's old 2.5 had no desktop twin.
// (the game camera's start numbers live here, no imports: the unit tests load this file without three.js; scene.js re-exports them)
export const FOV = 24.99, PITCH = 56.976, EYE_UP = 26.117, EYE_BACK = 16.344;

export const DESK = {
  startPitch: 57,                 // startRotx (the page's PITCH 56.976 is the same angle, measured)
  camDistance: 30,                // the start position: camDistance along the pitch, from the pivot
  maxPos: { up: 12, back: 6 },    // maxPos (0, 12, -6)
  backRange: 6,                   // z * backRange * (0, -0.1, -1) is added to it
  maxRotX: 16.5,                  // maxRot.x
  zoomRange: 0.35,                // the angle blends by t * zoomRange only
  wheelRate: 6,                   // per second, per scroll notch
};
const sin = (d) => Math.sin((d * Math.PI) / 180), cos = (d) => Math.cos((d * Math.PI) / 180);
const START_UP = DESK.camDistance * sin(DESK.startPitch), START_BACK = DESK.camDistance * cos(DESK.startPitch);

// t (0 farthest .. 1 closest) -> the eye in the page's own numbers (EYE_UP / EYE_BACK are t = 0) and the look pitch
export function eyeAt(t) {
  t = Math.min(1, Math.max(0, t));
  return {
    up: EYE_UP + (DESK.maxPos.up - START_UP) * t - 0.1 * DESK.backRange * t,
    back: EYE_BACK + (DESK.maxPos.back - START_BACK) * t + DESK.backRange * t,
    pitch: PITCH + (DESK.maxRotX - DESK.startPitch) * DESK.zoomRange * t,
  };
}
export const distAt = (t) => { const e = eyeAt(t); return Math.hypot(e.up, e.back); };
// the page's zoom is the eye's distance as a share of t = 0's: 1 at the start, ZOOM_MIN at the closest the desktop goes
export const ZOOM_MAX = 1;
export const ZOOM_MIN = distAt(1) / distAt(0);
export const clampZoom = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
// the zoom -> t (the path between the two ends is a straight line, so distance is near-linear in t)
export const tOf = (zoom) => (ZOOM_MAX - clampZoom(zoom)) / (ZOOM_MAX - ZOOM_MIN);
export const zoomOf = (t) => ZOOM_MAX - Math.min(1, Math.max(0, t)) * (ZOOM_MAX - ZOOM_MIN);
// one wheel notch (deltaY > 0: toward you = out, as the page's wheel always did), at the desktop's 60 fps step
export const WHEEL_STEP = DESK.wheelRate / 60;
export const wheelZoom = (zoom, deltaY) => zoomOf(tOf(zoom) + (deltaY > 0 ? -WHEEL_STEP : WHEEL_STEP));
