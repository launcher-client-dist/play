// The riding pose's maths, as the desktop seats a rider (pure: the scene applies it, the tests read it).
// A rider and its mount are two models drawn together: the mount's model stands under the rider and walks its own walk;
// the rider plays its idle (the mount walks, not the rider), sits with its hips on the mount's seat point and its legs
// in the seated pose. Quaternions are [x, y, z, w], in the models' own axes (the game's, as the actors' files keep them).
import { MOUNTS, RIDER_LIFTS } from "./mounts.data.js";

const D2R = Math.PI / 180;

// a mount id -> its definition (null: none, or one the page does not know: the rider is drawn on foot)
export const mountDef = (id) => (id ? MOUNTS[id] || null : null);

// the name a bone has in the page's models (the loader drops the dots: "DEF-spine.006" -> "DEF-spine006")
export const boneName = (n) => String(n).replace(/[.\s[\]:/]/g, "");

export function qmul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
const axisQ = (i, deg) => { const h = deg * D2R / 2, q = [0, 0, 0, Math.cos(h)]; q[i] = Math.sin(h); return q; };
// the game's Euler rotation (degrees): about z first, then x, then y (q = qy * qx * qz)
export const eulerZXY = ([x, y, z]) => qmul(qmul(axisQ(1, y), axisQ(0, x)), axisQ(2, z));
// a leg bone's seated rotation: its rest rotation, then the definition's angles
export const seatedRotation = (rest, deg) => qmul(rest, eulerZXY(deg));

// how much higher a body sits for its clothing (armour plates, skirts reach under the hips)
export function riderLift(actorType, female, variant) {
  for (const l of RIDER_LIFTS) {
    if (l.actorType === actorType && l.female === !!female && (l.variant === "*" || l.variant === (variant | 0))) return l.dy;
  }
  return 0;
}

// The rider's shift (in its group's space): its hips go to the seat point plus the hips' offset (raised for its clothing).
// seat, hips: where the mount's seat point and the rider's hip bone are now; forward: the rider's forward [x, z] in that
// space (the offset's x along it, its z to the side). -> [dx, dy, dz] to add to the rider's model.
export function seatShift(seat, hips, offset, forward = [1, 0], lift = 0) {
  // (the side: the forward turned a quarter, as x forward and z to the side are in the rider's own frame)
  const o = riderFrame(offset, forward);
  const want = [seat[0] + o[0], seat[1] + o[1] + lift, seat[2] + o[2]];
  return [want[0] - hips[0], want[1] - hips[1], want[2] - hips[2]];
}

// the mount's walk clip pace: the game's rule for any actor (Movespeed x its scale), held to 0.5 .. 3
export const mountPace = (moveSpeed, moveScale = 0.025) => Math.min(3, Math.max(0.5, (moveSpeed > 0 ? moveSpeed : 35) * moveScale));

