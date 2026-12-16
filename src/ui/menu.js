// The menu's buttons drawn as the desktop client's icon buttons (the assets site's icons atlas, its "menu" group: the
// framed squares of the desktop's button bar). A desktop browser (and a tablet) shows the icon alone, with the button's
// name in a tooltip on hover or keyboard focus; a phone folds them behind one menu button (ui/dock.js), where each one
// shows its icon and its name. Every icon button keeps its name for screen
// readers (aria-label). Without the atlas's "menu" group (an older assets site) a button keeps its text, as before.

import { FEEDBACK_WORDS } from "./feedback.js";
import { BIGMAP } from "../world/bigmap.data.js";
import { keys } from "../world/hotkeys.js";
import { OUTFIT } from "../world/outfit.data.js";
import { RANK } from "../world/rank.data.js";
import { TOPBAR } from "../world/topbar.data.js";
import { TASK_PICS } from "../world/task.data.js";
import { bookUrl } from "../world/bestiary.js";

// each button by its class -> the icon's key
export const MENU_KEYS = {
  "menu-button": "menu", look: "look", leave: "leave", "chat-toggle": "chat", "stats-button": "stats", "traits-button": "traits",
  "friends-button": "friends", "skills-button": "skills", "spells-button": "spells", "quests-button": "quests", "market-button": "market", "depot-go": "depot",
  "feedback-button": "feedback", "fs-button": "fullscreen", "battle-button": "battle", "near-button": "target", "lootbag-button": "loot",
  "minimap-button": "minimap", "inv-button": "inventory", "bigmap-button": "overworld", "outfit-button": "outfit",
  "rank-button": "rank", "tasks-button": "tasks", "mount-button": "mounts", "bestiary-button": "bestiary",
};

// the buttons' names (the look's name is its current label: what a press switches to); the Outfit's: the first line of
// the desktop's tooltip (Outfit / Roupa / Atuendo)
const outfitName = (lang) => String(OUTFIT.words[lang]?.UIOutfitTip || OUTFIT.words.en.UIOutfitTip).split("\n")[0];
export const MENU_WORDS = {
  pt: { menu: "Menu", leave: "Sair", chat: "Chat", stats: "Atributos", traits: "Talentos", spells: "Habilidades", friends: "Amigos", skills: "Profissões", quests: "Missões", market: "Mercado",
    depot: "Depósito", feedback: FEEDBACK_WORDS.pt, fullscreen: "Tela cheia", battle: "Lista de Batalha", target: "Alvo Automático", loot: "Saquear", lookLight: "Visual leve", lookFull: "Visual completo",
    minimap: "Minimapa", inventory: "Inventário", overworld: BIGMAP.words.pt?.UIOverworld || "Mundo", outfit: outfitName("pt"), rank: RANK.words.pt.UILeaderboard, tasks: "Tarefas", mounts: "Montarias", bestiary: "Bestiário" },
  en: { menu: "Menu", leave: "Leave", chat: "Chat", stats: "Stats", traits: "Traits", spells: "Skills", friends: "Friends", skills: "Professions", quests: "Quests", market: "Market",
    depot: "Depot", feedback: FEEDBACK_WORDS.en, fullscreen: "Full screen", battle: "Battle List", target: "Auto Target", loot: "Loot", lookLight: "Light look", lookFull: "Full look",
    minimap: "Minimap", inventory: "Inventory", overworld: BIGMAP.words.en.UIOverworld, outfit: outfitName("en"), rank: RANK.words.en.UILeaderboard, tasks: "Tasks", mounts: "Mounts", bestiary: "Bestiary" },
  es: { menu: "Menú", leave: "Salir", chat: "Chat", stats: "Atributos", traits: "Talentos", spells: "Habilidades", friends: "Amigos", skills: "Profesiones", quests: "Misiones", market: "Mercado",
    depot: "Depósito", feedback: FEEDBACK_WORDS.es, fullscreen: "Pantalla completa", battle: "Lista de Batalla", target: "Objetivo automático", loot: "Saquear", lookLight: "Aspecto ligero", lookFull: "Aspecto completo",
    minimap: "Minimapa", inventory: "Inventario", overworld: BIGMAP.words.es?.UIOverworld || "Superficie", outfit: outfitName("es"), rank: RANK.words.es.UILeaderboard, tasks: "Tareas", mounts: "Monturas", bestiary: "Bestiario" },
  zh: { menu: "菜单", leave: "离开", chat: "聊天", stats: "属性", traits: "天赋", spells: "技能", friends: "好友", skills: "专业", quests: "任务", market: "市场",
    depot: "仓库", feedback: FEEDBACK_WORDS.zh, fullscreen: "全屏", battle: "战斗列表", target: "自动目标", loot: "拾取", lookLight: "简洁画面", lookFull: "完整画面",
    minimap: "小地图", inventory: "背包", overworld: BIGMAP.words.zh?.UIOverworld || "世界地图", outfit: outfitName("zh"), rank: RANK.words.zh?.UILeaderboard || "排行榜", tasks: "任务板", mounts: "坐骑", bestiary: "怪物图鉴" },
};
// the keys that open the same windows (shown in the tooltip after the name): the player's own keys (world/hotkeys.js,
// set in the Options), and the page's own fixed one (the professions)
export const HOTKEY_ACTIONS = { stats: "openStats", traits: "openSkills", friends: "openVip", spells: "openAbilities", battle: "openBattle",
  target: "autoTarget", minimap: "openMinimap", inventory: "openInventory", overworld: "openMap", look: "openOptions", outfit: "openOutfit", rank: "openRank", mounts: "rideMount" };
