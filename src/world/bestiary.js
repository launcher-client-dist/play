// The Bestiary's state, no DOM: what the server sends (BestiaryPanel records, net/bestiaryrec.js) kept as the desktop's
// Bestiary keeps it, and how the window is looked at. The window is a display of the server's state: the tabs, the
// families, the cards, a monster's page, the milestones, the Profession Diary's choice and every word on them are the
// server's (its fields and its `labels`); the page's own words (OWN_WORDS, en/pt/es/zh) stand in only for a label the
// server left out. The page fills a label's {slots} and groups a whole number's thousands in the language's way; the
// counts ("done", "total", "left", "next") are the server's numbers.
//
// Protocol v1, server -> page: {"og": ..., "v": 1, ...}; any other "v" is not read, unknown fields and unknown "og"s are
// ignored, and nothing but a bestiary_list is read before the connection's first bestiary_list (the module announces
// itself with it). Page -> server: one line on speak type 209, keys sorted, "v": 1:
//   {"og":"bestiary_open","v":1}                               the window opens
//   {"id":"occult","og":"bestiary_family","v":1}               a family's tile; the previous / next family
//   {"og":"bestiary_page","page":57,"v":1}                     a card; the previous / next monster
//   {"og":"bestiary_milestones","v":1}                         the milestones' button
//   {"item":61803,"og":"bestiary_diary_pick","skill":10,"v":1} the Diary's Confirm (Cancel sends nothing)
//   {"og":"bestiary_hello","spell":190,"v":1}                  once a connection, when the page's spell table holds the
//                                                              Home teleport in its cooldown group (the server then
//                                                              teaches it at its milestone)
import { TAG_BESTIARY } from "../net/bestiaryrec.js";

export const PROTO_V = 1;
export const HOME_SPELL = 190, HOME_GROUP = 11;
export const BUSY_GIVE_UP_MS = 6000;     // a family or a page asked with no answer: the window usable again after this
export const CANCEL_SHOW_MS = 2500;      // the cast bar's red "cancelled" stays this long
export const CAST_LATE_MS = 3000;        // a cast with no "done": its bar goes this long after its time
export const YAWS = 12;                  // a page's model: its turns, 30 degrees apart
export const DRAG_PX = 36;               // a drag this far turns it one step
// the caps (rows past them are dropped, as the desktop does)
export const CAP = { tabs: 4, fams: 24, parts: 12, entries: 64, steps: 64, rows: 8, log: 32, chips: 4, rewards: 4, skills: 16, texts: 4, labels: 160 };

// ---- the lines (keys sorted, as the desktop writes them) ----
export const OPEN_LINE = JSON.stringify({ og: "bestiary_open", v: PROTO_V });
export const MILESTONES_LINE = JSON.stringify({ og: "bestiary_milestones", v: PROTO_V });
export const HELLO_LINE = JSON.stringify({ og: "bestiary_hello", spell: HOME_SPELL, v: PROTO_V });
// an id that goes back to the server: [a-z0-9_]{1,15}; another makes no line
export const idOk = (s) => typeof s === "string" && /^[a-z0-9_]{1,15}$/.test(s);
export const familyLine = (id) => (idOk(id) ? JSON.stringify({ id, og: "bestiary_family", v: PROTO_V }) : null);
export const pageLine = (page) => (Number.isInteger(page) && page >= 0 ? JSON.stringify({ og: "bestiary_page", page, v: PROTO_V }) : null);
export const diaryPickLine = (item, skill) => (Number.isInteger(item) && item > 0 && Number.isInteger(skill) && skill >= 0
  ? JSON.stringify({ item, og: "bestiary_diary_pick", skill, v: PROTO_V }) : null);
// the hello is due: a list came on this connection, it was not said yet, and the page's spell table holds the Home
// teleport in its group (the group the table gives, -1 when it has no such spell)
export const helloDue = (hasList, said, group) => !!hasList && !said && group === HOME_GROUP;

