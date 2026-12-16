// What a tooltip says, no DOM: an item's lines (its name in its rarity's colour, the rarity, its stats, what it gives
// the looker's class, its text, time left, container size, weight, what a right click does) and a creature's look line
// ("You see ... (Level: 12). She is a Mage."), in the page's language, the desktop's wording. An item's stats, rarity and
// real weight come only with the server's look answer: until it comes (or for a row with no item behind it, a shop's)
// the lines are what the page's own item table has (the name, the weight). Also: where the box goes on the screen, and
// the look cache (one request per item or creature newly pointed at, answers kept a little while).
import { wordsFor } from "../ui/words.js";
import { itemRunes, runeLines } from "./runes.js";
import { staffRange } from "./staffrange.js";
import { richText, itemKey } from "./market.js";

export const RARITY_COLOR = ["#D8E0E8", "#4DB862", "#58A5EF", "#C64AA9", "#F3C20D"];
export const COLOR = { title: "#D8E0E8", text: "#90D8B8", value: "#9CDB43", negative: "#E04848", base: "#A0A0A0", hint: "#DAE0EA", sale: "#FFD541",
  zero: "#B3B9D1", extra: "#B9BFFB", lessExtra: "#F5A097", fills: "#9FDEFF", kind: "#B3B9D1" };
// a rarity's weight: Common the table's, then each rarity lighter (Uncommon 0.8 ... Legendary 0.5)
export const RARITY_WEIGHT = [1, 0.8, 0.7, 0.6, 0.5];
// the item look's range is shown past the reach every weapon has (inferred: the server's own item tooltip shows it so)
export const RANGE_SHOWN_FROM = 13;
// the stats' order on the tooltip
export const TIP_STATS = ["range", "damage", "magic", "skill", "moveSpeed", "attackSpeed", "armor", "defense", "health", "mana", "hpRegen", "mpRegen"];
export const GOLD = 76;
export const GOLD_WEIGHT_CAP = 10;   // what a look's gold weighs at most, in oz

