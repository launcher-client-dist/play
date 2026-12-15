// The carts (the server's CartState: which actor shows a cart, of which type, parked or not): each drawn behind its mount
// (a rider's, or a parked mount's), trailing its hitch (world/cartpose.js), its shafts raised to it; the type's model from
// the assets site's carts file, else a stand-in box of the hand cart's size (a site without the file, a type it does not
// list), so every cart shows and takes its right-click. cartAt(x, y) says whose cart is under a screen point: the desktop
// opens it on a quick right-click ("cart click <actor>", the server decides who may open it, from any distance).
// A type with `tandem` (Santa's sleigh) is pulled by two of the mount's animals, one behind the other, all on one rigid
// drawbar line: the second animal is drawn here (the server knows only the lead), walking its own clips a little out of step.
// A type with `ropes` behind a mount whose definition has ropes (the Reindeer Rat) is tied to it with candy ropes: from the
// lead's collar along its flank to a guide behind its haunch, then to the second animal's collar, and from there to the
// cart's hooks (each side straight between those points: the ropes pulled tight), a gold bell under every fourth piece.
import { hitchAt, trail, shaftPitch, boxCorners, inRect, STAND_IN, tandemReach, tandemMiddle, ropePieces } from "../world/cartpose.js";
import { yawFor } from "../world/facing.js";
import { mountPace } from "../world/mountpose.js";

const D2R = Math.PI / 180;
export const DEFAULT_HITCH = [-0.8, 0.75, 0];
const STEP_OUT = 0.23;        // (the second animal's walk this many seconds out of step with the lead's)
const BELL_EVERY = 4;         // (a bell under every fourth rope piece)
const ROPE_MOST = 400;        // (rope pieces drawn at most, all carts together)

