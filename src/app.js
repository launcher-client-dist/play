// The page: the runtime config, the login, the world. Goal 1: show the world, walk and see.
import { GameSession, gameLang, MSG_CANT_LOGOUT } from "./client.js";
import { Reconnector } from "./net/reconnect.js";
import { connState, connWords } from "./net/unstable.js";
import { keyDirection } from "./world/facing.js";
import { LoginApi } from "./net/login.js";
import { openWorlds, isClosed, worldClosedText } from "./net/worlds.js";
import { seasonOn, seasonOverride } from "./world/seasontree.js";
import { setSeasonGate } from "./world/spells.js";
import { checkSignup } from "./net/signup.js";
import { Grid, worldBases } from "./world/grid.js";
import { findPath, corners, layerNear, stepTo, diagTo, PathFollower } from "./world/path.js";
import { placeAt } from "./world/conditions.js";
import { Follow } from "./world/follow.js"; import { mutes } from "./world/mutes.js";
import { moveBody } from "./world/collide.js";
import { LiveWalls } from "./world/livewalls.js";
import { groundPicture } from "./world/items.js";
import { createView, STAND } from "./view/scene.js";
import { snowBudget } from "./view/snow.js";
import { configUrl } from "./config.js";
import { AssetStore, loadShading, loadRender, loadGrass, loadLids, loadDoors, loadCarts, loadXmasDecor, loadSnowCover, loadHiders } from "./world/assets-cache.js";
import { cartClick } from "./net/mountrecs.js";
import { quickClick } from "./world/cartpose.js";
import { withWalls as withXmasGenWalls, loadXmasGen } from "./world/xmasgen.js";
import { coveredAt, roofCubes } from "./view/levels.js";
import { gridBetween } from "./view/seethrough.js";
import { permanentLight } from "./view/carried.js";
import { loadUi } from "./ui/font.js";
import { useCjkFont, cjkReady } from "./ui/cjk.js";
import { loadZhTexts } from "./world/zhtexts.js";
import { PlateIcons } from "./ui/plateicons.js";
import "./net/partybonusrec.js";
import { wireCursor } from "./ui/cursor.js";
import { Hud } from "./ui/hud.js";
import { ChatBox } from "./ui/chatbox.js";
import { COLORS, messageWords, speakerLine, broadcastOf } from "./ui/chat.js";
import { ScreenMessages, showMessage, CHAR_MS } from "./ui/screenmsg.js";
import { RestartTimer } from "./ui/restarttimer.js";
import { MSG_SHOW } from "./world/messages.data.js";
import { BubbleStack, composeBubble } from "./ui/bubbles.js";
import { NpcTalk } from "./ui/talk.js";
import { Fight } from "./ui/fight.js";
import { Inventory } from "./ui/inventory.js";
import { PanelLayout } from "./ui/panellayout.js";
import { Tooltips } from "./ui/tooltip.js";
import { signClick } from "./world/signs.js";
import "./net/lookrecs.js";   // (the look answers join the table)
import { chaseWalks, reachDistance, leftClickOnCreature } from "./world/fight.js";
import { CLIENT_VERSION } from "./version.js";
import { versionTicket, STATUS_OUTDATED } from "./net/ticket.js";
import { Screens } from "./ui/login.js";
import { QueueClock, queueView } from "./ui/queue.js";
import { rulesGate } from "./ui/rulesgate.js";
import { receipt as rulesReceipt } from "./net/rules.js";
import { loadLook } from "./ui/look.js";
import { WORDS, pageLang, wordsFor, loginError, ACCOUNT_CODES, CHAR_CODES, DELETE_CODES, HTML_LANG } from "./ui/words.js";
import { checkName } from "./net/charname.js";
import { Loading } from "./ui/loading.js";
import { BlankCheck, blankAction } from "./view/blankcheck.js";
import { TOUCH, PHONE, markDocument, renderOptions } from "./ui/device.js";
// a slow device (at most 2 GB or 2 cores, as the browser says): the only one that starts with no shadows; every other
// device, phones too, starts as the desktop's best setting (the player's own choice still wins)
const slowDevice = () => typeof navigator !== "undefined" && ((navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2));
import { wireSound, wireLoginMusic } from "./audio/wire.js";
import { Sight, eyeOf } from "./audio/hearing.js";
import { fullscreenButton, holdScreen, canFullscreen, goFullscreen, watchInstall } from "./ui/install.js";
import { watchPageLeave, closeWarning } from "./ui/pageleave.js";
import { walkHint } from "./ui/walkhint.js";
import { firstTips } from "./ui/firsttips.js";
import { Stick } from "./ui/stick.js";
import { TouchWalk } from "./ui/touchwalk.js";
import { TouchCam } from "./ui/touchcam.js";
import { TurnButtons } from "./ui/turnbuttons.js";
import { CamStick } from "./ui/camstick.js";
import { PotionSlots } from "./ui/potionslots.js";
import { SkillArc, LANDSCAPE as ARC_LANDSCAPE } from "./ui/skillarc.js";
import { AttackButton } from "./ui/attackbutton.js";
import { StopButton } from "./ui/stopbutton.js";
import { CarryButton } from "./ui/carrybutton.js";
import { carryDrop } from "./net/carryrec.js";
import { DeskCam } from "./ui/deskcam.js";
import { BigMap } from "./ui/bigmap.js";
import { openMap2 } from "./view/map2gl.js";
import { openPlayerMenu, hasPlayerMenu, onPlayerMenu } from "./ui/playermenu.js";
import { DepotUse } from "./ui/depotuse.js";
import { MarketWindow } from "./ui/market.js";
import { MarketLink } from "./net/marketrecs.js";
import { dockSideButtons, PHONE_QUERY } from "./ui/dock.js";
import { feedbackLink } from "./ui/feedback.js";
import { menuIcons } from "./ui/menu.js";
import { CraftUse } from "./ui/craftuse.js";
import { PropUse } from "./ui/propuse.js";
import { taggedWellAt, LinksPack } from "./world/links.js";
import { HouseSign } from "./ui/housesign.js";
import { HouseWindow } from "./ui/housewin.js";
import { ShopWindow } from "./ui/shop.js";
import { StatsSheet } from "./ui/stats.js";
import { TraitWindow } from "./ui/traits.js";
import { OutfitWindow } from "./ui/outfit.js";   // (the Outfit window: the top bar's button, Minus)
import { SpellWindow } from "./ui/spells.js";
import { Social, inPz, inAnyParty } from "./world/social.js";
import { SocialMenu } from "./ui/socialmenu.js";
import { TradeWindow } from "./ui/tradewin.js";
import { FriendsPanel } from "./ui/friends.js";
import { Skills } from "./world/skills.js";
import { SkillPanel } from "./ui/skillpanel.js";
import { Cooking } from "./world/cooking.js";
import { CookWindow } from "./ui/cookwin.js";
import { Fishing } from "./world/fishing.js";
import { ActionAnims } from "./world/actionanim.js";
import { FishUi } from "./ui/fishing.js";
import { QuestLog } from "./world/questlog.js";
import { QuestPanel } from "./ui/questpanel.js";
import { TaskPanel } from "./ui/taskpanel.js";
import { Tasks } from "./world/tasks.js";
import { taskLine } from "./net/taskrec.js";
import { BestiaryWindow } from "./ui/bestiary.js";
import { GiftWindow, loadGiftArt } from "./ui/giftopen.js";
import { Gifts } from "./world/giftopen.js";
import { Bestiary } from "./world/bestiary.js";
import { bestiaryLine } from "./net/bestiaryrec.js";
import { SPELLS } from "./world/spells.data.js";
import { RankPanel } from "./ui/rank.js";
import { MountPanel } from "./ui/mountpanel.js";
import { ForgeWindow } from "./ui/forgewin.js";
import { BattleList } from "./ui/battle.js";
import { CharOptions } from "./ui/charopts.js";
import { pointRequest, pointAt, isPointClick } from "./ui/point.js";
import { BossBar } from "./ui/bossbar.js";
import { LootUi } from "./ui/loot.js"; import { ItemMenu } from "./ui/itemmenu.js";
import { wireOptions } from "./ui/options.js"; import { settings } from "./world/options.js"; import { keys } from "./world/hotkeys.js"; import { codeOfEvent } from "./world/keynames.js";
import { isTrader, cookShopRows, alwaysShopRows } from "./world/shop.js";
import { wheelZoom, clampZoom } from "./view/deskzoom.js";
import { GameClock } from "./net/clockrec.js";
import { BloodMoon } from "./ui/bloodmoon.js";
import { hourOf } from "./view/light.js";
import { LootButton } from "./ui/lootbutton.js";
import { sittingHolds, sitBlocked } from "./world/sitpose.js";
import { bodyLook } from "./world/state.js";
import { staffRole } from "./world/staffplates.js";
import { onSpot as onDepotSpot } from "./world/depot.js";
import { sorryText } from "./world/bannedwords.js";
import { wireUpdateNotice } from "./ui/updatenotice.js"; import { cleanUrl } from "./net/update.js";

markDocument();   // (html.touch, html.phone: style.css's touch-sized pieces)
const pointer = window.__og_pointer = wireCursor({ options: settings(), touch: TOUCH });   // (the mouse pointer: ui/cursor.js)
watchInstall();   // (the browser's install offer, kept for the login card's "Install app": ui/install.js)
// the tab closed in the world: out of battle the Logout goes as the page goes, in battle a computer's browser asks first
// (ui/pageleave.js; the session: window.__og, set when a character enters)
watchPageLeave(() => window.__og?.session, { touch: TOUCH });

// the page's language: ?lang=pt-BR|es|en|zh-CN (as the game's below), else the browser's
const L = pageLang();
useCjkFont(L);   // (Chinese: the CJK font declared; any other language never fetches it)
// a newer build of the page while it is open (net/update.js, ui/updatenotice.js): the notice, its Logout, the reload.
// The address the reload used (?v=<build>) is put back as it was.
{ const clean = cleanUrl(location.href); if (clean) history.replaceState(history.state, "", clean); }
const updater = window.__og_update = wireUpdateNotice({ lang: L, session: () => window.__og?.session, configUrl: configUrl(location.search, location.href),
  refusal: () => messageWords({ type: "Message", kind: MSG_CANT_LOGOUT }, uiPack?.messages, L) || "" });
document.documentElement.lang = HTML_LANG[L];
// the game's language for the NPCs' trees (EnterGame's): ?lang=pt-BR|es|en, else the browser's. The server has no
// Chinese trees: a Chinese page asks for the English ones and shows them in Chinese (world/zhtexts.js)
const GAME_LANG = gameLang(new URLSearchParams(location.search).get("lang") || navigator.language || "pt");
const ZH_TEXTS = L === "zh" ? loadZhTexts() : null;   // (fetched while the login shows)
const T = {
  pt: { title: "Opengea", login: "Conta", password: "Senha", character: "Personagem", charId: "Id do personagem", enter: "Entrar",
    connecting: "Conectando…", entering: "Entrando no mundo…", noConfig: "Em breve no navegador.",
    choose: "Escolha o personagem", leave: "Sair",
    ended: "Desconectado", again: "Entrar de novo", reconnecting: "Conexão perdida. Reconectando…", nextIn: "próxima tentativa em",
    unstable: "Conexão instável", safe: "seguro", connGood: "Conexão estável", connSlow: "Conexão lenta", connNone: "Medindo a conexão…",
    back: "Reconectado.", gaveUp: "Não foi possível reconectar.", tryAgain: "Tentar de novo", loading: "Carregando o mapa…", noRoute: "Sem caminho até lá",
    level: "Nv", floor: "Andar", surface: "Superfície", chatHint: "Enter: falar · #y gritar · *nome* privado",
    noMana: "Mana insuficiente.", notInPz: "Não é possível atacar aqui.",
    inventory: "Inventário (I)", armor: "Armadura", defense: "Defesa", damage: "Dano", weight: "Peso", close: "Fechar", up: "Voltar", lostExp: "Experiência perdida: {0}", lostLevels: "Níveis perdidos: {0}",
    toTemple: "Voltando ao templo…", atTemple: "No templo. Voltando à vida…",
    outdated: "Esta versão do jogo está desatualizada.", outdatedHow: "Atualize a página para jogar com a versão nova.",
    reload: "Atualizar a página", outdatedHard: "Se continuar aparecendo, aguarde alguns minutos ou use Ctrl+F5.", updated: "O jogo foi atualizado: recarregue a página.", worldFailed: "O mundo não carregou: recarregue a página.",
    turn: "Gire o celular", turnWhy: "O jogo é feito para a tela deitada.", stayPortrait: "Jogar em pé", fullscreen: "Tela cheia" },
  en: { title: "Opengea", login: "Account", password: "Password", character: "Character", charId: "Character id", enter: "Enter",
    connecting: "Connecting…", entering: "Entering the world…", noConfig: "Coming soon to the browser.",
    choose: "Choose a character", leave: "Leave",
    ended: "Disconnected", again: "Enter again", reconnecting: "Connection lost. Reconnecting…", nextIn: "next try in",
    unstable: "Unstable connection", safe: "safe", connGood: "Stable connection", connSlow: "Slow connection", connNone: "Measuring the connection…",
    back: "Reconnected.", gaveUp: "Could not reconnect.", tryAgain: "Try again", loading: "Loading the map…", noRoute: "No way there",
    level: "Lv", floor: "Floor", surface: "Surface", chatHint: "Enter: say · #y yell · *name* private",
    noMana: "Not enough mana.", notInPz: "You cannot attack here.",
    inventory: "Inventory (I)", armor: "Armor", defense: "Defense", damage: "Damage", weight: "Weight", close: "Close", up: "Up", lostExp: "Experience lost: {0}", lostLevels: "Levels lost: {0}",
    toTemple: "Going back to the temple…", atTemple: "At the temple. Coming back to life…",
    outdated: "This version of the game is out of date.", outdatedHow: "Reload the page to play the new version.",
    reload: "Reload the page", outdatedHard: "If it keeps showing, wait a few minutes or press Ctrl+F5.", updated: "The game was updated: reload the page.", worldFailed: "The world did not load: reload the page.",
    turn: "Turn your phone", turnWhy: "The game is made for a sideways screen.", stayPortrait: "Play upright", fullscreen: "Full screen" },
  es: { title: "Opengea", login: "Cuenta", password: "Contraseña", character: "Personaje", charId: "Id del personaje", enter: "Entrar",
    connecting: "Conectando…", entering: "Entrando al mundo…", noConfig: "Pronto en el navegador.",
    choose: "Elige el personaje", leave: "Salir",
    ended: "Desconectado", again: "Entrar de nuevo", reconnecting: "Conexión perdida. Reconectando…", nextIn: "próximo intento en",
    unstable: "Conexión inestable", safe: "seguro", connGood: "Conexión estable", connSlow: "Conexión lenta", connNone: "Midiendo la conexión…",
    back: "Reconectado.", gaveUp: "No se pudo reconectar.", tryAgain: "Intentar de nuevo", loading: "Cargando el mapa…", noRoute: "No hay camino hasta allí",
    level: "Nv.", floor: "Piso", surface: "Superficie", chatHint: "Enter: hablar · #y gritar · *nombre* privado",
    noMana: "Maná insuficiente.", notInPz: "No puedes atacar aquí.",
    inventory: "Inventario (I)", armor: "Armadura", defense: "Defensa", damage: "Daño", weight: "Peso", close: "Cerrar", up: "Volver", lostExp: "Experiencia perdida: {0}", lostLevels: "Niveles perdidos: {0}",
    toTemple: "Volviendo al templo…", atTemple: "En el templo. Volviendo a la vida…",
    outdated: "Esta versión del juego está desactualizada.", outdatedHow: "Recarga la página para jugar con la versión nueva.",
    reload: "Recargar la página", outdatedHard: "Si sigue apareciendo, espera unos minutos o usa Ctrl+F5.", updated: "El juego se actualizó: recarga la página.", worldFailed: "El mundo no cargó: recarga la página.",
    turn: "Gira el celular", turnWhy: "El juego está hecho para la pantalla horizontal.", stayPortrait: "Jugar en vertical", fullscreen: "Pantalla completa" },
  zh: { title: "Opengea", login: "账号", password: "密码", character: "角色", charId: "角色 ID", enter: "登录",
    connecting: "正在连接……", entering: "正在进入世界……", noConfig: "即将登陆浏览器。",
    choose: "选择角色", leave: "离开",
    ended: "已断开连接", again: "重新进入", reconnecting: "连接中断。正在重新连接……", nextIn: "下次尝试：",
    unstable: "连接不稳定", safe: "安全", connGood: "连接稳定", connSlow: "连接缓慢", connNone: "正在测量连接……",
    back: "已重新连接。", gaveUp: "无法重新连接。", tryAgain: "重试", loading: "正在加载地图……", noRoute: "无法到达那里",
    level: "等级", floor: "楼层", surface: "地表", chatHint: "Enter：说话 · #y 喊话 · *名字* 私聊",
    noMana: "法力不足。", notInPz: "你不能在这里攻击。",
    inventory: "背包 (I)", armor: "护甲", defense: "防御", damage: "伤害", weight: "重量", close: "关闭", up: "返回", lostExp: "失去的经验：{0}", lostLevels: "失去的等级：{0}",
    toTemple: "正在返回神殿……", atTemple: "已在神殿。正在复活……",
    outdated: "此游戏版本已过期。", outdatedHow: "刷新页面即可玩到新版本。",
    reload: "刷新页面", outdatedHard: "如果仍然出现，请等几分钟或按 Ctrl+F5。", updated: "游戏已更新：请刷新页面。", worldFailed: "世界没有加载出来：请刷新页面。",
    turn: "请横置手机", turnWhy: "游戏为横屏设计。", stayPortrait: "竖屏游玩", fullscreen: "全屏" },
}[L];

