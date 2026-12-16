// The desktop's torches as numbers (view/torches.js draws them): a torch's points, its emitters' tables, the lights'
// shader text. No three.js here (the tests).
import { curveAt } from "./light.js";

export const MAX_LIGHTS = 256;  // the lit torches near the character in the lights' texture (each object picks its own)
export const TABLE_N = 32;   // samples of a particle's life
export const NEAR = 40;      // torches within this many cells of the character are drawn and lit

// a colour as Unity lights with it in linear colour space (the desktop's project): its sRGB value taken to linear
export function srgbToLinear(c) {
  return c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
}
// a light's colour x intensity as the desktop lights with it: its project applies a light's intensity in gamma space
// (colour x intensity first, then taken to linear; over 1 by the power 2.2, as Unity takes it), so a torch's
// (1, 0.835, 0.255) x 2 is (4.59, 3.09, 0.22) in linear, not 2 x its linear colour
export function lightLinear(c, intensity) {
  return c.map((v0) => { const v = v0 * intensity; return v <= 0.04045 ? v / 12.92 : v < 1 ? Math.pow((v + 0.055) / 1.055, 2.4) : Math.pow(v, 2.2); });
}

// a torch's place: [kind, x, y, z, rx, ry, rz] (its prefab's root, the record's Euler turn) and a local point of its
// prefab -> the world point (game axes); Unity's order: Z, then X, then Y
export function placePoint(inst, local) {
  const [, x, y, z, rx, ry, rz] = inst;
  let [px, py, pz] = local;
  const r = (d) => (d * Math.PI) / 180;
  if (rz) { const c = Math.cos(r(rz)), s = Math.sin(r(rz)); [px, py] = [px * c - py * s, px * s + py * c]; }
  if (rx) { const c = Math.cos(r(rx)), s = Math.sin(r(rx)); [py, pz] = [py * c - pz * s, py * s + pz * c]; }
  if (ry) { const c = Math.cos(r(ry)), s = Math.sin(r(ry)); [px, pz] = [px * c + pz * s, -px * s + pz * c]; }
  return [x + px, y + py, z + pz];
}

// How much of a kind's light and flame is on (0..1): a torch follows its activator (level: the night rule's fade, 0 by
// day, 1 by night); a lit prop with no activator (a campfire, a brazier, a cave torch, a lamp: "on": "always") keeps its
// light on whatever the hour, as the desktop does with a light nothing switches
export function kindShare(kind, level) {
  return kind && kind.on === "always" ? 1 : Math.max(0, Math.min(1, level));
}
// The placed torches that light now ([{light, rootY, on}]): each with a light, on a level the cut keeps lit (cutY), and
// either always lit or while the torches' rule has them on (level > 0)
export function litNow(near, level, cutY = Infinity) {
  return near.filter((t) => t.light && t.rootY <= cutY && (kindShare(t, 0) === 1 || level > 0));
}
// The folded rest's share (the lights past an object's 8, summed whole into its ambient): the torches' fade; whole when an
// always-lit prop is among them (a torch's far share then shows whole during its half-second fade)
export function foldShare(lit, level) {
  return lit.some((t) => kindShare(t, 0) === 1) ? 1 : level;
}

// a gradient ({c: [[t, r, g, b]], a: [[t, a]]}) at u
export function gradientAt(g, u) {
  const lin = (keys, n) => {
    if (u <= keys[0][0]) return keys[0].slice(1, 1 + n);
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (u <= b[0]) { const k = (u - a[0]) / Math.max(1e-6, b[0] - a[0]); return a.slice(1, 1 + n).map((v, j) => v + (b[1 + j] - v) * k); }
    }
    return keys[keys.length - 1].slice(1, 1 + n);
  };
  return [...lin(g.c, 3), lin(g.a, 1)[0]];
}
const mmc = (c, u) => (c ? (c.keys ? c.k * curveAt(c.keys, u) : c.k) : 0);   // a MinMaxCurve at u (constant or curve)

