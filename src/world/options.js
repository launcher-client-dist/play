// The player's options, as the desktop's Options window keeps them: each one's default, kept in this browser (the
// desktop keeps them per install), and the options byte the server is told (EnterGame's tail at the login, and the
// ClientOptions record when one of its options changes). No DOM.
//
// The byte (the desktop's own bits): 1 = attack while moving (the "Never attack while moving" option OFF), 2 = Move Up
// may drop an item at the feet, 4 = typing in the chat now, 8 = private messages ignored.

export const OPT_ATTACK_MOVING = 0x01, OPT_MOVE_UP_DROP = 0x02, OPT_TYPING = 0x04, OPT_NO_DMS = 0x08;
export const CLIENT_OPTIONS_TAG = 80;

// every option the page keeps: its default (the desktop's own), and for a number its range and step
export const OPTION_DEFAULTS = {
  fpsLimit: 0,                // 0: off
  shadowsOff: null,           // null: the page's choice for this device
  tooltipShift: false,        // tooltips only while Shift is held
  blockDMs: false,            // private messages ignored (told to the server)
  neverAttackMoving: false,   // swings held while walking (told to the server)
  dontFollowOnAttack: false,  // an attack does not walk to its target
  autoPressLoot: false,       // a corpse's window takes its loot as it opens
  smartcast: false,           // a line spell is cast when its key is let go (else by the left button)
  moveUpDrop: false,          // Move Up from the top bag drops the item at the feet (told to the server)
  invertScroll: false,        // the camera's drag turns the other way
  cameraSensitivity: 50,      // the camera's turn speed (0: the drag does not turn it)
  showFpsPing: false,         // the FPS and ping line on the screen
  soundVolume: 50,            // Audio Volume, the effects' bar (the desktop's 0.5 at first)
  musicVolume: null,          // Music Volume (null: the page's choice for this device: 30, the desktop's 0.3; 0 on a phone)
};
export const RANGES = {
  fpsLimit: { min: 0, max: 240, step: 5 },   // (0: off; else 20..240, as the desktop's bar)
  cameraSensitivity: { min: 0, max: 100, step: 1 },
  soundVolume: { min: 0, max: 100, step: 1 },
  musicVolume: { min: 0, max: 100, step: 1 },
};

const KEY = "og.options";
function pageStorage() { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } }

export class Options {
  // storage: localStorage or anything with getItem / setItem (none: kept for the page's life only)
  constructor(storage = pageStorage()) {
    this.storage = storage;
    this.v = { ...OPTION_DEFAULTS };
    this.subs = new Set();
    try {
      const saved = JSON.parse(storage?.getItem(KEY) || "{}");
      for (const [k, d] of Object.entries(OPTION_DEFAULTS)) {
        const x = saved?.[k];
        if (x === undefined) continue;
        if (typeof d === "boolean" && typeof x === "boolean") this.v[k] = x;
        else if (typeof d === "number" && Number.isFinite(x)) this.v[k] = clamp(k, x);
        else if (d === null && (x === null || typeof x === "string" || typeof x === "boolean")) this.v[k] = x;
        else if (d === null && RANGES[k] && Number.isFinite(x)) this.v[k] = clamp(k, x);
      }
    } catch { /* (a private window, a blocked storage, a broken value: the defaults) */ }
  }
  get(k) { return this.v[k]; }
  // -> true when it changed
  set(k, x) {
    if (!(k in OPTION_DEFAULTS)) throw new Error(`no option ${k}`);
    if (typeof OPTION_DEFAULTS[k] === "number" || (RANGES[k] && x !== null)) x = clamp(k, +x);
    if (this.v[k] === x) return false;
    this.v[k] = x;
    this.save();
    for (const f of [...this.subs]) f(k, x);
    return true;
  }
  toggle(k) { this.set(k, !this.v[k]); return this.v[k]; }
  on(f) { this.subs.add(f); return () => this.subs.delete(f); }
  save() { try { this.storage?.setItem(KEY, JSON.stringify(this.v)); } catch { /* (no storage: kept for this page) */ } }
  // the options byte as the desktop builds it (typing: the chat's input open now)
  byte(typing = false) { return optionsByte(this.v, typing); }
}