export const WORDS = {
  en: {
    stats: { range: "Range", damage: "Damage", magic: "Magic", skill: "Ability", moveSpeed: "Movespeed", attackSpeed: "Attackspeed",
      armor: "Armor", defense: "Defense", health: "Health", mana: "Mana", hpRegen: "Hp Regen", mpRegen: "Mp Regen" },
    rarity: ["", "Uncommon item.", "Rare item.", "Epic item.", "Legendary item."],
    base: "base", staffBase: "Base magic damage", weighs: "It weighs {w}.", container: "Container size:", secondsLeft: "It has {s} seconds left.", fills: "Fills you for {s} seconds", size: "Size: {n}/10.", ingredient: "[cooking ingredient]",
    open: "[right-click to open]", eat: "[right-click to eat]", learn: "[right-click to learn]", forSale: "This item is for sale for {g} gold.",
    classes: ["Squire", "Knight", "Mage", "Rogue"], he: "He", she: "She",
    seeYourself: "You see yourself. You are a {c}.", seeYourselfFamily: "You are member of the {f}'s house.",
    seePlayer: "You see {n} (Level: {l}). {p} is a {c}.", seePlayerFamily: "{p} is a member of the {f}'s house.",
    seeGamemaster: "You see {n}. {p} is a Gamemaster.", seeGamecreator: "You see {n}. {p} is a Gamecreator.",
    seeMonster: "You see {n}",
  },
  pt: {
    stats: { range: "Alcance", damage: "Dano", magic: "Magia", skill: "Habilidade", moveSpeed: "Velocidade", attackSpeed: "Velocidade de Ataque",
      armor: "Armadura", defense: "Defesa", health: "Vida", mana: "Mana", hpRegen: "Regen de Vida", mpRegen: "Regen de Mana" },
    rarity: ["", "Item incomum.", "Item raro.", "Item épico.", "Item lendário."],
    base: "base", staffBase: "Dano mágico base", weighs: "Pesa {w}.", container: "Tamanho do recipiente:", secondsLeft: "Restam {s} segundos.", fills: "Sacia você por {s} segundos", size: "Tamanho: {n}/10.", ingredient: "[ingrediente culinário]",
    open: "[clique direito para abrir]", eat: "[clique direito para comer]", learn: "[clique direito para aprender]", forSale: "Este item está à venda por {g} moedas de ouro.",
    classes: ["Escudeiro", "Cavaleiro", "Mago", "Ladino"], he: "Ele", she: "Ela",
    seeYourself: "Você se vê. Você é um {c}.", seeYourselfFamily: "Você é membro da casa de {f}.",
    seePlayer: "Você vê {n} (Nível: {l}). {p} é um {c}.", seePlayerFamily: "{p} é membro da casa de {f}.",
    seeGamemaster: "Você vê {n}. {p} é um Gamemaster.", seeGamecreator: "Você vê {n}. {p} é um Gamecreator.",
    seeMonster: "Você vê {n}",
  },
  es: {
    stats: { range: "Alcance", damage: "Daño", magic: "Magia", skill: "Habilidad", moveSpeed: "Velocidad", attackSpeed: "Velocidad de ataque",
      armor: "Armadura", defense: "Defensa", health: "Vida", mana: "Maná", hpRegen: "Regen. de vida", mpRegen: "Regen. de maná" },
    rarity: ["", "Objeto poco común.", "Objeto raro.", "Objeto épico.", "Objeto legendario."],
    base: "base", staffBase: "Daño mágico base", weighs: "Pesa {w}.", container: "Tamaño del contenedor:", secondsLeft: "Le quedan {s} segundos.", fills: "Te sacia por {s} segundos", size: "Tamaño: {n}/10.", ingredient: "[ingrediente de cocina]",
    open: "[clic derecho para abrir]", eat: "[clic derecho para comer]", learn: "[clic derecho para aprender]", forSale: "Este objeto está a la venta por {g} de oro.",
    classes: ["Escudero", "Caballero", "Mago", "Pícaro"], he: "Él", she: "Ella",
    seeYourself: "Te ves a ti mismo. Eres un {c}.", seeYourselfFamily: "Eres miembro de la casa de {f}.",
    seePlayer: "Ves a {n} (Nivel: {l}). {p} es un {c}.", seePlayerFamily: "{p} es miembro de la casa de {f}.",
    seeGamemaster: "Ves a {n}. {p} es un Gamemaster.", seeGamecreator: "Ves a {n}. {p} es un Gamecreator.",
    seeMonster: "Ves a {n}",
  },
  zh: {
    stats: { range: "射程", damage: "伤害", magic: "法术强度", skill: "武技", moveSpeed: "移动速度", attackSpeed: "攻击速度",
      armor: "护甲", defense: "防御", health: "生命", mana: "法力", hpRegen: "生命恢复", mpRegen: "法力恢复" },
    rarity: ["", "优良物品。", "稀有物品。", "史诗物品。", "传说物品。"],
    base: "基础", staffBase: "基础魔法伤害", weighs: "重量：{w}。", container: "容器容量：", secondsLeft: "还剩{s}秒。", fills: "饱腹效果持续{s}秒", size: "尺寸：{n}/10。", ingredient: "[烹饪食材]",
    open: "[右键点击打开]", eat: "[右键点击食用]", learn: "[右键点击学习]", forSale: "这件物品正以{g}金币出售。",
    classes: ["侍从", "骑士", "法师", "盗贼"], he: "他", she: "她",
    seeYourself: "你看到了自己。你是一名{c}。", seeYourselfFamily: "你是{f}家族的成员。",
    seePlayer: "你看到了{n}（等级：{l}）。{p}是一名{c}。", seePlayerFamily: "{p}是{f}家族的成员。",
    seeGamemaster: "你看到了{n}。{p}是一名游戏管理员。", seeGamecreator: "你看到了{n}。{p}是一名游戏开发者。",
    seeMonster: "你看到了{n}",
  },
};
const words = (lang) => (lang === "es" || lang === "zh" ? wordsFor(WORDS, lang) : WORDS[lang] || WORDS.en);
const fill = (t, v) => t.replace(/\{(\w)\}/g, (_, k) => String(v[k] ?? ""));

// an ounce figure: two decimals at most, the trailing zeros and point dropped ("85 oz", "2.5 oz")
export const ounces = (oz) => `${Number((Math.round(oz * 100) / 100).toFixed(2))} oz`;
// a stat's value as the tooltip shows it: signed
export const signed = (v) => (v > 0 ? `+${v}` : String(v));

// the weight the page's table gives (tenths of an oz a piece), for a rarity and a count; gold at most GOLD_WEIGHT_CAP
export function tableWeight(row, type, rarity = 0, count = 1) {
  if (!row || row.weight == null) return null;
  const oz = (row.weight / 10) * (RARITY_WEIGHT[rarity] ?? 1) * count;
  return type === GOLD ? Math.min(oz, GOLD_WEIGHT_CAP) : oz;
}

