// The character's stats and its points to spend (the desktop's Stats window, K): the level, the experience, the stats
// the server sends (UpdateStats), and a "+" on each stat a point raises. A "+" is one record, sent at once as the
// desktop does (measured: WEB-TOWN-DEPOT's relay logs; no confirm): SpendStatPoint(u8 index), and the server answers
// UpdateStats. The indices, read off the desktop's own presses: 0 Health, 1 Mana, 2 HP regen, 3 MP regen, 4 Ability,
// 5 Magic, 6 Capacity.
// A finger (Client's rule, 2026-11-28: a mis-tap must not cost a permanent point): a tap on "+" only adds a pending point,
// shown as "+1" on that stat; "Confirmar" sends every pending point at once (one SpendStatPoint each, in one frame),
// "Cancelar" drops them. Which one is decided per press: the press's pointerType ("touch": pending; "mouse" or "pen":
// at once, the desktop's way), and with none known, the device (html.touch).
import { Writer } from "../net/bytes.js";

import { wordsFor } from "./words.js";
import { setBadge, isIconized } from "./menu.js";
import { keys as hotkeys } from "../world/hotkeys.js";
export const TAG_SPEND_STAT_POINT = 51;
export const STAT = { health: 0, mana: 1, hpRegen: 2, mpRegen: 3, ability: 4, magic: 5, capacity: 6 };
export const spendStatPoint = (index) => [TAG_SPEND_STAT_POINT, new Writer().u8(index).done()];

export const WORDS = {
  pt: { confirm: "Confirmar", cancel: "Cancelar", pending: "a confirmar", title: "Atributos", button: "Atributos (K)", points: "Pontos para gastar", level: "Nível", exp: "Experiência", health: "Vida",
    mana: "Mana", magic: "Magia", damage: "Dano", moveSpeed: "Velocidade", ability: "Habilidade", attackSpeed: "Vel. de ataque",
    hpRegen: "Regeneração de vida", mpRegen: "Regeneração de mana", range: "Alcance", armor: "Armadura", defense: "Defesa",
    capacity: "Capacidade", close: "Fechar", spent: "Gastos" },
  en: { confirm: "Confirm", cancel: "Cancel", pending: "to confirm", title: "Stats", button: "Stats (K)", points: "Points to spend", level: "Level", exp: "Experience", health: "Health",
    mana: "Mana", magic: "Magic", damage: "Damage", moveSpeed: "Move speed", ability: "Ability", attackSpeed: "Attack speed",
    hpRegen: "HP regen", mpRegen: "MP regen", range: "Range", armor: "Armor", defense: "Defense", capacity: "Capacity",
    close: "Close", spent: "Spent" },
  es: { confirm: "Confirmar", cancel: "Cancelar", pending: "por confirmar", title: "Atributos", button: "Atributos (K)", points: "Puntos por gastar", level: "Nivel", exp: "Experiencia", health: "Vida",
    mana: "Maná", magic: "Magia", damage: "Daño", moveSpeed: "Vel. de Mov.", ability: "Habilidad", attackSpeed: "Vel. de Ataque",
    hpRegen: "Regen. de Vida", mpRegen: "Regen. de Maná", range: "Alcance", armor: "Armadura", defense: "Defensa", capacity: "Capacidad",
    close: "Cerrar", spent: "Gastados" },
};

// the rows of the sheet: [key, the value from the skills block, the point's index or null]
export function statRows(k) {
  if (!k) return [];
  return [
    ["level", k.level, null], ["exp", k.experience, null],
    ["health", k.maxHealth, STAT.health], ["mana", k.maxMana, STAT.mana], ["magic", k.magic, STAT.magic],
    ["damage", k.damage, null], ["moveSpeed", k.moveSpeed, null],
    ["ability", k.skill, STAT.ability], ["attackSpeed", k.attackSpeed, null], ["hpRegen", k.healthRegen, STAT.hpRegen],
    ["mpRegen", k.manaRegen, STAT.mpRegen], ["range", k.range, null], ["armor", k.armor, null], ["defense", k.defense, null],
    ["capacity", `${Math.round((k.maxCapacity - k.capacity) * 10) / 10}/${Math.round(k.maxCapacity * 10) / 10}`, STAT.capacity],
  ];
}

// a stat takes points only while its spent points are under the level (the desktop hides its "+" then; the server
// refuses one more): -> how many more `index` takes now
// (`spent`: the stats' spent points; a skills block without its dirty bit carries none, so the sheet keeps the last)
export const roomOf = (k, index, spent = k?.statPoints) => Math.max(0, (k?.level ?? 0) - ((spent || [])[index] || 0));
// pending points: Map index -> n; a tap adds one while the total stays within the points available and that stat's
// pending stay within its room (roomOf). -> the new map
export function addPending(pending, index, available, room = Infinity) {
  const total = [...pending.values()].reduce((a, b) => a + b, 0);
  if (total >= available || (pending.get(index) || 0) >= room) return pending;
  const out = new Map(pending);
  out.set(index, (out.get(index) || 0) + 1);
  return out;
}
// the records a confirm sends: one SpendStatPoint per pending point, stats in index order
export const confirmRecords = (pending) =>
  [...pending].sort((a, b) => a[0] - b[0]).flatMap(([index, n]) => Array.from({ length: n }, () => spendStatPoint(index)));

