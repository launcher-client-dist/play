// The mounts the game has, as the desktop draws them (its mount definitions): the creature a mount is, how it walks, where
// the rider sits and how the rider's legs rest. The id is the server's (MountState's mount id); a mount id not listed here
// is drawn as nothing (the rider on foot), as the desktop does with a mount it has no definition for.
//   actorType: the creature's model (the actors' files); child / scale: its model node, set to that local scale
//   moveScale: its walk clip's pace per point of Movespeed (the game's rule for any actor is 0.025)
//   seat: bone (the mount's bone the rider sits on), point (a point in that bone's own frame: the back's top), hips (the
//     rider's hips over that point, metres, in the rider's own frame: x forward, y up, z to the side)
//   legs: each leg bone's seated rotation, degrees, applied on its rest rotation in the order z, x, y
//   hands: where each free hand reaches (metres from the seat point, in the rider's frame: x forward, y up, z to its left), the
//     arm bending its elbow toward pole (the left arm's; the right arm's is its mirror, z negated); a hand that holds something,
//     or a body playing anything but its idle, keeps its own pose
//   hitch: where a cart's shafts meet the mount (metres, in the rider's frame: x forward, y up from the ground, z to the
//     side); a mount without one: the carts' default
//   names: [English, Portuguese]
export const MOUNTS = {
  1: {
    key: "rat_shipper", names: ["Rat Shipper", "Rato Carregador"], actorType: 123, child: "rat", scale: null, moveScale: 0.025,
    seat: { bone: "DEF-spine.006", point: [-0.000002, 0.000363, -0.003761], hips: [0, 0.11, -0.028] },
    hands: { L: [0.235, 0.1425, 0.142], R: [0.235, 0.1425, -0.198], pole: [-1, 0.3, 0.5] },
    legs: {
      "DEF-thigh.L": [-29.6, 10.1, 25.2], "DEF-thigh.R": [-29.6, -10.1, -25.2],
      "DEF-shin.L": [37.1, 0, -0.6], "DEF-shin.R": [37.1, 0, 0.6], "DEF-foot.L": [-2, 0, 0], "DEF-foot.R": [-2, 0, 0],
    },
  },
  2: {
    key: "wolf", names: ["Wolf", "Lobo"], actorType: 224, child: "pivot", scale: 1.3, moveScale: 0.025,
    seat: { bone: "DEF-spine.006", point: [0, 0.000051, 0.001276], hips: [0, 0.11, 0] },
    hands: { L: [0.25, 0.1, 0.1], R: [0.25, 0.1, -0.1], pole: [-1, 0.3, 0.5] },
    legs: {
      "DEF-thigh.L": [-29.6, 10.1, 23.5], "DEF-thigh.R": [-29.6, -10.1, -23.5],
      "DEF-shin.L": [37.1, 0, -0.6], "DEF-shin.R": [37.1, 0, 0.6], "DEF-foot.L": [-2, 0, 0], "DEF-foot.R": [-2, 0, 0],
    },
  },
  3: {
    key: "bear", names: ["Bear", "Urso"], actorType: 222, child: "pivot", scale: null, moveScale: 0.02, hitch: [-0.1, 0.75, 0],
    // its iron tow chains (behind a cart the carts file gives `chains` to: the Rail Handcar, the Minecart) hang from here, in
    // its own frame (x forward, y up, z to its left; the right side mirrored): the fortified saddle's trace ring, under the flap
    chains: { anchor: [-0.091, 1.05, 0.383] },
    seat: { bone: "DEF-spine.002", point: [0, -0.000263, -0.00502], hips: [0, 0.11, 0] },
    hands: { L: [0.28, 0.06, 0.18], R: [0.28, 0.06, -0.18], pole: [-1, 0.3, 0.5] },
    legs: {
      "DEF-thigh.L": [-29.6, 10.1, 36.2], "DEF-thigh.R": [-29.6, -10.1, -36.2],
      "DEF-shin.L": [37.1, 0, -0.6], "DEF-shin.R": [37.1, 0, 0.6], "DEF-foot.L": [-2, 0, 0], "DEF-foot.R": [-2, 0, 0],
    },
  },
  4: {
    // the Reindeer Rat: the Rat Shipper's body and walk in its own look (creature 402 on the rat's body; drawn when the
    // actors' files carry that look, else as nothing)
    // (riderInCart: behind a cart with a seat, Santa's sleigh, its rider sits on the cart's bench and it walks riderless:
    // world/cartseat.js)
    key: "reindeer_rat", names: ["Reindeer Rat", "Rato-Rena"], actorType: 402, body: 123, child: "rat", scale: null, moveScale: 0.025, hitch: [-1.05, 0.75, 0],
    riderInCart: true,
    // its candy ropes (behind a cart the carts file gives `ropes` hooks to: Santa's sleigh), in its own frame (x forward,
    // y up from its feet, z to its left; the right side mirrored): tied at the collar's side (anchor), laid along its flank
    // to a guide behind its haunch, then free to the next animal's collar or the cart's hooks
    ropes: { anchor: [0.253, 0.414, 0.228], guide: [-0.85, 0.25, 0.46] },
    seat: { bone: "DEF-spine.006", point: [-0.0000016, 0.000458, -0.002947], hips: [0, 0.11, -0.028] },
    hands: { L: [0.13, 0.14, 0.112], R: [0.13, 0.14, -0.168], pole: [-1, 0, 1] },
    legs: {
      "DEF-thigh.L": [-29.6, 10.1, 28.2], "DEF-thigh.R": [-29.6, -10.1, -28.2],
      "DEF-shin.L": [37.1, 0, -0.6], "DEF-shin.R": [37.1, 0, 0.6], "DEF-foot.L": [-2, 0, 0], "DEF-foot.R": [-2, 0, 0],
    },
  },
};

// the rider's hip bone, and the bodies whose clothing reaches lower than a bare body's under the hips (armour plates,
// skirts): raised by dy so the clothing rests on the mount instead of sinking into it. variant "*": any outfit level.
export const HIP_BONE = "DEF-spine";
export const RIDER_LIFTS = [
  { actorType: 168, female: false, variant: "*", dy: 0.06 },
  { actorType: 11, female: false, variant: 1, dy: 0.06 },
  { actorType: 11, female: false, variant: 2, dy: 0.06 },
  { actorType: 12, female: false, variant: 2, dy: 0.06 },
  { actorType: 10, female: false, variant: 2, dy: 0.06 },
  { actorType: 10, female: true, variant: 2, dy: 0.06 },
  { actorType: 257, female: true, variant: "*", dy: 0.06 },
];
