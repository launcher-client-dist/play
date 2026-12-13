// The keys the player can set, as the desktop's Set Hotkeys list: every action it lets you rebind, in its list's order,
// with its default key and modifier and its tab (Gameplay, Spells, Interface). Kept in this browser (the desktop keeps
// them per install). The rules, the desktop's:
//  - Rebind takes the next key pressed; its modifier stays. When another action holds that key with the same modifier,
//    the two swap: the other action takes this one's old key and modifier. Escape, Enter, the arrows, the lock keys, a
//    modifier alone, a mouse click: Rebind gives up and nothing changes. A key is never cleared.
//  - A modifier (None, Control, Shift, Alt) that would give two actions the same key and modifier is refused ("Can't
//    have two hotkeys with the same combination.").
//  - Reset to Default puts every key and modifier back (the keys only; no question asked).
//  - An action with a modifier fires while that modifier is held (either side), whatever else is held. One with None
//    fires whatever is held, except while a modifier is held that another action uses with the same key (Ctrl+L leaves
//    the game; L alone would not fire then).
//  - The three tabs are filters, each on or off, all on at first.
// The page's handlers ask `matches(ev, id)`; nothing matches while Rebind waits for its key, nor while typing. No DOM.
import { CODE_OF, keyName, codeOfEvent } from "./keynames.js";

export const MODS = ["none", "ctrl", "shift", "alt"];
export const MOD_NAMES = { none: "None", ctrl: "Control", shift: "Shift", alt: "Alt" };   // (the desktop's own words for them, in every language)
export const TABS = [
  { id: "gameplay", text: "UIHotkeyGameplay" },
  { id: "spells", text: "UIHotkeySpells" },
  { id: "interface", text: "UIHotkeyInterface" },
];

// The desktop's list, in its order: [id, its words' key, tab, default key (the desktop's name), default modifier]. Only
// the actions the page performs are here; the desktop's others (Auto Walk, Toggle Loot Bags, Open Shop, Open Trade,
// Refresh Language, Small Skill 1-9) have no page counterpart. Open Options (O) is not in the
// desktop's list (it cannot be rebound there) but holds its key all the same: `listed: false`.
export const ACTIONS = [
  ["moveLeft", "HotkeyMoveLeft", "gameplay", "A"],
  ["moveUp", "HotkeyMoveUp", "gameplay", "W"],
  ["moveRight", "HotkeyMoveRight", "gameplay", "D"],
  ["moveDown", "HotkeyMoveDown", "gameplay", "S"],
  ["spinLeft", "HotkeySpinCamLeft", "gameplay", "Z"],
  ["spinRight", "HotkeySpinCamRight", "gameplay", "C"],
  ["cancelAttack", "HotkeyCancelAttack", "gameplay", "BackQuote"],
  ["autoTarget", "HotkeyAutoTarget", "gameplay", "Space"],
  ["lootAll", "HotkeyLootAll", "gameplay", "KeypadPlus"],
  ["openMinimap", "HotkeyOpenMinimap", "interface", "P"],
  ["openStats", "HotkeyOpenStats", "interface", "K"],
  ["openInventory", "HotkeyOpenInventory", "interface", "I"],
  ["openBattle", "HotkeyOpenBattle", "interface", "B"],
  ["openVip", "HotkeyOpenVip", "interface", "Y"],
  ["openMap", "HotkeyOpenMap", "interface", "M"],
  ["openAbilities", "HotkeyOpenAbilities", "interface", "J"],
  ["openSkills", "HotkeyOpenSkills", "interface", "N"],
  ["openOutfit", "HotkeyOpenOutfit", "interface", "Minus"],
  ["openRank", "HotkeyOpenRank", "interface", "H"],   // (the ranking: ui/rank.js; the desktop's key H)
  ["logout", "HotkeyLogout", "interface", "L", "ctrl"],
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`castSpell${n}`, `HotkeyCastSpell${n}`, "spells", `Alpha${n}`]),
  ["openOptions", "HotkeyOpenOptions", null, "O"],
  ["rideMount", "HotkeyRideMount", null, "R", "ctrl"],   // (the ride key: ui/mountpanel.js; the desktop's own default, Ctrl+R, set apart from its list)
].map(([id, text, tab, key, mod = "none"]) => ({ id, text, tab, key, mod, listed: tab != null }));
// the keys a Rebind never takes (the desktop gives up on them: nothing changes): Escape, Enter, the arrows (the walk's
// own), the lock keys, the modifiers, the system keys
export const REFUSED = new Set(["Escape", "Enter", "NumpadEnter", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "NumLock",
  "CapsLock", "ScrollLock", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft",
  "MetaRight", "AltGraph", "ContextMenu", "PrintScreen", "Help"]);
export const ACTION = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));

