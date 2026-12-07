// The game's waterfalls as numbers (view/falls.js draws them): the render file's "falls" (the pieces' small meshes,
// where the map hangs them, their splash) turned into one mesh a chunk and material, and the splashes' places and
// drift. No three.js here (the tests).
//
// A waterfall cell has pieces on the cells beside it: a straight sheet, an outer corner, an inner corner, each turned
// about the upright axis. A piece's mesh is in its own frame (the game's axes, its root at the cell's middle); its uv is
// its own (the falling texture scrolls along v). Some pieces have a splash at their foot: a particle emitter whose
// particles drift away from the fall.

// a point of a piece's frame -> the game's axes, the piece turned by `turn` degrees about y (the game's turn: x toward z)
export function turnY(x, z, turn) {
  const r = (turn * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [x * c + z * s, -x * s + z * c];
}
// a vector turned by a quaternion [x, y, z, w]
export function quatTurn(q, v) {
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
}
const curveK = (c) => (c ? (c.keys ? c.k * c.keys[0][1] : c.k) : 0);   // (a constant, or a curve's start)

// a splash kind's drift: its particles' speed along the ground in the piece's frame (the emitter's own x and z speeds,
// turned by the emitter's own turn, times its speed modifier), cells a second
export function splashDrift(e) {
  if (!e || !e.velocity) return [0, 0];
  const mod = curveK(e.velocity.speedModifier) || 1;
  const v = quatTurn(e.turn || [0, 0, 0, 1], [curveK(e.velocity.x), 0, curveK(e.velocity.z)]);
  return [v[0] * mod, v[2] * mod];
}

// One chunk's waterfalls: falls (the render file's block), key ("cx_cz") ->
//   {meshes: [{material, pos (Float32Array: x, y, -z, the page's axes), uv (Float32Array), idx (Uint32Array)}],
//    splashes: [{kind, at: [x, y, z] (the middle of the box its particles start in), ex, ez: the box's two sides along
//                the ground ([dx, dz] each, their lengths the box's), h: its height, drift: [dx, dz] a second,
//                gravity: the share of gravity pulling them}]  (the game's axes),
//    pieces: n}   or null when the chunk has none
export function fallChunk(falls, key) {
  const rows = falls && falls.at && falls.at[key];
  if (!rows || !rows.length) return null;
  const by = new Map(), splashes = [];
  for (const [mi, x, y, z, turn] of rows) {
    const m = falls.models[mi];
    if (!m) continue;
    let g = by.get(m.material);
    if (!g) by.set(m.material, (g = { material: m.material, pos: [], uv: [], idx: [] }));
    const base = g.pos.length / 3;
    for (let i = 0; i < m.pos.length; i += 3) {
      const [px, pz] = turnY(m.pos[i], m.pos[i + 2], turn);
      g.pos.push(x + px, y + m.pos[i + 1], -(z + pz));
    }
    for (const v of m.uv) g.uv.push(v);
    for (const i of m.idx) g.idx.push(base + i);
    if (m.splash) {
      const e = (falls.splashes && falls.splashes[m.splash.kind]) || {}, q = e.turn || [0, 0, 0, 1];
      const box = e.box || { at: [0, 0, 0], size: [0.2, 0, 0.2] };
      // (the emitter's own frame turned by its own turn, then by the piece's)
      const inPiece = (v) => { const t = quatTurn(q, v); const [a, b] = turnY(t[0], t[2], turn); return [a, t[1], b]; };
      const o = quatTurn(q, box.at), [sx, sz] = turnY(m.splash.at[0] + o[0], m.splash.at[2] + o[2], turn);
      const ex = inPiece([box.size[0], 0, 0]), ez = inPiece([0, 0, box.size[2]]);
      const d = splashDrift(e);
      splashes.push({ kind: m.splash.kind, at: [x + sx, y + m.splash.at[1] + o[1], z + sz], ex: [ex[0], ex[2]], ez: [ez[0], ez[2]], h: box.size[1],
        drift: turnY(d[0], d[1], turn), gravity: e.gravity || 0 });
    }
  }
  return { meshes: [...by.values()].map((g) => ({ material: g.material, pos: new Float32Array(g.pos), uv: new Float32Array(g.uv), idx: new Uint32Array(g.idx) })),
    splashes, pieces: rows.length };
}

// the fall's texture at a time: the mesh's own uv moved by the material's scroll x time x 0.1 (the game's rule), then
// the texture's tiling
export function fallUv(u, v, scroll, tiling, time) {
  return [(u + scroll[0] * time * 0.1) * tiling[0], (v + scroll[1] * time * 0.1) * tiling[1]];
}
