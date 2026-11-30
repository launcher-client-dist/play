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