const $ = (sel) => document.querySelector(sel);
const h = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "class") n.className = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
};

async function loadConfig() {
  const url = configUrl(location.search, location.href);
  if (!url) return null;
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

// the screens before the world (ui/login.js: the real client's title and login look) in the page's language
const LANG = pageLang();
const screens = new Screens(document.getElementById("screen"), LANG);
const W = wordsFor(WORDS, LANG);
let uiPack = null;  // the game's UI pack (ui/look.js), once it came: its messages give the server's refusals their words
// the world links' pack (world/links.js): asked for at once, so it is in by the time the world shows; none yet: no
// links, and it tries again
const linksPack = new LinksPack();
linksPack.start();

const httpOf = (e) => /^HTTP (\d+)/.exec(e.message)?.[1] | 0 || (e.message === "busy" ? 429 : undefined);
const charWords = { codes: CHAR_CODES, fallback: "charFail" };
const deleteWords = { codes: DELETE_CODES, fallback: "deleteFail" };
// Deleting a character from the list: on since the login service takes the password in the request's body (net/login.js
// sends it there, never in the address). Off: the list has no delete button and no other way to it.
const CHARACTER_DELETE = true;

// the account's characters (the login service); one: straight in; several: the client's character list, with the way to
// a new character while the account has a free slot; none: the new-character form first.
// `again` (the character that left the login queue): the list the last sign-in gave, shown again without a new sign-in
// (a single character too: the list, not straight back into the line), that character picked.
// A character of a closed world (net/worlds.js: not in the world list, or a world the server refused as closed, `shut`) is
// greyed in the list and never played: one such character alone shows the list too, with its notice. `shut`: {world, name}
// from the server's "world_closed" refusal: signed in again, the list, that character picked, its notice shown.
let signedIn = null;   // the last sign-in's {api, chars, slots, worlds, shut}
async function pickCharacter(cfg, creds, { again = null, shut = null } = {}) {
  if (cfg.mode === "direct") return creds;
  let api, chars, slots, worlds;
  if (again && signedIn) ({ api, chars, slots, worlds, shut } = signedIn);
  else {
    api = new LoginApi(cfg.loginUrl);
    let r;
    try { r = await api.signin(creds.login, creds.password); }
    catch (e) { throw Object.assign(e, { http: httpOf(e) }); }
    if (!r || r.StatusCode !== 0) throw Object.assign(new Error(`Signin: ${r ? r.StatusCode : "?"}`), { code: r ? r.StatusCode : null });
    slots = Number.isFinite(r.CharacterSlots) ? r.CharacterSlots : Infinity;
    chars = (await api.characters()) || [];
    // (the world list: the open worlds; asked once here, the new-character form uses it too; none: nothing greyed)
    worlds = (await api.worlds().catch(() => null)) || [];
  }
  signedIn = { api, chars, slots, worlds, shut };
  const open = openWorlds(worlds), shutWorlds = new Set(shut?.world ? [shut.world] : []);
  // (the refused character itself is closed even when neither the world list nor the notice names its world: never a loop)
  const closed = (c) => isClosed(c, open, shutWorlds) || (!!shut && c.Name === shut.name);
  if (chars.length === 1 && !again && !closed(chars[0])) return { ...creds, name: chars[0].Name, id: chars[0].Id, world: chars[0].World };
  return new Promise((resolve, reject) => {
    const enter = (c) => { signedIn = { api, chars, slots, worlds, shut }; resolve({ ...creds, name: c.Name, id: c.Id, world: c.World }); };
    const list = (notice = "", chosen = 0) => screens.characters(chars, enter,
      { notice, chosen, onCreate: chars.length < slots ? () => form() : null, slots, onDelete: CHARACTER_DELETE ? remove : null,
        onLogout: () => reject(Object.assign(new Error("logged out"), { back: true })),
        closed, closedNote: (c) => worldClosedText(W, c.World || shut?.world || "?", open) });
    // a character deleted (the desktop's route, once per confirm): the list read again, or the first-character form when
    // none is left; a refusal -> {error} for the dialog (a refused sign-in token ends the session, as creating does)
    const remove = async (c, password) => {
      let code;
      try { code = await api.deleteCharacter(c.Name, password); }
      catch (e) {
        console.warn("delete character:", e.message);
        const http = httpOf(e);
        if (http === 401) { reject(Object.assign(new Error("the sign-in ended"), { sessionEnded: true })); return {}; }
        return { error: loginError({ http, name: e.name, message: e.message }, LANG, null, deleteWords).text };
      }
      if (code !== 0) return { error: loginError({ code }, LANG, null, deleteWords).text };
      chars = (await api.characters().catch(() => null)) || chars.filter((x) => x.Id !== c.Id);
      if (chars.length) list(W.charDeleted); else form();
      return {};
    };
    // back from the form: to the list, or (no character yet) to the login
    const back = () => (chars.length ? list() : reject(Object.assign(new Error("back to the login"), { back: true })));
    let busy = false;
    const form = async (error = "", keep = {}) => {
      if (!worlds.length) worlds = (await api.worlds().catch(() => null)) || [];
      screens.newCharacter({ worlds, error, keep, notice: chars.length ? "" : W.firstChar, onBack: back, onSubmit: create });
    };
    // one request at a time; the name asked first (as the desktop does), then the character made, then the list read again
    const create = async (v) => {
      if (busy) return;
      const keep = { name: v.name, female: v.female, world: v.world };
      const { name, code } = checkName(v.name, uiPack?.bannedWords);
      if (code) { form(loginError({ code }, LANG, null, charWords).text, keep); return; }
      busy = true;
      screens.status(W.creatingChar);
      try {
        const free = await api.checkName(name);
        if (free !== 0) { form(loginError({ code: free }, LANG, null, charWords).text, keep); return; }
        const made = await api.createCharacter({ name, gender: v.female, world: v.world });
        if (!made || made.StatusCode !== 0) { form(loginError({ code: made ? made.StatusCode : null }, LANG, null, charWords).text, keep); return; }
        // (the list read again; if that read fails, the character is made all the same: it is listed from the answer)
        chars = (await api.characters().catch(() => null)) || [...chars, made];
        const at = chars.findIndex((c) => c.Id === made.Id);
        list(W.charCreated, at < 0 ? chars.length - 1 : at);
      } catch (e) {
        console.warn("create character:", e.message);
        const http = httpOf(e);
        if (http === 401) { reject(Object.assign(new Error("the sign-in ended"), { sessionEnded: true })); return; }
        form(loginError({ http, name: e.name, message: e.message }, LANG, null, charWords).text, keep);
      } finally { busy = false; }
    };
    // (the list opens on the character back from the queue, else on the refused one, else on the first of an open world)
    const at = again ? chars.findIndex((c) => c.Id === again.id)
      : shut ? chars.findIndex((c) => c.Name === shut.name) : chars.findIndex((c) => !closed(c));
    if (chars.length) list("", Math.max(at, 0)); else form();
  });
}

async function main() {
  const cfg = await loadConfig();
  // no server for this page yet (the public site before its config): the placeholder it always showed
  if (cfg && cfg.gameUrl) uiPack = await loadLook(cfg);   // (the game's look first: the login wears it)
  if (!cfg || !cfg.gameUrl) { uiPack = await loadLook(cfg || {}); screens.soon(); return; }
  const q = new URLSearchParams(location.search);
  if (cfg.viewer === true && q.get("at")) { await viewer(cfg, q); return; }
  // the start-up gate, as the desktop client passes it before its main screen: our version to the login service
  const outdatedScreen = () => screens.outdated();
  if (await outdated(cfg)) { outdatedScreen(); return; }
  window.__og_login_music ||= wireLoginMusic(settings(), { assetsBase: cfg.assetsBase, phone: PHONE });   // (the login screen's song: audio/wire.js)
  const go = async (creds, shut = null) => {
    let ch = null;
    try {
      screens.status(W.connecting);
      ch = await pickCharacter(cfg, creds, { shut });
      for (;;) {
        screens.status(W.entering);
        try {
          await play(cfg, cfg.mode === "direct" ? ch : { ...ch, rules: rulesReceipt() });   // (the accepted rules' receipt rides EnterGame)
          break;
        } catch (e) {
          // out of the login queue (its Cancelar): back to the character list (the login form without a login service);
          // the next Play opens a new game connection
          if (!e.queueLeft) throw e;
          if (cfg.mode === "direct") { showLogin({ account: creds.login }); return; }
          ch = await pickCharacter(cfg, creds, { again: ch });
        }
      }
    } catch (e) {
      if (e.back) { showLogin(); return; }   // (the new-character form's way back, for an account with no character yet)
      console.warn(e);
      // the server's refusal notice (noticeSubprotocol on and agreed): an outdated client gets the update screen
      if (e.notice && e.notice.reason === "client_outdated") { window.__og_refused = e.notice; outdatedScreen(); return; }
      // a character of a closed world (the season's frozen one): back to the list (signed in again), that character
      // greyed and picked with its notice; never entered again by itself
      if (e.notice && e.notice.reason === "world_closed" && ch && cfg.mode !== "direct") {
        window.__og_refused = e.notice;
        go(creds, { world: e.notice.world || ch.world || "", name: ch.name });
        return;
      }
      if (e.notice && e.notice.reason === "world_closed") { showLogin({ error: worldClosedText(W, e.notice.world || "?", []) }); return; }
      // the failure in the game's own words (ui/words.js), never a raw code
      const why = loginError(e, LANG, uiPack?.messages);
      if (why.key === "outdated") { outdatedScreen(); return; }
      showLogin({ error: why.text });
    }
  };
  // the login screen, with the way to a new account when the page talks to a login service
  // the server rules first, as the desktop shows them on its login scene (ui/rulesgate.js; only with the login service)
  const showLogin = (extra = {}) => rulesGate(cfg, screens, LANG).then(() => loginScreen(extra));
  const loginScreen = (extra = {}) => screens.login({ direct: cfg.mode === "direct", onSubmit: (c) => go(c),
    onCreate: cfg.mode === "direct" ? null : () => showCreate(), ...extra });
  const showCreate = (error = "", keep = {}) => screens.create({ error, keep, onBack: () => showLogin(), onSubmit: (v) => createAccount(v) });
  // one request at a time, never retried by the page: a refusal (a busy service included) goes back to the form, the
  // passwords cleared, and the player decides when to send again
  let creatingAccount = false;
  const accountWords = { codes: ACCOUNT_CODES, fallback: "createAccFail" };
  const createAccount = async (v) => {
    if (creatingAccount) return;
    const keep = { login: v.login, email: v.email };
    const bad = checkSignup(v);
    if (bad) { showCreate(W[bad.key], keep); return; }
    creatingAccount = true;
    screens.status(W.creating);
    let code;
    try { code = await new LoginApi(cfg.loginUrl).signup(v.login.trim(), v.password, v.email.trim()); }
    catch (e) {
      console.warn("create account:", e.message);   // (the message only: "HTTP 500", "busy", a network failure)
      const http = /^HTTP (\d+)/.exec(e.message)?.[1] | 0 || (e.message === "busy" ? 429 : undefined);
      showCreate(loginError({ http, name: e.name, message: e.message }, LANG, null, accountWords).text, keep);
      return;
    } finally { creatingAccount = false; }
    if (code === 0) { showLogin({ account: v.login.trim(), notice: W.created }); return; }
    showCreate(loginError({ code }, LANG, null, accountWords).text, keep);
  };
  showLogin();
}

// The version ticket (net/ticket.js) to the login service: true when it answers 426 (older than the server's minimum).
// A service that cannot be reached is not a refusal: the sign-in that follows says what is wrong.
// The version sent is the code's own constant, never the config's: after a deploy a browser may still run the old code
// (Pages lets it keep the scripts up to 10 minutes) with the new config. A config naming another version than the code
// means exactly that: the update screen, without asking the service.
async function outdated(cfg) {
  const version = CLIENT_VERSION;
  if (cfg.clientVersion && cfg.clientVersion !== CLIENT_VERSION) {
    window.__og_gate = { version, code: null, stale: cfg.clientVersion };
    return true;
  }
  if (!cfg.loginUrl) return false;
  try {
    const code = await new LoginApi(new URL(cfg.loginUrl, location.href).href).startGate(versionTicket(version));
    window.__og_gate = { version, code };
    return code === STATUS_OUTDATED;
  } catch (e) {
    console.warn("version check:", e.message);
    window.__og_gate = { version, code: null, error: e.message };
    return false;
  }
}

// a record that did not decode: the game was updated under this page; a banner over the world asks for a reload
function updateBanner(why) {
  console.warn("the game was updated under this page:", why);
  const b = $("#banner");
  b.replaceChildren(h("span", { class: "og-outline" }, T.updated), h("button", { class: "og-btn og-btn-small og-outline", onclick: () => location.reload() }, T.reload));
  b.dataset.why = why;
  b.hidden = false;
}

// the world drew nothing after the entry (view/blankcheck.js): the reason in the console as one line, and a banner over the
// world asks for a reload (an update's banner already shown stays)
function worldBanner(why) {
  console.error(`the world did not draw: ${why}`);
  const b = $("#banner");
  if (!b.hidden) return;
  b.replaceChildren(h("span", { class: "og-outline" }, T.worldFailed), h("button", { class: "og-btn og-btn-small og-outline", onclick: () => location.reload() }, T.reload));
  b.dataset.why = why;
  b.hidden = false;
}

// The login queue's screen while the session enters (ui/queue.js, ui/login.js queue): drawn at the first queue record,
// drawn again at each one, and every quarter second while a countdown runs (from the page's monotonic clock, so a tab
// whose timers were slowed shows the right time as soon as it ticks again). -> stop(), when the entering ended
function queueScreen(s) {
  const clock = new QueueClock();
  let ui = null, timer = null;
  const draw = () => { if (ui) ui.update(queueView(clock.info, clock.left(performance.now()), W)); };
  s.onQueue = (info) => {
    clock.set(info, performance.now());
    if (!ui) ui = screens.queue({ onCancel: () => s.cancelQueue() });
    draw();
    if (clock.timed && !timer) timer = setInterval(draw, 250);
    if (!clock.timed && timer) { clearInterval(timer); timer = null; }
  };
  return () => {
    s.onQueue = null;
    if (timer) clearInterval(timer);
    if (ui) ui.close();
  };
}

async function play(cfg, ch) {
  const log = (t) => console.log(t);
  // (?taskopen=1: a TEST switch, task_open once after each login, for a task module build that does not push its state)
  const s = new GameSession(cfg, { log, lang: GAME_LANG, taskHello: new URLSearchParams(location.search).get("taskopen") === "1" });
  if (L === "zh") s.world.zh = await ZH_TEXTS;   // (before the first record: the server's English trees shown in Chinese)
  const options = window.__og_options = settings(); s.enterOptions = options.byte();   // (world/options.js: kept in this browser; the login carries its byte)
  const gameClock = new GameClock(s.world);   // (the game's hour: the sun, the light and the torches)
  // the world event (the Blood Night's window) comes right after the login, before the HUD: kept from the first record
  let worldEvent = null;
  s.world.on((rec) => { if (rec.type === "GlobalEvent") worldEvent = rec; });
  const social = new Social(s.world);   // (world/social.js: from the first record: the friends list comes with the login)
  // the professions and the quest log (world/skills.js, world/questlog.js): from the first record too (the hello's answer
  // and the quest rows come right after the login)
  const skills = new Skills(s.world), questLog = new QuestLog(s.world);
  // the Cooking window's state (world/cooking.js): a station's CookOpen may come at any time, so it listens from the first
  // record; a new login forgets the window (the server forgot it too). Its lines go only while the session draws it.
  const cooking = window.__og_cooking = new Cooking({ lang: L, send: (rec) => { if (s.cooking) s.conn?.send([rec]); } });
  s.world.on((rec) => { if (rec.type === "EnterGame") cooking.reset(); else if (s.cooking) cooking.take(rec); });
  // the Task panel (world/tasks.js): a server with the task module pushes its state right after the login, so it listens from the first record
  const tasks = new Tasks(s.world, L);
  // the Bestiary (world/bestiary.js): a server with the module pushes its list right after the login, so it listens from the first record
  const bestiary = new Bestiary(s.world, L);
  // the gift boxes' rewards (world/giftopen.js): a record can come before the window, so it listens from the first record
  const gifts = new Gifts(s.world);
  // fishing (world/fishing.js): the spot set comes right after the hello, so it listens from the first record too
  const fishing = new Fishing(s.world, { lang: L });
  const actionAnims = new ActionAnims(s.world);   // (world/actionanim.js: the clips of the searches and fishers in view, from ActorAction)
  const actionKeys = new Map();   // actor id -> the state shown, so the view is told only of a change
  let fishUi = null, fishItems = null;   // (its window comes with the view; the items' names and pictures with the assets site's ui)
  // the Market (net/marketrecs.js): its hello comes with the login, so the link listens from the first record
  const market = new MarketLink({ send: (recs) => s.conn?.send(recs) });
  s.world.on((rec) => market.onRecord(rec));
  // the sound effects (audio/wire.js): from the first record too (the creatures in view come right after the login)
  window.__og_sound?.close?.();   // (a second try at entering: one audio per page)
  let lidView = null;   // (the view, once it is made: a chest's lid and its close sound)
  window.__og_sound = wireSound(s.world, options, { assetsBase: cfg.assetsBase, listener: () => s.walker?.predicted?.() ?? s.world.pos,
    muted: (id) => mutes.speaker(s.world, id), phone: PHONE, lidAt: (p) => lidView?.lidAt?.(p) });
  s.onUpdate = updateBanner;
  const stopQueue = queueScreen(s);
  window.__og_entering = s;   // (the session while it enters: the tests' handle on the login queue)
  let entered;
  try { entered = await s.enter(ch); } finally { stopQueue(); window.__og_entering = null; }
  window.__og_login_music?.close();   // (the world's music from here)
  $("#screen").hidden = true;
  const root = $("#world");
  // the messages on the screen (ui/screenmsg.js): the central one over the character, the lower one over the bars
  const screenMsg = new ScreenMessages(root);
  // the server's restart countdown at the top centre (ui/restarttimer.js): its notices from here, the last one heard while
  // entering first (the server tells a countdown already running at the login)
  const restartTimer = window.__og_restart = new RestartTimer(root, { lang: L });
  if (s.lastRestart) restartTimer.notice(s.lastRestart.n, s.lastRestart.at);
  s.onNotice = (n) => restartTimer.notice(n);
  const MSG_OWN = new Set([52, 60, 64, 110, 111, 145]);
  root.hidden = false;
  const loading = new Loading(root, W);   // (the real client's loading screen until the ground around us is drawn)
  // A world that stays at the clear colour (view/blankcheck.js): drawn again on the plain path (no torch light, no
  // shadows) when that may cure it, else the banner; each step one console line
  const blank = new BlankCheck(performance.now());
  let blankAt = 0;
  const worldCheck = (now) => {
    const h = view.health(), found = blank.check(now, h);
    if (!found) return;
    if (blankAction(found, h.plain) === "plain" && view.plainWorld()) {
      console.warn(`the world did not draw, drawn again without the torch light and the shadows: ${found.why}`);
      blank.rearm(now);
    } else worldBanner(found.why);
  };
  const { view, grid, stream, cutAt, store, assetsBase, look, tilesBase } = await worldView(cfg, root);
  lidView = view;
  portrait(root, view);
  // the grid the routes plan on: the map's, with the walls the server stands up or takes down now laid over it (a lever's
  // gate opened, a wall raised, a piece of house furniture held solid: world/livewalls.js)
  const liveWalls = new LiveWalls();
  // (the Christmas Generator's 37 cells too, while the server's WorldEffects bit 3 stands it there: world/xmasgen.js)
  const planCellAt = liveWalls.reader((x, z) => grid.cellAt(x, z), () => withXmasGenWalls(s.world.items.values(), s.world.xmasGen), () => s.walker.predicted() || s.world.pos);
  // the Christmas Generator itself (view/xmasgen.js) while that bit is on (world/state.js xmasGen; a new login clears it)
  view.setXmasGen?.(!!s.world.xmasGen);
  s.world.on((rec) => { if (rec.type === "WorldEffects" || rec.type === "EnterGame") view.setXmasGen?.(!!s.world.xmasGen); });
  // every step moved on that grid before it is sent: one the walls stop dead is not sent (world/collide.js)
  s.walker.move = (from, dx, dz, len) => moveBody(planCellAt, from, dx, dz, len);
  s.walker.wet = (p) => placeAt((x, z) => grid.cellAt(x, z), p).water;   // (a step in water is half as long: world/walker.js)
  const follower = new PathFollower(s.walker);
  follower.onEnd = () => view.mark(null);
  follower.cellAt = planCellAt;   // (straight lines where the way is clear; a refused step re-plans)
  const hud = root.querySelector(".hud"), status = root.querySelector(".status");
  const leave = root.querySelector(".leave");
  leave.textContent = T.leave;
  // the community's feedback link in the toolbar (a phone: moved into the side column by ui/dock.js)
  root.querySelector(".toolbar").append(feedbackLink(L, "feedback-button og-btn og-btn-small og-outline"));
  // Leaving: LeaveGame, and the server saves and closes the link; then back to the login form (below, at the close). In
  // battle the server refuses (its CantLogout line shows as the desktop's: the central message) and the game goes on. A link already cut: just go.
  leave.onclick = () => {
    if (!s.conn || s.conn.closed) { location.reload(); return; }
    s.leave();
    setTimeout(() => { if (s.leaving && !s.conn.closed) s.close(); }, 3000);   // (no answer at all: close it ourselves)
  };
  window.__og = { session: s, view, grid, store, cutAt, liveWalls, screenMsg, me: () => s.walker.predicted() };   // (for the tests' pictures and the console)
  // the music and the ambience read where we are (audio/musicwire.js); the sounds, what we can see (audio/hearing.js)
  window.__og_sound.attach({ me: () => s.walker.predicted() || s.world.pos, pz: (p) => inPz(grid, p), covered: (p) => cutAt(p) < 1000,
    hour: () => hourOf(gameClock.read()), cellAt: (x, z) => grid.cellAt(x, z), viewState: () => view.S });
  // a touch device: the fullscreen button in the toolbar, the screen kept on while in the world (ui/install.js)
  if (TOUCH) {
    const fsb = fullscreenButton(T.fullscreen);
    if (fsb) root.querySelector(".toolbar").append(fsb);
    window.__og.wake = holdScreen();
  }
  // the HUD and the chat in the game's pieces (the assets site's ui/); without them the plain line stays
  let gameHud = null, uiFont = null, uiMessages = null, bigMap = null, optUi = null, frameDt = 0;
  view.setFallSplash?.(!(options.get("fallSplashOff") ?? slowDevice()));   // (the waterfalls' splash: the player's choice, else on but on a slow device)
  view.setFoam?.(!(options.get("waterFoamOff") ?? slowDevice()));   // (the water's foam: the player's choice, else on but on a slow device)
  // the event's snow (view/snow.js): falls while the server's WorldEffects says so (world/state.js snow; a new login clears
  // it), never with the Weather option off
  view.setWeatherOff?.(!!options.get("weatherOff"));
  view.setSnow?.(!!s.world.snow, !!s.world.snowCity);
  // the snow lying on Basile (view/snowcover.js): while the server's WorldEffects bits 1 and 2 say so, whatever the Weather option
  view.setSnowCover?.(!!s.world.snowCover, !!s.world.snowCity);
  s.world.on((rec) => { if (rec.type === "WorldEffects" || rec.type === "EnterGame") view.setSnow?.(!!s.world.snow, !!s.world.snowCity); });
  s.world.on((rec) => { if (rec.type === "WorldEffects" || rec.type === "EnterGame") view.setSnowCover?.(!!s.world.snowCover, !!s.world.snowCity); });
  // Basile's Christmas decoration (view/xmasdecor.js) while its bit 4 is on (world/state.js xmasDecor; a new login clears it)
  view.setXmasDecor?.(!!s.world.xmasDecor);
  s.world.on((rec) => { if (rec.type === "WorldEffects" || rec.type === "EnterGame") view.setXmasDecor?.(!!s.world.xmasDecor); });
  if (options.get("shadowsOff") != null) view.setShadows?.(!options.get("shadowsOff"));   // (a choice kept from before, where the view has the switch)
  // the position and round-trip line: only for a debug look (?debug in the address, or "debug": true in the config)
  const dbg = root.querySelector(".dbg");
  const debug = new URLSearchParams(location.search).has("debug") || cfg.debug === true;
  dbg.hidden = !debug;
  // the page's sight for what is drawn (the same rules the sounds follow)
  const SIGHT_MS = 100, sightSeen = new Map();
  let sightMe = null;
  const drawSight = new Sight({ cellAt: (x, z) => grid.cellAt(x, z), me: () => sightMe, eye: () => eyeOf(view.S), target: () => s.world.target });
  const bubbles = new BubbleStack();
  const bubbleKeys = new Map();
  // a stock NPC's lines come from its tree on this page (the server sends none): in the chat and over its head
  const talk = new NpcTalk((recs) => s.conn.send(recs), s.world, {
    onLine: (id, text) => {
      const n = s.world.creatures.get(id);
      chatBox?.add({ kind: "say", from: n?.name || "?", verb: "", text, color: COLORS.say, speakerId: id, npc: true, talk: true });
      bubbles.add(id, text, "say", performance.now() / 1000);
    },
    hurt: () => { const m = s.world.me; return !!m?.maxHealth && m.health < m.maxHealth / 2; },
    onTrade: (id) => shop?.show(id),   // a trade node (or, with no tree, the trade word): the NPC's shop window (ui/shop.js)
    trader: isTrader,
    // the scripts' outputs (ui/npcscript.js): a central message (the toast), the lower one (a system line), a map note
    // (the minimap draws them), in the trees' language (a Chinese page: its English trees shown in Chinese)
    lang: L === "zh" ? "zh" : GAME_LANG,
    onCentral: (text) => screenMsg.central(text),
    onLower: (text) => { screenMsg.lower(text); chatBox?.add({ kind: "system", from: "", verb: "", text, color: COLORS.system }); },
    onNote: (n) => { gameHud?.setNotes(talk.notes()); bigMap?.onNote(n); },
  });
  window.__og.talk = talk;
  // what is said aloud shows over its speaker's head (say, yell, whisper: not the channels)
  s.world.on((rec) => {
    if (rec.type === "NpcDef" && talk.defArrived()) chatBox?.drawWords();   // the tree of the NPC being talked to is here: greet by it
    if (rec.type === "NpcScript" && talk.stock) chatBox?.drawWords();         // (its scripts: the greeting that waited for them)
    if (rec.type === "EnterGame") gameHud?.setNotes(talk.notes());           // this character's map notes (the page's storage)
    if (rec.type === "CreatureSpeak" && !rec.channel && rec.speakType >= 1 && rec.speakType <= 3 && !mutes.speaker(s.world, rec.speakerId))
      bubbles.add(rec.speakerId, rec.text, rec.speakType === 3 ? "yell" : rec.speakType === 2 ? "whisper" : "say", performance.now() / 1000);
    if (talk.active) chatBox?.drawWords();
  });
  const plateIcons = window.__og.plateIcons = new PlateIcons(view, () => s.world);
  let chatBox = null, bannedWords = null;   // (the desktop's family-name word lists, once the ui data came)
  // (in Chinese the CJK font first, a few seconds at most: the canvas text drawn now keeps the face it was drawn with)
  Promise.all([loadUi(assetsBase), Promise.race([cjkReady(), new Promise((ok) => setTimeout(ok, 4000))])]).then(([ui]) => {
    uiFont = ui.font;
    uiMessages = ui.messages;
    pointer.setTable?.(ui.cursors, ui.dir);
    view.setFont(ui.font);
    // the icons beside the name plates' bars (ui/plateicons.js): the PvP skull's picture is the icons' atlas's
    if (ui.icons) { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => plateIcons.setAtlas(im, ui.icons); im.src = new URL("icons.png", ui.dir).href; }
    window.__og.houses?.setBannedWords(ui.bannedWords);   // (the house window may come first: it asks again when it is built)
    bannedWords = ui.bannedWords;
    gameHud = new Hud(hud, ui, { T, lang: L, tilesBase, cellAt: (x, z) => grid.cellAt(x, z) });
    chatBox = window.__og.chat = new ChatBox(root.querySelector(".chat"), ui, s, { lang: L, T, talk,
      // (the desktop's gate before a /sit goes out: a depot's spot, water, another body on the cell; staff skip it)
      sitGate: () => sitBlocked({ staff: !!((s.world.enterFlags ?? 0) & 3), me: s.walker.predicted() || s.world.pos, onDepot: (p) => onDepotSpot(p),
        layerAt: (p) => layerNear(planCellAt(Math.round(p.x), Math.round(p.z)), p.y), others: s.world.creatures.values() }) ? sorryText(bannedWords, L) : null });
    chatBox.nameMenu = (info) => window.__og.playerMenu?.showChat(info);   // (a click on another player's chat line: the desktop's menu)
    window.__og.hud = gameHud;
    if (s.world.entered) gameHud.setNotes(talk.notes());
    bigMap = window.__og.bigmap = new BigMap(root, ui, { hud: gameHud, talk, lang: L, toast: (t) => fight?.toast(t), walk: { routeTo, follower, corners, grid, cellAt: planCellAt },
      cam: { S: view.S, desk: () => window.__og.deskCam } });
    gameHud.onMapOpen = () => bigMap.show(true);   // (a click on the minimap, as the desktop's)
    // the map's cubes (the assets site's cells; none there or no WebGL: the flat map stays), for the big map and the minimap
    openMap2(assetsBase, { slow: slowDevice(), phone: PHONE }).then((r) => { if (r) { window.__og.map2 = r; bigMap.setMap2(r); gameHud.setMap2?.(r); } });
    fight = new Fight(root, view, s, ui, { hud: gameHud, T, lang: L, cursor, cellAt: groundCellAt, floorCell, walkStep, touch: TOUCH, options });
    window.__og.fight = fight;
    fight.screen = screenMsg;
    // the server's messages on the screen, where the desktop draws each (ui/screenmsg.js); the ones a window of the page
    // answers itself (the loot's line, a report's answer, a refused attack, no mana, a house's guests) are left to it
    s.world.on((rec) => {
      if (rec.type !== "Message" || MSG_OWN.has(rec.kind)) return;
      // (a broadcast: its sender and text in the desktop's colours, as long as the desktop's whole string)
      const b = broadcastOf(rec);
      if (b) screenMsg.central(b.parts, { stay: b.chars * CHAR_MS });
      else showMessage(screenMsg, MSG_SHOW, rec.kind, messageWords(rec, ui.messages, L));
    });
    bossBar = window.__og.bossBar = new BossBar(root, s, { lang: L, ui });   // (ui/bossbar.js: the nearest boss's bar)
    // the Blood Night's moon left of the minimap, its tooltip, the red light (ui/bloodmoon.js)
    window.__og.bloodMoon = new BloodMoon(root, s, { ui, lang: L, clock: gameClock, view, anchor: () => gameHud?.mapBox, touch: TOUCH, ev: worldEvent });
    // the Battle List (ui/battle.js): the creatures in reach, a click attacks; B opens it, Space attacks the next one
    battle = window.__og.battle = new BattleList(root, s, fight, { ui, lang: L, toolbar: root.querySelector(".toolbar"), touch: TOUCH,
      hidden: (c) => sightSeen.get(c.id)?.hidden === true,   // (what the frame's sight rule hides: not drawn, not heard, not targeted)
      attack: (id) => { if (fight) { fight.attack(id); chase = true; chaseAt = 0; } },
      talk: (id) => { talk.start(id); chatBox?.drawWords(); },
      playerMenu: (at) => { if (hasPlayerMenu()) openPlayerMenu(at); } });
    // a touch screen's loot bags (ui/lootbutton.js): the Loot button beside the target button opens the nearest bag in
    // reach (again: the next one), highlighted; a tap on a bag opens it even with bones or skulls drawn over it
    lootButton = window.__og.lootButton = new LootButton(root, { s, view, lang: L, touch: TOUCH, ui,
      use: (at, item) => inventory?.use(at, item), me: () => s.walker.predicted(),
      say: (text) => { status.textContent = text; setTimeout(() => { if (status.textContent === text) status.textContent = ""; }, 1800); } });
    // the spell window (ui/spells.js): the known spells in the game's tabs, the bar's slots filled from it (J, the
    // menu's button, a click on a slot)
    window.__og.spells = new SpellWindow(root, s, fight, { ui, lang: L, toolbar: root.querySelector(".toolbar"), touch: TOUCH, skills,
      say: (text) => chatBox?.add({ kind: "system", from: "", verb: "", text, color: COLORS.system }) });
    // the items' names in the page's language (Spanish too: the items' table has it)
    const itemLang = L;
    inventory = window.__og.inventory = new Inventory(root, view, s, ui, { lang: itemLang, T, standable, STAND, cellAt: (x, z) => grid.cellAt(x, z) });
    inventory.onHotbar = (i, type) => fight.dropItem(i, type);   // (an item dragged onto the spell bar)
    inventory.onTooFar = (text) => screenMsg.central(text, { low: true });   // (a move from the map out of reach: not sent)
    // the tooltips (ui/tooltip.js): items and creatures under the mouse, Alt for the look; a phone: the sheet and the card
    tips = window.__og.tips = new Tooltips(root, s, view, { items: ui.items || {}, lang: itemLang, touch: TOUCH, inventory });
    inventory.tips = tips;
    // a prop's own words under the mouse (world/hints.js, world/signs.js): a depot's chest, a fire or a well, else the
    // doors, chests, ladders and links
    tips.propTip = (x, y) => window.__og.depot?.tipAt?.(x, y, L) || window.__og.craft?.tipAt?.(x, y, L) || window.__og.props?.tipAt?.(x, y) || null;
    shop = window.__og.shop = new ShopWindow(root, s, inventory, talk, { lang: itemLang, touch: TOUCH,
      // (Margery's cooking furniture and tools, as the desktop adds them: only while the page draws the Cooking window)
      adds: (actor) => [...cookShopRows(actor, { on: s.cooking, skills, items: ui.items || null }), ...alwaysShopRows(actor, { items: ui.items || null })] });
    // a touch screen's thumb controls: the potion slots by the left thumb (ui/potionslots.js: the desktop's item hotkey,
    // kept per character), the spell bar in an arc round the camera stick when held sideways (ui/skillarc.js: the
    // Options' "Skills in an arc"), the big attack button (ui/attackbutton.js: the Auto Target key's choice; held: Cancel Attack)
    if (TOUCH) {
      let store = null;
      try { store = globalThis.localStorage ?? null; } catch { store = null; }
      potionSlots = window.__og.potionSlots = new PotionSlots(root, s, { ui, lang: itemLang, inventory: () => inventory, store });
      skillArc = window.__og.skillArc = new SkillArc(fight.barEl, { root, stick: () => camStick?.el, on: () => options.get("skillArc") !== false && matchMedia(ARC_LANDSCAPE).matches });
      options.on((k) => { if (k === "skillArc") skillArc.apply(); });
      attackButton = window.__og.attackButton = new AttackButton(root, { lang: L, target: () => battle?.autoTarget(false, undefined, { next: true }),
        cancel: () => fight?.stop(), attacking: () => s.world.target != null || fight?.picked != null });
      // the stop button over it (ui/stopbutton.js): while attacking, walking after the target or following a player
      stopButton = window.__og.stopButton = new StopButton(root, { lang: L, anchor: () => attackButton?.el || null,
        busy: () => s.world.target != null || fight?.picked != null || chase || follow.active, stop: () => stopAll("button") });
    }
    // the stats window's PvP line and its buttons (ui/charopts.js: the PvP swap)
    const charOpts = window.__og.charOpts = new CharOptions(root, s, { lang: L, ui,
      say: (t) => { status.textContent = t; setTimeout(() => { if (status.textContent === t) status.textContent = ""; }, 3000); } });
    stats = window.__og.stats = new StatsSheet(root, s, { lang: L, options: charOpts });
    // the trait tree (ui/traits.js; its button shows once the assets site's tree data is here); the Season's tree while
    // the season's world is the one open world of the sign-in's world list (world/seasontree.js), as the desktop's
    tips.traitTree = () => window.__og.traits?.tree || null;
    const seasonNow = () => seasonOn(openWorlds(signedIn?.worlds), seasonOverride(location.search, cfg));
    setSeasonGate(seasonNow);   // (the spell numbers: the Season's traits count only there)
    window.__og.traits = new TraitWindow(root, s, { ui, lang: L, toolbar: root.querySelector(".toolbar"),
      season: seasonNow,
      say: (text) => chatBox?.add({ kind: "system", from: "", verb: "", text, color: COLORS.system }) });
    outfitWin = window.__og.outfit = new OutfitWindow(root, s, view, { lang: L, touch: TOUCH, toolbar: root.querySelector(".toolbar"), toast: (t) => fight?.toast(t) });
    // another player's menu, the trade window, the friends list (world/social.js's state)
    trade = window.__og.trade = new TradeWindow(root, s, social, inventory, { lang: itemLang, touch: TOUCH,
      say: (t) => { status.textContent = t; setTimeout(() => { if (status.textContent === t) status.textContent = ""; }, 2500); } });
    // (an item sent to "a trade" from a bag goes to the NPC's trade window while that one is open, else to the players' trade)
    inventory.trade = { get open() { return !!(shop?.open || trade.open); }, add: (at, item, count) => (shop?.open ? shop.add(at, item, count) : trade.add(at, item, count)) };
    window.__og.playerMenu = new SocialMenu(root, s, social, { grid, lang: L, follow, ui, toast: (t) => fight?.toast(t),
      attack: (id) => { if (fight) { fight.attack(id); chase = true; chaseAt = 0; } } });
    friends = window.__og.friends = new FriendsPanel(root, root.querySelector(".toolbar"), s, social, { lang: L, report: (n) => window.__og.playerMenu?.report?.show(n) });
    window.__og.social = social;
    fishItems = { items: ui.items || {}, itemIcon: ui.itemIcon };   // (the catch's card: its picture and name)
    if (fishUi) Object.assign(fishUi, fishItems);
    skillPanel = window.__og.skills = new SkillPanel(root, root.querySelector(".toolbar"), s, skills, { lang: L, ui, items: ui.items || {},
      say: (text) => chatBox?.add({ kind: "system", from: "", verb: "", text, color: COLORS.system }) });
    quests = window.__og.quests = new QuestPanel(root, root.querySelector(".toolbar"), questLog, { lang: L });
    // the Task panel (ui/taskpanel.js): its button once the server sent a task state; a monster's head and shoulders from its model
    // (the view's portrait), the atlas's head meanwhile; the Market and the panel never show at once
    taskPanel = window.__og.tasks = new TaskPanel(root, root.querySelector(".toolbar"), tasks, { lang: L, ui, items: ui.items || {},
      // (send: no task line to a server that sent no task record)
      send: (line) => { if (tasks.has) s.conn?.send([taskLine(line)]); }, portrait: (type, done) => view.portrait?.(type, done) || null, others: () => [marketWin, bestiaryWin, giftWin].filter(Boolean) });
    // the Bestiary's window (ui/bestiary.js): its button and Ctrl+B once the server sent its list; the cards' and pages'
    // whole models from the view's portraits; one window of the kit at a time (the Market, the Task panel, this)
    bestiaryWin = window.__og.bestiary = new BestiaryWindow(root, root.querySelector(".toolbar"), bestiary, { lang: L, ui, items: ui.items || {},
      // (send: no bestiary line to a server that sent no list)
      send: (line) => { if (bestiary.has) s.conn?.send([bestiaryLine(line)]); }, portrait: (type, done, o) => view.portrait?.(type, done, o) || null,
      others: () => [marketWin, taskPanel, giftWin].filter(Boolean), lower: (t) => screenMsg.lower(t), spellGroup: (t) => (SPELLS[t] ? SPELLS[t].group : -1) });
    // the gift-opening screen (ui/giftopen.js): one record a screen, only while no other window of the kit shows (the next
    // waits); the box's pictures from the assets site's "gift" folder; its sounds through the page's sound table
    giftWin = window.__og.gift = new GiftWindow(root, gifts, { ui, items: ui.items || {}, lang: L, art: loadGiftArt(assetsBase),
      play: (id) => window.__og_sound?.play?.(id), preload: (ids) => window.__og_sound?.preload?.(ids), others: () => [marketWin, taskPanel, bestiaryWin].filter(Boolean) });
    // the ranking (ui/rank.js: the desktop's Leaderboard, H): the login service's list, asked at every open and tab
    window.__og.rank = new RankPanel(root, root.querySelector(".toolbar"), { api: cfg.loginUrl ? new LoginApi(new URL(cfg.loginUrl, location.href).href) : null,
      me: ch.name || "", world: ch.world || "", lang: L });
    // the Mount panel (ui/mountpanel.js): its horseshoe once the server sent a roster; Ctrl+R gets on or off
    mountPanel = window.__og.mounts = new MountPanel(root, root.querySelector(".toolbar"), s.world, { lang: L, send: (rec) => s.conn?.send([rec]) });
    // the Anvil window (ui/forgewin.js): a right click on a forge anvil (a tap on one within reach) opens it, as the desktop's;
    // a live creature under the pointer keeps its right click (the attack)
    forgeWin = window.__og.forge = new ForgeWindow(root, { view, s, ui, items: ui.items || {}, lang: L,
      busy: (ev) => { const id = view.pickEntity(ev.clientX, ev.clientY, s.world.meId, 6); return id != null && s.world.creatures.get(id)?.health !== 0; } });
    window.__og.questLog = questLog;
    // the Cooking window (ui/cookwin.js): only the server's CookOpen opens it (a right click on a fire, a pan, a Stove);
    // one window of the kit at a time (it closes the Market, the Task panel, the Bestiary; one of them opening closes it);
    // the server's closing line goes to the chat as a profession's line
    cookWin = window.__og.cooking = new CookWindow(root, cooking, { ui, items: ui.items || {},
      say: (text) => chatBox?.add({ kind: "system", from: "", verb: "", text, color: COLORS.system }),
      others: () => [marketWin, taskPanel, bestiaryWin].filter(Boolean) });
    // the Market's window and its button (ui/market.js): opened at a depot, as the desktop's
    marketWin = window.__og.market = new MarketWindow(root, market, { ui, items: ui.items || {}, depotUse, inventory, s, lang: L,
      toolbar: root.querySelector(".toolbar"),
      say: (t) => { status.textContent = t; setTimeout(() => { if (status.textContent === t) status.textContent = ""; }, 3000); } });
    // Loot All and the loot lists (ui/loot.js): a loot window's button, the keypad's +, Ctrl + click on an item, the
    // Loot List window; their lines as the lower message
    window.__og.loot = new LootUi(root, s, inventory, { ui, lang: itemLang, toolbar: root.querySelector(".toolbar"), touch: TOUCH,
      toast: (t) => screenMsg.lower(t) });
    // the item options' rows and lines, Move Up, the books (ui/itemmenu.js, ui/book.js)
    window.__og.itemMenu = new ItemMenu(root, view, s, inventory, window.__og.loot, { lang: itemLang, touch: TOUCH, toast: (t) => fight?.toast(t), walk: { routeTo, follower, corners }, words: () => bannedWords });
    // the Options window (ui/options.js): the gear and its key, Escape; the rows the page honours, the hotkeys
    window.__og.keys = keys();
    // a touch phone's screen layout: every panel moved and resized, kept per orientation (ui/panellayout.js)
    const layout = window.__og.layout = new PanelLayout({ root, store: inventory.layoutStore, movable: inventory.movable, lang: L, on: () => inventory.floating(),
      onEdit: () => { inventory.dirty = true; } });
    optUi = window.__og.options = wireOptions({ root, s, opts: options, keys: keys(), lang: L, touch: TOUCH, hooks: {
      has: (n) => (n === "shadows" ? typeof view.setShadows === "function" : n === "waterFoam" ? typeof view.setFoam === "function" && !!view.waterNow?.().on : n === "fallSplash" ? !!view.fallsNow?.() : n === "weather" ? typeof view.setWeatherOff === "function" : n === "tooltips" || n === "mouse" ? !TOUCH : n === "touch" ? !!TOUCH : true),
      phone: () => PHONE, shadowsOff: () => options.get("shadowsOff") ?? slowDevice(), setShadowsOff: (off) => view.setShadows?.(!off),
      waterFoamOff: () => options.get("waterFoamOff") ?? slowDevice(), setWaterFoamOff: (off) => view.setFoam?.(!off),
      fallSplashOff: () => options.get("fallSplashOff") ?? slowDevice(), setFallSplashOff: (off) => view.setFallSplash?.(!off),
      setWeatherOff: (off) => view.setWeatherOff?.(!!off),
      toast: (t) => fight?.toast(t), leave: () => leave.click(), feedback: () => root.querySelector(".feedback-button")?.click(), mutes, loot: window.__og.loot,
      layout: { available: () => inventory.floating(), words: layout.W, edit: (on) => layout.edit(on), reset: () => layout.reset(),
        // (the walk stick's switch is the Movement option's: shown = "Stick and camera", hidden = "Tap to walk only")
        hideable: () => [...(stick ? [{ id: "walkstick", word: layout.W.walkstick, hidden: () => !!options.get("tapWalkOnly"), setHidden: (off) => options.set("tapWalkOnly", !!off) }] : []), ...[camStick && "camstick", turnButtons && "turn", potionSlots && "potions", attackButton && "attack", skillArc && "skills"].filter(Boolean).map((id) => ({ id, word: layout.W[id], hidden: () => layout.isHidden(id), setHidden: (off) => layout.setHidden(id, off) }))] },
      escapeFree: () => !(fight && (s.world.target != null || fight.picked != null)) } });
    // the menu's buttons as the desktop's icon buttons (ui/menu.js; an assets site without them: the words stay)
    window.__og.menuIcons = menuIcons(root, ui, L);
  }).catch((e) => console.warn("ui:", e.message));
  // the fight (ui/fight.js): a click on a creature attacks it and the page walks into reach of it (`chase`) until a
  // click on the ground, a walk by the keys, or the target gone; keys 1-9 cast at the cursor's cell when no target
  let potionSlots = null, skillArc = null, attackButton = null, stopButton = null;   // (a touch screen's thumb controls: ui/potionslots.js, ui/skillarc.js, ui/attackbutton.js)
  let outfitWin = null, lootButton = null, battle = null, bossBar = null, tips = null, inventory = null, shop = null, stats = null, trade = null, friends = null, skillPanel = null, quests = null, marketWin = null, taskPanel = null, mountPanel = null, forgeWin = null, bestiaryWin = null, giftWin = null, cookWin = null;
  let fight = null, chase = false, chaseAt = 0, mouse = null, lastChase = null, chaseWalk = false;
  // the present's cancel (ui/carrybutton.js): shown while we carry a present in both hands; it, or the X key, puts it down
  const carryButton = window.__og.carryButton = new CarryButton(root, { lang: L, carrying: () => !!s.world.carries.of(s.world.meId),
    drop: () => s.conn?.send([carryDrop()]) });
  const CHASE_REROUTE_MS = 350;   // a chase's route again this often while the target is out of reach (it may be walking off)
  window.__og.chaseState = () => ({ chase, active: follower.active, walk: chaseWalk, last: lastChase });
  // everything that walks after a creature or attacks it, stopped (the desktop's Escape and Cancel Attack, a phone's stop
  // button): the attack off on the server (the same request again: its toggle), the chase and a player-follow ended
  function stopAll(why) {
    if (fight && (s.world.target != null || fight.picked != null)) fight.stop();
    const following = follow.active;
    if (following) follow.stop(why);
    if (follower.active && (following || (chase && chaseWalk))) follower.stop(why);   // (the walk after it too, as Escape's)
    chase = false; chaseWalk = false;
  }
  view.canvas.addEventListener("mousemove", (ev) => { mouse = [ev.clientX, ev.clientY]; });
  function cursor() {
    const p = mouse && view.pick(mouse[0], mouse[1], standable);
    return p ? { x: Math.round(p.x), y: p.y + STAND, z: Math.round(p.z) } : null;
  }
  // the cell under a screen point (a spell aimed at a cell: its mark and its cast): {x, y: its floor's top, z, l: its
  // layer}; the floor's top is the grid's (where a character there stands, less STAND), as the desktop's cell, not the
  // drawn tile's (a grass tile sits a little higher)
  function groundCellAt(clientX, clientY) {
    const p = view.pick(clientX, clientY, standable);
    if (!p) return null;
    const x = Math.round(p.x), z = Math.round(p.z), l = layerNear(planCellAt(x, z), p.y + STAND);
    return { x, y: l && !l.bad ? l.stand - STAND : p.y, z, l: l && !l.bad ? l : null };
  }
  // the floor cell under a standing position (the caster's, for a spell's reach): {x, y: its floor's top, z, l}
  function floorCell(at) {
    const x = Math.round(at.x), z = Math.round(at.z), l = layerNear(planCellAt(x, z), at.y);
    return { x, y: l ? l.stand - STAND : at.y - STAND, z, l };
  }
  // one walking step from a cell {x, z, l} by (dx, dz), diagonals round open corners only: the cell reached, or null
  function walkStep(c, dx, dz) {
    if (!c.l) return null;
    const nl = dx && dz ? diagTo(planCellAt, c.x, c.z, c.l, dx, dz) : stepTo(planCellAt, c.x, c.z, c.l, dx, dz);
    return nl ? { x: c.x + dx, y: nl.stand - STAND, z: c.z + dz, l: nl } : null;
  }

  // ---- input
  const held = new Map(), spun = new Map();   // key codes held -> the move action / the camera's turn
  // the camera under the mouse and the keys (ui/deskcam.js): right-drag turns it, Q/E turn it by eased 45-degree steps
  const deskCam = window.__og.deskCam = new DeskCam(view.S, options).attach(view.canvas);   // (the Options' camera speed and direction)
  // A quick right-click (let go within 0.35 s) on any drawn cart, ridden or parked, anyone's, from any distance: "cart click
  // <actor>" and nothing else (no attack, no talk); the server decides who may open it. In the capture phase, after the
  // camera's (a drag's end is no click), before the creature's right-click.
  let rightDown = null;
  view.canvas.addEventListener("pointerdown", (ev) => { if (ev.button === 2) rightDown = performance.now(); });
  view.canvas.addEventListener("contextmenu", (ev) => {
    const quick = TOUCH || quickClick(rightDown, performance.now());
    rightDown = null;
    const id = quick ? view.cartAt?.(ev.clientX, ev.clientY) : null;
    if (id == null) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (window.__og.mounts) window.__og.mounts.request(cartClick(id)); else s.conn?.send([cartClick(id)]);
  }, true);
  // the walk: the Move keys (world/hotkeys.js: W A S D by default) and the arrows (fixed, as on the desktop); held by code
  const MOVE = { moveUp: [1, 0], moveDown: [-1, 0], moveRight: [0, 1], moveLeft: [0, -1] };
  const ARROWS = { ArrowUp: "moveUp", ArrowDown: "moveDown", ArrowRight: "moveRight", ArrowLeft: "moveLeft" };
  const moveOf = (ev) => ARROWS[codeOfEvent(ev)] || Object.keys(MOVE).find((a) => keys().matches(ev, a)) || null;
  const keyDir = () => {
    let f = 0, r = 0;
    for (const a of new Set(held.values())) { const m = MOVE[a]; if (m) { f += m[0]; r += m[1]; } }
    if (!f && !r) return null;
    return keyDirection(f, r, view.S.yaw);
  };
  // Shift held: the desktop's walk (world/walker.js: past a second held, the steps walk), wherever the focus is
  const setSlow = (on) => { s.walker.shiftSince = on ? (s.walker.shiftSince ?? performance.now()) : null; };
  addEventListener("keydown", (ev) => { if (ev.key === "Shift") setSlow(true); }, true);
  addEventListener("keyup", (ev) => { if (ev.key === "Shift") setSlow(false); }, true);
  addEventListener("keydown", (ev) => {
    if (ev.target instanceof HTMLInputElement) return;
    const a = moveOf(ev);
    if (a) { held.set(codeOfEvent(ev), a); follow.stop("keys"); follower.stop("keys"); chase = false; depotUse.cancel(); houseSign.cancel(); propUse.cancel(); fishUi?.cancel(); ev.preventDefault(); }
    // Escape and the Cancel Attack key also end a player-follow (the attack's own end is ui/fight.js's); the Escape
    // that ends one opens nothing else (the Options)
    // (the attack itself is left to ui/fight.js's own key: one toggle sent, not two)
    if (follow.active && ((ev.key === "Escape" && !ev.defaultPrevented) || keys().matches(ev, "cancelAttack"))) { follow.stop("escape"); if (follower.active) follower.stop("escape"); chase = false; ev.preventDefault(); }
    // the Spin Camera keys (Z / C by default): the camera's eased 45-degree steps
    if (keys().matches(ev, "spinLeft")) { spun.set(codeOfEvent(ev), "q"); deskCam.keyDown("q"); } else if (keys().matches(ev, "spinRight")) { spun.set(codeOfEvent(ev), "e"); deskCam.keyDown("e"); }
  });
  addEventListener("keyup", (ev) => { const c = codeOfEvent(ev); held.delete(c); if (spun.has(c)) { deskCam.keyUp(spun.get(c)); spun.delete(c); } });
  // a touch device: a finger held or dragged on the world walks toward it (ui/touchwalk.js); a tap stays a tap
  // A finger held still on a creature shows its look in a card (the desktop's Alt and the mouse over it); a monster is
  // attacked too (the desktop's attack click, as before). A tap keeps its meaning (a player's menu, an NPC's talk, an attack).
  // (the first time: a faint line saying how to walk, gone with the first walk: ui/walkhint.js)
  // (a phone's first visit: the tip card replaces that line the first time, then the home-screen line: ui/firsttips.js)
  const firstCard = firstTips(root, { lang: L, enabled: TOUCH && matchMedia(PHONE_QUERY).matches && cfg.firstTips !== false });   // (a config may turn them off)
  window.__og.firstTips = firstCard;
  const walkTip = TOUCH && !firstCard.card ? walkHint(root, L) : null;
  const touchWalk = TOUCH ? new TouchWalk(view.canvas, view, { onStart: () => { walkTip?.done(); follow.stop("finger"); follower.stop("finger"); chase = false; depotUse.cancel(); houseSign.cancel(); propUse.cancel(); fishUi?.cancel(); view.mark(null); },
    creatureAt: (x, y) => { const id = view.pickEntity(x, y, s.world.meId, 8); return id != null && s.world.creatures.has(id) ? id : null; },
    onLongPress: (id, x, y) => {   // a long press only looks (players, NPCs and monsters alike); a tap on a monster attacks
      tips?.lookCard(id, x, y);
      navigator.vibrate?.(15);
    },
    busy: () => !!stick?.walking,   // (the stick walking: a finger on the world turns the camera)
    itemHeld: (e) => !!inventory?.drag?.ground && inventory.drag.pid === e.pointerId }) : null;   // (a finger on an item lying on the map drags it: no walk)
  // a phone's on-screen stick (ui/stick.js): a second way to walk, beside the finger held on the ground; it starts a walk as
  // the finger does (the route, the chase and the hint end)
  const stick = TOUCH ? new Stick(root, view, { onStart: () => touchWalk.onStart(),
    onClaimEnd: () => touchWalk.swallowTap() }) : null;   // (a touch beside the ring was the stick's: no tap on the ground under it)
  window.__og.stick = stick;
  // the Movement option: "Tap to walk only" shows no walk stick (a tap on the ground walks there, a held finger too; the
  // camera stick and the rest stay)
  if (stick) {
    stick.setOff(!!options.get("tapWalkOnly"));
    options.on((k, v) => { if (k === "tapWalkOnly") stick.setOff(!!v); });
  }
  // a touch device's camera buttons (ui/turnbuttons.js): the desktop's Spin Camera Left / Right steps, tapped or held, beside
  // any walk; the screen layout moves them and may hide them (ui/panellayout.js)
  const turnButtons = window.__og.turnButtons = TOUCH ? new TurnButtons(root, { lang: L, press: (k, on) => (on ? deskCam.keyDown(k) : deskCam.keyUp(k)) }) : null;
  // and its camera stick (ui/camstick.js): a second stick at the right thumb that only moves the camera (sideways turns, up and
  // down zoom; let go, it settles on 45 degrees unless the Options say not), beside the walk under the other thumb
  const camStick = window.__og.camStick = TOUCH ? new CamStick(root, view, { invert: () => options.get("invertScroll"), snap: () => options.get("camStickSnap") !== false }).attach() : null;
  // (a phone in battle: a discreet line that closing now leaves the character in the game: ui/pageleave.js)
  const closeWarn = TOUCH ? closeWarning(root, L) : null;
  // the depot (ui/depotuse.js): a click or a tap on a depot chest walks to its spot and opens it; the Depot button
  const depotUse = window.__og.depot = new DepotUse({ view, s, routeTo, follower, root,
    say: (t) => { status.textContent = t; setTimeout(() => { if (status.textContent === t) status.textContent = ""; }, 2500); }, lang: L });
  window.__og.dock = dockSideButtons(root, undefined, { lang: L });   // (a phone: the bag, the menu and the depot in one column, the rest folded in the menu; a desktop: where each was made)
  // the house signs (ui/housesign.js): a click or a tap on one looks at it; its window (ui/housewin.js) comes with the server's answer
  const houseSign = window.__og.houseSign = new HouseSign({ view, s, routeTo, follower, lang: L,
    yields: (x, y) => !!propUse.houseDoorUnder(x, y),   // (a house's door beside its sign keeps its own click)
    say: (t) => { status.textContent = t; setTimeout(() => { if (status.textContent === t) status.textContent = ""; }, 2500); } });
  const houseWin = window.__og.houses = new HouseWindow(root, s, { lang: L, words: bannedWords });
  const craftUse = window.__og.craft = new CraftUse({ view, s, skip: ([x, y, z]) => taggedWellAt(x, y, z) });   // (a right click or a close tap on a fire, a well or a cauldron; a tagged well is a world link: ui/propuse.js)
  // the map's doors, chests and world links (ui/propuse.js): a right click or a tap on one walks next to it and uses it; a live
  // creature or an item on the ground under the pointer keeps its own right click (the attack, the item's use)
  window.__og.links = linksPack;
  const propUse = window.__og.props = new PropUse({ view, s, routeTo, follower, lang: L, onLink: () => linksPack.refresh(),
    busy: (ev) => { const id = view.pickEntity(ev.clientX, ev.clientY, s.world.meId, 6); return (id != null && s.world.creatures.get(id)?.health !== 0) || view.pickItem(ev.clientX, ev.clientY) != null; },
    signAt: (x, y) => !!houseSign.signUnder(x, y),   // (a house's sign under the pointer: its look, not its door's use)
    // a map sign's right click: the places it names go on the character's map (world/signs.js signClick), each once
    onSign: (g) => {
      const mem = talk.mem(), r = signClick(g, L, (id) => mem.hasNote(id));
      for (const p of r.add) { const note = { title: p.title, pos: p.pos, symbol: p.symbol }; mem.addNote(p.id, note); bigMap?.onNote({ id: p.id, ...note }); }
      if (r.add.length) gameHud?.setNotes(talk.notes());
      if (r.say === "central") screenMsg.central(r.text); else screenMsg.lower(r.text);
    },
    say: (t) => { status.textContent = t; setTimeout(() => { if (status.textContent === t) status.textContent = ""; }, 2500); } });
  window.__og.touchWalk = touchWalk;
  const follow = window.__og.follow = new Follow({ world: s.world, me: () => s.walker.predicted(), halt: () => follower.stop("follow"), useLink: (p) => propUse.use(p), walkTo: (t) => { const r = routeTo(s.walker.predicted(), t); if (r?.path.length) follower.go(corners(r.path)); return !!r?.path.length; } });
  // fishing (ui/fishing.js): a right click or a tap on a spot's rings fishes there, walking into reach first; the bite's
  // bar over our head, the key F (a phone: the Hook button)
  fishUi = window.__og.fishing = new FishUi(root, view, s, { model: fishing, follower, touch: TOUCH, lang: L, ...(fishItems || {}),
    approach: (from, t) => { const l = layerNear(planCellAt(t.x, t.z), t.y); if (!l || l.bad) return null; const path = findPath(planCellAt, from, { x: t.x, z: t.z, y: l.stand }); return path ? { path } : null; },
    busy: (ev) => { const id = view.pickEntity(ev.clientX, ev.clientY, s.world.meId, 6); return id != null && s.world.creatures.get(id)?.health !== 0; },
    say: (t) => { status.textContent = t; setTimeout(() => { if (status.textContent === t) status.textContent = ""; }, 2500); } });
  // two fingers: pinch zooms, a twist turns the camera (snapped to the keys' 45-degree steps when they lift)
  // and while a walk runs, a second finger dragged sideways turns it (ui/touchwalk.js says which finger), the walk going on
  window.__og.touchCam = TOUCH ? new TouchCam(view.canvas, view, { onTwoTap: (x, y) => point(x, y),
    isTurn: (id) => touchWalk.isTurn(id), invert: () => options.get("invertScroll") }) : null;
  window.__og.onPlayerMenu = onPlayerMenu; window.__og.hasPlayerMenu = hasPlayerMenu;   // (test hooks: a menu registered from the tests)
  addEventListener("blur", () => { held.clear(); spun.clear(); turnButtons?.release(); deskCam.clearKeys(); setSlow(false); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { held.clear(); follower.stop("hidden"); } });
  view.canvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    view.S.zoom = wheelZoom(view.S.zoom, ev.deltaY);   // (the desktop's wheel: view/deskzoom.js)
  }, { passive: false });
  // The desktop attacks on a RIGHT click on a creature; a right click on the current target stops the attack. A right-drag is the camera's (ui/deskcam.js swallows the click that
  // ends one); an NPC answers as a left click does (talk). A mouse's left click only selects; a finger's tap keeps attacking.
  view.canvas.addEventListener("contextmenu", (ev) => {
    const hit = view.pickEntity(ev.clientX, ev.clientY, s.world.meId, 6);
    const c = hit != null ? s.world.creatures.get(hit) : null;
    if (!c || c.health === 0) return;   // (a dying creature: its corpse's right click is the inventory's)
    ev.preventDefault();
    if (c.kind === "npc") { talk.start(hit); chatBox?.drawWords(); return; }
    if (fight) { fight.attack(hit); chase = true; chaseAt = 0; } else { gameHud?.setTarget(hit); view.setTarget(hit); }
  });
  // pointing (ui/point.js): Shift + a left click (a touch screen: a two-finger tap) turns the character there and points
  const point = window.__og.point = (x, y) => {
    const at = view.pick(x, y, standable), to = pointAt(s.walker.predicted(), at);
    if (!to) return null;
    const rec = pointRequest(to.dx, to.dz);
    s.conn.send([rec]);
    return to;
  };
  // (in the capture phase: before the world's other clicks, the walk, a prop's or a fishing spot's use)
  // (a click that ends an item's drag, a Shift-drag of half a stack included, is the drag's: no pointing)
  view.canvas.addEventListener("click", (ev) => { if (!TOUCH && isPointClick(ev) && !inventory?.justDragged && !inventory?.drag) { point(ev.clientX, ev.clientY); ev.stopImmediatePropagation(); } }, true);
  view.canvas.addEventListener("click", (ev) => {
    // a creature clicked: it becomes the target (its name and health in the HUD, a ring under it)
    const hit = view.pickEntity(ev.clientX, ev.clientY, s.world.meId, TOUCH ? 20 : 6);   // (a finger's tap: a wider box)
    // a click: an NPC talks (its greeting; the keyword buttons open under the chat), a monster or a player is attacked;
    // ctrl-click attacks anything the server lets us attack (an NPC included: the server refuses what it must)
    const kindHit = hit != null ? s.world.creatures.get(hit)?.kind : null;
    if (hit != null && kindHit === "npc" && !ev.ctrlKey) { talk.start(hit); chatBox?.drawWords(); return; }
    // our own character, while in a party: Ctrl + click on it (a touch screen: a tap on it) opens our menu, with Leave
    // Party (the desktop's menu on yourself); out of a party the click goes on as before
    if (hit == null && (ev.ctrlKey || TOUCH) && hasPlayerMenu() && inAnyParty(social, s.world.meId)
        && view.pickEntity(ev.clientX, ev.clientY, null, 6) === s.world.meId) {
      openPlayerMenu({ id: s.world.meId, name: ch.name || "", x: ev.clientX, y: ev.clientY });
      return;
    }
    // a desktop: Ctrl + click on another player opens that player's menu (the desktop client's own gesture)
    if (hit != null && kindHit === "player" && ev.ctrlKey && hasPlayerMenu()) {
      openPlayerMenu({ id: hit, name: s.world.creatures.get(hit)?.name || "", x: ev.clientX, y: ev.clientY });
      return;
    }
    // a touch device: a tap on another player opens that player's menu (ui/playermenu.js: the town kit builds it), the
    // player marked with the white "picked" ring; no attack, no walk (a desktop's click still attacks, as always)
    if (hit != null && kindHit === "player" && TOUCH && !ev.ctrlKey && hasPlayerMenu()) {
      const p = s.world.creatures.get(hit);
      view.setTarget(hit, "select");
      gameHud?.setTarget(hit);
      openPlayerMenu({ id: hit, name: p?.name || "", x: ev.clientX, y: ev.clientY });
      return;
    }
    if (hit != null) {
      // a mouse: a left click only selects the creature (the white ring and its box); the attack is the right click's
      // (the desktop's left click also walks to the clicked cell, so the creature's: the walk stops on the cell next to it)
      if (leftClickOnCreature(TOUCH) === "select") {
        chase = false; follow.stop("select"); follower.stop("select"); view.setTarget(hit, "select"); gameHud?.setTarget(hit);
        const cp = s.world.creatures.get(hit)?.pos, me0 = s.walker.predicted();
        if (cp && me0) {
          const cx = Math.round(cp.x), cz = Math.round(cp.z), r = routeTo(me0, { x: cx, z: cz, y: cp.y + STAND });
          const path = r && r.path.length && r.x === cx && r.z === cz ? r.path.slice(0, -1) : r?.path;
          if (path && path.length) follower.go(corners(path));
        }
        return;
      }
      if (fight) { fight.attack(hit); chase = true; chaseAt = 0; } else { gameHud?.setTarget(hit); view.setTarget(hit); }
      return;
    }
    chase = false;
    // a tap or a click on the ground lets go of a creature only looked at (the menu's white ring and box); an attack
    // target stays until the fight ends it (a desktop: as always)
    if (s.world.target == null && (!fight || fight.picked == null)) { gameHud?.setTarget(null); view.setTarget(null); }
    // a touch device: a tap on a corpse opens its loot (the desktop's right click on it; a phone has no right click)
    if (TOUCH && inventory) {
      if (lootButton?.tap(ev.clientX, ev.clientY)) return;   // (a loot bag, or a corpse seen dropping: the bag first, over what lies on it)
    }
    if (depotUse.click(ev.clientX, ev.clientY)) return;
    if (houseSign.click(ev.clientX, ev.clientY)) return;
    if (TOUCH && !inventory?.sheet?.target && !inventory?.justDragged && forgeWin?.tap(ev.clientX, ev.clientY)) return;   // (an anvil within reach: its window)
    if (TOUCH && !inventory?.sheet?.target && !inventory?.justDragged && craftUse.use(ev.clientX, ev.clientY)) return;   // (not while an item waits for its cell)
    if (TOUCH && !inventory?.sheet?.target && !inventory?.justDragged && fishUi?.tap(ev.clientX, ev.clientY)) return;   // (a spot's rings: one tap casts)
    if (TOUCH && !inventory?.sheet?.target && !inventory?.justDragged && propUse.tap(ev.clientX, ev.clientY)) return;   // (a door or a chest: the desktop's right click)
    depotUse.cancel(); houseSign.cancel(); propUse.cancel(); fishUi?.cancel(); follow.stop("ground");
    const me = s.walker.predicted();
    const p = view.pick(ev.clientX, ev.clientY, standable);
    if (!p || !me) return;
    const route = routeTo(me, { x: Math.round(p.x), z: Math.round(p.z), y: p.y + STAND });
    if (route && route.path.length) { follower.go(corners(route.path)); view.mark({ x: route.x, y: route.y - STAND, z: route.z }); }
    else if (!route) { status.textContent = T.noRoute; setTimeout(() => (status.textContent = ""), 1500); }
  });
  // a hit on a top one can stand on (its cell has a layer at that height)
  function standable(h) {
    const l = layerNear(grid.cellAt(Math.round(h.x), Math.round(h.z)), h.y + STAND);
    return !!l && !l.bad && Math.abs(l.stand - (h.y + STAND)) < 0.6;
  }
  // a route to the clicked cell, or (a wall, a table, a bench clicked) to the nearest cell around it one can stand on
  function routeTo(from, t) {
    const cellAt = planCellAt;
    const tries = [[0, 0]];
    for (let r = 1; r <= 2; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++)
      if (Math.max(Math.abs(dx), Math.abs(dz)) === r) tries.push([dx, dz]);
    tries.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    for (const [dx, dz] of tries) {
      const x = t.x + dx, z = t.z + dz, l = layerNear(cellAt(x, z), t.y);
      if (!l || l.bad) continue;
      const path = findPath(cellAt, from, { x, z, y: l.stand });
      if (path) return { path, x, z, y: l.stand };
    }
    return null;
  }

  // ---- the map around us
  let lastStream = 0;
  const seeThrough = { at: -1e9, between: false };   // (the open sky's see-through test, its last answer)
  stream(entered.pos);

  // ---- the frame
  let last = performance.now();
  let ended = null;
  // A cut link (a dropped Tunnel, a sleeping laptop, a tab the browser froze) is no end: back with a clean re-login of
  // the same character (net/reconnect.js: 1 s, 2 s, 4 s ... 60 s, then a button). The server's own end (a kick, a
  // takeover, a refusal) or our leaving is the end.
  const netBanner = $("#netbanner");
  const back = new Reconnector({
    attempt: async () => { await s.reenter(); watchEnd(); return true; },
    // the server's refusal notice (a closed world, an old client) is final: no retry changes it (the desktop's rule too)
    final: (e) => !!e?.notice,
    onState: (st) => {
      window.__og_net = { ...st, error: undefined, notice: st.error?.notice, downs: back?.downs, backs: back?.backs };
      if (st.state === "stopped") {
        netBanner.hidden = true;
        const n = st.error.notice;
        if (n.reason === "client_outdated") { window.__og_refused = n; ended = { outdated: true }; return; }
        ended = n.reason === "world_closed" ? worldClosedText(W, n.world || ch.world || "?", []) : (st.error.message || "refused");
        return;
      }
      if (st.state === "up") {
        netBanner.replaceChildren(h("span", {}, T.back));
        setTimeout(() => { if (back.state === "up") netBanner.hidden = true; }, 2500);
        return;
      }
      if (st.state === "gave-up") {
        netBanner.replaceChildren(h("span", {}, T.gaveUp), h("button", { onclick: () => back.restart() }, T.tryAgain),
          h("button", { onclick: () => location.reload() }, T.again));
        netBanner.hidden = false;
        return;
      }
      const left = st.state === "waiting" && st.inMs >= 2000 ? ` ${T.nextIn} ${Math.round(st.inMs / 1000)} s` : "";
      netBanner.replaceChildren(h("span", {}, `${T.reconnecting} (${Math.min(st.tries + (st.state === "waiting" ? 1 : 0), st.max)}/${st.max})${left}`));
      netBanner.hidden = false;
    },
  });
  // The end of a link: our own leaving -> the login form, quietly (a fresh page: nothing of the session stays in memory);
  // a cut -> the way back; anything else (the server's goodbye, a refusal) -> the "disconnected" screen.
  const watchEnd = () => {
    s.onEnd = (why) => {
      // (a Logout the update notice sent: the page loads again in the new build, net/update.js)
      if (s.leaving) { back.cancel(); console.log("left the game:", why); if (!updater.flow.left()) location.reload(); return; }
      if (s.retryable) { console.warn("link cut:", why); back.dropped(why); return; }
      ended = why;
    };
  };
  watchEnd();
  s.onLeaveRefused = () => { updater.flow.refused(); };   // (a Logout refused in a fight: the server's line shows as the desktop's; the update notice waits for another press)
  // The connection's icon under the top bar (net/unstable.js connState): green, amber or red bars by the link's state
  // (the round trip; the server's hold notice or the page's own signs: late step answers, unsent bytes piling up). Its
  // words show on hover, focus or a tap, and by themselves while unstable ("Conexão instável", with "seguro" only on the
  // server's protected hold); players read plain words, which sign it was only in a debug look. While the reconnect's
  // banner shows, that one says more: the icon goes grey.
  const connIcon = $("#conn"), connTip = connIcon.querySelector(".conn-tip");
  let connKey = "", connTap = 0;
  connIcon.addEventListener("click", () => {
    clearTimeout(connTap);
    const on = connIcon.classList.toggle("tapped");
    if (on) connTap = setTimeout(() => { connIcon.classList.remove("tapped"); connKey = ""; }, 3000);
    connIcon.classList.toggle("open", on || connIcon.dataset.state === "unstable");   // (at once: a slow frame must not delay a tap)
    connKey = "";
  });
  const drawUnstable = (now) => {
    const v = s.unstableView(now), up = back.state === "up";
    const rtt = s.conn && !s.conn.closed ? s.conn.rtt : null;
    const state = connState(v, rtt, up);
    const words = up ? connWords(state, v, rtt, T) : T.reconnecting;
    const dbgWords = debug && v.show ? ` · ${v.source}${s.unstable.why && v.source === "page" ? `: ${s.unstable.why}` : ""}` : "";
    const open = state === "unstable" || connIcon.classList.contains("tapped");
    window.__og_unstable = { ...v, shown: state === "unstable" };
    window.__og_conn = { state, rtt, words, open };
    const key = `${state}|${words}${dbgWords}|${open}`;
    if (key === connKey) return;
    if (state !== connIcon.dataset.state) console.log(state === "unstable" ? `unstable banner: ${words} (${v.source})` : connIcon.dataset.state === "unstable" ? "unstable banner: gone" : `connection: ${state}`);
    connKey = key;
    connIcon.dataset.state = state;
    connIcon.classList.toggle("open", open);
    connIcon.setAttribute("aria-label", words);
    connTip.textContent = words + dbgWords;
  };
  // back into view, or online again: check the link at once (a hidden or frozen tab may have lost it silently)
  const checkLink = (why) => {
    if (back.state === "waiting") { back.now(); return; }
    if (back.state === "up" && s.conn && s.conn.stale(4000)) s.conn.drop(`${why}: nothing heard for a while`);
  };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkLink("back into view"); });
  addEventListener("online", () => checkLink("online again"));
  addEventListener("pageshow", () => checkLink("page shown again"));
  function frameOnce(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (ended) { root.hidden = true; if (ended.outdated) screens.outdated(); else screens.ended(ended); return; }
    if (now - blankAt > 1000) { blankAt = now; worldCheck(now); }
    if (!loading.done) loading.update(view.stats(), grid.chunks.size);
    closeWarn?.update(s.world);
    const d = keyDir() || stick?.dir() || (touchWalk ? touchWalk.dir(s.walker.predicted()) : null);
    if (d) s.walker.setDir(d[0], d[1]);
    else if (!follower.active) s.walker.setDir(0, 0);
    // chase: the attacked creature out of our reach -> a route to it, again every CHASE_REROUTE_MS while it moves
    // (the creature picked until the server's SetTarget answers; its 0, the creature gone, or our death end the chase)
    // the page walks only to a target the server confirmed (SetTarget): an attack refused (a protection zone, PvP off)
    // never moves us; while the answer is pending the chase waits, and its end stops the walk it started
    const w0 = s.world, pending = fight ? fight.pending() : false;
    const tgt = chase && !w0.dead && w0.target != null && !options.get("dontFollowOnAttack") ? w0.creatures.get(w0.target) : null;   // (the Options' "Disable Auto-follow target": no chase)
    const meNow = s.walker.predicted();
    if (chase && !pending && (!tgt || w0.dead || tgt.health === 0)) {
      chase = false;
      if (chaseWalk && follower.active) follower.stop("chase over");
      chaseWalk = false;
    } else if (tgt && meNow) {
      // (as the desktop: into the character's own reach, a bow's from afar; world/fight.js chaseWalks)
      const far = reachDistance(meNow, tgt);
      if (!chaseWalks(meNow, tgt, w0.me.skills)) { if (follower.active) follower.stop("in reach"); }
      else if (now - chaseAt > CHASE_REROUTE_MS) {
        chaseAt = now;
        const route = routeTo(meNow, { x: Math.round(tgt.pos.x), z: Math.round(tgt.pos.z), y: tgt.pos.y });
        if (route && route.path.length) { follower.go(corners(route.path)); chaseWalk = true; }
        lastChase = { far, route: route ? route.path.length : null, me: meNow, to: tgt.pos };
      }
    }
    follow.tick();
    attackButton?.draw(); stopButton?.draw(); skillArc?.check(); carryButton.draw();
    follower.tick(s.walker.predicted());
    depotUse.tick(now);
    marketWin?.tick(now);
    houseSign.tick(now);
    propUse.tick(now);
    fishUi?.tick(now);
    houseWin.tick();
    s.walker.tick(now);
    drawUnstable(now);
    const me = s.walker.predicted() || entered.pos;
    const w = s.world;
    if (w.sideWatch) w.regate(me);   // (a bridge troll is shown on the player's side of its bridge: world/npcgate.js)
    // Which creatures are drawn, as the desktop decides it (audio/hearing.js's Sight: the roof cut, 14 levels, and one
    // under a cover that walls hide from both us and the camera; an NPC by its own rule). Each is judged again every
    // SIGHT_MS. Where the map round a creature or round us has not come yet the rule cannot see walls: there the page
    // keeps its old height filter (our floor only).
    sightMe = me;
    const cutH = view.levels ? view.levels().target.hidden : undefined;
    const known = (p) => !!grid.cellAt(Math.round(p.x), Math.round(p.z));
    const meKnown = known(me);
    const hiddenNow = (c) => {
      const was = sightSeen.get(c.id);
      if (was && now - was.at < SIGHT_MS) return was.hidden;
      const hidden = meKnown && known(c.pos) ? drawSight.actorHidden(c.id, c.pos, { npc: c.kind === "npc", H: cutH }) : !(c.pos.y > me.y - 2.5 && c.pos.y < me.y + 3);
      sightSeen.set(c.id, { at: now - (c.id % 7) * 10, hidden });   // (spread over the frames)
      return hidden;
    };
    if (sightSeen.size > w.creatures.size + 50) for (const id of sightSeen.keys()) if (!w.creatures.has(id)) sightSeen.delete(id);
    const list = [...w.creatures.values()]
      .map((c) => ({ id: c.id, hidden: hiddenNow(c), name: c.name, kind: c.kind, pos: c.pos, dir: c.dir, colors: c.colors,
        variant: c.variant, female: c.female, health: c.health, maxHealth: c.maxHealth, moveSpeed: c.moveSpeed, turn: c.turn,
        ...bodyLook(c),   // (its type, one of the server's own creatures' fields, an NPC's template body: world/state.js)
        mark: w.deathMarks.stacks(c.id),   // (its Morte Certa stacks: world/deathmark.js)
        hands: [c.leftHand | 0, c.rightHand | 0], handFlags: c.outfitFlags | 0, mount: w.mounts.mountOf(c.id), cart: w.mounts.cartOf(c.id), carry: w.carries.of(c.id), plea: w.pleas.has(c.id), summonScale: c.summonScale | 0, worn: [...w.wornPieces.of(c.id, c.actorType).values()].filter(Boolean),
        staff: staffRole(w.staff, c) }));   // (a staff plate: the role's colour, no bar: world/staffplates.js)
    // (our own body in one of the server's own creatures' looks, Papai Noel: its fields too, as every other creature's)
    list.push({ id: w.meId, name: w.me.name, kind: "me", ...bodyLook(w.me), actorType: w.me.actorType, pos: me, colors: w.me.colors, variant: w.me.variant,
      female: w.me.female, health: w.me.health, maxHealth: w.me.maxHealth, mana: w.me.mana, maxMana: w.me.maxMana, dir: s.walker.dir[0] || s.walker.dir[1] ? s.walker.dir : null, slow: s.walker.sprint, moveSpeed: w.me.skills?.moveSpeed,
      turn: w.me.turn, hands: [w.me.outfit?.leftHand | 0, w.me.outfit?.rightHand | 0], handFlags: w.me.outfit?.flags | 0, mount: w.mounts.mountOf(w.meId), cart: w.mounts.cartOf(w.meId), carry: w.carries.of(w.meId), worn: [...w.wornPieces.of(w.meId, w.me.actorType).values()].filter(Boolean), staff: staffRole(w.staff, { kind: "me", name: w.me.name }), ...outfitWin?.preview() });
    view.syncEntities(list);
    plateIcons.tick(list);
    // the lights carried (a lit torch in hand, a light spell...) and the lit items on the ground (view/carried.js)
    const lit = [];
    if (w.me.light) lit.push({ key: `c${w.meId}`, id: w.meId, pos: me, ...w.me.light });
    for (const c of list) {
      const cr = c.kind !== "me" && w.creatures.get(c.id);
      if (!cr) continue;
      if (cr.light) lit.push({ key: `c${c.id}`, id: c.id, pos: cr.pos, ...cr.light });
      const own = permanentLight(c.actorType);   // (a creature's own light: the Obelisk's glow, a wisp's)
      if (own) lit.push({ key: `p${c.id}`, id: c.id, pos: cr.pos, ...own });
    }
    for (const it of w.items.values()) if (it.light) lit.push({ key: `i${it.id}`, id: null, pos: it.pos, ...it.light });
    view.setCarried?.(lit);
    // the bubbles over the heads: redrawn only when a speaker's lines change
    const t = now / 1000;
    for (const id of new Set([...bubbles.ids(), ...bubbleKeys.keys()])) {
      const lines = bubbles.active(id, t), key = lines.map((l) => `${l.kind}:${l.text}`).join("|");
      if (bubbleKeys.get(id) === key) continue;
      if (key) bubbleKeys.set(id, key); else bubbleKeys.delete(id);
      // (the speaker's line over the words, as the desktop's: "Name says:")
      const who = id === w.meId ? w.me?.name : w.creatures.get(id)?.name;
      const head = key ? speakerLine(who, lines[0].kind, uiMessages, L) : null;
      view.setBubble(id, key ? `${head}|${key}` : null, key && uiFont ? (u) => composeBubble(uiFont, lines, COLORS, { scale: u, head }) : null);
    }
    if (talk.active) { talk.tick(me, { busy: !!shop?.open }); if (!talk.active) chatBox?.drawWords(); }
    shop?.tick();
    stats?.draw();
    trade?.tick();
    friends?.tick();
    skillPanel?.tick();
    taskPanel?.tick();
    bestiaryWin?.tick();
    giftWin?.tick();
    mountPanel?.tick();
    forgeWin?.tick();
    cookWin?.tick();
    quests?.tick();
    battle?.tick(now);
    bossBar?.tick();
    const shownMe = view.shown(w.meId) || me;
    view.focus(shownMe);
    view.setCut(cutAt(me));
    // (a roof marker over us decides the cut, as on the desktop: its level, or the open sky; none: a map cube over us)
    const overMe = roofCubes(grid, me.x, me.z);
    const mark = view.roofCut ? view.roofCut(me, overMe) : null;
    const covered = mark ? !mark.open : coveredAt(overMe, me.y);
    // under the open sky, every 0.1 s as the desktop: does something stand between the camera and us (the see-through)?
    if (covered) seeThrough.between = false;
    else if (now - seeThrough.at > 100) { seeThrough.at = now; seeThrough.between = gridBetween(me, view.eye(), (x, z) => roofCubes(grid, x, z)); }
    view.setLevels(me.y, covered, seeThrough.between, mark && !mark.open ? mark.hidden : null);   // (the desktop's levels: view/levels.js, when the assets site has its table)
    view.setHour(hourOf(gameClock.read()));
    if (now - lastStream > 500) { lastStream = now; stream(me); }
    if (inventory) { inventory.draw(); view.syncItems(inventory.groundList(me), (t, n) => groundPicture(inventory.items, t, inventory.icon(t, n))); }
    bigMap?.tick(me, { cut: cutAt(me), covered: cutAt(me) < 1000, others: list.filter((e) => e.kind !== "me"), yaw: view.S.yaw, dir: s.walker.dir });
    frameDt += dt;   // (the Options' FPS limit: a frame not drawn passes its time to the next drawn one)
    const acting = actionAnims.tick(now, (id) => view.shown(id), (id) => (id === w.meId ? w.me.health === 0 : w.creatures.get(id)?.health === 0));
    for (const [id, st] of sittingHolds(w, acting)) acting.set(id, st);   // (/sit: the desktop's sitting pose, world/sitpose.js)
    for (const [id, st] of acting) {
      const k = `${st.state}|${st.seq}`;
      if (actionKeys.get(id) !== k && view.setAction(id, st)) actionKeys.set(id, k);
    }
    for (const id of [...actionKeys.keys()]) if (!acting.has(id)) { actionKeys.delete(id); view.setAction(id, null); }
    if (!bigMap?.open && (!optUi || optUi.frame(now))) { view.frame(Math.min(0.25, frameDt)); frameDt = 0; }   // (the big map open: the world is not drawn under it, as the desktop's cameras stop)
    const where = `${me.x.toFixed(1)}, ${me.y.toFixed(1)}, ${me.z.toFixed(1)}${s.conn.rtt != null ? `  ·  ${Math.round(s.conn.rtt)} ms` : ""}`;
    if (gameHud) {
      gameHud.update(w, me, { covered: cutAt(me) < 1000, others: list.filter((e) => e.kind !== "me"), yaw: view.S.yaw, face: bigMap?.face ?? 0, bigOpen: !!bigMap?.open });
      if (gameHud.targetId == null && (!fight || fight.picked == null)) view.setTarget(null);
      if (debug) dbg.textContent = where;
    } else {
      const hp = w.me.maxHealth ? `${w.me.health}/${w.me.maxHealth}` : "";
      hud.textContent = `${w.me.name || ""}  ♥ ${hp}${debug ? `  ·  ${where}  ·  ${w.creatures.size}` : ""}`;
    }
    return true;
  }
  // One frame, then the next one asked for. A frame that throws (a part of the picture that can't be drawn) is warned
  // once and the loop goes on, so the world, the bars and the windows keep moving; only the game's end stops it.
  let frameWarned = false;
  function tick(now) {
    let again = true;
    try { again = frameOnce(now); } catch (err) { if (!frameWarned) { frameWarned = true; console.error("a frame failed, the next one goes on:", err); } }
    if (again) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// The world's picture, shared by the game and the viewer: the view, the map's grid, the look (the client's own: one
// look for every device since 2026-12-02, the light one is gone), from the assets site (the config's "assetsBase",
// default assets.opengea.tech: world/assets-cache.js, kept in this browser's cache), the streaming. The grid (the walk,
// the click routes, the cut) is the assets site's copy when its latest.json names one ("grid"), else the map's (the
// config's "mapBase"); a chunk with no full file shows the grid's blocks.
async function worldView(cfg, root) {
  const mapBase = new URL(cfg.mapBase || "https://map.opengea.tech/map3d/", location.href);
  const assetsBase = new URL(cfg.assetsBase || "https://assets.opengea.tech/", location.href).href;
  const open = (kind) => new AssetStore(assetsBase, kind).init().catch((e) => { console.warn(`assets ${kind}:`, e.message); return null; });
  const [store, actors, shading, renderDoc, grassDoc, lidsDoc, doorsDoc, cartsDoc, xmasDecorDoc, hidersDoc] = await Promise.all([open("full"), open("actors"),
    loadShading(assetsBase).catch((e) => { console.warn("assets shading:", e.message); return null; }),
    loadRender(assetsBase).catch((e) => { console.warn("assets render:", e.message); return null; }),
    loadGrass(assetsBase).catch((e) => { console.warn("assets grass:", e.message); return null; }),
    loadLids(assetsBase).catch((e) => { console.warn("assets lids:", e.message); return null; }),
    loadDoors(assetsBase).catch((e) => { console.warn("assets doors:", e.message); return null; }),
    loadCarts(assetsBase).catch((e) => { console.warn("assets carts:", e.message); return null; }),
    loadXmasDecor(assetsBase).catch((e) => { console.warn("assets xmasdecor:", e.message); return null; }),
    loadHiders(assetsBase).catch((e) => { console.warn("assets hiders:", e.message); return null; })]);
  // (the walk grid and the minimap's tiles: the assets site's when its latest.json names them, else the map site's)
  const latest = await fetch(new URL("latest.json", assetsBase).href, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const bases = worldBases(latest, assetsBase, mapBase.href, cfg.tilesBase || "https://map.opengea.tech/tiles/");
  const xmasGenDoc = loadXmasGen(assetsBase).catch((e) => { console.warn("assets xmasgen:", e.message); return null; });   // (the Christmas Generator's file)
  const grid = await new Grid(bases.grid).init();
  try { localStorage.removeItem("og.look"); } catch { /* no storage */ }   // (the old look switch's saved choice)
  // (what the players hold: opened when the first player is drawn; a site without it stays quiet)
  const weapons = () => new AssetStore(assetsBase, "weapons").init().catch(() => null);
  const actions = () => new AssetStore(assetsBase, "actions").init().catch(() => null);   // (the search and fishing clips; a site without them: none play)
  const snowPack = () => loadSnowCover(assetsBase).catch((e) => { console.warn("assets snow cover:", e.message); return null; });   // (opened the first time the cover is on)
  // (the general head pieces' folder: view/outfitcaps.js; a site without it draws none)
  const pieces = latest?.pieces ? new URL(latest.pieces, assetsBase).href : null;
  const look = { mode: "full", store, actors, shading, render: renderDoc, weapons, actions, grass: grassDoc, lids: lidsDoc, doors: doorsDoc, carts: cartsDoc,
    xmasdecor: xmasDecorDoc, pieces, hiders: hidersDoc, snowPack };
  const view = createView(root.querySelector(".stage"), { mapBase, look, render: renderOptions(), shadows: !slowDevice(),
    snowCount: snowBudget({ phone: PHONE, slow: slowDevice() }) });   // (the sun's shadows: on, phones and tablets too; off on a slow device: ~2 ms a frame)
  look.xmasgen = await xmasGenDoc;   // (before the first chunk: its stock tree is hidden as the chunk comes in)
  grid.onChunk = (c) => view.addChunk(c);
  view.setSolid((x, z) => grid.cellAt(x, z));   // (the water's foam: the map's solid cubes)
  const ground = false;   // (the grid's cells only: the ground is the full look's)
  // the chunks streamed around us: 2 chunks each way (25: 80 cells across). A phone: 1 each way (9: 48 cells; its
  // landscape view spans ~30 at the character) and one more row ahead, where the camera looks far (12 chunks); the wide
  // upright camera sees much further ahead, so it keeps 2. Dropped 2 chunks beyond.
  const stream = (p) => {
    const r = PHONE && !wideCamera ? 1 : 2;
    grid.around(p.x, p.z, r, ground).catch((e) => console.warn("map", e));
    if (r === 1) {
      const y = (view.S.yaw * Math.PI) / 180;
      grid.around(p.x + Math.sin(y) * 16, p.z + Math.cos(y) * 16, 1, ground).catch((e) => console.warn("map", e));
    }
    for (const c of grid.prune(p.x, p.z, r + 2)) view.dropChunk(c);
  };
  // a roof or a cave ceiling over a spot: what is above its head is cut (the game hides it near its character)
  const cutAt = (me) => {
    const cell = grid.cellAt(Math.round(me.x), Math.round(me.z));
    const feet = me.y - STAND;
    const over = cell && cell.cubes.some((c) => c.y - 1 > feet + 1.6);
    return over ? feet + 2.4 : 1000;
  };
  return { view, grid, look, stream, cutAt, store, assetsBase, tilesBase: bases.tiles };
}

// A phone held upright: the game is made for a sideways screen (its camera shows ~6 cells across on a 390-px-wide one).
// A touch phone in portrait gets a "turn your phone" card; "play upright" dismisses it (remembered) and the camera opens
// up to show at least 14 cells across. A narrow window with no touch (a desktop's, a test's) gets that camera at once.
// ?portrait=card|wide forces one (the pictures of both).
const PORTRAIT_CELLS = 14;
let wideCamera = false;   // (the upright camera on: the streaming keeps its 2 chunks each way)
function portrait(root, view) {
  const forced = new URLSearchParams(location.search).get("portrait");
  let upright = forced === "wide";
  try { if (!forced && localStorage.getItem("og.portrait") === "upright") upright = true; } catch { /* no storage */ }
  const card = h("div", { class: "turn-card", hidden: true },
    h("div", { class: "turn-box og-panel" },
      h("div", { class: "turn-icon", "aria-hidden": "true" }),
      h("p", { class: "og-thick og-outline" }, T.turn),
      h("p", { class: "og-outline turn-why" }, T.turnWhy),
      // (Android: fullscreen, which also allows locking the screen sideways; an iPhone has neither)
      canFullscreen() ? h("button", { type: "button", class: "og-btn og-btn-gold turn-fs og-outline", onclick: () => goFullscreen().then(fit) }, T.fullscreen) : null,
      h("button", { type: "button", class: "turn-upright og-btn og-btn-small og-outline", onclick: () => {
        upright = true;
        try { localStorage.setItem("og.portrait", "upright"); } catch { /* no storage */ }
        fit();
      } }, T.stayPortrait)));
  root.append(card);
  const fit = () => {
    const tall = innerHeight > innerWidth && innerWidth <= 520;
    const cardOn = tall && (TOUCH || forced === "card") && !upright && forced !== "wide";
    card.hidden = !cardOn;
    wideCamera = tall && !cardOn;
    view.setMinCells(wideCamera ? PORTRAIT_CELLS : null);
  };
  addEventListener("resize", fit);
  fit();
}

// The viewer (local test configs only: "viewer": true): no login, the world at ?at=x,z or x,y,z (y: the top layer
// there), ?yaw=, ?zoom=, ?cut=off, ?assets=<assets site>. For pictures and checks of the look.
async function viewer(cfg, q) {
  $("#screen").hidden = true;
  const root = $("#world");
  root.hidden = false;
  if (q.get("assets")) cfg = { ...cfg, assetsBase: q.get("assets") };   // (another assets site: the raw-against-compressed check)
  const { view, grid, stream, cutAt, store } = await worldView(cfg, root);
  view.setCover(false);   // (no character here: the look pictures show every wall)
  const at = q.get("at").split(",").map(Number);
  const p = { x: at[0], z: at[at.length - 1], y: at.length === 3 ? at[1] : null };
  await grid.around(p.x, p.z, 0);
  if (p.y == null) {
    const c = grid.cellAt(Math.round(p.x), Math.round(p.z));
    p.y = c && c.layers.length ? Math.max(...c.layers.map((l) => l.stand)) : STAND;
  }
  if (q.get("yaw")) view.S.yaw = +q.get("yaw");
  if (q.get("zoom")) view.S.zoom = clampZoom(+q.get("zoom"));
  if (q.get("hour")) view.setHour(+q.get("hour"));
  root.querySelector(".hud").textContent = `${p.x}, ${p.y.toFixed(1)}, ${p.z}`;
  root.querySelector(".leave").hidden = true;
  view.focus(p);
  stream(p);
  window.__og = { view, grid, viewer: p, store };
  let last = performance.now();
  const tick = (now) => {
    view.focus(p);
    view.setCut(q.get("cut") === "off" ? 1000 : cutAt(p));
    const overP = roofCubes(grid, p.x, p.z), mark = view.roofCut ? view.roofCut(p, overP) : null;
    view.setLevels(p.y, q.get("cut") !== "off" && (mark ? !mark.open : coveredAt(overP, p.y)), false, mark && !mark.open ? mark.hidden : null);
    view.frame(Math.min(0.1, (now - last) / 1000));
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

main();
