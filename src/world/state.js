// What the client knows, fed only by decoded server records: who we are, where the server last put us, the creatures
// and ground items in view. `apply(rec)` takes a record object from net/records.js; listeners hear each change.
import { mergeTimers, effectClocks } from "./conditions.js";
import { npcShown, gatedBySide } from "./npcgate.js";
import { zhRecord } from "./zhtexts.js";
import { DeathMarks } from "./deathmark.js";
import { Mounts } from "../net/mountrecs.js";
import { Carries } from "../net/carryrec.js";
import { PleasOwned } from "../net/pleaownedrec.js";
import { SummonMarks } from "../net/summonrec.js";   // (which creatures are summons, for the Battle List: reading the record)
import "../net/summonscalerec.js";   // (how big a grown summon is drawn: reading the record)
import { WornPieces } from "../net/piecerecs.js";
import { generatorOn } from "../net/worldfxrec.js";

// The server's id ranges: players under NPC_ID_BASE, then NPCs, monsters (timed spawns and summons in their own bands),
// parked mounts at the top.
export const NPC_ID_BASE = 50000, MONSTER_ID_BASE = 100000, TIMED_ID_BASE = 900000, SUMMON_ID_BASE = 950000, PARKED_ID_BASE = 5000000;

export const MSG_YOU_ARE_DEAD = 255;
export const MSG_CHEST_FOUND = 70;  // "You found something in the chest": its one argument is the chest's quest
export const RUNES2_CAP = 4096;    // the second runes kept at most (the oldest go first)
export const PVP_ENFORCED = 0x10;   // EnterGame's flags: the world enforces PvP (the desktop's isPvPEnforced)
const QUEST_OK = 16;                // an NpcDialog reply's "done"

export function kindOf(id, masterId = 0) {
  if (id < NPC_ID_BASE) return "player";
  if (id < MONSTER_ID_BASE) return "npc";
  if (id >= PARKED_ID_BASE) return "mount";
  if (masterId) return "summon";
  if (id >= TIMED_ID_BASE && id < SUMMON_ID_BASE) return "boss";
  return "monster";
}

// The ids the server makes an NPC of, the only ones a talk may start with: stock and world NPCs 50000..59999, event actors 60000..69999 (the
// travelling trader talks only while his shop is open: the click still goes, the server decides). A player who wears an NPC body, a monster
// (930000+ included: map placements spawned as monsters) or a summon is none: the server drops a Start for them ("no such NPC out").
export const TALK_EVENT_LAST = 69999;
export const talkable = (id) => id >= NPC_ID_BASE && id <= TALK_EVENT_LAST;

const copy = (p) => ({ x: p.x, y: p.y, z: p.z });

