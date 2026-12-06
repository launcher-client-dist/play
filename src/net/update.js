// A newer build of the page, found while the page is open, and the way into it.
//
// The deploy gives every build its own folder (b/<build>/: tools/write_version.mjs), writes the build's id into
// index.html (<meta name="og-build">) and into version.json beside it. The open page asks version.json about once a
// minute (a new address each minute and no-store: never a kept copy), only while its tab is visible. A newer build
// counts once it was seen twice in a row, the config beside the page names the same game version, and index.html
// itself already answers with it. Then the notice shows (ui/updatenotice.js). Nothing is forced.
//
// The way in: the game's own Logout first (in a fight the server refuses it and the character stays; nothing more is
// sent until the player presses again), and only after the server closed the link, the page loads again at an address
// no cache has seen (?v=<build>), which brings the new index.html and, through it, every file from the new folder.

export const POLL_MS = 60000;          // between two questions
export const LATER_MS = 30 * 60000;    // "later": the notice stays away this long (a newer build shows at once)
export const ANSWER_MS = 8000;         // a Logout with no answer: the notice comes back with a line
const BUILD = /^[0-9a-f]{12}$/;
export const isBuild = (b) => typeof b === "string" && BUILD.test(b);

// the build this page was served as (null: a page with no build id, e.g. a local one: nothing is watched)
export function pageBuild(doc = globalThis.document) {
  const b = doc?.querySelector?.('meta[name="og-build"]')?.getAttribute("content") || "";
  return isBuild(b) ? b : null;
}
// the build an index.html names
export function buildOfHtml(html) {
  const m = /<meta\s+name="og-build"\s+content="([0-9a-f]{12})"/.exec(String(html || ""));
  return m ? m[1] : null;
}
// version.json beside the page, at a new address each minute
export function versionUrl(here, now = Date.now()) {
  const u = new URL("version.json", here);
  u.search = `?t=${Math.floor(now / 60000)}`;
  return u.href;
}
// the page's own address with the build in it (the address the reload goes to), and the same address without it
export function reloadUrl(here, build) {
  const u = new URL(here);
  u.searchParams.set("v", build);
  return u.href;
}
export function cleanUrl(here) {
  const u = new URL(here);
  if (!u.searchParams.has("v")) return null;
  u.searchParams.delete("v");
  return u.href;
}

// The watch. tick() asks once and says what it found:
//   "off" (no build id), "hidden" (the tab is not visible), "busy", "none" (no readable answer), "same", "once" (a
//   newer build, seen for the first time), "config" (the config does not name its game version yet), "index" (index.html
//   does not answer with it yet), "ready" (onReady(build) called: at every ready tick)
export class UpdateWatch {
  constructor({ build, here, configUrl = null, fetch = globalThis.fetch?.bind(globalThis), now = Date.now, visible = () => true, onReady = null } = {}) {
    Object.assign(this, { build, here, configUrl, fetch, now, visible, onReady });
    this.seen = null; this.count = 0; this.ready = null; this.busy = false; this.last = null; this.lastAt = -Infinity;
  }
  async _get(url, as) {
    try {
      const r = await this.fetch(url, { cache: "no-store" });
      if (!r.ok) return null;
      return as === "text" ? await r.text() : await r.json();
    } catch { return null; }
  }
  async tick() {
    if (!this.build || !this.fetch) return (this.last = "off");
    if (!this.visible()) return (this.last = "hidden");
    if (this.busy) return "busy";
    this.busy = true;
    this.lastAt = this.now();
    try { return (this.last = await this._ask()); } finally { this.busy = false; }
  }
  async _ask() {
    const v = await this._get(versionUrl(this.here, this.now()));
    if (!v || !isBuild(v.build)) return "none";
    if (v.build === this.build) { this.seen = null; this.count = 0; this.ready = null; return "same"; }
    if (v.build !== this.seen) { this.seen = v.build; this.count = 1; this.ready = null; return "once"; }
    this.count++;
    if (this.ready !== v.build) {
      // the config beside the page: when both name a game version, the same one (a deploy still on its way otherwise)
      if (this.configUrl) {
        const u = new URL(this.configUrl); u.searchParams.set("t", String(Math.floor(this.now() / 60000)));
        const cfg = await this._get(u.href);
        if (!cfg) return "config";
        if (cfg.clientVersion && v.clientVersion && cfg.clientVersion !== v.clientVersion) return "config";
      }
      // index.html at the address the reload will use: it must already be the new one
      if (buildOfHtml(await this._get(reloadUrl(this.here, v.build), "text")) !== v.build) return "index";
      this.ready = v.build;
    }
    this.onReady?.(v.build);
    return "ready";
  }
}

// the watch's clock: once a minute, and when the tab comes back after more than that
export function runWatch(watch, { win = globalThis, doc = globalThis.document } = {}) {
  if (!watch.build) return null;
  const id = win.setInterval(() => { watch.tick(); }, POLL_MS);
  doc?.addEventListener?.("visibilitychange", () => { if (watch.visible() && watch.now() - watch.lastAt >= POLL_MS) watch.tick(); });
  return id;
}

// The notice's states and the way into the new build:
//   "hidden", "offer" (Later / Update), "refused" (the server refused the Logout: in a fight; Cancel / Update),
//   "leaving" (the Logout is out), "updating" (the page is loading again)
// session(): the game session or null; reload(build): loads the page again at the build's address.
export class UpdateFlow {
  constructor({ session = () => null, reload, onState = null, now = Date.now, setTimer = (f, ms) => setTimeout(f, ms) } = {}) {
    Object.assign(this, { session, reload, onState, now, setTimer });
    this.state = "hidden"; this.build = null; this.pending = null; this.note = null;
    this.laterBuild = null; this.laterUntil = -Infinity; this._sent = 0;
  }
  _set(state, note = null) { this.state = state; this.note = note; this.onState?.(state, this); }
  // a newer build is ready
  offer(build) {
    this.build = build;
    if (this.pending) this.pending = build;   // (a Logout already out lands in the newest)
    if (this.state !== "hidden") return;
    if (build === this.laterBuild && this.now() < this.laterUntil) return;   // (put away: a newer build shows at once)
    this._set("offer");
  }
  // Later, Cancel
  later() {
    if (this.state !== "offer" && this.state !== "refused") return;
    this.laterBuild = this.build; this.laterUntil = this.now() + LATER_MS;
    this._set("hidden");
  }
  // Update: the Logout when a character is in the world, else the reload at once
  update() {
    if (!this.build || (this.state !== "offer" && this.state !== "refused")) return;
    const s = this.session();
    if (!s || !s.conn || s.conn.closed || !s.world?.entered) { this._go(this.build); return; }
    this.pending = this.build;
    this._set("leaving");
    const sent = ++this._sent;
    s.leave();
    this.setTimer(() => { if (this.state === "leaving" && this._sent === sent) this._set("offer", "noAnswer"); }, ANSWER_MS);
  }
  // the server refused the Logout (the session's onLeaveRefused). Ours: the notice says so and nothing more is sent.
  refused() {
    if (!this.pending) return false;
    this.pending = null;
    this._set("refused");
    return true;
  }
  // the link closed after a Logout (the session's end while leaving): true when the reload into the build was started
  left() {
    if (!this.pending) return false;
    this._go(this.pending);
    return true;
  }
  _go(build) { this.pending = null; this._set("updating"); this.reload(build); }
}
