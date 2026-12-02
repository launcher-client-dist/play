// A phone's page as an app: the fullscreen button (and the landscape lock that only fullscreen allows), and the wake
// lock that keeps the screen on while in the world. The web manifest (manifest.webmanifest: fullscreen, landscape, the
// icons) does the same for a page installed on the home screen, and the login card's "Install app" puts it there. An
// iPhone has neither fullscreen nor an orientation lock: there the "turn your phone" card stays (app.js). A desktop gets
// none of this.

export const canFullscreen = () => typeof document !== "undefined" && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
export const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

// fullscreen, then the landscape lock (refused outside fullscreen and on iPhone: the card stays); -> true when fullscreen
export async function goFullscreen() {
  const el = document.documentElement;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    else return false;
  } catch { return false; }
  try { await screen.orientation?.lock?.("landscape"); } catch { /* not allowed here */ }
  return true;
}
export function leaveFullscreen() {
  try { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); } catch { /* not in fullscreen */ }
}

// the fullscreen button (a square icon drawn by style.css; a phone: in the menu, with its name): enters, or leaves when
// in; null where the browser has no fullscreen
export function fullscreenButton(label) {
  if (!canFullscreen()) return null;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "fs-button og-btn og-btn-small og-outline";
  b.title = label;
  b.setAttribute("aria-label", label);
  b.append(Object.assign(document.createElement("span"), { className: "fs-icon" }));
  // (its name: shown only in a phone's open menu, ui/dock.js; the toolbar shows the corners alone)
  b.append(Object.assign(document.createElement("span"), { className: "menu-label", textContent: label }));
  b.onclick = () => (isFullscreen() ? leaveFullscreen() : goFullscreen());
  const mark = () => b.classList.toggle("on", isFullscreen());
  document.addEventListener("fullscreenchange", mark);
  document.addEventListener("webkitfullscreenchange", mark);
  return b;
}

// ---- the page as an app on the home screen (the login card's "Install app") ----
// Android's Chromium browsers (Chrome, Edge, Samsung Internet) announce that the page can be installed with a
// `beforeinstallprompt` event: it is kept (its own mini-bar refused) and the button calls its prompt(). iPhone and iPad
// Safari have no such event: the button opens a card with the two steps (Share, then "Add to Home Screen"). Every other
// browser, a desktop, and the page already opened from its icon get no button.

// iPhone, iPod, iPad (an iPad says "Macintosh" but has touch points)
export const iosDevice = (ua = "", maxTouchPoints = 0) => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
// Safari itself: Chrome, Firefox, Edge and the other browsers on iOS, and the apps' own web views, are left out
const IOS_OTHERS = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|YaBrowser|DuckDuckGo|Brave|FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|TikTok|musical_ly|Discord/i;
export const iosSafari = (ua = "") => /Safari\//.test(ua) && /Version\//.test(ua) && !IOS_OTHERS.test(ua);
export const android = (ua = "") => /Android/i.test(ua);

// which button the card shows: "prompt" (the browser's own install), "ios" (the steps card) or null (none)
// ua, maxTouchPoints: the browser's; installed: the page runs from its icon; prompt: an install event is kept
export function installPath({ ua = "", maxTouchPoints = 0, installed = false, prompt = false } = {}) {
  if (installed) return null;
  if (iosDevice(ua, maxTouchPoints)) return iosSafari(ua) ? "ios" : null;
  if (android(ua) && prompt) return "prompt";
  return null;
}
// the "Full screen now" line beside it: Android only (an iPhone has no Fullscreen API), not from the icon (already full)
export const fullscreenNowShown = ({ ua = "", installed = false, can = false, now = false } = {}) => android(ua) && !installed && can && !now;

// the page opened from its home-screen icon: the manifest's fullscreen (or standalone) display, or iOS's own flag. A tab
// made fullscreen by the button also matches "display-mode: fullscreen", so a document in fullscreen does not count.
export function runsInstalled(win = globalThis) {
  const mm = (q) => { try { return !!win.matchMedia?.(q).matches; } catch { return false; } };
  const inFullscreen = !!(win.document?.fullscreenElement || win.document?.webkitFullscreenElement);
  return win.navigator?.standalone === true || mm("(display-mode: standalone)") || (mm("(display-mode: fullscreen)") && !inFullscreen);
}

