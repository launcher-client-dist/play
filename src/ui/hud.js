// The HUD in the game's own pieces (the assets site's ui/: its sprites, its pixel fonts): health and mana bars with
// their orbs, the character's name and level, a small minimap from the map site's 2D tiles (map.opengea.tech/tiles:
// the same pictures as its page), the floor, and the target's name and health (a creature clicked). DOM only, drawn
// over the 3D view; the page calls update() each frame.

import { conditionRow, conditionState } from "../world/conditions.js";
import { partyBonusDataUrl } from "../world/partybonus.js";
import { xpBonusDataUrl } from "../world/xpbonus.js";
import { toSide } from "./sidecol.js";
import { BIGMAP } from "../world/bigmap.data.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { MiniMap } from "./minimap.js";

const PX = 2;   // one sprite pixel on screen (the game's UI is drawn at whole multiples)
const COND_TIP_GAP = 6;   // px between a condition icon and its tooltip band
const COND_TIP_MS = 3000;   // a touch screen: how long a tapped icon's tooltip stays

// a 9-slice box of a sprite (sprites.json's borders: top right bottom left)
export function nineSlice(el, ui, name, px = PX) {
  const s = ui.sprites[name];
  if (!s) return el;
  const [t, r, b, l] = s.border_trbl;
  Object.assign(el.style, {
    borderStyle: "solid", borderWidth: `${t * px}px ${r * px}px ${b * px}px ${l * px}px`,
    borderImage: `url("${ui.sprite(name)}") ${t} ${r} ${b} ${l} fill / ${t * px}px ${r * px}px ${b * px}px ${l * px}px stretch`,
    imageRendering: "pixelated",
  });
  return el;
}

const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const img = (src, cls, w, h) => { const i = new Image(); i.src = src; i.className = cls; i.width = w; i.height = h; i.draggable = false; return i; };

// pixel text, cached by what it says and how
class Texts {
  constructor(font) { this.font = font; this.cache = new Map(); }
  get(s, opt = {}) {
    const k = `${s}|${opt.font || ""}|${opt.scale || ""}|${(opt.color || []).join(",")}`;
    let c = this.cache.get(k);
    if (!c) {
      c = this.font.text(s, opt);
      if (this.cache.size > 400) this.cache.clear();
      this.cache.set(k, c);
    }
    return c;
  }
  // a host element showing s (redrawn only when it changes)
  set(host, s, opt) {
    const k = `${s}|${JSON.stringify(opt || {})}`;
    if (host._k === k) return;
    host._k = k;
    const c = this.get(s, opt), copy = document.createElement("canvas");
    copy.width = c.width; copy.height = c.height;
    copy.getContext("2d").drawImage(c, 0, 0);
    host.replaceChildren(copy);
  }
}

// the map site's tile floors and which one a spot shows: "s" (the surface) where nothing is over the character, else
// the nearest slice at or above its floor (tools' map_tiles.page_floor: floor = round(y - 0.8), y the standing height)
export function tileFloor(floors, y, covered) {
  const f = Math.round(y - 0.8);
  if (!covered) return "s";
  const up = floors.filter((k) => k !== "s").map(Number).filter((k) => k >= f).sort((a, b) => a - b);
  return up.length ? String(up[0]) : "s";
}
// a cell -> the zoom-0 tile and the pixel in it (1 cell = 1 pixel, x right, z up: the page's pixel (x, -z))
export function tileOf(x, z) {
  const px = Math.round(x), py = -Math.round(z);
  const tx = Math.floor(px / 256), ty = Math.floor(py / 256);
  return { tx, ty, ix: px - tx * 256, iy: py - ty * 256, px, py };
}

// the map notes' symbols (the desktop's map symbols: world/bigmap.data.js), drawn at the minimap's scale
const SYMBOLS = typeof Image === "function" ? Object.assign(new Image(), { src: BIGMAP.symbols.atlas }) : null;
const DOT = { me: "#ffffff", player: "#6ab0ff", npc: "#7ee07e", monster: "#ff5a4a", boss: "#ff9a2a", summon: "#c9a0ff", mount: "#bbbbbb" };

