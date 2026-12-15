// The snow lying on Basile, stopping at its wall, while the server's WorldEffects bits 1 AND 2 are on (net/worldfxrec.js,
// world/state.js snowCover, snowCity); bit 1 alone draws nothing, as the desktop's. The full look's ground, roofs and props
// draw the game's own textures; the assets site's snow pack (world/assets-cache.js loadSnowCover) holds, for each texture
// Basile's snow draws, a twin whose texels drawn on upward faces open to the sky carry the Snowy Mountains' own snow (and
// the game's own snow versions of its stones, trees, barrels, crates, and its snow grass blades as Nordha grows them), and
// the city: its snowed cells, inside the wall, and a fade band of whole tiles along a noisy line where it has none. Each
// mesh with a twin is split by those cells, its snowed triangles drawn by a twin copy of its material (the scene's own
// make, so the level cut and the light are the page's), the rest by its own. A pack with no city draws nothing.
// Off, its own triangles again. Under a roof or in a cave (the view's cut: covered) the cover is held off, as
// the desktop's: a floor that shares its texels with a street never shows snow to the player on it, and caves stay as they
// are. The switch waits: off after COVERED_MS under cover, on after OPEN_MS in the open (no flicker under an eave).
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
// with z mirrored).
// A triangle's cell: an upward or downward face's own; a side face's cube's (its centre half a cell in from its face).
export function splitTriangles(positions, index, m, snowed) {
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
    } else out[t] = snowed(Math.floor(cx + 0.5), Math.floor(cz + 0.5)) ? 1 : 0;
    if (out[t]) any = true;
  }
  return any ? out : null;
}

// -> the cover: setOn(cover, city), addMaterial(mat, tex) / addMesh(mesh) as the full look's are made, drop*, now() for the
// tests. openPack() -> the pack ({textures, url(name), city}) or null; makeTexture(url) -> a texture drawn as the full look's
// are; makeTwin(material, texture, tex) -> a copy of a material drawing the twin (the scene's own make)
export function createSnowCover(openPack, makeTexture, makeTwin = null) {
  let wanted = false, city = false, held = false, on = false, pack = null, opening = null, snowed = null;
  const hold = skyHold();
  const mats = new Map();     // texture name -> Set of materials drawing it (the tests' counts: materials, noTwin)
  const meshes = new Set();   // the meshes that may split
  const split = new Map();    // mesh -> {index, material} as they were
  const twins = new Map();    // texture name -> the twin texture (made once), or null (none in the pack)
  const twinMats = new Map(); // material -> its twin copy
  let splits = 0;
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
  // a mesh's triangles
  function apply(mesh, show) {
    const was = split.get(mesh);
    if (!show) {
      if (was) { mesh.geometry.setIndex(was.index); mesh.geometry.clearGroups(); mesh.material = was.material; split.delete(mesh); }
      return;
    }
    if (was || !snowed || !makeTwin) return;
    const mat = mesh.material, tex = mat && mat.userData && mat.userData.tex;
    if (!tex || Array.isArray(mat)) return;
    const t = twin(tex, mat.map); if (!t) return;
    const g = mesh.geometry, pos = g.attributes.position; if (!pos) return;
    mesh.updateWorldMatrix(true, false);
    const idx = g.index ? g.index.array : null;
    const bits = splitTriangles(positionsOf(pos), idx, mesh.matrixWorld.elements, snowed);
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
    splits++;
  }
  function all() {
    const show = on && !!pack && !!snowed;
    for (const mesh of meshes) apply(mesh, show);
  }
  function shown() {
    const v = wanted && city && !held;                         // (bit 1 without bit 2: none)
    if (v === on) return;
    on = v;
    if (on && !pack) {
      opening = opening || Promise.resolve(openPack ? openPack() : null).then((p) => {
        pack = p; snowed = p ? cityCells(p.city) : null;
        if (on) all();
      });
      return;
    }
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
    addMesh(mesh) { meshes.add(mesh); if (on && pack && snowed) apply(mesh, true); },
    dropMesh(mesh) { meshes.delete(mesh); split.delete(mesh); },
    now: () => ({ on, wanted, cityBit: city, held, pack: !!pack, city: !!snowed, twins: pack ? Object.keys(pack.textures).length : 0,
      materials: [...mats.values()].reduce((n, s) => n + s.size, 0), meshes: meshes.size, splits, split: split.size,
      noTwin: pack ? [...mats.keys()].filter((t) => !pack.url(t)).length : 0 }),
    // (tests: the registered textures the pack has no twin for, the first n)
    noTwinList: (n = 40) => (pack ? [...mats.keys()].filter((t) => !pack.url(t)).slice(0, n) : []),
  };
}
