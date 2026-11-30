// Click to move: a route over the map's grid (the "C" chunks: each cell's layers, the places a player stands, with the
// server's own walk exits N +z, E +x, S -z, W -x). The route is only a plan: the walker steps along it and the server
// judges every step.
//
// As the desktop client walks a click (measured side by side in the sandbox, WEB-MOVEMENT 2026-11-28): 8 directions (a
// diagonal only where both straight ways round its corner are open), straight lines wherever the way between two
// points is clear (no zigzag along the cells), and the walk ends as soon as the character is INSIDE the clicked cell
// (the desktop stops on its edge: it never walks on to the centre and back).
import { BAD } from "../vendor/cdata.js";

const EXITS = [[0, 1, 1], [1, 0, 2], [0, -1, 4], [-1, 0, 8]];   // dx, dz, bit
const BACK = { 1: 4, 2: 8, 4: 1, 8: 2 };
const BIT = { "0,1": 1, "1,0": 2, "0,-1": 4, "-1,0": 8 };
const BLOCKING = BAD.void | BAD.lava | BAD.inside | BAD.object;
export const BODY = 0.3;   // the clearance a straightened line keeps from a cell one cannot enter (the body is 0.375 wide)

// the layer of `cell` nearest height y (within 1.2), or null
export function layerNear(cell, y) {
  if (!cell) return null;
  let best = null;
  for (const l of cell.layers) {
    const d = Math.abs(l.stand - y);
    if (d <= 1.2 && (!best || d < Math.abs(best.stand - y))) best = l;
  }
  return best;
}

// one straight step from layer `l` of (x, z) by (dx, dz) (a unit axis step): the neighbour's layer, or null
export function stepTo(cellAt, x, z, l, dx, dz) {
  const bit = BIT[`${dx},${dz}`];
  if (!l || !(l.exits & bit)) return null;
  const cell = cellAt(x + dx, z + dz);
  if (!cell) return null;
  let nl = null;
  for (const c of cell.layers) {
    if (Math.abs(c.stand - l.stand) > 1.2 || c.bad & BLOCKING) continue;
    if (!(c.exits & BACK[bit]) && Math.abs(c.stand - l.stand) > 0.6) continue;
    if (!nl || Math.abs(c.stand - l.stand) < Math.abs(nl.stand - l.stand)) nl = c;
  }
  return nl;
}

// a diagonal step (dx, dz both +-1): allowed only when both straight ways round the corner are open and meet on the
// same layer -> that layer, or null
export function diagTo(cellAt, x, z, l, dx, dz) {
  const a = stepTo(cellAt, x, z, l, dx, 0), b = stepTo(cellAt, x, z, l, 0, dz);
  if (!a || !b) return null;
  const a2 = stepTo(cellAt, x + dx, z, a, 0, dz), b2 = stepTo(cellAt, x, z + dz, b, dx, 0);
  return a2 && b2 && a2.f === b2.f ? a2 : null;
}