export class StatsSheet {
  // root: the world's element; s: the GameSession
  // options: ui/charopts.js's (the PvP line and the buttons under the stats), or null
  constructor(root, s, { lang = "pt", send = (recs) => s.conn.send(recs), options = null } = {}) {
    Object.assign(this, { root, s, send, options });
    this.W = wordsFor(WORDS, lang);
    this.sent = [];
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "stats-button og-btn og-btn-small og-outline";
    this.button.title = this.W.button;
    this.button.textContent = "+";
    this.button.onclick = () => this.toggle();
    (root.querySelector?.(".toolbar") || root).append(this.button);   // (the top bar, as the desktop's Stats; a phone: the menu's list, ui/dock.js)
    this.el = document.createElement("div");
    this.el.className = "stats-panel og-panel";
    this.el.hidden = true;
    root.append(this.el);
    addEventListener("keydown", (ev) => {
      if (ev.target instanceof HTMLInputElement) return;
      if (hotkeys().matches(ev, "openStats")) { this.toggle(); ev.preventDefault(); }
    });
    this.pending = new Map();   // a finger's points not yet confirmed: index -> n
    this.spent = null;          // the stats' spent points, last seen
    s.world.on((rec) => {
      // (the PvP line follows the conditions; the buttons' charges the account's items)
      if ((rec.type === "ConditionFlags" && rec.entityId === s.world.meId) || rec.type === "UpdateAccountItems") { this.dirty = true; this.draw(); return; }
      if (rec.type !== "UpdateStats" && rec.type !== "EnterGame") return;
      this.dirty = true;
      if (rec.type === "EnterGame") this.spent = null;
      const sp = this.s.world.me.skills?.statPoints;
      if (sp) this.spent = sp;
      // (the points changed under us, a level gained or a reset: the pending ones are kept only while they still fit)
      const total = [...this.pending.values()].reduce((a, b) => a + b, 0);
      if (total > this.points() || [...this.pending].some(([i, n]) => n > this.room(i))) this.pending = new Map();
    });
    this.dirty = true;
  }
  get open() { return !this.el.hidden; }
  toggle(on = !this.open) { if (!on) this.pending = new Map(); this.el.hidden = !on; this.dirty = true; this.draw(); }
  // a "+" pressed: a finger's adds a pending point, a mouse's spends it at once (the desktop's way)
  press(index, ev) {
    const type = ev?.pointerType;
    const touch = type ? type === "touch" : document.documentElement.classList.contains("touch");
    if (!touch) return this.spend(index);
    this.pending = addPending(this.pending, index, this.points(), this.room(index));
    this.dirty = true;
    this.draw();
    return null;
  }
  // the pending points, sent in one go
  confirm() {
    const recs = confirmRecords(this.pending);
    this.pending = new Map();
    if (recs.length) { this.sent.push(...recs); this.send(recs); }
    this.dirty = true;
    this.draw();
    return recs;
  }
  cancel() { this.pending = new Map(); this.dirty = true; this.draw(); }
  spend(index) {
    const rec = spendStatPoint(index);
    this.sent.push(rec);
    this.send([rec]);
    return rec;
  }
  points() { return this.s.world.me.skills?.points ?? 0; }
  room(index) { const k = this.s.world.me.skills; return roomOf(k, index, k?.statPoints || this.spent); }

  draw() {
    const k = this.s.world.me.skills;
    // the button shows the points to spend (a gold "+" while there are some)
    const p = this.points();
    this.button.classList.toggle("og-btn-gold", p > 0);
    setBadge(this.button, p > 0 ? `+${p}` : "");   // (an icon button: a mark on its corner; ui/menu.js)
    if (!isIconized(this.button)) this.button.textContent = p > 0 ? `+${p}` : "+";
    if (!this.dirty || !this.open) return;
    this.dirty = false;
    const W = this.W;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const head = el("div", "stats-head");
    const x = el("button", "og-btn og-btn-small", "×"); x.type = "button"; x.title = W.close; x.onclick = () => this.toggle(false);
    head.append(el("span", "stats-title", W.title), x);
    const pts = el("div", `stats-points${p > 0 ? " on" : ""}`, `${W.points}: ${p}`);
    const list = el("div", "stats-list");
    const spent = k?.statPoints || this.spent || [];
    for (const [key, value, index] of statRows(k)) {
      const row = el("div", "stats-row");
      row.dataset.stat = key;
      const n = index != null ? this.pending.get(index) || 0 : 0;
      const val = el("span", "stats-value", String(value));
      if (n) val.append(el("span", "stats-pending", ` +${n}`));
      row.append(el("span", "stats-name", W[key]), val);
      if (index != null) {
        const b = el("button", "og-btn og-btn-small stats-plus", "+");
        b.type = "button"; b.dataset.index = index;
        // (no points, or the stat at the level: the desktop shows no "+"; here it stays, greyed, so the rows keep their place)
        b.disabled = p <= 0 || n >= this.room(index);
        b.title = spent[index] ? `${W.spent}: ${spent[index]}` : "";
        b.onclick = (ev) => this.press(index, ev);
        row.append(b);
      } else row.append(el("span", ""));
      list.append(row);
    }
    if (this.options) list.append(this.options.pvpRow());
    const waiting = [...this.pending.values()].reduce((a, b) => a + b, 0);
    const parts = [head, pts, list];
    if (this.options) parts.push(this.options.foot());
    if (waiting) {
      const bar = el("div", "stats-confirm");
      const ok = el("button", "og-btn og-btn-small og-btn-gold stats-ok", `${W.confirm} (${waiting})`); ok.type = "button"; ok.onclick = () => this.confirm();
      const no = el("button", "og-btn og-btn-small stats-cancel", W.cancel); no.type = "button"; no.onclick = () => this.cancel();
      bar.append(el("span", "stats-waiting", `${waiting} ${W.pending}`), no, ok);
      parts.splice(2, 0, bar);
    }
    this.el.replaceChildren(...parts);
  }
}
