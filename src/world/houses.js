// The houses' rules on the page, no DOM. A house's sign is a map cube (item 259) whose specials tag is the house's id (the
// game client's own map: houses.data.js). Looking at one is a right-click of the cube (net/houserecs.js lookHouseSign);
// the server answers HouseInfo when the player stands within reach of the house's door, else a refusal line.
import { HOUSE_SIGNS } from "./houses.data.js";

export const REACH = 3;   // a click on a sign this near (cells) looks at it at once; farther, the page walks there first
export const SIGN_PX = 30;

// the sign a game point lies in (a click's hit): its cube [x, y - 1 .. y] rounded, with half a cell of slack
export function signAt(p, signs = HOUSE_SIGNS) {
  if (!p) return null;
  for (const s of signs) {
    const [, x, y, z] = s;
    if (Math.round(p.x) === x && Math.round(p.z) === z && p.y > y - 1.6 && p.y < y + 0.6) return s;
  }
  return null;
}
// the signs within r cells of p (x and z) and 3 floors' height
export const signsNear = (p, r = 12, signs = HOUSE_SIGNS) =>
  signs.filter(([, x, y, z]) => Math.abs(x - p.x) <= r && Math.abs(z - p.z) <= r && Math.abs(y - p.y) < 3);
export const signOf = (houseId, signs = HOUSE_SIGNS) => signs.find((s) => s[0] === houseId) || null;
// a sign is within reach of p: x and z (Chebyshev) within `reach`, the same floor
export const inReach = (p, [, x, y, z], reach = REACH) =>
  Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) <= reach && Math.abs(y - p.y) < 3;

// the renting state of a HouseInfo for its buttons: "free" (vacant), "mine" (the owner), "guest", "taken" (someone else's)
export const stateOf = (info) => (!info.rented ? "free" : info.owner ? "mine" : info.guest ? "guest" : "taken");
// which buttons a state offers: rent (a vacant house), renew and leave (the owner), renew too for a guest (the server lets a
// guest pay); guests only for the owner
export function actionsOf(info) {
  const s = stateOf(info);
  return { rent: s === "free", renew: s === "mine" || s === "guest", leave: s === "mine", guests: s === "mine" };
}
// can the player pay a rent now? both gold and a House Voucher (the server takes both); -> null, or what is missing
export const missingOf = (info) => (info.hasGold ? (info.hasVoucher ? null : "voucher") : info.hasVoucher ? "gold" : "both");

// whole days from `now` to `to` (rounded up), or null when there is no date
export const daysLeft = (to, now = Date.now()) => (to ? Math.max(0, Math.ceil((to.getTime() - now) / 86400000)) : null);
// a server time as text: the server writes local time read as UTC, so the UTC fields are its clock face
export const stamp = (d) => (d ? d.toISOString().slice(0, 16).replace("T", " ") : "");
// the name a guest is invited by: capitals, no spaces (the desktop's own HouseGuest sends it so; the server matches it)
export const guestName = (typed) => String(typed).replace(/\s+/g, "").toUpperCase();
// the guests' names of a Message 145's args (one string each)
export const guestsOf = (rec) => (rec.args || []).filter(([c]) => c === 0).map(([, v]) => v);

// the family name (HouseGuest option 3, owner only), as the desktop does it: the text is
// sent as typed (no trim, no folding); its input field holds at most FAMILY_MAX characters (150, the prefab's own limit, the same
// as the invite field) and the click is refused with "You need PvP Enabled to do that." (UINeedPvPEnabled) while the player's
// PvP is off: the WhiteSkull condition 6 in the player's conditions (bit 5). That holds for removing too (the same button with an
// empty text). The server: one House Voucher for a name, a name with a U+0000 refused, an empty name removes it for free.
export const FAMILY_MAX = 150;
export const PVP_CONDITION = 6;
export const pvpOn = (conditions) => !!((conditions ?? 0) & (1 << (PVP_CONDITION - 1)));
export const familyName = (typed) => String(typed ?? "").replace(/\u0000/g, "");
// can the owner set `typed` now? -> { ok, name, why }: why is "pvp" (PvP off), "voucher" (none held: the page's own, the server
// refuses it silently), "empty" (nothing typed: that is Remove), "long" (past FAMILY_MAX: the field cannot hold it), or null
export function familyCheck(info, typed, pvp = true) {
  const name = familyName(typed);
  const why = !pvp ? "pvp" : !info.hasVoucher ? "voucher" : !name ? "empty" : [...name].length > FAMILY_MAX ? "long" : null;
  return { ok: !why, name, why };
}
