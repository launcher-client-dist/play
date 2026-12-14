// The Market's lines on the game connection, as the desktop client speaks them. The Market is the server's: it draws the
// window as rows of text and the client only shows them and sends presses back. Both ways ride the speech records on
// speak type 200:
//   - a press is a SpeakRequest on 200 whose text is a form, `act=<act>&rid=<hex>&nonce=<32 hex>&cat=&ui=2&in.<field>=..`
//     (the rid comes back as the answer's first row, `ack <rid>`; the server runs a create, an accept or a cancel once per nonce)
//     (URL-encoded, at most 4,000 bytes, 32 fields, 64 characters a name or value; the server drops anything past that
//     without an answer);
//   - the server answers on 200 from entity 0: `OGMKT1` (this server runs the Market for this session: the button may
//     show), `OGINB1 <window> <title>` (the inbox's container window: world/depot.js reads it) and the views, each cut
//     into pieces `OGPNL1 TAB <number> TAB <i> TAB <n> LF <rows>`. A view is whole when its n pieces came; one with a
//     piece missing is dropped, and an older number never replaces a newer one.
// The Market's own second layout (`ui=2`) is the one the page draws: it needs no catalog, so `cat` goes empty. `dock=1`:
// the page draws the Depot tab with the depot and its bags in it (ui/market.js); a server without it ignores the field.
import { speakRequest } from "./records.js";

export const MARKET_SPEAK = 200;
export const HELLO_LINE = "OGMKT1", VIEW_LINE = "OGPNL1", INBOX_LINE = "OGINB1";
export const REQUEST_MOST = 4000, FIELDS_MOST = 32, FIELD_MOST = 64;
export const UI_LAYOUT = "2", DOCK = "1";

const BAD_CHARS = /[\t\r\n\0]/;

// a speech record from entity 0 on the Market's speak type -> its text, else null
export function marketText(rec) {
  if (!rec || rec.type !== "CreatureSpeak" || rec.speakType !== MARKET_SPEAK || rec.channel) return null;
  if (rec.speakerId !== 0 || typeof rec.text !== "string") return null;
  return rec.text;
}

// 128 random bits as 32 hex digits
export function nonce(random = (b) => crypto.getRandomValues(b)) {
  return [...random(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// encodeURIComponent, as the desktop's form encodes (every character but A-Z a-z 0-9 - _ . ! ~ * ' ( ) as %XX)
const enc = (s) => encodeURIComponent(String(s));

// One press's form: [[name, value], ...] in order -> its text, or throws when the server would drop it (the page then
// sends nothing: a request past the limits never goes)
export function formText(pairs) {
  if (pairs.length > FIELDS_MOST) throw new Error(`a Market request of ${pairs.length} fields (at most ${FIELDS_MOST})`);
  for (const [k, v] of pairs) {
    for (const s of [String(k), String(v)]) {
      if ([...s].length > FIELD_MOST) throw new Error(`a Market field of ${[...s].length} characters (at most ${FIELD_MOST})`);
      if (BAD_CHARS.test(s)) throw new Error("a Market field with a tab, a line break or a NUL");
    }
  }
  const text = pairs.map(([k, v]) => `${enc(k)}=${enc(v)}`).join("&");
  if (new TextEncoder().encode(text).length > REQUEST_MOST) throw new Error(`a Market request of ${text.length} bytes (at most ${REQUEST_MOST})`);
  return text;
}

// The pieces of the server's views, joined: push(text) -> a whole view's rows text, or null (not yet, or not a view)
export class ViewPieces {
  constructor() { this.reset(); }
  reset() { this.parts = new Map(); this.newest = 0; }
  push(text) {
    const lf = text.indexOf("\n");
    const head = (lf < 0 ? text : text.slice(0, lf)).split("\t");
    if (head[0] !== VIEW_LINE || head.length !== 4) return null;
    const [number, i, n] = head.slice(1).map((v) => Number(v));
    if (!Number.isInteger(number) || !Number.isInteger(i) || !Number.isInteger(n) || n < 1 || i < 1 || i > n || n > 64) return null;
    if (number < this.newest) return null;                  // (an older view: a newer one already showed)
    for (const k of this.parts.keys()) if (k < number) this.parts.delete(k);   // (a newer view began: the older one's missing piece is lost)
    let got = this.parts.get(number);
    if (!got || got.n !== n) { got = { n, at: new Map() }; this.parts.set(number, got); }
    got.at.set(i, lf < 0 ? "" : text.slice(lf + 1));
    if (got.at.size < n) return null;
    this.parts.delete(number);
    this.newest = number;
    let out = "";
    for (let k = 1; k <= n; k++) out += got.at.get(k);
    return out;
  }
}

// The Market on one session: the hello (served), the views, the requests. Its listeners: onServed(bool), onView(text).
export class MarketLink {
  constructor({ send, onServed = () => {}, onView = () => {} } = {}) {
    Object.assign(this, { send, onServed, onView });
    this.pieces = new ViewPieces();
    this.served = false;   // this connection's server said it runs the Market for us
    this.rid = 0;
    this.sent = [];        // (the tests read the requests sent)
  }
  // a record of the session (from its first one: the hello comes with the login)
  onRecord(rec) {
    if (rec?.type === "EnterGame") { this.reset(); return; }   // (a new login, a reconnect: its server says again)
    const text = marketText(rec);
    if (text == null) return;
    const serve = () => { if (!this.served) { this.served = true; this.onServed(true); } };
    if (text === HELLO_LINE) { serve(); return; }
    if (text.startsWith(INBOX_LINE + "\t")) { serve(); return; }   // (only a server with the Market names its inbox)
    if (text.startsWith(VIEW_LINE + "\t")) {
      serve();
      const view = this.pieces.push(text);
      if (view != null) this.onView(view);
    }
  }
  reset() {
    this.pieces.reset();
    if (this.served) { this.served = false; this.onServed(false); }
  }
  // one press: act and the window's fields ([[name, value], ...], each name already `in.<field>`) -> the rid, or null
  // when nothing went (no Market on this connection, or the request past the server's limits)
  request(act, fields = []) {
    if (!this.served) return null;
    const rid = (++this.rid).toString(16);
    // (as the desktop: a fresh nonce with every press, whatever its act; the server reads it for those that change offers)
    const pairs = [["act", act ?? ""], ["rid", rid], ["nonce", nonce()], ["cat", ""], ["ui", UI_LAYOUT], ["dock", DOCK], ...fields];
    let text;
    try { text = formText(pairs); } catch (e) { console.warn("market:", e.message); return null; }
    this.sent.push(text);
    this.send([speakRequest(MARKET_SPEAK, text)]);
    return rid;
  }
}
