// The game's records that the first goal needs (show the world, walk and see), byte for byte as the server's codec
// writes and reads them. Server records decode to plain objects ({type: "EntityMove", ...}); client records are built by
// the encode functions. An unknown tag decodes to null (the page ignores it); a record that does not read is an Error.
import { Reader, Writer, splitCreatureBit, CREATURE_BIT } from "./bytes.js";

export const TAG = {
  MESSAGE: 0, ENTER_GAME: 3, LEAVE_GAME: 4, ENTITY_APPEAR: 5, ENTITY_DISAPPEAR: 6, ENTITY_UPDATE: 7, ENTITY_MOVE: 8,
  ENTITY_TELEPORT: 9, SPEAK: 11, CREATURE_ANIMATION: 12, CONDITION_FLAGS: 13, CREATURE_DAMAGE: 14, CREATURE_OUTFIT: 15,
  CREATURE_PUSH: 16, CREATURE_TURN: 17, PROJECTILE: 18, EFFECT: 20, RIGHT_CLICK_CREATURE: 31, SET_TARGET: 32,
  UPDATE_STATS: 43, UPDATE_BUFFS: 44, UPDATE_TIMERS: 45, CAST_GRID_DIRECT: 47, CAST_AIMING: 48, CAST_SELF: 49, KNOWN_SPELL: 50,
  NPC_DIALOG: 30, OPEN_CHAT_TAB: 34, OPEN_CHANNEL: 82, CLOSE_CHANNEL: 83, NPC_DEF: 0x4f10, CREATURE_DEF: 0x4f12, NPC_SCRIPT: 0x4f14, QUEST_TRACK: 0x4f15,   // (net/dialogrecs.js)
  // the items (net/itemrecs.js): server records, then the player's requests (31 RightClickItem shares RightClickCreature's tag)
  UPDATE_INVENTORY: 42, OPEN_CONTAINER: 35, CLOSE_CONTAINER: 36, UPDATE_CONTAINER: 39, RIGHT_CLICK_ITEM: 31,
  MOVE_MAP_TO_MAP: 21, MOVE_MAP_TO_INVENTORY: 22, MOVE_MAP_TO_CONTAINER: 23, MOVE_INVENTORY_TO_MAP: 24,
  MOVE_INVENTORY_TO_INVENTORY: 25, MOVE_INVENTORY_TO_CONTAINER: 26, MOVE_CONTAINER_TO_MAP: 27,
  MOVE_CONTAINER_TO_INVENTORY: 28, MOVE_CONTAINER_TO_CONTAINER: 29, UP_CLICK_CONTAINER: 37, LOOT_CONTAINER: 38,
};

// ---- blocks ------------------------------------------------------------------------------------------------------------
function outfit(r) {
  const leftHand = r.u8(), rightHand = r.u8(), actorType = r.u16(), flags = r.u8(), variant = r.u8(), n = r.u8();
  const colors = [];
  for (let i = 0; i < n; i++) colors.push([r.f32(), r.f32(), r.f32()]);
  return { actorType, variant, leftHand, rightHand, flags, colors };
}

const SKILLS_DIRTY = 0x8000;
function skills(r) {
  const header = r.u16();
  const statPoints = header & SKILLS_DIRTY ? Array.from(r.take(r.u8())) : null;
  return {
    level: r.u16(), experience: r.u64(), health: r.u16(), maxHealth: r.u16(), healthRegen: r.u8(),
    mana: r.u16(), maxMana: r.u16(), manaRegen: r.u8(), armor: r.u8(), defense: r.u8(), damage: r.u8(),
    skill: r.u8(), magic: r.u8(), range: r.u8(), capacity: r.f32(), maxCapacity: r.f32(),
    attackSpeed: r.u8(), moveSpeed: r.u8(), points: header & ~SKILLS_DIRTY & 0xffff, statPoints,
  };
}

const TRAITS_DIRTY = 0x8000, TRAIT_CHARGES = 0x7800, TRAIT_POINTS = 0x07ff;
function traits(r) {
  const header = r.u16();
  let words = null;
  if (header & TRAITS_DIRTY) {
    const n = r.varint();
    if (n > r.left()) throw new Error(`Traits: ${n} words, ${r.left()} bytes left`);
    words = [];
    for (let i = 0; i < n; i++) words.push(r.varint());
  }
  return { points: header & TRAIT_POINTS, charges: header & TRAIT_CHARGES, words };
}

