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
// The desktop's other icons (protection zone, water, potions' cooldowns, light and darkness, the trait charges and
// stances) need state the page does not have: not drawn.
import { heldTraits } from "../net/traitrecs.js";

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
  for (const b of buffs) {
    if (b.cond === 22 || b.cond === 23) continue;
    const k = String(b.cond), v = NEGATIVE.has(b.cond) ? -b.value : b.value;
    on.set(k, RESIST_WORD[b.cond] ? fill(T("UIElementResist"), b.value, T(RESIST_WORD[b.cond])) : fill(T(index.conditionTips?.[k]), v));
  }
  const order = index.conditionRow.order || [];
  return order.filter((k) => on.has(k) && index.conditions[k]).map((k) => ({ key: k, tip: on.get(k) }));
}

// the page's world -> conditionRow's state
export function conditionState(world) {
  const words = world?.me?.traits?.words;
  return { timers: world?.timers, flags: world?.me?.conditions ?? 0, buffs: world?.buffs, traits: words ? heldTraits(words) : new Set() };
}
