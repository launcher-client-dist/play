// The snow lying on Basile, stopping at its wall, while the server's WorldEffects bits 1 AND 2 are on (net/worldfxrec.js,
// world/state.js snowCover, snowCity); bit 1 alone draws nothing, as the desktop's. The full look's ground, roofs and props
// draw the game's own textures; the assets site's snow pack (world/assets-cache.js loadSnowCover) holds, for each texture
// Basile's snow draws, a twin whose texels drawn on upward faces open to the sky carry the Snowy Mountains' own snow (and
// the game's own snow versions of its stones, trees, barrels, crates, and its snow grass blades as Nordha grows them), and
// the city: its snowed cells, inside the wall, and a fade band of whole tiles along a noisy line where it has none. Each
// mesh with a twin is split by those cells, its snowed triangles drawn by a twin copy of its material (the scene's own
// make, so the level cut and the light are the page's), the rest by its own, by the desktop's two rules: the map's ground
// and buildings a triangle at a time (its cell; an upward face with an arch or a porch over it, the pack's roof, takes
// none), a prop whole (the pack's props: the textures only props draw; a piece by the cell under its centre). A pack with
// no city draws nothing.
// Off, its own triangles again. Under a roof or in a cave (the view's cut: covered) the cover is held off, as
// the desktop's: a floor that shares its texels with a street never shows snow to the player on it, and caves stay as they
// are; held, each mesh is whole again but its split is kept and put on again on leaving (none made again), as the desktop
// keeps its copies; the server's bits off forget them. The switch waits: off after COVERED_MS under cover, on after OPEN_MS
// in the open (no flicker under an eave).
export const COVERED_MS = 700, OPEN_MS = 400;
// -> a hold: step(covered, nowMs) -> true while held off (the desktop's snowcovercore.h scv_sky)
export function skyHold() {
  let seen = false, held = false, pending = false, since = 0;
  return (covered, now) => {
    covered = !!covered;
    if (!seen) { seen = true; held = covered; return held; }
    if (covered === held) { pending = false; return held; }
    if (!pending) { pending = true; since = now; }
    if (now - since >= (covered ? COVERED_MS : OPEN_MS)) { held = covered; pending = false; }
    return held;
  };
}

// The pack's city -> snowed(x, z) (game cells; outside its box: none), or null
export function cityCells(city) {
  if (!city || !city.cells || !(city.w > 0) || !(city.h > 0)) return null;
  const raw = typeof atob === "function" ? atob(city.cells) : Buffer.from(city.cells, "base64").toString("binary");
  const bits = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bits[i] = raw.charCodeAt(i);
  const { x0, z0, w, h } = city;
  return (x, z) => {
    if (x < x0 || z < z0 || x >= x0 + w || z >= z0 + h) return false;
    const i = (z - z0) * w + (x - x0);
    return ((bits[i >> 3] >> (i & 7)) & 1) === 1;
  };
}

// The pack's roof -> under(x, z): the height an upward face on that cell must reach to take snow, or null. Below it something
// of the map's own ground and buildings stands more than 0.9 over the face (an arch, a gate's passage, a porch), as the
// desktop holds it: {cells: [[x, z, height], ...]}. -> null when there is none.
export function roofCells(roof) {
  const m = new Map();
  for (const c of (roof && Array.isArray(roof.cells) ? roof.cells : [])) if (Array.isArray(c) && c.length >= 3) m.set(`${c[0]},${c[1]}`, +c[2]);
  return m.size ? (x, z) => { const t = m.get(`${x},${z}`); return t === undefined ? null : t; } : null;
}

// A geometry's position attribute -> its xyz, 3 numbers a vertex, as the mesh's matrix expects them. The full look's
// positions are quantized and padded to 4 values a vertex (three makes them an interleaved attribute: its array holds
// the padding too), so anything but a plain 3-wide array is read through the attribute's own getters.
export function positionsOf(attr) {
  if (!attr) return null;
  if (!attr.isInterleavedBufferAttribute && !attr.normalized && (attr.itemSize ?? 3) === 3) return attr.array;
  const n = attr.count, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { out[3 * i] = attr.getX(i); out[3 * i + 1] = attr.getY(i); out[3 * i + 2] = attr.getZ(i); }
  return out;
}

