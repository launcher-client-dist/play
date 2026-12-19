// The spells on the page, no DOM: the spell window's tabs and rows (the desktop's Skills window), each row's numbers as the
// desktop shows them for this player (the mana cost by Ability, traits and worn runes; the base damage, the multipliers,
// the area and the cooldown with the runes; the Season's Natural Economy on the cost and the cooldown, and the Season's
// other cost rules: SEASON_COST), and the hotbar's
// nine slots kept per character in the browser.
//
// The window lists the spells the player knows, by cooldown group: the first tab groups 0 (support) and 1 (offensive),
// the second 2 and 3, the third 4 and 5, each under its group line ("Basic Support (2 seconds shared cooldown)"). A
// fourth tab, for our own spells (group 8), shows only once the server has named it (its skills text 3); its spells'
// descriptions are the server's (text 4). The server decides every cast and every cost: these numbers are what the
// player reads, never a gate.
import { SPELLS, SPELL_TEXTS, RUNES, MANA_TRAITS } from "./spells.data.js";
import { SEASON_TREE } from "./seasontree.data.js";
import { wornRunes } from "./runes.js";
import { heldTraits } from "../net/traitrecs.js";

export { SPELLS, SPELL_TEXTS };
export const SCHOOLS = ["Physical", "Energy", "Fire", "Poison", "Death", "Earth", "Holy", "Water", "Mystic", "Time", "Light",
  "Conjure", "Heal", "Hex", "Blade", "Arrow", "Defense"];
export const EL = Object.fromEntries(SCHOOLS.map((s, i) => [s.toUpperCase(), i]));
// the window's tabs: their cooldown groups (support first) and their names' keys; the 4th is ours, named by the server
export const TABS = [[0, 1], [2, 3], [4, 5], [8]];
export const TAB_KEYS = ["UIBasicSpells", "UIGreatSpells", "UIMajorSpells", null];
export const GROUP_KEYS = ["SkillBasicSupport", "SkillBasicOffensive", "SkillGreatSupport", "SkillGreatOffensive", "SkillMajorSupport", "SkillMajorOffensive"];
export const OWN_TAB = 3;
export const SLOTS = 9;
// the desktop's colours: the name (gold), the cost and cooldown line, the cost the player can't pay, the formula's parts,
// the buff line, the needs line, the school
export const COLOR = { name: "#ffd541", line: "#dae0ea", short: "#fa6a0a", base: "#fff4b6", damage: "#ffb0a8", magic: "#cf80cd",
  buff: "#a0dfff", needs: "#dae0ea", school: "#f9a31b", text: "#ffffff", item: "#a0dfff" };   // (item: an item hotkey's item name)

export const textsFor = (lang) => SPELL_TEXTS[lang] || SPELL_TEXTS.en;
export const fill = (tpl, ...args) => String(tpl ?? "").replace(/\{(\d+)\}/g, (m, i) => (args[+i] ?? m));
export const tabOf = (group) => TABS.findIndex((g) => g.includes(group));
// Our own spells (Witcher Sense 188, Fisher's Eye 189, the Home teleport 190) are learned for the session only: the
// server never saves them nor lists them in EnterGame, so it teaches them again (KnownSpell) each time the page enters
// the world, right after the hello. That burst is no learn: within LEARN_QUIET_MS of EnterGame an own spell says no
// "Learned spell" line (the spell is still known and still goes on the bar). Later (a level-up that reaches it, a skill
// switched on) it is a real learn and says it, as every stock spell (a spellbook) always does. Times in ms.
export const OWN_SPELL_FIRST = 188, LEARN_QUIET_MS = 20000;
export const learnQuiet = (type, enteredAt, now) =>
  type >= OWN_SPELL_FIRST && enteredAt != null && now >= enteredAt && now - enteredAt <= LEARN_QUIET_MS;

// the spells of a tab among the known ones, under their group lines: [{group, spells: [type...]}], each group in type order
export function tabGroups(tab, known, table = SPELLS) {
  return (TABS[tab] || []).map((group) => ({ group, spells: [...known].filter((t) => table[t] && table[t].group === group).sort((a, b) => a - b) }));
}

// ---- the player's numbers (what the server's formulas read): Ability, Magic, mana, the traits held, the runes worn
const f32 = Math.fround;
const int = (x) => Math.trunc(x);
// cost - int(f32(f32(cost) x f32(factor)))
export const less = (cost, factor) => cost - int(f32(f32(cost) * f32(factor)));
const lessPct = (cost, v) => cost - int(f32(f32(f32(cost) * f32(v)) * f32(0.01)));

