// The window that asks before a chat link opens (ui/links.js has the rules): the whole link as text, its host in bold,
// the host as the browser reads it, Cancelar / Abrir. Nothing opens without Abrir; Escape, a click outside and Cancelar
// close it. While it is up, the game's keys stay out of it (the chat's Enter, the walk keys). Warnings in words for a
// name before "@", a number for a host and letters outside A-Z. At most one link opens every OPEN_GAP ms.
import { findLinks, linkParts } from "./links.js";
import { wordsFor } from "./words.js";

export const WORDS = {
  pt: { title: "Abrir este link?", site: "Site", cancel: "Cancelar", open: "Abrir", hint: "Confira o endereço antes de abrir.",
    userinfo: "Atenção: o que vem antes do @ não é o site.", ip: "Atenção: o site é um número (IP), não um nome.",
    alphabet: "Atenção: o nome do site tem letras de outro alfabeto." },
  en: { title: "Open this link?", site: "Site", cancel: "Cancel", open: "Open", hint: "Check the address before you open it.",
    userinfo: "Warning: what comes before the @ is not the site.", ip: "Warning: the site is a number (IP), not a name.",
    alphabet: "Warning: the site's name has letters from another alphabet." },
  es: { title: "¿Abrir este enlace?", site: "Sitio", cancel: "Cancelar", open: "Abrir", hint: "Revisa la dirección antes de abrirla.",
    userinfo: "Atención: lo que va antes de la @ no es el sitio.", ip: "Atención: el sitio es un número (IP), no un nombre.",
    alphabet: "Atención: el nombre del sitio tiene letras de otro alfabeto." },
  zh: { title: "打开此链接？", site: "网站", cancel: "取消", open: "打开", hint: "打开前请检查网址。",
    userinfo: "注意：@ 前面的部分不是网站。", ip: "注意：该网站是一串数字（IP），不是名称。",
    alphabet: "注意：该网站的名称含有其他字母表的字母。" },
};

// the default opener: a new tab that knows nothing of this page
export const openTab = (url) => window.open(url, "_blank", "noopener,noreferrer");

let current = null;   // the window up now (one at a time)
export const OPEN_GAP = 2000;   // ms between two opens (an Abrir sooner does nothing)
let lastOpen = -Infinity;

// Ask about one link. open(url) is called with the link exactly as shown, only on Abrir. Returns the window's element
// (null when url is not exactly one link by the rules: then nothing shows and nothing opens).
export function confirmLink(url, { lang = "pt", open = openTab, host = document.body, now = () => Date.now() } = {}) {
  const one = findLinks(url);
  const p = one.length === 1 && one[0].url === url ? linkParts(url) : null;   // (the whole text must be one link by the rules)
  if (!p) return null;
  current?.close();
  const W = wordsFor(WORDS, lang);
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
  const veil = el("div", "link-veil");
  const shown = el("p", "link-url", p.before, el("b", "link-host", p.host), p.after);   // (text nodes only: never markup)
  shown.dataset.url = p.url;
  const site = el("p", "link-site", `${W.site}: `, el("b", "", p.real));
  const warns = ["userinfo", "ip", "alphabet"].filter((k) => p.warn[k]).map((k) => { const w = el("p", `link-warn link-warn-${k}`, W[k]); w.setAttribute("role", "alert"); return w; });
  const cancel = el("button", "og-btn og-btn-small link-cancel", W.cancel);
  const yes = el("button", "og-btn og-btn-small og-btn-gold link-open", W.open);
  cancel.type = yes.type = "button";
  const head = el("header", "og-dialog-head og-thick og-outline", W.title);
  head.id = "link-confirm-title";
  const box = el("section", "og-dialog link-confirm", head,
    el("div", "og-well", shown, site, ...warns, el("p", "link-hint", W.hint), el("div", "link-acts", cancel, yes)));
  box.setAttribute("role", "alertdialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", head.id);
  veil.append(box);
  const keys = (ev) => {
    ev.stopPropagation();
    if (ev.key === "Escape") { ev.preventDefault(); close(); }
    else if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); (document.activeElement === yes ? go : close)(); }
    else if (ev.key === "Tab") { ev.preventDefault(); (document.activeElement === yes ? cancel : yes).focus(); }
  };
  const stop = (ev) => ev.stopPropagation();
  const close = () => {
    removeEventListener("keydown", keys, true);
    veil.remove();
    if (current?.veil === veil) current = null;
  };
  const go = () => {
    const t = now();
    if (t - lastOpen < OPEN_GAP) return;   // (one open every OPEN_GAP ms: a fast double Abrir, a script, a flood of links)
    lastOpen = t;
    close(); open(p.url);
  };
  cancel.onclick = (ev) => { ev.stopPropagation(); close(); };
  yes.onclick = (ev) => { ev.stopPropagation(); go(); };
  veil.addEventListener("pointerdown", stop);
  veil.addEventListener("click", (ev) => { ev.stopPropagation(); if (ev.target === veil) close(); });
  addEventListener("keydown", keys, true);   // (a key let go still reaches the game: a walk key held when the window came stops)
  host.append(veil);
  cancel.focus();
  current = { veil, close };
  return veil;
}
