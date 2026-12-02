// The music and ambience played (audio/music.js decides what): a song streams from its file through an <audio> element
// (it plays while it downloads), its fade and the night's pitch applied; the ambience and noise loops are decoded once and
// looped. Nothing downloads while its bar is at 0 (a phone's music is off at first).
import { ClipCache } from "./sound.js";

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

// The loops: a decoded buffer each, looped; apply() the mixer's changes. bus: the Audio Volume's gain node.
export class LoopDeck {
  constructor(ctx, base, bus, { clips } = {}) {
    Object.assign(this, { ctx, bus });
    this.clips = clips || new ClipCache(base, { decode: (ab) => ctx.decodeAudioData(ab), fxBase: new URL("music/", base).href });
    this.live = new Map();        // track -> {src, gain, wanted}
  }
  apply(changes, tracks, on = true) {
    for (const ch of changes) {
      let l = this.live.get(ch.track);
      if (ch.stop || !on) { if (l) this.end(ch.track); continue; }
      if (!l && (ch.play || ch.volume > 0)) {
        const row = tracks[ch.track];
        if (!row) continue;
        const gain = this.ctx.createGain();
        gain.gain.value = ch.volume;
        gain.connect(this.bus);
        l = { gain, src: null };
        this.live.set(ch.track, l);
        this.clips.get(row[0]).then((buf) => {
          if (this.live.get(ch.track) !== l) return;
          const src = this.ctx.createBufferSource();
          src.buffer = buf; src.loop = true;
          src.connect(gain); src.start();
          l.src = src;
        }, () => {});
      }
      if (l) l.gain.gain.value = ch.volume;
    }
  }
  end(track) {
    const l = this.live.get(track);
    if (!l) return;
    this.live.delete(track);
    try { l.src?.stop(); l.src?.disconnect(); l.gain.disconnect(); } catch { /* */ }
  }
  stopAll() { for (const t of [...this.live.keys()]) this.end(t); }
}
