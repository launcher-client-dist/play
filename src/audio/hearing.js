// What the player can hear, as the desktop decides it: a creature's sounds (its animations, its voice, its death, an
// effect on it) play only while the desktop shows it, and an effect on the ground only where it would be seen. The
// sounds themselves are then placed and scaled by distance (audio/sound.js); this is only whether they play.
//
// The desktop's rules, as the page follows them:
// - the level cut: under a roof or a floor above the player, the levels from the player's standing height + 17 (rounded,
//   halves to even) up are cut away (view/levels.js: the hidden level H; 32 under the open sky); a creature whose
//   height + 16 reaches H is not shown, nor heard;
// - a creature more than 14 above or below the player is not shown;
// - a creature under a cover (a cube in the 16 cells over its head, and one over its feet among the cubes the cut leaves)
//   is not shown when both the line from the player to it and the line from the camera to it cross a cube (the camera's
//   line only through the cubes the cut leaves): a creature in a cellar under the player's floor is not heard;
// - the player's target is always shown;
// - an effect on the ground (no creature): not seen at or above the cut (its height + 14.5 not under H); under it, seen
//   when the 15 cells over it are open, else unless the lines from the player, from the camera and straight up from it
//   (all 1.5 over it) each cross a cube.
// The lines walk the map's cells from one end to the other (a 3D Bresenham line, positions rounded halves to even, the
// far end not counted); a ramp does not stop them, any other cube does (the desktop also lets an invisible wall through;
// the page's map counts those with its buried blocks, which stop a line, so they stop it here too).
// An NPC has its own rule: the level cut the same, no height limit, and under a cover (a cube in the 15 cells over it)
// it is hidden when the lines from the player, from the camera and straight up from it each cross a cube.
// The page draws by the same rules (app.js: a creature these hide is not drawn).
// Not followed: the desktop's distance cut on its lowest quality settings (the page has none), and the few NPCs it shows
// or hides by a quest's state.
import { levelsFor, coveredAt } from "../view/levels.js";
import { eyeAt, tOf } from "../view/deskzoom.js";

export const LEVEL_ADD = 16;     // a height to its grid level
export const TOO_HIGH = 14;      // a creature this far above or below the player is not shown
export const UP_CELLS = 16;      // a cover: a cube within this many cells over
export const EFFECT_ADD = 14.5;  // an effect is seen only while its height + this is under the cut
const GRID_TOP = 32;

