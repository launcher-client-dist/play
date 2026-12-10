// Aiming a line spell, no DOM: the strip the desktop lays on the ground while a line spell (an aimed spell: Energy Bolt,
// Fireball, Rock Throw, Energy Hull, Water Wave...) is being aimed, and the rule of its keys and clicks.
//
// The desktop's rule:
//  - A Skill key whose spell is aimed does not cast: it starts the aim (any aim already running ends first; the same key
//    again starts it over). A spell the player cannot pay for, or one still cooling down, shows no strip: the line "You
//    don't have enough mana." or "You are exhausted." instead.
//  - While aiming, the strip lies on the ground from the character toward the mouse, every frame (it follows the walk
//    and the mouse). Its size and its texture's tiling are the spell's projectile's own (the spell table's `aim`: width,
//    length, tiling across, tiling along). It is a flat band of light grey-blue diagonal dashes between two thin side
//    lines, lying at the height of the character's position (about its waist, not the ground), shown over the world's
//    walls and blocks. Its middle is 0.55 of its length from the character, so it runs from 0.05 to 1.05 lengths out.
//  - The mouse point is where the pointer's ray meets the flat plane half a unit under the character's position, not the
//    ground under the pointer.
//  - A left button release casts: the aimed spell's record (CastAimingSpell) carries that point. With Smartcast on (the
//    Options), letting go of the Skill key casts too, when the left button is not held.
//  - Escape and the Cancel Attack key end the aim (that press does nothing else); another Skill key ends it and starts its
//    own spell. A right click leaves it on. A selected target changes nothing: the spell goes toward the mouse.
import { facingOf } from "./facing.js";
import { casterOf, manaCost, runeBonus } from "./spells.js";

// Whether the player can pay for a spell now, as the desktop checks before it shows the strip: the mana it costs (the
// player's own cost), or, for a spell that may be paid with health (or with the trait that allows it), a health over
// twice that cost. -> null (it can), or the desktop's line's key: "NotEnoughMana", or "NotEnoughHealth" for a spell that
// may be paid with health. Unknown numbers (no stats yet): null (the server decides).
export const HEALTH_PAY_TRAIT = 154;
export function payRefusal(type, sp, world) {
  const me = world?.me;
  const mana = me?.mana ?? me?.skills?.mana;
  if (!Number.isFinite(mana)) return null;
  const c = casterOf(world), cost = manaCost(type, sp, c);
  if (mana >= cost) return null;
  if (!(sp.health || c.traits.has(HEALTH_PAY_TRAIT))) return "NotEnoughMana";
  const health = me?.health ?? me?.skills?.health;
  return Number.isFinite(health) && health > cost * 2 ? null : "NotEnoughHealth";
}

// A spell aimed at a cell (Conjure Fire...) is aimed the same way on the desktop: its Skill key shows a mark on the cell
// under the mouse (the cell the pointer's ray meets on the ground, following the mouse), and the left button's release
// (or the key let go, with Smartcast) casts at that cell; a selected target changes nothing. The mark: a pale blue square
// ring round the cell's middle, the ground showing between it and a filled square inside (the desktop's, at 1600x900).
// The record's point (CastGridDirectSpell): the cell's x and z, and its height half a cell under the ground's top (the
// floor cube's middle: the desktop sends -5.5 over ground whose top is -5, where a character stands at -4.2).
export const GRID_RGB = [155, 173, 203];
// the mark's squares, as half-sides in cells: the ring's outer and inner edges, the filled square inside
export const GRID_MARK = [0.47, 0.36, 0.235];
// a standing height (a creature's, the character's) down to the floor cube's middle: the stand (0.8) and half a cell
export const GRID_DOWN = 1.3;
export const gridCastPoint = (cell) => ({ x: cell.x, y: cell.y - 0.5, z: cell.z });
export const aimsAtCell = (sp) => !!sp && sp.kind === "grid";

