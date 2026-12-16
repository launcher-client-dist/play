// The general head pieces (outfit stage 2: the 25 NPC head pieces 2001-2025, the Christmas Cap and Bonnet first), drawn on a player's
// body as the desktop draws them. The assets site's latest.json "pieces" names a folder with caps.json and one small
// model per piece (its own triangles of the NPC's head piece, in that NPC mesh's own space, its own colours). caps.json:
//   {version: 2, bone: <the head bone's name>, pieces: {<id>: {file, rows: "<id>.json", names, keys}}}, and each <id>.json
//   {bodies: {"<actor>[f]_<level 0-2>": {   (fetched when the piece is first drawn; version 1 kept the bodies in caps.json itself)
//     local: the 16 numbers (row by row) that take the piece's points into the head bone's own space (where it sits on
//            that body, its scale and lift included),
//     move: [[ox, oy, oz, nx, ny, nz], ...]: points of the body that change while the piece is worn, by their place in the
//           body's own space (old -> new): the hair that pokes through, tucked inside the piece; the level's own loose
//           hat or helm the piece crosses, folded away,
//     cloth_off: the body's hanging hair (ponytail, braid) crossing it: hidden while it is worn (non-empty: hide)}}}}}
// A body the table doesn't list can't wear that piece (the server's list keeps it off those): nothing is drawn.
// The body's own model files are packed (positions as whole numbers, the mesh's own position and scale turning them back
// into the body's space), so a point is found by its place, not its number; every point at that place moves.

export const HEAD_SLOT = 1;
const NEAR = 5e-4;   // metres: a body's point and the table's old place are the same point (packing moves it < 0.03 mm)

// the packed points of a body's mesh -> their places in the body's own space ([x, y, z] arrays)
export function bodyPlaces(pos, offset, scale) {
  const n = pos.count, out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    out[i * 3] = pos.getX(i) * scale[0] + offset[0];
    out[i * 3 + 1] = pos.getY(i) * scale[1] + offset[1];
    out[i * 3 + 2] = pos.getZ(i) * scale[2] + offset[2];
  }
  return out;
}

// the table's moves matched to a body's points -> [[index, nx, ny, nz], ...] (the new place in the body's own space);
// a move no point matches is left out (counted in `missed`)
export function matchMoves(places, moves) {
  const cell = (x) => Math.round(x / NEAR);
  const grid = new Map();
  const n = places.length / 3;
  for (let i = 0; i < n; i++) {
    const k = `${cell(places[i * 3])},${cell(places[i * 3 + 1])},${cell(places[i * 3 + 2])}`;
    (grid.get(k) || grid.set(k, []).get(k)).push(i);
  }
  const out = [];
  let missed = 0;
  for (const m of moves) {
    const cx = cell(m[0]), cy = cell(m[1]), cz = cell(m[2]);
    let found = false;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const i of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) || []) {
        const ex = places[i * 3] - m[0], ey = places[i * 3 + 1] - m[1], ez = places[i * 3 + 2] - m[2];
        if (ex * ex + ey * ey + ez * ez <= NEAR * NEAR) { out.push([i, m[3], m[4], m[5]]); found = true; }
      }
    }
    if (!found) missed++;
  }
  out.missed = missed;
  return out;
}

// the table's row for a piece on a body key, or null (not a piece this client draws, or not that body)
export function capRow(doc, piece, key) {
  return doc?.pieces?.[String(piece)]?.bodies?.[key] || null;
}
// the pieces this client can draw (its index's ids)
export const drawnPieces = (doc) => new Set(Object.keys(doc?.pieces || {}).map(Number));

