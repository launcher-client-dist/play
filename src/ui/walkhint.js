// A phone's first steps: walking is the stick (ui/stick.js) or a finger held on the ground (ui/touchwalk.js). The
// first time a touch device enters the world, a faint line says so; the first walk takes it away for good (this browser
// keeps that it was seen). Storage refused or full: the line shows each time until the first walk of that visit.
export const WALK_HINT = "og.walkHint";
export const WALK_WORDS = { pt: "Use o joystick ou segure o dedo no chão para andar", en: "Use the stick or hold your finger on the ground to walk",
  es: "Usa el joystick o mantén el dedo en el suelo para caminar" };

const storage = (s) => { try { return s === undefined ? globalThis.localStorage : s; } catch { return null; } };
export function hintSeen(store) {
  try { return storage(store)?.getItem(WALK_HINT) === "1"; } catch { return false; }
}

// root: the world's element; -> { el, done() } (done: the first walk; null el when it was seen before)
export function walkHint(root, lang = "pt", { store } = {}) {
  const s = storage(store);
  let el = null;
  if (!hintSeen(s)) {
    el = document.createElement("div");
    el.className = "walk-hint og-outline";
    el.setAttribute("role", "status");
    el.textContent = WALK_WORDS[lang] || WALK_WORDS.en;
    root.append(el);
  }
  return {
    el,
    done() {
      if (el) { el.remove(); el = null; }
      try { s?.setItem(WALK_HINT, "1"); } catch { /* storage refused: it shows again next visit */ }
    },
  };
}
