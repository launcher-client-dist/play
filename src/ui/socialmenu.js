// Another player's menu (world/social.js decides its rows): a tap on a player on a touch screen, or Ctrl + click on a
// desktop (the desktop client's own menu), through ui/playermenu.js's hook. The rows, in the desktop's order: Message (its
// private tab), Copy Name, Offer Trade (or join the trade they asked for), Follow (world/follow.js: the page's own walk),
// Invite to Party / Accept + Refuse / Leave Party (+ Kick for a leader), Report Player (its window: ui/report.js), Mute
// (world/mutes.js: kept on this device; "{0} is now Muted." / "{0} is now Unmuted."), Add / Remove Friend, and Attack
// outside protection zones. On our own character (Ctrl + click, or a tap on it): our name, Copy Name and Leave Party,
// while we are in a party, as the desktop's menu on yourself. Also two short banners: a party
// invitation (Accept / Refuse) and a trade request (Trade / Ignore), as the desktop's lines "{0} is inviting you to its
// party." and "{0} wishes to trade." with their answers one tap away.
// And the chat's menu (ui/chatbox.js): a click on another player's chat line, anywhere on it, opens the desktop's menu
// named after that player, right of the chat with its bottom on the chat's tabs: Message (the private tab, the input
// ready), Copy Name, Copy Message, Report Player, Mute <name>, Add / Remove Friend.
import { onPlayerMenu } from "./playermenu.js";
import { menuRows, inPz } from "../world/social.js";
import { openTrade, partyInvite, partyAccept, partyRefuse, partyLeave, partyKick, addFriend, removeFriend } from "../net/socialrecs.js";
import { openChatTabRequest } from "../net/dialogrecs.js";
import { mutes as pageMutes } from "../world/mutes.js";
import { ReportWindow } from "./report.js";

import { wordsFor } from "./words.js";
export const BANNER_MS = 30000;
export const WORDS = {
  pt: { message: "Mensagem", copy: "Copiar nome", trade: "Negociar", tradeJoin: "Aceitar negociação", partyInvite: "Convidar para o grupo",
    partyAccept: "Aceitar grupo", partyRefuse: "Recusar grupo", partyLeave: "Sair do grupo", partyKick: "Tirar do grupo",
    friendAdd: "Adicionar amigo", friendRemove: "Remover amigo", attack: "Atacar", invited: "{0} te convidou para o grupo.",
    wishes: "{0} quer negociar.", ignore: "Ignorar", close: "Fechar",
    follow: "Seguir {0}", report: "Denunciar Jogador", mute: "Silenciar", muted: "{0} foi silenciado.", unmuted: "{0} foi dessilenciado.",
    copyMessage: "Copiar mensagem" },
  en: { message: "Message", copy: "Copy name", trade: "Offer trade", tradeJoin: "Join the trade", partyInvite: "Invite to party",
    partyAccept: "Accept party", partyRefuse: "Refuse party", partyLeave: "Leave party", partyKick: "Kick from party",
    friendAdd: "Add friend", friendRemove: "Remove friend", attack: "Attack", invited: "{0} is inviting you to its party.",
    wishes: "{0} wishes to trade.", ignore: "Ignore", close: "Close",
    follow: "Follow {0}", report: "Report Player", mute: "Mute", muted: "{0} is now Muted.", unmuted: "{0} is now Unmuted.",
    copyMessage: "Copy message" },
  es: { message: "Mensaje", copy: "Copiar nombre", trade: "Comerciar", tradeJoin: "Unirse al comercio", partyInvite: "Invitar al grupo",
    partyAccept: "Aceptar grupo", partyRefuse: "Rechazar grupo", partyLeave: "Salir del grupo", partyKick: "Expulsar del grupo",
    friendAdd: "Agregar amigo", friendRemove: "Quitar amigo", attack: "Atacar", invited: "{0} te invita a su grupo.",
    wishes: "{0} quiere comerciar.", ignore: "Ignorar", close: "Cerrar",
    follow: "Seguir a {0}", report: "Reportar Jugador", mute: "Silenciar", muted: "{0} ahora está silenciado.", unmuted: "{0} ya no está silenciado.",
    copyMessage: "Copiar mensaje" },
  zh: { message: "私信", copy: "复制名称", trade: "发起交易", tradeJoin: "加入交易", partyInvite: "邀请入队",
    partyAccept: "接受组队", partyRefuse: "拒绝组队", partyLeave: "离开队伍", partyKick: "移出队伍",
    friendAdd: "添加好友", friendRemove: "删除好友", attack: "攻击", invited: "{0}邀请你加入其队伍。",
    wishes: "{0}想与你交易。", ignore: "忽略", close: "关闭",
    follow: "跟随{0}", report: "举报玩家", mute: "屏蔽", muted: "已屏蔽{0}。", unmuted: "已取消屏蔽{0}。",
    copyMessage: "复制消息" },
};

