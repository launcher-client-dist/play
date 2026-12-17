// Talking to an NPC, as the desktop client starts it: a click greets (the server's Start, then the keyword "hi" said
// aloud, which is how a dialog opens), the keywords the NPC has are buttons (each says its word aloud), "bye" ends it
// (Stop, and the word). The server answers a Start with nothing; the NPC's own lines come as its speech (a CreatureSpeak
// from its id), which the chat and the bubbles already show. A stock NPC's dialog tree lives inside the desktop client
// (encrypted), so its keyword buttons exist only for NPCs the server sent an NpcDef for (ours); every other NPC gets
// the two words every dialog has, hi and bye.
// The scripts (kind-9 nodes: quests, map notes, travel; ui/npcscript.js) come in the NpcScript the server sends right after
// the NpcDef. Every topic stays on the page: only the dialog's own requests reach the server (Start, Stop, Heal, Travel,
// HasQuest, HasItems, SetQuest, UnsetQuest, ChangeClass), as on the desktop, and a script node's label for an NPC with no
// NpcScript (the server's own NPCs: it answers with their speech).
import { npcDialogRequest, npcQuestRequest, npcHasItemsRequest, npcTopicRequest, NPC_STATE } from "../net/dialogrecs.js";
import { speakRequest } from "../net/records.js";
import { StockDialog, KIND } from "./stockdialog.js";
import { ERR_OK, itemsKey } from "./npcscript.js";
import { npcShopOf, START_LINK_MS } from "../world/shop.js";
import { talkable } from "../world/state.js";

export const GREETING = "hi", FAREWELL = "bye", TRADE = "trade";
// a trade word: with no tree (the live server sends a stock NPC's tree to the page only from its NPC-dialogs branch) the
// word opens a trader's shop, as its trade node does on the desktop
export const TRADE_WORD = /\b(trade|negociar|comerciar|comprar|vender|troca)\b|交易/i;
export const TALK_RANGE = 5;          // cells: farther than this from the NPC the talk ends (the desktop's: on at 5.0, over at 5.5)
export const TALK_IDLE_MS = 30000;    // nothing said for this long ends the talk (the desktop's: about half a minute)
export const SCRIPT_WAIT_MS = 2000;   // how long a greeting waits for the NpcScript of an NPC whose tree has scripted text
// a tree with no scripted text but a travel node: its NpcScript (direct_travel) comes in the same burst, right after the
// NpcDef, as its own record: the greeting waits this long for it (a kind-7 greeting travels at once), then plays without
export const TRAVEL_WAIT_MS = 300;
// EnterGame's classType (0 Squire, 1 Knight, 2 Mage, 3 Rogue: the server's CLASS_NAMES) -> the scripts' class ids (the
// desktop's actorClass: 1 Squire, 10 Mage, 11 Knight, 12 Rogue)
export const CLASS_ID = { 0: 1, 1: 11, 2: 10, 3: 12 };
// a class's name in the class message (the desktop writes the class's own English name in every language)
export const CLASS_NAME = { 0: "Squire", 1: "Knight", 2: "Mage", 3: "Rogue" };
// the desktop's central message after a class change (its EnumTranslations MessageClassChange), by the trees' language
export const CLASS_CHANGED_TEXT = {
  en: "You are now a {0}.\nIf this is your first character, you will gain a free Stat and Trait reset.",
  "pt-BR": "Você agora é um {0}.\nSe este é seu primeiro personagem, você receberá um reset gratuito de atributos e habilidades.",
  es: "Ahora eres un {0}.\nSi es tu primer personaje, recibirás un reinicio gratuito de Atributos y Talentos.",
  zh: "你现在是一名{0}。\n如果这是你的第一个角色，你将获得一次免费的属性和天赋重置。",
};
export const classChangedText = (lang, classType) =>
  (CLASS_CHANGED_TEXT[lang] ?? CLASS_CHANGED_TEXT[String(lang).slice(0, 2) === "pt" ? "pt-BR" : "en"]).replace("{0}", CLASS_NAME[classType] ?? String(classType));