// ---- the page's own words (the desktop's: a label the server left out) ----
export const OWN_WORDS = {
  "bestiary.title": ["Bestiary", "Bestiário", "Bestiario", "怪物图鉴"],
  "bestiary.subtitle": ["the monsters you have faced", "os monstros que você já enfrentou", "los monstruos que ya enfrentaste", "你遇到过的怪物"],
  "bestiary.button": ["Opens the Bestiary (Ctrl+B)", "Abre o Bestiário (Ctrl+B)", "Abre el Bestiario (Ctrl+B)", "打开怪物图鉴 (Ctrl+B)"],
  "tab.count": ["{a}/{b}", "{a}/{b}", "{a}/{b}", "{a}/{b}"],
  "milestones.button": ["Milestones", "Marcos", "Hitos", "里程碑"],
  "milestones.count": ["{n} complete", "{n} completos", "{n} completos", "已完成 {n}"],
  "banner.goal": ["complete every monster in this tab to earn the outfit", "complete todos os monstros desta aba para ganhar o traje", "completa todos los monstruos de esta pestaña para ganar el traje", "完成本页全部怪物即可获得服装"],
  "banner.progress": ["{a} / {b} complete", "{a} / {b} completos", "{a} / {b} completos", "已完成 {a} / {b}"],
  "banner.legend": ["green: complete   amber: in progress   dark: not seen yet", "verde: completo   âmbar: em progresso   escuro: ainda não visto", "verde: completo   ámbar: en progreso   oscuro: aún no visto", "绿色:已完成  琥珀色:进行中  深色:尚未见过"],
  "banner.prize": ["Tab reward", "Prêmio da aba", "Premio de la pestaña", "本页奖励"],
  "family.header": ["Families", "Famílias", "Familias", "族群"],
  "family.hint": ["pick a family to see its monsters", "escolha uma família para ver os monstros dela", "elige una familia para ver sus monstruos", "选择一个族群查看其怪物"],
  "family.progress": ["{a} / {b} complete", "{a} / {b} completos", "{a} / {b} completos", "已完成 {a} / {b}"],
  "family.back": ["< Families", "< Famílias", "< Familias", "< 族群"],
  "family.prevnext": ["previous / next family", "família anterior / próxima", "familia anterior / siguiente", "上一个 / 下一个族群"],
  "family.prize": ["Family reward", "Prêmio da família", "Premio de la familia", "族群奖励"],
  "family.prize.tbd": ["to be decided", "a definir", "por definir", "待定"],
  "left.short": ["{n} left", "Faltam {n}", "Faltan {n}", "还差 {n}"],
  "left.kills": ["{n} to go", "faltam {n}", "faltan {n}", "还差 {n}"],
  "card.unseen.name": ["???", "???", "???", "???"],
  "card.unseen": ["not seen yet", "ainda não visto", "aún no visto", "尚未见过"],
  "card.complete": ["Complete", "Completo", "Completo", "已完成"],
  "page.back": ["< {name}", "< {name}", "< {name}", "< {name}"],
  "page.prevnext": ["previous / next monster", "monstro anterior / próximo", "monstruo anterior / siguiente", "上一个 / 下一个怪物"],
  "page.rotate": ["drag to turn", "arraste para girar", "arrastra para girar", "拖动旋转"],
  "page.kills": ["kills", "mortes", "muertes", "击杀"],
  "page.to_complete": ["{n} to complete", "faltam {n} para completar", "faltan {n} para completar", "还差 {n} 即可完成"],
  "page.boss_counts": ["{a} / {b} / {c} kills", "{a} / {b} / {c} mortes", "{a} / {b} / {c} muertes", "{a} / {b} / {c} 次击杀"],
  "stage.1": ["Stage 1", "Etapa 1", "Etapa 1", "阶段 1"],
  "stage.2": ["Stage 2", "Etapa 2", "Etapa 2", "阶段 2"],
  "stage.full": ["Complete", "Completo", "Completo", "完成"],
  "stage.1.title": ["Stage 1 . The basics", "Etapa 1 . O básico", "Etapa 1 . Lo básico", "阶段 1 . 基础"],
  "stage.2.title": ["Stage 2 . Defenses", "Etapa 2 . Defesas", "Etapa 2 . Defensas", "阶段 2 . 防御"],
  "stage.locked": ["opens at {n} kills", "abre com {n} mortes", "se abre con {n} muertes", "{n} 次击杀后解锁"],
  "bonus.title": ["Bonus when complete", "Bônus ao completar", "Bono al completar", "完成后加成"],
  "bonus.title.on": ["Bonus against this monster", "Bônus contra este monstro", "Bono contra este monstruo", "对此怪物的加成"],
  "bonus.rewards": ["Rewards from this monster", "Recompensas deste monstro", "Recompensas de este monstruo", "此怪物的奖励"],
  "bonus.done": ["on", "ligado", "activo", "已生效"],
  "log.title": ["Collection", "Coleção", "Colección", "收藏"],
  "log.legend": ["green: discovered      black ?: not discovered yet", "verde: descoberto      preto ?: ainda não descoberto", "verde: descubierto      negro ?: aún no descubierto", "绿色:已发现  黑色?:尚未发现"],
  "log.found": ["discovered", "descoberto", "descubierto", "已发现"],
  "log.complete": ["Collection complete", "Coleção completa", "Colección completa", "收藏已完成"],
  "log.missing": ["Not discovered yet", "Ainda não descoberto", "Aún no descubierto", "尚未发现"],
  "ms.title": ["Milestones", "Marcos", "Hitos", "里程碑"],
  "ms.sub": ["every completed monster counts, from any tab", "cada monstro completo conta, de qualquer aba", "cada monstruo completado cuenta, de cualquier pestaña", "任何一页完成的怪物都计入"],
  "ms.total": ["monsters complete", "monstros completos", "monstruos completados", "已完成的怪物"],
  "ms.completos": ["complete", "completos", "completos", "已完成"],
  "ms.next.label": ["NEXT REWARD", "PRÓXIMO PRÊMIO", "PRÓXIMO PREMIO", "下一个奖励"],
  "ms.next.at": ["at {n} monsters complete", "aos {n} monstros completos", "a los {n} monstruos completados", "完成 {n} 种怪物时"],
  "ms.next.all": ["Every milestone received", "Todos os marcos recebidos", "Todos los hitos recibidos", "已领取全部里程碑"],
  "ms.list.title": ["All milestones", "Todos os marcos", "Todos los hitos", "全部里程碑"],
  "ms.list.count": ["{a} of {b} received", "{a} de {b} recebidos", "{a} de {b} recibidos", "已领取 {a} / {b}"],
  "ms.state.received": ["Received", "Recebido", "Recibido", "已领取"],
  "ms.state.left": ["{n} to go", "faltam {n}", "faltan {n}", "还差 {n}"],
  "ms.state.soon": ["soon", "em breve", "pronto", "即将推出"],
  "ms.state.unavail": ["not available yet", "ainda não disponível", "aún no disponible", "暂未开放"],
  "passive.tag": ["doesn't count for milestones", "não conta para os marcos", "no cuenta para los hitos", "不计入里程碑"],
  "passive.banner": ["passive animals don't count", "animais passivos não contam", "los animales pasivos no cuentan", "被动动物不计入"],
  "diary.title": ["Profession Diary", "Diário de Profissão", "Diario de Profesión", "职业日志"],
  "diary.subtitle": ["a magic book", "um livro mágico", "un libro mágico", "一本魔法书"],
  "diary.list": ["Professions", "Profissões", "Profesiones", "职业"],
  "diary.list.hint": ["pick one", "escolha uma", "elige una", "选择一个"],
  "diary.chosen": ["Chosen:", "Escolhida:", "Elegida:", "已选:"],
  "diary.chosen.line": ["+15% in {prof}, for good", "+15% em {prof}, para sempre", "+15% en {prof}, para siempre", "{prof} 永久 +15%"],
  "diary.cancel": ["Cancel", "Cancelar", "Cancelar", "取消"],
  "diary.confirm": ["Confirm", "Confirmar", "Confirmar", "确认"],
  "home.cast": ["Teleporting...", "Teleportando...", "Teletransportando...", "传送中..."],
  "home.cast.time": ["{t} s", "{t} s", "{t} s", "{t} 秒"],
  "home.cancelled": ["Cancelled: you took damage", "Cancelado: você recebeu dano", "Cancelado: recibiste daño", "已取消: 你受到了伤害"],
};
export const LANGS = ["en", "pt", "es", "zh"];
const langIndex = (lang) => Math.max(0, LANGS.indexOf(lang));

