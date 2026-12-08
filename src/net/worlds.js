// The open worlds and the characters of a closed one (a season: the world of the characters made before it is frozen,
// they stay on the account and in its list, but only the open world lets anyone in). The open worlds are the login
// service's world list (GetWorlds); a character whose World is not among them is of a closed world. With no world list
// (it failed, or came empty) nothing is closed: the server's own refusal still says so at Play. No DOM.

// GetWorlds' answer -> the open worlds' names (a Set; empty when the answer is not a list)
export function openWorlds(list) {
  const out = new Set();
  if (!Array.isArray(list)) return out;
  for (const w of list) if (w && typeof w.Name === "string" && w.Name) out.add(w.Name);
  return out;
}

// whether a character {World} is of a closed world: `open` the open worlds (a Set), `closed` names the server already
// refused as closed (a Set, from its "world_closed" notice: known even when the world list said nothing)
export function isClosed(c, open, closed = new Set()) {
  const w = c && typeof c.World === "string" ? c.World : "";
  if (!w) return false;
  if (closed.has(w)) return true;
  return open.size > 0 && !open.has(w);
}

// the notice for a character of a closed world, in the page's words `W` (ui/words.js: worldClosed names the open world
// when there is exactly one, worldClosedNew otherwise)
export function worldClosedText(W, world, open) {
  const fill = (t, ...a) => t.replace(/\{(\d)\}/g, (_, i) => a[+i] ?? "");
  const names = [...(open || [])];
  return names.length === 1 ? fill(W.worldClosed, world, names[0]) : fill(W.worldClosedNew, world);
}
