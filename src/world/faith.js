// The Faith slot under the inventory ("Faith: 120"): what it shows and in which colour. The server keeps the Faith above
// 120 as a reserve (net/faithrec.js); the slot shows the sum, Faith + reserve (e.g. 126), and the number turns green when
// that sum is above 120. No reserve (none came, or 0): exactly as before, the Faith in its own colour. The desktop
// draws the same (its Faith slot, the same sum, the same green).
export const FAITH_CAP = 120;                    // the Faith the game shows at most without a reserve
export const FAITH_COLOR = [205, 247, 226];      // the slot's number in the desktop's own colour at Faith 100 and up (#CDF7E2)
export const FAITH_GREEN = [92, 230, 92];        // above the cap: #5CE65C, the same green the desktop writes

// -> {value, green}: the number the slot shows and whether it is drawn green
export function faithShown(faith, reserve) {
  const f = Number.isFinite(faith) ? faith : null;
  const r = Number.isFinite(reserve) && reserve > 0 ? Math.floor(reserve) : 0;
  if (f == null) return { value: "", green: false };
  if (!r) return { value: f, green: false };
  const sum = f + r;
  return { value: sum, green: sum > FAITH_CAP };
}
