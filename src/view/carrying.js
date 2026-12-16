// A player drawn carrying a present in both hands (world/carrypose.js has the maths): a wrapped box in front of the belly,
// turned with the player, both hands on its sides (each arm bent to its hand's place, the elbow toward its pole), eased in
// over 0.15 s; the legs keep their walk and idle; the weapons in hand hidden while the hands are the box's, shown again at
// the end. A carrier of another size (the Christmas Plea) is posed on its own body: its arm's length against a player's,
// the box never under its feet (world/carrypose.js carryBody). The box is drawn here (a red box, a gold ribbon each way, a bow on top). A rider never carries (the server sees to
// it): a body on a mount is left to the riding.
import { boneName, twoBoneIK, easeTo, qmul, qconj, qnorm, qslerp } from "../world/mountpose.js";
import { carryPose, carryBody, CARRY } from "../world/carrypose.js";

export const PRESENT_RED = 0xc8302a, PRESENT_GOLD = 0xf2c14a;

export function createCarrying({ THREE }) {
  const vB = new THREE.Vector3(), gq = new THREE.Quaternion();
  const groupPos = (n, grp) => grp.worldToLocal(n.getWorldPosition(vB)).toArray();
  function groupRot(n, grp) {
    gq.identity();
    for (let o = n; o && o !== grp; o = o.parent) gq.premultiply(o.quaternion);
    return [gq.x, gq.y, gq.z, gq.w];
  }

  let model = null;
  // the box, made once and copied for each carrier: its own x ahead, y up, z across, its base at 0
  function present() {
    if (!model) {
      const red = new THREE.MeshLambertMaterial({ color: PRESENT_RED }), gold = new THREE.MeshLambertMaterial({ color: PRESENT_GOLD });
      const { depth: D, height: H, across: W } = CARRY, g = new THREE.Group();
      const box = (w, h, d, mat, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.y = y; g.add(m); return m; };
      box(D, H, W, red, H / 2);
      box(D * 1.02, H * 1.02, W * 0.16, gold, H / 2);
      box(D * 0.16, H * 1.02, W * 1.02, gold, H / 2);
      box(D * 0.3, H * 0.16, W * 0.12, gold, H + H * 0.06).rotation.y = 0.5;
      box(D * 0.3, H * 0.16, W * 0.12, gold, H + H * 0.06).rotation.y = -0.5;
      g.userData.present = true;
      model = g;
    }
    const c = model.clone();
    c.traverse((n) => { if (n.isMesh) n.frustumCulled = false; });
    return c;
  }

  // the entity `it` carries `itemType` now (0: nothing): its box made, or taken away
  function sync(it, itemType) {
    const want = it.ride ? 0 : itemType | 0;
    if ((it.carried?.item || 0) === want) return;
    drop(it);
    if (!want) return;
    const c = { item: want, box: present(), w: 0, arms: null, root: null };
    it.carried = c;
    it.grp.add(c.box);
  }
  function drop(it) {
    const c = it.carried;
    if (!c) return;
    it.grp.remove(c.box);
    it.carried = null;
    for (const h of it.actor?.held || []) h.visible = true;   // (the weapons back in the hands)
  }
  function armsOf(c, a) {
    if (c.arms && c.root === a.root) return c.arms;
    const arms = {};
    for (const side of ["L", "R"]) {
      const chain = [`DEF-upper_arm.${side}`, `DEF-forearm.${side}`, `DEF-hand.${side}`].map((n) => a.root.getObjectByName(boneName(n)));
      if (chain.every(Boolean)) arms[side] = chain;
    }
    const feet = ["DEF-foot.L", "DEF-foot.R"].map((n) => a.root.getObjectByName(boneName(n)));   // (the player rig's and the Plea's alike)
    c.feet = feet.every(Boolean) ? feet : null;
    c.arms = arms;
    c.root = a.root;
    return arms;
  }
  // the longer arm, shoulder to elbow to wrist, in the group (0: no arms)
  const armLength = (arms, grp) => Math.max(0, ...["L", "R"].filter((s) => arms[s]).map((s) => {
    const [u, f, h] = arms[s].map((n) => groupPos(n, grp));
    return Math.hypot(f[0] - u[0], f[1] - u[1], f[2] - u[2]) + Math.hypot(h[0] - f[0], h[1] - f[1], h[2] - f[2]);
  }));

  // Every frame, after the body's own clips stepped.
  function frame(it, dt) {
    const c = it.carried, a = it.actor;
    if (!c || !a) return false;
    for (const h of a.held || []) h.visible = false;
    it.grp.updateMatrixWorld(true);
    const arms = armsOf(c, a), f = a.rest || [1, 0];
    const shoulders = arms.L && arms.R ? [groupPos(arms.L[0], it.grp), groupPos(arms.R[0], it.grp)] : null;
    // (no arm bones: a body of another rig keeps its arms; the box goes where a player's chest would be)
    const body = shoulders ? carryBody(armLength(arms, it.grp)) : null;
    const feet = shoulders && c.feet ? Math.min(groupPos(c.feet[0], it.grp)[1], groupPos(c.feet[1], it.grp)[1]) : null;
    const p = carryPose(shoulders ? shoulders[0] : [0, 1.35, 0.16], shoulders ? shoulders[1] : [0, 1.35, -0.16], f, CARRY, body, feet);
    c.box.position.fromArray(p.base);
    c.box.rotation.set(0, p.yaw, 0);
    c.box.scale?.setScalar(p.size);
    c.last = { k: body ? body.k : 1, size: p.size, base: p.base[1], feet, over: feet == null ? null : p.base[1] - feet };   // (tests: view's carriedOf)
    c.w = easeTo(c.w, true, dt);
    if (!shoulders) return true;
    for (const side of ["L", "R"]) {
      const [up, fore, hand] = arms[side];
      const ar = groupRot(up, it.grp), br = groupRot(fore, it.grp);
      const r = twoBoneIK(groupPos(up, it.grp), groupPos(fore, it.grp), groupPos(hand, it.grp), ar, br, p.hands[side], p.poles[side]);
      if (!r) continue;
      const al = up.quaternion.toArray();
      up.quaternion.fromArray(qslerp(al, qnorm(qmul(al, qmul(qconj(ar), r[0]))), c.w));
      const bl = fore.quaternion.toArray();
      fore.quaternion.fromArray(qslerp(bl, qnorm(qmul(qconj(groupRot(fore.parent, it.grp)), r[1])), c.w));
    }
    return true;
  }

  return { sync, drop, frame };
}
