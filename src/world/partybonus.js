// The party's class bonus icon, shown to the player only, in the HUD's row of status icons right after the party icon:
//   - in a party with the bonus: the heads of the classes that count (2 or 3), and "Party bonus: +15% experience" /
//     "(3 different classes)";
//   - in a party without it: one "No party bonus" icon (two heads apart on the dark red back of the game's negative
//     effects, with their red arrow), and the reason, naming who blocks it;
//   - in no party: nothing. Never both icons.
// And the party's experience share (when the server says it), on the same icon: shared evenly, one more line "XP:
// shared evenly"; not shared, a small "not shared" badge over the icon's bottom-left corner (a red "no" sign, as the
// desktop's) and the lines "XP is not shared" and why (a level gap with both levels and the level the lowest member needs,
// a member too far away or on another floor, a dead member, another reason), after the bonus's own lines.
// The server decides all of it (net/partybonusrec.js reads its record); this file turns that into the icon's picture
// and the tooltip's lines, in the page's own words: the record carries a reason's code and a name, no text.
// Pure: no page, no canvas.

export const CLASS = { squire: 0, knight: 1, mage: 2, rogue: 3 };

const WORDS = {
  pt: {
    bonus: "Bônus de grupo: +{0}% de experiência", classes: "({0} classes diferentes)", none: "Sem bônus de grupo",
    someone: "Alguém",
    far: ["{0} está longe demais.", "Todos precisam estar perto do monstro."],
    dead: ["{0} morreu."],
    idle: ["{0} não participou (dano ou cura).", "Todos precisam bater ou curar nos últimos 30 segundos."],
    away: ["{0} está offline."],
    tester: ["{0} não pode participar (sem dano nem cura)."],
    too_many: ["Grupo com jogadores demais.", "Máximo de 3 jogadores com classe; o Escudeiro não conta."],
    one_class: ["Precisa de pelo menos 2 classes diferentes.", "O Escudeiro recebe o bônus, mas não conta como classe."],
    xp_shared: "XP: dividida igualmente",
    xp_not_shared: "A XP não está sendo dividida",
    xp_gap: "Diferença de nível: o membro de menor nível ({0}, nível {1}) precisa do nível {2} para dividir com o nível {3}.",
    xp_gap_unnamed: "Diferença de nível: o membro de menor nível (nível {1}) precisa do nível {2} para dividir com o nível {3}.",
    xp_gap_plain: "Os níveis dos membros estão muito distantes.",
    xp_far: "{0} está longe demais ou em outro andar.",
    xp_dead: "{0} morreu.",
    xp_other: "Outro motivo impede a divisão.",
  },
  en: {
    bonus: "Party bonus: +{0}% experience", classes: "({0} different classes)", none: "No party bonus",
    someone: "Someone",
    far: ["{0} is too far away.", "Everyone must be near the monster."],
    dead: ["{0} died."],
    idle: ["{0} did not take part (damage or healing).", "Everyone must hit or heal in the last 30 seconds."],
    away: ["{0} is offline."],
    tester: ["{0} cannot take part (no damage, no healing)."],
    too_many: ["Too many players in the party.", "At most 3 players with a class; the Squire does not count."],
    one_class: ["It takes at least 2 different classes.", "The Squire gets the bonus, but is not a class."],
    xp_shared: "XP: shared evenly",
    xp_not_shared: "XP is not shared",
    xp_gap: "Level gap: the lowest member ({0}, level {1}) needs level {2} to share with level {3}.",
    xp_gap_unnamed: "Level gap: the lowest member (level {1}) needs level {2} to share with level {3}.",
    xp_gap_plain: "The members' levels are too far apart.",
    xp_far: "{0} is too far away or on another floor.",
    xp_dead: "{0} is dead.",
    xp_other: "Something else stops the sharing.",
  },
  es: {
    bonus: "Bonificación de grupo: +{0}% de experiencia", classes: "({0} clases diferentes)", none: "Sin bonificación de grupo",
    someone: "Alguien",
    far: ["{0} está demasiado lejos.", "Todos deben estar cerca del monstruo."],
    dead: ["{0} murió."],
    idle: ["{0} no participó (daño o curación).", "Todos deben golpear o curar en los últimos 30 segundos."],
    away: ["{0} está desconectado."],
    tester: ["{0} no puede participar (sin daño ni curación)."],
    too_many: ["Demasiados jugadores en el grupo.", "Máximo de 3 jugadores con clase; el Escudero no cuenta."],
    one_class: ["Hacen falta al menos 2 clases diferentes.", "El Escudero recibe la bonificación, pero no cuenta como clase."],
    xp_shared: "XP: repartida por igual",
    xp_not_shared: "La XP no se reparte",
    xp_gap: "Diferencia de nivel: el miembro de menor nivel ({0}, nivel {1}) necesita el nivel {2} para repartir con el nivel {3}.",
    xp_gap_unnamed: "Diferencia de nivel: el miembro de menor nivel (nivel {1}) necesita el nivel {2} para repartir con el nivel {3}.",
    xp_gap_plain: "Los niveles de los miembros están demasiado separados.",
    xp_far: "{0} está demasiado lejos o en otro piso.",
    xp_dead: "{0} murió.",
    xp_other: "Otro motivo impide repartirla.",
  },
  zh: {
    bonus: "队伍加成：+{0}% 经验", classes: "（{0} 个不同职业）", none: "没有队伍加成",
    someone: "某人",
    far: ["{0} 距离太远。", "所有人都必须在怪物附近。"],
    dead: ["{0} 死亡了。"],
    idle: ["{0} 没有参与（伤害或治疗）。", "所有人都必须在最近 30 秒内攻击或治疗。"],
    away: ["{0} 已离线。"],
    tester: ["{0} 不能参与（没有伤害，没有治疗）。"],
    too_many: ["队伍中的玩家太多。", "最多 3 名有职业的玩家；侍从不计算在内。"],
    one_class: ["至少需要 2 个不同的职业。", "侍从可以获得加成，但不算一个职业。"],
    xp_shared: "经验：平均共享",
    xp_not_shared: "经验未共享",
    xp_gap: "等级差距：最低等级的成员（{0}，{1}级）需达到{2}级才能与{3}级共享经验。",
    xp_gap_unnamed: "等级差距：最低等级的成员（{1}级）需达到{2}级才能与{3}级共享经验。",
    xp_gap_plain: "队伍成员的等级差距过大。",
    xp_far: "{0}距离太远或在其他楼层。",
    xp_dead: "{0}阵亡了。",
    xp_other: "其他原因导致经验无法共享。",
  },
};
const fill = (s, ...a) => String(s).replace(/\{(\d)\}/g, (_, i) => String(a[+i] ?? ""));
export const REASONS = ["far", "dead", "idle", "away", "tester", "too_many", "one_class"];