// a field as the server wrote it: a number or a string as its text, null or missing ""
const txt = (v) => (v == null ? "" : typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : "");
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const int = (v, def) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : def);
const yes = (v) => v === true;

// a template's {slots} filled from `slots` (name -> text): a slot not given stays as written (a server's miss shows; nothing is made up)
export function fill(template, slots = {}) {
  return String(template || "").replace(/\{([^{}]*)\}/g, (m, k) => (Object.hasOwn(slots, k) && slots[k] != null ? String(slots[k]) : m));
}
// a whole number as the language writes it: "1.204" (pt, es), "1,204" (en), "1204" (zh) (only the grouping is the page's)
export function num(v, lang = "en") {
  const n = Math.trunc(Number(v) || 0), d = String(Math.abs(n)), sep = lang === "en" ? "," : lang === "zh" ? "" : ".";
  let out = "";
  for (let i = 0; i < d.length; i++) { if (sep && i && (d.length - i) % 3 === 0) out += sep; out += d[i]; }
  return (n < 0 ? "-" : "") + out;
}
// a family's state / a bar part's / a milestone step's, as named
const famState = (s) => (s === "complete" ? "complete" : s === "unseen" ? "unseen" : "seen");
const partState = (s) => (s === "complete" ? "complete" : s === "progress" ? "progress" : "none");
const stepState = (s) => (s === "received" || s === "next" || s === "future" ? s : "locked");

function reward(o) {   // a family's or a tab's reward {known, claimed, label, item, outfit}
  const r = obj(o), it = r.item;
  return { known: yes(r.known), claimed: yes(r.claimed), label: txt(r.label), outfit: int(r.outfit, -1),
    item: isObj(it) ? int(it.icon, int(it.type, 0)) : int(it, 0) };
}
function entry(o) {
  const e = obj(o);
  return { page: int(e.page, -1), look: int(e.look, -1), seen: yes(e.seen), name: txt(e.name), kills: int(e.kills, 0),
    stages: [0, 1, 2].map((k) => int(arr(e.stages)[k], 0)), stage: int(e.stage, 0), next_left: int(e.next_left, 0),
    complete_left: int(e.complete_left, -1), complete: yes(e.complete), passive: yes(e.passive), boss: yes(e.boss) };
}
const entries = (o) => arr(obj(o).entries).slice(0, CAP.entries).map(entry);
function familyTile(o) {
  const f = obj(o);
  return { id: txt(f.id), label: txt(f.label), icon: txt(f.icon), colour: /^#[0-9a-fA-F]{6}$/.test(txt(f.colour)) ? txt(f.colour) : "",
    done: int(f.done, 0), total: int(f.total, 0), state: famState(txt(f.state)),
    parts: arr(f.parts).slice(0, CAP.parts).map((p) => { const q = obj(p), sh = typeof q.share === "number" ? q.share : 0; return { state: partState(txt(q.state)), share: Math.max(0, Math.min(1, sh)) }; }),
    reward: isObj(f.reward) ? reward(f.reward) : reward(null) };
}
const pairRows = (v) => arr(v).slice(0, CAP.rows).filter((r) => Array.isArray(r) && r.length).map((r) => ({ k: txt(r[0]), v: txt(r[1]) }));
function item(o) {
  const t = obj(o), type = int(t.type, 0);
  return { type, icon: int(t.icon, type), name: txt(t.name), lines: arr(t.lines).slice(0, 4).map(txt), stats: pairRows(t.stats).slice(0, 6) };
}
function milestones(o) {
  const m = obj(o);
  const steps = arr(m.steps).slice(0, CAP.steps).map((s0) => {
    const s = obj(s0), a = s.art, d = { at: int(s.at, -1), state: stepState(txt(s.state)), left: int(s.left, 0), label: txt(s.label), line: txt(s.line),
      state_text: txt(s.state_text), art: "none", art_id: 0, art_tag: "", item: null };
    if (isObj(a)) {
      if (Object.hasOwn(a, "spell")) { d.art = "spell"; d.art_id = int(a.spell, 0); }
      else if (Object.hasOwn(a, "item")) { d.art = "item"; d.art_id = int(a.item, 0); }
      else if (Object.hasOwn(a, "outfit")) { d.art = "outfit"; d.art_id = int(a.outfit, 0); d.art_tag = txt(a.tag); }
    }
    if (isObj(s.item)) { d.item = item(s.item); if (d.art === "none" && d.item.icon) { d.art = "item"; d.art_id = d.item.icon; } }
    return d;
  });
  let next = m.next == null ? -1 : int(m.next, -1);
  if (next >= steps.length) next = -1;   // (an index past the list: no next-reward panel rather than a wrong one)
  return { done: int(m.done, 0), received: int(m.received, 0), of: int(m.of, 0), next, counts: txt(m.counts), passive_note: txt(m.passive_note), steps };
}

