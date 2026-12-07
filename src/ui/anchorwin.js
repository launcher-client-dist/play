// A world container's window (a loot bag, a barrel, a chest: a container that lies on the map), as the desktop places
// it: it opens ON the thing, its cells' foot at the thing's place on the screen and centred on it, and it stays on the
// thing while the character walks and the view moves. At most two of them are open: a third closes the oldest. Taken
// by its title bar and let go over one of the two side columns, it becomes that column's window like any bag (and no
// longer follows the thing); let go anywhere else it goes back on the thing. A phone keeps its own floating windows.
// No DOM here.
import { TAG } from "../net/records.js";

export const MAP_WINDOWS_MOST = 2;
export const ITEM_MIDDLE = 0.48;   // a ground item's picture stands this far under its position's height

// the window a request asks the server to open, and where the thing lies: {index, pos} from a right-click record, or
// null for any other record
export function openPlace(rec) {
  if (!Array.isArray(rec) || rec[0] !== TAG.RIGHT_CLICK_ITEM) return null;
  const b = rec[1];
  if (!b || b.byteLength < 21) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { index: v.getUint8(6), pos: { x: v.getFloat32(9, true), z: v.getFloat32(13, true), y: v.getFloat32(17, true) } };
}

// where the window stands: p the thing's place on the screen, w the window's width, above the height of its title and
// cells (what stands over the thing; a button under the cells hangs below), view {w, h}. -> {left, top}, kept on the screen
export function anchorBox(p, w, above, view, pad = 4) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
  return { left: Math.round(clamp(p.x - w / 2, pad, view.w - w - pad)), top: Math.round(clamp(p.y - above, pad, view.h - above - pad)) };
}

// The world containers open, oldest first. see(open): open = [[index, containerId]] as they are now -> the indices to
// close (the oldest past the most allowed).
export class MapWindows {
  constructor(most = MAP_WINDOWS_MOST) { this.most = most; this.order = []; }
  see(open) {
    const key = ([i, id]) => `${i}:${id}`, now = new Set(open.map(key));
    this.order = this.order.filter((e) => now.has(key(e)));
    for (const e of open) if (!this.order.some((o) => key(o) === key(e))) this.order.push([e[0], e[1]]);
    const out = [];
    while (this.order.length > this.most) out.push(this.order.shift()[0]);
    return out;
  }
}
