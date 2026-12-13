// The login queue, before the world: Message 252. One argument: the place in line (the server is full; the desktop's two
// lines). Three: the place, the time the world opens and the server's own "now", both Unix seconds UTC (a season not
// open yet: a countdown, and everyone enters together when it reaches zero). The countdown runs on the page's monotonic
// clock from the moment the record came: the computer's own date is never read, and every record sets the base again.
// No DOM here: the words and the time for ui/login.js's queue screen.
import { fill } from "./pregame.js";

export const MSG_QUEUE_INDEX = 252;

const num = (a) => {
  const v = a ? a[1] : null;
  if (typeof v === "bigint") return Number(v);
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};

// a Message record -> {position, opensAt, serverNow} (the last two null when no opening is told), or null (not the queue)
export function queueInfo(rec) {
  if (!rec || rec.type !== "Message" || rec.kind !== MSG_QUEUE_INDEX) return null;
  const a = rec.args || [];
  const opensAt = num(a[1]), serverNow = num(a[2]);
  const timed = opensAt != null && serverNow != null;
  return { position: num(a[0]) ?? 0, opensAt: timed ? opensAt : null, serverNow: timed ? serverNow : null };
}

// The last queue record and when it came (the page's monotonic clock, ms)
export class QueueClock {
  constructor() { this.info = null; this.at = 0; }
  set(info, now) { this.info = info; this.at = now; }
  get timed() { return !!this.info && this.info.opensAt != null; }
  // the whole seconds left to the opening (a part of a second counts as one; never below 0), or null (no opening told)
  left(now) {
    if (!this.timed) return null;
    const ms = (this.info.opensAt - this.info.serverNow) * 1000 - (now - this.at);
    return Math.max(0, Math.ceil(ms / 1000 - 1e-9));
  }
}

// seconds -> "HH:MM:SS" (the hours past 99 in full)
export function hms(s) {
  const t = Math.max(0, Math.floor(s));
  const two = (n) => String(n).padStart(2, "0");
  return `${two(Math.floor(t / 3600))}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`;
}

// What the screen says, in the page's words W:
// - the plain queue: {timed: false, title, before, number, after} (the place drawn apart, in gold, as the desktop does);
// - the countdown: {timed: true, title, before, clock, after, lines, entering} (`entering`: "Entrando..." once it is zero).
export function queueView(info, left, W) {
  if (!info || left == null) {
    const [before, after = ""] = fill(W.queuePos, "\u0000").split("\u0000");
    return { timed: false, title: W.queueFull, before, number: String(info ? info.position : 0), after };
  }
  const [before, after = ""] = fill(W.opensIn, "\u0000").split("\u0000");
  return { timed: true, title: W.seasonWait, before, clock: hms(left), after, lines: [W.together, W.canWait],
    entering: left <= 0 ? W.enteringNow : null };
}
