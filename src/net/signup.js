// The checks for a new account, before anything is sent: the same rules the login service applies, in its order (login,
// password, e-mail), answering with its own status codes so one table of words serves a refusal from here and one from
// the service. Where a letter class of the browser could differ from the service's, the check is the more permissive
// one: this page never refuses what the service would accept (the service has the last word).
import { CODES } from "../ui/words.js";

export const LOGIN_MIN = 3, LOGIN_MAX = 30, PASSWORD_MIN = 8, PASSWORD_MAX = 64;
const len = (s) => [...s].length;   // (characters, not UTF-16 units)

// the status code for a login (0: fine): 100 blank or a character outside letters, digits, _ . -, 101 short, 102 long
export function loginCode(login) {
  const s = String(login ?? "").trim(), n = len(s);
  if (!n) return 100;
  if (n < LOGIN_MIN) return 101;
  if (n > LOGIN_MAX) return 102;
  return /^[A-Za-z0-9_.-]+$/.test(s) ? 0 : 100;
}

// 200 empty, 201 short, 202 long, 250 unless it holds an upper and a lower case letter, a digit and another character
export function passwordCode(password) {
  const s = String(password ?? ""), n = len(s);
  if (!n) return 200;
  if (n < PASSWORD_MIN) return 201;
  if (n > PASSWORD_MAX) return 202;
  const kinds = [/\p{Uppercase}/u, /\p{Lowercase}/u, /\p{N}/u, /[^\p{L}\p{N}]/u];
  return kinds.every((k) => k.test(s)) ? 0 : 250;
}

// 260: no text, a "+" anywhere, white space, or not one "@" with a name before it and a dot with text around it after it
export function emailCode(email) {
  const s = String(email ?? "").trim();
  if (!s || s.includes("+") || /\s/u.test(s)) return 260;
  const parts = s.split("@");
  if (parts.length !== 2 || !parts[0]) return 260;
  const rest = [...parts[1]];
  return rest.some((c, i) => c === "." && i > 0 && i + 1 < rest.length) ? 0 : 260;
}

// The first refusal of {login, password, again, email}: {key, code} (key: the word's name in ui/words.js; code: the
// service's status code, null for the two the page alone knows), or null when all pass.
export function checkSignup({ login, password, again, email }) {
  for (const code of [loginCode(login), passwordCode(password)]) if (code) return { key: CODES[code], code };
  if (password !== again) return { key: "passMismatch", code: null };
  if (!String(email ?? "").trim()) return { key: "emailEmpty", code: null };
  if (String(email).includes("+")) return { key: "emailNoPlus", code: 260 };
  const code = emailCode(email);
  return code ? { key: CODES[code], code } : null;
}