export class SocialMenu {
  // root: the world's element; s: the GameSession; social: world/social.js's; grid: the map's (protection zones);
  // attack(id): the page's own attack (the fight and its chase); follow: world/follow.js's; ui: loadUi()'s;
  // toast(text): the central message (Mute's line, the report's answer)
  constructor(root, s, social, { grid = null, attack = () => {}, lang = "pt", send = (recs) => s.conn.send(recs), follow = null,
    ui = null, toast = () => {}, mutes = pageMutes } = {}) {
    Object.assign(this, { root, s, social, grid, attack, send, follow, toast, mutes });
    this.W = wordsFor(WORDS, lang);
    this.report = new ReportWindow(root, s, { ui, lang, toast, send });
    this.sent = [];
    this.el = document.createElement("div");
    this.el.className = "player-menu og-panel";
    this.el.hidden = true;
    root.append(this.el);
    this.chatEl = document.createElement("div");
    this.chatEl.className = "player-menu chat-name-menu og-panel";
    this.chatEl.hidden = true;
    root.append(this.chatEl);
    this.banner = document.createElement("div");
    this.banner.className = "social-banner og-panel";
    this.banner.hidden = true;
    root.append(this.banner);
    this.off = onPlayerMenu((d) => this.show(d));
    // a press anywhere else closes the menu
    addEventListener("pointerdown", (ev) => {
      if (!this.el.hidden && !this.el.contains(ev.target)) this.close();
      if (!this.chatEl.hidden && !this.chatEl.contains(ev.target)) this.closeChat();
    }, true);
    social.on((rec) => this.onRecord(rec));
  }
  do(rec) { this.sent.push(rec); this.send([rec]); }

