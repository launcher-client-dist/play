// The game's pixel text: its own TextMeshPro fonts (the assets site's ui/: fonts.json, font_<Font>.png) drawn as the
// game draws them, matched pixel for pixel on real frames by the staff tools' mocks: a glyph's atlas alpha cut at 128,
// scaled whole (nearest), the face's concave corners filled, a 1-px 4-neighbour outline in the colour darkened; the
// word space 2 (ApogeaLong) or 4 (ApogeaThick) atlas px. Name plates and chat: ApogeaLong at 2x; titles and numbers:
// ApogeaThick.
import { countPicture } from "../world/items.js";
import { hasCjk, canvasFamilies } from "./cjk.js";

const SPACE = { ApogeaLong: 2, ApogeaThick: 4, Apogea: 2 };
const CAP = { ApogeaLong: 7, ApogeaThick: 10, Apogea: 6 };
const DESC = { ApogeaLong: 5, ApogeaThick: 6, Apogea: 3 };

export class PixelFont {
  // fonts: fonts.json; atlases: {name: an HTMLImageElement or ImageBitmap of font_<name>.png}
  constructor(fonts, atlases) {
    this.fonts = fonts;
    this.alpha = {};   // name -> {w, h, a: Uint8Array} (the atlas's alpha, for the cut at 128)
    for (const [name, img] of Object.entries(atlases)) {
      const c = canvasOf(img.width, img.height), g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, img.width, img.height).data, a = new Uint8Array(img.width * img.height);
      for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3];
      this.alpha[name] = { w: img.width, h: img.height, a };
    }
  }

  glyph(font, ch) {
    const F = this.fonts[font], i = F && F.chars[String(ch.codePointAt(0))];
    return i != null ? F.glyphs[String(i)] : null;
  }
  adv(font, ch) {
    if (ch === " ") return SPACE[font] ?? 2;
    const g = this.glyph(font, ch);
    return g ? g.adv : 4;
  }
  width(s, font = "ApogeaLong", scale = 2) {
    let w = 0;
    for (const ch of s) w += this.adv(font, ch);
    return w * scale;
  }

  // the width of the canvas text() makes for s (what a wrapped row must fit in): the same glyph cases, the same padding
  textWidth(s, { font = "ApogeaLong", scale = 2 } = {}) {
    s = normalize(s);
    if (hasCjk(s)) return this.mixedLayout(s, font, scale).W;
    if ([...s].some((ch) => ch !== " " && !this.glyph(font, ch))) {
      const px = Math.round(((CAP[font] ?? 7) + 3) * scale), probe = canvasOf(1, 1).getContext("2d");
      probe.font = `${px}px system-ui, "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif`;
      return Math.ceil(probe.measureText(s).width) + 6;
    }
    return this.width(s, font, scale) + 8 + 4;   // (the mask's 4 atlas px, the 2 px pad each side)
  }

  // the face's mask at atlas scale (with the corners filled), its pen offset
  mask(s, font) {
    const A = this.alpha[font], asc = (CAP[font] ?? 7) + 2, h = asc + (DESC[font] ?? 5);
    let w = 4;
    for (const ch of s) w += this.adv(font, ch);
    const m = new Uint8Array(w * h);
    let pen = 1;
    for (const ch of s) {
      const g = this.glyph(font, ch);
      if (ch !== " " && g && g.w && g.h) {
        const ox = Math.trunc(pen + g.bx), oy = Math.trunc(asc - g.by);
        for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
          // (the atlas's y counts from its bottom: a glyph's rows are A.h - g.y - g.h .. A.h - g.y)
          const ax = g.x + x, ay = A.h - g.y - g.h + y;
          if (A.a[ay * A.w + ax] >= 128) { const tx = ox + x, ty = oy + y; if (tx >= 0 && tx < w && ty >= 0 && ty < h) m[ty * w + tx] = 1; }
        }
      }
      pen += this.adv(font, ch);
    }
    return { m, w, h, asc };
  }

  // the text as a canvas: colour, outline colour (default: the colour darkened, as a name plate), scale.
  // marks: [{ from, to, color, underline, bold }] (UTF-16 offsets into s): those letters in their own colour (a chat link),
  // with a line under them, bold (one px thicker, the same width); the canvas then carries .marks = [{ x0, x1 }] (canvas
  // px), where each mark is drawn
  // trim: the canvas cut to the letters and their outline (a number set by its own edges into a slot's corner)
  text(s, { font = "ApogeaLong", scale = 2, color = [255, 255, 255], outline = null, corners = true, marks = null, trim = false } = {}) {
    const norm = marks?.length ? normalizedAt(s) : null;
    s = normalize(s);
    // Chinese: the game's letters and digits in its pixel font, the Chinese runs in the CJK font (ui/cjk.js), one outline
    if (hasCjk(s)) return this.mixedText(s, { font, scale, color, outline, corners, marks: norm && marks.map((k) => ({ ...k, from: norm[k.from], to: norm[k.to] })) });
    // another character no font has (emoji...): the whole line in the system font, the same size and outline
    if ([...s].some((ch) => ch !== " " && !this.glyph(font, ch))) return systemText(s, { font, scale, color, outline, marks: norm && marks.map((k) => ({ ...k, from: norm[k.from], to: norm[k.to] })) });
    const { m: small, w: sw, h: sh, asc } = this.mask(s, font);
    const pad = 2, W = sw * scale + 2 * pad, H = sh * scale + 2 * pad;
    let m = new Uint8Array(W * H);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (small[y * sw + x]) {
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) m[(pad + y * scale + dy) * W + pad + x * scale + dx] = 1;
    }
    // a bold mark: its letters one screen px wider to the right, inside their own columns (the line keeps its width)
    for (const k of norm ? marks : []) if (k.bold) {
      const x0 = pad + (1 + this.advOf(s.slice(0, norm[k.from]), font)) * scale, x1 = pad + (1 + this.advOf(s.slice(0, norm[k.to]), font)) * scale;
      for (let y = 0; y < H; y++) for (let x = Math.min(W, x1) - 1; x > x0; x--) if (m[y * W + x - 1]) m[y * W + x] = 1;
    }
    const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? m[y * W + x] : 0);
    if (corners) {   // a pixel with a set horizontal and a set vertical neighbour fills in (the SDF at 2x rounds them)
      const f = m.slice();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!m[y * W + x] && (at(x - 1, y) || at(x + 1, y)) && (at(x, y - 1) || at(x, y + 1))) f[y * W + x] = 1;
      m = f;
    }
    // the marks' columns (a letter's columns run from its pen to the next one's); an underline one atlas px under the baseline
    const spans = (norm ? marks : []).map((k) => {
      const x0 = pad + (1 + this.advOf(s.slice(0, norm[k.from]), font)) * scale, x1 = pad + (1 + this.advOf(s.slice(0, norm[k.to]), font)) * scale;
      if (k.underline) for (let y = pad + (asc + 1) * scale, dy = 0; dy < scale; dy++) for (let x = x0; x < x1 - scale; x++) m[(y + dy) * W + x] = 1;
      return { x0, x1, color: k.color || color };
    });
    const colOf = new Array(W).fill(null);
    for (const k of spans) for (let x = Math.max(0, k.x0 - 1); x < Math.min(W, k.x1); x++) colOf[x] = k.color;
    const dark = (rgb) => rgb.map((v) => Math.max(0, Math.round(v * 0.055)));
    const oc = outline || dark(color);
    const c = canvasOf(W, H), g = c.getContext("2d"), img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let rgb = null;
      if (m[i]) rgb = colOf[x] || color;
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) rgb = colOf[x] && !outline ? dark(colOf[x]) : oc;
      if (rgb) { d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255; }
    }
    if (trim) {
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 >= x0) {
        const t = canvasOf(x1 - x0 + 1, y1 - y0 + 1);
        t.getContext("2d").putImageData(img, -x0, -y0);
        return t;
      }
    }
    g.putImageData(img, 0, 0);
    c.capTop = pad + 2 * scale;   // (where the cap line sits in the canvas: for aligning rows)
    if (spans.length) c.marks = spans.map(({ x0, x1 }) => ({ x0, x1 }));
    return c;
  }
  advOf(s, font) { let w = 0; for (const ch of s) w += this.adv(font, ch); return w; }

  // a line with Chinese in it: where each piece goes. Runs of letters the pixel font has (and spaces) and runs of the
  // others (drawn in the CJK font), each run's x, the canvas size, the baseline (the pixel text's, lowered when the CJK
  // font's ascent needs the room) and xAt: the x of every UTF-16 offset of s (the end's included)
  mixedLayout(s, font, scale) {
    const pad = 2, asc = (CAP[font] ?? 7) + 2, desc = DESC[font] ?? 5;
    const px = Math.max(12, Math.round(((CAP[font] ?? 7) + 3) * scale));
    const css = `${px}px ${canvasFamilies()}`;
    const probe = canvasOf(1, 1).getContext("2d");
    probe.font = css;
    const runs = [], xAt = [];
    let x = pad + scale, i = 0;   // (the pixel mask's pen starts one atlas px in)
    for (const ch of s) {
      const pixel = ch === " " || !!this.glyph(font, ch);
      let r = runs[runs.length - 1];
      if (!r || r.pixel !== pixel) { r = { pixel, text: "", x, from: i }; runs.push(r); }
      // (whole pixels: a run after a Chinese one starts where the pixel mask can write, and the Chinese stays crisp)
      const w = pixel ? this.adv(font, ch) * scale : Math.round(probe.measureText(ch).width);
      for (let k = 0; k < ch.length; k++) xAt[i + k] = x;
      r.text += ch; x += w; i += ch.length;
    }
    xAt[i] = x;
    const yBase = pad + Math.max(asc * scale, Math.ceil(px * 0.92));
    const H = Math.max(yBase + desc * scale, yBase + Math.ceil(px * 0.3)) + pad;
    return { runs, xAt, W: Math.ceil(x + 3 * scale + pad), H, yBase, px, css, pad, asc };
  }

  // the canvas of a line with Chinese in it (text()'s options; marks already in normalized offsets)
  mixedText(s, { font = "ApogeaLong", scale = 2, color = [255, 255, 255], outline = null, corners = true, marks = null } = {}) {
    const { runs, xAt, W, H, yBase, css, asc } = this.mixedLayout(s, font, scale);
    const A = this.alpha[font];
    let m = new Uint8Array(W * H);
    const set = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) m[y * W + x] = 1; };
    // the pixel runs: each glyph's atlas pixels scaled whole, on the shared baseline
    for (const r of runs) if (r.pixel) {
      let pen = r.x;
      for (const ch of r.text) {
        const g = this.glyph(font, ch);
        if (ch !== " " && g && g.w && g.h) {
          const ox = pen + Math.trunc(g.bx) * scale, oy = yBase - Math.trunc(g.by) * scale;
          for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
            if (A.a[(A.h - g.y - g.h + y) * A.w + g.x + x] < 128) continue;
            for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) set(ox + x * scale + dx, oy + y * scale + dy);
          }
        }
        pen += this.adv(font, ch) * scale;
      }
    }
    const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? m[y * W + x] : 0);
    if (corners) {
      const f = m.slice();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!m[y * W + x] && (at(x - 1, y) || at(x + 1, y)) && (at(x, y - 1) || at(x, y + 1))) f[y * W + x] = 1;
      m = f;
    }
    const spans = (marks || []).map((k) => ({ x0: Math.round(xAt[k.from] ?? 0), x1: Math.round(xAt[k.to] ?? W), color: k.color || color, underline: k.underline }));
    for (const k of spans) if (k.underline) for (let y = yBase + scale, dy = 0; dy < scale; dy++) for (let x = k.x0; x < k.x1 - scale; x++) set(x, y + dy);
    const colOf = new Array(W).fill(null);
    for (const k of spans) for (let x = Math.max(0, k.x0 - 1); x < Math.min(W, k.x1); x++) colOf[x] = k.color;
    const dark = (rgb) => rgb.map((v) => Math.max(0, Math.round(v * 0.055)));
    const oc = outline || dark(color);
    const c = canvasOf(W, H), g = c.getContext("2d"), img = g.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let rgb = null;
      if (m[i]) rgb = colOf[x] || color;
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) rgb = colOf[x] && !outline ? dark(colOf[x]) : oc;
      if (rgb) { d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    // the Chinese runs, a character at a time (a mark's colour is per character): the outline as the pixel text's, one
    // px around, then the face
    g.font = css; g.textBaseline = "alphabetic";
    for (const r of runs) if (!r.pixel) {
      let i = r.from;
      for (const ch of r.text) {
        const x = xAt[i], col = colOf[Math.round(x)] || color;
        g.fillStyle = `rgb(${(colOf[Math.round(x)] && !outline ? dark(col) : oc).join(",")})`;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(ch, x + dx, yBase + dy);
        g.fillStyle = `rgb(${col.join(",")})`;
        g.fillText(ch, x, yBase);
        i += ch.length;
      }
    }
    c.capTop = yBase - (asc - 2) * scale;   // (the pixel text's cap line, as text() sets it)
    if (spans.length) c.marks = spans.map(({ x0, x1 }) => ({ x0, x1 }));
    return c;
  }
}

