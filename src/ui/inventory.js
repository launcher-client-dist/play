// The inventory on the page, in the game's pieces (the assets' ui/: its panel and slot sprites, its pixel font, the
// items' own icons and names), as the desktop's separate windows in the side column (ui/sidecol.js): the Inventory
// window (the paper doll's ten slots, Faith and Cap), and each container the server opens (the backpack, a bag in it, a
// corpse, a chest) in a window of its own under it, each with its own minimize and close. The top bar's Inventory button
// and the I key open and close the equipment alone, as the desktop's: the backpack opens by using its slot (a right
// click, a phone's double tap or its sheet's Use), and the bags stay open when the equipment closes. Items move by
// dragging (a slot, a window, the ground: the server's nine moves, world/items.js); Ctrl moves one of a stack, Shift
// half, digits typed while dragging the amount (the desktop's split); a right-click uses an item (eat, drink, open a
// bag); with the depot open a Shift-click is the quick move (bag <-> depot). The depot's two windows (world/depot.js) sit
// in a panel of their own.
// On a touch screen (pointerType "touch"): a drag moves; a tap with a trade open puts the item in the offer, with the
// depot open it is the quick move; otherwise a tap holds the item and the next tap on a slot, a window, a cell or the
// bag button puts it there (ui/tapmove.js: the rules); a double tap uses it; a long press opens the item's sheet (its
// name, count, the amount to split, Use, Equip, Move to backpack, Drop, Choose where: ui/itemsheet.js). A stack asks how
// many before a tap's move. Every tap on an item goes through `tapItem` (one place to change what a tap does).
import { SLOTS, SLOT_BACKPACK, itemName, moveCount, moveRequest, useRequest, weightLine, freeWindow, countText, groundSpot, dragInReach, TOO_FAR } from "../world/items.js";
import { closeContainerRequest, upClickContainer } from "../net/itemrecs.js";
import { isDepot, isDepotWindow, dropSlot, cellsOf, quickTarget, inboxLine, dockRows, shownRows } from "../world/depot.js";
import { ItemSheet, TOUCH_HOLD_MS, DOUBLE_TAP_MS } from "./itemsheet.js";
import { RARITY_FRAME } from "../world/market.js";
import { itemRunes } from "../world/runes.js";
import { runePips } from "./runepips.js";
import { revealScroll } from "./reveal.js";
import { hasLootAll, lootable, ON_MAP } from "../world/loot.js";
import { openPlace, anchorBox, MapWindows, ITEM_MIDDLE } from "./anchorwin.js";
import { fireDrop } from "../world/craft.js";
import { toSide, SidePlaces, columnAt, zoneWidth, loadSides, saveSides } from "./sidecol.js";
import { isIconized } from "./menu.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { OPEN_REACH } from "../world/itemopts.js";
import { faithShown, FAITH_COLOR, FAITH_GREEN } from "../world/faith.js";
import { TOUCH } from "./device.js";
import { isBag } from "../world/lootpick.js";
import { Movable, layoutStore, orientationOf } from "./movable.js";   // (the layout edit: ui/panellayout.js)
import { TAP_WORDS, tapMoves, tapOnItem, tapOnPlace, asksCount, promptSpot, PROMPT_HARD, PROMPT_SOFT, feetOf } from "./tapmove.js";
import { wordsFor } from "./words.js";

const PX = 2;          // a sprite pixel on the screen
// A stack's count in its slot, as the desktop draws it: the window title's letters at the interface's own scale (a
// letter's pixel is a sprite pixel: digits 7 sprite pixels tall), white with a dark outline; their right edge on the
// slot's inner right edge, their foot one sprite pixel above its inner bottom. The item's box is the 16 sprite pixels in
// the middle of the slot's 20, so that is 2 sprite pixels right of the box and 1 under it (plus the outline's pixel).
export const COUNT = { font: "ApogeaLong", scale: PX, right: -(2 * PX + 1), bottom: -(PX + 1) };
const CELL = 40;       // a slot's size in CSS pixels
const SLOT_LABEL = { necklace: ["Colar", "Necklace", "Collar", "项链"], head: ["Cabeça", "Head", "Cabeza", "头部"], backpack: ["Mochila", "Backpack", "Mochila", "背包"],
  left: ["Mão esq.", "Left hand", "Mano izq.", "左手"], body: ["Corpo", "Body", "Cuerpo", "身体"], right: ["Mão dir.", "Right hand", "Mano der.", "右手"], ring: ["Anel", "Ring", "Anillo", "戒指"],
  legs: ["Pernas", "Legs", "Piernas", "腿部"], ammo: ["Munição", "Ammo", "Munición", "弹药"], feet: ["Pés", "Feet", "Botas", "脚部"] };
const LANG_IX = { pt: 0, en: 1, es: 2, zh: 3 };
// the small layout (style.css: 520 px wide, or 500 px tall sideways): on a touch screen the containers float as windows a
// finger moves (ui/movable.js); a bigger touch screen and every mouse layout keep the side column
const PHONE_QUERY = "(max-width: 520px), (max-height: 500px) and (orientation: landscape)";
const floatLayout = () => TOUCH && typeof matchMedia === "function" && matchMedia(PHONE_QUERY).matches;
// what a new floating window keeps clear of: the equipment, the bars and buttons, the other panels
const AVOID = [".equip-win:not([hidden])", ".hotbar", ".dock", ".stick", ".hud-me", ".hud-mapbox", ".battle-panel", ".depot-panel:not([hidden])", ".shop-panel", ".trade-panel", ".toolbar", ".spell-bar"];

// The container window's scrollbar (the desktop's): a thumb in the track at the well's right edge, shown only when the
// cells overflow their five rows. The thumb's height is the visible share of the list (never under 11 interface pixels,
// the sprite's two edges); it follows the list's scroll and can be dragged, and a press on the track pages toward it.
// The list itself still scrolls by wheel and by touch.
function bindScrollbar(grid, rail, memory, key) {
  const thumb = rail.firstChild;
  const sync = () => {
    const ch = grid.clientHeight, sh = grid.scrollHeight, over = ch > 0 && sh > ch + 1;
    rail.style.display = over ? "block" : "none";
    if (!over) return;
    const H = rail.clientHeight, u = rail.clientWidth / 7;
    const th = Math.min(H, Math.max(11 * u, (H - 4 * u) * (ch / sh) + 4 * u));
    const p = grid.scrollTop / (sh - ch);
    thumb.style.height = `${th}px`;
    thumb.style.transform = `translateY(${Math.max(0, Math.min(1, p)) * (H - th)}px)`;
  };
  grid.addEventListener("scroll", () => { memory.set(key, grid.scrollTop); sync(); });
  grid.addEventListener("og-restore", () => { grid.scrollTop = memory.get(key) || 0; sync(); });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(sync).observe(grid);
  let drag = null;
  thumb.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault(); ev.stopPropagation();
    thumb.setPointerCapture(ev.pointerId);
    drag = { y: ev.clientY, top: grid.scrollTop };
  });
  thumb.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const room = rail.clientHeight - thumb.offsetHeight, span = grid.scrollHeight - grid.clientHeight;
    if (room > 0) grid.scrollTop = drag.top + ((ev.clientY - drag.y) / room) * span;
  });
  const end = () => { drag = null; };
  thumb.addEventListener("pointerup", end); thumb.addEventListener("pointercancel", end);
  rail.addEventListener("pointerdown", (ev) => {
    if (ev.target !== rail || ev.button !== 0) return;
    ev.preventDefault();
    const above = ev.clientY < thumb.getBoundingClientRect().top;
    grid.scrollTop += (above ? -1 : 1) * grid.clientHeight;
  });
}