// A spell aimed at a cell reaches only so far: the server refuses a cell farther from the caster than the spell's distance
// (one more for Dash with Razor Sprint and for Thrash with Cannon Ball, plus the worn runes' range), measured between the
// floors' tops. The desktop's mark never rests on such a cell when another will do: when the cell under the mouse cannot
// take the spell, the mark goes to the first cell that can, found by a search spreading out from the mouse's cell over
// the cells one can walk to from it, each cell's neighbours looked at in a fixed order (south, east, south-east, north,
// north-east, west, north-west, south-west: NEAR_ORDER, as x and z steps), from at most NEAR_LOOKS cells. So Dash with the
// mouse far away goes its full reach toward it. None found: the mark stays on the mouse's cell and the cast is refused
// (the aim stays on). "Can take the spell" here is a floor one can stand on within the reach (the desktop also looks at
// the line to the cell and what stands on it; those the server still refuses).
export const RAZOR_SPRINT = 232, CANNON_BALL = 226;
export const NEAR_ORDER = [[0, -1], [1, 0], [1, -1], [0, 1], [1, 1], [-1, 0], [-1, 1], [-1, -1]];
export const NEAR_LOOKS = 76;
// the spell's reach in cells for this caster (casterOf's: traits, worn runes)
export function gridReach(sp, c) {
  const more = (sp.type === 7 && c.traits.has(RAZOR_SPRINT)) || (sp.type === 70 && c.traits.has(CANNON_BALL)) ? 1 : 0;
  return (sp.dist || 0) + more + runeBonus("range", sp, c);
}
// a cell {x, y: its floor's top, z} within `reach` of the caster's cell `me` (the same)
export const withinReach = (me, cell, reach) => Math.hypot(cell.x - me.x, cell.y - me.y, cell.z - me.z) <= reach + 1e-6;
// The cell the mark rests on for the mouse's cell `hover`: {cell, ok} (ok: the spell can go there), or null (no cell under
// the mouse). step(cell, dx, dz) -> the neighbour one can walk to that way ({x, y, z} and whatever it needs), or null.
export function gridAimCell(hover, me, reach, step) {
  if (!hover) return null;
  if (withinReach(me, hover, reach)) return { cell: hover, ok: true };
  const queue = [hover], seen = new Set();   // (as the desktop's: the mouse's own cell is not marked seen)
  for (let looks = 0; queue.length && looks < NEAR_LOOKS; looks++) {
    const cur = queue.shift();
    for (const [dx, dz] of NEAR_ORDER) {
      const n = step(cur, dx, dz), k = n && `${n.x},${n.y},${n.z}`;
      if (!n || seen.has(k)) continue;
      if (withinReach(me, n, reach)) return { cell: n, ok: true };
      queue.push(n);
      seen.add(k);
    }
  }
  return { cell: hover, ok: false };
}

// the strip's look: the texture's colour (an 8 x 8 diagonal line, the rest clear) and its middle's place along it
export const STRIP_RGB = [165, 190, 205];
export const STRIP_TEX = 8;
export const MID = 0.55;
// the mouse plane: this far under the character's position
export const PLANE_DOWN = 0.5;
// a phone's tap: the strip shown this long where the spell went
export const FLASH_S = 0.3;
// A phone has no mouse: a tap on a line spell's button casts at once (toward the target, else ahead), the strip shown
// FLASH_S where it went; a drag from the button aims (the strip follows the finger, lifting it casts, back on the button
// cancels). false: a tap starts the aim as the desktop's key does, and a tap on the ground casts there.
export const TAP_CASTS = true;
// a drag from a button starts the aim once the finger is this far (CSS pixels) out of it
export const DRAG_PX = 12;

// a spell's strip: {width, length, tileX, tileY}, or null (not an aimed spell, or no strip for it)
export function stripOf(sp) {
  if (!sp || sp.kind !== "aim" || !Array.isArray(sp.aim) || sp.aim.length < 4) return null;
  const [width, length, tileX, tileY] = sp.aim;
  return width > 0 && length > 0 ? { width, length, tileX, tileY } : null;
}

