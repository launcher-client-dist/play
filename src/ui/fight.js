// The fight on the page: the server's fight records shown (the damage numbers over heads, the swing / damaged / spell /
// death clips, the effects and projectiles, the attack ring, the death screen), and the player's fight input sent
// (a click attacks, Esc stops, keys 1-9 cast the hotbar's spells). world/fight.js holds the rules; this file the DOM.
// The hotbar's nine slots are the player's own (world/spells.js's SpellBar, kept per character); ui/spells.js's window
// fills them (it sets onSlot / onSlotHover and `assigning` while it is open).
import { ANIM, CLIP_OF, DAMAGE_OUTLINE, HEAL_RGB, QUIET_EFFECTS, attackRequest, castRequest, healOf, hitView,
  ATTACK_ANSWER_MS, MSG_NOT_IN_PZ, CORPSE_MS, CORPSE_CELLS, Cooldowns } from "../world/fight.js";
import { LONG_MS } from "./touchwalk.js";
import { nineSlice } from "./hud.js";
import { SPELLS, SpellBar, SLOTS } from "../world/spells.js";
import { keys as hotkeys } from "../world/hotkeys.js";

const MSG_NOT_ENOUGH_MANA = 60;   // (the client has no text for it: the page's own line)

export class Fight {
  // view: view/scene.js; s: the GameSession; ui: loadUi()'s (fonts, sprites, messages, spells); hud: ui/hud.js's
  // touch: a finger is the pointer: the hotbar is made of big buttons (a tap casts, a long press names the spell)
  constructor(root, view, s, ui, { hud = null, T = {}, lang = "pt", cursor = () => null, touch = false } = {}) {
    Object.assign(this, { view, s, ui, hud, T, lang, cursor, touch });
    this.cd = new Cooldowns();
    this.picked = null;        // the creature attacked: asked (white ring) until the server's SetTarget answers (red)
    this.pickedAt = 0;
    this.deaths = [];          // [{pos, at}]: where creatures died lately (their corpse items)
    this.spells = SPELLS;      // the game's spell table (world/spells.data.js)
    let store = null;
    try { store = globalThis.localStorage ?? null; } catch { store = null; }
    this.barModel = new SpellBar(store, this.spells);
    this.assigning = false;    // the spell window is open: every slot shows, a click or tap fills it
    this.onSlot = null;        // (i, "click" | "remove"): set by the spell window
    this.onSlotHover = null;   // (i | null, the slot's box)
    this.seenHits = 0;         // (the tests read these)
    this.seenHeals = 0;
    this.lastHealth = null;
    // the death screen
    this.deathEl = document.createElement("div");
    this.deathEl.className = "death";
    this.deathEl.hidden = true;
    root.append(this.deathEl);
    // a short line for the page's own notices (no mana, a cast refused with no text)
    this.toastEl = document.createElement("div");
    this.toastEl.className = "toast";
    root.append(this.toastEl);
    // the hotbar
    this.barEl = nineSlice(document.createElement("div"), ui, "panel");
    this.barEl.className = touch ? "hotbar touch" : "hotbar";
    root.append(this.barEl);
    if (touch) {   // the name and cost of the spell under a long press
      this.tipEl = document.createElement("div");
      this.tipEl.className = "hot-tip";
      this.tipEl.hidden = true;
      root.append(this.tipEl);
    }
    this.bar = [];
    // (the login came before this window: the world already holds the character and its spells)
    if (s.world.entered) this.barModel.load(s.world.me.name || "?", s.world.spells);
    this.drawBar();
    s.world.on((rec) => this.hear(rec));
    addEventListener("keydown", (ev) => {
      if (ev.target instanceof HTMLInputElement) return;
      // Escape (the desktop's fixed key) and the Cancel Attack key: the attack off; Escape only when there is one (else it
      // is the next one's: a window's close, the Options)
      const attacking = this.s.world.target != null || this.picked != null;
      if ((ev.key === "Escape" && attacking) || hotkeys().matches(ev, "cancelAttack")) { this.stop(); ev.preventDefault(); return; }
      // the Skill 1..9 keys: the bar's slots
      for (let n = 1; n <= 9; n++) if (hotkeys().matches(ev, `castSpell${n}`)) { this.castKey(n); ev.preventDefault(); return; }
    });
  }