// A line: {parts: [{text, color}]}; the first part's colour is the line's.
const line = (...parts) => ({ parts: parts.filter((p) => p.text !== "") });
const part = (text, color) => ({ text, color });

// An item's tooltip lines. table: the page's item table (items.json); item: {itemType, count, rarity}; look: the
// server's LookItem answer for it, or null; opts: {lang, touch} (a touch screen shows no right-click hints).
// What the character's traits add to an item's stats, as the item's tooltip shows it beside each stat (the game's rule).
// row: the item's table row (its `tip`: h heavy armor, l light armor, g a large weapon, r a regular weapon, a its
// swing, o its off-hand kind, n it has a negative stat); base: the item's own stats; traits: {num(trait) the held
// rank's number (0 when not held), has(trait)}; collector: another held item makes an orb's or an artifact's part Magic
// (null: no part at all, an orb or artifact held beside an empty hand, as the server gives it);
// season: the Season tree (a glove's Glove Passion is Magic or Ability there, not Health Regen); gloveMagic: the other
// hand holds a staff, an orb, a wand or an artifact (the Season's Glove Passion goes to Magic, else Ability).
// -> {extra: {stat: n}, noNegatives: the item's negative stats count as 0}
const TR = { oneHand: 1, dual: 6, magicBlade: 19, wellProtected: 20, heavyMetal: 25, carryMight: 34, juggernaut: 37, bow: 70, arsenal: 78,
  cozy: 89, dressWizardly: 97, damned: 107, block: 108, twoHanded: 158, glove: 163, wizard: 186, mercColors: 201, collector: 206, swing: 216,
  relic: 229, gemmedHilt: 248 };
const ARROWS = new Set([44, 466, 557]);
const percentMore = (v, factor) => Math.ceil(Math.fround(Math.fround(v) * Math.fround(factor))) - v;
export function traitExtras(row, type, base, traits, { collector = false, season = false, gloveMagic = false } = {}) {
  const x = {}, k = row?.tip || {}, num = (t) => traits?.num(t) || 0, has = (t) => !!traits?.has(t);
  const add = (stat, n) => { if (n) x[stat] = (x[stat] || 0) + n; };
  const dmg = base.damage || 0;
  if (k.g) {
    if (num(TR.twoHanded)) add("damage", percentMore(dmg, 1 + num(TR.twoHanded) * 0.01));
    if (has(TR.gemmedHilt)) { add("magic", 3); add("mana", 25); add("mpRegen", 5); }
  } else if (k.r) {
    let f = 1;
    if (num(TR.dual)) f = Math.fround(1 - num(TR.dual) * 0.01);
    if (num(TR.oneHand)) f = Math.fround(f + num(TR.oneHand) * 0.01);
    if (f !== 1) add("damage", percentMore(dmg, f));
  } else if (k.a === 1 || k.a === 24) add("attackSpeed", num(TR.bow));
  else if (k.a === 2 || k.a === 26) add("attackSpeed", num(TR.wizard) * (k.a === 26 ? 2 : 1));
  else if (k.a === 28) {
    if (num(TR.block)) add("defense", percentMore(base.defense || 0, 1 + num(TR.block) * 0.01));
    add("damage", num(TR.swing));
  } else if (k.o === 4) add(season ? (gloveMagic ? "magic" : "skill") : "hpRegen", num(TR.glove));
  else if ((k.o === 2 || k.o === 5) && collector !== null) add(collector ? "magic" : "skill", num(TR.collector) * (k.o === 5 ? 2 : 1));
  if (k.h) { add("health", num(TR.wellProtected)); add("hpRegen", num(TR.carryMight)); add("skill", num(TR.heavyMetal)); }
  if (k.l) {
    add("mana", num(TR.cozy));
    if (num(TR.dressWizardly)) { add("magic", 1); add("mpRegen", num(TR.dressWizardly)); }
    if (k.n) add("skill", num(TR.mercColors));
  }
  if (has(TR.relic)) { if ((base.skill || 0) >= 1) add("skill", 1); if ((base.magic || 0) > 0) add("magic", 1); }
  if (ARROWS.has(Number(type)) && has(TR.arsenal)) add("damage", 3);
  return { extra: x, noNegatives: !!((k.h && has(TR.juggernaut)) || (k.l && has(TR.damned)) || (k.g && has(TR.magicBlade))) };
}

