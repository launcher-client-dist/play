// How big the name plates and health bars are drawn. The desktop draws them from whole pixels of its own window: a font
// pixel is one window pixel on a small window and two on one at least 1600x900, the same steps the rest of its
// interface takes (measured at 1600x900: 2; at 1280x720, 900x900, 844x390 and 390x844: 1). The page does the same
// in CSS pixels, then draws each of those at a whole number of buffer pixels so the pixel font stays crisp.

// the interface step for a window of w x h CSS pixels: the whole number of times it holds the 800 x 450 base, at least 1
export function plateUnit(w, h) {
  const k = Math.floor(Math.min(w / 800, h / 450));
  return Number.isFinite(k) && k > 1 ? k : 1;
}

// How a plate stacks over its creature, as the desktop lays it: the bars' bottom is the fixed point, BAR_DROP interface
// pixels under the plate's point over the head; the bars grow upward from it (our own character's second, mana row lifts
// its name by that row, the other bars' bottoms stay level with it, measured on the desktop 0.2.14 at 1600x900 and
// 844x390, every zoom), and the name's centre sits NAME_OVER_BAR interface pixels over the bars' top. A creature with no
// bars keeps its name where a one-bar plate has it (no jump when the bar goes).
export const BAR_DROP = 3, NAME_OVER_BAR = 6, BAR_ROWS = 4;
// u: buffer pixels for one interface pixel; rows: the bars' rows (4, 6 with the mana, 0 none) -> the name's and the
// bars' centres in buffer pixels under the plate's point on the screen (negative: over it)
export function plateStack(u, rows) {
  const r = rows > 0 ? rows : BAR_ROWS;
  const bottom = BAR_DROP * u, barTop = bottom - r * u;
  return { barDy: bottom - (r * u) / 2, nameDy: barTop - NAME_OVER_BAR * u, bottom };
}
// A player body's plate point, in world units over its feet: its head's top plus PLATE_LIFT (with BAR_DROP, the
// desktop's bars' bottom over a player's head at every zoom: a couple of pixels at the farthest, ~25 at the nearest on a
// 1600x900 window), kept within PLATE_MIN..PLATE_MAX.
export const PLATE_LIFT = 0.4, PLATE_MIN = 1.6, PLATE_MAX = 6;
export const plateHeight = (top) => Math.min(PLATE_MAX, Math.max(PLATE_MIN, (Number.isFinite(top) ? top : 0) + PLATE_LIFT));

// buffer pixels for one font pixel: the step in CSS pixels times the buffer's pixel ratio, rounded to a whole number
// (the ratio is the screen's pixel ratio, kept within 1..PLATE_RATIO_MAX, and the result within 1..PLATE_PIXELS_MAX: a
// canvas measured mid-resize, its CSS size tiny while its buffer still has the old one, must not ask for a plate
// thousands of pixels wide, which the browser refuses with "Out of memory")
export const PLATE_RATIO_MAX = 4, PLATE_PIXELS_MAX = 8;
export function platePixels(w, h, ratio) {
  const r = Number.isFinite(ratio) && ratio > 0 ? Math.min(ratio, PLATE_RATIO_MAX) : 1;
  const k = Math.round(plateUnit(w, h) * r);
  return Number.isFinite(k) ? Math.min(PLATE_PIXELS_MAX, Math.max(1, k)) : 1;
}

// The look's line over a head stands on a dark box, as the desktop draws it (measured at 1600x900: the box 14 interface
// pixels tall, 4 wider than the words on each side, its corners cut by one, black at about 80%; its bottom just over the
// name). From the words' own canvas (cw x ch buffer pixels, u a font pixel; pixel: the game's font, whose canvas keeps
// 2 px round the words and starts them one font pixel in): the box's size, where the words' canvas is drawn in it, the
// corners' cut.
export const LOOK_BOX_ALPHA = 0.8, LOOK_RGB = [255, 255, 255], LOOK_OUTLINE = [26, 26, 26];
export function lookBox(cw, ch, u, pixel = true) {
  return pixel ? { w: cw - 4 + 4 * u, h: ch - 4, x: 3 * u - 2, y: -2, cut: u } : { w: cw + 4 * u, h: ch, x: 2 * u, y: 0, cut: u };
}
// Where a speech's picture hangs: its last row's capitals OVER_NAME interface pixels over the name's (ui/bubbles.js).
// h: the picture's height, lastCap: where its last row's capitals start in it (buffer pixels), nameDy: the name's centre
// (plateStack) -> the picture's centre in buffer pixels under the plate's point (negative: over it)
export const SPEECH_OVER_NAME = 3;
// (a name's capitals start 5 interface pixels over its canvas's centre)
export const speechDy = (u, h, lastCap, nameDy) => nameDy - ((5 + SPEECH_OVER_NAME) * u - h / 2 + lastCap);

// The icons beside a plate's bars, as the desktop draws them by a name (measured at 1600x900: the PvP skull 7 x 8
// interface pixels, the first icon one pixel right of the bars, one pixel between icons, their bottoms level with the
// bars' bottom). An icon taller than the room under the name (`drop` > 0) hangs that many interface pixels under the
// bars' bottom instead, so it never reaches the name's row.
// u: buffer pixels an interface pixel; rows: the bars' rows; icons: [{w, h, drop | top}] in interface pixels, in order ->
// each one's centre, in buffer pixels from the plate's point: dx to the right, dy under it (negative: over it)
export const BAR_W = 25, ICON_GAP = 1;
export function plateIcons(u, rows, icons) {
  const bottom = plateStack(u, rows).bottom, barTop = bottom - (rows > 0 ? rows : BAR_ROWS) * u;
  let left = (BAR_W / 2 + ICON_GAP) * u;
  return (icons || []).map((ic) => {
    // (`top`: the icon's top that many interface pixels over the bars' top, whatever the bars' height: the party's shields)
    const dy = ic.top != null ? barTop - ic.top * u + (ic.h * u) / 2 : bottom + (ic.drop || 0) * u - (ic.h * u) / 2;
    const at = { dx: left + (ic.w * u) / 2, dy };
    left += (ic.w + ICON_GAP) * u;
    return at;
  });
}
