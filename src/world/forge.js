// The forge window's rules on the page, no DOM (ui/forgewin.js draws it). The server does the forging; the window only
// puts a pair on the anvil the way a player's two drags do, and reads the answer the server already sends:
// - the rule table: the ingots a rarity takes and its two odds (both break, up), a copy of the server's forging rule
//   table (it rolls; this only shows). The forging level is the count of the four forging quests held (0..4): at level
//   L the "up" share doubles on L% of the attempts, so the chance shown is up x (1 + L/100) (the doubled part comes out
//   of "one breaks");
// - the list: the pieces in the player's own open bag windows (not a chest's, a corpse's or the depot's) that may go on
//   the anvil: equipment, one to a stack, not an ingot, a bag only when it is known to be empty. Grouped by (type,
//   rarity); a group of two or more is a pair. Shown 9 a page, the pairs ready first;
// - Forge: the first piece then the second dropped from its bag window onto the anvil's top cell (the ordinary
//   MoveContainerToMap); the server keeps the first and forges when the second lands; the ingots come off the bags. When
//   one of the player's own pieces of that item and rarity already lies there, only one drop goes (the server forges
//   on every drop that finds a pair: two drops onto a leftover would forge twice);
// - the outcome: the forge effect (Effect 136) at the piece, then for a loss the "forging failed" message (Message 25:
//   1 one piece broke, 2 both). The effect and no message = the piece went up a rarity; no effect at all = nothing
//   happened (the pieces lie on the anvil);
// - the result into the bag: after an outcome that leaves a piece (up, or one broke) and its animation, the piece on the
//   anvil is moved into the worn bag (the ordinary MoveMapToInventory onto the backpack slot: the server puts it into the
//   bag worn there). Gone from the anvil = moved; still there a moment later = the bag had no room.
import { moveContainerToMap, moveMapToInventory, windowPos } from "../net/itemrecs.js";
import { SLOT_BACKPACK } from "./items.js";
import { ON_MAP } from "./loot.js";
import { isDepotWindow } from "./depot.js";
import { ANVILS } from "./anvils.data.js";

export const RARITIES = 5;                 // Common .. Legendary
export const LEVEL_MAX = 4;                // four forging quests
export const PER_PAGE = 9;                 // the bag row's slots
export const EFFECT_FORGE = 136;           // the server's forge effect, sent to everyone near at every attempt
export const MSG_FORGING_FAILED = 25;
export const ARG_U8 = 6;                   // a Message argument's typecode for one byte
export const FORGE_QUESTS = [1279, 1234, 1322, 1290];   // the four forging quests (the game's Professions counter)
export const HOUSE_ANVILS = [335, 336, 337, 338];       // the house anvils: ground items, a piece is put on their cell
export const REACH = 5.5;                  // the server takes a drop under 6 cells flat (half a cell kept: the predicted place)
export const FLOORS = 2;                   // ... and under 2 floors

// rarity -> [ingot item type, how many]; [both break %, up %]. The server's forging rule table, copied.
export const INGOTS = [[330, 1], [331, 2], [332, 3], [333, 5]];
export const ODDS = [[25, 25], [5, 15], [0, 5], [0, 1]];
export const isIngot = (type) => type >= 330 && type <= 333;
export const ingotType = (rarity) => (rarity >= 0 && rarity < 4 ? INGOTS[rarity][0] : 0);
export const ingotNeed = (rarity) => (rarity >= 0 && rarity < 4 ? INGOTS[rarity][1] : 0);

// the forging level: the forging quests held (0..4)
export const forgeLevel = (quests) => Math.min(LEVEL_MAX, FORGE_QUESTS.filter((q) => quests?.has?.(q)).length);