export function itemTipLines(table, item, look = null, { lang = "en", touch = false, sale = null, traits = null, collector = false, season = false, gloveMagic = false, runes = null } = {}) {
  const W = words(lang), row = table?.[String(item.itemType)];
  // (an item that teaches a spell carries it after its name: two books of one name are told apart by it)
  // (names stay English in every language, as world/items.js itemName; the lines below follow the page's language)
  const name = row ? (row.spell ? `${row.en}: ${row.spell}` : row.en) : `#${item.itemType}`;
  const rarity = Math.max(0, Math.min(4, look ? look.rarity : item.rarity || 0));
  const count = look ? look.count : item.count ?? 1;
  const out = [line(part(count > 1 ? `${name} x${count}` : name, RARITY_COLOR[rarity]))];
  if (rarity > 0) out.push(line(part(W.rarity[rarity], RARITY_COLOR[rarity])));
  const desc = row?.desc && (typeof row.desc === "string" ? row.desc : row.desc[lang] || row.desc.en);
  if (desc) for (const d of desc.split("\n")) out.push(line(part(d, COLOR.text)));
  // (no look yet, or none to come (a Market picture): a staff's base range from its type and rarity alone, as the look's line)
  if (!look) { const band = staffRange(item.itemType, rarity); if (band) out.push(line(part(`${W.staffBase}: `, COLOR.title), part(`${band[0]} - ${band[1]}`, COLOR.value))); }
  if (look) {
    // (a stat's line: the item's own number, then what the character's traits add to it; a stat the item has at 0
    // shows when a trait raises it: "Health: 0+3")
    const tr = traits ? traitExtras(row, item.itemType, look.stats, traits, { collector, season, gloveMagic }) : { extra: {}, noNegatives: false };
    // (a staff with a fixed magic damage range: the range on its Damage line, labelled as the base magic damage, no trait
    // extra; the range is the hit's base, the server adds the bonus Damage from gear and traits, situational and True
    // Damage on top, and the tooltip shows the item's own range only, the same for everyone)
    const band = staffRange(item.itemType, look.rarity);
    for (const k of TIP_STATS) {
      if (k === "damage" && band) { out.push(line(part(`${W.staffBase ?? W.stats[k]}: `, COLOR.title), part(`${band[0]} - ${band[1]}`, COLOR.value))); continue; }
      let v = look.stats[k] ?? 0;
      if (k === "range") v = v > RANGE_SHOWN_FROM ? v - RANGE_SHOWN_FROM : 0;
      const more = k === "range" || k === "moveSpeed" || k === "armor" ? 0 : tr.extra[k] || 0;
      if (!v && !more) continue;
      const mine = look.classStats?.[k];
      const shown = mine ?? v;
      const zero = !shown || (shown < 0 && tr.noNegatives);
      const parts = [part(`${W.stats[k]}: `, COLOR.title), zero ? part("0", COLOR.zero) : part(signed(shown), shown > 0 ? COLOR.value : COLOR.negative)];
      if (more) parts.push(part(signed(more), more > 0 ? COLOR.extra : COLOR.lessExtra));
      if (mine != null) parts.push(part(` (${W.base}: ${v})`, COLOR.base));
      out.push(line(...parts));
    }
    // (a stat only the class gets: no base of its own)
    for (const [k, v] of Object.entries(look.classStats || {})) {
      if (look.stats[k] != null || tr.extra[k] || !v || !W.stats[k]) continue;
      out.push(line(part(`${W.stats[k]}: `, COLOR.title), part(signed(v), v > 0 ? COLOR.value : COLOR.negative), part(` (${W.base}: 0)`, COLOR.base)));
    }
    if (look.text) out.push(line(part(look.text, COLOR.text)));
    if (look.timer != null && look.timer > 0) out.push(line(part(fill(W.secondsLeft, { s: Math.ceil(look.timer) }), COLOR.text)));
  }
  // (each rune the item carries: its name in its colour and its effect, after the stats; `runes`: the caller's list, else
  // the item's own enchant)
  out.push(...runeLines(table, runes ?? itemRunes(item, look), lang, COLOR.text));
  // (how much room it takes when held or worn, after its stats)
  if (row?.size > 0) out.push(line(part(fill(W.size, { n: row.size }), COLOR.title)));
  if (row?.bag > 0) out.push(line(part(`${W.container} `, COLOR.title), part(String(row.bag), COLOR.value)));
  const oz = look ? look.weight : tableWeight(row, item.itemType, rarity, count);
  if (oz != null) out.push(line(part(fill(W.weighs, { w: ounces(oz) }), COLOR.title)));
  // (food: how long it fills, after the weight)
  if (row?.food && row.fill > 0) out.push(line(part(fill(W.fills, { s: row.fill }), COLOR.fills)));
  if (!touch && row?.bag > 0) out.push(line(part(W.open, COLOR.hint)));
  else if (!touch && row?.food) out.push(line(part(W.eat, COLOR.hint)));
  else if (!touch && row?.spell) out.push(line(part(W.learn, COLOR.hint)));
  if (!touch && row?.tip?.i) out.push(line(part(W.ingredient, COLOR.hint)));
  // (the item's kind, in brackets: the item table's own words)
  { const tag = classTag(row, lang); if (tag) out.push(line(part(`[${tag.text}]`, tag.bright ? COLOR.hint : COLOR.kind))); }
  // (a trader's ware: its price, the tooltip's last line)
  if (sale != null) out.push(line(part(fill(W.forSale, { g: sale }), COLOR.sale)));
  return out;
}

