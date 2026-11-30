// A character's outfit colours: the 5 slots the server sends (EntityAppear / EnterGame: hair, skin, main, second,
// detail: the client's SetActorColors slots 0..4) and which one each texel of the outfit's tint mask takes. The model's
// material is the client's CustomStandardTint: a grey texture, a mask whose texel (alpha > 0) says by its rgb code
// (each channel 0 or 1) which colour multiplies in; any other code stays grey. view/scene.js's shader does the same
// per pixel; this is its rule in plain code (and its test).

export const SLOTS = ["hair", "skin", "main", "second", "detail"];
// the mask's code -> slot (the client shader's cb0[8..12], bound in the order of the properties _HairColor ..)
export const CODES = [[[0, 0, 1], 0], [[1, 1, 0], 1], [[1, 0, 0], 2], [[0, 1, 1], 3], [[0, 1, 0], 4]];

// a mask texel (rgba 0..255) -> the slot it takes (0..4), or -1 (stays grey)
export function slotOf(r, g, b, a) {
  if (!(a > 0)) return -1;
  const c = [r > 127 ? 1 : 0, g > 127 ? 1 : 0, b > 127 ? 1 : 0];
  for (const [code, slot] of CODES) if (code[0] === c[0] && code[1] === c[1] && code[2] === c[2]) return slot;
  return -1;
}

// the colours a character wears: the server's 5 when it sent 5 (it sends 0 or exactly 5), else the material's saved ones
export function outfitColors(sent, saved) {
  const base = saved && saved.length === 5 ? saved : SLOTS.map(() => [1, 1, 1]);
  return sent && sent.length === 5 ? sent.map((c) => [c[0], c[1], c[2]]) : base.map((c) => [c[0], c[1], c[2]]);
}

// a grey texel times its slot's colour (0..255 rgb in, out): what the shader draws
export function tintTexel(rgb, maskRgba, colors) {
  const s = slotOf(...maskRgba);
  if (s < 0) return rgb.slice();
  return rgb.map((v, i) => Math.min(255, Math.round(v * colors[s][i])));
}