// One emitter's table: TABLE_N samples over its particle's life of [rise, radial, size, 0] and [r, g, b, a] (the speeds
// integrated over the life, in seconds), plus its pool: the slots that cover a life at its rate, and its bursts
export function emitterTable(e) {
  const life = e.life.k, mod = e.velocity ? mmc(e.velocity.speedModifier, 0) || 1 : 1;
  const geo = new Float32Array(TABLE_N * 4), col = new Float32Array(TABLE_N * 4);
  let rise = 0, radial = 0;
  const steps = 8;
  for (let i = 0; i < TABLE_N; i++) {
    const u = i / (TABLE_N - 1);
    if (i > 0) {   // (the speeds integrated from the last sample)
      const u0 = (i - 1) / (TABLE_N - 1), du = (u - u0) / steps;
      for (let s = 0; s < steps; s++) {
        const um = u0 + (s + 0.5) * du;
        rise += (e.velocity ? mmc(e.velocity.y, um) : 0) * mod * du * life;
        radial += (e.velocity ? mmc(e.velocity.radial, um) : 0) * mod * du * life;
      }
    }
    // (the desktop's max particle size is a share of the screen, which no flame nor fog puff reaches: not applied)
    const size = e.size.k * (e.sizeOverLife ? mmc(e.sizeOverLife, u) : 1);
    geo.set([rise, radial, size, 0], i * 4);
    const c0 = gradientAt(e.color, 0), c = e.colorOverLife ? gradientAt(e.colorOverLife, u) : [1, 1, 1, 1];
    col.set([c0[0] * c[0], c0[1] * c[1], c0[2] * c[2], c0[3] * c[3]], i * 4);
  }
  const rate = e.rate.k, slots = Math.max(1, Math.ceil(rate * life));
  const burst = (e.bursts || []).reduce((n, b) => n + b[1], 0);
  return { geo, col, life, rate, slots, burst: Math.round(burst), duration: e.duration || 1, radius: e.shape?.radius || 0,
    noise: e.noise ? mmc(e.noise.strength, 0) / Math.max(1, e.noise.frequency) : 0, lit: e.render?.shader === "lit" ? 1 : 0,
    clip: e.render?.clip ?? 0.001, tex: e.render?.tex || null };
}

// Whether a placed prop's particles are drawn with the character at (cx, cz) (chunks): a kind with "chunks": n only in
// the chunks within n of the character's (the desktop draws a placed effect only in the 3 x 3 chunks it loads round
// the character: the fog bank's edge moves with it), any other always (the page's own reach, NEAR)
export function inReach(kind, key, cx, cz) {
  const n = kind && kind.chunks;
  if (!n) return true;
  const [a, b] = key.split("_").map(Number);
  return Math.abs(a - cx) <= n && Math.abs(b - cz) <= n;
}
export const chunkOf = (x) => Math.floor((x + 8) / 16);

// A torch over the level the cut hides: its flame shows only up to 15.5 over the hidden level; its light reaches one level
// higher (a torch there still lights the walls under it, as the desktop's do: a gate's torches over a bridge), and above
// that it gives no light either (the floor above a hall would light the hall). hidden null: nothing hidden.
// rule: {hideCut (false: no torch loses its light), lightUp (the light's extra height), cutEps (both lines lowered)}
export const FLAME_CUT = 15.5, LIGHT_UP = 1;
export function cutLines(hidden, { hideCut = true, lightUp = LIGHT_UP, cutEps = 0 } = {}) {
  if (hidden == null) return { flameY: Infinity, lightY: Infinity };
  const flameY = hidden - FLAME_CUT - cutEps;
  return { flameY, lightY: hideCut ? flameY + lightUp : Infinity };
}

// (the game's own graphics quality, which it sets for every player: 4 lights per pixel, the next 4 per vertex)
export const PIXEL_LIGHTS = 4, VERTEX_LIGHTS = 4;
// a light's edge at its range (d2: the distance squared over the range squared): 1 to 0.8 of the range, then down to 0
// at the range (Unity's smoothstep)
export function rangeEdge(d2) {
  if (d2 <= 0.64) return 1;
  if (d2 >= 1) return 0;
  const t = (d2 - 0.64) / 0.36;
  return 1 - t * t * (3 - 2 * t);
}

