// The mount and cart records, byte for byte as the server's codec writes them, and the player's mount requests. This file
// is the only place that knows their bytes; importing it is what makes the page read them. A stock page drops them
// unseen (an unknown tag), as a desktop client without mounts does.
//   MountState (0x4F01): u32 actor, u16 mount (0: on foot), u8 flags (bit 0: instant, no getting on or off)
//   MountRoster (0x4F02): u16 selected, u8 riding, u8 n, n x (u16 mount, u16 health, u16 max health); to the player only
//   MountInfo (0x4F03): u8 n, n x (u16 mount, i16 speed, u16 heal item, u8 heal count, T8 the heal item's name)
//   MountText (0x4F04): u16 mount, u8 rows, rows x (T8 label en, T8 label pt, T8 value en, T8 value pt), T16 description
//     en, T16 description pt
//   MountRest (0x4F0D): u32 actor, u16 mount (0: none), u8 flags: the rider sits on that mount while MountState says 0
//   CartState (0x4F07): u32 actor, u16 mount (0: no cart), u16 cart type, u8 flags (instant 1, loaded 2, parked 4),
//     i16 yaw (tenths of a degree)
//   CartInfo (0x4F08): u8 n, n x (u16 mount, u16 cart type, u8 flags, u16 weight, u16 capacity, u8 entries, u8 slots,
//     u32 seconds left, f32 x, f32 y, f32 z): 27 bytes a cart, the parked mount's place in x, y, z order
//   CartTypes (0x4F09): u8 n, n x (u16 id, u8 flags, T8 key, T8 name en, T8 name pt, T16 description en, T16 description
//     pt, u8 rows, rows x 4 T8)
// T8 / T16: a u8 / u16 byte length, then UTF-8.
// The requests: a line on the mounts' own speak type, read whole by the server: "select <id>", "ride <id>", "dismount",
// "toggle", "heal <id>" (the server answers with MountRoster, and MountState to everyone who sees the rider).
import { registerServer, speakRequest } from "./records.js";

export const MOUNT_TAG = {
  STATE: 0x4f01, ROSTER: 0x4f02, INFO: 0x4f03, TEXT: 0x4f04, REST: 0x4f0d,
  CART_STATE: 0x4f07, CART_INFO: 0x4f08, CART_TYPES: 0x4f09,
};
export const MOUNT_SPEAK = 201;   // the mounts' speak type (never shown, never relayed)
export const INSTANT = 1;
export const CART_LOADED = 2, CART_PARKED = 4;

const dec = new TextDecoder();
const t8 = (r) => dec.decode(r.take(r.u8()));
const t16 = (r) => dec.decode(r.take(r.u16()));

export const readMountState = (r) => ({ type: "MountState", actorId: r.u32(), mountId: r.u16(), flags: r.u8() });
export const readMountRest = (r) => ({ type: "MountRest", actorId: r.u32(), mountId: r.u16(), flags: r.u8() });
export function readMountRoster(r) {
  const selected = r.u16(), riding = r.u8() !== 0, mounts = [];
  for (let n = r.u8(); n > 0; n--) mounts.push({ id: r.u16(), health: r.u16(), maxHealth: r.u16() });
  return { type: "MountRoster", selected, riding, mounts };
}
export function readMountInfo(r) {
  const mounts = [];
  for (let n = r.u8(); n > 0; n--) mounts.push({ id: r.u16(), speed: r.i16(), healItem: r.u16(), healCount: r.u8(), healName: t8(r) });
  return { type: "MountInfo", mounts };
}
export function readMountText(r) {
  const id = r.u16(), rows = [];
  for (let n = r.u8(); n > 0; n--) rows.push({ label: [t8(r), t8(r)], value: [t8(r), t8(r)] });
  return { type: "MountText", id, rows, description: [t16(r), t16(r)] };
}
export const readCartState = (r) => ({ type: "CartState", actorId: r.u32(), mountId: r.u16(), cartType: r.u16(), flags: r.u8(), yaw: r.i16() / 10 });
export function readCartInfo(r) {
  const carts = [];
  for (let n = r.u8(); n > 0; n--) {
    carts.push({ mount: r.u16(), cartType: r.u16(), flags: r.u8(), weight: r.u16(), capacity: r.u16(), entries: r.u8(), slots: r.u8(),
      secondsLeft: r.u32(), pos: { x: r.f32(), y: r.f32(), z: r.f32() } });
  }
  return { type: "CartInfo", carts };
}
export function readCartTypes(r) {
  const types = [];
  for (let n = r.u8(); n > 0; n--) {
    const id = r.u16(), flags = r.u8(), key = t8(r), name = [t8(r), t8(r)], description = [t16(r), t16(r)], rows = [];
    for (let k = r.u8(); k > 0; k--) rows.push([t8(r), t8(r), t8(r), t8(r)]);
    types.push({ id, flags, key, name, description, rows });
  }
  return { type: "CartTypes", types };
}

