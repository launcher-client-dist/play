// The desktop's particle effects in the scene (world/effects.data.js, worked out by world/effectsim.js): each particle
// an untextured square turned to the camera, as the desktop draws them (opaque, no blending), a trailing particle a
// ribbon from where it was to where it is. The effects that take the scene's light are drawn in that light (dark at
// night and in a cave); the others in their own colour. An effect type the data does not have is not drawn here (the
// caller keeps its own picture for it). An effect that faces a way (a projectile's start) is turned to it.
// A projectile the data has flies from its thrower to where it goes at its speed: its start effect where it leaves,
// facing the way, and the particles it leaves along the way (each a square with its ribbon, or one ribbon through them).
// A creature that carries its own particles (the Wisp's glow, its sparks while it moves) gives them off as long as it is
// shown, by time and as it moves, each left in the world where it was born.
import * as THREE from "three";
import { EFFECTS, PROJECTILES, ACTOR_FX } from "../world/effects.data.js";
import { particlesOf, particleAt, lengthOf, flightOf, leftAlong, leftAt, flightLength, flyingLight, ribbonWidth, carriedStep, carriedAt } from "../world/effectsim.js";

const ROOM = 1024;   // squares drawn at once (an effect gives off about a hundred)

export const hasEffect = (type) => !!EFFECTS[String(type)];
export const hasProjectile = (type) => !!PROJECTILES?.[String(type)];
// a creature type that carries its own particles (the Wisp's glow): {name, emitters: [{..., at}]} or null
export const carriedOf = (actorType) => ACTOR_FX?.[String(actorType)] || null;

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
  // [{type, at: {x, y, z} (game axes, the ground), face: [x, z] | null, t, length, parts: [{em, list}]}]
  const live = [];
  // [{type, proj, at (the start, game axes), flight, t, length, parts: [{em, list}]}]
  const flying = [];
  // a creature's own particles: key -> {fx, base (its origin now, game axes), last (its emitters' places last step),
  // carry (each emitter's fractions), parts: [{em, list}], seen (fed this frame)}
  const carriers = new Map();
  let drawn = 0, clock = 0;

  // an effect of a type at a place on the ground (game axes), facing a way ([x, z], game axes; none: as it is) -> true
  // when the desktop's effect is drawn for it
  function spawn(type, at, rand = Math.random, face = null) {
    const e = EFFECTS[String(type)];
    if (!e || !at) return false;
    const n = face ? Math.hypot(face[0], face[1]) : 0;
    live.push({ type, at: { x: at.x, y: at.y, z: at.z }, face: n ? [face[0] / n, face[1] / n] : null, t: 0, length: lengthOf(e),
      parts: e.emitters.map((em) => ({ em, list: particlesOf(em, rand) })) });
    return true;
  }
  // a creature of a type that carries its own particles, at its origin now (game axes): fed every frame it is shown; a
  // creature no longer fed stops giving them off (what it gave off lives out its life) -> true when it has any
  function carry(key, actorType, at) {
    const fx = carriedOf(actorType);
    if (!fx || !at) return false;
    let c = carriers.get(key);
    if (!c || c.fx !== fx) {
      c = { fx, base: null, last: null, carry: fx.emitters.map(() => ({})), parts: fx.emitters.map((em) => ({ em, list: [] })) };
      carriers.set(key, c);
    }
    c.base = [at.x, at.y, at.z]; c.seen = true;
    return true;
  }
  // a projectile of a type from a place to a place (game axes, the heights it flies at) -> true when the desktop's
  // projectile is drawn for it
  let flown = 0;
  function launch(type, from, to, rand = Math.random) {
    const proj = PROJECTILES?.[String(type)];
    if (!proj || !from || !to) return false;
    const flight = flightOf(proj, from, to);
    flying.push({ id: ++flown, type, proj, at: { x: from.x, y: from.y, z: from.z }, flight, t: 0, length: flightLength(proj, flight),
      parts: proj.emitters.map((em) => ({ em, list: leftAlong(em, proj, flight.length, rand) })) });
    if (proj.start) spawn(proj.start, { x: from.x, y: from.y, z: from.z }, rand, [flight.dir[0], flight.dir[2]]);
    return true;
  }

  const _m = new THREE.Matrix4(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _c = new THREE.Color();
  const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3();
  // dt: seconds since the last frame; camera; light: the scene's light now (a colour), for the lit effects
  const _side = new THREE.Vector3();
  // a place from an effect's middle (game axes) turned to the way it faces, into three's axes
  const place = (v, fx, at) => {
    const [x, y, z] = at, f = fx.face;
    return v.set(fx.at.x + (f ? x * f[1] + z * f[0] : x), fx.at.y + y, -(fx.at.z + (f ? -x * f[0] + z * f[1] : z)));
  };
  let n = 0;
  // a square at p (three's axes), or a ribbon from q to p as wide as `width`, its face to the camera
  function put(size, width, color, lit, light, ribbon) {
    if (n >= ROOM) return;
    if (ribbon) {
      _d.subVectors(_p, _q);
      if (_d.lengthSq() < 1e-8) return;
      _side.crossVectors(_d, _f).normalize().multiplyScalar(width);
      _m.makeBasis(_side, _d, _f).setPosition((_p.x + _q.x) / 2, (_p.y + _q.y) / 2, (_p.z + _q.z) / 2);
    } else {
      _m.makeBasis(_r, _u, _f).scale(_d.set(size, size, 1)).setPosition(_p);
    }
    mesh.setMatrixAt(n, _m);
    _c.setRGB(color[0], color[1], color[2]);
    if (lit && light) _c.multiply(light);
    mesh.setColorAt(n, _c);
    n++;
  }
  function frame(dt, camera, light = null) {
    for (const list of [live, flying]) for (let i = list.length - 1; i >= 0; i--) { list[i].t += dt; if (list[i].t > list[i].length) list.splice(i, 1); }
    clock += dt;
    for (const [key, c] of carriers) {
      if (c.seen && c.base) {
        // (each emitter's place: the creature's origin and the emitter's own place over it)
        const now = c.fx.emitters.map((em) => [c.base[0] + em.at[0], c.base[1] + em.at[1], c.base[2] + em.at[2]]);
        c.fx.emitters.forEach((em, i) => { c.parts[i].list.push(...carriedStep(em, c.carry[i], clock, dt, c.last ? c.last[i] : null, now[i])); });
        c.last = now;
      }
      let alive = 0;
      for (const part of c.parts) {
        part.list = part.list.filter((p) => clock - p.t0 < p.life);
        alive += part.list.length;
      }
      if (!c.seen && !alive) carriers.delete(key);
      c.seen = false;
    }
    n = 0;
    if (live.length || flying.length || carriers.size) {
      _r.setFromMatrixColumn(camera.matrixWorld, 0); _u.setFromMatrixColumn(camera.matrixWorld, 1); _f.setFromMatrixColumn(camera.matrixWorld, 2);
      for (const fx of live) for (const { em, list } of fx.parts) for (const p of list) {
        const s = particleAt(em, p, fx.t);
        if (!s) continue;
        place(_p, fx, s.at);
        if (s.tail) { place(_q, fx, s.tail); put(s.size, s.width, s.color, em.lit, light, true); }
        // (a particle with a size shows its square too)
        if (!s.tail || s.size > 0) put(s.size, 0, s.color, em.lit, light, false);
      }
      for (const c of carriers.values()) for (const { em, list } of c.parts) for (const p of list) {
        const s = carriedAt(em, p, clock);
        if (!s) continue;
        _p.set(s.at[0], s.at[1], -s.at[2]);
        put(s.size, 0, s.color, em.lit, light, false);
      }
      for (const fx of flying) for (const { em, list } of fx.parts) {
        let prev = null;
        for (const p of list) {
          const s = leftAt(em, fx.proj, fx.flight, p, fx.t);
          if (!s) continue;
          _p.set(fx.at.x + s.at[0], fx.at.y + s.at[1], -(fx.at.z + s.at[2]));
          if (em.ribbon) {
            // (one ribbon through the particles in the order they were left: a piece from each to the next)
            if (prev) { _q.set(prev.x, prev.y, prev.z); put(0, ribbonWidth(em.ribbon, (s.size + prev.size) / 2), s.color, em.lit, light, true); }
            prev = { x: _p.x, y: _p.y, z: _p.z, size: s.size };
            continue;
          }
          if (s.tail) {
            _q.set(fx.at.x + s.tail[0], fx.at.y + s.tail[1], -(fx.at.z + s.tail[2]));
            put(s.size, s.width, s.color, em.lit, light, true);
          }
          put(s.size, 0, s.color, em.lit, light, false);
        }
      }
    }
    if (n || drawn) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    mesh.count = drawn = n;
  }
  // the lights the flying projectiles carry (the bolt's purple one), at their head while they fly, as the desktop's light
  // on the projectile: [{key, light: {color, range, intensity}, pos (game axes), up: 0}] (view/torches.js frame's carried)
  function lights() {
    const out = [];
    for (const f of flying) {
      const l = flyingLight(f.proj, f.flight, f.t);
      if (l) out.push({ key: `fly${f.id}`, light: l.light, up: 0, pos: { x: f.at.x + l.at[0], y: f.at.y + l.at[1], z: f.at.z + l.at[2] } });
    }
    return out;
  }
  return { spawn, launch, carry, frame, mesh, lights, count: () => live.length + flying.length + carriers.size,
    // (the tests' look: the effects and projectiles running and the squares drawn this frame)
    state: () => ({ live: live.map((f) => ({ type: f.type, t: f.t, at: f.at, face: f.face })),
      flying: flying.map((f) => ({ type: f.type, t: f.t, at: f.at, length: +f.flight.length.toFixed(3), time: +f.flight.time.toFixed(3) })),
      carried: [...carriers].map(([key, c]) => ({ key, name: c.fx.name, base: c.base, live: c.parts.map((p) => p.list.length) })), squares: drawn }) };
}
