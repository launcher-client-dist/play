// The Bestiary's window: the desktop's Bestiary, drawn from the server's state (world/bestiary.js reads it; its record
// net/bestiaryrec.js). Nothing here decides what the window shows: the tabs, the families, the cards, a monster's page,
// the milestones, the Profession Diary's professions and every word are the server's; the page only lays them out. What is
// the page's own is how it is looked at (the view, the scroll, the model's turn, the profession picked before Confirm) and
// the presses, each one line to the server, which answers with a record.
//
// The look is the desktop's: its 1180 x 830 window (the Market's kit: the game's 9-slice frames, its two fonts, the item
// pictures) at the desktop's own places, scaled down to fit the world's view:
//   - the frame: the title bar (the book, the title letter-spaced, the subtitle, the X), the tabs with done/total, the
//     milestones' button at the right;
//   - a tab of families (Monsters): the tab's banner (its outfit, goal, bar, legend, the tab reward), the families' tiles
//     (seven a row, centred: the crest in the family's colour, its name, done/total, one bar part a monster);
//   - a family: back, previous / next, the family's banner (the crest big, its bar, a part a monster, the "?" reward),
//     its cards;
//   - a flat tab (Nature, Bosses): the banner and one grid of cards (a card: the whole model, its name, kills, the three
//     stage parts, what is left; one not seen yet dark with a "?"; more than eight scroll);
//   - a page: back, previous / next, the model (a drag or its arrows turn it), the stage track, the rewards, the two stage
//     boxes, the Collection (a looted slot its item with a green ring, one not looted a black square with a white "?";
//     the slot under the pointer: the item's name, or "not discovered yet");
//   - the milestones: the banner, the next reward, the list (received / next / locked / future rows);
//   - the Profession Diary: a window of its own (1000 x 720), the professions as cards, Cancel / Confirm.
// The Home teleport's cast bar (the server's home_cast) shows over the action bar whether the window is open or not; a
// refusal is the game's lower message.
//
// The button: in the toolbar (a phone: the Menu sheet's game group), shown once this connection's server has sent its
// list; a server without the Bestiary sends none, and nothing of it shows. Ctrl+B and the button open and close it;
// Escape goes back from a page or a family, else closes it; another of the kit's windows opening over it closes it.
import { HOME_SPELL, DRAG_PX, YAWS, CREST_W, CREST_H, entryParts, familyParts, crestUrl, bookUrl, homeUrl, helloDue, HELLO_LINE, fill } from "../world/bestiary.js";
import { TASK_PICS } from "../world/task.data.js";
import { itemName } from "../world/items.js";
import { FIT, COMPACT_QUERY } from "./market.js";
import { wordsFor } from "./words.js";

const K = 880 / 846;   // the desktop's mock pixels -> the kit's units (the Market's board: 880 units on 94% of the screen)
export const P = (v) => v * K;
export const BS_W = P(1180), BS_H = P(830), BD_W = P(1000), BD_H = P(720);
const MODE_NAME = ["closed", "the window", "the Diary"];   // (the console lines)
export const BS_COMPACT = `${COMPACT_QUERY}, (hover: none) and (pointer: coarse)`;
export const WORDS = {
  pt: { button: "Bestiário", close: "Fechar" },
  en: { button: "Bestiary", close: "Close" },
  es: { button: "Bestiario", close: "Cerrar" },
  zh: { button: "怪物图鉴", close: "关闭" },
};
// the colours (the desktop's: the Market's palette and the mocks' own)
export const C = { text: "#e8e8e8", dim: "#97a2a9", dim2: "#8a939a", cream: "#f2e5a1", gold: "#ffaa32", hot: "#fff1d0", amber: "#be7415", orange: "#f06923",
  ink: "#110e0e", split: "#2c2c2c", slot: "#272727", green: "#5daa3b", greenHi: "#8bdb5a", greenBg: "#243a1e", greenRing: "#4e8a34", warm: "#3a2812",
  amberRing: "#d08a1e", greyBg: "#2e2e2e", red: "#e0453a", track: "#141110", slateRing: "#5c7ca0", slateFill: "#222c3a", slateText: "#b0ceec",
  wine: "#5a1423", wineRing: "#b03a2a", model: "#1c1b1a", tipBg: "rgba(5, 5, 5, 0.8)" };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
// a box at board units (x, y, w, h) in its parent
function at(e, x, y, w, h) {
  const s = e.style;
  e.classList.add("bs-abs");
  s.left = `${x}px`; s.top = `${y}px`;
  if (w != null) s.width = `${w}px`;
  if (h != null) s.height = `${h}px`;
  return e;
}
const svgNS = "http://www.w3.org/2000/svg";
function svgPic(d, size, color, cls) {
  const s = document.createElementNS(svgNS, "svg");
  s.setAttribute("width", size); s.setAttribute("height", size); s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("class", cls);
  const p = document.createElementNS(svgNS, "path");
  p.setAttribute("d", d);
  if (cls.includes("bs-check")) { p.setAttribute("stroke", color); p.setAttribute("stroke-width", "3"); p.setAttribute("fill", "none"); } else p.setAttribute("fill", color);
  s.append(p);
  return s;
}
const check = (size = 16) => svgPic("M2 8l4 4 8-8", size, C.greenHi, "bs-check");
const star = (size = 18) => svgPic("M8 1l2.1 4.6 5 .5-3.8 3.4 1.1 5L8 12l-4.4 2.5 1.1-5L.9 6.1l5-.5z", size, "#ffd84a", "bs-star");
const lock = () => { const i = el("img", "bs-lock"); i.src = TASK_PICS.padlock?.src || ""; i.alt = ""; i.draggable = false; i.width = 14; i.height = 16; return i; };
const pixImg = (src, w, h, cls = "bs-px") => { const i = el("img", cls); i.src = src; i.alt = ""; i.draggable = false; i.style.width = `${w}px`; i.style.height = `${h}px`; return i; };

