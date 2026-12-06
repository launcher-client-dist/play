// A touch device's two camera buttons (left / right): a tap turns the camera one 45-degree step, as the desktop's Spin
// Camera Left / Right keys (ui/deskcam.js: eased steps that land on a multiple of 45); held, it keeps turning step after
// step, as a held key does. They are buttons of their own, off the world: a finger on one never starts, steers or ends the
// walk of another finger on the world (ui/touchwalk.js) or the stick's. The screen layout edit moves them and may hide them
// (ui/panellayout.js).

// each button's key in the camera's steps (ui/deskcam.js: "q" turns left, "e" right)
export const TURN_KEYS = { left: "q", right: "e" };
const WORDS = {
  pt: { left: "Girar câmera à esquerda", right: "Girar câmera à direita" },
  en: { left: "Spin camera left", right: "Spin camera right" },
  es: { left: "Girar cámara a la izq.", right: "Girar cámara a la der." },
};
// the arrows drawn on them (a curved arrow each way)
const ARROW = {
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 3 9.5 8 14" /><path d="M3.5 9.5H14a6 6 0 0 1 0 12h-3" /></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5l5 4.5-5 4.5" /><path d="M20.5 9.5H10a6 6 0 0 0 0 12h3" /></svg>',
};

export class TurnButtons {
  // root: the world's element; press(key, down): a button pressed or let go ("q" / "e": ui/deskcam.js's keyDown / keyUp)
  constructor(root, { press = () => {}, lang = "pt" } = {}) {
    this.press = press;
    const W = WORDS[lang] || WORDS.en;
    this.el = document.createElement("div");
    this.el.className = "turn-buttons";
    this.held = new Map();   // pointerId -> key
    this.buttons = {};
    for (const side of ["left", "right"]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `turn-btn turn-${side}`;
      b.setAttribute("aria-label", W[side]);
      b.title = W[side];
      b.innerHTML = ARROW[side];
      const key = TURN_KEYS[side];
      const opts = { passive: false };
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault(); e.stopPropagation();
        if (this.held.has(e.pointerId)) return;
        this.held.set(e.pointerId, key);
        try { b.setPointerCapture(e.pointerId); } catch { /* fine */ }
        b.classList.add("on");
        this.press(key, true);
      }, opts);
      const letGo = (e) => {
        if (!this.held.has(e.pointerId)) return;
        this.held.delete(e.pointerId);
        if (![...this.held.values()].includes(key)) { b.classList.remove("on"); this.press(key, false); }
      };
      for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, letGo, opts);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      // (a keyboard's Enter or Space on the focused button: one step)
      b.addEventListener("click", (e) => { if (e.detail === 0) { this.press(key, true); this.press(key, false); } });
      this.buttons[side] = b;
      this.el.append(b);
    }
    root.append(this.el);
  }
  // every button let go (the page lost the focus)
  release() {
    for (const key of new Set(this.held.values())) this.press(key, false);
    this.held.clear();
    for (const b of Object.values(this.buttons)) b.classList.remove("on");
  }
}
