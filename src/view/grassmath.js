// The desktop's grass, as numbers (no three.js here: the tests). The assets site's grass file (latest.json "grass") names
// the cells that grow grass, the blade mesh, each tile group's materials and the numbers below; the page grows the
// desktop's blades on them: 9 a cell on a 3 x 3 grid, each spot pushed out by 0.75..1.25 of its grid step, turned any
// way, leaned up to 10 degrees, sized 0.405..0.495, its material drawn against the group's chances in turn. The
// desktop draws these from its running random numbers (no two sessions grow the same blades); the page draws them from
// the cell, so a place always shows the same grass. Never more blades than the desktop's 9 a cell.

// a cell's draws: a small integer hash (the same cell, the same blades, on every device)
export function hash32(a, b, c, d) {
  let h = 0x9e3779b9 ^ Math.imul(a | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) ^ Math.imul(b | 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39) ^ Math.imul(c | 0, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) ^ Math.imul(d | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 16)) >>> 0;
}
// an integer in [lo, hi) for draw n of blade k of the cell
const draw = (x, y, z, k, n, lo, hi) => lo + (hash32(x, z, y * 16 + k, n) % (hi - lo));

// the material of a blade: a 0..99 draw against each chance in turn, the last when none passes
export function pickMaterial(chance, x, y, z, k) {
  const n = chance.length;
  for (let i = 0; i < n; i++) if (draw(x, y, z, k, 8 + i, 0, 100) <= chance[i]) return i;
  return n - 1;
}

// the cells of one chunk from the file's records (4 bytes a cell: x + 16 z in the chunk, layer + 128, the root's sink in
// 1/255 of sinkMax, the group) -> [{x, z, layer, sink, group}] in world cells (chunk (a, b) starts at 16a - 8, 16b - 8)
export function chunkCells(doc, key) {
  const at = doc.chunks && doc.chunks[key];
  if (!at || !doc.cells) return [];
  const [a, b] = key.split("_").map(Number), out = [], sinkMax = doc.blade.sinkMax;
  for (let i = at[0] * 4, end = (at[0] + at[1]) * 4; i < end; i += 4) {
    const xz = doc.cells[i];
    out.push({ x: 16 * a - 8 + (xz & 15), z: 16 * b - 8 + (xz >> 4), layer: doc.cells[i + 1] - 128,
      sink: doc.cells[i + 2] / 255 * sinkMax, group: doc.cells[i + 3] });
  }
  return out;
}

// one cell's blades -> [{x, y, z (the root), yaw, lean (radians), size, mat}]: the desktop's 9, or every `thin`-th of them
// kept (a lighter path may show fewer blades, never more)
export function cellBlades(doc, cell, thin = 1) {
  const B = doc.blade, g = doc.groups[cell.group], out = [];
  if (!g) return out;
  const y = cell.layer + g.offset + B.lift - cell.sink;
  const j0 = Math.round(B.jitter[0] * 100), j1 = Math.round(B.jitter[1] * 100);
  const s0 = Math.round(B.size[0] / 0.0045), s1 = Math.round(B.size[1] / 0.0045);
  let k = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++, k++) {
    if (thin > 1 && hash32(cell.x, cell.z, cell.layer, 100 + k) % thin !== 0) continue;
    out.push({
      x: cell.x + i * B.grid * draw(cell.x, cell.layer, cell.z, k, 1, j0, j1) / 100, y,
      z: cell.z + j * B.grid * draw(cell.x, cell.layer, cell.z, k, 2, j0, j1) / 100,
      yaw: draw(cell.x, cell.layer, cell.z, k, 0, B.yaw[0], B.yaw[1]) * Math.PI / 180,
      lean: draw(cell.x, cell.layer, cell.z, k, 3, B.lean[0], B.lean[1]) * Math.PI / 180,
      size: draw(cell.x, cell.layer, cell.z, k, 4, s0, s1) * 0.0045,
      mat: pickMaterial(g.chance, cell.x, cell.layer, cell.z, k),
    });
  }
  return out;
}

