// A phone's page as an app: the fullscreen button (and the landscape lock that only fullscreen allows), and the wake
// lock that keeps the screen on while in the world. The web manifest (manifest.webmanifest: fullscreen, landscape, the
// icons) does the same for a page installed on the home screen. An iPhone has neither fullscreen nor an orientation
// lock: there the "turn your phone" card stays (app.js). A desktop gets none of this.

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
