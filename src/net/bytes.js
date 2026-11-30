// Bytes on the wire: a little-endian reader and writer, the game's string (a 7-bit varint length + UTF-8) and its
// position (f32 x, z, y). No DOM: the page, node's tests and the e2e share it.

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8");   // (a bad sequence reads as U+FFFD, as the server's lossy read)

export class ShortRead extends Error {}

export const CREATURE_BIT = 0x80000000;
export const splitCreatureBit = (raw) => [(raw & 0x7fffffff) >>> 0, (raw & CREATURE_BIT) !== 0];

export class Reader {
  constructor(bytes, at = 0) {
    this.b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    this.d = new DataView(this.b.buffer, this.b.byteOffset, this.b.byteLength);
    this.p = at;
  }
  left() { return this.b.length - this.p; }
  need(n) {
    if (n > this.left()) throw new ShortRead(`${n} wanted at ${this.p}, ${this.left()} left`);
    const at = this.p;
    this.p += n;
    return at;
  }
  take(n) { const at = this.need(n); return this.b.subarray(at, at + n); }
  u8() { return this.d.getUint8(this.need(1)); }
  i8() { return this.d.getInt8(this.need(1)); }
  bool() { return this.u8() !== 0; }
  u16() { return this.d.getUint16(this.need(2), true); }
  i16() { return this.d.getInt16(this.need(2), true); }
  u32() { return this.d.getUint32(this.need(4), true); }
  i32() { return this.d.getInt32(this.need(4), true); }
  u64() { return this.d.getBigUint64(this.need(8), true); }
  i64() { return this.d.getBigInt64(this.need(8), true); }
  f32() { return this.d.getFloat32(this.need(4), true); }
  f64() { return this.d.getFloat64(this.need(8), true); }
  varint() {
    let n = 0;
    for (let i = 0; i < 10; i++) {
      const c = this.u8();
      n += (c & 0x7f) * 2 ** (7 * i);
      if (c < 0x80) return n;
    }
    throw new Error("bad varint");
  }
  pstr() { return dec.decode(this.take(this.varint())); }
  // a position: f32 x, z, y on the wire -> {x, y, z} (y is the height)
  pos() { const x = this.f32(), z = this.f32(), y = this.f32(); return { x, y, z }; }
}

export class Writer {
  constructor() { this.parts = []; this.n = 0; }
  bytes(b) { const u = b instanceof Uint8Array ? b : new Uint8Array(b); this.parts.push(u); this.n += u.length; return this; }
  _num(size, set) { const u = new Uint8Array(size); set(new DataView(u.buffer)); return this.bytes(u); }
  u8(v) { return this._num(1, (d) => d.setUint8(0, v)); }
  bool(v) { return this.u8(v ? 1 : 0); }
  u16(v) { return this._num(2, (d) => d.setUint16(0, v, true)); }
  i16(v) { return this._num(2, (d) => d.setInt16(0, v, true)); }
  u32(v) { return this._num(4, (d) => d.setUint32(0, v >>> 0, true)); }
  i64(v) { return this._num(8, (d) => d.setBigInt64(0, BigInt(v), true)); }
  f32(v) { return this._num(4, (d) => d.setFloat32(0, v, true)); }
  varint(n) {
    const out = [];
    do { let c = n % 128; n = Math.floor(n / 128); if (n) c |= 0x80; out.push(c); } while (n);
    return this.bytes(out);
  }
  pstr(s) { const u = enc.encode(s); return this.varint(u.length).bytes(u); }
  pos(p) { return this.f32(p.x).f32(p.z).f32(p.y); }
  done() {
    const out = new Uint8Array(this.n);
    let at = 0;
    for (const p of this.parts) { out.set(p, at); at += p.length; }
    return out;
  }
}

export const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export function unhex(s) {
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(2 * i, 2), 16);
  return out;
}
export function concat(...arrs) {
  const n = arrs.reduce((a, b) => a + b.length, 0), out = new Uint8Array(n);
  let at = 0;
  for (const a of arrs) { out.set(a, at); at += a.length; }
  return out;
}
export function b64ToBytes(s) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
export function bytesToB64url(b) {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