// ---- server records ------------------------------------------------------------------------------------------------
const ARG = {
  0: (r) => r.pstr(), 1: (r) => r.bool(), 2: (r) => r.i8(), 3: (r) => r.i16(), 4: (r) => r.i32(), 5: (r) => r.i64(),
  6: (r) => r.u8(), 7: (r) => r.u16(), 8: (r) => r.u32(), 9: (r) => r.u64(), 10: (r) => r.f32(), 11: (r) => r.f64(),
  12: (r) => r.u16(), 13: (r) => r.u16(), 14: (r) => r.i64(), 15: (r) => r.i64(), 17: (r) => r.u8(),
};
function message(r) {
  const kind = r.u8(), n = r.u8(), args = [];
  for (let i = 0; i < n; i++) {
    const code = r.u8(), read = ARG[code];
    if (!read) throw new Error(`Message: bad typecode ${code}`);
    args.push([code, read(r)]);   // [typecode, value]
  }
  return { type: "Message", kind, args };
}

function enterGame(r) {
  const playerId = r.u32(), name = r.pstr(), gender = r.u8(), classType = r.u8();
  const out = outfit(r), sk = skills(r), tr = traits(r), faith = r.u8(), conditions = r.u16();
  const nq = r.u16();
  if (nq * 2 > r.left()) throw new Error("EnterGame: too many quests");
  const quests = [];
  for (let i = 0; i < nq; i++) quests.push(r.u16());
  const spells = [];
  for (let i = r.u8(); i > 0; i--) spells.push(r.u16());
  if (r.u8() !== 0) throw new Error("EnterGame: inventory entries (not sent by this server)");
  const accountItems = [];
  for (let i = r.u8(); i > 0; i--) accountItems.push([r.u8(), r.u8()]);
  const premiumUntil = r.i64(), pos = r.pos(), direction = [r.f32(), r.f32()];
  const light = [r.u8(), r.u8()], tickRate = r.u8(), flags = r.u8();
  return { type: "EnterGame", playerId, name, pos, gender, classType, outfit: out, skills: sk, traits: tr, faith,
    conditions, quests, spells, accountItems, premiumUntil, direction, light, tickRate, flags };
}

const F_CREATURE = 0x01, F_CONDITIONS = 0x02, F_DIRECTION = 0x04, F_LIGHT = 0x08, F_FEMALE = 0x20, F_MASTER = 0x40;
const F_ITEM = 0x40, F_ITEM_RARITY = 0x80, F_ITEM_COUNT = 0x100, F_ITEM_LIGHT = 0x200, F_ITEM_FROM = 0x400, F_ITEM_ENCHANT = 0x800;
// a piece of house furniture the server holds solid right now: a wall for walking while the item lies there (no payload)
const F_ITEM_SOLID = 0x1000;
const CREATURE_FLAGS = F_CREATURE | F_CONDITIONS | F_DIRECTION | F_LIGHT | F_FEMALE | F_MASTER;
const ITEM_FLAGS = F_ITEM | F_ITEM_RARITY | F_ITEM_COUNT | F_ITEM_LIGHT | F_ITEM_FROM | F_ITEM_ENCHANT | F_ITEM_SOLID;

