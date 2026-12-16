// The phone's side column and its menu (style.css, "the phone's HUD"). On a small screen (520 px wide, or 500 px tall in
// landscape) a short column stands at the screen's right, under the minimap (upright) or left of it (sideways): the menu
// button, the Options (the Escape menu, kept on its own), the auto-target button with the Loot button level with it at its
// left, and the depot's button (shown only beside a depot). Every other menu button - the character's windows, the game's,
// the system's: made by its own window, in the toolbar or straight in the world - folds into the menu's sheet, closed at
// the start: a tap on the menu button opens it (each button a tile, its icon over its name, in three groups); a tap on one
// does what that button does and closes the sheet, as do a tap outside it and Escape. The menu button carries a mark while
// something folded inside wants a look (the chat's missed lines, points to spend). On a bigger window every button goes back
// to the place it was made in: the desktop's layout is untouched.
import { menuName, setBadge } from "./menu.js";

export const PHONE_QUERY = "(max-width: 520px), (max-height: 500px) and (orientation: landscape)";
// the column's order, top to bottom (the classes the windows give their buttons); near-button: the auto-target key's, a phone only
export const SIDE = ["menu-button", "look", "near-button", "depot-go"];
// the buttons beside the column, out of its flow (the column keeps its height, so the windows keep their places): the
// Loot button, level with the target button at its left (ui/lootbutton.js)
export const BESIDE = { "lootbag-button": "near-button" };
// the menu's sheet, in groups, each group's buttons in order (bag-button: the backpack in one tap, ui/inventory.js)
export const MENU_GROUPS = [
  ["character", ["inv-button", "bag-button", "stats-button", "traits-button", "spells-button", "outfit-button", "skills-button"]],
  ["game", ["battle-button", "chat-toggle", "friends-button", "rank-button", "bigmap-button", "quests-button", "tasks-button", "bestiary-button", "market-button"]],
  ["system", ["fs-button", "feedback-button", "leave"]],
];
export const MENU_ITEMS = MENU_GROUPS.flatMap(([, list]) => list);
// the groups' headings
export const GROUP_WORDS = {
  pt: { character: "Personagem", game: "Jogo", system: "Sistema" },
  en: { character: "Character", game: "Game", system: "System" },
  es: { character: "Personaje", game: "Juego", system: "Sistema" },
  zh: { character: "角色", game: "游戏", system: "系统" },
};
// the top bar's buttons a phone does without (put away while the screen is small, back in the bar on a bigger one): the
// Minimap's, as a phone folds its minimap with a tap on it and opens it with its own "Mapa" button (ui/hud.js)
export const PUT_AWAY = ["minimap-button"];

