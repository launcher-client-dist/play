// A creature's small picture, as the desktop draws it in the Battle List rows, the death rows and the boss bar: the
// actor's own sprite from the assets' atlas (icons.json "portraits", by actor type); a player's is the class's symbol for
// its outfit level and sex ("players", "playerOffset"). An assets site without them (an older ui): null, and each
// place keeps its look without a picture.

// a death's killer by the name the server writes -> its actor type (the desktop's three names it settles itself first)
const KILLER_TYPE = { "Amphitere": 29, "Eye Of Pestilence": 5, "Pestilence Knight": 47 };

export function portraitRect(icons, c) {
  if (!icons || !c) return null;
  if (c.kind === "player") {
    const off = icons.playerOffset?.[String(c.actorType)];
    const list = icons.players?.[c.female ? "female" : "male"];
    return off == null || !list ? null : list[(c.variant ?? 0) + off] || null;
  }
  return icons.portraits?.[String(c.actorType)] || null;
}
export const killerType = (icons, name) => KILLER_TYPE[name] ?? icons?.portraitNames?.[name] ?? null;

// the element (or null): ui is loadUi()'s
export function portraitEl(ui, c) {
  const r = portraitRect(ui?.icons, c);
  return r ? ui.iconAt("portraits", r) : null;
}
// a death row's picture: the killer's (a creature the client names) or the player-killer's skull; no deaths: its own symbol
export function deathSymbolEl(ui, killer, none = false) {
  if (!ui?.icons) return null;
  if (none) return ui.icon("buttons", "deathNone");
  const t = killerType(ui.icons, killer);
  const r = t != null ? ui.icons.portraits?.[String(t)] : null;
  return r ? ui.iconAt("portraits", r) : ui.icon("buttons", "deathPvp");
}
