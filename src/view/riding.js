// A rider drawn on its mount (world/mountpose.js has the maths, world/mounts.data.js the mounts): the mount's own model
// under the rider, in the rider's group, turned the way the rider faces and walking its own walk at the rider's pace; the
// rider seated: its hips on the mount's seat point, following the mount's back as it walks, its legs in the seated pose.
// The rider's own walk is not played while it rides (the scene plays its idle). A mount whose model the actors' files do
// not have leaves the rider on foot, as the game draws it.
import { mountDef, boneName, seatedRotation, riderLift, seatShift, mountPace, mountYaw } from "../world/mountpose.js";
import { HIP_BONE } from "../world/mounts.data.js";

export function createRiding({ THREE, has, actorFile, actorInstance }) {
  const vSeat = new THREE.Vector3(), vHips = new THREE.Vector3();

  // the file key of a mount's model: its own, else its body's (a look of ours on another creature's body)
  const keyOf = (def) => [def.actorType, def.body].filter((k) => k != null).map(String).find((k) => has(k)) || null;

  // the entity `it` shows mount `id` now (0: on foot): its mount model made, or taken away
  function sync(it, id) {
    const def = mountDef(id);
    const want = def && keyOf(def) ? id : 0;
    if ((it.ride?.id || 0) === want) return;
    drop(it);
    if (!want) return;
    const ride = { id: want, def, inst: null, legs: null, state: null };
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
    if (a) a.root.position.set(0, a.lift, 0);   // (the rider back on its feet, where its model stands)
    if (it.labY != null) it.lab.position.y = it.labY;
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
    const hips = a.root.getObjectByName(boneName(HIP_BONE));
    ride.legs = { root: a.root, list, hips };
    return ride.legs;
  }

  // Every frame, after the rider's own clips stepped: the mount walks or stands, the rider sits. moving: the body is
  // drawn moving now; moveSpeed: its Movespeed (the mount's speed is in it already, as the server counts it).
  function frame(it, moving, moveSpeed, dt) {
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
    return true;
  }

  return { sync, drop, frame };
}
