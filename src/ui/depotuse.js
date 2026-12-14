// Using a depot from the world (world/depot.js has the rules): a click, a right-click or a tap on a depot chest walks to
// the chest's spot (the page's own route) and opens it there, as the desktop does with its right-click from the spot;
// and the "Depot" button, shown while a depot is near, walks to the nearest one and opens it. The server decides: off
// its spot it answers a line (shown in the chat) and nothing opens.
import { chestAt, chestsNear, spotsFor, nearestDepot, onSpot, openRequest, isDepotWindow, SPOT_SLACK } from "../world/depot.js";
import { corners } from "../world/path.js";
import { hintLines } from "../world/hints.js";

import { wordsFor } from "./words.js";
export const CHEST_PX = 30;        // a press this near a chest's centre on the screen is on the chest
export const NEAR_BUTTON = 30;     // the Depot button shows with a depot this near (cells: the loaded ground around us)
export const ARRIVE_MS = 15000;    // a walk to a spot that has not arrived by then is given up
export const CENTRE = 0.2;         // the last steps to a spot end this near its centre

export const WORDS = {
  pt: { button: "Depósito", title: "Ir ao depósito mais perto", noWay: "Sem caminho até o depósito", none: "Nenhum depósito perto" },
  en: { button: "Depot", title: "Walk to the nearest depot", noWay: "No way to the depot", none: "No depot nearby" },
  es: { button: "Depósito", title: "Ir al depósito más cercano", noWay: "No hay camino al depósito", none: "No hay un depósito cerca" },
  zh: { button: "仓库", title: "走到最近的仓库", noWay: "无法到达仓库", none: "附近没有仓库" },
};

export class DepotUse {
  // view: view/scene.js; s: the GameSession; routeTo(from, {x, z, y}) -> {path, x, z, y} | null (app.js's); follower: the
  // PathFollower; say(text): a short status line; root: the world's element (the button goes in it)
  constructor({ view, s, routeTo, follower, say = () => {}, root = null, lang = "pt" }) {
    Object.assign(this, { view, s, routeTo, follower, say });
    this.W = wordsFor(WORDS, lang);
    this.pending = null;   // {chest, spot, at}: walking to a spot to open that chest
    this.sent = [];        // (the tests read the requests sent)
    this.onOpen = null;    // called when an open is sent (ui/market.js: the Market opens on its Depot tab with the depot)
    view.canvas.addEventListener("contextmenu", (ev) => { if (this.chestUnder(ev.clientX, ev.clientY)) { ev.preventDefault(); this.click(ev.clientX, ev.clientY); } });
    if (root) {
      this.button = document.createElement("button");
      this.button.type = "button";
      this.button.className = "depot-go og-btn og-btn-small og-outline";
      this.button.textContent = this.W.button;
      this.button.title = this.W.title;
      this.button.hidden = true;
      this.button.onclick = () => this.goNearest();
      (root.querySelector?.(".toolbar") || root).append(this.button);   // (the top bar; a phone: the side column, ui/dock.js)
    }
  }

  me() { return this.s.walker.predicted() || this.s.world.pos; }
  open() { return [...this.s.world.windows.values()].some(isDepotWindow); }

