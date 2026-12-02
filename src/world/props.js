// The map's doors and chests on the page, no DOM: what the desktop's right click on them sends (measured on the desktop
// client and its server in the sandbox). Where they are comes from the client's own map (props.data.js).
// - A door is a RightClickItem of the prop: item id 0, item type 257, a free window, the door's tag + 1 when the player
//   stands on its low side (the door's x, or z, greater than the player's along the axis it is crossed on), the clicked
//   leaf's place. The desktop walks next to the door first. The server decides: it moves the player across, or answers
//   a line ("The door is locked.", "The door is sealed. You need level N", "You cannot do this while in a fight.").
// - A chest (a barrel, a box, a pot, a sack) is a RightClickItem of the prop too: item id 0, its item type, a free
//   window, its quest tag (none: 0xFFFF), the cube's centre (x, y - 0.5, z). The server opens its window, gives a quest
//   chest's reward once ("The chest is empty." after), or answers why not ("The chest is locked.", "... sealed").
// - A house's door is the same click with the house's id as its tag, the same from both sides (no + 1: the next id is the
//   next house). The server takes the house's renter and guests across; anyone else gets its "locked" line.
// The server takes the click from up to 3 cells away (on either axis) and 3 in height.
import { DOORS, CHESTS } from "./props.data.js";
import * as HOUSES from "./houses.data.js";
import { rightClickItem, QUEST_NONE } from "../net/itemrecs.js";
import { freeWindow } from "./items.js";

export const DOOR_TYPE = 257;   // the item type every door's click names
export const REACH = 3;         // cells (on x and on z) the server takes a click from
export const HEIGHT = 3;        // and in height
export const PROP_PX = 30;      // a press this near a prop's centre on the screen is on it
export const HOUSE_FACE = 0.8;  // cells from a house door's middle, along its axis, a hit on its face may lie
export const MSG = { chestFound: 70, chestEmpty: 71, chestSealed: 73, chestLocked: 75, doorLocked: 76, doorSealed: 79, inFight: 14 };

// ---- doors: {tag, axis, y, cells: [[x, z], ...]}
export const doorList = (rows = DOORS) => rows.map(([tag, axis, y, cells]) => ({ tag, axis, y, cells }));
// a house's door: {tag: the house's id, axis, y, cells: [[x, z]], house: true}
export const houseDoorList = (rows = HOUSES.HOUSE_DOORS || []) => rows.map(([tag, axis, y, x, z]) => ({ tag, axis, y, cells: [[x, z]], house: true }));
let DOOR_LIST = null;
const doors = () => (DOOR_LIST ||= doorList().concat(houseDoorList()));

// the door a game point lies in (a click's hit): one of its cells, from its floor up two cubes; {door, cell} or null
export function doorAt(p, list = doors()) {
  if (!p) return null;
  const x = Math.round(p.x), z = Math.round(p.z);
  for (const d of list) {
    if (p.y < d.y - 0.6 || p.y > d.y + 2.6) continue;
    const cell = d.cells.find(([cx, cz]) => cx === x && cz === z);
    if (cell) return { door: d, cell };
  }
  // a house's door seen from in front: the hit on its face lies up to a cell's edge and a little past it along the axis
  // it is crossed on (its neighbours there are the two cells one stands on, never another prop)
  for (const d of list) {
    if (!d.house || p.y < d.y - 0.6 || p.y > d.y + 2.6) continue;
    const [cx, cz] = d.cells[0];
    if (d.axis === "x" ? z === cz && Math.abs(p.x - cx) <= HOUSE_FACE : x === cx && Math.abs(p.z - cz) <= HOUSE_FACE) return { door: d, cell: d.cells[0] };
  }
  return null;
}
// the doors within r cells of p (x and z) and 3 floors' height
export const doorsNear = (p, r = 12, list = doors()) =>
  list.filter((d) => Math.abs(d.y - p.y) < 3 && d.cells.some(([x, z]) => Math.abs(x - p.x) <= r && Math.abs(z - p.z) <= r));
// the leaf nearest a point (a double door has two)
export const nearestLeaf = (door, p) =>
  door.cells.reduce((b, c) => (Math.hypot(c[0] - p.x, c[1] - p.z) < Math.hypot(b[0] - p.x, b[1] - p.z) ? c : b));

// the side a player stands on: 1 on the low side (the door's coordinate greater than the player's), else 0
export function doorSide(door, cell, me) {
  const [cx, cz] = cell;
  return door.axis === "x" ? (cx > me.x ? 1 : 0) : (cz > me.z ? 1 : 0);
}
// the cell in front of the door on the player's side: where the walk ends before the click
export function doorFront(door, cell, me) {
  const step = doorSide(door, cell, me) ? -1 : 1;
  return door.axis === "x" ? { x: cell[0] + step, z: cell[1], y: door.y } : { x: cell[0], z: cell[1] + step, y: door.y };
}
// the right click on a door from where the player stands (the leaf's middle, a cube above its floor); a house's door
// names the house's id from either side
export const doorRequest = (door, cell, me, windows) =>
  rightClickItem(0, DOOR_TYPE, freeWindow(windows), door.tag + (door.house ? 0 : doorSide(door, cell, me)), { x: cell[0], y: door.y + 0.7, z: cell[1] });
export const doorInReach = (door, me, reach = REACH) =>
  Math.abs(door.y - me.y) < HEIGHT && door.cells.some(([x, z]) => Math.max(Math.abs(x - me.x), Math.abs(z - me.z)) <= reach);

// ---- chests: [x, y, z, item type, tag]
// the chest a game point lies in: its cube [x, y - 1 .. y] rounded, with half a cell of slack
export function chestAt(p, list = CHESTS) {
  if (!p) return null;
  const x = Math.round(p.x), z = Math.round(p.z);
  let best = null;
  for (const c of list) {
    if (c[0] !== x || c[2] !== z || p.y <= c[1] - 1.6 || p.y >= c[1] + 0.6) continue;
    if (!best || Math.abs(c[1] - 0.5 - p.y) < Math.abs(best[1] - 0.5 - p.y)) best = c;   // (a stack: the nearest cube)
  }
  return best;
}
export const chestsNear = (p, r = 12, list = CHESTS) =>
  list.filter(([x, y, z]) => Math.abs(x - p.x) <= r && Math.abs(z - p.z) <= r && Math.abs(y - p.y) < 3);
// the right click on a chest (the cube's centre)
export const chestRequest = ([x, y, z, type, tag], windows) =>
  rightClickItem(0, type, freeWindow(windows), tag || QUEST_NONE, { x, y: y - 0.5, z });
// the cube's centre (y - 0.5) against the player's standing height
export const chestInReach = ([x, y, z], me, reach = REACH) =>
  Math.max(Math.abs(x - me.x), Math.abs(z - me.z)) <= reach && Math.abs(y - 0.5 - me.y) < HEIGHT;