export function dockSideButtons(root, small = typeof matchMedia === "function" ? matchMedia(PHONE_QUERY) : null, { lang = "pt" } = {}) {
  const dock = document.createElement("div");
  dock.className = "dock";
  root.append(dock);
  // the menu button (its icon comes with the page's icons, ui/menu.js; until then its word) and the list it opens
  const button = document.createElement("button");
  button.type = "button";
  button.className = "menu-button og-btn og-btn-small og-outline";
  button.textContent = menuName("menu", lang);
  button.setAttribute?.("aria-expanded", "false");
  button.setAttribute?.("aria-controls", "og-menu-list");
  button.append(Object.assign(document.createElement("span"), { className: "menu-badge", hidden: true }));
  const list = document.createElement("div");
  list.className = "menu-list";   // (the Options window's look: style.css)
  list.id = "og-menu-list";
  list.hidden = true;
  const words = GROUP_WORDS[lang] || GROUP_WORDS.en;
  const heads = new Map(MENU_GROUPS.map(([g]) => {
    const h = document.createElement("div");
    h.className = `menu-group menu-group-${g}`;
    h.textContent = words[g];
    return [g, h];
  }));
  const away = document.createElement("div");
  away.className = "dock-away";
  away.hidden = true;
  const isOpen = () => !list.hidden;
  const open = (on) => {
    list.hidden = !on;
    button.setAttribute?.("aria-expanded", String(!!on));
    button.classList?.toggle("on", !!on);
    // the page's floating lines (the walk hint, the closing warning) step aside while the sheet is open (style.css)
    globalThis.document?.documentElement?.classList?.toggle?.("menu-open", !!on);
  };
  button.onclick = () => open(!isOpen());
  // a button of the list does its own work (its handler runs first), then the list closes
  list.addEventListener?.("click", (ev) => { if (ev.target?.closest?.("button, a")) open(false); });
  if (typeof document.addEventListener === "function") {
    document.addEventListener("pointerdown", (ev) => { if (isOpen() && !dock.contains(ev.target)) open(false); }, true);
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && isOpen()) { open(false); button.focus?.(); ev.preventDefault?.(); } });
  }
  // the menu button's mark: the folded chat's missed lines (a number), else a "+" while there are points to spend
  const mark = () => {
    const on = !!small?.matches;
    const missed = on ? +(list.querySelector(".chat-toggle")?.dataset?.missed || 0) : 0;
    const points = on && !![".stats-button", ".traits-button"].some((c) => list.querySelector(c)?.dataset?.badge);
    setBadge(button, missed ? String(Math.min(missed, 99)) : points ? "+" : "");
    button.classList?.toggle("news", !!(missed || points));
  };

  const home = new Map();   // button -> {parent, next}: where it was made, to put it back
  const gather = (c, into) => {
    const b = c === "menu-button" ? button : root.querySelector(`.${c}`);
    if (!b) return;
    if (b !== button && b.parentElement !== dock && b.parentElement !== list && b.parentElement !== away && !home.has(b)) home.set(b, { parent: b.parentElement, next: b.nextElementSibling });
    into.append(b);   // (appended in order: a button made later joins in its place)
  };
  let place = () => {
    const on = !!small?.matches;
    dock.hidden = !on;
    if (on) {
      for (const c of SIDE) gather(c, dock);
      for (const c of Object.keys(BESIDE)) gather(c, dock);
      dock.append(list);
      for (const [g, items] of MENU_GROUPS) { list.append(heads.get(g)); for (const c of items) gather(c, list); }
      dock.append(away);
      for (const c of PUT_AWAY) gather(c, away);
    } else {
      open(false);
      for (const h of heads.values()) h.remove?.();
      for (const [b, h] of [...home].reverse()) {
        if (b.parentElement !== dock && b.parentElement !== list && b.parentElement !== away) continue;
        if (h.next && h.next.parentElement === h.parent) h.parent.insertBefore(b, h.next); else h.parent.append(b);
      }
    }
    mark();
  };
  // The column's width is its widest button's (measured, so a longer language never overruns the chat or the windows):
  // `--side-r`, the room the chat and every window leave on the right, is the distance from the column's left edge to the
  // screen's right edge plus a small gap. The open list lies over the world and the chat; it does not move them.
  const GAP = 6;
  const size = () => {
    const style = document.documentElement?.style;
    if (!style || typeof dock.getBoundingClientRect !== "function") return;   // (a test's bare DOM)
    if (!small?.matches || dock.hidden) { style.removeProperty("--side-r"); return; }
    const r = dock.getBoundingClientRect();
    if (r.width > 0) style.setProperty("--side-r", `${Math.ceil(document.documentElement.clientWidth - r.left + GAP)}px`);
    for (const [c, by] of Object.entries(BESIDE)) {   // (level with its neighbour in the column)
      const b = dock.querySelector(`:scope > .${c}`), n = dock.querySelector(`:scope > .${by}`);
      if (b) b.style.top = n && !n.hidden ? `${n.offsetTop}px` : "0px";
    }
  };
  const place0 = place;
  place = () => { place0(); size(); };
  small?.addEventListener?.("change", place);
  if (typeof ResizeObserver === "function") new ResizeObserver(size).observe(dock);
  if (typeof addEventListener === "function") addEventListener("resize", size);
  document.fonts?.ready?.then?.(size);
  if (typeof MutationObserver === "function") {
    // (the windows are made as the page's pieces load, some after this: a button that shows up joins the column or the list)
    const all = [...SIDE, ...Object.keys(BESIDE), ...MENU_ITEMS, ...PUT_AWAY].filter((c) => c !== "menu-button");
    const watch = new MutationObserver(() => {
      if (small?.matches && all.some((c) => { const b = root.querySelector(`.${c}`); return b && b.parentElement !== dock && b.parentElement !== list && b.parentElement !== away; })) place();
    });
    watch.observe(root, { childList: true });
    const bar = root.querySelector(".toolbar");
    if (bar) watch.observe(bar, { childList: true });
    // (the folded chat's count and the points to spend: the menu button's mark follows them)
    new MutationObserver(mark).observe(list, { subtree: true, attributes: true, attributeFilter: ["data-missed", "data-badge"] });
  }
  place();
  return { dock, button, list, place, open, isOpen, mark };
}
