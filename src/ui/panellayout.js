// A phone's screen layout, editable: every panel can be moved and resized, and the layout is kept on the device per
// orientation. The default layout stays what style.css gives (nothing is changed until a panel is edited); an edited panel
// gets inline overrides, and "reset layout" removes them all. While the layout is being edited each panel wears an overlay
// (drag it to move, the corner grip to resize) so a tap in the game never moves a panel by accident.
//   - flow panels (the chat and its NPC dialog, the Battle List, the windows) resize their box and scroll inside;
//   - fixed-grid panels (the equipment, the minimap, the hotbar, the containers) resize as one picture, by a scale.
// The kept shapes are checked on load: kept inside the screen, a minimum size, a scale between SCALE_MIN and SCALE_MAX.
import { clampRect, keyFor, orientationOf } from "./movable.js";

export const SCALE_MIN = 0.6, SCALE_MAX = 1.8;
const MIN = { w: 150, h: 90 };

// what can be edited: id -> selector, mode, minimum size (the page's panels, and the camera's turn buttons and stick; the modals, the
// options window, the buttons' columns, the stick and the bars are not in it: they are small, or must stay where they can be
// reached)
export const PANELS = [
  // (first: their overlays lie under every panel's, so a panel moved over the small camera controls keeps its own grip on top)
  { id: "turn", sel: ".turn-buttons", mode: "scale" },
  { id: "camstick", sel: ".cam-stick", mode: "scale" },
  { id: "potions", sel: ".potion-slots", mode: "scale" },
  { id: "attack", sel: ".attack-button", mode: "scale" },
  { id: "chat", sel: ".chat", mode: "box", min: { w: 200, h: 110 } },
  { id: "battle", sel: ".battle-panel", mode: "box", min: { w: 150, h: 80 } },
  { id: "quests", sel: ".quests-panel", mode: "box" },
  { id: "skills", sel: ".skills-panel", mode: "box" },
  { id: "stats", sel: ".stats-panel", mode: "box" },
  { id: "shop", sel: ".shop-panel", mode: "box" },
  { id: "friends", sel: ".friends-panel", mode: "box" },
  { id: "rank", sel: ".rank-panel", mode: "box" },
  { id: "trade", sel: ".trade-panel", mode: "box" },
  { id: "house", sel: ".house-panel", mode: "box" },
  { id: "depot", sel: ".depot-panel", mode: "box" },
  { id: "equipment", sel: ".inv-panel", mode: "scale" },
  { id: "minimap", sel: ".hud-mapbox", mode: "scale" },
  { id: "hotbar", sel: ".hotbar", mode: "scale" },
];
// what can be hidden (the options' screen layout pane: a switch each; kept on the device for both orientations, back on a
// "reset layout"): id -> selector
export const HIDEABLE = { turn: ".turn-buttons", camstick: ".cam-stick", potions: ".potion-slots", attack: ".attack-button", skills: ".hotbar.touch" };
export const hideKey = (id) => `hide:${id}`;

export const panelKey = (id, orientation) => keyFor(`panel:${id}`, orientation);

// a kept shape made safe: inside the screen, not under the minimum size
export function validShape(shape, mode, view, min = MIN) {
  if (!shape || ![shape.x, shape.y].every(Number.isFinite)) return null;
  if (mode === "scale") {
    const s = Math.max(SCALE_MIN, Math.min(SCALE_MAX, Number.isFinite(shape.s) ? shape.s : 1));
    return { x: shape.x, y: shape.y, s };
  }
  if (![shape.w, shape.h].every(Number.isFinite)) return null;
  const r = clampRect({ x: shape.x, y: shape.y, w: Math.max(min.w, shape.w), h: Math.max(min.h, shape.h) }, view, 0);
  return { x: r.x, y: r.y, w: r.w, h: r.h };
}

const T = {
  pt: { edit: "Editar layout", reset: "Restaurar layout", done: "Pronto", hint: "Arraste um painel para mover; o canto muda o tamanho.", turn: "Botões de girar a câmera", camstick: "Joystick da câmera", walkstick: "Joystick de andar", potions: "Espaços de poção", attack: "Botão de ataque", skills: "Botões de habilidade" },
  en: { edit: "Edit layout", reset: "Reset layout", done: "Done", hint: "Drag a panel to move it; the corner resizes it.", turn: "Camera turn buttons", camstick: "Camera stick", walkstick: "Walk stick", potions: "Potion slots", attack: "Attack button", skills: "Skill buttons" },
  es: { edit: "Editar diseño", reset: "Restablecer diseño", done: "Listo", hint: "Arrastra un panel para moverlo; la esquina cambia el tamaño.", turn: "Botones para girar la cámara", camstick: "Joystick de cámara", walkstick: "Joystick de caminar", potions: "Ranuras de poción", attack: "Botón de ataque", skills: "Botones de habilidad" },
  zh: { edit: "编辑布局", reset: "重置布局", done: "完成", hint: "拖动面板来移动；拖动角落来调整大小。", turn: "镜头旋转按钮", camstick: "镜头摇杆", walkstick: "移动摇杆", potions: "药水栏位", attack: "攻击按钮", skills: "技能按钮" },
};

