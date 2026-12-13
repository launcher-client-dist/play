// Staff name plates: a Developer's, Game Master's or Tester's plate shows the name in the role's colour (the Discord roles'
// colours), no tag, and no health bar; every other plate stays as it is. The roles come from the server's staff roster
// (net/staffrosterrec.js: 1 Developer, 2 Game Master, 3 Tester). Only players: a staff name on an NPC or a monster is
// never coloured. The chat is not changed by this (a Tester's lines stay plain: ui/chat.js).

export const STAFF_PLATE_RGB = { 1: "#e91e63", 2: "#e67e22", 3: "#3498db" };

// the plate's role of a drawn creature ({kind, name}) from the roster (name -> role) -> 1, 2, 3, or 0 (not staff)
export function staffRole(staff, e) {
  if (!staff || !e || (e.kind !== "player" && e.kind !== "me") || !e.name) return 0;
  const role = staff.get(e.name);
  return STAFF_PLATE_RGB[role] ? role : 0;
}

// a role's plate colour, or null (not staff: the plate keeps its own)
export const staffPlateColor = (role) => STAFF_PLATE_RGB[role] || null;