// the unit direction from `me` toward `at` on the ground ({x, z}); a point on the character: north (the desktop's
// angle of 0)
export function dirTo(me, at) {
  const dx = at.x - me.x, dz = at.z - me.z, d = Math.hypot(dx, dz);
  return d > 1e-6 ? { x: dx / d, z: dz / d } : { x: 0, z: 1 };
}

// The strip's four corners on the ground (game axes: x east, z north) for a character at `me` aiming toward `at`, with
// the texture's coordinates: [{x, z, u, v}] near-left, near-right, far-right, far-left (left and right seen from the
// character looking along the aim). The texture runs as the desktop's quad: v is the tiling along at the character's end
// and 0 at the far end; u is 0 on the aim's right and the tiling across on its left.
export function stripCorners(me, at, strip) {
  const f = dirTo(me, at), r = { x: f.z, z: -f.x };   // r: the aim's right (facing north, the east)
  const { width: w, length: L, tileX, tileY } = strip;
  const c = { x: me.x + f.x * MID * L, z: me.z + f.z * MID * L };
  const p = (along, across, u, v) => ({ x: c.x + f.x * along + r.x * across, z: c.z + f.z * along + r.z * across, u, v });
  // (the desktop's quad: its forward points back at the character, its x to the right of that forward: the aim's left)
  return [p(-L / 2, -w / 2, tileX, tileY), p(-L / 2, w / 2, 0, tileY), p(L / 2, w / 2, 0, 0), p(L / 2, -w / 2, tileX, 0)];
}

// the strip's reach along the aim: [from, to] lengths from the character's position
export const stripSpan = (strip) => [(MID - 0.5) * strip.length, (MID + 0.5) * strip.length];

// The record's point for a cast at the mouse point: the plane's point as the desktop sends it
export const castPoint = (at, me) => ({ x: at.x, y: me.y - PLANE_DOWN, z: at.z });

// A phone's tap (no mouse): toward the current target, else straight ahead of the character, the strip's length out
export function tapPoint(me, { target = null, facing = null, strip = null } = {}) {
  if (target) return { x: target.x, y: me.y - PLANE_DOWN, z: target.z };
  const f = facing && Math.hypot(facing[0], facing[1]) > 1e-6 ? facing : [0, 1];
  const d = Math.hypot(f[0], f[1]), L = strip ? strip.length : 6;
  return { x: me.x + (f[0] / d) * L, y: me.y - PLANE_DOWN, z: me.z + (f[1] / d) * L };
}
// the character's facing from its model's yaw (view.actorOf's rot and rest) -> [dx, dz]
export const facingFrom = (actor) => (actor && Number.isFinite(actor.rot) ? facingOf(actor.rot, actor.rest || undefined) : null);

// The aim's state (the input's rules, no DOM): start / cancel / release / keyUp answer what to do.
export class Aim {
  constructor() { this.spell = null; this.key = null; this.strip = null; this.grid = false; }
  get on() { return this.spell != null; }
  // a Skill key `key` (1..9) pressed with its spell: true when an aim started (an aimed spell with a strip, or a spell
  // aimed at a cell: its mark)
  start(sp, key) {
    this.cancel();
    const strip = stripOf(sp), grid = !strip && aimsAtCell(sp);
    if (!strip && !grid) return false;
    Object.assign(this, { spell: sp, key, strip, grid });
    return true;
  }
  cancel() { const was = this.on; this.spell = null; this.key = null; this.strip = null; this.grid = false; return was; }
  // the left button let go: the spell to cast (the aim ends), or null
  release() { if (!this.on) return null; const sp = this.spell; this.cancel(); return sp; }
  // a Skill key let go: with Smartcast on and the left button not held, the spell to cast (its own key only), else null
  keyUp(key, { smartcast = false, buttonHeld = false } = {}) {
    if (!this.on || !smartcast || buttonHeld || key !== this.key) return null;
    return this.release();
  }
}
