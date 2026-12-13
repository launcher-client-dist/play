// The Task panel's record (TaskPanel 0x4F17, ours): T16 json, a u16 little-endian byte length and that many UTF-8 bytes
// of one compact JSON object whose "og" names the message ("task_state": the whole panel, "task_delta": a kill or a
// claim's answer). Several may come in one batch, in order. This file only reads the bytes; world/tasks.js reads the
// object. The page's own lines to the server (task_open, task_claim) are JSON on speak type 205, never relayed as chat.
// Importing this file is what makes the page read the record.
import { registerServer, speakRequest } from "./records.js";

export const TAG_TASK_PANEL = 0x4f17;
export const TASKS_CHANNEL = 205;

const dec = new TextDecoder();
// -> {type: "TaskPanel", body: the object, or null when the text is not a JSON object}
export function readTaskPanel(r) {
  const text = dec.decode(r.take(r.u16()));
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!body || typeof body !== "object" || Array.isArray(body)) body = null;
  return { type: "TaskPanel", body };
}
registerServer(TAG_TASK_PANEL, readTaskPanel);

// a line to the server (the text exactly as given: world/tasks.js writes it)
export const taskLine = (text) => speakRequest(TASKS_CHANNEL, text);
