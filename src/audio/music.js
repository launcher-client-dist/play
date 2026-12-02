// The game's music and ambience as the desktop plays them: the region's song now and then, the region's ambience loops,
// the noises of the fires, torches, lamps, waterfalls and lava near the player, and the login song. Their files and
// numbers are the sound table's "music" block (the assets site's latest.json "sound"); nothing downloads before it plays,
// and a song plays while it downloads.
//
// The desktop's rules, as the page follows them:
// - songs: a clock counts up to the interval (180 s; at 0.75 speed in a battle) and then plays the song of the player's
//   region: its surface song, or its underground song under a roof or the chunk's light cut, each with an alternate
//   picked half the time. A song fades in to 0.2 over about 3.3 s and plays once; when it ends the clock starts again from
//   0. Moving to a region with another song, or between the surface and underground, fades the song out over 5 s and the
//   next one comes 10 s later. A song stopped before its half resumes there the next time it plays.
// - in a protection zone the clock waits (a song already playing goes on); after half the interval there the
//   protection-zone stinger plays once, and the song comes once the player leaves.
// - entering a battle: the battle stinger, 26% of the time. Both stingers play at the Music Volume's level with a pitch of
//   0.9 at night (before 05:00, from 21:00) and 1 by day.
// - the music's pitch (and speed) is 0.9 from 22:00 to 04:00, 1 otherwise, sliding there at 10 a second.
// - ambience: each chunk within 1.5 chunks (the player's and its eight neighbours) adds 0.015 to each ambience its region
//   names (day, night, underground: a region naming the same loop twice adds it twice). On the surface only the day or
//   night loops play (by the hour, as the music's night), underground only the underground ones.
// - noises: each source within its radius, on the player's side of its chunk's light cut, adds its volume / its distance
//   (held to 1..99); the sum is divided by 1 + 0.1 for each source past the first. A torch's noise only while it burns
//   (from 19:00 to 04:59, under a roof: as its flame). Every loop's volume slides to its target at 10 a second; it stops at 0.005 or less.
// - death: the song and every loop fade out over a second; the song's clock starts again.
// - the Music Volume bar (0..100, 30 at first, 0 on a phone) is a gain of (v/100 - 0.5) x 25 dB, silent at 1 or less;
//   the ambience and the noises go with the Audio Volume bar.
// The rules below are pure (no audio): the decks at the end play what they decide.

const clampS = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const slide = (from, to, dt, speed) => from + (to - from) * clampS(dt * speed);

// the hour's whole part (the desktop's clock hour)
const H = (hour) => Math.floor(hour);
export function isNight(hour, night) { const h = H(hour); return h >= night.from || h < night.to; }
export function stingerPitch(hour, s) { const h = H(hour); return h < s.highTo ? (h < s.highFrom ? s.low : 1) : s.low; }
export function torchBurns(rule, hour, covered) { const h = H(hour); return h < rule.before || h > rule.after || !!covered; }   // (the flames' own rule)

// the song for a region: [main, alt] of its surface or underground pair; the alternate half the time; -1: none
export function songFor(music, region, underground, random = Math.random) {
  const row = music?.regions?.[region];
  if (!row) return -1;
  const [main, alt] = underground ? [row[2], row[3]] : [row[0], row[1]];
  return alt >= 0 && random() < 0.5 ? alt : main;
}

// the song clock and what plays: tick() each frame with the player's state; the deck follows .want
export class SongDirector {
  constructor(music, { random = Math.random } = {}) {
    this.m = music; this.S = music.song; this.random = random;
    this.timer = 0; this.pzTimer = 0; this.pzStung = false; this.inBattle = false;
    this.song = null;          // {track, region, underground, fade: 0..1 (in), out: null | {t, from, timer}}
    this.positions = new Map();   // track -> seconds where it stopped
    this.rate = 1;
    this.volume = 0;
  }
  // env: {region, underground, pz, battle, hour, ended (the deck: the song came to its end; null: no deck playing it),
  //   time (its position, s; null: not known)}
  // -> [{type: "stinger", id, pitch}] (the deck plays these); this.want: {track, at, volume, rate} or null
  tick(dt, env) {
    const S = this.S, out = [];
    this.rate = slide(this.rate, isNight(env.hour ?? 12, this.m.night) ? this.m.night.pitch : 1, dt, this.m.night.slew);
    if (env.battle && !this.inBattle) {
      this.inBattle = true;
      if (Math.floor(this.random() * 100) < this.m.stingers.battleChance) out.push({ type: "stinger", id: this.m.stingers.battle });
    } else if (!env.battle) this.inBattle = false;
    const s = this.song;
    // where the song is: the deck's element when it plays it, else counted here (a song not heard still ends)
    if (s) s.played = env.time != null ? env.time - s.at : s.played + dt * this.rate;
    const pos = s ? s.at + s.played : null;
    const ended = env.ended ?? (s ? pos >= (this.m.tracks[s.track]?.[1] || 0) : false);
    if (s && s.out) {                                          // fading out (a change of region or floor, a death)
      s.out.t += dt * (s.out.speed ?? S.fadeOut);
      if (s.out.t > 1) { if (s.out.dead) { this.song = null; this.volume = 0; this.timer = 0; } else this.fullStop(s.out.timer, pos); }
      else this.volume = (1 - s.out.t) * s.out.from;
    } else if (s && s.fade < 1) {                              // fading in
      s.fade = Math.min(1, s.fade + dt * S.fadeIn);
      this.volume = s.fade * S.volume;
    } else if (!s) {
      const half = S.interval * S.pzHalf;
      if (env.pz && this.pzTimer <= half) { this.timer = this.pzTimer; this.pzTimer += dt; }
      else {
        if (this.pzTimer > half && !this.pzStung) { out.push({ type: "stinger", id: this.m.stingers.pz }); this.pzStung = true; }
        this.timer += dt * (env.battle ? S.battleRate : 1);
        if (this.timer >= S.interval && !env.pz) { this.pzStung = false; this.pzTimer = 0; this.start(env); }
      }
    } else if (ended) this.fullStop(0, pos);                   // played to its end: the clock from 0
    else if (env.underground !== s.underground) this.stop();
    else if (env.region !== s.region) {
      const a = this.m.regions[env.region], b = this.m.regions[s.region], k = env.underground ? 2 : 0;
      if (!a || !b || a[k] !== b[k]) this.stop(); else s.region = env.region;
    }
    for (const o of out) o.pitch = stingerPitch(env.hour ?? 12, this.m.stingers);
    return out;
  }
  start(env) {
    const t = songFor(this.m, env.region, env.underground, this.random);
    if (t < 0) return;
    const len = this.m.tracks[t]?.[1] || 0, was = this.positions.get(t);
    this.song = { track: t, region: env.region, underground: env.underground, fade: 0, out: null, played: 0,
      at: was != null && was < len * this.S.resumeBefore ? was : 0 };
    this.volume = 0;
  }
  stop() { if (this.song && !this.song.out) this.song.out = { t: 0, from: this.volume, timer: this.S.interval + this.S.changeTimer }; }
  fullStop(timer, time) {
    if (this.song && time != null) this.positions.set(this.song.track, time);
    this.song = null; this.volume = 0; this.timer = timer;
  }
  // death: everything fades out over a second; the clock from 0
  died() {
    if (this.song) this.song.out = { t: 0, from: this.volume, speed: 1 / this.S.deathFade, dead: true };   // (its place is not kept)
    else this.timer = 0;
  }
  get want() { const s = this.song; return s ? { track: s.track, at: s.at + s.played, volume: this.volume, rate: this.rate } : null; }
}

