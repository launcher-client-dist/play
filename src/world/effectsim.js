// The desktop's particle effects, worked out with no drawing (view/effects.js draws them): from an effect's emitters
// (world/effects.data.js) the particles it gives off (when each is born, where, how long it lives) and where a particle
// is, how big and what colour at a time. The desktop's rules kept here:
// - an emitter gives off its bursts (a count, repeated a number of times an interval apart) and its steady rate for as
//   long as it lasts, once;
// - a particle is born in the emitter's shape laid flat on the ground: on a ring's edge (or inside it), in a donut's
//   tube, in a dome, on the side of an upright cylinder at any height along it;
// - along its life it rises, moves away from the middle and turns round the upright line through the middle by the
//   emitter's speeds, each a curve over the life; its size and colour follow their own curves;
// - a particle with a trail leaves a ribbon behind it, as long as a share of its life; a particle of size 0 shows only
//   its ribbon;
// - a colour's alpha is a clip, not a blend: the square is drawn whole until the alpha is all but gone.
// Axes: x east, y up, z north, cells; times in seconds.

export const ALPHA_CLIP = 0.001;   // (the particle materials' clip)
const STEPS = 24;                  // the samples of a curve's running sum

// a curve's value at t (0..1): straight lines between its keys [[t, v]]
export function curveAt(keys, t) {
  if (!keys || !keys.length) return 0;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (t <= b[0]) return b[0] > a[0] ? a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]) : b[1];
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
  if (!t) { t = { up: sums(em.up), out: sums(em.out), round: sums(em.round) }; made.set(em, t); }
  return t;
}

// a small repeatable random source (an effect's particles are the same for the same seed: the tests)
export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// where a particle is born in the emitter's shape, laid flat, the middle at 0: [x, y, z]
export function bornAt(shape, rand) {
  const a = rand() * 2 * Math.PI, R = shape.radius;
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
  return born.map((t0) => ({ t0, life: em.life[0] + (em.life[1] - em.life[0]) * rand(), at: bornAt(em.shape, rand), seed: rand() }));
}

// where a particle is a share u (0..1) of its life after its birth: [x, y, z] from the effect's middle
export function placeAt(em, p, u) {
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
  const n = em.noise ? em.noise * u * p.life : 0;
  return [x * c - z * s + n * Math.sin(p.seed * 40 + u * 9), y + dy + up, x * s + z * c + n * Math.cos(p.seed * 23 + u * 7)];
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
  if (em.trail) tail = placeAt(em, p, Math.max(0, u - em.trail.life));
  if (size <= 0 && !tail) return null;
  return { at, size, color: [col[0], col[1], col[2]], tail, width: em.trail ? em.trail.width : 0 };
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