// Whether the Season's world is the one open world (the page sets it once: app.js, the trait window's own gate); the
// Season's traits count only there. Anything that throws reads as "not the Season".
let seasonGate = () => false;
export function setSeasonGate(fn) { seasonGate = typeof fn === "function" ? fn : () => false; }
const seasonNow = () => { try { return !!seasonGate(); } catch { return false; } };

// world: world/state.js's World -> {ability, magic, damage, mana, traits: Set, runes: Map enchant -> count (a second rune
// only when it counts for this player), season: the Season's world, hands: the two held items' animation types}
export function casterOf(world) {
  const sk = world?.me?.skills || {};
  const words = world?.me?.traits?.words;
  const runes = wornRunes(world?.inventory, world?.runes2);
  const outfit = world?.me?.outfit;
  return { ability: sk.skill ?? 0, magic: sk.magic ?? 0, damage: sk.damage ?? 0, mana: world?.me?.mana ?? sk.mana ?? 0,
    traits: words ? heldTraits(words) : new Set(), runes, season: seasonNow(), hands: [outfit?.leftHand | 0, outfit?.rightHand | 0] };
}

// ---- Natural Economy (Economia Natural), a Season trait of three ranks: Fire and Energy spells cost the held rank's
// number in percent less mana and have that percent less cooldown, while a staff or a wand is in a hand; only in the
// Season's world. The rank's number is the Season tree's own row (10 / 15 / 25). To follow a change, edit the table.
export const ECONOMY = [{ base: 318, elements: [EL.FIRE, EL.ENERGY], staff: true }];
export const STAFF_HANDS = [2, 26];   // a held item's animation type: staff, wand
export const staffInHand = (c) => (c.hands || []).some((h) => STAFF_HANDS.includes(h));
// the number of the held Season row of that base with the highest rank (0 with none)
export function seasonRankNumber(c, base, rows = SEASON_TREE.rows) {
  let best = null;
  for (const k of c.traits || []) {
    const r = rows?.[String(k)];
    if (r && r.base === base && (!best || r.point > best.point)) best = r;
  }
  return best ? best.number | 0 : 0;
}
// the percent off a spell's cost and cooldown for this caster (0 when Natural Economy does not reach it)
export function economyPct(sp, c, rows = SEASON_TREE.rows) {
  if (!c.season) return 0;
  let pct = 0;
  for (const r of ECONOMY) {
    if (!r.elements.includes(sp.element) || (r.staff && !staffInHand(c))) continue;
    pct += Math.max(0, seasonRankNumber(c, r.base, rows));
  }
  return pct;
}
// the largest number of a held rank of the trait with that name (0 with none)
export function rankNumber(c, name) {
  let n = 0;
  for (const [k, [nm, num]] of Object.entries(MANA_TRAITS)) if (nm === name && c.traits.has(+k)) n = Math.max(n, num);
  return n;
}
// the worn runes' total of one kind for a spell (by its element, or by its name)
export function runeBonus(kind, sp, c, runes = RUNES) {
  let total = 0;
  for (const [enchant, k, el, name, v] of runes) {
    if (k !== kind) continue;
    const hit = el >= 0 ? el === sp.element : name === sp.name;
    const n = c.runes.get(enchant) || 0;
    if (hit && n > 0) total += v * n;
  }
  return total;
}

// ---- the Season's changes to the cost (only in the Season's world; elsewhere the original rules):
//   - Darkness Embrace (153): Heal, Light and Holy spells cost twice as much (the original: ten times);
//   - Friend of Apogea (190): 35% less for Earth and Water only (the original also Light);
//   - Surto Arcano (277): Time and Mystic spells 25% less;
//   - Way of the Blade (292): a Physical spell counts as a Blade one (Fencing Classes, Highlander);
//   - Innervated Mana (170): spells cost 15% more;
//   - Runic Knight (403): the worn mana runes count twice.
export const SEASON_COST = { darknessTimes: 2, friendElements: [EL.EARTH, EL.WATER], surto: 277, surtoLess: 0.25,
  surtoElements: [EL.TIME, EL.MYSTIC], blade: 292, innervated: 170, innervatedMore: 0.15, runicKnight: 403 };
// the worn runes' total of one kind, as the server counts it for this caster (twice with Runic Knight in the Season)
export function runeTotal(kind, sp, c) {
  const b = runeBonus(kind, sp, c);
  return c.season && kind !== "area" && c.traits.has(SEASON_COST.runicKnight) ? b * 2 : b;
}

