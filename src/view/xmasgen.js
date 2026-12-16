// The Christmas Generator in the scene (world/xmasgen.js has the rules): the assets site's "xmasgen" file (its three models,
// lights, particles, the globe's rats and the stock tree to hide), drawn while the server's WorldEffects bit 3 is on.
//
// Nothing is fetched until the bit first comes. Then everything is made and warmed before it first shows, so its first
// frame costs no more than a later one: the models and the rats loaded, every texture uploaded and every program compiled
// for the scene's own lights (renderer.compileAsync, the browser's own compile off the frame); only then does it show (the
// bit still on). Its motion runs by the clock, never by the frame: the ring and the sleigh's yaw, the rats' run (each
// rat's clip time from the clock, slowed), the particles (each one's age and place from its slot and the time, on the GPU:
// nothing a frame but one uniform).
// The particles are the desktop's stock effects with its edits (the assets file carries their numbers): the snow falling in the
// globe, the gold sparkles round it and the star, the warm motes round the boughs, drawn as the desktop's untextured
// squares facing the camera (the lit ones take the scene's light). The four lights shine at night, as the desktop's
// lanterns (the torches' rule: view/torches.js), through the torches' light list.
// The stock tree: its triangles taken out of its chunk's meshes while the generator shows (world/xmasgen.js hideMask, the
// file's vertices), given back when it goes.
import { spinDeg, RING_DPS, SLEIGH_DPS, hideMask, keptIndex } from "../world/xmasgen.js";

const D2R = Math.PI / 180;
const KEYS = 8;   // (the most keys a particle's curve or colour carries to the shader)

// the page's emitter -> its slots: as many as can live at once
const slotsOf = (e) => Math.max(1, Math.ceil(e.rate * e.life));

// keys [[t, v...]] -> {t: [KEYS], v: [KEYS x n]} (padded with the last key)
function packKeys(keys, n) {
  const k = keys && keys.length ? keys : [[0, ...Array(n).fill(0)]];
  const t = [], v = [];
  for (let i = 0; i < KEYS; i++) {
    const q = k[Math.min(i, k.length - 1)];
    t.push(i < k.length ? q[0] : 2 + i);
    for (let j = 0; j < n; j++) v.push(q[1 + j]);
  }
  return { t, v, n: k.length };
}

const GLSL_KEYS = `
float keyAt(float t, float kt[${KEYS}], float kv[${KEYS}], int n) {
  if (t <= kt[0] || n <= 1) return kv[0];
  for (int i = 1; i < ${KEYS}; i++) {
    if (i >= n) break;
    if (t <= kt[i]) { float d = kt[i] - kt[i - 1]; return d > 0.0 ? mix(kv[i - 1], kv[i], (t - kt[i - 1]) / d) : kv[i]; }
  }
  return kv[n - 1];
}
vec3 colAt(float t, float kt[${KEYS}], vec3 kv[${KEYS}], int n) {
  if (t <= kt[0] || n <= 1) return kv[0];
  for (int i = 1; i < ${KEYS}; i++) {
    if (i >= n) break;
    if (t <= kt[i]) { float d = kt[i] - kt[i - 1]; return d > 0.0 ? mix(kv[i - 1], kv[i], (t - kt[i - 1]) / d) : kv[i]; }
  }
  return kv[n - 1];
}
float h1(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
`;

