// The big map (the desktop's Overworld map): the top bar's Overworld button and M open and close it, Escape closes it.
// As the desktop's, it fills the window: the map's cells as coloured cubes (world/map2.js, drawn by view/map2gl.js; the
// camera turns with the game's and tilts with the zoom; right-drag turns it, two fingers twist it) of the chunks this
// browser has discovered, black elsewhere (an assets site without the cells, or no WebGL: the map site's flat tiles); the region's name over it, the compass, the level ("Level:" and its bar; Ctrl or Shift and
// the wheel step it), the cell under the pointer ("World Position:"), the player's arrow turned to where they face, the
// creatures around as the minimap shows them, and the character's map notes (each symbol with its title). The wheel
// zooms, a drag pans (Ctrl and the arrows too; Space centres it again), a click walks there (world/bigmap.js's long
// walk), a right click on a discovered chunk adds a note (a click on one of the player's own edits it). The "Tracked
// Notations" side lists the tracked notes and the quests' tracks; a row pans the map to it. A finger: a drag pans, two
// pinch, a tap walks, a long press adds a note. Rules: world/bigmap.js.

import * as B from "../world/bigmap.js";
import { BIGMAP } from "../world/bigmap.data.js";
import * as M from "../world/map2.js";
import { portraitRect } from "./portrait.js";
import { tileOf } from "./hud.js";
import { layerNear } from "../world/path.js";
import { chunkOf, chunkKey } from "../vendor/cdata.js";
import { Grid } from "../world/grid.js";
import { keys as hotkeys } from "../world/hotkeys.js";

const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const DOT = { player: "#6ab0ff", npc: "#7ee07e", monster: "#ff5a4a", boss: "#ff9a2a", summon: "#c9a0ff", mount: "#bbbbbb" };
const LONG_PRESS_MS = 550;
const DRAG_PX = 4;
const LABEL_MAX = 14;   // a note's label past this many letters ends in "..." until the pointer is over it
const OPTS_KEY = "og.bigmap.opts";
const TWIST_DEG = 8, PINCH_PART = 0.06;   // two fingers: a twist under this many degrees or a spread change under this share does nothing yet
// the desktop's own texts for the two settings the cube map adds
const WORDS2 = { en: { sync: "Sync Rotation:", scale: "Map Icon Scale: {0}" }, pt: { sync: "Sincronizar Rotação:", scale: "Escala de Ícone do Mapa: {0}" },
  es: { sync: "Sincronizar Giro:", scale: "Escala de Íconos: {0}" },
  zh: { sync: "同步旋转：", scale: "地图图标缩放：{0}" } };
const sheet = (url) => { const i = new Image(); i.src = url; return i; };
const ATLAS_W = Math.max(...BIGMAP.symbols.rects.map((r) => r[0] + r[2]));
// a symbol's picture at 2x as a DOM element (the list's rows, the New Notation window's grid)
function symIcon(i) {
  const r = BIGMAP.symbols.rects[i] || BIGMAP.symbols.rects[0], icon = el("span", "bigmap-sym");
  Object.assign(icon.style, { width: `${r[2] * 2}px`, height: `${r[3] * 2}px`, backgroundImage: `url("${BIGMAP.symbols.atlas}")`,
    backgroundPosition: `${-r[0] * 2}px ${-r[1] * 2}px`, backgroundSize: `${ATLAS_W * 2}px auto` });
  return icon;
}

