// The chat: the server's speech (CreatureSpeak, 11) and its system lines (Message, 0) as the game's chat lines, and
// the player's own lines out (SpeakRequest, 11). No DOM here: the page draws the lines (ui/hud.js); the tests read them.

export const SPEAK = { say: 1, whisper: 2, yell: 3, guild: 12, trade: 13, private: 14, global: 15 };
const SHOWN = new Set(Object.values(SPEAK));
// who speaks only in a bubble over their head, never in a chat tab (measured on the desktop client 0.2.8: a rat's "Meep" and
// "Eek", 14 of them, a creature of the world's own kinds, reached its bubble and no tab at all)
export const BUBBLE_ONLY = new Set(["monster", "boss", "summon", "mount"]);
export const MSG_SERVER_WRITTEN = 239;   // a GM's line: its text is its first string argument

// A broadcast (Message 251: [sender, text], two strings): the server's own announcements (a restart's warning, its
// cancel) and a staff member's. The desktop writes it in its own colour marks, "<#BC4A9B>{sender}</color>:\n<#E86A73>
// {text}</color>" (the text alone, in its red, with no sender): the sender in magenta, a white colon, the text on the
// next line in red; in the centre of the screen and in the Event tab. As every central message it stays a tenth of a
// second for each character of that whole string, its marks included.
export const MSG_BROADCAST = 251;
export const BROADCAST_NAME = "#BC4A9B", BROADCAST_TEXT = "#E86A73";
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// -> null (not a broadcast, or no text) | {name, text, words (plain: "Server:\ntext"), parts [{text, color?}], chars}
export function broadcastOf(rec) {
  if (rec?.type !== "Message" || rec.kind !== MSG_BROADCAST) return null;
  const strs = (rec.args || []).map(([, v]) => (v == null ? "" : String(v)));
  const name = strs[0] || "", text = strs[1] ?? "";
  if (!text) return null;
  const parts = name ? [{ text: name, color: BROADCAST_NAME }, { text: ":\n" }, { text, color: BROADCAST_TEXT }] : [{ text, color: BROADCAST_TEXT }];
  const marks = name ? `<${BROADCAST_NAME}></color>:\n<${BROADCAST_TEXT}></color>`.length : `<${BROADCAST_TEXT}></color>`.length;
  return { name, text, words: name ? `${name}:\n${text}` : text, parts, chars: name.length + text.length + marks };
}

// the page's own words for the messages whose text the desktop takes from elsewhere: a quest chest's find (70) prints
// that quest's own line, from a table the page does not hold, so the page says only that the chest gave something
// (what it gave shows in the bag)
export const PAGE_TEXT = {
  // (a Logout refused in a fight: the desktop's own words in its three languages; the assets site's table has no row for it)
  11: { pt: "Você não pode deslogar durante um combate.", en: "You cannot logout during a fight.", es: "No puedes cerrar sesión durante una pelea." },
  // (an empty loot bag, a monster's, opened or auto-looted: the desktop's own words in its languages, shown where and as
  // long as "The chest is empty."; the game's table has no row for it)
  69: { pt: "A bolsa está vazia.", en: "The bag is empty.", es: "La bolsa está vacía.", zh: "袋子是空的。" },
  70: { pt: "Você encontrou algo no baú.", en: "You found something in the chest.", es: "Encontraste algo en el cofre." },
  144: { pt: "A porta está trancada.", en: "The door is locked.", es: "La puerta está cerrada con llave." },   // (a house's door, for who is not its renter or guest)
  // (PvP turned off before the wait is over: the desktop's own words in its languages, with the time left; the assets
  // site's table has no words for it)
  55: { pt: "Você poderá desativar seu PvP em {0} dias, {1} horas e {2} minutos.", en: "You'll be able to turn off your PvP in {0} days {1} hours and {2} minutes.",
    es: "Podrás desactivar tu PvP en {0} días {1} horas y {2} minutos.", zh: "你将在{0}天{1}小时{2}分钟后才能关闭PvP。" },
};

