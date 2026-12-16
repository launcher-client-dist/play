// The Outfit window (the outfit by pieces, stage 1; world/outfitpieces.js), as the approved mock A2 draws it: one framed window on the Market's own frame pieces (mk-root), title "TRAJE":
//  - on the left the outfits (each with its picture, "peças x de y"; one the character may not wear greyed, how to get it);
//  - in the middle the preview in its own well: the picked look drawn whole by the view (the outfit level's model in the
//    picked colours), Front and Back under it (no drag turns it);
//  - on the right a tab per slot (Corpo, Cabeça, Costas, Ombros, Tronco, Pés), the slot's pieces as cards (a picture and
//    the name under it; free, locked: a padlock and how to unlock it, hidden: the team's only, marked), the colour rows under
//    them, and "Seu visual": the piece of each slot;
//  - Done and Cancel at its bottom right.
// Corpo's pieces are today's levels (a pick is the level, sent in CreatureOutfit's level byte as before). Nothing is sent
// until Done: with no Outfit Change left "You don't have any Outfit Change charges" and the window stays; else the question
// with the charges left, and Yes sends the addon pieces (a server that speaks pieces) and the outfit, and closes. Cancel,
// Escape and the Open Outfit key close it unchanged. While it is open the walk keys do nothing.
// A phone (the Market's compact query): the same window on the whole screen, stacked: the outfits a strip, the preview, the
// tabs and the cards; the colours one more tab ("Cores"); no "Seu visual" row (the tabs' cards tick the worn piece).
// Opened by the top bar's Outfit button (after Traits) and the Open Outfit key (Minus), only over a server that speaks pieces
// (it sent OutfitPieces or OutfitPieceList on this connection: it answers the hello with everyone's in view, this player's
// too); until then, or from a server without them, the classic window shows (ui/outfitclassic.js), as the desktop keeps the
// game's own screen; opened before the answer, the classic window gives way to this one when it comes.
import * as OW from "../world/outfitwin.js";
import { outfitRequest, outfitsHello } from "../net/outfitrecs.js";
import { piecesHello, piecesOpen, piecesClose, piecesWear } from "../net/piecerecs.js";
import { ClassicOutfitWindow } from "./outfitclassic.js";
import * as OP from "../world/outfitpieces.js";
import { spendText, fill, rich, plain } from "./charopts.js";
import { keys } from "../world/hotkeys.js";
import { heldTraits } from "../net/traitrecs.js";
import { menuName } from "./menu.js";
import { COMPACT_QUERY } from "./market.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, on) => { const b = el("button", cls, text); b.type = "button"; if (on) b.onclick = on; return b; };
export const BOARD = { w: 1240, h: 760 };   // the window's own units (the Market's: one unit a CSS pixel at full size)
const FIT = 0.94;                           // the share of the screen a big screen's window may take

export class OutfitWindow {
  // root: the world's element; s: the GameSession; view: the world's view (its portraits draw the pictures)
  constructor(root, s, view, { lang = "pt", touch = false, toolbar = null, toast = () => {}, send = (recs) => s.conn.send(recs) } = {}) {
    Object.assign(this, { root, s, view, lang, touch, toast, send });
    this.W = OW.words(lang);
    this.P = OP.words(lang);
    this.flags = 0;          // EnterGame's flags (a developer or a gamemaster: every level, no charge needed)
    this.sent = [];
    this.pick = null;        // {actorType, level, colors, slots: Map slot -> piece} while open
    this.held = [];          // the levels a profession's reward gave (OutfitUnlock)
    this.list = null;        // the server's piece list (OutfitPieceList), else the one made from today's rules
    this.piecesOn = false;   // the server speaks pieces (it sent OutfitPieces or a list on this connection)
    this.tab = 0;            // the slot shown
    this.colorsTab = false;  // a phone: the Cores tab shown
    this.focus = null;       // the piece pointed at (its how-to line)
    this.back = false;       // Back pressed: the preview shows the back
    this.el = null;
    this.dialog = null;
    this.mq = typeof matchMedia === "function" ? matchMedia(COMPACT_QUERY) : null;
    this.mq?.addEventListener?.("change", () => { if (this.isOpen) { this.build(); this.draw(); } });
    this.button = this.makeButton();
    this.classic = new ClassicOutfitWindow(root, s, view, { lang, touch, toast, send: (recs) => this.send(recs), button: this.button });
    const bar = toolbar || root.querySelector?.(".toolbar");
    const traits = bar?.querySelector?.(".traits-button");
    if (traits) traits.after(this.button); else (bar || root).append(this.button);
    s.world.on?.((rec) => this.onRecord(rec));
    if (s.world.entered) this.hello();
    addEventListener("keydown", (ev) => this.onKey(ev), true);
    addEventListener("resize", () => this.fit());
  }

