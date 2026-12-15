// Walking with a finger held on the world (a touch device): touch and hold, or touch and drag, and the character walks
// toward the ground under the finger, steering as the finger moves; let go and it stops. A quick tap stays a tap (the
// page's click: a route to the cell, a creature attacked, an NPC greeted). A second finger ends the walk (it is the
// camera's: pinch and turn).
//
// The direction each frame (app.js's tick asks `dir(me)`, as it asks the held keys): toward the cell the finger is over
// (view.pick), or, where the finger is over nothing (the sky past the map's edge), toward the finger on the screen as
// the camera faces. Within half a cell of the finger's cell, or with the finger on the character, it stands.

export const HOLD_MS = 160;    // a finger held this long without moving far: a walk, not a tap
export const DRAG_PX = 12;     // a finger moved this far: a walk at once
export const STAND_CELLS = 0.5;
export const SWALLOW_MS = 400;   // the click a walk ends on comes within this; a drag fires none, so the mark expires
export const LONG_MS = 450;      // a finger held still this long on a creature: its look (and a monster's attack)
export const TAP_MAX_MS = 500;   // a finger lifted within this, never moved: a (slow) tap; its click goes through (a phone's long press starts at ~500)

// a new finger on the world: whose it is. walking: a walk runs now (a finger walking on the world, or the stick);
// finger: a finger already holds the world (walking or not yet); turning: a turn finger is already down.
//   "turn": the camera's sideways drag, the walk goes on; "pinch": two fingers together (the camera's pinch and twist, no
//   walk); "walk": the first finger (a walk or a tap)
export function fingerRole({ walking = false, finger = false, turning = false } = {}) {
  if (walking && !turning) return "turn";
  return finger ? "pinch" : "walk";
}

// a screen offset from the character (dx right, dy down, CSS px) -> a game direction (x east, z north) under a camera
// facing `yawDeg` (0: north up the screen); null inside the dead zone
export function screenDir(dx, dy, yawDeg, dead = 18) {
  if (Math.hypot(dx, dy) < dead) return null;
  const y = (yawDeg * Math.PI) / 180;
  const f = -dy, r = dx;   // (up the screen is the camera's forward)
  const x = f * Math.sin(y) + r * Math.cos(y), z = f * Math.cos(y) - r * Math.sin(y);
  const n = Math.hypot(x, z);
  return [x / n, z / n];
}
// the ground point under the finger and where the character stands -> a game direction, or null (arrived)
export function groundDir(p, me) {
  const dx = p.x - me.x, dz = p.z - me.z, n = Math.hypot(dx, dz);
  return n < STAND_CELLS ? null : [dx / n, dz / n];
}

