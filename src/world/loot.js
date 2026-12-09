// Loot All and the loot lists, as the desktop does them (no DOM here: ui/loot.js draws them; the tests read this).
//
// - A window of a container lying on the map (OpenContainer's flag 0x02) whose item has a Loot All button in the
//   game's item table (LOOT_ALL_TYPES: the loot bags, the chests, barrels, pots and boxes) gets the button.
// - Loot All sends one LootContainer (38): the window's index, then a blacklist entry for each item of the window whose
//   type is on the blacklist, else a whitelist entry when it is on the whitelist (u16 type, u8 the entry's rarity
//   flags), in the window's order. Only the items in that window are named; an item on both lists goes as black. Then
//   the window closes (CloseContainer), as the desktop closes it right after the request.
// - The lists stay on this device, per character (the desktop keeps them on the PC, per character). An entry is a type
//   and its rarity flags: a set bit is a rarity the entry leaves out (Common 1, Uncommon 2, Rare 4, Epic 8, Legendary
//   16); a new entry covers every rarity (0). The two lists are kept apart: adding to one leaves the other as it is.
// - The Loot All key (the keypad's +) first looks for a reason to loot in the first open window that has the button:
//   an item that stacks past 100, or an item the lists let through that the free capacity can carry (its weight by
//   rarity, at most 100 of a stack). Found: Loot All. None: an empty window closes, otherwise "This object is too heavy."
// - The server's answer, LootedInformation (Message 64): "You looted 2x Gold." in the game's words (English, or the
//   Portuguese text in Portuguese), each item in its rarity's colour.

// the item types with a Loot All button (the game's item table, its Loot All flag)
export const LOOT_ALL_TYPES = new Set([30, 31, 32, 33, 34, 36, 37, 38, 81, 177, 263, 264, 265, 266, 267, 268, 269, 270, 271,
  272, 280, 282, 307, 310, 311, 312, 341, 342, 443, 444, 445, 447, 448, 449, 573, 574, 61141, 61162]);
// the item types the game names as a plural ("1x Gold", never "a Gold")
export const PLURAL_TYPES = new Set([28, 76, 122, 194, 234, 238, 568, 569, 570, 61121, 61122, 61123]);

export const MSG_LOOTED = 64;            // LootedInformation: u32 container id, bool all looted, u8 n, n x (u16 type, u8 rarity, u16 count)
export const LOOT_KEY = "NumpadAdd";     // the desktop's Loot All key (KeypadPlus)
export const RARITIES = 5;               // Common, Uncommon, Rare, Epic, Legendary: a bit each
export const ON_MAP = 0x02;              // OpenContainer's flag: the container lies on the map
const STACK_LOOTS = 100;                 // an item that stacks past this is always worth a Loot All key press
const WEIGHT_BY_RARITY = [1, 0.8, 0.7, 0.6, 0.5];   // an item's weight by its rarity (Common .. Legendary)

