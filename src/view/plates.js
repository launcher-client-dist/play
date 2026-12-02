// How big the name plates and health bars are drawn. The desktop draws them from whole pixels of its own window: a font
// pixel is one window pixel on a small window and two on one at least 1600x900, the same steps the rest of its
// interface takes (measured at 1600x900: 2; at 1280x720, 900x900, 844x390 and 390x844: 1). The page does the same
// in CSS pixels, then draws each of those at a whole number of buffer pixels so the pixel font stays crisp.

// the interface step for a window of w x h CSS pixels: the whole number of times it holds the 800 x 450 base, at least 1
export function plateUnit(w, h) {
  const k = Math.floor(Math.min(w / 800, h / 450));
  return Number.isFinite(k) && k > 1 ? k : 1;
}

// buffer pixels for one font pixel: the step in CSS pixels times the buffer's pixel ratio, rounded to a whole number
export function platePixels(w, h, ratio) {
  const r = ratio > 0 ? ratio : 1;
  return Math.max(1, Math.round(plateUnit(w, h) * r));
}
