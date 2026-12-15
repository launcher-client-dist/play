// The carry pose's maths, as the desktop draws a player holding a present in both hands (pure: the scene applies it, the
// tests read it). From the middle of the two shoulders, in the carrier's own frame (x forward, y up, z to its left): both
// hands on the box's sides a little ahead of the chest and well below the shoulders (inside an arm's reach), the elbows
// down, back and out, the box in front at the belly, turned with the carrier. Places are in the carrier's group space
// (the models' axes), metres.
import { riderFrame } from "./mountpose.js";

export const CARRY = {
  handFwd: 0.22,    // the hands this far ahead of the shoulders
  handDown: 0.32,   // ... and this far below them
  boxFwd: 0.28,     // the box's middle this far ahead
  boxBase: 0.58,    // its base this far below the shoulders (higher, it hid the face from the front)
  across: 0.40,     // the box's width across the carrier
  depth: 0.45,      // its depth, ahead
  height: 0.36,     // its height (the bow on top of it)
  grip: 0.015,      // the hands this far out of its sides
  reach: 0.4,       // an arm's reach, shoulder to wrist
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// shoulders: the two upper arms' places [x, y, z] (left, right); forward: the carrier's forward [x, z] in the group ->
// {hands: {L, R}, poles: {L, R}, base: the box's base middle, half: the hands' distance from the middle, yaw: the box's
// turn about the vertical (radians: its own x onto the carrier's forward)}
export function carryPose(left, right, forward = [1, 0], k = CARRY) {
  const mid = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2];
  const half = k.across / 2 + k.grip;
  const at = (x, y, z) => add(mid, riderFrame([x, y, z], forward));
  return {
    hands: { L: at(k.handFwd, -k.handDown, half), R: at(k.handFwd, -k.handDown, -half) },
    poles: { L: riderFrame([-0.4, -1, 0.6], forward), R: riderFrame([-0.4, -1, -0.6], forward) },
    base: at(k.boxFwd, -k.boxBase, 0),
    half,
    yaw: Math.atan2(-forward[1], forward[0]),
  };
}
