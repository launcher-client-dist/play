// One game connection over a WebSocket: the handshake, the AES frames in order, the keep-alive. Records go up as
// (tag, body) to onRecord; nothing here decides what a record means (world/state.js does). It ends once, loudly:
// `closed` set, `why` says what ended it, onClose(why) called.
//
// The binary messages, joined, are the game's byte stream (their boundaries mean nothing), so everything is read
// through one byte buffer. WebCrypto is asynchronous: every encrypt and every decrypt runs on its own promise chain,
// so frames leave and records arrive in order.
import * as C from "./crypto.js";
import { FrameReader, PING, SEQ_PING, buildRecordsPlaintext, iterRecords, recordBatches, seqOf, wireFrame } from "./frame.js";
import { CLIENT_VERSION } from "../version.js";

// The game socket's URL with the page's client version as `v` (a browser cannot set the socket's User-Agent, which is
// where the desktop's version travels): appended to the query the URL already has (a `v` already there is replaced),
// before any #fragment. A server that does not read it ignores it.
export function versionedUrl(url, version = CLIENT_VERSION) {
  const s = String(url);
  const hashAt = s.indexOf("#");
  const base = hashAt < 0 ? s : s.slice(0, hashAt), hash = hashAt < 0 ? "" : s.slice(hashAt);
  const q = base.indexOf("?");
  const path = q < 0 ? base : base.slice(0, q);
  const kept = q < 0 ? [] : base.slice(q + 1).split("&").filter((p) => p !== "" && p.split("=")[0] !== "v");
  return `${path}?${[...kept, `v=${encodeURIComponent(version)}`].join("&")}${hash}`;
}

export const SUBPROTOCOL = "opengea.game.v1";
// The OG notices for a browser (it cannot send the desktop's "OG-Features: notice" header): this token offered as a
// second subprotocol, which a server that has the feature echoes as the one it picked (a WebSocket's 101 names ONE).
// Offered only when the config says the server has it (`noticeSubprotocol`, off by default): no browser opens a socket
// whose 101 echoes nothing it offered, or a list. One feature, one versioned token: a later one gets its own.
export const NOTICE_SUBPROTOCOL = "og.notice.v1";
// The "unstable connection" notices (net/unstable.js): offered with the notices, after them. The server prefers it over
// og.notice.v1 and echoes it alone: it means the notices AND the unstable ones. Echoed og.notice.v1 = the notices only
// (a server without the feature, which never sends them).
export const UNSTABLE_SUBPROTOCOL = "og.unstable.v1";

// the subprotocols the page offers
export const subprotocols = (notice) => (notice ? [SUBPROTOCOL, NOTICE_SUBPROTOCOL, UNSTABLE_SUBPROTOCOL] : [SUBPROTOCOL]);
// what a 101's picked subprotocol agreed: {notices, unstable}
export const agreed = (protocol) => ({ notices: protocol === NOTICE_SUBPROTOCOL || protocol === UNSTABLE_SUBPROTOCOL,
  unstable: protocol === UNSTABLE_SUBPROTOCOL });

// an OG notice (one TEXT message: a small JSON object with "og") -> the object, or null (not one: ignored)
export function readNotice(text) {
  try {
    const o = JSON.parse(text);
    return o && typeof o === "object" && !Array.isArray(o) && typeof o.og === "string" ? o : null;
  } catch { return null; }
}
export const PING_EVERY_MS = 1000;
const STEP_TIMEOUT_MS = 30000;
// Nothing at all heard this long (the server answers our keep-alive every second): the link is dead even if the
// socket never said so (a Tunnel or an edge that went silent). Checked by the keep-alive's own timer, a Worker's, which
// a hidden tab does not slow down; a frozen tab finds it at once when it thaws.
export const SILENT_MS = 15000;
// The closes a reconnect may mend: the link was cut or a proxy went away (1006 no close frame, 1001 going away, 1005 no
// code, 1011-1014 a server or gateway error). 1000 is the server's own end (a kick, a takeover, a refusal) and
// 1008/1003/4xxx are refusals: trying again would not help.
export const RETRY_CODES = new Set([1001, 1005, 1006, 1011, 1012, 1013, 1014]);
export const retryable = (code) => RETRY_CODES.has(code);

// A timer that keeps ticking in a hidden tab: a Worker's interval (a page's own timers slow to once a minute there,
// and the server drops a connection after 30 s of silence). Falls back to setInterval (node, no Worker).
export function ticker(ms, fn) {
  if (typeof Worker !== "undefined" && typeof Blob !== "undefined" && typeof URL !== "undefined" && URL.createObjectURL) {
    try {
      const src = `setInterval(() => postMessage(0), ${ms | 0});`;
      const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
      const w = new Worker(url);
      w.onmessage = fn;
      return () => { w.terminate(); URL.revokeObjectURL(url); };
    } catch { /* (a page that forbids blob workers: the plain timer) */ }
  }
  const t = setInterval(fn, ms);
  return () => clearInterval(t);
}

