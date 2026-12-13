// The chat on the page: the game's panel with its tabs (ui/chattabs.js: Local, the channels, one tab per private
// conversation), the lines of the tab showing in the game's pixel font, an input line that sends to that tab, and the
// keyword buttons of an NPC talk (ui/talk.js). Enter opens the input (and sends what is in it); Escape leaves it. Lines
// go out through the server's flood limit (held back, never dropped).
import { chatLine, battleLine, Flood, SPEAK, COLORS, lineHead } from "./chat.js";
import { speakRequest } from "../net/records.js";
import { openChannelRequest, closeChannelRequest, CHANNEL } from "../net/dialogrecs.js";
import { ChatTabs, LOCAL, NPC } from "./chattabs.js";
import { nineSlice } from "./hud.js";
import { wrapRows } from "./wrap.js";
import { TOUCH } from "./device.js";
import { lineLinks, linksOnRows } from "./links.js";
import { lineMentions } from "./mentions.js";
import { confirmLink, openTab } from "./linkconfirm.js";
import { mutes } from "../world/mutes.js";
import { isSitLine } from "../world/sitpose.js";
import { BYE_WORD } from "./stockdialog.js";

// a finger held this long on a chat line brings Copiar
export const LONG_PRESS_MS = 550, AFTER_LONG_PRESS_MS = 1500;
// a touch from its down to its up (the events' own times, ms) -> "long" | "tap"
export const pressKind = (downAt, upAt) => (upAt - downAt >= LONG_PRESS_MS ? "long" : "tap");
// a click on a link's letters -> "ask" (the link's window), "stop" (the end of a long press: the chat's own, it goes no
// further), "pass" (a drag or a selection: the copy text's)
export function linkClick({ moved = false, selected = false, sinceLongPress = Infinity } = {}) {
  if (moved || selected) return "pass";
  return sinceLongPress < AFTER_LONG_PRESS_MS ? "stop" : "ask";
}

const LINK = [110, 190, 255];   // a link's letters (underlined; a private line's blue is lighter)

// The chat takes a bare Enter (to open its input) only when focus is in no other field: the friends list's "Add" field, a
// house's guest field and any other input keep their own Enter
export function takesEnter(active, own) {
  if (active === own) return false;   // (its own keydown handler sends)
  if (!active || active === document.body || active === document.documentElement) return true;
  return !/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName || "") && !active.isContentEditable;
}

const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };

// a line's text cut as its picture rows: each row's own letters, with the space the wrap took at its end (the pieces put
// back together are the line)
export function rowTexts(full, rows) {
  if (rows.length < 2) return [full];
  const out = [];
  let at = 0;
  rows.forEach((r, n) => {
    const i = full.indexOf(r, at);
    const start = i >= 0 ? i : at;
    const next = n < rows.length - 1 ? full.indexOf(rows[n + 1], start + r.length) : -1;
    const end = n === rows.length - 1 ? full.length : next >= 0 ? next : start + r.length;
    out.push(full.slice(at, end));
    at = end;
  });
  return out;
}

// the see-through text over one row's picture, stretched to the picture's width so a drag from the row's first letter to
// its last takes all of it (the picture's font is the game's, the text's the system's: the stretch makes them the same
// length)
const COPY_FONT = "16px sans-serif";
let measurer = null;
const measure = (t) => {
  try { measurer ||= document.createElement("canvas").getContext("2d"); measurer.font = COPY_FONT; return measurer.measureText(t).width; }
  catch { return 0; }
};
function copyText(text, shown, pic) {
  const t = el("span", "chat-copy", text);
  const w = measure(shown.trimEnd() || shown), W = pic.width || 0, H = pic.height || 32;
  t.style.lineHeight = `${H}px`;
  if (w > 0 && W > 0) t.style.transform = `scaleX(${(W / w).toFixed(4)})`;
  return t;
}

// the selection's text inside a log: the lines it touches, each on its own line (a wrapped line's rows joined back) ->
// null when the selection is not in the log
export function selectedLines(log, sel) {
  if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!log.contains(range.commonAncestorContainer)) return null;
  const out = [];
  for (const line of log.querySelectorAll(".chat-line")) {
    let s = "";
    for (const p of line.querySelectorAll(".chat-copy")) {
      const t = p.firstChild;
      if (!t || !range.intersectsNode(t)) continue;
      const a = range.startContainer === t ? range.startOffset : 0;
      const b = range.endContainer === t ? range.endOffset : t.data.length;
      s += t.data.slice(a, b);
    }
    if (s.trim()) out.push(s.replace(/\s+$/, ""));
  }
  return out.length ? out.join("\n") : null;
}

