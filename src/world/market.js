// The Market window's rules on the page, no DOM: a view of the server's rows read into what the window draws, the form a
// press sends back, the numbers that follow the fields as they are typed, and the desktop's timings. The rows are the
// server's; this file only knows what each kind's fields mean. A row is one line, its fields split by TAB:
//   header   title, lang, tab <act> <label> <on> <badge>, status ok|bad <text> <code> <offer>, money <label> <gold> ...,
//            kv <label> <value>, state open|closed, ack <rid> (skin, textsize, font, hbtn: the desktop's look and its font
//            button, not drawn here)
//   layout   layout three|two ..., pane nav|list|detail|foot|left|right|full, list <name> ... endlist, box ... endbox,
//            side <width> <n> ... endside, modal <title> <wait ms> ... endmodal (a confirm over the window)
//   rows     navc, navs, input, btn, h, irow, pager, icon (+ tip lines), ititle, drop, stat, link, rule, seg, orow, num,
//            sum, hold, live, fee, check, sug, cards, slot, hint, mrow, xrow, meter, thead, trow
// A field the window sends back is an `input`, a `num` or a `hold` row's: `in.<name>=<value>`; the window's own fields
// go with every press outside a confirm, a confirm's with its own buttons only. The listing fee (`fee` row: flat, basis
// points, most) is sent as in.fee whenever the form has one, and each list's room as in.cap.<list>.

export const BUSY_SHOW_MS = 150;        // a press shows "Loading..." after this (a quick answer does not flash)
export const BUSY_GIVE_UP_MS = 6000;    // ... and gives up after this: the window usable again, "No answer from the server"
export const SEARCH_MS = 400;           // a search typed goes this long after the last key
export const CAPS_MS = 300;             // a list's room that changed asks for the view again once it settled this long
export const MODAL_WAIT_MOST = 5000;    // a confirm's buttons never wait longer than this, whatever the view says
export const CAP_MOST = 64;             // a list's page is never more than this many rows
export const LISTS = ["list", "inbox", "mine", "depot"];
export const CONFIRM_ACTS = new Set(["accept", "create", "cancel", "modal:close"]);   // a confirm's own presses

// a rarity's text colour and its frame's (Common, Uncommon, Rare, Epic, Legendary)
export const RARITY_TEXT = ["#E6E6E6", "#6FCF84", "#7DB9F2", "#D27BC0", "#F3C20D"];
export const RARITY_FRAME = ["#6A6A6A", "#4DB862", "#58A5EF", "#C64AA9", "#C9A00B"];

const HEX6 = /^[0-9A-Fa-f]{6}$/;
export const rgb = (f, fallback = null) => (HEX6.test(f || "") ? `#${f}` : fallback);

// "item:<type>[:<rarity>]" -> {type, rarity} (type -1: not an item)
export function itemKey(key) {
  const m = /^item:(\d+)(?::(\d+))?/.exec(key || "");
  return m ? { type: +m[1], rarity: m[2] ? Math.min(4, +m[2]) : 0 } : { type: -1, rarity: 0 };
}

// ---- a view ----------------------------------------------------------------------------------------------------------
// text (the rows as the server sent them) -> {rows, tabs, status, title, lang, layout, money, kv, modal, state, ack,
// lists}; rows: [{k, f, pane, modal, list}] in order (f[0] is the kind), the header's rows taken out
export function parseView(text) {
  const v = { rows: [], tabs: [], status: null, title: "", lang: "en", layout: null, money: null, kv: null, modal: null,
    state: null, ack: null, lists: {} };
  let pane = "top", modal = false, list = null;
  for (const raw of String(text).split("\n")) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (!line) continue;
    const f = line.split("\t"), k = f[0];
    switch (k) {
      case "ack": v.ack = f[1] ?? null; continue;
      case "state": v.state = f[1] === "open" ? "open" : "closed"; continue;
      case "title": v.title = f[1] || ""; continue;
      case "lang": v.lang = f[1] || "en"; continue;
      case "tab": v.tabs.push({ act: f[1] || "", label: f[2] || "", on: f[3] === "1", badge: f[4] || "" }); continue;
      case "status": v.status = { ok: f[1] === "ok", text: f[2] || "", code: f[3] || "" }; continue;
      case "layout": v.layout = f[1] || null; continue;
      case "pane": pane = f[1] || ""; continue;
      case "modal": modal = true; v.modal = { title: f[1] || "", ms: Math.max(0, Math.min(MODAL_WAIT_MOST, parseInt(f[2], 10) || 0)) }; continue;
      case "endmodal": modal = false; continue;
      case "skin": case "textsize": case "font": case "hbtn": continue;   // (the desktop's look: the page keeps its own)
      case "list": list = f[1] || ""; v.lists[list] = { row: +f[2] || 0, gap: +f[3] || 0, grid: f[4] === "1" }; continue;
      case "endlist": list = null; continue;
      default: break;
    }
    const r = { k, f, pane, modal, list };
    if (pane === "top" && !modal && k === "money" && !v.money) { v.money = r; continue; }
    if (pane === "top" && !modal && k === "kv" && !v.kv) { v.kv = r; continue; }
    v.rows.push(r);
  }
  return v;
}

