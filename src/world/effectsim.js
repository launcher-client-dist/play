// The desktop's particle effects, worked out with no drawing (view/effects.js draws them): from an effect's emitters
// (world/effects.data.js) the particles it gives off (when each is born, where, how long it lives) and where a particle
// is, how big and what colour at a time. The desktop's rules kept here:
// - an emitter gives off its bursts (a count, repeated a number of times an interval apart) and its steady rate for as
//   long as it lasts, once;
// - a particle is born in the emitter's shape laid flat on the ground: on a ring's edge (or inside it), in a donut's
//   tube, in a dome, in a ball, on the side of an upright cylinder at any height along it; a shape may sit ahead of the
//   middle or behind it, along the way the effect faces;
// - along its life it rises, moves away from the middle, turns round the upright line through the middle and goes
//   ahead by the emitter's speeds, each a curve over the life; its sway is a speed too (a constant or a curve); its size
//   and colour follow their own curves;
// - a particle with a trail leaves a ribbon behind it, as long as a share of its life (on a share of the particles when
//   the emitter says so), as wide as the trail says or that share of the particle's size; a particle of size 0 shows
//   only its ribbon;
// - a projectile leaves particles along its way, so many a cell, each staying where it was left but for a drift back
//   along the way (a share of the projectile's speed, no faster than its clamp) and out from where it was born; each
//   with its ribbon behind it, or one ribbon through them all in the order they were left;
// - a colour's alpha is a clip, not a blend: the square is drawn whole until the alpha is all but gone.
// Axes: x east, y up, z north, cells; times in seconds.

export const ALPHA_CLIP = 0.001;   // (the particle materials' clip)
const STEPS = 24;                  // the samples of a curve's running sum

// a curve's value at t (0..1): straight lines between its keys [[t, v]], or, with each key's slopes in and out
// [[t, v, in, out]], the smooth curve the game draws through them (a slope of null: a step, the value held to the next key)
export function curveAt(keys, t) {
  if (!keys || !keys.length) return 0;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (t > b[0]) continue;
    if (b[0] <= a[0] || t === b[0]) return b[1];
    const d = b[0] - a[0], s = (t - a[0]) / d;
    if (a.length < 4) return a[1] + (b[1] - a[1]) * s;
    if (a[3] == null || b[2] == null) return a[1];
    const s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * a[1] + (s3 - 2 * s2 + s) * a[3] * d + (-2 * s3 + 3 * s2) * b[1] + (s3 - s2) * b[2] * d;
  }
  return keys[keys.length - 1][1];
}
// a gradient's colour [r, g, b, a] at t: its colour keys [[t, r, g, b]] and its alpha keys [[t, a]]
export function colorAt(grad, t) {
  const c = grad.c, out = [0, 0, 0, curveAt(grad.a, t)];
  for (let k = 0; k < 3; k++) out[k] = curveAt(c.map((q) => [q[0], q[k + 1]]), t);
  return out;
}
// a speed curve {k, keys} summed from the birth to each share of the life: sums[i] = k x the curve's area up to i / STEPS
// (x the particle's life: how far it went by then)
function sums(curve) {
  const out = new Float32Array(STEPS + 1);
  if (!curve || !curve.k) return out;
  let s = 0;
  for (let i = 1; i <= STEPS; i++) {
    s += curve.k * (curveAt(curve.keys, (i - 1) / STEPS) + curveAt(curve.keys, i / STEPS)) / 2 / STEPS;
    out[i] = s;
  }
  return out;
}
const sumAt = (s, u) => { const f = Math.min(1, Math.max(0, u)) * STEPS, i = Math.min(STEPS - 1, Math.floor(f)); return s[i] + (s[i + 1] - s[i]) * (f - i); };

const made = new WeakMap();
// an emitter's worked tables (once per emitter)
function tables(em) {
  let t = made.get(em);
  if (!t) {
    // (a sway given as one number is that speed all along the life)
    const sway = typeof em.noise === "number" ? { k: em.noise, keys: [[0, 1]] } : em.noise;
    t = { up: sums(em.up), out: sums(em.out), round: sums(em.round), ahead: sums(em.ahead), noise: sums(sway) };
    made.set(em, t);
  }
  return t;
}

