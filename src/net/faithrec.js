// The Faith reserve (FaithReserve 0x4F5A, ours), byte for byte as the server writes it, and the hello that asks for it.
// This file is the only place that knows the record's bytes; importing it is what makes the page read it.
//   FaithReserve: u8 version (1), u16 the reserve (little-endian; 0 = none)
// The reserve is the Faith a character keeps above 120: the server holds it apart and refills each point a drain takes.
// It comes to the player alone, after the hello, at login and whenever the reserve changes. The Faith itself still comes
// in the stats records. A version the page does not know, or a record too short for its three bytes, is read and left
// alone (nothing changes); bytes past version 1's three are what a newer server appends: skipped.
// The line, on the mounts' speak type: "faith hello 1" once a login (a server without it drops the line; a page that
// never says it gets no record and shows the Faith as before).
import { registerServer, speakRequest } from "./records.js";

export const TAG_FAITH_RESERVE = 0x4f5a;
export const FAITH_RESERVE_V = 1;
export const FAITH_SPEAK = 201;   // the mounts' speak type (never shown, never relayed)
export const FAITH_HELLO = "faith hello 1";

// -> {type: "FaithReserve", ignored, version, reserve}: ignored (another version, too short) changes nothing
export function readFaithReserve(r) {
  if (r.left() < 1) return { type: "FaithReserve", ignored: true, version: null, reserve: 0 };
  const version = r.u8();
  if (version !== FAITH_RESERVE_V || r.left() < 2) { r.take(r.left()); return { type: "FaithReserve", ignored: true, version, reserve: 0 }; }
  const reserve = r.u16();
  const extra = r.left();
  if (extra) r.take(extra);   // (a newer server's tail)
  return { type: "FaithReserve", ignored: false, version, reserve, ...(extra ? { extra } : {}) };
}
registerServer(TAG_FAITH_RESERVE, readFaithReserve);

export const faithHello = () => speakRequest(FAITH_SPEAK, FAITH_HELLO);
