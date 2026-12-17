// The desktop's torches and lamps (the render file's "torches"): each one's point light and its flame's particles,
// switched on and off together by the desktop's rule (view/light.js torchOn: night, a cover over the character, heavy
// rain), as each torch's own activator does; the lit props with no activator (campfires, braziers, cave torches, lamps:
// a kind "on": "always") stay lit day and night, as the desktop keeps a light nothing switches, and so does the fog bank
// (the Mist tile's puffs: no light, drawn only in the 3 x 3 chunks round the character, "chunks": 1). The flames: the
// desktop's particle emitters (rate, life, start size and colour, size / colour / speed over the particle's life, the
// radial push, the noise) drawn as the desktop's opaque squares (an alpha clip; the lit ones take the scene's light;
// the fog's shaped by its puff texture). Their paths and colours are sampled from the
// emitters' curves into a small table once, and every particle runs on the GPU from its slot and the time (no work a
// frame but a few uniforms). The lights: the lit torches near the character in one small texture every material of the
// world reads (never three's own lights: their count would rebuild every material). Each piece of the world lights
// itself as the desktop lights the object it is (torchmath.js lightSetBox, foldRest): the desktop's objects are a
// chunk's whole ground (one object), its underground (another) and each prop on its own, so the page picks the lights
// per chunk for the ground (the render file's "pieces": each chunk's two boxes and the ground's textures) and per cell
// for the props; a mesh the file doesn't place (the water, the bodies) picks for its own box. The ground at the
// character's floor takes its cell's pick instead of its chunk's: the desktop's light-only pictures show its ground lit by
// every lamp that reaches it, including lamps its chunk's centre would rank past the 8 it draws (a street's ground by a
// lamp just over the chunk's line), which a pick at the chunk's centre folds to nothing and draws as a step at the line.
import * as THREE from "three";
import { torchOn } from "./light.js";
import { CARRY_UP, lightOf, createStages } from "./carried.js";
import { MAX_LIGHTS, TABLE_N, NEAR, PIXEL_LIGHTS, PIECE_ROWS, PIECE_W, LIGHT_UP, cutLines, placePoint, emitterTable, lightLinear, lightSetBox, foldRest, foldTexels, kindShare, litNow, foldShare, inReach, chunkOf as chunkAt } from "./torchmath.js";
import { renderTexture } from "./water.js";

const GROUND_R = 4;            // the chunks round the character's whose ground and underground are picked for: +-4
const SLOT_W = 32;             // a chunk's slot: its x and z modulo 32 (two chunks that far apart are never both near)
const GROUND_SLOTS = SLOT_W * SLOT_W * 2;   // (two columns a slot: its ground and its underground)
const GRID = 48;               // the props' cells round the character: GRID x GRID
export { torchLit, placePoint, emitterTable } from "./torchmath.js";

