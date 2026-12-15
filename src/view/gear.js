// A mount's saddles (the carts file's `mounts`: the actors file of the mount with its gear, the harness's rule, the iron saddle's
// trace rings), as the desktop shows them on a ridden mount:
//   the hide saddle always; the iron saddle in its place while a cart that takes chains is drawn (the Rail Handcar, the Minecart:
//   the chains hang from its trace rings, view/carts.js); the harness while a cart with handles is drawn (the mount's own cart,
//   and the others whose shafts' handles the carts file lists: each end carries the cart's move as if the cart stood that much
//   further along its own axes for that end), its bones placed from where the frame drew the cart (world/harness.js).
import { cartDelta, endBone, strapBone, qmul, qconj, qrot } from "../world/harness.js";
import { boneName } from "../world/mountpose.js";

export function createGear({ THREE }) {
  const Mi = new THREE.Matrix4(), R = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();

  // the parts, bones and model node of a mount instance (found once)
  function partsOf(inst, g) {
    if (inst.gear) return inst.gear;
    const root = inst.root, find = (n) => (n ? root.getObjectByName(boneName(n)) : null);
    const part = (n) => (n ? root.getObjectByName(`${boneName(n)}_skinned`) || find(n) : null);
    const h = g.harness;
    inst.gear = {
      pivot: find("pivot"),
      saddle: part(g.parts?.saddle), harness: part(g.parts?.harness), iron: part(g.parts?.iron),
      ends: (h?.ends || []).map((e) => ({ bone: find(e.bone), name: e.bone, handle: e.handle })),
      straps: (h?.straps || []).map((st) => ({ ...st, node: find(st.bone), fronts: st.front.map((f) => ({ ...f, node: find(f.bone) })) })),
      chains: (g.chainFronts || []).map((fr) => fr.map((f) => ({ ...f, node: find(f.bone) }))),
    };
    return inst.gear;
  }
  // a node's place and turn in the model's space (the model node's frame: both under the same mirrored world)
  function rel(node) {
    R.multiplyMatrices(Mi, node.matrixWorld).decompose(v, q, s);
    return { pos: v.toArray(), rot: [q.x, q.y, q.z, q.w] };
  }
  const relPoint = (node, p) => v.set(p[0], p[1], p[2]).applyMatrix4(node.matrixWorld).applyMatrix4(Mi).toArray();

  // Every frame, once the cart is placed: inst the mount's model; g its saddle data; doc the carts file; cart this frame's cart
  // ({type, holder, def}) or null. -> the gear's state for the tests
  function frame(inst, g, doc, cart) {
    const G = partsOf(inst, g);
    if (!G.pivot) return null;
    const iron = !!(cart && cart.def.chains && G.iron);
    const handles = cart?.def.harness?.handles, own = doc?.carts?.[g.ownCart]?.harness?.handles;
    const harness = !!(cart && handles && own && g.harness && G.harness && !iron);
    if (G.saddle) G.saddle.visible = !iron;
    if (G.iron) G.iron.visible = iron;
    if (G.harness) G.harness.visible = harness;
    if (!harness) return { iron, harness };
    inst.root.updateWorldMatrix(true, true);
    cart.holder.updateWorldMatrix(true, false);
    Mi.copy(G.pivot.matrixWorld).invert();
    const now = rel(cart.holder), H = g.harness;
    const ends = G.ends.map((e, k) => {
      const d = [0, 1, 2].map((i) => handles[k][i] - own[k][i]);   // (another cart's handle against the mount's own cart's)
      const at = qrot(now.rot, d);
      const cd = cartDelta([now.pos[0] + at[0], now.pos[1] + at[1], now.pos[2] + at[2]], now.rot, H.cart.pos, H.cart.rot);
      const x = endBone(cd, e.handle, H.flank);
      if (e.bone) { e.bone.position.fromArray(x.pos); e.bone.quaternion.fromArray(x.rot); }
      return x;
    });
    const down = v.set(0, -1, 0).transformDirection(Mi).toArray();
    let sags = 0;
    for (const st of G.straps) {
      let p0 = [0, 0, 0], main = null;
      for (const f of st.fronts) {
        if (!f.node) continue;
        const p = relPoint(f.node, f.local);
        p0 = [p0[0] + p[0] * f.weight, p0[1] + p[1] * f.weight, p0[2] + p[2] * f.weight];
        if (!main || f.weight > main.weight) main = f;
      }
      const qf = main ? qmul(rel(main.node).rot, qconj(main.rest_rot)) : [0, 0, 0, 1];
      const ei = Math.max(0, G.ends.findIndex((e) => e.name === st.end));
      const x = strapBone(st.p0, st.p1, st.p2, st.length, p0, qf, ends[ei], down);
      sags += x.sag;
      if (st.node) { st.node.position.fromArray(x.pos); st.node.quaternion.fromArray(x.rot); }
    }
    return { iron, harness, sag: sags, depth: ends.map((e) => e.depth) };
  }

  // the iron saddle's trace rings now (world points, left then right: each chain's anchor bones weighted), or null
  function chainAnchors(inst, g) {
    const G = partsOf(inst, g);
    if (!G.chains.length) return null;
    inst.root.updateWorldMatrix(true, true);
    return G.chains.map((fr) => {
      const p = new THREE.Vector3();
      for (const f of fr) if (f.node) p.addScaledVector(new THREE.Vector3(f.local[0], f.local[1], f.local[2]).applyMatrix4(f.node.matrixWorld), f.weight);
      return p;
    });
  }
  return { frame, chainAnchors };
}
