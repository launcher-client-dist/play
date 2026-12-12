// The event's snow, its numbers and rules (no three.js: the tests run them); view/snow.js draws it. flakeAt is the
// flakes' shader in plain code (where one flake is at a time, round a player), for the tests.

// the box round the player (game units: x and z across, y up from SNOW.below under the player's feet)
export const SNOW = {
  box: [48, 26, 48], below: 6,
  fall: [1.1, 1.9],        // how fast a flake falls (units a second, by its seed)
  sway: 0.45, swayHz: 0.35, // its side to side swing (units, swings a second)
  wind: [0.25, 0.1],       // the drift along x and z (units a second)
  size: 0.06,              // a flake's side (units): a few pixels at the game's zoom
  px: [1, 5],              // its side on the screen (pixels, kept in this range)
  color: [0.93, 0.96, 1.0],
  night: 0.45,             // the least of the scene's light it takes (still seen at night)
  fade: 2,                 // how fast it comes and goes (a second / fade)
  count: { full: 1400, phone: 520, slow: 360 },
  caveOver: 50,            // the cave count (view/cave.js) over which it is a cave: no snow
};

// how many flakes for this device: a phone or a slow device gets fewer
export function snowBudget({ phone = false, slow = false } = {}, rule = SNOW) {
  return slow ? rule.count.slow : phone ? rule.count.phone : rule.count.full;
}
// whether it falls where the player is now: on (the server's word), not turned off (the Weather option), under the open sky
// (covered: a map cube over the player's head: a roof, a ceiling, a deck) and not in a cave
export function snowFalls({ on = false, weatherOff = false, covered = false, cave = 0 } = {}, rule = SNOW) {
  return !!on && !weatherOff && !covered && !(cave > rule.caveOver);
}
// the share of flakes drawn, eased toward its target (0 or 1) by dt
export function easeShare(share, falls, dt, rule = SNOW) {
  const t = falls ? 1 : 0, step = Math.min(1, Math.max(0, dt)) * rule.fade;
  return share < t ? Math.min(t, share + step) : Math.max(t, share - step);
}

// where flake `seed` ([4] in 0..1) is at time t (s), the player at `at` ({x, y, z}, game axes, y the feet): the shader's
// own sums (view/snow.js), so the tests can check the box round the player and that a flake keeps its place as the
// player walks
export function flakeAt(seed, t, at, rule = SNOW) {
  const [bx, by, bz] = rule.box, TAU = 6.2831;
  const fall = rule.fall[0] + (rule.fall[1] - rule.fall[0]) * seed[3];
  const ph = seed[0] * TAU + seed[2] * 17;
  let x = seed[0] * bx + Math.sin(t * rule.swayHz * TAU + ph) * rule.sway + t * rule.wind[0];
  let z = seed[2] * bz + Math.cos(t * rule.swayHz * 4.9 + ph) * rule.sway * 0.7 + t * rule.wind[1];
  let y = seed[1] * by - t * fall;
  const lo = [at.x - bx / 2, at.y - rule.below, at.z - bz / 2];
  const wrap = (v, l, n) => l + (((v - l) % n) + n) % n;   // (GLSL's mod: never negative)
  return { x: wrap(x, lo[0], bx), y: wrap(y, lo[1], by), z: wrap(z, lo[2], bz) };
}
// whether flake `seed` is drawn while `share` (0..1) of the snow is: the shader's own pick (not by its speed: a half snow
// has slow and fast flakes alike)
export const flakeDrawn = (seed, share) => { const v = seed[3] * 13 + seed[1] * 7; return v - Math.floor(v) < share; };
