// How a drawn body moves, turns and plays its run clip each frame, as the desktop draws every body (ours and the others'):
//
// - The glide: the body is drawn GLIDE_RATE x dt of the way from where it is drawn to where it is (ours: the server's
//   position plus the steps on their way; another's: the server's last), at most all of it, every frame.
// - Running: while the drawn body is more than RUN_LAG behind where it is (on the ground's plane), it plays its run clip,
//   else its idle clip. The run clip's pace is the body's Movespeed x RUN_CLIP_PER_SPEED (0.875 at 35), whatever the
//   speed it is drawn at; a change of clip is blended over FADE_S x the clip's pace (0.5 .. 1) x the clip's own share
//   (the run 0.75, the idle 1) of the clip it leaves.
// - Facing while it moves: each frame its turn goes WALK_TURN_RATE x dt of the way (a quaternion's straight blend, the
//   short way round) toward the way it is drawn moving (where it is minus where it is drawn), unless a turn in place
//   is running. So a new direction is taken over about a sixth of a second, never at once.
// - A turn in place (a turn record, pointing, a spell aimed): the facing blends from where it was to the new one in
//   1 / (TURN_RATE x share) seconds, share = the angle / 180 degrees held to 0.5 .. 1 (a quarter turn 0.2 s, a half turn
//   0.1 s). A turn asked for while one runs is not taken.
// - The ground's height under a body (its tile, view/scene.js liftOf) is glided as its position is, so a step onto a
//   higher tile is no jump.
export const GLIDE_RATE = 10;
export const RUN_LAG = 0.035;
export const RUN_CLIP_PER_SPEED = 0.025;   // the run clip's pace per Movespeed point (0.1 x 0.25)
export const FADE_S = 0.1;                 // a clip change's blend at pace 1 and share 1, in seconds
export const FADE_SHARE = { run: 0.75, walk: 0.75, idle: 1 };
export const WALK_TURN_RATE = 15;
export const TURN_RATE = 10;
export const DEFAULT_MOVE_SPEED = 35;      // (a body whose Movespeed the page does not know: a player's base)

// the glide's share of the way this frame
export const glideK = (dt) => Math.min(1, Math.max(0, GLIDE_RATE * dt));

// a yaw (radians, about the up axis) as the quaternion (w, y) the desktop blends
const quat = (a) => [Math.cos(a / 2), Math.sin(a / 2)];
const yawOfQuat = (w, y) => 2 * Math.atan2(y, w);
const wrap = (a) => { a = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a === -Math.PI ? Math.PI : a; };

// the yaw t of the way from `a` to `b` by a quaternion's straight blend (normalised), the short way round
export function blendYaw(a, b, t) {
  t = Math.min(1, Math.max(0, t));
  const [w0, y0] = quat(a);
  let [w1, y1] = quat(b);
  if (w0 * w1 + y0 * y1 < 0) { w1 = -w1; y1 = -y1; }
  return wrap(yawOfQuat(w0 + (w1 - w0) * t, y0 + (y1 - y0) * t));
}

// the angle between two yaws, in degrees (0 .. 180)
export const yawGap = (a, b) => (Math.abs(wrap(b - a)) * 180) / Math.PI;

// A turn in place: {from, to, t, share}; null when none runs.
export function startTurn(cur, want) {
  return { from: cur, to: want, t: 0, share: Math.min(1, Math.max(0.5, yawGap(cur, want) / 180)) };
}
// one frame of it -> [yaw, the turn (null: over)]. The frame that finds it past its end draws the end and ends it.
export function stepTurn(turn, dt) {
  if (turn.t > 1) return [turn.to, null];
  const yaw = blendYaw(turn.from, turn.to, turn.t);
  turn.t += dt * TURN_RATE * turn.share;
  return [yaw, turn];
}

// the walking turn's one frame: from yaw `cur` toward yaw `want`
export const walkTurn = (cur, want, dt) => blendYaw(cur, want, WALK_TURN_RATE * dt);

// how far behind the drawn body is, on the ground's plane
export const lagOf = (shown, target) => Math.hypot(target.x - shown.x, target.z - shown.z);

// the run clip's pace for a Movespeed
export const runPace = (moveSpeed) => (moveSpeed > 0 ? moveSpeed : DEFAULT_MOVE_SPEED) * RUN_CLIP_PER_SPEED;

// a clip change's blend, in seconds: the clip's pace held to 0.5 .. 3 (then to 0 .. 1), times the clip's share (held to
// 0 .. 1), times FADE_S, as a share of the length of the clip it leaves (`fromLength` s; the desktop's blend is given in
// the clip's own time)
export function fadeSeconds(pace, clip, fromLength = 1) {
  const p = Math.min(1, Math.max(0, Math.min(3, Math.max(0.5, pace))));
  return FADE_S * Math.min(1, Math.max(0, p * (FADE_SHARE[clip] ?? 1))) * fromLength;
}