// PvP turned off before the server's wait is over (Message 55): one argument, the time left, as a time span in
// ticks of 100 ns (typecode 14) or as seconds (typecode 11). The line says it as whole days, hours and minutes, the
// minutes cut down as the desktop does, but never "0 minutes" while some wait is left: under a minute reads 1 minute.
export const MSG_PVP_WAIT = 55;
const TICKS_PER_SECOND = 10_000_000;
// -> [days, hours, minutes] of the message's argument; no readable argument: [0, 0, 0]
export function pvpWaitParts(args) {
  const [code, v] = args?.[0] || [];
  const n = Number(v);   // (a bigint's ticks too: a day is far below 2^53)
  if (!Number.isFinite(n) || n <= 0) return [0, 0, 0];
  const secs = Math.max(60, code === 14 ? n / TICKS_PER_SECOND : n);
  const mins = Math.floor(secs / 60);
  return [Math.floor(mins / 1440), Math.floor(mins / 60) % 24, mins % 60];
}
const fill = (tpl, vals) => tpl.replace(/\{(\d+)\}/g, (_, i) => (vals[+i] ?? `{${i}}`));

// A level gained (LevelUp, 90): the server's arguments are the old level, the new one and the stat points gained; the
// table's line ends "...level {1}.{2}", where the desktop puts its own second line with those points (its words in its
// three languages), not the number itself: "You advanced from level 9 to level 10." and under it "You gained 3 stat
// points to spend." (The desktop leaves that second line out with its "Hide beginner tips" option on; the page has no
// such tips.)
export const MSG_LEVEL_UP = 90;
export const GAINED_STATS = { en: "\nYou gained {0} stat points to spend.", pt: "\nVocê ganhou {0} pontos de atributo para gastar.",
  es: "\nHas ganado {0} puntos de atributo para gastar." };

// the chat's colours (the line's kind)
export const COLORS = { say: [255, 236, 128], whisper: [200, 200, 215], yell: [255, 150, 90], private: [140, 200, 255],
  channel: [180, 220, 255], system: [255, 255, 255], refusal: [255, 120, 110] };

// The staff's mark on their Global, Trade and private lines: a tag before the name and the name, both in the role's
// colour (the tag says the role for who cannot tell the colours apart). Only the roster the server sends gives it (by the
// sender's exact name): nothing a player types can, as a line's text is drawn as plain letters, never read for marks.
export const ROLE_LOOK = { 1: { tag: "[DEV]", color: [255, 194, 26] }, 2: { tag: "[GM]", color: [25, 227, 160] } };
const ROLE_LINES = new Set([SPEAK.global, SPEAK.trade, SPEAK.private]);
// the role (1 or 2) of a channel line's sender, or null: staff is the roster (name -> role)
export function lineRole(speakType, sender, staff) {
  if (!ROLE_LINES.has(speakType) || !sender || !staff) return null;
  const role = staff.get(sender);
  return ROLE_LOOK[role] ? role : null;
}
// a line's head as drawn before its text, and its coloured pieces ({start, end, color}, offsets in the head):
// "Name: ", "Name says: ", "[GM] Name: " (the tag and the name in the role's colour), "" for the game's own lines
export function lineHead(l) {
  if (!l.from) return { head: "", marks: [] };
  const look = l.role && ROLE_LOOK[l.role];
  const tag = look ? `${look.tag} ` : "";
  const head = `${tag}${l.from}${l.verb ? ` ${l.verb}` : ""}: `;
  return { head, marks: look ? [{ start: 0, end: tag.length + l.from.length, color: look.color }] : [] };
}

// a Message's text in the game's words: messages.json's (id -> {name, en, pt}), its {0}.. filled with the args' values
export function messageText(rec, table, lang = "pt") {
  const m = table?.messages?.[String(rec.kind)];
  const vals = (rec.args || []).map(([, v]) => (typeof v === "bigint" ? v.toString() : v));
  if (rec.kind === MSG_SERVER_WRITTEN) return vals.find((v) => typeof v === "string") ?? "";
  if (rec.kind === MSG_PVP_WAIT) {
    const own = PAGE_TEXT[MSG_PVP_WAIT];
    return fill((m && (m[lang] || m.en)) || own[lang] || own.en, pvpWaitParts(rec.args));
  }
  const tpl = m && (m[lang] || m.en);
  // (the points' line in the language of the line it ends: a language the table lacks reads the English line)
  if (rec.kind === MSG_LEVEL_UP) vals[2] = vals[2] == null ? "" : (GAINED_STATS[m?.[lang] ? lang : "en"] || GAINED_STATS.en).replace("{0}", vals[2]);
  if (!tpl) return m ? `${m.name}${vals.length ? " " + vals.join(" ") : ""}` : `Message ${rec.kind}${vals.length ? " " + vals.join(" ") : ""}`;
  return fill(tpl, vals);
}

