// The look (tag 10), byte for byte as the server's codec writes and reads it: the player's request (a creature's: its id
// with the creature bit, 4 bytes; an item's: its id and a position, 16 bytes) and the server's answer, a creature's look
// (its name; a player's level, class and house family) or an item's (rarity, enchant, count, time left, its stats, its
// text, its weight, and the values it gives the looker's own class). Which of the two came is the flags' bit 0x01 alone:
// the other bits mean different things in each (0x10 is "an item" in one and "male" in the other).
import { Writer, CREATURE_BIT } from "./bytes.js";
import { registerServer } from "./records.js";

export const TAG_LOOK = 10;

const LOOK_CREATURE = 0x01, LOOK_LEVEL = 0x02, LOOK_GM = 0x04, LOOK_CREATOR = 0x08, LOOK_MALE = 0x10, LOOK_FAMILY = 0x20;
const LOOK_ITEM = 0x10, LOOK_RARITY = 0x20, LOOK_COUNT = 0x40, LOOK_TIMER = 0x80, LOOK_TEXT = 0x40000, LOOK_ENCHANT = 0x80000;
// an item look's stats: their flag bit, in the order their i16 values follow one another on the wire (not the bits'
// order: Mana, then Mana Regen, then Health, then Health Regen)
export const LOOK_STATS = [
  [0x100, "range"], [0x200, "damage"], [0x400, "skill"], [0x800, "magic"], [0x1000, "armor"], [0x2000, "defense"],
  [0x4000, "attackSpeed"], [0x8000, "moveSpeed"], [0x10000, "mana"], [0x200000, "mpRegen"], [0x20000, "health"],
  [0x100000, "hpRegen"],
];
const STAT_OF_BIT = new Map(LOOK_STATS);
const ITEM_FLAGS = LOOK_STATS.reduce((a, [b]) => a | b, LOOK_ITEM | LOOK_RARITY | LOOK_COUNT | LOOK_TIMER | LOOK_TEXT | LOOK_ENCHANT);

// ---- the player's requests
// a creature's (or a player's) look: u32 id | the creature bit
export const lookCreatureRequest = (id) => [TAG_LOOK, new Writer().u32((id | CREATURE_BIT) >>> 0).done()];
// an item's look: u32 id, P position (where it lies; a carried item's own slot position: the server finds it by its id)
export const lookItemRequest = (id, pos) => [TAG_LOOK, new Writer().u32(id).pos(pos).done()];

// ---- the server's answer
function lookCreature(r, entityId, flags) {
  if (flags & ~(LOOK_CREATURE | LOOK_LEVEL | LOOK_FAMILY | LOOK_GM | LOOK_CREATOR | LOOK_MALE)) throw new Error(`LookCreature: flags ${flags}`);
  const name = r.pstr();
  const player = !!(flags & LOOK_LEVEL);
  const level = player ? r.u16() : null, classType = player ? r.u8() : null;
  const family = flags & LOOK_FAMILY ? r.pstr() : null;
  return { type: "LookCreature", entityId, name, player, level, classType, family,
    gamemaster: !!(flags & LOOK_GM), gamecreator: !!(flags & LOOK_CREATOR), male: !!(flags & LOOK_MALE) };
}

function lookItem(r, itemId, flags) {
  if (!(flags & LOOK_ITEM) || flags & ~ITEM_FLAGS) throw new Error(`LookItem: flags ${flags}`);
  const rarity = flags & LOOK_RARITY ? r.u8() : 0;
  const enchant = flags & LOOK_ENCHANT ? r.u8() : 0;
  const count = flags & LOOK_COUNT ? r.u16() : 1;
  const timer = flags & LOOK_TIMER ? r.f32() : null;
  const stats = {};
  for (const [bit, name] of LOOK_STATS) if (flags & bit) stats[name] = r.i16();
  const text = flags & LOOK_TEXT ? r.pstr() : null;
  const weight = r.f32(), pos = r.pos();
  // what the item gives the looker's class, a stat at a time (no block: nothing changes for that class)
  const classStats = {};
  if (r.left() > 0) {
    const n = r.u8();
    if (!n) throw new Error("LookItem: an empty class block");
    for (let i = 0; i < n; i++) {
      const bit = r.u32(), v = r.i16(), name = STAT_OF_BIT.get(bit);
      if (name) classStats[name] = v;   // (a stat this page does not know: skipped)
    }
  }
  return { type: "LookItem", itemId, rarity, enchant, count, timer, stats, text, weight, pos, classStats };
}

function lookEntity(r) {
  const id = r.u32(), flags = r.u32();
  return flags & LOOK_CREATURE ? lookCreature(r, id, flags) : lookItem(r, id, flags);
}

registerServer(TAG_LOOK, lookEntity);
