// A game session for the page and the e2e alike: the connection, the world model and the walker, joined. No DOM.
import { Connection } from "./net/connection.js";
import { importServerKey } from "./net/crypto.js";
import { decodeServer, enterGameRequest, leaveGameRequest, recordName, speakRequest } from "./net/records.js";
import { helloLines } from "./net/skillrecs.js";
import "./net/cookrecs.js";     // (the Cooking window's records join the table)
import { taskLine } from "./net/taskrec.js";   // (the Task panel's record joins the table; the test switch's task_open)
import { OPEN_LINE as TASK_OPEN } from "./world/tasks.js";
import "./net/dialogrecs.js";   // (the NPC dialog and chat-tab records join the table)
import { SHOP_LINE } from "./net/npcshoprec.js";   // (the server's own NPCs' shops join the table; the line that asks for them)
import { summonHelloLines } from "./net/summonscalerec.js";
import { summonsHello } from "./net/summonrec.js";
import { SPELLS } from "./world/spells.data.js";   // (a summon grown by its owner's Magic: its size record, and the hello that asks for it)
import { pleaHello } from "./net/pleaownedrec.js";   // (the Pleas that are ours while we carry the present: the record, and its hello)
import { carryHello } from "./net/carryrec.js";   // (what players carry in both hands: the record, and the hello that asks for it)
import { giftsHello } from "./net/giftrec.js";   // (a gift box's rewards: the record, and the hello that asks for it)
import { faithHello } from "./net/faithrec.js";   // (the Faith reserve: the record, and the hello that asks for it)
import "./net/itemrecs.js";     // (the items: inventory, containers, outfits)
import "./net/worldbonusrec.js"; // (the world's bonus windows: the XP bonus icon)
import "./net/staffrosterrec.js"; // (the staff roster: the chat's Developer and Game Master marks)
import "./net/deathmarkrec.js";  // (the Morte Certa stacks on a monster: the purple part of its health bars)
import "./net/worldfxrec.js";    // (the world's effects: the event's snow)
import "./net/runesrec.js";      // (an item's second rune)
import { UnstableWatch } from "./net/unstable.js";
import { queueInfo } from "./ui/queue.js";
import { World } from "./world/state.js";
import { Walker } from "./world/walker.js";

// Whether to offer the notice subprotocol: only when the config says the server has it ("noticeSubprotocol": true;
// "notice_subprotocol" read too). Off by default: a server without it would make the browser fail the connection.
export const noticeWanted = (config) => (config.noticeSubprotocol ?? config.notice_subprotocol) === true;

// a refusal notice in words for the page's error line (the page shows its update screen itself for client_outdated)
export function refusalText(n) {
  if (n.reason === "client_outdated") return `client_outdated: this version is older than the server's minimum ${n.min_client || ""}`.trim();
  if (n.reason === "world_closed") return `world_closed: the character's world ${n.world || ""} is closed`.trim();
  return `refused: ${n.reason || "no reason given"}`;
}

// The server's Message ids the session reads itself: 246 ServiceDisabled (the goodbye before a kick, a takeover, a
// refused login, a restart's kick), 11 CantLogout (a LeaveGame refused: in battle, the link stays)
export const MSG_SERVICE_DISABLED = 246, MSG_CANT_LOGOUT = 11;
// Our own channel's speak type (the desktop's hello is said there too) and the word that marks a session as the web page: the
// server then sends stock NPCs' trees (opengea-client docs/NPC-DIALOGS-WEB.md section 4)
export const OWN_CHANNEL = 202, WEB_WORD = "web";
// The line that asks for the server's own creatures (the desktop says it on the same channel right after its hello): the
// server answers with each one's CreatureDef (net/dialogrecs.js) and from then on shows them in their own types
export const CREATURES_LINE = "creatures 1";
// the language code EnterGame tells the server (the NpcDef's language): pt-BR, es, else en
export const gameLang = (l) => { const x = String(l || "").toLowerCase(); return x.startsWith("pt") ? "pt-BR" : x.startsWith("es") ? "es" : "en"; };
// EnterGame's options byte: the desktop's default (bit 0, "look towards the target", on; every other bit off)
export const ENTER_OPTIONS = 0x01;

