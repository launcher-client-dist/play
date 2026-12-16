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
//   - every new piece starts hidden (state 2): stage 2's Christmas Cap and Bonnet (2001, 2002, Cabeça, any outfit) are in a team list only.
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
    noModel: "Sem modelo neste cliente ainda", noFit: "Não serve neste corpo", worn: "Em uso", questLv: "Missão do traje (nível {0})", paladin: "Missão do Paladino", jester: "Trait do Bobo" },
  en: { sub: "pick each piece", outfits: "Outfits", pieces: "Pieces by slot", yours: "Your look: each slot's piece", count: "pieces {0} of {1}", colors: "Colours", front: "Front", back: "Back", how: "How to unlock:", locked: "Locked", hidden: "hidden (team only)", empty: "No piece in this slot", none: "None",
    noModel: "No model in this client yet", noFit: "Doesn't fit this body", worn: "Worn", questLv: "Outfit quest (level {0})", paladin: "The Paladin's quest", jester: "The Jester's trait" },
  es: { sub: "elige cada pieza", outfits: "Atuendos", pieces: "Piezas por espacio", yours: "Tu apariencia: la pieza de cada espacio", count: "piezas {0} de {1}", colors: "Colores", front: "Frente", back: "Espalda", how: "Cómo desbloquear:", locked: "Bloqueado", hidden: "oculto (solo equipo)", empty: "Ninguna pieza en este espacio", none: "Ninguno",
    noModel: "Sin modelo en este cliente todavía", noFit: "No sirve en este cuerpo", worn: "En uso", questLv: "Misión del atuendo (nivel {0})", paladin: "La misión del Paladín", jester: "El rasgo del Bufón" },
  zh: { sub: "选择每件物品", outfits: "外观", pieces: "按部位的物品", yours: "你的外观:每个部位的物品", count: "物品 {0}/{1}", colors: "颜色", front: "正面", back: "背面", how: "解锁方法:", locked: "已锁定", hidden: "隐藏(仅团队)", empty: "此部位没有物品", none: "无",
    noModel: "此客户端尚无模型", noFit: "不适合这个身体", worn: "使用中", questLv: "外观任务(等级{0})", paladin: "圣骑士任务", jester: "小丑特质" },
};
export const words = (lang) => WORDS[lang] || WORDS.en;

