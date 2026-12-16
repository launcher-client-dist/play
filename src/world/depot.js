// The depot's rules on the page, no DOM (measured on the desktop client in the sandbox: WEB-TOWN-DEPOT, the relay's
// logs). The depot is a chest of the map (item 180: every kind, Depot, DesertDepot, NorthDepot, SwampDepot). It opens
// only to a player standing on a depot spot (the map's depot zone; the server's rule `near_zone` with a slack of 0.5,
// 0.85 while it is open), with a right-click the server reads as
//   RightClickItem(id 0, type 180, a free window, tag 0xFFFF, the chest's cube centre: (x, y - 0.5, z)),
// and the server answers two windows: the depot (type 180) and the Market inbox (type 280, 4 slots), then the inbox's
// line `OGINB1 <window> <title>` on the Market's speak type 200. Off the spot it answers a line (Message 239). The
// items move with the bag's nine moves; a drop names the cell under the pointer when that cell holds an item (onto a
// stack: they join; onto a bag: into it) and 255 on an empty cell (the server's choice), as the desktop does.
import { DEPOT_CHESTS, DEPOT_SPOTS } from "./depots.data.js";
import { rightClickItem, QUEST_NONE } from "../net/itemrecs.js";
import { freeWindow } from "./items.js";

export const DEPOT_TYPE = 180, INBOX_TYPE = 280;
export const DEPOT_SLOTS = 48;        // a depot's room with no Depot Space charges (the server's size_of; +25 a charge)
export const INBOX_SLOTS = 4;         // the House Box the inbox is drawn as
export const SPOT_SLACK = 0.5, SPOT_STAY = 0.85, FLOOR_SLACK = 1.1;   // og-world zones near_zone, reach DEPOT_STAY
export const INBOX_LINE = "OGINB1";

export const isDepot = (win) => !!win && win.itemType === DEPOT_TYPE;
export const isInbox = (win) => !!win && win.itemType === INBOX_TYPE;
export const isDepotWindow = (win) => isDepot(win) || isInbox(win);

// the server's near_zone: a spot cell within `slack` of (x, z) whose floor is within 1.1 of y + 0.2
export function onSpot(p, slack = SPOT_SLACK, spots = DEPOT_SPOTS) {
  if (!p) return false;
  for (const [sx, sy, sz] of spots) {
    if (Math.abs(sx - p.x) <= slack && Math.abs(sz - p.z) <= slack && Math.abs(sy - (p.y + 0.2)) <= FLOOR_SLACK) return true;
  }
  return false;
}

// the chest a game point lies in (a click's hit): its cube [x, y - 1 .. y] rounded, with half a cell of slack
export function chestAt(p, chests = DEPOT_CHESTS) {
  if (!p) return null;
  for (const c of chests) {
    const [cx, cy, cz] = c;
    if (Math.round(p.x) === cx && Math.round(p.z) === cz && p.y > cy - 1.6 && p.y < cy + 0.6) return c;
  }
  return null;
}

// the chests within r cells of p (x and z) and 3 floors' height
export const chestsNear = (p, r = 12, chests = DEPOT_CHESTS) =>
  chests.filter(([x, y, z]) => Math.abs(x - p.x) <= r && Math.abs(z - p.z) <= r && Math.abs(y - p.y) < 3);

// the spots that serve a chest: the zone's cells beside it (a ring of one cell), on its floor
export const spotsFor = ([cx, cy, cz], spots = DEPOT_SPOTS) =>
  spots.filter(([x, y, z]) => Math.max(Math.abs(x - cx), Math.abs(z - cz)) <= 1 && Math.abs(y - cy) <= 2);

// the nearest chest and its nearest spot from p, or null; within `r` cells (Infinity: the whole map)
export function nearestDepot(p, r = Infinity, chests = DEPOT_CHESTS, spots = DEPOT_SPOTS) {
  let best = null;
  for (const c of chests) {
    for (const s of spotsFor(c, spots)) {
      const d = Math.hypot(s[0] - p.x, s[2] - p.z) + Math.abs(s[1] - p.y) * 4;   // (another floor counts more)
      if (d <= r && (!best || d < best.d)) best = { chest: c, spot: s, d };
    }
  }
  return best;
}

// the right-click that opens the depot (the desktop's bytes: id 0, type 180, a free window, tag 0xFFFF, the cube's centre)
export const openRequest = ([cx, cy, cz], windows) =>
  rightClickItem(0, DEPOT_TYPE, freeWindow(windows), QUEST_NONE, { x: cx, y: cy - 0.5, z: cz });

// the slot a drop names: the cell's own index when it holds an item, else 255 (anywhere: the server's choice)
export const dropSlot = (win, cell) => (win && cell >= 0 && cell < win.items.length ? cell : 255);

