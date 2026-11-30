// Pointing, as the desktop's: Shift + a left click on the world (Ctrl not held) turns the character toward the clicked
// spot and points there, for everyone around to see. The page sends the desktop's own request, CreatureTurn (17): f32 dx,
// f32 dz (from the character's cell to the clicked one) and pointing on; the server sends the turn back to everyone who
// sees the character, this page included, and the page turns it (the same record as anyone's turn). No walk, no target.
// A touch screen has no Shift: a quick tap with two fingers (both held still) points at the spot between them.
import { Writer } from "../net/bytes.js";

export const TAG_CREATURE_TURN = 17;
export const pointRequest = (dx, dz) => [TAG_CREATURE_TURN, new Writer().f32(dx).f32(dz).bool(true).done()];
// the cells' difference, from the character to the spot (null: the character's own cell, nowhere to point)
export function pointAt(me, at) {
  if (!me || !at) return null;
  const dx = Math.round(at.x) - Math.round(me.x), dz = Math.round(at.z) - Math.round(me.z);
  return dx || dz ? { dx, dz } : null;
}
// a left click that points (a mouse's: Shift held, Ctrl not)
export const isPointClick = (ev) => !!ev && ev.shiftKey && !ev.ctrlKey && !ev.metaKey && (ev.button ?? 0) === 0;
