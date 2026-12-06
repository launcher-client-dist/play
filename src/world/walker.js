// Walking as the game client does: one EntityMoveRequest per 20 ms physics step (STEP_RATE 50 a second) in the raw
// input direction, at most CLIENT_QUEUE steps unanswered, the movement epoch on each. The server is the judge: it
// answers every step with the position it kept (EntityMove on us with our epoch). A kept position equal to the one
// before is a refused step (a wall, a pit). We draw ourselves at the server's position plus the steps still on their
// way (prediction), so walking feels immediate and a refusal snaps back.
//
// Two rules of the desktop's the page keeps (WEB-DESYNC, 2026-11-30):
// - a step is sent only when the body moves on the map (world/collide.js: the map's walls, the desktop's 0.01 cell): a key
//   held against a wall sends nothing, and nothing is drawn inside the wall;
// - unanswered steps wait for their answers (at most CLIENT_QUEUE of them: no more steps until answers come). Answers
//   held up on the way are not lost: dropping the steps after a short wait drew us back by them, then counted their late
//   answers as the next steps' and drew us cells behind the server until we stood still. Only a wait of STALL_MS gives
//   them up, and the steps after it carry a new movement epoch, so a late answer of theirs is never taken for a new one's.
import { entityMoveRequest } from "../net/records.js";
import { DEAD_STOP } from "./collide.js";

