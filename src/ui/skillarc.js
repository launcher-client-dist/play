// A phone held sideways: the spell bar's buttons (ui/fight.js's touch bar: the same buttons, casts, cooldowns, aiming) laid
// in an arc around the camera stick at the right thumb, instead of one row. Each button takes the first free place on a
// ring round the stick, from a little below its left round to above it, clear of what is already on the screen there (the side column,
// the minimap, the bars, the attack and turn buttons, the screen's edge) and of the buttons placed before it; a ring
// full, the next ring out. When they do not all fit, the row stays. Upright the row stays (no arc fits beside the chat's
// strip). The Options' "Skills in an arc" switch puts the row back; the spell window's slot filling (all nine slots shown)
// keeps the row too. The bar stays one group the screen layout edit moves and scales (ui/panellayout.js).

export const ARC_FROM = 160, ARC_TO = 300;   // degrees, the screen's: 180 is left of the stick, 270 straight above it
export const BTN = { w: 44, h: 46 };         // a spell button's size
export const GAP = 4;                        // the room kept round each button
export const R0 = 90;                        // the first ring's radius (the stick's 52 + the room + half a button)
export const RING = 52;                      // from a ring to the next
export const RINGS = 5;                      // (nine spells fit on a phone held sideways)
export const LANDSCAPE = "(max-height: 500px) and (orientation: landscape)";
// what the arc keeps clear of (each one shown)
export const AVOID = [".dock", ".hud-mapbox", ".hud-me", ".attack-button", ".stop-button", ".turn-buttons", ".potion-slots", ".stick", ".cam-stick", ".lootbag-button", ".boss-bar"];

const keyOf = (m) => (m ? JSON.stringify([m.screen, m.centre, m.avoid].flat().map((r) => Object.values(r).map(Math.round))) : "");
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// n buttons round `centre` ({x, y}, screen px) on a screen {w, h}, clear of the `avoid` rects ({x, y, w, h}): the buttons'
// middles [{x, y}], the first places found from the low left end of the first ring; null when they do not all fit
export function arcPlaces(n, { centre, screen, avoid = [], from = ARC_FROM, to = ARC_TO, r0 = R0, ring = RING, rings = RINGS, size = BTN, gap = GAP, margin = 4 } = {}) {
  const out = [], boxes = [];
  for (let k = 0; k < rings && out.length < n; k++) {
    const r = r0 + k * ring;
    for (let a = from; a <= to && out.length < n; a += 1) {
      const x = centre.x + r * Math.cos((a * Math.PI) / 180), y = centre.y + r * Math.sin((a * Math.PI) / 180);
      const box = { x: x - size.w / 2 - gap / 2, y: y - size.h / 2 - gap / 2, w: size.w + gap, h: size.h + gap };
      if (box.x < margin || box.y < margin || box.x + box.w > screen.w - margin || box.y + box.h > screen.h - margin) continue;
      if (avoid.some((v) => hit(box, v)) || boxes.some((v) => hit(box, v))) continue;
      out.push({ x, y }); boxes.push(box);
    }
  }
  return out.length === n ? out : null;
}
// the group's box round the places (screen px): {x, y, w, h}
export function arcBox(places, size = BTN) {
  const xs = places.flatMap((p) => [p.x - size.w / 2, p.x + size.w / 2]), ys = places.flatMap((p) => [p.y - size.h / 2, p.y + size.h / 2]);
  const x = Math.floor(Math.min(...xs)), y = Math.floor(Math.min(...ys));
  return { x, y, w: Math.ceil(Math.max(...xs)) - x, h: Math.ceil(Math.max(...ys)) - y };
}

export class SkillArc {
  // bar: the spell bar's element (.hotbar.touch); on(): whether the arc applies now (the option, the phone held sideways);
  // root: the world's element (what to keep clear of is found in it); stick(): the camera stick's element
  constructor(bar, { on = () => true, root = null, stick = () => null } = {}) {
    Object.assign(this, { bar, on, root, stick });
    if (typeof MutationObserver === "function") { this.obs = new MutationObserver(() => this.apply()); this.obs.observe(bar, { childList: true, attributes: true, attributeFilter: ["class", "hidden"] }); }
    if (typeof matchMedia === "function") matchMedia(LANDSCAPE).addEventListener?.("change", () => this.apply());
    if (typeof addEventListener === "function") addEventListener("resize", () => this.apply());
    this.apply();
  }
  // the screen's pieces to keep clear of, and the stick's middle (its own place; else where it stands by default)
  measure() {
    const R = this.root?.getBoundingClientRect?.();
    if (!R || !R.width) return null;
    const rel = (r) => ({ x: r.left - R.left, y: r.top - R.top, w: r.width, h: r.height });
    const avoid = [];
    for (const sel of AVOID) for (const e of this.root.querySelectorAll(sel)) {
      if (e.closest?.("[hidden]")) continue;
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) avoid.push(rel(r));
    }
    const s = this.stick?.(), sr = s?.getBoundingClientRect?.();
    const centre = sr && sr.width > 0 ? { x: sr.left - R.left + sr.width / 2, y: sr.top - R.top + sr.height / 2 } : { x: R.width - 66, y: R.height - 64 };
    return { screen: { w: R.width, h: R.height }, avoid, centre };
  }
  // the page's loop, now and then: placed again when something it keeps clear of moved, showed or hid (the side column
  // filling, a piece the layout edit moved, the chat opening)
  check(now = Date.now()) {
    if (now - (this._seen || 0) < 500) return;
    this._seen = now;
    if (!this.on() || this.bar.classList.contains("assigning")) { if (this.bar.classList.contains("arc")) this.apply(); return; }
    if (keyOf(this.measure()) !== this._key) this.apply();
  }
  apply() {
    if (this._busy) return;
    this._busy = true;
    try { this.place(); } finally { this._busy = false; this.obs?.takeRecords?.(); }   // (its own class changes are not news)
  }
  place() {
    const btns = [...this.bar.querySelectorAll(":scope > .hot-btn")];
    let places = null, m = null;
    if (this.on() && !this.bar.classList.contains("assigning") && btns.length) {
      // (measured with the bar as a row off the arc's corner: its own buttons are not in the way)
      if (this.bar.classList.contains("arc")) this.bar.classList.remove("arc");
      m = this.measure();
      places = m && arcPlaces(btns.length, m);
      this._key = keyOf(m);
    }
    if (!places) {
      if (this.bar.classList.contains("arc")) this.bar.classList.remove("arc");
      for (const b of btns) { b.style.left = ""; b.style.top = ""; }
      for (const k of ["--arc-w", "--arc-h", "--arc-r", "--arc-b"]) this.bar.style.removeProperty?.(k);
      return false;
    }
    const box = arcBox(places);
    this.bar.style.setProperty("--arc-w", `${box.w}px`);
    this.bar.style.setProperty("--arc-h", `${box.h}px`);
    this.bar.style.setProperty("--arc-r", `${Math.round(m.screen.w - box.x - box.w)}px`);
    this.bar.style.setProperty("--arc-b", `${Math.round(m.screen.h - box.y - box.h)}px`);
    btns.forEach((b, i) => { b.style.left = `${Math.round(places[i].x - BTN.w / 2 - box.x)}px`; b.style.top = `${Math.round(places[i].y - BTN.h / 2 - box.y)}px`; });
    this.bar.classList.add("arc");
    return true;
  }
}