// a record's light, [lightType, stage] -> {type, stage}, or null (none: type 0, or no light in the record); what view/carried.js
// draws
export function lightPair(l) { return l && l[0] ? { type: l[0], stage: l[1] } : null; }
// One of the server's own creatures (its CreatureDef, net/dialogrecs.js) by the type it appears in: as on the desktop, which
// copies the rows actor's data into the new type, the rows actor stands for it everywhere (behaviour, sounds, portrait, the
// boss bar's row); its own type, body actor, model child and scale are kept for its model (view/scene.js). Any other type:
// itself, nothing more.
export function creatureLook(defs, actorType) {
  const d = defs?.get(actorType);
  if (!d) return { actorType, creatureType: null, body: null, model: null, scale: null };
  return { actorType: d.rows, creatureType: d.actorType, body: d.body, model: d.model, scale: d.scale };
}
// the actors files a creature of the server's own may be drawn from, in order: its own (its whole look, as the desktop builds
// it), then its body actor's (view/scene.js sets its model child to the creature's scale); none for any other type (its
// actor type's file, as before)
export const creatureKeys = (e) => (e.creatureType != null ? [e.creatureType, e.body].filter((k) => k != null).map(String) : []);
// what the scene needs of a creature to pick its model: its own creature's fields (creatureLook) and its NpcDef's template
// actor (an NPC of the server's own on a body the game has: _NpcDef). Every field the model choice (actorKeyOf) reads.
export const bodyLook = (c) => ({ actorType: c.actorType, creatureType: c.creatureType, body: c.body, model: c.model, scale: c.scale, template: c.template });
// which actors file draws the entity `e` (has(key): the actors store holds it), or null (the map's model, else a capsule):
// a player's "<type>[f]_<level>" (the outfit level is the model variant, 0..2), else one of the server's own creatures'
// (creatureKeys), else its type's own; an NPC on a player's body (the Knight's, 11) has only the players' files: the male
// first outfit level, the type's own model on the desktop; one whose NpcDef names a template actor (a type the game has no
// model for) takes the template's body the same way, as the desktop builds it
export function actorKeyOf(e, has) {
  if (e.actorType == null) return null;
  if (e.kind === "player" || e.kind === "me") {
    const lv = Math.max(0, Math.min(2, e.variant | 0)), f = e.female ? "f" : "";
    for (const k of [`${e.actorType}${f}_${lv}`, `${e.actorType}${f}_0`, `${e.actorType}_0`]) if (has(k)) return k;
  }
  for (const k of creatureKeys(e)) if (has(k)) return k;
  for (const t of [e.actorType, e.template]) {
    if (t == null) continue;
    for (const k of [String(t), `${t}_0`]) if (has(k)) return k;
  }
  return null;
}

