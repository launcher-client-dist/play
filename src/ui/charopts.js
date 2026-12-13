// The stats window's character options, as the desktop's: the PvP status line (its description on hover, a tap on a phone),
// and the buttons under the stats: swap the PvP mode (a confirm with the rules and the PvP Swaps left; PvPToggle, 53, no
// body). With no charge left the confirm still opens ("PvP Swaps Left: 0"); its Yes then sends nothing and says so ("You
// don't have any PvP Swap charges"), as the desktop does. The server
// answers with its own messages (the swap done, the wait before turning it off, the level needed) and the conditions.
// "Reset Your Stats.": the same confirm with the Stat Resets left, then the reset (UpdateStats' tag 43 from the page, u8 1:
// the stats; the server answers "You have reset your stat points." or why not, and new stats); no charge: Yes says so.
// "Open Deathlist": the "Deaths" window, filled by the server's DeathList (75; the page asks with an empty 75 when it opens,
// as the desktop does): per death "You died by a Rat." (the monster's description in the page's language) or "Died to:
// <player> (PVP)", then "Killed at level N | date";
// none: "Zero Deaths!".
// Words: the desktop's own tables (pt, en, es), its colour marks <#RRGGBB>...</color> kept.
import { deathSymbolEl } from "./portrait.js";
import { Writer } from "../net/bytes.js";
import { pvpOn } from "../world/houses.js";
import { registerServer } from "../net/records.js";
import { MONSTER_DESC } from "../world/actors.data.js";
import { closeX } from "./closex.js";

export const TAG_PVP_TOGGLE = 53;
export const pvpToggle = () => [TAG_PVP_TOGGLE, new Writer().done()];
// the account items a button spends (the account's charges: EnterGame's and UpdateAccountItems' list)
export const PVP_SWAP_ITEM = 1, STAT_RESET_ITEM = 4;
export const TAG_RESET = 43, RESET_STATS = 1;
export const resetStats = () => [TAG_RESET, new Writer().u8(RESET_STATS).done()];
export const chargesOf = (items, type) => (items || []).find(([t]) => t === type)?.[1] || 0;

// ---- the death list: DeathList (75): u8 n, n x (string killer, i64 when (.NET ticks of the server's clock), u16 level),
// newest first; the page's request is the same tag with no body
export const TAG_DEATH_LIST = 75;
export const deathListRequest = () => [TAG_DEATH_LIST, new Writer().done()];
registerServer(TAG_DEATH_LIST, (r) => {
  const deaths = [];
  for (let n = r.u8(); n > 0; n--) deaths.push({ killer: r.pstr(), ticks: r.i64(), level: r.u16() });
  return { type: "DeathList", deaths };
});
const TICKS_AT_1970 = 621355968000000000n;
// the ticks as the server's wall clock (its date and time as written, no zone moved), in the page language's order
export function deathDate(ticks, lang = "en") {
  const t = BigInt.asUintN(62, BigInt(ticks));   // (the top two bits: the kind of date, not the time)
  const d = new Date(Number((t - TICKS_AT_1970) / 10000n));
  const p2 = (n) => String(n).padStart(2, "0");
  const [Y, M, D, h, m, s] = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
  if (lang === "en") return `${M}/${D}/${Y} ${h % 12 || 12}:${p2(m)}:${p2(s)} ${h < 12 ? "AM" : "PM"}`;
  return `${p2(D)}/${p2(M)}/${Y} ${p2(h)}:${p2(m)}:${p2(s)}`;
}
// a death's two lines, as the desktop writes them
export function deathLines(W, death, lang = "en") {
  const desc = MONSTER_DESC.get(death.killer);
  const first = desc ? fill(W.diedBy, desc[{ en: 0, pt: 1, es: 2 }[lang] ?? 0]) : fill(W.diedTo, death.killer);
  return [first, fill(W.killedAt, death.level, deathDate(death.ticks, lang))];
}