  get compact() { return !!this.mq?.matches; }

  // the top bar's button (its icon and tooltip: ui/menu.js, the desktop's own picture; a phone: the menu's list)
  makeButton() {
    const b = el("button", "outfit-button og-btn og-btn-small og-outline", menuName("outfit", this.lang));
    b.type = "button";
    b.onclick = () => (this.isOpen || this.classic?.isOpen ? this.cancel() : this.open());
    return b;
  }

  // "outfits 1" (the levels a profession's reward gave) and "pieces hello 1 <lang>" (every player's addon pieces)
  hello() { if (this.saidHello) return; this.saidHello = true; this.send([outfitsHello(), piecesHello(this.lang)]); }

  onRecord(rec) {
    this.classic.onRecord(rec);
    if (rec.type === "EnterGame") { this.flags = rec.flags | 0; this.saidHello = false; this.held = []; this.list = null; this.piecesOn = false; this.hello(); this.close(); }
    else if (rec.type === "OutfitUnlock") { this.held = rec.looks; if (this.isOpen) this.draw(); }
    else if (rec.type === "OutfitPieces" && !rec.unknown) { this.piecesOn = true; }
    else if (rec.type === "OutfitPieceList" && !rec.unknown) {
      this.piecesOn = true;
      const first = !this.list || this.list.local;
      this.list = rec;
      if (this.isOpen && first && this.pick && this.pick.actorType === this.worn().actorType) this.pick.slots = OP.wornFromList(rec, this.pick.actorType);
      if (this.isOpen) this.draw();
    }
    else if (rec.type === "UpdateAccountItems" && this.dialog) this.ask();
    // the server spoke pieces while the classic window shows (opened before its answer): this window takes its place
    if (this.piecesOn && this.classic.isOpen) { this.classic.close(); this.open(); }
  }

  get isOpen() { return !!this.el; }
  ctx() {
    const me = this.s.world.me || {};
    return { quests: this.s.world.quests || new Set(), traits: me.traits?.words ? heldTraits(me.traits.words) : new Set(), held: this.held, flags: this.s.world.enterFlags ?? this.flags };
  }
  worn() {
    const me = this.s.world.me || {};
    return { actorType: me.actorType, level: (me.variant | 0) + 1, colors: (me.colors && me.colors.length === 5 ? me.colors : OW.ROWS.map((_, i) => OW.palette(i)[0] || [1, 1, 1])).map((c) => [...c]) };
  }
  // the look the page draws for this character now: the pick while open (closed: the worn one, the server's)
  preview() {
    const p = this.pick;
    return p ? { actorType: p.actorType, variant: p.level - 1, colors: p.colors, worn: [...(p.slots?.values() || [])].filter(Boolean) } : this.classic.preview();
  }
  // the list the window shows: the server's, else the one made from today's rules
  pieces() { return this.list && !this.list.local ? this.list : OP.localList(this.ctx(), this.lang); }
  // the addon pieces this character wears on an outfit (the server's list, else what the world was told)
  wornSlots(actor) {
    if (this.list && !this.list.local) return OP.wornFromList(this.list, actor);
    return new Map(this.s.world.wornPieces?.of?.(this.s.world.meId, actor) || []);
  }
  get female() { return !!this.s.world.me?.female; }
  colorKey(cols) { return cols.map((c) => c.map((v) => +(+v).toFixed(4)).join(",")).join(","); }

