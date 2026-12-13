// The icons beside the name plates' bars, drawn as the desktop draws them: the party's shield by every player in a party,
// the leader's shield after it, and the PvP skull by every player who has PvP on. The scene draws them
// (view/scene.js setPlateIcons); this file makes the pictures and tells the scene each frame. (The party's class bonus
// icon is not here: it is in the HUD's row of status icons, ui/hud.js.)
import { iconCut, plateIconList, SKULL_RECT, SHIELD_RECT } from "../world/partybonus.js";

// pixels ({w, h, data}) -> a canvas, each pixel u x u
export function pixelsCanvas(px, u, doc = document) {
  const c = doc.createElement("canvas");
  c.width = px.w * u; c.height = px.h * u;
  const g = c.getContext("2d");
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) {
    const i = (y * px.w + x) * 4;
    if (!px.data[i + 3]) continue;
    g.fillStyle = `rgb(${px.data[i]},${px.data[i + 1]},${px.data[i + 2]})`;
    g.fillRect(x * u, y * u, u, u);
  }
  return c;
}

// each plate icon's kind -> [the atlas's condition key, the part of it drawn]
const SOURCES = { skull: ["whiteSkull", SKULL_RECT], party: ["4", SHIELD_RECT], leader: ["5", SHIELD_RECT] };

export class PlateIcons {
  // view: view/scene.js's; world: () => the session's world
  constructor(view, world) {
    Object.assign(this, { view, world });
    this.px = {};           // kind -> its pixels, once the icons' atlas came
  }
  get skull() { return this.px.skull || null; }

  // the icons' atlas (the assets' ui/icons.png and its index): the skull's and the shields' pictures come from it
  setAtlas(img, index) {
    if (!img) return;
    for (const [kind, [k, rect]] of Object.entries(SOURCES)) {
      const r = index?.conditions?.[k];
      if (!Array.isArray(r) || r[2] !== 11 || r[3] !== 12) continue;
      try {
        const c = document.createElement("canvas");
        c.width = r[2]; c.height = r[3];
        const g = c.getContext("2d");
        g.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
        this.px[kind] = iconCut(g.getImageData(0, 0, r[2], r[3]).data, rect);
      } catch (err) { delete this.px[kind]; }
    }
  }

  // each frame, after the scene has its creatures: every drawn player's icons (list: the frame's entities)
  tick(list) {
    const w = this.world();
    if (!w) return;
    for (const e of list) {
      if (e.kind !== "me" && e.kind !== "player") continue;
      const flags = e.kind === "me" ? w.me?.conditions : w.creatures.get(e.id)?.conditions;
      const icons = plateIconList(flags, { skull: !!this.px.skull, party: !!(this.px.party && this.px.leader) });
      const key = icons.map((i) => i.key).join("|");
      this.view.setPlateIcons?.(e.id, key || null, key ? (u) => icons.map((i) => ({ ...i, canvas: pixelsCanvas(this.px[i.kind], u) })) : null);
    }
  }
}
