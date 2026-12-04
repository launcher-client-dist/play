// The desktop's light by the game's hour, as its own lighting step sets it, for the page's scene: the sun's direction,
// the ambient and sun colours (day, night, cave), the shadow's strength, the torches' on/off rule. Pure: numbers only,
// no three.js (the tests). The numbers come from the assets site's render file ("render": <V>/render.json); without it
// the page keeps its noon look.
//
// The desktop, every frame: v = |hour - 12| / 12 (hour = hours + minutes / 60); the curve (an AnimationCurve) at v
// gives s = clamp01(curve(v)), the sun's turn: Euler(130 + 15 s, 110 - 60 s, 0) (06:00-18:00: the noon angle); the
// night share n = clamp01(curve(v) + rain - 0.25); the colours lerp(day, night, n), the ambient three (sky, equator,
// ground) lerped on toward the cave's by the cave share, which moves toward the cave count / 100 (view/cave.js) by
// clamp01(dt x speed); the shadow's strength 0.8 + 0.2 x the share. A torch's light and flame are on before 05:00,
// after 18:00, at a cave count over 50, or in heavy rain.

export const TICKS_PER_HOUR = 150000;   // (a game hour is 150 s: the server's clock)
export const NIGHT_OFFSET = 0.25;       // the night share's offset (the desktop's: night colours at 75% at midnight)

// the game's hour (fractional, whole minutes as the desktop counts them) from the clock's ticks; null before a clock
export function hourOf(ticks) {
  if (ticks == null || !Number.isFinite(ticks)) return null;
  const day = 24 * TICKS_PER_HOUR, t = ((ticks % day) + day) % day;
  const h = Math.floor(t / TICKS_PER_HOUR), m = Math.floor((t % TICKS_PER_HOUR) / 2500);
  return h + m / 60;
}

// Unity's AnimationCurve between its keys ([time, value, inSlope, outSlope]): cubic Hermite, clamped outside
export function curveAt(keys, t) {
  if (!keys || !keys.length) return 0;
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, v0, , o0] = keys[i], [t1, v1, i1] = keys[i + 1];
  const dt = t1 - t0, u = (t - t0) / dt, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * o0 * dt + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * i1 * dt;
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// s (the sun's turn) and n (the night share) at an hour
export function dayShare(light, hour, rain = 0) {
  if (hour == null) return { s: 0, n: 0 };
  const c = curveAt(light.curve, Math.abs(hour - 12) / 12);
  return { s: clamp01(c), n: clamp01(c + rain - NIGHT_OFFSET) };
}

// The way the sun's light goes (unit, game axes: x east, y up, z north), from Unity's Euler angles (degrees, applied Z,
// X, Y) turning its forward (0, 0, 1)
export function sunTravel(ex, ey) {
  const x = (ex * Math.PI) / 180, y = (ey * Math.PI) / 180;
  const fy = -Math.sin(x), fz = Math.cos(x);   // (0, 0, 1) turned about x
  return [fz * Math.sin(y), fy, fz * Math.cos(y)];
}

// the sun's Euler angles at s
export function sunEuler(light, s) {
  const b = light.sun.base, p = light.sun.perS;
  return [b[0] + p[0] * s, b[1] + p[1] * s];
}

const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// The colours' target ([sky, equator, ground, sun, clouds, water], each [r, g, b(, a)]) and the shadow strength at an
// hour, in a cave or not (cave: 0..1, the cave count / 100: view/cave.js): the ambient colours and the shadow's
// strength lerped toward the cave's by it
export function lightTarget(light, hour, cave = 0, rain = 0) {
  const { s, n } = dayShare(light, hour, rain);
  const out = light.day.map((d, i) => {
    const o = lerp3(d, light.night[i], n);
    // (only the three ambient colours go toward the cave's; the sun, the clouds and the water keep the hour's: the
    // ceiling's own shadow darkens what is under it)
    return cave > 0 && i < 3 && light.cave[i] ? lerp3(o, light.cave[i], Math.min(1, cave)) : o;
  });
  const c = Math.min(1, Math.max(0, cave));
  const shadow = light.shadow.outdoor + (light.shadow.cave - light.shadow.outdoor) * c;
  return { colors: out, shadow, s, n, euler: sunEuler(light, s) };
}

// the colours eased toward their target as the desktop does: by clamp01(dt x speed) a frame
export function easeColors(cur, target, dt, speed) {
  if (!cur) return target.map((c) => [...c]);
  const k = clamp01(dt * speed);
  return cur.map((c, i) => c.map((v, j) => v + ((target[i][j] ?? v) - v) * k));
}

// The cave share (0..1) eased toward its target (the cave count / 100) as the desktop does: by clamp01(dt x speed) a
// frame, in time (the same pace at 30 and 120 frames a second); the light is then taken straight from the share
export function easeShare(cur, target, dt, speed) {
  const next = cur + (target - cur) * clamp01(dt * speed);
  return Math.abs(target - next) < 0.001 ? target : next;
}

// The page's colour for a desktop colour: its fraction of the noon value, per channel, to PAGE_GAMMA, fitted on the
// desktop's own pictures in the dark with no carried light (00:00 and a cave, the same floor patch, the same camera):
// at 2.0 the page's night was darker than the desktop's (a roofless tower floor 0.74 of the desktop's, open ground in a
// tower's shade 0.70, open ground in the moonlight 0.95); at 1.6 they are 1.01, 0.96 and 1.03, and the cave stays
// darker than the desktop's (its floor is all but black on both); noon is not touched (a fraction of 1)
export const PAGE_GAMMA = 1.6;
export function pageScale(now, noon) {
  return now.slice(0, 3).map((v, i) => (noon[i] > 1e-6 ? Math.pow(Math.max(0, v) / noon[i], PAGE_GAMMA) : 0));
}

// Is a torch's light and flame on? hour: the game's (null: no clock yet, as at noon); cave: under a cover (the
// desktop's count over 50); rain: 0..1 (the page has no weather: 0)
export function torchOn(rule, hour, cave, rain = 0) {
  const h = hour == null ? 12 : Math.floor(hour);
  return h < rule.before || h > rule.after || !!cave || rain > rule.rain;
}
