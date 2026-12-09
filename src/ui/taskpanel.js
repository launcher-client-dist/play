// The Task panel's window: the desktop's Task panel, drawn from the server's state (world/tasks.js reads it; its record
// net/taskrec.js). Nothing here decides what the panel shows: which tabs there are, each tab's monsters, counts, rewards,
// its chest and what is in it, and every word are the server's. What is the page's own is only how it is looked at (the
// tab shown, a card turned over, the scroll) and the presses that go to the server, a claim or a start (one active task;
// one at a time: its button reads "..." until the server answers, given up after 6 s). A start that would zero the
// active task's progress asks first (the server's question, its yes and no). The answer, the server's sentence, shows
// for 8 s in the title bar (a phone: whole, over the board's foot, near the thumb that pressed; a tap puts it away); the
// server's fresh state follows it.
//
// The look is the desktop's: its 1240 x 880 board (the Market's window and kit: the game's 9-slice frames, its two
// fonts, the item pictures), scaled down to fit the world's view; the title bar (the server's title, the tab's line,
// the answer, the X), the tabs (as many as the server sends, a padlock on a locked one, arrows past the window's width),
// the chest's banner (locked: closed and padlocked; ready: open and full, the gold frame and its button; claimed: open
// and empty, a check), its segment per task in the state's colour and what is in it (an item in its slot with its
// rarity's ring, gold by the coin, Faith and any other kind as the server's words), and the cards, five a row: the
// monster's head and shoulders, its count, its bar, its reward plate and its line or its claim button; a claimed card
// carries the server's stamp; a press on a card turns it over to the server's lines for it.
// A phone (narrow, or a landscape phone) or any touch screen (a tablet): the same pieces laid out for the screen's width
// (two cards a row upright on a phone), every control at least a finger's 44 px (TOUCH_PX) on the screen, the board
// inside the screen's safe area, the back gesture closing the panel.
//
// The button: in the toolbar (a phone: the Menu sheet's game group), shown once this connection's server has sent a
// task state; a server without the task module sends none, and nothing of the panel shows. Escape, its X and the
// button close it; the Market opening over it closes it.
import { OPEN_LINE, TaskLook } from "../world/tasks.js";
import { TASK_PICS } from "../world/task.data.js";
import { RARITY_FRAME } from "../world/market.js";
import { GOLD, COMPACT_QUERY, FIT } from "./market.js";
import { wordsFor } from "./words.js";

export const BOARD_W = 1240, BOARD_H = 880;
// the desktop's layout numbers (board units)
export const TAB_W = 150, TAB_MIN = 140, COLS = 5, CARD_H_MOST = 300, BANNER_Y = 104, BANNER_H = 140, GRID_Y = 254;
// a phone's board: the board's units per screen pixel and the cards a row, upright and sideways
export const PHONE = { up: { k: 1, cols: 2 }, side: { k: 0.6, cols: 5 } };   // (upright: k the most; sideways: the cards that fit beside the chest's column)
export const SIDE_BW = 440;            // a sideways phone: the chest's column, beside the cards
export const TOUCH_PX = 44;            // a control's least size on a phone's screen (css px)
const UP_MIN_W = 2 * 228 + 20 + 24 + 14;   // an upright phone's board: two cards no narrower than the desktop's
const SIDE_MIN_H = 650;   // a sideways screen's board: at least this tall (a phone's 390 px at 0.6)
// a touch screen's board (a phone, a tablet): its scale (screen px a board unit), its cards a row and its way up.
// Upright exactly as wide as two cards need (every word as big as the width allows: 0.76 at 390 px, 0.70 at 360), at most
// a unit a pixel, and on a wider screen (a tablet) as many cards a row as fit; sideways as tall as the chest's column and a
// whole card need, at most a unit a pixel (a tablet: the desktop's own size), the cards beside the column
export function phoneLayout(vw, vh) {
  const upright = vw < vh;
  if (!upright) return { upright, k: Math.min(PHONE.up.k, Math.max(PHONE.side.k, vh / SIDE_MIN_H)), cols: PHONE.side.cols };
  const k = Math.min(PHONE.up.k, vw / UP_MIN_W);
  return { upright, k, cols: Math.max(PHONE.up.cols, Math.min(COLS, Math.floor((vw / k - 30) / (228 + 14)))) };
}
export const phoneK = (vw, vh) => phoneLayout(vw, vh).k;
// the panel's own layout switch: the Market's (a narrow window, a landscape phone) or any touch screen (a tablet, a
// foldable): a finger's controls, the back gesture its own
export const TASK_COMPACT = `${COMPACT_QUERY}, (hover: none) and (pointer: coarse)`;
export const WORDS = {
  pt: { button: "Tarefas", close: "Fechar", wait: "...", lost: "Sem resposta do servidor. Tente de novo.", none: "Nenhuma task agora." },
  en: { button: "Tasks", close: "Close", wait: "...", lost: "No answer from the server. Try again.", none: "No tasks right now." },
  es: { button: "Tareas", close: "Cerrar", wait: "...", lost: "Sin respuesta del servidor. Inténtalo de nuevo.", none: "No hay tareas ahora." },
  zh: { button: "任务板", close: "关闭", wait: "...", lost: "服务器没有回应，请再试一次。", none: "现在没有任务。" },
};
// the colours (the desktop's: the Market's palette, a card's band by its state)
const C = { band: { active: "#3f3a31", ready: "#7a3e12", claimed: "#2d4a2b", locked: "#2a2a2a" }, readyBg: "#3a2411", green: "#5daa3b", segOn: "#8c8c8c",
  greenHi: "#8bdb5a", stamp: "#7ce05a", plateDim: "#4a4a4a", segOff: "#141212", ink: "#110e0e", deep: "#1e1e1e", amber: "#be7415",
  gold: "#ffaa32", text: "#e8e8e8", dim: "#97a2a9", dim2: "#8a939a", cream: "#f2e5a1", orange: "#f06923", hot: "#fff1d0", wine: "#5a1423" };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
