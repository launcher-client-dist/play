// A stock NPC's talk, played from the NpcDef the server sends a web page (opengea-client docs/NPC-DIALOGS-WEB.md, sections 1,
// 5 and 8): the desktop client's own rules, over the tree, and the NPC's scripts when the server sent its NpcScript (ui/
// npcscript.js runs them). No DOM, no network: greet() and input() answer with what to do, which ui/talk.js carries out:
//   { lines: [text...], send: ["heal" | "travel" | {req, quest | items}...], ended, notes, central, lower, later, trade, log }
// A node's kind (conversationType): 0 say, 1 say and end, 2 say and back to the greeting, 3 say (a yes/no: any other line plays the
// second child), 4 trade (the text is said and the shop window opens: ui/shop.js), 5 heal, 6 fallback (says, the current node stays),
// 7 travel, 8 class window (not on the page: the text is said), 9 a script (its program; with no NpcScript: says nothing
// here, sends its label to the server and becomes current),
// 10 change class (says nothing yet: sends ChangeClass; the reply says the node's text, or a refusal line: classReply).
import { ScriptRunner, LATER_MS } from "./npcscript.js";

export const KIND = { none: 0, stop: 1, reset: 2, ifElse: 3, trade: 4, heal: 5, fallback: 6, travel: 7, askClass: 8, script: 9, changeClass: 10 };
export const GROUP = { greet: 1, farewell: 12, tradeSuccess: 17, tradeOffer: 21, tradeSelect: 22, refused: 24 };
export const TRAVEL_ERR = { ok: 0, cantPay: 13, cantTravel: 18 };   // the Travel reply's error (the server's npcs/travel)
export const CLASS_ERR = { ok: 0, cantPay: 13, already: 14 };        // the ChangeClass reply's error (10: this NPC can't teach)
// the refusal root (24) of the Mage trainer of type 120 holds four trade lines before its three class lines (the desktop
// reads its class lines from line 4 on; every other trainer's from line 0)
export const CLASS_FAIL_SHIFT = { 120: 4 };
export const TRADE_OFFER_MS = 500;                                   // root 21: 0.5 s after the trade window's items change

// the words an NPC's tree may use for its quests, per language (a button only for a word the tree itself has)
export const QUEST_WORDS = { en: ["quest", "quests", "mission", "missions"], pt: ["missão", "missao", "missões", "missoes", "quest", "quests"], es: ["misión", "mision", "misiones", "quest", "quests"],
  zh: ["任务", "quest", "quests"] };
// the farewell button's word per language: a word the tree's farewell node has (a Chinese tree carries the game's
// Chinese keyword beside the English one: world/zhtexts.js)
export const BYE_WORD = { zh: "再见" };

export const result = () => ({ lines: [], send: [], ended: false, notes: [], central: [], lower: [], later: [], trade: false, log: [] });
const linesOf = (text) => String(text || "").split("\n");

// the player's state the scripts read (ui/talk.js builds it from the World); every answer "no" when not given
const NO_STATE = { held: () => false, tip: () => false, classId: () => 0, level: () => 0, premium: () => false, pvpEnforced: () => false,
  condition: () => false };

export class StockDialog {
  // def: the NpcDef (nodes in the server's order: parents first). ctx: hurt() (below half health: the heal node); script: the
  // NpcScript's json for this type (null: a server with no scripts, the talk exactly as before them); state (above); lang;
  // hasNote(id) / addNote(id), addTip(t) / removeTip(t): the player's map notes and local tips (kept by ui/talk.js)
  constructor(def, ctx = {}) {
    this.def = def;
    this.ctx = ctx;
    this.hurt = ctx.hurt || (() => false);
    this.script = ctx.script || null;
    this.state = ctx.state || NO_STATE;
    this.nodes = def.nodes;
    this.kids = this.nodes.map(() => []);
    this.roots = {};
    this.nodes.forEach((n, i) => { if (n.parent === 255) this.roots[n.group] ??= i; else this.kids[n.parent].push(i); });
    this.cur = null;
    this.elseOn = false;          // the talk's "else" (+0x2a8): set by a kind-3 node or a script's else_flag
    this.travelPending = false;   // a Travel this talk sent, its reply not here yet
    this.classPending = false;    // a ChangeClass this talk sent, its reply not here yet
    this.runner = this.script ? new ScriptRunner(this._host()) : null;
  }
  get playable() { return this.roots[GROUP.greet] != null; }
  // the scripts landing after the greeting played (an NPC whose tree has no scripted text: no wait; its record carries
  // direct_travel, with no programs): from now on the talk uses them
  useScript(script) {
    if (this.script || !script) return false;
    this.script = script;
    this.runner = new ScriptRunner(this._host());
    return true;
  }
  get direct() {   // a direct-travel NPC (the record's direct_travel: true, or the list of types)
    const d = this.script?.direct_travel;
    return Array.isArray(d) ? d.includes(this.def.actorType) : !!d;
  }