// the rows of a pane (modal: the confirm's, whatever its pane)
export const inPane = (view, name, modal = false) => view.rows.filter((r) => r.modal === modal && (modal || r.pane === name));

// a seg / drop / cards option list "id:label[:RRGGBB]|..." -> [{id, label, rgb, on}] (a label may hold ":")
export function options(spec, current) {
  return String(spec || "").split("|").filter((o) => o !== "").map((o) => {
    const p = o.split(":");
    const id = p.shift();
    const color = p.length > 1 && HEX6.test(p[p.length - 1]) ? p.pop() : null;
    return { id, label: p.join(":"), rgb: color, on: id === String(current) };
  });
}

// a `cards` option "id:title:line:line" -> {id, title, lines}
export const cardOptions = (spec, current) => String(spec || "").split("|").filter(Boolean).map((o) => {
  const [id, title = "", ...lines] = o.split(":");
  return { id, title, lines, on: id === String(current) };
});

// a tooltip line with the game's colour tags (<#RRGGBB>text</color>) -> [{text, color}] (any other tag dropped: the
// window writes text only, never markup)
export function richText(text, color = null) {
  const out = [], s = String(text || ""), re = /<#([0-9A-Fa-f]{6})>([^<]*)<\/color>/g;
  let at = 0, m;
  const plain = (t) => { const c = t.replace(/<[^>]*>/g, ""); if (c) out.push({ text: c, color }); };
  while ((m = re.exec(s))) {
    if (m.index > at) plain(s.slice(at, m.index));
    if (m[2]) out.push({ text: m[2], color: `#${m[1]}` });
    at = m.index + m[0].length;
  }
  if (at < s.length) plain(s.slice(at));
  return out;
}

