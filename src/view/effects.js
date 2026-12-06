// The desktop's particle effects in the scene (world/effects.data.js, worked out by world/effectsim.js): each particle
// an untextured square turned to the camera, as the desktop draws them (opaque, no blending), a trailing particle a
// ribbon from where it was to where it is. The effects that take the scene's light are drawn in that light (dark at
// night and in a cave); the others in their own colour. An effect type the data does not have is not drawn here (the
// caller keeps its own picture for it).
import * as THREE from "three";
import { EFFECTS } from "../world/effects.data.js";
import { particlesOf, particleAt, lengthOf } from "../world/effectsim.js";

const ROOM = 1024;   // squares drawn at once (an effect gives off about a hundred)

export const hasEffect = (type) => !!EFFECTS[String(type)];

// parent: the scene (three's axes: the game's z mirrored). -> {spawn, frame, count, state}
export function createEffects(parent) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geo, mat, ROOM);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.count = 0;
  parent.add(mesh);
  const live = [];   // [{type, at: {x, y, z} (game axes, the ground), t, length, parts: [{em, list}]}]
  let drawn = 0;

  // an effect of a type at a place on the ground (game axes) -> true when the desktop's effect is drawn for it
  function spawn(type, at, rand = Math.random) {
    const e = EFFECTS[String(type)];
    if (!e || !at) return false;
    live.push({ type, at: { x: at.x, y: at.y, z: at.z }, t: 0, length: lengthOf(e), parts: e.emitters.map((em) => ({ em, list: particlesOf(em, rand) })) });
    return true;
  }

  const _m = new THREE.Matrix4(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _c = new THREE.Color();
  const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3();
  // dt: seconds since the last frame; camera; light: the scene's light now (a colour), for the lit effects
  function frame(dt, camera, light = null) {
    for (let i = live.length - 1; i >= 0; i--) { live[i].t += dt; if (live[i].t > live[i].length) live.splice(i, 1); }
    let n = 0;
    if (live.length) {
      _r.setFromMatrixColumn(camera.matrixWorld, 0); _u.setFromMatrixColumn(camera.matrixWorld, 1); _f.setFromMatrixColumn(camera.matrixWorld, 2);
      for (const fx of live) for (const { em, list } of fx.parts) for (const p of list) {
        if (n >= ROOM) break;
        const s = particleAt(em, p, fx.t);
        if (!s) continue;
        _p.set(fx.at.x + s.at[0], fx.at.y + s.at[1], -(fx.at.z + s.at[2]));
        if (s.tail) {
          // a ribbon: from its far end to the particle, as wide as the trail, its face to the camera
          _q.set(fx.at.x + s.tail[0], fx.at.y + s.tail[1], -(fx.at.z + s.tail[2]));
          _d.subVectors(_p, _q);
          if (_d.lengthSq() < 1e-8) continue;
          const side = new THREE.Vector3().crossVectors(_d, _f).normalize().multiplyScalar(s.width);
          _m.makeBasis(side, _d, _f).setPosition((_p.x + _q.x) / 2, (_p.y + _q.y) / 2, (_p.z + _q.z) / 2);
        } else {
          _m.makeBasis(_r, _u, _f).scale(_d.set(s.size, s.size, 1)).setPosition(_p);
        }
        mesh.setMatrixAt(n, _m);
        _c.setRGB(s.color[0], s.color[1], s.color[2]);
        if (em.lit && light) _c.multiply(light);
        mesh.setColorAt(n, _c);
        n++;
      }
    }
    if (n || drawn) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    mesh.count = drawn = n;
  }
  return { spawn, frame, mesh, count: () => live.length,
    // (the tests' look: the effects running and the squares drawn this frame)
    state: () => ({ live: live.map((f) => ({ type: f.type, t: f.t, at: f.at })), squares: drawn }) };
}
