// The gift-opening screen's rules and moves, the same table and the same numbers as the desktop's: both clients play the
// same thing, a change here is a change there (the tests of both pin the same beats, sounds, first sparks and frames).
// No DOM here: ui/giftopen.js draws it.
//
// One screen a GiftOpened record (net/giftrec.js): the box big in the middle of the window, a build-up (it shakes and
// glows in the reward's rarity colour, motes drawn in, the lid hops and light leaks out), the lid pops (a flash, rings,
// sparks out of the opening), the item rises out of the lit opening and settles above the box, then the panel (the item's
// slot, its name in the rarity colour, the rarity, the count, "sent to your depot" when it went there) and Take. A click
// anywhere before the panel jumps to the last frame; Take, Escape or the X close it; several records wait in a queue and
// show one after the other.
//
// Every place is in the window's units (W x H, the approved mock's 580 x 520): the page scales the window as a whole.
import { TAG_GIFT_OPENED } from "../net/giftrec.js";

export { TAG_GIFT_OPENED };
export const RARITIES = 5;   // 0 Common, 1 Uncommon, 2 Rare, 3 Epic, 4 Legendary (the game's)

// ---- the timing table: ONE per rarity, the same numbers as the desktop's ----
// pulses: the build-up's shakes [start, end, strength] (seconds from the screen's start); sparks: the pop's burst (the
// build-up's motes are 35% of it a pulse, times its strength); rings: 1 or 2; column: the light column out of the
// opening; rays: the slow rays behind the item
export const TIMING = [
  { pulses: [[0.0, 0.5, 0.6]], sparks: 16, rings: 1, column: false, rays: false },                      // Common: a short build-up, no column
  { pulses: [[0.0, 0.5, 0.75]], sparks: 22, rings: 1, column: false, rays: false },                     // Uncommon
  { pulses: [[0.0, 0.95, 1.0]], sparks: 34, rings: 1, column: true, rays: false },                      // Rare: as the approved mock
  { pulses: [[0.0, 1.6, 1.4]], sparks: 60, rings: 2, column: true, rays: false },                       // Epic: one long pulse, two rings
  { pulses: [[0.0, 0.85, 0.7], [1.05, 1.95, 1.6]], sparks: 90, rings: 2, column: true, rays: true },     // Legendary: as the approved mock
];
export const POP_AFTER = 0.05, LID_FLY = 0.7, FLASH = 0.45, RING2_AT = 0.12, RING2_END = 0.6, RISE_AT = 0.12, RISE_END = 0.75;
// the flash's strength, one ring / two (the mock's light was added; drawn over, a stronger one would white the stage out)
export const FLASH_SMALL = 0.7, FLASH_BIG = 0.9;
export const PANEL_BEFORE = 0.15, PANEL_AFTER = 0.25, SETTLED_AFTER = 1.4, TWINKLE_EVERY = 1.8;

// ---- the window's places (the approved mock's pixels) ----
export const W = 580, H = 520;
export const STAGE = { x: 16, y: 58, w: 548, h: 338 };
export const CX = 290, BOX_BOTTOM = 382, ITEM_Y = 126, ITEM_PX = 96, PIC_SCALE = 1.85;
export const PANEL = { x: 16, y: 400, w: 548, h: 108, slide: 30 };
export const TAKE = { x: PANEL.w - 150, y: 30, w: 132, h: 50 };
// in the panel: the name's line and the pill's row; the depot: both higher, and its words on a row of their own
export const ROWS = { name: 14, row: 62, nameDepot: 6, rowDepot: 50, depot: 76 };
export const HINT = { x: 340, y: 490, w: 220 };

// ---- the sounds: the stock sound table's ids (the assets site's sound table) ----
export const SND = { open: 115, charge: 683, glow: 857, pulse2: 680, lid: 652, burst: 112, burst2: 722, sting: 92, sting2: 16, take: 639, click: 138, close: 121, closeBox: 653 };

// ---- the rarity colours (the Market's: a rarity's text, its frame) ----
export const RAR = ["#e6e6e6", "#6fcf84", "#7db9f2", "#d27bc0", "#f3c20d"];
export const RAR_F = ["#6a6a6a", "#4db862", "#58a5ef", "#c64aa9", "#c9a00b"];

