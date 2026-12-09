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
import { leftColumnTop } from "./sidecol.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { closeX } from "./closex.js";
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
  zh: { confirm: "确认", cancel: "取消", pending: "待确认", title: "属性", button: "属性 (K)", points: "可分配点数", level: "等级", exp: "经验", health: "生命",
    mana: "法力", magic: "法术强度", damage: "伤害", moveSpeed: "移动速度", ability: "武技", attackSpeed: "攻击速度",
    hpRegen: "生命恢复", mpRegen: "法力恢复", range: "射程", armor: "护甲", defense: "防御", capacity: "负重",
    close: "关闭", spent: "已分配" },
};

// ---- the desktop's Stats panel (a mouse's; a finger keeps the sheet below): a small panel docked at the screen's top
// left under the menu bar. Its title row; a framed line "Points Available: N!" while there are points; then one line a
// stat, "Name: value" (Health and Mana as current/max), the experience bar under Experience, and a "Details" line that
// folds the rest (closed at first). The "+" of a stat that takes points stands outside the panel's right edge. The
// words are the game's own lines, {0}.. filled in.
export const DOCK_WORDS = {
  en: { title: "Stats", points: "Points Available: {0}!", details: "Details", level: "Level: {0}", exp: "Experience: {0}", health: "Health: {0}/{1}",
    mana: "Mana: {0}/{1}", magic: "Magic: {0}", damage: "Damage: {0}", moveSpeed: "Movespeed: {0}", ability: "Ability: {0}",
    attackSpeed: "Attackspeed: {0}", hpRegen: "HP Regen: {0}", mpRegen: "MP Regen: {0}", range: "Range: {0}", armor: "Armor: {0}",
    defense: "Defense: {0}", capacity: "Capacity: {0}/{1}", yourClass: "Your Class: {0}", classes: ["Squire", "Knight", "Mage", "Rogue"],
    minimize: "Minimize", fold: "Details" },
  pt: { title: "Atributos", points: "Pontos Disponíveis: {0}!", details: "Detalhes", level: "Nível: {0}", exp: "Experiência: {0}", health: "Vida: {0}/{1}",
    mana: "Mana: {0}/{1}", magic: "Magia: {0}", damage: "Dano: {0}", moveSpeed: "Vel. de Movi. : {0}", ability: "Habilidade: {0}",
    attackSpeed: "Vel. de Ataque: {0}", hpRegen: "Regen de Vida: {0}", mpRegen: "Regen de Mana: {0}", range: "Alcance: {0}", armor: "Armadura: {0}",
    defense: "Defesa: {0}", capacity: "Capacidade: {0}/{1}", yourClass: "Sua Classe: {0}", classes: ["Escudeiro", "Cavaleiro", "Mago", "Ladino"],
    minimize: "Minimizar", fold: "Detalhes" },
  es: { title: "Atributos", points: "¡Puntos Disponibles: {0}!", details: "Detalles", level: "Nivel: {0}", exp: "Experiencia: {0}", health: "Vida: {0}/{1}",
    mana: "Maná: {0}/{1}", magic: "Magia: {0}", damage: "Daño: {0}", moveSpeed: "Vel. de Mov.: {0}", ability: "Habilidad: {0}",
    attackSpeed: "Vel. de Ataque: {0}", hpRegen: "Regen. de Vida: {0}", mpRegen: "Regen. de Maná: {0}", range: "Alcance: {0}", armor: "Armadura: {0}",
    defense: "Defensa: {0}", capacity: "Capacidad: {0}/{1}", yourClass: "Tu Clase: {0}", classes: ["Escudero", "Caballero", "Mago", "Pícaro"],
    minimize: "Minimizar", fold: "Detalles" },
  zh: { title: "属性", points: "可用点数：{0}！", details: "详情", level: "等级：{0}", exp: "经验：{0}", health: "生命：{0}/{1}",
    mana: "法力：{0}/{1}", magic: "法术强度：{0}", damage: "伤害：{0}", moveSpeed: "移动速度：{0}", ability: "武技：{0}",
    attackSpeed: "攻击速度：{0}", hpRegen: "生命恢复：{0}", mpRegen: "法力恢复：{0}", range: "射程：{0}", armor: "护甲：{0}",
    defense: "防御：{0}", capacity: "负重：{0}/{1}", yourClass: "你的职业：{0}", classes: ["侍从", "骑士", "法师", "盗贼"],
    minimize: "最小化", fold: "详情" },
};
const fill = (text, ...v) => text.replace(/\{(\d)\}/g, (_, i) => String(v[+i] ?? ""));
// the experience a level starts at (the game's curve: level L from round((0.025 (L-1)^2 + 2) x 50 (L-1)^2)), and how far
// through the level `exp` is, 0..1
export const levelStart = (level) => { const l = level - 1; return l > 0 ? Math.round((0.025 * l * l + 2) * 50 * l * l) : 0; };
export function expShare(level, exp) {
  const a = levelStart(level), b = levelStart(level + 1);
  return Number.isFinite(exp) && b > a ? Math.min(1, Math.max(0, (exp - a) / (b - a))) : 0;
}
// the panel's lines, top down: [{key, text, index (the stat's point, or null), details (inside the fold)}]; the PvP
// line is the options' own (ui/charopts.js), after "capacity". k: the skills block; me: {health, mana, classType}
export function dockRows(k, me, W) {
  if (!k) return [];
  const cap = (v) => Math.round(v * 10) / 10;
  const row = (key, index, details, ...v) => ({ key, text: fill(W[key], ...v), index, details });
  const cls = W.classes[me?.classType] ?? null;
  return [
    row("level", null, false, k.level), row("exp", null, false, k.experience),
    row("health", STAT.health, false, me?.health ?? k.maxHealth, k.maxHealth), row("mana", STAT.mana, false, me?.mana ?? k.maxMana, k.maxMana),
    row("magic", STAT.magic, false, k.magic), row("damage", null, false, k.damage), row("moveSpeed", null, false, k.moveSpeed),
    row("ability", STAT.ability, true, k.skill), row("attackSpeed", null, true, k.attackSpeed), row("hpRegen", STAT.hpRegen, true, k.healthRegen),
    row("mpRegen", STAT.mpRegen, true, k.manaRegen), row("range", null, true, k.range), row("armor", null, true, k.armor), row("defense", null, true, k.defense),
    row("capacity", STAT.capacity, true, cap(k.maxCapacity - k.capacity), cap(k.maxCapacity)),
    ...(cls ? [row("yourClass", null, true, cls)] : []),
  ];
}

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
    this.D = wordsFor(DOCK_WORDS, lang);
    // (a mouse: the desktop's docked panel; a finger: the sheet with its confirm)
    this.dock = !!globalThis.document?.documentElement?.classList && !document.documentElement.classList.contains("touch");
    this.detailsOpen = false;   // the panel's "Details" fold
    this.minimized = false;
    this.sent = [];
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "stats-button og-btn og-btn-small og-outline";
    this.button.title = this.W.button;
    this.button.textContent = "+";
    this.button.onclick = () => this.toggle();
    (root.querySelector?.(".toolbar") || root).append(this.button);   // (the top bar, as the desktop's Stats; a phone: the menu's list, ui/dock.js)
    this.el = document.createElement("div");
    this.el.className = this.dock ? "stats-panel og-panel stats-dock" : "stats-panel og-panel";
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
  toggle(on = !this.open) {
    if (!on) this.pending = new Map();
    this.el.hidden = !on;
    this.root.classList?.toggle("stats-dock-open", !!on && this.dock);   // (the connection mark moves clear of the docked panel)
    this.dirty = true; this.draw();
    this.under();
  }
  // the docked panel's foot, told to the page's styles (--stats-bottom on the world element): the left column of
  // windows starts under it (ui/sidecol.js leftColumnTop), so a bag that opens there stands under the panel
  under() {
    const st = this.root.style;
    if (!st?.setProperty || typeof this.el.getBoundingClientRect !== "function") return;
    if (!this.dock || !this.open) { st.removeProperty("--stats-bottom"); return; }
    const r = this.el.getBoundingClientRect(), o = this.root.getBoundingClientRect?.() || { top: 0 };
    st.setProperty("--stats-bottom", `${leftColumnTop(0, r.bottom - o.top)}px`);
  }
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
    // (the panel's Health and Mana lines follow the bars)
    if (this.dock && this.open) { const me = this.s.world.me, hm = `${me?.health}|${me?.mana}`; if (hm !== this.hm) { this.hm = hm; this.dirty = true; } }
    if (!this.dirty || !this.open) return;
    this.dirty = false;
    const W = this.W;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    if (this.dock) { this.drawDock(k, p, el); this.under(); return; }
    const head = el("div", "stats-head");
    const x = closeX(() => this.toggle(false), { cls: "stats-x", title: W.close });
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
  // the desktop's panel (dockRows): a mouse's "+" spends at once, as the desktop's
  drawDock(k, p, el) {
    const D = this.D, W = this.W, me = this.s.world.me;
    const ui = this.options?.ui || null, place = ui?.icons?.statRow || null;
    const bar = el("div", "stats-titlebar");
    const min = el("button", "og-min"); min.type = "button"; min.title = D.minimize; min.onclick = () => { this.minimized = !this.minimized; this.dirty = true; this.draw(); };
    const x = el("button", "og-x"); x.type = "button"; x.title = W.close; x.onclick = () => this.toggle(false);
    bar.append(el("span", "og-icon"), el("span", "stats-title", D.title), min, x);
    this.el.classList.toggle("stats-min", this.minimized);
    this.el.classList.toggle("has-syms", !!ui?.icons?.stats);   // (the rows carry their symbols: the PVP line's own lines up with them)
    if (this.minimized) { this.el.replaceChildren(bar); return; }
    const parts = [bar];
    if (p > 0) parts.push(el("div", "stats-points on", D.points.replace("{0}", String(p))));
    const list = el("div", "stats-list");
    const spent = k?.statPoints || this.spent || [];
    const line = (r) => {
      const row = el("div", "stats-row");
      row.dataset.stat = r.key;
      // the row's symbol, where the desktop's row draws it (the icons' "stats" group and its row numbers; an icons
      // file without them: no symbol, the words at the row's edge as before)
      const sym = ui?.icon?.("stats", r.key);
      if (sym) {
        sym.classList.add("stats-sym");
        sym.style.setProperty("--sx", String(place?.x?.[r.key] ?? 2));
        row.classList.add("has-sym");
        row.style.setProperty("--tx", String(place?.text ?? 13));
        row.append(sym);
      }
      row.append(el("span", "stats-text", r.text));
      // (no points left, or the stat at its level: the desktop shows no "+")
      if (r.index != null && p > 0 && this.room(r.index) > 0) {
        const b = el("button", "stats-plus", "+");
        b.type = "button"; b.dataset.index = r.index;
        b.title = spent[r.index] ? `${W.spent}: ${spent[r.index]}` : "";
        b.onclick = (ev) => this.press(r.index, ev);
        row.append(b);
      }
      return row;
    };
    const rows = dockRows(k, me, D);
    for (const r of rows.filter((r) => !r.details)) {
      list.append(line(r));
      if (r.key === "exp") { const xb = el("div", "stats-expbar"), f = el("i"); f.style.width = `${(expShare(k.level, Number(k.experience)) * 100).toFixed(1)}%`; xb.append(f); list.append(xb); }
    }
    const fold = el("div", "stats-details");
    const fb = el("button", "stats-fold", this.detailsOpen ? "–" : "+"); fb.type = "button"; fb.title = D.fold;
    fb.setAttribute("aria-expanded", String(this.detailsOpen));
    fb.onclick = () => { this.detailsOpen = !this.detailsOpen; this.dirty = true; this.draw(); };
    fold.append(el("span", "stats-text", D.details), fb);
    list.append(fold);
    if (this.detailsOpen) {
      for (const r of rows.filter((r) => r.details && r.key !== "yourClass")) list.append(line(r));
      if (this.options) list.append(this.options.pvpRow());
      const cls = rows.find((r) => r.key === "yourClass");
      if (cls) list.append(line(cls));
    }
    parts.push(list);
    if (this.detailsOpen && this.options) parts.push(this.options.foot());
    this.el.replaceChildren(...parts);
  }
}
