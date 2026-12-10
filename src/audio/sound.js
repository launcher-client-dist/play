// The game's sound effects as the desktop plays them: its sound table (the assets site's latest.json "sound": every
// sound's clips, volume and pitch changes, chance), its rules (below), Web Audio to play them. The clips download the
// first time each one plays (a small manifest up front, nothing else), kept in the browser's cache like the look files.
//
// The desktop's rules, as the page follows them:
// - a sound picks one of its clips at random;
// - volume: clamp01(1 + the sound's volume change) x the caller's volume; a sound at a place is also scaled by the
//   distance curve (the manifest's "curve": full at 0, about 4% at 12.4 cells, silent at 20) and not played at all past
//   20 cells from the player; there is no left / right panning (the desktop plays every effect centred);
// - pitch (also the speed): a random 0.95 .. 1.05 plus the sound's pitch change, times the caller's pitch; a sound
//   that skips the random pitch plays at 1 + its pitch change (a sound at a place: the caller's pitch x the change + 1);
// - the same sound again near itself (within 7.5 cells, while an earlier copy is in its first quarter): every copy of
//   it already playing is turned down to its volume / (1 + the number of such copies), the new one at full;
// - a far sound (a yell heard from afar): centred, the caller's volume, its pitch 0.1 lower;
// - the effects' bar (Audio Volume, 0..100, default 50) is a gain of (v/100 - 0.5) x 25 dB, silent at 1 or less;
// - at most 32 sounds at once (the desktop's audio voices): past that the quietest one gives way.
// No DOM here beyond what is passed in (the page: an AudioContext; the tests: stand-ins).

export const MAX_DIST = 20, STACK_DIST = 7.5, STACK_PART = 0.25, VOICES = 32;
export const DEFAULT_VOLUME = 50;           // the desktop's Audio Volume at first (0.5 of its bar)
export const DEFAULT_MUSIC = 30;            // its Music Volume at first (0.3)
export const LATE_MS = 1000;                // a clip that took longer than this to arrive the first time is not played late

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// the bar (0..100) as a gain: the desktop's mixer level (v - 0.5) x 25 dB, off at 0.01 of the bar or less
export function barGain(bar) {
  const v = bar / 100;
  if (!(v > 0.01)) return 0;
  return Math.pow(10, ((v - 0.5) * 25) / 20);
}

// the distance curve: cubic Hermite between keys [time, value, inSlope, outSlope], held at its ends
export function curveAt(keys, t) {
  if (!keys || !keys.length) return 1;
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  let i = 0;
  while (t > keys[i + 1][0]) i++;
  const [t0, v0, , o0] = keys[i], [t1, v1, i1] = keys[i + 1];
  const dt = t1 - t0, s = (t - t0) / dt, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * o0 * dt + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * i1 * dt;
}

export const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// the sound table row: [files, volumeModifier, pitchModifier, skipRandomPitch, chance] -> an object
export function soundOf(manifest, id) {
  const r = manifest?.sounds?.[id];
  return r ? { id: +id, files: r[0], vol: r[1], pitch: r[2], fixedPitch: !!r[3], chance: r[4] } : null;
}

// one play's volume and pitch. o: {pos (a place; none: centred), listener, volume, pitch, far, underground, random}
// -> {volume, pitch} or null (too far)
export function voiceParams(manifest, s, o = {}) {
  const rnd = o.random || Math.random;
  const vol = o.volume ?? 1, pit = o.pitch ?? 1;
  const base = clamp01(1 + s.vol);
  if (o.far) {
    const p = pit - 0.1;
    return { volume: base * vol, pitch: s.fixedPitch ? (s.pitch + 1) * p : (0.95 + rnd() * 0.1 + s.pitch) * p };
  }
  if (o.pos && o.listener) {
    const d = dist3(o.pos, o.listener);
    if (d > MAX_DIST) return null;
    const v = vol - (o.underground ? 0.1 : 0);
    const pitch = s.fixedPitch ? pit * s.pitch + 1 : (0.95 + rnd() * 0.1 + s.pitch) * pit;
    return { volume: base * v * clamp01(curveAt(manifest.curve, d)), pitch, dist: d };
  }
  const v = vol - (o.underground ? 0.1 : 0);
  return { volume: base * v, pitch: s.fixedPitch ? (s.pitch + 1) * pit : (0.95 + rnd() * 0.1 + s.pitch) * pit };
}

// the duck: how many copies of this sound near pos are still in their first quarter (+1 for the new one)
export function stackCount(playing, id, pos, now) {
  let n = 1;
  for (const v of playing) {
    if (v.id !== id || !v.pos || !pos) continue;
    if ((now - v.start) / 1000 < v.length * STACK_PART && dist3(v.pos, pos) < STACK_DIST) n++;
  }
  return n;
}

