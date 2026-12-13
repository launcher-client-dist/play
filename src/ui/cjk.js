// Simplified Chinese on the page: its font, only when the page is in Chinese. The font is Noto Sans SC Regular (SIL Open
// Font License, src/fonts/OFL.txt) trimmed to the characters the game's Chinese texts use, as a web font limited to the
// CJK ranges: the game's own pixel fonts keep every Latin letter and digit, and a character neither has falls to the
// system's CJK fonts. Another language never declares the font, so the browser never fetches it.
// The canvas text (ui/font.js: name plates, chat, floating numbers) draws the Chinese runs with the same family list.

export const CJK_FAMILY = "OG Noto Sans SC";
// the system's Chinese fonts (macOS / iOS, Windows, Linux / Android), after ours
export const CJK_SYSTEM = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC"';
// the CJK blocks the font covers: radicals, CJK punctuation, the ideographs (extension A, the unified block, the
// compatibility block), the vertical and compatibility forms, the full-width forms; the curly quotes, the dots and the
// ellipsis Chinese lines use
export const CJK_RANGE = "U+2E80-2FDF, U+3000-303F, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FE10-FE1F, U+FE30-FE4F, U+FF00-FFEF, U+2018-2019, U+201C-201D, U+2026, U+00B7";
// a character drawn with the CJK font rather than a pixel font
export const isCjk = (ch) => /[⺀-⿟　-〿㐀-䶿一-鿿豈-﫿︐-︟︰-﹏＀-￯]/.test(ch);
export const hasCjk = (s) => /[⺀-⿟　-〿㐀-䶿一-鿿豈-﫿︐-︟︰-﹏＀-￯]/.test(String(s ?? ""));
// the font file (next to the page's sources)
export const CJK_FONT_URL = "src/fonts/noto-sans-sc-og.woff2";
// the font's Chinese drawn a little smaller than its em, so an ideograph stands as tall as the pixel font's capitals
// and descenders around it
export const CJK_SIZE_ADJUST = "88%";

let active = false;

// the @font-face rule (the font's url relative to the document)
export const fontFaceCss = (url = CJK_FONT_URL) =>
  `@font-face { font-family: "${CJK_FAMILY}"; src: url("${url}") format("woff2"); font-weight: 400; font-display: swap; ` +
  `unicode-range: ${CJK_RANGE}; size-adjust: ${CJK_SIZE_ADJUST}; }`;

// the page in `lang`: Chinese declares the font (once) and returns true; any other language declares nothing
export function useCjkFont(lang, doc = globalThis.document) {
  if (lang !== "zh" || !doc) return false;
  if (!doc.getElementById?.("og-cjk-font")) {
    const st = doc.createElement("style");
    st.id = "og-cjk-font";
    st.textContent = fontFaceCss();
    (doc.head || doc.documentElement).append(st);
  }
  active = true;
  return true;
}
export const cjkActive = () => active;
// tests: forget the page's choice
export const resetCjk = () => { active = false; };

// the canvas's family list for a Chinese run: ours first when the page is in Chinese, else the system's only
export const canvasFamilies = () => (active ? `"${CJK_FAMILY}", ${CJK_SYSTEM}, sans-serif` : `system-ui, ${CJK_SYSTEM}, sans-serif`);

// the font loaded (the canvas draws with what is there when it draws: a run drawn before would use the system's font).
// Resolves false when the page is not in Chinese or the browser cannot load it; never throws.
export async function cjkReady(doc = globalThis.document, sample = "中文") {
  if (!active || !doc?.fonts?.load) return false;
  try { return (await doc.fonts.load(`20px "${CJK_FAMILY}"`, sample)).length > 0; } catch { return false; }
}
