// The screens before the world. The login, the create-account form and the waiting line wear the modern card (ui/pregame.js,
// src/pregame/pregame.css): the town blurred behind, the gold logo, a dark card, the desktop game's invitation, the language
// switch, the version line. The character list ("Seus Personagens" with its gold "Jogar"), the new character and the
// messages (outdated, disconnected) keep the real client's dialog look for now. Only the look: what a button does is the
// page's (app.js passes it).
import { WORDS } from "./words.js";
import { logoUrl } from "./look.js";
import { CLIENT_VERSION } from "../version.js";
import { feedbackLink } from "./feedback.js";
import { installLine } from "./install.js";
import { topBar, downloadCard, field as l1Field, icon, bare, fill, classArt, RULES_UI, squireFigure } from "./pregame.js";

const REMEMBER = "og.account";   // (this browser keeps the account NAME only, never the password)

export function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "class") n.className = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
}

const remembered = () => { try { return localStorage.getItem(REMEMBER) || ""; } catch { return ""; } };
const remember = (name) => { try { if (name) localStorage.setItem(REMEMBER, name); else localStorage.removeItem(REMEMBER); } catch { /* no storage */ } };

export class Screens {
  // box: the page's #screen; lang: pt | en | es
  constructor(box, lang = "pt") {
    this.box = box;
    this.lang = lang;
    this.W = WORDS[lang] || WORDS.en;
  }

  // the scene every screen sits on: the town, the logo, the version line; `kids` in the middle
  _show(kids, { logo = true, cls = "" } = {}) {
    const url = logoUrl();
    const top = logo ? (url ? h("img", { class: "og-logo", src: url, alt: "Opengea" }) : h("h1", { class: "og-logo-text og-thick og-outline" }, "Opengea")) : null;
    this.box.className = `screen og-title ${cls}`;
    this.box.replaceChildren(h("div", { class: "og-title-art", "aria-hidden": "true" }),
      h("main", { class: "og-title-center" }, top, ...kids),
      h("div", { class: "og-version og-outline" }, `${this.W.version}: ${CLIENT_VERSION} · ${this.W.web} · `, feedbackLink(this.lang, "og-feedback")));
    this.box.hidden = false;
  }

  // the modern scene (login, create account, the waiting line, the character list): the top bar, the logo, `kids`, the
  // invitation (`invite`), the version line at the bottom. `top: "small"`: the logo small in the top bar's left (the list),
  // no language switch there (it reloads the page: the signed-in list would be lost); `cls`: the scene's own class
  // `langs`: the language switch (the login and the rules: nothing signed in yet; the list and the new character: none,
  // a switch reloads the page and the sign-in would be lost)
  _showL1(kids, { invite = true, top = "big", cls = "", langs = top !== "small" } = {}) {
    const W = this.W, url = logoUrl();
    const logo = (c) => (url ? h("img", { class: `og-logo ${c}`, src: url, alt: "Opengea" }) : h("h1", { class: `og-logo-text ${c}-text` }, "Opengea"));
    const small = top === "small";
    this._modalEl = null;
    this.box.className = `screen og-title og-l1 ${cls}`.trim();
    this.box.replaceChildren(h("div", { class: "og-title-art", "aria-hidden": "true" }),
      h("div", { class: "l1-page" },
        topBar(h, W, this.lang, { left: small ? logo("l1-toplogo") : null, langs }),
        h("main", { class: "og-title-center l1-mid" }, small ? null : logo("l1-logo"), ...kids, invite ? downloadCard(h, W) : null),
        h("footer", { class: "l1-foot" },
          h("p", { class: "l1-ver" }, `${W.version}: ${CLIENT_VERSION} · ${W.web} · `, feedbackLink(this.lang, "og-feedback")))));
    this.box.hidden = false;
  }

  // the card: a pixel title, a line under it, the body
  card(title, sub, body, cls = "") {
    return h("section", { class: `l1-card ${cls}`.trim(), "aria-label": title },
      h("h1", { class: "l1-h" }, title), sub ? h("p", { class: "l1-sub" }, sub) : null, ...[body].flat());
  }

