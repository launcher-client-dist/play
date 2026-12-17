// Which sound a server record makes, at the moments the desktop plays one (no DOM, no audio: a list of plays that
// audio/sound.js's player then plays). The server sends no sound ids of its own: each sound comes from the record and
// the sound table (the assets' manifest: effects, creature sounds, hit sounds, interface sounds).
//
// - Effect: the effect's own sound where it lands; none on a creature the desktop does not show (audio/hearing.js), none
//   for the expiry ping on a creature or the player, none for an effect on the ground it would not show.
// - CreatureAnimation: the creature's sound for that animation (attack, special: a spell's too, damage, block, dash;
//   dig plays its attack sound), at the creature, by the sound's chance; walking and the action animation have none;
//   none for a creature the desktop does not show. Each animation holds the creature in it for the record's
//   stagger + 0.15 s (adding up); after that a monster stands or walks again at once, a player or NPC once half a
//   second has passed since its last action (at once when it walks). An attack while the creature is still in an
//   attack restarts it with no sound; a player's or NPC's block (or action) while it is in anything but standing,
//   a block or an action is refused, with no sound.
// - CreatureDamage: at 0 health the creature's death sound (once, by its chance), a moment after a swing that killed
//   it; a physical hit of 1 or more the hit sound of the creature hit (its blood, bone, rock...) at it, after
//   2 / the attacker's attack speed seconds when the hit came with a swing. Neither for a creature the desktop does
//   not show as the record comes (it shows no damage on one: no number, no hit effect).
// - CreatureSpeak from a monster in view (players and NPCs have no voice): its voice (by its chance); none from one
//   the desktop does not show, and a yell only from the player's own floor.
// Whether the desktop shows a creature or an effect: audio/hearing.js (sight, once the page has the map); before that,
// a creature at least a floor above the player and an effect deep under its floor count as not shown.
// - CreatureTurn while pointing: a ping and the pointer's voice at it.
// - SetTarget: the target sound (2D), or the untarget sound when the target is gone.
// - OpenContainer (a new window): the open sound; CloseContainer: the close sound.
// - Message: the message's own sound, not placed (world/messages.data.js: a found chest, a refusal, a locked door).

import { MSG_SHOW } from "../world/messages.data.js";
import { stayOpen, STAY_SOUND } from "../world/lids.js";
import { voiceSound, hurtSound, HURT_GAP_S } from "./voices.js";
export const ANIM_NAMES = { 10: "Attack", 11: "Special", 12: "Special", 13: "Damage", 14: "Attack", 19: "Block", 21: "Dash" };
// the animation each record sets (its own name: a spell is "Spell", a dig "Dig")
export const ANIM_SET = { 10: "Attack", 11: "Special", 12: "Spell", 13: "Damage", 14: "Dig", 15: "Run", 19: "Block", 20: "Action", 21: "Dash" };
export const BUSY_S = 0.5;            // a player's or NPC's action keeps it from standing this long
export const HOLD_EXTRA_S = 0.15;     // each animation holds the creature for its stagger + this (adding up, 1 a second off)
export const FLOOR = 2;               // under this far up or down: the player's own floor
export const DEEP = 14.5;             // an effect this far under the player's floor may be out of sight: not heard
export const EXPIRE_EFFECT = 33;      // the expiry ping: silent on a creature or the player
export const HIT_SHOWN_ONLY = true;   // a hit sounds only on a creature the desktop shows
const PHYSICAL = 0, ANIM_ATTACK = 10, SAY_YELL = 3;
export const MONSTER_KINDS = new Set(["monster", "boss", "summon"]);
const NOT_BUSY = new Set(["Idle", "Run", "Sit", "Death", "Damage"]);   // the animations that do not keep it from standing
const ASKS_IDLE = new Set(["Block", "Drink", "Action", "Point"]);      // a player's or NPC's: only from standing...
const LETS = new Set(["Block", "Drink", "Action"]);                    // ...or from one of these
const MY_HOLDS = new Set([10, 11, 13, 14, 15]);                        // the player's own records that hold

// the sound id of an actor's animation, or null. who: {actorType, female, creatureType}. One of the server's own
// creatures (world/state.js creatureLook) has only the death and damage sounds of audio/voices.js, as on the desktop: its
// other animation and voice sounds go by the type it appears in, which has none (its rows actor gives it only the hit sound)
export function animSound(manifest, who, anim) {
  if (who && who.creatureType != null) return voiceSound(who.creatureType, anim);
  if (!who || who.actorType == null) return null;
  const row = manifest?.anims?.[`${who.actorType}${who.female ? "f" : ""}`];
  return row?.[anim] ?? null;
}