export class Inventory {
  // root: the world's element; view: view/scene.js; s: the GameSession; ui: loadUi()'s (sprites, font, items, itemIcon)
  // cellAt(x, z): the walk grid's cell (a drop's height: world/items.js groundSpot)
  constructor(root, view, s, ui, { lang = "pt", T = {}, standable = null, STAND = 0.8, cellAt = null } = {}) {
    Object.assign(this, { root, view, s, ui, lang, T, standable, STAND, cellAt });
    this.items = ui.items || {};
    this.open = false;
    this.drag = null;      // {from, item, count, ghost, x0, y0, moved}
    this.sent = [];        // (the tests read the requests sent)
    // the top bar's Inventory button (the desktop's helmet, ui/menu.js; until the icons come, or on an atlas without it, the
    // equipped backpack's icon; a phone: the side column's square, ui/dock.js); the I key does the same
    // (the look: style.css's components by class, as every window of the page: .og-panel, .og-window, .og-well, .og-slot)
    this.button = document.createElement("button");
    this.button.className = "inv-button og-slot";
    this.button.type = "button";
    this.button.title = T.inventory || "Inventário (I)";
    this.button.addEventListener("click", () => this.toggle());
    (root.querySelector?.(".toolbar") || root).append(this.button);
    // a phone's bag button (the side column, ui/dock.js; a bigger screen has none): the backpack's window opened or closed
    // in one tap (the equipment's button opens the paper doll, where the backpack slot needs a use of its own)
    this.bagButton = document.createElement("button");
    this.bagButton.className = "bag-button og-slot";
    this.bagButton.type = "button";
    this.bagButton.title = SLOT_LABEL.backpack[LANG_IX[lang] ?? 1];
    this.bagButton.setAttribute?.("aria-label", this.bagButton.title);
    // (a tap that put a held item into the backpack opens nothing)
    this.bagButton.addEventListener("click", () => { if (this.bagTapped) { this.bagTapped = false; return; } this.toggleBackpack(); });
    root.append(this.bagButton);
    // a touch screen's held item (a tap picked it; the next tap places it): {item, at, since}, and its hint line
    this.held = null;
    this.TW = wordsFor(TAP_WORDS, lang);
    this.hint = document.createElement("div");
    this.hint.className = "item-held og-panel";
    this.hint.hidden = true;
    const hintText = document.createElement("span");
    hintText.textContent = this.TW.hint;
    const hintX = document.createElement("button");
    hintX.type = "button"; hintX.className = "og-btn og-btn-small"; hintX.textContent = this.TW.cancel;
    hintX.onclick = () => this.letGo();
    this.hint.append(hintText, hintX);
    root.append(this.hint);
    // the panel: the Inventory window (the doll, Faith and Cap) and the container windows under it, in the side column
    // (a desktop: no box of its own, its two parts take their places among the column's windows; a phone: one box)
    this.panel = document.createElement("div");
    this.panel.className = "inv-panel og-panel";
    this.panel.hidden = true;
    toSide(root, this.panel);
    this.equip = document.createElement("div");
    this.equip.className = "equip-win";
    this.equip.hidden = true;
    this.equip.dataset.side = "equipment";
    this.doll = document.createElement("div");
    this.doll.className = "inv-doll";
    this.stats = document.createElement("div");
    this.stats.className = "inv-stats";
    this.scrolls = new Map();   // each open window's scroll position, kept while the window is drawn again
    this.folded = new Set();    // the windows minimized (their index), kept while they are drawn again
    this.wins = document.createElement("div");
    this.wins.className = "inv-windows";
    this.wins.dataset.side = "containers";
    // the title bar, as the desktop's: its icon, "Inventory", the close button
    this.titlebar = document.createElement("div");
    this.titlebar.className = "inv-titlebar";
    const tIcon = document.createElement("span"); tIcon.className = "og-icon";
    const tTitle = document.createElement("span"); tTitle.className = "inv-title";
    tTitle.append(ui.font.text(T.inventoryTitle || ({ pt: "Inventário", es: "Inventario", en: "Inventory", zh: "背包" }[lang] || "Inventory"), { font: "ApogeaLong", scale: 1, color: [255, 236, 170] }));
    const tMin = document.createElement("button"); tMin.className = "og-min"; tMin.type = "button"; tMin.title = { pt: "Minimizar", es: "Minimizar", en: "Minimize", zh: "最小化" }[lang] || "Minimize";
    tMin.onclick = () => this.equip.classList.toggle("inv-min");   // (the doll and its line fold away: the title bar stays, the windows under it move up)
    const tX = document.createElement("button"); tX.className = "og-x"; tX.type = "button"; tX.title = T.close || "Fechar"; tX.onclick = () => this.toggle(false);
    this.titlebar.append(tIcon, tTitle, tMin, tX);
    this.equip.append(this.titlebar, this.doll, this.stats);
    this.panel.append(this.equip, this.wins);
    // a phone: the containers float in a layer of their own, each placed at the side and moved by its title bar
    this.float = document.createElement("div");
    this.float.className = "inv-float";
    root.append(this.float);
    this.layoutStore = layoutStore();
    this.movable = new Movable({ layer: this.float, store: this.layoutStore, orientation: () => orientationOf(innerWidth, innerHeight),
      avoid: () => this.avoidRects(), soft: () => this.characterRects(), side: () => (innerWidth > innerHeight ? "left" : "right") });
    this.floatOrient = this.movable.orientation();
    addEventListener("resize", () => { const o = this.movable.orientation(), turned = o !== this.floatOrient; this.floatOrient = o; this.movable.reclamp(turned); this.dirty = true; });
    // a desktop: the containers that no longer fit the side column, in a second column at the screen's left edge under the
    // top bar, as the desktop's (its right column full, the next windows open on the left)
    this.leftWins = document.createElement("div");
    this.leftWins.className = "inv-windows-left";
    this.leftWins.hidden = true;
    root.append(this.leftWins);
    // a desktop: a container that lies in the world (a loot bag, a barrel, a chest) opens on the thing itself and stays
    // on it, as the desktop's (ui/anchorwin.js); at most two, the oldest closing
    this.anchored = document.createElement("div");
    this.anchored.className = "inv-anchored";
    root.append(this.anchored);
    this.openAt = new Map();          // a window's index -> where the thing asked to open lies
    this.mapWins = new MapWindows();
    // a desktop: the Inventory and the container windows are moved between the two columns by their title bars, as the
    // desktop's (ui/sidecol.js); the strip that lights up under the pointer
    this.places = new SidePlaces(loadSides());
    this.winDrag = null;   // {key, pid, x0, y0, dx, dy, w, moved}
    this.dropStrip = document.createElement("div");
    this.dropStrip.className = "side-drop";
    this.dropStrip.hidden = true;
    root.append(this.dropStrip);
    // the depot's panel: the depot and the inbox windows (world/depot.js), beside the inventory
    this.depotPanel = document.createElement("div");
    this.depotPanel.className = "depot-panel og-panel";
    this.depotPanel.hidden = true;
    root.append(this.depotPanel);
    // the Market's Depot tab (ui/market.js, its docked layout): the depot's window drawn in the tab's left pane; its right
    // pane lists the open bags as rows, each with every one of its cells (10 a line): the character's backpack and the
    // bags open in it first, in the character's order (world/depot.js dockRows; a bag inside another right after it,
    // indented), then, under their own label, the bags opened from the depot. While the tab shows, the character's bags
    // are there and not in the side column. A row's arrow folds it (the bags inside it fold with it; kept by bag for the
    // session, through closing and opening again); its X closes the bag. Everything else stays where it is (the inbox's
    // window in the depot's panel). A bag right-clicked in the depot opens in a new window, docked on the right; one
    // right-clicked inside a docked bag opens in that window (its path in the title, its up going back); a docked bag of
    // the depot itself has no up. A click on an item of the depot or of a bag opened from it (no Shift, Ctrl or Alt; a
    // finger's tap) picks it for the strip. While an item is dragged over a row, the row and the cell under the pointer
    // are lit.
    this.dockL = document.createElement("div");
    this.dockL.className = "dock-wins dock-left";
    this.dockR = document.createElement("div");
    this.dockR.className = "dock-wins dock-right mk-scroll";
    this.dock = null;          // {pick(item), picked: item id or null, onDraw(), onBag()} while the Depot tab shows
    this.docked = new Map();   // a docked bag's window index -> its path [{id, type}] (the bag first, then those opened in it)
    this.dockShown = new Set();   // the windows drawn in the tab's panes now (none in the side column)
    this.dockFolded = new Set();  // the bags (item ids) folded in the tab's right pane
    this.titles = new Map();   // window index -> a title the server named (the inbox's OGINB1 line)
    this.sheet = new ItemSheet(root, this, { lang, T });
    this.slotEls = new Map();
    this.slotKey = new Map(SLOTS.map(([slot, key]) => [slot, key]));
    for (const [slot, key, row, col] of SLOTS) {
      const el = document.createElement("div");
      el.className = "inv-slot og-slot";
      el.dataset.slot = slot;
      el.style.gridRow = row + 1;
      el.style.gridColumn = col + 1;
      el.title = SLOT_LABEL[key][LANG_IX[lang] ?? 1];
      this.doll.append(el);
      this.slotEls.set(slot, el);
    }
    addEventListener("keydown", (ev) => {
      if (ev.target instanceof HTMLInputElement) return;
      if (hotkeys().matches(ev, "openInventory")) { this.toggle(); ev.preventDefault(); }
    });
    // drags: from a slot or a window (pointerdown on an item), or from the ground (on the canvas over an item)
    for (const el of [this.panel, this.leftWins, this.depotPanel, this.float, this.anchored, this.dockL, this.dockR]) {
      el.addEventListener("pointerdown", (ev) => this.down(ev));
      el.addEventListener("contextmenu", (ev) => this.rightClick(ev));
    }
    // digits typed while dragging a stack: the amount moved (the desktop's "type the amount on your keyboard")
    addEventListener("keydown", (ev) => this.typeAmount(ev), true);
    view.canvas.addEventListener("pointerdown", (ev) => this.downGround(ev), true);
    view.canvas.addEventListener("contextmenu", (ev) => this.rightClickGround(ev));
    // a click that ends a drag is no walk or attack
    view.canvas.addEventListener("click", (ev) => { if (this.justDragged) { ev.stopImmediatePropagation(); this.justDragged = false; } }, true);
    addEventListener("pointermove", (ev) => this.move(ev));
    addEventListener("pointerup", (ev) => this.up(ev));
    addEventListener("pointercancel", (ev) => { if (this.drag && (this.drag.pid == null || ev.pointerId === this.drag.pid)) this.cancelDrag(); if (this.winDrag && ev.pointerId === this.winDrag.pid) this.winEnd(null); });
    // while an item is held: a tap on a place with no item (an empty slot or cell, a window, the bag button) puts it there,
    // a tap off the windows lets go (taps on items go through `tapItem`)
    addEventListener("pointerdown", (ev) => this.heldDown(ev), true);
    addEventListener("pointerup", (ev) => this.heldUp(ev), true);
    s.world.on((rec) => {
      if (["UpdateInventory", "OpenContainer", "CloseContainer", "ContainerAdd", "ContainerRemove", "ContainerUpdate", "UpdateStats", "EnterGame", "ItemRunes", "FaithReserve"].includes(rec.type)) this.dirty = true;
      const line = inboxLine(rec);
      if (line) { if (line.title) this.titles.set(line.index, line.title); else this.titles.delete(line.index); this.dirty = true; }
      // (a container opened, a corpse, a bag, a chest, the depot: its own window, the equipment left as it is, as the
      // desktop's: its I and the depot's chest open nothing else)
      if (rec.type === "OpenContainer" && isDepot(rec)) { this.depotOpenedAt = Date.now(); this.letGo(); }   // (a tap is the quick move from now on)
      if (rec.type === "CloseContainer") { this.folded.delete(rec.index); this.sheet.closeCount(); }
      if (rec.type === "OpenContainer" || rec.type === "CloseContainer") this.sheet.close();
    });
    this.dirty = true;
  }