// a small repeatable random source (an effect's particles are the same for the same seed: the tests)
export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// where a particle is born in the emitter's shape, laid flat, the middle at 0 (+z: the way the effect faces): [x, y, z]
export function bornAt(shape, rand) {
  const [x, y, z] = bornIn(shape, rand);
  return [x, y, z + (shape.ahead || 0)];
}
function bornIn(shape, rand) {
  const a = rand() * 2 * Math.PI, R = shape.radius;
  if (shape.type === "sphere") {
    // (a ball: on its skin when the thickness is 0, else anywhere inside, evenly)
    const c = 2 * rand() - 1, h = Math.sqrt(1 - c * c), r = R * Math.cbrt(1 - shape.thickness + shape.thickness * rand());
    return [Math.cos(a) * h * r, shape.up + c * r, Math.sin(a) * h * r];
  }
  if (shape.type === "circle") {
    // (thickness 0: the edge; 1: anywhere inside, evenly)
    const r = R * Math.sqrt(1 - shape.thickness + shape.thickness * rand());
    return [Math.cos(a) * r, shape.up, Math.sin(a) * r];
  }
  if (shape.type === "cylinder") {
    // (an upright cylinder hanging from its place down its length: on its side when the thickness is 0, at any height)
    const r = R * Math.sqrt(1 - shape.thickness + shape.thickness * rand());
    return [Math.cos(a) * r, shape.up - (shape.length || 0) * rand(), Math.sin(a) * r];
  }
  if (shape.type === "donut") {
    // (a ring of the radius with a tube round it: on the tube's skin when the thickness is 0)
    const b = rand() * 2 * Math.PI, tr = shape.tube * (shape.thickness ? Math.sqrt(rand()) : 1), r = R + Math.cos(b) * tr;
    return [Math.cos(a) * r, shape.up + Math.sin(b) * tr, Math.sin(a) * r];
  }
  // a dome (the upper half of a ball), anywhere inside
  const y = rand(), h = Math.sqrt(1 - y * y), r = R * Math.cbrt(1 - shape.thickness + shape.thickness * rand());
  return [Math.cos(a) * h * r, shape.up + y * r, Math.sin(a) * h * r];
}

// the particles an emitter gives off, in the order they are born: [{t0, life, at: [x, y, z], seed}]
export function particlesOf(em, rand = Math.random) {
  const born = [];
  for (const [time, count, cycles, interval] of em.bursts || []) {
    for (let c = 0; c < Math.max(1, cycles); c++) {
      const t = time + c * interval;
      if (t > em.duration + 1e-6) break;
      for (let i = 0; i < Math.round(count); i++) born.push(t);
    }
  }
  if (em.rate > 0) for (let i = 1, n = Math.floor(em.rate * em.duration + 1e-6); i <= n; i++) born.push(i / em.rate);
  born.sort((a, b) => a - b);
  const share = em.trail?.ratio;
  return born.map((t0) => {
    const p = { t0, life: em.life[0] + (em.life[1] - em.life[0]) * rand(), at: bornAt(em.shape, rand), seed: rand() };
    if (share != null) p.trail = rand() < share;   // (a share of the particles have a ribbon)
    return p;
  });
}

// where a particle is a share u (0..1) of its life after its birth: [x, y, z] from the effect's middle
export function placeAt(em, p, u, own = true) {
  const t = tables(em), out = sumAt(t.out, u) * p.life, turn = sumAt(t.round, u) * p.life, up = sumAt(t.up, u) * p.life;
  let [x, y, z] = p.at;
  // (a cylinder's particles move out level, from the upright line through its middle)
  const mid = em.shape.type === "cylinder" ? y : em.shape.up;
  const d = Math.hypot(x, y - mid, z) || 1;
  // (away from the middle, along the line from it to where it was born)
  x += (x / d) * out; z += (z / d) * out;
  const dy = ((y - mid) / d) * out;
  const c = Math.cos(turn), s = Math.sin(turn);
  // (a small sway that grows along the life: the noise is a speed, so a short-lived particle sways less)
  const n = em.noise && own ? sumAt(t.noise, u) * p.life : 0, ahead = em.ahead ? sumAt(t.ahead, u) * p.life : 0;
  return [x * c - z * s + n * Math.sin(p.seed * 40 + u * 9), y + dy + up, x * s + z * c + ahead + n * Math.cos(p.seed * 23 + u * 7)];
}

// A particle at the effect's time `now`: null before its birth and after its life, else
// {at: [x, y, z], size (the square's side, cells), color: [r, g, b], tail: [x, y, z] | null (its ribbon's far end), width}
export function particleAt(em, p, now) {
  const age = now - p.t0;
  if (age < 0 || age >= p.life) return null;
  const u = age / p.life, col = colorAt(em.color, u);
  if (col[3] < ALPHA_CLIP) return null;
  const size = em.size * (em.sizeOverLife ? em.sizeOverLife.k * curveAt(em.sizeOverLife.keys, u) : 1);
  const at = placeAt(em, p, u);
  let tail = null;
  if (em.trail && p.trail !== false) tail = placeAt(em, p, Math.max(0, u - em.trail.life));
  if (size <= 0 && !tail) return null;
  return { at, size, color: [col[0], col[1], col[2]], tail, width: tail ? ribbonWidth(em.trail, size) : 0 };
}

