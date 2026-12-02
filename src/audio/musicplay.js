// The music and ambience played (audio/music.js decides what): a song streams from its file through an <audio> element
// (it plays while it downloads), its fade and the night's pitch applied; the ambience and noise loops stream the same way,
// looped. Nothing downloads while its bar is at 0 (a phone's music is off at first).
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

// The loops: each streamed from its file through a looping <audio> element (a loop runs one to three minutes: decoded
// whole, a few would hold hundreds of MB on a phone); apply() the mixer's changes. bus: the Audio Volume's gain node.
export class LoopDeck {
  constructor(ctx, base, bus, { Audio = globalThis.Audio } = {}) {
    Object.assign(this, { ctx, base, bus, Audio });
    this.live = new Map();        // track -> {el, gain, node, held, failed}
    this.stats = { started: 0, errors: [] };
  }
  apply(changes, tracks, on = true) {
    for (const ch of changes) {
      let l = this.live.get(ch.track);
      if (ch.stop || !on) { if (l) this.end(ch.track); continue; }
      if (!l && (ch.play || ch.volume > 0)) {
        const row = tracks[ch.track];
        if (!row || !this.Audio) continue;
        l = this.open(ch.track, row);
      }
      if (l) l.gain.gain.value = ch.volume;
    }
  }
  open(track, row) {
    const el = new this.Audio();
    el.crossOrigin = "anonymous";
    el.preload = "auto";
    el.loop = true;
    el.src = musicUrl(this.base, row[0]);
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    let node = null;
    try { node = this.ctx.createMediaElementSource(el); node.connect(gain); } catch (e) { this.stats.errors.push(e.message); }
    gain.connect(this.bus);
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
  // after the first gesture: the loops the browser held back start
  resume() { for (const l of this.live.values()) if (l.held || (l.el.paused && !l.failed)) this.play(l); }
  end(track) {
    const l = this.live.get(track);
    if (!l) return;
    this.live.delete(track);
    try { l.el.pause(); l.el.removeAttribute("src"); l.el.load?.(); } catch { /* */ }
    try { l.node?.disconnect(); l.gain.disconnect(); } catch { /* */ }
  }
  stopAll() { for (const t of [...this.live.keys()]) this.end(t); }
}

const el_play = (el, onError) => { try { el.play?.()?.catch?.(onError); } catch (e) { onError(e); } };
