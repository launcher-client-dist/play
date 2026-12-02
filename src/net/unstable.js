// The "unstable connection" banner's model (no DOM): the server's own word, and what the page sees for itself.
//
// The server (a link that agreed the unstable feature: net/connection.js UNSTABLE_SUBPROTOCOL) sends one notice when
// it starts holding the character because nothing came from us for 2 s while a monster engages:
//   {"og":"unstable","silent_ms":N,"protected":true|false}   once, when the hold starts (a longer hold is the same one)
//   {"og":"stable"}                                          when it ends (before the game frames it kept)
// protected: true = monsters do not target the character and it does not attack; false = held, not protected (the
// server's protection was used a short while ago). Its game frames keep coming during the hold: only "stable", a new
// login (a reconnect) or the page's own reset end it, never a game frame.
//
// The page's own signs, the same banner at once and never "safe" (only the server knows its hold):
//   - the oldest step still waiting for its answer for more than STEP_LATE_MS;
//   - a byte the socket has not sent yet waiting for BUFFER_MS or more (`unsentMs`, the age of the oldest unsent byte),
//     with at least STUCK_BYTES unsent (a page without `unsentMs`: `buffered`, the unsent bytes, above 0 that long).
//     (Firefox keeps the count of the last frame or so above 0 long after it left, even standing still: a few bytes
//     "unsent" for seconds are no sign. A link that really does not drain piles up a kilobyte in well under a second
//     while walking: a step is about 50 bytes, 50 a second.)
// Gone once neither has held for CLEAR_AFTER_MS (answers on time again).
export const STEP_LATE_MS = 1500;
export const BUFFER_MS = 1000;
export const CLEAR_AFTER_MS = 1000;
export const STUCK_BYTES = 1024;

export class UnstableWatch {
  constructor() { this.reset(); }

  // a new link (a login, a reconnect): what the last one's server said is over, the page's own signs start again
  reset() {
    this.server = null;       // {protected, silentMs, at}: the server's hold, while it lasts
    this.lateSince = null;    // when the page's own signs last began (null: none now)
    this.badAt = null;        // when they last held
    this.bufSince = null;     // since when the socket has had unsent bytes
  }

  // an OG notice -> true when it was one of ours
  notice(n, now) {
    if (!n || typeof n !== "object") return false;
    if (n.og === "unstable") {
      const ms = Number.isFinite(n.silent_ms) ? Math.max(0, Math.round(n.silent_ms)) : null;
      this.server = { protected: n.protected === true, silentMs: ms, at: now };
      return true;
    }
    if (n.og === "stable") { this.server = null; return true; }
    return false;
  }

  // one frame: `waiting` steps sent and not answered, `lastAnswer` when the oldest of them started to wait (the walker's
  // lastAnswer: the last answer, or the first send after none waited), `buffered` the socket's bufferedAmount
  tick(now, { waiting = 0, lastAnswer = null, buffered = 0, unsentMs = null } = {}) {
    const late = waiting > 0 && lastAnswer != null && now - lastAnswer > STEP_LATE_MS;
    let stuck;
    if (unsentMs != null) { stuck = unsentMs >= BUFFER_MS && buffered >= STUCK_BYTES; this.bufSince = null; }
    else {
      if (buffered > 0) { if (this.bufSince == null) this.bufSince = now; } else this.bufSince = null;
      stuck = this.bufSince != null && now - this.bufSince >= BUFFER_MS;
    }
    if (late || stuck) { if (this.lateSince == null) this.lateSince = now; this.badAt = now; this.why = late ? "step" : "buffer"; }
    else if (this.lateSince != null && now - this.badAt >= CLEAR_AFTER_MS) this.lateSince = null;
    return this.view();
  }

  // what the banner shows: {show, safe, source: "server" | "page" | null}
  view() {
    if (this.server) return { show: true, safe: this.server.protected, source: "server" };
    if (this.lateSince != null) return { show: true, safe: false, source: "page" };
    return { show: false, safe: false, source: null };
  }
}

// the banner's line, as the desktop writes it: "Conexão instável", or "Conexão instável - seguro" on the server's protected
// hold; words: {unstable, safe}. null: nothing shown
export const unstableWords = (v, words) => (v.show ? (v.safe ? `${words.unstable} - ${words.safe}` : words.unstable) : null);

// The connection's icon (under the top bar): its state from the banner's view and the last round trip (ms; null: none
// measured yet). The link down (a reconnect running): "none", as before the first measure.
//   "unstable": the banner's view shows (the server's hold or the page's own signs); "slow": a round trip of SLOW_MS or
//   more; "good": under it; "none": nothing measured yet
export const SLOW_MS = 250;
export function connState(v, rtt, up = true) {
  if (!up) return "none";
  if (v && v.show) return "unstable";
  if (rtt == null || !Number.isFinite(rtt)) return "none";
  return rtt >= SLOW_MS ? "slow" : "good";
}
// the icon's words, plain: "<N> ms · Conexão estável" (no number before the first measure); unstable: the desktop's
// line (unstableWords), after the number when there is one; words: {unstable, safe, connGood, connSlow, connNone}
export function connWords(state, v, rtt, words) {
  const ms = rtt != null && Number.isFinite(rtt) ? `${Math.round(rtt)} ms · ` : "";
  if (state === "unstable") return ms + unstableWords(v, words);
  if (state === "slow") return ms + words.connSlow;
  if (state === "good") return ms + words.connGood;
  return words.connNone;
}