// A mesh's triangles split by the city: -> Uint8Array (1 snowed) a triangle, or null (none snowed). positions: the
// geometry's xyz (positionsOf); index: its indices or null; m: its matrixWorld's 16 elements (three's world: game axes
// with z mirrored); under: roofCells' (an upward face lower than its cell's height takes none), or null. The desktop's rule
// for its chunk meshes (the map's own ground and buildings).
// A triangle's cell: an upward or downward face's own; a side face's cube's (its centre half a cell in from its face).
export function splitTriangles(positions, index, m, snowed, under = null) {
  const n = index ? index.length / 3 : positions.length / 9;
  const out = new Uint8Array(n);
  let any = false;
  const P = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) {
      const v = index ? index[3 * t + k] : 3 * t + k;
      const x = positions[3 * v], y = positions[3 * v + 1], z = positions[3 * v + 2];
      P[3 * k] = m[0] * x + m[4] * y + m[8] * z + m[12];
      P[3 * k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      P[3 * k + 2] = -(m[2] * x + m[6] * y + m[10] * z + m[14]);   // (game z)
    }
    const ax = P[3] - P[0], ay = P[4] - P[1], az = P[5] - P[2], bx = P[6] - P[0], by = P[7] - P[1], bz = P[8] - P[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
    let cx = (P[0] + P[3] + P[6]) / 3, cz = (P[2] + P[5] + P[8]) / 3;
    if (Math.abs(ny) <= 0.3) {                                 // a side: the cell on either side that is snowed wins (the winding's sign
      const a = snowed(Math.floor(cx - nx * 0.5 + 0.5), Math.floor(cz - nz * 0.5 + 0.5));   //  flips with the mirror)
      const b = snowed(Math.floor(cx + nx * 0.5 + 0.5), Math.floor(cz + nz * 0.5 + 0.5));
      out[t] = a && b ? 1 : 0;
    } else {
      const x = Math.floor(cx + 0.5), z = Math.floor(cz + 0.5);
      out[t] = snowed(x, z) ? 1 : 0;
      if (out[t] && under && ny > 0.3) {                         // (an upward face under an arch or a porch: none)
        const h = under(x, z);
        if (h !== null && Math.max(P[1], P[4], P[7]) < h) out[t] = 0;
      }
    }
    if (out[t]) any = true;
  }
  return any ? out : null;
}

// A prop's triangles, as the desktop covers a prop: the whole renderer takes its twin when the cell under the centre of its
// bounds is snowed. In the full look a prop is a connected piece of a mesh (triangles sharing vertices): -> Uint8Array (1
// snowed) a triangle, or null (none snowed). Same arguments as splitTriangles.
export function splitPieces(positions, index, m, snowed) {
  const nv = positions.length / 3, n = index ? index.length / 3 : nv / 3;
  const up = new Int32Array(nv);
  for (let i = 0; i < nv; i++) up[i] = i;
  const root = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  const vi = (t, k) => (index ? index[3 * t + k] : 3 * t + k);
  for (let t = 0; t < n; t++) {
    const a = root(vi(t, 0));
    for (let k = 1; k < 3; k++) { const b = root(vi(t, k)); if (b !== a) up[b] = a; }
  }
  const box = new Map();   // root -> [x0, z0, x1, z1] (game axes)
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const v = vi(t, k), x = positions[3 * v], y = positions[3 * v + 1], z = positions[3 * v + 2];
    const gx = m[0] * x + m[4] * y + m[8] * z + m[12], gz = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
    const r = root(v), b = box.get(r);
    if (!b) box.set(r, [gx, gz, gx, gz]);
    else { if (gx < b[0]) b[0] = gx; if (gz < b[1]) b[1] = gz; if (gx > b[2]) b[2] = gx; if (gz > b[3]) b[3] = gz; }
  }
  const on = new Map();
  for (const [r, b] of box) on.set(r, snowed(Math.floor((b[0] + b[2]) / 2 + 0.5), Math.floor((b[1] + b[3]) / 2 + 0.5)) ? 1 : 0);
  const out = new Uint8Array(n);
  let any = false;
  for (let t = 0; t < n; t++) { out[t] = on.get(root(vi(t, 0))); if (out[t]) any = true; }
  return any ? out : null;
}

