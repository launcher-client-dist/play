// The desktop's see-through under the open sky: with no cube over the character, the levels from three over its feet
// get the dithered hole round the screen's centre only while something stands between the camera and the character.
// Pure (no three.js): the tests run it.
//
// The desktop computes it when the character comes into another cell (its x and z rounded), as it does its level cut:
// - the things between: a sphere of radius 3 swept from the character to the camera on the map's solid pieces, and a
//   walk of 16 steps along that line through the map's grid, taking at each step every cube of the 6 x 6 x 6 block of
//   cells round the line's point (cubes that are drawn and are not a trigger);
// - one of them counts when its place is 2 or more over the character's standing height and, seen from above, more than
//   2 cells nearer the camera than the character is;
// - then the block level is round(y + 19) - 0.1 (the see-through from y + 3 up), else 32 (none).
import { roundToInt, OPEN } from "./levels.js";

export const CAST = { size: 3, steps: 16, over: 2, nearer: 2 };

// the distance to the next whole number along one axis (the desktop's walk: from p, direction d)
function firstT(p, d) {
  if (d > 0) return (Math.floor(p + 1) - p) / d;
  if (d < 0) return (p - Math.floor(p)) / -d;
  return Infinity;
}

// The grid walk from `start` toward `to` (game axes {x, y, z}): every cube cubesAt(x, y, z) gives at the cells probed
// (x, y, z whole: the probe rounded), as {x, y, z} places. cubesAt -> an array of places (or null).
export function voxelCast(start, to, cubesAt, size = CAST.size, steps = CAST.steps) {
  let dx = to.x - start.x, dy = to.y - start.y, dz = to.z - start.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len; dy /= len; dz /= len;
  let tx = firstT(start.x, dx), ty = firstT(start.y, dy), tz = firstT(start.z, dz);
  const sx = Math.abs(1 / dx), sy = Math.abs(1 / dy), sz = Math.abs(1 / dz);
  const out = [];
  for (let s = 0; s < steps; s++) {
    const t = Math.min(tx, ty, tz);
    const px = start.x + dx * t, py = start.y + dy * t, pz = start.z + dz * t;
    for (let i = -size; i < size; i++) for (let j = -size; j < size; j++) for (let k = -size; k < size; k++) {
      const got = cubesAt(roundToInt(px + i), roundToInt(py + j), roundToInt(pz + k));
      if (got) for (const c of got) out.push(c);
    }
    if (tx < ty) { if (tx < tz) tx += sx; else tz += sz; } else if (ty < tz) ty += sy; else tz += sz;
  }
  return out;
}

// Is one of the places between the camera and the character, by the desktop's test? me: the character's standing place,
// cam: the camera's; places: [{x, y, z}]
export function standsBetween(me, cam, places) {
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const mine = flat(cam, me) - CAST.nearer;
  for (const p of places) if (p.y - me.y >= CAST.over && flat(cam, p) < mine) return true;
  return false;
}

// the block level under the open sky: the see-through from y + 3 up while something stands between, else none
export function openBlock(standY, between) {
  return between ? roundToInt(standY + 19) - 0.1 : OPEN;
}

// The map's half of the test: the grid walk from the character toward the camera over the map's cubes. columnAt(x, z)
// -> that cell's cubes ([{y}], the grid's own and the map edits' records: levels.js roofCubes) or null. (The props' solid
// boxes, the sphere's half, are not on the page yet.)
export function gridBetween(me, cam, columnAt) {
  const cols = new Map();
  const cubesAt = (x, y, z) => {
    const k = `${x},${z}`;
    let c = cols.get(k);
    if (c === undefined) { c = columnAt(x, z) || null; cols.set(k, c); }
    if (!c) return null;
    const out = [];
    for (const q of c) if (q.y === y) out.push({ x, y, z });
    return out.length ? out : null;
  };
  return standsBetween(me, cam, voxelCast(me, cam, cubesAt));
}
