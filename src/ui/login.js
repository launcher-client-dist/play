// The screens before the world. The login, the create-account form and the waiting line wear the modern card (ui/pregame.js,
// src/pregame/pregame.css): the town blurred behind, the gold logo, a dark card, the desktop game's invitation, the language
// switch, the version line. The character list ("Seus Personagens" with its gold "Jogar"), the new character and the
// messages (outdated, disconnected) keep the real client's dialog look for now. Only the look: what a button does is the
// page's (app.js passes it).
import { WORDS } from "./words.js";
import { logoUrl } from "./look.js";
import { CLIENT_VERSION } from "../version.js";
import { feedbackLink } from "./feedback.js";
import { topBar, downloadCard, field as l1Field, icon, bare } from "./pregame.js";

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

  // the modern scene (login, create account, the waiting line): the top bar, the logo, `kids`, the invitation (`invite`),
  // the version line at the bottom
  _showL1(kids, { invite = true } = {}) {
    const W = this.W, url = logoUrl();
    const top = url ? h("img", { class: "og-logo l1-logo", src: url, alt: "Opengea" }) : h("h1", { class: "og-logo-text l1-logo-text" }, "Opengea");
    this.box.className = "screen og-title og-l1";
    this.box.replaceChildren(h("div", { class: "og-title-art", "aria-hidden": "true" }),
      h("div", { class: "l1-page" },
        topBar(h, W, this.lang),
        h("main", { class: "og-title-center l1-mid" }, top, ...kids, invite ? downloadCard(h, W) : null),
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
    this._showL1([this.card(W.login, W.loginSub, f, "l1-log")]);
    const first = f.querySelector(saved || account ? "[name=password]" : "input");
    first?.focus();
    return f;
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

  // the character list (the client's "Seus Personagens"): pick one, "Jogar"; `onCreate`: the way to a new character (when
  // the account has a free slot); `notice`: a line above the list; `chosen`: the one picked at first
  characters(chars, onPick, { onCreate = null, notice = "", chosen: first = 0 } = {}) {
    const W = this.W;
    let chosen = Math.min(Math.max(first, 0), chars.length - 1);
    const rows = chars.map((c, i) => h("button", { class: `og-char${i === chosen ? " on" : ""}`, type: "button", "data-i": i,
      onclick: (ev) => { chosen = i; for (const b of list.children) b.classList.toggle("on", b === ev.currentTarget); },
      ondblclick: () => onPick(chars[i]) },
    h("span", { class: "og-char-n og-outline" }, `${i + 1}.`),
    h("span", { class: "og-char-name og-outline" }, c.Name, h("small", {}, `${W.level}: ${c.Level ?? "?"}${c.World ? ` | ${W.world}: ${c.World}` : ""}`))));
    const list = h("div", { class: "og-chars og-well" }, rows);
    this._show([h("section", { class: "og-charsel" }, h("h2", { class: "og-thick og-outline" }, W.chars),
      notice ? h("p", { class: "og-notice og-outline", role: "status" }, notice) : null, list,
      h("button", { class: "og-btn og-btn-gold og-thick og-outline", type: "button", onclick: () => onPick(chars[chosen]) }, W.play),
      onCreate ? h("button", { class: "og-textbtn og-outline", type: "button", onclick: onCreate }, W.newChar) : null)]);
  }

  // a new character (the client's "Criar Personagem"): its name, its sex (male first), the world (one: shown; several: a
  // choice); `keep` refills what was chosen after a refusal; `onBack`: back to the list, or to the login for an account
  // with no character yet
  newCharacter({ worlds = [], error = "", notice = "", keep = {}, onSubmit, onBack }) {
    const W = this.W;
    let female = !!keep.female;
    const sex = (isFemale, label) => h("button", { class: `og-btn og-btn-small og-outline og-sex${female === isFemale ? " on" : ""}`, type: "button",
      "aria-pressed": String(female === isFemale), "data-female": String(isFemale),
      onclick: (ev) => { female = isFemale; for (const b of ev.currentTarget.parentNode.children) { const on = b === ev.currentTarget; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); } } }, label);
    const names = worlds.map((w) => w.Name).filter(Boolean);
    const world = names.length > 1
      ? h("select", { class: "og-input", name: "world" }, names.map((n) => h("option", { value: n, selected: n === keep.world }, n)))
      : h("span", { class: "og-input og-fixed", "data-world": names[0] || "" }, names[0] || "—");
    const line = error ? h("p", { class: "og-error og-outline", role: "alert" }, error)
      : notice ? h("p", { class: "og-notice og-outline", role: "status" }, notice) : h("p", { class: "og-hint og-outline" }, W.charRule);
    const f = h("form", { class: "login newchar", autocomplete: "off", novalidate: true },
      h("div", { class: "og-well" },
        h("label", { class: "og-row og-wide" }, h("span", { class: "og-label og-thick og-outline" }, W.charName),
          h("span", { class: "og-field" }, h("input", { class: "og-input", name: "name", placeholder: W.typeHere, autocomplete: "off",
            autocapitalize: "words", spellcheck: "false", maxlength: 40, value: keep.name || null }))),
        h("div", { class: "og-row og-sexes", role: "group" }, sex(false, W.sexMale), sex(true, W.sexFemale)),
        h("label", { class: "og-row" }, h("span", { class: "og-label og-thick og-outline" }, W.worldLabel), h("span", { class: "og-field" }, world))),
      line,
      h("button", { class: "og-btn og-btn-wide og-thick og-outline", type: "submit" }, W.newChar),
      onBack ? h("button", { class: "og-textbtn og-outline", type: "button", onclick: onBack }, W.back) : null);
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      onSubmit({ name: d.name ?? "", female, world: d.world ?? (names[0] || "") });
    });
    this._show([this.dialog(W.newChar, f, { onClose: onBack, cls: "og-create" })]);
    f.querySelector("input")?.focus();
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
