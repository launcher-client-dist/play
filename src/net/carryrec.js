// What a player carries in both hands (a present from a sleigh, carried to a depot), byte for byte as the server's codec
// writes it, and the page's two lines about it. This file is the only place that knows the record's bytes; importing it is
// what makes the page read it. A server sends it only to a page that said the hello, so an older page never sees it.
//   CarryState (0x4F55): u8 version (1), u32 the carrier (a player's id, as its appear names it), u16 the item type it
//     carries (0: nothing any more: delivered, put down, knocked loose, dead), u8 the item's rarity (0 today)
// The version is read first: a record of a version the page does not know is left alone, whatever its length.
// The lines, on the mounts' speak type: "carry hello 1" once a login (the page then hears every carrier it shows),
// "carry drop" (the cancel: the item put down at the player's feet; exact text, the server takes no other spacing).
import { registerServer, speakRequest } from "./records.js";

export const TAG_CARRY_STATE = 0x4f55;
export const CARRY_VERSION = 1;
export const CARRY_SPEAK = 201;   // the mounts' speak type (never shown, never relayed)
export const CARRY_HELLO = "carry hello 1";
export const CARRY_DROP = "carry drop";
const BODY = 7;                   // version 1's bytes after the version

// -> {type: "CarryState", entityId, itemType, rarity}, or {type: "CarryState", unknown: true} for a version the page does
// not know or a version-1 record of another length (nothing changes for it)
export function readCarryState(r) {
  const version = r.u8();
  if (version !== CARRY_VERSION || r.left() !== BODY) { r.take(r.left()); return { type: "CarryState", unknown: true, version }; }
  return { type: "CarryState", entityId: r.u32(), itemType: r.u16(), rarity: r.u8() };
}
registerServer(TAG_CARRY_STATE, readCarryState);

export const carryHello = () => speakRequest(CARRY_SPEAK, CARRY_HELLO);
export const carryDrop = () => speakRequest(CARRY_SPEAK, CARRY_DROP);

// What the page keeps (world/state.js holds one): every carrier it shows and what it carries, kept even before the
// carrier's appear (a record can come first).
export class Carries {
  constructor() { this.by = new Map(); }   // entity id -> {itemType, rarity}
  apply(rec) {
    if (rec.type !== "CarryState" || rec.unknown) return false;
    if (rec.itemType) this.by.set(rec.entityId, { itemType: rec.itemType, rarity: rec.rarity | 0 });
    else this.by.delete(rec.entityId);
    return true;
  }
  // the item type entity `id` carries (0: nothing)
  of(id) { return this.by.get(id)?.itemType || 0; }
  // a carrier gone from sight keeps nothing (its next appear brings its state again)
  forget(id) { this.by.delete(id); }
}
