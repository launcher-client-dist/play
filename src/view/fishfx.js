// Fishing drawn in the world (game axes), as the desktop shows it: each ready spot near us as two flat rings on the water
// that grow and fade (blue; violet for a night species; red for the Blood Night or a risk spot), and every fisher's
// line and bobber: on the cast the bobber flies from the rod's tip to its point on a short arc, it waits there with a
// slow bob, dips and shivers on a bite, and on the reel flies back to the tip and goes. The line hangs from the tip to the
// bobber with a sag that is slack while it waits and taut in the air. They are objects of the scene, so a wall, a roof
// or a pier in front hides what it covers.
import * as THREE from "three";
import { PHASE } from "../net/fishrecs.js";

const TINT = { blue: "#7cc4ff", violet: "#c58cff", red: "#ff6b5e" };
const RING_PERIOD = 1.6;           // seconds for a ring to grow and fade
const CAST_S = 0.48, REEL_S = 0.45, RELEASE_S = 0.56;   // the bobber's flight out (after the whip), and back
const TIP_UP = 1.75, TIP_OUT = 0.9;   // the rod's tip: this high over the feet, this far toward the bobber
const LINE_N = 20;                 // the line's points
const STAND = 0.8;

function ringMesh(color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.46, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 3;
  return m;
}

export class FishFx {
  // view: view/scene.js (addWorld, removeWorld, shown); t: seconds
  constructor(view) {
    this.view = view;
    this.rings = new Map();     // spot id -> {grp, a, b, tint}
    this.lines = new Map();     // actor id -> {grp, line, bobber, phase, phaseAt}
  }

  // ---- the spots: the set to draw now (world/fishing.js drawable), and the tint of each
  spots(list, tintOf, t) {
    const keep = new Set();
    for (const s of list) {
      keep.add(s.id);
      const tint = tintOf(s);
      let r = this.rings.get(s.id);
      if (r && r.tint !== tint) { this.view.removeWorld(r.grp); r = null; }
      if (!r) {
        const grp = new THREE.Group(), a = ringMesh(TINT[tint]), b = ringMesh(TINT[tint]);
        grp.add(a, b);
        grp.name = `fish-spot-${s.id}`;
        this.view.addWorld(grp);
        r = { grp, a, b, tint };
        this.rings.set(s.id, r);
      }
      r.grp.position.set(s.x, s.y + 0.04, s.z);
      for (const [m, off] of [[r.a, 0], [r.b, 0.5]]) {
        const u = ((t / RING_PERIOD) + off) % 1;
        m.scale.setScalar(0.6 + 1.1 * u);
        m.material.opacity = 0.85 * (1 - u);
      }
    }
    for (const [id, r] of this.rings) if (!keep.has(id)) { this.view.removeWorld(r.grp); this.rings.delete(id); }
  }
  ringCount() { return this.rings.size; }

  // ---- the fishers: actor id -> {phase, x, y, z, phaseAt (ms)}; where each one stands now (null: not drawn)
  fishers(map, standAt, nowMs) {
    const keep = new Set();
    for (const [id, f] of map) {
      const me = standAt(id);
      if (!me || !f.phase) continue;
      keep.add(id);
      let o = this.lines.get(id);
      if (!o) {
        const grp = new THREE.Group();
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: LINE_N }, () => new THREE.Vector3())),
          new THREE.LineBasicMaterial({ color: "#e8e4d8", transparent: true, opacity: 0.85 }));
        const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: "#e8453c" }));
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: "#f4f1e8" }));
        cap.position.y = 0.07;
        bobber.add(cap);
        grp.add(line, bobber);
        grp.name = `fish-line-${id}`;
        this.view.addWorld(grp);
        o = { grp, line, bobber };
        this.lines.set(id, o);
      }
      this.place(o, f, me, (nowMs - f.phaseAt) / 1000, nowMs / 1000);
    }
    for (const [id, o] of this.lines) if (!keep.has(id)) { this.view.removeWorld(o.grp); this.lines.delete(id); }
  }
  lineCount() { return this.lines.size; }

  // one fisher: the tip near the hands toward the bobber's point, the bobber where its phase puts it
  place(o, f, me, dt, t) {
    const feet = me.y - STAND, dx = f.x - me.x, dz = f.z - me.z, d = Math.hypot(dx, dz) || 1;
    const tip = new THREE.Vector3(me.x + (dx / d) * TIP_OUT, feet + TIP_UP, me.z + (dz / d) * TIP_OUT);
    const water = new THREE.Vector3(f.x, f.y + 0.03, f.z);
    let p = water.clone(), slack = 1, show = true;
    if (f.phase === PHASE.cast) {
      if (dt < RELEASE_S) { p = tip.clone(); slack = 0.2; }
      else if (dt < RELEASE_S + CAST_S) { const u = (dt - RELEASE_S) / CAST_S; p = tip.clone().lerp(water, u); p.y += 1.1 * 4 * u * (1 - u); slack = 0.22; }
      else p.y += 0.03 * Math.sin(t * 2.2);
    } else if (f.phase === PHASE.bite) {
      const u = Math.min(1, dt / 0.6);
      p.y -= 0.14 * u + 0.06 * Math.abs(Math.sin(t * 38));
      slack = 1 - 0.7 * u;
    } else if (f.phase === PHASE.reel) {
      if (dt < REEL_S) { const u = dt / REEL_S; p = water.clone().lerp(tip, u); p.y += 0.8 * 4 * u * (1 - u); slack = 0.22; }
      else show = false;
    }
    o.bobber.visible = show;
    o.line.visible = show;
    o.bobber.position.copy(p);
    // the line: a parabola from the tip to the bobber's top, sagging by its slack
    const pts = o.line.geometry.attributes.position, h = Math.hypot(p.x - tip.x, p.z - tip.z);
    for (let i = 0; i < LINE_N; i++) {
      const u = i / (LINE_N - 1);
      const y = tip.y + (p.y + 0.09 - tip.y) * u - 4 * u * (1 - u) * slack * 0.16 * h;
      pts.setXYZ(i, tip.x + (p.x - tip.x) * u, Math.max(y, f.y + 0.02), tip.z + (p.z - tip.z) * u);   // (never under the water)
    }
    pts.needsUpdate = true;
    o.line.geometry.computeBoundingSphere();
  }

  clear() {
    for (const r of this.rings.values()) this.view.removeWorld(r.grp);
    for (const o of this.lines.values()) this.view.removeWorld(o.grp);
    this.rings.clear(); this.lines.clear();
  }
}
