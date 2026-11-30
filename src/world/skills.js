// The professions on the page, no DOM: the list the server sends after the page's hello (SkillList), each profession's
// level and progress (SkillState), the last page, rewards and statistics asked for (SkillPage, SkillRewards, SkillStats),
// the action bar (ActionStart, its label SkillText 2, ActionEnd) and the lines to show (SkillText 1). Nothing comes before
// the hello, and nothing at all while the server's professions switch is off: the panel's button waits for the list.
import "../net/skillrecs.js";
import { TEXT } from "../net/skillrecs.js";

export class Skills {
  constructor(world, now = () => Date.now()) {
    this.world = world; this.now = now;
    this.reset();
    this.listeners = new Set();
    world.on((rec) => { const what = this.read(rec); if (what) for (const fn of this.listeners) fn(what, rec); });
  }
  reset() {
    this.list = null;            // SkillList: {title, soon, skills: [{skill, active, icon, name}]}
    this.levels = new Map();     // skill -> {level, xp, xpLevel, xpNext}
    this.caps = 0;
    this.page = null; this.rewards = null; this.stats = null;
    this.action = null;          // {actionId, skill, durationMs, at, label}: the bar while it runs
    this.labels = new Map();     // action id -> its bar label (SkillText 2 may come before or after its ActionStart)
    this.lastEnd = null;         // the last ActionEnd
    this.unsaid = [];            // lines not shown yet (one at the hello may come before the page's windows exist)
    this.ownTab = "";            // the spell window's own tab's name ("": none), and our spells' descriptions by key: they
    this.ownDesc = new Map();    //   come with the hello, before the page's windows exist (ui/spells.js reads them here)
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  // a record -> what changed ("list", "levels", "page", "rewards", "stats", "action", "line", "spells") or null
  read(rec) {
    switch (rec.type) {
      case "EnterGame": this.reset(); return "list";
      case "SkillList": this.list = { title: rec.title, soon: rec.soon, skills: rec.skills }; return "list";
      case "SkillState":
        for (const s of rec.skills) this.levels.set(s.skill, { level: s.level, xp: s.xp, xpLevel: s.xpLevel, xpNext: s.xpNext, up: !!(s.flags & 1) });
        return "levels";
      case "SkillCaps": this.caps = rec.caps; return null;
      case "SkillPage": this.page = rec; this.rewards = null; return "page";
      case "SkillRewards": this.rewards = rec; return "rewards";
      case "SkillStats": this.stats = rec; return "stats";
      case "ActionStart":
        this.action = { actionId: rec.actionId, kind: rec.kind, skill: rec.skill, durationMs: rec.durationMs, at: this.now(), label: this.labels.get(rec.actionId) || "" };
        return "action";
      case "ActionEnd":
        this.lastEnd = rec;
        if (this.action?.actionId === rec.actionId) this.action = null;
        this.labels.delete(rec.actionId);
        return "action";
      case "SkillText":
        if (rec.what === TEXT.label) {
          this.labels.set(rec.actionId, rec.text);
          if (this.action?.actionId === rec.actionId) this.action.label = rec.text;
          return "action";
        }
        if (rec.what === TEXT.ownTab) { this.ownTab = rec.text || ""; return "spells"; }
        if (rec.what === TEXT.ownDesc) { if (rec.actionId) this.ownDesc.set(rec.actionId, rec.text); return "spells"; }
        if (rec.what !== TEXT.line || !rec.text) return null;
        this.unsaid.push(rec.text);
        return "line";
      default: return null;
    }
  }
  // the lines not shown yet, taken
  takeLines() { const t = this.unsaid; this.unsaid = []; return t; }
  // the bar's fill now, 0..1 (null: no action, or an open-ended one: fishing runs until it is stopped, with no bar)
  progress() {
    const a = this.action;
    if (!a || a.durationMs <= 0) return null;
    return Math.min(1, (this.now() - a.at) / a.durationMs);
  }
  // a level's progress, 0..1 (the last level: full)
  static fill(l) { return !l ? 0 : l.xpNext > l.xpLevel ? Math.max(0, Math.min(1, (l.xp - l.xpLevel) / (l.xpNext - l.xpLevel))) : 1; }
}
