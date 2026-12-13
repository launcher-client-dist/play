// MissionQuest (0x4F11, ours): one row of the server's own missions in the player's quest list, the same record the
// desktop gets, byte for byte as the server's codec writes it (little-endian):
//   u16 questId | u16 templateQuest | u8 op (1 held, 0 taken out of the list) | u8 flags (1 tracked, 2 announce) |
//   u8 symbol (255: the template quest's) | i16 chunkX | i16 chunkZ | i16 x, y, z (the map marker) | T8 title |
//   T16 description | u8 n, n x u16 (the quest chain, in order)
// T8 / T16: a u8 / u16 byte length, then UTF-8 (the server may cut a long text inside a character: read leniently).
// The title and description come in the session's language. On a hand-in the done row (op 0) comes first, then the next
// step's (op 1). Importing this file is what makes the page read the record.
import { registerServer } from "./records.js";

export const TAG_MISSION_QUEST = 0x4f11;
// the missions' quest ids (the server's own range: the game's own quests lie on both sides of it, never inside)
export const MISSION_MIN = 2000, MISSION_MAX = 9999;
export const OP = { remove: 0, held: 1 };
export const FLAG = { tracked: 1, announce: 2 };
// symbol 255: the template quest's own map symbol (the page holds no quest table: the templates the server uses, by id)
export const SYMBOL_OF_TEMPLATE = 255;
export const TEMPLATE_SYMBOL = { 1042: 47 };

const dec = new TextDecoder("utf-8");
const text8 = (r) => dec.decode(r.take(r.u8()));
const text16 = (r) => dec.decode(r.take(r.u16()));

export function readMissionQuest(r) {
  const questId = r.u16(), template = r.u16(), op = r.u8(), flags = r.u8(), symbol = r.u8();
  if (questId < MISSION_MIN || questId > MISSION_MAX) throw new Error(`MissionQuest: quest ${questId} outside the missions' range`);
  if (op !== OP.remove && op !== OP.held) throw new Error(`MissionQuest: op ${op}`);
  if (flags & ~(FLAG.tracked | FLAG.announce)) throw new Error(`MissionQuest: unknown flag bits ${flags}`);
  const chunk = [r.i16(), r.i16()], pos = [r.i16(), r.i16(), r.i16()];
  const title = text8(r), desc = text16(r);
  const n = r.u8();
  if (n * 2 > r.left()) throw new Error(`MissionQuest: a chain of ${n}, ${r.left()} bytes left`);
  const chain = Array.from({ length: n }, () => r.u16());
  return { type: "MissionQuest", questId, template, op, held: op === OP.held, tracked: !!(flags & FLAG.tracked),
    announce: !!(flags & FLAG.announce), symbol, chunk, pos, title, desc, chain };
}
registerServer(TAG_MISSION_QUEST, readMissionQuest);

// the symbol a row shows: its own, else (255) its template's when known (`rowOf(id)`: a quest log row the server gave,
// which carries the template's symbol when the player holds it), else null
export function missionSymbol(rec, rowOf = () => null) {
  if (rec.symbol !== SYMBOL_OF_TEMPLATE) return rec.symbol;
  return TEMPLATE_SYMBOL[rec.template] ?? rowOf(rec.template)?.symbol ?? null;
}
