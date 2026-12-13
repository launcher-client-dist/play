// The pre-game screens' modern look (login and create account): the game's title art blurred behind, the gold logo, a
// dark card in the middle, the invitation to the desktop game under it, the language switch at the top and the version
// line at the bottom. Only the pieces: ui/login.js builds the forms and keeps what each button does.

// the page's languages, in the switch's order; `param`: what ?lang= carries for each (as the page and the game read it)
export const LANGS = [
  { lang: "pt", param: "pt-BR", label: "PT" },
  { lang: "en", param: "en", label: "EN" },
  { lang: "es", param: "es", label: "ES" },
  { lang: "zh", param: "zh-CN", label: "中文" },
];

// the desktop game's page (the site's download button, its size and requirements)
export const DOWNLOAD_PAGE = "https://opengea.tech/";
export const DESKTOP_OS = "Windows 10/11";

// the switch's links: the same address with ?lang= changed (every other parameter kept); the current one marked
export function langLinks(current, search = "", path = "") {
  return LANGS.map(({ lang, param, label }) => {
    const q = new URLSearchParams(search);
    q.set("lang", param);
    return { lang, label, href: `${path}?${q}`, on: lang === current };
  });
}

// a word of the forms' table without its trailing colon ("Conta:" -> "Conta"): the card puts labels above the fields
export const bare = (s) => String(s ?? "").replace(/\s*:\s*$/, "");

