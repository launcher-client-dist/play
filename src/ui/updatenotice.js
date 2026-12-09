// The "new version" notice (net/update.js has the rules): a small card under the top bar's left end on a computer, a
// slim chip in the top row on a phone. "Atualizar" logs the character out the game's own way and then loads the page
// again in the new build; in a fight the server refuses, the card shows the game's own line and waits for another
// press. "Depois" puts it away. The game stays playable under it; only the last step (the page loading again) covers
// the screen.
import { UpdateFlow, UpdateWatch, pageBuild, reloadUrl, runWatch } from "../net/update.js";
import { wordsFor } from "./words.js";

export const WORDS = {
  pt: { title: "Nova versão do jogo disponível", short: "Nova versão", line: "Atualize para jogar com as novidades. Seu personagem sai do jogo e a página recarrega.",
    later: "Depois", update: "Atualizar", cancel: "Cancelar", again: "Saia do combate e aperte Atualizar de novo.",
    leaving: "Saindo…", leavingLine: "Salvando o personagem e saindo do jogo.", updating: "Atualizando…", updatingLine: "A página recarrega em instantes.",
    noAnswer: "O servidor não respondeu. Tente de novo." },
  en: { title: "A new version of the game is available", short: "New version", line: "Update to play with what is new. Your character leaves the game and the page reloads.",
    later: "Later", update: "Update", cancel: "Cancel", again: "Leave the fight and press Update again.",
    leaving: "Leaving…", leavingLine: "Saving your character and leaving the game.", updating: "Updating…", updatingLine: "The page reloads in a moment.",
    noAnswer: "The server did not answer. Try again." },
  es: { title: "Nueva versión del juego disponible", short: "Nueva versión", line: "Actualiza para jugar con las novedades. Tu personaje sale del juego y la página se recarga.",
    later: "Después", update: "Actualizar", cancel: "Cancelar", again: "Sal del combate y pulsa Actualizar de nuevo.",
    leaving: "Saliendo…", leavingLine: "Guardando tu personaje y saliendo del juego.", updating: "Actualizando…", updatingLine: "La página se recarga en un momento.",
    noAnswer: "El servidor no respondió. Inténtalo de nuevo." },
  zh: { title: "游戏有新版本可用", short: "新版本", line: "更新后即可体验新内容。你的角色将离开游戏，页面会重新加载。",
    later: "稍后", update: "更新", cancel: "取消", again: "请先脱离战斗，再按一次“更新”。",
    leaving: "正在离开……", leavingLine: "正在保存你的角色并离开游戏。", updating: "正在更新……", updatingLine: "页面马上会重新加载。",
    noAnswer: "服务器没有响应。请再试一次。" },
};

// what a state shows: the lines ([class, text]) and the buttons ([key, text, gold])
export function viewOf(state, W, { refusal = "", note = null } = {}) {
  if (state === "offer") return { lines: [...(note && W[note] ? [["warn", W[note]]] : []), ["", W.line]], short: note && W[note] ? W[note] : W.short, buttons: [["later", W.later, false], ["update", W.update, true]] };
  if (state === "refused") return { lines: [["warn", refusal], ["", W.again]], short: refusal, buttons: [["later", W.cancel, false], ["update", W.update, true]] };
  if (state === "leaving") return { lines: [["busy", W.leaving], ["dim", W.leavingLine]], short: W.leaving, buttons: [] };
  if (state === "updating") return { lines: [["busy", W.updating], ["dim", W.updatingLine]], short: W.updating, buttons: [] };
  return null;
}

const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };

