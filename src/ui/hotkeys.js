// The Set Hotkeys pane, as the desktop's: the three tabs (Gameplay, Spells, Interface), each a filter that shows or
// hides its actions; one row per action with its name, its key ("W", "W + Control"), the modifier list (None, Control,
// Shift, Alt) and Rebind; Reset to Default under the list. Rebind waits for the next key ("Press any key to set new
// hotkey..."); a key held by another action swaps with it; Escape, Enter, an arrow, a modifier alone or a click gives
// up; a modifier that would give two actions the same combination is refused with the game's line (the central
// message). The rules: world/hotkeys.js.
import { MODS, TABS, MOD_NAMES } from "../world/hotkeys.js";
import { codeOfEvent } from "../world/keynames.js";

const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const MOD_WORDS = MOD_NAMES;   // (the desktop's list shows them in English in every language)

export class HotkeyList {
  // keys: world/hotkeys.js's KeyBindings; words: the Options window's words
  constructor(keys, { lang = "pt", words = {}, say = null } = {}) {
    Object.assign(this, { keys, lang, W: words });
    this.say = say || ((t) => { this.msg.textContent = t; clearTimeout(this.msgT); this.msgT = setTimeout(() => { this.msg.textContent = ""; }, 3000); });
    this.el = mk("div", "opt-pane opt-hotkeys");
    this.tabsEl = mk("div", "opt-hk-tabs");
    for (const t of TABS) {
      const b = mk("button", `og-tab opt-hk-tab-${t.id}`, words[t.text] || t.id);
      b.type = "button";
      b.onclick = () => { keys.showTab(t.id, !keys.tabShown(t.id)); this.draw(); };
      this.tabsEl.append(b);
    }
    this.list = mk("div", "opt-hk-list og-well");
    this.msg = mk("div", "opt-hk-msg og-outline");
    const reset = mk("button", "og-btn og-btn-small og-btn-red opt-hk-reset", words.UIResetToDefault);
    reset.type = "button";
    reset.onclick = () => { keys.reset(); this.draw(); };
    this.el.append(mk("div", "opt-title og-outline", words.UIHotkeys), this.tabsEl, this.list, this.msg, reset);
    this.prompt = mk("div", "opt-hk-prompt og-outline", words.UIPressAnyKey);
    this.prompt.hidden = true;
    this.el.append(this.prompt);
    this.capture = null;
    this.onKey = (ev) => this.captured(ev);
  }
  draw() {
    for (const t of TABS) this.tabsEl.querySelector(`.opt-hk-tab-${t.id}`).classList.toggle("on", this.keys.tabShown(t.id));
    const rows = [];
    for (const a of this.keys.shown()) {
      const b = this.keys.get(a.id);
      const row = mk("div", `opt-hk-row opt-hk-${a.id}`);
      const key = mk("span", "opt-hk-key og-outline", b.key ? (b.mod !== "none" ? `${b.key} + ${MOD_WORDS[b.mod]}` : b.key) : "-");
      const sel = mk("select", "opt-hk-mod");
      for (const m of MODS) { const o = mk("option", null, MOD_WORDS[m]); o.value = m; sel.append(o); }
      sel.value = b.mod;
      sel.setAttribute("aria-label", `${this.W[a.text] || a.id}: ${MOD_WORDS[b.mod]}`);
      sel.onchange = () => {
        const r = this.keys.setMod(a.id, sel.value);
        if (!r.ok) { this.say(this.W.CantTwoHotkeys); sel.value = b.mod; }
        this.draw();
      };
      const reb = mk("button", "og-btn og-btn-small opt-hk-rebind", this.W.UIRebind);
      reb.type = "button";
      reb.onclick = () => this.start(a.id);
      row.append(mk("span", "opt-hk-name og-outline", `${this.W[a.text] || a.id}:`), key, sel, reb);
      rows.push(row);
    }
    this.list.replaceChildren(...rows);
  }
  // Rebind: the next key pressed becomes the action's key; a refused one, or a press of the mouse, gives up
  start(id) {
    this.cancel();
    this.capture = id;
    this.keys.capturing = true;
    this.prompt.hidden = false;
    addEventListener("keydown", this.onKey, true);
    this.cancelOnClick = (ev) => { ev.preventDefault(); ev.stopPropagation(); this.cancel(); };
    addEventListener("pointerdown", this.cancelOnClick, true);
  }
  captured(ev) {
    if (!this.capture) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    this.keys.rebind(this.capture, codeOfEvent(ev));   // (a refused key: nothing changes, the wait ends all the same)
    this.cancel();
    this.draw();
  }
  cancel() {
    if (!this.capture) return;
    this.capture = null;
    this.keys.capturing = false;
    this.prompt.hidden = true;
    removeEventListener("keydown", this.onKey, true);
    removeEventListener("pointerdown", this.cancelOnClick, true);
  }
}
