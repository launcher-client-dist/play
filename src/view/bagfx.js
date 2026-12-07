// A loot bag's sparkles, as the desktop's: small squares that pop up round the bag and fade, all the time, by day and in
// the dark alike (they take no light: in a dark cave they are what shows where the bag lies). Each of the three bag sizes
// has its own amount. A bag that holds an item of a rarity also gets that rarity's colour as an outline. No DOM, no WebGL.

// item type -> rate (sparks a second), size (a spark's side at its birth, in cells), radii (the box they are born in,
// across, up, deep)
export const BAG_FX = {
  36: { rate: 3, size: 0.08, radii: [0.3125, 0.3125, 0.1875] },
  37: { rate: 6, size: 0.08, radii: [0.4, 0.4, 0.25] },
  38: { rate: 15, size: 0.1, radii: [0.5, 0.5, 0.3] },
};
export const SPARK_LIFE = 0.3;      // seconds
export const SPARK_PUSH = 3.0;      // cells a second away from the middle at birth, easing to 0 at the end
export const SPARK_RISE = 0.5;      // cells a second upward
export const sparksOf = (itemType) => BAG_FX[itemType] || null;
export const maxSparks = (cfg) => Math.ceil(cfg.rate * SPARK_LIFE) + 3;

const lerp = (a, b, k) => a + (b - a) * k;
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const WHITE = [1, 1, 1], YELLOW = [1, 0.902, 0.353], ORANGE = [0.941, 0.412, 0.137];
const YELLOW_AT = 0.247, FADE_FROM = 0.62;
// a spark's colour and opacity at t (0 birth .. 1 end): white, yellow a quarter in, orange at the end; whole until 0.62
export function sparkColor(t) {
  const k = Math.min(1, Math.max(0, t));
  const rgb = k < YELLOW_AT ? mix(WHITE, YELLOW, k / YELLOW_AT) : mix(YELLOW, ORANGE, (k - YELLOW_AT) / (1 - YELLOW_AT));
  return [...rgb, k <= FADE_FROM ? 1 : 1 - (k - FADE_FROM) / (1 - FADE_FROM)];
}
// its size at t, as a part of its size at birth: full, under a half for most of its life, nearly nothing at the end
const SIZE_KEYS = [[0, 1], [0.23, 0.43], [0.51, 0.45], [0.8, 0.43], [1, 0.08]];
export function sparkSize(t) {
  const k = Math.min(1, Math.max(0, t));
  for (let i = 1; i < SIZE_KEYS.length; i++) {
    const [t0, v0] = SIZE_KEYS[i - 1], [t1, v1] = SIZE_KEYS[i];
    if (k <= t1) return lerp(v0, v1, (k - t0) / (t1 - t0));
  }
  return SIZE_KEYS.at(-1)[1];
}
// how far a spark has gone from its birth place along its push after `age` seconds (the push eases from full to 0)
export const pushGone = (age) => { const a = Math.min(age, SPARK_LIFE); return SPARK_PUSH * (a - (a * a) / (2 * SPARK_LIFE)); };

// One bag's sparks. rand: () -> [0, 1). step(dt) ages them and bears new ones; list(): [{x, y, z, t}] round the bag's
// middle (x across, y up, z deep), t its life's part gone.
export class Sparks {
  constructor(cfg, rand = Math.random) { this.cfg = cfg; this.rand = rand; this.live = []; this.owed = 0; }
  step(dt) {
    const { cfg, rand } = this;
    for (const p of this.live) p.age += dt;
    this.live = this.live.filter((p) => p.age < SPARK_LIFE);
    this.owed += cfg.rate * Math.min(dt, 0.25);
    while (this.owed >= 1 && this.live.length < maxSparks(cfg)) {
      this.owed -= 1;
      // a point inside the ball, squeezed to the box; pushed away from the middle
      let x, y, z, d;
      do { x = rand() * 2 - 1; y = rand() * 2 - 1; z = rand() * 2 - 1; d = Math.hypot(x, y, z); } while (d > 1 || d < 1e-3);
      this.live.push({ x0: x * cfg.radii[0], y0: y * cfg.radii[1], z0: z * cfg.radii[2], dx: x / d, dy: y / d, dz: z / d, age: rand() * Math.min(dt, SPARK_LIFE / 2) });
    }
    if (this.owed > 2) this.owed = 2;
  }
  list() {
    return this.live.map((p) => {
      const g = pushGone(p.age);
      return { x: p.x0 + p.dx * g, y: p.y0 + p.dy * g + SPARK_RISE * p.age, z: p.z0 + p.dz * g, t: p.age / SPARK_LIFE };
    });
  }
}

// the outline's colour of a bag that holds an item of a rarity (1 uncommon .. 4 legendary), or null
export const RARITY_GLOW = [null, "#4DB862", "#58A5EF", "#C64AA9", "#F3C20D"];
export const bagGlow = (rarity) => RARITY_GLOW[Math.max(0, Math.min(4, rarity | 0))] || null;
