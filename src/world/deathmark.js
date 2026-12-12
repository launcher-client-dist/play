// The Morte Certa stacks the server reports on monsters (net/deathmarkrec.js), no DOM: each monster's stacks and when
// they run out, counted down here from the tenths the record gave; and how much of a health bar they cover.
//
// A dagger or knife hit of the Season's Marked for Death trait puts stacks on a monster, all on one 5 s timer that each
// new stack starts again; when the stacks reach the monster's current health it dies. The page draws them as a purple
// part over the monster's health (the Battle List row, the bar over the monster, the boss bar): from the bar's left
// edge, stacks / current health of the health shown, so it meets the end of the health exactly when the stacks kill.
// A mark goes at a record of 0 stacks (or no time left), when its time is up (plus a moment: the server's own end
// normally comes first), when the monster leaves view or dies, and all of them at a new world entry.

export const MARK_GRACE_MS = 150;   // past the record's time before a mark goes by itself
export const MARK_MOST = 64;        // monsters with stacks kept at once (more: the one ending first makes room)
export const MARK_RGB = "#9e33e0";  // the purple part's colour

const clock = () => Date.now();

export class DeathMarks {
  constructor() { this.marks = new Map(); }   // monster id -> {stacks, until (ms, the clock's)}

  // a DeathMarkBar record at `now`
  apply(r, now = clock()) {
    if (!r || r.monsterId == null) return;
    if (!r.stacks || !r.tenths) { this.marks.delete(r.monsterId); return; }
    if (!this.marks.has(r.monsterId) && this.marks.size >= MARK_MOST) {
      let first = null;
      for (const [id, m] of this.marks) if (!first || m.until < first[1].until) first = [id, m];
      this.marks.delete(first[0]);
    }
    this.marks.set(r.monsterId, { stacks: r.stacks, until: now + 100 * r.tenths + MARK_GRACE_MS });
  }

  // the monster's stacks at `now` (0: none; a mark whose time is up goes)
  stacks(id, now = clock()) {
    const m = this.marks.get(id);
    if (!m) return 0;
    if (m.until <= now) { this.marks.delete(id); return 0; }
    return m.stacks;
  }

  // the ms left before the monster's mark goes (0: none)
  left(id, now = clock()) { const m = this.marks.get(id); return m && m.until > now ? m.until - now : 0; }

  forget(id) { this.marks.delete(id); }
  clear() { this.marks.clear(); }
  get size() { return this.marks.size; }
}

// the purple part's share of the health shown: stacks / current health, 0..1 (0 with no stacks or no health)
export function markFraction(stacks, health) {
  if (!(stacks > 0) || !(health > 0)) return 0;
  return stacks >= health ? 1 : stacks / health;
}