// ---- the records -> the state (as sent) ----
export class BestiaryState {
  constructor() { this.forget(); }
  forget() {
    this.has = false; this.tabs = []; this.fam = null; this.page = null; this.ms = null; this.labels = {};
    this.diary = null; this.diarySeq = 0; this.diaryResult = { ok: false, text: "", seq: 0 };
    this.cast = { state: "", ms: 0, label: "", text: "", seq: 0 };
  }
  label(k) { return Object.hasOwn(this.labels, k) ? this.labels[k] : ""; }
  // one body (the object of a BestiaryPanel record) -> what it was ("list", "family", "page", "ms", "delta", "diary",
  // "diary_result", "cast"), or "" when it was not read
  take(body) {
    const o = obj(body);
    if (o.v !== PROTO_V) return "";   // (v1 only)
    if (o.og === "bestiary_list") return this.list(o) ? "list" : "";
    if (!this.has) return "";   // (the module announces itself with its list: nothing else before it)
    switch (o.og) {
      case "bestiary_family": return this.family(o) ? "family" : "";
      case "bestiary_page": return this.readPage(o) ? "page" : "";
      case "bestiary_milestones": this.ms = milestones(o); return "ms";
      case "bestiary_delta": return this.delta(o) ? "delta" : "";
      case "bestiary_diary": return this.readDiary(o) ? "diary" : "";
      case "bestiary_diary_result": this.diaryResult = { ok: yes(o.ok), text: txt(o.text), seq: this.diaryResult.seq + 1 }; return "diary_result";
      case "home_cast": return this.readCast(o) ? "cast" : "";
      default: return "";
    }
  }
  list(o) {
    this.tabs = [];
    for (const t0 of arr(o.tabs)) {
      if (this.tabs.length >= CAP.tabs) break;
      const t = obj(t0), id = txt(t.id);
      if (!id) continue;
      const of = t.outfit;
      this.tabs.push({ id, label: txt(t.label), done: int(t.done, 0), total: int(t.total, 0),
        outfit: isObj(of) ? { label: txt(of.label), look: int(of.look, -1), known: yes(of.known), claimed: yes(of.claimed) } : { label: "", look: -1, known: false, claimed: false },
        hasFams: t.families != null && Array.isArray(t.families), fams: arr(t.families).slice(0, CAP.fams).map(familyTile), ent: entries(t) });
    }
    if (isObj(o.milestones)) this.ms = milestones(o.milestones);
    if (o.labels != null) {
      this.labels = {};
      let n = 0;
      for (const [k, v] of Object.entries(obj(o.labels))) { if (n++ >= CAP.labels) break; this.labels[k] = txt(v); }
    }
    this.has = true;
    return true;
  }
  family(o) {
    const id = txt(o.id);
    if (!id) return false;
    this.fam = { id, label: txt(o.label), goal: txt(o.goal), prev: txt(o.prev), next: txt(o.next), done: int(o.done, 0), total: int(o.total, 0),
      reward: isObj(o.reward) ? reward(o.reward) : reward(null), ent: entries(o) };
    return true;
  }
  readPage(o) {
    const page = int(o.page, -1);
    if (page < 0) return false;
    const b = obj(o.bonus);
    this.page = { page, name: txt(o.name), look: int(o.look, -1), back: txt(o.back), where: txt(o.where), kills: int(o.kills, 0),
      stages: [0, 1, 2].map((k) => int(arr(o.stages)[k], 0)), stage: int(o.stage, 0), complete: yes(o.complete), complete_left: int(o.complete_left, -1),
      passive: yes(o.passive), passive_text: txt(o.passive_text), boss: yes(o.boss),
      s1: pairRows(o.stage1), s2: pairRows(o.stage2),
      log: arr(o.log).slice(0, CAP.log).map((l0) => { const l = obj(l0); return { item: int(l.item, 0), found: yes(l.found), name: txt(l.name) }; }),
      log_count: txt(o.log_count), log_complete: yes(o.log_complete),
      bonus_on: yes(b.on), chips: arr(b.chips).slice(0, CAP.chips).map(txt),
      rewards: arr(b.rewards).slice(0, CAP.rewards).map((r0) => { const r = obj(r0); return { id: txt(r.id), text: txt(r.text), how: txt(r.how), done: yes(r.done) }; }).filter((r) => r.text),
      prev: o.prev == null ? -1 : int(o.prev, -1), next: o.next == null ? -1 : int(o.next, -1) };
    return true;
  }
  // A delta patches what is kept: the entries of that page (the tabs', the open family's) and the open page; optional
  // "tab" {id, done, total} and "family" {id, done, total, state} carry the counts that moved. -> true when something changed
  delta(o) {
    const page = int(o.page, -1);
    let hit = false;
    const patch = (e) => {
      if (Object.hasOwn(o, "kills")) { e.kills = int(o.kills, e.kills); e.seen = true; }
      for (const f of ["stage", "next_left", "complete_left"]) if (Object.hasOwn(o, f)) e[f] = int(o[f], e[f]);
      if (Object.hasOwn(o, "complete")) e.complete = yes(o.complete);
    };
    if (page >= 0) {
      for (const t of this.tabs) for (const e of t.ent) if (e.page === page) { patch(e); hit = true; }
      if (this.fam) for (const e of this.fam.ent) if (e.page === page) { patch(e); hit = true; }
      const p = this.page;
      if (p && p.page === page) {
        hit = true;
        for (const f of ["kills", "stage", "complete_left"]) if (Object.hasOwn(o, f)) p[f] = int(o[f], p[f]);
        if (Object.hasOwn(o, "complete")) { p.complete = yes(o.complete); if (p.complete) p.bonus_on = true; }
        if (isObj(o.log)) this.patchLog(p, o.log);
        if (Object.hasOwn(o, "log_count")) p.log_count = txt(o.log_count);
        if (Object.hasOwn(o, "log_complete")) p.log_complete = yes(o.log_complete);
        if (isObj(o.reward)) { const id = txt(o.reward.id); for (const r of p.rewards) if (r.id === id) r.done = yes(o.reward.done); }   // (one reward's state moved)
      }
    }
    if (isObj(o.tab)) {
      const id = txt(o.tab.id);
      for (const t of this.tabs) if (t.id === id) { t.done = int(o.tab.done, t.done); t.total = int(o.tab.total, t.total); hit = true; }
    }
    if (isObj(o.family)) {
      const f0 = o.family, id = txt(f0.id), st = txt(f0.state);
      for (const t of this.tabs) for (const f of t.fams) {
        if (f.id !== id) continue;
        f.done = int(f0.done, f.done); f.total = int(f0.total, f.total);
        if (st) f.state = famState(st);
        hit = true;
      }
      if (this.fam && this.fam.id === id) { this.fam.done = int(f0.done, this.fam.done); this.fam.total = int(f0.total, this.fam.total); hit = true; }
    }
    return hit;
  }
  // a delta's "log" {i, item, found, name}: the slot at index "i" when it is there (one out of range: nothing); else every
  // slot holding that item (an older server, whose unlooted slots still carry their ids; no item: nothing). A slot that
  // turns looted takes the delta's item and name.
  patchLog(p, l) {
    const set = (d) => { d.found = yes(l.found); if (Object.hasOwn(l, "item")) d.item = int(l.item, d.item); if (Object.hasOwn(l, "name")) d.name = txt(l.name); };
    if (Object.hasOwn(l, "i")) { const i = int(l.i, -1); if (i >= 0 && i < p.log.length) set(p.log[i]); return; }
    const it = int(l.item, 0);
    if (it <= 0) return;
    for (const d of p.log) if (d.item === it) set(d);
  }
  readDiary(o) {
    const it = int(o.item, 0);
    if (!it) return false;   // (no Diary item to name in the pick line: nothing to answer)
    const skills = [];
    for (const s0 of arr(o.skills)) {
      if (skills.length >= CAP.skills) break;
      const s = obj(s0), id = int(s.id, -1);
      if (id < 0) continue;
      const ic = arr(s.icon), kind = txt(ic[0]);   // ["item", <type>] | ["sprite", "<name>"]
      skills.push({ id, name: txt(s.name), live: yes(s.live), have: int(s.have, 0), state_text: txt(s.state_text),
        icon_item: kind === "item" ? int(ic[1], 0) : 0, icon_sprite: kind === "sprite" ? txt(ic[1]) : "" });
    }
    this.diarySeq++;
    this.diary = { item: it, slot: int(o.slot, -1), title: txt(o.title), sub: txt(o.sub), bonus_text: txt(o.bonus_text), chosen_line: txt(o.chosen_line),
      text: arr(o.text).slice(0, CAP.texts).map(txt), skills, seq: this.diarySeq };
    return true;
  }
  readCast(o) {
    const st = txt(o.state);
    if (!["casting", "done", "cancelled", "refused"].includes(st)) return false;
    this.cast = { state: st, ms: int(o.ms, 0), label: txt(o.label), text: txt(o.text), seq: this.cast.seq + 1 };
    return true;
  }
  tabById(id) { return this.tabs.find((t) => t.id === id) || null; }
  famTile(id) { for (const t of this.tabs) for (const f of t.fams) if (f.id === id) return f; return null; }
}

