// The server's restart countdown at the top centre of the world, as the desktop draws it (world/restart.js works it
// out): a pill 8 px under the top edge, 24 px high (30 in the last 10 s), 14 px of room each side of its text, its two
// ends round; its colours by phase (quiet, the last minute, the last 10 s, now). Nothing on it takes a click.
import { newRestart, restartNotice, restartView } from "../world/restart.js";

const TICK_MS = 100;
// the pill's colour and the text's, each phase (the desktop's)
const BG = [[0.05, 0.05, 0.06, 0.55], [0.16, 0.09, 0.01, 0.78], [0.30, 0.06, 0.02, 0.85], [0.30, 0.06, 0.02, 0.85]];
const FG = [[0.93, 0.91, 0.84], [1, 0.78, 0.30], [1, 0.55, 0.32], [1, 0.62, 0.38]];
// the text's size (px), each phase: the desktop's 16, 18 and 22 units are 206, 240 and 293 px of "Server restart in 1:07"
// at 1600x900 (13.2 px a unit); this font at 14, 16 and 20 px is as wide within 3 %
const SIZE = [14, 16, 20, 14];
const rgba = (c, a) => `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${a})`;

export class RestartTimer {
  // root: the world's element; lang; now(): the page's clock (ms)
  constructor(root, { lang = "pt", now = () => performance.now() } = {}) {
    Object.assign(this, { lang, now });
    this.st = newRestart();
    this.el = root.ownerDocument.createElement("div");
    this.el.className = "restart-timer";
    this.el.hidden = true;
    this.el.setAttribute("aria-live", "polite");
    root.append(this.el);
    this.v = null;
    this.timer = setInterval(() => this.draw(), TICK_MS);
  }
  // an OG notice, heard at the page's clock `at` (ms; now by default)
  notice(n, at = this.now()) { restartNotice(this.st, n, at); this.draw(); }
  draw() {
    const v = restartView(this.st, this.now(), this.lang);
    this.v = v;
    this.el.hidden = !v;
    if (!v) return;
    if (this.el.textContent !== v.line) this.el.textContent = v.line;
    if (this.el.dataset.phase !== String(v.phase)) {
      this.el.dataset.phase = String(v.phase);
      this.el.style.background = rgba(BG[v.phase], BG[v.phase][3]);
      this.el.style.fontSize = `${SIZE[v.phase]}px`;
    }
    this.el.style.color = rgba(FG[v.phase], v.alpha.toFixed(3));
  }
  close() { clearInterval(this.timer); this.el.remove(); }
  // (the tests read it)
  state() { return { ...this.st, view: this.v, shown: !this.el.hidden, text: this.el.hidden ? "" : this.el.textContent }; }
}