// the icons (24x24 line drawings, the current colour)
export const ICONS = {
  user: { stroke: 2, d: ["M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8", "M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"] },
  lock: { stroke: 2, d: ["M7 10h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z", "M8 10V7a4 4 0 0 1 8 0v3"] },
  mail: { stroke: 2, d: ["M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z", "M3 7l9 6 9-6"] },
  hash: { stroke: 2, d: ["M9 4L7 20", "M17 4l-2 16", "M4 9h16", "M3 15h16"] },
  check: { stroke: 3, d: ["M5 12l5 5 9-10"] },
  play: { fill: true, d: ["M7 4.5v15l13-7.5z"] },
  plus: { stroke: 2.2, d: ["M12 5v14", "M5 12h14"] },
  back: { stroke: 2.2, d: ["M19 12H5", "M11 6l-6 6 6 6"] },
  download: { stroke: 2.2, d: ["M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2", "M7 10l5 5 5-5", "M12 15V4"] },
  trash: { stroke: 2, d: ["M4 7h16", "M10 11v6", "M14 11v6", "M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12", "M9 7V4h6v3"] },
  warn: { stroke: 2, d: ["M12 3l10 18H2z", "M12 10v4", "M12 17.5v.5"] },
  logout: { stroke: 2, d: ["M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4", "M14 12H21", "M17 8l4 4-4 4"] },
  down: { stroke: 2.4, d: ["M6 9l6 6 6-6"] },
  // the page as an app: a phone with an arrow into it, the fullscreen corners, Safari's Share (a box, an arrow up out of
  // it) and its "Add to Home Screen" (a plus in a rounded square)
  // the login queue: an hourglass
  hourglass: { stroke: 2, d: ["M6 3h12", "M6 21h12", "M7 3c0 5 10 5 10 9s-10 4-10 9", "M17 3c0 5-10 5-10 9s10 4 10 9"] },
  install: { stroke: 2, d: ["M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", "M12 7v8", "M9 12l3 3 3-3"] },
  expand: { stroke: 2.2, d: ["M4 9V4h5", "M20 9V4h-5", "M4 15v5h5", "M20 15v5h-5"] },
  share: { stroke: 2, d: ["M12 3v12", "M8 7l4-4 4 4", "M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"] },
  addbox: { stroke: 2, d: ["M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z", "M12 8v8", "M8 12h8"] },
  globe: { stroke: 2, d: ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18", "M3 12h18", "M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9s1.3-6.3 3.8-9z"] },
};

// "{0} de {1}" -> the values in their places
export const fill = (s, ...v) => String(s).replace(/\{(\d)\}/g, (m, i) => (v[i] ?? m));

// the classes' pictures, next to this file's folder: a figure in the class's own outfit, in the character's sex (a
// render of the game's own male or female model, the same way for both) and the game's class icon. A class the page
// does not know: none
export const CLASSES = ["Squire", "Knight", "Mage", "Rogue"];
const pic = (f) => new URL(`../pregame/${f}`, import.meta.url).href;

// The Squire a new character is, in each sex's look: the game's own player models (squire_M_1 / squire_f_1 in their
// actor prefabs), rendered the same way (the wiki's render tool, idle pose, three-quarter view)
export const squireFigure = (female) => pic(female ? "outfit-squire-female.webp" : "outfit-squire.webp");

// The rules card's words when the server's answer lacks one (the service always sends its `ui` block; these are the same
// words, the server's data/server_rules/ui.json, in its two languages)
export const RULES_UI = {
  "pt-BR": { intro: "Leia as regras até o fim para continuar.", updated: "As regras mudaram. Leia e aceite a nova versão para continuar.",
    scroll: "Role até o fim para aceitar", accept: "Li e aceito", quit: "Sair do jogo", sending: "Registrando...",
    failed: "Não foi possível registrar. Tente de novo.", version: "" },
  en: { intro: "Read the rules to the end to continue.", updated: "The rules have changed. Read and accept the new version to continue.",
    scroll: "Scroll to the end to accept", accept: "I have read and accept", quit: "Quit the game", sending: "Saving...",
    failed: "Could not save it. Try again.", version: "" },
};
// "Sair do jogo": the desktop quits the game; a page cannot close its tab, so it leaves to the site
export const QUIT_TO = "https://opengea.tech/";
export function classArt(cls, gender = 0) {
  const k = CLASSES.find((c) => c.toLowerCase() === String(cls ?? "").toLowerCase());
  if (!k) return { name: cls ? String(cls) : "", figure: null, icon: null };
  const low = k.toLowerCase();
  const female = Number(gender) === 1;
  return { name: k, figure: pic(`outfit-${low}${female ? "-female" : ""}.webp`), icon: pic(`class-${low}.png`) };
}

const SVG = "http://www.w3.org/2000/svg";

// an icon as an <svg> element (aria-hidden: the text beside it says what it is)
export function icon(name, cls = "l1-ico") {
  const def = ICONS[name];
  const s = document.createElementNS(SVG, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("class", cls);
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("fill", def.fill ? "currentColor" : "none");
  if (!def.fill) {
    s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", String(def.stroke));
    s.setAttribute("stroke-linecap", "round");
    s.setAttribute("stroke-linejoin", "round");
  }
  for (const d of def.d) {
    const p = document.createElementNS(SVG, "path");
    p.setAttribute("d", d);
    s.append(p);
  }
  return s;
}

// the two renders of the download card, next to this file's folder
export const ART = {
  scene: new URL("../pregame/nordha.webp", import.meta.url).href,
  figure: new URL("../pregame/orc-infantry.webp", import.meta.url).href,
};

// the top bar: where the page runs (the host), the language switch
// `left`: what stands in the host line's place (the character list: the small logo); `langs: false`: no switch (a
// switch reloads the page, and the signed-in list would be lost)
export function topBar(h, W, lang, { left = null, langs = true } = {}) {
  const links = langLinks(lang, globalThis.location?.search || "", globalThis.location?.pathname || "");
  return h("header", { class: "l1-top" },
    left || h("span", { class: "l1-site" }, `${W.playingAt} `, h("b", {}, globalThis.location?.host || "")),
    langs ? h("nav", { class: "l1-lang", "aria-label": W.langLabel },
      links.map((l) => h("a", { href: l.href, hreflang: l.lang, class: l.on ? "on" : null, "aria-current": l.on ? "true" : null }, l.label))) : null);
}

// the desktop game's invitation (a link to the site's download, in a new tab: the page stays)
export function downloadCard(h, W) {
  return h("a", { class: "l1-dl", href: DOWNLOAD_PAGE, target: "_blank", rel: "noopener" },
    h("span", { class: "l1-dl-art", style: `background-image:url("${ART.scene}")` }, h("img", { src: ART.figure, alt: "" })),
    h("span", { class: "l1-dl-mid" },
      h("b", {}, h("span", { class: "l1-dl-t" }, W.dlTitle), h("em", { class: "l1-pill" }, W.dlBest)),
      h("span", { class: "l1-dl-line" }, W.dlLine),
      h("small", {}, DESKTOP_OS)),
    h("span", { class: "l1-btn l1-dl-btn" }, icon("download"), h("span", {}, W.dlButton)));
}

// a field of the card: its label above, the icon and the input in one box
export function field(h, label, ico, attrs) {
  return h("label", { class: "l1-field" }, h("span", { class: "l1-label" }, label),
    h("span", { class: "l1-input" }, icon(ico), h("input", attrs)));
}
