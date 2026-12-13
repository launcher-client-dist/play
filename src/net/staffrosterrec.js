// The staff roster (StaffRoster 0x4F53, ours): who is a Developer, a Game Master or a Tester, so the chat can mark the
// Global, Trade and private lines of the first two and the name plates show all three (world/staffplates.js). The shape, as the server sends it:
//   u16 count (little-endian), then count x (u8 role, u8 the name's byte length, the name in UTF-8)
//   role 1 = Developer, 2 = Game Master (a character with both comes as 1), 3 = Tester (the name plates only)
// It comes after the login, and again whenever the staff changes, each time the whole list: the page replaces its table.
// A count of 0 leaves everyone plain. A role the page does not know leaves that name plain. A record that is short, has a
// name that is not UTF-8 or an empty name, changes nothing (the table stays as it was); bytes past the list (a newer
// server's) are left alone. It never fails to read: a bad record must not look like a protocol change.
// This file only knows the bytes; ui/chat.js marks the lines. Importing this file is what makes the page read the record.
import { registerServer } from "./records.js";

export const TAG_STAFF_ROSTER = 0x4f53;
export const ROLE_DEVELOPER = 1, ROLE_GAMEMASTER = 2, ROLE_TESTER = 3;
const KNOWN = new Set([ROLE_DEVELOPER, ROLE_GAMEMASTER, ROLE_TESTER]);
const dec = new TextDecoder("utf-8", { fatal: true });

// the record's bytes -> {type: "StaffRoster", staff: Map(name -> role) | null (null: the record changes nothing)}
export function staffRosterBody(b) {
  const skip = { type: "StaffRoster", staff: null };
  if (!b || b.length < 2) return skip;
  const count = b[0] | (b[1] << 8);
  const staff = new Map();
  let p = 2;
  for (let i = 0; i < count; i++) {
    if (p + 2 > b.length) return skip;
    const role = b[p], n = b[p + 1];
    p += 2;
    if (!n || p + n > b.length) return skip;
    let name;
    try { name = dec.decode(b.subarray(p, p + n)); } catch { return skip; }
    p += n;
    if (KNOWN.has(role)) staff.set(name, role);
  }
  return { type: "StaffRoster", staff };
}

export function readStaffRoster(r) { return staffRosterBody(r.take(r.left())); }
registerServer(TAG_STAFF_ROSTER, readStaffRoster);
