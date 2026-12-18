// The spell window (the desktop's Skills window, J, or a click on a hotbar slot): the spells the player knows in the
// game's three tabs (Basic, Great and Major Spells), each under its two group lines (support, then offensive, with the
// group's shared cooldown), plus our own spells' tab once the server has named it. Each row is the desktop's: the icon,
// the name in gold, "(cost mana, cooldown):" (the cost in orange when the mana is short), the school at the right, the
// game's text, the spell formula, the buff line and what it needs, every number as this player has it (Ability, traits,
// worn runes).
//
// Putting a spell on the bar, as the desktop: a click on a slot opens the window for that slot and a click on a spell
// puts it there; or a click on a spell (outlined) and then on a slot; or a spell dragged onto a slot. A right click on a
// slot takes its spell off (the desktop's "[right-click to remove]"). An item dragged from the bag onto a slot puts it
// there (ui/inventory.js); its tooltip says which item. A click on a filled slot casts its spell or uses its item (the
// window closed), on an empty one opens the window for it. The padlock at the bar's end locks the bar: a right click and
// a drag onto it are refused with the desktop's line, a click still casts, the window still assigns. A finger: tap a spell, then a slot (the bar shows
// its nine slots while the window is open); a slot opened for has a button to empty it. The bar is kept per character.
//
// Learning a spell is the book's own use (a right click or a double tap on the spellbook, as the desktop): the server
// answers with the spell learned (the window shows it at once, the chat says "Learned spell: X.") or its own refusal
// line (already known, not skilled enough), shown here too.
import { SPELLS, TABS, TAB_KEYS, OWN_TAB, SLOTS, COLOR, textsFor, tabGroups, tabOf, rowView, groupLine, casterOf, itemOf, learnQuiet } from "../world/spells.js";
import { spellIconKey } from "../net/summonscalerec.js";
import { messageText } from "./chat.js";
import { setBadge } from "./menu.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { closeX } from "./closex.js";

export const COMPACT_QUERY = "(max-width: 767px), (max-height: 500px) and (orientation: landscape)";
export const MSG = { justLearn: 40, cantLearn: 41, notSkilledToLearn: 80 };
// the page's own few words (the rest is the game's)
export const WORDS = {
  pt: { emptyTab: "Nenhum feitiço desta aba aprendido ainda.", close: "Fechar", empty: "Nenhum feitiço aprendido ainda. Use um livro de feitiços para aprender um.",
    pick: "Clique num feitiço e depois num atalho da barra, ou arraste-o até lá.", pickFinger: "Toque num feitiço e depois num atalho da barra.",
    forSlot: "Escolha o feitiço do atalho {0}.", removeSlot: "Tirar do atalho {0}", placed: "{0} no atalho {1}.", removed: "Atalho {0} vazio.",
    addHint: "Clique para adicionar um feitiço." },
  en: { emptyTab: "No spell of this tab learned yet.", close: "Close", empty: "No spells learned yet. Use a spellbook to learn one.",
    pick: "Click a spell, then a hotbar slot, or drag it there.", pickFinger: "Tap a spell, then a hotbar slot.",
    forSlot: "Choose the spell for slot {0}.", removeSlot: "Clear slot {0}", placed: "{0} on slot {1}.", removed: "Slot {0} cleared.",
    addHint: "Click to add a spell." },
  es: { emptyTab: "Aún no has aprendido hechizos de esta pestaña.", close: "Cerrar", empty: "Aún no has aprendido hechizos. Usa un libro de hechizos para aprender uno.",
    pick: "Haz clic en un hechizo y luego en una ranura de la barra, o arrástralo allí.", pickFinger: "Toca un hechizo y luego una ranura de la barra.",
    forSlot: "Elige el hechizo de la ranura {0}.", removeSlot: "Vaciar la ranura {0}", placed: "{0} en la ranura {1}.", removed: "Ranura {0} vacía.",
    addHint: "Haz clic para agregar un hechizo." },
  zh: { emptyTab: "此分页中还没有学会的法术。", close: "关闭", empty: "还没有学会任何法术。使用法术书来学习。",
    pick: "点击一个法术，再点击快捷栏的栏位，或把它拖过去。", pickFinger: "点击一个法术，再点击快捷栏的栏位。",
    forSlot: "选择栏位 {0} 的法术。", removeSlot: "清空栏位 {0}", placed: "{0} 已放入栏位 {1}。", removed: "栏位 {0} 已清空。",
    addHint: "点击以添加法术。" },
};
const DRAG_PX = 6;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fmt = (s, ...a) => String(s).replace(/\{(\d+)\}/g, (m, i) => a[+i] ?? m);

