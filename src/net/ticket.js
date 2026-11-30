// The client version at start-up, as the desktop client reports it: its start-up ticket to the login service
// (POST api/Steam/AuthenticateUserTicket {"Ticket": hex}), which answers StatusCode 0 (go on) or 426 (this client is
// older than the server's minimum: "update"). The ticket is 32 bytes:
//   "OGLOCAL1" | steam id u64 LE | app id u32 LE | "OGV1" | major u8 | minor u8 | patch u16 LE | 4 zero bytes
// The page has no Steam: its ids are 0 (the server reads only the version block).
export const STATUS_OUTDATED = 426;

export function parseVersion(v) {
  const m = /^\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?\s*$/.exec(String(v));
  if (!m) throw new Error(`a version is major.minor.patch: ${v}`);
  const [major, minor, patch] = [m[1], m[2] || "0", m[3] || "0"].map(Number);
  if (major > 255 || minor > 255 || patch > 65535) throw new Error(`a version past the ticket's fields: ${v}`);
  return [major, minor, patch];
}

export function versionTicket(version) {
  const [major, minor, patch] = parseVersion(version);
  const b = new Uint8Array(32), d = new DataView(b.buffer);
  b.set(new TextEncoder().encode("OGLOCAL1"), 0);
  // 8..19: the steam id and the app id, 0
  b.set(new TextEncoder().encode("OGV1"), 20);
  b[24] = major; b[25] = minor; d.setUint16(26, patch, true);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