export class GameSession {
  // web: say `web <lang>` after EnterGame (the page does; a desktop-like test session sets it false); lang: the language code
  // taskHello: a TEST switch (off by default): task_open once after each login's hello, for a task module build that does not
  // push its state yet (a module that does pushes it at login to every web client, after the web mark: the page never asks)
  constructor(config, { log = () => {}, WebSocketImpl, web = true, lang = null, taskHello = false } = {}) {
    this.web = web;
    this.taskHello = taskHello;
    // the Cooking window: on unless the config says "cooking": false (then the hello stays 5 and no cooking record comes)
    this.cooking = config.cooking !== false;
    this.lang = gameLang(lang ?? config.lang);
    this.enterOptions = null;   // the options byte EnterGame carries (the page's Options: world/options.js); null: the desktop's default
    this.config = config;
    this.log = log;
    this.WebSocketImpl = WebSocketImpl;
    this.world = new World();
    this.walker = null;
    this.conn = null;
    this.bad = {};          // record tag -> decode failures
    this.badWhy = {};       // record tag -> "<Record>: <why>" (its first failure)
    this.extra = {};        // record type -> how many came with bytes past the fields read
    this.tags = {};         // record tag -> how many came (read or not)
    this.onUpdate = null;   // (why) -> the page: a record did not decode (the game was updated under the page)
    this.unknown = {};      // record tag -> how many came that the page does not read
    this.ended = null;      // why the session ended
    this.onEnd = null;
    this.notices = [];      // the OG notices that came (only with `noticeSubprotocol` on and agreed)
    this.refused = null;    // a {"og": "refused", ...} notice: why the server refused the login
    this.onNotice = null;   // (notice) -> the page
    this.unstable = new UnstableWatch();   // the "unstable connection" banner's model (net/unstable.js)
    this.queued = null;     // the last queue record before the world (ui/queue.js: the place, the opening), while in line
    this.onQueue = null;    // (info) -> the page: its queue screen
  }

