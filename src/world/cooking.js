// The Cooking window's state, no DOM: a display of the server's records (net/cookrecs.js). The server decides everything:
// which station was opened, its method tabs, each tab's dishes and their states, a dish's slots and what fills them, the
// Experimentar pot, every chance and every word. The page draws it (ui/cookwin.js) and sends one line per press (speak
// 206), with the server's own numbers. What is the page's own: which tab shows, the count in the field, the method picked
// for a try, whether Details or a slot's alternatives are up, and the wait while a cook or a try has no answer yet.
// The same rules as the desktop's window:
//   - only the server's CookOpen opens it (a right click on a campfire, a pan, a Stove...); its list is asked at once;
//   - a record for another window id is dropped; a refused one changes nothing;
//   - a tab's list keeps the recipes to discover ("???", state 2) last on its page; the server's `selected` row is shown
//     ("show") only while no dish shows, so a refresh after a cook never moves the player's choice;
//   - a page of the other kind (a dish while the try tab shows, the pot on a method tab) is kept out;
//   - one cook or try at a time: after `cook` / `try` the button reads Stop until the CookResult (a running CookQueue
//     keeps it until the queue ends); put and take wait too; no answer in BUSY_GIVE_UP_MS gives the buttons back;
//   - Escape: Details or the alternatives first, then the window (`close <win>`); CookClose closes it, its line to the chat.
import { cookLine, cookLabel, COOK, ROW, PAGE_KIND, PAGE_FLAG, QUEUE } from "../net/cookrecs.js";

export const BUSY_GIVE_UP_MS = 125000;   // a cook or a try waits for its result at most this long (the longest bar is 120 s)
export const RESULT_MS = 10000;          // a result's line shows this long
export const FRESH_MS = 4000;            // a result this young shows over the page's "why not" note

