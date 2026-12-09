// The map's signs and tombstones, no DOM: where they stand and what they say (world/signs.data.js, from the game's own
// map data), and the lines the desktop shows by the mouse over one:
//   a sign:      "The sign reads:" / its text / "[right-click to add to map]"
//   a tombstone: "It is written in the tombstone:" / its text
// in the game's own words and colours. A signpost's leading arrow (< or >) is not part of what it says. A sign's right
// click, from next to it (the desktop walks there first), adds to the player's map the places the sign names: the
// game's own map places (each its title, cell and symbol; the Temple signpost of Basile adds "Basile's Temple" at the
// temple, not a mark at the sign). One new place: "A new location has been added to your map." in the middle of the
// screen; several: "New locations have been added..."; none new, or a sign that names none: the lower line "No
// tracks to add!". Nothing goes to the server.
import { SIGNS, SIGN_TEXTS, SIGN_PT, SIGN_ES, SIGN_ZH, SIGN_TRACKS, TRACKS, TRACK_PT, TRACK_ES, TRACK_ZH } from "./signs.data.js";

export const SIGN = 0, TOMB = 1;
export const SIGN_REACH = 1.5;   // cells (on x and z) a sign is used from; farther, the walk comes first
export const HEAD_RGB = "#DAE0EA", TEXT_RGB = "#FFDFDA";
export const WORDS = {
  en: { reads: "The sign reads:", add: "[right-click to add to map]", tomb: "It is written in the tombstone:", added: "A new location has been added to your map.",
    addedMany: "New locations have been added to your map.", noTracks: "No tracks to add!" },
  pt: { reads: "A placa diz:", add: "[clique direito para adicionar ao mapa]", tomb: "Está escrito na lápide:", added: "Uma nova localização foi adicionada ao seu mapa.",
    addedMany: "Novas localizações foram adicionadas ao seu mapa.", noTracks: "Nenhum rastro para adicionar!" },
  es: { reads: "El letrero dice:", add: "[clic derecho para agregar al mapa]", tomb: "En la lápida está escrito:", added: "Se agregó una nueva ubicación a tu mapa.",
    addedMany: "Se agregaron nuevas ubicaciones a tu mapa.", noTracks: "¡No hay marcas para agregar!" },
  zh: { reads: "告示牌上写着：", add: "[右键添加到地图]", tomb: "墓碑上写着：", added: "地图上新增了一个地点。",
    addedMany: "地图上新增了一些地点。", noTracks: "没有可添加的标记！" },
};
const TR = { pt: SIGN_PT, es: SIGN_ES, zh: SIGN_ZH }, PLACE_TR = { pt: TRACK_PT, es: TRACK_ES, zh: TRACK_ZH };

let LIST = null;
// {x, y, z, kind, text: the text's index, row: its row in the data (the places it adds go by it)}
export const signList = (rows = SIGNS) => rows.map(([x, y, z, kind, text], row) => ({ x, y, z, kind, text, row }));
const signs = () => (LIST ||= signList());
export const signsNear = (p, r = 12, list = signs()) =>
  list.filter((s) => Math.abs(s.x - p.x) <= r && Math.abs(s.z - p.z) <= r && Math.abs(s.y - p.y) < 3);
// what it says in a language (the game's translation, else its own words), the signpost's arrow left out
// (the desktop drops a sign's first letter whenever its text holds a < or a > at all: the arrows stand first)
export const withoutArrow = (text) => (/[<>]/.test(String(text)) ? String(text).slice(1) : String(text));
export function signText(s, lang = "en", texts = SIGN_TEXTS, tr = TR) {
  const own = texts[s.text];
  const said = tr[lang]?.[String(s.text)] ?? own ?? "";
  return s.kind === TOMB ? said : withoutArrow(said);   // (a tombstone's text is written whole)
}
// the lines by the mouse: [{parts: [{text, color}]}] (ui/tooltip.js draws them)
export function signLines(s, lang = "en", texts = SIGN_TEXTS, tr = TR) {
  const W = WORDS[lang] || WORDS.en, line = (text, color) => ({ parts: [{ text, color }] });
  const said = signText(s, lang, texts, tr).split("\n");
  // (a tombstone's lines carry no colour of their own: the box's)
  if (s.kind === TOMB) return [line(W.tomb), ...said.map((t) => line(t))];
  return [line(W.reads, HEAD_RGB), ...said.map((t) => line(t, TEXT_RGB)), line(W.add, HEAD_RGB)];
}
export const signInReach = (s, me, reach = SIGN_REACH) =>
  Math.max(Math.abs(s.x - me.x), Math.abs(s.z - me.z)) <= reach && Math.abs(me.y - (s.y - 0.2)) < 3;
// the map places a sign adds: [{id (the game's own place number: the same place from two signs, or from an NPC, is one
// note), title (in the language), pos: [x, y, z], symbol}]; none for a sign that names no place, or a tombstone
export function signPlaces(s, lang = "en", byRow = SIGN_TRACKS, places = TRACKS, tr = PLACE_TR) {
  if (!s || s.kind !== SIGN) return [];
  return (byRow[String(s.row)] || []).filter((id) => places[String(id)]).map((id) => {
    const [title, x, y, z, symbol] = places[String(id)];
    return { id: String(id), title: tr[lang]?.[String(id)] ?? title, pos: [x, y, z], symbol };
  });
}
// what a sign's click does, given which places the map already has (has(id)): {add: the new places, say: "central" |
// "lower", text}
export function signClick(s, lang, has, byRow = SIGN_TRACKS, places = TRACKS, tr = PLACE_TR) {
  const W = WORDS[lang] || WORDS.en, add = signPlaces(s, lang, byRow, places, tr).filter((p) => !has(p.id));
  if (!add.length) return { add, say: "lower", text: W.noTracks };
  return { add, say: "central", text: add.length === 1 ? W.added : W.addedMany };
}