// the classes an icon draws: the distinct ones that count (never the Squire), in the classes' own order, 3 at most
export function bonusClasses(classes) {
  return [...new Set((classes || []).filter((c) => Number.isInteger(c) && c > CLASS.squire && c < 256))].sort((a, b) => a - b).slice(0, 3);
}

// the record (net/partybonusrec.js's object; null: none came) -> what to show: null (no party: no icon), or
// {kind: "bonus" | "none", heads: [class...], mark (the "not shared" badge), key, title, lines: [text...]}
export function partyBonusModel(pb, lang = "en") {
  if (!pb || !pb.inParty) return null;
  const W = WORDS[lang] || WORDS.en, heads = bonusClasses(pb.classes);
  // (a bonus is what the server says it is: a per cent above 0 and no reason; its heads follow the per cent when the
  // classes' list is short of them)
  const xp = shareLines(pb, W), mark = shareMark(pb);
  if (pb.percent > 0 && !pb.reason) {
    return { kind: "bonus", heads, mark, key: `b${pb.percent}:${heads.join(".")}:${mark ? "x" : ""}`, title: fill(W.bonus, pb.percent),
      lines: [...(heads.length ? [fill(W.classes, heads.length)] : []), ...xp] };
  }
  const code = pb.reason?.code, who = (pb.reason?.who || "").trim() || W.someone;
  const lines = (W[code] || []).map((l) => fill(l, who));
  return { kind: "none", heads, mark, key: `n${code || ""}:${who}:${heads.join(".")}:${mark ? "x" : ""}`, title: W.none, lines: [...lines, ...xp] };
}

// the experience share's rule: shared evenly while the lowest level is at least 2/3 of the highest (whole numbers)
export const sharesEvenly = (low, high) => low * 3 >= high * 2;
// the lowest level that shares with `high`
export const shareLevelFor = (high) => (high > 0 ? Math.floor((2 * high + 2) / 3) : 0);
export const SHARE_REASONS = ["level_gap", "far", "dead", "other"];
// the "not shared" badge shows: in a party, the server said, not shared
export const shareMark = (pb) => !!(pb?.inParty && pb.share && !pb.share.shared);

