// The desktop's water rule as numbers (view/water.js draws it): the waves, the foam amount, the solid cubes round the
// character the foam's ray walks through. No three.js here (the tests).
export const SOLID_W = 96, SOLID_H = 16;   // the cubes' texture: 96 x 96 cells round the character, 16 levels
export const FOAM_STEPS = 12, FOAM_SPAN = 0.6;   // the ray walked FOAM_SPAN before and after the (moved) surface point

// the desktop's wave height at a world point (game axes) and time (tests)
export function waveAt(p, x, z, time) {
  const t = p.waveSpeed * time, f = p.waveFrequency;
  return 0.5 * p.waveHeight * (Math.sin(x * f + t) + Math.sin(2.2 * x * f + 1.3 * t) + Math.sin(0.6 * z * f + 2.2 * t) + Math.sin(1.3 * z * f + 0.4 * t));
}
// the desktop's foam amount for a depth difference (before the foam texture's threshold)
export function foamOf(p, depthDiff) {
  return Math.min(1, Math.max(0, p.foamStrength - Math.min(1, Math.max(0, Math.abs(depthDiff) * p.foamSpread))));
}

// The solid cubes round a point: cellAt(x, z) -> {cubes: [{y, kind}]} (the map's grid), solid(kind) -> bool.
// The grid lists a column's tops (where one stands), not every cube under them: a solid cube fills its column down to
// the next cube listed under it (a quay down to the water's own cube, a wall down to the floor), or to the block's
// bottom.
// -> {data (Uint8Array W x H x W, x fastest, then z, then level), origin [x0, y0, z0]}: texel (i, k, j) is the cube at
// layer y0 + k of cell (x0 + i, z0 + j) (a cube at layer L fills L - 1 .. L)
export function solidBlock(cellAt, solid, cx, cy, cz) {
  const x0 = Math.round(cx) - SOLID_W / 2, z0 = Math.round(cz) - SOLID_W / 2, y0 = Math.round(cy) - 10;
  const data = new Uint8Array(SOLID_W * SOLID_W * SOLID_H);
  for (let j = 0; j < SOLID_W; j++) for (let i = 0; i < SOLID_W; i++) {
    const c = cellAt(x0 + i, z0 + j);
    if (!c || !c.cubes || !c.cubes.length) continue;
    const cubes = [...c.cubes].sort((a, b) => b.y - a.y);
    cubes.forEach((cube, n) => {
      if (!solid(cube.kind)) return;
      const below = n + 1 < cubes.length ? cubes[n + 1].y : y0 - 1;
      for (let L = cube.y; L > below; L--) {
        const k = L - y0;
        if (k >= 0 && k < SOLID_H) data[i + SOLID_W * (j + SOLID_W * k)] = 255;
      }
    });
  }
  return { data, origin: [x0, y0, z0] };
}

// An item lying in water (a sewer's, a pond's shallows): the desktop's bag stands out of the surface, where a flat picture
// of it would sink whole under the water sheet; the picture is raised until its bottom is on the surface. The surface: a
// water cube's top less WATER_DOWN, as the sheets are drawn; water more than WATER_REACH over the picture's bottom keeps
// it under (a lake's floor).
export const WATER_DOWN = 0.2, WATER_REACH = 1;
// cell: {cubes: [{y, kind}]} (the map's grid) or null; y: the picture's bottom; water: the water's kind
// -> how far to raise the picture (0: no water over it)
export function upOutOfWater(cell, y, water) {
  let up = 0;
  for (const c of cell?.cubes || []) {
    if (c.kind !== water) continue;
    const d = c.y - WATER_DOWN - y;
    if (d > 0 && d < WATER_REACH) up = Math.max(up, d);
  }
  return up;
}