export class BigMap {
  // root: the game's element; ui: loadUi()'s; hud: ui/hud.js (its tiles and their floors); talk: ui/talk.js (the
  // character's notes); walk: {routeTo, follower, corners, grid, cellAt} (the page's click route, its follower, the map's
  // grid and the cells the routes plan on: world/bigmap.js's MapWalk); toast(text): the central message; lang;
  // map2: view/map2gl.js's renderer (or null: the flat map; it may come later, see setMap2); cam: {S: the game view's
  // state (its yaw), desk(): ui/deskcam.js (the right-drag's turn)}
  constructor(root, ui, { hud, talk, walk, toast = () => {}, lang = "en", storage, discovery, map2 = null, cam = null } = {}) {
    this.root = root; this.ui = ui; this.hud = hud; this.talk = talk; this.toast = toast; this.lang = lang;
    this.map2 = map2; this.cam = cam;
    this.iconSheet = ui?.icons && ui.dir ? Object.assign(new Image(), { crossOrigin: "anonymous", src: new URL("icons.png", ui.dir).href }) : null;
    this.disc = discovery || new B.Discovery(storage);
    this.tracker = new B.DiscoveryTracker(this.disc);
    this.walk = walk ? new B.MapWalk({ routeTo: walk.routeTo, follower: walk.follower, corners: walk.corners, me: () => this.me,
      loaded: (x, z) => { const [a, b] = chunkOf(Math.round(x), Math.round(z)); return !!walk.grid.chunks.get(chunkKey(a, b))?.c; },
      standY: (x, z, y) => { const l = layerNear(walk.cellAt(Math.round(x), Math.round(z)), y); return l && !l.bad ? l.stand : null; },
      plan: (from, to) => this._plan(walk.grid, from, to) }) : null;
    this.symbols = sheet(BIGMAP.symbols.atlas);
    this.arrow = sheet(BIGMAP.me.atlas);
    this.open = false;
    this.zoom = 0; this.cx = 0; this.cz = 0; this.pan = null;   // (pan: the centre while the player has moved it)
    this.level = 20; this.top = true; this.manualLevel = false;
    this.yaw = 0; this.face = 0;
    this.me = null; this.others = [];
    this.hover = null; this.hoverNote = null; this.blink = null;
    this.lastClick = 0;
    let o = null;
    try { o = JSON.parse(globalThis.localStorage?.getItem(OPTS_KEY) || "null"); } catch { o = null; }
    this.opts = { tracks: o?.tracks !== false, quests: o?.quests !== false, lockNorth: !!o?.lockNorth, sync: !!o?.sync, iconScale: Math.max(1, Math.min(6, Math.round(o?.iconScale) || 2)) };
    const w = (k, ...a) => B.word(k, lang, ...a);
    this.w = w;

    // ---- the sheet
    this.canvas = el("canvas", "bigmap-canvas");
    this.title = el("div", "bigmap-title og-outline");
    this.compass = ["UINorth", "UIEast", "UISouth", "UIWest"].map((k) => el("div", "bigmap-dir og-outline", w(k)));
    this.levelText = el("div", "bigmap-level-text og-outline");
    this.levelBar = Object.assign(document.createElement("input"), { type: "range", min: "0", max: String(B.LEVELS), step: "1", className: "bigmap-level-bar" });
    this.levelBar.setAttribute("aria-label", w("MapLevel", "").replace(/\s+$/, ""));
    this.levelBar.oninput = () => this.setLevel(+this.levelBar.value, true);
    this.posText = el("div", "bigmap-pos og-outline");
    const btn = (cls, label, onclick) => { const b = el("button", `bigmap-btn ${cls}`); b.type = "button"; b.title = label; b.setAttribute("aria-label", label); b.onclick = onclick; return b; };
    this.closeBtn = btn("bigmap-close og-x", w("UICloseBigMap"), () => this.show(false));
    this.optsBtn = btn("bigmap-opts-btn", w("UILockNorth").replace(/:$/, ""), () => { this.optsPanel.hidden = !this.optsPanel.hidden; });
    this.optsBtn.textContent = "≡";
    // the settings' list: the north lock, and the map's own help
    this.northBox = Object.assign(document.createElement("input"), { type: "checkbox", checked: this.opts.lockNorth });
    this.northBox.onchange = () => { this.opts.lockNorth = this.northBox.checked; this._saveOpts(); };
    // (as the desktop's: "Sync Rotation" keeps the map's turn for the game when the map closes; the icons' size 1..6)
    const w2 = WORDS2[lang] || WORDS2.en;
    this.syncBox = Object.assign(document.createElement("input"), { type: "checkbox", checked: this.opts.sync });
    this.syncBox.onchange = () => { this.opts.sync = this.syncBox.checked; this._saveOpts(); };
    this.scaleText = el("span", "bigmap-scale-text");
    const scaleBtn = (d, t) => { const b = el("button", "bigmap-scale-btn og-btn og-btn-small og-outline", t); b.type = "button"; b.onclick = () => this.setIconScale(this.opts.iconScale + d); return b; };
    this.setIconScale = (n) => { this.opts.iconScale = Math.max(1, Math.min(6, n)); this.scaleText.textContent = w2.scale.replace("{0}", this.opts.iconScale); this._saveOpts(); this.dirty = true; };
    this.scaleText.textContent = w2.scale.replace("{0}", this.opts.iconScale);
    this.optsPanel = el("div", "bigmap-opts og-panel", el("label", "bigmap-opt", el("span", "", w("UILockNorth")), this.northBox),
      el("label", "bigmap-opt bigmap-opt-sync", el("span", "", w2.sync), this.syncBox),
      el("div", "bigmap-opt bigmap-opt-scale", this.scaleText, scaleBtn(-1, "-"), scaleBtn(1, "+")),
      el("div", "bigmap-info", w("UIMapInfo")));
    this.optsPanel.hidden = true;
    // the tracked notes' side
    const toggle = (key, label) => {
      const box = Object.assign(document.createElement("input"), { type: "checkbox", checked: this.opts[key] });
      box.onchange = () => { this.opts[key] = box.checked; this._saveOpts(); this._list(); this.hud?.setNotesShown?.(this.opts.tracks); this.dirty = true; };
      return el("label", "bigmap-toggle og-tab", el("span", "", label), box);
    };
    this.listEl = el("div", "bigmap-list og-well");
    this.side = el("div", "bigmap-side",
      el("div", "bigmap-side-head og-window-head og-outline", el("span", "og-icon"), el("span", "", w("UITrackedNotations"))),
      el("div", "bigmap-toggles", toggle("quests", w("UIShowQuests")), toggle("tracks", w("UIShowTracks"))),
      this.listEl, el("div", "bigmap-hint og-outline", w("UIRightClickToNewNotation")));
    this.notePanel = this._noteWindow();
    this.sheetEl = el("div", "bigmap", this.canvas, el("div", "bigmap-bar", this.closeBtn, this.optsBtn), this.optsPanel, this.title,
      ...this.compass, el("div", "bigmap-level", this.levelText, this.levelBar), this.posText, this.side, this.notePanel);
    this.sheetEl.hidden = true;
    this.sheetEl.setAttribute("role", "dialog");
    this.sheetEl.setAttribute("aria-label", w("UIOverworld"));
    root.append(this.sheetEl);

    // ---- the top bar's Overworld button (its icon: ui/menu.js; a phone: the menu's list)
    this.button = el("button", "bigmap-button og-btn og-btn-small og-outline", w("UIOverworld"));
    this.button.type = "button";
    this.button.title = `${w("UIOverworld")} (M)`;
    this.button.onclick = () => this.show(!this.open);
    (root.querySelector?.(".toolbar") || root).append(this.button);
    this.hud?.setNotesShown?.(this.opts.tracks);

    // ---- the keys: M and Escape; while open the window hotkeys wait (the desktop skips them), Ctrl and the arrows pan,
    // Space centres the map; the walk keys alone still walk
    this.keys = new Set();
    addEventListener("keydown", (ev) => this._key(ev), true);
    addEventListener("keyup", (ev) => this.keys.delete(ev.key.toLowerCase()), true);
    addEventListener("blur", () => this.keys.clear());
    this._pointer();
    addEventListener("resize", () => { this.dirty = true; });
  }