// The item's class line, as the item table's tag has it (the game's own rule and words), with one correction: a weapon
// named by its swing whose Large / Regular flag the swing's name contradicts takes the name its flag gives, as the
// server's rules read the flag (Two Handed Grip on a Large Weapon, One Hand Combat on a Regular one): the Serpent Sword
// swings as a sword and is a Large Weapon, so "Large Sword". The words are the game's own (its names of the Large and
// the Regular Sword's swings, and of "Large Weapon" / "Regular Weapon").
// row: the item's table row (its `tag` and `tip`); -> {text, bright} or null (no class line)
const CLASS_WORDS = {
  en: { largeSword: "Large Sword", regularSword: "Regular Sword", largeWeapon: "Large Weapon", regularWeapon: "Regular Weapon" },
  pt: { largeSword: "Espada Grande", regularSword: "Espada Normal", largeWeapon: "Arma Grande", regularWeapon: "Arma Normal" },
  es: { largeSword: "Espada Grande", regularSword: "Espada Regular", largeWeapon: "Arma Grande", regularWeapon: "Arma Regular" },
  zh: { largeSword: "大型剑", regularSword: "常规剑", largeWeapon: "大型武器", regularWeapon: "常规武器" },
};
export function classTag(row, lang = "en") {
  if (!row?.tag) return null;
  const k = row.tip || {}, text = row.tag[lang] || row.tag.en, bright = !!row.tag.c;
  if (k.o || !k.a || !!k.g === !!k.r) return { text, bright };
  const w = CLASS_WORDS[lang] || CLASS_WORDS.en;
  if (k.g && (k.a === 3 || k.a === 25)) return { text: k.a === 3 ? w.largeSword : w.largeWeapon, bright };
  if (k.r && (k.a === 17 || k.a === 18)) return { text: k.a === 17 ? w.regularSword : w.regularWeapon, bright };
  return { text, bright };
}

// A Market picture's tooltip lines. table: the page's item table; key: the picture's "item:<type>:<rarity>"; rows: the
// server's `tip` rows after it ({f: [kind, colour, text]}), or none; lang: their language (the view's), else the page's.
// With rows: the server's lines (its stats at that rarity), a staff's damage line as its base range, and the class line
// as classTag gives it (added when the server sends none: armour); without: the item's own lines as the inventory shows
// an item not looked at (name, rarity, text, a staff's range, size, weight, class line).
const tipRowLine = (r) => line(...richText(r.f?.[2] ?? "", r.f?.[1] && r.f[1] !== "-" ? `#${r.f[1]}` : "#F8F8F8"));
export function marketTipLines(table, key, rows = [], lang = "en") {
  const { type, rarity } = itemKey(key);
  if (type < 0) return [];
  const row = table?.[String(type)], W = words(lang), band = staffRange(type, rarity), tag = classTag(row, lang);
  const tagLine = tag ? line(part(`[${tag.text}]`, tag.bright ? COLOR.hint : COLOR.kind)) : null;
  if (rows?.length) {
    const out = [];
    let tagged = false;
    for (const r of rows) {
      const plain = String(r.f?.[2] ?? "").replace(/<[^>]*>/g, "").trim();
      if (/^\[.*\]$/.test(plain) && tagLine) { if (!tagged) out.push(tagLine); tagged = true; continue; }
      if (band && plain.startsWith(`${W.stats.damage}:`)) { out.push(line(part(`${W.staffBase}: `, COLOR.title), part(`${band[0]} - ${band[1]}`, COLOR.value))); continue; }
      out.push(tipRowLine(r));
    }
    if (tagLine && !tagged) out.push(tagLine);
    return out;
  }
  if (!row) return [];
  return itemTipLines(table, { itemType: type, rarity, count: 1 }, null, { lang, touch: true });
}

