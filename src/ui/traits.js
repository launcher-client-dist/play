// The trait tree (the desktop's Trait Tree window, N): the game's 140 traits in ten branches, each with its icon, the
// lines toward the traits it needs, its rank marks, and a tooltip with its name, its text and value, what it needs and
// what it cannot be taken with. A click learns the trait (the server answers with the new points and set); the page
// asks first, every time (the desktop asks for Shift held, its "safe point spending", while points remain; on a page and
// a phone the confirm stands in for it), and adds the desktop's warning before a trait that closes others in its
// branch. A trait that can't be learned says why, in the desktop's words. Reset (a paid charge) asks first too.
//
// Desktop: the whole tree on one board, dragged to move it, the mouse wheel and the +/- buttons zoom (the spacing grows;
// the icons grow up to two screen pixels a pixel). Phone (COMPACT_QUERY): the window fills the screen, one branch at a
// time (a strip of the ten branches' first icons), fitted to the screen; a long press shows the tooltip, a tap learns;
// the confirm covers the screen. The data (traits.json, traits.png) is the assets site's: an older site has none, and
// then the button never shows.
//
// While the season's world is the one open world (`season()`, world/seasontree.js's gate) the window draws the Season's
// tree instead, as the desktop does: its cells and places, its lines (the desktop's colours: one white line in a cell
// that is open or learned), its new icons, the "?" buttons beside the cells that have one (hover or tap: their text),
// and the server's rule for what can be learned (a trait not offered yet says so, and nothing is sent).
import { TraitTree, fillText, lineEnds } from "../world/traits.js";
import { SeasonTraitTree, seasonData } from "../world/seasontree.js";
import { unlockTrait, resetTraits, MSG_TRAITS_RESET, MSG_CANT_RESET_TRAITS, TRAIT_RESET_ITEM } from "../net/traitrecs.js";
import { setBadge, isIconized } from "./menu.js";
import { wordsFor } from "./words.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { closeX } from "./closex.js";

export const COMPACT_QUERY = "(max-width: 767px), (max-height: 500px) and (orientation: landscape)";
const LONG_PRESS_MS = 450;
// the title's colour by the cell's look (the desktop's), and the next value's
export const LOOK_COLOR = { locked: "#fa6a0a", open: "#ffd541", maxed: "#a6fcdb" };
export const NEXT_COLOR = "#9cdb43";

export const WORDS = {
  pt: { button: "Talentos", close: "Fechar", learn: "Aprender", cancel: "Cancelar", rank: "Nível", needs: "Precisa de",
    excludes: "Não combina com", refused: "Não foi possível aprender.", zoomIn: "Aproximar", zoomOut: "Afastar",
    hintDesk: "Arraste para mover, roda do mouse para aproximar; passe o mouse num talento para ver, clique para aprender",
    hintPhone: "Toque num talento para aprender; segure para ver",
    hintTablet: "Arraste para mover, + e − para aproximar; toque num talento para aprender, segure para ver", charges: "disponíveis", resetGo: "Reiniciar",
    branches: { sword: "Espada", axe: "Machado", glove: "Luvas", orb: "Orbe", dagger: "Adaga", staff: "Cajado", bow: "Arco",
      shield: "Escudo", heavyarmor: "Armadura pesada", lightarmor: "Armadura leve" } },
  en: { button: "Traits", close: "Close", learn: "Learn", cancel: "Cancel", rank: "Rank", needs: "Needs",
    excludes: "Can't be taken with", refused: "It could not be learned.", zoomIn: "Zoom in", zoomOut: "Zoom out",
    hintDesk: "Drag to move, mouse wheel to zoom; hover a trait to read it, click to learn",
    hintPhone: "Tap a trait to learn it; hold to read it",
    hintTablet: "Drag to move, + and − to zoom; tap a trait to learn it, hold to read it", charges: "available", resetGo: "Reset",
    branches: { sword: "Sword", axe: "Axe", glove: "Gloves", orb: "Orb", dagger: "Dagger", staff: "Staff", bow: "Bow",
      shield: "Shield", heavyarmor: "Heavy armor", lightarmor: "Light armor" } },
  es: { button: "Talentos", close: "Cerrar", learn: "Aprender", cancel: "Cancelar", rank: "Nivel", needs: "Necesita",
    excludes: "No se combina con", refused: "No se pudo aprender.", zoomIn: "Acercar", zoomOut: "Alejar",
    hintDesk: "Arrastra para mover, rueda del ratón para acercar; pasa el ratón sobre un talento para verlo, haz clic para aprenderlo",
    hintPhone: "Toca un talento para aprenderlo; mantén pulsado para verlo",
    hintTablet: "Arrastra para mover, + y − para acercar; toca un talento para aprenderlo, mantén pulsado para verlo", charges: "disponibles", resetGo: "Reiniciar",
    branches: { sword: "Espada", axe: "Hacha", glove: "Guantes", orb: "Orbe", dagger: "Daga", staff: "Bastón", bow: "Arco",
      shield: "Escudo", heavyarmor: "Armadura pesada", lightarmor: "Armadura ligera" } },
  zh: { button: "天赋", close: "关闭", learn: "学习", cancel: "取消", rank: "等级", needs: "需要",
    excludes: "不能与之同时选择", refused: "无法学习。", zoomIn: "放大", zoomOut: "缩小",
    hintDesk: "拖动来移动，滚动鼠标滚轮来缩放；把鼠标悬停在天赋上查看说明，点击学习",
    hintPhone: "点击天赋来学习；长按查看说明",
    hintTablet: "拖动来移动，用 + 和 − 缩放；点击天赋来学习，长按查看说明", charges: "可用", resetGo: "重置",
    branches: { sword: "剑", axe: "斧", glove: "手套", orb: "法球", dagger: "匕首", staff: "法杖", bow: "弓",
      shield: "盾", heavyarmor: "重甲", lightarmor: "轻甲" } },
};

