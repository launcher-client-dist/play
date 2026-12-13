// The Report Player window (another player's menu, its Report Player row), as the desktop's: its title, a line for the
// reason ("Enter reason for report..."), a box for what happened ("Explain what happened..."), Send and Cancel, and under
// them "For more support:" with the community's link. Send with both empty says "Please explain what happened." and
// sends nothing; otherwise one Feedback record goes (flags 0: the reason as its title, what happened followed by the
// line "This was a report from {me} towards player {them}." as its body, both trimmed), the window closes, and the
// server's answer (110 received, 111 not sent) is the central message. The desktop also appends its machine's details
// (platform, system); the page sends none.
import { feedbackReport, MSG_REPORT } from "../net/socialrecs.js";
import { messageText } from "./chat.js";
import { FEEDBACK_URL } from "./feedback.js";
import { wordsFor } from "./words.js";

// the game's own words (its translation tables)
export const WORDS = {
  pt: { title: "Denunciar Jogador", reason: "Digite o motivo da denúncia...", explain: "Explique o que aconteceu...", send: "Enviar",
    cancel: "Cancelar", support: "Para mais suporte:", discord: "Entrar no Discord", empty: "Por favor, explique o que aconteceu.",
    wrong: "Algo deu errado, por favor tente novamente.", body: "\nEsta foi uma denúncia de {0} contra o jogador {1}." },
  en: { title: "Report Player", reason: "Enter reason for report...", explain: "Explain what happened...", send: "Send",
    cancel: "Cancel", support: "For more support:", discord: "Join The Discord", empty: "Please explain what happened.",
    wrong: "Something went wrong, please try again.", body: "\nThis was a report from {0} towards player {1}." },
  es: { title: "Reportar Jugador", reason: "Ingresa el motivo del reporte...", explain: "Explica qué pasó...", send: "Enviar",
    cancel: "Cancelar", support: "Para más soporte:", discord: "Únete al Discord", empty: "Por favor, explica qué pasó.",
    wrong: "Algo salió mal, por favor inténtalo de nuevo.", body: "\nEste es un reporte de {0} sobre el jugador {1}." },
  zh: { title: "举报玩家", reason: "输入举报原因……", explain: "说明发生了什么……", send: "发送",
    cancel: "取消", support: "如需更多支持：", discord: "加入Discord", empty: "请说明发生了什么。",
    wrong: "出错了，请重试。", body: "\n这是{0}对玩家{1}提交的举报。" },
};
export const ANSWER_MS = 15000;   // a 110 / 111 this soon after a report is its answer

// what goes: {title, body} from the window's two fields, or {error: "empty" | "wrong"} (nothing goes)
export function reportRecord(target, me, reason, text, W = WORDS.en) {
  if (!target) return { error: "wrong" };
  if (!String(reason || "").trim() && !String(text || "").trim()) return { error: "empty" };
  const body = String(text || "") + W.body.replace("{0}", me || "").replace("{1}", target);
  return { title: String(reason || "").trim(), body: body.trim() };
}

export class ReportWindow {
  // root: the world's element; s: the GameSession; ui: loadUi()'s (the messages' words); toast(text): the central message
  constructor(root, s, { ui = null, lang = "pt", toast = () => {}, send = (recs) => s.conn.send(recs), now = () => Date.now() } = {}) {
    Object.assign(this, { root, s, ui, lang, toast, send, now });
    this.W = wordsFor(WORDS, lang);
    this.sent = [];
    this.target = null;
    this.askedAt = -Infinity;
    const W = this.W, mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    this.el = mk("div", "report-win og-panel");
    this.el.hidden = true;
    this.el.setAttribute("role", "dialog");
    const head = mk("div", "report-titlebar");
    const x = mk("button", "og-x");
    x.type = "button"; x.title = W.cancel; x.onclick = () => this.close();
    head.append(mk("span", "og-icon report-icon"), mk("span", "report-title og-outline", W.title), x);
    this.reason = mk("input", "report-reason");
    this.reason.type = "text"; this.reason.maxLength = 120; this.reason.placeholder = W.reason;
    this.text = mk("textarea", "report-text");
    this.text.placeholder = W.explain; this.text.maxLength = 3000;
    const sendB = mk("button", "og-btn report-send", W.send);
    sendB.type = "button"; sendB.onclick = () => this.submit();
    const cancelB = mk("button", "og-btn og-btn-red report-cancel", W.cancel);
    cancelB.type = "button"; cancelB.onclick = () => this.close();
    const link = mk("a", "og-btn report-discord", W.discord);
    link.href = FEEDBACK_URL; link.target = "_blank"; link.rel = "noopener noreferrer";
    this.el.append(head, mk("div", "report-fields og-well", null), mk("div", "report-buttons"), mk("div", "report-support og-outline", W.support), link);
    this.el.querySelector(".report-fields").append(this.reason, this.text);
    this.el.querySelector(".report-buttons").append(sendB, cancelB);
    // (the keys typed here are the window's, not the game's: the walk keys, the hotbar, Enter for the chat)
    this.el.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Escape") this.close(); });
    root.append(this.el);
    s.world.on((rec) => this.onRecord(rec));
  }
  get open() { return !this.el.hidden; }
  show(name) {
    this.target = name || null;
    this.el.hidden = false;
    this.reason.focus?.({ preventScroll: true });
  }
  close() {
    this.el.hidden = true;
    this.reason.value = ""; this.text.value = "";
    this.target = null;
  }
  submit() {
    const r = reportRecord(this.target, this.s.world.me?.name, this.reason.value, this.text.value, this.W);
    if (r.error) { this.toast(r.error === "empty" ? this.W.empty : this.W.wrong); return null; }
    const rec = feedbackReport(r.title, r.body);
    this.sent.push(rec);
    this.send([rec]);
    this.askedAt = this.now();
    this.close();
    return r;
  }
  // the server's answer to a report: the central message
  onRecord(rec) {
    if (rec.type !== "Message" || (rec.kind !== MSG_REPORT.received && rec.kind !== MSG_REPORT.failed)) return;
    if (this.now() - this.askedAt > ANSWER_MS) return;
    this.askedAt = -Infinity;
    const text = messageText(rec, this.ui?.messages, this.lang);
    if (text) this.toast(text);
  }
}
