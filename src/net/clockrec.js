// The game clock (ClockTime, 19, server to client): i64 ticks (a game hour is 150,000
// ticks, 150 s: 1,000 ticks a second). The NPC shops' prices change with the game's day (world/shop.js).
import { registerServer } from "./records.js";

export const TAG_CLOCK_TIME = 19;
export const TICKS_PER_SECOND = 1000;
registerServer(TAG_CLOCK_TIME, (r) => ({ type: "ClockTime", ticks: Number(r.i64()) }));

// the clock now: the last ClockTime's ticks plus the real time since it came (null before the first)
export class GameClock {
  constructor(world, now = () => performance.now()) {
    this.now = now; this.ticks = null; this.at = 0;
    world.on((rec) => { if (rec.type === "ClockTime") { this.ticks = rec.ticks; this.at = this.now(); } });
  }
  read() { return this.ticks == null ? null : Math.floor(this.ticks + ((this.now() - this.at) / 1000) * TICKS_PER_SECOND); }
}

// The world event (GlobalEvent, 66, server to client): u8 type (1: a Blood Night), i64 start, i64 end (clock ticks). The
// server sends the current or the next Blood Night's window at the login and again when it starts and ends, each time
// after a fresh ClockTime.
export const TAG_GLOBAL_EVENT = 66;
registerServer(TAG_GLOBAL_EVENT, (r) => ({ type: "GlobalEvent", eventType: r.u8(), start: Number(r.i64()), end: Number(r.i64()) }));
