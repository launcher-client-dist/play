// A new character's name, checked before anything is sent. Two checks are the desktop's own (an empty name, or one the
// word lists refuse: "Invalid character name."); the rest are the login service's rules, in its order, with its codes, so
// one table of words serves a refusal from here and one from the service (which checks again, and has the last word:
// names taken, the game's own NPC and monster names...).
import { isBadName } from "../world/bannedwords.js";

export const NAME_MIN = 3, NAME_MAX = 20;
const STAFF_LOOKING = ["gm", "adm", "god"];   // (names that start like a staff title, spaces left out, any case)

// the status code for a name (0: fine): 300 not letters with single spaces between words, or starting like a staff
// title; 301 shorter than 3; 302 longer than 20
export function nameCode(name) {
  const s = String(name ?? "");
  if (!/^[A-Za-z]+( [A-Za-z]+)*$/.test(s)) return 300;
  if (s.length < NAME_MIN) return 301;
  if (s.length > NAME_MAX) return 302;
  const squeezed = s.replace(/ /g, "").toLowerCase();
  return STAFF_LOOKING.some((p) => squeezed.startsWith(p)) ? 300 : 0;
}

// The name as it will be sent (the spaces around it dropped: the service refuses them, a phone keyboard adds them), and
// its first refusal {code} (null: none). `words`: the word lists (bannedwords.json), or null for none.
export function checkName(name, words = null) {
  const s = String(name ?? "").trim();
  if (!s || isBadName(s, words)) return { name: s, code: 300 };
  const code = nameCode(s);
  return { name: s, code: code || null };
}