// a ribbon's width: its own, or that share of its particle's size (the desktop's "the size sets the width")
export const ribbonWidth = (trail, size) => trail.width * (trail.bySize ? size : 1);

// ---- a projectile: from -> to (game axes) at its speed; its particles left along the way
// its flight: the way (a unit [x, y, z]), how long it is (cells) and how long it flies (s)
export function flightOf(proj, from, to) {
  const d = [to.x - from.x, to.y - from.y, to.z - from.z], length = Math.hypot(...d) || 0;
  return { dir: length ? d.map((v) => v / length) : [0, 0, 1], length, time: length / proj.speed };
}
// the particles an emitter leaves along a way of `length` cells, in the order they are left:
// [{t0, s (cells along the way), life, at (from its place on the way), seed}]
export function leftAlong(em, proj, length, rand = Math.random) {
  const out = [];
  for (let i = 1, n = Math.floor(em.perCell * length + 1e-6); i <= n; i++) {
    const s = i / em.perCell;
    out.push({ t0: s / proj.speed, s, life: em.life[0] + (em.life[1] - em.life[0]) * rand(), at: bornAt(em.shape, rand), seed: rand() });
  }
  return out;
}
// the drift back along the way: a share of the projectile's speed (back when the share is less than 0), no faster
// than the clamp (cells a second, + ahead)
export function driftOf(em, proj) {
  const v = (em.inherit || 0) * proj.speed;
  return em.clamp != null ? Math.sign(v) * Math.min(Math.abs(v), em.clamp) : v;
}
// where a left particle is a share u of its life on: [x, y, z] from the projectile's start
function leftPlace(em, proj, flight, p, u) {
  const t = tables(em), age = u * p.life, out = sumAt(t.out, u) * p.life, along = p.s + driftOf(em, proj) * age;
  const [ox, oy, oz] = p.at, d = Math.hypot(ox, oy, oz) || 1, n = em.noise ? sumAt(t.noise, u) * p.life : 0;
  return [flight.dir[0] * along + ox + (ox / d) * out + n * Math.sin(p.seed * 40 + u * 9),
    flight.dir[1] * along + oy + (oy / d) * out,
    flight.dir[2] * along + oz + (oz / d) * out + n * Math.cos(p.seed * 23 + u * 7)];
}
// a left particle at the projectile's time `now` (from its start): null before it is left and after its life, else
// {at (from the start), size, color, tail (its own ribbon's far end) | null, width}
export function leftAt(em, proj, flight, p, now) {
  const age = now - p.t0;
  if (age < 0 || age >= p.life) return null;
  const u = age / p.life, col = colorAt(em.color, u);
  if (col[3] < ALPHA_CLIP) return null;
  const size = em.size * (em.sizeOverLife ? em.sizeOverLife.k * curveAt(em.sizeOverLife.keys, u) : 1);
  const tail = em.trail ? leftPlace(em, proj, flight, p, Math.max(0, u - em.trail.life)) : null;
  return { at: leftPlace(em, proj, flight, p, u), size, color: [col[0], col[1], col[2]], tail, width: tail ? ribbonWidth(em.trail, size) : 0 };
}
// where the projectile's head is at `now`: cells along the way (it stops at the end)
export const headAt = (proj, flight, now) => Math.min(flight.length, Math.max(0, now) * proj.speed);
// the light a projectile carries at `now` (its prefab's point light, as the desktop's): at its head while it flies, from
// where it leaves, none once it has hit -> {at: [x, y, z] from where it left, light: {color, range, intensity}} or null
export function flyingLight(proj, flight, now) {
  if (!proj.light || now < 0 || now > flight.time) return null;
  const s = headAt(proj, flight, now), d = flight.dir;
  return { at: [d[0] * s, d[1] * s, d[2] * s], light: { color: proj.light.color, range: proj.light.range, intensity: proj.light.power } };
}
// how long a projectile's particles are on screen: its flight, then its last particle's life (no longer than it hangs on)
export function flightLength(proj, flight) {
  let life = 0;
  for (const em of proj.emitters) life = Math.max(life, em.life[1]);
  return flight.time + Math.min(life, proj.hang);
}

