// The Task panel's state, no DOM: what the server sends (TaskPanel records, net/taskrec.js) turned into what the panel
// shows, as the desktop's panel shows it. The panel is a display of the server's state: which tabs there are, each tab's
// monsters, counts, rewards, its chest and what is in it, and every word on it are the server's. The page does no
// arithmetic and builds no text: it prints the server's texts as sent, and fills the {slots} of the server's `labels`
// templates with the fields of the same name (a slot the message did not send stays as written). A press sends a claim
// (task_claim) or a start (task_select, one active task), in the words the server's ids make; task_open asks for the
// state again.
//
// Protocol v1: {"og":"task_state","v":1,"title","labels":{...},"tabs":[...]} after every open and every claim;
// {"og":"task_delta","v":1,"what":"task"|"claim",...} a kill, or a claim's answer ("ok": a JSON boolean, "text": the
// server's sentence). Unknown fields and unknown "og"s are ignored; a "v" under 1 is not read.
// One active task at a time: the state's "active" {"tab","task"} | null (the key absent: a server before it, no starts);
// task states locked | idle | counting (the active one) | ready | claimed; the start {"og":"task_select",...}, with
// "confirm":true after the player's yes whenever a start replaces the active task (at 0 kills too); a refusal is a "select"
// delta (its text shown as a claim's), then a fresh state. An older server's "waiting" and a task's "note" still show.
import { TAG_TASK_PANEL } from "../net/taskrec.js";

export const PROTO_V = 1;
export const STATUS_MS = 8000;        // a claim's answer stays this long in the title bar
export const BUSY_GIVE_UP_MS = 6000;  // a claim with no answer: its button usable again after this
export const OPEN_LINE = JSON.stringify({ og: "task_open", v: PROTO_V });
// the claim lines (keys in this order, as the desktop sends them)
export const claimLine = (tab, task = null) => JSON.stringify(task == null ? { og: "task_claim", tab, v: PROTO_V } : { og: "task_claim", tab, task, v: PROTO_V });
// the start, and the same after the player's yes (keys as the desktop sends them)
export const selectLine = (tab, task, confirm = false) => JSON.stringify(confirm ? { confirm: true, og: "task_select", tab, task, v: PROTO_V } : { og: "task_select", tab, task, v: PROTO_V });
// the switch's words when the server leaves one out (the server's own words; it has no Spanish yet)
export const OWN_WORDS = {
  en: { start: "Start", active: "Active", yes: "Yes", no: "No", switch_confirm: "Switch task? Your progress on {title} ({done}/{need}) goes back to zero.", failed: "Couldn't do that." },
  pt: { start: "Começar", active: "Ativa", yes: "Sim", no: "Não", switch_confirm: "Trocar de task? O progresso de {title} ({done}/{need}) volta a zero.", failed: "Não foi possível." },
  es: { start: "Empezar", active: "Activa", yes: "Sí", no: "No", switch_confirm: "¿Cambiar de task? El progreso de {title} ({done}/{need}) vuelve a cero.", failed: "No se pudo." },
};

// a field as the server wrote it: a number or a string as its text, null or missing ""
const txt = (v) => (v == null ? "" : typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : "");
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

// a template's {slots} filled from `slots` (name -> the field's text): a slot with no value stays as written
export function fill(template, slots) {
  return String(template || "").replace(/\{([^{}]*)\}/g, (m, k) => (Object.hasOwn(slots, k) && slots[k] !== "" ? slots[k] : m));
}

// a reward line as sent -> {kind, amount, item, text, short, rarity}
function reward(r) {
  const o = obj(r);
  return { kind: txt(o.kind), amount: Number.isFinite(o.amount) ? o.amount : 0, item: Number.isInteger(o.item) ? o.item : -1,
    text: txt(o.text), short: txt(o.short), rarity: Number.isInteger(o.rarity) ? o.rarity : null };
}

