// The Cooking window's records, byte for byte as the server's codec writes them (the desktop reads the same bytes). This
// file is the only place that knows them; importing it is what makes the page read them. The server sends them only to a
// page that said the skills hello 9 or more (CookLarder only to 10), and only after a right click on a cooking station.
// Little-endian. s8 = u8 byte length + UTF-8 (at most 255 bytes), s16 = u16 byte length + UTF-8 (at most 1024).
// icon = u8 kind: 0 none, 1 a game sprite by name (s8), 2 an item (u16 type), 3 an item with its rarity (u16 type, u8 0..4).
// colour (u8): 0 text, 1 dim, 2 good, 3 gold, 4 blue, 5 orange, 6 red.
//   CookOpen    0x4F60  u8 version (1) | u16 win | s8 title | icon | s8 sub | s8 level | s8 xp | u16 fill (0..1000) |
//                       u8 n_tabs (1..8) | n x (s8 key [a-z]{1,8}, unique | s8 name | icon) | u8 tab (< n_tabs) |
//                       u8 n_labels (<= 32) | n x (s8 key | s8 text)
//   CookList    0x4F61  u16 win | u8 tab (255: a slot's alternatives) | u8 slot (< 5 with tab 255, else 0) | u8 page (< pages) |
//                       u8 pages (>= 1) | u8 n (<= 8) | n x (u16 no | u8 state (0..3) | icon | s8 name | s8 sub) |
//                       u16 selected (0xFFFF none, else one of the rows' no) | s8 empty | s8 foot
//   CookPage    0x4F62  u16 win | u8 kind (0 a dish, 1 the pot) | u16 no | icon | s8 name | s16 lore | s8 info | u8 n_slots (<= 5) |
//                       n x (icon | s8 name | s8 use | s8 have | u8 colour | u8 flags (0x01 pickable, 0x02 missing, 0x04 empty)) |
//                       u8 n_tools (<= 3) | n x (icon | s8 name | u8 colour) | u8 flags (0x01 live, 0x02 a count, 0x04 Details) |
//                       u8 most (1..30) | s8 note | u8 note colour
//   CookResult  0x4F64  u16 win | u8 result (0 made, 1 burned, 2 a failure dish, 3 refused) | u8 flags (0x01 learned, 0x02 first) |
//                       icon | s16 text
//   CookQueue   0x4F65  u16 win | u8 state (0 running, 1 finished, 2 stopped) | u16 done (<= total) | u16 total | s8 text | u16 fill (0..1000)
//   CookClose   0x4F66  u16 win | s8 text
//   CookDetails 0x4F67  u16 win | u16 no | s8 title | u8 n_sections (1..4) | n x (s8 title | u8 n_rows (<= 16) |
//                       rows x (u8 n_cells (1..3) | cells x (s8 text | u8 colour)))
//   CookLarder  0x4F68  u16 win | u8 state (0 the house's Larders read, 1 none in the house, 2 one in the bag) | icon | s8 title | s16 line
//   CookPan     0x4F69  u16 win | u8 state (0 a pan on the house's Stove, 1 none) | icon | s8 title | s16 line (only to hello 11)
// Read strictly, as the desktop: a record one byte short or long, a count or a string over its cap, an index past its
// list, an unknown icon kind, colour, state or flag is refused whole: {type, refused: true, why} (the window ignores it).
// Control bytes in a text become spaces.
// The page's lines go on speak type 206, one ASCII line of at most 48 bytes: list, show, alts, pick, cook, put, take, try,
// details, stop, close (the cookLine helpers below; null when the line would not be one the server reads).
import { registerServer, speakRequest } from "./records.js";

export const COOK_TAG = { OPEN: 0x4f60, LIST: 0x4f61, PAGE: 0x4f62, RESULT: 0x4f64, QUEUE: 0x4f65, CLOSE: 0x4f66, DETAILS: 0x4f67, LARDER: 0x4f68, PAN: 0x4f69 };
export const COOK_CHANNEL = 206, COOK_LINE_MOST = 48;
export const COOK = { S8: 255, S16: 1024, TABS: 8, LABELS: 32, ROWS: 8, SLOTS: 5, TOOLS: 3, SECTIONS: 4, SROWS: 16, CELLS: 3, MOST: 30, ALTS: 255, NONE: 0xffff };
export const COOK_COLORS = ["text", "dim", "good", "gold", "blue", "orange", "red"];
export const ROW = { can: 0, missing: 1, discover: 2, locked: 3 };
export const PAGE_KIND = { dish: 0, pot: 1 };
export const SLOT_FLAG = { pickable: 0x01, missing: 0x02, empty: 0x04 };
export const PAGE_FLAG = { live: 0x01, count: 0x02, details: 0x04 };
export const RESULT = { made: 0, burned: 1, failure: 2, refused: 3 };
export const RESULT_FLAG = { learned: 0x01, first: 0x02 };
export const QUEUE = { running: 0, finished: 1, stopped: 2 };
export const LARDER = { on: 0, none: 1, bag: 2 };
export const PAN = { on: 0, none: 1 };

