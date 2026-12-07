// The NPCs the desktop shows or hides by the player's own story. The server sends every NPC to everyone; the desktop
// then leaves out the ones whose part of the story this character is not in: Amlon stands in the desert until the
// player is his friend, then in El Chad, then at the caravan, then in Basile, and only one of the four is ever seen.
// A hidden NPC has no body, no name, no bars and takes no click. The rule is read again whenever the quests held
// change (and, for the two bridge trolls, as the player moves).
//
// QUEST_GATES: actor type -> [needs, hides]: shown only while every quest of `needs` is held and none of `hides` is.
export const QUEST_GATES = {
  74: [[], [1050]],        // Elsie the trader, until Love Delivery
  160: [[], [1133]],       // Amlon in the desert, until Friend of Amlon
  161: [[], [1133]],       // Elmo beside him
  162: [[1133], [1160]],   // Amlon in El Chad, until Amlon's Capital Trip
  163: [[1133], [1160]],
  164: [[1160], [1161]],   // Amlon at the caravan, until Amlon's Caravan Trip
  165: [[1160], [1161]],
  166: [[1161], []],       // Amlon in Basile
  167: [[1161], []],
  201: [[], [1204]],       // Ribamar, until Child Found
  245: [[1204], []],
  203: [[1188], [1208]],   // Loke the jester, from Nordha's East Farmer until Champion Defeated
  230: [[1207], [1208]],   // Loke redeemed, from Deceived by Loke until Champion Defeated
  247: [[1208], []],       // Plea Tock defeated
  248: [[1212], [1213]],   // Loke at Morrigan's, from Brean's Worries until Loke's Treachery
  228: [[], [1216]],       // Morrigan the goblin, until Morrigan's Gift
  229: [[1216], []],       // Morrigan the human
  237: [[], [1242]],       // Dylan, until Pirate Escape
  320: [[1242], []],       // Dylan after it
  319: [[], [1241]],       // Johnny captured, until Free Johnny
  251: [[], [1224]],       // A Betrayed Man, until A Ghost Meeting
  252: [[1225], [1021]],   // Gareth at night, from Behind Bars until Gareth's Mercy
  291: [[], [1298]],       // Elanur, until Travel Issues
  327: [[1298], []],       // Elanur in Skalscity
  296: [[], [1264]],       // Yusuf the cat, until Scared Cat
  322: [[1264], [1271]],   // deeper, until Cornered Cat
  323: [[1271], [1272]],   // deeper still, until Terrified Cat
  324: [[1272], []],
  325: [[1291], [1288]],   // Elsie captured, from Address Mishap until Elsie Rescued
  330: [[1288], []],       // Elsie rescued
  328: [[1294], []],       // Felix at the ritual (Felix Choice)
  329: [[1295], []],       // Heinrich at the ritual (Heinrich Choice)
};

// The two bridge trolls: one troll, drawn at the end of the bridge the player is on. Each is shown only while the
// player stands on its side (the player's place in cells: x across, z along the map's north-south).
export const SIDE_GATES = {
  285: (p) => p.z >= -121 && p.x >= 107,
  286: (p) => p.z <= -121 && p.x <= 99,
};

export const gatedByQuest = (actorType) => Object.prototype.hasOwnProperty.call(QUEST_GATES, actorType);
export const gatedBySide = (actorType) => Object.prototype.hasOwnProperty.call(SIDE_GATES, actorType);

// whether an NPC of this actor type is shown to a player holding `quests` (a Set or an array) at `pos` ({x, z}; a
// troll with no place known yet is shown)
export function npcShown(actorType, quests, pos = null) {
  const g = QUEST_GATES[actorType];
  if (g) {
    const has = (q) => (quests instanceof Set ? quests.has(q) : !!quests && quests.includes(q));
    return g[0].every(has) && !g[1].some(has);
  }
  const side = SIDE_GATES[actorType];
  if (side) return !pos || side(pos);
  return true;
}