  open() {
    if (this.isOpen || this.classic.isOpen || !this.s.world.entered) return;
    if (!this.piecesOn) { this.classic.open(); return; }   // (a server that has not spoken pieces: the classic window)
    this.pick = this.worn();
    this.pick.slots = this.wornSlots(this.pick.actorType);
    this.tab = 0; this.focus = null; this.back = false; this.colorsTab = false;
    // the cards' pictures are drawn in the colours the window opened with (a swatch redraws the preview, not every card)
    this.cardColors = this.colorKey(this.pick.colors);
    if (this.piecesOn) this.send([piecesOpen()]);
    this.build();
    this.draw();
    this.button.classList.add("on");
  }
  cancel() { if (this.classic.isOpen) this.classic.cancel(); else this.close(); }
  close() {
    this.classic.close();
    if (!this.el) return;
    this.closeAsk();
    this.el.remove();
    this.el = null;
    this.pick = null;
    if (this.piecesOn) this.send([piecesClose()]);
    this.button.classList.remove("on");
  }

  // ---- the window: built once a show (and again when a phone turns), drawn at every pick
  build() {
    this.el?.remove();
    const P = this.P, compact = this.compact;
    const host = el("div", `mk-host of-host${compact ? " of-compact" : ""}`);
    const board = el("div", "mk-root of-root og-outline");
    board.setAttribute("role", "dialog");
    board.setAttribute("aria-label", plain(this.W.UIOutfit));
    // the title bar: the window's name, what it does, its X
    const bar = el("div", "mk-title of-titlebar");
    bar.append(el("span", "mk-name og-thick", String(plain(this.W.UIOutfit)).toUpperCase()), el("span", "of-subtitle", P.sub), el("span", "mk-grow"));
    const x = btn("og-x mk-x", null, () => this.cancel()); x.setAttribute("aria-label", this.W.UICancel);
    bar.append(x);
    // the outfits
    const left = el("div", "of-left");
    left.append(el("div", "of-label", P.outfits));
    this.listEl = el("div", "of-outfits mk-scroll");
    left.append(this.listEl);
    // the preview
    const mid = el("div", "of-mid");
    const well = el("div", "of-well");
    this.nameEl = el("div", "of-wname og-thick");
    this.previewEl = el("div", "of-preview");
    well.append(this.nameEl, this.previewEl);
    const views = el("div", "of-views");
    this.frontBtn = btn("og-btn og-btn-small of-front", P.front, () => this.face(false));
    this.backBtn = btn("og-btn og-btn-small of-back", P.back, () => this.face(true));
    views.append(this.frontBtn, this.backBtn);
    mid.append(well, views);
    // the slots, their pieces, the colours, the worn look
    const right = el("div", "of-right");
    right.append(el("div", "of-label", P.pieces));
    this.tabsEl = el("div", "of-tabs");
    this.tabBtns = OP.SLOTS.map((sl) => {
      const t = btn("og-btn og-btn-small of-tab", sl.name[this.lang] || sl.name.en, () => { this.tab = sl.id; this.focus = null; this.colorsTab = false; this.draw(); });
      t.dataset.slot = String(sl.id);
      this.tabsEl.append(t);
      return t;
    });
    this.colorsTabBtn = btn("og-btn og-btn-small of-tab of-tab-colors", P.colors, () => { this.colorsTab = true; this.focus = null; this.draw(); });
    if (compact) this.tabsEl.append(this.colorsTabBtn);
    this.gridEl = el("div", "of-grid mk-scroll");
    this.lineEl = el("div", "of-line");
    const colors = el("div", "of-colors");
    if (!compact) colors.append(el("div", "of-label", P.colors));
    this.swatches = OW.ROWS.map(([, word], slot) => {
      const line = el("div", `of-row of-row-${slot}`);
      line.append(el("span", "of-row-name", this.W[word]));
      const cells = el("span", "of-cells");
      const sw = OW.palette(slot).map((c, i) => {
        const b = btn("of-sw", null, () => this.setColor(slot, i));
        b.dataset.slot = String(slot); b.dataset.index = String(i);
        b.style.setProperty("--c", `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(",")})`);
        b.setAttribute("aria-label", `${plain(this.W[word])} ${i + 1}`);
        cells.append(b);
        return b;
      });
      line.append(cells);
      colors.append(line);
      return sw;
    });
    this.colorsEl = colors;
    this.yoursEl = el("div", "of-yours");
    right.append(this.tabsEl, this.gridEl, this.lineEl, colors);
    if (!compact) right.append(el("div", "of-label", P.yours), this.yoursEl);
    // Done and Cancel
    const foot = el("div", "of-foot");
    foot.append(btn("mk-btn mk-main of-done", this.W.UIDone, () => this.done()), btn("mk-btn mk-tab of-cancel", this.W.UICancel, () => this.cancel()));
    const body = el("div", "of-body");
    body.append(left, mid, right);
    board.append(bar, body, foot);
    host.append(board);
    this.root.append(host);
    this.el = host;
    this.board = board;
    this.fit();
  }
  // a big screen: the board at its own size, scaled down to fit and centred; a phone: the whole screen
  fit() {
    if (!this.el) return;
    const w = this.root.clientWidth || innerWidth, h = this.root.clientHeight || innerHeight;
    if (this.compact) { this.board.style.width = `${w}px`; this.board.style.height = `${h}px`; this.board.style.transform = "none"; return; }
    const k = Math.min(1, (w * FIT) / BOARD.w, (h * FIT) / BOARD.h);
    this.board.style.width = `${BOARD.w}px`; this.board.style.height = `${BOARD.h}px`;
    this.board.style.transform = `translate(${Math.round((w - BOARD.w * k) / 2)}px, ${Math.round((h - BOARD.h * k) / 2)}px) scale(${k})`;
  }