// the desktop's chance roll: 0..99 below the sound's chance
export function rolls(manifest, id, random = Math.random) {
  const r = manifest?.sounds?.[id];
  if (!r) return false;
  return Math.floor(random() * 100) < r[4];
}

export class SoundTriggers {
  // world: world/state.js's World; manifest: the sound table; o: {random, now (ms)}
  constructor(world, manifest, o = {}) {
    Object.assign(this, { world, manifest });
    this.random = o.random || Math.random;
    this.lidAt = o.lidAt || null;     // (pos) -> the lid there ({close: its sound id}) or null: its close sound comes when it lands
    this.now = o.now || (() => performance.now());
    this.state = new Map();           // id -> {anim, holdEnd, busyEnd, walkEnd (ms)}: the animation it is in
    this.died = new Set();            // ids whose death was heard
    this.windows = new Set();         // open container windows
    this.speeds = new Map();          // id -> its attack speed (as it appeared)
  }
  who(id) {
    const w = this.world;
    if (id === w.meId) return { id, me: true, kind: "player", actorType: w.me.actorType, creatureType: w.me.creatureType ?? null, female: !!w.me.female, pos: w.pos, attackSpeed: w.me.skills?.attackSpeed };
    const c = w.creatures.get(id);
    return c ? { id, kind: c.kind, actorType: c.actorType, creatureType: c.creatureType ?? null, female: !!c.female, pos: c.pos, attackSpeed: this.speeds.get(id) ?? c.attackSpeed } : null;
  }
  // a creature the desktop does not show (audio/hearing.js's Sight); without the map yet: one above the player's floor
  hidden(w) {
    if (!w || w.me || !w.pos) return false;
    if (this.sight) return this.sight.actorHidden(w.id, w.pos);
    const me = this.world.pos;
    return !!(me && w.pos.y - me.y >= FLOOR);
  }
  // an effect on the ground the desktop would not show
  effectHidden(pos) {
    if (!pos) return false;
    if (this.sight) return this.sight.effectHidden(pos);
    const me = this.world.pos;
    return !!(me && pos.y + DEEP < me.y + FLOOR);
  }
  sameFloor(w) {
    const me = this.world.pos;
    return !!(w && w.pos && me && Math.abs(w.pos.y - me.y) < FLOOR);
  }
  st(id) {
    let s = this.state.get(id);
    if (!s) this.state.set(id, (s = { anim: "Idle", holdEnd: 0, busyEnd: 0, walkEnd: 0 }));
    return s;
  }
  // the animation a creature is in now: held while its hold lasts; then walking (still walking as the hold ended),
  // else standing: a monster at once, a player or NPC once its last action's half second is over
  current(s, monster, now) {
    if (now < s.holdEnd) return s.anim;
    if (now < s.walkEnd) return "Run";
    if (monster || now >= s.busyEnd) return "Idle";
    return s.walkEnd > s.holdEnd ? "Run" : s.anim;   // (walked since: it stays in the walk until the half second is over)
  }
  // -> [{id, pos?, volume?, pitch?, far?, delay? (s)}]
  plays(rec) {
    const M = this.manifest, out = [];
    const at = (id, pos, more = {}) => { if (id != null && M.sounds[id]) out.push({ id, pos: pos ? { ...pos } : null, ...more }); };
    switch (rec.type) {
      case "Effect": {
        if (rec.effectType == null) break;
        if (rec.actorId) {
          const w = this.who(rec.actorId);
          if (w && (this.hidden(w) || rec.effectType === EXPIRE_EFFECT)) break;
        } else if (this.effectHidden(rec.pos)) break;
        at(M.effects?.[rec.effectType], rec.pos);
        if (rec.effectType === 102 && this.lidAt) {   // a chest's lid swings shut again and its prop's close sound plays as it lands
          const lid = this.lidAt(rec.pos);
          if (lid && stayOpen(this.world?.lastChest, rec.pos)) at(STAY_SOUND, rec.pos, { delay: 0.5 });   // a first open of a quest chest: it stays open
          else if (lid?.close) at(lid.close, rec.pos, { delay: 0.7 });
        }
        break;
      }
      case "CreatureAnimation": {
        const name = ANIM_NAMES[rec.anim], set = ANIM_SET[rec.anim], w = this.who(rec.entityId);
        if (!w || !set) break;
        const now = this.now(), s = this.st(rec.entityId), monster = MONSTER_KINDS.has(w.kind);
        const cur = this.current(s, monster, now);
        if (!w.me || MY_HOLDS.has(rec.anim)) s.holdEnd = Math.max(now, s.holdEnd) + ((rec.stagger || 0) + HOLD_EXTRA_S) * 1000;
        if (rec.anim === ANIM_ATTACK && cur.includes("Attack")) { s.anim = cur; break; }   // (restarted, no sound)
        if (this.hidden(w)) { s.anim = cur; break; }                                      // (a hidden creature: nothing)
        if (!monster && ASKS_IDLE.has(set) && !(cur.includes("Idle") || LETS.has(cur))) { s.anim = cur; break; }   // (refused)
        s.anim = set;
        if (!monster && !NOT_BUSY.has(set)) s.busyEnd = now + BUSY_S * 1000;
        if (!name) break;
        const id = animSound(M, w, name);
        if (id != null && rolls(M, id, this.random)) at(id, w.pos);
        break;
      }
      case "EntityMove": case "EntityTeleport":
        // (it walks for about a step: once its hold is over, it is walking, not in its action)
        if (rec.type === "EntityMove") this.st(rec.entityId).walkEnd = this.now() + BUSY_S * 1000;
        break;
      case "CreatureAppear":
        this.died.delete(rec.entityId);
        this.speeds.set(rec.entityId, rec.attackSpeed);
        break;
      case "EntityDisappear":
        this.state.delete(rec.entityId);
        if (rec.creature) this.speeds.delete(rec.entityId);
        break;
      case "UpdateStats":
        if (rec.skills?.health > 0) this.died.delete(this.world.meId);
        break;
      case "CreatureDamage": {
        const t = this.who(rec.targetId);
        if (!t) break;
        if (rec.health === 0 && !this.died.has(rec.targetId)) {
          this.died.add(rec.targetId);
          const id = animSound(M, t, "Death");
          if (id != null && !this.hidden(t) && rolls(M, id, this.random)) {
            // (after a killing swing: 2 / the attacker's attack speed, held between 0.05 and 0.2 s)
            const a = rec.anim === ANIM_ATTACK ? this.who(rec.attackerId) : null;
            const delay = a && a.attackSpeed > 0 ? Math.min(0.2, Math.max(0.05, 2 / a.attackSpeed)) : 0;
            at(id, t.pos, delay ? { delay } : {});
          }
        }
        if (rec.damage >= 1 && rec.element === PHYSICAL && !this.hidden(t)) {
          const a = rec.anim === ANIM_ATTACK ? this.who(rec.attackerId) : null;
          const delay = a && a.attackSpeed > 0 ? 2 / a.attackSpeed : 0;
          at(M.hit?.[t.actorType], t.pos, delay ? { delay } : {});
        }
        // a creature with a cry for every hit that leaves it alive: once for the records of one hit
        const cry = rec.health > 0 && rec.damage > 0 && t.creatureType != null ? hurtSound(t.creatureType) : null;
        if (cry != null && !this.hidden(t)) {
          const now = this.now(), s = this.st(rec.targetId);
          if (!(s.cryAt != null && now >= s.cryAt && now - s.cryAt < HURT_GAP_S * 1000)) { s.cryAt = now; at(cry, t.pos); }
        }
        break;
      }
      case "CreatureSpeak": {
        if (rec.channel || rec.speakerId == null || rec.speakType > 3) break;
        const w = this.who(rec.speakerId);
        if (!w || !MONSTER_KINDS.has(w.kind)) break;
        if (rec.speakType === SAY_YELL ? !this.sameFloor(w) : this.hidden(w)) break;
        const id = animSound(M, w, "Voice");
        if (id != null && rolls(M, id, this.random)) at(id, w.pos);
        break;
      }
      case "CreatureTurn": {
        if (!rec.pointing) break;
        const w = this.who(rec.entityId);
        if (!w) break;
        at(M.ui?.ping, w.pos);
        at(animSound(M, w, "Voice"), w.pos);
        break;
      }
      case "SetTarget": {
        const known = rec.targetId && this.who(rec.targetId);
        at(known ? M.ui?.selectTarget : M.ui?.unselectTarget, null);
        break;
      }
      case "Message":   // a message's own sound, not placed (world/messages.data.js; a death's and a logout's have none here)
        at(MSG_SHOW[rec.kind]?.[1] || null, null);
        break;
      case "OpenContainer":
        if (!this.windows.has(rec.index)) at(M.ui?.openContainer, null);
        this.windows.add(rec.index);
        break;
      case "CloseContainer":
        if (this.windows.delete(rec.index)) at(M.ui?.closeInterface, null);
        break;
      case "EnterGame":
        this.windows.clear(); this.died.clear(); this.state.clear(); this.speeds.clear();
        break;
    }
    return out;
  }
}