export class PanelLayout {
  // root: the world's element; store: movable.js's layoutStore; movable: the containers' manager (their place and scale
  // are its); on(): whether the phone layout applies now
  constructor({ root, store, movable = null, lang = "pt", orientation = () => orientationOf(innerWidth, innerHeight), on = () => true, onEdit = () => {} }) {
    Object.assign(this, { root, store, movable, orientation, on, onEdit });
    this.W = T[lang] || T.en;
    this.editing = false;
    this.applied = new Map();      // element -> the orientation its shape was applied for
    this.layer = document.createElement("div");
    this.layer.className = "pl-layer";
    this.layer.hidden = true;
    this.bar = document.createElement("div");
    this.bar.className = "pl-bar og-panel";
    const done = document.createElement("button"); done.type = "button"; done.className = "og-btn og-btn-small"; done.textContent = this.W.done; done.onclick = () => this.edit(false);
    const reset = document.createElement("button"); reset.type = "button"; reset.className = "og-btn og-btn-small"; reset.textContent = this.W.reset; reset.onclick = () => this.reset();
    this.bar.append(reset, done);   // (the hint is in the options pane: a short bar covers the least)
    this.layer.append(this.bar);
    root.append(this.layer);
    this.overlays = new Map();     // key -> {box, el}
    this.timer = setInterval(() => this.tick(), 400);
    addEventListener("resize", () => this.tick(true));
  }
  bounds() { const r = this.root.getBoundingClientRect(); return { w: r.width, h: r.height, x: r.left, y: r.top }; }
  entries() {
    const out = [];
    for (const p of PANELS) {
      const el = this.root.querySelector(p.sel);
      if (el) out.push({ key: p.id, el, mode: p.mode, min: p.min || MIN });
    }
    return out;
  }
  visible(el) { return !el.hidden && !el.closest("[hidden]") && el.getBoundingClientRect().width > 0; }
  // every panel's kept shape put on (once per orientation), each frame the layout may have changed under it
  tick(force = false) {
    this.showHidden();
    if (!this.on()) { if (this.applied.size) this.clearInline(); this.setEditing(false); return; }
    const o = this.orientation(), view = this.bounds();
    for (const e of this.entries()) {
      if (!force && this.applied.get(e.el) === o) continue;
      const shape = validShape(this.store.get(panelKey(e.key, o)), e.mode, view, e.min);
      // (a fixed-grid panel that is hidden now: its width is known only once it shows; it is put on then, the next tick)
      if (shape && e.mode === "scale" && e.el.offsetWidth === 0) { this.applied.delete(e.el); continue; }
      this.applied.set(e.el, o);
      this.unput(e.el);   // (the shape of the other orientation, or the stylesheet's own, measured afresh)
      if (shape) this.put(e, shape, view);
    }
    if (this.editing) this.draw();
  }
  // a shape on a panel: absolute at x, y (the root's pixels, set against the panel's own positioned parent), the box's size
  // or a scale; the stylesheet's right / bottom / transform / limits stepped aside
  put(e, shape, view = this.bounds()) {
    const el = e.el, parent = el.offsetParent || this.root, pr = parent.getBoundingClientRect();
    const st = el.style;
    // (a panel whose width the stylesheet gives by its left and right keeps that width: measured before they are set aside)
    if (e.mode === "scale" && el.dataset.plEdited !== "1") el.dataset.plW = String(el.offsetWidth);
    st.position = "absolute"; st.right = "auto"; st.bottom = "auto"; st.margin = "0"; st.maxHeight = "none"; st.maxWidth = "none";
    st.left = `${shape.x + view.x - pr.left}px`; st.top = `${shape.y + view.y - pr.top}px`;
    if (e.mode === "scale") { st.transform = shape.s !== 1 ? `scale(${shape.s})` : "none"; st.transformOrigin = "0 0"; st.width = el.dataset.plW ? `${el.dataset.plW}px` : ""; st.height = ""; }
    else { st.width = `${shape.w}px`; st.height = `${shape.h}px`; st.transform = "none"; st.overflowY = "auto"; }
    el.dataset.plEdited = "1";
    // a scale's shown size is known only once it is drawn: moved in so the whole panel is on the screen
    if (e.mode === "scale") {
      const r = this.rectOf(el);
      if (r.w > 0) {
        const c = clampRect(r, view, 0);
        if (Math.abs(c.x - r.x) > 0.5) st.left = `${parseFloat(st.left) + c.x - r.x}px`;
        if (Math.abs(c.y - r.y) > 0.5) st.top = `${parseFloat(st.top) + c.y - r.y}px`;
      }
    }
  }
  unput(el) {
    if (el.dataset.plEdited !== "1") return;
    for (const k of ["position", "left", "top", "right", "bottom", "margin", "maxHeight", "maxWidth", "width", "height", "transform", "transformOrigin", "overflowY"]) el.style[k] = "";
    delete el.dataset.plEdited; delete el.dataset.plW;
  }
  // a hideable piece: hidden (by the switch) or shown; only while the phone layout applies
  isHidden(id) { return !!this.store.get(hideKey(id)); }
  setHidden(id, off) {
    if (off) this.store.set(hideKey(id), true); else this.store.clear(hideKey(id));
    this.showHidden();
  }
  showHidden() {
    const on = this.on();
    for (const [id, sel] of Object.entries(HIDEABLE)) this.root.querySelector(sel)?.classList.toggle("pl-off", on && this.isHidden(id));
  }
  clearInline() { for (const el of this.applied.keys()) this.unput(el); this.applied.clear(); }
  // where a panel is now, in the root's pixels (what it shows on the screen)
  rectOf(el) { const r = el.getBoundingClientRect(), v = this.bounds(); return { x: r.left - v.x, y: r.top - v.y, w: r.width, h: r.height }; }