export class Hud {
  // ui: loadUi()'s; T: the page's words; tilesBase: the map site's tiles/ folder; cellAt(x, z): the map's cells (the
  // condition row's protection zone and water)
  constructor(host, ui, { T = {}, tilesBase = "https://map.opengea.tech/tiles/", lang = "pt", cellAt = null } = {}) {
    this.ui = ui; this.T = T; this.lang = lang; this.cellAt = cellAt;
    this.tx = new Texts(ui.font);
    this.tilesBase = tilesBase;
    this.tiles = new Map();   // url -> Image (null while loading or missing)
    this.floors = null; this.version = null;
    this.targetId = null;
    host.replaceChildren();
    host.classList.add("hud-on");

    // ---- the character: name and level, health and mana
    this.name = el("div", "hud-name");
    this.level = el("div", "hud-level");
    const bar = (kind) => {
      const fill = el("div", `hud-fill ${kind}`), num = el("div", "hud-num");
      const track = nineSlice(el("div", "hud-track", fill, num), ui, "field");
      const row = el("div", "hud-row", img(ui.sprite(`orb_${kind}`), "hud-orb", 21 * PX, 21 * PX), track);
      return { row, fill, num };
    };
    this.hp = bar("health"); this.mp = bar("mana");
    // (as the client: the two bars at the bottom centre between its brackets, no panel behind; the name and level over them)
    // (the desktop's row of condition icons right over the health bar: world/conditions.js says which; none: empty)
    this.conds = el("div", "hud-conds");
    this.conds.setAttribute("role", "list");
    this.condKey = "";
    // their tooltip, as the desktop's: the shared dark band right over the icon, its heading line in the titles' face; it
    // follows a clock's seconds while shown. A touch screen has no hover: a tap on an icon shows it a moment.
    this.condTip = el("div", "og-tip cond-tip");
    this.condTip.hidden = true;
    this.condTip.setAttribute("role", "tooltip");
    this.condOn = null;
    const iconAt = (e) => e.target?.closest?.(".hud-cond") || null;
    this.conds.addEventListener("pointerover", (e) => { const i = iconAt(e); if (i && e.pointerType !== "touch") this.showCondTip(i); });
    this.conds.addEventListener("pointerout", (e) => { if (e.pointerType !== "touch" && !e.relatedTarget?.closest?.(".hud-cond")) this.hideCondTip(); });
    this.conds.addEventListener("pointerdown", (e) => {
      const i = iconAt(e);
      if (!i || e.pointerType !== "touch") return;
      this.showCondTip(i);
      clearTimeout(this.condTimer);
      this.condTimer = setTimeout(() => this.hideCondTip(), COND_TIP_MS);
    });
    this.me = el("div", "hud-me", el("div", "hud-title og-outline", this.name, this.level), this.conds, this.hp.row, this.mp.row);

    // ---- the minimap, its compass, the floor
    this.mapCanvas = document.createElement("canvas");
    this.mapCanvas.width = this.mapCanvas.height = 84;   // cells across (drawn at PX per cell)
    this.mapCanvas.className = "hud-map-canvas";
    this.floorEl = el("div", "hud-floor");
    const compass = (d) => img(ui.sprite(`compass_${d}`), `hud-compass ${d}`, 7 * PX, 7 * PX);
    this.map = nineSlice(el("div", "hud-map", this.mapCanvas, compass("n"), compass("s"), compass("w"), compass("e")), ui, "frame");
    // (the client's "Minimapa" window: its icon and title over the frame, its minimize and close, as every window of the
    // desktop's side column)
    const mapName = lang === "pt" ? "Minimapa" : lang === "es" ? "Minimapa" : lang === "zh" ? "小地图" : "Minimap";
    const icon = el("span", "og-icon"), title = el("div", "hud-map-title og-outline", icon, el("span", "hud-map-name", mapName));
    const mapMin = el("button", "og-min"), mapX = el("button", "og-x");
    mapMin.type = mapX.type = "button";
    mapMin.title = { pt: "Minimizar", es: "Minimizar", en: "Minimize", zh: "最小化" }[lang] || "Minimize";
    mapX.title = T.close || { pt: "Fechar", es: "Cerrar", en: "Close", zh: "关闭" }[lang] || "Close";
    mapMin.onclick = (ev) => { ev.stopPropagation(); this.mapBox.classList.toggle("hud-map-min"); };
    mapX.onclick = (ev) => { ev.stopPropagation(); this.showMap(false); };
    title.append(mapMin, mapX);
    this.mapBox = el("div", "hud-mapbox", title, this.map, this.floorEl);

    // (no panel for the target: the desktop has none. A target shows by the mark round the creature, the bar over its
    // head and its Battle List row; a boss near has the boss bar: ui/bossbar.js)
    host.append(this.me);
    // the minimap is the first window of the side column (ui/sidecol.js; a phone: its own place, top right)
    toSide(host.parentElement || host, this.mapBox, "minimap");
    // The minimap opens and closes, as the desktop's: its button in the top bar (Minimap, P), its own x. A small screen
    // (a phone) keeps its own way: a tap on the map folds it to a small "Mapa" button. The choice is remembered in this
    // browser.
    this.small = typeof matchMedia === "function" ? matchMedia("(max-width: 520px), (max-height: 500px) and (orientation: landscape)") : null;
    this.mapToggle = el("button", "map-toggle og-btn og-btn-small og-outline", lang === "pt" || lang === "es" ? "Mapa" : lang === "zh" ? "地图" : "Map");
    this.mapToggle.type = "button";
    this.mapToggle.onclick = () => this.showMap(true);
    this.mapBox.addEventListener("click", () => { if (this.small?.matches) this.showMap(false); });
    // a left click on the map opens the big map, as the desktop's does; the mouse over it shows the desktop's line for that
    // (a small screen keeps its tap: the map folds)
    // (the line in the shared dark band, left of the mouse and level with it, as the desktop's)
    this.onMapOpen = null;   // (app.js: the big map's open)
    this.mapTip = el("div", "og-tip map-tip");
    this.mapTip.hidden = true;
    this.mapTip.setAttribute("role", "tooltip");
    this.mapTip.append(el("div", "og-tip-line", { pt: "[clique para abrir o mapa completo]", es: "[clic para abrir el mapa completo]", zh: "[点击打开完整地图]" }[lang] || "[click to open full map]"));
    const tipAt = (ev) => {
      if (ev.pointerType !== "mouse" || this.small?.matches) return;
      const tip = this.mapTip;
      if (!tip.isConnected) document.body.append(tip);
      tip.hidden = false;
      tip.style.left = `${Math.round(Math.max(4, ev.clientX - tip.offsetWidth - 4))}px`;
      tip.style.top = `${Math.round(Math.max(4, ev.clientY - tip.offsetHeight / 2))}px`;
    };
    this.map.addEventListener("pointerover", tipAt);
    this.map.addEventListener("pointermove", tipAt);
    this.map.addEventListener("pointerleave", () => { this.mapTip.hidden = true; });
    this.map.addEventListener("click", (ev) => {
      if (ev.button !== 0 || this.small?.matches || !this.onMapOpen) return;
      ev.stopPropagation();
      this.mapTip.hidden = true;
      this.onMapOpen();
    });
    host.append(this.mapToggle);
    // the top bar's Minimap button (its icon and tooltip: ui/menu.js; a phone: folded away by ui/dock.js)
    this.mapButton = el("button", "minimap-button og-btn og-btn-small og-outline", mapName);
    this.mapButton.type = "button";
    this.mapButton.title = `${mapName} (P)`;
    this.mapButton.onclick = () => this.showMap(!this.mapOpen);
    (host.parentElement?.querySelector?.(".toolbar") || host).append(this.mapButton);
    if (typeof addEventListener === "function") {
      addEventListener("keydown", (ev) => {
        const t = ev.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
        if (hotkeys().matches(ev, "openMinimap")) { this.showMap(!this.mapOpen); ev.preventDefault(); }
      });
    }
    let shown = true;
    try { shown = localStorage.getItem("og.minimap") !== "off"; } catch { /* no storage */ }
    this.showMap(shown, false);
    this.small?.addEventListener?.("change", () => this.showMap(this.mapOpen, false));
    this._lastMap = null;
    this._tileMeta();
  }

