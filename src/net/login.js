// The login service (HTTPS, JSON both ways, a bearer token after Signin), as the game client calls it. The token and
// the password stay in memory only. A browser can reach the service only if it answers this page's origin (CORS), or
// through a same-origin proxy (the local dev server does that).
export class LoginApi {
  constructor(base) {
    this.base = base.endsWith("/") ? base : base + "/";
    this.token = null;
  }
  async call(method, path, body, { timeoutMs = 0 } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const signal = timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined;
    const r = await fetch(this.base + path, { method, headers, body: body == null ? undefined : JSON.stringify(body), signal });
    if (r.status === 429) throw new Error("busy");
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }
  async signin(login, password) {
    const r = await this.call("POST", "api/Account/Signin", { Login: login, Password: password });
    if (r && r.StatusCode === 0) this.token = r.AccessToken;
    return r;
  }
  // a new account: the answer's StatusCode (0: made; else the service's word for why not, ui/words.js)
  async signup(login, password, email) {
    const r = await this.call("POST", "api/Account/Signup", { Login: login, Password: password, Email: email });
    return r ? r.StatusCode : null;
  }
  // a new character's name, asked before creating it: the answer's StatusCode (0: free)
  async checkName(name) {
    const r = await this.call("GET", `api/Character/CheckNameAvailability?name=${encodeURIComponent(name)}`);
    return r ? r.StatusCode : null;
  }
  // a new character of the signed-in account (the token): the answer (StatusCode 0 and the character, or the refusal)
  createCharacter({ name, gender, world }) {
    const body = { HardcoreMode: false, Gender: gender ? 1 : 0, Name: name };
    if (world) body.World = world;
    return this.call("POST", "api/Character/Create", body);
  }
  // the start-up gate (net/ticket.js): the answer's StatusCode, 0 or 426
  async startGate(ticketHex, timeoutMs = 5000) {
    const r = await this.call("POST", "api/Steam/AuthenticateUserTicket", { Ticket: ticketHex }, { timeoutMs });
    return r ? r.StatusCode : null;
  }
  // a character of the signed-in account deleted, as the desktop asks it: the account's password and the character's
  // name in the address (the service reads them there and keeps the password out of its logs): the answer's StatusCode
  // (0: deleted; 299: wrong password; 401: no such character on this account; 1: too many tries or not deleted)
  async deleteCharacter(name, password) {
    const q = new URLSearchParams({ password, name });
    const r = await this.call("POST", `api/Character/Delete?${q}`);
    return r ? r.StatusCode : null;
  }
  characters() { return this.call("GET", "api/Character/GetAll"); }
  worlds() { return this.call("GET", "api/Character/GetWorlds"); }
}
