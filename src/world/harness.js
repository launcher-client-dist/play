// A saddle's harness, its geometry (pure: view/gear.js applies it, the tests read it), as the desktop draws it.
// The harness is a skinned mesh whose straps run from anchors on the mount to the cart's handles. Its own bones sit under the
// mount's model node at identity, so each bone's local transform IS the move it gives its vertices, in the model's space (+x
// right, +y up, +z forward for the Bear):
//   an end bone    one handle's end (left, right): the cart's move from the rest frame the harness was made at to where the cart
//                  is drawn now, so the loop round the handle and the straps' ends never leave it while the handle is outside the
//                  mount's flank. A handle that went into the flank (the cart turned to its limit: its crossbar is narrower than the
//                  Bear) leaves its end on the flank (the flank's half width there plus a margin), slid at most `back` / `fwd` from
//                  its rest place, turned back toward the mount's own axes;
//   a strap's bone its middle: a strap is a quadratic Bezier whose vertices are weighted (1-t)^2 to its anchor's bones,
//                  2t(1-t) to this bone and t^2 to its end bone, so the strap is the Bezier through the three. The middle control
//                  point: the chord's middle, plus the rest bow turned as the anchor's bone turned, plus a sag straight down when the
//                  ends came closer than at rest (the arc kept as long as the strap; at most 0.40 m); a taut strap stretches, never
//                  shortens. Its turn: halfway between the anchor's and the cart's.
// Vectors [x, y, z], quaternions [x, y, z, w]; a transform {pos, rot}: rotate, then move.

const SAG_STEPS = 18, ARC_SEGS = 12, SLIDE_EASE = 0.12, BURY_EASE = 0.03, SAG_MOST = 0.4;

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
export function qmul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz];
}
export const qconj = ([x, y, z, w]) => [-x, -y, -z, w];
export const qnorm = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
export function qrot(q, v) {
  const u = [q[0], q[1], q[2]], t = scale([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], 2);
  return add(add(v, scale(t, q[3])), [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]);
}
export function qslerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (d < 0) { b = b.map((v) => -v); d = -d; }
  if (d > 0.9995) return qnorm(a.map((v, i) => v + (b[i] - v) * t));
  const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
  return a.map((v, i) => v * wa + b[i] * wb);
}
const IDENT = [0, 0, 0, 1];
export const apply = (x, p) => add(x.pos, qrot(x.rot, p));

export function bez(p0, p1, p2, t) {
  const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1], a * p0[2] + b * p1[2] + c * p2[2]];
}
export function arcLength(p0, p1, p2) {
  let l = 0, a = p0;
  for (let k = 1; k <= ARC_SEGS; k++) { const b = bez(p0, p1, p2, k / ARC_SEGS); l += len(sub(b, a)); a = b; }
  return l;
}
// the middle control point of a strap from p0 to p2 bowed by `bend`, lowered along `down` (unit) until its arc is `length` long
// when it is shorter (slack) -> {p, sag}
export function strapMid(p0, p2, bend, down, length) {
  const base = add(scale(add(p0, p2), 0.5), bend);
  if (arcLength(p0, base, p2) >= length - 5e-4) return { p: base, sag: 0 };
  let lo = 0, hi = length;
  for (let k = 0; k < SAG_STEPS; k++) {
    const h = 0.5 * (lo + hi);
    if (arcLength(p0, add(base, scale(down, h)), p2) < length) lo = h; else hi = h;
  }
  return { p: add(base, scale(down, lo)), sag: lo };
}
// the cart's move: its root now (pos, rot: the model's space) against its rest frame
export function cartDelta(nowPos, nowRot, restPos, restRot) {
  const rot = qnorm(qmul(nowRot, qconj(restRot)));
  return { rot, pos: sub(nowPos, qrot(rot, restPos)) };
}
// the flank's half width at z (its table linear between rows, its ends held)
export function flankAt(fl, z) {
  const w = fl.w, f = (z - fl.z0) / fl.dz;
  if (f <= 0) return w[0];
  if (f >= w.length - 1) return w[w.length - 1];
  const i = Math.floor(f), t = f - i;
  return w[i] + (w[i + 1] - w[i]) * t;
}
// one end bone: cart the cart's move, handle that handle's rest point -> {pos, rot, depth (how far the handle is inside the flank)}
export function endBone(cart, handle, fl) {
  const h = apply(cart, handle), side = handle[0] < 0 ? -1 : 1;
  const d = flankAt(fl, h[2]) + fl.margin - side * h[0];
  if (d <= 0) return { ...cart, depth: 0 };
  const k = d < BURY_EASE ? d / BURY_EASE : 1;
  let z = Math.min(Math.max(h[2], handle[2] - fl.back), handle[2] + fl.fwd);
  z = h[2] + (z - h[2]) * (d < SLIDE_EASE ? d / SLIDE_EASE : 1);
  const p = [side * (flankAt(fl, z) + fl.margin), h[1], z];
  if (side * p[0] < side * h[0]) p[0] = h[0];   // (never pulled inward)
  const rot = qslerp(cart.rot, IDENT, 0.7 * k);
  return { rot, pos: sub(p, qrot(rot, handle)), depth: d };
}
// one strap's middle bone: r0, r1, r2 its rest control points, length its arc; p0Now its anchor now, qFront the anchor's main bone's
// turn from rest (both the model's space); end its end bone; down gravity in the model's space (unit) -> {pos, rot, sag, stretch}
export function strapBone(r0, r1, r2, length, p0Now, qFront, end, down) {
  const p2 = apply(end, r2);
  const bend = qrot(qFront, sub(r1, scale(add(r0, r2), 0.5)));
  let { p: p1, sag } = strapMid(p0Now, p2, bend, down, length);
  if (sag > SAG_MOST) { p1 = sub(p1, scale(down, sag - SAG_MOST)); sag = SAG_MOST; }
  const rot = qslerp(qFront, end.rot, 0.5);
  return { rot, pos: sub(p1, qrot(rot, r1)), sag, stretch: len(sub(p2, p0Now)) / Math.max(length, 1e-4) };
}