// The torches of the render file in the scene: add / drop chunks as they come and go; frame() each frame
export function createTorches(doc, parent, k = 1) {
  const kinds = doc.torches.kinds, rule = doc.torches.rule;
  const pieces = doc.pieces && doc.pieces.boxes ? doc.pieces : null;
  const groundTex = new Set((pieces && pieces.ground) || []);
  // the emitters' tables in one texture: a row per (kind, emitter), geo then colour
  const rows = [];
  kinds.forEach((k, ki) => (k.emitters || []).forEach((e, ei) => rows.push({ ki, ei, t: emitterTable(e) })));
  const rowOf = new Map(rows.map((r, i) => [`${r.ki}/${r.ei}`, i]));
  const texData = new Float32Array(TABLE_N * Math.max(1, rows.length) * 2 * 4);
  rows.forEach((r, i) => { texData.set(r.t.geo, (2 * i) * TABLE_N * 4); texData.set(r.t.col, (2 * i + 1) * TABLE_N * 4); });
  const table = new THREE.DataTexture(texData, TABLE_N, Math.max(1, rows.length) * 2, THREE.RGBAFormat, THREE.FloatType);
  table.magFilter = table.minFilter = THREE.NearestFilter; table.needsUpdate = true;
  // the particles' texture (the fog's puff: its alpha shapes each square as the desktop's textured particle material
  // does); the flames are untextured. One texture: the first emitter's that has one (an emitter with another draws plain)
  const puffSha = (rows.find((r) => r.t.tex) || {}).t?.tex || null;
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  const puff = puffSha && doc.base ? renderTexture(doc.base, puffSha) : white;

  const uniforms = {
    uTPuff: { value: puff },
    uTTime: { value: 0 }, uTOn: { value: 0 }, uTTable: { value: table }, uTRows: { value: Math.max(1, rows.length) * 2 },
    uTRight: { value: new THREE.Vector3(1, 0, 0) }, uTUp: { value: new THREE.Vector3(0, 1, 0) },
    uTLight: { value: new THREE.Color(1, 1, 1) },   // (the scene's light for the lit particles: view/scene.js sets it)
    uTCutY: { value: 1e9 },   // (a torch whose place is over it is on a level the cut hides: no flame; its light stays)
  };
  // the lights' uniforms, shared by every material of the world (torchLit)
  const lightData = new Float32Array(MAX_LIGHTS * 2 * 4);
  const lightTex = new THREE.DataTexture(lightData, MAX_LIGHTS, 2, THREE.RGBAFormat, THREE.FloatType);
  lightTex.magFilter = lightTex.minFilter = THREE.NearestFilter;
  lightTex.needsUpdate = true;
  // the pieces' picks: a column per piece (torchmath.js torchLit), the chunks' slots first, then the props' cells, in
  // blocks of PIECE_W columns (torchmath.js pieceTexel)
  const PCOLS = GROUND_SLOTS + GRID * GRID, PBLOCKS = Math.ceil(PCOLS / PIECE_W);
  const pieceData = new Float32Array(PIECE_W * PBLOCKS * PIECE_ROWS * 4);
  const pieceTex = new THREE.DataTexture(pieceData, PIECE_W, PBLOCKS * PIECE_ROWS, THREE.RGBAFormat, THREE.FloatType);
  pieceTex.magFilter = pieceTex.minFilter = THREE.NearestFilter;
  pieceTex.needsUpdate = true;
  const lights = { uTLTex: { value: lightTex }, uTLN: { value: 0 }, uTLK: { value: k }, uTLLevel: { value: 0 },
    uTPGrid: { value: new THREE.Vector4(0, 0, GRID, GROUND_SLOTS) }, uTPCellG: { value: new THREE.Vector2(0, 0) },
    uTPTex: { value: pieceTex }, uTMIdx: { value: new THREE.Vector4(-1, -1, -1, -1) }, uTMIdx2: { value: new THREE.Vector4(-1, -1, -1, -1) },
    uTMFold: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uTLKs: { value: new THREE.Vector3(1, 1, 1) },
    uTLDebug: { value: 0 } };
  // the lit torches in the texture (world points, ranges, importance) and their version: a piece's pick is kept until
  // they change
  let litList = [], litVer = 0, litKey = "", npix = PIXEL_LIGHTS, nvert = 4, hideCut = true, lightUp = LIGHT_UP, cutEps = 0, cellGround = true;
  // (ownVer: the own-box meshes' pick version, which a carried light's move changes too; litTorchKey / litHeld: the
  // torches' part of the key and the carried lights' cells, to tell a carried light's move from a new set)
  let ownVer = 0, litTorchKey = "", litHeld = [];
  const _box = new THREE.Box3(), _fold = new Float32Array(30), _f32 = new Float32Array(32);
  const at4 = (col, row) => 4 * ((Math.floor(col / PIECE_W) * PIECE_ROWS + row) * PIECE_W + (col % PIECE_W));
  // a piece's pick into the pieces' texture's column col
  function writePiece(col, lo, hi, ids = null) {
    const p = lightSetBox(litList, lo, hi, npix, ids, nvert);
    const put = (row, v) => pieceData.set(v, at4(col, row));
    put(0, [p.pix[0], p.pix[1], p.vert[0], p.vert[1]]);
    put(1, [p.vert[2], p.vert[3], p.pix[2] ?? -1, p.pix[3] ?? -1]);
    foldTexels(foldRest(litList, p.rest, p.ctr, _fold), _f32, 0);
    for (let r = 0; r < 8; r++) put(2 + r, _f32.subarray(4 * r, 4 * r + 4));
  }
  function clearPiece(col) { for (let r = 0; r < PIECE_ROWS; r++) pieceData.set(r < 2 ? [-1, -1, -1, -1] : [0, 0, 0, 0], at4(col, r)); }
  for (let c = 0; c < PCOLS; c++) clearPiece(c);
  // the chunks' slots: the chunks round (gcx, gcz), two columns each (ground, underground; the ground's row 10: the
  // underground's top, under which a point is the underground's); the props' cells from (gx, gz)
  let gcx = Infinity, gcz = Infinity, gx = 0, gz = 0, gy = 0, piecesVer = -1, lastCells = null, written = new Set();
  const chunkOf = (x) => Math.floor((x + 8) / 16);
  const slotOf = (cx, cz) => (((cx % SLOT_W) + SLOT_W) % SLOT_W) * SLOT_W + (((cz % SLOT_W) + SLOT_W) % SLOT_W);
  function piecesFrame(me, cells) {
    const cx = chunkOf(me.x), cz = chunkOf(me.z);
    const moved = Math.abs(Math.round(me.x) - GRID / 2 - gx) > 8 || Math.abs(Math.round(me.z) - GRID / 2 - gz) > 8 || Math.abs(me.y - gy) > 2;
    if (piecesVer === litVer && cx === gcx && cz === gcz && !moved && cells === lastCells) return;
    piecesVer = litVer; gcx = cx; gcz = cz; lastCells = cells;
    if (pieces) {
      const now = new Set();
      for (let dz = -GROUND_R; dz <= GROUND_R; dz++) for (let dx = -GROUND_R; dx <= GROUND_R; dx++) {
        const col = 2 * slotOf(cx + dx, cz + dz), b = pieces.boxes[`${cx + dx}_${cz + dz}`];
        now.add(col);
        for (let u = 0; u < 2; u++) {
          const box = b && b[u];
          if (box) writePiece(col + u, box.slice(0, 3), box.slice(3, 6)); else clearPiece(col + u);
        }
        pieceData.set([b && b[1] ? b[1][4] + 0.05 : -1e9, 0, 0, 0], at4(col, PIECE_ROWS - 1));
      }
      for (const col of written) if (!now.has(col)) { clearPiece(col); clearPiece(col + 1); }   // (far chunks: no torch light)
      written = now;
    }
    gx = Math.round(me.x) - GRID / 2; gz = Math.round(me.z) - GRID / 2; gy = me.y;
    lights.uTPGrid.value.set(gx, gz, GRID, GROUND_SLOTS);
    // (the ground at the character's floor takes its cell's pick too, where the cells are picked: uTPCellG = the cells'
    // middle height, on)
    lights.uTPCellG.value.set(me.y + 0.8, cells && cellGround ? 1 : 0);
    // (a prop's box: its cell, from the character's floor to 2 over it; the light look draws no props)
    if (cells) {
      // (each 8 x 8 block of cells tests only the lights whose reach overlaps it)
      const B = 8, nb = GRID / B, blocks = Array.from({ length: nb * nb }, () => []);
      litList.forEach((l, li) => {
        const r = l.range;
        if (l.pos[1] + r < me.y - 0.2 || l.pos[1] - r > me.y + 1.8) return;
        const i0 = Math.max(0, Math.floor((l.pos[0] - r - gx + 0.5) / B)), i1 = Math.min(nb - 1, Math.floor((l.pos[0] + r - gx + 0.5) / B));
        const j0 = Math.max(0, Math.floor((l.pos[2] - r - gz + 0.5) / B)), j1 = Math.min(nb - 1, Math.floor((l.pos[2] + r - gz + 0.5) / B));
        for (let bj = j0; bj <= j1; bj++) for (let bi = i0; bi <= i1; bi++) blocks[bj * nb + bi].push(li);
      });
      for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++)
        writePiece(GROUND_SLOTS + j * GRID + i, [gx + i - 0.5, me.y - 0.2, gz + j - 0.5], [gx + i + 0.5, me.y + 1.8, gz + j + 0.5],
          blocks[Math.floor(j / B) * nb + Math.floor(i / B)]);
    }
    pieceTex.needsUpdate = true;
  }
  // A carried light moved (the same lights otherwise): only the pieces its old or new reach touches pick again
  // (spheres: [{pos, range}], game axes)
  function repickNear(spheres) {
    if (piecesVer !== litVer) return;   // (a whole pick is due anyway)
    const reach = (lo, hi) => spheres.some((s) => {
      let o = 0;
      for (let k = 0; k < 3; k++) { const v = s.pos[k] < lo[k] ? lo[k] - s.pos[k] : s.pos[k] > hi[k] ? s.pos[k] - hi[k] : 0; o += v * v; }
      return o <= s.range * s.range;
    });
    if (pieces) {
      for (let dz = -GROUND_R; dz <= GROUND_R; dz++) for (let dx = -GROUND_R; dx <= GROUND_R; dx++) {
        const col = 2 * slotOf(gcx + dx, gcz + dz), b = pieces.boxes[`${gcx + dx}_${gcz + dz}`];
        for (let u = 0; u < 2; u++) {
          const box = b && b[u];
          if (box && reach(box.slice(0, 3), box.slice(3, 6))) writePiece(col + u, box.slice(0, 3), box.slice(3, 6));
        }
      }
    }
    if (lastCells) {
      for (const s of spheres) {
        const i0 = Math.max(0, Math.floor(s.pos[0] - s.range - gx)), i1 = Math.min(GRID - 1, Math.ceil(s.pos[0] + s.range - gx));
        const j0 = Math.max(0, Math.floor(s.pos[2] - s.range - gz)), j1 = Math.min(GRID - 1, Math.ceil(s.pos[2] + s.range - gz));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const lo = [gx + i - 0.5, gy - 0.2, gz + j - 0.5], hi = [gx + i + 0.5, gy + 1.8, gz + j + 0.5];
          if (reach(lo, hi)) writePiece(GROUND_SLOTS + j * GRID + i, lo, hi);
        }
      }
    }
    pieceTex.needsUpdate = true;
  }
  // what a mesh is: a chunk's ground (key), a prop, or its own (the default): a vertex attribute (torchmath.js torchLit
  // aTPiece: 0 its own, 1 its cell, 2 + slot its chunk's), so a chunk's meshes need nothing before each draw; ->
  // whether the mesh picks for its own box (it then needs onBefore)
  function setPiece(mesh, kind, key = null, tex = null) {
    let code = 0;
    if (pieces && key && (kind === "ground" || (kind === "full" && tex && groundTex.has(tex)))) {
      const [a, b] = key.split("_").map(Number);
      code = 2 + slotOf(a, b);
    } else if (pieces && kind === "full") code = 1;
    const pos = mesh.geometry && mesh.geometry.attributes.position;
    if (code && pos) mesh.geometry.setAttribute("aTPiece", new THREE.BufferAttribute(new Float32Array(pos.count).fill(code), 1));
    mesh.userData.tOwn = !(code && pos);
    return mesh.userData.tOwn;
  }
  // an own-box mesh's lights (the water, the bodies), as the desktop picks an object's, set before its draw (three calls
  // a mesh's onBeforeRender with the mesh as this)
  function onBefore(renderer, scene, camera, geometry, material) {
    const ud = this.userData;
    {
      let ls = ud.tls;
      if (!ls || ls.ver !== ownVer || this.isSkinnedMesh) {
        if (this.isSkinnedMesh) { _box.min.set(-0.5, 0, -0.5); _box.max.set(0.5, 2, 0.5); _box.applyMatrix4(_m.makeTranslation(_v.setFromMatrixPosition(this.matrixWorld))); }
        else { if (!geometry.boundingBox) geometry.computeBoundingBox(); _box.copy(geometry.boundingBox).applyMatrix4(this.matrixWorld); }
        const lo = [_box.min.x, _box.min.y, -_box.max.z], hi = [_box.max.x, _box.max.y, -_box.min.z];
        const p = lightSetBox(litList, lo, hi, npix, null, nvert);
        const f = new Float32Array(32);
        foldTexels(foldRest(litList, p.rest, p.ctr, _fold), f, 0);
        ls = ud.tls = { ver: ownVer, i0: [p.pix[0], p.pix[1], p.vert[0], p.vert[1]], i1: [p.vert[2], p.vert[3], p.pix[2] ?? -1, p.pix[3] ?? -1], f };
      }
      lights.uTMIdx.value.set(...ls.i0);
      lights.uTMIdx2.value.set(...ls.i1);
      for (let r = 0; r < 8; r++) lights.uTMFold.value[r].fromArray(ls.f, 4 * r);
    }
    material.uniformsNeedUpdate = true;
  }
  const _m = new THREE.Matrix4();
  const chunks = new Map();   // key -> [{light: [x,y,z] | null, kind, emitters: [{at, row}]}]
  // a chunk's placements as entries (only: a filter on the kinds)
  function entriesOf(key, only = null) {
    const list = (doc.torches.at && doc.torches.at[key]) || [];
    return list.filter((inst) => !only || only(kinds[inst[0]])).map((inst) => {
      const k = kinds[inst[0]] || {};
      return { kind: inst[0], light: k.light ? placePoint(inst, k.light.at) : null, l: k.light, rootY: inst[2], on: k.on, always: kindShare(k, 0) === 1,
        k, key,
        emitters: (k.emitters || []).map((e, ei) => ({ at: placePoint(inst, e.at), row: rowOf.get(`${inst[0]}/${ei}`) })) };
    });
  }
  function addChunk(key) {
    if (chunks.has(key)) return;
    chunks.set(key, entriesOf(key));
    dirty = true;
  }
  function dropChunk(key) { if (chunks.delete(key)) dirty = true; }

  // the particles: one instanced square a slot; the flames in one geometry, the fog's puffs in another
  const makeQuad = () => {
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    return q;
  };
  const quad = makeQuad(), fogQuad = makeQuad();
  const vertexShader = `uniform float uTTime; uniform float uTOn; uniform sampler2D uTTable; uniform float uTRows; uniform vec3 uTRight; uniform vec3 uTUp;
uniform vec3 uTLight; uniform float uTCutY;
attribute vec3 aAt; attribute vec4 aSlot; attribute vec4 aEm; attribute vec3 aRoot;   // aSlot: phase (s), period (s), seed, row; aEm: life, radius, noise, lit + 2 x clip; aRoot: the torch's root height, 1 for an always-lit prop, 1 for a textured particle
varying vec4 vCol; varying float vClip; varying vec2 vUv; varying float vTx;
// (the hash's input kept small: past a few thousand the GPU's sin loses its precision and the particles of every place
// fall on the same few offsets, the fog's tens of thousands of puffs as a lattice; the clock's cycles grow it too)
float h1(float n) { n = mod(n, 4096.0); return fract(sin(n * 12.9898 + 78.233) * 43758.5453); }
void main() {
  float life = aEm.x, age = mod(uTTime + aSlot.x, aSlot.y);
  float cyc = floor((uTTime + aSlot.x) / aSlot.y), seed = aSlot.z + cyc * 7.13;
  float u = clamp(age / life, 0.0, 1.0);
  float row = aSlot.w;
  vec4 g = texture2D(uTTable, vec2((u * ${TABLE_N - 1}.0 + 0.5) / ${TABLE_N}.0, (2.0 * row + 0.5) / uTRows));
  vCol = texture2D(uTTable, vec2((u * ${TABLE_N - 1}.0 + 0.5) / ${TABLE_N}.0, (2.0 * row + 1.5) / uTRows));
  float alive = age < life && aRoot.x <= uTCutY ? max(uTOn, aRoot.y) : 0.0;
  float lit = mod(aEm.w, 2.0); vClip = floor(aEm.w / 2.0) / 1e4;
  vUv = position.xy + 0.5; vTx = aRoot.z;
  if (lit > 0.5) vCol.rgb *= uTLight;
  // its start in the emitter's shape (a sphere or half one of the radius), pushed out along that way by the radial speed
  vec3 dir = normalize(vec3(h1(seed) - 0.5, h1(seed + 1.7) * 0.5, h1(seed + 3.1) - 0.5) + 1e-4);
  vec3 p = aAt + dir * aEm.y * h1(seed + 5.3) + dir * g.y + vec3(0.0, g.x, 0.0);
  p += aEm.z * vec3(sin(uTTime * 3.1 + seed * 6.0), 0.0, cos(uTTime * 2.7 + seed * 4.0)) * u;
  vec3 world = vec3(p.x, p.y, -p.z) + (uTRight * position.x + uTUp * position.y) * g.z * alive;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;
  const fragmentShader = `uniform sampler2D uTPuff; varying vec4 vCol; varying float vClip; varying vec2 vUv; varying float vTx;