  name(type) { return itemName(this.items, type, this.lang); }
  icon(type, count = 1) { return this.items[String(type)]?.icon ? this.ui.itemIcon(type, count) : null; }

  // the Inventory window (the equipment) open or closed; the container windows stay as they are (the desktop's I)
  toggle(on = !this.open) {
    this.open = on;
    this.equip.hidden = !on;
    this.button.classList.toggle("on", !!on);
    this.showPanel();
    this.dirty = true;
  }
  // the backpack's window, when it is not open yet (an NPC's shop shows what we carry): the use of its slot
  openBackpack() {
    const bag = this.s.world.inventory.get(SLOT_BACKPACK);
    if (bag && ![...this.s.world.windows.values()].some((w) => w.containerId === bag.itemId)) this.use({ kind: "slot", slot: SLOT_BACKPACK }, bag);
  }
  // the bag button's tap: the backpack's window closed when open, else opened (the server opens it, as the slot's use)
  backpackWindow() {
    const bag = this.s.world.inventory.get(SLOT_BACKPACK);
    return bag ? [...this.s.world.windows].find(([, w]) => w.containerId === bag.itemId)?.[0] ?? null : null;
  }
  toggleBackpack() {
    const index = this.backpackWindow();
    if (index == null) { this.openBackpack(); return; }
    this.send(closeContainerRequest(index));
    this.s.world.windows.delete(index); this.scrolls.delete(index); this.folded.delete(index); this.dirty = true;   // (as its window's X: the server answers nothing)
  }
  // how many container windows are open (the depot's two are in their own panel)
  bagWindows() { return [...this.s.world.windows].filter(([i, w]) => !isDepotWindow(w) && !this.dockShown.has(i)).length; }
  // the column's part shown while the equipment or a container window is
  showPanel() {
    const bags = this.bagWindows(), fl = floatLayout();
    this.panel.hidden = !(this.open || (bags && !fl));
    this.panel.classList.toggle("has-bags", bags > 0);   // (a depot or a trade open with a bag open: the doll folds away, as before)
    this.root.classList.toggle("inv-floating", fl);
  }
  // a touch phone: the containers float and the panels can be arranged (ui/panellayout.js)
  floating() { return floatLayout(); }
  // the layer's rects of what a floating window keeps clear of, and the character's box (soft: only when nothing else fits)
  avoidRects() {
    const o = this.float.getBoundingClientRect(), out = [];
    for (const sel of AVOID) for (const e of this.root.querySelectorAll(sel)) {
      if (e.hidden || this.float.contains(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) out.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
    }
    return out;
  }
  characterRects() {
    try {
      const me = this.s.walker?.predicted?.() || this.s.world.pos, o = this.float.getBoundingClientRect(), r = this.root.getBoundingClientRect();
      if (!me) return [];
      const p = this.view.project(me.x, me.y, me.z);
      return [{ x: p.x + r.left - o.left - 50, y: p.y + r.top - o.top - 70, w: 100, h: 110 }];
    } catch { return []; }
  }

  // a window the server just opened is brought into the panel's visible part (the panel is short on a phone held sideways:
  // the bag lies below the doll, past its foot, where a touch hits the world behind it)
  revealOpened(els) {
    const now = new Set(els.map((e) => e.dataset.window));
    const fresh = els.find((e) => !this.seenWins?.has(e.dataset.window));
    this.seenWins = now;
    if (!fresh || this.panel.hidden) return;
    // (what scrolls: a phone's panel; a desktop's side column, the panel being no box there)
    const box = fresh.parentElement === this.leftWins ? this.leftWins
      : typeof getComputedStyle === "function" && getComputedStyle(this.panel).display === "contents" ? (this.panel.parentElement || this.wins) : this.panel;
    const pr = box.getBoundingClientRect(), br = fresh.getBoundingClientRect();
    const viewTop = pr.top + box.clientTop;
    box.scrollTop = revealScroll({ viewTop, viewBottom: viewTop + box.clientHeight, boxTop: br.top, boxBottom: br.bottom,
      scrollTop: box.scrollTop, scrollMax: box.scrollHeight - box.clientHeight });
  }

  send(rec) { this.sent.push(rec); this.s.conn.send([rec]); }
  // a right-click use; an item lying on the map (a corpse's bag, a bag on the ground) is used from next to it, as the
  // desktop: farther than OPEN_REACH the player walks there first, then it goes out (no route: the game's "Too far away.")
  use(at, item) {
    const me = this.s.walker?.predicted?.() || this.s.world.pos;
    if (at?.kind === "ground" && me && Math.hypot(me.x - at.pos.x, me.z - at.pos.z) > OPEN_REACH) {
      const then = (near) => near ? this.send(useRequest(at, item, freeWindow(this.s.world.windows)))
        : this.onTooFar?.(TOO_FAR[this.lang] || TOO_FAR.en);
      if (!this.menu?.walkTo?.(item, at, then)) this.onTooFar?.(TOO_FAR[this.lang] || TOO_FAR.en);
      return;
    }
    // (a bag inside a docked bag opens in that same window; anywhere else, a bag opens in a free one)
    const inPlace = !!this.dock && at.kind === "window" && this.docked.has(at.index) && this.items[String(item.itemType)]?.bag > 0;
    this.send(useRequest(at, item, inPlace ? at.index : freeWindow(this.s.world.windows)));
  }
  // ---- the Market's Depot tab
  setDock(d) {
    if (!d === !this.dock) { if (d) this.dock = d; return; }
    this.dock = d;
    if (!d) { this.docked.clear(); this.dockShown.clear(); this.dockL.replaceChildren(); this.dockR.replaceChildren(); }
    this.dirty = true;
  }
  // an item a click picks for the strip: in the docked depot or a docked bag
  dockPicks(at) {
    if (!this.dock || at.kind !== "window") return false;
    return this.docked.has(at.index) || isDepot(this.s.world.windows.get(at.index));
  }
  // "Drop on ground" (the Market's strip): the picked item where it lies now, in the depot or a bag opened from it ({at,
  // item}), else null; and its drop: what a drag of it onto the character's own cell sends (`count` of a stack, kept
  // within 1..the stack). The server decides as for the drag.
  dockDropItem(id) {
    if (!this.dock || id == null) return null;
    for (const [index, win] of this.s.world.windows) {
      if (!this.dockPicks({ kind: "window", index })) continue;
      const slot = (win.items || []).findIndex((it) => it && it.itemId === id);
      if (slot >= 0) return { at: { kind: "window", index, slot }, item: win.items[slot] };
    }
    return null;
  }
  dockDrop(id, count = 1) {
    const f = this.dockDropItem(id), to = f && feetOf(this.feet(), this.cellAt);
    if (!to) return false;
    return this.moveTo(f.at, f.item, to, Math.max(1, Math.min(count, f.item.count ?? 1)));
  }
  // the depot's window index, and the docked bags brought up to date (the closed ones gone, the newly opened ones whose
  // bag lies in the depot or in a docked bag added, each one's path where its window shows now); null: no depot open
  dockedWindows(w) {
    const wins = [...w.windows].sort((a, b) => a[0] - b[0]);
    const depot = wins.find(([, x]) => isDepot(x));
    if (!depot) { this.docked.clear(); return null; }
    for (const i of [...this.docked.keys()]) if (!w.windows.has(i)) this.docked.delete(i);
    const held = new Set(), see = (win) => { for (const it of win.items) if (it) held.add(it.itemId); };
    see(depot[1]);
    for (const i of this.docked.keys()) see(w.windows.get(i));
    let grew = true, added = false;
    while (grew) {
      grew = false;
      for (const [i, win] of wins) {
        if (isDepotWindow(win) || this.docked.has(i) || !held.has(win.containerId)) continue;
        this.docked.set(i, [{ id: win.containerId, type: win.itemType }]);
        see(win); grew = added = true;
      }
    }
    for (const [i, path] of this.docked) {
      const win = w.windows.get(i), k = path.findIndex((p) => p.id === win.containerId);
      if (k >= 0) path.length = k + 1; else path.push({ id: win.containerId, type: win.itemType });
    }
    if (added) this.dock?.onBag?.();
    return depot[0];
  }
  // the picked item ringed where it shows in the docked windows of the depot's (the depot and the bags opened from it, as a
  // pick is: never in the character's rows, nor in a folded row's hidden cells)
  markPicked() {
    for (const e of [...this.dockL.querySelectorAll(".dock-picked"), ...this.dockR.querySelectorAll(".dock-picked")]) e.classList.remove("dock-picked");
    const id = this.dock?.picked;
    if (id == null) return;
    for (const e of [...this.dockL.querySelectorAll(`.inv-item[data-item="${id}"]`), ...this.dockR.querySelectorAll(`.inv-item[data-item="${id}"]`)])
      if (!e.closest?.(".dock-char, .inv-folded")) e.parentElement?.classList.add("dock-picked");
  }
  // while an item is dragged over a row of the tab's right pane: that row lit, and the cell under the pointer ringed;
  // (x, y) the pointer (none: where it was last, after the rows were drawn again; null: the drag ended)
  markDrop(x, y) {
    if (x !== undefined) this.dropAt = x == null || !this.dock ? null : { x, y };
    for (const e of this.dockR.querySelectorAll(".dock-drop, .dock-drop-cell")) e.classList.remove("dock-drop", "dock-drop-cell");
    const p = this.dropAt;
    if (!p || typeof document.elementFromPoint !== "function") return;
    const el = document.elementFromPoint(p.x, p.y), row = el?.closest?.(".dock-row");
    if (!row || !this.dockR.contains(row)) return;
    row.classList.add("dock-drop");
    el.closest("[data-wslot]")?.classList.add("dock-drop-cell");
  }

  // ---- drawing (each frame when something changed)
  // every request that opens a window says where its thing lies (whoever sends it: a bag's click, a barrel's, a chest's)
  tapOpens() {
    const c = this.s.conn;
    if (!c || c === this.tapped || typeof c.send !== "function") return;
    this.tapped = c;
    const send = c.send.bind(c);
    c.send = (recs) => { for (const r of recs || []) { const o = openPlace(r); if (o) this.openAt.set(o.index, o.pos); } return send(recs); };
  }
  // a world container's place on the screen: the ground item itself while it lies there, else where its use was sent
  anchorOf(index, win) {
    const it = this.s.world.items.get(win.containerId), at = it ? { x: it.pos.x, y: it.pos.y - ITEM_MIDDLE, z: it.pos.z } : this.openAt.get(index);
    if (!at) return null;
    try { const p = this.view.project(at.x, at.y, at.z); return Number.isFinite(p?.x) && Number.isFinite(p?.y) ? p : null; } catch { return null; }
  }
  // each frame: the world containers' windows on their things (one being carried by its title follows the pointer)
  placeAnchored() {
    if (!this.anchored.firstChild) return;
    const rr = this.root.getBoundingClientRect();
    for (const e of this.anchored.children) {
      if (e.classList.contains("side-carried")) continue;
      const index = +e.dataset.window, win = this.s.world.windows.get(index), p = win && this.anchorOf(index, win);
      if (!p) { if (!e.style.left) Object.assign(e.style, { left: `${Math.round(rr.width / 2 - e.offsetWidth / 2)}px`, top: `${Math.round(rr.height / 2 - e.offsetHeight)}px` }); continue; }
      const body = e.querySelector(".inv-body"), above = body ? body.offsetTop + body.offsetHeight : e.offsetHeight;
      const b = anchorBox(p, e.offsetWidth, above, { w: rr.width, h: rr.height });
      if (e.style.left !== `${b.left}px`) e.style.left = `${b.left}px`;
      if (e.style.top !== `${b.top}px`) e.style.top = `${b.top}px`;
    }
  }
  draw() {
    this.tapOpens();
    this.drawPanels();
    this.placeAnchored();
  }
  drawPanels() {
    const w = this.s.world;
    const bag = w.inventory.get(SLOT_BACKPACK);
    // (the button's own icon until the menu's icon takes its place: ui/menu.js)
    if (!isIconized(this.button)) {
      const t = String(bag ? bag.itemType : 9);
      if (this.button.dataset.bagType !== t) { this.button.dataset.bagType = t; this.button.replaceChildren(this.iconEl(+t, 1, false)); }
    }
    // the bag button: the equipped backpack's own icon, lit while its window is open; none without a backpack
    const bt = bag ? String(bag.itemType) : "";
    if (this.bagButton.dataset.bagType !== bt) { this.bagButton.dataset.bagType = bt; this.bagButton.replaceChildren(...(bag ? [this.iconEl(+bt, 1, false)] : [])); this.bagButton.hidden = !bag; }
    this.bagButton.classList.toggle("on", this.backpackWindow() != null);
    const depotOpen = [...w.windows.values()].some(isDepotWindow);
    if (this.dock && !this.dockSeen) { this.dockSeen = true; this.dirty = true; }
    else if (!this.dock && this.dockSeen) this.dockSeen = false;
    if (!depotOpen && !this.depotPanel.hidden) this.depotPanel.hidden = true;
    this.root.classList.toggle("depot-open", depotOpen);   // (a phone shows the bag alone beside the depot: style.css)
    // (a desktop: the room in the side column changed, the minimap or the Battle List opened or folded, the window resized:
    // the containers placed again between the two columns)
    if (!this.dirty && this.leftWins && !this.panel.hidden && this.wins.childElementCount + this.leftWins.childElementCount) {
      const col = this.panel.parentElement;
      const sig = `${innerHeight}|${[...(col?.children || [])].filter((c) => c !== this.panel).map((c) => (c.hidden ? 0 : c.offsetHeight)).join(",")}|${this.equip.hidden ? 0 : this.equip.offsetHeight}`;
      if (sig !== this.roomSig) { this.roomSig = sig; this.dirty = true; }
    }
    // a phone: a panel that opens (the equipment, the depot, a shop, a trade) takes the floating windows off its place
    if (this.float.firstChild) {
      const sig = [".equip-win", ".depot-panel", ".shop-panel", ".trade-panel"].map((s) => (this.root.querySelector(`${s}:not([hidden])`) ? 1 : 0)).join("");
      if (sig !== this.panelSig) { const grew = this.panelSig != null && [...sig].some((c, i) => c === "1" && this.panelSig[i] === "0"); this.panelSig = sig; if (grew) { this.dirty = true; this.dodgePending = true; } }
    }
    if (!this.dirty) return;
    this.dirty = false;
    // the Market's Depot tab: the depot's window, and the rows of its right pane (the character's bags, then the depot's)
    const dockAt = this.dock ? this.dockedWindows(w) : null;
    const rows = dockAt != null ? dockRows(w.windows, { backpackId: bag?.itemId ?? null, docked: this.docked }) : [];
    const rowOf = new Map(rows.map((r) => [r.index, r]));
    this.dockShown = new Set(dockAt != null ? [dockAt, ...rowOf.keys()] : []);
    this.showPanel();
    for (const [slot, el] of this.slotEls) {
      const it = w.inventory.get(slot);
      // an empty slot shows the game's faint silhouette of what goes there (the atlas's; none on an older assets site)
      const ghost = it ? null : this.ui.icon?.("slots", this.slotKey.get(slot));
      el.classList.toggle("empty", !it);
      el.replaceChildren(...(it ? [this.itemEl(it, { kind: "slot", slot })] : ghost ? [ghost] : []));
    }
    // the stats line, as the desktop's: "Faith:" and "Cap:" (what the character can still carry), each over its number;
    // Faith with its reserve (world/faith.js): the sum, green above 120; no reserve, the Faith as it is
    const sk = w.me.skills, wl = weightLine(sk);
    const fs = faithShown(w.me.faith, w.faithReserve);
    const faith = fs.value, cap = wl ? Math.floor(sk.capacity) : "";
    const line = `${faith}|${fs.green ? "g" : ""}|${cap}`;
    if (this.stats.dataset.text !== line) {
      this.stats.dataset.text = line;
      const col = (label, value, color) => { const d = document.createElement("div");
        d.append(this.ui.font.text(label, { font: "ApogeaLong", scale: 2, color: [255, 255, 255] }), this.ui.font.text(String(value), { font: "ApogeaLong", scale: 2, color })); return d; };
      const row = document.createElement("div"); row.className = "inv-faithcap";
      row.append(col({ pt: "Fé:", es: "Fe:", en: "Faith:", zh: "信仰：" }[this.lang] || "Faith:", faith, fs.green ? FAITH_GREEN : FAITH_COLOR), col({ pt: "Cap.:", es: "Cap.:", en: "Cap:", zh: "负重：" }[this.lang] || "Cap:", cap, [255, 255, 255]));
      this.stats.replaceChildren(row);
    }
    // the world containers: at most two open, the oldest closing (a phone keeps its own floating windows)
    if (!floatLayout()) {
      const onMap = [...w.windows].filter(([, win]) => (win.flags & ON_MAP) !== 0 && !isDepotWindow(win)).map(([i, win]) => [i, win.containerId]);
      for (const i of this.mapWins.see(onMap)) { this.send(closeContainerRequest(i)); w.windows.delete(i); this.scrolls.delete(i); this.folded.delete(i); }
    }
    for (const i of [...this.openAt.keys()]) if (!w.windows.has(i) && this.openAt.size > 8) this.openAt.delete(i);
    // the windows the server opened (the depot's in their own panel; with the Market's Depot tab, the depot and its bags
    // in the tab's panes)
    const els = [], depotEls = [], dockEls = new Map();
    for (const [index, win] of [...w.windows].sort((a, b) => a[0] - b[0])) {
      const path = this.docked.get(index), row = rowOf.get(index);
      const box = document.createElement("div");
      box.className = "inv-window og-window";
      box.dataset.window = index;
      const head = document.createElement("div");
      head.className = "inv-head og-window-head";
      const title = document.createElement("span");
      title.className = "inv-title";
      const named = path && path.length > 1 ? path.map((p) => this.name(p.type)).join(" › ") : this.titles.get(index) || this.name(win.itemType);
      title.append(this.ui.font.text(named, { font: "ApogeaLong", scale: 1, color: [255, 236, 170] }));
      if (row) {   // (a row of the tab's right pane: its fold arrow first, ▾ open, ▸ folded; the bags inside it fold with it)
        box.classList.add("dock-row", `dock-${row.group}`);
        box.dataset.depth = String(Math.min(row.depth, 2));
        const folded = this.dockFolded.has(win.containerId);
        if (folded) box.classList.add("inv-folded");
        const fold = document.createElement("button");
        fold.className = "dock-fold"; fold.type = "button"; fold.textContent = folded ? "▸" : "▾";
        fold.title = folded ? ({ pt: "Abrir", es: "Abrir", en: "Unfold", zh: "展开" }[this.lang] || "Unfold") : ({ pt: "Recolher", es: "Plegar", en: "Fold", zh: "折叠" }[this.lang] || "Fold");
        fold.onclick = () => { if (this.dockFolded.has(win.containerId)) this.dockFolded.delete(win.containerId); else this.dockFolded.add(win.containerId); this.dirty = true; };
        head.append(fold);
      }
      head.append(this.iconEl(win.itemType, 1, false), title);
      if (row || index === dockAt) {   // (docked: how full it is, at the right of its title)
        const size = cellsOf(win, this.items[String(win.itemType)]?.bag || 0);
        const cnt = document.createElement("span");
        cnt.className = "inv-fill";
        cnt.textContent = `${win.items.filter(Boolean).length} / ${size}`;
        head.append(cnt);
      }
      // a bag inside another: its parent's button; none on a docked bag of the depot, nor on a bag of the character's
      // listed under the one holding it (that one has its own row)
      const upOk = row?.group === "char" ? row.depth === 0 : !(path && path.length === 1);
      if ((win.flags & 1) && upOk) {
        const up = document.createElement("button");
        up.className = "inv-up og-btn og-btn-small"; up.type = "button"; up.textContent = "↑"; up.title = this.T.up || "Voltar";
        up.onclick = () => this.send(upClickContainer(index));
        head.append(up);
      }
      if (!row) {   // (a window of the side column: the desktop's minimize)
        const mn = document.createElement("button");
        mn.className = "inv-minwin og-min"; mn.type = "button"; mn.title = { pt: "Minimizar", es: "Minimizar", en: "Minimize", zh: "最小化" }[this.lang] || "Minimize";
        mn.onclick = () => { if (box.classList.toggle("inv-folded")) this.folded.add(index); else this.folded.delete(index); };
        if (this.folded.has(index)) box.classList.add("inv-folded");   // (a window minimized stays so while it is drawn again)
        head.append(mn);
      }
      const x = document.createElement("button");
      x.className = "inv-close og-x"; x.type = "button"; x.title = this.T.close || "Fechar";
      x.onclick = () => { this.send(closeContainerRequest(index)); w.windows.delete(index); this.scrolls.delete(index); this.folded.delete(index); this.dirty = true; };   // (the server answers nothing)
      head.append(x);
      const grid = document.createElement("div");
      grid.className = `inv-grid og-well${isDepotWindow(win) ? " depot-grid" : ""}`;
      const size = cellsOf(win, this.items[String(win.itemType)]?.bag || 0);
      for (let i = 0; i < size; i++) {
        const cell = document.createElement("div");
        cell.className = "inv-cell og-slot";
        cell.dataset.window = index;
        cell.dataset.wslot = i;
        const it = win.items[i];
        if (it) cell.append(this.itemEl(it, { kind: "window", index, slot: i }));
        grid.append(cell);
      }
      // the desktop's scrollbar at the cells' right: a track with its thumb (the window's own list scrolls with the panel)
      const rail = document.createElement("div");
      rail.className = "inv-rail";
      rail.append(document.createElement("div"));
      bindScrollbar(grid, rail, this.scrolls, index);
      const body = document.createElement("div");
      body.className = "inv-body";
      body.append(grid, rail);
      box.append(head, body);
      // a loot bag or a chest lying on the map: the desktop's Loot All button under its cells (ui/loot.js)
      if (this.loot && hasLootAll(win)) {
        const la = document.createElement("button");
        la.type = "button";
        la.className = "inv-lootall og-btn og-btn-small";
        la.textContent = this.loot.W.LootAll;
        la.onclick = () => this.loot.lootAll(index);
        box.append(la);
      }
      if (index === dockAt || row) dockEls.set(index, box);
      else (isDepotWindow(win) ? depotEls : els).push(box);
    }
    if (floatLayout()) {
      // a phone: each container a window of its own in the float layer (placed once, then where the finger left it)
      this.wins.replaceChildren(); this.leftWins.replaceChildren(); this.leftWins.hidden = true;
      if (this.equip.parentElement !== this.panel) this.panel.insertBefore(this.equip, this.wins);   // (a phone: the Inventory in its own panel)
      this.equip.style.order = "";
      this.anchored.replaceChildren();
      this.float.replaceChildren(...els);
      const bagId = w.inventory.get(SLOT_BACKPACK)?.itemId;
      for (const e of els) {
        const win = w.windows.get(+e.dataset.window);
        const kind = win && bagId != null && win.containerId === bagId ? "backpack" : win && lootable(win) ? "map" : `bag:${win?.itemType}`;
        this.movable.attach(+e.dataset.window, e, e.querySelector(".inv-head"), kind);
      }
      this.movable.prune(new Set(els.map((e) => +e.dataset.window)));
      if (this.dodgePending) { this.dodgePending = false; this.movable.dodge(); }   // (after the panels took their new shape)
      this.seenWins = new Set(els.map((e) => e.dataset.window));
    } else {
      this.float.replaceChildren();
      // each window's place in its column: the order opened, a moved one at the end of the column it was let go over
      for (const e of els) { this.places.see(+e.dataset.window); e.style.order = String(this.places.orderOf(+e.dataset.window)); }
      this.places.keep(new Set(els.map((e) => +e.dataset.window)));
      this.equip.style.order = String(this.places.orderOf("equipment", 1));
      // a world container the player has not put in a column stands on its thing (placeAnchored), not in a column
      const onThing = (e) => { const win = w.windows.get(+e.dataset.window); return !!win && (win.flags & ON_MAP) !== 0 && this.places.sideOf(+e.dataset.window) == null; };
      const anch = els.filter(onThing), cols = els.filter((e) => !anch.includes(e));
      for (const e of anch) { const old = [...this.anchored.children].find((o) => o.dataset.window === e.dataset.window); if (old) { e.style.left = old.style.left; e.style.top = old.style.top; } }
      this.anchored.replaceChildren(...anch);
      this.wins.replaceChildren(...cols);
      this.placeColumns(cols);
      this.revealOpened(cols);
      if (this.winDrag?.moved) this.winFollow();   // (a window drawn again while it is carried stays under the pointer)
    }
    for (const g of [...this.wins.querySelectorAll(".inv-grid"), ...this.float.querySelectorAll(".inv-grid"), ...this.anchored.querySelectorAll(".inv-grid")]) g.dispatchEvent(new Event("og-restore"));   // (a window drawn again keeps its scroll)
    // the depot first, then the inbox (the server's order of the two windows varies)
    const rank = (el) => (isDepot(w.windows.get(+el.dataset.window)) ? 0 : 1);
    depotEls.sort((a, b) => rank(a) - rank(b));
    this.depotPanel.replaceChildren(...depotEls);
    for (const g of this.depotPanel.querySelectorAll(".inv-grid")) g.dispatchEvent(new Event("og-restore"));
    this.depotPanel.hidden = !depotEls.length;
    // the Market's Depot tab: the depot on the left; on the right the rows a fold leaves shown, the depot's bags under
    // their label
    this.dockL.replaceChildren(...(dockAt != null && dockEls.has(dockAt) ? [dockEls.get(dockAt)] : []));
    const right = [];
    for (const r of shownRows(rows, (x) => this.dockFolded.has(w.windows.get(x.index)?.containerId))) {
      if (r.group === "depot" && !right.some((e) => e.classList.contains("dock-label"))) {
        const label = document.createElement("div");
        label.className = "dock-label";
        label.textContent = { pt: "Abertas do depot", es: "Abiertas del depósito", en: "Opened from the depot", zh: "从仓库打开" }[this.lang] || "Opened from the depot";
        right.push(label);
      }
      if (dockEls.has(r.index)) right.push(dockEls.get(r.index));
    }
    this.dockR.replaceChildren(...right);
    for (const g of [...this.dockL.querySelectorAll(".inv-grid"), ...this.dockR.querySelectorAll(".inv-grid")]) g.dispatchEvent(new Event("og-restore"));
    this.markDrop();
    this.markPicked();
    this.dock?.onDraw?.();
    this.refreshHeld();
  }
  // the held item where it is now (a window drawn again moves cells), lit; gone (moved, used up, its window closed): let go
  refreshHeld() {
    const h = this.held;
    if (h) {
      const w = this.s.world, id = h.item.itemId;
      let found = null;
      for (const [slot, it] of w.inventory) if (it.itemId === id) found = { at: { kind: "slot", slot }, item: it };
      for (const [index, win] of w.windows) win.items.forEach((it, slot) => { if (it && it.itemId === id) found = { at: { kind: "window", index, slot }, item: it }; });
      if (found) Object.assign(h, found); else this.held = null;
    }
    for (const e of this.root.querySelectorAll(".inv-item.held")) e.classList.remove("held");
    if (this.held) for (const e of this.root.querySelectorAll(`.inv-item[data-item="${this.held.item.itemId}"]`)) e.classList.add("held");
    this.hint.hidden = !this.held;
    if (this.held) this.placeHint();
    // (while an item is held: the equipment shown or hidden, a window moved by the layout edit)
    if (this.held && !this.hintWatch && typeof setInterval === "function") this.hintWatch = setInterval(() => this.placeHint(), 400);
    else if (!this.held && this.hintWatch) { clearInterval(this.hintWatch); this.hintWatch = null; this.hintKey = null; }
  }
  // the held item's line: a small box put clear of every place the item can go (the equipment, the bags' windows, their
  // buttons), as near a corner as the other controls leave (ui/tapmove.js promptSpot); placed again when a window opens,
  // closes or moves while an item is held
  placeHint() {
    const h = this.hint, R = this.root.getBoundingClientRect?.();
    if (!R || !(R.width > 0) || h.hidden) return;
    const rects = (sel) => [...this.root.querySelectorAll(sel)].filter((e) => e !== h && !e.closest("[hidden]")).map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0).map((r) => ({ x: r.left - R.left, y: r.top - R.top, w: r.width, h: r.height }));
    const b = h.getBoundingClientRect();
    const hard = rects(PROMPT_HARD), soft = rects(PROMPT_SOFT);
    const key = JSON.stringify([Math.round(R.width), Math.round(R.height), Math.round(b.width), Math.round(b.height), hard, soft].flat().map((r) => (typeof r === "number" ? r : Object.values(r).map(Math.round))));
    if (key === this.hintKey) return;
    this.hintKey = key;
    const at = promptSpot({ w: b.width, h: b.height }, { w: R.width, h: R.height }, hard, soft);
    h.style.left = `${Math.round(at.x)}px`;
    h.style.top = `${Math.round(at.y)}px`;
  }
  // a desktop: the containers in the side column while each fits whole above its end; the first that does not, and every
  // one after it, in the left column (the desktop's second column); a phone keeps them all in its panel. A window the
  // player moved (ui/sidecol.js) stays in the column it was let go over: the left column holds those first, then the
  // ones with no room (each by its own order); the Inventory window too
  placeColumns(els) {
    const left = this.leftWins;
    if (!left || typeof getComputedStyle !== "function") return;
    const col = this.panel.parentElement;
    const desk = !this.panel.hidden && getComputedStyle(this.panel).display === "contents" && col;
    const over = [];
    const equipLeft = !!desk && this.places.sideOf("equipment") === "left";
    if (equipLeft) { if (this.equip.parentElement !== left) left.append(this.equip); }
    else if (this.equip.parentElement !== this.panel) this.panel.insertBefore(this.equip, this.wins);
    if (desk && els.length) {
      const side = (e) => this.places.sideOf(+e.dataset.window);
      for (const e of els) if (side(e) === "left") { over.push(e); left.append(e); }   // (out of the side column before its room is measured)
      col.scrollTop = 0;
      const cr = col.getBoundingClientRect(), max = parseFloat(getComputedStyle(col).maxHeight);
      const end = cr.top + (Number.isFinite(max) ? max : innerHeight - cr.top);
      let full = false;
      for (const e of els) {
        if (side(e)) continue;   // (a moved window keeps its column: a full one scrolls)
        if (full || e.getBoundingClientRect().bottom > end + 0.5) { full = true; over.push(e); }
      }
    }
    left.replaceChildren(...(equipLeft ? [this.equip] : []), ...over);
    left.hidden = !left.childElementCount;
    // (more windows than the column has room for: each shows one row of cells, the desktop's own height for a bag's
    // window, so their titles stay in reach; the rest of a bag scrolls inside its window)
    left.classList.remove("tight");
    if (!left.hidden && left.scrollHeight > left.clientHeight + 1) left.classList.add("tight");
    for (const g of left.querySelectorAll(".inv-grid")) g.dispatchEvent(new Event("og-restore"));
  }
  // ---- a side window moved by its title bar (a desktop's columns; a phone's windows float: ui/movable.js)
  winEl(key) { return key === "equipment" ? this.equip : this.root.querySelector(`.inv-window[data-window="${key}"]`); }
  columnsOn() { return !floatLayout() && !this.panel.hidden && typeof getComputedStyle === "function" && getComputedStyle(this.panel).display === "contents"; }
  winDown(ev) {
    if (ev.button !== 0 || ev.pointerType === "touch" || !this.columnsOn()) return;
    const t = ev.target instanceof Element ? ev.target : null;
    const head = t?.closest(".inv-head, .inv-titlebar");
    if (!head || t.closest("button, input") || head.closest(".depot-panel")) return;
    const box = head.closest(".inv-window, .equip-win");
    if (!box) return;
    const r = box.getBoundingClientRect();
    this.winDrag = { key: box.classList.contains("equip-win") ? "equipment" : +box.dataset.window, pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY,
      dx: ev.clientX - r.left, dy: ev.clientY - r.top, w: r.width, x: ev.clientX, y: ev.clientY, moved: false };
    ev.preventDefault();
  }
  winMove(ev) {
    const d = this.winDrag;
    if (ev.pointerId !== d.pid) return;
    if (!d.moved && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 6) return;
    d.moved = true; d.x = ev.clientX; d.y = ev.clientY;
    this.winFollow();
  }
  // the carried window under the pointer (out of its column, whose other windows close up), the column's strip lit
  winFollow() {
    const d = this.winDrag, el = d && this.winEl(d.key);
    if (!el) return;
    el.classList.add("side-carried");
    Object.assign(el.style, { position: "fixed", left: `${d.x - d.dx}px`, top: `${d.y - d.dy}px`, width: `${d.w}px`, zIndex: "40", pointerEvents: "none" });
    const rr = this.root.getBoundingClientRect(), side = columnAt(d.x - rr.left, rr.width, zoneWidth(PX));
    this.dropStrip.hidden = !side;
    if (side) this.dropStrip.dataset.side = side;
  }
  // let go: over a column, its end; anywhere else (side null), back where it was
  winEnd(ev) {
    const d = this.winDrag;
    this.winDrag = null;
    this.dropStrip.hidden = true;
    if (!d) return;
    const el = this.winEl(d.key);
    if (el) { el.classList.remove("side-carried"); for (const k of ["position", "left", "top", "width", "zIndex", "pointerEvents"]) el.style[k] = ""; }
    if (!d.moved || !ev) return;
    const rr = this.root.getBoundingClientRect();
    if (this.places.drop(d.key, columnAt(ev.clientX - rr.left, rr.width, zoneWidth(PX)))) saveSides(this.places);
    this.dirty = true;
  }
  // the ground's items for the scene (every frame)
  groundList(me) {
    return [...this.s.world.items.values()].filter((i) => Math.abs(i.pos.y - me.y) < 2.5 && Math.hypot(i.pos.x - me.x, i.pos.z - me.z) < 30);
  }