// each outcome's chance for a pair of `rarity` at forging level `level` (0..4): {ok, up, one, both} in percent; ok false
// for a rarity that does not forge (Legendary)
export function chance(rarity, level) {
  if (!(rarity >= 0 && rarity <= 3)) return { ok: false, up: 0, one: 0, both: 0 };
  const L = Math.max(0, Math.min(LEVEL_MAX, level | 0)), p = L / 100;
  const [both, up] = ODDS[rarity];
  const up1 = Math.min(up, 100 - both), up2 = Math.min(2 * up, 100 - both);
  const u = (1 - p) * up1 + p * up2;
  return { ok: true, up: u, one: 100 - both - u, both };
}
// a percentage as the window writes it: up to two decimals, no trailing zeros, the language's decimal mark ("15,3%")
export function pct(v, comma = false) {
  let s = (v + 1e-9).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  if (comma) s = s.replace(".", ",");
  return `${s}%`;
}

// ---- the list -------------------------------------------------------------------------------------------------------
// the player's own bag windows (not one lying on the map, not the depot's) -> [[index, window], ...] in index order
export const bagWindows = (windows) =>
  [...windows].filter(([, w]) => !(w.flags & ON_MAP) && !isDepotWindow(w)).sort((a, b) => a[0] - b[0]);
// a bag whose window is open says what it holds; one never opened is not known to be empty
function knownEmpty(windows, id) {
  for (const w of windows.values()) if (w.containerId === id) return w.items.length === 0;
  return false;
}
// why a piece may not go on the anvil (null: it may). table: the item table (items.json); windows: to know a bag empty
export function leftOutWhy(it, table, windows = new Map()) {
  const row = table?.[String(it.itemType)];
  if (!(it.itemType > 0)) return "no item";
  if (isIngot(it.itemType)) return "an ingot";
  if (!row || !(row.slots?.length > 0)) return "not equipment";
  if ((row.stack ?? 1) !== 1) return "stacks";
  if ((row.bag | 0) > 0 && !knownEmpty(windows, it.itemId)) return "a bag not known to be empty";
  return null;
}
// what the open bag windows hold: [{itemId, itemType, rarity, count, index, slot}] in window then slot order
export function bagItems(windows) {
  const out = [];
  for (const [index, w] of bagWindows(windows)) w.items.forEach((it, slot) => out.push({ ...it, index, slot }));
  return out;
}
// the ingots carried by rarity (an ingot stack counts its count)
export function ingotsHave(items) {
  const have = [0, 0, 0, 0];
  for (const it of items) for (let r = 0; r < 4; r++) if (it.itemType === INGOTS[r][0]) have[r] += it.count > 0 ? it.count : 1;
  return have;
}
// the listable pieces grouped by (type, rarity), in the order their first piece comes: [{type, rarity, n, pieces: [the
// first two]}]
export function groups(items, table, windows) {
  const out = [];
  for (const it of items) {
    if (leftOutWhy(it, table, windows)) continue;
    let g = out.find((q) => q.type === it.itemType && q.rarity === (it.rarity | 0));
    if (!g) out.push(g = { type: it.itemType, rarity: it.rarity | 0, n: 0, pieces: [] });
    if (g.pieces.length < 2) g.pieces.push(it);
    g.n++;
  }
  return out;
}
export const READY = 0, NOT_ONE = 1, NOT_MAX = 2, NOT_INGOTS = 3;
// what a group needs: READY, else why not
export function ready(g, have) {
  if (g.rarity >= 4) return NOT_MAX;
  if (g.n < 2) return NOT_ONE;
  if (have[g.rarity] < ingotNeed(g.rarity)) return NOT_INGOTS;
  return READY;
}
// the order the row shows: the ready pairs first, then the rest, each in list order
export const ordered = (gs, have) => [...gs.filter((g) => ready(g, have) === READY), ...gs.filter((g) => ready(g, have) !== READY)];
export const pages = (n) => (n <= 0 ? 1 : Math.ceil(n / PER_PAGE));
export const pageClamp = (page, n) => Math.max(0, Math.min(pages(n) - 1, page | 0));

