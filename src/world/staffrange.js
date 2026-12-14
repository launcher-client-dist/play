// A staff's fixed magic damage range, as the server draws a staff's swing: a whole number in the range, both ends
// included. Each staff below has its range for a common item; the item's rarity raises both ends as it raises an item's
// stats (floor((1 + bonus) * v) in single precision, bonus 0.2 / 0.3 / 0.4 / 0.5 for uncommon .. legendary, none for any
// other rarity). The server sends no range: the tooltip knows it from the item and the rarity it already has. Any other
// staff and every wand keep their Damage line. The hit ignores Defense and Armor. The range is the hit's base: the
// bonus Damage from gear and traits (the Damage attribute less the character's base Damage and less the staff's own
// Damage stat), then trait damage, then True Damage come on top of it, not in it, so a staff with no other gear hits
// exactly its range; the tooltip shows the item's own base range only, labelled as base.
export const STAFF_BANDS = new Map([
  [89, [10, 20]],    // Wooden Staff
  [39, [15, 25]],    // Crystal Staff
  [461, [15, 25]],   // Bachall
  [353, [20, 30]],   // Ancient Staff
  [132, [25, 30]],   // Unholy Staff
  [253, [30, 40]],   // Stone Staff
  [61405, [18, 35]], // Frozen Staff
]);
const BONUS = [0, 0.2, 0.3, 0.4, 0.5];

// one end at rarity r, as an item stat: a small value steps up by the rarity, a larger one by its bonus (single precision)
export function rarityEnd(v, r) {
  if (!r || !v) return v;
  if (Math.abs(v) < 10) return v + Math.max(0, Math.min(3, r - 1));
  const f = Math.fround;
  const bk = f(f(BONUS[r] ?? 0) * 1);
  const factor = v > 0 ? f(bk + 1) : f(2 - f(bk + 1));
  return Math.floor(f(factor * f(v)));
}

// [low, high] of a staff of `type` at `rarity`, or null for an item without a fixed range
export function staffRange(type, rarity = 0) {
  const b = STAFF_BANDS.get(Number(type));
  return b ? [rarityEnd(b[0], rarity), rarityEnd(b[1], rarity)] : null;
}