export const HOTKEYS = { stats: "K", traits: "N", friends: "Y", spells: "J", battle: "B", target: "Space", minimap: "P", inventory: "I",
  overworld: "M", look: "O", skills: "Ctrl+G", outfit: "Minus", rank: "H" };   // (the defaults; the page's own fixed one: the professions)
export const hotkeyOf = (key) => (HOTKEY_ACTIONS[key] ? keys().label(HOTKEY_ACTIONS[key]) : HOTKEYS[key] || "");
// a button whose icon is not in the menu's group: another of the atlas's icons (the spell window: a spell's own icon)
export const ICON_ELSEWHERE = { spells: ["spells", 18], target: ["sprites", "Interface_8"],   // (the auto-target key: the game's reticle)
  minimap: ["sprites", "Interface_9"] };   // (an atlas before the menu's own "minimap": the same desktop button in its sprites group)
// a mouse's top bar draws the desktop's own button where a finger's menu shows another picture: the spell window's is the
// desktop bar's Abilities button (the reticle), a phone's list keeps a spell's picture (its reticle is the target button's)
export const ICON_MOUSE = { spells: ["sprites", "Interface_8"] };
// a button whose icon is one of the interface's own sprites (sprites.json); none left: the Battle List's is the desktop's
// own button now (ICON_URL)
export const ICON_SPRITE = {};
// a button whose icon, on an atlas without its own, is an item's picture: the Inventory's is the Simple Bag (the page's
// bag button before the atlas had the desktop's helmet)
export const ICON_ITEM = { inventory: 99, loot: 36 };   // (the Loot button: a Loot Bag's own icon)
// a button whose icon is a picture the page carries itself: the Overworld's and the Outfit's, the desktop's own bar
// buttons (world/bigmap.data.js, world/outfit.data.js): [atlas, [w, h]] or, a piece of an atlas, [atlas, [w, h], [x, y],
// [atlas w, atlas h]]
const outfitBar = OUTFIT.sprites?.rects?.bar;
export const ICON_URL = { overworld: [BIGMAP.button.atlas, BIGMAP.button.size],
  battle: [TOPBAR.battle.atlas, TOPBAR.battle.size], mounts: [TOPBAR.mounts.atlas, TOPBAR.mounts.size], traitsLit: [TOPBAR.traitsLit.atlas, TOPBAR.traitsLit.size],   // (world/topbar.data.js)
  rank: [RANK.atlas, RANK.button.slice(2), RANK.button.slice(0, 2), RANK.size],   // (the top bar's trophy: world/rank.data.js)
  ...(TASK_PICS.button ? { tasks: [TASK_PICS.button.src, TASK_PICS.button.size] } : {}),   // (the Task panel's button: world/task.data.js)
  bestiary: [bookUrl(), [14, 15]],   // (the Bestiary's book, the desktop's own top-bar button: world/bestiary.js)
  ...(outfitBar ? { outfit: [OUTFIT.sprites.atlas, outfitBar.slice(2), outfitBar.slice(0, 2), OUTFIT.sprites.size] } : {}) };
