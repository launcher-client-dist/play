// Outfit pieces (stage 1 of the outfit by pieces): the two records and the page's lines, byte for byte as the server's codec writes
// them. This file is the only place that knows their bytes; importing it is what makes the page read them. A server sends them only
// to a page that said the hello, so an older page never sees them.
//   OutfitPieces (0x4F57, to every page that shows the player): u8 version (1), u32 the player (its id, as its appear names it),
//     u16 the outfit (actor type) these pieces are for, u8 n (0..5), n x (u8 slot 1..15, u16 piece id). n 0: no addon piece.
//     The body (slot 0, Corpo) is never in it: it is CreatureOutfit's level byte, as before.
//   OutfitPieceList (0x4F58, to the window's owner: after "pieces open", after a change, after the team changes the table):
//     u8 version (1), u8 flags (bit 0 the team's list: hidden pieces in it, bit 1 a change costs no charge), u16 charges left,
//     u16 n, n x (u16 piece id, u8 slot, u8 state (0 everyone's, 1 locked until owned, 2 hidden: the team's only), u8 owned,
//     u8 worn, u16 outfit (0: every outfit), u8 bodies (bit 0 male, bit 1 female), u8 level (slot 0: the body's level 1..3),
//     u8 hair (the hair the piece hides: bit 0 fringe, bit 1 top, bit 2 nape, bit 3 sides; 0 none), T8 name, T8 how to unlock) in the hello's language.
// The version is read first: a record of a version the page does not know is left alone, whatever its length.
// The lines, on the mounts' speak type: "pieces hello 1 <en|pt|es|zh>" once a login; "pieces open" and "pieces close" with the
// window; "pieces wear <outfit> <slot>:<piece> ..." on Done, right before the CreatureOutfit request (15) that it goes with.
import { registerServer, speakRequest } from "./records.js";

export const TAG_OUTFIT_PIECES = 0x4f57;
export const TAG_OUTFIT_PIECE_LIST = 0x4f58;
export const PIECES_VERSION = 1;
export const PIECES_SPEAK = 201;   // the mounts' speak type (never shown, never relayed)
export const PIECE_STATE = { everyone: 0, locked: 1, hidden: 2 };
export const LIST_TEAM = 1, LIST_FREE = 2;   // the list's flags
export const HAIR = { fringe: 1, top: 2, nape: 4, sides: 8 };   // a piece's hair bits
const LANGS = new Set(["en", "pt", "es", "zh"]);

const dec = new TextDecoder();
const t8 = (r) => { const n = r.u8(); return dec.decode(r.take(n)); };

// -> {type: "OutfitPieces", entityId, actorType, pieces: [[slot, piece], ...]}, or {type, unknown: true}
export function readOutfitPieces(r) {
  const version = r.u8();
  if (version !== PIECES_VERSION) { r.take(r.left()); return { type: "OutfitPieces", unknown: true, version }; }
  const entityId = r.u32(), actorType = r.u16(), pieces = [];
  for (let n = r.u8(); n > 0; n--) pieces.push([r.u8(), r.u16()]);
  return { type: "OutfitPieces", entityId, actorType, pieces };
}

// -> {type: "OutfitPieceList", team, free, charges, pieces: [{id, slot, state, owned, worn, actor, bodies, level, hair, name, how}]}
export function readOutfitPieceList(r) {
  const version = r.u8();
  if (version !== PIECES_VERSION) { r.take(r.left()); return { type: "OutfitPieceList", unknown: true, version }; }
  const flags = r.u8(), charges = r.u16(), pieces = [];
  for (let n = r.u16(); n > 0; n--) {
    pieces.push({ id: r.u16(), slot: r.u8(), state: r.u8(), owned: r.u8() === 1, worn: r.u8() === 1, actor: r.u16(), bodies: r.u8(),
      level: r.u8(), hair: r.u8(), name: t8(r), how: t8(r) });
  }
  return { type: "OutfitPieceList", team: !!(flags & LIST_TEAM), free: !!(flags & LIST_FREE), charges, pieces };
}
registerServer(TAG_OUTFIT_PIECES, readOutfitPieces);
registerServer(TAG_OUTFIT_PIECE_LIST, readOutfitPieceList);

export const piecesLang = (lang) => (LANGS.has(lang) ? lang : "en");
export const piecesHello = (lang) => speakRequest(PIECES_SPEAK, `pieces hello ${PIECES_VERSION} ${piecesLang(lang)}`);
export const piecesOpen = () => speakRequest(PIECES_SPEAK, "pieces open");
export const piecesClose = () => speakRequest(PIECES_SPEAK, "pieces close");
// Done's line: the outfit and every addon slot the window shows, "<slot>:<piece>" (0: empty)
export function wearText(actorType, slots) {
  const pairs = [...slots].filter(([s]) => s >= 1 && s <= 15).sort((a, b) => a[0] - b[0]).map(([s, p]) => `${s}:${p | 0}`);
  return `pieces wear ${actorType | 0}${pairs.length ? " " + pairs.join(" ") : ""}`;
}
export const piecesWear = (actorType, slots) => speakRequest(PIECES_SPEAK, wearText(actorType, slots));
// "pieces apply <outfit> 1:<p> .. 5:<p>": the same arguments and checks as wear, worn and applied at once with no 15 (one
// Outfit Change charge, staff as today): Done when only addon pieces changed (the same outfit, level and colours as worn)
export const applyText = (actorType, slots) => wearText(actorType, slots).replace(/^pieces wear /, "pieces apply ");
export const piecesApply = (actorType, slots) => speakRequest(PIECES_SPEAK, applyText(actorType, slots));

// What the page keeps (world/state.js holds one): the addon pieces every player it shows wears, for the outfit named
export class WornPieces {
  constructor() { this.by = new Map(); }   // entity id -> {actorType, pieces: Map slot -> piece}
  apply(rec) {
    if (rec.type !== "OutfitPieces" || rec.unknown) return false;
    if (rec.pieces.length) this.by.set(rec.entityId, { actorType: rec.actorType, pieces: new Map(rec.pieces) });
    else this.by.delete(rec.entityId);
    return true;
  }
  // slot -> piece of entity `id` wearing outfit `actorType` (an empty map when it wears none, or for another outfit)
  of(id, actorType) {
    const w = this.by.get(id);
    return w && (actorType == null || w.actorType === actorType) ? w.pieces : new Map();
  }
  forget(id) { this.by.delete(id); }
}
