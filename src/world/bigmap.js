// The big map's rules (the desktop's Overworld map, M), without the DOM: which chunks the player has discovered and
// when one is, which level it shows and how that level picks the map site's floor tiles, its zoom, a cell under the
// pointer, the player's own notes (one per cell, kept with the character's other map notes in this browser), and the
// long walk a click on the map starts (a short route at a time over the map loaded so far). ui/bigmap.js draws it.

import { BIGMAP } from "./bigmap.data.js";

export const CHUNK = 16;
export const C0 = BIGMAP.regions.c0;            // the map's chunks: C0 .. C0 + N - 1 on both axes
export const N = BIGMAP.regions.n;
export const LEVELS = 32;                       // a level is a layer index 0..32 (a cell's y + 16)
export const WALK_REACH = 8;                    // chunks from the player's a click on the map may lie; past it: "Too far away."
export const CLICK_GAP_MS = 250;                // between two walking clicks
// The zoom: 0 a new map's, up to 1 the closest, down to -2.5 the widest; the wheel moves it (toward the player: closer).
// At 0 a cell is H / 72 px (the desktop: 10 px at 720 high, 12.5 at 900); the closest is about 4.8 times that, the
// widest about a third (the desktop's map size: its own zoom and the camera's, one linear scale).
export const ZOOM_MIN = -2.5, ZOOM_MAX = 1, ZOOM_STEP = 0.125;
export const cellPx = (h, zoom) => (h / 72) / (1 - 0.792 * zoom);
export const clampZoom = (z) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
// the symbols in the New Notation window's grid: the sprites' order with 53 and 52 first (the desktop's window)
export const SYMBOL_ORDER = [53, 52, ...BIGMAP.symbols.rects.map((_, i) => i).filter((i) => i !== 52 && i !== 53)];
export const SYMBOL_COUNT = BIGMAP.symbols.rects.length;
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

// a cell -> its chunk (16 x 16 cells; chunk 0 covers -8 .. 7)
export const chunkOfCell = (x, z) => [Math.floor((Math.round(x) + 8) / CHUNK), Math.floor((Math.round(z) + 8) / CHUNK)];
export const chunkKey = (a, b) => `${a},${b}`;
export const inMap = (a, b) => a >= C0 && b >= C0 && a < C0 + N && b < C0 + N;
const chunkChar = (rows, a, b) => (inMap(a, b) ? rows[b - C0][a - C0] : null);
// the chunk's region id (the map's title: the region where the player stands), its name in a language
export function regionAt(a, b) { const c = chunkChar(BIGMAP.regions.rows, a, b); return c == null ? 0 : ALPHABET.indexOf(c); }
export function regionName(id, lang = "en") { const r = BIGMAP.regions.names[String(id)] || BIGMAP.regions.names["0"]; return r[lang] || r.en; }
// the chunk's light cut: the height under which the chunk counts as under ground (-32: none)
export function lightCut(a, b) { const c = chunkChar(BIGMAP.regions.cuts, a, b); return c == null ? -32 : ALPHABET.indexOf(c) - 32; }
// a text of the desktop's own (en, pt, es), its {0} filled
export function word(key, lang = "en", ...args) {
  const t = BIGMAP.words[lang]?.[key] ?? BIGMAP.words.en[key] ?? key;
  return args.reduce((s, v, i) => s.replaceAll(`{${i}}`, v), t);
}

const defaultStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

// The discovered chunks, as the desktop's map file keeps them: one set for this browser (the desktop's is one file for
// the install, shared by its characters), each chunk found or "fully" found (caves too). Never sent anywhere.
export class Discovery {
  constructor(storage = defaultStorage(), key = "og.bigmap.found") {
    this.storage = storage; this.key = key;
    let v = null;
    try { v = JSON.parse(storage?.getItem(key) || "null"); } catch { v = null; }
    this.found = new Map(Object.entries(v?.c || {}).map(([k, f]) => [k, !!f]));
    this.version = 0;   // (bumped on every change: the drawing's cache key)
  }
  has(a, b) { return this.found.has(chunkKey(a, b)); }
  fully(a, b) { return this.found.get(chunkKey(a, b)) === true; }
  // a chunk found (fully: its caves too); a found chunk only ever goes from not fully to fully. -> whether it changed
  discover(a, b, fully = false) {
    if (!inMap(a, b)) return false;
    const k = chunkKey(a, b), was = this.found.get(k);
    if (was === true || (was === false && !fully)) return false;
    this.found.set(k, !!fully);
    this.version++;
    try { this.storage?.setItem(this.key, JSON.stringify({ c: Object.fromEntries([...this.found].map(([k2, f]) => [k2, f ? 1 : 0])) })); } catch { /* full or blocked */ }
    return true;
  }
}