  iconEl(type, scale = PX, drag = true, count = 1) {
    const url = this.icon(type, count);
    const img = document.createElement(url ? "img" : "span");
    if (url) { img.src = url; img.alt = ""; img.draggable = false; }
    img.className = `inv-icon s${scale}`;
    if (!drag) img.style.pointerEvents = "none";
    return img;
  }
  // the runes an item shows on its slot (world/runes.js)
  runesOf(it) { return itemRunes(it, null, this.s?.world?.runes2); }
  itemEl(it, at) {
    const el = document.createElement("div");
    el.className = "inv-item";
    // (its name for the tests and a screen reader; what it is shows in the tooltip, ui/tooltip.js: no native one)
    el.dataset.name = `${this.name(it.itemType)}${it.count > 1 ? ` (${it.count})` : ""}`;
    el.setAttribute("aria-label", el.dataset.name);
    el.dataset.item = it.itemId;
    el.dataset.type = it.itemType;
    el._at = at; el._item = it;
    el.append(this.iconEl(it.itemType, PX, true, it.count ?? 1));
    // an item above common (a fish's size, a crafted piece) wears its rarity's frame, as the desktop's slots do
    if (it.rarity > 0 && RARITY_FRAME[it.rarity]) { el.dataset.rarity = it.rarity; el.style.setProperty("--rarity", RARITY_FRAME[it.rarity]); }
    // a rune in it: a pip in the rune's colour, one per rune (the desktop tints the slot in the rune's colour)
    const pips = runePips(this.runesOf(it));
    if (pips) el.append(pips);
    if (it.count > 1) {
      const n = document.createElement("span");
      n.className = "inv-count";
      n.style.right = `${COUNT.right}px`; n.style.bottom = `${COUNT.bottom}px`;
      n.append(this.ui.font.text(countText(it.count), { font: COUNT.font, scale: COUNT.scale, color: [255, 255, 255], trim: true }));
      el.append(n);
    }
    return el;
  }

