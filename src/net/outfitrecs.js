// The Outfit window's records, byte for byte as the desktop sends and reads them:
//   CreatureOutfitRequest (15, the page's): the Outfit block the window chose: u8 left hand, u8 right hand, u16 actor
//     type, u8 flags, u8 level (the model variant: level n is n - 1), u8 5, 5 x (f32 r, g, b) (hair, skin, main, second,
//     detail). The server answers UpdateAccountItems (one Outfit Change spent) and CreatureOutfit (15) to everyone in
//     view; a refused one gets no answer.
//   OutfitUnlock (0x4F3C, the server's): the outfit levels a profession's reward gave: u8 n, n x (u16 actor type, u8 level
//     2-3). Sent after the page says "outfits 1" on the professions' channel (204), with every level held (an empty list
//     too), and again after each new one; each record replaces the list.
import { Writer } from "./bytes.js";
import { registerServer, speakRequest } from "./records.js";

export const TAG_CREATURE_OUTFIT = 15;
export const TAG_OUTFIT_UNLOCK = 0x4f3c;
export const OUTFITS_CHANNEL = 204;

// the request: o = {leftHand, rightHand, actorType, flags, variant, colors: 5 x [r, g, b]}
export function outfitRequest(o) {
  const w = new Writer().u8(o.leftHand | 0).u8(o.rightHand | 0).u16(o.actorType).u8(o.flags | 0).u8(o.variant | 0).u8(o.colors.length);
  for (const c of o.colors) w.f32(c[0]).f32(c[1]).f32(c[2]);
  return [TAG_CREATURE_OUTFIT, w.done()];
}

// the page's "outfits 1": the levels a reward gave are told to it
export const outfitsHello = () => speakRequest(OUTFITS_CHANNEL, "outfits 1");

registerServer(TAG_OUTFIT_UNLOCK, (r) => {
  const looks = [];
  for (let n = r.u8(); n > 0; n--) looks.push([r.u16(), r.u8()]);
  return { type: "OutfitUnlock", looks };
});
