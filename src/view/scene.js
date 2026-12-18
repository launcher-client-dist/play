// The world drawn as the game shows it: the game's camera (as the web map measured it on the real client), the ground
// from the map's published chunks (the game's own ground mesh where there is one, the server's grid as blocks where
// not), the creatures as the map's models of their actor type (a capsule when there is none), names above them.
import * as THREE from "three";
import { parseGlb } from "../vendor/glb.js";
import { KINDS, K } from "../vendor/cdata.js";
import { unpack } from "../world/grid.js";
import { glbJson } from "../world/assets-cache.js";
import { byChunk as lidsByChunk, lidAngle, swingMatrix, lidAt as lidRowAt, chunkKey as lidChunkKey, HOLD_S, contentsShown } from "../world/lids.js";
import { doorFrame, byDoor, toDoorFrame, doorAt as doorRowAt, OPEN_DEG as DOOR_DEG } from "../world/doors.js";
import { liftFor, childDrop, childNode, HOVER, hoverAt } from "../world/lift.js";
import { healthBarColor } from "../world/fight.js";
import { staffPlateColor } from "../world/staffplates.js";
import { markFraction, MARK_RGB } from "../world/deathmark.js";
import { platePixels, plateStack, plateHeight, plateIcons, lookBox, speechDy, LOOK_BOX_ALPHA, LOOK_OUTLINE } from "./plates.js";
import { actorKeyOf } from "../world/state.js";
import { splitParts, crosses, partDraw, drawnForPress, sweepMeets, pieces, assignPieces, clipState, clipStep, HIDER_RULE } from "./hider.js";
import { levelsFor, easeHidden, shadingOf, texName, GLSL_HEAD, glslTest, OPEN, cutColumns, roofCut, pressDrawn, pressDistance, actorDrawn } from "./levels.js";
import { lightTarget, sunTravel, easeShare, pageScale } from "./light.js";
import { caveCount, darkColumns, CAVE_RULE } from "./cave.js";
import { waterUniforms, waterMaterial, renderTexture, solidBlock, SOLID_W, SOLID_H } from "./water.js";
import { upOutOfWater } from "./watermath.js";
import { createFalls } from "./falls.js";
import { createTorches, torchLit } from "./torches.js";
import { WORLD_PROGRAM, firstLogLine, ROWS_SAMPLED, FLAT_SHARE } from "./blankcheck.js";
import { createEffects, hasEffect, hasProjectile, carriedOf } from "./effects.js";
import { createXmasGen } from "./xmasgen.js";
import { createOrbs } from "./orbs.js";
import { holdsOrb, HEAD_BONE } from "../world/orbs.js";
import { glowOf, glowShader, glowClock, GLOW_KEY } from "./glow.js";
import { heldModels, levelModel, stateName, shieldBase, HAND } from "../world/weapons.js";
import { createGrass } from "./grass.js";
import { yawFor, facingOf, restForward, modelRest, forwardRaw, forwardsOf } from "../world/facing.js";
import { MARK, markOf, outlineSteps, outlineVertex, highlightOf, highlightColor } from "./targetmark.js";
import { sparksOf, maxSparks, Sparks, sparkColor, sparkSize, bagGlow } from "./bagfx.js";
import { bagLook, bagFrame, bagHop } from "./bagpose.js";
import { glideK, GLIDE_RATE, lagOf, RUN_LAG, runPace, fadeSeconds, startTurn, stepTurn, walkTurn } from "./motion.js";
import { createPortraits } from "./portraits.js";
import { createRiding } from "./riding.js";
import { createCarrying } from "./carrying.js";
import { createCarts } from "./carts.js";
import { createXmasDecor } from "./xmasdecor.js";
import { mountDef } from "../world/mountpose.js";
import { seatedInCart } from "../world/cartseat.js";

// the game's camera: FOV 25 degrees, pitched 57 degrees down, the eye 30.8 cells from the feet (26.1 up, 16.3 back)
import { FOV, PITCH, EYE_UP, EYE_BACK, eyeAt, tOf } from "./deskzoom.js";
import { createSnow, SNOW } from "./snow.js";
import { createSnowCover, snowHere } from "./snowcover.js";
import { createCaps, HEAD_SLOT } from "./outfitcaps.js";
import { isInvisible, makeGhostMaterial, setGhost, ghostShare } from "./ghost.js";
export { FOV, PITCH, EYE_UP, EYE_BACK };
export const STAND = 0.8;   // a position's y is the feet's ground + this
// The sun's shadow map: a square of 2 x SHADOW_HALF cells round the character (the view at the game's zoom spans ~25 x
// 18 cells there, plus the casters beside it), SHADOW_MAP texels a side (~0.023 cell a texel: the desktop's edges at its
// default quality are soft, ~3-4 screen pixels, with no texel steps), the light's eye SHADOW_BACK cells up the sun's ray
const SHADOW_MAP = 2048, SHADOW_HALF = 24, SHADOW_BACK = 60;
// the page's shadow strength outdoors (the desktop's 0.8 is in its linear light; the page lights in the textures' own
// values: measured on the same paving at noon, the desktop's shade is 0.58 / 0.64 / 0.76 of its sunlit part)
const SHADOW_PAGE = 1.0;
// The page's lights at the desktop's noon (with the render file): the sky (hemisphere, its ground colour the page's
// earlier 0x8a929c share of it) and the sun, both at intensity pi (three's lambert: the texture times the light), split
// so a top in the shade and one in the sun (the sun 0.766 up at noon) are the desktop's measured shares of the texture
// (on its street at noon: 0.63 / 0.70 / 0.74 in the shade, 1.08 / 1.10 / 0.99 in the sun; its sky bluer than its
// sun). Other hours and covers move each by the desktop's own colours, as fractions of their noon value
// (view/light.js pageScale).
const PAGE_SKY = [0.63, 0.70, 0.74], PAGE_LIT = [1.08, 1.10, 0.99], PAGE_GROUND_K = [0.541, 0.573, 0.612], NOON_UP = 0.766;
const PAGE_SUN = PAGE_SKY.map((v, i) => (PAGE_LIT[i] - v) / NOON_UP);
// the water's share of its texture under that light (the desktop's water at noon against its texture: its own
// specular split and colour grading, measured, not rebuilt)
const WATER_PAGE = [0.89, 0.86, 0.81];
// a torch's light on the page: its share of the desktop's (view/torchmath.js torchLit): 1, the desktop's own, with its
// colour x intensity in gamma as the desktop's project takes it (torchmath.js lightLinear)
const TORCH_PAGE = 1;
const KIND_RGB = {
  grass: "#6aa84f", dirt: "#8c6a43", sand: "#dccb86", rock: "#8a8378", paved: "#b9b4a2", wood: "#9a6b3c", snow: "#eef2f6",
  lava: "#f07020", other: "#a49c88", slopeN: "#a58a62", slopeE: "#a58a62", slopeS: "#a58a62", slopeW: "#a58a62",
  water: "#3d7fd0", wall: "#8e96a6", hidden: "#c7ccd6", roof: "#a0473a", object: "#9a9488", none: "#888888",
};
const RISE = { slopeN: [0, 1], slopeE: [1, 0], slopeS: [0, -1], slopeW: [-1, 0] };
const ENTITY_RGB = { me: "#ffd24a", player: "#4aa8ff", npc: "#7bc043", monster: "#e5484d", boss: "#ff9a1f", summon: "#c27bff", mount: "#b0b0b0" };
THREE.ColorManagement.enabled = false;

const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

