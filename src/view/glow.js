// An actor's glow (the desktop's emission: a rat's red eyes, a ghost's lines): where its material has a glow map, the
// desktop adds that map's colour times the material's glow tint on top of the lit colour, whatever the light (it shows
// the same by day, at night and in a cave). The actors file carries the map as the material's emissive map and the tint
// as its emissive colour times its strength (the tint goes past 1: the Rat's eyes are 2.64 red). Most glows pulse: the
// desktop's standard material swells the glow to (1 + 10 x its pulse) times and back, along 0.5 + 0.5 cos(2 x seconds)
// (once every pi seconds); the file names such a material "pulse:<its pulse>". No DOM, no WebGL.

// the glow of a loaded material: {map, tint: [r, g, b], pulse} or null (no map, or a black tint); pulse 0: a steady glow
export function glowOf(m) {
  if (!m || !m.emissiveMap || !m.emissive) return null;
  const k = m.emissiveIntensity ?? 1;
  const tint = [m.emissive.r * k, m.emissive.g * k, m.emissive.b * k];
  const pulse = Math.max(0, Number(/^pulse:([0-9.]+)$/.exec(m.name || "")?.[1]) || 0);
  return tint.some((v) => v > 0) ? { map: m.emissiveMap, tint, pulse } : null;
}

// the glow's strength s seconds in: 1 at the pulse's low, 1 + 10 x pulse at its high (s = 0, pi, 2 pi ...)
export const glowBeat = (pulse, s) => 1 + 10 * pulse * (0.5 + 0.5 * Math.cos(2 * s));

// the seconds every pulsing glow reads (one clock for all, as the desktop's)
export const glowClock = { value: 0 };

// the glow in a lambert material's program: added in linear light after everything else, as the desktop adds it (the
// page's colours are display values: both sides go to linear, are added and come back). `tint`: a {value: Vector3}
// uniform, `pulse`: a {value: number} one. The material carries the map as its emissive map with a black emissive
// colour, so the stock term adds nothing.
export const GLOW_KEY = "actor-glow";
export function glowShader(sh, tint, pulse = { value: 0 }) {
  sh.uniforms.uGlow = tint;
  sh.uniforms.uGlowPulse = pulse;
  sh.uniforms.uGlowClock = glowClock;
  sh.fragmentShader = "uniform vec3 uGlow;\nuniform float uGlowPulse;\nuniform float uGlowClock;\n" + sh.fragmentShader.replace("#include <opaque_fragment>", `#ifdef USE_EMISSIVEMAP
  outgoingLight = pow(pow(max(outgoingLight, vec3(0.0)), vec3(2.2)) + pow(texture2D(emissiveMap, vEmissiveMapUv).rgb, vec3(2.2)) * uGlow * (1.0 + 10.0 * uGlowPulse * (0.5 + 0.5 * cos(2.0 * uGlowClock))), vec3(1.0 / 2.2));
  #endif
  #include <opaque_fragment>`);
}
