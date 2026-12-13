// A touch device's two camera buttons (left / right): a tap turns the camera one 45-degree step, as the desktop's Spin
// Camera Left / Right keys (ui/deskcam.js: eased steps that land on a multiple of 45); held past REPEAT_MS, it keeps
// turning step after step, as a held key does. (A finger's tap lasts longer than a key's tenth-of-a-second step: were the
// button held as the key from its press, a tap would often turn two steps.) They are buttons of their own, off the world: a finger on one never starts, steers or ends the
// walk of another finger on the world (ui/touchwalk.js) or the stick's. The screen layout edit moves them and may hide them
// (ui/panellayout.js).

// each button's key in the camera's steps (ui/deskcam.js: "q" turns left, "e" right)
export const TURN_KEYS = { left: "q", right: "e" };
export const REPEAT_MS = 300;   // a button held this long: the steps go on until it is let go
const CLICK_AFTER_MS = 1500;    // a click this soon after a finger's press is that press's own (no second step)
const WORDS = {
  pt: { left: "Girar câmera à esquerda", right: "Girar câmera à direita" },
  en: { left: "Spin camera left", right: "Spin camera right" },
  es: { left: "Girar cámara a la izq.", right: "Girar cámara a la der." },
  zh: { left: "镜头向左转", right: "镜头向右转" },
};
// the arrows drawn on them (a curved arrow each way)
const ARROW = {
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 3 9.5 8 14" /><path d="M3.5 9.5H14a6 6 0 0 1 0 12h-3" /></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5l5 4.5-5 4.5" /><path d="M20.5 9.5H10a6 6 0 0 0 0 12h3" /></svg>',
};

export class TurnButtons {
  // root: the world's element; press(key, down): a button pressed or let go ("q" / "e": ui/deskcam.js's keyDown / keyUp)
  constructor(root, { press = () => {}, lang = "pt", later = (f, ms) => setTimeout(f, ms) } = {}) {
    this.press = press;
    this.later = later;
    this.repeating = new Set();   // the keys held down as a held key (past REPEAT_MS)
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
        this.pressedAt = performance.now();
        try { b.setPointerCapture(e.pointerId); } catch { /* fine */ }
        b.classList.add("on");
        this.press(key, true); this.press(key, false);   // (one step: a key tapped)
        const id = e.pointerId;
        this.later(() => { if (this.held.get(id) === key && !this.repeating.has(key)) { this.repeating.add(key); this.press(key, true); } }, REPEAT_MS);
      }, opts);
      const letGo = (e) => {
        if (!this.held.has(e.pointerId)) return;
        this.held.delete(e.pointerId);
        if (![...this.held.values()].includes(key)) {
          b.classList.remove("on");
          if (this.repeating.delete(key)) this.press(key, false);
        }
      };
      for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, letGo, opts);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      // (a keyboard's Enter or Space on the focused button: one step; the click a finger's tap ends on was its step already)
      b.addEventListener("click", (e) => {
        if (e.pointerType || this.held.size || performance.now() - (this.pressedAt ?? -1e9) < CLICK_AFTER_MS) return;
        this.press(key, true); this.press(key, false);
      });
      this.buttons[side] = b;
      this.el.append(b);
    }
    root.append(this.el);
  }
  // every button let go (the page lost the focus)
  release() {
    for (const key of this.repeating) this.press(key, false);
    this.repeating.clear();
    this.held.clear();
    for (const b of Object.values(this.buttons)) b.classList.remove("on");
  }
}
