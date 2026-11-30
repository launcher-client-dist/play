// The chat's tabs, as the game has them: Local (say, yell, whisper, NPCs, the server's lines), the channels the server
// opens (Global, Trade, Guild) and one private tab per person. A line goes to its tab; a tab that is not showing keeps
// an unread count; the input sends to the active tab's channel. No DOM: the page draws it (ui/chatbox.js), the tests
// read it.
import { SPEAK, parseInput } from "./chat.js";
import { CHANNEL } from "../net/dialogrecs.js";

export const LOCAL = "local", EVENT = "event", NPC = "npc";
const KEEP = 60;   // lines kept per tab

// the server's channel kinds (OpenChannel) and the speak types their lines come as, and back
export const CHANNEL_TABS = {
  [CHANNEL.global]: { id: "global", speak: SPEAK.global },
  [CHANNEL.trade]: { id: "trade", speak: SPEAK.trade },
  [CHANNEL.guild]: { id: "guild", speak: SPEAK.guild },
};
const BY_SPEAK = Object.fromEntries(Object.values(CHANNEL_TABS).map((t) => [t.speak, t.id]));
const BY_ID = Object.fromEntries(Object.values(CHANNEL_TABS).map((t) => [t.id, t]));
export const pmId = (name) => `pm:${String(name).toLowerCase()}`;

export class ChatTabs {
  constructor() {
    // the desktop's own: Default (here Local: the speech of players and NPCs) and Event (the server's messages and the battle
    // lines), then the channels the server opens and a tab per private conversation
    this.tabs = [{ id: LOCAL, kind: "local", label: null }, { id: EVENT, kind: "event", label: null }];   // label null: the page's word for it
    this.active = LOCAL;
    this.lines = new Map([[LOCAL, []], [EVENT, []]]);
    this.unread = new Map([[LOCAL, 0], [EVENT, 0]]);
  }
  has(id) { return this.tabs.some((t) => t.id === id); }
  open(id, kind, label = null) {
    if (!this.has(id)) { this.tabs.push({ id, kind, label }); this.lines.set(id, []); this.unread.set(id, 0); }
    return id;
  }
  openChannel(kind) { const t = CHANNEL_TABS[kind]; return t ? this.open(t.id, "channel") : null; }
  openPrivate(name) { return this.open(pmId(name), "private", name); }
  close(id) {
    if (id === LOCAL || id === EVENT) return;   // (the NPC tab closes, as the desktop's)
    this.tabs = this.tabs.filter((t) => t.id !== id);
    this.lines.delete(id); this.unread.delete(id);
    if (this.active === id) this.active = LOCAL;
  }
  setActive(id) { if (this.has(id)) { this.active = id; this.unread.set(id, 0); } }

  // the tab a chat line belongs in (a channel or private line opens its tab: the server only sends what was opened, and
  // a private line from someone new opens theirs)
  route(line) {
    if (line.kind === "private") return this.openPrivate(line.with || line.from);
    if (line.kind === "event") return EVENT;
    if (line.talk) return this.open(NPC, "npc");   // the desktop's NPC tab: a talk's lines (its tree's and ours); an NPC's speech from the server stays in Local (measured)
    if (line.kind === "channel") return this.open(BY_SPEAK[line.channel] || `ch:${line.channel}`, "channel");
    return LOCAL;
  }
  // a line into its tab; -> the tab's id
  add(line) {
    const id = this.route(line), list = this.lines.get(id);
    list.push(line);
    if (list.length > KEEP) list.shift();
    if (id !== this.active) this.unread.set(id, (this.unread.get(id) || 0) + 1);
    return id;
  }
  totalUnread() { let n = 0; for (const [id, c] of this.unread) if (id !== this.active) n += c; return n; }

  // what the player typed in the tab `id` -> a SpeakRequest's {kind, text, to?}, or null (nothing to send). Local: the
  // page's own prefixes (ui/chat.js parseInput); a channel tab: its channel; a private tab: its person.
  request(typed, id = this.active) {
    const t = typed.trim();
    if (!t) return null;
    const tab = this.tabs.find((x) => x.id === id);
    if (tab?.kind === "channel" && BY_ID[id]) return { kind: BY_ID[id].speak, text: t };
    if (tab?.kind === "private") return { kind: SPEAK.private, to: tab.label, text: t };
    return parseInput(t);
  }
}
