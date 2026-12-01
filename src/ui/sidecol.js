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
