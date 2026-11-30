// The server rules before the login screen, the desktop's flow (net/rules.js has the requests and the kept state): ask
// the login service for the rules in force (at most once per 3 s, as the desktop's login scene); when this browser has
// not accepted that version, show them (ui/login.js's card) and resolve only once they are accepted; any failure to get
// them resolves at once (the player signs in as before; the server's `rules_required` is the gate). A 409 at accept (the
// rules changed while the card showed) fetches again and shows the new text. Only with the login service (the "direct"
// mode has none).
import { fetchRules, acceptRules, kept, keep, installId, needsCard, changed, RECHECK_MS } from "../net/rules.js";
import { QUIT_TO } from "./pregame.js";
import { CLIENT_VERSION } from "../version.js";

let askedAt = -Infinity;

export async function rulesGate(cfg, screens, lang, { now = () => Date.now(), quit = () => location.assign(QUIT_TO) } = {}) {
  if (!cfg || cfg.mode === "direct" || !cfg.loginUrl) return "off";
  if (now() - askedAt < RECHECK_MS) return "recent";
  const base = new URL(cfg.loginUrl, location.href).href;
  const k = kept();
  const rules = await fetchRules(base, lang, { receiptToken: k?.receipt });
  askedAt = now();
  if (!needsCard(rules, k)) return rules ? "accepted" : "none";
  await new Promise((resolve) => {
    const show = (r) => screens.rules(r, {
      changed: changed(r, k),
      onQuit: quit,
      onAccept: async (readMs) => {
        const a = await acceptRules(base, r, { install: installId(), client: CLIENT_VERSION, readMs });
        if (a.stale) {   // (the rules changed while the card showed: the new text, or none if it cannot be had)
          const again = await fetchRules(base, lang);
          if (again && needsCard(again, kept())) { show(again); return true; }
          resolve();
          return true;
        }
        if (!a.ok) return false;
        keep({ version: r.version, sha256: r.sha256, receipt: a.receipt });
        askedAt = now();
        resolve();
        return true;
      },
    });
    show(rules);
  });
  return "shown";
}

// (tests: forget when the service was last asked)
export const _resetRulesGate = () => { askedAt = -Infinity; };