// a tree the server sent with scripted text (kind-9 nodes with a text): a server with the scripts sends its NpcScript too
export const wantsScript = (def) => def.nodes.some((n) => n.kind === KIND.script && String(n.text || "").trim());
// a tree with a travel node: whether it travels direct is in the NpcScript (direct_travel)
export const hasTravel = (def) => def.nodes.some((n) => n.kind === KIND.travel);

// the player's map notes and local tips, per character, in the page's own storage (the desktop keeps them in its own
// per-player file): {notes: {id: {title, pos, symbol}}, tips: [t...]}
export class NpcMemory {
  constructor(storage, name) {
    this.storage = storage; this.key = `og.npc.${name || "?"}`;
    let v = null;
    try { v = JSON.parse(storage?.getItem(this.key) || "null"); } catch { v = null; }
    this.notes = new Map(Object.entries(v?.notes || {}));
    this.tips = new Set(Array.isArray(v?.tips) ? v.tips : []);
  }
  save() {
    try { this.storage?.setItem(this.key, JSON.stringify({ notes: Object.fromEntries(this.notes), tips: [...this.tips] })); } catch { /* full or blocked */ }
  }
  hasNote(id) { return this.notes.has(String(id)); }
  addNote(id, n) { this.notes.set(String(id), n); this.save(); }
  removeNote(id) { if (this.notes.delete(String(id))) this.save(); }
  addTip(t) { this.tips.add(t); this.save(); }
  removeTip(t) { this.tips.delete(t); this.save(); }
}

const defaultStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const defaultTimers = { set: (f, ms) => setTimeout(f, ms), clear: (h) => clearTimeout(h) };

export class NpcTalk {
  // send(records[]): the session's connection; world: the World (state.js). onLine(npcId, text): an NPC line from a stock tree
  // (the server sends none: the page plays the tree it was given, ui/stockdialog.js); hurt(): below half health (the heal node).
  // The scripts' outputs: onNote(note) a map note added, onCentral(text) a central message, onLower(text) the lower one,
  // log(text) what the page could not do. lang: the trees' language; storage: localStorage-like; timers: {set, clear}
  // onTrade(npcId): a trade node reached (the shop window opens: ui/shop.js); trader(actorType): the NPC has a shop (its
  // "trade" button with no tree)
  constructor(send, world, { range = TALK_RANGE, onLine = () => {}, hurt = () => false, onNote = () => {}, onCentral = () => {},
    onLower = () => {}, log = (t) => console.info(t), lang = "en", storage = defaultStorage(), timers = defaultTimers,
    scriptWait = SCRIPT_WAIT_MS, travelWait = TRAVEL_WAIT_MS, onTrade = () => {}, trader = () => false,
    idleMs = TALK_IDLE_MS, clock = () => Date.now() } = {}) {
    this.send = send; this.world = world; this.range = range;
    this.idleMs = idleMs; this.clock = clock; this.lastAt = 0;   // (when something was last said in the talk)
    this.onTrade = onTrade; this.trader = trader; this.travelWait = travelWait;
    this.onLine = onLine; this.hurt = hurt; this.onNote = onNote; this.onCentral = onCentral; this.onLower = onLower;
    this.log = log; this.lang = lang; this.storage = storage; this.timers = timers; this.scriptWait = scriptWait;
    this.npcId = null;
    this.tx = 0;
    this.dialog = null;   // the stock tree being played, once the NpcDef is here
    this.seq = 0;         // the talk's number: a delayed step of an older talk does nothing
    this.later = new Set();
    this.hold = null;     // the greeting waiting for the NpcScript
    this.words = [];      // keywords tapped during that wait: played from the tree once it opens
    this.memory = null;
    world.on?.((rec) => {
      if (rec.type === "NpcScript") this.scriptArrived(rec.actorType);
      else if (rec.type === "NpcDialogReply") this.reply(rec);
      else if (rec.type === "QuestTrack") this.questTrack(rec);
      else if (rec.type === "NpcShop") this.shopArrived(rec);
      else if (rec.type === "EnterGame") { this._end(); this.memory = null; }
    });
  }
  get stock() { return this.dialog != null; }
  get active() { return this.npcId != null; }
  _tx() { return ++this.tx; }
  mem() {
    const name = this.world.me?.name;
    if (!this.memory || this.memory.name !== name) { this.memory = new NpcMemory(this.storage, name); this.memory.name = name; }
    return this.memory;
  }
  // the map notes this character has (for the page's map)
  notes() { return [...this.mem().notes.entries()].map(([id, n]) => ({ id, ...n })); }

