// The Market window: the desktop's Market, drawn from the server's rows (world/market.js reads them; net/marketrecs.js
// carries them). Nothing here decides what the Market shows or does: each press sends its act and the fields on screen,
// and the server answers with the whole window again. What the window does by itself, as the desktop does:
//   - a press never waits: "Loading..." over the body after 150 ms (it takes the body's presses, so nothing goes twice),
//     given up after 6 s with "No answer from the server" and the window usable again; the title bar and its X stay above
//     every veil, and the X closes at once (no answer needed);
//   - a field typed and not sent keeps its text over a push; number fields take digits only, kept within their range,
//     with - and + (and Max); the listing fee, the sums and the main button's label follow the fields as typed;
//   - a search goes 400 ms after the last key; a confirm's action takes no press until the view's wait is over;
//   - each list's room is measured and sent with every press, and a room that changed asks for the view again;
//   - Escape: a field lets go, then the dropdown shuts, then the confirm goes back, then the window closes.
// The window is laid out on a fixed 1240 x 880 board (the desktop's), scaled down to fit the world's view.
// The button: in the toolbar (a phone: the side column), shown only while this connection's server runs the Market for
// us. The Market opens at a depot: a press with the depot open opens it at once; near a depot (25 cells) the page walks
// there, opens the depot, then the Market; farther, a line says to go to one.
import { parseView, inPane, options, cardOptions, richText, fmt, typedDigits, stepped, itemKey, rgb, MarketForm,
  ConfirmWait, Busy, escapeStep, RARITY_TEXT, RARITY_FRAME, SEARCH_MS, CAPS_MS, CAP_MOST, CONFIRM_ACTS, BUSY_GIVE_UP_MS } from "../world/market.js";
import { isDepotWindow, isDepot, nearestDepot, cellsOf } from "../world/depot.js";
import { wordsFor } from "./words.js";
import { marketTipLines } from "../world/look.js";

export const BOARD_W = 1240, BOARD_H = 880, FIT = 0.94;
// A phone (narrow, or a landscape phone): the window fills the screen and shows one pane at a time, the item's form
// pinned at the bottom of its pane, a confirm over the whole screen, an item's tooltip on a long press
export const COMPACT_QUERY = "(max-width: 767px), (max-height: 500px) and (orientation: landscape)";
export const PANES = { three: ["nav", "list", "detail"], two: ["left", "right"], dock: ["left", "right"] };
export const FIRST_PANE = { three: "list", two: "left", dock: "left" };
export const DOCK_ASK_MS = 5000;   // after a depot's open was sent, its window comes within this to open the Market on Depot
export const LONG_PRESS_MS = 450;
// an upright phone's tabs: shorter words, so all five fit the width (the Market's language: the server has en and pt)
export const SHORT_TABS = {
  en: { "tab:buy": "Browse", "tab:sell": "Depot", "tab:mine": "Offers", "tab:inbox": "Inbox", "tab:history": "History" },
  pt: { "tab:buy": "Explorar", "tab:sell": "Depot", "tab:mine": "Ofertas", "tab:inbox": "Inbox", "tab:history": "Histórico" },
};
export const shortTab = (lang, act, label) => SHORT_TABS[lang]?.[act] ?? label;
// the pane a press leads to on a phone (null: the pane stays; "first": the layout's first)
export function paneAfter(act) {
  const a = String(act || "");
  if (a.startsWith("item:")) return "detail";
  if (a === "nav:all" || a === "nav:fav" || /^nav:\d+:\d+$/.test(a)) return "list";
  if (a.startsWith("sel:")) return "right";
  if (a.startsWith("tab:")) return "first";
  return null;
}
// the console's lines about the presses (F12 > Console shows what a press did): a button's name, an answer's line
// a press held on a button still on the page, for at most HOLD_DRAW_MS: the window's drawing waits for its release
export const HOLD_DRAW_MS = 1500;
export const heldPress = (b, at, now) => !!b && b.isConnected !== false && !b.disabled && now - (at ?? now) < HOLD_DRAW_MS;
export const pressName = (b) => String(b?.getAttribute?.("aria-label") || b?.textContent || "").trim().slice(0, 40) || "a button";
export function answerLine(v) {
  const what = v.modal ? `the confirm "${v.modal.title}"` : v.state !== "open" ? "the window closed" : "the window";
  return `market: answer ${v.ack}: ${what}${v.status ? `, ${v.status.ok ? "ok" : "refused"} ${v.status.code} "${v.status.text}"` : ""}`;
}
export const WALK_MOST = 25;        // the Market's button walks to a depot this near (cells), no farther
export const WALK_GIVE_UP_MS = 20000;
export const DEPOT_ANSWER_MS = 3000;   // after the walk ended, the depot's window comes within this, or the Market is not opened
// the buy box (Browse's foot): its two modes' row and its buy button
export const BUY_MODES = "bmode", BUY_ACT = "ask:buy";
// whether a "seg" row is drawn as a labelled segmented control: only the buy box's two modes
export function segmented(r) { return !!r && r.k === "seg" && r.f[1] === BUY_MODES; }
export const GOLD = 76, LETTER = 292;   // the gold item (the coin) and the Old Letter (the Inbox's envelope)
// a list's row height and gap on the board (what a page of it holds), and a depot slot's
const ROOM = { list: [60, 4], inbox: [64, 6], mine: [66, 8] }, SLOT = [62, 8];

export const WORDS = {
  pt: { button: "Mercado", title: "Abrir o Mercado (num depósito)", goDepot: "Vá até um depósito para abrir o Mercado",
    loading: "Carregando...", noAnswer: "Sem resposta do servidor. Tente de novo.", broken: "Algo deu errado.", retry: "Tentar de novo", close: "Fechar", back: "Voltar", categories: "Categorias", drop: "Jogar no chão", amount: "Quantidade", all: "Tudo" },
  en: { button: "Market", title: "Open the Market (at a depot)", goDepot: "Go to a depot to open the Market",
    loading: "Loading...", noAnswer: "No answer from the server. Try again.", broken: "Something went wrong.", retry: "Retry", close: "Close", back: "Back", categories: "Categories", drop: "Drop on ground", amount: "Amount", all: "All" },
  es: { button: "Mercado", title: "Abrir el Mercado (en un depósito)", goDepot: "Ve a un depósito para abrir el Mercado",
    loading: "Cargando...", noAnswer: "Sin respuesta del servidor. Inténtalo de nuevo.", broken: "Algo salió mal.", retry: "Reintentar", close: "Cerrar", back: "Volver", categories: "Categorías", drop: "Tirar al suelo", amount: "Cantidad", all: "Todo" },
  zh: { button: "市场", title: "打开市场（在仓库）", goDepot: "前往仓库以打开市场",
    loading: "加载中……", noAnswer: "服务器没有响应。请再试一次。", broken: "出错了。", retry: "重试", close: "关闭", back: "返回", categories: "分类", drop: "丢在地上", amount: "数量", all: "全部" },
};

// ---- small DOM pieces ------------------------------------------------------------------------------------------------
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const SVG_NS = "http://www.w3.org/2000/svg";
// a small vector picture: paths [[d, {attrs}]...] in a 16x16 box (no markup strings)
function svg(size, paths, box = "0 0 16 16") {
  const s = document.createElementNS(SVG_NS, "svg");
  s.setAttribute("width", size); s.setAttribute("height", size); s.setAttribute("viewBox", box); s.setAttribute("shape-rendering", "crispEdges");
  for (const [tag, attrs] of paths) {
    const p = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
    s.append(p);
  }
  return s;
}
const STAR = "M8 1l2 5h5l-4 3 2 6-5-4-5 4 2-6-4-3h5z";
const star = (size, on) => svg(size, [["path", { d: STAR, fill: on ? "#E8B547" : "transparent", stroke: "#E8B547", "stroke-width": "1" }]]);
const gridIcon = () => svg(18, [["path", { d: "M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z", fill: "#8A8A8A" }]]);
const magnifier = () => svg(16, [["circle", { cx: "6.5", cy: "6.5", r: "4.5", stroke: "#8C8C8C", "stroke-width": "2", fill: "none" }],
  ["path", { d: "M10 10l5 5", stroke: "#8C8C8C", "stroke-width": "2" }]]);
const chevron = () => { const s = svg(10, [["path", { d: "M3 1h1v1h1v1h1v1h1v2H6v1H5v1H4v1H3z", fill: "#C8743A" }]], "0 0 10 10"); s.setAttribute("class", "mk-chev"); return s; };
const tick = () => svg(16, [["path", { d: "M2 8l4 4 8-8", stroke: "#6FCF84", "stroke-width": "3", fill: "none" }]]);

