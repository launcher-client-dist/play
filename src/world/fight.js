// The fight's rules on the page, no DOM: which request a click or a hotkey sends, which clip a CreatureAnimation
// plays, what a damage looks like, the hotbar's spells, a heal read from a health that rose. The server decides every
// outcome; the page only asks and shows.
import { rightClickCreature, castSelfSpell, castAimingSpell, castGridDirectSpell } from "../net/records.js";
import { GRID_DOWN } from "./aim.js";

// CreatureAnimation's types (the server's attack, spell, damage and block animations) -> the clip it plays (the assets' actors: attack, spell, damaged); a block has no clip of its own
// (a special: a player's second casting move, one of the weapons' clips; a creature's model has none)
export const ANIM = { ATTACK: 10, SPECIAL: 11, SPELL: 12, DAMAGE: 13, BLOCK: 19 };
export const CLIP_OF = { [ANIM.ATTACK]: "attack", [ANIM.SPECIAL]: "special", [ANIM.SPELL]: "spell", [ANIM.DAMAGE]: "damaged" };

// the damage text: the game's own (ApogeaThick, the face (236,238,244), a 2-px outline (23,23,24): measured on a real
// frame, physical). The other elements' colours are PLACEHOLDERS (the client's per-element colours are not read yet).
export const ELEMENTS = ["Physical", "Energy", "Fire", "Poison", "Death", "Earth", "Holy", "Water", "Mystic", "Time", "Light", "Conjure"];
export const DAMAGE_OUTLINE = [23, 23, 24];
export const ELEMENT_RGB = [
  [236, 238, 244], [176, 128, 255], [255, 140, 60], [120, 220, 90], [170, 170, 190], [196, 152, 92],
  [255, 230, 120], [90, 170, 255], [214, 112, 255], [120, 220, 220], [255, 248, 200], [255, 184, 96],
];
export const HEAL_RGB = [110, 230, 110];   // PLACEHOLDER (a heal has no record of its own: read from the health)
export const damageColor = (element) => ELEMENT_RGB[element] || ELEMENT_RGB[0];

// what a CreatureDamage shows: null for a damage under 1 (the desktop shows nothing then), else the number in its element's colour; `dies` at 0 health
export function hitView(rec) {
  return { text: rec.damage >= 1 ? String(rec.damage) : null, color: damageColor(rec.element), dies: rec.health === 0 };
}

// a heal read from our own health rising: the regeneration ticks (UpdateStats' healthRegen per tick) are not heals;
// anything above one tick's regeneration is (a potion, a spell). null: no heal to show.
export function healOf(before, after, regen = 0) {
  if (!before || after == null || after <= before) return null;   // (from 0: the respawn's full health, no heal)
  const gain = after - before;
  return gain > Math.max(1, regen) ? gain : null;
}

// the experience a kill (or a quest) gave, read from our own stats: the desktop shows the gain as a white number over
// the character, a second after the stats changed, in the damage number's font and size (no "+", no thousands
// separator). Experience comes as a 64-bit count; before = null (the first stats after entering the world): nothing.
// A loss (a death) shows nothing here: the death screen tells it.
export const EXP_RGB = [255, 255, 255];
export const EXP_DELAY_MS = 1000;
export function expGainOf(before, after) {
  if (before == null || after == null) return null;
  const gain = Number(BigInt(after) - BigInt(before));
  return gain > 0 ? gain : null;
}
export const expText = (gain) => String(Math.trunc(gain));

// the attack request for a creature (the desktop's right click / the page's click): RightClickCreature at its place;
// the same creature again toggles the attack off (the server answers SetTarget 0)
export const attackRequest = (creature) => rightClickCreature(creature.id, creature.pos);

// what a left click / tap on a creature does: a mouse only selects it (the attack is the right click's); a finger's tap
// keeps attacking monsters (a phone has no right click)
export const leftClickOnCreature = (touch) => (touch ? "attack" : "select");

// the hotbar: the known spells the spell table has, in their type order, on keys 1..9
export function hotbar(known, table) {
  return [...known].filter((t) => table && table[String(t)]).sort((a, b) => a - b).slice(0, 9)
    .map((t, i) => ({ key: i + 1, type: t, ...table[String(t)] }));
}

