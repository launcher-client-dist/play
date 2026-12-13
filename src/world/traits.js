// The trait tree on the page, no DOM: the tree's data (the assets site's traits.json), the player's unlocked traits and
// points (the traits block of EnterGame and UpdateStats), each cell's state as the desktop shows it, and what a click
// on a cell does, in the desktop's order of checks.
//
// A cell is one trait (its first rank's key, `base`); a trait with ranks has one key per rank. A cell's state:
//   rank: how many of its ranks are held; max: how many it has; next: the key a click learns (the next rank's own key)
//   can: whether it can be learned now: a single-rank trait with no exclusions needs any one of its requirements, any
//     other every one of them and none of its exclusions held (the desktop's rule; the server's agrees on every trait)
//   look: "locked" (rank 0 and can't), "open" (can, or partly learned), "maxed"
import { heldTraits } from "../net/traitrecs.js";

export class TraitTree {
  constructor(data) {
    this.data = data;
    this.cells = data.cells;
    this.cellOf = new Map(this.cells.map((c) => [c.id, c]));
    this.ranks = new Map(Object.entries(data.ranks).map(([k, r]) => [Number(k), { key: Number(k), ...r }]));
    this.byBase = new Map();   // base -> its ranks, first to last
    for (const r of this.ranks.values()) {
      if (!this.byBase.has(r.base)) this.byBase.set(r.base, []);
      this.byBase.get(r.base).push(r);
    }
    for (const list of this.byBase.values()) list.sort((a, b) => a.point - b.point);
    this.held = new Set();
    this.points = 0;
  }

  // a traits block -> the held set and the points (a block with no words keeps the set: the header alone changed)
  read(block) {
    if (!block) return false;
    const before = this.points + ":" + [...this.held].sort().join(",");
    this.points = block.points;
    if (block.words) this.held = heldTraits(block.words);
    return before !== this.points + ":" + [...this.held].sort().join(",");
  }

  // a trait (any of its keys) -> its cell's base; a requirement or an exclusion names a rank's key
  baseOf(key) { return this.ranks.get(key)?.base ?? key; }
  rankOf(base) { return (this.byBase.get(base) || []).filter((r) => this.held.has(r.key)).length; }
  // whether any rank of that trait is held (a line toward it lights up)
  holds(base) { return this.rankOf(base) > 0; }

  state(base) {
    const list = this.byBase.get(base) || [];
    const max = list.length, rank = this.rankOf(base);
    const nextRow = list[Math.min(rank, max - 1)];
    const can = !!nextRow && this.allowed(nextRow);
    const look = max && rank >= max ? "maxed" : rank > 0 || can ? "open" : "locked";
    return { base, rank, max, next: rank < max ? nextRow.key : null, row: nextRow, current: rank > 0 ? list[rank - 1] : null, can, look };
  }

  allowed(row) {
    const needs = row.needs || [], excl = row.excludes || [];
    if (!excl.length && !row.multi && needs.length) return needs.some((k) => this.held.has(k));
    return needs.every((k) => this.held.has(k)) && !excl.some((k) => this.held.has(k));
  }

  // a click on a cell -> {send: key, warn} or {why, names: [base...]}, the desktop's checks in its order: no points,
  // maxed, an exclusion held (named), requirements missing (named), then a warning before a first rank that closes others
  click(base) {
    const st = this.state(base);
    if (this.points < 1) return { why: "noPoints", names: [] };
    if (st.max && st.rank >= st.max) return { why: "maxed", names: [] };
    if (!st.can) {
      const taken = (st.row?.excludes || []).filter((k) => this.held.has(k)).map((k) => this.baseOf(k));
      if (taken.length) return { why: "blocked", names: [...new Set(taken)] };
      const missing = (st.row?.needs || []).filter((k) => !this.held.has(k)).map((k) => this.baseOf(k));
      return { why: "needs", names: [...new Set(missing)] };
    }
    return { send: st.next, warn: !!st.row.warn && st.rank === 0 };
  }

  // a trait's text with its value: the held rank's number (the first rank's before any is held) and the next rank's
  // (null when maxed or a single rank)
  values(base) {
    const st = this.state(base);
    const now = st.current ? st.current.number : st.row?.number ?? 0;
    const next = st.current && st.rank < st.max ? st.row.number : null;
    return { now, next };
  }

  // every level of a trait, first to last, as the levels list shows them: each level's own sentence and numbers, and
  // where it stands against the player's level: "done" (held, under the current one), "current" (the highest held),
  // "next" (the one a point buys; level 1 of a trait not taken), "later". A level's sentence is the data's own for that
  // level when it has one (words.ranks[key]), the trait's otherwise; its numbers are the level's `values` when given
  // ({0}, {1}...), its one `number` otherwise. `words`: the data's words in the page's language.
  levels(base, words = {}) {
    const list = this.byBase.get(base) || [], rank = this.rankOf(base);
    const text = words.traits?.[base]?.[1] || "";
    return list.map((r, i) => ({
      key: r.key, n: i + 1, last: i === list.length - 1,
      state: i < rank - 1 ? "done" : i === rank - 1 ? "current" : i === rank ? "next" : "later",
      text: typeof words.ranks?.[r.key] === "string" ? words.ranks[r.key] : text,
      values: Array.isArray(r.values) && r.values.length ? r.values : [r.number ?? 0],
    }));
  }

  // the cells of one branch, and the box they fill (the scene's units: the canvas's centre 0,0, y up)
  branch(name) { return this.cells.filter((c) => c.branch === name); }
  static box(cells) {
    const xs = cells.map((c) => c.x), ys = cells.map((c) => c.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }
}

// a number as the desktop prints a trait's value (1, 2.5)
export const fmtValue = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));
// a trait's text with its {0} filled
export const fillText = (text, v) => String(text || "").replace(/\{0\}/g, fmtValue(v));
// a level's sentence cut into plain runs and its numbers ({0}, {1}... filled from `values`; one with no value: "?")
export function valueParts(text, values) {
  const out = [], s = String(text || ""), re = /\{(\d+)\}/g;
  let at = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > at) out.push({ text: s.slice(at, m.index) });
    const v = values?.[Number(m[1])];
    out.push({ text: typeof v === "number" && Number.isFinite(v) ? fmtValue(v) : "?", value: true });
    at = re.lastIndex;
  }
  if (at < s.length) out.push({ text: s.slice(at) });
  return out;
}

// a line's two ends in the scene's units, relative to its cell (its centre, length and angle in degrees, y up)
export function lineEnds(ln) {
  const a = (ln.angle * Math.PI) / 180, h = ln.len / 2;
  return [[ln.x - h * Math.cos(a), ln.y - h * Math.sin(a)], [ln.x + h * Math.cos(a), ln.y + h * Math.sin(a)]];
}