  // the minimap open or closed (a desktop: the bar's button, P, its x; a small screen: a tap on it, its "Mapa" button);
  // `keep`: remember the choice
  showMap(open, keep = true) {
    this.mapOpen = !!open;
    const small = !!this.small?.matches;
    this.mapBox.hidden = !open;
    this.mapBox.classList.toggle("tappable", small);
    this.mapToggle.hidden = !small || open;
    this.mapButton?.classList.toggle("on", !!open);
    if (keep) { try { localStorage.setItem("og.minimap", open ? "on" : "off"); } catch { /* no storage */ } }
  }

  async _tileMeta() {
    try {
      const idx = await (await fetch(new URL("index.json", this.tilesBase))).json();
      this.version = idx.latest;
      const meta = await (await fetch(new URL(`${this.version}/meta.json`, this.tilesBase))).json();
      this.floors = meta.floors;
    } catch (e) { console.warn("minimap tiles:", e.message); }
  }

  _tile(floor, tx, ty) {
    const url = new URL(`${this.version}/${floor}/0/${tx}_${ty}.png`, this.tilesBase).href;
    if (this.tiles.has(url)) return this.tiles.get(url);
    this.tiles.set(url, null);
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => { this.tiles.set(url, i); this._lastMap = null; };
    i.onerror = () => this.tiles.set(url, false);
    i.src = url;
    return null;
  }

