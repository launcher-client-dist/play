// Fishing's records, byte for byte as the server's codec writes them (sent only to a page that said the skills hello 5 or
// later, with fishing on): the spots around us (SpotList 0x4F40, SpotGone 0x4F41), a bite's bar (FishBite 0x4F42), its
// result (FishCatch 0x4F43) and the rod's show for every fisher we see (ActorFish 0x4F44). The requests are words on
// speak type 204, as the desktop says them: `fish <spot id>` starts, `hook <action> <bite> <elapsed ms> <position>`
// answers a bite. Every number is little-endian; f32 positions are x, y, z in that order (not the move records' x, z, y).
import { registerServer, speakRequest } from "./records.js";
import { SKILLS_CHANNEL } from "./skillrecs.js";

export const FISH_TAG = { SPOT_LIST: 0x4f40, SPOT_GONE: 0x4f41, FISH_BITE: 0x4f42, FISH_CATCH: 0x4f43, ACTOR_FISH: 0x4f44 };
const T = FISH_TAG;

// SkillCaps' bit for fishing; the skills hello that brings it; SkillText's `what` of the grade words and the key's label
export const CAP_FISH = 0x04, FISH_HELLO = 5, TEXT_GRADE = 5, TEXT_HOTKEY = 6;
// ActionStart's kind of a fishing action (open-ended: duration 0)
export const KIND_FISH = 5;
// a spot's state and flags
export const SPOT = { ready: 0, depleted: 1 };
export const SPOT_FLAG = { night: 0x01, bloodNight: 0x02, risk: 0x04 };
// the waters (1..5)
export const WATERS = ["", "fresh", "salt", "swamp", "cold", "abyss"];
// a press's grade: FishCatch's grade
export const GRADE = { perfect: 0, good: 1, missed: 2, late: 3, refused: 4 };
// FishCatch's flags
export const CATCH_FLAG = { personal: 0x01, server: 0x02, creature: 0x04 };
// ActorFish's phases
export const PHASE = { cast: 1, bite: 3, reel: 4 };
// ActionEnd's reasons of fishing (the skills' own are 0..9)
export const FISH_END = { bagFull: 10, spotGone: 11, rodWeak: 12, levelLow: 13, noRod: 14, notSpot: 15, notYours: 16 };

const bad = (what) => { throw new Error(what); };

// SpotList: u8 op (0 replace the set, 1 add or update), u16 n, n x (u32 id, u8 tier, u8 state, u8 flags, u8 water, f32 x,
// f32 y, f32 z, u16 icon)
registerServer(T.SPOT_LIST, (r) => {
  const op = r.u8(), spots = [];
  for (let n = r.u16(); n > 0; n--) {
    const s = { id: r.u32(), tier: r.u8(), state: r.u8(), flags: r.u8(), water: r.u8(), x: r.f32(), y: r.f32(), z: r.f32(), icon: r.u16() };
    if (s.tier < 1 || s.tier > 5 || s.state > 1 || s.flags & ~0x07 || s.water < 1 || s.water > 5) bad("SpotList: a spot out of range");
    spots.push(s);
  }
  if (op > 1) bad(`SpotList: op ${op}`);
  return { type: "SpotList", op, spots };
});
// SpotGone: u16 n, n x u32 id
registerServer(T.SPOT_GONE, (r) => {
  const ids = [];
  for (let n = r.u16(); n > 0; n--) ids.push(r.u32());
  return { type: "SpotGone", ids };
});
// FishBite: u32 action, u32 bite, u16 bar ms, u8 curve (0..3), u32 seed, u16 centre, u16 perfect half, u16 good half (per
// mille of the bar)
registerServer(T.FISH_BITE, (r) => {
  const b = { type: "FishBite", actionId: r.u32(), biteId: r.u32(), barMs: r.u16(), curve: r.u8(), seed: r.u32(),
    center: r.u16(), perfectHalf: r.u16(), goodHalf: r.u16() };
  if (b.curve > 3 || b.barMs === 0 || b.center > 1000) bad("FishBite: a curve, bar or centre out of range");
  return b;
});
// FishCatch: u32 action, u32 bite, u8 grade, u16 item (0: nothing came), u16 count, u8 rarity, u32 grams, u32 xp, u8 flags
registerServer(T.FISH_CATCH, (r) => {
  const c = { type: "FishCatch", actionId: r.u32(), biteId: r.u32(), grade: r.u8(), itemType: r.u16(), count: r.u16(),
    rarity: r.u8(), sizeG: r.u32(), xp: r.u32(), flags: r.u8() };
  if (c.grade > 4 || c.rarity > 4 || c.flags & ~0x07) bad("FishCatch: a grade, rarity or flags out of range");
  return c;
});
// ActorFish: u32 actor, u8 phase (1 cast, 3 bite, 4 reel), u16 item (the reel: the catch in hand), f32 x, y, z (the bobber)
registerServer(T.ACTOR_FISH, (r) => {
  const a = { type: "ActorFish", actorId: r.u32(), phase: r.u8(), itemType: r.u16(), x: r.f32(), y: r.f32(), z: r.f32() };
  if (![1, 3, 4].includes(a.phase)) bad(`ActorFish: phase ${a.phase}`);
  return a;
});

// ActorAction (0x4F33, the skills' own): u32 actor, u8 kind (0 it stops; 5 fishing, open-ended), u32 duration ms, u32 elapsed
// ms: to everyone who sees the actor, the actor too
registerServer(0x4f33, (r) => ({ type: "ActorAction", actorId: r.u32(), kind: r.u8(), durationMs: r.u32(), elapsedMs: r.u32() }));

// ---- the requests (speak type 204)
export const fishStart = (spotId) => speakRequest(SKILLS_CHANNEL, `fish ${spotId >>> 0}`);
export const fishHook = (actionId, biteId, elapsedMs, pos) => speakRequest(SKILLS_CHANNEL, `hook ${actionId >>> 0} ${biteId >>> 0} ${elapsedMs >>> 0} ${pos >>> 0}`);
export const skillCancel = (actionId) => speakRequest(SKILLS_CHANNEL, `cancel ${actionId >>> 0}`);