// ---- numbers ---------------------------------------------------------------------------------------------------------
// a whole number as the window reads its fields and the server's values ("" or anything else: null)
export function whole(s) {
  const t = String(s ?? "").trim();
  return /^[+-]?\d{1,24}$/.test(t) ? BigInt(t) : null;
}
// 12345 -> "12,345" (a BigInt or a number)
export function fmt(n) {
  const v = typeof n === "bigint" ? n : BigInt(Math.round(Number(n) || 0));
  const neg = v < 0n, d = (neg ? -v : v).toString();
  return (neg ? "-" : "") + d.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// the listing fee: flat + ceil(total * bp / 10000), at most `most` when that is above 0, never below 0 (the server's rule)
export function fee({ flat, bp, most }, total) {
  const t = BigInt(total), b = BigInt(bp), F = BigInt(flat), M = BigInt(most);
  const p = t * b;
  let f = F + (p > 0n ? (p + 9999n) / 10000n : p / 10000n);
  if (M > 0n && f > M) f = M;
  return f < 0n ? 0n : f;
}

// typing into a number field: digits only, no more than `hi` (an empty field stays empty)
export function typedDigits(text, hi = null) {
  let v = String(text || "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (v && hi != null && BigInt(v) > BigInt(hi)) v = String(hi);
  return v;
}
// - and +: one step from the value, kept within lo..hi (from an empty field: the end it moves away from)
export function stepped(value, d, lo, hi) {
  const L = BigInt(lo), H = hi != null && BigInt(hi) >= L ? BigInt(hi) : null;
  const cur = whole(value);
  let v = cur == null ? (d > 0 ? L - 1n : L + 1n) : cur;
  v += BigInt(d);
  if (v < L) v = L;
  if (H != null && v > H) v = H;
  return v.toString();
}

// ---- the form --------------------------------------------------------------------------------------------------------
// The fields of the view shown, and what was typed into them and not sent yet (kept over a push: the server's next view
// draws the same field again with what the player typed). Two forms: the window's (modal false) and the confirm's.
export class MarketForm {
  constructor() { this.view = parseView(""); this.typed = [new Map(), new Map()]; }
  setView(view) { this.view = view; }
  clearTyped() { this.typed = [new Map(), new Map()]; }
  fieldRows(modal) { return this.view.rows.filter((r) => r.modal === modal && (r.k === "input" || r.k === "num" || r.k === "hold")); }
  value(name, modal = false) {
    const t = this.typed[modal ? 1 : 0];
    if (t.has(name)) return t.get(name);
    const r = this.fieldRows(modal).find((x) => x.f[1] === name);
    return r ? String((r.k === "hold" ? r.f[2] : r.f[3]) ?? "") : "";
  }
  set(name, modal, value) { this.typed[modal ? 1 : 0].set(name, String(value)); }
  feeRule(modal) {
    const r = this.view.rows.find((x) => x.modal === modal && x.k === "fee");
    return r ? { flat: whole(r.f[1]) ?? 0n, bp: whole(r.f[2]) ?? 0n, most: whole(r.f[3]) ?? 0n } : null;
  }
  // the fee as the fields stand, or null (no fee row, or no amount or price typed)
  feeNow(modal) {
    const rule = this.feeRule(modal);
    if (!rule) return null;
    const a = whole(this.value("amount", modal)), p = whole(this.value("price", modal));
    return a == null || p == null ? null : fee(rule, a * p);
  }
  // a `sum` or `live` row's arithmetic: amount x unit + added ("fee": the fee now; a unit "in:<field>": that field)
  // -> {v, n, u} (BigInts) or null
  sumOf(amountField, unit, added, modal) {
    const a = whole(this.value(amountField, modal));
    if (a == null) return null;
    const u = whole(String(unit || "").startsWith("in:") ? this.value(unit.slice(3), modal) : unit);
    if (u == null) return null;
    const add = added === "fee" ? this.feeNow(modal) ?? 0n : whole(added) ?? 0n;
    return { v: a * u + add, n: a, u };
  }
  // a `live` button's label: {n} the amount, {u} the unit, {sum} the total (as the fields stand)
  liveLabel(r, modal) {
    const s = this.sumOf(r.f[5], r.f[6], r.f[7], modal);
    let label = r.f[2] || "";
    if (s) label = label.replace(/\{n\}/g, fmt(s.n)).replace(/\{u\}/g, fmt(s.u)).replace(/\{sum\}/g, fmt(s.v));
    return label;
  }
  // what a press sends: [[name, value], ...]: the form's fields, then in.fee, then each list's room
  pairs(modal, caps = {}) {
    const out = [];
    for (const r of this.fieldRows(modal)) out.push([`in.${r.f[1]}`, this.value(r.f[1], modal)]);
    const f = this.feeNow(modal);
    if (f != null) out.push(["in.fee", f.toString()]);
    for (const name of LISTS) if (caps[name] > 0) out.push([`in.cap.${name}`, String(Math.min(CAP_MOST, caps[name]))]);
    return out;
  }
}

// ---- the confirm's wait ----------------------------------------------------------------------------------------------
// A confirm's action takes no press until its wait is over, counted from when that confirm came up: the same confirm
// pushed again keeps its wait, another one (or none, then one) starts it again. update(view, now) each view; left(now).
export class ConfirmWait {
  constructor() { this.title = null; this.since = 0; this.ms = 0; }
  update(view, now) {
    const m = view.modal;
    if (!m) { this.title = null; this.since = 0; this.ms = 0; return; }
    if (m.title !== this.title) { this.title = m.title; this.since = now; }
    this.ms = m.ms;
  }
  left(now) { return this.title == null ? 0 : Math.max(0, this.since + this.ms - now); }
}

// The busy veil of a press: shown after BUSY_SHOW_MS, given up after BUSY_GIVE_UP_MS. press(now), answered(),
// state(now) -> "idle" | "waiting" (no veil yet) | "veil" | "gave-up" (once: the window says so and asks again).
export class Busy {
  constructor() { this.at = 0; }
  press(now) { this.at = now; }
  opening(now) { this.at = now - BUSY_SHOW_MS; }   // (a window shown before its view: the veil at once)
  answered() { this.at = 0; }
  state(now) {
    if (!this.at) return "idle";
    const d = now - this.at;
    if (d >= BUSY_GIVE_UP_MS) { this.at = 0; return "gave-up"; }
    return d >= BUSY_SHOW_MS ? "veil" : "waiting";
  }
}

// Escape in the window, one thing a press, topmost first: a field lets go of the keyboard (what it holds stays); the
// open dropdown shuts; the confirm goes back (as its Back button: unless its press still waits for the answer); the
// window closes. -> "blur" | "menu" | "back" | "busy" | "close"
export function escapeStep({ field = false, menu = false, confirm = false, busy = false }) {
  if (field) return "blur";
  if (menu) return "menu";
  if (confirm) return busy ? "busy" : "back";
  return "close";
}
