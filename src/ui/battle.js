// The Battle List window and the auto-target key (world/battle.js holds the rules). A side panel like the inventory's,
// below the minimap, kept open or closed as the player left it: the creatures in reach as rows (the name in the health
// band's colour over its health bar, the attacked one framed), live as they come, go and lose health; its options button
// opens the desktop's options (sync, what to show, the sorts), kept in this browser. A monster with Morte Certa stacks
// shows them as a purple part over its health (world/deathmark.js).
// A click on a row attacks that creature (the same request as the world's attack click) and the page walks into reach;
// an NPC's row talks; a right click or Ctrl + click on a player's row opens that player's menu. B opens and closes the
// window; Space attacks the next creature (Shift + Space: the nearest again). A phone: a tap on a row attacks, and the
// side column's target button is the Space key.
import { portraitEl } from "./portrait.js";
import { AutoTarget, summonHidden, battleRows, nearbyOrder, readOptions, toggleOption, DEFAULT_OPTIONS, OPTION_ROWS, SORT_UP } from "../world/battle.js";
import { healthBarColor } from "../world/fight.js";
import { markFraction } from "../world/deathmark.js";
import { wordsFor } from "./words.js";
import { toSide } from "./sidecol.js";
import { nineSlice } from "./hud.js";
import { keys as hotkeys } from "../world/hotkeys.js";

// the desktop's own words (pt, en); es the page's
export const WORDS = {
  pt: { button: "Batalha", title: "Lista de Batalha", options: "Opções da Lista de Batalha", none: "Nenhum alvo encontrado.",
    target: "Alvo", targetName: "Alvo Automático", close: "Fechar", minimize: "Minimizar",
    sync: "Sincronizar Alvo Automático:", players: "Mostrar Jogadores:", monsters: "Mostrar Monstros:", npcs: "Mostrar NPCs:",
    pvp: "Mostrar PVP:", party: "Mostrar Grupo:", summons: "Mostrar Invocações:", playerSummons: "Invocações (jogador):", sortHealthUp: "Ordenar Vida Crescente:", sortHealthDown: "Ordenar Vida Decrescente:",
    sortDistanceUp: "Ordenar Distância Crescente:", sortDistanceDown: "Ordenar Distância Decrescente:" },
  en: { button: "Battle", title: "Battle List", options: "Battle List Options", none: "No target found.",
    target: "Target", targetName: "Auto Target", close: "Close", minimize: "Minimize",
    sync: "Sync Auto-Target:", players: "Show Players:", monsters: "Show Monsters:", npcs: "Show NPCs:",
    pvp: "Show PVP:", party: "Show Party:", summons: "Show Summons:", playerSummons: "Show Summons (player):", sortHealthUp: "Sort Health Up:", sortHealthDown: "Sort Health Down:",
    sortDistanceUp: "Sort Distance Up:", sortDistanceDown: "Sort Distance Down:" },
  es: { button: "Batalla", title: "Lista de Batalla", options: "Opciones de la Lista de Batalla", none: "No se encontró ningún objetivo.",
    target: "Objetivo", targetName: "Objetivo automático", close: "Cerrar", minimize: "Minimizar",
    sync: "Sincronizar objetivo automático:", players: "Mostrar jugadores:", monsters: "Mostrar monstruos:", npcs: "Mostrar NPCs:",
    pvp: "Mostrar PVP:", party: "Mostrar grupo:", summons: "Mostrar Invocaciones:", playerSummons: "Invocaciones (jugador):", sortHealthUp: "Ordenar vida ascendente:", sortHealthDown: "Ordenar vida descendente:",
    sortDistanceUp: "Ordenar distancia ascendente:", sortDistanceDown: "Ordenar distancia descendente:" },
  zh: { button: "战斗", title: "战斗列表", options: "战斗列表选项", none: "未找到目标。",
    target: "目标", targetName: "自动目标", close: "关闭", minimize: "最小化",
    sync: "同步自动目标：", players: "显示玩家：", monsters: "显示怪物：", npcs: "显示NPC：",
    pvp: "显示PvP：", party: "显示队伍：", summons: "显示召唤物：", playerSummons: "显示召唤物（玩家）：", sortHealthUp: "按血量升序：", sortHealthDown: "按血量降序：",
    sortDistanceUp: "按距离升序：", sortDistanceDown: "按距离降序：" },
};
const OPTION_WORD = (key, sort) => (sort == null ? key : `${key}${sort === SORT_UP ? "Up" : "Down"}`);