// A* from (x0, z0) at height y0 to the cell (x1, z1) over 8 directions -> [{x, z, y}, ...] (cell centres, the start
// left out) or null. cellAt(x, z) -> a cell of the grid or undefined (not loaded). At most `limit` cells looked at.
export function findPath(cellAt, from, to, limit = 6000) {
  let sx = Math.round(from.x), sz = Math.round(from.z);
  const tx = Math.round(to.x), tz = Math.round(to.z);
  let start = layerNear(cellAt(sx, sz), from.y);
  if (!start) {   // standing on a cell the grid has no floor for (a ledge's edge, a wall's foot): its nearest neighbour that has
    let best = null;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const l = (dx || dz) && layerNear(cellAt(sx + dx, sz + dz), from.y);
      const d = l && Math.hypot(sx + dx - from.x, sz + dz - from.z);
      if (l && !(l.bad & BLOCKING) && d < 1.2 && (!best || d < best.d)) best = { x: sx + dx, z: sz + dz, l, d };
    }
    if (!best) return null;
    sx = best.x; sz = best.z; start = best.l;
  }
  const key = (x, z, f) => `${x},${z},${f}`;
  const h = (x, z) => { const ax = Math.abs(x - tx), az = Math.abs(z - tz); return Math.max(ax, az) + (Math.SQRT2 - 1) * Math.min(ax, az); };
  const open = [{ x: sx, z: sz, l: start, g: 0, f: h(sx, sz) }];
  const came = new Map([[key(sx, sz, start.f), null]]);
  const cost = new Map([[key(sx, sz, start.f), 0]]);
  let seen = 0;
  while (open.length && seen++ < limit) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur.x === tx && cur.z === tz) {
      const out = [];
      for (let n = cur; n; n = came.get(key(n.x, n.z, n.l.f))) out.push({ x: n.x, z: n.z, y: n.l.stand });
      out.reverse().shift();
      return out;
    }
    const next = [];
    for (const [dx, dz] of EXITS) next.push([dx, dz, stepTo(cellAt, cur.x, cur.z, cur.l, dx, dz), 1]);
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) next.push([dx, dz, diagTo(cellAt, cur.x, cur.z, cur.l, dx, dz), Math.SQRT2]);
    for (const [dx, dz, nl, step] of next) {
      if (!nl) continue;
      const nx = cur.x + dx, nz = cur.z + dz;
      const k = key(nx, nz, nl.f), g = cur.g + step + (nl.bad & BAD.water ? 2 : 0);
      if (cost.has(k) && cost.get(k) <= g) continue;
      cost.set(k, g);
      came.set(k, cur);
      open.push({ x: nx, z: nz, l: nl, g, f: g + h(nx, nz) });
    }
  }
  return null;
}

// a route's cells merged into straight runs: only the corners stay (the follower straightens further as it walks)
export function corners(path) {
  if (!path || path.length < 3) return path || [];
  const out = [];
  for (let i = 0; i < path.length - 1; i++) {
    const a = i ? path[i - 1] : null, b = path[i], c = path[i + 1];
    if (!a) continue;
    if (Math.sign(b.x - a.x) !== Math.sign(c.x - b.x) || Math.sign(b.z - a.z) !== Math.sign(c.z - b.z)) out.push(b);
  }
  out.push(path[path.length - 1]);
  return out;
}

// Whether a straight walk from `a` to `b` (positions with y: the standing height) stays on the grid's ways: every cell
// the line (and its two sides, BODY away) passes is entered from the one before by a step the grid allows. Sampled
// every 0.2 cell.
export function clearLine(cellAt, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
  if (len < 1e-6) return true;
  const px = -dz / len, pz = dx / len;
  for (const off of [0, BODY, -BODY]) {
    let cx = Math.round(a.x + px * off), cz = Math.round(a.z + pz * off);
    let l = layerNear(cellAt(cx, cz), a.y);
    if (!l) return false;
    const n = Math.ceil(len / 0.2);
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = Math.round(a.x + dx * t + px * off), z = Math.round(a.z + dz * t + pz * off);
      if (x === cx && z === cz) continue;
      const sx = x - cx, sz = z - cz;
      if (Math.abs(sx) > 1 || Math.abs(sz) > 1) return false;
      const nl = sx && sz ? diagTo(cellAt, cx, cz, l, sx, sz) : stepTo(cellAt, cx, cz, l, sx, sz);
      if (!nl) return false;
      cx = x; cz = z; l = nl;
    }
  }
  return true;
}