// doc: the carts file ({carts: {type: {glb, hub, tip, box, turn, radius, seat?, tandem?, ropes?}}, base}) or null; parent:
// the entities' group; load(url) -> a glTF ({scene}); dress(mesh): the scene's look for a model's mesh (its material, light,
// shadows); animal(mount definition) -> Promise of an actor instance ({root, acts, mixer, rest}) or null: a second animal
export function createCarts({ THREE, doc = null, parent, load, dress = () => {}, animal = null }) {
  const carts = new Map();   // actor id -> {type, node, pivot, model, axle, def, second, ...}
  const files = new Map();   // type -> Promise of the model's scene | null
  const v = new THREE.Vector3();

  // the ropes: every cart's pieces in three instanced meshes (each piece's red half, its white half, the bells)
  const unitRod = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
  const ropeMesh = (color, geo = unitRod) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color }), ROPE_MOST);
    m.count = 0; m.frustumCulled = false;
    dress(m);
    m.material.color?.set?.(color);
    parent.add(m);
    return m;
  };
  const red = ropeMesh(0xc0141c), white = ropeMesh(0xf2efe8), bells = ropeMesh(0xd8a520, new THREE.SphereGeometry(1, 8, 6));
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), dv = new THREE.Vector3(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  function rod(mesh, i, a, b, r) {
    dv.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dv.length();
    q.setFromUnitVectors(up, len > 1e-6 ? dv.multiplyScalar(1 / len) : up);
    pv.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    mesh.setMatrixAt(i, mx.compose(pv, q, sv.set(r, len, r)));
  }

  const defOf = (type) => ({ ...STAND_IN, ...(doc?.carts?.[type] || {}) });
  function standIn(def) {
    const [x0, x1, hw, h] = def.box, g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h * 0.35, hw * 2), mat);
    bed.position.set(def.hub[0] + (x0 + x1) / 2, def.hub[1] - def.radius + h * 0.55, 0);
    const shafts = new THREE.Mesh(new THREE.BoxGeometry(def.tip[0] - def.hub[0] - x1, 0.06, hw * 1.6), mat);
    shafts.position.set(def.hub[0] + (x1 + def.tip[0] - def.hub[0]) / 2, def.tip[1], 0);
    g.add(bed, shafts);
    for (const z of [-hw, hw]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(def.radius, def.radius, 0.08, 12), new THREE.MeshLambertMaterial({ color: 0x3b2a1a }));
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(def.hub[0], def.hub[1], z);
      g.add(wheel);
    }
    g.traverse((n) => { if (n.isMesh) dress(n); });
    g.userData.standIn = true;
    return g;
  }
  function modelOf(type) {
    const info = doc?.carts?.[type];
    if (!info?.glb || !doc.base) return Promise.resolve(null);
    if (!files.has(type)) {
      files.set(type, load(new URL(`${info.glb}.glb.gz`, doc.base).href).then((g) => {
        g.scene.traverse((n) => { if (n.isMesh) dress(n); });
        return g.scene;
      }).catch((e) => { console.warn("cart", type, e); return null; }));
    }
    return files.get(type);
  }

  // the iron tow chains' parts (the carts file's `chains.glb`: one link, the tow bar on the left eye, the right eye), once a file
  const chainFiles = new Map();
  function chainParts(name) {
    if (!chainFiles.has(name)) {
      chainFiles.set(name, load(new URL(`${name}.glb.gz`, doc.base).href).then((g) => {
        const parts = {};
        g.scene.traverse((n) => { if (n.isMesh) dress(n); });
        // (each part is a named node holding its mesh, the mesh's own transform the packer's dequantization)
        for (const name of ["link", "barL", "eyeR"]) {
          const node = g.scene.getObjectByName(name);
          if (!node) continue;
          node.updateMatrixWorld(true);
          parts[name] = node;
          if (name === "link") {
            let mesh = null;
            node.traverse((n) => { if (n.isMesh && !mesh) mesh = n; });
            if (mesh) {
              const geo = mesh.geometry.clone();
              for (const at of ["position", "normal"]) {   // (the packer's integers to floats first: the transform is baked in)
                const src = geo.attributes[at];
                if (!src) continue;
                const f = new Float32Array(src.count * 3);
                for (let i = 0; i < src.count; i++) { f[i * 3] = src.getX(i); f[i * 3 + 1] = src.getY(i); f[i * 3 + 2] = src.getZ(i); }
                geo.setAttribute(at, new THREE.Float32BufferAttribute(f, 3));
              }
              geo.applyMatrix4(new THREE.Matrix4().copy(node.matrixWorld).invert().multiply(mesh.matrixWorld));
              parts.linkGeo = geo; parts.linkMat = mesh.material;
            }
          }
        }
        return parts;
      }).catch((e) => { console.warn("cart chains", name, e); return null; }));
    }
    return chainFiles.get(name);
  }
  const CHAIN_TAUT_S = 0.25, CHAIN_SLACK_S = 0.7;   // (the slack eases to its pulling length in 0.25 s, back in 0.7 s)
  const zAxis = new THREE.Vector3(0, 0, 1), tv = new THREE.Vector3(), q2 = new THREE.Quaternion();
  // each side's links from the mount's anchor to the cart's eye: a hanging curve of the chain's length (rest x (1 + slack)) in the
  // vertical plane through them (a parabola, the catenary's shape for so little slack), the links at equal steps, each along the
  // chain, every other one a quarter turn about it; a chord past the length drawn straight
  // a link inside the mount's body pushed out sideways to its hull (the carts file's `chains.hull`, the mount's half width by
  // its length and height) plus the margin, eased in over the first and last 16 cm of the chain (the ring and the eye stay)
  const HULL_FADE = 0.16;
  function pushOut(p, e, ch, fromEnd) {
    const H = ch.hull;
    if (!H?.rows?.length) return p;
    const f = e.facing, rx = p[0] - e.pos.x, rz = p[2] - e.pos.z, up = p[1] - e.pos.y;
    const along = rx * f[0] + rz * f[1], side = -rx * f[1] + rz * f[0];
    const ys = H.rows.map((r) => r.y), n = H.rows[0].w.length;
    const zi = (along - H.z0) / H.dz;
    if (zi < 0 || zi > n - 1 || up < ys[0] - 0.05 || up > ys[ys.length - 1] + 0.05) return p;
    let k = 0;
    while (k + 2 < ys.length && up > ys[k + 1]) k++;
    const u = Math.min(1, Math.max(0, (up - ys[k]) / (ys[k + 1] - ys[k]))), i0 = Math.floor(zi), i1 = Math.min(n - 1, i0 + 1), v = zi - i0;
    const row = (r) => r.w[i0] * (1 - v) + r.w[i1] * v;
    const hw = row(H.rows[k]) * (1 - u) + row(H.rows[k + 1]) * u;
    if (hw <= 0) return p;
    const want = hw + (ch.margin || 0.02);
    if (Math.abs(side) >= want) return p;
    const push = (Math.sign(side) || 1) * (want - Math.abs(side)) * Math.min(1, Math.max(0, fromEnd / HULL_FADE));
    return [p[0] - f[1] * push, p[1], p[2] + f[0] * push];
  }
  function chains(c, e, dt) {
    const ch = c.def.chains, A = e.mount?.chains;
    if (!c.chain) return;
    const on = !!(A || e.anchors) && !!c.node.visible;
    c.chain.bar && (c.chain.bar.visible = on);
    c.chain.eye && (c.chain.eye.visible = on);
    if (!c.chain.links) return;
    c.chain.links.visible = on;
    if (!on) return;
    const want = e.moving ? ch.slack[1] : ch.slack[0];
    const k = 1 - Math.exp(-dt * 4.6 / (want < c.chain.slack ? CHAIN_TAUT_S : CHAIN_SLACK_S));
    c.chain.slack += (want - c.chain.slack) * (dt > 0 ? k : 1);
    c.node.updateMatrixWorld(true);
    parent.updateMatrixWorld(false);
    const hooks = ch.hooks.map((p) => parent.worldToLocal(c.holder.localToWorld(v.set(p[0], p[1], p[2]))).toArray());
    const len = ch.rest * (1 + c.chain.slack);
    let i = 0;
    for (const side of [1, -1]) {
      // (from the iron saddle's trace ring when the mount wears it: e.anchors, left then right; else where the ring would be)
      const w = e.anchors ? null : hitchAt(e.pos, e.facing, [A.anchor[0], A.anchor[1], side * A.anchor[2]]);
      const a = e.anchors ? e.anchors[side > 0 ? 0 : 1] : [w.x, w.y, w.z];
      const near = (p) => Math.hypot(p[0] - a[0], p[2] - a[2]);
      const b = near(hooks[0]) <= near(hooks[1]) ? hooks[0] : hooks[1];
      const chord = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const sag = chord < len ? Math.sqrt((3 * chord * (len - chord)) / 8) : 0;
      const hang = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      const at = (t) => pushOut(hang(t), e, ch, Math.min(t, 1 - t) * chord);
      for (let n = 0; n < ch.links; n++, i++) {
        const t = (n + 0.5) / ch.links, p = at(t), p0 = at(t - 0.01), p1 = at(t + 0.01);
        tv.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize();
        q.setFromUnitVectors(zAxis, tv);
        if (n % 2) q.premultiply(q2.setFromAxisAngle(tv, Math.PI / 2));
        c.chain.links.setMatrixAt(i, mx.compose(pv.set(p[0], p[1], p[2]), q, sv.set(1, 1, 1)));
      }
    }
    c.chain.links.count = i;
    c.chain.links.instanceMatrix.needsUpdate = true;
  }

  function make(id, type) {
    const def = defOf(type);
    const node = new THREE.Group(), pivot = new THREE.Group(), holder = new THREE.Group();
    holder.position.set(-def.hub[0], -def.hub[1], -def.hub[2] || 0);   // (the hub at the pivot: the cart turns and tilts about its axle)
    pivot.add(holder);
    node.add(pivot);
    node.userData.cart = id;
    const c = { type, def, node, pivot, holder, model: standIn(def), axle: null, second: null };
    holder.add(c.model);
    modelOf(type).then((scene) => {
      if (!scene || carts.get(id) !== c) return;
      holder.remove(c.model);
      c.model = scene.clone();
      c.model.rotation.y = (def.turn || 0) * D2R;
      // (a cart's load, its material named "load" in the file: the hand cart's wheat, Santa's sleigh's presents; drawn only
      // while the cart holds items, as the desktop shows them: an empty cart is drawn empty)
      c.load = [];
      c.model.traverse((n) => { if (n.isMesh && n.material?.name === "load") c.load.push(n); });
      for (const n of c.load) n.visible = !!c.loaded;
      holder.add(c.model);
    });
    if (def.chains?.glb && doc?.base) {   // (the tow bar on the cart; the links hang in the entities' group)
      c.chain = { slack: def.chains.slack[0], bar: null, eye: null, links: null };
      chainParts(def.chains.glb).then((parts) => {
        if (!parts || carts.get(id) !== c) return;
        const h = def.chains.hooks;
        if (parts.barL) { c.chain.bar = parts.barL.clone(); c.chain.bar.position.set(h[0][0], h[0][1], h[0][2]); holder.add(c.chain.bar); }
        if (parts.eyeR) { c.chain.eye = parts.eyeR.clone(); c.chain.eye.position.set(h[1][0], h[1][1], h[1][2]); holder.add(c.chain.eye); }
        if (parts.linkGeo) {
          c.chain.links = new THREE.InstancedMesh(parts.linkGeo, parts.linkMat, 2 * def.chains.links);
          c.chain.links.count = 0; c.chain.links.frustumCulled = false;
          parent.add(c.chain.links);
        }
      });
    }
    parent.add(node);
    carts.set(id, c);
    return c;
  }
  function dropSecond(c) {
    if (c.second?.inst) parent.remove(c.second.inst.root);
    c.second = null;
  }
  function drop(id) { const c = carts.get(id); if (c) { parent.remove(c.node); dropSecond(c); if (c.chain?.links) parent.remove(c.chain.links); carts.delete(id); } }

  // the second animal of a tandem: made once (the mount's own model), placed on the drawbar, walking or standing as the lead
  function second(c, e, mid, dir, dt) {
    if (!c.second || c.second.mount !== e.mount) {
      dropSecond(c);
      const s = { mount: e.mount, inst: null, state: null };
      c.second = s;
      animal?.(e.mount)?.then((inst) => {
        if (!inst || c.second !== s) return;
        s.inst = inst;
        inst.root.userData.mount = true;
        parent.add(inst.root);
      });
    }
    const s = c.second, m = s.inst;
    if (!m) return;
    m.root.visible = true;
    m.root.position.set(mid.x, mid.y + (m.lift || 0), mid.z);   // (its model raised as the lead's is: the actor's own lift)
    m.root.rotation.y = yawFor(dir[0], dir[1], m.rest || [1, 0]);
    const want = e.moving && m.acts.walk ? "walk" : "idle";
    if (want !== s.state && m.acts[want]) {
      const from = s.state && m.acts[s.state], to = m.acts[want];
      to.reset().play();
      if (want === "walk") to.time = STEP_OUT;
      if (from && from !== to) from.crossFadeTo(to, 0.2, false);
      s.state = want;
    }
    if (want === "walk") m.acts.walk.timeScale = mountPace(e.moveSpeed, e.mount.moveScale);
    m.mixer.update(dt);
  }

  // every frame: list = [{id, cartType, parked, loaded (it holds items), shown, pos: the mount's feet {x, y, z} (game axes),
  // facing: [fx, fz], hitch, mount: the mount's definition (or null), moving, moveSpeed}], dt: the frame's seconds
  function sync(list, dt = 0) {
    const seen = new Set();
    let n = 0, nb = 0;
    for (const e of list) {
      seen.add(e.id);
      let c = carts.get(e.id);
      if (c && c.type !== e.cartType) { drop(e.id); c = null; }
      if (!c) c = make(e.id, e.cartType);
      c.node.visible = !!e.shown;
      c.parked = !!e.parked;
      if (c.loaded !== !!e.loaded) { c.loaded = !!e.loaded; for (const m of c.load || []) m.visible = c.loaded; }
      if (!e.shown) { c.axle = null; if (c.second?.inst) c.second.inst.root.visible = false; chains(c, e, dt); continue; }
      const def = c.def, h = e.hitch || DEFAULT_HITCH, hitch = hitchAt(e.pos, e.facing, h);
      // (a parked cart stands straight behind its mount; one first seen too)
      const t = trail(e.parked ? null : c.axle, hitch, e.facing, tandemReach(def));
      if (c.axle && Math.hypot(t.x - c.axle.x, t.z - c.axle.z) > 4) c.axle = null;   // (a teleport: no trail across the map)
      c.axle = { x: t.x, z: t.z };
      c.node.position.set(t.x, e.pos.y + def.radius, t.z);
      c.node.rotation.y = yawFor(t.dir[0], t.dir[1], [1, 0]);
      c.pivot.rotation.z = shaftPitch(def.hub, def.tip, hitch.y - (e.pos.y + def.radius));
      chains(c, e, dt);
      const mid = def.tandem && e.mount ? tandemMiddle(hitch, t.dir, def.tandem.spacing, h[0]) : null;
      if (mid) { mid.y = e.pos.y; second(c, e, mid, t.dir, dt); } else if (c.second) dropSecond(c);
      // the ropes, each side: the lead's collar, its haunch's guide, (the second animal's collar,) the cart's hook
      const R = e.mount?.ropes, rp = def.ropes;
      if (!R || !rp) continue;
      c.node.updateMatrixWorld(true);
      parent.updateMatrixWorld(false);
      const hooks = rp.hooks.map((p) => parent.worldToLocal(c.holder.localToWorld(v.set(p[0], p[1], p[2]))).toArray());
      for (const side of [1, -1]) {
        const at = (where, face, p) => { const w = hitchAt(where, face, [p[0], p[1], side * p[2]]); return [w.x, w.y, w.z]; };
        const pts = [at(e.pos, e.facing, R.anchor)];
        if (mid) pts.push(at(e.pos, e.facing, R.guide), at(mid, t.dir, R.anchor));
        const last = pts[pts.length - 1];
        const near = (p) => Math.hypot(p[0] - last[0], p[2] - last[2]);
        pts.push(near(hooks[0]) <= near(hooks[1]) ? hooks[0] : hooks[1]);   // (the hook on its own side)
        ropePieces(pts, rp.pitch || 0.1355).forEach(([a, b], k) => {
          if (n >= ROPE_MOST) return;
          const m = a.map((x, j) => (x + b[j]) / 2);
          rod(red, n, a, m, rp.radius);
          rod(white, n, m, b, rp.radius);
          n++;
          if (k % BELL_EVERY === 0 && k > 0 && nb < ROPE_MOST) {
            mx.compose(pv.set(m[0], m[1] - rp.radius * 0.8 - 0.022, m[2]), q.identity(), sv.set(0.022, 0.022, 0.022));
            bells.setMatrixAt(nb++, mx);
          }
        });
      }
    }
    for (const [mesh, count] of [[red, n], [white, n], [bells, nb]]) { mesh.count = count; mesh.instanceMatrix.needsUpdate = true; }
    for (const id of [...carts.keys()]) if (!seen.has(id)) drop(id);
  }

  // the actor whose drawn cart's box holds the screen point (x, y in the canvas's pixels), the nearest to the camera first;
  // null: none. project(world vector) -> {x, y, z} on the canvas
  function cartAt(x, y, camera, project) {
    let best = null, bestD = Infinity;
    for (const [id, c] of carts) {
      if (!c.node.visible) continue;
      c.node.updateMatrixWorld(true);
      const pts = boxCorners(c.def.hub, c.def.box, c.def.radius).map(([a, b, d]) => project(c.holder.localToWorld(v.set(a, b, d))));
      if (!inRect(pts, x, y)) continue;
      c.node.getWorldPosition(v);
      const dist = v.distanceTo(camera.position);
      if (dist < bestD) { bestD = dist; best = id; }
    }
    return best;
  }
  // the seat of a drawn, unparked cart whose type has one, and the node whose frame the seat's points are in (its own
  // frame: +x forward, the type's numbers as they are); null: none (world/cartseat.js, view/riding.js seatInCart)
  // the cart drawn behind `id` now, for its mount's saddles (view/gear.js): its type, its node in the cart's own frame, its
  // definition; null: none drawn
  function frameOf(id) {
    const c = carts.get(id);
    return c && c.node.visible && c.axle ? { type: c.type, holder: c.holder, def: c.def } : null;
  }
  function seatOf(id) {
    const c = carts.get(id);
    if (!c || !c.node.visible || c.parked || !c.axle || !c.def.seat) return null;
    return { holder: c.holder, seat: c.def.seat };
  }
  const stateOf = (id) => {
    const c = carts.get(id);
    return c ? { type: c.type, shown: c.node.visible, model: !c.model.userData.standIn, pos: c.node.position.toArray(), yaw: c.node.rotation.y,
      pitch: c.pivot.rotation.z, second: c.second?.inst ? { pos: c.second.inst.root.position.toArray(), state: c.second.state } : null,
      ropes: red.count, load: c.load?.length ? c.load[0].visible : null, chains: c.chain?.links ? { links: c.chain.links.count, shown: c.chain.links.visible, bar: !!c.chain.bar?.visible, slack: c.chain.slack } : null } : null;
  };
  return { sync, cartAt, stateOf, seatOf, frameOf, count: () => carts.size };
}