class Refused extends Error {}
const bad = (why) => { throw new Refused(why); };
const dec = new TextDecoder();
// a cursor over one body: any read past the end refuses the record
function cursor(r) {
  const u8 = () => (r.left() < 1 ? bad("short") : r.u8());
  const u16 = () => (r.left() < 2 ? bad("short") : r.u16());
  const str = (wide, most) => {
    const n = wide ? u16() : u8();
    if (n > most) bad(`a text of ${n} bytes`);
    if (r.left() < n) bad("short");
    return dec.decode(r.take(n)).replace(/[\u0000-\u001f\u007f]/g, " ");
  };
  const s8 = () => str(false, COOK.S8), s16 = () => str(true, COOK.S16);
  const icon = () => {
    const kind = u8();
    if (kind === 0) return null;
    if (kind === 1) return { sprite: s8() };
    if (kind === 2) return { item: u16() };
    if (kind === 3) { const item = u16(), rarity = u8(); if (rarity > 4) bad(`rarity ${rarity}`); return { item, rarity }; }
    return bad(`icon kind ${kind}`);
  };
  const color = () => { const c = u8(); if (c >= COOK_COLORS.length) bad(`colour ${c}`); return c; };
  return { u8, u16, s8, s16, icon, color };
}
// a tab's key: [a-z]{1,8} (it goes back into a request line)
export const keyOk = (k) => typeof k === "string" && /^[a-z]{1,8}$/.test(k);

function strict(type, read) {
  return (r) => {
    try {
      const rec = read(cursor(r), r);
      if (r.left()) bad(`${r.left()} bytes left over`);
      return { type, ...rec };
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      r.take(r.left());
      return { type, refused: true, why: e.message };
    }
  };
}

export const readCookOpen = strict("CookOpen", (c) => {
  const version = c.u8();
  if (version !== 1) bad(`version ${version}`);
  const win = c.u16(), title = c.s8(), icon = c.icon(), sub = c.s8(), level = c.s8(), xp = c.s8(), fill = c.u16();
  if (fill > 1000) bad(`fill ${fill}`);
  const n = c.u8();
  if (n < 1 || n > COOK.TABS) bad(`${n} tabs`);
  const tabs = [];
  for (let i = 0; i < n; i++) {
    const key = c.s8(), name = c.s8(), ic = c.icon();
    if (!keyOk(key)) bad(`tab key ${JSON.stringify(key)}`);
    if (tabs.some((t) => t.key === key)) bad(`two tabs of key ${key}`);
    tabs.push({ key, name, icon: ic });
  }
  const tab = c.u8();
  if (tab >= n) bad(`tab ${tab} of ${n}`);
  const nl = c.u8();
  if (nl > COOK.LABELS) bad(`${nl} labels`);
  const labels = {};
  for (let i = 0; i < nl; i++) { const k = c.s8(), t = c.s8(); if (!(k in labels)) labels[k] = t; }   // (the first of a key wins, as the desktop's lookup)
  return { version, win, title, icon, sub, level, xp, fill, tabs, tab, labels };
});

export const readCookList = strict("CookList", (c) => {
  const win = c.u16(), tab = c.u8(), slot = c.u8(), page = c.u8(), pages = c.u8(), n = c.u8();
  if (pages < 1 || page >= pages) bad(`page ${page} of ${pages}`);
  if (n > COOK.ROWS) bad(`${n} rows`);
  if (tab === COOK.ALTS ? slot >= COOK.SLOTS : slot !== 0) bad(`slot ${slot}`);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const no = c.u16(), state = c.u8(), icon = c.icon(), name = c.s8(), sub = c.s8();
    if (state > ROW.locked) bad(`row state ${state}`);
    rows.push({ no, state, icon, name, sub });
  }
  const selected = c.u16(), empty = c.s8(), foot = c.s8();
  if (selected !== COOK.NONE && !rows.some((w) => w.no === selected)) bad(`selected ${selected} not a row`);
  return { win, tab, slot, page, pages, rows, selected, empty, foot };
});