export class SpellWindow {
  // root: the world's element; s: the GameSession; fight: ui/fight.js's (its bar); ui: loadUi()'s (icons, messages)
  // skills: world/skills.js's (it keeps our own tab's name and descriptions, which come before this window exists)
  constructor(root, s, fight, { ui = null, lang = "pt", toolbar = null, touch = false, say = () => {}, skills = null } = {}) {
    Object.assign(this, { root, s, fight, ui, touch, say, skills });
    this.lang = lang === "pt" || lang === "es" || lang === "zh" ? lang : "en";
    this.T = textsFor(this.lang);
    this.W = WORDS[this.lang];
    this.tab = 0;
    this.selected = null;     // the spell picked (outlined), waiting for a slot
    this.forSlot = null;      // the slot the window was opened for (0-based)
    this.ownLabel = skills?.ownTab || "";          // our own spells' tab name (the server's skills text 3; "" = no tab)
    this.ownDesc = new Map(skills?.ownDesc || []); // own spell -> the server's description (text 4)
    this.mq = typeof matchMedia === "function" ? matchMedia(COMPACT_QUERY) : null;
    this.button = el("button", "spells-button og-btn og-btn-small og-outline", this.T.UIAbilities);
    this.button.type = "button";
    this.button.onclick = () => this.toggle();
    (toolbar || root).append(this.button);
    this.host = el("div", "sp-host");
    this.host.hidden = true;
    root.append(this.host);
    // the bar's tooltip (the desktop's, above the bar: a slot's spell, or "No skill assigned")
    this.tipEl = el("div", "sp-tip og-tipbox");
    this.tipEl.hidden = true;
    root.append(this.tipEl);
    fight.onSlot = (i, how) => this.slotClick(i, how);
    fight.onSlotHover = (i, at) => this.slotTip(i, at);
    fight.onLockHover = (over, at, kind) => this.lockTip(over, at, kind);
    s.world.on((rec) => this.onRecord(rec));
    addEventListener("keydown", (ev) => {
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
      if (hotkeys().matches(ev, "openAbilities")) { this.toggle(); ev.preventDefault(); }
      else if (ev.key === "Escape" && this.open) { this.toggle(false); ev.preventDefault(); }
    });
    this.mq?.addEventListener?.("change", () => { if (this.open) this.build(); });
  }

  get open() { return !this.host.hidden; }
  get compact() { return !!this.mq?.matches; }
  known() { return this.s.world.spells; }

  onRecord(rec) {
    if (rec.type === "SkillText") {
      if (rec.what === 3) { this.ownLabel = rec.text || ""; if (!this.ownLabel && this.tab === OWN_TAB) this.tab = 0; this.redraw(); }
      if (rec.what === 4 && rec.actionId) { this.ownDesc.set(rec.actionId, rec.text); this.redraw(); }
    }
    if (rec.type === "KnownSpell") {
      const sp = SPELLS[rec.spellType];
      // (our own spells come again at every login: that burst says nothing, world/spells.js learnQuiet)
      if (sp && !learnQuiet(rec.spellType, this.s.world.enteredAt, Date.now())) {
        const line = messageText({ kind: MSG.justLearn, args: [[0, sp.name]] }, this.ui?.messages, this.lang);
        const text = /\{0\}|JustLearn/.test(line) || !line ? `${sp.name}.` : line;
        this.say(text);
        this.line(text, "good");
        this.tab = Math.max(0, tabOf(sp.group));
        this.flash = rec.spellType;
      }
      this.redraw();
    }
    if (rec.type === "Message" && (rec.kind === MSG.cantLearn || rec.kind === MSG.notSkilledToLearn)) {
      this.line(messageText(rec, this.ui?.messages, this.lang), "bad");
    }
    // (the stats come every regeneration tick: the rows are built again only when a number they show changed, so a click
    // in progress is never lost to a rebuild)
    if (rec.type === "UpdateStats" || rec.type === "UpdateInventory" || rec.type === "EnterGame") { if (this.shownChanged()) this.redraw(); }
    if (rec.type === "EnterGame") { this.ownLabel = ""; this.ownDesc.clear(); }   // (a new login: they come again with its hello)
  }

