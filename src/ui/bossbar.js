// The boss bar, as the desktop's: among the bosses the page knows (the game's actor table: world/actors.data.js), the
// nearest one under 10 cells from the character (straight distance, height included) gets a bar at the top centre: its
// name (the page's language) over its health, in the health bands' colours (as every health bar); none near: no bar.
// The boss's small picture sits right of its name, as the desktop's (an assets site without the pictures: the name
// alone). The name's size, the bar's size and place are the desktop's own at 1600x900 (style.css). Its Morte Certa
// stacks: a purple part over its health (world/deathmark.js).
import { BOSSES } from "../world/actors.data.js";
import { portraitEl } from "./portrait.js";
import { healthBarColor } from "../world/fight.js";
import { markFraction } from "../world/deathmark.js";

export const BOSS_REACH = 10;
// The server's own creatures (world/state.js creatureLook) are bosses by their rows actor's row, as any monster; these three have
// rows that are no boss's, and the desktop makes them bosses for the bar itself: the Conquest Oracle, the Cold Baron, the
// Minotaur Chief
export const CREATURE_BOSSES = new Set([446, 449, 450]);
const isBoss = (c) => BOSSES.has(c.actorType) || CREATURE_BOSSES.has(c.creatureType);
const LANG_IX = { en: 0, pt: 1, es: 2 };

// the boss to show (or null): the nearest of `creatures` whose actor type is a boss's, under BOSS_REACH from `me`
export function nearestBoss(creatures, me) {
  if (!me) return null;
  let best = null, bestD = Infinity;
  for (const c of creatures) {
    if (!c || !c.pos || c.hidden || !isBoss(c)) continue;
    const d = Math.hypot(c.pos.x - me.x, c.pos.y - me.y, c.pos.z - me.z);
    if (d < BOSS_REACH && d < bestD) { best = c; bestD = d; }
  }
  return best;
}
// (a creature of the server's own: its own name as the server sent it, in the page's language, never its rows actor's)
export const bossName = (c, lang = "en") => (c.creatureType != null ? c.name : BOSSES.get(c.actorType)?.[LANG_IX[lang] ?? 0]) || c.name || "";
export const bossFill = (c) => (c.maxHealth > 0 ? Math.max(0, Math.min(1, c.health / c.maxHealth)) : 0);

export class BossBar {
  constructor(root, s, { lang = "pt", ui = null } = {}) {
    Object.assign(this, { root, s, lang, ui });
    this.el = document.createElement("div");
    this.el.className = "boss-bar";
    this.el.hidden = true;
    this.nameEl = document.createElement("div");
    this.nameEl.className = "boss-name og-outline";
    const track = document.createElement("div");
    track.className = "boss-track";
    this.fillEl = document.createElement("div");
    this.fillEl.className = "boss-fill";
    this.markEl = document.createElement("div");
    this.markEl.className = "boss-mark";
    this.markEl.hidden = true;
    this.fillEl.append(this.markEl);
    track.append(this.fillEl);
    this.el.append(this.nameEl, track);
    root.append(this.el);
    this.shown = null;
    this.drawn = "";
  }
  tick() {
    const w = this.s.world;
    const c = w.entered ? nearestBoss(w.creatures.values(), this.s.walker?.predicted?.() || w.pos) : null;
    this.shown = c ? c.id : null;
    this.el.hidden = !c;
    this.root.classList.toggle("boss-on", !!c);
    if (!c) { this.drawn = ""; return; }
    const mark = w.deathMarks ? markFraction(w.deathMarks.stacks(c.id), c.health) : 0;
    const f = bossFill(c), key = `${c.id}|${Math.round(f * 200)}|${Math.round(mark * 1000)}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const text = document.createElement("span");
    text.textContent = bossName(c, this.lang);
    const face = portraitEl(this.ui, c);
    this.nameEl.replaceChildren(...(face ? [text, face] : [text]));
    this.fillEl.style.width = `calc((100% - 10px) * ${Math.round(f * 1000) / 1000})`;   // (the fill's own room: the frame less 5 px a side)
    this.fillEl.style.background = healthBarColor(Math.floor(f * 100));
    this.markEl.hidden = !(mark > 0);
    this.markEl.style.width = `${Math.round(mark * 1000) / 10}%`;
  }
}
