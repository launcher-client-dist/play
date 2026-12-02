// The game release this page speaks: the newest desktop client release whose protocol the page passes against (its
// records, byte for byte). The one place it is written: the page reports it to the login service at start-up as the
// desktop client does (its version ticket: net/ticket.js), and the deploy writes it into config.json ("clientVersion":
// tools/write_config.mjs). A server whose min_client is above it refuses the page at start-up, so it moves with the
// desktop releases (README: "Version"): bump it with each desktop release, after `npm run check-server` passes on that
// release's server.
export const CLIENT_VERSION = "0.2.11";   // desktop v0.2.11 (min_client 0.2.11 from its restart)

// The floor: the live server's min_client when this was last checked (0.2.10 from the 2026-11-30 00:00 UTC restart, set
// before its countdown). A test fails when
// CLIENT_VERSION is below it (the page would be refused on live). Raise it when the live min_client is raised.
export const MIN_EXPECTED = "0.2.10";