// a card's three bar parts (stage 1, stage 2, complete) from the server's kills and stages
export function entryParts(e) {
  return [0, 1, 2].map((k) => {
    const lo = k ? e.stages[k - 1] : 0, hi = e.stages[k];
    return { state: e.stage > k ? "complete" : e.stage === k && e.kills > lo && hi > lo ? "progress" : "none", share: hi > lo ? Math.max(0, Math.min(1, (e.kills - lo) / (hi - lo))) : 0 };
  });
}
// a family's bar from its cards: one part a monster (unseen none, complete green, else amber by its kills to completion)
export const familyParts = (ent) => ent.slice(0, CAP.parts).map((e) => ({ state: !e.seen ? "none" : e.complete ? "complete" : "progress", share: e.stages[2] > 0 ? Math.max(0, Math.min(1, e.kills / e.stages[2])) : 0 }));

// ---- how the window is looked at, and the presses (the page's own: the view, the model's turn, the Diary's pick) ----
export class BestiaryLook {
  constructor(state, lang = "en") { this.s = state; this.lang = LANGS.includes(lang) ? lang : "en"; this.forget(); }
  forget() {
    this.view = "tab"; this.tab = 0; this.fam = ""; this.wantFam = false; this.wantPage = -1; this.pageFrom = "tab";
    this.yaw = 0; this.busy = false; this.busySince = 0; this.logHover = -1;
    this.diaryOpen = false; this.dsel = -1; this.dbusy = false; this.dbusySince = 0; this.dstatus = ""; this.dstatusOk = false; this.dseen = 0; this.dresSeen = 0;
    this.castSeen = 0; this.castState = ""; this.castAt = 0; this.castMs = 0; this.castText = "";
  }
  // the server's word for a key, else the page's own
  word(k) { const v = this.s.label(k); if (v) return v; const w = OWN_WORDS[k]; return w ? w[langIndex(this.lang)] : ""; }
  fill(k, slots) { return fill(this.word(k), slots); }
  num(v) { return num(v, this.lang); }
  current() { return this.s.tabs[this.tab] || null; }
  // the window opened: the server's refresh (bestiary_open), and the view kept (a family or a page asked again, so it shows fresh) -> the lines
  opened(now = 0) {
    const out = [OPEN_LINE];
    if (this.view === "family" && this.fam) { const l = this.askFamily(this.fam, now); if (l) out.push(l); }
    else if (this.view === "page" && this.s.page) { const l = this.askPage(this.s.page.page, this.pageFrom, now); if (l) out.push(l); }
    return out;
  }
  askFamily(id, now) { const l = familyLine(id); if (!l) return null; this.wantFam = true; this.fam = id; this.busy = true; this.busySince = now; return l; }
  askPage(page, from, now) { const l = pageLine(page); if (!l) return null; this.wantPage = page; this.pageFrom = from; this.busy = true; this.busySince = now; return l; }
  goTab(i) { if (i < 0 || i >= this.s.tabs.length) return; this.tab = i; this.view = "tab"; this.wantPage = -1; this.wantFam = false; }
  // a body the state took ("list", "family", ...): what the window does with it
  took(kind) {
    const s = this.s;
    if (kind === "list") { if (this.tab >= s.tabs.length) this.tab = 0; this.busy = false; }
    if (kind === "family" && s.fam) {
      if (this.wantFam && s.fam.id === this.fam) { this.view = "family"; this.wantFam = false; }
      else if (this.view === "family" && s.fam.id !== this.fam) this.fam = s.fam.id;
      this.busy = false;
    }
    if (kind === "page" && s.page) {
      if (s.page.page === this.wantPage) { this.view = "page"; this.wantPage = -1; this.yaw = 0; this.logHover = -1; }
      this.busy = false;
    }
    if (kind === "diary" && s.diary && s.diary.seq !== this.dseen) {
      this.dseen = s.diary.seq; this.diaryOpen = true; this.dbusy = false; this.dstatus = ""; this.dsel = -1;   // (nothing picked until the player picks)
    }
    if (kind === "diary_result" && s.diaryResult.seq !== this.dresSeen) {
      this.dresSeen = s.diaryResult.seq; this.dbusy = false; this.dstatus = s.diaryResult.text; this.dstatusOk = s.diaryResult.ok;
      if (s.diaryResult.ok) this.diaryOpen = false;   // (the Diary is used up: its window closes; the server's chat line says it)
    }
  }
  tookCast(now) {
    const c = this.s.cast;
    if (c.seq === this.castSeen) return;
    this.castSeen = c.seq; this.castState = c.state; this.castAt = now; this.castMs = c.ms; this.castText = c.text;
  }
  tick(now) {
    if (this.busy && now - this.busySince > BUSY_GIVE_UP_MS) this.busy = false;
    if (this.dbusy && now - this.dbusySince > BUSY_GIVE_UP_MS) this.dbusy = false;
  }
  // the Home teleport's cast bar now -> {part (0..1), label, red} or null (no bar)
  castBar(now) {
    if (this.castState === "casting") {
      const el = now - this.castAt, ms = this.castMs > 0 ? this.castMs : 8000;
      if (el > ms + CAST_LATE_MS) { this.castState = ""; return null; }   // (no done came: the bar does not hang)
      const left = Math.max(0, (ms - el) / 1000);
      let t = left.toFixed(1);
      if (this.lang === "pt" || this.lang === "es") t = t.replace(".", ",");
      const lab = this.s.cast.label || this.word("home.cast");
      return { part: Math.min(1, el / ms), label: `${lab}   ${fill(this.word("home.cast.time"), { t })}`, red: false };
    }
    if (this.castState === "cancelled") {
      if (now - this.castAt > CANCEL_SHOW_MS) { this.castState = ""; return null; }
      return { part: 1, label: this.castText || this.word("home.cancelled"), red: true };
    }
    return null;
  }
  // a press by its act -> the line to send, or null. The window's: tab:<i>, ms, fam:<id>, card:<page>, back, fprev, fnext,
  // pprev, pnext, rot:±1; the Diary's: sk:<i>, d:ok, d:cancel ("close" for the host)
  press(act, now = 0) {
    const a = String(act || ""), s = this.s;
    if (this.diaryOpen) {
      if (a.startsWith("sk:")) { const i = parseInt(a.slice(3), 10), k = s.diary?.skills[i]; if (k?.live) { this.dsel = i; this.dstatus = ""; } return null; }
      if (a === "d:ok" && s.diary && this.dsel >= 0 && this.dsel < s.diary.skills.length && !this.dbusy) {
        const line = diaryPickLine(s.diary.item, s.diary.skills[this.dsel].id);
        if (line) { this.dbusy = true; this.dbusySince = now; this.dstatus = ""; }
        return line;
      }
      return null;
    }
    if (!s.has) return null;
    if (a.startsWith("tab:")) { this.goTab(parseInt(a.slice(4), 10)); return null; }
    if (a === "ms") { this.view = "ms"; return MILESTONES_LINE; }
    if (a.startsWith("fam:")) return this.askFamily(a.slice(4), now);
    if (a.startsWith("card:")) return this.askPage(parseInt(a.slice(5), 10), this.view === "family" ? "family" : "tab", now);
    if (a === "back") {
      if (this.view === "page") this.view = this.pageFrom === "family" && s.fam ? "family" : "tab";
      else if (this.view === "family") this.view = "tab";
      return null;
    }
    if (a === "fprev" && s.fam?.prev) return this.askFamily(s.fam.prev, now);
    if (a === "fnext" && s.fam?.next) return this.askFamily(s.fam.next, now);
    if (a === "pprev" && s.page && s.page.prev >= 0) return this.askPage(s.page.prev, this.pageFrom, now);
    if (a === "pnext" && s.page && s.page.next >= 0) return this.askPage(s.page.next, this.pageFrom, now);
    if (a.startsWith("rot:")) { this.yaw = (((this.yaw + (parseInt(a.slice(4), 10) || 0)) % YAWS) + YAWS) % YAWS; return null; }
    return null;
  }
  // Escape: a page or a family goes back -> true; else false (the window closes: the host's)
  escape() {
    if (this.diaryOpen) return false;
    if (this.view === "page" || this.view === "family") { this.press("back"); return true; }
    return false;
  }
  // what the window draws now: "wait" (no list yet), "ms", "page", "family", "families" (a tab of families), "flat"
  shown() {
    const s = this.s, t = this.current();
    if (!s.has) return "wait";
    if (this.view === "ms") return "ms";
    if (this.view === "page" && s.page) return "page";
    if (this.view === "family" && s.fam) return "family";
    if (t?.hasFams) return "families";
    return t ? "flat" : "wait";
  }
}

