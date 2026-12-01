// The desktop's torches as numbers (view/torches.js draws them): a torch's points, its emitters' tables, the lights'
// shader text. No three.js here (the tests).
import { curveAt } from "./light.js";

export const MAX_LIGHTS = 128;  // the lit torches near the character in the lights' texture (each object picks its own)
export const TABLE_N = 32;   // samples of a particle's life
export const NEAR = 40;      // torches within this many cells of the character are drawn and lit

// a colour as Unity lights with it in linear colour space (the desktop's project): its sRGB value taken to linear
export function srgbToLinear(c) {
  return c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
}

// a torch's place: [kind, x, y, z, rx, ry, rz] (its prefab's root, the record's Euler turn) and a local point of its
// prefab -> the world point (game axes); Unity's order: Z, then X, then Y
export function placePoint(inst, local) {
  const [, x, y, z, rx, ry, rz] = inst;
  let [px, py, pz] = local;
  const r = (d) => (d * Math.PI) / 180;
  if (rz) { const c = Math.cos(r(rz)), s = Math.sin(r(rz)); [px, py] = [px * c - py * s, px * s + py * c]; }
  if (rx) { const c = Math.cos(r(rx)), s = Math.sin(r(rx)); [py, pz] = [py * c - pz * s, py * s + pz * c]; }
  if (ry) { const c = Math.cos(r(ry)), s = Math.sin(r(ry)); [px, pz] = [px * c + pz * s, -px * s + pz * c]; }
  return [x + px, y + py, z + pz];
}

// a gradient ({c: [[t, r, g, b]], a: [[t, a]]}) at u
export function gradientAt(g, u) {
  const lin = (keys, n) => {
    if (u <= keys[0][0]) return keys[0].slice(1, 1 + n);
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (u <= b[0]) { const k = (u - a[0]) / Math.max(1e-6, b[0] - a[0]); return a.slice(1, 1 + n).map((v, j) => v + (b[1 + j] - v) * k); }
    }
    return keys[keys.length - 1].slice(1, 1 + n);
  };
  return [...lin(g.c, 3), lin(g.a, 1)[0]];
}
const mmc = (c, u) => (c ? (c.keys ? c.k * curveAt(c.keys, u) : c.k) : 0);   // a MinMaxCurve at u (constant or curve)

// One emitter's table: TABLE_N samples over its particle's life of [rise, radial, size, 0] and [r, g, b, a] (the speeds
// integrated over the life, in seconds), plus its pool: the slots that cover a life at its rate, and its bursts
export function emitterTable(e) {
  const life = e.life.k, mod = e.velocity ? mmc(e.velocity.speedModifier, 0) || 1 : 1;
  const geo = new Float32Array(TABLE_N * 4), col = new Float32Array(TABLE_N * 4);
  let rise = 0, radial = 0;
  const steps = 8;
  for (let i = 0; i < TABLE_N; i++) {
    const u = i / (TABLE_N - 1);
    if (i > 0) {   // (the speeds integrated from the last sample)
      const u0 = (i - 1) / (TABLE_N - 1), du = (u - u0) / steps;
      for (let s = 0; s < steps; s++) {
        const um = u0 + (s + 0.5) * du;
        rise += (e.velocity ? mmc(e.velocity.y, um) : 0) * mod * du * life;
        radial += (e.velocity ? mmc(e.velocity.radial, um) : 0) * mod * du * life;
      }
    }
    const size = e.size.k * (e.sizeOverLife ? mmc(e.sizeOverLife, u) : 1);
    geo.set([rise, radial, Math.min(size, 0.5), 0], i * 4);
    const c0 = gradientAt(e.color, 0), c = e.colorOverLife ? gradientAt(e.colorOverLife, u) : [1, 1, 1, 1];
    col.set([c0[0] * c[0], c0[1] * c[1], c0[2] * c[2], c0[3] * c[3]], i * 4);
  }
  const rate = e.rate.k, slots = Math.max(1, Math.ceil(rate * life));
  const burst = (e.bursts || []).reduce((n, b) => n + b[1], 0);
  return { geo, col, life, rate, slots, burst: Math.round(burst), duration: e.duration || 1, radius: e.shape?.radius || 0,
    noise: e.noise ? mmc(e.noise.strength, 0) / Math.max(1, e.noise.frequency) : 0, lit: e.render?.shader === "lit" ? 1 : 0,
    clip: e.render?.clip ?? 0.001 };
}