// a spell's request: a self spell on us; a grid or an aimed spell at the target's place when there is a target, else
// at the cell under the cursor, else at our own feet (the server checks the distance and the line). The places are
// standing heights; a grid spell's goes down to the floor cube's middle, as the desktop sends it (GRID_DOWN).
export function castRequest(spell, { target = null, cursor = null, me = null } = {}) {
  if (spell.kind === "self") return castSelfSpell(spell.type);
  const at = target || cursor || me;
  if (!at) return null;
  if (spell.kind === "grid") return castGridDirectSpell(spell.type, { x: Math.round(at.x), y: at.y - GRID_DOWN, z: Math.round(at.z) });
  return castAimingSpell(spell.type, { x: at.x, y: at.y, z: at.z });
}

// The cooldown the touch bar shows after a cast. The server holds the real one (a refused cast is answered with the refund
// effect, 151); what the page knows for sure is the global cooldown every cast starts (the server's GLOBAL_COOLDOWN, 1.1 s),
// plus a spell's own group cooldown when the spell table carries it as `cd` seconds (the table the page loads has none yet:
// then the global one alone). `seconds`: that group cooldown as this player has it (the traits' and runes' cuts:
// world/spells.js's cooldownSeconds), else the table's. The ring is a hint: a tap is always sent, and the server decides.
export const GLOBAL_COOLDOWN_S = 1.1;
export class Cooldowns {
  constructor(now = () => Date.now()) { this.now = now; this.until = new Map(); this.gcdUntil = 0; this.span = new Map(); }
  start(sp, seconds = sp?.cd) {
    const t = this.now(), group = sp && sp.cd > 0 && seconds > 0 ? seconds * 1000 : 0;
    this.gcdUntil = t + GLOBAL_COOLDOWN_S * 1000;
    if (group) this.until.set(sp.type, t + group);
    this.span.set(sp.type, Math.max(group, GLOBAL_COOLDOWN_S * 1000));
  }
  // {left: seconds, frac: 0..1 of the cooldown still to run} for a spell; null when it is ready
  of(sp) {
    const t = this.now(), end = Math.max(this.gcdUntil, this.until.get(sp.type) || 0);
    if (end <= t) return null;
    const span = this.span.get(sp.type) || GLOBAL_COOLDOWN_S * 1000;
    return { left: (end - t) / 1000, frac: Math.min(1, (end - t) / span) };
  }
  clear() { this.until.clear(); this.gcdUntil = 0; }
}

// the effect types the page draws nothing for: 151 the cooldown refund (a refused cast's), and lights
export const QUIET_EFFECTS = new Set([151]);

// an attack the server has not answered (SetTarget) in this long was refused: the chase ends (in a protection zone
// the answer is Message 52 alone; a player with PvP off gets SetTarget 0)
export const ATTACK_ANSWER_MS = 1500;
export const MSG_NOT_IN_PZ = 52;
// a corpse: the item that appears within this long and this near where a creature died (the server's corpse item, e.g.
// type 36 for a rat; the page draws a PLACEHOLDER for it, no item models yet)
export const CORPSE_MS = 4000, CORPSE_CELLS = 1.5;

// chase: within this many cells of the target, the page stops walking to it (a melee swing reaches 1 cell, diagonals)
export const MELEE_REACH = 1.45;

// The chase as the desktop walks it: the character's own reach, its range stat over ten cells (the stats record's
// `range`: 13 bare-handed, a bow's 60), measured as the server measures a swing (the larger axis to a creature, straight
// to a player); the walk stops this far inside it, as the desktop's does (1.3 -> 0.95, 6 -> 5.65), and starts again
// once the target is out of that.
export const DEFAULT_RANGE = 13;
export const REACH_INSIDE = 0.35;
export const reachOf = (skills) => (Number(skills?.range) > 0 ? Number(skills.range) : DEFAULT_RANGE) / 10;
export const reachDistance = (me, c) => {
  const dx = Math.abs(c.pos.x - me.x), dz = Math.abs(c.pos.z - me.z);
  return c.kind === "player" ? Math.hypot(dx, dz) : Math.max(dx, dz);
};
// -> whether the chase should walk now: the target farther than the reach less REACH_INSIDE
export const chaseWalks = (me, c, skills) => reachDistance(me, c) > reachOf(skills) - REACH_INSIDE;

// The colour of a creature's health bar by its percentage: colour bands at
// 75/50/35/25/15/10/5 %, with the desktop's eight colours (green at the top, dark red at the bottom).
export const HEALTH_BANDS = [[75, "#6ac322"], [50, "#9cdb43"], [35, "#bcdd35"], [25, "#ffd541"], [15, "#f9a31b"], [10, "#fa6a0a"], [5, "#df3e23"], [0, "#73172d"]];
export const healthBarColor = (pct) => (HEALTH_BANDS.find(([lo]) => pct >= lo) || HEALTH_BANDS[7])[1];
