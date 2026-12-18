// How big a summon is drawn (SummonScale 0x4F5E, ours), byte for byte as the server writes it, and the hello that asks for
// it. This file is the only place that knows the record's bytes; importing it is what makes the page read it.
//   SummonScale: u8 version (1), u16 n (at least 1), n x { u32 the summon's id (as its appear names it), u16 its size in
//     percent (100 to 200) }
// It comes after the hello, when a summon grown by its owner's Magic (a Necromancer's Skeleton) comes into view and once
// right after the hello for every one already in view. A summon at its normal size gets none. A record of another
// version or length, no summon, an id of 0 or a size outside 100 to 200 is refused whole (nothing changes for it).
// The line, on the mounts' speak type: "summon hello 1" once a login (not "summons hello 1": that is the Battle List's).
// The same hello is what lets the server teach the Skeleton spell (the Bone Spellbook) to this page.
import { registerServer, speakRequest } from "./records.js";

export const TAG_SUMMON_SCALE = 0x4f5e;
export const SUMMON_SCALE_V = 1;
export const SUMMON_SCALE_MIN = 100;
export const SUMMON_SCALE_MAX = 200;
export const SUMMON_SPEAK = 201;   // the mounts' speak type (never shown, never relayed)
export const SUMMON_SPELL = 191;   // the Skeleton spell: the hello is said only when the spell table has it
// the spell whose picture the Skeleton spell borrows when the atlas has none of its own: Summon Death's (101, the skull)
export const SUMMON_ICON_BASE = 101;
export const SUMMON_HELLO = "summon hello 1";

// -> {type: "SummonScale", sizes: [{id, pct}...]}, or {type: "SummonScale", unknown: true} for a refused record
export function readSummonScale(r) {
  const bad = () => { r.take(r.left()); return { type: "SummonScale", unknown: true }; };
  if (r.left() < 3 || r.u8() !== SUMMON_SCALE_V) return bad();
  const n = r.u16();
  if (n < 1 || r.left() !== n * 6) return bad();
  const sizes = [];
  for (let i = 0; i < n; i++) sizes.push({ id: r.u32(), pct: r.u16() });
  if (sizes.some((s) => !s.id || s.pct < SUMMON_SCALE_MIN || s.pct > SUMMON_SCALE_MAX)) return { type: "SummonScale", unknown: true };
  return { type: "SummonScale", sizes };
}
registerServer(TAG_SUMMON_SCALE, readSummonScale);

export const summonHello = () => speakRequest(SUMMON_SPEAK, SUMMON_HELLO);
// the hello's line(s) for a login: only when this page's spell table has the Skeleton spell, else none
export const summonHelloLines = (spells) => (spells && spells[SUMMON_SPELL] ? [summonHello()] : []);
// the icon key a spell is drawn with: the Skeleton spell's own, or Summon Death's (the skull) when the atlas has none for it
export const spellIconKey = (type, hasIcon) => (type === SUMMON_SPELL && !hasIcon(type) ? SUMMON_ICON_BASE : type);