// ---- the anvils -----------------------------------------------------------------------------------------------------
// an anvil as the window keeps it: {x, y, z} its top cell (where a piece is put), house: a house anvil's item id
export const mapAnvil = ([x, y, z]) => ({ x, y: y + 1, z, house: 0 });
export const houseAnvil = (it) => ({ x: Math.round(it.pos.x), y: it.pos.y, z: Math.round(it.pos.z), house: it.id });
// the anvil a game point lies in (a click's hit): its cube [x, y - 1 .. y] rounded, with half a cell of slack
export function anvilAt(p, anvils = ANVILS) {
  if (!p) return null;
  for (const a of anvils) if (Math.round(p.x) === a[0] && Math.round(p.z) === a[2] && p.y > a[1] - 1.6 && p.y < a[1] + 0.8) return mapAnvil(a);
  return null;
}
// the map's anvils within r cells of p (x and z) and 3 floors' height, as top cells
export const anvilsNear = (p, r = 14, anvils = ANVILS) =>
  anvils.filter(([x, y, z]) => Math.abs(x - p.x) <= r && Math.abs(z - p.z) <= r && Math.abs(y - p.y) < 3).map(mapAnvil);
// the house anvils lying near p among the ground items (world.items)
export const houseAnvilsNear = (items, p, r = 14) =>
  [...items.values()].filter((it) => HOUSE_ANVILS.includes(it.itemType) && Math.abs(it.pos.x - p.x) <= r && Math.abs(it.pos.z - p.z) <= r && Math.abs(it.pos.y - p.y) < 3).map(houseAnvil);
// a drop on the anvil reaches from where we stand (the server's: under 6 cells flat, under 2 floors)
export const inReach = (anvil, me) => !!me && Math.hypot(anvil.x - me.x, anvil.z - me.z) <= REACH && Math.abs(anvil.y - me.y) < FLOORS + 1;
// the player's own pieces of `type` at `rarity` lying on the anvil's top cell (a piece on an anvil is shown only to who
// put it there) -> the ground items, nearest first
export function onAnvil(items, anvil, type, rarity) {
  const out = [];
  for (const it of items.values()) {
    if (it.itemType !== type || (it.rarity | 0) !== rarity || it.id === anvil.house) continue;
    if (Math.abs(it.pos.x - anvil.x) > 0.6 || Math.abs(it.pos.z - anvil.z) > 0.6 || Math.abs(it.pos.y - anvil.y) > 1.6) continue;
    out.push(it);
  }
  return out;
}

// ---- the requests ---------------------------------------------------------------------------------------------------
// one piece from its bag window onto the anvil's top cell (the drag's own bytes)
export const dropRequest = (piece, anvil) => moveContainerToMap(windowPos(piece.index, piece.slot), piece.itemId, 1, { x: anvil.x, y: anvil.y, z: anvil.z });
// the piece on the anvil into the bag worn on the back (the drag onto the backpack slot)
export const toBagRequest = (it) => moveMapToInventory(it.pos, it.id, it.count || 1, SLOT_BACKPACK);
// Forge: what to send for group `g` at `anvil` -> {drops: [records], keep, other} or {why} (nothing sent)
export function forgeRequests(g, anvil, have, leftOnAnvil) {
  if (!g) return { why: "no pair picked" };
  if (g.rarity >= 4) return { why: "already the highest" };
  if (have[g.rarity] < ingotNeed(g.rarity)) return { why: "missing ingots" };
  const drops = leftOnAnvil >= 1 ? 1 : 2;
  if (g.pieces.length < drops) return { why: "not a pair" };
  const ps = g.pieces.slice(0, drops);
  return { drops: ps.map((p) => dropRequest(p, anvil)), keep: drops === 2 ? ps[0].itemId : 0, other: ps[drops - 1].itemId, uses: drops === 1 };
}