  draw() {
    if (!this.el || !this.pick) return;
    const p = this.pick, ctx = this.ctx(), list = this.pieces(), P = this.P, f = this.female ? "f" : "";
    // a piece that doesn't fit the picked body comes off (the server refuses a wear on it)
    for (const [s, id] of [...(p.slots || [])]) if (OP.blockedOn(id, p.actorType, this.female, p.level)) p.slots.delete(s);
    // the outfits: the picked one marked; one the character may not wear greyed with how to get it
    const team = OW.isStaff(ctx);
    this.listEl.replaceChildren(...OW.ORDER.map((a) => {
      const may = OW.wearable(a, ctx) || team, row = btn(`of-outfit${a === p.actorType ? " on" : ""}${may ? "" : " of-locked"}`);
      row.dataset.actor = String(a);
      const pic = el("span", "of-opic");
      this.picture(pic, `p:${a}${f}_0:${this.cardColors}`);
      const text = el("span", "of-otext");
      text.append(el("span", "of-oname", OP.outfitName(a, this.lang)));
      const mine = OP.cards(list, null, a, this.female, list.team, true), free = mine.filter((c) => OP.pickable(c, list.team)).length;
      text.append(el("span", "of-osub", may ? fill(P.count, String(free), String(mine.length)) : OP.lockedHow(a, this.lang)));
      row.append(pic, text);
      if (!may) row.append(el("span", "of-lock", "🔒"));
      row.onclick = () => { if (may) this.pickOutfit(a); };
      return row;
    }));
    // the preview: the picked look, whole, from the front or the back
    this.nameEl.textContent = OP.corpoName(p.actorType, p.level, this.lang);
    const hd = [...(p.slots?.values() || [])].filter((id) => OP.DRAWN.has(id)).join(".");   // (the pieces picked, drawn on the preview when this client has their models)
    this.picture(this.previewEl, `p:${p.actorType}${f}_${p.level - 1}:${this.colorKey(p.colors)}:w${this.back ? "b" : ""}${hd ? `:h${hd}` : ""}`, true);
    this.frontBtn.classList.toggle("on", !this.back);
    this.backBtn.classList.toggle("on", this.back);
    // the tabs and the slot's cards
    for (const t of this.tabBtns) t.classList.toggle("on", !this.colorsTab && Number(t.dataset.slot) === this.tab);
    this.colorsTabBtn.classList.toggle("on", !!this.colorsTab);
    this.el.classList.toggle("show-colors", !!this.colorsTab);
    const cards = OP.cards(list, this.tab, p.actorType, this.female, list.team);
    const chosen = this.tab === 0 ? OP.corpoId(p.actorType, p.level) : (p.slots.get(this.tab) || 0);
    const items = [];
    // an addon slot a page at a time (None and OP.PAGE cards; the chosen card's page when the tab opens)
    if (this.pageTab !== this.tab) { this.pageTab = this.tab; this.page = null; }
    const pg = this.tab > 0 ? OP.pageOf(cards, this.page, chosen) : { page: 0, pages: 1, cards };
    this.page = pg.page;
    if (this.tab > 0 && cards.length) items.push(this.card({ id: 0, name: P.none, state: 0, owned: true }, chosen === 0, list.team));
    for (const c of pg.cards) items.push(this.card(c, c.id === chosen, list.team));
    if (!cards.length) items.push(el("div", "of-empty", P.empty));
    if (pg.pages > 1) {
      const pager = el("div", "of-pager");
      const prev = btn("og-btn og-btn-small of-prev", "◄", () => { this.page = Math.max(0, pg.page - 1); this.draw(); });
      const next = btn("og-btn og-btn-small of-next", "►", () => { this.page = Math.min(pg.pages - 1, pg.page + 1); this.draw(); });
      prev.disabled = pg.page === 0; next.disabled = pg.page === pg.pages - 1;
      pager.append(prev, el("span", "of-pages", `${pg.page + 1}/${pg.pages}`), next);
      items.push(pager);
    }
    this.gridEl.replaceChildren(...items);
    const fo = this.focus && (list.pieces || []).find((x) => x.id === this.focus);
    let line = "";
    if (fo && OP.cardState(fo) === "locked") line = `${P.locked}. ${P.how} ${fo.how || "—"}`;
    else if (fo && OP.cardState(fo) === "hidden") line = `${P.hidden}${fo.how ? ` · ${fo.how}` : ""}`;
    else if (this.tab > 0 && chosen && !OP.DRAWN.has(chosen)) line = P.noModel;
    this.lineEl.textContent = line;
    // the colours: the picked swatch of each row marked
    this.swatches.forEach((row, slot) => {
      const at = OW.swatchOf(slot, p.colors[slot]);
      row.forEach((b, i) => b.classList.toggle("on", i === at));
    });
    // the worn look: each slot's piece
    this.yoursEl.replaceChildren(...OP.SLOTS.map((sl) => {
      const id = sl.id === 0 ? OP.corpoId(p.actorType, p.level) : (p.slots.get(sl.id) || 0);
      const c = id ? (list.pieces || []).find((x) => x.id === id) : null;
      const cell = el("span", `of-ycell${sl.id === this.tab && !this.colorsTab ? " on" : ""}`);
      const pic = el("span", `of-ypic${id ? "" : " of-none"}`, id ? null : "—");
      if (id) this.picture(pic, this.cardKey(c || { id, level: sl.id === 0 ? p.level : 0, actor: p.actorType }, sl.id));
      const t = el("span", "of-ytext");
      t.append(el("span", "of-yslot", sl.name[this.lang] || sl.name.en), el("span", "of-ypiece", c?.name || (id ? String(id) : P.none)));
      cell.append(pic, t);
      cell.onclick = () => { this.tab = sl.id; this.colorsTab = false; this.focus = null; this.draw(); };
      return cell;
    }));
  }
  // a picture from the view's portraits into a box (its background); `keepOld`: the last one stays until the new one comes
  // (the portraits call back the newest asker of a key only: the window keeps every box waiting for a key and fills them all)
  picture(box, key, keepOld = false) {
    if (!key) { box.style.backgroundImage = ""; return; }
    box.dataset.key = key;
    this.waiting ||= new Map();
    const url = this.view?.portrait?.(key, (u) => {
      for (const b of this.waiting.get(key) || []) if (b.isConnected && b.dataset.key === key) b.style.backgroundImage = `url("${u}")`;
      this.waiting.delete(key);
    });
    if (url) { box.style.backgroundImage = `url("${url}")`; return; }
    if (!keepOld) box.style.backgroundImage = "";
    if (!this.waiting.has(key)) this.waiting.set(key, new Set());
    this.waiting.get(key).add(box);
  }
  // a card's picture: the piece on the character (a Corpo level's own model; a head piece on the look the window shows),
  // in the colours the window opened with -> its key, or null (None: an empty slot)
  cardKey(c, slot = this.tab) {
    const f = this.female ? "f" : "";
    if (slot === 0 && c.level) return `p:${c.actor || this.pick.actorType}${f}_${c.level - 1}:${this.cardColors}`;
    // a general piece: on the look the window shows (its outfit and level), in the colours it opened with
    if (OP.DRAWN.has(c.id)) return `p:${this.pick.actorType}${f}_${this.pick.level - 1}:${this.cardColors}:h${c.id}`;
    return c.id === OP.MAGE_HAT ? `p:10${f}_1:${this.cardColors}` : null;   // (the Mage's Pointed Hat: the Mage level 2 wears it)
  }
  // a piece's card: its picture, its name under it, its state (a padlock: locked; "oculto": the team's), the chosen one ticked
  card(c, chosen, team) {
    const nofit = !!c.id && OP.blockedOn(c.id, this.pick.actorType, this.female, this.pick.level);   // (greyed out: not on this body)
    const st = c.id === 0 ? "free" : nofit ? "locked" : OP.cardState(c), ok = c.id === 0 || (!nofit && OP.pickable(c, team));
    const b = btn(`of-card of-${st}${chosen ? " on" : ""}`);
    b.dataset.piece = String(c.id);
    b.dataset.state = st;
    b.setAttribute("aria-pressed", String(chosen));
    const pic = el("span", `of-pic${c.id === 0 ? " of-none" : ""}`, c.id === 0 ? "—" : null);
    if (c.id) this.picture(pic, this.cardKey(c));
    b.append(pic);
    if (st === "hidden") b.append(el("span", "of-tag", "oculto"));
    if (st === "locked") b.append(el("span", "of-lock", "🔒"));
    b.append(el("span", "of-name", c.name));
    if (nofit) b.dataset.nofit = "1";
    b.title = nofit ? this.P.noFit : st === "locked" ? `${this.P.how} ${c.how || "—"}` : st === "hidden" ? this.P.hidden : c.name;
    b.onpointerenter = () => { if (this.focus !== (c.id || null)) { this.focus = c.id || null; this.drawLine(); } };
    b.onclick = () => {
      if (!ok) { this.focus = c.id; this.drawLine(); return; }
      if (this.tab === 0) this.pick.level = c.level;
      else if (c.id) this.pick.slots.set(this.tab, c.id); else this.pick.slots.delete(this.tab);
      this.draw();
    };
    return b;
  }
  drawLine() {   // (a pointed card: only its line, so the grid under the pointer is not rebuilt)
    const list = this.pieces(), P = this.P, fo = this.focus && (list.pieces || []).find((x) => x.id === this.focus);
    if (fo && OP.blockedOn(fo.id, this.pick.actorType, this.female, this.pick.level)) this.lineEl.textContent = P.noFit;
    else if (fo && OP.cardState(fo) === "locked") this.lineEl.textContent = `${P.locked}. ${P.how} ${fo.how || "—"}`;
    else if (fo && OP.cardState(fo) === "hidden") this.lineEl.textContent = `${P.hidden}${fo.how ? ` · ${fo.how}` : ""}`;
  }
  face(back) { this.back = back; this.draw(); }
  pickOutfit(a) {
    if (a === this.pick.actorType) return;
    this.pick.actorType = a;
    this.pick.level = OW.topLevel(a, this.ctx());
    this.pick.slots = this.wornSlots(a);
    this.draw();
  }
  // (the old arrows' step, kept for scripts: the next outfit the character may wear)
  stepOutfit(dir) { const a = OW.step(this.pick.actorType, dir, this.ctx()); this.pickOutfit(a); }
  setColor(slot, i) {
    const c = OW.palette(slot)[i];
    if (!c || !this.pick) return;
    this.pick.colors[slot] = [...c];
    this.draw();
  }