export class TouchWalk {
  // canvas: the world's; view: view/scene.js's (pick, project, S); onStart(): a walk began (the page stops its route
  // and its chase, as a held key does)
  // creatureAt(x, y): the id of a creature under the finger (a monster, a player, an NPC), or null; onLongPress(id, x, y):
  // the finger held still on it (app.js: its look, and a monster attacked)
  // busy(): another walk runs (the stick held): a finger put on the world then is the turn's, not a walk
  // itemHeld(e): this press picked up an item lying on the map (its drag, ui/inventory.js, saw the press first): that
  // finger never walks, held or dragged (the item follows it; its drop does what a drop does)
  constructor(canvas, view, { onStart = () => {}, now = () => performance.now(), creatureAt = null, onLongPress = () => {}, later = (f, ms) => setTimeout(f, ms), busy = () => false, itemHeld = () => false } = {}) {
    Object.assign(this, { canvas, view, onStart, now, creatureAt, onLongPress, later, busy, itemHeld });
    this.finger = null;     // {id, x, y, x0, y0, at}: the walking finger (or the one that may become it)
    this.walking = false;
    this.others = 0;        // other fingers down (the camera's)
    this.turnId = null;     // the turn finger's id (a finger put down while a walk runs: ui/touchcam.js turns the camera by it)
    this.turnMoved = false;
    this.swallowUntil = 0;  // the click a walk ends on is not a tap (until this time: a drag fires no click at all)
    const opts = { passive: false };
    canvas.addEventListener("pointerdown", (e) => this.down(e), opts);
    canvas.addEventListener("pointermove", (e) => this.move(e), opts);
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(t, (e) => this.up(e), opts);
    // (a phone's own long-press menu would cover the attack's)
    canvas.addEventListener("contextmenu", (e) => { if (this.finger && this.finger.on != null) e.preventDefault(); });
    // (capture: before the page's own click handler)
    canvas.addEventListener("click", (e) => {
      if (this.now() < this.swallowUntil) { this.swallowUntil = 0; e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
  }

  down(e) {
    if (e.pointerType !== "touch") return;
    const role = fingerRole({ walking: (!!this.finger && this.walking) || (!this.finger && this.busy()), finger: !!this.finger, turning: this.turnId != null });
    if (role === "turn") { this.turnId = e.pointerId; this.turnMoved = false; this.turnAt = { x: e.clientX, y: e.clientY }; return; }   // (the walk goes on)
    if (this.finger) { this.others++; this.stop(); return; }   // a second finger with no walk running: the camera's pinch, no walk
    this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: this.now() };
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* fine */ }   // (also for an item's drag, as before: its lift ends this finger)
    if (this.itemHeld(e)) { this.finger.item = true; return; }   // (an item's drag: no walk)
    const on = this.creatureAt ? this.creatureAt(e.clientX, e.clientY) : null;
    if (on != null) {
      this.finger.on = on;
      const f = this.finger;
      this.later(() => { if (this.finger === f) this.tick(); }, LONG_MS + 10);   // (the frame loop may be idle)
    }
  }
  // a finger held still on a creature long enough: the attack, once; the click it ends on is swallowed
  tick() {
    const f = this.finger;
    if (!f || f.on == null || f.fired || this.walking || this.others) return false;
    if (Math.hypot(f.x - f.x0, f.y - f.y0) > DRAG_PX || this.now() - f.at < LONG_MS) return false;
    f.fired = true;
    this.onLongPress(f.on, f.x, f.y);
    return true;
  }
  move(e) {
    if (e.pointerId === this.turnId) { if (!this.turnMoved && Math.hypot(e.clientX - this.turnAt.x, e.clientY - this.turnAt.y) > DRAG_PX) this.turnMoved = true; return; }
    const f = this.finger;
    if (!f || e.pointerId !== f.id) return;
    f.x = e.clientX; f.y = e.clientY;
    if (f.item) return;
    if (!this.walking && Math.hypot(f.x - f.x0, f.y - f.y0) > DRAG_PX) this.begin();
  }
  up(e) {
    if (e.pointerId === this.turnId) {   // (a turn's end is no tap: its click, if any, is swallowed)
      if (this.turnMoved) this.swallowUntil = this.now() + SWALLOW_MS;
      this.turnId = null;
      return;
    }
    if (this.finger && e.pointerId === this.finger.id) {
      const f = this.finger, still = Math.hypot(f.x - f.x0, f.y - f.y0) <= DRAG_PX;
      // a walk's end swallows its click; a slow tap (a finger held past HOLD_MS but lifted soon, never moved) stays a
      // tap: the page's click goes through (a route, a talk, a player's menu)
      if (f.fired) this.swallowUntil = this.now() + SWALLOW_MS;
      else if (this.walking && !(still && this.now() - f.at < TAP_MAX_MS)) this.swallowUntil = this.now() + SWALLOW_MS;
      this.finger = null;
      this.walking = false;
    } else if (this.others > 0) this.others--;
  }
  begin() {
    if (this.walking || this.others) return;
    this.walking = true;
    this.onStart();
  }
  // the tap the browser may still send for a touch another control took (the stick's, beside its ring): no click
  swallowTap() { this.swallowUntil = this.now() + SWALLOW_MS; }
  stop() { if (this.walking) this.swallowUntil = this.now() + SWALLOW_MS; this.walking = false; this.finger = null; }
  // the finger with this id turns the camera now (ui/touchcam.js asks, after this one has seen the same press)
  isTurn(id) { return id != null && id === this.turnId; }

  // each frame: the direction to walk, or null (no finger walking, or arrived)
  dir(me) {
    const f = this.finger;
    if (!f || f.item) return null;
    if (f.on != null && !this.walking) { this.tick(); return null; }   // (held on a creature: not a walk, until it is dragged)
    if (!this.walking) {
      if (this.now() - f.at < HOLD_MS) return null;
      this.begin();
    }
    if (!me) return null;
    // the point under the finger on the character's own level (a plane, not the meshes: a raycast against the ground
    // costs 10+ ms a frame on a slow phone; the walk only needs the direction)
    const p = this.view.pickPlane ? this.view.pickPlane(f.x, f.y, me.y - 0.8) : this.view.pick(f.x, f.y);
    if (p) return groundDir(p, me);
    const s = this.view.project(me.x, me.y - 0.8, me.z);
    return screenDir(f.x - s.x, f.y - s.y, this.view.S.yaw);
  }
}
