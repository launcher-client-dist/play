// A chest's lid, apart from the chunk's merged mesh: which lids a chunk has, where each stands, and how it swings when the
// server says the chest opened. Pure (no three.js): view/scene.js draws what this decides.
//
// The assets site's lids file (latest.json "lids"): {format, prefabs: {guid: {glb, pivot, axis, deg, open, close, slide}},
// instances: [[prefab index, x, y, z, rx, ry, rz], ...] (the prefab list's order)}. A chunk file made with the lids has each
// lid shut as its own material named "lid": the page drops those parts and draws the lids of this file in their place; an
// older chunk file (no such part) keeps its lids as they are, shut, and nothing is drawn twice.
//
// The desktop's lid: an opening effect swings it from shut to open in 0.2 s, holds it open to half a second after the
// effect, then swings it back in 0.2 s and plays the prop's close sound as it lands.

export const OPEN_S = 0.2;     // shut -> open
export const HOLD_S = 0.5;     // from the effect to the start of the close
export const CLOSE_S = 0.2;    // open -> shut
export const OPEN_EFFECT = 102;
export const TOTAL_S = HOLD_S + CLOSE_S;

// the chunk (a, b) holds x in [16a - 8, 16a + 8) (the chunk files' own rule)
export function chunkKey(x, z) {
  return `${Math.floor((Math.round(x) + 8) / 16)}_${Math.floor((Math.round(z) + 8) / 16)}`;
}

// the lids file's instances by chunk: Map("a_b" -> [row index, ...])
export function byChunk(doc) {
  const out = new Map();
  (doc?.instances || []).forEach((r, i) => {
    const k = chunkKey(r[1], r[3]);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(i);
  });
  return out;
}

export const STAY_SOUND = 639;   // the sound a lid that stays open plays at the end of its wait (the desktop's)
export const QUEST_TAG_MAX = 2000;   // a chest's tag below this names its quest

// whether the chest at `pos` stays open: the chest the player pressed last carries a quest tag the player did not hold when
// pressing it (its first open: the lid stays, its contents are taken, one sound), else it swings shut again
// last: {x, y, z, tag, held} as the page's chest press records it
export function stayOpen(last, pos) {
  if (!last || !pos || !last.tag || last.tag >= QUEST_TAG_MAX || last.held) return false;
  return Math.abs(last.x - pos.x) <= 0.6 && Math.abs(last.z - pos.z) <= 0.6 && Math.abs(last.y - pos.y) <= 1.5;
}

// A chest's contents (what lies under its lid, the lids file's "contents" model): the desktop draws them until a lid that
// stays open has waited its half second (HOLD_S: the moment it plays STAY_SOUND), then hides them, since they were taken;
// they come back when the chest is shut again. emptied: that wait passed on this chest's last open
export function contentsShown(emptied) {
  return !emptied;
}

// the angle (degrees, 0 = shut) t seconds after an opening effect, and whether the swing is over (the close landed; a lid that
// stays open is over once it is up, left open)
export function lidAngle(deg, t, stay = false) {
  if (t < 0) return { angle: 0, done: false };
  if (stay && t >= OPEN_S) return { angle: deg, done: true };
  if (t < OPEN_S) return { angle: deg * (t / OPEN_S), done: false };
  if (t < HOLD_S) return { angle: deg, done: false };
  if (t < TOTAL_S) return { angle: deg * (1 - (t - HOLD_S) / CLOSE_S), done: false };
  return { angle: 0, done: true };
}

// Unity's Euler angles (degrees; Z first, then X, then Y: R = Ry Rx Rz) -> 3x3 rows
export function eulerMatrix(rx, ry, rz) {
  const [x, y, z] = [rx, ry, rz].map((v) => (v * Math.PI) / 180);
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]], Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  return mul(mul(Ry, Rx), Rz);
}

// the lid's own matrix at `angle` degrees (column-major 4x4 for the prefab's frame): a turn about the axis through the pivot
// (Rodrigues), so a vertex v goes to R (v - pivot) + pivot
export function swingMatrix(pivot, axis, angle) {
  const a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  const n = Math.hypot(...axis) || 1, [x, y, z] = axis.map((v) => v / n);
  const R = [[t * x * x + c, t * x * y - s * z, t * x * z + s * y],
             [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
             [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
  const p = pivot, d = [0, 1, 2].map((i) => p[i] - (R[i][0] * p[0] + R[i][1] * p[1] + R[i][2] * p[2]));
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, d[0], d[1], d[2], 1];
}

// the instance an effect's place (x, y, z: the prop's root, as the server sends it) belongs to: the nearest within a cell
// across and 1.5 up or down; -> the row index, or -1
export function lidAt(doc, rows, pos) {
  if (!doc || !pos) return -1;
  let best = -1, bd = 1.2;
  for (const i of rows ?? doc.instances.keys()) {
    const r = doc.instances[i];
    const dy = Math.abs(r[2] - pos.y), d = Math.hypot(r[1] - pos.x, r[3] - pos.z) + dy * 0.25;
    if (dy <= 1.5 && d < bd) { bd = d; best = i; }
  }
  return best;
}