export class MarketWindow {
  // root: the world's element; link: net/marketrecs.js's MarketLink; ui: loadUi()'s (itemIcon); items: the item table
  // (which types have a picture); depotUse: ui/depotuse.js's (the walk to a depot); toolbar: where the button goes;
  // s: the GameSession (its position, its windows); say(text): a short status line of the page's
  constructor(root, link, { ui = null, items = {}, depotUse = null, inventory = null, toolbar = null, s = null, say = () => {}, lang = "pt", now = () => performance.now() } = {}) {
    Object.assign(this, { root, link, ui, items, depotUse, s, say, now });
    this.inv = inventory;        // ui/inventory.js: its depot and bag windows drawn in the Depot tab
    // the depot opened from the world (a chest's use, the Depot button): the Market opens on its Depot tab, shown only when
    // the server answers with the depot docked in it (else closed unseen, and not asked again on this connection)
    this.dockAsked = null; this.autoDock = false; this.noDock = false; this.pickedId = null;
    if (depotUse) depotUse.onOpen = () => { this.dockAsked = this.now(); };
    this.W = wordsFor(WORDS, lang);
    this.pageLang = lang;
    this.form = new MarketForm();
    this.wait = new ConfirmWait();
    this.busy = new Busy();
    this.view = null;            // the last view (parsed)
    this.shown = false;          // the window is on screen
    this.want = false;           // a press asked for it: it shows with the next open view
    this.pendingDepot = null;    // {at}: walking to a depot to open the Market there
    this.dropOpen = -1;          // the dropdown whose menu is open (its row's index), -1 none
    this.focus = null;           // {name, modal, start, end}: the field with the keyboard, put back after each draw
    this.caps = {}; this.capsSent = {}; this.depotCols = 0; this.depotLines = 0;
    this.capsTimer = null; this.searchTimer = null;
    this.live = [];              // what follows the fields as typed: functions that set their node
    this.tipEl = null;
    // a phone's layout: one pane at a time (this.pane: the one shown, null: the layout's first)
    this.mq = typeof matchMedia === "function" ? matchMedia(COMPACT_QUERY) : null;
    this.compact = !!this.mq?.matches;
    this.mq?.addEventListener?.("change", () => { this.compact = this.mq.matches; this.render(); });
    this.pane = null;
    this.longPress = null;
    // the window
    this.host = el("div", "mk-host");
    this.host.hidden = true;
    this.board = el("div", "mk-root og-outline");
    this.board.setAttribute("role", "dialog");
    this.host.append(this.board);
    root.append(this.host);
    this.veil = el("div", "mk-loading");
    this.veil.append(el("span", "", this.W.loading));
    // the button
    this.button = el("button", "market-button og-btn og-btn-small og-outline", this.W.button);
    this.button.type = "button";
    this.button.title = this.W.title;
    this.button.hidden = !link.served;
    this.button.onclick = () => this.press();
    (toolbar || root).append(this.button);
    link.onServed = (on) => { this.button.hidden = !on; this.noDock = false; if (!on) this.hide(); };
    link.onView = (text) => this.onView(text);
    // Escape, before the page's own keys (a field of ours, then the menu, then the confirm, then the window)
    this._keys = (ev) => {
      if (ev.key !== "Escape" || !this.shown) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      this.escape();
    };
    addEventListener("keydown", this._keys, true);
    addEventListener("resize", () => this.fit());
    this.board.addEventListener("click", () => { if (this.dropOpen >= 0) { this.dropOpen = -1; this.render(); } });
    // (a finger on the board anywhere but a picture puts away a tooltip a long press showed)
    this.board.addEventListener("pointerdown", (ev) => { if (this.tipEl && !ev.target.closest?.(".mk-tipped")) this.hideTip(); });
    // the console says when a press on a button was let go off it (the browser makes no click of it: nothing is sent)
    this.board.addEventListener("pointerdown", (ev) => { this.downOn = ev.target.closest?.("button") || null; this.downAt = this.now(); }, true);
    // while a button is held the window is not drawn again (a new button under the pointer gets no click: the press was
    // lost whenever the server's view came between the press and its release); the drawing waits for the release
    const up = (ev) => {
      const b = this.downOn;
      this.downOn = null;
      if (ev.type === "pointerup") {
        if (b && !b.contains(ev.target)) console.info(`market: a press on "${pressName(b)}" was let go ${b.isConnected ? "off it" : "after the window was drawn again"}: no click`);
        else if (b && b.disabled) console.info(`market: "${pressName(b)}" is off: no press`);
      }
      if (this.renderOwed) setTimeout(() => { if (this.renderOwed) this.render(); }, 0);   // (after the click this release makes)
    };
    addEventListener("pointerup", up, true);
    addEventListener("pointercancel", up, true);
  }

  // ---- open and close ----------------------------------------------------------------------------------------------
  windows() { return this.s?.world?.windows || new Map(); }
  depotOpen() { return [...this.windows().values()].some(isDepot); }
  me() { return this.s?.walker?.predicted?.() || this.s?.world?.pos || null; }
  // the button: closes an open window; else opens the Market at the depot (walking to a near one first)
  press() {
    if (this.shown || this.want) { this.close(); return "close"; }
    if (this.depotOpen()) { this.open(); return "open"; }
    const me = this.me(), near = me && this.depotUse ? nearestDepot(me, WALK_MOST) : null;
    if (!near) { this.say(this.W.goDepot); return "far"; }
    const how = this.depotUse.use(near.chest);
    if (!how) return "noway";
    this.pendingDepot = { at: this.now() };
    return how;   // "open" (on its spot: the depot opens now) or "walk"
  }
  // the window at once, over its last view or an empty board, "Loading..." until the view comes
  open() {
    this.pendingDepot = null;
    this.want = true;
    this.show();
    this.busy.opening(this.now());
    this.request("", false, false, true);
  }
  show() {
    if (this.shown) return;
    this.shown = true;
    this.host.hidden = false;
    this.render();
  }
  hide() {
    this.shown = false; this.want = false; this.pendingDepot = null; this.autoDock = false;
    this.inv?.setDock(null); this.dockCount = null;
    this.downOn = null; this.renderOwed = false;
    this.host.hidden = true;
    this.busy.answered();
    this.dropOpen = -1; this.focus = null;
    this.hideTip();
    clearTimeout(this.capsTimer); clearTimeout(this.searchTimer);
    if (document.activeElement && this.board.contains(document.activeElement)) document.activeElement.blur();
    // (a field's focus may have scrolled the page under the window, the phone's on-screen keyboard most of all: back to 0)
    for (const e of [document.scrollingElement, this.root]) if (e && (e.scrollTop || e.scrollLeft)) { e.scrollTop = 0; e.scrollLeft = 0; }
  }
  // the X, Escape, the button again: the window goes now and the server is told (it answers nothing)
  close() {
    const was = this.shown || this.want;
    this.hide();
    if (was) this.link.request("close");
  }

  // ---- the server's side -------------------------------------------------------------------------------------------
  onView(text) {
    const v = parseView(text);
    // (the last press answered, and what it answered: a view pushed unasked carries neither)
    if (v.ack != null) { this.lastAck = v.ack; this.lastAnswer = { ack: v.ack, status: v.status }; }
    if (v.ack != null && v.ack === this.pressRid) { this.pressRid = null; console.info(answerLine(v)); }
    this.busy.answered();
    if (v.state !== "open") { this.view = v; this.hide(); return; }
    if (this.autoDock && !this.shown) {   // (the depot's own open: shown only as the docked Depot tab)
      this.autoDock = false;
      if (v.layout !== "dock") { this.noDock = true; this.want = false; this.link.request("close"); console.info("market: no docked Depot tab from this server"); return; }
    }
    if (!this.shown && !this.want) { this.link.request("close"); return; }   // (a view for a window we closed: no more, please)
    // the last action's answer stays until the next press: a view the server pushes unasked (the depot changed) has none
    if (v.status) this.keptStatus = v.status; else if (this.keptStatus) v.status = this.keptStatus;
    this.view = v;
    this.dropSaved = null;   // (a view from the server takes the drop's confirm away)
    this.form.setView(v);
    this.wait.update(v, this.now());
    this.dropOpen = -1;
    this.show();
    this.render();
  }
  // one press: its act and the form's fields (a confirm's own when `modal`); quiet: asked by the window itself (a list's
  // room, a search as typed): no veil
  request(act, modal = false, quiet = false, force = false) {
    if (String(act).startsWith("og:")) { this.local(act); return null; }   // (the page's own: the drop's confirm, never sent)
    if (!force && !quiet && this.busy.at) { console.info(`market: "${act}" not sent: the last press still waits for its answer`); return null; }   // (a press already waits: the veil takes this one)
    const m = modal || CONFIRM_ACTS.has(act);
    const pairs = this.form.pairs(m, this.caps);
    for (const n of Object.keys(this.caps)) this.capsSent[n] = this.caps[n];
    this.form.clearTyped();
    // (the last action's answer stays until the next press: what the window asks by itself, a list's room or a search
    // as typed, is no press, and its answer brings no line of its own)
    if (!quiet) { if (this.view) this.view.status = null; this.keptStatus = null; }
    if (!m) { const next = paneAfter(act); if (next) this.pane = next === "first" ? null : next; }
    clearTimeout(this.searchTimer);
    const rid = this.link.request(act, pairs);
    if (rid == null) { if (!quiet) console.info(`market: "${act}" not sent${this.link.served ? "" : ": no Market on this connection"}`); return null; }
    if (!quiet && !force) { this.busy.press(this.now()); this.pressRid = rid; console.info(`market: "${act}" sent (${rid})`); }
    return rid;
  }

  // the Market on its Depot tab, asked quietly: the window shows with the answer (onView)
  openDock() {
    this.pendingDepot = null; this.want = true; this.autoDock = true;
    this.request("tab:sell", false, true);
  }
  // each frame: the veil and its give-up, a confirm's wait that ended, the walk to a depot
  tick(now = this.now()) {
    if (this.dockAsked != null) {
      // (the Market's own button walks there too: it opens the Market as it was, not this)
      if (this.shown || this.want || now - this.dockAsked > DOCK_ASK_MS) this.dockAsked = null;
      else if (!this.pendingDepot && !this.noDock && this.link.served && this.depotOpen()) { this.dockAsked = null; this.openDock(); }
    }
    const pd = this.pendingDepot;
    if (pd) {
      // (the walk's own open goes when it arrives; the depot's window comes with the server's answer a moment later: the
      // wait counts from when the walk ended, not from the press)
      if (this.depotUse?.pending) pd.walked = now;
      if (this.depotOpen()) this.open();
      else if (now - pd.at > WALK_GIVE_UP_MS || now - (pd.walked ?? pd.at) > DEPOT_ANSWER_MS) this.pendingDepot = null;
    }
    if (!this.shown) return;
    if (this.renderOwed && !this.held(now)) this.render();
    const st = this.busy.state(now);
    const on = st === "veil";
    if (on !== this.board.contains(this.veil) || (on && this.veil.parentNode !== this.board)) {
      if (on) { this.veil.firstChild.textContent = this.words().loading; this.board.append(this.veil); } else this.veil.remove();
    }
    if (st === "gave-up") this.gaveUp();
    for (const b of this.board.querySelectorAll("[data-wait]")) {
      if (this.wait.left(now) <= 0 && b.dataset.wait === "1") { b.disabled = b.dataset.on !== "1"; b.dataset.wait = "0"; }
    }
  }
  // no answer: the window usable again, the line kept (as the last action's answer) over the view asked for now
  gaveUp() {
    console.warn(`market: no answer to the last press (${this.pressRid ?? "?"}) in ${BUSY_GIVE_UP_MS / 1000} s`);
    this.pressRid = null;
    this.veil.remove();
    const st = { ok: false, text: this.words().noAnswer, code: "no_answer" };
    this.keptStatus = st;
    if (this.view) this.view.status = st;
    this.render();
    if (!this.view) { const bar = this.board.querySelector(".mk-status"); if (bar) { bar.className = "mk-status bad"; bar.textContent = st.text; } }
    this.link.request("", this.form.pairs(false, this.caps));   // (the view as the server has it)
  }
  // the window's own words: in the Market's language (the view's), else the page's
  words() {
    const l = this.view?.lang;
    return l === "pt" ? WORDS.pt : l === "en" ? (this.pageLang === "es" || this.pageLang === "zh" ? wordsFor(WORDS, this.pageLang) : WORDS.en) : this.W;
  }
  escape() {
    const field = this.board.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement;
    const step = escapeStep({ field, menu: this.dropOpen >= 0, confirm: !!this.view?.rows.some((r) => r.modal), busy: !!this.busy.at });
    if (step === "blur") { this.focus = null; document.activeElement.blur(); }
    else if (step === "menu") { this.dropOpen = -1; this.render(); }
    else if (step === "back") { if (this.dropSaved) this.dropEnd(); else this.request("modal:close", true); }
    else if (step === "close") this.close();
    return step;
  }