// the share's lines, after the bonus's: [] (the server did not say), ["XP: shared evenly"], or ["XP is not shared", why]
function shareLines(pb, W) {
  const sh = pb?.inParty ? pb.share : null;
  if (!sh) return [];
  if (sh.shared) return [W.xp_shared];
  const name = (sh.reason?.who || "").trim(), who = name || W.someone, code = sh.reason?.code;
  let why;
  if (code === "level_gap") {
    const low = sh.low | 0, high = sh.high | 0;
    why = low <= 0 || high <= 0 ? W.xp_gap_plain : fill(name ? W.xp_gap : W.xp_gap_unnamed, name, low, shareLevelFor(high), high);
  } else if (code === "far") why = fill(W.xp_far, who);
  else if (code === "dead") why = fill(W.xp_dead, who);
  else why = W.xp_other;
  return [W.xp_not_shared, why];
}

// ---- the pictures: one letter a pixel, on the condition row's own 11 x 12 tile, in the game's interface colours ----
const PAL = {
  // the tile: its outline, top light, fill, bottom shadow
  A: [30, 23, 18], B: [92, 92, 92], D: [55, 55, 55], C: [17, 14, 14],
  // the negative effects' tile (dark red) and their red arrow
  1: [48, 12, 12], 2: [94, 66, 66], 3: [66, 35, 35], P: [125, 0, 65], Q: [170, 20, 60], K: [255, 170, 50], L: [240, 105, 35],
  E: [217, 227, 242], J: [242, 229, 161],
  // skin and eyes
  s: [199, 154, 129], t: [177, 118, 97], e: [165, 190, 205],
  // the Knight's helm, the Mage's hat, the Rogue's hood
  k: [89, 137, 203], q: [61, 104, 164], p: [41, 57, 91],
  m: [215, 45, 45], n: [170, 20, 60], u: [125, 0, 65],
  g: [15, 165, 105], h: [56, 113, 45], i: [9, 30, 21],
};
const TILE = [
  ".AAAAAAAAA.", "ABBBBBBBBBA", "ABDDDDDDDBA", "ADDDDDDDDDA", "ADDDDDDDDDA", "ADDDDDDDDDA",
  "ADDDDDDDDDA", "ADDDDDDDDDA", "ADDDDDDDDDA", "ADDDDDDDDDA", "CAAAAAAAAAC", ".CCCCCCCCC.",
];
const RED_TILE = [
  ".111111111.", "12222222221", "12333333321", "13333333331", "13333333331", "13333333331",
  "13333333331", "13333333331", "13333333331", "13333333331", "C111111111C", ".CCCCCCCCC.",
];
// the negative effects' arrow, at the tile's bottom right: [x, y, colour]
const RED_ARROW = [[6, 7, "P"], [7, 7, "P"], [9, 7, "P"], [10, 7, "P"], [6, 8, "P"], [7, 8, "Q"], [8, 8, "P"], [9, 8, "Q"], [10, 8, "P"],
  [6, 9, "P"], [7, 9, "L"], [8, 9, "Q"], [9, 9, "K"], [10, 9, "P"], [7, 10, "P"], [8, 10, "E"], [9, 10, "P"], [10, 10, "C"], [8, 11, "P"]];
// a class's head, 5 x 6 (a class the page has no head for: a bare, fair-haired one)
const HEADS = {
  [CLASS.knight]: [".CCC.", "CEkkC", "CkqpC", "CeseC", "CtstC", ".CCC."],
  [CLASS.mage]: ["..C..", ".CmC.", "CmnuC", "CeseC", "CtstC", ".CCC."],
  [CLASS.rogue]: [".CCC.", "CgggC", "ChshC", "CeseC", "ChtiC", ".CCC."],
};
const PLAIN_HEAD = [".CCC.", "CJKKC", "CKsKC", "CeseC", "CtstC", ".CCC."];
const BIG_HEAD = {
  [CLASS.knight]: [".CCCCC.", "CEkkkqC", "CkqqqpC", "CsesesC", "CtssstC", ".CtttC.", "..CCC.."],
};
export const ICON_W = 11, ICON_H = 12;
const headOf = (c) => HEADS[c] || PLAIN_HEAD;
const stamp = (g, art, ox, oy) => art.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") g[oy + y][ox + x] = ch; }));

// the "not shared" badge, over the tile's bottom-left corner: a red "no" sign (a red ring, white inside, struck through
// from top left to bottom right), as the desktop draws it
const XP_BADGE = [".mmm.", "mmEEm", "mEmEm", "mEEmm", ".mmm."];