// look: {mode: "full" | "simplified", store: the full look's AssetStore (world/assets-cache.js) or null,
//        actors: the actors' AssetStore or null}
// render: the WebGL context's options, fixed at its making (ui/device.js renderOptions: {pixelRatio, antialias,
//        preserveDrawingBuffer}); none: a desktop's, as always
// shadows: the sun's shadows on (a desktop's default) or off (a phone's); the render file (look.render) must be there too
// snowCount: how many flakes the event's snow has (view/snow.js snowBudget: fewer on a phone or a slow device)
export function createView(host, { mapBase, look = { mode: "simplified", full: null }, render = {}, shadows = true, snowCount = SNOW.count.full }) {
  // (stencil: the attack target's outline is cut out of its own body with it, view/targetmark.js)
  const renderer = new THREE.WebGLRenderer({ antialias: render.antialias ?? true, preserveDrawingBuffer: render.preserveDrawingBuffer ?? true, stencil: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setPixelRatio(render.pixelRatio ?? Math.min(2, window.devicePixelRatio || 1));
  renderer.localClippingEnabled = true;
  const canvas = renderer.domElement;
  canvas.className = "world-canvas";
  host.append(canvas);
  // (the context lost now: nothing is drawn until the browser gives it back; health() tells the page's blank check)
  let ctxLost = false;
  canvas.addEventListener("webglcontextlost", () => { ctxLost = true; });
  canvas.addEventListener("webglcontextrestored", () => { ctxLost = false; });
  // Is the picture just drawn more than the clear colour? A few rows of the drawing buffer, read right after the draw
  // (asked by health() until a varied picture is seen once): the clear colour alone means the world's draws were all
  // skipped, whatever skipped them (a dark place drawn dark is not the clear colour). -> true | false
  let drawnAsked = false, drawnLast = null, drawnSeen = false;
  const _rowPx = { buf: null, w: 0 };
  function pictureVaried() {
    const gl = renderer.getContext(), w = gl.drawingBufferWidth, hgt = gl.drawingBufferHeight;
    if (!w || !hgt) return null;
    if (_rowPx.w !== w) { _rowPx.buf = new Uint8Array(w * 4); _rowPx.w = w; }
    const counts = new Map();
    let n = 0;
    for (let i = 1; i <= ROWS_SAMPLED; i++) {
      gl.readPixels(0, Math.floor((i * hgt) / (ROWS_SAMPLED + 1)), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, _rowPx.buf);
      for (let x = 0; x < w; x += 4) {
        const o = 4 * x, k = ((_rowPx.buf[o] >> 2) << 12) | ((_rowPx.buf[o + 1] >> 2) << 6) | (_rowPx.buf[o + 2] >> 2);
        counts.set(k, (counts.get(k) || 0) + 1); n++;
      }
    }
    let top = 0, topK = 0;
    for (const [k, c] of counts) if (c > top) { top = c; topK = k; }
    const bg = scene.background, near = (v, c) => Math.abs(v - (Math.round(c * 255) >> 2)) <= 1;
    const clear = !!bg?.isColor && near(topK >> 12, bg.r) && near((topK >> 6) & 63, bg.g) && near(topK & 63, bg.b);
    const varied = !(clear && top >= n * FLAT_SHARE);
    if (varied) drawnSeen = true;
    return varied;
  }
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0b0d11");
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 600);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a929c, 0.62 * Math.PI);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 0.5 * Math.PI);
  sun.position.set(0.35, 0.9, 0.5);
  scene.add(sun, sun.target);
  // ---- the desktop's sun and shadows (view/light.js), when the assets site has the render file ---------------------
  const rdoc = look.render || null;
  const noCast = new Set((rdoc && rdoc.shadows && rdoc.shadows.noCast) || []);
  const sunState = { hour: null, cave: 0, share: 0, count: 0, sunK: 1, shadows: !!(rdoc && shadows), travel: [0, -1, 0], strength: 0.8 };
  // the cave count (view/cave.js) from the render file's dark markers (none: the chunks' light cut alone), every 0.1 s as
  // the desktop recounts it
  // the level cut's roof markers (the render file's "cut"; without them the cut goes by the character's height alone)
  const cutCols = rdoc && rdoc.cut && rdoc.cut.runs ? cutColumns(rdoc.cut) : null;
  const darkCols = darkColumns(rdoc && rdoc.dark), caveRule = (rdoc && rdoc.dark && rdoc.dark.rule) || CAVE_RULE;
  let caveClock = 0;
  // the night's and the covers' light come with the torches' light the desktop's nights and covers have, which needs the
  // render file's pieces (the desktop's objects); without them the noon light at every hour and the earlier cover light
  const NIGHT = !!(rdoc && rdoc.torches && rdoc.pieces && rdoc.pieces.boxes);
  // the torches' lights and flames (view/torches.js), with the render file
  const torches = NIGHT ? createTorches(rdoc, scene, TORCH_PAGE) : null;
  // the plain path (plainWorld): the world's materials without the torches' light and the sun's shadows, for a graphics
  // card that refuses those shaders
  let plain = false;
  // a world material lit by the torches too (its own shader changes kept); on the plain path built without them
  const torchy = (mat) => {
    if (!torches) return mat;
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    mat.onBeforeCompile = (s, r) => { if (prev) prev.call(mat, s, r); if (!plain) torchLit(s, torches.lights); };
    mat.customProgramCacheKey = () => `${key ? key.call(mat) : ""}|${plain ? "plain" : "torch"}`;
    return mat;
  };
  // a mesh lit by its own torches, picked as the desktop picks an object's: a chunk's ground or a prop by its piece
  // (torches.js setPiece: nothing before its draw), any other for its own box (torches.js onBefore: before each draw)
  const objLit = (m) => {
    if (!torches) return m;
    const g = m.geometry, pos = g && g.attributes.position;
    if (pos && !g.attributes.aTPiece) g.setAttribute("aTPiece", new THREE.BufferAttribute(new Float32Array(pos.count), 1));   // (0: its own)
    if (m.userData.tOwn !== false) m.onBeforeRender = torches.onBefore;
    else if (m.onBeforeRender === torches.onBefore) m.onBeforeRender = THREE.Object3D.prototype.onBeforeRender;
    return m;
  };
  if (rdoc) {
    renderer.shadowMap.enabled = sunState.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sun.castShadow = sunState.shadows;
    const sh = sun.shadow;
    sh.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    sh.camera.left = sh.camera.bottom = -SHADOW_HALF;
    sh.camera.right = sh.camera.top = SHADOW_HALF;
    sh.camera.near = 1;
    sh.camera.far = 2 * SHADOW_BACK;
    sh.bias = -0.0004;
    sh.normalBias = 0.02;
  }
  const world = new THREE.Group();
  world.scale.z = -1;   // game axes: x east, y up, z north
  scene.add(world);
  const groundG = new THREE.Group(), entG = new THREE.Group(), markG = new THREE.Group();
  world.add(groundG, entG, markG);
  // the desktop's level cut and see-through per material (view/levels.js), when the assets site has the shading table;
  // without it (an older assets site) the page's earlier look: a flat cut plane and the cover hole
  const shading = look.shading || null;
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
  const clip = shading ? [] : [cut];
  const lvU = { uLvHidden: { value: OPEN }, uLvBlock: { value: OPEN }, uLvRes: { value: new THREE.Vector2(1, 1) }, uLvOn: { value: 1 } };
  const lvTarget = { hidden: OPEN, block: OPEN };
  let lvStandY = NaN;   // (our own height, as the levels were asked for: the creatures' cut)
  // a material drawn with the desktop's level test: sh (levels.js shadingOf), the texture's coordinate when it has one
  const lvOwnOf = new WeakMap();   // a leveled material -> its own uniforms (a fading part's clip moves its uLvClip)
  function leveled(mat, sh, withMap) {
    const own = { uLvA: { value: new THREE.Vector4(...sh.a) }, uLvB: { value: new THREE.Vector4(...sh.b) }, uLvClip: { value: sh.clip },
      uLvTex: { value: new THREE.Vector2(1, 1) } };
    lvOwnOf.set(mat, own);
    mat.onBeforeCompile = (s) => {
      if (withMap && mat.map?.image) own.uLvTex.value.set(mat.map.image.width || 1, mat.map.image.height || 1);
      Object.assign(s.uniforms, lvU, own);
      s.vertexShader = "varying vec3 vLvWorld;\n" + s.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\n  vLvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      s.fragmentShader = GLSL_HEAD + "\n" + s.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>" + glslTest(withMap ? "vMapUv" : null));
    };
    mat.customProgramCacheKey = () => (withMap ? "lv-tex" : "lv-px");
    mat.userData.shading = sh;
    return torchy(mat);
  }
  const groundMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, clippingPlanes: clip });
  const waterMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false, clippingPlanes: clip });
  const waterC = new THREE.MeshLambertMaterial({ color: "#3d7fd0", flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.7, depthWrite: false, clippingPlanes: clip });
  if (shading) {   // (the light look's ground and water: the desktop's default numbers, the water's cut only)
    const water = shadingOf({ textures: { w: ["water", 0, 0, 0, 0] } }, "w");
    leveled(waterMat, water, false);
    leveled(waterC, water, false);
  }
  const modelMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  // ---- the desktop's water (view/water.js), with the render file: each water texture's material, a second material's
  // cells by name; the map's solid cubes round the character for the foam
  const wU = waterUniforms();
  wU.uLvHidden = lvU.uLvHidden;
  const waterCells = new Map();   // "x,z" -> that cell's material numbers (a second material on the same texture)
  for (const m of Object.values((rdoc && rdoc.water && rdoc.water.cellMaterials) || {})) for (const [x, , z] of m.cells) waterCells.set(`${x},${z}`, m);
  const solid = { cellAt: null, at: null, ver: -1, t: 0, tex: null };
  // The foam's depth: the frame's own depth copied into a texture once a frame, just before the first water sheet is
  // drawn (the sheets are drawn after everything solid: their renderOrder), for the water's shader to read behind its
  // surface. ok: null not tried yet, true the browser hands the depth over, false it does not (the cubes' walk then).
  const foamDepth = { rt: null, ok: null, stamp: -1, frame: 0, checks: 0 };
  function depthFrame() {
    const on = !solid.off && foamDepth.ok !== false && look.mode === "full" && waterLook;
    wU.uWDepthOn.value = on ? 1 : 0;
    foamDepth.frame++;
    if (!on) return;
    renderer.getDrawingBufferSize(_buf);
    const w = Math.max(1, _buf.x), h = Math.max(1, _buf.y);
    if (!foamDepth.rt || foamDepth.rt.width !== w || foamDepth.rt.height !== h) {
      foamDepth.rt?.depthTexture?.dispose(); foamDepth.rt?.dispose();
      const dt = new THREE.DepthTexture(w, h);
      dt.format = THREE.DepthStencilFormat; dt.type = THREE.UnsignedInt248Type;
      dt.magFilter = dt.minFilter = THREE.NearestFilter;
      foamDepth.rt = new THREE.WebGLRenderTarget(w, h, { depthTexture: dt, depthBuffer: true, stencilBuffer: true, generateMipmaps: false });
      renderer.initRenderTarget(foamDepth.rt);
      wU.uWDepth.value = dt;
    }
    wU.uWRes.value.set(w, h);
    wU.uWNearFar.value.set(camera.near, camera.far);
  }
  // (a water sheet's material's onBeforeRender: the first one of a frame copies the depth drawn so far)
  function snapDepth(r, _scene, cam) {
    if (wU.uWDepthOn.value < 0.5 || foamDepth.stamp === foamDepth.frame || cam !== camera || r.getRenderTarget() !== null || !foamDepth.rt) return;
    foamDepth.stamp = foamDepth.frame;
    const gl = r.getContext(), fb = r.properties.get(foamDepth.rt).__webglFramebuffer, w = foamDepth.rt.width, h = foamDepth.rt.height;
    if (!fb) { foamDepth.ok = false; wU.uWDepthOn.value = 0; return; }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (foamDepth.checks < 3) {   // (the first frames: whether the browser took the copy)
      foamDepth.checks++;
      if (gl.getError() !== gl.NO_ERROR) { foamDepth.ok = false; wU.uWDepthOn.value = 0; console.warn("water foam: no frame depth here, the cubes' walk instead"); }
      else if (foamDepth.checks === 3) foamDepth.ok = true;
    }
  }
  function waterOf(n, tex) {
    if (!rdoc || !rdoc.water) return null;
    let p = rdoc.water.textures[tex] || null;
    const pos = n.geometry.attributes.position;
    if (pos && pos.count >= 3 && waterCells.size) {   // (its first triangle's middle, inside one cell: the sheet is one material's)
      n.updateWorldMatrix(true, false);
      const v = new THREE.Vector3();
      for (let i = 0; i < 3; i++) v.add(new THREE.Vector3().fromBufferAttribute(pos, n.geometry.index ? n.geometry.index.getX(i) : i));
      v.multiplyScalar(1 / 3).applyMatrix4(n.matrixWorld);
      const c = waterCells.get(`${Math.round(v.x)},${Math.round(v.z)}`);   // (the chunk not in the world yet: game axes)
      if (c && c.tex === tex) p = c;
    }
    return p;
  }
  // The waterfalls (view/falls.js: the render file's "falls"): their sheets wear the water's material in its waterfall
  // way, lit by the torches and reading the foam's depth as the water does; they cast and take no shadow, as the water.
  const falls = rdoc && rdoc.falls ? createFalls(rdoc, scene, {
    material: (i, p) => {
      const m = torchy(waterMaterial(p, renderTexture(rdoc.base, p.main.tex), rdoc.base, wU, { fall: true }));
      m.onBeforeRender = snapDepth;
      return m;
    },
    setup: (m) => { m.castShadow = false; m.receiveShadow = false; return objLit(m); },
  }) : null;
  // the event's snow (view/snow.js): off until the server's WorldEffects says it falls; in the game's axes, round the player
  const snow = createSnow(world, { count: snowCount });
  const _snowBuf = new THREE.Vector2();
  // the solid cubes' texture round the character, built again when it moved 16 cells or the ground changed (at most
  // twice a second)
  function solidFrame() {
    if (!solid.cellAt || !rdoc || !rdoc.water || look.mode !== "full") return;   // (the light look's water is the still sheet)
    if (solid.off || foamDepth.ok !== false) { wU.uWOn.value = 0; return; }   // (no foam asked, or the frame's depth gives it: no cubes)
    const now = performance.now();
    const far = !solid.at || Math.abs(S.x - solid.at[0]) > 16 || Math.abs(S.z - solid.at[2]) > 16 || Math.abs(S.y - solid.at[1]) > 4;
    if (!(far || solid.ver !== groundVer) || now - solid.t < 500) return;
    solid.t = now; solid.ver = groundVer; solid.at = [S.x, S.y, S.z];
    const b = solidBlock(solid.cellAt, (k) => k !== K.water && k !== K.hidden, S.x, S.y + STAND, S.z);
    if (!solid.tex) {
      solid.tex = new THREE.Data3DTexture(b.data, SOLID_W, SOLID_W, SOLID_H);
      solid.tex.format = THREE.RedFormat; solid.tex.type = THREE.UnsignedByteType;
      solid.tex.magFilter = solid.tex.minFilter = THREE.NearestFilter; solid.tex.unpackAlignment = 1;
      wU.uWSolid.value = solid.tex;
    } else solid.tex.image.data.set(b.data);
    solid.tex.needsUpdate = true;
    wU.uWOrigin.value.set(...b.origin);
    wU.uWOn.value = solid.off ? 0 : 1;
    solid.ms = performance.now() - now;
  }

  const S = { x: 0, y: 0, z: 0, yaw: 0, zoom: 1 };
  // a mesh of the light look: it takes the sun's shadow and, unless water, casts one (with the render file only)
  const shade = (m, cast) => { m.castShadow = !!rdoc && cast; m.receiveShadow = !!rdoc; return objLit(m); };

  // ---- ground --------------------------------------------------------------------------------------------------------
  const meshes = new Map();   // chunk key -> Object3D
  function buildB(g) {
    const grp = new THREE.Group();
    grp.position.set(...g.translation);
    grp.scale.set(...g.scale);
    for (const p of g.prims) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(p.position.array, p.position.stride), 3, 0, false));
      geo.setAttribute("color", new THREE.BufferAttribute(p.color.array, 4, true));
      geo.setIndex(new THREE.BufferAttribute(p.index.array, 1));
      geo.computeBoundingSphere();
      grp.add(shade(new THREE.Mesh(geo, p.material === "water" ? waterMat : groundMat), p.material !== "water"));
    }
    return grp;
  }
  // the server's grid as blocks: a box per solid cube (faces against another box left out), slopes as wedges, water a sheet
  function buildC(c) {
    const P = [], C = [], WP = [], solid = new Map();
    for (const cell of c.cells.values()) for (const cube of cell.cubes)
      if (cube.kind !== K.water && cube.kind !== K.hidden) solid.set(`${cell.x},${cube.y},${cell.z}`, KINDS[cube.kind]);
    const quad = (a, b, cc, d, col) => { P.push(...a, ...b, ...cc, ...a, ...cc, ...d); for (let i = 0; i < 6; i++) C.push(...col); };
    for (const cell of c.cells.values()) {
      const { x, z } = cell, x0 = x - 0.5, x1 = x + 0.5, z0 = z - 0.5, z1 = z + 0.5;
      for (const cube of cell.cubes) {
        const kind = KINDS[cube.kind], y = cube.y, y0 = y - 1;
        if (kind === "water") {
          if (!cell.cubes.some((o) => o.y === y + 1 && o.kind === K.water)) { const w = y - 0.2; WP.push(x0, w, z0, x1, w, z0, x1, w, z1, x0, w, z0, x1, w, z1, x0, w, z1); }
          continue;
        }
        if (kind === "hidden") continue;
        const top = rgb(KIND_RGB[kind] || KIND_RGB.other), side = top.map((v) => v * 0.8), r = RISE[kind];
        if (r && !solid.has(`${x},${y + 1},${z}`)) {
          const hh = (cx, cz) => y0 + Math.min(1, Math.max(0, (cx - x) * r[0] + (cz - z) * r[1] + 0.5));
          const cs = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], tp = cs.map(([cx, cz]) => [cx, hh(cx, cz), cz]);
          quad(tp[0], tp[1], tp[2], tp[3], top);
          for (let i = 0; i < 4; i++) {
            const [ax, az] = cs[i], [bx, bz] = cs[(i + 1) % 4], ha = hh(ax, az), hb = hh(bx, bz);
            if (Math.max(ha, hb) - y0 > 0.01) quad([ax, y0, az], [bx, y0, bz], [bx, hb, bz], [ax, ha, az], side);
          }
          continue;
        }
        if (!solid.has(`${x},${y + 1},${z}`) || RISE[solid.get(`${x},${y + 1},${z}`)]) quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], top);
        for (const [dx, dz, a, b] of [[0, -1, [x0, z0], [x1, z0]], [1, 0, [x1, z0], [x1, z1]], [0, 1, [x1, z1], [x0, z1]], [-1, 0, [x0, z1], [x0, z0]]]) {
          const nb = solid.get(`${x + dx},${y},${z + dz}`);
          if (nb && !RISE[nb]) continue;
          quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y, b[1]], [a[0], y, a[1]], side);
        }
      }
    }
    const grp = new THREE.Group();
    if (P.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      grp.add(shade(new THREE.Mesh(geo, groundMat), true));
    }
    if (WP.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(WP, 3));
      geo.computeVertexNormals();
      grp.add(shade(new THREE.Mesh(geo, waterC), false));
    }
    return grp;
  }
  // ---- the looks: "full" (the client's own ground, caves and props with the game's textures: <base>/<a>_<b>.glb.gz,
  // compressed glTF, decided 2026-11-27) where a chunk has it, else the Simplified ground (b/) or the grid's blocks (c/);
  // "simplified": the light one (low-end machines), a toggle
  const lookStats = { loaded: 0, missing: 0, bytes: 0, ms: [] };
  const fulls = new Map();   // chunk key -> Object3D (loaded), null (loading), false (none)
  // (bumped whenever a chunk's drawn ground changes: its full look come in, the look switched, a chunk added or dropped;
  // a body's lift is looked up again then)
  let groundVer = 0;
  // (look.store: the assets site's full look through the browser's cache, world/assets-cache.js)
  let gltf = null;
  async function loader() {
    if (!gltf) gltf = (async () => {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import("three/addons/loaders/GLTFLoader.js"), import("three/addons/libs/meshopt_decoder.module.js")]);
      const manager = new THREE.LoadingManager();
      manager.setURLModifier((u) => look.store?.blobFor(u) || u);   // (the full look's textures: from the store's cache)
      const l = new GLTFLoader(manager);
      l.setMeshoptDecoder(MeshoptDecoder);
      return l;
    })();
    return gltf;
  }
  // the snow lying on Basile (view/snowcover.js): each full-look mesh with a twin split by the city's cells while on
  const coverLoader = new THREE.TextureLoader();
  coverLoader.setCrossOrigin("anonymous");
  let snowWant = false, snowCity = false;   // the falling snow: the server's bit 0, and its bit 2 (Basile only: the frame looks where we stand)
  const snowCover = createSnowCover(look.snowPack, (url) => {
    const t = coverLoader.load(url);
    t.colorSpace = THREE.NoColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.flipY = false;   // (as the glTF's own textures: its UVs count from the image's top)
    return t;
  }, (mat, map, tex) => {   // (a copy of a full-look material drawing the twin, made as the scene makes its own)
    const c = mat.clone(); c.map = map; c.onBeforeCompile = mat.onBeforeCompile; c.customProgramCacheKey = mat.customProgramCacheKey;
    c.userData = { ...mat.userData, snowTwin: true }; c.onBeforeRender = mat.onBeforeRender; c.needsUpdate = true;
    return c;
  });
  // the general head pieces (view/outfitcaps.js: the assets site's "pieces" folder; none: no piece is drawn)
  const caps = createCaps({ THREE, base: look.pieces || null, loader, paint: (src, colors) => {   // (stage 3: a piece in the wearer's colours)
    const out = new THREE.MeshLambertMaterial({ map: src.map || null, side: THREE.DoubleSide });
    if (src.aoMap) { out.aoMap = src.aoMap; tinted(out, (colors && colors.length === 5 ? colors : [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]])); }
    return out;
  } });

  // tex: the texture's name in the chunk (the shading table's key)
  function fullMaterial(m, hasColor, tex = null) {
    if (m.map) {
      m.map.colorSpace = THREE.NoColorSpace;   // (the texture's bytes as they are, like the ground's colours)
      m.map.magFilter = m.map.minFilter = THREE.NearestFilter;   // (pixel art: no blur, no mipmaps)
      m.map.generateMipmaps = false;
    }
    const out = new THREE.MeshLambertMaterial({ map: m.map || null, color: m.color, vertexColors: hasColor, side: THREE.DoubleSide,
      alphaTest: m.alphaTest || 0, transparent: m.transparent, opacity: m.opacity, depthWrite: !m.transparent, clippingPlanes: clip });
    if (shading) leveled(out, shadingOf(shading, tex), !!out.map);
    else holed(out, m.name === "crown");
    if (out.map && tex) { out.userData.tex = tex; snowCover.addMaterial(out, tex); }
    return out;
  }
  // a chunk's material -> its texture's name (the glTF's own image URI: "tex/<sha16>.<ext>")
  function texOf(g, material) {
    const a = g.parser?.associations?.get(material), j = g.parser?.json;
    const i = a?.materials;
    if (i == null || !j) return null;
    const ti = j.materials?.[i]?.pbrMetallicRoughness?.baseColorTexture?.index;
    const src = ti != null ? j.textures?.[ti]?.source : null;
    return src != null ? texName(j.images?.[src]?.uri) : null;
  }
  // ---- the chests' lids (world/lids.js): a chunk's merged mesh has its props without their lids; each lid is its own model
  // (the assets site's lids file), set on its prop's place in the chunk and swung about its pivot when the chest opens.
  // A chest's contents (what lies under its lid) the same, when the lids file has them: drawn on the prop's place, not
  // swung, and hidden once a lid that stays open has waited its half second, as the desktop does (world/lids.js
  // contentsShown); an ordinary open of that chest later draws them again
  const lidDoc = look.lids || null;
  const lidRows = lidDoc ? lidsByChunk(lidDoc) : new Map();
  const lidProtos = new Map();      // prefab index -> Promise of {meshes: [{geo, mat, tex}]} or null
  const lidDrawn = new Map();       // row index -> {group, info, key}: the lids drawn now
  const lidSwing = new Map();       // row index -> seconds since its chest's effect
  const lidStay = new Set();        // the rows whose lid stays open after this swing (a quest chest's first open)
  let lidTick = 0;                  // (counts the frames a lid moved: the tests' proof)
  const contProtos = new Map();     // prefab index -> Promise of its contents' {meshes, info} or null
  async function lidProto(i, doc = lidDoc, protos = lidProtos, part = "glb") {
    if (!protos.has(i)) protos.set(i, (async () => {
      const info = Object.values(doc.prefabs)[i];
      if (!info?.[part]) return null;
      const url = new URL(`${info[part]}.glb.gz`, doc.base).href;
      const r = await fetch(url);
      if (!r.ok) return null;
      const buf = await unpack(new Uint8Array(await r.arrayBuffer()));
      const l = await loader();
      const g = await new Promise((ok, bad) => l.parse(buf, url.slice(0, url.lastIndexOf("/") + 1), ok, bad));
      const meshes = [];
      g.scene.updateMatrixWorld(true);
      // (the file's positions are quantized: each mesh node carries the scale and offset that undo it)
      g.scene.traverse((n) => { if (n.isMesh) meshes.push({ geo: n.geometry, src: n.material, tex: texOf(g, n.material), matrix: n.matrixWorld.clone() }); });
      return { meshes, info };
    })().catch((e) => { console.warn("lid", part, i, e); return null; }));
    return protos.get(i);
  }
  // a model's meshes as drawn pieces under `parent` (a lid's or its contents')
  function lidPieces(parent, proto, key) {
    for (const m of proto.meshes) {
      const n = new THREE.Mesh(m.geo.clone(), fullMaterial(m.src, !!m.geo.attributes.color, m.tex));
      n.matrixAutoUpdate = false;
      n.matrix.copy(m.matrix);
      n.userData.tex = m.tex;
      n.castShadow = !!rdoc && !noCast.has(m.tex);
      n.receiveShadow = !!rdoc;
      torches?.setPiece(n, "full", key, m.tex);
      objLit(n);
      parent.add(n);
    }
  }
  async function addLids(key, root) {
    const rows = lidRows.get(key);
    const baked = [], bakedC = [];   // (the chunk file's own shut lids and contents: dropped when the lids file's models are drawn in their place)
    root.traverse((n) => { if (n.isMesh && n.material?.userData?.lid) baked.push(n); else if (n.isMesh && n.material?.userData?.contents) bakedC.push(n); });
    if (!rows || !baked.length) return;
    // (every model first: one that does not come leaves the chunk's own shut lids as they are)
    const protos = await Promise.all(rows.map((i) => lidProto(lidDoc.instances[i][0])));
    if (protos.some((p) => !p)) return;
    // (the contents: drawn from the lids file only when every model it names came, else the chunk's own stay)
    const named = rows.map((i) => !!Object.values(lidDoc.prefabs)[lidDoc.instances[i][0]]?.contents);
    let conts = bakedC.length && named.some(Boolean) ? await Promise.all(rows.map((i, k) => (named[k] ? lidProto(lidDoc.instances[i][0], lidDoc, contProtos, "contents") : null))) : null;
    if (conts && conts.some((p, k) => named[k] && !p)) conts = null;
    for (const n of baked) { n.parent.remove(n); n.geometry.dispose(); }
    if (conts) for (const n of bakedC) { n.parent.remove(n); n.geometry.dispose(); }
    rows.forEach((i, k) => {
      const row = lidDoc.instances[i], proto = protos[k];
      const holder = new THREE.Group();
      holder.position.set(row[1], row[2], row[3]);
      holder.rotation.set((row[4] * Math.PI) / 180, (row[5] * Math.PI) / 180, (row[6] * Math.PI) / 180, "YXZ");
      const lid = new THREE.Group();
      lid.matrixAutoUpdate = false;
      lidPieces(lid, proto, key);
      holder.add(lid);
      let contents = null;
      if (conts?.[k]) { contents = new THREE.Group(); contents.name = "contents"; lidPieces(contents, conts[k], key); holder.add(contents); }
      root.add(holder);
      lidDrawn.set(i, { group: lid, holder, info: proto.info, key, contents, emptied: false });
    });
  }
  function dropLids(key) {
    for (const [i, d] of lidDrawn) if (d.key === key) { lidDrawn.delete(i); lidSwing.delete(i); lidStay.delete(i); }
  }
  // the row of the lid at an effect's place
  function lidRowAt2(pos) {
    if (!lidDoc || !pos) return -1;
    return lidRowAt(lidDoc, lidRows.get(lidChunkKey(pos.x, pos.z)), pos);
  }
  function lidNow(i) {   // a lid at its pose now: its swing's angle, or shut
    const d = lidDrawn.get(i);
    if (!d) return;
    const t = lidSwing.get(i), stay = lidStay.has(i);
    const a = t == null ? { angle: 0, done: true } : lidAngle(d.info.deg, t, stay);
    d.angle = stay && d.emptied ? d.info.deg : a.angle;
    d.group.matrix.fromArray(swingMatrix(d.info.pivot, d.info.axis, d.angle));
    d.group.matrixWorldNeedsUpdate = true;
    // (a lid that stays open: its contents go once its wait is over; its swing keeps ticking until then)
    if (t != null && stay && t >= HOLD_S) d.emptied = true;
    if (d.contents) d.contents.visible = contentsShown(d.emptied);
    if (a.done && !(stay && !d.emptied)) lidSwing.delete(i);
  }
  function openLid(pos, o = {}) {   // the server said the chest at `pos` opened (o.stay: it stays open)
    const i = lidRowAt2(pos);
    if (i < 0 || !lidDrawn.has(i)) return false;
    if (o.stay) lidStay.add(i); else { lidStay.delete(i); lidDrawn.get(i).emptied = false; }   // (an ordinary open: the contents are back)
    lidSwing.set(i, 0);
    lidNow(i);
    return true;
  }
  function tickLids(dt) {
    for (const i of [...lidSwing.keys()]) { lidSwing.set(i, lidSwing.get(i) + dt); lidNow(i); lidTick++; }
  }
  // the lid at an effect's place for the sound's side: {open, close} sound ids (a lid of an older chunk file counts too)
  function lidInfoAt(pos) {
    const i = lidRowAt2(pos);
    if (i < 0) return null;
    const info = Object.values(lidDoc.prefabs)[lidDoc.instances[i][0]];
    return info ? { open: info.open, close: info.close, row: i } : null;
  }
  // ---- the doors' leaves (world/doors.js): as the lids, each leaf its own model (the assets site's doors file) set on its
  // door's place in the chunk; each frame a leaf opens while a body stands by its door and shuts when none does
  const doorDoc = look.doors || null;
  const doorRows = doorDoc ? lidsByChunk(doorDoc) : new Map();
  const doorProtos = new Map();     // prefab index -> Promise of {meshes, info} or null
  const doorDrawn = new Map();      // row index -> {group, holder, info, key, row, centre, angle, side, held}
  let doorTick = 0;                 // (counts the frames a leaf moved: the tests' proof)
  async function addDoors(key, root) {
    const rows = doorRows.get(key);
    const baked = [];   // (the chunk file's own shut leaves: dropped when the doors file's models are drawn in their place)
    root.traverse((n) => { if (n.isMesh && n.material?.userData?.door) baked.push(n); });
    if (!rows || !baked.length) return;
    const protos = await Promise.all(rows.map((i) => lidProto(doorDoc.instances[i][0], doorDoc, doorProtos)));
    if (protos.some((p) => !p)) return;
    for (const n of baked) { n.parent.remove(n); n.geometry.dispose(); }
    rows.forEach((i, k) => {
      const row = doorDoc.instances[i], proto = protos[k];
      const holder = new THREE.Group();
      holder.position.set(row[1], row[2], row[3]);
      holder.rotation.set((row[4] * Math.PI) / 180, (row[5] * Math.PI) / 180, (row[6] * Math.PI) / 180, "YXZ");
      const leaf = new THREE.Group();
      leaf.matrixAutoUpdate = false;
      const box = new THREE.Box3();
      for (const m of proto.meshes) {
        const n = new THREE.Mesh(m.geo.clone(), fullMaterial(m.src, !!m.geo.attributes.color, m.tex));
        n.matrixAutoUpdate = false;
        n.matrix.copy(m.matrix);
        n.userData.tex = m.tex;
        n.castShadow = !!rdoc && !noCast.has(m.tex);
        n.receiveShadow = !!rdoc;
        torches?.setPiece(n, "full", key, m.tex);
        objLit(n);
        leaf.add(n);
        n.geometry.computeBoundingBox();
        box.union(n.geometry.boundingBox.clone().applyMatrix4(m.matrix));
      }
      holder.add(leaf);
      root.add(holder);
      const c = box.getCenter(new THREE.Vector3());
      doorDrawn.set(i, { group: leaf, holder, info: proto.info, key, row, centre: [c.x, c.y, c.z], angle: 0, side: 1, sided: false, held: false });
    });
  }
  function dropDoors(key) {
    for (const [i, d] of doorDrawn) if (d.key === key) doorDrawn.delete(i);
  }
  function doorPose(d) {
    const axis = d.info.upward ? d.info.right : d.info.axis;
    d.group.matrix.fromArray(swingMatrix(d.info.pivot, axis, d.side * d.angle));
    d.group.matrixWorldNeedsUpdate = true;
  }
  // every drawn door near our character: the bodies by it (their points in its frame, the nearest first) -> its next pose
  const DOOR_NEAR = 24;   // (cells from our character: the doors farther off keep their pose until it comes near)
  function tickDoors() {
    if (!doorDrawn.size) return;
    const me = [...ents.values()].find((it) => it.kind === "me")?.shown;
    const bodies = [...ents.values()].map((it) => it.shown).filter(Boolean);
    for (const d of doorDrawn.values()) {
      const r = d.row;
      if (me && Math.abs(r[1] - me.x) > DOOR_NEAR && Math.abs(r[3] - me.z) > DOOR_NEAR && !d.angle) continue;
      const by = bodies.filter((p) => byDoor(r, d.info, p)).map((p) => toDoorFrame(r, p))
        .sort((a, b) => Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2]));
      const next = doorFrame(d, d.info, by, d.centre);
      if (next.angle !== d.angle || next.side !== d.side) { Object.assign(d, next); doorPose(d); doorTick++; } else Object.assign(d, { held: next.held, sided: next.sided });
    }
  }
  // the server let a player through the door at `pos` (its door effect): open at once (its side, or away from our character the first
  // time); shut as usual once nobody is by it
  function useDoor(pos) {
    if (!doorDoc || !pos) return false;
    const i = doorRowAt(doorDoc, doorRows.get(lidChunkKey(pos.x, pos.z)), pos), d = doorDrawn.get(i);
    if (!d) return false;
    const me = [...ents.values()].find((it) => it.kind === "me")?.shown;
    if (!d.sided && me) Object.assign(d, { side: doorFrame({ angle: 0 }, { ...d.info, locked: 0 }, [toDoorFrame(d.row, me)], d.centre).side, sided: true });
    Object.assign(d, { angle: DOOR_DEG, held: true });
    doorPose(d);
    return true;
  }
  // the leaves near (x, z) within r cells: [{x, z, angle (degrees, 0 shut), side, locked, row}] (the tests)
  // the leaf's middle in the world now (x, z): which way it swung (the tests)
  function leafAt(d) {
    const v = new THREE.Vector3(...d.centre).applyMatrix4(d.group.matrix);
    d.holder.updateMatrix();
    v.applyMatrix4(d.holder.matrix);
    return [Math.round(v.x * 100) / 100, Math.round(v.z * 100) / 100];
  }
  function doorsNear(x, z, r = 2) {
    return [...doorDrawn].filter(([, d]) => Math.hypot(d.row[1] - x, d.row[3] - z) <= r)
      .map(([i, d]) => ({ x: d.row[1], z: d.row[3], angle: d.angle, side: d.side, locked: !!d.info.locked, row: i, leaf: leafAt(d) }));
  }
  // The game's hole through a tree crown in front of its character (MeshHider; ogsdk.render's HOLE_R): a crown's pixels
  // nearer the camera than the character, within the radius of the character's point on the screen, are not drawn
  // (the outer 15% dithered). One set of uniforms for every crown, set each frame.
  // The same, smaller, for every other cover between the camera and the character (a wall, a cabin, a mast): the game
  // dithers such covers around its character so it is never lost behind them. Its exact rule is not in our notes; here
  // a part ABOVE the character's feet and nearer the camera than it, within COVER_R of its point on the screen, is not
  // drawn, its rim dithered (the floor it stands on and anything lower stay).
  const HOLE_R = 450;   // px at 1080 high
  const COVER_R = 170;  // px at 1080 high, at the game's zoom
  const hole = { uHolePx: { value: new THREE.Vector2(-1e4, -1e4) }, uHoleR: { value: 0 }, uHoleDepth: { value: 0 },
    uEye: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3(0, 0, -1) }, uCoverR: { value: 0 }, uFeetY: { value: -1e4 } };
  function holed(mat, crown = false) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, hole);
      sh.vertexShader = "varying vec3 vHoleWorld;\n" + sh.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\n  vHoleWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = "varying vec3 vHoleWorld;\nuniform vec2 uHolePx; uniform float uHoleR; uniform float uHoleDepth;\n" +
        "uniform vec3 uEye; uniform vec3 uFwd; uniform float uCoverR; uniform float uFeetY;\n" + sh.fragmentShader.replace("#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  if (dot(vHoleWorld - uEye, uFwd) < uHoleDepth${crown ? "" : " && vHoleWorld.y > uFeetY + 0.35"}) {
    float hr = ${crown ? "uHoleR" : "uCoverR"};
    float hd = distance(gl_FragCoord.xy, uHolePx);
    if (hd < hr * 0.85) discard;
    if (hd < hr && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard;
  }`);
    };
    mat.customProgramCacheKey = () => (crown ? "crown-hole" : "cover-hole");
  }
  // (the light look's ground has no texture to look up: the cut, and block offset 1 as most of the client's materials,
  // which never see through: it shows no more than the desktop)
  if (shading) leveled(groundMat, shadingOf({ textures: { g: ["std", 0, 1, 1, 0.001] } }, "g"), false);
  else holed(groundMat);
  const _v = new THREE.Vector3(), _buf = new THREE.Vector2();
  let cover = true;   // the cover hole on (setCover(false): the before picture)
  function placeHole() {
    const feet = new THREE.Vector3(S.x, S.y + 1.0, -S.z);   // (the character's middle, world space: z mirrored)
    camera.getWorldDirection(hole.uFwd.value);
    hole.uEye.value.copy(camera.position);
    hole.uHoleDepth.value = _v.copy(feet).sub(camera.position).dot(hole.uFwd.value);
    renderer.getDrawingBufferSize(_buf);
    const p = feet.clone().project(camera);
    hole.uHolePx.value.set((p.x + 1) / 2 * _buf.x, (p.y + 1) / 2 * _buf.y);
    hole.uHoleR.value = HOLE_R * _buf.y / 1080;
    hole.uCoverR.value = (cover ? COVER_R : 0) * _buf.y / 1080 / Math.max(0.6, S.zoom);   // (closer in, the character is bigger)
    hole.uFeetY.value = S.y;
  }
  // ---- the desktop's grass (view/grass.js), with the grass file: each chunk's blades grown on the page, in place of the
  // grass cards its full look came with (the full look's own material for their textures: the cut, the lights)
  const grass = look.grass && shading ? createGrass(look.grass, (map, color, alpha, tex) => {
    const m = new THREE.MeshLambertMaterial({ map, color, vertexColors: true, side: THREE.DoubleSide, alphaTest: alpha, clippingPlanes: clip });
    const out = leveled(m, shadingOf(shading, tex), true);
    if (tex) out.userData.tex = tex;   // (no snow on the blades: the desktop draws its grass instanced, which its cover never reaches)
    return out;
  }, { thin: look.grassThin || 1 }) : null;
  let grassOn = true;   // (setGrass(false): the cards the full look came with, the before picture)
  async function growGrass(key, root) {
    const cards = [];
    root.traverse((n) => { if (n.isMesh && n.userData.grassCard) cards.push(n); });
    const g = await grass.build(key).catch((e) => { console.warn("grass", key, e); return false; });   // (false: its textures did not come: the cards stay)
    if (g) {
      g.traverse((n) => {
        if (!n.isMesh) return;
        n.castShadow = false;   // (the desktop's blades cast none and take the shadows)
        n.receiveShadow = !!rdoc;
        torches?.setPiece(n, "full", key, n.userData.tex || null);
        objLit(n);
      });
      root.add(g);
    }
    root.userData.grass = { blades: g || null, cards: g === false ? [] : cards };
    if (g !== false) for (const n of cards) n.visible = !grassOn;
    if (g) g.visible = grassOn;
  }
  async function loadFull(key) {
    const t0 = performance.now();
    const packed = await look.store.chunk(key);
    lookStats.bytes += packed.byteLength;
    const buf = await unpack(packed);
    await look.store.textures(glbJson(buf));
    const l = await loader();
    const url = look.store.chunkUrl(key);
    const g = await new Promise((ok, bad) => l.parse(buf, url.slice(0, url.lastIndexOf("/") + 1), ok, bad));
    const crowns = [];
    g.scene.traverse((n) => {
      if (!n.isMesh) return;
      const crown = n.material.name === "crown", tex = texOf(g, n.material), water = n.material.name === "water";
      const wp = water ? waterOf(n, tex) : null;
      if (wp) {   // (the earlier still sheet kept beside it: setWaterLook(false), the tests' before and cost)
        const plain = fullMaterial(n.material, !!n.geometry.attributes.color, tex);
        n.material = torchy(waterMaterial(wp, plain.map, rdoc.base, wU));
        n.userData.water = { look: n.material, plain };
        n.renderOrder = 1; n.material.onBeforeRender = snapDepth;   // (after everything solid: the foam's depth is copied before the first sheet)
        if (!waterLook) n.material = plain;
      } else { const lidPart = n.material.name === "lid", doorPart = n.material.name === "door", contPart = n.material.name === "contents"; n.material = fullMaterial(n.material, !!n.geometry.attributes.color, tex); if (lidPart) n.material.userData.lid = true; if (doorPart) n.material.userData.door = true; if (contPart) n.material.userData.contents = true; }
      if (crown) { n.userData.crownTex = tex; crowns.push(n); }
      // (the desktop's casters: every texture whose shader has a caster pass and whose renderers cast; the water never;
      // the grass cards are the page's stand-ins for the desktop's grass, which it grows itself: they cast none)
      n.castShadow = !!rdoc && !water && !noCast.has(tex) && shadingOf(shading, tex).kind !== "grass";
      // (the desktop's water shows its sun shadows only faintly: measured at the docks, a pier's shadow on the water
      // is 0.94-0.99 of the open water's colour, against 0.58-0.76 on paving; the page's water takes none)
      n.receiveShadow = !!rdoc && !water;
      torches?.setPiece(n, water ? "own" : "full", key, tex);
      objLit(n);
      if (grass && grass.cardTex.has(tex)) n.userData.grassCard = true;   // (a blade texture: only the cards use them, never a prop)
    });
    if (lidDoc) await addLids(key, g.scene);
    if (doorDoc) await addDoors(key, g.scene);
    if (grass) await growGrass(key, g.scene);
    g.scene.userData.parts = look.hiders && shading ? crowns.flatMap((n) => hiderParts(key, n)) : crowns.flatMap(splitHideable);
    const blades = new Set(); g.scene.userData.grass?.blades?.traverse((n) => blades.add(n));
    // (the cover splits them by the city; not the grass, blades or their stand-in cards, as the desktop's cover never reaches its grass)
    g.scene.traverse((n) => { if (n.isMesh && n.material?.userData?.tex && !blades.has(n) && !n.userData.grassCard) snowCover.addMesh(n); });
    xmasGen.chunkIn(key, g.scene);   // (the stock tree under the Christmas Generator: hidden while it shows)
    lookStats.loaded++;
    lookStats.ms.push(Math.round(performance.now() - t0));
    return g.scene;
  }
  // The game's MeshHider (hider.js): a crown mesh (a chunk's trees, awnings, roofs) taken apart into its props, each its own
  // mesh with its box; hideFrame() hides the ones the camera-to-feet sweep meets, whole.
  function splitHideable(n) {
    const geo = n.geometry, pos = geo.attributes.position, idx = geo.index;
    if (!pos || !idx) return [{ mesh: n, lo: null, hi: null }];
    const flat = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { flat[3 * i] = pos.getX(i); flat[3 * i + 1] = pos.getY(i); flat[3 * i + 2] = pos.getZ(i); }
    const parts = splitParts(flat, idx.array);
    if (!parts || parts.length < 2) { const [p0] = parts || []; return [{ mesh: n, lo: p0 ? p0.lo : null, hi: p0 ? p0.hi : null }]; }
    const out = parts.map((p) => ({ mesh: subMesh(n, p.tris, n.material), lo: p.lo, hi: p.hi }));
    n.parent.remove(n);
    return out;
  }
  // a mesh of some of n's triangles (n's attributes shared), set beside it
  function subMesh(n, tris, material) {
    const geo = n.geometry, idx = geo.index, g2 = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(geo.attributes)) g2.setAttribute(k, a);
    const ix = new Uint32Array(tris.length * 3);
    tris.forEach((t, i) => { ix[3 * i] = idx.array[3 * t]; ix[3 * i + 1] = idx.array[3 * t + 1]; ix[3 * i + 2] = idx.array[3 * t + 2]; });
    g2.setIndex(new THREE.BufferAttribute(ix, 1));
    const m = new THREE.Mesh(g2, material);
    m.position.copy(n.position); m.quaternion.copy(n.quaternion); m.scale.copy(n.scale); m.name = n.name;
    m.castShadow = n.castShadow; m.receiveShadow = n.receiveShadow; m.onBeforeRender = n.onBeforeRender; m.userData.tOwn = n.userData.tOwn; m.renderOrder = n.renderOrder;
    n.parent.add(m);
    return m;
  }
  // The desktop's own fading of props (hider.js), with the assets site's hiders file: a chunk's crown mesh taken apart into its
  // loose pieces, each given to the file's part (a tree's crown, its upper trunk, a roof) whose drawn box holds it; each
  // part a mesh of its own with its own material, drawn by the part's own material's shading row (the table keeps one
  // row a texture, and the Plains tree's upper trunk shares its texture with a grass), whose alpha clip hideFrame moves.
  // The pieces no part holds stay one mesh, never faded (a part with no collider). -> [{ mesh, col, st, was, own, sh }]
  function hiderParts(key, n) {
    const geo = n.geometry, pos = geo.attributes.position, idx = geo.index, rows = look.hiders.chunks[key];
    if (!pos || !idx || !rows) return [];
    n.updateWorldMatrix(true, false);   // (the chunk's own nodes only: it is not in the world yet, so this is game axes)
    const flat = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      _c.fromBufferAttribute(pos, i).applyMatrix4(n.matrixWorld);
      flat[3 * i] = _c.x; flat[3 * i + 1] = _c.y; flat[3 * i + 2] = _c.z;
    }
    const tex = n.userData.crownTex;
    const ia = idx.array;
    const triBox = (t) => {   // (a triangle's box in game axes: a piece two parts share is split by its triangles)
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) {
        const v = flat[3 * ia[3 * t + c] + a];
        if (v < lo[a]) lo[a] = v;
        if (v > hi[a]) hi[a] = v;
      }
      return [lo, hi];
    };
    const { parts, loose } = assignPieces(pieces(flat, ia), rows, tex, 0.02, triBox);
    if (!parts.size) return [];
    const out = [];
    for (const [ri, pcs] of parts) {
      const r = rows[ri], si = r[5][r[0].indexOf(tex)];
      const sh = shadingOf(shading, tex, look.hiders.shading[si] || null);
      const mat = n.material.clone();
      leveled(mat, sh, !!mat.map);
      mat.userData.shading = { ...sh };   // (its own: the press reads the clip it fades to)
      const m = subMesh(n, pcs.flatMap((p) => p.tris), mat);
      // (it casts by its own material too: the Plains tree's upper trunk, a dithered standard material, has a caster pass, while
      // the texture's row (a grass's) said none)
      m.castShadow = !!rdoc && !noCast.has(tex) && sh.kind !== "grass";
      out.push({ mesh: m, col: [r[3], r[4]], st: clipState(sh.clip), was: false, own: lvOwnOf.get(mat), sh: mat.userData.shading });
    }
    if (loose.length) subMesh(n, loose.flatMap((p) => p.tris), n.material);
    n.parent.remove(n);
    return out;
  }
  let hide = true;   // (setHide(false): the before picture)
  const _eye = [0, 0, 0], _feet = [0, 0, 0], _c = new THREE.Vector3(), _box = new THREE.Box3();
  // a hidden part that casts: drawn in the picture with a material that writes nothing, so the sun's shadow pass (which
  // takes its texture, alpha test and sides from the part's material) still draws it, as the desktop's does
  const ghosts = new WeakMap();
  function ghostOf(m) {
    let g = ghosts.get(m);
    if (!g) {
      g = new THREE.MeshBasicMaterial({ map: m.map || null, alphaTest: m.alphaTest || 0, side: m.side, colorWrite: false, depthWrite: false });
      g.shadowSide = m.shadowSide;
      ghosts.set(m, g);
    }
    return g;
  }
  const hiderStats = { parts: 0, blocked: 0, fading: 0 };
  const _swEye = [0, 0, 0], _swFeet = [0, 0, 0];   // (tests: the parts with a collider, blocked now, easing now)
  function hideFrame(dt = 0) {
    _eye[0] = camera.position.x; _eye[1] = camera.position.y; _eye[2] = -camera.position.z;
    _feet[0] = S.x; _feet[1] = S.y; _feet[2] = S.z;
    const mapDrawn = renderer.shadowMap.enabled && renderer.shadowMap.autoUpdate;
    const rule = look.hiders ? { fade: look.hiders.fade ?? HIDER_RULE.fade, blocked: look.hiders.blocked ?? HIDER_RULE.blocked,
      unblocked: look.hiders.unblocked ?? HIDER_RULE.unblocked } : HIDER_RULE;
    const radius = look.hiders?.radius ?? 1;
    // (the desktop's sweep runs from its camera to the character's transform, the server's height: the page's S.y is
    // the ground under it, STAND lower, and the page's eye is placed from that ground, so both ends go up by STAND)
    _swEye[0] = _eye[0]; _swEye[1] = _eye[1] + STAND; _swEye[2] = _eye[2];
    _swFeet[0] = S.x; _swFeet[1] = S.y + STAND; _swFeet[2] = S.z;
    hiderStats.parts = hiderStats.blocked = hiderStats.fading = 0;
    for (const o of fulls.values()) {
      if (!o || !o.visible || !o.userData.parts) continue;
      for (const p of o.userData.parts) {
        if (p.col) {   // (the desktop's own rule: the collider met by the sphere's sweep, the clip eased, nothing hidden whole)
          const blocked = hide && sweepMeets(p.col[0], p.col[1], _swEye, _swFeet, radius);
          const clip = clipStep(p.st, blocked, p.was, dt, rule);
          p.was = blocked;
          p.hidden = blocked;
          if (p.own) p.own.uLvClip.value = clip;
          p.sh.clip = clip;
          hiderStats.parts++;
          if (blocked) hiderStats.blocked++;
          if (p.st.t != null) hiderStats.fading++;
          continue;
        }
        if (!p.lo) continue;
        if (!p.box) {   // (its box in game axes, once its chunk is in the scene: the mesh's own corners through its matrix, z mirrored)
          p.mesh.updateWorldMatrix(true, false);
          _box.makeEmpty();
          for (let i = 0; i < 8; i++) _box.expandByPoint(_c.set(i & 1 ? p.hi[0] : p.lo[0], i & 2 ? p.hi[1] : p.lo[1], i & 4 ? p.hi[2] : p.lo[2]).applyMatrix4(p.mesh.matrixWorld));
          p.box = { lo: [_box.min.x, _box.min.y, -_box.max.z], hi: [_box.max.x, _box.max.y, -_box.min.z] };
        }
        if (!p.mat) p.mat = p.mesh.material;
        p.hidden = hide && crosses(p.box.lo, p.box.hi, _eye, _feet);
        const d = partDraw(p.hidden, mapDrawn && p.mesh.castShadow);
        p.mesh.visible = d.visible;
        p.mesh.material = d.ghost ? ghostOf(p.mat) : p.mat;
      }
    }
  }
  const hasFull = (key) => !!look.store && look.store.has(key);
  function addFull(ch) {
    if (look.mode !== "full" || !hasFull(ch.key) || fulls.has(ch.key)) return;
    fulls.set(ch.key, null);
    loadFull(ch.key).then((obj) => {
      if (!fulls.has(ch.key)) return;
      if (!obj) { fulls.set(ch.key, false); return; }
      fulls.set(ch.key, obj);
      obj.visible = look.mode === "full";
      groundG.add(obj);
      groundVer++;
      const m = meshes.get(ch.key);
      if (m) m.visible = look.mode !== "full";   // (its ground replaced)
    }).catch((e) => { lookStats.missing++; fulls.set(ch.key, false); console.warn("full look", ch.key, e); });
  }
  // the look shown: "full" or "simplified" (each chunk's full object hidden or shown, its B/C mesh the other way)
  function setLook(mode) {
    look.mode = mode;
    groundVer++;
    if (mode === "full") for (const key of meshes.keys()) addFull({ key });
    for (const [key, o] of fulls) if (o) o.visible = mode === "full";
    for (const [key, m] of meshes) m.visible = !(mode === "full" && fulls.get(key));
  }

  function addChunk(ch) {
    addFull(ch);
    torches?.addChunk(ch.key);
    falls?.addChunk(ch.key);
    const old = meshes.get(ch.key);
    if (old) { groundG.remove(old); dispose(old); }
    let m = null;
    try { m = ch.glb ? buildB(parseGlb(ch.glb)) : ch.c ? buildC(ch.c) : null; }
    catch (e) { console.warn("chunk", ch.key, e); m = ch.c ? buildC(ch.c) : null; }
    if (!m) return;
    m.userData.key = ch.key;
    // (the light look's ground: its chunk's ground and underground, as the desktop lights them; its water its own)
    if (torches) m.traverse((n) => {
      if (!n.isMesh) return;
      torches.setPiece(n, n.material === waterMat || n.material === waterC ? "own" : "ground", ch.key);
      objLit(n);
    });
    m.visible = !(look.mode === "full" && fulls.get(ch.key));
    meshes.set(ch.key, m);
    groundG.add(m);
    groundVer++;
  }
  function dropChunk(ch) {
    torches?.dropChunk(ch.key);
    falls?.dropChunk(ch.key);
    dropLids(ch.key);
    dropDoors(ch.key);
    const m = meshes.get(ch.key); if (m) { groundG.remove(m); dispose(m); meshes.delete(ch.key); }
    const o = fulls.get(ch.key); if (o) { groundG.remove(o); grass?.drop(o.userData.grass?.blades); o.traverse((n) => { if (n.isMesh) { snowCover.dropMesh(n); const m0 = Array.isArray(n.material) ? n.material[0] : n.material; if (m0?.userData?.tex) snowCover.dropMaterial(m0, m0.userData.tex); } }); dispose(o); } fulls.delete(ch.key);
    xmasGen.chunkOut(ch.key);
  }
  function dispose(o) { o.traverse((n) => { if (n.geometry) n.geometry.dispose(); }); }

  // ---- models ------------------------------------------------------------------------------------------------------
  let index = null;
  const models = new Map();   // actor type -> {geo, scale} | null (none) | Promise
  const byActor = new Map();  // actor type -> objects.json entry
  const objBase = new URL("objects/", mapBase);
  const indexReady = fetch(new URL("objects.json", objBase)).then((r) => r.json()).then((j) => {
    index = j;
    for (const e of Object.values(j.monsters || {})) { const m = /^a(\d+)\./.exec(e.file); if (m) byActor.set(+m[1], e); }
  }).catch(() => { index = { monsters: {} }; });
  function model(actorType) {
    if (models.has(actorType)) return models.get(actorType);
    if (!index) return indexReady.then(() => model(actorType));   // (creatures come before the index: wait for it)
    const e = byActor.get(actorType);
    if (!e) return null;
    const p = fetch(new URL(e.file, objBase)).then((r) => r.arrayBuffer()).then(unpack).then((buf) => {
      const g = parseGlb(buf), pr = g.prims[0], geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(pr.position.array, pr.position.stride), 3, 0, false));
      geo.setAttribute("color", new THREE.BufferAttribute(pr.color.array, 4, true));
      geo.setIndex(new THREE.BufferAttribute(pr.index.array, 1));
      geo.computeBoundingSphere();
      const m = { geo, scale: g.scale, translation: g.translation };
      models.set(actorType, m);
      return m;
    }).catch(() => { models.set(actorType, null); return null; });
    models.set(actorType, p);
    return p;
  }

  // ---- actors: the client's own models from the assets site (kind "actors": a skinned glTF a key, "walk" and "idle"
  // clips; a player outfit's colours tinted in by the character's own five), else the map's static model, else a capsule
  const actorFiles = new Map();   // key -> Promise of {scene, animations} | null
  let skel = null;
  const SkeletonUtils = () => (skel ||= import("three/addons/utils/SkeletonUtils.js"));
  // which file (world/state.js actorKeyOf): a player's "<type>[f]_<level>", one of the server's own creatures' (its model
  // child set to the creature's scale: creatureScale), an NPC's on a player's or its template's body (its own colours), any
  // other actor "<type>"
  // a parked mount whose cart stands there wears its saddles, as on the desktop: its mount's gear file (view/gear.js), or null
  function parkedGearKey(e) {
    const g = e.kind === "mount" && e.cart ? look.carts?.mounts?.[e.cart.mountId]?.gear : null;
    return g && look.actors?.has(g) ? g : null;
  }
  function actorKey(e) {
    const store = look.actors;
    return store ? actorKeyOf(e, (k) => store.has(k)) : null;
  }
  // a creature drawn from its body actor's file: the model child (the first node of that name, depth first, as the desktop
  // finds it) at the creature's own local scale; its own file has it already
  function creatureScale(root, e, key) {
    if (e.creatureType == null || !e.model || !(e.scale > 0) || key !== String(e.body) || key === String(e.creatureType)) return false;
    const m = root.getObjectByName(e.model);
    if (!m) return false;
    m.scale.setScalar(e.scale);
    return true;
  }
  function actorFile(key) {
    if (!actorFiles.has(key)) {
      actorFiles.set(key, (async () => {
        const buf = await unpack(await look.actors.chunk(key));
        const l = await loader();
        const url = look.actors.chunkUrl(key);
        return await new Promise((ok, bad) => l.parse(buf, url.slice(0, url.lastIndexOf("/") + 1), ok, bad));
      })().catch((e) => { console.warn("actor", key, e); return null; }));
    }
    return actorFiles.get(key);
  }
  // a player outfit's material: its grey texture times one of the character's 5 colours, chosen per texel by its tint
  // mask (the occlusion slot): blue hair, yellow skin, red main, cyan second, green detail (the client's own shader's
  // codes); the mask's other texels stay grey
  function tinted(mat, colors) {
    const tint = { value: colors.map((c) => new THREE.Vector3(c[0], c[1], c[2])) };
    mat.aoMapIntensity = 0;   // (the slot carries the mask, not an occlusion)
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTint = tint;
      sh.fragmentShader = "uniform vec3 uTint[5];\n" + sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
  #ifdef USE_AOMAP
  vec4 tm = texture2D(aoMap, vAoMapUv);
  if (tm.a > 0.0) {
    vec3 cd = step(vec3(0.5), tm.rgb);
    if (cd == vec3(0.0, 0.0, 1.0)) diffuseColor.rgb *= uTint[0];
    else if (cd == vec3(1.0, 1.0, 0.0)) diffuseColor.rgb *= uTint[1];
    else if (cd == vec3(1.0, 0.0, 0.0)) diffuseColor.rgb *= uTint[2];
    else if (cd == vec3(0.0, 1.0, 1.0)) diffuseColor.rgb *= uTint[3];
    else if (cd == vec3(0.0, 1.0, 0.0)) diffuseColor.rgb *= uTint[4];
  }
  #endif`);
    };
    mat.customProgramCacheKey = () => "actor-tint";
    return tint;
  }
  // the lowest point of a model's meshes at rest (skinned ones through their bones), in its own y; NaN with no mesh.
  // Kept per model file and size: a vertex walk, once.
  const bottoms = new WeakMap();
  function restBottom(file, root, size) {
    let m = bottoms.get(file);
    if (!m) bottoms.set(file, (m = new Map()));
    if (!m.has(size)) {
      root.updateMatrixWorld(true);
      root.traverse((n) => { if (n.isSkinnedMesh) n.skeleton.update(); });
      const b = new THREE.Box3().setFromObject(root, true);
      m.set(size, b.isEmpty() ? NaN : b.min.y);
    }
    return m.get(size);
  }
  // (tests) the pieces drawn on a body: their ids
  const piecesOn = (root) => { const out = []; root?.traverse?.((n) => { if (n.userData?.piece) out.push(n.userData.piece); }); return out; };
  // ---- the Task panel's monster portraits (view/portraits.js): a type's own model file (as actorKey finds a type's),
  // drawn once by this renderer into a picture of its own; none without the actors' files (the atlas's head then)
  let portraits = null;
  // A player's outfit level asks with "p:<type>[f]_<level 0-2>:<15 colour numbers>[:<flags>][:h<piece>]" (the Outfit window's pictures):
  // that level's model, tinted with those colours as a player's body is (its mask in the occlusion slot); flags "w" the whole
  // body (the preview: no head crop, a bigger picture), "b" seen from its back, "s" from its left side (the team's pictures)
  function portrait(type, done, opts) {   // (opts: view/portraits.js get's, the whole body turned for the Bestiary)
    if (!look.actors || type == null || (typeof type === "number" && type < 0)) return null;
    portraits ||= createPortraits({ THREE, renderer, yawFor,
      file: async (t) => {
        const pm = typeof t === "string" && /^p:([0-9]+f?_[0-2]):([0-9.,]+)(?::([wbs]*))?(?::h([0-9.]+))?$/.exec(t);
        const k = pm ? (look.actors?.has(pm[1]) ? pm[1] : null) : [String(t), `${t}_0`].find((x) => look.actors?.has(x));
        if (!k) return null;
        const [f, { clone }] = await Promise.all([actorFile(k), SkeletonUtils()]);
        if (!f) return null;
        const out = { scene: f.scene, animations: f.animations, clone };
        if (pm && pm[4]) {   // (a head piece on it: view/outfitcaps.js, put on the posed copy)
          const list = pm[4].split(".").map(Number), mdls = await Promise.all(list.map((x) => caps.prepare(x)));
          const n = pm[2].split(",").map(Number), pcols = [0, 1, 2, 3, 4].map((i) => [n[i * 3], n[i * 3 + 1], n[i * 3 + 2]]);
          out.decorate = (root) => list.forEach((x, i) => caps.apply(root, k, x, mdls[i], pcols));
        }
        if (pm) {
          out.whole = /w/.test(pm[3] || ""); out.back = /b/.test(pm[3] || ""); out.side = /s/.test(pm[3] || ""); if (out.whole) out.px = 384;
          const n = pm[2].split(",").map(Number), cols = [0, 1, 2, 3, 4].map((i) => [n[i * 3], n[i * 3 + 1], n[i * 3 + 2]]);
          out.dress = (mat, src) => {
            if (src.name !== "tint" || !src.aoMap) return;
            src.aoMap.magFilter = src.aoMap.minFilter = THREE.NearestFilter;
            src.aoMap.colorSpace = THREE.NoColorSpace;
            mat.aoMap = src.aoMap;
            tinted(mat, cols);
          };
        }
        return out;
      },
      rest: (root) => {   // (the way it faces at a yaw of 0, from its bones at rest, as a body in the world)
        const bones = {}, v = new THREE.Vector3();
        root.traverse((n) => { if (n.isBone || /^DEF-|head|tail|pelvis|hips/i.test(n.name || "")) bones[n.name] = n.getWorldPosition(v).toArray(); });
        return modelRest(bones, false);
      } });
    return portraits.get(type, done, opts);
  }

  // a model of the file for one entity: its own skeleton, materials and mixer
  async function actorInstance(file, e, key = null) {
    const { clone } = await SkeletonUtils();
    const root = clone(file.scene);
    const sized = creatureScale(root, e, key);
    const tints = [], glows = [], pulses = [];
    root.traverse((n) => {
      if (!n.isMesh) return;
      n.frustumCulled = false;   // (a skinned mesh's bind-pose bounds lag its animated pose)
      const m = n.material;
      if (m.map) { m.map.colorSpace = THREE.NoColorSpace; m.map.magFilter = m.map.minFilter = THREE.NearestFilter; m.map.generateMipmaps = false; }
      const out = new THREE.MeshLambertMaterial({ map: m.map || null, color: m.color, vertexColors: !!n.geometry.attributes.color,
        side: THREE.DoubleSide, alphaTest: m.alphaTest || 0, transparent: false });
      if (m.name === "tint" && m.aoMap) {
        m.aoMap.magFilter = m.aoMap.minFilter = THREE.NearestFilter;
        m.aoMap.colorSpace = THREE.NoColorSpace;
        out.aoMap = m.aoMap;
        const saved = m.userData?.tint || [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]];
        tints.push(tinted(out, saved.map((c, i) => (e.colors && e.colors.length === 5 ? e.colors[i] : c))));
      }
      // its glow (view/glow.js): the file's glow map and tint, added whatever the light
      const glow = glowOf(m);
      if (glow) {
        glow.map.colorSpace = THREE.NoColorSpace; glow.map.magFilter = glow.map.minFilter = THREE.NearestFilter; glow.map.generateMipmaps = false;
        out.emissiveMap = glow.map;
        out.emissive.setRGB(0, 0, 0);
        const uGlow = { value: new THREE.Vector3(...glow.tint) }, uPulse = { value: glow.pulse }, prev = out.onBeforeCompile, key = out.customProgramCacheKey;
        out.onBeforeCompile = (sh, r) => { if (prev) prev.call(out, sh, r); glowShader(sh, uGlow, uPulse); };
        out.customProgramCacheKey = () => `${key ? key.call(out) : ""}|${GLOW_KEY}`;
        glows.push(glow.tint); pulses.push(glow.pulse);
      }
      n.material = torchy(out);
      n.castShadow = n.receiveShadow = !!rdoc;   // (the desktop's bodies cast and take shadows)
      objLit(n);
    });
    const mixer = new THREE.AnimationMixer(root);
    const acts = {};
    for (const a of file.animations || []) acts[a.name] = mixer.clipAction(a);
    // an NPC's own pose (wounded, sitting) stands in for its idle when the actors manifest has the clip
    // (the exporter writes "walk" and "idle" only today)
    if (e.kind === "npc" && (acts.wounded || acts.sit)) acts.idle = acts.wounded || acts.sit;
    const first = acts.idle || acts.walk;
    if (first) first.play();
    const box = new THREE.Box3().setFromObject(root);
    // A player's body (ours, another player's, an NPC on a player's body): its head's top, from its posed vertices, for its
    // name plate's place (view/plates.js plateHeight). (The box above is a skinned mesh's cached one, taken from its bone
    // matrices, which are still empty until its first frame is drawn: it measured every body ~0 high, and the plate sat
    // on the head.) Monsters keep their plate where it was: the desktop places theirs by a rule of their own type.
    const playerBody = e.kind === "player" || e.kind === "me" || /_\d$/.test(key || "");
    // Every model's top from its posed vertices too: how high a click or a tap on it reaches (a big worm stands far
    // over its name plate's height)
    let head = null, drawnTop = null;
    {
      root.updateMatrixWorld(true);
      root.traverse((n) => { if (n.isSkinnedMesh) n.skeleton.update(); });
      const tall = new THREE.Box3().setFromObject(root, true);
      if (Number.isFinite(tall.max.y)) { drawnTop = tall.max.y; if (playerBody) head = tall.max.y; }
    }
    // the way this model faces at a yaw of 0, from its own bones at rest (models differ: world/facing.js)
    root.updateMatrixWorld(true);
    const bones = {}, v = new THREE.Vector3();
    root.traverse((n) => { if (n.isBone || /^DEF-|head|tail|pelvis|hips/i.test(n.name || "")) bones[n.name] = n.getWorldPosition(v).toArray(); });
    const rest = modelRest(bones, playerBody);
    // where the feet hang at rest, from the lowest foot, toe or root bone (world/lift.js: the exported creatures hang 0.75 low)
    // A model with no such bone by its model child's own offset, as the desktop seats it whatever its shape (world/lift.js
    // childDrop): a wisp's light floats over the floor, and a big worm or a snake stands half under it, risen out of the
    // ground; only a model with no such child by the bottom of its posed vertices. (The box above is a skinned mesh's
    // cached one, ~0 before its first frame, and left such a body sunk 0.75 under the floor.)
    let feet = Infinity, skinned = false;
    root.traverse((n) => { if (n.isSkinnedMesh) skinned = true; if (n.isBone && /toe|foot|char_root|^root$/i.test(n.name || "")) { n.getWorldPosition(v); feet = Math.min(feet, v.y); } });
    const footless = !Number.isFinite(feet);
    if (footless) feet = childDrop(root);
    if (!Number.isFinite(feet)) feet = restBottom(file, root, sized ? e.scale : 1);
    const hung = Number.isFinite(feet) ? feet : (Number.isFinite(box.min.y) ? box.min.y : 0);
    const lift = liftFor(hung);
    // (a skinned body seated by its child, half under the floor, keeps its name plate where it was over its posed bottom:
    // that is where the desktop shows it, over the head, not sunk with the body: a big worm's 4.2, a Rotwurm's 2.5)
    const plateLift = footless && skinned && Number.isFinite(childDrop(root)) ? liftFor(restBottom(file, root, sized ? e.scale : 1)) : lift;
    root.position.y = lift;
    const top = (Number.isFinite(box.max.y) ? box.max.y : 1.8) + plateLift;
    // (its model child and where it rests: a hovering creature's is moved up and down over it, as the desktop's controller)
    const child = footless ? childNode(root) : null;
    return { root, file, mixer, acts, tints, glows, pulses, rest, lift, state: first === acts.walk ? "walk" : "idle", top, head: head == null ? null : head + lift,
      drawnTop: drawnTop == null ? null : drawnTop + lift, child: child ? { node: child, y: child.position.y } : null };
  }

  // ---- riders on their mounts (view/riding.js)
  const riding = createRiding({ THREE, has: (k) => !!look.actors?.has(k), actorFile, actorInstance, cartsDoc: () => look.carts || null });
  // ---- players carrying a present in both hands (view/carrying.js)
  const carrying = createCarrying({ THREE });
  // ---- the Christmas Generator on Basile's lawn (view/xmasgen.js): drawn while the server's WorldEffects bit 3 is on. Its
  // parts on the desktop's tree-trunk dither: a dithered hole round the screen's centre always on (3.5 d - 0.25, no
  // block level), under the level cut as every other material, so a character under or behind the globe still shows
  const genShading = shadingOf({ rule: { kinds: { gen: [14.499, 1000, 3.5, -0.25, 1] } }, textures: { g: ["gen", 0, 0, 1, 0.001] } }, "g");
  const xmasGen = createXmasGen({ THREE, doc: () => look.xmasgen, parent: groundG, renderer, camera, scene,
    load: async (url) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status}`);
      const buf = await unpack(new Uint8Array(await r.arrayBuffer()));
      const l = await loader();
      return await new Promise((ok, bad) => l.parse(buf, url.slice(0, url.lastIndexOf("/") + 1), ok, bad));
    },
    dress: (n) => {   // (the texture's own pixels, its glow map as the desktop's emission, the torches' light, the sun's shadows)
      const m = n.material;
      for (const k of ["map", "emissiveMap"]) if (m[k]) { m[k].colorSpace = THREE.NoColorSpace; m[k].magFilter = m[k].minFilter = THREE.NearestFilter; m[k].generateMipmaps = false; }
      const out = new THREE.MeshLambertMaterial({ map: m.map || null, color: m.color, emissiveMap: m.emissiveMap || null,
        emissive: m.emissiveMap ? m.emissive : new THREE.Color(0, 0, 0), side: THREE.DoubleSide, clippingPlanes: clip });
      n.material = shading ? leveled(out, genShading, !!out.map) : torchy((holed(out, true), out));
      n.castShadow = n.receiveShadow = !!rdoc;
      objLit(n);
    },
    rat: (rs) => {   // (the game's rat in its reindeer look: the actors file of its type)
      const key = String(rs.actor);
      return look.actors?.has(key) ? actorFile(key).then((f) => (f ? actorInstance(f, { kind: "monster" }, key) : null)) : Promise.resolve(null);
    } });
  // ---- the carts behind their mounts, ridden or parked (view/carts.js): the assets site's models, else a stand-in
  const carts = createCarts({ THREE, doc: look.carts || null, parent: entG,
    // (a tandem's second animal: the mount's own model, as a rider's mount is made: view/riding.js)
    animal: (def) => {
      const key = [def.actorType, def.body].filter((k) => k != null).map(String).find((k) => !!look.actors?.has(k));
      if (!key) return Promise.resolve(null);
      const e = def.scale ? { kind: "monster", creatureType: -1, body: Number(key), model: def.child, scale: def.scale } : { kind: "monster" };
      return actorFile(key).then((file) => (file ? actorInstance(file, e, key) : null));
    },
    load: async (url) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status}`);
      const buf = await unpack(new Uint8Array(await r.arrayBuffer()));
      const l = await loader();
      return await new Promise((ok, bad) => l.parse(buf, url.slice(0, url.lastIndexOf("/") + 1), ok, bad));
    },
    dress: (n) => {   // (as an actor's mesh: the texture's own pixels, the torches' light, the sun's shadows)
      const m = n.material;
      if (m.map) { m.map.colorSpace = THREE.NoColorSpace; m.map.magFilter = m.map.minFilter = THREE.NearestFilter; m.map.generateMipmaps = false; }
      n.material = torchy(new THREE.MeshLambertMaterial({ map: m.map || null, color: m.color, vertexColors: !!n.geometry.attributes.color,
        side: THREE.DoubleSide, alphaTest: m.alphaTest || 0 }));
      n.material.name = m.name;   // (a cart's "load" part keeps its name: view/carts.js shows it only while the cart holds items)
      n.castShadow = n.receiveShadow = !!rdoc;
      objLit(n);
    } });
  const _cartV = new THREE.Vector3();
  // ---- Basile's Christmas decoration (view/xmasdecor.js): drawn while the server's WorldEffects bit 4 is on. Its props in
  // the map's own look: the level cut (block offset 1, as most of the client's materials), the torches' light by their
  // own cells, the sun's light and shadows taken, none cast
  const decorShading = shading ? shadingOf({ textures: { d: ["std", 0, 1, 1, 0.001] } }, "d") : null;
  const xmasDecor = createXmasDecor({ THREE, doc: look.xmasdecor || null, parent: groundG, renderer, camera, scene,
    load: async (url) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status}`);
      const buf = await unpack(new Uint8Array(await r.arrayBuffer()));
      const l = await loader();
      return await new Promise((ok, bad) => l.parse(buf, url.slice(0, url.lastIndexOf("/") + 1), ok, bad));
    },
    dress: (n) => {   // (the texture's own pixels, its glow map as the desktop's emission)
      const m = n.material;
      for (const k of ["map", "emissiveMap"]) if (m[k]) { m[k].colorSpace = THREE.NoColorSpace; m[k].magFilter = m[k].minFilter = THREE.NearestFilter; m[k].generateMipmaps = false; }
      const out = new THREE.MeshLambertMaterial({ map: m.map || null, color: m.color, emissiveMap: m.emissiveMap || null,
        emissive: m.emissiveMap ? m.emissive : new THREE.Color(0, 0, 0), side: THREE.DoubleSide, clippingPlanes: clip });
      if (decorShading) leveled(out, decorShading, !!out.map);
      else { holed(out); torchy(out); }
      n.material = out;
      torches?.setPiece(n, "full");
    } });

  // ---- what a player holds (world/weapons.js; the assets site's kind "weapons": the weapon models, the players' own
  // clips by state, the tables). Fetched once, after the first player's model is drawn; a site without it: nothing in
  // the hands and the model file's own clips, as before
  let kit = null, kitWait = null;   // {doc, models, clips: Map clip name -> AnimationClip, bone: the hand bones' names}
  function weaponKit() {
    if (kitWait || !look.weapons) return kitWait;
    kitWait = (async () => {
      const store = await look.weapons();
      const doc = store?.manifest?.weapons;
      if (!store || !doc || doc.format !== 1 || !store.has("models") || !store.has("clips")) return null;
      const l = await loader();
      const parse = async (key) => {
        const buf = await unpack(await store.chunk(key)), url = store.chunkUrl(key);
        return await new Promise((ok, bad) => l.parse(buf, url.slice(0, url.lastIndexOf("/") + 1), ok, bad));
      };
      const [models, lib] = await Promise.all([parse("models"), parse("clips")]);
      models.scene.traverse((n) => {
        if (!n.isMesh) return;
        const m = n.material;
        if (m.map) { m.map.colorSpace = THREE.NoColorSpace; m.map.magFilter = m.map.minFilter = THREE.NearestFilter; m.map.generateMipmaps = false; }
        n.material = torchy(new THREE.MeshLambertMaterial({ map: m.map || null, color: m.color, side: THREE.DoubleSide,
          alphaTest: m.alphaTest || 0, transparent: false }));
      });
      kit = { doc, models: models.scene, clips: new Map(lib.animations.map((c) => [c.name, c])),
        bone: Object.fromEntries(Object.entries(doc.bones).map(([k, v]) => [k, THREE.PropertyBinding.sanitizeNodeName(v)])) };
      return kit;
    })().catch((e) => { console.warn("weapons", e); return null; });
    return kitWait;
  }
  // the weapon models on a player's hands, redone when its hands, its outfit level or its sitting change (and gone
  // once it dies)
  function holdWeapons(it) {
    const a = it.actor;
    if (!kit || !a || !it.hands) return;
    const key = `${it.actorType}|${it.variant}|${it.hands[0]}|${it.hands[1]}|${it.handFlags}|${a.dead ? 1 : 0}`;
    if (a.heldKey === key) return;
    a.heldKey = key;
    for (const h of a.held || []) h.parent?.remove(h);
    a.held = [];
    a.shield = null;
    if (a.dead) return;
    const slots = heldModels(kit.doc, it.actorType, it.hands[0], it.hands[1], it.handFlags);
    for (const s of [slots.left, slots.right]) {
      if (!s) continue;
      const lv = levelModel(kit.doc, s.weapon, it.variant), bone = a.root.getObjectByName(kit.bone[s.bone]);
      const src = lv == null ? null : kit.models.getObjectByName(`w${s.weapon}_${lv}`);
      if (!src || !bone) continue;
      const at = kit.doc.weapons[s.weapon][s.side], hold = new THREE.Group();
      hold.position.fromArray(at.p);
      hold.quaternion.fromArray(at.q);
      hold.scale.setScalar(s.scale);
      const model = src.clone();
      model.traverse((n) => { if (n.isMesh) { n.frustumCulled = false; n.castShadow = n.receiveShadow = !!rdoc; objLit(n); } });
      hold.add(model);
      hold.userData.weapon = s.weapon;
      hold.userData.model = lv;
      hold.userData.bone = s.bone;
      bone.add(hold);
      a.held.push(hold);
      if (s.bone === "left" && kit.doc.weapons[s.weapon].hand === HAND.SHIELD) a.shield = hold;
    }
    poseShield(a, a.once ? a.once.name : a.state);
  }
  // a shield on the left arm sits by the animation played (the table's pose for its base name)
  function poseShield(a, state) {
    if (!a.shield || !kit) return;
    const base = state === "idle" ? "Idle" : state === "run" || state === "walk" ? "Run" : state === "damaged" ? "Damage" : shieldBase(state);
    const at = kit.doc.shield[base] || kit.doc.shield.Idle;
    if (!at) return;
    a.shield.position.fromArray(at.p);
    a.shield.quaternion.fromArray(at.q);
  }
  // a player's action for one of the kit's states (made on its first use), or null: no kit, no such state
  function stateAct(a, name) {
    if (a.acts[name]) return a.acts[name];
    const st = kit?.doc.states[name], clip = st && kit.clips.get(st.clip);
    if (!clip) return null;
    const act = a.mixer.clipAction(clip);
    act.rate = st.speed || 1;
    act.timeScale = act.rate;
    return (a.acts[name] = act);
  }
  // the clip a standing or running player plays: the state its hands rename the stance to (the model file's own idle
  // and run are the bare-handed states' clips)
  function stanceOf(it, a, want) {
    if (!kit || !it.hands || want === "walk") return want;
    const base = want === "idle" ? "Idle" : "Run", name = stateName(base, it.hands[0], it.hands[1]);
    return name !== base && stateAct(a, name) ? name : want;
  }

  // ---- the skill actions' clips (world/actionanim.js; the assets site's kind "actions": the search and fishing clips on the
  // players' bones). Fetched when the first action is held; a site without it: nothing new plays, as before
  let actionKit = null, actionWait = null;   // {doc, clips: Map clip name -> AnimationClip}
  function loadActions() {
    if (actionWait || !look.actions) return actionWait;
    actionWait = (async () => {
      const store = await look.actions();
      const doc = store?.manifest?.actions;
      if (!store || !doc || doc.format !== 1 || !store.has("clips")) return null;
      const l = await loader();
      const buf = await unpack(await store.chunk("clips")), url = store.chunkUrl("clips");
      const lib = await new Promise((ok, bad) => l.parse(buf, url.slice(0, url.lastIndexOf("/") + 1), ok, bad));
      actionKit = { doc, clips: new Map(lib.animations.map((c) => [c.name, c])) };
      return actionKit;
    })().catch((e) => { console.warn("actions", e); return null; });
    return actionWait;
  }
  // the key of the action a body holds now in its actions, made on first use, or null (no kit yet, no such state)
  function actionAct(it, a) {
    const sp = it.action;
    if (!sp || !actionKit) return null;
    const name = sp.state === "OGSearch" && it.actorType === 27 ? "OGSearchBandit" : sp.state;   // (the Bandit's own body has its own search)
    const key = "action:" + name;
    if (a.acts[key]) return key;
    const st = actionKit.doc.states[name], clip = st && actionKit.clips.get(st.clip);
    if (!clip) return null;
    const act = a.mixer.clipAction(clip);
    act.rate = st.speed || 1;
    act.timeScale = act.rate;
    if (!st.loop) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; }
    a.acts[key] = act;
    return key;
  }

  // ---- entities ----------------------------------------------------------------------------------------------------
  const ents = new Map();   // id -> {grp, body, label, target {x,y,z}, shown {x,y,z}, actorType, kind, dir, actor}
  const capsuleGeo = new THREE.CapsuleGeometry(0.3, 0.9, 4, 10);
  const ringGeo = new THREE.RingGeometry(0.38, 0.5, 24);
  let pixelFont = null;   // the game's font (ui/font.js) once the UI files came; until then the system font
  // A name plate, as the desktop draws it: text on the screen, not in the world. Its size is fixed in screen pixels, the
  // same at any zoom: a font pixel is plateSc buffer pixels (view/plates.js: the desktop's step for the window, 2 at
  // 1600x900 and 1 on a small one, times the pixel ratio, whole), and it is laid on whole pixels each frame
  // (placePlates): a pixel font drawn smaller than its pixels, or between them, drops and doubles columns as the body
  // moves, which shows as the name flickering.
  let plateSc = 2;
  function label(text, color) { return plateSprite(labelCanvas(text, color)); }
  function labelCanvas(text, color, outline = null) {
    let c;
    if (pixelFont) c = pixelFont.text(text, { font: "ApogeaLong", scale: plateSc, color: rgb(color).map((v) => Math.round(v * 255)), outline });
    else {
      c = document.createElement("canvas");
      const g = c.getContext("2d"), px = 11 * plateSc;
      const font = `600 ${Math.round(px * 0.6)}px system-ui, sans-serif`;
      g.font = font;
      const w = Math.ceil(g.measureText(text).width + px * 0.6);
      c.width = w; c.height = px;
      g.font = font; g.textBaseline = "middle"; g.textAlign = "center";
      g.lineWidth = 3; g.strokeStyle = "#000000cc"; g.strokeText(text, w / 2, px / 2);
      g.fillStyle = color; g.fillText(text, w / 2, px / 2);
    }
    return c;
  }
  // a canvas as a plate: a sprite of that many buffer pixels, laid on whole pixels each frame (placePlates)
  function plateSprite(c) {
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.LinearSRGBColorSpace;
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
    s.userData.px = [c.width, c.height];   // (its size in buffer pixels: placePlates)
    s.renderOrder = 10;
    return s;
  }
  // Each frame, after the camera: the plates' step settled for the window (a change redraws every plate and bar), then
  // each one laid with its corner on a whole buffer pixel by the sprite's anchor (its place in the world is not touched).
  // The bars' bottom is the plate's fixed point under its place over the head, the bars and then the name stacked up
  // from it (view/plates.js plateStack: our own mana row lifts our name, as on the desktop).
  const _pp = new THREE.Vector3(), _buf2 = new THREE.Vector2();
  // sp's anchor (where it hangs: `at`, the world point) projected; its size w x h text pixels; dyPx: screen pixels under it
  // (dxPx: screen pixels to its right: an icon beside the bars; the sprite then remembers where it was laid, .userData.at)
  function snapSprite(sp, at, w, h, dyPx, dev, perPx, dxPx = 0) {
    _pp.copy(at).project(camera);
    if (_pp.z > 1) { sp.userData.at = null; return; }
    const W = _buf2.x, H = _buf2.y, wd = w * dev, hd = h * dev;
    const x = ((_pp.x + 1) / 2) * W, y = ((_pp.y + 1) / 2) * H - dyPx * dev;   // (device pixels, y up)
    const left = Math.round(x + dxPx * dev - wd / 2), bottom = Math.round(y - hd / 2);
    sp.scale.set(wd * perPx, hd * perPx, 1);
    sp.center.set((x - left) / wd, (y + dyPx * dev - bottom) / hd);
    if (dxPx) sp.userData.at = [left, bottom, wd, hd];
  }
  function placePlates() {
    renderer.getDrawingBufferSize(_buf2);
    const sc = platePixels(renderer.domElement.clientWidth || _buf2.x, renderer.domElement.clientHeight || _buf2.y, renderer.getPixelRatio());
    if (sc !== plateSc) {
      const was = plateSc;
      plateSc = sc;
      // (a plate that can't be drawn must not stop the frame: the old step stays and the next frame tries again)
      try { redrawPlates(); } catch (err) { plateSc = was; if (!placePlates.warned) { placePlates.warned = true; console.warn("name plates not redrawn:", err); } }
    }
    const dev = 1;
    // (a sprite whose size does not follow the distance: a scale of 1 is the screen's height times this)
    const perPx = (2 * Math.tan(((camera.fov / 2) * Math.PI) / 180)) / (_buf2.y || 600);
    const at = new THREE.Vector3();
    for (const it of ents.values()) {
      if (!it.grp.visible) continue;
      const lab = it.lab;
      it.grp.updateWorldMatrix(true, false);
      lab.updateMatrixWorld();
      lab.getWorldPosition(at);
      const st = plateStack(plateSc, it.bar?.visible ? it.bar.userData.rows : 0);
      if (lab.userData.px) snapSprite(lab, at, lab.userData.px[0], lab.userData.px[1], st.nameDy, dev, perPx);
      if (it.bar?.visible) { it.bar.position.copy(lab.position); snapSprite(it.bar, at, BAR_W * plateSc, it.bar.userData.rows * plateSc, st.barDy, dev, perPx); }
      const ll = it.lookLine;
      if (ll) { ll.position.copy(lab.position); snapSprite(ll, at, ll.userData.px[0], ll.userData.px[1], st.nameDy - LOOK_GAP * plateSc, dev, perPx); }
      const bb = it.bubble;
      if (bb) { bb.position.copy(lab.position); snapSprite(bb, at, bb.userData.px[0], bb.userData.px[1], speechDy(plateSc, bb.userData.px[1], bb.userData.lastCap, st.nameDy), dev, perPx); }
      if (it.icons?.length) {
        const rows = it.bar?.visible ? it.bar.userData.rows : 0;
        const where = plateIcons(plateSc, rows, it.icons.map((sp) => sp.userData.icon));
        it.icons.forEach((sp, i) => { sp.position.copy(lab.position); snapSprite(sp, at, sp.userData.px[0], sp.userData.px[1], where[i].dy, dev, perPx, where[i].dx); });
      }
    }
  }
  // The health bar over a creature, drawn as the desktop draws it: one per creature, always shown, a black rounded frame
  // 25 x 4 interface pixels with a flat fill inset by one pixel (23 x 2) whose width is the shown health over the maximum
  // (clamped 0..1), its colour by bands at 75/50/35/25/15/10/5 %. Our own character's carries a second, blue bar (the
  // mana) under it in the same frame (25 x 6); an NPC shows its bar full. A monster's Morte Certa stacks (`e.mark`) are a
  // purple part over the fill from its left edge, stacks / current health of it (world/deathmark.js). It keeps its size on the screen at any zoom (an
  // interface pixel is plateSc buffer pixels, as the name's font pixel), centred under the name plate. A creature at 0
  // health shows none.
  const BAR_W = 25, BAR_INNER = 23, MANA_RGB = "#16a0cd";
  const barFrac = (e) => (e.kind === "npc" ? 1 : e.maxHealth > 0 ? Math.min(1, Math.max(0, e.health / e.maxHealth)) : null);
  // the name's colour: the creature's health band (every kind the desktop was measured with shows its name in it: green
  // at full health); a creature with no health to show keeps its kind's colour; a staff member's plate, its role's colour
  // (world/staffplates.js)
  const plateColor = (e, fallback) => {
    const staff = staffPlateColor(e.staff);
    if (staff) return staff;
    const f = barFrac(e); return f == null ? fallback : healthBarColor(f * 100);
  };
  function setBar(it, e) {
    const frac = barFrac(e), u = plateSc;
    const show = frac != null && !(e.kind !== "npc" && !(e.health > 0)) && !e.staff;   // (a staff member's plate has no bar)
    if (!show) { if (it.bar) it.bar.visible = false; return; }
    const mana = e.kind === "me" && e.maxMana > 0 ? Math.min(1, Math.max(0, e.mana / e.maxMana)) : null;
    const rows = mana == null ? 4 : 6;
    const fill = Math.max(1, Math.round(BAR_INNER * u * frac)), mfill = mana == null ? 0 : Math.round(BAR_INNER * u * mana);
    const mark = Math.round(fill * markFraction(e.mark, e.health)), key = `${u}:${rows}:${fill}:${mfill}:${mark}`;
    if (!it.bar) {
      const tex = new THREE.CanvasTexture(document.createElement("canvas"));
      tex.colorSpace = THREE.LinearSRGBColorSpace; tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
      sp.renderOrder = 11;
      it.grp.add(sp); it.bar = sp; it.barKey = null;
    }
    it.bar.visible = true;
    it.barFrac = frac; it.barColor = healthBarColor(frac * 100); it.barMark = mark;
    if (it.barKey === key) return;
    it.barKey = key;
    it.bar.userData.rows = rows;
    const c = it.bar.material.map.image, g = c.getContext("2d");
    const resized = c.width !== BAR_W * u || c.height !== rows * u;
    if (resized) { c.width = BAR_W * u; c.height = rows * u; }
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = "#000000";
    g.fillRect(u, 0, c.width - 2 * u, c.height);   // the frame: a black rounded rectangle (its corner pixels left clear)
    g.fillRect(0, u, c.width, c.height - 2 * u);
    g.fillStyle = it.barColor; g.fillRect(u, u, fill, 2 * u);
    if (mark > 0) { g.fillStyle = MARK_RGB; g.fillRect(u, u, mark, 2 * u); }
    if (mana != null) { g.fillStyle = MANA_RGB; g.fillRect(u, 4 * u, mfill, u); }
    if (resized) it.bar.material.map.dispose();   // (a canvas that changed size is uploaded whole)
    it.bar.material.map.needsUpdate = true;
  }
  // the plates as drawn now: the step in buffer pixels and each plate's and bar's size in them (for the checks)
  function platesNow() {
    return { step: plateSc, ratio: renderer.getPixelRatio(), plates: [...ents.values()].map((it) => ({ name: it.name, kind: it.kind, color: it.plateCol,
      text: it.lab.userData.px, bar: it.bar?.visible ? [BAR_W * plateSc, it.bar.userData.rows * plateSc] : null })) };
  }
  // every name plate and bar drawn again (the step changed: the window's size or the screen's pixel ratio)
  function redrawPlates() {
    for (const it of ents.values()) {
      const y = it.lab.position.y, lab = label(it.name, it.plateCol || it.col);
      lab.position.y = y; lab.visible = it.lab.visible;
      it.grp.remove(it.lab);
      it.lab.material.map?.dispose(); it.lab.material.dispose();
      it.lab = lab;
      it.grp.add(lab);
      it.barKey = null;
      relabelLook(it);
      rebubble(it);
      reicon(it);
    }
  }
  function upsert(id, e) {
    let it = ents.get(id);
    const kind = e.kind;
    if (!it) {
      const grp = new THREE.Group();
      const col = ENTITY_RGB[kind] || ENTITY_RGB.monster;
      const body = new THREE.Mesh(capsuleGeo, new THREE.MeshLambertMaterial({ color: col }));
      body.position.y = 0.75;
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.userData.noGhost = true;
      const lab = label(e.name || "?", plateColor(e, col));
      lab.position.y = 2.2;
      grp.add(body, ring, lab);
      grp.userData.id = id;
      entG.add(grp);
      it = { grp, body, ring, lab, actorType: null, look: null, actor: null, shown: { ...e.pos }, target: { ...e.pos }, kind, speed: 0,
        name: e.name || "?", col, plateCol: plateColor(e, col) };
      ents.set(id, it);
    }
    it.target = { ...e.pos };
    it.cut = e.hidden == null ? null : !!e.hidden;   // (not shown, by the page's sight rules; null: not judged)
    it.slow = !!e.slow;
    setBar(it, e);
    const pc = plateColor(e, it.col);   // (the name follows the health band: drawn again when it moves to another)
    if (pc !== it.plateCol) {
      it.plateCol = pc;
      const y = it.lab.position.y, lab = label(it.name, pc);
      lab.position.y = y; lab.visible = it.lab.visible;
      it.grp.remove(it.lab);
      it.lab.material.map?.dispose(); it.lab.material.dispose();
      it.lab = lab;
      it.grp.add(lab);
    }
    // a player's hands: the two hand bytes and the flags of its outfit, its outfit level (world/weapons.js)
    it.hands = (e.kind === "player" || e.kind === "me") && e.hands ? e.hands : null;
    it.handFlags = e.handFlags | 0;
    it.variant = Math.max(0, Math.min(2, e.variant | 0));
    it.female = !!e.female;
    // facing (view/motion.js): every body, ours too, turns toward the way it is drawn moving; a turn record (e.turn:
    // {seq, dir}, a new seq each) turns it in place; a new body faces the way its appear gave it at once
    if (it.facing == null && e.kind !== "me" && e.dir && (e.dir[0] || e.dir[1])) it.facing = [e.dir[0], e.dir[1]];
    if (e.kind !== "me" && e.dir && (e.dir[0] || e.dir[1])) it.faced = e.dir;   // (asked again when its model comes: below)
    it.input = e.kind === "me" ? e.dir || null : null;   // (our keys' way: a wall that slides our body keeps it facing the keys, as the desktop does)
    if (e.turn && e.turn.seq !== it.turnSeq) {
      if (it.turnSeq != null || e.kind === "me") it.pending = e.turn.dir;
      if (e.kind !== "me") it.faced = e.turn.dir;
      it.turnSeq = e.turn.seq;
    }
    it.moveSpeed = e.moveSpeed || 0;
    if (it.body) {   // a summon grown by its owner's Magic is drawn at its size (SummonScale), on top of its model's own scale
      const base = (it.body.userData.baseScale ??= it.body.scale.clone()), f = ((e.summonScale | 0) || 100) / 100;
      if (it.body.userData.sizeF !== f) { it.body.userData.sizeF = f; it.body.scale.copy(base).multiplyScalar(f); }
    }
    riding.sync(it, e.mount | 0);   // (the mount it shows: MountState)
    carrying.sync(it, e.carry | 0);   // (what it carries in both hands: CarryState; never on a mount)
    it.carryType = e.carry | 0; it.plea = !!e.plea;   // (its line besides the attack's: view/targetmark.js highlightOf)
    it.cart = e.cart || null;   // (the cart it pulls: CartState)
    const key = parkedGearKey(e) || actorKey(e);
    const worn = e.worn || (e.head ? [e.head] : []);   // (the addon pieces worn: drawn on the body when this client has them)
    const look = `${e.actorType}|${key}|${(e.colors || []).flat().join(",")}|${worn.join(".")}`;
    if (look !== it.look) {
      it.look = look;
      it.actorType = e.actorType;
      const want = look;
      if (key) {
        actorFile(key).then((file) => (file ? actorInstance(file, e, key) : null))
          .then(async (inst) => { if (inst) for (const pc of worn) await caps.dress(inst.root, key, pc, e.colors); return inst; }).then((inst) => {
          if (!inst || it.look !== want || !ents.has(id)) return;
          it.grp.remove(it.body);
          it.body = inst.root;
          it.actor = inst;
          it.grp.add(inst.root);
          it.lab.position.y = inst.head != null ? plateHeight(inst.head) : Math.min(6, Math.max(1.6, inst.top + 0.35));
          it.labY = it.lab.position.y;   // (where the plate stands on foot: a rider's goes up with its seat)
          it.top = inst.head;   // (a player body's head's top: plateOf)
          if (it.ring) it.ring.visible = false;   // (the model shows who it is; the only ring under a creature is the target's)
          if (it.hands) weaponKit();
          if (it.faced && it.kind === "player") it.pending = it.faced;   // (its facing again: the model's own forward is known only now)
        });
        return it;
      }
      Promise.resolve(model(e.actorType)).then((m) => {
        if (!m || it.look !== want || !ents.has(id)) return;
        const mesh = new THREE.Mesh(m.geo, modelMat);
        mesh.castShadow = mesh.receiveShadow = !!rdoc;
        mesh.scale.set(...m.scale);
        mesh.position.set(...(m.translation || [0, 0, 0]));
        it.grp.remove(it.body);
        it.body = new THREE.Group();
        it.body.add(mesh);
        it.grp.add(it.body);
        const top = (m.geo.boundingSphere ? m.geo.boundingSphere.center.y + m.geo.boundingSphere.radius : 1) * m.scale[1];
        it.lab.position.y = Math.min(6, Math.max(1.6, top + 0.3));
      });
    }
    return it;
  }
  // the game's font for the names: every name plate redrawn with it
  function setFont(font) {
    pixelFont = font;
    for (const it of ents.values()) {
      const y = it.lab.position.y, lab = label(it.name, it.plateCol || it.col);
      lab.position.y = y;
      it.grp.remove(it.lab);
      it.lab.material.map?.dispose(); it.lab.material.dispose();
      it.lab = lab;
      it.grp.add(lab);
      relabelLook(it);
      rebubble(it);
    }
  }
  // What a creature says, over its head: `make(u)` -> a canvas for a font pixel of u buffer pixels (ui/bubbles.js
  // composeBubble: no box, its .lastCap where its last row's capitals start), redrawn only when `key` changes; null
  // removes it. It keeps its size on the screen as the name plates do, its last row just over the name (view/plates.js
  // speechDy), laid on whole pixels with them (placePlates).
  function dropBubble(it) {
    if (!it.bubble) return;
    it.grp.remove(it.bubble); it.bubble.material.map?.dispose(); it.bubble.material.dispose(); it.bubble = null;
  }
  function drawBubble(it) {
    dropBubble(it);
    if (!it.bubbleMake) return;
    const c = it.bubbleMake(plateSc);
    const sp = plateSprite(c);
    sp.userData.lastCap = c.lastCap ?? c.height;
    sp.renderOrder = 12;
    sp.position.y = it.lab.position.y;
    it.bubble = sp;
    it.grp.add(sp);
  }
  function setBubble(id, key, make) {
    const it = ents.get(id);
    if (!it || it.bubbleKey === key) return;
    it.bubbleKey = key;
    it.bubbleMake = make || null;
    drawBubble(it);
  }
  // (the plates' step or font changed: the speech drawn again with them)
  function rebubble(it) { if (it.bubbleMake) { try { drawBubble(it); } catch (err) { dropBubble(it); } } }
  // The icons beside a creature's bars (the party's shields, the PvP skull), as the desktop draws them by a name:
  // `make(u)` -> [{key, canvas, w, h, drop}] (w x h and drop in interface pixels: view/plates.js plateIcons; the canvas
  // drawn for an interface pixel of u buffer pixels), redrawn only when `key` changes; null takes them away. They keep
  // their size on the screen as the name does, laid on whole pixels with it (placePlates).
  function dropIcons(it) {
    for (const sp of it.icons || []) { it.grp.remove(sp); sp.material.map?.dispose(); sp.material.dispose(); }
    it.icons = null;
  }
  function drawIcons(it) {
    dropIcons(it);
    if (!it.iconsMake) return;
    it.icons = (it.iconsMake(plateSc) || []).map((ic) => {
      const sp = plateSprite(ic.canvas);
      sp.userData.icon = { key: ic.key, w: ic.w, h: ic.h, drop: ic.drop || 0, top: ic.top ?? null };
      sp.renderOrder = 11;
      sp.position.y = it.lab.position.y;
      it.grp.add(sp);
      return sp;
    });
  }
  function setPlateIcons(id, key, make) {
    const it = ents.get(id);
    if (!it || (it.iconsKey ?? null) === (key ?? null)) return;
    it.iconsKey = key ?? null;
    it.iconsMake = (key != null && make) || null;
    try { drawIcons(it); } catch (err) { dropIcons(it); }
  }
  function reicon(it) { if (it.iconsMake) { try { drawIcons(it); } catch (err) { dropIcons(it); } } }
  // a creature's plate icons as laid on the screen: [{key, x, y, w, h}] in CSS pixels from the canvas's top left
  function plateIconsOf(id) {
    const it = ents.get(id);
    if (!it?.icons?.length || !it.grp.visible) return [];
    renderer.getDrawingBufferSize(_buf2);
    const r = renderer.getPixelRatio() || 1;
    return it.icons.filter((sp) => sp.userData.at).map((sp) => { const [l, b, w, h] = sp.userData.at;
      return { key: sp.userData.icon.key, x: l / r, y: (_buf2.y - b - h) / r, w: w / r, h: h / r, step: plateSc }; });
  }
  // (tests) the way a drawn model really faces now, read off its posed bones as world/facing.js's restForward reads a
  // model at load (front thighs, toes, head), in game axes (x east, z north), unit; null for a model without them
  const _a = new THREE.Vector3();
  function toesOf(it) {
    const root = it.actor?.root;
    if (!root) return null;
    root.updateMatrixWorld(true);
    const bones = {};
    root.traverse((n) => {
      if (!(n.isBone || /^DEF-|head|tail|pelvis|hips/i.test(n.name || ""))) return;
      n.getWorldPosition(_a);
      bones[n.name] = [_a.x, _a.y, -_a.z];   // (three's world z is the game's -z: the world group mirrors z)
    });
    return forwardRaw(bones);   // (a measurement: not snapped)
  }
  function forwardsNow(it) {   // (tests: every reading at once)
    const root = it.actor?.root;
    if (!root) return null;
    root.updateMatrixWorld(true);
    const bones = {};
    root.traverse((n) => { if (n.isBone || /^DEF-|head|tail|pelvis|hips/i.test(n.name || "")) { n.getWorldPosition(_a); bones[n.name] = [_a.x, _a.y, -_a.z]; } });
    return forwardsOf(bones);
  }
  // The look's line over a creature, as the desktop draws it while Alt is held with the mouse on it: white text in the
  // name's font on a dark box with cut corners (view/plates.js lookBox), the words' capitals LOOK_GAP interface pixels
  // above the name's and laid on whole pixels with it (placePlates). One creature carries it at a time; null (or no
  // text) takes it away.
  const LOOK_GAP = 12.5;
  function lookCanvas(text) {
    const t = labelCanvas(text, "#ffffff", pixelFont ? LOOK_OUTLINE : null);
    const b = lookBox(t.width, t.height, plateSc, !!pixelFont && t.capTop != null);
    const c = document.createElement("canvas");
    c.width = b.w; c.height = b.h;
    const g = c.getContext("2d");
    g.fillStyle = `rgba(0,0,0,${LOOK_BOX_ALPHA})`;
    g.fillRect(b.cut, 0, b.w - 2 * b.cut, b.h);
    g.fillRect(0, b.cut, b.cut, b.h - 2 * b.cut);
    g.fillRect(b.w - b.cut, b.cut, b.cut, b.h - 2 * b.cut);
    g.drawImage(t, b.x, b.y);
    return c;
  }
  function dropLookLine(it) {
    if (!it.lookLine) return;
    it.grp.remove(it.lookLine);
    it.lookLine.material.map?.dispose(); it.lookLine.material.dispose();
    it.lookLine = null;
  }
  function setLookLine(id, text) {
    for (const [eid, it] of ents) if (it.lookLine && (eid !== id || !text || it.lookLine.userData.text !== text)) dropLookLine(it);
    const it = id != null ? ents.get(id) : null;
    if (!it || !text || it.lookLine) return;
    const s = plateSprite(lookCanvas(text));
    s.userData.text = text;
    s.renderOrder = 11;
    s.position.y = it.lab.position.y;
    it.lookLine = s;
    it.grp.add(s);
  }
  // (the plates' step or font changed: the line drawn again with them)
  function relabelLook(it) {
    if (!it.lookLine) return;
    const t = it.lookLine.userData.text;
    dropLookLine(it);
    setLookLine(it.grp.userData.id, t);
  }
  const lookLineOf = (id) => ents.get(id)?.lookLine?.userData.text ?? null;
  // (tests) the look line's and the speech's pictures over a creature: their sizes in buffer pixels (the speech's last
  // row's capitals too), or null
  const lookBoxOf = (id) => { const ll = ents.get(id)?.lookLine; return ll ? { px: [...ll.userData.px], step: plateSc } : null; };
  const bubbleOf = (id) => { const b = ents.get(id)?.bubble; return b ? { px: [...b.userData.px], lastCap: b.userData.lastCap, step: plateSc } : null; };
  function remove(id) { const it = ents.get(id); if (it) { entG.remove(it.grp); ents.delete(id); } }
  // the lights the creatures carry and the lit items on the ground ([{key, id (a creature's: drawn where it is drawn) |
  // null, pos, type, stage}]; view/carried.js), lit by the torches' lights each frame
  let carried = [];
  function setCarried(list) { carried = list || []; }
  const carriedNow = () => carried.filter((c) => c.id == null || ents.get(c.id)?.grp.visible !== false).map((c) => ({ key: c.key, type: c.type, stage: c.stage, pos: (c.id != null && ents.get(c.id)?.shown) || c.pos }));
  function syncEntities(list) {   // list: [{id, name, kind, actorType, pos, dir}]
    const keep = new Set();
    for (const e of list) { ghostLook(upsert(e.id, e)); keep.add(e.id); }
    for (const id of [...ents.keys()]) if (!keep.has(id)) remove(id);
  }
  // an invisible player (its outfit's flags bit 0) see-through, everything under its actor (view/ghost.js); asked every
  // sync while it lasts (a weapon, a piece or a mount drawn later takes it too), once more when it ends (its own back)
  const ghostMat = makeGhostMaterial(THREE);
  function ghostLook(it) {
    if (!it) return;
    const on = isInvisible(it.handFlags);
    if (!on && !it.ghost) return;
    setGhost(it.grp, on, ghostMat);
    it.ghost = on;
  }

  // ---- camera, cut, frame ------------------------------------------------------------------------------------------
  function placeCamera() {
    // the desktop's zoom (view/deskzoom.js): the eye and the pitch move along the desktop's own path, zoom 1 the start
    const e = eyeAt(tOf(S.zoom)), yaw = (S.yaw * Math.PI) / 180, d = Math.hypot(e.up, e.back), p = (e.pitch * Math.PI) / 180;
    const feetY = S.y;
    const eye = [S.x - Math.sin(yaw) * e.back, feetY + e.up, S.z - Math.cos(yaw) * e.back];
    const f = [Math.sin(yaw) * Math.cos(p), -Math.sin(p), Math.cos(yaw) * Math.cos(p)];
    camera.position.set(eye[0], eye[1], -eye[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(eye[0] + f[0], eye[1] + f[1], -(eye[2] + f[2]));
    camera.far = 150 + 200 * S.zoom;
    camera.fov = wideFov(camera.aspect, d);
    camera.updateProjectionMatrix();
  }
  // A narrow screen (a phone in portrait) with `minCells` set: the vertical angle opened until the ground at the
  // character's feet spans at least that many cells across (the game's 25 degrees show ~6 on a 390x844 screen); a
  // screen wide enough keeps the game's own angle. null: always the game's.
  let minCells = null;
  function wideFov(aspect, dist) {
    if (!minCells) return FOV;
    const half = Math.atan(minCells / 2 / dist);
    return Math.max(FOV, (2 * Math.atan(Math.tan(half) / aspect) * 180) / Math.PI);
  }
  function resize() {
    const w = host.clientWidth || 800, h = host.clientHeight || 600;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  // The desktop draws a body on its cell's tile: the server's height less STAND, plus the tile's own height offset (a
  // road tile 0.15 over the street beside it; measured on the desktop: its pivot -5.0 on the street, -4.85 on the road,
  // the server's y -4.2 on both). The page has no tile ids, so it reads that offset off the client's own ground mesh at
  // the cell's centre: the top found from 0.25 over the floor's height down to it (the tiles' offsets are 0 .. 0.2).
  const FLOOR_BAND = 0.25;
  const FLAT_STEP = 0.6;   // (a flat-topped low thing's invisible step: its top over the floor the body stands on)
  // the walk clip's pace (ours walking with Shift: 0.02 a step, 1 cell a second); the run clip's is the body's Movespeed's
  // (view/motion.js runPace)
  const WALK_CLIP_PACE = 1.0;
  let followed = null;   // the drawn place the camera keeps on (ours: focus)
  // The heights of the ground at each cell's centre, per chunk object (its full look, or its light look's mesh): every
  // triangle's height at the cell centres it covers, filled a slice at a time (FLOOR_SLICE_MS a frame) after the chunk
  // comes in; a lookup is then a read. (A ray against a chunk's mesh tested its every triangle: ~2 ms a lookup.)
  const FLOOR_SLICE_MS = 0.4;
  const floorJobs = [];   // [{obj, gen}] indexes still being filled
  const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3();
  function* floorIndexer(obj, index) {
    obj.updateMatrixWorld(true);
    const meshesIn = [];
    obj.traverse((n) => { if (n.isMesh && n.geometry?.attributes?.position) meshesIn.push(n); });
    for (const m of meshesIn) {
      const pos = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : pos.count, M = m.matrixWorld;
      for (let t = 0; t + 2 < n; t += 3) {
        const i0 = ix ? ix.getX(t) : t, i1 = ix ? ix.getX(t + 1) : t + 1, i2 = ix ? ix.getX(t + 2) : t + 2;
        _p.fromBufferAttribute(pos, i0).applyMatrix4(M); _q.fromBufferAttribute(pos, i1).applyMatrix4(M); _r.fromBufferAttribute(pos, i2).applyMatrix4(M);
        // (three's world: x east, y up, z = - the game's z)
        const x0 = Math.ceil(Math.min(_p.x, _q.x, _r.x) - 1e-6), x1 = Math.floor(Math.max(_p.x, _q.x, _r.x) + 1e-6);
        const z0 = Math.ceil(Math.min(_p.z, _q.z, _r.z) - 1e-6), z1 = Math.floor(Math.max(_p.z, _q.z, _r.z) + 1e-6);
        if (x0 <= x1 && z0 <= z1) {
          const d = (_q.z - _r.z) * (_p.x - _r.x) + (_r.x - _q.x) * (_p.z - _r.z);
          if (Math.abs(d) > 1e-9) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
            const a = ((_q.z - _r.z) * (x - _r.x) + (_r.x - _q.x) * (z - _r.z)) / d;
            const b = ((_r.z - _p.z) * (x - _r.x) + (_p.x - _r.x) * (z - _r.z)) / d, c = 1 - a - b;
            if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
            const key = `${x},${-z}`, y = a * _p.y + b * _q.y + c * _r.y;
            const list = index.get(key);
            if (list) list.push(y); else index.set(key, [y]);
          }
        }
        if ((t & 127) === 0) yield;
      }
    }
    index.ready = true;
  }
  function floorIndexOf(obj) {
    if (!obj) return null;
    if (!obj.userData.floorIndex) {
      const index = new Map();
      obj.userData.floorIndex = index;
      floorJobs.push({ gen: floorIndexer(obj, index) });
    }
    return obj.userData.floorIndex;
  }
  const floorBuild = { ms: 0, max: 0, frames: 0 };   // (tests: the index's own time a frame)
  function floorSlices() {
    if (!floorJobs.length) return;
    const t0 = performance.now();
    while (floorJobs.length && performance.now() - t0 < FLOOR_SLICE_MS) {
      const job = floorJobs[0];
      if (job.gen.next().done) floorJobs.shift();
    }
    const ms = performance.now() - t0;
    floorBuild.ms += ms; floorBuild.frames++; floorBuild.max = Math.max(floorBuild.max, ms);
  }
  // -> the lift, or null while that chunk's index is still being filled
  function floorUp(x, y, z) {
    const fy = y - STAND, cx = Math.round(x), cz = Math.round(z);
    const key = `${Math.floor((cx + 8) / 16)}_${Math.floor((cz + 8) / 16)}`;
    const full = fulls.get(key), obj = full && full.visible ? full : meshes.get(key);
    const index = floorIndexOf(obj);
    if (!index || !index.ready) return null;
    // (the lowest top in the band, the floor's own height included: a decal or leaves over the tile do not lift the body;
    // measured at the fence spot -227.8 197.3: the desktop's pivot -4.85, the road tile, under leaves at -4.75)
    let low = Infinity;
    for (const h of index.get(`${cx},${cz}`) || []) {
      const d = h - fy;
      if (d >= -0.004 && d <= FLOOR_BAND && d < low) low = d;
    }
    const up = Number.isFinite(low) && low > 0.004 ? low : 0;
    // A low thing with a flat top over the floor (the grid's object cube right over the floor the body stands on, which
    // the server lets it walk into: a small round rock, a tree stump, a log, a chair, an egg): the desktop stands the
    // body on it, the position itself unchanged. Its height there is the thing's own: a small round rock's invisible
    // step FLAT_STEP over the floor (measured at -240 161 and -264 146: the feet 0.5 over the road beside, at the
    // step's top), a chair's seat 0.5, a stump or a log 0.7. The grid does not say which thing it is: every one stands
    // the body on the rocks' step, the others within a tenth of a cell of the desktop's.
    const cell = solid.cellAt?.(cx, cz), f = Math.round(fy);
    return cell?.cubes.some((c) => c.y === f + 1 && c.kind === K.object) ? Math.max(up, FLAT_STEP) : up;
  }
  let floorBudget = 0;   // (lookups left this frame)
  const floorStat = { n: 0, ms: 0, max: 0 };   // (tests: the lookups' cost)
  function liftOf(it, s) {
    const key = `${Math.round(s.x)},${Math.round(s.z)},${Math.round(s.y * 10)},${groundVer}`;
    if (it.floorKey !== key && (floorBudget > 0 || it.kind === "me")) {
      floorBudget--; it.floorKey = key;
      const t0 = performance.now();
      const up = floorUp(s.x, s.y, s.z);
      if (up == null) it.floorKey = null; else it.floorUp = up;   // (its chunk's index not ready: asked again later)
      const ms = performance.now() - t0;
      floorStat.n++; floorStat.ms += ms; floorStat.max = Math.max(floorStat.max, ms);
    }
    return it.floorUp || 0;
  }
  let glowHeld = null;   // (the tests' still pulse: seconds into it, or null)
  // smooth each entity toward where the server put it (a jump of more than 3 cells is a teleport: no glide)
  function frame(dt) {
    lightNow.dt = dt;
    // (the glows' pulse: one clock, kept within one beat, pi seconds, for a phone's shorter floats; the tests may hold it)
    if (glowHeld == null) glowClock.value = (glowClock.value + dt) % Math.PI;
    blood.k = Math.min(1, Math.max(0, blood.k + (blood.on ? dt : -dt)));   // (the Blood Night's red, in and out over a second)
    grass?.tick(dt);
    if (lidSwing.size) tickLids(dt);
    tickDoors();
    if ((caveClock -= dt) <= 0) {
      caveClock = 0.1;
      sunState.count = caveCount(S, darkCols, undefined, caveRule);
      sunState.cave = sunState.count / 100;
    }
    floorBudget = 2;
    floorSlices();
    // (view/motion.js: the desktop's glide, turns and run clip, the same for every body, ours included)
    const k = glideK(dt);
    for (const it of ents.values()) {
      const s = it.shown, t = it.target;
      // (a creature the desktop would not show is not drawn, its name, bars and words with it: one on a floor the roof cut
      // hides, one behind walls under a cover. The page says which (e.hidden: audio/hearing.js's rules); with no word
      // from it, the roof cut's own rule: view/levels.js)
      const drawn = it.kind === "me" || (it.cut != null ? !it.cut : actorDrawn(t.y, lvStandY, lvTarget.hidden, it.kind === "npc"));
      if (it.grp.visible !== drawn) it.grp.visible = drawn;
      const jumped = Math.hypot(t.x - s.x, t.z - s.z) > 3 || Math.abs(t.y - s.y) > 2;   // (a teleport: no glide, no turn)
      // (how far behind, and which way, before this frame's move: a slow screen's frame closes the whole gap at once,
      // and a body that moved this frame still runs and faces its way)
      const lag = lagOf(s, t), wayX = t.x - s.x, wayZ = t.z - s.z;
      if (jumped) Object.assign(s, t);
      else { s.x += (t.x - s.x) * k; s.y += (t.y - s.y) * k; s.z += (t.z - s.z) * k; }
      const lift = liftOf(it, s);
      it.liftShown = jumped || it.liftShown == null ? lift : it.liftShown + (lift - it.liftShown) * k;
      it.grp.position.set(s.x, s.y - STAND + it.liftShown, s.z);
      const moving = !jumped && lag > RUN_LAG, rest = it.actor?.rest || undefined;
      it.movingNow = moving;   // (its cart's second animal walks with it: view/carts.js)
      // (a model that came after the body faced somewhere keeps that way: its own rest differs from the stand-in's)
      if (it.facing) { it.grp.rotation.y = yawFor(it.facing[0], it.facing[1], rest); it.facing = null; it.restAt = rest; }
      else if (it.restAt !== rest) {
        const f = facingOf(it.grp.rotation.y, it.restAt);
        it.grp.rotation.y = yawFor(f[0], f[1], rest); it.restAt = rest;
        if (it.turn) it.turn = null;
      }
      if (it.heldYaw != null) it.grp.rotation.y = it.heldYaw;
      else {
        if (it.pending) {   // a turn in place (a turn record): over 0.1 .. 0.2 s; asked for while one runs, not taken
          const want = yawFor(it.pending[0], it.pending[1], rest);
          if (!it.turn) it.turn = startTurn(it.grp.rotation.y, want);
          it.pending = null;
        }
        if (it.turn) [it.grp.rotation.y, it.turn] = stepTurn(it.turn, dt);
        else if (moving) it.grp.rotation.y = walkTurn(it.grp.rotation.y, it.input ? yawFor(it.input[0], it.input[1], rest) : yawFor(wayX, wayZ, rest), dt);
      }
      // the run clip while the drawn body is behind where it is, at the body's own Movespeed pace; else the idle clip.
      // (Ours walking with Shift: the walk clip at its pace; a model with no run clip runs with its walk clip.)
      const a = it.actor;
      if (a && kit && it.hands) holdWeapons(it);
      if (a && a.dead) a.mixer.update(dt);   // (its death clip runs out and holds its last frame)
      else if (a) {
        const busy = a.once && performance.now() < a.once.until;   // an attack, damaged or spell clip still playing
        if (!busy && a.once) { a.state = a.once.name; a.once = null; }
        // (a weapon in hand: its own idle and run states, world/weapons.js; the pace and the blend are the plain clip's)
        const walking = it.kind === "me" && it.slow;
        // (a rider plays its idle while its mount walks: view/riding.js)
        const plain = !moving || it.ride?.inst ? "idle" : walking && a.acts.walk ? "walk" : a.acts.run ? "run" : a.acts.walk ? "walk" : "idle";
        // (a skill action's clip while the body stands: searching, fishing; a running body runs, and the clip is back when it stands)
        const held = !busy && !moving && it.action ? actionAct(it, a) : null;
        const want = held || stanceOf(it, a, plain);
        const pace = plain === "idle" ? 1 : walking ? WALK_CLIP_PACE : runPace(it.moveSpeed);
        if (!busy && (want !== a.state || (held && a.actSeq !== it.action.seq)) && a.acts[want]) {
          const from = a.acts[a.state], to = a.acts[want];
          to.reset().play();
          if (held) {
            a.actSeq = it.action.seq;
            if (it.action.phase != null) to.time = to.getClip().duration * it.action.phase;   // (a viewer who walked in mid-action joins the loop where it is)
          }
          if (from && from !== to) from.crossFadeTo(to, held ? 0.15 : fadeSeconds(pace, plain, from.getClip().duration), false);
          a.state = want;
          poseShield(a, held ? "idle" : want);
        }
        if (plain !== "idle" && a.acts[want]) a.acts[want].timeScale = pace * (want !== plain ? a.acts[want].rate || 1 : 1);
        a.mixer.update(dt);
        if (it.ride) riding.frame(it, moving, it.moveSpeed, dt, seatedInCart(it.ride.def, it.cart, look.carts?.carts?.[it.cart?.cartType]?.seat, it.grp.visible));
        else if (it.carried) carrying.frame(it, dt);
      }
    }
    // the camera on our body where this frame draws it (not where the frame before did: the body would shake on the
    // screen by each frame's step)
    if (followed) { S.x = followed.x; S.y = followed.y - STAND; S.z = followed.z; }
    // the target's mark (view/targetmark.js): the picked ring on the floor the body is drawn standing on (a ring at the
    // grid's floor lay buried under a drawn floor that stands higher); the attack's red outline is drawn after the frame
    const tg = targetId != null && ents.get(targetId);
    const mark = markOf(targetMode, !!tg && tg.grp.visible);
    targetMesh.visible = mark.ring;
    if (mark.ring) targetMesh.position.set(tg.shown.x, tg.grp.position.y + MARK.ringUp, tg.shown.z);
    fxFrame(dt);
    placeCamera();
    itemsFrame();
    // (the lit effects take the sky's and the sun's light, as the torches' lit flames do; never over their own colour)
    _fxLight.copy(hemi.color).add(sun.color); _fxLight.setRGB(Math.min(1, _fxLight.r), Math.min(1, _fxLight.g), Math.min(1, _fxLight.b));
    // (the hovering ones' model child rises and sinks over its seat, as the desktop's own controller moves it: world/lift.js
    // hoverAt; what hangs outside that child (the unstable quartz's base) and the name plate stay)
    hoverTime += dt;
    for (const it of ents.values()) {
      const a = it.actor;
      if (a?.child && HOVER.has(Number(it.actorType)) && !a.dead) a.child.node.position.y = a.child.y + hoverAt(hoverTime);
    }
    // (the creatures that carry their own particles, the Wisp's glow: each shown one's origin, its model's, this frame)
    for (const [id, it] of ents) {
      const root = it.actor?.root;
      if (!root || !it.grp.visible || it.actor.dead || !carriedOf(it.actorType)) continue;
      root.getWorldPosition(_carry);
      // (its particles hang under the model child: they rise and sink with a hovering one's)
      const ch = it.actor.child;
      if (ch && HOVER.has(Number(it.actorType))) _carry.y += (ch.node.position.y - ch.y) * root.scale.y;
      effects.carry(id, it.actorType, { x: _carry.x, y: _carry.y, z: -_carry.z });
    }
    // the carts behind their mounts (view/carts.js), where this frame draws each mount
    const cartList = [];
    for (const [id, it] of ents) {
      if (!it.cart) continue;
      cartList.push({ id, cartType: it.cart.cartType, parked: !!(it.cart.flags & 4), loaded: !!(it.cart.flags & 2), shown: it.grp.visible, pos: it.grp.position,
        facing: facingOf(it.grp.rotation.y, it.actor?.rest || undefined), hitch: mountDef(it.cart.mountId)?.hitch,
        mount: mountDef(it.cart.mountId), moving: !!it.movingNow, moveSpeed: it.moveSpeed,
        anchors: riding.chainAnchors(it, carts.frameOf(id))?.map((p) => entG.worldToLocal(p).toArray()) || null });
    }
    carts.sync(cartList, dt);
    // (a ridden mount's saddles for the cart this frame drew: view/gear.js)
    for (const [id, it] of ents) if (it.ride?.gear || (it.kind === "mount" && it.cart)) it.gearState = riding.gearFrame(it, carts.frameOf(id));
    // (a rider whose mount seats it in its cart: on the bench where this frame drew the cart, world/cartseat.js)
    for (const [id, it] of ents) {
      if (!it.ride?.inCart) continue;
      const s = carts.seatOf(id);
      if (s) riding.seatInCart(it, s.holder, s.seat, dt);
    }
    effects.frame(dt, camera, _fxLight);
    orbs.frame(orbHolders(), dt, camera, _fxLight);
    xmasDecor.frame();
    placePlates();
    placeSun();
    waterFrame();
    xmasGen.frame(dt, _fxLight);
    falls?.frame({ x: S.x, y: S.y, z: S.z, hidden: shading ? lvTarget.hidden : null }, camera, _fxLight);
    // (the snow: under the open sky only, no map cube over our head (the cut plane's height, set each frame: a roof, a
    // ceiling, a deck; not the levels' roof cut, which also opens a house we only stand beside), and out of caves)
    renderer.getDrawingBufferSize(_snowBuf);
    if (snowCity) snow.setOn(snowHere(snowWant, true, snowCover.cityAt(Math.floor(S.x + 0.5), Math.floor(S.z + 0.5))));   // (bits 0 and 2: Basile only)
    snow.frame({ x: S.x, y: S.y, z: S.z, covered: cut.constant < 1000, cave: sunState.count }, camera, _fxLight, dt, _snowBuf.y);
    snowCover.frame(cut.constant < 1000 || sunState.count > 50, performance.now());   // (the lying snow held off under a roof, in a cave)
    // (the light look draws no torch models: their flames are left out there, their light kept, or a cave on a phone
    // would be black)
    if (torches) {
      torches.mesh.material.uniforms.uTLight.value.copy(hemi.color).add(sun.color);
      camera.updateMatrixWorld();
      torches.frame(dt, { x: S.x, y: S.y, z: S.z, hidden: shading ? lvTarget.hidden : null }, sunState.hour, sunState.count > ((rdoc.torches.rule && rdoc.torches.rule.cave) ?? 50), camera, torchForce, look.mode === "full", carriedNow().concat(effects.lights()).concat(xmasGen.lights(torches.stats.on)));
    }
    placeHole();
    hideFrame(dt);
    if (shading) {   // the desktop's hidden level eases toward its target; the block level is set at once
      lvU.uLvHidden.value = easeHidden(lvU.uLvHidden.value, lvTarget.hidden, dt);
      lvU.uLvBlock.value = lvTarget.block;
      lvU.uLvOn.value = cover ? 1 : 0;
      renderer.getDrawingBufferSize(_buf);
      lvU.uLvRes.value.copy(_buf);
    }
    renderer.render(scene, camera);
    if (drawnAsked) { drawnAsked = false; drawnLast = pictureVaried(); }   // (the blank check's sample, right after the draw)
    markDrawn = mark.outline ? drawOutline(tg) : 0;
    // the other lines (view/targetmark.js highlightOf): gold around whoever carries a Christmas present, magenta around our
    // own Pleas while we carry it; the same line as the attack's, the attack target keeping its red one alone
    hlDrawn.length = 0;
    for (const [id, it] of ents) {
      const kind = (it.carryType || it.plea) && it.grp.visible ? highlightOf({ carry: it.carryType, plea: it.plea, attacked: mark.outline && id === targetId }) : null;
      if (kind && drawOutline(it, highlightColor(kind))) hlDrawn.push({ id, kind, color: highlightColor(kind) });
    }
  }

  // The sun at the game's hour (view/light.js): its direction, the shadow's strength (outdoors 0.8, under a cover 1), and
  // the shadow camera on the character, moved in whole texels along the light's own axes (the desktop's stable fit:
  // the edges do not crawl while walking). Three's light shines from its position toward its target (z mirrored).
  const _lx = new THREE.Vector3(), _ly = new THREE.Vector3(), _lz = new THREE.Vector3(), _ctr = new THREE.Vector3();
  function placeSun() {
    if (!rdoc) return;
    const covered = !NIGHT && !!sunState.cave;   // (without the night: under a cover the earlier light, no shadow)
    // The desktop eases one number, the cave share, toward count / 100 by clamp01(dt x speed) a frame (in time, not in
    // frames: measured at 30 and 120 fps), and takes the colours, the shadow's strength and the page's sun straight from it.
    sunState.share = easeShare(sunState.share, sunState.cave, lightNow.dt, rdoc.light.speed);
    const t = NIGHT ? lightTarget(rdoc.light, sunState.hour, sunState.share) : lightTarget(rdoc.light, 12, 0);
    const d = sunTravel(t.euler[0], t.euler[1]);
    sunState.travel = d;
    sunState.strength = t.shadow;
    _lz.set(d[0], d[1], -d[2]).normalize();                   // (three's axes)
    _lx.set(0, 1, 0).cross(_lz).normalize();
    _ly.copy(_lz).cross(_lx).normalize();
    const texel = (2 * SHADOW_HALF) / SHADOW_MAP;
    _ctr.set(S.x, S.y, -S.z);
    const a = Math.round(_ctr.dot(_lx) / texel) * texel, b = Math.round(_ctr.dot(_ly) / texel) * texel, c = _ctr.dot(_lz);
    _ctr.copy(_lx).multiplyScalar(a).addScaledVector(_ly, b).addScaledVector(_lz, c);
    sun.target.position.copy(_ctr);
    sun.position.copy(_ctr).addScaledVector(_lz, -SHADOW_BACK);
    // In a cave the page takes the sun away by the share (the ceiling's shadow over the floor: a cave's mouth keeps part of
    // it), so walking in or out never jumps; the shadow map (about 2 ms a frame) is drawn until the sun is all but gone.
    sunState.sunK = NIGHT ? 1 - Math.min(1, sunState.share) : 1;
    const sunGone = sunState.sunK < 0.01;
    sun.shadow.intensity = sunGone ? 0 : Math.min(1, SHADOW_PAGE * t.shadow / rdoc.light.shadow.outdoor);
    renderer.shadowMap.autoUpdate = sunState.shadows && !sunGone;
    lightNow.colors = t.colors;
    const day = rdoc.light.day, lc = lightNow.colors;
    const sky = pageScale(lc[0], day[0]), eq = pageScale(lc[1], day[1]), sn = pageScale(lc[3], day[3]);
    hemi.color.setRGB(PAGE_SKY[0] * sky[0], PAGE_SKY[1] * sky[1], PAGE_SKY[2] * sky[2]);
    hemi.groundColor.setRGB(PAGE_SKY[0] * PAGE_GROUND_K[0] * eq[0], PAGE_SKY[1] * PAGE_GROUND_K[1] * eq[1], PAGE_SKY[2] * PAGE_GROUND_K[2] * eq[2]);
    sun.color.setRGB(PAGE_SUN[0] * sn[0], PAGE_SUN[1] * sn[1], PAGE_SUN[2] * sn[2]);
    sun.color.multiplyScalar(sunState.sunK);
    // a Blood Night: the light a little redder (PLACEHOLDER: fitted to the desktop's pixels at night, red up and green and
    // blue down a few percent; the desktop's own rule for it is not known)
    if (blood.k > 0) for (const c of [hemi.color, hemi.groundColor, sun.color]) c.setRGB(c.r * (1 + (BLOOD_LIGHT[0] - 1) * blood.k), c.g * (1 + (BLOOD_LIGHT[1] - 1) * blood.k), c.b * (1 + (BLOOD_LIGHT[2] - 1) * blood.k));
    hemi.intensity = Math.PI; sun.intensity = Math.PI;
    if (covered) {   // (the earlier light: the page's own sky, ground and sun, from its own side)
      hemi.color.set(0xffffff); hemi.groundColor.set(0x8a929c); hemi.intensity = 0.62 * Math.PI;
      sun.color.set(0xffffff); sun.intensity = 0.5 * Math.PI;
      sun.position.copy(_ctr).addScaledVector(_lx.set(0.35, 0.9, 0.5).normalize(), SHADOW_BACK);
    }
  }
  const lightNow = { colors: null, dt: 0 };
  // the Blood Night's share of the red light (0..1), eased toward its target over about a second
  const blood = { k: 0, on: false };
  const BLOOD_LIGHT = [1.06, 0.96, 0.92], BLOOD_WATER = [1.12, 0.9, 0.97];
  let torchForce = null, waterLook = true;
  const _wf = new THREE.Vector3();
  function waterFrame() {
    if (!rdoc || !rdoc.water) return;
    solidFrame();
    depthFrame();
    wU.uWTime.value = performance.now() / 1000;
    camera.getWorldDirection(_wf);
    wU.uWEye.value.copy(camera.position);
    wU.uWFwd.value.copy(_wf);
    wU.uWRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
    wU.uWUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
    const tv = Math.tan(((camera.fov / 2) * Math.PI) / 180);
    wU.uWTan.value.set(tv * camera.aspect, tv);
    const d = sunState.travel, w = lightNow.colors ? lightNow.colors[5] : [1, 1, 1, 1];
    wU.uWSunDir.value.set(-d[0], -d[1], -d[2]);
    wU.uWSunCol.value.copy(sun.color);
    wU.uWSky.value.copy(hemi.color);
    const bw = (i) => 1 + (BLOOD_WATER[i] - 1) * blood.k;   // (a Blood Night's water: redder too)
    wU.uWTint.value.set(w[0] * WATER_PAGE[0] * bw(0), w[1] * WATER_PAGE[1] * bw(1), w[2] * WATER_PAGE[2] * bw(2), w[3] ?? 1);
  }
  if (rdoc) { hemi.intensity = Math.PI; sun.intensity = Math.PI; }

  // the click target on the ground: screen point -> {x, y, z} in game cells, or null
  const ray = new THREE.Raycaster();
  // accept(point) -> bool: the first hit it takes (a wall top in front of the floor clicked is passed over), else the first
  // the point under a screen point on the flat level y (game cells; no meshes: a few microseconds, for every frame)
  const _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _hit = new THREE.Vector3();
  function pickPlane(clientX, clientY, y) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
    _plane.constant = -y;
    return ray.ray.intersectPlane(_plane, _hit) ? { x: _hit.x, y, z: -_hit.z } : null;
  }
  // the height over which nothing is drawn (a roof or a floor over us is cut away): a press goes through what is not drawn
  const pressTop = () => (shading ? lvU.uLvHidden.value - 15.5 : cut.constant);
  // a hit the press takes: a mesh drawn now (hider.js drawnForPress: not a part hidden over the character) whose material
  // draws it at that point of the screen (levels.js pressDrawn: not cut, not seen through, not a grass card) and whose
  // texture is not clear there (a card's see-through texel: a net, a hook, a grass fringe over a ledge)
  function pressable(h, d) {
    if (!drawnForPress(h.object)) return false;
    const m = h.object.material, sh = shading && m?.userData?.shading;
    if (sh && !pressDrawn(sh, h.point.y, lvU.uLvHidden.value, lvU.uLvOn.value > 0.5 ? lvU.uLvBlock.value : Infinity, d)) return false;
    return !clearTexel(m, h.uv);
  }
  // the material's texture clear at a hit's texture point: its alpha under the material's alpha test (or none at all on
  // a blended one); each texture's alpha read once
  const alphas = new WeakMap();
  const _uv = new THREE.Vector2();
  function clearTexel(m, uv) {
    const tex = m && !Array.isArray(m) && m.map;
    const cutoff = !tex || !uv ? 0 : m.alphaTest > 0 ? m.alphaTest : m.transparent ? 0.01 : 0;
    if (!cutoff) return false;
    let a = alphas.get(tex);
    if (a === undefined) {
      a = null;
      const img = tex.image, w = img?.width, hh = img?.height;
      try {
        if (w && hh) {
          const c = document.createElement("canvas");
          c.width = w; c.height = hh;
          const g = c.getContext("2d", { willReadFrequently: true });
          g.drawImage(img, 0, 0);
          a = { w, h: hh, data: g.getImageData(0, 0, w, hh).data };
        }
      } catch { a = null; }   // (an image the page may not read: the texel counts as drawn)
      alphas.set(tex, a);
    }
    if (!a) return false;
    tex.transformUv(_uv.copy(uv));   // (wrap, repeat, offset, flip: the texture's own place)
    const px = Math.min(a.w - 1, Math.max(0, Math.floor(_uv.x * a.w))), py = Math.min(a.h - 1, Math.max(0, Math.floor(_uv.y * a.h)));
    return a.data[4 * (py * a.w + px) + 3] / 255 < cutoff;
  }
  function pick(clientX, clientY, accept = null) {
    const r = canvas.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v, camera);
    const top = pressTop(), d = pressDistance(v.x, v.y, r.width / r.height);
    const hits = ray.intersectObjects(groundG.children, true).filter((h) => h.point.y <= top + 0.01 && pressable(h, d))
      .map((h) => ({ x: h.point.x, y: h.point.y, z: -h.point.z, t: h.distance }));
    if (!hits.length) return null;
    return (accept && hits.find(accept)) || hits[0];
  }
  // the line of sight through a screen point, in game cells: {o: where it starts, d: its direction (length 1)}; a hit's
  // `t` is its distance along it. top: nothing above that height is drawn for a press (a roof over us)
  function sightLine(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    return { o: { x: o.x, y: o.y, z: -o.z }, d: { x: d.x, y: d.y, z: -d.z }, top: pressTop() };
  }

  // the creature under a screen point (its model, its capsule or its name): its id, or null (skip: an id passed over,
  // our own character in front of the one clicked)
  // On the screen, not by the meshes: each creature's box from its feet to the top of its model (its name plate's
  // height), as wide as a third of that, plus a few pixels' slack; the nearest centre wins. (A skinned model's triangles
  // are where its bones put them: a ray against the bind pose misses; this is also how a click "near" one lands.)
  // slack: the pixels around a creature's box that still count (a finger is wider than a mouse pointer)
  function pickEntity(clientX, clientY, skip = null, slack = 6) {
    const r = canvas.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
    const at = (p, up) => { const v = new THREE.Vector3(p.x, p.y - STAND + up, -p.z).project(camera); return [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height, v.z]; };
    let best = null, bestD = Infinity;
    for (const [id, it] of ents) {
      if (id === skip || !it.grp.visible) continue;
      // (up to the name plate, or to the drawn model's top where it stands higher: a big worm risen out of the ground)
      const top = Math.max(1.2, it.lab.position.y - 0.3, it.actor?.drawnTop ?? 0);
      const [fx, fy, fz] = at(it.shown, 0), [, ty] = at(it.shown, top);
      if (fz > 1) continue;   // (behind the camera)
      const half = Math.max(10, (fy - ty) / 3) + slack;
      if (x < fx - half || x > fx + half || y < ty - slack || y > fy + slack + 2) continue;
      const d = Math.hypot(x - fx, y - (fy + ty) / 2);
      if (d < bestD) { bestD = d; best = id; }
    }
    return best;
  }
  // the target's ring (red, under the creature clicked)
  // the ring under the creature clicked: white while it is only picked, red once the server made it our attack target
  let targetId = null, targetMode = "attack", markDrawn = 0;
  const hlDrawn = [];   // the other lines drawn this frame (view/targetmark.js highlightOf): [{id, kind, color}]
  const targetMesh = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 28), new THREE.MeshBasicMaterial({ color: MARK.select, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));   // (it wins over a floor drawn at its own height)
  targetMesh.rotation.x = -Math.PI / 2;
  targetMesh.visible = false;
  // The creature under attack: a red line around its body, as on the desktop (view/targetmark.js). After the frame its
  // meshes are drawn again over it with two plain materials: once into the stencil where the body shows, then eight
  // times in red a step to each side, only where the body is not. No light, no fog, no darkness: the line is as red in
  // a cave at night as at noon; what stands in front of the body hides the line too (the frame's own depth).
  const markU = { uMarkStep: { value: new THREE.Vector2() }, uMarkPull: { value: MARK.pull } };
  const markMat = (opts) => {
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, toneMapped: false, depthWrite: false, stencilWrite: true, stencilRef: 1, ...opts });
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, markU); sh.vertexShader = outlineVertex(sh.vertexShader); };
    return m;
  };
  const markBody = markMat({ colorWrite: false, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  const markLine = markMat({ color: MARK.attack, stencilFunc: THREE.NotEqualStencilFunc });
  const _markBuf = new THREE.Vector2(), _markMeshes = [], _markKept = [];
  function drawOutline(it, color = MARK.attack) {
    const body = it?.body;
    if (!body) return 0;
    markLine.color.set(color);
    _markMeshes.length = 0; _markKept.length = 0;
    body.traverse((n) => { if (n.isMesh && n.visible && n.material) { _markMeshes.push(n); _markKept.push(n.material); } });
    if (!_markMeshes.length) return 0;
    renderer.getDrawingBufferSize(_markBuf);
    const auto = renderer.autoClear, reset = renderer.info.autoReset;
    renderer.autoClear = false; renderer.info.autoReset = false;   // (over the frame just drawn; its counts stay the frame's)
    try {
      for (const n of _markMeshes) n.material = markBody;
      markU.uMarkStep.value.set(0, 0);
      renderer.render(body, camera);
      for (const n of _markMeshes) n.material = markLine;
      for (const [x, y] of outlineSteps(_markBuf.x, _markBuf.y, renderer.getPixelRatio())) {
        markU.uMarkStep.value.set(x, y);
        renderer.render(body, camera);
      }
    } finally {
      _markMeshes.forEach((n, i) => { n.material = _markKept[i]; });
      renderer.autoClear = auto; renderer.info.autoReset = reset;
    }
    return _markMeshes.length;
  }

  // ---- the fight's pictures ----------------------------------------------------------------------------------------
  // a one-shot clip on a creature (CreatureAnimation: attack 10, spell 12, damaged 13): played once, then back to
  // walk / idle; a creature whose model has no such clip shows nothing (as a model with no clip at all)
  // A player's attack, spell or special is the state its hands make of it (world/weapons.js: a sword swing, a bow shot,
  // a shield bash by the game's own odds), from the weapons' clips; no such state: nothing new plays, as on the desktop.
  const ONCE_BASE = { attack: "Attack", spell: "Spell", special: "Special" };
  function playOnce(id, name) {
    const it = ents.get(id), a = it?.actor;
    if (!a || a.dead) return false;
    it.action = null;   // (any other move of the body ends a skill action for the look, as on the desktop)
    if (kit && it.hands && ONCE_BASE[name]) {
      name = stateName(ONCE_BASE[name], it.hands[0], it.hands[1]);
      if (!stateAct(a, name)) return false;
    } else if (kit && it.hands && name === "damaged" && stateName("Damage", it.hands[0], it.hands[1]) !== "Damage") {
      return false;   // (the game has a hurt move for bare hands only: with a weapon in hand none plays)
    }
    if (!a.acts[name]) return false;
    const to = a.acts[name], from = a.acts[a.once ? a.once.name : a.state];
    to.reset();
    to.setLoop(THREE.LoopOnce, 1);
    to.clampWhenFinished = false;
    to.timeScale = to.rate || 1;
    to.play();
    if (from && from !== to) from.crossFadeTo(to, 0.08, false);
    a.once = { name, until: performance.now() + (to.getClip().duration / (to.rate || 1)) * 1000 * 0.95 };
    poseShield(a, name);
    return true;
  }
  // a death at 0 health: its death clip, held on the last frame until the server removes it; no clip: the model
  // sinks and tips over (a placeholder)
  function die(id) {
    const it = ents.get(id), a = it?.actor;
    if (!it || it.dying) return;
    it.dying = true;
    it.action = null;
    if (a && a.acts.death) {
      const to = a.acts.death, from = a.acts[a.once ? a.once.name : a.state];
      to.reset(); to.setLoop(THREE.LoopOnce, 1); to.clampWhenFinished = true; to.play();
      if (from && from !== to) from.crossFadeTo(to, 0.1, false);
      a.dead = true;
    } else {
      fx.push({ kind: "tip", obj: it.body, t: 0, life: 0.6 });
    }
    it.lab.visible = false;
  }
  // a number over a creature's head (the game's damage text: ApogeaThick, a dark outline), rising and fading
  function floatText(id, canvas, { color = null, rise = 0.9, life = 1.1 } = {}) {
    const it = ents.get(id);
    if (!it) return null;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.LinearSRGBColorSpace;
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, color: color || 0xffffff }));
    const k = 0.4 / 30;
    s.scale.set(canvas.width * k, canvas.height * k, 1);
    s.renderOrder = 12;
    const y0 = it.lab.position.y + 0.15;
    s.position.set(it.shown.x + (Math.random() - 0.5) * 0.3, it.shown.y - STAND + y0, it.shown.z);
    entG.add(s);
    fx.push({ kind: "float", obj: s, t: 0, life, rise, y0: s.position.y });
    return s;
  }
  // PLACEHOLDER pictures for the spell effects and projectiles (the game's own particle effects are not ported): a
  // flash (a growing, fading sphere) where an Effect lands, a glowing ball flying from a caster to its target
  const flashGeo = new THREE.SphereGeometry(0.5, 16, 10);
  function flash(pos, color = "#ffd24a", size = 1) {
    const m = new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
    m.position.set(pos.x, groundOfEffect(pos.y) + 0.6, pos.z);
    m.scale.setScalar(0.2 * size);
    markG.add(m);
    fx.push({ kind: "flash", obj: m, t: 0, life: 0.45, size });
  }
  function shot(from, to, color = "#9fd0ff", seconds = 0.35) {
    const m = new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }));
    m.scale.setScalar(0.35);
    markG.add(m);
    fx.push({ kind: "shot", obj: m, t: 0, life: seconds, from: { ...from }, to: { ...to } });
  }
  // ---- items on the ground: each one its picture (the client's item sprite, the assets' ui/items/<type>.png) standing
  // up on its cell, turned to the camera. As the desktop's, the picture takes the scene's light (the day's, a cave's, the
  // torches', a carried light): at night it is as dark as the ground it lies on, and in a cave with no light it does
  // not show. Nothing lies under it. A loot bag has its sparkles (view/bagfx.js: small squares that take no light, so
  // they show in the dark too) and, holding an item of a rarity, that rarity's colour round its picture.
  const groundItems = new Map();   // id -> {mesh, at (game axes), type, pos}
  const iconTex = new Map();       // url -> THREE.Texture
  const texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin("anonymous");
  function iconTexture(url) {
    let t = iconTex.get(url);
    if (!t) {
      t = texLoader.load(url);
      t.colorSpace = THREE.LinearSRGBColorSpace;
      t.magFilter = t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      iconTex.set(url, t);
    }
    return t;
  }
  const itemGeo = new THREE.PlaneGeometry(1, 1);
  const itemMats = new Map();      // url ("" for no picture) -> the lit material
  function itemMaterial(url) {
    let m = itemMats.get(url || "");
    if (!m) {
      m = torchy(new THREE.MeshLambertMaterial(url ? { map: iconTexture(url), alphaTest: 0.3, side: THREE.DoubleSide } : { color: "#c8b27a", side: THREE.DoubleSide }));
      itemMats.set(url || "", m);
    }
    return m;
  }
  const ITEM_SIZE = 0.55, ITEM_UP = 0.32, BAG_SIZE = 0.72;
  // (an item lying in water stands out of the surface: view/watermath.js upOutOfWater)
  const overWater = (x, z, y) => upOutOfWater(solid.cellAt?.(Math.round(x), Math.round(z)), y, K.water);
  // a bag's sparkles: a few unlit squares, each its own colour and size
  const sparkGeo = new THREE.PlaneGeometry(1, 1);
  function sparkMeshes(cfg) {
    const out = [];
    for (let i = 0; i < maxSparks(cfg); i++) {
      const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false, fog: false, toneMapped: false }));
      m.visible = false; m.renderOrder = 5;
      scene.add(m); out.push(m);
    }
    return out;
  }
  // the rarity's colour round a bag's picture: the picture's own shape, a little larger, in one flat colour, behind it
  const glowMats = new Map();
  function glowMaterial(url, color) {
    const k = `${url}|${color}`;
    let m = glowMats.get(k);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ map: iconTexture(url), color, transparent: true, opacity: 0.85, alphaTest: 0.3, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false });
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "diffuseColor.a *= texture2D( map, vMapUv ).a;"); };
      glowMats.set(k, m);
    }
    return m;
  }
  const GLOW_GROW = 1.22;
  function dropExtras(g) {
    for (const m of g.sparkMeshes || []) { scene.remove(m); m.material.dispose(); }
    if (g.glow) scene.remove(g.glow);
    g.sparkMeshes = null; g.sparks = null; g.glow = null;
  }
  // list: [{id, itemType, pos}]; iconUrl(type, count) -> the picture's URL, null (none: a small plain square) or false
  // (nothing drawn)
  // (a loot bag hops when it appears, as the desktop's does when one drops, not when the page meets bags already lying
  // there: one that comes near the character once the page has shown its items for a while)
  let itemsSince = 0;
  const HOP_NEAR = 12, HOP_AFTER = 2;
  function syncItems(list, iconUrl) {
    const keep = new Set(), now = performance.now() / 1000;
    if (!itemsSince) itemsSince = now;
    for (const it of list) {
      keep.add(it.id);
      let g = groundItems.get(it.id);
      const pic = iconUrl(it.itemType, it.count ?? 1);   // (a stack's picture goes by its count: a few coins, a pile)
      if (!g || g.type !== it.itemType || g.rarity !== (it.rarity || 0) || g.pic !== pic) {
        if (g) { scene.remove(g.mesh); dropExtras(g); }
        const mesh = objLit(new THREE.Mesh(itemGeo, itemMaterial(pic || null)));
        // (false: an item that stands for a thing of the map, a bookcase, a chest: the map draws the thing, and the
        // item itself has no picture; it is still there for a click)
        mesh.visible = pic !== false;
        mesh.scale.set(ITEM_SIZE, ITEM_SIZE, 1);
        mesh.renderOrder = 3;
        scene.add(mesh);   // (beside the mirrored world group: its turn to the camera is a plain rotation)
        g = { mesh, at: new THREE.Vector3(), type: it.itemType, pos: it.pos, rarity: it.rarity || 0, pic };
        // (a loot bag: the desktop's own size and pose, view/bagpose.js; its hop if it just dropped near)
        g.bag = pic !== false ? bagLook(it.itemType) : null;
        if (g.bag) {
          mesh.scale.set(g.bag.w, g.bag.h, 1);
          const fresh = !groundItems.has(it.id) && now - itemsSince > HOP_AFTER && Math.hypot(it.pos.x - S.x, it.pos.z - S.z) < HOP_NEAR;
          g.born = fresh ? now : null; g.hopped = fresh;
        }
        const cfg = sparksOf(it.itemType), url = iconUrl(it.itemType), tint = cfg && url ? bagGlow(g.rarity) : null;
        if (cfg) { g.sparks = new Sparks(cfg); g.sparkMeshes = sparkMeshes(cfg); }
        if (tint) {
          g.glow = new THREE.Mesh(itemGeo, glowMaterial(url, tint));
          g.glow.scale.set(mesh.scale.x * GLOW_GROW, mesh.scale.y * GLOW_GROW, 1); g.glow.renderOrder = 2;
          scene.add(g.glow);
        }
        groundItems.set(it.id, g);
      }
      g.pos = it.pos;
      g.at.set(it.pos.x, it.pos.y - STAND + (g.bag ? 0 : ITEM_UP), it.pos.z);   // (a bag: its floor; its frame places it)
      g.up = overWater(it.pos.x, it.pos.z, g.bag ? g.at.y : g.at.y - ITEM_SIZE / 2);
      g.at.y += g.up;
      g.mesh.position.set(g.at.x, g.at.y, -g.at.z);
    }
    for (const [id, g] of groundItems) if (!keep.has(id)) { scene.remove(g.mesh); dropExtras(g); groundItems.delete(id); }
    if (bagId != null) placeBag();
  }
  // each frame: the pictures face the camera
  let sparkClock = 0;
  const camRight = new THREE.Vector3(), camUp = new THREE.Vector3(), camBack = new THREE.Vector3();
  function itemsFrame() {
    const now = performance.now() / 1000, dt = sparkClock ? Math.min(0.1, Math.max(0, now - sparkClock)) : 0;
    sparkClock = now;
    camera.matrixWorld.extractBasis(camRight, camUp, camBack);
    for (const [id, g] of groundItems) {
      if (g.bag) bagPose(g, now, id === bagId);
      else g.mesh.quaternion.copy(camera.quaternion);
      if (g.glow) { g.glow.quaternion.copy(g.mesh.quaternion); g.glow.position.copy(g.mesh.position).addScaledVector(g.bag ? _bN : camBack, -0.02); g.glow.scale.set(g.mesh.scale.x * GLOW_GROW, g.mesh.scale.y * GLOW_GROW, 1); }
      if (!g.sparks) continue;
      g.sparks.step(dt);
      const list = g.sparks.list();
      for (let i = 0; i < g.sparkMeshes.length; i++) {
        const m = g.sparkMeshes[i], p = list[i];
        m.visible = !!p;
        if (!p) continue;
        // (across and deep along the camera's own axes, up along the world's: the squares always face the screen)
        m.position.copy(g.mesh.position).addScaledVector(camRight, p.x).addScaledVector(camBack, p.z + 0.05);
        m.position.y += p.y;
        m.quaternion.copy(camera.quaternion);
        const s = g.sparks.cfg.size * sparkSize(p.t), c = sparkColor(p.t);
        m.scale.set(s, s, 1);
        m.material.color.setRGB(c[0], c[1], c[2]); m.material.opacity = c[3];
      }
    }
  }
  // a loot bag's picture where the desktop draws it this frame (view/bagpose.js): lying flat, tilted up toward the camera,
  // its middle over the floor; a size up while chosen; hopping just after it dropped
  const _bR = new THREE.Vector3(), _bU = new THREE.Vector3(), _bN = new THREE.Vector3(), _bM = new THREE.Matrix4();
  const BAG_CHOSEN = 1.3;
  function bagPose(g, now, chosen) {
    const f = bagFrame(g.type, [camRight.x, camRight.y, camRight.z], [camBack.x, camBack.y, camBack.z]);
    _bR.fromArray(f.right); _bU.fromArray(f.up); _bN.fromArray(f.normal);
    const hop = g.born != null ? bagHop(g.type, now - g.born) : null;
    if (g.born != null && !hop) g.born = null;
    const across = hop ? hop.across : 1, k = chosen ? BAG_CHOSEN : 1;
    g.mesh.quaternion.setFromRotationMatrix(_bM.makeBasis(_bR, _bU, _bN));
    g.tilt = f.tilt; g.lift = f.lift;
    g.mesh.scale.set(g.bag.w * across * k, g.bag.h * k, 1);
    g.mesh.position.set(g.at.x, g.at.y + f.lift, -g.at.z)
      .addScaledVector(_bR, g.bag.dx * across * k).addScaledVector(_bU, g.bag.dy * k).addScaledVector(_bN, hop ? hop.up : 0);
  }
  // the ground item under a screen point (within its picture), or null. prefer(id) -> true for the items a tap should
  // reach first (a touch screen's loot bags, world/lootpick.js): one of those within a slightly wider box wins over
  // anything nearer, so the bones and skulls lying on a bag's spot never hide it
  // A loot bag is picked as the desktop picks it: anywhere on its drawn picture, and where two pictures overlap (a big
  // bag's top over the bag behind it) the bag lying on the floor cell under the pointer first, as the desktop takes the
  // cell its mouse is over; a creature over a bag is the caller's, first, as on the desktop.
  const _bc = new THREE.Vector3(), _bx = new THREE.Vector3(), _by = new THREE.Vector3();
  function bagScreenBox(g, r) {
    _bx.set(1, 0, 0).applyQuaternion(g.mesh.quaternion).multiplyScalar(g.mesh.scale.x / 2);
    _by.set(0, 1, 0).applyQuaternion(g.mesh.quaternion).multiplyScalar(g.mesh.scale.y / 2);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      _bc.copy(g.mesh.position).addScaledVector(_bx, a).addScaledVector(_by, b).project(camera);
      if (_bc.z > 1) behind = true;
      const sx = (_bc.x + 1) / 2 * r.width, sy = (1 - _bc.y) / 2 * r.height;
      x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
    }
    return behind ? null : { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  function pickItem(clientX, clientY, prefer = null) {
    const r = canvas.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
    let best = null, bestD = Infinity, fav = null, favD = Infinity, cell;
    for (const [id, g] of groundItems) {
      if (g.bag) {
        const box = bagScreenBox(g, r);
        if (!box) continue;
        const out = Math.max(box.x0 - x, x - box.x1, box.y0 - y, y - box.y1, 0);   // (px outside its picture)
        if (out > 14) continue;
        if (cell === undefined) { const h = pick(clientX, clientY); cell = h ? [Math.round(h.x), Math.round(h.z)] : null; }
        const onCell = !!cell && Math.round(g.at.x) === cell[0] && Math.round(g.at.z) === cell[1];
        const d = (onCell ? -1000 : 0) + Math.hypot(x - box.cx, y - box.cy);
        if (out <= 2 && d < bestD) { bestD = d; best = id; }
        if (prefer && d < favD && prefer(id)) { favD = d; fav = id; }
        continue;
      }
      // (a loot bag: its picture's middle where it is drawn, its top half its height up the picture)
      const mid = g.bag ? g.mesh.position.clone() : new THREE.Vector3(g.at.x, g.at.y, -g.at.z);   // (the world group mirrors z)
      const p = mid.clone().project(camera);
      if (p.z > 1) continue;
      const sx = (p.x + 1) / 2 * r.width, sy = (1 - p.y) / 2 * r.height;
      const top = (g.bag ? mid.clone().add(new THREE.Vector3(0, 1, 0).applyQuaternion(g.mesh.quaternion).multiplyScalar(g.mesh.scale.y / 2)) : new THREE.Vector3(g.at.x, g.at.y + 0.3, -g.at.z)).project(camera);
      const half = Math.max(8, Math.abs((1 - top.y) / 2 * r.height - sy)) + 4;
      const d = Math.hypot(x - sx, y - sy);
      if (d < half && d < bestD) { bestD = d; best = id; }
      if (prefer && d < half * 1.6 + 6 && d < favD && prefer(id)) { favD = d; fav = id; }
    }
    return fav ?? best;
  }
  // the loot bag chosen (a tap on it or the Loot button, world/lootpick.js): a ring on its spot and its picture a size up,
  // until the bag is gone or another is chosen
  const bagMesh = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 24), new THREE.MeshBasicMaterial({ color: "#9fe3ff", side: THREE.DoubleSide }));
  bagMesh.rotation.x = -Math.PI / 2;
  bagMesh.visible = false;
  markG.add(bagMesh);
  let bagId = null;
  function placeBag() {
    const g = bagId != null ? groundItems.get(bagId) : null;
    bagMesh.visible = !!g;
    if (!g) { bagId = null; return; }
    bagMesh.position.set(g.at.x, g.at.y - (g.bag ? 0 : ITEM_UP) + 0.04 + (g.up > 0 ? 0.05 : 0), g.at.z);   // (on water: just over the surface)
    if (!g.bag) g.mesh.scale.set(BAG_SIZE, BAG_SIZE, 1);
  }
  function highlightBag(id) {
    const old = bagId != null ? groundItems.get(bagId) : null;
    if (old && bagId !== id && !old.bag) old.mesh.scale.set(ITEM_SIZE, ITEM_SIZE, 1);
    bagId = id ?? null;
    placeBag();
  }

  // a corpse: the item the server leaves where a creature died. The desktop draws that item's own picture and nothing
  // else, so the page draws nothing more for it (it drew a dark mound under the picture: "a black background"); the ids
  // are kept: a corpse the page saw drop is a loot bag for a tap (world/lootpick.js)
  const corpses = new Set();
  function corpse(itemId) { corpses.add(itemId); }
  function dropCorpse(itemId) { corpses.delete(itemId); }
  // the desktop's own particle effects (view/effects.js): an Effect whose type the page has the desktop's emitters for
  // (a monster back at its spot, the pulses before it) -> true; any other type: false (the caller's placeholder flash)
  const effects = createEffects(scene);
  const _fxLight = new THREE.Color(), _carry = new THREE.Vector3();
  let hoverTime = 0;
  // the orb followers (view/orbs.js): every character shown holding an orb, its head where its model's head bone is
  // drawn this frame (game axes), its facing, its hands and whether an attack clip plays
  const orbs = createOrbs(scene);
  const _head = new THREE.Vector3();
  function orbHolders() {
    const out = [];
    for (const [id, it] of ents) {
      const a = it.actor;
      if (!a || a.dead || !it.hands || !holdsOrb(it.hands[0], it.hands[1]) || it.grp.visible === false) continue;
      if (a.headOf !== a.root) {   // (the model's head bone, the desktop's own one; found again when the model changes)
        a.headOf = a.root; a.headBone = null;
        a.root.traverse((n) => { if (!a.headBone && HEAD_BONE.test(n.name || "")) a.headBone = n; });
      }
      if (a.headBone) a.headBone.getWorldPosition(_head);
      else it.grp.localToWorld(_head.set(0, 1.5, 0));   // (no head bone: a cell and a half over the feet)
      out.push({ key: id, actorType: it.actorType, head: [_head.x, _head.y, -_head.z], facing: facingOf(it.grp.rotation.y, it.restAt),
        left: it.hands[0], right: it.hands[1], attacking: /Attack/.test(a.once?.name || "") });
    }
    return out;
  }
  // an effect's ground: its place is a standing height (a creature's, ours: the stand above the ground), or for a spell
  // aimed at a cell the cell's floor cube middle (half a cell under its top, as the desktop sends it: a height ending in .5)
  function groundOfEffect(y) { return Math.abs(y + 0.5 - Math.round(y + 0.5)) < 0.02 ? y + 0.5 : y - STAND; }
  function effect(type, pos) { return hasEffect(type) && effects.spawn(type, { x: pos.x, y: groundOfEffect(pos.y), z: pos.z }); }
  // a projectile the page has the desktop's particles for, flying a cell over the ground from its thrower to where it
  // goes (as the placeholder ball) -> true; any other type: false (the caller's placeholder ball)
  const FLY_UP = 1;
  function projectile(type, from, to) {
    if (!hasProjectile(type) || !from || !to) return false;
    return effects.launch(type, { x: from.x, y: from.y - STAND + FLY_UP, z: from.z }, { x: to.x, y: groundOfEffect(to.y) + FLY_UP, z: to.z });
  }
  const fx = [];
  function fxFrame(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      f.t += dt;
      const u = Math.min(1, f.t / f.life);
      if (f.kind === "float") { f.obj.position.y = f.y0 + f.rise * u; f.obj.material.opacity = u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4; }
      if (f.kind === "flash") { f.obj.scale.setScalar((0.2 + 1.1 * u) * f.size); f.obj.material.opacity = 0.7 * (1 - u); }
      if (f.kind === "shot") {
        f.obj.position.set(f.from.x + (f.to.x - f.from.x) * u, f.from.y - STAND + 1 + (f.to.y - f.from.y) * u, f.from.z + (f.to.z - f.from.z) * u);
      }
      if (f.kind === "tip" && f.obj) { f.obj.rotation.z = (Math.PI / 2) * u; f.obj.position.y = -0.2 * u; }
      if (u >= 1) {
        if (f.kind !== "tip") { f.obj.parent?.remove(f.obj); f.obj.material.map?.dispose(); f.obj.material.dispose(); }
        fx.splice(i, 1);
      }
    }
  }

  // a marker where a click route goes
  const markMesh = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.45, 20), new THREE.MeshBasicMaterial({ color: "#ffd24a", side: THREE.DoubleSide }));
  markMesh.rotation.x = -Math.PI / 2;
  markMesh.visible = false;
  markG.add(markMesh, targetMesh);
  function mark(p) { if (!p) { markMesh.visible = false; return; } markMesh.visible = true; markMesh.position.set(p.x, p.y + 0.05, p.z); }

  return {
    portrait, portraitStats: () => portraits?.stats() || null,   // (the Task panel's cards; the tests' look at them)
    S, canvas, renderer, frame, pick, sightLine, pickPlane, pickEntity, mark, syncEntities, setCarried, setPlateIcons, plateIconsOf, barOf: (id) => { const it = ents.get(id); return it?.bar?.visible ? { frac: Math.round(it.barFrac * BAR_INNER * plateSc) / (BAR_INNER * plateSc), key: it.barKey, mark: it.barMark || 0, inner: BAR_INNER * plateSc, color: it.bar.material.map.image.getContext("2d").getImageData(plateSc, plateSc, 1, 1).data.slice(0, 3).join(",") } : null; }, platesNow, setFont, setBubble, setLookLine, lookLineOf, lookBoxOf, bubbleOf,
    setTarget(id, mode = "attack") { targetId = id; targetMode = mode === "select" ? "select" : "attack"; },
    // the target's mark as drawn in the last frame (the tests): its creature, whether it is the picked ring or the
    // attack's outline (and of how many meshes), the colour
    targetMark() { const t = targetId != null && ents.get(targetId); const m = markOf(targetMode, !!t && t.grp.visible);
      return { id: targetId, mode: targetMode, ring: targetMesh.visible, outline: m.outline && markDrawn > 0, meshes: markDrawn, color: m.color, px: MARK.px }; },
    // (tests) the gold and magenta lines drawn in the last frame (view/targetmark.js highlightOf): [{id, kind, color}]
    highlights() { return hlDrawn.map((h) => ({ ...h })); },
    holdGlow(s) { glowHeld = s ?? null; if (glowHeld != null) glowClock.value = glowHeld % Math.PI; return glowClock.value; },   // (tests)
    bagBox: (id) => { const g = groundItems.get(id); return g?.bag ? bagScreenBox(g, canvas.getBoundingClientRect()) : null; },   // (tests)
    isCorpse: (id) => corpses.has(id), playOnce, die, floatText, flash, shot, effect, projectile, effectState: () => effects.state(), corpse, dropCorpse, syncItems, pickItem, highlightBag, bagShown: () => (bagMesh.visible ? bagId : null), itemCount: () => groundItems.size, itemLook: (id) => { const g = groundItems.get(id); return g ? { lit: !!g.mesh.material.isMeshLambertMaterial, size: g.mesh.scale.x, under: 0, up: +(g.up || 0).toFixed(3), at: [g.at.x, +g.at.y.toFixed(3), g.at.z], pic: g.pic ?? null, shown: g.mesh.visible, sparks: g.sparks ? { rate: g.sparks.cfg.rate, live: g.sparks.live.length, lit: !!g.sparkMeshes[0]?.material.isMeshLambertMaterial, shown: g.sparkMeshes.filter((m) => m.visible).length } : null, glow: g.glow ? `#${g.glow.material.color.getHexString()}` : null,
      bag: g.bag ? { w: +g.bag.w.toFixed(4), h: +g.bag.h.toFixed(4), drawn: [+g.mesh.scale.x.toFixed(4), +g.mesh.scale.y.toFixed(4)], tilt: +(g.tilt ?? 0).toFixed(2), lift: +(g.lift ?? 0).toFixed(4), hopped: !!g.hopped } : null } : null; }, fxCount: () => fx.length, corpseCount: () => corpses.size, addChunk, dropChunk, indexReady, setLook, openLid, lidAt: lidInfoAt, useDoor, doorsNear, doorState: () => ({ drawn: doorDrawn.size, ticks: doorTick }),
    // (the tests' look at the lids: how many are drawn, which swing now and how far)
    // a lid at its pose t seconds into a swing (t < 0: shut), nothing else moving it (the tests' stepped clock)
    lidPose: (pos, t) => { const i = lidRowAt2(pos), d = lidDrawn.get(i); if (!d) return false; lidSwing.delete(i); lidStay.delete(i); const a = lidAngle(d.info.deg, t); d.group.matrix.fromArray(swingMatrix(d.info.pivot, d.info.axis, a.angle)); d.group.matrixWorldNeedsUpdate = true; d.angle = a.angle; return true; },
    lidState: () => ({ drawn: lidDrawn.size, ticks: lidTick, contents: [...lidDrawn.values()].filter((d) => d.contents).length,
      emptied: [...lidDrawn].filter(([, d]) => d.contents && !d.contents.visible).map(([i]) => i), open: [...lidDrawn].filter(([, d]) => d.angle > 0).map(([i, d]) => ({ row: i, angle: d.angle })), swinging: [...lidSwing].map(([i, t]) => ({ row: i, t, angle: lidDrawn.get(i)?.angle ?? 0, deg: lidDrawn.get(i)?.info.deg ?? 0 })) }),
    // (a drawn body's own place, view.shown(id): the camera keeps on it as each frame moves it)
    focus(p) { S.x = p.x; S.y = p.y - STAND; S.z = p.z; followed = [...ents.values()].some((it) => it.shown === p) ? p : null; },
    // an object of the page's own in the world, in game axes (x east, y up, z north): fishing's rings, line and bobber
    addWorld(obj) { markG.add(obj); }, removeWorld(obj) { obj.parent?.remove(obj); },
    meshesAt(x, z) {   // (tests) every mesh whose box holds the column x, z: its names up to the chunk, its box in game axes, its extras
      const out = [], box = new THREE.Box3(), c = new THREE.Vector3();
      groundG.updateMatrixWorld(true);
      groundG.traverse((n) => {
        if (!n.isMesh) return;
        box.setFromObject(n);
        const x0 = box.min.x, x1 = box.max.x, z0 = -box.max.z, z1 = -box.min.z;   // (three z = - game z)
        if (x < x0 || x > x1 || z < z0 || z > z1) return;
        const names = []; for (let o = n; o && o !== groundG; o = o.parent) names.push(o.name || o.type);
        out.push({ names, box: [x0, box.min.y, z0, x1, box.max.y, z1].map((v) => +v.toFixed(2)), extras: n.userData, mat: n.material?.customProgramCacheKey?.() || null });
      });
      return out;
    },
    cutNow: () => (shading ? lvU.uLvHidden.value : cut.constant),   // (tests) the cut now: the desktop's hidden level, or the plane's height
    setCut(y) { cut.constant = y; },   // (no shading table) everything above y hidden (a roof over us); 1000: nothing hidden
    // the desktop's levels for a character standing at y (the server's height), a map cube over it or not
    setLevels(standY, covered, between = false, markHidden = null) { lvStandY = standY; Object.assign(lvTarget, levelsFor(standY, covered, between, markHidden)); },
    entityDrawn: (id) => { const it = ents.get(id); return it ? it.grp.visible : null; },   // (tests) is that creature drawn now (the roof cut hides the floors above)
    // the roof marker over a place (view/levels.js roofCut; null: none, or a render file without the markers)
    roofCut: (pos, cubes = null) => (cutCols ? roofCut(pos, cutCols, rdoc.cut.rule, cubes) : null),   // (the light: the cave count, frame())
    eye: () => ({ x: camera.position.x, y: camera.position.y, z: -camera.position.z }),   // the camera's place, game axes
    setSolid(cellAt) { solid.cellAt = cellAt; },   // the map's cells (x, z) -> {cubes}: the water's foam reads its solid cubes
    // (tests: the desktop's grass on, or the cards the full look came with: the before picture and the cost)
    setGrass(on) {
      grassOn = !!on;
      for (const o of fulls.values()) { const u = o && o.userData.grass; if (u) { if (u.blades) u.blades.visible = grassOn; for (const n of u.cards) n.visible = !grassOn; } }
    },
    grassShown() {   // (tests: the blade meshes and the replaced cards drawn now)
      let blades = 0, cards = 0;
      for (const o of fulls.values()) { const u = o && o.visible && o.userData.grass; if (u) { if (u.blades && u.blades.visible) blades += u.blades.children.length; cards += u.cards.filter((n) => n.visible).length; } }
      return { blades, cards };
    },
    grassNow: () => (grass ? { on: grassOn, ...grass.stats, time: grass.uniforms.uGTime.value, wind: grass.uniforms.uGWind.value } : null),   // (tests)
    setWaterLook(on) {   // (tests: the desktop's water on, or the earlier still sheet: its cost and the before picture)
      waterLook = !!on;
      for (const o of fulls.values()) if (o) o.traverse((n) => { if (n.userData?.water) n.material = waterLook ? n.userData.water.look : n.userData.water.plain; });
    },
    setFoamDebug(n) { wU.uWDebug.value = n | 0; },   // (tests: 1 the foam before its threshold in red, a depth found in green; 2 the depth behind minus the surface's: red to 1, green to 8, blue in front)
    // the water's foam on or off (the Options' switch): off, the frame's depth is not copied and no cubes are walked
    // the waterfalls: their splash on or off (the Options' switch), all of them on or off and what is drawn now (tests)
    setFalls(on) { falls?.setOn(on); },
    setFallSplash(on) { falls?.setSplash(on); },
    fallsNow: () => (falls ? falls.now() : null),
    // the event's snow: the server's word (on), the Weather option's (off), what is drawn now; hold: the share drawn kept still (tests)
    // cityOnly: the server's bit 2, the event scoped to Basile: the falling snow only while we stand on Basile's cells (the frame looks)
    setSnow(on, cityOnly = false) { snowWant = !!on; snowCity = !!cityOnly && snowWant; snow.setOn(snowWant && !snowCity); },
    // the snow lying on Basile: the server's WorldEffects bits 1 and 2 (view/snowcover.js); snowCoverNow: on, pack, twins, splits
    setSnowCover(on, cityOnly = false) { snowCover.setOn(on, cityOnly); },
    snowCoverNow: () => snowCover.now(),
    snowCoverNoTwin: (n) => snowCover.noTwinList(n),
    setWeatherOff(off) { snow.setWeatherOff(off); },
    snowNow: () => snow.now(),
    // Basile's Christmas decoration: the server's word (WorldEffects bit 4) and what is drawn now (tests)
    setXmasDecor(on) { xmasDecor.setShown(on); },
    xmasDecorNow: () => xmasDecor.now(),
    holdSnow(share) { snow.hold(share); },
    setFoam(on) { solid.off = !on; solid.t = 0; if (!on) { wU.uWOn.value = 0; wU.uWDepthOn.value = 0; } },
    setTorches(on) { torchForce = on == null ? null : !!on; },   // (tests: the torches forced on / off; null: the desktop's rule)
    torchesNow: () => (torches ? { ...torches.stats } : null),   // (tests)
    // the Christmas Generator: the server's word (WorldEffects bit 3) and what is drawn now (tests)
    setXmasGen(on) { xmasGen.setShown(on); },
    xmasGenNow: () => xmasGen.now(),
    setTorchRule(r) { torches?.setRule(r); },   // (tests: {pix, nvert, k, kp, kv, kf, debug, hideCut, lightUp, cellGround, cutEps})
    waterNow: () => ({ on: !!(rdoc && rdoc.water), foam: solid.off ? 0 : 1, depth: wU.uWDepthOn.value, depthOk: foamDepth.ok, cubes: wU.uWOn.value, origin: wU.uWOrigin.value.toArray(), buildMs: solid.ms ?? null, time: wU.uWTime.value }),   // (tests)
    // the game's hour (view/light.js hourOf: the clock's; null: none yet, drawn as noon): the sun, the light, the torches
    setHour(h) { sunState.hour = h == null || !Number.isFinite(h) ? null : h; },
    // a Blood Night running or not (ui/bloodmoon.js): the light turns a little red; bloodK(): its share now (the tests)
    setBlood(on) { blood.on = !!on; },
    bloodK: () => blood.k,
    // the sun's shadows on or off (a phone's default: off); only with the render file
    setShadows(on) { sunState.shadows = !!(rdoc && on && !plain); renderer.shadowMap.enabled = sunState.shadows; sun.castShadow = sunState.shadows; },   // (none on the plain path)
    sunNow: () => ({ on: !!rdoc, shadows: sunState.shadows, hour: sunState.hour, cave: sunState.cave, count: sunState.count, share: sunState.share, sunK: sunState.sunK, travel: [...sunState.travel], strength: sunState.strength,
      mapSize: rdoc ? sun.shadow.mapSize.x : 0, shadowIntensity: sun.shadow.intensity ?? null, rev: THREE.REVISION }),   // (tests)
    levels: () => ({ on: !!shading, hidden: lvU.uLvHidden.value, block: lvU.uLvBlock.value, target: { ...lvTarget } }),
    shadingOfMesh(n) { return n?.material?.userData?.shading || null; },
    floorCost() { const r = { ...floorStat, build: { ...floorBuild }, pending: floorJobs.length }; floorStat.n = 0; floorStat.ms = 0; floorStat.max = 0; floorBuild.ms = 0; floorBuild.max = 0; floorBuild.frames = 0; return r; },   // (tests) the floor lookups since the last call
    partsNear(x, z, r = 6) {   // (tests) the MeshHider parts whose box is within r cells of x, z: their box (game axes), whether hidden now and whether its shadow is still cast
      const out = [];
      for (const o of fulls.values()) for (const p of (o && o.userData.parts) || []) {
        if (!p.box) continue;
        if (p.box.lo[0] > x + r || p.box.hi[0] < x - r || p.box.lo[2] > z + r || p.box.hi[2] < z - r) continue;
        out.push({ box: [...p.box.lo, ...p.box.hi].map((v) => +v.toFixed(2)), hidden: !!p.hidden, casting: p.mesh.visible && p.mesh.castShadow });
      }
      return out;
    },
    // (tests) the desktop-rule fading parts whose collider is within r cells of x, z: the collider (game axes), blocked
    // now, the alpha clip now, the part's shading kind and triangles, drawn (in the picture) and casting
    hidersNear(x, z, r = 6) {
      const out = [];
      for (const o of fulls.values()) for (const p of (o && o.userData.parts) || []) {
        if (!p.col) continue;
        const [lo, hi] = p.col;
        if (lo[0] > x + r || hi[0] < x - r || lo[2] > z + r || hi[2] < z - r) continue;
        out.push({ col: [...lo, ...hi], blocked: !!p.hidden, clip: +p.st.clip.toFixed(4), kind: p.sh.kind, ell: p.sh.b[2],
          tris: p.mesh.geometry.index.count / 3, drawn: p.mesh.visible, casting: p.mesh.visible && p.mesh.castShadow });
      }
      return out;
    },
    hiderStats: () => ({ on: !!(look.hiders && shading), ...hiderStats }),
    setHide(on) { hide = !!on; },       // the MeshHider rule on (the default): the before picture turns it off
    setCover(on) { cover = !!on; },     // the dithered hole through covers around the character (on by default)
    setMinCells(n) { minCells = n || null; },   // a portrait screen's camera: at least n cells across (null: the game's angle)
    cellsAcross() {   // the ground's width at the character's feet, in cells (the tests read it)
      const e = eyeAt(tOf(S.zoom)), d = Math.hypot(e.up, e.back), h = Math.tan(((camera.fov / 2) * Math.PI) / 180) * camera.aspect;
      return Math.round(20 * d * h) / 10;
    },
    shown(id) { return ents.get(id)?.shown || null; },
    // (tests) the lowest point of a drawn model, in game y: its lowest foot, toe or root bone, else the bottom of its box; null without a model
    feetOf(id) {
      const it = ents.get(id), root = it?.actor?.root || (it?.body !== undefined && it.body.type === "Group" ? it.body : null);
      if (!root) return null;
      root.updateMatrixWorld(true);
      let low = Infinity;
      root.traverse((n) => { if (n.isBone && /toe|foot|char_root|^root$/i.test(n.name || "")) { n.getWorldPosition(_a); low = Math.min(low, _a.y); } });   // (the bones the lift reads)
      if (!Number.isFinite(low)) { const b = new THREE.Box3().setFromObject(root); low = b.min.y; }
      return Number.isFinite(low) ? low : null;
    },
    // (tests) a drawn body's box in game axes [x0, y0, z0, x1, y1, z1] (its model's meshes, skinned ones as posed now)
    boxOf(id) {
      const it = ents.get(id);
      if (!it) return null;
      it.grp.updateMatrixWorld(true);
      const b = new THREE.Box3(), m = new THREE.Box3();
      it.grp.traverse((n) => { if ((n.isMesh || n.isSkinnedMesh) && n.visible && n !== it.lab && n !== it.bar) { if (n.isSkinnedMesh) n.computeBoundingBox?.(); m.setFromObject(n, true); if (!m.isEmpty()) b.union(m); } });
      return b.isEmpty() ? null : [b.min.x, b.min.y, -b.max.z, b.max.x, b.max.y, -b.min.z].map((v) => +v.toFixed(2));
    },
    // (tests) a drawn model's bone, as posed now: its game y, or null
    boneY(id, name) {
      const root = ents.get(id)?.actor?.root;
      if (!root) return null;
      root.updateMatrixWorld(true);
      let y = null;
      root.traverse((n) => { if (y == null && n.isBone && n.name === name) { n.getWorldPosition(_a); y = +_a.y.toFixed(3); } });
      return y;
    },
    // (tests) the five lowest bones of a drawn model: [[name, game y]]
    lowBones(id) {
      const root = ents.get(id)?.actor?.root;
      if (!root) return null;
      root.updateMatrixWorld(true);
      const out = [];
      root.traverse((n) => { if (n.isBone) { n.getWorldPosition(_a); out.push([n.name, +_a.y.toFixed(2)]); } });
      return out.sort((a, b) => a[1] - b[1]).slice(0, 6);
    },
    // (tests) every ground mesh hit going down a column from y0: the y of each, highest first
    groundColumn(x, z, y0) {
      ray.set(new THREE.Vector3(x, y0, -z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects(groundG.children, true).map((h) => +h.point.y.toFixed(2)).slice(0, 14);
    },
    // (tests) the ground under a game point: the first ground mesh hit going down from y0, else null
    groundAt(x, z, y0) {
      ray.set(new THREE.Vector3(x, y0, -z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(groundG.children, true)[0];
      return hit ? hit.point.y : null;
    },
    // a game point (feet height y) -> where it is on the page, {x, y} in CSS pixels
    project(x, y, z) {
      const v = new THREE.Vector3(x, y, -z).project(camera), r = canvas.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
    // (tests) a creature's plate against its head, in CSS pixels down the page: `bottom` the plate's lowest row (its bars'
    // bottom), `headTop` its model's top; `place` and `top` the plate's place and the model's top in world units over the
    // body's origin
    plateOf(id) {
      const it = ents.get(id);
      if (!it || !it.grp.visible) return null;
      const r = canvas.getBoundingClientRect(), ratio = _buf2.x / (canvas.clientWidth || _buf2.x) || 1;
      const g = it.grp.getWorldPosition(new THREE.Vector3());
      const yOf = (up) => { const v = new THREE.Vector3(g.x, g.y + up, g.z).project(camera); return r.top + ((1 - v.y) / 2) * r.height; };
      const st = plateStack(plateSc, it.bar?.visible ? it.bar.userData.rows : 0);
      const top = it.top ?? null;
      return { place: it.lab.position.y, top, rows: it.bar?.visible ? it.bar.userData.rows : 0, step: plateSc,
        bottom: yOf(it.lab.position.y) + st.bottom / ratio, nameCentre: yOf(it.lab.position.y) + st.nameDy / ratio,
        headTop: top == null ? null : yOf(top) };
    },
    // an entity's model and clip (the tests): {key, state} or null
    // (tests: an actor held at a model yaw, its own facing rule off until `null`)
    // (tests) what an entity carries in both hands and where its box is this frame (view/carrying.js): the item, the body's
    // factors, the box's base and the lowest foot in its group (y), the base over that foot; null when it carries nothing
    carriedOf(id) { const c = ents.get(id)?.carried; return c ? { item: c.item, ...(c.last || {}) } : null; },
    holdYaw(id, yaw) { const it = ents.get(id); if (it) it.heldYaw = yaw; return !!it; },
    actorOf(id) {
      const it = ents.get(id), a = it?.actor;
      return it ? { look: it.look, state: a ? (a.dead ? "death" : a.once ? a.once.name : a.state) : null, animated: !!a, speed: lagOf(it.shown, it.target) * GLIDE_RATE,
        clips: a ? Object.keys(a.acts) : [], dying: !!it.dying, glow: a ? a.glows : null, pulse: a ? a.pulses : null,
        rot: it.grp.rotation.y, shown: { x: it.shown.x, y: it.shown.y, z: it.shown.z },
        timeScale: a && a.acts[a.state] ? a.acts[a.state].timeScale : null, toes: a ? toesOf(it) : null, rest: a?.rest || null, forwards: a ? forwardsNow(it) : null,
        pieces: a ? piecesOn(a.root) : [], ghost: ghostShare(it.grp) } : null;   // (pieces: the head pieces drawn on it, view/outfitcaps.js; ghost: view/ghost.js)
    },
    // the actor whose drawn cart is under a page point (CSS pixels), or null
    cartAt(x, y) {
      const r = canvas.getBoundingClientRect();
      return carts.cartAt(x, y, camera, (wv) => { _cartV.copy(wv).project(camera); return { x: r.left + ((_cartV.x + 1) / 2) * r.width, y: r.top + ((1 - _cartV.y) / 2) * r.height }; });
    },
    // (tests) a cart as drawn: its type, shown, its model there (else the stand-in), its axle's place, yaw and pitch
    cartOf(id) { return carts.stateOf(id); },
    // (tests) a rider's mount: its id, its model there or not, its clip and pace, the rider's model raised by its seat
    rideOf(id) {
      const it = ents.get(id), r = it?.ride, m = r?.inst;
      return r ? { id: r.id, loaded: !!m, state: r.state, pace: m && r.state ? m.acts[r.state].timeScale : null,
        rider: it.actor ? it.actor.root.position.toArray() : null, lift: it.actor ? it.actor.lift : null, rot: m ? m.root.rotation.y : null,
        inCart: !!r.inCart, riderTurn: it.actor ? it.actor.root.rotation.y : null, gear: r.gear?.gear || null, gearState: it.gearState || null } : null;
    },
    // (tests) the saddles an entity's model wears now (view/gear.js: a ridden or a parked mount), or null
    gearOf(id) { return ents.get(id)?.gearState ?? null; },
    // (tests) what an entity is drawn from: "<actor type>|<actors file key>|<colours>" (null key: the stand-in)
    lookOf(id) { return ents.get(id)?.look ?? null; },
    // (tests) what a player holds: the kit there or not, its hand bytes, each model (weapon, its level's model, the bone it
    // hangs on, where it is in the world), the state's clip
    heldOf(id) {
      const it = ents.get(id), a = it?.actor;
      if (!it) return null;
      const v = new THREE.Vector3();
      return { kit: !!kit, hands: it.hands, flags: it.handFlags, state: a ? (a.once ? a.once.name : a.state) : null,
        held: (a?.held || []).map((h) => ({ weapon: h.userData.weapon, model: h.userData.model, bone: h.userData.bone, on: h.parent?.name || null,
          at: h.getWorldPosition(v).toArray().map((n) => +n.toFixed(3)), meshes: (() => { let n = 0; h.traverse((m) => { if (m.isMesh) n++; }); return n; })(),
          p: h.position.toArray(), q: h.quaternion.toArray(), scale: h.scale.x })) };
    },
    // (tests) the weapons' tables once their files came; a player's held models shown or hidden
    weaponsDoc: () => kit?.doc || null,
    // (tests) the orb followers now: [{key, kind, at (game axes), bob, hold, dots, extra, bone (the head bone's name)}] and
    // the squares drawn
    orbsNow: () => ({ orbs: orbs.state().map((o) => ({ ...o, bone: ents.get(o.key)?.actor?.headBone?.name ?? null })), squares: orbs.squares() }),
    showHeld(id, on) { for (const h of ents.get(id)?.actor?.held || []) h.visible = !!on; },
    // a character's skill action (world/actionanim.js stateOf: {state, seq, phase}) or null: the clip it holds while it stands
    setAction(id, spec) {
      const it = ents.get(id);
      if (!it) return false;
      it.action = spec || null;
      if (spec) loadActions();
      return true;
    },
    // (tests) the skill actions' clips there or not, and what an entity holds
    actionsDoc: () => actionKit?.doc || null,
    actionOf(id) { const it = ents.get(id); return it ? { held: it.action || null, state: it.actor ? it.actor.state : null } : null; },
    // (tests) a player held on one frame of a state (a part 0..1 of its clip), until `null` lets it go
    holdState(id, state, part = 0.5) {
      const a = ents.get(id)?.actor;
      if (!a) return false;
      if (state == null) { if (a.once) a.once.until = 0; return true; }
      const to = stateAct(a, state) || a.acts[state];
      if (!to) return false;
      for (const act of Object.values(a.acts)) if (act !== to) act.stop();
      to.reset().play();
      to.time = to.getClip().duration * part;
      to.timeScale = 0;
      a.once = { name: state, until: Infinity };
      poseShield(a, state);
      return true;
    },
    stats() { return { chunks: meshes.size, entities: ents.size, models: [...models.values()].filter((m) => m && !(m instanceof Promise)).length,
      actors: [...ents.values()].filter((it) => it.actor).length, bubbles: [...ents.values()].filter((it) => it.bubble).length,
      look: { mode: look.mode, ...lookStats, pending: [...fulls.values()].filter((v) => v === null).length },
      triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }; },
    // what the page's blank check reads (view/blankcheck.js): the chunks and bodies held, the context lost, and the
    // programs the graphics card refused; a world one is a material of the ground, the props or the bodies (the levels'
    // shading, the torches' light, the bodies' tint), whose refusal leaves the world at the clear colour
    // drawn: whether the last sampled picture was more than the clear colour (null: not sampled yet); sampled each
    // call until a varied one is seen. On the plain path a refused torch program is one no longer used.
    health() {
      const failed = [];
      for (const p of renderer.info.programs || []) {
        if (p.diagnostics?.runnable !== false) continue;
        const key = p.cacheKey || "";
        failed.push({ world: WORLD_PROGRAM.test(key) && !(plain && key.includes("|torch")), type: p.type, line: firstLogLine(p.diagnostics) });
      }
      let actors = 0;
      for (const it of ents.values()) if (it.actor) actors++;
      if (!drawnSeen) drawnAsked = true;
      return { chunks: meshes.size, actors, lost: ctxLost, failed, drawn: drawnLast, plain };
    },
    // The plain path, once: every world material built again without the torches' light, and the sun's shadows off (its
    // shadow map and casters gone); the picture is sampled again. -> false when it was already on (or there are no torches
    // and no shadows to drop)
    plainWorld() {
      if (plain || (!torches && !sunState.shadows)) return false;
      plain = true;
      sunState.shadows = false; renderer.shadowMap.enabled = false; sun.castShadow = false;
      scene.traverse((n) => { for (const m of [].concat(n.material || [])) m.needsUpdate = true; });
      drawnSeen = false; drawnLast = null;
      return true;
    },
  };
}