export class Connection {
  // {url, publicKey (CryptoKey from crypto.importServerKey), onRecord(tag, body), onClose(why), onFrame(dir, plain),
  //  log(text), WebSocketImpl, secret (tests), now (tests)} -> a handshaken Connection
  static async open(opts) {
    const c = new Connection(opts);
    await c._open();
    return c;
  }

  constructor({ url, publicKey, onRecord = () => {}, onClose = () => {}, onFrame = null, log = () => {},
    WebSocketImpl = globalThis.WebSocket, secret = null, now = null, notice = false, onNotice = () => {} }) {
    Object.assign(this, { url, publicKey, onRecord, onClose, onFrame, log, WebSocketImpl, notice, onNotice });
    this.notices = false;       // the server agreed to notices (its 101 picked NOTICE_SUBPROTOCOL or UNSTABLE_SUBPROTOCOL)
    this.unstable = false;      // ... and to the unstable ones (UNSTABLE_SUBPROTOCOL)
    this._secret = secret;
    this._now = now;
    this.reader = new FrameReader();
    this.closed = false;
    this.why = null;
    this.key = this.iv = null;
    this.rx = Promise.resolve();
    this.tx = Promise.resolve();
    this.sentFrames = this.readFrames = 0;
    this.rtt = null;            // the last keep-alive's round trip, ms
    this._pingsOut = [];
    this._wait = null;          // the handshake's waiter: {n, resolve}
    this._stopTicker = null;
    this.closeCode = null;      // the WebSocket's close code, when it closed
    this.retry = false;         // the ending was a cut link (a reconnect may mend it), not the server's own end
    this.lastHeard = performance.now();   // the last message from the server (anything)
  }

  // the socket's bytes not sent yet
  get buffered() { try { return !this.closed && this.ws ? this.ws.bufferedAmount || 0 : 0; } catch { return 0; } }
  // how long the oldest byte still unsent has waited, ms (0: everything sent). net/unstable.js: a slow uplink. (Not "some
  // bytes unsent": a step goes out nearly every frame while walking, and the bytes of this frame's step are always still
  // unsent when the frame looks, which on a screen drawing 50 frames a second or fewer, or in a browser that counts the
  // bytes out late, read as a link that never drains.)
  unsentMs(now = performance.now()) {
    const left = this.buffered, log = this._outLog;
    if (!left || !log) { if (log) log.length = 0; return 0; }
    const out = this._outBytes - left;   // (every byte up to here has left)
    while (log.length && log[0][1] <= out) log.shift();
    return log.length ? Math.max(0, now - log[0][0]) : 0;
  }

  // nothing heard for `ms` (a link to check: the tab came back into view)
  stale(ms = SILENT_MS) { return !this.closed && performance.now() - this.lastHeard > ms; }

