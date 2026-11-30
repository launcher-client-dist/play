// Which way a character is drawn, as the desktop client draws it (measured side by side in the sandbox, WEB-MOVEMENT
// 2026-11-28): it faces the way it walks, at once (holding right faces right, letting go and holding left faces left
// the same moment), keeps that facing when it stops, and a turn record (pointing) faces it where it points.
//
// The page turns the actor's group (the prefab's model transform, whose own yaw the exporter left at zero, as the game
// turns that node). Measured on the models themselves (their feet to their toes, e2e/facing_measure.mjs, WEB-FACING
// 2026-11-28): at a yaw of 0 a model faces east (+x), and a yaw of 90 deg turns it to the south: a model at yaw y faces
// (cos y, -sin y). So walking toward (dx, dz) is the yaw atan2(-dz, dx).
// (WEB-MOVEMENT's rule, atan2(dz, dx) - pi, came from reading pictures of a held yaw: the two side views were read the
// wrong way round. North and south were right, east and west reversed, the diagonals 90 deg off.)

// Each model faces its own way at a yaw of 0 (its rest forward, from its own bones: restForward): the player models face
// east, an NPC like the Wounded Soldier north. The yaw turns a model clockwise seen from above (yaw 90 deg: east -> south).
export const DEFAULT_REST = [1, 0];   // (a player model with no bones to measure: the player models' own)
// A model that is not a player's and has nothing to read faces north at rest: all 300 non-player models that can be read
// (feet, front thighs, arms, head) do, to within a few degrees (the prefabs' own art faces the game's +z; only the
// player outfits the exporter turned east). So a rigless blob, a chest or an obelisk is drawn the way the 300 are.
export const NPC_REST = [0, 1];
export function modelRest(bones, player) { return restForward(bones) || (player ? DEFAULT_REST : NPC_REST); }

// the model's yaw (radians, the actor group's rotation.y) that faces the direction (dx, dz) (game axes: x east, z north),
// for a model whose rest forward is `rest`
export function yawFor(dx, dz, rest = DEFAULT_REST) {
  return wrap(Math.atan2(rest[1], rest[0]) - Math.atan2(dz, dx));
}

// the direction (dx, dz) a model's yaw faces (the inverse of yawFor)
export function facingOf(yaw, rest = DEFAULT_REST) {
  const a = Math.atan2(rest[1], rest[0]) - yaw;
  return [Math.cos(a), Math.sin(a)];
}

// A model's forward from its bones' positions (game axes), each way a rig allows (forwardsOf), the first one restForward
// takes: a four-legged rig's front thighs ahead of its hind thighs (its body's axis); a two-legged one's left-to-right
// thigh line turned a quarter (its hips face square ahead, where splayed or striding feet do not); its feet to its toes;
// its head ahead of its tail, pelvis or spine. null when it has none of them. bones: {name: [x, y, z]} (names as the
// loader keeps them: dots dropped). Read once at load (the model unturned: its rest forward), and by the tests on a drawn
// model.
export function forwardsOf(bones) {
  const get = (n) => bones[n] || bones[n.replace(/\./g, "")];
  const unit = (x, z) => { const l = Math.hypot(x, z); return l > 1e-6 ? [x / l, z / l] : null; };
  const out = {};
  const pairs = (a, b) => {
    let fx = 0, fz = 0, k = 0;
    for (const side of ["L", "R"]) {
      const p = get(`${a}.${side}`), q = get(`${b}.${side}`);
      if (p && q) { fx += q[0] - p[0]; fz += q[2] - p[2]; k++; }
    }
    return k ? unit(fx, fz) : null;
  };
  out.quadruped = pairs("DEF-thigh", "DEF-front_thigh");
  const l = get("DEF-thigh.L"), r = get("DEF-thigh.R");
  // (the character's left minus its right, turned clockwise a quarter: facing north, its left is west)
  if (l && r && !out.quadruped) out.hips = unit(l[2] - r[2], -(l[0] - r[0]));
  out.toes = pairs("DEF-foot", "DEF-toe");
  // arms (a rig with no legs: the Boletus family): the same quarter turn of its shoulder line
  const al = get("DEF-upper_arm.L") || get("DEF-arm01.L"), ar = get("DEF-upper_arm.R") || get("DEF-arm01.R");
  if (al && ar) out.arms = unit(al[2] - ar[2], -(al[0] - ar[0]));
  const names = Object.keys(bones), find = (re) => names.find((n) => re.test(n.toLowerCase()));
  const head = find(/head/), back = find(/pelvis|hips/) || find(/^def-spine$|spine$/) || find(/^root$/) || find(/tail/);   // (a tail last: a curled one ends ahead of the head)
  if (head && back) out.head = unit(bones[head][0] - bones[back][0], bones[head][2] - bones[back][2]);
  return out;
}
// the first reading (forwardRaw), and the rest forward: that reading snapped to the nearest of the four axes (a prefab's
// art faces an axis: the players east, the NPCs and beasts measured north; a crouched or splayed stance reads up to
// ~20 deg off it, e.g. the Goblin's)
export function forwardRaw(bones) {
  const f = forwardsOf(bones);
  return f.quadruped || f.hips || f.toes || f.arms || f.head || null;
}
export function restForward(bones) {
  const f = forwardRaw(bones);
  if (!f) return null;
  const a = Math.round(Math.atan2(f[1], f[0]) / (Math.PI / 2)) * (Math.PI / 2);
  return [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
}

// The keys' walking direction in game axes: forward f (up minus down) and right r (right minus left), the camera's yaw
// in degrees (Q/E turn it; at 0 the camera looks north, so up walks north)
export function keyDirection(f, r, cameraYawDeg) {
  const y = (cameraYawDeg * Math.PI) / 180;
  return [f * Math.sin(y) + r * Math.cos(y), f * Math.cos(y) - r * Math.sin(y)];
}

// an angle in (-pi, pi]
export function wrap(a) {
  a = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return a === -Math.PI ? Math.PI : a;
}

// from yaw `cur` toward `want` by the shortest way, at most `maxStep` radians (a turn of TURN_RATE radians a second: the
// desktop's turn is over within the first frames of a walk (its picture 0.3 s after the keys flip: fully turned); a
// reversal is drawn in a few frames here, never as a one-frame flip)
export const TURN_RATE = 8 * Math.PI;   // 1440 degrees a second: 180 in an eighth of a second
export function turnToward(cur, want, maxStep) {
  const d = wrap(want - cur);
  return Math.abs(d) <= maxStep ? want : wrap(cur + Math.sign(d) * maxStep);
}

// The way a drawn character should face this frame: walking (its drawn position moved at least MIN_SPEED cells a second),
// the way it moved; our own character, the way the player walks it (its input, so a step into a wall still turns it);
// otherwise the facing it has. -> [dx, dz] or null (keep)
export const MIN_SPEED = 0.6;
export function wantedFacing({ own = false, input = null, moved = null, dt = 0 }) {
  if (own && input && (input[0] || input[1])) return input;
  if (moved && dt > 0 && Math.hypot(moved[0], moved[1]) / dt >= MIN_SPEED) return moved;
  return null;
}

// The speed the walk clip follows: an average of the step's own speed, by TIME (0.8 per frame at 60 fps, as it was by
// frame: on a slow screen, a few frames a second, the per-frame average kept "walk" up for most of a second after a stop)
export function smoothSpeed(speed, v, dt) { return speed + (v - speed) * (1 - Math.exp(-dt * 13.4)); }
