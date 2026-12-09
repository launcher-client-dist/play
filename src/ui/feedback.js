// The "report a bug / feedback" link: the community's invite, which opens on the feedback channel. Shown in the login
// screen's footer beside the version line, and in the world as a toolbar button (a phone: in the side column).
export const FEEDBACK_URL = "https://discord.gg/a8VQhTh5tE";

export const FEEDBACK_WORDS = {
  pt: "Reportar bug / Feedback",
  en: "Report a bug / Feedback",
  es: "Reportar un error / Comentarios",
  zh: "报告错误 / 反馈",
};

export const feedbackLabel = (lang) => FEEDBACK_WORDS[lang] || FEEDBACK_WORDS.en;

// the anchor: opens the invite in a new tab, the opener cut off; `cls` is the caller's look
export function feedbackLink(lang, cls = "") {
  const a = document.createElement("a");
  a.className = `feedback-link ${cls}`.trim();
  a.href = FEEDBACK_URL;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = feedbackLabel(lang);
  return a;
}
