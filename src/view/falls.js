// The game's waterfalls (the render file's "falls"): the falling sheets the map hangs beside a waterfall cell, drawn
// with the water's material in its waterfall way (view/water.js: the texture scrolls down the sheet's own uv, the wave
// moves it, the foam where it nears the wall and the pool), and the splash at their foot: the game's particle emitter
// (rate, life, size and colour over the particle's life, a start box along the foot, a drift away from the fall,
// gravity's pull, a little noise) drawn as the game's opaque squares that take the scene's light, as the torches' flames are (view/torches.js).
// A chunk's sheets are one mesh a material, built when the chunk comes and dropped when it goes; every particle runs
// on the GPU from its slot and the time. Without "falls" in the render file nothing is drawn.
import * as THREE from "three";
import { fallChunk } from "./fallmath.js";
import { TABLE_N, NEAR, emitterTable, cutLines } from "./torchmath.js";

// doc: the render file; parent: the scene; material(i): the waterfall material of falls.materials[i] (the scene's:
// the water's material with its light and its depth copy); setup(mesh): what the scene does to a water mesh
export function createFalls(doc, parent, { material, setup = (m) => m } = {}) {
  const falls = doc && doc.falls;
  if (!falls || !falls.models || !falls.at) return null;
  const group = new THREE.Group();
  group.name = "falls";
  parent.add(group);
  const mats = new Map();
  const matOf = (i) => { if (!mats.has(i)) mats.set(i, material(i, falls.materials[i])); return mats.get(i); };

  // the splashes' tables in one texture: two rows a kind (its path and size, its colour) over the particle's life
  const kinds = (falls.splashes || []).map((e) => emitterTable(e));
  const rowsN = Math.max(1, kinds.length) * 2;
  const texData = new Float32Array(TABLE_N * rowsN * 4);
  kinds.forEach((t, i) => { texData.set(t.geo, (2 * i) * TABLE_N * 4); texData.set(t.col, (2 * i + 1) * TABLE_N * 4); });
  const table = new THREE.DataTexture(texData, TABLE_N, rowsN, THREE.RGBAFormat, THREE.FloatType);
  table.magFilter = table.minFilter = THREE.NearestFilter; table.needsUpdate = true;
  const uniforms = {
    uFTime: { value: 0 }, uFTable: { value: table }, uFRows: { value: rowsN },
    uFRight: { value: new THREE.Vector3(1, 0, 0) }, uFUp: { value: new THREE.Vector3(0, 1, 0) },
    uFLight: { value: new THREE.Color(1, 1, 1) }, uFCutY: { value: 1e9 },
  };
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  quad.instanceCount = 0;
  const splashMat = new THREE.ShaderMaterial({
    uniforms, transparent: false, depthWrite: true,
    vertexShader: `uniform float uFTime; uniform sampler2D uFTable; uniform float uFRows; uniform vec3 uFRight; uniform vec3 uFUp;
uniform vec3 uFLight; uniform float uFCutY;
attribute vec3 aAt; attribute vec4 aSlot; attribute vec4 aEm; attribute vec4 aBox; attribute vec4 aDrift;
// aSlot: phase (s), period (s), seed, kind; aEm: life, -, noise, lit + 2 x clip; aBox: the start box's two sides along the
// ground (x, z each); aDrift: the drift along the ground (x, z a second), the box's height, the gravity's share
varying vec4 vCol; varying float vClip;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float life = aEm.x, age = mod(uFTime + aSlot.x, aSlot.y);
  float cyc = floor((uFTime + aSlot.x) / aSlot.y), seed = aSlot.z + cyc * 7.13;
  float u = clamp(age / life, 0.0, 1.0);
  vec4 g = texture2D(uFTable, vec2((u * ${TABLE_N - 1}.0 + 0.5) / ${TABLE_N}.0, (2.0 * aSlot.w + 0.5) / uFRows));
  vCol = texture2D(uFTable, vec2((u * ${TABLE_N - 1}.0 + 0.5) / ${TABLE_N}.0, (2.0 * aSlot.w + 1.5) / uFRows));
  float alive = age < life && aAt.y <= uFCutY ? 1.0 : 0.0;
  float lit = mod(aEm.w, 2.0); vClip = floor(aEm.w / 2.0) / 1e4;
  if (lit > 0.5) vCol.rgb *= uFLight;
  // its start in the emitter's box (along the fall's foot), then its drift away from the fall, its rise (the table's)
  // and gravity's pull
  float bx = h1(seed) - 0.5, bz = h1(seed + 5.3) - 0.5, by = h1(seed + 1.7) - 0.5;
  vec3 p = aAt + vec3(aBox.x * bx + aBox.z * bz, aDrift.z * by, aBox.y * bx + aBox.w * bz);
  p += vec3(aDrift.x * age, g.x - 4.905 * aDrift.w * age * age, aDrift.y * age);
  p += aEm.z * vec3(sin(uFTime * 3.1 + seed * 6.0), 0.0, cos(uFTime * 2.7 + seed * 4.0)) * u;
  vec3 world = vec3(p.x, p.y, -p.z) + (uFRight * position.x + uFUp * position.y) * g.z * alive;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`,
    fragmentShader: `varying vec4 vCol; varying float vClip;
void main() { if (vCol.a < max(vClip, 1e-4)) discard; gl_FragColor = vec4(vCol.rgb, 1.0); }`,
  });
  const splashMesh = new THREE.Mesh(quad, splashMat);
  splashMesh.frustumCulled = false;
  splashMesh.renderOrder = 4;
  splashMesh.visible = false;
  parent.add(splashMesh);

  const chunks = new Map();   // key -> {meshes: [THREE.Mesh], splashes}
  let dirty = true, at = [Infinity, 0, Infinity], on = true, splashOn = true;
  const stats = { chunks: 0, pieces: 0, sheets: 0, splashes: 0, particles: 0 };
  function addChunk(key) {
    if (chunks.has(key)) return;
    const c = fallChunk(falls, key);
    if (!c) return;
    const meshes = c.meshes.map((g) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(g.pos, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(g.uv, 2));
      geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
      geo.computeVertexNormals();
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const m = new THREE.Mesh(geo, matOf(g.material));
      m.renderOrder = 1;   // (with the water: after everything solid, so the foam's depth is behind it)
      m.userData.fall = key;
      group.add(setup(m));
      return m;
    });
    chunks.set(key, { meshes, splashes: c.splashes, pieces: c.pieces });
    stats.chunks = chunks.size; stats.pieces += c.pieces; stats.sheets += meshes.length;
    dirty = true;
  }
  function dropChunk(key) {
    const c = chunks.get(key);
    if (!c) return;
    for (const m of c.meshes) { group.remove(m); m.geometry.dispose(); }
    chunks.delete(key);
    stats.chunks = chunks.size; stats.pieces -= c.pieces; stats.sheets -= c.meshes.length;
    dirty = true;
  }
  function rebuild(px, pz) {
    const A = [], SL = [], EM = [], DR = [], BX = [];
    let seed = 0, n = 0;
    for (const c of chunks.values()) for (const s of c.splashes) {
      const tb = kinds[s.kind];
      if (!tb || Math.abs(s.at[0] - px) > NEAR || Math.abs(s.at[2] - pz) > NEAR) continue;
      n++;
      const period = tb.slots / Math.max(1e-3, tb.rate);
      for (let i = 0; i < tb.slots + tb.burst; i++) {
        A.push(...s.at); DR.push(s.drift[0], s.drift[1], s.h, s.gravity); BX.push(s.ex[0], s.ex[1], s.ez[0], s.ez[1]);
        // (the bursts' particles: born together at each cycle's start, spread over a few hundredths)
        const phase = i < tb.slots ? (i / Math.max(1e-3, tb.rate)) : ((i - tb.slots) * 0.01);
        SL.push(phase + (seed % 97) * 0.013, i < tb.slots ? period : tb.duration, seed++ * 1.37, s.kind);
        EM.push(tb.life, tb.radius, tb.noise, tb.lit + 2 * Math.round(tb.clip * 1e4));
      }
    }
    quad.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(A), 3));
    quad.setAttribute("aSlot", new THREE.InstancedBufferAttribute(new Float32Array(SL), 4));
    quad.setAttribute("aEm", new THREE.InstancedBufferAttribute(new Float32Array(EM), 4));
    quad.setAttribute("aDrift", new THREE.InstancedBufferAttribute(new Float32Array(DR), 4));
    quad.setAttribute("aBox", new THREE.InstancedBufferAttribute(new Float32Array(BX), 4));
    quad.instanceCount = SL.length / 4;
    stats.splashes = n; stats.particles = quad.instanceCount;
    at = [px, 0, pz];
    dirty = false;
  }
  // each frame: me (the character, the game's axes; hidden: the level the cut hides, or null), the camera, the scene's
  // light for the splash's lit squares
  function frame(me, camera, light) {
    group.visible = on;
    if (!on) { splashMesh.visible = false; return; }
    if (dirty || Math.abs(me.x - at[0]) > 8 || Math.abs(me.z - at[2]) > 8) rebuild(me.x, me.z);
    uniforms.uFTime.value = performance.now() / 1000;
    uniforms.uFRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
    uniforms.uFUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
    if (light) uniforms.uFLight.value.copy(light);
    const { flameY } = cutLines(me.hidden ?? null);
    uniforms.uFCutY.value = Number.isFinite(flameY) ? flameY : 1e9;
    splashMesh.visible = splashOn && quad.instanceCount > 0;
  }
  return {
    addChunk, dropChunk, frame, group, splashMesh,
    // the waterfalls on or off (tests: the frame's cost without them): off, no sheet and no splash is drawn
    setOn(v) { on = !!v; group.visible = on; if (!on) splashMesh.visible = false; },
    // the splash on or off (the Options' switch): off, the sheets alone are drawn
    setSplash(v) { splashOn = !!v; if (!splashOn) splashMesh.visible = false; },
    now: () => ({ on, splash: splashOn && splashMesh.visible, splashOn, ...stats }),
  };
}
