// The page's runtime config (config.json) from the environment, at deploy time only (the Pages workflow): the values
// live in the repository's settings (variables or secrets), never in git. Nothing is printed but the keys written.
//     OG_GAME_URL=wss://... OG_LOGIN_URL=https://... OG_RSA_MODULUS=... node tools/write_config.mjs _site/config.json
// With no OG_GAME_URL, no file is written: the page then shows its "coming soon" card.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { CLIENT_VERSION } from "../src/version.js";

export const VARS = {
  OG_GAME_URL: "gameUrl",         // the game server's WebSocket (wss://)
  OG_LOGIN_URL: "loginUrl",       // the login service (https://), which lists the account's characters
  OG_RSA_MODULUS: "rsaModulus",   // the game server's RSA public key: its modulus, base64 (the desktop client's own)
  OG_RSA_EXPONENT: "rsaExponent", // its exponent, base64 (default AQAB)
  OG_MODE: "mode",                // "service" (default: through the login service) or "direct"
  OG_ASSETS_BASE: "assetsBase",   // optional: another assets site (default assets.opengea.tech)
  OG_MAP_BASE: "mapBase",         // optional: another map (default map.opengea.tech/map3d/)
  OG_TILES_BASE: "tilesBase",     // optional: the minimap's tiles (default map.opengea.tech/tiles/)
  OG_NOTICE_SUBPROTOCOL: "noticeSubprotocol",   // optional: "true" once the server answers og.notice.v1 (default off)
};

export function configFromEnv(env) {
  if (!env.OG_GAME_URL) return null;
  const cfg = {};
  for (const [k, field] of Object.entries(VARS)) if (env[k]) cfg[field] = env[k].trim();
  cfg.mode ||= "service";
  cfg.rsaExponent ||= "AQAB";
  cfg.clientVersion = CLIENT_VERSION;   // (the page's one version constant: src/version.js)
  const bad = [];
  if ("noticeSubprotocol" in cfg) {   // (a flag: "true" or "false", written as a boolean)
    if (!["true", "false"].includes(cfg.noticeSubprotocol)) bad.push("OG_NOTICE_SUBPROTOCOL: true or false");
    cfg.noticeSubprotocol = cfg.noticeSubprotocol === "true";
  }
  if (!/^wss?:\/\//.test(cfg.gameUrl)) bad.push("OG_GAME_URL: a ws:// or wss:// address");
  if (cfg.mode === "service" && !/^https?:\/\//.test(cfg.loginUrl || "")) bad.push("OG_LOGIN_URL: an https:// address");
  if (!/^[A-Za-z0-9+/]+=*$/.test(cfg.rsaModulus || "") || cfg.rsaModulus.length < 100) bad.push("OG_RSA_MODULUS: the key's modulus in base64");
  if (!["service", "direct"].includes(cfg.mode)) bad.push("OG_MODE: service or direct");
  for (const k of ["assetsBase", "mapBase", "tilesBase"]) if (cfg[k] && !/^https:\/\//.test(cfg[k])) bad.push(`${k}: an https:// address`);
  if (bad.length) throw new Error(`config: ${bad.join("; ")}`);
  return cfg;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] || "config.json";
  const cfg = configFromEnv(process.env);
  if (!cfg) console.log("no OG_GAME_URL: no config.json (the page shows its coming-soon card)");
  else { writeFileSync(out, JSON.stringify(cfg, null, 1) + "\n"); console.log(`config.json written: ${Object.keys(cfg).join(", ")}`); }
}
