// The desktop's level cut and see-through, as its own shaders draw them, for the full look's materials. Pure: the numbers
// and the GLSL text (scene.js puts them into each material); no three.js here (the tests).
//
// The desktop keeps two numbers for the world: the hidden level H (eased toward its target every frame) and the block
// level B. With a map cube over the character (a roof, an upper floor, a cave ceiling) H's target is
// the standing y + 17 rounded (halves to even) and B is H + 1; under the open sky both are 32 (nothing hidden, nothing seen through).
// Each material carries its own numbers (the assets site's shading table, generated from the client's materials):
// - drawn while round(y + C + hiddenOffset) < H; on the last level the drawing fades with H (min(H - level, 1));
// - where round(y + Bk - blockOffset) >= B (the materials that have it), drawn only outside an ellipse round the
//   screen's centre: a * d + b against a 4x4 threshold taken at the texture's own texel (d: the distance from the
//   centre in screen heights, x scaled by the screen's aspect x 0.75);
// so the level just under the hidden ones shows a checkerboard hole around the character, and only on the objects whose
// material asks for it.
import { COVERS } from "../world/covers.data.js";

export const OPEN = 32;   // H and B under the open sky
export const EASE = 10;   // H moves toward its target by min(1, dt x EASE) a frame

// the desktop's rounding: halves to even
export function roundToInt(v) {
  const f = Math.floor(v), d = v - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

// the targets for a character standing at y (the server's height: the floor + 0.8), a cube over it or not; under the
// open sky the see-through from y + 3 up while something stands between the camera and the character (view/seethrough.js).
// markHidden: the hidden level a roof marker over the character gives (roofCut; null: none there, the cube's own rule).
// The block level is one over the hidden one, but never more than 6 over the character's y + 16: past that it is
// y + 19 rounded, less 0.1 (a very high hall).
export function levelsFor(standY, covered, between = false, markHidden = null) {
  if (!Number.isFinite(standY)) return { hidden: OPEN, block: OPEN };
  if (!covered) return { hidden: OPEN, block: between ? roundToInt(standY + 19) - 0.1 : OPEN };
  const hidden = markHidden ?? roundToInt(standY + 17);
  let block = hidden + 1;
  if (block - (standY + 16) > 6) block = roundToInt(standY + 19) - 0.1;
  return { hidden, block };
}

// The desktop's roof markers (the render file's "cut": {rule: {up, add: [a0, a1], pass}, runs: [[x, y, z, length, kind]]}
// along x) -> a map "x,z" -> the column's [[y, kind]], lowest first
export const CUT_RULE = { up: 16, add: [16, 15], pass: 1.5 };
export function cutColumns(cut) {
  const out = new Map();
  for (const [x0, y, z, n, kind] of (cut && cut.runs) || []) {
    for (let x = x0; x < x0 + n; x++) {
      const k = `${x},${z}`, col = out.get(k);
      if (col) col.push([y, kind]); else out.set(k, [[y, kind]]);
    }
  }
  for (const col of out.values()) col.sort((p, q) => p[0] - q[0]);
  return out;
}
// The level the desktop hides from, by the first roof marker straight over the character (its own cell up to `up` cells
// over it, nearer than any map cube): kind 0 hides from the marker's y + add[0] (rounded down), kind 1 from its y + add[1], kind 2 is passed (the
// look goes on from `pass` over it), kind 3 leaves the sky open. -> {hidden} | {open: true} | null (no marker: the map
// cube's own rule, levelsFor). So a high hall, its markers under its ceiling, keeps its tall walls drawn, where the
// character's height + 17 would cut them.
// cubes: the column's map cubes ([{y}], or none known): a cube between the character and the marker is met first, and
// the marker then decides nothing (the cube's own rule).
export function roofCut(pos, columns, rule = CUT_RULE, cubes = null) {
  const col = columns && columns.get(`${roundToInt(pos.x)},${roundToInt(pos.z)}`);
  if (!col || !Number.isFinite(pos.y)) return null;
  let y = pos.y;
  for (let pass = 0; pass < 8; pass++) {
    const lo = roundToInt(y), m = col.find(([h]) => h >= lo && h <= lo + rule.up);
    if (!m) return null;
    if (cubes && cubes.some((c) => c.y > pos.y + 0.5 && c.y < m[0])) return null;
    if (m[1] === 2) { y = m[0] + rule.pass; continue; }
    if (m[1] === 3) return { open: true };
    return { hidden: Math.floor(m[0] + rule.add[m[1]]) };
  }
  return null;
}

// Which creatures the desktop draws (the body, its name, its bars, its light): one whose height + ACTOR_UP reaches the
// hidden level (taken whole) is not drawn, so under a roof cut the creatures of the floors cut away go with their floor
// (ours at y, the level y + 17 rounded: a creature from 1 over our height up is hidden; under the open sky, 32, none
// is). A monster or a player more than ACTOR_FAR levels over or under us is not drawn either (an NPC has no such
// limit). y: the creature's height as the server gives it; myY: ours; hidden: the hidden level's target (levelsFor).
export const ACTOR_UP = 16, ACTOR_FAR = 14;
export function actorDrawn(y, myY, hidden, npc = false) {
  if (!Number.isFinite(y)) return true;
  if (Number.isFinite(hidden) && Math.trunc(hidden) <= y + ACTOR_UP) return false;
  if (!npc && Number.isFinite(myY) && Math.abs(y - myY) > ACTOR_FAR) return false;
  return true;
}

export function easeHidden(cur, target, dt) {
  if (!Number.isFinite(cur)) return target;
  const k = Math.min(1, Math.max(0, dt * EASE));
  const v = cur + (target - cur) * k;
  return Math.abs(v - target) < 1e-3 ? target : v;
}

// each kind's constants: [cut add, block add, ellipse a, ellipse b, threshold also outside the block 1/0, the ellipse
// everywhere 1/0 (no block test: the vegetation's and the dithered standard material's hole round the screen's centre, always on)]
export const KINDS = {
  std: [14.49, 16.49, 4.0, -0.6, 1], fade: [14.49, 16.49, 4.0, -0.6, 1],
  grass: [14.599, 16.499, 5.0, -0.5, 0], veg: [14.499, 0, 3.5, -0.5, 1, 1], dither: [14.499, 0, 3.5, -0.25, 1, 1],
  tint: [-1000, 0, 0, 0, 0, 0],   // (the vegetation's Tint shader: no cut, no hole)
};
const PLAIN = [14.49, 0, 0, 0, 0];   // a kind with no see-through (water, terrain, others): the cut only

// one texture's numbers from the table ([kind, hiddenOffset, blockOffset, dither, alphaClip]); a texture the table does
// not name gets the desktop's default material (offsets 0, the see-through on). row: a row of its own instead (the
// hiders file's, from the part's own material). The table's kinds come first (an older table's "veg" has no hole).
// -> {kind, a: [cut add, block add, ea, eb], b: [hiddenOffset, blockOffset, ellipse 0 / 1 in the block / 2 everywhere,
// threshold outside], clip}
export function shadingOf(doc, tex, row = null) {
  row = row || (doc && tex && doc.textures && doc.textures[tex]) || ["std", 0, 0, 1, 0.001];
  const kinds = (doc && doc.rule && doc.rule.kinds) || KINDS;
  const k = kinds[row[0]] || KINDS[row[0]] || PLAIN;
  const ell = k[5] && k[2] ? 2 : row[3] && k[2] ? 1 : 0;
  return { kind: row[0], a: [k[0], k[1], k[2], k[3]], b: [row[1] || 0, row[2] || 0, ell, k[4] ? 1 : 0], clip: row[4] || 0 };
}

// the texture's name as the full look's chunks give it ("tex/<sha16>.<ext>" -> "<sha16>")
export function texName(uri) {
  if (!uri) return null;
  const base = String(uri).split("/").pop();
  return base.split(".")[0] || null;
}

// the same tests in JS (the tests check the GLSL's rule through these): is a pixel at world height y drawn?
// sh: shadingOf's; H, B: the globals; d: its distance from the screen's centre (screen heights, x already scaled);
// th: its threshold (0..1)
export function drawn(sh, y, H, B, d, th) {
  const lvl = roundToInt(y + sh.a[0] + sh.b[0]);
  const t = H >= lvl ? Math.min(Math.abs(lvl - H), 1) : 0;
  let a = 1, blk = false;
  if (sh.b[2]) { blk = sh.b[2] > 1.5 ? B !== Infinity : roundToInt(y + sh.a[1] - sh.b[1]) >= B; if (blk) a = sh.a[2] * d + sh.a[3]; }
  const cut = sh.b[3] || blk ? th : 0;
  return a * t - cut >= sh.clip;
}

// A press takes a mesh at a point of the screen only where its material draws it there (the level cut, the see-through
// round the character: the same test, the dither's threshold at its middle), and never a grass card (a card is no solid
// piece: the desktop's press takes the cubes and solid pieces it draws). sh: the material's numbers (none: drawn); y: the
// hit's height; H, B: the globals (B: Infinity while the see-through is off); d: pressDistance's.
export const PRESS_TH = 0.5;
export function pressDrawn(sh, y, H, B, d) {
  if (!sh) return true;
  if (sh.kind === "grass") return false;
  return drawn(sh, y, H, B, d, PRESS_TH);
}
// a screen point's distance from the screen's centre as the see-through measures it (screen heights, x scaled by the
// aspect x 0.75); nx, ny: the point from -1 to 1 across the screen; aspect: its width over its height
export const pressDistance = (nx, ny, aspect) => Math.hypot((nx / 2) * aspect * 0.75, ny / 2);

export const BAYER = [[1, 13, 4, 16], [9, 5, 12, 8], [3, 15, 2, 14], [11, 7, 10, 6]];

// the GLSL: the declarations (before main) and the test (after the texture is read)
export const GLSL_HEAD = `
uniform float uLvHidden; uniform float uLvBlock; uniform vec2 uLvRes; uniform float uLvOn;
uniform vec4 uLvA; uniform vec4 uLvB; uniform float uLvClip; uniform vec2 uLvTex;
varying vec3 vLvWorld;
float lvRound(float v) { float f = floor(v); float d = v - f; return d > 0.5 ? f + 1.0 : (d < 0.5 ? f : (mod(f, 2.0) == 0.0 ? f : f + 1.0)); }
float lvBayer(vec2 p) {
  int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
  vec4 r = y == 0 ? vec4(1.0, 13.0, 4.0, 16.0) : y == 1 ? vec4(9.0, 5.0, 12.0, 8.0) : y == 2 ? vec4(3.0, 15.0, 2.0, 14.0) : vec4(11.0, 7.0, 10.0, 6.0);
  return (x == 0 ? r.x : x == 1 ? r.y : x == 2 ? r.z : r.w) / 17.0;
}`;
// uv: the GLSL expression of the texture coordinate (null: none, the threshold by the screen's pixel)
export function glslTest(uv) {
  const texel = uv ? `floor(vec2(${uv}.x, 1.0 - ${uv}.y) * uLvTex)` : "floor(gl_FragCoord.xy)";
  return `
  {
    float lvY = vLvWorld.y;
    float lvl = lvRound(lvY + uLvA.x + uLvB.x);
    float lvT = uLvHidden >= lvl ? min(abs(lvl - uLvHidden), 1.0) : 0.0;
    float lvA = 1.0; float lvBlk = 0.0;
    if (uLvB.z > 0.5 && uLvOn > 0.5 && (uLvB.z > 1.5 || lvRound(lvY + uLvA.y - uLvB.y) >= uLvBlock)) {
      lvBlk = 1.0;
      vec2 s = gl_FragCoord.xy / uLvRes - 0.5;
      s.x *= uLvRes.x / uLvRes.y * 0.75;
      lvA = uLvA.z * length(s) + uLvA.w;
    }
    float lvTh = (uLvB.w > 0.5 || lvBlk > 0.5) ? lvBayer(${texel}) : 0.0;
    if (lvA * lvT - lvTh < uLvClip) discard;
  }`;
}

// Is a map cube over a character standing at y in this column (the desktop's test: a cube over the one it stands on)?
// cubes: the column's [{y}] (a cube at y fills y - 1 .. y; a body standing on it is at y + 0.8). The cube stood on is the
// highest one starting at most half a level over the body's height (a body inside a stair cube stands on that cube).
// the cubes of the cell at (x, z) for the roof test: the map grid's, plus the map edits' decor records it lacks (the
// desktop's map holds them as cubes of their cells: world/covers.data.js); -> [{y}] or undefined (not loaded)
export function roofCubes(grid, x, z, covers = COVERS) {
  const cx = Math.round(x), cz = Math.round(z), cubes = grid.cellAt(cx, cz)?.cubes, more = covers[`${cx},${cz}`];
  if (!more) return cubes;
  return [...(cubes || []), ...more.map((y) => ({ y }))];
}

export function coveredAt(cubes, standY) {
  if (!cubes || !cubes.length || !Number.isFinite(standY)) return false;
  let feet = -Infinity;
  for (const c of cubes) if (c.y <= standY + 0.5 && c.y > feet) feet = c.y;
  if (feet === -Infinity) feet = Math.round(standY - 0.8);
  return cubes.some((c) => c.y > feet);
}
