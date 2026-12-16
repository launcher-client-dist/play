// The look files of the assets site (assets.opengea.tech: the full look and the Simplified ground), kept in the browser
// (the Cache API) and fetched only when new: kept on the players' machines, a new version downloads only what
// changed.
//
// The site (as the export tool publishes it): latest.json names each kind's manifest; a manifest gives each chunk
// and texture the version folder that holds its file: "a_b": "<V>/<sha16>" is <V>/<kind>/<sha16>.glb.gz, texture name:
// "<V>" is <V>/<kind>/tex/<name>. A file is named by its content and a new version names unchanged files by their old
// URL, so a cached file never goes stale and a new version fetches only the changed ones. URLs no manifest of this
// kind names any more leave the cache. No DOM here: the cache and fetch are passed in (the page: globalThis.caches and
// fetch; the tests: stand-ins).

export const CACHE_NAME = "og-assets";

export class AssetStore {
  // base: the site's root URL (the config's "assetsBase"); kind: "full" | "simplified"
  constructor(base, kind = "full", { fetchImpl = (...a) => globalThis.fetch(...a), caches = globalThis.caches, cacheName = CACHE_NAME } = {}) {
    this.base = new URL(base.endsWith("/") ? base : base + "/");
    this.kind = kind;
    this.fetch = fetchImpl;
    this.caches = caches;
    this.cacheName = cacheName;
    this.cache = null;
    this.manifest = null;
    this.blobs = new Map();       // texture name -> blob: URL (this session)
    this.inflight = new Map();    // texture name -> its one fetch (this session)
    this.stats = { network: 0, cached: 0, bytes: 0, evicted: 0 };
  }

  // latest.json (revalidated), this kind's manifest, the cache opened and this kind's URLs it no longer names dropped
  async init() {
    const lr = await this.fetch(new URL("latest.json", this.base).href, { cache: "no-cache" });
    if (!lr.ok) throw new Error(`assets: latest.json HTTP ${lr.status}`);
    const path = (await lr.json())[this.kind];
    if (!path) throw new Error(`assets: no ${this.kind} in latest.json`);
    const mr = await this.fetch(new URL(path, this.base).href);
    if (!mr.ok) throw new Error(`assets: ${path} HTTP ${mr.status}`);
    this.manifest = await mr.json();
    try { this.cache = this.caches ? await this.caches.open(this.cacheName) : null; } catch { this.cache = null; }
    await this.evict();
    return this;
  }

  get version() { return this.manifest?.version; }
  keys() { return new Set(Object.keys(this.manifest?.chunks || {})); }
  has(key) { return !!this.manifest?.chunks[key]; }
  chunkUrl(key) {
    const [v, h] = this.manifest.chunks[key].split("/");
    return new URL(`${v}/${this.kind}/${h}.glb.gz`, this.base).href;
  }
  textureUrl(name) {
    const v = this.manifest.textures?.[name];
    return v ? new URL(`${v}/${this.kind}/tex/${name}`, this.base).href : null;
  }

  // every URL this kind's manifest names
  wanted() {
    const w = new Set(Object.keys(this.manifest.chunks).map((k) => this.chunkUrl(k)));
    for (const t of Object.keys(this.manifest.textures || {})) w.add(this.textureUrl(t));
    return w;
  }

  async evict() {
    if (!this.cache) return 0;
    const want = this.wanted(), mine = new URL(this.base).href;
    let n = 0;
    for (const req of await this.cache.keys()) {
      // (only this site's files of this kind: the other kind's store keeps its own)
      const url = req.url;
      if (!url.startsWith(mine) || !url.includes(`/${this.kind}/`)) continue;
      if (!want.has(url)) { await this.cache.delete(req); n++; }
    }
    this.stats.evicted += n;
    return n;
  }

