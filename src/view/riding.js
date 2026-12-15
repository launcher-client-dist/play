// A rider drawn on its mount (world/mountpose.js has the maths, world/mounts.data.js the mounts): the mount's own model
// under the rider, in the rider's group, turned the way the rider faces and walking its own walk at the rider's pace; the
// rider seated: its hips held upright at their rest place on the mount's seat point, following the mount's back as it walks, its legs in
// the seated pose, its free hands reaching for the mount ahead of the seat (as the desktop seats its riders).
// The rider's own walk is not played while it rides (the scene plays its idle). A mount whose model the actors' files do
// not have leaves the rider on foot, as the game draws it.
// A mount that seats its rider in its cart (the Reindeer Rat before Santa's sleigh: world/cartseat.js) walks on riderless
// while the rider sits on the cart's bench (seatInCart, after the carts are placed for the frame).
import { mountDef, boneName, seatedRotation, riderLift, seatShift, mountPace, mountYaw, twoBoneIK, riderFrame, easeTo, qmul, qconj, qnorm, qslerp } from "../world/mountpose.js";
import { HIP_BONE } from "../world/mounts.data.js";
import { seatTargets, turnToward } from "../world/cartseat.js";

export function createRiding({ THREE, has, actorFile, actorInstance }) {
  const vSeat = new THREE.Vector3(), vHips = new THREE.Vector3(), vB = new THREE.Vector3(), gq = new THREE.Quaternion();
  // a bone's place and turn in the rider's group (its own space: the models' axes, no mirror), from its parents' local transforms
  const groupPos = (n, grp) => grp.worldToLocal(n.getWorldPosition(vB)).toArray();
  function groupRot(n, grp) {
    gq.identity();
    for (let o = n; o && o !== grp; o = o.parent) gq.premultiply(o.quaternion);
    return [gq.x, gq.y, gq.z, gq.w];
  }

  // the file key of a mount's model: its own, else its body's (a look of ours on another creature's body)
  const keyOf = (def) => [def.actorType, def.body].filter((k) => k != null).map(String).find((k) => has(k)) || null;

  // the entity `it` shows mount `id` now (0: on foot): its mount model made, or taken away
  function sync(it, id) {
    const def = mountDef(id);
    const want = def && keyOf(def) ? id : 0;
    if ((it.ride?.id || 0) === want) return;
    drop(it);
    if (!want) return;
    const ride = { id: want, def, inst: null, legs: null, state: null, handW: { L: 0, R: 0 } };
    it.ride = ride;
    const key = keyOf(def);
    // (the model child at the mount's own scale, before its feet are measured: the scene's creature rule)
    const e = def.scale ? { kind: "monster", creatureType: -1, body: Number(key), model: def.child, scale: def.scale } : { kind: "monster" };
    actorFile(key).then((file) => (file ? actorInstance(file, e, key) : null)).then((inst) => {
      if (!inst || it.ride !== ride) return;
      ride.inst = inst;
      inst.root.userData.mount = true;
      it.grp.add(inst.root);
    });
  }
  function drop(it) {
    const ride = it.ride;
    if (!ride) return;
    if (ride.inst) it.grp.remove(ride.inst.root);
    it.ride = null;
    const a = it.actor;
    if (a) { a.root.position.set(0, a.lift, 0); a.root.rotation.y = 0; }   // (the rider back on its feet, where its model stands)
    if (it.labY != null) it.lab.position.set(0, it.labY, 0);
  }
  // out of the cart's seat: the body turned back to the rider's own way (the saddle places it again)
  function unseat(it, a) {
    a.root.rotation.y = 0;
    if (it.lab) { it.lab.position.x = 0; it.lab.position.z = 0; }
  }

  // the rider's leg bones and their rest rotations (from its model file, never animated), kept per rider model
  function legsOf(ride, a) {
    if (ride.legs && ride.legs.root === a.root) return ride.legs;
    const list = [];
    for (const [n, deg] of Object.entries(ride.def.legs)) {
      const bone = a.root.getObjectByName(boneName(n)), src = a.file?.scene.getObjectByName(boneName(n));
      if (!bone || !src) continue;
      const r = src.quaternion;
      const s = seatedRotation([r.x, r.y, r.z, r.w], deg);
      list.push({ bone, rot: new THREE.Quaternion(s[0], s[1], s[2], s[3]) });
    }
    const hips = a.root.getObjectByName(boneName(HIP_BONE)), hipsSrc = a.file?.scene.getObjectByName(boneName(HIP_BONE));
    // (the hips' rest turn and place: the desktop holds the pelvis there on the seat, whatever the idle does with it)
    const hipsRest = hipsSrc ? { q: hipsSrc.quaternion.clone(), p: hipsSrc.position.clone() } : null;
    // each arm: upper arm, forearm, hand (the hand follows its forearm)
    const arms = {};
    for (const side of ["L", "R"]) {
      const chain = [`DEF-upper_arm.${side}`, `DEF-forearm.${side}`, `DEF-hand.${side}`].map((n) => a.root.getObjectByName(boneName(n)));
      if (chain.every(Boolean)) arms[side] = chain;
    }
    ride.legs = { root: a.root, list, hips, hipsRest, arms };
    return ride.legs;
  }

  // Every frame, after the rider's own clips stepped: the mount walks or stands, the rider sits. moving: the body is
  // drawn moving now; moveSpeed: its Movespeed (the mount's speed is in it already, as the server counts it); inCart: the
  // rider sits in its cart this frame (world/cartseat.js seatedInCart): its legs take the seated pose here, and seatInCart
  // places it once the cart is placed.
  function frame(it, moving, moveSpeed, dt, inCart = false) {
    const ride = it.ride, a = it.actor, m = ride?.inst;
    if (!m || !a) return false;
    m.root.rotation.y = mountYaw(m.rest, a.rest);
    // the mount's walk or idle (its own clips), at the game's pace for its walk
    const want = moving && m.acts.walk ? "walk" : "idle";
    if (want !== ride.state && m.acts[want]) {
      const from = ride.state && m.acts[ride.state], to = m.acts[want];
      to.reset().play();
      if (from && from !== to) from.crossFadeTo(to, 0.2, false);
      ride.state = want;
    }
    if (want === "walk") m.acts.walk.timeScale = mountPace(moveSpeed, ride.def.moveScale);
    m.mixer.update(dt);
    // the rider's legs seated, then its hips on the seat
    const legs = legsOf(ride, a);
    for (const l of legs.list) l.bone.quaternion.copy(l.rot);
    if (legs.hips && legs.hipsRest) { legs.hips.quaternion.copy(legs.hipsRest.q); legs.hips.position.copy(legs.hipsRest.p); }
    if (ride.inCart && !inCart) unseat(it, a);
    ride.inCart = inCart;
    if (inCart) return true;
    a.root.position.set(0, a.lift, 0);
    it.grp.updateMatrixWorld(true);
    const seatBone = m.root.getObjectByName(boneName(ride.def.seat.bone));
    if (!seatBone || !legs.hips) return true;
    const p = ride.def.seat.point;
    seatBone.localToWorld(vSeat.set(p[0], p[1], p[2]));
    legs.hips.getWorldPosition(vHips);
    it.grp.worldToLocal(vSeat);
    it.grp.worldToLocal(vHips);
    const f = a.rest || [1, 0];
    const d = seatShift(vSeat.toArray(), vHips.toArray(), ride.def.seat.hips, f, riderLift(it.actorType, it.female, it.variant));
    a.root.position.set(d[0], a.lift + d[1], d[2]);
    if (it.labY != null) it.lab.position.y = it.labY + d[1];
    hands(it, ride, a, legs, vSeat.toArray(), f, dt);
    return true;
  }

  // The free hands reach for the mount: each arm's hand to its point ahead of the seat (the definition's hands, in the rider's frame), its
  // elbow bent toward the pole; eased in over 0.15 s while the body plays its idle with that hand empty, out while it plays anything else
  // (an attack, a spell) or holds something there, as the desktop does.
  function hands(it, ride, a, legs, seat, f, dt) {
    const h = ride.def.hands;
    if (!h) return;
    const idle = !a.once && /^idle/i.test(a.state || "");
    it.grp.updateMatrixWorld(true);
    for (const side of ["L", "R"]) {
      const chain = legs.arms[side];
      if (!chain) continue;
      const free = !it.hands || !(side === "L" ? it.hands[0] : it.hands[1]);   // (the hand bytes: left, right)
      const w = (ride.handW[side] = easeTo(ride.handW[side], idle && free, dt));
      if (w < 0.001) continue;
      const [up, fore, hand] = chain, off = riderFrame(h[side], f);
      const target = [seat[0] + off[0], seat[1] + off[1], seat[2] + off[2]];
      const pl = side === "L" ? h.pole : [h.pole[0], h.pole[1], -h.pole[2]];
      const pole = riderFrame(pl, f);
      const ar = groupRot(up, it.grp), br = groupRot(fore, it.grp);
      const r = twoBoneIK(groupPos(up, it.grp), groupPos(fore, it.grp), groupPos(hand, it.grp), ar, br, target, pole);
      if (!r) continue;
      const al = up.quaternion.toArray();
      const aLocal = qslerp(al, qnorm(qmul(al, qmul(qconj(ar), r[0]))), w);
      up.quaternion.fromArray(aLocal);
      const bl = fore.quaternion.toArray();
      const bLocal = qslerp(bl, qnorm(qmul(qconj(groupRot(fore.parent, it.grp)), r[1])), w);
      fore.quaternion.fromArray(bLocal);
    }
  }

  // a two-bone chain (root, middle, end bones) bent so its end reaches `target`, its middle joint toward `pole` (the
  // group's space), weight w over the pose it has now
  function reach(it, chain, target, pole, w) {
    const [up, fore, end] = chain;
    const ar = groupRot(up, it.grp), br = groupRot(fore, it.grp);
    const r = twoBoneIK(groupPos(up, it.grp), groupPos(fore, it.grp), groupPos(end, it.grp), ar, br, target, pole);
    if (!r) return;
    const al = up.quaternion.toArray();
    up.quaternion.fromArray(qslerp(al, qnorm(qmul(al, qmul(qconj(ar), r[0]))), w));
    const bl = fore.quaternion.toArray();
    fore.quaternion.fromArray(qslerp(bl, qnorm(qmul(qconj(groupRot(fore.parent, it.grp)), r[1])), w));
  }

  // The rider on its cart's bench, after the carts are placed this frame (the desktop places the cart first, so the
  // seated body never lags it): holder: the cart's node whose frame is the seat's (view/carts.js seatOf); seat: the cart
  // type's seat. The body turns to face the cart's way, its hip bone lands on the seat's hip point, each leg reaches its
  // ankle over its sole (the knee toward the seat's forward, a little outward), and the free hands reach the seat's hand
  // points while the body plays its idle, as on the desktop. The mount walks on riderless (frame above).
  function seatInCart(it, holder, seat, dt) {
    const ride = it.ride, a = it.actor;
    if (!ride?.inst || !a || !ride.inCart) return false;
    const legs = legsOf(ride, a);
    if (!legs.hips) return false;
    const T = seatTargets(seat);
    it.grp.updateMatrixWorld(true);
    holder.updateMatrixWorld(true);
    const inGrp = (p) => it.grp.worldToLocal(holder.localToWorld(vB.set(p[0], p[1], p[2]))).toArray();
    const o = inGrp([0, 0, 0]);
    const dirInGrp = (d) => { const q = inGrp(d); return [q[0] - o[0], q[1] - o[1], q[2] - o[2]]; };
    const hip = inGrp(T.hip), fwd = dirInGrp(T.forward);
    a.root.rotation.y = turnToward(a.rest || [1, 0], [fwd[0], fwd[2]]);
    a.root.position.set(0, a.lift, 0);
    it.grp.updateMatrixWorld(true);
    legs.hips.getWorldPosition(vHips);
    it.grp.worldToLocal(vHips);
    a.root.position.set(hip[0] - vHips.x, a.lift + hip[1] - vHips.y, hip[2] - vHips.z);
    if (it.labY != null) it.lab.position.set(a.root.position.x, it.labY + a.root.position.y - a.lift, a.root.position.z);
    it.grp.updateMatrixWorld(true);
    for (const side of ["L", "R"]) {
      const chain = [`DEF-thigh.${side}`, `DEF-shin.${side}`, `DEF-foot.${side}`].map((n) => a.root.getObjectByName(boneName(n)));
      if (chain.every(Boolean)) { reach(it, chain, inGrp(T.ankles[side]), dirInGrp(T.knees[side]), 1); it.grp.updateMatrixWorld(true); }
    }
    const h = ride.def.hands;
    if (T.hands) {
      const idle = !a.once && /^idle/i.test(a.state || "");
      for (const side of ["L", "R"]) {
        const chain = legs.arms[side];
        if (!chain) continue;
        const free = !it.hands || !(side === "L" ? it.hands[0] : it.hands[1]);
        const w = (ride.handW[side] = easeTo(ride.handW[side], idle && free, dt));
        if (w < 0.001) continue;
        const pl = h?.pole ? (side === "L" ? h.pole : [h.pole[0], h.pole[1], -h.pole[2]]) : [-1, 0, side === "L" ? 1 : -1];
        reach(it, chain, inGrp(T.hands[side]), dirInGrp(pl), w);
        it.grp.updateMatrixWorld(true);
      }
    }
    return true;
  }

  return { sync, drop, frame, seatInCart };
}