  // a dialog with the game's title bar (and a close X when onClose)
  dialog(title, body, { onClose = null, cls = "" } = {}) {
    return h("section", { class: `og-dialog ${cls}`, role: "dialog", "aria-label": title },
      h("header", { class: "og-dialog-head og-thick og-outline" }, title,
        onClose ? h("button", { class: "og-x", type: "button", "aria-label": this.W.close, onclick: onClose }) : null),
      ...[body].flat());
  }

  // the login form: account, password (direct mode: the character and its id too), remember-account, an error line
  login({ direct = false, error = "", notice = "", account = "", onSubmit, onCreate = null }) {
    const W = this.W, saved = remembered();
    const field = (label, ico, attrs) => l1Field(h, bare(label), ico, { class: "l1-in", placeholder: W.typeHere, ...attrs });
    const err = error ? h("p", { class: "og-error l1-msg", role: "alert" }, error) : notice ? h("p", { class: "og-notice l1-msg", role: "status" }, notice) : null;
    const box = h("input", { type: "checkbox", name: "remember", class: "og-check-input", checked: !!saved });
    const f = h("form", { class: `login l1-form${direct ? " l1-direct" : ""}`, autocomplete: "on" },
      field(W.account, "user", { name: "login", required: true, autocomplete: "username", placeholder: W.phAccount, value: account || saved || null }),
      field(W.password, "lock", { name: "password", type: "password", required: true, autocomplete: "current-password", placeholder: W.phPassword }),
      direct ? field(W.character, "user", { name: "name", required: true }) : null,
      direct ? field(W.charId, "hash", { name: "id", type: "number", required: true, min: 1 }) : null,
      h("label", { class: "l1-check" }, box, h("i", { class: "l1-box" }, icon("check")), h("span", {}, W.remember)),
      err,
      h("button", { class: "l1-btn l1-go l1-big l1-enter", type: "submit" }, icon("play"), h("span", {}, W.enter)),
      onCreate ? h("div", { class: "l1-or" }, W.noAccount) : null,
      onCreate ? h("button", { class: "l1-btn og-textbtn l1-create", type: "button", onclick: onCreate }, icon("plus"), h("span", {}, W.create)) : null);
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      remember(box.checked ? d.login : "");
      onSubmit({ login: d.login, password: d.password, name: d.name, id: d.id ? +d.id : null });
    });
    // a phone or tablet: "Install app" (and on Android "Full screen now") under the form, where the browser can (ui/install.js)
    const inst = installLine({ make: (k) => this._installPiece(k), openSteps: () => this._installSteps() });
    this._showL1([this.card(W.login, W.loginSub, inst ? [f, inst] : f, "l1-log")]);
    const first = f.querySelector(saved || account ? "[name=password]" : "input");
    first?.focus();
    return f;
  }

  // the install line's pieces in the card's look: the line, "Install app", "Full screen now"
  _installPiece(kind) {
    const W = this.W;
    if (kind === "line") return h("div", { class: "l1-inst" });
    if (kind === "install") return h("button", { class: "l1-minor l1-inst-btn", type: "button" }, icon("install"), h("span", {}, W.installApp));
    return h("button", { class: "l1-minor l1-full-btn", type: "button" }, icon("expand"), h("span", {}, W.fullscreenNow));
  }

  // iPhone and iPad Safari (no install question of its own): the two steps, Share then "Add to Home Screen", with their
  // icons as Safari draws them
  _installSteps() {
    const W = this.W;
    const ok = h("button", { class: "l1-btn l1-go l1-big l1-ios-ok", type: "button", onclick: () => this._closeModal() }, W.gotIt);
    const step = (n, ico, text) => h("li", {}, h("span", { class: "l1-ios-n" }, String(n)), h("span", { class: "l1-ios-ico" }, icon(ico)), h("span", { class: "l1-ios-t" }, text));
    this._modal(h("section", { class: "l1-dlg l1-ios" },
      h("div", { class: "l1-dlg-hd" }, h("i", {}, icon("install")), h("h2", { class: "l1-h" }, W.iosTitle)),
      h("ol", { class: "l1-ios-steps" }, step(1, "share", W.iosStep1), step(2, "addbox", W.iosStep2)),
      h("p", { class: "l1-ios-after" }, W.iosAfter), ok), W.iosTitle, ".l1-inst-btn");
    ok.focus();
  }

  // the create-account form: account, e-mail, password, the password again; `keep` refills what was typed (never the passwords)
  create({ error = "", keep = {}, onSubmit, onBack }) {
    const W = this.W;
    const field = (label, ico, attrs) => l1Field(h, bare(label), ico, { class: "l1-in", required: true, ...attrs });
    const err = error ? h("p", { class: "og-error l1-msg", role: "alert" }, error) : h("p", { class: "og-hint l1-hint" }, W.passRule);
    const f = h("form", { class: "login create l1-form", autocomplete: "on", novalidate: true },
      field(W.account, "user", { name: "login", autocomplete: "username", placeholder: W.phNewAccount, value: keep.login || null }),
      field(W.email, "mail", { name: "email", type: "email", autocomplete: "email", placeholder: W.phEmail, value: keep.email || null }),
      h("div", { class: "l1-two" },
        field(W.password, "lock", { name: "password", type: "password", autocomplete: "new-password", placeholder: W.phNewPass }),
        field(W.repeat, "lock", { name: "again", type: "password", autocomplete: "new-password", placeholder: W.phAgain })),
      err,
      h("button", { class: "l1-btn l1-go l1-big", type: "submit" }, icon("plus"), h("span", {}, W.create)),
      h("button", { class: "l1-btn og-textbtn l1-back", type: "button", onclick: onBack }, icon("back"), h("span", {}, W.back)));
    f.addEventListener("submit", (ev) => { ev.preventDefault(); onSubmit(Object.fromEntries(new FormData(f))); });
    this._showL1([this.card(W.create, W.createSub, f, "l1-reg")]);
    f.querySelector(error && keep.login ? "[name=password]" : "input")?.focus();
    return f;
  }

  // a message in the dialog (connecting, entering...), with a pulse while it waits
  status(text) { this._showL1([this.card(this.W.login, null, h("div", { class: "og-status l1-status", role: "status" }, h("span", { class: "og-spin l1-spin" }), h("span", {}, text)), "l1-wait")]); }

  // The login queue before the world (ui/queue.js reads it): one box in the confirm windows' look over the dark scene,
  // the server's place in line, or before a season opens its countdown; Cancelar (and Escape) leaves the line through
  // `onCancel`. -> {update(view), close()}: update draws a queueView (each second while counting, the same nodes kept, so
  // the focus stays on Cancelar); close stops listening for Escape.
  queue({ onCancel }) {
    const W = this.W;
    const title = h("h2", { class: "l1-h l1-q-title", id: "l1-q-title", "aria-live": "polite" });
    const body = h("div", { class: "l1-q-body" });
    const cancel = h("button", { class: "l1-btn l1-cancel l1-q-cancel", type: "button", onclick: () => leave() }, icon("back"), h("span", {}, W.cancel));
    const box = h("section", { class: "l1-dlg l1-sm l1-queue", role: "region", "aria-labelledby": "l1-q-title" },
      h("div", { class: "l1-dlg-hd" }, h("i", {}, icon("hourglass")), title), body, cancel);
    const keys = new AbortController();
    let gone = false, shape = "";
    const leave = () => { if (gone) return; gone = true; cancel.disabled = true; keys.abort(); onCancel(); };
    document.addEventListener("keydown", (ev) => {
      if (!box.isConnected) { keys.abort(); return; }
      if (ev.key === "Escape") { ev.preventDefault(); leave(); }
    }, { signal: keys.signal });
    let clock = null, entering = null, number = null;
    const update = (v) => {
      box.dataset.kind = v.timed ? "season" : "full";
      if (title.textContent !== v.title) title.textContent = v.title;
      const now = v.timed ? `t|${v.before}|${v.after}` : `f|${v.before}|${v.after}`;
      if (now !== shape) {   // (the lines made again only when their words change; the clock and the number in place)
        shape = now;
        if (v.timed) {
          clock = h("b", { class: "l1-q-clock" });
          number = null;
          entering = h("p", { class: "l1-q-entering", role: "status", hidden: true });
          body.replaceChildren(h("p", { class: "l1-q-opens" }, v.before, clock, v.after),
            h("p", { class: "l1-q-lines" }, v.lines.flatMap((l, i) => (i ? [h("br"), l] : [l]))), entering);
        } else {
          number = h("b", { class: "l1-q-num" });
          clock = entering = null;
          body.replaceChildren(h("p", { class: "l1-q-pos" }, v.before, number, v.after));
        }
      }
      if (clock && clock.textContent !== v.clock) clock.textContent = v.clock;
      if (number && number.textContent !== v.number) number.textContent = v.number;
      if (entering) { entering.hidden = !v.entering; entering.textContent = v.entering || ""; }
    };
    this._showL1([box], { invite: false, top: "small", cls: "l1-queued" });
    cancel.focus({ preventScroll: true });
    return { update, close: () => keys.abort(), box };
  }

  // the character list (the client's "Seus Personagens"), as cards: each one's figure (its class's outfit), name, level,
  // world and class; one picked (bigger, "Selecionado"), "Jogar com <name>"; a card picks, a double click plays.
  // `onCreate`: the empty slot's card (a free slot); `slots`: the account's slots (the line "3 de 4 espaços usados");
  // `notice`: a line above the cards; `chosen`: the one picked at first; `onDelete(c, password)`: called after the
  // desktop's two steps (the account's password, then "Tem certeza?"), resolving {error} on a refusal; `onLogout`: back to
  // the login; `closed(c)`: the character is of a closed world (a season's frozen one: net/worlds.js), its card greyed with
  // "<world>: congelado" on its line; picking it shows `closedNote(c)` in the notice line and Play sends nothing
  characters(chars, onPick, { onCreate = null, notice = "", chosen: first = 0, slots = null, onDelete = null, onLogout = null,
    closed = () => false, closedNote = () => "" } = {}) {
    const W = this.W;
    let chosen = Math.min(Math.max(first, 0), chars.length - 1);
    const line = (c, withClass = false) => [fill(W.lineLevel, c.Level ?? "?"), withClass && c.Class ? classArt(c.Class).name : null,
      c.World ? fill(closed(c) ? W.worldFrozen : W.lineWorld, c.World) : null].filter(Boolean).join(" · ");
    // Play (the button, a double click) on a closed world's character: its notice, nothing sent
    const tryPlay = (i) => { if (closed(chars[i])) { pick(i); return; } onPick(chars[i]); };
    const figure = (c, cls) => {
      const a = classArt(c.Class, c.Gender);
      return a.figure ? h("img", { class: cls, src: a.figure, alt: "" })
        : a.icon ? h("img", { class: `${cls} l1-fig-icon`, src: a.icon, alt: "" }) : h("span", { class: `${cls} l1-fig-none` }, (c.Name || "?").slice(0, 1));
    };
    const pill = (c) => {
      const a = classArt(c.Class);
      return a.name ? h("span", { class: "l1-cls" }, a.icon ? h("img", { src: a.icon, alt: "" }) : null, a.name) : null;
    };
    const cards = chars.map((c, i) => h("button", { class: `og-char l1-char${i === chosen ? " on" : ""}${closed(c) ? " l1-closed" : ""}`, type: "button", "data-i": i,
      "aria-pressed": String(i === chosen), onclick: () => pick(i), ondblclick: () => tryPlay(i) },
    h("span", { class: "l1-sel" }, W.selected),
    // (one layer filling the button: a button lays its content out at the content's height, so the figure's row needs a box
    // of the card's own height)
    h("span", { class: "l1-char-in" },
      h("span", { class: "l1-fig" }, figure(c, "l1-fig-img")),
      h("span", { class: "l1-info" }, h("b", { class: "og-char-name l1-name" }, c.Name), h("span", { class: "l1-line" }, line(c)), pill(c)))));
    // the empty slot: its text is only "Criar Personagem" (the "Espaço vazio" under it is drawn from data-sub)
    const empty = onCreate ? h("button", { class: "og-textbtn l1-char l1-empty", type: "button", onclick: onCreate, "data-sub": W.emptySlot },
      h("span", { class: "l1-plus", "aria-hidden": "true" }, icon("plus")), W.newChar) : null;
    const playLabel = h("span", {}, fill(W.playWith, chars[chosen]?.Name ?? ""));
    const play = h("button", { class: "og-btn-gold l1-btn l1-go l1-big l1-play", type: "button", onclick: () => tryPlay(chosen) }, icon("play"), playLabel);
    // the notice line: the list's own notice, or the picked character's closed-world notice (an alert: it answers a pick)
    const note = h("p", { class: "og-notice l1-msg", role: "status" });
    const showNote = () => {
      const c = chars[chosen], shut = !!c && closed(c), text = shut ? closedNote(c) : notice;
      note.textContent = text || "";
      note.hidden = !text;
      note.className = shut ? "og-error l1-msg l1-world-note" : "og-notice l1-msg";
      note.setAttribute("role", shut ? "alert" : "status");
      play.classList.toggle("l1-off", shut);
      play.setAttribute("aria-disabled", String(shut));
    };
    const del = onDelete ? h("button", { class: "l1-minor l1-del", type: "button", onclick: () => this._deleteStep1(chars[chosen], onDelete) }, icon("trash"), h("span", {}, W.deleteChar)) : null;
    const out = onLogout ? h("button", { class: "l1-minor l1-out", type: "button", onclick: onLogout }, icon("logout"), h("span", {}, W.logout)) : null;
    const pick = (i) => {
      chosen = i;
      cards.forEach((b, j) => { b.classList.toggle("on", j === i); b.setAttribute("aria-pressed", String(j === i)); });
      playLabel.textContent = fill(W.playWith, chars[i].Name);
      showNote();
    };
    showNote();
    const used = Number.isFinite(slots) ? fill(W.slotsUsed, chars.length, slots) : W.chooseWho;
    this._line = line;
    this._figure = figure;
    this._showL1([h("section", { class: "og-charsel l1-s2", "aria-label": W.chars },
      h("h1", { class: "l1-h l1-s2-h" }, W.chars), h("p", { class: "l1-sub l1-s2-sub" }, used),
      note,
      h("div", { class: `l1-cards n${cards.length + (empty ? 1 : 0)}` }, cards, empty),
      h("div", { class: "l1-go-row" }, play, del || out ? h("div", { class: "l1-minors" }, del, out) : null))],
    { invite: false, top: "small", cls: "l1-list" });
  }

  // deleting, step 1 (the desktop's order): who, the warning in plain words, the account's password; nothing is sent yet
  _deleteStep1(c, onDelete, { error = "" } = {}) {
    if (!c) return;
    const W = this.W;
    const f = h("form", { class: "l1-delform", autocomplete: "off", novalidate: true },
      l1Field(h, W.accountPassword, "lock", { class: "l1-in", name: "password", type: "password", autocomplete: "current-password", required: true }),
      error ? h("p", { class: "og-error l1-msg", role: "alert" }, error) : null,
      h("div", { class: "l1-dlg-btns" },
        h("button", { class: "l1-btn l1-cancel", type: "button", onclick: () => this._closeModal() }, W.cancel),
        h("button", { class: "l1-btn l1-red l1-big", type: "submit" }, icon("trash"), h("span", {}, W.deleteBtn))));
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const input = f.querySelector("[name=password]");
      if (!input.value) { input.focus(); return; }
      this._deleteStep2(c, input.value, onDelete);
    });
    this._modal(h("section", { class: "l1-dlg l1-del1" },
      h("span", { class: "l1-step" }, fill(W.stepOf, 1, 2)),
      h("div", { class: "l1-dlg-hd" }, h("i", {}, icon("trash")), h("h2", { class: "l1-h" }, W.deleteChar)),
      h("div", { class: "l1-who" }, h("span", { class: "l1-who-pic" }, this._figure(c, "l1-who-img")),
        h("span", {}, h("b", {}, c.Name), h("span", {}, this._line(c, true)))),
      h("div", { class: "l1-danger" }, icon("warn"), h("span", {}, h("b", {}, W.cantUndo), fill(W.cantUndoWhy, c.Name))),
      f), W.deleteChar);
    f.querySelector("[name=password]").focus();
  }

  // deleting, step 2: "Tem certeza?" (the desktop's words); only here the request goes, once; a refusal goes back to step 1
  // with its line (the password field empty)
  _deleteStep2(c, password, onDelete) {
    const W = this.W;
    let busy = false;
    const yes = h("button", { class: "l1-btn l1-red l1-big l1-yes", type: "button" }, icon("trash"), h("span", {}, W.yesDelete));
    const no = h("button", { class: "l1-btn l1-cancel", type: "button", onclick: () => { if (!busy) this._closeModal(); } }, W.cancel);
    yes.addEventListener("click", async () => {
      if (busy) return;
      busy = true;
      yes.disabled = no.disabled = true;
      yes.lastChild.textContent = W.deleting;
      let r;
      try { r = await onDelete(c, password); } finally { password = ""; busy = false; }
      if (r && r.error) this._deleteStep1(c, onDelete, { error: r.error });
    });
    const parts = fill(W.sureWhy, "\u0000").split("\u0000");
    const p = h("p", {}, parts[0], h("b", {}, c.Name), parts[1] ?? "");
    this._modal(h("section", { class: "l1-dlg l1-sm l1-del2" },
      h("span", { class: "l1-step" }, fill(W.stepOf, 2, 2)),
      h("div", { class: "l1-dlg-hd" }, h("i", {}, icon("warn")), h("h2", { class: "l1-h" }, W.sure)),
      p, h("div", { class: "l1-dlg-btns" }, no, yes)), W.deleteChar);
    yes.focus();
  }

  // one modal over the current screen (Escape or a click outside it closes it, not while the request is out)
  // `back`: what gets the focus when it closes
  _modal(body, label, back = ".l1-del") {
    this._closeModal(false);
    this._modalBack = back;
    const m = h("div", { class: "l1-modal", role: "dialog", "aria-modal": "true", "aria-label": label }, body);
    const free = () => !m.querySelector("button:disabled");
    m.addEventListener("mousedown", (ev) => { if (ev.target === m && free()) this._closeModal(); });
    m.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && free()) this._closeModal(); });
    this.box.append(m);
    this._modalEl = m;
  }

  _closeModal(refocus = true) {
    if (!this._modalEl) return;
    this._modalEl.remove();
    this._modalEl = null;
    if (refocus) this.box.querySelector(this._modalBack || ".l1-del")?.focus({ preventScroll: true });
  }

  // The server rules before the sign-in (net/rules.js holds the flow, the desktop's): the server's title, its line ("read
  // to the end", or "the rules changed" when this browser had accepted an older version), its rules in a box, the
  // punishments line, the version line; "accept" only once the box was scrolled to its end (at once when it all fits);
  // `onAccept(readMs)` resolves false when it failed (the server's "could not save" line, the button again); `onQuit`:
  // the desktop quits the game, the page leaves to the site. Every word is the server's (its `ui` block), drawn as text.
  rules(r, { changed = false, onAccept, onQuit }) {
    const ui = { ...(RULES_UI[r.lang] || RULES_UI.en), ...Object.fromEntries(Object.entries(r.ui || {}).filter(([, v]) => typeof v === "string" && v)) };
    const box = h("div", { class: "l1-rules-box", tabindex: "0", role: "region", "aria-label": r.title },
      h("ol", { class: "l1-rules-list" }, r.items.map((it, i) => h("li", { class: "l1-rule" },
        h("span", { class: "l1-rule-n", "aria-hidden": "true" }, String(i + 1)),
        h("p", {}, it.title ? h("b", {}, it.title) : null, it.title && it.body ? " " : null, it.body || null)))),
      r.footer ? h("p", { class: "l1-rules-foot" }, r.footer) : null);
    const fillBar = h("i", {});
    const bar = h("span", { class: "l1-rules-bar", "aria-hidden": "true" }, fillBar);
    const line = h("p", { class: "og-error l1-msg l1-rules-failed", role: "alert", hidden: true });
    const label = h("span", {}, ui.scroll);
    const accept = h("button", { class: "l1-btn l1-big l1-rules-accept", type: "button", disabled: true }, icon("down"), label);
    const quit = h("button", { class: "l1-minor l1-rules-quit", type: "button", onclick: onQuit }, ui.quit);
    const t0 = performance.now();
    let reached = false, busy = false;
    const check = () => {
      if (!box.isConnected) { removeEventListener("resize", check); return; }
      const max = box.scrollHeight - box.clientHeight;
      fillBar.style.width = `${Math.round((max <= 2 ? 1 : Math.min(1, box.scrollTop / max)) * 100)}%`;
      if (!reached && (max <= 2 || box.scrollTop >= max - 2)) {   // (the end, a pixel or two short of it: zoom rounding)
        reached = true;
        accept.disabled = false;
        accept.classList.add("l1-go");
        accept.replaceChildren(icon("check"), label);
        label.textContent = ui.accept;
      }
    };
    box.addEventListener("scroll", check, { passive: true });
    addEventListener("resize", check);
    accept.addEventListener("click", async () => {
      if (!reached || busy) return;
      busy = true;
      accept.disabled = true;
      label.textContent = ui.sending;
      line.hidden = true;
      let ok;
      try { ok = await onAccept(performance.now() - t0); } catch { ok = false; }
      if (ok === false && accept.isConnected) {
        busy = false;
        accept.disabled = false;
        label.textContent = ui.accept;
        line.textContent = ui.failed;
        line.hidden = false;
      }
    });
    this._showL1([this.card(r.title, changed ? ui.updated : ui.intro,
      [box, bar, line, h("div", { class: "l1-rules-btns" }, accept, quit), h("p", { class: "l1-rules-ver" }, ui.version || "")], "l1-rules")],
    { invite: false, top: "small", langs: true, cls: "l1-rules-screen" });
    requestAnimationFrame(check);
    document.fonts?.ready?.then(check);
    return box;
  }

  // A new character (the desktop's "Criar Personagem": its name, its sex, male first, and the world: one shown, several a
  // choice), as a stage: the Squire every new character is, in the chosen sex's look (the game's own model, its default
  // colours: the server picks the real ones); "Quem é você" (the sex cards and the world); "Seu caminho" (what comes
  // after: information, never a choice); the name, "Voltar" and "Criar Personagem". The same request and checks as
  // before (app.js). `keep` refills what was chosen after a refusal; `onBack`: back to the list, or to the login for an
  // account with no character yet.
  newCharacter({ worlds = [], error = "", notice = "", keep = {}, onSubmit, onBack }) {
    const W = this.W;
    let female = !!keep.female;
    const fig = h("img", { class: "l1-c3-fig", src: squireFigure(female), alt: "" });
    const sexes = [];
    const sex = (isFemale, label) => {
      const b = h("button", { class: `og-sex l1-sexcard${female === isFemale ? " on" : ""}`, type: "button",
        "aria-pressed": String(female === isFemale), "data-female": String(isFemale),
        onclick: () => {
          female = isFemale;
          for (const x of sexes) { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); }
          fig.src = squireFigure(female);
        } },
      // (one layer filling the card: a button lays its content out at the content's height)
      h("span", { class: "l1-sexcard-in" }, h("span", { class: "l1-sexcard-pic" }, h("img", { src: squireFigure(isFemale), alt: "" })), h("span", { class: "l1-sexcard-label" }, label)));
      sexes.push(b);
      return b;
    };
    const names = worlds.map((w) => w.Name).filter(Boolean);
    const world = names.length > 1
      ? h("select", { class: "l1-in l1-select", name: "world" }, names.map((n) => h("option", { value: n, selected: n === keep.world }, n)))
      : h("span", { class: "og-fixed l1-fixed", "data-world": names[0] || "" }, names[0] || "—");
    const line = error ? h("p", { class: "og-error l1-msg", role: "alert" }, error)
      : notice ? h("p", { class: "og-notice l1-msg", role: "status" }, notice) : null;
    const squire = classArt("Squire");
    const later = ["Knight", "Mage", "Rogue"].map((c) => classArt(c));
    const f = h("form", { class: "login newchar l1-c3", autocomplete: "off", novalidate: true },
      h("div", { class: "l1-c3-stage", "aria-hidden": "true" },
        h("span", { class: "l1-c3-badge" }, fill(W.stageBadge, squire.name, 1)),
        h("span", { class: "l1-c3-light" }), fig, h("span", { class: "l1-c3-disc" })),
      h("section", { class: "l1-panel l1-c3-who" },
        h("h2", { class: "l1-h l1-panel-h" }, W.whoAreYou),
        h("div", { class: "og-sexes l1-sexes", role: "group", "aria-label": W.whoAreYou }, sex(false, W.sexMaleShort), sex(true, W.sexFemaleShort)),
        h("div", { class: "l1-field" }, h("span", { class: "l1-label" }, bare(W.worldLabel)), h("span", { class: "l1-input l1-world" }, icon("globe"), world))),
      h("section", { class: "l1-panel l1-c3-path" },
        h("h2", { class: "l1-h l1-panel-h" }, W.yourPath),
        h("div", { class: "l1-path-now" }, h("img", { class: "l1-path-icon", src: squire.icon, alt: "" }),
          h("span", {}, h("b", {}, fill(W.startAs, squire.name)), h("span", {}, W.trainerTeaches))),
        h("div", { class: "l1-path-later" }, later.map((c) => h("span", { class: "l1-cls" }, h("img", { src: c.icon, alt: "" }), c.name))),
        h("p", { class: "l1-path-cost" }, W.classCost)),
      h("section", { class: "l1-panel l1-c3-name" },
        line,
        l1Field(h, bare(W.charName), "user", { class: "l1-in", name: "name", placeholder: W.typeHere, autocomplete: "off",
          autocapitalize: "words", spellcheck: "false", maxlength: 40, value: keep.name || null }),
        h("p", { class: "og-hint l1-hint" }, W.charRule),
        h("div", { class: "l1-c3-btns" },
          onBack ? h("button", { class: "l1-btn og-textbtn l1-back", type: "button", onclick: onBack }, icon("back"), h("span", {}, W.back)) : null,
          h("button", { class: "l1-btn l1-go l1-big l1-c3-create", type: "submit" }, icon("plus"), h("span", {}, W.newChar)))));
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      onSubmit({ name: d.name ?? "", female, world: d.world ?? (names[0] || "") });
    });
    this._showL1([f], { invite: false, top: "small", cls: "l1-create-char" });
    f.querySelector("input[name=name]")?.focus({ preventScroll: true });
    return f;
  }

  // the update screen (the version gate; a refusal notice)
  outdated() {
    const W = this.W;
    this._show([this.dialog(W.login, h("div", { class: "og-well og-msg" },
      h("p", { class: "outdated og-gold og-outline" }, h("strong", {}, W.outdated)), h("p", { class: "og-outline" }, W.outdatedHow),
      h("button", { class: "og-btn og-btn-gold og-thick og-outline", type: "button", onclick: () => location.reload() }, W.reload),
      h("p", { class: "og-hint og-outline" }, W.outdatedHard)))]);
  }

  // the page with no server yet
  soon() { this._show([h("p", { class: "og-soon og-thick og-outline" }, this.W.soon), h("a", { class: "og-link og-outline", href: "https://opengea.tech" }, "opengea.tech")]); }

  // disconnected: why, and the way back
  ended(why) {
    const W = this.W;
    this._show([this.dialog(W.login, h("div", { class: "og-well og-msg" }, h("p", { class: "og-outline" }, W.ended),
      why ? h("p", { class: "og-hint og-outline" }, why) : null,
      h("button", { class: "og-btn og-thick og-outline", type: "button", onclick: () => location.reload() }, W.again)))]);
  }
}