// the new pieces, hidden until the team frees them (generated from the shared table: outfit-caps gen_lists.py): stage 2's general
// head pieces (2001-2025, actor 0: every outfit, both bodies, their own colours; the Christmas Cap and Bonnet first) and stage 3's
// outfit pieces (3001-3121: their outfit only, the wearer's colours); `drawn` this client draws it (view/outfitcaps.js: stage 3's
// head pieces so far, not the capes and shoulders); `hair` the hair it hides (bit 0 fringe, 1 top, 2 nape, 3 sides: the server's
// row; this client tucks the hair inside the piece instead); `blocked` the bodies it doesn't fit
const STAFF_HOW = { en: "Hidden: team only", pt: "Oculta: só a equipe", es: "Oculta: solo el equipo", zh: "隐藏:仅团队" };
export const GENERAL_PIECES = [
  { id: 2001, slot: 1, actor: 0, bodies: 3, hair: 3, drawn: true, name: {"en": "Christmas Cap", "pt": "Gorro de Natal", "es": "Gorro Navideño", "zh": "圣诞帽"},
    blocked: ["12f_1", "12f_2", "11_1", "11_2", "171_2", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2002, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Christmas Bonnet", "pt": "Touca de Natal", "es": "Cofia Navideña", "zh": "圣诞软帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2", "257_0", "257_1", "257_2"] },
  { id: 2003, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Royal Crown", "pt": "Coroa Real", "es": "Corona Real", "zh": "王冠"},
    blocked: ["257f_0", "257f_1", "257f_2", "171_2", "168_1", "168_2", "170_0", "170_1", "170_2", "12_1", "12_2", "12f_1", "12f_2", "11_1"] },
  { id: 2004, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Jester's Hat", "pt": "Chapéu de Bobo", "es": "Gorro de Bufón", "zh": "小丑帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2"] },
  { id: 2005, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Monk's Hood", "pt": "Capuz de Monge", "es": "Capucha de Monje", "zh": "修士兜帽"},
    blocked: ["12_1", "12f_1", "12f_2", "171_2", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2006, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Cultist's Hood", "pt": "Capuz de Cultista", "es": "Capucha de Sectario", "zh": "邪教徒兜帽"},
    blocked: ["12_1", "12f_1", "12f_2", "171_2", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2007, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Acolyte's Hood", "pt": "Capuz de Acólito", "es": "Capucha de Acólito", "zh": "侍僧兜帽"},
    blocked: ["12_1", "12f_1", "12f_2", "171_2", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2008, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Straw Hat", "pt": "Chapéu de Palha", "es": "Sombrero de Paja", "zh": "草帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2", "257_0", "257_1", "257_2"] },
  { id: 2009, slot: 1, actor: 0, bodies: 3, hair: 0, drawn: true, name: {"en": "Apprentice's Hat", "pt": "Chapéu de Aprendiz", "es": "Sombrero de Aprendiz", "zh": "学徒帽"},
    blocked: ["168_2"] },
  { id: 2010, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Blue Wizard Hat", "pt": "Chapéu de Mago Azul", "es": "Sombrero de Mago Azul", "zh": "蓝色巫师帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2"] },
  { id: 2011, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Purple Wizard Hat", "pt": "Chapéu de Mago Roxo", "es": "Sombrero de Mago Morado", "zh": "紫色巫师帽"},
    blocked: ["12f_1", "12f_2", "168_2"] },
  { id: 2012, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Green Beret", "pt": "Boina Verde", "es": "Boina Verde", "zh": "绿色贝雷帽"},
    blocked: ["12f_1", "12f_2", "171_2", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2013, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Purple Beret", "pt": "Boina Roxa", "es": "Boina Morada", "zh": "紫色贝雷帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2"] },
  { id: 2014, slot: 1, actor: 0, bodies: 3, hair: 2, drawn: true, name: {"en": "Blue Beret", "pt": "Boina Azul", "es": "Boina Azul", "zh": "蓝色贝雷帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2"] },
  { id: 2015, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Dark Beret", "pt": "Boina Escura", "es": "Boina Oscura", "zh": "深色贝雷帽"},
    blocked: ["12f_1", "12f_2", "171_2", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2016, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Fisherman's Cap", "pt": "Gorro de Pescador", "es": "Gorra de Pescador", "zh": "渔夫帽"},
    blocked: ["12f_1", "12f_2", "171_2", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2017, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Cook's Cap", "pt": "Touca de Cozinheiro", "es": "Gorro de Cocinero", "zh": "厨师帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2018, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Red Cap", "pt": "Gorro Vermelho", "es": "Gorro Rojo", "zh": "红色便帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2019, slot: 1, actor: 0, bodies: 3, hair: 2, drawn: true, name: {"en": "Maid's Cap", "pt": "Touca de Criada", "es": "Cofia de Criada", "zh": "女仆帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2"] },
  { id: 2020, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Bandit's Cap", "pt": "Touca de Bandido", "es": "Gorro de Bandido", "zh": "强盗帽"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2021, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "White Kerchief", "pt": "Lenço Branco", "es": "Pañuelo Blanco", "zh": "白头巾"},
    blocked: ["12f_1", "12f_2", "168_2"] },
  { id: 2022, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Bandana", "pt": "Bandana", "es": "Bandana", "zh": "发带"},
    blocked: ["12_2", "12f_1", "12f_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2023, slot: 1, actor: 0, bodies: 3, hair: 14, drawn: true, name: {"en": "Circlet", "pt": "Tiara", "es": "Diadema", "zh": "头环"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "171_2", "168_1", "168_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2024, slot: 1, actor: 0, bodies: 3, hair: 11, drawn: true, name: {"en": "Crow Mask", "pt": "Máscara de Corvo", "es": "Máscara de Cuervo", "zh": "乌鸦面具"},
    blocked: ["12_1", "12_2", "12f_1", "12f_2", "168_1", "168f_1", "168f_2", "257f_0", "257f_1", "257f_2"] },
  { id: 2025, slot: 1, actor: 0, bodies: 3, hair: 15, drawn: true, name: {"en": "Black Horns", "pt": "Chifres Negros", "es": "Cuernos Negros", "zh": "黑角"},
    blocked: ["12f_1", "12f_2", "168_2"] },
  { id: 3001, slot: 1, actor: 10, bodies: 3, hair: 0, drawn: true, name: {"en": "Pointed Hat", "pt": "Chapéu Pontudo", "es": "Sombrero Puntiagudo", "zh": "尖顶帽"},
    blocked: [] },
  { id: 3002, slot: 1, actor: 10, bodies: 3, hair: 0, drawn: true, name: {"en": "Wide-Brimmed Hat", "pt": "Chapéu de Aba Larga", "es": "Sombrero de Ala Ancha", "zh": "宽檐帽"},
    blocked: [] },
  { id: 3003, slot: 2, actor: 10, bodies: 3, hair: 0, drawn: false, name: {"en": "Mage's Cape", "pt": "Capa de Mago", "es": "Capa de Mago", "zh": "法师披风"},
    blocked: [] },
  { id: 3021, slot: 1, actor: 11, bodies: 3, hair: 15, drawn: true, name: {"en": "Knight's Helm", "pt": "Elmo de Cavaleiro", "es": "Yelmo de Caballero", "zh": "骑士头盔"},
    blocked: [] },
  { id: 3022, slot: 1, actor: 11, bodies: 3, hair: 15, drawn: true, name: {"en": "Crested Helm", "pt": "Elmo de Crista", "es": "Yelmo con Cresta", "zh": "羽冠头盔"},
    blocked: [] },
  { id: 3023, slot: 2, actor: 11, bodies: 3, hair: 0, drawn: false, name: {"en": "Knight's Cape", "pt": "Capa de Cavaleiro", "es": "Capa de Caballero", "zh": "骑士披风"},
    blocked: [] },
  { id: 3024, slot: 3, actor: 11, bodies: 3, hair: 0, drawn: false, name: {"en": "Knight's Pauldrons", "pt": "Ombreiras de Cavaleiro", "es": "Hombreras de Caballero", "zh": "骑士护肩"},
    blocked: ["11f_0", "11f_1", "11f_2"] },
  { id: 3041, slot: 1, actor: 168, bodies: 3, hair: 15, drawn: true, name: {"en": "Paladin's Helm", "pt": "Elmo de Paladino", "es": "Yelmo de Paladín", "zh": "圣骑士头盔"},
    blocked: ["168_2"] },
  { id: 3042, slot: 1, actor: 168, bodies: 3, hair: 14, drawn: true, name: {"en": "Paladin's Veil", "pt": "Véu de Paladina", "es": "Velo de Paladina", "zh": "圣骑士面纱"},
    blocked: ["168_1", "168_2"] },
  { id: 3043, slot: 1, actor: 168, bodies: 3, hair: 14, drawn: true, name: {"en": "Horned Helm", "pt": "Elmo de Chifres", "es": "Yelmo Astado", "zh": "角盔"},
    blocked: ["168_1", "168_2"] },
  { id: 3044, slot: 2, actor: 168, bodies: 3, hair: 0, drawn: false, name: {"en": "Paladin's Cape", "pt": "Capa de Paladino", "es": "Capa de Paladín", "zh": "圣骑士披风"},
    blocked: ["168f_2"] },
  { id: 3061, slot: 1, actor: 171, bodies: 3, hair: 0, drawn: true, name: {"en": "Northern Helm", "pt": "Elmo do Norte", "es": "Yelmo del Norte", "zh": "北境头盔"},
    blocked: [] },
  { id: 3062, slot: 1, actor: 171, bodies: 3, hair: 0, drawn: true, name: {"en": "Winged Helm", "pt": "Elmo Alado", "es": "Yelmo Alado", "zh": "翼盔"},
    blocked: [] },
  { id: 3063, slot: 1, actor: 171, bodies: 3, hair: 0, drawn: true, name: {"en": "Feathered Crown", "pt": "Coroa de Penas", "es": "Corona de Plumas", "zh": "羽冠"},
    blocked: [] },
  { id: 3064, slot: 2, actor: 171, bodies: 3, hair: 0, drawn: false, name: {"en": "Vanguard's Cape", "pt": "Capa da Vanguarda", "es": "Capa de Vanguardia", "zh": "先锋披风"},
    blocked: [] },
  { id: 3081, slot: 2, actor: 1, bodies: 3, hair: 0, drawn: false, name: {"en": "Squire's Cape", "pt": "Capa de Escudeiro", "es": "Capa de Escudero", "zh": "侍从披风"},
    blocked: [] },
  { id: 3082, slot: 3, actor: 1, bodies: 3, hair: 0, drawn: false, name: {"en": "Leather Pauldrons", "pt": "Ombreiras de Couro", "es": "Hombreras de Cuero", "zh": "皮护肩"},
    blocked: [] },
  { id: 3083, slot: 3, actor: 1, bodies: 3, hair: 0, drawn: false, name: {"en": "Reinforced Pauldrons", "pt": "Ombreiras Reforçadas", "es": "Hombreras Reforzadas", "zh": "加固护肩"},
    blocked: [] },
  { id: 3101, slot: 2, actor: 12, bodies: 3, hair: 0, drawn: false, name: {"en": "Rogue's Cape", "pt": "Capa de Ladino", "es": "Capa de Pícaro", "zh": "盗贼披风"},
    blocked: [] },
  { id: 3121, slot: 1, actor: 170, bodies: 3, hair: 0, drawn: true, name: {"en": "Earmuffs", "pt": "Protetor de Orelhas", "es": "Orejeras", "zh": "护耳"},
    blocked: [] },
];
// the bodies a general piece doesn't fit ("<actor>[f]_<level 0-2>", the shared table's blocked_bodies: a built-in hood or helm, a face that
// crosses it): the server refuses a wear there and keeps no copy on the wire, so the window greys the piece out on them
export function blockedOn(id, actor, female, level) {
  const g = GENERAL_PIECES.find((p) => p.id === id);
  return !!g && g.blocked.includes(`${actor}${female ? "f" : ""}_${level - 1}`);
}
// the Mage's Pointed Hat (stage 3, the server's row; no model of its own here yet): its card pictures the Mage level 2, which wears it
export const MAGE_HAT = 3001;
// a slot's cards a page at a time (the grid shows None and PAGE more): the page to show (the chosen card's when `page` is null) and
// the cards on it -> {page, pages, cards}
export const PAGE = 4;
export function pageOf(cards, page, chosen) {
  const pages = Math.max(1, Math.ceil(cards.length / PAGE));
  let p = page;
  if (p == null) { const ix = cards.findIndex((c) => c.id === chosen); p = ix >= 0 ? Math.floor(ix / PAGE) : 0; }
  p = Math.max(0, Math.min(pages - 1, p | 0));
  return { page: p, pages, cards: cards.slice(p * PAGE, p * PAGE + PAGE) };
}
// the pieces this client draws on a character (view/outfitcaps.js; a card of another piece says it has no model here)
export const DRAWN = new Set(GENERAL_PIECES.filter((p) => p.drawn).map((p) => p.id));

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
  if (team) for (const g of GENERAL_PIECES) pieces.push({ id: g.id, slot: g.slot, state: 2, owned: false, worn: false, actor: g.actor,
    bodies: g.bodies, level: 0, hair: g.hair, name: g.name[lang] || g.name.en, how: STAFF_HOW[lang] || STAFF_HOW.en });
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
