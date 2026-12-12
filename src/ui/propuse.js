// Using the map's props from the world (world/props.js and world/links.js have the rules): a right click (a mouse) or a
// tap (a finger) on a door, a chest, a ladder, a rope post, a hole, a portal, a temple's portal, a tagged well or a lever uses it from where
// we stand when it is within reach, else walks next to it first (the page's own route) and uses it when the walk ends
// there, as the desktop's right click does. A door is used from the cell in front of it on our side; the side is read
// when the click goes out, after the walk. A ladder is used at the end we stand at. A one-way prop warns once first.
// The server decides and says why not in the chat.
import { doorsNear, doorFront, doorRequest, doorInReach, chestsNear, chestRequest,
  chestInReach, PROP_PX, REACH, chestEntry, doorEntry, linkEntry, propOnLine } from "../world/props.js";
import { linksNear, linkRequest, linkInReach, linkTarget, ladderAt, laddersNear, ladderEnd, ladderTag,
  ladderOneWay, ladderRequest, ladderInReach, standAt, FLAG, OneWayWarnings, templesNear, isTemple } from "../world/links.js";
import { signsNear, signLines, signInReach, SIGN, SIGN_REACH } from "../world/signs.js";
import { hintLines, linkHint } from "../world/hints.js";
import { corners } from "../world/path.js";
import { wordsFor } from "./words.js";

export const ARRIVE_MS = 12000;   // a walk that has not arrived by then is given up
export const TAP_PX = 18;         // a finger: this near a ladder's rungs (a tap on the ground beside it stays a walk)
export const CHEST_NEXT = 1.5;    // a chest opens from this near (flat), on a short route: next to it, not through a wall

export const WORDS = {
  pt: { noWay: "Sem caminho até lá", oneWay: "Você tem um mau pressentimento sobre isso.", slippery: "A escada está escorregadia.",
    setSpawn: "[clique direito para definir novo ponto de ressurgimento]" },
  en: { noWay: "No way there", oneWay: "You have a bad feeling about this.", slippery: "The ladder is slippery.",
    setSpawn: "[right-click to set new spawn point]" },
  es: { noWay: "No hay camino hasta allí", oneWay: "Tienes un mal presentimiento sobre esto.", slippery: "La escalera está resbaladiza.",
    setSpawn: "[clic derecho para fijar un nuevo punto de reaparición]" },
  zh: { noWay: "无法到达那里", oneWay: "你对此有种不祥的预感。", slippery: "梯子很滑。",
    setSpawn: "[右键设为新的出生点]" },
};
export const TIP_RGB = "#DAE0EA";   // the desktop's colour for a prop's hint line

export class PropUse {
  // view: view/scene.js; s: the GameSession; routeTo(from, {x, z, y}) -> {path, x, z, y} | null; follower: the PathFollower
  // signAt(x, y): a house's sign takes the right click there (ui/housesign.js), so the house's door beside it does not
  // onSign(sign): a map sign's right click from next to it (world/signs.js: the place goes on the player's map)
  constructor({ view, s, routeTo, follower, say = () => {}, lang = "pt", busy = () => false, warnings = new OneWayWarnings(), onLink = () => {}, signAt = () => false, onSign = () => {} }) {
    Object.assign(this, { view, s, routeTo, follower, say, busy, warnings, onLink, signAt, onSign, lang });
    this.W = wordsFor(WORDS, lang);
    this.pending = null;   // {prop, at}: walking to use it
    this.sent = [];        // (the tests read the requests sent)
    view.canvas.addEventListener("contextmenu", (ev) => {
      if (this.busy(ev)) return;
      const prop = this.propUnder(ev.clientX, ev.clientY, PROP_PX);
      if (!prop) return;
      if (prop.kind === "sign" && prop.sign.kind !== SIGN) return;   // (a tombstone is only read)
      if (prop.kind === "door" && prop.door.house && this.signAt(ev.clientX, ev.clientY)) return;
      ev.preventDefault();
      this.use(prop);
    });
  }
  me() { return this.s.walker.predicted() || this.s.world.pos; }

