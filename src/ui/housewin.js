// The house's window (the desktop's sign window): the name and the description, who rents it and until when, and the
// buttons the viewer's state allows: Rent (a vacant house; costs the price in gold and one House Voucher), Renew and Leave
// (the owner; a guest may renew too), and for the owner the guests (add by name, remove). Rent and Leave ask first
// ("Confirm" / "Cancel"). It opens on the server's HouseInfo (the answer to a look at a sign, and to every request) and
// asks the owner's guest list when it opens (HouseGuest List: the answer is Message 145). The bytes are the server's codec's.
import { rentHouse, renewHouseRent, leaveHouseRent, houseGuest, GUEST, MSG } from "../net/houserecs.js";
import { stateOf, actionsOf, missingOf, daysLeft, stamp, guestName, guestsOf, signOf, inReach, familyCheck, FAMILY_MAX, pvpOn } from "../world/houses.js";

import { wordsFor } from "./words.js";
import { makeFilter, sorryText } from "../world/bannedwords.js";
import { closeX } from "./closex.js";
export const WORDS = {
  pt: { close: "Fechar", free: "Livre", rentedBy: "Alugada por", you: "Você é o inquilino", guestOf: "Você é convidado desta casa", price: "Aluguel",
    gold: "ouro", voucher: "Voucher de Casa", days: "dias", times: "Já foi alugada", timesUnit: "vez(es)", paidUntil: "Pago até", left: "faltam",
    lastBy: "Último pagamento por", rentedAt: "Alugada em", family: "Família", rent: "Alugar", renew: "Renovar", leave: "Sair da casa",
    confirmRent: "Alugar por {price} ouro e 1 Voucher de Casa ({days} dias)?", confirmLeave: "Sair da casa? Os itens dentro vão para o seu depósito.",
    confirm: "Confirmar", cancel: "Cancelar", missingGold: "Falta ouro", missingVoucher: "Falta um Voucher de Casa", missingBoth: "Falta ouro e um Voucher de Casa",
    renewWindow: "Renovação aberta a partir de", renewOpen: "Renovação aberta", guests: "Convidados", noGuests: "Nenhum convidado.", invite: "Convidar",
    familyLabel: "Nome da família", familySet: "Definir", familyRemove: "Remover nome", familyEmpty: "Digite um nome", 
     familyNoPvp: "You need PvP Enabled to do that.", familyNoVoucher: "Precisa de um Voucher de Casa", familyNone: "Sem nome de família.",
    confirmFamily: "Você está definindo seu nome de família como: [{name}] Isso gastará um Voucher de Casa, tem certeza?", confirmFamilyRemove: "Você está removendo seu nome de família desta casa. Tem certeza?",
    name: "Nome do personagem", remove: "Remover" },
  en: { close: "Close", free: "Vacant", rentedBy: "Rented by", you: "You rent this house", guestOf: "You are a guest of this house", price: "Rent",
    gold: "gold", voucher: "House Voucher", days: "days", times: "Rented", timesUnit: "time(s)", paidUntil: "Paid until", left: "left",
    lastBy: "Last payment by", rentedAt: "Rented on", family: "Family", rent: "Rent", renew: "Renew", leave: "Leave house",
    confirmRent: "Rent for {price} gold and 1 House Voucher ({days} days)?", confirmLeave: "Leave the house? The items inside go to your depot.",
    confirm: "Confirm", cancel: "Cancel", missingGold: "Not enough gold", missingVoucher: "You need a House Voucher", missingBoth: "You need gold and a House Voucher",
    renewWindow: "Renewal opens", renewOpen: "Renewal is open", guests: "Guests", noGuests: "No guests.", invite: "Invite",
    familyLabel: "Family name", familySet: "Set", familyRemove: "Remove name", familyEmpty: "Type a name", 
     familyNoPvp: "You need PvP Enabled to do that.", familyNoVoucher: "You need a House Voucher", familyNone: "No family name.",
    confirmFamily: "You are setting your family name to: [{name}] This will spend a House Voucher, are you sure?", confirmFamilyRemove: "You are removing your family name from this house. Are you sure?",
    name: "Character name", remove: "Remove" },
  es: { close: "Cerrar", free: "Libre", rentedBy: "Alquilada por", you: "Eres el inquilino", guestOf: "Eres invitado de esta casa", price: "Alquiler",
    gold: "oro", voucher: "Vale de Casa", days: "días", times: "Alquilada", timesUnit: "vez/veces", paidUntil: "Pagada hasta", left: "faltan",
    lastBy: "Último pago de", rentedAt: "Alquilada el", family: "Familia", rent: "Alquilar", renew: "Renovar", leave: "Dejar la casa",
    confirmRent: "¿Alquilar por {price} de oro y 1 Vale de Casa ({days} días)?", confirmLeave: "¿Dejar la casa? Los objetos de adentro van a tu depósito.",
    confirm: "Confirmar", cancel: "Cancelar", missingGold: "Falta oro", missingVoucher: "Falta un Vale de Casa", missingBoth: "Faltan oro y un Vale de Casa",
    renewWindow: "La renovación abre el", renewOpen: "Renovación abierta", guests: "Invitados", noGuests: "Sin invitados.", invite: "Invitar",
    familyLabel: "Nombre de la familia", familySet: "Definir", familyRemove: "Quitar nombre", familyEmpty: "Escribe un nombre", 
     familyNoPvp: "You need PvP Enabled to do that.", familyNoVoucher: "Necesitas un Vale de Casa", familyNone: "Sin nombre de familia.",
    confirmFamily: "Estás definiendo el nombre de tu familia como: [{name}] Esto gastará un Vale de Casa, ¿seguro?", confirmFamilyRemove: "Estás quitando el nombre de familia de esta casa. ¿Seguro?",
    name: "Nombre del personaje", remove: "Quitar" },
  zh: { close: "关闭", free: "空置", rentedBy: "租户", you: "你租下了这间房屋", guestOf: "你是这间房屋的客人", price: "租金",
    gold: "金币", voucher: "房屋租券", days: "天", times: "租用次数", timesUnit: "次", paidUntil: "已付至", left: "剩余",
    lastBy: "最近付款人", rentedAt: "租用日期", family: "家族", rent: "租下", renew: "续租", leave: "离开房屋",
    confirmRent: "花费 {price} 金币和 1 张房屋租券租用（{days} 天）？", confirmLeave: "离开房屋？屋内的物品会送入你的仓库。",
    confirm: "确认", cancel: "取消", missingGold: "金币不足", missingVoucher: "你需要一张房屋租券", missingBoth: "你需要金币和一张房屋租券",
    renewWindow: "续租开放时间", renewOpen: "续租已开放", guests: "客人", noGuests: "没有客人。", invite: "邀请",
    familyLabel: "家族名称", familySet: "设置", familyRemove: "移除名称", familyEmpty: "输入一个名称",
    familyNoPvp: "你需要开启PvP才能这样做。", familyNoVoucher: "你需要一张房屋租券", familyNone: "没有家族名称。",
    confirmFamily: "你将把家族名称设为：[{name}] 这会消耗一张房屋租券，确定吗？", confirmFamilyRemove: "你正在移除这间房屋的家族名称。确定吗？",
    name: "角色名称", remove: "移除" },
};

