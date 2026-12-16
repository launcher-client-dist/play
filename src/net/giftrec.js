// A gift box's reward, byte for byte as the server's codec writes it, and the hello that asks for it. This file is the only
// place that knows the record's bytes; importing it is what makes the page read it. A server sends it only to a page that
// said the hello, so an older page never sees it (the chat line still tells the player).
//   GiftOpened (0x4F59): u8 version (1), u16 the box's item type, u8 the box's rarity, u16 the reward's item type,
//     u32 the count, u8 the reward's rarity, u8 where it went (0 the bag, 1 the depot), u32 the reward's item id (0 for
//     gold or a stack merged into one already held)
// One record per reward, after the box's item changes and before its chat line. The version is read first: a record of a
// version the page does not know is left alone, whatever its length.
// The line, on the mounts' speak type: "gifts hello 1" once a login.
import { registerServer, speakRequest } from "./records.js";

export const TAG_GIFT_OPENED = 0x4f59;
export const GIFT_VERSION = 1;
export const GIFT_SPEAK = 201;   // the mounts' speak type (never shown, never relayed)
export const GIFT_HELLO = "gifts hello 1";
export const WHERE_BAG = 0, WHERE_DEPOT = 1;
const BODY = 15;                 // version 1's bytes after the version

// -> {type: "GiftOpened", box, boxRarity, item, count, rarity, where, itemId}, or {type: "GiftOpened", unknown: true}
// for a version the page does not know or a version-1 record of another length (nothing shows for it)
export function readGiftOpened(r) {
  const version = r.u8();
  if (version !== GIFT_VERSION || r.left() !== BODY) { r.take(r.left()); return { type: "GiftOpened", unknown: true, version }; }
  return { type: "GiftOpened", box: r.u16(), boxRarity: r.u8(), item: r.u16(), count: r.u32(), rarity: r.u8(), where: r.u8(), itemId: r.u32() };
}
registerServer(TAG_GIFT_OPENED, readGiftOpened);

export const giftsHello = () => speakRequest(GIFT_SPEAK, GIFT_HELLO);
