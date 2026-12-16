// The social state on the page, no DOM: the friends list, the party flags, the party invitations, the trade (a request,
// the window, the two offers). It listens from the first record (the friends list comes in the login's own burst, before
// any window of the page exists), so the page makes it right after the session, before it enters.
// The rules, measured on the desktop client in the sandbox (WEB-TOWN-MENU's relay logs):
// - the party: an invitation is Message 100 with `own` false and the inviter's name; Accept, Refuse and Leave are empty
//   records (the server takes the newest invitation); ConditionFlags' bit 0x08 is "in a party", 0x10 "its leader";
// - the trade: asking sends OpenTrade(them) and the server answers OpenTrade(them) to us (the window opens) and
//   OpenTrade(us) to them (a request: "{0} wishes to trade."); the one asked joins with OpenTrade(asker); the offers come
//   as UpdateTrade (this side's first, the two acceptances); the swap or a close ends it (CloseTrade, Message 150 done,
//   151 cancelled, 152 failed);
// - the friends: FriendList at the login, AddFriend / RemoveFriend answers, FriendState when one logs in or out.
import { MSG, FLAG } from "../net/socialrecs.js";
import { layerNear } from "./path.js";
import { CUBE } from "../vendor/cdata.js";

const argOf = (rec, code) => rec.args?.find(([c]) => c === code)?.[1];

export class Social {
  constructor(world, now = () => Date.now()) {
    this.world = world; this.now = now;
    this.reset();
    this.listeners = new Set();
    world.on((rec) => { if (this.read(rec)) for (const fn of this.listeners) fn(rec); });
  }
  reset() {
    this.friends = new Map();    // name -> online
    this.flags = new Map();      // entity id -> ConditionFlags' bits
    this.invites = new Map();    // inviter's name -> when (Message 100, own false)
    this.requests = new Map();   // player id -> when: they asked us to trade
    this.asked = null;           // the player we asked to trade (our OpenTrade)
    this.trade = null;           // {partner, joined, mine, theirs, accepted, partnerAccepted}
    this.lastTradeEnd = null;    // the Message that ended the last trade (150, 151, 152)
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  // a record from the server -> true when it changed something here
  read(rec) {
    switch (rec.type) {
      case "EnterGame": this.reset(); return true;
      case "FriendList": this.friends = new Map(rec.entries.map((e) => [e.name, e.online])); return true;
      case "AddFriend": case "FriendState": this.friends.set(rec.name, rec.online); return true;
      case "RemoveFriend": this.friends.delete(rec.name); return true;
      case "ConditionFlags": this.flags.set(rec.entityId, rec.flags); return true;
      case "OpenTrade":
        if (this.asked === rec.playerId || this.trade?.partner === rec.playerId) {   // our own ask (or a join): the window
          this.trade = this.trade?.partner === rec.playerId ? this.trade : { partner: rec.playerId, joined: false, mine: [], theirs: [], accepted: false, partnerAccepted: false };
          this.requests.delete(rec.playerId);
        } else this.requests.set(rec.playerId, this.now());   // they ask us
        return true;
      case "UpdateTrade":
        this.trade = { partner: rec.partnerId, joined: true, mine: rec.mine, theirs: rec.theirs, accepted: rec.accepted, partnerAccepted: rec.partnerAccepted };
        this.requests.delete(rec.partnerId);
        return true;
      case "CloseTrade": this.trade = null; this.asked = null; this.requests.clear(); return true;   // (a request withdrawn too)
      case "Message": {
        const own = argOf(rec, 1), name = argOf(rec, 0);
        if (rec.kind === MSG.partyInvited && own === false && name) { this.invites.set(name, this.now()); return true; }
        if ((rec.kind === MSG.partyJoined || rec.kind === MSG.partyRefused || rec.kind === MSG.partyRevoked) && own === false) {
          if (rec.kind === MSG.partyJoined) this.invites.clear(); else if (name) this.invites.delete(name);
          return true;
        }
        if (rec.kind === MSG.tradeDone || rec.kind === MSG.tradeCancelled || rec.kind === MSG.tradeFailed) {
          this.trade = null; this.asked = null; this.requests.clear(); this.lastTradeEnd = rec.kind; return true;
        }
        return false;
      }
      case "EntityDisappear":   // (out of view: its request and its party flags go; they come back with it)
        if (rec.creature) { this.requests.delete(rec.entityId); this.flags.delete(rec.entityId); }
        return false;
      default: return false;
    }
  }
  // we asked `id` to trade (our OpenTrade is on its way)
  askedTrade(id) { this.asked = id; }
  inParty(id) { return !!((this.flags.get(id) || 0) & FLAG.party); }
  leads(id) { return !!((this.flags.get(id) || 0) & FLAG.leader); }
  invitedBy(name) { return this.invites.has(name); }
  tradingWith(id) { return this.trade?.partner === id; }
}

// is player `id` in a party, as a member or as its leader?
export function inAnyParty(social, id) { return social.inParty(id) || social.leads(id); }

// is the cell `p` (a standing position) in a protection zone (the grid's floor cube under it carries the PZ bit)?
export function inPz(grid, p) {
  if (!grid || !p) return false;
  const cell = grid.cellAt(Math.round(p.x), Math.round(p.z));
  const l = layerNear(cell, p.y);
  if (!l) return false;
  const cube = cell.cubes.find((c) => c.y === l.f);
  return !!cube && !!(cube.flags & CUBE.pz);
}

// the player menu's rows for player `target` ({id, name}), in the desktop's order (its Ctrl + click menu: Message, Copy
// Name, Offer Trade, Follow, Invite / Accept + Refuse / Leave Party, Report Player, Mute, Add Vip), with Attack last, only
// outside protection zones (here: neither of us in one)
// Our own character (Ctrl + click on it, as the desktop's menu on yourself): Copy Name and Leave Party, only while we are
// in a party (a member or its leader); out of a party, no row (the menu does not open).
export function menuRows(social, target, { meId, pz = false } = {}) {
  if (meId != null && target.id === meId) return inAnyParty(social, meId) ? ["copy", "partyLeave"] : [];
  const rows = ["message", "copy"];
  if (!social.tradingWith(target.id)) rows.push(social.requests.has(target.id) ? "tradeJoin" : "trade");
  rows.push("follow");
  if (social.invitedBy(target.name)) rows.push("partyAccept", "partyRefuse");
  else if (social.inParty(meId) && social.inParty(target.id)) {
    rows.push("partyLeave");
    if (social.leads(meId)) rows.push("partyKick");
  } else if (!social.inParty(meId) || social.leads(meId)) rows.push("partyInvite");
  else rows.push("partyLeave");
  rows.push("report", "mute");
  rows.push(social.friends.has(target.name) ? "friendRemove" : "friendAdd");
  if (!pz) rows.push("attack");
  return rows;
}
