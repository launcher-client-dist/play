// The Mount panel, as the desktop's: the mounts the player owns (the server's MountRoster), one picked at a time, its
// health, its stat rows and description (MountText), and one button: Ride ("ride <id>"), Dismount ("dismount") or, at 0
// health, Heal ("heal <id>") with what the heal takes over it (MountInfo's item, count and name). It opens from the top
// bar's horseshoe button; the ride key (Ctrl+R, the desktop's default) gets on or off the selected mount ("toggle"),
// never while typing. Shown only on a connection whose server sent a MountRoster (a server without mounts shows nothing
// new). The server stays the authority: every press is a request (one per 1.05 s, as the desktop's), and what is drawn
// is what its last MountRoster says.
import { rideRequest, dismountRequest, healRequest, toggleRequest } from "../net/mountrecs.js";
import { mountDef } from "../world/mountpose.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { closeX } from "./closex.js";
import { wordsFor } from "./words.js";

export const REQUEST_MS = 1050;
// the desktop's words (English and Portuguese); Spanish and Chinese the page's own
export const WORDS = {
  en: { title: "Mounts", none: "You have no mount.", riding: "Riding", foot: "On foot", selected: "Selected", exhausted: "Exhausted",
    ride: "Ride", dismount: "Dismount", heal: "Heal", hp: "Health", healNote: "needed to heal", idle: "Not ridden" },
  pt: { title: "Montarias", none: "Você não tem montaria.", riding: "Montado", foot: "A pé", selected: "Selecionada", exhausted: "Exausta",
    ride: "Montar", dismount: "Desmontar", heal: "Curar", hp: "Vida", healNote: "para curar", idle: "Não montada" },
  es: { title: "Monturas", none: "No tienes montura.", riding: "Montado", foot: "A pie", selected: "Seleccionada", exhausted: "Agotada",
    ride: "Montar", dismount: "Desmontar", heal: "Curar", hp: "Vida", healNote: "para curar", idle: "Sin montar" },
  zh: { title: "坐骑", none: "你没有坐骑。", riding: "骑乘中", foot: "步行", selected: "已选择", exhausted: "精疲力竭",
    ride: "骑乘", dismount: "下坐骑", heal: "治疗", hp: "生命", healNote: "用于治疗", idle: "未骑乘" },
};
const LANG_INDEX = { en: 0, pt: 1 };   // (the server's texts come in English and Portuguese)

// a mount's name in the page's language (the desktop's definitions), else "Mount <id>"
export const mountName = (id, lang) => { const d = mountDef(id); return d ? d.names[lang === "pt" ? 1 : 0] : `#${id}`; };
// what the panel's main button does for mount `id` now: {verb, line} (verb ride / dismount / heal)
export function mainAction(roster, id) {
  const m = roster?.mounts.find((x) => x.id === id);
  if (!m) return null;
  if (m.health === 0) return { verb: "heal", rec: healRequest(id) };
  if (roster.riding && roster.selected === id) return { verb: "dismount", rec: dismountRequest() };
  return { verb: "ride", rec: rideRequest(id) };
}
// a mount's state words in the list: Riding / Selected for the selected one, Exhausted at 0 health
export function cardState(roster, m, W) {
  if (m.health === 0) return W.exhausted;
  if (roster.selected === m.id) return roster.riding ? W.riding : W.selected;
  return "";
}

