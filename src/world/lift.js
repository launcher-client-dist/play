// How far a drawn model is lifted so its feet stand where the desktop's do (WEB-NPC-HEIGHT). The exported creature and NPC
// models carry a -0.75 offset (their feet hang 0.75 under their origin: the prefab's model child); the desktop seats that child
// on the floor, its feet at the server's y - 0.72. Our group sits STAND (0.8) under the server's y, so a model whose feet hang
// low is lifted until they stand FEET_UP (0.08) above the group's origin. A player model (feet at its origin) is not moved.
// Measured on 24 creature and NPC types: every one hung 0.73-0.76.
export const FEET_UP = 0.08;
export const HUNG = -0.3;   // feet lower than this under the origin = a model that needs the lift
// hung: the lowest foot / toe / root bone (or the box's bottom) at rest, in the group's y; returns the lift (>= 0)
export function liftFor(hung) {
  return Number.isFinite(hung) && hung < HUNG ? FEET_UP - hung : 0;
}
