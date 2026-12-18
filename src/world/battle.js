// The Battle List and the auto-target key, as the desktop client does them (no DOM: ui/battle.js draws, the tests read).
//
// The list shows the creatures within reach of the player: alive, not the player, within a radius of
// clamp(range / 10 + 5, 10, 20) cells (straight-line distance, height included; "range" is the player's range stat), by
// kind as the options say. Its options and their defaults are the desktop's: Sync Auto-Target on, Show Monsters on, Show
// Players / NPCs / PvP / Party off, sorted by distance with the nearest on top. A row shows what the desktop's does: the
// name and the health bar (coloured by the health bands), the attacked creature framed.
//
// The auto-target key (Space; Shift held: start again from the nearest; Ctrl changes nothing) attacks the next creature
// not tried lately:
//   - the list open with Sync on: its rows from the top, first those on the player's floor (under 2 high from the
//     player), then the rest;
//   - otherwise the creatures round the player, nearest first, those on the player's floor before any other: monsters
//     while Show Monsters is on, a player only when both sides have PvP on, it is not in a party, and Show Players and
//     Show PvP are both on; never an NPC.
// Each attack joins the "tried" list; the oldest tried one leaves it every 2 s, so a press a moment later starts again
// from the nearest (which attacks the target again: the server's toggle, as on the desktop). Nothing left: "No target
// found." and the tried list empties.

export const KIND_PLAYER = 1, KIND_NPC = 2, KIND_MONSTER = 3;
// the page's kinds (world/state.js kindOf) -> the desktop's; a parked mount is no creature of the list
export const KIND_OF = { player: KIND_PLAYER, npc: KIND_NPC, monster: KIND_MONSTER, boss: KIND_MONSTER, summon: KIND_MONSTER };

// the conditions' bits (condition c -> bit c-1): Party 4, Party Leader 5, White Skull (PvP on) 6
export const BIT_PARTY = 1 << 3, BIT_LEADER = 1 << 4, BIT_PVP = 1 << 5;

export const SORT_OFF = 0, SORT_UP = 1, SORT_DOWN = 2;
export const DEFAULT_OPTIONS = Object.freeze({ sync: true, players: false, monsters: true, npcs: false, pvp: false, party: false,
  summons: true, playerSummons: true, sortHealth: SORT_OFF, sortDistance: SORT_DOWN });
// the options window's rows, top to bottom (the desktop's): [key, the sort it sets or null]
export const OPTION_ROWS = [["sync", null], ["players", null], ["monsters", null], ["npcs", null], ["pvp", null], ["party", null], ["summons", null], ["playerSummons", null],
  ["sortHealth", SORT_UP], ["sortHealth", SORT_DOWN], ["sortDistance", SORT_UP], ["sortDistance", SORT_DOWN]];

export const TRIED_EXPIRE_MS = 2000;   // the oldest tried creature leaves the list this often
export const FLOOR_HEIGHT = 2;         // under this far up or down: the player's own floor

export function radiusOf(range) {
  const r = (Number(range) || 0) * 0.1 + 5;
  return r < 10 ? 10 : r > 20 ? 20 : r;
}

const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const pct = (c) => (c.maxHealth > 0 ? c.health / c.maxHealth : 0);
const has = (c, bit) => !!((c.conditions ?? 0) & bit);

// the options read from a stored copy: unknown keys dropped, bad values back to the defaults
export function readOptions(stored) {
  const o = { ...DEFAULT_OPTIONS };
  if (!stored || typeof stored !== "object") return o;
  for (const k of ["sync", "players", "monsters", "npcs", "pvp", "party", "summons", "playerSummons"]) if (typeof stored[k] === "boolean") o[k] = stored[k];
  for (const k of ["sortHealth", "sortDistance"]) if ([SORT_OFF, SORT_UP, SORT_DOWN].includes(stored[k])) o[k] = stored[k];
  return o;
}

// one option row clicked: a show / sync switch flips; a sort row switches its own way on, or off when it is the one on
export function toggleOption(opts, key, sort = null) {
  if (sort == null) return { ...opts, [key]: !opts[key] };
  return { ...opts, [key]: opts[key] === sort ? SORT_OFF : sort };
}

// Show Summons / Show Summons (player), the desktop's two rows (both on by default): a creature the server marked as a summon
// (net/summonrec.js: kind 1 a player's, 2 a monster's) of a kind whose row is cleared is in neither the list nor the key's picks.
// An unmarked creature (kind 0) is never hidden by them.
export const summonHidden = (kind, opts) => (kind === 2 && !opts.summons) || (kind === 1 && !opts.playerSummons);
// the creatures without those the summon rows hide (marks: a SummonMark table; the same array back when none is hidden)
export function withoutHiddenSummons(creatures, marks, opts) {
  if (opts.summons && opts.playerSummons) return creatures;
  return creatures.filter((c) => !summonHidden(marks?.kind?.(c.id) ?? 0, opts));
}

