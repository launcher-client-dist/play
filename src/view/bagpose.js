// A loot bag on the ground as the desktop draws it (view/bags.data.js, from the game's own files): not a model but the
// bag's picture, lying flat and tilted up toward the camera by the camera's pitch x the bag's own share (0.7 to 0.8),
// turned with the camera's yaw, its middle a little over the floor (pitch in degrees x 0.001 x that share x the bag's
// height number), at the bag's own size (16 of its pixels a unit, under its prefab's scales: 0.75 of a cell for 16
// pixels). The big bags' pictures sit inside a 32-pixel sprite whose middle is the pivot, so each picture is moved by
// its own place in it. When a bag appears it hops: a quarter of a second along the game's loot curve, narrowing to half
// its width and rising half a unit of its prefab toward the camera, then back. No DOM, no WebGL.
import { BAGS, LOOT_CURVE, BUMP } from "./bags.data.js";
import { curveAt } from "../world/effectsim.js";

// the bag's picture: its size in cells and its middle's offset from the sprite's pivot, across (right) and along the
// picture's own up, in cells; null for an item that is not a loot bag
export function bagLook(type) {
  const b = BAGS[type];
  if (!b) return null;
  const [x, y, w, h] = b.pic, [rw, rh] = b.rect;
  return { w: w * b.size, h: h * b.size, dx: (x + w / 2 - rw / 2) * b.size, dy: (rh / 2 - (y + h / 2)) * b.size };
}

// the tilt up from flat, in degrees, at the camera's pitch (degrees down from level)
export const bagTilt = (type, pitch) => (BAGS[type] ? pitch * BAGS[type].k : 0);

// the picture's middle (its pivot) over the floor, in cells
export const bagLift = (type, pitch) => (BAGS[type] ? pitch * 0.001 * BAGS[type].k * BAGS[type].h : 0);

// the hop s seconds after the bag appeared: {across: the width's share, up: cells toward the camera along the picture's
// own normal}; null once it is over
export function bagHop(type, s) {
  const b = BAGS[type];
  if (!b || !(s >= 0) || s > BUMP.time) return null;
  const c = Math.min(1, Math.max(0, curveAt(LOOT_CURVE, s / BUMP.time)));
  return { across: 1 + (BUMP.across - 1) * c, up: BUMP.up * c * b.root };
}

// the picture's frame for a camera: its right (the camera's right, level), its up and its normal (toward the camera),
// as plain [x, y, z] in the scene's axes. right: the camera's right; back: the camera's back (both unit vectors)
export function bagFrame(type, right, back) {
  const pitch = (Math.asin(Math.max(-1, Math.min(1, back[1]))) * 180) / Math.PI;
  const t = (bagTilt(type, pitch) * Math.PI) / 180;
  let f = [-back[0], 0, -back[2]];
  const fl = Math.hypot(f[0], f[2]) || 1;
  f = [f[0] / fl, 0, f[2] / fl];
  let r = [right[0], 0, right[2]];
  const rl = Math.hypot(r[0], r[2]) || 1;
  r = [r[0] / rl, 0, r[2] / rl];
  const u = [Math.cos(t) * f[0], Math.sin(t), Math.cos(t) * f[2]];
  const n = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]];
  return { pitch, tilt: (t * 180) / Math.PI, right: r, up: u, normal: n, lift: bagLift(type, pitch) };
}
