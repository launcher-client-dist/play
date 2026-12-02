// The map as the desktop draws it (the big map and the minimap): one coloured cube per map cell, seen by a camera that
// turns with the game's and tilts with the zoom. This file is the rules without the DOM: the camera (zoom, tilt, a
// point on the screen <-> a cell), the assets site's cell packs (latest.json "map2": 5 x 5 chunks a pack, stored
// gzipped), which cells and which creatures show at a level, and each chunk's cubes as one mesh (covered sides left
// out, the faces sorted by layer so a level is a prefix of the list). view/map2gl.js draws the meshes.

export const CHUNK = 16;
// The zoom: 0 a new map's, up to 1 the closest, down to -2.5 the widest (one scale: the desktop's map zoom below 0, its
// camera's zoom above). The view's half height is 36 - 28 * zoom cells: 12.5 px a cell at 900 px high, 56 px at the
// closest, 4.2 px at the widest.
export const HALF_CELLS = 36, ZOOM_CELLS = 28;
export const cellPx = (h, zoom) => h / (2 * (HALF_CELLS - ZOOM_CELLS * zoom));
export const zoomFor = (h, px) => (HALF_CELLS - h / (2 * px)) / ZOOM_CELLS;
// The tilt follows the zoom, as the desktop's camera: 57 degrees down at the default and wider, flatter as it comes
// closer, 42.8 degrees at the closest. There is no other tilt.
export const PITCH_WIDE = 57, PITCH_SPAN = 40.5 * 0.35;
export const pitchOf = (zoom) => PITCH_WIDE - PITCH_SPAN * Math.max(0, Math.min(1, zoom));
// the camera looks at a point this far over the player's feet
export const EYE_Y = 0.9;
// the minimap: the same cubes, 30 cells from top to bottom at the wide tilt
export const MINIMAP_CELLS = 30;

const RAD = Math.PI / 180;
// A view: {w, h (px), cx, cy, cz (the world point at the centre), cell (px a cell), yaw (degrees, 0: north up), pitch
// (degrees down from level; 90: straight down)}. North (+z) is up at yaw 0.
// a world point -> [screen x, screen y, depth (cells from the centre plane: farther is larger)]
export function project(v, x, y, z) {
  const r = (v.yaw || 0) * RAD, p = (v.pitch ?? 90) * RAD, dx = x - v.cx, dy = y - (v.cy || 0), dz = z - v.cz;
  const ex = dx * Math.cos(r) - dz * Math.sin(r), ez = dx * Math.sin(r) + dz * Math.cos(r);
  return [v.w / 2 + ex * v.cell, v.h / 2 - (ez * Math.sin(p) + dy * Math.cos(p)) * v.cell, ez * Math.cos(p) - dy * Math.sin(p)];
}
// a point on the screen -> the [x, z] it shows on the level plane at height y (the desktop's pointer hits that plane)
export function unproject(v, sx, sy, y = v.cy || 0) {
  const r = (v.yaw || 0) * RAD, p = (v.pitch ?? 90) * RAD, dy = y - (v.cy || 0);
  const ex = (sx - v.w / 2) / v.cell, ez = (-(sy - v.h / 2) / v.cell - dy * Math.cos(p)) / Math.sin(p);
  return [v.cx + ex * Math.cos(r) + ez * Math.sin(r), v.cz - ex * Math.sin(r) + ez * Math.cos(r)];
}
// a drag of (dx, dy) px -> how far the centre moves (the map follows the pointer on the ground)
export function panBy(v, dx, dy) {
  const r = (v.yaw || 0) * RAD, ex = -dx / v.cell, ez = dy / v.cell / Math.sin((v.pitch ?? 90) * RAD);
  return [ex * Math.cos(r) + ez * Math.sin(r), -ex * Math.sin(r) + ez * Math.cos(r)];
}
// how many chunks from the centre's a view can show (any turn; the cubes' heights lean into the picture too)
export function chunkReach(v) {
  const sp = Math.sin((v.pitch ?? 90) * RAD), tall = 20 * Math.cos((v.pitch ?? 90) * RAD) / sp;
  return Math.ceil((Math.hypot(v.w, v.h / sp) / 2 / v.cell + tall) / CHUNK) + 1;
}
// the 4 x 4 matrix (column-major) taking a chunk's mesh units (1/256 cell from the chunk's corner, y from 0) to clip
// space for a view; depth: +-far cells around the centre plane
export function clipMatrix(v, ox, oz, far = 1024) {
  const r = (v.yaw || 0) * RAD, p = (v.pitch ?? 90) * RAD, c = Math.cos(r), s = Math.sin(r), sp = Math.sin(p), cp = Math.cos(p);
  const kx = (2 * v.cell) / v.w, ky = (2 * v.cell) / v.h, kz = 1 / far, u = 1 / 256;
  const dx = ox - v.cx, dy = -(v.cy || 0), dz = oz - v.cz;
  // rows: x' = kx (X c - Z s); y' = ky ((X s + Z c) sp + Y cp); z' = kz ((X s + Z c) cp - Y sp)
  const m = [kx * c, ky * s * sp, kz * s * cp, 0, 0, ky * cp, -kz * sp, 0, -kx * s, ky * c * sp, kz * c * cp, 0, 0, 0, 0, 1];
  m[12] = m[0] * dx + m[4] * dy + m[8] * dz; m[13] = m[1] * dx + m[5] * dy + m[9] * dz; m[14] = m[2] * dx + m[6] * dy + m[10] * dz;
  for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) m[i] *= u;
  return m;
}

