// The map page's floor code (u8) -> its floor name ("s" the surface, "1", "-2", ...), as its maplink.js writes it.
export function floorOf(code) {
  if (code === 0) return "s";
  const n = code - 1;
  return String(n % 2 === 0 ? n / 2 : -(n + 1) / 2);
}
