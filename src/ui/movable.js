// Windows a finger can move: where one opens by default, how it is dragged by its title bar, kept inside its layer, and
// where it stays (per window kind and per orientation, on the device). A small piece other panels can use: the pure
// functions (clampRect, placeAtSide, orientationOf, keyFor) and the Movable manager, which is bound to window KEYS, not
// to elements (a panel drawn again gets its element rebuilt: the position, and a drag in progress, carry over).
// A rect is {x, y, w, h} in the layer's own pixels (the layer is positioned by the page and inset by the safe area).

const MARGIN = 4;

// a rect kept inside bounds {w, h}: its size capped to the bounds first, then moved in
export function clampRect(r, b, margin = 0) {
  const w = Math.min(r.w, Math.max(0, b.w - 2 * margin)), h = Math.min(r.h, Math.max(0, b.h - 2 * margin));
  return { x: Math.max(margin, Math.min(r.x, b.w - margin - w)), y: Math.max(margin, Math.min(r.y, b.h - margin - h)), w, h };
}

export const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const orientationOf = (w, h) => (w > h ? "landscape" : "portrait");
export const keyFor = (kind, orientation) => `${kind}@${orientation}`;

// where a new window of `size` {w, h} opens: scanned from the `side` edge inward (x in steps of 8, y from the top down)
// for the first place that is clear of every `avoid` rect (the equipment, the bars, the buttons, the character) and of
// the windows already `taken`; failing that, clear of the soft ones only (`soft`: the character's box); failing that, a
// cascade (+24, +30) from the first place, so the windows stay apart
export function placeAtSide({ view, size, avoid = [], soft = [], taken = [], side = "left", margin = MARGIN }) {
  const w = Math.min(size.w, view.w - 2 * margin), h = Math.min(size.h, view.h - 2 * margin);
  const xs = [];
  for (let x = margin; x + w <= view.w - margin; x += 8) xs.push(x);
  if (side === "right") { xs.reverse(); xs.unshift(view.w - margin - w); }
  const ys = [];
  for (let y = margin; y + h <= view.h - margin; y += 8) ys.push(y);
  const scan = (blockers) => {
    for (const x of xs) for (const y of ys) {
      const r = { x, y, w, h };
      if (!blockers.some((b) => overlaps(r, b))) return r;
    }
    return null;
  };
  const hit = scan([...avoid, ...soft, ...taken]) || scan([...avoid, ...taken]);
  if (hit) return hit;
  // no room for it whole: it may lie over the other windows (never over `avoid`), a cascade step from each, so their
  // title bars stay in view
  const steps = taken.map((t) => ({ x: t.x + 24, y: t.y + 30, w, h }));
  for (const c of steps) {
    const r = clampRect(c, view, margin);
    if (!avoid.some((b) => overlaps(r, b)) && !taken.some((t) => Math.abs(t.x - r.x) < 12 && Math.abs(t.y - r.y) < 12)) return r;
  }
  const apart = (r) => !taken.some((t) => Math.abs(t.x - r.x) < 12 && Math.abs(t.y - r.y) < 12);
  for (const x of xs) for (const y of ys) { const r = { x, y, w, h }; if (!avoid.some((b) => overlaps(r, b)) && apart(r)) return r; }
  // (nothing at all clear: the edge itself)
  return clampRect({ x: side === "right" ? view.w : 0, y: margin + 30 * taken.length, w, h }, view, margin);
}

// the kept positions: a Map in memory, written through to localStorage when it works (every access in try/catch)
export function layoutStore(name = "og-float-layout", storage = (() => { try { return globalThis.localStorage; } catch { return null; } })()) {
  let mem = new Map();
  try { const raw = storage?.getItem(name); if (raw) mem = new Map(Object.entries(JSON.parse(raw))); } catch { /* none kept */ }
  const save = () => { try { storage?.setItem(name, JSON.stringify(Object.fromEntries(mem))); } catch { /* memory only */ } };
  return {
    get: (key) => mem.get(key) ?? null,
    set: (key, rect) => { mem.set(key, rect); save(); },
    // every key of one orientation (or all): forgotten, the defaults take over (the settings' "reset layout")
    clear: (suffix = "") => { for (const k of [...mem.keys()]) if (!suffix || k.endsWith(suffix)) mem.delete(k); save(); },
    keys: () => [...mem.keys()],
  };
}

