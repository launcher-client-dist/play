// The desktop's cave count (0..100): how much of a cave the character stands in, which sets its light (over 0 the
// colours ease toward the cave's) and its torches (over 50 they light). A roof, a gate or a bridge alone never counts:
// only the map's dark markers (placed in rooms and caves) and the chunk's light cut (the height under which it is
// under ground). Pure (no three.js): the tests run it.
//
// Each of the 9 cells round the character (x and z one cell either way, its own included), taken at its feet - drop,
// adds `per` when a dark marker stands in that column above the cell holding that point (so not in the floor it
// stands on) and at most `up` over it, or when the feet - drop are at or under that cell's chunk light cut; at most
// `max`.
import { chunkOfCell, lightCut } from "../world/bigmap.js";
import { roundToInt } from "./levels.js";

export const CAVE_RULE = { per: 12, max: 100, up: 4, drop: 0.5 };

// render.json's "dark" runs ([[x, y, z, length], ...] along x) -> a map "x,z" -> the markers' heights in that column
export function darkColumns(dark) {
  const out = new Map();
  for (const [x0, y, z, n] of (dark && dark.runs) || []) {
    for (let x = x0; x < x0 + n; x++) {
      const k = `${x},${z}`, ys = out.get(k);
      if (ys) ys.push(y); else out.set(k, [y]);
    }
  }
  return out;
}

// pos: the character's place (game axes, y its standing height); columns: darkColumns(); cutAt(x, z): the light cut of
// the chunk holding (x, z) (default: the big map's); rule: the render file's (default CAVE_RULE)
export function caveCount(pos, columns, cutAt = (x, z) => lightCut(...chunkOfCell(x, z)), rule = CAVE_RULE) {
  let n = 0;
  const y = pos.y - rule.drop, lo = roundToInt(y) + 1, hi = roundToInt(y + rule.up);
  for (let i = -1; i <= 1; i++) {
    for (let k = -1; k <= 1; k++) {
      const x = pos.x + i, z = pos.z + k;
      const ys = columns && columns.get(`${roundToInt(x)},${roundToInt(z)}`);
      if ((ys && ys.some((h) => h >= lo && h <= hi)) || y <= cutAt(x, z)) n += rule.per;
    }
  }
  return Math.min(n, rule.max);
}
