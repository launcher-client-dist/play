// A cart drawn behind its mount (pure: view/carts.js applies it, the tests read it). The cart trails its hitch, a point
// behind the mount: each frame its axle moves along the line to the hitch so the shafts' front end rests on it, the way a
// towed trailer follows (a simple trailing follow, not the desktop's cart physics: no wheel slip, no collisions, no
// terrain tilt but the shafts' rise to the hitch). Positions in game axes (x east, z north, y up), the cart's own frame
// +x forward (its shafts), y up.

// the hitch behind a mount: hitch [back x, up y, side z] in the rider's frame (x forward), from the rider at `pos` facing
// [fx, fz]
export const hitchAt = (pos, facing, hitch) => ({
  x: pos.x + facing[0] * hitch[0] - facing[1] * hitch[2],
  y: pos.y + hitch[1],
  z: pos.z + facing[1] * hitch[0] + facing[0] * hitch[2],
});

// The axle's next place: `axle` the last one (null: the first sight, set straight behind the hitch along `facing`), `reach`
// the shafts' length on the ground (tip x - hub x). -> {x, z, dir: [dx, dz] the cart's forward (unit)}
export function trail(axle, hitch, facing, reach) {
  let dx, dz;
  if (axle) { dx = hitch.x - axle.x; dz = hitch.z - axle.z; }
  const l = axle ? Math.hypot(dx, dz) : 0;
  if (!axle || l < 1e-4) { dx = facing[0]; dz = facing[1]; }
  else { dx /= l; dz /= l; }
  return { x: hitch.x - dx * reach, z: hitch.z - dz * reach, dir: [dx, dz] };
}

// the shafts' rise: the angle (radians, up positive) that lifts the shafts' front end from where it rests on a level cart
// (tip y over the hub) to the hitch's height (rise over the axle's own height)
export const shaftPitch = (hub, tip, hitchRise) => Math.atan2(hitchRise - (tip[1] - hub[1]), tip[0] - hub[0]);

// the cart's box as eight corners in its own frame, around the hub: box [back x, front x, half width, height] (the client's
// cart definitions), from the ground under the wheels (hub y - radius) up
export function boxCorners(hub, box, radius) {
  const [x0, x1, hw, h] = box, y0 = hub[1] - radius, out = [];
  for (const x of [hub[0] + x0, hub[0] + x1]) for (const y of [y0, y0 + h]) for (const z of [-hw, hw]) out.push([x, y, z]);
  return out;
}
// a screen point inside the rectangle that holds the projected corners ({x, y} each)
export function inRect(pts, x, y) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  return x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

// the desktop's right-click on a cart: pressed and let go within 0.35 s (longer is the camera's turn)
export const CLICK_MS = 350;
export const quickClick = (downAt, upAt) => downAt != null && upAt - downAt <= CLICK_MS;

// a cart type the page knows nothing of (none in the assets' carts file): the hand cart's numbers, so a new type is still
// drawn (a stand-in box) and clickable
export const STAND_IN = { hub: [0.1055, 0.0975, 0], tip: [2.398, -0.4015, 0], box: [-0.6035, 1.5696, 0.5, 1.909], turn: 0, radius: 0.6045 };
