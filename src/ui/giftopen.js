// The gift-opening screen: the desktop's, drawn from the server's GiftOpened records (net/giftrec.js; world/giftopen.js
// holds the queue, the timing table and every moving part's place, the same numbers as the desktop's).
//
// The look is the desktop's: its window (the approved mock's 580 x 520, the Market's kit at the desktop's scale), scaled
// to fit the world's view:
//   - the title bar: the title letter-spaced, the box's name, the X;
//   - the stage, a dark well with the box in a canvas of its own: the soft light and the box's glow behind it, the rays
//     (Legendary) and the item's halo, the light column, the box's back walls, the opening's light, the item rising
//     between the walls, the front walls, the lid; the item on top once out; the sparks, the flash and the rings. The
//     box's pictures are the assets site's "gift" folder (drawn from the box's own model, the desktop's same pictures);
//   - the reward's panel sliding up: the item's slot, its name in the rarity colour, the rarity, the count (and "sent to
//     your depot" when it went there), Take (the Market's hot button);
//   - "click to skip" at the lower right until the panel comes.
// One screen a record; the next when it closes. It shows only while no other window of the kit shows (the Market, the
// Task panel, the Bestiary): a record that comes meanwhile waits, and one of those opening over it closes it (the item
// is already where the server put it). A click anywhere on the window before the panel: the skip (the click and the
// sting, the cues still to come dropped); Take (once the panel is there), the X or Escape: closed.
// No first-use stutter: once the box's pictures are here, a warm-up makes everything ahead, a piece at a time while the page
// is idle (the pictures decoded, every light and tint for every rarity, a few frames drawn into the hidden stage, the
// sounds' clips fetched and decoded); a screen first waits for what is left of it (the reward's picture decoded), showing
// the closed box, and only then starts its clock. The clock is real time: a slow frame never stretches the animation.
// Each screen's frame times are kept (perf) for the tests.
import { W, H, STAGE, CX, ITEM_Y, PIC_SCALE, PANEL, TAKE, ROWS, HINT, SND, RAR, RAR_F, WORDS, Screen, frame, geom, sparks, sparkAt, beats, rarityOf, cues, RARITIES } from "../world/giftopen.js";
import { itemName } from "../world/items.js";
import { FIT, COMPACT_QUERY } from "./market.js";
import { wordsFor } from "./words.js";

