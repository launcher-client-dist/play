// A stock NPC's script (a kind-9 node's program), played as the desktop client plays it (opengea-client
// docs/NPC-DIALOGS-WEB.md section 8). The server sends the programs with the NPC's tree (NpcScript, right after its NpcDef):
// {nodes: {"<node index>": {steps, has_quest, has_items}}, notes, ui, direct_travel}. No DOM, no network: the runner reads the
// player's state through its host and writes what to do into `out` (ui/stockdialog.js's result), which ui/talk.js carries out.
// Fails closed: a step or a condition this code does not know ends the program (a line in out.log), never a throw.

export const ERR_OK = 16;     // the server's "yes" to a HasQuest / HasItems (and SetQuest / UnsetQuest done)
export const LATER_MS = 750;  // the desktop's 0.75 s before a travel, a disappearance, a delayed hard stop
const MAX_STEPS = 400;        // (a program is a tree: this bounds a bad one)

// a condition (the `if` step's own fields, or one part of `all` / `any`) against the player's state: true, false, or null
// (not known: the caller ends the program)
export function test(c, state) {
  let v;
  switch (c.if) {
    case "held": v = state.held(c.value); break;
    case "local_quest": v = state.tip(c.value); break;
    case "class": v = state.classId() === c.value; break;
    case "level": {
      const [op, n] = Array.isArray(c.value) ? c.value : [], l = state.level();
      v = op === ">" ? l > n : op === ">=" ? l >= n : op === "<" ? l < n : op === "<=" ? l <= n : op === "==" ? l === n : null;
      break;
    }
    case "premium": v = state.premium(); break;
    case "pvp_enforced": v = state.pvpEnforced(); break;
    case "player_condition": v = state.condition(c.value); break;
    case "all": case "any": {
      const parts = (c.of || []).map((x) => test(x, state));
      if (parts.some((p) => p === null)) return null;
      v = c.if === "all" ? parts.every(Boolean) : parts.some(Boolean);
      break;
    }
    default: return null;
  }
  if (v === null || v === undefined) return null;
  return c.not ? !v : !!v;
}

// One talk's runner. host (ui/stockdialog.js):
//   cur / setCur(i): the current node; root(g): group g's root index; lines(i): node i's lines; rootLines(g): a root's lines;
//   ui(name): an interface text; note(id): a map note ({title, pos, symbol}); hasNote(id) / addNote(id);
//   addTip(t) / removeTip(t); setElse(on); travel(node, out, {now}); state: held, tip, classId, level, premium, pvpEnforced,
//   condition
// out: {lines, send, ended, notes, central, lower, later, trade, log}
export class ScriptRunner {
  constructor(host) { this.host = host; this.pending = []; this.count = 0; }

  // run a list of steps for node i (its program, or an answer's list): false when it ended the program
  run(steps, i, out) {
    for (const s of steps || []) {
      if (++this.count > MAX_STEPS) { out.log.push("script: too many steps"); return false; }
      if (this.step(s, i, out) === STOP) return false;
    }
    return true;
  }

