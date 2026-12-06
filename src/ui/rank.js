// The ranking: the desktop's Leaderboard window (the top bar's trophy, hotkey H). Its title, its five tabs (All Classes and
// PvP Frags over Knights, Mages and Rogues, the class tabs with their class symbols; the tab shown can't be pressed), the
// top 30 as rows (the class symbol, "1. Name - Level: 50", the class, experience, world and frags under it, the online
// dot and the sex symbol at the right) and "Last updated" under the list. It opens on All Classes and asks the login
// service again at every open and every tab (net/rankrecs.js: what is asked and how a row reads). The player's own row looks
// like the others, as on the desktop (it carries the class "own" only for the checks). A phone shows it as a sheet like the other windows.
import { rankTab, highscoresPath, readHighscores, classIcon, sexIcon, rowTitle, rowDetails, updatedText } from "../net/rankrecs.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { wordsFor } from "./words.js";
import { RANK } from "../world/rank.data.js";

// the desktop's own texts (src/world/rank.data.js, from its EnumTranslations) and the close button's name
const CLOSE = { en: "Close", pt: "Fechar", es: "Cerrar" };
export const WORDS = Object.fromEntries(["en", "pt", "es"].map((l) => [l, { ...RANK.words[l], close: CLOSE[l] }]));
// the tabs' two rows, as the desktop lays them out
const TAB_ROWS = [["all", "frags"], ["knights", "mages", "rogues"]];

export class RankPanel {
  // root: the world's element; toolbar: where its button goes; api: a LoginApi (null: no login service: the button stays,
  // the list stays empty); me: the player's character name; world: its world's name (the desktop sends it; the server
  // does not filter by it)
  constructor(root, toolbar, { api = null, me = "", world = "", lang = "pt" } = {}) {
    Object.assign(this, { root, api, me, world, lang });
    this.W = wordsFor(WORDS, lang);
    this.tab = "all";
    this.list = null;   // {stamp, entries} of the tab shown (null: none yet)
    this.asked = 0;     // (the last request's number: an answer to an older one is dropped)
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "rank-button og-btn og-btn-small og-outline";
    this.button.textContent = this.W.UILeaderboard;
    this.button.onclick = () => this.toggle();
    (toolbar || root).append(this.button);
    this.el = document.createElement("div");
    this.el.className = "rank-panel og-panel";
    this.el.hidden = true;
    root.append(this.el);
    // (the key's own rules: none while typing in a field, none while Rebind waits for a key: world/hotkeys.js)
    addEventListener("keydown", (ev) => {
      if (hotkeys().matches(ev, "openRank")) { this.toggle(); ev.preventDefault(); }
    });
  }
  get open() { return !this.el.hidden; }
  // open: on All Classes, asked again (the desktop's Setup); closed: as it was
  toggle(on = !this.open) {
    this.el.hidden = !on;
    if (on) this.pick("all");
    return on;
  }
  // a tab: shown at once (the list it had stays until the answer), then asked
  pick(id) {
    this.tab = rankTab(id).id;
    this.draw();
    return this.fetch();
  }
  async fetch() {
    if (!this.api) return null;
    const n = ++this.asked, tab = this.tab;
    try {
      const got = readHighscores(await this.api.highscores(highscoresPath(tab, this.world)));
      if (n !== this.asked || !got) return null;
      this.list = got;
      this.draw();
      return got;
    } catch (e) {   // (a 429 or no answer: the list shown stays, as the desktop's)
      console.warn("ranking:", e.message);
      return null;
    }
  }
  // one of the desktop's symbols (rank.data.js: the class's, the sex's) as an element; none in the data: null
  icon(group, i) { return rankIcon(RANK[group]?.[i]); }
  draw() {
    if (!this.open) return;
    const W = this.W;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const head = el("div", "rank-head");
    const x = el("button", "og-btn og-btn-small rank-close", "×");
    x.type = "button"; x.setAttribute("aria-label", W.close); x.onclick = () => this.toggle(false);
    head.append(el("span", "rank-title", W.UILeaderboard), x);
    const tabs = el("div", "rank-tabs");
    for (const row of TAB_ROWS) {
      const line = el("div", "rank-tabrow");
      for (const id of row) {
        const t = rankTab(id), on = id === this.tab;
        const b = el("button", `og-btn og-btn-small rank-tab${on ? " og-btn-gold" : ""}`);
        b.type = "button"; b.dataset.tab = id; b.disabled = on; b.setAttribute("aria-pressed", String(on));
        b.append(el("span", "rank-tab-word", W[t.word]));
        const ic = t.icon != null ? this.icon("class", t.icon) : null;
        if (ic) { ic.classList.add("rank-tab-icon"); b.append(ic); }
        b.onclick = () => this.pick(id);
        line.append(b);
      }
      tabs.append(line);
    }
    const list = el("div", "rank-list");
    const entries = this.list?.entries || [];
    entries.forEach((e, i) => {
      const own = !!this.me && e.name === this.me;
      const row = el("div", `rank-row${own ? " own" : ""}`);
      row.dataset.name = e.name;
      const sym = this.icon("class", classIcon(e.cls)) || el("span", "rank-sym-none");
      sym.classList.add("rank-sym");
      const text = el("div", "rank-text");
      text.append(el("div", "rank-name", rowTitle(i + 1, e, W)), el("div", "rank-details", rowDetails(e, W)));
      const marks = el("div", "rank-marks");
      if (e.online != null) {
        const dot = el("span", `rank-dot${e.online ? " on" : ""}`);
        dot.dataset.online = String(e.online);
        marks.append(dot);
      }
      const sex = this.icon("sex", sexIcon(e.female));
      if (sex) { sex.classList.add("rank-sex"); marks.append(sex); }
      row.append(sym, text, marks);
      list.append(row);
    });
    const foot = el("div", "rank-updated", this.list?.stamp ? updatedText(this.list.stamp, W, this.lang) : "");
    this.el.replaceChildren(head, tabs, list, foot);
  }
}

// a rect of the symbols' atlas as a span at whole screen pixels per sprite pixel (style.css's --icon-k; the page's icon look)
export function rankIcon(r) {
  if (!Array.isArray(r) || r.length !== 4 || typeof document === "undefined") return null;
  const el = document.createElement("span");
  el.className = "og-icon og-icon-sprite";
  for (const [k, v] of [["--iw", r[2]], ["--ih", r[3]], ["--ix", r[0]], ["--iy", r[1]], ["--aw", RANK.size[0]], ["--ah", RANK.size[1]]]) el.style.setProperty?.(k, v);
  el.style.backgroundImage = `url("${RANK.atlas}")`;
  return el;
}