// a Message's words when the page has them (the game's table, or the page's own for 70 and 144; a GM's own line), else
// null: the chat's Event line and the message drawn on the screen (ui/screenmsg.js) say the same
export function messageWords(rec, table, lang = "pt") {
  const b = broadcastOf(rec);
  if (b || rec.kind === MSG_BROADCAST) return b ? b.words : null;   // (the table has no words for it: its own two strings)
  const m = table?.messages?.[String(rec.kind)];
  const own = PAGE_TEXT[rec.kind];
  if (own && !(m && (m[lang] || m.en))) return rec.kind === MSG_PVP_WAIT ? messageText(rec, table, lang) : own[lang] || own.en;
  if (rec.kind !== MSG_SERVER_WRITTEN && !(m && (m[lang] || m.en))) return null;
  return messageText(rec, table, lang) || null;
}

// the desktop's own words for the Event tab's two prefixes (EnumTranslations EventEvent, EventBattle)
const PREFIX = { en: { event: "(Event)", battle: "(Battle)" }, pt: { event: "(Evento)", battle: "(Batalha)" }, es: { event: "(Evento)", battle: "(Batalla)" },
  zh: { event: "（事件）", battle: "（战斗）" } };
export const prefix = (lang, k) => (PREFIX[lang] || PREFIX.en)[k];

// a damage record as the desktop's Event tab shows it: "(Battle) Rat dealt 4 physical damage to you." (to us), "(Battle) You
// dealt 4 physical damage to Rat." (by us), else null. The element byte 0 reads as physical (INFERRED: the one captured
// kind), anything else magical.
export function battleLine(rec, { world, lang = "pt" }) {
  const toMe = rec.targetId === world.meId, byMe = rec.attackerId === world.meId;
  if (!rec.damage || (!toMe && !byMe)) return null;
  const name = (id) => world.creatures.get(id)?.name;
  const kind = rec.element === 0 ? { pt: "físico", es: "físico", en: "physical", zh: "物理" }[lang] || "physical" : { pt: "mágico", es: "mágico", en: "magical", zh: "魔法" }[lang] || "magical";
  let text;
  if (toMe) {
    const who = name(rec.attackerId);
    text = lang === "pt" ? `${who || "Algo"} causou ${rec.damage} de dano ${kind} em você.`
      : lang === "es" ? `${who || "Algo"} te causó ${rec.damage} de daño ${kind}.`
      : lang === "zh" ? `${who || "某物"}对你造成了${rec.damage}点${kind}伤害。`
      : who ? `${who} dealt ${rec.damage} ${kind} damage to you.` : `Something dealt ${rec.damage} ${kind} damage to you.`;
  } else {
    const who = name(rec.targetId) || "?";
    text = lang === "pt" ? `Você causou ${rec.damage} de dano ${kind} em ${who}.`
      : lang === "es" ? `Causaste ${rec.damage} de daño ${kind} a ${who}.`
      : lang === "zh" ? `你对${who}造成了${rec.damage}点${kind}伤害。` : `You dealt ${rec.damage} ${kind} damage to ${who}.`;
  }
  return { kind: "event", from: null, text: `${prefix(lang, "battle")} ${text}`, color: COLORS.system };
}

// the line that names a speaker over its head ("Name says:"), in the game's own words (the table's speech verbs)
export function speakerLine(name, kind, table, lang = "pt") {
  const k = kind === "yell" ? "CharYells" : kind === "whisper" ? "CharWhispers" : "CharSays";
  const v = table?.speech?.[k]?.[lang] || table?.speech?.[k]?.en || "";
  return name ? `${name}${v ? ` ${v}` : ""}:` : null;
}