export const rarityOf = (r) => (r < 0 ? 0 : r >= RARITIES ? RARITIES - 1 : r | 0);
export function beats(rarity) {
  const T = TIMING[rarityOf(rarity)];
  const pop = T.pulses[T.pulses.length - 1][1] + POP_AFTER;
  const rise0 = pop + RISE_AT, rise1 = pop + RISE_END, panel0 = rise1 - PANEL_BEFORE, panel1 = rise1 + PANEL_AFTER;
  return { pop, rise0, rise1, panel0, panel1, settled: panel1 + SETTLED_AFTER };
}
// the screen's sounds in time order: [{at, sound}]
export function cues(rarity) {
  const T = TIMING[rarityOf(rarity)], b = beats(rarity), out = [{ at: 0, sound: SND.open }];
  T.pulses.forEach((p, i) => { out.push({ at: p[0], sound: SND.charge }, { at: p[0], sound: SND.glow }); if (i === 1) out.push({ at: p[0], sound: SND.pulse2 }); });
  out.push({ at: b.pop, sound: SND.lid }, { at: b.pop, sound: SND.burst });
  if (T.rings > 1) out.push({ at: b.pop, sound: SND.burst2 });
  out.push({ at: b.rise1, sound: SND.sting });
  if (T.rays) out.push({ at: b.rise1, sound: SND.sting2 });
  return out;
}

// ---- the words (the page's own: pt, en, es, zh) ----
export const WORDS = {
  pt: { title: "Presente", hint: "clique para pular", count: "Quantidade: {n}", take: "Pegar", depot: "Enviado ao depósito", close: "Fechar",
    rarity: ["Comum", "Incomum", "Raro", "Épico", "Lendário"] },
  en: { title: "Gift", hint: "click to skip", count: "Quantity: {n}", take: "Take", depot: "Sent to your depot", close: "Close",
    rarity: ["Common", "Uncommon", "Rare", "Epic", "Legendary"] },
  es: { title: "Regalo", hint: "haz clic para saltar", count: "Cantidad: {n}", take: "Tomar", depot: "Enviado al depósito", close: "Cerrar",
    rarity: ["Común", "Poco común", "Raro", "Épico", "Legendario"] },
  zh: { title: "礼物", hint: "点击跳过", count: "数量：{n}", take: "拿取", depot: "已送往仓库", close: "关闭",
    rarity: ["普通", "优秀", "稀有", "史诗", "传说"] },
};

// ---- shared helpers ----
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (t, a, b) => (b > a ? clamp((t - a) / (b - a)) : t >= a ? 1 : 0);
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeBack = (t) => { const s = 1.9; t -= 1; return t * t * ((s + 1) * t + s) + 1; };

// the seeded random numbers both clients draw the sparks with: a 32-bit LCG (Numerical Recipes), the desktop's sequence
export function rng(seed) {
  let s = seed >>> 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  return { next, uniform: (a, b) => a + (b - a) * next(), pick: (lo, hi) => { const n = hi - lo + 1, k = Math.floor(next() * n); return lo + (k >= n ? n - 1 : k); } };
}

// the opening's middle (window units) for a box's pictures: {size, rim [x0,y0..x3,y3], bottom} (assets site's gift.json)
export function boxRect(box) {
  const s = box.size * PIC_SCALE;
  return { x: CX - s / 2, y: BOX_BOTTOM - box.bottom * PIC_SCALE, w: s, h: s, rot: 0, alpha: 1 };
}
export function geom(box) {
  const r = boxRect(box), m = box.rim;
  return { rimX: r.x + ((m[0] + m[2] + m[4] + m[6]) / 4) * PIC_SCALE, rimY: r.y + ((m[1] + m[3] + m[5] + m[7]) / 4) * PIC_SCALE };
}

// ---- the sparks: motes drawn in, the pop's burst, the item's twinkles (seeded by the rarity) ----
export const MOTE = 0, BURST = 1, TWINKLE = 2;
export function sparks(rarity, g) {
  const r = rarityOf(rarity), T = TIMING[r], b = beats(r), R = rng((0x9e3779b9 ^ (r * 7919)) >>> 0), out = [];
  for (const [b0, b1, st] of T.pulses) {
    const k = Math.floor(T.sparks * 0.35 * st);
    for (let i = 0; i < k; i++) {
      const ang = R.uniform(0, 2 * Math.PI), r0 = R.uniform(120, 220), life = R.uniform(0.45, 0.8);
      const hi = b1 - life * 0.7, t0 = R.uniform(b0, hi > b0 ? hi : b0);
      const x = g.rimX + Math.cos(ang) * r0, y = g.rimY + 40 + Math.sin(ang) * r0 * 0.6;
      out.push({ kind: MOTE, x, y, vx: ((g.rimX - x) / life) * 0.9, vy: ((g.rimY + 40 - y) / life) * 0.9, life, t0, size: R.pick(2, 4), bright: R.uniform(0.8, 1.3), g: 0, star: false, white: false });
    }
  }
  const top = T.rings > 1 ? 520 : 420;
  for (let i = 0; i < T.sparks; i++) {
    const ang = R.next() < 0.8 ? R.uniform(-Math.PI, 0) : R.uniform(0, Math.PI), sp = R.uniform(160, top);
    const white = R.next() < 0.3, x = g.rimX + R.uniform(-30, 30);
    const s = { kind: BURST, x, y: g.rimY, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp * 0.9 - 120, white };
    s.life = R.uniform(0.6, 1.3); s.size = R.pick(3, 6); s.star = R.next() < 0.35; s.g = 520; s.t0 = b.pop + R.uniform(0, 0.08); s.bright = 1.3;
    out.push(s);
  }
  const tw = 12 * (T.rays ? 2 : 1);
  for (let i = 0; i < tw; i++) {
    const ang = R.uniform(0, 2 * Math.PI), r0 = R.uniform(56, 90);
    const s = { kind: TWINKLE, x: CX + Math.cos(ang) * r0, y: ITEM_Y + Math.sin(ang) * r0, vx: 0, vy: -14, g: 0, star: true, white: i % 3 === 0, bright: 1.2 };
    s.life = R.uniform(0.5, 0.9); s.size = R.pick(3, 5); s.t0 = b.rise1 - 0.1 + R.uniform(0, 1.6);
    out.push(s);
  }
  return out;
}
// a spark at time t -> {x, y, size, alpha} or null
export function sparkAt(s, t) {
  let age = t - s.t0;
  if (age < 0) return null;
  if (s.kind === TWINKLE) age %= TWINKLE_EVERY;
  if (age > s.life) return null;
  const k = age / s.life;
  return { x: s.x + s.vx * age, y: s.y + s.vy * age + 0.5 * s.g * age * age, alpha: (1 - k) ** 1.2, size: Math.max(1, s.size * (1 - 0.5 * k)) };
}