// the icons' size in screen pixels per art pixel for a spacing k (a desktop: grows with the zoom up to 2; a phone: bigger
// for a finger, as far as the spacing leaves room)
export const pixelFor = (k, compact) => Math.min(2, Math.max(1, k * (compact ? 3 : 2)));
export const ZOOM = { min: 0.35, max: 3, step: 1.25 };
// a learn not answered with the trait held by then was refused (the server answers within a tick or two)
export const REFUSED_AFTER_MS = 2500;
// whether the traits gained answer the learn awaited: the key asked for (or another rank of its trait) is now held
export const learned = (pending, gained) => !!pending && gained.some((k) => k === pending.key || (pending.tree && pending.tree.baseOf(k) === pending.base));
// the room kept around the outer cells for an icon of p screen pixels a pixel (half an icon and its rank marks)
export const padFor = (p) => Math.ceil(14 * p + 6);

// where each cell's centre goes on the board (screen pixels), for spacing k: the scene's y up becomes the screen's down;
// `pad` keeps the outer icons inside
export function layout(cells, k, pad) {
  const box = TraitTree.box(cells);
  const at = new Map(cells.map((c) => [c.id, [(c.x - box.x0) * k + pad, (box.y1 - c.y) * k + pad]]));
  return { at, w: (box.x1 - box.x0) * k + 2 * pad, h: (box.y1 - box.y0) * k + 2 * pad };
}
// the spacing that fits these cells in w x h with `pad` px kept around them (layout's pad)
export function fitSpacing(cells, w, h, pad) {
  const box = TraitTree.box(cells);
  return Math.max(0.05, Math.min((w - 2 * pad) / Math.max(1, box.x1 - box.x0), (h - 2 * pad) / Math.max(1, box.y1 - box.y0)));
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; if (fn) b.onclick = fn; return b; };