// whether creature c may be in the list at all (kind, alive, the show options)
export function listable(c, opts) {
  const kind = KIND_OF[c.kind];
  if (!kind || c.dying || !(c.health > 0) || c.hidden) return false;
  if (kind === KIND_NPC && !opts.npcs) return false;
  if (kind === KIND_MONSTER && !opts.monsters) return false;
  if (kind === KIND_PLAYER && !opts.players) return false;
  if (!opts.pvp && has(c, BIT_PVP)) return false;
  if (!opts.party && (has(c, BIT_PARTY) || has(c, BIT_LEADER))) return false;
  return true;
}

// The list's rows, top to bottom: creatures (an iterable of {id, kind, pos, health, maxHealth, conditions, dying}), me
// (the player's position), the options, the range stat; seen: a Map id -> when it first came into the list (the order
// without a sort: the newest on top), kept by the caller between calls.
export function battleRows(creatures, me, opts, range, seen = new Map(), now = 0) {
  const R = radiusOf(range), rows = [];
  for (const c of creatures) {
    if (!c || !c.pos || !listable(c, opts)) continue;
    const d = dist3(c.pos, me);
    if (d > R) continue;
    if (!seen.has(c.id)) seen.set(c.id, now);
    rows.push({ c, d, hp: pct(c), at: seen.get(c.id) });
  }
  for (const id of [...seen.keys()]) if (!rows.some((r) => r.c.id === id)) seen.delete(id);
  // the desktop sorts by distance, then by health (health decides when both are on); without either: the newest first
  rows.sort((a, b) => {
    if (opts.sortHealth === SORT_UP && a.hp !== b.hp) return b.hp - a.hp;      // the healthiest on top
    if (opts.sortHealth === SORT_DOWN && a.hp !== b.hp) return a.hp - b.hp;    // the weakest on top
    if (opts.sortDistance === SORT_DOWN && a.d !== b.d) return a.d - b.d;      // the nearest on top
    if (opts.sortDistance === SORT_UP && a.d !== b.d) return b.d - a.d;        // the farthest on top
    return b.at - a.at || b.c.id - a.c.id;
  });
  return rows.map((r) => r.c);
}

// The creatures round the player that the key may take (the list closed or Sync off), in the order it tries them: the
// cells it looks in widen with height (none below the radius, twice the radius at its top), as the desktop's search does;
// those on the player's floor first, each part nearest first.
export function nearbyOrder(creatures, me, range) {
  const R = Math.round(radiusOf(range)), out = [];
  for (const c of creatures) {
    if (!c || !c.pos || !KIND_OF[c.kind]) continue;
    const dy = Math.round(c.pos.y - me.y);
    if (dy < -R || dy > R) continue;
    const half = dy + R;
    if (Math.abs(Math.round(c.pos.x) - Math.round(me.x)) > half || Math.abs(Math.round(c.pos.z) - Math.round(me.z)) > half) continue;
    const away = Math.abs(c.pos.y - me.y) >= FLOOR_HEIGHT ? 1000 : 0;
    out.push({ c, key: dist3(c.pos, me) + away });
  }
  return out.sort((a, b) => a.key - b.key || a.c.id - b.c.id).map((o) => o.c);
}

// whether the key may take creature c from round the player (not from the list): opts the list's options, mine the
// player's own conditions
export function keyTakes(c, opts, mine) {
  const kind = KIND_OF[c.kind];
  if (!kind || kind === KIND_NPC || c.dying || !(c.health > 0) || c.hidden) return false;
  if (kind === KIND_MONSTER) return !!opts.monsters;
  return has({ conditions: mine }, BIT_PVP) && has(c, BIT_PVP) && !has(c, BIT_PARTY) && !has(c, BIT_LEADER) && !!opts.players && !!opts.pvp;
}

// The key's memory of the creatures it attacked lately.
export class AutoTarget {
  constructor() { this.tried = []; this.clock = null; }
  // the time passing: the oldest tried creature leaves every TRIED_EXPIRE_MS (a clock of its own, as the desktop's)
  tick(now) {
    if (this.clock == null) { this.clock = now; return; }
    while (now - this.clock >= TRIED_EXPIRE_MS) { this.clock += TRIED_EXPIRE_MS; this.tried.shift(); }
  }
  forget() { this.tried = []; }
  // One press -> { id } (attack it) or { none: true } ("No target found."). rows: the list's rows top to bottom when the
  // list is open with Sync on, else null; around: nearbyOrder's creatures; me: the player's position; mine: its conditions.
  press({ rows = null, around = [], me, opts, mine = 0, shift = false, now = 0 }) {
    this.tick(now);
    if (shift) this.tried = [];
    let pick = null, failed = false;
    if (rows) {
      const fresh = rows.filter((c) => !this.tried.includes(c.id));
      pick = fresh.find((c) => Math.abs(c.pos.y - me.y) < FLOOR_HEIGHT) || fresh[0] || null;
      failed = !pick;
    } else {
      const left = around.filter((c) => !this.tried.includes(c.id));
      pick = left.find((c) => keyTakes(c, opts, mine)) || null;
      failed = !pick && around.length > 0;   // (nobody round at all: the desktop says so and keeps its list)
    }
    if (failed) this.tried = [];
    if (!pick) return { none: true };
    this.tried.push(pick.id);
    return { id: pick.id };
  }
}