// ---- one frame: every moving part's place (rot: degrees counter-clockwise on the screen, as the desktop's) ----
function turnAbout(r, px, py, deg) {
  if (!deg) return r;
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const cx = r.x + r.w / 2 - px, cy = r.y + r.h / 2 - py;
  const nx = px + cx * c + cy * s, ny = py - cx * s + cy * c;
  r.x = nx - r.w / 2; r.y = ny - r.h / 2; r.rot += deg;
  return r;
}
// box: {size, rim, pivot, bottom, glowPad}
export function frame(rarity, t, box) {
  const r = rarityOf(rarity), T = TIMING[r], b = beats(r), g = geom(box);
  const f = { t, rimX: g.rimX, rimY: g.rimY };
  let shake = 0, pulse = 0, hop = 0;
  T.pulses.forEach(([b0, b1, st], i) => {
    if (t >= b0 && t <= b1) {
      const k = seg(t, b0, b1);
      shake = Math.max(shake, st * (0.25 + 0.75 * k ** 1.4)); pulse = Math.max(pulse, st * (0.2 + 0.8 * k)); hop = Math.max(hop, st * k * k);
    } else if (i < T.pulses.length - 1 && t > b1 && t < b1 + 0.25) pulse = Math.max(pulse, st * (1 - seg(t, b1, b1 + 0.25)) * 0.8);
  });
  f.opened = t >= b.pop;
  if (f.opened) pulse = (1 - seg(t, b.pop, b.pop + 0.9)) * 1.3 + 0.35;
  Object.assign(f, { shake, pulse, lidHop: hop });
  const ang = Math.sin(t * 46) * 5 * shake, dx = Math.sin(t * 61 + 1.3) * 4 * shake, dy = -Math.abs(Math.sin(t * 23)) * 3 * shake;
  let squash = 1;
  if (f.opened) squash = 1 - 0.07 * Math.sin(seg(t, b.pop - 0.02, b.pop + 0.25) * Math.PI);
  const base = boxRect(box), bx = CX, by = BOX_BOTTOM;
  const sq = { ...base, w: base.w * (2 - squash), h: base.h * squash, x: bx - (bx - base.x) * (2 - squash) + dx, y: by - (by - base.y) * squash + dy };
  f.back = turnAbout({ ...sq }, bx + dx, by + dy, ang); f.inside = turnAbout({ ...sq }, bx + dx, by + dy, ang); f.front = turnAbout({ ...sq }, bx + dx, by + dy, ang);
  const pad = box.glowPad * PIC_SCALE * (sq.w / base.w);
  f.glow = turnAbout({ ...sq, x: sq.x - pad, y: sq.y - pad * squash, w: sq.w + 2 * pad, h: sq.h + 2 * pad * squash }, bx + dx, by + dy, ang);
  f.glow.alpha = clamp(0.9 * pulse);
  f.backSoft = clamp(0.45 * pulse);
  const after = 1 - seg(t, b.pop, b.pop + 1.2);
  f.insideLight = clamp(0.55 + 0.45 * (!f.opened ? hop : Math.max(0.35, after)));
  let lx = 0, ly = 0, lrot = 0, la = 1;
  if (!f.opened) { ly = -Math.abs(Math.sin(t * 31)) * 7 * hop; lrot = Math.sin(t * 27) * 3 * hop; }
  else {
    const k = seg(t, b.pop, b.pop + LID_FLY);
    lx = 170 * easeOut(k); ly = -230 * easeOut(k) + 260 * k * k; lrot = -55 * easeOut(k); la = 1 - seg(t, b.pop + LID_FLY / 2, b.pop + LID_FLY);
  }
  const lid = turnAbout({ ...base }, base.x + box.pivot[0] * PIC_SCALE, base.y + box.pivot[1] * PIC_SCALE, lrot);
  lid.x += lx; lid.y += ly;
  if (!f.opened) { lid.x += dx; lid.y += dy; turnAbout(lid, bx + dx, by + dy, ang); }
  lid.alpha = la; f.lid = lid;
  f.itemShown = false; f.itemInBox = false; f.item = null; f.halo = 0; f.rays = 0; f.raysRot = 0; f.column = 0; f.flash = 0;
  f.ring = [0, 0]; f.ringAlpha = [0, 0]; f.ringWidth = [0, 0];
  if (f.opened) {
    const k = seg(t, b.rise0, b.rise1);
    if (t >= b.rise0) {
      f.itemShown = true; f.itemInBox = k < 1;
      let sz, iy;
      if (k < 1) { const e = easeBack(k); sz = Math.max(8, ITEM_PX * (0.35 + 0.65 * Math.min(1, k * 1.4))); iy = g.rimY + (ITEM_Y - g.rimY) * e; }
      else { sz = ITEM_PX; iy = ITEM_Y + Math.sin((t - b.rise1) * 3.2) * 3; }
      f.item = { x: CX - sz / 2, y: iy - sz / 2, w: sz, h: sz, rot: 0, alpha: 1 };
    }
    f.halo = clamp(0.9 * k); f.rays = T.rays ? 0.55 * k : 0; f.raysRot = (t * 0.5 * 180) / Math.PI;
    if (T.column) f.column = 0.55 * (1 - seg(t, b.pop + 0.3, b.pop + 1.6) * 0.6);
    const kf = seg(t, b.pop, b.pop + FLASH);
    if (kf < 1) { f.flash = clamp((1 - kf) ** 2 * (T.rings > 1 ? FLASH_BIG : FLASH_SMALL)); f.ring[0] = 30 + 300 * easeOut(kf); f.ringAlpha[0] = 1 - kf; f.ringWidth[0] = Math.max(2, Math.floor(10 * (1 - kf))); }
    if (T.rings > 1) {
      const k2 = seg(t, b.pop + RING2_AT, b.pop + RING2_END);
      if (k2 > 0 && k2 < 1) { f.ring[1] = 30 + 330 * easeOut(k2); f.ringAlpha[1] = 1 - k2; f.ringWidth[1] = Math.max(2, Math.floor(7 * (1 - k2))); }
    }
  }
  const kp = seg(t, b.panel0, b.panel1);
  f.panelShown = kp > 0; f.panelAlpha = kp; f.panelY = PANEL.y + PANEL.slide * (1 - easeOut(kp));
  f.hintShown = t < b.panel0;
  return f;
}