// The Bestiary on a session's records: the state, the look, and a listener per change ("list", "family", "page", "ms",
// "delta", "diary", "diary_result", "cast", "reset")
export class Bestiary {
  constructor(world, lang = "en", now = () => (typeof performance !== "undefined" ? performance.now() : Date.now())) {
    this.state = new BestiaryState();
    this.look = new BestiaryLook(this.state, lang);
    this.now = now;
    this.helloSaid = false;
    this.listeners = new Set();
    world?.on?.((rec) => {
      if (rec.type === "EnterGame") { this.state.forget(); this.look.forget(); this.helloSaid = false; this.emit("reset"); return; }
      if (rec.type !== "BestiaryPanel" || !rec.body) return;
      this.takeBody(rec.body);
    });
  }
  takeBody(body) {
    const kind = this.state.take(body);
    if (!kind) return "";
    if (kind === "cast") this.look.tookCast(this.now());
    else this.look.took(kind);
    this.emit(kind);
    return kind;
  }
  get has() { return this.state.has; }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(what) { for (const fn of this.listeners) fn(what); }
}

// ---- the window's own pictures, drawn as the desktop draws them (pixel art -> an SVG data URL) ----
// The family crests: a 24 x 26 shield in the family's colour, its 16 x 16 glyph in bone, the rim by its state (bronze seen,
// green complete, grey unseen), keyed by the server's family "icon"; an icon with no glyph draws the shield alone.
export const GLYPHS = {
  occult: ["................", ".......##.......", ".....######.....", "....########....", "...####..####...", "...###....###...", "..###.#..#.###..", "..###......###..", "..####....####..", "..#####..#####..", ".######..######.", ".##############.", "################", "................", "................", "................"],
  orcs: ["................", "....########....", "...##########...", "..############..", "..##..####..##..", "..############..", "..#####..#####..", "..############..", "..##........##..", "..##.#....#.##..", "..##.#....#.##..", "..############..", "...##########...", "................", "................", "................"],
  tomb: [".....######.....", "....##....##....", "....#......#....", "....##....##....", ".....######.....", "..############..", "..############..", ".......##.......", ".......##.......", ".......##.......", ".......##.......", ".......##.......", "......####......", "................", "................", "................"],
  conquest: ["................", "................", "................", ".......##.......", "..#....##....#..", "..##..####..##..", "..###.####.###..", "..############..", "..############..", "..##.##..##.##..", "..############..", "..############..", "................", "................", "................", "................"],
  undead: ["................", ".....######.....", "...##########...", "..############..", "..############..", "..##...##...##..", "..##...##...##..", "..###.####.###..", "...####..####...", "....########....", ".....#.##.#.....", ".....######.....", "................", "................", "................", "................"],
  spiders: ["................", "..#..........#..", "...#...##...#...", "#...#.####.#...#", ".#...######...#.", "..#..######..#..", "...##########...", "#.#..######..#.#", ".#..########..#.", "...#.######.#...", "..#..######..#..", ".#....####....#.", "......####......", ".......##.......", "................", "................"],
  dragons: ["................", ".......#........", "......##........", ".....####.......", "....######......", "...###.####.....", "..##########....", ".#############..", "##############..", "#.#.#########...", ".......#######..", "........######..", ".........#####..", "..........###...", "................", "................"],
  pest: ["................", "................", ".....######.....", "...##########...", "..###......###..", ".###..####..###.", ".###..#..#..###.", ".###..####..###.", "..###......###..", "...##########...", ".....######.....", ".......##.......", ".......##.......", ".......#........", "................", "................"],
  bandits: ["................", "................", "................", "................", ".##############.", "################", "###...####...###", "###...####...###", ".######..######.", "..###......###..", "................", "................", "................", "................", "................", "................"],
  minotaurs: ["................", "#..............#", "##............##", ".##..........##.", "..###......###..", "...##########...", "...##########...", "...###.##.###...", "....########....", ".....######.....", ".....#.##.#.....", "......####......", "................", "................", "................", "................"],
  goblins: ["................", "................", "#..............#", "##....####....##", ".###.######.###.", "..############..", "...##.####.##...", "....########....", "....##....##....", ".....######.....", "................", "................", "................", "................", "................", "................"],
  rats: ["................", "................", "................", "................", "....##..........", "...####.........", "..#######.......", ".##.######......", "##########......", ".###########....", "..###########..#", "...##########.#.", "....#.....#.##..", "................", "................", "................"],
  sun: [".......##.......", "..#....##....#..", "...#........#...", ".....######.....", "....########....", "...##########...", "##.##########.##", "##.##########.##", "...##########...", "....########....", ".....######.....", "...#........#...", "..#....##....#..", ".......##.......", "................", "................"],
  nature: ["................", "...........####.", ".........######.", "........#######.", ".......####.###.", "......####.####.", ".....####.####..", "....####.####...", "...####.####....", "...###.####.....", "..###.####......", "..##.####.......", "..#.####........", ".#.##...........", "#...............", "................"],
};
export const CREST_W = 24, CREST_H = 26;
const hex = (c) => `#${c.toString(16).padStart(6, "0")}`;
// one crest's pixels: rows of 0xRRGGBB colours (null: clear)
export function crestPixels(icon, colour, state) {
  const px = Array.from({ length: CREST_H }, () => new Array(CREST_W).fill(null));
  const INK = 0x140f0e, OUTL = 0x1c1614;
  const rim = state === "complete" ? 0x78c446 : state === "unseen" ? 0x5a5652 : 0xba9252;
  const rimD = state === "complete" ? 0x2e5c16 : state === "unseen" ? 0x343230 : 0x6e4e28;
  const base = state === "unseen" ? 0x46423e : colour ? parseInt(colour.slice(1), 16) : 0x6e5a46;
  const br = (base >> 16) & 255, bg = (base >> 8) & 255, bb = base & 255;
  for (let y = 0; y < CREST_H; y++) {
    const x0 = y < 16 ? 0 : y - 15, x1 = y < 16 ? 23 : 23 - (y - 15);
    for (let x = x0; x <= x1; x++) {
      const edge = x === x0 || x === x1 || y === 0 || (y >= 16 && (x === x0 + 1 || x === x1 - 1)) || y === 25;
      const inner = x === x0 + 1 || x === x1 - 1 || y === 1 || (y >= 16 && (x === x0 + 2 || x === x1 - 2)) || y === 24;
      if (edge) px[y][x] = INK;
      else if (inner) px[y][x] = y < 13 ? rim : rimD;
      else { const f = 1.15 - (0.5 * y) / CREST_H, c = (v) => Math.min(255, Math.trunc(v * f)); px[y][x] = (c(br) << 16) | (c(bg) << 8) | c(bb); }
    }
  }
  const g = GLYPHS[icon];
  if (g) {
    const fillC = state === "unseen" ? 0x78746e : 0xece2c4;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {   // (the outline first: a pixel next to the glyph, not in it)
      if (g[y][x] !== "#") continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const gx = x + dx, gy = y + dy, X = 4 + gx, Y = 3 + gy;
        if (X < 0 || Y < 0 || X >= CREST_W || Y >= CREST_H || px[Y][X] == null) continue;
        if (gx >= 0 && gy >= 0 && gx < 16 && gy < 16 && g[gy][gx] === "#") continue;
        px[Y][X] = OUTL;
      }
    }
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (g[y][x] === "#") px[3 + y][4 + x] = fillC;
  }
  return px;
}
// the book (the title bar, the toolbar's button): 14 x 15, the stock bar buttons' palette
export const BOOK_ART = [".kkkkkkkkkkkk.", "krrrrrrrrrrrrk", "krkkkkkkkkkkrk", "kfbbbbbbbbbbfk", "kfbwwwwwwwwbfk", "kfbwbbbbbbwbfk", "kfbwbmmmmbwbfk", "kfbwbmllmbwbfk",
  "kfbwbmmmmbwbfk", "kfbwbbbbbbwbfk", "kfbwwwwwwwwbfk", "kfbbbbbbbbbbfk", "kffffffffffffk", "ikkkkkkkkkkkki", ".iiiiiiiiiiii."];