export const CLOSE_FAR = 8;   // the window closes when we walk this far from its sign (cells)

export class HouseWindow {
  // root: the world's element; s: the GameSession
  constructor(root, s, { lang = "pt", words = null, send = (recs) => s.conn.send(recs), now = () => Date.now() } = {}) {
    Object.assign(this, { root, s, send, now });
    this.W = wordsFor(WORDS, lang);
    this.lang = lang;
    this.setBannedWords(words);
    this.sent = [];
    this.info = null;     // the last HouseInfo
    this.guests = [];     // the owner's guest list (Message 145)
    this.confirm = null;  // "rent" | "leave" | "family" | "family-remove" while the window asks first
    this.draft = "";      // the family field's text (kept over redraws)
    this.famNotice = "";  // the refusal's text after a banned word cleared the field
    this.pendingFamily = "";
    this.el = document.createElement("div");
    this.el.className = "house-panel og-panel";
    this.el.hidden = true;
    root.append(this.el);
    s.world.on((rec) => this.read(rec));
  }
  // the banned-word lists (the ui data's bannedwords.json; null = no filter); also the tests' hook (an invented list)
  setBannedWords(doc) { this.words = doc || null; this.banned = makeFilter(doc); }
  get open() { return !this.el.hidden; }

  // a record from the server: HouseInfo opens (or refreshes) the window; Message 145 is the guest list
  read(rec) {
    if (rec.type === "EnterGame") { this.close(); return; }
    if (rec.type === "HouseInfo") {
      const again = this.info && this.info.id === rec.id;
      if (again && (rec.rented !== this.info.rented || rec.owner !== this.info.owner || rec.family !== this.info.family)) { this.confirm = null; this.draft = ""; }   // (a rent, a leave or a family went through)
      this.info = rec;
      if (!again) { this.guests = []; this.confirm = null; this.draft = ""; }
      this.el.hidden = false;
      if (rec.owner && !again) this.do(houseGuest(rec.id, GUEST.list));
      this.draw();
    } else if (rec.type === "ConditionFlags" && this.open && rec.entityId === this.s.world.meId) {
      this.draw();   // (PvP switched: the family buttons follow)
    } else if (rec.type === "Message" && rec.kind === MSG.guests && this.open) {
      this.guests = guestsOf(rec);
      this.draw();
    }
  }
  do(rec) { this.sent.push(rec); this.send([rec]); }
  close() { this.el.hidden = true; this.info = null; this.confirm = null; this.guests = []; this.draft = ""; this.famNotice = ""; }

