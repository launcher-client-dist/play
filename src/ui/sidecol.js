// The side column at the screen's right edge, as the desktop's: its windows stacked top to bottom in a fixed order, the
// Minimap, the Inventory (the equipment), the Battle List, then each container (a bag, a corpse, a chest) in the order it
// was opened. A window closed or minimized lets the ones under it move up; one opened again goes back to its own place.
// On a phone the column is no box at all (style.css: display: contents): each window keeps its own place on the small
// screen.
export const SIDE_ORDER = { minimap: 0, equipment: 1, battle: 2, containers: 3 };

// the world element's column (made once)
export function sideColumn(root) {
  const found = typeof root?.querySelector === "function" ? [...(root.children || [])].find((e) => e.classList?.contains("side-col")) : null;
  if (found) return found;
  const col = document.createElement("div");
  col.className = "side-col";
  root.append(col);
  return col;
}

// a window into the column at its place (`key`: SIDE_ORDER's); `el` may be a wrapper whose own children carry their keys
export function toSide(root, el, key) {
  if (key != null) { el.dataset.side = key; el.style.order = String(SIDE_ORDER[key] ?? 9); }
  sideColumn(root).append(el);
  return el;
}

// ---- moving a side window, as on the desktop: the Inventory and every container window is taken by its title bar and
// follows the pointer; the screen has two columns, one at each side edge, and the one under the pointer lights up; let go
// over a column, the window goes to that column's END (wherever in the column it is let go); let go anywhere else, it
// goes back where it was. The Inventory window's column is kept for the next visit; a container's place lasts while
// its window is open (opened again, it takes its own place: the order opened, in the right column while it has room).
// No resizing: a container window is as tall as its rows.
export const COLUMN_W = 101;    // a column's width, in interface pixels
export const COLUMN_PAD = 10;   // the column's distance from the screen's edge and the strip's reach past it (CSS pixels)
// a column's strip, in CSS pixels at `px` CSS pixels an interface pixel (the desktop's: 220 px at 1600x900)
export const zoneWidth = (px = 2) => COLUMN_W * px + 2 * COLUMN_PAD;
// the column a pointer at x is over, in a view viewW wide: "left", "right" or null
export function columnAt(x, viewW, zone = zoneWidth()) {
  if (!(viewW > 0) || !Number.isFinite(x)) return null;
  if (viewW < 2 * zone) return x < viewW / 2 ? "left" : "right";   // (a narrow view: the two strips meet in the middle)
  return x < zone ? "left" : x >= viewW - zone ? "right" : null;
}
// Where the windows stand: each one's column (null: its own, never moved) and its place in it. keys: "equipment" (the
// Inventory window) and a container window's index.
export class SidePlaces {
  // saved: {equipment: "left" | "right"} from the last visit
  constructor(saved = null) {
    this.at = new Map();
    this.n = 0;
    if (saved && (saved.equipment === "left" || saved.equipment === "right")) this.at.set("equipment", { side: saved.equipment, seq: 0, moved: true });
  }
  // a window on the screen: seen for the first time it takes the next place (the order opened)
  see(key) {
    if (!this.at.has(key)) this.at.set(key, { side: null, seq: ++this.n, moved: false });
    return this.at.get(key);
  }
  // a window let go over a column: that column's end -> true (false: no column, nothing changes)
  drop(key, side) {
    if (side !== "left" && side !== "right") return false;
    this.at.set(key, { side, seq: ++this.n, moved: true });
    return true;
  }
  sideOf(key) { return this.at.get(key)?.side ?? null; }
  // its place among its column's windows (a CSS order); own: the fixed place of a window never moved (the Inventory's 1,
  // under the Minimap), none for a container (the order opened)
  orderOf(key, own = null) {
    const p = this.at.get(key);
    if (!p) return own ?? 10;
    return p.moved || own == null ? 10 + p.seq : own;
  }
  // the containers still open (a closed one's place is forgotten)
  keep(open) { for (const k of [...this.at.keys()]) if (k !== "equipment" && !open.has(k)) this.at.delete(k); }
  // what is kept for the next visit
  saved() { const e = this.at.get("equipment"); return e?.moved ? { equipment: e.side } : {}; }
}
// The left column and the docked Stats panel share the screen's top left: while the panel is open the column starts
// under it (the panel is the left side's first window: a bag that opens there never covers its rows), GAP_UNDER CSS
// pixels lower; closed, the column keeps its own top. panelBottom: the panel's foot in the world element (CSS pixels),
// or null while it is closed.
export const GAP_UNDER = 2;
export const leftColumnTop = (own, panelBottom) => (Number.isFinite(panelBottom) ? Math.max(own, Math.ceil(panelBottom) + GAP_UNDER) : own);
const SIDE_KEY = "og.sidecols";
export function loadSides(store = globalThis.localStorage) {
  try { return JSON.parse(store?.getItem(SIDE_KEY) || "null"); } catch { return null; }
}
export function saveSides(places, store = globalThis.localStorage) {
  try { store?.setItem(SIDE_KEY, JSON.stringify(places.saved())); } catch { /* (no storage: kept for the page) */ }
}
