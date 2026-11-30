// Walking as the game client does: one EntityMoveRequest per 20 ms physics step (STEP_RATE 50 a second) in the raw
// input direction, at most CLIENT_QUEUE steps unanswered, the movement epoch on each. The server is the judge: it
// answers every step with the position it kept (EntityMove on us with our epoch). A kept position equal to the one
// before is a refused step (a wall, a pit). We draw ourselves at the server's position plus the steps still on their
// way (prediction), so walking feels immediate and a refusal snaps back.
import { entityMoveRequest } from "../net/records.js";

export const STEP_RATE = 50;          // steps a second (the client's fixed physics step)
export const CLIENT_QUEUE = 30;       // the most steps unanswered
export const STEP_PER_SPEED = 0.002;  // a step is Movespeed x this, in cells
export const SPRINT_SPEED = 10;       // a sprinting step's Movespeed
export const SPRINT_BIT = 0x80;
const STALL_MS = 1500;                // no answer this long: the steps in flight are dropped from the count
// (The desktop sends each step as its 20 ms physics tick moves it, never ahead of the clock. The page did the same in
// bursts of 5 (0.35 cell at once), which overshot a click's target and turned back on it: WEB-MOVEMENT, 2026-11-28.)

export class Walker {
  // send(records) -> bool (the connection's), world (state.js)
  constructor(world, send) {
    this.world = world;
    this.send = send;
    this.dir = [0, 0];        // the held input direction (unit), [0, 0] standing
    this.maxSteps = Infinity; // the most steps still wanted that way (setDir)
    this.sprint = false;
    this.inFlight = [];       // [{dx, dz, len}] steps sent, not answered yet (oldest first)
    this.mid = 0;             // the epoch the steps in flight carry
    this.budget = 0;          // steps owed to the clock
    this.lastTick = null;
    this.lastAnswer = 0;
    this.refused = 0;         // steps the server kept us still on
    this.answered = 0;
    this.sent = 0;
    this.onRefused = null;    // (pos) the server kept us where we were
    world.on((rec) => this._hear(rec));
  }

  // a new login (a reconnect): the steps in flight belonged to the old link; the held direction stays
  reset() { this.inFlight = []; this.budget = 0; this.lastTick = null; this.lastAnswer = 0; }

  stepLength() {
    const ms = this.world.me.skills?.moveSpeed || 0;
    return (this.sprint ? SPRINT_SPEED : ms) * STEP_PER_SPEED;
  }

  // the direction held (unit), and the most steps still wanted that way (a click route's distance left: the walker never
  // sends a step that would carry us past it); Infinity while a key is held
  setDir(dx, dz, maxSteps = Infinity) {
    const n = Math.hypot(dx, dz);
    this.dir = n > 1e-9 ? [dx / n, dz / n] : [0, 0];
    this.maxSteps = maxSteps;
  }

  // call every frame with performance.now(); sends what the clock owes
  tick(now) {
    if (this.lastTick == null) { this.lastTick = now; return; }
    const dt = Math.min(0.25, (now - this.lastTick) / 1000);
    this.lastTick = now;
    if (this.inFlight.length && now - this.lastAnswer > STALL_MS) { this.inFlight = []; this.lastAnswer = now; }
    const [dx, dz] = this.dir;
    if (!dx && !dz) { this.budget = 0; return; }
    if (!this.world.entered || !this.stepLength()) return;
    // what the clock owes now (at most 0.1 s of it: a stalled frame does not dump a burst), the queue's room, the route's
    // need: about one step a frame at 60 frames a second, as the desktop's physics sends them
    this.budget = Math.min(5, this.budget + dt * STEP_RATE);
    const room = CLIENT_QUEUE - this.inFlight.length;
    let n = Math.min(Math.floor(this.budget), room, this.maxSteps ?? Infinity);
    if (n <= 0) { if (this.maxSteps === 0) this.budget = 0; return; }
    const mid = (this.world.epoch & 0x7f) | (this.sprint ? SPRINT_BIT : 0);
    if (mid !== this.mid) { this.inFlight = []; this.mid = mid; }
    const rec = entityMoveRequest(mid, dx, dz);
    if (!this.send(Array.from({ length: n }, () => rec))) return;
    if (!this.inFlight.length) this.lastAnswer = now;
    const len = this.stepLength();
    for (let i = 0; i < n; i++) this.inFlight.push({ dx, dz, len });
    this.budget -= n;
    this.sent += n;
  }

  _hear(rec) {
    const w = this.world;
    const mine = rec.entityId === w.meId || rec.type === "EnterGame";
    if (mine && rec.type !== "EntityMove" && w.pos) this._prev = { ...w.pos };   // (where the next echo is measured from)
    if (rec.type === "CreaturePush" && rec.entityId === w.meId) { this.inFlight = []; return; }
    if (rec.type === "EntityTeleport" && rec.entityId === w.meId) { this.inFlight = []; return; }
    if (rec.type !== "EntityMove" || !rec.creature || rec.entityId !== w.meId) return;
    if (rec.movementId !== this.mid || !this.inFlight.length) { this._prev = rec.pos; return; }
    const step = this.inFlight.shift();
    this.answered++;
    this.lastAnswer = typeof performance !== "undefined" ? performance.now() : Date.now();
    const prev = this._prev;
    this._prev = rec.pos;
    if (prev && Math.hypot(rec.pos.x - prev.x, rec.pos.z - prev.z) < 1e-4 && step.len > 0) {
      this.refused++;
      this.inFlight = [];   // (the rest of the batch would be refused too: stop predicting it)
      if (this.onRefused) this.onRefused(rec.pos);
    }
  }

  // where to draw us: the server's position plus the steps on their way
  predicted() {
    const p = this.world.pos;
    if (!p) return null;
    let x = p.x, z = p.z;
    for (const s of this.inFlight) { x += s.dx * s.len; z += s.dz * s.len; }
    return { x, y: p.y, z };
  }
}