// the game's own words (its translation tables): pt, en, es
export const LOOT_WORDS = {
  pt: {"LootAll": "Saquear", "ItemRemoveBlacklist": "Remover da Lista Negra", "ItemAddBlacklist": "Adicionar à Lista Negra", "ItemRemoveWhitelist": "Remover da Lista Branca", "ItemAddWhitelist": "Adicionar à Lista Branca", "ItemHasRemovedBlacklist": "{0} foi removido da sua lista negra.", "ItemHasAddedBlacklist": "{0} foi adicionado à sua lista negra.", "ItemHasRemovedWhitelist": "{0} foi removido da sua lista branca.", "ItemHasAddedWhitelist": "{0} foi adicionado à sua lista branca.", "ItemHoldAlt": "[segure alt para alternar lista negra]", "ControlForItemOptions": "Segure [control] para ver opções extras do item.", "UILootList": "Lista de Saque", "UILootIgnoreList": "Lista de Ignorar Saque", "UIBlacklist": "Lista Negra", "UIWhitelist": "Lista Branca", "UIBlacklistInfo": "Adicionar um item à lista negra fará com que ele seja completamente ignorado ao clicar em \"Saquear Tudo\"", "UIWhitelistInfo": "Adicionar um item à lista branca fará com que <#FEF3C0>apenas</color> esse item seja coletado ao clicar em \"Saquear Tudo\"", "UIIgnoreListInfo": "[Control] + [Clique Esquerdo] em um Item para Adicionar ou Remover da Lista Negra.", "UIToggleCommon": "Se ativado, inclui Comum", "UIToggleUncommon": "Se ativado, inclui Incomum", "UIToggleRare": "Se ativado, inclui Raro", "UIToggleEpic": "Se ativado, inclui Épico", "UIToggleLegendary": "Se ativado, inclui Lendário", "BlackListAlready": "Já está na lista negra.", "WhiteListAlready": "Já está na lista branca.", "MessageTooHeavy": "Este objeto é muito pesado."},
  en: {"LootAll": "Loot All", "ItemRemoveBlacklist": "Remove from Blacklist", "ItemAddBlacklist": "Add to Blacklist", "ItemRemoveWhitelist": "Remove from Whitelist", "ItemAddWhitelist": "Add to Whitelist", "ItemHasRemovedBlacklist": "{0} has been removed from your blacklist.", "ItemHasAddedBlacklist": "{0} has been added to your blacklist.", "ItemHasRemovedWhitelist": "{0} has been removed from your whitelist.", "ItemHasAddedWhitelist": "{0} has been added to your whitelist.", "ItemHoldAlt": "[hold alt to toggle blacklist]", "ControlForItemOptions": "Hold [control] to see extra item options.", "UILootList": "Loot List", "UILootIgnoreList": "Loot Ignore List", "UIBlacklist": "Blacklist", "UIWhitelist": "Whitelist", "UIBlacklistInfo": "Adding an item to the blacklist will make it get completely ignored when clicking on \"Loot All\"", "UIWhitelistInfo": "Adding an item to the whitelist will make it so that <#FEF3C0>only</color> that item is picked up when clicking on \"Loot All\"", "UIIgnoreListInfo": "[Control] + [Left-Click] on an Item to Add or Remove from Blacklist.", "UIToggleCommon": "If toggled, includes Common", "UIToggleUncommon": "If toggled, includes Uncommon", "UIToggleRare": "If toggled, includes Rare", "UIToggleEpic": "If toggled, includes Epic", "UIToggleLegendary": "If toggled, includes Legendary", "BlackListAlready": "Already in the blacklist.", "WhiteListAlready": "Already in the whitelist.", "MessageTooHeavy": "This object is too heavy."},
  es: {"LootAll": "Saquear Todo", "ItemRemoveBlacklist": "Quitar de la Lista Negra", "ItemAddBlacklist": "Agregar a Lista Negra", "ItemRemoveWhitelist": "Quitar de la Lista Blanca", "ItemAddWhitelist": "Agregar a Lista Blanca", "ItemHasRemovedBlacklist": "{0} fue quitado de tu lista negra.", "ItemHasAddedBlacklist": "{0} fue agregado a tu lista negra.", "ItemHasRemovedWhitelist": "{0} fue quitado de tu lista blanca.", "ItemHasAddedWhitelist": "{0} fue agregado a tu lista blanca.", "ItemHoldAlt": "[mantén alt para alternar la lista negra]", "ControlForItemOptions": "Mantén [control] para ver opciones extra del objeto.", "UILootList": "Lista de Botín", "UILootIgnoreList": "Botín Ignorado", "UIBlacklist": "Lista Negra", "UIWhitelist": "Lista Blanca", "UIBlacklistInfo": "Agregar un objeto a la lista negra hará que se ignore por completo al hacer clic en \"Saquear Todo\"", "UIWhitelistInfo": "Agregar un objeto a la lista blanca hará que <#FEF3C0>solo</color> se recoja ese objeto al hacer clic en \"Saquear Todo\"", "UIIgnoreListInfo": "[Control] + [Clic Izquierdo] sobre un Objeto para Agregarlo o Quitarlo de la Lista Negra.", "UIToggleCommon": "Si se activa, incluye Común", "UIToggleUncommon": "Si se activa, incluye Poco común", "UIToggleRare": "Si se activa, incluye Raro", "UIToggleEpic": "Si se activa, incluye Épico", "UIToggleLegendary": "Si se activa, incluye Legendario", "BlackListAlready": "Ya está en la lista negra.", "WhiteListAlready": "Ya está en la lista blanca.", "MessageTooHeavy": "Este objeto es demasiado pesado."},
  zh: {"LootAll": "全部拾取", "ItemRemoveBlacklist": "从黑名单中移除", "ItemAddBlacklist": "加入黑名单", "ItemRemoveWhitelist": "从白名单中移除", "ItemAddWhitelist": "加入白名单", "ItemHasRemovedBlacklist": "{0}已从你的黑名单中移除。", "ItemHasAddedBlacklist": "{0}已加入你的黑名单。", "ItemHasRemovedWhitelist": "{0}已从你的白名单中移除。", "ItemHasAddedWhitelist": "{0}已加入你的白名单。", "ItemHoldAlt": "[按住Alt切换黑名单]", "ControlForItemOptions": "按住[Control]可查看更多物品选项。", "UILootList": "拾取列表", "UILootIgnoreList": "拾取忽略列表", "UIBlacklist": "黑名单", "UIWhitelist": "白名单", "UIBlacklistInfo": "把物品加入黑名单后，点击“全部拾取”时会完全忽略它", "UIWhitelistInfo": "把物品加入白名单后，点击“全部拾取”时<#FEF3C0>只会</color>拾取该物品", "UIIgnoreListInfo": "[Control] + [鼠标左键]点击物品，可将其加入或移出黑名单。", "UIToggleCommon": "开启后，包含普通品质", "UIToggleUncommon": "开启后，包含优良品质", "UIToggleRare": "开启后，包含稀有品质", "UIToggleEpic": "开启后，包含史诗品质", "UIToggleLegendary": "开启后，包含传说品质", "BlackListAlready": "已在黑名单中。", "WhiteListAlready": "已在白名单中。", "MessageTooHeavy": "这件物品太重了。"},
};
export const lootWords = (lang) => LOOT_WORDS[lang] || LOOT_WORDS.en;
export const TOGGLE_KEYS = ["UIToggleCommon", "UIToggleUncommon", "UIToggleRare", "UIToggleEpic", "UIToggleLegendary"];
export const fill = (tpl, ...vals) => tpl.replace(/\{(\d+)\}/g, (_, i) => vals[+i] ?? "");