  // the chest under a screen point: the ground's hit inside a chest's cube, else a chest's centre within CHEST_PX
  chestUnder(x, y) {
    const me = this.me();
    if (!me) return null;
    const hit = this.view.pick(x, y);
    const c = hit && chestAt(hit);
    if (c) return c;
    let best = null, bestD = CHEST_PX;
    for (const ch of chestsNear(me, 14)) {
      const p = this.view.project(ch[0], ch[1] - 0.5, ch[2]);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = ch; }
    }
    return best;
  }
  // the hint the desktop shows by the mouse over a depot's chest (world/hints.js) -> {key, lines} or null
  tipAt(x, y, lang = "en") {
    const me = this.me();
    if (!me || !chestsNear(me, 14).length) return null;
    const c = this.chestUnder(x, y);   // (as a press finds it)
    return c ? { key: `depot:${c[0]},${c[1]},${c[2]}`, lines: hintLines("depot", lang), titled: true } : null;
  }
  // a click or a tap on the world: a chest -> use it (true), else false (the page's own click goes on)
  click(x, y) {
    const chest = this.chestUnder(x, y);
    if (!chest) return false;
    this.use(chest);
    return true;
  }
  // open the chest: at once from one of its spots, else walk to its nearest spot first
  use(chest) {
    const pos = this.s.world.pos;
    if (onSpot(pos) && spotsFor(chest).some((s) => Math.abs(s[0] - pos.x) <= 1.5 && Math.abs(s[2] - pos.z) <= 1.5)) {
      this.pending = null;
      this.send(openRequest(chest, this.s.world.windows));
      return "open";
    }
    const me = this.me();
    const spots = spotsFor(chest).sort((a, b) => Math.hypot(a[0] - me.x, a[2] - me.z) - Math.hypot(b[0] - me.x, b[2] - me.z));
    for (const sp of spots) {
      const route = this.routeTo(me, { x: sp[0], z: sp[2], y: sp[1] });
      if (route && route.x === sp[0] && route.z === sp[2]) {
        if (route.path.length) this.follower.go(corners(route.path));
        this.pending = { chest, spot: sp, at: performance.now() };
        this.view.mark({ x: sp[0], y: sp[1] - 0.8, z: sp[2] });
        return "walk";
      }
    }
    this.say(this.W.noWay);
    return null;
  }
  // the Depot button: the nearest depot within the ground around us
  goNearest() {
    const me = this.me();
    const near = me && nearestDepot(me, NEAR_BUTTON);
    if (!near) { this.say(this.W.none); return null; }
    return this.use(near.chest);
  }
  send(rec) { this.sent.push(rec); this.s.conn.send([rec]); this.onOpen?.(); }

  // each frame: a walk that reached its spot (the server's own position on it, nothing still on its way) opens the
  // depot; the button shows while a depot is near and none is open
  tick(now) {
    const p = this.pending;
    if (p) {
      const pos = this.s.world.pos;
      // the route ends as soon as we are inside the spot's cell (its edge is the server's own slack, 0.5): the last
      // steps go on to the cell's centre, so the server's position is well on the spot
      const me = this.me(), dx = p.spot[0] - (me?.x ?? 0), dz = p.spot[2] - (me?.z ?? 0), d = Math.hypot(dx, dz);
      const centred = d <= CENTRE;
      if (!this.follower.active && me && d < 1.5) this.s.walker.setDir(centred ? 0 : dx / d, centred ? 0 : dz / d);
      if (centred && onSpot(pos, SPOT_SLACK - 0.1) && !this.follower.active && !(this.s.walker.inFlight || []).length) {
        this.pending = null;
        this.view.mark(null);
        this.send(openRequest(p.chest, this.s.world.windows));
      } else if (!this.follower.active && now - p.at > 1500 && d >= 1.5) {
        // the walk ended short of the spot (a refused step, another click): one more route, else give up
        if (!p.retried) { p.retried = true; p.at = now; this.use(p.chest); if (this.pending) this.pending.retried = true; }
        else { this.pending = null; this.say(this.W.noWay); }
      } else if (now - p.at > ARRIVE_MS) { this.pending = null; this.say(this.W.noWay); }
    }
    if (this.button && (!this.lastCheck || now - this.lastCheck > 500)) {
      this.lastCheck = now;
      const me = this.me();
      this.button.hidden = !me || this.open() || !nearestDepot(me, NEAR_BUTTON);
    }
  }
  // another walk (a click on the ground, the keys, a finger) drops a pending open
  cancel() { if (this.pending) { this.pending = null; this.view.mark(null); } }
}