const KEY = "og.keys";
function pageStorage() { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } }
// a key typed into a text field is the field's (the desktop skips its hotkeys while the chat or a window takes text)
const typing = (t) => !!t && (t.isContentEditable || (typeof t.tagName === "string" && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== "checkbox" && t.type !== "range"));
const heldMod = (ev, m) => (m === "ctrl" ? ev.ctrlKey : m === "shift" ? ev.shiftKey : m === "alt" ? ev.altKey : true);

export class KeyBindings {
  constructor(storage = pageStorage()) {
    this.storage = storage;
    this.b = new Map(ACTIONS.map((a) => [a.id, { key: a.key, mod: a.mod }]));
    this.tabs = new Set(TABS.map((t) => t.id));
    this.capturing = false;
    this.subs = new Set();
    try {
      const saved = JSON.parse(storage?.getItem(KEY) || "{}");
      for (const [id, v] of Object.entries(saved.keys || {})) {
        if (!this.b.has(id) || !v || !(v.key === null || CODE_OF[v.key]) || !MODS.includes(v.mod)) continue;
        this.b.set(id, { key: v.key, mod: v.mod });
      }
      if (Array.isArray(saved.tabs)) this.tabs = new Set(saved.tabs.filter((t) => TABS.some((x) => x.id === t)));
    } catch { /* (no storage, a broken value: the defaults) */ }
  }
  get(id) { return this.b.get(id); }
  on(f) { this.subs.add(f); return () => this.subs.delete(f); }
  save() {
    try { this.storage?.setItem(KEY, JSON.stringify({ keys: Object.fromEntries(this.b), tabs: [...this.tabs] })); } catch { /* (kept for this page) */ }
    for (const f of [...this.subs]) f();
  }
  // the key's label for a window button's tooltip, as the desktop's ("O", "Control+L"), or "" when unset
  label(id) {
    const b = this.b.get(id);
    if (!b?.key) return "";
    return b.mod === "none" ? b.key : `${MOD_NAMES[b.mod]}+${b.key}`;
  }
  // ---- the list's tabs (filters: each shows or hides its actions)
  tabShown(t) { return this.tabs.has(t); }
  showTab(t, on) { if (on) this.tabs.add(t); else this.tabs.delete(t); this.save(); }
  shown() { return ACTIONS.filter((a) => a.listed && this.tabs.has(a.tab)); }
  // ---- changes: -> {ok, why?, swapped?}
  rebind(id, code) {
    if (REFUSED.has(code)) return { ok: false, why: "refused" };
    const name = keyName(code);
    if (!name) return { ok: false, why: "unknown" };
    const me = this.b.get(id);
    if (!me) return { ok: false, why: "action" };
    const other = [...this.b].find(([o, v]) => o !== id && v.key === name && v.mod === me.mod);
    let swapped = null;
    if (other) { other[1].key = me.key; other[1].mod = me.mod; swapped = other[0]; }
    me.key = name;
    this.save();
    return { ok: true, swapped };
  }
  setMod(id, mod) {
    const me = this.b.get(id);
    if (!me || !MODS.includes(mod)) return { ok: false, why: "action" };
    if (me.key && [...this.b].some(([o, v]) => o !== id && v.key === me.key && v.mod === mod)) return { ok: false, why: "taken" };
    me.mod = mod;
    this.save();
    return { ok: true };
  }
  reset() {
    for (const a of ACTIONS) this.b.set(a.id, { key: a.key, mod: a.mod });
    this.save();
  }
  // ---- the handlers' question: does this key event fire the action?
  matches(ev, id) {
    if (this.capturing || !ev || typing(ev.target)) return false;
    const b = this.b.get(id);
    if (!b?.key || CODE_OF[b.key] !== codeOfEvent(ev)) return false;
    if (b.mod !== "none") return heldMod(ev, b.mod);
    // (None: not while a modifier is held that another action uses with this key)
    for (const [o, v] of this.b) if (o !== id && v.key === b.key && v.mod !== "none" && heldMod(ev, v.mod)) return false;
    return true;
  }
  // the action a key event fires (the one with the held modifier first, then None), or null
  actionOf(ev) {
    if (this.capturing || !ev || typing(ev.target)) return null;
    const name = keyName(codeOfEvent(ev));
    if (!name) return null;
    for (const [id, b] of this.b) if (b.key === name && b.mod !== "none" && heldMod(ev, b.mod)) return id;
    for (const [id, b] of this.b) if (b.key === name && b.mod === "none" && this.matches(ev, id)) return id;
    return null;
  }
  // the code a move action's key has now (the walk's held keys)
  codeOf(id) { const b = this.b.get(id); return b?.key ? CODE_OF[b.key] : null; }
}

// the page's one set of keys (the handlers and the Options window share it)
let shared = null;
export const keys = () => (shared ||= new KeyBindings());