// ---- one screen's clock and its sounds: started, skipped, the cues due ----
export class Screen {
  constructor(gift) { this.gift = gift; this.t = 0; this.skipped = false; this.cues = cues(gift.rarity); this.next = 0; }
  // the clock moved on by dt (seconds) -> the sounds due now
  advance(dt) {
    this.t += dt;
    const due = [];
    while (this.next < this.cues.length && this.cues[this.next].at <= this.t) due.push(this.cues[this.next++].sound);
    return due;
  }
  // a click on the screen: before the panel, a skip (the clock to the settled frame, the cues still due dropped) -> the
  // sounds to play now (the click and the sting); after it, nothing (only Take, Escape and the X close it)
  skip() {
    const b = beats(this.gift.rarity);
    if (this.t >= b.panel0) return [];
    this.skipped = true; this.t = b.settled; this.next = this.cues.length;
    return [SND.click, SND.sting];
  }
  get takeReady() { return this.t >= beats(this.gift.rarity).panel1; }
}

// ---- the records waiting for their screen: listens from the first record (the window comes later) ----
export const QUEUE = 16;
export class Gifts {
  constructor(world) {
    this.q = []; this.dropped = 0; this.listeners = new Set();
    world?.on((rec) => { if (rec.type === "GiftOpened" && !rec.unknown) this.push(rec); });
  }
  push(rec) {
    if (this.q.length >= QUEUE) { this.dropped++; return false; }
    this.q.push({ box: rec.box, boxRarity: rec.boxRarity, item: rec.item, count: rec.count, rarity: rarityOf(rec.rarity), where: rec.where, itemId: rec.itemId });
    for (const fn of this.listeners) fn();
    return true;
  }
  pop() { return this.q.shift() || null; }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}
