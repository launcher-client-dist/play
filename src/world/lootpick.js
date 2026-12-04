// Loot bags on a touch screen: which ground item a tap opens, and the Loot button's choice (ui/lootbutton.js).
//
// - A loot bag is a ground item of a Loot Bag type (the game's item table) or a corpse the page saw drop (a creature that
//   just died here). Bones, skulls and anything else lying on the same spot are not bags.
// - A tap near a bag opens the bag, even with other items drawn on top of it or beside it (ui: view.pickItem with a
//   preference for bags, which also widens the bag's box a little).
// - The Loot button opens the nearest bag in reach (the server's reach for a map item: within MAP_ITEM_REACH cells and
//   under FLOOR_SLACK in height); a second press within CYCLE_MS opens the next one, round the list; the bag chosen is
//   the one highlighted.

export const LOOT_BAG_TYPES = new Set([36, 37, 38, 443, 444, 445]);   // "Loot Bag" (the game's item table)
export const MAP_ITEM_REACH = 12;   // cells (hypot, <=): the server's reach for a map item
export const FLOOR_SLACK = 3;       // height (<)
export const CYCLE_MS = 6000;       // a press within this of the last one goes on to the next bag

export const isBag = (it, isCorpse = () => false) => !!it && (LOOT_BAG_TYPES.has(it.itemType) || isCorpse(it.id));

// the bags in reach of `me` ({x, y, z}), nearest first (ties: the older id first, so the order holds still)
export function bagsInReach(items, me, isCorpse = () => false) {
  if (!me) return [];
  const out = [];
  for (const it of items) {
    if (!isBag(it, isCorpse) || !it.pos) continue;
    const d = Math.hypot(it.pos.x - me.x, it.pos.z - me.z);
    if (d <= MAP_ITEM_REACH && Math.abs(it.pos.y - me.y) < FLOOR_SLACK) out.push({ it, d });
  }
  out.sort((a, b) => a.d - b.d || a.it.id - b.it.id);
  return out.map((o) => o.it);
}

// the Loot button's choice: the nearest bag, or (pressed again soon) the next one after the last chosen
export class LootCycle {
  constructor(now = () => Date.now()) { this.now = now; this.last = null; this.at = -Infinity; }
  next(bags) {
    if (!bags.length) { this.last = null; return null; }
    let pick = bags[0];
    if (this.last != null && this.now() - this.at < CYCLE_MS) {
      const i = bags.findIndex((b) => b.id === this.last);
      if (i >= 0) pick = bags[(i + 1) % bags.length];
    }
    this.last = pick.id;
    this.at = this.now();
    return pick;
  }
  chose(id) { this.last = id; this.at = this.now(); }
}