// ---- the records ----------------------------------------------------------------------------------------------------
// the forging-failed message: 2 both pieces broke, any other value one; else 0 (not that message)
export function failedOf(rec) {
  if (rec?.type !== "Message" || rec.kind !== MSG_FORGING_FAILED || !rec.args?.length || rec.args[0][0] !== ARG_U8) return 0;
  return Number(rec.args[0][1]) === 2 ? 2 : 1;
}
// the forge effect at this anvil
export const forgeEffectAt = (rec, anvil) =>
  rec?.type === "Effect" && rec.effectType === EFFECT_FORGE && !!rec.pos && !!anvil && Math.abs(rec.pos.x - anvil.x) < 1.6 && Math.abs(rec.pos.z - anvil.z) < 1.6;

// ---- one forge, from the click to the result ------------------------------------------------------------------------
export const RUN = { idle: 0, sent: 1, effect: 2, done: 3 };
export const OUT = { none: 0, up: 1, one: 2, both: 3, nothing: 4 };   // nothing: no forge came (the pieces lie on the anvil)
export const WAIT_EFFECT_MS = 2500;    // the drops sent, the effect expected within
export const WAIT_MESSAGE_MS = 600;    // the effect seen, a loss's message expected within (it comes in the same reply)
export class ForgeRun {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { state: RUN.idle, outcome: OUT.none, type: 0, rarity: -1, keep: 0, other: 0, sentAt: 0, effectAt: 0 }); }
  start(type, rarity, keep, other, now) { this.reset(); Object.assign(this, { state: RUN.sent, type, rarity, keep, other, sentAt: now }); }
  effect(now) { if (this.state === RUN.sent) { this.state = RUN.effect; this.effectAt = now; } }
  failed(which) { if (this.state === RUN.effect && which) { this.state = RUN.done; this.outcome = which === 2 ? OUT.both : OUT.one; } }
  // the clock: an effect with no loss message in time is the success; no effect in time is nothing
  tick(now) {
    if (this.state === RUN.effect && now - this.effectAt >= WAIT_MESSAGE_MS) { this.state = RUN.done; this.outcome = OUT.up; }
    else if (this.state === RUN.sent && now - this.sentAt >= WAIT_EFFECT_MS) { this.state = RUN.done; this.outcome = OUT.nothing; }
  }
  get inFlight() { return this.state === RUN.sent || this.state === RUN.effect; }
}
// the rarity of the piece lying on the anvil after an outcome (-1: none)
export const resultRarity = (outcome, rarity) =>
  outcome === OUT.up ? rarity + 1 : outcome === OUT.one || outcome === OUT.nothing ? rarity : -1;

// ---- the result into the bag ----------------------------------------------------------------------------------------
// held from the outcome until the window has shown the result (the animation's end), then WAIT until the piece shows
// on the anvil, then SENT; gone from the anvil = MOVED; still there after CONFIRM_MS = STAYED (no room in the bag); never
// seen = LOST (the line stays "on the anvil")
export const MV = { off: 0, wait: 1, sent: 2, moved: 3, stayed: 4, lost: 5, held: 6 };
export const MV_FIND_MS = 2000, MV_CONFIRM_MS = 2500;
export class ForgeMove {
  constructor() { this.state = MV.off; }
  begin(on, outcome, type, rarity, now) {
    Object.assign(this, { type, rarity: resultRarity(outcome, rarity), at: now, before: 0 });
    this.state = on && (outcome === OUT.up || outcome === OUT.one) && this.rarity >= 0 ? MV.held : MV.off;
  }
  release(now) { if (this.state === MV.held) { this.state = MV.wait; this.at = now; } }
  // one look at the anvil (the player's own pieces of that item and rarity there) -> true when the move must go now
  step(onAnvil, now) {
    if (this.state === MV.wait) {
      if (onAnvil > 0) { this.state = MV.sent; this.before = onAnvil; this.at = now; return true; }
      if (now - this.at >= MV_FIND_MS) this.state = MV.lost;
    } else if (this.state === MV.sent) {
      if (onAnvil < this.before) this.state = MV.moved;
      else if (now - this.at >= MV_CONFIRM_MS) this.state = MV.stayed;
    }
    return false;
  }
  failed() { if (this.state === MV.wait || this.state === MV.sent) this.state = MV.stayed; }
  get pending() { return this.state === MV.held || this.state === MV.wait || this.state === MV.sent; }
}