  // ---- dragging
  down(ev) {
    const el = ev.target.closest(".inv-item");
    if (!el) { this.winDown(ev); return; }
    if (ev.button !== 0) return;
    ev.preventDefault();
    const touch = ev.pointerType === "touch";
    this.drag = { from: el._at, item: el._item, x0: ev.clientX, y0: ev.clientY, moved: false, mods: { ctrl: ev.ctrlKey, shift: ev.shiftKey, alt: ev.altKey },
      touch, at: Date.now(), typed: "", pid: ev.pointerId };
    // a finger held still: the item's sheet (its name, count, the split amount)
    if (touch) {
      const d = this.drag;
      d.hold = setTimeout(() => { if (this.drag === d && !d.moved) { this.drag = null; this.letGo(); this.sheet.show(d.item, d.from); } }, TOUCH_HOLD_MS);
    }
  }
  cancelDrag() {
    const d = this.drag;
    this.drag = null;
    if (d) { clearTimeout(d.hold); d.ghost?.remove(); }
    if (this.dropAt) this.markDrop(null);
  }
  // a mouse's click on an item (pressed and let go without a drag), in the desktop's order: Shift first (a container's
  // item only: into an open trade's offer, else the quick move), then Alt (a container's item: Move Up, ui/itemmenu.js),
  // then Ctrl (the item's options), else the desktop's line about Ctrl. It is taken at the button's release (`up`), with
  // the keys held then, as the desktop reads them: not from the browser's click, which never comes when the windows were
  // drawn again between the press and the release (the stats change every few seconds: a regeneration tick, a fight), so
  // such a click did nothing and had to be made again. (A finger's tap is handled at its lift too.)
  clickItem(item, at, keys) {
    const inWin = at.kind === "window";
    if (!keys.shift && !keys.alt && !keys.ctrl && this.dockPicks(at)) { this.dock.pick(item); return; }   // (the Market's Depot tab: the strip's item)
    if (keys.shift) {
      if (inWin && this.trade?.open) this.trade.add(at, item);   // (a trade open: into the offer)
      else if (inWin) this.quickMove(at, item);
    } else if (keys.alt) this.menu?.moveUp(at, item);
    else if (keys.ctrl && this.loot) this.loot.showOpts(item, at, this.itemElOf(item, at));   // (the desktop's Ctrl + click: the item's options)
    else if (!keys.ctrl) this.menu?.plainClick();
  }
  // the element drawing an item now (the windows may have been drawn again since it was pressed)
  itemElOf(item, at) {
    for (const e of this.root.querySelectorAll(`.inv-item[data-item="${item.itemId}"]`)) if (e._at?.kind === at.kind) return e;
    return null;
  }
  // what a tap does (one function: Client's rule, 2026-11-28): with a trade open, the item into our offer (a trade wins
  // over the depot: it is the window being used); with the depot open, the quick move; otherwise the item's sheet; two
  // taps on the same item within DOUBLE_TAP_MS use it
  tapItem(at, item) {
    const now = Date.now(), prev = this.lastTap;
    this.lastTap = { id: item.itemId, at: now };
    if (this.dockPicks(at)) { this.dock.pick(item); return; }   // (the Market's Depot tab: a tap picks; a drag moves)
    // (only a container's item: a tap on the equipment, which shows beside the depot or a trade until a bag is open,
    // never offers or stores what is worn; it is the sheet or the double tap's use, as anywhere, the backpack's opening)
    if (at.kind === "window" && this.trade?.open) { this.trade.add(at, item); return; }
    if (at.kind === "window" && this.depotOpen()) { this.quickMove(at, item); return; }
    // a touch screen, no depot or trade open: tap to pick, tap to place (ui/tapmove.js)
    if (this.tapMoving() && !this.depotOpen() && !this.trade?.open) { this.tapHold(at, item); return; }
    clearTimeout(this.tapTimer);
    if (prev && prev.id === item.itemId && now - prev.at < DOUBLE_TAP_MS) { this.lastTap = null; this.sheet.close(); this.use(at, item); return; }
    this.tapTimer = setTimeout(() => { if (this.lastTap && this.lastTap.at === now) this.sheet.show(item, at); }, DOUBLE_TAP_MS);
  }
  depotOpen() { return [...this.s.world.windows.values()].some(isDepot); }