const STORE_KEY = "og.battle";
const REFRESH_MS = 120;   // the rows redrawn this often while open (the desktop's: 0.1 s for a short list)
const clock = () => globalThis.performance?.now?.() ?? Date.now();   // (one clock for the rows, the key and the frames)

const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// a key event the window takes: not while typing in a field
export const typingIn = (t) => !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || "") || !!t.isContentEditable);

// a world's creatures without those `hidden(creature)` names (none given: all of them)
export function shownOf(world, hidden = null) {
  const all = [...world.creatures.values()];
  return hidden ? all.filter((c) => !hidden(c)) : all;
}

export class BattleList {
  // root: the world's element; s: the GameSession; fight: ui/fight.js's (the attacked one, its notices)
  // attack(id): the page's attack (with the walk into reach); talk(id): an NPC's talk; playerMenu({id, name, x, y}) or null
  constructor(root, s, fight, { ui, lang = "pt", toolbar = null, touch = false, attack, talk = null, playerMenu = null, say = null, store, hidden = null } = {}) {
    Object.assign(this, { root, s, fight, ui, lang, touch, attack, talk, playerMenu });
    this.hidden = (c) => !!hidden?.(c) || summonHidden(this.s.world.summonMarks?.kind(c.id) ?? 0, this.opts);   // hidden(creature) -> true for one the page does not draw (another floor's, behind walls)
    this.W = wordsFor(WORDS, lang);
    this.say = say || ((t) => fight?.toast?.(t));
    try { this.store = store === undefined ? globalThis.localStorage ?? null : store; } catch { this.store = null; }
    const saved = this.load();
    this.opts = readOptions(saved.options);
    this.keyMemory = new AutoTarget();
    this.seen = new Map();
    this.rows = [];
    this.drawnKey = "";
    this.lastDraw = 0;
    this.lastTarget = null;

    // the button (the toolbar's; a phone: in the menu's list, ui/dock.js)
    this.button = mk("button", "battle-button og-btn og-btn-small og-outline", this.W.button);
    this.button.type = "button";
    this.button.title = `${this.W.title} (B)`;
    this.button.onclick = () => this.toggle();
    (toolbar || root).append(this.button);

    // the window: its title bar (icon, name, minimize, close), the rows, the options button
    this.panel = mk("div", "battle-panel og-panel");
    this.panel.hidden = true;
    const bar = mk("div", "battle-titlebar");
    const icon = mk("span", "og-icon");
    const title = mk("span", "battle-title og-outline", this.W.title);   // (as the minimap's title: the game's font, outlined)
    const min = mk("button", "og-min"); min.type = "button"; min.title = this.W.minimize;
    min.onclick = () => this.minimize(!this.minimized);
    const x = mk("button", "og-x"); x.type = "button"; x.title = this.W.close;
    x.onclick = () => this.toggle(false);
    bar.append(icon, title, min, x);
    this.list = mk("div", "battle-rows og-well");
    this.list.setAttribute("role", "list");
    const foot = mk("div", "battle-foot");
    this.optButton = mk("button", "battle-opt og-btn og-btn-small", "☰");
    this.optButton.type = "button";
    this.optButton.title = this.W.options;
    this.optButton.setAttribute("aria-label", this.W.options);
    this.optButton.onclick = () => this.showOptions(this.optsEl.hidden);
    foot.append(this.optButton);
    this.panel.append(bar, this.list, foot);
    toSide(root, this.panel, "battle");   // (the side column, under the Minimap and the Inventory, above the containers: ui/sidecol.js)
    // (its height: on a phone upright the bag's panel leaves it room, style.css)
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(() => root.style?.setProperty?.("--battle-h", `${Math.ceil(this.panel.getBoundingClientRect().height)}px`)).observe(this.panel);
    }

    // the options: the desktop's twelve rows (Show Summons and Show Summons (player) after Show Party), each a name and its box
    this.optsEl = mk("div", "battle-options og-panel");
    this.optsEl.hidden = true;
    root.append(this.optsEl);
    this.drawOptions();

    // the rows: a click attacks (an NPC talks); a right click or Ctrl + click on a player opens its menu
    this.list.addEventListener("click", (ev) => this.rowClick(ev, false));
    this.list.addEventListener("contextmenu", (ev) => { ev.preventDefault(); this.rowClick(ev, true); });