  // greet the NPC `id`: Start (a talk with another ends first), then the greeting word
  start(id) {
    if (!talkable(id)) return false;   // (a player in an NPC's body, a monster: no talk, nothing sent)
    if (this.npcId === id) return false;
    if (this.npcId != null) this.stop(false);
    this._end();
    this.npcId = id;
    this.lastAt = this.clock();
    this.lastNpc = id;   // (a QuestTrack may come after the talk ended: a quest set as the NPC leaves)
    this.startedAt = this.clock();   // (an NpcShop soon after is this NPC's: shopArrived)
    this.seq++;
    this.send([npcDialogRequest(NPC_STATE.start, id, this._tx()), speakRequest(1, GREETING)]);
    this.begin();   // (the NpcDef of a type already seen is here; the first one comes with the Start's answer: defArrived)
    return true;
  }
  // the stock tree of the NPC talked to, when the server sent its NpcDef (a def with nodes: ours carry only suggestions)
  _def() {
    const n = this.npcId != null && this.world.creatures.get(this.npcId);
    const def = n && this.world.npcDefs?.get(n.actorType);
    return def?.nodes?.length ? def : null;
  }
  _type() { return this.world.creatures.get(this.npcId)?.actorType; }
  begin() {
    if (this.dialog || this.npcId == null) return false;
    const def = this._def();
    if (!def) return false;
    const type = this._type();
    const scripts = this.world.npcScripts;
    // the scripts come right after the NpcDef: a tree with scripted text waits for them, ~2 s at most, then greets without
    // (logged); a tree with a travel node waits a moment (its direct_travel)
    const wait = scripts?.has(type) ? 0 : wantsScript(def) ? this.scriptWait : hasTravel(def) ? this.travelWait : 0;
    if (wait) {
      if (this.hold?.seq === this.seq) return this.hold.done ? this._open(def, null) : false;   // (still waiting)
      const seq = this.seq;
      this.hold = { seq, h: this.timers.set(() => {
        if (this.seq !== seq || this.dialog) return;
        if (wait === this.scriptWait) this.log(`npc ${type}: no NpcScript ${wait} ms after its NpcDef; the talk plays without its scripts`);
        this.hold = { seq, done: true };
        if (!this._open(def, null)) this._flushWords();   // (no playable tree: the words go out as speech, as without scripts)
      }, wait) };
      return false;
    }
    if (this.hold?.h != null && !this.hold.done) this.timers.clear(this.hold.h);
    return this._open(def, scripts?.get(type) ?? null);
  }
  _open(def, script) {
    const m = this.mem(), w = this.world;
    const d = new StockDialog({ ...def, actorType: def.actorType ?? this._type() }, {
      hurt: this.hurt, script, lang: this.lang,
      state: {
        held: (q) => !!w.quests?.has(q),
        tip: (t) => m.tips.has(t),
        classId: () => CLASS_ID[w.me?.classType] ?? 0,
        level: () => w.me?.level ?? 0,
        premium: () => !!w.me?.premium,
        pvpEnforced: () => !!w.pvpEnforced,
        condition: (c) => c >= 1 && c <= 16 && !!((w.me?.conditions ?? 0) & (1 << (c - 1))),
      },
      hasNote: (id) => m.hasNote(id),
      addNote: () => {},   // (kept with its fields in _do, from out.notes)
      addTip: (t) => m.addTip(t),
      removeTip: (t) => m.removeTip(t),
    });
    if (!d.playable) return false;
    this.dialog = d;
    this._do(d.greet());
    this._flushWords();
    return true;
  }
  // the words tapped while the greeting waited: played from the tree now (or, with no tree, said aloud)
  _flushWords() {
    const ws = this.words; this.words = [];
    for (const w of ws) if (this.npcId != null) this.say(w);
  }
  defArrived() { return this.begin(); }
  // An NpcShop soon after our Start: the server answers a Start with the travelling trader by his goods. A page shown him as
  // his body (a player's type, not his type of ours the record names) links him to that shop by it; a shop of the NPC's own
  // type, a stock trader's prices or a tree of its own always win
  shopArrived(rec) {
    const id = this.npcId;
    if (id == null || this.clock() - (this.startedAt ?? -Infinity) > START_LINK_MS) return;
    const n = this.world.creatures.get(id);
    if (!n || n.actorType === rec.actorType || this.world.npcShops?.has(n.actorType) || this.trader(n.actorType) || this._def()) return;
    (this.world.shopLinks ||= new Map()).set(id, rec.actorType);
  }
  // the NpcScript of the NPC talked to: the greeting that waited for it plays now; a talk already open (its tree had no
  // scripted text, so it did not wait) takes it from the next line on
  scriptArrived(type) {
    if (this.npcId == null || this._type() !== type) return;
    if (!this.dialog) this.begin();
    else this.dialog.useScript(this.world.npcScripts?.get(type));
  }

