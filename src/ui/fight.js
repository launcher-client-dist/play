// The fight on the page: the server's fight records shown (the damage numbers over heads, the swing / damaged / spell /
// death clips, the effects and projectiles, the attack ring, the death screen), and the player's fight input sent
// (a click attacks, Esc stops, keys 1-9 cast the hotbar's spells or use its items; a line spell's key aims it first: the
// strip on the ground, world/aim.js's rule; a spell aimed at a cell: the mark on the cell under the mouse). world/fight.js holds the rules; this file the DOM.
// The hotbar's nine slots are the player's own (world/spells.js's SpellBar, kept per character); ui/spells.js's window
// fills them (it sets onSlot / onSlotHover and `assigning` while it is open); an item dragged from the bag onto a slot
// puts that item type there (ui/inventory.js calls dropItem): its key uses one, as the desktop's item hotkey.
import { stayOpen } from "../world/lids.js";
import { ANIM, CLIP_OF, DAMAGE_OUTLINE, HEAL_RGB, QUIET_EFFECTS, attackRequest, castRequest, healOf, hitView,
  EXP_RGB, EXP_DELAY_MS, expGainOf, expText, ATTACK_ANSWER_MS, MSG_NOT_IN_PZ, CORPSE_MS, CORPSE_CELLS, Cooldowns } from "../world/fight.js";
import { LONG_MS } from "./touchwalk.js";
import { nineSlice } from "./hud.js";
import { SPELLS, SpellBar, SLOTS, textsFor } from "../world/spells.js";
import { spellIconKey } from "../net/summonscalerec.js";
import { itemUse, iconOf } from "./potionslots.js";
import { itemName } from "../world/items.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { Aim, stripOf, castPoint, tapPoint, facingFrom, payRefusal, aimsAtCell, gridCastPoint, gridReach, gridAimCell, FLASH_S, PLANE_DOWN, TAP_CASTS, DRAG_PX } from "../world/aim.js";
import { casterOf, cooldownSeconds } from "../world/spells.js";
import { castAimingSpell, castGridDirectSpell } from "../net/records.js";
import { AimStrip, GridMark } from "./aim.js";

const MSG_NOT_ENOUGH_MANA = 60;
export const SHORT_SLOTS = 4;            // the desktop's bar before its expand button: slots 1-4
const EXPAND_KEY = "og.barExpanded";   // (the client has no text for it: the page's own line)

