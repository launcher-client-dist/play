// The Task panel's window: the desktop's Task panel, drawn from the server's state (world/tasks.js reads it; its record
// net/taskrec.js). Nothing here decides what the panel shows: which tabs there are, each tab's monsters, counts, rewards,
// its chest and what is in it, and every word are the server's. What is the page's own is only how it is looked at (the
// tab shown, a card turned over, the scroll) and the one press that goes to the server, a claim (one at a time: its
// button reads "..." until the server answers, given up after 6 s). The claim's answer, the server's sentence, shows in
// the title bar for 8 s; the server's fresh state follows it.
//
// The look is the desktop's: its 1240 x 880 board (the Market's window and kit: the game's 9-slice frames, its two
// fonts, the item pictures), scaled down to fit the world's view; the title bar (the server's title, the tab's line,
// the answer, the X), the tabs (as many as the server sends, a padlock on a locked one, arrows past the window's width),
// the chest's banner (locked: closed and padlocked; ready: open and full, the gold frame and its button; claimed: open
// and empty, a check), its segment per task in the state's colour and what is in it (an item in its slot with its
// rarity's ring, gold by the coin, Faith and any other kind as the server's words), and the cards, five a row: the
// monster's head and shoulders, its count, its bar, its reward plate and its line or its claim button; a claimed card
// carries the server's stamp; a press on a card turns it over to the server's lines for it.
// A phone (narrow, or a landscape phone): the same pieces laid out for the screen's width (two cards a row upright).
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
export const TAB_W = 150, COLS = 5, CARD_H_MOST = 300, BANNER_Y = 104, BANNER_H = 140, GRID_Y = 254;
// a phone's board: the board's units per screen pixel and the cards a row, upright and sideways
export const PHONE = { up: { k: 0.68, cols: 2 }, side: { k: 0.6, cols: 5 } };
export const WORDS = {
  pt: { button: "Tarefas", close: "Fechar", wait: "..." },
  en: { button: "Tasks", close: "Close", wait: "..." },
  es: { button: "Tareas", close: "Cerrar", wait: "..." },
  zh: { button: "任务板", close: "关闭", wait: "..." },
};
// the colours (the desktop's: the Market's palette, a card's band by its state)
const C = { band: { active: "#3f3a31", ready: "#7a3e12", claimed: "#2d4a2b", locked: "#2a2a2a" }, readyBg: "#3a2411", green: "#5daa3b",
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

// the layout's sizes for a board (w x h units, cols cards a row) -> the pieces' boxes
export function geometry(w = BOARD_W, h = BOARD_H, cols = COLS, compact = false) {
  const gx = 10, gw = w - 20;
  const banner = compact ? { x: 10, y: BANNER_Y, w: gw, h: cols <= 2 ? 270 : 150 } : { x: 10, y: BANNER_Y, w: gw, h: BANNER_H };
  const gy = banner.y + banner.h + 10, gh = Math.max(120, h - 12 - gy);
  const pad = 12, gap = 14, cw = (gw - 2 * pad - gap * (cols - 1)) / cols;
  const ch = Math.min(CARD_H_MOST, Math.max(290, (Math.min(gh, BOARD_H - 12 - GRID_Y) - 4 - 2 * pad - gap) / 2));   // (two rows in the pane, inside its 2-unit edge)
  return { w, h, cols, compact, banner, grid: { x: gx, y: gy, w: gw, h: gh }, pad, gap, cw, ch, tabsFit: Math.max(1, Math.floor((w - 20 - 40 + 4) / (TAB_W + 4))) };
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
    this.mq = typeof matchMedia === "function" ? matchMedia(COMPACT_QUERY) : null;
    this.compact = !!this.mq?.matches;
    this.mq?.addEventListener?.("change", () => { this.compact = this.mq.matches; this.render(); });
    this.host = el("div", "mk-host tk-host");
    this.host.hidden = true;
    this.board = el("div", "mk-root tk-root og-outline");
    this.board.setAttribute("role", "dialog");
    this.host.append(this.board);
    root.append(this.host);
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
      this.button.hidden = false;
      this.render();
    });
    this._keys = (ev) => {
      if (ev.key !== "Escape" || !this.shown) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      this.close();
    };
    addEventListener("keydown", this._keys, true);
    addEventListener("resize", () => this.render());
  }
  take() { this.look.take(this.tasks.view(), this.now()); }
  // the button's name: the server's title for the panel once it sent one
  title() { return this.look.view?.title || this.W.button; }

  // ---- open and close ----------------------------------------------------------------------------------------------
  toggle() { if (this.shown) this.close(); else this.open(); return this.shown; }
  open() {
    if (!this.tasks.has) return false;
    for (const o of this.others()) o?.close?.();
    this.shown = true;
    this.host.hidden = false;
    this.send(OPEN_LINE);   // (the server answers with its state: the panel as it is now)
    this.render();
    return true;
  }
  close() {
    if (!this.shown) return;
    this.shown = false;
    this.host.hidden = true;
    this.look.turned = "";
  }
  // every frame (the app's): a claim with no answer given up, the answer's line put away, the Market over it
  tick() {
    if (!this.shown) return;
    const now = this.now(), busy = this.look.busy, st = this.look.statusShown(now);
    this.look.tick(now);
    if (busy !== this.look.busy || st !== this.lastStatus) this.render();
    this.lastStatus = this.look.statusShown(now);
    if (this.others().some((o) => o?.shown)) this.close();
  }
  // a press by its act (tab:<id>, tabs:±1, turn:<id>, claim:<card>, claim:chest): the panel's own, or the claim sent
  press(act) {
    const line = this.look.press(act, this.now());
    if (act.startsWith("tab:")) this.scroll = 0;
    if (line) this.send(line);
    this.render();
    return line;
  }

  // ---- drawing -------------------------------------------------------------------------------------------------------
  geo() {
    if (!this.compact) return geometry();
    const vw = this.root.clientWidth || innerWidth, vh = this.root.clientHeight || innerHeight, p = vw < vh ? PHONE.up : PHONE.side;
    return geometry(Math.round(vw / p.k), Math.round(vh / p.k), p.cols, true);
  }
  render() {
    if (!this.shown) return;
    const keep = this.board.querySelector(".tk-grid")?.scrollTop;
    if (keep != null) this.scroll = keep;
    const g = this.g = this.geo();
    this.board.replaceChildren();
    this.board.style.width = `${g.w}px`; this.board.style.height = `${g.h}px`;
    this.board.classList.toggle("tk-compact", g.compact);
    try { this.draw(g); } catch (e) { console.error("tasks:", e); }
    this.fit(g);
  }
  fit(g) {
    const w = this.root.clientWidth || innerWidth, h = this.root.clientHeight || innerHeight;
    const k = g.compact ? w / g.w : Math.min(1, (w * FIT) / g.w, (h * FIT) / g.h);
    this.scale = k;
    this.board.style.transform = g.compact ? `scale(${k})` : `translate(${Math.round((w - g.w * k) / 2)}px, ${Math.round((h - g.h * k) / 2)}px) scale(${k})`;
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
    if (!v?.has || !t) { const w = at(el("div", "tk-well tk-none og-thick", "..."), 10, 102, g.w - 20, g.h - 114); this.board.append(w); return; }
    this.tabs(g, v);
    this.banner(g.banner, t, g);
    this.cards(g, t);
  }
  titleBar(g, t) {
    const bar = at(el("div", "tk-title"), 12, 12, g.w - 24, 34);
    bar.append(pic("locked", 18, 18, "tk-pic tk-ticon"));
    bar.append(el("span", "tk-name og-thick", String(this.title())));
    if (t?.sub) bar.append(el("span", "tk-sub", t.sub));
    bar.append(el("span", "tk-grow"));
    const now = this.now(), v = this.look.view;
    if (v?.status && this.look.statusShown(now)) bar.append(el("span", `tk-status ${v.statusOk ? "ok" : "bad"}`, v.status));
    const x = el("button", "og-x mk-x tk-x");
    x.type = "button"; x.setAttribute("aria-label", this.W.close); x.dataset.act = "close";
    x.addEventListener("click", (ev) => { ev.stopPropagation(); this.close(); });
    bar.append(x);
    this.board.append(bar);
  }
  tabs(g, v) {
    const fit = g.tabsFit, n = v.tabs.length, more = n > fit, L = this.look;
    if (!more) L.tabFirst = 0;
    if (L.tabFirst > n - fit) L.tabFirst = Math.max(0, n - fit);
    const row = at(el("div", "tk-tabs"), 10, 52, g.w - 20, 44);
    if (more && L.tabFirst > 0) row.append(this.btn("mk-tab tk-arrow og-thick", "tabs:-1", document.createTextNode("<")));
    const cur = L.current();
    for (let i = L.tabFirst; i < n && i < L.tabFirst + fit; i++) {
      const t = v.tabs[i], on = t === cur;
      const b = this.btn(`mk-tab tk-tab${on ? " on" : ""}${t.locked ? " locked" : ""}`, `tab:${t.id}`, el("span", "tk-tl", t.badge ? `${t.label} ${t.badge}` : t.label));
      if (t.locked) b.append(pic("padlock", 18, 22, "tk-pic tk-lock"));
      row.append(b);
    }
    if (more && L.tabFirst + fit < n) row.append(this.btn("mk-tab tk-arrow og-thick", "tabs:1", document.createTextNode(">")));
    this.board.append(row);
  }
  banner(b, t, g) {
    const st = t.chest, ban = at(el("div", `tk-banner tk-${st}`), b.x, b.y, b.w, b.h);
    const two = g.compact && g.cols <= 2;   // (an upright phone: the chest's half over what is in it)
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
    const head = at(el("div", "tk-chead"), tx, 14, mid, 30);
    head.append(el("span", "tk-ctitle og-thick", t.ctitle), el("span", `tk-csub ${st}`, t.csub));
    ban.append(head);
    if (t.segs.length) {
      const room = (two ? b.w - tx - 14 : b.w * 0.62 - tx) - 70, sw = Math.min(44, (room - 4 * (t.segs.length - 1)) / t.segs.length);
      const segs = at(el("div", "tk-segs"), tx, 60, null, 26);
      for (const s of t.segs) { const e = el("span", `tk-seg ${s === "g" ? "g" : s === "o" ? "o" : "off"}`); e.style.width = `${sw}px`; segs.append(e); }
      segs.append(el("span", `tk-cprog og-thick${st === "locked" ? " locked" : ""}`, t.cprog));
      ban.append(segs);
    }
    const leg = at(el("div", "tk-legend"), tx, two ? 92 : 100, mid, 20);
    ["g", "o", "off"].forEach((c, i) => { if (t.legend[i]) leg.append(el("span", `tk-sw ${c}`), el("span", "tk-lw", t.legend[i])); });
    ban.append(leg);
    // what is in it, its button, the line under them
    const rx = two ? 14 : b.w * 0.64, ry = two ? 150 : 0, rw = b.w - 14 - rx;
    const have = at(el("div", "tk-have"), rx, ry + 4, rw, 52);
    have.append(el("span", "tk-hw", t.have));
    for (const it of t.items) have.append(this.slot(it, 52));
    for (const r of t.rows) have.append(el("span", `tk-row tk-row-${r.kind}`, r.text || r.short));
    ban.append(have);
    let px = rx;
    const py = ry + 58;
    if (t.pill) { const pw = Math.min(rw * 0.45, 24 + t.pill.length * 9); ban.append(at(el("span", "tk-pill", t.pill), px, py, pw, 32)); px += pw + 12; }   // (a title reward: none in v1)
    if (t.cbtn) {
      const bw = b.x + b.w - 14 - px - b.x;
      if (st === "ready" && t.cact) {
        const waiting = this.look.waiting(t.cact);
        const m = this.btn("mk-main tk-cbtn", "claim:chest", document.createTextNode(waiting ? this.W.wait : t.cbtn));
        m.disabled = waiting;
        ban.append(at(m, px, py - 4, bw, 40));
      } else {
        const m = at(el("div", `mk-tab tk-cbtn tk-cbtn-${st}`), px, py - 4, bw, 40);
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
    const url = this.portrait(actor, () => { if (this.shown) this.render(); });
    if (url) { const i = new Image(); i.src = url; i.alt = ""; i.draggable = false; box.append(i); return box; }
    const r = this.ui?.icons?.portraits?.[String(actor)];
    const head = r ? this.ui.iconAt("portraits", r) : null;
    if (head) { head.classList.add("tk-head"); head.style.setProperty("--icon-k", String(size / Math.max(r[2], r[3]))); box.append(head); }   // (scaled whole pixels or not: the box's size)
    return box;
  }
  cards(g, t) {
    const gr = g.grid, grid = at(el("div", "tk-grid mk-scroll"), gr.x, gr.y, gr.w, gr.h);
    const inner = el("div", "tk-cards");
    const rows = Math.ceil(t.cards.length / g.cols);
    inner.style.height = `${rows * g.ch + Math.max(0, rows - 1) * g.gap + 2 * g.pad}px`;
    t.cards.forEach((c, i) => {
      const x = g.pad + (i % g.cols) * (g.cw + g.gap), y = g.pad + Math.floor(i / g.cols) * (g.ch + g.gap);
      inner.append(this.card(c, i, x, y, g.cw, g.ch));
    });
    grid.append(inner);
    this.board.append(grid);
    grid.scrollTop = this.scroll;
  }
  card(c, ci, x, y, w, h) {
    const L = this.look, turned = L.turned && L.turned === c.id && c.state !== "locked" && c.back.length;
    // (a press anywhere on the card turns it; its claim button is over it and takes its own press)
    const card = at(el("div", `tk-card ${c.state}${turned ? " turned" : ""}`), x, y, w, h);
    card.dataset.card = c.id; card.dataset.act = `turn:${c.id}`; card.setAttribute("role", "button"); card.tabIndex = 0;
    card.addEventListener("click", (ev) => { ev.stopPropagation(); this.press(`turn:${c.id}`); });
    if (turned) this.back(card, c, w, h); else this.front(card, c, ci, w, h);
    return card;
  }
  front(card, c, ci, w, h) {
    const st = c.state;
    card.append(at(el("span", `tk-band ${st}`), 8, 10, w - 16, 38), at(el("span", `tk-cname og-thick ${st}`, c.name), 12, 10, w - 24, 38));
    const ax = 14, ay = 54, aw = w - 28, ah = 108, pbox = at(el("span", "tk-pbox"), ax, ay, aw, ah);
    const face = this.face(c.actor, 96, st === "locked" ? "locked" : st === "claimed" ? "claimed" : "");
    at(face, (aw - 4 - 96) / 2, (ah - 4 - 96) / 2); pbox.append(face);
    if (st === "locked") { const k = at(el("span", "tk-lockbox"), (aw - 44) / 2, (ah - 44) / 2, 40, 40); k.append(pic("padlock", 18, 22, "tk-pic tk-lock")); pbox.append(k); }
    if (st === "ready") pbox.append(at(el("span", "tk-bang og-thick", "!"), aw - 4 - 26 - 6, 6, 26, 26));
    if (st === "claimed" && c.stamp) pbox.append(el("span", "tk-stamp og-thick", c.stamp));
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
    const fy = cy + 90;
    if (st === "ready" && c.act) {
      const waiting = this.look.waiting(c.act);
      const b = at(this.btn("tk-claim", `claim:${ci}`, document.createTextNode(waiting ? this.W.wait : c.btn)), ax + 8, fy, aw - 16, 28);
      b.disabled = waiting;
      card.append(b);
    } else if (c.foot) card.append(at(el("span", "tk-foot", c.foot), 10, fy + 4, w - 20, 20));
  }
  back(card, c, w, h) {
    card.append(at(el("span", "tk-band active"), 8, 10, w - 16, 38), at(el("span", "tk-cname og-thick", c.name), 12, 10, w - 24, 38));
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
    const row = at(el("span", "tk-brow"), ax, by + 92, aw, 26);
    if (c.gold) row.append(this.icon(GOLD, 22, "tk-coin"), el("span", "tk-bgold og-thick", c.gold));
    row.append(el("span", "tk-grow"));
    if (c.xp) row.append(el("span", "tk-bxp", c.xp));
    card.append(row);
    if (c.bfoot) card.append(at(el("span", "tk-foot", c.bfoot), 10, h - 34, w - 20, 20));
  }
}
