// The big map's rules (the desktop's Overworld map, M), without the DOM: which chunks the player has discovered and
// when one is, which level it shows and how that level picks the map site's floor tiles, its zoom, a cell under the
// pointer. ui/bigmap.js draws it.

import { BIGMAP } from "./bigmap.data.js";

export const CHUNK = 16;
export const C0 = BIGMAP.regions.c0;            // the map's chunks: C0 .. C0 + N - 1 on both axes
export const N = BIGMAP.regions.n;
export const LEVELS = 32;                       // a level is a layer index 0..32 (a cell's y + 16)
// The zoom: 0 the widest (a new map's), down to -2.5 the closest; the wheel moves it. At 0 a cell is H / 72 px (the
// desktop: 10 px at 720 high, 12.5 at 900), and the closest is about 4.8 times that.
export const ZOOM_MIN = -2.5, ZOOM_MAX = 0, ZOOM_STEP = 0.125;
export const cellPx = (h, zoom) => (h / 72) / (1 + 0.317 * zoom);
export const clampZoom = (z) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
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
// (fully when the player stands under its light cut); an arrival (the login, a teleport, a respawn: a jump) discovers
// nothing; the game's level cut changing while the player stands under the chunk's light cut discovers it fully.
export const JUMP_CELLS = 4;
export class DiscoveryTracker {
  constructor(discovery) { this.d = discovery; this.last = null; this.pos = null; this.cut = undefined; }
  arrived() { this.last = null; }
  step(pos, cut) {
    if (!pos) return;
    const [a, b] = chunkOfCell(pos.x, pos.z), jump = !this.pos || Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z) > JUMP_CELLS;
    this.pos = { x: pos.x, z: pos.z };
    const under = pos.y < lightCut(a, b);
    if (this.last == null || jump) { this.last = [a, b]; this.cut = cut; return; }
    if (this.last[0] !== a || this.last[1] !== b) { this.last = [a, b]; this.d.discover(a, b, under); }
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
