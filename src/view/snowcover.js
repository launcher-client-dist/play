// The snow lying on the map while the server's WorldEffects bit 1 is on (net/worldfxrec.js, world/state.js snowCover).
// As the desktop's: the full look's ground, roofs and props draw the game's own textures; the assets site's snow pack
// (world/assets-cache.js loadSnowCover) holds, for each texture of the full look, a twin whose texels drawn on upward
// faces open to the sky carry the Snowy Mountains' own snow (and the game's own snow versions of its stones, trees,
// barrels, crates). While the cover is on every full-look material whose texture has a twin draws the twin; off, its
// own texture again. Nothing else changes: the shading, the level cut, the light are the page's.
// -> the cover: setOn(on), addMaterial(mat, tex) for each full-look material as it is made, dropMaterial, now() for the tests.
// openPack() -> the pack ({textures, url(name)}) or null; makeTexture(url) -> a texture drawn as the full look's are (the
// view gives three's: pixel art, no mipmaps, the bytes as they are)
export function createSnowCover(openPack, makeTexture) {
  let on = false, pack = null, opening = null;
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
  return {
    setOn(v) {
      on = !!v;
      if (on && !pack) {
        opening = opening || Promise.resolve(openPack ? openPack() : null).then((p) => { pack = p; if (on) all(); });
        return;
      }
      all();
    },
    addMaterial(mat, tex) {
      if (!tex) return;
      let set = mats.get(tex); if (!set) mats.set(tex, (set = new Set()));
      set.add(mat);
      if (on && pack) apply(mat, tex);
    },
    dropMaterial(mat, tex) { mats.get(tex)?.delete(mat); },
    now: () => ({ on, pack: !!pack, twins: pack ? Object.keys(pack.textures).length : 0, materials: [...mats.values()].reduce((n, s) => n + s.size, 0), swapped }),
  };
}
