// Using the map's props from the world (world/props.js and world/links.js have the rules): a right click (a mouse) or a
// tap (a finger) on a door, a chest, a ladder, a rope post, a hole, a portal, a tagged well or a lever uses it from where
// we stand when it is within reach, else walks next to it first (the page's own route) and uses it when the walk ends
// there, as the desktop's right click does. A door is used from the cell in front of it on our side; the side is read
// when the click goes out, after the walk. A ladder is used at the end we stand at. A one-way prop warns once first.
// The server decides and says why not in the chat.
import { doorAt, doorsNear, doorFront, doorRequest, doorInReach, chestAt, chestsNear, chestRequest,
  chestInReach, PROP_PX, REACH } from "../world/props.js";
import { linkAt, linksNear, linkRequest, linkInReach, linkTarget, ladderAt, laddersNear, ladderEnd, ladderTag,
  ladderOneWay, ladderRequest, ladderInReach, standAt, FLAG, OneWayWarnings } from "../world/links.js";
import { corners } from "../world/path.js";
import { wordsFor } from "./words.js";

export const ARRIVE_MS = 12000;   // a walk that has not arrived by then is given up
export const TAP_PX = 18;         // a finger: this near a prop's centre (a tap on the ground beside it stays a walk)

export const WORDS = {
  pt: { noWay: "Sem caminho até lá", oneWay: "Você tem um mau pressentimento sobre isso.", slippery: "A escada está escorregadia." },
  en: { noWay: "No way there", oneWay: "You have a bad feeling about this.", slippery: "The ladder is slippery." },
  es: { noWay: "No hay camino hasta allí", oneWay: "Tienes un mal presentimiento sobre esto.", slippery: "La escalera está resbaladiza." },
};

export class PropUse {
  // view: view/scene.js; s: the GameSession; routeTo(from, {x, z, y}) -> {path, x, z, y} | null; follower: the PathFollower
  // signAt(x, y): a house's sign takes the right click there (ui/housesign.js), so the house's door beside it does not
  constructor({ view, s, routeTo, follower, say = () => {}, lang = "pt", busy = () => false, warnings = new OneWayWarnings(), onLink = () => {}, signAt = () => false }) {
    Object.assign(this, { view, s, routeTo, follower, say, busy, warnings, onLink, signAt });
    this.W = wordsFor(WORDS, lang);
    this.pending = null;   // {prop, at}: walking to use it
    this.sent = [];        // (the tests read the requests sent)
    view.canvas.addEventListener("contextmenu", (ev) => {
      if (this.busy(ev)) return;
      const prop = this.propUnder(ev.clientX, ev.clientY, PROP_PX);
      if (!prop) return;
      if (prop.kind === "door" && prop.door.house && this.signAt(ev.clientX, ev.clientY)) return;
      ev.preventDefault();
      this.use(prop);
    });
  }
  me() { return this.s.walker.predicted() || this.s.world.pos; }