  // the prop under a screen point, as the desktop takes a press: the first prop's cube the line of sight meets, unless
  // something drawn stands in front of it (world/props.js propOnLine); a ladder: a hit on it, else its rungs within `px`;
  // {kind: "door", door, cell} | {kind: "chest", chest} | {kind: "link", link} | {kind: "ladder", ladder, hitY} | null
  // finger: a tap. A house's door then also takes a tap within `px` of its leaf anywhere along its height (a finger is
  // wider than a pointer, and the door stands beside its sign)
  propUnder(x, y, px = PROP_PX, finger = false) {
    const me = this.me();
    if (!me) return null;
    const hit = this.view.pick(x, y);
    const line = this.view.sightLine?.(x, y);
    if (line) {
      const entries = [];
      for (const d of doorsNear(me, 14)) for (const cell of d.cells) entries.push(doorEntry(d, cell));
      for (const c of chestsNear(me, 14)) entries.push(chestEntry(c));
      for (const l of linksNear(me, 14)) entries.push(linkEntry(l));
      for (const l of templesNear(me, 14)) entries.push(linkEntry(l));   // (a temple's portal: the same click, it sets the spawn point)
      for (const g of signsNear(me, 14)) entries.push({ ...linkEntry(g), prop: { kind: "sign", sign: g } });   // (a sign or a tombstone: its words by the mouse)
      const prop = propOnLine(line, hit, entries);
      if (prop) return { ...prop };
    }
    if (hit) {
      const lad = ladderAt(hit);
      if (lad) return { kind: "ladder", ladder: lad, hitY: hit.y };
    }
    let best = null, bestD = px;
    if (finger) for (const d of doorsNear(me, 14)) {
      if (!d.house) continue;
      for (const cell of d.cells) for (const up of [0.4, 0.7, 1, 1.3, 1.6]) {
        const q = this.view.project(cell[0], d.y + up, cell[1]);
        const dd = Math.hypot(q.x - x, q.y - y);
        if (dd < bestD) { bestD = dd; best = { kind: "door", door: d, cell }; }
      }
    }
    for (const lad of laddersNear(me, 14)) for (const end of ["top", "bottom"]) {
      const hy = standAt(lad, end) + 0.7;   // (the rungs a cube above where one stands at that end)
      const q = this.view.project(lad.x, hy, lad.z);
      const dd = Math.hypot(q.x - x, q.y - y);
      if (dd < bestD) { bestD = dd; best = { kind: "ladder", ladder: lad, hitY: hy }; }
    }
    return best;
  }
  // the hint the desktop shows by the mouse over a prop (world/hints.js: a ladder, a rope post, a hole, a lever, a
  // portal, a door, a chest; a temple's portal; world/signs.js: a sign or a tombstone), the game's own words. -> {key, lines: [{parts: [{text, color}]}]} (ui/tooltip.js draws them) or null. Nothing is looked for while no
  // such prop stands near us.
  tipAt(x, y) {
    const me = this.me();
    if (!me) return null;
    const prop = this.propUnder(x, y, PROP_PX);   // (as a press finds it: a ladder's rungs within reach of the pointer)
    if (!prop) return null;
    const L = this.lang;
    switch (prop.kind) {
      case "sign": return { key: `sign:${prop.sign.x},${prop.sign.y},${prop.sign.z}`, lines: signLines(prop.sign, L), titled: true };
      case "link": {
        const h = linkHint(prop.link), l = prop.link;
        return { key: isTemple(l) ? `temple:${l.tag}` : `link:${l.tag}:${l.x},${l.z}`, lines: hintLines(h.key, L, h.oneWay) };
      }
      case "ladder": {   // (the end under the mouse: a one-way ladder's top says so)
        const end = Math.abs(prop.hitY - standAt(prop.ladder, "top")) <= Math.abs(prop.hitY - standAt(prop.ladder, "bottom")) ? "top" : "bottom";
        return { key: `ladder:${prop.ladder.x},${prop.ladder.z}:${end}`, lines: hintLines("interact", L, ladderOneWay(prop.ladder, end)) };
      }
      case "door": return { key: `door:${prop.cell[0]},${prop.cell[1]}`, lines: hintLines("interact", L) };
      case "chest": return { key: `chest:${prop.chest[0]},${prop.chest[1]},${prop.chest[2]}`, lines: hintLines("open", L) };
      default: return null;
    }
  }
  // a house's door under a screen point (a hit in its cell, else its centre within `px`), or null: it keeps its own click
  // where a house's sign hangs beside it (ui/housesign.js asks)
  houseDoorUnder(x, y, px = TAP_PX) {
    const prop = this.propUnder(x, y, px, true);
    return prop && prop.kind === "door" && prop.door.house ? prop : null;
  }
  // a tap on the world (a finger): a door, a quest chest or a world link -> use it (true), walking there first when far; a plain
  // container (a barrel, a sack, a box, a chest with no quest) only when already within reach; else false (the page's
  // own tap goes on: a plain walk)
  tap(x, y) {
    const prop = this.propUnder(x, y, TAP_PX, true);
    if (!prop || prop.kind === "sign") return false;   // (a sign is the mouse's: a finger's tap there stays a walk)
    if (prop.kind === "chest" && !prop.chest[4]) {
      const me = this.me();
      if (!me || !this.inReach(prop, me)) return false;
    }
    this.use(prop);
    return true;
  }
  // (half a cell inside the server's reach: the position here is the predicted one, a step ahead of the server's)
  // walked: at the end of the walk to it (a sign's walk ends against the sign itself, a little short of its cell)
  inReach(prop, me, walked = false) {
    const r = REACH - 0.5;
    switch (prop.kind) {
      case "door": return doorInReach(prop.door, me, r);
      case "chest": return this.chestNext(prop, me, walked);
      case "link": return linkInReach(prop.link, me, r);
      case "sign": return signInReach(prop.sign, me, walked ? SIGN_REACH + 0.6 : SIGN_REACH);
      default: return ladderInReach(prop.ladder, prop.end, me, r);
    }
  }
  // a chest opens only from next to it with nothing in between, as the desktop's: within CHEST_NEXT cells flat and the
  // page's own route to it a step or two long (a chest behind a wall is walked to, never opened through the wall)
  chestNext(prop, me, walked = false) {
    const [x, y, z] = prop.chest;
    if (!chestInReach(prop.chest, me, REACH - 0.5)) return false;
    if (Math.hypot(me.x - x, me.z - z) > CHEST_NEXT + (walked ? 0.3 : 0)) return false;
    const r = this.routeTo(me, { x, z, y: y - 0.2 });
    return !!r && r.path.length <= 2 && Math.hypot(r.x - x, r.z - z) <= CHEST_NEXT + 0.3;
  }
  request(prop, me) {
    const w = this.s.world.windows;
    switch (prop.kind) {
      case "door": return doorRequest(prop.door, prop.cell, me, w);
      case "chest": {   // (the chest pressed last: whether it was a quest chest the player did not hold yet, for its lid: world/lids.js stayOpen)
        const [x, y, z, , tag] = prop.chest, world = this.s.world;
        world.lastChest = { x, y: y - 0.5, z, tag: tag || 0, held: !!tag && !!world.quests?.has(tag) };
        return chestRequest(prop.chest, w);
      }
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
      case "sign": return { x: prop.sign.x, z: prop.sign.z, y: prop.sign.y - 0.2 };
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
    if (prop.kind === "sign") { this.onSign(prop.sign); return; }   // (the page's own: nothing goes to the server)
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
    const ready = me && !this.follower.active && this.inReach(p.prop, me, true) && (p.prop.kind !== "door" || this.sideClear(p.prop, me));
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
