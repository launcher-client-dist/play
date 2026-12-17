// The Cooking window: the desktop's, drawn from the server's records (world/cooking.js keeps them; net/cookrecs.js reads
// them). Nothing here decides what it shows: the tabs, each tab's dishes, a dish's slots and what fills them, the pot, every
// chance and every word are the server's. A press is one line on speak 206 (world/cooking.js builds it).
//
// The look is the desktop's (the owner's mock v3 A), on the Market's kit (mk-root: the game's 9-slice frames and its two
// fonts), in a board of the mock's size (880 x 600 units; 68 more with the Larder bar), scaled to fit the world's view:
//   - the title bar: COZINHAR (the label `window`) letter-spaced, the station and its line ("Fogueira + panela"), the X;
//   - the tabs: the methods from the left, each as wide as its name; Experimentar (the "try" tab) alone at the right; the
//     open one wine;
//   - left, the tab's list: a page of up to 8 rows, all shown (no scrolling: the arrows and the wheel page); a row's
//     picture and name, a second line only when the server sends one (missing: the name grey, the line red); the dish
//     shown wine; the foot: the server's line ("3 receitas por descobrir") and "<  2 / 3  >" when there are pages;
//   - right, the dish: picture, name, lore, Details at the top right; "Ingredientes" and a row a slot (picture with its
//     rarity ring, name, "usa 1"; "tem 3" and a check at the right, red with no check when missing; a pickable slot is a
//     press: its alternatives); one status line (the queue's bar, else the last result, else the server's note); the
//     count [-] N [+] when the server allows a queue, and Cook (Stop while a cook waits);
//   - the try tab: the carried ingredients on the left (a press puts one in the pot); right, the instruction, the pot's
//     five places ("+" empty; a press takes one out), a button per method to try by, Try, the note;
//   - the Larder bar (a Stove's window): a strip under both panes, its colour by the server's state;
//   - Details and a slot's alternatives over the window (Back, Escape).
// A phone (the compact screens): the same board, the list above the dish (its rows two a line), scaled to the screen.
// Only the server's CookOpen opens it; the X, Escape and another window of the kit opening say "close <win>".
import { COOK_COLORS, ROW, PAGE_KIND, PAGE_FLAG, SLOT_FLAG, RESULT, LARDER, PAN } from "../net/cookrecs.js";
import { FIT, COMPACT_QUERY } from "./market.js";

export const CK_W = 880, CK_H = 600, CK_LARDER_H = 68;          // the desktop's board (the mock's size), and what the Larder bar adds
export const CK_TALL_W = 560, CK_TALL_H = 1000;                 // a phone held upright: the list above the dish
export const CK_COMPACT = `${COMPACT_QUERY}, (hover: none) and (pointer: coarse)`;
export const COLOR_VAR = { text: "var(--mk-text)", dim: "var(--mk-dim)", good: "var(--mk-good)", gold: "var(--mk-gold)", blue: "#46ccf6", orange: "var(--mk-orange)", red: "#e0453a" };
const RARITY = ["#6A6A6A", "#4DB862", "#58A5EF", "#C64AA9", "#C9A00B"];
const colorOf = (c) => COLOR_VAR[COOK_COLORS[c] || "text"];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = String(text);
  return e;
}
function check(size = 16) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("width", size); s.setAttribute("height", size); s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("class", "ck-check");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", "M2 8l4 4 8-8"); p.setAttribute("stroke", "#8fe04a"); p.setAttribute("stroke-width", "3"); p.setAttribute("fill", "none");
  s.append(p);
  return s;
}

