// The Arena: six algorithms, one dataset, one operation per tick each.
import { ALGOS, bigO, SHAPES, makeArray, seeded, ramp, fmt, clamp, api, fitCanvas, pill, setRangeFill, toast, esc } from "./core.js";
import { Player } from "./player.js";

const SPEEDS = [["30/s", 30], ["120/s", 120], ["600/s", 600], ["3k/s", 3000]];

export class Arena {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = { canvas: $("arenaCanvas"), shape: $("arenaShape"), size: $("arenaSize"), sizeOut: $("arenaSizeOut"),
      speed: $("arenaSpeed"), shuffle: $("arenaShuffle"), go: $("arenaGo"), board: $("board"), work: $("work"), note: $("arenaNote") };
    this.shape = "random"; this.n = 64; this.speedIdx = 1; this.values = makeArray("random", 64);
    this.players = null; this.g = -1; this.running = false; this.acc = 0; this.visible = false; this.order = []; this.token = 0;
    this.#build();
    requestAnimationFrame(this.frame);
  }

  #build() {
    const E = this.el;
    E.shape.innerHTML = SHAPES.map((s) => `<button type="button" data-id="${s.id}" aria-pressed="${s.id === this.shape}">${s.label}</button>`).join("");
    E.shape.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) this.setShape(b.dataset.id); });
    E.speed.innerHTML = SPEEDS.map(([l], k) => `<button type="button" data-k="${k}" aria-pressed="${k === this.speedIdx}">${l}</button>`).join("");
    E.speed.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) this.setSpeed(+b.dataset.k); });
    setRangeFill(E.size);
    E.size.addEventListener("input", () => { E.sizeOut.textContent = E.size.value; setRangeFill(E.size); });
    E.size.addEventListener("change", () => { this.n = +E.size.value; this.shuffle(); });
    E.shuffle.addEventListener("click", () => this.shuffle());
    E.go.addEventListener("click", () => this.toggle());
  }

  setShape(id) {
    this.shape = id;
    this.el.shape.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    this.shuffle();
  }
  setSpeed(k) {
    this.speedIdx = k;
    this.el.speed.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.k === k)));
  }
  shuffle() { this.values = makeArray(this.shape, this.n); this.load(); }
  show() { this.visible = true; if (!this.players && !this.pending) this.load(); }

  // deep links:  #/arena?shape=random&n=64&seed=3&at=900
  async applyParams(q) {
    if (!q || ![...q.keys()].length) return;
    this.pending = true;
    const shape = q.get("shape");
    if (SHAPES.some((s) => s.id === shape)) { this.shape = shape; this.el.shape.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === shape))); }
    if (+q.get("n")) { this.n = clamp(+q.get("n"), 8, 150); this.el.size.value = this.n; this.el.sizeOut.textContent = this.n; setRangeFill(this.el.size); }
    if (q.get("speed")) this.setSpeed(clamp(+q.get("speed"), 0, SPEEDS.length - 1));
    this.values = makeArray(this.shape, this.n, q.get("seed") ? seeded(+q.get("seed")) : Math.random);
    await this.load();
    this.pending = false;
    const at = q.get("at");
    if (at) {
      this.g = at === "end" ? this.longest : clamp(+at, -1, this.longest);
      const fin = [];
      for (const a of ALGOS) { const p = this.players[a.id]; p.seek(Math.min(this.g, p.E - 1)); if (p.done) fin.push([p.E, a.id]); }
      this.order = fin.sort((x, y) => x[0] - y[0]).map((x) => x[1]);
      this.#side(true);
      this.pause();
    }
    if (q.get("run") === "1") this.start();
  }

  async load() {
    const token = ++this.token;
    this.pause();
    this.el.go.disabled = true;
    try {
      const data = await api(`/api/race?values=${this.values.join(",")}`);
      if (token !== this.token) return;
      this.players = Object.fromEntries(ALGOS.map((a) => [a.id, new Player(data[a.id])]));
      this.longest = Math.max(...Object.values(this.players).map((p) => p.E - 1));
      this.g = -1; this.order = [];
      this.#side(true);
    } catch (err) {
      toast(`Race failed: ${esc(err.message)}`, "bad");
    } finally {
      if (token === this.token) this.el.go.disabled = false;
    }
  }

  toggle() { this.running ? this.pause() : this.start(); }
  start() {
    if (!this.players) return;
    if (this.g >= this.longest) this.reset();
    this.running = true; this.acc = 0;
    this.el.go.textContent = "Pause";
  }
  pause() { this.running = false; this.el.go.textContent = this.g >= 0 && this.g < this.longest ? "Resume" : "Start race"; }
  reset() {
    this.g = -1; this.order = [];
    Object.values(this.players).forEach((p) => p.seek(-1));
    this.#side(true);
  }
  key(ev) {
    if (ev.key === " ") { this.toggle(); return true; }
    if (ev.key === "s" || ev.key === "S") { this.shuffle(); return true; }
    if (ev.key === "r" || ev.key === "R") { this.pause(); this.reset(); return true; }
    return false;
  }

  frame = (now) => {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - (this.last ?? now)) / 1000);
    this.last = now;
    if (!this.visible || !this.players) return;
    if (this.running) {
      this.acc += SPEEDS[this.speedIdx][1] * dt;
      const steps = Math.floor(this.acc);
      if (steps > 0) {
        this.acc -= steps;
        this.g = Math.min(this.longest, this.g + steps);
        for (const a of ALGOS) {
          const p = this.players[a.id];
          p.seek(Math.min(this.g, p.E - 1));
          if (p.done && !this.order.includes(a.id)) this.order.push(a.id);
        }
        if (this.g >= this.longest) {
          this.pause();
          const w = this.players[this.order[0]];
          toast(`${esc(ALGOS.find((a) => a.id === this.order[0]).full)} wins in ${fmt(w.E)} operations`, "good");
        }
      }
    }
    this.#draw(now);
    if (now - (this.sideAt || 0) > 120) { this.sideAt = now; this.#side(false); }
  };

  #draw(now) {
    const { ctx, W, H } = fitCanvas(this.el.canvas);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0c1020"); bg.addColorStop(1, "#06080f");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // Narrow screens (phones) put each row's name and count on a line above its strip, so the strip gets the full width.
    const compact = W < 640;
    const pad = compact ? 12 : 18, labelW = compact ? 0 : Math.min(190, W * 0.22), trackH = (H - pad * 2) / ALGOS.length;
    const x0 = pad + labelW, x1 = compact ? W - pad : W - pad - 92, cw = (x1 - x0) / this.n;
    ALGOS.forEach((a, row) => {
      const p = this.players[a.id], y = pad + row * trackH;
      const stripY = compact ? y + 24 : y + 10, stripH = compact ? trackH - 38 : trackH - 30;
      const rank = this.order.indexOf(a.id);
      // label
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      const nameY = compact ? y + 10 : stripY + stripH / 2 - 9, nameX = compact ? pad + 13 : pad + 18;
      ctx.fillStyle = a.color; ctx.beginPath(); ctx.arc(pad + (compact ? 3 : 6), nameY, compact ? 3.5 : 4, 0, Math.PI * 2); ctx.fill();
      ctx.font = `650 ${compact ? 13 : 15}px 'Segoe UI Variable Display', 'Segoe UI', sans-serif`; ctx.fillStyle = "#eef1f8";
      ctx.fillText(a.full, nameX, nameY);
      const nameW = ctx.measureText(a.full).width;
      ctx.font = `600 ${compact ? 10.5 : 11}px 'Cascadia Code', Consolas, monospace`; ctx.fillStyle = a.cls === "sq" ? "#ff8aa0" : "#5ee7b6";
      if (compact) ctx.fillText(bigO(a), nameX + nameW + 8, nameY + 0.5);
      else ctx.fillText(bigO(a), pad + 18, stripY + stripH / 2 + 11);
      // strip: colour is value
      ctx.save();
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, stripY, x1 - x0, stripH, 10) : ctx.rect(x0, stripY, x1 - x0, stripH); ctx.clip();
      const span = p.vmax - p.vmin;
      for (let k = 0; k < p.n; k++) {
        const v = p.value(p.main[k]);
        ctx.fillStyle = ramp((v - p.vmin) / span);
        ctx.fillRect(x0 + k * cw, stripY, cw + 0.6, stripH);
      }
      // value as height inside the strip, very subtle
      ctx.fillStyle = "rgba(5,7,13,0.35)";
      for (let k = 0; k < p.n; k++) {
        const v = p.value(p.main[k]), h = (1 - (v - p.vmin) / span) * stripH * 0.55;
        ctx.fillRect(x0 + k * cw, stripY, cw + 0.6, h);
      }
      ctx.restore();
      const e = p.current;
      if (e && !p.done) {
        const mark = (k, col) => { if (k < 0 || k >= p.n) return; ctx.fillStyle = col; ctx.fillRect(x0 + k * cw, stripY - 6, Math.max(2, cw), 4); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + k * cw + 0.5, stripY + 0.5, Math.max(1, cw - 1), stripH - 1); };
        if (e[0] === "c") { if (e[4][0] === 0) mark(e[4][1], "#ff5d73"); if (e[5][0] === 0) mark(e[5][1], "#ff5d73"); }
        if (e[0] === "s") { mark(e[4], "#ffb454"); mark(e[5], "#ffb454"); }
        if (e[0] === "w") mark(e[4], "#36d6ff");
      }
      if (p.done) {
        ctx.strokeStyle = "rgba(52,211,153,0.8)"; ctx.lineWidth = 2; ctx.shadowColor = "#34d399"; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0 - 1, stripY - 1, x1 - x0 + 2, stripH + 2, 11) : ctx.rect(x0, stripY, x1 - x0, stripH); ctx.stroke();
        ctx.shadowBlur = 0;
      }
      // progress line
      const frac = (p.cursor + 1) / p.E, lineY = stripY + stripH + (compact ? 6 : 8);
      ctx.fillStyle = "rgba(255,255,255,0.07)"; ctx.fillRect(x0, lineY, x1 - x0, 3);
      ctx.fillStyle = p.done ? "#34d399" : a.color; ctx.fillRect(x0, lineY, (x1 - x0) * frac, 3);
      // operation count: a right-hand column, or the end of the name line when compact
      ctx.textAlign = "right";
      if (compact) {
        ctx.font = "600 12px 'Cascadia Code', Consolas, monospace"; ctx.fillStyle = "#eef1f8";
        ctx.fillText(`${fmt(p.cursor + 1)} ops`, W - pad, nameY);
      } else {
        ctx.font = "600 13px 'Cascadia Code', Consolas, monospace"; ctx.fillStyle = "#eef1f8";
        ctx.fillText(fmt(p.cursor + 1), W - pad, stripY + stripH / 2 - 8);
        ctx.font = "500 11px 'Segoe UI Variable Text', sans-serif"; ctx.fillStyle = "#8089a0";
        ctx.fillText("operations", W - pad, stripY + stripH / 2 + 10);
      }
      if (rank >= 0) pill(ctx, x1 - 34, stripY + 14, `#${rank + 1} ✓`, { bg: "rgba(52,211,153,.9)", fg: "#052b1d", border: "rgba(255,255,255,.4)", font: "700 11px 'Segoe UI Variable Text', sans-serif" });
    });
  }

  #side(force) {
    if (!this.players) return;
    const rows = ALGOS.map((a) => ({ a, p: this.players[a.id], rank: this.order.indexOf(a.id) }));
    rows.sort((x, y) => (x.rank < 0) - (y.rank < 0) || (x.rank >= 0 ? x.rank - y.rank : (y.p.cursor + 1) / y.p.E - (x.p.cursor + 1) / x.p.E));
    this.el.board.innerHTML = rows.map(({ a, p, rank }) => `
      <li class="${rank >= 0 ? "done" : ""}"><span class="rk">${rank >= 0 ? rank + 1 : "·"}</span>
      <span class="nm"><i style="background:${a.color}"></i>${a.full}</span>
      <span class="ops">${rank >= 0 ? `${fmt(p.E)} ops` : `${Math.round(((p.cursor + 1) / p.E) * 100)}%`}</span></li>`).join("");
    const c = (p) => p.counts();
    const maxCmp = Math.max(1, ...rows.map((r) => r.p.cmp[r.p.E - 1]));
    const maxMov = Math.max(1, ...rows.map((r) => r.p.swp[r.p.E - 1] + r.p.wrt[r.p.E - 1]));
    const scale = Math.max(maxCmp, maxMov);
    this.el.work.innerHTML = ALGOS.map((a) => {
      const p = this.players[a.id], k = c(p);
      return `<div class="work-row"><span>${a.name}</span><div class="work-bars">
        <i style="width:${(k.cmp / scale) * 100}%;background:${a.color}" title="${fmt(k.cmp)} comparisons"></i>
        <i class="light" style="width:${((k.swp + k.wrt) / scale) * 100}%;background:${a.color}" title="${fmt(k.swp + k.wrt)} moves"></i></div></div>`;
    }).join("");
    if (force) this.el.note.textContent = `n = ${this.n} · ${SHAPES.find((s) => s.id === this.shape).label.toLowerCase()} data. Comparisons (solid) and moves (light).`;
  }
}