// One emitter as one instanced square a slot (game axes, in its prop's frame).
function emitterMesh(THREE, e) {
  const n = slotsOf(e);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute("aSlot", new THREE.InstancedBufferAttribute(new Float32Array([...Array(n).keys()]), 1));
  geo.instanceCount = n;
  const vel = e.velocity || null, z = [[0, 0]];
  const curve = (c) => packKeys(c || z, 1);
  const lo = (a) => curve(vel?.[a]?.lo), hi = (a) => curve(vel?.[a]?.hi);
  const col = packKeys(e.color, 3), alpha = packKeys(e.alpha, 1), size = packKeys(e.sizeOverLife || [[0, 1]], 1);
  const vec3s = (p) => Array.from({ length: KEYS }, (_, i) => new THREE.Vector3(p.v[3 * i], p.v[3 * i + 1], p.v[3 * i + 2]));
  const sh = e.shape || {};
  const shapeCode = { sphere: 0, hemisphere: 1, cylinder: 2, circle: 3 }[sh.type] ?? 0;
  const u = {
    uTime: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) },
    uRate: { value: e.rate }, uLife: { value: e.life }, uN: { value: n }, uSize: { value: e.size }, uGrav: { value: e.gravity || 0 },
    uAt: { value: new THREE.Vector3(...(e.at || [0, 0, 0])).add(new THREE.Vector3(...(sh.at || [0, 0, 0]))) },
    uShape: { value: new THREE.Vector4(shapeCode, sh.radius || 0, sh.thickness ?? 1, sh.length || 0) },
    uDown: { value: (sh.rotx || 0) > 0 ? -1 : 1 },
    uOrbit: { value: vel?.orbit || 0 }, uNoise: { value: new THREE.Vector3(e.noise?.strength || 0, e.noise?.freq || 0, e.noise?.scroll || 0) },
    uLit: { value: e.lit ? 1 : 0 },
    uInside: { value: e.inside ? new THREE.Vector4(...e.inside.at, e.inside.radius) : new THREE.Vector4(0, 0, 0, 0) },
    uColT: { value: col.t }, uColV: { value: vec3s(col) }, uColN: { value: col.n },
    uAlT: { value: alpha.t }, uAlV: { value: alpha.v }, uAlN: { value: alpha.n },
    uSzT: { value: size.t }, uSzV: { value: size.v }, uSzN: { value: size.n },
  };
  for (const a of ["x", "y", "z", "radial"]) {
    const l = lo(a), h = hi(a);
    Object.assign(u, { [`uV${a}LT`]: { value: l.t }, [`uV${a}LV`]: { value: l.v }, [`uV${a}LN`]: { value: l.n },
      [`uV${a}HT`]: { value: h.t }, [`uV${a}HV`]: { value: h.v }, [`uV${a}HN`]: { value: h.n } });
  }
  const velDecl = ["x", "y", "z", "radial"].map((a) => `uniform float uV${a}LT[${KEYS}]; uniform float uV${a}LV[${KEYS}]; uniform int uV${a}LN;
uniform float uV${a}HT[${KEYS}]; uniform float uV${a}HV[${KEYS}]; uniform int uV${a}HN;`).join("\n");
  const velAt = (a, r) => `mix(keyAt(t, uV${a}LT, uV${a}LV, uV${a}LN), keyAt(t, uV${a}HT, uV${a}HV, uV${a}HN), ${r})`;
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `uniform float uTime; uniform float uRate; uniform float uLife; uniform float uN; uniform float uSize; uniform float uGrav;
uniform vec3 uAt; uniform vec4 uShape; uniform float uDown; uniform vec4 uInside; uniform float uOrbit; uniform vec3 uNoise;
uniform float uColT[${KEYS}]; uniform vec3 uColV[${KEYS}]; uniform int uColN;
uniform float uAlT[${KEYS}]; uniform float uAlV[${KEYS}]; uniform int uAlN;
uniform float uSzT[${KEYS}]; uniform float uSzV[${KEYS}]; uniform int uSzN;
${velDecl}
attribute float aSlot;
varying vec3 vCol; varying float vAlpha;
${GLSL_KEYS}
void main() {
  float period = uN / uRate;
  float since = uTime - aSlot / uRate;
  float cycle = floor(since / period);
  float age = since - cycle * period;
  float seed = aSlot * 7.31 + cycle * 131.7;
  if (age > uLife || age < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec3(0.0); vAlpha = 0.0; return; }
  float r1 = h1(seed), r2 = h1(seed + 1.7), r3 = h1(seed + 3.1), r4 = h1(seed + 5.3), r5 = h1(seed + 7.9);
  // (where it is born: on the shape's surface or rim when its thickness is 0, else within it)
  vec3 p;
  float rad = uShape.y * mix(1.0, sqrt(r3), clamp(uShape.z, 0.0, 1.0));
  if (uShape.x < 1.5) {
    float cz = uShape.x > 0.5 ? r1 : r1 * 2.0 - 1.0, ph = r2 * 6.2831853, s = sqrt(max(0.0, 1.0 - cz * cz));
    p = vec3(s * cos(ph), cz, s * sin(ph)) * rad;
  } else {
    float ph = r2 * 6.2831853;
    p = vec3(cos(ph) * rad, (uShape.x < 2.5 ? r1 * uShape.w * uDown : 0.0), sin(ph) * rad);
  }
  // (its way: the speeds along its life, a few steps; turning round the upright line, out from the middle; then the fall)
  float dt = age / 8.0;
  for (int i = 0; i < 8; i++) {
    float t = (float(i) + 0.5) * dt / uLife;
    vec3 v = vec3(${velAt("x", "r4")}, ${velAt("y", "r5")}, ${velAt("z", "r1")});
    float out_ = ${velAt("radial", "r2")};
    float l = length(p);
    if (l > 1e-4) v += p / l * out_;
    p += v * dt;
    float a = uOrbit * dt, c = cos(a), s = sin(a);
    p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z);
  }
  p.y -= 0.5 * uGrav * age * age;
  if (uNoise.x > 0.0) {
    float q = uTime * uNoise.z;
    p += uNoise.x * vec3(sin(uNoise.y * p.y + q + r3 * 6.28), sin(uNoise.y * p.z + q * 1.3 + r4 * 6.28), sin(uNoise.y * p.x + q * 0.7 + r5 * 6.28)) * 0.5;
  }
  // (a flake out of its globe is gone: the desktop's collide with it)
  if (uInside.w > 0.0 && distance(uAt + p, uInside.xyz) > uInside.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec3(0.0); vAlpha = 0.0; return; }
  float t = age / uLife;
  vCol = colAt(t, uColT, uColV, uColN);
  vAlpha = keyAt(t, uAlT, uAlV, uAlN);
  float size = uSize * keyAt(t, uSzT, uSzV, uSzN);
  vec4 mv = modelViewMatrix * vec4(uAt + p, 1.0);
  mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `uniform vec3 uLight; uniform float uLit; varying vec3 vCol; varying float vAlpha;