// a box at board units (x, y, w, h) in its parent
function at(e, x, y, w, h) {
  const s = e.style;
  s.left = `${x}px`; s.top = `${y}px`;
  if (w != null) s.width = `${w}px`;
  if (h != null) s.height = `${h}px`;
  return e;
}
const pic = (name, w, h, cls = "tk-pic") => { const i = el("img", cls); i.src = TASK_PICS[name]?.src || ""; i.alt = ""; i.draggable = false; i.width = w; i.height = h; return i; };
const check = (size = 16) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("width", size); s.setAttribute("height", size); s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("class", "tk-check");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", "M2 8l4 4 8-8"); p.setAttribute("stroke", C.greenHi); p.setAttribute("stroke-width", "3"); p.setAttribute("fill", "none");
  s.append(p);
  return s;
};

// the layout's sizes for a board (w x h units, cols cards a row; a phone's k: screen px a unit) -> the pieces' boxes. On a
// phone every control is at least TOUCH_PX on the screen (tu units): the title bar, the tabs, the chest's button, a card's
// claim or start, the question's answers; the rows under them move down, a card grows for its button.
export function geometry(w = BOARD_W, h = BOARD_H, cols = COLS, compact = false, k = 1, up = cols <= 2) {
  const gx = 10, gw = w - 20, tu = compact ? Math.ceil(TOUCH_PX / k) : 0;
  const th = Math.max(34, tu), tabY = 12 + th + 6, tabH = Math.max(44, tu), bh = Math.max(28, tu), cbh = Math.max(40, tu);
  const by = tabY + tabH + 8;   // (the desktop's: 104)
  // a phone: the banner's narrow layout (the chest's line on two lines, what is in it under the legend); upright over the
  // cards, sideways a column beside them (a whole card in the pane's height)
  const two = compact, upright = compact && up, foot = 58 - 4 + cbh + 10, bhh = (two ? 182 : 0) + foot;
  // (sideways the column runs the pane's whole height, what is in the chest and its button at its foot, near the thumbs)
  const banner = !compact ? { x: 10, y: BANNER_Y, w: gw, h: BANNER_H } : upright ? { x: 10, y: by, w: gw, h: bhh } : { x: 10, y: by, w: SIDE_BW, h: Math.max(bhh, h - 12 - by) };
  const ry = two ? banner.h - foot : 0;
  const pad = 12, gap = 14;
  const grid = !compact || upright ? { x: gx, y: banner.y + banner.h + 10 } : { x: 10 + SIDE_BW + 10, y: by };
  grid.w = w - 10 - grid.x; grid.h = Math.max(120, h - 12 - grid.y);
  if (compact && !upright) cols = Math.max(2, Math.floor((grid.w - 2 * pad + gap) / (228 + gap)));
  const gy = grid.y, gh = grid.h, cw = (grid.w - 2 * pad - gap * (cols - 1)) / cols;
  let ch = Math.min(CARD_H_MOST, (Math.min(gh, BOARD_H - 12 - GRID_Y) - 4 - 2 * pad - gap) / 2);   // (two whole rows in the pane, inside its 2-unit edge: 286)
  if (compact) ch = Math.max(ch, 258 + bh + 8);   // (the button row under the plate)
  return { w, h, cols, compact, k, tu, th, tabY, tabH, bh, cbh, ry, two, upright, banner, grid, pad, gap, cw, ch,
    tabsFit: Math.max(1, Math.floor((w - 20 - Math.max(40, tu + 12) + 4) / (TAB_W + 4))) };
}