// The desktop's pick for one of its objects, whole: the lights whose sphere reaches the object's box (lo, hi: game axes)
// ranked by their importance at the box's centre; the npix first lit per pixel, the next 4 per vertex, the rest folded
// into the object's ambient (foldRest). -> {pix: [i x max(2, npix)], vert: [i x4], rest: [i...], ctr: [x, y, z]} (-1: none)
export function lightSetBox(lights, lo, hi, npix = PIXEL_LIGHTS, ids = null, nvert = VERTEX_LIGHTS) {
  const ctr = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  const ranked = [];
  (ids || lights.map((_, i) => i)).forEach((i) => {
    const l = lights[i];
    let o = 0;   // (the light's distance to the box, squared)
    for (let k = 0; k < 3; k++) { const v = l.pos[k] < lo[k] ? lo[k] - l.pos[k] : l.pos[k] > hi[k] ? l.pos[k] - hi[k] : 0; o += v * v; }
    if (o > l.range * l.range) return;
    const u2 = ((l.pos[0] - ctr[0]) ** 2 + (l.pos[1] - ctr[1]) ** 2 + (l.pos[2] - ctr[2]) ** 2) / (l.range * l.range);
    ranked.push({ i, w: l.lum / (1 + 25 * u2) });
  });
  ranked.sort((a, b) => b.w - a.w);
  const at = (k) => (ranked[k] ? ranked[k].i : -1);
  const pix = Array.from({ length: Math.max(2, npix) }, (_, k) => (k < npix ? at(k) : -1));
  const vert = [0, 1, 2, 3].map((k) => (k < nvert ? at(npix + k) : -1));
  return { pix, vert, rest: ranked.slice(npix + nvert).map((r) => r.i), ctr };
}

// The lights the desktop does not draw for an object, folded into its ambient as it folds them: each one's light at the
// object's centre (colour x intensity x the falloff, faded to 0 at the range as every light of the desktop's is: a light
// whose range misses the centre adds nothing) as a light from that way, in the ambient's three bands (the light
// on a face of normal n: L0 + L1 . n + n . M n, close to max(0, n . d) for one light). -> Float32Array(30), game axes:
// [L0 rgb, L1x rgb, L1y rgb, L1z rgb, Mxx rgb, Myy rgb, Mzz rgb, Mxy rgb, Myz rgb, Mzx rgb]
export const FOLD_L0 = 0.25 - 0.15625, FOLD_L1 = 0.5, FOLD_L2 = 0.46875;
export function foldRest(lights, rest, ctr, out = new Float32Array(30)) {
  out.fill(0);
  for (const i of rest) {
    const l = lights[i];
    let dx = l.pos[0] - ctr[0], dy = l.pos[1] - ctr[1], dz = l.pos[2] - ctr[2];
    const d = Math.hypot(dx, dy, dz) || 1e-6;
    const u2 = (d * d) / (l.range * l.range);
    const a = rangeEdge(u2) / (1 + 25 * u2);
    dx /= d; dy /= d; dz /= d;
    const q = [FOLD_L0, FOLD_L1 * dx, FOLD_L1 * dy, FOLD_L1 * dz, FOLD_L2 * dx * dx, FOLD_L2 * dy * dy, FOLD_L2 * dz * dz,
      2 * FOLD_L2 * dx * dy, 2 * FOLD_L2 * dy * dz, 2 * FOLD_L2 * dz * dx];
    for (let b = 0; b < 10; b++) for (let c = 0; c < 3; c++) out[3 * b + c] += q[b] * l.col[c] * a;
  }
  return out;
}
// the folded light on a face of normal n (game axes): the shader's sum, for the tests
export function foldAt(f, n) {
  const [x, y, z] = n, w = [1, x, y, z, x * x, y * y, z * z, x * y, y * z, z * x];
  return [0, 1, 2].map((c) => w.reduce((s, v, b) => s + v * f[3 * b + c], 0));
}