// the mana a cast costs this player (the server's own steps, in order)
export function manaCost(type, sp, c) {
  const ab = c.ability, e = sp.element, has = (k) => c.traits.has(k), value = (n) => rankNumber(c, n), S = SEASON_COST;
  const season = !!c.season;
  let cost = type === 50 ? Math.max(50, Math.min(250, 250 - 5 * ab))
    : sp.abilityCost ? Math.max(int(sp.mana * 0.2), Math.min(sp.mana, sp.mana - 5 * ab)) : sp.mana;
  if (sp.teleport && has(235)) cost = less(cost, 0.25);
  if (e === EL.HEAL || e === EL.LIGHT) { if (has(154)) cost *= 2; cost -= value("RoyalMarks"); }
  if (has(153)) {
    if (e === EL.DEATH) cost = int(f32(f32(cost) * f32(0.1)));
    else if (e === EL.LIGHT || e === EL.HEAL || e === EL.HOLY) cost *= season ? S.darknessTimes : 10;
  }
  if (has(141) && e === EL.HEAL) cost = less(cost, 0.25);
  const friend = season ? S.friendElements : [EL.EARTH, EL.WATER, EL.LIGHT];
  if (has(190) && friend.includes(e)) cost = less(cost, 0.35);
  if ((e === EL.TIME || e === EL.MYSTIC) && value("Meditation")) cost = lessPct(cost, value("Meditation"));
  if (value("ElvishPractice")) cost = lessPct(cost, value("ElvishPractice"));
  if (season && S.surtoElements.includes(e) && has(S.surto)) cost = less(cost, S.surtoLess);
  const economy = economyPct(sp, c);
  if (economy) cost = lessPct(cost, economy);
  if (e === EL.BLADE || (season && e === EL.PHYSICAL && has(S.blade))) {
    cost -= value("FancingClasses"); if (has(140)) cost = less(cost, 0.5);
  }
  if (has(251)) cost = int(cost / 2);
  if (season && has(S.innervated)) cost = less(cost, -S.innervatedMore);
  const pct = runeTotal("mana", sp, c);
  if (pct) cost = less(cost, pct / 100);
  return cost;
}
// the base damage (or healing): +10 for Fire with trait 131, Holy with 144, Thrash with 226, then the runes
export function baseDamage(type, sp, c) {
  let b = sp.base;
  if (sp.element === EL.FIRE && c.traits.has(131)) b += 10;
  if (sp.element === EL.HOLY && c.traits.has(144)) b += 10;
  if (type === 70 && c.traits.has(226)) b += 10;
  return b + runeBonus("base", sp, c);
}
// the area: +1 for the four trait rules, then the runes
export function areaOf(type, sp, c) {
  const t = c.traits;
  const plus = (sp.element === EL.FIRE && t.has(131)) || (sp.element === EL.HOLY && t.has(144)) || (type === 70 && t.has(226)) || (type === 49 && t.has(225));
  return sp.area + (plus ? 1 : 0) + runeBonus("area", sp, c);
}
// Spells the Season puts in a cooldown group of their own on the server (the desktop writes the matching client group into
// the spell's asset). The page times each spell by itself (world/fight.js Cooldowns: the spell's own seconds plus the global
// cooldown, no shared group), so a spell in its own group never greys another and is never greyed by one; what is left to
// follow is the group's seconds: Water Pillar of a Vortex holder (trait 355: server group 105) 12 s instead of its stock
// group 5's 20 s, Mana Shield of every caster (server group 106) 15 s, its stock group 4's own length. The cuts
// (Natural Economy, the runes) apply to these seconds as to any group's.
export const SEASON_OWN_GROUP = { 5: { trait: 355, cd: 12 }, 61: { trait: 0, cd: 15 } };
export function groupSeconds(type, sp, c) {
  const own = SEASON_OWN_GROUP[type];
  return own && c?.season && (!own.trait || c.traits?.has(own.trait)) ? own.cd : sp.cd;
}
// the spell's group cooldown in seconds for this caster: the group's seconds less Natural Economy's %, then the cooldown
// runes' %, each in float32 as the server cuts it
export function cooldownSeconds(sp, c, type = sp.type) {
  const cut = (cd, v) => f32(cd - f32(f32(f32(v) * cd) * f32(0.01)));
  let cd = f32(groupSeconds(type, sp, c));
  const economy = economyPct(sp, c);
  if (economy) cd = cut(cd, economy);
  const pct = runeBonus("cd", sp, c);
  if (pct) cd = cut(cd, pct);
  return cd;
}
// the cooldown the row shows: cooldownSeconds to a tenth (half to even, as the desktop)
export function cooldownOf(sp, c, type = sp.type) {
  return roundHalfEven(cooldownSeconds(sp, c, type) * 10) / 10;
}
export function roundHalfEven(x) {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}
const num = (x) => (Number.isInteger(x) ? String(x) : String(x));

