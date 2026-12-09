// Fishing on the page, no DOM: the spots the server keeps us told of (SpotList, SpotGone), our fishing action
// (ActionStart kind 5 until its ActionEnd), a bite's bar (FishBite: its curve, the press, the grade), the result
// (FishCatch), and every fisher we see (ActorAction kind 5, ActorFish: the cast, the bite's twitch, the reel). As the
// desktop: the bar's clock starts at the first frame it is drawn, the press sends the elapsed whole milliseconds that
// frame was drawn with and the curve's position there, once per bite, never under 120 ms nor past the bar; the server
// times the press itself and grades it from the curve.
import "../net/fishrecs.js";
import { CAP_FISH, KIND_FISH, SPOT, SPOT_FLAG, GRADE, PHASE, TEXT_GRADE, CATCH_FLAG, FISH_END } from "../net/fishrecs.js";
import { wordsFor } from "../ui/words.js";

export const MIN_PRESS_MS = 120;     // a press under this is not sent (the bite stays armed)
export const BAR_HIDE_AFTER_MS = 1500;   // with no answer, the bar goes this long after its end
export const GRADE_SHOW_MS = 1000;   // the grade word stays this long over the bar
export const REACH = 6;              // a spot within this many cells (x/z, the larger of the two) can be fished from here
export const DRAW_CELLS = 26, DRAW_UP = 3, DRAW_MOST = 8;   // the rings drawn: ready spots this near, the nearest 8
export const SEED_MOD = 6283;
export const FISHER_FORGET_MS = 600000;   // a fisher with no word for this long is no longer drawn fishing
// the server's sale multiplier by rarity (an NPC pays round-half-up(price x this) for a fish of that rarity)
export const SALE_RARITY = [1, 1.25, 1.6, 2.2, 3.5];

// the bar's position at `e` ms, in whole per mille: the server's curve, exactly (0 linear, 1 squared, 2 a wobble, 3 squared
// with a wobble; the wobble's phase from the seed)
export function curve(kind, barMs, seed, e) {
  const u = Math.min(1, Math.max(0, e / barMs));
  const phi = (seed % SEED_MOD) / 1000;
  let v;
  if (kind === 0) v = u;
  else if (kind === 1) v = u * u;
  else v = Math.min(1, Math.max(0, (kind === 3 ? u * u : u) + 0.05 * Math.sin(6 * Math.PI * u + phi)));
  return Math.floor(1000 * v + 0.5);
}

// the grade a position earns: the Perfect band, the Good band, else a miss (the server's own rule, for the bar's colours:
// the server grades from the curve at the elapsed time it was sent)
export function gradeAt(bite, pos) {
  const off = Math.abs(pos - bite.center);
  return off <= bite.perfectHalf ? GRADE.perfect : off <= bite.goodHalf ? GRADE.good : GRADE.missed;
}

// a fish's price at an NPC that buys it at `price`: round half up of price x its rarity's multiplier
export const salePrice = (price, rarity) => Math.floor(price * (SALE_RARITY[rarity] ?? 1) + 0.5);

// a fish's weight as the server writes it: grams under a kilo, else kilos with one decimal (a decimal comma in Portuguese
// and Spanish)
export function fmtWeight(g, lang = "en") {
  if (g < 1000) return `${g} g`;
  const k = (g / 1000).toFixed(1);
  return `${lang === "en" ? k : k.replace(".", ",")} kg`;
}