// glyphs the fonts lack, as the game writes them
const normalize = (s) => s.replace(/…/g, "...").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
// where each UTF-16 offset of s lands in normalize(s) (an offset per position, the end's included)
function normalizedAt(s) {
  const at = [];
  let n = 0;
  for (let i = 0; i < s.length; i++) { at.push(n); n += normalize(s[i]).length; }
  at.push(n);
  return at;
}

// the system font's line, as close to the pixel text's size as it gets (its cap height, its 1-px dark outline)
function systemText(s, { font, scale, color, outline, marks = null }) {
  const px = Math.round(((CAP[font] ?? 7) + 3) * scale), pad = 2;
  const css = `${px}px system-ui, "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif`;
  const probe = canvasOf(1, 1).getContext("2d");
  probe.font = css;
  const W = Math.ceil(probe.measureText(s).width) + 2 * pad + 2, H = Math.ceil(px * 1.35) + 2 * pad;
  const c = canvasOf(W, H), g = c.getContext("2d");
  const oc = outline || color.map((v) => Math.max(0, Math.round(v * 0.055)));
  g.font = css; g.textBaseline = "alphabetic";
  const y = pad + Math.round(px * 1.0);
  g.fillStyle = `rgb(${oc.join(",")})`;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(s, pad + 1 + dx, y + dy);
  g.fillStyle = `rgb(${color.join(",")})`;
  g.fillText(s, pad + 1, y);
  // the marks (a chat link): the same text again in their colour, clipped to their letters' columns, and a line under them
  if (marks?.length) {
    c.marks = [];
    for (const k of marks) {
      const x0 = pad + 1 + Math.round(g.measureText(s.slice(0, k.from)).width), x1 = pad + 1 + Math.round(g.measureText(s.slice(0, k.to)).width);
      const col = k.color || color, dark = col.map((v) => Math.max(0, Math.round(v * 0.055)));
      g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, H); g.clip();
      g.clearRect(x0, 0, x1 - x0, H);
      g.fillStyle = `rgb(${(outline || dark).join(",")})`;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(s, pad + 1 + dx, y + dy);
      g.fillStyle = `rgb(${col.join(",")})`;
      g.fillText(s, pad + 1, y);
      if (k.bold) g.fillText(s, pad + 2, y);
      if (k.underline) { const uy = y + Math.max(2, Math.round(scale * 1.5)); g.fillStyle = `rgb(${(outline || dark).join(",")})`; g.fillRect(x0, uy - 1, x1 - x0, scale + 2); g.fillStyle = `rgb(${col.join(",")})`; g.fillRect(x0, uy, x1 - x0, scale); }
      g.restore();
      c.marks.push({ x0, x1 });
    }
  }
  c.capTop = pad + 2 * scale;
  return c;
}