export class CookWindow {
  // root: the world's element; cooking: world/cooking.js's Cooking; ui: loadUi()'s (itemIcon); items: the item table;
  // say(text): a line in the chat (CookClose's); others(): the kit's other windows (one shows at a time)
  constructor(root, cooking, { ui = null, items = {}, say = () => {}, others = () => [], now = () => performance.now() } = {}) {
    Object.assign(this, { root, c: cooking, ui, items, say, others, now });
    this.shownNow = false;
    this.mq = typeof matchMedia === "function" ? matchMedia(CK_COMPACT) : null;
    this.compact = !!this.mq?.matches;
    this.mq?.addEventListener?.("change", () => { this.compact = this.mq.matches; this.render(); });
    this.host = el("div", "mk-host ck-host");
    this.host.hidden = true;
    this.board = el("div", "mk-root ck-root og-outline");
    this.board.setAttribute("role", "dialog");
    this.host.append(this.board);
    root.append(this.host);
    // a press under way holds any redraw (a list refreshed, a result) until it is let go: a board rebuilt between the press
    // and the release loses the click
    this.board.addEventListener("pointerdown", () => { this.holding = true; this.holdAt = performance.now(); }, true);
    const letGo = () => { if (!this.holding) return; this.holding = false; if (this.held) setTimeout(() => { if (this.held && !this.holding) { this.held = false; this.render(); } }, 0); };
    addEventListener("pointerup", letGo, true); addEventListener("pointercancel", letGo, true);
    this.board.addEventListener("wheel", (ev) => {
      const inList = ev.target.closest?.(".ck-list");
      if (!this.c.alts && !inList) return;
      ev.preventDefault();
      if (this.c.wheel(ev.deltaY < 0 ? 1 : -1)) this.render();
    }, { passive: false });
    this._keys = (ev) => {
      if (ev.key !== "Escape" || !this.shown) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (!this.c.escape()) this.close();
    };
    addEventListener("keydown", this._keys, true);
    addEventListener("resize", () => this.render());
    cooking.on((what) => {
      if (what === "open") { for (const o of this.others()) o?.close?.(); this.show(true); }
      else if (what === "close") { const line = this.c.closeLine; this.c.closeLine = ""; if (line) this.say(line); this.show(false); }
      else this.render();
    });
  }
  get shown() { return this.shownNow; }
  show(on) {
    this.shownNow = !!on;
    this.host.hidden = !on;
    if (on) this.render(); else this.board.replaceChildren();
  }
  // the player closed it (the X, Escape, another window of the kit): "close <win>"
  close() { if (this.c.has) this.c.closeByPlayer(); else this.show(false); }
  // every frame: a wait given up, the result's line put away, another window of the kit over it
  tick() {
    if (!this.shown) return;
    const busy = this.c.busy;
    this.c.tick();
    const st = this.c.status(), key = st ? `${st.kind}:${st.text}:${st.fill ?? ""}` : "";
    if (busy !== this.c.busy || key !== this.lastStatus) { this.lastStatus = key; this.render(); }
    if (this.others().some((o) => o?.shown)) this.close();
  }
  press(act) { if (this.c.press(act)) this.render(); }

  // ---- drawing -------------------------------------------------------------------------------------------------------
  screen() { return { w: this.root.clientWidth || innerWidth, h: this.root.clientHeight || innerHeight }; }
  get tall() { const { w, h } = this.screen(); return this.compact && h > w; }
  size() {
    if (this.tall) return { W: CK_TALL_W, H: CK_TALL_H + (this.c.larder || this.c.pan ? CK_LARDER_H : 0) };
    return { W: CK_W, H: CK_H + (this.c.larder || this.c.pan ? CK_LARDER_H : 0) };
  }
  fit(W, H) {
    const { w, h } = this.screen();
    const k = this.compact ? Math.min(w / W, h / H) : Math.min(1, (w * FIT) / W, (h * FIT) / H);
    this.scale = k;
    this.board.style.transform = `translate(${Math.round((w - W * k) / 2)}px, ${Math.round((h - H * k) / 2)}px) scale(${k})`;
  }
  render() {
    if (!this.shown) return;
    if (this.holding && performance.now() - this.holdAt < 1500) { this.held = true; return; }
    this.held = false;
    const { W, H } = this.size();
    this.board.style.width = `${W}px`; this.board.style.height = `${H}px`;
    this.board.classList.toggle("ck-tall", this.tall);
    this.board.replaceChildren();
    if (!this.c.has) return;
    try { this.draw(); } catch (e) { console.error("cooking:", e); }
    this.fit(W, H);
  }
  btn(cls, act, kids, enabled = true) {
    const b = el("button", cls);
    b.type = "button"; b.dataset.act = act; b.disabled = !enabled;
    for (const k of [].concat(kids)) b.append(typeof k === "string" ? document.createTextNode(k) : k);
    b.addEventListener("click", (ev) => { ev.stopPropagation(); this.press(act); });
    return b;
  }
  // an item's picture in the slot frame, its rarity as a ring (Common none); dim: a locked row, an empty pot place
  ibox(icon, size, dim = false) {
    const b = el("span", "mk-ibox ck-ibox");
    b.style.width = b.style.height = `${size}px`;
    const type = icon?.item;
    if (type > 0 && this.ui?.itemIcon && (!this.items || !Object.keys(this.items).length || this.items[String(type)]?.icon)) {
      const img = new Image(); img.src = this.ui.itemIcon(type); img.alt = ""; img.draggable = false;
      img.width = img.height = Math.round(size * 0.7);
      if (dim) img.className = "ck-dim";
      b.append(img);
    }
    if (icon?.rarity > 0) { const k = el("span", "mk-rk"); k.style.setProperty("--rc", RARITY[icon.rarity]); b.append(k); }
    return b;
  }
  t(cls, text, color) { const e = el("span", cls, text); if (color) e.style.color = color; if (text) e.title = text; return e; }

