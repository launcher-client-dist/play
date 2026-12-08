// The friends list (the desktop's VIP list, Y): its names with a dot that is green while they are online, from the
// server's list at the login and its answers after (world/social.js). A tap (a click) on a name opens its row's menu, as
// the desktop's: Message (its private tab) and Remove; an Add field takes a name (the desktop's Add Vip). The bytes are
// the desktop's (AddFriendRequest upper-cases the name; RemoveFriend sends it as the list shows it).
import { addFriend, removeFriend } from "../net/socialrecs.js";
import { openChatTabRequest } from "../net/dialogrecs.js";

import { wordsFor } from "./words.js";
import { keys as hotkeys } from "../world/hotkeys.js";
import { closeX } from "./closex.js";
export const WORDS = {
  pt: { title: "Amigos", button: "Amigos (Y)", add: "Adicionar", name: "Nome", message: "Mensagem", remove: "Remover", none: "Nenhum amigo ainda." },
  en: { title: "Friends", button: "Friends (Y)", add: "Add", name: "Name", message: "Message", remove: "Remove", none: "No friends yet." },
  es: { title: "Amigos", button: "Amigos (Y)", add: "Agregar", name: "Nombre", message: "Mensaje", remove: "Quitar", none: "Aún no tienes amigos." },
};

export class FriendsPanel {
  // root: the world's element; toolbar: where its button goes; s: the GameSession; social: world/social.js's
  constructor(root, toolbar, s, social, { lang = "pt", send = (recs) => s.conn.send(recs) } = {}) {
    Object.assign(this, { root, s, social, send });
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
    this.el.className = "friends-panel og-panel";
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
  toggle(on = !this.open) { this.el.hidden = !on; this.picked = null; this.dirty = true; this.draw(); }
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
    const head = el("div", "friends-head");
    head.append(el("span", "friends-title", W.title), closeX(() => this.toggle(false), { cls: "friends-x" }));
    const list = el("div", "friends-list");
    const names = [...this.social.friends].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]));
    if (!names.length) list.append(el("div", "friends-none", W.none));
    for (const [name, online] of names) {
      const row = el("div", `friends-row${online ? " on" : ""}`);
      row.dataset.name = name;
      const who = el("button", "friends-name", name); who.type = "button";
      who.onclick = () => { this.picked = this.picked === name ? null : name; this.dirty = true; this.draw(); };
      row.append(el("span", "friends-dot"), who);
      if (this.picked === name) {
        const acts = el("span", "friends-acts");
        acts.append(btn(W.message, () => this.do(openChatTabRequest(name))), btn(W.remove, () => this.remove(name), "friends-remove"));
        row.append(acts);
      }
      list.append(row);
    }
    const form = el("form", "friends-add");
    const input = el("input"); input.name = "name"; input.placeholder = W.name; input.autocomplete = "off";
    const go = el("button", "og-btn og-btn-small", W.add); go.type = "submit";
    form.append(input, go);
    form.onsubmit = (ev) => { ev.preventDefault(); this.add(input.value); input.value = ""; };
    this.el.replaceChildren(head, list, form);
  }
}
