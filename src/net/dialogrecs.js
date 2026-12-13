// The talking records beyond plain speech: the NPC dialog (30, both ways), our own NpcDef (0x4F10: an NPC's suggestions
// and dialog nodes, sent to a client that builds our NPCs), and the chat tabs (OpenChannel 82, CloseChannel 83,
// OpenChatTab 34: both ways). Layouts as the server's codec writes them.
//  Registered into net/records.js's table; importing this file is what makes the page read them.
import { Reader, Writer } from "./bytes.js";
import { TAG, registerServer, speakRequest } from "./records.js";

export const NPC_STATE = { start: 1, stop: 2, heal: 3, travel: 4, changeClass: 5, sell: 6, buy: 7, setQuest: 8, unsetQuest: 9, hasQuest: 10, hasItems: 11 };
export const CHANNEL = { global: 0, trade: 1, guild: 2 };   // OpenChannel's kinds

// NpcDialogRequest (30): u8 state, u32 npc id, i64 transaction, then what the state carries: none for Start / Stop / Heal /
// Travel; u16 quest for SetQuest / UnsetQuest / HasQuest; for HasItems u8 n, n x (u16 type, u8 rarity (255: any), u16 amount)
// (the server's dialog data)
export const npcDialogRequest = (state, npcId, tx) => [TAG.NPC_DIALOG, new Writer().u8(state).u32(npcId).i64(tx).done()];
export const npcQuestRequest = (state, npcId, tx, quest) => [TAG.NPC_DIALOG, new Writer().u8(state).u32(npcId).i64(tx).u16(quest).done()];
export function npcHasItemsRequest(npcId, tx, items) {
  const w = new Writer().u8(NPC_STATE.hasItems).u32(npcId).i64(tx).u8(items.length);
  for (const it of items) w.u16(it.type).u8(it.rarity ?? 255).u16(it.count);
  return [TAG.NPC_DIALOG, w.done()];
}
// a script node of the server's own NPCs (kind 9 with no program on the page): "<npc id> <node label>" said on the NPC
// requests' speak type, as the desktop says it; the label as the desktop writes it (its first 47 characters, any one past
// ASCII as "?"). The server answers with the NPC's speech.
export const NPC_TOPIC_SPEAK = 202, TOPIC_LABEL_MAX = 47;
export const topicLabel = (label) => String(label ?? "").split("").slice(0, TOPIC_LABEL_MAX).map((c) => (c.charCodeAt(0) < 128 ? c : "?")).join("");
export const npcTopicRequest = (npcId, label) => speakRequest(NPC_TOPIC_SPEAK, `${npcId >>> 0} ${topicLabel(label)}`);
export const openChannelRequest =(kind) => [TAG.OPEN_CHANNEL, new Writer().u8(kind).done()];
export const closeChannelRequest = (kind) => [TAG.CLOSE_CHANNEL, new Writer().u8(kind).done()];
export const openChatTabRequest = (name) => [TAG.OPEN_CHAT_TAB, new Writer().pstr(name).done()];

// the server's NpcDialogReply: u8 state, u8 error, i64 tx, then what the state carries
function npcDialogReply(r) {
  const state = r.u8(), error = r.u8(), tx = Number(r.i64());
  const rec = { type: "NpcDialogReply", state, error, tx };
  if (state === 4) rec.npcId = r.u32();
  else if (state === 5) { rec.npcId = r.u32(); rec.classType = r.u8(); }
  else if (state === 8 || state === 9) rec.questId = r.u16();
  else if (state === 10) { rec.npcId = r.u32(); rec.questId = r.u16(); }
  else if (state === 11) {
    rec.npcId = r.u32();
    rec.items = Array.from({ length: r.u8() }, () => ({ itemType: r.u16(), rarity: r.u8(), amount: r.u16(), has: r.bool() }));
  }
  return rec;
}

// T8 / T16: our own strings, a u8 / u16 byte length then UTF-8
const dec = new TextDecoder("utf-8");
const text8 = (r) => dec.decode(r.take(r.u8()));
const text16 = (r) => dec.decode(r.take(r.u16()));

