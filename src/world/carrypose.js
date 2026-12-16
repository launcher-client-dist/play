// The carry pose's maths, as the desktop draws a player holding a present in both hands (pure: the scene applies it, the
// tests read it). From the middle of the two shoulders, in the carrier's own frame (x forward, y up, z to its left): both
// hands on the box's sides a little ahead of the chest and well below the shoulders (inside an arm's reach), the elbows
// down, back and out, the box in front at the belly, turned with the carrier. Places are in the carrier's group space
// (the models' axes), metres.
// A carrier of another size (the Christmas Plea, body 173: its shoulders 0.40 m over its feet, a player's 1.10; its arm
// 0.150 m, a player's 0.396): the same pose measured on its own body, as the desktop does. Its arm (shoulder to elbow to
// wrist: no clip changes the bones' lengths) against a player's gives k = arm / armRef (at most 1: every player body is posed
// as before); the heights under the shoulders (the hands', the box's base) are k of a player's, the box is drawn at
// max(k, minSize) of its size (a present still big enough to see), the distances ahead stay (a short body is as deep as a
// player's: the Plea's belly reaches 0.23 m ahead of its shoulders). And the box's base never goes under the carrier's feet
// (its lowest foot bone, plus floorGap): the hands rise with it.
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
  armRef: 0.38,     // a carrier whose arm is shorter than this is posed on its own body (a player's arm: 0.396)
  minSize: 0.6,     // ... its box never drawn smaller than this of a player's
  floorGap: 0.02,   // the box's base at least this far over the carrier's lowest foot bone
};

// the body's factors from its arm's length (metres; unknown: a player's) -> {k: the heights', size: the box's}
export function carryBody(arm, k = CARRY) {
  const f = arm > 0 && k.armRef > 0 && arm < k.armRef ? arm / k.armRef : 1;
  return { k: f, size: Math.min(1, Math.max(f, k.minSize)) };
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// shoulders: the two upper arms' places [x, y, z] (left, right); forward: the carrier's forward [x, z] in the group; body:
// carryBody's factors (none: a player's); feet: the lowest foot bone's height in the group (none: not kept) ->
// {hands: {L, R}, poles: {L, R}, base: the box's base middle, half: the hands' distance from the middle, size: the box's
// size factor, yaw: the box's turn about the vertical (radians: its own x onto the carrier's forward)}
export function carryPose(left, right, forward = [1, 0], k = CARRY, body = null, feet = null) {
  const b = body || { k: 1, size: 1 };
  const mid = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2];
  const half = (k.across * b.size) / 2 + k.grip;
  const at = (x, y, z) => add(mid, riderFrame([x, y, z], forward));
  const base = at(k.boxFwd, -k.boxBase * b.k, 0);
  const lift = Number.isFinite(feet) ? Math.max(0, feet + k.floorGap - base[1]) : 0;   // (never under the feet: the hands rise with it)
  base[1] += lift;
  const hand = (side) => { const h = at(k.handFwd, -k.handDown * b.k, side * half); h[1] += lift; return h; };
  return {
    hands: { L: hand(1), R: hand(-1) },
    poles: { L: riderFrame([-0.4, -1, 0.6], forward), R: riderFrame([-0.4, -1, -0.6], forward) },
    base,
    half,
    size: b.size,
    yaw: Math.atan2(-forward[1], forward[0]),
  };
}
