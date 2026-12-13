// The row of condition icons over the health bar, as the desktop's: which icons show, in the row's order, and each
// one's tooltip in the game's own words (the assets' icons.json: "conditions", "conditionRow", "conditionTips", "words").
// What the page can feed:
//   - the timers record (UpdateTimers): battle (seconds), the player-attacker mark (minutes), satiated (minutes) or
//     hungry, the regeneration it gives (HP and MP), the mana shield (seconds); a field the record leaves out keeps
//     the icon as it was (the server sends 0 to clear one);
//   - the condition flags: in a party, the party's leader;
//   - the buffs record (UpdateBuffs, 44): each buff -> its icon, the desktop's rule (a stat buff, or its debuff when
//     the value is 0 or less; a resistance; the regeneration buffs have no icon: their line joins the regeneration's
//     tooltip; with Gourmand the food's regeneration buffs show nothing).
//   - the place under the character (the map the page already loads): a protection zone, standing in water (a water
//     cube right above the floor, the desktop's own test);
//   - the trait charges in the traits block's header (fire, sacred, stab, throw);
//   - the Effect records on our own character: a potion drunk (its exhaustion, 7.5 s, as the server's) and the Light or
//     Starlight spell (its light, 10 minutes);
//   - the party's class bonus (the server's PartyBonus record, net/partybonusrec.js; world/partybonus.js says which icon): our
//     own icon right after the party icons, its lines as the tooltip;
//   - the world's XP bonus window (the server's WorldBonus record, net/worldbonusrec.js; world/xpbonus.js draws it): our
//     own icon at the row's end, after the game's, until the server ends the window or the PC's clock passes its end;
//   - the trait stances the desktop works out itself from what the page knows too: Good Technique at range 4.5 or more
//     from the target, Sweet Spot at 1.5 or less, Berserker under 90% health, two shields held.
// The desktop's other icons are not drawn: darkness (its renderer's cave light level), the arms and wreck charges (the
// desktop keeps the first from its own casts; nothing ever shows the second), blessed and runic (they count heavy armour
// pieces worn, a flag the page's item table does not have), the red and green skulls and the NPC talk (the desktop never
// lights them in this row).
import { heldTraits } from "../net/traitrecs.js";
import { layerNear } from "./path.js";
import { CUBE, K } from "../vendor/cdata.js";
import { partyBonusModel } from "./partybonus.js";
import { xpBonusModel } from "./xpbonus.js";

export const GOURMAND = 195;
const RESIST = { 2: 27, 3: 24, 4: 25, 6: 26, 7: 28 };                 // a resistance's element -> its condition
const RESIST_WORD = { 27: "UIFire", 24: "UIPoison", 25: "UIDeath", 26: "UIHoly", 28: "UIWater" };
// a buff type -> [its condition, the condition when its value is 0 or less (null: the same)]
const BUFF = { 1: [11, null], 2: [12, 20], 3: [14, 16], 4: [13, 21], 5: [14, 16], 6: [15, 30], 7: [17, null], 8: [18, null],
  9: [15, null], 10: [22, null], 11: [23, null], 12: [11, null], 13: [17, 31] };
const NEGATIVE = new Set([16, 20, 21, 30, 31]);                        // a debuff's text shows the value turned positive

// UpdateBuffs' entries -> [{cond, value}] (the desktop's mapping; a type it does not know shows nothing)
export function buffConditions(buffs, traits = new Set()) {
  const out = [];
  for (const b of buffs || []) {
    if (b.buffType >= 100) { const c = RESIST[b.buffType - 100]; if (c) out.push({ cond: c, value: b.value }); continue; }
    const m = BUFF[b.buffType];
    if (!m) continue;
    if ((b.buffType === 10 || b.buffType === 11) && traits.has(GOURMAND)) continue;
    out.push({ cond: m[1] != null && b.value < 1 ? m[1] : m[0], value: b.value });
  }
  return out;
}

