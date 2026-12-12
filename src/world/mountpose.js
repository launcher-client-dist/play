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
  const [ox, oy, oz] = offset, [fx, fz] = forward;
  // (the side: the forward turned a quarter, as x forward and z to the side are in the rider's own frame)
  const want = [seat[0] + ox * fx - oz * fz, seat[1] + oy + lift, seat[2] + ox * fz + oz * fx];
  return [want[0] - hips[0], want[1] - hips[1], want[2] - hips[2]];
}

// the mount's walk clip pace: the game's rule for any actor (Movespeed x its scale), held to 0.5 .. 3
export const mountPace = (moveSpeed, moveScale = 0.025) => Math.min(3, Math.max(0.5, (moveSpeed > 0 ? moveSpeed : 35) * moveScale));

// the mount model's turn in the rider's group: the two models face their own ways at rest (world/facing.js), so the mount
// is turned to face where the rider faces (rests: [x, z] forwards; -> radians about y)
export const mountYaw = (mountRest, riderRest) => Math.atan2(mountRest[1], mountRest[0]) - Math.atan2(riderRest[1], riderRest[0]);