  // a file by URL: the cache's copy, else the network's (then kept) -> ArrayBuffer
  async file(url) {
    if (this.cache) {
      const hit = await this.cache.match(url);
      if (hit) { this.stats.cached++; return hit.arrayBuffer(); }
    }
    const r = await this.fetch(url);
    if (!r.ok) throw new Error(`assets: ${url} HTTP ${r.status}`);
    const buf = await r.arrayBuffer();
    this.stats.network++;
    this.stats.bytes += buf.byteLength;
    if (this.cache) {
      try { await this.cache.put(url, new Response(buf.slice(0), { headers: { "content-type": r.headers.get("content-type") || "application/octet-stream" } })); }
      catch { /* a full quota: fetched again next time */ }
    }
    return buf;
  }

  chunk(key) { return this.file(this.chunkUrl(key)); }

  // the textures a chunk's glTF names ("tex/<name>") made ready as blob: URLs (from the cache or fetched once, all at
  // once) -> blobFor(url) gives the loader each one
  async textures(gltfJson) {
    await Promise.all((gltfJson.images || []).map((im) => {
      const name = im.uri.split("/").pop();
      if (!this.inflight.has(name)) {
        const url = this.textureUrl(name);
        if (!url) return Promise.reject(new Error(`assets: texture ${name} not in the manifest`));
        this.inflight.set(name, this.file(url).then((buf) => {
          const type = name.endsWith(".webp") ? "image/webp" : "image/png";
          this.blobs.set(name, typeof URL.createObjectURL === "function" ? URL.createObjectURL(new Blob([buf], { type })) : url);
        }));
      }
      return this.inflight.get(name);
    }));
    return this.blobs;
  }

  // the loader's URL modifier: a texture's URL (resolved against the chunk's folder) -> its blob: URL
  blobFor(url) {
    const i = url.lastIndexOf("/tex/");
    return i >= 0 ? this.blobs.get(url.slice(i + 5)) : undefined;
  }
}

// a GLB's JSON chunk (its images, for AssetStore.textures) -> object
export function glbJson(buf) {
  const d = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer, buf.byteOffset || 0, buf.byteLength);
  if (d.getUint32(0, true) !== 0x46546c67) throw new Error("not a GLB");
  const n = d.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(d.buffer, d.byteOffset + 20, n)));
}

// The shading table (the desktop's level cut and see-through per texture of the full look: view/levels.js), when the
// site's latest.json names one ("shading": "<V>/shading.json", a versioned file): its JSON, or null when the site has
// none (an older site: the page keeps its earlier look).
export async function loadShading(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json()).shading;
  if (!path) return null;
  const r = await fetchImpl(new URL(path, root).href);
  if (!r.ok) return null;
  const doc = await r.json();
  return doc && doc.format === 1 && doc.textures ? doc : null;
}

// The hiders file (the props' parts the desktop fades while they stand between its camera and its character: each part's
// textures, drawn box, collider box and its own material's shading row, by chunk: view/hider.js), when the site's
// latest.json names one ("hiders": "<V>/hiders/hiders.json"): its JSON, or null (an older site: the page's earlier
// stand-in, the part's drawn box hidden whole).
export async function loadHiders(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json()).hiders;
  if (!path) return null;
  const r = await fetchImpl(new URL(path, root).href);
  if (!r.ok) return null;
  const doc = await r.json();
  return doc && doc.format === 1 && doc.chunks && Array.isArray(doc.shading) ? doc : null;
}

// The render file (the desktop's sun, day / night / cave light, shadow casters, water and torches: view/light.js), when
// the site's latest.json names one ("render": "<V>/render.json"): its JSON with "base" (its textures' folder URL), or
// null (an older site: the page keeps its noon look, no shadows, the still water).
export async function loadRender(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json()).render;
  if (!path) return null;
  const url = new URL(path, root);
  const r = await fetchImpl(url.href);
  if (!r.ok) return null;
  const doc = await r.json();
  if (!doc || doc.format !== 1 || !doc.light) return null;
  doc.base = new URL("render/", url).href;
  return doc;
}

