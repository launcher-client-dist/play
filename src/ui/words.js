// The login's words in the page's language (pt, en, es, zh) and every login failure in the game's own words, never a raw
// code. The pt and en texts are the client's own (its EnumTranslations: LoginWrongPass, LoginAccNotFound, ...); es is
// the page's own (the client ships no Spanish table yet), as are the few lines the client has none for (the web's
// "reload the page", too many attempts without a time, the server not answering). zh (Simplified Chinese) is the game's
// Chinese table where it has the line, else the page's own.

// The page's languages, as the language picker lists them
export const LANGS = ["pt", "en", "es", "zh"];
// The page's language: ?lang=pt-BR|es|en|zh first (as the game's), else the browser's.
export function pageLang(nav = globalThis.navigator, search = globalThis.location?.search || "") {
  const l = (new URLSearchParams(search).get("lang") || nav?.language || "pt").toLowerCase();
  return l.startsWith("pt") ? "pt" : l.startsWith("es") ? "es" : l.startsWith("zh") ? "zh" : "en";
}
// the document's lang attribute for a page language
export const HTML_LANG = { pt: "pt-BR", es: "es", en: "en", zh: "zh-CN" };

// A window's table {pt, en, es, zh} for a language; a key Spanish or Chinese lacks falls back to the English (one level
// deep, for nested groups like the shop's errors).
export function wordsFor(table, lang) {
  if (lang === "pt") return table.pt;
  if ((lang !== "es" && lang !== "zh") || !table[lang]) return table.en;
  const out = { ...table.en };
  for (const [k, v] of Object.entries(table[lang])) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) ? { ...table.en[k], ...v } : v;
  }
  return out;
}
// A table in the page's language picked straight by key ({pt, en, es, zh}[lang]): wordsFor's per-key English fallback
export const pick = (table, lang) => (table[lang] ? wordsFor(table, lang) : table.en);

