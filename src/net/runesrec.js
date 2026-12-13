// An item's second rune (ItemRunes, ours): the server sends it right before each item record that names an item with a
// second rune, and with a 0 when that rune goes. This file is the only place that knows the record's bytes; the page
// keeps what it says per item (world/state.js) and shows it as the first rune is shown. Importing this file is what makes
// the page read it.
//
// The shape, as the server sends it:
//   u8 version (1), u8 n, n x {u32 item id, u8 enchant (1..64: the rune item is 362 + it; 0: that item has no second
//   rune), u8 flags (bit 0 "counts": the rune counts for this player's own numbers; the other bits are left alone)}
// A version the page does not know is read and left alone; a body that does not read whole, or an enchant past 64, is
// left alone too: nothing changes.
import { registerServer } from "./records.js";

export const TAG_ITEM_RUNES = 0x4f54;
export const ITEM_RUNES_V = 1;
export const RUNE_COUNTS = 0x01;
const MAX_ENCHANT = 64;

const skip = (r) => { r.take(r.left()); return { type: "ItemRunes", ignored: true, entries: [] }; };

// -> {type: "ItemRunes", ignored, entries: [{itemId, enchant, counts}]}
export function readItemRunes(r) {
  if (r.left() < 1 || r.u8() !== ITEM_RUNES_V) return skip(r);
  try {
    const entries = [];
    for (let n = r.u8(); n > 0; n--) {
      const itemId = r.u32(), enchant = r.u8(), flags = r.u8();
      if (enchant > MAX_ENCHANT) return skip(r);
      entries.push({ itemId, enchant, counts: !!(flags & RUNE_COUNTS) });
    }
    return { type: "ItemRunes", ignored: false, entries };
  } catch {
    return skip(r);
  }
}
registerServer(TAG_ITEM_RUNES, readItemRunes);
