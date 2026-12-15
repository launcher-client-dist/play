// The outfit by pieces, stage 1 (no DOM: the page and node's tests share it). The window's tabs are the slots: Corpo (the body:
// today's three levels, sent as CreatureOutfit's level byte as before) and the addon slots (Cabeça, Costas, Ombros, Tronco, Pés),
// each a grid of pieces in one of three states:
//   - liberado: the character has it (or everyone does): it can be picked;
//   - bloqueado: approved, not this character's yet: shown with a lock and how to unlock it;
//   - oculto: the team's only (a new piece until the team approves it): only a team list holds it, marked, and the team can pick it.
// The server's list (net/piecerecs.js OutfitPieceList) is the truth. Until one comes (or from a server without pieces) the window
// uses the same list made here from today's rules, the same facts the server reads:
//   - Corpo n of an outfit is piece (outfit index x 10 + n), the index in the window's order (Squire 1, Mage 2, Rogue 3, Knight 4,
//     Adventurer 5, Vanguard 6, Jester 7, Paladin 8);
//   - Corpo 1 of the six base outfits is everyone's (state 0); Corpo 2/3 and the Jester's and the Paladin's are state 1 (locked
//     until owned); owned = today's open levels (the quests, a reward's levels, the team's every level; the Paladin's quest and the
//     Jester's trait first);
//   - every new piece starts hidden (state 2): stage 1's one, the Pointed Hat (1001, Cabeça, the Mage's), is in a team list only.
import { OUTFIT } from "./outfit.data.js";
import * as OW from "./outfitwin.js";

export const SLOTS = [
  { id: 0, key: "body", name: { pt: "Corpo", en: "Body", es: "Cuerpo", zh: "身体" } },
  { id: 1, key: "head", name: { pt: "Cabeça", en: "Head", es: "Cabeza", zh: "头部" } },
  { id: 2, key: "back", name: { pt: "Costas", en: "Back", es: "Espalda", zh: "背部" } },
  { id: 3, key: "shoulders", name: { pt: "Ombros", en: "Shoulders", es: "Hombros", zh: "肩部" } },
  { id: 4, key: "torso", name: { pt: "Tronco", en: "Torso", es: "Torso", zh: "躯干" } },
  { id: 5, key: "feet", name: { pt: "Pés", en: "Feet", es: "Pies", zh: "脚部" } },
];
export const ADDON_SLOTS = SLOTS.filter((s) => s.id > 0).map((s) => s.id);
export const INDEX = { 1: 1, 10: 2, 12: 3, 11: 4, 170: 5, 171: 6, 257: 7, 168: 8 };
export const BASE_OUTFITS = [1, 10, 12, 11, 170, 171];
export const corpoId = (actor, level) => (INDEX[actor] || 0) * 10 + level;
export const corpoOf = (id) => {   // piece id -> [actor, level] (a Corpo piece), or null
  const a = Object.keys(INDEX).find((k) => INDEX[k] === Math.floor(id / 10));
  const lv = id % 10;
  return a && lv >= 1 && lv <= 3 && id < 100 ? [Number(a), lv] : null;
};
// the outfits' names as the game's tables give them (Chinese keeps the English names, as the game does)
const NAMES = {
  1: { pt: "Escudeiro", es: "Escudero" }, 10: { pt: "Mago", es: "Mago" }, 12: { pt: "Ladino", es: "Pícaro" }, 11: { pt: "Cavaleiro", es: "Caballero" },
  170: { pt: "Aventureiro", es: "Aventurero" }, 171: { pt: "Vanguarda", es: "Vanguardia" }, 257: { pt: "Bobo", es: "Bufón" }, 168: { pt: "Paladino", es: "Paladín" },
};
const LEVEL = { en: "{0} Level {1}", pt: "{0} Nível {1}", es: "{0} Nivel {1}", zh: "{0}等级{1}" };   // the game's OutfitLevel
export const outfitName = (actor, lang) => NAMES[actor]?.[lang] || OUTFIT.names[String(actor)]?.en || String(actor);
export const corpoName = (actor, level, lang) => (LEVEL[lang] || LEVEL.en).replace("{0}", outfitName(actor, lang)).replace("{1}", String(level));

export const WORDS = {
  pt: { sub: "escolha cada peça", outfits: "Trajes", pieces: "Peças por slot", yours: "Seu visual: a peça de cada slot", count: "peças {0} de {1}", colors: "Cores", front: "Frente", back: "Costas", how: "Como liberar:", locked: "Bloqueado", hidden: "oculto (só equipe)", empty: "Nenhuma peça neste slot", none: "Nenhum",
    noModel: "Sem modelo neste cliente ainda", worn: "Em uso", questLv: "Missão do traje (nível {0})", paladin: "Missão do Paladino", jester: "Trait do Bobo" },
  en: { sub: "pick each piece", outfits: "Outfits", pieces: "Pieces by slot", yours: "Your look: each slot's piece", count: "pieces {0} of {1}", colors: "Colours", front: "Front", back: "Back", how: "How to unlock:", locked: "Locked", hidden: "hidden (team only)", empty: "No piece in this slot", none: "None",
    noModel: "No model in this client yet", worn: "Worn", questLv: "Outfit quest (level {0})", paladin: "The Paladin's quest", jester: "The Jester's trait" },
  es: { sub: "elige cada pieza", outfits: "Atuendos", pieces: "Piezas por espacio", yours: "Tu apariencia: la pieza de cada espacio", count: "piezas {0} de {1}", colors: "Colores", front: "Frente", back: "Espalda", how: "Cómo desbloquear:", locked: "Bloqueado", hidden: "oculto (solo equipo)", empty: "Ninguna pieza en este espacio", none: "Ninguno",
    noModel: "Sin modelo en este cliente todavía", worn: "En uso", questLv: "Misión del atuendo (nivel {0})", paladin: "La misión del Paladín", jester: "El rasgo del Bufón" },
  zh: { sub: "选择每件物品", outfits: "外观", pieces: "按部位的物品", yours: "你的外观:每个部位的物品", count: "物品 {0}/{1}", colors: "颜色", front: "正面", back: "背面", how: "解锁方法:", locked: "已锁定", hidden: "隐藏(仅团队)", empty: "此部位没有物品", none: "无",
    noModel: "此客户端尚无模型", worn: "使用中", questLv: "外观任务(等级{0})", paladin: "圣骑士任务", jester: "小丑特质" },
};
export const words = (lang) => WORDS[lang] || WORDS.en;

