// A frame's plaintext and its records (the server's frame module): [u16 payloadLen][u16 seq][records], each record
// [u16 innerLen = 2 + len(body)][u16 tag][body]; payloadLen counts what follows it. Pure: no crypto here.
import { Writer } from "./bytes.js";

export const SEQ_RECORDS = 0xfffd;
export const SEQ_PING = 0xfffe;
export const FRAME_MAX = 60 * 1024;   // a frame's plaintext at most this long (the server's limit too)
export const PING = new Uint8Array([0x04, 0x00, 0xfe, 0xff, 0x01, 0x12]);   // the keep-alive plaintext (echoed back)

export function buildRecordsPlaintext(records, seq = SEQ_RECORDS) {
  const w = new Writer();
  let n = 2;
  for (const [, body] of records) n += 4 + body.length;
  if (n > 0xffff) throw new Error(`frame plaintext of ${n} bytes`);
  w.u16(n).u16(seq);
  for (const [tag, body] of records) {
    if (2 + body.length > 0xffff) throw new Error(`record body of ${body.length} bytes`);
    w.u16(2 + body.length).u16(tag).bytes(body);
  }
  return w.done();
}

// records -> batches whose plaintext stays within `limit` (a record alone past it is its own batch), in order
export function recordBatches(records, limit = FRAME_MAX) {
  const out = [];
  let cur = [], size = 4;
  for (const r of records) {
    const add = 4 + r[1].length;
    if (cur.length && size + add > limit) { out.push(cur); cur = []; size = 4; }
    cur.push(r);
    size += add;
  }
  if (cur.length) out.push(cur);
  return out;
}

export function seqOf(plain) {
  return plain.length >= 4 ? plain[2] | (plain[3] << 8) : null;
}

// a decrypted plaintext -> [[tag, body], ...] (the server's lenient read: a short tail ends the list)
export function iterRecords(plain) {
  const out = [];
  if (plain.length < 4) return out;
  const end = Math.min(plain.length, 2 + (plain[0] | (plain[1] << 8)));
  let off = 4;
  while (off + 4 <= end) {
    const inner = plain[off] | (plain[off + 1] << 8), tag = plain[off + 2] | (plain[off + 3] << 8);
    const start = off + 4;
    out.push([tag, plain.subarray(start, Math.min(start + Math.max(0, inner - 2), plain.length))]);
    off += 2 + inner;
  }
  return out;
}

// bytes received -> wire frames: [u16 len][payload], incomplete ones wait for more
export class FrameReader {
  constructor() { this.buf = new Uint8Array(0); }
  push(bytes) {
    const b = new Uint8Array(this.buf.length + bytes.length);
    b.set(this.buf); b.set(bytes, this.buf.length);
    this.buf = b;
  }
  // exactly n bytes off the front, or null while fewer are here (the handshake's fixed blocks)
  take(n) {
    if (this.buf.length < n) return null;
    const out = this.buf.slice(0, n);
    this.buf = this.buf.slice(n);
    return out;
  }
  nextFrame() {
    if (this.buf.length < 2) return null;
    const n = this.buf[0] | (this.buf[1] << 8);
    if (this.buf.length < 2 + n) return null;
    const payload = this.buf.slice(2, 2 + n);
    this.buf = this.buf.slice(2 + n);
    return payload;
  }
}

export function wireFrame(ciphertext) {
  if (ciphertext.length > 0xffff) throw new Error("ciphertext past a u16");
  const out = new Uint8Array(2 + ciphertext.length);
  out[0] = ciphertext.length & 0xff; out[1] = ciphertext.length >> 8;
  out.set(ciphertext, 2);
  return out;
}
