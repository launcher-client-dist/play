// The map's signs and tombstones, no DOM: where they stand and what they say (world/signs.data.js, from the game's own
// map data), and the lines the desktop shows by the mouse over one:
//   a sign:      "The sign reads:" / its text / "[right-click to add to map]"
//   a tombstone: "It is written in the tombstone:" / its text
// in the game's own words and colours. A signpost's leading arrow (< or >) is not part of what it says. A sign's right
// click, from next to it (the desktop walks there first), adds the place to the player's map and says so in the
// middle of the screen; nothing goes to the server.
import { SIGNS, SIGN_TEXTS, SIGN_PT, SIGN_ES } from "./signs.data.js";

export const SIGN = 0, TOMB = 1;
export const SIGN_REACH = 1.5;   // cells (on x and z) a sign is used from; farther, the walk comes first
export const HEAD_RGB = "#DAE0EA", TEXT_RGB = "#FFDFDA";
export const WORDS = {
  en: { reads: "The sign reads:", add: "[right-click to add to map]", tomb: "It is written in the tombstone:", added: "A new location has been added to your map." },
  pt: { reads: "A placa diz:", add: "[clique direito para adicionar ao mapa]", tomb: "Está escrito na lápide:", added: "Uma nova localização foi adicionada ao seu mapa." },
  es: { reads: "El letrero dice:", add: "[clic derecho para agregar al mapa]", tomb: "En la lápida está escrito:", added: "Se agregó una nueva ubicación a tu mapa." },
};
const TR = { pt: SIGN_PT, es: SIGN_ES };

let LIST = null;
// {x, y, z, kind, text: the text's index}
export const signList = (rows = SIGNS) => rows.map(([x, y, z, kind, text]) => ({ x, y, z, kind, text }));
const signs = () => (LIST ||= signList());
export const signsNear = (p, r = 12, list = signs()) =>
  list.filter((s) => Math.abs(s.x - p.x) <= r && Math.abs(s.z - p.z) <= r && Math.abs(s.y - p.y) < 3);
// what it says in a language (the game's translation, else its own words), the signpost's arrow left out
export const withoutArrow = (text) => String(text).replace(/^[<>]/, "");
export function signText(s, lang = "en", texts = SIGN_TEXTS, tr = TR) {
  const own = texts[s.text];
  return withoutArrow(tr[lang]?.[String(s.text)] ?? own ?? "");
}
// the lines by the mouse: [{parts: [{text, color}]}] (ui/tooltip.js draws them)
export function signLines(s, lang = "en", texts = SIGN_TEXTS, tr = TR) {
  const W = WORDS[lang] || WORDS.en, line = (text, color) => ({ parts: [{ text, color }] });
  const body = signText(s, lang, texts, tr).split("\n").map((t) => line(t, TEXT_RGB));
  return s.kind === TOMB ? [line(W.tomb, HEAD_RGB), ...body] : [line(W.reads, HEAD_RGB), ...body, line(W.add, HEAD_RGB)];
}
export const signInReach = (s, me, reach = SIGN_REACH) =>
  Math.max(Math.abs(s.x - me.x), Math.abs(s.z - me.z)) <= reach && Math.abs(me.y - (s.y - 0.2)) < 3;
// the note a sign leaves on the map: its place and what it says (its key: one a sign, however often it is clicked)
export const signNote = (s, lang = "en") => ({ id: `sign:${s.x},${s.y},${s.z}`, title: signText(s, lang).split("\n")[0], pos: [s.x, s.y, s.z] });