export class Movable {
  // layer: the element the windows are placed in (position: relative or absolute); store: layoutStore(); orientation: () =>
  // "landscape" | "portrait"; avoid() / soft(): rects in the layer's pixels to keep clear of when a window opens;
  // side: "left" | "right" (or a function), where new windows open
  constructor({ layer, store, orientation = () => orientationOf(innerWidth, innerHeight), avoid = () => [], soft = () => [], side = () => "left", margin = MARGIN }) {
    Object.assign(this, { layer, store, orientation, avoid, soft, margin });
    this.sideOf = typeof side === "function" ? side : () => side;
    this.live = new Map();   // id -> the rect now (kept while the window's element is drawn again)
    this.els = new Map();    // id -> its element now
    this.drag = null;
    this.onMove = (ev) => this.move(ev);
    this.onUp = (ev) => this.end(ev);
  }
  bounds() { return { w: this.layer.clientWidth, h: this.layer.clientHeight }; }
  // a window's element in the layer: placed (its kept rect, or the default one) and its title bar made the handle
  attach(id, el, handle, kind) {
    this.els.set(id, el);
    el.dataset.floatKind = kind;
    const view = this.bounds();
    let rect = this.live.get(id);
    if (!rect) {
      const size = { w: el.offsetWidth, h: el.offsetHeight };
      const kept = this.store.get(keyFor(kind, this.orientation()));
      const taken = [...this.live.entries()].filter(([k]) => k !== id && this.els.has(k)).map(([, r]) => r);
      if (kept) {
        rect = clampRect({ x: kept.x, y: kept.y, w: size.w, h: size.h }, view, this.margin);
        // a second window of the same kind on the very place of the first: a cascade step away
        let n = 0;
        while (taken.some((t) => Math.abs(t.x - rect.x) < 12 && Math.abs(t.y - rect.y) < 12) && n++ < 12) rect = clampRect({ ...rect, x: rect.x + 24, y: rect.y + 30 }, view, this.margin);
      } else rect = placeAtSide({ view, size, avoid: this.avoid(), soft: this.soft(), taken, side: this.sideOf() });
      this.live.set(id, rect);
    }
    this.apply(id);
    handle.classList.add("float-handle");
    handle.addEventListener("pointerdown", (ev) => this.start(ev, id, kind));
  }
  apply(id) {
    const el = this.els.get(id), r = this.live.get(id);
    if (!el || !r) return;
    Object.assign(el.style, { position: "absolute", left: `${r.x}px`, top: `${r.y}px`, margin: "0" });
  }
  // a panel opened (the equipment, the depot, a shop): a window lying over it moves to the nearest clear place, for now
  // (the kept place of its kind is not changed)
  dodge() {
    const avoid = this.avoid(), view = this.bounds();
    for (const [id, r] of [...this.live]) {
      if (this.drag?.id === id || !avoid.some((b) => overlaps(r, b))) continue;
      const taken = [...this.live.entries()].filter(([k]) => k !== id).map(([, o]) => o);
      this.live.set(id, placeAtSide({ view, size: r, avoid, soft: [], taken, side: this.sideOf(), margin: this.margin }));
      this.apply(id);
    }
  }
  // a window gone (closed): its place is forgotten (the kind's kept place stays)
  prune(ids) {
    for (const id of [...this.live.keys()]) if (!ids.has(id)) { this.live.delete(id); this.els.delete(id); }
  }
  // the layer's size or the orientation changed: every window kept inside again (a turn: each takes its kind's place
  // for the new orientation when one is kept, else stays clamped where it was)
  reclamp(turned = false) {
    const view = this.bounds();
    for (const [id, r] of this.live) {
      const el = this.els.get(id), kind = el?.dataset.floatKind;
      const kept = turned && kind ? this.store.get(keyFor(kind, this.orientation())) : null;
      const size = { w: el?.offsetWidth || r.w, h: el?.offsetHeight || r.h };
      this.live.set(id, clampRect({ x: kept ? kept.x : r.x, y: kept ? kept.y : r.y, ...size }, view, this.margin));
      this.apply(id);
    }
  }
  start(ev, id, kind) {
    if (ev.button !== undefined && ev.button !== 0) return;
    if (ev.target.closest?.("button, a, input")) return;   // (minimize, close, up: their own presses)
    const r = this.live.get(id);
    if (!r) return;
    ev.preventDefault();
    this.end();
    this.drag = { id, kind, pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, r0: { ...r } };
    addEventListener("pointermove", this.onMove);
    addEventListener("pointerup", this.onUp);
    addEventListener("pointercancel", this.onUp);
  }
  move(ev) {
    const d = this.drag;
    if (!d || ev.pointerId !== d.pid) return;
    const el = this.els.get(d.id);
    const size = { w: el?.offsetWidth || d.r0.w, h: el?.offsetHeight || d.r0.h };
    this.live.set(d.id, clampRect({ x: d.r0.x + ev.clientX - d.x0, y: d.r0.y + ev.clientY - d.y0, ...size }, this.bounds(), this.margin));
    this.apply(d.id);
  }
  end(ev) {
    const d = this.drag;
    if (!d || (ev && ev.pointerId !== d.pid)) return;
    this.drag = null;
    removeEventListener("pointermove", this.onMove);
    removeEventListener("pointerup", this.onUp);
    removeEventListener("pointercancel", this.onUp);
    const r = this.live.get(d.id);
    if (r && (r.x !== d.r0.x || r.y !== d.r0.y)) this.store.set(keyFor(d.kind, this.orientation()), { x: r.x, y: r.y });
  }
}
