// A phone's first visit: once, after entering the world, a card with four short tips (walk, attack, loot, sit); once the
// card is closed, one line about putting the page on the home screen (Android: the browser's own install question;
// iPhone Safari: Share, then "Add to Home Screen"). Each is shown once per browser (its own storage key); storage
// refused: once per page load, never an error. A desktop (a mouse, a large screen) gets none. The card replaces the faint
// walking line (ui/walkhint.js) the first time, so the two never show together.
import { installPath, runsInstalled, askInstall, iosDevice, android, installState } from "./install.js";

export const TIPS_KEY = "og.firstTips";
export const HOME_KEY = "og.homeTip";

export const TIP_WORDS = {
  pt: { title: "Primeiros passos", got: "Entendi", close: "Fechar",
    walk: "Andar: use o joystick ou segure o dedo no chão.", attack: "Atacar: toque no monstro ou no botão de alvo.",
    loot: "Saquear: toque na bolsa no chão ou no botão da bolsa, ao lado do alvo.", sit: "Sentar: no chat, toque em ☺ e escolha Sentar." },
  en: { title: "First steps", got: "Got it", close: "Close",
    walk: "Walk: use the stick or hold a finger on the ground.", attack: "Attack: tap a monster or the target button.",
    loot: "Loot: tap a bag on the ground or the bag button beside the target button.", sit: "Sit: in the chat, tap ☺ and pick Sit." },
  es: { title: "Primeros pasos", got: "Entendido", close: "Cerrar",
    walk: "Caminar: usa el joystick o mantén el dedo en el suelo.", attack: "Atacar: toca al monstruo o el botón de objetivo.",
    loot: "Saquear: toca la bolsa en el suelo o el botón de la bolsa, junto al objetivo.", sit: "Sentarse: en el chat, toca ☺ y elige Sentarse." },
  zh: { title: "新手入门", got: "知道了", close: "关闭",
    walk: "行走：使用摇杆，或用手指按住地面。", attack: "攻击：点击怪物或目标按钮。",
    loot: "拾取：点击地上的袋子，或目标按钮旁的袋子按钮。", sit: "坐下：在聊天中点击 ☺ 并选择“坐下”。" },
};
export const HOME_WORDS = {
  pt: { ios: "Para jogar como app: toque em Compartilhar e depois em “Adicionar à Tela de Início”.", prompt: "Jogue como app: adicione à tela inicial.", install: "Adicionar", close: "Fechar" },
  en: { ios: "To play like an app: tap Share, then “Add to Home Screen”.", prompt: "Play like an app: add the page to your home screen.", install: "Add", close: "Close" },
  es: { ios: "Para jugar como app: toca Compartir y luego “Añadir a pantalla de inicio”.", prompt: "Juega como app: añade la página a tu pantalla de inicio.", install: "Añadir", close: "Cerrar" },
  zh: { ios: "像应用一样游玩：点击“分享”，然后选择“添加到主屏幕”。", prompt: "像应用一样游玩：把页面添加到主屏幕。", install: "添加", close: "关闭" },
};
export const TIP_ICONS = { walk: "🕹️", attack: "⚔️", loot: "🎒", sit: "☺" };

const storage = (s) => { try { return s === undefined ? globalThis.localStorage : s; } catch { return null; } };
export const seen = (key, store) => { try { return storage(store)?.getItem(key) === "1"; } catch { return false; } };
const remember = (key, store) => { try { storage(store)?.setItem(key, "1"); } catch { /* refused: it shows again next visit */ } };

const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// root: the world's element; enabled: a phone (touch and a small screen) -> { card, shown } ; null card where nothing shows
// win: window (the install event, the user agent); store: localStorage
export function firstTips(root, { lang = "pt", enabled = false, store, win = globalThis.window } = {}) {
  const out = { card: null, home: null, closeCard() {}, closeHome() {} };
  if (!enabled) return out;
  const W = TIP_WORDS[lang] || TIP_WORDS.en, H = HOME_WORDS[lang] || HOME_WORDS.en;
  const s = storage(store);
  let done = false;   // (this page load: each shows once even where storage is refused)

  const showHome = () => {
    if (seen(HOME_KEY, s) || out.home) return;
    const nav = win?.navigator || {}, ua = nav.userAgent || "", mtp = nav.maxTouchPoints || 0;
    const draw = () => {
      if (out.home || seen(HOME_KEY, s)) return;
      const st = installState();
      const path = installPath({ ua, maxTouchPoints: mtp, installed: st.installed || runsInstalled(win), prompt: st.prompt });
      if (!path) return;
      const bar = out.home = mk("div", "home-tip og-outline");
      bar.setAttribute("role", "status");
      bar.append(mk("span", "home-tip-text", path === "ios" ? H.ios : H.prompt));
      if (path === "prompt") {
        const go = mk("button", "og-btn og-btn-small", H.install);
        go.type = "button";
        go.onclick = () => { askInstall(win); out.closeHome(); };
        bar.append(go);
      }
      const x = mk("button", "tips-x og-btn og-btn-small", "×");
      x.type = "button"; x.title = H.close; x.setAttribute("aria-label", H.close);
      x.onclick = () => out.closeHome();
      bar.append(x);
      root.append(bar);
    };
    draw();
    // Android: the browser's install event can come after the card closed; the line shows when it does
    if (!out.home && android(ua) && win?.addEventListener) win.addEventListener("beforeinstallprompt", () => setTimeout(draw, 0), { once: true });
  };
  out.closeHome = () => { out.home?.remove?.(); remember(HOME_KEY, s); };

  out.closeCard = () => {
    if (!out.card) return;
    out.card.remove();
    out.card = null;
    remember(TIPS_KEY, s);
    showHome();
  };
  if (!seen(TIPS_KEY, s) && !done) {
    done = true;
    const card = out.card = mk("div", "tips-card og-outline");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", W.title);
    const x = mk("button", "tips-x og-btn og-btn-small", "×");
    x.type = "button"; x.title = W.close; x.setAttribute("aria-label", W.close);
    x.onclick = () => out.closeCard();
    card.append(x, mk("div", "tips-title", W.title));
    const ul = mk("ul", "tips-list");
    for (const k of ["walk", "attack", "loot", "sit"]) {
      const li = mk("li", `tips-${k}`);
      li.append(mk("span", "tips-icon", TIP_ICONS[k]), mk("span", "tips-text", W[k]));
      ul.append(li);
    }
    const ok = mk("button", "tips-ok og-btn", W.got);
    ok.type = "button";
    ok.onclick = () => out.closeCard();
    card.append(ul, ok);
    root.append(card);
  } else showHome();   // (the card was seen on an earlier visit: only the home-screen line, if not seen)
  return out;
}