// Whether the falling snow shows where the player stands (the desktop's worldfxcore.h wfc_snow_here): the server's bit 0; with its bit 2
// (the event scoped to Basile) only on one of Basile's cells (inCity true); inCity null (not known: no pack, no city in it, not loaded
// yet) -> everywhere, as without bit 2.
export function snowHere(snow, cityBit, inCity) {
  if (!snow) return false;
  if (!cityBit) return true;
  return inCity !== false;
}

// -> the cover: setOn(cover, city), addMaterial(mat, tex) / addMesh(mesh) as the full look's are made, drop*, now() for the
// tests. openPack() -> the pack ({textures, url(name), city}) or null; makeTexture(url) -> a texture drawn as the full look's
// are; makeTwin(material, texture, tex) -> a copy of a material drawing the twin (the scene's own make)
export function createSnowCover(openPack, makeTexture, makeTwin = null) {
  let wanted = false, city = false, held = false, on = false, pack = null, opening = null, snowed = null, under = null;
  let props = new Set();      // the twins only props draw (the pack's props): each piece whole, by its centre's cell
  const hold = skyHold();
  const mats = new Map();     // texture name -> Set of materials drawing it (the tests' counts: materials, noTwin)
  const meshes = new Set();   // the meshes that may split
  const split = new Map();    // mesh -> {index, material} as they were
  const made = new Map();     // mesh -> its split {index, keep, snow, material}: kept while held under a roof, dropped when off
  const twins = new Map();    // texture name -> the twin texture (made once), or null (none in the pack)
  const twinMats = new Map(); // material -> its twin copy
  let splits = 0, reused = 0;  // (splits made; kept splits put on again)
  // own: the texture it replaces (its flipY kept: the full look's glTF textures count v from the image's top, the grass
  // blades' from its bottom)
  function twin(tex, own) {
    const flip = !!(own && own.flipY), key = flip ? tex + "|flip" : tex;
    let t = twins.get(key);
    if (t === undefined) {
      const url = pack && pack.url(tex);
      t = url ? makeTexture(url) : null;
      if (t && flip) { t.flipY = true; t.needsUpdate = true; }
      twins.set(key, t);
    }
    return t;
  }
  // a mesh's triangles. mode "show": split (its kept split put on again, else made); "hide" (held under a roof or in a cave):
  // whole again, its split kept, as the desktop keeps its copies (none made again on leaving); "drop" (the cover off): whole
  // again, its split forgotten
  function apply(mesh, mode) {
    const was = split.get(mesh);
    if (mode !== "show") {
      if (was) { mesh.geometry.setIndex(was.index); mesh.geometry.clearGroups(); mesh.material = was.material; split.delete(mesh); }
      if (mode === "drop") made.delete(mesh);
      return;
    }
    if (was || !snowed || !makeTwin) return;
    const g = mesh.geometry, mk = made.get(mesh);
    if (mk) {                                                    // (back from under a roof: the same split again)
      split.set(mesh, { index: g.index, material: mesh.material });
      g.setIndex(mk.index); g.clearGroups(); g.addGroup(0, mk.keep, 0); g.addGroup(mk.keep, mk.snow, 1);
      mesh.material = mk.material;
      reused++;
      return;
    }
    const mat = mesh.material, tex = mat && mat.userData && mat.userData.tex;
    if (!tex || Array.isArray(mat)) return;
    const t = twin(tex, mat.map); if (!t) return;
    const pos = g.attributes.position; if (!pos) return;
    mesh.updateWorldMatrix(true, false);
    const idx = g.index ? g.index.array : null;
    const xyz = positionsOf(pos), mw = mesh.matrixWorld.elements;
    const bits = props.has(tex) ? splitPieces(xyz, idx, mw, snowed) : splitTriangles(xyz, idx, mw, snowed, under);
    if (!bits) return;
    const n = bits.length, keep = [], snow = [];
    for (let i = 0; i < n; i++) {
      const dst = bits[i] ? snow : keep;
      for (let k = 0; k < 3; k++) dst.push(idx ? idx[3 * i + k] : 3 * i + k);
    }
    let copy = twinMats.get(mat);
    if (!copy) { copy = makeTwin(mat, t, tex); twinMats.set(mat, copy); }
    split.set(mesh, { index: g.index, material: mat });
    g.setIndex(keep.concat(snow));   // (three picks 16- or 32-bit indices by the largest)
    g.clearGroups();
    g.addGroup(0, keep.length, 0);
    g.addGroup(keep.length, snow.length, 1);
    mesh.material = [mat, copy];
    made.set(mesh, { index: g.index, keep: keep.length, snow: snow.length, material: mesh.material });
    splits++;
  }
  function all() {
    const mode = on && pack && snowed ? "show" : wanted && city ? "hide" : "drop";   // (held: hide; the server's bits off: drop)
    for (const mesh of meshes) apply(mesh, mode);
  }
  let opened = false;   // (the pack asked for and answered: null or the pack)
  function open() {
    opening = opening || Promise.resolve(openPack ? openPack() : null).catch(() => null).then((p) => {
      pack = p; snowed = p ? cityCells(p.city) : null; under = p ? roofCells(p.roof) : null;
      props = new Set(p && Array.isArray(p.props) ? p.props : []);
      opened = true;
      if (on) all();
    });
    return opening;
  }
  function shown() {
    const v = wanted && city && !held;                         // (bit 1 without bit 2: none)
    if (v === on) return;
    on = v;
    if (on && !pack) { open(); return; }
    all();
  }
  return {
    // each frame: covered (a roof or a cave over the player), now in ms
    frame(covered, now) { const h = hold(covered, now); if (h !== held) { held = h; shown(); } },
    // cover: the server's bit 1; cityOnly: its bit 2 (both needed)
    setOn(v, cityOnly = false) { wanted = !!v; city = !!cityOnly; shown(); },
    addMaterial(mat, tex) {
      if (!tex) return;
      let set = mats.get(tex); if (!set) mats.set(tex, (set = new Set()));
      set.add(mat);
    },
    dropMaterial(mat, tex) { mats.get(tex)?.delete(mat); },
    addMesh(mesh) { meshes.add(mesh); if (on && pack && snowed) apply(mesh, "show"); },
    dropMesh(mesh) { meshes.delete(mesh); split.delete(mesh); made.delete(mesh); },
    // Basile's cells for the falling snow (bits 0 and 2): true on one, false off them, null not known (the pack not loaded yet:
    // it is asked for here, once; none on the site, or no city in it)
    cityAt(x, z) {
      if (!snowed) { if (!opened) open(); return null; }
      return snowed(x, z);
    },
    now: () => ({ on, wanted, cityBit: city, held, pack: !!pack, city: !!snowed, twins: pack ? Object.keys(pack.textures).length : 0,
      materials: [...mats.values()].reduce((n, s) => n + s.size, 0), meshes: meshes.size, splits, split: split.size, kept: made.size, reused,
      noTwin: pack ? [...mats.keys()].filter((t) => !pack.url(t)).length : 0 }),
    // (tests: the registered textures the pack has no twin for, the first n)
    noTwinList: (n = 40) => (pack ? [...mats.keys()].filter((t) => !pack.url(t)).slice(0, n) : []),
  };
}
