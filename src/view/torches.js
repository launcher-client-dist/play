// The desktop's torches and lamps (the render file's "torches"): each one's point light and its flame's particles,
// switched on and off together by the desktop's rule (view/light.js torchOn: night, a cover over the character, heavy
// rain), as each torch's own activator does. The flames: the desktop's particle emitters (rate, life, start size and
// colour, size / colour / speed over the particle's life, the radial push, the noise) drawn as the desktop's untextured
// opaque squares (an alpha clip; the lit ones take the scene's light). Their paths and colours are sampled from the
// emitters' curves into a small table once, and every particle runs on the GPU from its slot and the time (no work a
// frame but a few uniforms). The lights: the lit torches near the character in one small texture every material of the
// world reads (never three's own lights: their count would rebuild every material); each mesh lights itself with the
// ones the desktop would pick for it (torchmath.js lightSet), set before its draw.
import * as THREE from "three";
import { torchOn } from "./light.js";
import { MAX_LIGHTS, TABLE_N, NEAR, placePoint, emitterTable, srgbToLinear, lightSet } from "./torchmath.js";

// the lights counted: from FLOOR_BELOW to FLOOR_ABOVE cells over the character's feet (a wall torch hangs ~3 up)
const FLOOR_BELOW = -2, FLOOR_ABOVE = 6;
export { torchLit, placePoint, emitterTable } from "./torchmath.js";