// a blade's vertices: the mesh (y up, 3 floats a vertex) sized, leaned about x, turned about y, moved to the root; written
// into `out` at `o` -> the next offset
export function bladeVerts(mesh, b, out, o) {
  const cl = Math.cos(b.lean), sl = Math.sin(b.lean), cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), p = mesh.pos;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] * b.size, y0 = p[i + 1] * b.size, z0 = p[i + 2] * b.size;
    const y = y0 * cl - z0 * sl, z = y0 * sl + z0 * cl;
    out[o++] = b.x + x * cy + z * sy;
    out[o++] = b.y + y;
    out[o++] = b.z - x * sy + z * cy;
  }
  return o;
}

// the sway of a blade's vertex at world (x, z), its tip weight `top` (0 the root, 1 the tip), at wave time t (the wind's
// clock x the material's speed), wind strength w: [dx, dz, light] (the tips move by -dx, -dz; light: the wave's share for
// the tint). W: the file's wave block; m: the material's [speed, scale, influence]
export function sway(W, m, x, z, top, t, w = 1) {
  const size = w * m[1], amount = w * m[2] * W.amount, s = [0, 0, 0, 0];
  let light = 0, dx = 0, dz = 0;
  for (let i = 0; i < 4; i++) {
    let v = x * size * W.xSize[i] + z * size * W.zSize[i] + t * m[0] * W.timeScale[i];
    v = (v - Math.floor(v)) * 6.408849 - 3.141593;
    const v2 = v * v, v3 = v2 * v, v5 = v3 * v2, v7 = v5 * v2;
    let q = v + v3 * -0.16161616 + v5 * 0.0083333 + v7 * -0.00019841;
    q = q * q; q = q * q;
    s[i] = q;
    light += q * W.light[i];
    dx += q * amount * top * W.xMove[i];
    dz += q * amount * top * W.zMove[i];
  }
  const on = top > 0.01 ? amount : 0;
  return [dx * on, dz * on, light * W.lightScale];
}

// The desktop multiplies a blade's colour by its vertex's shade and by the wave's tint in linear light; the page works in
// the textures' own values, so both go through the display curve: a shade s darkens the picture by s^(1/2.2), and the
// tint is taken to linear first (uGTint: toLinear of the material's).
export const toDisplay = (v) => Math.pow(v, 1 / 2.2);
export const toLinear = (v) => Math.pow(v, 2.2);

// the same in GLSL: the declarations, the wave (after the vertex colour is set: it tints it), the move (after the
// vertex's position is taken). The geometry is in world cells already (x east, z north).
export function swayGlsl(W) {
  const v4 = (a) => `vec4(${a.map((v) => Number(v).toFixed(6)).join(", ")})`;
  return {
    head: "attribute float aGTop;\nuniform float uGTime; uniform float uGWind; uniform vec3 uGWave; uniform vec4 uGTint;\n",
    color: `
  vec2 gMove = vec2(0.0);
  {
    float gSize = uGWind * uGWave.y, gAmount = uGWind * uGWave.z * ${Number(W.amount).toFixed(4)};
    vec4 gw = position.x * gSize * ${v4(W.xSize)} + position.z * gSize * ${v4(W.zSize)} + uGTime * uGWave.x * ${v4(W.timeScale)};
    gw = fract(gw) * 6.408849 - 3.141593;
    vec4 g2 = gw * gw; vec4 g3 = g2 * gw; vec4 g5 = g3 * g2; vec4 g7 = g5 * g2;
    vec4 gs = gw + g3 * -0.16161616 + g5 * 0.0083333 + g7 * -0.00019841;
    gs = gs * gs; gs = gs * gs;
    float gLight = dot(gs, ${v4(W.light)}) * ${Number(W.lightScale).toFixed(4)};
    gs *= gAmount * aGTop;
    if (aGTop > 0.01) gMove = vec2(dot(gs, ${v4(W.xMove)}), dot(gs, ${v4(W.zMove)})) * gAmount;
    vColor.rgb *= pow(mix(vec3(1.0), mix(vec3(0.5), uGTint.rgb, gLight) * 2.0, uGTint.a), vec3(1.0 / 2.2));
  }`,
    move: "\n  transformed.xz -= gMove;",
  };
}
