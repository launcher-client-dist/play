// What kind of device the page runs on, decided once. Two questions, two answers:
// - TOUCH: the primary pointer is a finger (`pointer: coarse`): the touch controls (joystick, tap buttons, long-press,
//   pinch). A laptop with a touch screen and a mouse keeps its mouse page.
// - PHONE: a touch device with a small screen (its short side 600 CSS px or less): the renderer's budget (pixel ratio,
//   antialiasing), the light look by default, the short stream radius.
// The layout itself goes by the window's size (style.css: 520 px wide is a phone in portrait, 500 px tall in landscape),
// so a small desktop window gets the small layout and nothing else.
// Tests and checks force either with ?touch=1|0 and ?phone=1|0 in the address.
const q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
const mm = (s) => typeof matchMedia === "function" && matchMedia(s).matches;
const forced = (k) => (q.has(k) ? q.get(k) !== "0" : null);

export const TOUCH = forced("touch") ?? mm("(pointer: coarse)");
export const PHONE = forced("phone") ?? (TOUCH && typeof screen !== "undefined" && Math.min(screen.width, screen.height) <= 600);
// iPhone and iPad (iPadOS says "Macintosh" but has touch points): no Fullscreen API on iPhone, no orientation lock
export const IOS = typeof navigator !== "undefined" && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

// The renderer's options (view/scene.js), fixed when its WebGL context is made. A desktop as before: the pixel ratio up
// to 2, antialiasing, the drawing buffer kept. A phone: the pixel ratio up to 1.5, no antialiasing on a dense screen
// (DPR 2 and up: the pixels are too small to see the jaggies, and multisampling costs a phone GPU the most), the buffer
// not kept (no reader on the page; ?shots keeps it for a test that reads the canvas).
export function renderOptions(dpr = (typeof devicePixelRatio === "number" ? devicePixelRatio : 1), phone = PHONE, keep = q.has("shots")) {
  if (!phone) return { pixelRatio: Math.min(2, dpr), antialias: true, preserveDrawingBuffer: true };
  return { pixelRatio: Math.min(1.5, dpr), antialias: dpr < 2, preserveDrawingBuffer: keep };
}

// the page's classes for style.css: html.touch, html.phone
export function markDocument(root = document.documentElement) {
  root.classList.toggle("touch", !!TOUCH);
  root.classList.toggle("phone", !!PHONE);
  root.classList.toggle("ios", !!IOS);
}
