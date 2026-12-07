// Loot All and the loot lists on the page (world/loot.js holds the rules and the words):
// - the Loot All button under a loot window's cells (ui/inventory.js draws it and calls lootAll), and the keypad's +
//   (the desktop's Loot All key);
// - Ctrl + a click on an item: its options window (its name, ui/itemmenu.js's rows and hint lines); with Alt held, Add
//   to / Remove from the Blacklist and the Whitelist, as the desktop's. A touch screen has no Ctrl or Alt: the item's
//   sheet carries the two buttons (sheetButtons);
// - the Loot List window ("Loot Ignore List"): the two lists, each entry with its five rarity toggles, its icon and its
//   remove button, and the game's three hint lines. The desktop opens it from its options menu; here a menu button
//   (folded behind the menu on a phone) opens it;
// - the server's "You looted ..." line and the lists' own lines show as the central message, as the desktop's.
import { closeContainerRequest, lootContainerRequest } from "../net/itemrecs.js";
import { RARITY_FRAME, RARITY_TEXT } from "../world/market.js";
import { LootLists, MSG_LOOTED, RARITIES, TOGGLE_KEYS, firstLootWindow, hasLootAll, lootable, keyDecision, lootWords, fill,
  lootedParts, readLooted, richParts } from "../world/loot.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { isAltKey } from "../world/look.js";
import { settings } from "../world/options.js";

function safeStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export class LootUi {
  // root: the world's element; s: the GameSession; inv: ui/inventory.js's; toast(parts | text): the central message
  constructor(root, s, inv, { ui = {}, lang = "pt", toolbar = null, touch = false, toast = () => {}, storage = safeStorage() } = {}) {
    Object.assign(this, { root, s, inv, ui, lang, touch, toast });
    this.prefs = settings();   // (the Options: its Auto-press Loot All)
    this.lootHeld = null;   // (the Loot All key's code while held)
    this.W = lootWords(lang);
    this.lists = new LootLists(storage, "");
    this.sent = [];   // (the tests read the requests sent)
    this.alt = false;
    inv.loot = this;
    inv.dirty = true;   // (the loot windows' button)
    // the options window (Ctrl + click on an item)
    this.opts = document.createElement("div");
    this.opts.className = "loot-opts og-panel";
    this.opts.hidden = true;
    root.append(this.opts);
    // the Loot List window, and its button in the inventory's title bar (the Loot Bag's own picture; the page has no
    // options menu, where the desktop keeps it): one place at every screen size
    this.panel = document.createElement("div");
    this.panel.className = "lootlist-panel og-panel";
    this.panel.hidden = true;
    root.append(this.panel);
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "loot-button";
    this.button.title = this.W.UILootList;
    this.button.setAttribute("aria-label", this.W.UILootList);
    const pic = inv.icon?.(36) ? inv.iconEl(36, 1, false) : null;
    if (pic) this.button.append(pic); else this.button.textContent = this.W.UILootList;
    this.button.onclick = () => this.toggleList();
    const bar = inv.titlebar;
    if (bar) bar.insertBefore(this.button, bar.querySelector(".og-min")); else (toolbar || root).append(this.button);
    this.lists.on(() => { if (!this.panel.hidden) this.drawList(); });
    s.world.on((rec) => this.onRecord(rec));
    if (s.world.entered && s.world.me?.name) this.lists.use(LootLists.keyFor(s.world.me.name));
    // Alt (the left or the right one: AltGr on some layouts) shows the list rows while held, as the desktop's; a lone Alt
    // would open the browser's menu on Windows: kept away
    addEventListener("keydown", (ev) => {
      if (isAltKey(ev)) { ev.preventDefault(); if (!this.alt) { this.alt = true; this.drawOpts(); } return; }
      if (hotkeys().matches(ev, "lootAll")) { this.lootHeld = ev.code; if (!ev.repeat) { ev.preventDefault(); this.keyLoot(); } return; }
      if (ev.key === "Escape" && !this.opts.hidden) { this.closeOpts(); ev.preventDefault(); }
    });
    addEventListener("keyup", (ev) => { if (ev.code === this.lootHeld) this.lootHeld = null; if (isAltKey(ev)) { ev.preventDefault(); if (this.alt) { this.alt = false; this.drawOpts(); } } });
    addEventListener("blur", () => { if (this.alt) { this.alt = false; this.drawOpts(); } });
    // a press anywhere outside the options window closes it
    addEventListener("pointerdown", (ev) => { if (!this.opts.hidden && !this.opts.contains(ev.target)) this.closeOpts(); }, true);
  }

  onRecord(rec) {
    if (rec.type === "EnterGame") this.lists.use(LootLists.keyFor(rec.name ?? this.s.world.me?.name));
    if (rec.type === "Message" && rec.kind === MSG_LOOTED) {
      const looted = readLooted(rec.args);
      this.toast(lootedParts(looted, { lang: this.lang, name: (t) => this.inv.name(t), color: (r) => RARITY_TEXT[r] || RARITY_TEXT[0] }));
    }
    if (rec.type === "CloseContainer" || rec.type === "OpenContainer") this.closeOpts();
    // the Options' "Auto-press Loot All" (or the Loot All key held as it opens): a loot window takes its loot at once,
    // as its button would
    if (rec.type === "OpenContainer" && (this.prefs.get("autoPressLoot") || this.lootHeld)) {
      setTimeout(() => { const win = this.s.world.windows.get(rec.index); if (win && lootable(win)) this.lootAll(rec.index); }, 0);
    }
  }
  send(rec) { this.sent.push(rec); this.s.conn?.send([rec]); }

  // ---- Loot All
  // the button (or the key): the request with the lists for the window's items, then the window closes
  lootAll(index) {
    const win = this.s.world.windows.get(index);
    if (!win) return false;
    const [black, white] = this.lists.forWindow(win.items);
    this.send(lootContainerRequest(index, black, white));
    this.closeWindow(index);
    return true;
  }
  closeWindow(index) {
    this.send(closeContainerRequest(index));
    this.s.world.windows.delete(index);
    this.inv.scrolls?.delete(index);
    this.inv.dirty = true;
  }
  // the keypad's +: the first open loot window, if anything in it is worth taking
  keyLoot() {
    const f = firstLootWindow(this.s.world.windows);
    if (!f) return null;
    const free = this.s.world.me?.skills?.capacity ?? Infinity;
    const d = keyDecision(f.win, this.lists, this.inv.items, free);
    if (d === "loot") this.lootAll(f.index);
    else if (d === "close") this.closeWindow(f.index);
    else this.toast(this.W.MessageTooHeavy);
    return d;
  }

  // ---- the item options (Ctrl + click): its rows (ui/itemmenu.js adds the rotate rows and the hint lines)
  // where it goes, as the desktop's: beside a slot, 20 px off on the side with more room (its middle 15 px above the
  // slot's); for an item on the map (`ground`: its screen point), its lower left corner 40 px right of and 10 px above it
  showOpts(item, at, anchor, ground = null) {
    this.optItem = { item, at };
    this.drawOpts();
    this.opts.hidden = false;
    const r = this.root.getBoundingClientRect(), a = anchor?.getBoundingClientRect?.();
    const w = this.opts.offsetWidth, h = this.opts.offsetHeight;
    let x = (r.width - w) / 2, y = (r.height - h) / 2;
    if (a) {
      const cx = (a.left + a.right) / 2 - r.left, cy = (a.top + a.bottom) / 2 - r.top;
      x = cx < r.width / 2 ? a.right - r.left + 20 : a.left - r.left - 20 - w;
      y = cy - 15 - h / 2;
    } else if (ground) { x = ground.x - r.left + 40; y = ground.y - r.top - 10 - h; }
    x = Math.max(4, Math.min(x, r.width - w - 4));
    y = Math.max(4, Math.min(y, r.height - h - 4));
    this.opts.style.left = `${x}px`;
    this.opts.style.top = `${y}px`;
  }
  closeOpts() { this.optItem = null; this.opts.hidden = true; }
  drawOpts() {
    if (!this.optItem) return;
    const { item, at } = this.optItem, W = this.W, type = item.itemType;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const head = el("div", "loot-opts-head");
    const x = el("button", "og-x"); x.type = "button"; x.title = "×"; x.onclick = () => this.closeOpts();
    head.append(el("span", "loot-opts-title", this.inv.name(type)), x);
    const rows = [head];
    if (this.alt) {
      for (const which of ["black", "white"]) {
        const on = this.lists.has(which, type);
        const key = `Item${on ? "Remove" : "Add"}${which === "black" ? "Blacklist" : "Whitelist"}`;
        const b = el("button", "og-btn og-btn-small loot-opts-btn", W[key]); b.type = "button";
        b.dataset.list = which;
        b.onclick = () => { this.toggleEntry(which, type); this.closeOpts(); };
        rows.push(b);
      }
    }
    if (this.menu) rows.push(...this.menu.rows(item, at));
    const hints = this.menu ? this.menu.hints(item, at) : [W.ItemHoldAlt];
    if (hints.length) rows.push(el("div", "loot-opts-tip", hints.join("\n")));
    this.opts.replaceChildren(...rows);
  }
  // add or remove an entry, with the game's line about it
  toggleEntry(which, type) {
    const r = this.lists.toggle(which, type);
    const key = `ItemHas${r === "added" ? "Added" : "Removed"}${which === "black" ? "Blacklist" : "Whitelist"}`;
    this.toast(fill(this.W[key], this.inv.name(type)));
    return r;
  }
  // a touch screen's way: the two buttons in the item's sheet
  sheetButtons(item, close) {
    return ["black", "white"].map((which) => {
      const on = this.lists.has(which, item.itemType);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "og-btn og-btn-small loot-sheet-btn";
      b.dataset.list = which;
      b.textContent = this.W[`Item${on ? "Remove" : "Add"}${which === "black" ? "Blacklist" : "Whitelist"}`];
      b.onclick = () => { close(); this.toggleEntry(which, item.itemType); };
      return b;
    });
  }

  // ---- the Loot List window
  get listOpen() { return !this.panel.hidden; }
  toggleList(on = this.panel.hidden) { this.panel.hidden = !on; if (on) this.drawList(); }
  drawList() {
    const W = this.W;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const head = el("div", "lootlist-head");
    const x = el("button", "og-x"); x.type = "button"; x.title = "×"; x.onclick = () => this.toggleList(false);
    head.append(el("span", "lootlist-title", W.UILootIgnoreList), x);
    const cols = el("div", "lootlist-cols");
    for (const which of ["black", "white"]) {
      const col = el("div", "lootlist-col");
      col.dataset.list = which;
      const well = el("div", "lootlist-well og-well");
      for (const e of this.lists.list(which)) well.append(this.row(which, e));
      col.append(el("div", "lootlist-coltitle", which === "black" ? W.UIBlacklist : W.UIWhitelist), well);
      cols.append(col);
    }
    const tip = el("div", "lootlist-tip", W.UIIgnoreListInfo);
    const infos = el("div", "lootlist-infos");
    for (const k of ["UIBlacklistInfo", "UIWhitelistInfo"]) {
      const p = el("div", "lootlist-info");
      for (const part of richParts(W[k])) { const sp = el("span", null, part.text); if (part.color) sp.style.color = part.color; p.append(sp); }
      infos.append(p);
    }
    this.panel.replaceChildren(head, cols, tip, infos);
  }
  row(which, e) {
    const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
    const r = el("div", "lootlist-row");
    r.dataset.type = e.type;
    r.append(el("span", "lootlist-name", this.inv.name(e.type)));
    const rar = el("span", "lootlist-rars");
    for (let i = 0; i < RARITIES; i++) {
      const t = el("button", `lootlist-rar${e.flags & (1 << i) ? " off" : ""}`);
      t.type = "button";
      t.dataset.rarity = i;
      t.style.setProperty("--rar", RARITY_FRAME[i]);
      t.title = this.W[TOGGLE_KEYS[i]];
      t.setAttribute("aria-label", this.W[TOGGLE_KEYS[i]]);
      t.setAttribute("aria-pressed", e.flags & (1 << i) ? "false" : "true");
      t.onclick = () => this.lists.flip(which, e.type, i);
      rar.append(t);
    }
    r.append(rar, this.inv.iconEl(e.type, 1, false));
    const x = el("button", "og-x lootlist-remove"); x.type = "button"; x.title = "×";
    x.onclick = () => this.lists.remove(which, e.type);
    r.append(x);
    return r;
  }
}