// When the desktop discovers a chunk, from the player's moves (fed each frame): walking into another chunk discovers it
// (fully when the player stands under its light cut); an arrival (the login, a teleport, a respawn: a jump) is no walk
// into it; the game's level cut changing while the player stands under the chunk's light cut discovers it fully, an
// arrival's too (the desktop, teleported onto open ground at the Caravan: that chunk found at once; onto a chunk with no
// light cut: nothing).
export const JUMP_CELLS = 4;
export class DiscoveryTracker {
  constructor(discovery) { this.d = discovery; this.last = null; this.pos = null; this.cut = undefined; }
  arrived() { this.last = null; }
  step(pos, cut) {
    if (!pos) return;
    const [a, b] = chunkOfCell(pos.x, pos.z), jump = !this.pos || Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z) > JUMP_CELLS;
    this.pos = { x: pos.x, z: pos.z };
    const under = pos.y < lightCut(a, b);
    if (this.last == null || jump) this.last = [a, b];
    else if (this.last[0] !== a || this.last[1] !== b) { this.last = [a, b]; this.d.discover(a, b, under); }
    if (cut !== this.cut) { this.cut = cut; if (under) this.d.discover(a, b, true); }
  }
}

// The level the map shows while it follows the player: under open sky the player's height + 19 (and every layer is
// drawn: the surface), under a roof or in a cave the level cut + 1 (the cut: the player's height + 17, rounded).
export function followLevel(y, covered) {
  return covered ? { level: Math.round(y + 17) + 1, top: false } : { level: Math.round(y + 19), top: true };
}
export const clampLevel = (l) => Math.max(0, Math.min(LEVELS, l));
// a level -> the map site's tile floor: the surface ("s") for the open-sky view, else the floor a body stands on at that
// level (level - 19), as the nearest slice the site has at or above it (the minimap's rule); none: the surface
export function sliceFor(level, top, floors) {
  if (top || !floors) return "s";
  const f = level - 19;
  const up = floors.filter((k) => k !== "s").map(Number).filter((k) => k >= f).sort((p, q) => p - q);
  return up.length ? String(up[0]) : "s";
}
// whether a found chunk draws at a floor: a fully found one always; one found from the surface only above its light cut
// (no light cut, or one over 15: everything)
export function drawsAt(discovery, a, b, slice) {
  if (!discovery.has(a, b)) return false;
  if (slice === "s" || discovery.fully(a, b)) return true;
  const cut = lightCut(a, b);
  return cut === -32 || cut > 15 || Number(slice) >= cut;
}

// The view: the centre (cells), the zoom, the turn (degrees: the game camera's yaw, 0 north up), the window's size ->
// screen <-> cell. North (+z) is up at yaw 0.
export function toScreen(v, x, z) {
  const s = cellPx(v.h, v.zoom), r = ((v.yaw || 0) * Math.PI) / 180, dx = x - v.cx, dz = z - v.cz;
  const ex = dx * Math.cos(r) - dz * Math.sin(r), ez = dx * Math.sin(r) + dz * Math.cos(r);
  return [v.w / 2 + ex * s, v.h / 2 - ez * s];
}
export function toCell(v, sx, sy) {
  const s = cellPx(v.h, v.zoom), r = ((v.yaw || 0) * Math.PI) / 180, ex = (sx - v.w / 2) / s, ez = -(sy - v.h / 2) / s;
  return [v.cx + ex * Math.cos(r) + ez * Math.sin(r), v.cz - ex * Math.sin(r) + ez * Math.cos(r)];
}
// the centre kept over the map (a pan past its edge stops there)
export function clampCentre(x, z) {
  const lo = C0 * CHUNK - 8, hi = (C0 + N) * CHUNK - 9;
  return [Math.max(lo, Math.min(hi, x)), Math.max(lo, Math.min(hi, z))];
}

// ---- the notes: the character's map notes (ui/talk.js keeps them per character in this browser, the NPCs' ones too):
// {id: {title, text, pos: [x, y, z], symbol, tracked}}. The player's own: one per cell ("c<x>,<y>,<z>"); a quest's track
// ("q<id>") is not edited from the map.
export const noteId = (pos) => `c${pos.map((v) => Math.round(v)).join(",")}`;
export const isQuestNote = (id) => String(id).startsWith("q");
export const noteLabel = (n) => n.title || n.text || "";
// a note added or replaced at its cell (the desktop: the same cell's note keeps its title and takes the new text, symbol
// and track); -> the id
export function putNote(mem, { pos, title = "", text = "", symbol = 0, tracked = true }) {
  const id = noteId(pos), was = mem.notes.get(id);
  const n = was ? { ...was, text, symbol, tracked } : { title, text, pos: pos.map((v) => Math.round(v)), symbol, tracked };
  mem.addNote(id, n);
  return id;
}

