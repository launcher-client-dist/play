// The Bestiary's record (BestiaryPanel 0x4F28, ours): T16 json, a u16 little-endian byte length and that many UTF-8 bytes
// of one compact JSON object whose "og" names the message (bestiary_list, bestiary_family, bestiary_page,
// bestiary_milestones, bestiary_delta, bestiary_diary, bestiary_diary_result, home_cast). This file only reads the bytes;
// world/bestiary.js reads the object. The page's own lines to the server (bestiary_open, bestiary_family, bestiary_page,
// bestiary_milestones, bestiary_diary_pick, bestiary_hello) are JSON on speak type 209, never relayed as chat.
// Importing this file is what makes the page read the record.
import { registerServer, speakRequest } from "./records.js";

export const TAG_BESTIARY = 0x4f28;
export const BESTIARY_CHANNEL = 209;
export const BODY_MOST = 61440;   // a longer body is not read (the desktop's own cap)

const dec = new TextDecoder();
// -> {type: "BestiaryPanel", body: the object, or null when the text is not a JSON object or is too long}
export function readBestiary(r) {
  const n = r.u16(), bytes = r.take(n);
  let body = null;
  if (n <= BODY_MOST) { try { body = JSON.parse(dec.decode(bytes)); } catch { body = null; } }
  if (!body || typeof body !== "object" || Array.isArray(body)) body = null;
  return { type: "BestiaryPanel", body };
}
registerServer(TAG_BESTIARY, readBestiary);

// a line to the server (the text exactly as given: world/bestiary.js writes it)
export const bestiaryLine = (text) => speakRequest(BESTIARY_CHANNEL, text);