// A world material's shader (onBeforeCompile's) lit by the torches too, as the desktop lights an object (Unity's forward
// lighting): its pixel lights (colour x intensity x the falloff 1 / (1 + 25 d^2), d the distance over the range, faded
// to 0 at the range (rangeEdge), x the facing), its 4 vertex lights (the same, at the vertex) and its folded rest
// (foldRest's bands, at the vertex), summed in linear light as the desktop sums them, added to the page's own lighting
// taken to linear (its texture's own values read as the screen's curve), and the total taken back once.
// The object's pick (its "piece") comes from one of three places, by the vertex attribute aTPiece:
//   0: the mesh's own, in uniforms set before its draw (uTMIdx: pixel 2 + vertex 2, uTMIdx2: vertex 2 + pixel 2, uTMFold:
//      the bands);
//   1: its cell's, from the cells' columns of the pieces' texture (uTPGrid: first cell x, z, width, first column);
//   2 + slot: the desktop renderer it belongs to, its chunk's slot: column 2 slot (its ground), or 2 slot + 1 below the
//      height in the ground column's last row (its underground); at the character's floor (uTPCellG: the cells' middle
//      height, on) and inside the cells' grid, its cell's, as 1.
// The pieces' texture: a column per piece, in blocks of PIECE_W columns (pieceTexel), 11 rows: [pix 0, pix 1, vert 0,
// vert 1], [vert 2, vert 3, pix 2, pix 3], the bands as 8 texels (foldTexels), [the underground's top, -, -, -].
export const PIECE_ROWS = 11, PIECE_W = 2048;
export function foldTexels(f, out, off) {   // the 30 band values as 8 texels (32 floats) at out[off]
  for (let b = 0; b < 10; b++) for (let c = 0; c < 3; c++) out[off + 3 * b + c] = f[3 * b + c];
  out[off + 30] = 0; out[off + 31] = 0;
}
const GLSL_FOLD = `
vec3 tFoldAt(vec4 a, vec4 b, vec4 c, vec4 d, vec4 e, vec4 f, vec4 g, vec4 h, vec3 n) {
  float w[10] = float[10](1.0, n.x, n.y, n.z, n.x * n.x, n.y * n.y, n.z * n.z, n.x * n.y, n.y * n.z, n.z * n.x);
  float v[32] = float[32](a.x, a.y, a.z, a.w, b.x, b.y, b.z, b.w, c.x, c.y, c.z, c.w, d.x, d.y, d.z, d.w,
    e.x, e.y, e.z, e.w, f.x, f.y, f.z, f.w, g.x, g.y, g.z, g.w, h.x, h.y, h.z, h.w);
  vec3 s = vec3(0.0);
  for (int k = 0; k < 10; k++) s += w[k] * vec3(v[3 * k], v[3 * k + 1], v[3 * k + 2]);
  return max(s, vec3(0.0));
}`;
export function torchLit(s, lights) {
  Object.assign(s.uniforms, lights);
  // (the lights in one small texture, a column each: row 0 its place in view space and its range, row 1 its colour x
  // intensity x its fade)
  const head = `uniform sampler2D uTLTex; uniform int uTLN; uniform float uTLK; uniform float uTLLevel;
uniform vec4 uTPGrid; uniform vec2 uTPCellG; uniform sampler2D uTPTex;
uniform vec4 uTMIdx; uniform vec4 uTMIdx2; uniform vec4 uTMFold[8]; uniform vec3 uTLKs; uniform int uTLDebug;
`;
  // The pick is made at each pixel (its own cell, its own height), by one rule for the vertex and the pixel: lit whole
  // by one corner's pick, a triangle lying across the line between two picks showed the light's edge as a row of
  // teeth. All eight picked lights (the desktop's four per pixel and its four per vertex) are worked out per pixel, so
  // a light that is one kind in a pick and the other in the next lights the same. The folded rest stays per vertex
  // (its pick the vertex's own). Nothing here is handed over unblended ("flat"): a triangle's three corners carry the
  // same piece number, and the pixel reads it rounded.
  const pick = `
    int col = -1;
    ivec2 cell = ivec2(floor(tG.xz + 0.5)) - ivec2(uTPGrid.xy);
    bool inGrid = cell.x >= 0 && cell.y >= 0 && cell.x < int(uTPGrid.z) && cell.y < int(uTPGrid.z);
    if (tCode >= 2 && uTPCellG.y > 0.5 && inGrid && abs(tG.y - uTPCellG.x) < 1.3) {
      // (the ground at the character's floor: its cell's pick)
      col = int(uTPGrid.w) + cell.y * int(uTPGrid.z) + cell.x; tMode = 2.0;
    } else if (tCode >= 2) {
      col = 2 * (tCode - 2);
      if (tG.y < texelFetch(uTPTex, tPT(col, ${PIECE_ROWS - 1}), 0).x) { col += 1; tMode = 3.0; }
    } else if (tCode == 1) {
      if (inGrid) col = int(uTPGrid.w) + cell.y * int(uTPGrid.z) + cell.x;
    }
    if (col < 0) tMode = 4.0;`;
  const vary = `varying vec3 vTFold; varying float vTCode; varying vec3 vTG; varying float vTHasN;
ivec2 tPT(int col, int row) { return ivec2(col % ${PIECE_W}, (col / ${PIECE_W}) * ${PIECE_ROWS} + row); }
`;
  s.vertexShader = head + vary + `attribute float aTPiece;
${GLSL_FOLD}
` + s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
  vTFold = vec3(0.0); vTCode = aTPiece; vTG = vec3(0.0); vTHasN = 0.0;
  if (uTLN > 0) {
    int tCode = int(aTPiece + 0.5);
    float tMode = 0.0;
    vec3 tW = (modelMatrix * vec4(transformed, 1.0)).xyz;
    vec3 tG = vec3(tW.x, tW.y, -tW.z);   // (game axes)
    // (a mesh without normals, the light look's flat-shaded blocks: lit as a face turned up, its lights unturned)
    bool tHasN = dot(objectNormal, objectNormal) > 0.25;
    vec3 tNW = tHasN ? normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz) : vec3(0.0, 1.0, 0.0);
    vec3 tN = vec3(tNW.x, tNW.y, -tNW.z);
    vec4 f[8] = uTMFold;
    if (tCode != 0) {${pick}
      for (int k = 0; k < 8; k++) f[k] = col < 0 ? vec4(0.0) : texelFetch(uTPTex, tPT(col, 2 + k), 0);
    }
    vTG = tG; vTHasN = tHasN ? 1.0 : 0.0;
    vTFold = uTLLevel * tFoldAt(f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], tN);
  }`);

  s.fragmentShader = head + vary + s.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
  vec3 tLin = vec3(0.0);
  int tCode = int(vTCode + 0.5);
  float tMode = tCode == 0 ? 0.0 : tCode == 1 ? 2.0 : 1.0;
  if (uTLN > 0) {
    vec4 i0 = uTMIdx; vec4 i1 = uTMIdx2;
    if (tCode != 0) {
      vec3 tG = vTG;${pick}
      if (col < 0) { i0 = vec4(-1.0); i1 = vec4(-1.0); }
      else { i0 = texelFetch(uTPTex, tPT(col, 0), 0); i1 = texelFetch(uTPTex, tPT(col, 1), 0); }
    }
    // (the four the desktop lights per pixel, then the four it lights per vertex: the same light, here per pixel)
    float tix[8] = float[8](i0.x, i0.y, i1.z, i1.w, i0.z, i0.w, i1.x, i1.y);
    vec3 tPixL = vec3(0.0), tVertL = vec3(0.0);
    for (int ti = 0; ti < 8; ti++) {
      float ix = tix[ti];
      if (ix < 0.0) continue;
      vec4 tp = texelFetch(uTLTex, ivec2(int(ix), 0), 0);
      vec3 tl = tp.xyz + vViewPosition;
      float td2 = dot(tl, tl) / (tp.w * tp.w);
      if (td2 >= 1.0) continue;
      float tat = (1.0 - smoothstep(0.64, 1.0, td2)) / (1.0 + 25.0 * td2);
      float face = (ti < ${PIXEL_LIGHTS} || vTHasN > 0.5) ? max(dot(normal, normalize(tl)), 0.0) : 1.0;
      vec3 add = texelFetch(uTLTex, ivec2(int(ix), 1), 0).rgb * (tat * face);
      if (ti < ${PIXEL_LIGHTS}) tPixL += add; else tVertL += add;
    }
    // (the desktop's three parts: pixel, vertex, folded; uTLKs is 1, 1, 1 but in the tests' separation runs)
    tLin = uTLKs.x * tPixL + uTLKs.y * tVertL + uTLKs.z * vTFold;
  }`).replace("#include <opaque_fragment>", `if (uTLN > 0) outgoingLight = pow(pow(max(outgoingLight, vec3(0.0)), vec3(2.2)) + pow(diffuseColor.rgb, vec3(2.2)) * tLin * uTLK, vec3(1.0 / 2.2));
  // (tests: each surface coloured by the piece it takes: grey its own box, red its chunk's ground, green its chunk's
  // underground, blue its cell, magenta a cell outside the grid)
  if (uTLDebug == 1) outgoingLight = tMode < 0.5 ? vec3(0.6) : tMode < 1.5 ? vec3(0.9, 0.2, 0.2) : tMode < 2.5 ? vec3(0.2, 0.3, 0.9) : tMode < 3.5 ? vec3(0.2, 0.8, 0.2) : vec3(0.9, 0.1, 0.9);
  #include <opaque_fragment>`);
}