// stage 1's hidden test piece (the Mage's Pointed Hat, cut from its level-2 models)
export const TEST_PIECE = { id: 1001, slot: 1, actor: 10, bodies: 3,
  name: { en: "Pointed Hat", pt: "Chapéu Pontudo", es: "Sombrero Puntiagudo", zh: "尖顶帽" },
  how: { en: "Staff test piece", pt: "Peça de teste da equipe", es: "Pieza de prueba del equipo", zh: "团队测试物品" } };
// a card's picture for an addon: the outfit level it was cut from ([actor, level]), drawn with it on (stage 1: the hat on the
// Mage's level 2, its own model)
export const PICTURE_FROM = { [TEST_PIECE.id]: [10, 2] };
// the pieces this client can draw on a character (stage 1: none; stage 2 adds the split models)
export const DRAWN = new Set();

// the list made from today's rules (ctx as outfitwin.js: {quests, traits, held, flags})
export function localList(ctx, lang = "en") {
  const W = words(lang), team = OW.isStaff(ctx), pieces = [];
  for (const actor of OW.ORDER) {
    const base = BASE_OUTFITS.includes(actor), mayWear = OW.wearable(actor, ctx) || (actor === OUTFIT.jester[0] && team);
    for (let level = 1; level <= 3; level++) {
      const state = base && level === 1 ? 0 : 1;
      const owned = mayWear && OW.levelOpen(actor, level, ctx);
      const how = owned || state === 0 ? "" : actor === OUTFIT.paladin[0] && !mayWear ? W.paladin : actor === OUTFIT.jester[0] && !mayWear ? W.jester : W.questLv.replace("{0}", String(level));
      pieces.push({ id: corpoId(actor, level), slot: 0, state, owned, worn: false, actor, bodies: 3, level, hair: 0, name: corpoName(actor, level, lang), how });
    }
  }
  if (team) pieces.push({ id: TEST_PIECE.id, slot: TEST_PIECE.slot, state: 2, owned: false, worn: false, actor: TEST_PIECE.actor,
    bodies: TEST_PIECE.bodies, level: 0, hair: 0, name: TEST_PIECE.name[lang] || TEST_PIECE.name.en, how: TEST_PIECE.how[lang] || TEST_PIECE.how.en });
  return { type: "OutfitPieceList", local: true, team, free: team, charges: null, pieces };
}

// a piece's state in the window: "free" (picked from), "locked", "hidden" (the team's: picked from, marked)
export function cardState(p) {
  if (p.state === 2) return "hidden";
  return p.owned || p.state === 0 ? "free" : "locked";
}
export const pickable = (p, team) => cardState(p) === "free" || (cardState(p) === "hidden" && team);

// the cards of a slot (null: every slot) for an outfit and a body (female: true/false); a team list's hidden pieces only for
// the team
export function cards(list, slot, actor, female, team = list?.team) {
  const bit = female ? 2 : 1;
  return (list?.pieces || []).filter((p) => (slot == null || p.slot === slot) && (p.actor === 0 || p.actor === actor) && (p.bodies & bit)
    && (p.state !== 2 || team));
}
// how to get an outfit the character may not wear yet (the Paladin's quest, the Jester's trait)
export const lockedHow = (actor, lang) => (actor === OUTFIT.jester[0] ? words(lang).jester : words(lang).paladin);

// the Corpo card of a level
export const corpoCard = (list, actor, level) => (list?.pieces || []).find((p) => p.slot === 0 && p.actor === actor && p.level === level);
// may this level be worn (the Corpo card free, or hidden for the team; no list: today's rule)
export function levelPickable(list, actor, level, ctx) {
  const c = corpoCard(list, actor, level);
  return c ? pickable(c, list.team) : OW.levelOpen(actor, level, ctx);
}

// the addon pieces worn on an outfit, from the list's worn flags -> Map slot -> piece
export function wornFromList(list, actor) {
  const m = new Map();
  for (const p of list?.pieces || []) if (p.slot > 0 && p.worn && (p.actor === 0 || p.actor === actor)) m.set(p.slot, p.id);
  return m;
}

// Done's addon slots: every addon slot, the picked piece or 0
export const wearSlots = (picked) => ADDON_SLOTS.map((s) => [s, picked.get(s) || 0]);
// Done with a server that speaks pieces: "wear" (with the outfit's 15) when the look differs from the worn one; "apply" (no 15)
// when only addon pieces changed; "none" when nothing changed (nothing of ours: the 15 alone, as before).
// worn / pick: {actorType, level, colors: 5 x [r, g, b], slots: Map slot -> piece}
export function doneKind(worn, pick) {
  const same = worn.actorType === pick.actorType && worn.level === pick.level
    && worn.colors.every((c, i) => c.every((v, k) => Math.abs(v - (pick.colors[i]?.[k] ?? -9)) < 0.002));
  if (!same) return "wear";
  return ADDON_SLOTS.some((s) => (worn.slots?.get(s) || 0) !== (pick.slots?.get(s) || 0)) ? "apply" : "none";
}
