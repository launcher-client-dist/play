// Bringing a window into the visible part of a scrolling panel. A bag the server opens lands below the paper doll; where
// the panel is short (a phone held sideways: it ends above the health and mana bars) the bag is then past the panel's
// edge and a touch there hits the world behind it. Pure: the numbers in, the panel's new scrollTop out.
//   view: the panel's visible top and bottom (screen y); box: the window's top and bottom (screen y);
//   scrollTop, scrollMax: the panel's now and its largest.
// The whole window shows when it fits, else its top is put at the view's top. Nothing moves when it is already in view.
export function revealScroll({ viewTop, viewBottom, boxTop, boxBottom, scrollTop, scrollMax }) {
  const room = viewBottom - viewTop;
  const height = boxBottom - boxTop;
  let want = scrollTop;
  if (height > room || boxTop < viewTop) want = scrollTop + (boxTop - viewTop);   // (taller than the view, or above it: its top first)
  else if (boxBottom > viewBottom) want = scrollTop + (boxBottom - viewBottom);   // (fits: just far enough to show its foot)
  return Math.max(0, Math.min(scrollMax, Math.round(want)));
}
