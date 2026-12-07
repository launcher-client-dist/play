// Using a crafting prop from the world (world/craft.js has the rules): a right click on a fire, a well or a cauldron (the
// desktop's gesture), or a tap on one close by on a touch screen, sends the prop's right click; the server cooks, burns or
// fills what is in the hands, and says so. A tap farther away stays the ordinary walk. The drops (an item on a fire, a pan,
// an anvil, a rune table, or on another item) are the bag's own drag and its "choose where" pick, which already end on a
// map cell (ui/inventory.js, ui/itemsheet.js): nothing more is needed for them.
import { propAt, propsNear, propRequest, REACH } from "../world/craft.js";
import { hintLines, craftHint } from "../world/hints.js";

export const PROP_PX = 30;   // a press this near a prop's centre on the screen is on the prop

export class CraftUse {
  // view: view/scene.js; s: the GameSession; skip([x, y, z, type]): a prop another handler uses (a tagged well: its
  // click carries its tag, ui/propuse.js)
  constructor({ view, s, skip = () => false }) {
    Object.assign(this, { view, s, skip });
    this.sent = [];   // (the tests read the requests sent)
    view.canvas.addEventListener("contextmenu", (ev) => { if (this.propUnder(ev.clientX, ev.clientY)) { ev.preventDefault(); this.use(ev.clientX, ev.clientY, true); } });
  }
  me() { return this.s.walker.predicted() || this.s.world.pos; }
  // the prop under a screen point: the ground's hit inside a prop's cube, else a prop's centre within PROP_PX
  propUnder(x, y) {
    const me = this.me();
    if (!me) return null;
    const hit = this.view.pick(x, y);
    const c = hit && propAt(hit);
    if (c) return this.skip(c) ? null : c;
    let best = null, bestD = PROP_PX;
    for (const p of propsNear(me, 14)) {
      if (this.skip(p)) continue;
      const q = this.view.project(p[0], p[1] - 0.5, p[2]);
      const d = Math.hypot(q.x - x, q.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }
  // the hint the desktop shows by the mouse over a crafting prop (world/hints.js): a fire cooks, a well or a cauldron
  // fills. -> {key, lines} (ui/tooltip.js draws them) or null; nothing is looked for with no such prop near
  tipAt(x, y, lang = "en") {
    const me = this.me();
    if (!me || !propsNear(me, 14).length) return null;
    const hit = this.view.pick(x, y);
    const p = hit && propAt(hit);   // (the prop itself under the mouse: no near miss)
    const key = p && !this.skip(p) ? craftHint(p[3]) : null;
    return key ? { key: `craft:${p[0]},${p[1]},${p[2]}`, lines: hintLines(key, lang) } : null;
  }
  // a right click (desktop) or a tap (touch) on a prop: its right click -> true; else false (the page's own click goes on)
  use(x, y, right = false) {
    const prop = this.propUnder(x, y);
    if (!prop) return false;
    const me = this.me();
    if (!right && me && Math.hypot(prop[0] - me.x, prop[2] - me.z) > REACH) return false;   // (a tap far away: the walk)
    const rec = propRequest(prop, this.s.world.windows);
    this.sent.push(rec);
    this.s.conn.send([rec]);
    return true;
  }
}