  rent() { this.confirm = "rent"; this.draw(); }
  leave() { this.confirm = "leave"; this.draw(); }
  cancel() { this.confirm = null; this.draw(); }
  // the confirmed request (the server answers with a Message and a fresh HouseInfo)
  confirmed() {
    const id = this.info?.id;
    if (id == null || !this.confirm) return;
    if (this.confirm === "family") this.do(houseGuest(id, GUEST.family, this.pendingFamily));
    else if (this.confirm === "family-remove") this.do(houseGuest(id, GUEST.family, ""));
    else this.do(this.confirm === "rent" ? rentHouse(id) : leaveHouseRent(id));
    this.confirm = null;
    this.draw();
  }
  // the family name: asks first (it spends a voucher); removing it costs nothing but asks too
  pvp() { return pvpOn(this.s.world.me?.conditions); }
  // the desktop checks the banned words first (before PvP): a hit clears the field and says "Sorry, not possible."
  setFamily(typed) {
    if (this.banned && this.banned(typed)) { this.draft = ""; this.famNotice = sorryText(this.words, this.lang); this.draw(); return; }
    this.famNotice = "";
    const c = this.info && familyCheck(this.info, typed, this.pvp()); if (c?.ok) { this.pendingFamily = c.name; this.confirm = "family"; this.draw(); } }
  removeFamily() { if (this.info?.family && this.pvp()) { this.confirm = "family-remove"; this.draw(); } }
  renew() { if (this.info) this.do(renewHouseRent(this.info.id)); }
  invite(typed) { const n = guestName(typed); if (this.info && n) this.do(houseGuest(this.info.id, GUEST.invite, n)); }
  kick(name) { if (this.info) this.do(houseGuest(this.info.id, GUEST.kick, guestName(name))); }

  // each frame: the window closes when we walk away from its sign
  tick() {
    if (!this.open || !this.info) return;
    const sign = signOf(this.info.id), me = this.s.walker.predicted() || this.s.world.pos;
    if (sign && me && !inReach(me, sign, CLOSE_FAR)) this.close();
  }

