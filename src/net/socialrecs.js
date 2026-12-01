// The social records, byte for byte as the server's codec writes and reads
// them, checked against the desktop client's own (WEB-TOWN-MENU's relay logs): the player trade (OpenTrade 59 both ways,
// CloseTrade 60 both ways, UpdateTrade 61 from the server; the client's 61 is AddItem / RemoveItem / Accept by its first
// byte), the friends (AddFriend 62, RemoveFriend 63, FriendState 64, FriendList 65) and the party requests (67-72) with
// the members' moves (78, 79). Registered into net/records.js's table: importing this file is what makes the page read them.
import { Writer } from "./bytes.js";
import { registerServer } from "./records.js";

export const SOCIAL_TAG = {
  OPEN_TRADE: 59, CLOSE_TRADE: 60, TRADE: 61, ADD_FRIEND: 62, REMOVE_FRIEND: 63, FRIEND_STATE: 64, FRIEND_LIST: 65,
  PARTY_INVITE: 67, PARTY_LEADER: 68, PARTY_KICK: 69, PARTY_ACCEPT: 70, PARTY_REFUSE: 71, PARTY_LEAVE: 72,
  PARTY_MOVE: 78, PARTY_TELEPORT: 79,
};
const T = SOCIAL_TAG;
// Feedback (73, the page's): u8 flags (0: the player's own words), the title, the body. The Report window's (ui/report.js);
// the server keeps it and answers with Message 110 (received) or 111 (not sent)
export const FEEDBACK_TAG = 73, MSG_REPORT = { received: 110, failed: 111 };
export const feedbackReport = (title, body) => [FEEDBACK_TAG, new Writer().u8(0).pstr(title).pstr(body).done()];
// a trade entry's flag bits (the third layout of an item entry: rarity 1, count 2, enchant 8)
export const TRADE_BITS = { rarity: 0x01, enchant: 0x08, count: 0x02 };
export const TRADE_ACCEPTED = 0x40000000, TRADE_PARTNER_ACCEPTED = 0x80000000;
// the Message ids the page reads: the party's (100 invited, 101 joined, 102 left, 103 refused, 104 revoked, 105 leader,
// 106 disbanded: u8 2, then a bool `own` and the other's name), the trade's (150 done, 151 cancelled, 152 failed) and the
// friends' (162 added, 164 removed)
export const MSG = { partyInvited: 100, partyJoined: 101, partyLeft: 102, partyRefused: 103, partyRevoked: 104, partyLeader: 105,
  partyDisbanded: 106, tradeDone: 150, tradeCancelled: 151, tradeFailed: 152, friendAdded: 162, friendRemoved: 164 };
// ConditionFlags' party bits
export const FLAG = { party: 0x08, leader: 0x10 };

function tradeEntry(r) {
  const itemId = r.u32(), flags = r.u8();
  if (flags & ~(TRADE_BITS.rarity | TRADE_BITS.enchant | TRADE_BITS.count)) throw new Error(`trade entry: flags ${flags}`);
  const itemType = r.u16();
  const rarity = flags & TRADE_BITS.rarity ? r.u8() : 0;
  const enchant = flags & TRADE_BITS.enchant ? r.u8() : 0;
  const count = flags & TRADE_BITS.count ? r.u16() : 1;
  return { itemId, itemType, count, rarity, enchant };
}
const tradeList = (r) => { const out = []; for (let n = r.u8(); n > 0; n--) out.push(tradeEntry(r)); return out; };
// UpdateTrade (61): u32 partner id | 0x40000000 (this side accepted) | 0x80000000 (the partner accepted), then the two
// offers, this side's first
function updateTrade(r) {
  const raw = r.u32();
  return { type: "UpdateTrade", partnerId: raw & 0x3fffffff, accepted: !!(raw & TRADE_ACCEPTED), partnerAccepted: !!(raw & TRADE_PARTNER_ACCEPTED),
    mine: tradeList(r), theirs: tradeList(r) };
}
registerServer(T.OPEN_TRADE, (r) => ({ type: "OpenTrade", playerId: r.u32() }));
registerServer(T.CLOSE_TRADE, () => ({ type: "CloseTrade" }));
registerServer(T.TRADE, updateTrade);
registerServer(T.ADD_FRIEND, (r) => ({ type: "AddFriend", name: r.pstr(), online: r.bool() }));
registerServer(T.REMOVE_FRIEND, (r) => ({ type: "RemoveFriend", name: r.pstr() }));
registerServer(T.FRIEND_STATE, (r) => ({ type: "FriendState", name: r.pstr(), online: r.bool() }));
registerServer(T.FRIEND_LIST, (r) => {
  const entries = [];
  for (let n = r.u8(); n > 0; n--) entries.push({ name: r.pstr(), online: r.bool() });
  return { type: "FriendList", entries };
});
registerServer(T.PARTY_MOVE, (r) => ({ type: "PartyMove", memberId: r.u32(), pos: r.pos() }));
registerServer(T.PARTY_TELEPORT, (r) => ({ type: "PartyTeleport", memberId: r.u32(), pos: r.pos() }));

// ---- the player's requests
const empty = (tag) => [tag, new Uint8Array(0)];
export const openTrade = (playerId) => [T.OPEN_TRADE, new Writer().u32(playerId).done()];
export const closeTrade = () => empty(T.CLOSE_TRADE);
// TradeAddItem: u8 1, u32 id, u16 count, P where it lies (a window's slot: x 2^31, as the moves)
export const tradeAddItem = (itemId, count, pos) => [T.TRADE, new Writer().u8(1).u32(itemId).u16(count).pos(pos).done()];
export const tradeRemoveItem = (itemId) => [T.TRADE, new Writer().u8(2).u32(itemId).done()];
// TradeAccept: u8 3, bool (the window's Offer Trade 1; its Cancel 0: the acceptance taken back, the window stays)
export const tradeAccept = (yes) => [T.TRADE, new Writer().u8(3).u8(yes ? 1 : 0).done()];
// AddFriendRequest: the name upper-cased, as the desktop's Add Vip sends it (the server finds the player by name)
export const addFriend = (name) => [T.ADD_FRIEND, new Writer().pstr(String(name).toUpperCase()).done()];
export const removeFriend = (name) => [T.REMOVE_FRIEND, new Writer().pstr(name).done()];
export const partyInvite = (target) => [T.PARTY_INVITE, new Writer().u32(target).done()];
export const partyKick = (target) => [T.PARTY_KICK, new Writer().u32(target).done()];
export const partyLeader = (target) => [T.PARTY_LEADER, new Writer().u32(target).done()];
// Accept, Refuse, Leave: empty, as the desktop sends them (the server takes the newest invitation)
export const partyAccept = () => empty(T.PARTY_ACCEPT);
export const partyRefuse = () => empty(T.PARTY_REFUSE);
export const partyLeave = () => empty(T.PARTY_LEAVE);