export class TaskPanel {
  // root: the world's element; toolbar: where its button goes; tasks: world/tasks.js's Tasks; send(line): a line to the
  // server (speak 205); ui: loadUi()'s (itemIcon, iconAt); items: the item table; portrait(type): a monster's head and
  // shoulders (a picture's URL, or null while it is drawn or when there is no model: the atlas's head then)
  constructor(root, toolbar, tasks, { send = () => {}, ui = null, items = {}, lang = "pt", portrait = () => null, others = () => [], now = () => performance.now() } = {}) {
    Object.assign(this, { root, tasks, send, ui, items, portrait, others, now });
    this.W = wordsFor(WORDS, lang);
    this.look = new TaskLook();
    this.shown = false;
    this.scroll = 0;
    this.mq = typeof matchMedia === "function" ? matchMedia(TASK_COMPACT) : null;
    this.compact = !!this.mq?.matches;
    this.mq?.addEventListener?.("change", () => { this.compact = this.mq.matches; this.render(); });
    this.host = el("div", "mk-host tk-host");
    this.host.hidden = true;
    this.board = el("div", "mk-root tk-root og-outline");
    this.board.setAttribute("role", "dialog");
    this.host.append(this.board);
    root.append(this.host);
    // a press under way holds any redraw (a kill, an answer fading, a resize) until it is let go and its click is done: a
    // board rebuilt between the press and the release loses the click
    this.board.addEventListener("pointerdown", () => { this.holding = true; this.holdAt = performance.now(); }, true);
    const letGo = () => { if (!this.holding) return; this.holding = false; if (this.held) setTimeout(() => { if (this.held && !this.holding) { this.held = false; this.render(); } }, 0); };
    addEventListener("pointerup", letGo, true); addEventListener("pointercancel", letGo, true);
    this.button = el("button", "tasks-button og-btn og-btn-small og-outline", this.W.button);
    this.button.type = "button";
    this.button.title = this.W.button;
    this.button.hidden = !tasks.has;
    this.button.onclick = () => this.toggle();
    (toolbar || root).append(this.button);
    if (tasks.has) this.take();
    tasks.on((what) => {
      if (what === "reset") { this.look.forget(); this.button.hidden = true; this.close(); return; }
      this.take();
      this.button.title = this.title();   // (its tooltip: the server's name for the panel, as the desktop's top bar)
      const act = this.activeId();
      if (act !== this.lastActive) { this.lastActive = act; if (act) this.seek = true; }   // (a start took: its card into view)
      this.button.hidden = false;
      this.render();
    });
    this._keys = (ev) => {
      if (ev.key !== "Escape" || !this.shown) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (this.look.asking()) { this.press("ask:no"); return; }   // (the question first: Escape is its no)
      this.close();
    };
    addEventListener("keydown", this._keys, true);
    addEventListener("resize", () => this.render());
    // a phone's back (the gesture, the system button): it closes the panel (an entry of its own while it shows), not the
    // game; with the question up it is the question's no, as Escape (the panel stays, its entry taken again)
    addEventListener("popstate", () => {
      if (!this.shown || !this.backEntry) return;
      if (this.look.asking()) { this.press("ask:no"); try { history.pushState({ ogTasks: 1 }, ""); } catch { /* */ } return; }
      this.backEntry = false; this.close();
    });
  }
  take() { this.look.take(this.tasks.view(), this.now()); }
  activeId() { for (const t of this.look.view?.tabs || []) for (const c of t.cards) if (c.on) return `${t.id}/${c.id}`; return ""; }
  // the button's name: the server's title for the panel once it sent one
  title() { return this.look.view?.title || this.W.button; }

  // ---- open and close ----------------------------------------------------------------------------------------------
  toggle() { if (this.shown) this.close(); else this.open(); return this.shown; }
  open() {
    if (!this.tasks.has) return false;
    for (const o of this.others()) o?.close?.();
    this.shown = true;
    this.host.hidden = false;
    this.seek = true;   // (the active card, else the first ready one, in view: what the player came for)
    if (this.compact && typeof history !== "undefined" && !this.backEntry) { try { history.pushState({ ogTasks: 1 }, ""); this.backEntry = true; } catch { /* */ } }
    this.send(OPEN_LINE);   // (the server answers with its state: the panel as it is now)
    this.render();
    return true;
  }
  close() {
    if (!this.shown) return;
    this.shown = false;
    this.host.hidden = true;
    this.look.turned = ""; this.look.askLine = "";
    if (this.backEntry) { this.backEntry = false; try { if (history.state?.ogTasks) history.back(); } catch { /* */ } }   // (its entry taken back)
  }
  // every frame (the app's): a claim with no answer given up, the answer's line put away, the Market over it
  tick() {
    if (!this.shown) return;
    const now = this.now(), busy = this.look.busy;
    this.look.tick(now);
    const st = this.answer()?.text || "";
    if (busy !== this.look.busy || st !== this.lastStatus) this.render();
    this.lastStatus = st;
    if (this.others().some((o) => o?.shown)) this.close();
  }
  // a press by its act (tab:<id>, tabs:±1, turn:<id>, claim:<card>, claim:chest, select:<card>, ask:yes|no): the panel's
  // own, or the line sent (a claim, a start)
  press(act) {
    if (this.g?.compact) this.look.hideStatus();   // (a phone: any press puts the last answer away; the next one shows its own)
    if (this.g?.compact && act.startsWith("tabs:")) {   // (a phone's arrow: the next or the previous tab)
      const ts = this.look.view?.tabs || [], i = ts.indexOf(this.look.current()), to = ts[i + (parseInt(act.slice(5), 10) || 0)];
      if (to) act = `tab:${to.id}`; else return null;
    }
    const line = this.look.press(act, this.now());
    if (act.startsWith("tab:")) this.scroll = 0;
    if (line) this.send(line);
    this.render();
    return line;
  }

