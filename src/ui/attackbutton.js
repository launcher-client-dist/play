// A touch screen's big attack button, by the right thumb: a tap attacks the nearest enemy, or the next one when already
// attacking (the Auto Target key's own choice and request: ui/battle.js autoTarget, the side column's target button); a
// long press stops the attack (the desktop's Cancel Attack: ui/fight.js stop) when the finger lifts, the phone buzzing
// once the press is long enough. A press's length is the finger's own (its down and up times), so a busy moment of the
// page never turns a tap into a hold. It wears a red ring while an attack is on.
// The screen layout edit moves, scales or hides it (ui/panellayout.js).
import { LONG_MS } from "./touchwalk.js";

const WORDS = {
  pt: { name: "Atacar (toque: próximo alvo; segurar: parar o ataque)" },
  en: { name: "Attack (tap: next target; hold: stop the attack)" },
  es: { name: "Atacar (toque: siguiente objetivo; mantener: detener el ataque)" },
  zh: { name: "攻击（点按：下一个目标；长按：停止攻击）" },
};
const SWORD = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M24.5 4.5 27.5 4.5 27.5 7.5 13 22 10 19z" /><path d="M7.5 17.5 14.5 24.5" /><path d="M11 21 5.5 26.5" /><circle cx="5" cy="27" r="1.6" /></svg>';

export class AttackButton {
  // root: the world's element; target(): the next target attacked (null: none found); cancel(): the attack stopped;
  // attacking(): whether an attack is on (the ring)
  constructor(root, { target = () => null, cancel = () => {}, attacking = () => false, lang = "pt", later = (f, ms) => setTimeout(f, ms) } = {}) {
    Object.assign(this, { target, cancel, attacking, later });
    const W = WORDS[lang] || WORDS.en;
    this.el = document.createElement("button");
    this.el.type = "button";
    this.el.className = "attack-button";
    this.el.setAttribute("aria-label", W.name);
    this.el.title = W.name;
    this.el.innerHTML = SWORD;
    this.taps = 0; this.cancels = 0;   // (the tests read these)
    let timer = null, long = false, id = null, downAt = null;
    this.el.addEventListener("pointerdown", (e) => {
      if (id != null) return;
      e.preventDefault(); e.stopPropagation();
      id = e.pointerId; long = false; downAt = e.timeStamp ?? null;
      try { this.el.setPointerCapture(id); } catch { /* fine */ }
      this.el.classList.add("on");
      timer = this.later(() => { if (id != null) { long = true; this.el.classList.add("held"); navigator.vibrate?.(20); } }, LONG_MS);
    }, { passive: false });
    const end = (e, cancelled) => {
      if (e.pointerId !== id) return;
      id = null;
      clearTimeout(timer);
      this.el.classList.remove("on", "held");
      // (the finger's own times when the events carry them; else the timer's word)
      const held = downAt != null && e.timeStamp != null ? e.timeStamp - downAt >= LONG_MS : long;
      if (cancelled) { /* nothing */ } else if (held) { this.cancels++; this.cancel(); } else { this.taps++; this.target(); }
      this.later(() => this.draw(), 300);
    };
    this.el.addEventListener("pointerup", (e) => end(e, false));
    this.el.addEventListener("pointercancel", (e) => end(e, true));
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
    // (a keyboard's Enter on the focused button: the next target)
    this.el.addEventListener("click", (e) => { if (!e.pointerType && e.detail === 0 && id == null) { this.taps++; this.target(); } });
    root.append(this.el);
  }
  // the ring: on while attacking (the page's loop calls this each frame)
  draw() { const on = !!this.attacking(); if (this.el.classList.contains("attacking") !== on) this.el.classList.toggle("attacking", on); }
}