// the desktop's rounding (halves to even)
export function roundEven(v) {
  const f = Math.floor(v), d = v - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

// the cube kinds (vendor/cdata.js KINDS) a line of sight passes: the ramps (slopeN..slopeW)
export const SEE_THROUGH = new Set([10, 11, 12, 13]);

// the camera's eye in game axes, from the view's state (x, y: the feet, z, yaw, zoom), as view/scene.js places it
export function eyeOf(S) {
  if (!S) return null;
  const e = eyeAt(tOf(S.zoom)), yaw = (S.yaw * Math.PI) / 180;
  return { x: S.x - Math.sin(yaw) * e.back, y: S.y + e.up, z: S.z - Math.cos(yaw) * e.back };
}

// hooks: {cellAt(x, z) -> {cubes: [{y, kind}]} | null, me() -> {x, y, z}, eye() -> {x, y, z} | null, target() -> id}
export class Sight {
  constructor(hooks) { this.h = hooks; }
  // the hidden level H for the player now (32: nothing cut)
  level() {
    const me = this.h.me?.();
    if (!me) return GRID_TOP;
    const cell = this.h.cellAt(Math.round(me.x), Math.round(me.z));
    return levelsFor(me.y, coveredAt(cell?.cubes, me.y)).hidden;
  }
  // a cube in grid cell (x, y, z) that stops a line (H: only the cubes the cut leaves; null: all)
  blocks(x, y, z, H = null) {
    if (y + LEVEL_ADD < 0 || y + LEVEL_ADD >= GRID_TOP) return false;
    const cell = this.h.cellAt(x, z);
    if (!cell) return false;
    for (const c of cell.cubes) {
      if (c.y !== y || SEE_THROUGH.has(c.kind)) continue;
      if (H != null && c.y + LEVEL_ADD > H) continue;
      return true;
    }
    return false;
  }
  // a cube in the cells over p (its own cell up, 16 of them, the grid's top at most)
  coverOver(p, H = null) {
    const x = roundEven(p.x), y0 = roundEven(p.y), z = roundEven(p.z);
    if (y0 + LEVEL_ADD < 0 || y0 + LEVEL_ADD >= GRID_TOP) return false;
    const top = Math.min(y0 + LEVEL_ADD + UP_CELLS, GRID_TOP) - LEVEL_ADD;
    for (let y = y0; y < top; y++) if (this.blocks(x, y, z, H)) return true;
    return false;
  }
  // the line a -> b crosses a cube (its cells from a's, b's not counted)
  line(a, b, H = null) {
    let x = roundEven(a.x), y = roundEven(a.y), z = roundEven(a.z);
    const dx = roundEven(b.x) - x, dy = roundEven(b.y) - y, dz = roundEven(b.z) - z;
    const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, sz = dz < 0 ? -1 : 1;
    const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
    // the long axis (the desktop's order on a tie: x, then z over y unless y is the longest outright)
    const axis = ay <= ax && az <= ax ? "x" : ay < ax || ay < az ? "z" : "y";
    const L = axis === "x" ? ax : axis === "y" ? ay : az;
    let e1 = -L, e2 = -L;   // the two short axes' errors
    for (let i = 0; i < L; i++) {
      if (this.blocks(x, y, z, H)) return true;
      if (axis === "x") {
        const ny = ay * 2 + e1, nz = az * 2 + e2;
        if (ny >= 1) { y += sy; e1 = ny - 2 * L; } else e1 = ny;
        if (nz >= 1) { z += sz; e2 = nz - 2 * L; } else e2 = nz;
        x += sx;
      } else if (axis === "y") {
        const nx = ax * 2 + e1, nz = az * 2 + e2;
        if (nx >= 1) { x += sx; e1 = nx - 2 * L; } else e1 = nx;
        if (nz >= 1) { z += sz; e2 = nz - 2 * L; } else e2 = nz;
        y += sy;
      } else {
        const nx = ax * 2 + e1, ny = ay * 2 + e2;
        if (nx >= 1) { x += sx; e1 = nx - 2 * L; } else e1 = nx;
        if (ny >= 1) { y += sy; e2 = ny - 2 * L; } else e2 = ny;
        z += sz;
      }
    }
    return false;
  }
  // a creature (id, pos) the desktop does not show now. npc: an NPC (its own rule: no height limit, and hidden only
  // when the 15 cells over it hold a cube and the lines from the player, from the camera and straight up from it each
  // cross one); H: the hidden level in force (the view's own, which knows the roof markers; else by the height alone)
  actorHidden(id, pos, { npc = false, H = this.level() } = {}) {
    if (!pos) return false;
    if (id != null && id === this.h.target?.()) return false;
    const me = this.h.me?.();
    if (!me) return false;
    if (H <= pos.y + LEVEL_ADD) return true;
    if (npc) {
      const up = (k) => ({ x: pos.x, y: pos.y + k, z: pos.z });
      if (!this.line(up(1), up(16))) return false;   // open over it
      const cam = this.h.eye?.();
      return this.line(me, pos) && !!cam && this.line(cam, pos, H) && this.line(pos, up(32), H);
    }
    if (Math.abs(pos.y - me.y) > TOO_HIGH) return true;
    const over = { x: pos.x, y: pos.y + 1, z: pos.z };
    if (!this.coverOver(over) || !this.coverOver(pos, H)) return false;
    if (!this.line(me, pos)) return false;
    const eye = this.h.eye?.();
    return !!eye && this.line(eye, pos, H);
  }
  // an effect on the ground the desktop would not show
  effectHidden(pos) {
    if (!pos) return false;
    const H = this.level();
    if (!(pos.y + EFFECT_ADD < H)) return true;
    const up = (p, k) => ({ x: p.x, y: p.y + k, z: p.z });
    if (!this.line(up(pos, 1), up(pos, 16))) return false;   // open over it
    const me = this.h.me?.(), eye = this.h.eye?.();
    if (!me || !eye) return false;
    return this.line(up(me, 1.5), up(pos, 1.5)) && this.line(eye, up(pos, 1.5), H) && this.line(up(pos, 1.5), up(pos, 33.5), H);
  }
}
