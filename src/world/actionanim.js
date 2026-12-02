// What a character does with its body while it is in a timed skill action of the server's (ActorAction: searching a
// container, fishing), no DOM: which clip it holds, when it starts and stops, and how far into its loop a viewer who walks
// in mid-action joins. As the desktop: only the server's records start and stop it (the page never guesses one), and it
// is seen by everyone around, the actor too.
//   kind 1 (search): a looping clip for the whole bar; ends on its stop, or a moment after its due end if the stop never came
//   kind 5 (fishing, open-ended: duration 0): the rod held out (the wait loop); a cast, a bite's twitch and a reel
//     (ActorFish phases 1, 3, 4) play their own clip once, then the wait goes on; ends on its stop, or after ten minutes
//     of silence
// A body that is running (behind its place) runs; the action goes on under it and the clip is back when it stands. An
// attack, a spell or a hurt ends it for the look (the scene's one-shot clips take over).
import "../net/fishrecs.js";

export const KIND = { search: 1, fish: 5 };
export const STATE = { search: "OGSearch", cast: "OGFishCast", wait: "OGFishWait", bite: "OGFishBite", reel: "OGFishReel" };
export const GRACE_MS = 1500;       // a start ends on its own this long after its due end when its stop never came
export const MAX_MS = 120000;       // the longest action believed (a longer duration is cut to this)
export const OPEN_MS = 600000;      // an open-ended action ends on its own after this long with no word for it
export const SNAP_MS = 400;         // a start this far in (a viewer walking in) joins the loop at its phase; a nearer one starts from the top
export const JUMP_CELLS = 1.5;      // a move this far in one frame is a teleport: the action is over for the look
export const LOOP_MS = 3000;        // the search clip's loop, played at its state speed (the manifest's seconds / speed)
// the one-shot fishing clips' lengths (the manifest's seconds at speed 1)
export const SHOT_MS = { [STATE.cast]: 1300, [STATE.bite]: 700, [STATE.reel]: 850 };
const PHASE = { 1: "cast", 3: "bite", 4: "reel" };

export class ActionAnims {
  constructor(world, { now = () => performance.now() } = {}) {
    this.now = now;
    this.acts = new Map();   // actor id -> {n, kind, t0, due, recv, open, sig, fish: {opened, at: {cast, bite, reel}, seq: {...}}, last: {x, y, z}}
    this.seq = 0;
    world.on((rec) => this.read(rec));
  }

  // a record -> true when an actor's action changed
  read(rec, t = this.now()) {
    switch (rec.type) {
      case "EnterGame": this.acts.clear(); return true;
      case "ActorAction": return this.action(rec, t);
      case "ActorFish": return this.fishPhase(rec, t);
      case "EntityDisappear": return this.acts.delete(rec.entityId);
      default: return false;
    }
  }

  // ActorAction: a stop (kind 0, or a start with nothing left of it) ends the actor's; a start begins or refreshes it. Fishing
  // starts with duration 0 (open-ended); any other kind's 0 is a stop.
  action(rec, t) {
    const open = rec.kind === KIND.fish && rec.durationMs === 0;
    const dur = Math.min(rec.durationMs, MAX_MS);
    if (rec.kind === 0 || (!open && (dur === 0 || rec.elapsedMs >= dur))) return this.acts.delete(rec.actorId);
    if (rec.kind !== KIND.search && rec.kind !== KIND.fish) return this.acts.delete(rec.actorId);   // (a kind the page has no clip for)
    let a = this.acts.get(rec.actorId);
    const fresh = !a || a.kind !== rec.kind;
    if (fresh) { a = { n: ++this.seq, kind: rec.kind, fish: { opened: t, at: {}, seq: {} }, last: null }; this.acts.set(rec.actorId, a); }
    a.t0 = open ? t : t - rec.elapsedMs;
    a.due = open ? Infinity : a.t0 + dur;
    a.recv = t; a.open = open; a.sig = t;
    return true;
  }

  // ActorFish: a phase of an actor that is fishing (a phase for an actor not open here starts nothing)
  fishPhase(rec, t) {
    const a = this.acts.get(rec.actorId), name = PHASE[rec.phase];
    if (!a || a.kind !== KIND.fish || !name) return false;
    a.fish.at[name] = t; a.fish.seq[name] = ++this.seq;
    a.sig = t;
    return true;
  }

  // the state one actor holds at `t`: {state, seq, phase} or null. seq: a new number restarts the clip (a phase of the
  // same kind again); phase: 0..1 into the loop where a late viewer joins (null: from the top).
  stateOf(id, t = this.now()) {
    const a = this.acts.get(id);
    if (!a) return null;
    if (a.kind === KIND.search) {
      return { state: STATE.search, seq: a.n, phase: a.recv - a.t0 >= SNAP_MS ? ((t - a.t0) % LOOP_MS) / LOOP_MS : null };
    }
    // fishing: the latest phase's clip while it lasts, else the wait loop
    let best = null;
    for (const [name, at] of Object.entries(a.fish.at)) {
      const n = a.fish.seq[name];
      if (!best || n > best.n) best = { name, at, n };
    }
    if (best && t >= best.at && t - best.at < SHOT_MS[STATE[best.name]]) return { state: STATE[best.name], seq: best.n, phase: null };
    return { state: STATE.wait, seq: a.n, phase: null };
  }

  // one frame: ends what ran out, then -> a Map actor id -> its state (see stateOf) for every actor in an action; `where(id)`
  // is where the actor is drawn now ({x, y, z}) or null when it is out of view, `dead(id)` its health is 0
  tick(t, where = () => null, dead = () => false) {
    const out = new Map();
    for (const [id, a] of [...this.acts]) {
      if (a.open ? t - a.sig >= OPEN_MS : t >= a.due + GRACE_MS) { this.acts.delete(id); continue; }
      if (dead(id)) { this.acts.delete(id); continue; }
      const p = where(id);
      if (p) {
        if (a.last && (p.x - a.last.x) ** 2 + (p.y - a.last.y) ** 2 + (p.z - a.last.z) ** 2 > JUMP_CELLS * JUMP_CELLS) { this.acts.delete(id); continue; }
        a.last = { x: p.x, y: p.y, z: p.z };
      } else if (t - a.recv >= 4000) { this.acts.delete(id); continue; }   // (not in view for 4 s: gone)
      out.set(id, this.stateOf(id, t));
    }
    return out;
  }
}
