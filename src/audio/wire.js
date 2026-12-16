// The sound effects wired into the page: the sound table from the assets site, an AudioContext opened on the first
// click, key or touch (browsers hold audio until then), every server record turned into its sounds
// (audio/triggers.js), the Audio Volume bar. window.__og_sound is its state for the tests and the console.
import { SoundPlayer, ClipCache, loadSoundTable, DEFAULT_VOLUME, soundOf } from "./sound.js";
import { SoundTriggers } from "./triggers.js";
import { wireMusic, loginMusic } from "./musicwire.js";
import { Sight, eyeOf } from "./hearing.js";

// world: world/state.js's World; options: world/options.js's Options;
// o: {assetsBase, listener(): the player's {x, y, z}, muted(id): a muted speaker, phone (a phone: the music off at
// first), AudioContext (a stand-in for tests)}. The music and ambience (audio/musicwire.js) come with the table when it has
// them; attach(hooks) gives them the player's state once the map is in.
export function wireSound(world, options, o = {}) {
  const st = { table: null, player: null, triggers: null, queued: [], error: null, unlocked: false };
  const base = new URL(o.assetsBase || "https://assets.opengea.tech/", globalThis.location?.href).href;
  const AC = o.AudioContext || globalThis.AudioContext || globalThis.webkitAudioContext;
  const volume = () => options.get("soundVolume") ?? DEFAULT_VOLUME;

  st.ready = loadSoundTable(base).then((table) => {
    st.table = table;
    if (!table || !AC) return;
    const ctx = new AC();
    const clips = new ClipCache(table.base, { decode: (ab) => ctx.decodeAudioData(ab), fxBase: table.fxBase });
    st.clips = clips;
    st.player = new SoundPlayer(ctx, table, clips, { listener: o.listener, volume, underground: () => !!st.underground });
    st.triggers = new SoundTriggers(world, table, { lidAt: (p) => o.lidAt?.(p) || null });
    st.triggers.sight = st.sight || null;
    if (table.music) { st.music = wireMusic(st, world, options, { phone: o.phone }); if (st.hooks) st.music.attach(st.hooks); }
    for (const r of st.queued.splice(0)) onRecord(r);   // (the records that came before the table: their state only)
  }).catch((e) => { st.error = e.message; console.warn("sound:", e.message); });

  function playAll(list) {
    for (const p of list) {
      const go = () => st.player.play(p.id, p);
      if (p.delay) setTimeout(go, p.delay * 1000); else go();
    }
  }
  function onRecord(rec) {
    if (st.closed) return;
    if (!st.triggers) { if (st.queued.length < 2000) st.queued.push({ ...rec, late: true }); return; }
    if (rec.type === "CreatureSpeak" && !rec.channel && o.muted?.(rec.speakerId)) return;
    const list = st.triggers.plays(rec);
    if (!rec.late) playAll(list);
  }
  const offWorld = world.on(onRecord);

  // the first gesture opens the audio
  const unlock = () => {
    if (st.closed) return;
    st.unlocked = true;
    st.player?.unlock();
    st.music?.unlock();
    if (!st.player) st.ready.then(() => { st.player?.unlock(); st.music?.unlock(); });
  };
  const GESTURES = ["pointerdown", "keydown", "touchend"];
  for (const ev of GESTURES) globalThis.addEventListener?.(ev, unlock, { capture: true, passive: true });

  // the Audio Volume bar: its level, and its own sound at the new level (as the desktop's bar plays it)
  options.on((k, v) => {
    if (k !== "soundVolume" || !st.player || st.closed) return;
    st.player.setVolume(v);
    if (st.table.ui?.volume != null) st.player.play(st.table.ui.volume);
  });
  st.play = (id, p = {}) => (st.closed ? false : st.player?.play(id, p));
  // these sounds' clips fetched and decoded ahead (a screen that plays them on its first use has them at once)
  st.preload = (ids) => st.ready.then(() => { if (!st.table || !st.clips) return; for (const id of ids) for (const f of soundOf(st.table, id)?.files || []) st.clips.get(f).catch(() => {}); });
  // the player's state for the music and the ambience, and the map for what the player can see (audio/hearing.js):
  // {me(), pz(p), covered(p), hour(), cellAt(x, z), viewState() (the view's S: the camera)}
  st.attach = (hooks) => {
    st.hooks = hooks;
    st.music?.attach(hooks);
    if (hooks.cellAt) st.sight = new Sight({ cellAt: hooks.cellAt, me: hooks.me, eye: () => eyeOf(hooks.viewState?.()), target: () => world.target });
    if (st.triggers) st.triggers.sight = st.sight || null;
  };
  // done with this session's sound (another try at entering wires a new one): no listeners, the audio closed
  st.close = () => {
    st.closed = true;
    offWorld?.();
    st.music?.close();
    for (const ev of GESTURES) globalThis.removeEventListener?.(ev, unlock, { capture: true });
    st.ready.then(() => { st.music?.close(); return st.player?.ctx?.close?.(); }).catch(() => {});   // (an audio already closed: nothing to do)
  };
  return st;
}

// The login screen's song (the table's music block's "login"), until close(). o: {assetsBase, phone}
export function wireLoginMusic(options, o = {}) {
  const lm = { closed: false, song: null };
  const base = new URL(o.assetsBase || "https://assets.opengea.tech/", globalThis.location?.href).href;
  lm.ready = loadSoundTable(base).then((table) => {
    if (!lm.closed && table?.music) lm.song = loginMusic(table, options, { phone: o.phone });
  }).catch((e) => console.warn("login music:", e.message));
  lm.close = () => { lm.closed = true; lm.song?.close(); };
  return lm;
}
