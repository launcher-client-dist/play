// The quest log (the desktop's map window list: its tabs Chest Quests, NPC Quests and All Quests, world/questlog.js's
// rules): the held quests the server gave a row for, in the player's own order; a tap on one shows its text, and a quest
// with a place says it is marked on the map (the map's notes come from the same QuestTrack: ui/talk.js). Its button sits
// beside the professions'. The server's missions (world/questlog.js) are listed after them by the same tab rules.
import { TABS } from "../world/questlog.js";

import { wordsFor } from "./words.js";
import { closeX } from "./closex.js";
export const WORDS = {
  pt: { button: "Missões", title: "Missões", chest: "Baús", npc: "NPCs", all: "Todas", none: "Nenhuma missão aqui.", onMap: "Marcada no mapa", earlier: (n) => n === 1 ? "1 missão anterior" : `${n} missões anteriores` },
  en: { button: "Quests", title: "Quests", chest: "Chests", npc: "NPCs", all: "All", none: "No quests here.", onMap: "Marked on the map", earlier: (n) => n === 1 ? "1 earlier quest" : `${n} earlier quests` },
  es: { button: "Misiones", title: "Misiones", chest: "Cofres", npc: "NPCs", all: "Todas", none: "No hay misiones aquí.", onMap: "Marcada en el mapa", earlier: (n) => n === 1 ? "1 misión anterior" : `${n} misiones anteriores` },
  zh: { button: "任务", title: "任务", chest: "宝箱", npc: "NPC", all: "全部", none: "这里没有任务。", onMap: "已在地图上标记", earlier: (n) => `${n} 个更早的任务` },
};

export class QuestPanel {
  constructor(root, toolbar, log, { lang = "pt" } = {}) {
    Object.assign(this, { root, log });
    this.W = wordsFor(WORDS, lang);
    this.tab = "all";       // (the desktop opens on Chest Quests; All lists every NPC quest, the useful one first here)
    this.picked = null;
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "quests-button og-btn og-btn-small og-outline";
    this.button.textContent = this.W.button;
    this.button.onclick = () => this.toggle();
    (toolbar || root).append(this.button);
    this.el = document.createElement("div");
    this.el.className = "quests-panel og-panel";
    this.el.hidden = true;
    root.append(this.el);
    log.on(() => { this.dirty = true; });
  }
  get open() { return !this.el.hidden; }
  toggle(on = !this.open) { this.el.hidden = !on; this.picked = null; this.dirty = true; this.draw(); }
  tick() { if (this.dirty && this.open) this.draw(); }
  draw() {
    this.dirty = false;
    if (!this.open) return;
    const W = this.W;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const btn = (label, fn, cls = "") => { const b = el("button", `og-btn og-btn-small ${cls}`, label); b.type = "button"; b.onclick = fn; return b; };
    const head = el("div", "quests-head");
    head.append(el("span", "quests-title", W.title), closeX(() => this.toggle(false), { cls: "quests-x" }));
    const tabs = el("div", "quests-tabs");
    for (const t of [...TABS].reverse()) {
      const b = btn(W[t], () => { this.tab = t; this.picked = null; this.draw(); }, `quests-tab${t === this.tab ? " og-btn-gold" : ""}`);
      b.dataset.tab = t;
      tabs.append(b);
    }
    const list = el("div", "quests-list");
    const ids = this.log.ids(this.tab);
    // (a server without the quest log's record: the quests held from before have no name on the page, only their count)
    const earlier = this.tab === "all" ? this.log.unlisted() : 0;
    if (!ids.length && !earlier) list.append(el("div", "quests-none", W.none));
    for (const id of ids) {
      const q = this.log.row(id);
      const row = el("div", `quests-row${id === this.picked ? " on" : ""}`);
      row.dataset.quest = id;
      const name = el("button", "quests-name", q.title); name.type = "button";
      name.onclick = () => { this.picked = this.picked === id ? null : id; this.draw(); };
      row.append(name);
      if (id === this.picked) {
        if (q.desc) row.append(el("p", "quests-desc", q.desc));
        if (q.pos) row.append(el("div", "quests-map", W.onMap));
      }
      list.append(row);
    }
    if (earlier) list.append(el("div", "quests-earlier", W.earlier(earlier)));
    this.el.replaceChildren(head, tabs, list);
  }
}