// ---- which cells show
// A found chunk shows every cell when it is fully found (its caves too), has no light cut (-32) or one over 15; one
// found from the surface only shows the cells above its light cut. (y: the cube's middle, layer - 16.5 + the tile's
// offset.)
export const cellAbove = (cut, layer, offset) => cut < offset + layer - 16.5;
export const showsAll = (fully, cut) => fully || cut === -32 || cut > 15;
// A creature or a note at height n on a chunk with light cut c, the map at level L: shown when the chunk has no light
// cut, or both are on the same side of it (the desktop's own test)
export function showsAt(c, n, L) { return c === -32 || (n - 2 <= c && L - 18 <= c) || (c <= n + 2 && c <= L - 14); }
// and never on a chunk found from the surface only when it stands at or under the light cut
export const underCut = (c, n) => c !== -32 && Math.round(n) <= c;
// The floor the player stands on is drawn brighter (the desktop's highlight): the cubes whose top lies from 2.2 under
// the player's height up to half a cell over it. -> [low, high]
export const highlightBand = (y) => [y - 2.2, y + 0.5];

// While the player stands in the map's far corner (their chunk past 19 east and past 19 south: x > 19, z < -19), only
// the chunks of that corner's own region (25) are drawn, as the desktop's.
export const CORNER_REGION = 25;
export const inCorner = (a, b) => a > 19 && b < -19;
export const drawnFrom = (pa, pb, region) => !inCorner(pa, pb) || region === CORNER_REGION;

