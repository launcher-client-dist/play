// The professions' records, byte for byte as the
// server's codec writes them, checked against the bytes it sent the desktop (WEB-TOWN-PROF's relay logs): the action bar
// (ActionStart 0x4F30, ActionEnd 0x4F31), the levels (SkillState 0x4F32), the texts (SkillText 0x4F34), the panel's list
// (SkillList 0x4F35), a profession's page (SkillPage 0x4F36), what the server answers (SkillCaps 0x4F39), its rewards
// (SkillRewards 0x4F3D) and its statistics (SkillStats 0x4F3E). Also the quest log's list (QuestLog 0x4F16, ours, web
// only: sent once per connection after the web mark). The requests are words on speak type 204 (the desktop's own
// channel for them): `hello N`, `book N`, `stats N`. Importing this file is what makes the page read these records.
// Text: `s8` is a u8 byte length, `s16` a u16 byte length, then UTF-8 (the server's put_text8 / put_text16).
import { registerServer, speakRequest } from "./records.js";

export const SKILL_TAG = {
  QUEST_LOG: 0x4f16, ACTION_START: 0x4f30, ACTION_END: 0x4f31, SKILL_STATE: 0x4f32, SKILL_TEXT: 0x4f34, SKILL_LIST: 0x4f35,
  SKILL_PAGE: 0x4f36, SKILL_CAPS: 0x4f39, SKILL_REWARDS: 0x4f3d, SKILL_STATS: 0x4f3e,
};
const T = SKILL_TAG;
// the speak type the desktop says its skills words on, and the hello level the page says: 5, fishing's (the spots, the
// bite's bar, the catch; the fishermen's rods and bait in their shops), which also carries 3's (the panel's Rewards and
// Statistics screens) and 4's (our own spell, Witcher Sense: the page has no picture of it, so its hotbar leaves it out).
// Not the desktop's 8: 6 is Fisher's Eye (its spell asset), 7 the line colours, 8 the Seal window, none of them on the
// page. The desktop's opt-ins (mimics, album, anims, outfits, names) are not said: each brings records the page does not
// draw, where the server otherwise sends the stock ones.
export const SKILLS_CHANNEL = 204, SKILLS_HELLO = 5;
// With the Cooking window (ui/cookwin.js, net/cookrecs.js) the page says 10, exactly as the desktop that draws it: 9 is
// the window, 10 the window with the Stove's Larder bar, 11 with the Stove's pan slot too (CookPan). The level also says 6 to 8: Fisher's Eye (the page knows the
// spell: world/spells.js), the line colours (records the page leaves alone) and the Seal window, which the page lacks:
// so right after it the page says SEALS_OFF (below), and the server keeps the seal lines in the fishing NPCs' talk.
export const COOK_HELLO = 11;
// the page has no Seal window: "seals 0" on the skills' speak type, right after a hello of 8 or more (a per-connection
// opt-out of the Seal window). When the page gets a Seal window, SEAL_WINDOW goes true and the line is no longer said.
export const SEAL_WINDOW = false, SEALS_SPEAK = SKILLS_CHANNEL, SEALS_OFF = "seals 0";
export const sealsOff = () => speakRequest(SEALS_SPEAK, SEALS_OFF);
// the page's hello lines: the hello, then (only when it says 8 or more without a Seal window) the seals opt-out
export const helloLines = (cooking = true) => {
  const n = cooking ? COOK_HELLO : SKILLS_HELLO;
  return [skillsHello(n), ...(n >= 8 && !SEAL_WINDOW ? [sealsOff()] : [])];
};
// SkillText's `what`: 1 a line to show now, 2 an action's bar label, 3 and 4 our spells' (hello 4: the spell window's
// own tab's name, and an own spell's description, its key in the action id), 5 a fishing result's word, 6 fishing's hook
// label
export const TEXT = { line: 1, label: 2, ownTab: 3, ownDesc: 4 };
// a SkillPage's card: none
export const NO_CARD = 255;
// a reward's and a milestone's flag bits
export const FLAG = { reached: 0x01, next: 0x02, soon: 0x04, partly: 0x08 };
// the panel's cell colours (skill_book's TEXT 0, DIM 1, GOOD 2, GOLD 3, BLUE 4, ORANGE 5)
export const COLORS = ["text", "dim", "good", "gold", "blue", "orange"];

const dec = new TextDecoder();
const s8 = (r) => dec.decode(r.take(r.u8()));
const s16 = (r) => dec.decode(r.take(r.u16()));
function icon(r) {
  const kind = r.u8();
  if (kind === 0) return null;
  if (kind === 1) return { sprite: s8(r) };
  if (kind === 2) return { item: r.u16() };
  throw new Error(`skill icon of kind ${kind}`);
}
function row(r) {
  const cells = [];
  for (let n = r.u8(); n > 0; n--) cells.push({ text: s8(r), color: r.u8() });
  return cells;
}
const rows = (r) => { const out = []; for (let n = r.u8(); n > 0; n--) out.push(row(r)); return out; };

// ActionStart: u32 action, u8 kind (1 search), u8 skill, u32 duration ms, u16 target type, f32 x, y, z (in that order)
registerServer(T.ACTION_START, (r) => ({ type: "ActionStart", actionId: r.u32(), kind: r.u8(), skill: r.u8(), durationMs: r.u32(),
  targetType: r.u16(), pos: { x: r.f32(), y: r.f32(), z: r.f32() } }));
