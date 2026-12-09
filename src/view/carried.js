// The lights a creature carries (a lit torch, a candle or a lantern in hand, a light wand, the Starlight spell, a cart's)
// and the lit items on the ground, as the desktop draws them: the server names each one's light type and stage (the
// player, creature, ground item and update records' [lightType, stage]); the type is a point light of the game's own
// (lights.data.js: colour, range, intensity), drawn 1.5 over the carrier's feet and following it; the stage (a torch's
// time left, 1..4) shrinks it: range and intensity each lerp(half, full, k), k = clamp01(max(0.25, stage x 150 / 600)),
// a change of stage eased over a third of a second. Some creatures always carry a light of their own (the Obelisk's
// orange glow, a wisp's pale one, an occultist's torch): drawn the same way, at its full size, whatever the server sends.
import { LIGHT_TYPES, PERMANENT_LIGHTS } from "./lights.data.js";

export const CARRY_UP = 1.5;      // the light over its carrier's feet
export const STAGE_EASE = 3;      // a change of stage: the share eased over 1 / 3 s
export const FULL_STAGE = 4;      // the stage at which a light has its full size

// the light a creature of `actorType` always carries: {type, stage} or null
export function permanentLight(actorType) {
  const type = PERMANENT_LIGHTS?.[actorType];
  return type && LIGHT_TYPES[type] ? { type, stage: FULL_STAGE } : null;
}

export const stageValue = (stage) => (stage * 150) / 600;
export const stageShare = (v) => Math.min(1, Math.max(0.25, v));

// a light of type `type` at share k -> {color: [r, g, b], range, intensity}, or null (no light: type 0, unknown)
export function lightOf(type, k = 1) {
  const t = LIGHT_TYPES[type];
  if (!t) return null;
  const f = 0.5 + 0.5 * k;
  return { color: [t[0], t[1], t[2]], range: t[3] * f, intensity: t[4] * f };
}

// The carriers' stages, each one's share eased as the desktop eases it: a new carrier starts at its stage's share; a
// change of stage moves from the share it had to the new one in a straight line over 1 / STAGE_EASE s.
export function createStages() {
  const by = new Map();   // key -> {stage, from, to, t}
  return {
    // the share of `key` carrying a light at `stage` after dt seconds
    share(key, stage, dt) {
      let s = by.get(key);
      if (!s) { s = { stage, from: stageValue(stage), to: stageValue(stage), t: 1 }; by.set(key, s); }
      if (s.stage !== stage) {
        const now = s.from + (s.to - s.from) * Math.min(1, s.t);
        Object.assign(s, { stage, from: now, to: stageValue(stage), t: 0 });
      }
      s.t = Math.min(1, s.t + dt * STAGE_EASE);
      return stageShare(s.from + (s.to - s.from) * s.t);
    },
    keep(keys) { for (const k of [...by.keys()]) if (!keys.has(k)) by.delete(k); },
  };
}
