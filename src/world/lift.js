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

// The creatures that hover over their seat (the floating eye and the wisp, the omen and the unstable quartz): the desktop
// lifts their model up and down by a cell, from the seat to a cell over it and back, every ~5 s (its own controller on the
// model, so the name plate stays). -> the lift over the seat at `time` seconds
export const HOVER = new Set([5, 261, 313, 333]);
export const HOVER_SPEED = 1.25, HOVER_RISE = 1;
export const hoverAt = (time) => HOVER_RISE * (0.5 + 0.5 * Math.sin(HOVER_SPEED * time));

// A model with no foot, toe or root bone (a cube, a worm, a floating eye or wisp): the desktop seats its model child the
// same way, whatever its own shape, so its drop is that child's own offset under the prefab's origin (-0.75; a swamp
// tentacle's -0.85), not its lowest point (a wisp's light floats a cell over its child). -> the lowest offset under
// HUNG among the groups within `depth` levels of the root (bones and meshes left out), NaN with none.
// node: {position: {y}, children, isBone, isMesh} (a three.js object or the same shape)
export function childDrop(node, depth = 3) {
  return childNode(node, depth)?.position.y ?? NaN;
}
// that model child itself (the node a hovering creature's own controller moves: world/lift.js hoverAt), null with none
export function childNode(node, depth = 3) {
  let low = null;
  const walk = (n, d) => {
    for (const c of n.children || []) {
      if (c.isBone || c.isMesh) continue;
      const y = c.position?.y;
      if (Number.isFinite(y) && y < HUNG && !(low && low.position.y <= y)) low = c;
      if (d > 1) walk(c, d - 1);
    }
  };
  walk(node, depth);
  return low;
}