  // what a node asked for: lines to say, requests to send, notes, messages, steps later, the end of the talk
  _do(r) {
    const id = this.npcId;
    this.lastAt = this.clock();
    for (const t of r.lines) this.onLine(id, t);
    for (const n of r.notes || []) { this.mem().addNote(n.id, { title: n.title, pos: n.pos, symbol: n.symbol }); this.onNote(n); }
    for (const t of r.central || []) if (this._shown(t)) this.onCentral(t);
    for (const t of r.lower || []) if (this._shown(t)) this.onLower(t);
    for (const t of r.log || []) this.log(`npc ${this._type()}: ${t}`);
    if (r.trade) this.onTrade(id);
    for (const w of r.send) this._request(w);
    const seq = this.seq;
    for (const e of r.later || []) {
      const h = this.timers.set(() => { this.later.delete(h); if (this.seq === seq && this.npcId === id) this._late(e); }, e.ms);
      this.later.add(h);
    }
    if (r.ended) { this.send([npcDialogRequest(NPC_STATE.stop, id, this._tx())]); this._end(); }
  }
  // a message with a blank (NPCReward's reward, QuestsRemoved's quest title) is dropped here: those blanks come in the
  // server's QuestTrack (questTrack below), which says them filled
  _shown(t) { return !/\{\d\}/.test(t); }
  // an interface text: the NPC's NpcScript's (the talk's, else any NPC's seen this session), else none
  _ui(name) {
    const pick = (v) => (v && typeof v === "object" ? v[this.lang] ?? v.en : v);
    const mine = this.dialog?.script?.ui?.[name];
    if (mine) return pick(mine);
    for (const sc of this.world.npcScripts?.values() || []) if (sc?.ui?.[name]) return pick(sc.ui[name]);
    return null;
  }
  // the server's QuestTrack (a SetQuest / UnsetQuest of ours came back OK), as the desktop shows it from its quest table:
  // set: the quest's track on the map (kept with the character's notes as "q<id>") and its message (new_track_text) when it
  // is a new track (new_track); NPCReward ({0} the giver, {1} the reward) when there is a reward and the quest was not held before.
  // unset: the track off the map; QuestsRemoved with the (English) title when it was held
  questTrack(rec) {
    if (!rec.op) return;
    const id = `q${rec.quest}`, fill = (t, ...v) => t && v.reduce((a, x, k) => a.replaceAll(`{${k}}`, x), t);
    const before = this.world.heldBefore?.get(rec.quest);
    if (rec.op === "set") {
      if (rec.newTrack && Array.isArray(rec.pos)) {
        const n = { title: rec.title, pos: rec.pos, symbol: rec.symbol };
        this.mem().addNote(id, n); this.onNote({ id, ...n });
        if (rec.newTrackText) this.onCentral(rec.newTrackText);
      }
      const t = rec.reward != null && !before && fill(this._ui("NPCReward"), rec.giver, rec.reward);
      if (t) this.onLower(t);
    } else {
      this.mem().removeNote(id);
      const t = before && rec.title && fill(this._ui("QuestsRemoved"), rec.title);
      if (t) this.onLower(t);
    }
  }
  _request(w) {
    const id = this.npcId;
    if (w === "heal") this.send([npcDialogRequest(NPC_STATE.heal, id, this._tx())]);
    else if (w === "travel") this.send([npcDialogRequest(NPC_STATE.travel, id, this._tx())]);
    else if (w === "changeClass") this.send([npcDialogRequest(NPC_STATE.changeClass, id, this._tx())]);
    else if (w?.req === "hasQuest") this.send([npcQuestRequest(NPC_STATE.hasQuest, id, this._tx(), w.quest)]);
    else if (w?.req === "setQuest") this.send([npcQuestRequest(NPC_STATE.setQuest, id, this._tx(), w.quest)]);
    else if (w?.req === "unsetQuest") this.send([npcQuestRequest(NPC_STATE.unsetQuest, id, this._tx(), w.quest)]);
    else if (w?.req === "hasItems") this.send([npcHasItemsRequest(id, this._tx(), w.items)]);
    else if (w?.req === "topic") this.send([npcTopicRequest(id, w.label)]);
  }
  // a step 0.75 s later (a travel, a quest set before a disappearance, a delayed stop) or a delayed root (the trade offer)
  _late(e) {
    if (e.root != null) { this._do(this.dialog?.rootSay(e.root) ?? { lines: [], send: [] }); return; }
    if (e.setQuest != null && !this.world.quests?.has(e.setQuest)) {
      this._request({ req: "setQuest", quest: e.setQuest });
      const t = this.dialog?.runner?.host.ui("NPCReward");
      if (t && this._shown(t)) this.onLower(t);
    }
    if (e.vanish) this.log(`npc ${this._type()}: vanishes (not drawn on the page)`);
    if (!e.end) return;
    const id = this.npcId, recs = [];
    if (e.travel) recs.push(npcDialogRequest(NPC_STATE.travel, id, this._tx()));
    recs.push(npcDialogRequest(NPC_STATE.stop, id, this._tx()));
    this._end();
    this.send(recs);
  }
  // the server's NpcDialog replies a script waits for (HasQuest, HasItems) and the Travel reply's line
  reply(rec) {
    if (!this.dialog || this.npcId == null) return;
    if (rec.npcId != null && rec.npcId !== this.npcId) return;
    if (rec.state === NPC_STATE.hasQuest) this._do(this.dialog.answer("has_quest", rec.questId, rec.error === ERR_OK));
    else if (rec.state === NPC_STATE.hasItems) this._do(this.dialog.answer("has_items", itemsKey(rec.items || []), rec.error === ERR_OK));
    else if (rec.state === NPC_STATE.travel) this._do(this.dialog.travelReply(rec.error));
    else if (rec.state === NPC_STATE.changeClass) {
      // the trainer's line, then (a new class: the World already holds it) the class message, then the talk ends
      const r = this.dialog.classReply(rec.error);
      if (r.changed) r.central.push(classChangedText(this.lang, rec.classType));
      this._do(r);
    }
  }
  // the shop window's events (ui/shop.js): accepted, refused (line: the NPC's refusal line for the error), noOffer,
  // itemsChanged -> the lines the NPC said for it (none with no tree, or when its tree has no such line)
  trade(event, o) {
    if (!this.dialog) return [];
    const r = this.dialog.tradeRoot(event, o);
    this._do(r);
    return r.lines;
  }

