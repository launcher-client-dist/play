// The icons beside the name plates' bars: the PvP skull by every player who has PvP on, and, by our own name only, the
// party's class bonus icon (world/partybonus.js: which, its picture and its words). The scene draws them
// (view/scene.js setPlateIcons); this file makes their pictures, tells the scene each frame, and shows the bonus
// icon's tooltip while the mouse is on it (a touch screen: a tap on it, for a few seconds).
// Everything is written with textContent.
import { partyBonusModel, partyBonusPixels, skullPixels, plateIconList, tipOver, ICON_W, ICON_H } from "../world/partybonus.js";
import { BONUS_DROP } from "../view/plates.js";

export const TIP_MS = 4000;   // a tapped icon's tooltip stays this long

// pixels ({w, h, data}) -> a canvas, each pixel u x u
export function pixelsCanvas(px, u, doc = document) {
  const c = doc.createElement("canvas");
  c.width = px.w * u; c.height = px.h * u;
  const g = c.getContext("2d");
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) {
    const i = (y * px.w + x) * 4;
    if (!px.data[i + 3]) continue;
    g.fillStyle = `rgb(${px.data[i]},${px.data[i + 1]},${px.data[i + 2]})`;
    g.fillRect(x * u, y * u, u, u);
  }
  return c;
}

export class PlateIcons {
  // root: the world's element; view: view/scene.js's; world: () => the session's world
  constructor(root, view, world, { lang = "en", touch = false } = {}) {
    Object.assign(this, { root, view, world, lang, touch });
    this.skull = null;      // the skull's pixels, once the icons' atlas came
    this.mouse = null; this.until = 0; this.shown = null;
    this.box = document.createElement("div");
    this.box.className = "og-tip og-tip-titled og-tip-plate";
    this.box.hidden = true;
    this.box.setAttribute("role", "tooltip");
    root.append(this.box);
    const c = view.canvas;
    c.addEventListener("mousemove", (ev) => { this.mouse = { x: ev.clientX, y: ev.clientY }; });
    c.addEventListener("mouseleave", () => { this.mouse = null; });
    c.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "mouse") return;
      this.until = this.over({ x: ev.clientX, y: ev.clientY }) ? Date.now() + TIP_MS : 0;
    });
  }

  // the icons' atlas (the assets' ui/icons.png and its index): the white skull's picture comes from it
  setAtlas(img, index) {
    const r = index?.conditions?.whiteSkull;
    if (!img || !Array.isArray(r) || r[2] !== ICON_W || r[3] !== ICON_H) return;
    try {
      const c = document.createElement("canvas");
      c.width = r[2]; c.height = r[3];
      const g = c.getContext("2d");
      g.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
      this.skull = skullPixels(g.getImageData(0, 0, r[2], r[3]).data);
    } catch (err) { this.skull = null; }
  }

  // each frame, after the scene has its creatures: every drawn player's icons (list: the frame's entities)
  tick(list) {
    const w = this.world();
    if (!w) return;
    const model = partyBonusModel(w.partyBonus, this.lang);
    for (const e of list) {
      if (e.kind !== "me" && e.kind !== "player") continue;
      const mine = e.kind === "me";
      const flags = mine ? w.me?.conditions : w.creatures.get(e.id)?.conditions;
      const icons = plateIconList(flags, mine ? model : null, { skull: !!this.skull, drop: BONUS_DROP });
      const key = icons.map((i) => i.key).join("|");
      this.view.setPlateIcons?.(e.id, key || null, key ? (u) => icons.map((i) => ({ ...i,
        canvas: pixelsCanvas(i.kind === "skull" ? this.skull : partyBonusPixels(model), u) })) : null);
    }
    this.model = model;
    this.tip(w);
  }

  // the bonus icon under a point of the page, or null
  over(p) {
    const w = this.world();
    if (!p || !w || !this.model) return null;
    const cr = this.view.canvas.getBoundingClientRect();
    const x = p.x - cr.left, y = p.y - cr.top;
    return (this.view.plateIconsOf?.(w.meId) || []).find((i) => i.key.startsWith("bonus:") && x >= i.x && x < i.x + i.w && y >= i.y && y < i.y + i.h) || null;
  }

  tip(w) {
    let icon = this.over(this.mouse);
    if (!icon && this.until > Date.now() && this.model) icon = (this.view.plateIconsOf?.(w.meId) || []).find((i) => i.key.startsWith("bonus:")) || null;
    if (!icon) { if (!this.box.hidden) { this.box.hidden = true; this.shown = null; } return; }
    if (this.shown !== this.model.key) {
      this.shown = this.model.key;
      this.box.replaceChildren(...[this.model.title, ...this.model.lines].map((t) => { const d = document.createElement("div"); d.className = "og-tip-line"; d.textContent = t; return d; }));
    }
    this.box.hidden = false;
    const cr = this.view.canvas.getBoundingClientRect(), rr = this.root.getBoundingClientRect();
    const at = tipOver({ x: icon.x + cr.left - rr.left, y: icon.y + cr.top - rr.top, w: icon.w, h: icon.h },
      { w: this.box.offsetWidth, h: this.box.offsetHeight }, { w: rr.width, h: rr.height });
    this.box.style.left = `${at.left}px`; this.box.style.top = `${at.top}px`;
  }
}
