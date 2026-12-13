// What is said aloud over its speaker's head (say, yell, whisper), as the desktop draws it: no box. A dim line names the
// speaker ("Name says:"), and under it the words in the speech's colour with the font's thin dark outline, wrapped at
// WRAP_PX font pixels and centred; the last row sits just over the name plate (it overlaps the plate's top, as the
// desktop's does) and more rows grow upward. It keeps its size on the screen at any zoom, as the name plates do. No DOM
// here (the scene draws it: view/scene.js setBubble); the tests read the timing and the wrapping.
//
// Measured on the desktop (1600x900, a font pixel 2 screen pixels): the rows 9 font pixels apart, the speaker's line 11
// over the first row, the last row's capitals 3 over the name's; "The quick brown fox jumps" (110 wide) stays on one
// row and a row that would reach 117 wraps. How long it stays: 3 letters ~3.3 s, 20 ~3.4 s, 106 ~6.2 s (the line below
// fits those within the measurement's 0.5 s). Several lines from one speaker stack (the page's own: the desktop's rule
// for a second line while the first still shows is not measured).

import { hasCjk } from "./cjk.js";
import { cjkRows } from "./wrap.js";

export const BASE_S = 3.1, PER_CHAR_S = 0.0275, MAX_S = 9, MAX_LINES = 3, WRAP = 26;
export const WRAP_PX = 115, LINE_PX = 9, HEAD_GAP_PX = 11, OVER_NAME_PX = 3;
export const SAY_RGB = [255, 230, 90], HEAD_RGB = [191, 179, 109];   // the desktop's say colour over a head, and its speaker line's

// a line cut at spaces to rows of at most `width` characters (a longer word is cut where it stands)
export function wrapText(text, width = WRAP) {
  const rows = [];
  let row = "";
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    while (word.length > width) {
      if (row) { rows.push(row); row = ""; }
      rows.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (!row) row = word;
    else if (row.length + 1 + word.length <= width) row += ` ${word}`;
    else { rows.push(row); row = word; }
  }
  if (row) rows.push(row);
  return rows;
}

export const stay = (text) => Math.min(MAX_S, BASE_S + PER_CHAR_S * String(text).length);

export class BubbleStack {
  constructor() { this.by = new Map(); }   // speaker id -> [{text, kind, until}]
  add(id, text, kind, now) {
    const list = this.by.get(id) || [];
    list.push({ text, kind, until: now + stay(text) });
    while (list.length > MAX_LINES) list.shift();
    this.by.set(id, list);
  }
  // the lines still showing for `id` at `now` (oldest first), the expired dropped
  active(id, now) {
    const list = (this.by.get(id) || []).filter((l) => l.until > now);
    if (list.length) this.by.set(id, list); else this.by.delete(id);
    return list;
  }
  ids() { return [...this.by.keys()]; }
}

// a line cut at spaces to rows at most `max` wide, by a measure of its own (width(s) -> font pixels); a word wider
// than a row is cut where it stands. A line with Chinese also breaks between Chinese characters (ui/wrap.js).
export function wrapWidth(text, width, max = WRAP_PX) {
  if (hasCjk(text)) return cjkRows(String(text).replace(/\s+/g, " ").trim(), max, width);
  const rows = [];
  let row = "";
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    while (width(word) > max && word.length > 1) {
      let n = word.length - 1;
      while (n > 1 && width(word.slice(0, n)) > max) n--;
      if (row) { rows.push(row); row = ""; }
      rows.push(word.slice(0, n));
      word = word.slice(n);
    }
    if (!row) row = word;
    else if (width(`${row} ${word}`) <= max) row += ` ${word}`;
    else { rows.push(row); row = word; }
  }
  if (row) rows.push(row);
  return rows;
}

// the rows of a speaker's lines and where each one's capitals start, top down, in font pixels: [{text, kind, head, y}]
// (head: the speaker's line). lines: [{text, kind}] oldest first; width(s) -> font pixels
export function bubbleRows(lines, width, head = null) {
  const rows = [];
  let y = 0;
  if (head) { rows.push({ text: head, kind: lines[0]?.kind || "say", head: true, y }); y += HEAD_GAP_PX; }
  for (const l of lines) for (const r of wrapWidth(l.text, width)) { rows.push({ text: r, kind: l.kind, head: false, y }); y += LINE_PX; }
  return rows;
}

// the speech as one picture, no box: each row in the game's pixel font, centred. colors: ui/chat.js COLORS (a say is
// the desktop's own yellow over a head); scale: screen pixels a font pixel; head: the speaker's line ("Name says:").
// The canvas carries .lastCap: where its last row's capitals start (the scene hangs it by that over the name plate)
export function composeBubble(font, lines, colors, { scale = 2, head = null } = {}) {
  // (a row with Chinese: measured as its picture is drawn, in font pixels; the pixel font has no width for it)
  const measure = (s) => (hasCjk(s) && font.textWidth ? font.textWidth(s, { font: "ApogeaLong", scale }) / scale : font.width(s, "ApogeaLong", 1));
  const rows = bubbleRows(lines, measure, head);
  const dim = (c) => c.map((v) => Math.round(v * 0.75));
  const tint = (r) => { const c = r.kind === "say" ? SAY_RGB : colors[r.kind] || SAY_RGB; return r.head ? (r.kind === "say" ? HEAD_RGB : dim(c)) : c; };
  const pics = rows.map((r) => font.text(r.text, { font: "ApogeaLong", scale, color: tint(r) }));
  const cap = (p) => p.capTop ?? 2 + 2 * scale;   // (where the capitals start in a row's own canvas)
  const top = Math.max(0, ...pics.map(cap));
  const w = Math.max(1, ...pics.map((p) => p.width));
  const last = rows.length - 1;
  const h = rows[last].y * scale + top - cap(pics[last]) + pics[last].height;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  rows.forEach((r, i) => g.drawImage(pics[i], Math.round((w - pics[i].width) / 2), r.y * scale + top - cap(pics[i])));
  c.lastCap = rows[last].y * scale + top;
  return c;
}
