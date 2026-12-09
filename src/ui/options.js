// The Options window, as the desktop's: opened from the top bar's Options button (the gear) and its key (O), and by
// Escape when nothing else is open; Escape or the × closes it. Its left column: General Options, Set Hotkeys, Show Tips,
// Muted List, Loot List, Give Feedback, Logout, and the FPS and ping line under them. General Options shows the quality
// and four more buttons (Quality, Canvas, Game and Other Options), each opening its rows beside it. Only the rows the
// page honours are shown (world/options.js's ROWS: the others say why they are left out). Each change is kept in this
// browser at once. The words are the game's own (world/options.words.js).
import { OPTION_WORDS } from "../world/options.words.js";
import { ROWS, PANES, rowsOf, SENT_OPTIONS as SENT, clientOptionsRequest } from "../world/options.js";
import { HotkeyList } from "./hotkeys.js";
import { setLabel } from "./menu.js";

export const optionWords = (lang) => OPTION_WORDS[lang] || OPTION_WORDS.en;
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
// the game's colour tags (<#FFFC40>...</color>) -> spans
export function richText(el, s) {
  const parts = String(s).split(/(<#[0-9A-Fa-f]{6}>|<\/color>)/);
  let color = null;
  for (const p of parts) {
    if (/^<#[0-9A-Fa-f]{6}>$/.test(p)) { color = `#${p.slice(2, 8)}`; continue; }
    if (p === "</color>") { color = null; continue; }
    if (!p) continue;
    const sp = mk("span", null, p);
    if (color) sp.style.color = color;
    el.append(sp);
  }
  return el;
}

export class OptionsWindow {
  // root: the world's element; opts: world/options.js's Options; keys: world/hotkeys.js's bindings
  // hooks: {ping(): ms|null, fps(): n|null, leave(), feedback(), mutes: world/mutes.js's, loot: ui/loot.js's (its lists),
  //         itemName(type), has(row): whether the page can honour a row now (the view's switches)}
  constructor(root, opts, keys, { lang = "pt", touch = false, hooks = {} } = {}) {
    Object.assign(this, { root, opts, keys, lang, touch, hooks });
    this.W = optionWords(lang);
    this.pane = "general";
    this.more = null;          // the General pane's open sub-pane (quality, canvas, game, other), kept while closed
    this.el = mk("div", "opt-win og-panel");
    this.el.hidden = true;
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", this.W.UIOptions);
    const x = mk("button", "og-x opt-close");
    x.type = "button"; x.title = this.W.UIOptions; x.setAttribute("aria-label", "×");
    x.onclick = () => this.show(false);
    this.nav = mk("div", "opt-nav");
    const navRows = [
      ["general", this.W.UIGeneralOptions], ["hotkeys", this.W.UISetHotkeys], ["tips", this.W.UIShowTips],
      ["muted", this.W.UIMuteList], ["loot", this.W.UILootList], ["feedback", this.W.UIGiveFeedback], ["layout", ({ pt: "Layout da tela", es: "Diseño de pantalla", en: "Screen layout", zh: "屏幕布局" })[lang] || "Screen layout"], ["logout", this.W.UILogout],
    ];
    this.navB = new Map();
    for (const [k, label] of navRows) {
      if (k === "hotkeys" && touch) continue;   // (a touch screen has no keys to set)
      if (k === "loot" && !hooks.loot) continue;
      if (k === "layout" && !hooks.layout?.available()) continue;   // (a touch phone's screen layout: this page's own, not the desktop's)
      const b = mk("button", `og-btn opt-nav-${k}`, label);
      b.type = "button";
      b.onclick = () => this.navTo(k);
      this.navB.set(k, b);
      this.nav.append(b);
    }
    this.fpsEl = mk("div", "opt-fps og-outline");
    this.nav.append(this.fpsEl);
    this.body = mk("div", "opt-body");
    this.el.append(x, this.nav, this.body);
    // (the keys typed here are the window's: the walk keys still walk, as on the desktop, but nothing else)
    root.append(this.el);
    opts.on(() => { if (!this.el.hidden && !this.writing) this.draw(); });   // (a change from elsewhere: a slider being dragged here is not redrawn)
  }
  get open() { return !this.el.hidden; }
  toggle() { this.show(this.el.hidden); }
  show(on = true) {
    this.el.hidden = !on;
    if (!on) { this.hotkeys?.cancel(); this.giveBackLoot(); return; }
    this.draw();
  }
  navTo(k) {
    if (k === "feedback") { this.hooks.feedback?.(); return; }
    if (k === "logout") { this.show(false); this.hooks.leave?.(); return; }
    this.pane = k;
    this.draw();
  }
  // each frame while open: the FPS and ping line (as the desktop's, under the left column)
  tick() {
    if (this.el.hidden) return;
    const fps = this.hooks.fps?.(), ping = this.hooks.ping?.();
    const t = `FPS: ${fps ?? "-"}   Ping: ${ping == null ? "-" : ping < 1 ? "<1" : Math.round(ping)} ms`;
    if (this.fpsEl.textContent !== t) this.fpsEl.textContent = t;
  }
  draw() {
    for (const [k, b] of this.navB) b.classList.toggle("on", k === this.pane);
    const W = this.W;
    if (this.pane !== "hotkeys") this.hotkeys?.cancel();
    const parts = [];
    if (this.pane === "general") {
      const left = mk("div", "opt-pane opt-general");
      left.append(mk("div", "opt-title og-outline", W.UIGeneralOptions));
      for (const r of rowsOf("general", this.hooks)) left.append(this.row(r));
      const more = mk("div", "opt-more");
      for (const p of PANES) {
        if (!rowsOf(p.id, this.hooks).length) continue;
        const b = mk("button", `og-btn og-btn-small opt-more-${p.id}`, W[p.title]);
        b.type = "button";
        b.classList.toggle("on", this.more === p.id);
        b.onclick = () => { this.more = this.more === p.id ? null : p.id; this.draw(); };
        more.append(b);
      }
      left.append(more);
      parts.push(left);
      const p = PANES.find((q) => q.id === this.more);
      if (p) {
        const right = mk("div", `opt-pane opt-sub opt-sub-${p.id}`);
        right.append(mk("div", "opt-title og-outline", W[p.title]));
        for (const r of rowsOf(p.id, this.hooks)) right.append(this.row(r));
        parts.push(right);
      }
    } else if (this.pane === "hotkeys") {
      this.hotkeys ||= new HotkeyList(this.keys, { lang: this.lang, words: W, say: this.hooks.toast });
      parts.push(this.hotkeys.el);
      this.hotkeys.draw();
    } else if (this.pane === "tips") {
      const p = mk("div", "opt-pane opt-tips og-well");
      p.append(mk("div", "opt-title og-outline", W.UIShortcuts || W.UIShowTips));
      const t = mk("div", "opt-tips-text");
      richText(t, W.UIGeneralTips);
      p.append(t);
      parts.push(p);
    } else if (this.pane === "layout") {
      // (this page's own: a phone's panels moved and resized; kept on the device per orientation)
      const L = this.hooks.layout, w = L.words;
      const p = mk("div", "opt-pane opt-layout");
      p.append(mk("div", "opt-title og-outline", ({ pt: "Layout da tela", es: "Diseño de pantalla", en: "Screen layout", zh: "屏幕布局" })[this.lang] || "Screen layout"));
      const edit = mk("button", "og-btn opt-layout-edit", w.edit); edit.type = "button";
      edit.onclick = () => { this.show(false); L.edit(true); };
      const reset = mk("button", "og-btn opt-layout-reset", w.reset); reset.type = "button";
      const shows = [];   // (the hide switches below: a reset shows every piece again)
      reset.onclick = () => { L.reset(); for (const [inp, h] of shows) inp.checked = !h.hidden(); };
      p.append(edit, reset, mk("div", "opt-info og-outline", w.hint));
      // (a switch per piece that may be hidden: the camera's turn buttons on a touch device)
      for (const h of L.hideable?.() || []) {
        const lab = mk("label", `opt-row opt-toggle opt-row-show-${h.id}`);
        const inp = mk("input", "og-check-input");
        inp.type = "checkbox";
        inp.checked = !h.hidden();
        inp.onchange = () => h.setHidden(!inp.checked);
        shows.push([inp, h]);
        lab.append(mk("span", "opt-label og-outline", h.word), inp, mk("span", "og-check-box"));
        p.append(lab);
      }
      parts.push(p);
    } else if (this.pane === "muted") {
      const p = mk("div", "opt-pane opt-muted");
      p.append(mk("div", "opt-title og-outline", W.UIMuteList));
      const list = mk("div", "opt-list og-well");
      for (const n of [...(this.hooks.mutes?.names || [])].sort()) list.append(mk("div", "opt-list-row", n));
      p.append(list, mk("div", "opt-info og-outline", W.UIMuteListInfo));
      parts.push(p);
    } else if (this.pane === "loot") {
      // the loot lists' own window (ui/loot.js: its rows, the rarity toggles), shown here, as the desktop shows it
      const loot = this.hooks.loot;
      const p = mk("div", "opt-pane opt-loot");
      if (loot?.panel) { loot.toggleList(true); loot.panel.classList.add("in-options"); p.append(loot.panel); }
      parts.push(p);
    }
    this.giveBackLoot(parts);
    this.body.replaceChildren(...parts);
    this.tick();
  }
  // the loot lists' window back to its own place when this window no longer shows it
  giveBackLoot(parts = []) {
    const panel = this.hooks.loot?.panel;
    if (!panel || !panel.classList.contains("in-options") || parts.some((p) => p.contains(panel))) return;
    panel.classList.remove("in-options");
    this.hooks.loot.toggleList(false);
    this.root.append(panel);
  }
  write(r, v) { this.writing = true; try { r.write(this.opts, v, this.hooks); } finally { this.writing = false; } }
  // one row: a toggle (its words and a box), a bar (its words with the value and a slider), a choice (its words and a button each)
  row(r) {
    const W = this.W, o = this.opts;
    if (r.kind === "toggle") {
      const lab = mk("label", `opt-row opt-toggle opt-row-${r.id}`);
      const inp = mk("input", "og-check-input");
      inp.type = "checkbox";
      inp.checked = !!r.read(o, this.hooks);
      inp.onchange = () => this.write(r, inp.checked);
      lab.append(mk("span", "opt-label og-outline", W[r.text]), inp, mk("span", "og-check-box"));
      return lab;
    }
    if (r.kind === "choice") {
      // its words, then a button for each way (the chosen one pressed)
      const box = mk("div", `opt-row opt-choice opt-row-${r.id}`);
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", W[r.text] || r.id);
      const btns = r.choices.map((c) => {
        const b = mk("button", "og-btn og-btn-small opt-choice-btn", W[c.text] || String(c.value));
        b.type = "button";
        b.dataset.value = String(c.value);
        b.onclick = () => { this.write(r, c.value); draw(); };
        return b;
      });
      const draw = () => { const v = r.read(o, this.hooks); btns.forEach((b, i) => { const on = r.choices[i].value === v; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }); };
      draw();
      const row = mk("div", "opt-choice-btns");
      row.append(...btns);
      box.append(mk("div", "opt-label og-outline", W[r.text]), row);
      return box;
    }
    if (r.kind === "bar") {
      const box = mk("div", `opt-row opt-bar opt-row-${r.id}`);
      const label = mk("div", "opt-label og-outline", r.label(W, r.read(o, this.hooks)));
      const inp = mk("input", "opt-range");
      inp.type = "range";
      Object.assign(inp, { min: r.min, max: r.max, step: r.step });
      inp.value = String(r.toBar ? r.toBar(r.read(o, this.hooks)) : r.read(o, this.hooks));
      inp.setAttribute("aria-label", W[r.text] || r.id);
      inp.oninput = () => {
        const v = r.fromBar ? r.fromBar(+inp.value) : +inp.value;
        label.textContent = r.label(W, v);
        this.write(r, v);
      };
      box.append(label, inp);
      return box;
    }
    return mk("div");
  }
}

export { ROWS };

// The FPS limit and the frames counted: gate(now) says whether this frame is drawn (the limit's spacing, with a little
// slack so a 60 Hz screen keeps 60 at a limit of 60); fps() the frames drawn in the last second.
export class FrameGate {
  constructor(opts) { this.opts = opts; this.last = -Infinity; this.times = []; }
  gate(now) {
    const lim = this.opts.get("fpsLimit");
    if (lim > 0 && now - this.last < 1000 / lim - 2) return false;
    this.last = now;
    this.times.push(now);
    while (this.times.length && this.times[0] < now - 1000) this.times.shift();
    return true;
  }
  fps() { return this.times.length; }
}

// The window wired into the page: the top bar's gear (the desktop's Options button, in its place) and the Options
// key; Escape opens it when nothing else took the key; the options the server is told of go as ClientOptions on a
// change and ride the next login's EnterGame; the FPS and ping line on the screen.
// ctx: {root, s (the GameSession), opts, keys, lang, touch, hooks, tipName(name): the bar's tooltip}
export function wireOptions({ root, s, opts, keys, lang = "pt", touch = false, hooks = {} }) {
  const fps = new FrameGate(opts);
  const ping = () => (s.conn?.rtt ?? null);
  const win = new OptionsWindow(root, opts, keys, { lang, touch, hooks: { fps: () => fps.fps(), ping, ...hooks } });
  const btn = root.querySelector(".look");
  if (btn) {
    btn.hidden = false;
    setLabel(btn, win.W.UIOptions);
    btn.onclick = () => win.toggle();
  }
  // the server's options: told at once on a change, and the next login carries them
  s.enterOptions = opts.byte();
  opts.on((k) => {
    s.enterOptions = opts.byte();
    if (SENT.has(k) && s.conn && !s.conn.closed) s.conn.send([clientOptionsRequest(opts.byte())]);
  });
  addEventListener("keydown", (ev) => {
    const t = ev.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t?.isContentEditable) return;
    if (keys.matches(ev, "openOptions")) { win.toggle(); ev.preventDefault(); return; }
    if (keys.matches(ev, "logout")) { hooks.leave?.(); ev.preventDefault(); return; }   // (Control + L by default: the browser's own Ctrl+L is kept from it)
    // Escape: the desktop's last use of it, when nothing else took it (an attack, a window): the Options window
    if (ev.key === "Escape" && !ev.defaultPrevented && !keys.capturing && hooks.escapeFree?.() !== false) { win.toggle(); ev.preventDefault(); }
  });
  // the FPS and ping line on the screen (Other Options' row)
  const line = document.createElement("div");
  line.className = "fps-line";
  line.hidden = !opts.get("showFpsPing");
  root.append(line);
  opts.on((k, v) => { if (k === "showFpsPing") line.hidden = !v; });
  let lastLine = 0;
  return {
    win, fps,
    // each frame: -> whether the world is drawn this frame (the FPS limit); the lines updated
    frame(now) {
      const draw = fps.gate(now);
      if (now - lastLine > 500) {
        lastLine = now;
        win.tick();
        if (!line.hidden) {
          const p = ping();
          line.textContent = `FPS: ${fps.fps()}   Ping: ${p == null ? "-" : p < 1 ? "<1" : Math.round(p)} ms`;
        }
      }
      return draw;
    },
  };
}