export class UpdateNotice {
  // refusal(): the game's line for a Logout refused in a fight; onUpdate / onLater: the buttons
  constructor({ host = document.body, lang = "pt", refusal = () => "", onUpdate, onLater } = {}) {
    Object.assign(this, { host, refusal, onUpdate, onLater });
    this.W = wordsFor(WORDS, lang);
    this.el = null; this.veil = null;
  }
  // the card for a state (null or "hidden": gone)
  render(state, { note = null } = {}) {
    this.el?.remove(); this.veil?.remove(); this.el = this.veil = null;
    const v = viewOf(state, this.W, { refusal: this.refusal() || "", note });
    const root = document.documentElement;
    if (!v) { root.classList.remove("upd-on"); root.style.removeProperty("--upd-friends"); root.style.removeProperty("--upd-tip"); root.style.removeProperty("--upd-warn"); return null; }
    const button = ([k, text, gold]) => {
      const b = el("button", `og-btn og-btn-small og-outline upd-${k}${gold ? " og-btn-gold" : ""}`, el("span", "upd-word", text));
      b.type = "button";
      b.onclick = (ev) => { ev.stopPropagation(); (k === "update" ? this.onUpdate : this.onLater)?.(); };
      return b;
    };
    const head = el("header", "og-dialog-head og-thick og-outline upd-title", this.W.title);
    const lines = v.lines.map(([k, t]) => el("p", `upd-line og-outline${k ? ` upd-${k}` : ""}`, t));
    const short = el("p", `upd-short og-outline${state === "refused" || note ? " upd-warn" : state === "offer" ? "" : " upd-busy"}`, v.short);
    const acts = v.buttons.length ? el("div", "upd-acts", ...v.buttons.map(button)) : null;
    const box = el("section", "og-dialog upd-notice", head, el("div", "og-well upd-body", ...lines, short, ...(acts ? [acts] : [])));
    box.dataset.state = state;
    box.setAttribute("role", state === "refused" ? "alert" : "status");
    for (const t of ["pointerdown", "mousedown", "touchstart", "click", "contextmenu"]) box.addEventListener(t, (ev) => ev.stopPropagation());
    this.el = box;
    if (state === "updating") { this.veil = el("div", "upd-veil", box); this.host.append(this.veil); } else this.host.append(box);
    root.classList.add("upd-on");
    this.place();
    return box;
  }
  // what stands where the card is makes room: a computer's friends window opens under it; a phone's connection words and
  // its in-battle line ("closing now leaves the character in the game") drop under the chip
  place() {
    const root = document.documentElement;
    if (!this.el || this.veil) { root.style.removeProperty("--upd-friends"); root.style.removeProperty("--upd-tip"); root.style.removeProperty("--upd-warn"); return; }
    const r = this.el.getBoundingClientRect();
    const chip = getComputedStyle(this.el).getPropertyValue("--upd-chip").trim() === "1";
    root.style.setProperty("--upd-friends", chip ? "0px" : `${Math.max(0, Math.round(r.bottom + 8 - 120))}px`);
    root.style.setProperty("--upd-tip", chip ? `${Math.max(0, Math.round(r.bottom - 26))}px` : "0px");
    root.style.setProperty("--upd-warn", chip ? `${Math.max(0, Math.round(r.bottom + 4 - 60))}px` : "0px");
  }
}

// The page's wiring, once: the watch on version.json, the notice, the flow. session(): the game session (or null);
// refusal(): the game's own line for a refused Logout; configUrl: the config beside the page.
export function wireUpdateNotice({ lang = "pt", session = () => null, refusal = () => "", configUrl = null, win = globalThis, doc = globalThis.document } = {}) {
  const notice = new UpdateNotice({ host: doc.body, lang, refusal, onUpdate: () => flow.update(), onLater: () => flow.later() });
  const flow = new UpdateFlow({ session, reload: (build) => win.location.replace(reloadUrl(win.location.href, build)),
    onState: (state, f) => { console.log(`update notice: ${state}${f.build ? ` (${f.build})` : ""}`); notice.render(state, { note: f.note }); } });
  const watch = new UpdateWatch({ build: pageBuild(doc), here: win.location.href.split(/[?#]/)[0], configUrl,
    visible: () => doc.visibilityState !== "hidden", onReady: (build) => flow.offer(build) });
  runWatch(watch, { win, doc });
  win.addEventListener?.("resize", () => notice.place());
  return { notice, flow, watch };
}
