// The map's world links on the page, no DOM: the ladders, rope posts, holes (burrows, manholes, vortexes, tree hollows),
// portals, tagged wells and levers, and what the desktop's right click on them sends. Where they stand comes from the
// server's rows and the client's own map, made with each release (the pack below).
// - The pack: src/links/links.json (a small index, read with no-cache: it names the current pack) and the pack it
//   names, links-<the first 12 hex of its content's sha256>.json (a new name for new content: any copy the browser has
//   under that name is used, whatever its age). Only a changed name downloads again. Until a pack came (or while it
//   cannot come: the page tries again) there are no links: a right click on one does nothing, as on any other ground.
// - A release can ship a new pack while the page is open: a click on a link re-reads the index (at most once a minute),
//   since the server answers a tag it does not know with nothing at all.
// - A link is a RightClickItem of the prop: item id 0, item type 257 (a tagged well: 78, its tile's type), a free
//   window, the prop's tag, the prop's place. The desktop sends it at once, with no item in hand: a rope post, a
//   burrow or a manhole needs a rope, a shovel or a crowbar somewhere in the bag, and the server checks it ("You lack
//   the needed tool."). The server decides the rest: it moves the player, turns the lever and opens its walls, or
//   says why not ("The lever won't budge.", "You cannot do this while in a fight.", a level).
// - A ladder has a tag on each end: the click on the end one stands at sends that end's tag (the top's takes one down,
//   the bottom's up). An end with no tag only says the ladder is slippery, and sends nothing.
// - A one-way prop (a one-way rope, portal, lever, vortex, a one-way ladder's top) warns once first ("You have a bad
//   feeling about this."); the desktop remembers the props it warned about, and the next click goes.
// - A temple's portal is no way anywhere: its right click (the same record: item id 0, type 257, its tag) makes that
//   temple the character's spawn point, and the server says so ("New spawn point set."). The pack lists them apart
//   (temples), so nothing that follows a link ever takes one.
// The server takes the click from up to 3 cells away (on x and z) of its own cells for the prop (the prop's, or where
// its tag is, a rope's foot) and less than 3 in height; one rope post is used only from at or below its own height.
import { rightClickItem } from "../net/itemrecs.js";
import { freeWindow } from "./items.js";

export const REACH = 3;    // cells (on x and on z) the server takes a click from
export const HEIGHT = 3;   // and in height (less than)
export const FLAG = { oneWay: 1, rope: 2, shovel: 4, crowbar: 8, belowOnly: 16, lever: 32, temple: 64 };   // (temple: the page's own mark, never in a link row)
export const WELL_TYPE = 78;
export const LADDER_TYPE = 257;
export const MSG = { inFight: 14, leverStuck: 77, noTool: 78 };

// ---- the pack: {links: [[x, y, z, tag, item type, flags, reach?]], ladders: [[x, z, top, bottom, top tag, bottom tag,
// one-way]], walls: [[x, y, z]], temples: [[x, y, z, tag]]} (the rows: the pack's own description in the data; walls:
// where a lever's wall stands on the map, y the cube it fills: world/livewalls.js opens them for the click routes when
// the wall is gone; temples: each temple portal's cube and tag, none in an older pack); none until one came
let PACK = { links: [], ladders: [], walls: [], temples: [] };
let PACK_HASH = null;
let PACK_GEN = 0;   // (counts the packs set: a reader keeps what it built from one until this moves)
let LINK_LIST = null, LADDER_LIST = null, WELLS = null, TEMPLE_LIST = null;
export const packHash = () => PACK_HASH;
export const packGen = () => PACK_GEN;
export const packWalls = () => PACK.walls || [];
export function setPack(pack, hash = null) {
  if (!pack || !Array.isArray(pack.links) || !Array.isArray(pack.ladders) || (pack.walls !== undefined && !Array.isArray(pack.walls))
    || (pack.temples !== undefined && !Array.isArray(pack.temples)))
    throw new Error("links: not a links pack");
  PACK = pack;
  PACK_HASH = hash;
  PACK_GEN++;
  LINK_LIST = LADDER_LIST = WELLS = TEMPLE_LIST = null;   // (every list built from the old pack goes with it)
}
export const PACK_BASE = new URL("../links/", import.meta.url).href;
export const REFRESH_MS = 60000;

export const RETRY_MS = [2000, 5000, 15000, 30000, 60000];   // a first load that failed tries again (then every minute)

