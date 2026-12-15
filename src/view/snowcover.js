// The snow lying on the map while the server's WorldEffects bit 1 is on (net/worldfxrec.js, world/state.js snowCover).
// As the desktop's: the full look's ground, roofs and props draw the game's own textures; the assets site's snow pack
// (world/assets-cache.js loadSnowCover) holds, for each texture of the full look, a twin whose texels drawn on upward
// faces open to the sky carry the Snowy Mountains' own snow (and the game's own snow versions of its stones, trees,
// barrels, crates). While the cover is on every full-look material whose texture has a twin draws the twin; off, its
// own texture again. Nothing else changes: the shading, the level cut, the light are the page's.
// Under a roof or in a cave (the view's cut: covered) the cover is held off, as the desktop's: a floor that shares its texels
// with a street never shows snow to the player on it, and caves stay as they are. The switch waits: off after COVERED_MS
// under cover, on after OPEN_MS in the open (no flicker under an eave).
export const COVERED_MS = 700, OPEN_MS = 400;
// -> a hold: step(covered, nowMs) -> true while held off (the desktop's snowcovercore.h scv_sky)
export function skyHold() {
  let seen = false, held = false, pending = false, since = 0;
  return (covered, now) => {
    covered = !!covered;
    if (!seen) { seen = true; held = covered; return held; }
    if (covered === held) { pending = false; return held; }
    if (!pending) { pending = true; since = now; }
    if (now - since >= (covered ? COVERED_MS : OPEN_MS)) { held = covered; pending = false; }
    return held;
  };
}
// -> the cover: setOn(on), addMaterial(mat, tex) for each full-look material as it is made, dropMaterial, now() for the tests.
// openPack() -> the pack ({textures, url(name)}) or null; makeTexture(url) -> a texture drawn as the full look's are (the
// view gives three's: pixel art, no mipmaps, the bytes as they are)
export function createSnowCover(openPack, makeTexture) {
  let wanted = false, held = false, on = false, pack = null, opening = null;
  const hold = skyHold();
  const mats = new Map();     // texture name -> Set of materials drawing it
  const twins = new Map();    // texture name -> the twin texture (made once), or null (none in the pack)
  let swapped = 0;
  function twin(tex) {
    let t = twins.get(tex);
    if (t === undefined) {
      const url = pack && pack.url(tex);
      t = url ? makeTexture(url) : null;
      twins.set(tex, t);
    }
    return t;
  }
  function apply(mat, tex) {
    if (!mat.map && !mat.userData.snowOwn) return;
    if (on) {
      const t = twin(tex); if (!t) return;
      if (!mat.userData.snowOwn) mat.userData.snowOwn = mat.map;
      if (mat.map !== t) { mat.map = t; swapped++; }
    } else if (mat.userData.snowOwn) {
      mat.map = mat.userData.snowOwn; delete mat.userData.snowOwn;
    }
  }
  function all() { for (const [tex, set] of mats) for (const m of set) apply(m, tex); }
  function shown() {
    const v = wanted && !held;
    if (v === on) return;
    on = v;
    if (on && !pack) {
      opening = opening || Promise.resolve(openPack ? openPack() : null).then((p) => { pack = p; if (on) all(); });
      return;
    }
    all();
  }
  return {
    // each frame: covered (a roof or a cave over the player), now in ms
    frame(covered, now) { const h = hold(covered, now); if (h !== held) { held = h; shown(); } },
    setOn(v) { wanted = !!v; shown(); },
    addMaterial(mat, tex) {
      if (!tex) return;
      let set = mats.get(tex); if (!set) mats.set(tex, (set = new Set()));
      set.add(mat);
      if (on && pack) apply(mat, tex);
    },
    dropMaterial(mat, tex) { mats.get(tex)?.delete(mat); },
    now: () => ({ on, wanted, held, pack: !!pack, twins: pack ? Object.keys(pack.textures).length : 0, materials: [...mats.values()].reduce((n, s) => n + s.size, 0), swapped }),
  };
}