export const CHAR_WORDS = {
  pt: { pvpOn: "Status PVP: LIGADO", pvpOff: "Status PVP: DESL.", pvpOnDesc: "<#F5A097>Você tem PVP ativado.</color>\nVocê pode atacar e ser atacado por outros jogadores marcados.\nVocê ganha 5% mais Experiência.\nVocê perde 5% de sua Experiência total ao morrer.\nVocê perde todos os seus contêineres ao morrer.\nVocê pode perder um item aleatório com 15% de chance cada.\n<#F5A097>Você não perderá nada se estiver usando um Amuleto Abençoado.", pvpOffDesc: "<#9CDB43>Você tem PVP desativado.</color>\nVocê não pode atacar ou ser atacado por outros jogadores.\nVocê ganha Experiência normal.\nVocê perde 10% de sua Experiência total ao morrer.\nVocê não perde contêineres ao morrer.\nVocê não pode perder um item aleatório ao morrer.\n<#F5A097>Você não perderá nada se estiver usando um Amuleto Abençoado.", askPvp: "Tem certeza de que deseja mudar seu modo PvP?", onTitle: "<#F5A097>Seu Modo PVP está atualmente ATIVADO</color>", offTitle: "<#9CDB43>Seu Modo PVP está atualmente DESATIVADO.</color>", toOffDesc: "Não atacará nem será atacado por outros jogadores.\nGanhará Experiência normal.\nPerderá 10% de sua Experiência total ao morrer.\nNão perderá nenhum recipiente ao morrer.\nNão perderá nenhum item aleatório ao morrer.", toOnDesc: "Poderá atacar e ser atacado por outros jogadores marcados.\nGanhará 5% mais Experiência.\nPerderá 5% de sua Experiência total ao morrer.\nPerderá todos os seus recipientes ao morrer.\nPoderá perder um item aleatório com 15% de chance cada.\nVocê só poderá desligar depois de 1 dia.", bySwapping: "\n{0}\nAo trocar, você:\n{1}", willSpend: "{0}\n\nIsso gastará <#FFD541>1 {1}.</color>\n-\n<#F5A097>{2}s Restantes: {3}</color>", noCharges: "Você não tem nenhuma carga de <#FFD541>{0}</color>", pvpSwap: "Troca de PvP", statReset: "Reiniciar Atributos", askReset: "Tem certeza de que deseja resetar seus atributos?", resetStats: "Redefinir Seus Atributos.", swapPvp: "Trocar seu Modo PvP.", openDeaths: "Abrir Lista de Mortes", deaths: "Mortes", zeroDeaths: "Zero Mortes!", diedBy: "Você morreu por {0}", diedTo: "Morreu para: {0} (PVP)", killedAt: "Morto no nível {0} | {1}", noDeathsLine: "Você não tem mortes neste personagem.", yes: "Sim", no: "Não" },
  en: { pvpOn: "PVP Status: ON", pvpOff: "PVP Status: OFF", pvpOnDesc: "<#F5A097>You have PVP enabled.</color>\nYou can attack and be attacked by other skulled players.\nYou gain 5% more Experience.\nYou lose 5% of your total Experience on death.\nYou lose all your containers on death.\nYou may lose a random item with 15% chance each.\n<#F5A097>You will not lose anything if wearing a Blessed Amulet.", pvpOffDesc: "<#9CDB43>You have PVP disabled.</color>\nYou cannot attack or be attacked by other players.\nYou gain normal Experience.\nYou lose 10% of your total Experience on death.\nYou do not lose any containers on death.\nYou cannot lose a random item on death.\n<#F5A097>You will not lose anything if wearing a Blessed Amulet.", askPvp: "Are you sure you want to change your PvP mode?", onTitle: "<#F5A097>Your PVP Mode is currently ON</color>", offTitle: "<#9CDB43>Your PVP Mode is currently OFF.</color>", toOffDesc: "Will not attack or be attacked by other players.\nWill gain normal Experience.\nWill lose 10% of your total Experience on death.\nWill not lose any items on death.", toOnDesc: "Will be able to attack and be attacked by other skulled players.\nWill gain 5% more Experience.\nWill lose only 5% of your total Experience on death.\nWill lose all your containers on death.\nMay lose a random item with 15% chance each if you attack another player.\nYou won't be able to turn it off for 1 day.", bySwapping: "\n{0}\nBy swapping, you:\n{1}", willSpend: "{0}\n\nThis will spend <#FFD541>1 {1}.</color>\n-\n<#F5A097>{2}s Left: {3}</color>", noCharges: "You don't have any <#FFD541>{0}</color> charges", pvpSwap: "PvP Swap", statReset: "Stat Reset", askReset: "Are you sure you want to reset your stats?", resetStats: "Reset Your Stats.", swapPvp: "Swap your PvP Mode.", openDeaths: "Open Deathlist", deaths: "Deaths", zeroDeaths: "Zero Deaths!", diedBy: "You died by {0}", diedTo: "Died to: {0} (PVP)", killedAt: "Killed at level {0} | {1}", noDeathsLine: "You have no deaths on this character.", yes: "Yes", no: "No" },
  es: { pvpOn: "Estado de PVP: ON", pvpOff: "Estado de PVP: OFF", pvpOnDesc: "<#F5A097>Tienes el PVP activado.</color>\nPuedes atacar y ser atacado por otros jugadores con calavera.\nGanas un 5% más de Experiencia.\nPierdes el 5% de tu Experiencia total al morir.\nPierdes todos tus contenedores al morir.\nPuedes perder un objeto al azar con un 15% de probabilidad cada uno.\n<#F5A097>No perderás nada si llevas un Amuleto Bendito.", pvpOffDesc: "<#9CDB43>Tienes el PVP desactivado.</color>\nNo puedes atacar ni ser atacado por otros jugadores.\nGanas Experiencia normal.\nPierdes el 10% de tu Experiencia total al morir.\nNo pierdes ningún contenedor al morir.\nNo puedes perder un objeto al azar al morir.\n<#F5A097>No perderás nada si llevas un Amuleto Bendito.", askPvp: "¿Seguro que quieres cambiar tu modo PvP?", onTitle: "<#F5A097>Tu Modo PVP está actualmente ACTIVADO</color>", offTitle: "<#9CDB43>Tu Modo PVP está actualmente DESACTIVADO.</color>", toOffDesc: "No atacarás ni serás atacado por otros jugadores.\nGanarás Experiencia normal.\nPerderás el 10% de tu Experiencia total al morir.\nNo perderás ningún objeto al morir.", toOnDesc: "Podrás atacar y ser atacado por otros jugadores con calavera.\nGanarás un 5% más de Experiencia.\nPerderás solo el 5% de tu Experiencia total al morir.\nPerderás todos tus contenedores al morir.\nPuedes perder un objeto al azar con un 15% de probabilidad cada uno si atacas a otro jugador.\nNo podrás desactivarlo durante 1 día.", bySwapping: "\n{0}\nAl cambiar, tú:\n{1}", willSpend: "{0}\n\nEsto gastará <#FFD541>1 {1}.</color>\n-\n<#F5A097>{2} restantes: {3}</color>", noCharges: "No tienes cargas de <#FFD541>{0}</color>", pvpSwap: "Cambio de PvP", statReset: "Reinicio de Atributos", askReset: "¿Seguro que quieres reiniciar tus atributos?", resetStats: "Reinicia Tus Atributos.", swapPvp: "Cambia tu Modo PvP.", openDeaths: "Abrir Muertes", deaths: "Muertes", zeroDeaths: "¡Cero muertes!", diedBy: "Moriste por {0}", diedTo: "Muerto por: {0} (PVP)", killedAt: "Muerto en el nivel {0} | {1}", noDeathsLine: "No tienes muertes en este personaje.", yes: "Sí", no: "No" },
  zh: { pvpOn: "PvP状态：开", pvpOff: "PvP状态：关", pvpOnDesc: "<#F5A097>你已开启PvP。</color>\n你可以攻击其他红名玩家，也会被其攻击。\n你获得的经验增加5%。\n死亡时你会损失总经验的5%。\n死亡时你会失去所有容器。\n每件物品有15%的几率随机掉落。\n<#F5A097>佩戴 Blessed Amulet 时，你不会损失任何东西。", pvpOffDesc: "<#9CDB43>你已关闭PvP。</color>\n你不能攻击其他玩家，也不会被其攻击。\n你获得正常经验。\n死亡时你会损失总经验的10%。\n死亡时你不会失去任何容器。\n死亡时不会随机掉落物品。\n<#F5A097>佩戴 Blessed Amulet 时，你不会损失任何东西。", askPvp: "确定要切换PvP模式吗？", onTitle: "<#F5A097>你当前的PvP模式为开启</color>", offTitle: "<#9CDB43>你当前的PvP模式为关闭。</color>", toOffDesc: "将无法攻击其他红名玩家，也不会被其攻击。\n将获得正常经验。\n死亡时将损失总经验的10%。\n死亡时不会掉落任何物品。", toOnDesc: "将可以攻击其他红名玩家，也会被其攻击。\n将多获得5%经验。\n死亡时仅损失总经验的5%。\n死亡时将失去所有容器。\n若你攻击了其他玩家，每件物品有15%的几率随机掉落。\n你将在1天内无法再次关闭。", bySwapping: "\n{0}\n切换后，你将：\n{1}", willSpend: "{0}\n\n这将消耗<#FFD541>1{1}。</color>\n-\n<#F5A097>{2}剩余：{3}</color>", noCharges: "你没有任何<#FFD541>{0}</color>次数", pvpSwap: "PvP切换", statReset: "属性重置", askReset: "确定要重置属性吗？", resetStats: "重置你的属性。", swapPvp: "切换你的PvP模式。", openDeaths: "打开死亡记录", deaths: "死亡记录", zeroDeaths: "零死亡！", diedBy: "你死于{0}", diedTo: "死于：{0}（PvP）", killedAt: "等级{0}时被击杀 | {1}", noDeathsLine: "这个角色没有死亡记录。", yes: "是", no: "否" },
};