  step(s, i, out) {
    const h = this.host;
    const line = (k) => {   // node i's line k: the desktop's text.Split('\n')[k] (a line it lacks throws: the program ends)
      const l = h.lines(i);
      if (!Number.isInteger(k) || k < 0 || k >= l.length) { out.log.push(`script: node ${i} has no line ${k}`); return null; }
      return l[k];
    };
    const say = (t) => { if (t != null && String(t).trim()) out.lines.push(String(t)); };
    const show = (list, t) => { if (t) list.push(t); };   // (an interface text the record lacks: nothing)
    switch (s.op) {
      case "current":
        if (s.node === "self") h.setCur(i);
        else if (s.root != null) h.setCur(h.root(s.root));
        else return this._unknown(out, s);
        return;
      case "say":
        if (s.text === "node") { h.lines(i).forEach(say); return; }
        if (s.ui) { say(h.ui(s.ui)); return; }
        if (s.line != null) { const t = line(s.line); if (t == null) return STOP; say(t); return; }
        return this._unknown(out, s);
      case "say_notes": {
        let added = 0;
        for (const id of s.notes || []) {
          if (h.hasNote(id)) continue;
          const n = h.note(id);
          if (!n) { out.log.push(`script: no map note ${id} in the record`); continue; }
          h.addNote(id); out.notes.push({ id, ...n }); added++;
        }
        if (s.text === "node") h.lines(i).forEach(say);
        else if (s.line != null) { const t = line(s.line); if (t == null) return STOP; say(t); }
        if (s.announce && added) show(out.central, h.ui(added > 1 ? "MapNewLocations" : "MapNewLocation"));
        return;
      }
      case "has_quest": case "has_items": {
        // the node that asks is the talk's current one (processDialog = currentDialog); with none, the farewell at once
        if (h.cur == null) { this.farewell(out); return STOP; }
        const key = s.op === "has_quest" ? String(s.quest) : String(s.key);
        this.pending.push({ kind: s.op, key, node: h.cur, prog: i });
        out.send.push(s.op === "has_quest" ? { req: "hasQuest", quest: s.quest } : { req: "hasItems", items: s.items, key });
        return;
      }
      case "set_quest":
        if (!h.state.held(s.quest)) { out.send.push({ req: "setQuest", quest: s.quest }); show(out.lower, h.ui("NPCReward")); }
        return;
      case "unset_quest":
        if (h.state.held(s.quest)) { out.send.push({ req: "unsetQuest", quest: s.quest }); show(out.lower, h.ui("QuestsRemoved")); }
        return;
      case "stop":
        if (s.hard) {
          if (s.delay) out.later.push({ ms: Math.round(s.delay * 1000), end: true });
          else out.ended = true;
          return STOP;
        }
        if (s.group) h.rootLines(s.group).forEach(say);
        out.ended = true;
        return STOP;
      case "trade":
        if (s.say) h.lines(i).forEach(say);
        out.trade = true;   // (the page has no NPC trade window yet: ui/talk.js logs it)
        h.setCur(i);
        return;
      case "travel":
        h.travel(h.cur ?? i, out, { now: false });
        return;
      case "request":
        if (s.state !== "Travel") return this._unknown(out, s);
        h.travel(h.cur ?? i, out, { now: true });
        return;
      case "travel_quest": {
        const l = h.lines(h.cur ?? i);
        say(l[0]);
        out.later.push({ ms: LATER_MS, setQuest: s.quest, end: true, travel: true });
        return STOP;
      }
      case "disappear": case "disappear_sleep":
        out.later.push({ ms: LATER_MS, setQuest: s.quest, end: true, vanish: true });
        return STOP;
      case "central_message": show(out.central, h.ui(s.ui)); return;
      case "open_window": out.log.push(`script: window ${s.window} (the premium window: not on the page)`); return;
      case "highlight_local_quest":
        if (!h.state.tip(s.value)) { h.addTip(s.value); show(out.central, h.ui("NewQuestMap")); }
        return;
      case "remove_local_quest": h.removeTip(s.value); return;
      case "else_flag": h.setElse(!!s.value); return;
      case "exception": out.log.push(`script: node ${i} ends here (the desktop throws)`); return STOP;
      case "effect": case "sound": case "vanish": case "spawn_sleeping": return;   // cosmetic (docs section 8)
      case "if": {
        const v = test(s, h.state);
        if (v === null) return this._unknown(out, s);
        return this.run(v ? s.then : s.else, i, out) ? undefined : STOP;
      }
      default: return this._unknown(out, s);
    }
  }
  _unknown(out, s) { out.log.push(`script: unknown step ${JSON.stringify(s).slice(0, 80)}`); return STOP; }
  farewell(out) { this.host.rootLines(12).forEach((t) => t.trim() && out.lines.push(t)); out.ended = true; }

  // the server's answer to a HasQuest (key: the quest id) or a HasItems (key: "294x6" / "589x1,591x1"), yes or no: the asking
  // node's list, when the talk is still on that node; else the farewell (the desktop's handlers). False: nothing was pending.
  answer(kind, key, yes, progOf, out) {
    let k = this.pending.findIndex((p) => p.kind === kind && p.key === String(key));
    if (k < 0 && kind === "has_items") k = this.pending.findIndex((p) => p.kind === kind);   // (the oldest one asked)
    if (k < 0) return false;
    const p = this.pending.splice(k, 1)[0];
    if (this.host.cur !== p.node) { this.farewell(out); return true; }
    const table = progOf(p.prog)?.[kind]?.[p.key];
    if (!table) { out.log.push(`script: node ${p.prog} has no answer for ${kind} ${p.key}`); return true; }
    this.run(yes ? table.yes : table.no, p.prog, out);
    return true;
  }
  clear() { this.pending = []; }
}
const STOP = "stop";

// the key a HasItems reply's rows make, as the record writes it ("294x6", "589x1,591x1,592x1")
export const itemsKey = (items) => items.map((it) => `${it.itemType ?? it.type}x${it.amount ?? it.count}`).join(",");