// The kept event and who listens: one per page, so a card drawn again (an error, back from create) finds it, and an event
// that comes after the card was drawn shows the button there. index.html keeps an event that came before this module
// ran (window.__ogInstallEvent).
const kept = { event: null, installed: false, watching: false, subs: new Set() };
const tell = () => { for (const f of [...kept.subs]) if (f() === false) kept.subs.delete(f); };
export function watchInstall(win = globalThis) {
  if (kept.watching || !win?.addEventListener) return kept;
  kept.watching = true;
  if (win.__ogInstallEvent) kept.event = win.__ogInstallEvent;
  win.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); kept.event = e; win.__ogInstallEvent = e; tell(); });
  win.addEventListener("appinstalled", () => { kept.event = null; kept.installed = true; win.__ogInstallEvent = null; tell(); });
  // (fullscreen entered or left: "Full screen now" hides or comes back)
  win.document?.addEventListener?.("fullscreenchange", tell);
  win.document?.addEventListener?.("webkitfullscreenchange", tell);
  return kept;
}
export const installState = () => ({ prompt: !!kept.event, installed: kept.installed });
// (the tests: forget the page's event)
export function resetInstall() { kept.event = null; kept.installed = false; kept.watching = false; kept.subs.clear(); }

// the browser's own install question, from the click itself (it needs the tap). The event serves once: after it, the
// button hides until the browser sends a new one. -> the choice ("accepted" | "dismissed" | null)
export async function askInstall(win = globalThis) {
  const e = kept.event;
  if (!e) return null;
  kept.event = null;
  if (win.__ogInstallEvent === e) win.__ogInstallEvent = null;
  let p;
  try { p = e.prompt(); } catch { tell(); return null; }
  tell();
  try { await p; const c = await e.userChoice; return c?.outcome ?? null; } catch { return null; }
}

// The login card's line: "Install app" and, on Android, "Full screen now". Each button shows only where it works and
// hides when it stops working (installed, the event used, fullscreen entered). make(kind): the button's element (the
// card's look); openSteps(): the iOS steps card. -> the line's element, or null where nothing can ever show
export function installLine({ make, openSteps, win = globalThis, nav = win.navigator } = {}) {
  const ua = nav?.userAgent || "", mtp = nav?.maxTouchPoints || 0;
  const iosAny = iosDevice(ua, mtp);
  if (!android(ua) && !(iosAny && iosSafari(ua))) return null;
  const line = make("line");
  const inst = make("install"), full = make("fullscreen");
  inst.addEventListener("click", () => {
    const path = installPath({ ua, maxTouchPoints: mtp, installed: kept.installed || runsInstalled(win), prompt: !!kept.event });
    if (path === "prompt") askInstall(win);
    else if (path === "ios") openSteps?.();
  });
  full.addEventListener("click", () => goFullscreen());
  line.append(inst, full);
  const draw = () => {
    if (!line.isConnected && line.dataset.drawn) return false;   // (the card was replaced: stop listening)
    const installed = kept.installed || runsInstalled(win);
    const path = installPath({ ua, maxTouchPoints: mtp, installed, prompt: !!kept.event });
    inst.hidden = !path;
    inst.dataset.path = path || "";
    full.hidden = !fullscreenNowShown({ ua, installed, can: canFullscreen(), now: isFullscreen() });
    line.hidden = inst.hidden && full.hidden;
    return true;
  };
  draw();
  line.dataset.drawn = "1";
  kept.subs.add(draw);
  return line;
}

// the screen kept on while the world is shown: taken now, taken again when the page comes back into view (the browser
// lets it go when the tab hides). -> {held()} for the checks
export function holdScreen() {
  if (typeof navigator === "undefined" || !navigator.wakeLock) return { held: () => false, supported: false };
  let lock = null;
  const take = async () => {
    if (document.hidden || (lock && !lock.released)) return;
    try {
      lock = await navigator.wakeLock.request("screen");
      lock.addEventListener("release", () => { lock = null; });
    } catch { lock = null; }
  };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) take(); });
  take();
  return { held: () => !!lock && !lock.released, supported: true };
}