export function urlIcon(key) {
  const u = ICON_URL[key];
  if (!u || typeof document === "undefined") return null;
  const el = document.createElement("span");
  el.className = "og-icon og-icon-sprite";
  const [w, h] = u[1], [x, y] = u[2] || [0, 0], [aw, ah] = u[3] || u[1];
  for (const [k, v] of [["--iw", w], ["--ih", h], ["--ix", x], ["--iy", y], ["--aw", aw], ["--ah", ah]]) el.style.setProperty(k, v);
  el.style.backgroundImage = `url("${u[0]}")`;
  return el;
}
export function itemIcon(ui, type) {
  const url = ui?.items?.[String(type)]?.icon && ui.itemIcon ? ui.itemIcon(type) : null;
  if (!url) return null;
  const img = document.createElement("img");
  img.src = url; img.alt = ""; img.draggable = false;
  img.className = "og-icon-item";
  return img;
}
export function spriteIcon(ui, name) {
  const s = ui?.sprites?.[name];
  if (!s || !ui.sprite || !Array.isArray(s.size)) return null;
  const el = document.createElement("span");
  el.className = "og-icon og-icon-sprite";
  const [w, h] = s.size;
  for (const [k, v] of [["--iw", w], ["--ih", h], ["--ix", 0], ["--iy", 0], ["--aw", w], ["--ah", h]]) el.style.setProperty(k, v);
  el.style.backgroundImage = `url("${ui.sprite(name)}")`;
  return el;
}

export const menuWords = (lang) => MENU_WORDS[lang] || MENU_WORDS.en;
export const menuName = (key, lang) => menuWords(lang)[key] ?? key;
// (as the desktop's top bar: the name, and the key in brackets on a line under it)
export const tipFor = (key, name) => { const k = hotkeyOf(key); return k ? `${name}\n[${k}]` : name; };
// every drawn button's tooltip again (a key set in the Options)
export function refreshTips(root = typeof document !== "undefined" ? document : null) {
  for (const b of root?.querySelectorAll?.("[data-menu]") || []) b.dataset.tip = tipFor(b.dataset.menu, b.getAttribute("aria-label") || b.dataset.menu);
}
export const isIconized = (b) => !!b?.dataset?.menu;

const mk = (cls) => { const e = document.createElement("span"); e.className = cls; return e; };

// the button's name: its label, its tooltip and its screen-reader name; a button without its icon shows it as its text
export function setLabel(b, name) {
  if (!b) return;
  const label = isIconized(b) ? b.querySelector(".menu-label") : null;
  if (!label) { b.textContent = name; return; }
  label.textContent = name;
  b.setAttribute("aria-label", name);
  b.dataset.tip = tipFor(b.dataset.menu, name);
}