export const readCookPage = strict("CookPage", (c) => {
  const win = c.u16(), kind = c.u8(), no = c.u16(), icon = c.icon(), name = c.s8(), lore = c.s16(), info = c.s8(), n = c.u8();
  if (kind > PAGE_KIND.pot) bad(`kind ${kind}`);
  if (n > COOK.SLOTS) bad(`${n} slots`);
  const slots = [];
  for (let i = 0; i < n; i++) {
    const ic = c.icon(), sname = c.s8(), use = c.s8(), have = c.s8(), color = c.color(), flags = c.u8();
    if (flags & ~0x07) bad(`slot flags ${flags}`);
    slots.push({ icon: ic, name: sname, use, have, color, flags });
  }
  const nt = c.u8();
  if (nt > COOK.TOOLS) bad(`${nt} tools`);
  const tools = [];
  for (let i = 0; i < nt; i++) tools.push({ icon: c.icon(), name: c.s8(), color: c.color() });
  const flags = c.u8(), most = c.u8(), note = c.s8(), noteColor = c.color();
  if (flags & ~0x07) bad(`page flags ${flags}`);
  if (most < 1 || most > COOK.MOST) bad(`most ${most}`);
  return { win, kind, no, icon, name, lore, info, slots, tools, flags, most, note, noteColor };
});

export const readCookResult = strict("CookResult", (c) => {
  const win = c.u16(), result = c.u8(), flags = c.u8(), icon = c.icon(), text = c.s16();
  if (result > RESULT.refused) bad(`result ${result}`);
  if (flags & ~0x03) bad(`result flags ${flags}`);
  return { win, result, flags, icon, text };
});

export const readCookQueue = strict("CookQueue", (c) => {
  const win = c.u16(), state = c.u8(), done = c.u16(), total = c.u16(), text = c.s8(), fill = c.u16();
  if (state > QUEUE.stopped) bad(`queue state ${state}`);
  if (fill > 1000) bad(`fill ${fill}`);
  if (done > total) bad(`${done} of ${total}`);
  return { win, state, done, total, text, fill };
});

export const readCookClose = strict("CookClose", (c) => ({ win: c.u16(), text: c.s8() }));

export const readCookDetails = strict("CookDetails", (c) => {
  const win = c.u16(), no = c.u16(), title = c.s8(), n = c.u8();
  if (n < 1 || n > COOK.SECTIONS) bad(`${n} sections`);
  const sections = [];
  for (let k = 0; k < n; k++) {
    const stitle = c.s8(), nr = c.u8();
    if (nr > COOK.SROWS) bad(`${nr} rows`);
    const rows = [];
    for (let i = 0; i < nr; i++) {
      const nc = c.u8();
      if (nc < 1 || nc > COOK.CELLS) bad(`${nc} cells`);
      const cells = [];
      for (let j = 0; j < nc; j++) cells.push({ text: c.s8(), color: c.color() });
      rows.push(cells);
    }
    sections.push({ title: stitle, rows });
  }
  return { win, no, title, sections };
});

export const readCookLarder = strict("CookLarder", (c) => {
  const win = c.u16(), state = c.u8(), icon = c.icon(), title = c.s8(), line = c.s16();
  if (state > LARDER.bag) bad(`larder state ${state}`);
  return { win, state, icon, title, line };
});

// CookPan: the Stove's pan slot, CookLarder's layout with a state of at most 1
export const readCookPan = strict("CookPan", (c) => {
  const win = c.u16(), state = c.u8(), icon = c.icon(), title = c.s8(), line = c.s16();
  if (state > PAN.none) bad(`pan state ${state}`);
  return { win, state, icon, title, line };
});

const T = COOK_TAG;
for (const [tag, read] of [[T.OPEN, readCookOpen], [T.LIST, readCookList], [T.PAGE, readCookPage], [T.RESULT, readCookResult],
  [T.QUEUE, readCookQueue], [T.CLOSE, readCookClose], [T.DETAILS, readCookDetails], [T.LARDER, readCookLarder], [T.PAN, readCookPan]]) registerServer(tag, read);