  // the greeting root, played as any node (a scripted greeting runs its program). With no NpcScript a scripted greeting says
  // nothing but is current, so the plain topics still work (the devs' decision for those NPCs: docs section 5)
  greet() {
    const g = this.roots[GROUP.greet];
    if (g == null) return result();
    return this._play(g);
  }

  // a line the player says (a typed word or a suggestion): lower-cased, runs of spaces made one and the ends trimmed (a
  // doubled space would miss a phrase keyword), then the desktop's matching order
  input(line) {
    const l = String(line).toLowerCase().replace(/\s+/g, " ").trim();
    const bye = this.roots[GROUP.farewell];
    if (bye != null && this.nodes[bye].words.some((w) => l.includes(w))) return this._play(bye);
    if (this.cur == null) return result();
    const first = (parent) => this.kids[parent].find((c) => this.nodes[c].words.some((w) => l.includes(w)));
    let hit = first(this.cur);
    const g = this.roots[GROUP.greet];
    if (hit == null && this.nodes[this.cur].flag === 1 && g != null) hit = first(g);
    if (hit == null && this._else() && this.kids[this.cur].length > 1) hit = this.kids[this.cur][1];
    return hit == null ? result() : this._play(hit);
  }
  // step 5's "else": with scripts the talk's own flag (a kind-3 node sets it, any other clears it, a script may set it);
  // without, the current node's kind (as before the scripts)
  _else() { return this.script ? this.elseOn : this.nodes[this.cur]?.kind === KIND.ifElse; }

  // the words offered as buttons: the NPC's suggestions (the server already filled them up to five), then bye
  // phone: true adds the NPC's own quest keyword (a node word of the session language: quest / missão / misión) when the
  // suggestions lack it: a phone has no typed keyword (the keyboard), the desktop types it
  buttons({ phone = false } = {}) {
    const sug = this.def.suggestions || [];
    const q = phone ? this.questWord() : null;
    // a suggestion that already speaks of quests ("Any quest I could do?", "Alguma missão ...") is the quest button
    const set = this._questSet();
    const has = sug.some((x) => String(x).toLowerCase().split(/[^\p{L}]+/u).some((w) => set.includes(w)));
    const z = BYE_WORD[String(this.ctx.lang || "en").slice(0, 2).toLowerCase()];
    const bye = z && this.nodes.some((n) => (n.words || []).includes(z)) ? z : "bye";
    return [...new Set([...sug, ...(q && !has ? [q] : []), bye])];
  }
  _questSet() { return QUEST_WORDS[String(this.ctx.lang || "en").slice(0, 2).toLowerCase()] || QUEST_WORDS.en; }
  // the NPC's own word for its quests, in the talk's language (null: the tree has none)
  questWord() {
    const set = this._questSet();
    for (const n of this.nodes) for (const w of n.words || []) if (set.includes(String(w).toLowerCase())) return w;
    return null;
  }

  _lines(i) { return i == null ? [] : linesOf(this.nodes[i]?.text); }
  _say(out, text) { for (const t of linesOf(text)) if (t.trim()) out.lines.push(t); }

