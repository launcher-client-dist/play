// The props' parts the game fades between its camera and its character. With the assets site's hiders file (each part's collider and its own material's shading): the
// desktop's own rule below (sweepMeets, pieces, assignPieces, clipStep). Without it (an older assets site), the page's
// earlier stand-in: a part (a tree's crown, a stall's awning, a well's roof) is hidden whole while the client's sphere
// (radius 1) swept from the camera to the character's feet meets the part's drawn box, from the picture only (its shadow
// stays: partDraw). The "full" look carries the parts apart only by material, a chunk's crown parts in ONE mesh;
// splitParts / pieces tell them apart again by their triangles. Pure functions (the tests), no three.js.

export const HIDE_RADIUS = 1.0;
export const MAX_PARTS_TRIS = 60000;   // (a mesh bigger than this stays one part: the splitting is for a chunk's few props)

// positions: a flat array/typed array of x,y,z per vertex; index: triangles' vertex indices.
// -> [{ tris: [triangle numbers], lo: [x,y,z], hi: [x,y,z] }] (the parts' boxes in the positions' own axes)
export function splitParts(positions, index, { grow = 0.02 } = {}) {
  const nTri = (index.length / 3) | 0;
  if (!nTri || nTri > MAX_PARTS_TRIS) return null;
  const nv = (positions.length / 3) | 0;
  const parent = new Int32Array(nv).map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  const seen = new Map();   // a vertex's position (rounded to a millimetre) -> the first vertex there
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(positions[3 * i] * 1000)},${Math.round(positions[3 * i + 1] * 1000)},${Math.round(positions[3 * i + 2] * 1000)}`;
    const j = seen.get(k);
    if (j === undefined) seen.set(k, i); else join(i, j);
  }
  for (let t = 0; t < nTri; t++) { join(index[3 * t], index[3 * t + 1]); join(index[3 * t], index[3 * t + 2]); }
  const byRoot = new Map();
  for (let t = 0; t < nTri; t++) {
    const r = find(index[3 * t]);
    let p = byRoot.get(r);
    if (!p) byRoot.set(r, p = { tris: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
    p.tris.push(t);
    for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) {
      const v = positions[3 * index[3 * t + c] + a];
      if (v < p.lo[a]) p.lo[a] = v;
      if (v > p.hi[a]) p.hi[a] = v;
    }
  }
  // parts whose boxes overlap are one prop (a crown made of loose cards)
  let parts = [...byRoot.values()];
  if (parts.length > 4000) return null;
  const meets = (p, q) => { for (let a = 0; a < 3; a++) if (p.lo[a] > q.hi[a] + grow || q.lo[a] > p.hi[a] + grow) return false; return true; };
  for (let again = true; again;) {
    again = false;
    const out = [];
    for (const p of parts) {
      let into = null;
      for (const q of out) if (meets(p, q)) { into = q; break; }
      if (into) {
        for (const t of p.tris) into.tris.push(t);
        for (let a = 0; a < 3; a++) { into.lo[a] = Math.min(into.lo[a], p.lo[a]); into.hi[a] = Math.max(into.hi[a], p.hi[a]); }
        again = true;
      } else out.push(p);
    }
    parts = out;
  }
  return parts;
}

// How a part is drawn this frame. The desktop fades a hidden part in its own picture only: the sun's shadow pass draws
// it still, so a tree crown hidden over the character keeps its shadow on the street. hidden: the sweep meets its box;
// casts: it casts and the sun's shadow map is drawn now.
// -> { visible, ghost }: ghost = kept in the scene for the shadow pass only (drawn in the picture with a material that
// writes nothing); not visible = left out of both (it casts nothing anyway, or the shadow map isn't drawn)
export function partDraw(hidden, casts) {
  if (!hidden) return { visible: true, ghost: false };
  return casts ? { visible: true, ghost: true } : { visible: false, ghost: false };
}

// Whether a mesh the line of a press meets is drawn in the picture now: it and every group over it shown, and its material
// writing colour (a ghost writes none). A press goes through what the screen does not show, as on the desktop: a crown
// hidden over the character never takes the press on the door, chest, hole or rope behind it. (A line test meets a mesh
// whether it is shown or not: the caller asks this of each hit.)
export function drawnForPress(obj) {
  if (!obj) return false;
  const m = obj.material;
  if (m && !Array.isArray(m) && m.colorWrite === false) return false;
  for (let o = obj; o; o = o.parent) if (o.visible === false) return false;
  return true;
}

// ---- the desktop's own fading rule (the assets site's hiders file: each part's collider) ----
// The desktop sweeps a sphere of radius 1 from the camera to the character's feet and "blocks" each fading part whose
// BoxCollider it meets; one met before and not now is "unblocked". A blocked part's material raises its alpha clip to
// 1 over a third of a second, an unblocked one lowers it to 0.01: nothing is hidden whole. The shaders draw a pixel only
// while (its see-through alpha - its dither threshold) >= the clip, so a clip of 1 dissolves the part except far from
// the screen's centre, and the shadow pass (texel alpha against the clip) keeps it whole.

// The distance from the segment a -> b to the box [lo, hi] is at most r: the sphere's sweep meets the box (its rounded
// edges and corners, not the box grown square by r).
export function sweepMeets(lo, hi, a, b, r = HIDE_RADIUS) {
  if (!crosses(lo, hi, a, b, r)) return false;   // (outside the square-grown box: surely not)
  const d2 = (t) => {
    let s = 0;
    for (let k = 0; k < 3; k++) {
      const p = a[k] + (b[k] - a[k]) * t, e = p < lo[k] ? lo[k] - p : p > hi[k] ? p - hi[k] : 0;
      s += e * e;
    }
    return s;
  };
  // the distance to a box along a line is convex in t: a golden-section search finds its least
  let x0 = 0, x1 = 1;
  const g = (Math.sqrt(5) - 1) / 2;
  let c = x1 - g * (x1 - x0), d = x0 + g * (x1 - x0), fc = d2(c), fd = d2(d);
  for (let i = 0; i < 60 && x1 - x0 > 1e-7; i++) {
    if (fc <= fd) { x1 = d; d = c; fd = fc; c = x1 - g * (x1 - x0); fc = d2(c); } else { x0 = c; c = d; fc = fd; d = x0 + g * (x1 - x0); fd = d2(d); }
  }
  return Math.min(fc, fd, d2(0), d2(1)) <= r * r;
}

// The triangles of one mesh joined where they share a vertex (or a vertex's place): its loose pieces, each with its box
// in the positions' own axes. -> [{ tris, lo, hi }]
export function pieces(positions, index) {
  const nTri = (index.length / 3) | 0, nv = (positions.length / 3) | 0;
  const parent = new Int32Array(nv).map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  const seen = new Map();
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(positions[3 * i] * 1000)},${Math.round(positions[3 * i + 1] * 1000)},${Math.round(positions[3 * i + 2] * 1000)}`;
    const j = seen.get(k);
    if (j === undefined) seen.set(k, i); else join(i, j);
  }
  for (let t = 0; t < nTri; t++) { join(index[3 * t], index[3 * t + 1]); join(index[3 * t], index[3 * t + 2]); }
  const byRoot = new Map();
  for (let t = 0; t < nTri; t++) {
    const r = find(index[3 * t]);
    let p = byRoot.get(r);
    if (!p) byRoot.set(r, p = { tris: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
    p.tris.push(t);
    for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) {
      const v = positions[3 * index[3 * t + c] + a];
      if (v < p.lo[a]) p.lo[a] = v;
      if (v > p.hi[a]) p.hi[a] = v;
    }
  }
  return [...byRoot.values()];
}