  _open() {
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new this.WebSocketImpl(versionedUrl(this.url), subprotocols(this.notice)); }
      catch (e) { reject(e); return; }
      ws.binaryType = "arraybuffer";
      this.ws = ws;
      let opened = false;
      ws.onopen = () => {
        opened = true;
        ({ notices: this.notices, unstable: this.unstable } = agreed(ws.protocol));
        if (this.notice) this.log(`notices ${this.notices ? "agreed" : "not agreed"}${this.unstable ? ", unstable too" : ""} (the server picked ${ws.protocol || "nothing"})`);
        this._handshake().then(resolve, (e) => { this._finish(`handshake: ${e.message}`); reject(e); });
      };
      ws.onmessage = (ev) => {
        this.lastHeard = performance.now();
        if (typeof ev.data === "string") {   // an OG notice (only on a link that agreed to them; any other: ignored)
          const n = this.notices ? readNotice(ev.data) : null;
          if (n) this.onNotice(n);
          else this.log(`a text message ignored (${ev.data.length} chars)`);
          return;
        }
        this.reader.push(new Uint8Array(ev.data));
        if (this._wait) this._feedHandshake();
        else if (this.key) this._readFrames();
      };
      ws.onerror = () => { if (!opened) reject(new Error(`cannot reach ${this.url}`)); };
      ws.onclose = (ev) => {
        const why = `the server closed the connection (${ev.code}${ev.reason ? " " + ev.reason : ""})`;
        this.closeCode = ev.code;
        if (!opened) reject(new Error(`cannot reach ${this.url}: ${why}`));
        if (this._wait) this._wait.reject(new Error(why));
        this._finish(why, retryable(ev.code));
      };
    });
  }

  // ---- the handshake (the server's steps 1-5) ----------------------------------------------------------------------
  _bytes(n) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this._wait = null; reject(new Error(`no ${n}-byte answer in ${STEP_TIMEOUT_MS / 1000} s`)); }, STEP_TIMEOUT_MS);
      this._wait = { n, resolve: (b) => { clearTimeout(t); resolve(b); }, reject: (e) => { clearTimeout(t); reject(e); } };
      this._feedHandshake();
    });
  }
  _feedHandshake() {
    const w = this._wait;
    const b = w && this.reader.take(w.n);
    if (b) { this._wait = null; w.resolve(b); }
  }

  async _handshake() {
    if (!this.publicKey) throw new Error("no server public key (the runtime config's rsaModulus)");
    this.ws.send(C.OPENING);
    const challenge = await this._bytes(C.CHALLENGE_LEN);
    const secret = this._secret || C.randomSecret();
    this.ws.send(await C.rsaBlock(this.publicKey, challenge, secret, this._now ? this._now() : undefined));
    const reply = await this._bytes(9);
    if (reply[0]) throw new Error(`the server's handshake error code ${reply[0]}`);
    const { key, iv } = await C.derive(secret);
    this.key = key; this.iv = iv;
    this._readFrames();   // (frames that came with the reply)
    this._stopTicker = ticker(PING_EVERY_MS, () => this._ping());
  }

  // ---- reading -----------------------------------------------------------------------------------------------------
  _readFrames() {
    for (let p = this.reader.nextFrame(); p; p = this.reader.nextFrame()) {
      const payload = p;
      this.rx = this.rx.then(async () => {
        if (this.closed) return;
        let plain;
        try { plain = await C.decrypt(this.key, this.iv, payload); }
        catch (e) { this._finish(`a frame did not decrypt: ${e.message}`); return; }
        this.readFrames++;
        if (seqOf(plain) === SEQ_PING) {
          const sent = this._pingsOut.shift();
          if (sent != null) this.rtt = performance.now() - sent;
          return;
        }
        if (this.onFrame) this.onFrame("in", plain);
        for (const [tag, body] of iterRecords(plain)) {
          try { this.onRecord(tag, body); }
          catch (e) { this.log(`!! record ${tag}: ${e.message}`); }
        }
      });
    }
  }

  // ---- sending -----------------------------------------------------------------------------------------------------
  // records: [[tag, body], ...] -> one frame (several when big), in order after every frame sent before
  send(records) {
    if (this.closed || !this.key) return false;
    for (const batch of recordBatches(records)) {
      const plain = buildRecordsPlaintext(batch);
      if (this.onFrame) this.onFrame("out", plain);
      this._sendPlain(plain);
    }
    return true;
  }
  _sendPlain(plain) {
    this.tx = this.tx.then(async () => {
      if (this.closed) return;
      const ct = await C.encrypt(this.key, this.iv, plain);
      if (this.closed || this.ws.readyState !== 1) return;
      const frame = wireFrame(ct);
      this.ws.send(frame);
      this.sentFrames++;
      // (when each frame went, and the bytes sent up to its end: unsentMs)
      this._outBytes = (this._outBytes || 0) + (frame.byteLength ?? frame.length ?? 0);
      (this._outLog ||= []).push([performance.now(), this._outBytes]);
      if (this._outLog.length > 4000) this._outLog.splice(0, 2000);
    }).catch((e) => this._finish(`send: ${e.message}`));
  }
  // A frame made ahead (the same bytes whenever it is sent: every frame starts from the same IV), for a moment with no
  // time to wait for the cipher: the page going away. -> the wire frame
  async ready(records) {
    return wireFrame(await C.encrypt(this.key, this.iv, buildRecordsPlaintext(records)));
  }
  sendReady(frame) {
    if (this.closed || !this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(frame);
    return true;
  }
  _ping() {
    if (this.closed) return;
    if (this.stale()) { this._finish(`nothing heard for ${Math.round((performance.now() - this.lastHeard) / 1000)} s`, true); return; }
    this._pingsOut.push(performance.now());
    if (this._pingsOut.length > 20) this._pingsOut.shift();
    this._sendPlain(PING);
  }

  // ---- the end -----------------------------------------------------------------------------------------------------
  // retry: a cut link (the session may come back with a reconnect), not an end the server or the page chose
  _finish(why, retry = false) {
    if (this.closed) return;
    this.closed = true;
    this.why = why;
    this.retry = retry;
    if (this._stopTicker) this._stopTicker();
    try { if (this.ws && this.ws.readyState < 2) this.ws.close(1000); } catch { /* closing anyway */ }
    this.onClose(why);
  }
  close() { this._finish("closed"); }
  // a link the page itself found dead (silent while the tab was hidden): ended as a cut, so the session comes back
  drop(why) { this._finish(why, true); }
}