export const WORDS = {
  pt: {
    login: "Entrar", account: "Conta:", password: "Senha:", character: "Personagem:", charId: "Id:", remember: "Lembrar minha conta",
    enter: "Entrar", recover: "Recuperar Conta", create: "Criar Conta", typeHere: "Digite o texto...", version: "Versão do Cliente",
    web: "navegador", connecting: "Conectando ao servidor...", entering: "Entrando no mundo...", chars: "Seus Personagens",
    play: "Jogar", level: "Nível", world: "Mundo", soon: "Em breve no navegador.", loading: "Carregando o mundo",
    loadingModels: "Carregando os personagens", ended: "Desconectado do servidor.", again: "Entrar de novo", close: "Fechar",
    outdated: "Esta versão do jogo está desatualizada.", outdatedHow: "Atualize a página para jogar com a versão nova.",
    reload: "Atualizar a página", outdatedHard: "Se continuar aparecendo, aguarde alguns minutos ou use Ctrl+F5.",
    // failures
    wrongPass: "Senha incorreta.", accNotFound: "Conta não encontrada.", invalidLogin: "Credenciais de login inválidas.",
    loginShort: "Login muito curto.", loginLong: "Login muito longo.", passShort: "Senha muito curta.", passLong: "Senha muito longa.",
    invalidPass: "Senha inválida.", banned: "Sua conta está banida.\nEntre em contato com um gerente de comunidade para mais informações.",
    tooMany: "Muitas tentativas de entrar. Aguarde um pouco e tente de novo.", serverDown: "Servidor não encontrado. Tente de novo em instantes.",
    signFail: "Login falhou.", noChars: "Esta conta não tem personagens.", accOnline: "Você só pode entrar com um personagem da sua conta por vez.",
    serverFull: "Servidor está cheio.\nPor favor, tente novamente mais tarde.", internal: "Erro interno do sistema.",
    // creating an account (the client's own words; the repeat field's, the back link's and the created line are the page's)
    email: "E-mail:", repeat: "Repetir senha:", back: "Voltar", creating: "Criando Conta...", created: "Conta criada. Entre com ela.",
    infoCreate: "Digite acima as informações necessárias para criar uma conta.", passMismatch: "As senhas não coincidem.",
    passWeak: "Senha muito fraca.\nPrecisa de uma maiúscula, minúscula, dígito e caractere especial.",
    emailEmpty: "O email não pode estar vazio.", emailBad: "O endereço de email não é válido.", emailNoPlus: "Emails não podem ter o sinal '+'.",
    accInUse: "Conta já está em uso.", emailInUse: "O email já está em uso.", createOff: "Criação de conta está atualmente desativada.",
    tooManyTries: "Muitas tentativas. Aguarde um pouco e tente de novo.", createAccFail: "Não foi possível criar a conta. Tente de novo.",
    // creating a character (the client's own words; the first-character, the rule and the session lines are the page's)
    newChar: "Criar Personagem", charName: "Nome do Personagem:", sexMale: "Sexo: Masculino", sexFemale: "Sexo: Feminino", worldLabel: "Mundo:",
    creatingChar: "Criando Personagem...", charCreated: "Personagem criado com sucesso.", charInvalid: "Nome de personagem inválido.",
    charShort: "Nome de personagem muito curto.", charLong: "Nome de personagem muito longo.", charUsed: "Nome de personagem já em uso.",
    charTooMany: "Muitos personagens criados", charFail: "Criação de personagem falhou.", worldNotFound: "Servidor não encontrado.",
    firstChar: "Sua conta ainda não tem personagens: crie o primeiro.", charRule: "Só letras e espaços, de 3 a 20.",
    sessionEnded: "Sua sessão expirou. Entre de novo.",
    // the login and create-account cards (the page's own lines)
    loginSub: "Jogue no navegador, sem baixar nada.", createSub: "Uma conta nova em poucos campos.", noAccount: "Ainda não tem conta?",
    phAccount: "Digite a sua conta", phPassword: "Digite a sua senha", phNewAccount: "Escolha o nome da conta",
    phEmail: "voce@exemplo.com", phNewPass: "Senha", phAgain: "De novo",
    passRule: "A senha precisa de 8 caracteres ou mais, com uma maiúscula, uma minúscula, um número e um símbolo.",
    playingAt: "Jogando no navegador em", langLabel: "Idioma",
    dlTitle: "Baixe o jogo", dlBest: "Melhor experiência", dlLine: "O jogo inteiro, sempre atualizado.", dlButton: "Baixar",
    // the page as an app (ui/install.js): the login card's line, and the iPhone/iPad steps card
    installApp: "Instalar app", fullscreenNow: "Tela cheia agora", iosTitle: "Instalar no seu aparelho",
    iosStep1: "Toque em Compartilhar na barra do Safari (se não aparecer, toque antes em •••).",
    iosStep2: "Role e toque em \"Adicionar à Tela de Início\".", iosAfter: "O jogo abre em tela cheia pelo ícone, como um app.",
    gotIt: "Entendi",
    // the new character as a stage (C3): the badge, the panels, "Seu caminho" (the class trainer's price is the desktop's
    // "Aceitar (100g)"; a class is for good: decided 2026-10-29), the sex cards' short words
    stageBadge: "{0} · Nível {1}", whoAreYou: "Quem é você", yourPath: "Seu caminho", startAs: "Você começa como {0}",
    trainerTeaches: "Depois, um treinador de classe te ensina a ser:", classCost: "Custa 100 de ouro e a escolha é para sempre.",
    sexMaleShort: "Masculino", sexFemaleShort: "Feminino",
    // the character list (S2), deleting a character (the desktop's own words: Deletar Personagem, Deletar, Cancelar, Sair,
    // Senha incorreta, Tem certeza? ..., Personagem deletado.; the rest is the page's) and logging out
    slotsUsed: "{0} de {1} espaços usados. Escolha com quem jogar.", chooseWho: "Escolha com quem jogar.", selected: "Selecionado",
    playWith: "Jogar com {0}", emptySlot: "Espaço vazio", lineLevel: "Nível {0}", lineWorld: "Mundo {0}",
    deleteChar: "Deletar Personagem", logout: "Sair", stepOf: "Passo {0} de {1}", cantUndo: "Isto não pode ser desfeito.",
    cantUndoWhy: "{0} sai da sua conta para sempre, com tudo o que tem. Não dá para recuperar depois.",
    accountPassword: "Senha da conta", deleteBtn: "Deletar", cancel: "Cancelar", sure: "Tem certeza?",
    sureWhy: "Esteja ciente de que esta decisão não é reversível. {0} será deletado agora.", yesDelete: "Sim, deletar",
    deleting: "Deletando o personagem...", charDeleted: "Personagem deletado.",
    deleteFail: "Não foi possível deletar o personagem. Tente de novo em instantes.", charGone: "Este personagem não está mais na sua conta.",
    // the login queue (Message 252: the desktop's own two lines) and, before a season opens, its countdown (the page's own)
    queueFull: "Servidor está cheio.", queuePos: "Você está atualmente na posição #{0} da fila.",
    seasonWait: "A temporada ainda não começou.", opensIn: "Yggdrasil abre em {0}",
    together: "Todos entram juntos ao meio-dia (horário de Brasília).", canWait: "Você pode esperar aqui.", enteringNow: "Entrando...",
    // a character of a closed world (the season): its card greyed, this hint on its line, the notice when it is picked or refused
    worldFrozen: "{0}: congelado", worldClosed: "Este personagem está no mundo {0}, congelado durante a temporada. Crie um personagem em {1}.",
    worldClosedNew: "Este personagem está no mundo {0}, congelado durante a temporada. Crie um personagem novo.",
  },
  en: {
    login: "Login", account: "Account:", password: "Password:", character: "Character:", charId: "Id:", remember: "Remember my account",
    enter: "Login", recover: "Recover Account", create: "Create Account", typeHere: "Enter text...", version: "Client Version",
    web: "browser", connecting: "Connecting to server...", entering: "Entering the world...", chars: "Your Characters",
    play: "Play", level: "Lvl", world: "World", soon: "Coming soon to the browser.", loading: "Loading the world",
    loadingModels: "Loading the characters", ended: "Disconnected from server.", again: "Enter again", close: "Close",
    outdated: "This version of the game is out of date.", outdatedHow: "Reload the page to play the new version.",
    reload: "Reload the page", outdatedHard: "If it keeps showing, wait a few minutes or press Ctrl+F5.",
    wrongPass: "Incorrect password.", accNotFound: "Account not found.", invalidLogin: "Invalid login credentials.",
    loginShort: "Login is too short.", loginLong: "Login is too long.", passShort: "Password is too short.", passLong: "Password is too long.",
    invalidPass: "Invalid password.", banned: "Your account is banned.\nReach out to a community manager for more information.",
    tooMany: "Too many login attempts. Wait a little and try again.", serverDown: "Server not found. Try again in a moment.",
    signFail: "Sign-in failed.", noChars: "This account has no characters.", accOnline: "You may only login with one character of your account at the same time.",
    serverFull: "Server is full.\nPlease, try again later.", internal: "Internal system error.",
    // creating an account (the client's own words; the repeat field's, the back link's and the created line are the page's)
    email: "Email:", repeat: "Repeat password:", back: "Back", creating: "Creating Account...", created: "Account created. Log in with it.",
    infoCreate: "Input above the necessary info for creating an account.", passMismatch: "Passwords don't match.",
    passWeak: "Password is too weak.\nIt needs one uppercase, lowercase, digit and special character.",
    emailEmpty: "Email cannot be empty.", emailBad: "Email address is not valid.", emailNoPlus: "Emails cannot have a '+' sign in them.",
    accInUse: "Account is already in use.", emailInUse: "Email is already in use.", createOff: "Account creation is currently disabled.",
    tooManyTries: "Too many attempts. Wait a little and try again.", createAccFail: "The account could not be created. Try again.",
    // creating a character (the client's own words; the first-character, the rule and the session lines are the page's)
    newChar: "Create Character", charName: "Character Name:", sexMale: "Sex: Male", sexFemale: "Sex: Female", worldLabel: "World:",
    creatingChar: "Creating Character...", charCreated: "Character successfully created.", charInvalid: "Invalid character name.",
    charShort: "Character name too short.", charLong: "Character name too long.", charUsed: "Character name already in use.",
    charTooMany: "Too many characters created", charFail: "Character creation failed.", worldNotFound: "Server not found.",
    firstChar: "Your account has no characters yet: create the first one.", charRule: "Letters and spaces only, 3 to 20.",
    sessionEnded: "Your session ended. Log in again.",
    loginSub: "Play in your browser, nothing to download.", createSub: "A new account in a few fields.", noAccount: "No account yet?",
    phAccount: "Enter your account", phPassword: "Enter your password", phNewAccount: "Choose an account name",
    phEmail: "you@example.com", phNewPass: "Password", phAgain: "Again",
    passRule: "The password needs 8 characters or more, with an uppercase, a lowercase, a digit and a symbol.",
    playingAt: "Playing in the browser at", langLabel: "Language",
    dlTitle: "Get the game", dlBest: "Best experience", dlLine: "The full game, always up to date.", dlButton: "Download",
    installApp: "Install app", fullscreenNow: "Full screen now", iosTitle: "Install on your device",
    iosStep1: "Tap Share in Safari's bar (if you don't see it, tap ••• first).",
    iosStep2: "Scroll and tap \"Add to Home Screen\".", iosAfter: "The game opens full screen from its icon, like an app.",
    gotIt: "Got it",
    stageBadge: "{0} · Level {1}", whoAreYou: "Who you are", yourPath: "Your path", startAs: "You start as a {0}",
    trainerTeaches: "Later, a class trainer teaches you to be a:", classCost: "It costs 100 gold and the choice is for good.",
    sexMaleShort: "Male", sexFemaleShort: "Female",
    slotsUsed: "{0} of {1} slots used. Choose who to play.", chooseWho: "Choose who to play.", selected: "Selected",
    playWith: "Play as {0}", emptySlot: "Empty slot", lineLevel: "Level {0}", lineWorld: "World {0}",
    deleteChar: "Delete Character", logout: "Logout", stepOf: "Step {0} of {1}", cantUndo: "This cannot be undone.",
    cantUndoWhy: "{0} leaves your account for good, with everything they carry. There is no way to get them back.",
    accountPassword: "Account password", deleteBtn: "Delete", cancel: "Cancel", sure: "Are you sure?",
    sureWhy: "Please be aware that this decision is not reversible. {0} will be deleted now.", yesDelete: "Yes, delete",
    deleting: "Deleting the character...", charDeleted: "Character deleted.",
    deleteFail: "The character could not be deleted. Try again in a moment.", charGone: "This character is no longer on your account.",
    queueFull: "Server is full.", queuePos: "You are currently placed at position #{0} in the queue.",
    seasonWait: "The season has not started yet.", opensIn: "Yggdrasil opens in {0}",
    together: "Everyone enters together at noon (Brasília time).", canWait: "You can wait here.", enteringNow: "Entering...",
    worldFrozen: "{0}: frozen", worldClosed: "This character is in the world {0}, frozen during the season. Create a character in {1}.",
    worldClosedNew: "This character is in the world {0}, frozen during the season. Create a new character.",
  },
  es: {
    login: "Entrar", account: "Cuenta:", password: "Contraseña:", character: "Personaje:", charId: "Id:", remember: "Recordar mi cuenta",
    enter: "Entrar", recover: "Recuperar Cuenta", create: "Crear Cuenta", typeHere: "Ingresa el texto...", version: "Versión del Cliente",
    web: "navegador", connecting: "Conectando al servidor...", entering: "Entrando al mundo...", chars: "Tus Personajes",
    play: "Jugar", level: "Nivel", world: "Mundo", soon: "Pronto en el navegador.", loading: "Cargando el mundo",
    loadingModels: "Cargando los personajes", ended: "Desconectado del servidor.", again: "Entrar de nuevo", close: "Cerrar",
    outdated: "Esta versión del juego está desactualizada.", outdatedHow: "Recarga la página para jugar con la versión nueva.",
    reload: "Recargar la página", outdatedHard: "Si sigue apareciendo, espera unos minutos o usa Ctrl+F5.",
    wrongPass: "Contraseña incorrecta.", accNotFound: "Cuenta no encontrada.", invalidLogin: "Credenciales de acceso inválidas.",
    loginShort: "El usuario es muy corto.", loginLong: "El usuario es muy largo.", passShort: "La contraseña es muy corta.", passLong: "La contraseña es muy larga.",
    invalidPass: "Contraseña inválida.", banned: "Tu cuenta está suspendida.\nContacta a un gestor de la comunidad para más información.",
    tooMany: "Demasiados intentos. Espera un poco y vuelve a intentarlo.", serverDown: "Servidor no encontrado. Inténtalo de nuevo en un momento.",
    signFail: "El acceso falló.", noChars: "Esta cuenta no tiene personajes.", accOnline: "Solo puedes entrar con un personaje de tu cuenta a la vez.",
    serverFull: "El servidor está lleno.\nPor favor, inténtalo más tarde.", internal: "Error interno del sistema.",
    // creating an account (the page's own Spanish; the client ships none)
    email: "Correo:", repeat: "Repetir contraseña:", back: "Volver", creating: "Creando la cuenta...", created: "Cuenta creada. Entra con ella.",
    infoCreate: "Escribe arriba los datos necesarios para crear una cuenta.", passMismatch: "Las contraseñas no coinciden.",
    passWeak: "La contraseña es muy débil.\nNecesita una mayúscula, una minúscula, un dígito y un carácter especial.",
    emailEmpty: "El correo no puede estar vacío.", emailBad: "La dirección de correo no es válida.", emailNoPlus: "El correo no puede llevar el signo '+'.",
    accInUse: "La cuenta ya está en uso.", emailInUse: "El correo ya está en uso.", createOff: "La creación de cuentas está desactivada por ahora.",
    tooManyTries: "Demasiados intentos. Espera un poco y vuelve a intentarlo.", createAccFail: "No se pudo crear la cuenta. Inténtalo de nuevo.",
    // creating a character (the page's own Spanish)
    newChar: "Crear Personaje", charName: "Nombre del personaje:", sexMale: "Sexo: Masculino", sexFemale: "Sexo: Femenino", worldLabel: "Mundo:",
    creatingChar: "Creando el personaje...", charCreated: "Personaje creado con éxito.", charInvalid: "Nombre de personaje inválido.",
    charShort: "El nombre del personaje es muy corto.", charLong: "El nombre del personaje es muy largo.", charUsed: "El nombre del personaje ya está en uso.",
    charTooMany: "Demasiados personajes creados", charFail: "No se pudo crear el personaje.", worldNotFound: "Servidor no encontrado.",
    firstChar: "Tu cuenta aún no tiene personajes: crea el primero.", charRule: "Solo letras y espacios, de 3 a 20.",
    sessionEnded: "Tu sesión terminó. Entra de nuevo.",
    loginSub: "Juega en el navegador, sin descargar nada.", createSub: "Una cuenta nueva en pocos campos.", noAccount: "¿Aún no tienes cuenta?",
    phAccount: "Escribe tu cuenta", phPassword: "Escribe tu contraseña", phNewAccount: "Elige el nombre de la cuenta",
    phEmail: "tu@ejemplo.com", phNewPass: "Contraseña", phAgain: "Otra vez",
    passRule: "La contraseña necesita 8 caracteres o más, con una mayúscula, una minúscula, un número y un símbolo.",
    playingAt: "Jugando en el navegador en", langLabel: "Idioma",
    dlTitle: "Descarga el juego", dlBest: "Mejor experiencia", dlLine: "El juego completo, siempre actualizado.", dlButton: "Descargar",
    installApp: "Instalar app", fullscreenNow: "Pantalla completa ahora", iosTitle: "Instalar en tu dispositivo",
    iosStep1: "Toca Compartir en la barra de Safari (si no aparece, toca antes •••).",
    iosStep2: "Desliza y toca \"Agregar a pantalla de inicio\".", iosAfter: "El juego se abre en pantalla completa desde su icono, como una app.",
    gotIt: "Entendido",
    stageBadge: "{0} · Nivel {1}", whoAreYou: "Quién eres", yourPath: "Tu camino", startAs: "Empiezas como {0}",
    trainerTeaches: "Después, un entrenador de clase te enseña a ser:", classCost: "Cuesta 100 de oro y la elección es para siempre.",
    sexMaleShort: "Masculino", sexFemaleShort: "Femenino",
    slotsUsed: "{0} de {1} espacios usados. Elige con quién jugar.", chooseWho: "Elige con quién jugar.", selected: "Seleccionado",
    playWith: "Jugar con {0}", emptySlot: "Espacio vacío", lineLevel: "Nivel {0}", lineWorld: "Mundo {0}",
    deleteChar: "Borrar Personaje", logout: "Salir", stepOf: "Paso {0} de {1}", cantUndo: "Esto no se puede deshacer.",
    cantUndoWhy: "{0} sale de tu cuenta para siempre, con todo lo que lleva. No hay forma de recuperarlo después.",
    accountPassword: "Contraseña de la cuenta", deleteBtn: "Borrar", cancel: "Cancelar", sure: "¿Estás seguro?",
    sureWhy: "Ten en cuenta que esta decisión no es reversible. {0} será borrado ahora.", yesDelete: "Sí, borrar",
    deleting: "Borrando el personaje...", charDeleted: "Personaje borrado.",
    deleteFail: "No se pudo borrar el personaje. Inténtalo de nuevo en un momento.", charGone: "Este personaje ya no está en tu cuenta.",
    queueFull: "El servidor está lleno.", queuePos: "Estás en la posición #{0} de la fila.",
    seasonWait: "La temporada aún no comenzó.", opensIn: "Yggdrasil abre en {0}",
    together: "Todos entran juntos al mediodía (hora de Brasilia).", canWait: "Puedes esperar aquí.", enteringNow: "Entrando...",
    worldFrozen: "{0}: congelado", worldClosed: "Este personaje está en el mundo {0}, congelado durante la temporada. Crea un personaje en {1}.",
    worldClosedNew: "Este personaje está en el mundo {0}, congelado durante la temporada. Crea un personaje nuevo.",
  },
  zh: {
    login: "登录", account: "账号：", password: "密码：", character: "角色：", charId: "ID：", remember: "记住我的账号",
    enter: "登录", recover: "找回账号", create: "创建账号", typeHere: "输入文字……", version: "客户端版本",
    web: "浏览器", connecting: "正在连接服务器……", entering: "正在进入世界……", chars: "你的角色",
    play: "开始游戏", level: "等级", world: "世界", soon: "即将登陆浏览器。", loading: "正在加载世界",
    loadingModels: "正在加载角色", ended: "与服务器断开连接。", again: "重新进入", close: "关闭",
    outdated: "此游戏版本已过期。", outdatedHow: "刷新页面即可玩到新版本。",
    reload: "刷新页面", outdatedHard: "如果仍然出现，请等几分钟或按 Ctrl+F5。",
    wrongPass: "密码错误。", accNotFound: "未找到该账号。", invalidLogin: "登录凭据无效。",
    loginShort: "账号名太短。", loginLong: "账号名太长。", passShort: "密码太短。", passLong: "密码太长。",
    invalidPass: "密码无效。", banned: "你的账号已被封禁。\n如需了解详情，请联系社区管理员。",
    tooMany: "登录尝试次数过多。请稍等片刻再试。", serverDown: "未找到服务器。请稍后再试。",
    signFail: "登录失败。", noChars: "此账号没有角色。", accOnline: "同一个账号同一时间只能登录一个角色。",
    serverFull: "服务器已满。\n请稍后再试。", internal: "系统内部错误。",
    email: "邮箱：", repeat: "重复密码：", back: "返回", creating: "正在创建账号……", created: "账号已创建。请用它登录。",
    infoCreate: "请在上方输入创建账号所需的信息。", passMismatch: "两次输入的密码不一致。",
    passWeak: "密码强度太弱。\n密码需要包含大写字母、小写字母、数字和特殊字符各一个。",
    emailEmpty: "邮箱不能为空。", emailBad: "邮箱地址无效。", emailNoPlus: "邮箱中不能包含“+”号。",
    accInUse: "该账号已被使用。", emailInUse: "该邮箱已被使用。", createOff: "目前暂未开放账号创建。",
    tooManyTries: "尝试次数过多。请稍等片刻再试。", createAccFail: "无法创建账号。请再试一次。",
    newChar: "创建角色", charName: "角色名称：", sexMale: "性别：男", sexFemale: "性别：女", worldLabel: "世界：",
    creatingChar: "正在创建角色……", charCreated: "角色创建成功。", charInvalid: "角色名称无效。",
    charShort: "角色名称太短。", charLong: "角色名称太长。", charUsed: "角色名称已被使用。",
    charTooMany: "创建的角色过多", charFail: "角色创建失败。", worldNotFound: "未找到服务器。",
    firstChar: "你的账号还没有角色：创建第一个吧。", charRule: "只能使用字母和空格，3 到 20 个。",
    sessionEnded: "你的会话已结束。请重新登录。",
    loginSub: "在浏览器中游玩，无需下载。", createSub: "填几项即可创建新账号。", noAccount: "还没有账号？",
    phAccount: "输入你的账号", phPassword: "输入你的密码", phNewAccount: "选择账号名",
    phEmail: "you@example.com", phNewPass: "密码", phAgain: "再输一次",
    passRule: "密码至少需要 8 个字符，包含大写字母、小写字母、数字和符号。",
    playingAt: "正在浏览器中游玩：", langLabel: "语言",
    dlTitle: "下载游戏", dlBest: "最佳体验", dlLine: "完整的游戏，始终保持最新。", dlButton: "下载",
    installApp: "安装应用", fullscreenNow: "立即全屏", iosTitle: "安装到你的设备",
    iosStep1: "点击 Safari 工具栏中的“分享”（如果看不到，先点 •••）。",
    iosStep2: "向下滑动并点击“添加到主屏幕”。", iosAfter: "从图标打开时，游戏会像应用一样全屏显示。",
    gotIt: "知道了",
    stageBadge: "{0} · 等级 {1}", whoAreYou: "你是谁", yourPath: "你的道路", startAs: "你以{0}的身份开始",
    trainerTeaches: "之后，职业导师会教你成为：", classCost: "需要 100 金币，且选择后无法更改。",
    sexMaleShort: "男", sexFemaleShort: "女",
    slotsUsed: "已使用 {0}/{1} 个栏位。选择要游玩的角色。", chooseWho: "选择要游玩的角色。", selected: "已选择",
    playWith: "以 {0} 游玩", emptySlot: "空栏位", lineLevel: "等级 {0}", lineWorld: "世界 {0}",
    deleteChar: "删除角色", logout: "登出", stepOf: "第 {0} 步，共 {1} 步", cantUndo: "此操作无法撤销。",
    cantUndoWhy: "{0} 将永久离开你的账号，连同其携带的一切。之后无法找回。",
    accountPassword: "账号密码", deleteBtn: "删除", cancel: "取消", sure: "你确定吗？",
    sureWhy: "请注意，此决定无法撤销。{0} 将立即被删除。", yesDelete: "是，删除",
    deleting: "正在删除角色……", charDeleted: "角色已删除。",
    deleteFail: "无法删除角色。请稍后再试。", charGone: "此角色已不在你的账号中。",
    queueFull: "服务器已满。", queuePos: "你目前排在队列中的第 #{0} 位。",
    seasonWait: "赛季尚未开始。", opensIn: "Yggdrasil 将在 {0} 后开放",
    together: "所有人将在中午（巴西利亚时间）一起进入。", canWait: "你可以在这里等待。", enteringNow: "正在进入……",
    worldFrozen: "{0}：已冻结", worldClosed: "此角色位于 {0} 世界，该世界在赛季期间已冻结。请在 {1} 创建角色。",
    worldClosedNew: "此角色位于 {0} 世界，该世界在赛季期间已冻结。请创建一个新角色。",
  },
};