export class TraitWindow {
  // root: the world's element; s: the GameSession; ui: loadUi()'s (its folder holds traits.json and traits.png)
  constructor(root, s, { ui, lang = "pt", toolbar = null, send = (recs) => s.conn.send(recs), fetchImpl = (...a) => fetch(...a),
    say = () => {}, season = () => false } = {}) {
    Object.assign(this, { root, s, ui, send, say, season });
    this.lang = lang === "pt" || lang === "es" || lang === "zh" ? lang : "en";
    this.W = wordsFor(WORDS, this.lang);
    this.sent = [];
    this.tree = null;
    this.charges = 0;
    this.pending = null;      // {key, base, at}: a learn sent, its answer awaited
    this.flash = null;        // the base just learned (its glow)
    this.branch = null;       // a phone's branch on show
    this.zoom = null;         // a desktop's spacing (null: fitted at the first open)
    this.pan = [0, 0];
    this.mq = typeof matchMedia === "function" ? matchMedia(COMPACT_QUERY) : null;
    this.button = btn("traits-button og-btn og-btn-small og-outline", this.W.button, () => this.toggle());
    this.button.hidden = true;   // (until the tree's data is here)
    (toolbar || root).append(this.button);
    this.host = el("div", "tr-host");
    this.host.hidden = true;
    root.append(this.host);
    s.world.on((rec) => this.onRecord(rec));
    addEventListener("keydown", (ev) => {
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
      if (hotkeys().matches(ev, "openSkills") && this.tree) { this.toggle(); ev.preventDefault(); }
      else if (ev.key === "Escape" && this.open) { if (this.dialog) this.closeDialog(); else this.toggle(false); ev.preventDefault(); }
    });
    this.mq?.addEventListener?.("change", () => { if (this.open) this.build(); });
    addEventListener("resize", () => { if (this.open) this.place(); });
    if (ui?.dir) this.load(fetchImpl);
  }

  async load(fetchImpl) {
    try {
      const r = await fetchImpl(new URL("traits.json", this.ui.dir).href);
      if (!r.ok) return;
      this.data = await r.json();
      this.atlas = new URL("traits.png", this.ui.dir).href;
      this.classic = this.data;
      this.tree = new TraitTree(this.data);
      this.T = this.data.words[this.lang] || this.data.words.en;
      this.gate();
      // (the login came before this window: the world keeps its traits block and the account's items)
      const me = this.s.world.me || {};
      if (me.traits) this.tree.read(me.traits);
      this.charges = (me.accountItems || []).find(([t]) => t === TRAIT_RESET_ITEM)?.[1] || 0;
      this.button.hidden = false;
      this.drawButton();
    } catch (e) {
      console.warn("traits:", e.message);
    }
  }

  // the Season's tree or the classic one, by the gate (asked again at each open): the held traits and points kept
  gate() {
    if (!this.classic) return;
    let on = false;
    try { on = !!this.season(); } catch { on = false; }
    if (on === !!this.data.season) return;
    const held = this.tree?.held, points = this.tree?.points || 0;
    this.data = on ? (this.seasonCache ||= seasonData(this.classic)) : this.classic;
    this.tree = on ? new SeasonTraitTree(this.data) : new TraitTree(this.data);
    if (held) { this.tree.held = held; this.tree.points = points; }
    this.T = this.data.words[this.lang] || this.data.words.en;
    this.branch = null; this.zoom = null; this.moved = false;
  }

  get open() { return !this.host.hidden; }
  get compact() { return !!this.mq?.matches; }

  onRecord(rec) {
    if (rec.type === "EnterGame") {
      this.charges = (rec.accountItems || []).find(([t]) => t === TRAIT_RESET_ITEM)?.[1] || 0;
      this.pending = null;
    }
    if (rec.type === "UpdateAccountItems") { this.charges = rec.items.find(([t]) => t === TRAIT_RESET_ITEM)?.[1] || 0; this.redraw(); }
    if (rec.type === "EnterGame" || rec.type === "UpdateStats") {
      if (!this.tree) return;
      const had = new Set(this.tree.held);
      if (!this.tree.read(rec.traits) && !this.pending) return;
      const gained = [...this.tree.held].filter((k) => !had.has(k));
      // (only the trait asked for answers the learn: any other UpdateStats - a stat point, a regeneration tick - leaves it
      // waiting; the server's refusal changes nothing, so the timeout says it)
      if (learned(this.pending, gained)) { this.flash = this.pending.base; this.line(""); this.pending = null; }
      this.drawButton();
      this.redraw();
    }
    if (rec.type === "Message" && this.T) {
      if (rec.kind === MSG_TRAITS_RESET) { this.line(this.T.ui.didReset, "good"); this.say(this.T.ui.didReset); }
      if (rec.kind === MSG_CANT_RESET_TRAITS) {
        const t = rec.args?.[0]?.[1] === 0 ? this.T.ui.cantResetDual : this.T.ui.cantReset;
        this.line(t, "bad"); this.say(t);
      }
    }
  }

  drawButton() {
    const p = this.tree?.points || 0;
    this.button.classList.toggle("og-btn-gold", p > 0);
    setBadge(this.button, p > 0 ? `+${p}` : "");
    if (!isIconized(this.button)) this.button.textContent = p > 0 ? `${this.W.button} +${p}` : this.W.button;
  }