  // the whole route of a click, planned on a grid of its own (the chunks from the player to the click and two more round
  // them; the view's grid and its streaming are left alone): world/bigmap.js planRoute
  async _plan(grid, from, to) {
    if (!this.planGrid) this.planGrid = new Grid(grid.base).init();
    const g = await this.planGrid, [a0, b0] = chunkOf(Math.round(Math.min(from.x, to.x)), Math.round(Math.min(from.z, to.z)));
    const [a1, b1] = chunkOf(Math.round(Math.max(from.x, to.x)), Math.round(Math.max(from.z, to.z)));
    const loads = [];
    for (let a = a0 - 2; a <= a1 + 2; a++) for (let b = b0 - 2; b <= b1 + 2; b++) if (g.cSet.has(chunkKey(a, b))) loads.push(g.load(a, b));
    await Promise.all(loads);
    g.prune((from.x + to.x) / 2, (from.z + to.z) / 2, Math.max(a1 - a0, b1 - b0) / 2 + 4);   // (what an older plan loaded farther off)
    return B.planRoute((x, z) => g.cellAt(x, z), from, to);
  }

  _saveOpts() { try { globalThis.localStorage?.setItem(OPTS_KEY, JSON.stringify(this.opts)); } catch { /* no storage */ } }

  show(on) {
    if (this.open === !!on) return;
    this.open = !!on;
    this.sheetEl.hidden = !on;
    this.button.classList.toggle("on", this.open);
    this.root.classList?.toggle("bigmap-open", this.open);
    this.optsPanel.hidden = true;
    if (!on) {
      this._closeNote(false); this.hover = null;
      // (without "Sync Rotation" the game's camera gets back the turn it had when the map opened)
      if (!this.opts.sync && this.yaw0 != null && this.cam?.S) { this.cam.S.yaw = this.yaw0; const d = this.cam.desk?.(); if (d) d.vel = 0; }
      this.yaw0 = null;
      return;
    }
    this.yaw0 = this.cam?.S?.yaw ?? null;
    this.pan = null;
    this.manualLevel = false;
    if (this.me) this._follow(true);
    this._region();
    this._list();
    this.dirty = true;
    this.sheetEl.classList.remove("fade"); void this.sheetEl.offsetWidth; this.sheetEl.classList.add("fade");   // (in from black, as the desktop's)
  }

  // a map note added by an NPC, a sign or a quest's track: its chunk is discovered (fully), the list refreshed
  onNote(n) {
    const p = n?.pos;
    if (Array.isArray(p)) { const [a, b] = B.chunkOfCell(p[0], p[2]); this.disc.discover(a, b, true); }
    this._list();
    this.dirty = true;
  }
  notes() {
    const all = this.talk?.notes?.() || [];
    return all.filter((n) => Array.isArray(n.pos));
  }

  // each frame: the player's place (discovery), the yaw of the game's camera, the creatures around; drawn while open
  tick(me, { cut, others = [], yaw = 0, covered = false, dir = null } = {}) {
    if (!me) return;
    const moved = this.me && Math.hypot(me.x - this.me.x, me.z - this.me.z) > 0.02;
    if (moved && Math.hypot(me.x - this.me.x, me.z - this.me.z) < B.JUMP_CELLS) this.face = Math.atan2(me.x - this.me.x, me.z - this.me.z);
    else if (dir && (dir[0] || dir[1])) this.face = Math.atan2(dir[0], dir[1]);
    this.me = { x: me.x, y: me.y, z: me.z };
    this.covered = covered;
    const v0 = this.disc.version;
    this.tracker.step(me, cut);
    if (this.disc.version !== v0) this.dirty = true;
    this.walk?.tick();
    if (!this.open) return;
    this.others = others;
    this.yaw = this.opts.lockNorth ? 0 : yaw;
    if (moved) { this.pan = null; this._follow(false); }
    if (!this.pan) { this.cx = this.me.x; this.cz = this.me.z; }
    this._panKeys();
    this._draw();
  }