  draw() {
    const c = this.c, o = c.open;
    // the title bar
    const title = el("div", "mk-title ck-title");
    title.append(el("span", "mk-name og-thick ck-name", c.label("window")));
    const st = el("span", "ck-station");
    st.append(this.t("ck-st", o.title, "var(--mk-cream)"));
    if (o.sub) st.append(this.t("ck-sub", o.sub, "var(--mk-dim)"));
    title.append(st);
    const x = el("button", "og-x mk-x ck-x");
    x.type = "button"; x.dataset.act = "close";
    x.setAttribute("aria-label", c.label("close")); x.title = c.label("close");
    x.addEventListener("click", (ev) => { ev.stopPropagation(); this.close(); });
    title.append(x);
    // the tabs: the methods from the left, Experimentar alone at the right
    const tabs = el("div", "mk-tabs ck-tabs");
    o.tabs.forEach((tb, i) => {
      const b = this.btn(`mk-tab ck-tab${i === c.tab ? " on" : ""}${tb.key === "try" ? " ck-trytab" : ""}`, `tab:${i}`, tb.name);
      b.dataset.key = tb.key;
      tabs.append(b);
    });
    const body = el("div", "ck-body");
    body.append(this.listPane(), this.pagePane());
    this.board.append(title, tabs, body);
    if (c.larder || c.pan) {                                    // the Larder card and the pan slot share the strip under both panes
      const strip = el("div", "ck-strip");
      if (c.larder) strip.append(this.larderBar());
      if (c.pan) strip.append(this.panCard());
      this.board.append(strip);
    }
    if (c.details) this.board.append(this.detailsBox());
    else if (c.alts) this.board.append(this.altsBox());
  }

  listPane() {
    const c = this.c, pane = el("div", "ck-list ck-well");
    if (!c.list) { pane.append(el("div", "ck-wait og-thick", "...")); return pane; }
    const l = c.list, pot = c.onTry(), rows = el("div", "ck-rows");
    if (!l.rows.length) rows.append(el("div", "ck-empty", l.empty || c.label("empty")));
    for (const r of l.rows) {
      const sel = !pot && c.page && c.page.kind === PAGE_KIND.dish && c.page.no === r.no;
      const dim = r.state === ROW.locked || r.state === ROW.discover;
      const b = this.btn(`ck-row${sel ? " on" : ""}${dim ? " dim" : ""}${r.state === ROW.missing ? " missing" : ""}`, pot ? `put:${r.no}` : `row:${r.no}`, [], !(pot && c.busy));
      const txt = el("span", "ck-txt");
      txt.append(this.t("ck-nm", r.name));
      if (r.sub) txt.append(this.t("ck-rsub", r.sub, r.state === ROW.missing ? COLOR_VAR.red : COLOR_VAR.dim));
      b.append(this.ibox(r.icon, 40, dim), txt);
      rows.append(b);
    }
    pane.append(rows);
    if (l.foot || l.pages > 1) {
      const foot = el("div", "ck-foot");
      foot.append(this.t("ck-footline", l.foot, COLOR_VAR.dim));
      if (l.pages > 1) {
        const pg = el("span", "ck-pager");
        pg.append(this.btn("mk-pg ck-pg", "page:-1", "<", l.page > 0), el("span", "ck-of", `${l.page + 1} / ${l.pages}`),
          this.btn("mk-pg ck-pg", "page:1", ">", l.page + 1 < l.pages));
        foot.append(pg);
      }
      pane.append(foot);
    }
    return pane;
  }