// "<#FEF3C0>only</color>" -> [{text, color}] (the game's rich-text colour marks)
export function richParts(s) {
  const out = [];
  const re = /<#([0-9A-Fa-f]{6})>(.*?)<\/color>/g;
  let at = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > at) out.push({ text: s.slice(at, m.index) });
    out.push({ text: m[2], color: `#${m[1]}` });
    at = re.lastIndex;
  }
  if (at < s.length) out.push({ text: s.slice(at) });
  return out;
}

// whether a window is of a kind with a Loot All button (a container lying on the map, its item marked so)
export const lootable = (win) => !!win && (win.flags & ON_MAP) !== 0 && LOOT_ALL_TYPES.has(win.itemType);
// whether a window gets the Loot All button now: one of that kind that holds something (the desktop shows none on an
// empty barrel or chest, and shows it as soon as an item lies in it)
export const hasLootAll = (win) => lootable(win) && (win.items || []).some(Boolean);
// the first open window with the button, in the order the windows opened (the desktop's key loots that one)
export function firstLootWindow(windows) {
  for (const [index, win] of windows) if (lootable(win)) return { index, win };   // (an empty one too: the key closes it)
  return null;
}

// the two lists of one character, kept in the device's storage (a storage that throws or is absent: kept in memory)
export class LootLists {
  constructor(storage = null, key = "") {
    this.storage = storage;
    this.key = key;
    this.black = [];   // [{type, flags}]
    this.white = [];
    this.listeners = new Set();
    this.load();
  }
  static keyFor(name) { return `og.lootlists.${String(name || "").toLowerCase()}`; }
  load() {
    this.black = []; this.white = [];
    if (!this.storage || !this.key) return;
    try {
      const raw = this.storage.getItem(this.key);
      const d = raw ? JSON.parse(raw) : null;
      const clean = (l) => (Array.isArray(l) ? l : []).filter((e) => Number.isInteger(e?.type) && e.type > 0 && e.type < 65536)
        .map((e) => ({ type: e.type, flags: (e.flags | 0) & 31 }));
      if (d) { this.black = clean(d.black); this.white = clean(d.white); }
    } catch { /* no storage: the lists start empty */ }
  }
  // another character (the lists are per character): its own lists
  use(key) { this.key = key; this.load(); this.changed(); }
  save() {
    if (!this.storage || !this.key) return;
    try { this.storage.setItem(this.key, JSON.stringify({ black: this.black, white: this.white })); } catch { /* full or blocked */ }
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  changed() { this.save(); for (const fn of this.listeners) fn(); }
  list(which) { return which === "white" ? this.white : this.black; }
  find(which, type) { return this.list(which).findIndex((e) => e.type === type); }
  has(which, type) { return this.find(which, type) >= 0; }
  // add or remove (the item options' button) -> "added" | "removed"
  toggle(which, type) {
    const l = this.list(which), i = this.find(which, type);
    if (i >= 0) { l.splice(i, 1); this.changed(); return "removed"; }
    l.push({ type, flags: 0 });
    this.changed();
    return "added";
  }
  remove(which, type) { const i = this.find(which, type); if (i >= 0) { this.list(which).splice(i, 1); this.changed(); } }
  // a rarity's toggle on an entry: a set bit leaves that rarity out
  flip(which, type, rarity) {
    const e = this.list(which)[this.find(which, type)];
    if (!e || rarity < 0 || rarity >= RARITIES) return;
    e.flags ^= 1 << rarity;
    this.changed();
  }
  // the lists as Loot All names them for a window's items: [black, white] of [type, flags]
  forWindow(items) {
    const black = [], white = [];
    for (const it of items || []) {
      if (!it || !it.itemType) continue;
      const b = this.find("black", it.itemType);
      if (b >= 0) { black.push([it.itemType, this.black[b].flags]); continue; }
      const w = this.find("white", it.itemType);
      if (w >= 0) white.push([it.itemType, this.white[w].flags]);
    }
    return [black.slice(0, 255), white.slice(0, 255)];
  }
  // the Loot All key's check of one item, as the desktop makes it: true when a whitelist entry of the type leaves the
  // item's rarity out, when no blacklist entry names the type, or when the blacklist entry covers the rarity (an
  // item on no list passes)
  keyPasses(type, rarity) {
    const bit = 1 << (rarity & 31);
    const w = this.find("white", type);
    if (w >= 0 && (this.white[w].flags & bit) !== 0) return true;
    const b = this.find("black", type);
    if (b < 0) return true;
    return (this.black[b].flags & bit) === 0;
  }
}

// the Loot All key on a window -> "loot" | "close" (nothing in it) | "heavy" (nothing worth it fits)
// items: the page's item table (type -> {stack, weight}); free: the capacity left (UpdateStats' capacity)
export function keyDecision(win, lists, items, free) {
  const list = (win?.items || []).filter((it) => it && it.itemType);
  for (const it of list) {
    const def = items?.[String(it.itemType)] || {};
    if ((def.stack || 1) > STACK_LOOTS) return "loot";
    if (!lists.keyPasses(it.itemType, it.rarity || 0)) continue;
    const n = Math.max(1, Math.min(STACK_LOOTS, it.count || 1));
    const w = (def.weight || 0) * (WEIGHT_BY_RARITY[it.rarity || 0] ?? 1);
    if (n * w * 0.1 <= free) return "loot";
  }
  return list.length ? "heavy" : "close";
}

// ---- the looted line
// English plural, as the game makes it ("2x Bread Pieces", "2x Knives", "2x Bones")
export function pluralEn(name) {
  const ends = (s) => name.toLowerCase().endsWith(s);
  if (ends("s") && !ends("ss") && !ends("us")) return name;
  if (["s", "ch", "sh", "x", "z"].some(ends)) return ends("blueberries") || ends("bones") || ends("fish") ? name : `${name}es`;
  for (const f of ["f", "fe"]) if (ends(f)) return `${name.slice(0, name.length - f.length)}ves`;
  const before = name.charAt(name.length - 2);
  if (ends("y")) return "aeiou".includes(before) ? `${name}s` : `${name.slice(0, -1)}ies`;
  if (ends("o")) return "aeiou".includes(before) ? `${name}s` : `${name}es`;
  if (name.toLowerCase() === "gold") return name;
  return `${name}s`;
}
// Portuguese plural, as the game makes it
export function pluralPt(name) {
  const endsCase = (s) => name.endsWith(s), ends = (s) => name.toLowerCase().endsWith(s);
  if (["s", "z", "x", "ch", "sh"].some(endsCase)) return name;
  if (ends("l")) return `${name.slice(0, -1)}is`;
  if (ends("r") || ends("z")) return `${name}es`;
  if (ends("m")) return `${name.slice(0, -1)}ns`;
  if (ends("ão")) return `${name.slice(0, -2)}ões`;
  if (["a", "e", "i", "o", "u"].some(ends)) return `${name}s`;
  return `${name}es`;
}
// whether a Portuguese item name takes "uma"
export function femininePt(name) {
  const n = name.toLowerCase();
  if (["problema", "sistema", "tema", "poema", "mapa", "dia"].includes(n)) return false;
  return ["a", "ção", "gem", "dade", "tude", "ice"].some((s) => n.endsWith(s));
}

// Message 64's args -> {containerId, all, items: [{type, rarity, count}]}
export function readLooted(args) {
  const v = (args || []).map(([, x]) => (typeof x === "bigint" ? Number(x) : x));
  const out = { containerId: v[0] ?? 0, all: !!v[1], items: [] };
  for (let i = 3; i + 2 < v.length; i += 3) {
    out.items.push({ type: v[i], rarity: v[i + 1] ?? 0, count: v[i + 2] ?? 1 });
  }
  return out;
}

// the looted line as parts [{text, color?}]: "You looted " + "a/an/Nx name" joined by ", " + "." ("You looted nothing.");
// the same item and rarity counted once. Portuguese has its own text; every other language reads the English one.
// name(type) -> the item's name in that language; color(rarity) -> its colour
export function lootedParts(looted, { lang = "en", name = (t) => `#${t}`, color = () => null } = {}) {
  const pt = lang === "pt";
  const parts = [{ text: pt ? "Você saqueou " : "You looted " }];
  const groups = new Map();
  for (const it of looted.items) {
    const k = `${it.type}:${it.rarity}`;
    const g = groups.get(k);
    const n = Math.max(1, it.count | 0);
    if (g) g.count += n; else groups.set(k, { type: it.type, rarity: it.rarity, count: n });
  }
  if (!groups.size) { parts.push({ text: pt ? "nada." : "nothing." }); return parts; }
  let first = true;
  for (const g of groups.values()) {
    if (!first) parts.push({ text: ", " });
    first = false;
    let nm = name(g.type);
    if (g.count < 2 && !PLURAL_TYPES.has(g.type)) {
      parts.push({ text: pt ? (femininePt(nm) ? "uma " : "um ") : ("aeiou".includes(nm.charAt(0).toLowerCase()) ? "an " : "a ") });
    } else {
      nm = pt ? pluralPt(nm) : pluralEn(nm);
      parts.push({ text: `${g.count}x ` });
    }
    parts.push({ text: nm, color: color(g.rarity) });
  }
  parts.push({ text: "." });
  return parts;
}
