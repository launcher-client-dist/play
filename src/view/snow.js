// The event's snow (the server's WorldEffects bit 0, net/worldfxrec.js): light flakes falling everywhere round the player,
// as the desktop plays its snow round the player where it snows. They are the game's small opaque squares (as its
// particles are drawn: view/falls.js, view/torches.js), a few pixels wide, a cold white that takes the scene's light (dim at
// night), with a slow sway and a little wind.
//
// Cheap on a phone: one draw of points, every flake moved on the GPU from its own seed and the snow's clock (no work per
// flake on the CPU), the count capped (fewer on a phone or a slow device). Its clock moves only with the frames drawn, so a
// hidden tab (no frames) freezes it and it goes on where it was. Not drawn while off, while the Weather option is off,
// under a roof or a cover, or in a cave; it comes and goes over half a second (flakes drawn or not by their seed, so no
// see-through and no sorting).
//
// The flakes stay still in the world while the player walks: each one's place is wrapped into a box round the player
// (its x, z and height each wrapped on its own), so the box follows the player and only the flakes at its far edges move.
import * as THREE from "three";
import { SNOW, snowFalls, easeShare } from "./snowmath.js";
export { SNOW, snowBudget, snowFalls, easeShare } from "./snowmath.js";

// parent: the game axes' group (x east, y up, z north); count: snowBudget()'s; seed: the flakes' layout (the tests' fixed one)
export function createSnow(parent, { count = SNOW.count.full, rule = SNOW, seed = 1 } = {}) {
  let rnd = seed >>> 0 || 1;
  const next = () => { rnd ^= rnd << 13; rnd >>>= 0; rnd ^= rnd >>> 17; rnd ^= rnd << 5; rnd >>>= 0; return rnd / 4294967296; };
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = next();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));   // (three.js wants one; the shader places them)
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  const [bx, by, bz] = rule.box;
  const uniforms = {
    uSTime: { value: 0 }, uSAt: { value: new THREE.Vector3() }, uSBox: { value: new THREE.Vector3(bx, by, bz) },
    uSBelow: { value: rule.below }, uSShare: { value: 0 }, uSPx: { value: 500 },
    uSLight: { value: new THREE.Color(1, 1, 1) }, uSColor: { value: new THREE.Color(...rule.color) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: false, depthTest: true, depthWrite: true,
    vertexShader: `uniform float uSTime; uniform vec3 uSAt; uniform vec3 uSBox; uniform float uSBelow; uniform float uSShare;
uniform float uSPx;
attribute vec4 aSeed;
void main() {
  // a flake past the share drawn now: off the screen (the snow comes and goes by its flakes)
  if (fract(aSeed.w * 13.0 + aSeed.y * 7.0) >= uSShare) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float fall = ${rule.fall[0].toFixed(3)} + ${(rule.fall[1] - rule.fall[0]).toFixed(3)} * aSeed.w;
  float ph = aSeed.x * 6.2831 + aSeed.z * 17.0;
  vec3 p = aSeed.xyz * uSBox;
  p.x += sin(uSTime * ${(rule.swayHz * 6.2831).toFixed(4)} + ph) * ${rule.sway.toFixed(3)} + uSTime * ${rule.wind[0].toFixed(3)};
  p.z += cos(uSTime * ${(rule.swayHz * 4.9).toFixed(4)} + ph) * ${(rule.sway * 0.7).toFixed(3)} + uSTime * ${rule.wind[1].toFixed(3)};
  p.y -= uSTime * fall;
  // wrapped into the box round the player: x and z about the player, the height from uSBelow under the feet up
  vec3 lo = uSAt - vec3(0.5 * uSBox.x, uSBelow, 0.5 * uSBox.z);
  p = lo + mod(p - lo, uSBox);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = floor(clamp(${rule.size.toFixed(3)} * uSPx / max(0.1, -mv.z), ${rule.px[0].toFixed(1)}, ${rule.px[1].toFixed(1)}) + 0.5);
}`,
    fragmentShader: `uniform vec3 uSLight; uniform vec3 uSColor;
void main() { gl_FragColor = vec4(uSColor * max(uSLight, vec3(${rule.night.toFixed(3)})), 1.0); }`,
  });
  const points = new THREE.Points(geo, mat);
  points.name = "snow";
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 5;
  parent.add(points);

  const st = { on: false, weatherOff: false, share: 0, falls: false, held: null, covered: false, cave: 0 };
  const hidden = () => typeof document !== "undefined" && document.hidden;
  return {
    points,
    // the server's word (WorldEffects bit 0); a new connection sets it false
    setOn(on) { st.on = !!on; },
    // the Weather option (the desktop's "Turn Off Weather"): off = no snow
    setWeatherOff(off) { st.weatherOff = !!off; },
    // each frame: where the player is (game axes, y the feet), covered (a roof or cover cut above), the cave count, the
    // camera (for the flakes' size on the screen), the scene's light, the frame's seconds
    frame({ x, y, z, covered = false, cave = 0 }, camera, light, dt, viewH = 900) {
      if (hidden()) return;   // (a hidden tab draws nothing: the clock waits)
      dt = Math.min(0.1, Math.max(0, dt || 0));
      st.covered = !!covered; st.cave = cave;
      st.falls = snowFalls({ on: st.on, weatherOff: st.weatherOff, covered, cave }, rule);
      st.share = st.held != null ? st.held : easeShare(st.share, st.falls, dt, rule);
      points.visible = st.share > 0;
      if (!points.visible) return;
      uniforms.uSTime.value = (uniforms.uSTime.value + dt) % 3600;
      uniforms.uSShare.value = st.share;
      uniforms.uSAt.value.set(x, y, z);
      if (light) uniforms.uSLight.value.copy(light);
      // (a flake's side in pixels: its side in units x the screen's pixels a unit at distance 1)
      if (camera && camera.isPerspectiveCamera) uniforms.uSPx.value = viewH / (2 * Math.tan((camera.fov * Math.PI) / 360));
    },
    // the tests: what is drawn now; a share held still (0..1, null to let it ease)
    now: () => ({ on: st.on, weatherOff: st.weatherOff, falls: st.falls, share: st.share, drawn: points.visible ? Math.round(count * st.share) : 0, count, time: uniforms.uSTime.value, covered: st.covered, cave: st.cave }),
    hold(share) { st.held = share == null ? null : Math.min(1, Math.max(0, share)); },
    dispose() { parent.remove(points); geo.dispose(); mat.dispose(); },
  };
}