// ---- the records -> the raw state (as sent) ----
export class TaskState {
  constructor(lang = "en") { this.lang = OWN_WORDS[lang] ? lang : "en"; this.forget(); }
  forget() { this.has = false; this.title = ""; this.labels = {}; this.tabs = []; this.status = ""; this.statusOk = false; this.selOn = false; this.active = null; this.refused = null; this.refusals = 0; }
  label(k) { return txt(this.labels[k]); }
  word(k) { return this.label(k) || OWN_WORDS[this.lang][k] || ""; }   // (the switch's words: the server's, else the client's own)
  // one body (the object of a TaskPanel record) -> true when what the panel shows changed
  take(body) {
    const o = obj(body);
    if (!(Number(o.v) >= 1)) return false;
    if (o.og === "task_state") return this.state(o);
    if (o.og === "task_delta") return this.has && this.delta(o);
    return false;
  }
  state(o) {
    this.title = txt(o.title);
    this.labels = {};
    for (const [k, v] of Object.entries(obj(o.labels))) this.labels[k] = txt(v);
    this.selOn = Object.hasOwn(o, "active");   // (the key at all: a server with one active task; null: none active now)
    const a = obj(o.active);
    this.active = this.selOn && txt(a.task) ? { tab: txt(a.tab), task: txt(a.task) } : null;
    this.tabs = arr(o.tabs).map((t) => {
      const w = obj(t), pg = obj(w.progress), ch = w.chest && typeof w.chest === "object" ? w.chest : null;
      return { id: txt(w.id), title: txt(w.title), state: txt(w.state), unlock: txt(w.unlock), subtitle: txt(w.subtitle),
        claimed: txt(pg.claimed), total: txt(pg.total),
        chest: ch ? { state: txt(ch.state), i: txt(ch.i), n: txt(ch.n), left: txt(ch.left), rewards: arr(ch.rewards).map(reward) } : null,
        tasks: arr(w.tasks).map((q) => {
          const k = obj(q);
          let look = Number.isInteger(k.look) ? k.look : -1;   // (the card's picture; the server defaults it to the first monster's)
          if (look < 0) { const m = obj(arr(k.monsters)[0]); if (Number.isInteger(m.look)) look = m.look; }
          return { id: txt(k.id), title: txt(k.title), state: txt(k.state), note: txt(k.note), look,
            done: txt(k.done), need: txt(k.need), left: txt(k.left), pct: txt(k.pct), i: txt(k.i), n: txt(k.n), rewards: arr(k.rewards).map(reward) };
        }) };
    });
    this.has = true;
    return true;
  }
  delta(o) {
    const what = txt(o.what), t = this.tabs.find((x) => x.id === txt(o.tab)), st = txt(o.state);
    if (what === "task") {   // a kill: the fields it carries replace the task's (the rest stays as the last state said)
      const k = t?.tasks.find((x) => x.id === txt(o.task));
      if (!k) return false;
      for (const f of ["done", "need", "left", "pct"]) if (o[f] != null) k[f] = txt(o[f]);
      if (st) k.state = st;
      // (the server's rule: a task is the active one only while it counts; the kill that completes it selects nothing)
      if (st && st !== "counting" && this.active?.tab === txt(o.tab) && this.active?.task === txt(o.task)) this.active = null;
      return true;
    }
    if (what === "chest") { if (!t?.chest) return false; t.chest.state = st; return true; }
    if (what === "tab") { if (!t) return false; t.state = st; t.unlock = txt(o.unlock); return true; }
    if (what === "claim" || what === "select") {   // the answer to a claim, or a start's refusal: the server's own sentence
      this.statusOk = o.ok === true;
      // (a refusal with no sentence: the page's own short one, never the reason's code; an answer that took: its words or none)
      this.status = txt(o.text) || (o.ok === true ? "" : OWN_WORDS[this.lang].failed);
      if (o.ok !== true) { this.refused = { what, tab: txt(o.tab), task: txt(o.task), reason: txt(o.reason) }; this.refusals++; }
      return true;
    }
    return false;
  }