export class LinksPack {
  constructor(base = PACK_BASE, { fetchImpl = (...a) => globalThis.fetch(...a), now = () => Date.now(), gapMs = REFRESH_MS,
    schedule = (fn, ms) => setTimeout(fn, ms) } = {}) {
    Object.assign(this, { base, fetch: fetchImpl, now, gapMs, schedule });
    this.lastRead = -Infinity;
    this.loading = null;
    this.tries = 0;
  }
  // the page's start: load, and while no pack is held, try again (2 s, 5 s, 15 s, 30 s, then every minute): with no pack
  // there is no link to click, so the click's refresh could never bring one
  start() {
    return this.load().then((got) => { this.tries = 0; return got; }, (e) => {
      console.warn(e.message);
      if (PACK_HASH === null) this.schedule(() => this.start(), RETRY_MS[Math.min(this.tries++, RETRY_MS.length - 1)]);
      return false;
    });
  }
  // read the index; download the pack it names when it is not the one we have. -> true when a new pack came
  load() {
    this.lastRead = this.now();
    return (this.loading ||= this.read().finally(() => { this.loading = null; }));
  }
  async read() {
    const ir = await this.fetch(new URL("links.json", this.base).href, { cache: "no-cache" });
    if (!ir.ok) throw new Error(`links: the index answered ${ir.status}`);
    const index = await ir.json();
    if (!index?.pack || !index?.hash) throw new Error("links: an index with no pack");
    if (index.hash === PACK_HASH) return false;
    const url = new URL(index.pack, this.base).href;
    let pr = await this.fetch(url, { cache: "force-cache" });   // (any copy the browser has under that name: its content cannot differ)
    if (!pr.ok) pr = await this.fetch(url, { cache: "reload" });   // (never a kept failure: once more from the server)
    if (!pr.ok) throw new Error(`links: ${index.pack} answered ${pr.status}`);
    setPack(await pr.json(), index.hash);
    return true;
  }
  // a link was clicked: re-read the index when the last read is a minute old or more (a release may have shipped a new
  // pack); never throws: the old pack stays on any failure
  refresh() {
    if (this.now() - this.lastRead < this.gapMs) return Promise.resolve(false);
    return this.load().catch((e) => { console.warn(e.message); return false; });
  }
}

// ---- links: {x, y, z, tag, type, flags, reach: [[x, y, z], ...]} (reach: the server's cells, the prop's own by default)
export const linkList = (rows = PACK.links) =>
  rows.map(([x, y, z, tag, type, flags, reach]) => ({ x, y, z, tag, type, flags, reach: reach || [[x, y, z]] }));
const links = () => (LINK_LIST ||= linkList());

// the link a game point lies in (a click's hit): its cube's column, from a cube below its floor to two above (a portal
// and a rope post stand two cubes high); the nearest in height when two share a column
export function linkAt(p, list = links()) {
  if (!p) return null;
  const x = Math.round(p.x), z = Math.round(p.z);
  let best = null;
  for (const l of list) {
    if (l.x !== x || l.z !== z || p.y < l.y - 1.6 || p.y > l.y + 1.6) continue;
    if (!best || Math.abs(l.y - 0.5 - p.y) < Math.abs(best.y - 0.5 - p.y)) best = l;
  }
  return best;
}
export const linksNear = (p, r = 12, list = links()) =>
  list.filter((l) => Math.abs(l.x - p.x) <= r && Math.abs(l.z - p.z) <= r && Math.abs(l.y - p.y) < 3);
// the right click on a link (the prop's cube centre)
export const linkRequest = (l, windows) =>
  rightClickItem(0, l.type, freeWindow(windows), l.tag, { x: l.x, y: l.y - 0.5, z: l.z });
// within the server's reach of one of its cells (a cell's height is its cube's: one stands 0.2 below it); a rope post
// used only from below refuses a player standing above its cube
export function linkInReach(l, me, reach = REACH) {
  if (l.flags & FLAG.belowOnly && me.y > l.y) return false;
  return l.reach.some(([x, y, z]) => Math.max(Math.abs(x - me.x), Math.abs(z - me.z)) <= reach && Math.abs(me.y - y) < HEIGHT);
}
// where to walk to use it: the server's cell nearest us (a rope's foot when we stand below)
export function linkTarget(l, me) {
  const d = ([x, y, z]) => Math.hypot(x - me.x, z - me.z) + 4 * Math.max(0, Math.abs(y - me.y) - 1);
  const [x, y, z] = l.reach.reduce((b, c) => (d(c) < d(b) ? c : b));
  return { x, z, y: y - 0.2 };
}

