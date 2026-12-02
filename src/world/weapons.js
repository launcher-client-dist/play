// What a player holds and how it stands with it, no DOM: which weapon model goes on which hand, and which clip a
// stance, an attack or a spell plays, from the two hand bytes of the character's outfit (the kind of item in each hand
// slot). The models, the clips and the tables come from the assets site (kind "weapons"); the rules here are the
// game's own.

// the hand bytes (the kind of item held)
export const HAND = { NONE: 0, BOW: 1, STAFF: 2, SWORD: 3, KNIFE: 16, TWO_HAND: 17, AXE: 18, CROSSBOW: 24, MACE: 25, WAND: 26, ORB: 27,
  SHIELD: 28 };
const H = HAND;
// the outfit's flags
export const SITTING = 2;
// held with both arms: it takes the right hand whichever slot holds it
const LARGE = new Set([H.BOW, H.STAFF, H.TWO_HAND, H.AXE, H.CROSSBOW]);

// ---- the models ----------------------------------------------------------------------------------------------------
// doc: the assets' table {byActor: {actor type: {hand byte: weapon}}, weapons: {weapon: {hand, levels, left, right}},
//   forearm: {weapon, scale}}
// -> {left, right}: each null or {weapon, side: "left" | "right" (whose offsets), bone: "left" | "right" | "forearm",
//   scale}. A sitting character holds nothing.
export function heldModels(doc, actorType, left, right, flags = 0) {
  const none = { left: null, right: null };
  const row = doc?.byActor?.[actorType];
  if (!row || (flags & SITTING)) return none;
  const of = (hand) => row[hand] ?? 0;
  let l, r;
  if ((left === H.SHIELD || right === H.SHIELD) && left !== right) {
    // a shield always on the left arm, the other hand's weapon in the right hand
    l = of(H.SHIELD);
    r = of(left === H.SHIELD ? right : left);
  } else if (LARGE.has(left) || LARGE.has(right)) {
    // a large weapon in the right hand; the other hand's in the left, none beside a bow or a crossbow
    const big = LARGE.has(left) ? left : right, other = LARGE.has(left) ? right : left;
    r = of(big);
    l = [left, right].some((h) => h === H.BOW || h === H.CROSSBOW) ? 0 : of(other);
  } else {
    l = of(left);
    r = of(right);
  }
  const out = { left: null, right: null };
  if (l && doc.weapons[l]) out.left = { weapon: l, side: "left", bone: "left", scale: 1 };
  if (r && doc.weapons[r]) {
    // a second shield: the small one on the right forearm
    if (doc.weapons[r].hand === H.SHIELD) {
      const w = doc.forearm?.weapon;
      if (w && doc.weapons[w]) out.right = { weapon: w, side: "right", bone: "forearm", scale: doc.forearm.scale ?? 1 };
    } else out.right = { weapon: r, side: "right", bone: "right", scale: 1 };
  }
  return out;
}

// which of a weapon's models an outfit level shows: the level's own (three models), or its only one
export function levelModel(doc, weapon, level) {
  const lv = doc?.weapons?.[weapon]?.levels || [];
  if (lv.length === 1) return lv[0];
  return lv.includes(level) ? level : null;
}

// ---- the clips -----------------------------------------------------------------------------------------------------
// one of "1".."4": each chance (a percent) drawn on its own, the highest number first
function variant(rnd, two, three = 0, four = 0) {
  if (four && rnd() < four) return "4";
  if (three && rnd() < three) return "3";
  if (two && rnd() < two) return "2";
  return "1";
}

// The state a base name ("Idle", "Run", "Attack", "Spell", "Special") becomes with these hands. rnd(): a whole number
// 0..99 (the attacks draw their variant; a stance never draws).
export function stateName(base, left, right, rnd = () => Math.floor(Math.random() * 100)) {
  const atk = base === "Attack";
  const any = (h) => left === h || right === h;
  if (any(H.STAFF)) return base + "Staff";
  if (any(H.TWO_HAND)) return atk ? "AttackTwoHand" + variant(rnd, 50, 33) : base + "TwoHand";
  if (any(H.AXE)) return atk ? "AttackAxe" + variant(rnd, 50, 33) : base + "TwoHand";
  if (any(H.CROSSBOW)) return atk ? "AttackCrossbow" + variant(rnd, 33) : base + "Crossbow";
  if (any(H.BOW)) return atk ? "AttackBow" + variant(rnd, 33) : base + "Bow";
  const blade = (h) => h === H.MACE || h === H.SWORD;
  if (blade(left) && blade(right)) return atk ? "AttackTwoSword" + variant(rnd, 50, 33, 15) : base + "TwoSword";
  if (left === H.ORB && right === H.ORB) return atk ? "AttackOrb" + variant(rnd, 33) : base;
  // a weapon in the left hand plays the mirrored clips, but not beside a shield (the shield takes the left arm)
  const mirror = any(H.SHIELD) ? "" : "Mirror";
  if (left === H.WAND) return atk ? "AttackWand" + mirror + "1" : base + "Wand" + mirror;
  if (right === H.WAND) return atk ? "AttackWand1" : base + "Wand";
  const bare = (h) => h === H.NONE || h === H.ORB;
  const free = (h) => bare(h) || h === H.SHIELD;
  // the right hand's turn
  let pick = base;
  if (right === H.SWORD || right === H.MACE || right === H.KNIFE) {
    if (!atk) return base + "Sword";
    const word = right === H.SWORD ? "AttackSword" : right === H.MACE ? "AttackMace" : "AttackKnife";
    pick = word + variant(rnd, 33);
    if (rnd() < (right === H.KNIFE ? 35 : bare(left) ? 90 : 65)) return pick;
  } else if (right === H.SHIELD) {
    if (!atk) return free(left) ? base : base + "Sword";
    pick = "AttackShield";
    if (rnd() < (free(left) ? 25 : 15)) return pick;
  }
  // the left hand's turn
  if (left === H.SWORD || left === H.MACE || left === H.KNIFE) {
    if (!atk) return base + "Sword" + mirror;
    const word = left === H.SWORD ? "AttackSword" : left === H.MACE ? "AttackMace" : "AttackKnife";
    const swing = () => word + mirror + variant(rnd, 33);
    if (rnd() < (left === H.KNIFE ? 35 : bare(right) ? 90 : 65)) return swing();
    if (pick === "AttackShield" && rnd() < 70) return swing();
    if (left === H.KNIFE && right === H.KNIFE) return "AttackKnife3";
    if (pick !== base) return pick;
  } else if (left === H.SHIELD) {
    if (!atk) return free(right) ? base : base + "Sword";
    if (rnd() < (free(right) ? 25 : 15)) return "AttackShield";
    if (pick !== base) {
      if (pick !== "AttackShield") return pick;
      if (rnd() < 50) return pick;
    }
  } else if (pick !== base && rnd() > 30) return pick;
  if (!atk) return base;
  // a blow with the bare hands
  if (bare(right) && bare(left)) return "Attack" + variant(rnd, 50, 33, 20);
  if (bare(left)) return "Attack" + variant(rnd, 100, 33);
  return "Attack" + variant(rnd, 0, 33);
}

// the base name a left-arm shield is posed by, from the state played
export function shieldBase(state) {
  for (const b of ["Idle", "Run", "Attack", "Special", "Spell", "Damage", "Dash"]) if (state.startsWith(b)) return b;
  return "Idle";
}