// the traits header's charge bits -> their icons
export const CHARGES = { throw: 0x0800, sacred: 0x1000, stab: 0x2000, fire: 0x4000 };
// the Effect types that start a clock on our own character: a potion drunk (small, big) and the light spells
export const POTION_FX = { 77: "healthPot", 79: "healthPot", 78: "manaPot", 80: "manaPot" };
export const LIGHT_FX = new Set([7, 132]);
export const EXHAUST_S = 7.5, LIGHT_S = 600;
// the traits whose stance the row shows (any rank: each rank is its own key)
export const TECHNIQUE = [149, 150, 151], SWEET_SPOT = [63, 64, 65], BERSERKER = 246;
const SHIELD = 28;                                                    // a hand's animation type for a shield
// the mana potion's icon keeps the scene's own line (the desktop never writes its seconds there; the same in every
// language)
export const MANA_EXHAUSTED = "You are mana potion exhausted.";

// an Effect record on our own character -> the clocks it starts ({healthPot, manaPot, light}: when each ends, in ms)
export function effectClocks(clocks, rec, meId, now) {
  if (rec.actorId !== meId || rec.effectType == null) return clocks;
  const k = POTION_FX[rec.effectType];
  if (k) return { ...clocks, [k]: now + EXHAUST_S * 1000 };
  if (LIGHT_FX.has(rec.effectType)) return { ...clocks, light: now + LIGHT_S * 1000 };
  return clocks;
}

// the place under a position, as the desktop tests it: the cell's protection zone, a water cube right above the floor
// cellAt(x, z) -> the map's cell (vendor/cdata.js) or undefined
export function placeAt(cellAt, p) {
  const cell = cellAt && p ? cellAt(Math.round(p.x), Math.round(p.z)) : null;
  const l = layerNear(cell, p?.y);
  if (!l) return { pz: false, water: false };
  const floor = cell.cubes.find((c) => c.y === l.f);
  return { pz: !!floor && !!(floor.flags & CUBE.pz), water: cell.cubes.some((c) => c.kind === K.water && c.y === l.f + 1) };
}

// the timers record merged into what was known: a field it leaves out keeps its value
export function mergeTimers(known, rec) {
  const t = { ...(known || {}) };
  for (const k of ["battle", "pzBlock", "manaShield"]) if (rec[k] != null) t[k] = rec[k];
  if (rec.noHunger != null) { t.noHunger = rec.noHunger; t.regen = rec.noHunger ? rec.regen : null; }
  return t;
}

// C#'s rounding of a .5 (to the even one), as the desktop's tooltips round the regeneration
export const roundEven = (x) => { const f = Math.floor(x), d = x - f; return d > 0.5 || (d === 0.5 && f % 2) ? f + 1 : f; };
const fill = (s, ...a) => String(s ?? "").replace(/\{(\d)\}/g, (_, i) => String(a[+i] ?? ""));
const unit = (W, n, one, many) => (n <= 1 ? W[one] : W[many]) || "";

