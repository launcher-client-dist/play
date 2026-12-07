// The party's class bonus as the server tells it to the player it concerns (never about another player): the bonus's
// per cent, why there is none, who blocks it, and the classes that count. This file is the only place that knows the
// record's bytes; everything else reads the object it returns. Importing this file is what makes the page read it.
//
// The shape, as the server sends it:
//   u8 per cent (0, 10, 15), u8 reason, u32 the blocking member's id, T8 that member's name (empty: none),
//   u8 n, n x u8 class (1 Knight, 2 Mage, 3 Rogue; the Squire is never listed)
// The record carries no text: the tooltip's lines are the page's own words (world/partybonus.js) from the reason's
// code and the member's name.
import { registerServer } from "./records.js";

export const TAG_PARTY_BONUS = 0x4f51;
// the reason byte -> its code (0: none, the bonus applies; 255: not in a party)
export const NOT_IN_PARTY = 255;
export const REASON_CODES = { 1: "one_class", 2: "idle", 3: "far", 4: "dead", 5: "away", 6: "too_many", 7: "tester" };

const dec = new TextDecoder();
// -> {type, inParty, percent, classes: [class...], reason: null | {code, who}} (a reason byte the page does not know:
// code "unknown", so the icon still says there is no bonus)
export function readPartyBonus(r) {
  const percent = r.u8(), why = r.u8();
  r.u32();
  const who = dec.decode(r.take(r.u8()));
  const classes = [];
  for (let n = r.u8(); n > 0; n--) classes.push(r.u8());
  const inParty = why !== NOT_IN_PARTY;
  const reason = !inParty || why === 0 ? null : { code: REASON_CODES[why] || "unknown", who };
  return { type: "PartyBonus", inParty, percent: inParty ? percent : 0, classes, reason };
}
registerServer(TAG_PARTY_BONUS, readPartyBonus);