// ---- the rider's free hands reaching for the seat (two-bone IK), as the desktop places them
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
};
const norm3 = (a) => { const l = v3.len(a); return l > 1e-6 ? v3.scale(a, 1 / l) : [0, 0, 0]; };
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const qconj = ([x, y, z, w]) => [-x, -y, -z, w];
export const qnorm = (q) => { const l = Math.hypot(...q); return l > 1e-6 ? q.map((v) => v / l) : [0, 0, 0, 1]; };
export function qrot(q, v) {   // q * v
  const u = [q[0], q[1], q[2]], t = v3.scale(v3.cross(u, v), 2);
  return v3.add(v3.add(v, v3.scale(t, q[3])), v3.cross(u, t));
}
function qaxis(axis, angle) {
  const a = norm3(axis), s = Math.sin(angle / 2);
  return v3.len(a) < 0.5 ? [0, 0, 0, 1] : [a[0] * s, a[1] * s, a[2] * s, Math.cos(angle / 2)];
}
function qfromTo(from, to) {   // the shortest turn taking direction `from` to `to`
  const f = norm3(from), t = norm3(to), d = v3.dot(f, t);
  if (v3.len(f) < 0.5 || v3.len(t) < 0.5 || d > 1 - 1e-7) return [0, 0, 0, 1];
  if (d < -1 + 1e-7) { let ax = v3.cross([1, 0, 0], f); if (v3.len(ax) < 1e-3) ax = v3.cross([0, 1, 0], f); return qaxis(ax, Math.PI); }
  const c = v3.cross(f, t);
  return qnorm([c[0], c[1], c[2], 1 + d]);
}
// Two joints bent so the chain's end reaches the target: a, b, c the root's, middle joint's and end's places; aRot, bRot the root's and the
// middle joint's rotations (all in one frame); t the target; pole a direction the middle joint bends toward. Bend the middle joint to the
// length the target asks, swing the chain onto the target, turn it about the root-to-target line so the middle joint lies toward the pole.
// A target out of reach straightens the chain toward it. -> [aRot', bRot'] (the end keeps its own local turn), or null (a bone of no length).
export function twoBoneIK(a, b, c, aRot, bRot, t, pole) {
  const lab = v3.len(v3.sub(b, a)), lcb = v3.len(v3.sub(c, b));
  if (lab < 1e-6 || lcb < 1e-6 || v3.len(v3.sub(t, a)) < 1e-4) return null;
  const lat = clamp(v3.len(v3.sub(t, a)), 1e-4, lab + lcb - 1e-4);
  const ang = (p, q) => Math.acos(clamp(v3.dot(norm3(p), norm3(q)), -1, 1));
  const ac0 = ang(v3.sub(c, a), v3.sub(b, a)), ba0 = ang(v3.sub(a, b), v3.sub(c, b));
  const ac1 = Math.acos(clamp((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat), -1, 1));
  const ba1 = Math.acos(clamp((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb), -1, 1));
  let axis = v3.cross(v3.sub(c, a), v3.sub(b, a));
  if (v3.len(axis) < 1e-5) axis = v3.cross(v3.sub(c, a), v3.len(pole) > 1e-6 ? pole : [0, 1, 0]);
  if (v3.len(axis) < 1e-5) axis = v3.cross(v3.sub(c, a), [1, 0, 0]);
  const r0 = qaxis(axis, ac1 - ac0), r1 = qaxis(axis, ba1 - ba0);
  let an = qnorm(qmul(r0, aRot)), bn = qnorm(qmul(r1, qmul(r0, bRot)));
  let b1 = v3.add(a, qrot(qmul(an, qconj(aRot)), v3.sub(b, a)));
  const c1 = v3.add(b1, qrot(bn, qrot(qconj(bRot), v3.sub(c, b))));
  const r2 = qfromTo(v3.sub(c1, a), v3.sub(t, a));
  an = qnorm(qmul(r2, an)); bn = qnorm(qmul(r2, bn));
  b1 = v3.add(a, qrot(r2, v3.sub(b1, a)));
  if (v3.len(pole) > 1e-6) {
    const ax = norm3(v3.sub(t, a));
    let eb = v3.sub(b1, a), ep = pole;
    eb = v3.sub(eb, v3.scale(ax, v3.dot(eb, ax))); ep = v3.sub(ep, v3.scale(ax, v3.dot(ep, ax)));
    if (v3.len(eb) > 1e-5 && v3.len(ep) > 1e-5) {
      const r3 = qaxis(ax, Math.atan2(v3.dot(v3.cross(eb, ep), ax), v3.dot(eb, ep)));
      an = qnorm(qmul(r3, an)); bn = qnorm(qmul(r3, bn));
    }
  }
  return [an, bn];
}
// A point given in the rider's own axes (x ahead, y up, z to its left), in its group's space: forward [x, z] is where the rider faces
export function riderFrame([x, y, z], forward = [1, 0]) {
  const [fx, fz] = forward;
  return [x * fx - z * fz, y, x * fz + z * fx];
}
// a weight easing toward 1 (on) or 0 over `seconds` (~99% of the way), frame-rate independent
export const easeTo = (cur, on, dt, seconds = 0.15) => (dt <= 0 ? cur : cur + ((on ? 1 : 0) - cur) * (1 - Math.exp(-dt * 4.6 / seconds)));
export function qslerp(a, b, t) {
  t = clamp(t, 0, 1);
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (d < 0) { b = b.map((v) => -v); d = -d; }
  if (d > 0.9995) return qnorm(a.map((v, i) => v + (b[i] - v) * t));
  const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
  return a.map((v, i) => v * wa + b[i] * wb);
}

// the mount model's turn in the rider's group: the two models face their own ways at rest (world/facing.js), so the mount
// is turned to face where the rider faces (rests: [x, z] forwards; -> radians about y)
export const mountYaw = (mountRest, riderRest) => Math.atan2(mountRest[1], mountRest[0]) - Math.atan2(riderRest[1], riderRest[0]);