// one spell's row (the window's and the tooltip's), in the page's language: {name, line (" (25 mana, 2s cooldown):"),
// short (the player can't pay it now), school, desc, formula {label, base, damage, magic} | null, buff, needs, cost, cd}
// ownDesc: the server's description of an own spell (its skills text 4), when it came
export function rowView(type, c, lang = "pt", { table = SPELLS, ownDesc = null } = {}) {
  const sp = table[type];
  if (!sp) return null;
  const T = textsFor(lang);
  const cost = manaCost(type, sp, c), cd = cooldownOf(sp, c, type);
  // the desktop's "{name} ({cost} mana, {cd}s cooldown):" (the cost in orange when the player has less mana)
  const head = fill(T.SkillCooldownSeconds, "", sp.name, "\u0001", num(cd));
  const [before, after] = head.split("\u0001");
  const costText = ` (${cost} ${T.StatsManaTrait},`;
  const desc = (ownDesc || sp.desc?.[lang] || sp.desc?.en || "").replace(/\s*\n\s*/g, " ").trim();
  const dm = (sp.dm || 0) + runeBonus("dmg", sp, c);
  const mm = sp.mm > 0 ? sp.mm + runeBonus("mag", sp, c) : 0;
  let formula = null;
  if (dm > 0 || mm > 0) {
    const [label, base] = splitLabel(fill(sp.heals ? T.SkillSpellFormulaHeal : T.SkillSpellFormula, baseDamage(type, sp, c)));
    formula = { label, base, damage: dm > 0 ? fill(T.SkillSpellFormulaDamage, dm) : "", magic: mm > 0 ? fill(T.SkillSpellFormulaMagic, mm + 50) : "" };
  }
  return { type, name: sp.name, before: before.slice(sp.name.length), costText, after, cost, cd, short: c.mana < cost,
    school: T[`UI${SCHOOLS[sp.element]}Spell`] || "", desc, formula, buff: buffLine(sp, T), needs: needsLine(sp, T),
    area: areaOf(type, sp, c) };
}
// "\nSpell Formula: 40 Base Damage" -> ["Spell Formula:", "40 Base Damage"]
function splitLabel(s) {
  const t = s.replace(/^\s+/, "");
  const m = t.match(/^(.*?[:：])\s*(.*)$/);
  return m ? [m[1], m[2]] : ["", t];
}
const BUFF_KEYS = { 5: ["SkillAddsMovespeed", "SkillRemovedMovespeed"], 6: ["SkillAddsAttackspeed", "SkillAddsAttackspeed"],
  7: ["SkillAddsDefense", "SkillAddsDefense"], 8: ["SkillAddsMaxHealth", "SkillAddsMaxHealth"], 12: ["SkillAddsDamage", "SkillAddsDamage"],
  13: ["SkillAddsArmor", "SkillRemovedArmor"] };
function buffLine(sp, T) {
  const k = BUFF_KEYS[sp.buff];
  if (!k || !sp.value) return "";
  const [pos, neg] = k, minus = sp.value < 0;
  return fill(T[minus ? neg : pos], minus && neg !== pos ? Math.abs(sp.value) : sp.value, num(sp.duration || 0)).trim();
}
function needsLine(sp, T) {
  const m = sp.magic || 0, a = sp.skill || 0;
  if (!m && !a) return "";
  return (m && a ? fill(T.SkillYouNeedMagicAndSkill, m, a) : m ? fill(T.SkillYouNeedMagic, m) : fill(T.SkillYouNeedSkill, a)).trim();
}
// a group's line: "Basic Support (2 seconds shared cooldown)"
export function groupLine(group, lang, table = SPELLS) {
  const T = textsFor(lang), key = GROUP_KEYS[group];
  if (!key) return "";
  const sp = Object.values(table).find((s) => s.group === group);
  const cd = sp ? sp.cd : 0;
  return fill(T.SkillSharedCooldown, T[key], num(cd));
}