// ---- the long walk a click on the map starts (the desktop's map click walks all the way, a short route at a time):
// each stretch is the page's own route to the destination when its cell is loaded, else to the cell nearest it that
// can be reached around the player (the map loads as the player walks). A stretch that gets nearer is taken at once;
// else a way round: every direction is routed and the end with the fewest steps plus the straight line left wins (the
// desktop's own way round), away from where the walk already went and never more than 4 cells farther than now. It ends on arrival, when six stretches in a row get
// no nearer, or when the player's own move takes the walk over (a key, a click, a finger: another route on the follower).
export const ARRIVE_CELLS = 0.6;
export const NEXT_TO_CELLS = 3.5;
export const STRETCH_CELLS = 24;       // the farthest a stretch aims past the map loaded (two chunks of the 5 x 5)
export const MAX_STRETCHES = 400;
export const MAX_FAILS = 6;            // stretches in a row that get no nearer
export const TRAIL_CELLS = 4;          // a way round never ends this near where a stretch already ended
export class MapWalk {
  // routeTo(from, {x, y, z}) -> {path, x, y, z} | null (the page's click route); follower: world/path.js's PathFollower;
  // corners(path) -> points; me() -> the player's drawn position; loaded(x, z) -> whether the map has that cell's chunk;
  // standY(x, z, nearY) -> a height one stands at in that cell (or null)
  constructor({ routeTo, follower, corners, me, loaded, standY }) {
    Object.assign(this, { routeTo, follower, corners, me, loaded, standY });
    this.goal = null; this.stage = null; this.n = 0; this.best = Infinity; this.fails = 0; this.trail = [];
    const prev = follower.onEnd;
    follower.onEnd = (why) => { prev?.(why); this._ended(why); };
  }
  get active() { return this.goal != null; }
  go(t) { this.goal = { x: t.x, y: t.y, z: t.z }; this.n = 0; this.best = Infinity; this.fails = 0; this.stage = null; this.trail = []; return this._next(); }
  stop() { const was = this.goal; this.goal = null; this.stage = null; if (was && this.follower.active && this.follower.goal === this._sg) this.follower.stop("map"); }
  // each frame: another route took the follower (the player's own click or key) -> the walk ends
  tick() {
    if (!this.goal) return;
    if (this.follower.active && this._sg && this.follower.goal !== this._sg) { this.goal = null; this.stage = null; return; }
    if (!this.follower.active) this._next();
  }
  _ended(why) {
    if (!this.goal || this.follower.goal !== this._sg) return;
    // arrived, blocked or refused: the next stretch on the next tick; anything else (keys, a finger, a teleport, the page
    // hidden ...): the walk is over
    if (why !== "arrived" && why !== "blocked" && why !== "refused") { this.goal = null; this.stage = null; }
  }
  _next() {
    const me = this.me(), g = this.goal;
    if (!me || !g) return false;
    const d = Math.hypot(g.x - me.x, g.z - me.z);
    if (d < ARRIVE_CELLS || (this.n > 0 && d < NEXT_TO_CELLS && d >= this.best - 0.25)) { this.goal = null; return false; }
    if (this.n > 0 && d >= this.best - 0.25 && ++this.fails > MAX_FAILS) { this.goal = null; return false; }
    if (d < this.best - 0.25) { this.best = d; this.fails = 0; }
    if (++this.n > MAX_STRETCHES) { this.goal = null; return false; }
    this.trail.push({ x: me.x, z: me.z });
    const near = (x, z) => this.trail.some((p) => Math.hypot(p.x - x, p.z - z) < TRAIL_CELLS);
    const left = (r) => Math.hypot(g.x - r.x, g.z - r.z);
    let best = null;
    for (const t of this._aims(me, g, d)) {
      const r = this.routeTo(me, t);
      if (!r || !r.path.length) continue;
      if (left(r) < d - 2 && left(r) < this.best - 0.25) { best = r; break; }   // (nearer than ever: taken at once)
      if (near(r.x, r.z) || left(r) > d + 4) continue;   // (a way round goes sideways, never back)
      const score = r.path.length + left(r);
      if (!best || score < best.score) best = { ...r, score };
    }
    if (!best) { this.goal = null; return false; }
    this.follower.go(this.corners(best.path));
    this._sg = this.follower.goal;
    this.stage = { x: best.x, z: best.z };
    return true;
  }
  // where a stretch may aim: the destination itself when its chunk is loaded, else points toward it at most a stretch
  // away (straight, then turned 30, 60, 90, 120 and 150 degrees either way, nearer ones after)
  *_aims(me, g, d) {
    const y = (x, z) => this.standY(x, z, g.y ?? me.y) ?? me.y;
    if (this.loaded(g.x, g.z) && d <= STRETCH_CELLS * 2) yield { x: Math.round(g.x), z: Math.round(g.z), y: y(g.x, g.z) };
    const ux = (g.x - me.x) / (d || 1), uz = (g.z - me.z) / (d || 1);
    for (const len of [Math.min(d, STRETCH_CELLS), Math.min(d, STRETCH_CELLS / 2), Math.min(d, 6)]) {
      for (const deg of [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150]) {
        const r = (deg * Math.PI) / 180, vx = ux * Math.cos(r) - uz * Math.sin(r), vz = ux * Math.sin(r) + uz * Math.cos(r);
        const x = Math.round(me.x + vx * len), z = Math.round(me.z + vz * len);
        if (this.loaded(x, z)) yield { x, z, y: y(x, z) };
      }
    }
  }
}
