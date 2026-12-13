// The messages drawn on the screen, as the desktop draws them: white text in the game's thick font, in two places.
// - The central message: over the character, a little above the middle of the screen, on a dark box.
// - The lower message: one line just over the health bars (over the hotbar when it shows), no box.
// Each fades in, stays a tenth of a second for every character of its text, and fades out (a seventh of a second each
// way). A new lower message takes the line at once. Central messages wait their turn, one after another; the same text
// is never queued twice, nor while it is the one showing. A central message of low priority (a refusal: "The chest is
// empty.") shows at once in the place of another low one, but never over an ordinary central message: while one of
// those is up it goes to the lower line instead.
// world/messages.data.js says where each of the server's messages goes and the sound it plays.
export const CHAR_MS = 100;    // a message stays this long for each character
export const FADE_MS = 143;    // fading in, and out
export const stayMs = (text) => text.length * CHAR_MS;
const plain = (t) => (Array.isArray(t) ? t.map((p) => p.text).join("") : String(t ?? ""));

export class ScreenMessages {
  // root: the world's element; timers: {set, clear, now} (the tests' clock)
  constructor(root, { timers = { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t), now: () => Date.now() } } = {}) {
    this.timers = timers;
    this.centralEl = this.el(root, "msg-central");
    this.lowerEl = this.el(root, "msg-lower");
    this.queue = [];        // the ordinary central messages waiting
    this.now = null;        // the central message showing: {text, low}
    this.lowerNow = null;   // the lower line's text while it shows
    this.shown = [];        // every message shown: {where, text, low, at, ms} (the tests read it)
  }
  el(root, cls) {
    const e = root.ownerDocument.createElement("div");
    e.className = cls;
    e.setAttribute("aria-live", "polite");
    root.append(e);
    return e;
  }
  put(el, t) {
    if (Array.isArray(t)) el.replaceChildren(...t.map((p) => { const s = el.ownerDocument.createElement("span"); s.textContent = p.text; if (p.color) s.style.color = p.color; return s; }));
    else el.textContent = t;
    el.classList.add("on");
  }
  // text, or parts [{text, color?}] (a line with coloured words)
  lower(t) {
    const text = plain(t);
    if (!text) return;
    this.timers.clear(this.lowerT);
    this.lowerNow = text;
    this.put(this.lowerEl, t);
    const ms = stayMs(text);
    this.shown.push({ where: "lower", text, low: false, at: this.timers.now(), ms });
    this.lowerT = this.timers.set(() => { this.lowerEl.classList.remove("on"); this.lowerNow = null; }, FADE_MS + ms);
  }
  // stay: ms it stays (its own: a broadcast counts the desktop's colour marks too), else a tenth of a second a character
  central(t, { low = false, stay = null } = {}) {
    const text = plain(t);
    if (!text) return;
    if (low) {
      if ((this.now && !this.now.low) || this.queue.length || this.lowerNow === text) this.lower(t);
      else this.show(t, text, true);
      return;
    }
    if (this.now?.text === text && !this.now.low) return;
    if (this.queue.some((q) => q.text === text)) return;
    this.queue.push({ t, text, stay });
    if (!this.now || this.now.low) this.next();
  }
  next() {
    const q = this.queue.shift();
    if (q) this.show(q.t, q.text, false, q.stay);
  }
  show(t, text, low, stay = null) {
    this.timers.clear(this.centralT);
    this.now = { text, low };
    this.put(this.centralEl, t);
    const ms = stay ?? stayMs(text);
    this.shown.push({ where: "central", text, low, at: this.timers.now(), ms });
    this.centralT = this.timers.set(() => {
      this.centralEl.classList.remove("on");
      this.centralT = this.timers.set(() => { this.now = null; this.next(); }, FADE_MS);
    }, FADE_MS + ms);
  }
}

// where one of the server's messages goes: table = world/messages.data.js's MSG_SHOW; text: its words (none: not shown)
export function showMessage(screen, table, kind, text) {
  const row = table[kind];
  if (!row || !text) return null;
  if (row[0] === 0) screen.lower(text); else screen.central(text, { low: row[0] === 2 });
  return row[0] === 0 ? "lower" : "central";
}