export const charWords = (lang) => CHAR_WORDS[lang] || CHAR_WORDS.en;
// "{0} ... {1}" filled in order
export const fill = (t, ...v) => String(t ?? "").replace(/\{(\d+)\}/g, (_, i) => String(v[+i] ?? ""));
// the swap's question: the ask, the current mode's title, then what the other mode brings
export function swapText(W, on) {
  return `${W.askPvp}${fill(W.bySwapping, on ? W.onTitle : W.offTitle, on ? W.toOffDesc : W.toOnDesc)}`;
}
// the spend lines under a question ("This will spend 1 PvP Swap." / "PvP Swaps Left: N")
export const spendText = (W, ask, what, left) => fill(W.willSpend, ask, what, what, left);

// a text with the desktop's colour marks and line breaks -> DOM nodes (spans in their colour)
export function rich(text) {
  const frag = document.createDocumentFragment();
  const re = /<#([0-9a-fA-F]{6})>|<\/color>/g;
  let at = 0, color = null, m;
  const put = (s) => {
    s.split("\n").forEach((part, i) => {
      if (i) frag.append(document.createElement("br"));
      if (!part) return;
      const span = document.createElement("span");
      span.textContent = part;
      if (color) span.style.color = `#${color}`;
      frag.append(span);
    });
  };
  while ((m = re.exec(text))) { put(text.slice(at, m.index)); color = m[1] || null; at = re.lastIndex; }
  put(text.slice(at));
  return frag;
}
export const plain = (text) => String(text ?? "").replace(/<#[0-9a-fA-F]{6}>|<\/color>/g, "");

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export class CharOptions {
  // root: the world's element; s: the GameSession; say(text): the page's short notice
  constructor(root, s, { lang = "pt", ui = null, say = () => {}, send = (recs) => s.conn.send(recs) } = {}) {
    Object.assign(this, { root, s, say, send, lang, ui });
    this.W = charWords(lang);
    this.sent = [];
    this.dialog = null;
    this.tipOpen = false;   // the PvP line's description shown (kept while the window redraws)
    this.deathsEl = null;   // the "Deaths" window, while open
    s.world.on?.((rec) => { if (rec.type === "DeathList" && this.deathsEl) this.drawDeaths(rec.deaths); });
  }
  items() { return this.s.world.me?.accountItems || []; }
  pvp() { return pvpOn(this.s.world.me?.conditions); }

  // the PvP status line of the stats: "PVP Status: ON/OFF", its description on hover (the desktop's tooltip) or a tap
  pvpRow() {
    const on = this.pvp(), W = this.W;
    const row = el("div", "stats-row stats-pvp");
    row.dataset.stat = "pvp";
    const name = el("span", "stats-name");
    const sym = this.ui?.icon?.("buttons", on ? "pvpOn" : "pvpOff");   // (the desktop's skull of the line, on or off)
    if (sym) { sym.classList.add("stats-pvp-symbol"); name.append(sym); }
    name.append(rich(on ? W.pvpOn : W.pvpOff));
    row.title = plain(on ? W.pvpOnDesc : W.pvpOffDesc);
    const tip = el("div", "stats-pvp-tip og-tipbox");
    tip.append(rich(on ? W.pvpOnDesc : W.pvpOffDesc));
    tip.hidden = !this.tipOpen;
    row.addEventListener("click", () => { this.tipOpen = !this.tipOpen; tip.hidden = !this.tipOpen; });
    row.append(name, el("span", ""), el("span", ""), tip);
    return row;
  }
  // the buttons under the stats: the desktop's icons, their names as the tooltip (an assets site without the icons: the
  // names written on the buttons)
  foot() {
    const bar = el("div", "stats-foot");
    const button = (cls, icon, word, fn) => {
      const pic = this.ui?.icon?.("buttons", icon);
      const b = el("button", pic ? `stats-iconbtn ${cls}` : `og-btn og-btn-small ${cls}`, pic ? null : plain(word));
      b.type = "button";
      if (pic) { b.append(pic); b.title = plain(word); b.setAttribute("aria-label", plain(word)); }
      b.onclick = fn;
      bar.append(b);
    };
    button("stats-deaths", "deathList", this.W.openDeaths, () => this.openDeaths());
    button("stats-reset", "resetStats", this.W.resetStats, () => this.askReset());
    button("stats-swap", "swapPvp", this.W.swapPvp, () => this.askSwap());
    return bar;
  }

  // ---- the PvP swap
  askSwap() {
    const W = this.W, left = chargesOf(this.items(), PVP_SWAP_ITEM);
    this.confirm(spendText(W, swapText(W, this.pvp()), W.pvpSwap, left), () => this.spend(PVP_SWAP_ITEM, W.pvpSwap, pvpToggle()));
    return true;
  }

  // ---- the stats reset
  askReset() {
    const W = this.W, left = chargesOf(this.items(), STAT_RESET_ITEM);
    this.confirm(spendText(W, W.askReset, W.statReset, left), () => this.spend(STAT_RESET_ITEM, W.statReset, resetStats()));
    return true;
  }

  // ---- the death list
  openDeaths() {
    this.closeDeaths();
    const win = el("div", "deaths-panel og-panel");
    win.setAttribute("role", "dialog");
    const head = el("div", "deaths-head");
    const x = closeX(() => this.closeDeaths(), { cls: "deaths-x", title: this.W.no });
    head.append(el("span", "deaths-title og-outline", plain(this.W.deaths)), x);
    this.deathsList = el("div", "deaths-list og-well");
    win.append(head, this.deathsList);
    this.root.append(win);
    this.deathsEl = win;
    const r = deathListRequest();
    this.sent.push(r);
    this.send([r]);
  }
  closeDeaths() { this.deathsEl?.remove(); this.deathsEl = null; }
  drawDeaths(deaths) {
    const rows = deaths.length
      ? deaths.map((d) => deathLines(this.W, d, this.lang))
      : [[this.W.zeroDeaths, this.W.noDeathsLine]];
    this.deathsList.replaceChildren(...rows.map(([a, b], i) => {
      const row = el("div", `deaths-row${deaths.length ? "" : " none"}`);
      row.dataset.index = String(i);
      // the desktop's picture left of the lines: the killer's, a player killer's skull, or the no-deaths symbol
      const pic = deathSymbolEl(this.ui, deaths[i]?.killer, !deaths.length);
      const text = [el("div", "deaths-first", a), el("div", "deaths-second", b)];
      if (pic) { row.classList.add("has-face"); pic.classList.add("deaths-symbol"); const t = el("div", "deaths-text"); t.append(...text); row.append(pic, t); } else row.append(...text);
      return row;
    }));
  }

  // a confirm's Yes: the request when the account holds a charge, else the desktop's line and nothing sent
  spend(item, what, rec) {
    if (chargesOf(this.items(), item) <= 0) { this.say(plain(fill(this.W.noCharges, what))); return null; }
    this.sent.push(rec);
    this.send([rec]);
    return rec;
  }

  // the desktop's confirm: the text (its colours), Yes / No
  confirm(text, yes) {
    this.close();
    const veil = el("div", "co-veil");
    const box = el("div", "co-dlg og-panel");
    box.setAttribute("role", "dialog");
    const body = el("div", "co-text");
    body.append(rich(text));
    const row = el("div", "co-buttons");
    const y = el("button", "og-btn og-btn-gold co-yes", this.W.yes); y.type = "button";
    const n = el("button", "og-btn co-no", this.W.no); n.type = "button";
    y.onclick = () => { this.close(); yes(); };
    n.onclick = () => this.close();
    row.append(y, n);
    box.append(body, row);
    veil.append(box);
    veil.addEventListener("pointerdown", (ev) => { if (ev.target === veil) this.close(); });
    this.root.append(veil);
    this.dialog = veil;
    y.focus?.();
  }
  close() { this.dialog?.remove(); this.dialog = null; }
}
