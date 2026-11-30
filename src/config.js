// The runtime config: config.json beside the page. `?config=` may name another file, but only on this page's own site
// (or on a local dev machine): a link must never point the login form at someone else's server.
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
export function configUrl(search, here) {
  const asked = new URLSearchParams(search).get("config");
  if (!asked) return new URL("config.json", here).href;
  const u = new URL(asked, here);
  return u.origin === new URL(here).origin || LOCAL.test(new URL(here).hostname) ? u.href : null;
}