// ---- the temple portals, each shaped as a link ({x, y, z, tag, type, flags: FLAG.temple, reach}: the same right click,
// the same reach), kept out of the links' own lists
export const templeList = (rows = PACK.temples || []) =>
  rows.map(([x, y, z, tag]) => ({ x, y, z, tag, type: LADDER_TYPE, flags: FLAG.temple, reach: [[x, y, z]] }));
const temples = () => (TEMPLE_LIST ||= templeList());
export const templesNear = (p, r = 12, list = temples()) =>
  list.filter((l) => Math.abs(l.x - p.x) <= r && Math.abs(l.z - p.z) <= r && Math.abs(l.y - p.y) < 3);
export const isTemple = (l) => !!(l && l.flags & FLAG.temple);

// ---- ladders: {x, z, top, bottom, topTag, bottomTag, oneWay}: a column, its ends' cubes; one stands 0.2 below an end
export const ladderList = (rows = PACK.ladders) =>
  rows.map(([x, z, top, bottom, topTag, bottomTag, oneWay]) => ({ x, z, top, bottom, topTag, bottomTag, oneWay: !!oneWay }));
const ladders = () => (LADDER_LIST ||= ladderList());
export const standAt = (ladder, end) => (end === "top" ? ladder.top : ladder.bottom) - 0.2;

// the ladder a game point lies in: its column, from a cube below the bottom's floor to two above the top
export function ladderAt(p, list = ladders()) {
  if (!p) return null;
  const x = Math.round(p.x), z = Math.round(p.z);
  return list.find((l) => l.x === x && l.z === z && p.y >= l.bottom - 1.6 && p.y <= l.top + 1.6) || null;
}
export const laddersNear = (p, r = 12, list = ladders()) =>
  list.filter((l) => Math.abs(l.x - p.x) <= r && Math.abs(l.z - p.z) <= r && p.y > l.bottom - 3 && p.y < l.top + 3);
// the end a click uses: the one we stand at (within the server's height), else the end nearer the click's height
export function ladderEnd(ladder, me, hitY = null) {
  const dTop = Math.abs(me.y - standAt(ladder, "top")), dBottom = Math.abs(me.y - standAt(ladder, "bottom"));
  if (Math.min(dTop, dBottom) < HEIGHT) return dTop <= dBottom ? "top" : "bottom";
  const y = hitY ?? me.y;
  return Math.abs(y - standAt(ladder, "top")) <= Math.abs(y - standAt(ladder, "bottom")) ? "top" : "bottom";
}
export const ladderTag = (ladder, end) => (end === "top" ? ladder.topTag : ladder.bottomTag);
// a one-way ladder warns at its top (the one-way piece)
export const ladderOneWay = (ladder, end) => ladder.oneWay && end === "top";
// the right click on a ladder's end (its cube's centre)
export const ladderRequest = (ladder, end, windows) =>
  rightClickItem(0, LADDER_TYPE, freeWindow(windows), ladderTag(ladder, end), { x: ladder.x, y: (end === "top" ? ladder.top : ladder.bottom) - 0.5, z: ladder.z });
export const ladderInReach = (ladder, end, me, reach = REACH) =>
  Math.max(Math.abs(ladder.x - me.x), Math.abs(ladder.z - me.z)) <= reach && Math.abs(me.y - standAt(ladder, end)) < HEIGHT;

// ---- the tagged wells (the crafting props' right click leaves them to the link: it sends their tag)
export function taggedWellAt(x, y, z, list = null) {
  const wells = list ? list.filter((l) => l.type === WELL_TYPE) : (WELLS ||= links().filter((l) => l.type === WELL_TYPE));
  return wells.some((l) => l.x === x && l.z === z && Math.abs(l.y - y) <= 1);
}

// ---- the one-way props warned about (the desktop keeps them in its settings: this browser's storage here)
export const WARNED_KEY = "og.oneWayWarned";
export class OneWayWarnings {
  constructor(storage = safeStorage()) {
    this.storage = storage;
    this.tags = new Set();
    try { for (const t of JSON.parse(storage?.getItem(WARNED_KEY) || "[]")) this.tags.add(t); } catch { /* none kept */ }
  }
  // true the first time a tag is asked about (warn now, send nothing); false after (send)
  first(tag) {
    if (this.tags.has(tag)) return false;
    this.tags.add(tag);
    try { this.storage?.setItem(WARNED_KEY, JSON.stringify([...this.tags])); } catch { /* kept for this page only */ }
    return true;
  }
}
function safeStorage() { try { return globalThis.localStorage || null; } catch { return null; } }
