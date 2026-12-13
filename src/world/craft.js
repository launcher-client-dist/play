// Crafting on the page, no DOM. The server does the crafting; the page only says what the desktop says:
// - an item dropped on the map (a fire, a pan, an anvil, a rune table) or on another item to join them is the ordinary
//   move (MoveInventoryToMap / MoveContainerToMap / MoveMapToMap: world/items.js): the server reads the cell; a drop
//   over a fire names the fire's own cell (fireDrop), not the ground beside or behind it;
// - a knife held in a hand cuts, an item used in the bag: the ordinary use (RightClickItem on the item);
// - a right click on a fire, a well or a cauldron is a RightClickItem of the prop (item id 0, its item type, a free window,
//   tag 0xFFFF, the cube's centre (x, y - 0.5, z)), as the depot chest's: the server then cooks, burns or fills what is in
//   the hands. Where the props lie comes from the client's own map (craftprops.data.js).
import { rightClickItem, QUEST_NONE } from "../net/itemrecs.js";
import { freeWindow } from "./items.js";
import { CRAFT_PROPS } from "./craftprops.data.js";

export const PROP = { fire: 256, well: 78, cauldron: 79 };
export const REACH = 3;   // a tap uses a prop this near (cells); farther, the tap is the ordinary walk

// how far above its cube's top a prop's own model reaches (cells), as the desktop takes a click on it: a cauldron is one
// piece, its pot, its rim and the frame over it, about a cell and a third above its cube (the whole of it shows the fill
// hint and fills); a well's posts and roof and a fire's hood are other pieces, in the cubes above, that do neither: those
// props are their cube only
export const TOP = { [PROP.cauldron]: 1.6 };
const ABOVE = 0.6;

// the prop a game point lies in (a click's hit): its cube [x, y - 1 .. y] rounded, with half a cell of slack (a
// cauldron: up to its model's top, TOP)
export function propAt(p, props = CRAFT_PROPS) {
  if (!p) return null;
  for (const c of props) {
    const [cx, cy, cz, type] = c;
    if (Math.round(p.x) === cx && Math.round(p.z) === cz && p.y > cy - 1.6 && p.y < cy + (TOP[type] ?? ABOVE)) return c;
  }
  return null;
}
// an item let go over a cooking fire lands on the fire itself, as on the desktop (its drop names the cube under the
// pointer: the fire's cell, one above the fire's cube): two ingredients dropped there join on the fire. hit: the first
// thing under the pointer (a game point) -> the drop's position, or null (no fire there: the ordinary drop)
export function fireDrop(hit, props = CRAFT_PROPS) {
  const c = propAt(hit, props);
  return c && c[3] === PROP.fire ? { x: c[0], y: c[1] + 1, z: c[2] } : null;
}
// the props within r cells of p (x and z) and 3 floors' height
export const propsNear = (p, r = 12, props = CRAFT_PROPS) =>
  props.filter(([x, y, z]) => Math.abs(x - p.x) <= r && Math.abs(z - p.z) <= r && Math.abs(y - p.y) < 3);
// the right click on a prop (the desktop's bytes: CaptureD cap8)
export const propRequest = ([cx, cy, cz, type], windows) =>
  rightClickItem(0, type, freeWindow(windows), QUEST_NONE, { x: cx, y: cy - 0.5, z: cz });