  // the server's address and key from the runtime config; a character {login, password, name, id} (kept in memory
  // only, for a re-login after a cut link: never stored)
  async enter(ch, { timeoutMs = 30000 } = {}) {
    this._ch = ch;
    this._watchEnds();
    this.unstable.reset();   // (a new link: the last one's hold is over, a lost "stable" with it)
    const key = await importServerKey(this.config.rsaModulus, this.config.rsaExponent || "AQAB");
    this.conn = await Connection.open({
      url: this.config.gameUrl, publicKey: key, WebSocketImpl: this.WebSocketImpl, log: this.log,
      onRecord: (tag, body) => this._record(tag, body),
      onClose: (why) => { this.ended = why; if (this.onEnd) this.onEnd(why); },
      notice: noticeWanted(this.config), onNotice: (n) => this._notice(n),
    });
    // (one walker for the session's life: the page's path follower holds it; it sends on whatever link is current)
    if (!this.walker) {
      this.walker = new Walker(this.world, (recs) => this.conn.send(recs));
      this.walker.rtt = () => this.conn?.rtt ?? null;   // (a full step queue waits the round trip's double: world/walker.js)
    }
    this.queued = null;
    this.queueLeft = false;
    const entered = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`no EnterGame reply in ${timeoutMs / 1000} s`)), timeoutMs);
      const off = this.world.on((rec) => {
        if (rec.type === "EnterGame") { clearTimeout(t); off(); this._quitEnter = null; resolve(rec); }
        if (rec.type === "Message" && !this.world.entered) {
          // in line (the server full, or a season not open yet): no deadline while waiting, the server lets us in
          const q = queueInfo(rec);
          if (q) {
            clearTimeout(t);
            if (!this.queued) this.log(`in the login queue at #${q.position}${q.opensAt != null ? ", the world not open yet" : ""}`);
            this.queued = q;
            if (this.onQueue) this.onQueue(q);
            return;
          }
          this.log(`server message ${rec.kind} before entering`);
          this.preEnter = rec;
        }
      });
      // leaving the line (cancelQueue): the entering ends at once, as asked
      this._quitEnter = (e) => { clearTimeout(t); off(); this._quitEnter = null; reject(e); };
      // (a refusal notice comes right before the bare Message 246 and the close: the ending carries its reason)
      this.onEnd = (why) => {
        clearTimeout(t);
        const e = new Error(this.refused ? refusalText(this.refused) : `the connection ended: ${why}`);
        e.notice = this.refused;
        e.serverMessage = this.preEnter || null;   // (the refusal's Message: the page gives it the game's words)
        reject(e);
      };
    });
    // the language rides EnterGame's tail (after build, checksum and options): the page has no desktop build, so those go empty
    // (the accepted server rules' receipt, when there is one, goes after the language: then the language goes for English too)
    // (the options byte is the desktop's default, "look towards the target" on: 0 would turn on "never attack while moving",
    // which the server keeps in the character's save)
    // (every login carries it, as the desktop's: the server keeps it with the character; English without a rules receipt
    // stops after it)
    const options = this.enterOptions ?? ENTER_OPTIONS;
    const tail = this.lang !== "en" || ch.rules ? { build: ch.build ?? "", checksum: ch.checksum ?? "", options, lang: this.lang, rules: ch.rules || null }
      : { build: ch.build ?? "", checksum: ch.checksum ?? "", options };
    this.conn.send([enterGameRequest({ account: ch.login, password: ch.password, name: ch.name, id: ch.id, ...tail })]);
    const rec = await entered;
    this.onEnd = null;
    // once, right after EnterGame: the web mark, the creatures' line, then the professions' hello (net/skillrecs.js: the panel's level, as the
    // desktop says its own on speak 204; the server answers with the professions' list only while they are on)
    // the creatures' line right after the web mark, as the desktop says it right after its hello (each login and reconnect);
    // (nothing about tasks: a server with the task module pushes its state to a web client after its mark, and one without
    // hears no task line at all; the taskHello test switch alone asks with task_open)
    // the shop line after the creatures' one, as the desktop says it after its hello: the travelling trader's goods (NpcShop)
    // the carry hello (net/carryrec.js) with the others, as the desktop says it with its hellos: the server then tells this page
    // who carries what in both hands; the gifts hello (net/giftrec.js) after it: the server then tells this page each gift
    // box's rewards as a record (its chat line stays)
    // the faith hello (net/faithrec.js) after it: the server then tells this page its Faith reserve (the Faith slot's sum)
    // the plea hello (net/pleaownedrec.js) after it: the server then tells this page, while it carries the present, which
    // Christmas Pleas are its own (view/targetmark.js highlightOf)
    // the summon hello (net/summonscalerec.js) last, after the skills hello, and only when this page's spell table has the Skeleton
    // spell: the server then teaches the Skeleton spell and tells this page how big a grown summon is
    if (this.web) this.conn.send([speakRequest(OWN_CHANNEL, `${WEB_WORD} ${this.lang}`), speakRequest(OWN_CHANNEL, CREATURES_LINE), speakRequest(OWN_CHANNEL, SHOP_LINE), ...helloLines(this.cooking), carryHello(), giftsHello(), faithHello(), pleaHello(), ...summonHelloLines(SPELLS), summonsHello(), ...(this.taskHello ? [taskLine(TASK_OPEN)] : [])]);
    this.readyLeave().catch(() => {});   // (the Logout made ahead, for the page going away)
    return rec;
  }

  // A new link's flags, and (once) the watch on the server's goodbye (246) and on a refused LeaveGame (we stay)
  _watchEnds() {
    this.goodbye = this.restarting = false;
    this.leaving = false;
    if (this._watchingEnds) return;
    this._watchingEnds = true;
    this.world.on((r) => {
      if (r.type !== "Message") return;
      if (r.kind === MSG_SERVICE_DISABLED) this.goodbye = true;
      if (r.kind === MSG_CANT_LOGOUT && this.leaving) { this.leaving = false; if (this.onLeaveRefused) this.onLeaveRefused(); }
    });
  }

  // Whether the session's end was a cut link worth a reconnect: a network close (1006, 1001, 1011...), a link found dead,
  // or a 1000 nobody asked for. Not our own leaving (LeaveGame), a refusal, or the server's goodbye (Message 246 before
  // the close: a kick or a takeover, where a reconnect would fight the other login), unless a restart notice said why.
  get retryable() {
    if (!this.conn || this.leaving || this.refused) return false;
    if (this.conn.retry) return true;
    return this.conn.closeCode === 1000 && (!this.goodbye || this.restarting);
  }

  // Back after a cut link: a clean re-login of the same character on a new connection, into this same session (the
  // page's world model, walker and listeners stay; what the world held is cleared and comes again from the server).
  // A browser cannot ask the server for its desktop resume (that needs upgrade headers: the report), so this is the
  // way back: the server takes the character over if it is still in the world. -> the EnterGame record.
  async reenter(opts) {
    if (!this._ch) throw new Error("no character to enter again");
    if (this.conn && !this.conn.closed) this.conn.drop("re-entering");
    this.world.reset();
    if (this.walker) this.walker.reset();
    this.refused = null;
    this.ended = null;
    const rec = await this.enter(this._ch, opts);
    this.reentered = (this.reentered || 0) + 1;
    return rec;
  }

  // An OG notice (net/connection.js: only on a link that agreed to them). "refused": why the login is refused, kept for
  // the ending (`refused`); "restart" and any other: logged and kept (`notices`) for the page.
  _notice(n) {
    this.notices.push(n);
    if (n.og === "refused") this.refused = n;
    if (n.og === "restart") {
      this.restarting = true;
      // (the last one and when it came, the page's clock: a countdown told before the page's timer was there)
      this.lastRestart = { n, at: typeof performance !== "undefined" ? performance.now() : Date.now() };
    }
    this.unstable.notice(n, typeof performance !== "undefined" ? performance.now() : Date.now());
    this.log(`notice: ${JSON.stringify(n)}`);
    if (this.onNotice) this.onNotice(n);
  }

  // The banner's state this frame (the page calls it from its frame): the server's word and the page's own signs (the
  // oldest step waiting for its answer, the socket's unsent bytes). -> {show, safe, source}
  unstableView(now) {
    const w = this.walker, c = this.conn;
    if (!c || c.closed) return this.unstable.view();
    return this.unstable.tick(now, { waiting: w ? w.inFlight.length : 0, lastAnswer: w ? w.lastAnswer : null, buffered: c.buffered, unsentMs: c.unsentMs ? c.unsentMs() : null });
  }

  // One server record. Tolerant where the protocol allows it, loud where it does not:
  // - a tag the page does not read: ignored, one console line per tag;
  // - bytes past the fields the page reads (a newer server's appended field): skipped, one line per record type;
  // - a record that does not read: not applied, named (`badWhy`), and onUpdate() tells the page (its reload banner).
  _record(tag, body) {
    this.tags[tag] = (this.tags[tag] || 0) + 1;
    let rec;
    try { rec = decodeServer(tag, body); }
    catch (e) {
      const name = recordName(tag);
      if (!this.bad[tag]) {
        this.log(`!! record ${name} (tag ${tag}, ${body.length} bytes) did not decode: ${e.message}`);
        this.badWhy[tag] = `${name}: ${e.message}`;
        if (this.onUpdate) this.onUpdate(this.badWhy[tag]);
      }
      this.bad[tag] = (this.bad[tag] || 0) + 1;
      return;
    }
    if (!rec) {
      if (!this.unknown[tag]) this.log(`record tag ${tag} (${body.length} bytes): not read by this page, ignored`);
      this.unknown[tag] = (this.unknown[tag] || 0) + 1;
      return;
    }
    if (rec.extra) {
      if (!this.extra[rec.type]) this.log(`record ${rec.type}: ${rec.extra} bytes past what this page reads (a newer server?), skipped`);
      this.extra[rec.type] = (this.extra[rec.type] || 0) + 1;
    }
    this.world.apply(rec);
  }

  // Out of the login queue (its Cancel): LeaveGame, as the stock client's, and the link closed once it went (the server
  // drops the waiter and closes too; closing does the same on its side). The entering ends with `queueLeft` set: the
  // page goes back to its character list and a later Play opens a new link. False when not in line.
  cancelQueue() {
    if (!this.queued || this.world.entered || this.queueLeft) return false;
    this.queueLeft = true;
    this.leaving = true;
    const c = this.conn;
    if (c && !c.closed) {
      c.send([leaveGameRequest()]);
      c.tx.then(() => c.close(), () => c.close());
    }
    if (this._quitEnter) this._quitEnter(Object.assign(new Error("left the login queue"), { queueLeft: true }));
    return true;
  }

  // LeaveGame: the server saves the character and closes the link (an end, not a drop: no reconnect). In battle it
  // answers CantLogout and the link stays (`leaving` false again, onLeaveRefused).
  leave() {
    this.leaving = true;
    if (this.conn && !this.conn.closed) this.conn.send([leaveGameRequest()]);
  }
  // The same as the page goes away: no time to wait for the cipher there, so the Logout made ahead goes at once
  // (without one yet, the ordinary way, which may not leave in time).
  leaveNow() {
    const c = this.conn;
    if (!c || c.closed) return false;
    if (!this._leaveFrame || this._leaveKey !== c.key) { this.leave(); return false; }
    this.leaving = true;
    return c.sendReady(this._leaveFrame);
  }
  // The Logout frame made ahead for leaveNow (the same bytes whenever it is sent on this link)
  async readyLeave() {
    const c = this.conn;
    if (c && !c.closed && c.key) { this._leaveFrame = await c.ready([leaveGameRequest()]); this._leaveKey = c.key; }
  }
  close() { if (this.conn) this.conn.close(); }
}