export class Fight {
  // view: view/scene.js; s: the GameSession; ui: loadUi()'s (fonts, sprites, messages, spells); hud: ui/hud.js's
  // touch: a finger is the pointer: the hotbar is made of big buttons (a tap casts, a long press names the spell)
  // options: world/options.js's (Smartcast)
  // floorCell(p) -> the floor cell under a standing position {x, y: its floor's top, z, ...} and walkStep(cell, dx, dz)
  // -> the neighbour one can walk to that way, or null: a spell aimed at a cell keeps to its reach (world/aim.js's
  // gridAimCell); without them the mark stays on the cell under the pointer
  constructor(root, view, s, ui, { hud = null, T = {}, lang = "pt", cursor = () => null, cellAt = () => null, floorCell = null, walkStep = null, touch = false, options = null } = {}) {
    Object.assign(this, { view, s, ui, hud, T, lang, cursor, cellAt, floorCell, walkStep, touch, options });
    this.aim = new Aim();      // a line spell, or a spell aimed at a cell, being aimed (world/aim.js)
    this.aimStrip = new AimStrip(view);
    this.gridMark = new GridMark(view);   // (cellAt(x, y): the cell under a screen point, {x, y: its ground's top, z})
    this.aimXY = null;         // the pointer (CSS pixels) the strip follows
    this.aimAt = null;         // the ground point it aims at now
    this.aimOk = true;         // a spell aimed at a cell: the spell can go to aimAt (within its reach)
    this.aimWaits = false;     // Smartcast: its key let go while no cell would do: cast as soon as one does
    this.buttons = 0;          // the mouse buttons held
    this.swallowClick = false; // the click that ends a cast's button release is the cast's
    this.cd = new Cooldowns();
    this.picked = null;        // the creature attacked: asked (white ring) until the server's SetTarget answers (red)
    this.pickedAt = 0;
    this.deaths = [];          // [{pos, at}]: where creatures died lately (their corpse items)
    this.spells = SPELLS;      // the game's spell table (world/spells.data.js)
    let store = null;
    try { store = globalThis.localStorage ?? null; } catch { store = null; }
    this.barModel = new SpellBar(store, this.spells);
    // the desktop's bar shows its first four slots until its expand button shows all nine (kept on this device)
    this.store = store;
    try { this.expanded = store?.getItem?.(EXPAND_KEY) === "1"; } catch { this.expanded = false; }
    this.assigning = false;    // the spell window is open: every slot shows, a click or tap fills it
    this.onSlot = null;        // (i, "click" | "remove"): set by the spell window
    this.onSlotHover = null;   // (i | null, the slot's box)
    this.onLockHover = null;   // (over, the padlock's box)
    this.seenHits = 0;         // (the tests read these)
    this.seenHeals = 0;
    this.seenExp = [];         // the experience gains shown, in order (the tests read it)
    this.lastHealth = null;
    this.lastExp = s.world.entered ? (s.world.me.skills?.experience ?? null) : null;
    // the death screen
    this.deathEl = document.createElement("div");
    this.deathEl.className = "death";
    this.deathEl.hidden = true;
    root.append(this.deathEl);
    // the hotbar
    // (a mouse's bar: no panel, between the desktop's brackets, style.css; a finger's: its panel)
    this.barEl = touch ? nineSlice(document.createElement("div"), ui, "panel") : document.createElement("div");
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
      // while a line spell is aimed: Escape (after a window's own) and the Cancel Attack key end the aim, and nothing else
      if (this.aim.on && ((ev.key === "Escape" && !ev.defaultPrevented) || hotkeys().matches(ev, "cancelAttack"))) { this.cancelAim(); ev.preventDefault(); return; }
      // Escape (the desktop's fixed key) and the Cancel Attack key: the attack off; Escape only when there is one (else it
      // is the next one's: a window's close, the Options)
      const attacking = this.s.world.target != null || this.picked != null;
      if ((ev.key === "Escape" && attacking) || hotkeys().matches(ev, "cancelAttack")) { this.stop(); ev.preventDefault(); return; }
      // the Skill 1..9 keys: the bar's slots
      for (let n = 1; n <= 9; n++) {
        if (!hotkeys().matches(ev, `castSpell${n}`)) continue;
        ev.preventDefault();
        if (!(ev.repeat && this.aim.on && this.aim.key === n)) this.castKey(n);   // (a held key: one press)
        return;
      }
    });
    // Smartcast (the Options): letting go of the aim's key casts, unless the left button is held
    addEventListener("keyup", (ev) => {
      if (!this.aim.on) return;
      for (let n = 1; n <= 9; n++) {
        if (!hotkeys().matches(ev, `castSpell${n}`)) continue;
        const smartcast = !!this.options?.get?.("smartcast"), buttonHeld = (this.buttons & 1) === 1;
        // (no cell the spell can go to: the desktop refuses and keeps aiming, and casts as soon as one will do)
        if (smartcast && !buttonHeld && n === this.aim.key && !this.aimOk) { this.aimWaits = true; return; }
        const sp = this.aim.keyUp(n, { smartcast, buttonHeld });
        if (sp) this.fireAim(sp, this.aimAt);
        return;
      }
    });
    // the pointer while aiming: the strip follows it; the left button's release on the world casts there (the click
    // after it is the cast's, not a walk or a pick); a press on the world starts nothing else
    const onWorld = (ev) => ev.target === view?.canvas;
    addEventListener("pointermove", (ev) => { if (ev.pointerType === "mouse" || this.aim.on) this.aimXY = [ev.clientX, ev.clientY]; }, true);
    addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "mouse") this.buttons = ev.buttons;
      if (this.aim.on && ev.button === 0 && onWorld(ev)) { this.aimXY = [ev.clientX, ev.clientY]; ev.stopImmediatePropagation(); }
    }, true);
    addEventListener("pointerup", (ev) => {
      if (ev.pointerType === "mouse") this.buttons = ev.buttons;
      if (!this.aim.on || ev.button !== 0 || !onWorld(ev)) return;
      this.aimXY = [ev.clientX, ev.clientY];
      this.followAim();
      // (a spell aimed at a cell with no cell it can go to: refused, the aim stays on, as the desktop's)
      if (!this.aimOk) { this.swallowClick = true; ev.stopImmediatePropagation(); return; }
      const sp = this.aim.release();
      if (sp) { this.fireAim(sp, this.aimAt); this.swallowClick = true; ev.stopImmediatePropagation(); }
    }, true);
    addEventListener("click", (ev) => {
      if (!this.swallowClick) return;
      this.swallowClick = false;
      if (onWorld(ev)) { ev.stopImmediatePropagation(); ev.preventDefault(); }
    }, true);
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
  // a Skill key (or a phone's tap, `tap`): a line spell's key starts its aim (the strip; nothing sent yet), any other
  // spell is cast at once as before; a phone's tap on a line spell casts it at once toward the target, else ahead
  castKey(n, { tap = false } = {}) {
    const sp = this.bar.find((b) => b.key === n);
    this.cancelAim();
    if (!sp || this.s.world.dead) return null;
    if (sp.item) return this.useItem(sp.item);
    if ((stripOf(sp) || aimsAtCell(sp)) && !(tap && TAP_CASTS)) return this.startAim(sp, n) ? "aim" : null;
    if (stripOf(sp)) return this.tapCast(sp);
    const w = this.s.world, t = w.target != null ? w.creatures.get(w.target) : null;
    const req = castRequest(sp, { target: t && t.pos, cursor: this.cursor(), me: this.s.walker.predicted() });
    if (!req) return null;
    this.s.conn.send([req]);
    this.castEffect(sp);
    this.lastCast = { type: sp.type, at: Date.now() };
    this.cd.start(sp, cooldownSeconds(sp, casterOf(this.s.world)));
    this.cooling();
    return req;
  }
  // an item slot's use: the desktop's item hotkey (the server uses a carried item of that type wherever it lies, and
  // answers with the count held or "not found")
  useItem(type) {
    const rec = itemUse(type, this.s.world.windows);
    this.s.conn.send([rec]);
    this.lastUse = { item: type, at: Date.now() };
    return rec;
  }
  // an item dropped from the bag on slot i: that item type goes there (the item itself stays in the bag); a locked bar
  // refuses it
  dropItem(i, type) {
    if (this.refuseLocked()) return false;
    if (!this.barModel.setItem(i, type)) return false;
    this.drawBar();
    return true;
  }
  // the padlock (the desktop's, at the bar's end): locked, a right click or a drag onto the bar is refused with the
  // desktop's line; a click on a slot still casts or uses it
  toggleLock() { this.barModel.setLocked(!this.barModel.locked); this.drawBar(); return this.barModel.locked; }
  refuseLocked() {
    if (!this.barModel.locked) return false;
    this.screen?.lower(textsFor(this.lang).UnlockSkillbar);   // (the desktop's line just above the bar)
    return true;
  }
  // ---- aiming a line spell (world/aim.js)
  // the desktop's own refusals before a line spell's strip: the mana (or health) it costs, its cooldown (the page's
  // cooldown hint: the global one and the spell's group) -> true when it may go on; else its line shown
  mayCast(sp) {
    const no = payRefusal(sp.type, sp, this.s.world) || (this.cd.of(sp) ? "YouAreExhausted" : null);
    if (no) this.toast(textsFor(this.lang)[no] || no);
    return !no;
  }
  startAim(sp, key) {
    if (!this.mayCast(sp)) return false;
    if (!this.aim.start(sp, key)) return false;
    this.aimAt = null;
    this.aimOk = true;
    this.aimWaits = false;
    this.followAim();
    const step = () => {
      if (!this.aim.on) return;
      if (this.s.world.dead) { this.cancelAim(); return; }
      this.followAim();
      if (this.aimWaits && this.aimOk && !(this.buttons & 1)) {   // (Smartcast's key let go earlier: a cell will do now)
        const s2 = this.aim.release();
        if (s2) this.fireAim(s2, this.aimAt);
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    return true;
  }
  // the strip from the character toward the pointer's point on the plane under it (the last point kept while the pointer
  // is off the world)
  followAim() {
    const me = this.s.walker.predicted();
    if (!me || !this.aim.on) return;
    if (this.aim.grid) {   // (the cell under the pointer, or the one within reach the desktop picks for it; the last one
      //                       kept while the pointer is off the ground)
      const c = this.aimXY ? this.cellAt(this.aimXY[0], this.aimXY[1]) : null;
      if (c) { const a = this.gridAim(c, me); this.aimAt = a.cell; this.aimOk = a.ok; }
      if (this.aimAt) this.gridMark.show(this.aimAt);
      return;
    }
    const p = this.aimXY && this.view?.pickPlane ? this.view.pickPlane(this.aimXY[0], this.aimXY[1], me.y - PLANE_DOWN) : null;
    if (p) this.aimAt = p;
    if (this.aimAt) this.aimStrip.show(me, this.aimAt, this.aim.strip, me.y);
  }
  // the cell a spell aimed at a cell goes to for the cell under the pointer: {cell, ok} (world/aim.js's gridAimCell)
  gridAim(hover, me) {
    const from = this.floorCell?.(me);
    if (!from || !this.walkStep) return { cell: hover, ok: true };
    return gridAimCell(hover, from, gridReach(this.aim.spell, casterOf(this.s.world)), this.walkStep) || { cell: hover, ok: true };
  }
  cancelAim() {
    this.aimWaits = false;
    this.aimOk = true;
    const was = this.aim.cancel();
    this.aimStrip.hide();
    this.gridMark.hide();
    this.aimAt = null;
    return was;
  }
  // the aimed spell cast at a ground point: its record (CastAimingSpell; a spell aimed at a cell: CastGridDirectSpell at
  // the cell's floor cube), the cooldown hint
  fireAim(sp, at) {
    this.aimStrip.hide();
    this.gridMark.hide();
    const me = this.s.walker.predicted();
    if (!me || !at || this.s.world.dead) return null;
    const grid = aimsAtCell(sp) && !stripOf(sp);
    const pos = grid ? gridCastPoint(at) : castPoint(at, me), req = grid ? castGridDirectSpell(sp.type, pos) : castAimingSpell(sp.type, pos);
    this.s.conn.send([req]);
    this.castEffect(sp);
    this.lastCast = { type: sp.type, at: Date.now(), pos };
    this.cd.start(sp, cooldownSeconds(sp, casterOf(this.s.world)));
    this.cooling();
    return req;
  }
  // the spell's cast effect on our own character, drawn by the page itself as the desktop does (the server sends it only
  // to the others) where the page has the desktop's particles for it
  castEffect(sp) {
    const me = this.s.walker.predicted(), fx = this.spells[sp.type]?.onCast;
    if (fx && me) this.view?.effect?.(fx, me);
  }
  // a phone's tap on a line spell: cast at once toward the target, else straight ahead; the strip shown there briefly
  tapCast(sp) {
    const w = this.s.world, me = this.s.walker.predicted();
    if (!me) return null;
    if (!this.mayCast(sp)) return null;
    const t = w.target != null ? w.creatures.get(w.target) : null;
    const at = tapPoint(me, { target: t && t.pos, facing: facingFrom(this.view?.actorOf?.(w.meId)), strip: stripOf(sp) });
    const req = this.fireAim(sp, at);
    if (req) this.flash(sp, at);
    return req;
  }
  flash(sp, at) {
    const me = this.s.walker.predicted();
    if (!me) return;
    this.aimStrip.show(me, at, stripOf(sp), me.y);
    clearTimeout(this._flashT);
    this._flashT = setTimeout(() => { if (!this.aim.on) this.aimStrip.hide(); }, FLASH_S * 1000);
  }
  // the touch bar's cooldown shading, redrawn each frame while any button has one running
  cooling() {
    if (!this.touch || this._cooling) return;
    this._cooling = true;
    const step = () => {
      let any = false;
      for (const b of this.bar) {
        if (b.item) continue;   // (an item's exhaustion is the server's: no spell cooldown on it)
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
    this.tipEl.textContent = sp.item ? this.itemLabel(sp.item) : `${sp.name} · ${sp.mana}`;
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
          // (the desktop's own particles where the page has them: a monster back at its spot, the pulses before it;
          // any other effect: the placeholder flash)
          if (!v.effect?.(rec.effectType, at || rec.pos)) v.flash(at || rec.pos, effectColor(rec.effectType), rec.actorId ? 1.2 : 0.9);
        }
        if (rec.effectType === 102 && !rec.actorId) v.openLid?.(rec.pos, { stay: stayOpen(w.lastChest, rec.pos) });   // a chest opens: its lid swings (world/lids.js)
        if (rec.effectType === 94) v.useDoor?.(rec.pos);   // the server let a player through a door: it is open at once (world/doors.js)
        if (rec.effectType === 151 && rec.actorId === w.meId) this.cd.clear();   // a refused cast's refund: nothing is cooling
        break;
      case "CreatureThrowProjectile": {
        const from = rec.casterId === w.meId ? this.s.walker.predicted() : w.creatures.get(rec.casterId)?.pos;
        // (the desktop's own particles where the page has them: the Energy Bolt; any other: the placeholder ball)
        if (from && !v.projectile?.(rec.projectileType, from, rec.pos)) v.shot(from, rec.pos, effectColor(rec.projectileType * 7 + 3));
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
        if (rec.type === "UpdateStats") {
          const exp = rec.skills.experience, gain = expGainOf(this.lastExp, exp);
          this.lastExp = exp;
          if (gain) this.expGain(gain);
        }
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
        this.lastExp = rec.skills?.experience ?? null;
        this.cancelAim();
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

  // the experience gained: a white number over our character a second after the stats changed (the damage number's
  // font, outline and motion)
  expGain(gain) {
    setTimeout(() => {
      const w = this.s.world;
      if (w.dead) return;
      this.seenExp.push(gain);
      this.view.floatText(w.meId, this.ui.font.text(expText(gain), { font: "ApogeaThick", scale: 2, color: EXP_RGB, outline: DAMAGE_OUTLINE }));
    }, EXP_DELAY_MS);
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
  // the page's own notices (no mana, a cast refused with no text): the central message, at low priority (ui/screenmsg.js)
  toast(text) { this.screen?.central(text, { low: true }); }
  // whether the player knows any spell of the table (the bar shows then, its empty slots too, as the desktop's)
  knowsAny() { for (const t of this.s.world.spells) if (this.spells[t]) return true; return false; }
  drawBar() {
    this.bar = this.barModel.entries(this.s.world.spells);
    this.barEl.classList.toggle("assigning", this.assigning);
    if (this.touch) { this.drawTouchBar(); return; }
    const slots = [];
    const shown = this.expanded ? SLOTS : SHORT_SLOTS;
    this.barEl.classList.toggle("expanded", this.expanded);
    for (let n = 1; n <= shown; n++) {
      const sp = this.bar.find((b) => b.key === n);
      const slot = document.createElement("div");
      slot.className = `hot${sp ? (sp.item ? " item" : "") : " empty"}`;
      const face = sp ? this.spellFace(sp) : null;
      this.dressSlot(slot, face);
      slot.dataset.slot = String(n - 1);
      const k = document.createElement("span");
      k.className = "hot-key";
      k.append(this.ui.font.text(String(n), { font: "ApogeaLong", scale: 2, color: [255, 255, 255] }));   // (the desktop's: white, bottom left, over the icon)
      if (face) slot.append(face);
      slot.append(k);
      if (sp?.item) slot.dataset.item = String(sp.item);
      // a click: the slot's item used, else the spell window for this slot (or the picked spell put here); a right click
      // takes its spell or item off
      slot.addEventListener("click", () => this.onSlot?.(n - 1, "click"));
      slot.addEventListener("contextmenu", (e) => { e.preventDefault(); this.onSlot?.(n - 1, "remove"); });
      slot.addEventListener("mouseenter", () => this.onSlotHover?.(n - 1, slot.getBoundingClientRect()));
      slot.addEventListener("mouseleave", () => this.onSlotHover?.(null, null));
      slots.push(slot);
    }
    const side = document.createElement("div");
    side.className = "hot-side";
    side.append(this.expandButton(), this.lockButton());
    this.barEl.replaceChildren(...slots, side);
    this.barEl.hidden = !this.knowsAny() && !this.assigning && !this.bar.some((b) => b.item);
  }
}

// A slot as the desktop draws it: 22x23 (its empty-slot picture), and a spell's icon (22x23 too) in that picture's place,
// edge to edge, nothing around it. The page has the empty slot's frame (the 9-slice "slot"), not its picture: an empty
// slot and a spell with no icon wear the frame; an icon is the slot ("iconed": no frame, style.css).
Fight.prototype.dressSlot = function (el, face) {
  if (face?.classList.contains("hot-icon")) el.classList.add("iconed");
  else nineSlice(el, this.ui, "slot");
  return el;
};

// the padlock at the bar's end (shown while the mouse is over the bar, as the desktop's): open or closed, a click turns it
Fight.prototype.lockButton = function () {
  const on = this.barModel.locked, b = document.createElement("button");
  b.type = "button";
  b.className = `hot-lock${on ? " on" : ""}`;
  const say = textsFor(this.lang).UILockAbilityBar;
  b.setAttribute("aria-label", say);
  b.setAttribute("aria-pressed", String(on));
  const src = this.ui.hudSprite?.(on ? "lock_closed" : "lock_open");
  if (src) { const img = document.createElement("img"); img.src = src; img.alt = ""; img.draggable = false; b.append(img); }
  else b.classList.add("bare");   // (an older assets site: style.css draws a stand-in)
  b.addEventListener("click", (e) => { e.stopPropagation(); this.toggleLock(); this.onLockHover?.(true, this.barEl.querySelector(".hot-lock")?.getBoundingClientRect()); });
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  b.addEventListener("mouseenter", () => this.onLockHover?.(true, b.getBoundingClientRect()));
  b.addEventListener("mouseleave", () => this.onLockHover?.(false, null));
  return b;
};
// the expand button over the padlock (shown with it while the mouse is over the bar): all nine slots, or the first four
Fight.prototype.expandButton = function () {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `hot-expand${this.expanded ? " on" : ""}`;
  b.textContent = this.expanded ? "<" : ">";
  const say = textsFor(this.lang).UIExpandAbilities || "Expand Skills.";
  b.setAttribute("aria-label", say);
  b.setAttribute("aria-pressed", String(!!this.expanded));
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    this.expanded = !this.expanded;
    try { this.store?.setItem?.(EXPAND_KEY, this.expanded ? "1" : "0"); } catch { /* fine */ }
    this.drawBar();
    this.onLockHover?.(true, this.barEl.querySelector(".hot-expand")?.getBoundingClientRect(), "expand");
  });
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  b.addEventListener("mouseenter", () => this.onLockHover?.(true, b.getBoundingClientRect(), "expand"));
  b.addEventListener("mouseleave", () => this.onLockHover?.(false, null));
  return b;
};
// an item's name in the page's language
Fight.prototype.itemLabel = function (type) { return itemName(this.ui.items || {}, type, this.lang); };
// a slot's face: a spell's own icon from the atlas (the game's), an item's picture (the bag's), the short name only where
// there is no picture
Fight.prototype.spellFace = function (sp) {
  if (sp.item) {
    const pic = iconOf(this.ui, sp.item);
    // (on the slot's frame, as the desktop draws an item)
    if (pic) { const w = document.createElement("span"); w.className = "hot-item"; w.append(pic); return w; }
    const nm = document.createElement("span");
    nm.className = "hot-name";
    nm.append(this.ui.font.text(abbrev(this.itemLabel(sp.item)), { font: "ApogeaLong", scale: 1, color: [255, 255, 255] }));
    return nm;
  }
  const ic = this.ui.icon?.("spells", spellIconKey(sp.type, (t) => !!this.ui.icon?.("spells", t)));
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
      const b = document.createElement("button");
      b.type = "button";
      b.className = `hot-btn${sp ? "" : " empty"}`;
      const face = sp ? this.spellFace(sp) : null;
      this.dressSlot(b, face);
      b.dataset.slot = String(n - 1);
      b.setAttribute("aria-label", sp ? `${n}: ${sp.item ? this.itemLabel(sp.item) : sp.name}` : String(n));
      const k = document.createElement("span");
      k.className = "hot-key";
      k.append(this.ui.font.text(String(n), { font: "ApogeaLong", scale: 1, color: [200, 200, 210] }));
      b.append(k);
      if (face) b.append(face);
      b.addEventListener("click", () => this.onSlot?.(n - 1, "click"));
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      all.push(b);
    }
    this.barEl.replaceChildren(...all);
    this.barEl.hidden = false;
    return;
  }
  const buttons = this.bar.map((sp) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "hot-btn";
    b.setAttribute("aria-label", sp.item ? this.itemLabel(sp.item) : `${sp.name} (${sp.mana})`);
    const shade = document.createElement("span");   // the cooldown: a shade that shrinks from the top as it runs out
    shade.className = "hot-cd";
    const nm = this.spellFace(sp);
    this.dressSlot(b, nm);
    const k = document.createElement("span");
    k.className = "hot-key";
    k.append(this.ui.font.text(String(sp.key), { font: "ApogeaLong", scale: 1, color: [200, 200, 210] }));
    b.append(shade, k, nm);
    if (!sp.item) this.btn.set(sp.type, b);
    else b.dataset.item = String(sp.item);
    // a tap casts (as the key does: at the target, else at the cell last touched, else at our feet; a line spell toward
    // the target, else ahead); held LONG_MS it names the spell instead and casts nothing. A line spell's drag out of the
    // button aims it: the strip follows the finger, lifting it casts there, lifting it back on the button casts nothing;
    // a spell aimed at a cell the same, its mark on the cell under the finger.
    let timer = 0, long = false, id = null, dragging = false;
    const inside = (e) => { const r = b.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
    const away = (e) => { const r = b.getBoundingClientRect(); return Math.max(r.left - e.clientX, e.clientX - r.right, r.top - e.clientY, e.clientY - r.bottom) > DRAG_PX; };
    b.addEventListener("pointerdown", (e) => {
      if (id != null) return;
      id = e.pointerId; long = false; dragging = false;
      try { b.setPointerCapture(id); } catch { /* fine */ }
      timer = setTimeout(() => { long = true; this.tip(sp, true); }, LONG_MS);
      e.preventDefault();
    });
    b.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id || long || !(stripOf(sp) || aimsAtCell(sp))) return;
      if (!dragging && away(e)) {
        clearTimeout(timer);
        this.cancelAim();
        if (this.s.world.dead || !this.startAim(sp, sp.key)) { id = null; return; }
        dragging = true;
      }
      if (dragging) { this.aimXY = [e.clientX, e.clientY]; this.followAim(); }
    });
    const end = (e, cancel) => {
      if (e.pointerId !== id) return;
      id = null;
      clearTimeout(timer);
      if (dragging) {
        dragging = false;
        if (cancel || inside(e)) { this.cancelAim(); return; }
        this.aimXY = [e.clientX, e.clientY];
        this.followAim();
        const s2 = this.aim.release();
        if (s2) this.fireAim(s2, this.aimAt);
        return;
      }
      if (long) this.tip(sp, false); else if (!cancel) this.castKey(sp.key, { tap: true });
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