registerServer(MOUNT_TAG.STATE, readMountState);
registerServer(MOUNT_TAG.ROSTER, readMountRoster);
registerServer(MOUNT_TAG.INFO, readMountInfo);
registerServer(MOUNT_TAG.TEXT, readMountText);
registerServer(MOUNT_TAG.REST, readMountRest);
registerServer(MOUNT_TAG.CART_STATE, readCartState);
registerServer(MOUNT_TAG.CART_INFO, readCartInfo);
registerServer(MOUNT_TAG.CART_TYPES, readCartTypes);

// a request line -> the SpeakRequest record that carries it
export const mountRequest = (line) => speakRequest(MOUNT_SPEAK, line);
export const rideRequest = (id) => mountRequest(`ride ${id | 0}`);
export const selectRequest = (id) => mountRequest(`select ${id | 0}`);
export const healRequest = (id) => mountRequest(`heal ${id | 0}`);
export const dismountRequest = () => mountRequest("dismount");
export const toggleRequest = () => mountRequest("toggle");
// a right-click on a cart: the actor pulling it (a rider, or a parked mount); the server opens it or says whose it is
export const cartClick = (actor) => mountRequest(`cart click ${actor | 0}`);

// What the page keeps of them (world/state.js holds one): every actor's shown mount and cart, kept even before the actor
// is there (a record can come before its appear), and the player's own roster, catalog and texts.
export class Mounts {
  constructor() { this.reset(); }
  reset() {
    this.shown = new Map();    // actor id -> {mountId, instant}
    this.rest = new Map();     // actor id -> mount id it sits on
    this.carts = new Map();    // actor id -> {mountId, cartType, flags, yaw}
    this.roster = null;        // {selected, riding, mounts: [{id, health, maxHealth}]}; null: this server sent none (no mount UI)
    this.info = new Map();     // mount id -> {speed, healItem, healCount, healName}
    this.texts = new Map();    // mount id -> {rows, description}
    this.cartInfo = [];
    this.cartTypes = new Map();
  }
  apply(rec) {
    switch (rec.type) {
      case "MountState":
        this.rest.delete(rec.actorId);   // (every MountState ends a rest)
        if (rec.mountId) this.shown.set(rec.actorId, { mountId: rec.mountId, instant: !!(rec.flags & INSTANT) });
        else this.shown.delete(rec.actorId);
        return true;
      case "MountRest":
        if (rec.mountId) this.rest.set(rec.actorId, rec.mountId); else this.rest.delete(rec.actorId);
        return true;
      case "MountRoster": this.roster = { selected: rec.selected, riding: rec.riding, mounts: rec.mounts }; return true;
      case "MountInfo": for (const m of rec.mounts) this.info.set(m.id, m); return true;
      case "MountText": this.texts.set(rec.id, { rows: rec.rows, description: rec.description }); return true;
      case "CartState":
        if (rec.mountId) this.carts.set(rec.actorId, { mountId: rec.mountId, cartType: rec.cartType, flags: rec.flags, yaw: rec.yaw });
        else this.carts.delete(rec.actorId);
        return true;
      case "CartInfo": this.cartInfo = rec.carts; return true;
      case "CartTypes": for (const t of rec.types) this.cartTypes.set(t.id, t); return true;
      default: return false;
    }
  }
  // an actor gone from sight keeps nothing (its next appear brings its state again)
  forget(id) { this.shown.delete(id); this.rest.delete(id); this.carts.delete(id); }
  mountOf(id) { return this.shown.get(id)?.mountId || 0; }
  cartOf(id) { return this.carts.get(id) || null; }
}