  _play(i) {
    const n = this.nodes[i];
    const out = result();
    if (this.cur === i) return out;                       // the same node twice in a row does nothing
    this.elseOn = n.kind === KIND.ifElse;
    switch (n.kind) {
      case KIND.script: {
        // no NpcScript for this type (the server's own NPCs): no line here; as the desktop, the node's label goes to the
        // server ("topic": the NPC's id and the label on the NPC speak type), which answers with the NPC's speech, and
        // the node becomes current (its own children, a yes and a no, answer next)
        if (!this.runner) { out.send.push({ req: "topic", label: n.label }); this.cur = i; return out; }
        const prog = this.script.nodes?.[String(i)];
        if (!prog) { out.log.push(`script: no program for node ${i}`); return out; }
        this.runner.count = 0;
        this.runner.run(prog.steps, i, out);
        if (out.ended) this.cur = null;
        return out;
      }
      case KIND.stop: this._say(out, n.text); out.send.push("stop"); out.ended = true; this.cur = null; return out;
      case KIND.reset: this._say(out, n.text); this.cur = this.roots[GROUP.greet] ?? null; return out;
      case KIND.heal: {                                   // below half health: the first line and a heal; else the second; then the talk ends
        const lines = this._lines(i).filter((t) => t.trim());
        if (this.hurt()) { if (lines[0]) out.lines.push(lines[0]); out.send.push("heal"); }
        else if (lines[1]) out.lines.push(lines[1]);
        out.send.push("stop"); out.ended = true; this.cur = null; return out;
      }
      case KIND.travel:
        if (!this.script) { out.send.push("travel"); this.cur = i; return out; }   // (a server with no scripts: as before)
        this._travel(i, out, { now: false });
        return out;
      // the "yes" under the class offer: ChangeClass for this trainer's class (the request names none: the server teaches the
      // NPC's own); nothing is said until the reply (classReply)
      case KIND.changeClass: this.cur = i; out.send.push("changeClass"); this.classPending = true; return out;
      case KIND.fallback: this._say(out, n.text); return out;   // says; the current node does not change
      case KIND.trade: this._say(out, n.text); out.trade = true; this.cur = i; return out;   // the shop window opens (ui/shop.js)
      default: this._say(out, n.text); this.cur = i; return out;   // none, if/else, class window
    }
  }

  // a travel of node i (the desktop's TryTravel): the node becomes current. A direct-travel NPC: line 0 at once, then 0.75 s
  // later the talk ends, Travel then Stop (later: {travel, end}). Any other: Travel now, the reply says the line (travelReply).
  // now: the script's `request Travel` (Travel at once, the reply as a kind-7 node's)
  _travel(i, out, { now }) {
    this.cur = i;
    if (this.direct && !now) {
      const l0 = this._lines(i)[0];
      if (l0?.trim()) out.lines.push(l0);
      out.later.push({ ms: LATER_MS, end: true, travel: true });
      return;
    }
    out.send.push("travel");
    this.travelPending = true;
  }
  // the server's Travel reply (ROIFGV): no current node -> nothing; ok -> line 0; CantPay -> line 1; CantTravel -> line 2;
  // another error -> no line; an error on a Travel this talk did not send -> line 2; then the talk ends (StopTalk(0))
  travelReply(error) {
    const out = result();
    const pending = this.travelPending;
    this.travelPending = false;
    if (this.cur == null || !this.script) return out;
    const l = this._lines(this.cur);
    const k = error === TRAVEL_ERR.ok ? 0 : !pending ? 2 : error === TRAVEL_ERR.cantPay ? 1 : error === TRAVEL_ERR.cantTravel ? 2 : null;
    if (k != null) { if (k < l.length && l[k].trim()) out.lines.push(l[k]); else if (k >= l.length) out.log.push(`travel: node ${this.cur} has no line ${k}`); }
    out.ended = true;
    this.cur = null;
    return out;
  }

