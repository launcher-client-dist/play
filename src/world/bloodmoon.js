// The Blood Night as the desktop shows it, worked out with no DOM (ui/bloodmoon.js draws it). From the server's world
// event (GlobalEvent 66: the window's start and end, clock ticks) and the game clock:
// - a blue moon from one game hour before the start (the warning, "...Countdown: mm:ss" to the start);
// - a red moon while it runs ("...Time Left: mm:ss"), the desktop's own length: 7 game hours from the start;
// - nothing otherwise;
// - apart from it, every night the night symbol (a dark moon with a light crescent) right of the Blood Night's place, from
//   22:00 to 04:00 game time (measured on the desktop: shown at 22:00, 23:00, 03:58; not at 21:58 or 04:00), no tooltip;
// - the tooltip's lines for a character under level 15 are the "Under15" ones;
// - a time as the desktop writes it: mm:ss, or hh:mm:ss from an hour, each part two digits, rounded down.
import { BLOOD_TEXTS } from "./bloodmoon.data.js";

export const TICKS_PER_HOUR = 150000;      // (a game hour: 150 s)
export const WARN_TICKS = TICKS_PER_HOUR;  // the warning: one game hour before
export const LENGTH_TICKS = 7 * TICKS_PER_HOUR;
export const EVENT_BLOOD_NIGHT = 1;
export const UNDER = 15;                   // the level the PvP lines name

// the moon now: null, or {phase: "warn" | "on", left: seconds (to the start, or to the end)}
export function bloodState(ev, now) {
  if (!ev || ev.eventType !== EVENT_BLOOD_NIGHT || now == null || !Number.isFinite(ev.start)) return null;
  const end = ev.start + LENGTH_TICKS;
  if (now >= ev.start && now < end) return { phase: "on", left: (end - now) / 1000 };
  if (now < ev.start && ev.start - now <= WARN_TICKS) return { phase: "warn", left: (ev.start - now) / 1000 };
  return null;
}

// the night symbol's hours: from NIGHT_FROM (included) to NIGHT_TO (excluded), over midnight
export const NIGHT_FROM = 22, NIGHT_TO = 4;
// whether the night symbol shows at the clock's ticks `now` (null before a clock: no)
export function nightShown(now) {
  if (now == null || !Number.isFinite(now)) return false;
  const day = 24 * TICKS_PER_HOUR, h = (((now % day) + day) % day) / TICKS_PER_HOUR;
  return h >= NIGHT_FROM || h < NIGHT_TO;
}

const two = (n) => String(n).padStart(2, "0");
// seconds -> "mm:ss" (or "hh:mm:ss" from an hour)
export function clockText(seconds) {
  const s = Math.max(0, Math.floor(seconds)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h > 0 ? `${two(h)}:${two(m)}:${two(r)}` : `${two(m)}:${two(r)}`;
}

export const textsFor = (lang) => BLOOD_TEXTS[lang] || BLOOD_TEXTS.en;
// the tooltip's lines (the first is the title) for a state and the character's level
export function tipLines(state, level, lang = "en") {
  if (!state) return [];
  const T = textsFor(lang), low = (level || 0) < UNDER;
  const key = state.phase === "on" ? (low ? "BloodmoonTipUnder15" : "BloodmoonTip") : (low ? "BloodmoonWarnUnder15" : "BloodmoonWarn");
  return T[key].replace("{0}", clockText(state.left)).split("\n");
}
