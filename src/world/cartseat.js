// A rider seated in its cart, as the desktop seats it (pure: view/riding.js applies it, the tests read it). A cart type with
// a bench (the assets' carts file `seat`, in the cart's own frame: metres, +x forward, +y up, +z to the cart's left) and a
// mount that seats its rider there (its definition's riderInCart: the Reindeer Rat before Santa's sleigh) put the rider's
// own body on the bench, facing the cart's way, while the mount walks on riderless. Anything else (no seat, the cart
// parked or not drawn, another mount) leaves the rider in the saddle.
//   seat.hip: where the rider's hip bone goes; seat.yaw: the way the rider faces, degrees about +y from +x (the game's
//   turn: +90 faces -z); seat.feet: the left, then the right sole on the footwell floor (the ankle stands 0.07 over it);
//   seat.hands: the left, then the right hand (the lap, the reins).

export const ANKLE_OVER_SOLE = 0.07;   // the ankle over the sole point
export const KNEE_OUT = 0.15;          // the knees bend toward the seat's forward and this much outward

// whether the rider of `mount` (its definition) sits in the cart it shows: cart {cartType, flags} (parked: flag 4), seat:
// that cart type's seat (null: none), shown: the cart drawn this frame
export const seatedInCart = (mount, cart, seat, shown) => !!(mount?.riderInCart && cart && !(cart.flags & 4) && seat?.hip && shown);

// the seat's targets in the cart's frame: the hip, the forward and up directions, each ankle and hand, each knee's pole
export function seatTargets(seat) {
  const a = ((seat.yaw || 0) * Math.PI) / 180;
  const forward = [Math.cos(a), 0, -Math.sin(a)];
  const left = [Math.sin(a), 0, Math.cos(a)];   // (the forward turned a quarter toward +z: the rider's left)
  const ankle = (p) => [p[0], p[1] + ANKLE_OVER_SOLE, p[2]];
  const pole = (s) => [forward[0] + s * KNEE_OUT * left[0], 0, forward[2] + s * KNEE_OUT * left[2]];
  return {
    hip: seat.hip.slice(), forward, up: [0, 1, 0], left,
    ankles: { L: ankle(seat.feet[0]), R: ankle(seat.feet[1]) },
    hands: seat.hands ? { L: seat.hands[0].slice(), R: seat.hands[1].slice() } : null,
    knees: { L: pole(1), R: pole(-1) },
  };
}

// the rider's turn (radians about y, in its group) that makes its model, facing riderRest [x, z] at rest, face way [x, z]
// (both in the group's axes): the scene turns a model by y as three.js does
export const turnToward = (riderRest, way) => Math.atan2(riderRest[1], riderRest[0]) - Math.atan2(way[1], way[0]);

// ---- the glide between the saddle and a cart's seat, as the desktop moves its rider: 0.45 s, eased in and out, the hip point
// hopping 0.35 m at the middle, the body's turn eased the short way round. A ride made with its seat already there (within
// MADE_FRAMES of its making: an outfit change, entering the world, a rider coming into view) is seated at once.
export const GLIDE_S = 0.45, HOP = 0.35, MADE_FRAMES = 30;
// the glide's weight after t seconds (0 .. 1, smoothstep)
export const glideWeight = (t) => { const u = Math.min(1, Math.max(0, t / GLIDE_S)); return u * u * (3 - 2 * u); };
// the hip point at weight w from p to q, raised by the hop
export const glidePoint = (p, q, w) => [p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w + HOP * 4 * w * (1 - w), p[2] + (q[2] - p[2]) * w];
// a turn (radians) at weight w from a to b, the short way round
export function turnLerp(a, b, w) {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return a + d * w;
}