  // the server's ChangeClass reply: no current node -> nothing. ok -> the current node's text (the kind-10 "yes" line) and
  // changed: true (ui/talk.js shows the class message); a refusal -> one line of the refusal root (24): CantPay line 1,
  // AlreadyPromoted line 2, any other error (or a reply to a ChangeClass this talk did not send) line 0, each shifted for
  // the trainers of CLASS_FAIL_SHIFT. The talk then ends. A refusal with no root 24 or no such line says nothing and the talk
  // goes on (as on the desktop)
  classReply(error) {
    const out = result();
    const pending = this.classPending;
    this.classPending = false;
    if (this.cur == null) return out;
    if (error === CLASS_ERR.ok) {
      this._say(out, this.nodes[this.cur].text);
      out.changed = true;
    } else {
      const r = this.roots[GROUP.refused];
      const k = (CLASS_FAIL_SHIFT[this.def.actorType] ?? 0) + (!pending ? 0 : error === CLASS_ERR.cantPay ? 1 : error === CLASS_ERR.already ? 2 : 0);
      const l = r == null ? [] : this._lines(r);
      if (k >= l.length) { out.log.push(r == null ? "class: no refusal root" : `class: refusal root has no line ${k}`); return out; }
      if (l[k].trim()) out.lines.push(l[k]);
    }
    out.ended = true;
    this.cur = null;
    return out;
  }

  // the server's answer to a script's HasQuest / HasItems (yes: error 16)
  answer(kind, key, yes) {
    const out = result();
    if (!this.runner) return out;
    this.runner.count = 0;
    if (!this.runner.answer(kind, key, yes, (i) => this.script.nodes?.[String(i)], out)) out.log.push(`script: an answer nobody asked (${kind} ${key})`);
    if (out.ended) this.cur = null;
    return out;
  }

  // the trade roots (docs section 8; the page has no NPC trade window yet, so ui/talk.js has nobody calling these): 17 after an
  // accepted trade, 22 the offer button with no offer chosen, 24 a refused trade (its line by the error code: line `line`),
  // 21 0.5 s after an item enters or leaves the window when the NPC has an offer (later). Never 15 (Random) or 25 (ItemFail).
  tradeRoot(event, { line = 0 } = {}) {
    const out = result();
    const say = (g, k) => {
      const r = this.roots[g];
      if (r == null) return;
      const l = this._lines(r);
      if (k == null) this._say(out, this.nodes[r].text); else if (l[k]?.trim()) out.lines.push(l[k]);
    };
    if (event === "accepted") say(GROUP.tradeSuccess);
    else if (event === "noOffer") say(GROUP.tradeSelect);
    else if (event === "refused") say(GROUP.refused, line);
    else if (event === "itemsChanged") { if (this.roots[GROUP.tradeOffer] != null) out.later.push({ ms: TRADE_OFFER_MS, root: GROUP.tradeOffer }); }
    else out.log.push(`trade: no root for ${event}`);
    return out;
  }
  // a root's whole text (a delayed root of tradeRoot)
  rootSay(g) { const out = result(); const r = this.roots[g]; if (r != null) this._say(out, this.nodes[r].text); return out; }

  // what the scripts call (ui/npcscript.js's host)
  _host() {
    const d = this, c = this.ctx, lang = c.lang || "en";
    const pick = (v) => (v && typeof v === "object" ? v[lang] ?? v.en ?? Object.values(v)[0] : v);
    return {
      get cur() { return d.cur; },
      setCur: (i) => { d.cur = i ?? null; },
      root: (g) => d.roots[g] ?? null,
      lines: (i) => d._lines(i),
      rootLines: (g) => (d.roots[g] == null ? [] : d._lines(d.roots[g])),
      ui: (name) => pick(d.script.ui?.[name]) ?? null,   // (a text the record lacks: nothing shown, never its key)
      note: (id) => {
        const n = d.script.notes?.[String(id)];
        return n ? { title: pick(n.title), pos: n.pos, symbol: n.symbol, chunk: n.chunk } : null;
      },
      hasNote: (id) => !!c.hasNote?.(id),
      addNote: (id) => c.addNote?.(id),
      addTip: (t) => c.addTip?.(t),
      removeTip: (t) => c.removeTip?.(t),
      setElse: (on) => { d.elseOn = on; },
      travel: (i, out, o) => d._travel(i, out, o),
      state: this.state,
    };
  }
}