  _end() {
    for (const h of this.later) this.timers.clear(h);
    this.later.clear();
    if (this.hold?.h != null && !this.hold.done) this.timers.clear(this.hold.h);
    this.hold = null; this.words = [];
    this.npcId = null; this.dialog = null;
  }
  // end the talk: Stop (and the farewell word when `say`)
  stop(say = true) {
    if (this.npcId == null) return false;
    const id = this.npcId;
    if (this.dialog && say) {                       // the farewell root's lines, then the end (it sends Stop itself)
      const r = this.dialog.input(FAREWELL);
      this.send([speakRequest(1, FAREWELL)]);
      for (const t of r.lines) this.onLine(id, t);
      this.send([npcDialogRequest(NPC_STATE.stop, id, this._tx())]);
      this._end();
      return true;
    }
    const recs = [npcDialogRequest(NPC_STATE.stop, id, this._tx())];
    if (say) recs.push(speakRequest(1, FAREWELL));
    this._end();
    this.send(recs);
    return true;
  }
  // a topic: with a stock tree it is played here and never reaches the server (as on the desktop); else said aloud
  say(word) {
    if (!this.dialog && this.hold && !this.hold.done && this.npcId != null) { this.words.push(word); return; }   // (the greeting waits for the NpcScript)
    if (this.dialog) { this._do(this.dialog.input(word)); return; }
    this.lastAt = this.clock();
    this.send([speakRequest(1, word)]);
    if (TRADE_WORD.test(word)) this.onTrade(this.npcId);
  }
  // a line typed during a talk: true when the tree took it (the chat then sends nothing)
  hears(text) {
    if (!this.dialog) { if (this.npcId != null && TRADE_WORD.test(text)) this.onTrade(this.npcId); return false; }
    this._do(this.dialog.input(text));
    return true;
  }