// Follows a route with a Walker. Each frame: the farthest route point in a clear straight line from where we are drawn
// (cellAt set: the grid; else the route's points one by one), the direction to it, at most the steps that reach it.
// The walk ends ("arrived") as soon as we stand inside the route's last cell, as the desktop's does. A refused step
// (the server kept us where we were) plans the route again from there, twice at most, then ends ("refused").
export class PathFollower {
  constructor(walker) {
    this.walker = walker;
    this.points = [];
    this.cellAt = null;      // the grid (the page sets it): straight lines and the re-planning
    this.replans = 0;
    this.onEnd = null;
    walker.onRefused = () => this._refused();
    // the server's own teleport record for us (a rope, a portal, a GM's move): the route's cells are no longer ours
    if (walker.world && typeof walker.world.on === "function") {
      walker.world.on((rec) => { if (rec.type === "EntityTeleport" && rec.entityId === walker.world.meId) this.stop("teleport"); });
    }
  }
  go(points) { this.points = points.slice(); this.goal = this.points[this.points.length - 1] || null; this._watch = null; this.replans = 0; this._server = null; }
  get active() { return this.points.length > 0; }
  stop(why = "stopped") {
    if (!this.points.length) return;
    this.points = [];
    this.walker.setDir(0, 0);
    if (this.onEnd) this.onEnd(why);
  }
  _refused() {
    if (!this.points.length) return;
    const s = this.walker.world.pos;
    if (this.cellAt && this.goal && s && this.replans < 2) {
      const path = findPath(this.cellAt, s, this.goal);
      if (path && path.length) { this.replans++; this.points = corners(path); this._watch = null; return; }
    }
    this.stop("refused");
  }
  // pos: where we are drawn (the walker's prediction); now: ms (performance.now())
  tick(pos, now = typeof performance !== "undefined" ? performance.now() : Date.now()) {
    if (!this.points.length || !pos) return;
    // a teleport-sized jump of the server's position between two frames (when no record said so): the route ends, so it is
    // not walked on from the new spot (a step is a fraction of a cell, a lag spike a few cells at most)
    const sv = this.walker.world.pos, last = this._server;
    if (sv) {
      this._server = { x: sv.x, y: sv.y, z: sv.z };
      if (last && (Math.hypot(sv.x - last.x, sv.z - last.z) > TELEPORT_CELLS || Math.abs((sv.y ?? 0) - (last.y ?? 0)) > TELEPORT_RISE)) { this.stop("teleport"); return; }
    }
    const g = this.goal;
    if (g && Math.abs(pos.x - g.x) < 0.5 && Math.abs(pos.z - g.z) < 0.5 && (g.y == null || pos.y == null || Math.abs(pos.y - g.y) < 1.2)) {
      this.points = [];
      this.walker.setDir(0, 0);
      if (this.onEnd) this.onEnd("arrived");
      return;
    }
    const step = Math.max(this.walker.stepLength(), 0.01);
    // the farthest point in a clear line (the grid known), else the next one not yet passed
    if (this.cellAt) {
      let k = 0;
      for (let i = this.points.length - 1; i > 0; i--) if (clearLine(this.cellAt, pos, this.points[i])) { k = i; break; }
      if (k) { this.points.splice(0, k); this._watch = null; }
    }
    while (this.points.length > 1 && Math.hypot(this.points[0].x - pos.x, this.points[0].z - pos.z) < Math.max(step, 0.3)) {
      this.points.shift();
      this._watch = null;
    }
    // the map holding every step toward the next point (a corner cut too close, a wall the route did not see): planned
    // again from here, as a refused step is
    if (this.walker.stopped != null && now - this.walker.stopped > STOPPED_MS) { this.walker.stopped = null; this._refused(); if (!this.points.length) return; }
    const p = this.points[0], d = Math.hypot(p.x - pos.x, p.z - pos.z);
    this.walker.setDir(p.x - pos.x, p.z - pos.z, Math.max(1, Math.ceil(d / step)));
    this._noGain(p, now, step);
  }

  // The server's position barely getting nearer the next point for NO_GAIN_MS while we walk (its physics sliding us along
  // a wall the grid lacks, or holding us off a cell): the route is blocked there and ends (the SDK walker's rule).
  // Judged on the steps the server answered (a slow page sends fewer steps: that is not a wall), once they should have
  // gained at least half a cell; `now` only paces the checks.
  _noGain(p, now, step) {
    const s = this.walker.world.pos;
    if (!s) return;
    const d = Math.hypot(p.x - s.x, p.z - s.z), answered = this.walker.answered ?? 0;
    if (!this._watch || this._watch.p !== p) { this._watch = { p, t: now, d, answered }; return; }
    if (now - this._watch.t < NO_GAIN_MS) return;
    const could = Math.min((answered - this._watch.answered) * step, this._watch.d);   // what those steps could gain
    if (could < 0.5 && answered - this._watch.answered < 30) return;                    // (too few steps yet to say)
    if (this._watch.d - d < 0.1 * could) { this.stop("blocked"); return; }
    this._watch = { p, t: now, d, answered };
  }
}
export const TELEPORT_CELLS = 6, TELEPORT_RISE = 2.5;   // a jump of more than this between frames is a teleport, not walking
const NO_GAIN_MS = 1200;
const STOPPED_MS = 300;    // the map holding every step this long ends the straight run (re-planned)   // (a doorway's frame slides us slowly through: that is still a way, not a wall)