  // the level while the map follows the player (unless chosen by hand since the player last moved)
  _follow(force) {
    if (this.manualLevel && !force) return;
    const f = B.followLevel(this.me.y, this.covered);
    this.level = B.clampLevel(f.level); this.top = f.top; this.manualLevel = false;
    this._levelUi();
  }
  setLevel(l, byHand = false) {
    this.level = B.clampLevel(l);
    if (byHand) { this.top = false; this.manualLevel = true; }
    this._levelUi();
    this.dirty = true;
  }
  _levelUi() {
    this.levelText.textContent = this.w("MapLevel", this.level);
    if (+this.levelBar.value !== this.level) this.levelBar.value = String(this.level);
  }
  _region() {
    const [a, b] = this.me ? B.chunkOfCell(this.me.x, this.me.z) : [0, 0];
    this.title.textContent = B.regionName(B.regionAt(a, b), this.lang);
  }
  // the cube map is on (its renderer ready): else the flat tiles, seen straight down
  get cubes() { return !!this.map2?.ready; }
  setMap2(r) { this.map2 = r; this.dirty = true; }
  // the view (world/map2.js's): the cubes' camera looks at a point over the player and tilts with the zoom
  view() {
    const r = this.canvas.getBoundingClientRect(), w = r.width || innerWidth, h = r.height || innerHeight, cubes = this.cubes;
    return { w, h, cx: this.cx, cz: this.cz, cy: cubes ? (this.me?.y ?? 0) + M.EYE_Y : 0, zoom: this.zoom, yaw: this.yaw, left: r.left, top: r.top,
      cell: cubes ? M.cellPx(h, this.zoom) : B.cellPx(h, this.zoom), pitch: cubes ? M.pitchOf(this.zoom) : 90 };
  }
  // the height of the level's plane (the pointer's cell lies on it)
  planeY() { return this.top ? this.level - 20 : this.level - 19; }
  // a chunk on the cube map: 0 not drawn (not found), 1 the cells above its light cut, 2 every cell
  _state(a, b) {
    if (!B.inMap(a, b) || !this.disc.has(a, b)) return 0;
    if (this.me) {   // (the far corner's rule: world/map2.js)
      const [pa, pb] = B.chunkOfCell(this.me.x, this.me.z);
      if (!M.drawnFrom(pa, pb, this.map2?.store.chunk(a, b)?.region ?? B.regionAt(a, b))) return 0;
    }
    return M.showsAll(this.disc.fully(a, b), this._cut(a, b)) ? 2 : 1;
  }
  _cut(a, b) { const ch = this.map2?.store.chunk(a, b); return ch ? ch.cut : B.lightCut(a, b); }
  // a creature or a note at a place on the cube map: its chunk found, and the level's test (world/map2.js); a creature
  // at or under the light cut of a chunk found from the surface only stays hidden
  _shows(x, y, z, creature = false) {
    const [a, b] = B.chunkOfCell(x, z);
    if (!this.disc.has(a, b)) return false;
    if (!this.cubes) return true;
    const c = this._cut(a, b);
    return M.showsAt(c, y, this.level) && !(creature && !this.disc.fully(a, b) && M.underCut(c, y));
  }
  slice() { return B.sliceFor(this.level, this.top, this.hud?.floors); }

