// The body's walk against the map, as the desktop moves it before it sends a step: the desktop moves its body (a circle
// RADIUS wide) and sends a step only when it moved more than DEAD_STOP. The page does the same on the map's grid
// (world/path.js): a cell the body's own cell has no way into is a box the body is pushed out of (sliding along it), and a
// step that moves the body less than DEAD_STOP is not sent at all, nor drawn.
import { layerNear } from "./path.js";

export const RADIUS = 0.375;     // the body's radius (the server's and the desktop's)
export const DEAD_STOP = 0.01;   // a step that moves the body less than this is not sent (the desktop's rule)
const SAME_POINT = 1e-5;

// the distance from (x, z) to the box centred (cx, cz), size (sx, sz), and the box's point nearest it
function nearest(x, z, cx, cz, sx, sz) {
  const px = Math.min(Math.max(x, cx - sx / 2), cx + sx / 2), pz = Math.min(Math.max(z, cz - sz / 2), cz + sz / 2);
  return [Math.hypot(x - px, z - pz), px, pz];
}

// a circle of radius r (RADIUS) at (x, z) pushed out of the box centred (cx, cz), size (sx, sz), along the line from the
// box's closest point; unchanged when it does not reach the box, or when its centre is inside it
export function push(x, z, cx, cz, sx, sz, r = RADIUS) {
  const [d, px, pz] = nearest(x, z, cx, cz, sx, sz);
  if (d >= r || d <= SAME_POINT) return [x, z];
  return [x + ((x - px) / d) * (r - d), z + ((z - pz) / d) * (r - d)];
}

const AROUND = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const BIT = { "0,1": 1, "1,0": 2, "0,-1": 4, "-1,0": 8 };   // the grid's exits: the server's own walk steps N E S W

// the layer a body on layer l of (x, z) walks onto by a side step (dx, dz): the server's walk has a step that way (its
// exit), onto the neighbour's floor nearest l's height (a drop to a lower floor included); the neighbour with no floor
// known: l's own. -> a layer, or null (no step that way)
function sideStep(cellAt, x, z, l, dx, dz) {
  if (!l || !(l.exits & BIT[`${dx},${dz}`])) return null;
  let best = null;
  for (const c of cellAt(x + dx, z + dz)?.layers || []) if (!best || Math.abs(c.stand - l.stand) < Math.abs(best.stand - l.stand)) best = c;
  return best || l;
}

// the cells around the body's cell (x, z) at standing height y that it cannot be in: a side the server's walk has no step
// to from the body's floor, a corner reached by neither side. A cell not loaded, or a body on no known floor, blocks nothing (the grid cannot judge
// there: the server will). -> [[cx, cz], ...]
export function blockedAround(cellAt, x, z, y) {
  const cx = Math.round(x), cz = Math.round(z);
  const l = layerNear(cellAt(cx, cz), y);
  if (!l) return [];
  const out = [];
  for (const [dx, dz] of AROUND) {
    if (!cellAt(cx + dx, cz + dz)) continue;
    if (!dx || !dz) {
      if (!sideStep(cellAt, cx, cz, l, dx, dz)) out.push([cx + dx, cz + dz]);
      continue;
    }
    const a = sideStep(cellAt, cx, cz, l, dx, 0), b = sideStep(cellAt, cx, cz, l, 0, dz);
    const viaA = a && sideStep(cellAt, cx + dx, cz, a, 0, dz), viaB = b && sideStep(cellAt, cx, cz + dz, b, dx, 0);
    if (!viaA && !viaB) out.push([cx + dx, cz + dz]);
  }
  return out;
}

// where one step from `from` ({x, y, z}) by (dx, dz) x len leaves the body -> {x, z}. The boxes are the ones around the
// cell it starts in. A box the body already reaches into where it stands (the game's wall there is thinner than the
// grid's full cell, and the body stands nearer) keeps it at that distance: it may slide along or move away, never
// further in, and is never pushed back by the grid.
export function moveBody(cellAt, from, dx, dz, len) {
  let x = from.x + dx * len, z = from.z + dz * len;
  const blocked = blockedAround(cellAt, from.x, from.z, from.y), cx = Math.round(from.x), cz = Math.round(from.z);
  const has = (bx, bz) => blocked.some(([ax, az]) => ax === bx && az === bz);
  for (const [bx, bz] of blocked) {
    let ccx = bx, ccz = bz, sx = 1, sz = 1;
    if (bx !== cx && bz !== cz) {
      // (a corner box beside a side box of ours is the same straight wall going on: that side box covers it)
      if (has(bx, cz) || has(cx, bz)) continue;
    } else if (bx !== cx) {
      // a side box to the east or west: one box with the corner cells of the same wall beside it (a straight face)
      const lo = has(bx, cz - 1) ? cz - 1 : cz, hi = has(bx, cz + 1) ? cz + 1 : cz;
      ccz = (lo + hi) / 2; sz = hi - lo + 1;
    } else {
      const lo = has(cx - 1, bz) ? cx - 1 : cx, hi = has(cx + 1, bz) ? cx + 1 : cx;
      ccx = (lo + hi) / 2; sx = hi - lo + 1;
    }
    const [d0] = nearest(from.x, from.z, ccx, ccz, sx, sz);
    [x, z] = push(x, z, ccx, ccz, sx, sz, Math.min(RADIUS, d0));
  }
  return { x, z };
}