  toggle(on = !this.open, forSlot = null) {
    this.host.hidden = !on;
    this.button.classList.toggle("on", on);
    this.forSlot = on ? forSlot : null;
    if (!on || forSlot != null) { this.selected = null; this.lineText = ""; }
    this.fight.assigning = on;
    this.fight.drawBar();
    if (on) {
      if (forSlot != null) {
        const t = this.fight.barModel.slots[forSlot];
        if (t && SPELLS[t]) this.tab = Math.max(0, tabOf(SPELLS[t].group));
      }
      this.build();
    }
    this.hideTip();
  }

  // ---- the bar's slots (ui/fight.js calls these)
  // how: "click" (a mouse's click or a finger's tap on a slot while choosing), "remove" (a right click)
  slotClick(i, how) {
    const bar = this.fight.barModel;
    if (how === "remove") {
      if (this.fight.refuseLocked()) return;   // (the desktop's "Unlock your skill bar to do that.")
      if (bar.clear(i)) { this.fight.drawBar(); if (this.open) this.line(fmt(this.W.removed, i + 1)); this.slotTip(i, this._tipAt); }
      return;
    }
    if (this.selected != null) { this.place(i, this.selected); return; }
    // a filled slot, the window shut: its spell cast or its item used, as its key (the desktop's click, locked or not)
    if (!this.open && this.fight.bar.some((b) => b.key === i + 1)) { this.fight.castKey(i + 1); return; }
    // no spell picked: the window opens for that slot (as the desktop's click on a slot)
    this.toggle(true, i);
  }
  place(i, type) {
    if (!this.fight.barModel.set(i, type)) return;
    const sp = SPELLS[type];
    this.selected = null;
    this.fight.drawBar();
    this.line(fmt(this.W.placed, sp.name, i + 1), "good");
    if (this.forSlot != null && !this.compact) { this.toggle(false); return; }
    this.forSlot = null;
    this.redraw();
  }
  pick(type) {
    if (this.forSlot != null) { this.place(this.forSlot, type); return; }
    this.selected = this.selected === type ? null : type;
    this.line(this.selected ? (this.touch || this.compact ? this.W.pickFinger : this.W.pick) : "");
    this.redraw();
  }

  // ---- the window
  build() {
    const T = this.T, W = this.W;
    this.compactNow = this.compact;
    this.win = el("div", `sp-win og-panel${this.compactNow ? " sp-compact" : ""}`);
    this.win.setAttribute("role", "dialog");
    this.win.setAttribute("aria-label", T.UIAbilities);
    const head = el("div", "sp-head");
    const x = closeX(() => this.toggle(false), { cls: "sp-x", title: W.close });
    head.append(el("span", "sp-title", T.UIAbilities), el("span", "sp-gap"), x);
    this.tabsEl = el("div", "sp-tabs");
    this.tabsEl.setAttribute("role", "tablist");
    this.listEl = el("div", "sp-list");
    this.lineEl = el("div", "sp-line");
    this.footEl = el("div", "sp-foot");
    this.win.append(head, this.tabsEl, this.listEl, this.lineEl, this.footEl);
    this.host.replaceChildren(this.win);
    this.redraw();
  }

  // what the rows show for this player now (costs, short of mana, base, area, cooldown, multipliers), as one string
  signature() {
    const c = casterOf(this.s.world);
    return [...this.known()].filter((t) => SPELLS[t]).sort((a, b) => a - b).map((t) => {
      const v = rowView(t, c, this.lang);
      return [t, v.cost, v.short, v.cd, v.area, v.formula && `${v.formula.base}${v.formula.damage}${v.formula.magic}`].join(":");
    }).join("|");
  }
  shownChanged() {
    if (!this.open) return false;
    const sig = this.signature();
    if (sig === this._sig) return false;
    this._sig = sig;
    return true;
  }