    // a phone: the target button in the side column (the Space key's)
    if (touch) {
      this.nearButton = nineSlice(mk("button", "near-button"), ui || { sprites: {} }, "slot");
      this.nearButton.type = "button";
      this.nearButton.textContent = this.W.target;
      this.nearButton.setAttribute("aria-label", this.W.targetName);
      this.nearButton.onclick = () => this.autoTarget(false);
      root.append(this.nearButton);
    }

    addEventListener("keydown", (ev) => {
      if (typingIn(ev.target) || ev.altKey || ev.metaKey) return;
      if (hotkeys().matches(ev, "openBattle")) { this.toggle(); ev.preventDefault(); return; }
      // the Auto Target key, Space (with Shift: from the nearest again; Ctrl changes nothing, as on the desktop); a focused
      // button keeps no Space
      if (hotkeys().matches(ev, "autoTarget")) { ev.preventDefault(); if (!ev.repeat) this.autoTarget(ev.shiftKey); }
    });
    addEventListener("keyup", (ev) => { if ((ev.code === "Space" || ev.key === " ") && !typingIn(ev.target)) ev.preventDefault(); });

    if (saved.open) this.toggle(true);
    s.world.on?.((rec) => { if (rec.type === "EnterGame") this.keyMemory.forget(); });
  }

  // ---- the stored state (this browser only): open or closed, the options
  load() {
    try { const v = JSON.parse(this.store?.getItem(STORE_KEY) || "null"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
  }
  save() {
    try { this.store?.setItem(STORE_KEY, JSON.stringify({ open: this.open, options: this.opts })); } catch { /* no storage */ }
  }

  get open() { return !this.panel.hidden; }
  get minimized() { return this.panel.classList.contains("battle-min"); }
  toggle(on = !this.open) {
    this.panel.hidden = !on;
    if (!on) this.showOptions(false);
    this.button.classList.toggle("on", on);
    this.root.classList.toggle("battle-open", on);
    this.drawnKey = "";
    this.save();
    if (on) this.draw();
  }
  minimize(on) { this.panel.classList.toggle("battle-min", on); if (on) this.showOptions(false); this.drawnKey = ""; }
  showOptions(on) { this.optsEl.hidden = !on; this.optButton.classList.toggle("on", on); }

  drawOptions() {
    const head = mk("div", "battle-options-head og-outline");
    head.append(mk("span", "", this.W.options));
    const x = mk("button", "og-x"); x.type = "button"; x.title = this.W.close; x.onclick = () => this.showOptions(false);
    head.append(x);
    const rows = OPTION_ROWS.map(([key, sort]) => {
      const on = sort == null ? !!this.opts[key] : this.opts[key] === sort;
      const label = mk("label", "og-check battle-option");
      const box = mk("input", "og-check-input");
      box.type = "checkbox";
      box.checked = on;
      box.dataset.option = OPTION_WORD(key, sort);
      box.onchange = () => { this.opts = toggleOption(this.opts, key, sort); this.save(); this.drawOptions(); this.drawnKey = ""; this.draw(); };
      label.append(mk("span", "battle-option-name", this.W[OPTION_WORD(key, sort)]), box, mk("span", "og-check-box"));
      return label;
    });
    this.optsEl.replaceChildren(head, ...rows);
  }

  // ---- the creatures
  me() { return this.s.walker?.predicted?.() || this.s.world.pos; }
  range() { return this.s.world.me?.skills?.range ?? 0; }
  attacked() { return this.fight?.picked ?? this.s.world.target ?? null; }
  // the creatures the list and the key may take: only those drawn (the desktop's list and its key never take one it
  // does not show: a rat in the cellar under the floor, one inside a house seen from the street)
  shownCreatures() { return shownOf(this.s.world, this.hidden); }
  listRows(now = clock()) {
    const me = this.me();
    return me ? battleRows(this.shownCreatures(), me, this.opts, this.range(), this.seen, now) : [];
  }

  // the key (Space, the phone's target button): -> the creature attacked, or null ("No target found."). next: never the
  // creature attacked now (the phone's attack button: a tap while attacking goes on to the next one, never stops the
  // attack as the key's pick of the same creature would once it left the key's memory); none other: the attack goes on
  autoTarget(shift = false, now = clock(), { next = false } = {}) {
    const w = this.s.world, me = this.me();
    if (!w.entered || w.dead || !me) return null;
    const viaList = this.open && !this.minimized && this.opts.sync;
    const press = () => this.keyMemory.press({
      rows: viaList ? this.listRows() : null,
      around: viaList ? [] : nearbyOrder(shownOf(w, this.hidden), me, this.range()),
      me, opts: this.opts, mine: w.me?.conditions ?? 0, shift, now,
    });
    let r = press();
    if (next && !r.none && w.target != null && r.id === w.target) {
      const r2 = press();
      if (r2.none || r2.id === w.target) return w.target;
      r = r2;
    }
    if (r.none) { this.say(this.W.none); return null; }
    this.attack?.(r.id);
    this.drawnKey = "";
    return r.id;
  }

  rowClick(ev, right) {
    const row = ev.target?.closest?.(".battle-row");
    if (!row) return;
    const id = +row.dataset.id, c = this.s.world.creatures.get(id);
    if (!c || !(c.health > 0)) return;
    if (c.kind === "player" && (right || ev.ctrlKey) && this.playerMenu) {
      this.playerMenu({ id, name: c.name || "", x: ev.clientX, y: ev.clientY });
      return;
    }
    if (c.kind === "npc") { this.talk?.(id); return; }
    this.attack?.(id);
    this.drawnKey = "";
  }

  // each frame: the key's clock, a lost target, the rows while open
  tick(now = clock()) {
    this.keyMemory.tick(now);
    // the attacked creature dead or gone: the key starts again (the desktop's "target lost")
    const t = this.attacked();
    if (this.lastTarget != null && this.lastTarget !== t) {
      const was = this.s.world.creatures.get(this.lastTarget);
      if (!was || was.dying || !(was.health > 0)) this.keyMemory.forget();
    }
    this.lastTarget = t;
    // (the bag's panel open: the list goes beside it, style.css)
    this.invPanel ||= this.root.querySelector?.(".inv-panel") || null;
    this.root.classList.toggle("inv-open", !!this.invPanel && !this.invPanel.hidden);
    if (this.nearButton) this.nearButton.hidden = !this.s.world.entered;
    if (!this.open || this.minimized) return;
    if (now - this.lastDraw < REFRESH_MS) return;
    this.draw(now);
  }

  draw(now = clock()) {
    this.lastDraw = now;
    this.rows = this.listRows(now);
    const t = this.attacked();
    const marks = this.s.world.deathMarks;
    const markOf = (c) => (marks ? markFraction(marks.stacks(c.id), c.health) : 0);
    const key = this.rows.map((c) => `${c.id}:${c.actorType}:${c.variant}:${c.name}:${Math.round((c.maxHealth > 0 ? c.health / c.maxHealth : 0) * 100)}:${c.id === t ? 1 : 0}:${Math.round(markOf(c) * 1000)}`).join("|");
    if (key === this.drawnKey) return;
    this.drawnKey = key;
    const els = this.rows.map((c) => {
      const pct = c.maxHealth > 0 ? Math.max(0, Math.min(1, c.health / c.maxHealth)) : 0;
      const color = healthBarColor(Math.floor(pct * 100));
      const row = mk("div", `battle-row${c.id === t ? " on" : ""}`);
      row.dataset.id = String(c.id);
      row.dataset.kind = c.kind;
      row.setAttribute("role", "listitem");
      row.title = c.name || "";
      const name = mk("span", "battle-name og-outline", c.name || "?");
      name.style.color = color;   // (the name in its health band's colour, as the desktop's)
      const bar = mk("span", "battle-bar");
      const fill = mk("span", "battle-fill");
      fill.style.width = `${Math.round(pct * 100)}%`;
      fill.style.background = color;
      // (the Morte Certa stacks: a purple part from the bar's left edge, stacks / current health of the health shown)
      const mark = markOf(c);
      if (mark > 0) { const m = mk("span", "battle-mark"); m.style.width = `${Math.round(mark * 1000) / 10}%`; fill.append(m); }
      bar.append(fill);
      // the desktop's small picture left of the name (an older assets site has none: the row as before)
      const face = portraitEl(this.ui, c);
      if (face) {
        row.classList.add("has-face");
        const text = mk("span", "battle-text");
        text.append(name, bar);
        row.append(face, text);
      } else row.append(name, bar);
      return row;
    });
    this.list.replaceChildren(...els);
  }
}

export { DEFAULT_OPTIONS };