// The torches of the render file in the scene: add / drop chunks as they come and go; frame() each frame
export function createTorches(doc, parent) {
  const kinds = doc.torches.kinds, rule = doc.torches.rule;
  // the emitters' tables in one texture: a row per (kind, emitter), geo then colour
  const rows = [];
  kinds.forEach((k, ki) => (k.emitters || []).forEach((e, ei) => rows.push({ ki, ei, t: emitterTable(e) })));
  const rowOf = new Map(rows.map((r, i) => [`${r.ki}/${r.ei}`, i]));
  const texData = new Float32Array(TABLE_N * Math.max(1, rows.length) * 2 * 4);
  rows.forEach((r, i) => { texData.set(r.t.geo, (2 * i) * TABLE_N * 4); texData.set(r.t.col, (2 * i + 1) * TABLE_N * 4); });
  const table = new THREE.DataTexture(texData, TABLE_N, Math.max(1, rows.length) * 2, THREE.RGBAFormat, THREE.FloatType);
  table.magFilter = table.minFilter = THREE.NearestFilter; table.needsUpdate = true;

  const uniforms = {
    uTTime: { value: 0 }, uTOn: { value: 0 }, uTTable: { value: table }, uTRows: { value: Math.max(1, rows.length) * 2 },
    uTRight: { value: new THREE.Vector3(1, 0, 0) }, uTUp: { value: new THREE.Vector3(0, 1, 0) },
    uTLight: { value: new THREE.Color(1, 1, 1) },   // (the scene's light for the lit particles: view/scene.js sets it)
  };
  // the lights' uniforms, shared by every material of the world (torchLit)
  const lightData = new Float32Array(MAX_LIGHTS * 2 * 4);
  const lightTex = new THREE.DataTexture(lightData, MAX_LIGHTS, 2, THREE.RGBAFormat, THREE.FloatType);
  lightTex.magFilter = lightTex.minFilter = THREE.NearestFilter;
  lightTex.needsUpdate = true;
  const lights = { uTLTex: { value: lightTex }, uTLN: { value: 0 }, uTLPix: { value: new THREE.Vector2(-1, -1) } };
  // the lit torches in the texture (world points, ranges, importance) and their version: an object's pick is kept until
  // they change
  let litList = [], litVer = 0, litKey = "";
  const _c = new THREE.Vector3(), _s = new THREE.Vector3();
  // a mesh's own lights, as the desktop picks an object's (torchmath.js lightSet), set before its draw (three calls a
  // mesh's onBeforeRender with the mesh as this)
  function onBefore(renderer, scene, camera, geometry, material) {
    const ud = this.userData;
    let ls = ud.tls;
    if (!ls || ls.ver !== litVer || this.isSkinnedMesh) {
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const bs = geometry.boundingSphere;
      _c.copy(bs.center).applyMatrix4(this.matrixWorld);
      this.matrixWorld.decompose(_v, _q, _s);
      const r = bs.radius * Math.max(Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z));
      const pick = lightSet(litList, [_c.x, _c.y, -_c.z], this.isSkinnedMesh ? 1.5 : r);
      ls = ud.tls = { ver: litVer, pix: pick.pix };
    }
    lights.uTLPix.value.set(ls.pix[0], ls.pix[1]);
    material.uniformsNeedUpdate = true;
  }
  const _q = new THREE.Quaternion();
  const chunks = new Map();   // key -> [{light: [x,y,z] | null, kind, emitters: [{at, row}]}]
  function addChunk(key) {
    if (chunks.has(key)) return;
    const list = (doc.torches.at && doc.torches.at[key]) || [];
    chunks.set(key, list.map((inst) => {
      const k = kinds[inst[0]] || {};
      return { kind: inst[0], light: k.light ? placePoint(inst, k.light.at) : null, l: k.light,
        emitters: (k.emitters || []).map((e, ei) => ({ at: placePoint(inst, e.at), row: rowOf.get(`${inst[0]}/${ei}`) })) };
    }));
    dirty = true;
  }
  function dropChunk(key) { if (chunks.delete(key)) dirty = true; }

  // the particles: one instanced square a slot
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const mat = new THREE.ShaderMaterial({
    // (the desktop's particle materials are opaque with an alpha clip: squares sorted by depth, no blending)
    uniforms, transparent: false, depthWrite: true,
    vertexShader: `uniform float uTTime; uniform float uTOn; uniform sampler2D uTTable; uniform float uTRows; uniform vec3 uTRight; uniform vec3 uTUp;
uniform vec3 uTLight;
attribute vec3 aAt; attribute vec4 aSlot; attribute vec4 aEm;   // aSlot: phase (s), period (s), seed, row; aEm: life, radius, noise, lit + 2 x clip
varying vec4 vCol; varying float vClip;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float life = aEm.x, age = mod(uTTime + aSlot.x, aSlot.y);
  float cyc = floor((uTTime + aSlot.x) / aSlot.y), seed = aSlot.z + cyc * 7.13;
  float u = clamp(age / life, 0.0, 1.0);
  float row = aSlot.w;
  vec4 g = texture2D(uTTable, vec2((u * ${TABLE_N - 1}.0 + 0.5) / ${TABLE_N}.0, (2.0 * row + 0.5) / uTRows));
  vCol = texture2D(uTTable, vec2((u * ${TABLE_N - 1}.0 + 0.5) / ${TABLE_N}.0, (2.0 * row + 1.5) / uTRows));
  float alive = age < life ? uTOn : 0.0;
  float lit = mod(aEm.w, 2.0); vClip = floor(aEm.w / 2.0) / 1e4;
  if (lit > 0.5) vCol.rgb *= uTLight;
  // its start in the emitter's shape (a sphere or half one of the radius), pushed out along that way by the radial speed
  vec3 dir = normalize(vec3(h1(seed) - 0.5, h1(seed + 1.7) * 0.5, h1(seed + 3.1) - 0.5) + 1e-4);
  vec3 p = aAt + dir * aEm.y * h1(seed + 5.3) + dir * g.y + vec3(0.0, g.x, 0.0);
  p += aEm.z * vec3(sin(uTTime * 3.1 + seed * 6.0), 0.0, cos(uTTime * 2.7 + seed * 4.0)) * u;
  vec3 world = vec3(p.x, p.y, -p.z) + (uTRight * position.x + uTUp * position.y) * g.z * alive;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`,
    fragmentShader: `varying vec4 vCol; varying float vClip;
void main() { if (vCol.a < max(vClip, 1e-4)) discard; gl_FragColor = vec4(vCol.rgb, 1.0); }`,
  });
  const mesh = new THREE.Mesh(quad, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  parent.add(mesh);

  let dirty = true, near = [], at = [Infinity, 0, Infinity];
  function rebuild(px, pz) {
    near = [];
    for (const list of chunks.values()) for (const t of list) {
      const p = t.light || t.emitters[0]?.at;
      if (p && Math.abs(p[0] - px) < NEAR && Math.abs(p[2] - pz) < NEAR) near.push(t);
    }
    const A = [], SL = [], EM = [];
    let seed = 0;
    for (const t of near) for (const e of t.emitters) {
      const r = rows[e.row];
      if (!r) continue;
      const tb = r.t, period = tb.slots / Math.max(1e-3, tb.rate);
      for (let i = 0; i < tb.slots + tb.burst; i++) {
        A.push(...e.at);
        // (the bursts' particles: born together at each cycle's start, spread over a few hundredths)
        const phase = i < tb.slots ? (i / Math.max(1e-3, tb.rate)) : ((i - tb.slots) * 0.01);
        SL.push(phase + (seed % 97) * 0.013, i < tb.slots ? period : tb.duration, seed++ * 1.37, e.row);
        EM.push(tb.life, tb.radius, tb.noise, tb.lit + 2 * Math.round(tb.clip * 1e4));
      }
    }
    quad.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(A), 3));
    quad.setAttribute("aSlot", new THREE.InstancedBufferAttribute(new Float32Array(SL), 4));
    quad.setAttribute("aEm", new THREE.InstancedBufferAttribute(new Float32Array(EM), 4));
    quad.instanceCount = SL.length / 4;
    at = [px, 0, pz];
    dirty = false;
  }
  const _v = new THREE.Vector3();
  let level = 0, lastOn = false;
  const stats = { torches: 0, particles: 0, lights: 0, on: false };
  // dt; me: the character (game axes); hour (null: none); cave (covered); camera; force: on / off (tests), null the rule;
  // flames: drawn (the full look) or not (the light look: no torch models)
  function frame(dt, me, hour, cave, camera, force = null, flames = true) {
    if (dirty || Math.abs(me.x - at[0]) > 8 || Math.abs(me.z - at[2]) > 8) rebuild(me.x, me.z);
    const on = force == null ? torchOn(rule, hour, cave) : force;
    // (the activator fades its light toward its intensity, and back to off)
    level = Math.max(0, Math.min(1, level + (on ? 1 : -1) * dt * 2));
    lastOn = on;
    uniforms.uTTime.value = performance.now() / 1000;
    uniforms.uTOn.value = level > 0.5 ? 1 : 0;
    uniforms.uTRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
    uniforms.uTUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
    mesh.visible = flames && level > 0 && quad.instanceCount > 0;
    // the lights: the nearest lit torches, in view space (three's lights are in view space)
    // (only torches by the character's floor: one on a floor under it or a level over its roof lights nothing it sees
    // and would take a slot; measured in the depot, 7 of the 16 nearest were such)
    const lit = level > 0 ? near.filter((t) => t.light && t.light[1] - me.y > FLOOR_BELOW && t.light[1] - me.y < FLOOR_ABOVE)
      .map((t) => ({ t, d: (t.light[0] - me.x) ** 2 + (t.light[1] - me.y) ** 2 + (t.light[2] - me.z) ** 2 }))
      .sort((a, b) => a.d - b.d).slice(0, MAX_LIGHTS) : [];
    const key = lit.map((x) => x.t.light.join(",")).join(";");
    if (key !== litKey) {   // (the lit torches changed: every object picks its lights again)
      litKey = key; litVer++;
      litList = lit.map(({ t }) => { const col = t.lin || (t.lin = srgbToLinear(t.l.color)); return { pos: t.light, range: t.l.range, col: col.map((v) => v * t.l.intensity),
        lum: t.l.intensity * (0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2]) }; });
    }
    for (let i = 0; i < lit.length; i++) {
      const t = lit[i].t;
      _v.set(t.light[0], t.light[1], -t.light[2]).applyMatrix4(camera.matrixWorldInverse);
      // (its colour in linear, as the desktop's linear lighting takes it: measured, the desktop's torch light against the
      // page's sRGB one was 0.86 / 0.70 / 0.28 per channel; (1, 0.835, 0.255) in linear is (1, 0.665, 0.053))
      const k = t.l.intensity * level, c = 4 * (MAX_LIGHTS + i), col = t.lin || (t.lin = srgbToLinear(t.l.color));
      lightData.set([_v.x, _v.y, _v.z, t.l.range], 4 * i);
      lightData.set([col[0] * k, col[1] * k, col[2] * k, 1], c);
    }
    if (lit.length || lights.uTLN.value) lightTex.needsUpdate = true;
    lights.uTLN.value = lit.length;
    stats.torches = near.length; stats.particles = quad.instanceCount; stats.lights = lit.length; stats.on = lastOn;
    stats.level = level; stats.visible = mesh.visible;
  }
  return { addChunk, dropChunk, frame, lights, stats, mesh, onBefore };
}