// the XP bonus icon's tooltip (world/xpbonus.js): the headline when the server's text has no line for the page's
// language nor English, and the line with the window's end ({0}: "DD/MM HH:MM" in the PC's own time)
export const XP_BONUS_WORDS = {
  pt: { headline: "+{0}% XP", until: "até {0}" },
  en: { headline: "+{0}% XP", until: "until {0}" },
  es: { headline: "+{0}% XP", until: "hasta {0}" },
  zh: { headline: "+{0}% 经验", until: "截至 {0}" },
};

// the login service's StatusCode -> the word for it
export const CODES = {
  1: "tooMany", 100: "invalidLogin", 101: "loginShort", 102: "loginLong", 200: "invalidPass", 201: "passShort", 202: "passLong",
  250: "passWeak", 260: "emailBad", 299: "wrongPass", 400: "accNotFound", 401: "accNotFound", 426: "outdated", 500: "accInUse", 502: "emailInUse", 600: "createOff",
};
// a new account's answers: the same words, but a busy service is not "too many sign-ins", and any other refusal is "could
// not create" (never "login failed")
export const ACCOUNT_CODES = { ...CODES, 1: "tooManyTries" };
// a new character's answers (the desktop's own table: 500 is a name in use here, not an account; any other refusal is
// "creation failed")
export const CHAR_CODES = { 1: "tooManyTries", 300: "charInvalid", 301: "charShort", 302: "charLong", 350: "charTooMany",
  400: "accNotFound", 402: "worldNotFound", 500: "charUsed" };