  // Done: a free change (the server's list says so): sent at once; no charge: the desktop's line, the window stays; else the
  // question with the charges left
  done() {
    if (!this.pick) return;
    if (this.piecesOn && this.list?.free) { this.accept(); return; }   // (the server's list says a change costs no charge: no question)
    if (!OW.isStaff(this.ctx()) && OW.chargesLeft(this.s.world.me?.accountItems) <= 0) {   // (staff: no charge needed)
      this.toast(plain(fill(this.W.IAPNoCharges, this.W.UIOutfitChange))); return;
    }
    this.ask();
  }
  ask() {
    this.closeAsk();
    const W = this.W, left = OW.chargesLeft(this.s.world.me?.accountItems);
    const veil = el("div", "co-veil of-veil");
    const box = el("div", "co-dlg og-panel of-ask");
    box.setAttribute("role", "dialog");
    const body = el("div", "co-text");
    body.append(rich(spendText({ willSpend: W.IAPWillSpend }, W.UIAskOutfit, W.UIOutfitChange, left)));
    const row = el("div", "co-buttons");
    const y = btn("og-btn og-btn-gold co-yes", W.UIYes, () => { this.closeAsk(); this.accept(); });
    const n = btn("og-btn co-no", W.UINo, () => this.closeAsk());
    row.append(y, n);
    box.append(body, row);
    veil.append(box);
    veil.addEventListener("pointerdown", (ev) => { if (ev.target === veil) this.closeAsk(); });
    this.board.append(veil);
    this.dialog = veil;
    y.focus?.();
  }
  closeAsk() { this.dialog?.remove(); this.dialog = null; }
  // Yes: the addon pieces (a server that speaks pieces: the line that goes with this request, one change, one charge), then
  // the outfit chosen (the worn hands with it); the window closes, and the server's answer draws the new look
  // (only addon pieces changed: the wear line and the 15 all the same, as the desktop, whose game sends its 15 for an unchanged look too)
  accept() {
    const me = this.s.world.me || {};
    const rec = outfitRequest(OW.chosen(me.outfit || me, this.pick));
    const recs = this.piecesOn ? [piecesWear(this.pick.actorType, OP.wearSlots(this.pick.slots)), rec] : [rec];
    this.sent.push(...recs);
    this.send(recs);
    this.close();
  }

  onKey(ev) {
    const t = ev.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ""))) return;
    if (this.classic.isOpen) { this.classic.onKey(ev); return; }
    if (keys().matches(ev, "openOutfit")) {
      if (this.isOpen) this.cancel(); else this.open();
      ev.preventDefault(); ev.stopImmediatePropagation();
      return;
    }
    if (!this.isOpen) return;
    if (ev.key === "Escape") {
      if (this.dialog) this.closeAsk(); else this.cancel();
      ev.preventDefault(); ev.stopImmediatePropagation();
      return;
    }
    // the walk keys (and the arrows) do nothing while it is open
    const walk = /^Arrow/.test(ev.code || ev.key || "") || ["moveUp", "moveDown", "moveLeft", "moveRight"].some((a) => keys().matches(ev, a));
    if (walk) { ev.preventDefault(); ev.stopImmediatePropagation(); }
  }
}
