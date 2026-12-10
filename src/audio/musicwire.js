// The music and ambience wired into the page (audio/music.js's rules, audio/musicplay.js's decks): in the world, the
// region's songs, the ambience and the noises around the player, the stingers; on the login screen, the login song.
// The Music Volume bar drives the songs; the stingers, the ambience and the noises go through the effects (the Audio
// Volume bar). Nothing downloads while its bar is at 0.
import { barGain } from "./sound.js";
import { SongDirector, ambienceTargets, noiseTargets, LoopMixer, placesNear, torchBurns, isNight } from "./music.js";
import { SongDeck, LoopDeck } from "./musicplay.js";
import { regionAt, lightCut } from "../world/bigmap.js";
import { musicVolume } from "../world/options.js";

const TICK_MS = 50;
const chunkOf = (x) => Math.floor((Math.round(x) + 8) / 16);

// the Music Volume's gain node, kept at the bar
function musicBus(ctx, options, phone) {
  const bus = ctx.createGain();
  bus.connect(ctx.destination);
  const level = () => musicVolume(options, { phone: () => !!phone });
  bus.gain.value = barGain(level());
  const off = options.on((k) => { if (k === "musicVolume") bus.gain.value = barGain(level()); });
  return { bus, on: () => barGain(level()) > 0, level, off };
}

// In the world. sound: wireSound's state once its table is in (player, table); world: the World; hooks (attach() from
// the page once the map is in): {me() {x, y, z}, pz(p), covered(p), hour()}
export function wireMusic(sound, world, options, o = {}) {
  const music = sound.table.music, ctx = sound.player.ctx;
  const mb = musicBus(ctx, options, o.phone);
  const songs = new SongDirector(music, { random: o.random });
  const deck = new SongDeck(ctx, (sound.table.musicBase || sound.table.base), mb.bus, { Audio: o.Audio });
  const mixer = new LoopMixer(music.ambient);
  const loops = new LoopDeck(ctx, (sound.table.musicBase || sound.table.base), sound.player.master, { Audio: o.Audio, fetch: o.fetch });
  const m = { songs, deck, mixer, loops, hooks: null, env: null, noises: null, dead: null, closed: false, stingers: [] };
  const fetchImpl = o.fetch || ((...a) => globalThis.fetch(...a));
  let noisesAsked = false;
  const loadNoises = () => {
    if (noisesAsked || !music.noises?.at) return;
    noisesAsked = true;
    fetchImpl(new URL(music.noises.at, (sound.table.musicBase || sound.table.base)).href).then((r) => (r.ok ? r.json() : null))
      .then((d) => { m.noises = d; }, () => { noisesAsked = false; });
  };

  m.attach = (hooks) => { m.hooks = hooks; };
  // the player's state as the rules read it
  m.read = () => {
    const h = m.hooks, me = h?.me?.();
    if (!me) return null;
    const a = chunkOf(me.x), b = chunkOf(me.z), covered = !!h.covered?.(me);
    return { me, chunk: [a, b], region: regionAt(a, b), underground: me.y < lightCut(a, b) || covered, covered,
      pz: !!h.pz?.(me), battle: (world.battle || 0) > 0, hour: h.hour?.() ?? 12 };
  };
  let last = null;
  m.step = (dt) => {
    if (m.closed) return;
    const env = m.read();
    m.env = env;
    sound.underground = !!env?.underground;
    if (!env) return;
    // a death: the song and every loop fade out over a second
    if (world.dead && !m.dead) { m.dead = { t: 0 }; songs.died(); }
    else if (!world.dead) m.dead = null;
    if (m.dead) m.dead.t += dt;
    const on = mb.on();
    for (const s of songs.tick(dt, { ...env, ended: on ? deck.ended : null, time: on ? deck.time : null })) {
      m.stingers.push(s.id);
      const v = mb.level() / 100;
      if (on) sound.player.play(s.id, { volume: v, pitch: s.pitch });
    }
    deck.follow(songs.want, music.tracks, on);
    // the loops
    const fxOn = barGain(sound.player.hooks.volume?.() ?? 50) > 0;
    if (fxOn) loadNoises();
    const targets = ambienceTargets(music, { chunk: env.chunk, regionAt, underground: env.underground, night: isNight(env.hour, music.night) });
    if (m.noises) {
      const burns = torchBurns(music.noises.torchRule, env.hour, env.covered);
      const near = noiseTargets(music, placesNear(m.noises, env.me.x, env.me.z),
        { me: env.me, cutAt: (x, z) => lightCut(chunkOf(x), chunkOf(z)), underground: env.underground, burns });
      for (const [t, v] of near) targets.set(t, (targets.get(t) || 0) + v);
    }
    loops.apply(mixer.step(dt, targets, m.dead ? 1 - m.dead.t / music.song.deathFade : null), music.tracks, fxOn);
  };
  const timer = setInterval(() => {
    const now = performance.now(), dt = last == null ? 0 : Math.min(0.5, (now - last) / 1000);
    last = now;
    try { m.step(dt); } catch (e) { console.warn("music:", e.message); }
  }, TICK_MS);
  m.unlock = () => { deck.resume(); loops.resume(); };
  m.close = () => { m.closed = true; clearInterval(timer); deck.drop(); loops.stopAll(); mb.off(); };
  return m;
}

// The login screen's song: looped, fading in; close() when the world opens. o: {assetsBase, phone, table (a loaded
// sound table), Audio, AudioContext}
export function loginMusic(table, options, o = {}) {
  const L = table?.music?.login;
  const AC = o.AudioContext || globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!L || L.track == null || !AC) return null;
  const ctx = new AC();
  const mb = musicBus(ctx, options, o.phone);
  const deck = new SongDeck(ctx, table.musicBase || table.base, mb.bus, { Audio: o.Audio, loop: true });
  const lm = { deck, fade: 0, closed: false };
  let last = null;
  const step = () => {
    const now = performance.now(), dt = last == null ? 0 : Math.min(0.5, (now - last) / 1000);
    last = now;
    lm.fade = Math.min(1, lm.fade + dt * L.fadeIn);
    deck.follow({ track: L.track, at: 0, volume: lm.fade * L.volume, rate: 1 }, table.music.tracks, mb.on());
  };
  step();
  const timer = setInterval(step, TICK_MS);
  // (a resume still waiting when the audio closes is refused: nothing to do)
  const unlock = () => { Promise.resolve(ctx.resume?.()).catch(() => {}); deck.resume(); };
  const GESTURES = ["pointerdown", "keydown", "touchend"];
  for (const ev of GESTURES) globalThis.addEventListener?.(ev, unlock, { capture: true, passive: true });
  lm.close = () => {
    if (lm.closed) return;
    lm.closed = true;
    clearInterval(timer);
    for (const ev of GESTURES) globalThis.removeEventListener?.(ev, unlock, { capture: true });
    deck.drop(); mb.off();
    Promise.resolve(ctx.close?.()).catch(() => {});   // (an audio the browser had already closed: nothing to do)
  };
  return lm;
}
