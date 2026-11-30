// The trait tree's records, byte for byte as the server's codec reads and writes them. The points and the unlocked traits
// come in EnterGame's and UpdateStats' traits block (net/records.js); this file adds what the tree sends and the account's
// charges. Importing it is what makes the page read UpdateAccountItems.
//   UnlockTrait (52, the page's): u16 the trait to learn (the next rank's own key, as the desktop sends it); the server
//     answers with UpdateStats either way (a refused one changes nothing)
//   ResetTraits (UpdateStats' tag 43 from the page): u8 2 (the traits; 1 would be the stats); the server answers with
//     Message 123 (done: then UpdateAccountItems and UpdateStats) or Message 125 (u8: 0 "while dual-wielding", else "can't")
//   UpdateAccountItems (41, the server's): u8 n, n x (u8 account item type, u8 count), i64 premium until
import { Writer } from "./bytes.js";
import { registerServer } from "./records.js";

export const TRAIT_TAG = { UNLOCK: 52, RESET: 43, ACCOUNT_ITEMS: 41 };
// the reset's kind for traits, the Message ids of its answers, and the account item a reset spends ("Trait Reset")
export const RESET_TRAITS = 2, MSG_TRAITS_RESET = 123, MSG_CANT_RESET_TRAITS = 125, TRAIT_RESET_ITEM = 5;

export const unlockTrait = (key) => [TRAIT_TAG.UNLOCK, new Writer().u16(key).done()];
export const resetTraits = () => [TRAIT_TAG.RESET, new Writer().u8(RESET_TRAITS).done()];

registerServer(TRAIT_TAG.ACCOUNT_ITEMS, (r) => {
  const items = [];
  for (let n = r.u8(); n > 0; n--) items.push([r.u8(), r.u8()]);
  return { type: "UpdateAccountItems", items, premiumUntil: r.i64() };
});

// the unlocked traits from a traits block's words: trait t is bit (t - 1) % 32 of word floor((t - 1) / 32)
export function heldTraits(words) {
  const out = new Set();
  (words || []).forEach((w, i) => { for (let b = 0; b < 32; b++) if ((w >>> b) & 1) out.add(i * 32 + b + 1); });
  return out;
}
