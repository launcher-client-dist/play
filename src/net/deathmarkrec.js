// The Morte Certa stacks on a monster (DeathMarkBar 0x4F52, ours): 10 bytes little-endian, u32 the monster's id (as
// CreatureDamage names it), u32 its stacks (0: none left), u16 the tenths of a second left before they go (50 at each new
// stack). The server sends it at each stack, at the kill (0, before the kill's own records) and when the time runs out,
// to every page that shows the monster. Bytes after these are a newer server's: skipped; a record short of its fields
// is an error and changes nothing. A server that never sends it: the page draws nothing new.
// This file only knows the bytes; world/deathmark.js keeps the stacks and their time, the bars draw them.
// Importing this file is what makes the page read the record.
import { registerServer } from "./records.js";

export const TAG_DEATH_MARK_BAR = 0x4f52;

// -> {type: "DeathMarkBar", monsterId, stacks, tenths}
export function readDeathMarkBar(r) {
  return { type: "DeathMarkBar", monsterId: r.u32(), stacks: r.u32(), tenths: r.u16() };
}
registerServer(TAG_DEATH_MARK_BAR, readDeathMarkBar);
