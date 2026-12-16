// The Task panel's monster portraits: a monster's own model drawn once per type by the game's renderer into a picture
// of its own (view/portraitcore.js frames it), kept for the rest of the run as a picture URL. One is drawn a frame at
// most, only when a card asks; until then (or when a type has no model, or a draw fails) the card shows the icon
// atlas's head. Lit the same everywhere (two lights of its own and a flat ambient, no fog), on a clear background, in
// its idle pose's first frame, the way the world draws it (its own skeleton, the world's mirrored z, its materials lit
// as a body is, the torches left out).
import { PX, SS, LOOK_PX, FOV, headScore, wholeFrame, silhouette, crop, lookDir, distFor, reframe } from "./portraitcore.js";

// THREE: the three module; renderer: the game's; file(type): a Promise of the type's model file ({scene, animations,
// clone: scene -> a copy with its own skeleton}) or null; rest(root): the way the model faces at a yaw of 0 (game axes);
// yawFor(dx, dz, rest): the yaw that faces it that way
const LATE_MS = 20000;   // a type's file and draw, at most

export function createPortraits({ THREE, renderer, file, rest, yawFor, now = () => performance.now() }) {
  const slots = new Map();   // type -> {state: "wait" | "drawing" | "done" | "none", url, ms, kind, waiters: [fn]}
  const queue = [];
  let timer = 0, drawn = 0, bytes = 0;
  const scene = new THREE.Scene();
  const world = new THREE.Group();
  world.scale.z = -1;   // (game axes, as the world group: x east, y up, z north)
  scene.add(world);
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.02, 100);
  scene.add(new THREE.AmbientLight(new THREE.Color(0.55, 0.55, 0.58), Math.PI));
  const key = new THREE.DirectionalLight(new THREE.Color(1, 0.96, 0.9), 1.45 * Math.PI), fill = new THREE.DirectionalLight(new THREE.Color(0.72, 0.8, 1), 0.6 * Math.PI);
  scene.add(key, key.target, fill, fill.target);

  // a light from `side` degrees off the camera's back (positive: the picture's left) and `up` degrees above the ground
  function aim(light, target, back, right, side, up) {
    const s = (side * Math.PI) / 180, e = (up * Math.PI) / 180;
    const h = new THREE.Vector3(back.x, 0, back.z).normalize().multiplyScalar(Math.cos(s)).addScaledVector(new THREE.Vector3(right.x, 0, right.z).normalize(), -Math.sin(s)).normalize();
    light.position.copy(target).addScaledVector(h, Math.cos(e) * 10).add(new THREE.Vector3(0, Math.sin(e) * 10, 0));
    light.target.position.copy(target);
    light.target.updateMatrixWorld();
  }
  function place(target, half) {
    const f = new THREE.Vector3(...lookDir()), d = distFor(half);
    cam.position.copy(target).addScaledVector(f, -d);
    cam.up.set(0, 1, 0);
    cam.lookAt(target);
    cam.updateMatrixWorld(true);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    cam.near = Math.max(0.02, d - 4 * half); cam.far = d + 8 * half + 4; cam.updateProjectionMatrix();
    const back = f.clone().negate();
    aim(key, target, back, right, 35, 35);    // (the key from the picture's upper left, warm)
    aim(fill, target, back, right, -60, 12);  // (a cool fill from its right)
    return { d, right, up, f };
  }
  // one draw of the scene at `px` square -> its pixels (RGBA, top row first)
  function shoot(px) {
    const rt = new THREE.WebGLRenderTarget(px, px, { depthBuffer: true, stencilBuffer: false, generateMipmaps: false });
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear, reset = renderer.info.autoReset, cc = new THREE.Color(), ca = renderer.getClearAlpha();
    renderer.getClearColor(cc);
    const out = new Uint8Array(px * px * 4);
    try {
      renderer.info.autoReset = false;   // (the game's frame counts stay its own)
      renderer.autoClear = true;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, px, px, out);
    } finally {
      renderer.setRenderTarget(prev);
      renderer.setClearColor(cc, ca);
      renderer.autoClear = auto; renderer.info.autoReset = reset;
      rt.dispose();
    }
    const flip = new Uint8Array(out.length), row = px * 4;   // (a render target's first row is the bottom one)
    for (let y = 0; y < px; y++) flip.set(out.subarray((px - 1 - y) * row, (px - y) * row), y * row);
    return flip;
  }
  // a model of the file, posed and turned to face +z (three's axes), its own materials -> {root, mats} or null
  function pose(f, turn = 0) {
    const root = f.clone(f.scene), mats = [];
    root.traverse((n) => {
      if (!n.isMesh) return;
      n.frustumCulled = false;
      const m = n.material;
      if (m.map) { m.map.colorSpace = THREE.NoColorSpace; m.map.magFilter = m.map.minFilter = THREE.NearestFilter; m.map.generateMipmaps = false; }
      const out = new THREE.MeshLambertMaterial({ map: m.map || null, color: m.color, vertexColors: !!n.geometry.attributes.color,
        side: THREE.DoubleSide, alphaTest: m.alphaTest || 0, transparent: false });
      f.dress?.(out, m);   // (a player's outfit: its grey texture tinted by the mask with the asked colours)
      n.material = out; n.castShadow = n.receiveShadow = false; mats.push(out);
    });
    f.decorate?.(root);   // (a head piece put on the copy: view/outfitcaps.js)
    const clips = f.animations || [], idle = clips.find((a) => a.name === "idle") || clips.find((a) => a.name === "walk");
    let mixer = null;
    if (idle) { mixer = new THREE.AnimationMixer(root); mixer.clipAction(idle).play(); mixer.update(0); }
    root.updateMatrixWorld(true);
    const r = rest(root);
    root.rotation.y = yawFor(0, -1, r) + (turn * Math.PI) / 6;   // (game south: three's +z, in front of the camera; a turntable's step 30 degrees more)
    world.add(root);
    root.updateMatrixWorld(true);
    root.traverse((n) => { if (n.isSkinnedMesh) n.skeleton.update(); });
    return { root, mats, mixer };
  }
  function headOf(root) {
    let best = 0, head = null;
    root.traverse((n) => { const s = headScore(n.name); if (s > best) { best = s; head = n; } });
    return head ? { name: head.name, bone: !!head.isBone, at: head.getWorldPosition(new THREE.Vector3()) } : null;
  }
  // job: {type, whole, turn}: whole, the whole body framed (the Bestiary's cards and pages), turned `turn` steps of 30 degrees
  async function draw(job) {
    const { type, whole: body = false, turn = 0 } = job;
    const f = await file(type);
    if (!f) return { why: "no model" };
    const t0 = now(), m = pose(f, turn);
    if (f.back || f.side) {   // (seen from its back: turned half round where it stands; from its side: a quarter)
      m.root.rotation.y += f.back ? Math.PI : -Math.PI / 2;
      m.root.updateMatrixWorld(true);
      m.root.traverse((n) => { if (n.isSkinnedMesh) n.skeleton.update(); });
    }
    try {
      const box = new THREE.Box3().setFromObject(m.root, true);
      if (box.isEmpty() || !Number.isFinite(box.max.x)) return { why: "no meshes" };
      // the first look: the whole box (loose), small, to see where the body and its head really are; then the square
      const whole = wholeFrame(box.min.toArray(), box.max.toArray());
      let target = new THREE.Vector3(...whole.target), half = whole.half;
      let c = place(target, half), kind = "whole", hd = null;
      const look = shoot(LOOK_PX), alpha = new Uint8Array(LOOK_PX * LOOK_PX);
      for (let i = 0; i < alpha.length; i++) alpha[i] = look[i * 4 + 3];
      const sil = silhouette(alpha, LOOK_PX);
      if (sil && !f.whole) {   // (the whole body asked: the first look's frame, no head crop)
        const ho = headOf(m.root), hp = ho?.at;
        let hpx = null;
        if (hp) { const v = hp.clone().project(cam); if (v.z < 1) hpx = [(v.x + 1) / 2 * LOOK_PX, (1 - v.y) / 2 * LOOK_PX]; }
        // the skeleton's box in the look (a bow or a staff held out is no bone) and the head's own top (the highest drawn
        // pixel in its column)
        let bones = null;
        const v = new THREE.Vector3();
        m.root.traverse((n) => {
          if (!n.isBone) return;
          n.getWorldPosition(v).project(cam);
          if (v.z >= 1) return;
          const x = (v.x + 1) / 2 * LOOK_PX, y = (1 - v.y) / 2 * LOOK_PX;
          bones = bones ? [Math.min(bones[0], x), Math.min(bones[1], y), Math.max(bones[2], x), Math.max(bones[3], y)] : [x, y, x, y];
        });
        if (bones && (bones[2] - bones[0] < 4 || bones[3] - bones[1] < 4)) bones = null;
        let headTop = null;
        if (hpx) {
          const r0 = Math.max(2, Math.round(0.12 * (sil[2] - sil[0]))), x0 = Math.max(0, Math.round(hpx[0]) - r0), x1 = Math.min(LOOK_PX - 1, Math.round(hpx[0]) + r0);
          for (let y = 0; y < LOOK_PX && headTop == null; y++) for (let x = x0; x <= x1; x++) if (alpha[y * LOOK_PX + x] > 64) { headTop = y; break; }
        }
        const sq = body ? crop(sil, null) : crop(sil, hpx, { bones, headTop }), r = reframe(c.d, LOOK_PX, sq);   // (the whole body: what is drawn, a little room around)
        kind = sq.kind; hd = ho ? { name: ho.name, bone: ho.bone, px: hpx && hpx.map(Math.round), box: sil, bones: bones && bones.map(Math.round), headTop } : null;
        target = target.clone().addScaledVector(c.right, r.right).addScaledVector(c.up, r.up);
        half = r.half;
        c = place(target, half);
      }
      // the portrait: drawn at SS times its side, averaged down by the canvas
      const OUT = f.px || PX, S = OUT * SS, big = shoot(S);
      let any = false;
      for (let i = 3; i < big.length && !any; i += 4) any = big[i] > 8;
      if (!any) return { why: "empty" };
      const a = document.createElement("canvas"); a.width = a.height = S;
      a.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(big.buffer), S, S), 0, 0);
      const o = document.createElement("canvas"); o.width = o.height = OUT;
      const g = o.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      g.drawImage(a, 0, 0, OUT, OUT);
      const blob = await new Promise((ok) => o.toBlob(ok, "image/png"));
      if (!blob) return { why: "no picture" };
      bytes += blob.size;
      return { url: URL.createObjectURL(blob), kind, head: hd, ms: now() - t0, size: blob.size };
    } finally {
      world.remove(m.root);
      m.mixer?.stopAllAction();
      for (const x of m.mats) x.dispose();   // (ours only: the file's geometry and pictures are the world's too)
    }
  }
  function pump() {
    timer = 0;
    const key = queue.shift();
    if (key == null) return;
    const s = slots.get(key);
    s.state = "drawing"; s.t0 = now();
    const late = new Promise((ok) => setTimeout(() => ok({ why: "too slow" }), LATE_MS));   // (a file that never comes: the next one goes on)
    Promise.race([draw(s.job), late]).catch((e) => ({ why: String(e?.message || e) })).then((r) => {
      Object.assign(s, r.url ? { state: "done", url: r.url, kind: r.kind, head: r.head, ms: r.ms, size: r.size } : { state: "none", why: r.why });
      if (r.url) drawn++;
      const w = s.waiters; s.waiters = [];
      if (r.url) for (const fn of w) { try { fn(r.url); } catch (e) { console.warn("portrait", e); } }
      if (queue.length && !timer) timer = requestAnimationFrame(pump);   // (the next one in a coming frame)
    });
  }
  return {
    // the type's picture URL when it is drawn; else it is asked for (done() once it is) -> null (the atlas's head meanwhile).
    // opts.whole: the whole body instead of the head and shoulders, turned opts.turn steps of 30 degrees (a picture of its own)
    get(type, done, opts = {}) {
      if (type == null || (typeof type === "number" && type < 0)) return null;
      const whole = !!opts.whole, turn = whole ? ((Math.trunc(opts.turn) || 0) % 12 + 12) % 12 : 0, key = whole ? `${type}/w${turn}` : type;
      let s = slots.get(key);
      if (s?.state === "done") return s.url;
      if (!s) { s = { state: "wait", waiters: [], job: { type, whole, turn } }; slots.set(key, s); queue.push(key); if (!timer) timer = requestAnimationFrame(pump); }
      if (done && s.state !== "none") s.waiters = [done];   // (the newest asker only: a board asks again at each redraw, one redraw a picture)
      return null;
    },
    // (tests) each type's state, kind and draw time, the pictures' bytes
    stats: () => ({ drawn, bytes, types: Object.fromEntries([...slots].map(([t, s]) => [t, { state: s.state, kind: s.kind ?? null, head: s.head ?? null, ms: s.ms == null ? null : +s.ms.toFixed(1), size: s.size ?? null, why: s.why ?? null, since: s.state === "drawing" ? +(now() - s.t0).toFixed(0) : null }])) }),
    reset() { for (const s of slots.values()) if (s.url) URL.revokeObjectURL(s.url); slots.clear(); queue.length = 0; drawn = 0; bytes = 0; },
  };
}