// A creature's look line(s) from the server's LookCreature answer; meId: the looker's own id
export function creatureLookLines(look, meId, { lang = "en" } = {}) {
  const W = words(lang);
  if (!look.player) return [line(part(fill(W.seeMonster, { n: look.name }), COLOR.title))];
  const p = look.male ? W.he : W.she, c = W.classes[look.classType] ?? String(look.classType);
  if (look.gamemaster || look.gamecreator) {
    return [line(part(fill(look.gamemaster ? W.seeGamemaster : W.seeGamecreator, { n: look.name, p }), COLOR.title))];
  }
  const self = look.entityId === meId;
  const out = [line(part(self ? fill(W.seeYourself, { c }) : fill(W.seePlayer, { n: look.name, l: look.level, p, c }), COLOR.title))];
  if (look.family) out.push(line(part(self ? fill(W.seeYourselfFamily, { f: look.family }) : fill(W.seePlayerFamily, { p, f: look.family }), COLOR.text)));
  return out;
}

// the lines as plain text (the tests, a screen reader's label)
export const linesText = (lines) => lines.map((l) => l.parts.map((p) => p.text).join("")).join("\n");

// The Alt look as the desktop shows it over the creature's head: one line of text ("You see yourself. You are a Squire.",
// "You see Ana (Level: 12). She is a Mage."; a house's line follows on the same line)
export const lookLineText = (look, meId, opts = {}) => creatureLookLines(look, meId, opts).map((l) => l.parts.map((p) => p.text).join("")).join(" ");

// Alt, held or let go: the key itself (the left one, or the right one a layout with AltGr reports as "AltGraph")
export const isAltKey = (ev) => ev?.key === "Alt" || ev?.key === "AltGraph" || ev?.code === "AltLeft" || ev?.code === "AltRight";

// Where a box of w x h goes for a pointer at (x, y) in a view of vw x vh: below and right of the pointer, flipped to
// the other side where it would leave the view, and kept `pad` inside it.
export function tipPlace(x, y, w, h, vw, vh, { gap = 16, pad = 4 } = {}) {
  let left = x + gap, top = y + gap;
  if (left + w > vw - pad) left = x - gap - w;
  if (top + h > vh - pad) top = y - gap - h;
  left = Math.max(pad, Math.min(left, vw - pad - w));
  top = Math.max(pad, Math.min(top, vh - pad - h));
  return { left: Math.round(left), top: Math.round(top) };
}

export const LOOK_KEEP_MS = 5000;   // a thing pointed at again within this long is not asked for again
export const LOOK_DWELL_MS = 120;   // the pointer stays this long on a thing before its look is asked for

// The looks asked for and answered. send(rec): sends a request record. A request goes once per thing newly pointed at:
// asking again for the same thing within LOOK_KEEP_MS sends nothing. The last answer is shown whatever its age (until
// a newer one, or the item changed).
export class LookCache {
  constructor(send, { now = () => Date.now() } = {}) {
    Object.assign(this, { send, now });
    this.items = new Map();       // item id -> {at, look}
    this.creatures = new Map();   // creature id -> {at, look}
    this.listeners = new Set();
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  // the last answer for a thing (null: none yet)
  get(kind, id) { return (kind === "item" ? this.items : this.creatures).get(id)?.look ?? null; }
  // ask for a thing's look (rec: the request) unless it was asked for within LOOK_KEEP_MS; -> whether one was sent
  ask(kind, id, rec) {
    const m = kind === "item" ? this.items : this.creatures, e = m.get(id), t = this.now();
    if (e && t - e.at < LOOK_KEEP_MS) return false;
    m.set(id, { at: t, look: e?.look ?? null });
    this.send(rec);
    return true;
  }
  // a record from the server: a look answer is kept and told to the listeners
  onRecord(rec) {
    if (rec.type !== "LookItem" && rec.type !== "LookCreature") return;
    const item = rec.type === "LookItem", id = item ? rec.itemId : rec.entityId;
    (item ? this.items : this.creatures).set(id, { at: this.now(), look: rec });
    for (const fn of this.listeners) fn(item ? "item" : "creature", id, rec);
  }
  // (an item changed: its count or its contents; the next pointing asks again)
  forget(kind, id) { (kind === "item" ? this.items : this.creatures).delete(id); }
}
