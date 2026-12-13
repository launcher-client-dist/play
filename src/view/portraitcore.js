// The Task panel's monster portraits, the pure part (view/portraits.js draws them): which node is the head, what a first
// look of the whole model says to frame, and the camera's turn. As the desktop's: a 192 px picture drawn at twice that
// and averaged down, from the front, 28 degrees to the model's left and 10 above, a 24 degree view.

export const PX = 192;          // the portrait's side (pixels)
export const SS = 2;            // drawn at this many times its side, averaged down
export const LOOK_PX = 256;     // the first look's side
export const FOV = 24;          // degrees, the view's height
export const YAW = -28;         // degrees: the camera to the model's left of straight in front (it looks to the picture's left)
export const PITCH = 10;        // degrees: from a little above

// A node's score as the head, by its name: "Head" or "... Head" 2000, other names with "head" in them 1000, never a tip,
// a top or an end (HeadTop_End, Head_end) or a piece of gear; then the far end of the spine chain (DEF-spine.000 at the
// hips or the tail, its highest number the head; DEF-spine006 as the loader names it) 2 + its number, DEF-spine 1; else 0.
// The highest wins.
export function headScore(name) {
  const l = String(name || "").slice(0, 63).toLowerCase();
  const h = l.indexOf("head");
  if (h >= 0) {
    if (/end|top|tip|nub|gear|band/.test(l)) return 0;
    return l.slice(h) === "head" ? 2000 : 1000;
  }
  if (l.startsWith("def-spine")) {
    if (l.length === 9) return 1;
    const m = /^[._]?(\d+)$/.exec(l.slice(9));   // (the model files' loader drops the dot: DEF-spine006)
    if (m) { const k = +m[1]; return k < 999 ? 2 + k : 0; }
  }
  return 0;
}

// The whole model framed (its box, lo..hi): the box's middle, a half height of 0.8 of its largest side (a box seen from
// the side and above is wider than its side: a cube's corner).
export function wholeFrame(lo, hi) {
  const big = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  return { target: [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), half: 0.8 * big, big };
}

// The box of what is drawn (alpha over a quarter) in a `px` square of alpha values (top row first) -> [x0, y0, x1, y1]
// or null when nothing is.
export function silhouette(alpha, px) {
  let x0 = px, y0 = px, x1 = -1, y1 = -1;
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) if (alpha[y * px + x] > 64) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < x0 ? null : [x0, y0, x1 + 1, y1 + 1];
}

export const CROP = { WHOLE: "whole", UPRIGHT: "upright", BEAST: "beast" };
// The portrait's square in the first look ({cx, cy, s, kind}, pixels), from the silhouette's box and the head's pixel
// (null: none):
//   - upright (clearly taller than wide with the head in its top half, or a little taller with the head high and centred):
//     head and shoulders, a square of 0.58 x the body's height (from the head down: a raised spear left out), the head 42% down;
//   - a beast (the head off its middle: a wolf, a rat, a spider): the head and the chest, a square a little higher than
//     the body (at least 0.6 x its width), from the body's end on the head's side, at the body's middle height;
//   - else (no head, or the head at the middle: a cube, an eye, a mushroom): the whole of it, a little room around.
// More, when the first look gave them (opts): `bones`, the box of the skeleton's bones in the look (a body is upright by its
// bones too: a bow or a staff held out widens what is drawn, never the skeleton), and `headTop`, the highest drawn pixel in
// the head's own column (a head bone low under big hair or a hood: the square takes the whole head in, never cut at its top).
const uprightIn = (b, head) => {
  const w = b[2] - b[0], h = b[3] - b[1], top = head[1] - b[1], dx = head[0] - (b[0] + b[2]) / 2;
  const inside = head[0] >= b[0] - 2 && head[0] <= b[2] + 2 && head[1] >= b[1] - 2 && head[1] <= b[3] + 2;
  // (a man holding a crate or an axe out: less tall for his width, the head still high and centred)
  return inside && top <= 0.5 * h && (h >= 1.2 * w || (h >= 1.05 * w && top <= 0.3 * h && Math.abs(dx) <= 0.2 * w));
};
export function crop(box, head, opts = {}) {
  const w = box[2] - box[0], h = box[3] - box[1], mx = (box[0] + box[2]) / 2, my = (box[1] + box[3]) / 2, big = Math.max(w, h);
  if (head) {
    const dx = head[0] - mx, dy = head[1] - my, off = Math.hypot(dx, dy);
    const inside = head[0] >= box[0] - 2 && head[0] <= box[2] + 2 && head[1] >= box[1] - 2 && head[1] <= box[3] + 2;
    if (inside && (uprightIn(box, head) || (opts.bones && uprightIn(opts.bones, head)))) {
      const body = Math.min(h, 1.15 * (box[3] - head[1])), ht = opts.headTop;
      let s = 0.58 * body;
      if (ht != null && ht < head[1]) s = Math.min(h, Math.max(s, 1.7 * (head[1] - ht)));   // (the whole head, the shoulders under it)
      let top = head[1] - 0.42 * s;
      if (ht != null && ht < head[1]) top = Math.min(top, ht - 0.05 * s);
      return { kind: CROP.UPRIGHT, s, cx: head[0], cy: top + s / 2 };
    }
    if (inside && off > 0.22 * big) {
      const s = Math.min(1.05 * big, Math.max(1.1 * h, 0.6 * w)), m = 0.05 * s;   // (a beast's head bone is often its neck: only its side counts)
      return { kind: CROP.BEAST, s, cy: my, cx: s >= w ? mx : dx > 0 ? box[2] + m - s / 2 : box[0] - m + s / 2 };
    }
  }
  return { kind: CROP.WHOLE, s: 1.08 * big, cx: mx, cy: my };
}

// The camera's way (unit, three's axes: y up, the model facing +z): from in front, YAW to the model's side, PITCH above
// -> the direction the camera looks along.
export function lookDir() {
  const y = (YAW * Math.PI) / 180, p = (PITCH * Math.PI) / 180;
  // (the camera stands at +z turned by YAW about y toward the model's left, +x when it faces +z; it looks back and down)
  return [Math.sin(y) * Math.cos(p), -Math.sin(p), -Math.cos(y) * Math.cos(p)];
}
// The distance that fits a half height in the view
export const distFor = (half) => half / Math.tan((FOV * Math.PI) / 360);
// A square found in a look of `px` (taken at `dist` from its target, the camera's right r and up u) -> the new target's
// offset from the old one (along r and u) and the half height: the square's centre on the target's plane, its half side there.
export function reframe(dist, px, sq) {
  const t = Math.tan((FOV * Math.PI) / 360) * dist;
  return { right: (sq.cx / px * 2 - 1) * t, up: (1 - sq.cy / px * 2) * t, half: (sq.s / px) * t };
}