// Which hiders-file part each loose piece of a chunk's "crown" mesh belongs to: rows [[texs, lo, hi, clo, chi, shading]]
// (game axes), tex: the mesh's texture name, pieces in game axes too. A piece goes to the smallest drawn box of a row
// naming its texture that holds it whole (tol: the chunk files' rounding). A piece no one row holds (two parts whose
// triangles touch, joined into one piece: a stall's awning in two halves) is taken triangle by triangle, each to the
// smallest row holding it (triBox(t) -> [lo, hi], the triangle's box; none given: the piece stays whole). -> Map(row index
// -> [piece]), and the pieces no row holds (never blocked: a part with no collider)
export function assignPieces(pcs, rows, tex, tol = 0.02, triBox = null) {
  const cand = [];
  rows.forEach((r, i) => { if (r[0].includes(tex)) cand.push(i); });
  const vol = (r) => (r[2][0] - r[1][0]) * (r[2][1] - r[1][1]) * (r[2][2] - r[1][2]);
  const holder = (lo, hi) => {
    let best = -1, bv = Infinity;
    for (const i of cand) {
      const r = rows[i];
      let inside = true;
      for (let a = 0; a < 3 && inside; a++) if (lo[a] < r[1][a] - tol || hi[a] > r[2][a] + tol) inside = false;
      if (inside && vol(r) < bv) { best = i; bv = vol(r); }
    }
    return best;
  };
  const out = new Map(), loose = [];
  const give = (i, p) => { if (!out.has(i)) out.set(i, []); out.get(i).push(p); };
  for (const p of pcs) {
    const best = holder(p.lo, p.hi);
    if (best >= 0) { give(best, p); continue; }
    if (!triBox || !cand.length) { loose.push(p); continue; }
    const by = new Map(), left = [];
    for (const t of p.tris) {
      const [lo, hi] = triBox(t), i = holder(lo, hi);
      if (i < 0) left.push(t); else { if (!by.has(i)) by.set(i, []); by.get(i).push(t); }
    }
    for (const [i, tris] of by) give(i, { tris, lo: p.lo, hi: p.hi });
    if (left.length) loose.push({ tris: left, lo: p.lo, hi: p.hi });
  }
  return { parts: out, loose };
}

