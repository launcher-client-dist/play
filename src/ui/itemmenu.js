// The item options menu's own rows and lines, as the desktop's Ctrl + click menu (the window itself is ui/loot.js's, with
// its Alt rows for the loot lists); the rules are world/itemopts.js's:
// - Rotate Item Right / Left: a piece of furniture lying on the map that the server turns. RotateItem (74) goes; the server
//   answers with the piece turned (nothing is turned here first). A container whose window is open is refused ("Close
//   container first!").
// - the hint lines under the rows (the desktop's ten, each with its condition);
// - Ctrl + click on an item lying on the map: its menu, walking next to it first when it is farther than 1.5 cells; the menu
//   closes when the player is past 2 cells from it, or the item is gone;
// - Alt + click on an item in a container window: Move Up (81), to the parent bag (the top bag's items: to the feet, when
//   the Options' "Allow Move Up to drop items" is on; the server decides);
// - a plain click on an item: the desktop's line "Hold [control] to see extra item options.";
// - a touch screen: the item's sheet carries the rotate rows; a tap on an item lying within reach opens its sheet.
// The book window (ItemText) is ui/book.js's.
import { itemOptWords, hintLines, canRotate, OPEN_REACH, MENU_REACH } from "../world/itemopts.js";
import { rotateItemRequest, moveItemUpRequest, windowPos } from "../net/itemrecs.js";
import { BookWindow } from "./book.js";
import { settings } from "../world/options.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class ItemMenu {
  // root: the world's element; view: view/scene.js; s: the GameSession; inv: ui/inventory.js's; loot: ui/loot.js's (its
  // options window); walk: {routeTo, follower, corners} (the page's route, for a far item); words(): the game's word lists
  constructor(root, view, s, inv, loot, { lang = "pt", touch = false, toast = () => {}, say = toast, walk = null, words = () => null } = {}) {
    Object.assign(this, { root, view, s, inv, loot, touch, toast, say, walk });
    this.W = itemOptWords(lang);
    this.prefs = settings();
    this.sent = [];
    this.pending = null;   // {item, at, since}: walking to a ground item to open its menu
    inv.menu = this;
    if (loot) loot.menu = this;
    this.book = new BookWindow(root, s, { lang, name: (t) => inv.name(t), view, words, toast });
    this.timer = setInterval(() => this.tick(), 100);
  }
  send(rec) { this.sent.push(rec); this.s.conn.send([rec]); }
  me() { return this.s.walker?.predicted?.() || this.s.world.pos; }

  // ---- the menu's rows and lines (ui/loot.js draws them)
  rows(item, at, close = () => this.loot?.closeOpts()) {
    if (!canRotate(item.itemType, at)) return [];
    return [["right", this.W.UIRotateItemRight], ["left", this.W.UIRotateItemLeft]].map(([way, label]) => {
      const b = el("button", "og-btn og-btn-small item-rotate", label); b.type = "button";
      b.dataset.rotate = way;
      b.onclick = () => { close(); this.rotate(item, at, way === "right"); };
      return b;
    });
  }
  hints(item, at) { return this.touch ? [] : hintLines(this.W, item, at, { shiftLook: !!this.prefs.get("tooltipShift") }); }

  // ---- rotate: the request; a container with its window open is refused first
  rotate(item, at, right) {
    if ([...this.s.world.windows.values()].some((w) => w.containerId === item.itemId)) { this.say(this.W.CloseContainerFirst); return null; }
    const rec = rotateItemRequest(item.itemId, right, at.pos);
    this.send(rec);
    return rec;
  }

  // ---- move up: an item in a container window (the equipment and the ground have none)
  moveUp(at, item) {
    if (at?.kind !== "window") return null;
    const rec = moveItemUpRequest(windowPos(at.index, at.slot), item.itemId);
    this.send(rec);
    return rec;
  }
  // a plain click on an item: the desktop's line about Ctrl
  plainClick() { this.say(this.W.ControlForItemOptions); }

  // ---- Ctrl + click on an item on the map: its menu where it lies, walking there first when it is far
  ground(item, at, x, y) {
    const me = this.me();
    if (!me) return null;
    if (Math.hypot(me.x - at.pos.x, me.z - at.pos.z) <= OPEN_REACH) { this.openGround(item, at); return "open"; }
    return this.walkTo(item, at, null) ? "walk" : null;
  }
  // walk next to an item lying on the map, then its menu once the walk ends within OPEN_REACH, or `then(near)` when
  // given (near: the walk ended within MENU_REACH); false when no route goes there (a drag from the map: the desktop walks to the item first, then picks it up)
  walkTo(item, at, then) {
    const me = this.me();
    if (!me) return false;
    const r = this.walk?.routeTo(me, { x: Math.round(at.pos.x), z: Math.round(at.pos.z), y: at.pos.y - 0.2 });   // (an item lies 0.2 above where one stands)
    if (!r) return false;
    if (r.path.length) this.walk.follower.go(this.walk.corners(r.path));
    this.pending = { item, at, then, since: performance.now() };
    return true;
  }
  openGround(item, at) {
    this.pending = null;
    this.groundOpen = { id: item.itemId, pos: at.pos };
    this.loot?.showOpts(item, at, null, this.screenOf(at.pos));
  }
  screenOf(pos) {
    const q = this.view?.project?.(pos.x, pos.y, pos.z);
    return q ? { x: q.x, y: q.y } : null;
  }
  // each 100 ms: a walk to an item that ended near it opens its menu; a ground item's menu closes past its reach or when
  // the item is gone
  tick() {
    const me = this.me();
    const p = this.pending;
    if (p && me) {
      const near = Math.hypot(me.x - p.at.pos.x, me.z - p.at.pos.z) <= OPEN_REACH;
      if (!this.s.world.items.has(p.item.itemId)) this.pending = null;
      else if (!this.walk?.follower.active) {
        this.pending = null;
        // a drag: the walk may end a little short (the item on a raised cell, a corner): it goes out within the menu's
        // reach, else the game's "Too far away." (never dropped without a word)
        if (p.then) p.then(Math.hypot(me.x - p.at.pos.x, me.z - p.at.pos.z) <= MENU_REACH);
        else if (near) this.openGround(p.item, p.at);
      }
      else if (performance.now() - p.since > 12000) this.pending = null;
    }
    const g = this.groundOpen;
    if (g && this.loot?.optItem?.item?.itemId === g.id) {
      const it = this.s.world.items.get(g.id);
      // (flat, with half a cell for the page's predicted position, a step ahead of the server's)
      if (!it || (me && Math.hypot(me.x - g.pos.x, me.z - g.pos.z) > MENU_REACH + 0.5)) { this.loot.closeOpts(); this.groundOpen = null; }
    } else this.groundOpen = null;
  }
  // another walk (a click on the ground, the keys) drops a pending open
  cancel() { this.pending = null; }

  // ---- a touch screen: the sheet's rows (the rotate rows of a ground item)
  sheetRows(item, at, close) { return this.rows(item, at, close); }
}
