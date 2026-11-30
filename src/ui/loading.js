// The loading screen while the world comes in, as the real client shows its own: black, one white line in the game's
// font with the percentage ("Carregando o mundo: 44%"), a white bar under it. It covers the world from the moment the
// character is in until the ground around it is drawn, then fades away. Only the look: the page feeds it the view's
// numbers (view.stats()) each frame.
const NEAR = 25;   // the chunks around the character the first view waits for (2 chunks each way)

export class Loading {
  constructor(host, words) {
    this.W = words;
    this.text = document.createElement("p");
    this.text.className = "og-loading-text og-outline";
    this.fill = document.createElement("div");
    this.fill.className = "og-loading-fill";
    const bar = document.createElement("div");
    bar.className = "og-loading-bar";
    bar.append(this.fill);
    this.el = document.createElement("div");
    this.el.className = "og-loading";
    this.el.setAttribute("role", "progressbar");
    this.el.append(this.text, bar);
    host.append(this.el);
    this.done = false;
    this.shownAt = performance.now();
    this.set(0, words.loading);
  }

  set(f, what) {
    const pct = Math.max(0, Math.min(100, Math.round(f * 100)));
    this.text.textContent = `${what}: ${pct}%`;
    this.fill.style.width = `${pct}%`;
    this.el.setAttribute("aria-valuenow", String(pct));
  }

  // each frame: {chunks, look: {mode, loaded, pending}, entities, actors} -> the bar; it goes when the first view is in.
  // near: the chunks the first view needs (NEAR; fewer where the map has fewer around us, or with a phone's radius 1)
  update(st, near = NEAR) {
    if (this.done || !st) return;
    near = Math.max(1, Math.min(NEAR, near));
    const ground = Math.min(1, st.chunks / near);
    const full = st.look && st.look.mode === "full" ? Math.min(1, (st.look.loaded || 0) / near) : 1;
    const models = st.entities ? Math.min(1, (st.actors || 0) / st.entities) : 1;
    const f = 0.55 * ground + 0.3 * full + 0.15 * models;
    this.set(f, ground < 1 || full < 1 ? this.W.loading : this.W.loadingModels);
    const ready = st.chunks >= Math.min(9, near) && st.look && st.look.pending === 0 && (st.look.mode !== "full" || st.look.loaded > 0);
    if (ready && performance.now() - this.shownAt > 400) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.set(1, this.W.loading);
    this.el.classList.add("og-gone");
    setTimeout(() => this.el.remove(), 450);
  }
}