function canvasOf(w, h) {
  if (typeof document !== "undefined") { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  return new OffscreenCanvas(w, h);
}

// the UI files of the assets site (its latest.json "ui": the folder): fonts, sprites, the messages' texts
export async function loadUi(base, fetchImpl = (...a) => globalThis.fetch(...a)) {
  const root = new URL(base.endsWith("/") ? base : base + "/");
  const latest = await (await fetchImpl(new URL("latest.json", root).href, { cache: "no-cache" })).json();
  if (!latest.ui) throw new Error("no ui in latest.json");
  const dir = new URL(latest.ui, root);
  const [fonts, sprites, messages] = await Promise.all(["fonts.json", "sprites.json", "messages.json"]
    .map((f) => fetchImpl(new URL(f, dir).href).then((r) => r.json())));
  const img = (name) => new Promise((ok, bad) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = bad; i.src = new URL(name, dir).href; });
  const atlases = Object.fromEntries(await Promise.all(Object.keys(fonts).map(async (n) => [n, await img(`font_${n}.png`)])));
  // the spell table (the hotbar): optional, an older assets site has none
  const spells = await fetchImpl(new URL("spells.json", dir).href).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  // the items' names and icons (the inventory): optional too
  const items = await fetchImpl(new URL("items.json", dir).href).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  // the icons' atlas (spells, the professions' sprites, the equipment slots' silhouettes): optional, an older site has none
  const icons = await fetchImpl(new URL("icons.json", dir).href).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  // the desktop's banned-word lists for the house family name: optional, an older site has none (no filter then)
  const bannedWords = await fetchImpl(new URL("bannedwords.json", dir).href).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  // the mouse pointer's pictures and hot spots: optional, an older site has none (the system's arrow then)
  const cursors = await fetchImpl(new URL("cursors.json", dir).href).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  // the HUD's own pictures (the skill bar's padlock, the Blood Night's moons): their own folder, optional (an older site
  // has none: the page draws its own stand-ins)
  const hud = latest.hud ? new URL(latest.hud, root) : null;
  return { dir: dir.href, font: new PixelFont(fonts, atlases), sprites, messages, spells, items, bannedWords, cursors,
    hudSprite: (n) => (hud ? new URL(`${n}.png`, hud).href : null),
    // (an item's picture; a stack's count picks among the pictures of an item that has several: world/items.js)
    sprite: (n) => new URL(`${n}.png`, dir).href, itemIcon: (t, count = 1) => { const i = countPicture(items, t, count); return new URL(i == null ? `items/${t}.png` : `items/${t}_${i}.png`, dir).href; },
    icon: icons ? (group, key) => iconEl(icons, new URL("icons.png", dir).href, group, key) : () => null,
    // the raw index (null: an older site), and one rect of it as an element (the players' symbols are lists)
    icons, iconAt: icons ? (group, rect) => rectEl(icons, new URL("icons.png", dir).href, group, rect) : () => null };
}

// one icon of the atlas as an element (null when the atlas has none): a span showing the rect of icons.png at a whole
// number of screen pixels per sprite pixel (--icon-k, 2 by default: style.css sets it per place), nearest-neighbour
// group: "spells" (key: the spell type), "sprites" (the client's sprite name), "slots" (the paper doll's slot key)
export function iconEl(icons, url, group, key) {
  return rectEl(icons, url, group, icons?.[group]?.[String(key)]);
}
export function rectEl(icons, url, group, r) {
  if (!Array.isArray(r) || r.length !== 4) return null;
  const el = document.createElement("span");
  el.className = `og-icon og-icon-${group}`;
  const st = el.style;
  st.setProperty("--iw", r[2]); st.setProperty("--ih", r[3]);
  st.setProperty("--ix", r[0]); st.setProperty("--iy", r[1]);
  st.setProperty("--aw", icons.size[0]); st.setProperty("--ah", icons.size[1]);
  st.backgroundImage = `url("${url}")`;
  return el;
}
