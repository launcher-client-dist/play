// The desktop's water, as its own water shader draws it, for the full look's water sheets (the render file's "water":
// each water texture's material numbers, a second material's cells by name). Without the render file the sheets stay
// as they were (still, see-through).
//
// The desktop, per vertex: the surface raised by 0.5 x height x (sin(x f + t) + sin(2.2 x f + 1.3 t) + sin(0.6 z f +
// 2.2 t) + sin(1.3 z f + 0.4 t)), t = speed x time (x, z: the world's); the texture at uv = (world xz + scroll x time) x
// 0.1 x its tiling; two normal-map reads, scrolling by the bump speed (xy, then zw x time x 0.1).
// Per pixel: the foam where the scene behind the surface (its depth, the water itself not in it) is near: foam =
// clamp01(strength - |depth behind - depth of the surface| x spread), kept only where it reaches the mean of two
// scrolling foam-texture reads (the foam speed's xy and zw x time x 0.05), times the foam colour's alpha; the colour
// mixes from the texture's to the foam colour's (both times the hour's water tint); the depth is read a little off the
// pixel, moved by the waves' normal (xy / w on the screen). A specular material (its specularity; smoothness 1, less
// under foam) lit by the sun and the sky: the page keeps the sun's highlight and takes the rest as the measured share
// of the texture the desktop shows at noon.
// The page reads the same depth: the frame's own depth, copied once a frame just before the first water sheet is drawn
// (view/scene.js: everything solid is drawn by then, the water is not), read at the pixel moved as the desktop moves
// it. Walls, banks, posts, props and creatures in the water all leave foam, as on the desktop.
// Where the browser cannot hand over the frame's depth, the page walks the same view ray from the surface through the
// map's solid cubes around the character (a 3D texture, 1 texel a cube) and takes the distance to the first solid one
// as the depth behind: only the map's cubes leave foam there.
// The foam is the player's choice (the Options' "Turn Off Water Foam"): off, neither the copy nor the walk is done.
import * as THREE from "three";

import { SOLID_W, SOLID_H, FOAM_STEPS, FOAM_SPAN } from "./watermath.js";
export { SOLID_W, SOLID_H, waveAt, foamOf, solidBlock } from "./watermath.js";

// the shared uniforms (scene.js sets them each frame)
export function waterUniforms() {
  return {
    uWTime: { value: 0 }, uWTint: { value: new THREE.Vector4(1, 1, 1, 1) }, uWDebug: { value: 0 },
    uWSolid: { value: null }, uWOrigin: { value: new THREE.Vector3() }, uWOn: { value: 0 },
    // (the frame's depth: its texture, on or off, the picture's size in pixels, the camera's near and far)
    uWDepth: { value: null }, uWDepthOn: { value: 0 }, uWRes: { value: new THREE.Vector2(1, 1) }, uWNearFar: { value: new THREE.Vector2(0.5, 600) },
    uWEye: { value: new THREE.Vector3() }, uWFwd: { value: new THREE.Vector3(0, 0, -1) }, uWRight: { value: new THREE.Vector3(1, 0, 0) },
    uWUp: { value: new THREE.Vector3(0, 1, 0) }, uWTan: { value: new THREE.Vector2(0.4, 0.2) },
    uWSunDir: { value: new THREE.Vector3(0, 1, 0) }, uWSunCol: { value: new THREE.Color(1, 1, 1) }, uWSky: { value: new THREE.Color(1, 1, 1) },
  };
}

// a texture of the render file's folder (nearest, repeating; its bytes as they are)
const texCache = new Map();
export function renderTexture(base, sha) {
  const url = `${base}${sha}.png`;
  if (!texCache.has(url)) {
    const t = new THREE.TextureLoader().load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    texCache.set(url, t);
  }
  return texCache.get(url);
}