  setTarget(id) { this.targetId = id; }
  // the cube map's renderer (view/map2gl.js): the minimap draws the desktop's cubes with it (ui/minimap.js)
  setMap2(r) { this.mini = r ? new MiniMap(this, r) : null; }
  // the character's map notes ({id, title, pos: [x, y, z], symbol}: ui/talk.js keeps them): as the desktop's minimap,
  // each one's symbol where it lies inside the minimap's square, only while the big map's "Tracks:" is on; the quests'
  // tracks ("q<id>") only on the big map
  setNotes(notes) { this.notes = (notes || []).filter((n) => Array.isArray(n.pos) && !String(n.id).startsWith("q")); this._lastMap = null; }
  setNotesShown(on) { this.notesShown = !!on; this._lastMap = null; }

  // the condition row: [{key, tip}] in the row's order (each icon's tooltip: the game's line, the mouse over it)
  drawConditions(list) {
    const key = list.map((c) => c.key).join("|");
    // the same icons: only their lines change (a clock's seconds), kept on the same elements so a hover stays on them
    if (key === this.condKey) {
      list.forEach((c, i) => {
        const e = this.conds.children[i];
        if (!e || e.dataset.tip === (c.tip || "")) return;
        e.dataset.tip = c.tip || "";
        e.setAttribute("aria-label", c.tip || "");
        if (this.condOn === e) this.showCondTip(e);
      });
      return;
    }
    this.condKey = key;
    this.hideCondTip();
    this.conds.replaceChildren(...list.map((c) => {
      // (the party's class bonus and the world's XP bonus are no icons of the atlas: each its own 11 x 12 picture, in
      // the same icon's box)
      const i = c.bonus ? this.bonusIcon(c.bonus) : c.xp ? this.pictureIcon(xpBonusDataUrl()) : this.ui.icon("conditions", c.key);
      i.classList.add("hud-cond");
      i.dataset.cond = c.key;
      i.setAttribute("role", "listitem");
      i.dataset.tip = c.tip || "";
      if (c.tip) i.setAttribute("aria-label", c.tip);   // (no title: the page's own band, not a second box from the browser)
      return i;
    }));
  }
  // the band over icon `i`: its lines (the first one the heading), centred over it, kept inside the screen
  showCondTip(i) {
    const tip = this.condTip, text = i.dataset.tip || "";
    if (!text) return this.hideCondTip();
    if (!tip.isConnected) document.body.append(tip);
    this.condOn = i;
    tip.replaceChildren(...text.split(String.fromCharCode(10)).map((line, n) => { const d = document.createElement("div"); d.className = n ? "og-tip-line" : "og-tip-line cond-tip-head"; d.textContent = line; return d; }));
    tip.hidden = false;
    const r = i.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, vw = globalThis.innerWidth || 0;
    let top = r.top - COND_TIP_GAP - h;
    if (top < 4) top = r.bottom + COND_TIP_GAP;
    tip.style.left = `${Math.round(Math.max(4, Math.min(vw - w - 4, r.left + r.width / 2 - w / 2)))}px`;
    tip.style.top = `${Math.round(top)}px`;
  }
  hideCondTip() { this.condOn = null; if (this.condTip) this.condTip.hidden = true; }