export class World {
  constructor() {
    this.meId = null;
    this.me = {};               // name, skills, health, maxHealth, mana, maxMana, actorType, outfit
    this.pos = null;            // {x, y, z} where the server last put us
    this.epoch = 0;             // the movement epoch: bumped by a push on us
    this.creatures = new Map(); // id -> {id, name, kind, actorType, pos, health, maxHealth, dir, seen}
    this.unseen = new Map();    // the NPCs the server sent that this character's story hides (world/npcgate.js): same rows, kept apart
    this.items = new Map();     // id -> {id, itemType, pos, count, rarity, enchant, light}
    this.messages = [];         // the last 50 Message records
    this.listeners = new Set();
    // the Christmas Generator's bit 3 (world/xmasgen.js): kept from each WorldEffects record that reads, cleared at a new
    // login (a record too short changes nothing; another version: none)
    this.xmasGen = false;
    this.on((r) => { if (r.type === "EnterGame") this.xmasGen = false; else if (r.type === "WorldEffects" && !r.ignored) this.xmasGen = generatorOn(r); });
    this.zh = null;             // a Chinese page: the game's Chinese texts (world/zhtexts.js) the records are shown through
    this.counts = {};          // record type -> how many came
    this.target = null;         // the creature we attack (the server's SetTarget; null: none)
    this.deathMarks = new DeathMarks();   // the Morte Certa stacks on monsters (world/deathmark.js)
    this.spells = new Set();    // the spells we know (EnterGame, KnownSpell)
    this.enteredAt = null;      // when the last EnterGame came (Date.now()): our own spells' login burst (world/spells.js)
    this.dead = null;           // {lostExp, levelsLost, at, moved}: from YouAreDead (255) to alive again at the temple
    this.battle = 0;            // the battle timer's seconds (UpdateTimers)
    this.timers = null;         // every timer the server sent (UpdateTimers, a field kept until sent again)
    this.buffs = [];            // the active buffs (UpdateBuffs)
    this.clocks = {};           // the condition row's clocks an Effect on us starts: {healthPot, manaPot, light} -> end (ms)
    this.now = () => Date.now();
    this.inventory = new Map(); // equipment slot (1..10) -> {itemId, itemType, count, rarity, enchant} (UpdateInventory)
    this.windows = new Map();   // window index -> {containerId, itemType, flags, items: [entries in the window's order]}
    this.quests = new Set();    // the quests we hold (EnterGame, then the SetQuest / UnsetQuest replies)
    this.pvpEnforced = false;   // the world enforces PvP (EnterGame flags)
    this.partyBonus = null;     // the party's class bonus as the server last told it (net/partybonusrec.js; null: none came)
    this.xpBonus = null;        // the world's XP bonus window as the server last told it (net/worldbonusrec.js; null: none)
    this.staff = new Map();     // the staff roster: character name -> role (1 Developer, 2 Game Master, 3 Tester; net/staffrosterrec.js)
    this.snow = false;          // snow falls everywhere: the server's WorldEffects bit 0 (net/worldfxrec.js; none came: no snow)
    this.snowCover = false;     // snow lies on the ground and roofs: the server's WorldEffects bit 1 (view/snowcover.js)
    this.snowCity = false;      // that cover in Basile: its bit 2 (both needed for any cover)
    this.xmasDecor = false;     // Basile's Christmas decoration shows: its bit 4 (view/xmasdecor.js; none came: none)
    this.faithReserve = 0;      // the Faith kept above 120 (net/faithrec.js, after our faith hello; none came: 0, the slot as before)
    this.mounts = new Mounts();  // every rider's shown mount and cart, our roster and the catalog (net/mountrecs.js)
    this.summonMarks = new SummonMarks();   // which creatures are summons, by id (net/summonrec.js; after our summons hello)
    this.carries = new Carries();   // what each player carries in both hands (net/carryrec.js; after our carry hello)
    this.pleas = new PleasOwned();   // the Christmas Pleas that are ours while we carry the present (net/pleaownedrec.js; after our plea hello)
    this.wornPieces = new WornPieces();   // each player's addon pieces (net/piecerecs.js; after our pieces hello)
    this.runes2 = new Map();    // item id -> {enchant, counts}: its second rune as the server last told it (net/runesrec.js)
    this.npcShops = new Map();  // the server's own NPCs' goods by actor type, the last NpcShop of each (net/npcshoprec.js)
    this.shopLinks = new Map(); // NPC id -> the actor type of the shop the server answered our Start with him by (ui/talk.js)
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  // everything known cleared for a new login (a reconnect), its listeners and the Chinese table kept (the page's views
  // stay subscribed)
  reset() { const keep = this.listeners, zh = this.zh; Object.assign(this, new World()); this.listeners = keep; this.zh = zh; }
  emit(ev) { for (const fn of this.listeners) fn(ev); }

  apply(rec) {
    this.counts[rec.type] = (this.counts[rec.type] || 0) + 1;
    if (this.zh) zhRecord(rec, this.zh, this);   // (a Chinese page: the server's English texts in the game's Chinese)
    const h = this["_" + rec.type];
    if (h) h.call(this, rec);
    this.emit(rec);
  }

  get entered() { return this.meId != null; }

  // ---- the NPCs this character's story hides (world/npcgate.js), as the desktop: the server sends every NPC, and one
  // whose quests the player does not hold (or holds past) is not there for the page: it sits in `unseen`, out of
  // `creatures`, so nothing draws, lists, names or clicks it; its records still reach it, and it comes back the moment
  // the quests (or, for a bridge troll, the player's side of the bridge) say so
  _any(id) { return this.creatures.get(id) || this.unseen.get(id); }
  _shown(c, pos) { return c.kind !== "npc" || c.creatureType != null || npcShown(c.actorType, this.quests, pos); }
  regate(pos = null) {
    if (pos) this.gatePos = { x: pos.x, z: pos.z };
    const at = this.gatePos || this.pos;
    for (const [id, c] of this.creatures) if (!this._shown(c, at)) { this.creatures.delete(id); this.unseen.set(id, c); }
    for (const [id, c] of this.unseen) if (this._shown(c, at)) { this.unseen.delete(id); this.creatures.set(id, c); }
  }

  _EnterGame(r) {
    this.meId = r.playerId;
    this.enteredAt = Date.now();
    this.clocks = {};
    this.partyBonus = null;
    this.xpBonus = null;
    this.deathMarks.clear();
    this.summonMarks.clear();
    this.snow = false;   // (a new connection: no snow until the server says so again)
    this.snowCover = false; this.snowCity = false;
    this.xmasDecor = false;   // (nor the decoration)
    this.faithReserve = 0;   // (nor a Faith reserve: the server says it again after the hello)
    this.runes2 = new Map();    // (a new connection: its server says each second rune again)
    this.pos = copy(r.pos);
    this.me = { ...this.me, name: r.name, skills: r.skills, health: r.skills.health, maxHealth: r.skills.maxHealth,
      mana: r.skills.mana, maxMana: r.skills.maxMana, actorType: r.outfit.actorType, outfit: r.outfit, dir: r.direction,
      level: r.skills.level, colors: r.outfit.colors, variant: r.outfit.variant, female: r.gender === 1, light: lightPair(r.light), outfitFlags: r.outfit.flags | 0 };
    this.me.faith = r.faith;
    this.spells = new Set(r.spells || []);
    // what the NPC scripts read (ui/npcscript.js): the quests held (the login's list, then each SetQuest / UnsetQuest the
    // server answered OK), the class, premium (premiumUntil not DateTime.MinValue, which the server writes as 0), the
    // world's PvP enforced (EnterGame flags 0x10), the conditions (bit c-1 for condition c; ConditionFlags keeps them)
    this.quests = new Set(r.quests || []);
    this.gatePos = null;
    this.regate();
    Object.assign(this.me, { classType: r.classType, premium: BigInt(r.premiumUntil ?? 0) !== 0n, conditions: r.conditions ?? 0 });
    this.pvpEnforced = !!((r.flags ?? 0) & PVP_ENFORCED);
    this.enterFlags = r.flags ?? 0;   // (all of EnterGame's flags: a developer 1, a gamemaster 2 has every outfit level)
    // the trait points and the traits held (ui/traits.js, built after the login, reads them here), the account's items
    this.me.traits = r.traits;
    this.me.accountItems = r.accountItems || [];
  }
  _UpdateAccountItems(r) { this.me.accountItems = r.items; }
  _PartyBonus(r) {
    this.partyBonus = r.inParty ? { inParty: true, percent: r.percent, classes: r.classes, reason: r.reason } : null;
    // (the experience share only when the server said it: an older server's record leaves it out)
    if (this.partyBonus && r.share) this.partyBonus.share = r.share;
  }
  // (a record the page leaves alone, or a kind with no icon here, changes nothing)
  _WorldBonus(r) { if (!r.ignored && r.kind === "xp") this.xpBonus = r.bonus; }
  // the whole roster each time (a record that did not read changes nothing)
  _StaffRoster(r) { if (r.staff) this.staff = r.staff; }
  // (a record too short to read changes nothing; any other: its bits 0, 1, 2 and 4, a version the page does not know = none)
  _WorldEffects(r) { if (!r.ignored) { this.snow = !!r.snow; this.snowCover = !!r.cover; this.snowCity = !!r.city; this.xmasDecor = !!r.decor; } }
  // the Faith reserve (the Faith slot shows Faith + reserve, world/faith.js); a record the page leaves alone changes nothing
  _FaithReserve(r) { if (!r.ignored) this.faithReserve = r.reserve; }
  // an item's second rune: set, or gone with a 0 (a record the page leaves alone changes nothing); the oldest entries
  // go past RUNES2_CAP (an entry for an item long gone is harmless)
  _ItemRunes(r) {
    if (r.ignored) return;
    for (const e of r.entries) {
      this.runes2.delete(e.itemId);
      if (e.enchant) this.runes2.set(e.itemId, { enchant: e.enchant, counts: e.counts });
    }
    for (const id of this.runes2.keys()) { if (this.runes2.size <= RUNES2_CAP) break; this.runes2.delete(id); }
  }
  _ConditionFlags(r) {
    if (r.entityId === this.meId) { this.me.conditions = r.flags; return; }
    const c = this._any(r.entityId);   // (another creature's: the Battle List's PvP and party filters read them)
    if (c) c.conditions = r.flags;
  }
  _NpcDialogReply(r) {
    // a class learnt at a trainer (ChangeClass answered 0): the reply carries the new class (what the scripts read)
    if (r.state === 5 && r.error === 0 && r.classType != null) { this.me.classType = r.classType; return; }
    if (r.error !== QUEST_OK || r.questId == null) return;
    // whether it was held before this change (the QuestTrack that follows shows NPCReward only for a quest not held yet,
    // QuestsRemoved only for one that was)
    if (r.state === 8 || r.state === 9) (this.heldBefore ||= new Map()).set(r.questId, !!this.quests?.has(r.questId));
    if (r.state === 8) (this.quests ||= new Set()).add(r.questId);
    if (r.state === 9) this.quests?.delete(r.questId);
    if (r.state === 8 || r.state === 9) this.regate();   // (an NPC of the story may come or go with it)
  }
  // an NPC of ours' goods (the last record of a type wins; one that comes before the type's NpcDef is kept the same)
  _NpcShop(r) { this.npcShops.set(r.actorType, r); }
  _NpcScript(r) { (this.npcScripts ||= new Map()).set(r.actorType, r.script); }   // an NPC's scripts, by actor type
  _UpdateStats(r) {
    this.me.skills = r.skills;
    this.me.faith = r.faith;
    this.me.level = r.skills.level;
    this.me.health = r.skills.health;
    this.me.maxHealth = r.skills.maxHealth;
    this.me.mana = r.skills.mana;
    this.me.maxMana = r.skills.maxMana;
    // (a traits block with no words keeps the set held: only its header changed)
    if (r.traits) this.me.traits = { ...r.traits, words: r.traits.words ?? this.me.traits?.words ?? null };
    // alive again: the respawn's UpdateStats (health and mana full, at the temple)
    if (this.dead && r.skills.health > 0) this.dead = null;
  }
  // ---- the fight
  _SetTarget(r) { this.target = r.targetId || null; }
  _CreatureDamage(r) {
    if (r.targetId === this.meId) { Object.assign(this.me, { health: r.health, maxHealth: r.maxHealth }); return; }
    const c = this._any(r.targetId);
    if (!c) return;
    Object.assign(c, { health: r.health, maxHealth: r.maxHealth });
    if (r.health === 0 && !c.dying) c.dying = Date.now();   // (its death clip; the server removes it ~1.5 s later)
    if (r.health === 0) this.deathMarks.forget(r.targetId);
  }
  // the Morte Certa stacks on a monster: kept with their time (the bars read them)
  _DeathMarkBar(r) { this.deathMarks.apply(r); }
  _KnownSpell(r) { this.spells.add(r.spellType); }
  // ---- the items (net/itemrecs.js)
  _UpdateInventory(r) {
    if (r.itemId === 0) this.inventory.delete(r.slot);
    else this.inventory.set(r.slot, { itemId: r.itemId, itemType: r.itemType, count: r.count, rarity: r.rarity, enchant: r.enchant });
  }
  _OpenContainer(r) {
    this.windows.set(r.index, { containerId: r.containerId, itemType: r.itemType, flags: r.flags, items: r.contents.map((e) => ({ ...e })) });
  }
  _CloseContainer(r) { this.windows.delete(r.index); }
  _ContainerAdd(r) { const w = this.windows.get(r.index); if (w) w.items.unshift({ ...r.item }); }   // (the client puts it at slot 0)
  _ContainerRemove(r) { const w = this.windows.get(r.index); if (w) w.items.splice(r.slot, 1); }
  _ContainerUpdate(r) { const w = this.windows.get(r.index); if (w && w.items[r.slot]) w.items[r.slot] = { ...r.item }; }
  // a creature's outfit changed (a new look, a weapon in hand): its model is rebuilt with the new type, variant, colours
  _CreatureOutfit(r) {
    const o = r.outfit, c = r.entityId === this.meId ? this.me : this._any(r.entityId);
    if (!c) return;
    Object.assign(c, { ...creatureLook(this.creatureDefs, o.actorType), variant: o.variant, leftHand: o.leftHand, rightHand: o.rightHand, outfitFlags: o.flags });
    if (o.colors && o.colors.length === 5) c.colors = o.colors;
    if (c === this.me) this.me.outfit = o;
    else if (c.kind === "npc") this.regate();
  }
  _UpdateTimers(r) { if (r.battle != null) this.battle = r.battle; this.timers = mergeTimers(this.timers, r); }
  _UpdateBuffs(r) { this.buffs = r.buffs; }
  // a potion drunk, a light spell: the row's clocks (world/conditions.js)
  _Effect(r) { this.clocks = effectClocks(this.clocks, r, this.meId, this.now()); }
  _CreatureAppear(r) {
    if (r.entityId === this.meId) {
      this.pos = copy(r.pos);
      Object.assign(this.me, { health: r.health, maxHealth: r.maxHealth, ...creatureLook(this.creatureDefs, r.actorType), colors: r.colors, variant: r.variant,
        female: r.female });
      if (r.conditions != null) this.me.conditions = r.conditions;
      this.me.light = lightPair(r.light);   // (an appear says the whole state: no light in it, none)
      return;
    }
    const c = { id: r.entityId, name: r.name, kind: kindOf(r.entityId, r.masterId), ...creatureLook(this.creatureDefs, r.actorType),
      pos: copy(r.pos), health: r.health, maxHealth: r.maxHealth, dir: r.direction, female: r.female, seen: Date.now(), moveSpeed: r.moveSpeed,
      colors: r.colors, variant: r.variant, conditions: r.conditions ?? 0, light: lightPair(r.light),
      leftHand: r.leftHand | 0, rightHand: r.rightHand | 0, outfitFlags: r.outfitFlags | 0,
      template: this.npcDefs?.get(r.actorType)?.template };
    if (c.kind === "npc" && gatedBySide(c.actorType)) this.sideWatch = true;   // (a bridge troll is here: the page tells its place each frame)
    const shown = this._shown(c, this.gatePos || this.pos);
    (shown ? this.unseen : this.creatures).delete(c.id);
    (shown ? this.creatures : this.unseen).set(c.id, c);
  }
  _ItemAppear(r) { this.items.set(r.itemId, { id: r.itemId, itemType: r.itemType, pos: copy(r.pos), count: r.count, rarity: r.rarity || 0, enchant: r.enchant || 0, light: lightPair(r.light), solid: !!r.solid }); }
  _EntityDisappear(r) {
    (r.creature ? this.creatures : this.items).delete(r.entityId);
    if (r.creature) { this.unseen.delete(r.entityId); this.deathMarks.forget(r.entityId); this.summonMarks.forget(r.entityId); if (r.entityId !== this.meId) { this.mounts.forget(r.entityId); this.carries.forget(r.entityId); this.wornPieces.forget(r.entityId); } }
  }
  // ---- the mounts and carts (net/mountrecs.js): what each rider shows, our own roster and the catalog
  // ---- what each player carries in both hands (net/carryrec.js)
  _CarryState(r) { this.carries.apply(r); }
  _SummonScale(r) {   // (net/summonscalerec.js: a refused record changes nothing; 100 is the normal size)
    if (r.unknown) return;
    for (const { id, pct } of r.sizes) { const c = this.creatures.get(id) || this.unseen.get(id); if (c) c.summonScale = pct; }
  }
  _SummonMark(r) { this.summonMarks.apply(r); }   // (net/summonrec.js: a refused record changes nothing)
  _PleaOwned(r) { this.pleas.apply(r); }   // (the whole list each time: net/pleaownedrec.js)
  _OutfitPieces(r) { this.wornPieces.apply(r); }
  _MountState(r) { this.mounts.apply(r); }
  _MountRest(r) { this.mounts.apply(r); }
  _MountRoster(r) { this.mounts.apply(r); }
  _MountInfo(r) { this.mounts.apply(r); }
  _MountText(r) { this.mounts.apply(r); }
  _CartState(r) { this.mounts.apply(r); }
  _CartInfo(r) { this.mounts.apply(r); }
  _CartTypes(r) { this.mounts.apply(r); }
  _EntityUpdate(r) {
    if (r.entityId === this.meId) {
      Object.assign(this.me, { health: r.health, maxHealth: r.maxHealth, mana: r.mana, maxMana: r.maxMana });
      if (r.light) this.me.light = lightPair(r.light);
    } else {
      const c = this._any(r.entityId);
      if (c) { Object.assign(c, { health: r.health, maxHealth: r.maxHealth }); if (r.light) c.light = lightPair(r.light); }
    }
  }
  _moved(id, pos) {
    if (id === this.meId) { this.pos = copy(pos); return; }
    const c = this._any(id);
    if (c) {
      const dx = pos.x - c.pos.x, dz = pos.z - c.pos.z;
      if (Math.hypot(dx, dz) > 0.05) c.dir = [dx, dz];   // (a server's correction of a few hundredths turns nobody)
      c.pos = copy(pos); c.seen = Date.now();
    }
  }
  _EntityMove(r) { if (r.creature) this._moved(r.entityId, r.pos); }
  _EntityTeleport(r) {
    if (r.creature && r.pos) this._moved(r.entityId, r.pos);
    if (r.entityId === this.meId && this.dead) this.dead.moved = true;   // (the respawn's move to the temple, 2 s in)
  }
  _CreaturePush(r) {
    if (r.entityId === this.meId) { this.pos = copy(r.pos); this.epoch = (this.epoch + 1) & 0x7f; }
    else this._moved(r.entityId, r.pos);
  }
  _CreatureTurn(r) {
    const c = r.entityId === this.meId ? this.me : this._any(r.entityId);
    if (c) { c.dir = [r.dx, r.dz]; c.turn = { seq: (c.turn?.seq || 0) + 1, dir: [r.dx, r.dz] }; }   // (a turn in place: view/motion.js)
  }
  // an NPC's suggestions and nodes, by actor type; its body is its template actor's (an NPC of the server's own, a type
  // the game has no model for), on the creatures already here too
  _NpcDef(r) {
    (this.npcDefs ||= new Map()).set(r.actorType, r);
    for (const c of [...this.creatures.values(), ...this.unseen.values()]) if (c.actorType === r.actorType) c.template = r.template;
  }
  // one of the server's own creatures (creatureLook above); a creature already shown in that type takes it at once
  _CreatureDef(r) {
    (this.creatureDefs ||= new Map()).set(r.actorType, r);
    for (const c of [this.me, ...this.creatures.values(), ...this.unseen.values()]) {
      if (c.creatureType === r.actorType || (c.creatureType == null && c.actorType === r.actorType)) Object.assign(c, creatureLook(this.creatureDefs, r.actorType));
    }
    this.regate();
  }
  _Message(r) {
    this.messages = [...this.messages.slice(-49), r];
    // a quest chest opened (its message carries the chest's quest): that quest is held from now on, as on the desktop,
    // which adds it at this message; the server holds it too
    if (r.kind === MSG_CHEST_FOUND && r.args?.[0]) { (this.quests ||= new Set()).add(Number(r.args[0][1])); this.regate(); }
    if (r.kind === MSG_YOU_ARE_DEAD) {   // YouAreDead (255): the exp lost, the levels lost, the stats mask, then items
      const v = (i) => (r.args[i] ? r.args[i][1] : 0);
      this.dead = { lostExp: Number(v(0)), levelsLost: Number(v(1)), at: Date.now(), moved: false };
      this.me.health = 0;
      this.target = null;
    }
  }
}