// the icons to show, in the row's order: [{key, tip}] (tip: the tooltip's text, plain; "" when the desktop has none)
// state: {timers, flags, buffs, traits: Set}; index: icons.json (or null: nothing); lang: en | pt | es
export function conditionRow(state, index, lang = "en") {
  if (!index?.conditions || !index.conditionRow) return [];
  const W = index.words?.[lang] || index.words?.en || {};
  const T = (k) => (k && W[k]) || "";
  const on = new Map();                     // key -> tip
  const t = state.timers || {};
  if (t.battle > 0) on.set("1", fill(T("BattleGone"), t.battle, unit(W, t.battle, "Second", "Seconds")));
  if (t.pzBlock > 0) on.set("6", fill(T("PlayerAttacker"), t.pzBlock, unit(W, t.pzBlock, "Minute", "Minutes")));
  const buffs = buffConditions(state.buffs, state.traits);
  let regenExtra = "";
  for (const b of buffs) {
    if (b.cond === 22) regenExtra += "\n" + fill(T("HpRegenIncrease"), b.value);
    if (b.cond === 23) regenExtra += "\n" + fill(T("MpRegenIncrease"), b.value);
  }
  if (t.noHunger != null) {
    if (t.noHunger > 0) {
      on.set("2", fill(T("SatiatedFor"), t.noHunger, unit(W, t.noHunger, "Minute", "Minutes")));
      if (t.regen) on.set("3", fill(T("Regenerating"), roundEven(t.regen[0] * 0.5), roundEven(t.regen[1] * 0.5)) + regenExtra);
    } else on.set("hunger", T(index.conditionTips?.hunger));
  }
  if (t.manaShield > 0) on.set("19", fill(T("SoakingMana"), t.manaShield));
  const flags = state.flags ?? 0;
  if (flags & (1 << 3)) on.set("4", T("PartyInfo"));
  if (flags & (1 << 4)) on.set("5", T("PartyLeaderInfo"));
  const tips = index.conditionTips || {};
  if (state.place?.pz) on.set("pz", T(tips.pz));
  if (state.place?.water) on.set("water", T(tips.water));
  for (const [k, bit] of Object.entries(CHARGES)) if ((state.charges ?? 0) & bit) on.set(k, T(tips[k]));
  // the potions' exhaustion: the seconds left to a tenth on the health potion's icon. (The desktop writes the mana
  // potion's line there too when both run, after the health one's, and leaves the mana icon's own line as it is.)
  const left = state.clocks || {}, tenth = (s) => roundEven(s * 10) / 10;
  if (left.healthPot > 0) on.set("healthPot", fill(T("HealthPotionExhaust"), tenth(left.healthPot)));
  if (left.manaPot > 0) {
    on.set("manaPot", MANA_EXHAUSTED);
    if (on.has("healthPot")) on.set("healthPot", fill(T("ManaPotionExhaust"), tenth(left.manaPot)));
  }
  // the light spell: its minutes left past a minute, else its seconds
  if (left.light > 0) {
    const n = left.light > 60 ? roundEven(left.light / 60) : roundEven(left.light);
    on.set("light", fill(T("UILightInfo"), n, left.light > 60 ? unit(W, n, "Minute", "Minutes") : unit(W, n, "Second", "Seconds")));
  }
  for (const k of ["technique", "sweetspot", "doubleShield", "berserker"]) if (state[k]) on.set(k, T(tips[k]));
  for (const b of buffs) {
    if (b.cond === 22 || b.cond === 23) continue;
    const k = String(b.cond), v = NEGATIVE.has(b.cond) ? -b.value : b.value;
    on.set(k, RESIST_WORD[b.cond] ? fill(T("UIElementResist"), b.value, T(RESIST_WORD[b.cond])) : fill(T(index.conditionTips?.[k]), v));
  }
  const order = index.conditionRow.order || [];
  const row = order.filter((k) => on.has(k) && index.conditions[k]).map((k) => ({ key: k, tip: on.get(k) }));
  // the party's class bonus: right after the party icons (the leader's, else the member's), else first
  const bonus = partyBonusModel(state.partyBonus, lang);
  if (bonus) {
    let at = row.findIndex((c) => c.key === "5");
    if (at < 0) at = row.findIndex((c) => c.key === "4");
    row.splice(at + 1, 0, { key: `partyBonus:${bonus.key}`, tip: [bonus.title, ...bonus.lines].join(String.fromCharCode(10)), bonus });
  }
  // the world's XP bonus: last
  const xp = xpBonusModel(state.xpBonus, lang, state.now ?? Date.now());
  if (xp) row.push({ key: xp.key, tip: [xp.title, ...xp.lines].join(String.fromCharCode(10)), xp });
  return row;
}

// the page's world -> conditionRow's state. pos: where the character is shown (the walker's); cellAt: the map's cells;
// now: ms, the clocks' time (world.clocks: effectClocks')
export function conditionState(world, { pos = null, cellAt = null, now = Date.now() } = {}) {
  const me = world?.me || {}, words = me.traits?.words, traits = words ? heldTraits(words) : new Set();
  const clocks = {};
  for (const [k, end] of Object.entries(world?.clocks || {})) clocks[k] = (end - now) / 1000;
  const t = world?.target != null ? world.creatures?.get(world.target) : null;
  const dist = t?.pos && pos ? Math.hypot(t.pos.x - pos.x, t.pos.y - pos.y, t.pos.z - pos.z) : null;
  const has = (keys) => keys.some((k) => traits.has(k));
  return { timers: world?.timers, flags: me.conditions ?? 0, buffs: world?.buffs, traits, partyBonus: world?.partyBonus ?? null,
    xpBonus: world?.xpBonus ?? null, now,
    charges: me.traits?.charges ?? 0, clocks, place: placeAt(cellAt, pos),
    technique: dist != null && dist >= 4.5 && has(TECHNIQUE), sweetspot: dist != null && dist <= 1.5 && has(SWEET_SPOT),
    berserker: traits.has(BERSERKER) && me.maxHealth > 0 && me.health < me.maxHealth * 0.9,
    doubleShield: me.outfit?.leftHand === SHIELD && me.outfit?.rightHand === SHIELD };
}