  // the party bonus icon as one of the row's: an icon box of 11 x 12 showing its own picture
  bonusIcon(model) { return this.pictureIcon(partyBonusDataUrl(model)); }
  // an icon box of the row's (11 x 12) showing a picture of the page's own
  pictureIcon(src) {
    const el = document.createElement("span");
    el.className = "og-icon og-icon-conditions";
    const st = el.style;
    st.setProperty("--iw", 11); st.setProperty("--ih", 12); st.setProperty("--ix", 0); st.setProperty("--iy", 0);
    st.setProperty("--aw", 11); st.setProperty("--ah", 12);
    st.backgroundImage = `url("${src}")`;
    return el;
  }

  // each frame: the world (state.js), where the character is shown, whether something is over its head
  update(world, me, { covered = false, others = [], ...cam } = {}) {
    const m = world.me, white = [255, 255, 255];
    this.tx.set(this.name, m.name || "", { font: "ApogeaLong", scale: 2, color: white });
    this.tx.set(this.level, `${this.T.level || "Lv"} ${m.level ?? "?"}`, { font: "ApogeaLong", scale: 2, color: [255, 210, 74] });
    const fill = (b, v, max) => {
      const f = max ? Math.max(0, Math.min(1, v / max)) : 0;
      b.fill.style.width = `${(f * 100).toFixed(1)}%`;
      this.tx.set(b.num, max ? `${v}/${max}` : "", { font: "ApogeaLong", scale: 2, color: white });
    };
    fill(this.hp, m.health ?? 0, m.maxHealth ?? 0);
    fill(this.mp, m.mana ?? 0, m.maxMana ?? 0);
    this.drawConditions(conditionRow(conditionState(world, { pos: me, cellAt: this.cellAt, now: world.now?.() }), this.ui.icons, this.lang));
    if (this.targetId != null && !world.creatures.get(this.targetId)) this.targetId = null;
    // the minimap (redrawn when the character moved a little, or a tile came in)
    if (!this.floors || !me) return;
    const floor = tileFloor(this.floors, me.y, covered);
    const sig = `${floor}|${me.x.toFixed(1)}|${me.z.toFixed(1)}|${others.length}|${this.notes?.length || 0}|${this.notesShown !== false}|${!!SYMBOLS?.complete}`;
    this.tx.set(this.floorEl, floor === "s" ? (this.T.surface || "Superfície") : `${this.T.floor || "Andar"} ${floor}`,
      { font: "ApogeaLong", scale: 2, color: white });
    if (this.mini?.draw(me, { covered, others, ...cam })) return;
    if (sig === this._lastMap) return;
    this._lastMap = sig;
    const c = this.mapCanvas, g = c.getContext("2d"), N = c.width, half = N / 2;
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#0b0d11"; g.fillRect(0, 0, N, N);
    const o = tileOf(me.x, me.z), x0 = o.px - half, y0 = o.py - half;
    for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + N) / 256); ty++)
      for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + N) / 256); tx++) {
        // a building's upper floor: the surface under it, faded, for the way around (not under ground: a cave's
        // surface would mislead)
        const under = floor !== "s" && +floor >= 1 ? this._tile("s", tx, ty) : null;
        if (under) { g.globalAlpha = 0.35; g.drawImage(under, tx * 256 - x0, ty * 256 - y0); g.globalAlpha = 1; }
        const im = this._tile(floor, tx, ty);
        if (im) g.drawImage(im, tx * 256 - x0, ty * 256 - y0);
      }
    for (const e of others) {
      const p = tileOf(e.pos.x, e.pos.z);
      g.fillStyle = DOT[e.kind] || DOT.monster;
      g.fillRect(p.px - x0 - 1, p.py - y0 - 1, 2, 2);
    }
    for (const n of this.notesShown === false ? [] : this.notes || []) {
      const { px, py } = tileOf(n.pos[0], n.pos[2]), x = px - x0, y = py - y0;
      const r = BIGMAP.symbols.rects[n.symbol] || BIGMAP.symbols.rects[0];
      if (x < 0 || y < 0 || x >= N || y >= N || !SYMBOLS?.complete) continue;
      g.drawImage(SYMBOLS, r[0], r[1], r[2], r[3], Math.round(x - r[2] / 2), Math.round(y - r[3] / 2), r[2], r[3]);
    }
    g.fillStyle = "#000"; g.fillRect(half - 2, half - 2, 4, 4);
    g.fillStyle = DOT.me; g.fillRect(half - 1, half - 1, 2, 2);
  }
}
