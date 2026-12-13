// The hints the desktop shows by the mouse over a prop it can use, no DOM: which line each kind of prop gets, in the
// game's own words (en / pt / es) and colour. As the desktop decides it, by what the prop is:
//   a forge's anvil               "[forge two equal items with ingots]"
//   a fire, a stove, a chimney    "[right-click to cook ingredient in hand]"
//   a well, a cauldron            "[right-click to fill container in hand with water]"
//   a ladder, a portal, a lever, a vortex, a tree hollow, a door    "[right-click to interact]"
//   a temple's portal             "[right-click to set new spawn point]"
//   a rope post / a burrow / a manhole    "[right-click to interact, needs rope / shovel / crowbar]"
//   a depot                       "A depot." / "Store your items safely here." / "[right-click to open]"
//   a chest, a barrel, any other container    "[right-click to open]"
// and a one-way prop adds a last line "[one-way]". (A sign and a tombstone: world/signs.js.) The hint shows from any
// distance; it says nothing of whether the click will work.
import { FLAG, WELL_TYPE } from "./links.js";

export const HINT_RGB = "#DAE0EA";
export const FIRE_TYPE = 256, CAULDRON_TYPE = 79;   // the crafting props' item types (a well: links.js WELL_TYPE)
export const WORDS = {
  en: { interact: "[right-click to interact]", rope: "[right-click to interact, needs rope]", shovel: "[right-click to interact, needs shovel]",
    crowbar: "[right-click to interact, needs crowbar]", setSpawn: "[right-click to set new spawn point]", open: "[right-click to open]",
    depot: "A depot.\nStore your items safely here.\n[right-click to open]", cook: "[right-click to cook ingredient in hand]",
    fill: "[right-click to fill container in hand with water]", forge: "[forge two equal items with ingots]", oneWay: "[one-way]" },
  pt: { interact: "[clique direito para interagir]", rope: "[clique direito para interagir, precisa de corda]", shovel: "[clique direito para interagir, precisa de pá]",
    crowbar: "[clique direito para interagir, precisa de pé de cabra]", setSpawn: "[clique direito para definir novo ponto de ressurgimento]", open: "[clique direito para abrir]",
    depot: "Um depósito.\nGuarde seus itens com segurança aqui.\n[clique direito para abrir]", cook: "[clique direito para cozinhar ingrediente na mão]",
    fill: "[clique direito para encher recipiente na mão com água]", forge: "[forje dois itens iguais com lingotes]", oneWay: "[mão única]" },
  es: { interact: "[clic derecho para interactuar]", rope: "[clic derecho para interactuar, necesita cuerda]", shovel: "[clic derecho para interactuar, necesita pala]",
    crowbar: "[clic derecho para interactuar, necesita palanca]", setSpawn: "[clic derecho para fijar un nuevo punto de reaparición]", open: "[clic derecho para abrir]",
    depot: "Un depósito.\nGuarda tus objetos de forma segura aquí.\n[clic derecho para abrir]", cook: "[clic derecho para cocinar el ingrediente en mano]",
    fill: "[clic derecho para llenar de agua el contenedor en mano]", forge: "[forja dos objetos iguales con lingotes]", oneWay: "[un solo sentido]" },
  zh: { interact: "[右键点击互动]", rope: "[右键点击互动，需要绳子]", shovel: "[右键点击互动，需要铲子]",
    crowbar: "[右键点击互动，需要撬棍]", setSpawn: "[右键点击设置新的出生点]", open: "[右键点击打开]",
    depot: "一个仓库。\n在这里安全存放你的物品。\n[右键点击打开]", cook: "[右键点击，烹饪手中的食材]",
    fill: "[右键点击，给手中的容器装水]", forge: "[用锭锻造两件相同的物品]", oneWay: "[单向]" },
};

// the hint's lines: [{parts: [{text, color}]}] (ui/tooltip.js draws them); key: WORDS's; oneWay: the last line
export function hintLines(key, lang = "en", oneWay = false) {
  const W = WORDS[lang] || WORDS.en, text = W[key];
  if (!text) return [];
  const rows = text.split("\n");
  if (oneWay) rows.push(W.oneWay);
  return rows.map((t) => ({ parts: [{ text: t, color: HINT_RGB }] }));
}
// a world link's hint (world/links.js's link: its item type and flags): a tagged well fills, a rope post, a burrow and a
// manhole name their tool, a temple's portal sets the spawn point, anything else is used; -> {key, oneWay}
export function linkHint(l) {
  const f = l.flags | 0;
  const key = f & FLAG.temple ? "setSpawn" : l.type === WELL_TYPE ? "fill" : f & FLAG.rope ? "rope" : f & FLAG.shovel ? "shovel" : f & FLAG.crowbar ? "crowbar" : "interact";
  return { key, oneWay: !!(f & FLAG.oneWay) };
}
// a crafting prop's hint by its item type (a fire cooks, a well or a cauldron fills), or null
export const craftHint = (type) => (type === FIRE_TYPE ? "cook" : type === WELL_TYPE || type === CAULDRON_TYPE ? "fill" : null);
