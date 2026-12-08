// The orb follower, worked out with no drawing (view/orbs.js draws it): a character holding an orb has a small light
// floating beside its head, as the desktop does it.
// - where it floats: a cell beside the head, on the side of the hand that holds the orb (the left one when both do),
//   bobbing up to a cell over it and back along the game's "Parabol" curve once every 4 s; while an attack clip plays
//   and for a second after it, it swings two cells ahead of the body and a cell down;
// - how it gets there: each frame it closes dt x (1 + 4 x the bob) of the way (clamped to all of it), so it trails
//   behind a running body and catches up when the body stops;
// - what it gives off: particles by the distance it moves (no move, nothing), each born with half the orb's speed
//   backwards, kept under a speed limit, drifting by its kind's speeds, orbits and noise, its size and colour along
//   its life; the Mage's are joined by ribbons, four of them; a second emitter (the "extra") only with an orb in
//   each hand. Each body has its own kind (orbs.data.js: the game's own list; a body not listed takes its fallback).
// Axes: x east, y up, z north, cells; times in seconds.
import { ORBS } from "./orbs.data.js";
import { curveAt, colorAt } from "./effectsim.js";

export const ORB_HAND = 27;     // the hand byte of an orb
// the bone it floats by: the player bodies' head bone, the same on every one (its name as the model files have it, the
// dot taken out or kept)
export const HEAD_BONE = /^DEF-spine\.?006$/;
export const BESIDE = 1;        // cells beside the head
export const BOB_RATE = 0.25;   // of the bob curve a second
export const BOB_PULL = 4;      // how much faster it closes in at the top of the bob
export const ATTACK_HOLD = 1;   // seconds it stays ahead after an attack clip
export const AHEAD = 2;         // cells ahead of the body in an attack
export const DROP = 1;          // cells down in an attack
const ROOM = 256;               // particles an emitter keeps at most

export const holdsOrb = (left, right) => left === ORB_HAND || right === ORB_HAND;
export const kindOf = (actorType) => ORBS.byActor[String(actorType)] || ORBS.fallback;

// a Hermite curve's value at t: keys [[time, value, in slope, out slope]]
export function hermite(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (t <= b[0]) {
      const d = b[0] - a[0], s = (t - a[0]) / d, s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * a[1] + (s3 - 2 * s2 + s) * d * a[3] + (-2 * s3 + 3 * s2) * b[1] + (s3 - s2) * d * b[2];
    }
  }
  return keys[keys.length - 1][1];
}
export const bobAt = (t) => hermite(ORBS.bob.keys, t);

// where the orb heads for: head [x, y, z]; facing [dx, dz] (unit); side +1 the left hand's orb, -1 the right one's;
// ahead: in an attack's hold; bob: the curve's value now
export function targetOf(head, facing, side, ahead, bob) {
  const [fx, fz] = facing, lx = -fz, lz = fx;   // (the body's left)
  let x = side * lx * BESIDE, y = bob, z = side * lz * BESIDE;
  if (ahead) { x += AHEAD * fx; z += AHEAD * fz; y -= DROP; }
  return [head[0] + x, head[1] + y, head[2] + z];
}

// a follower: {pos, t (the bob's share), hold (attack seconds left)}; it starts on the head
export const newFollower = (head) => ({ pos: [head[0], head[1], head[2]], t: 0, hold: 0 });

// one frame of a follower: who {head, facing, left, right, attacking (an attack clip playing)} -> the follower
export function followStep(f, who, dt) {
  if (f.t <= 1) f.t += dt * BOB_RATE; else f.t = 0;
  const bob = bobAt(f.t);
  const ahead = f.hold > 0;
  if (ahead) f.hold -= dt;
  else if (who.attacking) f.hold = ATTACK_HOLD;
  const want = targetOf(who.head, who.facing, who.left === ORB_HAND ? 1 : -1, ahead, bob);
  const k = Math.min(1, Math.max(0, dt * (bob * BOB_PULL + 1)));
  for (let i = 0; i < 3; i++) f.pos[i] += (want[i] - f.pos[i]) * k;
  return f;
}

