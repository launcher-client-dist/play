// The hook for another player's menu on a touch device (party, trade, friend, look; Attack in it outside safe zones).
// A tap on another player opens it: the page sends nothing for that tap (no attack, no walk). The menu itself is the
// town kit's to build: it listens here.
//     import { onPlayerMenu } from "./ui/playermenu.js";
//     onPlayerMenu(({ id, name, x, y }) => ...)   // id: the player's entity id; x, y: the tap, in CSS pixels
// The same arrives as a DOM event, "og:player-menu" on window (event.detail), for code that does not import this.

export const PLAYER_MENU_EVENT = "og:player-menu";
const listeners = new Set();

// subscribe; -> unsubscribe
export function onPlayerMenu(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// is a menu registered? Until the town kit's menu subscribes, a tap on a player does what it always did (target / attack),
// so shipping the hook alone takes nothing away from a touch player
export function hasPlayerMenu() { return listeners.size > 0; }

// a tap on player `id` at (x, y): every listener, then the DOM event. -> how many listeners heard it
export function openPlayerMenu(detail) {
  for (const fn of listeners) { try { fn(detail); } catch (e) { console.warn("player menu:", e); } }
  if (typeof window !== "undefined" && typeof CustomEvent === "function") window.dispatchEvent(new CustomEvent(PLAYER_MENU_EVENT, { detail }));
  return listeners.size;
}
