// The Anvil window, as the desktop's (world/forge.js has the rules): a right click on a forge anvil (a mouse), or a tap on
// one within reach (a finger), opens it. The stage (the result slot, the pair's two slots, the ingots), the chance at
// this forging level and the next, the bag row of 9 with its pages, Forge (instant, no cancel) and the [?], then the
// result (the hammer's three blows, the piece rising or breaking) and Forge another / OK. Forge sends exactly what a
// player's two drags of the pair onto the anvil send; the outcome is read from the forge effect and the forging-failed
// message the server already sends; a piece left on the anvil goes into the worn bag after the result shows.
import {
  PER_PAGE, LEVEL_MAX, OUT, MV, RUN, ANIM, WORDS, ForgeRun, ForgeMove, forgeLevel, chance, pct, bagItems, bagWindows, ingotsHave,
  groups, ordered, ready, READY, NOT_INGOTS, pages, pageClamp, anvilAt, anvilsNear, houseAnvil, HOUSE_ANVILS, inReach, onAnvil,
  forgeRequests, toBagRequest, failedOf, forgeEffectAt, resultRarity, animAt, mayAct, fill, rarityWord, afterWord, resultLine,
  ingotType, ingotNeed,
} from "../world/forge.js";
import { RARITY_FRAME, RARITY_TEXT } from "../world/market.js";
import { freeWindow, itemName, useRequest, SLOT_BACKPACK } from "../world/items.js";
import { closeX } from "./closex.js";
import { wordsFor } from "./words.js";

export const PROP_PX = 30;     // a press this near an anvil's top on the screen is on it
export const SCAN_MS = 300;    // the bags read again this often while the window is open
export const LOOK_MS = 150;    // the anvil looked at this often while the result goes into the bag
const SPARKS = 24, RAYS = 12;
const ROW_RGB = ["#96D65A", "#FFAA32", "#F07A72"];

// the anvil's picture on the stage (drawn here: no game art), and the smith's hammer, head up, the grip at the bottom
const ANVIL_SVG = '<svg viewBox="0 0 100 60" width="100" height="60" aria-hidden="true"><path d="M8 6h62c10 0 20 3 26 8-8 1-18 2-26 2H66v6c0 6-6 10-12 12v8h10v8H24v-8h10v-8c-6-2-12-6-12-12v-6H8z" fill="#3b3e44" stroke="#15161a" stroke-width="2"/><path d="M10 8h60c8 0 16 2 22 5" stroke="#6a6f78" stroke-width="2" fill="none"/></svg>';
const HAMMER_SVG = '<svg viewBox="0 0 30 60" width="30" height="60" aria-hidden="true"><rect x="12" y="14" width="6" height="46" rx="2" fill="#8a5a32" stroke="#3a2412" stroke-width="1.5"/><rect x="2" y="2" width="26" height="14" rx="2" fill="#6f747c" stroke="#25272b" stroke-width="2"/><rect x="4" y="4" width="22" height="3" fill="#a9aeb6"/></svg>';