// The material of one water sheet: p (its material's numbers), map (its texture), base (the render file's folder), U
// (waterUniforms, shared).
// fall: a waterfall's sheet (the render file's "falls"): the game's waterfall material is the water's with its texture
// read at the mesh's own uv, moved by the material's uv scroll x time x 0.1 (2.5 turns a second down a waterfall), in
// place of the world's x and z; the wave, the normal maps, the foam and the shine are the water's.
export function waterMaterial(p, map, base, U, { fall = false } = {}) {
  const mat = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
  if (map) { map.wrapS = map.wrapT = THREE.RepeatWrapping; if (map.image) map.needsUpdate = true; }   // (a picture still loading updates itself)
  const bump = p.bump ? renderTexture(base, p.bump.tex) : null, foam = p.foam ? renderTexture(base, p.foam.tex) : null;
  const own = {
    uWWave: { value: new THREE.Vector3(p.waveHeight, p.waveFrequency, p.waveSpeed) },
    uWScroll: { value: fall ? new THREE.Vector2(...p.uvScroll) : new THREE.Vector2(p.scrollX, p.scrollY) },
    uWTiling: { value: new THREE.Vector2(...(p.main?.tiling || [1, 1])) },
    uWBumpTiling: { value: new THREE.Vector2(...(p.bump?.tiling || [1, 1])) },
    uWBumpSpeed: { value: new THREE.Vector4(...p.bumpSpeed) }, uWFoamSpeed: { value: new THREE.Vector4(...p.foamSpeed) },
    uWFoamColor: { value: new THREE.Vector4(...p.foamColor) },
    uWFoam: { value: new THREE.Vector3(p.foamSpread, p.foamStrength, p.bumpScale) },
    uWSpec: { value: p.specularity }, uWOffset: { value: p.levelOffset || 0 },
    uWBump: { value: bump }, uWFoamTex: { value: foam }, uWHas: { value: new THREE.Vector2(bump ? 1 : 0, foam ? 1 : 0) },
  };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, own);
    s.vertexShader = `uniform float uWTime; uniform vec3 uWWave; uniform vec2 uWScroll; uniform vec2 uWTiling;
varying vec3 vWGame; varying vec2 vWUv;
` + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
  {
    vec4 wp = modelMatrix * vec4(transformed, 1.0);
    vec2 g = vec2(wp.x, -wp.z);   // (the game's x, z: the world group mirrors z)
    float t = uWWave.z * uWTime, f = uWWave.y;
    float rise = 0.5 * uWWave.x * (sin(g.x * f + t) + sin(2.2 * g.x * f + 1.3 * t) + sin(0.6 * g.y * f + 2.2 * t) + sin(1.3 * g.y * f + 0.4 * t));
    transformed.y += rise / max(1e-6, length(modelMatrix[1].xyz));
    vWGame = vec3(g.x, wp.y + rise, g.y);
    ${fall ? "vWUv = uv + uWScroll * uWTime * 0.1;" : "vWUv = (g + uWScroll * uWTime) * 0.1;"}
  }`).replace("#include <uv_vertex>", `#include <uv_vertex>
  #ifdef USE_MAP
  ${fall ? "vMapUv = (uv + uWScroll * uWTime * 0.1) * uWTiling;" : `vMapUv = ((modelMatrix * vec4(position, 1.0)).xz * vec2(1.0, -1.0) + uWScroll * uWTime) * 0.1 * uWTiling;
  vMapUv.y = 1.0 - vMapUv.y;`}
  #endif`);
    s.fragmentShader = `precision highp sampler3D;
uniform float uWTime; uniform vec4 uWTint; uniform sampler3D uWSolid; uniform vec3 uWOrigin; uniform float uWOn;
uniform sampler2D uWDepth; uniform float uWDepthOn; uniform vec2 uWRes; uniform vec2 uWNearFar;
uniform vec3 uWEye; uniform vec3 uWFwd; uniform vec3 uWRight; uniform vec3 uWUp; uniform vec2 uWTan;
uniform vec3 uWSunDir; uniform vec3 uWSunCol; uniform vec3 uWSky; uniform float uLvHidden; uniform int uWDebug;
uniform vec2 uWTiling; uniform vec2 uWBumpTiling; uniform vec4 uWBumpSpeed; uniform vec4 uWFoamSpeed; uniform vec4 uWFoamColor; uniform vec3 uWFoam;
uniform float uWSpec; uniform float uWOffset; uniform sampler2D uWBump; uniform sampler2D uWFoamTex; uniform vec2 uWHas;
varying vec3 vWGame; varying vec2 vWUv;
const int W_STEPS = ${FOAM_STEPS}; const float W_SPAN = ${FOAM_SPAN.toFixed(3)};
float wSolid(vec3 q) {   // (game axes; the cube at layer ceil(y))
  vec3 c = vec3(floor(q.x + 0.5), ceil(q.y), floor(q.z + 0.5)) - uWOrigin;
  if (any(lessThan(c, vec3(0.0))) || any(greaterThanEqual(c, vec3(${SOLID_W}.0, ${SOLID_H}.0, ${SOLID_W}.0)))) return 0.0;
  return texture(uWSolid, (vec3(c.x, c.z, c.y) + 0.5) / vec3(${SOLID_W}.0, ${SOLID_W}.0, ${SOLID_H}.0)).r;
}
vec2 wNormal(vec2 uv) { vec4 n = texture2D(uWBump, uv); vec2 xy = (vec2(n.a * n.r, n.g) * 2.0 - 1.0) * uWFoam.z; return xy; }
` + s.fragmentShader.replace("#include <map_fragment>", `
  if (uLvHidden < vWGame.y + uWOffset + 15.5) discard;   // (the water's own level cut)
  vec2 nrm = vec2(0.0); vec3 nm = vec3(0.0, 0.0, 1.0);
  if (uWHas.x > 0.5) {
    vec2 b = vWUv + uWBumpSpeed.xy * uWTime * 0.1;
    vec2 n1 = wNormal(b * uWBumpTiling.x);
    vec2 n2 = wNormal(vWUv * uWBumpTiling.y + uWBumpSpeed.zw * uWTime * 0.1);
    vec3 a1 = vec3(n1, sqrt(1.0 - min(1.0, dot(n1, n1)))), a2 = vec3(n2, sqrt(1.0 - min(1.0, dot(n2, n2))));
    nm = normalize(a1 + a2); nrm = nm.xy;
  }
  float foam = 0.0, dbgF = 0.0, dbgHit = 0.0, dbgD = 0.0;
  if ((uWDepthOn > 0.5 || uWOn > 0.5) && uWHas.y > 0.5) {
    vec3 eye = vec3(uWEye.x, uWEye.y, -uWEye.z), fwd = vec3(uWFwd.x, uWFwd.y, -uWFwd.z);
    vec3 P = vWGame;
    float dSurf = dot(P - eye, fwd);
    float depthBehind = -1.0;
    if (uWDepthOn > 0.5) {
      // the frame's depth, read at the pixel moved on the screen by the normal's xy / w
      vec2 suv = clamp(gl_FragCoord.xy / uWRes + nrm / max(dSurf, 1e-3), vec2(0.001), vec2(0.999));
      float zn = texture2D(uWDepth, suv).x * 2.0 - 1.0;
      depthBehind = 2.0 * uWNearFar.x * uWNearFar.y / (uWNearFar.y + uWNearFar.x - zn * (uWNearFar.y - uWNearFar.x));
    } else {
      // the cubes' walk: the same move on the surface (xy times the view's half spans)
      vec3 right = vec3(uWRight.x, uWRight.y, -uWRight.z), up = vec3(uWUp.x, uWUp.y, -uWUp.z);
      vec3 Pm = P + (right * nrm.x * uWTan.x + up * nrm.y * uWTan.y) * 2.0;   // (uv + xy / w: 2 tan(half fov) cells a unit)
      vec3 rayM = normalize(Pm - eye);
      float hit = 1e3;
      for (int i = 0; i <= W_STEPS; i++) {
        float tt = -W_SPAN + 2.0 * W_SPAN * float(i) / float(W_STEPS);
        if (wSolid(Pm + rayM * tt) > 0.5) { hit = tt; break; }
      }
      if (hit < 1e2 && hit > -W_SPAN + 1e-3) depthBehind = dot(Pm + rayM * hit - eye, fwd);
    }
    dbgD = depthBehind - dSurf;
    if (depthBehind >= 0.0) {
      float f = clamp(uWFoam.y - clamp(abs(depthBehind - dSurf) * uWFoam.x, 0.0, 1.0), 0.0, 1.0);
      dbgF = f; dbgHit = 1.0;
      vec2 fu = vWUv;   // (the foam texture at the main texture's uv, before its tiling: the desktop reads it at the same uv)
      float th = 0.5 * (texture2D(uWFoamTex, fu * uWTiling + uWFoamSpeed.xy * uWTime * 0.05).r + texture2D(uWFoamTex, fu * uWTiling + uWFoamSpeed.zw * uWTime * 0.05).r);
      foam = (f >= th ? f : 0.0) * uWFoamColor.a;
    }
  }
  #include <map_fragment>
  vec3 wAlb = diffuseColor.rgb * uWTint.rgb;
  wAlb = mix(wAlb, uWFoamColor.rgb * uWTint.rgb, foam);
  float wSpec = mix(uWSpec, 1.0 - uWFoamColor.a * uWTint.a, foam);
  // (the desktop's specular split and grading: in the measured tint, view/scene.js WATER_PAGE, which is plain water's;
  // the desktop takes less of the colour away under foam, its shine fading there: the foam keeps that much more)
  diffuseColor.rgb = wAlb * ((1.0 - wSpec) / max(1e-3, 1.0 - uWSpec));
  diffuseColor.a = 1.0;
  // (the specular: the sun's highlight off the waved normal, and the sky's reflection)
  vec3 wn = normalize(vec3(nm.x, nm.z, nm.y));   // (game axes: u along x, v along z)
  vec3 wv = normalize(vec3(uWEye.x, uWEye.y, -uWEye.z) - vWGame);
  vec3 wh = normalize(wv + uWSunDir);
  float wRough = foam * uWTint.a * uWFoamColor.a;
  float wPow = mix(512.0, 8.0, wRough);
  totalEmissiveRadiance += wSpec * uWSunCol * pow(max(dot(wn, wh), 0.0), wPow) * max(dot(wn, uWSunDir), 0.0) * 4.0;
  if (uWDebug == 2) { diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(clamp(dbgD, 0.0, 1.0), clamp(dbgD / 8.0, 0.0, 1.0), clamp(-dbgD, 0.0, 1.0)); }
  if (uWDebug == 1) { diffuseColor.rgb = vec3(0.0); totalEmissiveRadiance = vec3(dbgF, dbgHit * 0.5, 0.0); }
`);   // (three's lambert declares totalEmissiveRadiance before the map: the specular adds to it)
  };
  mat.customProgramCacheKey = () => (fall ? "og-water-fall" : "og-water");
  mat.userData.water = p;
  return mat;
}
