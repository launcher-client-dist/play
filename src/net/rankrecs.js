// The ranking (the desktop's Leaderboard window, hotkey H): the login service's highscores list, asked and read as the
// desktop does. No game connection: an HTTP GET to the login service, no token.
//   - The window's five tabs ask: All Classes (every class by experience), Knights / Mages / Rogues (that class by
//     experience) and PvP Frags (every class by PvP kills, ties by experience). The desktop opens on All Classes and asks
//     again at every open and every tab, the top 30 each time.
//   - The answer: {"Timestamp": the time the list was made (the server's UTC time, no zone), "Entries": [{Name, World,
//     Gender "Male"|"Female", Class, Level, Experience, Deaths, Kills, Online}]}, already in order. Online (true|false) is
//     newer than the rest; an entry without it shows no online dot.
//   - A row: "<place>. <name> - Level: <level>" over "Class: <class> | Experience: <experience> | World: <world> | Frags:
//     <kills>"; the class is the server's English word, the experience a plain number. Its class symbol: Knight 1, Mage
//     2, Rogue 3, any other class 0; its sex symbol: Female 1, else 0.
//   - "Last updated: <time>": the Timestamp as the server wrote it (no time zone change), in the language's date style.
//   - An answer that is not a 200 (a 429 when asked too often) changes nothing: the window keeps the list it shows.

export const RANK_LIMIT = 30;   // (the desktop's own: it never asks another number)

// the tabs in the desktop's order (its buttons 0-4): what each asks
export const RANK_TABS = [
  { id: "all", word: "UIAllClass", cls: "Unknown", order: "experience", icon: 0 },
  { id: "knights", word: "UIKnights", cls: "Knight", order: "experience", icon: 1 },
  { id: "mages", word: "UIMages", cls: "Mage", order: "experience", icon: 2 },
  { id: "rogues", word: "UIRogues", cls: "Rogue", order: "experience", icon: 3 },
  { id: "frags", word: "UIPVPFrags", cls: "Unknown", order: "kills", icon: null },
];
export const rankTab = (id) => RANK_TABS.find((t) => t.id === id) || RANK_TABS[0];

// the request's path, relative to the login service's base (the desktop's: limit, order, class, the world's name
// form-encoded, a space as "+")
export function highscoresPath(tabId, world = "", limit = RANK_LIMIT) {
  const t = rankTab(tabId);
  const w = encodeURIComponent(String(world ?? "")).replace(/%20/g, "+");
  return `api/Character/GetHighscores?limit=${limit}&orderBy=${t.order}&class=${t.cls}&world=${w}`;
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : 0);
const str = (v) => (v == null ? "" : String(v));

// the answer's body -> {stamp, entries} (null: not a highscores answer); each entry normalized
export function readHighscores(body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.Entries)) return null;
  const entries = body.Entries.filter((e) => e && typeof e === "object").map((e) => ({
    name: str(e.Name),
    world: str(e.World),
    female: e.Gender === "Female",
    cls: str(e.Class),
    level: num(e.Level),
    experience: num(e.Experience),
    deaths: num(e.Deaths),
    kills: num(e.Kills),
    online: typeof e.Online === "boolean" ? e.Online : null,
  }));
  return { stamp: typeof body.Timestamp === "string" ? body.Timestamp : null, entries };
}

// the class symbol's index (the desktop's: Knight 1, Mage 2, Rogue 3, anything else 0) and the sex symbol's (Female 1)
export const classIcon = (cls) => ({ Knight: 1, Mage: 2, Rogue: 3 }[cls] ?? 0);
export const sexIcon = (female) => (female ? 1 : 0);

const fill = (text, ...args) => String(text).replace(/\{(\d+)\}/g, (m, i) => (args[+i] ?? m));
// the experience as the desktop prints a whole number (no group separators)
const whole = (n) => (Number.isSafeInteger(n) ? String(n) : String(Math.trunc(n)));

// a row's two lines; words: the desktop's texts (StatsLevel, RankDetails) in the page's language
export function rowTitle(place, e, words) { return `${place}. ${e.name} - ${fill(words.StatsLevel, e.level)}`; }
export function rowDetails(e, words) { return fill(words.RankDetails, e.cls, whole(e.experience), e.world, e.kills); }

// "Last updated: <time>": the stamp's own date and time (it carries no zone and none is applied), written the way the
// desktop writes a date in that language (en: 12/6/2026 9:39:05 PM; pt and es: 06/12/2026 21:39:05)
export function stampText(stamp, lang = "en") {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/.exec(stamp || "");
  if (!m) return stamp || "";
  const [, y, mo, d, hh, mm, ss] = m;
  if (lang === "en") {
    const h = +hh % 12 || 12;
    return `${+mo}/${+d}/${y} ${h}:${mm}:${ss} ${+hh < 12 ? "AM" : "PM"}`;
  }
  return `${d}/${mo}/${y} ${hh}:${mm}:${ss}`;
}
export const updatedText = (stamp, words, lang) => fill(words.LeaderboardUpdate, stampText(stamp, lang));