// NpcDef (0x4F10): u16 actorType, u16 template, f32 talkRange, T8 name, u8 n + n x T8 suggestions, u8 n + n x node, icon
function npcDef(r) {
  const actorType = r.u16(), template = r.u16(), talkRange = r.f32(), name = text8(r);
  const suggestions = Array.from({ length: r.u8() }, () => text8(r));
  const nodes = Array.from({ length: r.u8() }, () => {
    const parent = r.u8(), group = r.u8(), kind = r.u8(), flag = r.u8(), label = text8(r);
    const words = Array.from({ length: r.u8() }, () => text8(r));
    return { parent, group, kind, flag, label, words, text: text16(r) };
  });
  const w = r.u8(), h = r.u8();
  r.take(w * h * 4);   // (the minimap symbol's pixels: not drawn here)
  return { type: "NpcDef", actorType, template, talkRange, name, suggestions, nodes, icon: [w, h] };
}

// CreatureDef (0x4F12, ours): u16 actorType, u16 rowsActor, u16 bodyActor, T8 modelChild, f32 scale, T8 name: one of the
// server's own creatures (the Wild Wolf, the custom bosses), sent to a client that said "creatures 1". The desktop builds it as
// one more actor type: the rows actor's behaviour, sounds and stats on a copy of the body actor's model with its model child
// at that local scale; from then on the creature appears in its own type
function creatureDef(r) {
  const actorType = r.u16(), rows = r.u16(), body = r.u16(), model = text8(r), scale = r.f32();
  return { type: "CreatureDef", actorType, rows, body, model, scale, name: text8(r) };
}

// NpcScript (0x4F14, ours): u16 actorType, T16 json {nodes: {"<node index>": {steps, has_quest, has_items}}, notes, ui,
// direct_travel}: the NPC's scripts (opengea-client docs/NPC-DIALOGS-WEB.md section 8), sent right after its NpcDef. A json
// that does not parse is kept as script null (the talk then plays as with no scripts), never an error
function npcScript(r) {
  const actorType = r.u16(), text = text16(r);
  let script = null;
  try { const j = JSON.parse(text); if (j && typeof j === "object" && j.nodes && typeof j.nodes === "object") script = j; } catch { /* null */ }
  return { type: "NpcScript", actorType, script, chars: text.length };
}

// QuestTrack (0x4F15, ours; agreed with Server 2026-11-28): sent to the web player only, in the same burst as the OK (16) answer
// to their own SetQuest / UnsetQuest, never on another answer or an unknown quest: u16 questId, T16 json {op: "set"|"unset",
// chunk: [x, z], pos: [x, y, z], symbol, tracked: 0|1, new_track: bool (the desktop's new-track rule: the current step of its
// quest chain), new_track_text (its message in the session's language, only with new_track), title (the session's language
// for a set, English for an unset), reward (NPCReward's {1}, built by the server as the desktop does, or null), giver (the
// NPC's English name: NPCReward's {0})}. What the desktop shows then from its own
// quest table (encrypted there: the page never holds the table, only this one quest)
function questTrack(r) {
  const quest = r.u16(), text = text16(r);
  let j = null;
  try { j = JSON.parse(text); } catch { j = null; }
  if (!j || typeof j !== "object") return { type: "QuestTrack", quest, op: null };
  return { type: "QuestTrack", quest, op: j.op === "set" || j.op === "unset" ? j.op : null, chunk: j.chunk, pos: j.pos, symbol: j.symbol,
    tracked: !!j.tracked, newTrack: j.new_track === true, newTrackText: typeof j.new_track_text === "string" ? j.new_track_text : "", title: typeof j.title === "string" ? j.title : "",
    reward: typeof j.reward === "string" ? j.reward : null, giver: typeof j.giver === "string" ? j.giver : "",
    desc: typeof j.desc === "string" ? j.desc : "" };
}

const channelOf = (type) => (r) => ({ type, kind: r.u8() });
const tabOf = (r) => ({ type: "OpenChatTab", name: r.pstr() });

registerServer(TAG.NPC_DIALOG, npcDialogReply);
registerServer(TAG.NPC_DEF, npcDef);
registerServer(TAG.CREATURE_DEF, creatureDef);
registerServer(TAG.NPC_SCRIPT, npcScript);
registerServer(TAG.QUEST_TRACK, questTrack);
registerServer(TAG.OPEN_CHANNEL, channelOf("OpenChannel"));
registerServer(TAG.CLOSE_CHANNEL, channelOf("CloseChannel"));
registerServer(TAG.OPEN_CHAT_TAB, tabOf);