// ---- the packs
export const PACK_MAGIC = 0x324d474f;   // "OGM2"
// a pack's bytes (inflated) -> [{cx, cz, region, cut, n, cells: Uint8Array of n x (tile lo, tile hi, x, layer, z)}]
export function parsePack(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0, true) !== PACK_MAGIC || b[4] !== 1) throw new Error("map2: not a pack");
  const out = [];
  let i = 6;
  for (let k = 0; k < b[5]; k++) {
    const n = dv.getUint32(i + 6, true);
    out.push({ cx: dv.getInt8(i), cz: dv.getInt8(i + 1), region: dv.getInt16(i + 2, true), cut: dv.getInt16(i + 4, true), n, cells: b.subarray(i + 10, i + 10 + 5 * n) });
    i += 10 + 5 * n;
  }
  return out;
}
export async function inflate(buf) {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;   // (a server that already inflated it)
  if (typeof DecompressionStream !== "function") throw new Error("map2: no DecompressionStream");
  const s = new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// The cells of the assets site (latest.json "map2"): the manifest (the tiles' colours and offsets, the packs' names),
// each pack fetched the first time one of its chunks is asked for. `version` goes up whenever a pack arrives.
export class Map2Store {
  constructor(base, fetchImpl = (...a) => fetch(...a)) { this.base = base; this.fetch = fetchImpl; this.chunks = new Map(); this.loading = new Map(); this.version = 0; this.ready = false; }
  async init() {
    const lr = await this.fetch(new URL("latest.json", this.base).href, { cache: "no-cache" });
    if (!lr.ok) throw new Error(`map2: latest.json HTTP ${lr.status}`);
    const path = (await lr.json()).map2;
    if (!path) throw new Error("map2: none in latest.json");
    this.url = new URL(path, this.base);
    const mr = await this.fetch(this.url.href);
    if (!mr.ok) throw new Error(`map2: manifest HTTP ${mr.status}`);
    const m = this.manifest = await mr.json();
    if (m.format !== 1) throw new Error(`map2: format ${m.format}`);
    // the tiles by id: colour, offset (cells)
    this.tiles = new Map(Object.entries(m.tiles).map(([k, t]) => [+k, { r: t[0], g: t[1], b: t[2], off: t[3] / 1000 }]));
    this.ready = true;
    return this;
  }
  packOf(a, b) { const m = this.manifest; return `${Math.floor((a - m.c0) / m.pack)},${Math.floor((b - m.c0) / m.pack)}`; }
  // a chunk's cells: the record, null (nothing there), or undefined while its pack is on its way
  chunk(a, b) {
    const k = `${a},${b}`;
    if (this.chunks.has(k)) return this.chunks.get(k);
    const pk = this.packOf(a, b), name = this.manifest.packs[pk];
    if (!name) { this.chunks.set(k, null); return null; }
    if (!this.loading.has(pk)) this.loading.set(pk, this._load(pk, name));
    return undefined;
  }
  async _load(pk, name) {
    const m = this.manifest, [px, pz] = pk.split(",").map(Number);
    try {
      const r = await this.fetch(new URL(name, this.url).href);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const got = new Map(parsePack(await inflate(await r.arrayBuffer())).map((c) => [`${c.cx},${c.cz}`, c]));
      for (let b = m.c0 + pz * m.pack; b < m.c0 + (pz + 1) * m.pack; b++) for (let a = m.c0 + px * m.pack; a < m.c0 + (px + 1) * m.pack; a++) this.chunks.set(`${a},${b}`, got.get(`${a},${b}`) || null);
    } catch (e) {
      console.warn(`map2 pack ${pk}:`, e.message);
      setTimeout(() => this.loading.delete(pk), 5000);   // (asked again later)
      return;
    }
    this.version++;
  }
}

// ---- a chunk's mesh
// Vertices: 6 int16 each: x, y, z in 1/256 cell from the chunk's corner (x, z 0..16 cells; y the world height), the
// cube's top (1/256 cell: the highlight's test), then 4 bytes r, g, b and the face's shade (255 a top, 230 every
// other top: the map's checkerboard, 0 a side). Tops and sides have their own index lists, both sorted by layer:
// topAt[L] / sideAt[L] indices draw the layers 0..L-1, so a level is a prefix. A side is left out when the next cell
// on the same layer covers it exactly (the same offset). `surfaceOnly`: only the cells above the light cut.
export const STRIDE = 12, UNIT = 256, SHADE_TOP = 255, SHADE_ALT = 230, SHADE_SIDE = 0;
const SIDES = [   // [dx, dz, the face's four corners (x, z offsets), bottom two then top two]
  [0, -1, [[0, 0], [1, 0], [1, 0], [0, 0]]], [1, 0, [[1, 0], [1, 1], [1, 1], [1, 0]]],
  [0, 1, [[1, 1], [0, 1], [0, 1], [1, 1]]], [-1, 0, [[0, 1], [0, 0], [0, 0], [0, 1]]]];
export function buildMesh(chunk, tiles, { surfaceOnly = false } = {}) {
  const { cells, n, cut } = chunk, x0 = chunk.cx * CHUNK - 8, z0 = chunk.cz * CHUNK - 8;
  const occ = new Float32Array(CHUNK * 32 * CHUNK).fill(NaN);   // each kept cell's offset
  const at = (x, l, z) => (l * CHUNK + z) * CHUNK + x;
  const keep = new Uint8Array(n);
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const t = tiles.get(cells[5 * i] | (cells[5 * i + 1] << 8)), x = cells[5 * i + 2], l = cells[5 * i + 3], z = cells[5 * i + 4];
    if (!t || (surfaceOnly && !cellAbove(cut, l, t.off))) continue;
    keep[i] = 1; kept++; occ[at(x, l, z)] = t.off;
  }
  const buf = new ArrayBuffer(kept * 20 * STRIDE), i16 = new Int16Array(buf), u8 = new Uint8Array(buf);
  const tops = new Uint16Array(kept * 6), sides = new Uint16Array(kept * 24), topAt = new Uint32Array(34), sideAt = new Uint32Array(34);
  let nv = 0, nt = 0, ns = 0, layer = 0;
  const vert = (x, y, z, top, t, shade) => {
    const o = nv * 6;
    i16[o] = x * UNIT; i16[o + 1] = Math.round(y * UNIT); i16[o + 2] = z * UNIT; i16[o + 3] = Math.round(top * UNIT);
    u8[nv * STRIDE + 8] = t.r; u8[nv * STRIDE + 9] = t.g; u8[nv * STRIDE + 10] = t.b; u8[nv * STRIDE + 11] = shade;
    return nv++;
  };
  for (let i = 0; i < n; i++) {   // (the records come sorted by layer)
    if (!keep[i]) continue;
    const t = tiles.get(cells[5 * i] | (cells[5 * i + 1] << 8)), x = cells[5 * i + 2], l = cells[5 * i + 3], z = cells[5 * i + 4];
    while (layer < l) { layer++; topAt[layer] = nt; sideAt[layer] = ns; }
    const top = l - 16 + t.off, bot = top - 1;
    // (the checkerboard: the brighter top where the cell's x + z is odd)
    const shade = (x0 + x + z0 + z) & 1 ? SHADE_TOP : SHADE_ALT;
    const a = vert(x, top, z, top, t, shade), b = vert(x + 1, top, z, top, t, shade), c = vert(x + 1, top, z + 1, top, t, shade), d = vert(x, top, z + 1, top, t, shade);
    tops[nt++] = a; tops[nt++] = c; tops[nt++] = b; tops[nt++] = a; tops[nt++] = d; tops[nt++] = c;
    for (const [dx, dz, q] of SIDES) {
      const nx = x + dx, nz = z + dz;
      if (nx >= 0 && nx < CHUNK && nz >= 0 && nz < CHUNK && occ[at(nx, l, nz)] === t.off) continue;
      const p = vert(x + q[0][0], bot, z + q[0][1], top, t, SHADE_SIDE), r = vert(x + q[1][0], bot, z + q[1][1], top, t, SHADE_SIDE);
      const s = vert(x + q[2][0], top, z + q[2][1], top, t, SHADE_SIDE), u = vert(x + q[3][0], top, z + q[3][1], top, t, SHADE_SIDE);
      sides[ns++] = p; sides[ns++] = s; sides[ns++] = r; sides[ns++] = p; sides[ns++] = u; sides[ns++] = s;
    }
  }
  while (layer < 33) { layer++; topAt[layer] = nt; sideAt[layer] = ns; }
  return { vertices: new Uint8Array(buf, 0, nv * STRIDE), tops: tops.subarray(0, nt), sides: sides.subarray(0, ns), topAt, sideAt, cells: kept, x0, z0 };
}
// how many of a mesh's indices draw the layers up to a level (level 0..32; `all`: every layer)
export const drawCount = (at, level, all) => at[all ? 33 : Math.max(0, Math.min(32, level)) + 1];

// ---- the colours on the screen (the desktop's, measured on its pictures): a top shows its tile's colour through a
// warm filter; a side is much darker; the highlighted floor gets a share of its own brightness on top.
export const GRADE = [0.945, 0.875, 0.69], SIDE = [0.325, 0.3, 0.285], LIFT = [0.27, 0.27, 0.23];
export const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
// a tile's colour (0..255) as the map shows it: shade 255 / 230 / 0 as the mesh's, `lit`: on the highlighted floor
export function shown(rgb, shade = SHADE_TOP, lit = false) {
  const l = lit ? luma(...rgb) : 0;
  return rgb.map((c, i) => Math.min(255, (c * GRADE[i] + l * LIFT[i]) * (shade ? shade / 255 : SIDE[i])));
}
