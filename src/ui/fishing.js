// Fishing on the page (world/fishing.js holds the rules, view/fishfx.js the drawing in the world): a right click (a
// mouse) or a tap (a finger) on a spot's rings fishes there, from where we stand when it is within reach, else after a
// walk to the nearest cell from which it is (the desktop casts only from within reach; the page walks there first).
// A bite shows the bar over our head: the Good band, the Perfect band and the marker; the fishing key (F, as the
// desktop's default; its keycap at the bar's left), a click on the bar or, on a phone, the Hook button beside it answers
// it once. The grade's word shows over the bar for a second, then the catch's card (its picture, name, rarity, weight).
// Escape stops fishing; walking away stops it too (the server's rule). The bar, the button and the card never sit over
// the HUD's pinned parts (the bars, the hotbar, the chat, the toolbar, the minimap).
import { Fishing, placeClear, approachCells } from "../world/fishing.js";
import { fishStart, fishHook, skillCancel, GRADE } from "../net/fishrecs.js";
import { FishFx } from "../view/fishfx.js";
import { corners } from "../world/path.js";
import { RARITY_TEXT, RARITY_FRAME } from "../world/market.js";

export const ARRIVE_MS = 15000;      // a walk to the water that has not arrived by then is given up
export const RING_PX = 30;           // a click this near a ring's centre (on the screen) is on it
export const CARD_MS = 3500;         // the catch's card stays this long
export const GHOST_CLICK_MS = 600;   // a click on the world this soon after a press on the bar is the press's own
const PINNED = [".hud-me", ".hotbar", ".chat", ".toolbar", ".hud-mapbox", ".hud-target", ".menu-button", ".inv-button", ".depot-go", ".status"];
const STAND = 0.8, HEAD_UP = 2.3;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class FishUi {
  // root: the world's element; view: view/scene.js; s: the GameSession; model: world/fishing.js's (listening since the
  // login); approach(me, {x, z, y}) -> {path} | null (a way
  // to that cell); follower: the PathFollower; items/itemIcon: the assets site's items; touch: a finger device
  constructor(root, view, s, { model = null, approach, follower, items = {}, itemIcon = () => null, lang = "pt", itemLang = lang, touch = false,
    say = () => {}, busy = () => false } = {}) {
    Object.assign(this, { root, view, s, approach, follower, items, itemIcon, lang, itemLang, touch, say, busy });
    this.model = model || new Fishing(s.world, { lang });
    this.W = this.model.W;
    this.fx = new FishFx(view);
    this.pending = null;   // {spot, at, retried}: walking to fish there
    this.sent = [];        // (the tests read the requests sent)
    this.cardAt = 0;
    this.swallowUntil = 0;
    this.build();
    view.canvas.addEventListener("contextmenu", (ev) => {
      if (this.touch || this.busy(ev)) return;
      const spot = this.spotUnder(ev.clientX, ev.clientY);
      if (!spot) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      this.fish(spot);
    });
    addEventListener("keydown", (ev) => {
      if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const k = ev.key.toLowerCase();
      if (k === "f" && this.model.bite) { ev.preventDefault(); this.hook(); }
      else if (k === "escape" && this.model.action) { this.stop(); ev.preventDefault(); }   // (Escape used: not the Options')
    });
    this.model.on((what, rec) => {
      if (what === "catch") { this.showCard(rec); }
      if (what === "action" && !this.model.action) { this.pending = null; this.endLine(); }
    });
  }

  build() {
    this.bar = el("div", "fish-bar");
    this.bar.hidden = true;
    this.key = el("span", "fish-key", this.W.key);
    this.track = el("div", "fish-track");
    this.good = el("span", "fish-good");
    this.perfect = el("span", "fish-perfect");
    this.fill = el("span", "fish-fill");
    this.marker = el("span", "fish-mark");
    this.track.append(this.good, this.perfect, this.fill, this.marker);
    this.hookBtn = el("button", "fish-hook og-btn", this.W.hook);
    this.hookBtn.type = "button";
    this.hookBtn.hidden = !this.touch;
    this.key.hidden = this.touch;
    this.bar.append(this.key, this.track, this.hookBtn);
    // a finger answers on its first contact (no wait for the click); a mouse on the bar too. The bar may hide before the
    // finger lifts (the catch comes fast): the click that follows the touch would then land on the world behind it and
    // walk us away (which stops fishing), so the touch's own click is cancelled and any click on the world just after
    // a press is swallowed
    const press = (ev) => { ev.preventDefault(); ev.stopPropagation(); this.hook(); this.swallowUntil = performance.now() + GHOST_CLICK_MS; };
    for (const e of [this.hookBtn, this.track]) {
      e.addEventListener("pointerdown", press);
      e.addEventListener("touchend", (ev) => ev.preventDefault(), { passive: false });
    }
    this.view.canvas.addEventListener("click", (ev) => {
      if (performance.now() < this.swallowUntil) { ev.stopImmediatePropagation(); ev.preventDefault(); }
    }, true);
    this.grade = el("div", "fish-grade");
    this.grade.hidden = true;
    this.card = el("div", "fish-card og-panel");
    this.card.hidden = true;
    this.root.append(this.bar, this.grade, this.card);
  }

  me() { return this.s.walker.predicted() || this.s.world.pos; }
  send(rec) { this.sent.push(rec); this.s.conn?.send([rec]); }

  // ---- the spots
  // the drawn spot whose rings are under a screen point (the nearest within RING_PX), or null
  spotUnder(x, y, px = RING_PX) {
    let best = null, bestD = px;
    for (const sp of this.model.drawable(this.me())) {
      const q = this.view.project(sp.x, sp.y, sp.z), d = Math.hypot(q.x - x, q.y - y);
      if (d < bestD) { bestD = d; best = sp; }
    }
    return best;
  }
  // a finger's tap on the world: a spot's rings -> fish there (true); else false (the page's own tap goes on)
  tap(x, y) {
    const sp = this.spotUnder(x, y, RING_PX + 8);
    if (!sp) return false;
    this.fish(sp);
    return true;
  }
  // fish at a spot: at once from within reach, else walk to the nearest cell in reach first
  fish(spot) {
    const me = this.me();
    if (!me) return null;
    if (Fishing.inReach(spot, me)) {
      this.pending = null;
      this.send(fishStart(spot.id));
      return "fish";
    }
    for (const c of approachCells(spot, me)) {
      // (the ground at our own level first, then at the water's: a pier, a beach)
      const r = this.approach(me, { x: c.x, z: c.z, y: me.y }) || this.approach(me, { x: c.x, z: c.z, y: spot.y + STAND });
      if (!r) continue;
      if (r.path.length) this.follower.go(corners(r.path));
      this.pending = { spot, at: performance.now(), retried: this.pending?.spot.id === spot.id && this.pending.retried };
      this.say(this.W.walk);
      return "walk";
    }
    this.say(this.W.noWay);
    return null;
  }
  // another walk (a click on the ground, the keys, a finger) drops a pending cast
  cancel() { this.pending = null; }

  // ---- the bite
  hook() {
    const p = this.model.press();
    if (!p) return false;
    this.send(fishHook(p.actionId, p.biteId, p.e, p.pos));
    this.bar.classList.add("pressed");
    return true;
  }
  stop() {
    const a = this.model.action;
    if (a) this.send(skillCancel(a.actionId));
  }
  endLine() {
    const end = this.model.lastEnd, line = end ? this.model.endLine(end.reason) : null;
    if (line) this.say(line);
  }

  showCard(c) {
    const card = this.model.card(c, this.items, this.itemLang);
    this.card.replaceChildren();
    if (c.itemType && this.items[String(c.itemType)]?.icon) {
      const pic = el("img", "fish-card-pic"); pic.src = this.itemIcon(c.itemType); pic.alt = "";
      if (card.rarityN) pic.style.borderColor = RARITY_FRAME[card.rarityN];
      this.card.append(pic);
    }
    const txt = el("div", "fish-card-text");
    txt.append(el("div", "fish-card-title", card.title));
    if (card.rarity) { const r = el("div", "fish-card-rarity", card.rarity); r.style.color = RARITY_TEXT[card.rarityN] || RARITY_TEXT[0]; txt.append(r); }
    for (const l of card.lines) txt.append(el("div", "fish-card-line", l));
    this.card.append(txt);
    this.card.dataset.rarity = card.rarityN ?? "";
    this.card.dataset.grade = c.grade;
    this.cardAt = performance.now();
  }

  // the HUD's pinned parts now, as boxes
  pinned() {
    const out = [];
    for (const sel of PINNED) for (const e of this.root.querySelectorAll(sel)) {
      if (e.closest("[hidden]")) continue;
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    }
    return out;
  }
  // an element centred over a screen point (or under it: `below`), clear of the pinned parts
  place(e, at, pinned, below = false) {
    const w = e.offsetWidth, h = e.offsetHeight;
    const b = placeClear({ x: at.x - w / 2, y: below ? at.y : at.y - h, w, h }, pinned, { w: innerWidth, h: innerHeight });
    e.style.left = `${Math.round(b.x)}px`; e.style.top = `${Math.round(b.y)}px`;
    return b;
  }

  // ---- each frame
  tick(now = performance.now()) {
    const m = this.model, me = this.me(), meId = this.s.world.meId;
    // a walk to the water that ended within reach casts; one that stopped short is planned again once, then given up
    const p = this.pending;
    if (p && me) {
      if (!this.follower.active && Fishing.inReach(p.spot, me)) { this.pending = null; this.send(fishStart(p.spot.id)); }
      else if (!this.follower.active && now - p.at > 1500) {
        if (p.retried) { this.pending = null; this.say(this.W.noWay); }
        else { p.retried = true; this.fish(p.spot); if (this.pending) this.pending.retried = true; }
      } else if (now - p.at > ARRIVE_MS) { this.pending = null; this.say(this.W.noWay); }
    }
    // the world: the rings, every fisher's line and bobber
    this.fx.spots(m.drawable(me), Fishing.tint, now / 1000);
    this.fx.fishers(m.fishersNow(now), (id) => (id === meId ? (this.view.shown(id) || me) : this.view.shown(id)), now);
    // the bar over our head
    const head = me && (this.view.shown(meId) || me);
    const at = head ? this.view.project(head.x, head.y - STAND + HEAD_UP, head.z) : null;
    const f = m.frame(now), pinned = at && (f || m.gradeNow(now) || !this.card.hidden || now - this.cardAt < CARD_MS) ? this.pinned() : null;
    this.bar.hidden = !f || !at;
    if (f && at) {
      const b = m.bite;
      this.good.style.left = `${(b.center - b.goodHalf) / 10}%`; this.good.style.width = `${(2 * b.goodHalf) / 10}%`;
      this.perfect.style.left = `${(b.center - b.perfectHalf) / 10}%`; this.perfect.style.width = `${(2 * b.perfectHalf) / 10}%`;
      this.fill.style.width = `${f.pos / 10}%`;
      this.marker.style.left = `${f.pos / 10}%`;
      this.bar.classList.toggle("armed", m.armed());
      if (!b.pressed) this.bar.classList.remove("pressed");
      this.place(this.bar, at, pinned);
    }
    // the grade's word, then the catch's card
    const g = m.gradeNow(now);
    this.grade.hidden = !g || !at;
    if (g && at) {
      this.grade.textContent = g.word;
      this.grade.className = `fish-grade${g.grade === GRADE.perfect ? " perfect" : g.grade === GRADE.good ? " good" : ""}`;
      this.place(this.grade, at, pinned);
    }
    const showCard = !!at && this.cardAt && now - this.cardAt < CARD_MS;
    this.card.hidden = !showCard;
    if (showCard) this.place(this.card, { x: at.x, y: at.y - (g ? this.grade.offsetHeight + 6 : 0) }, pinned);
  }
}
