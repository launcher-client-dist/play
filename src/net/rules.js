// The server rules, accepted before the sign-in, as the desktop client does it (its rules card): on the login scene the
// page asks the login service for the rules in force (GET api/OpenGea/Rules?lang=); when this browser has not accepted
// that version, the rules show first; "accept" (only after the text was read to its end) sends the desktop's own accept
// (POST api/OpenGea/Rules/Accept) and keeps the receipt it answers; every EnterGame then carries that receipt after the
// language. The text and every word of the card are the server's (its `ui` block): nothing here invents a rule.
// Never a dead end on the page's side: no answer, a 404 (an older server), a 503 (its rules not usable) or an answer
// that is not the rules service's shows no card, and the player signs in as before (the server's `rules_required` is the
// real gate).

// The kept receipt rides a request header on the GET (`X-OG-Rules-Receipt`) so the service can say it no longer
// verifies (`receipt_ok: false`, its key replaced). The service's CORS lets only Content-Type and Authorization through,
// so a browser on another origin cannot send it: OFF until the service allows the header.
export const RULES_RECEIPT_HEADER = false;

export const KEEP = "og.rules";        // {version, sha256, receipt}: the last version this browser accepted
export const INSTALL = "og.install";   // 32 random hex: this browser's install id (no account, no hardware)
export const RECHECK_MS = 3000;        // the desktop's: a login scene asks again only past 3 s since the last answer
export const FETCH_MS = 10000;         // the desktop's: at most 10 s waiting for the answer

const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

// the language the service has texts for: any Portuguese code pt-BR, anything else en (its own rule)
export const rulesLang = (lang) => (String(lang || "").toLowerCase().startsWith("pt") ? "pt-BR" : "en");

// what this browser accepted (null: nothing yet, or unreadable)
export function kept(s = store()) {
  try {
    const k = JSON.parse(s?.getItem(KEEP) || "null");
    return k && Number.isInteger(k.version) && typeof k.receipt === "string" && k.receipt ? k : null;
  } catch { return null; }
}
export function keep(v, s = store()) { try { s?.setItem(KEEP, JSON.stringify(v)); } catch { /* no storage: accepted for this page only */ } }
export const receipt = (s = store()) => kept(s)?.receipt || null;

// this browser's install id: made once (crypto random), then kept
export function installId(s = store(), rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))) {
  try {
    const have = s?.getItem(INSTALL);
    if (/^[0-9a-f]{32}$/.test(have || "")) return have;
  } catch { /* no storage */ }
  const id = [...rand(16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  try { s?.setItem(INSTALL, id); } catch { /* kept for this page only */ }
  return id;
}

// The service's answer read as the desktop reads it (StatusCode 0, the marker Rules: 1, a version, a 64-hex sha256, a
// title, at least one rule with a title or a body), or null when it is not the rules service's answer
export function parseRules(a) {
  if (!a || typeof a !== "object" || a.StatusCode !== 0 || a.Rules !== 1) return null;
  if (!Number.isInteger(a.version) || a.version < 1 || !/^[0-9a-f]{64}$/.test(a.sha256 || "")) return null;
  if (typeof a.title !== "string" || !a.title.trim() || !Array.isArray(a.items) || !a.items.length) return null;
  const items = a.items.filter((i) => i && (typeof i.title === "string" || typeof i.body === "string"))
    .map((i) => ({ title: String(i.title ?? ""), body: String(i.body ?? "") }));
  if (!items.length) return null;
  const ui = a.ui && typeof a.ui === "object" ? a.ui : {};
  return { version: a.version, published: String(a.published ?? ""), lang: String(a.lang || "en"), sha256: a.sha256, title: a.title,
    items, footer: typeof a.footer === "string" ? a.footer : "", ui, receiptOk: a.receipt_ok };
}

// whether the card shows: the version in force is not the one kept here, or the service says the kept receipt no longer
// verifies (only known when the header goes)
export const needsCard = (rules, k) => !!rules && (!k || k.version !== rules.version || rules.receiptOk === false);
// the card's first line: "the rules changed" when this browser had accepted an older version, else the plain intro
export const changed = (rules, k) => !!k && !!rules && k.version !== rules.version;

// The accept's body, the desktop's fields: the version and text shown (the answer's own), this install, this client's
// version, how long the card was open, and that it was read to the end
export const acceptBody = (rules, { install, client, readMs }) => ({ Version: rules.version, Sha256: rules.sha256, Lang: rules.lang,
  Install: install, Client: client, ReadMs: Math.max(0, Math.min(2 ** 31 - 1, Math.round(readMs))), ReachedEnd: true });

// the GET: the rules in force, or null (never thrown: no card is the answer to any failure)
export async function fetchRules(base, lang, { fetchImpl = globalThis.fetch, timeoutMs = FETCH_MS, receiptToken = null } = {}) {
  const url = `${base.endsWith("/") ? base : `${base}/`}api/OpenGea/Rules?lang=${encodeURIComponent(rulesLang(lang))}`;
  const headers = { "Content-Type": "application/json" };
  if (RULES_RECEIPT_HEADER && receiptToken) headers["X-OG-Rules-Receipt"] = receiptToken;
  try {
    const r = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    return parseRules(JSON.parse(await r.text()));
  } catch { return null; }
}

// the POST: {ok: true, receipt} when accepted; {stale: true} when the rules changed while the card showed (409: fetch
// again); {ok: false} for anything else (the card says it failed and the button works again)
export async function acceptRules(base, rules, claims, { fetchImpl = globalThis.fetch, timeoutMs = FETCH_MS } = {}) {
  const url = `${base.endsWith("/") ? base : `${base}/`}api/OpenGea/Rules/Accept`;
  try {
    const r = await fetchImpl(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(acceptBody(rules, claims)),
      signal: AbortSignal.timeout(timeoutMs) });
    const a = r.ok ? JSON.parse(await r.text()) : null;
    if (a && a.StatusCode === 409) return { stale: true };
    if (a && a.StatusCode === 0 && typeof a.ReceiptToken === "string" && a.ReceiptToken) return { ok: true, receipt: a.ReceiptToken, version: a.Version };
    return { ok: false };
  } catch { return { ok: false }; }
}