  // ---- drawing -------------------------------------------------------------------------------------------------------
  geo() {
    if (!this.compact) return geometry();
    const { w: vw, h: vh } = this.screen(), { k, cols, upright } = phoneLayout(vw, vh);
    return geometry(Math.round(vw / k), Math.round(vh / k), cols, true, k, upright);
  }
  // the room the board has: the world's view; a phone's inside its safe area (the notch, the home bar: the host's padding)
  screen() {
    const w = this.root.clientWidth || innerWidth, h = this.root.clientHeight || innerHeight;
    if (!this.compact) return { w, h, l: 0, t: 0 };
    const cs = getComputedStyle(this.host), px = (v) => parseFloat(v) || 0;
    const l = px(cs.paddingLeft), t = px(cs.paddingTop);
    return { w: Math.max(200, w - l - px(cs.paddingRight)), h: Math.max(200, h - t - px(cs.paddingBottom)), l, t };
  }
  render() {
    if (!this.shown) return;
    if (this.holding && performance.now() - this.holdAt < 1500) { this.held = true; return; }   // (after the press's click; a release never seen: not past 1.5 s)
    this.held = false;
    const keep = this.board.querySelector(".tk-grid")?.scrollTop, ct = this.look.current();
    if (ct?.id !== this.drawnTab) this.scroll = 0;   // (another tab: its own cards from the top)
    else if (keep != null) this.scroll = keep;
    this.drawnTab = ct?.id;
    const g = this.g = this.geo();
    g.sticky = g.upright && ct?.chest === "ready" && !!ct.cact;   // (sideways the chest's column keeps its button low enough)
    if (g.sticky) g.grid.h = Math.max(120, g.grid.h - g.cbh - 16);   // (the grid ends over the bar)
    this.board.replaceChildren();
    this.board.style.width = `${g.w}px`; this.board.style.height = `${g.h}px`;
    this.board.classList.toggle("tk-compact", g.compact);
    try { this.draw(g); } catch (e) { console.error("tasks:", e); }
    this.fit(g);
    this.fitHave();
    this.fitTexts();
  }
  // What is in the chest wider than its row (gold, an item, potions and Faith: six slots): its slots a little smaller,
  // down to 0.7 of their size, so the last one (Faith's words) is never cut at the banner's edge
  fitHave() {
    for (const have of this.board.querySelectorAll(".tk-have")) {
      const kids = [...have.children];
      for (let z = 1; have.scrollWidth > have.clientWidth + 0.5 && z > 0.7;) {
        z = Math.max(0.7, z * Math.min(0.97, have.clientWidth / have.scrollWidth));
        for (const k of kids) k.style.zoom = String(z);
        have.style.gap = `${Math.round(8 * z)}px`;
      }
    }
  }
  fit(g) {
    const { w, h, l, t } = this.screen();
    const k = g.compact ? w / g.w : Math.min(1, (w * FIT) / g.w, (h * FIT) / g.h);
    this.scale = k;
    this.board.style.transform = g.compact ? `translate(${l}px, ${t}px) scale(${k})` : `translate(${Math.round((w - g.w * k) / 2)}px, ${Math.round((h - g.h * k) / 2)}px) scale(${k})`;
  }
  // A line longer than its box: smaller first, then on two lines where the box is tall enough, the ellipsis last (the
  // whole text on hover). The server's words are never shortened by the page.
  fitTexts() {
    const sel = ".tk-cname, .tk-tab .tk-tl, .tk-csub, .tk-foot, .tk-note, .tk-start, .tk-claim, .tk-cbtn, .tk-lw, .tk-hw, .tk-atag, .tk-more, .tk-ctitle, .tk-status, .tk-sub, .tk-bline, .tk-bleft, .tk-brew, .tk-ask-row > *, .tk-row";
    const over = (e) => { const r = document.createRange(); r.selectNodeContents(e); const tw = r.getBoundingClientRect().width, b = e.getBoundingClientRect();
      const k = e.offsetWidth ? b.width / e.offsetWidth : 1, cs = getComputedStyle(e), room = (e.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)) * k;
      return tw > room + 0.5; };
    for (const e of this.board.querySelectorAll(sel)) {
      if (!e.textContent || !e.offsetWidth || !over(e)) continue;
      e.title = e.textContent;
      const px = parseFloat(getComputedStyle(e).fontSize) || 16;   // (its own size: the sizes below are px of it)
      const least = Math.max(px * 0.42, 7.5 / (e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1));   // (never under 7.5 px on the screen)
      e.style.fontSize = `${px * 0.86}px`;
      if (!over(e)) continue;
      const h0 = e.clientHeight;   // (two lines only in a box of its own height: one that grows with its text is no fit)
      let fitted = false;   // (then two lines in the box's height, from its own size, a little smaller each try)
      for (let f = Math.min(px, h0 / 2.15); f >= least && !fitted; f *= 0.9) {
        e.style.fontSize = `${f}px`; e.classList.add("tk-two");
        fitted = e.clientHeight <= h0 + 1 && e.scrollHeight <= h0 + 2 && !over(e);
      }
      if (fitted) continue;
      e.classList.remove("tk-two");
      if (px * 0.74 >= least) { e.style.fontSize = `${px * 0.74}px`; if (!over(e)) continue; }   // (one line, smaller)
      e.style.fontSize = "";   // (still too long: the ellipsis, at its own size)
    }
  }
  btn(cls, act, ...kids) {
    const b = el("button", cls);
    b.type = "button";
    b.dataset.act = act;
    b.append(...kids);
    b.addEventListener("click", (ev) => { ev.stopPropagation(); this.press(act); });
    return b;
  }
  draw(g) {
    const v = this.look.view, t = this.look.current();
    this.titleBar(g, t);
    if (!v?.has || !t) { const w = at(el("div", "tk-well tk-none og-thick", v?.has ? this.W.none : "..."), 10, 102, g.w - 20, g.h - 114); this.board.append(w); return; }   // (a state with no tab: the page's own line, not an endless wait)
    this.tabs(g, v);
    this.banner(g.banner, t, g);
    this.cards(g, t);
    if (g.sticky) this.sticky(g, t);
    if (g.compact) this.toast(g);
    if (this.look.asking()) this.ask(g, v);
  }
  // the answer to show now ({text, ok}) or null: the server's sentence for 8 s
  // (a press given up with no answer: the page's own line about the connection, as a refusal)
  answer() {
    const v = this.look.view, now = this.now();
    if (this.look.lostShown(now)) return { text: this.W.lost, ok: false };
    return v?.status && this.look.statusShown(now) ? { text: v.status, ok: !!v.statusOk } : null;
  }
  // a phone: the answer whole, over the board's foot (above the chest's bar; sideways over the cards' pane), as many lines
  // as it needs; a tap goes through it to what is under it (a card's button never blocked) and puts it away
  toast(g) {
    const a = this.answer();
    if (!a) return;
    const t = el("div", `tk-toast ${a.ok ? "ok" : "bad"}`, a.text);
    t.setAttribute("role", "status"); t.dataset.act = "toast";
    const x = g.upright ? 10 : g.grid.x;   // (sideways over the cards' pane: the chest's column and its button stay free)
    t.style.left = `${x}px`; t.style.width = `${g.w - 10 - x}px`;
    t.style.bottom = `${12 + (g.sticky ? g.cbh + 12 + 8 : 0)}px`; t.style.minHeight = `${g.tu}px`;
    this.board.append(t);
  }
  // a phone with the chest ready: its button again at the board's foot, where a thumb is (the banner's stays)
  sticky(g, t) {
    const waiting = this.look.waiting(t.cact), bar = at(el("div", "tk-sticky"), 10, g.h - 12 - g.cbh - 12, g.w - 20, g.cbh + 12);
    const m = this.btn("mk-main tk-cbtn tk-sticky-btn", "claim:chest", document.createTextNode(waiting ? this.W.wait : t.cbtn));
    m.disabled = this.look.busy; m.style.height = `${g.cbh}px`;
    bar.append(m); this.board.append(bar);
  }
  // the question before a start zeroes the active task's progress: the Market's confirm (a veil over the board, the gold
  // box), the server's sentence, its no on the left and its yes on the right; only these two answer while it is up
  ask(g, v) {
    const veil = at(el("div", "tk-veil"), 6, 12, g.w - 12, g.h - 22);
    veil.addEventListener("click", (ev) => ev.stopPropagation());
    const bw = Math.min(560, g.w - 40), bh = Math.max(44, g.tu), box = el("div", "tk-ask");
    box.setAttribute("role", "alertdialog");
    box.style.width = `${bw}px`;
    box.append(el("div", "tk-ask-text", v.ask));
    const row = el("div", "tk-ask-row");
    const no = this.btn("mk-tab tk-ask-no", "ask:no", document.createTextNode(v.no)), yes = this.btn("mk-main tk-ask-yes og-thick", "ask:yes", document.createTextNode(v.yes));
    for (const b of [no, yes]) b.style.height = `${bh}px`;
    row.append(no, yes); box.append(row); veil.append(box);
    this.board.append(veil);
  }
  titleBar(g, t) {
    const bar = at(el("div", "tk-title"), 12, 12, g.w - 24, g.th);
    bar.append(pic("locked", 18, 18, "tk-pic tk-ticon"));
    bar.append(el("span", "tk-name og-thick", String(this.title())));
    const a = g.compact ? null : this.answer();   // (a phone: the answer over the board's foot instead, view toast)
    if (t?.sub && !a) bar.append(el("span", "tk-sub", t.sub));   // (the answer, while it shows, has the bar's whole width)
    bar.append(el("span", "tk-grow"));
    if (a) bar.append(el("span", `tk-status ${a.ok ? "ok" : "bad"}`, a.text));
    const x = el("button", "og-x mk-x tk-x");
    x.type = "button"; x.setAttribute("aria-label", this.W.close); x.dataset.act = "close";
    if (g.tu) x.style.width = x.style.height = `${g.tu}px`;   // (a finger's size)
    x.addEventListener("click", (ev) => { ev.stopPropagation(); this.close(); });
    bar.append(x);
    this.board.append(bar);
  }
  // a phone's strip: the tabs narrower (down to TAB_MIN) when that fits them all across it, else the desktop's width and
  // the arrows; an arrow there is the next or the previous tab, so the shown one is always in the strip
  tabStrip(g, n) {
    if (!g.compact) return { fit: g.tabsFit, tw: 0 };
    const room = g.w - 20, each = Math.floor((room + 4) / Math.max(1, n)) - 4;
    if (each >= TAB_MIN) return { fit: n, tw: Math.min(TAB_W, each) };
    return { fit: Math.max(1, Math.floor((room - 2 * Math.max(40, g.tu + 12) + 4) / (TAB_W + 4))), tw: 0 };
  }
  tabs(g, v) {
    const n = v.tabs.length, { fit, tw } = this.tabStrip(g, n), more = n > fit, L = this.look;
    if (!more) L.tabFirst = 0;
    const ci = v.tabs.indexOf(L.current());
    if (g.compact && ci >= 0) { if (ci < L.tabFirst) L.tabFirst = ci; else if (ci >= L.tabFirst + fit) L.tabFirst = ci - fit + 1; }
    if (L.tabFirst > n - fit) L.tabFirst = Math.max(0, n - fit);
    const row = at(el("div", "tk-tabs"), 10, g.tabY, g.w - 20, g.tabH);
    const size = (b) => { if (g.tu) b.style.height = `${g.tabH}px`; return b; };   // (a phone: every tab a finger's height)
    const arrow = (d, s) => { const b = size(this.btn("mk-tab tk-arrow og-thick", `tabs:${d}`, document.createTextNode(s))); if (g.tu) b.style.width = `${g.tu}px`; return b; };
    if (more && L.tabFirst > 0) row.append(arrow(-1, "<"));   // (a phone: shown while a tab is before the strip)
    const cur = L.current();
    for (let i = L.tabFirst; i < n && i < L.tabFirst + fit; i++) {
      const t = v.tabs[i], on = t === cur;
      const tl = el("span", "tk-tl", t.badge ? `${t.label} ${t.badge}` : t.label);
      if (g.tu) tl.style.height = `${g.tabH - 22}px`;   // (a phone's tall tab: its words may take two lines)
      const b = this.btn(`mk-tab tk-tab${on ? " on" : ""}${t.locked ? " locked" : ""}`, `tab:${t.id}`, tl);
      if (tw) b.style.width = `${tw}px`;
      if (t.locked) b.append(pic("padlock", 18, 22, "tk-pic tk-lock"));
      row.append(size(b));
    }
    if (more && L.tabFirst + fit < n) row.append(arrow(1, ">"));
    this.board.append(row);
  }
  banner(b, t, g) {
    const st = t.chest, ban = at(el("div", `tk-banner tk-${st}`), b.x, b.y, b.w, b.h);
    const two = g.two;   // (a phone: the chest's half over what is in it)
    // the chest on its plinth
    const bs = two ? 104 : b.h - 20, box = at(el("div", "tk-plinth"), 14, 10, bs, bs);
    if (st !== "none") {
      const cs = Math.min(128, bs - 12), c = pic(st === "ready" ? "ready" : st === "claimed" ? "claimed" : "locked", cs, cs, "tk-pic tk-chest");
      at(c, (bs - cs) / 2 - 2, (bs - cs) / 2 - 2); box.append(c);
      if (st === "claimed") { const k = at(el("span", "tk-done"), bs - 32, bs - 32, 26, 26); k.append(check(16)); box.append(k); }
    }
    ban.append(box);
    // its title and line, the segments, the legend
    const tx = 14 + bs + 18, mid = two ? b.w - tx - 14 : b.w * 0.62 - tx + 60;
    const head = two ? at(el("div", "tk-chead tk-chead2"), tx, 10, mid, 42) : at(el("div", "tk-chead"), tx, 14, mid, 30);   // (a phone: room for two lines)
    head.append(el("span", "tk-ctitle og-thick", t.ctitle));
    if (two) ban.append(at(el("div", `tk-csub tk-csub2 ${st}`, t.csub), tx, 54, mid, 44));   // (its own two lines)
    else head.append(el("span", `tk-csub ${st}`, t.csub));
    ban.append(head);
    if (t.segs.length) {
      const room = (two ? b.w - tx - 14 : b.w * 0.62 - tx) - 70, sw = Math.min(44, (room - 4 * (t.segs.length - 1)) / t.segs.length);
      const segs = at(el("div", "tk-segs"), tx, two ? 100 : 60, null, 26);
      for (const s of t.segs) { const e = el("span", `tk-seg ${s === "g" ? "g" : s === "o" ? "o" : s === "c" ? "c" : "off"}`); e.style.width = `${sw}px`; segs.append(e); }
      segs.append(el("span", `tk-cprog og-thick${st === "locked" ? " locked" : ""}`, t.cprog));
      ban.append(segs);
    }
    const leg = two ? at(el("div", "tk-legend tk-legend2"), 14, 132, b.w - 28, 46) : at(el("div", "tk-legend"), tx, 100, mid, 20);   // (a phone: under the chest, two columns)
    // (an idle word: one active task, the counting one grey, the idle dark)
    ["g", "o", t.legend[3] ? "c" : "off", "off"].forEach((c, i) => { if (t.legend[i]) { const p = el("span", "tk-lp"); p.append(el("span", `tk-sw ${c}`), el("span", "tk-lw", t.legend[i])); leg.append(p); } });   // (a swatch and its word stay together)
    ban.append(leg);
    // what is in it, its button, the line under them
    const rx = two ? 14 : b.w * 0.64, ry = g.ry || 0, rw = b.w - 14 - rx;
    const have = at(el("div", "tk-have"), rx, ry + 4, rw, 52);
    have.append(el("span", "tk-hw", t.have));
    for (const it of t.items) have.append(this.slot(it, 52));
    for (const r of t.rows) { const b = el("span", "tk-slot mk-ibox tk-rslot"); b.style.height = "52px"; b.append(el("span", `tk-row tk-row-${r.kind}`, r.text || r.short)); have.append(b); }   // (Faith: its words in a slot as wide as they need, as the desktop's)
    ban.append(have);
    let px = rx;
    const py = ry + 58;
    if (t.pill) { const pw = Math.min(rw * 0.45, 24 + t.pill.length * 9); ban.append(at(el("span", "tk-pill", t.pill), px, py, pw, 32)); px += pw + 12; }   // (a title reward: none in v1)
    if (t.cbtn) {
      const bw = b.x + b.w - 14 - px - b.x;
      if (st === "ready" && t.cact) {
        const waiting = this.look.waiting(t.cact);
        const m = this.btn("mk-main tk-cbtn", "claim:chest", document.createTextNode(waiting ? this.W.wait : t.cbtn));
        m.disabled = this.look.busy;   // (one press at a time: every press button waits with it)
        ban.append(at(m, px, py - 4, bw, g.cbh));
      } else {
        const m = at(el("div", `mk-tab tk-cbtn tk-cbtn-${st}`), px, py - 4, bw, g.cbh);
        if (st === "locked") m.append(pic("padlock", 18, 22, "tk-pic tk-lock"));
        if (st === "claimed") m.append(check(16));
        m.append(el("span", "", t.cbtn));
        ban.append(m);
      }
    }
    if (t.cnote) ban.append(at(el("div", "tk-cnote", t.cnote), rx, ry + 100, rw, 20));
    this.board.append(ban);
  }
  // an item's (item:<type>) picture in its slot, its rarity's ring when the server names one; gold the coin; XP its words
  slot(it, s) {
    const b = el("span", "tk-slot mk-ibox");   // (as wide as its count needs: "100.000" fits, the picture centred over it)
    b.style.minWidth = b.style.height = `${s}px`;
    if (it.key === "gold") b.append(this.icon(GOLD, 22, "tk-coin"));
    else if (it.item >= 0) b.append(this.icon(it.item, s - 20));
    if (it.rarity > 0 && RARITY_FRAME[it.rarity]) { const k = el("span", "mk-rk"); k.style.setProperty("--rc", RARITY_FRAME[it.rarity]); b.append(k); }
    if (it.count) b.append(el("span", "tk-scount", it.count));
    if (it.text) b.title = it.text;
    return b;
  }
  icon(type, size, cls = "") {
    const box = el("span", `mk-ic ${cls}`);
    box.style.width = box.style.height = `${size}px`;
    if (!this.ui?.itemIcon || (this.items && Object.keys(this.items).length && !this.items[String(type)]?.icon)) return box;
    const img = new Image();
    img.src = this.ui.itemIcon(type); img.alt = ""; img.draggable = false; img.width = size; img.height = size;
    box.append(img);
    return box;
  }
  // the monster's picture: its head and shoulders when drawn (the model's), else the atlas's head, else none
  face(actor, size, tint) {
    const box = el("span", `tk-face ${tint || ""}`);
    box.style.width = box.style.height = `${size}px`;
    if (actor == null || actor < 0) return box;
    box.dataset.actor = String(actor);
    // (a picture drawn later goes into its boxes in place: a redraw of the board would drop a click in progress)
    const url = this.portrait(actor, (u) => { if (this.shown) this.fillFaces(actor, u); });
    if (url) { const i = new Image(); i.src = url; i.alt = ""; i.draggable = false; box.append(i); return box; }
    const r = this.ui?.icons?.portraits?.[String(actor)];
    const head = r ? this.ui.iconAt("portraits", r) : null;
    if (head) { head.classList.add("tk-head"); head.style.setProperty("--icon-k", String(size / Math.max(r[2], r[3]))); box.append(head); }   // (scaled whole pixels or not: the box's size)
    return box;
  }
  // a picture drawn after the board: into every box of that monster, the atlas's head it replaces gone
  fillFaces(actor, url) {
    if (!url) { this.render(); return; }
    for (const box of this.board.querySelectorAll(`.tk-face[data-actor="${String(actor)}"]`)) {
      const i = new Image(); i.src = url; i.alt = ""; i.draggable = false; box.replaceChildren(i);
    }
  }
  cards(g, t) {
    const gr = g.grid, grid = at(el("div", "tk-grid mk-scroll"), gr.x, gr.y, gr.w, gr.h);
    const inner = el("div", "tk-cards");
    const rows = Math.ceil(t.cards.length / g.cols);
    inner.style.height = `${rows * g.ch + Math.max(0, rows - 1) * g.gap + 2 * g.pad}px`;
    t.cards.forEach((c, i) => {
      const x = g.pad + (i % g.cols) * (g.cw + g.gap), y = g.pad + Math.floor(i / g.cols) * (g.ch + g.gap);
      inner.append(this.card(c, i, x, y, g.cw, g.ch, g));
    });
    grid.append(inner);
    this.board.append(grid);
    if (this.seek && t.cards.length) {   // the active card (else the first ready one) wholly in the pane
      this.seek = false;
      let i = t.cards.findIndex((c) => c.on);
      if (i < 0) i = t.cards.findIndex((c) => c.state === "ready" && c.act);
      if (i >= 0) {
        const y = g.pad + Math.floor(i / g.cols) * (g.ch + g.gap), room = gr.h - 4;
        if (y - g.pad < this.scroll) this.scroll = Math.max(0, y - g.pad);
        else if (y + g.ch + g.pad > this.scroll + room) this.scroll = y + g.ch + g.pad - room;
      }
    }
    grid.scrollTop = this.scroll;
  }
  card(c, ci, x, y, w, h, g) {
    const L = this.look, turned = L.turned && L.turned === c.id && c.state !== "locked" && c.back.length;
    // (a press anywhere on the card turns it; its claim button is over it and takes its own press)
    const card = at(el("div", `tk-card ${c.state}${turned ? " turned" : ""}${c.on ? " on" : ""}`), x, y, w, h);
    card.dataset.card = c.id; card.dataset.act = `turn:${c.id}`; card.setAttribute("role", "button"); card.tabIndex = 0;
    card.addEventListener("click", (ev) => { ev.stopPropagation(); this.press(`turn:${c.id}`); });
    if (turned) this.back(card, c, w, h); else this.front(card, c, ci, w, h, g);
    return card;
  }
  // a card's name: centred; one too long for the card gets smaller, then two lines, then ends in an ellipsis (not cut at
  // both ends), its whole text the box's title
  name(text, st) {
    const n = el("span", `tk-cname og-thick ${st}`, text);
    n.title = text;
    return n;
  }
  front(card, c, ci, w, h, g) {
    const st = c.state;
    card.append(at(el("span", `tk-band ${st}`), 8, 10, w - 16, 38), at(this.name(c.name, st), 12, 10, w - 24, 38));
    const ax = 14, ay = 54, aw = w - 28, ah = 108, pbox = at(el("span", "tk-pbox"), ax, ay, aw, ah);
    const face = this.face(c.actor, 96, st === "locked" ? "locked" : st === "claimed" ? "claimed" : "");
    at(face, (aw - 4 - 96) / 2, (ah - 4 - 96) / 2); pbox.append(face);
    if (st === "locked") { const k = at(el("span", "tk-lockbox"), (aw - 44) / 2, (ah - 44) / 2, 40, 40); k.append(pic("padlock", 18, 22, "tk-pic tk-lock")); pbox.append(k); }
    if (st === "ready") pbox.append(at(el("span", "tk-bang og-thick", "!"), aw - 4 - 26 - 6, 6, 26, 26));
    if (st === "claimed" && c.stamp) pbox.append(el("span", "tk-stamp og-thick", c.stamp));
    if (c.on && c.atag) pbox.append(at(el("span", "tk-atag", c.atag), 4, 4, null, 26));   // (the active task: the server's word on the picture's corner)
    card.append(pbox);
    const cy = ay + ah + 6;
    if (st === "locked") card.append(at(el("span", "tk-note", c.note), 10, cy + 6, w - 20, 20));
    else {
      const cnt = at(el("span", `tk-count ${st}`), 10, cy, w - 20, 26);
      cnt.append(el("span", "tk-big og-thick", c.count));
      if (c.need) cnt.append(el("span", "tk-need", `/ ${c.need}`));   // (as the desktop: the two numbers as sent, a slash between them)
      card.append(cnt);
    }
    const bar = at(el("span", `tk-bar ${st}`), ax, cy + 32, aw, 14), fillEl = el("span", "tk-fill");
    fillEl.style.width = `${(st === "locked" ? 0 : c.fill) * 100}%`; bar.append(fillEl); card.append(bar);
    const plate = at(el("span", `tk-plate ${st}`), ax, cy + 54, aw, 30);
    if (c.gold) plate.append(this.icon(GOLD, 18, "tk-coin"), el("span", "tk-gold", c.gold));
    if (c.gold && c.xp) plate.append(el("span", "tk-div"));
    if (c.xp) plate.append(el("span", "tk-xp", c.xp));
    card.append(plate);
    const fy = cy + 90, bh = g?.bh || 28;
    if (c.sel) {   // another task that can count: the start (the server's word), where a claim would be
      const waiting = this.look.waiting(c.sel) || this.look.waiting(c.selc);
      const b = at(this.btn("tk-start", `select:${ci}`, document.createTextNode(waiting ? this.W.wait : c.sbtn)), ax + 8, fy, aw - 16, bh);
      b.disabled = this.look.busy;
      card.append(b);
    } else if (st === "ready" && c.act) {
      const waiting = this.look.waiting(c.act);
      const b = at(this.btn("tk-claim", `claim:${ci}`, document.createTextNode(waiting ? this.W.wait : c.btn)), ax + 8, fy, aw - 16, bh);
      b.disabled = this.look.busy;
      card.append(b);
    } else if (c.foot) card.append(at(el("span", "tk-foot", c.foot), 10, fy + 4, w - 20, 20));
  }
  back(card, c, w, h) {
    card.append(at(el("span", "tk-band active"), 8, 10, w - 16, 38), at(this.name(c.name, ""), 12, 10, w - 24, 38));
    const ax = 14, aw = w - 28, s = 64, sl = at(el("span", "tk-slot mk-ibox"), ax, 56, s, s);
    sl.append(this.face(c.actor, s - 12, ""));
    card.append(sl);
    c.back.forEach((line, i) => card.append(at(el("span", "tk-bline", line), ax + s + 10, 60 + i * 24, aw - s - 10, 20)));
    const by = 132, bar = at(el("span", "tk-bar tall"), ax, by, aw, 24), f = el("span", "tk-fill");
    f.style.width = `${c.fill * 100}%`; bar.append(f);
    if (c.bbar) bar.append(el("span", "tk-btext", c.bbar));
    card.append(bar);
    if (c.bleft) card.append(at(el("span", "tk-bleft", c.bleft), ax, by + 30, aw, 20));
    card.append(at(el("span", "tk-rule"), ax, by + 58, aw, 4));
    if (c.brew) card.append(at(el("span", "tk-brew", c.brew), ax, by + 66, aw, 20));
    if (c.more) card.append(at(el("span", "tk-more", c.more), ax, by + 66, aw, 20));   // (Faith, an item: beside the reward's label)
    const row = at(el("span", "tk-brow"), ax, by + 92, aw, 26);
    if (c.gold) row.append(this.icon(GOLD, 22, "tk-coin"), el("span", "tk-bgold og-thick", c.gold));
    row.append(el("span", "tk-grow"));
    if (c.xp) row.append(el("span", "tk-bxp", c.xp));
    card.append(row);
    if (c.bfoot) card.append(at(el("span", "tk-foot", c.bfoot), 10, h - 34, w - 20, 20));
  }
}
