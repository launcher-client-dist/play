// Speech bubbles over heads for say, yell and whisper: what is said stays above its speaker for a few seconds, the
// newest line lowest-first stacking up as several come. No DOM here (the scene draws them: view/scene.js setBubble);
// the tests read the timing and the wrapping.
//
// The game's exact timing is not in our notes: the stay here is an approximation (BASE_S plus PER_CHAR_S a character,
// at most MAX_S), the stack three lines high.

export const BASE_S = 3.5, PER_CHAR_S = 0.05, MAX_S = 9, MAX_LINES = 3, WRAP = 26;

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

// the stack as one picture: each line wrapped, in the game's pixel font in its kind's colour, on a dark pad
// (lines: [{text, kind}] oldest first; colors: ui/chat.js COLORS)
export function composeBubble(font, lines, colors) {
  const rows = [];
  for (const l of lines) for (const r of wrapText(l.text)) rows.push(font.text(r, { font: "ApogeaLong", scale: 2, color: colors[l.kind] || colors.say }));
  const pad = 6, gap = -6;   // (the text canvases keep padding of their own: rows sit closer than their height)
  const w = Math.max(...rows.map((r) => r.width)) + 2 * pad;
  const h = rows.reduce((n, r) => n + r.height + gap, 0) - gap + 2 * pad;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(10,12,16,0.72)";
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(255,255,255,0.25)";
  g.strokeRect(0.5, 0.5, w - 1, h - 1);
  let y = pad;
  for (const r of rows) { g.drawImage(r, Math.round((w - r.width) / 2), y); y += r.height + gap; }
  return c;
}
