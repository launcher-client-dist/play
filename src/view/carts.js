// The carts (the server's CartState: which actor shows a cart, of which type, parked or not): each drawn behind its mount
// (a rider's, or a parked mount's), trailing its hitch (world/cartpose.js), its shafts raised to it; the type's model from
// the assets site's carts file, else a stand-in box of the hand cart's size (a site without the file, a type it does not
// list), so every cart shows and takes its right-click. cartAt(x, y) says whose cart is under a screen point: the desktop
// opens it on a quick right-click ("cart click <actor>", the server decides who may open it, from any distance).
import { hitchAt, trail, shaftPitch, boxCorners, inRect, STAND_IN } from "../world/cartpose.js";
import { yawFor } from "../world/facing.js";

const D2R = Math.PI / 180;
export const DEFAULT_HITCH = [-0.8, 0.75, 0];

// doc: the carts file ({carts: {type: {glb, hub, tip, box, turn, radius}}, base}) or null; parent: the entities' group;
// load(url) -> a glTF ({scene}); dress(mesh): the scene's look for a model's mesh (its material, light, shadows)
export function createCarts({ THREE, doc = null, parent, load, dress = () => {} }) {
  const carts = new Map();   // actor id -> {type, node, pivot, model, axle, def}
  const files = new Map();   // type -> Promise of the model's scene | null
  const v = new THREE.Vector3();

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

  function make(id, type) {
    const def = defOf(type);
    const node = new THREE.Group(), pivot = new THREE.Group(), holder = new THREE.Group();
    holder.position.set(-def.hub[0], -def.hub[1], -def.hub[2] || 0);   // (the hub at the pivot: the cart turns and tilts about its axle)
    pivot.add(holder);
    node.add(pivot);
    node.userData.cart = id;
    const c = { type, def, node, pivot, holder, model: standIn(def), axle: null };
    holder.add(c.model);
    modelOf(type).then((scene) => {
      if (!scene || carts.get(id) !== c) return;
      holder.remove(c.model);
      c.model = scene.clone();
      c.model.rotation.y = (def.turn || 0) * D2R;
      // (a cart's load, its material named "load" in the file: Santa's sleigh's presents, drawn only while it holds items)
      c.load = [];
      c.model.traverse((n) => { if (n.isMesh && n.material?.name === "load") c.load.push(n); });
      for (const n of c.load) n.visible = !!c.loaded;
      holder.add(c.model);
    });
    parent.add(node);
    carts.set(id, c);
    return c;
  }
  function drop(id) { const c = carts.get(id); if (c) { parent.remove(c.node); carts.delete(id); } }

  // every frame: list = [{id, cartType, parked, loaded (it holds items), shown, pos: the mount's feet {x, y, z} (game axes),
  // facing: [fx, fz], hitch}]
  function sync(list) {
    const seen = new Set();
    for (const e of list) {
      seen.add(e.id);
      let c = carts.get(e.id);
      if (c && c.type !== e.cartType) { drop(e.id); c = null; }
      if (!c) c = make(e.id, e.cartType);
      c.node.visible = !!e.shown;
      c.parked = !!e.parked;
      if (c.loaded !== !!e.loaded) { c.loaded = !!e.loaded; for (const n of c.load || []) n.visible = c.loaded; }
      if (!e.shown) { c.axle = null; continue; }
      const def = c.def, hitch = hitchAt(e.pos, e.facing, e.hitch || DEFAULT_HITCH);
      // (a parked cart stands straight behind its mount; one first seen too)
      const t = trail(e.parked ? null : c.axle, hitch, e.facing, def.tip[0] - def.hub[0]);
      if (c.axle && Math.hypot(t.x - c.axle.x, t.z - c.axle.z) > 4) c.axle = null;   // (a teleport: no trail across the map)
      c.axle = { x: t.x, z: t.z };
      c.node.position.set(t.x, e.pos.y + def.radius, t.z);
      c.node.rotation.y = yawFor(t.dir[0], t.dir[1], [1, 0]);
      c.pivot.rotation.z = shaftPitch(def.hub, def.tip, hitch.y - (e.pos.y + def.radius));
    }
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
  function seatOf(id) {
    const c = carts.get(id);
    if (!c || !c.node.visible || c.parked || !c.axle || !c.def.seat) return null;
    return { holder: c.holder, seat: c.def.seat };
  }
  const stateOf = (id) => { const c = carts.get(id); return c ? { type: c.type, shown: c.node.visible, model: !c.model.userData.standIn, pos: c.node.position.toArray(), yaw: c.node.rotation.y, pitch: c.pivot.rotation.z } : null; };
  return { sync, cartAt, stateOf, seatOf, count: () => carts.size };
}