// deleting a character (the service's route): a wrong password, no such character on the account, anything else (too many
// tries, the save not moved aside) "could not delete"
export const DELETE_CODES = { 1: "deleteFail", 299: "wrongPass", 401: "charGone" };
// the game server's refusal Messages before entering (message_names.json) -> the word for it
const REFUSALS = { AccountNotFound: "accNotFound", AccountBanned: "banned", AccountBannedUntil: "banned", PlayerBanned: "banned",
  PlayerBannedUntil: "banned", AccountOnline: "accOnline", ServerFull: "serverFull", CompleteFull: "serverFull" };

// An error from the login or the entering -> {key, text} in the page's language; never a raw code. err.code: a login
// StatusCode; err.http: an HTTP status; err.serverMessage: the Message record the game server refused with (and the
// messages table to read its own text); err.notice: an OG refusal notice. A network failure: the server down.
// For another call than the sign-in: `codes` (its StatusCode table) and `fallback` (the word for any other refusal, an
// unknown StatusCode or none at all).
export function loginError(err, lang = "pt", messages = null, { codes = CODES, fallback = "signFail" } = {}) {
  const W = wordsFor(WORDS, lang);
  const pick = (key) => ({ key, text: W[key] });
  if (!err) return pick(fallback);
  if (err.notice?.reason === "client_outdated") return pick("outdated");
  if (err.sessionEnded || (err.http === 401 && codes !== CODES)) return pick("sessionEnded");   // (the sign-in's token refused)
  if (err.code != null && codes[err.code]) return pick(codes[err.code]);
  if (err.http === 429 || err.message === "busy") return pick(codes[1] || "tooMany");
  if (err.serverMessage) {
    const m = messages?.messages?.[String(err.serverMessage.kind)];
    const key = m && REFUSALS[m.name];
    if (key && lang !== "es" && m[lang]) return { key, text: m[lang].replace(/\{\d+\}/g, "").trim() };
    if (key) return pick(key);
    if (m && (m[lang] || m.en) && lang !== "es") return { key: "server", text: m[lang] || m.en };   // (zh: messages.json's zh, else English)
    return pick("ended");
  }
  // (a create call's answer with a StatusCode its table does not know, or none; the sign-in keeps its own path below)
  if (codes !== CODES && Object.prototype.hasOwnProperty.call(err, "code") && !err.http) return pick(fallback);
  if (err.noChars) return pick("noChars");
  if (err.http >= 500) return pick("internal");
  if (err.name === "TypeError" || /cannot reach|Failed to fetch|NetworkError|timed out|aborted/i.test(err.message || "")) return pick("serverDown");
  if (/connection ended|closed the connection/i.test(err.message || "")) return pick("ended");
  return pick(fallback);
}