  // ---- input
  attack(id) {
    const w = this.s.world, c = w.creatures.get(id);
    if (!c || w.dead) return false;
    this.picked = id;
    this.pickedAt = Date.now();
    this.view.setTarget(id, w.target === id ? "attack" : "select");
    if (this.hud) this.hud.setTarget(id);
    this.s.conn.send([attackRequest(c)]);
    return true;
  }
  // an attack asked for and not answered yet (a refusal, or no answer within ATTACK_ANSWER_MS, ends it; the white ring
  // and the HUD's box stay on the creature: it is still looked at)
  pending() {
    return this.picked != null && this.s.world.target == null && Date.now() - this.pickedAt < ATTACK_ANSWER_MS;
  }
  // the creature the page chases: only the server's own target
  chaseId() { return this.s.world.target; }
  // Esc: the attack off (the server's toggle: the same creature again -> SetTarget 0)
  stop() {
    const w = this.s.world, c = w.target != null && w.creatures.get(w.target);
    this.picked = null;
    if (c) this.s.conn.send([attackRequest(c)]);
    else { this.view.setTarget(null); if (this.hud) this.hud.setTarget(null); }
  }
  castKey(n) {
    const sp = this.bar.find((b) => b.key === n);
    if (!sp || this.s.world.dead) return null;
    const w = this.s.world, t = w.target != null ? w.creatures.get(w.target) : null;
    const req = castRequest(sp, { target: t && t.pos, cursor: this.cursor(), me: this.s.walker.predicted() });
    if (!req) return null;
    this.s.conn.send([req]);
    this.lastCast = { type: sp.type, at: Date.now() };
    this.cd.start(sp);
    this.cooling();
    return req;
  }
  // the touch bar's cooldown shading, redrawn each frame while any button has one running
  cooling() {
    if (!this.touch || this._cooling) return;
    this._cooling = true;
    const step = () => {
      let any = false;
      for (const b of this.bar) {
        const el = this.btn && this.btn.get(b.type);
        if (!el) continue;
        const c = this.cd.of(b);
        el.classList.toggle("cooling", !!c);
        el.querySelector(".hot-cd").style.height = c ? `${Math.round(c.frac * 100)}%` : "0";
        el.dataset.cd = c ? c.left.toFixed(1) : "";
        if (c) any = true;
      }
      if (any) requestAnimationFrame(step); else this._cooling = false;
    };
    requestAnimationFrame(step);
  }
  // a long press on a touch button: the spell's name and cost above the bar, until the finger lifts
  tip(sp, on) {
    if (!this.tipEl) return;
    clearTimeout(this._tipT);
    if (!on) { this._tipT = setTimeout(() => { this.tipEl.hidden = true; }, 900); return; }
    this.tipEl.textContent = `${sp.name} · ${sp.mana}`;
    this.tipEl.hidden = false;
  }

  // ---- what the server says
  hear(rec) {
    const w = this.s.world, v = this.view;
    switch (rec.type) {
      case "SetTarget":
        // a target: the attack ring; 0 (the toggle off, a kill, a refusal): no ring, nothing picked, the chase ends
        if (rec.targetId) { this.picked = rec.targetId; v.setTarget(rec.targetId, "attack"); if (this.hud) this.hud.setTarget(rec.targetId); }
        else { v.setTarget(null); if (this.hud) this.hud.setTarget(null); this.picked = null; }
        break;
      case "CreatureDamage": {
        const hit = hitView(rec);
        if (hit.text) {
          this.seenHits++;
          v.floatText(rec.targetId, this.ui.font.text(hit.text, { font: "ApogeaThick", scale: 2, color: hit.color, outline: DAMAGE_OUTLINE }));
        }
        if (rec.targetId === w.meId) this.lastHealth = rec.health;
        if (hit.dies && rec.targetId !== w.meId) {
          v.die(rec.targetId);
          const c = w.creatures.get(rec.targetId);
          if (c) this.deaths = [...this.deaths.filter((d) => Date.now() - d.at < CORPSE_MS), { pos: { ...c.pos }, at: Date.now() }];
        }
        break;
      }
      case "CreatureAnimation": {
        const clip = CLIP_OF[rec.anim];
        if (clip) v.playOnce(rec.entityId, clip);
        break;
      }
      case "Effect":
        if (rec.effectType != null && !QUIET_EFFECTS.has(rec.effectType)) {
          const at = rec.actorId && (w.creatures.get(rec.actorId)?.pos || (rec.actorId === w.meId ? w.pos : null));
          v.flash(at || rec.pos, effectColor(rec.effectType), rec.actorId ? 1.2 : 0.9);
        }
        if (rec.effectType === 151 && rec.actorId === w.meId) this.cd.clear();   // a refused cast's refund: nothing is cooling
        break;
      case "CreatureThrowProjectile": {
        const from = rec.casterId === w.meId ? this.s.walker.predicted() : w.creatures.get(rec.casterId)?.pos;
        if (from) v.shot(from, rec.pos, effectColor(rec.projectileType * 7 + 3));
        break;
      }
      case "UpdateStats": case "EntityUpdate": {
        if (rec.type === "EntityUpdate" && rec.entityId !== w.meId) break;
        const now = rec.type === "UpdateStats" ? rec.skills.health : rec.health;
        const regen = w.me.skills ? w.me.skills.healthRegen : 0;
        const heal = !w.dead ? healOf(this.lastHealth, now, regen) : null;
        if (heal) {
          this.seenHeals++;
          v.floatText(w.meId, this.ui.font.text(`+${heal}`, { font: "ApogeaThick", scale: 2, color: HEAL_RGB, outline: DAMAGE_OUTLINE }));
        }
        this.lastHealth = now;
        if (rec.type === "UpdateStats" && !w.dead) this.deathScreen(false);
        break;
      }
      case "ItemAppear": {   // a corpse: the item where a creature just died (a PLACEHOLDER mound: no item models yet)
        const d = this.deaths.find((x) => Date.now() - x.at < CORPSE_MS && Math.hypot(x.pos.x - rec.pos.x, x.pos.z - rec.pos.z) < CORPSE_CELLS);
        if (d) { v.corpse(rec.itemId, rec.pos); this.corpses = (this.corpses || 0) + 1; }
        break;
      }
      case "EntityDisappear":
        if (!rec.creature) v.dropCorpse(rec.entityId);
        break;
      case "Message":
        if (rec.kind === 255) { this.lastHealth = 0; this.deathScreen(true); }
        if (rec.kind === MSG_NOT_IN_PZ && this.picked != null && w.target == null) {   // the attack refused here
          this.picked = null;
          this.toast(this.T.notInPz || "Não é possível atacar aqui.");
        }
        if (rec.kind === MSG_NOT_ENOUGH_MANA) this.toast(this.T.noMana || "Mana insuficiente.");
        break;
      case "EnterGame":
        this.barModel.load(rec.name || w.me.name || "?", w.spells);
        this.drawBar();
        break;
      case "KnownSpell":
        this.barModel.learned(rec.spellType);
        this.drawBar();
        break;
      case "EntityTeleport":
        if (rec.entityId === w.meId && w.dead) this.deathScreen(true);
        break;
      default:
    }
  }

