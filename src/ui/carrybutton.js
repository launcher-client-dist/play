// The present's cancel: while the player carries a present in both hands, a button above the action bar puts it down
// (the server lays it at the player's feet and says so in the chat); the X key does the same on a keyboard. One send
// per press: a held key or a double click sends once (the server ignores a drop with nothing carried anyway). Gone
// once the hands are free.

export const WORDS = {
  pt: { name: "Soltar presente", key: "X" },
  en: { name: "Drop present", key: "X" },
  es: { name: "Soltar regalo", key: "X" },
  zh: { name: "放下礼物", key: "X" },
};
export const KEY = "KeyX";
export const GAP_MS = 400;   // no second send within this long

// whether a key press is the cancel's: X alone (no Ctrl, Alt or Meta), not repeated, not typed into a field
export function isCancelKey(ev) {
  if (!ev || ev.code !== KEY || ev.repeat || ev.ctrlKey || ev.altKey || ev.metaKey) return false;
  const t = ev.target, tag = t?.tagName;
  return !(tag === "INPUT" || tag === "TEXTAREA" || t?.isContentEditable);
}
// The press rule, apart from the page: -> whether this press sends (shown, and not within GAP_MS of the last send).
export function pressSends(state, shown, now) {
  if (!shown) return false;
  if (state.at != null && now - state.at < GAP_MS) return false;
  state.at = now;
  return true;
}

export class CarryButton {
  // root: the world's element; carrying(): whether the player carries something now; drop(): send the cancel
  constructor(root, { carrying = () => false, drop = () => {}, lang = "pt", now = () => performance.now(), keys = globalThis } = {}) {
    Object.assign(this, { carrying, drop, now });
    this.state = { at: null };
    this.sent = 0;   // (the tests read it)
    const W = WORDS[lang] || WORDS.en;
    this.el = document.createElement("button");
    this.el.type = "button";
    this.el.className = "carry-button";
    this.el.title = `${W.name} (${W.key})`;
    this.el.setAttribute("aria-label", W.name);
    this.el.innerHTML = `<span class="carry-icon" aria-hidden="true"></span><span class="carry-word"></span>`;
    this.el.querySelector(".carry-word").textContent = W.name;
    this.el.hidden = true;
    this.el.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); this.press(); }, { passive: false });
    this.el.addEventListener("click", (e) => { e.stopPropagation(); if (!e.pointerType && e.detail === 0) this.press(); });
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
    keys.addEventListener?.("keydown", (e) => { if (isCancelKey(e) && this.carrying()) { e.preventDefault(); this.press(); } });
    root.append(this.el);
  }
  press() {
    if (!pressSends(this.state, !!this.carrying(), this.now())) return;
    this.sent++;
    this.drop();
  }
  // each frame: shown while carrying
  draw() {
    const on = !!this.carrying();
    if (this.el.hidden === on) this.el.hidden = !on;
  }
}