  // one line above the button: the queue's bar, else a result, else the server's note
  statusLine() {
    const s = this.c.status(), line = el("div", "ck-status");
    if (!s) return line;
    if (s.kind === "queue") {
      const bar = el("span", "ck-qbar"), f = el("span", "ck-qfill");
      f.style.width = `${s.fill / 10}%`; bar.append(f);
      line.append(bar, this.t("ck-qtext", s.text));
      line.dataset.kind = "queue";
    } else if (s.kind === "result") {
      line.append(this.t("ck-result", s.text, s.result === RESULT.made ? COLOR_VAR.good : s.result === RESULT.refused ? COLOR_VAR.orange : COLOR_VAR.red));
      line.dataset.kind = "result";
    } else { line.append(this.t("ck-note", s.text, colorOf(s.color))); line.dataset.kind = "note"; }
    return line;
  }

  pagePane() {
    const c = this.c, pane = el("div", "ck-page ck-well"), pot = c.onTry();
    if (!c.page) { if (pot || c.list) pane.append(el("div", "ck-wait og-thick", "...")); return pane; }
    return pot ? this.potPane(pane, c.page) : this.dishPane(pane, c.page);
  }
  dishPane(pane, p) {
    const c = this.c, head = el("div", "ck-head");
    const txt = el("div", "ck-htxt");
    txt.append(this.t("ck-dname", p.name));
    if (p.lore) txt.append(el("p", "ck-lore", p.lore));
    head.append(this.ibox(p.icon, 76), txt);
    if (p.flags & PAGE_FLAG.details) head.append(this.btn("mk-small ck-details", "details", c.label("details")));
    pane.append(head, el("div", "mk-rule ck-rule"), this.t("ck-ingr", c.label("ingredients"), "var(--mk-cream)"));
    const slots = el("div", `ck-slots${p.slots.length >= 5 ? " five" : ""}`);
    p.slots.forEach((s, i) => {
      const pick = !!(s.flags & SLOT_FLAG.pickable), missing = !!(s.flags & SLOT_FLAG.missing), empty = !!(s.flags & SLOT_FLAG.empty);
      const row = pick ? this.btn("ck-slot pick", `alts:${i}`, [], !c.busy) : el("div", "ck-slot");
      const nm = el("span", "ck-txt");
      nm.append(this.t("ck-nm", s.name, empty ? COLOR_VAR.dim : ""));
      if (s.use) nm.append(this.t("ck-use", s.use, COLOR_VAR.dim));
      row.append(this.ibox(s.icon, p.slots.length >= 5 ? 32 : 38, empty), nm, this.t("ck-have", s.have, missing ? COLOR_VAR.red : colorOf(s.color)));
      if (!missing && !empty) row.append(check(16)); else row.append(el("span", "ck-nocheck"));
      slots.append(row);
    });
    pane.append(slots, this.statusLine());
    const bottom = el("div", "ck-bottom");
    if (p.flags & PAGE_FLAG.count) {
      bottom.append(this.btn("mk-small ck-cnt", "count:-1", "-", c.count > 1 && !c.busy), el("span", "ck-count", String(c.count)),
        this.btn("mk-small ck-cnt", "count:1", "+", c.count < p.most && !c.busy));
    }
    bottom.append(c.busy ? this.btn("mk-main ck-go", "stop", c.label("stop")) : this.btn("mk-main ck-go", "cook", c.label("cook"), !!(p.flags & PAGE_FLAG.live)));
    pane.append(bottom);
    return pane;
  }
  potPane(pane, p) {
    const c = this.c, ins = p.lore || p.info || p.name;
    if (ins) pane.append(el("p", "ck-ins", ins));
    const places = el("div", "ck-pot");
    p.slots.forEach((s, i) => {
      if (s.flags & SLOT_FLAG.empty) { const e = el("span", "mk-ibox ck-place empty"); e.append(el("span", "og-thick", "+")); places.append(e); return; }
      const b = this.btn("ck-place", `take:${i}`, [this.ibox(s.icon, 64)], !c.busy);
      if (s.have) b.append(this.t("ck-pn", s.have));
      b.title = s.name;
      places.append(b);
    });
    pane.append(places);
    const tries = el("div", "ck-tries");
    c.open.tabs.forEach((tb, i) => { if (tb.key !== "try") tries.append(this.btn(`mk-tab ck-method${i === c.tryMethod ? " on" : ""}`, `trym:${i}`, tb.name, !c.busy)); });
    const go = c.busy ? this.btn("mk-main ck-go", "stop", c.label("stop")) : this.btn("mk-main ck-go", "try", c.label("attempt"), !!(p.flags & PAGE_FLAG.live) && c.tryMethod >= 0);
    const row = el("div", "ck-tryrow");
    row.append(tries, go);
    pane.append(row, this.statusLine());
    return pane;
  }

