// Links in chat lines: which parts of a line are web links, and how the confirm window shows one. Pure (no DOM).
//
// The rules (the desktop's round uses the same ones):
// - Only http:// and https:// (any letter case) start a link; no other scheme ever does (javascript:, data:, file:...),
//   and a bare "www." or "site.com" is not guessed into one. The scheme must not be glued to a letter, digit or "_"
//   before it ("xhttps://a.com" is plain text).
// - A link runs until a space, a control or invisible character (line breaks, zero-width and right-to-left marks), a
//   quote (" ' `), < > \ { } | or ^. (A backslash ends it because browsers read it as "/": the host shown must be the
//   host opened.)
// - Then its end is trimmed: the punctuation . , ; : ! ? and a closing ) ] } that has no opening one inside the link
//   ("(see https://a.com/x)" -> "https://a.com/x"; "https://w.org/A_(b)" keeps its ")").
// - It must parse as an http(s) URL with a host, or it stays plain text.
// - The host is what the browser will open: after the last "@" of the part between "//" and the first / ? #, without
//   its port ("https://good.com@evil.com" opens evil.com). The confirm shows the whole link as typed (nothing cut)
//   with that host in bold, and below it the host as the browser reads it (an accented host shows its xn-- form there).
// - What opens is exactly the text shown, and only after the player says yes.
// - The confirm warns, in words, when the link has a name and "@" before its host (the part before "@" is not the site),
//   when the host is a number (an IP address, not a name), and when the host has letters outside A-Z (a look-alike
//   alphabet: the browser's xn-- form is the one on the Site line).
// - Links are only in what a player said aloud, yelled, whispered, wrote in a channel or in private (never in a name,
//   never in an NPC's lines, never in the game's own Event/system lines).
// - Only the first MAX_SCAN characters of a line are looked at (a line longer than the chat allows makes no more links).

const STOP = /[\s\p{C}"'`<>\\{}|^]/u;          // (\p{C}: control, format (bidi, zero-width), unassigned, private use)
const BEFORE_BAD = /[\p{L}\p{N}_]/u;
const TRAIL = new Set([".", ",", ";", ":", "!", "?"]);
const PAIRS = { ")": "(", "]": "[", "}": "{" };

export const MAX_SCAN = 1000;
const SPEECH = new Set(["say", "yell", "whisper", "channel", "private"]);
const count = (s, ch) => s.split(ch).length - 1;

// the end of a link that starts at `from` (the scheme's first letter), before its trim
function runEnd(text, from) {
  let i = from;
  for (const ch of text.slice(from)) { if (STOP.test(ch)) break; i += ch.length; }
  return i;
}

function trimEnd(s) {
  for (;;) {
    const last = s[s.length - 1];
    if (TRAIL.has(last)) { s = s.slice(0, -1); continue; }
    if (PAIRS[last] && count(s, last) > count(s, PAIRS[last])) { s = s.slice(0, -1); continue; }
    return s;
  }
}

// The host part of a link as typed: { start, end } (offsets in the link), or null
export function hostSpan(url) {
  const m = /^https?:\/\//i.exec(url);
  if (!m) return null;
  const a = m[0].length;
  let e = a;
  while (e < url.length && !"/?#".includes(url[e])) e++;
  const auth = url.slice(a, e), at = auth.lastIndexOf("@");
  const hs = a + at + 1;
  let he = e;
  if (url[hs] === "[") { const close = url.indexOf("]", hs); if (close > 0 && close < e) he = close + 1; }
  else { const colon = url.indexOf(":", hs); if (colon >= 0 && colon < e) he = colon; }
  return he > hs ? { start: hs, end: he } : null;
}

// The link if `s` is one by the rules (http/https, a host, parses): its URL object, else null
function parsed(s) {
  if (!hostSpan(s)) return null;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (!u.hostname) return null;
  return u;
}

// Every link in a line: [{ start, end, url }] (UTF-16 offsets into text; url = text.slice(start, end), as typed)
export function findLinks(text) {
  const out = [];
  if (typeof text !== "string" || !text) return out;
  if (text.length > MAX_SCAN) text = text.slice(0, MAX_SCAN);
  let i = 0;
  while (i < text.length) {
    const at = text.slice(i).search(/https?:\/\//i);
    if (at < 0) break;
    const start = i + at;
    const prev = [...text.slice(Math.max(0, start - 2), start)].pop() || "";   // (the character before: a surrogate pair whole)
    if (BEFORE_BAD.test(prev)) { i = start + 1; continue; }
    const url = trimEnd(text.slice(start, runEnd(text, start)));
    if (parsed(url)) { out.push({ start, end: start + url.length, url }); i = start + url.length; }
    else i = start + 1;
  }
  return out;
}

// What the confirm window shows for a link: the link cut around its host (before + host + after === url, the host to
// draw in bold) and the host as the browser reads it (real). null when it is not a link by the rules.
export function linkParts(url) {
  const u = parsed(url);
  if (!u) return null;
  const h = hostSpan(url);
  const host = url.slice(h.start, h.end), real = u.hostname;
  const warn = {
    userinfo: url.slice(0, h.start).includes("@"),
    ip: /^\d{1,3}(\.\d{1,3}){3}$/.test(real) || real.startsWith("["),
    alphabet: /[^!-~]/.test(host) || real.split(".").some((p) => p.startsWith("xn--")),
  };
  return { url, before: url.slice(0, h.start), host, after: url.slice(h.end), real, warn };
}

// The links of a chat line ({kind, from, text, npc, talk}): only in what a player said (SPEECH kinds, a speaker, not an
// NPC, not a talk), offsets into its text
export function lineLinks(l) {
  if (!l || !SPEECH.has(l.kind) || !l.from || l.npc || l.talk) return [];
  return findLinks(l.text);
}

// The links of a line placed on its wrapped rows (ui/wrap.js: rows are the line's words, each extra space dropped, a long
// word cut between letters; a line break starts a row of its own): per row, [{ from, to, url }] in that row's offsets.
// Every piece of a link cut over rows opens the whole link. Any other range of the line ({ start, end, color, underline?,
// bold? }: a coloured piece, a mention) is placed the same way, its colour and style kept.
export function linksOnRows(full, rows, links) {
  if (!links.length) return rows.map(() => []);
  let p = 0;
  return rows.map((row) => {
    const at = [];   // the line's offset of each of the row's UTF-16 units
    for (let k = 0; k < row.length; k++) {
      while (p < full.length && full[p] !== row[k] && (full[p] === " " || full[p] === "\n")) p++;
      at.push(p); p++;
    }
    const pieces = [];
    for (const l of links) {
      let from = -1, to = -1;
      for (let k = 0; k < at.length; k++) if (at[k] >= l.start && at[k] < l.end) { if (from < 0) from = k; to = k + 1; }
      if (from >= 0) pieces.push(l.url == null ? { from, to, color: l.color, ...(l.underline ? { underline: true } : {}), ...(l.bold ? { bold: true } : {}) } : { from, to, url: l.url });
    }
    return pieces;
  });
}