  edit(on = !this.editing) { this.setEditing(on); }
  setEditing(on) {
    if (on === this.editing) return;
    this.editing = on;
    this.layer.hidden = !on;
    if (this.movable) this.movable.locked = on;
    this.root.classList.toggle("layout-editing", on);
    if (!on) { for (const o of this.overlays.values()) o.box.remove(); this.overlays.clear(); }
    else {
      // (the overlays follow their panels every frame while editing: a panel that opens or moves is covered at once)
      const loop = () => { if (!this.editing) return; this.draw(); requestAnimationFrame(loop); };
      this.draw(); requestAnimationFrame(loop);
    }
    this.onEdit(on);
  }
  // an overlay on each visible panel (and each floating container): dragged = moved; the corner grip = resized
  draw() {
    const live = new Set();
    const list = this.entries().filter((e) => this.visible(e.el));
    if (this.movable) for (const [id, el] of this.movable.els) if (this.visible(el)) list.push({ key: `win${id}`, el, mode: "scale", min: MIN, win: id });
    for (const e of list) {
      live.add(e.key);
      let o = this.overlays.get(e.key);
      if (!o) { o = this.makeOverlay(e); this.overlays.set(e.key, o); this.layer.append(o.box); }
      o.e = e;
      const r = this.rectOf(e.el);
      Object.assign(o.box.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    }
    for (const [k, o] of [...this.overlays]) if (!live.has(k)) { o.box.remove(); this.overlays.delete(k); }
  }
  makeOverlay(e) {
    const box = document.createElement("div");
    box.className = "pl-box";
    const grip = document.createElement("div");
    grip.className = "pl-grip";
    box.append(grip);
    const o = { box, e };
    const begin = (ev, resize) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      ev.preventDefault(); ev.stopPropagation();
      const view = this.bounds(), cur = o.e, r0 = this.rectOf(cur.el), pid = ev.pointerId, x0 = ev.clientX, y0 = ev.clientY;
      const s0 = cur.win != null ? (this.movable.live.get(cur.win)?.s || 1) : (parseFloat(/scale\(([\d.]+)\)/.exec(cur.el.style.transform || "")?.[1]) || 1);
      const shapeAt = (dx, dy) => {
        if (!resize) return { x: r0.x + dx, y: r0.y + dy, w: r0.w, h: r0.h, s: s0 };
        if (cur.mode === "scale") {
          const k = Math.max((r0.w + dx) / r0.w, (r0.h + dy) / r0.h);
          return { x: r0.x, y: r0.y, s: Math.max(SCALE_MIN, Math.min(SCALE_MAX, s0 * k)) };
        }
        return { x: r0.x, y: r0.y, w: Math.max(cur.min.w, r0.w + dx), h: Math.max(cur.min.h, r0.h + dy) };
      };
      const apply = (sh, final) => {
        if (cur.win != null) { this.movable.setRect(cur.win, sh, final); return; }
        const safe = validShape(cur.mode === "scale" ? { x: sh.x, y: sh.y, s: sh.s } : sh, cur.mode, view, cur.min);
        if (!safe) return;
        if (cur.mode === "scale") { const sc = clampRect({ x: safe.x, y: safe.y, w: (r0.w / s0) * safe.s, h: (r0.h / s0) * safe.s }, view, 0); safe.x = sc.x; safe.y = sc.y; }
        this.put(cur, safe, view);
        if (final) this.store.set(panelKey(cur.key, this.orientation()), safe);
      };
      const mv = (m) => { if (m.pointerId === pid) { apply(shapeAt(m.clientX - x0, m.clientY - y0), false); this.draw(); } };
      const up = (m) => {
        if (m.pointerId !== pid) return;
        removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
        apply(shapeAt(m.clientX - x0, m.clientY - y0), true); this.draw();
      };
      addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    };
    box.addEventListener("pointerdown", (ev) => begin(ev, ev.target === grip));
    return o;
  }
  // every kept shape forgotten, every panel back to the stylesheet's place, the containers placed again
  reset() {
    this.store.clear();
    this.clearInline();
    this.movable?.reset();
    this.showHidden();
    this.onEdit(this.editing, true);
    this.tick(true);
  }
}