// ---- the hammer animation after Forge: three blows with sparks while the pieces heat, then the result (the piece rises
// into the upper slot with a glow, or a piece breaks into dust), about 1.5 s in all; the result's text shows at the end.
// The server's answer only says WHICH result plays: when it comes before the blows end, the result waits for them; when
// later, the hammer rests raised over the hot pieces until it comes.
export const ANIM = { strikes: [180, 480, 780], resultMs: 950, riseMs: 350, tailMs: 550, fallMs: 110, liftMs: 140, sparkMs: 420,
  giveUpMs: 4000, raised: -25, down: 37 };
// the frame `t` ms after Forge; knownAt: ms after Forge the server's result was known, or -1 while it is not
export function animAt(t, knownAt) {
  const a = { hammerOn: false, hammer: ANIM.raised, shake: 0, heat: 0, strike: -1, sinceStrike: 0, result: false, k: 0, rise: 0, over: false };
  const start = knownAt < 0 ? Infinity : Math.max(knownAt, ANIM.resultMs);
  if (t >= start) {
    const d = t - start;
    return { ...a, result: true, heat: 1, k: Math.min(1, d / ANIM.tailMs), rise: Math.min(1, d / ANIM.riseMs), over: d >= ANIM.tailMs };
  }
  if (knownAt < 0 && t >= ANIM.giveUpMs) return { ...a, over: true };   // (no answer at all: the window never stays busy)
  a.hammerOn = true;
  const last = ANIM.strikes[ANIM.strikes.length - 1];
  a.heat = t >= last ? 1 : t / last;
  ANIM.strikes.forEach((at, s) => {
    if (t + ANIM.fallMs >= at && t < at) {   // falling: fast at the end
      const q = (at - t) / ANIM.fallMs;
      a.hammer = Math.max(a.hammer, ANIM.down - (ANIM.down - ANIM.raised) * q * q);
    } else if (t >= at && t < at + ANIM.liftMs) {   // lifting, slower
      a.hammer = Math.max(a.hammer, ANIM.down - (ANIM.down - ANIM.raised) * (t - at) / ANIM.liftMs);
    }
    if (t >= at) { a.strike = s; a.sinceStrike = t - at; }
  });
  if (a.strike >= 0 && a.sinceStrike < 80) a.shake = Math.floor(a.sinceStrike / 20) % 2 ? -2 : 2;
  return a;
}
// a pick or Forge may act now: not while a forge is unanswered, nor while the last forge's animation plays (a second
// forge then would be a real one and the first result would never show)
export const mayAct = (inFlight, started, t, knownAt) => !inFlight && (!started || animAt(t, knownAt).over);