export class Cooking {
  // send(rec): a request to the server (the line, built by net/cookrecs.js); lang: the page's words for the labels the
  // server did not send
  constructor({ send = () => {}, lang = "en", now = () => performance.now() } = {}) {
    Object.assign(this, { send, lang, now });
    this.listeners = new Set();
    this.forget();
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(what) { for (const fn of this.listeners) fn(what); }
  forget() {
    this.open = null;        // CookOpen: the window shown (null: none)
    this.list = null; this.page = null; this.alts = null; this.details = null; this.queue = null; this.larder = null; this.pan = null;
    this.result = null;      // {text, kind, at}
    this.tab = 0; this.count = 1; this.tryMethod = -1;
    this.busy = false; this.busySince = 0;
    this.closeLine = "";     // the last CookClose's line (the chat's)
  }
  get has() { return !!this.open; }
  label(key) { return cookLabel(this.open, key, this.lang); }
  currentTab() { return this.open?.tabs[this.tab] || null; }
  onTry() { return this.currentTab()?.key === "try"; }
  // the try tab's method: the first tab that is not "try" (kept while it still is one)
  firstMethod() {
    const t = this.open?.tabs || [];
    if (this.tryMethod >= 0 && this.tryMethod < t.length && t[this.tryMethod].key !== "try") return;
    this.tryMethod = t.findIndex((x) => x.key !== "try");
  }
  say(rec) { if (rec && this.open) { this.send(rec); return true; } return false; }
  sayList(page) { const t = this.currentTab(); if (t) this.say(cookLine.list(this.open.win, page, t.key)); }

  // ---- the server's records -> what changed ("open", "close", "change"), or null when it was not ours
  take(rec) {
    if (!rec || !rec.type?.startsWith("Cook") || rec.refused) return null;
    const now = this.now();
    if (rec.type === "CookOpen") {
      this.forget();
      this.open = rec; this.tab = rec.tab; this.firstMethod();
      this.sayList(0);
      this.emit("open");
      return "open";
    }
    if (!this.open || rec.win !== this.open.win) return null;   // (another window's: dropped)
    switch (rec.type) {
      case "CookList": {
        if (rec.tab === COOK.ALTS) { this.alts = rec; break; }
        if (rec.tab !== this.tab) return null;   // (an answer for a tab no longer shown: kept out)
        const rows = [...rec.rows.filter((r) => r.state !== ROW.discover), ...rec.rows.filter((r) => r.state === ROW.discover)];
        this.list = { ...rec, rows };
        if (!this.onTry() && rec.selected !== COOK.NONE && !(this.page && this.page.kind === PAGE_KIND.dish)) this.say(cookLine.show(this.open.win, rec.selected));
        break;
      }
      case "CookPage": {
        if ((rec.kind === PAGE_KIND.pot) !== this.onTry()) return null;   // (a page for the other kind of tab: kept out)
        const same = this.page && this.page.no === rec.no && this.page.kind === rec.kind;
        this.page = rec; this.alts = null;
        if (!same) this.count = 1;
        if (this.count > rec.most) this.count = rec.most;
        break;
      }
      case "CookResult":
        this.result = { text: rec.text, kind: rec.result, flags: rec.flags, icon: rec.icon, at: now };
        if (!(this.queue && this.queue.state === QUEUE.running)) this.busy = false;   // (a queue keeps its Stop until it ends)
        break;
      case "CookQueue":
        this.queue = rec;
        if (rec.state === QUEUE.running) { this.busy = true; this.busySince = now; } else this.busy = false;
        break;
      case "CookLarder": this.larder = rec; break;
      case "CookPan": this.pan = rec; break;
      case "CookDetails": this.details = rec; break;
      case "CookClose": {
        const text = rec.text;
        this.forget();
        this.closeLine = text;
        this.emit("close");
        return "close";
      }
      default: return null;
    }
    this.emit("change");
    return "change";
  }
  // every frame: a cook or a try with no answer given up (a queue that never said it ended dropped too)
  tick() {
    if (this.busy && this.now() - this.busySince > BUSY_GIVE_UP_MS) { this.busy = false; this.queue = null; this.emit("change"); }
  }

  // ---- the status line above the button: one thing at a time -> {kind: "queue"|"result"|"note", ...} or null
  status() {
    const now = this.now(), p = this.page;
    const why = !!(p && p.note && !(p.flags & PAGE_FLAG.live));
    if (this.queue && this.queue.state === QUEUE.running) return { kind: "queue", text: this.queue.text, fill: this.queue.fill };
    if (this.result && now - this.result.at < (why ? FRESH_MS : RESULT_MS)) return { kind: "result", text: this.result.text, result: this.result.kind };
    if (p && p.note) return { kind: "note", text: p.note, color: p.noteColor };
    return null;
  }

  // ---- the presses, by the desktop's acts: tab:<i>, page:±1, row:<no>, count:±1, details, alts:<slot>, alt:<no>,
  // apage:±1, back, trym:<i>, stop, put:<no>, take:<slot>, cook, try. -> true when it did something
  press(act) {
    if (!this.open) return false;
    const win = this.open.win, [verb, argText] = String(act).split(":"), arg = parseInt(argText, 10);
    const done = (ok = true) => { if (ok) this.emit("change"); return ok; };
    if (verb === "back") { if (this.details) this.details = null; else this.alts = null; return done(); }
    if (this.details || this.alts) {   // (over the window: only its own presses)
      if (this.alts && !this.details && verb === "apage") return done(this.altsPage(arg));
      if (this.alts && verb === "alt") { const ok = this.say(cookLine.pick(win, this.alts.slot, arg)); this.alts = null; return done(ok || true); }
      return false;
    }
    switch (verb) {
      case "tab":
        if (!(arg >= 0 && arg < this.open.tabs.length) || arg === this.tab) return false;
        this.tab = arg; this.list = this.page = this.alts = null; this.count = 1; this.sayList(0);
        return done();
      case "page": {
        if (!this.list) return false;
        const p = this.list.page + arg;
        if (!(p >= 0 && p < this.list.pages)) return false;
        this.sayList(p); return true;
      }
      case "row": return this.say(cookLine.show(win, arg));
      case "count":
        if (!this.page) return false;
        this.count = Math.max(1, Math.min(this.page.most, this.count + arg));
        return done();
      case "details": return this.page ? this.say(cookLine.details(win, this.page.no)) : false;
      case "alts": return this.say(cookLine.alts(win, arg, 0));
      case "trym":
        if (!(arg >= 0 && arg < this.open.tabs.length) || this.open.tabs[arg].key === "try") return false;
        this.tryMethod = arg; return done();
      case "stop": return this.say(cookLine.stop(win));
      default: break;
    }
    if (this.busy) return false;   // (one cook or try at a time; put and take wait for it too)
    switch (verb) {
      case "put": return this.say(cookLine.put(win, arg));
      case "take": return this.say(cookLine.take(win, arg));
      case "pan": return this.pan ? this.say(cookLine.pan(win)) : false;
      case "cook": {
        const p = this.page;
        if (!p || p.kind !== PAGE_KIND.dish || !(p.flags & PAGE_FLAG.live)) return false;
        const n = p.flags & PAGE_FLAG.count ? this.count : 1;
        if (!this.say(cookLine.cook(win, p.no, n))) return false;
        this.busy = true; this.busySince = this.now(); return done();
      }
      case "try": {
        const p = this.page;
        if (!p || p.kind !== PAGE_KIND.pot || !(p.flags & PAGE_FLAG.live) || this.tryMethod < 0) return false;
        if (!this.say(cookLine.try(win, this.open.tabs[this.tryMethod].key))) return false;
        this.busy = true; this.busySince = this.now(); return done();
      }
      default: return false;
    }
  }
  altsPage(d) {
    const a = this.alts;
    if (!a) return false;
    const p = a.page + d;
    if (!(p >= 0 && p < a.pages) || p === a.page) return false;
    return this.say(cookLine.alts(this.open.win, a.slot, p));
  }
  // the wheel over the list: its pages; with the alternatives up: theirs
  wheel(d) {
    if (this.alts && !this.details) return this.altsPage(-d);
    if (this.details || this.alts || !this.list) return false;
    const p = this.list.page - d;
    if (!(p >= 0 && p < this.list.pages) || p === this.list.page) return false;
    this.sayList(p); return true;
  }
  // Escape: Details or the alternatives first (as Back) -> true; false: the window closes (closeByPlayer)
  escape() {
    if (this.details) { this.details = null; this.emit("change"); return true; }
    if (this.alts) { this.alts = null; this.emit("change"); return true; }
    return false;
  }
  // the player closed it (the X, Escape, another window of the kit opening): "close <win>", then nothing more is said
  closeByPlayer() {
    if (!this.open) return false;
    this.send(cookLine.close(this.open.win));
    this.forget();
    this.emit("close");
    return true;
  }
  // a new connection: nothing of the old window stays (no line: the server forgot it too)
  reset() { const had = !!this.open; this.forget(); if (had) this.emit("close"); }
}
