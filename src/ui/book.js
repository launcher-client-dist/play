// A book's window, as the desktop's: the server's ItemText (33) opens it (the use of a book in a bag, on a hotkey or on the
// map: net/itemrecs.js). An empty text in an item that takes one: "Edit Text: <name>", a box ("Type here..."), Done and
// Cancel; Done sends the text (the game's word filter, the ends trimmed) as ItemTextRequest (33) and closes; Cancel, the X
// and Escape close and send nothing. Any other text: "Reading: <name>", one scrolling text between "~" lines (the game's
// translation of the book in Portuguese and Spanish), and the Copy Text button (the text copied, "~" lines included, and the
// game's line about it). A book lying on the map keeps its window over it and closes when the player walks away from it
// (1.5 cells); a book in a bag opens in the middle of the screen. The rules: world/itemopts.js.
import { itemOptWords, bookMode, readingText, filterText, fill0, BOOK_REACH } from "../world/itemopts.js";
import { itemTextRequest, SLOT_X } from "../net/itemrecs.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
// the game's book translations, fetched the first time a book is read in that language
const BOOK_TABLES = { pt: () => import("../data/books.pt.js"), es: () => import("../data/books.es.js"), zh: () => import("../data/books.zh.js") };

export class BookWindow {
  // root: the world's element; s: the GameSession; name(type): an item's name; view: view/scene.js (project());
  // words(): the game's word lists (bannedwords.json) or null; toast(text): the central message
  constructor(root, s, { lang = "pt", name = (t) => `#${t}`, view = null, words = () => null, toast = () => {},
    send = (rec) => s.conn.send([rec]), clipboard = globalThis.navigator?.clipboard } = {}) {
    Object.assign(this, { root, s, lang, name, view, words, toast, send, clipboard });
    this.W = itemOptWords(lang);
    this.sent = [];
    this.open = null;   // {mode, itemId, itemType, text, pos, onMap}
    this.books = null;  // the language's translations, once fetched
    this.el = el("div", "book-win og-panel");
    this.el.hidden = true;
    this.el.setAttribute("role", "dialog");
    root.append(this.el);
    s.world.on((rec) => { if (rec.type === "ItemText") this.show(rec); });
    addEventListener("keydown", (ev) => { if (ev.key === "Escape" && this.open) { this.close(); ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);
    this.timer = setInterval(() => this.tick(), 100);
  }

  // the server's ItemText: the window in its mode
  async show(rec) {
    const onMap = rec.pos && rec.pos.x !== SLOT_X && !rec.fromHotkey;
    const mode = bookMode(rec.text, rec.itemType);
    this.open = { mode, itemId: rec.itemId, itemType: rec.itemType, text: rec.text, pos: onMap ? rec.pos : null };
    if (mode === "read" && BOOK_TABLES[this.lang] && !this.books) {
      try { this.books = (await BOOK_TABLES[this.lang]()).BOOKS; } catch { this.books = {}; }
      if (this.open?.itemId !== rec.itemId) return;   // (another book came meanwhile)
    }
    this.draw();
  }
  draw() {
    const o = this.open, W = this.W;
    if (!o) return;
    const head = el("div", "book-head og-window-head");
    const x = el("button", "og-x book-x"); x.type = "button"; x.title = W.UICancel; x.onclick = () => this.close();
    head.append(el("span", "og-icon"), el("span", "book-title", fill0(o.mode === "edit" ? W.UIEditText : W.UIReadText, this.name(o.itemType))), x);
    this.el.classList.toggle("book-edit", o.mode === "edit");
    this.el.classList.toggle("book-read", o.mode === "read");
    if (o.mode === "edit") {
      const box = el("textarea", "book-input");
      box.placeholder = W.UITypeHere;
      box.setAttribute("aria-label", W.UITypeHere);
      box.addEventListener("keydown", (ev) => ev.stopPropagation());   // (the walk keys, the hotkeys and the chat's Enter stay out of it)
      const done = el("button", "og-btn book-done", W.UIDone); done.type = "button"; done.onclick = () => this.done(box.value);
      const cancel = el("button", "og-btn book-cancel", W.UICancel); cancel.type = "button"; cancel.onclick = () => this.close();
      const row = el("div", "book-buttons"); row.append(done, cancel);
      this.el.replaceChildren(head, box, row);
      this.el.hidden = false;
      box.focus();
    } else {
      const body = el("div", "book-body");
      const text = el("div", "book-text", readingText(o.text, this.lang === "en" ? null : this.books));
      body.append(text);
      const copy = el("button", "og-btn og-btn-small book-copy", ""); copy.type = "button";
      copy.title = W.UICopyText; copy.setAttribute("aria-label", W.UICopyText);
      copy.onclick = () => this.copy(text.textContent);
      this.el.replaceChildren(head, body, copy);
      this.el.hidden = false;
      body.scrollTop = 0;
    }
    this.place();
  }
  // Done: the text through the word filter, trimmed, sent once; the window closes
  done(value) {
    const o = this.open;
    if (!o) return null;
    const rec = itemTextRequest(o.itemId, o.itemType, filterText(value, this.words()));
    this.sent.push(rec);
    this.send(rec);
    this.close();
    return rec;
  }
  copy(text) {
    const said = () => this.toast(this.W.TextCopied);
    try {
      if (this.clipboard?.writeText) { this.clipboard.writeText(text).then(said, () => this.copyFallback(text) && said()); return; }
    } catch { /* (the fallback below) */ }
    if (this.copyFallback(text)) said();
  }
  copyFallback(text) {
    const t = el("textarea"); t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.append(t); t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    t.remove();
    return ok;
  }
  close() {
    this.open = null;
    this.el.hidden = true;
    this.el.replaceChildren();
  }
  // a book on the map: over it (a cube above it), kept on screen; in a bag: the middle of the screen (style.css)
  place() {
    const o = this.open;
    if (!o?.pos || !this.view?.project) { this.el.classList.remove("book-onmap"); this.el.style.left = this.el.style.top = ""; return; }
    const r = this.root.getBoundingClientRect(), q = this.view.project(o.pos.x, o.pos.y + 1, o.pos.z);
    const w = this.el.offsetWidth, h = this.el.offsetHeight;
    this.el.classList.add("book-onmap");
    this.el.style.left = `${Math.round(Math.max(4, Math.min(q.x - r.left - w / 2, r.width - w - 4)))}px`;
    this.el.style.top = `${Math.round(Math.max(4, Math.min(q.y - r.top - h / 2, r.height - h - 4)))}px`;
  }
  // each 100 ms: a book on the map follows its place, and closes when the player is past its reach
  tick() {
    const o = this.open;
    if (!o?.pos) return;
    const me = this.s.walker?.predicted?.() || this.s.world.pos;
    // (flat, with half a cell for the page's predicted position, a step ahead of the server's)
    if (me && Math.hypot(me.x - o.pos.x, me.z - o.pos.z) > BOOK_REACH + 0.5) { this.close(); return; }
    this.place();
  }
}
