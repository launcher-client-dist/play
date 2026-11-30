// The handshake's and the channel's crypto, all through WebCrypto (browsers and node >= 20 alike):
// the RSA block (RSA-OAEP, SHA-1) to the server's public key, the channel key (PBKDF2-HMAC-SHA256, 10240 rounds,
// 48 bytes -> a 32-byte AES key and a 16-byte IV) and AES-256-CBC with PKCS7 from that IV for every frame.
import { Writer, b64ToBytes, bytesToB64url, concat } from "./bytes.js";

const subtle = globalThis.crypto.subtle;

// The client's 16-byte opening: Blowfish-CBC of "krowteN\xbb" under the game client's own key and IV. It is the same
// 16 bytes for every connection (the server only checks that it decrypts to the mark), so it ships as bytes.
export const OPENING = new Uint8Array([0x54, 0xde, 0xff, 0x0c, 0x4f, 0xc3, 0x42, 0x5c, 0xf3, 0xba, 0x02, 0xdf, 0x1f, 0x50, 0x6a, 0xfc]);
export const CHALLENGE_LEN = 64;
export const RSA_BLOCK_LEN = 256;
export const SECRET_LEN = 16;
export const RELIABLE_ITERATIONS = 0x2000 | (1 << 11);

// The server's public key from the runtime config: modulus and exponent as base64 big-endian (the tools' profile form)
export async function importServerKey(modulusB64, exponentB64 = "AQAB") {
  const jwk = { kty: "RSA", n: bytesToB64url(b64ToBytes(modulusB64)), e: bytesToB64url(b64ToBytes(exponentB64)), alg: "RSA-OAEP", ext: true };
  return subtle.importKey("jwk", jwk, { name: "RSA-OAEP", hash: "SHA-1" }, false, ["encrypt"]);
}

// The RSA block's plaintext: [len-1][0, 0][i64 ticks (100 ns since 1970)][kind 1][type 0][u16 flags 0x0085][secret]
// [u32 protocol 1][the challenge's first 8 bytes]
export function rsaPlain(challenge, secret, nowMs = Date.now()) {
  const ticks = BigInt(Math.round(nowMs)) * 10000n;
  const body = new Writer().bytes([0, 0]).i64(ticks).bytes([1, 0]).u16(0x0085).bytes(secret).u32(1).bytes(challenge.subarray(0, 8)).done();
  return concat(new Uint8Array([body.length]), body);
}

export async function rsaBlock(publicKey, challenge, secret, nowMs) {
  return new Uint8Array(await subtle.encrypt({ name: "RSA-OAEP" }, publicKey, rsaPlain(challenge, secret, nowMs)));
}

// secret -> {key: CryptoKey (AES-CBC), iv: Uint8Array(16), raw: Uint8Array(48)}
export async function derive(secret, iterations = RELIABLE_ITERATIONS) {
  const half = Math.floor(secret.length / 2);
  const base = await subtle.importKey("raw", secret.subarray(0, half), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: secret.subarray(half), iterations }, base, 384));
  const key = await subtle.importKey("raw", bits.subarray(0, 32), "AES-CBC", false, ["encrypt", "decrypt"]);
  return { key, iv: bits.slice(32, 48), raw: bits };
}

export async function aesKey(raw32) {
  return subtle.importKey("raw", raw32, "AES-CBC", false, ["encrypt", "decrypt"]);
}

export async function encrypt(key, iv, plain) {
  return new Uint8Array(await subtle.encrypt({ name: "AES-CBC", iv }, key, plain));
}

export async function decrypt(key, iv, payload) {
  if (!payload.length || payload.length % 16) throw new Error("ciphertext is not whole AES blocks");
  return new Uint8Array(await subtle.decrypt({ name: "AES-CBC", iv }, key, payload));
}

export function randomSecret() {
  return globalThis.crypto.getRandomValues(new Uint8Array(SECRET_LEN));
}
