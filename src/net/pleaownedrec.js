// The Christmas Pleas that came for the present this player carries and are theirs alone (only the carrier is hunted by
// them and only the carrier's hits hurt them), byte for byte as the server's codec writes it. This file is the only place
// that knows the record's bytes; importing it is what makes the page read it. A server sends it only to a page that said
// the hello, and only to the present's current carrier, so an older page never sees it.
//   PleaOwned (0x4F5D): u8 version (1), u16 n, n x u32 a creature's id (as its appear names it). The whole list each
//     time it changes (one came, died or went; the present stolen, delivered or put down: n = 0, or a login while
//     carrying). No fixed most.
// The version is read first: a record of a version the page does not know, or a version-1 record whose length is not
// 2 + 4 x n bytes after the version, is left alone (nothing changes for it).
// The line, on the mounts' speak type: "plea hello 1" once a login (with the carry hello).
import { registerServer, speakRequest } from "./records.js";

export const TAG_PLEA_OWNED = 0x4f5d;
export const PLEA_VERSION = 1;
export const PLEA_SPEAK = 201;   // the mounts' speak type (never shown, never relayed)
export const PLEA_HELLO = "plea hello 1";

// -> {type: "PleaOwned", ids: [creature id...]}, or {type: "PleaOwned", unknown: true} for a version the page does not
// know or a record of the wrong length
export function readPleaOwned(r) {
  const version = r.u8();
  const bad = () => { r.take(r.left()); return { type: "PleaOwned", unknown: true, version }; };
  if (version !== PLEA_VERSION || r.left() < 2) return bad();
  const n = r.u16();
  if (r.left() !== n * 4) return bad();
  const ids = [];
  for (let i = 0; i < n; i++) ids.push(r.u32());
  return { type: "PleaOwned", ids };
}
registerServer(TAG_PLEA_OWNED, readPleaOwned);

export const pleaHello = () => speakRequest(PLEA_SPEAK, PLEA_HELLO);

// What the page keeps (world/state.js holds one; a new login starts it empty): the creatures that are this player's
// Pleas now. Each record replaces the whole list.
export class PleasOwned {
  constructor() { this.ids = new Set(); }
  apply(rec) {
    if (rec.type !== "PleaOwned" || rec.unknown) return false;
    this.ids = new Set(rec.ids);
    return true;
  }
  has(id) { return this.ids.has(id); }
}