  larderBar() {
    const l = this.c.larder, bar = el("div", `ck-larder ck-well s${l.state}`);
    const color = l.state === LARDER.on ? COLOR_VAR.good : l.state === LARDER.none ? COLOR_VAR.orange : COLOR_VAR.gold;
    const stripe = el("span", "ck-stripe"); stripe.style.background = color;
    const txt = el("span", "ck-txt");
    txt.append(this.t("ck-ltitle", l.title, color), this.t("ck-lline", l.line, COLOR_VAR.dim));
    bar.append(stripe, this.ibox(l.icon, 50, l.state === LARDER.none), txt);
    return bar;
  }

  // the pan slot (hello 11): the Stove's own place for a pan; the whole card is the button (`pan <win>`)
  panCard() {
    const c = this.c, p = c.pan, on = p.state === PAN.on;
    const b = this.btn(`ck-larder ck-pan ck-well s${p.state}`, "pan", [], !c.busy);
    const stripe = el("span", "ck-stripe"); stripe.style.background = on ? COLOR_VAR.good : "var(--mk-mid)";
    const txt = el("span", "ck-txt");
    txt.append(this.t("ck-ltitle", p.title, on ? COLOR_VAR.good : COLOR_VAR.text), this.t("ck-lline", p.line, on ? COLOR_VAR.good : COLOR_VAR.dim));
    b.append(stripe, this.ibox(p.icon, 50, !on), txt);
    return b;
  }

  veil(box) { const v = el("div", "ck-veil"); v.addEventListener("click", (ev) => ev.stopPropagation()); v.append(box); return v; }
  altsBox() {
    const c = this.c, a = c.alts, box = el("div", "mk-dlg ck-dlg ck-alts");
    box.append(this.t("ck-dtitle og-thick", c.page?.slots[a.slot]?.name || "", "var(--mk-cream)"));
    const rows = el("div", `ck-arows${a.pages > 1 ? " paged" : ""}`);
    if (!a.rows.length) rows.append(el("div", "ck-empty", a.empty || c.label("empty")));
    for (const r of a.rows) {
      const b = this.btn("ck-row ck-alt", `alt:${r.no}`, []);
      const txt = el("span", "ck-txt");
      txt.append(this.t("ck-nm", r.name, r.state === ROW.missing ? COLOR_VAR.red : ""), this.t("ck-rsub", r.sub, COLOR_VAR.dim));
      b.append(this.ibox(r.icon, 40, r.state === ROW.locked), txt);
      rows.append(b);
    }
    const foot = el("div", "ck-dfoot");
    foot.append(this.btn("mk-small ck-back", "back", c.label("back")));
    if (a.pages > 1) {
      const pg = el("span", "ck-pager");
      pg.append(this.btn("mk-pg ck-pg", "apage:-1", "<", a.page > 0), el("span", "ck-of", `${a.page + 1} / ${a.pages}`), this.btn("mk-pg ck-pg", "apage:1", ">", a.page + 1 < a.pages));
      foot.append(pg);
    }
    box.append(rows, foot);
    return this.veil(box);
  }
  detailsBox() {
    const c = this.c, d = c.details, box = el("div", "mk-dlg ck-dlg ck-detailsbox");
    box.append(this.t("ck-dtitle og-thick", d.title, "var(--mk-cream)"));
    const cols = [el("div", "ck-dcol"), el("div", "ck-dcol")];
    d.sections.forEach((s, k) => {
      const sec = el("div", "ck-dsec");
      sec.append(this.t("ck-dshead", s.title, COLOR_VAR.gold));
      for (const cells of s.rows) {
        const row = el("div", `ck-drow n${cells.length}`);
        for (const cell of cells) row.append(this.t("ck-cell", cell.text, colorOf(cell.color)));
        sec.append(row);
      }
      cols[this.tall ? 0 : k % 2].append(sec);
    });
    const grid = el("div", "ck-dcols"); grid.append(...cols);
    const foot = el("div", "ck-dfoot center");
    foot.append(this.btn("mk-small ck-back", "back", c.label("back")));
    box.append(grid, foot);
    return this.veil(box);
  }
}