// ---- the particles ----------------------------------------------------------------------------------------------
const pick = (s, rand) => (Array.isArray(s) ? s[0] + (s[1] - s[0]) * rand() : null);
// a value along the life: [lo, hi] picked once at birth (p), or a curve {k, keys} at the share u
const along = (s, picked, u) => (Array.isArray(s) ? picked : s ? s.k * curveAt(s.keys, u) : 0);

// a smooth noise in -1..1 (three of them, one an axis): the particles' wander
function noise3(x, y, z) {
  return [Math.sin(1.7 * x + 2.3 * Math.sin(1.3 * y) + 0.7 * z) * Math.cos(1.1 * z - 0.6 * y),
    Math.sin(1.9 * y + 2.1 * Math.sin(1.2 * z) + 0.5 * x) * Math.cos(1.3 * x - 0.4 * z),
    Math.sin(1.5 * z + 2.2 * Math.sin(1.4 * x) + 0.9 * y) * Math.cos(1.2 * y - 0.8 * x)];
}

// an emitter's live particles: {em, list: [{p, v, age, life, size, n (its order), picks}], acc, n}
export const newEmitter = (em) => ({ em, list: [], acc: 0, n: 0, time: 0 });

function born(E, at, vel, rand) {
  const em = E.em, sh = em.shape;
  let ox = 0, oy = 0, oz = 0;
  if (sh.type === "sphere") {
    const u = rand() * 2 - 1, a = rand() * 2 * Math.PI, r = sh.radius * (sh.edge ? 1 : Math.cbrt(rand())), q = Math.sqrt(1 - u * u);
    ox = r * q * Math.cos(a); oy = r * u; oz = r * q * Math.sin(a);
  } else {   // (a circle upright in the orb's x-y plane)
    const a = rand() * 2 * Math.PI, r = sh.radius * (sh.edge ? 1 : Math.sqrt(rand()));
    ox = r * Math.cos(a); oy = r * Math.sin(a);
  }
  const inh = em.inherit || 0;
  const v = [vel[0] * inh, vel[1] * inh, vel[2] * inh];
  const picks = {};
  for (const g of ["speed", "orbit"]) if (em[g]) for (const a of ["x", "y", "z"]) picks[g + a] = pick(em[g][a], rand);
  if (em.noise) picks.noise = pick(em.noise.strength, rand);
  const p = em.world ? [at[0] + ox, at[1] + oy, at[2] + oz] : [ox, oy, oz];
  if (E.list.length >= ROOM) E.list.shift();
  E.list.push({ p, v, age: 0, life: pick(em.life, rand), size: pick(em.size, rand), n: E.n++, picks });
}

// turn v about the axis a (0 x, 1 y, 2 z) by angle w
function turn(v, a, w) {
  const c = Math.cos(w), s = Math.sin(w), [i, j] = a === 0 ? [1, 2] : a === 1 ? [2, 0] : [0, 1];
  const x = v[i], y = v[j];
  v[i] = x * c - y * s; v[j] = x * s + y * c;
}

