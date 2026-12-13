// The friends list as the desktop's VIP List (Y): a small window under the top bar (its icon and title, minimize and close),
// the names in a dark list, each with its dot (green online, red offline) at the right, from the server's list at the
// login and its answers after (world/social.js). A click (a tap) on a name opens its menu beside the list, as the
// desktop's: the name with its close, Message <name> (its private tab), Copy Name, Report Player (its window), Remove Vip.
// The add button at the list's bottom left (its tooltip: the desktop's line) opens the desktop's Add New VIP box: a name
// field and Add. The words are the desktop's own texts. The bytes are the desktop's (AddFriendRequest upper-cases the
// name; RemoveFriend sends it as the list shows it).
import { addFriend, removeFriend } from "../net/socialrecs.js";
import { openChatTabRequest } from "../net/dialogrecs.js";

import { wordsFor } from "./words.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { closeX } from "./closex.js";
export const WORDS = {
  pt: {"title": "Lista VIP", "addTip": "Adicionar novo jogador à lista VIP.", "addTitle": "Adicionar Novo VIP", "name": "Digite o Nome do Jogador...", "add": "Adicionar", "message": "Mensagem para {0}", "copy": "Copiar Nome", "report": "Denunciar Jogador", "remove": "Remover Vip", "none": "Nenhum amigo ainda.", "button": "Lista VIP (Y)"},
  en: {"title": "VIP List", "addTip": "Add new player to VIP list.", "addTitle": "Add New VIP", "name": "Enter Player Name...", "add": "Add", "message": "Message {0}", "copy": "Copy Name", "report": "Report Player", "remove": "Remove Vip", "none": "No friends yet.", "button": "VIP List (Y)"},
  es: {"title": "Lista VIP", "addTip": "Agrega un jugador a la lista VIP.", "addTitle": "Agregar Nuevo VIP", "name": "Nombre del Jugador...", "add": "Agregar", "message": "Mensaje a {0}", "copy": "Copiar Nombre", "report": "Reportar Jugador", "remove": "Quitar VIP", "none": "Aún no tienes amigos.", "button": "Lista VIP (Y)"},
  zh: {"title": "VIP列表", "addTip": "将新玩家加入VIP列表。", "addTitle": "添加新VIP", "name": "输入玩家名称……", "add": "添加", "message": "私信{0}", "copy": "复制名称", "report": "举报玩家", "remove": "移出VIP", "none": "还没有好友。", "button": "VIP列表 (Y)"},
};

const fill = (t, v) => String(t).replace("{0}", v);

export class FriendsPanel {
  // root: the world's element; toolbar: where its button goes; s: the GameSession; social: world/social.js's
  // report(name): the Report Player window for that name (the player menu's)
  constructor(root, toolbar, s, social, { lang = "pt", send = (recs) => s.conn.send(recs), report = null } = {}) {
    Object.assign(this, { root, s, social, send, report });
    this.adding = false;
    this.W = wordsFor(WORDS, lang);
    this.sent = [];
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "friends-button og-btn og-btn-small og-outline";
    this.button.textContent = this.W.title;
    this.button.title = this.W.button;
    this.button.onclick = () => this.toggle();
    (toolbar || root).append(this.button);
    this.el = document.createElement("div");
    this.el.className = "friends-panel";
    this.el.hidden = true;
    root.append(this.el);
    addEventListener("keydown", (ev) => {
      if (ev.target instanceof HTMLInputElement) return;
      if (hotkeys().matches(ev, "openVip")) { this.toggle(); ev.preventDefault(); }
    });
    social.on(() => { this.dirty = true; });
    this.picked = null;
  }
  get open() { return !this.el.hidden; }
  toggle(on = !this.open) { this.el.hidden = !on; this.picked = null; this.adding = false; this.min = false; this.dirty = true; this.draw(); }
  do(rec) { this.sent.push(rec); this.send([rec]); }
  add(name) { if (name.trim()) this.do(addFriend(name.trim())); }
  remove(name) { this.do(removeFriend(name)); this.picked = null; }

  tick() { if (this.dirty && this.open) this.draw(); }
  draw() {
    this.dirty = false;
    if (!this.open) return;
    const W = this.W;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const btn = (label, fn, cls = "") => { const b = el("button", `og-btn og-btn-small ${cls}`, label); b.type = "button"; b.onclick = fn; return b; };
    // the title bar: the window icon, its name, minimize, close (as the Battle List's and the Minimap's)
    const head = el("div", "friends-head");
    const mn = el("button", "og-min friends-min"); mn.type = "button"; mn.title = W.title;
    mn.onclick = () => { this.min = !this.min; this.picked = null; this.adding = false; this.draw(); };
    head.append(el("span", "og-icon"), el("span", "friends-title og-outline", W.title), mn, closeX(() => this.toggle(false), { cls: "friends-x" }));
    const list = el("div", "friends-list");
    const names = [...this.social.friends].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]));
    if (!names.length) list.append(el("div", "friends-none", W.none));
    for (const [name, online] of names) {
      const row = el("div", `friends-row${online ? " on" : ""}${this.picked === name ? " picked" : ""}`);
      row.dataset.name = name;
      const who = el("button", "friends-name", name); who.type = "button";
      who.onclick = () => { this.picked = this.picked === name ? null : name; this.adding = false; this.dirty = true; this.draw(); };
      row.append(who, el("span", "friends-dot"));
      list.append(row);
    }
    const addB = el("button", "friends-addbtn"); addB.type = "button"; addB.title = W.addTip; addB.setAttribute("aria-label", W.addTip);
    addB.onclick = () => { this.adding = !this.adding; this.picked = null; this.draw(); };
    const box = el("div", "friends-box");
    box.append(list, addB);
    box.hidden = !!this.min;
    const parts = [head, box];
    // a name's menu beside the list (the desktop's), or the Add New VIP box
    if (this.picked && !this.min) {
      const name = this.picked, menu = el("div", "friends-menu");
      const mh = el("div", "friends-menu-head");
      mh.append(el("span", "friends-menu-title og-outline", name), closeX(() => { this.picked = null; this.draw(); }, { cls: "friends-menu-x" }));
      menu.append(mh,
        btn(fill(W.message, name), () => { this.do(openChatTabRequest(name)); this.picked = null; this.draw(); }, "friends-message"),
        btn(W.copy, () => { globalThis.navigator?.clipboard?.writeText(name).catch(() => {}); this.picked = null; this.draw(); }, "friends-copy"),
        ...(this.report ? [btn(W.report, () => { this.report(name); this.picked = null; this.draw(); }, "friends-report")] : []),
        btn(W.remove, () => this.remove(name), "friends-remove"));
      parts.push(menu);
    } else if (this.adding && !this.min) {
      const form = el("form", "friends-add");
      const fh = el("div", "friends-menu-head");
      fh.append(el("span", "friends-menu-title og-outline", W.addTitle), closeX(() => { this.adding = false; this.draw(); }, { cls: "friends-add-x" }));
      const input = el("input", "og-input"); input.name = "name"; input.placeholder = W.name; input.autocomplete = "off";
      const field = el("div", "og-field"); field.append(input);
      const go = el("button", "og-btn og-btn-small", W.add); go.type = "submit";
      form.append(fh, field, go);
      form.onsubmit = (ev) => { ev.preventDefault(); this.add(input.value); input.value = ""; this.adding = false; this.draw(); };
      parts.push(form);
      setTimeout(() => input.focus?.(), 0);
    }
    this.el.replaceChildren(...parts);
  }
}
