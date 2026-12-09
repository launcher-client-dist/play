// The page in Chinese: the server has no Chinese dialog trees, so a Chinese page asks for the English ones (EnterGame's
// language "en") and shows them through the game's own Chinese tables (src/data/zh.texts.js, loaded only then), as the
// desktop shows its Chinese tables over the same English. `zhRecord(rec, T, world)` rewrites a record's texts in place,
// before the world and its views read it:
//   NpcDef      each node's text (the whole text, else line by line: a script picks a node's lines by their place, so a
//               line the table lacks stays English and every line keeps its place), its keywords (the English kept, the
//               Chinese added: what a Chinese player types reaches the same topic), the suggestion buttons
//   NpcScript   the interface lines its programs show (by their text keys) and the map notes' titles
//   QuestLog / QuestTrack   a quest's title, description and new-track message (by its English title)
//   CreatureSpeak           an NPC's own line, when the table has it for that NPC
// A text the tables lack stays as the server sent it (English). No DOM.

export const NAME_TOKEN = "{name}";

// the table's key of an NPC's line: FNV-1a 32 over the UTF-16 units of "<npc name>\0<English text>", in base 36 (the
// tool that writes src/data/zh.texts.js computes the same)
export function zhKey(name, text) {
  const s = `${name}\u0000${text}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

// an NPC's text in Chinese: the whole text, else each line on its own (a line the table lacks: English)
export function npcText(T, name, text) {
  if (!T?.NPC || typeof text !== "string" || !text.trim()) return text;
  const whole = T.NPC[zhKey(name, text.trim())];
  if (whole) return whole;
  if (!text.includes("\n")) return text;
  return text.split("\n").map((l) => (l.trim() && T.NPC[zhKey(name, l.trim())]) || l).join("\n");
}

// what an NPC says aloud in Chinese: the server has already put the player's name in it ("Greetings, Webtown."), the
// table keeps the line with the name's place ("Greetings, {name}."): found as it is, else with `me` (the player's
// name) back to its place, and the name put in the Chinese
export function spokenText(T, npc, text, me) {
  const z = npcText(T, npc, text);
  if (z !== text || !me || !text.includes(me)) return z;
  const withToken = text.split(me).join(NAME_TOKEN);
  const zt = npcText(T, npc, withToken);
  return zt === withToken ? text : zt.split(NAME_TOKEN).join(me);
}

// a node's words: the English ones, then the Chinese for each (once)
export function npcWords(T, words) {
  const out = [...(words || [])];
  for (const w of words || []) { const z = T?.KEYWORDS?.[w]; if (z && !out.includes(z)) out.push(z); }
  return out;
}

// a quest's row texts by its English title: {title, desc, message}, each null where the table has none
export function questTexts(T, title) {
  const q = T?.QUESTS?.[title];
  return q ? { title: q[0] || null, desc: q[1] || null, message: q[2] || null } : { title: null, desc: null, message: null };
}

const KIND_NPC = "npc";

// rec rewritten in place (and returned); world: for a speaker's name (CreatureSpeak)
export function zhRecord(rec, T, world = null) {
  if (!T || !rec) return rec;
  switch (rec.type) {
    case "NpcDef": {
      const name = rec.name || "";
      rec.suggestions = (rec.suggestions || []).map((s) => T.SUGGESTIONS?.[s] || s);
      // (a node's text may come with the player's name already in it, as a greeting)
      rec.nodes = (rec.nodes || []).map((n) => ({ ...n, text: spokenText(T, name, n.text, world?.me?.name), words: npcWords(T, n.words) }));
      break;
    }
    case "NpcScript": {
      const s = rec.script;
      if (!s || typeof s !== "object") break;
      if (s.ui && typeof s.ui === "object") {
        for (const k of Object.keys(s.ui)) if (T.UI?.[k]) s.ui[k] = T.UI[k];
      }
      if (s.notes && typeof s.notes === "object") {
        for (const n of Object.values(s.notes)) {
          const en = typeof n?.title === "string" ? n.title : n?.title?.en;
          if (en && T.PLACES?.[en]) n.title = T.PLACES[en];
        }
      }
      break;
    }
    case "QuestLog":
      for (const q of rec.quests || []) {
        const z = questTexts(T, q.title);
        if (z.title) q.title = z.title;
        if (z.desc) q.desc = z.desc;
      }
      break;
    case "QuestTrack": {
      const z = questTexts(T, rec.title);
      if (z.message && rec.newTrackText) rec.newTrackText = z.message;
      if (z.desc && rec.desc) rec.desc = z.desc;
      if (z.title) rec.title = z.title;
      break;
    }
    case "CreatureSpeak": {
      const c = rec.speakerId != null ? world?.creatures?.get(rec.speakerId) : null;
      if (c?.kind === KIND_NPC && c.name && typeof rec.text === "string") rec.text = spokenText(T, c.name, rec.text, world?.me?.name);
      break;
    }
    default: break;
  }
  return rec;
}

// the table, once (null: not a Chinese page, or it did not load: the page then shows the server's English)
export async function loadZhTexts(load = () => import("../data/zh.texts.js")) {
  try { return await load(); } catch { return null; }
}
