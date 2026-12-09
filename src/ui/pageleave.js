// The page closing (the tab closed, a reload, another address) while a character is in the world. The game's Logout
// is what ends a character's stay: the server saves it and takes it out, and refuses it in battle (the character
// stays). Closing the desktop game's window sends nothing and asks nothing: the character stays in the world until the
// server lets it go. The page does a little better where the browser allows it:
// - out of battle: the same Logout as the Leave button, as the page goes away (the character leaves at once instead
//   of standing there alone);
// - in battle (the battle icon on): nothing is sent (the server would refuse it), and a computer's browser asks
//   "Leave site?" first. A phone's browser gives no reliable last moment: a phone shows a discreet line instead, while
//   in battle, that closing now leaves the character in the game.

// in battle: the battle timer the server sends (the condition row's battle icon)
export const inBattle = (world) => (world?.timers?.battle ?? 0) > 0;

// what the page does as it goes away: "logout", "ask" (the browser's own question), or null (nothing)
// s: the session (its link open, entered, not already leaving); touch: a phone or tablet
export function goingAway(s, touch = false) {
  if (!s?.conn || s.conn.closed || s.leaving || !s.world?.entered) return null;
  if (inBattle(s.world)) return touch ? null : "ask";
  return "logout";
}

// the watch, once per page: beforeunload asks (in battle, a computer), pagehide sends the Logout (out of battle)
export function watchPageLeave(session, { touch = false, win = globalThis } = {}) {
  const s = () => (typeof session === "function" ? session() : session);
  win.addEventListener?.("beforeunload", (e) => {
    if (goingAway(s(), touch) !== "ask") return;
    e.preventDefault();
    e.returnValue = "";   // (older browsers ask only when this is set; the text is the browser's own)
  });
  win.addEventListener?.("pagehide", () => {
    const cur = s();
    if (goingAway(cur, touch) === "logout") (cur.leaveNow ? cur.leaveNow() : cur.leave());
  });
}

// a phone's line while in battle (no browser question to lean on there): shown with the battle icon, gone with it
export const CLOSE_WORDS = { pt: "Se fechar agora, o personagem fica no jogo", en: "If you close now, your character stays in the game",
  es: "Si cierras ahora, tu personaje se queda en el juego", zh: "如果现在关闭，你的角色会留在游戏中" };
export function closeWarning(root, lang = "pt") {
  const el = document.createElement("div");
  el.className = "close-warn og-outline";
  el.setAttribute("role", "status");
  el.textContent = CLOSE_WORDS[lang] || CLOSE_WORDS.en;
  el.hidden = true;
  root.append(el);
  return { el, update(world) { const on = inBattle(world); if (el.hidden === on) el.hidden = !on; } };
}
