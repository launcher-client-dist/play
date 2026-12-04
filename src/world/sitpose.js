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
// every body sitting now -> {state, seq}, as world/actionanim.js hands its actions to the scene (a skill action, which
// the server only starts on a standing player, keeps its place)
export function sittingHolds(world, acting) {
  const out = new Map();
  const add = (id, c) => {
    if (id == null || acting.has(id) || !isSitting(c) || c.health === 0) return;
    const state = sitState(c.actorType, !!c.female);
    if (state) out.set(id, { state, seq: 0 });
  };
  add(world.meId, world.me);
  for (const [id, c] of world.creatures) add(id, c);
  return out;
}