// a small mark on the button's corner (the points to spend, the lines missed): its text, or "" for none. Kept on the
// button (data-badge) so a button that gets its icon later shows it too.
export function setBadge(b, text) {
  const t = text || "";
  if (!b?.dataset || b.dataset.badge === t) return;   // (unchanged: nothing written, no mutation for the menu's mark)
  b.dataset.badge = t;
  const s = b.querySelector?.(".menu-badge");
  if (s) { s.textContent = t; s.hidden = !t; }
}

// one button -> its icon and its name (true when drawn). iconFor(key) -> the atlas's icon element or null; the
// fullscreen button keeps its own drawn corners. Run again on a drawn button: nothing changes.
export function iconize(b, key, iconFor, name) {
  if (!b || isIconized(b)) return false;
  const own = b.querySelector(".fs-icon");
  const icon = iconFor(key) || own;
  if (!icon) return false;
  icon.classList.add("menu-glyph");
  icon.setAttribute("aria-hidden", "true");
  // (the button's other parts stay after the name: the chat's missed-lines count)
  const keep = [...b.children].filter((c) => c !== icon && !c.classList.contains("menu-label") && !c.classList.contains("menu-badge"));
  const label = mk("menu-label");
  label.textContent = name;
  const badge = mk("menu-badge");
  badge.textContent = b.dataset.badge || "";
  badge.hidden = !b.dataset.badge;
  b.replaceChildren(icon, label, ...keep, badge);
  b.classList.add("menu-icon");
  b.dataset.menu = key;
  b.removeAttribute("title");   // (the page's own tooltip shows the name: no second one from the browser)
  b.setAttribute("aria-label", name);
  b.dataset.tip = tipFor(key, name);
  return true;
}

// the top bar's two pairs of brackets (style.css places them by order: the desktop's buttons between the first pair, the
// page's own between the second); made once, only with the icons (a bar of words keeps no brackets)
export function barBrackets(bar) {
  if (!bar || typeof document === "undefined" || bar.querySelector(":scope > .bar-bracket")) return false;
  for (const c of ["g1 l", "g1 r", "g2 l", "g2 r"]) {
    const e = document.createElement("span");
    e.className = `bar-bracket ${c}`;
    e.setAttribute("aria-hidden", "true");
    bar.append(e);
  }
  return true;
}

// every menu button in the world's element -> its icon (ui: loadUi()'s, with icon(group, key)); -> how many were drawn
export function menuIcons(root, ui, lang) {
  if (!ui?.icon || !ui.icon("menu", "menu")) return 0;   // (an assets site without the menu's icons: every button as before)
  if (!root._tipsWatched) { root._tipsWatched = true; keys().on(() => refreshTips(root)); }
  let n = 0;
  const mouse = !globalThis.document?.documentElement?.classList?.contains?.("touch");
  for (const [cls, key] of Object.entries(MENU_KEYS)) {
    for (const b of root.querySelectorAll(`.${cls}`)) {
      const name = key === "look" ? b.textContent.trim() || menuName("lookLight", lang) : menuName(key, lang);
      if (iconize(b, key, (k) => (mouse && ICON_MOUSE[k] ? ui.icon(...ICON_MOUSE[k]) : null) || ui.icon("menu", k) || (ICON_ELSEWHERE[k] ? ui.icon(...ICON_ELSEWHERE[k]) : null) || (ICON_SPRITE[k] ? spriteIcon(ui, ICON_SPRITE[k]) : null)
        || (ICON_ITEM[k] ? itemIcon(ui, ICON_ITEM[k]) : null) || urlIcon(k), name)) {
        n++;
        // the trait tree's button: the desktop's lit one beside it, shown instead while points wait (style.css)
        const lit = key === "traits" ? urlIcon("traitsLit") : null;
        if (lit) { lit.classList.add("menu-glyph", "menu-glyph-lit"); lit.setAttribute("aria-hidden", "true"); b.firstChild.after(lit); }
      }
    }
  }
  if (n) barBrackets(root.querySelector?.(".toolbar"));
  return n;
}
