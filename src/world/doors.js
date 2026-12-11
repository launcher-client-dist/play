// A door's leaf, apart from the chunk's merged mesh: which doors a chunk has, when a leaf opens, which way it swings, how
// fast. Pure (no three.js): view/scene.js draws what this decides.
//
// The assets site's doors file (latest.json "doors"): {format, prefabs: {name: {glb, pivot, axis, right, fwd, locked,
// upward}}, instances: [[prefab index, x, y, z, rx, ry, rz], ...] (the prefab list's order)}. A chunk file made with the
// doors has each leaf shut as its own material named "door": the page drops those parts and draws the leaves of this file
// in their place; an older chunk file (no such part) keeps its doors as they are, shut, and nothing is drawn twice.
//
// The desktop's door (measured on 0.2.18 in the sandbox): a door that is not locked opens while any body (a player, ours
// too, a creature) stands within about a cell and a half of it, across it, and shuts again when none does. The leaf turns
// 90 degrees about its hinge, away from the first body that opened it, and keeps that side after (a body from the other
// side later finds it swinging toward itself; seen on four doors, both ways: the shop door, -215/194, -153/169,
// -267/144); both leaves of a double door swing to the same side. In about three frames whatever the frame rate (about
// 40 degrees a frame, at 30 and at 120 frames a second), and back the same way. A locked door never opens by itself: when
// the server lets a player through it (its door effect, 94, at the door's cell), it is open at once and shuts as above once
// nobody is by it.

export const OPEN_DEG = 90;
export const STEP_DEG = 40;      // a frame's turn, opening or shutting
export const REACH = 1.5;        // across the door, from its cell's centre line (cells)
// along it: from its own cell to the next one on the leaf's free side (the prefab's +x; a double door's two leaves both
// open for a body in either cell: B at -206 opened the -207 leaf too, while B at -205, past the -206 leaf's hinge, opened
// neither)
export const ALONG_FROM = -0.55, ALONG_TO = 1.05;
export const RISE = 2.0;         // up or down
export const USE_DOOR_EFFECT = 94;

// (the lids' own helpers: world/lids.js)
export { eulerMatrix, chunkKey, byChunk, swingMatrix } from "./lids.js";
import { eulerMatrix, swingMatrix } from "./lids.js";

// a world point -> the door instance's own frame (row: [i, x, y, z, rx, ry, rz])
export function toDoorFrame(row, p) {
  const R = eulerMatrix(row[4], row[5], row[6]);
  const d = [p.x - row[1], p.y - row[2], p.z - row[3]];
  return [0, 1, 2].map((j) => R[0][j] * d[0] + R[1][j] * d[1] + R[2][j] * d[2]);   // (R transposed: R is a rotation)
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// whether a body at world point p stands by the door (info: its prefab's entry)
export function byDoor(row, info, p) {
  if (!p) return false;
  const l = toDoorFrame(row, p);
  if (Math.abs(l[1]) > RISE) return false;
  const fwd = info.fwd || [0, 0, 1], right = info.right || [1, 0, 0];
  const a = dot(l, right);
  return Math.abs(dot(l, fwd)) <= REACH && a >= ALONG_FROM && a <= ALONG_TO;
}

// the angle a frame later, toward `target`
export function stepAngle(angle, target) {
  if (angle < target) return Math.min(target, angle + STEP_DEG);
  if (angle > target) return Math.max(target, angle - STEP_DEG);
  return angle;
}

// which way the leaf turns (+1 or -1 times the prefab's axis) to swing away from a body: the leaf's centre (prefab frame,
// shut) turned each way, the one farther from the body wins (the body in the door's own frame: toDoorFrame)
export function sideAway(info, centre, body) {
  const at = (s) => {
    const m = swingMatrix(info.pivot, info.upward ? info.right : info.axis, s * OPEN_DEG);
    return [0, 1, 2].map((i) => m[i] * centre[0] + m[4 + i] * centre[1] + m[8 + i] * centre[2] + m[12 + i]);
  };
  const d = (q) => Math.hypot(q[0] - body[0], q[2] - body[2]);
  return d(at(1)) >= d(at(-1)) ? 1 : -1;
}

// One frame of one door: {angle, side, sided, held} and the bodies by it now (their points in the door's frame, the nearest
// first) -> the next {angle, side, sided, held}. sided: the side was picked (the first opening) and stays; held: opened
// by the server's door effect (a locked door), kept open until nobody is by it.
export function doorFrame(state, info, bodies, centre) {
  let { angle = 0, side = 1, sided = false, held = false } = state || {};
  const someone = bodies.length > 0;
  if (held && !someone) held = false;
  const want = (info.locked ? held : someone || held) ? OPEN_DEG : 0;
  if (want > 0 && !sided && someone) { side = sideAway(info, centre, bodies[0]); sided = true; }
  angle = stepAngle(angle, want);
  return { angle, side, sided, held };
}

// the door instance at an effect's place (its cell): the nearest root within a cell across and 1.5 up or down; -> row
// index, or -1
export function doorAt(doc, rows, pos) {
  if (!doc || !pos) return -1;
  let best = -1, bd = 1.1;
  for (const i of rows ?? doc.instances.keys()) {
    const r = doc.instances[i];
    const dy = Math.abs(r[2] - pos.y), d = Math.hypot(r[1] - pos.x, r[3] - pos.z);
    if (dy <= 1.5 && d < bd) { bd = d; best = i; }
  }
  return best;
}