// the ambience loops' targets: Map(track -> volume) for the player's chunk [a, b]
export function ambienceTargets(music, { chunk, regionAt, underground, night }) {
  const out = new Map(), A = music.ambient, R = Math.floor(A.reach);
  if (!chunk) return out;
  const count = new Map();
  for (let da = -R; da <= R; da++) for (let db = -R; db <= R; db++) {
    if (Math.hypot(da, db) >= A.reach) continue;
    const row = music.regions[regionAt(chunk[0] + da, chunk[1] + db)];
    if (!row) continue;
    for (const t of row.slice(4, 7)) if (t >= 0) count.set(t, (count.get(t) || 0) + 1);
  }
  for (const [t, n] of count) {
    const f = music.tracks[t]?.[2] || 0, cave = !!(f & 1), nightClip = !!(f & 2);
    const on = underground ? cave : !cave && nightClip === !!night;
    out.set(t, on ? A.perChunk * n : 0);
  }
  return out;
}

// the noises' targets: Map(track -> volume). places: [[kind, x, y, z]] near the player; me: {x, y, z};
// cutAt(x, z): the light cut of the chunk at that cell; burns: the torches' state now
export function noiseTargets(music, places, { me, cutAt, underground, burns }) {
  const N = music.noises, A = music.ambient, acc = new Map();
  if (!me) return acc;
  for (const [k, x, y, z] of places) {
    const kind = N.kinds[k];
    if (!kind) continue;
    const [track, add, radius, lit] = kind;
    if (lit && !burns) continue;
    const d = Math.hypot(x - me.x, y - me.y, z - me.z);
    if (d > radius) continue;
    if ((y < cutAt(x, z)) !== !!underground) continue;
    const a = acc.get(track) || { sum: 0, n: -1 };
    a.n++; a.sum += add / Math.min(A.noiseMax, Math.max(A.noiseMin, d));
    acc.set(track, a);
  }
  const out = new Map();
  for (const [t, a] of acc) out.set(t, a.sum / (a.n * A.crowd + 1));
  return out;
}

// The loops' mixer: each track's volume slides to its target at 10 a second; a track plays above 0.005 and stops at or
// under it (the next start is from its beginning). step() -> the changes for the deck: [{track, volume, play|stop}]
export class LoopMixer {
  constructor(ambient) { this.A = ambient; this.vol = new Map(); this.on = new Set(); this.from = null; }
  // fade: null, or a death's fade (1 .. 0 over its second): every loop at that part of its volume when it began
  step(dt, targets, fade = null) {
    const out = [];
    if (fade == null) this.from = null; else this.from ||= new Map(this.vol);
    const keys = new Set([...this.vol.keys(), ...targets.keys()]);
    for (const t of keys) {
      const was = this.vol.get(t) || 0;
      const v = fade != null ? (this.from.get(t) || 0) * clampS(fade) : slide(was, targets.get(t) || 0, dt, this.A.slew);
      this.vol.set(t, v);
      if (v > this.A.off && !this.on.has(t)) { this.on.add(t); out.push({ track: t, volume: v, play: true }); }
      else if (v <= this.A.off && this.on.has(t)) { this.on.delete(t); out.push({ track: t, volume: 0, stop: true }); }
      else if (this.on.has(t)) out.push({ track: t, volume: v });
    }
    return out;
  }
}

// the noises' places near a cell: the chunks of the cell and its eight neighbours (a noise reaches 12 cells at most)
export function placesNear(at, x, z) {
  if (!at) return [];
  const a = Math.floor((Math.round(x) + 8) / 16), b = Math.floor((Math.round(z) + 8) / 16), out = [];
  for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) for (const p of at[`${a + da}_${b + db}`] || []) out.push(p);
  return out;
}
