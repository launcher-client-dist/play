// The Christmas Generator in Basile (an ancient pine holding a snow globe, a ring of baubles, bells and a star turning round
// it, a small sleigh with two Reindeer Rats circling inside), as the desktop shows it: only while the server's WorldEffects
// record has bit 3 (net/worldfxrec.js), its own switch on the server, and only then. While it shows:
//   - its three models stand on the lawn's cell (-225, 165) (the assets site's "xmasgen" file: view/xmasgen.js draws them);
//   - the ring turns at RING_DPS and the sleigh at SLEIGH_DPS degrees a second by the clock (the rats first), whatever the
//     frame rate;
//   - the big stock tree that stands there is hidden (its triangles taken out of its full-look chunk: hideMask), and back
//     when it goes;
//   - the 37 cells round the trunk (dx^2 + dz^2 <= 10, whole cells, floor -5) are walls for our own steps, as the server's
//     (it blocks the same cells while the bit is on): wallItems lays them over the walk grid as the solid furniture's walls
//     (world/livewalls.js).
// Bit 3 clear, or no record: Basile as it is. No three.js here: the tests run it.

export const GEN = { x: -225, z: 165, floor: -5, r2: 10 };
export const RING_DPS = 6;      // a turn in 60 s
export const SLEIGH_DPS = -8;   // a turn in 45 s, the other way: the rats ahead of the sleigh
const DAY_MS = 86400000;

// the walled cells [x, floor, z], nearest the trunk first
export function wallCells(g = GEN) {
  const out = [];
  for (let r2 = 0; r2 <= g.r2; r2++) {
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) if (dx * dx + dz * dz === r2) out.push([g.x + dx, g.floor, g.z + dz]);
  }
  return out;
}

// the walls as ground items of the solid furniture's kind (an item lies one over the floor it stands on): none while hidden
const WALLS = wallCells().map(([x, f, z], i) => Object.freeze({ id: `xmasgen:${i}`, itemType: 0, solid: true, pos: Object.freeze({ x, y: f + 1, z }) }));
export function wallItems(on) {
  return on ? WALLS : [];
}
// the world's ground items with the generator's walls after them (for the walk's planner: world/livewalls.js reads `solid`)
export function* withWalls(items, on) {
  yield* items;
  if (on) yield* WALLS;
}

// the yaw (degrees, 0 .. 360) of a part turning dps degrees a second at the clock's ms (the same on every frame of a moment)
export function spinDeg(dps, ms) {
  const d = ((((ms % DAY_MS) / 1000) * dps) % 360 + 360) % 360;
  return d;
}

// The stock thing's triangles in a chunk's mesh: those whose three corners are each one of `verts` (the thing's own
// vertices in the game's axes, x, y, z flat), within tol. positions: the mesh's corners in the game's axes (x, y, z flat);
// index: its triangles (null: every 3 corners). -> Uint8Array, 1 for a triangle of the thing
export function hideMask(positions, index, verts, tol = 0.01) {
  const cell = (v) => Math.floor(v / tol);
  const grid = new Map();
  for (let i = 0; i + 2 < verts.length; i += 3) {
    const k = `${cell(verts[i])},${cell(verts[i + 1])},${cell(verts[i + 2])}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  const nv = (positions.length / 3) | 0, hit = new Uint8Array(nv);
  for (let v = 0; v < nv; v++) {
    const x = positions[3 * v], y = positions[3 * v + 1], z = positions[3 * v + 2];
    const cx = cell(x), cy = cell(y), cz = cell(z);
    search: for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const list = grid.get(`${cx + a},${cy + b},${cz + c}`);
      if (!list) continue;
      for (const i of list) {
        if (Math.abs(verts[i] - x) <= tol && Math.abs(verts[i + 1] - y) <= tol && Math.abs(verts[i + 2] - z) <= tol) { hit[v] = 1; break search; }
      }
    }
  }
  const nt = index ? (index.length / 3) | 0 : (nv / 3) | 0;
  const out = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = index ? index[3 * t] : 3 * t, b = index ? index[3 * t + 1] : 3 * t + 1, c = index ? index[3 * t + 2] : 3 * t + 2;
    out[t] = hit[a] & hit[b] & hit[c];
  }
  return out;
}

// the triangles kept (mask 0) of an index -> a new index array of the same type
export function keptIndex(index, mask) {
  let n = 0;
  for (let t = 0; t < mask.length; t++) if (!mask[t]) n++;
  const out = new index.constructor(n * 3);
  let k = 0;
  for (let t = 0; t < mask.length; t++) {
    if (mask[t]) continue;
    out[k++] = index[3 * t]; out[k++] = index[3 * t + 1]; out[k++] = index[3 * t + 2];
  }
  return out;
}

// The assets site's file (view/xmasgen.js draws from it) when its latest.json names one ("xmasgen":
// "<V>/xmasgen/xmasgen.json"): its JSON with "base" (the folder of its models), or null (a site without it: the generator is
// never drawn; its walls still follow the server's bit)
export async function loadXmasGen(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json()).xmasgen;
  if (!path) return null;
  const url = new URL(path, root);
  const r = await fetchImpl(url.href);
  if (!r.ok) return null;
  const doc = await r.json();
  if (!doc || doc.format !== 1 || !doc.models || !Array.isArray(doc.at)) return null;
  doc.base = new URL("./", url).href;
  return doc;
}
