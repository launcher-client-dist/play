// Basile's Christmas decoration, the rules (no page, no three.js; view/xmasdecor.js draws it). The decoration is the
// desktop's: 1,934 walk-through decors (trees with presents, lanterns, nutcrackers, angels, snowmen, wreaths, garlands,
// strings of lights) that both clients show only while the server's WorldEffects bit 4 is on (net/worldfxrec.js decor;
// world/state.js xmasDecor). Nothing of it blocks a step: decors have no collision, on the desktop or on the server.
//
// The assets file (world/assets-cache.js loadXmasDecor): {"models": {"<tile id>": "<name>"}, "rows": [[id, x, y, z, rot],
// ...]}: each row's prop stands with its root at the cube's centre (x, y, z), turned rot degrees about the upright axis as
// the desktop turns a decor. The rows are drawn in groups, one per prop and map chunk (16 x 16 cells, the chunks' own
// split): a group's instances share one draw a model part, and a group off the screen is not drawn at all.

export const CHUNK = 16;

// the map chunk a cell lies in (the chunks' own split: chunk a covers x 16a - 8 .. 16a + 7)
export const chunkOf = (x, z) => [Math.floor((x + 8) / CHUNK), Math.floor((z + 8) / CHUNK)];

// rows -> Map "<id>|<a>_<b>" -> {id, chunk: "a_b", rows: [[x, y, z, rot], ...]} (rows of a tile the file has no model
// for are left out: never drawn)
export function groupRows(rows, models = null) {
  const out = new Map();
  for (const r of rows || []) {
    if (!Array.isArray(r) || r.length < 4) continue;
    const [id, x, y, z, rot = 0] = r;
    if (models && !models[String(id)]) continue;
    const [a, b] = chunkOf(x, z);
    const key = `${id}|${a}_${b}`;
    let g = out.get(key);
    if (!g) out.set(key, (g = { id, chunk: `${a}_${b}`, rows: [] }));
    g.rows.push([x, y, z, rot]);
  }
  return out;
}

// a row's placement as a column-major 4 x 4 matrix (three.js Matrix4.elements): turned rot degrees about y (the
// desktop's decor turn, the same matrix in the game's axes), then moved to (x, y, z)
export function rowMatrix(x, y, z, rot) {
  const t = (rot * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const cl = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
  return [cl(c), 0, cl(-s), 0, 0, 1, 0, 0, cl(s), 0, cl(c), 0, x, y, z, 1];
}

// the triangles a file places in all (the export's "tris" a model)
export function placedTriangles(doc) {
  if (!doc || !doc.tris) return 0;
  let n = 0;
  for (const r of doc.rows || []) n += doc.tris[String(r[0])] || 0;
  return n;
}
