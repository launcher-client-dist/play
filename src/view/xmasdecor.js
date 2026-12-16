// Basile's Christmas decoration in the scene (world/xmasdecor.js has the rules): the assets site's "xmasdecor" file, its
// props drawn at its rows while the server's WorldEffects bit 4 is on.
//
// Draws: one instanced mesh per model part (a material of the prop) and map chunk, every row of that prop in that chunk
// an instance of it. So the 1,934 rows are a few hundred draws at most, and a chunk's group off the screen is culled
// whole (its bounding sphere covers its instances): about five million triangles placed in all, the screen's share drawn.
// They take the sun's light and shadows and the torches' light by their own cells, as the map's props do, and cast no
// shadow of their own (strings and wreaths on walls; the shadow pass would draw them all a second time).
//
// The warm-up: nothing is fetched until the bit first comes. Then every model is loaded, every instance placed, every
// texture uploaded and every program compiled for the scene's own lights (renderer.compileAsync, the browser's compile
// off the frame); only then does it show (the bit still on), its draws brought in REVEAL_PER_FRAME a frame (each one's
// buffers go to the graphics card at its first draw). A later show or hide is one switch of the group.
import { groupRows, rowMatrix } from "../world/xmasdecor.js";

export const REVEAL_PER_FRAME = 60;   // draws brought in a frame at the first show
const BUILD_PER_TASK = 40;            // groups placed between two yields to the page while it is built
const nextTask = () => new Promise((ok) => setTimeout(ok, 0));

// a material's shader with its instance's place: the page's own changes (the level cut, the cover hole, the torches'
// light) read a vertex's world place as modelMatrix * transformed; an instanced vertex's is modelMatrix * instanceMatrix
// * transformed (three.js puts the instance's matrix only into the projection)
export function instanced(mat) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => {
    if (prev) prev.call(mat, s, r);
    s.vertexShader = s.vertexShader
      .split("modelMatrix * vec4(transformed, 1.0)").join("modelMatrix * instanceMatrix * vec4(transformed, 1.0)")
      .split("modelMatrix * vec4(objectNormal, 0.0)").join("modelMatrix * instanceMatrix * vec4(objectNormal, 0.0)");
  };
  mat.customProgramCacheKey = () => `${key ? key.call(mat) : ""}|inst`;
  return mat;
}

// parent: the group it stands in (the game's axes); load(url) -> a parsed glTF; dress(mesh): the scene's material for a
// model's mesh (and the mesh's own set-up: lights, shadows); renderer, camera, scene: for the warm-up
export function createXmasDecor({ THREE, doc, parent, load, dress, renderer, camera, scene }) {
  let wanted = false, started = false, ready = false, shownNow = false, failed = false;
  const group = new THREE.Group();
  group.name = "xmasdecor";
  group.visible = false;
  const stats = { loadMs: null, warmMs: null, shows: 0, rows: 0, groups: 0, draws: 0, triangles: 0, models: 0, revealed: 0 };

  async function build() {
    const t0 = performance.now();
    const base = doc.base;
    const groups = groupRows(doc.rows, doc.models);
    const ids = [...new Set([...groups.values()].map((g) => String(g.id)))];
    const files = new Map(await Promise.all(ids.map(async (id) => [id, await load(new URL(`${doc.models[id]}.glb.gz`, base).href)])));
    // each model's parts: {geometry, material, its node's matrix in the prop's frame} (the geometry kept as the file packs it:
    // quantized, its node's matrix undoing the packing; folded into each instance's matrix, never baked into the attribute)
    const parts = new Map();
    for (const [id, g] of files) {
      const list = [];
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((n) => {
        if (!n.isMesh) return;
        dress(n);
        const geo = n.geometry;
        list.push({ geo, node: n.matrixWorld.clone(), mat: instanced(n.material), tris: (geo.index ? geo.index.count : geo.attributes.position.count) / 3 });
      });
      parts.set(id, list);
      stats.models++;
    }
    const m = new THREE.Matrix4();
    let made = 0;
    for (const g of groups.values()) {
      if (made++ % BUILD_PER_TASK === BUILD_PER_TASK - 1) await nextTask();   // (the instances made a slice at a time: no long frame)
      for (const p of parts.get(String(g.id)) || []) {
        const im = new THREE.InstancedMesh(p.geo, p.mat, g.rows.length);
        im.name = `xmasdecor-${g.id}-${g.chunk}`;
        g.rows.forEach(([x, y, z, rot], i) => im.setMatrixAt(i, m.fromArray(rowMatrix(x, y, z, rot)).multiply(p.node)));
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.computeBoundingBox?.();
        im.castShadow = false;
        im.receiveShadow = true;
        im.userData.tOwn = false;
        group.add(im);
        stats.draws++;
        stats.triangles += p.tris * g.rows.length;
      }
      stats.rows += g.rows.length;
      stats.groups++;
    }
    stats.loadMs = Math.round(performance.now() - t0);
    await warm();
  }

  async function warm() {
    const t0 = performance.now();
    if (!renderer) { parent.add(group); ready = true; return; }
    const textures = new Set();
    group.traverse((n) => {
      if (!n.material) return;
      for (const mm of Array.isArray(n.material) ? n.material : [n.material]) for (const k of ["map", "emissiveMap"]) if (mm[k]) textures.add(mm[k]);
    });
    for (const t of textures) renderer.initTexture?.(t);
    group.visible = true;
    try {
      if (renderer.compileAsync && scene) await renderer.compileAsync(group, camera, scene);
      else if (renderer.compile && scene) renderer.compile(group, camera, scene);
    } catch (e) { console.warn("xmasdecor compile", e); }
    group.visible = false;
    for (const m of group.children) m.visible = false;   // (the first show brings them in a few a frame: reveal())
    parent.add(group);
    stats.warmMs = Math.round(performance.now() - t0);
    ready = true;
  }

  function start() {
    if (started || !doc) return;
    started = true;
    build().catch((e) => { failed = true; console.warn("xmasdecor", e); });
  }

  // the server's word (WorldEffects bit 4)
  function setShown(on) {
    wanted = !!on;
    if (wanted) start();
  }

  // The first show brings the draws in REVEAL_PER_FRAME at a time: a draw's first frame sets up its buffers on the graphics
  // card (measured: all 870 in one frame took 83 ms); after that a show or hide is one switch of the group.
  let revealed = 0;
  function reveal() {
    const list = group.children;
    const end = Math.min(list.length, revealed + REVEAL_PER_FRAME);
    for (; revealed < end; revealed++) list[revealed].visible = true;
    stats.revealed = revealed;
  }

  // each frame: shown once warm and wanted
  function frame() {
    const show = wanted && ready && !failed;
    if (show && revealed < group.children.length) reveal();
    if (show === shownNow) return;
    shownNow = show;
    group.visible = show;
    if (show) stats.shows++;
  }

  const now = () => ({ wanted, started, ready, shown: shownNow, failed, ...stats });
  return { setShown, frame, now, group };
}
