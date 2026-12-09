// The server's restart countdown as the desktop shows it, worked out with no DOM (ui/restarttimer.js draws it). The
// server's notices ({"og": "restart", ...}: net/connection.js) set it:
// - {"in": S, "update": u, ...}: a countdown, S whole seconds left; the timer counts down on its own between notices
//   (each one sets it again);
// - {"cancel": true}: it is off;
// - {"in": 0, "back_in": N}: the restart is happening now.
// The timer at the top centre: "Server restart in 4:32" ("Server update in 4:32" when the restart brings a new
// version), quiet (light text on a faint dark pill) until the last minute, amber in the last minute, larger and pulsing
// red-orange in the last 10 s, "Server restarting..." at 0. Gone on a cancel, and 2 min after a 0 nobody followed.
// Its words: Portuguese for a Portuguese page, English otherwise (the desktop's own two languages).
export const LAST_MINUTE = 60;      // seconds: phase 1 from here
export const LAST_SECONDS = 10;     // seconds: phase 2 from here
export const KEEP_MS = 120000;      // a 0 (or a countdown run out) stays this long at most

export const newRestart = () => ({ on: false, now: false, update: false, at: 0, nowAt: 0, seq: 0 });

// a notice (any OG notice) at the page's clock `t` (ms) -> the state, changed in place when it is a restart's
export function restartNotice(st, n, t) {
  if (!n || n.og !== "restart") return st;
  if (n.cancel === true) { st.on = false; st.seq++; return st; }
  const s = Number(n.in);
  if (!Number.isFinite(s) || s < 0) return st;   // (a kind this page does not know: nothing changes)
  st.on = true;
  st.at = t + Math.min(s, 86400) * 1000;
  if (Math.floor(s) === 0) { st.now = true; st.nowAt = t; }
  else { st.now = false; st.update = n.update === true; }
  st.seq++;
  return st;
}

// "m:ss", or "h:mm:ss" from an hour
export function clockOf(s) {
  s = Math.max(0, Math.floor(s));
  const two = (n) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

// the timer's line for `s` seconds left in a phase
export function lineOf(st, s, phase, lang = "pt") {
  const pt = lang === "pt";
  if (phase === 3) return st.update ? (pt ? "Atualizando o servidor..." : "Server updating...") : (pt ? "Reiniciando o servidor..." : "Server restarting...");
  const c = clockOf(s);
  if (st.update) return pt ? `Atualização do servidor em ${c}` : `Server update in ${c}`;
  return pt ? `Reinício do servidor em ${c}` : `Server restart in ${c}`;
}

// the timer now (page clock `t`, ms): null (not shown) or {s, phase (0 calm, 1 the last minute, 2 the last 10 s, 3 now),
// line, alpha (the text's: phase 2 pulses once a second)}
export function restartView(st, t, lang = "pt") {
  const want = st.on && (!st.now || t - st.nowAt < KEEP_MS) && (st.now || t < st.at + KEEP_MS);
  if (!want) return null;
  const s = st.now || t >= st.at ? 0 : Math.ceil((st.at - t) / 1000);
  const phase = st.now || s === 0 ? 3 : s <= LAST_SECONDS ? 2 : s <= LAST_MINUTE ? 1 : 0;
  const alpha = phase === 0 ? 0.88 : phase === 2 ? 0.72 + 0.28 * (0.5 + 0.5 * Math.cos(((((t % 1000) + 1000) % 1000) / 1000) * 2 * Math.PI)) : 1;
  return { s, phase, line: lineOf(st, s, phase, lang), alpha };
}