export class BestiaryWindow {
  // root: the world's element; toolbar: where its button goes; bestiary: world/bestiary.js's Bestiary; send(line): a line
  // to the server (speak 209); ui: loadUi()'s (itemIcon, iconAt); items: the item table; portrait(type, done, opts): a
  // monster's picture (opts.whole: the whole body, opts.turn: its turn); others(): the kit's other windows; lower(text):
  // the game's lower message; spellGroup(type): the cooldown group of a spell in the page's table (-1 none)
  constructor(root, toolbar, bestiary, { send = () => {}, ui = null, items = {}, lang = "pt", portrait = () => null, others = () => [], lower = () => {},
    spellGroup = () => -1, now = () => performance.now() } = {}) {
    Object.assign(this, { root, b: bestiary, send, ui, items, lang, portrait, others, lower, spellGroup, now });
    this.L = bestiary.look; this.S = bestiary.state;
    this.W = wordsFor(WORDS, lang);
    this.mode = 0;   // 0 hidden, 1 the window, 2 the Diary
    this.mq = typeof matchMedia === "function" ? matchMedia(BS_COMPACT) : null;
    this.compact = !!this.mq?.matches;
    this.mq?.addEventListener?.("change", () => { this.compact = this.mq.matches; this.render(); });
    this.host = el("div", "mk-host bs-host");
    this.host.hidden = true;
    this.board = el("div", "mk-root bs-root og-outline");
    this.board.setAttribute("role", "dialog");
    this.host.append(this.board);
    root.append(this.host);
    this.cast = el("div", "bs-cast og-outline");
    this.cast.hidden = true;
    this.cast.append(el("span", "bs-cast-fill"), el("span", "bs-cast-text"));
    root.append(this.cast);
    // a press under way holds any redraw (a kill's delta, a model drawn) until it is let go: a board rebuilt between the
    // press and the release loses the click
    this.board.addEventListener("pointerdown", () => { this.holding = true; this.holdAt = performance.now(); }, true);
    const letGo = () => { if (!this.holding) return; this.holding = false; if (this.held) setTimeout(() => { if (this.held && !this.holding) { this.held = false; this.render(); } }, 0); };
    addEventListener("pointerup", letGo, true); addEventListener("pointercancel", letGo, true);
    this.button = el("button", "bestiary-button og-btn og-btn-small og-outline", this.W.button);
    this.button.type = "button";
    this.button.hidden = !bestiary.has;
    this.button.onclick = () => this.toggle("the button");
    (toolbar || root).append(this.button);
    bestiary.on((what) => this.took(what));
    if (bestiary.has) this.took("list");
    this._keys = (ev) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") || document.activeElement?.isContentEditable;
      if (this.S.has && !typing && ev.ctrlKey && !ev.altKey && !ev.shiftKey && !ev.metaKey && (ev.key === "b" || ev.key === "B")) {
        ev.preventDefault(); ev.stopImmediatePropagation();
        this.setMode(this.mode === 1 ? 0 : 1, "Ctrl+B");
        return;
      }
      if (ev.key !== "Escape" || !this.mode) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (this.mode === 2) { this.L.diaryOpen = false; this.setMode(0, "Escape"); return; }   // (the Diary closes, refusing nothing)
      if (this.L.escape()) this.render(); else this.setMode(0, "Escape");
    };
    addEventListener("keydown", this._keys, true);
    addEventListener("resize", () => this.render());
  }
  get shown() { return this.mode !== 0; }
  word(k) { return this.L.word(k); }
  // a body the state took: the button once the list came, the Diary opening or closing, the cast bar, a redraw
  took(what) {
    if (what === "reset") { this.button.hidden = true; this.setMode(0, "a new connection"); this.helloSaid = false; this.cast.hidden = true; return; }
    if (what === "list") {
      this.button.hidden = false;
      this.button.title = this.word("bestiary.button");
      // the hello: after the connection's first list, once, when the page's spell table holds the Home teleport in its group
      if (helloDue(this.S.has, this.b.helloSaid, this.spellGroup(HOME_SPELL))) { this.b.helloSaid = true; this.send(HELLO_LINE); }
    }
    if (what === "diary" && this.L.diaryOpen) this.setMode(2, "the server's Diary");
    if (what === "diary_result" && this.mode === 2 && !this.L.diaryOpen) this.setMode(0, "the Diary's answer");
    if (what === "cast" && this.S.cast.state === "refused" && this.S.cast.text) this.lower(this.S.cast.text);   // (a refusal: one line, as the game's own)
    this.render();
  }

  // ---- open and close ----------------------------------------------------------------------------------------------
  toggle(by = "the menu") { this.setMode(this.mode === 1 ? 0 : 1, by); return this.shown; }
  open() { return this.setMode(1, "another window"); }
  close() { this.setMode(0, "another window of the kit opened"); }
  // on: 1 the window, 2 the Diary, 0 hidden; by: what did it (the console line)
  setMode(on, by = "?") {
    if (on === this.mode) return this.shown;
    if (on && !this.S.has) return false;
    if (on) for (const o of this.others()) if (o !== this) o?.close?.();
    const was = this.mode, at = performance.now();
    this.mode = on;
    this.host.hidden = !on;
    if (!on) { this.drag = null; if (was === 2) this.L.diaryOpen = false; }
    if (on === 1) for (const line of this.L.opened(this.now())) this.send(line);   // (the server's refresh; a family or a page asked again)
    this.render();
    console.info(on ? `bestiary: ${MODE_NAME[on]} opened by ${by} (${this.L.view})`
      : `bestiary: ${MODE_NAME[was]} closed by ${by} after ${((at - (this.openAt || at)) / 1000).toFixed(1)} s${this.unseen ? `; NOT on screen: ${this.unseen}` : ""}`);
    this.openAt = on ? at : 0; this.unseen = ""; this.seenAt = 0;
    return this.shown;
  }
  // open but not on screen: the host hidden, the board drawn at no size or off the page.
  // Checked once a second while open; a line in the console, and the board drawn and fitted again.
  seenCheck(t) {
    if (!this.mode || t - (this.seenAt || 0) < 1000) return;
    this.seenAt = t;
    const r = this.board.getBoundingClientRect?.(), { w, h } = this.screen();
    const why = this.host.hidden ? "the window's holder is hidden"
      : !r ? "" : r.width < 8 || r.height < 8 ? "the board has no size"
      : r.right < 8 || r.bottom < 8 || r.left > w - 8 || r.top > h - 8 ? "the board is off the page" : "";
    if (why && why !== this.unseen) { console.warn(`bestiary: open but not on screen: ${why} (board ${Math.round(r?.left ?? 0)},${Math.round(r?.top ?? 0)} ${Math.round(r?.width ?? 0)}x${Math.round(r?.height ?? 0)}): drawn again`); this.host.hidden = false; this.render(); }
    else if (!why && this.unseen) console.info(`bestiary: on screen again (it was: ${this.unseen})`);
    this.unseen = why;
  }
  // every frame (the app's): a press with no answer given up, the cast bar, another window of the kit over this one
  tick() {
    const now = this.now(), busy = this.L.busy || this.L.dbusy;
    this.L.tick(now);
    if (busy !== (this.L.busy || this.L.dbusy)) this.render();
    const bar = this.S.has ? this.L.castBar(now) : null;
    this.cast.hidden = !bar;
    if (bar) {
      this.cast.classList.toggle("red", bar.red);
      this.cast.firstChild.style.width = `${Math.round(bar.part * 100)}%`;
      if (this.cast.lastChild.textContent !== bar.label) this.cast.lastChild.textContent = bar.label;
    }
    if (this.mode && this.others().some((o) => o !== this && o?.shown)) this.setMode(0, "another window of the kit shows");
    this.seenCheck(performance.now());
  }
  // a press by its act (the desktop's: tab:<i>, ms, fam:<id>, card:<page>, back, fprev, fnext, pprev, pnext, rot:±1,
  // sk:<i>, d:ok, d:cancel, close) -> the line sent, or null
  press(act) {
    if (act === "close") { this.setMode(0, "the window's X"); return null; }
    if (act === "d:cancel") { this.L.diaryOpen = false; this.setMode(0, "the Diary's Cancel or X"); return null; }   // (Cancel sends nothing: the Diary stays in the bag)
    const view = this.L.view, line = this.L.press(act, this.now());
    if (line) this.send(line);
    if (act === "ms" || act.startsWith("tab:") || (act === "back" && view !== this.L.view)) this.scrollTop = 0;
    if (act.startsWith("rot:")) { this.turnModel(); return line; }
    this.render();
    return line;
  }

  // ---- drawing -------------------------------------------------------------------------------------------------------
  screen() { return { w: this.root.clientWidth || innerWidth, h: this.root.clientHeight || innerHeight }; }
  fit(W, H) {
    const { w, h } = this.screen();
    const k = this.compact ? Math.min(w / W, h / H) : Math.min(1, (w * FIT) / W, (h * FIT) / H);
    this.scale = k;
    this.board.style.transform = `translate(${Math.round((w - W * k) / 2)}px, ${Math.round((h - H * k) / 2)}px) scale(${k})`;
  }
  render() {
    if (!this.mode) return;
    if (this.holding && performance.now() - this.holdAt < 1500) { this.held = true; return; }
    this.held = false;
    const sc = this.board.querySelector(".bs-scroll");
    if (sc && this.drawnView === this.L.shown()) this.scrollTop = sc.scrollTop;
    this.tip = null;
    this.board.replaceChildren();
    const diary = this.mode === 2, W = diary ? BD_W : BS_W, H = diary ? BD_H : BS_H;
    this.board.style.width = `${W}px`; this.board.style.height = `${H}px`;
    this.board.classList.toggle("bs-diary", diary);
    try { if (diary) this.drawDiary(); else this.draw(); } catch (e) { console.error("bestiary:", e); }
    this.fit(W, H);
  }
  add(e) { this.board.append(e); return e; }
  // a line of text (one line, cut with an ellipsis; the whole text its title when cut)
  t(x, y, w, text, color = C.text, align = "left", cls = "", parent = this.board) {
    const e = at(el("span", `bs-t ${cls}`, text), x, y, w);
    e.style.color = color; if (align !== "left") e.style.textAlign = align;
    if (text) e.title = text;
    parent.append(e);
    return e;
  }
  btn(cls, act, x, y, w, h, kids, enabled = true, parent = this.board) {
    const b = at(el("button", cls), x, y, w, h);
    b.type = "button"; b.dataset.act = act; b.disabled = !enabled;
    b.append(...kids);
    b.addEventListener("click", (ev) => { ev.stopPropagation(); this.press(act); });
    parent.append(b);
    return b;
  }
  panel(x, y, w, h, fill, ring, parent = this.board, cls = "") {
    const e = at(el("div", `bs-panel ${cls}`), x, y, w, h);
    e.style.background = fill;
    if (ring) e.style.boxShadow = `inset 0 0 0 ${P(2)}px ${ring}`;
    parent.append(e);
    return e;
  }
  // a ring over a slot's frame (drawn over its edge, as the desktop's: an inset shadow would sit under the frame)
  ring(e, color) { e.style.outline = `${P(2)}px solid ${color}`; e.style.outlineOffset = `-${P(2)}px`; return e; }
  box(x, y, w, h, parent = this.board) { return parent.appendChild(at(el("div", "mk-box bs-box"), x, y, w, h)); }
  well(x, y, w, h, parent = this.board) { return parent.appendChild(at(el("div", "bs-well"), x, y, w, h)); }
  slot(x, y, w, h, parent = this.board) { return parent.appendChild(at(el("div", "mk-ibox bs-slot"), x, y, w, h)); }
  bar(x, y, w, h, part, color, parent = this.board) {
    const b = at(el("div", "bs-bar"), x, y, w, h), f = el("span", "bs-fill");
    f.style.width = `${Math.max(0, Math.min(1, part)) * 100}%`; f.style.background = color;
    b.append(f); parent.append(b);
    return b;
  }
  // a bar of parts (one a monster, or a card's three stages): complete green, in progress amber by its share, unseen dark
  parts(x, y, w, h, parts, parent = this.board) {
    const row = at(el("div", "bs-parts"), x, y, w, h);
    row.style.gap = `${P(4)}px`;
    for (const p of parts) {
      const s = el("span", "bs-part"), f = el("span", "bs-fill");
      if (p.state === "complete") { f.style.width = "100%"; f.style.background = C.green; }
      else if (p.state === "progress") { f.style.width = `${Math.max(0.06, p.share) * 100}%`; f.style.background = C.amber; }
      s.append(f); row.append(s);
    }
    parent.append(row);
    return row;
  }
  item(type, x, y, s, parent, dim = false) {
    if (!(type > 0)) return null;
    const box = at(el("span", "mk-ic bs-item"), x, y, s, s);
    if (dim) box.classList.add("dim");
    if (this.ui?.itemIcon && (!this.items || !Object.keys(this.items).length || this.items[String(type)]?.icon)) {
      const img = new Image(); img.src = this.ui.itemIcon(type); img.alt = ""; img.draggable = false; box.append(img);
    }
    parent.append(box);
    return box;
  }
  // an item's name: the English one, as every item name on the page (the team's rule); the server's when the table lacks it
  itemName(type, sent) { return this.items && this.items[String(type)] ? itemName(this.items, type, this.lang) : sent || ""; }
  // a monster's whole model, turned (its picture when drawn; the atlas's head meanwhile; tint: "dark" unseen, "shade" locked)
  actor(look, x, y, s, turn, parent, tint = "") {
    const box = at(el("span", `bs-actor ${tint}`), x, y, s, s);
    parent.append(box);
    if (look == null || look < 0) return box;
    box.dataset.key = `${look}/${turn}`;
    const url = this.portrait(look, (u) => this.fillActors(look, turn, u), { whole: true, turn });
    if (url) { box.append(pixImg(url, s, s, "bs-model")); return box; }
    const r = this.ui?.icons?.portraits?.[String(look)];
    const head = r ? this.ui.iconAt("portraits", r) : null;
    if (head) { head.classList.add("bs-head"); head.style.setProperty("--icon-k", String((s * 0.6) / Math.max(r[2], r[3]))); box.append(head); }
    return box;
  }
  // a picture drawn after the board: into every box of that model and turn (no redraw: a click in progress stays)
  fillActors(look, turn, url) {
    if (!url || !this.mode) return;
    for (const box of this.board.querySelectorAll(`.bs-actor[data-key="${look}/${turn}"]`)) {
      const s = parseFloat(box.style.width) || 64;
      box.replaceChildren(pixImg(url, s, s, "bs-model"));
    }
  }
  crest(icon, colour, state, x, y, scale, parent = this.board) { return parent.appendChild(at(pixImg(crestUrl(icon, colour, state), CREST_W * scale, CREST_H * scale, "bs-px bs-crest"), x, y)); }
  // the slate tag: its box fits its words
  tag(text, parent) {
    const e = el("span", "bs-tag", text);
    e.style.background = C.slateFill; e.style.boxShadow = `inset 0 0 0 ${P(2)}px ${C.slateRing}`; e.style.color = C.slateText;
    e.style.height = `${P(26)}px`; e.style.padding = `0 ${P(11)}px`;
    parent.append(e);
    return e;
  }

  draw() {
    const shown = this.L.shown();
    this.drawnView = shown;
    if (shown === "wait") { this.title(this.word("bestiary.title"), "", BS_W); this.t(0, BS_H / 2 - 12, BS_W, "...", C.cream, "center", "og-thick"); return; }
    this.frame();
    const tab = this.L.current();
    if (shown === "ms") this.milestones();
    else if (shown === "page") this.pageView();
    else if (shown === "family") this.familyView();
    else if (shown === "families") { this.tabBanner(tab); this.families(tab); }
    else { this.tabBanner(tab); this.well(P(12), P(218), BS_W - P(24), BS_H - P(12) - P(218)); this.cards(tab.ent, P(12), P(218), BS_W - P(24), BS_H - P(12) - P(218)); }
  }
  // ---- the frame: the title bar, the tabs, the milestones' button ----
  title(title, sub, W) {
    // (a row: the book, the title in capitals letter-spaced, the subtitle dim, the X at the right)
    const y = P(12), h = P(32), bar = at(el("div", "bs-titlebar"), P(12), y, W - P(24), h);
    bar.append(pixImg(bookUrl(), 14, 15));
    const name = el("span", "bs-name og-thick", String(title || "").toLocaleUpperCase(this.lang === "zh" ? "en" : this.lang));
    name.style.color = C.cream;
    bar.append(name);
    const s = el("span", "bs-sub", sub || ""); s.style.color = C.dim; if (sub) s.title = sub;
    bar.append(s);
    const x = el("button", "og-x mk-x bs-x");
    x.type = "button"; x.setAttribute("aria-label", this.W.close); x.dataset.act = "close";
    x.addEventListener("click", (ev) => { ev.stopPropagation(); this.press(this.mode === 2 ? "d:cancel" : "close"); });
    bar.append(x);
    this.add(bar);
  }
  frame() {
    this.title(this.word("bestiary.title"), this.word("bestiary.subtitle"), BS_W);
    const y = P(56), h = P(38), L = this.L;
    this.S.tabs.forEach((t, i) => {
      const on = L.view !== "ms" && i === L.tab;
      const b = this.btn(`bs-tabb${on ? " on" : ""}`, `tab:${i}`, P(14) + i * P(184), y, P(176), h, [el("span", "bs-tl", t.label), el("span", "bs-tc", this.L.fill("tab.count", { a: t.done, b: t.total }))]);
      if (on) { b.style.background = C.wine; b.style.boxShadow = `inset 0 0 0 ${P(2)}px ${C.wineRing}`; }
    });
    const mw = P(226), mx = BS_W - P(14) - mw, on = L.view === "ms", ms = this.S.ms;
    const m = this.btn(`bs-tabb bs-msb${on ? " on" : ""}`, "ms", mx, y, mw, h, [star(18), el("span", "bs-ml", this.word("milestones.button")), el("span", "bs-tc", this.L.fill("milestones.count", { n: ms ? ms.done : 0 }))]);
    if (on) { m.style.background = C.wine; m.style.boxShadow = `inset 0 0 0 ${P(2)}px ${C.wineRing}`; }
  }
  // ---- the tab's banner ----
  tabBanner(t) {
    this.box(P(12), P(106), BS_W - P(24), P(100));
    const bx = P(24), by = P(114), bw = P(76), bh = P(84), slot = this.slot(bx, by, bw, bh);
    if (t.outfit.look >= 0) this.actor(t.outfit.look, 0, (bh - bw) / 2, bw - P(12), 0, slot, t.outfit.known ? "" : "shade");
    if (t.outfit.look < 0 || !t.outfit.known) this.t(bx, by + (bh - 24) / 2, bw, "?", C.dim, "center", "og-thick");
    const row = at(el("div", "bs-row"), P(117), P(122), P(840) - P(117), 24);
    const n = el("span", "og-thick", t.label); n.style.color = C.cream;
    const g = el("span", "bs-rowdim", this.word("banner.goal")); g.style.color = C.dim; g.style.marginLeft = `${P(14)}px`;
    row.append(n, g); this.add(row);
    this.bar(P(118), P(150), P(720), P(24), t.total > 0 ? t.done / t.total : 0, C.amber);
    this.t(P(118), P(150) + (P(24) - 20) / 2, P(720), this.L.fill("banner.progress", { a: this.L.num(t.done), b: this.L.num(t.total) }), C.text, "center");
    this.t(P(118), P(182), P(740), this.word("banner.legend"), C.dim);
    const rx = P(861);
    this.t(rx, P(118), P(290), this.word("banner.prize"), C.text);
    const ob = at(el("span", "bs-chip", t.outfit.label), rx, P(142), null, P(30));
    ob.style.maxWidth = `${P(290)}px`; ob.style.background = "#3a2410"; ob.style.boxShadow = `inset 0 0 0 ${P(2)}px ${C.amberRing}`; ob.style.color = C.gold; ob.style.padding = `0 ${P(11)}px`;
    this.add(ob);
    const left = t.total - t.done;   // (the desktop's own: the tab's total less its done, both the server's)
    this.state(rx, P(180), P(280), t.outfit.claimed || left <= 0, this.word("card.complete"), this.L.fill("left.short", { n: this.L.num(left) }));
  }
  // a check and the done word in green, or a padlock and the line (left)
  state(x, y, w, done, doneText, leftText, parent = this.board) {
    const r = at(el("div", "bs-state"), x, y, w, 20);
    r.append(done ? check(16) : lock(), el("span", "", done ? doneText : leftText));
    r.style.color = done ? C.greenHi : C.text;
    parent.append(r);
    return r;
  }
  // ---- the families ----
  families(t) {
    const x = P(12), y = P(218), w = BS_W - P(24), h = BS_H - P(12) - y;
    this.well(x, y, w, h);
    const row = at(el("div", "bs-row"), P(24), P(230), w - P(40), 20);
    const hd = el("span", "", this.word("family.header")); hd.style.color = C.cream;
    const hint = el("span", "bs-rowdim", this.word("family.hint")); hint.style.color = C.dim; hint.style.marginLeft = `${P(12)}px`;
    row.append(hd, hint); this.add(row);
    const n = t.fams.length, per = 7, rows = Math.ceil(n / per), tw = P(150), th = P(182), gap = P(12);
    const top = P(262), avail = y + h - P(12) - top, blk = rows * th + (rows - 1) * gap, y0 = Math.max(top, top + (avail - blk) / 2);
    for (let r = 0; r < rows; r++) {
      const k = Math.min(per, n - r * per), rowx = x + (w - (k * tw + (k - 1) * gap)) / 2;
      for (let c = 0; c < k; c++) this.familyTile(t.fams[r * per + c], rowx + c * (tw + gap), y0 + r * (th + gap));
    }
    if (!n) this.t(x, y + h / 2, w, this.word("card.unseen"), C.dim, "center");
  }
  familyTile(f, x, y) {
    const w = P(150), h = P(182), done = f.state === "complete";
    const b = this.btn(`bs-tile${done ? " done" : " mk-ibox"}`, `fam:${f.id}`, x, y, w, h, []);
    if (done) { b.style.background = C.greenBg; b.style.boxShadow = `inset 0 0 0 ${P(2)}px ${C.greenRing}`; }
    this.crest(f.icon, f.colour, f.state, (w - P(72)) / 2, P(10), P(3), b);
    if (done) this.badge(w - P(30), P(8), P(22), b);
    const nc = done ? C.greenHi : f.state === "unseen" ? C.dim : C.cream;
    this.t(4, P(94), w - 8, f.label, nc, "center", "", b);
    this.t(4, P(118), w - 8, this.L.fill("family.progress", { a: this.L.num(f.done), b: this.L.num(f.total) }), done ? C.greenHi : C.dim, "center", "", b);
    this.parts(P(14), P(146), w - P(28), P(10), f.parts, b);
  }
  badge(x, y, s, parent) {   // the green check in its square (a complete family, card or step)
    const k = at(el("span", "bs-badge"), x, y, s, s);
    k.style.background = "#1a2a14"; k.style.boxShadow = `inset 0 0 0 ${P(2)}px ${C.green}`;
    k.append(check(Math.round(s * 0.7)));
    parent.append(k);
    return k;
  }
  // ---- a monster's card: its model, name, kills, the three parts, the state; unseen: a dark figure with "?" ----
  card(e, x, y, w, h, big, parent) {
    const seen = e.seen, card = seen ? at(el("button", "bs-card"), x, y, w, h) : at(el("div", "bs-card unseen"), x, y, w, h);
    if (seen) { card.type = "button"; card.dataset.act = `card:${e.page}`; card.addEventListener("click", (ev) => { ev.stopPropagation(); this.press(`card:${e.page}`); }); }
    if (e.complete) { card.style.background = C.greenBg; card.style.boxShadow = `inset 0 0 0 ${P(2)}px ${C.greenRing}`; } else card.classList.add("mk-ibox");
    parent.append(card);
    const ma = Math.max(P(60), h - P(124)), mx = P(6), my = P(6), mw = w - P(12);
    const area = at(el("span", "bs-marea"), mx, my, mw, ma); area.style.background = C.model; card.append(area);
    const s = Math.min(ma - 4, mw);
    this.actor(e.look, (mw - s) / 2, 2, s, 0, area, seen ? "" : "dark");
    if (!seen) this.t(0, ma / 2 - 12, mw, "?", C.text, "center", "og-thick", area);
    if (e.complete) this.badge(w - P(36), P(14), P(24), card);
    const ty = my + ma + P(4);
    if (!seen) {
      this.t(4, ty + P(10), w - 8, this.word("card.unseen.name"), C.dim, "center", "", card);
      this.t(4, ty + P(36), w - 8, this.word("card.unseen"), C.dim, "center", "", card);
      return card;
    }
    this.t(6, ty, w - 12, e.name, e.complete ? C.greenHi : C.hot, "center", big ? "bs-big" : "", card);
    // (complete: the kills; else "kills / to complete", the server's two numbers)
    this.t(4, ty + P(30), w - 8, e.complete ? this.L.num(e.kills) : `${this.L.num(e.kills)} / ${this.L.num(e.stages[2])}`, e.complete ? C.greenHi : C.text, "center", "", card);
    this.parts(P(12), ty + P(52), w - P(24), P(10), entryParts(e), card);
    if (e.complete) this.t(4, ty + P(70), w - 8, this.word("card.complete"), C.greenHi, "center", "", card);
    else this.t(4, ty + P(70), w - 8, this.L.fill("left.kills", { n: this.L.num(e.next_left) }), C.dim, "center", "", card);
    if (e.passive) { const m = this.panel(P(10), P(10), P(12), P(12), C.slateFill, C.slateRing, card); m.title = this.word("passive.tag"); }   // (the passive mark at the card's corner)
    return card;
  }
  // the cards inside (x, y, w, h): up to 4 big (260 x 380), else rows of 4 (236 wide, two rows to the pane's height);
  // more than 8: the rows scroll
  cards(ent, x, y, w, h) {
    const n = ent.length, per = 4, rows = Math.max(1, Math.ceil(n / per)), gap = P(18);
    let cw, ch;
    if (n <= 4) { cw = P(260); ch = Math.min(P(380), h - P(24)); } else { cw = P(236); ch = Math.min(P(380), (h - P(24) - gap) / 2); }
    const content = rows * ch + (rows - 1) * gap, view = h - P(24);
    const pane = at(el("div", "bs-scroll mk-scroll"), x + 2, y + 2, w - 4, h - 4), inner = el("div", "bs-inner");
    const top = content <= view ? (h - 4 - content) / 2 : P(12);
    inner.style.height = `${Math.max(h - 4, content + 2 * P(12))}px`;
    for (let r = 0; r < rows; r++) {
      const k = Math.min(per, n - r * per), rx = (w - 4 - (k * cw + (k - 1) * gap)) / 2;
      for (let c = 0; c < k; c++) this.card(ent[r * per + c], rx + c * (cw + gap), top + r * (ch + gap), cw, ch, n <= 4, inner);
    }
    pane.append(inner); this.add(pane);
    pane.scrollTop = this.scrollTop || 0;
    if (!n) this.t(x, y + h / 2, w, this.word("card.unseen"), C.dim, "center");
  }
  // ---- the back row: back at the left, the hint and < > at the right ----
  backRow(back, hint, hasPrev, hasNext, prevAct, nextAct) {
    const y = P(104), h = P(34);
    this.btn("mk-tab bs-small", "back", P(12), y, P(188), h, [el("span", "", back)]);
    this.btn("mk-tab bs-small bs-arrow", nextAct, BS_W - P(14) - P(36), y, P(36), h, [el("span", "", ">")], hasNext);
    this.btn("mk-tab bs-small bs-arrow", prevAct, BS_W - P(14) - P(80), y, P(36), h, [el("span", "", "<")], hasPrev);
    this.t(P(420), y + (h - 20) / 2, BS_W - P(14) - P(92) - P(420), hint, C.dim, "right");
  }
  // the family's reward: "?" until the server knows it, then its item or outfit
  rewardSlot(r, left, x, y) {
    this.t(x, y, P(280), this.word("family.prize"), C.text);
    const sx = x + P(3), sy = y + P(20), s = P(70), slot = this.slot(sx, sy, s, s);
    this.ring(slot, C.amberRing);
    const tx = sx + s + P(16);
    if (r.known) {
      if (r.item > 0) this.item(r.item, P(5), P(5), s - P(22), slot);
      else if (r.outfit >= 0) this.actor(r.outfit, 0, 0, s - P(12), 0, slot);
      this.t(tx, sy + P(6), P(190), r.label, C.gold);
    } else {
      this.t(sx, sy + (s - 24) / 2, s, "?", C.gold, "center", "og-thick");
      this.t(tx, sy + P(4), P(190), this.word("card.unseen.name"), C.gold, "left", "og-thick");
      this.t(tx, sy + P(36), P(190), this.word("family.prize.tbd"), C.dim);
    }
    this.state(tx, sy + P(58), P(190), r.claimed || left <= 0, this.word("card.complete"), this.L.fill("left.short", { n: this.L.num(left) }));
  }
  familyView() {
    const f = this.S.fam, tile = this.S.famTile(f.id);
    this.backRow(this.word("family.back"), this.word("family.prevnext"), !!f.prev, !!f.next, "fprev", "fnext");
    this.box(P(12), P(150), BS_W - P(24), P(128));
    this.crest(tile ? tile.icon : f.id, tile ? tile.colour : "", tile ? tile.state : "seen", P(30), P(162), P(4));
    const row = at(el("div", "bs-row"), P(145), P(168), P(870) - P(145), 24);
    const n = el("span", "og-thick", f.label); n.style.color = C.cream;
    const g = el("span", "bs-rowdim", f.goal || this.L.fill("family.goal", { n: this.L.num(f.total) })); g.style.color = C.dim; g.style.marginLeft = `${P(14)}px`;
    row.append(n, g); this.add(row);
    this.bar(P(146), P(204), P(724), P(24), f.total > 0 ? f.done / f.total : 0, C.amber);
    this.t(P(146), P(204) + (P(24) - 20) / 2, P(724), this.L.fill("family.progress", { a: this.L.num(f.done), b: this.L.num(f.total) }), C.text, "center");
    this.parts(P(146), P(242), P(724), P(10), familyParts(f.ent));
    this.rewardSlot(f.reward, f.total - f.done, P(887), P(166));   // (the desktop's own: the family's total less its done)
    this.well(P(12), P(288), BS_W - P(24), BS_H - P(12) - P(288));
    this.cards(f.ent, P(12), P(288), BS_W - P(24), BS_H - P(12) - P(288));
  }
  // ---- a monster's page ----
  stageBox(x, y, w, h, title, rows, open, atKills, pitch) {
    const b = this.box(x, y, w, h);
    this.t(x + P(10), y + P(10), w - P(20), title, open ? C.cream : C.dim);
    this.add(at(el("span", "bs-split"), x + P(10), y + P(34), w - P(20), 2));
    if (!open) {
      const r = at(el("div", "bs-state"), x + P(10), y + h / 2 + P(4), w - P(20), 20);
      r.style.justifyContent = "center"; r.style.color = C.dim;
      r.append(lock(), el("span", "", this.L.fill("stage.locked", { n: this.L.num(atKills) })));
      this.add(r);
      return b;
    }
    let ry = y + P(44);
    for (const row of rows) {
      if (!row.v) this.t(x + P(10), ry, w - P(20), row.k, C.greenHi);   // (a line across: the resist line)
      else {
        const r = at(el("div", "bs-kv"), x + P(10), ry, w - P(24), 20);
        const k = el("span", "bs-k", row.k), v = el("span", "bs-v", row.v);
        k.style.color = C.dim; v.style.color = C.text; k.title = row.k; v.title = row.v;
        r.append(k, v); this.add(r);
      }
      ry += P(pitch);
    }
    return b;
  }
  pageView() {
    const p = this.S.page, L = this.L;
    this.backRow(p.back ? L.fill("page.back", { name: p.back }) : this.word("family.back"), this.word("page.prevnext"), p.prev >= 0, p.next >= 0, "pprev", "pnext");
    // the model (a drag turns it; < > too)
    const mx = P(24), my = P(160), mw = P(298), mh = P(316);
    const mp = this.panel(mx, my, mw, mh, C.model, p.complete ? C.greenRing : "#141210");
    const s = Math.min(mh - P(48), mw - P(8)), area = at(el("div", "bs-drag"), 0, 0, mw, mh - P(40));
    mp.append(area);
    this.modelBox = { area, look: p.look, x: (mw - s) / 2, y: P(6), s };
    this.turnModel();
    area.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      this.drag = { x: ev.clientX, yaw: L.yaw };
      try { area.setPointerCapture(ev.pointerId); } catch { /* */ }
    });
    area.addEventListener("pointermove", (ev) => {
      if (!this.drag) return;
      const d = Math.floor((this.drag.x - ev.clientX) / ((this.scale || 1) * DRAG_PX)), yaw = (((this.drag.yaw + d) % YAWS) + YAWS) % YAWS;
      if (yaw !== L.yaw) { L.yaw = yaw; this.turnModel(); }
    });
    const end = () => { this.drag = null; };
    area.addEventListener("pointerup", end); area.addEventListener("pointercancel", end);
    this.btn("bs-rot", "rot:-1", P(20), mh - P(38), P(34), P(32), [el("span", "", "<")], true, mp);
    this.btn("bs-rot", "rot:1", mw - P(54), mh - P(38), P(34), P(32), [el("span", "", ">")], true, mp);
    this.t(P(56), mh - P(32), mw - P(112), this.word("page.rotate"), C.dim, "center", "", mp);
    // the header: the name (thick), where (dim), the passive tag or a boss's counts; the kills; what is left
    const hx = P(341), head = at(el("div", "bs-row"), hx, P(166), BS_W - P(26) - hx, P(30));
    const nm = el("span", "og-thick", p.name); nm.style.color = p.complete ? C.greenHi : C.cream;
    const wh = el("span", "", p.where); wh.style.color = C.dim; wh.style.marginLeft = `${P(16)}px`;
    head.append(nm, wh);
    if (p.passive) { const tg = this.tag(p.passive_text || this.word("passive.tag"), head); tg.style.marginLeft = `${P(14)}px`; }
    else if (p.boss) { const bc = el("span", "bs-rowdim", L.fill("page.boss_counts", { a: p.stages[0], b: p.stages[1], c: p.stages[2] })); bc.style.color = C.dim; bc.style.marginLeft = `${P(20)}px`; head.append(bc); }
    this.add(head);
    const kr = at(el("div", "bs-row"), hx, P(212), P(800) - hx, 24);
    const kn = el("span", "og-thick", L.num(p.kills)), kw = el("span", "", this.word("page.kills"));
    kn.style.color = C.text; kw.style.color = C.dim; kw.style.marginLeft = `${P(10)}px`;
    kr.append(kn, kw);
    if (p.complete) { const c = check(16); c.style.marginLeft = `${P(16)}px`; const st = el("span", "", this.word("stage.full")); st.style.color = C.greenHi; st.style.marginLeft = "4px"; kr.append(c, st); }
    this.add(kr);
    if (!p.complete) {
      const left = p.complete_left >= 0 ? p.complete_left : Math.max(0, p.stages[2] - p.kills);   // (a server that sends no complete_left: the desktop's own)
      this.t(P(800), P(216), P(353), L.fill("page.to_complete", { n: L.num(left) }), C.dim, "right");
    }
    // the stage track: three marks (1/3, 2/3, the end) on a line green to the last stage reached, amber to the kills, dark after
    const tx0 = P(358), tx1 = P(1128), ty = P(284), mk = [tx0 + (tx1 - tx0) * 0.333, tx0 + (tx1 - tx0) * 0.667, tx1];
    const sl = [this.word("stage.1"), this.word("stage.2"), this.word("stage.full")];
    this.panel(tx0, ty - 3, tx1 - tx0, 6, C.track);
    let pos = tx0, k = 0;
    for (; k < 3 && p.stage > k; k++) pos = mk[k];
    if (pos > tx0) this.panel(tx0, ty - 3, pos - tx0, 6, C.green);
    if (k < 3) {
      const lo = k ? p.stages[k - 1] : 0, hi = p.stages[k], st = k ? mk[k - 1] : tx0;
      if (hi > lo && p.kills > lo) this.panel(st, ty - 3, (mk[k] - st) * Math.min(1, (p.kills - lo) / (hi - lo)), 6, C.amber);
    }
    for (let i = 0; i < 3; i++) {
      const done = p.stage > i, lc = done ? C.greenHi : i === p.stage ? C.gold : C.dim, bx = mk[i] - P(11);
      if (i === 2) this.t(mk[i] + P(24) - P(160), P(244), P(160), sl[i], lc, "right");
      else this.t(mk[i] - P(80), P(244), P(160), sl[i], lc, "center");
      const sq = this.panel(bx, ty - P(11), P(22), P(22), done ? "#1a2a14" : "#3a2a16", done ? C.green : i === p.stage ? C.amber : "#6a5a40");
      if (done) sq.append(at(check(Math.round(P(16))), P(3), P(3)));
      this.t(mk[i] - P(80), P(300), P(160), L.num(p.stages[i]), lc, "center");
    }
    // the rewards: a row each with its own state (a padlock and its words, its "how" dim at the right; done: green, a
    // check and "on"); the box green once every one is done. A server that sends no rewards: the chips (locked until complete)
    const bx = P(344), by = P(340), bw = P(810), bh = P(134);
    if (p.rewards.length) {
      const all = p.rewards.every((r) => r.done);
      if (all) this.panel(bx, by, bw, bh, C.greenBg, C.greenRing); else this.box(bx, by, bw, bh);
      this.t(bx + P(10), by + P(12), bw - P(60), this.word("bonus.rewards"), all ? C.greenHi : C.text);
      const gap = P(8), rh = p.rewards.length > 2 ? (bh - P(48) - gap * (p.rewards.length - 1)) / p.rewards.length : P(36);
      p.rewards.forEach((r, i) => {
        const ry = by + P(44) + i * (rh + gap), rx = bx + P(12), rw = bw - P(24);
        const row = this.panel(rx, ry, rw, rh, r.done ? "#1a2a14" : "#262626", r.done ? C.green : "#3a3a3a", this.board, "bs-rew");
        row.append(r.done ? check(16) : lock());
        const tx = el("span", "bs-rt", r.text), how = el("span", "bs-rh", r.done ? this.word("bonus.done") : r.how);
        tx.style.color = r.done ? C.greenHi : C.text; how.style.color = r.done ? C.greenHi : C.dim; tx.title = r.text; how.title = how.textContent;
        row.append(tx, how);
      });
    } else {
      const on = p.bonus_on;
      if (on) this.panel(bx, by, bw, bh, C.greenBg, C.greenRing); else this.box(bx, by, bw, bh);
      this.t(bx + P(10), by + P(12), bw - P(60), this.word(on ? "bonus.title.on" : "bonus.title"), on ? C.greenHi : C.text);
      if (!on) this.add(at(lock(), bx + bw - P(26), by + P(12)));
      const chips = at(el("div", "bs-chips"), bx + P(12), by + P(62), bw - P(24), P(28));
      for (const c of p.chips) {
        const ch = el("span", "bs-rew bs-chipr");
        ch.style.background = on ? "#1a2a14" : "#262626"; ch.style.boxShadow = `inset 0 0 0 ${P(2)}px ${on ? C.green : "#3a3a3a"}`;
        const tx = el("span", "", c); tx.style.color = on ? C.greenHi : C.text;
        ch.append(on ? check(16) : lock(), tx); chips.append(ch);
      }
      this.add(chips);
    }
    // the two stage boxes
    this.stageBox(P(26), P(494), P(556), P(164), this.word("stage.1.title"), p.s1, p.stage >= 1 && p.s1.length > 0, p.stages[0], 28);
    this.stageBox(P(598), P(494), P(556), P(164), this.word("stage.2.title"), p.s2, p.stage >= 2 && p.s2.length > 0, p.stages[1], p.s2.length > 4 ? 22 : 24);
    this.collection(p);
  }
  // the Collection: one slot an item. Looted: the item with a green ring. Not looted yet: a black slot with a white "?",
  // no icon and no name anywhere. The slot under the pointer (a tap on a phone): looted, the item's name alone; not looted,
  // "not discovered yet" alone.
  collection(p) {
    const lx = P(26), ly = P(676), lw = P(1128), lh = P(130);
    if (p.log_complete) this.panel(lx, ly, lw, lh, C.greenBg, C.greenRing); else this.box(lx, ly, lw, lh);
    const head = at(el("div", "bs-row"), lx + P(10), ly + P(8), P(430), 22);
    const tt = el("span", "", this.word("log.title")), cnt = el("span", "", p.log_count);
    tt.style.color = p.log_complete ? C.greenHi : C.cream; cnt.style.color = p.log_complete ? C.greenHi : C.dim; cnt.style.marginLeft = `${P(12)}px`;
    head.append(tt, cnt);
    if (p.log_complete) { const c = check(16); c.style.marginLeft = `${P(12)}px`; const w = el("span", "", this.word("log.complete")); w.style.color = C.greenHi; w.style.marginLeft = "4px"; head.append(c, w); }
    this.add(head);
    this.t(lx + P(440), ly + P(10), lw - P(454), this.word("log.legend"), C.dim, "right");
    this.add(at(el("span", "bs-split"), lx + P(10), ly + P(34), lw - P(20), 2));
    const sx = lx + P(12), sy = ly + P(46), ss = P(50), sp = P(62);
    p.log.forEach((g, i) => {
      const x = sx + i * sp;
      if (x + ss > lx + lw - P(10)) return;
      const s = at(el("span", `bs-log${g.found ? " found mk-ibox" : ""}`), x, sy, ss, ss);
      s.dataset.log = String(i); s.tabIndex = 0;
      if (g.found) { this.ring(s, C.green); this.item(g.item, P(3), P(3), ss - P(18), s); }
      else { s.style.background = "#000"; s.append(el("span", "bs-q og-thick", "?")); }
      const show = () => this.logTip(i, x, sy, ss, sp);
      s.addEventListener("pointerenter", show); s.addEventListener("focus", show);
      s.addEventListener("click", (ev) => { ev.stopPropagation(); show(); });
      s.addEventListener("pointerleave", () => this.hideTip());
      s.addEventListener("blur", () => this.hideTip());
      this.add(s);
    });
  }
  logTip(i, x, sy, ss) {
    const g = this.S.page?.log[i];
    if (!g) return;
    this.hideTip();
    this.L.logHover = i;
    const name = g.found ? this.itemName(g.item, g.name) : "", big = g.found && !!name;
    const text = big ? name : this.word(g.found ? "log.found" : "log.missing");
    const tip = el("div", `bs-tip bs-abs og-outline${big ? " big" : ""}`, text);   // (absolute before it is measured: its own width, sized to its words)
    tip.style.background = C.tipBg; tip.style.boxShadow = "inset 0 0 0 1px #3a3a3a"; tip.style.color = big ? "#e8e8e8" : g.found ? C.greenHi : C.dim;
    tip.dataset.tip = String(i);
    this.add(tip);
    const w = tip.offsetWidth || 200;
    let tx = x + ss + P(14);
    if (tx + w > BS_W - P(20)) tx = x - P(14) - w;
    at(tip, tx, sy - P(4));
    this.tip = tip;
  }
  hideTip() { if (this.tip) { this.tip.remove(); this.tip = null; } this.L.logHover = -1; }
  // the page's model at its turn, in its box (a turn redraws only it)
  turnModel() {
    const m = this.modelBox;
    if (!m || !m.area.isConnected) { this.render(); return; }
    m.area.querySelector(".bs-actor")?.remove();
    this.actor(m.look, m.x, m.y, m.s, this.L.yaw, m.area);
  }
  // ---- the milestones ----
  stepArt(s, x, y, size, dark, parent) {
    const box = at(el("span", "bs-art"), x, y, size, size);
    parent.append(box);
    if (s.art === "item") this.item(s.art_id, size * 0.1, size * 0.1, size * 0.8, box, dark);
    else if (s.art === "spell") { const i = at(pixImg(homeUrl(), size * 0.72, size * 0.72), size * 0.14, size * 0.14); if (dark) i.classList.add("dim"); box.append(i); }
    else if (s.art === "outfit") {
      this.actor(s.art_id, 2, 2, size - 4, 0, box, dark ? "dim" : "");
      if (s.art_tag) { const tg = size * 0.3, k = at(el("span", "bs-otag", s.art_tag), size - tg - 2, 2, tg, tg); k.style.color = C.gold; k.style.boxShadow = `inset 0 0 0 1px ${C.gold}`; k.style.background = "#2a1e10"; box.append(k); }
    } else { const q = this.t(0, (size - 24) / 2, size, "?", C.red, "center", "og-thick", box); q.title = ""; }
    if (s.item?.name || s.item?.lines?.length) box.title = [s.item.name, ...s.item.lines, ...s.item.stats.map((r) => `${r.k}: ${r.v}`)].filter(Boolean).join("\n");
    return box;
  }
  msRow(s, x, y, w, h, parent) {
    const st = s.state;
    const row = st === "received" ? this.panel(x, y, w, h, C.greenBg, C.greenRing, parent) : st === "next" ? this.panel(x, y, w, h, C.warm, C.amberRing, parent) : this.panel(x, y, w, h, C.greyBg, "#3a3a3a", parent);
    row.classList.add("bs-msrow"); row.dataset.state = st;
    const cw = P(84);
    if (st === "future" || s.at < 0) this.t(P(4), (h - 20) / 2, cw, this.word("ms.state.soon"), C.red, "center", "", row);
    else {
      const nc = st === "received" ? C.greenHi : st === "next" ? C.gold : C.text;
      this.t(P(4), P(18), cw, String(s.at), nc, "center", "og-thick", row);
      this.t(P(4), P(46), cw, this.word("ms.completos"), nc, "center", "", row);
    }
    const ax = P(92), as = P(70), ay = (h - as) / 2;
    this.well(ax, ay, as, as, row);
    this.stepArt(s, ax, ay, as, st === "locked", row);
    const nx = ax + as + P(14), rw = P(230), nw = w - nx - rw;
    this.t(nx, P(8), nw, s.label, st === "received" ? C.greenHi : st === "future" ? C.dim : C.hot, "left", "bs-big", row);
    this.t(nx, P(46), nw, s.line, st === "future" ? C.dim2 : C.dim, "left", "", row);
    const rx = w - rw, rr = w - P(18);
    if (st === "received") {
      const r = at(el("div", "bs-state bs-right"), rx, (h - 24) / 2, rr - rx, 24);
      const k = el("span", "bs-badge"); k.style.background = "#1a2a14"; k.style.boxShadow = `inset 0 0 0 ${P(2)}px ${C.green}`; k.style.width = k.style.height = `${P(24)}px`; k.append(check(16));
      const t = el("span", "", this.word("ms.state.received")); t.style.color = C.greenHi;
      r.append(k, t); row.append(r);
    } else if (st === "next") {
      const bw = P(192), done = Math.max(0, this.S.ms?.done || 0);   // (the server's count: no arithmetic)
      this.bar(rr - bw, P(18), bw, P(18), s.at > 0 ? done / s.at : 0, C.amber, row);
      this.t(rr - bw, P(18) + (P(18) - 20) / 2, bw, `${done} / ${s.at}`, C.hot, "center", "", row);
      this.t(rr - bw, P(42), bw, this.L.fill("ms.state.left", { n: s.left }), C.gold, "center", "", row);
    } else if (st === "future") this.t(rx, (h - 20) / 2, rr - rx, s.state_text || this.word("ms.state.unavail"), C.red, "right", "", row);
    else {
      const r = at(el("div", "bs-state bs-right"), rx, (h - 20) / 2, rr - rx, 20);
      r.style.color = C.dim;
      r.append(lock(), el("span", "", this.L.fill("ms.state.left", { n: s.left })));
      row.append(r);
    }
    return row;
  }
  milestones() {
    const m = this.S.ms || { done: 0, received: 0, of: 0, next: -1, counts: "", passive_note: "", steps: [] };
    this.box(P(12), P(106), BS_W - P(24), P(66));
    const row = at(el("div", "bs-row"), P(29), P(114), P(800), 24);
    const tt = el("span", "og-thick", this.word("ms.title")); tt.style.color = C.cream;
    const sub = el("span", "bs-rowdim", m.counts || this.word("ms.sub")); sub.style.color = C.dim; sub.style.marginLeft = `${P(16)}px`;
    row.append(tt, sub); this.add(row);
    const tagRow = at(el("div", "bs-row"), P(29), P(140), P(800), P(26));
    this.tag(m.passive_note || this.word("passive.banner"), tagRow); this.add(tagRow);
    this.t(BS_W - P(240), P(116), P(212), String(m.done), C.text, "right", "og-thick");
    this.t(BS_W - P(340), P(146), P(312), this.word("ms.total"), C.dim, "right");
    // the next reward, fixed (it does not scroll)
    const hx = P(12), hy = P(184), hw = BS_W - P(24), hh = P(152), hero = at(el("div", "mk-dlg bs-hero"), hx, hy, hw, hh);
    hero.style.background = C.warm; this.add(hero);
    const s = m.next >= 0 ? m.steps[m.next] : null;
    if (s) {
      const ps = P(120), slot = this.slot(P(32), P(200), ps, ps);
      this.stepArt(s, 0, 0, ps - P(12), false, slot);
      const r1 = at(el("div", "bs-row"), P(176), P(198), P(800), 22);
      const lab = el("span", "", this.word("ms.next.label")), atw = el("span", "bs-rowdim", this.L.fill("ms.next.at", { n: s.at }));
      lab.style.color = C.gold; atw.style.color = C.dim; atw.style.marginLeft = `${P(14)}px`;
      r1.append(lab, atw); this.add(r1);
      this.t(P(178), P(230), P(780), s.label, C.cream, "left", "og-thick");
      this.t(P(176), P(264), P(780), s.line, C.text);
      const done = Math.max(0, m.done);   // (the server's count: no arithmetic)
      this.bar(P(180), P(292), P(798), P(24), s.at > 0 ? done / s.at : 0, C.amber);
      this.t(P(180), P(292) + (P(24) - 20) / 2, P(798), `${done} / ${s.at}`, C.hot, "center");
      this.t(P(990), P(292), P(158), this.L.fill("ms.state.left", { n: s.left }), C.gold, "right", "og-thick");
    } else this.t(hx, hy + (hh - 24) / 2, hw, this.word("ms.next.all"), C.gold, "center", "og-thick");
    // the list
    const lx = P(12), ly = P(348), lw = BS_W - P(24), lh = BS_H - P(12) - ly;
    this.well(lx, ly, lw, lh);
    const lr = at(el("div", "bs-row"), P(24), P(358), P(800), 22);
    const lt = el("span", "", this.word("ms.list.title")), lc = el("span", "bs-rowdim", this.L.fill("ms.list.count", { a: m.received, b: m.of }));
    lt.style.color = C.text; lc.style.color = C.dim; lc.style.marginLeft = `${P(12)}px`;
    lr.append(lt, lc); this.add(lr);
    const gy = P(386), gh = ly + lh - P(8) - gy, rh = P(84), gap = P(6), rx = P(20), rw = P(1114) + P(14);
    const pane = at(el("div", "bs-scroll mk-scroll"), rx, gy, rw, gh), inner = el("div", "bs-inner");
    inner.style.height = `${Math.max(0, m.steps.length * (rh + gap) - gap)}px`;
    m.steps.forEach((st, i) => this.msRow(st, 0, i * (rh + gap), P(1114), rh, inner));
    pane.append(inner); this.add(pane);
    pane.scrollTop = this.scrollTop || 0;
  }
  // ---- the Profession Diary: a window of its own ----
  drawDiary() {
    const d = this.S.diary, L = this.L;
    this.drawnView = "diary";
    if (!d) return;
    this.title(d.title || this.word("diary.title"), d.sub || this.word("diary.subtitle"), BD_W);
    const lx = P(14), ly = P(54), lw = P(298), lh = P(650);
    this.well(lx, ly, lw, lh);
    const is = P(192);
    this.item(d.item, lx + (lw - is) / 2, P(62), is, this.board);
    const texts = at(el("div", "bs-dtexts"), lx + P(16), P(276), lw - P(32), lh - P(230));
    d.text.forEach((tx, i) => { const p = el("p", "", tx); p.style.color = i === 0 ? C.gold : i === 2 ? C.orange : i === 3 ? C.dim : C.text; texts.append(p); });
    this.add(texts);
    const hr = at(el("div", "bs-row"), P(328), P(60), P(640), 22);
    const hd = el("span", "", this.word("diary.list")), hint = el("span", "bs-rowdim", this.word("diary.list.hint"));
    hd.style.color = C.cream; hint.style.color = C.dim; hint.style.marginLeft = `${P(12)}px`;
    hr.append(hd, hint); this.add(hr);
    d.skills.forEach((k, i) => this.skillCard(k, i, P(330) + (i % 3) * P(218), P(90) + Math.floor(i / 3) * P(102), P(208), P(92)));
    const bx = P(330), by = P(626), bw = P(654), bh = P(76);
    this.box(bx, by, bw, bh);
    if (L.dsel >= 0 && L.dsel < d.skills.length) {
      const r = at(el("div", "bs-row"), bx + P(14), by + P(6), P(330), 26);
      const ch = el("span", "", this.word("diary.chosen")), nm = el("span", "og-thick", d.skills[L.dsel].name);
      ch.style.color = C.text; nm.style.color = C.cream; nm.style.marginLeft = `${P(10)}px`;
      r.append(ch, nm); this.add(r);
      if (!L.dstatus) this.t(bx + P(14), by + P(44), P(320), fill(d.chosen_line || this.word("diary.chosen.line"), { prof: d.skills[L.dsel].name }), C.greenHi);
    }
    if (L.dstatus) this.t(bx + P(14), by + P(44), P(330), L.dstatus, L.dstatusOk ? C.greenHi : C.orange);
    this.btn("mk-tab bs-small", "d:cancel", P(680), P(646), P(128), P(40), [el("span", "", this.word("diary.cancel"))]);
    this.btn("mk-main bs-confirm", "d:ok", P(822), P(646), P(146), P(40), [el("span", "", L.dbusy ? "..." : this.word("diary.confirm"))], L.dsel >= 0 && !L.dbusy);
  }
  skillCard(k, i, x, y, w, h) {
    const L = this.L, sel = i === L.dsel;
    const card = this.btn(`bs-skill${sel ? " mk-dlg on" : " mk-tab"}${k.live ? "" : " off"}`, `sk:${i}`, x, y, w, h, [], k.live && !L.dbusy);
    if (sel) card.style.background = C.warm;
    const is = P(52), ix = P(12), iy = (h - is) / 2, slot = this.slot(ix, iy, is, is, card);
    if (k.icon_item > 0) this.item(k.icon_item, P(2), P(2), is - P(16), slot, !k.live);
    else if (k.icon_sprite) { const c = el("span", "bs-sprite"); slot.append(c); }   // (a panel sprite by name: not in the kit; an empty slot stands in)
    const tx = ix + is + P(10);
    this.t(tx, P(12), w - tx - P(6), k.name, k.live ? (sel ? C.hot : C.text) : C.dim, "left", "", card);
    if (k.live) this.t(tx, P(42), w - tx - P(6), k.state_text || this.S.diary.bonus_text, C.greenHi, "left", "", card);
    else { const r = at(el("div", "bs-state"), tx, P(42), w - tx - P(6), 20); r.style.color = C.dim; r.append(lock(), el("span", "", k.state_text)); card.append(r); }
  }
}
