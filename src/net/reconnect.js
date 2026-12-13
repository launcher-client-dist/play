// Coming back after a dropped connection: tries at growing intervals (1 s, 2 s, 4 s ... up to 60 s), at most `maxTries`
// in a row, then gives up (the page says so and offers a button). An attempt is the caller's (a clean re-login of the
// same character with the session kept in memory: GameSession.reenter): it resolves true when back in the world.
// `now()` tries at once while waiting (the tab came back into view, the browser came back online). No DOM, no clock of
// its own (timers injected): the unit tests drive it.

export const DELAYS_MS = [1000, 2000, 4000, 8000, 16000, 32000, 60000];
export const MAX_TRIES = 10;   // ~5 minutes of trying (1+2+4+8+16+32+60x4 s)

export class Reconnector {
  // attempt() -> Promise<bool>; onState({state, tries, max, inMs, why, error}); states: "up", "waiting", "trying", "gave-up",
  // "stopped" (an attempt failed in a way no retry changes: `final(error)` said so, e.g. the server's refusal notice; the
  // error rides the state, and nothing more is tried until restart())
  constructor({ attempt, onState = () => {}, maxTries = MAX_TRIES, delays = DELAYS_MS, final = () => false,
    setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t) }) {
    Object.assign(this, { attempt, onState, maxTries, delays, final, setTimer, clearTimer });
    this.state = "up";
    this.tries = 0;
    this.why = null;
    this.timer = null;
    this.downs = 0;        // drops seen
    this.backs = 0;        // drops come back from
  }

  _emit(extra = {}) { this.onState({ state: this.state, tries: this.tries, max: this.maxTries, why: this.why, ...extra }); }

  // the connection dropped (a drop while already coming back is the same one)
  dropped(why) {
    if (this.state !== "up") return;
    this.downs++;
    this.why = why;
    this.tries = 0;
    this._schedule();
  }

  delayFor(tries) { return this.delays[Math.min(tries, this.delays.length - 1)]; }

  _schedule() {
    if (this.tries >= this.maxTries) { this.state = "gave-up"; this._emit(); return; }
    const ms = this.delayFor(this.tries);
    this.state = "waiting";
    this.timer = this.setTimer(() => { this.timer = null; this._go(); }, ms);
    this._emit({ inMs: ms });
  }

  async _go() {
    this.state = "trying";
    this.tries++;
    this._emit();
    let ok = false, error = null;
    try { ok = await this.attempt(); } catch (e) { error = e; this.why = e.message || String(e); }
    if (this.state !== "trying") return;   // (cancelled meanwhile)
    if (ok) { this.state = "up"; this.backs++; this._emit(); return; }
    if (error && this.final(error)) { this.state = "stopped"; this._emit({ error }); return; }
    this._schedule();
  }

  // try at once (the tab is visible again, the browser is online again): only while waiting for the next try
  now() {
    if (this.state !== "waiting") return false;
    this.clearTimer(this.timer);
    this.timer = null;
    this._go();
    return true;
  }

  // a fresh round after giving up (the page's button), or a stop (cancel)
  restart(why = this.why) { if (this.state === "gave-up" || this.state === "stopped") { this.state = "up"; this.dropped(why); } }
  cancel() { if (this.timer) this.clearTimer(this.timer); this.timer = null; this.state = "up"; }
}
