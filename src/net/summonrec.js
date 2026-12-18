// The Battle List's summon marks (SummonMark 0x4F70, ours), byte for byte as the server writes it, and the hello that asks
// for them. This file is the only place that knows the record's bytes; importing it is what makes the page read it.
//   SummonMark: exactly 5 bytes, u32 the creature's id (as its appear names it), u8 the kind: 1 a player's summon (a summon
//     spell, an elemental, an ally, the Surprise Box, a duel's summon), 2 a monster's summon (a boss's or caster's spell)
// It comes right after a summon's appear, and once for each summon already in view when the hello arrives. A staff spawn, a
// Plea and a swarm's split are no summons: never marked. Another length or an id of 0 is refused whole ({refused, why});
// another kind is {unknown: true} (nothing changes for it).
// The line, on the mounts' speak type: "summons hello 1" once a login (plural: the Necromancer's is "summon hello 1",
// net/summonscalerec.js). An older server drops it as any unknown mount line.
import { registerServer, speakRequest } from "./records.js";

export const TAG_SUMMON_MARK = 0x4f70;
export const SUMMON_SPEAK = 201;   // the mounts' speak type (never shown, never relayed)
export const SUMMON_HELLO = "summons hello 1";
export const KIND_PLAYERS = 1, KIND_MONSTERS = 2;
export const SUMMON_MOST = 1024;   // marks kept at most (the oldest first out), as the desktop's

export function readSummonMark(r) {
  const n = r.left();
  if (n !== 5) { r.take(n); return { type: "SummonMark", refused: true, why: `${n} bytes, not 5` }; }
  const id = r.u32(), kind = r.u8();
  if (id === 0) return { type: "SummonMark", refused: true, why: "id 0" };
  if (kind !== KIND_PLAYERS && kind !== KIND_MONSTERS) return { type: "SummonMark", unknown: true, kind };
  return { type: "SummonMark", id, kind };
}
registerServer(TAG_SUMMON_MARK, readSummonMark);

export const summonsHello = () => speakRequest(SUMMON_SPEAK, SUMMON_HELLO);

// What the page keeps (world/state.js holds one): the mark of each creature by id, 0 for none.
export class SummonMarks {
  constructor() { this.marks = new Map(); }
  // -> whether the record changed a mark (a refused or unknown one changes nothing)
  apply(rec) {
    if (!rec || rec.refused || rec.unknown || !rec.id) return false;
    this.marks.delete(rec.id);   // (given again: the newest)
    this.marks.set(rec.id, rec.kind);
    while (this.marks.size > SUMMON_MOST) this.marks.delete(this.marks.keys().next().value);
    return true;
  }
  kind(id) { return this.marks.get(id) ?? 0; }
  forget(id) { this.marks.delete(id); }
  clear() { this.marks.clear(); }
}