// one chat line of a record, or null: {kind, from, text, color}. muted(id): a creature whose spoken lines show nowhere
// (another player's menu's Mute: world/mutes.js)
export function chatLine(rec, { world, table, lang = "pt", muted = null }) {
  if (rec.type === "CreatureSpeak") {
    if (!SHOWN.has(rec.speakType)) return null;   // (200 and up: the server's own lines to the client, no chat)
    const verb = (k) => table?.speech?.[k]?.[lang] || table?.speech?.[k]?.en || "";
    if (rec.channel) {
      const kind = rec.speakType === SPEAK.private ? "private" : "channel";
      const role = lineRole(rec.speakType, rec.sender, world.staff);
      return { kind, channel: rec.speakType, from: rec.sender, text: rec.text, color: COLORS[kind], ...(role ? { role } : {}) };
    }
    const speaker = world.creatures.get(rec.speakerId);
    if (speaker && BUBBLE_ONLY.has(speaker.kind)) return null;
    if (muted?.(rec.speakerId)) return null;
    const who = rec.speakerId === world.meId ? world.me.name : speaker?.name || "?";
    const kind = rec.speakType === SPEAK.yell ? "yell" : rec.speakType === SPEAK.whisper ? "whisper" : "say";
    const v = verb(kind === "yell" ? "CharYells" : kind === "whisper" ? "CharWhispers" : "CharSays");
    return { kind, from: who, verb: v, text: rec.text, color: COLORS[kind], speakerId: rec.speakerId, npc: speaker?.kind === "npc" };
  }
  if (rec.type === "Message") {
    // only the messages the client has a text for (or a GM's own line): the others are the client's own business
    // (a panel, a sound, a refresh), never a chat line of their own
    const b = broadcastOf(rec);
    if (b) {
      // "(Event) Server:" and under it the text, in the desktop's colours: [start, end) of each coloured piece
      const head = `${prefix(lang, "event")} `, text = `${head}${b.words}`, spans = [];
      if (b.name) spans.push({ start: head.length, end: head.length + b.name.length, color: hexRgb(BROADCAST_NAME) });
      spans.push({ start: text.length - b.text.length, end: text.length, color: hexRgb(BROADCAST_TEXT) });
      return { kind: "event", from: null, text, color: COLORS.system, spans };
    }
    const text = messageWords(rec, table, lang);
    if (!text) return null;
    // the desktop's Event tab: "(Event) You are dead." (its own prefix word: EnumTranslations EventEvent)
    return { kind: "event", from: null, text: `${prefix(lang, "event")} ${text}`, color: COLORS.system };
  }
  return null;
}

// what the player typed -> a SpeakRequest's (kind, text, to): "#w text" whispers, "#y text" yells,
// "*name* text" a private line, anything else said aloud
export function parseInput(s) {
  const t = s.trim();
  if (!t) return null;
  let m = /^#y\s+(.+)$/i.exec(t);
  if (m) return { kind: SPEAK.yell, text: m[1] };
  m = /^#w\s+(.+)$/i.exec(t);
  if (m) return { kind: SPEAK.whisper, text: m[1] };
  m = /^\*([^*]+)\*\s+(.+)$/.exec(t);
  if (m) return { kind: SPEAK.private, to: m[1].trim(), text: m[2] };
  return { kind: SPEAK.say, text: t };
}

// the server's flood limit, mirrored so a line is never dropped by it: FLOOD_LINES in FLOOD_SECONDS a channel
export class Flood {
  constructor(lines = 5, seconds = 3, now = () => Date.now()) { this.lines = lines; this.ms = seconds * 1000; this.now = now; this.sent = {}; }
  wait(kind) {
    const q = (this.sent[kind] ||= []), t = this.now();
    while (q.length && t - q[0] >= this.ms) q.shift();
    return q.length < this.lines ? 0 : this.ms - (t - q[0]);
  }
  note(kind) { (this.sent[kind] ||= []).push(this.now()); }
}
