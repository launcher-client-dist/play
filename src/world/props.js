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
export const PROP_PX = 30;      // a ladder: a press this near its rungs on the screen is on it
export const DOOR_BOX = [-0.3, 0.7];   // a door's cube, from its standing height: where a press on a door counts
export const DOOR_TALL = 1.9;   // a door's leaf stands this high over its standing height (its upper half is over its cube)
export const OWN = 0.35;        // a prop's model may stand this far out of its cube (a big chest's sides, its handles)
export const HALF = 0.48;       // half a prop's cube, across
export const BIG_CHEST = 267;   // the item type whose model takes a press over its cube too
export const LID = [0.1, 0.17]; // a lid: a press on the model this far out of the cube's sides, this far over its top, is on the prop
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

// ---- a press on a prop, as the desktop takes it: the line of sight from the pointer goes through the map's cubes and
// the first one it meets that the screen shows decides. A prop is its cell's whole cube (a chest, a barrel, a lever:
// the cube under its top; a door: one cube at standing height), so a press anywhere on that cube's faces is on the
// prop, its model's own shape aside; a wall or another prop's cube in front takes the press instead. A model that
// stands over its cube (the big chest's lid) also takes a press on that part.
// a prop's cube: [x0, y0, z0, x1, y1, z1]
// (a hair inside the cell: a press on the very edge is the neighbour's)
export const cubeOf = (x, top, z) => [x - HALF, top - 1, z - HALF, x + HALF, top, z + HALF];
export const doorCube = (door, [x, z]) => [x - HALF, door.y + DOOR_BOX[0], z - HALF, x + HALF, door.y + DOOR_BOX[1], z + HALF];
const grown = (b, side, up) => [b[0] - side, b[1], b[2] - side, b[3] + side, b[4] + up, b[5] + side];
// a press's entries: {cube, own (what its own model may fill: never in its own way), lid (a hit there is on it), prop}
export const chestEntry = (c) => { const cube = cubeOf(c[0], c[1], c[2]); return { cube, own: grown(cube, OWN, OWN), lid: c[3] === BIG_CHEST ? grown(cube, LID[0], LID[1]) : null, prop: { kind: "chest", chest: c } }; };
export const doorEntry = (door, cell) => { const cube = doorCube(door, cell); return { cube, own: grown(cube, OWN, door.y + DOOR_TALL - cube[4]), lid: null, prop: { kind: "door", door, cell } }; };
export const linkEntry = (l) => { const cube = cubeOf(l.x, l.y, l.z); return { cube, own: grown(cube, OWN, OWN), lid: null, prop: { kind: "link", link: l } }; };
// how far along the line {o, d} it enters the cube (0 when it starts inside), or null when it misses
export function enterCube({ o, d }, b) {
  let t0 = 0, t1 = Infinity;
  for (const [k, lo, hi] of [["x", b[0], b[3]], ["y", b[1], b[4]], ["z", b[2], b[5]]]) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < lo || o[k] > hi) return null; continue; }
    let a = (lo - o[k]) / d[k], c = (hi - o[k]) / d[k];
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t0 > t1) return null;
  }
  return t0;
}
const inBox = (p, b) => p.x >= b[0] && p.x <= b[3] && p.y >= b[1] && p.y <= b[4] && p.z >= b[2] && p.z <= b[5];
// the prop a line of sight meets first: entries as above, line = {o, d, top (nothing above it is drawn)}, hit = the first
// thing drawn along the line ({x, y, z, t}, or null). null when it meets none, or something drawn that is not the
// prop's own model stands in front of the nearest one's cube
export function propOnLine(line, hit, entries) {
  let best = null, bestT = Infinity;
  for (const e of entries) {
    if (line.top != null && e.cube[1] > line.top + 0.01) continue;
    const t = enterCube(line, e.cube);
    if (t != null && t < bestT) { bestT = t; best = e; }
  }
  if (best) return hit && hit.t < bestT - 0.05 && !inBox(hit, best.own) ? null : best.prop;
  // no cube on the line: the model's part over its cube (clear of the floor around it)
  if (hit) for (const e of entries) if (e.lid && hit.y > e.cube[1] + 0.2 && inBox(hit, e.lid)) return e.prop;
  return null;
}
