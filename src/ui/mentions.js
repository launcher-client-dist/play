// @mentions in chat lines: which parts of a player's line are an @word, and whether the line names the player's own
// character. Pure (no DOM): ui/chatbox.js draws them.
//
// The rules (the desktop client uses the same ones):
// - A mention is "@" then one or more of A-Z, a-z, 0-9, "_" or "-".
// - The character before the "@" must not be a letter or digit of any alphabet, "_" or "-" ("joao@gmail.com" is plain
//   text).
// - An "@" inside a web link (ui/links.js) is never a mention, nor one inside a word (between spaces) that holds "://"
//   (an address with an "@" in it, even one that is not a link).
// - Every mention is drawn white and underlined. The player's own character name after the "@" (any letter case, the
//   character after it not a letter, digit, "_" or "-"; a name with a space in it is matched whole: "@Ana Lu") is drawn
//   gold, bold and underlined, and the whole line is marked (a band and a bar on its left). On the player's own lines
//   it is a plain white mention and the line is not marked.
// - Only what a player said aloud, yelled, whispered, wrote in a channel or in private has mentions (never a name, an
//   NPC's lines or the game's own Event/system lines).
import { findLinks, MAX_SCAN } from "./links.js";

export const MENTION = [255, 255, 255];        // any @word
export const MENTION_ME = [255, 214, 102];     // the player's own name
const WORD = /[A-Za-z0-9_-]/;
const GLUED = /[\p{L}\p{N}_-]/u;   // (before the "@", and after the player's own name: any alphabet)
const SPEECH = new Set(["say", "yell", "whisper", "channel", "private"]);

// the length of the word after an "@" at `at` (0: none)
function wordLen(text, at) {
  let e = at + 1;
  while (e < text.length && WORD.test(text[e])) e++;
  return e - at - 1;
}

// the player's own name right after the "@" at `at`, whole (any letter case), and not glued to more letters
function ownAt(text, at, me) {
  if (!me) return 0;
  const s = text.slice(at + 1, at + 1 + me.length);
  if (s.length !== me.length || s.toLowerCase() !== me.toLowerCase()) return 0;
  const next = text.codePointAt(at + 1 + me.length);
  if (next != null && GLUED.test(String.fromCodePoint(next))) return 0;
  return me.length;
}

// whether the word (between whitespace) around offset i holds "://"
function inAddress(text, i) {
  let a = i, b = i;
  while (a > 0 && !/\s/.test(text[a - 1])) a--;
  while (b < text.length && !/\s/.test(text[b])) b++;
  return text.slice(a, b).includes("://");
}

// Every mention in a text: [{ start, end, me }] (UTF-16 offsets; the "@" included); me: the player's own name
export function findMentions(text, me = null) {
  const out = [];
  if (typeof text !== "string" || !text.includes("@")) return out;
  if (text.length > MAX_SCAN) text = text.slice(0, MAX_SCAN);
  const links = findLinks(text);
  const inLink = (i) => links.some((k) => i >= k.start && i < k.end);
  for (let i = text.indexOf("@"); i >= 0; i = text.indexOf("@", i + 1)) {
    if (inLink(i) || inAddress(text, i)) continue;
    const before = [...text.slice(Math.max(0, i - 2), i)].pop();   // (the whole character before it, a surrogate pair too)
    if (before && GLUED.test(before)) continue;
    const own = ownAt(text, i, me);
    const n = own || wordLen(text, i);
    if (!n) continue;
    out.push({ start: i, end: i + 1 + n, me: !!own });
    i += n;
  }
  return out;
}

// A chat line's mentions: { marks: [{ start, end, color, underline, bold }] (offsets in l.text), mine } where mine says the
// line names the player's own character and is not the player's own line. me: the player's character name
export function lineMentions(l, me) {
  if (!l || !SPEECH.has(l.kind) || !l.from || l.npc || l.talk) return { marks: [], mine: false };
  const own = !!l.own || (!!me && l.from === me);
  const found = findMentions(l.text, own ? null : me);
  return {
    marks: found.map((m) => (m.me ? { start: m.start, end: m.end, color: MENTION_ME, underline: true, bold: true }
      : { start: m.start, end: m.end, color: MENTION, underline: true })),
    mine: found.some((m) => m.me),
  };
}