  toggle(on = !this.open) {
    if (!this.tree) return;
    if (on) this.gate();
    this.host.hidden = !on;
    this.button.classList.toggle("on", on);
    if (on) this.build(); else { this.closeDialog(); this.hideTip(); }
  }

  // ---- the window
  build() {
    const W = this.W, T = this.T.ui;
    this.compactNow = this.compact;
    this.win = el("div", `tr-win og-panel${this.compactNow ? " tr-compact" : ""}`);
    const head = el("div", "tr-head");
    this.pointsEl = el("span", "tr-points");
    // (a phone: the desktop's reset icon in place of its words, the room for the points)
    const sprite = this.compactNow && this.data.sprites?.reset;
    const reset = btn(`og-btn og-btn-small tr-reset${sprite ? " tr-reset-icon" : ""}`, sprite ? null : T.reset, () => this.askReset());
    if (sprite) reset.append(this.icon(sprite, 1.5));
    reset.title = T.reset; reset.setAttribute("aria-label", T.reset);
    const x = closeX(() => this.toggle(false), { cls: "tr-x", title: W.close });
    // (a phone: the points in the head, beside reset and close; a wider window: the title there, the points under it)
    if (this.compactNow) head.append(el("span", "tr-title", T.title), this.pointsEl, reset, x);
    else head.append(el("span", "tr-title", T.title), el("span", "tr-gap"), reset, x);
    this.view = el("div", "tr-view");
    this.board = el("div", "tr-board");
    this.view.append(this.board);
    this.statusEl = el("div", "tr-line");
    // (the hint by the pointer: a tablet shows the whole tree but is used with a finger)
    const finger = this.compactNow || (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
    const hint = el("div", "tr-hint", this.compactNow ? W.hintPhone : finger ? W.hintTablet : W.hintDesk);
    const parts = this.compactNow ? [head] : [head, this.pointsEl];
    if (this.compactNow) {
      this.tabs = el("div", "tr-tabs");
      this.branch ||= this.bestBranch();
      for (const b of this.data.branches) {
        const root = this.tree.branch(b).find((c) => c.root) || this.tree.branch(b)[0];
        const t = btn(`tr-tab${b === this.branch ? " on" : ""}`, null, () => { this.branch = b; this.hideTip(); this.build(); });
        t.dataset.branch = b; t.title = W.branches[b] || b; t.setAttribute("aria-label", W.branches[b] || b);
        t.append(this.icon(root.icon, 1.5, root.iconAtlas));
        this.tabs.append(t);
      }
      parts.push(this.tabs);
      // (a tap beside the cells puts the tooltip away)
      this.view.addEventListener("pointerdown", (ev) => { if (!ev.target.closest?.(".tr-cell")) this.hideTip(); });
    } else {
      const zoom = el("div", "tr-zoom");
      const zi = btn("og-btn og-btn-small", "+", () => this.zoomBy(ZOOM.step)); zi.title = W.zoomIn; zi.setAttribute("aria-label", W.zoomIn);
      const zo = btn("og-btn og-btn-small", "−", () => this.zoomBy(1 / ZOOM.step)); zo.title = W.zoomOut; zo.setAttribute("aria-label", W.zoomOut);
      zoom.append(zi, zo);
      this.view.append(zoom);
      this.wire();
    }
    parts.push(this.view, this.statusEl, hint);
    this.win.append(...parts);
    this.host.replaceChildren(this.win);
    this.dialog = null;
    this.place();
    // (the view's size settles once the fonts and the head are laid out, and changes with the window: placed again)
    this.ro?.disconnect();
    if (typeof ResizeObserver === "function") {
      let last = "";
      this.ro = new ResizeObserver(() => { const s = `${this.view.clientWidth}x${this.view.clientHeight}`; if (s !== last) { last = s; this.place(); } });
      this.ro.observe(this.view);
    }
    if (this.compactNow) this.tabs.querySelector(".tr-tab.on")?.scrollIntoView?.({ inline: "center", block: "nearest" });
  }

  // a phone's first branch: the one with the most traits held (the first with any point to spend otherwise)
  bestBranch() {
    let best = this.data.branches[0], n = -1;
    for (const b of this.data.branches) {
      const held = this.tree.branch(b).reduce((a, c) => a + this.tree.rankOf(c.id), 0);
      if (held > n) { n = held; best = b; }
    }
    return best;
  }

  // the board's cells for the current spacing (a phone: fitted to the view)
  place() {
    if (!this.win) return;
    const cells = this.compactNow ? this.tree.branch(this.branch) : this.tree.cells;
    const vw = this.view.clientWidth || 800, vh = this.view.clientHeight || 600;
    let k;
    if (this.compactNow) {
      // (the icons' size first, then the spacing that fits them; smaller icons when the spacing comes out short)
      k = fitSpacing(cells, vw, vh, padFor(2));
      const p = pixelFor(k, true);
      if (p < 2) k = fitSpacing(cells, vw, vh, padFor(p));
    } else {
      // (fitted to the view, again at each resize, until the player zooms or drags it)
      if (this.zoom == null || !this.moved) {
        this.zoom = Math.min(1, Math.max(ZOOM.min, fitSpacing(cells, vw, vh, padFor(1))));
        this.pan = null;
      }
      k = this.zoom;
    }
    this.k = k; this.p = pixelFor(k, this.compactNow);
    const pad = padFor(this.p);
    const L = layout(cells, k, pad);
    this.L = L;
    this.board.style.width = `${L.w}px`; this.board.style.height = `${L.h}px`;
    if (this.compactNow) {
      this.board.style.left = `${Math.max(0, (vw - L.w) / 2)}px`; this.board.style.top = `${Math.max(0, (vh - L.h) / 2)}px`;
    } else {
      if (!this.pan) this.pan = [(vw - L.w) / 2, (vh - L.h) / 2];
      this.board.style.transform = `translate(${Math.round(this.pan[0])}px, ${Math.round(this.pan[1])}px)`;
    }
    this.cells = cells;
    this.redraw();
  }

  icon(rect, p, atlas = null) {
    const s = el("span", "tr-icon");
    if (!rect) return s;
    // (the Season's new icons are in its own atlas)
    const own = atlas === "season" && this.data.seasonAtlas;
    const [x, y, w, h] = rect, [aw, ah] = own ? this.data.seasonAtlasSize : this.atlasSize();
    Object.assign(s.style, { width: `${w * p}px`, height: `${h * p}px`, backgroundImage: `url("${own ? this.data.seasonAtlas : this.atlas}")`,
      backgroundSize: `${aw * p}px ${ah * p}px`, backgroundPosition: `${-x * p}px ${-y * p}px` });
    return s;
  }
  atlasSize() { return this.data.atlas; }

  // every cell, line and mark drawn again (the state changed, or the spacing)
  redraw() {
    if (!this.open || !this.win) return;
    const t = this.tree, k = this.k, p = this.p, L = this.L;
    this.pointsEl.textContent = fillText(this.T.ui.points, t.points);
    this.pointsEl.classList.toggle("on", t.points > 0);
    const out = [];
    const thick = Math.max(2, Math.round(1.25 * p));
    for (const c of this.cells) {
      const [cx, cy] = L.at.get(c.id);
      const white = this.data.season ? t.whiteLine(c) : -1;
      for (const [i, ln] of c.lines.entries()) {
        const [[ax, ay], [bx, by]] = lineEnds(ln);
        const x0 = cx + ax * k, y0 = cy - ay * k, x1 = cx + bx * k, y1 = cy - by * k;
        const len = Math.hypot(x1 - x0, y1 - y0);
        const lit = this.data.season ? i === white : ln.to != null && t.holds(ln.to);
        const d = el("div", `tr-link${lit ? " lit" : ""}`);
        Object.assign(d.style, { left: `${(x0 + x1) / 2 - len / 2}px`, top: `${(y0 + y1) / 2 - thick / 2}px`, width: `${len}px`, height: `${thick}px`,
          transform: `rotate(${Math.atan2(y1 - y0, x1 - x0)}rad)` });
        out.push(d);
      }
    }
    for (const c of this.cells) {
      const st = t.state(c.id), [cx, cy] = L.at.get(c.id);
      const b = btn(`tr-cell tr-${st.look}${st.can && st.rank < st.max ? " can" : ""}${this.flash === c.id ? " flash" : ""}`);
      b.dataset.base = c.id;
      const name = this.T.traits[c.id]?.[0] || String(c.id);
      b.setAttribute("aria-label", `${name} ${st.rank}/${st.max}`);
      const ic = this.icon(c.icon, p, c.iconAtlas);
      b.append(ic);
      const w = (c.icon?.[2] || 22) * p, h = (c.icon?.[3] || 23) * p;
      Object.assign(b.style, { left: `${cx - w / 2}px`, top: `${cy - h / 2}px`, width: `${w}px`, height: `${h}px` });
      {
        const row = el("span", "tr-pips");
        for (let i = 0; i < st.max; i++) row.append(el("span", `tr-pip${i < st.rank ? " on" : ""}`));
        row.style.setProperty("--pp", `${Math.max(3, Math.round(2 * p))}px`);
        b.append(row);
      }
      if (!this.compactNow && k >= 1.2) b.append(el("span", "tr-name", name));
      this.wireCell(b, c.id);
      out.push(b);
    }
    // the Season's "?" buttons, each beside its cell (the cell's own units: they keep the icons' size)
    if (this.data.season) {
      for (const c of this.cells) {
        const text = this.T.info?.[c.id];
        if (!c.info || !text) continue;
        const [cx, cy] = L.at.get(c.id), sp = this.data.infoSprite;
        const w = (sp?.[2] || 10) * p, h = (sp?.[3] || 11) * p;
        const q = btn("tr-info");
        q.dataset.info = c.id;
        q.setAttribute("aria-label", "?");
        if (sp) q.append(this.icon(sp, p, "season")); else q.textContent = "?";
        Object.assign(q.style, { left: `${cx + c.info[0] * p - w / 2}px`, top: `${cy - c.info[1] * p - h / 2}px`, width: `${w}px`, height: `${h}px` });
        this.wireInfo(q, c.id);
        out.push(q);
      }
    }
    this.board.replaceChildren(...out);
    if (this.flash != null) { const f = this.flash; setTimeout(() => { if (this.flash === f) { this.flash = null; this.board.querySelector(`[data-base="${f}"]`)?.classList.remove("flash"); } }, 1200); }
    if (this.tipBase != null) this.showTip(this.tipBase);
    else if (this.tipInfo != null) this.showInfo(this.tipInfo);
  }

  // ---- pointer: a desktop's drag and wheel on the board; each cell's hover, click, long press
  wire() {
    const v = this.view;
    let drag = null;
    v.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || ev.target.closest(".tr-zoom")) return;   // (a mouse or a finger: a tablet drags the board too)
      drag = { x: ev.clientX, y: ev.clientY, pan: [...this.pan], moved: false, id: ev.pointerId };
    });
    v.addEventListener("pointermove", (ev) => {
      if (!drag) return;
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) { drag.moved = true; v.setPointerCapture?.(drag.id); v.classList.add("dragging"); this.hideTip(); }
      this.pan = [drag.pan[0] + dx, drag.pan[1] + dy];
      this.moved = true;
      this.board.style.transform = `translate(${Math.round(this.pan[0])}px, ${Math.round(this.pan[1])}px)`;
    });
    const end = () => { if (drag?.moved) { this.dragged = performance.now(); } drag = null; v.classList.remove("dragging"); };
    v.addEventListener("pointerup", end);
    v.addEventListener("pointercancel", end);
    v.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const r = v.getBoundingClientRect();
      this.zoomBy(ev.deltaY < 0 ? ZOOM.step : 1 / ZOOM.step, [ev.clientX - r.left, ev.clientY - r.top]);
    }, { passive: false });
  }

  // a new spacing, the point under `at` (the view's middle by default) kept where it is
  zoomBy(f, at = null) {
    const k0 = this.zoom, k1 = Math.min(ZOOM.max, Math.max(ZOOM.min, k0 * f));
    if (k1 === k0) return;
    const vw = this.view.clientWidth, vh = this.view.clientHeight;
    const [ax, ay] = at || [vw / 2, vh / 2];
    const pad0 = padFor(pixelFor(k0, false)), pad1 = padFor(pixelFor(k1, false));
    // the scene point under (ax, ay) before, and where it lands after: the pan moves it back
    const sx = (ax - this.pan[0] - pad0) / k0, sy = (ay - this.pan[1] - pad0) / k0;
    this.zoom = k1;
    this.moved = true;
    this.pan = [ax - pad1 - sx * k1, ay - pad1 - sy * k1];
    this.hideTip();
    this.place();
  }

  wireCell(b, base) {
    let press = null;
    b.addEventListener("pointerenter", (ev) => { if (ev.pointerType !== "touch") this.showTip(base); });
    b.addEventListener("pointerleave", (ev) => { if (ev.pointerType !== "touch" && this.tipBase === base) this.hideTip(); });
    b.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType !== "touch") return;
      press = { x: ev.clientX, y: ev.clientY, long: false };
      press.t = setTimeout(() => { press.long = true; this.showTip(base); navigator.vibrate?.(10); }, LONG_PRESS_MS);
    });
    b.addEventListener("pointermove", (ev) => { if (press && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 10) { clearTimeout(press.t); press = null; } });
    b.addEventListener("pointercancel", () => { if (press) clearTimeout(press.t); press = null; });
    b.addEventListener("contextmenu", (ev) => ev.preventDefault());
    b.addEventListener("click", (ev) => {
      if (this.dragged && performance.now() - this.dragged < 250) return;   // (the end of a drag: no click)
      if (press) { clearTimeout(press.t); const long = press.long; press = null; if (long) return; }
      ev.stopPropagation();
      this.press(base);
    });
  }

  // a "?" button: its text on hover (a finger: on a tap), never a learn
  wireInfo(q, base) {
    q.addEventListener("pointerenter", (ev) => { if (ev.pointerType !== "touch") this.showInfo(base); });
    q.addEventListener("pointerleave", (ev) => { if (ev.pointerType !== "touch" && this.tipInfo === base) this.hideTip(); });
    q.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    q.addEventListener("click", (ev) => { ev.stopPropagation(); this.showInfo(base); });
  }

  // ---- what a click does
  press(base) {
    if (this.pending) return;
    const v = this.tree.click(base);
    if (v.why === "pending") { this.line(this.T.pending, "bad"); return v; }
    if (v.why) {
      const T = this.T.ui;
      const names = v.names.map((b) => this.T.traits[b]?.[0] || String(b));
      const text = v.why === "noPoints" ? T.noPoints : v.why === "maxed" ? T.maxed : `${v.why === "blocked" ? T.blocked : T.needs} ${names.join(", ")}`;
      this.line(text, "bad");
      return v;
    }
    this.hideTip();
    this.confirmLearn(base, v);
    return v;
  }

  learn(base, key) {
    const rec = unlockTrait(key);
    this.sent.push(rec);
    this.pending = { key, base, at: Date.now(), tree: this.tree };
    this.send([rec]);
    const mine = this.pending;
    setTimeout(() => { if (this.pending === mine) { this.pending = null; this.line(this.W.refused, "bad"); } }, REFUSED_AFTER_MS);
  }

  confirmLearn(base, v) {
    const W = this.W, st = this.tree.state(base), [title, text] = this.T.traits[base] || [String(base), ""];
    const body = el("div", "tr-dlg-body");
    const top = el("div", "tr-dlg-top");
    const cell = this.data.cells.find((c) => c.id === base);
    top.append(this.icon(cell?.icon, 2));
    const nm = el("div", "tr-dlg-name", title); nm.style.color = LOOK_COLOR.open;
    const right = el("div", "tr-dlg-head");
    right.append(nm);
    if (st.max > 1) right.append(el("div", "tr-dlg-rank", `${W.rank} ${st.rank} → ${st.rank + 1} / ${st.max}`));
    top.append(right);
    body.append(top, el("div", "tr-dlg-text", fillText(text, st.row.number)));
    if (v.warn) body.append(el("div", "tr-dlg-warn", this.T.ui.warn));
    this.showDialog(body, W.learn, () => this.learn(base, v.send));
  }

  askReset() {
    const T = this.T.ui;
    const body = el("div", "tr-dlg-body");
    body.append(el("div", "tr-dlg-text", T.askReset), el("div", "tr-dlg-rank", `${T.resetItem}: ${this.charges} ${this.W.charges}`));
    this.showDialog(body, this.W.resetGo, () => { const r = resetTraits(); this.sent.push(r); this.send([r]); });
  }

  showDialog(body, okWord, ok) {
    this.closeDialog();
    const veil = el("div", "tr-veil");
    const dlg = el("div", "tr-dlg og-panel");
    dlg.setAttribute("role", "dialog");
    const row = el("div", "tr-dlg-buttons");
    const no = btn("og-btn tr-no", this.W.cancel, () => this.closeDialog());
    const yes = btn("og-btn og-btn-gold tr-yes", okWord, () => { this.closeDialog(); ok(); });
    row.append(no, yes);
    dlg.append(body, row);
    veil.append(dlg);
    veil.addEventListener("pointerdown", (ev) => { if (ev.target === veil) this.closeDialog(); });
    this.win.append(veil);
    this.dialog = veil;
    yes.focus?.();
  }
  closeDialog() { this.dialog?.remove(); this.dialog = null; }

  // the status line under the board (a refusal, the server's answer)
  line(text, kind = "") {
    if (!this.statusEl) return;
    this.statusEl.textContent = text || "";
    this.statusEl.className = `tr-line${kind ? " " + kind : ""}`;
    clearTimeout(this.lineT);
    if (text) this.lineT = setTimeout(() => { if (this.statusEl.textContent === text) this.statusEl.textContent = ""; }, 5000);
  }

  // ---- the tooltip: name (its look's colour), rank, text with its value (the next one beside it), needs, exclusions
  showTip(base) {
    if (!this.open || !this.win) return;
    this.line(""); // a tooltip opening clears the line under the board (an older refusal no longer stands beside it)
    const W = this.W, t = this.tree, st = t.state(base), [title, text] = this.T.traits[base] || [String(base), ""];
    const tip = this.tipEl || el("div", "tr-tip og-tipbox");
    tip.replaceChildren();
    const nm = el("div", "tr-tip-name", title); nm.style.color = LOOK_COLOR[st.look];
    tip.append(nm);
    if (st.max > 1) tip.append(el("div", "tr-tip-rank", `${W.rank} ${st.rank}/${st.max}`));
    const { now, next } = t.values(base);
    const body = el("div", "tr-tip-text", fillText(text, now));
    if (next != null) { const n = el("span", "tr-tip-next", ` → ${fillText("{0}", next)}`); n.style.color = NEXT_COLOR; body.append(n); }
    tip.append(body);
    const names = (keys) => [...new Set(keys.map((k) => t.baseOf(k)))].map((b) => this.T.traits[b]?.[0] || String(b));
    const row = st.row || {};
    if (st.rank === 0 && row.needs?.length) {
      const any = !row.excludes?.length && !row.multi;
      const list = names(row.needs);
      const d = el("div", `tr-tip-needs${st.can ? "" : " miss"}`, `${W.needs}: ${list.join(any ? " / " : ", ")}`);
      tip.append(d);
    }
    if (row.excludes?.length) tip.append(el("div", "tr-tip-excl", `${W.excludes}: ${names(row.excludes).join(", ")}`));
    // (a Season trait the server does not offer yet: the desktop's line in its warning red)
    if (this.data.season && row.pending && st.rank < st.max) tip.append(el("div", "tr-tip-pending", this.T.pending));
    this.tipEl = tip; this.tipBase = base; this.tipInfo = null;
    this.placeTip(tip, this.board.querySelector(`[data-base="${base}"]`));
  }

  // a "?" button's text, in the same box
  showInfo(base) {
    if (!this.open || !this.win) return;
    const tip = this.tipEl || el("div", "tr-tip og-tipbox");
    tip.replaceChildren(el("div", "tr-tip-text tr-tip-info", this.T.info?.[base] || ""));
    this.tipEl = tip; this.tipBase = null; this.tipInfo = base;
    this.placeTip(tip, this.board.querySelector(`[data-info="${base}"]`));
  }

  placeTip(tip, cellEl) {
    if (!tip.parentElement) this.win.append(tip);
    if (this.compactNow) { tip.classList.add("tr-sheet"); return; }
    if (!cellEl) return;
    const r = cellEl.getBoundingClientRect(), wr = this.win.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = r.right - wr.left + 10, y = r.top - wr.top;
    if (x + tw > wr.width - 8) x = r.left - wr.left - tw - 10;
    y = Math.max(8, Math.min(y, wr.height - th - 8));
    tip.style.left = `${Math.max(8, x)}px`; tip.style.top = `${y}px`;
  }
  hideTip() { this.tipEl?.remove(); this.tipEl = null; this.tipBase = null; this.tipInfo = null; }
}