  // the rows for player `id` now
  rows(id, name) {
    const me = this.s.walker?.predicted?.() || this.s.world.pos, other = this.s.world.creatures.get(id)?.pos;
    const pz = inPz(this.grid, me) || inPz(this.grid, other);
    return menuRows(this.social, { id, name }, { meId: this.s.world.meId, pz });
  }
  show({ id, name, x = 100, y = 100 }) {
    this.target = { id, name: name || this.s.world.creatures.get(id)?.name || "" };
    const W = this.W;
    const head = document.createElement("div");
    head.className = "player-menu-name";
    head.textContent = this.target.name;
    const rows = this.rows(id, this.target.name);
    if (!rows.length) { this.close(); return; }   // (our own character out of a party: no menu)
    const items = rows.map((k) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = `og-btn og-btn-small player-menu-row${k === "attack" ? " danger" : ""}`;
      b.dataset.row = k; b.textContent = k === "message" ? `${W.message} ${this.target.name}` : k === "follow" ? W.follow.replace("{0}", this.target.name) : W[k];
      b.onclick = () => { this.close(); this.act(k); };
      return b;
    });
    this.el.replaceChildren(head, ...items);
    this.el.hidden = false;
    // beside the press, kept on screen
    const r = this.root.getBoundingClientRect(), w = this.el.offsetWidth || 200, h = this.el.offsetHeight || 300;
    this.el.style.left = `${Math.max(6, Math.min(x - r.left + 12, r.width - w - 6))}px`;
    this.el.style.top = `${Math.max(6, Math.min(y - r.top - 20, r.height - h - 6))}px`;
  }
  close() { this.el.hidden = true; }

  // the chat's menu on another player's line: {name, text (the line's words), box (the chat's rect), tabs (its tabs' rect),
  // onMessage(name) (the chat opens the private tab), onClose()} (the desktop's rows, in its order)
  chatRows(name) {
    const friend = [...(this.social.friends?.keys?.() || [])].some((n) => n.toLowerCase() === name.toLowerCase());
    return ["message", "copy", "copyMessage", "report", "mute", friend ? "friendRemove" : "friendAdd"];
  }
  showChat({ name, text = "", box = null, tabs = null, onMessage = null, onClose = null }) {
    this.closeChat();
    this.chatTarget = { id: null, name, text, onMessage, onClose };
    const W = this.W;
    const head = document.createElement("div");
    head.className = "player-menu-name";
    head.textContent = name;
    const items = this.chatRows(name).map((k) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "og-btn og-btn-small player-menu-row";
      b.dataset.row = k;
      b.textContent = k === "message" ? `${W.message} ${name}` : k === "mute" ? `${W.mute} ${name}` : W[k];
      b.onclick = () => { const t = this.chatTarget; this.closeChat(); this.actChat(k, t); };
      return b;
    });
    this.chatEl.replaceChildren(head, ...items);
    this.chatEl.hidden = false;
    // right of the chat, its bottom on the chat's tabs (the desktop's place), kept on screen
    const r = this.root.getBoundingClientRect(), w = this.chatEl.offsetWidth || 200, h = this.chatEl.offsetHeight || 260;
    const x = (box ? box.right : 20) - r.left + 4, bottom = (tabs ? tabs.bottom : box ? box.top : r.height / 2) - r.top;
    this.chatEl.style.left = `${Math.max(6, Math.min(x, r.width - w - 6))}px`;
    this.chatEl.style.top = `${Math.max(6, Math.min(bottom - h, r.height - h - 6))}px`;
  }
  closeChat() {
    if (this.chatEl.hidden) return;
    this.chatEl.hidden = true;
    const t = this.chatTarget;
    this.chatTarget = null;
    t?.onClose?.();
  }
  actChat(k, t) {
    if (!t) return;
    if (k === "copyMessage") { navigator.clipboard?.writeText(t.text).catch(() => {}); return; }
    if (k === "message") { this.do(openChatTabRequest(t.name)); t.onMessage?.(t.name); return; }
    this.act(k, { id: null, name: t.name });
  }

  act(k, t = this.target) {
    const { id, name } = t;
    switch (k) {
      case "message": this.do(openChatTabRequest(name)); break;
      case "copy": navigator.clipboard?.writeText(name).catch(() => {}); break;
      case "trade": case "tradeJoin": this.social.askedTrade(id); this.do(openTrade(id)); break;
      case "partyInvite": this.do(partyInvite(id)); break;
      case "partyAccept": this.do(partyAccept()); this.social.invites.delete(name); break;
      case "partyRefuse": this.do(partyRefuse()); this.social.invites.delete(name); break;
      case "partyLeave": this.do(partyLeave()); break;
      case "partyKick": this.do(partyKick(id)); break;
      case "friendAdd": this.do(addFriend(name)); break;
      case "friendRemove": this.do(removeFriend([...this.social.friends.keys()].find((n) => n.toLowerCase() === name.toLowerCase()) || name)); break;
      case "attack": this.attack(id); break;
      case "follow": this.follow?.start(id); break;
      case "report": this.report.show(name); break;
      case "mute": this.toast((this.mutes.toggle(name) ? this.W.muted : this.W.unmuted).replace("{0}", name)); break;
    }
    this.drawBanner();
  }

  // the banners: the newest party invitation, else the newest trade request (not ours), for BANNER_MS
  onRecord() { this.drawBanner(); }
  drawBanner() {
    const W = this.W, now = Date.now();
    const inv = [...this.social.invites].filter(([, at]) => now - at < BANNER_MS).sort((a, b) => b[1] - a[1])[0];
    const req = [...this.social.requests].filter(([, at]) => now - at < BANNER_MS).sort((a, b) => b[1] - a[1])[0];
    const b = (label, fn, cls = "") => { const x = document.createElement("button"); x.type = "button"; x.className = `og-btn og-btn-small ${cls}`; x.textContent = label; x.onclick = fn; return x; };
    const text = (t) => { const s = document.createElement("span"); s.textContent = t; return s; };
    if (inv) {
      const [name] = inv;
      this.banner.dataset.kind = "invite";
      this.banner.replaceChildren(text(W.invited.replace("{0}", name)),
        b(W.partyAccept, () => this.act("partyAccept", { id: null, name }), "og-btn-gold"), b(W.partyRefuse, () => this.act("partyRefuse", { id: null, name })));
    } else if (req && !this.social.trade) {
      const [id] = req, name = this.s.world.creatures.get(id)?.name || "?";
      this.banner.dataset.kind = "trade";
      this.banner.replaceChildren(text(W.wishes.replace("{0}", name)),
        b(W.trade, () => this.act("tradeJoin", { id, name }), "og-btn-gold"), b(W.ignore, () => { this.social.requests.delete(id); this.drawBanner(); }));
    } else { this.banner.hidden = true; return; }
    this.banner.hidden = false;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => this.drawBanner(), BANNER_MS + 100);
  }
}