// One part's alpha clip this frame, as the desktop eases it: st {clip, from, to, t} (t null: still; start
// with clipState(material's own clip)), blocked this frame and before (was), dt seconds. A block starts an ease to
// `blocked` unless the clip is there already; an unblock eases to `unblocked` unless the clip is at or under it; an ease
// runs from the clip it started at, at `fade` a second (the desktop's ease: each frame the clip set from its time,
// then the time moved; once past 1, the clip set to the end and the ease done).
export const HIDER_RULE = { fade: 3.0, blocked: 1.0, unblocked: 0.01 };
export const clipState = (clip) => ({ clip, from: clip, to: clip, t: null });
export function clipStep(st, blocked, was, dt, rule = HIDER_RULE) {
  if (blocked && !was && st.clip < rule.blocked) { st.from = st.clip; st.to = rule.blocked; st.t = 0; }
  else if (!blocked && was && st.clip > rule.unblocked) { st.from = st.clip; st.to = rule.unblocked; st.t = 0; }
  if (st.t == null) return st.clip;
  if (st.t > 1) { st.clip = st.to; st.t = null; return st.clip; }
  st.clip = st.from + (st.to - st.from) * Math.max(0, st.t);
  st.t += dt * rule.fade;
  return st.clip;
}

// Does the segment from `eye` to `target` meet the box [lo, hi] grown by `r` on every side? (the slab test)
export function crosses(lo, hi, eye, target, r = HIDE_RADIUS) {
  let t0 = 0, t1 = 1;
  for (let a = 0; a < 3; a++) {
    const d = target[a] - eye[a], l = lo[a] - r, h = hi[a] + r;
    if (Math.abs(d) < 1e-9) { if (eye[a] < l || eye[a] > h) return false; continue; }
    let a0 = (l - eye[a]) / d, a1 = (h - eye[a]) / d;
    if (a0 > a1) [a0, a1] = [a1, a0];
    if (a0 > t0) t0 = a0;
    if (a1 < t1) t1 = a1;
    if (t0 > t1) return false;
  }
  return true;
}
