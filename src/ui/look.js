// The page's look: the game's own pieces from the assets site's ui/ (its sprites, its pixel fonts, the title art) put
// where style.css can use them. Each sprite becomes a CSS variable `--sp-<name>: url(...)` and each 9-slice its
// border numbers (`--sb-<name>: t r b l`); the fonts are loaded as "Opengea Long", "Opengea Small" and "Opengea Thick"
// (TrueType copies of the game's glyphs). The components in style.css (.og-panel, .og-btn, .og-well,
// .og-field, .og-tab, .og-window, .og-bar ...) read only those variables, so any window (the items window too) gets the
// game's look from its class names alone. Without the assets (a site that has none yet) the components fall back to
// plain CSS of the same colours.
import { loadUi } from "./font.js";

export const FONTS = { ApogeaLong: "Opengea Long", Apogea: "Opengea Small", ApogeaThick: "Opengea Thick" };

// ui (loadUi's) -> the CSS variables and the fonts; resolves once the fonts are ready (or failed: the fallback stays)
export async function applyLook(ui, root = document.documentElement) {
  for (const [name, s] of Object.entries(ui.sprites || {})) {
    root.style.setProperty(`--sp-${name}`, `url("${ui.sprite(name)}")`);
    if (s.border_trbl) root.style.setProperty(`--sb-${name}`, s.border_trbl.join(" "));
  }
  root.style.setProperty("--art-title", `url("${new URL("title_bg.png", ui.dir).href}")`);
  root.style.setProperty("--art-logo", `url("${new URL("logo.webp", ui.dir).href}")`);
  root.dataset.look = "game";
  const loads = Object.entries(FONTS).map(async ([file, family]) => {
    try {
      const f = new FontFace(family, `url("${new URL(`${file}.ttf`, ui.dir).href}")`);
      document.fonts.add(await f.load());
    } catch (e) { console.warn(`font ${family}:`, e.message); }
  });
  await Promise.all(loads);
  root.dataset.fonts = "game";
}

// the assets site's base for this config (as the world's view finds it) -> loadUi + applyLook, or null
export async function loadLook(cfg) {
  try {
    const base = new URL(cfg.assetsBase || "https://assets.opengea.tech/", location.href).href;
    const ui = await loadUi(base);
    await applyLook(ui);
    return ui;
  } catch (e) {
    console.warn("look:", e.message);
    return null;
  }
}

// the logo's URL, when the look came (else null: the page writes the name)
export const logoUrl = () => (document.documentElement.dataset.look === "game"
  ? getComputedStyle(document.documentElement).getPropertyValue("--art-logo").trim().replace(/^url\("?|"?\)$/g, "") : null);
