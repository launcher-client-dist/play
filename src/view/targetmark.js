// How the creature under attack is marked, as on the desktop: a red line around its body's outline, as bright in a dark
// cave as in daylight (no light touches it), hidden where something stands in front of the body (a plant, a wall), and
// nothing on the ground under it. A creature only picked (a left click, a player's menu) keeps the page's white ring on
// the ground, at the height the body is drawn standing. Pure: numbers and shader text, no three.js (the tests).
//
// The line is drawn after the frame: the body once more into the stencil where it shows (nothing coloured), then eight
// more times in red, each a step of the line's width to one side, only where the body itself is not: what is left is
// the line around it. Each copy is pulled a hair toward the eye, so the ground at the feet does not swallow the line.

export const MARK = {
  attack: "#cf402a",   // the desktop's line, read from its frames (207, 64, 42)
  present: "#ffc61a",  // whoever carries the Christmas present, seen by every player: gold
  plea: "#d65cff",     // the Christmas Pleas that are ours while we carry the present, seen by us alone: magenta
  select: "#f2f2f2",   // the picked ring
  px: 1.5,             // the line's reach from the body's edge, in CSS pixels (the desktop's is 2 to 4 screen pixels wide)
  pull: 0.006,         // how far a copy is pulled toward the eye (a share of its distance)
  ringUp: 0.05,        // the picked ring over the floor the body stands on
};

// what is drawn for a target: {ring, outline, color}
export function markOf(mode, has) {
  if (!has) return { ring: false, outline: false, color: null };
  return mode === "select" ? { ring: true, outline: false, color: MARK.select } : { ring: false, outline: true, color: MARK.attack };
}

// The Christmas presents a player lifts and carries in both hands (CarryState's item type): the sleigh's present and the
// two hidden ones staff lay on the ground. Any other carried item (none today) draws no line.
export const PRESENTS = new Set([61702, 61704, 61705]);

// The line a creature gets besides the attack's (null: none), the same line as the attack's in another colour:
//   - "present": it carries a Christmas present (every page that hears CarryState draws it: the carrier's own included);
//   - "plea": it is one of our own Pleas (PleaOwned: only the carrier's page hears it).
// The attack target keeps its red line alone (drawn by markOf), whatever else it is.
export function highlightOf({ carry = 0, plea = false, attacked = false } = {}) {
  if (attacked) return null;
  if (PRESENTS.has(carry | 0)) return "present";
  if (plea) return "plea";
  return null;
}
export const highlightColor = (kind) => (kind ? MARK[kind] || null : null);

// the eight steps of the line (clip-space x, y: a pixel of the drawing buffer is 2 / its size), for a buffer of w x h
// pixels at `ratio` buffer pixels a CSS pixel
export function outlineSteps(w, h, ratio = 1, px = MARK.px) {
  const r = px * ratio, out = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    out.push([(Math.cos(a) * r * 2) / w, (Math.sin(a) * r * 2) / h]);
  }
  return out;
}

// the vertex shader's change for a copy: pulled toward the eye (the same place on the screen), then moved by the step
export const OUTLINE_HEAD = "uniform vec2 uMarkStep;\nuniform float uMarkPull;";
export const OUTLINE_PROJECT = [
  "#include <project_vertex>",
  "mvPosition.xyz *= 1.0 - uMarkPull;",
  "gl_Position = projectionMatrix * mvPosition;",
  "gl_Position.xy += uMarkStep * gl_Position.w;",
].join("\n");
export const outlineVertex = (src) => src.replace("#include <common>", `#include <common>\n${OUTLINE_HEAD}`).replace("#include <project_vertex>", OUTLINE_PROJECT);