// the commands button's list: [the line sent, its name]
export const CHAT_COMMANDS = {
  pt: { title: "Comandos", list: [["/sit", "Sentar"], ["/pos", "Posição"], ["/discord", "Discord"]] },
  en: { title: "Commands", list: [["/sit", "Sit"], ["/pos", "Position"], ["/discord", "Discord"]] },
  es: { title: "Comandos", list: [["/sit", "Sentarse"], ["/pos", "Posición"], ["/discord", "Discord"]] },
  zh: { title: "命令", list: [["/sit", "坐下"], ["/pos", "位置"], ["/discord", "Discord"]] },
};

// a keyword with the game's colour marks (<#RRGGBB> colours what follows, up to </color> or the end) -> [{text, color}]
export function wordParts(word) {
  const out = [], s = String(word ?? ""), re = /<#([0-9a-fA-F]{6})>|<\/color>/g;
  let at = 0, color = null, m;
  const put = (t) => { if (t) out.push({ text: t, color }); };
  while ((m = re.exec(s))) { put(s.slice(at, m.index)); color = m[1] ? `#${m[1]}` : null; at = re.lastIndex; }
  put(s.slice(at));
  return out;
}
export const wordPlain = (word) => wordParts(word).map((p) => p.text).join("");

export class ChatBox {
  // sitGate() -> the refusal's text when a /sit may not go out now (the desktop's own check), else null
  constructor(host, ui, session, { lang = "pt", T = {}, talk = null, sitGate = null } = {}) {
    this.ui = ui; this.s = session; this.lang = lang; this.T = T; this.talk = talk; this.sitGate = sitGate;
    this.flood = new Flood();
    this.openLink = openTab;   // (a link the player said yes to; the tests put a recorder here)
    this.tabs = new ChatTabs();
    this.bar = el("div", "chat-tabs");
    this.log = el("div", "chat-log");   // (the client's see-through box: style.css)
    this.selectable();
    this.words = el("div", "chat-words");
    this.words.hidden = true;
    this.input = el("input", "chat-input");
    this.input.maxLength = 200;
    this.input.setAttribute("aria-label", "chat");
    nineSlice(this.input, ui, "field");
    // a touch screen: the commands button beside the input (the lines the desktop takes typed: /sit, /pos, /discord),
    // so nobody has to type them; a desktop keeps the input alone, as always
    this.row = TOUCH ? el("div", "chat-row", this.input, this.emoteButton(lang)) : this.input;
    host.replaceChildren(this.bar, this.log, this.words, ...(this.emoteList ? [this.emoteList] : []), this.row);   // (the list opens above the input)
    host.hidden = false;
    this.host = host;
    this.menu = null;
    this.nameMenu = null;   // ({name, text, box, tabs, onMessage, onClose}) -> the player's chat menu (app.js: ui/socialmenu.js showChat)
    // A small screen (a phone: 520 px wide, or 500 px tall in landscape): the chat folds behind a toolbar button that
    // counts the lines missed while it is folded; a desktop's chat stays open, as always (no button)
    this.small = typeof matchMedia === "function" ? matchMedia("(max-width: 520px), (max-height: 500px) and (orientation: landscape)") : null;
    this.missed = 0;
    this.badge = el("span", "chat-badge");
    this.toggle = el("button", "chat-toggle og-btn og-btn-small og-outline", lang === "pt" ? "Chat" : "Chat", this.badge);
    this.toggle.type = "button";
    this.toggle.onclick = () => this.fold(!this.folded);
    host.parentElement?.querySelector(".toolbar")?.append(this.toggle);
    this.folded = false;
    const fit = () => { this.toggle.hidden = !this.small?.matches; this.fold(!!this.small?.matches); };
    this.small?.addEventListener?.("change", fit);
    fit();
    this.off = session.world.on((rec) => this._record(rec));
    this.input.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter") { this.send(this.input.value); this.input.value = ""; this.input.blur(); ev.preventDefault(); }
      if (ev.key === "Escape") { this.input.value = ""; this.input.blur(); }
    });
    addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && takesEnter(document.activeElement, this.input)) { if (this.folded) this.fold(false); this.input.focus(); ev.preventDefault(); }
    });
    this.drawTabs();
    this.drawLog();
    if (typeof ResizeObserver === "function") new ResizeObserver(() => this.rewrap()).observe(this.log);
  }

  label(t) {
    const W = { pt: { local: "Local", event: "Evento", global: "Global", trade: "Comércio", guild: "Guilda", npc: "NPC" },
      es: { local: "Local", event: "Evento", global: "Global", trade: "Comercio", guild: "Gremio", npc: "NPC" },
      zh: { local: "本地", event: "事件", global: "世界", trade: "交易", guild: "公会", npc: "NPC" },
      en: { local: "Local", event: "Event", global: "Global", trade: "Trade", guild: "Guild", npc: "NPC" } }[this.lang] || {};
    return t.label ?? W[t.id] ?? t.id;
  }

  _record(rec) {
    if (rec.type === "CreatureSpeak" || rec.type === "Message") {
      const l = chatLine(rec, { world: this.s.world, table: this.ui.messages, lang: this.lang, muted: (id) => mutes.speaker(this.s.world, id) });
      if (l) this.add(l);
    } else if (rec.type === "CreatureDamage") {
      const l = battleLine(rec, { world: this.s.world, lang: this.lang });
      if (l) this.add(l);
    } else if (rec.type === "OpenChannel") { this.tabs.openChannel(rec.kind); this.drawTabs(); }
    else if (rec.type === "CloseChannel") { const t = ["global", "trade", "guild"][rec.kind]; if (t) { this.tabs.close(t); this.drawTabs(); this.drawLog(); } }
    else if (rec.type === "OpenChatTab") { this.tabs.setActive(this.tabs.openPrivate(rec.name)); this.drawTabs(); this.drawLog(); }
  }

  // the chat folded (a small screen: behind its toolbar button) or open; opening clears the missed count
  fold(on) {
    this.folded = !!on && !!this.small?.matches;
    this.host.classList.toggle("folded", this.folded);
    this.toggle.classList.toggle("on", !this.folded);
    if (!this.folded) { this.missed = 0; this.rewrap(); this.log.scrollTop = this.log.scrollHeight; }
    this.drawBadge();
  }
  // the log's width changed (a folded chat opened, a turned phone): the rows wrap again to the new width
  rewrap() {
    const w = this.log.clientWidth;
    if (w > 0 && w !== this.logW) this.drawLog();
  }
  drawBadge() {
    this.badge.textContent = this.folded && this.missed ? String(Math.min(this.missed, 99)) : "";
    this.badge.hidden = !(this.folded && this.missed);
    this.toggle.dataset.missed = String(this.folded ? this.missed : 0);   // (the tests read it)
  }

  // a line into its tab; it shows now when that tab is the one open
  add(l) {
    if (this.folded && !l.own) { this.missed++; this.drawBadge(); }
    const show = l.talk && !l.own && this.tabs.active !== NPC;
    const id = this.tabs.add(l);
    if (show) { this.tabs.setActive(id); this.drawTabs(); this.drawLog(); return; }   // (an NPC's talk line opens the NPC tab and shows it, each talk: the desktop's ShowNPCTab)
    if (id === this.tabs.active) this.appendRow(l); else this.drawTabs();
    if (!this.tabs.has(id)) this.drawTabs();
  }

  appendRow(l) {
    const row = el("div", `chat-line ${l.kind}`);
    // (a staff member's line: "[DEV] Name: " or "[GM] Name: ", the tag and the name in the role's colour: ui/chat.js)
    const { head, marks: headMarks } = lineHead(l);
    const full = head + l.text;
    row.dataset.text = full;   // (the tests read it)
    // one picture per row: the line wraps to the log's width (the sender's prefix is on the first row only)
    const font = this.ui.font, opt = { font: "ApogeaLong", scale: 2 };
    const room = this.log.clientWidth - 12;   // (the log's side padding)
    // (a line break in the text starts a new row: a broadcast's text under its sender, a level's points under it)
    const rows = full.split("\n").flatMap((p) => (font.textWidth ? wrapRows(p, room, (t) => font.textWidth(t, opt)) : [p])).filter((r, i, a) => r || a.length === 1);
    row.dataset.rows = String(rows.length);
    // web links in what a player said (never in a name, an NPC's lines or the game's own lines): drawn as links in the
    // row's picture, a click asks first (ui/linkconfirm.js)
    const links = lineLinks(l).map((k) => ({ ...k, start: k.start + head.length, end: k.end + head.length }));
    const onRows = linksOnRows(full, rows, links);
    // the line's own coloured pieces (a broadcast's sender and text), each row's share
    // and its @mentions (ui/mentions.js): white and underlined, the player's own name gold and bold, and the whole line
    // marked when it names the player (not on the player's own lines)
    const ment = lineMentions(l, this.s.world.me?.name);
    const spans = [...headMarks, ...[...(l.spans || []), ...ment.marks].map((k) => ({ ...k, start: k.start + head.length, end: k.end + head.length }))];
    const tints = linksOnRows(full, rows, spans);
    const texts = rowTexts(full, rows);
    if (ment.mine) row.classList.add("mention-me");
    rows.forEach((r, n) => {
      const pieces = onRows[n];
      const marks = [...tints[n].map((k) => ({ from: k.from, to: k.to, color: k.color, underline: k.underline, bold: k.bold })),
        ...pieces.map((k) => ({ from: k.from, to: k.to, color: LINK, underline: true }))];
      const pic = font.text(r, { ...opt, color: l.color, marks: marks.length ? marks : null });
      const wrap = el("div", "chat-row");
      wrap.append(pic, copyText(texts[n], r, pic));
      pieces.forEach((k, j) => wrap.append(this.linkSpot(pic, k, j, r)));
      row.append(wrap);
    });
    if (links.length) row.dataset.links = links.map((k) => k.url).join(" ");
    this.copyable(row, full);
    if (links.length) this.linkClicks(row);
    if (this.isPlayerLine(l)) this.nameClicks(row, l);
    const atEnd = !this._drawing;
    this.log.append(row);
    while (this.log.children.length > 60) this.log.firstChild.remove();
    if (atEnd) this.pin(row);
  }
  // scrolled to the newest line; a line taller than the log (a small phone) shows its start, the rest is a scroll away
  pin(row) {
    this.log.scrollTop = this.log.scrollHeight;
    if (row && row.offsetHeight > this.log.clientHeight) this.log.scrollTop += row.getBoundingClientRect().top - this.log.getBoundingClientRect().top - 4;
  }
  // A link's piece on a row's picture: a see-through spot over its letters. The mouse and the finger go to the copy text
  // as before (a drag selects, a long press brings Copiar); a plain click or tap that lands on a spot asks before opening
  // (linkClicks). The spot itself takes the keyboard: Tab reaches it, Enter or Space asks.
  linkSpot(pic, k, j, r) {
    const W = pic.width || 1, m = pic.marks?.[j] || { x0: (k.from / r.length) * W, x1: (k.to / r.length) * W };
    const a = el("span", "chat-link");
    a.dataset.url = k.url;
    a.setAttribute("role", "link");
    a.tabIndex = 0;
    a.setAttribute("aria-label", k.url);
    a.style.left = `${(100 * m.x0) / W}%`;
    a.style.width = `${(100 * (m.x1 - m.x0)) / W}%`;
    a.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); this.askLink(k.url); } });
    return a;
  }
  // a row's clicks on its links: only a click that did not drag (nothing selected, the pointer still) and is not the end of
  // the long press that brought Copiar; the pointer shows a hand over a link
  linkClicks(row) {
    const spots = () => [...row.querySelectorAll(".chat-link")];
    const at = (ev) => spots().find((a) => { const b = a.getBoundingClientRect(); return ev.clientX >= b.left && ev.clientX < b.right && ev.clientY >= b.top && ev.clientY < b.bottom; });
    const copies = [...row.querySelectorAll(".chat-copy")];
    let down = null;
    row.addEventListener("pointerdown", (ev) => { down = [ev.clientX, ev.clientY]; });
    row.addEventListener("click", (ev) => {
      const a = at(ev);
      if (!a) return;
      const moved = down && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 4;
      const selected = typeof getSelection === "function" && String(getSelection() || "") !== "";
      const what = linkClick({ moved, selected, sinceLongPress: Date.now() - (row._pressed || 0) });
      if (what === "pass") return;
      ev.preventDefault(); ev.stopPropagation();   // (the end of a long press too: it is the chat's, never a tap on the world)
      if (what === "ask") this.askLink(a.dataset.url);
    });
    const hover = (a) => { for (const s of spots()) s.classList.toggle("hover", s === a); for (const c of copies) c.style.cursor = a ? "pointer" : ""; };
    row.addEventListener("mousemove", (ev) => hover(at(ev)));
    row.addEventListener("mouseleave", () => hover(null));
  }
  askLink(url) { confirmLink(url, { lang: this.lang, open: this.openLink }); }
  // another player's line (said, whispered, yelled, in a channel or private): not ours, not an NPC's, not the game's own
  isPlayerLine(l) {
    return !!l.from && !l.own && !l.npc && !l.talk && ["say", "whisper", "yell", "private", "channel"].includes(l.kind)
      && l.from !== this.s.world.me?.name;
  }
  // The desktop's menu on a chat line: a click anywhere on another player's line (not a drag, not a selection, not a link,
  // not the end of a long press) opens the menu named after that player (ui/socialmenu.js showChat); the line stays
  // marked while it is open
  nameClicks(row, l) {
    let down = null;
    row.addEventListener("pointerdown", (ev) => { down = [ev.clientX, ev.clientY]; });
    row.addEventListener("click", (ev) => {
      if (ev.defaultPrevented || ev.button !== 0 || !this.nameMenu) return;
      const moved = down && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 4;
      const selected = typeof getSelection === "function" && String(getSelection() || "") !== "";
      if (moved || selected) return;
      ev.stopPropagation();
      this.log.querySelector(".chat-line.picked")?.classList.remove("picked");
      row.classList.add("picked");
      this.nameMenu({ name: l.from, text: l.text, box: this.host.getBoundingClientRect(), tabs: this.bar.getBoundingClientRect(),
        onMessage: (name) => this.openPrivate(name), onClose: () => row.classList.remove("picked") });
    });
  }
  // the private tab with `name` open and the input ready (the desktop's Message)
  openPrivate(name) {
    if (this.folded) this.fold(false);
    this.tabs.setActive(this.tabs.openPrivate(name));
    this.drawTabs(); this.drawLog();
    this.input.focus();
  }
  // The line is a picture (the game's pixel font), so a real, see-through text sits over each of its rows (copyText):
  // drag-select and Ctrl+C copy it as plain text (the /pos line too); on a phone a long press brings a "Copiar" button
  copyable(row, text) {
    // A long press is the finger held LONG_PRESS_MS, measured by the touch events' own times: a page that stalls between the
    // finger's down and up can run the timer late, but then the up says it was a tap, and the Copiar it brought goes again
    let timer = 0, startAt = null;
    const cancel = () => { clearTimeout(timer); timer = 0; };
    row.addEventListener("touchstart", (ev) => {
      cancel(); startAt = ev.timeStamp;
      timer = setTimeout(() => { row._pressed = Date.now(); this.copyButton(row, text); }, LONG_PRESS_MS);
    }, { passive: true });
    row.addEventListener("touchend", (ev) => {
      cancel();
      if (startAt != null && pressKind(startAt, ev.timeStamp) === "tap" && row._pressed) {
        row._pressed = 0;
        row.querySelector(".chat-copy-btn")?.remove();
      }
      startAt = null;
    }, { passive: true });
    for (const ev of ["touchmove", "touchcancel"]) row.addEventListener(ev, () => { cancel(); startAt = null; }, { passive: true });
    // the click that ends a long press (any line, a link or not) stays in the chat
    row.addEventListener("click", (ev) => { if (linkClick({ sinceLongPress: Date.now() - (row._pressed || 0) }) === "stop") { ev.preventDefault(); ev.stopPropagation(); } });
  }
  // Selecting in the log, as in a text box: a drag across lines, Ctrl+A (after a click in the log: every line of the tab)
  // and Ctrl+C (each line on its own line, a wrapped line's rows joined back)
  selectable() {
    let mine = false;
    document.addEventListener("pointerdown", (ev) => { mine = this.log.contains(ev.target); }, true);
    document.addEventListener("keydown", (ev) => {
      if (!mine || !(ev.ctrlKey || ev.metaKey) || ev.altKey || (ev.key !== "a" && ev.key !== "A")) return;
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || "")) return;   // (a field's own Ctrl+A)
      const all = this.log.querySelectorAll(".chat-copy");
      if (!all.length) return;
      ev.preventDefault();
      const r = document.createRange();
      r.setStart(all[0], 0);
      r.setEnd(all[all.length - 1], all[all.length - 1].childNodes.length);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    });
    document.addEventListener("copy", (ev) => {
      const sel = typeof getSelection === "function" ? getSelection() : null;
      const text = selectedLines(this.log, sel);
      if (text == null || !ev.clipboardData) return;
      ev.clipboardData.setData("text/plain", text);
      ev.preventDefault();
    });
  }
  copyButton(row, text) {
    this.log.querySelector(".chat-copy-btn")?.remove();
    const b = el("button", "chat-copy-btn og-btn og-btn-small og-outline", { pt: "Copiar", es: "Copiar", en: "Copy", zh: "复制" }[this.lang] || "Copy");
    b.type = "button";
    b.onclick = async (ev) => {
      ev.stopPropagation();
      try { await navigator.clipboard.writeText(text); }
      catch { const a = el("textarea"); a.value = text; document.body.append(a); a.select(); try { document.execCommand("copy"); } catch {} a.remove(); }
      b.remove();
    };
    row.append(b);
    setTimeout(() => b.remove(), 4000);
  }
  drawLog() {
    this.log.replaceChildren();
    this._drawing = true;
    for (const l of this.tabs.lines.get(this.tabs.active) || []) this.appendRow(l);
    this._drawing = false;
    this.pin(this.log.lastElementChild);
    this.logW = this.log.clientWidth;
  }

  drawTabs() {
    const items = this.tabs.tabs.map((t) => {
      const n = this.tabs.unread.get(t.id) || 0;
      const b = el("button", `chat-tab ${t.id === this.tabs.active ? "on" : ""} ${t.kind}`, this.label(t));
      b.dataset.tab = t.id;
      if (n && t.id !== this.tabs.active) { const u = el("span", "chat-unread", String(Math.min(n, 99))); u.dataset.unread = String(n); b.append(u); }
      b.onclick = () => { this.tabs.setActive(t.id); this.drawTabs(); this.drawLog(); };
      if (t.id !== LOCAL && t.kind !== "event") {   // (Default and Event stay, as the desktop's)
        const x = el("span", "chat-x", "×");
        x.onclick = (ev) => { ev.stopPropagation(); this.closeTab(t); };
        b.append(x);
      }
      return b;
    });
    const plus = el("button", "chat-tab plus", "+");
    plus.title = { pt: "Abrir canal", es: "Abrir un canal", en: "Open a channel", zh: "打开频道" }[this.lang] || "Open a channel";
    plus.onclick = () => this.toggleMenu(plus);
    this.bar.replaceChildren(...items, plus);
    if (this.menu) this.bar.append(this.menu);
  }
  toggleMenu() {
    if (this.menu) { this.menu.remove(); this.menu = null; return; }
    const m = el("div", "chat-menu");
    for (const [name, kind] of [["global", CHANNEL.global], ["trade", CHANNEL.trade], ["guild", CHANNEL.guild]]) {
      const b = el("button", "chat-tab", this.label({ id: name }));
      b.onclick = () => { this.s.conn.send([openChannelRequest(kind)]); this.menu.remove(); this.menu = null; };
      m.append(b);
    }
    this.menu = m;
    this.bar.append(m);
  }
  closeTab(t) {
    if (t.kind === "channel") this.s.conn.send([closeChannelRequest(CHANNEL[t.id])]);
    this.tabs.close(t.id); this.drawTabs(); this.drawLog();
  }

  // the NPC talk's keyword buttons: shown while a talk is on. Drawn again only when the words changed: every record of
  // the world asks for them during a talk, and a button made anew between a press and its release gets no click (in a busy
  // town no reply could be clicked). A word may carry the game's colour mark (<#RRGGBB>, as a trainer's class question):
  // the button shows it in that colour, as the desktop's, and the word said is the text without the mark
  drawWords() {
    const words = this.talk?.buttons({ phone: TOUCH }) || [];
    this.words.hidden = !words.length;
    // (the page's first-time walk line steps aside while an NPC talk is open: style.css, ui/walkhint.js)
    globalThis.document?.documentElement?.classList?.toggle?.("npc-talk", !!words.length);
    if (words.length && this.folded) this.fold(false);   // (an NPC talk: its keyword buttons live in the chat)
    const key = words.join("\n");
    if (key === this.wordsKey && this.words.children.length === words.length) return;
    this.wordsKey = key;
    this.words.replaceChildren(...words.map((w) => {
      const b = el("button", "chat-word");
      b.type = "button";
      for (const part of wordParts(w)) {
        const sp = el("span", "", part.text);
        if (part.color) sp.style.color = part.color;
        b.append(sp);
      }
      b.dataset.word = wordPlain(w);
      b.onclick = () => { if (w === "bye" || Object.values(BYE_WORD).includes(w)) { this.talk.stop(true); this.drawWords(); } else this.talk.say(wordPlain(w)); };   // (a farewell ends the talk: its buttons go with it)
      return b;
    }));
  }

  // the commands button and its short list (a touch screen only): each one sent as a Local line, as typed on the
  // desktop's Default tab (the server takes the whole line as the command from any tab; a Local one never asks the
  // Global tab's confirmation)
  emoteButton(lang) {
    const W = CHAT_COMMANDS[lang] || CHAT_COMMANDS.en;
    const b = el("button", "chat-emote og-btn og-btn-small og-outline", "☺");
    b.type = "button";
    b.setAttribute("aria-label", W.title);
    b.setAttribute("aria-expanded", "false");
    const list = this.emoteList = el("div", "chat-emotes og-panel");
    list.hidden = true;
    for (const [cmd, name] of W.list) {
      const c = el("button", "chat-emote-cmd og-btn og-btn-small", name);
      c.type = "button";
      c.dataset.cmd = cmd;
      c.onclick = () => { this.command(cmd); open(false); };
      list.append(c);
    }
    const open = (on) => { list.hidden = !on; b.setAttribute("aria-expanded", String(on)); b.classList.toggle("on", on); };
    b.onclick = () => open(list.hidden);
    document.addEventListener?.("pointerdown", (ev) => { if (!list.hidden && !list.contains(ev.target) && ev.target !== b) open(false); }, true);
    return b;
  }
  // a command line (/sit, /pos, ...) as a Local line, through the flood limit
  command(text) {
    if (this.refuseSit(text)) return;
    const go = () => {
      const w = this.flood.wait(SPEAK.say);
      if (w > 0) { setTimeout(go, w + 20); return; }
      this.flood.note(SPEAK.say);
      this.s.conn.send([speakRequest(SPEAK.say, text, null)]);
    };
    go();
  }

  // what the player typed -> a SpeakRequest (after the flood limit's wait, if any); a private line is also our own line
  // in its tab (the server sends nothing back for it)
  // a /sit the desktop would refuse here: its line on the screen, nothing sent (-> true)
  refuseSit(text) {
    const why = isSitLine(text) ? this.sitGate?.() : null;
    if (!why) return false;
    this.add({ kind: "system", from: "", verb: "", text: why, color: COLORS.system });
    this.onRefuse?.(why);
    return true;
  }
  send(typed) {
    if (this.refuseSit(typed)) return true;
    const p = this.tabs.request(typed);
    if (!p) return false;
    if (p.kind === SPEAK.say && (this.tabs.active === NPC || !this.tabs.has(NPC)) && this.talk?.hears(p.text)) {   // a line during a stock talk goes to the NPC's tree, not to the server (typed on another tab than the NPC's: speech, as the patched desktop)
      this.add({ kind: "say", from: this.s.world.me.name, verb: "", text: p.text, color: COLORS.say, own: true, talk: true });
      this.drawWords();
      return true;
    }
    if (p.kind === SPEAK.private) {
      this.tabs.setActive(this.tabs.openPrivate(p.to));
      this.drawTabs(); this.drawLog();
      this.add({ kind: "private", with: p.to, from: this.s.world.me.name, text: p.text, color: [140, 200, 255], own: true });
    }
    const go = () => {
      const w = this.flood.wait(p.kind);
      if (w > 0) { setTimeout(go, w + 20); return; }
      this.flood.note(p.kind);
      this.s.conn.send([speakRequest(p.kind, p.text, p.to ?? null)]);
    };
    go();
    return true;
  }
}
