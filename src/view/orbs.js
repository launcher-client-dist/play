// The orb followers in the scene (world/orbs.js works them out): each character holding an orb gets its small light's
// particles, drawn as the desktop draws them: untextured squares turned to the camera (opaque), the Mage's joined by
// ribbons; the dots take the scene's light (dark at night), the extra emitter keeps its own colour.
import * as THREE from "three";
import { newOrb, orbStep, drawnOf, holdsOrb, kindOf } from "../world/orbs.js";

const ROOM = 2048;   // squares drawn at once, every orb together

// parent: the scene (three's axes: the game's z mirrored). -> {frame, state}
export function createOrbs(parent) {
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
  const by = new Map();   // key -> {orb, seen}
  let drawn = 0;

  const _m = new THREE.Matrix4(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _c = new THREE.Color();
  const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3();
  // holders: [{key, actorType, head: [x, y, z] (game axes), facing: [dx, dz], left, right, attacking}] the characters
  // shown now holding an orb; dt seconds; camera; light: the scene's light (a colour) for the lit particles
  function frame(holders, dt, camera, light = null) {
    const now = new Set();
    for (const h of holders) {
      if (!holdsOrb(h.left, h.right)) continue;
      let e = by.get(h.key);
      if (!e || e.kind !== kindOf(h.actorType)) { e = { orb: newOrb(h.actorType, h.head) }; e.kind = e.orb.kind; by.set(h.key, e); }
      orbStep(e.orb, h, dt);
      now.add(h.key);
    }
    for (const k of [...by.keys()]) if (!now.has(k)) by.delete(k);
    let n = 0;
    _r.setFromMatrixColumn(camera.matrixWorld, 0); _u.setFromMatrixColumn(camera.matrixWorld, 1); _f.setFromMatrixColumn(camera.matrixWorld, 2);
    const put = (color, lit) => {
      _c.setRGB(color[0], color[1], color[2]);
      if (lit && light) _c.multiply(light);
      mesh.setMatrixAt(n, _m);
      mesh.setColorAt(n, _c);
      n++;
    };
    for (const { orb } of by.values()) {
      for (const E of [orb.dots, orb.extra]) {
        if (!E) continue;
        const { dots, ribbons } = drawnOf(E, orb.f.pos), lit = E.em.lit;
        for (const d of dots) {
          if (n >= ROOM) break;
          _m.makeBasis(_r, _u, _f).scale(_s.set(d.size, d.size, 1)).setPosition(d.at[0], d.at[1], -d.at[2]);
          put(d.color, lit);
        }
        for (const rb of ribbons) for (let i = 1; i < rb.length && n < ROOM; i++) {
          // a ribbon's piece: from one particle to the next, as wide as the two particles (each end its own), its face to
          // the camera
          const a = rb[i - 1], b = rb[i];
          _q.set(a.at[0], a.at[1], -a.at[2]); _p.set(b.at[0], b.at[1], -b.at[2]);
          _d.subVectors(_p, _q);
          if (_d.lengthSq() < 1e-8) continue;
          const side = _s.crossVectors(_d, _f).normalize().multiplyScalar(((a.size + b.size) / 2) * E.em.trail.width);
          _m.makeBasis(side, _d, _f).setPosition((_p.x + _q.x) / 2, (_p.y + _q.y) / 2, (_p.z + _q.z) / 2);
          put(a.color, lit);
        }
      }
    }
    if (n || drawn) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    mesh.count = drawn = n;
  }
  return { frame, mesh,
    // (the tests' look: each holder's orb, where it is and how many particles it has)
    state: () => [...by.entries()].map(([key, { orb }]) => ({ key, kind: orb.kind, at: [...orb.f.pos], bob: orb.f.t, hold: orb.f.hold,
      dots: orb.dots.list.length, extra: orb.extra ? orb.extra.list.length : 0 })),
    squares: () => drawn };
}
