// An actor's glow (the desktop's emission: a rat's red eyes, a ghost's lines): where its material has a glow map, the
// desktop adds that map's colour times the material's glow tint on top of the lit colour, whatever the light (it shows
// the same by day, at night and in a cave). The actors file carries the map as the material's emissive map and the tint
// as its emissive colour times its strength (the tint goes past 1: the Rat's eyes are 2.64 red). No DOM, no WebGL.

// the glow of a loaded material: {map, tint: [r, g, b]} or null (no map, or a black tint)
export function glowOf(m) {
  if (!m || !m.emissiveMap || !m.emissive) return null;
  const k = m.emissiveIntensity ?? 1;
  const tint = [m.emissive.r * k, m.emissive.g * k, m.emissive.b * k];
  return tint.some((v) => v > 0) ? { map: m.emissiveMap, tint } : null;
}

// the glow in a lambert material's program: added in linear light after everything else, as the desktop adds it (the
// page's colours are display values: both sides go to linear, are added and come back). `tint`: a {value: Vector3}
// uniform. The material carries the map as its emissive map with a black emissive colour, so the stock term adds nothing.
export const GLOW_KEY = "actor-glow";
export function glowShader(sh, tint) {
  sh.uniforms.uGlow = tint;
  sh.fragmentShader = "uniform vec3 uGlow;\n" + sh.fragmentShader.replace("#include <opaque_fragment>", `#ifdef USE_EMISSIVEMAP
  outgoingLight = pow(pow(max(outgoingLight, vec3(0.0)), vec3(2.2)) + pow(texture2D(emissiveMap, vEmissiveMapUv).rgb, vec3(2.2)) * uGlow, vec3(1.0 / 2.2));
  #endif
  #include <opaque_fragment>`);
}
