// The world's bonus windows (WorldBonus 0x4F1D, ours): T16 json, a u16 little-endian byte length and that many UTF-8
// bytes of one compact JSON object:
//   {"v": 1, "kind": "xp", "pct": N, "until": <Unix seconds, UTC>, "text": {"pt": "...", "en": "...", "es": "..."}}
// It comes after the page's web mark, and again when a window starts or ends. A pct of 0 (or none) ends the window. A
// kind the page does not know, a newer v, or a body that is not such an object is read and left alone: nothing changes.
// This file only knows the bytes and the object's fields; world/xpbonus.js turns them into the icon and its tooltip.
// Importing this file is what makes the page read the record.
import { registerServer } from "./records.js";

export const TAG_WORLD_BONUS = 0x4f1d;
export const WORLD_BONUS_V = 1;          // the newest shape the page reads
export const BONUS_KINDS = new Set(["xp"]);

const dec = new TextDecoder();
const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);

// the object's text -> {kind, bonus, ignored}: bonus null ends the window; ignored: the page leaves everything as it was
export function worldBonusBody(text) {
  let o = null;
  try { o = JSON.parse(text); } catch { o = null; }
  const skip = { kind: null, bonus: null, ignored: true };
  if (!o || typeof o !== "object" || Array.isArray(o)) return skip;
  const v = num(o.v);
  if (v == null || v > WORLD_BONUS_V || !BONUS_KINDS.has(o.kind)) return skip;
  const pct = num(o.pct) ?? 0;
  if (pct <= 0) return { kind: o.kind, bonus: null, ignored: false };
  const lines = {};
  if (o.text && typeof o.text === "object" && !Array.isArray(o.text))
    for (const [k, s] of Object.entries(o.text)) if (typeof s === "string" && s.trim()) lines[k] = s;
  return { kind: o.kind, bonus: { pct, until: num(o.until), text: lines }, ignored: false };
}

// -> {type: "WorldBonus", kind, bonus: null | {pct, until (s, or null), text: {lang: line}}, ignored}
export function readWorldBonus(r) {
  return { type: "WorldBonus", ...worldBonusBody(dec.decode(r.take(r.u16()))) };
}
registerServer(TAG_WORLD_BONUS, readWorldBonus);
