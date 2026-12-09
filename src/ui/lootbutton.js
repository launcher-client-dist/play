// A touch screen's loot bags (world/lootpick.js): the Loot button in the side column, next to the target button
// (ui/dock.js), opens the nearest loot bag in reach and highlights it; a second press soon after opens the next one. A tap
// on a bag (app.js) opens it the same way. Opening is the desktop's right click on the bag: a Use of the ground item.
import { bagsInReach, isBag, LootCycle } from "../world/lootpick.js";
import { nineSlice } from "./hud.js";

export const LOOT_BUTTON_WORDS = {
  pt: { loot: "Saquear", none: "Nenhuma bolsa de saque por perto." },
  en: { loot: "Loot", none: "No loot bag nearby." },
  es: { loot: "Saquear", none: "No hay bolsas de botín cerca." },
  zh: { loot: "拾取", none: "附近没有战利品袋。" },
};

export class LootButton {
  // view: the scene (pickItem, highlightBag, isCorpse); use(item): opens a ground item; me(): where the player stands;
  // say(text): a short line on the screen
  constructor(root, { s, view, use, me, say, lang = "pt", touch = true, ui = null }) {
    this.s = s; this.view = view; this.useItem = use; this.me = me; this.say = say;
    this.W = LOOT_BUTTON_WORDS[lang] || LOOT_BUTTON_WORDS.en;
    this.cycle = new LootCycle();
    this.isCorpse = (id) => !!view.isCorpse?.(id);
    if (touch && typeof document !== "undefined") {
      const b = this.button = document.createElement("button");
      b.type = "button";
      b.className = "lootbag-button";
      nineSlice(b, ui || { sprites: {} }, "slot");   // (the target button's own framed square)
      b.textContent = this.W.loot;
      b.setAttribute("aria-label", this.W.loot);
      b.onclick = () => this.press();
      root.append(b);
    }
  }
  bags() { return bagsInReach(this.s.world.items.values(), this.me(), this.isCorpse); }
  // the button: the nearest bag (or the next one), highlighted and opened; none: a short line
  press() {
    const bag = this.cycle.next(this.bags());
    if (!bag) { this.view.highlightBag?.(null); this.say?.(this.W.none); return null; }
    this.open(bag);
    return bag;
  }
  // a tap on the world: the bag under the finger (one drawn under bones or skulls included) -> opened; else false
  tap(x, y) {
    const id = this.view.pickItem(x, y, (i) => isBag(this.s.world.items.get(i), this.isCorpse));
    const it = id != null ? this.s.world.items.get(id) : null;
    if (!isBag(it, this.isCorpse)) return false;
    this.cycle.chose(it.id);
    this.open(it);
    return true;
  }
  open(it) {
    this.view.highlightBag?.(it.id);
    this.useItem({ kind: "ground", pos: it.pos }, { itemId: it.id, itemType: it.itemType });
  }
}
