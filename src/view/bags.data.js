// The loot bags on the ground as the desktop draws them: each one's sprite (cells a pixel, its pixels, the
// picture's place in them), its tilt toward the camera and its height, its prefab's scales; the hop when one
// appears. Written by a tool from the game's own files; do not edit.
export const BAGS = {
  36: {"size": 0.046875, "rect": [16, 16], "pic": [0, 0, 16, 16], "k": 0.7, "h": 6, "root": 0.75, "holder": 1.0},
  37: {"size": 0.046875, "rect": [32, 32], "pic": [6, 7, 20, 20], "k": 0.75, "h": 7, "root": 1.5, "holder": 1.0},
  38: {"size": 0.046875, "rect": [32, 32], "pic": [4, 3, 22, 25], "k": 0.8, "h": 8, "root": 1.5, "holder": 1.0},
};
export const LOOT_CURVE = [[0.0, 0.0, -0.0, -0.0], [0.35, 1.0, 4.22624, -4.13545], [0.8, 0.49999, 5.82936, -5.36132], [1.0, 1e-05, -0.04267, -0.04267]];
export const BUMP = {"time": 0.25, "across": 0.5, "up": 0.5};
