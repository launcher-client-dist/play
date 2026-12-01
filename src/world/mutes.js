// The players the player muted from another player's menu (its Mute row), as the desktop's: a list of names kept on
// this device (the server is never told), toggled by the row ("{0} is now Muted." / "{0} is now Unmuted."). A muted
// player's spoken lines (say, whisper, yell) show nowhere: no chat line, no bubble over the head. The channels and the
// private lines are not touched.
const KEY = "og-muted";
// the browser's storage, or null (reading it throws where the site's data is blocked)
function pageStorage() { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } }

export class Mutes {
  // storage: localStorage or anything with getItem / setItem (none: kept for the page's life only)
  constructor(storage = pageStorage()) {
    this.storage = storage;
    this.names = new Set();
    try { const v = JSON.parse(storage?.getItem(KEY) || "[]"); if (Array.isArray(v)) for (const n of v) if (typeof n === "string") this.names.add(n); }
    catch { /* (a private window, a blocked storage: an empty list) */ }
  }
  has(name) { return !!name && this.names.has(name); }
  // -> true when `name` is muted now
  toggle(name) {
    if (!name) return false;
    const on = !this.names.has(name);
    if (on) this.names.add(name); else this.names.delete(name);
    try { this.storage?.setItem(KEY, JSON.stringify([...this.names])); } catch { /* (kept for the page's life) */ }
    return on;
  }
  // creature `id`'s spoken line is hidden (a muted player's)
  speaker(world, id) { return this.has(world?.creatures?.get(id)?.name); }
}

// the page's one list (the chat, the bubbles and the menu share it)
export const mutes = new Mutes();