  // ---- drawing -----------------------------------------------------------------------------------------------------
  fit() {
    if (!this.shown) return;
    if (this.compact) { this.scale = 1; this.board.style.transform = "none"; return; }
    const w = this.root.clientWidth || innerWidth, h = this.root.clientHeight || innerHeight;
    const k = Math.min(1, (w * FIT) / BOARD_W, (h * FIT) / BOARD_H);
    this.scale = k;
    this.board.style.transform = `translate(${Math.round((w - BOARD_W * k) / 2)}px, ${Math.round((h - BOARD_H * k) / 2)}px) scale(${k})`;
  }
  // a button of the window is held down (for a moment: a press held longer no longer holds the drawing)
  held(now = this.now()) { return heldPress(this.downOn, this.downAt, now); }
  render() {
    if (!this.shown) return;
    if (this.held()) { this.renderOwed = true; return; }
    this.renderOwed = false;
    this.saveFocus();
    this.hideTip();
    this.live = [];
    try { this.draw(); } catch (e) { console.error("market:", e); this.broken(); }
    if (this.busy.state(this.now()) === "veil") this.board.append(this.veil);
    this.fit();
    this.restoreFocus();
    this.measure();
  }
  broken() {
    this.board.replaceChildren(this.titleBar());
    const b = el("div", "mk-body mk-broken");
    b.append(el("div", "", this.words().broken), this.button_("mk-btn mk-main", this.words().retry, () => this.request("")));
    this.board.append(b);
  }
  saveFocus() {
    const a = document.activeElement;
    if (a instanceof HTMLInputElement && this.board.contains(a) && a.dataset.field) {
      this.focus = { name: a.dataset.field, modal: a.dataset.modal === "1", start: a.selectionStart, end: a.selectionEnd };
    }
  }
  restoreFocus() {
    const f = this.focus;
    if (!f) return;
    const inp = [...this.board.querySelectorAll("input[data-field]")].find((i) => i.dataset.field === f.name && (i.dataset.modal === "1") === f.modal);
    if (!inp) return;
    inp.focus({ preventScroll: true });
    const n = inp.value.length;
    try { inp.setSelectionRange(Math.min(f.start ?? n, n), Math.min(f.end ?? n, n)); } catch { /* (a field that takes no selection) */ }
  }
  // the pane shown on a phone: the one the last press led to when this layout has it, else the layout's first
  paneNow() {
    const panes = PANES[this.view?.layout] || [];
    return panes.includes(this.pane) ? this.pane : FIRST_PANE[this.view?.layout] || null;
  }
  showPane(name) { this.pane = name; this.render(); }
  // on a phone, every pane but the one shown is put away
  panes(body) {
    if (!this.compact) return;
    const now = this.paneNow();
    body.dataset.pane = now || "";
    for (const p of body.querySelectorAll(":scope > [data-pane-name]")) p.classList.toggle("mk-pane-off", p.dataset.paneName !== now);
  }
  // a phone: a pane with a form (the item's, the sell button) is its back bar, a scroll area that ends where the form
  // begins, and the form; nothing of the pane ever lies under the form
  pinFoot(pane, foot) {
    if (!this.compact || !foot || foot.parentNode !== pane) return;
    const back = pane.querySelector(":scope > .mk-back"), area = el("div", "mk-scrollarea mk-scroll");
    for (const c of [...pane.children]) if (c !== foot && c !== back) area.append(c);
    foot.classList.add("mk-foot");
    pane.replaceChildren(...(back ? [back] : []), area, foot);
  }
  // a phone's "back" bar at the top of a pane: its label and the pane it goes back to
  backBar(label, to) { return this.button_("mk-btn mk-back", `‹ ${label}`, () => this.showPane(to)); }
  draw() {
    const v = this.view;
    // a phone on its side: little height, so the tabs share the title's row (the name gives way)
    const wide = this.compact && (this.root.clientWidth || innerWidth) > (this.root.clientHeight || innerHeight);
    this.wide = wide;
    this.board.classList.toggle("mk-compact", this.compact);
    this.board.classList.toggle("mk-wide", wide);
    const title = this.titleBar();
    this.board.replaceChildren(title);
    if (!v) { this.board.append(el("div", "mk-body"), el("div", "mk-status")); return; }
    if (wide) title.insertBefore(this.tabsRow(), title.children[1] || null);
    else this.board.append(this.tabsRow());
    const body = el("div", "mk-body");
    if (v.layout === "three") this.browse(body);
    else if (v.layout === "two") this.depot(body);
    else if (v.layout === "dock") this.dockTab(body);
    else if (v.rows.some((r) => !r.modal && (r.k === "xrow" || r.k === "meter"))) this.inbox(body);
    else this.full(body);
    this.panes(body);
    this.board.append(body, this.statusBar());
    this.syncDock();
    if (v.rows.some((r) => r.modal)) this.confirm();
  }
  // the inventory's windows docked while the Depot tab shows, given back otherwise
  syncDock() {
    if (!this.inv) return;
    const on = this.shown && this.view?.layout === "dock";
    if (!on) { this.inv.setDock(null); return; }
    if (!this.inv.dock) this.inv.setDock({ pick: (it) => this.pickItem(it), picked: this.pickedId, onDraw: () => this.dockDrawn(), onBag: () => { if (this.compact) this.showPane("right"); } });
    this.inv.dock.picked = this.pickedId;
    this.inv.markPicked();
  }
  button_(cls, text, onclick) {
    const b = el("button", cls, text);
    b.type = "button";
    if (onclick) b.addEventListener("click", (ev) => { ev.stopPropagation(); try { onclick(ev); } catch (e) { console.error("market:", e); this.broken(); } });
    return b;
  }
  icon(key, size) {
    const box = el("span", "mk-ic");
    box.style.width = box.style.height = `${size}px`;
    const { type } = itemKey(key);
    if (type < 0 || !this.ui?.itemIcon || (this.items && Object.keys(this.items).length && !this.items[String(type)]?.icon)) return box;
    const img = new Image();
    img.src = this.ui.itemIcon(type); img.alt = ""; img.draggable = false; img.width = size; img.height = size;
    box.append(img);
    return box;
  }
  coin(size = 16) { const c = this.icon(`item:${GOLD}:0`, size); c.classList.add("mk-coin"); return c; }
  // an item in its box: the picture, and its rarity as a ring of the rarity's colour (Common none)
  ibox(key, size, pic, frame) {
    const b = el("span", "mk-ibox");
    b.style.width = b.style.height = `${size}px`;
    b.append(this.icon(key, pic));
    this.ring(b, key, frame);
    return this.withTip(b, [], key);
  }
  ring(box, key, frame) {
    const r = itemKey(key).rarity;
    if (!r) return;
    const k = el("span", "mk-rk");
    k.style.setProperty("--rc", rgb(frame, RARITY_FRAME[r]));
    box.append(k);
  }
  priceEl(text, cls = "") { const p = el("span", "mk-price"); p.append(this.coin(16), el("span", `mk-n ${cls}`, text)); return p; }
  // the item's tooltip beside its picture while the pointer is on it (a finger: held still on it), each line centred in
  // its colours: every item picture has one (key: its "item:<type>:<rarity>"), the item's tooltip as the inventory shows
  // it (world/look.js marketTipLines), with the server's `tip` lines after the picture (its stats) when the view has them
  withTip(anchor, tips = [], key = null) {
    if (key) anchor._tipKey = key;
    if (tips.length || !anchor._tips) anchor._tips = tips;
    if (anchor._tipOn || (!anchor._tips.length && !anchor._tipKey)) return anchor;
    anchor._tipOn = true;
    const lines = () => this.tipLines(anchor);
    anchor.classList.add("mk-tipped");
    anchor.addEventListener("mouseenter", () => { if (!this.compact) this.showTip(anchor, lines()); });
    anchor.addEventListener("mouseleave", () => { if (!this.longPress?.shown) this.hideTip(); });
    // a finger: held still on the picture shows its tooltip (a phone has no hover); a tap elsewhere puts it away
    anchor.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "mouse") return;
      if (this.longPress) clearTimeout(this.longPress.t);
      const lp = { x: ev.clientX, y: ev.clientY, shown: false };
      lp.t = setTimeout(() => { this.showTip(anchor, lines()); lp.shown = true; this.longPress = lp; navigator.vibrate?.(10); }, LONG_PRESS_MS);
      this.longPress = lp;
    });
    const stop = () => { if (this.longPress && !this.longPress.shown) clearTimeout(this.longPress.t); };
    anchor.addEventListener("pointerup", stop);
    anchor.addEventListener("pointercancel", stop);
    anchor.addEventListener("pointermove", (ev) => { const lp = this.longPress; if (lp && !lp.shown && Math.hypot(ev.clientX - lp.x, ev.clientY - lp.y) > 10) clearTimeout(lp.t); });
    anchor.addEventListener("contextmenu", (ev) => ev.preventDefault());
    return anchor;
  }
  // the picture's lines: the server's rows in the view's language, else the item's own in the page's
  tipLines(anchor) {
    const rows = anchor._tips || [], key = anchor._tipKey || rows.key || null;
    if (!key) return rows.map((t) => ({ parts: richText(t.f[2], rgb(t.f[1], "#F8F8F8")) }));
    return marketTipLines(this.items, key, rows, rows.length ? this.view?.lang || this.lang : this.lang);
  }
  showTip(anchor, lines) {
    this.hideTip();
    if (!lines.length) return;
    const box = el("div", "mk-tip");
    for (const t of lines) {
      const line = el("div", "mk-tl");
      for (const part of t.parts) { const sp = el("span", "", part.text); if (part.color) sp.style.color = part.color; line.append(sp); }
      box.append(line);
    }
    this.board.append(box);
    const k = this.scale || 1, a = anchor.getBoundingClientRect(), bd = this.board.getBoundingClientRect();
    const W = this.compact ? this.board.clientWidth : BOARD_W, H = this.compact ? this.board.clientHeight : BOARD_H;
    let x = (a.right - bd.left) / k + 6, y = (a.top - bd.top) / k;
    if (x + box.offsetWidth > W) x = (a.left - bd.left) / k - 6 - box.offsetWidth;
    // (a phone: under the picture, kept inside the screen)
    if (x < 0 || this.compact) { x = Math.max(0, Math.min(W - box.offsetWidth, (a.left - bd.left) / k)); y = (a.bottom - bd.top) / k + 6; }
    if (y + box.offsetHeight > H) y = H - box.offsetHeight;
    box.style.left = `${Math.max(0, x)}px`; box.style.top = `${Math.max(0, y)}px`;
    this.tipEl = box;
  }
  hideTip() { if (this.tipEl) { this.tipEl.remove(); this.tipEl = null; } if (this.longPress) { clearTimeout(this.longPress.t); this.longPress = null; } }
  tipsAfter(rows, i) { const out = []; for (let j = i + 1; j < rows.length && rows[j].k === "tip"; j++) out.push(rows[j]); return out; }

  // ---- the frame ---------------------------------------------------------------------------------------------------
  titleBar() {
    const t = el("div", "mk-title");
    t.append(el("div", "mk-name og-thick", String(this.view?.title || "MARKET").replace(/ /g, "")));
    if (this.compact && this.view) t.append(...this.wallet());
    if (this.view) {
      const pt = this.view.lang === "pt";
      t.append(this.button_("mk-btn mk-lang", pt ? "PT" : "EN", () => this.request(pt ? "lang:en" : "lang:pt")));
    }
    const x = this.button_("og-x mk-x", "", () => this.close());
    x.setAttribute("aria-label", this.words().close);
    t.append(x);
    return t;
  }
  tabsRow() {
    const v = this.view, tabs = el("div", "mk-tabs");
    const short = this.compact && !this.wide;
    for (const tb of v.tabs) {
      const b = this.button_(`mk-tab${tb.on ? " on" : ""}`, short ? shortTab(v.lang, tb.act, tb.label) : tb.label, () => this.request(tb.act));
      if (short) b.setAttribute("aria-label", tb.label);
      if (tb.badge) b.append(el("span", "mk-badge", tb.badge));
      tabs.append(b);
    }
    if (!this.compact) { tabs.append(el("div", "mk-grow")); tabs.append(...this.wallet()); }
    // a row that still does not fit says so: a fade and an arrow at the edge that has more (until it is scrolled to)
    const hint = () => {
      const more = tabs.scrollWidth > tabs.clientWidth + 1;
      tabs.classList.toggle("mk-more-r", more && tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 1);
      tabs.classList.toggle("mk-more-l", more && tabs.scrollLeft > 1);
    };
    tabs.addEventListener("scroll", hint, { passive: true });
    requestAnimationFrame?.(hint);
    return tabs;
  }
  // the depot's gold and the inbox's room (a desktop: at the right of the tabs; a phone: in the title bar)
  wallet() {
    const v = this.view, out = [];
    if (v.money) { const w = el("div", "mk-wallet"); w.append(this.coin(22), el("span", "mk-gold", v.money.f[2] || "")); out.push(w); }
    if (v.kv) {
      if (!this.compact) out.push(el("div", "mk-vdiv"));
      const ib = this.button_("mk-inboxbtn", "", () => this.request("tab:inbox"));
      ib.append(this.icon(`item:${LETTER}:0`, 22), el("span", "", this.compact ? v.kv.f[2] || "" : `${v.kv.f[1] || ""} ${v.kv.f[2] || ""}`));
      ib.setAttribute("aria-label", `${v.kv.f[1] || ""} ${v.kv.f[2] || ""}`);
      out.push(ib);
    }
    return out;
  }
  statusBar() {
    const v = this.view, st = el("div", `mk-status${v.status ? (v.status.ok ? " ok" : " bad") : ""}`);
    if (v.status) { if (v.status.ok) st.append(tick()); st.append(el("span", "mk-fade", v.status.text)); }
    else {
      const hint = v.rows.find((r) => r.k === "hint" && !r.modal && r.pane === "detail");
      if (hint && !v.rows.some((r) => r.k === "ititle")) st.append(el("span", "", hint.f[2] || ""));
    }
    return st;
  }

  // ---- Browse ------------------------------------------------------------------------------------------------------
  browse(body) {
    const v = this.view, nav = el("nav", "mk-nav mk-scroll");
    nav.dataset.paneName = "nav";
    for (const r of inPane(v, "nav")) {
      if (r.k === "navc") {
        const isCat = r.f[2] !== "-", on = r.f[5] === "1", open = r.f[4] === "1";
        const b = this.button_(`mk-navc${isCat ? " cat" : ""}${on ? " on" : ""}${open ? " open" : ""}`, "", () => this.request(r.f[1]));
        if (isCat) b.append(this.icon(r.f[2], 28));
        else b.append(r.f[1] === "nav:fav" ? star(18, true) : gridIcon());
        b.append(el("span", "mk-grow", r.f[3] || ""));
        if (r.f[6] != null && r.f[6] !== "") b.append(el("span", "mk-cnt", r.f[6]));
        if (isCat) b.append(chevron());
        nav.append(b);
      } else if (r.k === "navs") {
        const b = this.button_(`mk-navs${r.f[5] === "1" ? " on" : ""}`, "", () => this.request(r.f[1]));
        const w = el("span", "mk-icw");
        if (r.f[2] !== "-") w.append(this.icon(r.f[2], 24));
        b.append(w, el("span", "mk-grow", r.f[3] || ""), el("span", "mk-cnt", r.f[4] || ""));
        nav.append(b);
      } else if (r.k === "rule") nav.append(el("div", "mk-navrule"));
    }
    body.append(nav);
    const list = el("div", "mk-list"), rows = inPane(v, "list");
    list.dataset.paneName = "list";
    // (a phone: the way back to the categories, beside the search when there is one)
    const back = this.compact ? this.backBar(this.words().categories, "nav") : null;
    if (back && !rows.some((r) => r.k === "input")) list.append(back);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.k === "input") {
        const sr = el("div", "mk-searchrow"), lab = el("label", "mk-search");
        lab.append(magnifier(), this.textField(r, false));
        if (back) sr.append(back);
        sr.append(lab);
        if (rows[i + 1]?.k === "btn") {
          const sb = rows[++i];
          const b = this.button_("mk-btn mk-sort", `${sb.f[2] || ""} `, () => this.request(sb.f[1]));
          b.append(el("span", "mk-caret", "▾"));
          sr.append(b);
        }
        list.append(sr);
      } else if (r.k === "h") {
        const cr = el("div", "mk-crumbrow");
        cr.append(el("span", "mk-crumb", r.f[1] || ""), el("span", "mk-cnt", r.f[2] || ""));
        list.append(cr);
      } else if (r.k === "irow" || r.k === "hint") {
        const box = el("div", "mk-rows");
        box.dataset.list = "list";
        for (; i < rows.length && (rows[i].k === "irow" || rows[i].k === "hint"); i++) box.append(rows[i].k === "irow" ? this.irow(rows[i]) : el("div", "mk-empty", rows[i].f[2] || ""));
        i--;
        list.append(box);
      } else if (r.k === "pager") list.append(this.pager(r));
    }
    if (!list.querySelector(".mk-rows")) { const box = el("div", "mk-rows"); box.dataset.list = "list"; list.insertBefore(box, list.querySelector(".mk-pager")); }
    body.append(list);
    const det = el("div", "mk-detail");
    det.dataset.paneName = "detail";
    if (this.compact) det.append(this.backBar(this.words().back, "list"));
    this.detail(det, inPane(v, "detail"), inPane(v, "foot"));
    body.append(det);
  }
  irow(r) {
    const act = r.f[1] !== "-";
    const b = this.button_(`mk-irow${r.f[7] === "1" ? " on" : ""}${r.f[8] === "1" ? " dim" : ""}`, "", act ? () => this.request(r.f[1]) : null);
    b.append(this.ibox(r.f[2], 44, 32, r.f[3]));
    const t = el("span", "mk-txt");
    t.append(el("span", "mk-nm", r.f[4] || ""), el("span", "mk-sub", r.f[5] || ""));
    b.append(t);
    if (r.f[6] && r.f[6] !== "-") b.append(this.priceEl(r.f[6]));
    return b;
  }
  pager(r, compact = false) {
    const pages = +r.f[5] || 1;
    if (pages <= 1 && compact) return null;
    const n = el("nav", `mk-pager${pages <= 1 ? " hid" : ""}`);
    const prev = this.button_("mk-btn mk-pg", r.f[6] || "< Prev", () => this.request(r.f[2]));
    prev.disabled = !r.f[2] || r.f[2] === "-";
    const next = this.button_("mk-btn mk-pg", r.f[7] || "Next >", () => this.request(r.f[3]));
    next.disabled = !r.f[3] || r.f[3] === "-";
    const of = el("span", "mk-of", r.f[8] || `${r.f[4]} / ${r.f[5]}`);
    n.append(prev, of, next);
    return n;
  }
  textField(r, modal) {
    const inp = el("input", "mk-input");
    inp.type = "text"; inp.placeholder = r.f[2] || ""; inp.value = this.form.value(r.f[1], modal);
    inp.setAttribute("aria-label", r.f[2] || r.f[1]);
    inp.dataset.field = r.f[1]; inp.dataset.modal = modal ? "1" : "0";
    inp.maxLength = 32;
    const live = r.f[6] === "1";
    inp.addEventListener("input", () => {
      this.form.set(r.f[1], modal, inp.value);
      if (live) { clearTimeout(this.searchTimer); this.searchTimer = setTimeout(() => this.request("", modal, true), SEARCH_MS); }
    });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { clearTimeout(this.searchTimer); this.request("", modal); } });
    return inp;
  }
  detail(det, rows, foot) {
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.k === "icon") {
        const head = el("div", "mk-head");
        head.append(this.withTip(this.ibox(r.f[1], 80, 56, RARITY_FRAME[itemKey(r.f[1]).rarity].slice(1)), this.tipsAfter(rows, i)));
        const col = el("div", "mk-col");
        head.append(col);
        for (i++; i < rows.length && (rows[i].k === "tip" || rows[i].k === "ititle" || rows[i].k === "drop" || (rows[i].k === "hint" && rows[i - 1].k !== "drop" && rows[i - 1].k !== "hint")); i++) {
          const q = rows[i];
          if (q.k === "ititle") {
            const nr = el("div", "mk-nmrow");
            nr.append(el("span", "mk-hname og-thick", q.f[2] || ""));
            if (q.f[1] && q.f[1] !== "-") { const st = this.button_("mk-star", "", () => this.request(q.f[1])); st.append(star(20, q.f[3] === "1")); nr.append(st); }
            col.append(nr);
          } else if (q.k === "drop") col.append(this.dropdown(q));
          else if (q.k === "hint") col.append(this.rarityLine(q, r.f[1]));
        }
        i--;
        det.append(head);
      } else if (r.k === "stat") {
        const sb = el("div", "mk-stats");
        let k = 0;
        for (; i < rows.length && rows[i].k === "stat"; i++, k++) {
          if (k) sb.append(el("div", "mk-vd"));
          const s = rows[i], d = el("div", "mk-stat"), vr = el("span", "mk-vrow");
          d.append(el("span", "mk-lb", s.f[1] || ""));
          vr.append(el("span", k === 0 ? "mk-big" : k === 1 ? "mk-mid" : "mk-grn", s.f[2] || ""));
          if (s.f[3] === "1" && k === 0) vr.append(this.coin(28));
          if (s.f[4]) { const nt = el("span", "mk-note", s.f[4]); nt.style.color = rgb(s.f[5], "#8C8C8C"); vr.append(nt); }
          d.append(vr); sb.append(d);
        }
        sb.append(el("div", "mk-grow"));
        if (rows[i]?.k === "link") { const l = rows[i]; sb.append(this.button_("mk-link", (l.f[2] || "").replace(/>$/, "›"), () => this.request(l.f[1]))); i++; }
        i--;
        det.append(sb);
      } else if (r.k === "rule") det.append(el("div", "mk-rule"));
      else if (r.k === "seg" && r.f.length > 4) {   // the book: its two sides as pills, then its offers
        const book = el("div", "mk-book"), pills = el("div", "mk-pills");
        for (const o of options(r.f[3], r.f[2])) {
          pills.append(this.button_(`mk-btn mk-pill${o.on ? " on" : ""}${o.rgb ? " grn" : ""}`, o.label, () => this.request(`${r.f[1]}:${o.id}`)));
        }
        pills.append(el("span", "mk-grow"), el("span", "mk-rule-t", r.f[4] || ""));
        book.append(pills);
        const offers = el("div", "mk-offers mk-scroll");
        for (i++; i < rows.length && (rows[i].k === "orow" || rows[i].k === "hint"); i++) offers.append(rows[i].k === "orow" ? this.orow(rows[i]) : el("div", "mk-dashed", rows[i].f[2] || ""));
        i--;
        book.append(offers);
        det.append(book);
      } else if (r.k === "hint") det.append(el("div", "mk-hint", r.f[2] || ""));
    }
    if (foot.length) { const box = this.formBox(foot, false, false); det.append(box); this.pinFoot(det, box); }
  }
  // "Common - you have 1": the rarity in its colour, the rest dim
  rarityLine(q, key) {
    const ln = el("span", "mk-sub"), p = String(q.f[2] || "").split(" - ");
    const rc = el("span", "", p[0]);
    rc.style.color = RARITY_TEXT[itemKey(key).rarity];
    ln.append(rc);
    if (p.length > 1) ln.append(document.createTextNode(` · ${p.slice(1).join(" - ")}`));
    return ln;
  }
  dropdown(r) {
    const wrap = el("div", "mk-subrow"), opts = options(r.f[3], r.f[2]), cur = opts.find((o) => o.on);
    const idx = this.view.rows.indexOf(r);
    const b = this.button_("mk-btn mk-drop", `${cur ? cur.label : r.f[2] || ""} `, () => { this.dropOpen = this.dropOpen === idx ? -1 : idx; this.render(); });
    b.append(el("span", "mk-caret", "▾"));
    if (cur?.rgb) b.style.color = `#${cur.rgb}`;
    wrap.append(b);
    if (r.f[4]) wrap.append(el("span", "mk-sub", r.f[4]));
    if (this.dropOpen === idx) {
      const m = el("div", "mk-menu");
      for (const o of opts) {
        const ob = this.button_(o.on ? "on" : "", "", () => { this.dropOpen = -1; if (!o.on) this.request(`${r.f[1]}:${o.id}`); else this.render(); });
        ob.append(el("span", "mk-grow", o.label));
        if (o.rgb) ob.style.color = `#${o.rgb}`;
        m.append(ob);
      }
      wrap.append(m);
    }
    return wrap;
  }
  orow(r) {
    const act = r.f[1] !== "-", button = r.f[11] && r.f[11] !== "-", picked = r.f[2] === "1", accent = r.f[12] && r.f[12] !== "-";
    const isBuy = /^(want|quer)/.test(r.f[6] || "");   // (a buy order's line: "wants 2" / "quer 2": its price in green, as the desktop)
    const b = this.button_(`mk-orow${picked ? " on" : ""}${accent || isBuy ? " grn" : ""}${!act && !picked ? " dim" : ""}`, "", act && !button ? () => this.request(r.f[1]) : null);
    if (!act && !button) b.disabled = true;
    if (act && !button) b.append(el("span", "mk-radio"));
    const pr = el("span", "mk-pr");
    pr.append(this.coin(16), el("span", "mk-n", r.f[3] || ""));
    b.append(pr);
    const t = el("span", "mk-txt"), who = el("span", `mk-who${r.f[5] === "1" ? " anon" : ""}`, r.f[4] || "");
    if (r.f[13] && r.f[13] !== "-") who.style.color = `#${r.f[13]}`;
    const sub = el("span", "mk-sub");
    sub.append(document.createTextNode(`${r.f[6] || ""} · `));
    const ends = el("span", "", r.f[7] || "");
    ends.style.color = rgb(r.f[8], "#8C8C8C");
    sub.append(ends);
    t.append(who, sub);
    b.append(t);
    if (r.f[9]) { const tag = el("span", "mk-tag", r.f[9]), c = rgb(r.f[10], "#8C8C8C"); tag.style.color = c; tag.style.background = tagBg(c); b.append(tag); }
    if (button) b.append(this.button_("mk-btn mk-small", r.f[11], () => this.request(r.f[1])));
    return b;
  }

  // ---- forms: Browse's foot, Depot's box ---------------------------------------------------------------------------
  formBox(rows, modal, depot) {
    const box = el("div", "mk-box");
    let main = null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.k === "box" || r.k === "endbox" || r.k === "hold" || r.k === "fee") continue;
      if (r.k === "seg") {
        const sg = el("div", "mk-seg2");
        for (const o of options(r.f[3], r.f[2])) sg.append(this.button_(`mk-btn${o.on ? " on" : ""}`, o.label, () => this.request(`${r.f[1]}:${o.id}`)));
        if (segmented(r)) {
          // the buy box's two modes: a small joined control after its label (the server's, when it sends one), so the
          // chosen mode never reads as the button under it
          const sr = el("div", "mk-segrow");
          if (r.f[4]) sr.append(el("span", "mk-seglb", r.f[4]));
          sg.classList.add("mk-segc");
          sr.append(sg);
          box.append(sr);
        } else box.append(sg);
      } else if (r.k === "h" && depot) {
        const bh = el("div", "mk-boxh");
        bh.append(el("span", "mk-h", r.f[1] || ""), el("span", "mk-r", r.f[2] || ""));
        box.append(bh);
      } else if (r.k === "h") {
        // Browse's Wanted box: "Sell to <who>", its first word in green, then what you have at the right
        const st = el("div", "mk-sellto"), m = /^(\S+)\s(.*)$/.exec(r.f[1] || "");
        st.append(el("span", "mk-lb", m ? m[1] : r.f[1] || ""), el("span", "mk-who", m ? m[2] : ""), el("span", "mk-grow"), el("span", "mk-have", r.f[2] || ""));
        box.append(st);
      } else if (r.k === "orow") {
        const of = el("div", "mk-offers mk-scroll");
        for (; i < rows.length && rows[i].k === "orow"; i++) of.append(this.orow(rows[i]));
        i--;
        box.append(of);
      } else if (r.k === "num") {
        const fr = el("div", "mk-frow");
        fr.append(this.stepper(r, modal, depot));
        const next = rows[i + 1], pair = r.f[8] === "pair" && next;
        if (pair && next.k === "num") { fr.append(el("span", "mk-grow"), this.stepper(next, modal, depot)); i++; }
        else if (pair && next.k === "sum") {
          fr.append(el("span", "mk-grow"), el("span", "mk-sumlb", next.f[1] || ""));
          const sv = el("span", `mk-sumv${isGreen(rows) ? " grn" : ""}`);
          this.follow(() => { const s = this.form.sumOf(next.f[2], next.f[3], next.f[4], modal); sv.textContent = s ? fmt(s.v) : "-"; });
          fr.append(sv, this.coin(16));
          i++;
        }
        box.append(fr);
      } else if (r.k === "sug") {
        const sg = el("div", "mk-sugs");
        const prev = box.lastChild;
        if (prev?.dataset?.suglabel) { sg.append(el("span", "mk-lb", prev.textContent)); prev.remove(); }
        for (; i < rows.length && rows[i].k === "sug"; i++) sg.append(this.sugChip(rows[i], modal));
        i--;
        box.append(sg);
      } else if (r.k === "hint") {
        const hn = el("span", "mk-fhint", r.f[2] || "");
        if (r.f[1] && r.f[1] !== "-") hn.style.color = `#${r.f[1]}`;
        if (rows[i + 1]?.k === "sug") hn.dataset.suglabel = "1";
        box.append(hn);
      } else if (r.k === "check") {
        const ck = this.button_(`mk-check${r.f[3] === "1" ? " on" : ""}`, "", () => this.request(r.f[1], modal));
        ck.append(el("span", "mk-bx"), el("span", "", r.f[2] || ""));
        box.append(ck);
      } else if (r.k === "rule") box.append(el("div", "mk-rule"));
      else if (r.k === "sum") {
        const big = r.f[5] === "big", sr = el("div", `mk-sumrow${big ? "" : " small"}`), lb = el("span", "mk-lb");
        const fm = /^(.*?)(\(.*\))$/.exec(r.f[1] || "");
        if (fm) lb.append(document.createTextNode(fm[1]), el("span", "mk-fee", fm[2])); else lb.textContent = r.f[1] || "";
        const ve = el("span", "mk-v");
        this.follow(() => { const s = this.form.sumOf(r.f[2], r.f[3], r.f[4], modal); ve.textContent = s ? fmt(s.v) : "-"; });
        sr.append(lb, ve, this.coin(big && depot ? 28 : 16));
        box.append(sr);
      } else if (r.k === "live") main = this.liveButton(r, modal);
      else if (r.k === "btn") {
        const bb = this.button_(`mk-btn mk-main${r.f[5] === "3E9A52" ? " grn" : ""}`, r.f[2] || "", () => this.request(r.f[1], modal));
        bb.disabled = r.f[4] !== "1" || r.f[1] === "-";
        main = bb;
      }
    }
    if (!depot) { if (main) box.append(main); return box; }
    const frag = document.createDocumentFragment();
    frag.append(box);
    if (main) frag.append(main);
    return frag;
  }
  follow(fn) { fn(); this.live.push(fn); }
  updateLive() { for (const fn of this.live) fn(); }
  stepper(r, modal, depot) {
    const frag = document.createDocumentFragment(), name = r.f[1], lo = r.f[4] || "0", hi = r.f[5] || null, isPrice = name === "price";
    frag.append(el("label", "mk-lb", r.f[2] || ""));
    const inp = el("input", "mk-input");
    inp.type = "text"; inp.inputMode = "numeric"; inp.value = this.form.value(name, modal);
    inp.dataset.field = name; inp.dataset.modal = modal ? "1" : "0";
    inp.setAttribute("aria-label", r.f[2] || name);
    const step = (d) => { inp.value = stepped(inp.value, d, lo, hi); this.form.set(name, modal, inp.value); this.render(); };
    frag.append(this.button_("mk-btn mk-step dec", "−", () => step(-1)));
    const pf = el("span", isPrice ? "mk-pricef" : "mk-num");
    pf.append(inp);
    if (isPrice) pf.append(this.coin(16));
    frag.append(pf);
    inp.addEventListener("input", () => {
      const v = typedDigits(inp.value, hi);
      if (v !== inp.value) inp.value = v;
      this.form.set(name, modal, inp.value);
      this.updateLive();
    });
    frag.append(this.button_("mk-btn mk-step inc", "+", () => step(1)));
    if (r.f[7]) {
      if (depot && !isPrice) frag.append(this.button_("mk-btn mk-after", r.f[7], () => { inp.value = String(hi ?? inp.value); this.form.set(name, modal, inp.value); this.render(); }));
      else frag.append(el("span", "mk-after", r.f[7]));
    }
    return frag;
  }
  sugChip(r, modal) {
    const b = this.button_("mk-sug", String(r.f[3] || "").replace(" - ", " · "), () => { this.form.set(r.f[1], modal, r.f[2]); this.render(); });
    this.follow(() => { b.className = `mk-sug${this.form.value(r.f[1], modal) === r.f[2] ? " on" : ""}`; });
    return b;
  }
  liveButton(r, modal) {
    const buy = r.f[1] === BUY_ACT;
    const b = this.button_(`mk-btn mk-main${r.f[4] === "3E9A52" ? " grn" : ""}${buy ? " mk-buy" : ""}`, "", () => this.request(r.f[1], modal));
    this.follow(() => { b.textContent = this.form.liveLabel(r, modal); });
    b.disabled = r.f[3] !== "1";
    return b;
  }

  // ---- Depot -------------------------------------------------------------------------------------------------------
  depot(body) {
    const v = this.view, left = el("div", "mk-left"), rows = inPane(v, "left");
    left.dataset.paneName = "left";
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.k === "h") { const hr = el("div", "mk-hrow"); hr.append(el("span", "mk-h", r.f[1] || ""), el("span", "mk-cnt", r.f[2] || "")); left.append(hr); }
      else if (r.k === "slot") {
        const wrap = el("div", "mk-gridwrap"), grid = el("div", "mk-grid");
        wrap.dataset.list = "depot";
        wrap.append(grid);
        const cols = this.depotCols || 6;
        grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
        let n = 0;
        for (; i < rows.length && rows[i].k === "slot"; i++, n++) grid.append(this.slot(rows[i]));
        i--;
        const lines = this.depotLines || Math.ceil(n / cols);
        for (; n < cols * lines; n++) grid.append(el("div", "mk-slot empty"));
        left.append(wrap);
      } else if (r.k === "hint") {
        if (!left.querySelector(".mk-gridwrap")) { const w2 = el("div", "mk-gridwrap"); w2.dataset.list = "depot"; w2.append(el("div", "mk-center", r.f[2] || "")); left.append(w2); }
        else left.append(el("span", "mk-hint", r.f[2] || ""));
      } else if (r.k === "pager") left.append(this.pager(r));
    }
    body.append(left);
    const right = el("div", "mk-right"), rr = inPane(v, "right"), foot = inPane(v, "foot");
    right.dataset.paneName = "right";
    if (this.compact) right.append(this.backBar(this.words().back, "left"));
    if (!rr.some((x) => x.k === "icon")) { right.append(el("div", "mk-center", rr[0]?.f[2] || "")); body.append(right); return; }
    for (let i = 0; i < rr.length; i++) {
      const r = rr[i];
      if (r.k === "icon") {
        const head = el("div", "mk-head");
        head.append(this.withTip(this.ibox(r.f[1], 80, 56, RARITY_FRAME[itemKey(r.f[1]).rarity].slice(1)), this.tipsAfter(rr, i)));
        const col = el("div", "mk-col");
        head.append(col);
        for (i++; i < rr.length && (rr[i].k === "tip" || rr[i].k === "ititle" || rr[i].k === "hint"); i++) {
          if (rr[i].k === "ititle") col.append(el("span", "mk-hname og-thick", rr[i].f[2] || ""));
          else if (rr[i].k === "hint") col.append(this.rarityLine(rr[i], r.f[1]));
        }
        i--;
        right.append(head);
      } else if (r.k === "h" && rr[i + 1]?.k === "cards") {
        const cb = el("div", "mk-cardsblock");
        cb.append(el("span", "mk-h", r.f[1] || ""), this.cards(rr[i + 1]));
        right.append(cb);
        i++;
      } else if (r.k === "box") {
        let j = i + 1;
        while (j < rr.length && rr[j].k !== "endbox") j++;
        right.append(this.formBox(rr.slice(i + 1, j).concat(foot), false, true));
        i = j;
      }
    }
    const main = right.lastElementChild?.classList.contains("mk-main") ? right.lastElementChild : null;
    this.pinFoot(right, main);
    body.append(right);
  }
  // ---- Depot, with the depot docked (`layout dock`): the depot's window on the left, the bags opened from it on the
  // right (both drawn by ui/inventory.js, moved here), the strip at the bottom: the item picked in either and its cards
  dockTab(body) {
    const v = this.view, left = el("div", "mk-dleft"), right = el("div", "mk-dright");
    left.dataset.paneName = "left"; right.dataset.paneName = "right";
    body.classList.add("mk-dock");
    const lh = inPane(v, "left").find((r) => r.k === "h"), rr = inPane(v, "right"), rh = rr.find((r) => r.k === "h");
    const hl = el("div", "mk-hrow"), cnt = el("span", "mk-cnt", this.depotCount());
    hl.append(el("span", "mk-h", lh?.f[1] || ""), cnt);
    this.dockCount = cnt;
    left.append(hl);
    const hr = el("div", "mk-hrow");
    hr.append(el("span", "mk-h", rh?.f[1] || ""), el("span", "mk-cnt", rh && rh.f[2] !== "-" ? rh.f[2] || "" : ""));
    right.append(hr);
    if (this.inv) { left.append(this.inv.dockL); right.append(this.inv.dockR); }
    const hints = el("div", "mk-dhints");
    for (const r of rr) if (r.k === "hint") hints.append(el("span", "mk-hint", r.f[2] || ""));
    right.append(hints);
    // a phone: one pane at a time, switched here; the strip stays pinned under them
    if (this.compact) {
      const sw = el("div", "mk-dswitch"), now = this.paneNow();
      sw.append(this.button_(`mk-btn${now === "left" ? " on" : ""}`, lh?.f[1] || "", () => this.showPane("left")),
        this.button_(`mk-btn${now === "right" ? " on" : ""}`, rh?.f[1] || "", () => this.showPane("right")));
      body.append(sw);
    }
    body.append(left, right, this.strip());
    this.dockDrawn();
  }
  // "Drop on ground" (the desktop's twin): one item goes at once; a stack asks how many first, in the Market's own confirm
  // (the sell form's look: the item, the amount with - + and All, Back and the drop), starting with the whole stack as a
  // drag does and kept within 1..the stack. That confirm is the page's own: rows laid over the server's view (kept, given
  // back at Back, Escape or the drop; a new view takes it away); its acts start "og:" and never reach the server.
  dropPress() {
    const f = this.inv?.dockDropItem?.(this.pickedId);
    if (!f) return;
    const n = f.item.count ?? 1;
    if (n <= 1) { this.inv.dockDrop(this.pickedId, 1); return; }
    const rows = inPane(this.view, "strip"), ic = rows.find((x) => x.k === "icon"), ti = rows.find((x) => x.k === "ititle");
    const sub = ic ? rows.slice(rows.indexOf(ic) + 1).find((x) => x.k === "hint") : null;
    if (!ic) return;
    const W = this.words(), rar = sub && sub.f[1] === "-" ? String(sub.f[2] || "").split(" - ")[0] : "";
    const ask = parseView(["OGPNL1", `modal\t${W.drop}\t0`, `irow\t-\t${ic.f[1]}\t-\t${n} x ${ti?.f[2] || ""}\t${rar}\t-\t0\t0`, "rule", "box",
      `num\tog.n\t${W.amount}\t${n}\t1\t${n}\t1\t${W.all}`, "endbox", `btn\tog:back\t${W.back}\t1\t1`, `btn\tog:go\t${W.drop}\t1\t1`, "endmodal", ""].join("\n"));
    this.dropSaved = this.view;
    this.dropCount = n;
    this.view = { ...this.view, rows: [...this.view.rows, ...ask.rows], modal: ask.modal };
    this.form.setView(this.view);
    this.form.typed[1] = new Map();
    this.render();
  }
  dropEnd() {
    if (!this.dropSaved) return;
    this.view = this.dropSaved;
    this.dropSaved = null;
    this.form.setView(this.view);
    this.form.typed[1] = new Map();
    this.render();
  }
  local(act) {
    if (act === "og:back") this.dropEnd();
    else if (act === "og:go" && this.dropSaved) {
      const most = this.dropCount, typed = String(this.form.value("og.n", true)).trim();
      const v = /^\d+$/.test(typed) ? Math.max(1, Math.min(most, +typed)) : most;   // (nothing typed: all of it)
      this.dropEnd();
      this.inv?.dockDrop?.(this.pickedId, v);
    }
  }
  // "17 / 48": the depot's items and its cells, as its window has them now
  depotCount() {
    const d = [...this.windows().values()].find(isDepot);
    return d ? `${d.items.filter(Boolean).length} / ${cellsOf(d, 0)}` : "";
  }
  dockDrawn() {
    if (this.dockCount) this.dockCount.textContent = this.depotCount();
  }
  pickItem(it) {
    this.pickedId = it.itemId;
    if (this.inv?.dock) { this.inv.dock.picked = it.itemId; this.inv.markPicked(); }
    this.request(`pick:${it.itemId}`);
  }
  strip() {
    const rows = inPane(this.view, "strip"), s = el("div", "mk-strip"), ic = rows.findIndex((r) => r.k === "icon");
    if (ic < 0) {
      this.pickedId = null;
      s.append(el("div", "mk-center mk-shint", rows.find((r) => r.k === "hint")?.f[2] || ""));
      return s;
    }
    const r = rows[ic];
    s.append(this.withTip(this.ibox(r.f[1], 72, 50, RARITY_FRAME[itemKey(r.f[1]).rarity].slice(1)), this.tipsAfter(rows, ic)));
    const col = el("div", "mk-col mk-sname"), ti = rows.find((x) => x.k === "ititle"), sub = rows.slice(ic + 1).find((x) => x.k === "hint");
    if (ti) col.append(el("span", "mk-hname og-thick", ti.f[2] || ""));
    if (sub && sub.f[1] && sub.f[1] !== "-") { const w = el("span", "mk-sub mk-why", sub.f[2] || ""); w.style.color = rgb(sub.f[1], "#F07A72"); col.append(w); }
    else if (sub) col.append(this.rarityLine(sub, r.f[1]));
    // "Drop on ground": under the name and its line while the picked item lies in the depot or a bag opened from it
    if (this.inv?.dockDropItem?.(this.pickedId)) {
      const db = this.button_("mk-btn mk-small mk-sdrop", this.words().drop, () => this.dropPress());
      db.dataset.act = "og:drop";
      col.append(db);
    }
    s.append(col);
    const stats = rows.filter((x) => x.k === "stat").slice(0, 3);
    if (stats.length) {
      const sb = el("div", "mk-stats");
      stats.forEach((x, k) => {
        if (k) sb.append(el("div", "mk-vd"));
        const d = el("div", "mk-stat"), vr = el("span", "mk-vrow");
        d.append(el("span", "mk-lb", x.f[1] || ""));
        vr.append(el("span", k === 0 ? "mk-big" : k === 1 ? "mk-mid" : "mk-grn", x.f[2] || ""));
        if (x.f[3] === "1" && k === 0) vr.append(this.coin(28));
        if (x.f[4]) { const nt = el("span", "mk-note", x.f[4]); nt.style.color = rgb(x.f[5], "#8C8C8C"); vr.append(nt); }
        d.append(vr); sb.append(d);
      });
      s.append(sb);
    }
    const cards = rows.find((x) => x.k === "cards");
    if (cards) s.append(this.cards(cards));
    return s;
  }
  slot(r) {
    const on = r.f[5] === "1", b = this.button_(`mk-slot${on ? " on" : ""}`, "", () => this.request(r.f[1]));
    b.append(this.icon(r.f[2], 40));
    this.ring(b, r.f[2], r.f[3]);
    if (r.f[4]) b.append(el("span", "mk-q", r.f[4]));
    return this.withTip(b, [], r.f[2]);
  }
  cards(r) {
    const g = el("div", "mk-cards");
    for (const o of cardOptions(r.f[3], r.f[2])) {
      const c = this.button_(`mk-btn mk-card${o.on ? " on" : ""}`, "", () => this.request(`${r.f[1]}:${o.id}`));
      c.append(el("span", "mk-t og-thick", o.title), el("span", "mk-l2", o.lines[0] || ""), el("span", "mk-l3", o.lines[1] || ""));
      g.append(c);
    }
    return g;
  }

  // ---- My offers, History ------------------------------------------------------------------------------------------
  full(body) {
    const full = el("div", "mk-full"), rows = inPane(this.view, "full");
    let list = null, table = null, cols = [];
    for (const r of rows) {
      if (r.list === "mine" && !list) { list = el("div", "mk-xrows"); list.dataset.list = "mine"; full.append(list); }
      const into = r.list === "mine" ? list : full;
      if (r.k === "h") full.append(el("span", "mk-title-h og-thick", r.f[1] || ""));
      else if (r.k === "mrow") into.append(this.mrow(r));
      else if (r.k === "hint") into.append(el("div", "mk-empty", r.f[2] || ""));
      else if (r.k === "pager") { const pg = this.pager(r, true); if (pg) full.append(pg); }
      else if (r.k === "thead") {
        // History: a table, its columns' widths and sides from the head ("Date:80:l")
        cols = r.f.slice(2).map((c) => { const [label, w, side] = c.split(":"); return { label, w: +w || 80, right: side === "r" }; });
        table = el("div", "mk-table");
        const head = el("div", "mk-tr mk-th");
        for (const c of cols) head.append(this.cell(c, c.label));
        table.append(head);
        full.append(table);
      } else if (r.k === "trow" && table) {
        const tr = el("div", `mk-tr${r.f[3] === "dim" ? " dim" : ""}`);
        r.f.slice(4).forEach((t, k) => tr.append(this.cell(cols[k] || { w: 80 }, t)));
        table.append(tr);
      }
    }
    body.append(full);
  }
  cell(c, text) { const d = el("span", `mk-td${c.right ? " r" : ""}`, text); d.style.flex = `${c.w} 1 0`; return d; }
  mrow(r) {
    const d = el("div", "mk-mrow");
    d.append(this.ibox(r.f[2], 46, 32, r.f[3]));
    const t = el("span", "mk-txt"), nr = el("div", "mk-nmrow");
    nr.append(el("span", "mk-nm", r.f[4] || ""));
    if (r.f[5]) { const rr = el("span", "mk-rar", r.f[5]); rr.style.color = rgb(r.f[6], "#8C8C8C"); nr.append(rr); }
    t.append(nr, el("span", "mk-dt", r.f[7] || ""));
    d.append(t);
    const side = el("span", "mk-side", r.f[8] || ""), c = rgb(r.f[9], "#CFCFCF");
    side.style.color = c === "#9FD8A8" ? "#BFE3C4" : "#F0C9C0";
    side.style.background = c === "#9FD8A8" ? "#1F3322" : "#3A1F1A";
    d.append(side);
    if (r.f[10] && r.f[10] !== "-") d.append(this.button_("mk-btn mk-cancel", r.f[10], () => this.request(r.f[1])));
    return d;
  }

  // ---- Inbox -------------------------------------------------------------------------------------------------------
  inbox(body) {
    const box = el("div", "mk-inbox"), rows = inPane(this.view, "full"), head = el("div", "mk-inhead"), col = el("div", "mk-col");
    let side = [], i = 0;
    for (; i < rows.length; i++) {
      const r = rows[i];
      if (r.k === "side") { const n = +r.f[2] || 0; side = rows.slice(i + 1, i + 1 + n); i += n; continue; }
      if (r.k === "endside") { i++; break; }
      if (r.k === "h") col.append(el("span", "mk-h og-thick", r.f[1] || ""));
      else if (r.k === "hint") col.append(el("span", "mk-blurb", r.f[2] || ""));
    }
    head.append(col);
    for (const s of side) {
      if (s.k === "meter") {
        const m = el("div", "mk-meter"), lr = el("span", "mk-lr");
        lr.append(el("span", "mk-lb", s.f[1] || ""), el("span", "mk-v", s.f[2] || ""));
        const bar = el("div", "mk-bar"), fill = el("div");
        const pct = +s.f[4] > 0 ? Math.min(100, (100 * (+s.f[3] || 0)) / +s.f[4]) : 0;
        fill.style.width = `${pct}%`;
        if (pct >= 80) fill.style.background = "#F07A72";
        bar.append(fill);
        m.append(lr, bar);
        head.append(m);
      } else if (s.k === "btn") {
        const mb = this.button_("mk-btn mk-main", s.f[2] || "", () => this.request(s.f[1]));
        mb.disabled = s.f[4] !== "1";
        head.append(mb);
      }
    }
    box.append(head, el("div", "mk-rule"));
    const list = el("div", "mk-xrows");
    list.dataset.list = "inbox";
    let empty = "";
    for (; i < rows.length; i++) {
      const r = rows[i];
      if (r.k === "xrow") list.append(this.xrow(r));
      else if (r.k === "hint" && rows[i + 1]?.k === "pager") {
        const ft = el("div", "mk-infoot"), hh = el("span", "mk-hint", r.f[2] || "");
        if (r.f[1] && r.f[1] !== "-") hh.style.color = `#${r.f[1]}`;
        ft.append(hh);
        const pg = this.pager(rows[i + 1], true);
        if (pg) ft.append(pg);
        i++;
        if (!list.childElementCount) { const em = el("div", "mk-inempty"); em.append(this.icon(`item:${LETTER}:0`, 22), el("span", "", empty)); list.append(em); }
        box.append(list, ft);
      } else if (r.k === "hint") empty = r.f[2] || "";
    }
    if (!list.parentNode) box.append(list);
    body.append(box);
  }
  xrow(r) {
    const d = el("div", "mk-xrow");
    d.append(this.ibox(r.f[2], 46, 32, r.f[3]));
    const t = el("span", "mk-txt"), nr = el("div", "mk-nmrow"), m = /^(.*?)\s(x\s\S+)$/.exec(r.f[4] || "");
    nr.append(el("span", "mk-nm", m ? m[1] : r.f[4] || ""));
    if (m) nr.append(el("span", "mk-q", m[2]));
    t.append(nr, el("span", "mk-when", r.f[5] === "-" ? "" : r.f[5] || ""));
    d.append(t);
    if (r.f[6]) {
      const c = rgb(r.f[7], "#CFCFCF"), src = el("span", "mk-src", r.f[6]);
      src.style.color = c === "#6FCF84" ? "#BFE3C4" : c === "#F0A060" ? "#F0C9A0" : "#CFCFCF";
      src.style.background = tagBg(c);
      d.append(src);
    }
    if (r.f[8] && r.f[8] !== "-") {
      const mv = this.button_("mk-btn mk-move", r.f[8], () => this.request(r.f[1]));
      mv.disabled = r.f[9] !== "1" || r.f[1] === "-";
      d.append(mv);
    }
    return d;
  }

  // ---- the confirm -------------------------------------------------------------------------------------------------
  // a confirm that holds a form (the docked Depot tab's Sell now / List it): the item's row, today's form box, Back on the
  // left and the form's own button on the right; its fields are the confirm's own
  confirmForm(rows) {
    const v = this.view, veil = el("div", "mk-veil"), dlg = el("div", "mk-dlg mk-dlgform"), rest = [];
    dlg.setAttribute("role", "alertdialog");
    dlg.append(el("span", "mk-t og-thick", v.modal?.title || ""));
    let back = null, afterItem = false;
    for (const r of rows) {
      if (r.k === "irow") {
        const it = el("div", "mk-item"), c = el("div", "mk-col");
        it.append(this.ibox(r.f[2], 60, 40, r.f[3]));
        const rr = el("span", "mk-rar", r.f[5] || "");
        rr.style.color = RARITY_TEXT[itemKey(r.f[2]).rarity];
        c.append(el("span", "mk-line", String(r.f[4] || "").replace(" x ", " × ")), rr);
        it.append(c);
        dlg.append(it);
        afterItem = true;
      } else if (r.k === "rule" && afterItem) { afterItem = false; dlg.append(el("div", "mk-rule")); }
      else if (r.k === "btn" && (r.f[1] === "modal:close" || r.f[1] === "og:back")) back = r;   // (og:back: the drop's own confirm)
      else { afterItem = false; rest.push(r); }
    }
    const tmp = el("div");
    tmp.append(this.formBox(rest, true, true));
    const main = tmp.querySelector(":scope > .mk-main");
    if (main) main.remove();
    dlg.append(...tmp.childNodes);
    const bb = el("div", "mk-btns");
    if (back) bb.append(this.button_("mk-btn mk-cancel", back.f[2] || "", () => this.request(back.f[1], true)));
    if (main) bb.append(main);
    dlg.append(bb);
    veil.append(dlg);
    this.board.append(veil);
  }
  confirm() {
    const v = this.view, veil = el("div", "mk-veil"), dlg = el("div", "mk-dlg"), rows = inPane(v, "", true), btns = [];
    if (rows.some((r) => r.k === "num" || r.k === "live")) { this.confirmForm(rows); return; }
    dlg.setAttribute("role", "alertdialog");
    dlg.append(el("span", "mk-t og-thick", v.modal?.title || ""));
    // (a phone on its side: two columns, so the whole confirm shows without scrolling: what is bought and what it means
    // on the left, the numbers and the buttons on the right)
    const two = this.compact && this.wide;
    let colA = dlg, colB = dlg;
    if (two) { dlg.classList.add("mk-dlg-two"); colA = el("div", "mk-dcol"); colB = el("div", "mk-dcol"); colA.append(dlg.firstChild); }
    for (const r of rows) {
      if (r.k === "irow") {
        const it = el("div", "mk-item"), c = el("div", "mk-col");
        it.append(this.ibox(r.f[2], 60, 40, r.f[3]));
        const rr = el("span", "mk-rar", r.f[5] || "");
        rr.style.color = RARITY_TEXT[itemKey(r.f[2]).rarity];
        c.append(el("span", "mk-line", String(r.f[4] || "").replace(" x ", " × ")), rr);
        it.append(c);
        colA.append(it);
      } else if (r.k === "rule") { if (!two) dlg.append(el("div", "mk-rule")); }
      else if (r.k === "money") {
        const big = r.f[3] === "big", mr = el("div", `mk-mrow2${big ? " big" : ""}`), val = el("span", "mk-v", r.f[2] || "");
        if (r.f[3] === "warn") val.style.color = "#FF7060";
        mr.append(el("span", "mk-lb", r.f[1] || ""), val, this.coin(big ? 24 : 16), el("span", "mk-u", r.f[4] || ""));
        colB.append(mr);
      } else if (r.k === "kv") {
        const g = el("div", "mk-goldbox"), m = /^(.*?) > (\S+) (.*)$/.exec(r.f[2] || "");
        g.append(el("span", "mk-lb", r.f[1] || ""));
        if (m) g.append(el("span", "mk-now", m[1]), el("span", "mk-arr", "→"), el("span", "mk-lb", m[2]), el("span", "mk-af", m[3]));
        else g.append(el("span", "mk-af", r.f[2] || ""));
        colB.append(g);
      } else if (r.k === "hint") colA.append(el(r.f[1] && r.f[1] !== "-" ? "div" : "span", r.f[1] && r.f[1] !== "-" ? "mk-warn" : "mk-dnote", r.f[2] || ""));
      else if (r.k === "btn") btns.push(r);
    }
    const bb = el("div", "mk-btns"), left = this.wait.left(this.now());
    for (const b of btns) {
      if (b.f[1] === "modal:close") { bb.append(this.button_("mk-btn mk-cancel", b.f[2] || "", () => this.request("modal:close", true))); continue; }
      const mb = this.button_(`mk-btn mk-main${b.f[5] === "3E9A52" ? " grn" : ""}`, b.f[2] || "", () => { if (this.wait.left(this.now()) <= 0) this.request(b.f[1], true); });
      mb.dataset.on = b.f[4] === "1" ? "1" : "0";
      mb.dataset.wait = left > 0 ? "1" : "0";
      mb.disabled = b.f[4] !== "1" || left > 0;
      bb.append(mb);
    }
    colB.append(bb);
    if (two) dlg.append(colA, colB);
    veil.append(dlg);
    this.board.append(veil);
  }

  // ---- each list's room: how many rows it has space for, sent with every press; a change asks for the view again ----
  measure() {
    if (!this.view || !this.shown) return;
    let regrid = false;
    for (const e of this.board.querySelectorAll("[data-list]")) {
      const name = e.dataset.list, h = e.clientHeight, w = e.clientWidth;
      if (!h) continue;
      let cap;
      if (name === "depot") {
        const cols = Math.max(1, Math.floor((w + SLOT[1]) / (60 + SLOT[1]))), lines = Math.max(1, Math.floor((h + SLOT[1]) / (SLOT[0] + SLOT[1])));
        cap = cols * lines;
        if (cols !== this.depotCols || lines !== this.depotLines) { this.depotCols = cols; this.depotLines = lines; regrid = true; }
      } else {
        // a row's height as drawn (a phone's rows are its own), else the board's
        let [row, gap] = ROOM[name] || [60, 4];
        const first = [...e.children].find((c) => /mk-(irow|xrow|mrow)/.test(c.className));
        if (first?.offsetHeight) { row = first.offsetHeight; gap = parseFloat(getComputedStyle(e).rowGap) || gap; }
        cap = Math.max(1, Math.floor((h + gap) / (row + gap)));
      }
      this.caps[name] = Math.min(CAP_MOST, cap);
    }
    if (regrid && this.board.querySelector(".mk-grid")) { this.render(); return; }
    const stale = Object.keys(this.caps).some((n) => this.caps[n] !== this.capsSent[n]);
    if (stale && !this.view.rows.some((r) => r.modal)) {
      clearTimeout(this.capsTimer);
      this.capsTimer = setTimeout(() => { if (!this.busy.at && this.shown) this.request("", false, true); }, CAPS_MS);
    }
  }
}

// (a sale's sum is green with its button; the buy box's total keeps its gold whatever colour the buy button wears)
function isGreen(rows) { return rows.some((r) => r.k === "live" && r.f[4] === "3E9A52" && r.f[1] !== BUY_ACT); }
function tagBg(c) { return { "#6FCF84": "#1F3322", "#F0A060": "#3A2A1A", "#9CCBF5": "#1E2A38" }[String(c).toUpperCase()] || "#2A2A2A"; }