// ---- the hotbar: nine slots, each a spell type, an item ({item: type}: the desktop's item hotkey, a carried item of
// that type used wherever it lies) or 0, kept per character (the browser's storage); a character with nothing kept gets
// the page's old bar (its known spells in type order) with the spells the old bar could not hold after them (the ones
// castable in a protection zone: Heal, Light, Haste...), so no key moves for a current player
export const BAR_PREFIX = "og.spellbar.";
// the bar's lock, per character too (the desktop's padlock at the bar's end: locked, a slot is neither taken off nor
// filled by a drag; a click still casts or uses, the Skills window still assigns)
export const LOCK_PREFIX = "og.spellbarlock.";
// a slot's item type (an item slot), else null
export const itemOf = (slot) => (slot && typeof slot === "object" && Number.isInteger(slot.item) && slot.item > 0 ? slot.item : null);
// a kept slot read back: a spell type, an item slot, or 0
const keptSlot = (t) => (Number.isInteger(t) && t > 0 ? t : itemOf(t) ? { item: t.item } : 0);
export class SpellBar {
  // storage: localStorage-like (or null); table: the spell table
  constructor(storage = null, table = SPELLS) { this.storage = storage; this.table = table; this.who = null; this.slots = new Array(SLOTS).fill(0); this.kept = false; this.locked = false; }
  // a character came in: its kept bar, else the known spells in order (not kept until the player changes it)
  load(who, known) {
    this.who = who;
    try { this.locked = this.storage?.getItem(LOCK_PREFIX + who) === "1"; } catch { this.locked = false; }
    let saved = null;
    try { saved = JSON.parse(this.storage?.getItem(BAR_PREFIX + who) || "null"); } catch { saved = null; }
    if (Array.isArray(saved) && saved.length === SLOTS) {
      this.slots = saved.map(keptSlot);
      this.kept = true;
    } else {
      this.slots = new Array(SLOTS).fill(0);
      this.kept = false;
      const mine = [...known].filter((t) => this.table[t]).sort((a, b) => a - b);
      const old = mine.filter((t) => !this.table[t].pz && !this.table[t].own), added = mine.filter((t) => !old.includes(t));
      [...old, ...added].slice(0, SLOTS).forEach((t, i) => { this.slots[i] = t; });
    }
    return this.slots;
  }
  save() {
    this.kept = true;
    try { this.storage?.setItem(BAR_PREFIX + this.who, JSON.stringify(this.slots)); } catch { /* no storage */ }
  }
  // a spell put on slot i (0-based): a spell already on another slot moves there (one slot a spell, as the desktop)
  set(i, type) {
    if (i < 0 || i >= SLOTS || !this.table[type]) return false;
    const was = this.slots.indexOf(type);
    if (was >= 0 && was !== i) this.slots[was] = 0;
    this.slots[i] = type;
    this.save();
    return true;
  }
  // an item type put on slot i (an item dragged from the bag: the item stays there; the slot uses one of that type);
  // the same type on another slot moves here
  setItem(i, type) {
    if (i < 0 || i >= SLOTS || !Number.isInteger(type) || type <= 0) return false;
    const was = this.slots.findIndex((s) => itemOf(s) === type);
    if (was >= 0 && was !== i) this.slots[was] = 0;
    this.slots[i] = { item: type };
    this.save();
    return true;
  }
  // the padlock: locked or not, kept
  setLocked(on) {
    this.locked = !!on;
    try { this.storage?.setItem(LOCK_PREFIX + this.who, this.locked ? "1" : "0"); } catch { /* no storage */ }
    return this.locked;
  }
  clear(i) { if (i < 0 || i >= SLOTS || !this.slots[i]) return false; this.slots[i] = 0; this.save(); return true; }
  // a spell just learned: on the first free slot, unless it is on the bar already (null: no room); the bar is kept from
  // then on (a reload would otherwise sort it again)
  learned(type) {
    if (!this.table[type] || this.slots.includes(type)) return null;
    const i = this.slots.indexOf(0);
    if (i < 0) return null;
    this.slots[i] = type;
    this.save();
    return i;
  }
  // the bar's entries for the fight: [{key 1..9, type, ...the spell}] for the slots with a spell the player knows, and
  // [{key, item: type}] for the item slots
  entries(known) {
    const out = [];
    this.slots.forEach((t, i) => {
      const it = itemOf(t);
      if (it) out.push({ key: i + 1, item: it });
      else if (t && known.has(t) && this.table[t]) out.push({ key: i + 1, type: t, ...this.table[t] });
    });
    return out;
  }
}