function entityAppear(r) {
  const id = r.u32(), flags = r.u16();
  if (flags & F_CREATURE) {
    if (flags & ~CREATURE_FLAGS) throw new Error(`EntityAppear creature: unknown flag bits ${flags}`);
    const name = r.pstr(), o = outfit(r), health = r.u16(), maxHealth = r.u16(), attackSpeed = r.u8(), moveSpeed = r.u8();
    const conditions = flags & F_CONDITIONS ? r.u16() : null;
    const direction = flags & F_DIRECTION ? [r.f32(), r.f32()] : null;
    const light = flags & F_LIGHT ? [r.u8(), r.u8()] : null;
    const masterId = flags & F_MASTER ? r.u32() : null;
    return { type: "CreatureAppear", entityId: id, name, actorType: o.actorType, pos: r.pos(), health, maxHealth,
      attackSpeed, moveSpeed, direction, female: !!(flags & F_FEMALE), colors: o.colors, variant: o.variant, masterId,
      conditions, light, leftHand: o.leftHand, rightHand: o.rightHand, outfitFlags: o.flags };
  }
  if (!(flags & F_ITEM)) throw new Error(`EntityAppear: flags ${flags}: neither a creature nor an item`);
  if (flags & ~ITEM_FLAGS) throw new Error(`EntityAppear item: unknown flag bits ${flags}`);
  const itemType = r.u16();
  const rarity = flags & F_ITEM_RARITY ? r.u8() : 0;
  const enchant = flags & F_ITEM_ENCHANT ? r.u8() : 0;
  const count = flags & F_ITEM_COUNT ? r.u16() : null;
  const light = flags & F_ITEM_LIGHT ? [r.u8(), r.u8()] : null;
  const fromPos = flags & F_ITEM_FROM ? r.pos() : null;   // a thrown item's origin (where it flew from), before its position
  const rec = { type: "ItemAppear", itemId: id, itemType, pos: r.pos(), count, rarity, enchant, light, fromPos };
  if (flags & F_ITEM_SOLID) rec.solid = true;   // (only then: world/livewalls.js blocks its cell for walking)
  return rec;
}

function entityDisappear(r) {
  const [entityId, creature] = splitCreatureBit(r.u32());
  return { type: "EntityDisappear", entityId, creature };
}

const UPD_CREATURE = 0x01, UPD_LIGHT = 0x02, UPD_ARMOR = 0x04;
function entityUpdate(r) {
  const entityId = r.u32(), flags = r.u16();
  if (!(flags & UPD_CREATURE) || flags & ~(UPD_CREATURE | UPD_LIGHT | UPD_ARMOR)) throw new Error(`EntityUpdate: flags ${flags}`);
  const health = r.u16(), maxHealth = r.u16(), mana = r.u16(), maxMana = r.u16();
  const light = flags & UPD_LIGHT ? [r.u8(), r.u8()] : null;
  const armorCharge = flags & UPD_ARMOR ? r.i16() : null;
  return { type: "EntityUpdate", entityId, health, maxHealth, mana, maxMana, light, armorCharge };
}

function entityMove(r) {
  const [entityId, creature] = splitCreatureBit(r.u32());
  return { type: "EntityMove", entityId, movementId: r.u8(), pos: r.pos(), creature };
}

function entityTeleport(r) {
  const [entityId, creature] = splitCreatureBit(r.u32());
  const flags = r.u8();
  return { type: "EntityTeleport", entityId, creature, flags, pos: flags & 1 ? null : r.pos() };
}

function creaturePush(r) {
  return { type: "CreaturePush", entityId: r.u32(), movementId: r.u8(), pos: r.pos() };
}

function creatureTurn(r) {
  return { type: "CreatureTurn", entityId: r.u32(), dx: r.f32(), dz: r.f32(), pointing: r.bool() };
}

// CreatureSpeak (11): u8 speakType, then a channel's (12 guild, 13 trade, 14 private, 15 global) sender name, or a
// creature's u32 speaker id; the text
const CHANNEL_SPEECH = new Set([12, 13, 14, 15]);
function creatureSpeak(r) {
  const speakType = r.u8();
  if (CHANNEL_SPEECH.has(speakType)) {
    const sender = r.pstr();
    return { type: "CreatureSpeak", channel: true, speakType, text: r.pstr(), speakerId: null, sender };
  }
  const speakerId = r.u32();
  return { type: "CreatureSpeak", channel: false, speakType, text: r.pstr(), speakerId, sender: null };
}

function updateStats(r) {
  return { type: "UpdateStats", skills: skills(r), traits: traits(r), faith: r.u8() };
}

