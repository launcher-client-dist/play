// What a tooltip says, no DOM: an item's lines (its name in its rarity's colour, the rarity, its stats, what it gives
// the looker's class, its text, time left, container size, weight, what a right click does) and a creature's look line
// ("You see ... (Level: 12). She is a Mage."), in the page's language, the desktop's wording. An item's stats, rarity and
// real weight come only with the server's look answer: until it comes (or for a row with no item behind it, a shop's)
// the lines are what the page's own item table has (the name, the weight). Also: where the box goes on the screen, and
// the look cache (one request per item or creature newly pointed at, answers kept a little while).

export const RARITY_COLOR = ["#D8E0E8", "#4DB862", "#58A5EF", "#C64AA9", "#F3C20D"];
export const COLOR = { title: "#D8E0E8", text: "#90D8B8", value: "#9CDB43", negative: "#E04848", base: "#A0A0A0", hint: "#DAE0EA", sale: "#FFD541" };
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
    base: "base", weighs: "It weighs {w}.", container: "Container size:", secondsLeft: "It has {s} seconds left.",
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
    base: "base", weighs: "Pesa {w}.", container: "Tamanho do recipiente:", secondsLeft: "Restam {s} segundos.",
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
    base: "base", weighs: "Pesa {w}.", container: "Tamaño del contenedor:", secondsLeft: "Le quedan {s} segundos.",
    open: "[clic derecho para abrir]", eat: "[clic derecho para comer]", learn: "[clic derecho para aprender]", forSale: "Este objeto está a la venta por {g} de oro.",
    classes: ["Escudero", "Caballero", "Mago", "Pícaro"], he: "Él", she: "Ella",
    seeYourself: "Te ves a ti mismo. Eres un {c}.", seeYourselfFamily: "Eres miembro de la casa de {f}.",
    seePlayer: "Ves a {n} (Nivel: {l}). {p} es un {c}.", seePlayerFamily: "{p} es miembro de la casa de {f}.",
    seeGamemaster: "Ves a {n}. {p} es un Gamemaster.", seeGamecreator: "Ves a {n}. {p} es un Gamecreator.",
    seeMonster: "Ves a {n}",
  },
};
const words = (lang) => WORDS[lang] || WORDS.en;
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
export function itemTipLines(table, item, look = null, { lang = "en", touch = false, sale = null } = {}) {
  const W = words(lang), row = table?.[String(item.itemType)];
  // (an item that teaches a spell carries it after its name: two books of one name are told apart by it)
  const name = row ? (row.spell ? `${row[lang] || row.en}: ${row.spell}` : row[lang] || row.en) : `#${item.itemType}`;
  const rarity = Math.max(0, Math.min(4, look ? look.rarity : item.rarity || 0));
  const count = look ? look.count : item.count ?? 1;
  const out = [line(part(count > 1 ? `${name} (${count})` : name, RARITY_COLOR[rarity]))];
  if (rarity > 0) out.push(line(part(W.rarity[rarity], RARITY_COLOR[rarity])));
  const desc = row?.desc && (typeof row.desc === "string" ? row.desc : row.desc[lang] || row.desc.en);
  if (desc) for (const d of desc.split("\n")) out.push(line(part(d, COLOR.text)));
  if (look) {
    for (const k of TIP_STATS) {
      let v = look.stats[k];
      if (v == null) continue;
      if (k === "range") v = v > RANGE_SHOWN_FROM ? v - RANGE_SHOWN_FROM : 0;
      if (!v) continue;
      const mine = look.classStats?.[k];
      const shown = mine ?? v;
      const parts = [part(`${W.stats[k]}: `, COLOR.title), part(signed(shown), shown > 0 ? COLOR.value : COLOR.negative)];
      if (mine != null) parts.push(part(` (${W.base}: ${v})`, COLOR.base));
      out.push(line(...parts));
    }
    // (a stat only the class gets: no base of its own)
    for (const [k, v] of Object.entries(look.classStats || {})) {
      if (look.stats[k] != null || !v || !W.stats[k]) continue;
      out.push(line(part(`${W.stats[k]}: `, COLOR.title), part(signed(v), v > 0 ? COLOR.value : COLOR.negative), part(` (${W.base}: 0)`, COLOR.base)));
    }
    if (look.text) out.push(line(part(look.text, COLOR.text)));
    if (look.timer != null && look.timer > 0) out.push(line(part(fill(W.secondsLeft, { s: Math.ceil(look.timer) }), COLOR.text)));
  }
  if (row?.bag > 0) out.push(line(part(`${W.container} `, COLOR.title), part(String(row.bag), COLOR.value)));
  const oz = look ? look.weight : tableWeight(row, item.itemType, rarity, count);
  if (oz != null) out.push(line(part(fill(W.weighs, { w: ounces(oz) }), COLOR.title)));
  if (!touch && row?.bag > 0) out.push(line(part(W.open, COLOR.hint)));
  else if (!touch && row?.food) out.push(line(part(W.eat, COLOR.hint)));
  else if (!touch && row?.spell) out.push(line(part(W.learn, COLOR.hint)));
  // (a trader's ware: its price, the tooltip's last line)
  if (sale != null) out.push(line(part(fill(W.forSale, { g: sale }), COLOR.sale)));
  return out;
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
