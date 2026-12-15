// The walls the server puts up and takes down, laid over the map's grid for the click route planner (world/path.js).
//
// The map's grid is a picture of the world with every such wall standing: a lever's gate is a wall there (the cells
// beside it have no way into it), and a wall the server raises where the map is open is not in it at all. Walking by
// key already follows the server (it judges every step); a click route plans on the grid, so without this a route
// never goes through an opened gate and may run into a wall the server has added.
//
// What the page knows live: the server sends each such wall as a ground item of the magic wall type (ItemAppear) to
// every player within about 20 cells, and takes it away (EntityDisappear) when it goes. So:
//   - a cell holding one of those walls now is blocked at the wall's height, whatever the grid says;
//   - a cell where a removable wall stands on the map (a lever's wall: the world links' pack, world/links.js) with no wall there now, and near
//     enough that we would see the wall if it stood (TRUST_CELLS), is entered from a neighbour at its own height wherever
//     the cell's own way out points back to that neighbour (the grid took only the ways in away);
//   - farther away the grid is kept as it is (closed): we cannot know.
// A piece of house furniture the server holds solid comes the same way: a ground item marked solid (ItemAppear's
// `solid`), a wall for walking from its floor up two cubes while it lies there, gone with its EntityDisappear (the server
// shows it again, with or without the mark, whenever that changes). Its cell is blocked at its height like a wall's, and
// its neighbours lose their way into it: the key walk and the body's push (world/collide.js) judge by those ways, not by
// the blocked mark. Only walking: sight, aim, drops and clicks keep the map's grid.
// The grid's data are never changed: cellAt returns patched copies of the few cells concerned.
import { BAD } from "../vendor/cdata.js";
import { packWalls, packGen } from "./links.js";

export const WALL_ITEM = 80;     // the server's magic wall: a lever's gate, a wall it raises
export const TRUST_CELLS = 18;   // within this, a wall that stood would have come with the ground items
const REFRESH_MS = 250;
const SAME = 0.3;                // a neighbour's floor this close to the wall cell's is on the same level
const REACH = 1.2;               // a neighbour's floor this close to the wall's could step into its cell (world/path.js)
const DIRS = [[0, 1, 1, 4], [1, 0, 2, 8], [0, -1, 4, 1], [-1, 0, 8, 2]];   // dx, dz, the bit that way, the bit back
const key = (x, z) => `${x},${z}`;

// a ground item that stands as a wall for walking now: the server's magic wall, or a piece of furniture marked solid
export const isWall = (it) => !!it?.pos && (it.itemType === WALL_ITEM || !!it.solid);

// the layer of a cell a wall standing at height y (the cube it fills: one above the floor's stand) blocks
const blockedBy = (l, y) => Math.abs(l.stand + 0.2 - y) < 0.7;

// the ways into the cell (x, z) from its four neighbours taken away, on the neighbours' floors near a wall standing at y
function shutWaysIn(copyOf, x, z, y) {
  for (const [dx, dz, , back] of DIRS) {
    const n = copyOf(x + dx, z + dz);
    if (n) for (const l of n.layers) if (Math.abs(l.stand + 0.2 - y) <= REACH) l.exits &= ~back;
  }
}

// "x,z" -> [y, ...] of [[x, y, z], ...]
function byColumn(cells) {
  const m = new Map();
  for (const [x, y, z] of cells) {
    const k = key(x, z);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(y);
  }
  return m;
}

export class LiveWalls {
  // removable: [[x, y, z], ...] where a removable wall stands on the map (default: the world links' pack, read again
  // when a new pack came; none before the first one: the grid stays as it is); now: a clock in ms
  constructor({ removable = null, now = () => Date.now() } = {}) {
    this.fixed = removable ? byColumn(removable) : null;
    this.fromPack = null;
    this.packSeen = undefined;
    this.now = now;
    this.patch = new Map();   // "x,z" -> a patched copy of that cell
    this.at = -Infinity;
  }
  get removable() {
    if (this.fixed) return this.fixed;
    if (this.packSeen !== packGen() || !this.fromPack) { this.packSeen = packGen(); this.fromPack = byColumn(packWalls()); }
    return this.fromPack;
  }

  // the patches for the walls standing now (items: the world's ground items; me: where we stand, or null)
  refresh(cellAt, items, me) {
    const patch = new Map();
    const copyOf = (x, z) => {
      const k = key(x, z);
      if (patch.has(k)) return patch.get(k);
      const c = cellAt(x, z);
      if (!c) return null;
      const copy = { ...c, layers: c.layers.map((l) => ({ ...l })) };
      patch.set(k, copy);
      return copy;
    };
    // standing now: their cells blocked at their height
    const standing = new Map(), shut = [];
    for (const it of items) {
      if (!isWall(it)) continue;
      const x = Math.round(it.pos.x), z = Math.round(it.pos.z), k = key(x, z);
      if (!standing.has(k)) standing.set(k, []);
      standing.get(k).push(it.pos.y);
      const c = copyOf(x, z);
      if (c) for (const l of c.layers) if (blockedBy(l, it.pos.y)) l.bad |= BAD.object;
      if (it.solid) shut.push([x, z, it.pos.y]);
    }
    // gone (near enough to know): the ways in come back where the cell's own way out points back
    if (me) for (const [k, ys] of this.removable) {
      const [x, z] = k.split(",").map(Number);
      if (Math.max(Math.abs(x - me.x), Math.abs(z - me.z)) > TRUST_CELLS) continue;
      const up = standing.get(k) || [];
      const cell = patch.get(k) || cellAt(x, z);
      if (!cell) continue;
      for (const y of ys) {
        if (up.some((u) => Math.abs(u - y) < 0.7)) continue;   // (that wall stands: still closed)
        for (const w of cell.layers) {
          if (!blockedBy(w, y) || w.bad & BAD.object) continue;
          for (const [dx, dz, bit, back] of DIRS) {
            if (!(w.exits & bit)) continue;   // (no way out that side: the gate's own walls stay)
            const n = copyOf(x + dx, z + dz);
            if (!n) continue;
            for (const l of n.layers) if (Math.abs(l.stand - w.stand) <= SAME && !(l.bad & BAD.object)) l.exits |= back;
          }
        }
      }
    }
    // (last, so that no way given back above leads into a cell walled now)
    for (const [x, z, y] of shut) shutWaysIn(copyOf, x, z, y);
    this.patch = patch;
    this.at = this.now();
    return this;
  }

  // a cellAt for the planner: the grid's, with the walls of now laid over it (refreshed at most every REFRESH_MS)
  reader(cellAt, items, me) {
    return (x, z) => {
      if (this.now() - this.at > REFRESH_MS) this.refresh(cellAt, items(), me());
      return this.patch.get(key(x, z)) || cellAt(x, z);
    };
  }
}
