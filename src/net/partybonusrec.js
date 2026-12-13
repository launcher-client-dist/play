// The party's class bonus as the server tells it to the player it concerns (never about another player): the bonus's
// per cent, why there is none, who blocks it, and the classes that count; then whether the party's kills share their
// experience evenly, and why not. This file is the only place that knows the record's bytes; everything else reads the
// object it returns. Importing this file is what makes the page read it.
//
// The shape, as the server sends it:
//   u8 per cent (0, 10, 15), u8 reason, u32 the blocking member's id, T8 that member's name (empty: none),
//   u8 n, n x u8 class (1 Knight, 2 Mage, 3 Rogue; the Squire is never listed),
//   then the experience share (a newer server; an older one ends at the classes):
//   u8 share (1 shared evenly, 0 not), u8 share reason, u16 lowest level, u16 highest level (0: not a level gap),
//   u32 the member who stops it, T8 that member's name (empty: none)
// The record carries no text: the tooltip's lines are the page's own words (world/partybonus.js) from the reasons'
// codes, the levels and the member's name.
import { registerServer } from "./records.js";

export const TAG_PARTY_BONUS = 0x4f51;
// the reason byte -> its code (0: none, the bonus applies; 255: not in a party)
export const NOT_IN_PARTY = 255;
export const REASON_CODES = { 1: "one_class", 2: "idle", 3: "far", 4: "dead", 5: "away", 6: "too_many", 7: "tester" };
// the share reason byte -> its code (0: shared evenly; 255: not in a party)
export const SHARE_CODES = { 1: "level_gap", 2: "far", 3: "dead", 4: "other" };
const SHARE_FIXED = 10;   // share, reason, two levels, the member's id

const dec = new TextDecoder();
// the experience share, when the record carries it whole -> null (an older server, a record cut inside it, a share byte
// other than 0 or 1, a NUL in the name, or not in a party: nothing is said about the share) or
// {shared, reason: null | {code, who}, low, high} (a share reason the page does not know: "other")
function readShare(r) {
  if (r.left() < SHARE_FIXED + 1) return null;
  const share = r.u8(), why = r.u8(), low = r.u16(), high = r.u16();
  r.u32();
  const n = r.u8();
  if (n > r.left()) return null;
  const name = r.take(n);
  if (share > 1 || why === NOT_IN_PARTY || name.includes(0)) return null;
  if (share === 1) return { shared: true, reason: null, low, high };
  return { shared: false, reason: { code: SHARE_CODES[why] || "other", who: dec.decode(name) }, low, high };
}

// -> {type, inParty, percent, classes: [class...], reason: null | {code, who}, share?} (a reason byte the page does not
// know: code "unknown", so the icon still says there is no bonus; share only when the record carries it)
export function readPartyBonus(r) {
  const percent = r.u8(), why = r.u8();
  r.u32();
  const who = dec.decode(r.take(r.u8()));
  const classes = [];
  for (let n = r.u8(); n > 0; n--) classes.push(r.u8());
  const inParty = why !== NOT_IN_PARTY;
  const reason = !inParty || why === 0 ? null : { code: REASON_CODES[why] || "unknown", who };
  const out = { type: "PartyBonus", inParty, percent: inParty ? percent : 0, classes, reason };
  const share = readShare(r);
  if (share && inParty) out.share = share;
  return out;
}
registerServer(TAG_PARTY_BONUS, readPartyBonus);