// The desktop's light selection (Unity's built-in forward lighting, its default quality's pixelLightCount 2): each
// object (here: each mesh) ranks the lights by their importance at the object (their colour x intensity x falloff at its
// bounds' centre; a light whose range does not reach the bounds is left out), lights the 2 most important per pixel, the
// next 4 per vertex, and folds the rest into its ambient. lights: [{pos [x, y, z], range, lum}] (the lit torches, world
// axes), center, radius: the object's bounds -> {pix: [i, i], vert: [i x4], rest: [i...]} (indices into lights; -1 none)
export const PIXEL_LIGHTS = 2, VERTEX_LIGHTS = 4;
export function lightSet(lights, center, radius) {
  const ranked = [];
  lights.forEach((l, i) => {
    const d = Math.hypot(l.pos[0] - center[0], l.pos[1] - center[1], l.pos[2] - center[2]);
    if (d - radius > l.range) return;
    const u = d / l.range;
    ranked.push({ i, w: l.lum / (1 + 25 * u * u) });
  });
  ranked.sort((a, b) => b.w - a.w);
  const at = (k) => (ranked[k] ? ranked[k].i : -1);
  return { pix: [at(0), at(1)], vert: [at(2), at(3), at(4), at(5)], rest: ranked.slice(PIXEL_LIGHTS + VERTEX_LIGHTS).map((r) => r.i) };
}

// A world material's shader (onBeforeCompile's) lit by the torches too, as the desktop lights an object: its 2 pixel
// lights (colour x intensity x the falloff 1 / (1 + 25 d^2), d the distance over the range, faded to 0 at the range, x the
// facing; its vertex lights and folded rest are left out, below), summed in linear light as the desktop sums them, added to the page's own lighting taken to linear (its
// texture's own values read as the screen's curve), and the total taken back once; k: the page's share of it
export function torchLit(s, lights, k = 1) {
  Object.assign(s.uniforms, lights);
  // (the lights in one small texture, a column each: row 0 its place in view space and its range, row 1 its colour x
  // intensity; the object's own picks as indices, set before its draw)
  const head = `uniform sampler2D uTLTex; uniform int uTLN; uniform vec2 uTLPix;
`;

  s.fragmentShader = head + s.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
  // (the page lights an object with its 2 pixel lights only: its vertex lights and folded rest, over the page's big ground
  // meshes, gave more light than the desktop shows (measured: the depot 153 against 93); without them the page stays at
  // or under the desktop's)
  vec3 tLin = vec3(0.0);
  for (int ti = 0; ti < ${PIXEL_LIGHTS}; ti++) {
    float ix = uTLPix[ti];
    if (ix < 0.0 || uTLN == 0) continue;
    vec4 tp = texelFetch(uTLTex, ivec2(int(ix), 0), 0);
    vec3 tl = tp.xyz + vViewPosition;
    float td2 = dot(tl, tl) / (tp.w * tp.w);
    if (td2 >= 1.0) continue;
    float tat = clamp((1.0 - td2) * 4.0, 0.0, 1.0) / (1.0 + 25.0 * td2);
    tLin += texelFetch(uTLTex, ivec2(int(ix), 1), 0).rgb * (tat * max(dot(normal, normalize(tl)), 0.0));
  }`).replace("#include <opaque_fragment>", `if (uTLN > 0) outgoingLight = pow(pow(max(outgoingLight, vec3(0.0)), vec3(2.2)) + pow(diffuseColor.rgb, vec3(2.2)) * tLin * ${k.toFixed(3)}, vec3(1.0 / 2.2));
  #include <opaque_fragment>`);
}
