// The Professions window (the desktop's, Ctrl+G or its button): the professions the server lists (the ones not in the game
// yet shown greyed with its "soon" word), a profession's page (rank, level, the progress bar, what it does, the milestones
// and their rewards, the page's boxes), its Rewards list and its Statistics, all in the server's words in the session's
// language (`book N` and `stats N` on speak 204, as the desktop). Also the action bar of a search (ActionStart: the bar and
// its label; ActionEnd ends it) and the professions' lines (SkillText 1) in the chat. The button shows only once the
// server sent its list (after the page's hello; never while the professions are off).
// Icons: an item's picture where the server names an item; a sprite name is the game's own interface sprite, drawn from
// the assets' icon atlas (icons.png); one the atlas lacks shows the profession's first letter.
import { skillBook, skillStats, FLAG, COLORS, NO_CARD } from "../net/skillrecs.js";

import { wordsFor } from "./words.js";
import { closeX } from "./closex.js";
// the game's rich text in the server's words (TextMeshPro tags): `<#RRGGBB>` / `<color=#RRGGBB>` ... `</color>`, `<b>`,
// `<i>`; any other tag dropped, the text kept. -> the nodes to append (never HTML: the text goes in as text)
export function richNodes(text) {
  const out = [], stack = [];
  const style = () => {
    const st = {};
    for (const t of stack) { if (t.color) st.color = t.color; if (t.b) st.b = true; if (t.i) st.i = true; }
    return st;
  };
  const push = (t) => {
    if (!t) return;
    const st = style();
    if (!st.color && !st.b && !st.i) { out.push(document.createTextNode(t)); return; }
    const span = document.createElement(st.b ? "b" : st.i ? "i" : "span");
    if (st.color) span.style.color = st.color;
    span.textContent = t;
    out.push(span);
  };
  const re = /<(\/?)(#[0-9a-fA-F]{6,8}|color=#?[0-9a-fA-F]{6,8}|color|b|i|[a-z]+(?:=[^>]*)?)>/g;
  let at = 0, m;
  while ((m = re.exec(text))) {
    push(text.slice(at, m.index));
    at = re.lastIndex;
    const [, close, tag] = m;
    if (close) { const kind = tag === "color" ? "color" : tag; for (let k = stack.length - 1; k >= 0; k--) if (stack[k].kind === kind) { stack.splice(k, 1); break; } }
    else if (tag.startsWith("#") || tag.startsWith("color=")) stack.push({ kind: "color", color: `#${tag.replace(/^color=/, "").replace("#", "").slice(0, 6)}` });
    else if (tag === "b") stack.push({ kind: "b", b: true });
    else if (tag === "i") stack.push({ kind: "i", i: true });
  }
  push(text.slice(at));
  return out;
}

export const WORDS = {
  pt: { button: "Profissões", hint: "Profissões (Ctrl+G)", level: "Nível", close: "Fechar", rewards: "Recompensas", stats: "Estatísticas", back: "Voltar", loading: "Carregando…" },
  en: { button: "Professions", hint: "Professions (Ctrl+G)", level: "Level", close: "Close", rewards: "Rewards", stats: "Statistics", back: "Back", loading: "Loading…" },
  es: { button: "Profesiones", hint: "Profesiones (Ctrl+G)", level: "Nivel", close: "Cerrar", rewards: "Recompensas", stats: "Estadísticas", back: "Volver", loading: "Cargando…" },
  zh: { button: "专业", hint: "专业 (Ctrl+G)", level: "等级", close: "关闭", rewards: "奖励", stats: "统计", back: "返回", loading: "加载中……" },
};

export class SkillPanel {
  // root: the world's element; toolbar: where its button goes; s: the GameSession; skills: world/skills.js's; ui: loadUi()'s
  // (itemIcon); say(text): a line in the chat
  constructor(root, toolbar, s, skills, { lang = "pt", ui = null, items = {}, say = () => {}, send = (recs) => s.conn.send(recs) } = {}) {
    Object.assign(this, { root, s, skills, ui, items, say, send });
    this.W = wordsFor(WORDS, lang);
    this.sent = [];
    this.view = "page";        // page | rewards | stats
    this.picked = null;        // the profession shown
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "skills-button og-btn og-btn-small og-outline";
    this.button.textContent = this.W.button;
    this.button.title = this.W.hint;
    this.button.hidden = !skills.list?.skills.length;   // (the list may have come before the page's windows loaded)
    this.button.onclick = () => this.toggle();
    (toolbar || root).append(this.button);
    this.el = document.createElement("div");
    this.el.className = "skills-panel og-panel";
    this.el.hidden = true;
    root.append(this.el);
    this.bar = document.createElement("div");
    this.bar.className = "skills-action";
    this.bar.hidden = true;
    this.bar.innerHTML = '<span class="skills-action-label"></span><span class="skills-action-track"><span class="skills-action-fill"></span></span>';
    root.append(this.bar);
    addEventListener("keydown", (ev) => {
      if (ev.target instanceof HTMLInputElement || !this.skills.list) return;
      if (ev.ctrlKey && (ev.key === "g" || ev.key === "G")) { this.toggle(); ev.preventDefault(); }
    });
    for (const t of skills.takeLines()) this.say(t);   // (any that came before the page's windows)
    skills.on((what) => {
      if (what === "line") for (const t of this.skills.takeLines()) this.say(t);
      if (what === "list") this.button.hidden = !this.skills.list?.skills.length;
      this.dirty = true;
    });
  }
  get open() { return !this.el.hidden; }
  do(rec) { this.sent.push(rec); this.send([rec]); }
  toggle(on = !this.open) {
    this.el.hidden = !on;
    if (on) this.pick(this.picked ?? this.skills.list?.skills.find((k) => k.active)?.skill);
    this.dirty = true; this.draw();
  }
  // a profession picked: its page asked for (`book N`), the page view
  pick(skill) {
    if (skill == null) return;
    this.picked = skill; this.view = "page";
    if (this.skills.page?.skill !== skill) this.skills.page = null;
    this.do(skillBook(skill));
    this.dirty = true;
  }
  showRewards() { this.view = "rewards"; this.dirty = true; this.draw(); }
  showStats() { this.view = "stats"; this.skills.stats = null; this.do(skillStats(this.picked)); this.dirty = true; this.draw(); }
  back() { this.view = "page"; this.dirty = true; this.draw(); }

  tick() {
    const p = this.skills.progress();
    this.bar.hidden = p == null;
    if (p != null) {
      this.bar.querySelector(".skills-action-label").textContent = this.skills.action.label;
      this.bar.querySelector(".skills-action-fill").style.width = `${Math.round(p * 100)}%`;
    }
    if (this.dirty && this.open) this.draw();
  }

  icon(ic, fallback) {
    const box = document.createElement("span");
    box.className = "skills-icon";
    const url = ic?.item != null && this.ui?.itemIcon && this.items[String(ic.item)]?.icon ? this.ui.itemIcon(ic.item) : null;
    const sprite = !url && ic?.sprite ? this.ui?.icon?.("sprites", ic.sprite) : null;   // the game's own sprite by name (the atlas)
    if (url) { const img = document.createElement("img"); img.src = url; img.alt = ""; box.append(img); }
    else if (sprite) {   // the small sprites (the professions' 11-12 px) twice, the bigger ones as drawn: always whole pixels, inside the 24 px box
      sprite.style.setProperty("--icon-k", Math.max(+sprite.style.getPropertyValue("--iw"), +sprite.style.getPropertyValue("--ih")) <= 12 ? 2 : 1);
      box.append(sprite);
    }
    else box.textContent = (fallback || "?").trim().charAt(0).toUpperCase();
    return box;
  }
  cells(cells) {
    const row = document.createElement("div");
    row.className = "skills-row";
    for (const c of cells) { const s = document.createElement("span"); s.className = `c-${COLORS[c.color] || "text"}`; s.append(...richNodes(c.text)); row.append(s); }
    return row;
  }

  draw() {
    this.dirty = false;
    if (!this.open) return;
    const W = this.W, k = this.skills, list = k.list;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.append(...richNodes(String(text))); return e; };
    const btn = (label, fn, cls = "") => { const b = el("button", `og-btn og-btn-small ${cls}`, label); b.type = "button"; b.onclick = fn; return b; };
    const head = el("div", "skills-head");
    head.append(el("span", "skills-title", list?.title || W.button), closeX(() => this.toggle(false), { cls: "skills-x" }));
    const side = el("div", "skills-list");
    for (const sk of list?.skills || []) {
      const b = el("button", `skills-pick${sk.skill === this.picked ? " on" : ""}${sk.active ? "" : " soon"}`);
      b.type = "button"; b.dataset.skill = sk.skill; b.disabled = !sk.active;
      const lv = k.levels.get(sk.skill);
      b.append(this.icon(sk.icon, sk.name), el("span", "skills-pick-name", sk.name),
        el("span", "skills-pick-level", sk.active ? (lv ? String(lv.level) : "") : list.soon));
      if (sk.active) b.onclick = () => { this.pick(sk.skill); this.draw(); };
      side.append(b);
    }
    const body = el("div", "skills-body");
    body.dataset.view = this.view;
    const pg = k.page?.skill === this.picked ? k.page : null;
    if (this.view === "page") {
      if (!pg) body.append(el("div", "skills-wait", W.loading));
      else {
        const top = el("div", "skills-top");
        top.append(el("span", "skills-name", pg.name), el("span", "skills-rank", pg.rank));
        const track = el("div", "skills-track"), fill = el("div", "skills-fill");
        fill.style.width = `${pg.fill / 10}%`; track.append(fill);
        const nums = el("div", "skills-nums");
        nums.append(el("span", "skills-level", pg.level), el("span", "", pg.xp), el("span", "", pg.pct), el("span", "c-dim", pg.left));
        body.append(top, nums, track, el("p", "skills-desc", pg.desc));
        if (pg.card !== NO_CARD && pg.miles[pg.card]) {
          const m = pg.miles[pg.card], card = el("div", "skills-card");
          card.append(el("div", "skills-card-title", pg.cardTitle), this.icon(m.icon, m.name), el("b", "", m.name), el("p", "", m.desc));
          body.append(card);
        }
        const miles = el("div", "skills-miles");
        for (const m of pg.miles) {
          const flags = `${m.flags & FLAG.reached ? " reached" : ""}${m.flags & FLAG.next ? " next" : ""}${m.flags & (FLAG.soon | FLAG.partly) ? " soon" : ""}`;
          const d = el("div", `skills-mile${flags}`);
          d.title = m.desc;
          d.append(el("span", "skills-mile-level", String(m.level)), this.icon(m.icon, m.name), el("span", "skills-mile-name", m.name));
          miles.append(d);
        }
        body.append(miles);
        for (const b of pg.blocks) {
          const box = el("div", "skills-box");
          box.append(el("div", "skills-box-title", b.title), ...b.rows.map((r) => this.cells(r)));
          if (b.noteTitle || b.note) box.append(el("div", "skills-note-title", b.noteTitle), el("p", "skills-note", b.note));
          body.append(box);
        }
        const nav = el("div", "skills-nav");
        nav.append(btn(k.rewards?.title || W.rewards, () => this.showRewards(), "skills-to-rewards"), btn(k.rewards?.stats || W.stats, () => this.showStats(), "skills-to-stats"));
        body.append(nav);
      }
    } else if (this.view === "rewards") {
      const rw = k.rewards?.skill === this.picked ? k.rewards : null;
      body.append(el("div", "skills-sub", rw?.title || W.rewards));
      if (!rw) body.append(el("div", "skills-wait", W.loading));
      for (const g of rw?.groups || []) {
        const grp = el("div", `skills-group${g.flags & FLAG.reached ? " reached" : ""}${g.flags & FLAG.next ? " next" : ""}`);
        grp.append(el("div", "skills-group-head", g.head));
        for (const r of g.rows) {
          const row = el("div", `skills-reward${r.flags & FLAG.reached ? " reached" : ""}${r.flags & FLAG.soon ? " soon" : ""}`);
          const cat = el("span", "skills-reward-cat", r.category);
          cat.style.color = `#${r.rgb.toString(16).padStart(6, "0")}`;
          const txt = el("div", "skills-reward-text");
          txt.append(cat, el("b", "", r.name), el("p", "", r.desc));
          row.append(this.icon(r.icon, r.name), txt);
          grp.append(row);
        }
        body.append(grp);
      }
      body.append(btn(rw?.back || W.back, () => this.back(), "skills-back"));
    } else {
      const st = k.stats?.skill === this.picked ? k.stats : null;
      body.append(el("div", "skills-sub", st?.title || W.stats));
      if (!st) body.append(el("div", "skills-wait", W.loading));
      const cols = [el("div", "skills-col"), el("div", "skills-col")];
      for (const sec of st?.sections || []) {
        const box = el("div", "skills-box");
        box.append(el("div", "skills-box-title", sec.title), ...sec.rows.map((r) => this.cells(r)));
        cols[sec.column ? 1 : 0].append(box);
      }
      const grid = el("div", "skills-cols"); grid.append(...cols);
      body.append(grid, btn(st?.back || W.back, () => this.back(), "skills-back"));
    }
    this.el.replaceChildren(head, side, body);
  }
}
