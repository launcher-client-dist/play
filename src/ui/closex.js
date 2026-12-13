// The windows' close button, one for all of them: the desktop's own small close square (the "win_close" sprite of the
// assets site's ui atlas, style.css .og-x), its X centred in it; on a touch screen the same square drawn bigger, for a
// finger. Its name (the title, for screen readers too) in the page's language.
const CLOSE = { pt: "Fechar", en: "Close", es: "Cerrar", zh: "关闭" };
const pageLang = () => String(globalThis.document?.documentElement?.lang || "pt").slice(0, 2);

// onclick: what it does; cls: the window's own class for it (its place in the window's head); title: the name shown on
// hover (default: Close in the page's language)
export function closeX(onclick, { cls = "", title = "", lang = pageLang() } = {}) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `og-x og-close${cls ? ` ${cls}` : ""}`;
  const name = title || CLOSE[lang] || CLOSE.en;
  b.title = name;
  b.setAttribute("aria-label", name);
  if (onclick) b.onclick = onclick;
  return b;
}