const K = 1.25;   // the mock's pixels -> the kit's units (the desktop's own factor: the window ~70% of the screen's height)
export const G = (v) => v * K;
export const GW = G(W), GH = G(H);
// a child's place in a kit frame (the board, the panel: the 9-slice's borders, 12 at the top and 6 at the sides, are
// outside the box its children are placed in; the desktop's places count from the frame's outer corner)
const IX = (v) => G(v) - 6, IY = (v) => G(v) - 12;
const COMPACT = `${COMPACT_QUERY}, (hover: none) and (pointer: coarse)`;
const RES = 2;   // canvas pixels a stage unit

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function at(e, x, y, w, h) {
  const s = e.style;
  e.classList.add("bs-abs");
  s.left = `${x}px`; s.top = `${y}px`;
  if (w != null) s.width = `${w}px`;
  if (h != null) s.height = `${h}px`;
  return e;
}
// the light's colour: the rarity's, toward white (the opening's glow: the mock's colour x 0.9 + 0.35)
const lift = (hex) => { const n = parseInt(hex.slice(1), 16), c = (v) => Math.min(255, Math.floor(v * 0.9) + 89); return `rgb(${c((n >> 16) & 255)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`; };
const scaleHex = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), c = (v) => Math.min(255, Math.round(v * k));
  return `rgb(${c((n >> 16) & 255)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
};

// ---- the pictures: the box's parts (the assets site) and the lights (drawn here, the desktop's same pixels) ----
function canvasOf(w, h) {
  const c = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  return c;
}
function painted(w, h, alphaAt) {
  const c = canvasOf(w, h), x = c.getContext("2d"), img = x.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const o = (y * w + i) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(alphaAt(i, y) * 255); }
  x.putImageData(img, 0, 0);
  return c;
}
let LIGHTS = null;
export function lights() {
  if (LIGHTS) return LIGHTS;
  const soft = painted(128, 128, (x, y) => { const d = Math.hypot((x + 0.5 - 64) / 64, (y + 0.5 - 64) / 64); return d < 1 ? (1 - d) ** 2 : 0; });
  const rays = painted(192, 192, (x, y) => {
    const dx = (x + 0.5 - 96) / 96, dy = (y + 0.5 - 96) / 96, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const m = Math.min(1, Math.max(0, (Math.cos(a * 9) - 0.6) / 0.4));
    return d < 1 ? m * (1 - d) ** 1.5 : 0;
  });
  const ring = painted(192, 192, (x, y) => { const r = 92, half = 4, d = Math.abs(Math.hypot(x + 0.5 - 96, y + 0.5 - 96) - r); return d < half ? 1 : d < half + 1.5 ? 1 - (d - half) / 1.5 : 0; });
  const column = painted(64, 128, (x, y) => { const u = ((x + 0.5) / 64) * 2 - 1, k = (y + 1) / 128; return k ** 1.6 * Math.max(0, 1 - u * u); });
  LIGHTS = { soft, rays, ring, column };
  return LIGHTS;
}
// the assets site's gift folder (its latest.json "gift"): gift.json and each box's pictures -> {box key: {...geometry, pics}}
export async function loadGiftArt(assetsBase, fetchImpl = globalThis.fetch) {
  const root = new URL(assetsBase || "https://assets.opengea.tech/", globalThis.location?.href).href;
  const latest = await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!latest?.gift) return null;
  const dir = new URL(latest.gift, root).href;
  const meta = await fetchImpl(new URL("gift.json", dir).href).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!meta?.boxes) return null;
  const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const out = {};
  for (const [key, b] of Object.entries(meta.boxes)) {
    const pics = {};
    for (const p of ["back", "front", "lid", "glow", "inside", "light"]) pics[p] = await load(new URL(`${key}_${p}.png`, dir).href);
    out[key] = { key, size: meta.size, glowPad: meta.glowPad, rim: b.rim.flat(), pivot: b.pivot, bottom: b.bottom, types: b.types, pics };
  }
  return out;
}
export const boxOf = (art, type) => { const boxes = Object.values(art || {}); return boxes.find((b) => b.types.includes(type)) || boxes[0] || null; };

export class GiftWindow {
  // root: the world's element; gifts: world/giftopen.js's Gifts; ui: loadUi()'s (itemIcon); items: the item table;
  // art: loadGiftArt()'s (or a promise of it); play(id): a sound of the table; others(): the kit's other windows
  // preload(ids): the sounds' clips fetched ahead; warm: false skips the warm-up and the preparing (a comparison)
  constructor(root, gifts, { ui = null, items = {}, lang = "pt", art = null, play = () => {}, preload = () => {}, others = () => [], now = () => performance.now(), warm = true } = {}) {
    Object.assign(this, { root, gifts, ui, items, lang, play, preload, others, now, warmOn: warm });
    this.perf = []; this.frameMs = [];
    this.W = wordsFor(WORDS, lang);
    this.art = null;
    this.warmed = Promise.resolve(art).then((a) => { this.art = a; return this.warmOn ? this.warm() : null; }).catch(() => {});
    this.screen = null; this.last = 0; this.icons = new Map(); this.tints = new Map();
    this.mq = typeof matchMedia === "function" ? matchMedia(COMPACT) : null;
    this.host = el("div", "mk-host gf-host");
    this.host.hidden = true;
    this.board = el("div", "mk-root bs-root gf-root og-outline");
    this.board.setAttribute("role", "dialog");
    this.board.style.width = `${GW}px`; this.board.style.height = `${GH}px`;
    this.host.append(this.board);
    root.append(this.host);
    this.build();
    this.board.addEventListener("click", () => this.skip());
    this._keys = (ev) => {
      if (ev.key !== "Escape" || !this.shown) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      this.close("escape");
    };
    addEventListener("keydown", this._keys, true);
    addEventListener("resize", () => this.fit());
  }
  get shown() { return !!this.screen; }

  // ---- the board's pieces (made once; each frame only moves them) ----
  build() {
    const bar = at(el("div", "bs-titlebar"), IX(12), IY(12), GW - G(24), 32);
    this.titleEl = el("span", "bs-name og-thick"); this.titleEl.style.color = "#f2e5a1";
    this.subEl = el("span", "bs-sub"); this.subEl.style.color = "#97a2a9";
    const x = el("button", "og-x mk-x bs-x");
    x.type = "button"; x.setAttribute("aria-label", this.W.close); x.dataset.act = "close";
    x.addEventListener("click", (ev) => { ev.stopPropagation(); this.close("x"); });
    bar.append(this.titleEl, this.subEl, x);
    this.well = at(el("div", "bs-well gf-stage"), IX(STAGE.x), IY(STAGE.y), G(STAGE.w), G(STAGE.h));
    this.canvas = el("canvas", "gf-canvas");
    this.canvas.width = Math.round(STAGE.w * RES * K); this.canvas.height = Math.round(STAGE.h * RES * K);
    this.well.append(this.canvas);
    // the reward's panel
    this.panel = at(el("div", "mk-box gf-panel"), IX(PANEL.x), IY(PANEL.y), G(PANEL.w), G(PANEL.h));
    this.slot = at(el("div", "mk-ibox gf-slot"), IX(18), IY(26), G(56), G(56));
    this.slotImg = el("img"); this.slotImg.alt = ""; this.slotImg.draggable = false; this.slotImg.style.width = this.slotImg.style.height = `${G(48)}px`;
    this.slot.append(this.slotImg);
    this.nameEl = at(el("span", "bs-t gf-name"), IX(90), IY(14), G(TAKE.x - 100));
    this.row = at(el("div", "bs-row gf-row"), IX(92), IY(62), G(TAKE.x - 100), 24);
    this.pill = el("span", "gf-pill"); this.countEl = el("span", "gf-count");
    this.row.append(this.pill, this.countEl);
    this.depotEl = at(el("span", "bs-t gf-depot"), IX(92), IY(ROWS.depot), G(TAKE.x - 100));
    this.take = at(el("button", "mk-main gf-take"), IX(TAKE.x), IY(TAKE.y), G(TAKE.w), G(TAKE.h));
    this.take.type = "button"; this.take.dataset.act = "take";
    this.take.append(el("span", "", this.W.take));
    this.take.addEventListener("click", (ev) => { ev.stopPropagation(); if (this.screen?.takeReady) { this.play(SND.take); this.close("take"); } });
    this.panel.append(this.slot, this.nameEl, this.row, this.depotEl, this.take);
    this.hint = at(el("span", "bs-t gf-hint", this.W.hint), IX(HINT.x), IY(HINT.y), G(HINT.w));
    this.hint.style.textAlign = "right";
    this.board.append(bar, this.well, this.panel, this.hint);
  }
  fit() {
    if (!this.shown) return;
    const w = this.root.clientWidth || innerWidth, h = this.root.clientHeight || innerHeight, compact = !!this.mq?.matches;
    const k = compact ? Math.min(w / GW, h / GH) : Math.min(1, (w * FIT) / GW, (h * FIT) / GH);
    this.board.style.transform = `translate(${Math.round((w - GW * k) / 2)}px, ${Math.round((h - GH * k) / 2)}px) scale(${k})`;
  }

  // ---- open, close, skip ----
  open(gift) {
    this.screen = new Screen(gift);
    this.box = boxOf(this.art, gift.box);
    const g = this.box ? geom(this.box) : { rimX: CX, rimY: 240 };
    this.sparks = sparks(gift.rarity, g);
    const r = rarityOf(gift.rarity);
    this.titleEl.textContent = String(this.W.title).toLocaleUpperCase(this.lang === "zh" ? "en" : this.lang);
    this.subEl.textContent = this.nameOf(gift.box);
    this.nameEl.textContent = this.nameOf(gift.item); this.nameEl.style.color = RAR[r]; this.nameEl.title = this.nameEl.textContent;
    this.slotImg.src = this.iconUrl(gift.item) || "";
    this.slot.style.outline = r > 0 ? `2px solid ${RAR_F[r]}` : ""; this.slot.style.outlineOffset = "-2px";
    this.pill.textContent = this.W.rarity[r]; this.pill.style.color = RAR[r]; this.pill.style.boxShadow = `inset 0 0 0 2px ${RAR_F[r]}`; this.pill.style.background = scaleHex(RAR_F[r], 0.28);
    this.countEl.textContent = String(this.W.count).replace("{n}", String(gift.count));
    const depot = gift.where === 1;
    this.depotEl.textContent = depot ? this.W.depot : ""; this.depotEl.hidden = !depot;
    this.nameEl.style.top = `${IY(depot ? ROWS.nameDepot : ROWS.name)}px`; this.row.style.top = `${IY(depot ? ROWS.rowDepot : ROWS.row)}px`;
    this.host.hidden = false;
    this.fit();
    this.draw();
    // preparing: the closed box shows, the clock waits for the reward's picture (and the warm-up), 600 ms at most
    const sc = this.screen, t0 = this.now();
    sc.preparing = true;
    const ready = this.warmOn ? Promise.all([this.warmed, this.decoded(this.iconImg(gift.item)), this.decoded(this.iconImg(gift.box))]) : Promise.resolve();
    Promise.race([ready, new Promise((ok) => setTimeout(ok, 600))]).then(() => {
      if (this.screen !== sc) return;
      sc.preparing = false; sc.prepMs = this.now() - t0;
      this.last = this.now(); this.frameMs = [];
      for (const id of sc.advance(0)) this.play(id);
    });
  }
  decoded(img) { return img && img.decode ? img.decode().catch(() => {}) : Promise.resolve(); }
  // the warm-up: a piece per idle moment -> a promise, done when everything is made
  async warm() {
    const idle = () => new Promise((ok) => (globalThis.requestIdleCallback ? requestIdleCallback(() => ok(), { timeout: 200 }) : setTimeout(ok, 0)));
    const t0 = this.now(); let longest = 0;
    const step = async (fn) => { await idle(); const a = this.now(); fn(); longest = Math.max(longest, this.now() - a); };
    this.preload([...new Set([...Array(RARITIES).keys()].flatMap((r) => cues(r).map((c) => c.sound)).concat([SND.take, SND.click, SND.close]))]);
    await step(() => lights());
    for (const b of Object.values(this.art || {})) for (const p of Object.values(b.pics)) await this.decoded(p);
    const L = lights();
    for (let r = 0; r < RARITIES; r++) {
      const col = RAR[r];
      await step(() => {
        for (const [k, pic] of [["soft", L.soft], ["rays", L.rays], ["column", L.column], ["ring", L.ring]]) this.tinted(k, pic, col);
        this.tinted("ring", L.ring, scaleHex(col, 1.3)); this.tinted("soft", L.soft, "#ffffff");
        for (const b of Object.values(this.art || {})) { this.tinted(`glow:${b.key}`, b.pics.glow, col); this.tinted(`in:${b.key}`, b.pics.inside, "#221c1c"); this.tinted(`light:${b.key}`, b.pics.light, lift(col)); }
      });
    }
    // a few frames drawn into the hidden stage (the canvas's own first draws), then cleared
    const keep = this.screen, boxes = Object.values(this.art || {});
    for (const b of boxes) {
      const gift = { box: b.types[0], item: 559, rarity: 4, count: 1, where: 1 }, bt = beats(4);
      for (const t of [0.5, bt.pop + 0.02, bt.pop + 0.3, bt.rise1, bt.settled]) {
        await step(() => { this.screen = new Screen(gift); this.screen.t = t; this.box = b; this.sparks = sparks(4, geom(b)); try { this.draw(); } finally { this.screen = keep; } });
      }
    }
    const c = this.canvas.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (keep) { this.box = boxOf(this.art, keep.gift.box); this.sparks = sparks(keep.gift.rarity, this.box ? geom(this.box) : { rimX: CX, rimY: 240 }); }
    this.warmMs = this.now() - t0; this.warmLongest = longest;
    return true;
  }
  close(why = "") {
    if (!this.screen) return;
    const sc = this.screen;
    if (sc && this.frameMs.length) {   // the screen's frame times: count, mean, 95th, longest, over 33 and 50 ms
      const f = [...this.frameMs].sort((a, b) => a - b), n = f.length;
      this.perf.push({ rarity: sc.gift.rarity, frames: n, mean: f.reduce((a, b) => a + b, 0) / n, p95: f[Math.min(n - 1, Math.floor(n * 0.95))], max: f[n - 1],
        over33: f.filter((v) => v > 33).length, over50: f.filter((v) => v > 50).length, prepMs: sc.prepMs ?? null, warm: this.warmOn });
    }
    this.frameMs = [];
    this.screen = null; this.host.hidden = true; this.closedWhy = why;
    if (why === "x" || why === "escape") this.play(SND.close);
  }
  skip() {
    if (!this.screen) return [];
    const due = this.screen.skip();
    for (const id of due) this.play(id);
    if (due.length) this.draw();
    return due;
  }

  // ---- every frame (the app's): the next record when the kit is free, the clock, the sounds, the picture ----
  tick() {
    const busy = this.others().some((o) => o !== this && o?.shown);
    if (this.screen && busy) this.close("another window");
    if (!this.screen && !busy && this.gifts.q.length) this.open(this.gifts.pop());
    if (!this.screen) return;
    if (this.screen.preparing) { this.draw(); return; }
    // the clock: real time (a slow frame never stretches the animation)
    const now = this.now(), dt = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    if (!this.hold && this.frameMs.length < 2000) this.frameMs.push(dt * 1000);
    for (const id of this.screen.advance(this.hold ? 0 : dt)) this.play(id);
    this.draw();
  }

  nameOf(type) { return this.items && this.items[String(type)] ? itemName(this.items, type, this.lang) : `#${type}`; }
  iconUrl(type) { return this.ui?.itemIcon ? this.ui.itemIcon(type) : null; }
  iconImg(type) {
    if (this.icons.has(type)) return this.icons.get(type);
    const url = this.iconUrl(type); if (!url) { this.icons.set(type, null); return null; }
    const i = new Image(); i.src = url; this.icons.set(type, i);
    return i;
  }
  // a white picture (an alpha mask or a light) in a colour
  tinted(key, pic, color) {
    if (!pic) return null;
    const k = `${key}|${color}`;
    if (this.tints.has(k)) return this.tints.get(k);
    const c = canvasOf(pic.width, pic.height), x = c.getContext("2d");
    x.drawImage(pic, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    this.tints.set(k, c);
    return c;
  }

  // ---- the picture of this moment ----
  draw() {
    const s = this.screen; if (!s) return;
    const box = this.box, gift = s.gift, r = rarityOf(gift.rarity), col = RAR[r], colb = scaleHex(col, 1.3);
    const f = box ? frame(gift.rarity, s.t, box) : null;
    const b = beats(gift.rarity);
    // the panel and the hint
    const kp = f ? f.panelAlpha : s.t >= b.panel0 ? 1 : 0;
    this.panel.style.opacity = String(kp);
    this.panel.style.visibility = kp > 0 ? "visible" : "hidden";
    this.panel.style.top = `${IY(f ? f.panelY : PANEL.y)}px`;
    this.take.disabled = !s.takeReady;
    this.hint.hidden = s.t >= b.panel0;
    // the stage
    const c = this.canvas, x = c.getContext("2d"), L = lights(), u = RES * K;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
    x.setTransform(u, 0, 0, u, -STAGE.x * u, -STAGE.y * u);   // (window units)
    x.imageSmoothingEnabled = true;
    const put = (pic, rr, alpha = 1) => {
      if (!pic || !rr || alpha <= 0 || rr.w <= 0) return;
      x.save(); x.globalAlpha = Math.min(1, alpha);
      x.translate(rr.x + rr.w / 2, rr.y + rr.h / 2); if (rr.rot) x.rotate((-rr.rot * Math.PI) / 180);
      x.drawImage(pic, -rr.w / 2, -rr.h / 2, rr.w, rr.h);
      x.restore();
    };
    const at2 = (cx, cy, w, h, rot = 0) => ({ x: cx - w / 2, y: cy - h / 2, w, h, rot });
    if (!f) {   // (no pictures from the assets site: the box's own icon, big)
      const ic = this.iconImg(s.t < b.rise0 ? gift.box : gift.item);
      if (ic?.complete) put(ic, at2(CX, ITEM_Y + 100, 160, 160));
      return;
    }
    const P = box.pics;
    if (f.backSoft > 0) put(this.tinted("soft", L.soft, col), at2(f.rimX, f.rimY + 60, 400, 400), f.backSoft);
    if (f.glow.alpha > 0) put(this.tinted(`glow:${box.key}`, P.glow, col), f.glow, f.glow.alpha);
    if (f.rays > 0) put(this.tinted("rays", L.rays, col), at2(CX, ITEM_Y, 500, 500, f.raysRot), f.rays);
    if (f.halo > 0) put(this.tinted("soft", L.soft, col), at2(CX, ITEM_Y, 220, 220), f.halo);
    if (f.column > 0) {
      const half = ((box.rim[4] - box.rim[0]) * PIC_SCALE) / 2 - 24 + 40;
      put(this.tinted("column", L.column, col), { x: f.rimX - half, y: f.rimY - 330, w: half * 2, h: 330, rot: 0 }, f.column);
    }
    put(P.back, f.back);
    put(this.tinted(`in:${box.key}`, P.inside, "#221c1c"), f.inside, 0.92);
    put(this.tinted(`light:${box.key}`, P.light, lift(col)), f.inside, f.insideLight);
    const item = f.itemShown ? this.iconImg(gift.item) : null;
    if (item?.complete && f.itemInBox) put(item, f.item);
    put(P.front, f.front);
    if (f.lid.alpha > 0) put(P.lid, f.lid, f.lid.alpha);
    if (item?.complete && !f.itemInBox) put(item, f.item);
    for (const sp of this.sparks) {
      const p = sparkAt(sp, s.t); if (!p) continue;
      x.globalAlpha = p.alpha; x.fillStyle = sp.white ? "#ffffff" : scaleHex(col, sp.bright);
      if (sp.star) { x.fillRect(p.x - p.size, p.y - 1, 2 * p.size, 2); x.fillRect(p.x - 1, p.y - p.size, 2, 2 * p.size); }
      else x.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    x.globalAlpha = 1;
    if (f.flash > 0) put(this.tinted("soft", L.soft, "#ffffff"), at2(f.rimX, f.rimY, 520, 520), f.flash);
    for (let i = 0; i < 2; i++) if (f.ringAlpha[i] > 0) put(this.tinted("ring", L.ring, i === 0 ? colb : col), at2(f.rimX, f.rimY, 2 * f.ring[i], 2 * f.ring[i] * 0.62), f.ringAlpha[i]);
  }
}
