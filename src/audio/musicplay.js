// The music and ambience played (audio/music.js decides what): a song streams from its file through an <audio> element
// (it plays while it downloads), its fade and the night's pitch applied; the ambience and noise loops are looped (a short
// one decoded, a long one streamed). Nothing downloads while its bar is at 0 (a phone's music is off at first).
const musicUrl = (base, file) => new URL(`music/${file}.m4a`, base).href;

// One song at a time. bus: the Music Volume's gain node. follow(want, tracks) each tick.
export class SongDeck {
  constructor(ctx, base, bus, { Audio = globalThis.Audio, loop = false } = {}) {
    Object.assign(this, { ctx, base, bus, Audio, loop });
    this.cur = null;              // {track, el, gain, failed}
    this.stats = { started: [], errors: [] };
  }
  // want: {track, at, volume, rate} or null; tracks: the music block's; on: the music bar above 0
  follow(want, tracks, on = true) {
    if (!want || !on || (this.cur && this.cur.track !== want.track)) this.drop();
    if (!want || !on) return;
    if (!this.cur) this.open(want, tracks[want.track]);
    const c = this.cur;
    if (!c) return;
    c.gain.gain.value = want.volume;
    if (c.el && c.el.playbackRate !== want.rate) c.el.playbackRate = want.rate;
  }
  open(want, row) {
    if (!row || !this.Audio) return;
    const el = new this.Audio();
    el.crossOrigin = "anonymous";
    el.preload = "auto";
    el.loop = this.loop;
    el.preservesPitch = false; el.mozPreservesPitch = false; el.webkitPreservesPitch = false;   // (the pitch goes with the speed)
    el.src = musicUrl(this.base, row[0]);
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    let node = null;
    try { node = this.ctx.createMediaElementSource(el); node.connect(gain); } catch (e) { this.stats.errors.push(e.message); }
    gain.connect(this.bus);
    const c = { track: want.track, el, gain, node, failed: false, ready: false };
    el.addEventListener("error", () => { c.failed = true; this.stats.errors.push(`${row[0]}: ${el.error?.code ?? "error"}`); });
    el.addEventListener("playing", () => { c.ready = true; }, { once: true });
    if (want.at > 0.5) el.addEventListener("loadedmetadata", () => { try { el.currentTime = want.at; } catch { /* */ } }, { once: true });
    // (a browser holding audio until a gesture refuses play(): held, not an error; resume() starts it)
    el.play?.()?.catch?.((e) => { if (e?.name !== "NotAllowedError") this.stats.errors.push(e.message); });
    this.stats.started.push(want.track);
    this.cur = c;
  }
  drop() {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    try { c.el.pause(); c.el.removeAttribute("src"); c.el.load?.(); } catch { /* */ }
    try { c.node?.disconnect(); c.gain.disconnect(); } catch { /* */ }
  }
  // after the first gesture: a song the browser held back starts
  resume() { const c = this.cur; if (c && c.el.paused && !c.el.ended && !c.failed) c.el.play?.()?.catch?.(() => {}); }
  // the song's end and place, as the element tells them (null: no element playing it yet)
  get ended() { const c = this.cur; return !c ? null : c.failed ? true : c.ready ? c.el.ended : null; }
  get time() { const c = this.cur; return c && c.ready && !c.failed ? c.el.currentTime : null; }
}

// The loops. A short one (under DECODE_UNDER s) is decoded and looped seamlessly, its buffer let go when it stops; a
// long one (one to three minutes: decoded, a few would hold hundreds of MB on a phone) streams through a looping <audio>
// element. apply() the mixer's changes. bus: the Audio Volume's gain node.
export const DECODE_UNDER = 45;
export class LoopDeck {
  constructor(ctx, base, bus, { Audio = globalThis.Audio, fetch: fetchImpl = (...a) => globalThis.fetch(...a) } = {}) {
    Object.assign(this, { ctx, base, bus, Audio, fetchImpl });
    this.live = new Map();        // track -> {gain, el | src, node, held, failed}
    this.stats = { started: 0, errors: [] };
  }
  apply(changes, tracks, on = true) {
    for (const ch of changes) {
      let l = this.live.get(ch.track);
      if (ch.stop || !on) { if (l) this.end(ch.track); continue; }
      if (!l && (ch.play || ch.volume > 0)) {
        const row = tracks[ch.track];
        if (!row) continue;
        l = row[1] < DECODE_UNDER ? this.openBuffer(ch.track, row) : this.Audio ? this.open(ch.track, row) : null;
      }
      if (l) l.gain.gain.value = ch.volume;
    }
  }
  gainNode() {
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.bus);
    return gain;
  }
  openBuffer(track, row) {
    const l = { gain: this.gainNode(), src: null, held: false, failed: false };
    this.live.set(track, l);
    this.stats.started++;
    this.fetchImpl(musicUrl(this.base, row[0])).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
      .then((ab) => this.ctx.decodeAudioData(ab))
      .then((buf) => {
        if (this.live.get(track) !== l) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        src.connect(l.gain); src.start();
        l.src = src;
      }, (e) => { l.failed = true; this.stats.errors.push(`${row[0]}: ${e.message}`); });
    return l;
  }
  open(track, row) {
    const el = new this.Audio();
    el.crossOrigin = "anonymous";
    el.preload = "auto";
    el.loop = true;
    el.src = musicUrl(this.base, row[0]);
    const gain = this.gainNode();
    let node = null;
    try { node = this.ctx.createMediaElementSource(el); node.connect(gain); } catch (e) { this.stats.errors.push(e.message); }
    const l = { el, gain, node, held: false, failed: false };
    el.addEventListener("error", () => { l.failed = true; this.stats.errors.push(`${row[0]}: ${el.error?.code ?? "error"}`); });
    this.play(l);
    this.live.set(track, l);
    this.stats.started++;
    return l;
  }
  play(l) {
    l.held = false;
    el_play(l.el, (e) => { if (e?.name === "NotAllowedError") l.held = true; else this.stats.errors.push(e.message); });
  }
  // a loop sounding now (a streamed one playing, a decoded one started)
  playing(l) { return !l.failed && (l.el ? !l.el.paused : !!l.src); }
  // after the first gesture: the streamed loops the browser held back start (a decoded one waits for the audio itself)
  resume() { for (const l of this.live.values()) if (l.el && (l.held || (l.el.paused && !l.failed))) this.play(l); }
  end(track) {
    const l = this.live.get(track);
    if (!l) return;
    this.live.delete(track);
    if (l.el) { try { l.el.pause(); l.el.removeAttribute("src"); l.el.load?.(); } catch { /* */ } }
    try { l.src?.stop(); l.src?.disconnect(); } catch { /* */ }
    try { l.node?.disconnect(); l.gain.disconnect(); } catch { /* */ }
  }
  stopAll() { for (const t of [...this.live.keys()]) this.end(t); }
}

const el_play = (el, onError) => { try { el.play?.()?.catch?.(onError); } catch (e) { onError(e); } };