  redraw() {
    if (!this.open || !this.win) return;
    this._sig = this.signature();
    const T = this.T, known = this.known();
    // the tabs (ours only once named)
    const tabs = [];
    TABS.forEach((_, i) => {
      const name = i === OWN_TAB ? this.ownLabel : T[TAB_KEYS[i]];
      if (!name) return;
      const b = el("button", `sp-tab og-tab${i === this.tab ? " on" : ""}`, name);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(i === this.tab));
      const n = tabGroups(i, known).reduce((a, g) => a + g.spells.length, 0);
      if (n) b.append(el("span", "sp-count", String(n)));
      b.onclick = () => { this.tab = i; this.redraw(); };
      tabs.push(b);
    });
    this.tabsEl.replaceChildren(...tabs);
    // the rows, under their group lines
    const c = casterOf(this.s.world);
    const parts = [];
    const groups = tabGroups(this.tab, known);
    for (const g of groups) {
      const line = this.tab === OWN_TAB ? (g.spells.length ? this.ownLabel : "") : groupLine(g.group, this.lang);
      if (line) parts.push(el("div", `sp-group${g.group % 2 ? " off" : " sup"}`, line));
      for (const t of g.spells) parts.push(this.row(t, c));
    }
    if (![...known].some((t) => SPELLS[t])) parts.push(el("div", "sp-empty", this.W.empty));
    else if (!groups.some((g) => g.spells.length)) parts.push(el("div", "sp-empty", this.W.emptyTab));
    this.listEl.replaceChildren(...parts);
    // the line and the foot: what the window is waiting for, and a slot's clear button
    if (!this.lineText) this.line(this.forSlot != null ? fmt(this.W.forSlot, this.forSlot + 1) : "");
    else this.lineEl.textContent = this.lineText;
    const foot = [];
    const fs = this.forSlot, filled = fs != null && this.fight.barModel.slots[fs];
    if (filled) {
      const b = el("button", "og-btn og-btn-small sp-clear", fmt(this.W.removeSlot, fs + 1));
      b.type = "button";
      b.onclick = () => { this.slotClick(fs, "remove"); this.forSlot = null; this.redraw(); };
      foot.push(b);
    }
    this.footEl.replaceChildren(...foot);
    this.footEl.hidden = !foot.length;
    if (this.flash != null) { const f = this.listEl.querySelector(`[data-spell="${this.flash}"]`); f?.classList.add("flash"); f?.scrollIntoView?.({ block: "nearest" }); this.flash = null; }
  }

  // one spell's row: a button (a click picks it; a mouse may drag it onto a slot)
  row(type, c) {
    const v = rowView(type, c, this.lang, { ownDesc: this.ownDesc.get(type) || null });
    const r = el("button", `sp-row${this.selected === type ? " picked" : ""}${this.fight.barModel.slots.includes(type) ? " on-bar" : ""}`);
    r.type = "button";
    r.dataset.spell = String(type);
    const slot = this.fight.barModel.slots.indexOf(type);
    r.setAttribute("aria-label", `${v.name}${slot >= 0 ? ` (${slot + 1})` : ""}`);
    r.append(this.icon(type, v.name), this.card(v, slot));
    r.addEventListener("click", (e) => { if (this._dragged) { this._dragged = false; e.preventDefault(); return; } this.pick(type); });
    if (!this.touch) this.dragFrom(r, type);
    return r;
  }
  // the row's text: the desktop's lines in their colours
  card(v, slot = -1) {
    const box = el("div", "sp-card");
    const top = el("div", "sp-top");
    const name = el("span", "sp-name", v.name);
    name.style.color = COLOR.name;
    const cost = el("span", "sp-cost", v.costText);
    if (v.short) cost.style.color = COLOR.short;
    const line = el("span", "sp-line-text");
    line.append(name, el("span", "sp-meta", v.before), cost, el("span", "sp-meta", v.after));
    const school = el("span", "sp-school", v.school);
    top.append(line, school);
    if (slot >= 0) top.append(el("span", "sp-key", String(slot + 1)));
    box.append(top);
    if (v.desc) box.append(el("div", "sp-desc", v.desc));
    if (v.formula) {
      const f = el("div", "sp-formula");
      f.append(el("span", null, `${v.formula.label} `));
      const b = el("span", "sp-f-base", v.formula.base); b.style.color = COLOR.base;
      f.append(b);
      if (v.formula.damage) { const d = el("span", null, v.formula.damage); d.style.color = COLOR.damage; f.append(d); }
      if (v.formula.magic) { const m = el("span", null, v.formula.magic); m.style.color = COLOR.magic; f.append(m); }
      box.append(f);
    }
    if (v.buff) { const b = el("div", "sp-buff", v.buff); b.style.color = COLOR.buff; box.append(b); }
    if (v.needs) { const n = el("div", "sp-needs", v.needs); n.style.color = COLOR.needs; box.append(n); }
    return box;
  }
  icon(type, name) {
    const ic = this.ui?.icon?.("spells", spellIconKey(type, (t) => !!this.ui?.icon?.("spells", t)));
    const w = el("span", "sp-icon");
    if (ic) w.append(ic); else w.append(el("span", "sp-icon-name", name.slice(0, 2)));
    return w;
  }
  line(text, cls = "") {
    this.lineText = text;
    if (!this.lineEl) return;
    this.lineEl.textContent = text;
    this.lineEl.className = `sp-line${cls ? " " + cls : ""}`;
  }

  // a mouse drags a row onto a bar slot (the slots carry data-slot)
  dragFrom(r, type) {
    r.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.pointerType === "touch") return;
      const x0 = e.clientX, y0 = e.clientY;
      let ghost = null;
      const move = (m) => {
        if (!ghost && Math.hypot(m.clientX - x0, m.clientY - y0) < DRAG_PX) return;
        if (!ghost) {
          ghost = el("div", "sp-ghost");
          ghost.append(this.icon(type, SPELLS[type].name));
          document.body.append(ghost);
          this.fight.barEl.classList.add("drop");
        }
        ghost.style.transform = `translate(${m.clientX - 18}px, ${m.clientY - 18}px)`;
        for (const s of this.fight.barEl.querySelectorAll("[data-slot]")) s.classList.toggle("over", s === slotAt(m.clientX, m.clientY));
      };
      const up = (u) => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        if (!ghost) return;
        ghost.remove();
        this.fight.barEl.classList.remove("drop");
        this._dragged = true;
        setTimeout(() => { this._dragged = false; }, 0);
        const s = slotAt(u.clientX, u.clientY);
        for (const o of this.fight.barEl.querySelectorAll(".over")) o.classList.remove("over");
        if (s && !this.fight.refuseLocked()) { this.forSlot = null; this.place(+s.dataset.slot, type); }
      };
      addEventListener("pointermove", move);
      addEventListener("pointerup", up);
    });
  }

  // ---- the bar's tooltip (a mouse over a slot): the slot's spell as its row, or "No skill assigned"
  slotTip(i, at) {
    this._tipAt = at;
    if (i == null || !at || this.touch) { this.hideTip(); return; }
    const t = this.fight.barModel.slots[i];
    const parts = [];
    const it = itemOf(t);
    if (it) {
      // (the desktop's "This hotkey will use the item {0}.", the name in its light blue)
      const [before, after = ""] = this.T.SkillHotkeyWillUseItem.split("{0}");
      const line = el("div", "sp-tip-item");
      const name = el("span", "sp-tip-item-name", this.fight.itemLabel(it));
      name.style.color = COLOR.item;
      line.append(before, name, after);
      parts.push(line, el("div", "sp-tip-hint", this.T.SkillRightClickToRemove.trim()));
    } else if (t && SPELLS[t]) {
      const v = rowView(t, casterOf(this.s.world), this.lang, { ownDesc: this.ownDesc.get(t) || null });
      parts.push(this.card(v));
      parts.push(el("div", "sp-tip-hint", this.T.SkillRightClickToRemove.trim()));
    } else {
      const [first] = this.T.SkillNoAbilityAssigned.replace("{0}", "").split("\n");
      parts.push(el("div", "sp-tip-title", first), el("div", "sp-tip-hint", this.W.addHint));
    }
    this.tipEl.replaceChildren(...parts);
    this.tipEl.hidden = false;
    const box = this.root.getBoundingClientRect?.() || { left: 0, top: 0, width: innerWidth };
    const w = this.tipEl.offsetWidth || 360;
    const left = Math.max(8, Math.min(at.left + at.width / 2 - w / 2 - box.left, (box.width || innerWidth) - w - 8));
    this.tipEl.style.left = `${left}px`;
    this.tipEl.style.top = `${at.top - box.top - (this.tipEl.offsetHeight || 80) - 8}px`;
  }
  hideTip() { this.tipEl.hidden = true; }
  // the padlock's tooltip: the desktop's "Lock the Skill Bar." (the same line locked or not)
  // the bar's padlock and its expand button (kind "expand"): their desktop lines
  lockTip(over, at, kind = "lock") {
    if (!over || !at || this.touch) { this.hideTip(); return; }
    this.tipEl.replaceChildren(el("div", "sp-tip-hint", kind === "expand" ? (this.T.UIExpandAbilities || "Expand Skills.") : this.T.UILockAbilityBar));
    this.tipEl.hidden = false;
    const box = this.root.getBoundingClientRect?.() || { left: 0, top: 0, width: innerWidth };
    const w = this.tipEl.offsetWidth || 160;
    this.tipEl.style.left = `${Math.max(8, Math.min(at.left + at.width / 2 - w / 2 - box.left, (box.width || innerWidth) - w - 8))}px`;
    this.tipEl.style.top = `${at.top - box.top - (this.tipEl.offsetHeight || 30) - 8}px`;
  }
}

function slotAt(x, y) {
  const hit = document.elementFromPoint?.(x, y);
  return hit?.closest?.("[data-slot]") || null;
}
export { setBadge, SLOTS };
