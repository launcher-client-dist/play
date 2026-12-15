// The Season's trait tree, no DOM: when the desktop shows it, and the tree as the trait window draws it.
//
// The gate is the desktop's: the Season tree while the one open world (the login service's world list) is the season's
// world; the classic tree otherwise (another world, several open worlds, or no list at all). `?seasontree=1` / `=0` in
// the page's address (or `seasonTree: true / false` in its config) forces it either way, as the desktop's own switch.
//
// The tree (seasontree.data.js, written from the desktop's own Season package) is laid over the classic data in the
// classic data's shape, so the window draws it the same way:
//   - cells: every cell of the Season's table, at its Season place; a new cell's icon from the Season's atlas, a stock
//     cell's from the classic one; the lines the desktop draws (a re-aimed cell's own, up to four; a cell the season
//     leaves alone keeps its stock lines); `info` the place of its "?" button, when it shows one;
//   - ranks: the classic ranks, the Season's changed rows over them and its new rows added (with `pending`, a trait the
//     server does not offer yet, `any`, a trait one of whose requirements is enough, and `oneOf`, keys of which one is
//     needed besides every one of `needs`);
//   - words: each cell's title and text from the Season's texts when it has one (its language, else the next one the
//     desktop falls back to), the classic text otherwise; `info` each "?" button's text; `pending` the line a pending
//     trait's tooltip ends with.
// A Season tree learns with the server's own rule (SeasonTraitTree.allowed) and colours its lines as the desktop does
// (whiteLine: a cell that can't be learned has every line grey; one that is open or learned has one line white, the
// first toward a trait already learned).
import { TraitTree } from "./traits.js";
import { SEASON_TREE } from "./seasontree.data.js";

export const SEASON_WORLD = "Yggdrasil";
// the pending line when the texts have none (the desktop's own)
const PENDING = { pt: "Ainda não disponível.", en: "Not available yet.", es: "Aún no disponible." };
// a language's texts and the ones it falls back to, in the desktop's order (any other language reads the English)
const ORDER = { pt: ["pt", "en", "es"], en: ["en", "pt", "es"], es: ["es", "en", "pt"] };

// the forced choice from the page's address or config: true, false, or null (the worlds decide)
export function seasonOverride(search = "", cfg = {}) {
  const q = new URLSearchParams(search || "").get("seasontree");
  if (q === "1") return true;
  if (q === "0") return false;
  if (cfg && typeof cfg.seasonTree === "boolean") return cfg.seasonTree;
  return null;
}

// whether the Season tree shows: `open` the open worlds' names (a Set or a list), `force` seasonOverride's answer
export function seasonOn(open, force = null) {
  if (force === true || force === false) return force;
  const names = [...(open || [])];
  return names.length === 1 && String(names[0]).toLowerCase() === SEASON_WORLD.toLowerCase();
}

// the classic tree's data (the assets site's traits.json) -> the Season tree's, in the same shape
export function seasonData(classic, S = SEASON_TREE) {
  const stock = new Map(classic.cells.map((c) => [c.id, c]));
  const cells = S.cells.map((c) => {
    const old = stock.get(c.id);
    return {
      id: c.id, branch: c.branch, x: c.x, y: c.y, root: !!c.root, flags: c.flags,
      // (a new cell's icon is the Season's own; a stock cell's stays the classic atlas's)
      icon: c.icon || old?.icon || null, iconAtlas: c.icon ? "season" : null,
      pips: old?.pips || { x: 0, y: -15, n: 5 }, label: old?.label || null,
      lines: c.lines.map((ln) => ({ ...ln })), info: c.info || null,
    };
  });
  const ranks = {};
  for (const [k, r] of Object.entries(classic.ranks)) ranks[k] = { ...r, pending: false, any: false };
  for (const [k, r] of Object.entries(S.rows)) {
    ranks[k] = { base: r.base, point: r.point, max: r.max, multi: r.multi, number: r.number, needs: [...r.needs],
      excludes: [...r.excludes], warn: r.warn, pending: !!r.pending, any: !!r.any };
    if (r.oneOf?.length) ranks[k].oneOf = [...r.oneOf];   // (every one of `needs` AND one of these)
  }
  // a cell's text id: the Season row of its first rank (any row of that trait), else its stock row's (the Season's texts
  // may replace a stock trait's text without changing its row)
  const ttOf = new Map();
  for (const r of Object.values(S.rows)) if (!ttOf.has(r.base)) ttOf.set(r.base, r.tt);
  for (const [k, tt] of Object.entries(S.stockTt || {})) if (!ttOf.has(+k)) ttOf.set(+k, tt);
  const words = {};
  for (const lang of Object.keys(classic.words)) {
    const W = classic.words[lang], order = ORDER[lang] || ORDER.en;
    const text = (tt) => { for (const l of order) { const t = S.texts[l]?.[tt]; if (t) return t; } return null; };
    const traits = {}, info = {};
    for (const c of cells) {
      const t = ttOf.has(c.id) ? text(ttOf.get(c.id)) : null;
      traits[c.id] = t ? [t[0], t[1]] : W.traits[c.id] || [String(c.id), ""];
      if (!c.info) continue;
      // (the button's text: the Season's Info line; a stock cell the season leaves without one keeps its own)
      const own = t && t[2] ? t[2] : null;
      const sx = S.stockInfo[lang] || S.stockInfo.en || {};
      if (own || sx[c.id]) info[c.id] = own || sx[c.id];
    }
    const pl = order.map((l) => S.pending?.[l]).find(Boolean) || PENDING[order[0]];
    words[lang] = { ui: W.ui, traits, info, pending: pl };
  }
  return { ...classic, season: true, hash: S.hash, cells, ranks, words,
    seasonAtlas: S.atlas, seasonAtlasSize: S.atlasSize, infoSprite: S.infoSprite || null };
}