function clamp(k, x) {
  const r = RANGES[k];
  if (!r) return x;
  if (k === "fpsLimit") return x < 12 ? 0 : Math.min(240, Math.max(20, Math.round(x / 5) * 5));   // (under 5% of the bar: off)
  return Math.min(r.max, Math.max(r.min, Math.round(x / r.step) * r.step));
}

// the page's one set of options (the window and every module that honours one share it)
let shared = null;
export const settings = () => (shared ||= new Options());

// the desktop's byte from the options
export function optionsByte(v, typing = false) {
  return (v.neverAttackMoving ? 0 : OPT_ATTACK_MOVING) | (v.moveUpDrop ? OPT_MOVE_UP_DROP : 0) | (typing ? OPT_TYPING : 0) | (v.blockDMs ? OPT_NO_DMS : 0);
}
// the options that the server is told of when they change
export const SENT_OPTIONS = new Set(["neverAttackMoving", "moveUpDrop", "blockDMs"]);
// ClientOptions (80): the byte
export const clientOptionsRequest = (byte) => [CLIENT_OPTIONS_TAG, Uint8Array.of(byte & 0xff)];

// ---- the window's rows, in the desktop's panes and order. A row the page cannot honour carries `skip` (why) and is
// not shown; a row that needs a switch the page may lack has `needs` (the hooks' has(row) answers).
// The quality bar's steps: the page's two looks, named as the desktop's quality levels they stand for
// (the light look is "Low"; the full look, the desktop's own look, is its default "Very High"; no steps between: the page
// has no third look)
export const QUALITY_STEPS = [{ look: "simplified", word: "QualityLow" }, { look: "full", word: "QualityVeryHigh" }];
const fill = (s, v) => String(s ?? "").replace("{0}", v);
const toggle = (id, text, opt, extra = {}) => ({ id, kind: "toggle", text, read: (o) => !!o.get(opt), write: (o, v) => o.set(opt, !!v), opt, ...extra });
export const PANES = [
  { id: "quality", title: "UIQualityOptions" },
  { id: "canvas", title: "UICanvasOptions" },
  { id: "game", title: "UICameraOptions" },
  { id: "other", title: "UIChatOptions" },
];
export const ROWS = {
  general: [
    { id: "quality", kind: "bar", text: "OptionsQuality", min: 0, max: QUALITY_STEPS.length - 1, step: 1, needs: "look",
      read: (o, h) => h.look?.() ?? "full", write: (o, v, h) => h.setLook?.(v),
      toBar: (look) => Math.max(0, QUALITY_STEPS.findIndex((q) => q.look === look)), fromBar: (i) => QUALITY_STEPS[i].look,
      label: (W, look) => fill(W.OptionsQuality, W[(QUALITY_STEPS.find((q) => q.look === look) || QUALITY_STEPS[0]).word]) },
    // the two volume bars, as the desktop's (0..100, its words "Music Volume: 30"); a change of the Audio bar plays
    // the bar's own sound at the new volume, as the desktop does. The music itself comes with the music round.
    { id: "music", kind: "bar", text: "OptionsMusicVolume", min: 0, max: 100, step: 1, needs: "sound",
      read: (o, h) => musicVolume(o, h), write: (o, v, h) => { o.set("musicVolume", v); h.setMusic?.(v); },
      label: (W, v) => fill(W.OptionsMusicVolume, Math.round(v)) },
    { id: "audio", kind: "bar", text: "OptionsAudioVolume", min: 0, max: 100, step: 1, needs: "sound",
      read: (o) => o.get("soundVolume"), write: (o, v, h) => { if (o.set("soundVolume", v)) h.setSound?.(v); },
      label: (W, v) => fill(W.OptionsAudioVolume, Math.round(v)) },
  ],
  quality: [
    { id: "resolution", text: "UIForceRender", skip: "the browser draws at the screen's own resolution" },
    { id: "vsync", text: "UISwitchVsync", skip: "the browser always draws in step with the screen" },
    { id: "grass", text: "UITurnOffGrass", skip: "the page has no grass switch" },
    { id: "weather", text: "UITurnOffWeather", skip: "the page draws no weather" },
    { id: "post", text: "UITurnOffPostProcss", skip: "the page has no post-processing switch" },
    { id: "edges", text: "UITurnOffEdgeDark", skip: "the page has no edge darkness switch" },
    { id: "fps", kind: "bar", text: "OptionsFPSLimit", min: RANGES.fpsLimit.min, max: RANGES.fpsLimit.max, step: RANGES.fpsLimit.step,
      read: (o) => o.get("fpsLimit"), write: (o, v) => o.set("fpsLimit", v), fromBar: (x) => clamp("fpsLimit", x),
      label: (W, v) => (v ? fill(W.OptionsFPSLimit, v) : W.OptionsFPSLimitOff) },
    { id: "shadows", kind: "toggle", text: "OgTurnOffShadows", needs: "shadows",
      read: (o, h) => h.shadowsOff?.() ?? !!o.get("shadowsOff"), write: (o, v, h) => { o.set("shadowsOff", !!v); h.setShadowsOff?.(!!v); } },
  ],
  canvas: [
    { id: "oldFont", text: "UIOldFont", skip: "the page has only the game's current font" },
    { id: "gloveMouse", text: "UIGloveMouse", skip: "the page keeps the browser's own pointer" },
    toggle("tooltipShift", "UIHoldShiftToLook", "tooltipShift", { needs: "tooltips" }),
    { id: "nameplates", text: "UIHideNameplates", skip: "the page has no switch for the name plates" },
    toggle("blockDMs", "UIIgnorePrivateMessages", "blockDMs"),
    { id: "canvasScale", text: "OptionsCanvasScale", skip: "the browser's own zoom scales the page" },
    { id: "canvasOffset", text: "OptionsCanvasOffset", skip: "the browser's own zoom scales the page" },
  ],
  game: [
    { id: "hideTips", text: "UIHideTips", skip: "the page shows none of the desktop's beginner tips" },
    toggle("smartcast", "UIToggleSmartcast", "smartcast", { needs: "mouse" }),   // (a line spell's key let go casts it; a phone has no keys)
    toggle("neverAttackMoving", "UINeverAttackMoving", "neverAttackMoving"),
    toggle("dontFollowOnAttack", "UINeverAttackFollow", "dontFollowOnAttack"),
    toggle("autoPressLoot", "UIAutoLootPress", "autoPressLoot", { needs: "loot" }),
    toggle("moveUpDrop", "UIMoveUpDrop", "moveUpDrop", { needs: "mouse" }),   // (Move Up is a mouse's Alt + click)
    { id: "spellAim", text: "UIDisableSpellAim", skip: "the page's spells aimed at a cell cast at once (no aiming of those yet); a line spell has no assist" },
  ],
  other: [
    toggle("invertScroll", "UIInvertCamera", "invertScroll", { needs: "mouse" }),
    { id: "textDark", text: "UITextDark", skip: "the floating texts are the view's" },
    { id: "camera", kind: "bar", text: "OptionsCameraScroll", min: RANGES.cameraSensitivity.min, max: RANGES.cameraSensitivity.max, step: 1, needs: "mouse",
      read: (o) => o.get("cameraSensitivity"), write: (o, v) => o.set("cameraSensitivity", v),
      label: (W, v) => (v ? fill(W.OptionsCameraScroll, v) : W.OptionsCameraScrollOff) },
    { id: "screenshot", text: "UISaveScreenshot", skip: "a page cannot save a file without asking each time" },
    { id: "pathGuide", text: "UIShowPathGuide", skip: "what it changes on the desktop is not known (it is only kept there)" },
    { id: "darkLevel", text: "UIDarkLevelAmount", skip: "the page has no switch for the lower levels' darkness" },
    toggle("showFpsPing", "OgShowFpsPing", "showFpsPing"),
  ],
};
// the rows a pane shows now: not skipped, and their switch there (hooks.has(need))
// the Music Volume: the one set, else the device's (a phone starts with the music off)
export function musicVolume(o, h = {}) {
  const v = o.get("musicVolume");
  return v ?? (h.phone?.() ? 0 : 30);
}

export function rowsOf(pane, hooks = {}) {
  return (ROWS[pane] || []).filter((r) => !r.skip && (!r.needs || (hooks.has ? hooks.has(r.needs) : true)));
}