  draw() {
    const i = this.info;
    if (!i || !this.open) return;
    const W = this.W, st = stateOf(i), act = actionsOf(i);
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const btn = (label, fn, cls = "", disabled = false) => { const b = el("button", `og-btn og-btn-small ${cls}`, label); b.type = "button"; b.onclick = fn; b.disabled = disabled; return b; };
    const row = (k, v, cls = "") => { const r = el("div", `house-row ${cls}`); r.append(el("span", "house-k", k), el("span", "house-v", v)); return r; };
    const head = el("div", "house-head");
    head.append(el("span", "house-title", i.name), closeX(() => this.close(), { cls: "house-close", title: W.close }));
    const body = el("div", "house-body");
    if (i.description) body.append(el("div", "house-desc", i.description));
    const status = el("div", `house-status house-${st}`);
    if (st === "free") {
      status.append(el("div", "house-state", W.free));
      body.append(status);
      body.append(row(W.price, `${i.price} ${W.gold} + 1 ${W.voucher} / ${i.days} ${W.days}`, "house-price"), row(W.times, `${i.timesRented} ${W.timesUnit}`));
    } else {
      status.append(el("div", "house-state", st === "mine" ? W.you : st === "guest" ? W.guestOf : `${W.rentedBy} ${i.tenant}`));
      body.append(status);
      if (i.family) body.append(row(W.family, i.family));
      if (st !== "taken") {
        const left = daysLeft(i.paidUntil, this.now());
        body.append(row(W.price, `${i.price} ${W.gold} + 1 ${W.voucher} / ${i.days} ${W.days}`, "house-price"),
          row(W.paidUntil, `${stamp(i.paidUntil)}${left != null ? ` (${W.left} ${left} ${W.days})` : ""}`, "house-until"),
          row(W.lastBy, i.lastPaymentBy), row(W.rentedAt, stamp(i.rentedAt)));
        body.append(el("div", "house-window", i.canRenew ? W.renewOpen : `${W.renewWindow} ${stamp(i.renewFrom)}`));
      }
    }
    // the buttons, or the question
    const acts = el("div", "house-acts");
    if (this.confirm) {
      const q = this.confirm === "rent" ? W.confirmRent.replace("{price}", i.price).replace("{days}", i.days) : this.confirm === "family" ? W.confirmFamily.replace("{name}", this.pendingFamily)
        : this.confirm === "family-remove" ? W.confirmFamilyRemove : W.confirmLeave;
      acts.append(el("div", "house-ask", q),
        btn(W.confirm, () => this.confirmed(), "house-yes"), btn(W.cancel, () => this.cancel(), "house-no"));
    } else {
      if (act.rent) {
        const miss = missingOf(i);
        acts.append(btn(W.rent, () => this.rent(), "house-rent", !!miss));
        if (miss) acts.append(el("div", "house-miss", miss === "gold" ? W.missingGold : miss === "voucher" ? W.missingVoucher : W.missingBoth));
      }
      if (act.renew) acts.append(btn(W.renew, () => this.renew(), "house-renew", !i.canRenew || !!missingOf(i)));
      if (act.leave) acts.append(btn(W.leave, () => this.leave(), "house-leave"));
    }
    const kids = [head, body, acts];
    if (act.guests && !this.confirm) {
      const box = el("div", "house-guests");
      box.append(el("div", "house-sub", W.guests));
      if (!this.guests.length) box.append(el("div", "house-none", W.noGuests));
      for (const g of this.guests) {
        const r = el("div", "house-guest"); r.dataset.name = g;
        r.append(el("span", "house-gname", g), btn(W.remove, () => this.kick(g), "house-kick"));
        box.append(r);
      }
      const form = el("form", "house-invite");
      const input = el("input"); input.name = "guest"; input.placeholder = W.name; input.autocomplete = "off";
      input.addEventListener("keydown", (ev) => ev.stopPropagation());   // (Enter sends the form, not the chat's global Enter)
      const go = el("button", "og-btn og-btn-small", W.invite); go.type = "submit";
      form.append(input, go);
      form.onsubmit = (ev) => { ev.preventDefault(); this.invite(input.value); input.value = ""; };
      box.append(form);
      kids.push(box);
      // the family name (the owner): the field, Set (greyed with its reason), Remove while one is set
      const fam = el("div", "house-family");
      fam.append(el("div", "house-sub", W.familyLabel));
      if (!i.family) fam.append(el("div", "house-none", W.familyNone));
      const pvp = this.pvp();
      const fform = el("form", "house-invite house-family-form");
      const finput = el("input"); finput.name = "family"; finput.placeholder = W.familyLabel; finput.autocomplete = "off"; finput.maxLength = FAMILY_MAX;
      finput.value = this.draft;
      finput.addEventListener("keydown", (ev) => ev.stopPropagation());
      const fgo = el("button", "og-btn og-btn-small house-family-set", W.familySet); fgo.type = "submit";
      const why = el("div", "house-miss house-family-why");
      const refresh = () => {
        this.draft = finput.value;
        const c = familyCheck(i, finput.value, pvp);
        fgo.disabled = !c.ok;
        why.textContent = c.why === "pvp" ? W.familyNoPvp : c.why === "voucher" ? W.familyNoVoucher : c.why === "empty" ? W.familyEmpty : "";
        why.className = c.why === "empty" ? "house-none house-family-why" : "house-miss house-family-why";
        if (this.famNotice && !finput.value) { why.textContent = this.famNotice; why.className = "house-miss house-family-why"; }   // (the refusal of a banned word)
      };
      finput.addEventListener("input", () => { this.famNotice = ""; refresh(); });
      fform.append(finput, fgo);
      fform.onsubmit = (ev) => { ev.preventDefault(); this.setFamily(finput.value); };
      fam.append(fform, why);
      if (i.family) {
        const rm = btn(W.familyRemove, () => this.removeFamily(), "house-family-remove", !pvp);
        fam.append(rm);
        if (!pvp) rm.title = W.familyNoPvp;
      }
      refresh();
      kids.push(fam);
    }
    this.el.replaceChildren(...kids);
  }
}
