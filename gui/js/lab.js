// The Lab: the real benchmark results, explorable.
import { ALGOS, fmt, humanTime, clamp, api, setRangeFill, toast, esc } from "./core.js";

const TYPES = [["random", "Random"], ["sorted", "Sorted"], ["reverse", "Reversed"]];
const SIZES = [100, 500, 1000, 5000, 10000, 50000, 100000];
const NS = "http://www.w3.org/2000/svg";
const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };

export class Lab {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = { stats: $("labStats"), type: $("labType"), legend: $("chartLegend"), box: $("chartBox"), svg: $("chart"),
      tip: $("chartTip"), growth: $("growth"), predRange: $("predRange"), predOut: $("predOut"), pred: $("pred"),
      probeRange: $("probeRange"), probeOut: $("probeOut"), probeBtn: $("probeBtn"), meter: $("probeMeter"), probeResult: $("probeResult"), eyebrow: $("labEyebrow") };
    this.type = "random"; this.hidden = new Set(); this.data = null;
    const E = this.el;
    E.type.innerHTML = TYPES.map(([id, l]) => `<button type="button" data-id="${id}" aria-pressed="${id === this.type}">${l}</button>`).join("");
    E.type.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) this.setType(b.dataset.id); });
    [E.predRange, E.probeRange].forEach(setRangeFill);
    E.predRange.addEventListener("input", () => { setRangeFill(E.predRange); this.#predict(); });
    E.probeRange.addEventListener("input", () => { setRangeFill(E.probeRange); E.probeOut.textContent = fmt(+E.probeRange.value); this.#meter(+E.probeRange.value, null); });
    E.probeBtn.addEventListener("click", () => this.probe());
    E.svg.addEventListener("mousemove", (ev) => this.#hover(ev));
    E.svg.addEventListener("mouseleave", () => this.#hover(null));
    new ResizeObserver(() => this.data && this.#chart()).observe(E.box);
    const limit = E.meter.querySelector(".limit");
    limit.style.left = `${(1000 / 3000) * 100}%`;
    this.#meter(1200, null);
  }

  async show() {
    if (this.data || this.loading) return;
    this.loading = true;
    try { this.data = await api("/api/results"); this.render(); }
    catch (err) { toast(`Could not read results: ${esc(err.message)}`, "bad"); }
    finally { this.loading = false; }
  }

  setType(id) {
    this.type = id;
    this.el.type.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    if (this.data) { this.#chart(); this.#growth(); this.#predict(); }
  }

  render() {
    const d = this.data, m = d.machine, r = d.runs;
    if (m.CPU) this.el.eyebrow.textContent = `Lab · measured on ${m.CPU.replace(/\(R\)|\(TM\)|13th Gen /g, "").trim()} · ${m.Python || ""}`;
    const stat = (b, s) => `<div class="stat glass"><b>${b}</b><span>${s}</span></div>`;
    this.el.stats.innerHTML = stat(fmt(r.total || 0), "timed runs") + stat(`${fmt(r.verified || 0)}/${fmt(r.ok || 0)}`, "verified by is_sorted()") +
      stat(d.minutes ? `${d.minutes} min` : "—", "of measurement") + stat(fmt(r.crash || 0), "RecursionError crashes");
    this.el.legend.innerHTML = ALGOS.map((a) => `<button type="button" class="lg" data-id="${a.id}" aria-pressed="${!this.hidden.has(a.id)}"><i style="background:${a.color}" class="${a.cls === "nl" ? "dash" : ""}"></i>${a.name}</button>`).join("");
    this.el.legend.querySelectorAll(".lg").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.id;
      this.hidden.has(id) ? this.hidden.delete(id) : this.hidden.add(id);
      b.setAttribute("aria-pressed", String(!this.hidden.has(id)));
      this.#chart();
    }));
    this.#chart(); this.#growth(); this.#predict();
  }

  #rows(type = this.type) { return this.data.tables[type] || []; }
  #cell(row, a) { return row[ALGOS.find((x) => x.id === a).name]; }

  // ------------------------------------------------------------------ chart
  #chart() {
    const svg = this.el.svg, box = this.el.box;
    const W = box.clientWidth, H = Math.max(360, box.clientHeight);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = "";
    const M = { l: 70, r: 24, t: 34, b: 42 };
    const rows = this.#rows();
    let lo = Infinity, hi = -Infinity;
    rows.forEach((row) => ALGOS.forEach((a) => { const v = num(this.#cell(row, a.id)); if (v) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }));
    const y0 = Math.floor(Math.log10(lo)), y1 = Math.ceil(Math.log10(hi));
    const X = (n) => M.l + ((Math.log10(n) - 2) / 3) * (W - M.l - M.r);
    const Y = (ms) => H - M.b - ((Math.log10(ms) - y0) / (y1 - y0)) * (H - M.t - M.b);
    this.geo = { X, Y, M, W, H };
    const add = (tag, attrs, parent = svg) => { const el = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); parent.appendChild(el); return el; };
    const text = (x, y, s, attrs = {}) => { const t = add("text", { x, y, fill: "#8089a0", "font-size": 11.5, "font-family": "Cascadia Code, Consolas, monospace", ...attrs }); t.textContent = s; return t; };
    for (let e = y0; e <= y1; e++) {
      add("line", { x1: M.l, x2: W - M.r, y1: Y(10 ** e), y2: Y(10 ** e), stroke: "rgba(255,255,255,0.06)" });
      const ms = 10 ** e;
      text(M.l - 10, Y(ms) + 4, ms < 1000 ? `${+ms.toPrecision(1)} ms` : `${ms / 1000} s`, { "text-anchor": "end" });
    }
    let lastLabel = -Infinity;
    SIZES.forEach((n) => {
      add("line", { x1: X(n), x2: X(n), y1: M.t, y2: H - M.b, stroke: "rgba(255,255,255,0.04)" });
      const s = n >= 1000 ? `${n / 1000}k` : String(n);
      if (X(n) - lastLabel < s.length * 7 + 12) return;   // too close to the previous label on a narrow chart: keep the grid line, skip the text
      lastLabel = X(n);
      text(X(n), H - M.b + 22, s, { "text-anchor": "middle" });
    });
    text(W - M.r, H - 6, "array size n →", { "text-anchor": "end", fill: "#5f6880" });
    text(M.l, 16, "time per sort (log scale)", { fill: "#5f6880" });
    // the 5-minute limit
    if (Math.log10(300000) <= y1) {
      add("line", { x1: M.l, x2: W - M.r, y1: Y(300000), y2: Y(300000), stroke: "rgba(255,180,84,0.55)", "stroke-dasharray": "5 6" });
      text(W - M.r, Y(300000) - 6, "5-minute limit", { "text-anchor": "end", fill: "#ffb454" });
    }
    ALGOS.forEach((a, ai) => {
      if (this.hidden.has(a.id)) return;
      const pts = [];
      let stop = null;
      rows.forEach((row) => {
        const raw = this.#cell(row, a.id), v = num(raw), n = +row["Array Size"];
        if (v) pts.push([X(n), Y(v)]);
        else if (!stop && raw) stop = { n, raw };
      });
      if (pts.length) {
        const d = pts.map((p, k) => `${k ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
        const path = add("path", { d, fill: "none", stroke: a.color, "stroke-width": 2.25, "stroke-linejoin": "round", "stroke-dasharray": a.cls === "nl" ? "7 5" : "none" });
        const len = path.getTotalLength();
        if (a.cls !== "nl") { path.style.strokeDasharray = `${len}`; path.style.strokeDashoffset = `${len}`; path.style.transition = `stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1) ${ai * 70}ms`; requestAnimationFrame(() => requestAnimationFrame(() => (path.style.strokeDashoffset = "0"))); }
        pts.forEach(([x, y]) => add("circle", { cx: x, cy: y, r: 4.5, fill: a.color, stroke: "#0b0f1d", "stroke-width": 2 }));
      }
      if (stop) {
        const x = X(stop.n), y = M.t - 14 + (ai % 3) * 0;
        const label = stop.raw.startsWith("Crash") ? "crash" : "DNF";
        const g = add("g", {});
        add("text", { x, y: y + (ALGOS.indexOf(a) % 2) * 13, fill: a.color, "font-size": 11, "font-weight": 700, "text-anchor": "middle", "font-family": "Segoe UI Variable Text, sans-serif" }, g).textContent = `${a.name} ${label}`;
      }
    });
    this.hoverLine = add("line", { x1: 0, x2: 0, y1: M.t, y2: H - M.b, stroke: "rgba(255,255,255,0.35)", "stroke-dasharray": "3 4", opacity: 0 });
    this.hoverDots = add("g", {});
  }

  #hover(ev) {
    const tip = this.el.tip;
    if (!ev || !this.geo) { tip.hidden = true; if (this.hoverLine) this.hoverLine.setAttribute("opacity", 0); if (this.hoverDots) this.hoverDots.innerHTML = ""; return; }
    const r = this.el.svg.getBoundingClientRect(), { X, Y, W } = this.geo;
    const x = ((ev.clientX - r.left) / r.width) * W;
    let best = SIZES[0];
    SIZES.forEach((n) => { if (Math.abs(X(n) - x) < Math.abs(X(best) - x)) best = n; });
    const row = this.#rows().find((rw) => +rw["Array Size"] === best);
    if (!row) return;
    this.hoverLine.setAttribute("x1", X(best)); this.hoverLine.setAttribute("x2", X(best)); this.hoverLine.setAttribute("opacity", 1);
    this.hoverDots.innerHTML = "";
    const lines = ALGOS.filter((a) => !this.hidden.has(a.id)).map((a) => {
      const raw = this.#cell(row, a.id), v = num(raw);
      if (v) { const c = document.createElementNS(NS, "circle"); Object.entries({ cx: X(best), cy: Y(v), r: 7, fill: "none", stroke: a.color, "stroke-width": 2 }).forEach(([k, val]) => c.setAttribute(k, val)); this.hoverDots.appendChild(c); }
      return `<div><i style="background:${a.color}"></i>${a.name}<b>${v ? humanTime(v) : esc(raw.startsWith("Crash") ? "RecursionError" : raw)}</b></div>`;
    });
    tip.innerHTML = `<h4>n = ${fmt(best)}</h4>${lines.join("")}`;
    tip.hidden = false;
    const left = (X(best) / W) * r.width;
    tip.style.left = `${clamp(left, 110, r.width - 110)}px`;
    tip.style.top = `${clamp(ev.clientY - r.top, 150, r.height)}px`;
  }

  // ------------------------------------------------------------------ growth matrix
  #growth() {
    const rows = this.#rows(), pairs = [[100, 1000], [500, 5000], [1000, 10000], [5000, 50000], [10000, 100000]];
    const lab = (n) => (n >= 1000 ? `${n / 1000}k` : n);
    let html = `<div class="g-row head"><span></span>${pairs.map(([a, b]) => `<span>${lab(a)}→${lab(b)}</span>`).join("")}</div>`;
    ALGOS.forEach((a) => {
      const f = this.#fit(a, false), cls = !f ? "na" : f.k >= 1.6 ? "sq" : f.k >= 1.05 ? "nl" : "li";
      html += `<div class="g-row" title="${a.full}: fitted time ∝ n^${f ? f.k.toFixed(2) : '?'}"><span class="lbl">${a.name}</span>`;
      pairs.forEach(([n1, n2]) => {
        const r1 = rows.find((r) => +r["Array Size"] === n1), r2 = rows.find((r) => +r["Array Size"] === n2);
        const t1 = num(r1 && this.#cell(r1, a.id)), t2 = num(r2 && this.#cell(r2, a.id));
        if (t1 && t2) {
          const ratio = t2 / t1;
          html += `<div class="g-cell ${cls}" title="${a.full}: ${humanTime(t1)} → ${humanTime(t2)}">×${ratio < 20 ? ratio.toFixed(1) : Math.round(ratio)}</div>`;
        } else {
          const raw = (r2 && this.#cell(r2, a.id)) || "";
          html += `<div class="g-cell na" title="${esc(raw)}">${raw.startsWith("Crash") ? "crash" : raw === "DNF" ? "DNF" : "—"}</div>`;
        }
      });
      html += "</div>";
    });
    this.el.growth.innerHTML = html;
  }

  // ------------------------------------------------------------------ predictor
  #fit(a, allowRaised = true) {
    let rows = this.#rows(), note = "";
    let pts = rows.map((r) => [+r["Array Size"], num(this.#cell(r, a.id))]).filter(([n, v]) => n >= 1000 && v);
    if (pts.length < 2 && allowRaised && a.id === "quick" && this.type !== "random") {
      const q = this.data.quick_raised[this.type] || [];
      pts = q.map((r) => [+r["Array Size"], num(r.Quick)]).filter(([n, v]) => n >= 1000 && v);
      note = "limit raised";
    }
    if (pts.length < 2) return null;
    const xs = pts.map(([n]) => Math.log10(n)), ys = pts.map(([, v]) => Math.log10(v));
    const mx = xs.reduce((s, x) => s + x, 0) / xs.length, my = ys.reduce((s, y) => s + y, 0) / ys.length;
    const k = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    return { k, c: my - k * mx, note };
  }
  #predict() {
    if (!this.data) return;
    const x = +this.el.predRange.value, n = 10 ** x;
    this.el.predOut.textContent = `n = ${n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} million` : fmt(n)}`;
    const LO = -2, HI = 12, frac = (ms) => clamp((Math.log10(ms) - LO) / (HI - LO), 0, 1) * 100;
    const lim = frac(300000);
    this.el.pred.innerHTML = ALGOS.map((a) => {
      const f = this.#fit(a);
      if (!f) return `<div class="pred-row"><span class="nm">${a.name}</span><span class="tr"></span><span class="val">no data</span></div>`;
      const ms = 10 ** (f.c + f.k * x);
      return `<div class="pred-row" title="fit: time ∝ n^${f.k.toFixed(2)}${f.note ? ` (${f.note})` : ""}"><span class="nm">${a.name}<br><small style="color:var(--ink-3);font-weight:500;font-family:var(--font-mono)">n^${f.k.toFixed(2)}${f.note ? " *" : ""}</small></span>
        <span class="tr"><i style="width:${frac(ms)}%;background:${a.color}"></i><span class="lim" style="left:${lim}%"></span></span>
        <span class="val ${ms > 300000 ? "over" : ""}">${humanTime(ms)}</span></div>`;
    }).join("") + `<div class="pred-legend"><span><i></i>our 5-minute DNF limit</span>${this.type !== "random" ? "<span>* Quick Sort: recursion limit raised</span>" : ""}</div>`;
  }

  // ------------------------------------------------------------------ recursion probe
  #meter(n, status) {
    const m = this.el.meter;
    m.querySelector(".fill").style.width = `${clamp(n / 3000, 0, 1) * 100}%`;
    m.classList.toggle("crash", status === "RecursionError" || (status === null && n >= 1000));
  }
  async probe() {
    const n = +this.el.probeRange.value, btn = this.el.probeBtn, out = this.el.probeResult;
    btn.disabled = true; btn.textContent = "Running…";
    out.innerHTML = `Running <code>quick_sort(list(range(${fmt(n)})))</code> in a fresh Python process…`;
    try {
      const r = await api(`/api/probe?n=${n}`);
      this.#meter(n, r.status);
      if (r.status === "ok") {
        out.innerHTML = `<b class="ok">Sorted ${fmt(n)} elements in ${humanTime(r.ms)}.</b> It needed about ${fmt(n)} nested calls, which is still under Python's limit of ${fmt(r.limit)}.`;
        toast(`quick_sort survived n = ${fmt(n)}`, "good");
      } else if (r.status === "RecursionError") {
        out.innerHTML = `<b class="bad">RecursionError: ${esc(r.message)}.</b> On sorted input every pivot is the largest value, so <code>quick_sort</code> needs about ${fmt(n)} nested calls, but Python stops at ${fmt(r.limit)}. This is the crash in our benchmark for n ≥ 1,000.`;
        toast(`RecursionError at n = ${fmt(n)}, reproduced live`, "bad");
      } else {
        out.textContent = r.message || "Something went wrong.";
      }
    } catch (err) {
      out.textContent = `Probe failed: ${err.message}`;
    } finally {
      btn.disabled = false; btn.textContent = "Run it";
    }
  }
}