  // ---- the raw state -> what the panel shows ----
  view() {
    const L = (k) => this.label(k), W = (k) => this.word(k), sel = this.selOn;
    // one active task: the question a start asks whenever it replaces the active task, even at 0 kills (the active task's own fields)
    let ask = "", askNeed = false;
    if (sel && this.active) {
      const a = this.tabs.find((x) => x.id === this.active.tab)?.tasks.find((x) => x.id === this.active.task);
      if (a) { askNeed = true; ask = fill(W("switch_confirm"), { title: a.title, done: a.done, need: a.need, left: a.left, pct: a.pct }); }
    }
    const tabs = this.tabs.map((w) => {
      const sl = { tab: w.title, claimed: w.claimed, total: w.total, i: w.chest?.i ?? "", n: w.chest?.n ?? "", left: w.chest?.left ?? "" };
      const locked = w.state === "locked";
      const chest = !w.chest || !w.chest.state ? "none" : w.chest.state === "ready" ? "ready" : w.chest.state === "claimed" ? "claimed" : "locked";
      const cs = chest === "ready" ? "ready" : chest === "claimed" ? "claimed" : "locked";
      const t = { id: w.id, label: w.title, sub: w.subtitle, locked, chest,
        badge: !locked && w.total ? fill(L("progress"), sl) : "",
        ctitle: fill(L("chest"), sl), csub: locked && w.unlock ? w.unlock : fill(L(`chest_sub_${cs}`), sl),
        legend: ["legend_claimed", "legend_ready", "legend_counting", "legend_idle"].map((k) => fill(L(k), sl)),   // (idle: one active task's)
        cbtn: fill(L(chest === "ready" ? "open_chest" : chest === "claimed" ? "claimed" : "chest_left"), sl),
        have: L(chest === "claimed" ? "you_got" : "in_chest"),
        cprog: w.total ? fill(L("progress"), sl) : "",
        segs: w.tasks.map((q) => (q.state === "claimed" ? "g" : q.state === "ready" ? "o" : sel && q.state === "counting" ? "c" : ".")),
        pill: "", cnote: "", items: [], rows: [],
        cact: chest === "ready" ? claimLine(w.id) : "", cards: [] };
      // in the chest: an item in its slot (its rarity's frame when the server names one), gold by the coin, XP by its
      // words; any other kind (Faith) as a row of the server's text; a title as the pill
      for (const r of w.chest?.rewards || []) {
        if (r.kind === "title") { t.pill = r.text; if (chest === "claimed") t.cnote = L("title_note"); continue; }
        if (r.kind === "item") t.items.push({ key: `item:${r.item}`, item: r.item, count: r.short, text: r.text, rarity: r.rarity });
        else if (r.kind === "gold" || r.kind === "xp") t.items.push({ key: r.kind, item: -1, count: r.short, text: r.text, rarity: null });
        else t.rows.push({ kind: r.kind, text: r.text, short: r.short });
      }
      for (const q of w.tasks) {
        const ts = { tab: w.title, done: q.done, need: q.need, left: q.left, pct: q.pct, i: q.i, n: q.n };
        const state = q.state === "ready" ? "ready" : q.state === "claimed" ? "claimed" : q.state === "locked" || locked ? "locked" : "active";
        const gold = q.rewards.find((r) => r.kind === "gold"), xp = q.rewards.find((r) => r.kind === "xp");
        const c = { id: q.id, name: q.title, actor: q.look, state, count: q.done, need: q.need,
          fill: q.pct ? Math.max(0, Math.min(1, parseInt(q.pct, 10) / 100 || 0)) : 0,   // (the server's per cent: the bar's length)
          gold: gold ? gold.short : "", xp: xp ? xp.short : "", note: "", foot: "", stamp: L("done"), btn: "", act: "",
          more: q.rewards.filter((r) => r.kind !== "gold" && r.kind !== "xp" && r.text).map((r) => r.text).join(", "),   // (Faith, an item: on the back)
          on: false, atag: "", sbtn: "", sel: "", selc: "",
          back: ["task_of", "kill"].filter((k) => L(k)).map((k) => fill(L(k), ts)),
          bbar: fill(L("bar"), ts), bleft: fill(L("left"), ts), brew: fill(L("reward"), ts), bfoot: fill(L("chest_progress"), sl) };
        if (state === "locked") { c.note = fill(L("kill"), ts); c.foot = L("legend_locked"); }
        else if (state === "active") c.foot = q.state === "waiting" && q.note ? q.note : fill(L("left"), ts);
        if (state === "ready") { c.btn = L("claim"); c.act = claimLine(w.id, q.id); }
        // one active task: the active card marked; any other that can still count gets the start
        c.on = sel && !!this.active && this.active.tab === w.id && this.active.task === q.id;
        if (c.on) c.atag = W("active");
        else if (sel && state === "active" && q.state === "idle") { c.sbtn = W("start"); c.sel = selectLine(w.id, q.id); c.selc = selectLine(w.id, q.id, true); }
        t.cards.push(c);
      }
      return t;
    });
    return { has: this.has, title: this.title, tabs, status: this.status, statusOk: this.statusOk, sel, ask, askNeed, yes: sel ? W("yes") : "", no: sel ? W("no") : "",
      refused: this.refused, refusals: this.refusals };
  }
}

