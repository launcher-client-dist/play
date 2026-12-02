// The minimap as the desktop's: the same coloured cubes as the big map (view/map2gl.js draws them), seen by a camera
// that turns with the game's and tilts 57 degrees, centred on the player; each creature's own small picture, the
// character's map notes, the player's arrow, and the four compass letters on a circle that turns with the map. Under a
// roof or in a cave only the layers up to the player's level show, as on the big map. ui/hud.js owns the window and
// keeps its flat tiles until the cubes are ready.

import * as M from "../world/map2.js";
import { followLevel } from "../world/bigmap.js";
import { BIGMAP } from "../world/bigmap.data.js";
import { portraitRect } from "./portrait.js";

export const CELL_PX = 4.1;      // a cell on the screen (the desktop's minimap: 30 cells down its 123 px)
export const ICON_SCALE = 2;
const img = (src, cors = false) => { const i = new Image(); if (cors) i.crossOrigin = "anonymous"; i.src = src; return i; };
const usable = (i) => !!i?.complete && i.naturalWidth > 0;

// the view of a minimap of `px` pixels a side around the player
export function miniView(me, yaw, px, scale = 1) {
  return { w: px, h: px, cx: me.x, cy: me.y + M.EYE_Y, cz: me.z, cell: CELL_PX * scale, yaw, pitch: M.PITCH_WIDE };
}

export class MiniMap {
  // hud: ui/hud.js's Hud (mapCanvas, map: the frame with the four compass sprites, ui, notes); map2: the renderer
  constructor(hud, map2) {
    this.hud = hud; this.map2 = map2;
    this.symbols = img(BIGMAP.symbols.atlas); this.arrow = img(BIGMAP.me.atlas);
    this.icons = hud.ui?.icons && hud.ui.dir ? img(new URL("icons.png", hud.ui.dir).href, true) : null;
    this.compass = ["n", "e", "s", "w"].map((d) => hud.map.querySelector?.(`.hud-compass.${d}`)).filter(Boolean);
    this.sig = "";
  }
  // -> whether the cubes were drawn (false: not ready, the caller draws its flat map)
  draw(me, { covered = false, others = [], yaw = 0, face = 0, bigOpen = false } = {}) {
    if (!this.map2?.ready || !me) return false;
    if (bigOpen) return true;   // (the big map covers the window and uses the renderer)
    const hud = this.hud, c = hud.mapCanvas;
    if (hud.mapBox?.hidden || !c.clientWidth) return true;   // (closed, minimized or folded away: nothing to draw)
    const css = c.clientWidth, dpr = Math.min(2, globalThis.devicePixelRatio || 1), px = Math.round(css * dpr);
    const notes = hud.notesShown === false ? [] : hud.notes || [];
    const sig = [px, me.x.toFixed(1), me.y.toFixed(1), me.z.toFixed(1), yaw.toFixed(1), face.toFixed(1), covered, others.map((e) => `${e.id}:${e.pos.x.toFixed(1)},${e.pos.z.toFixed(1)}`).join(";"),
      notes.length, this.map2.store.version, usable(this.icons), usable(this.symbols)].join("|");
    if (sig === this.sig && this.whole) return true;
    this.sig = sig;
    if (c.width !== px || c.height !== px) { c.width = c.height = px; }
    const v = miniView(me, yaw, px, px / css), f = followLevel(me.y, covered);
    this.whole = this.map2.draw(v, { level: f.level, all: f.top, state: () => 2, band: M.highlightBand(me.y), key: "mini" });
    const g = c.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.map2.canvas, 0, 0);
    const k = Math.max(1, Math.round((ICON_SCALE * px) / css)), ic = hud.ui?.icons, inside = (x, y) => x >= 0 && y >= 0 && x < px && y < px;
    for (const e of others) {
      const [x, y] = M.project(v, e.pos.x, e.pos.y, e.pos.z), r = usable(this.icons) ? portraitRect(ic, e) : null;
      if (!inside(x, y)) continue;
      if (r) g.drawImage(this.icons, r[0], r[1], r[2], r[3], Math.round(x - (r[2] * k) / 2), Math.round(y - (r[3] * k) / 2), r[2] * k, r[3] * k);
      else { g.fillStyle = e.kind === "npc" ? "#7ee07e" : e.kind === "player" ? "#6ab0ff" : "#ff5a4a"; g.fillRect(Math.round(x) - k, Math.round(y) - k, 2 * k, 2 * k); }
    }
    if (usable(this.symbols)) for (const n of notes) {
      const [x, y] = M.project(v, n.pos[0], n.pos[1], n.pos[2]), r = BIGMAP.symbols.rects[n.symbol] || BIGMAP.symbols.rects[0];
      if (inside(x, y)) g.drawImage(this.symbols, r[0], r[1], r[2], r[3], Math.round(x - (r[2] * k) / 2), Math.round(y - (r[3] * k) / 2), r[2] * k, r[3] * k);
    }
    // the player: the arrow at the centre, turned to where they face
    const rot = (-yaw * Math.PI) / 180;
    if (usable(this.arrow)) {
      const r = BIGMAP.me.rects[1];
      const [ax, ay] = M.project(v, me.x, me.y, me.z);
      g.save(); g.translate(Math.round(ax), Math.round(ay)); g.rotate(face + rot);
      g.drawImage(this.arrow, r[0], r[1], r[2], r[3], (-r[2] * k) / 2, (-r[3] * k) / 2, r[2] * k, r[3] * k);
      g.restore();
    }
    // the compass: north, east, south, west on a circle inside the map, turning with it (the letters stay upright)
    const R = css / 2 - 14, cs = Math.cos(rot), sn = Math.sin(rot);
    [[sn, -cs], [cs, sn], [-sn, cs], [-cs, -sn]].forEach(([dx, dy], i) => {
      const d = this.compass[i];
      if (!d) return;
      const w = d.offsetWidth || 14;
      Object.assign(d.style, { left: `${Math.round(css / 2 + dx * R - w / 2)}px`, top: `${Math.round(css / 2 + dy * R - w / 2)}px`, right: "auto", bottom: "auto" });
    });
    return true;
  }
}