export const WORDS = {
  pt: { grades: ["Perfeito!", "Bom", "Errou", "Tarde demais", "Recusado"], rarity: ["Comum", "Incomum", "Raro", "Épico", "Lendário"],
    fish: "Pescar", hook: "Fisgar", stop: "Parar", nothing: "Nada veio.", record: "Recorde pessoal!", serverRecord: "Recorde do servidor!",
    creature: "Algo grande pegou a isca!", walk: "Indo até a água", noWay: "Sem caminho até a água", key: "F" },
  en: { grades: ["Perfect!", "Good", "Missed", "Too late", "Refused"], rarity: ["Common", "Uncommon", "Rare", "Epic", "Legendary"],
    fish: "Fish", hook: "Hook", stop: "Stop", nothing: "Nothing came.", record: "Personal record!", serverRecord: "Server record!",
    creature: "Something big took the bait!", walk: "Walking to the water", noWay: "No way to the water", key: "F" },
  es: { grades: ["¡Perfecto!", "Bien", "Fallaste", "Demasiado tarde", "Rechazado"], rarity: ["Común", "Poco común", "Raro", "Épico", "Legendario"],
    fish: "Pescar", hook: "Enganchar", stop: "Parar", nothing: "No salió nada.", record: "¡Récord personal!", serverRecord: "¡Récord del servidor!",
    creature: "¡Algo grande mordió el cebo!", walk: "Yendo al agua", noWay: "No hay camino al agua", key: "F" },
  zh: { grades: ["完美！", "不错", "错过", "太迟了", "被拒绝"], rarity: ["普通", "优良", "稀有", "史诗", "传说"],
    fish: "钓鱼", hook: "收竿", stop: "停止", nothing: "什么也没钓到。", record: "个人纪录！", serverRecord: "服务器纪录！",
    creature: "有个大家伙咬钩了！", walk: "正在走向水边", noWay: "无法到达水边", key: "F" },
};
// the refusals and stops of a fishing action, by ActionEnd reason, for the pages whose language the server does not
// speak (it writes English and Portuguese; a Spanish page shows its own)
export const END_WORDS = {
  es: { [FISH_END.bagFull]: "No tienes espacio en la bolsa para lo que pesques aquí.", [FISH_END.spotGone]: "Este punto de pesca se agotó.",
    [FISH_END.rodWeak]: "Tu caña no es lo bastante fuerte para este punto.", [FISH_END.levelLow]: "Tu nivel de pesca es muy bajo para esta caña.",
    [FISH_END.noRod]: "Necesitas una caña de pescar en la mano.", [FISH_END.notSpot]: "Acércate más al punto de pesca.",
    [FISH_END.notYours]: "Esa caña no es tuya: solo quien la ganó puede usarla." },
  zh: { [FISH_END.bagFull]: "你的背包没有空间装下在这里钓到的东西。", [FISH_END.spotGone]: "这个钓点已经枯竭了。",
    [FISH_END.rodWeak]: "你的鱼竿不够结实，无法在这个钓点使用。", [FISH_END.levelLow]: "你的钓鱼等级太低，无法使用这根鱼竿。",
    [FISH_END.noRod]: "你需要手持一根鱼竿。", [FISH_END.notSpot]: "请靠近钓点一些。",
    [FISH_END.notYours]: "那根鱼竿不是你的：只有赢得它的人才能使用。" },
};

