// A sitting player's pose (/sit: the server's Outfit.Flags 0x02 isSitting, in EnterGame, EntityAppear and CreatureOutfit),
// as the desktop picks it (ActorController.GetSitAnim): the body type names one of three poses, a woman's body takes the
// pose's "Female" state. A body the table doesn't name has no sitting state on the desktop either: no pose.
export const SITTING = 0x02;
const POSE = { 1: "Lay", 10: "Lay", 11: "Cross", 12: "Squat", 168: "Cross", 169: "Squat", 170: "Lay", 171: "Cross", 257: "Squat" };

export const isSitting = (c) => !!c && ((c.outfitFlags | 0) & SITTING) !== 0;
export function sitState(actorType, female) {
  const p = POSE[actorType];
  return p ? `SitGround${p}${female ? "Female" : ""}` : null;
}
// An NPC of the server's own (a type of its own on its NpcDef's template body) sits in its template's pose, as the desktop
// plays it: its own type names none, and the body only has its template's clips.
// every body sitting now -> {state, seq}, as world/actionanim.js hands its actions to the scene (a skill action, which
// the server only starts on a standing player, keeps its place)
export function sittingHolds(world, acting) {
  const out = new Map();
  const add = (id, c) => {
    if (id == null || acting.has(id) || !isSitting(c) || c.health === 0) return;
    const state = sitState(c.actorType, !!c.female) ?? (c.template != null ? sitState(c.template, !!c.female) : null);
    if (state) out.set(id, { state, seq: 0 });
  };
  add(world.meId, world.me);
  for (const [id, c] of world.creatures) add(id, c);
  return out;
}

// the desktop's own gate before a typed /sit goes out (the whole line, any case; a developer or a gamemaster skips it):
// "Sorry, not possible." and nothing sent while the character stands on a depot's spot, in water, or on a cell another
// living body stands on
export const isSitLine = (text) => String(text ?? "").trim().toLowerCase() === "/sit";
const WATER = 16;   // a grid layer's water bit
export function sitBlocked({ staff = false, me, onDepot = () => false, layerAt = () => null, others = [] }) {
  if (staff || !me) return false;
  if (onDepot(me)) return true;
  const l = layerAt(me);
  if (l && (l.bad & WATER)) return true;
  const cx = Math.round(me.x), cz = Math.round(me.z);
  for (const c of others) {
    if (!c?.pos || c.health === 0) continue;
    if (Math.round(c.pos.x) === cx && Math.round(c.pos.z) === cz && Math.abs(c.pos.y - me.y) < 1.5) return true;
  }
  return false;
}