  // the prop under a screen point: the hit inside one's cells, else the nearest centre within `px`;
  // {kind: "door", door, cell} | {kind: "chest", chest} | {kind: "link", link} | {kind: "ladder", ladder, hitY} | null
  propUnder(x, y, px = PROP_PX) {
    const me = this.me();
    if (!me) return null;
    const hit = this.view.pick(x, y);
    if (hit) {
      const d = doorAt(hit);
      if (d) return { kind: "door", ...d };
      const c = chestAt(hit);
      if (c) return { kind: "chest", chest: c };
      const l = linkAt(hit);
      if (l) return { kind: "link", link: l };
      const lad = ladderAt(hit);
      if (lad) return { kind: "ladder", ladder: lad, hitY: hit.y };
    }
    let best = null, bestD = px;
    for (const d of doorsNear(me, 14)) for (const cell of d.cells) {
      const q = this.view.project(cell[0], d.y + 1, cell[1]);
      let dd = Math.hypot(q.x - x, q.y - y);
      // (a house's door: anywhere along its height, not only its middle; the floor before it stays a walk)
      if (d.house) for (const up of [0.4, 0.7, 1.3, 1.6]) { const t = this.view.project(cell[0], d.y + up, cell[1]); dd = Math.min(dd, Math.hypot(t.x - x, t.y - y)); }
      if (dd < bestD) { bestD = dd; best = { kind: "door", door: d, cell }; }
    }
    for (const c of chestsNear(me, 14)) {
      const q = this.view.project(c[0], c[1] - 0.5, c[2]);
      const dd = Math.hypot(q.x - x, q.y - y);
      if (dd < bestD) { bestD = dd; best = { kind: "chest", chest: c }; }
    }
    for (const l of linksNear(me, 14)) {
      const q = this.view.project(l.x, l.y - 0.5, l.z);
      const dd = Math.hypot(q.x - x, q.y - y);
      if (dd < bestD) { bestD = dd; best = { kind: "link", link: l }; }
    }
    for (const lad of laddersNear(me, 14)) for (const end of ["top", "bottom"]) {
      const hy = standAt(lad, end) + 0.7;   // (the rungs a cube above where one stands at that end)
      const q = this.view.project(lad.x, hy, lad.z);
      const dd = Math.hypot(q.x - x, q.y - y);
      if (dd < bestD) { bestD = dd; best = { kind: "ladder", ladder: lad, hitY: hy }; }
    }
    return best;
  }
  // a house's door under a screen point (a hit in its cell, else its centre within `px`), or null: it keeps its own click
  // where a house's sign hangs beside it (ui/housesign.js asks)
  houseDoorUnder(x, y, px = TAP_PX) {
    const prop = this.propUnder(x, y, px);
    return prop && prop.kind === "door" && prop.door.house ? prop : null;
  }
  // a tap on the world (a finger): a door, a quest chest or a world link -> use it (true), walking there first when far; a plain
  // container (a barrel, a sack, a box, a chest with no quest) only when already within reach; else false (the page's
  // own tap goes on: a plain walk)
  tap(x, y) {
    const prop = this.propUnder(x, y, TAP_PX);
    if (!prop) return false;
    if (prop.kind === "chest" && !prop.chest[4]) {
      const me = this.me();
      if (!me || !this.inReach(prop, me)) return false;
    }
    this.use(prop);
    return true;
  }
  // (half a cell inside the server's reach: the position here is the predicted one, a step ahead of the server's)
  inReach(prop, me) {
    const r = REACH - 0.5;
    switch (prop.kind) {
      case "door": return doorInReach(prop.door, me, r);
      case "chest": return chestInReach(prop.chest, me, r);
      case "link": return linkInReach(prop.link, me, r);
      default: return ladderInReach(prop.ladder, prop.end, me, r);
    }
  }
  request(prop, me) {
    const w = this.s.world.windows;
    switch (prop.kind) {
      case "door": return doorRequest(prop.door, prop.cell, me, w);
      case "chest": return chestRequest(prop.chest, w);
      case "link": return linkRequest(prop.link, w);
      default: return ladderRequest(prop.ladder, prop.end, w);
    }
  }
  // where the walk ends before the use
  target(prop, me) {
    switch (prop.kind) {
      case "door": return doorFront(prop.door, prop.cell, me);
      case "chest": return { x: prop.chest[0], z: prop.chest[2], y: prop.chest[1] - 0.2 };
      case "link": return linkTarget(prop.link, me);
      default: return { x: prop.ladder.x, z: prop.ladder.z, y: standAt(prop.ladder, prop.end) };
    }
  }
  // a link's or a ladder's own checks before anything goes (the desktop's, local): a ladder's end with no tag is only
  // slippery; a one-way prop warns the first time. "stop": the click ends there.
  firstChecks(prop, me) {
    if (prop.kind === "ladder") {
      prop.end ||= ladderEnd(prop.ladder, me, prop.hitY);
      const tag = ladderTag(prop.ladder, prop.end);
      if (!tag) { this.say(this.W.slippery); return "stop"; }
      if (ladderOneWay(prop.ladder, prop.end) && this.warnings.first(tag)) { this.say(this.W.oneWay); return "stop"; }
    }
    if (prop.kind === "link" && prop.link.flags & FLAG.oneWay && this.warnings.first(prop.link.tag)) { this.say(this.W.oneWay); return "stop"; }
    return null;
  }
  // use it at once from within reach (a door: from its front cell or beside it), else walk there first
  use(prop) {
    const me = this.me();
    if (!me) return null;
    if (!prop.checked) {
      if (this.firstChecks(prop, me) === "stop") { this.pending = null; return "warned"; }
      prop.checked = true;
    }
    if (this.inReach(prop, me) && (prop.kind !== "door" || this.atDoor(prop, me))) {
      this.pending = null;
      this.go(prop, me);
      return "use";
    }
    const t = this.target(prop, me);
    const route = this.routeTo(me, t);
    if (!route) { this.say(this.W.noWay); return null; }
    if (route.path.length) this.follower.go(corners(route.path));
    this.pending = { prop, at: performance.now() };
    return "walk";
  }
  // a door is used from next to it (within 1.5 cells of a leaf), so the side we stand on is clear
  atDoor(prop, me) { return prop.door.cells.some(([x, z]) => Math.max(Math.abs(x - me.x), Math.abs(z - me.z)) <= 1.5); }
  // standing clearly on one side of a door (half a cell or more off its line): the side the click names is ours
  sideClear(prop, me) { const [cx, cz] = prop.cell; return prop.door.axis === "x" ? Math.abs(cx - me.x) >= 0.5 : Math.abs(cz - me.z) >= 0.5; }
  send(rec) { this.sent.push(rec); this.s.conn.send([rec]); }
  // the click goes; a link's or a ladder's also asks for a fresh look at the links' index (world/links.js: a release may
  // have moved them; it reads at most once a minute)
  go(prop, me) {
    this.send(this.request(prop, me));
    if (prop.kind === "link" || prop.kind === "ladder") this.onLink();
  }

  // each frame: a walk that ended within reach uses the prop (a walk stopped short by someone in the way too, when the
  // server takes the click from there: a door from either side's clear ground); one that stopped out of reach is planned
  // again once, then given up; one that takes too long is given up
  tick(now) {
    const p = this.pending;
    if (!p) return;
    const me = this.me();
    const ready = me && !this.follower.active && this.inReach(p.prop, me) && (p.prop.kind !== "door" || this.sideClear(p.prop, me));
    if (ready) { this.pending = null; this.go(p.prop, me); }
    else if (!this.follower.active && now - p.at > 1500) {
      this.pending = null;
      if (p.retried) { this.say(this.W.noWay); return; }
      if (this.use(p.prop) === "walk") this.pending.retried = true;   // (from where we stopped; "use": sent at once)
    }
    else if (now - p.at > ARRIVE_MS) { this.pending = null; this.say(this.W.noWay); }
  }
  // another walk (a click on the ground, the keys, a finger) drops a pending use
  cancel() { this.pending = null; }
}