export class Fishing {
  constructor(world, { now = () => performance.now(), lang = "pt" } = {}) {
    this.world = world; this.now = now; this.lang = lang;
    this.W = wordsFor(WORDS, lang);
    this.listeners = new Set();
    this.reset();
    world.on((rec) => { const what = this.read(rec); if (what) for (const fn of this.listeners) fn(what, rec); });
  }
  reset() {
    this.caps = 0;
    this.spots = new Map();       // id -> {id, tier, state, flags, water, x, y, z, icon}
    this.action = null;           // {actionId, at}: our fishing action while it runs
    this.bite = null;             // the running bite: FishBite's fields, shownAt (first frame drawn), e (the last frame's ms), pressed
    this.result = null;           // {grade, word, at, catch}: the grade word over the bar, then the catch's card
    this.gradeWords = new Map();  // grade -> the server's word (SkillText 5), in the session's language
    this.fishers = new Map();     // actor id -> {phase, itemType, x, y, z, at, phaseAt}: everyone we see fishing (us too)
    this.lastEnd = null;          // the last ActionEnd of our fishing action: {reason, result}
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  get enabled() { return (this.caps & CAP_FISH) !== 0; }

  // a record -> what changed ("spots", "action", "bite", "catch", "fishers") or null
  read(rec) {
    switch (rec.type) {
      case "EnterGame": this.reset(); return "spots";
      case "SkillCaps": {
        this.caps = rec.caps;
        if (!this.enabled) { this.spots.clear(); this.bite = null; }
        return "spots";
      }
      case "SkillText":
        if (rec.what === TEXT_GRADE && rec.text) this.gradeWords.set(rec.actionId, rec.text);
        return null;
      case "SpotList":
        if (rec.op === 0) this.spots.clear();
        for (const s of rec.spots) this.spots.set(s.id, s);
        return "spots";
      case "SpotGone":
        for (const id of rec.ids) this.spots.delete(id);
        return "spots";
      case "ActionStart":
        if (rec.kind !== KIND_FISH) { if (this.action) { this.action = null; this.bite = null; } return null; }
        this.action = { actionId: rec.actionId, at: this.now() };
        this.bite = null; this.lastEnd = null;
        return "action";
      case "ActionEnd":
        // (a cast the server refused never started: its end has a fishing reason and no running action of ours)
        if (!this.action && rec.reason >= FISH_END.bagFull && rec.reason <= FISH_END.notYours) {
          this.lastEnd = { reason: rec.reason, result: rec.result, at: this.now() };
          return "action";
        }
        if (!this.action || rec.actionId !== this.action.actionId) return null;
        this.action = null; this.bite = null;
        this.lastEnd = { reason: rec.reason, result: rec.result, at: this.now() };
        this.fishers.delete(this.world.meId);
        return "action";
      case "FishBite":
        this.bite = { actionId: rec.actionId, biteId: rec.biteId, barMs: rec.barMs, curve: rec.curve, seed: rec.seed,
          center: rec.center, perfectHalf: rec.perfectHalf, goodHalf: rec.goodHalf, came: this.now(), shownAt: null, e: 0, pressed: null };
        this.result = null;
        return "bite";
      case "FishCatch": {
        if (this.bite && this.bite.biteId === rec.biteId && this.bite.actionId === rec.actionId) this.bite = null;
        const word = this.gradeWords.get(rec.grade) && this.lang !== "es" && this.lang !== "zh" ? this.gradeWords.get(rec.grade) : this.W.grades[rec.grade] || "";
        this.result = { grade: rec.grade, word, at: this.now(), catch: rec };
        return "catch";
      }
      case "ActorAction": {
        if (rec.kind === KIND_FISH) {
          const f = this.fishers.get(rec.actorId) || { phase: 0, itemType: 0, x: 0, y: 0, z: 0, phaseAt: this.now() };
          f.at = this.now();
          this.fishers.set(rec.actorId, f);
        } else this.fishers.delete(rec.actorId);
        return "fishers";
      }
      case "ActorFish": {
        const f = this.fishers.get(rec.actorId) || {};
        Object.assign(f, { phase: rec.phase, itemType: rec.itemType, x: rec.x, y: rec.y, z: rec.z, at: this.now(), phaseAt: this.now() });
        this.fishers.set(rec.actorId, f);
        return "fishers";
      }
      case "EntityDisappear":
        if (rec.creature && this.fishers.delete(rec.entityId)) return "fishers";
        return null;
      default: return null;
    }
  }

  // ---- the bar
  // a frame of the bar at `t`: the first one starts its clock; -> {e, pos} (e whole ms) or null (no bite, or it is over)
  frame(t = this.now()) {
    const b = this.bite;
    if (!b) return null;
    if (b.shownAt == null) b.shownAt = t;
    if (t - b.came > b.barMs + BAR_HIDE_AFTER_MS) { this.bite = null; return null; }
    if (b.pressed) return { e: b.pressed.e, pos: b.pressed.pos };
    b.e = Math.max(0, Math.floor(t - b.shownAt));
    return { e: b.e, pos: curve(b.curve, b.barMs, b.seed, b.e) };
  }
  // can a press be sent now: a bite drawn, not answered yet, its last frame within 120 ms .. the bar
  armed() {
    const b = this.bite;
    return !!b && b.shownAt != null && !b.pressed && b.e >= MIN_PRESS_MS && b.e <= b.barMs;
  }
  // the press: -> {actionId, biteId, e, pos} to send (the last drawn frame's numbers), or null (ignored: the bite stays armed)
  press() {
    if (!this.armed()) return null;
    const b = this.bite, pos = curve(b.curve, b.barMs, b.seed, b.e);
    b.pressed = { e: b.e, pos };
    return { actionId: b.actionId, biteId: b.biteId, e: b.e, pos };
  }
  // the grade word to show now over the bar (null when its second is over)
  gradeNow(t = this.now()) {
    const r = this.result;
    return r && t - r.at <= GRADE_SHOW_MS ? r : null;
  }

  // ---- the spots
  // the spots to draw around `me`: ready, within 26 cells across and 3 up or down, the nearest 8
  drawable(me) {
    if (!me || !this.enabled) return [];
    const out = [];
    for (const s of this.spots.values()) {
      if (s.state !== SPOT.ready) continue;
      const d = Math.max(Math.abs(s.x - me.x), Math.abs(s.z - me.z));
      if (d > DRAW_CELLS || Math.abs(s.y - (me.y ?? s.y)) > DRAW_UP + 1) continue;
      out.push([d, s]);
    }
    return out.sort((a, b) => a[0] - b[0]).slice(0, DRAW_MOST).map(([, s]) => s);
  }
  // the ring's tint: violet for a night species, red for the Blood Night or a risk spot, else blue
  static tint(s) { return s.flags & (SPOT_FLAG.bloodNight | SPOT_FLAG.risk) ? "red" : s.flags & SPOT_FLAG.night ? "violet" : "blue"; }
  // within reach from `me` (`margin` cells inside the server's reach: the page's position runs a step ahead)
  static inReach(spot, me, margin = 0.5) {
    return !!me && Math.max(Math.abs(spot.x - me.x), Math.abs(spot.z - me.z)) <= REACH - margin;
  }

  // ---- the others
  // the fishers to draw now (a fisher forgotten after 10 minutes with no word)
  fishersNow(t = this.now()) {
    for (const [id, f] of this.fishers) if (t - f.at > FISHER_FORGET_MS) this.fishers.delete(id);
    return this.fishers;
  }

  // ---- words
  // the catch's card: the item's name, its rarity's word, the weight, the records
  card(c, items = {}, itemLang = this.lang) {
    if (c.flags & CATCH_FLAG.creature) return { title: this.W.creature, rarity: null, lines: [] };
    if (!c.itemType) return { title: this.W.nothing, rarity: null, lines: [] };
    const it = items[String(c.itemType)];
    const name = (it && (it[itemLang] || it.en)) || `#${c.itemType}`;
    const lines = [];
    if (c.sizeG) lines.push(fmtWeight(c.sizeG, this.lang));
    if (c.xp) lines.push(`+${c.xp} XP`);
    if (c.flags & CATCH_FLAG.server) lines.push(this.W.serverRecord);
    else if (c.flags & CATCH_FLAG.personal) lines.push(this.W.record);
    return { title: c.count > 1 ? `${c.count}x ${name}` : name, rarity: this.W.rarity[c.rarity] || null, rarityN: c.rarity, lines };
  }
  // a stop's line in a language the server does not write (null: the server's own line stands)
  endLine(reason) { return END_WORDS[this.lang]?.[reason] ?? null; }
}

// the cells to walk to for a spot out of reach: every cell within `r` of the spot (x/z, the larger of the two; under the
// server's reach of 6), the nearest to `me` first, at most `most` of them (the page tries each until one has a way there)
export function approachCells(spot, me, r = REACH - 1.5, most = 48) {
  const out = [], cx = Math.round(spot.x), cz = Math.round(spot.z), n = Math.ceil(r) + 1;   // (the filter below keeps the reach)
  for (let dx = -n; dx <= n; dx++) for (let dz = -n; dz <= n; dz++) {
    const x = cx + dx, z = cz + dz;
    if (Math.max(Math.abs(x - spot.x), Math.abs(z - spot.z)) > r) continue;
    out.push({ x, z, d: Math.hypot(x - me.x, z - me.z) });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, most).map(({ x, z }) => ({ x, z }));
}

// where a box {x, y, w, h} (its wanted place) goes so it covers none of the pinned boxes and stays on the screen
// {w, h}: the wanted place when it is clear, else the nearest clear place straight up or down from it (8 px steps), else
// the wanted place held on the screen
export function placeClear(box, pinned, screen) {
  const hits = (b) => pinned.some((p) => Math.min(b.x + b.w, p.x + p.w) - Math.max(b.x, p.x) > 1 && Math.min(b.y + b.h, p.y + p.h) - Math.max(b.y, p.y) > 1);
  const x = Math.max(4, Math.min(box.x, screen.w - box.w - 4));
  const onScreen = (y) => y >= 4 && y + box.h <= screen.h - 4;
  for (let k = 0; k <= Math.ceil(screen.h / 8); k++) {
    for (const y of k ? [box.y - 8 * k, box.y + 8 * k] : [box.y]) {
      const b = { x, y, w: box.w, h: box.h };
      if (onScreen(y) && !hits(b)) return b;
    }
  }
  return { x, y: Math.max(4, Math.min(box.y, screen.h - box.h - 4)), w: box.w, h: box.h };
}
