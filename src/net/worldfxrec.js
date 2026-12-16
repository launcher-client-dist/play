// The world's effects (WorldEffects 0x4F56, ours): what the whole world shows for an event, as the server's switch says.
// It comes after the page's web mark, and again whenever the switch changes. The shape:
//   u8 version (1), u8 flags (bit 0: snow falls everywhere; bit 1: snow lies on the map's top faces, the cover; bit 2: that
//   cover is Basile's, the only one there is: bit 1 without bit 2 draws none; bit 4: Basile's Christmas decoration shows,
//   world/xmasdecor.js; the other bits are 0 for now)
// A version other than 1 or bit 0 clear: no snow forced (the page's look stays as it is). A record too short for its two
// bytes is read and left alone: nothing changes. No record at all (an older server): no snow. Bytes past the two are what
// a newer server appends: skipped. This file only knows the bytes; view/snow.js draws the snow.
// Importing this file is what makes the page read the record.
import { registerServer } from "./records.js";

export const TAG_WORLD_EFFECTS = 0x4f56;   // (0x4F55 is the carried present's CarryState)
export const WORLD_EFFECTS_V = 1;     // the one shape the page reads
export const FX_SNOW = 0x01;          // flags bit 0: snow everywhere
export const FX_COVER = 0x02;         // flags bit 1: snow lying on the ground and roofs (view/snowcover.js)
export const FX_CITY = 0x04;          // flags bit 2: that cover in Basile (needed with bit 1 for any cover)
export const FX_DECOR = 0x10;         // flags bit 4: Basile's Christmas decoration (its own switch, apart from the snow)

// -> {type: "WorldEffects", ignored, version, flags, snow, cover, city, decor}: ignored (too short) changes nothing; else
// the flags say it all
export function readWorldEffects(r) {
  if (r.left() < 2) { r.take(r.left()); return { type: "WorldEffects", ignored: true, version: null, flags: 0, snow: false, cover: false, city: false, decor: false }; }
  const version = r.u8(), flags = r.u8();
  if (version !== WORLD_EFFECTS_V) r.take(r.left());   // (another version's bytes: not this shape, all skipped)
  const known = version === WORLD_EFFECTS_V;
  return { type: "WorldEffects", ignored: false, version, flags, snow: known && (flags & FX_SNOW) !== 0, cover: known && (flags & FX_COVER) !== 0,
    city: known && (flags & FX_CITY) !== 0, decor: known && (flags & FX_DECOR) !== 0 };
}
registerServer(TAG_WORLD_EFFECTS, readWorldEffects);

// bit 3 (0x08): the Christmas Generator stands on Basile's lawn (world/xmasgen.js), its own switch apart from the snow; a
// record too short, or of a version the page does not know, never shows it
export const FX_GENERATOR = 0x08;
export const generatorOn = (r) => !!r && !r.ignored && r.version === WORLD_EFFECTS_V && (r.flags & FX_GENERATOR) !== 0;