// ActionEnd: u32 action, u8 result, u8 reason, u32 xp, u8 n, n x (u16 item type, u16 count)
registerServer(T.ACTION_END, (r) => {
  const actionId = r.u32(), result = r.u8(), reason = r.u8(), xp = r.u32(), finds = [];
  for (let n = r.u8(); n > 0; n--) finds.push({ itemType: r.u16(), count: r.u16() });
  return { type: "ActionEnd", actionId, result, reason, xp, finds };
});
// SkillState: u8 n, n x (u8 skill, u8 level, u32 xp, u32 xp at the level's start, u32 xp at the next, u8 flags: 1 levelled)
registerServer(T.SKILL_STATE, (r) => {
  const skills = [];
  for (let n = r.u8(); n > 0; n--) skills.push({ skill: r.u8(), level: r.u8(), xp: r.u32(), xpLevel: r.u32(), xpNext: r.u32(), flags: r.u8() });
  return { type: "SkillState", skills };
});
registerServer(T.SKILL_TEXT, (r) => ({ type: "SkillText", what: r.u8(), actionId: r.u32(), text: s16(r) }));
// SkillList: u8 version, s8 title, s8 soon, u8 n, n x (u8 skill, u8 state (1 in the game, 0 soon), icon, s8 name)
registerServer(T.SKILL_LIST, (r) => {
  const version = r.u8(), title = s8(r), soon = s8(r), skills = [];
  for (let n = r.u8(); n > 0; n--) skills.push({ skill: r.u8(), active: r.u8() === 1, icon: icon(r), name: s8(r) });
  return { type: "SkillList", version, title, soon, skills };
});
registerServer(T.SKILL_CAPS, (r) => ({ type: "SkillCaps", caps: r.u32() }));
// SkillPage: u8 skill, s8 name, rank, level, xp, pct, left, u16 fill (per mille), s16 desc, s8 card title, u8 card, u8 n
// milestones (u8 level, u8 flags, icon, s8 name, s16 desc), u8 n boxes (s8 title, rows, s8 note title, s16 note)
registerServer(T.SKILL_PAGE, (r) => {
  const skill = r.u8(), [name, rank, level, xp, pct, left] = [s8(r), s8(r), s8(r), s8(r), s8(r), s8(r)];
  const fill = r.u16(), desc = s16(r), cardTitle = s8(r), card = r.u8(), miles = [], blocks = [];
  for (let n = r.u8(); n > 0; n--) miles.push({ level: r.u8(), flags: r.u8(), icon: icon(r), name: s8(r), desc: s16(r) });
  for (let n = r.u8(); n > 0; n--) blocks.push({ title: s8(r), rows: rows(r), noteTitle: s8(r), note: s16(r) });
  return { type: "SkillPage", skill, name, rank, level, xp, pct, left, fill: Math.min(fill, 1000), desc, cardTitle, card, miles, blocks };
});
// SkillRewards: u8 skill, s8 title, stats, back, u8 n groups (u8 level, u8 flags, s8 head, u8 n rows (u8 flags, icon, s8
// category, u32 rgb, s8 name, s16 desc))
registerServer(T.SKILL_REWARDS, (r) => {
  const skill = r.u8(), title = s8(r), stats = s8(r), back = s8(r), groups = [];
  for (let n = r.u8(); n > 0; n--) {
    const g = { level: r.u8(), flags: r.u8(), head: s8(r), rows: [] };
    for (let k = r.u8(); k > 0; k--) g.rows.push({ flags: r.u8(), icon: icon(r), category: s8(r), rgb: r.u32(), name: s8(r), desc: s16(r) });
    groups.push(g);
  }
  return { type: "SkillRewards", skill, title, stats, back, groups };
});
// SkillStats: u8 skill, s8 title, back, u8 n sections (s8 title, u8 column 0|1, rows)
registerServer(T.SKILL_STATS, (r) => {
  const skill = r.u8(), title = s8(r), back = s8(r), sections = [];
  for (let n = r.u8(); n > 0; n--) sections.push({ title: s8(r), column: r.u8(), rows: rows(r) });
  return { type: "SkillStats", skill, title, back, sections };
});
// QuestLog (0x4F16, ours, agreed with Server 2026-11-28; web only, once per connection after the web mark, possibly split
// over a few records in one reply: every one but the last carries "more": true): T16 json {quests: [{id, chunk, pos, symbol,
// tracked, title, desc}], more?} in the session's language: the held quests the desktop would list from its own table (the
// page never holds that table), in the server's order (EnterGame's list order, then the ones taken before the web mark)
registerServer(T.QUEST_LOG, (r) => {
  let j = null;
  try { j = JSON.parse(s16(r)); } catch { j = null; }
  const list = Array.isArray(j?.quests) ? j.quests : [];
  return { type: "QuestLog", more: j?.more === true, quests: list.filter((q) => q && Number.isInteger(q.id)).map((q) => ({ id: q.id,
    title: typeof q.title === "string" ? q.title : "", desc: typeof q.desc === "string" ? q.desc : "",
    chunk: q.chunk, pos: Array.isArray(q.pos) ? q.pos : null, symbol: q.symbol, tracked: !!q.tracked })) };
});

// ---- the player's requests (speak type 204, as the desktop)
export const skillsHello = (n = SKILLS_HELLO) => speakRequest(SKILLS_CHANNEL, `hello ${n}`);
export const skillBook = (skill) => speakRequest(SKILLS_CHANNEL, `book ${skill}`);
export const skillStats = (skill) => speakRequest(SKILLS_CHANNEL, `stats ${skill}`);