export class MountPanel {
  // root: the world's element; toolbar: where its button goes; world: world/state.js's World (its `mounts`); send(rec):
  // a request out; now(): the clock
  constructor(root, toolbar, world, { send = () => {}, lang = "pt", now = () => performance.now() } = {}) {
    Object.assign(this, { root, world, send, lang, now });
    this.W = wordsFor(WORDS, lang);
    this.li = LANG_INDEX[lang] ?? 0;
    this.pick = 0;            // the mount shown in the detail (0: the selected one)
    this.last = -Infinity;    // the last request's time
    this.drawn = null;        // what the panel shows (redrawn when it changes)
    this.sent = [];           // (the tests read the requests sent)
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "mount-button og-btn og-btn-small og-outline";
    this.button.textContent = this.W.title;
    this.button.hidden = true;
    this.button.onclick = () => this.toggle();
    (toolbar || root).append(this.button);
    this.el = document.createElement("div");
    this.el.className = "mount-panel og-panel";
    this.el.hidden = true;
    root.append(this.el);
    addEventListener("keydown", (ev) => {
      if (!this.allowed || !hotkeys().matches(ev, "rideMount")) return;
      ev.preventDefault();   // (Ctrl+R: the game's, never the browser's reload)
      this.request(toggleRequest());
    });
  }
  get roster() { return this.world.mounts.roster; }
  get allowed() { return !!this.roster; }
  get open() { return !this.el.hidden; }
  toggle(on = !this.open) { this.el.hidden = !on || !this.allowed; if (!this.el.hidden) { this.drawn = null; this.draw(); } return !this.el.hidden; }
  // a request, one per REQUEST_MS (a press sooner is dropped, as the desktop's)
  request(rec) {
    const t = this.now();
    if (t - this.last < REQUEST_MS) return false;
    this.last = t;
    this.sent.push(rec);
    this.send(rec);
    return true;
  }
  // each frame: the button shown once the server sent a roster; the panel redrawn when what it shows changed
  tick() {
    const on = this.allowed;
    if (this.button.hidden === on) this.button.hidden = !on;
    if (!on && this.open) this.toggle(false);
    if (this.open) this.draw();
  }
  shownId() {
    const r = this.roster;
    if (!r?.mounts.length) return 0;
    if (r.mounts.some((m) => m.id === this.pick)) return this.pick;
    return r.mounts.some((m) => m.id === r.selected) ? r.selected : r.mounts[0].id;
  }
  draw() {
    const r = this.roster, M = this.world.mounts, id = this.shownId();
    const key = JSON.stringify([r, id, M.info.get(id) || null, M.texts.get(id) || null]);
    if (key === this.drawn) return;
    this.drawn = key;
    const W = this.W, li = this.li;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const head = el("div", "mount-head");
    head.append(el("span", "mount-title", W.title), closeX(() => this.toggle(false), { cls: "mount-close" }));
    if (!r.mounts.length) { this.el.replaceChildren(head, el("div", "mount-none", W.none)); return; }
    const list = el("div", "mount-list og-well");
    for (const m of r.mounts) {
      const card = el("button", `mount-card${m.id === id ? " on" : ""}`);
      card.type = "button";
      card.dataset.mount = m.id;
      card.append(el("span", "mount-name", mountName(m.id, this.lang)), el("span", "mount-state", cardState(r, m, W)));
      card.onclick = () => { this.pick = m.id; this.draw(); };   // (a click only shows it: the button rides it)
      list.append(card);
    }
    const m = r.mounts.find((x) => x.id === id), info = M.info.get(id), text = M.texts.get(id);
    const detail = el("div", "mount-detail");
    const pill = r.selected === id && r.riding ? W.riding : m.health === 0 ? W.exhausted : W.idle;
    detail.append(el("div", "mount-dname", mountName(id, this.lang)), el("div", "mount-pill", pill));
    const hp = el("div", "mount-hp");
    const bar = el("div", "mount-bar og-bar hp");
    bar.style.setProperty("--fill", `${m.maxHealth ? Math.round((100 * m.health) / m.maxHealth) : 0}%`);
    bar.append(el("span", "mount-bar-text", `${m.health}/${m.maxHealth}`));
    hp.append(el("span", "mount-hp-label", W.hp), bar);
    detail.append(hp);
    for (const row of text?.rows || []) {
      const line = el("div", "mount-row");
      line.append(el("span", "mount-row-label", row.label[li] || row.label[0]), el("span", "mount-row-value", row.value[li] || row.value[0]));
      detail.append(line);
    }
    if (text) detail.append(el("div", "mount-desc", text.description[li] || text.description[0]));
    const act = mainAction(r, id);
    if (act.verb === "heal" && info?.healItem) detail.append(el("div", "mount-cost", `${info.healCount}x ${info.healName} ${W.healNote}`));
    const go = el("button", `mount-go og-btn og-outline mount-${act.verb}`, W[act.verb]);
    go.type = "button";
    go.onclick = () => this.request(mainAction(this.roster, id).rec);
    detail.append(go);
    if (act.verb !== "heal") detail.append(el("div", "mount-hint", `[${hotkeys().label("rideMount")}]`));
    const body = el("div", "mount-body");
    body.append(list, detail);
    this.el.replaceChildren(head, body);
  }
}