void main() {
  vec4 tx = vTx > 0.5 ? texture2D(uTPuff, vUv) : vec4(1.0);
  float a = vCol.a * tx.a;
  if (a < max(vClip, 1e-4)) discard;
#ifdef FOG
  gl_FragColor = vec4(vCol.rgb * tx.rgb, a);
#else
  gl_FragColor = vec4(vCol.rgb * tx.rgb, 1.0);
#endif
}`;
  // (the flames: the desktop's opaque squares with an alpha clip, sorted by depth, no blending)
  const mat = new THREE.ShaderMaterial({ uniforms, transparent: false, depthWrite: true, vertexShader, fragmentShader });
  // (the fog's puffs: the desktop's bank is many faint puffs laid over each other, the sea showing through where they
  // are thin (its pictures: soft blue-grey patches, no dither): blended by each puff's alpha x its texture's, no depth
  // written; one colour for every puff, so their order does not matter)
  const fogMat = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, defines: { FOG: 1 },
    vertexShader, fragmentShader });
  const mesh = new THREE.Mesh(quad, mat), fogMesh = new THREE.Mesh(fogQuad, fogMat);
  mesh.frustumCulled = fogMesh.frustumCulled = false;
  mesh.renderOrder = 4; fogMesh.renderOrder = 5;
  parent.add(mesh); parent.add(fogMesh);

  let dirty = true, near = [], at = [Infinity, 0, Infinity], nearAlways = false;
  const limited = kinds.some((k) => k.chunks);   // (kinds drawn only in the chunks round the character: the fog)
  // (those kinds' entries in the chunks round the character the page has not streamed: the open sea's chunks hold
  // nothing else, so the page never adds them, but the desktop draws their fog)
  const reachN = Math.max(0, ...kinds.map((k) => k.chunks || 0));
  const unstreamed = new Map();
  let atChunk = "";
  function rebuild(px, pz) {
    near = [];
    const cx = chunkAt(px), cz = chunkAt(pz);
    atChunk = `${cx}_${cz}`;
    const lists = [...chunks.values()];
    if (limited) {
      const want = new Set();
      for (let dz = -reachN; dz <= reachN; dz++) for (let dx = -reachN; dx <= reachN; dx++) {
        const key = `${cx + dx}_${cz + dz}`;
        if (chunks.has(key)) continue;
        want.add(key);
        if (!unstreamed.has(key)) unstreamed.set(key, entriesOf(key, (k) => !!(k && k.chunks)));
        lists.push(unstreamed.get(key));
      }
      for (const key of unstreamed.keys()) if (!want.has(key)) unstreamed.delete(key);
    }
    for (const list of lists) for (const t of list) {
      const p = t.light || t.emitters[0]?.at;
      if (p && Math.abs(p[0] - px) < NEAR && Math.abs(p[2] - pz) < NEAR) near.push(t);
    }
    const drawn = near.filter((t) => t.emitters.length && inReach(t.k, t.key, cx, cz));
    nearAlways = drawn.some((t) => t.always);
    // (the puffs, textured: the fog's own geometry, blended; the rest: the flames)
    const isFog = (e) => { const r = rows[e.row]; return !!(r && r.t.tex && r.t.tex === puffSha); };
    let seed = 0;
    // one geometry's slots: first counted, then written into arrays of their size (the fog's tens of thousands
    // without growing lists)
    function fill(geo, pick) {
      let n = 0;
      for (const t of drawn) for (const e of t.emitters) { const r = rows[e.row]; if (r && pick(e)) n += r.t.slots + r.t.burst; }
      const A = new Float32Array(3 * n), SL = new Float32Array(4 * n), EM = new Float32Array(4 * n), RT = new Float32Array(3 * n);
      let j = 0;
      for (const t of drawn) for (const e of t.emitters) {
        const r = rows[e.row];
        if (!r || !pick(e)) continue;
        const tb = r.t, period = tb.slots / Math.max(1e-3, tb.rate), tx = tb.tex && tb.tex === puffSha ? 1 : 0;
        const em3 = tb.lit + 2 * Math.round(tb.clip * 1e4);
        for (let i = 0; i < tb.slots + tb.burst; i++, j++) {
          A[3 * j] = e.at[0]; A[3 * j + 1] = e.at[1]; A[3 * j + 2] = e.at[2];
          RT[3 * j] = t.rootY; RT[3 * j + 1] = t.always ? 1 : 0; RT[3 * j + 2] = tx;
          // (the bursts' particles: born together at each cycle's start, spread over a few hundredths)
          const phase = i < tb.slots ? (i / Math.max(1e-3, tb.rate)) : ((i - tb.slots) * 0.01);
          SL[4 * j] = phase + (seed % 97) * 0.013; SL[4 * j + 1] = i < tb.slots ? period : tb.duration; SL[4 * j + 2] = seed++ * 1.37; SL[4 * j + 3] = e.row;
          EM[4 * j] = tb.life; EM[4 * j + 1] = tb.radius; EM[4 * j + 2] = tb.noise; EM[4 * j + 3] = em3;
        }
      }
      geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(A, 3));
      geo.setAttribute("aSlot", new THREE.InstancedBufferAttribute(SL, 4));
      geo.setAttribute("aEm", new THREE.InstancedBufferAttribute(EM, 4));
      geo.setAttribute("aRoot", new THREE.InstancedBufferAttribute(RT, 3));
      geo.instanceCount = j;
    }
    fill(quad, (e) => !isFog(e));
    fill(fogQuad, isFog);
    at = [px, 0, pz];
    dirty = false;
  }
  const _v = new THREE.Vector3();
  let level = 0, lastOn = false;
  const stats = { torches: 0, particles: 0, lights: 0, on: false, carried: 0 };
  const stages = createStages();
  // dt; me: the character (game axes); hour (null: none); cave (covered); camera; force: on / off (tests), null the rule;
  // flames: drawn (the full look) or not (the light look: no torch models); carried: the lights creatures carry and the
  // lit items on the ground ([{key, pos: feet (game axes), type, stage}], view/carried.js)
  function frame(dt, me, hour, cave, camera, force = null, flames = true, carried = null) {
    if (dirty || Math.abs(me.x - at[0]) > 8 || Math.abs(me.z - at[2]) > 8 || (limited && `${chunkAt(me.x)}_${chunkAt(me.z)}` !== atChunk)) {
      const t0 = performance.now();
      rebuild(me.x, me.z);
      stats.rebuildMs = Math.round((performance.now() - t0) * 100) / 100;
    }
    const on = force == null ? torchOn(rule, hour, cave) : force;
    // (the activator fades its light toward its intensity, and back to off)
    level = Math.max(0, Math.min(1, level + (on ? 1 : -1) * dt * 2));
    lastOn = on;
    uniforms.uTTime.value = performance.now() / 1000;
    uniforms.uTOn.value = level > 0.5 ? 1 : 0;
    uniforms.uTRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
    uniforms.uTUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
    mesh.visible = flames && (level > 0 || nearAlways) && quad.instanceCount > 0;
    fogMesh.visible = flames && fogQuad.instanceCount > 0;   // (the fog: always on)
    // the lights: the nearest lit torches on the floors drawn (the desktop ranks a torch over the roof or on the floor
    // below for an object its range reaches, as any other), in view space (three's lights are in view space)
    // (in the near list's own order, so the set and its key change only when a torch comes or goes, not as the
    // character walks: every piece picks again then)
    // a torch on a level the cut hides shows no flame; its light reaches one level higher (cutLines)
    const { flameY, lightY: cutY } = cutLines(me.hidden, { hideCut, lightUp, cutEps });
    uniforms.uTCutY.value = Number.isFinite(flameY) ? flameY : 1e9;
    // (a torch while its rule has it on; an always-lit prop whatever the hour)
    let lit = litNow(near, level, cutY).map((t) => ({ t }));
    // the carried lights: on whatever the hour (their own light, not the activator's), 1.5 over the carrier's feet;
    // first in the list, so the nearest torches give way to them when there are too many
    const held = [], keys = new Set();
    for (const c of carried || []) {
      keys.add(c.key);
      // (one that brings its own light and height, a flying projectile's, takes them as they are)
      const L = c.light || lightOf(c.type, stages.share(c.key, c.stage, dt));
      if (!L) continue;
      held.push({ t: { light: [c.pos.x, c.pos.y + (c.up ?? CARRY_UP), c.pos.z], l: L, carried: true,
        cell: `${c.key}@${Math.round(c.pos.x)},${Math.round(c.pos.y)},${Math.round(c.pos.z)}/${L.range.toFixed(2)}` } });
    }
    stages.keep(keys);
    if (held.length) lit = held.concat(lit);
    if (lit.length > MAX_LIGHTS) {
      lit = lit.map((x) => ({ t: x.t, d: (x.t.light[0] - me.x) ** 2 + (x.t.light[1] - me.y) ** 2 + (x.t.light[2] - me.z) ** 2 }))
        .sort((a, b) => a.d - b.d).slice(0, MAX_LIGHTS);
      lit.sort((a, b) => (a.t.carried ? -1 : near.indexOf(a.t)) - (b.t.carried ? -1 : near.indexOf(b.t)));
    }
    // (a carried light changes the key when its carrier steps into another cell or its range changes, not every frame)
    const key = lit.map((x) => x.t.cell || x.t.light.join(",")).join(";");
    if (key !== litKey) {
      const toList = ({ t }) => { const col = t.lin || (t.lin = lightLinear(t.l.color, t.l.intensity)); return { pos: [...t.light], range: t.l.range, col,
        lum: 0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2] }; };
      const torchKey = lit.filter((x) => !x.t.carried).map((x) => x.t.light.join(",")).join(";");
      const heldNow = lit.filter((x) => x.t.carried);
      litKey = key; ownVer++;
      if (torchKey === litTorchKey && heldNow.length === litHeld.length && heldNow.every((x, i) => x.t.cell.split("@")[0] === litHeld[i].split("@")[0])) {
        // (only carried lights moved: their entries in place, the pieces they reached or reach now pick again)
        const spheres = [];
        heldNow.forEach((x, i) => { spheres.push({ pos: litList[i].pos, range: litList[i].range }); litList[i] = toList(x); spheres.push({ pos: litList[i].pos, range: litList[i].range }); });
        repickNear(spheres);
      } else {   // (the lit torches changed: every object picks its lights again)
        litVer++;
        litList = lit.map(toList);
      }
      litTorchKey = torchKey; litHeld = heldNow.map((x) => x.t.cell);
    }
    for (let i = 0; i < lit.length; i++) {
      const t = lit[i].t;
      _v.set(t.light[0], t.light[1], -t.light[2]).applyMatrix4(camera.matrixWorldInverse);
      // (its colour x intensity in linear as the desktop takes it, the intensity faded as its activator fades it)
      // (a carried light: its own, never faded with the torches)
      // (an always-lit prop: never faded)
      const share = t.carried ? 1 : kindShare(t, level);
      const c = 4 * (MAX_LIGHTS + i), col = share >= 1 ? (t.lin || (t.lin = lightLinear(t.l.color, t.l.intensity))) : lightLinear(t.l.color, t.l.intensity * share);
      lightData.set([_v.x, _v.y, _v.z, t.l.range], 4 * i);
      lightData.set([col[0], col[1], col[2], 1], c);
    }
    if (lit.length || lights.uTLN.value) lightTex.needsUpdate = true;
    lights.uTLN.value = lit.length;
    // (the folded rest's share: the torches' fade, whole with an always-lit prop among them)
    lights.uTLLevel.value = foldShare(lit.map((x) => x.t), level);
    if (lit.length) {
      const t0 = performance.now();
      piecesFrame(me, flames);
      const ms = performance.now() - t0;
      if (ms > 0.05) stats.pickMs = Math.round(ms * 100) / 100;
    }
    stats.torches = near.length; stats.particles = quad.instanceCount + fogQuad.instanceCount; stats.fog = fogQuad.instanceCount; stats.lights = lit.length; stats.on = lastOn; stats.carried = held.length;
    stats.always = lit.filter((x) => x.t.always).length;
    stats.level = level; stats.visible = mesh.visible; stats.pieces = !!pieces; stats.pix = npix; stats.k = lights.uTLK.value;
  }
  // (tests: the pixel lights an object takes, 0 to 4; the page's share of the light; each part's scale, the vertex
  // lights' cut and the pieces' colours)
  function setRule(r = {}) {
    if (r.pix != null && r.pix !== npix) { npix = r.pix; litVer++; ownVer++; }
    if (r.nvert != null && r.nvert !== nvert) { nvert = r.nvert; litVer++; ownVer++; }   // (0: the vertex lights folded with the rest)
    if (r.k != null) lights.uTLK.value = r.k;
    if (r.kp != null) lights.uTLKs.value.set(r.kp, r.kv ?? 1, r.kf ?? 1);
    if (r.debug != null) lights.uTLDebug.value = r.debug ? 1 : 0;
    if (r.hideCut != null) hideCut = !!r.hideCut;   // (false: no torch loses its light to the cut)
    if (r.lightUp != null) lightUp = r.lightUp;   // (0: the light hides with the flame)
    if (r.cellGround != null) { cellGround = !!r.cellGround; piecesVer = -1; }   // (false: the ground takes only its chunk's pick)
    if (r.cutEps != null) cutEps = r.cutEps;   // (tests: a torch exactly at the cut's line left out)
  }
  return { addChunk, dropChunk, frame, lights, stats, mesh, fogMesh, onBefore, setPiece, setRule };
}


