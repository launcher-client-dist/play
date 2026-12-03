// The map's grid and ground, streamed by chunk from the web map's published data (map.opengea.tech/map3d/): meta.json
// lists the chunks; c/<a>_<b>.bin.gz is the server's grid (cells, cubes, the walkable layers and their exits), and
// b/<a>_<b>.glb.gz the game's own ground mesh ("Simplified") where the map has one. No DOM: the page and node share it.
import { chunkOf, chunkKey, cellKey, decodeChunk } from "../vendor/cdata.js";

export async function unpack(buf) {
  if (!buf) return null;
  const b = new Uint8Array(buf);
  if (b.length > 2 && b[0] === 0x1f && b[1] === 0x8b) {
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  }
  return buf;
}

// Where the game reads its walk grid and its minimap tiles: the assets site's own copies when its latest.json names them
// ("grid": a folder like the map's map3d/, "tiles": one like the map's tiles/), else the map site's (the config's
// mapBase / tilesBase). latest: that latest.json (or null) -> {grid, tiles} as absolute URLs ending in "/".
export function worldBases(latest, assetsBase, mapBase, tilesBase) {
  const at = (v, base) => { const u = new URL(v, base).href; return u.endsWith("/") ? u : u + "/"; };
  const ok = (v) => typeof v === "string" && v.length > 0;
  return {
    grid: ok(latest?.grid) ? at(latest.grid, assetsBase) : at(mapBase, globalThis.location?.href),
    tiles: ok(latest?.tiles) ? at(latest.tiles, assetsBase) : at(tilesBase, globalThis.location?.href),
  };
}

export class Grid {
  // ground: the Simplified ground's AssetStore (world/assets-cache.js: the assets site, cached); none: the map's own b/
  constructor(base, { fetchImpl = globalThis.fetch.bind(globalThis), ground = null } = {}) {
    this.base = base.endsWith("/") ? base : base + "/";
    this.fetch = fetchImpl;
    this.ground = ground;
    this.meta = null;
    this.chunks = new Map();   // key -> {a, b, c (decoded grid), glb (ArrayBuffer or null), ready (Promise)}
    this.onChunk = null;       // (chunk) once one is loaded
  }

  async init() {
    const r = await this.fetch(this.base + "meta.json");
    if (!r.ok) throw new Error(`map meta: HTTP ${r.status}`);
    this.meta = await r.json();
    this.cSet = new Set(this.meta.chunks.map(([a, b]) => chunkKey(a, b)));
    this.bSet = this.ground ? this.ground.keys() : new Set((this.meta.b || []).map(([a, b]) => chunkKey(a, b)));
    return this;
  }

  cellAt(x, z) {
    const [a, b] = chunkOf(x, z);
    return this.chunks.get(chunkKey(a, b))?.c?.cells.get(cellKey(x, z));
  }

  // load the chunks within r chunks of (x, z) (the grid always, the ground mesh when `ground`: a boolean, or key ->
  // boolean); -> Promise of them all
  around(x, z, r = 2, ground = false) {
    const [a0, b0] = chunkOf(Math.round(x), Math.round(z));
    const want = [];
    for (let a = a0 - r; a <= a0 + r; a++) for (let b = b0 - r; b <= b0 + r; b++) {
      const key = chunkKey(a, b);
      if (!this.cSet.has(key)) continue;
      want.push(this.load(a, b, typeof ground === "function" ? ground(key) : ground));
    }
    return Promise.all(want);
  }

  load(a, b, ground = false) {
    const key = chunkKey(a, b);
    let ch = this.chunks.get(key);
    if (ch && (!ground || ch.groundAsked)) return ch.ready;
    if (!ch) { ch = { a, b, key, c: null, glb: null }; this.chunks.set(key, ch); }
    ch.groundAsked = ground;
    const get = (path) => this.fetch(this.base + path).then((r) => (r.ok ? r.arrayBuffer() : null)).then(unpack);
    ch.ready = Promise.all([
      ch.c ? null : get(`c/${key}.bin${this.meta.gz ? ".gz" : ""}`),
      ground && this.bSet.has(key) ? (this.ground ? this.ground.chunk(key).then(unpack) : get(`b/${key}.glb${this.meta.gz ? ".gz" : ""}`)) : null,
    ]).then(([cb, gb]) => {
      if (cb) ch.c = decodeChunk(cb);
      if (gb) ch.glb = gb;
      if (this.onChunk) this.onChunk(ch);
      return ch;
    });
    return ch.ready;
  }

  // drop chunks farther than r from (x, z) -> the dropped ones
  prune(x, z, r = 4) {
    const [a0, b0] = chunkOf(Math.round(x), Math.round(z)), out = [];
    for (const [key, ch] of this.chunks) {
      if (Math.abs(ch.a - a0) > r || Math.abs(ch.b - b0) > r) { this.chunks.delete(key); out.push(ch); }
    }
    return out;
  }
}