export class ForgeWindow {
  // root: the world's element; view: view/scene.js; s: the GameSession; ui: the assets' UI (itemIcon); items: the item
  // table; busy(ev): something else keeps that right click (a live creature under the pointer: the attack)
  constructor(root, { view, s, ui = {}, items = {}, lang = "pt", busy = () => false, now = () => performance.now() } = {}) {
    Object.assign(this, { root, view, s, ui, items, lang, busy, now });
    this.W = wordsFor(WORDS, lang);
    this.anvil = null;        // {x, y, z, house}: the anvil the window is open at (its top cell)
    this.page = 0; this.sel = null; this.help = false; this.msg = "";
    this.run = new ForgeRun(); this.move = new ForgeMove(); this.runName = "";
    this.animT0 = 0; this.knownAt = -1; this.animPin = -1;
    this.scanAt = -Infinity; this.lookAt = 0; this.bagAsked = false;
    this.list = []; this.have = [0, 0, 0, 0]; this.level = 0;
    this.drawn = null;
    this.sent = [];           // (the tests read the requests sent)
    this.el = document.createElement("div");
    this.el.className = "forge-win og-panel";
    this.el.hidden = true;
    this.el.addEventListener("pointerdown", (ev) => ev.stopPropagation());   // (no walk or camera drag under the window)
    this.el.addEventListener("contextmenu", (ev) => ev.preventDefault());
    root.append(this.el);
    this.build();
    // a right click over an anvil opens the window there (before the other right clicks: the anvil is the forge's)
    view.canvas.addEventListener("contextmenu", (ev) => {
      if (this.busy(ev)) return;
      const a = this.anvilUnder(ev.clientX, ev.clientY);
      if (!a) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      this.openAt(a);
    }, true);
    addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape" || !this.open) return;
      if (this.help) this.help = false; else this.close();
      ev.preventDefault(); ev.stopImmediatePropagation();
    }, true);
    s.world.on((rec) => this.record(rec));
  }
  get open() { return !this.el.hidden; }
  me() { return this.s.walker?.predicted?.() || this.s.world.pos; }

  // ---- the anvil under a screen point: a map anvil's cube hit, a house anvil's item, else a map anvil's top within PROP_PX
  anvilUnder(x, y) {
    const me = this.me();
    if (!me) return null;
    const hit = this.view.pick(x, y);
    const a = hit && anvilAt(hit);
    if (a) return a;
    const id = this.view.pickItem?.(x, y);
    const it = id != null ? this.s.world.items.get(id) : null;
    if (it && HOUSE_ANVILS.includes(it.itemType)) return houseAnvil(it);
    let best = null, bestD = PROP_PX;
    for (const p of anvilsNear(me, 14)) {
      const q = this.view.project(p.x, p.y - 1.5, p.z);
      const d = Math.hypot(q.x - x, q.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }
  // a tap (a finger) on an anvil within reach opens the window -> true; else false (the tap goes on: a walk)
  tap(x, y) {
    const a = this.anvilUnder(x, y);
    if (!a || !inReach(a, this.me())) return false;
    this.openAt(a);
    return true;
  }

  openAt(anvil) {
    this.anvil = anvil;
    this.page = 0; this.sel = null; this.help = false; this.msg = "";
    this.run.reset(); this.animT0 = 0; this.knownAt = -1;
    this.bagAsked = false; this.scanAt = -Infinity; this.drawn = null;
    this.el.hidden = false;
    this.tick(this.now());
  }
  close() { this.el.hidden = true; this.help = false; }

  send(rec) { this.sent.push(rec); this.s.conn?.send([rec]); }
  // no bag window open: the worn bag's own right click opens it (the server takes a piece's drop only from an open window)
  openBag() {
    const w = this.s.world;
    if (bagWindows(w.windows).length) return;
    const bag = w.inventory.get(SLOT_BACKPACK);
    if (!bag || !(this.items?.[String(bag.itemType)]?.bag > 0)) return;
    this.send(useRequest({ kind: "slot", slot: SLOT_BACKPACK }, bag, freeWindow(w.windows)));
  }
  scan() {
    const w = this.s.world;
    const items = bagItems(w.windows);
    this.have = ingotsHave(items);
    this.list = ordered(groups(items, this.items, w.windows), this.have);
    if (this.sel) this.sel = this.list.find((g) => g.type === this.sel.type && g.rarity === this.sel.rarity) || null;   // (found again by item and rarity)
    this.page = pageClamp(this.page, this.list.length);
    this.level = forgeLevel(w.quests);
  }
  name(type) { return itemName(this.items, type, this.lang); }

  // ---- the animation's clock (world/forge.js animAt): from Forge; the answer only says which result plays
  animMs(now) { return this.animPin >= 0 ? this.animPin : Math.max(0, now - this.animT0); }
  animRuns(now) { return !!this.animT0 && !animAt(this.animMs(now), this.knownAt).over; }
  mayAct(now = this.now()) { return mayAct(this.run.inFlight, !!this.animT0, this.animMs(now), this.knownAt); }
  resultMode(now = this.now()) { return this.run.state === RUN.done && !this.animRuns(now); }

  // ---- the clicks
  pick(g) {
    if (!this.mayAct()) return;
    if (this.resultMode()) this.run.reset();
    this.sel = this.sel && g && this.sel.type === g.type && this.sel.rarity === g.rarity ? null : g;
    this.msg = "";
  }
  // Forge: the pair onto the anvil -> null sent, else why not
  forge() {
    const now = this.now();
    if (!this.anvil) return "no anvil";
    if (!this.mayAct(now)) return "a forge is under way";
    if (this.move.pending) return "the last piece is still going into the bag";
    this.scan();   // (right before an irreversible send: the pieces as they are now)
    const g = this.sel;
    if (!g) return "no pair picked";
    if (!inReach(this.anvil, this.me())) { this.msg = this.W.far; return "too far"; }
    const left = g.rarity < 4 ? onAnvil(this.s.world.items, this.anvil, g.type, g.rarity).length : 0;
    const r = forgeRequests(g, this.anvil, this.have, left);
    if (r.why === "missing ingots") this.msg = fill(this.W.needIngots, ingotNeed(g.rarity) - this.have[g.rarity], rarityWord(this.lang, g.rarity));
    if (r.why) return r.why;
    this.run.start(g.type, g.rarity, r.keep, r.other, now);
    this.runName = this.name(g.type);
    for (const rec of r.drops) this.send(rec);
    this.animT0 = now; this.knownAt = -1;
    this.msg = r.uses ? this.W.usesAnvil : "";
    return null;
  }
  again() { this.run.reset(); this.sel = null; this.animT0 = 0; }

  // ---- the server's answer
  record(rec) {
    if (!this.run.inFlight) return;
    if (rec.type === "Effect" && forgeEffectAt(rec, this.anvil)) this.run.effect(this.now());
    else if (rec.type === "Message") { const k = failedOf(rec); if (k) this.run.failed(k); }
  }

  // ---- each frame
  tick(now = this.now()) {
    this.run.tick(now);
    if (this.animT0 && this.knownAt < 0 && (this.run.state === RUN.done || this.run.state === RUN.idle)) this.knownAt = now - this.animT0;
    if (this.run.state === RUN.done && !this.runLogged) {
      this.runLogged = true;
      this.sel = null;
      this.move.begin(true, this.run.outcome, this.run.type, this.run.rarity, now); this.lookAt = 0;
    }
    if (this.run.state !== RUN.done) this.runLogged = false;
    this.moveFrame(now);
    if (!this.open) return;
    if (!this.s.world.entered) { this.close(); return; }
    if (now - this.scanAt >= SCAN_MS) {
      this.scanAt = now;
      if (!this.bagAsked) { this.bagAsked = true; this.openBag(); }
      this.scan();
    }
    this.paint(now);
    this.animFrame(now);
  }
  // the result into the bag: held until the animation is over, then one look at the anvil every LOOK_MS
  moveFrame(now) {
    if (this.move.state === MV.held) { if (this.animRuns(now)) return; this.move.release(now); this.lookAt = 0; }
    if (!this.move.pending || now - this.lookAt < LOOK_MS || !this.anvil) return;
    this.lookAt = now;
    const there = onAnvil(this.s.world.items, this.anvil, this.move.type, this.move.rarity);
    if (this.move.step(there.length, now)) this.send(toBagRequest(there[0]));
  }

  // ---- the window
  build() {
    const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.append(e); return e; };
    const W = this.W, E = this.E = {};
    const head = el("div", "forge-head", this.el);
    E.title = el("span", "forge-title og-gold", head);
    E.level = el("span", "forge-level", head);
    head.append(closeX(() => this.close(), { cls: "forge-close", lang: this.lang }));
    const stage = E.stage = el("div", "forge-stage og-well", this.el);
    E.anvilPic = el("div", "forge-anvil", stage); E.anvilPic.innerHTML = ANVIL_SVG;
    E.flash = el("div", "forge-flash", stage);
    E.glow = [el("div", "forge-glow", stage), el("div", "forge-glow in", stage)];
    E.onAnvil = [0, 1].map(() => el("img", "forge-piece", stage));
    E.pivot = el("div", "forge-pivot", stage); E.hammer = el("div", "forge-hammer", E.pivot); E.hammer.innerHTML = HAMMER_SVG;
    E.sparks = Array.from({ length: SPARKS }, () => el("i", "forge-spark", stage));
    E.resSlot = el("div", "forge-slot forge-res", stage); E.resIcon = el("img", "forge-icon", E.resSlot);
    E.rise = el("img", "forge-piece forge-rise", stage);
    E.rays = Array.from({ length: RAYS }, () => el("i", "forge-ray", stage));
    E.resLabel = el("span", "forge-res-label", stage);
    E.pair = [0, 1].map((k) => {
      const box = el("div", `forge-slot forge-pair p${k}`, stage), icon = el("img", "forge-icon", box);
      const label = el("span", `forge-pair-label p${k}`, stage);
      return { box, icon, label };
    });
    E.ingSlot = el("div", "forge-slot forge-ing", stage); E.ingIcon = el("img", "forge-icon", E.ingSlot);
    E.ingNeed = el("span", "forge-ing-need", stage); E.ingHave = el("span", "forge-ing-have", stage);
    // the chance block, or the result's lines in its place
    E.chance = el("div", "forge-chance", this.el);
    const ch = el("div", "forge-row forge-row-head", E.chance);
    E.chanceTitle = el("span", "forge-row-label og-gold", ch); E.colNow = el("span", "forge-row-now", ch); E.colNext = el("span", "forge-row-next", ch);
    E.rows = [0, 1, 2].map((k) => {
      const r = el("div", "forge-row", E.chance), sq = el("i", "forge-sq", r);
      sq.style.background = ROW_RGB[k];
      return { r, sq, label: el("span", "forge-row-label", r), now: el("span", "forge-row-now", r), next: el("span", "forge-row-next", r) };
    });
    E.levelLine = el("div", "forge-level-line", E.chance);
    E.result = el("div", "forge-result", this.el);
    E.resultLines = [el("div", "forge-result-main", E.result), el("div", "forge-result-after", E.result), el("div", "forge-result-still", E.result)];
    // the bag row and its pages
    const bt = el("div", "forge-bag-head", this.el);
    E.bagTitle = el("span", "og-gold", bt); E.bagHint = el("span", "forge-bag-hint", bt);
    E.row = el("div", "forge-bag", this.el);
    E.slots = Array.from({ length: PER_PAGE }, (_, k) => {
      const b = el("button", "forge-slot forge-bag-slot", E.row);
      b.type = "button"; b.dataset.slot = k;
      const icon = el("img", "forge-icon", b), count = el("span", "forge-count", b);
      b.onclick = () => { const g = this.list[this.page * PER_PAGE + k]; if (g) { this.pick(g); this.tick(); } };
      return { b, icon, count };
    });
    const pg = el("div", "forge-pages", this.el);
    E.prev = el("button", "forge-prev og-btn og-btn-small og-outline", pg); E.prev.type = "button";
    E.pageTxt = el("span", "forge-page", pg);
    E.next = el("button", "forge-next og-btn og-btn-small og-outline", pg); E.next.type = "button";
    E.prev.onclick = () => { this.page = pageClamp(this.page - 1, this.list.length); this.tick(); };
    E.next.onclick = () => { this.page = pageClamp(this.page + 1, this.list.length); this.tick(); };
    E.leftOut = el("div", "forge-left-out", this.el);
    E.msg = el("div", "forge-msg", this.el);
    // the buttons: Forge and the [?]; after a result, Forge another and OK
    const bs = el("div", "forge-buttons", this.el);
    E.go = el("button", "forge-go og-btn og-btn-small og-outline", bs); E.go.type = "button";
    E.again = el("button", "forge-again og-btn og-btn-small og-outline", bs); E.again.type = "button";
    E.ok = el("button", "forge-ok og-btn og-btn-small og-outline", bs); E.ok.type = "button";
    E.helpBtn = el("button", "forge-help-btn og-btn og-btn-small og-outline", bs); E.helpBtn.type = "button"; E.helpBtn.textContent = "?";
    E.go.onclick = () => { this.forge(); this.tick(); };
    E.again.onclick = () => { this.again(); this.tick(); };
    E.ok.onclick = () => { this.again(); this.close(); };
    E.helpBtn.onclick = () => { this.help = !this.help; this.tick(); };
    // the [?]: the game's tooltip look, over the chance block and the bag row
    E.help = el("div", "forge-help og-tipbox", this.el);
    E.helpTitle = el("div", "og-gold", E.help); E.helpBody = el("div", "forge-help-body", E.help);
    E.helpTitle.textContent = W.helpTitle; E.helpBody.textContent = W.help;
  }
  icon(img, type, alpha = 1, rarity = 0) {
    if (type > 0 && this.ui.itemIcon) { const src = this.ui.itemIcon(type); if (img.getAttribute("src") !== src) img.src = src; img.style.opacity = alpha; img.hidden = false; }
    else { img.removeAttribute("src"); img.hidden = true; }
    const box = img.parentElement?.classList.contains("forge-slot") ? img.parentElement : img;
    if (type > 0 && rarity > 0) box.style.setProperty("--rarity", RARITY_FRAME[rarity]); else box.style.removeProperty("--rarity");
  }
  // what the window shows (redrawn when it changes)
  paint(now) {
    const busy = this.run.inFlight || this.animRuns(now), done = this.resultMode(now);
    const sig = JSON.stringify([this.level, this.page, this.sel && [this.sel.type, this.sel.rarity], this.help, this.have, this.run.state, this.run.outcome,
      this.move.state, busy, done, this.msg, this.list.map((g) => [g.type, g.rarity, g.n])]);
    if (sig === this.drawn) return;
    this.drawn = sig;
    const W = this.W, L = this.lang, E = this.E, g = this.sel;
    const set = (e, text, color = "") => { e.textContent = text; e.style.color = color; };
    set(E.title, W.title);
    set(E.level, fill(W.levelTop, this.level, LEVEL_MAX));
    // the stage: the result slot, the pair, the ingots
    const resRar = done ? resultRarity(this.run.outcome, this.run.rarity) : -1, resType = resRar >= 0 ? this.run.type : 0;
    this.icon(E.resIcon, resType || g?.type || 0, resType ? 1 : 0.35, resType ? resRar : 0);
    if (done) {
      if (resRar >= 0) set(E.resLabel, rarityWord(L, resRar), RARITY_TEXT[resRar]); else set(E.resLabel, W.doneBoth, "#F07A72");
    } else if (g && g.rarity < 4) set(E.resLabel, fill(W.ifUp, rarityWord(L, g.rarity + 1)), RARITY_TEXT[g.rarity + 1]);
    else set(E.resLabel, W.result, "#8A939A");
    E.pair.forEach((p, k) => {
      const show = g && !busy && !done && g.n > k;
      this.icon(p.icon, show ? g.type : 0, 1, show ? g.rarity : 0);
      set(p.label, k ? W.second : W.first, show ? "#E8E8E8" : "#8A939A");
    });
    const ir = g ? g.rarity : done || busy ? this.run.rarity : -1;
    this.icon(E.ingIcon, ir >= 0 && ir < 4 ? ingotType(ir) : 0);
    if (ir >= 0 && ir < 4) {
      const need = ingotNeed(ir);
      set(E.ingNeed, fill(W.ingots, need, need > 1 && L !== "zh" ? "s" : ""), "#E8E8E8");
      set(E.ingHave, fill(W.carried, this.have[ir]), this.have[ir] >= need ? "#7CC23A" : "#F07A72");
    } else { set(E.ingNeed, ""); set(E.ingHave, ""); }
    // the chance block, or the result
    E.chance.hidden = done; E.result.hidden = !done;
    if (!done) {
      const shown = g || (busy && this.run.type > 0 ? { type: this.run.type, rarity: this.run.rarity, n: 2 } : null);   // (the pair being forged keeps its chance on screen)
      const c = shown ? chance(shown.rarity, this.level) : chance(-1, 0), cx = shown && this.level < LEVEL_MAX ? chance(shown.rarity, this.level + 1) : chance(-1, 0);
      set(E.chanceTitle, W.chance);
      set(E.colNow, c.ok ? fill(W.levelN, this.level) : ""); set(E.colNext, cx.ok ? fill(W.levelN, this.level + 1) : "");
      E.rows.forEach((r, k) => {
        r.sq.style.visibility = c.ok ? "" : "hidden";
        const label = k === 0 ? (shown && shown.rarity < 4 ? fill(W.rowUp, rarityWord(L, shown.rarity + 1)) : "") : k === 1 ? W.rowOne : W.rowBoth;
        set(r.label, c.ok ? label : "", "#E8E8E8");
        const key = ["up", "one", "both"][k];
        set(r.now, c.ok ? pct(c[key], L !== "en" && L !== "zh") : "", ROW_RGB[k]);
        set(r.next, cx.ok ? pct(cx[key], L !== "en" && L !== "zh") : "", "#97A2A9");
      });
      set(E.levelLine, c.ok ? fill(W.levelLine, this.level) : this.list.length ? W.pick : W.noneReady, "#97A2A9");
    } else {
      const o = this.run.outcome;
      const col = o === OUT.up ? RARITY_TEXT[Math.min(4, this.run.rarity + 1)] : o === OUT.both ? "#F07A72" : "#FFAA32";
      set(E.resultLines[0], resultLine(W, L, o, this.runName || "?", this.run.rarity), col);
      const aw = afterWord(o, this.move.state);
      set(E.resultLines[1], aw ? W[aw] : "", aw === "toBag" ? "#7CC23A" : aw === "noRoom" ? "#FFAA32" : "#97A2A9");
      const still = this.list.filter((q) => ready(q, this.have) === READY).slice(0, 2).map((q) => `${this.name(q.type)} ${rarityWord(L, q.rarity)}`);
      set(E.resultLines[2], still.length ? fill(W.still, still.join(", ")) : W.noneReady, still.length ? "#E8E8E8" : "#97A2A9");
    }
    // the bag row
    set(E.bagTitle, W.fromBag); set(E.bagHint, W.only);
    E.slots.forEach((s, k) => {
      const q = this.list[this.page * PER_PAGE + k], rd = q && ready(q, this.have) === READY;
      this.icon(s.icon, q ? q.type : 0, rd ? 1 : 0.4, q ? q.rarity : 0);
      s.count.textContent = q && q.n > 1 ? String(q.n) : "";
      s.b.classList.toggle("on", !!q && !!g && q.type === g.type && q.rarity === g.rarity && !done);
      s.b.classList.toggle("empty", !q);
      s.b.title = q ? `${this.name(q.type)} (${rarityWord(L, q.rarity)})${q.n < 2 ? ` - ${W.notOne}` : q.rarity >= 4 ? ` - ${W.notMax}` : ready(q, this.have) === NOT_INGOTS ? ` - ${fill(W.needIngots, ingotNeed(q.rarity) - this.have[q.rarity], rarityWord(L, q.rarity))}` : ""}` : "";
      s.b.disabled = !q;
    });
    const n = pages(this.list.length);
    E.prev.textContent = W.prev; E.next.textContent = W.next;
    E.prev.disabled = this.page <= 0; E.next.disabled = this.page >= n - 1;
    E.pageTxt.textContent = fill(W.page, this.page + 1, n);
    set(E.leftOut, W.leftOut);
    set(E.msg, busy ? "" : this.msg, "#FFAA32");   // (a message of the forge under way shows with its result)
    // the buttons
    const can = !!g && ready(g, this.have) === READY && !busy;
    E.go.hidden = done; E.again.hidden = !done; E.ok.hidden = !done;
    E.go.textContent = W.forge; E.go.disabled = !can; E.go.classList.toggle("ready", can);
    E.again.textContent = W.again; E.ok.textContent = W.ok;
    E.help.hidden = !this.help;
  }
  // the hammer's blows, the sparks and the result on the stage (world/forge.js animAt says when; the stage's units: the
  // anvil's face at (168, 56), the hammer's grip at (200, 100), the result slot's middle at (150, 24))
  animFrame(now) {
    const E = this.E, runs = this.animRuns(now);
    const hide = (e) => { e.style.opacity = 0; };
    if (!runs) {
      if (!this.animHidden) { E.onAnvil.forEach(hide); hide(E.hammer); hide(E.rise); hide(E.flash); E.glow.forEach(hide); E.sparks.forEach(hide); E.rays.forEach(hide); this.animHidden = true; }
      return;
    }
    this.animHidden = false;
    const t = this.animMs(now), a = animAt(t, this.knownAt), type = this.run.type, rar = this.run.rarity, out = this.run.outcome;
    const fx = 168, fy = 56, sx = a.shake;
    const place = (e, x, y, w, h) => { e.style.left = `${x}px`; e.style.top = `${y}px`; e.style.width = `${w}px`; e.style.height = `${h}px`; };
    const glow = Math.max(0, a.heat * (a.result ? 1 - a.k * 2 : 1));
    const hit = !a.result && a.strike >= 0 && a.sinceStrike < 90 ? 1 - a.sinceStrike / 90 : 0;
    place(E.flash, fx - 32 + sx, fy - 4, 64, 12); E.flash.style.opacity = 0.10 * glow;
    place(E.glow[0], fx - 22 + sx, fy - 2, 44, 8); E.glow[0].style.opacity = 0.14 * glow + 0.10 * hit;
    place(E.glow[1], fx - 11 + sx, fy, 22, 4); E.glow[1].style.opacity = 0.18 * glow + 0.45 * hit;
    const piece = (img, x, y, size, heat, grey, alpha, rarity) => {
      this.icon(img, type, alpha, rarity);
      place(img, x, y, size, size);
      img.style.opacity = alpha;
      img.style.filter = `sepia(${heat}) saturate(${1 + 2 * heat}) hue-rotate(${-10 * heat}deg) grayscale(${grey})`;
    };
    E.onAnvil.forEach((img, k) => {
      let alpha = 1, grey = 0;
      if (a.result) {
        const rises = out === OUT.up || (out === OUT.one && k === 0), breaks = out === OUT.both || (out === OUT.one && k === 1);
        if (rises) alpha = 0; else if (breaks) { grey = Math.min(1, a.k * 3); alpha = 1 - a.k; } else alpha = 1 - a.k;
      }
      piece(img, 146 + 24 * k + sx, 44 - 2 * k, 22, a.result ? a.heat * (1 - a.k) : a.heat, grey, alpha, rar);
    });
    E.pivot.style.left = `${200 + sx}px`; E.pivot.style.top = "100px";
    E.pivot.style.transform = `rotate(${-a.hammer}deg)`;
    E.hammer.style.opacity = a.hammerOn ? 1 : 0;
    E.sparks.forEach((sp, i) => {
      const s = Math.floor(i / 8), j = i % 8;
      let life = 0, x = 0, y = 0, col = "#FFD060";
      if (!a.result && s <= a.strike) {
        const age = t - ANIM.strikes[s];
        if (age < ANIM.sparkMs) {
          const tt = age / 1000, ang = Math.PI * (0.08 + 0.84 * ((j * 5 + s * 3) % 8) / 7), v = 70 + 9 * ((j * 7 + s) % 8);
          x = fx - 6 + Math.cos(ang) * v * tt; y = fy - 6 - Math.sin(ang) * v * tt + 260 * tt * tt;
          life = 1 - age / ANIM.sparkMs; col = life > 0.5 ? "#FFF0B0" : "#FFB040";
        }
      } else if (a.result && s < 2 && (out === OUT.both || (out === OUT.one && s === 0))) {
        const k = out === OUT.one ? 1 : s, d = a.k, px = 146 + 24 * k + 11 + ((j * 13) % 17) - 8;
        x = px + ((j % 3) - 1) * 6 * d; y = 52 - 26 * d - (j % 4) * 3 * d;
        life = 0.8 * (1 - d); col = "#9A9AA0";
      }
      if (life <= 0) { sp.style.opacity = 0; return; }
      const sz = a.result ? 3 + 3 * a.k : life > 0.5 ? 3 : 2;
      place(sp, x, y, sz, sz); sp.style.background = col; sp.style.opacity = life;
    });
    const rising = a.result && (out === OUT.up || out === OUT.one), rr = resultRarity(out, rar);
    if (rising) {
      const e = a.rise * a.rise * (3 - 2 * a.rise), x0 = out === OUT.one ? 146 : 158;
      if (a.rise < 1) piece(E.rise, x0 + (134 - x0) * e, 44 + (8 - 44) * e, 22 + 10 * e, 1 - e, 0, 1, rr);
      else piece(E.rise, 134, 8, 32, 0, 0, 1, rr);
    } else hide(E.rise);
    const kb = a.result ? (a.k * ANIM.tailMs - ANIM.riseMs) / (ANIM.tailMs - ANIM.riseMs) : -1;
    E.rays.forEach((ray, i) => {
      if (!rising || kb < 0) { hide(ray); return; }
      const ang = i * Math.PI / 6, r = 20 + 16 * kb;
      place(ray, 150 + Math.cos(ang) * r - 1.5, 24 + Math.sin(ang) * r - 1.5, 3, 3);
      ray.style.background = RARITY_TEXT[rr >= 0 && rr < 5 ? rr : 0]; ray.style.opacity = 1 - kb * 0.8;
    });
  }

  // (the tests and the sandbox read the state)
  state() {
    return { open: this.open, anvil: this.anvil, level: this.level, page: this.page, sel: this.sel && { type: this.sel.type, rarity: this.sel.rarity },
      help: this.help, ingots: this.have, run: { state: this.run.state, outcome: this.run.outcome, rarity: this.run.rarity, keep: this.run.keep, other: this.run.other },
      move: this.move.state, msg: this.msg, groups: this.list.map((g, row) => ({ row, type: g.type, rarity: g.rarity, n: g.n, ready: ready(g, this.have), ids: g.pieces.map((p) => p.itemId) })) };
  }
}