  // ---- tap to pick, tap to place (a touch screen; a mouse never gets here)
  tapMoving(pointerType = "touch") { return tapMoves(pointerType, TOUCH); }
  tapHold(at, item) {
    const r = tapOnItem(this.held, at, item, this.items, Date.now(), DOUBLE_TAP_MS);
    if (r.act === "hold") this.hold(at, item);
    else if (r.act === "use") { this.letGo(); this.sheet.close(); this.use(at, item); }
    else if (r.act === "letgo") this.letGo();
    else if (r.act === "move") this.placeHeld(r.to);
  }
  hold(at, item) {
    this.sheet.close(); this.sheet.closeCount();
    this.held = { item, at, since: Date.now() };
    this.refreshHeld();
  }
  letGo() {
    if (!this.held && this.hint.hidden) return;
    this.held = null;
    this.refreshHeld();
  }
  // the held item to `to` (a stack asks how many first, all of it to start with)
  placeHeld(to) {
    const { item, at } = this.held;
    this.letGo();
    this.moveAsked(at, item, to, item.count ?? 1);
  }
  moveAsked(at, item, to, start) {
    if (asksCount(item)) this.sheet.askCount(item, start, (n) => this.moveTo(at, item, to, n));
    else this.moveTo(at, item, to, 1);
  }
  // where the character stands (a Drop's place)
  feet() { return this.s.world.pos; }
  // the place a tap with no item under it names: an empty equipment slot, a window's cell, the window, the bag button;
  // null: off the windows (let go); undefined: a part of the windows that is no place (their buttons, the doll's frame,
  // the Inventory button that opens the equipment)
  heldPlace(el) {
    if (el.closest(".bag-button")) return { kind: "bag" };
    if (el.closest(".inv-button")) return undefined;
    if (el.closest("button")) return this.ownsEl(el) ? undefined : null;
    const slot = el.closest("[data-slot]");
    if (slot && this.equip.contains(slot)) return { kind: "slot", slot: +slot.dataset.slot };
    const cell = el.closest("[data-wslot]");
    if (cell) return { kind: "window", index: +cell.dataset.window, slot: dropSlot(this.s.world.windows.get(+cell.dataset.window), +cell.dataset.wslot) };
    const win = el.closest(".inv-window[data-window]");
    if (win) return { kind: "window", index: +win.dataset.window, slot: 255 };
    return this.ownsEl(el) ? undefined : null;
  }
  ownsEl(el) { return [this.panel, this.float, this.leftWins, this.depotPanel].some((p) => p.contains(el)); }
  heldDown(ev) {
    this.heldTap = null;
    this.bagTapped = false;
    if (!this.held || ev.pointerType === "mouse") return;
    const el = ev.target instanceof Element ? ev.target : null;
    if (!el || el.closest(".inv-item, .item-held, .item-sheet, .count-pick, .item-pick")) return;
    this.heldTap = { pid: ev.pointerId, x: ev.clientX, y: ev.clientY, el };
  }
  heldUp(ev) {
    const t = this.heldTap;
    this.heldTap = null;
    if (!t || ev.pointerId !== t.pid || !this.held) return;
    if (Math.hypot(ev.clientX - t.x, ev.clientY - t.y) > 10) return;   // (a swipe: a list scrolled, a window moved)
    const place = this.heldPlace(t.el);
    if (place === undefined) return;
    const r = tapOnPlace(this.held, place);
    if (r.act === "letgo") { this.letGo(); if (t.el === this.view.canvas) this.justDragged = true; return; }   // (the tap that lets go is no walk)
    if (r.act === "move") { if (place.kind === "bag") this.bagTapped = true; this.placeHeld(r.to); }
  }
  // the quick move: the whole stack (or `count`) to the other side (bag -> depot; depot or inbox -> the backpack's window)
  quickMove(at, item, count = item.count ?? 1) {
    const to = quickTarget(at, this.s.world.windows, this.dock ? { docked: this.docked, backpackId: this.s.world.inventory.get(SLOT_BACKPACK)?.itemId ?? null } : {});
    return to ? this.moveTo(at, item, to, count, true) : false;
  }
  // a move of `count` from `at` to `to` (a drop, the quick move, the sheet's choices)
  moveTo(at, item, to, count, quick = false, walked = false) {
    const me = this.s.walker?.predicted?.() || this.s.world.pos;
    if (at.kind === "ground" && !dragInReach(item.itemType, at.pos, to.kind === "ground" ? to.pos : me)) {
      this.onTooFar?.(TOO_FAR[this.lang] || TOO_FAR.en);
      return false;
    }
    // a drag from the map, as the desktop: the player walks next to the item first, then the move goes out
    if (at.kind === "ground" && !walked && me && Math.hypot(me.x - at.pos.x, me.z - at.pos.z) > OPEN_REACH) {
      const then = (near) => near ? this.moveTo(at, item, to, count, quick, true) : this.onTooFar?.(TOO_FAR[this.lang] || TOO_FAR.en);
      if (this.menu?.walkTo?.(item, at, then)) return true;
      this.onTooFar?.(TOO_FAR[this.lang] || TOO_FAR.en);
      return false;
    }
    const rec = moveRequest(at, to, item.itemId, count);
    if (rec) { this.send(rec); this.lastMove = { from: at, to, count, quick }; }
    return !!rec;
  }
  // the amount typed while dragging a stack (digits; Backspace takes one back; it shows on the dragged icon)
  typeAmount(ev) {
    const d = this.drag;
    if (!d || !d.moved || (d.item.count ?? 1) <= 1) return;
    if (/^[0-9]$/.test(ev.key)) d.typed = (d.typed + ev.key).replace(/^0+/, "").slice(0, 5);
    else if (ev.key === "Backspace") d.typed = d.typed.slice(0, -1);
    else return;
    ev.preventDefault(); ev.stopPropagation();
    const n = d.typed ? Math.min(+d.typed, d.item.count) : null;
    d.ghost.dataset.amount = n == null ? "" : String(n);
  }
  downGround(ev) {
    if (ev.button !== 0) return;
    // (a finger: a loot bag first, over the bones or skulls drawn on its spot: world/lootpick.js; its tap opens it, app.js)
    const bagFirst = ev.pointerType === "touch" ? (i) => isBag(this.s.world.items.get(i), (x) => !!this.view.isCorpse?.(x)) : null;
    const id = this.view.pickItem(ev.clientX, ev.clientY, bagFirst);
    const it = id != null && this.s.world.items.get(id);
    if (!it) return;
    this.drag = { from: { kind: "ground", pos: it.pos }, item: { itemId: it.id, itemType: it.itemType, count: it.count ?? 1 },
      x0: ev.clientX, y0: ev.clientY, moved: false, mods: { ctrl: ev.ctrlKey, shift: ev.shiftKey }, ground: true, pid: ev.pointerId,
      touch: ev.pointerType === "touch" };
  }
  // a click on an item lying on the map, no drag: Ctrl (no Shift, no creature over it) is its options menu, as the
  // desktop's (ui/itemmenu.js walks next to it first when it is far); a finger's tap on one within reach (not a loot bag:
  // its tap opens it) is its sheet, with the rotate rows; the click that follows is no walk
  groundClick(d, ev) {
    if (!this.menu) return;
    const creature = this.view.pickEntity?.(ev.clientX, ev.clientY, this.s.world.meId, 6);
    if (creature != null && this.s.world.creatures.get(creature)?.health !== 0) return;
    if (!d.touch && d.mods.ctrl && !d.mods.shift) { this.justDragged = true; this.menu.ground(d.item, d.from, ev.clientX, ev.clientY); return; }
    if (d.touch && !isBag(this.s.world.items.get(d.item.itemId), (x) => !!this.view.isCorpse?.(x))) {
      const me = this.s.walker?.predicted?.() || this.s.world.pos;
      if (me && Math.hypot(me.x - d.from.pos.x, me.z - d.from.pos.z) <= OPEN_REACH) { this.justDragged = true; this.sheet.show(d.item, d.from); }
    }
  }
  move(ev) {
    if (this.winDrag) { this.winMove(ev); return; }
    const d = this.drag;
    if (!d || (d.pid != null && ev.pointerId !== d.pid)) return;   // (only the pointer that started it: a second finger is the camera's)
    if (!d.moved && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 6) return;
    if (!d.moved) {
      d.moved = true;
      clearTimeout(d.hold);
      if (d.touch) this.letGo();   // (a finger's drag moves on its own)
      d.ghost = document.createElement("div");
      d.ghost.className = "inv-ghost";
      d.ghost.append(this.iconEl(d.item.itemType, PX, true, d.item.count ?? 1));
      this.root.append(d.ghost);   // (inside the world's element, placed by its own box: a phone's fixed layer drifts)
    }
    const r = this.root.getBoundingClientRect();
    d.ghost.style.left = `${ev.clientX - r.left - 16}px`;
    d.ghost.style.top = `${ev.clientY - r.top - 16}px`;
    if (this.dock) this.markDrop(ev.clientX, ev.clientY);
  }
  up(ev) {
    if (this.winDrag) { if (ev.pointerId === this.winDrag.pid) this.winEnd(ev); return; }
    const d = this.drag;
    if (d && d.pid != null && ev.pointerId !== d.pid) return;
    this.drag = null;
    if (!d) return;
    clearTimeout(d.hold);
    if (this.dropAt) this.markDrop(null);
    if (!d.moved) {
      if (d.ground) { this.groundClick(d, ev); return; }
      // a finger's tap: here, at the lift (after a swipe on a list the browser can drop the click that would follow it)
      if (d.touch) { this.tapItem(d.from, d.item); return; }
      this.clickItem(d.item, d.from, { shift: ev.shiftKey, ctrl: ev.ctrlKey, alt: ev.altKey });
      return;
    }
    d.ghost.remove();
    if (d.ground) this.justDragged = true;
    const to = this.sheet.target ? null : this.dropTarget(ev.clientX, ev.clientY);
    if (!to) return;
    const count = d.typed ? Math.max(1, Math.min(+d.typed, d.item.count ?? 1)) : moveCount(d.item.count ?? 1, d.mods);
    if (to.kind === "trade") { if (d.from.kind !== "ground") this.trade?.add(d.from, d.item, count); return; }
    // onto the spell bar: a carried item's type goes on that slot (the item stays where it is; ui/fight.js)
    if (to.kind === "hotbar") { if (d.from.kind !== "ground") this.onHotbar?.(to.slot, d.item.itemType); return; }
    this.moveTo(d.from, d.item, to, count);
  }
  // where a drop lands: an equipment slot, a window's cell (or the window: the server's choice of slot), the ground
  dropTarget(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    if (el.closest('[data-trade="mine"]')) return { kind: "trade" };   // (our side of a trade: ui/tradewin.js)
    const bar = el.closest(".hotbar [data-slot]");   // (a spell bar slot: not an equipment slot)
    if (bar) return { kind: "hotbar", slot: +bar.dataset.slot };
    const slot = el.closest("[data-slot]");
    if (slot) return { kind: "slot", slot: +slot.dataset.slot };
    // a cell: its index when it holds an item (onto a stack they join; onto a bag, into it), else 255 (the server's
    // choice): the desktop's bytes (WEB-TOWN-DEPOT's capture)
    const cell = el.closest("[data-wslot]");
    if (cell) return { kind: "window", index: +cell.dataset.window, slot: dropSlot(this.s.world.windows.get(+cell.dataset.window), +cell.dataset.wslot) };
    const win = el.closest("[data-window]");
    if (win) return { kind: "window", index: +win.dataset.window, slot: 255 };
    if (el === this.view.canvas) {
      // over a cooking fire: onto the fire itself, as the desktop drops it (the ground pick would pass through the
      // fire to a cell one can stand on, beside or behind it)
      const fire = fireDrop(this.view.pick(x, y));
      if (fire) return { kind: "ground", pos: fire };
      const p = this.view.pick(x, y, this.standable);
      if (p) return { kind: "ground", pos: groundSpot(this.cellAt, p.x, p.y + this.STAND, p.z) };
    }
    return null;
  }
  // ---- using: a right-click on an item (eat, drink, open a bag in a free window)
  // (Ctrl + a right click on an item that is no container: its options, as the desktop's)
  rightClick(ev) {
    const el = ev.target.closest(".inv-item");
    if (!el) return;
    ev.preventDefault();
    if (ev.ctrlKey && !ev.shiftKey && this.loot && !(this.items[String(el._item.itemType)]?.bag > 0)) { this.loot.showOpts(el._item, el._at, el); return; }
    this.use(el._at, el._item);
  }
  rightClickGround(ev) {
    // a creature under the pointer (a monster beside its own corpse) takes the click: the attack (app.js's contextmenu)
    const creature = this.view.pickEntity(ev.clientX, ev.clientY, this.s.world.meId, 6);
    if (creature != null && this.s.world.creatures.get(creature)?.health !== 0) return;
    const id = this.view.pickItem(ev.clientX, ev.clientY);
    const it = id != null && this.s.world.items.get(id);
    ev.preventDefault();
    if (it && ev.ctrlKey && !ev.shiftKey && this.menu) { this.menu.ground({ itemId: it.id, itemType: it.itemType, count: it.count ?? 1 }, { kind: "ground", pos: it.pos }, ev.clientX, ev.clientY); return; }
    if (it) this.use({ kind: "ground", pos: it.pos }, { itemId: it.id, itemType: it.itemType });
  }
}