// The page's side: `base` the folder's URL (null: no pieces on this site). dress(root, key, piece) puts the piece on a
// clone of a player's body (view/scene.js actorInstance's root; a portrait's) and returns true when it drew it.
// paint(srcMaterial, colours) -> a material in the wearer's colours, for a piece the index marks `tint` (stage 3's outfit pieces: the
// outfit's own grey texture and tint mask, as a player body's; view/scene.js `tinted`)
export function createCaps({ THREE, base, loader, paint = null }) {
  let doc = null, docP = null;
  const models = new Map();
  const table = () => (docP ||= (base ? fetch(new URL("caps.json", base).href).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null))
    .then((d) => (doc = d)).catch((e) => { console.warn("pieces:", e.message); return null; }));
  function model(piece) {
    if (!models.has(piece)) {
      models.set(piece, table().then(async (d) => {
        const p = d?.pieces?.[String(piece)];
        if (!p) return null;
        if (!p.bodies && p.rows) p.bodies = (await fetch(new URL(p.rows, base).href).then((r) => (r.ok ? r.json() : null)))?.bodies || {};   // (version 2: its rows apart)
        const l = await loader();
        const one = async (file) => {
          const buf = await fetch(new URL(file, base).href).then((r) => r.arrayBuffer());
          const g = await new Promise((ok, bad) => l.parse(buf, base, ok, bad));
          let mesh = null;
          g.scene.traverse((n) => { if (n.isMesh && !mesh) mesh = n; });
          if (!mesh) return null;
          const m = mesh.material;
          for (const t of [m.map, m.aoMap]) if (t) { t.colorSpace = THREE.NoColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
          return { geo: mesh.geometry, src: m, mat: new THREE.MeshLambertMaterial({ map: m.map || null, side: THREE.DoubleSide }) };
        };
        // (stage 3: a model per sex, `files`; stage 2: one, `file`)
        const parts = {};
        if (p.files) for (const [sex, f] of Object.entries(p.files)) parts[sex] = Array.isArray(f) ? await Promise.all(f.map(one)) : await one(f);
        else parts["*"] = await one(p.file);
        return { parts, tint: !!p.tint };
      }).catch((e) => { console.warn("piece", piece, e.message); return null; }));
    }
    return models.get(piece);
  }
  // the body's own mesh (the most points) and its other skinned meshes
  function meshes(root) {
    const all = [];
    root.traverse((n) => { if (n.isSkinnedMesh) all.push(n); });
    all.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count);
    return { body: all[0] || null, rest: all.slice(1) };
  }
  // does most of a skinned mesh hang on bone `bi` (a ponytail on the head)
  function onBone(mesh, bi) {
    const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
    if (!si || !sw) return false;
    let on = 0;
    for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === bi) on += sw.getComponent(i, k);
    return on > si.count * 0.5;
  }
  // the piece ready to draw (its table and model loaded) -> its model, or null
  async function prepare(piece) {
    if (!piece) return null;
    await table();
    return model(piece);
  }
  // the piece on a body now (prepare()'s model in hand) -> true when drawn
  function apply(root, key, piece, mdl, colors = null) {
    const row = capRow(doc, piece, key);
    const part = mdl && (mdl.parts[row?.sex] || mdl.parts["*"]);
    if (!row || !part) return false;
    if (Array.isArray(part)) return applyParts(root, piece, mdl, part, doc.pieces[String(piece)].parts?.[row.sex] || [], row, colors);
    const { body, rest } = meshes(root);
    if (!body) return false;
    const bone = THREE.PropertyBinding.sanitizeNodeName(doc.bone);   // (the loader's names: "DEF-spine.006" is "DEF-spine006")
    const bi = body.skeleton.bones.findIndex((b) => b.name === bone || b.name === doc.bone);
    if (bi < 0) return false;
    const head = body.skeleton.bones[bi];
    // the body's points that move: on a copy of its geometry (the file's is shared by every clone of it)
    if (row.move.length) {
      const geo = body.geometry.clone(), pos = geo.attributes.position;
      const s = body.scale.toArray(), o = body.position.toArray();
      const hits = matchMoves(bodyPlaces(pos, o, s), row.move);
      const whole = !(pos.array instanceof Float32Array);   // (packed: whole numbers)
      const top = whole ? 2 ** (8 * pos.array.BYTES_PER_ELEMENT) - 1 : Infinity;
      for (const [i, x, y, z] of hits) {
        const q = [(x - o[0]) / s[0], (y - o[1]) / s[1], (z - o[2]) / s[2]];
        pos.setXYZ(i, ...(whole ? q.map((v) => Math.min(top, Math.max(0, Math.round(v)))) : q));
      }
      pos.needsUpdate = true;
      body.geometry = geo;
      if (hits.missed) console.warn(`piece ${piece} on ${key}: ${hits.missed} of ${row.move.length} points not found`);
    }
    if (row.cloth_off?.length) for (const m of rest) if (onBone(m, m.skeleton.bones.indexOf(head))) m.visible = false;
    const mat = mdl.tint && paint ? paint(part.src, colors) : part.mat;   // (an outfit piece: in the wearer's colours)
    const cap = new THREE.Mesh(part.geo, mat);
    cap.name = `piece_${piece}`;
    cap.matrixAutoUpdate = false;
    cap.matrix.set(...row.local);
    cap.frustumCulled = false;
    cap.userData.piece = piece;
    head.add(cap);
    root.updateMatrixWorld(true);
    return true;
  }
  // a piece in parts (stage 3's capes and shoulders): each part's model rigidly on its own bone of the wearer, at the source's bind
  // (all player bodies share the skeleton); a cape hides the wearer's own cape (its cloth meshes not on the head)
  function applyParts(root, piece, mdl, models, metas, row, colors) {
    const { body, rest } = meshes(root);
    if (!body) return false;
    const byName = new Map(body.skeleton.bones.map((b) => [b.name, b]));
    let n = 0;
    models.forEach((m, i) => {
      const meta = metas[i]; if (!m || !meta) return;
      const bone = byName.get(THREE.PropertyBinding.sanitizeNodeName(meta.bone)) || byName.get(meta.bone);
      if (!bone) return;
      const mesh = new THREE.Mesh(m.geo, mdl.tint && paint ? paint(m.src, colors) : m.mat);
      mesh.name = `piece_${piece}_${i}`; mesh.matrixAutoUpdate = false; mesh.matrix.set(...meta.local); mesh.frustumCulled = false;
      mesh.userData.piece = piece; bone.add(mesh); n++;
    });
    if (row.cloth_off?.length) {
      const head = byName.get(THREE.PropertyBinding.sanitizeNodeName(doc.bone));
      for (const r of rest) if (!onBone(r, r.skeleton.bones.indexOf(head))) r.visible = false;
    }
    root.updateMatrixWorld(true);
    return n > 0;
  }
  async function dress(root, key, piece, colors = null) {
    const mdl = await prepare(piece);
    return apply(root, key, piece, mdl, colors);
  }
  return { dress, prepare, apply, table, drawn: () => drawnPieces(doc), ready: () => !!doc };
}