  // the talk ends by itself, as the desktop's: when we are farther than its reach from the NPC, when nothing was said
  // for half a minute (not while `busy`: its trade window open), or when the NPC is gone. The NPC says its farewell
  // line (we say nothing), and the suggestion buttons go with the talk.
  tick(me, { busy = false } = {}) {
    if (this.npcId == null) return;
    const n = this.world.creatures.get(this.npcId);
    if (!n) { this.stop(false); return; }
    if (busy) this.lastAt = this.clock();
    const away = !!me && Math.hypot(n.pos.x - me.x, n.pos.z - me.z) > this.range;
    if (away || this.clock() - this.lastAt >= this.idleMs) this.leave();
  }
  // the talk left without a word of ours: the NPC's farewell lines, then Stop
  leave() {
    if (this.npcId == null) return false;
    const id = this.npcId;
    if (this.dialog) for (const t of this.dialog.input(FAREWELL).lines) this.onLine(id, t);
    this.send([npcDialogRequest(NPC_STATE.stop, id, this._tx())]);
    this._end();
    return true;
  }

  // the keyword buttons for the NPC talked to: its own suggestions when the server sent its NpcDef, else hi / bye
  buttons(opts) {
    if (this.npcId == null) return [];
    if (this.dialog) return this.dialog.buttons(opts);
    const n = this.world.creatures.get(this.npcId);
    const def = n && this.world.npcDefs?.get(n.actorType);
    const words = def?.suggestions?.length ? def.suggestions : [GREETING];
    const trade = n && (this.trader(n.actorType) || npcShopOf(this.world, this.npcId)?.goods.length) ? [TRADE] : [];
    return [...new Set([...words, ...trade, FAREWELL])];
  }
}
