// The mouse pointer, as the desktop shows it. With "Enable Glove Mouse" off (the desktop's default) it is the system's
// own arrow everywhere (the world, a button, an item: no cross, no pointing hand), a closed hand while something is
// dragged with the left button held (an item, a window by its title) and a double arrow on a window's resize edge. With
// the option on it is the game's glove: pointing, closed while dragging, its resize picture on a resize edge. The
// pictures and their hot spots come from the assets' ui folder (cursors.json, cursors/<key>.png). A touch screen has no
// pointer: nothing here runs on one.

// which picture: state {drag, resize: 0 none | 1 up-down | 2 left-right}, glove: the option. -> the table's key, or null
// (the system's arrow).
export function cursorKey(table, { drag = false, resize = 0 } = {}, glove = false) {
  if (!table) return null;
  if (glove) return (resize ? table.glove?.resize : drag ? table.glove?.drag : table.glove?.normal) ?? null;
  if (resize) return (resize === 1 ? table.plain?.resizeV : table.plain?.resizeH) ?? null;
  return drag ? table.plain?.drag ?? null : null;
}

// the CSS value of a key (null: the system's arrow)
export function cursorCss(table, dir, key) {
  if (!key) return "default";
  const [x, y] = table.hot?.[key] || [0, 0];
  return `url("${new URL(`cursors/${key}.png`, dir).href}") ${x} ${y}, default`;
}

// what counts as a drag's start, and a resize edge
export const DRAG_FROM = ".inv-item, .inv-head, .inv-titlebar, .trade-item, .tw-item, .side-carried, .og-drag";
export const RESIZE_V = ".inv-rail";
export const DRAG_SLOP = 4;   // px the mouse moves with the button held before it is a drag

// Wires the page: root (the document's element) gets the class og-cursor and the variable --og-cursor, which the style
// sheet puts on everything. options: the page's options (gloveMouse); table: cursors.json (null: only the arrow rule).
export function wireCursor({ root = document.documentElement, win = window, options, table = null, dir = "", touch = false } = {}) {
  if (touch) return { state: () => null, stop() {} };
  const st = { drag: false, resize: 0, down: null, key: undefined };
  const apply = () => {
    const key = cursorKey(table, st, !!options?.get?.("gloveMouse"));
    if (key === st.key) return;
    st.key = key;
    root.style.setProperty("--og-cursor", cursorCss(table, dir, key));
  };
  root.classList.add("og-cursor");
  const mouse = (e) => e.pointerType === "mouse" || e.pointerType === undefined;
  const onDown = (e) => {
    if (!mouse(e) || e.button !== 0) return;
    const from = e.target?.closest?.(`${DRAG_FROM}, ${RESIZE_V}`);
    st.down = from ? { x: e.clientX, y: e.clientY, resize: from.matches(RESIZE_V) ? 1 : 0 } : null;
  };
  const onMove = (e) => {
    if (!mouse(e)) return;
    if (st.down && !(e.buttons & 1)) { st.down = null; st.drag = false; }
    if (st.down && !st.drag && !st.down.resize && Math.hypot(e.clientX - st.down.x, e.clientY - st.down.y) >= DRAG_SLOP) st.drag = true;
    st.resize = st.down?.resize || (!st.drag && e.target?.closest?.(RESIZE_V) ? 1 : 0);
    apply();
  };
  const onUp = () => { st.down = null; st.drag = false; apply(); };
  win.addEventListener("pointerdown", onDown, true);
  win.addEventListener("pointermove", onMove, true);
  win.addEventListener("pointerup", onUp, true);
  win.addEventListener("pointercancel", onUp, true);
  win.addEventListener("blur", onUp);
  const off = options?.on?.((k) => { if (k === "gloveMouse") apply(); });
  apply();
  return {
    state: () => ({ key: st.key ?? null, drag: st.drag, resize: st.resize, css: root.style.getPropertyValue("--og-cursor") }),
    setTable(t, d) { table = t; dir = d; st.key = undefined; apply(); },
    stop() {
      for (const [n, f, c] of [["pointerdown", onDown, true], ["pointermove", onMove, true], ["pointerup", onUp, true], ["pointercancel", onUp, true]]) win.removeEventListener(n, f, c);
      win.removeEventListener("blur", onUp); off?.(); root.classList.remove("og-cursor"); root.style.removeProperty("--og-cursor");
    },
  };
}