// ---- the fight -------------------------------------------------
// CreatureDamage (14): u32 target (plain), u16 health, u16 maxHealth, u32 attacker, u16 damage, u8 anim, u8 element.
// The client shows nothing for a damage under 1 (as the desktop does): a 0 is a miss or a block.
function creatureDamage(r) {
  return { type: "CreatureDamage", targetId: r.u32(), health: r.u16(), maxHealth: r.u16(), attackerId: r.u32(),
    damage: r.u16(), anim: r.u8(), element: r.u8() };
}
// CreatureAnimation (12): u32 id (plain), f32 stagger, u8 animationType (the stagger comes first)
function creatureAnimation(r) {
  const entityId = r.u32(), stagger = r.f32();
  return { type: "CreatureAnimation", entityId, stagger, anim: r.u8() };
}
// ConditionFlags (13): u32 id, u16 flags (bit 3 Party, 4 PartyLeader, 10 Typing)
const conditionFlags = (r) => ({ type: "ConditionFlags", entityId: r.u32(), flags: r.u16() });
// SetTarget (32): u32 id (0: no target)
const setTarget = (r) => ({ type: "SetTarget", targetId: r.u32() });
// Effect (20): u32 raw (bit 31: a light, a u8 light type follows; else a u16 effect type), then P position
function effect(r) {
  const [actorId, light] = splitCreatureBit(r.u32());
  const effectType = light ? null : r.u16(), lightType = light ? r.u8() : null;
  return { type: "Effect", actorId, effectType, lightType, pos: r.pos() };
}
// CreatureThrowProjectile (18): u32 caster (0: the end form, ProjectileEnd: u32 projectileId), u32 projectileId,
// u8 projectileType, P target
function projectile(r) {
  const caster = r.u32();
  if (caster === 0) return { type: "ProjectileEnd", projectileId: r.u32() };
  return { type: "CreatureThrowProjectile", casterId: caster, projectileId: r.u32(), projectileType: r.u8(), pos: r.pos() };
}
// UpdateTimers (45): u8 flags, [&1 u8 battle s], [&2 u8 pzBlock min], [&4 u8 noHunger min, and when not 0: u8 hpRegen,
// u8 mpRegen], [&8 u8 manaShield s]; a field not sent is null
function updateTimers(r) {
  const f = r.u8(), out = { type: "UpdateTimers", battle: null, pzBlock: null, noHunger: null, regen: null, manaShield: null };
  if (f & 1) out.battle = r.u8();
  if (f & 2) out.pzBlock = r.u8();
  if (f & 4) { out.noHunger = r.u8(); if (out.noHunger) out.regen = [r.u8(), r.u8()]; }
  if (f & 8) out.manaShield = r.u8();
  return out;
}
// UpdateBuffs (44): u8 n, n x (u8 buffType, i16 value, u8 duration s): every active buff (n = 0: none left)
function updateBuffs(r) {
  const buffs = [];
  for (let n = r.u8(); n > 0; n--) buffs.push({ buffType: r.u8(), value: r.i16(), duration: r.u8() });
  return { type: "UpdateBuffs", buffs };
}
// KnownSpell (50): u16 spellType (a spell just learned)
const knownSpell = (r) => ({ type: "KnownSpell", spellType: r.u16() });

const SERVER = {
  [TAG.MESSAGE]: message, [TAG.ENTER_GAME]: enterGame, [TAG.ENTITY_APPEAR]: entityAppear,
  [TAG.ENTITY_DISAPPEAR]: entityDisappear, [TAG.ENTITY_UPDATE]: entityUpdate, [TAG.ENTITY_MOVE]: entityMove,
  [TAG.ENTITY_TELEPORT]: entityTeleport, [TAG.CREATURE_PUSH]: creaturePush, [TAG.CREATURE_TURN]: creatureTurn,
  [TAG.UPDATE_STATS]: updateStats, [TAG.SPEAK]: creatureSpeak,
  [TAG.CREATURE_ANIMATION]: creatureAnimation, [TAG.CONDITION_FLAGS]: conditionFlags, [TAG.CREATURE_DAMAGE]: creatureDamage,
  [TAG.PROJECTILE]: projectile, [TAG.EFFECT]: effect, [TAG.SET_TARGET]: setTarget, [TAG.UPDATE_TIMERS]: updateTimers, [TAG.UPDATE_BUFFS]: updateBuffs,
  [TAG.KNOWN_SPELL]: knownSpell,
};

// another module's records join the table here (net/dialogrecs.js: the NPC dialog and the chat tabs)
export const registerServer = (tag, read) => { SERVER[tag] = read; };