// The grass file (the desktop's grass: view/grass.js), when the site's latest.json names one ("grass":
// "<V>/grass/manifest.json"): its JSON with "cells" (the cell records, 4 bytes each; the file gzipped or not) and "base" (the site's root: its
// textures are named from there), or null (an older site: the page keeps the grass its full look came with).
// The snow cover's pack (latest.json "snow": {"format": 1, "textures": {"<full look texture name>": "<file>"}, "city": {x0, z0,
// w, h, cells}}): for each texture of the full look Basile's snow draws, a twin with the snow lying on its upward texels, and
// the city's snowed cells (view/snowcover.js draws them while the server's WorldEffects bits 1 and 2 are on).
// -> {textures, url(name), city} or null (a site without it: no cover; a pack without a city: none either).
export async function loadSnowCover(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json()).snow;
  if (!path) return null;
  const url = new URL(path, root);
  const r = await fetchImpl(url.href);
  if (!r.ok) return null;
  const doc = await r.json();
  if (!doc || doc.format !== 1 || !doc.textures || typeof doc.textures !== "object") return null;
  // ("city": the snowed cells, view/snowcover.js cityCells; "roof": the cells an arch or a porch stands over, roofCells;
  // "props": the twins only props draw, each piece covered whole)
  return { textures: doc.textures, url: (name) => (doc.textures[name] ? new URL(doc.textures[name], url).href : null),
    city: doc.city || null, roof: doc.roof || null, props: Array.isArray(doc.props) ? doc.props : [] };
}

export async function loadGrass(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json()).grass;
  if (!path) return null;
  const url = new URL(path, root);
  const r = await fetchImpl(url.href);
  if (!r.ok) return null;
  const doc = await r.json();
  if (!doc || doc.format !== 1 || !doc.mesh || !doc.groups || !doc.chunks || !doc.blade || !doc.wave) return null;
  const c = await fetchImpl(new URL(doc.cells, url).href);
  if (!c.ok) return null;
  // (gzipped as the chunks are, a server unpacking it on the way or not: the first two bytes say)
  let raw = new Uint8Array(await c.arrayBuffer());
  if (raw.length > 2 && raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  doc.cells = raw;
  doc.base = root.href;
  return doc;
}

// The chests' lids (world/lids.js), when the site's latest.json names a file ("lids": "<V>/lids/lids.json"): its JSON with
// "base" (the folder of the lid models), or null (an older site: its chunks still have their lids baked in, shut).
export async function loadLids(base, fetchImpl = (...a) => globalThis.fetch(...a), kind = "lids") {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json())[kind];
  if (!path) return null;
  const url = new URL(path, root);
  const r = await fetchImpl(url.href);
  if (!r.ok) return null;
  const doc = await r.json();
  if (!doc || doc.format !== 1 || !doc.prefabs || !Array.isArray(doc.instances)) return null;
  doc.base = new URL("./", url).href;
  return doc;
}
// The doors' leaves (world/doors.js), the same way ("doors": "<V>/doors/doors.json"), or null (an older site: its chunks
// still have their doors baked in, shut)
export const loadDoors = (base, fetchImpl) => loadLids(base, fetchImpl, "doors");
// The carts' models (view/carts.js) when the site's latest.json names a file ("carts": "<V>/carts/carts.json"): its JSON
// with "base" (the folder of the models), or null (a site without it: every cart is drawn as a stand-in box)
export async function loadCarts(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json()).carts;
  if (!path) return null;
  const url = new URL(path, root);
  const r = await fetchImpl(url.href);
  if (!r.ok) return null;
  const doc = await r.json();
  if (!doc || doc.format !== 1 || !doc.carts) return null;
  doc.base = new URL("./", url).href;
  return doc;
}
// Basile's Christmas decoration (view/xmasdecor.js) when the site's latest.json names its file ("xmasdecor":
// "<V>/xmasdecor/xmasdecor.json"): its JSON with "base" (the folder of its models), or null (a site without it: never drawn)
export async function loadXmasDecor(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const lr = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" });
  if (!lr.ok) return null;
  const path = (await lr.json()).xmasdecor;
  if (!path) return null;
  const url = new URL(path, root);
  const r = await fetchImpl(url.href);
  if (!r.ok) return null;
  const doc = await r.json();
  if (!doc || doc.format !== 1 || !doc.models || !Array.isArray(doc.rows)) return null;
  doc.base = new URL("./", url).href;
  return doc;
}