const BOOK_PAL = { k: 0x1e1712, i: 0x110e0e, r: 0x5c5c5c, f: 0x373737, b: 0x6a3a24, w: 0xa06a3c, m: 0xd6a030, l: 0xf2e5a1 };
// the Home teleport's placeholder: a little house on blue, 16 x 16
export const HOME_ART = ["kkkkkkkkkkkkkkkk", "kbbbbbbbbbbbbbbk", "kbbbbbbrrbbbbbbk", "kbbbbbrrrrbbbbbk", "kbbbbrrrrrrbbbbk", "kbbbrrrrrrrrbbbk", "kbbrrrrrrrrrrbbk", "kbbbwwwwwwwwbbbk",
  "kbbbwwwyywwwbbbk", "kbbbwwwyywwwbbbk", "kbbbwwkkkkwwbbbk", "kbbbwwkddkwwbbbk", "kbbcwwkddkwwcbbk", "kbbbcccccccccbbk", "kbbbbbbbbbbbbbbk", "kkkkkkkkkkkkkkkk"];
const HOME_PAL = { k: 0x101418, b: 0x22406c, r: 0xb4382c, w: 0xe8dcc0, y: 0xf2c44a, d: 0x6a4228, c: 0x5ab8e8 };
const artPixels = (art, pal) => art.map((row) => [...row].map((ch) => (Object.hasOwn(pal, ch) ? pal[ch] : null)));
// pixels -> an SVG data URL (each row's runs of one colour as one rect; drawn crisp at any size)
export function pixelSvg(px) {
  const h = px.length, w = px[0]?.length || 0;
  let rects = "";
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w;) {
      const c = px[y][x];
      let e = x + 1;
      while (e < w && px[y][e] === c) e++;
      if (c != null) rects += `<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${hex(c)}"/>`;
      x = e;
    }
  }
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${rects}</svg>`)}`;
}
const pics = new Map();
const cached = (k, make) => { if (!pics.has(k)) pics.set(k, make()); return pics.get(k); };
export const crestUrl = (icon, colour, state) => cached(`c|${icon}|${colour}|${state}`, () => pixelSvg(crestPixels(icon, colour, state)));
export const bookUrl = () => cached("book", () => pixelSvg(artPixels(BOOK_ART, BOOK_PAL)));
export const homeUrl = () => cached("home", () => pixelSvg(artPixels(HOME_ART, HOME_PAL)));

export { TAG_BESTIARY };