// (tag, body bytes) -> a record object, null for a tag the page does not read. Throws on a body that does not read
// whole (the server's strict reading: leftover bytes are an error too).
// A record's bytes past the fields the page reads are what a newer server appends (the protocol grows at a record's
// end: EnterGame's own tail is read "when bytes remain"): kept as `extra` (their count) and skipped, never an error.
// A record that does not read to its fields' end IS an error (ShortRead and the like): the protocol changed under it.
// strict: the old rule (extra bytes an error), for the codec's own tests.
export function decodeServer(tag, body, { strict = false } = {}) {
  const read = SERVER[tag];
  if (!read) return null;
  const r = new Reader(body);
  const rec = read(r);
  if (r.left()) {
    if (strict) throw new Error(`${rec.type}: ${r.left()} bytes left over`);
    rec.extra = r.left();
  }
  return rec;
}

// a tag's record name (for the logs: "EntityMove", or "tag 42")
const NAMES = Object.fromEntries(Object.entries(TAG).map(([k, v]) => [v, k.toLowerCase().replace(/(^|_)([a-z])/g, (_, __, c) => c.toUpperCase())]));
export const recordName = (tag) => NAMES[tag] || `tag ${tag}`;
// the server records the page reads (their tags)
export const readTags = () => Object.keys(SERVER).map(Number);

// ---- client records (tag, body) ------------------------------------------------------------------------------------
// EnterGameRequest: the login, the password and the character; the optional tail (build + checksum, options, language,
// the rules receipt) goes in that order, each only after the one before it.
export function enterGameRequest({ account, password, name, id, record = false, build = null, checksum = null,
  options = null, lang = null, rules = null }) {
  if ((build == null) !== (checksum == null)) throw new Error("EnterGame: build and checksum go together");
  if (options != null && build == null) throw new Error("EnterGame: options come after build and checksum");
  if (lang != null && options == null) throw new Error("EnterGame: the language comes after options");
  if (rules != null && lang == null) throw new Error("EnterGame: the rules receipt comes after the language");
  const w = new Writer().bool(record).pstr(account).pstr(password).pstr(name).u32(id);
  if (build != null) w.pstr(build).pstr(checksum);
  if (options != null) w.u8(options);
  if (lang != null) w.pstr(lang);
  if (rules != null) w.pstr(rules);
  return [TAG.ENTER_GAME, w.done()];
}

// EntityMoveRequest: one physics step (20 ms) in the raw input direction (dx, dz), with the movement epoch
// (0..127; | 0x80 while sprinting)
export const entityMoveRequest = (movementId, dx, dz) => [TAG.ENTITY_MOVE, new Writer().u8(movementId).f32(dx).f32(dz).done()];

export const leaveGameRequest = () => [TAG.LEAVE_GAME, new Uint8Array(0)];

// SpeakRequest (11): u8 kind, a private line's (14) addressee, the text
export function speakRequest(kind, text, to = null) {
  if ((kind === 14) !== (to != null)) throw new Error("a private line names who it is to, the others do not");
  const w = new Writer().u8(kind);
  if (kind === 14) w.pstr(to);
  return [TAG.SPEAK, w.pstr(text).done()];
}

// RightClickCreature (31): u32 id | the creature bit, P position (16 bytes): attack it (the server answers SetTarget;
// the same creature again is the toggle: SetTarget 0)
export const rightClickCreature = (id, pos) => [TAG.RIGHT_CLICK_CREATURE, new Writer().u32((id | CREATURE_BIT) >>> 0).pos(pos).done()];
// the casts: CastSelfSpell (49) u16 spell; CastAimingSpell (48) and CastGridDirectSpell (47) u16 spell, P position
export const castSelfSpell = (spell) => [TAG.CAST_SELF, new Writer().u16(spell).done()];
export const castAimingSpell = (spell, pos) => [TAG.CAST_AIMING, new Writer().u16(spell).pos(pos).done()];
export const castGridDirectSpell = (spell, pos) => [TAG.CAST_GRID_DIRECT, new Writer().u16(spell).pos(pos).done()];

export { CREATURE_BIT, outfit as readOutfit };
