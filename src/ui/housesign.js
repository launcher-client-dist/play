// Looking at a house's sign from the world (world/houses.js has the rules): a click, a right-click or a tap on a sign looks
// at it from where we stand when it is within reach, else walks toward it first (the page's own route) and looks when the
// walk ends beside it, as the desktop's right-click does from its spot. The server decides: out of reach it answers a line
// (shown in the chat) and no sign window opens. A sign hangs beside its house's door: a click on the sign's own cube is the
// sign's; one that only falls near it leaves a door under the pointer its own click (`yields`).
import { signAt, signsNear, inReach, REACH, SIGN_PX } from "../world/houses.js";
import { lookHouseSign } from "../net/houserecs.js";
import { freeWindow } from "../world/items.js";
import { corners } from "../world/path.js";

import { wordsFor } from "./words.js";
export const ARRIVE_MS = 12000;   // a walk that has not arrived by then is given up

export const WORDS = {
  pt: { noWay: "Sem caminho até a placa" },
  en: { noWay: "No way to the sign" },
  es: { noWay: "No hay camino al letrero" },
  zh: { noWay: "无法到达告示牌" },
};

export class HouseSign {
  // view: view/scene.js; s: the GameSession; routeTo(from, {x, z, y}) -> {path, x, z, y} | null; follower: the PathFollower
  // yields(x, y): something else under the point takes a click that is only near a sign (a house's door)
  constructor({ view, s, routeTo, follower, say = () => {}, lang = "pt", yields = () => false }) {
    Object.assign(this, { view, s, routeTo, follower, say, yields });
    this.W = wordsFor(WORDS, lang);
    this.pending = null;   // {sign, at}: walking to look at that sign
    this.sent = [];        // (the tests read the requests sent)
    view.canvas.addEventListener("contextmenu", (ev) => { if (this.signUnder(ev.clientX, ev.clientY)) { ev.preventDefault(); this.click(ev.clientX, ev.clientY); } });
  }
  me() { return this.s.walker.predicted() || this.s.world.pos; }

  // the sign under a screen point: the ground's hit inside a sign's cube, else a sign's centre within SIGN_PX
  signUnder(x, y) {
    const me = this.me();
    if (!me) return null;
    const hit = this.view.pick(x, y);
    const c = hit && signAt(hit);
    if (c) return c;
    if (this.yields(x, y)) return null;
    let best = null, bestD = SIGN_PX;
    for (const sg of signsNear(me, 14)) {
      const p = this.view.project(sg[1], sg[2] - 0.5, sg[3]);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = sg; }
    }
    return best;
  }
  // a click or a tap on the world: a sign -> look at it (true), else false (the page's own click goes on)
  click(x, y) {
    const sign = this.signUnder(x, y);
    if (!sign) return false;
    this.look(sign);
    return true;
  }
  // look at once from within reach, else walk next to it first
  look(sign) {
    const me = this.me();
    if (me && inReach(me, sign, REACH)) {
      this.pending = null;
      this.send(lookHouseSign(sign[0], sign, freeWindow(this.s.world.windows)));
      return "look";
    }
    const route = me && this.routeTo(me, { x: sign[1], z: sign[3], y: sign[2] });
    if (!route) { this.say(this.W.noWay); return null; }
    if (route.path.length) this.follower.go(corners(route.path));
    this.pending = { sign, at: performance.now() };
    return "walk";
  }
  send(rec) { this.sent.push(rec); this.s.conn.send([rec]); }

  // each frame: a walk that ended (nothing on its way) looks at the sign when it stands within reach; one that ended short
  // or took too long is given up
  tick(now) {
    const p = this.pending;
    if (!p) return;
    const me = this.me();
    if (me && inReach(me, p.sign, REACH - 0.5) && !this.follower.active) { this.pending = null; this.send(lookHouseSign(p.sign[0], p.sign, freeWindow(this.s.world.windows))); }
    else if (!this.follower.active && now - p.at > 1500) { this.pending = null; this.say(this.W.noWay); }
    else if (now - p.at > ARRIVE_MS) { this.pending = null; this.say(this.W.noWay); }
  }
  // another walk (a click on the ground, the keys, a finger) drops a pending look
  cancel() { this.pending = null; }
}
