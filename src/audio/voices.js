// The voices of the server's own creatures (world/state.js creatureLook), by the type each appears in. Such a creature
// carries no sounds of its own: the desktop gives each the death and hurt sounds of the stock creature it is built on, and
// the table below is that list. death: played when it dies; damage: played when a hit makes it flinch (a Damage animation);
// hurt: played for every hit that leaves it alive, once per HURT_GAP_S for one creature (a second damage part of one hit is
// a second record). A type with no row is silent, as on the desktop. Add a creature by adding its row.
export const HURT_GAP_S = 0.2;
export const VOICES = {
  452: { death: 206, hurt: 205 },                 // Loot Goblin: the Goblin's cry and yelp
  453: { death: 587, damage: 588 },               // the pure Elementals: the Banshee's voice
  454: { death: 587, damage: 588 },
  455: { death: 587, damage: 588 },
  456: { death: 587, damage: 588 },
  457: { death: 284, damage: 283 },               // the golem: the Swamp Troll's voice
  458: { death: 792, damage: 793 },               // Viana the Banisher: the Thug's voice
  500: { death: 577, hurt: 578 },                 // Chicken: a bird's cries (no damage row: a flinch would sound twice)
};
// the sound id a creature of the server's own makes for an animation ("Death", "Damage"), or null
export const voiceSound = (creatureType, anim) => VOICES[creatureType]?.[anim.toLowerCase()] ?? null;
export const hurtSound = (creatureType) => VOICES[creatureType]?.hurt ?? null;