  // ---- drawing
  _draw() {
    const c = this.canvas, dpr = Math.min(2, globalThis.devicePixelRatio || 1), v = this.view();
    const W = Math.round(v.w * dpr), H = Math.round(v.h * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#160d0d"; g.fillRect(0, 0, v.w, v.h);
    const s = v.cell, rot = (-v.yaw * Math.PI) / 180, slice = this.slice(), hud = this.hud, cubes = this.cubes;
    if (cubes) {
      const whole = this.map2.draw({ ...v, w: W, h: H, cell: v.cell * dpr }, { level: this.level, all: this.top, state: (a, b) => this._state(a, b),
        band: this.me ? M.highlightBand(this.me.y) : null, key: `big|${this.disc.version}` });
      g.drawImage(this.map2.canvas, 0, 0, v.w, v.h);
      if (!whole) this.dirty = true;
      this.cubesWhole = whole;
    }
    // the chunks in view (a circle round the centre: any turn)
    const reach = Math.hypot(v.w, v.h) / 2 / s + B.CHUNK, [ca, cb] = B.chunkOfCell(v.cx, v.cz), rc = Math.ceil(reach / B.CHUNK);
    g.save();
    g.translate(v.w / 2, v.h / 2); g.rotate(rot); g.scale(s, s); g.translate(-v.cx, v.cz);   // (pixel space: x right, -z down)
    if (!cubes && hud?.version && hud.floors) {
      for (let b = cb - rc; b <= cb + rc; b++) for (let a = ca - rc; a <= ca + rc; a++) {
        if (!B.inMap(a, b) || !B.drawsAt(this.disc, a, b, slice)) continue;
        const x0 = a * B.CHUNK - 8, z1 = b * B.CHUNK + 7, py0 = -z1;   // the chunk's pixels: x0 .. x0 + 15, py0 .. py0 + 15
        const t = tileOf(x0, z1), tile = hud._tile(slice, t.tx, t.ty);
        // (chunks start 8 cells off the tiles' 256-cell grid: one may straddle two or four tiles)
        const rx = Math.min(B.CHUNK, 256 - t.ix), ry = Math.min(B.CHUNK, 256 - t.iy);
        if (tile) g.drawImage(tile, t.ix, t.iy, rx, ry, x0 - 0.5, py0 - 0.5, rx, ry);
        if (rx < B.CHUNK) { const t2 = hud._tile(slice, t.tx + 1, t.ty); if (t2) g.drawImage(t2, 0, t.iy, B.CHUNK - rx, ry, x0 + rx - 0.5, py0 - 0.5, B.CHUNK - rx, ry); }
        if (ry < B.CHUNK) { const t3 = hud._tile(slice, t.tx, t.ty + 1); if (t3) g.drawImage(t3, t.ix, 0, rx, B.CHUNK - ry, x0 - 0.5, py0 + ry - 0.5, rx, B.CHUNK - ry); }
        if (rx < B.CHUNK && ry < B.CHUNK) { const t4 = hud._tile(slice, t.tx + 1, t.ty + 1); if (t4) g.drawImage(t4, 0, 0, B.CHUNK - rx, B.CHUNK - ry, x0 + rx - 0.5, py0 + ry - 0.5, B.CHUNK - rx, B.CHUNK - ry); }
      }
    }
    // the cell under the pointer (the desktop's cube over it)
    if (this.hover && !this.dragging && !cubes) {
      g.lineWidth = 2 / s; g.strokeStyle = "rgba(255,255,255,0.9)";
      g.strokeRect(this.hover.x - 0.5, -this.hover.z - 0.5, 1, 1);
    }
    g.restore();
    if (this.hover && !this.dragging && cubes) {   // (the cell's square on the level's plane, as the camera sees it)
      const { x: hx, z: hz } = this.hover, py = this.planeY();
      g.lineWidth = 2; g.strokeStyle = "rgba(255,255,255,0.9)"; g.beginPath();
      [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(([ox, oz], i) => { const [x, y] = M.project(v, hx + ox, py, hz + oz); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      g.closePath(); g.stroke();
    }
    const found = (x, z) => { const [a, b] = B.chunkOfCell(x, z); return this.disc.has(a, b); };
    // the creatures around (the minimap's), on found chunks only: on the cube map each one's own small picture (the
    // desktop's map icons, never hidden behind a cube), at the level's test; on the flat map a dot
    const ic = this.ui?.icons, k = this.opts.iconScale;
    for (const e of this.others) {
      if (!e?.pos || !this._shows(e.pos.x, e.pos.y, e.pos.z, true)) continue;
      const [x, y] = M.project(v, e.pos.x, e.pos.y, e.pos.z);
      const r = cubes && this.iconSheet?.complete && this.iconSheet.naturalWidth ? portraitRect(ic, e) : null;
      if (r) { g.drawImage(this.iconSheet, r[0], r[1], r[2], r[3], Math.round(x - (r[2] * k) / 2), Math.round(y - (r[3] * k) / 2), r[2] * k, r[3] * k); continue; }
      g.fillStyle = "#000"; g.fillRect(Math.round(x) - 4, Math.round(y) - 4, 8, 8);
      g.fillStyle = DOT[e.kind] || DOT.monster; g.fillRect(Math.round(x) - 3, Math.round(y) - 3, 6, 6);
    }
    // the notes: each one's symbol at 2x and its label under it (cut short until the pointer is over it)
    g.font = '16px "Opengea Long", sans-serif'; g.textAlign = "center"; g.textBaseline = "top";
    this.shownNotes = [];
    const now = performance.now();
    for (const n of this.notes()) {
      if (B.isQuestNote(n.id) ? !this.opts.quests : false) continue;
      if (!this._shows(n.pos[0], n.pos[1], n.pos[2])) continue;
      const [x, y] = M.project(v, n.pos[0], n.pos[1], n.pos[2]);
      if (x < -40 || y < -40 || x > v.w + 40 || y > v.h + 40) continue;
      if (this.blink?.id === n.id && now < this.blink.until && Math.floor((now - this.blink.at) / 250) % 2) continue;
      const r = BIGMAP.symbols.rects[n.symbol] || BIGMAP.symbols.rects[0], sw = r[2] * 2, sh = r[3] * 2;
      g.drawImage(this.symbols, r[0], r[1], r[2], r[3], Math.round(x - sw / 2), Math.round(y - sh / 2), sw, sh);
      this.shownNotes.push({ id: n.id, x, y, r: Math.max(sw, sh) / 2 + 2, n });
      let label = B.noteLabel(n);
      if (label && this.hoverNote !== n.id && label.length > LABEL_MAX) label = `${label.slice(0, LABEL_MAX - 3)}...`;
      if (label) {
        g.lineWidth = 4; g.strokeStyle = "#000"; g.strokeText(label, Math.round(x), Math.round(y + sh / 2 + 1));
        g.fillStyle = "#fff"; g.fillText(label, Math.round(x), Math.round(y + sh / 2 + 1));
      }
    }
    // the player: the arrow, turned to where they face (on a found chunk only, as the desktop's)
    if (this.me && found(this.me.x, this.me.z)) {
      // (the desktop's arrow is one step larger than the creatures' pictures: 3 screen pixels a sprite pixel at the icons' 2)
      const ak = cubes ? this.opts.iconScale + 1 : 2;
      const [x, y] = M.project(v, this.me.x, this.me.y, this.me.z), r = BIGMAP.me.rects[1], sw = r[2] * ak, sh = r[3] * ak;
      g.save(); g.translate(Math.round(x), Math.round(y)); g.rotate(this.face + rot);
      g.drawImage(this.arrow, r[0], r[1], r[2], r[3], -sw / 2, -sh / 2, sw, sh);
      g.restore();
    }
    // the compass's four words, around the map, upright as the map turns
    // (north, east, south, west: the pixel space's (0,-1), (1,0), (0,1), (-1,0) turned with the map; the desktop's words
    // stand about 370 px and 350 px from the centre at 1600 x 900)
    const rx = Math.min(370, v.w / 2 - 80), ry = Math.min(352, v.h / 2 - 50), cs = Math.cos(rot), sn = Math.sin(rot);
    [[sn, -cs], [cs, sn], [-sn, cs], [-cs, -sn]].forEach(([dx, dy], i) => {
      const d = this.compass[i];
      d.style.left = `${Math.round(v.w / 2 + dx * rx)}px`; d.style.top = `${Math.round(v.h / 2 + dy * ry)}px`;
    });
    this.dirty = false;
  }

  // ---- the pointer: the wheel zooms (Ctrl or Shift: the level), a drag pans, a click walks, a right click adds a note
  _pointer() {
    const c = this.canvas;
    const cellAt = (ev) => { const v = this.view(); const [x, z] = M.unproject(v, ev.clientX - v.left, ev.clientY - v.top, this.planeY()); return { x: Math.round(x), z: Math.round(z) }; };
    const setZoom = (px) => { this.zoom = B.clampZoom(this.cubes ? M.zoomFor(100, px) : (1 - 100 / 72 / px) / 0.792); };
    const pxAt = (zoom) => (this.cubes ? M.cellPx(100, zoom) : B.cellPx(100, zoom));
    c.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const dy = ev.deltaY || ev.deltaX;   // (Shift and the wheel: a browser may turn it sideways)
      if (!dy) return;
      const n = Math.sign(dy) * Math.max(1, Math.round(Math.abs(dy) / 100));
      if (ev.ctrlKey || ev.shiftKey) { this.setLevel(this.level - n, true); return; }
      this.zoom = B.clampZoom(this.zoom - n * B.ZOOM_STEP);   // (the wheel toward the player: closer)
      this.dirty = true;
    }, { passive: false });
    const pts = new Map();
    let down = null, pinch = null, press = null;
    c.addEventListener("pointerdown", (ev) => {
      c.setPointerCapture?.(ev.pointerId);
      pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pts.size === 2) {
        const [p, q] = [...pts.values()];
        pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), zoom: this.zoom, a: Math.atan2(q.y - p.y, q.x - p.x), yaw: this.cam?.S?.yaw ?? 0, turning: false, zooming: false };
        down = null; clearTimeout(press); return;
      }
      // the right button held and moved turns the map with the game's camera (a still right click: a new note)
      if (ev.button === 2 && ev.pointerType === "mouse" && this.cubes && !this.opts.lockNorth) this.cam?.desk?.()?.pointerDown(ev.clientX, ev.clientY);
      if (ev.button !== 0 && ev.pointerType === "mouse") { down = null; return; }
      down = { x: ev.clientX, y: ev.clientY, cx: this.cx, cz: this.cz, moved: false, touch: ev.pointerType !== "mouse" };
      if (down.touch) { clearTimeout(press); const e0 = { clientX: ev.clientX, clientY: ev.clientY }; press = setTimeout(() => { if (down && !down.moved) { down.long = true; this._noteAt(cellAt(e0)); } }, LONG_PRESS_MS); }
    });
    c.addEventListener("pointermove", (ev) => {
      if (pts.has(ev.pointerId)) pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pinch && pts.size === 2) {
        const [p, q] = [...pts.values()], d = Math.hypot(p.x - q.x, p.y - q.y);
        // (a pinch apart zooms in: the zoom's level of a cell's size follows the fingers' spread; on the cube map the
        // tilt follows the zoom, and a twist turns the map with the game's camera, each past a small dead zone so one
        // does not wobble the other)
        const ratio = d / Math.max(1, pinch.d);
        if (!this.cubes || pinch.zooming || Math.abs(ratio - 1) > PINCH_PART) { pinch.zooming = true; setZoom(pxAt(pinch.zoom) * ratio); }
        if (this.cubes && this.cam?.S && !this.opts.lockNorth) {
          let turn = ((Math.atan2(q.y - p.y, q.x - p.x) - pinch.a) * 180) / Math.PI;
          turn = ((turn + 540) % 360) - 180;
          if (pinch.turning || Math.abs(turn) > TWIST_DEG) { pinch.turning = true; this.cam.S.yaw = (((pinch.yaw - turn) % 360) + 360) % 360; }
        }
        this.dirty = true; return;
      }
      if (ev.pointerType === "mouse") { const h = cellAt(ev); this.hover = h; this._posUi(h); this._hoverNote(ev); }
      if (!down) return;
      const dx = ev.clientX - down.x, dy = ev.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) < DRAG_PX) return;
      if (!down.moved) { down.moved = true; clearTimeout(press); this._closeNote(true); }
      this.dragging = true;
      const [mx, mz] = M.panBy(this.view(), dx, dy);
      const [x, z] = B.clampCentre(down.cx + mx, down.cz + mz);
      this.pan = { x, z }; this.cx = x; this.cz = z; this.dirty = true;
    });
    const up = (ev) => {
      pts.delete(ev.pointerId);
      // (two fingers lifted after a twist: the turn settles on the nearest 45 degrees, as the game's touch camera)
      if (pts.size < 2 && pinch?.turning && this.cam?.S) this.cam.S.yaw = ((Math.round(this.cam.S.yaw / 45) * 45) % 360 + 360) % 360;
      if (pts.size < 2) pinch = null;
      clearTimeout(press);
      const d = down; down = null; this.dragging = false;
      if (!d || d.moved || d.long || ev.type === "pointercancel") return;
      const note = this._noteHit(ev);
      if (note && !B.isQuestNote(note.id)) { this._editNote(note.n, note.id); return; }
      this._walkTo(cellAt(ev));
    };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("pointerleave", () => { this.hover = null; this.hoverNote = null; });
    c.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      if (this.cam?.desk?.()?.takeSwallow()) return;   // (the right button turned the map: no note)
      if (!this.dragging) this._noteAt(cellAt(ev));
    });
  }
  _posUi(h) {
    if (!h) { this.posText.textContent = ""; return; }
    const y = this.top ? this.level - 20 : this.level - 19;
    this.posText.textContent = `${this.w("MapWorldPosition")} ${h.x},${y},${h.z}`;
  }
  _noteHit(ev) {
    const v = this.view(), x = ev.clientX - v.left, y = ev.clientY - v.top;
    return (this.shownNotes || []).find((n) => Math.hypot(n.x - x, n.y - y) <= n.r) || null;
  }
  _hoverNote(ev) { const h = this._noteHit(ev); this.hoverNote = h ? h.id : null; }

  // a click on the map: the long walk there (within WALK_REACH chunks of the player, else "Too far away.")
  _walkTo(cell) {
    const now = performance.now();
    if (now - this.lastClick < B.CLICK_GAP_MS || !this.me || !this.walk) return;
    this.lastClick = now;
    const [a, b] = B.chunkOfCell(cell.x, cell.z), [pa, pb] = B.chunkOfCell(this.me.x, this.me.z);
    if (!B.inMap(a, b) || Math.max(Math.abs(a - pa), Math.abs(b - pb)) > B.WALK_REACH) { this.toast(this.w("TooFarAway")); return; }
    const y = this.top ? this.me.y : this.level - 19 + 0.8;
    this.walk.go({ x: cell.x, y, z: cell.z });
    this.walkGoal = cell;
  }

  // ---- the keys while open
  _key(ev) {
    const t = ev.target, typing = t && (t.tagName === "INPUT" && t.type !== "checkbox" && t.type !== "range" || t.tagName === "TEXTAREA" || t.isContentEditable);
    const k = ev.key.toLowerCase();
    if (!this.open) {
      if (typing || ev.ctrlKey || ev.altKey || ev.metaKey) return;
      if (hotkeys().matches(ev, "openMap")) { this.show(true); ev.preventDefault(); ev.stopImmediatePropagation(); }
      return;
    }
    if (k === "escape") { if (!this.notePanel.hidden) this._closeNote(false); else this.show(false); ev.preventDefault(); ev.stopImmediatePropagation(); return; }
    // typing in the note's fields: the letters are the field's (the page's walk keys and hotkeys do not see them)
    if (typing) { if (this.sheetEl.contains(t)) ev.stopImmediatePropagation(); return; }
    const walkKey = k.startsWith("arrow") || ["moveLeft", "moveUp", "moveRight", "moveDown"].some((a) => hotkeys().get(a)?.key && hotkeys().codeOf(a) === ev.code);
    if (walkKey && !ev.ctrlKey) return;   // (the walk keys alone walk, as on the desktop)
    // (the desktop pans on Ctrl and its move keys; a browser keeps Ctrl+W (the tab's close) and Ctrl+S, Ctrl+A, Ctrl+D
    // for itself: the page pans on Ctrl and the arrows)
    if (k.startsWith("arrow") && ev.ctrlKey) { this.keys.add(k); ev.preventDefault(); ev.stopImmediatePropagation(); return; }
    if (walkKey && ev.ctrlKey) return;
    if (hotkeys().matches(ev, "openMap")) { this.show(false); ev.preventDefault(); }
    else if (k === " ") { this.pan = null; this.dirty = true; ev.preventDefault(); }
    if (k === "shift" || k === "control") return;
    ev.stopImmediatePropagation();   // (the page's window hotkeys wait while the map is open; the browser's own keys still work)
  }
  _panKeys() {
    if (!this.keys.size) return;
    let f = 0, r = 0;
    for (const k of this.keys) {
      if (k === "w" || k === "arrowup") f++; if (k === "s" || k === "arrowdown") f--;
      if (k === "d" || k === "arrowright") r++; if (k === "a" || k === "arrowleft") r--;
    }
    if (!f && !r) return;
    const step = 60 / 60 / Math.max(0.5, this.view().cell / 12.5), yr = (this.yaw * Math.PI) / 180;
    const ex = r * step, ez = f * step;
    const [x, z] = B.clampCentre(this.cx + ex * Math.cos(yr) + ez * Math.sin(yr), this.cz - ex * Math.sin(yr) + ez * Math.cos(yr));
    this.pan = { x, z }; this.cx = x; this.cz = z;
  }

  // ---- the tracked notes' list: the tracked notes (Tracks), the quests' tracks (Quests); a row pans the map there
  _list() {
    const rows = [];
    for (const n of this.notes()) {
      const q = B.isQuestNote(n.id);
      if (q ? !this.opts.quests : !(this.opts.tracks && n.tracked)) continue;
      const row = el("button", "bigmap-row", symIcon(n.symbol), el("span", "bigmap-row-label", B.noteLabel(n) || "?"));
      row.type = "button";
      row.onclick = () => { this.pan = { x: n.pos[0], z: n.pos[2] }; this.cx = n.pos[0]; this.cz = n.pos[2]; const at = performance.now(); this.blink = { id: n.id, at, until: at + 2000 }; this.dirty = true; };
      rows.push(row);
    }
    this.listEl.replaceChildren(...rows);
  }

  // ---- the New Notation window
  _noteWindow() {
    const w = this.w;
    this.titleIn = Object.assign(document.createElement("input"), { className: "og-input", placeholder: w("UIOptional"), maxLength: 40 });
    this.textIn = Object.assign(document.createElement("textarea"), { className: "og-input bigmap-text", placeholder: w("UIEnterText"), maxLength: 200, rows: 3 });
    this.trackIn = Object.assign(document.createElement("input"), { type: "checkbox" });
    this.symGrid = el("div", "bigmap-symbols og-well");
    this.symButtons = B.SYMBOL_ORDER.map((i) => {
      const b = el("button", "bigmap-symbol", symIcon(i));
      b.type = "button"; b.dataset.symbol = String(i);
      b.onclick = () => this._pickSymbol(i);
      return b;
    });
    this.symGrid.append(...this.symButtons);
    this.addBtn = el("button", "og-btn og-btn-small og-outline bigmap-add", w("AddMapTrack"));
    this.cancelBtn = el("button", "og-btn og-btn-small og-outline bigmap-cancel", w("CancelMapTrack"));
    this.addBtn.type = this.cancelBtn.type = "button";
    this.addBtn.onclick = () => this._acceptNote();
    this.cancelBtn.onclick = () => this._closeNote(true);
    const x = el("button", "og-x"); x.type = "button"; x.title = w("CancelMapTrack"); x.onclick = () => this._closeNote(false);
    this.noteHead = el("span", "og-grow", w("UINewNotation"));
    const p = el("div", "bigmap-note og-panel",
      el("div", "og-window-head og-outline", el("span", "og-icon"), this.noteHead, x),
      el("label", "bigmap-note-title", el("span", "", w("UITitle")), el("div", "og-field", this.titleIn)),
      el("div", "og-field bigmap-note-text", this.textIn),
      el("label", "bigmap-note-track", el("span", "", w("UITrackNotation")), this.trackIn),
      this.symGrid, el("div", "bigmap-note-buttons", this.addBtn, this.cancelBtn));
    p.hidden = true;
    return p;
  }
  _pickSymbol(i) { this.symbol = i; for (const b of this.symButtons) b.classList.toggle("on", +b.dataset.symbol === i); }
  // a right click (a finger's long press) at a cell: a new note, on a discovered chunk only
  _noteAt(cell) {
    if (!cell) return;
    const [a, b] = B.chunkOfCell(cell.x, cell.z);
    if (!this.disc.has(a, b)) { this.toast(this.w("NotDiscoveredChunk")); return; }
    const y = this.top ? Math.round(this.me?.y ?? 0) : this.level - 19;
    this.editing = null;
    this.notePos = [cell.x, y, cell.z];
    this.titleIn.value = ""; this.textIn.value = ""; this.trackIn.checked = true; this.titleIn.disabled = false;
    this._pickSymbol(0);
    this.noteHead.textContent = this.w("UINewNotation");
    this.addBtn.textContent = this.w("AddMapTrack"); this.cancelBtn.textContent = this.w("CancelMapTrack");
    this.notePanel.hidden = false;
    this.titleIn.focus();
  }
  // a click on one of the character's notes: the same window, filled, its buttons "Edit" and "Delete" (the desktop's)
  _editNote(n, id) {
    this.editing = { id, n };
    this.notePos = n.pos.slice();
    this.titleIn.value = n.title || ""; this.textIn.value = n.text || ""; this.trackIn.checked = n.tracked !== false;
    this._pickSymbol(n.symbol ?? 0);
    this.noteHead.textContent = this.w("UINewNotation");
    this.addBtn.textContent = "Edit"; this.cancelBtn.textContent = "Delete";   // (the desktop's own words, in English in every language)
    this.notePanel.hidden = false;
    this.titleIn.focus();
  }
  _acceptNote() {
    const mem = this.talk?.mem?.();
    if (!mem || !this.notePos) { this._closeNote(false); return; }
    const fields = { title: this.titleIn.value.trim(), text: this.textIn.value.trim(), symbol: this.symbol ?? 0, tracked: this.trackIn.checked };
    // (an edited note keeps its id: an NPC's note stays the one its NPC knows it gave)
    if (this.editing) mem.addNote(this.editing.id, { ...this.editing.n, ...fields });
    else B.putNote(mem, { pos: this.notePos, ...fields });
    this.editing = null;
    this.notePanel.hidden = true;
    this._notesChanged();
  }
  // the window closed: a new note is dropped; a note being edited stays as it was, unless "Delete" (or a pan) closed it
  _closeNote(fromDelete) {
    if (this.notePanel.hidden) return;
    if (this.editing && fromDelete) { this.talk?.mem?.()?.removeNote(this.editing.id); this._notesChanged(); }
    this.editing = null;
    this.notePanel.hidden = true;
  }
  _notesChanged() { this.hud?.setNotes?.(this.talk?.notes?.() || []); this._list(); this.dirty = true; }
}