  // ---- the screens
  deathScreen(on) {
    const w = this.s.world, d = w.dead, el = this.deathEl;
    if (!on || !d) { el.hidden = true; return; }
    const m = this.ui.messages?.messages?.["255"];
    const title = (m && (m[this.lang] || m.en)) || "You are dead.";
    const lost = d.lostExp ? (this.T.lostExp || "Experiência perdida: {0}").replace("{0}", d.lostExp.toLocaleString()) : "";
    const levels = d.levelsLost ? (this.T.lostLevels || "Níveis perdidos: {0}").replace("{0}", d.levelsLost) : "";
    const where = d.moved ? (this.T.atTemple || "No templo. Voltando à vida…") : (this.T.toTemple || "Voltando ao templo…");
    const line = (s, cls) => { const p = document.createElement("p"); p.className = cls; p.textContent = s; return p; };
    const t = document.createElement("div");
    t.className = "death-title";
    t.append(this.ui.font.text(title, { font: "ApogeaThick", scale: 3, color: [235, 70, 60], outline: DAMAGE_OUTLINE }));
    el.replaceChildren(t, ...[lost, levels].filter(Boolean).map((s) => line(s, "death-line")), line(where, "death-where"));
    el.hidden = false;
  }
  // text, or parts [{text, color?}] (a line with coloured words: "You looted a Rare Knife.")
  toast(text) {
    if (Array.isArray(text)) {
      this.toastEl.replaceChildren(...text.map((p) => { const s = document.createElement("span"); s.textContent = p.text; if (p.color) s.style.color = p.color; return s; }));
    } else this.toastEl.textContent = text;
    this.toastEl.classList.add("on");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => this.toastEl.classList.remove("on"), 2000);
  }
  // whether the player knows any spell of the table (the bar shows then, its empty slots too, as the desktop's)
  knowsAny() { for (const t of this.s.world.spells) if (this.spells[t]) return true; return false; }
  drawBar() {
    this.bar = this.barModel.entries(this.s.world.spells);
    this.barEl.classList.toggle("assigning", this.assigning);
    if (this.touch) { this.drawTouchBar(); return; }
    const slots = [];
    for (let n = 1; n <= SLOTS; n++) {
      const sp = this.bar.find((b) => b.key === n);
      const slot = nineSlice(document.createElement("div"), this.ui, "slot");
      slot.className = `hot${sp ? "" : " empty"}`;
      slot.dataset.slot = String(n - 1);
      const k = document.createElement("span");
      k.className = "hot-key";
      k.append(this.ui.font.text(String(n), { font: "ApogeaLong", scale: 1, color: [200, 200, 210] }));
      slot.append(k);
      if (sp) slot.append(this.spellFace(sp));
      // a click: the spell window for this slot (or the picked spell put here); a right click takes its spell off
      slot.addEventListener("click", () => this.onSlot?.(n - 1, "click"));
      slot.addEventListener("contextmenu", (e) => { e.preventDefault(); this.onSlot?.(n - 1, "remove"); });
      slot.addEventListener("mouseenter", () => this.onSlotHover?.(n - 1, slot.getBoundingClientRect()));
      slot.addEventListener("mouseleave", () => this.onSlotHover?.(null, null));
      slots.push(slot);
    }
    this.barEl.replaceChildren(...slots);
    this.barEl.hidden = !this.knowsAny() && !this.assigning;
  }
}