void main() {
  if (vAlpha < 0.5) discard;
  gl_FragColor = vec4(uLit > 0.5 ? vCol * uLight : vCol, 1.0);
}`,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.name = "xmasgen-particles";
  return mesh;
}

// doc: the assets site's file (world/xmasgen.js loadXmasGen), or a function giving it (or null: nothing drawn, ever)
// parent: the group it stands in (the game's axes); load(url) -> a parsed glTF; dress(mesh): the scene's material for a
// model's mesh; rat(spec) -> Promise of an actor instance {root, mixer, acts} (or null); renderer, camera, scene: for the
// warm-up; now: the clock (ms)
export function createXmasGen({ THREE, doc: docIn, parent, load, dress, rat, renderer, camera, scene, now = () => Date.now() }) {
  let wanted = false, started = false, ready = false, shownNow = false, failed = false;
  let doc = null;   // (the file, taken when it first starts: docIn may be a function that has it by then)
  const docNow = () => (typeof docIn === "function" ? docIn() : docIn) || null;
  const group = new THREE.Group();
  group.name = "xmasgen";
  group.visible = false;
  const parts = { pine: null, carousel: null, sleigh: null };
  const rats = [], emitters = [];
  const hidden = new Map();   // chunk key -> [{geo, kept (index entries drawn while shown), tris}]
  const stats = { loadMs: null, warmMs: null, shows: 0, firstShowAt: null, triangles: 0, hiddenTris: 0, rats: 0, particles: 0 };

  async function build() {
    const t0 = performance.now();
    const base = doc.base;
    const at = doc.at || [0, 0, 0];
    group.position.set(at[0], at[1], at[2]);
    group.rotation.y = (doc.rot || 0) * D2R;
    const files = await Promise.all(Object.entries(doc.models || {}).map(async ([key, name]) => [key, await load(new URL(`${name}.glb.gz`, base).href)]));
    for (const [key, g] of files) {
      const holder = new THREE.Group();
      holder.name = `xmasgen-${key}`;
      g.scene.traverse((n) => { if (n.isMesh) { dress(n); stats.triangles += (n.geometry.index ? n.geometry.index.count : n.geometry.attributes.position.count) / 3; } });
      holder.add(g.scene);
      group.add(holder);
      parts[key] = holder;
    }
    // the globe's rats: the game's rat in its reindeer look under the sleigh, turning with it, their run slowed
    const rs = doc.rats;
    if (rs && parts.sleigh) {
      const made = await Promise.all((rs.each || []).map((spec) => Promise.resolve(rat(rs)).catch(() => null).then((inst) => [spec, inst])));
      for (const [spec, inst] of made) {
        if (!inst) continue;
        for (const name of rs.drop || []) { const o = inst.root.getObjectByName(name); if (o) o.visible = false; }
        const holder = new THREE.Group();
        holder.position.set(...spec.at);
        holder.rotation.y = (spec.yaw || 0) * D2R;
        holder.scale.setScalar(spec.scale || 1);
        holder.add(inst.root);
        parts.sleigh.add(holder);
        const act = inst.acts?.[rs.clip] || null;
        if (act) { act.play(); act.timeScale = rs.speed || 1; }
        rats.push({ inst, act, phase: spec.phase || 0, dur: act ? act.getClip().duration : 1 });
      }
      stats.rats = rats.length;
    }
    for (const e of doc.particles || []) {
      const m = emitterMesh(THREE, e);
      (parts[e.prop] || group).add(m);
      emitters.push({ e, mesh: m });
      stats.particles += slotsOf(e);
    }
    stats.loadMs = Math.round(performance.now() - t0);
    await warm();
  }

  // Everything the first draw would do, done before it first shows and spread over frames (never a long one): one texture
  // uploaded a frame; each mesh's programs compiled for the scene's own lights, a mesh a frame (renderer.compileAsync: the
  // browser compiles off the frame); then each mesh drawn once, a mesh a frame, into a target of one pixel in the real
  // scene (its own lights, a camera seeing that mesh alone): its buffers uploaded, nothing compiled, as its first real
  // frame would.
  const nextFrame = () => new Promise((ok) => (globalThis.requestAnimationFrame ? requestAnimationFrame(() => ok()) : setTimeout(ok, 16)));
  async function warm() {
    const t0 = performance.now();
    if (!renderer) { ready = true; return; }
    const steps = [];
    const step = async (what, f) => { const a = performance.now(); await f(); steps.push([what, Math.round((performance.now() - a) * 10) / 10]); await nextFrame(); };
    const textures = new Set();
    group.traverse((n) => {
      if (!n.material) return;
      for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
        for (const k of ["map", "emissiveMap"]) if (m[k]) textures.add(m[k]);
      }
    });
    for (const t of textures) await step("texture", () => renderer.initTexture?.(t));
    group.visible = true;
    frame(0, null);
    // (each mesh's programs asked for on a frame of its own: the asking itself (the shader's text made and handed to the
    // browser) is the part that costs a frame, the browser's compile then runs beside the game)
    const toCompile = [];
    group.traverse((o) => { if (o.isMesh) toCompile.push(o); });
    for (const m of toCompile) {
      await step(`compile ${m.parent?.name || ""}/${m.name || m.type}`, async () => {
        try {
          if (renderer.compileAsync && scene) await renderer.compileAsync(m, camera, scene);
          else if (renderer.compile && scene) renderer.compile(m, camera, scene);
        } catch (e) { console.warn("xmasgen compile", e); }
      });
    }
    if (scene && camera) {
      // (drawn in the real scene, so its programs are the ones it will use: a camera that sees one spare layer only, the
      // group moved onto it (the game's camera and the shadow pass never see it there) and the scene's lights added to it
      // for the draw; the sun's shadow map left as it is)
      const LAYER = 31, rt = new THREE.WebGLRenderTarget(1, 1), cam = camera.clone();
      cam.layers.set(LAYER);
      const lights = [];
      scene.traverse((o) => { if (o.isLight) lights.push(o); });
      const HIDE = 30, meshes = [], culled = [];   // (the meshes wait on a layer no camera sees; the one drawn on LAYER)
      group.traverse((o) => { o.layers.set(HIDE); if (o.isMesh) { meshes.push(o); if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } } });   // (drawn wherever the camera is)
      parent.add(group);
      const draw = () => {
        const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate;
        for (const l of lights) l.layers.enable(LAYER);
        renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
        try {
          renderer.setRenderTarget(rt);
          renderer.render(scene, cam);
        } finally {
          renderer.setRenderTarget(was);
          renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need;
          for (const l of lights) l.layers.disable(LAYER);
        }
      };
      // (one mesh a frame: a browser that links a program only at its first use pays for one program a frame, never all at once)
      for (const m of meshes) {
        await step(`draw ${m.parent?.name || ""}/${m.name || m.type}`, () => { m.layers.set(LAYER); try { draw(); } catch (e) { console.warn("xmasgen warm draw", e); } m.layers.set(HIDE); });
      }
      for (const o of culled) o.frustumCulled = true;
      group.traverse((o) => o.layers.set(0));   // (back on the world's layer: hidden by its group until it shows)
      rt.dispose();
    }
    group.visible = false;
    parent.add(group);
    stats.warmMs = Math.round(performance.now() - t0);
    stats.warmSteps = steps;
    // (whether this browser compiles in the background: without it a program is linked at its first draw, one a frame here)
    stats.parallelCompile = !!renderer.extensions?.has?.("KHR_parallel_shader_compile");
    ready = true;
  }

  function start() {
    if (started) return;
    doc = docNow();
    if (!doc) return;
    started = true;
    build().catch((e) => { failed = true; console.warn("xmasgen", e); });
  }

  // the stock tree's triangles: taken out of the chunk's meshes while shown (root: the chunk's model in the game's axes, not
  // yet in the scene, or in it: its own matrices from the chunk's root)
  function chunkIn(key, root) {
    const rows = (docNow()?.hide || []).filter((h) => h.chunk === key);
    if (!rows.length) return;
    const verts = rows.flatMap((h) => h.verts);
    const list = [];
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const m = new THREE.Matrix4(), v = new THREE.Vector3();
    root.traverse((n) => {
      if (!n.isMesh || !n.geometry?.index || !n.geometry.attributes.position) return;
      const geo = n.geometry, pos = geo.attributes.position;
      m.multiplyMatrices(inv, n.matrixWorld);
      const flat = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); flat[3 * i] = v.x; flat[3 * i + 1] = v.y; flat[3 * i + 2] = v.z; }
      const mask = hideMask(flat, geo.index.array, verts);
      let k = 0;
      for (let t = 0; t < mask.length; t++) k += mask[t];
      if (!k) return;
      // (its index reordered once, the tree's triangles last, before the chunk is first drawn: hidden by the draw range, so
      // showing or hiding uploads nothing)
      const kept = keptIndex(geo.index.array, mask), all = new geo.index.array.constructor(geo.index.array.length);
      all.set(kept);
      let o = kept.length;
      for (let t = 0; t < mask.length; t++) if (mask[t]) { all[o++] = geo.index.array[3 * t]; all[o++] = geo.index.array[3 * t + 1]; all[o++] = geo.index.array[3 * t + 2]; }
      geo.setIndex(new THREE.BufferAttribute(all, 1));
      list.push({ geo, kept: kept.length, tris: k });
    });
    hidden.set(key, list);
    applyHide(key);
  }
  function chunkOut(key) { hidden.delete(key); }
  function applyHide(key) {
    const on = shownNow;
    for (const r of hidden.get(key) || []) r.geo.setDrawRange(0, on ? r.kept : Infinity);
  }
  function hiddenCount() {
    let n = 0;
    if (shownNow) for (const list of hidden.values()) for (const r of list) n += r.tris;
    return n;
  }

  // the server's word (WorldEffects bit 3)
  function setShown(on) {
    wanted = !!on;
    if (wanted) start();
  }

  // each frame: shown once warm and wanted; the turning and the rats by the clock; light: the scene's light (the lit snow)
  function frame(_dt, light) {
    const show = wanted && ready && !failed;
    if (show !== shownNow) {
      shownNow = show;
      group.visible = show;
      for (const key of hidden.keys()) applyHide(key);
      if (show) { stats.shows++; if (stats.firstShowAt == null) stats.firstShowAt = performance.now(); }
      stats.hiddenTris = hiddenCount();
    }
    if (!group.visible) return;
    const ms = now();
    if (parts.carousel) parts.carousel.rotation.y = spinDeg(RING_DPS, ms) * D2R;
    if (parts.sleigh) parts.sleigh.rotation.y = spinDeg(SLEIGH_DPS, ms) * D2R;
    const sec = (ms % 86400000) / 1000;
    for (const r of rats) {
      if (!r.act) continue;
      // (the clip's time from the clock, slowed; the second rat half a stride behind)
      r.inst.mixer.setTime(sec + (r.phase * r.dur) / Math.max(1e-3, r.act.timeScale));
    }
    for (const { mesh } of emitters) {
      mesh.material.uniforms.uTime.value = sec;
      if (light) mesh.material.uniforms.uLight.value.copy(light);
    }
  }

  // the lights while shown at night: as the torches' carried lights ({key, pos, light, up: 0}: view/torches.js)
  function lights(night) {
    if (!shownNow || !night || !doc) return [];
    const at = doc.at || [0, 0, 0];
    return (doc.lights || []).map((l, i) => ({ key: `xmasgen:${i}`, pos: { x: at[0] + l.at[0], y: at[1] + l.at[1], z: at[2] + l.at[2] }, up: 0,
      light: { color: l.color, range: l.range, intensity: l.intensity } }));
  }

  function now_() {
    return { wanted, started, ready, warming: started && !ready, shown: shownNow, failed, ...stats, hiddenTris: hiddenCount(),
      ring: parts.carousel ? +(parts.carousel.rotation.y / D2R).toFixed(2) : null, sleigh: parts.sleigh ? +(parts.sleigh.rotation.y / D2R).toFixed(2) : null };
  }

  return { setShown, frame, lights, chunkIn, chunkOut, now: now_, group };
}