export const STEP_RATE = 50;          // steps a second (the client's fixed physics step)
export const CLIENT_QUEUE = 30;       // the most steps unanswered
export const STEP_PER_SPEED = 0.002;  // a step is Movespeed x this, in cells
export const SPRINT_SPEED = 10;       // a sprinting step's Movespeed
export const SPRINT_BIT = 0x80;
// In water a step is half as long (the desktop's own step there, and the server's: a body standing in a water cube,
// tested where the step starts). A page that stepped full length drew itself running ahead of the server and was put
// back every few steps: a stutter all the way across.
export const WATER_STEP = 0.5;
// Shift held: the desktop walks. Its movement tick counts how long Shift (left or right) has been held, and once that is
// over WALK_AFTER_MS every step it sends carries SPRINT_BIT, which the server walks at SPRINT_SPEED (0.02 cell a step,
// about 1 cell a second) instead of the Movespeed; the direction is sent as it is. Released, the next step runs again.
export const WALK_AFTER_MS = 1000;
export const STALL_MS = 5000;         // no answer this long: the steps in flight are given up (a lost answer, not a slow one)
// The desktop's own body (WEB-SMOOTH, 2026-12-02): it is drawn where its own steps put it, and the server's answers only
// check it. An answer is held against where that step was predicted: within OFF_BY cells nothing moves; past it every
// step in flight is given up and the body put where the server has it (a new movement epoch). So a server that walks a
// step a little differently never nudges the drawn body, answer after answer.
export const OFF_BY = 0.5;
// The queue full (CLIENT_QUEUE steps unanswered) while a key is held: after the round trip's double (BLOCK_MIN_S ..
// BLOCK_MAX_S seconds; the round trip unknown: BLOCK_MIN_S) the steps in flight are given up once and the body is put
// back at the server's last answered place; until a new answer comes it then waits.
export const BLOCK_MIN_S = 0.15, BLOCK_MAX_S = 1;
export const blockLimit = (rttMs) => Math.min(BLOCK_MAX_S, Math.max(BLOCK_MIN_S, (rttMs ?? 0) * 0.002));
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
    this.shiftSince = null;   // when Shift was pressed (held: null when up); held past WALK_AFTER_MS, the steps walk (sprint)
    this.inFlight = [];       // [{dx, dz, len}] steps sent, not answered yet (oldest first)
    this.mid = 0;             // the epoch the steps in flight carry
    this.budget = 0;          // steps owed to the clock
    this.lastTick = null;
    this.lastAnswer = 0;
    this.refused = 0;         // steps the server kept us still on
    this.answered = 0;
    this.sent = 0;
    this.onRefused = null;    // (pos) the server kept us where we were
    this.shift = 0;           // added to the world's epoch: a new movement epoch after steps given up or a teleport
    // (from, dx, dz, len) -> {x, z}: where a step leaves the body on the map (world/collide.js moveBody over the page's
    // grid); null: no map (a test session), every step sent as it is
    this.move = null;
    // (pos) -> true when a body there stands in water (world/conditions.js placeAt over the page's grid); null: no map
    this.wet = null;
    this.stopped = null;      // since when (ms) the map has held every step (a wall ahead): null while we move
    this.body = null;         // {x, z}: where our own steps put us (drawn there while steps are in flight)
    this.lastValid = null;    // the server's last answer to a step of the current epoch (null: none since the last give-up)
    this.blocked = 0;         // seconds the queue has been full with a key held
    this.rtt = null;          // () -> the link's round trip, ms (client.js)
    this.corrected = 0;       // times the body was put where the server has it (an answer past OFF_BY, a full queue)
    world.on((rec) => this._hear(rec));
  }

  // a new login (a reconnect): the steps in flight belonged to the old link; the held direction stays
  reset() { this.inFlight = []; this.budget = 0; this.lastTick = null; this.lastAnswer = 0; this.body = null; this.lastValid = null; this.blocked = 0; }

  // a step's length from a place (default: where we are drawn): Movespeed x STEP_PER_SPEED, half of it in water
  stepLength(from = this.predicted()) {
    const ms = this.world.me.skills?.moveSpeed || 0;
    const len = (this.sprint ? SPRINT_SPEED : ms) * STEP_PER_SPEED;
    return this.wet && from && this.wet(from) ? len * WATER_STEP : len;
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
    if (this.inFlight.length && now - this.lastAnswer > STALL_MS) this._giveUp(now);
    this.sprint = this.shiftSince != null && now - this.shiftSince > WALK_AFTER_MS;   // (the desktop's walk: Shift held past 1 s)
    const [dx, dz] = this.dir;
    if (!dx && !dz) { this.budget = 0; this.stopped = null; return; }
    if (!this.world.entered || !this.stepLength()) return;
    // what the clock owes now (at most 0.1 s of it: a stalled frame does not dump a burst), the queue's room, the route's
    // need: about one step a frame at 60 frames a second, as the desktop's physics sends them
    this.budget = Math.min(5, this.budget + dt * STEP_RATE);
    const room = CLIENT_QUEUE - this.inFlight.length;
    // (the queue full: after the round trip's double, back to the last answer once)
    if (room <= 0 && this.maxSteps !== 0) {
      this.blocked += dt;
      if (this.lastValid && this.blocked > blockLimit(this.rtt ? this.rtt() : null)) {
        this._giveUp(now);
        this.body = { x: this.lastValid.x, z: this.lastValid.z };
        this.lastValid = null;
        this.blocked = 0;
        this.corrected++;
      }
      return;
    }
    this.blocked = 0;
    let n = Math.min(Math.floor(this.budget), room, this.maxSteps ?? Infinity);
    if (n <= 0) { if (this.maxSteps === 0) this.budget = 0; return; }
    const mid = ((this.world.epoch + this.shift) & 0x7f) | (this.sprint ? SPRINT_BIT : 0);
    // (a new epoch drops the steps in flight; the walk bit alone does not: their answers echo the id they were sent with)
    if ((mid & 0x7f) !== (this.mid & 0x7f)) this.inFlight = [];
    this.mid = mid;
    // each step moved on the map from where the ones before it leave us; the first the map stops dead ends the batch
    const steps = [];
    let at = this.predicted();
    for (let i = 0; i < n; i++) {
      const len = this.stepLength(at);   // (each step from where the one before leaves us: into water, out of it)
      if (!this.move || !at) {
        const to = at ? { x: at.x + dx * len, y: at.y, z: at.z + dz * len } : null;
        steps.push({ dx, dz, len, mx: dx * len, mz: dz * len, at: to && { x: to.x, z: to.z } });
        at = to;
        continue;
      }
      const to = this.move(at, dx, dz, len), mx = to.x - at.x, mz = to.z - at.z;
      // (moved less than the desktop's 0.01 cell: held; a step that would draw us backwards against the key: held too)
      if (Math.hypot(mx, mz) < DEAD_STOP || mx * dx + mz * dz < 0) break;
      steps.push({ dx, dz, len, mx, mz, at: { x: to.x, z: to.z } });
      at = { x: to.x, y: at.y, z: to.z };
    }
    if (!steps.length) { this.budget = Math.min(this.budget, 1); if (this.stopped == null) this.stopped = now; return; }
    this.stopped = null;
    n = steps.length;
    const rec = entityMoveRequest(mid, dx, dz);
    if (!this.send(Array.from({ length: n }, () => rec))) return;
    if (!this.inFlight.length) this.lastAnswer = now;
    this.inFlight.push(...steps);
    if (at) this.body = { x: at.x, z: at.z };
    this.budget -= n;
    this.sent += n;
  }

  // the steps in flight given up: a new epoch from now on, so their late answers are not counted as the next steps'
  _giveUp(now) { this.inFlight = []; this.lastAnswer = now; this.shift = (this.shift + 1) & 0x3f; this.body = null; }

  _hear(rec) {
    const w = this.world;
    const mine = rec.entityId === w.meId || rec.type === "EnterGame";
    if (mine && rec.type !== "EntityMove" && w.pos) this._prev = { ...w.pos };   // (where the next echo is measured from)
    if (rec.type === "CreaturePush" && rec.entityId === w.meId) { this.inFlight = []; this.body = null; this.lastValid = null; return; }
    // (the server walks the steps still on their way from the new place: their answers are not the next steps')
    if (rec.type === "EntityTeleport" && rec.entityId === w.meId) {
      if (this.inFlight.length) this._giveUp(this.lastAnswer);
      this.body = null; this.lastValid = null;
      return;
    }
    if (rec.type !== "EntityMove" || !rec.creature || rec.entityId !== w.meId) return;
    if ((rec.movementId & 0x7f) !== (this.mid & 0x7f) || !this.inFlight.length) { this._prev = rec.pos; return; }
    const step = this.inFlight.shift();
    this.answered++;
    this.lastAnswer = typeof performance !== "undefined" ? performance.now() : Date.now();
    const prev = this._prev;
    this._prev = rec.pos;
    this.lastValid = { ...rec.pos };
    if (prev && Math.hypot(rec.pos.x - prev.x, rec.pos.z - prev.z) < 1e-4 && step.len > 0) {
      this.refused++;
      this._giveUp(this.lastAnswer);   // (the rest of the batch would be refused too: stop predicting it; its answers, a new epoch's no more)
      if (this.onRefused) this.onRefused(rec.pos);
      return;
    }
    // (the answer against where this step was predicted: past OFF_BY, the body is put where the server has it)
    if (step.at && Math.hypot(rec.pos.x - step.at.x, rec.pos.z - step.at.z) > OFF_BY) {
      this.corrected++;
      this._giveUp(this.lastAnswer);
    }
  }

  // where to draw us: where our own steps put us (the server's answers only check it, OFF_BY); with none of ours kept
  // (none sent yet, or given up), where the server has us plus any steps on their way
  predicted() {
    const p = this.world.pos;
    if (!p) return null;
    if (this.body) {
      // (every step answered and the body more than OFF_BY from the server's last word: the server's place wins)
      if (!this.inFlight.length && Math.hypot(this.body.x - p.x, this.body.z - p.z) > OFF_BY) this.body = null;
      else return { x: this.body.x, y: p.y, z: this.body.z };
    }
    let x = p.x, z = p.z;
    for (const s of this.inFlight) { x += s.mx ?? s.dx * s.len; z += s.mz ?? s.dz * s.len; }
    return { x, y: p.y, z };
  }
}