// one frame of an emitter: the orb went from `from` to `to` this frame (game axes)
export function emitStep(E, from, to, dt, rand = Math.random) {
  const em = E.em;
  E.time += dt;
  // the old ones first: their age, drift, orbits, noise, the limit
  for (let i = E.list.length - 1; i >= 0; i--) {
    const q = E.list[i];
    q.age += dt;
    if (q.age >= q.life) { E.list.splice(i, 1); continue; }
    const u = q.age / q.life, pk = q.picks;
    const v = [q.v[0], q.v[1], q.v[2]];
    if (em.speed) { v[0] += along(em.speed.x, pk.speedx, u); v[1] += along(em.speed.y, pk.speedy, u); v[2] += along(em.speed.z, pk.speedz, u); }
    if (em.noise) {
      const st = along(em.noise.strength, pk.noise, u) / (em.noise.damping ? em.noise.frequency : 1), f = em.noise.frequency, sc = E.time * em.noise.scroll;
      const pw = em.world ? q.p : [q.p[0] + to[0], q.p[1] + to[1], q.p[2] + to[2]];
      const n = noise3(pw[0] * f + sc, pw[1] * f + sc, pw[2] * f + sc);
      v[0] += n[0] * st; v[1] += n[1] * st; v[2] += n[2] * st;
    }
    if (em.limit) {
      const m = Math.hypot(v[0], v[1], v[2]), lim = em.limit.speed;
      if (m > lim) { const k = 1 - em.limit.dampen * (1 - lim / m); v[0] *= k; v[1] *= k; v[2] *= k; q.v[0] *= k; q.v[1] *= k; q.v[2] *= k; }
    }
    q.p[0] += v[0] * dt; q.p[1] += v[1] * dt; q.p[2] += v[2] * dt;
    if (em.orbit) {
      // (round the orb, offset by the emitter's own offset)
      const c = em.world ? [to[0] + em.orbitOffset[0], to[1] + em.orbitOffset[1], to[2] + em.orbitOffset[2]] : em.orbitOffset;
      const d = [q.p[0] - c[0], q.p[1] - c[1], q.p[2] - c[2]];
      ["x", "y", "z"].forEach((a, i) => { const w = along(em.orbit[a], pk["orbit" + a], u); if (w) turn(d, i, w * dt); });
      q.p[0] = c[0] + d[0]; q.p[1] = c[1] + d[1]; q.p[2] = c[2] + d[2];
    }
  }
  // the new ones, by the distance moved, along the way it moved
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], dist = Math.hypot(dx, dy, dz);
  if (dist > 0 && dt > 0) {
    E.acc += dist * pick(em.perDistance, rand);
    const n = Math.floor(E.acc);
    E.acc -= n;
    const vel = [dx / dt, dy / dt, dz / dt];
    for (let i = 1; i <= n; i++) {
      const s = i / n;
      born(E, [from[0] + dx * s, from[1] + dy * s, from[2] + dz * s], vel, rand);
    }
  }
  return E;
}

// what an emitter draws now: [{at: [x, y, z], size, color: [r, g, b]}] (a particle under its colour's clip is not
// drawn) and its ribbons: [[{at, size, color}, ...]] oldest first, each ending on the orb
export function drawnOf(E, orbAt) {
  const em = E.em, dots = [], ribbons = em.trail ? Array.from({ length: em.trail.ribbons }, () => []) : null;
  for (const q of E.list) {
    const u = q.age / q.life, c = colorAt(em.color, u);
    if (c[3] < em.clip) continue;
    const size = q.size * (em.sizeOverLife ? em.sizeOverLife.k * curveAt(em.sizeOverLife.keys, u) : 1);
    const at = em.world ? q.p : [q.p[0] + orbAt[0], q.p[1] + orbAt[1], q.p[2] + orbAt[2]];
    const d = { at, size, color: [c[0], c[1], c[2]] };
    dots.push(d);
    if (ribbons) ribbons[q.n % ribbons.length].push(d);
  }
  if (ribbons) for (const r of ribbons) if (r.length) r.push({ ...r[r.length - 1], at: orbAt });
  return { dots, ribbons: ribbons ? ribbons.filter((r) => r.length > 1) : [] };
}

// a character's whole orb: its follower and emitters (the extra one only with an orb in each hand)
export function newOrb(actorType, head) {
  const kind = ORBS.kinds[kindOf(actorType)];
  return { kind: kindOf(actorType), f: newFollower(head), dots: newEmitter(kind.dots), extra: kind.extra ? newEmitter(kind.extra) : null };
}
export function orbStep(o, who, dt, rand = Math.random) {
  const from = [o.f.pos[0], o.f.pos[1], o.f.pos[2]];
  followStep(o.f, who, dt);
  emitStep(o.dots, from, o.f.pos, dt, rand);
  const both = who.left === ORB_HAND && who.right === ORB_HAND;
  if (o.extra) { if (both) emitStep(o.extra, from, o.f.pos, dt, rand); else o.extra.list.length = 0; }
  return o;
}
