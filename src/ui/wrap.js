import { hasCjk, isCjk } from "./cjk.js";

// Word wrap for the chat's picture lines: a line is cut into rows that each fit `max` px (widthOf(row) <= max), at the
// spaces; a word longer than a row breaks between its letters. The pieces joined back (rows.join(" ") for the cut
// spaces) are the line. A line with Chinese in it also breaks between two Chinese characters (Chinese has no spaces),
// never before a closing mark (，。！？…) nor after an opening one (（《「); each row is then a piece of the line as it
// stands. Pure: widthOf is the font's measure.
export function wrapRows(text, max, widthOf) {
  if (!(max >= 40) || widthOf(text) <= max) return [text];   // (no room measured, as a hidden chat: leave the line whole)
  if (hasCjk(text)) return cjkRows(text, max, widthOf);
  const rows = [];
  let cur = "";
  const flush = () => { if (cur) rows.push(cur); cur = ""; };
  for (const word of text.split(" ")) {
    if (!word) continue;
    const joined = cur ? `${cur} ${word}` : word;
    if (widthOf(joined) <= max) { cur = joined; continue; }
    flush();
    if (widthOf(word) <= max) { cur = word; continue; }
    for (const ch of word) {   // a word wider than a row: break it between letters
      if (cur && widthOf(cur + ch) > max) flush();
      cur += ch;
    }
  }
  flush();
  return rows.length ? rows : [text];
}

// the marks a row may not start with, and those it may not end with
const CLOSING = /[，。、！？；：）》」』】〉”’…·,.!?;:)\]%]/;
const OPENING = /[（《「『【〈“‘([]/;

// a line's unbreakable pieces, in order (joined, they are the line): a break after a space (the space stays with the
// piece before it) and between two characters when either is Chinese, but not before a closing mark nor after an
// opening one
export function breakUnits(text) {
  const chars = [...String(text)], out = [];
  let cur = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i], next = chars[i + 1];
    cur += ch;
    if (next === undefined) break;
    const afterSpace = ch === " " && next !== " ";
    const cjk = ch !== " " && next !== " " && (isCjk(ch) || isCjk(next)) && !CLOSING.test(next) && !OPENING.test(ch);
    if (afterSpace || cjk) { out.push(cur); cur = ""; }
  }
  if (cur) out.push(cur);
  return out;
}

// rows of at most `max` (widthOf) from the line's pieces; a piece wider than a row breaks between its letters. A row
// never ends with the space it was cut at.
export function cjkRows(text, max, widthOf) {
  const rows = [];
  let cur = "";
  const flush = () => { const r = cur.replace(/ +$/, ""); if (r) rows.push(r); cur = ""; };
  for (const u of breakUnits(text)) {
    if (widthOf((cur + u).replace(/ +$/, "")) <= max) { cur += u; continue; }
    flush();
    if (widthOf(u.replace(/ +$/, "")) <= max) { cur = u; continue; }
    for (const ch of u) {
      if (cur && widthOf((cur + ch).replace(/ +$/, "")) > max) flush();
      cur += ch;
    }
  }
  flush();
  return rows.length ? rows : [text];
}