export class SeasonTraitTree extends TraitTree {
  // the server's rule: never a pending trait, no exclusion held; then its requirements' slots each filled - a trait
  // one of whose requirements is enough has one slot for those of other traits and one for each rank of its own;
  // any other, one slot for each requirement, requirements that exclude each other sharing theirs; a trait with a
  // `oneOf` list also needs one of those (one more slot, even with no requirement of its own)
  allowed(row) {
    const needs = row.needs || [], excl = row.excludes || [];
    if (row.pending) return false;
    if (excl.some((k) => this.held.has(k))) return false;
    if (row.oneOf?.length && !row.oneOf.some((k) => this.held.has(k))) return false;
    if (!needs.length) return true;
    if (row.any) {
      let others = 0, got = false;
      for (const q of needs) {
        const qb = this.ranks.get(q)?.base, h = this.held.has(q);
        if (qb != null && qb === row.base) { if (!h) return false; }
        else { others++; got ||= h; }
      }
      return !others || got;
    }
    const excludes = (a, b) => (this.ranks.get(a)?.excludes || []).includes(b);
    const group = [];
    let ng = 0;
    needs.forEach((q, i) => {
      let g = -1;
      for (let k = 0; k < ng && g < 0; k++) for (let j = 0; j < i; j++) if (group[j] === k && (excludes(q, needs[j]) || excludes(needs[j], q))) { g = k; break; }
      group[i] = g >= 0 ? g : ng++;
    });
    for (let k = 0; k < ng; k++) if (!needs.some((q, i) => group[i] === k && this.held.has(q))) return false;
    return true;
  }

  // a click: a pending trait the server does not offer says so first (nothing sent), as the desktop does; a refused
  // trait with a `oneOf` list names its own missing requirements and, apart, the ones of which one is enough
  click(base) {
    const st = this.state(base);
    if (!st.can && st.row?.pending && st.rank < st.max) return { why: "pending", names: [] };
    const v = super.click(base);
    if (v.why === "needs" && st.row?.oneOf?.length) v.oneOf = [...new Set(st.row.oneOf.map((k) => this.baseOf(k)))];
    return v;
  }

  // which of a cell's lines is white (-1 none). A cell that can't be learned: none. One that is open or learned: the
  // game's own rule for its first two lines (the first when its first rank's first requirement is held, else the
  // second); a cell with a third or fourth line, or whose trait also needs one of a group (its first requirement is then
  // not a line's trait): the first line toward a learned trait, the game's rule when none is
  whiteLine(cell) {
    const n = cell.lines.length;
    if (!n || this.state(cell.id).look === "locked") return -1;
    const first = (this.byBase.get(cell.id) || [])[0];
    const game = first?.needs?.length && this.held.has(first.needs[0]) ? 0 : 1;
    const own = n >= 3 || first?.oneOf?.length ? cell.lines.findIndex((ln) => ln.to != null && this.holds(ln.to)) : -1;
    const w = own >= 0 ? own : game;
    return w < n ? w : -1;
  }
}
