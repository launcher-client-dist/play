// Follow (another player's menu, its Follow row), as the desktop's: the walk after that player, again and again while it
// moves, standing still within a cell of it. Nothing goes to the server: the walk is the page's own.
// It ends on the player's own move (a walk key, a finger's walk, a click on the ground), another Follow, the followed
// player dying, or out of sight past 15 cells (the desktop drops it there).
// When the followed player uses a map link (a ladder, a rope post, a hole, a portal) its place jumps or it leaves the
// view: the follower uses the link nearest its last place (within 2.5 cells, and no farther than 16 from the follower),
// and once it is moved across, follows again as soon as the player is in view within 14 cells; not within 5 s after
// crossing, or no crossing within 15 s of the use (once more after 2.5 s standing still), it ends.
import { linksNear, laddersNear } from "./links.js";

export const FOLLOW = { near: 1, drop: 15, replanMs: 300, jumpFlat: 2.5, jumpUp: 0.9, sampleMs: 600, linkNear: 2.5,
  linkReach: 16, goMs: 15000, stillMs: 2500, clicks: 2, waitMs: 5000, resumeNear: 14 };

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const dist3 = (a, b) => Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0), a.z - b.z);
export const jumped = (a, b) => flat(a, b) > FOLLOW.jumpFlat || Math.abs((b.y ?? 0) - (a.y ?? 0)) > FOLLOW.jumpUp;

// the link the followed player used: the link or ladder nearest its last place `at` (within FOLLOW.linkNear), unless it
// is farther than FOLLOW.linkReach from `me` -> {kind: "link", link} | {kind: "ladder", ladder, hitY} | null
// links: [{x, y, z, reach}] (world/links.js); ladders: [{x, z, top, bottom}]
export function linkUsed(at, me, { links = [], ladders = [] } = {}) {
  let best = null, bd = FOLLOW.linkNear;
  for (const l of links) for (const [x, y, z] of l.reach || [[l.x, l.y, l.z]]) {
    const d = dist3({ x, y: y - 0.2, z }, at);
    if (d < bd) { bd = d; best = { kind: "link", link: l, x: l.x, z: l.z }; }
  }
  for (const l of ladders) {
    if (at.y < l.bottom - 1.2 || at.y > l.top + 0.8) continue;
    const d = flat(l, at);
    if (d < bd) { bd = d; best = { kind: "ladder", ladder: l, hitY: at.y, x: l.x, z: l.z }; }
  }
  if (!best || (me && flat(best, me) > FOLLOW.linkReach)) return null;
  return best;
}

export class Follow {
  // world: the page's World; me(): where we are drawn; walkTo(pos) -> true when a route was set (the page's walk);
  // halt(): our walk stopped; useLink(prop): the page's right click on a link (it walks there first);
  // near(p, r) -> {links, ladders} (world/links.js's lists near p)
  constructor({ world, me, walkTo, halt, useLink = () => null, near = (p, r) => ({ links: linksNear(p, r), ladders: laddersNear(p, r) }),
    now = () => Date.now() }) {
    Object.assign(this, { world, me, walkTo, halt, useLink, near, now });
    this.st = null;   // null | "watch" | "going" | "crossed"
    this.ended = null;
  }
  get active() { return this.st !== null; }
  get target() { return this.st ? this.id : null; }
  start(id) {
    this.st = "watch"; this.id = id; this.last = null; this.lastAt = 0; this.planAt = -Infinity; this.goal = null; this.walking = false;
    this.ended = null;
  }
  stop(why = "stopped") {
    if (!this.st) return;
    if (this.walking) this.halt();
    this.st = null; this.walking = false; this.ended = why;
  }
  // each frame
  tick() {
    if (!this.st) return;
    const now = this.now(), me = this.me();
    if (!me) return;
    const c = this.world.creatures.get(this.id);
    if (this.st === "watch") return this._watch(c, me, now);
    if (this.st === "going") {
      if (this.selfFrom && jumped(this.selfFrom, me)) { this.st = "crossed"; this.crossedAt = now; return; }
      if (now - this.t0 > FOLLOW.goMs) return this.stop("no crossing");
      if (this.selfLast && flat(this.selfLast, me) > 0.05) { this.selfLast = { ...me }; this.movedAt = now; }
      if (now - this.movedAt > FOLLOW.stillMs) {
        if (this.clicks >= FOLLOW.clicks) return this.stop("no crossing");
        this.clicks++; this.movedAt = now; this.useLink(this.prop);
      }
      return;
    }
    // crossed: the followed player back in view, near enough
    if (c && dist3(c.pos, me) <= FOLLOW.resumeNear && !c.dying) { const id = this.id; this.start(id); return; }
    if (now - this.crossedAt > FOLLOW.waitMs) this.stop("not in view on the far side");
  }
  _watch(c, me, now) {
    const recent = this.last && now - this.lastAt <= FOLLOW.sampleMs;
    if (!c) return recent ? this._cross(me, now) : this.stop("gone");
    if (c.dying || c.health === 0) return this.stop("dying");
    const cur = c.pos;
    if (recent && jumped(this.last, cur)) return this._cross(me, now);
    this.last = { x: cur.x, y: cur.y, z: cur.z }; this.lastAt = now;
    const d = dist3(cur, me);
    if (d > FOLLOW.drop) return this.stop("too far");
    if (d <= FOLLOW.near) {
      if (this.walking) { this.halt(); this.walking = false; }
      return;
    }
    // a new route when the last is old and the followed player moved from its end (or the walk ended short)
    const moved = !this.goal || flat(this.goal, cur) > 0.5;
    if (now - this.planAt >= FOLLOW.replanMs && (moved || !this.walking)) {
      this.planAt = now;
      this.walking = !!this.walkTo({ x: Math.round(cur.x), y: cur.y, z: Math.round(cur.z) });
      this.goal = { x: cur.x, z: cur.z };
    }
  }
  _cross(me, now) {
    const at = this.last;
    const prop = linkUsed(at, me, this.near(at, FOLLOW.linkReach + 4));
    if (!prop) return this.stop("no link there");
    if (this.walking) { this.halt(); this.walking = false; }
    this.useLink(prop);
    Object.assign(this, { st: "going", prop, t0: now, movedAt: now, clicks: 1, selfFrom: { ...me }, selfLast: { ...me } });
  }
}
