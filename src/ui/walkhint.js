// A phone's first steps: walking is the stick (ui/stick.js) or a finger held on the ground (ui/touchwalk.js). The
// first time a touch device enters the world, a faint line says so; the first walk takes it away for good (this browser
// keeps that it was seen). Storage refused or full: the line shows each time until the first walk of that visit.
export const WALK_HINT = "og.walkHint";
export const WALK_WORDS = { pt: "Use o joystick ou segure o dedo no chão para andar", en: "Use the stick or hold your finger on the ground to walk",
  es: "Usa el joystick o mantén el dedo en el suelo para caminar", zh: "使用摇杆或在地面上按住手指来行走" };

const storage = (s) => { try { return s === undefined ? globalThis.localStorage : s; } catch { return null; } };
export function hintSeen(store) {
  try { return storage(store)?.getItem(WALK_HINT) === "1"; } catch { return false; }
}

// a panel, a dialog, a window or the open chat over the line: the line steps aside while one covers it
export const COVER = ".og-panel, .og-dialog, .og-window, [role=dialog], .chat:not(.folded)";
export function isCovered(el, doc = globalThis.document) {
  try {
    const r = el.getBoundingClientRect();
    if (!(r.width > 0)) return false;
    const y = r.top + r.height / 2;
    return [r.left + 4, r.left + r.width / 2, r.right - 4].some((x) => (doc.elementsFromPoint(x, y) || []).some((e) => e !== el && !el.contains(e) && e.closest?.(COVER)));
  } catch { return false; }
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
  const watch = el ? setInterval(() => { if (el) el.hidden = isCovered(el); }, 300) : 0;
  watch?.unref?.();
  return {
    el,
    done() {
      clearInterval(watch);
      if (el) { el.remove(); el = null; }
      try { s?.setItem(WALK_HINT, "1"); } catch { /* storage refused: it shows again next visit */ }
    },
  };
}