// ---- how the panel is looked at (the page's own: which tab shows, which card is turned over, one claim at a time) ----
export class TaskLook {
  constructor() { this.forget(); }
  forget() { this.tab = ""; this.turned = ""; this.tabFirst = 0; this.busy = false; this.busyAct = ""; this.busySince = 0; this.statusSeen = ""; this.statusAt = 0; this.lostAt = -Infinity; this.view = null; this.askLine = ""; this.refusalsSeen = 0; }
  current() { const v = this.view; return v?.tabs.find((t) => t.id === this.tab) || v?.tabs[0] || null; }
  // a new view from the server: shown as it is; the tab looked at stays while the server still sends it; a claim waiting is answered
  take(view, now) {
    this.view = view;
    if (!view.tabs.some((t) => t.id === this.tab)) {   // the first tab that is not locked (the server's order), else the first
      this.tab = (view.tabs.find((t) => !t.locked) || view.tabs[0])?.id || "";
      this.turned = "";
    }
    this.busy = false; this.busyAct = ""; this.lostAt = -Infinity;   // (an answer came, however late)
    // the question stays up across a kill; it goes when that start is no longer offered
    if (this.askLine && !(view.askNeed && view.tabs.some((t) => t.cards.some((c) => c.selc === this.askLine)))) this.askLine = "";
    // a start refused for want of the confirm (a kill raced the press): the question, once, if that start is still offered
    if ((view.refusals || 0) > this.refusalsSeen) {
      this.refusalsSeen = view.refusals;
      const r = view.refused;
      if (r?.reason === "confirm_needed" && !this.askLine && view.askNeed) {
        const c = view.tabs.find((t) => t.id === r.tab)?.cards.find((x) => x.id === r.task);
        if (c?.selc) this.askLine = c.selc;
      }
    }
    if (view.status !== this.statusSeen) { this.statusSeen = view.status; this.statusAt = now; }
  }
  // a press with no answer given up: the page says so (lostShown) for as long as an answer would show
  tick(now) { if (this.busy && now - this.busySince > BUSY_GIVE_UP_MS) { this.busy = false; this.busyAct = ""; this.lostAt = now; } }
  lostShown(now) { return now - this.lostAt < STATUS_MS; }
  statusShown(now) { return !!this.view?.status && now - this.statusAt < STATUS_MS; }
  hideStatus() { this.statusAt = -Infinity; this.lostAt = -Infinity; }   // (put away before its time: a tap on it)
  // a press by its act: "tab:<id>", "tabs:±1", "turn:<id>" are the panel's own; "claim:<card index>", "claim:chest",
  // "select:<card index>" and the question's "ask:yes" / "ask:no" -> the line to send (exactly the server's ids), or null
  press(act, now) {
    const a = String(act || "");
    if (a === "ask:no") { this.askLine = ""; return null; }
    if (a === "ask:yes") {   // yes: the start with its confirm, once
      const line = this.askLine; this.askLine = "";
      if (!line || this.busy) return null;
      this.busy = true; this.busyAct = line; this.busySince = now;
      return line;
    }
    if (this.askLine) return null;   // (the question is up: only its answers)
    if (a.startsWith("select:")) {   // a start: straight away with a free slot, or the question first when it replaces the active task
      const c = this.current()?.cards[parseInt(a.slice(7), 10)];
      if (this.busy || !c?.sel) return null;
      if (this.view.askNeed) { this.askLine = c.selc; return null; }
      this.busy = true; this.busyAct = c.sel; this.busySince = now;
      return c.sel;
    }
    if (a.startsWith("tab:")) { if (this.tab !== a.slice(4)) { this.tab = a.slice(4); this.turned = ""; } return null; }
    if (a.startsWith("tabs:")) { this.tabFirst = Math.max(0, this.tabFirst + (parseInt(a.slice(5), 10) || 0)); return null; }
    if (a.startsWith("turn:")) {   // (a locked card never turns)
      if (this.current()?.cards.find((c) => c.id === a.slice(5))?.state === "locked") return null;
      this.turned = this.turned === a.slice(5) ? "" : a.slice(5); return null;
    }
    if (!a.startsWith("claim:") || this.busy) return null;   // (one claim at a time: the next waits for the server's answer)
    const t = this.current();
    if (!t) return null;
    const k = a.slice(6), line = k === "chest" ? t.cact : t.cards[parseInt(k, 10)]?.act || "";
    if (!line) return null;
    this.busy = true; this.busyAct = line; this.busySince = now;
    return line;
  }
  waiting(line) { return this.busy && this.busyAct === line; }
  asking() { return !!this.askLine; }
}

// The panel's state on a session's records: the raw state, the view, and a listener per change ("state", "delta")
export class Tasks {
  constructor(world, lang = "en") {
    this.raw = new TaskState(lang);
    this.listeners = new Set();
    world?.on?.((rec) => {
      if (rec.type === "EnterGame") { this.raw.forget(); this.emit("reset"); return; }
      if (rec.type !== "TaskPanel" || !rec.body) return;
      if (this.raw.take(rec.body)) this.emit(rec.body.og === "task_state" ? "state" : "delta");
    });
  }
  get has() { return this.raw.has; }
  view() { return this.raw.view(); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(what) { for (const fn of this.listeners) fn(what); }
}
export { TAG_TASK_PANEL };
