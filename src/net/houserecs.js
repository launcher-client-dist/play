// The houses' records, byte for byte as the server's codec writes and reads them:
// HouseInfo (54, the sign's answer) and the player's requests, RentHouse (55), RenewHouseRent (56), LeaveHouseRent (57)
// and HouseGuest (76). A sign is looked at with RightClickItem (item id 0, item type 259, tag = the house's id). Importing
// this file registers HouseInfo into net/records.js's table.
import { Writer } from "./bytes.js";
import { registerServer } from "./records.js";
import { rightClickItem } from "./itemrecs.js";

export const HOUSE_TAG = { INFO: 54, RENT: 55, RENEW: 56, LEAVE: 57, GUEST: 76 };
export const SIGN_TYPE = 259;
// the flags byte: 1 rented, 2 the viewer owns it, 4 the viewer is a guest, 8 inside the renew window, 16 the viewer has the
// gold, 32 the viewer has a House Voucher, 64 a family name follows (0x80 is read by no layout)
export const HOUSE = { rented: 0x01, owner: 0x02, guest: 0x04, renew: 0x08, gold: 0x10, voucher: 0x20, family: 0x40 };
// HouseGuest's option byte
export const GUEST = { list: 0, invite: 1, kick: 2, family: 3 };
// the Message ids the houses answer with: 140 rented / renewed (bool: a new rent), 141 too many houses (u8 the limit), 142
// not enough gold or no voucher (price, days, your gold), 143 not in the renew window, 144 the door is locked, 145 the
// guests (one string each), 146 left, 147 the rent is running out
export const MSG = { done: 140, tooMany: 141, noMoney: 142, notYet: 143, locked: 144, guests: 145, left: 146, runningOut: 147 };

// DateTime.ToBinary of the server's time (local time read as UTC): ticks of 100 ns since 0001-01-01, the top two bits the
// kind. -> a Date, or null for 0 (the server's "never": year 1)
const EPOCH_OFFSET_MS = 62135596800000n;
export function dateOf(binary) {
  const ticks = BigInt.asUintN(62, BigInt(binary));
  if (ticks === 0n) return null;
  return new Date(Number(ticks / 10000n - EPOCH_OFFSET_MS));
}

// HouseInfo: u16 id, S name, S description, u8 flags, then vacant (u16 timesRented, u16 price, u8 days) or rented (S owner,
// and for the owner or a guest: S lastPaymentBy, u16 price, u8 days, five i64 dates), then [S family]
function houseInfo(r) {
  const id = r.u16(), name = r.pstr(), description = r.pstr(), flags = r.u8();
  const out = { type: "HouseInfo", id, name, description, flags, rented: !!(flags & HOUSE.rented), owner: !!(flags & HOUSE.owner),
    guest: !!(flags & HOUSE.guest), canRenew: !!(flags & HOUSE.renew), hasGold: !!(flags & HOUSE.gold), hasVoucher: !!(flags & HOUSE.voucher),
    tenant: "", timesRented: 0, price: 0, days: 0, lastPaymentBy: "", rentedAt: null, lastPayment: null, paidUntil: null,
    renewFrom: null, renewTo: null, family: "" };
  if (!out.rented) {
    out.timesRented = r.u16(); out.price = r.u16(); out.days = r.u8();
  } else {
    out.tenant = r.pstr();
    if (flags & (HOUSE.owner | HOUSE.guest)) {
      out.lastPaymentBy = r.pstr(); out.price = r.u16(); out.days = r.u8();
      const d = [r.i64(), r.i64(), r.i64(), r.i64(), r.i64()].map(dateOf);
      [out.rentedAt, out.lastPayment, out.paidUntil, out.renewFrom, out.renewTo] = d;
    }
  }
  if (flags & HOUSE.family) out.family = r.pstr();
  return out;
}
registerServer(HOUSE_TAG.INFO, houseInfo);

// ---- the player's requests
const idOnly = (tag) => (houseId) => [tag, new Writer().u16(houseId).done()];
export const rentHouse = idOnly(HOUSE_TAG.RENT);
export const renewHouseRent = idOnly(HOUSE_TAG.RENEW);
export const leaveHouseRent = idOnly(HOUSE_TAG.LEAVE);
// HouseGuest: u16 house, u8 option, [S name] (a List has no name)
export const houseGuest = (houseId, option, name = null) => {
  const w = new Writer().u16(houseId).u8(option);
  if (name != null) w.pstr(name);
  return [HOUSE_TAG.GUEST, w.done()];
};
// the look at a sign: RightClickItem (id 0, type 259, a free window, tag = the house id, the sign's cube centre)
export const lookHouseSign = (houseId, [, x, y, z], windowIndex = 0) =>
  rightClickItem(0, SIGN_TYPE, windowIndex, houseId, { x, y: y - 0.5, z });
