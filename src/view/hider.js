// The game's MeshHider, as far as the page can read it: a part of the map's props (a tree's crown, a stall's awning, a well's
// roof) is hidden whole while the client's sphere (radius 1) swept from the camera to the character's feet meets the part's
// box, from the picture only (its shadow stays: partDraw). The "full" look carries the parts apart only by
// material, a chunk's crown parts in ONE mesh; splitParts tells them apart again by their triangles (joined where they share
// a vertex or their boxes overlap), each with its own box. Pure functions (the tests), no three.js.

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