// ---- the words: the desktop's approved wording (pt, en, es); zh the page's own -------------------------------------
export const RARITY_WORDS = {
  en: ["Common", "Uncommon", "Rare", "Epic", "Legendary"],
  pt: ["Comum", "Incomum", "Raro", "Épico", "Lendário"],
  es: ["Común", "Infrecuente", "Raro", "Épico", "Legendario"],
  zh: ["普通", "优良", "稀有", "史诗", "传说"],
};
export const WORDS = {
  en: { title: "Anvil", forge: "Forge", again: "Forge another", ok: "OK", result: "result", ifUp: "if it goes up: {0}", first: "1st piece",
    second: "2nd piece", ingots: "{0} ingot{1}", carried: "carried: {0}", chance: "Chance", levelN: "level {0}", rowUp: "Goes up to {0}",
    rowOne: "One breaks", rowBoth: "Both break", levelLine: "Each level: a 1% chance the up chance doubles. Yours: {0}%.",
    levelTop: "Forging level {0} of {1}", fromBag: "From your bag", only: "equipment only; bags only when empty", prev: "< Previous",
    next: "Next >", page: "Page {0} of {1}", leftOut: "Ingots, fish and what is not equipment are not listed.",
    pick: "Click a piece in your bag: the pair goes on the anvil.", helpTitle: "How it works",
    help: "Forging is instant and cannot be undone. The pieces and the ingots are used up at once. Result: both break, one breaks, or you get the piece at the next rarity. Both only break on Common and Uncommon pieces.",
    doneUp: "Forge complete: {0} is now {1}.", doneOne: "One piece broke. You kept {0} ({1}).", doneBoth: "Both pieces broke.",
    onAnvil: "The piece is on the anvil.", usesAnvil: "Uses the piece already on the anvil.", nothing: "Nothing happened: the pieces are on the anvil.",
    far: "Too far from the anvil.", needIngots: "Missing ingots: {0} {1}.", still: "Still ready: {0}.", noneReady: "No pair ready.",
    notOne: "only one", notMax: "already the highest", toBag: "The piece went to your bag.", noRoom: "No room in the bag: the piece stayed on the anvil.",
    close: "Close" },
  pt: { title: "Bigorna", forge: "Forjar", again: "Forjar outra", ok: "OK", result: "resultado", ifUp: "se subir: {0}", first: "1ª peça",
    second: "2ª peça", ingots: "{0} barra{1}", carried: "na bolsa: {0}", chance: "Chance", levelN: "nível {0}", rowUp: "Sobe para {0}",
    rowOne: "Uma se parte", rowBoth: "As duas se partem", levelLine: "Cada nível: 1% de chance de a chance de subir dobrar. Hoje: {0}%.",
    levelTop: "Nível de Forja {0} de {1}", fromBag: "Da sua bolsa", only: "só equipamentos; bolsas só vazias", prev: "< Anterior",
    next: "Próxima >", page: "Página {0} de {1}", leftOut: "Barras, peixes e o que não é equipamento não aparecem.",
    pick: "Clique numa peça da bolsa: o par vai para a bigorna.", helpTitle: "Como funciona",
    help: "Forjar é instantâneo e não pode ser desfeito. As peças e as barras são consumidas na hora. Resultado: as duas se partem, uma se parte, ou você recebe a peça na raridade seguinte. As duas só se partem em peças Comuns e Incomuns.",
    doneUp: "Forja concluída: {0} agora é {1}.", doneOne: "Uma peça se partiu. Você ficou com {0} ({1}).", doneBoth: "As duas peças se partiram.",
    onAnvil: "A peça ficou na bigorna.", usesAnvil: "Usa a peça que já está na bigorna.", nothing: "Nada aconteceu: as peças estão na bigorna.",
    far: "Longe demais da bigorna.", needIngots: "Faltam barras: {0} {1}.", still: "Ainda dá para forjar: {0}.", noneReady: "Nenhum par pronto.",
    notOne: "só uma", notMax: "já é a mais alta", toBag: "A peça foi para a bolsa.", noRoom: "Sem espaço na bolsa: a peça ficou na bigorna.",
    close: "Fechar" },
  es: { title: "Yunque", forge: "Forjar", again: "Forjar otra", ok: "OK", result: "resultado", ifUp: "si sube: {0}", first: "1.ª pieza",
    second: "2.ª pieza", ingots: "{0} lingote{1}", carried: "en la bolsa: {0}", chance: "Probabilidad", levelN: "nivel {0}", rowUp: "Sube a {0}",
    rowOne: "Una se rompe", rowBoth: "Las dos se rompen", levelLine: "Cada nivel: 1% de probabilidad de que la de subir se duplique. Hoy: {0}%.",
    levelTop: "Nivel de Forja {0} de {1}", fromBag: "De tu bolsa", only: "solo equipo; bolsas solo vacías", prev: "< Anterior",
    next: "Siguiente >", page: "Página {0} de {1}", leftOut: "Lingotes, peces y lo que no es equipo no aparecen.",
    pick: "Haz clic en una pieza de la bolsa: el par va al yunque.", helpTitle: "Cómo funciona",
    help: "Forjar es instantáneo y no se puede deshacer. Las piezas y los lingotes se consumen al momento. Resultado: las dos se rompen, una se rompe, o recibes la pieza en la rareza siguiente. Las dos solo se rompen en piezas Comunes e Infrecuentes.",
    doneUp: "Forja completada: {0} ahora es {1}.", doneOne: "Una pieza se rompió. Te quedaste con {0} ({1}).", doneBoth: "Las dos piezas se rompieron.",
    onAnvil: "La pieza quedó en el yunque.", usesAnvil: "Usa la pieza que ya está en el yunque.", nothing: "No pasó nada: las piezas están en el yunque.",
    far: "Demasiado lejos del yunque.", needIngots: "Faltan lingotes: {0} {1}.", still: "Aún se puede forjar: {0}.", noneReady: "Ningún par listo.",
    notOne: "solo una", notMax: "ya es la más alta", toBag: "La pieza fue a la bolsa.", noRoom: "No hay espacio en la bolsa: la pieza quedó en el yunque.",
    close: "Cerrar" },
  zh: { title: "铁砧", forge: "锻造", again: "再锻造一次", ok: "确定", result: "结果", ifUp: "若升级：{0}", first: "第一件", second: "第二件",
    ingots: "{0} 块锭{1}", carried: "携带：{0}", chance: "几率", levelN: "等级 {0}", rowUp: "升为{0}", rowOne: "损坏一件", rowBoth: "两件都损坏",
    levelLine: "每级：升级几率翻倍的机会 +1%。当前：{0}%。", levelTop: "锻造等级 {0} / {1}", fromBag: "来自你的背包",
    only: "仅限装备；背包须为空", prev: "< 上一页", next: "下一页 >", page: "第 {0} / {1} 页", leftOut: "锭、鱼和非装备物品不会列出。",
    pick: "点击背包中的一件物品：这一对会放上铁砧。", helpTitle: "说明",
    help: "锻造立即完成，无法撤销。物品和锭会立刻消耗。结果：两件都损坏、损坏一件，或得到下一稀有度的物品。只有普通和优良物品才会两件都损坏。",
    doneUp: "锻造完成：{0} 现在是{1}。", doneOne: "一件物品损坏了。你保留了 {0}（{1}）。", doneBoth: "两件物品都损坏了。",
    onAnvil: "物品留在铁砧上。", usesAnvil: "使用铁砧上已有的物品。", nothing: "什么也没发生：物品在铁砧上。", far: "离铁砧太远。",
    needIngots: "缺少锭：{0} 块{1}。", still: "仍可锻造：{0}。", noneReady: "没有可锻造的一对。", notOne: "只有一件", notMax: "已是最高",
    toBag: "物品已放入背包。", noRoom: "背包没有空间：物品留在铁砧上。", close: "关闭" },
};
// a line with its {0} {1} filled
export const fill = (s, ...a) => String(s).replace(/\{(\d)\}/g, (_, i) => String(a[+i] ?? ""));
export const rarityWord = (lang, r) => (RARITY_WORDS[lang] || RARITY_WORDS.en)[r] ?? "?";
// the line under the result: where the piece is (null: none). Both broke: nothing lies there; the move under way: nothing yet
export function afterWord(outcome, move) {
  if (outcome === OUT.none || outcome === OUT.both) return null;
  if (move === MV.moved) return "toBag";
  if (move === MV.stayed) return "noRoom";
  if (move === MV.held || move === MV.wait || move === MV.sent) return null;
  return "onAnvil";
}
// the result line of an outcome (name: the piece's name, English as everywhere)
export function resultLine(W, lang, outcome, name, rarity) {
  const rr = resultRarity(outcome, rarity);
  switch (outcome) {
    case OUT.up: return fill(W.doneUp, name, rarityWord(lang, rr));
    case OUT.one: return fill(W.doneOne, name, rarityWord(lang, rr));
    case OUT.both: return W.doneBoth;
    case OUT.nothing: return W.nothing;
    default: return "";
  }
}
