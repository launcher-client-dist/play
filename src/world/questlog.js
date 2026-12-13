// The quest log on the page, no DOM. The texts come only from the server, quest by quest: QuestLog (0x4F16: the held
// quests' rows, once per connection, in the server's order, over a few records of which all but the last say "more": kept
// aside until the last one, then the whole log at once) and QuestTrack (0x4F15: the one quest a web session's own SetQuest
// set). The page never holds the client's quest table: a held quest with no row from the server is not listed by name.
// The order: QuestLog's as received, then the quests set this session (the world's list: EnterGame's, then each SetQuest the
// server answered OK). A quest unset this session (UnsetQuest OK) goes, wherever its row came from.
// Before a whole QuestLog came (a server without it), the quests held from before have no name here: `unlisted()` counts
// the ones the desktop's All Quests would list (held ids of 1000 and up, never the hidden flag), for a line in their place.
// The desktop's tabs (the player's list in its own order; quest 1078, the hidden flag, never listed):
//   0 Chest Quests: 0 < id < 1000, untracked;  1 NPC Quests: id >= 1000, untracked;  2 All Quests: id >= 1000.
// Its fourth tab (Ignored Quests) is the desktop's own ignored list, which the page does not have.
// The server's missions (MissionQuest 0x4F11: ids 2000-9999) are rows of their own, by quest id, apart from the held list
// and QuestLog's rows: op 1 adds one (at the end of the list) or replaces it in place, op 0 takes it out; EnterGame
// empties them. The desktop puts them in its quest table and the player's list, so they follow the same tab rules
// (NPC Quests when untracked, All Quests always), after the held quests.
import "../net/skillrecs.js";
import { missionSymbol } from "../net/missionrec.js";

export const HIDDEN_FLAG = 1078, CHEST_BELOW = 1000;
export const TABS = ["chest", "npc", "all"];

// the ids tab `tab` lists from the held list `held` (in its order) and the rows by id (`rows`: id -> {tracked})
export function tabIds(tab, held, rows) {
  const out = [];
  for (const id of held) {
    if (id === HIDDEN_FLAG || id <= 0) continue;
    const r = rows.get(id);
    if (!r) continue;
    if (tab === "chest" && id < CHEST_BELOW && !r.tracked) out.push(id);
    else if (tab === "npc" && id >= CHEST_BELOW && !r.tracked) out.push(id);
    else if (tab === "all" && id >= CHEST_BELOW) out.push(id);
  }
  return out;
}

export class QuestLog {
  constructor(world) {
    this.world = world;
    this.reset();
    this.listeners = new Set();
    world.on((rec) => { if (this.read(rec)) for (const fn of this.listeners) fn(rec); });
  }
  reset() {
    this.rows = new Map();   // quest id -> {id, title, desc, chunk, pos, symbol, tracked}
    this.order = [];         // QuestLog's ids, as received
    this.parts = [];         // QuestLog's rows waiting for its last record
    this.complete = false;   // a whole QuestLog came
    this.gone = new Set();   // unset this session
    this.missions = new Map();   // mission quest id -> {id, template, title, desc, chunk, pos, symbol, tracked, chain}
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  read(rec) {
    switch (rec.type) {
      case "EnterGame": this.reset(); return true;
      case "QuestLog":
        this.parts.push(...rec.quests);
        if (rec.more) return false;
        for (const q of this.parts) this.rows.set(q.id, { ...this.rows.get(q.id), ...q });
        this.order = this.parts.map((q) => q.id);
        this.parts = []; this.complete = true;
        return true;
      case "QuestTrack":
        if (rec.op === "set") {
          const old = this.rows.get(rec.quest) || {};
          this.rows.set(rec.quest, { ...old, id: rec.quest, title: rec.title || old.title || "", desc: rec.desc || old.desc || "", chunk: rec.chunk,
            pos: Array.isArray(rec.pos) ? rec.pos : null, symbol: rec.symbol, tracked: rec.tracked });
        }
        return true;
      case "NpcDialogReply":   // (a quest set or unset: the held list changed)
        if (rec.error !== 16 || (rec.state !== 8 && rec.state !== 9)) return false;
        if (rec.state === 9) this.gone.add(rec.questId); else this.gone.delete(rec.questId);
        return true;
      case "MissionQuest":
        if (!rec.held) return this.missions.delete(rec.questId);
        this.missions.set(rec.questId, { id: rec.questId, template: rec.template, title: rec.title, desc: rec.desc, chunk: rec.chunk,
          pos: rec.pos, symbol: missionSymbol(rec, (id) => this.rows.get(id)), tracked: rec.tracked, chain: rec.chain });
        return true;
      default: return false;
    }
  }
  // the held quests, in the log's order
  held() {
    const seen = new Set(), out = [];
    for (const id of [...this.order, ...(this.world.quests || [])]) if (!seen.has(id) && !this.gone.has(id) && !this.missions.has(id)) { seen.add(id); out.push(id); }
    return out;
  }
  // the held quests' ids tab `tab` lists, then the missions'
  ids(tab) { return [...tabIds(tab, this.held(), this.rows), ...tabIds(tab, [...this.missions.keys()], this.missions)]; }
  row(id) { return this.missions.get(id) || this.rows.get(id) || null; }
  // before a whole QuestLog: how many held quests All Quests would list that have no row here (0 once it came)
  unlisted() {
    if (this.complete) return 0;
    return this.held().filter((id) => id >= CHEST_BELOW && id !== HIDDEN_FLAG && !this.rows.has(id)).length;
  }
}