// how many cells a window shows: the depot its room (48, or more when it holds more), the inbox 4, a bag its size
export function cellsOf(win, bagSize = 0) {
  const n = win.items.length;
  if (isDepot(win)) return Math.max(DEPOT_SLOTS, n);
  if (isInbox(win)) return Math.max(INBOX_SLOTS, n);
  return Math.max(n, bagSize || 0, 1);
}

// where a quick move (the desktop's shift-click; a tap on a phone with the depot open) sends an item: from the bag (or
// any other window, or an equipment slot) into the depot; from the depot or the inbox into the first other window (the
// backpack's); null when there is nowhere (no depot open). windows: Map index -> window. With the Market's Depot tab
// (`docked`: the indexes of the bags shown in it, `backpackId`: the worn backpack's id) a docked bag counts as the depot's
// side: from the depot or a docked bag into the backpack's window (the tab's own line: "quick move to your backpack"),
// never into another docked bag
export function quickTarget(from, windows, { docked = null, backpackId = null } = {}) {
  const list = [...windows].sort((a, b) => a[0] - b[0]);
  const depot = list.find(([, w]) => isDepot(w));
  if (!depot) return null;
  const fromWin = from.kind === "window" ? windows.get(from.index) : null;
  const inDock = !!docked && from.kind === "window" && docked.has(from.index);
  if ((fromWin && isDepotWindow(fromWin)) || inDock) {
    const free = ([i, w]) => !isDepotWindow(w) && !(docked && docked.has(i));
    const bag = (docked && backpackId != null && list.find(([i, w]) => free([i, w]) && w.containerId === backpackId)) || list.find(free);
    return bag ? { kind: "window", index: bag[0], slot: 255 } : null;
  }
  return { kind: "window", index: depot[0], slot: 255 };
}

// The Market's Depot tab's right pane: one row a bag window, in the character's order. First the backpack's window
// (`backpackId`: the equipped backpack's item id), then each bag open inside it right after the bag holding it, in its
// slot order, depth first; then the bags opened from the depot (`docked`: window index -> its path, the bag it was opened
// from first), in the depot's slot order, a bag inside one right after it; a depot bag whose place is no longer found
// (moved away while open) at the end, in the order it opened. A window opened in place stands for the bag it was opened
// from. -> [{index, depth, group: "char" | "depot", parent: the row's window holding it, or null}]
export function dockRows(windows, { backpackId = null, docked = new Map() } = {}) {
  const list = [...windows].sort((a, b) => a[0] - b[0]);
  const out = [], seen = new Set();
  const standsFor = (i, w) => docked.get(i)?.[0]?.id ?? w.containerId;
  const walk = (index, depth, group, parent, pool) => {
    seen.add(index);
    out.push({ index, depth, group, parent });
    for (const it of windows.get(index).items) {
      if (!it) continue;
      for (const [i, w] of pool) if (!seen.has(i) && standsFor(i, w) === it.itemId) walk(i, depth + 1, group, index, pool);
    }
  };
  const bags = list.filter(([, w]) => !isDepotWindow(w));
  const pack = backpackId == null ? null : bags.find(([, w]) => w.containerId === backpackId);
  if (pack) walk(pack[0], 0, "char", null, bags);
  const fromDepot = bags.filter(([i]) => docked.has(i));
  const depot = list.find(([, w]) => isDepot(w));
  for (const it of depot ? depot[1].items : []) {
    if (!it) continue;
    for (const [i, w] of fromDepot) if (!seen.has(i) && standsFor(i, w) === it.itemId) walk(i, 0, "depot", null, fromDepot);
  }
  for (const i of docked.keys()) if (!seen.has(i) && windows.has(i)) walk(i, 0, "depot", null, fromDepot);
  return out;
}

// The rows a fold leaves shown: a folded bag's row stays (its header), the bags inside it (its rows after it, deeper)
// are hidden with it. `folded(row)`: that row is folded.
export function shownRows(rows, folded) {
  const hidden = new Set(), shut = new Set();
  return rows.filter((r) => {
    if (r.parent != null && (hidden.has(r.parent) || shut.has(r.parent))) { hidden.add(r.index); return false; }
    if (folded(r)) shut.add(r.index);
    return true;
  });
}

// the inbox's line on the Market's channel: {index, title} (title null: that window is no longer the inbox), or null
export function inboxLine(rec) {
  if (rec.type !== "CreatureSpeak" || rec.speakType !== 200 || typeof rec.text !== "string") return null;
  const [tag, index, title] = rec.text.split("\t");
  if (tag !== INBOX_LINE || index == null) return null;
  return { index: Number(index), title: title && title !== "-" ? title : null };
}