// how long an effect is on screen at most: its last particle's death
export function lengthOf(effect) {
  let end = 0;
  for (const em of effect.emitters) end = Math.max(end, em.duration + em.life[1]);
  return end;
}
// how many particles an effect gives off at most (the drawing's room)
export function countOf(effect) {
  let n = 0;
  for (const em of effect.emitters) n += particlesOf(em, () => 0.5).length;
  return n;
}

// ---- a creature's own particles (ACTOR_FX: the Wisp's glow, its sparks while it moves), running as long as it is there
// The particles an emitter gives off in a step of dt seconds ending at `now`, while its place went from `from` to `to`
// ([x, y, z], game axes; `from` null: it just came), by time (its rate) and by the way it went (so many a cell; a jump of
// more than JUMP cells gives none), each born in its shape round its place at that moment of the step and left in the
// world there. `carry` keeps the step's fractions ({time, way}). -> [{t0, life, size, centre, at, seed}]
export const JUMP = 3;
export function carriedStep(em, carry, now, dt, from, to, rand = Math.random) {
  const moved = from ? Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) : 0;
  carry.time = (carry.time || 0) + dt * (em.rate || 0);
  carry.way = (carry.way || 0) + (moved <= JUMP ? moved * (em.perCell || 0) : 0);
  const n1 = Math.floor(carry.time), n2 = Math.floor(carry.way);
  carry.time -= n1; carry.way -= n2;
  const out = [], [lo, hi] = em.sizeSpan || [em.size, em.size];
  for (let i = 0; i < n1 + n2; i++) {
    // (spread evenly over the step: when and where along it)
    const f = i < n1 ? (i + 1) / n1 : (i - n1 + 1) / n2;
    const centre = from && moved <= JUMP ? [0, 1, 2].map((k) => from[k] + (to[k] - from[k]) * f) : to.slice();
    const t0 = now - dt * (1 - f), at = bornAt(em.shape, rand);
    // (the noise's push where and when it was born: the same for its neighbours, so the stream drifts, it does not spread)
    const push = em.field ? fieldAt(centre[0] + at[0], centre[1] + at[1], centre[2] + at[2], t0, em.field) : null;
    out.push({ t0, life: em.life[0] + (em.life[1] - em.life[0]) * rand(), size: lo + (hi - lo) * rand(), centre, at, seed: rand(), push });
  }
  return out;
}

// A smooth noise field in the world, each of its three parts between -1 and 1 (most of it within ±0.4, nought on the
// whole cells), changing over about 1/freq cells and moving on at `scroll` a second: gradient noise, a repeatable random
// slope at each lattice point, blended smoothly between them
const hash = (i, j, k, c) => {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647) + Math.imul(c, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
const EDGES = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
const fade = (x) => x * x * x * (x * (x * 6 - 15) + 10);
function valueAt(x, y, z, c) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k;
  const u = fade(fx), v = fade(fy), w = fade(fz), mix = (a, b, s) => a + (b - a) * s;
  const at = (a, b, d) => { const g = EDGES[hash(i + a, j + b, k + d, c) % 12]; return g[0] * (fx - a) + g[1] * (fy - b) + g[2] * (fz - d); };
  return Math.max(-1, Math.min(1, mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w)));
}
export function fieldAt(x, y, z, time, field) {
  const f = field.freq || 1, s = (field.scroll || 0) * time;
  return [0, 1, 2].map((c) => valueAt(x * f + s, y * f, z * f + s * 0.7, c));
}
// a carried particle at `now`: null before its birth and after its life, else {at (game axes), size, color}: moved out
// from where it was born, up and swaying by the emitter's speeds, pulled down by its gravity
export function carriedAt(em, p, now) {
  const age = now - p.t0;
  if (age < 0 || age >= p.life) return null;
  const u = age / p.life, col = colorAt(em.color, u);
  if (col[3] < ALPHA_CLIP) return null;
  const size = p.size * (em.sizeOverLife ? em.sizeOverLife.k * curveAt(em.sizeOverLife.keys, u) : 1);
  if (size <= 0) return null;
  // (its own sway only without a field; with one, the field's push where it was born, by the noise's strength so far)
  const [x, y, z] = placeAt(em, p, u, !p.push);
  const n = p.push ? sumAt(tables(em).noise, u) * p.life : 0, q = p.push || [0, 0, 0];
  return { at: [p.centre[0] + x + q[0] * n, p.centre[1] + y + q[1] * n - 0.5 * (em.gravity || 0) * age * age, p.centre[2] + z + q[2] * n],
    size, color: [col[0], col[1], col[2]] };
}