// ---- the labels: the server's (CookOpen), else the page's own word in its language (as the desktop's own table)
export const COOK_LABELS = {
  window: { en: "COOKING", pt: "COZINHAR", es: "COCINAR", zh: "烹饪" },
  ingredients: { en: "Ingredients", pt: "Ingredientes", es: "Ingredientes", zh: "食材" },
  attempt: { en: "Try", pt: "Tentar", es: "Intentar", zh: "尝试" },
  cook: { en: "Cook", pt: "Cozinhar", es: "Cocinar", zh: "烹饪" },
  details: { en: "Details", pt: "Detalhes", es: "Detalles", zh: "详情" },
  stop: { en: "Stop", pt: "Parar", es: "Detener", zh: "停止" },
  close: { en: "Close", pt: "Fechar", es: "Cerrar", zh: "关闭" },
  back: { en: "Back", pt: "Voltar", es: "Volver", zh: "返回" },
  count: { en: "Amount", pt: "Quantidade", es: "Cantidad", zh: "数量" },
  have: { en: "Have", pt: "Tem", es: "Tienes", zh: "持有" },
  missing: { en: "Missing", pt: "Faltando", es: "Falta", zh: "缺少" },
  discover: { en: "To discover", pt: "A descobrir", es: "Por descubrir", zh: "待发现" },
  locked: { en: "Locked", pt: "Bloqueada", es: "Bloqueada", zh: "未解锁" },
  empty: { en: "Nothing here.", pt: "Nada aqui.", es: "Nada aquí.", zh: "这里什么都没有。" },
  try: { en: "Try", pt: "Experimentar", es: "Probar", zh: "试做" },
  put: { en: "Add", pt: "Colocar", es: "Poner", zh: "放入" },
  take: { en: "Remove", pt: "Tirar", es: "Quitar", zh: "取出" },
  pick: { en: "Change", pt: "Trocar", es: "Cambiar", zh: "更换" },
  queue: { en: "Cooking", pt: "Cozinhando", es: "Cocinando", zh: "烹饪中" },
  burn: { en: "Burned", pt: "Queimou", es: "Quemado", zh: "烧焦了" },
  page: { en: "Page", pt: "Página", es: "Página", zh: "页" },
};
export function cookLabel(open, key, lang = "en") {
  if (open?.labels && Object.prototype.hasOwnProperty.call(open.labels, key)) return open.labels[key];
  const own = COOK_LABELS[key];
  return own ? own[lang] ?? own.en : "";
}

// ---- the lines (speak type 206): -> the request, or null when it would not be a line the server reads
const fit = (text) => (text && text.length <= COOK_LINE_MOST && /^[\x20-\x7e]+$/.test(text) ? speakRequest(COOK_CHANNEL, text) : null);
const nat = (n, most = 0xffff) => Number.isInteger(n) && n >= 0 && n <= most;
export const cookLine = {
  list: (win, page, key) => (nat(win) && nat(page, 255) && keyOk(key) ? fit(`list ${win} ${page} ${key}`) : null),
  show: (win, no) => (nat(win) && nat(no) ? fit(`show ${win} ${no}`) : null),
  // a slot's alternatives, page 0-based: the first page as three words, a later one with its page as a fourth
  alts: (win, slot, page = 0) => (nat(win) && nat(slot, COOK.SLOTS - 1) && nat(page, 255) ? fit(page ? `alts ${win} ${slot} ${page}` : `alts ${win} ${slot}`) : null),
  pick: (win, slot, no) => (nat(win) && nat(slot, COOK.SLOTS - 1) && nat(no) ? fit(`pick ${win} ${slot} ${no}`) : null),
  cook: (win, no, count) => (nat(win) && nat(no) && Number.isInteger(count) && count >= 1 && count <= COOK.MOST ? fit(`cook ${win} ${no} ${count}`) : null),
  put: (win, no) => (nat(win) && nat(no) ? fit(`put ${win} ${no}`) : null),
  take: (win, slot) => (nat(win) && nat(slot, COOK.SLOTS - 1) ? fit(`take ${win} ${slot}`) : null),
  try: (win, key) => (nat(win) && keyOk(key) && key !== "try" ? fit(`try ${win} ${key}`) : null),
  details: (win, no) => (nat(win) && nat(no) ? fit(`details ${win} ${no}`) : null),
  stop: (win) => (nat(win) ? fit(`stop ${win}`) : null),
  // the pan slot: sets the best carried pan on the Stove, or takes the set one back (the server decides)
  pan: (win) => (nat(win) ? fit(`pan ${win}`) : null),
  close: (win) => (nat(win) ? fit(`close ${win}`) : null),
};