// a spell's face on a slot: its own icon from the atlas (the game's), the short name only where the atlas has none
Fight.prototype.spellFace = function (sp) {
  const ic = this.ui.icon?.("spells", sp.type);
  if (ic) { ic.classList.add("hot-icon"); return ic; }
  const nm = document.createElement("span");
  nm.className = "hot-name";
  nm.append(this.ui.font.text(abbrev(sp.name), { font: "ApogeaLong", scale: 1, color: [255, 255, 255] }));
  return nm;
};

Fight.prototype.drawTouchBar = function () {
  this.btn = new Map();
  // the spell window open: all nine slots, empty ones too; a tap fills the slot (no cast)
  if (this.assigning) {
    const all = [];
    for (let n = 1; n <= SLOTS; n++) {
      const sp = this.bar.find((b) => b.key === n);
      const b = nineSlice(document.createElement("button"), this.ui, "slot");
      b.type = "button";
      b.className = `hot-btn${sp ? "" : " empty"}`;
      b.dataset.slot = String(n - 1);
      b.setAttribute("aria-label", sp ? `${n}: ${sp.name}` : String(n));
      const k = document.createElement("span");
      k.className = "hot-key";
      k.append(this.ui.font.text(String(n), { font: "ApogeaLong", scale: 1, color: [200, 200, 210] }));
      b.append(k);
      if (sp) b.append(this.spellFace(sp));
      b.addEventListener("click", () => this.onSlot?.(n - 1, "click"));
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      all.push(b);
    }
    this.barEl.replaceChildren(...all);
    this.barEl.hidden = false;
    return;
  }
  const buttons = this.bar.map((sp) => {
    const b = nineSlice(document.createElement("button"), this.ui, "slot");
    b.type = "button";
    b.className = "hot-btn";
    b.setAttribute("aria-label", `${sp.name} (${sp.mana})`);
    const shade = document.createElement("span");   // the cooldown: a shade that shrinks from the top as it runs out
    shade.className = "hot-cd";
    const nm = this.spellFace(sp);
    const k = document.createElement("span");
    k.className = "hot-key";
    k.append(this.ui.font.text(String(sp.key), { font: "ApogeaLong", scale: 1, color: [200, 200, 210] }));
    b.append(shade, k, nm);
    this.btn.set(sp.type, b);
    // a tap casts (as the key does: at the target, else at the cell last touched, else at our feet); held LONG_MS it names
    // the spell instead and casts nothing
    let timer = 0, long = false, id = null;
    b.addEventListener("pointerdown", (e) => {
      if (id != null) return;
      id = e.pointerId; long = false;
      try { b.setPointerCapture(id); } catch { /* fine */ }
      timer = setTimeout(() => { long = true; this.tip(sp, true); }, LONG_MS);
      e.preventDefault();
    });
    const end = (e, cancel) => {
      if (e.pointerId !== id) return;
      id = null;
      clearTimeout(timer);
      if (long) this.tip(sp, false); else if (!cancel) this.castKey(sp.key);
    };
    b.addEventListener("pointerup", (e) => end(e, false));
    b.addEventListener("pointercancel", (e) => end(e, true));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    return b;
  });
  this.barEl.replaceChildren(...buttons);
  this.barEl.hidden = !this.bar.length;
};

// a spell's short name for a slot: the fallback where the icon atlas has no icon of it
const abbrev = (name) => (name.length <= 7 ? name : name.split(/\s+/).map((w) => w.slice(0, name.includes(" ") ? 3 : 7)).join(" "));
// PLACEHOLDER colours for the effects' flashes (an effect type's own particles are not ported): a stable hue per type
function effectColor(type) {
  const h = ((type * 47) % 360) / 360;
  const f = (n) => { const k = (n + h * 12) % 12; return Math.round(255 * (0.75 - 0.35 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return `rgb(${f(0)},${f(8)},${f(4)})`;
}
export { ANIM };