// The clips: fetched and decoded the first time each one is asked for, one fetch per file, kept in the Cache API.
export class ClipCache {
  constructor(base, { fetchImpl = (...a) => globalThis.fetch(...a), caches = globalThis.caches, decode, cacheName = "og-assets", fxBase } = {}) {
    this.base = base;              // the sound folder's URL (".../v18/sound/")
    this.fxBase = fxBase || new URL("fx/", base).href;   // where a bare clip name is (the table's "fx": an earlier version's folder)
    this.fetch = fetchImpl;
    this.caches = caches;
    this.cacheName = cacheName;
    this.decode = decode;          // (ArrayBuffer) -> Promise<buffer>
    this.buffers = new Map();      // file -> Promise<buffer>
    this.stats = { fetched: 0, cached: 0, errors: [] };
  }
  // a bare name is in the effects' folder; a name with a folder ("fx/<hash>") is next to the table
  url(file) { return new URL(`${file}.m4a`, file.includes("/") ? this.base : this.fxBase).href; }
  get(file) {
    let p = this.buffers.get(file);
    if (!p) {
      p = this.load(file).catch((e) => { this.stats.errors.push(`${file}: ${e.message}`); this.buffers.delete(file); throw e; });
      this.buffers.set(file, p);
    }
    return p;
  }
  async load(file) {
    const url = this.url(file);
    let cache = null, res = null;
    try { cache = this.caches ? await this.caches.open(this.cacheName) : null; } catch { cache = null; }
    if (cache) { try { res = await cache.match(url); } catch { res = null; } }
    if (res) this.stats.cached++;
    else {
      res = await this.fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.stats.fetched++;
      if (cache) { try { await cache.put(url, res.clone()); } catch { /* (a full or blocked cache: played anyway) */ } }
    }
    return this.decode(await res.arrayBuffer());
  }
}

// The player. ctx: an AudioContext (or a stand-in); manifest: the sound table; clips: a ClipCache;
// hooks: {listener(): the player's {x, y, z} or null, underground(): bool, volume(): the Audio Volume bar 0..100}
export class SoundPlayer {
  constructor(ctx, manifest, clips, hooks = {}) {
    Object.assign(this, { ctx, manifest, clips, hooks });
    this.random = hooks.random || Math.random;
    this.now = hooks.now || (() => performance.now());
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.playing = [];             // {id, pos, start, length, finalVolume, gain, src}
    this.log = { requested: [], played: [], skipped: [] };   // (the page's test hook reads these)
    this.setVolume(hooks.volume ? hooks.volume() : DEFAULT_VOLUME);
  }
  setVolume(bar) { this.master.gain.value = barGain(bar); }
  get running() { return this.ctx.state === "running"; }
  // the browser holds audio until a gesture: called from the first click / key / touch
  // (a resume still waiting when the audio closes is refused: nothing to do)
  unlock() { if (this.ctx.state !== "running") return Promise.resolve(this.ctx.resume?.()).catch(() => {}); }

  // play sound `id`. o: {pos, volume, pitch, far}
  play(id, o = {}) {
    const s = soundOf(this.manifest, id);
    if (!s) return false;
    const t0 = this.now();
    this.log.requested.push(s.id);
    const listener = this.hooks.listener ? this.hooks.listener() : null;
    const p = voiceParams(this.manifest, s, { ...o, listener, underground: this.hooks.underground?.(), random: this.random });
    if (!p) { this.log.skipped.push([s.id, "far"]); return false; }
    if (!this.running) { this.log.skipped.push([s.id, "locked"]); return false; }
    const file = s.files[Math.floor(this.random() * s.files.length) % s.files.length];
    this.clips.get(file).then((buf) => {
      if (this.now() - t0 > LATE_MS) { this.log.skipped.push([s.id, "late"]); return; }
      this.start(s.id, buf, p, o.pos || null);
    }, () => this.log.skipped.push([s.id, "error"]));
    return true;
  }

  start(id, buf, p, pos) {
    const now = this.now();
    this.playing = this.playing.filter((v) => !v.ended);
    if (pos) {
      const n = stackCount(this.playing, id, pos, now);
      if (n > 0) for (const v of this.playing) if (v.id === id && v.pos) v.gain.gain.value = v.finalVolume / n;
    }
    if (this.playing.length >= VOICES) {
      let q = null;
      for (const v of this.playing) if (!q || v.gain.gain.value < q.gain.gain.value) q = v;
      if (q && q.gain.gain.value <= p.volume) { try { q.src.stop(); } catch { /* */ } q.ended = true; this.playing = this.playing.filter((v) => v !== q); }
      else { this.log.skipped.push([id, "voices"]); return; }
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = p.pitch;
    const g = this.ctx.createGain();
    g.gain.value = p.volume;
    src.connect(g);
    g.connect(this.master);
    const v = { id, pos, start: now, length: buf.duration / Math.max(0.01, p.pitch), finalVolume: p.volume, gain: g, src, ended: false };
    src.onended = () => { v.ended = true; };
    src.start();
    this.playing.push(v);
    this.log.played.push(id);
  }
}

// the sound table of the assets site (latest.json "sound"), with "base" (its folder's URL), "fxBase" (where its bare
// clip names are) and "musicBase" (where its songs are), or null (an older site)
export async function loadSoundTable(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json()).sound;
  if (!path) return null;
  const url = new URL(path, root);
  const r = await fetchImpl(url.href);
  if (!r.ok) return null;
  const doc = await r.json();
  if (!doc || doc.format !== 1 || !doc.sounds) return null;
  doc.base = new URL("./", url).href;
  doc.fxBase = new URL(doc.fx || "fx/", doc.base).href;
  doc.musicBase = new URL(doc.musicBase || "./", doc.base).href;   // (the songs' folder: an earlier version's when the table says so)
  return doc;
}
