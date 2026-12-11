// The world's XP bonus icon, in the HUD's row of status icons after the game's own: "XP" in gold with a green arrow up,
// on the row's 11 x 12 tile. Its tooltip: the server's headline in the page's language (else English, else "+N% XP"),
// then the window's end in the PC's own time. It shows while the server says a window is on and the PC's clock is
// before its end: nothing here counts down on its own.
// The server decides all of it (net/worldbonusrec.js reads its record); this file turns that into the picture and the
// lines. Pure: no page, no canvas (the data URL alone draws on one).
import { XP_BONUS_WORDS, wordsFor } from "../ui/words.js";

const fill = (s, ...a) => String(s).replace(/\{(\d)\}/g, (_, i) => String(a[+i] ?? ""));
const two = (n) => String(n).padStart(2, "0");

// a Unix time (s) -> "DD/MM HH:MM" in the PC's own time zone
export function untilText(until) {
  const d = new Date(until * 1000);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

// the world's bonus (state.js's xpBonus: {pct, until, text}; null: none) and the time now (ms) -> null (no icon), or
// {key, title, lines: [text...]}
export function xpBonusModel(b, lang = "en", now = Date.now()) {
  if (!b || !(b.pct > 0)) return null;
  if (b.until != null && now >= b.until * 1000) return null;
  const W = wordsFor(XP_BONUS_WORDS, lang) || XP_BONUS_WORDS.en;
  const title = b.text?.[lang] || b.text?.en || fill(W.headline, b.pct);
  return { key: "xpBonus", title, lines: b.until != null ? [fill(W.until, untilText(b.until))] : [] };
}

// ---- the picture: one letter a pixel, in the game's interface colours (the party bonus icon's tile and palette)
const PAL = {
  // the tile: its outline, top light, fill, bottom shadow; the symbol's black outline
  A: [30, 23, 18], B: [92, 92, 92], D: [55, 55, 55], C: [17, 14, 14], O: [8, 8, 10],
  // the letters' golds, light to dark
  J: [242, 229, 161], K: [255, 170, 50], L: [240, 105, 35], M: [170, 80, 30],
  // the arrow's greens: outline, fill, lights, its white tip
  p: [10, 80, 45], q: [15, 165, 105], l: [110, 215, 120], k: [200, 245, 150], E: [217, 227, 242],
};
const GRID = [
  ".AAAAAAAAA.",
  "OOOOOOOOBBA",
  "OJOJOJJOOBA",
  "OKOKOKOKODA",
  "OOKOOKKOODA",
  "OLOLOLOODDA",
  "OLOLOMODDDA",
  "OOOOOOODpDA",
  "ADDDDDDpEpC",
  "ADDDDDplqkp",
  "CAAAAApqpqp",
  ".CCCCCppCpp",
];
export const XP_ICON_W = 11, XP_ICON_H = 12;

// the icon's pixels: {w, h, data: RGBA bytes, row by row} (a clear pixel: alpha 0)
export function xpBonusPixels() {
  const data = new Uint8ClampedArray(XP_ICON_W * XP_ICON_H * 4);
  GRID.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = PAL[ch];
    if (c) data.set([c[0], c[1], c[2], 255], (y * XP_ICON_W + x) * 4);
  }));
  return { w: XP_ICON_W, h: XP_ICON_H, data };
}

// the icon as a data URL (a browser: a canvas), for the HUD row's icon element; made once
let url = null;
export function xpBonusDataUrl(doc = globalThis.document) {
  if (url) return url;
  const p = xpBonusPixels(), c = doc.createElement("canvas");
  c.width = p.w; c.height = p.h;
  const g = c.getContext("2d"), im = g.createImageData(p.w, p.h);
  im.data.set(p.data);
  g.putImageData(im, 0, 0);
  return (url = c.toDataURL("image/png"));
}