// the icon as letters: [12 rows of 11] (the "not shared" badge last, over either icon: the red arrow keeps the right
// corner, the badge's outline takes the tile's there)
export function partyBonusGrid(model) {
  const g = classesGrid(model);
  if (model?.mark) stamp(g, XP_BADGE, 0, 7);
  return g;
}
function classesGrid(model) {
  const heads = model?.heads || [];
  if (model?.kind === "bonus") {
    const g = TILE.map((r) => [...r]);
    if (heads.length >= 3) { stamp(g, headOf(heads[1]), 1, 1); stamp(g, headOf(heads[2]), 5, 1); stamp(g, headOf(heads[0]), 3, 4); }
    else if (heads.length === 2) { stamp(g, headOf(heads[0]), 1, 3); stamp(g, headOf(heads[1]), 5, 3); }
    else if (BIG_HEAD[heads[0]]) stamp(g, BIG_HEAD[heads[0]], 2, 2);
    else stamp(g, headOf(heads[0]), 3, 3);
    return g;
  }
  // no bonus: two heads pushed apart to the tile's edges (the party's own classes; the Knight and the Rogue when the
  // record names none), their outer outline the tile's, the red arrow under them
  const g = RED_TILE.map((r) => [...r]);
  const a = heads[0] ?? CLASS.knight, b = heads[1] ?? (heads.length ? heads[0] : CLASS.rogue);
  stamp(g, headOf(a), 0, 1); stamp(g, headOf(b), 6, 1);
  for (let y = 1; y <= 6; y++) { g[y][0] = "1"; g[y][10] = "1"; }
  for (const [x, y, ch] of RED_ARROW) g[y][x] = ch;
  return g;
}

// the icon's pixels: {w, h, data: RGBA bytes, row by row} (a clear pixel: alpha 0)
export function partyBonusPixels(model) {
  const g = partyBonusGrid(model), data = new Uint8ClampedArray(ICON_W * ICON_H * 4);
  g.forEach((row, y) => row.forEach((ch, x) => {
    const c = PAL[ch];
    if (c) data.set([c[0], c[1], c[2], 255], (y * ICON_W + x) * 4);
  }));
  return { w: ICON_W, h: ICON_H, data };
}

// ---- the icons on a name plate, as the desktop draws them by a name: the PvP skull (7 x 8) and the party's shields
// (7 x 8: a member's, and the leader's after it), each the condition row's icon without its tile.
// icon: the row icon's RGBA pixels (11 x 12, row by row) -> {w, h, data}
export const SKULL_RECT = [2, 1, 7, 8];
export const SHIELD_RECT = [2, 2, 7, 8];
export const BIT_WHITE_SKULL = 1 << 5;   // the condition flags' bit: PvP on
export const BIT_PARTY = 1 << 3, BIT_LEADER = 1 << 4;   // in a party; its leader
export function iconCut(icon, rect, w = ICON_W) {
  const [x0, y0, sw, sh] = rect, data = new Uint8ClampedArray(sw * sh * 4);
  // (the tile's own greys round the picture are not the picture)
  const tile = (r, g, b) => (r === 92 && g === 92 && b === 92) || (r === 55 && g === 55 && b === 55);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const i = ((y0 + y) * w + x0 + x) * 4;
    if (icon[i + 3] < 128 || tile(icon[i], icon[i + 1], icon[i + 2])) continue;
    data.set([icon[i], icon[i + 1], icon[i + 2], 255], (y * sw + x) * 4);
  }
  return { w: sw, h: sh, data };
}
export const skullPixels = (icon, w = ICON_W) => iconCut(icon, SKULL_RECT, w);

// the icons beside a player's bars, in the desktop's order: the party's shield, the leader's, the PvP skull (each when its
// flag is on and its picture is there). The shields' tops stand 2 interface pixels over the bars' top (measured on 0.2.18
// at 1600x900: level with the bottom of our own two bars, hanging 2 pixels under another player's one bar).
// flags: the creature's condition flags -> [{key, kind, w, h, drop | top}] (interface pixels: view/plates.js plateIcons)
export function plateIconList(flags, { skull = true, party = true } = {}) {
  const out = [], f = flags ?? 0;
  if (party && (f & BIT_PARTY)) out.push({ key: "party", kind: "party", w: SHIELD_RECT[2], h: SHIELD_RECT[3], top: 2 });
  if (party && (f & BIT_LEADER)) out.push({ key: "leader", kind: "leader", w: SHIELD_RECT[2], h: SHIELD_RECT[3], top: 2 });
  if (skull && (f & BIT_WHITE_SKULL)) out.push({ key: "skull", kind: "skull", w: SKULL_RECT[2], h: SKULL_RECT[3], drop: 0 });
  return out;
}

// the bonus icon as a data URL (a browser: a canvas), for the HUD row's icon element
export function partyBonusDataUrl(model, doc = globalThis.document) {
  const p = partyBonusPixels(model), c = doc.createElement("canvas");
  c.width = p.w; c.height = p.h;
  const g = c.getContext("2d"), im = g.createImageData(p.w, p.h);
  im.data.set(p.data);
  g.putImageData(im, 0, 0);
  return c.toDataURL("image/png");
}
