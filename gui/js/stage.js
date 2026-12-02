// The Stage: one algorithm, drawn live from a trace of the real Python code.
import {
  ALGOS, ALGO, bigO, STATE_COLORS, SHAPES, makeArray, seeded, shapePreview, ramp, rampRGB, fmt, esc, clamp,
  easeInOut, reducedMotion, api, fitCanvas, roundTop, pill, setRangeFill, toast, sound,
} from "./core.js";
import { Player, localsOf } from "./player.js";

export const SPEEDS = [["Slow", 2.5], ["Normal", 9], ["Fast", 60], ["Turbo", 400], ["Max", 3000]];
const LIMIT = 1000;                                   // Python's default recursion limit
const ORDER = ["i", "j", "k", "p", "q", "r", "key", "pivot", "min_index", "left", "right", "largest", "heap_size", "end", "swapped", "n"];
const sourceCache = new Map();

function rangeFor(func, L, n) {
  const ok = (x) => Number.isInteger(x);
  switch (func) {
    case "insertion_sort": return ok(L.i) ? [0, L.i] : null;
    case "bubble_sort": return ok(L.i) ? [0, n - 1 - L.i] : null;
    case "selection_sort": return ok(L.i) ? [L.i, n - 1] : null;
    case "merge": case "merge_sort": case "partition": case "quick_sort": return ok(L.p) && ok(L.r) ? [L.p, L.r] : null;
    case "max_heapify": return ok(L.heap_size) ? [0, L.heap_size - 1] : null;
    case "heap_sort": return ok(L.end) ? [0, L.end] : null;
    default: return null;
  }
}
function pointersFor(func, L, n) {
  const P = [], add = (k, name, color = "#c9c2ff") => { if (Number.isInteger(k) && k >= 0 && k < n) P.push({ k, name, color }); };
  switch (func) {
    case "insertion_sort": add(L.i, "i"); add(L.j, "j", "#7fe3ff"); break;
    case "bubble_sort": add(L.j, "j", "#7fe3ff"); add(L.j + 1, "j+1", "#7fe3ff"); break;
    case "selection_sort": add(L.i, "i"); add(L.j, "j", "#7fe3ff"); add(L.min_index, "min", "#ffd166"); break;
    case "merge": add(L.k, "k", "#7fe3ff"); break;
    case "partition": add(L.i, "i"); add(L.j, "j", "#7fe3ff"); add(L.r, "pivot", "#ffd166"); break;
    case "quick_sort": add(L.q, "q", "#ffd166"); break;
    case "max_heapify": add(L.i, "i"); add(L.left, "left", "#7fe3ff"); add(L.right, "right", "#7fe3ff"); add(L.largest, "largest", "#ffd166"); break;
    case "heap_sort": add(L.end, "end", "#ffd166"); break;
  }
  return P;
}
function highlight(text) {
  let s = esc(text), comment = "";
  const ci = s.indexOf("#");
  if (ci >= 0) { comment = s.slice(ci); s = s.slice(0, ci); }
  s = s.replace(/\b(def|for|in|range|if|else|elif|while|return|and|or|not|None|True|False|len)\b/g, '<span class="kw">$1</span>');
  s = s.replace(/(<span class="kw">def<\/span>\s+)(\w+)/, '$1<span class="fn">$2</span>');
  s = s.replace(/(^|[^\w#])(\d+)\b/g, '$1<span class="nu">$2</span>');
  return s + (comment ? `<span class="cm">${comment}</span>` : "");
}

export class Stage {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      canvas: $("stageCanvas"), loading: $("stageLoading"), done: $("doneBanner"), algoList: $("algoList"),
      shapeGrid: $("shapeGrid"), size: $("sizeRange"), sizeOut: $("sizeOut"), customForm: $("customForm"),
      customInput: $("customInput"), customError: $("customError"), colorSeg: $("colorSeg"), viewSeg: $("viewSeg"),
      legend: $("legendMini"), title: $("algoTitle"), eyebrow: $("algoEyebrow"), chips: $("complexChips"),
      narration: $("narration"), narrMeta: $("narrMeta"), play: $("btnPlay"), timeline: $("timeline"),
      opLabel: $("opLabel"), speedSeg: $("speedSeg"), speedOut: $("speedOut"), code: $("codeView"),
      fnName: $("fnName"), locals: $("localsView"), metrics: $("metricsView"), depth: $("depthView"),
    };
    this.algo = "quick"; this.shape = "random"; this.n = 32; this.values = makeArray("random", 32);
    this.colorMode = "spectrum"; this.viewMode = "bars"; this.speedIdx = 1;
    this.playing = false; this.acc = 0; this.anims = new Map(); this.sweep = null;
    this.player = null; this.rendered = -2; this.visible = true; this.token = 0; this.prevLocals = {};
    this.#build();
    this.load();
    new ResizeObserver(() => { this.rendered = -2; }).observe(this.el.canvas);
    requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------------ controls
  #build() {
    const E = this.el;
    E.algoList.innerHTML = ALGOS.map((a, k) => `
      <button class="algo" role="radio" data-id="${a.id}" aria-checked="${a.id === this.algo}">
        <span class="num">${k + 1}</span><span class="nm">${a.full}<small>${a.family}</small></span>
        <span class="big-o ${a.cls}">${bigO(a)}</span></button>`).join("");
    E.algoList.addEventListener("click", (ev) => { const b = ev.target.closest(".algo"); if (b) this.setAlgo(b.dataset.id); });
    E.shapeGrid.innerHTML = SHAPES.map((s) => `
      <button class="shape" role="radio" data-id="${s.id}" aria-checked="${s.id === this.shape}">${shapePreview(s.id)}<span>${s.label}</span></button>`).join("");
    E.shapeGrid.addEventListener("click", (ev) => { const b = ev.target.closest(".shape"); if (b) this.setShape(b.dataset.id); });
    setRangeFill(E.size);
    E.size.addEventListener("input", () => { E.sizeOut.textContent = E.size.value; setRangeFill(E.size); });
    E.size.addEventListener("change", () => this.setN(+E.size.value));
    E.customForm.addEventListener("submit", (ev) => { ev.preventDefault(); this.loadCustom(E.customInput.value); });
    E.colorSeg.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) this.setColor(b.dataset.v); });
    E.viewSeg.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b && !b.disabled) this.setView(b.dataset.v); });
    E.speedSeg.innerHTML = SPEEDS.map(([name], k) => `<button type="button" data-k="${k}" aria-pressed="${k === this.speedIdx}">${name}</button>`).join("");
    E.speedSeg.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b) this.setSpeed(+b.dataset.k); });
    E.play.addEventListener("click", () => this.toggle());
    document.getElementById("btnStep").addEventListener("click", () => this.step(1));
    document.getElementById("btnBack").addEventListener("click", () => this.step(-1));
    document.getElementById("btnReset").addEventListener("click", () => this.seek(-1));
    document.getElementById("btnEnd").addEventListener("click", () => this.seek(Infinity));
    const tl = E.timeline;
    let drag = false;
    const seekAt = (ev) => {
      const r = tl.getBoundingClientRect();
      const f = clamp((ev.clientX - r.left) / r.width, 0, 1);
      this.seek(Math.round(f * this.player.E) - 1);
    };
    tl.addEventListener("pointerdown", (ev) => { if (!this.player) return; drag = true; tl.setPointerCapture(ev.pointerId); this.pause(); seekAt(ev); });
    tl.addEventListener("pointermove", (ev) => { if (drag) seekAt(ev); });
    tl.addEventListener("pointerup", () => { drag = false; });
    this.#legend();
    this.setSpeed(this.speedIdx);
  }

  #legend() {
    const S = STATE_COLORS;
    const chip = (c, t, ring) => `<span><i style="${ring ? `box-shadow:0 0 0 2px ${c} inset` : `background:${c}`}"></i>${t}</span>`;
    this.el.legend.innerHTML = this.colorMode === "spectrum"
      ? `<span style="grid-column:1/-1"><i style="width:100%;height:6px;background:var(--spectrum)"></i></span>
         <span style="grid-column:1/-1;justify-content:space-between;margin-top:-4px;font-size:11px;color:var(--ink-3)"><b style="font-weight:500">low value</b><b style="font-weight:500">high value</b></span>
         ${chip(S.compare, "comparing", true)}${chip(S.swap, "swapping", true)}${chip(S.write, "writing", true)}${chip(S.settled, "final place")}`
      : `${chip(S.base, "unsorted")}${chip(S.compare, "comparing")}${chip(S.swap, "swapping")}${chip(S.write, "writing")}${chip(S.mark, "pivot · min")}${chip(S.settled, "final place")}`;
  }

  setAlgo(id) {
    if (!ALGO[id]) return;
    this.algo = id;
    this.el.algoList.querySelectorAll(".algo").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.id === id)));
    this.#treeButton();
    if (id !== "heap" && this.viewMode === "tree") this.setView("bars");
    this.load();
  }
  // The tree view only makes sense for Heap Sort; the tooltip says why the button is greyed out.
  #treeButton() {
    const tree = this.el.viewSeg.querySelector('[data-v="tree"]');
    tree.disabled = this.algo !== "heap";
    tree.title = tree.disabled ? "Available for Heap Sort" : "Show the array as the binary heap it represents";
  }
  setShape(id) {
    this.shape = id;
    this.el.shapeGrid.querySelectorAll(".shape").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.id === id)));
    this.values = makeArray(id, this.n);
    this.load();
  }
  setN(n) {
    this.n = clamp(Math.round(n), 4, 200);
    this.el.size.value = this.n; this.el.sizeOut.textContent = this.n; setRangeFill(this.el.size);
    this.values = makeArray(this.shape === "custom" ? "random" : this.shape, this.n);
    if (this.shape === "custom") this.setShape("random"); else this.load();
  }
  shuffle() { this.values = makeArray(this.shape === "custom" ? "random" : this.shape, this.n); this.load(); }

  // deep links:  #/stage?algo=heap&shape=random&n=31&seed=7&step=120&view=tree&color=states
  async applyParams(q) {
    if (!q || ![...q.keys()].length) return;
    if (q.get("color")) this.setColor(q.get("color") === "states" ? "states" : "spectrum");
    if (q.get("speed")) this.setSpeed(+q.get("speed"));
    const algo = q.get("algo");
    if (ALGO[algo]) { this.algo = algo; this.el.algoList.querySelectorAll(".algo").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.id === algo))); this.#treeButton(); }
    const shape = q.get("shape");
    if (SHAPES.some((s) => s.id === shape)) { this.shape = shape; this.el.shapeGrid.querySelectorAll(".shape").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.id === shape))); }
    if (+q.get("n")) { this.n = clamp(+q.get("n"), 4, 200); this.el.size.value = this.n; this.el.sizeOut.textContent = this.n; setRangeFill(this.el.size); }
    this.values = makeArray(this.shape, this.n, q.get("seed") ? seeded(+q.get("seed")) : Math.random);
    await this.load();
    if (q.get("view") === "tree") this.setView("tree");
    if (q.get("step")) this.seek(q.get("step") === "end" ? Infinity : +q.get("step") - 1);
    this.render();
    if (q.get("play") === "1") this.play();
  }
  loadCustom(text) {
    const parts = text.replace(/[,;]+/g, " ").trim().split(/\s+/).filter(Boolean);
    const vals = parts.map(Number);
    if (!parts.length || vals.some((v) => !Number.isInteger(v))) { this.el.customError.textContent = "Whole numbers only, separated by spaces or commas."; return; }
    if (vals.length > 200) { this.el.customError.textContent = "At most 200 numbers."; return; }
    this.el.customError.textContent = "";
    this.values = vals; this.n = vals.length; this.shape = "custom";
    this.el.shapeGrid.querySelectorAll(".shape").forEach((b) => b.setAttribute("aria-checked", "false"));
    this.el.size.value = clamp(this.n, 4, 200); this.el.sizeOut.textContent = this.n; setRangeFill(this.el.size);
    this.load();
    toast(`Loaded your ${vals.length} numbers`);
  }
  setColor(v) {
    this.colorMode = v;
    this.el.colorSeg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
    this.#legend();
  }
  setView(v) {
    if (v === "tree" && this.algo !== "heap") return;
    this.viewMode = v; this.anims.clear();
    this.el.viewSeg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  }
  setSpeed(k) {
    this.speedIdx = clamp(k, 0, SPEEDS.length - 1);
    this.el.speedSeg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.k === this.speedIdx)));
    const s = SPEEDS[this.speedIdx][1];
    this.el.speedOut.textContent = `${s < 10 ? s : fmt(s)} operations / second`;
  }

  // ------------------------------------------------------------------ loading
  async load() {
    const token = ++this.token;
    this.pause();
    this.el.loading.classList.add("on");
    this.el.done.hidden = true;
    try {
      const qs = `algo=${this.algo}&values=${this.values.join(",")}`;
      const [trace, src] = await Promise.all([
        api(`/api/trace?${qs}`),
        sourceCache.get(this.algo) || api(`/api/source?algo=${this.algo}`).then((s) => (sourceCache.set(this.algo, s), s)),
      ]);
      if (token !== this.token) return;
      this.player = new Player(trace);
      this.anims.clear(); this.sweep = null; this.prevLocals = {};
      this.#head();
      this.#code(src);
      this.rendered = -2;
    } catch (err) {
      toast(`Could not trace: ${esc(err.message)}`, "bad");
    } finally {
      if (token === this.token) this.el.loading.classList.remove("on");
    }
  }

  #head() {
    const a = ALGO[this.algo];
    this.el.title.textContent = a.full;
    this.el.eyebrow.textContent = a.family;
    const chip = (k, v, bad) => `<span class="chip ${bad ? "bad" : ""}">${k}<b>${v}</b></span>`;
    this.el.chips.innerHTML = chip("Best", a.best) + chip("Average", a.avg) + chip("Worst", a.worst, a.worst === "O(n²)") +
      chip("Space", a.space) + chip("Stable", a.stable) + chip("n", this.player.n);
  }

  #code(src) {
    // Only the executable code is shown: docstrings are left out, but every line keeps its real number in the file.
    const html = [];
    src.lines.forEach((l) => {
      if (l.no === null) { html.push('<div class="ln gap"></div>'); return; }
      if (l.doc) return;
      html.push(`<div class="ln" data-no="${l.no}"><span class="no">${l.no}</span><span>${highlight(l.text) || " "}</span><i class="heat"></i></div>`);
    });
    this.el.code.innerHTML = html.join("");
    this.lineEls = new Map([...this.el.code.querySelectorAll(".ln[data-no]")].map((el) => [+el.dataset.no, el]));
    this.curLine = null;
    this.el.code.scrollTop = 0;
  }

  // ------------------------------------------------------------------ playback
  toggle() { this.playing ? this.pause() : this.play(); }
  play() {
    if (!this.player) return;
    if (this.player.done) this.seek(-1);
    this.playing = true; this.acc = 1; this.el.play.classList.add("playing");
    this.el.play.setAttribute("aria-label", "Pause");
    sound.ctx && sound.ctx.resume && sound.ctx.resume();
  }
  pause() {
    this.playing = false; this.el.play.classList.remove("playing");
    this.el.play.setAttribute("aria-label", "Play");
  }
  step(dir) {
    if (!this.player) return;
    this.pause();
    if (dir > 0) this.#forward(!reducedMotion); else { this.player.backward(); this.anims.clear(); this.sweep = null; this.el.done.hidden = true; }
  }
  seek(target) {
    if (!this.player) return;
    this.pause(); this.anims.clear(); this.sweep = null;
    this.player.seek(target === Infinity ? this.player.last : target);
    this.el.done.hidden = !this.player.done;
  }
  #forward(animate) {
    const p = this.player;
    if (!p.forward()) return false;
    const e = p.current;
    if (animate) this.#animate(e);
    if (e[0] === "c" && sound.on) {
      const l = e[4][0] === 0 ? p.value(p.main[e[4][1]]) : e[4][0] < 0 ? e[4][1] : null;
      if (l !== null) sound.tone((l - p.vmin) / (p.vmax - p.vmin));
    }
    if (p.done) this.#finish();
    return true;
  }
  #finish() {
    this.pause();
    this.sweep = performance.now();
    this.el.done.hidden = false;
    sound.chord();
    const c = this.player.counts();
    toast(`Sorted ${this.player.n} elements · ${fmt(c.cmp)} comparisons · is_sorted() = ${this.player.trace.verified ? "True" : "False"}`, "good");
  }
  #animate(e) {
    const dur = clamp(0.85 / SPEEDS[this.speedIdx][1], 0.14, 0.42) * 1000, t0 = performance.now();
    if (e[0] === "s" && e[4] !== e[5]) {
      this.anims.set(e[4], { from: { slot: e[5] }, t0, dur, lift: 1 });
      this.anims.set(e[5], { from: { slot: e[4] }, t0, dur, lift: 0.45 });
    } else if (e[0] === "w") {
      const src = e[9];
      const from = src[0] === 0 ? { slot: src[1] } : src[0] > 0 ? { aux: src[0], idx: src[1] } : { float: e[4] };
      this.anims.set(e[4], { from, t0, dur, lift: src[0] === 0 ? 0.6 : 0 });
    }
  }

  key(ev) {
    const k = ev.key;
    if (k === " ") { this.toggle(); return true; }
    if (k === "ArrowRight") { this.step(1); return true; }
    if (k === "ArrowLeft") { this.step(-1); return true; }
    if (k === "Home") { this.seek(-1); return true; }
    if (k === "End") { this.seek(Infinity); return true; }
    if (/^[1-6]$/.test(k)) { this.setAlgo(ALGOS[+k - 1].id); return true; }
    if (k === "s" || k === "S") { this.shuffle(); return true; }
    if ((k === "t" || k === "T") && this.algo === "heap") { this.setView(this.viewMode === "tree" ? "bars" : "tree"); return true; }
    if (k === "c" || k === "C") { this.setColor(this.colorMode === "spectrum" ? "states" : "spectrum"); return true; }
    return false;
  }

  // ------------------------------------------------------------------ frame loop
  frame = (now) => {
    requestAnimationFrame(this.frame);
    if (!this.visible || !this.player) { this.last = now; return; }
    const dt = Math.min(0.1, (now - (this.last ?? now)) / 1000);
    this.last = now;
    if (this.playing) {
      const sps = SPEEDS[this.speedIdx][1];
      this.acc += sps * dt;
      let steps = Math.floor(this.acc);
      if (steps > 0) {
        this.acc -= steps;
        steps = Math.min(steps, 8000);
        const animate = sps <= 12 && !reducedMotion;
        for (let s = 0; s < steps; s++) if (!this.#forward(animate)) { this.pause(); break; }
      }
    }
    this.#draw(now);
    if (this.player.cursor !== this.rendered) { this.rendered = this.player.cursor; this.#panels(); }
  };

  // ------------------------------------------------------------------ drawing helpers
  #colorFor(t, role, settled) {
    if (this.colorMode === "states") {
      if (role) return [STATE_COLORS[role], STATE_COLORS[role]];
      if (settled) return [STATE_COLORS.settled, STATE_COLORS.settled];
      return ["#6b7aa0", "#3a4560"];
    }
    const [r, g, b] = rampRGB(t);
    return [`rgb(${r},${g},${b})`, `rgb(${Math.round(r * 0.32)},${Math.round(g * 0.3)},${Math.round(b * 0.42)})`];
  }

  #roles(e, n) {
    const R = new Map();
    if (!e) return R;
    const L = localsOf(e);
    if (e[3] === "partition" && Number.isInteger(L.r)) R.set(L.r, "mark");
    if (e[3] === "selection_sort" && Number.isInteger(L.min_index)) R.set(L.min_index, "mark");
    if (e[0] === "c") { if (e[4][0] === 0) R.set(e[4][1], "compare"); if (e[5][0] === 0) R.set(e[5][1], "compare"); }
    if (e[0] === "s") { R.set(e[4], "swap"); R.set(e[5], "swap"); }
    if (e[0] === "w") R.set(e[4], "write");
    return R;
  }

  #animPos(k, toX, toY, now) {
    const a = this.anims.get(k);
    if (!a) return [toX, toY, 0];
    const u = (now - a.t0) / a.dur;
    if (u >= 1) { this.anims.delete(k); return [toX, toY, 0]; }
    const f = this.#fromPos(a.from, k);
    if (!f) return [toX, toY, 0];
    const t = easeInOut(clamp(u, 0, 1));
    const lift = Math.sin(Math.PI * t) * clamp(Math.abs(f[0] - toX) * 0.35, 18, 110) * a.lift;
    return [f[0] + (toX - f[0]) * t, f[1] + (toY - f[1]) * t - lift, 1];
  }
  #fromPos(from, k) {
    const G = this.geo;
    if (!G) return null;
    if (from.slot !== undefined) return G.pos(from.slot);
    if (from.float !== undefined) return [G.X(from.float), G.top - 30];
    if (from.aux !== undefined && G.auxPos) return G.auxPos(from.aux, from.idx);
    return null;
  }

  #draw(now) {
    const { ctx, W, H } = fitCanvas(this.el.canvas);
    const p = this.player, e = p.current;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0c1020"); bg.addColorStop(1, "#06080f");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const spot = ctx.createRadialGradient(W * 0.5, -H * 0.1, 10, W * 0.5, -H * 0.1, Math.max(W, H) * 0.9);
    spot.addColorStop(0, "rgba(139,123,255,0.13)"); spot.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = spot; ctx.fillRect(0, 0, W, H);
    if (this.viewMode === "tree" && p.algo === "heap") this.#drawTree(ctx, W, H, now, e);
    else this.#drawBars(ctx, W, H, now, e);
  }

  #drawBars(ctx, W, H, now, e) {
    const p = this.player, n = p.n, L = localsOf(e), func = e ? e[3] : "";
    const aux = p.activeAux();
    const small = n <= 40, padX = Math.max(20, W * 0.028), top = 78;
    const shelfH = aux ? Math.min(150, H * 0.27) : 0;
    const base = H - (small ? 70 : 50) - shelfH;
    const slot = (W - 2 * padX) / n;
    const gap = slot > 7 ? Math.min(7, slot * 0.22) : slot > 3 ? 1 : 0;
    const bw = Math.max(1, slot - gap);
    // On a narrow canvas the numbers would run into each other: label every 2nd/5th/10th index instead,
    // and show values only on the bars taking part in the current step.
    const idxEvery = [1, 2, 5, 10].find((s) => slot * s >= String(n - 1).length * 6.2 + 4) || 10;
    const allValues = slot >= 13;
    const X = (k) => padX + k * slot + slot / 2;
    const span = p.vmax - p.vmin;
    const hOf = (v) => Math.max(3, ((v - p.vmin) / span) * (base - top));
    const tops = new Array(n);
    const shelfTop = base + (small ? 62 : 42), shelfBase = H - 18;
    const auxH = (v) => Math.max(2, ((v - p.vmin) / span) * (shelfBase - shelfTop - 22));
    this.geo = {
      X, top, pos: (k) => [X(k), base], auxPos: aux ? (buf, idx) => {
        const B = p.aux.get(buf);
        return B && idx < B.values.length ? [X(B.start + idx), shelfBase - auxH(B.values[idx])] : null;
      } : null,
    };

    // guides
    ctx.strokeStyle = "rgba(255,255,255,0.045)"; ctx.lineWidth = 1;
    for (let g = 1; g <= 4; g++) { const y = base - ((base - top) * g) / 4; ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(W - padX, y); ctx.stroke(); }

    // active range band
    const rng = e && e[0] !== "d" ? rangeFor(func, L, n) : null;
    if (rng) {
      const x0 = X(rng[0]) - slot / 2, x1 = X(rng[1]) + slot / 2;
      const band = ctx.createLinearGradient(0, top - 40, 0, base);
      band.addColorStop(0, "rgba(139,123,255,0.0)"); band.addColorStop(1, "rgba(139,123,255,0.07)");
      ctx.fillStyle = band; ctx.fillRect(x0, top - 40, x1 - x0, base - top + 40);
      ctx.fillStyle = "rgba(139,123,255,0.55)"; ctx.fillRect(x0, base + 1, x1 - x0, 2);
    }
    // quick sort: the two sides of the partition
    if (func === "partition" && Number.isInteger(L.i) && Number.isInteger(L.j) && Number.isInteger(L.p)) {
      const tint = (a, b, c, label) => {
        if (b < a) return;
        const x0 = X(a) - slot / 2, x1 = X(b) + slot / 2;
        ctx.fillStyle = c; ctx.fillRect(x0, top - 26, x1 - x0, base - top + 26);
        if (x1 - x0 > 46) { ctx.fillStyle = "rgba(238,241,248,0.6)"; ctx.font = "600 10.5px 'Segoe UI Variable Text', sans-serif"; ctx.textAlign = "left"; ctx.fillText(label, x0 + 6, top - 14); }
      };
      tint(L.p, L.i, "rgba(54,214,255,0.075)", "≤ pivot");
      tint(L.i + 1, L.j - 1, "rgba(255,93,115,0.075)", "> pivot");
    }

    const roles = this.#roles(e, n);
    const done = p.done;
    // reflection first
    ctx.save();
    ctx.globalAlpha = 0.16;
    for (let k = 0; k < n; k++) {
      const v = p.value(p.main[k]), h = hOf(v), t = (v - p.vmin) / span;
      ctx.fillStyle = this.#colorFor(t, null, false)[0];
      ctx.fillRect(X(k) - bw / 2, base + 3, bw, Math.min(h * 0.35, 40));
    }
    ctx.restore();
    const fade = ctx.createLinearGradient(0, base, 0, base + 44);
    fade.addColorStop(0, "rgba(7,9,16,0.2)"); fade.addColorStop(1, "rgba(7,9,16,1)");
    ctx.fillStyle = fade; ctx.fillRect(0, base + 2, W, 44);

    // bars
    const sweepT = this.sweep ? (now - this.sweep) / 1100 : null;
    for (let k = 0; k < n; k++) {
      const uid = p.main[k], v = p.value(uid), t = (v - p.vmin) / span, h = hOf(v);
      const role = done ? null : roles.get(k);
      const settled = done || p.settled(k);
      const [cx, cyBase, moving] = this.#animPos(k, X(k), base, now);
      const x0 = cx - bw / 2, y0 = cyBase - h;
      tops[k] = [cx, y0];
      const out = rng && !role && (k < rng[0] || k > rng[1]);
      const [c1, c2] = this.#colorFor(t, role, settled && !role);
      const grad = ctx.createLinearGradient(0, y0, 0, cyBase);
      grad.addColorStop(0, c1); grad.addColorStop(1, c2);
      ctx.globalAlpha = out ? 0.32 : 1;
      if (role || moving) { ctx.shadowColor = STATE_COLORS[role || "swap"]; ctx.shadowBlur = 22; }
      roundTop(ctx, x0, y0, bw, h, Math.min(6, bw / 2));
      ctx.fillStyle = grad; ctx.fill();
      ctx.shadowBlur = 0;
      if (role && this.colorMode === "spectrum") { ctx.strokeStyle = STATE_COLORS[role]; ctx.lineWidth = bw > 6 ? 2 : 1; ctx.stroke(); }
      if (bw > 4) { ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(x0 + 1, y0 + 1, Math.max(1, bw - 2), 1); }
      if (settled && !done && this.colorMode === "spectrum" && bw > 3) {
        ctx.fillStyle = STATE_COLORS.settled; ctx.globalAlpha = out ? 0.3 : 0.95;
        ctx.beginPath(); ctx.arc(cx, y0 - 5, Math.min(3, bw / 3), 0, Math.PI * 2); ctx.fill();
      }
      if (sweepT !== null && sweepT < 1.4) {
        const d = sweepT * 1.25 - k / n;
        if (d > 0 && d < 0.25) { ctx.globalAlpha = (1 - d / 0.25) * 0.75; ctx.fillStyle = "#fff"; roundTop(ctx, x0, y0, bw, h, Math.min(6, bw / 2)); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      if (small) {
        ctx.font = `600 ${n <= 24 ? 12 : 10.5}px 'Cascadia Code', Consolas, monospace`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
        ctx.fillStyle = role ? "#fff" : out ? "rgba(174,182,200,0.45)" : "rgba(220,226,240,0.85)";
        if (allValues || role) ctx.fillText(v, cx, y0 - (settled && !done ? 12 : 7));
        ctx.font = "500 10px 'Cascadia Code', Consolas, monospace"; ctx.fillStyle = "rgba(128,137,160,0.75)";
        if (k % idxEvery === 0) ctx.fillText(k, X(k), base + 16);
      }
    }
    if (sweepT !== null && sweepT > 1.4) this.sweep = null;

    // floor line
    const fl = ctx.createLinearGradient(padX, 0, W - padX, 0);
    fl.addColorStop(0, "rgba(255,255,255,0)"); fl.addColorStop(0.5, "rgba(255,255,255,0.22)"); fl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = fl; ctx.fillRect(padX, base, W - 2 * padX, 1);

    if (!e || done) { this.#pointers(ctx, [], X, base, small); return; }

    // pivot beacon (quick sort)
    if (func === "partition" && L.pivot && Number.isInteger(L.p) && Number.isInteger(L.r)) {
      const y = base - hOf(L.pivot[1]);
      ctx.setLineDash([6, 6]); ctx.strokeStyle = "rgba(255,209,102,0.85)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(L.p) - slot / 2, y); ctx.lineTo(X(L.r) + slot / 2, y); ctx.stroke(); ctx.setLineDash([]);
      const narrow = X(L.r) - X(L.p) < 150;
      const px = narrow ? Math.min(W - 46, X(L.r) + slot / 2 + 42) : Math.max(padX + 40, X(L.p) - slot / 2 + 38);
      pill(ctx, px, y - 13, `pivot ${L.pivot[1]}`, { fg: "#ffd166", border: "rgba(255,209,102,.5)" });
    }
    // selection: the current minimum
    if (func === "selection_sort" && Number.isInteger(L.min_index) && tops[L.min_index]) {
      const [x, y] = tops[L.min_index];
      ctx.fillStyle = "#ffd166"; ctx.shadowColor = "#ffd166"; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(x, y - 20); ctx.lineTo(x + 6, y - 14); ctx.lineTo(x, y - 8); ctx.lineTo(x - 6, y - 14); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
    }
    // insertion: the key, lifted out of the array
    let floatPos = null;
    if (func === "insertion_sort" && L.key && L.key[2] === 1) {
      const slotK = clamp((Number.isInteger(L.j) ? L.j : -1) + 1, 0, n - 1);
      const x = X(slotK), y = top - 34, v = L.key[1], t = (v - p.vmin) / span;
      floatPos = [x, y];
      ctx.setLineDash([3, 5]); ctx.strokeStyle = "rgba(255,209,102,0.6)"; ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x, (tops[slotK]?.[1] ?? base) - 4); ctx.stroke(); ctx.setLineDash([]);
      const w = Math.max(bw, 30);
      ctx.shadowColor = "#ffd166"; ctx.shadowBlur = 24;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 12, w, 24, 8) : ctx.rect(x - w / 2, y - 12, w, 24);
      ctx.fillStyle = ramp(t); ctx.fill(); ctx.shadowBlur = 0;
      ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "#0b0d18"; ctx.font = "700 11px 'Cascadia Code', Consolas, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(v, x, y + 0.5);
      pill(ctx, x + w / 2 + 22, y, "key", { fg: "#ffd166", border: "rgba(255,209,102,.5)" });
    }
    this.geo.floatPos = floatPos;

    // merge buffers
    if (aux) this.#drawShelf(ctx, W, aux, L, X, slot, bw, shelfTop, shelfBase, auxH, span, e);

    // comparison arcs: a short fading trail plus the current one
    const locPos = (loc) => {
      if (loc[0] === 0) return tops[loc[1]] ? [tops[loc[1]][0], tops[loc[1]][1] - (small ? 18 : 6)] : null;
      if (loc[0] > 0) { const ap = this.geo.auxPos?.(loc[0], loc[1]); return ap ? [ap[0], ap[1] - 4] : null; }
      return floatPos ? [floatPos[0], floatPos[1] - 12] : null;
    };
    const lo = Math.max(0, p.cursor - 3);
    for (let k = lo; k <= p.cursor; k++) {
      const ev = p.events[k];
      if (ev[0] !== "c") continue;
      const age = p.cursor - k, a = locPos(ev[4]), b = locPos(ev[5]);
      if (!a || !b) continue;
      this.#arc(ctx, a, b, age === 0 ? 1 : 0.16 - age * 0.04, age === 0 ? ev : null);
    }
    if (e[0] === "s" && e[4] !== e[5] && tops[e[4]] && tops[e[5]]) {
      ctx.setLineDash([4, 6]); ctx.strokeStyle = "rgba(255,180,84,0.7)"; ctx.lineWidth = 1.5;
      const a = tops[e[4]], b = tops[e[5]], my = Math.min(a[1], b[1]) - clamp(Math.abs(a[0] - b[0]) * 0.3, 16, 90);
      ctx.beginPath(); ctx.moveTo(X(e[4]), base - 2); ctx.quadraticCurveTo((X(e[4]) + X(e[5])) / 2, my, X(e[5]), base - 2); ctx.stroke(); ctx.setLineDash([]);
    }
    this.#pointers(ctx, pointersFor(func, L, n), X, base, small);
  }

  #arc(ctx, a, b, alpha, ev) {
    if (alpha <= 0) return;
    const mx = (a[0] + b[0]) / 2, dist = Math.abs(a[0] - b[0]);
    const my = Math.min(a[1], b[1]) - clamp(dist * 0.32, 14, 120);
    ctx.globalAlpha = alpha;
    const g = ctx.createLinearGradient(a[0], 0, b[0], 0);
    g.addColorStop(0, "#ff5d73"); g.addColorStop(0.5, "#ffd1da"); g.addColorStop(1, "#ff5d73");
    ctx.strokeStyle = g; ctx.lineWidth = ev ? 2 : 1.2;
    if (ev) { ctx.shadowColor = "#ff5d73"; ctx.shadowBlur = 12; }
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(mx, my, b[0], b[1]); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ff5d73";
    [a, b].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, ev ? 3 : 2, 0, Math.PI * 2); ctx.fill(); });
    ctx.globalAlpha = 1;
    if (ev) {
      const p = this.player;
      const val = (loc) => loc[0] === 0 ? p.value(p.main[loc[1]]) : loc[0] > 0 ? p.aux.get(loc[0])?.values[loc[1]] : loc[1];
      const txt = `${val(ev[4])} ${ev[6]} ${val(ev[5])}  ${ev[7] ? "✓" : "✗"}`;
      pill(ctx, mx, (my + Math.min(a[1], b[1])) / 2 - 6, txt, { fg: ev[7] ? "#9ff0cf" : "#ffb3c0", border: ev[7] ? "rgba(52,211,153,.5)" : "rgba(255,93,115,.5)" });
    }
  }

  #pointers(ctx, P, X, base, small) {
    const y0 = base + (small ? 38 : 20);
    const rows = [-1e9, -1e9, -1e9];
    const merged = new Map();
    P.forEach((q) => merged.set(q.k, merged.has(q.k) ? { ...q, name: merged.get(q.k).name + " · " + q.name } : q));
    [...merged.values()].sort((a, b) => a.k - b.k).forEach((q) => {
      ctx.font = "600 11px 'Cascadia Code', Consolas, monospace";
      const w = ctx.measureText(q.name).width + 12, x = X(q.k);
      let r = rows.findIndex((edge) => x - w / 2 > edge + 4);
      if (r < 0) r = rows.length - 1;
      rows[r] = x + w / 2;
      const y = y0 + r * 21;
      ctx.fillStyle = q.color; ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x - 4, y - 9); ctx.lineTo(x + 4, y - 9); ctx.closePath(); ctx.fill();
      pill(ctx, x, y, q.name, { fg: q.color, border: q.color + "88" });
    });
  }

  #drawShelf(ctx, W, aux, L, X, slot, bw, y0, y1, auxH, span, e) {
    const p = this.player;
    ctx.fillStyle = "rgba(255,255,255,0.03)"; ctx.strokeStyle = "rgba(255,255,255,0.08)";
    const lastBuf = aux.R || aux.L;
    const x0 = X(aux.L.start) - slot / 2 - 8, x1 = X(lastBuf.start + lastBuf.uids.length - 1) + slot / 2 + 8;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0 - 6, x1 - x0, y1 - y0 + 12, 12) : ctx.rect(x0, y0 - 6, x1 - x0, y1 - y0 + 12);
    ctx.fill(); ctx.stroke();
    const drawBuf = (B, ptr, label) => {
      B.values.forEach((v, idx) => {
        const x = X(B.start + idx), h = auxH(v), t = (v - p.vmin) / span;
        const used = Number.isInteger(ptr) && idx < ptr;
        const hot = e[0] === "c" && ((e[4][0] > 0 && p.aux.get(e[4][0]) === B && e[4][1] === idx) || (e[5][0] > 0 && p.aux.get(e[5][0]) === B && e[5][1] === idx));
        ctx.globalAlpha = used ? 0.18 : 0.95;
        if (hot) { ctx.shadowColor = STATE_COLORS.compare; ctx.shadowBlur = 16; }
        roundTop(ctx, x - bw * 0.36, y1 - h, bw * 0.72, h, 3);
        ctx.fillStyle = this.colorMode === "spectrum" ? ramp(t) : "#6b7aa0"; ctx.fill(); ctx.shadowBlur = 0;
        if (hot) { ctx.strokeStyle = STATE_COLORS.compare; ctx.lineWidth = 1.5; ctx.stroke(); }
        ctx.globalAlpha = 1;
      });
      pill(ctx, X(B.start) - slot / 2 + 12, y0 + 6, label, { fg: "#c9c2ff", border: "rgba(139,123,255,.5)" });
      if (Number.isInteger(ptr) && ptr < B.values.length) {
        const x = X(B.start + ptr);
        ctx.fillStyle = "#7fe3ff"; ctx.beginPath(); ctx.moveTo(x, y1 + 2); ctx.lineTo(x - 4, y1 + 8); ctx.lineTo(x + 4, y1 + 8); ctx.closePath(); ctx.fill();
      }
    };
    drawBuf(aux.L, L.i, "L");
    if (aux.R) drawBuf(aux.R, L.j, "R");
  }

  #drawTree(ctx, W, H, now, e) {
    const p = this.player, n = p.n, L = localsOf(e), func = e ? e[3] : "";
    const levels = Math.floor(Math.log2(Math.max(1, n))) + 1;
    const padX = 30, top = 44, stripH = 30;
    const leafW0 = (W - 2 * padX) / 2 ** (levels - 1);
    const r0 = clamp(leafW0 * 0.42, 4, 21);
    const bottom = H - stripH - 52 - r0;
    const gapY = (bottom - top) / Math.max(1, levels - 1 || 1);
    const pos = (k) => {
      const l = Math.floor(Math.log2(k + 1)), first = 2 ** l - 1, cnt = 2 ** l;
      return [padX + ((k - first + 0.5) * (W - 2 * padX)) / cnt, levels === 1 ? (top + bottom) / 2 : top + l * gapY];
    };
    const leafW = (W - 2 * padX) / 2 ** (levels - 1);
    const r = clamp(Math.min(gapY * 0.3, leafW * 0.42), 4, 21);
    const heapSize = func === "max_heapify" && Number.isInteger(L.heap_size) ? L.heap_size
      : func === "heap_sort" && Number.isInteger(L.end) ? L.end + 1 : p.done ? 0 : n;
    this.geo = { X: (k) => pos(k)[0], top, pos };
    const roles = this.#roles(e, n), span = p.vmax - p.vmin;
    ctx.lineWidth = 1.5;
    for (let k = 1; k < n; k++) {
      const [x, y] = pos(k), [px, py] = pos((k - 1) >> 1);
      ctx.strokeStyle = k < heapSize ? "rgba(201,194,255,0.28)" : "rgba(255,255,255,0.06)";
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
    }
    for (let k = 0; k < n; k++) {
      const v = p.value(p.main[k]), t = (v - p.vmin) / span;
      const [tx, ty] = pos(k);
      const [x, y] = this.#animPos(k, tx, ty, now);
      const role = p.done ? null : roles.get(k), inHeap = k < heapSize;
      ctx.globalAlpha = inHeap || role ? 1 : 0.32;
      if (role) { ctx.shadowColor = STATE_COLORS[role]; ctx.shadowBlur = 22; }
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = this.colorMode === "spectrum" ? ramp(t) : (role ? STATE_COLORS[role] : inHeap ? "#6b7aa0" : STATE_COLORS.settled);
      ctx.fill(); ctx.shadowBlur = 0;
      ctx.lineWidth = role ? 2.5 : 1; ctx.strokeStyle = role ? STATE_COLORS[role] : inHeap ? "rgba(255,255,255,0.25)" : STATE_COLORS.settled;
      ctx.stroke();
      if (r >= 10) { ctx.fillStyle = "#0b0d18"; ctx.font = `700 ${r >= 15 ? 11 : 9}px 'Cascadia Code', Consolas, monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(v, x, y + 0.5); }
      ctx.globalAlpha = 1;
    }
    // the same data as an array strip
    const sy = H - stripH - 30, cw = (W - 2 * padX) / n;
    for (let k = 0; k < n; k++) {
      const v = p.value(p.main[k]), t = (v - p.vmin) / span, role = p.done ? null : roles.get(k);
      ctx.globalAlpha = k < heapSize || role ? 1 : 0.45;
      ctx.fillStyle = this.colorMode === "spectrum" ? ramp(t) : (role ? STATE_COLORS[role] : k < heapSize ? "#6b7aa0" : STATE_COLORS.settled);
      ctx.fillRect(padX + k * cw + 0.5, sy, Math.max(1, cw - 1), stripH);
      if (role) { ctx.strokeStyle = STATE_COLORS[role]; ctx.lineWidth = 2; ctx.strokeRect(padX + k * cw + 1, sy - 2, Math.max(1, cw - 2), stripH + 4); }
      ctx.globalAlpha = 1;
    }
    if (heapSize < n && heapSize > 0) {
      const x = padX + heapSize * cw;
      ctx.fillStyle = "#ffd166"; ctx.fillRect(x - 1, sy - 8, 2, stripH + 16);
      pill(ctx, x, sy + stripH + 14, "heap │ sorted", { fg: "#ffd166", border: "rgba(255,209,102,.45)" });
    }
  }

  // ------------------------------------------------------------------ side panels
  #panels() {
    const p = this.player, e = p.current, L = localsOf(e), c = p.counts();
    this.el.narration.innerHTML = this.#narrate(e);
    this.el.narrMeta.textContent = e && e[0] !== "d" ? `line ${e[1]} · ${e[3]}() · depth ${e[2]}` : "";
    this.el.opLabel.textContent = `op ${fmt(p.cursor + 1)} / ${fmt(p.E)}`;
    this.el.done.hidden = !p.done;
    // code
    const line = e && e[0] !== "d" ? e[1] : null;
    if (line !== this.curLine) {
      this.lineEls.get(this.curLine)?.classList.remove("cur");
      this.lineEls.get(line)?.classList.add("cur");
      this.curLine = line;
    }
    this.el.fnName.textContent = e && e[3] ? `${e[3]}()` : `${ALGO[this.algo].full.toLowerCase().replace(" ", "_")}()`;
    const maxHeat = Math.max(1, ...p.lineCount.values());
    this.lineEls.forEach((el, no) => { el.querySelector(".heat").style.width = `${((p.lineCount.get(no) || 0) / maxHeat) * 46}%`; });
    // locals
    const keys = Object.keys(L).sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
    this.el.locals.innerHTML = keys.length ? keys.map((k) => {
      const v = L[k], item = Array.isArray(v);
      const shown = item ? v[1] : typeof v === "boolean" ? (v ? "True" : "False") : v;
      const changed = JSON.stringify(this.prevLocals[k]) !== JSON.stringify(v);
      return `<span class="local ${item ? "item" : ""} ${changed ? "changed" : ""}"><b>${esc(k)}</b><span>${esc(shown)}</span></span>`;
    }).join("") : `<span class="local"><b>—</b><span>${p.done ? "returned" : "not started"}</span></span>`;
    this.prevLocals = L;
    // metrics
    const n = p.n, quad = (n * (n - 1)) / 2, nlog = n > 1 ? n * Math.log2(n) : 1;
    const bar = (label, val, ref, color) => `<div class="bar-row"><span>${label}</span><b>${Math.round((val / ref) * 100)}%</b>
      <div class="track"><i style="width:${Math.min(100, (val / ref) * 100)}%;background:${color}"></i></div></div>`;
    this.el.metrics.innerHTML = `
      <div class="metric c"><b>${fmt(c.cmp)}</b><span>comparisons</span></div>
      <div class="metric s"><b>${fmt(c.swp)}</b><span>swaps</span></div>
      <div class="metric w"><b>${fmt(c.wrt)}</b><span>writes</span></div>
      <div class="metric r"><b>${fmt(c.rds)}</b><span>reads</span></div>
      <div class="theory" style="grid-column:1/-1">
        ${bar(`comparisons vs n(n−1)/2 = ${fmt(quad)}`, c.cmp, quad, "linear-gradient(90deg,#ff5d73,#ff9f6b)")}
        ${bar(`comparisons vs n·log₂n ≈ ${fmt(nlog)}`, c.cmp, nlog, "linear-gradient(90deg,#34d399,#36d6ff)")}
      </div>`;
    const deep = this.algo === "quick" && c.maxDepth > n * 0.5 && n > 8;
    this.el.depth.innerHTML = `
      <div class="bar-row"><span>call depth now <b>${c.depth}</b> · deepest so far <b>${c.maxDepth}</b></span><b>limit ${fmt(LIMIT)}</b>
      <div class="track"><i style="width:${Math.min(100, (c.maxDepth / LIMIT) * 100)}%;background:${deep ? "linear-gradient(90deg,#ff9f6b,#ff5d73)" : "linear-gradient(90deg,#8b7bff,#36d6ff)"}"></i></div></div>
      ${deep ? `<p class="note" style="margin:2px 0 0">Every split is (n−1, 0), so depth grows with n. At n ≥ 1,000 Python hits its limit: that is the <b style="color:#ff8aa0">RecursionError</b> in our benchmark.</p>` : ""}`;
    this.#timeline();
    this.#followLine();
  }

  // keep the executing line in view; runs last, after the panels below the code have their final size
  #followLine() {
    const el = this.lineEls?.get(this.curLine), box = this.el.code;
    if (!el) return;
    const top = el.offsetTop, bottom = top + el.offsetHeight;
    if (top >= box.scrollTop + 24 && bottom <= box.scrollTop + box.clientHeight - 24) return;
    const smooth = this.playing && SPEEDS[this.speedIdx][1] <= 12 && !reducedMotion;
    box.scrollTo({ top: top - box.clientHeight / 2 + el.offsetHeight / 2, behavior: smooth ? "smooth" : "auto" });
  }

  // draw and refresh everything now (used by deep links and when the tab regains focus)
  render() {
    if (!this.player) return;
    this.#draw(performance.now());
    this.rendered = this.player.cursor;
    this.#panels();
  }

  #narrate(e) {
    const p = this.player;
    if (!e) return `Ready: <span class="v">${p.n}</span> elements. Press <kbd>Space</kbd> to play or <kbd>→</kbd> to step through the real code.`;
    const L = localsOf(e), v = (x) => `<span class="v">${esc(x)}</span>`;
    const label = (loc) => {
      if (loc[0] === 0) return `A[${loc[1]}] = ${p.value(p.main[loc[1]])}`;
      if (loc[0] > 0) { const b = p.aux.get(loc[0]); return b ? `${b.name}[${loc[1]}] = ${b.values[loc[1]]}` : "?"; }
      const name = Object.keys(L).find((k) => Array.isArray(L[k]) && L[k][1] === loc[1]) || "value";
      return `${name} = ${loc[1]}`;
    };
    switch (e[0]) {
      case "c": {
        const ok = e[7];
        const why = {
          insertion_sort: ok ? "so shift it right" : "so the key belongs after it",
          bubble_sort: ok ? "out of order: swap" : "already in order",
          selection_sort: ok ? "new minimum" : "the minimum stays",
          merge: ok ? "take it from L" : "take it from R",
          partition: ok ? "it joins the ≤ pivot side" : "it stays on the > pivot side",
          max_heapify: ok ? "the child is larger" : "not larger",
        }[e[3]] || "";
        return `${v(label(e[4]))} ${e[6]} ${v(label(e[5]))} <span class="${ok ? "yes" : "no"}">${ok ? "True" : "False"}</span>, ${why}`;
      }
      case "s": {
        const a = e[4], b = e[5], va = p.value(p.main[b]), vb = p.value(p.main[a]);
        if (a === b) return `${v(`A[${a}]`)} is already on the ≤ side (i = j, so it swaps with itself)`;
        if (e[3] === "partition" && L.r === b && L.i + 1 === a) return `Pivot ${v(vb)} drops into its final place: ${v(`index ${a}`)}`;
        if (e[3] === "heap_sort") return `The maximum ${v(va)} moves to the end: ${v(`index ${b}`)}`;
        if (e[3] === "max_heapify") return `Sift down: ${v(va)} swaps with its larger child ${v(vb)}`;
        if (e[3] === "selection_sort") return `The minimum ${v(vb)} moves into place: ${v(`index ${a}`)}`;
        return `Swap ${v(`A[${a}] = ${va}`)} and ${v(`A[${b}] = ${vb}`)}`;
      }
      case "w": {
        const src = e[9], val = e[6];
        if (src[0] === 0) return `Shift ${v(val)} one place right, into ${v(`A[${e[4]}]`)}`;
        if (src[0] < 0) return `Drop the key ${v(val)} into its place: ${v(`A[${e[4]}]`)}`;
        const b = p.aux.get(src[0]);
        return `Write ${v(val)} from ${v(`${b ? b.name : "?"}[${src[1]}]`)} into ${v(`A[${e[4]}]`)}`;
      }
      case "a": return `Copy ${v(`A[${e[6]}..${e[6] + e[7].length - 1}]`)} into ${v(e[5])}, ${e[7].length} element${e[7].length > 1 ? "s" : ""}`;
      case "d": {
        const c = p.counts();
        return `Done. <span class="yes">is_sorted(A) is ${e[4] ? "True" : "False"}</span> after ${v(fmt(c.cmp))} comparisons, ${v(fmt(c.swp))} swaps and ${v(fmt(c.wrt))} writes.`;
      }
    }
    return "";
  }

  #timeline() {
    const { ctx, W, H } = fitCanvas(this.el.timeline);
    const p = this.player, B = p.buckets.length, bw = W / B;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, 0, W, H, 10) : ctx.rect(0, 0, W, H); ctx.fill();
    const playedB = ((p.cursor + 1) / p.E) * B;
    const cols = ["#ff5d73", "#ffb454", "#36d6ff"];
    for (let b = 0; b < B; b++) {
      const [c, s, w] = p.buckets[b], tot = c + s + w;
      if (!tot) continue;
      const h = Math.max(2, (tot / p.bucketMax) * (H - 12));
      let y = H - 6;
      ctx.globalAlpha = b < playedB ? 0.95 : 0.3;
      [c, s, w].forEach((cnt, i) => { if (!cnt) return; const hh = (cnt / tot) * h; ctx.fillStyle = cols[i]; ctx.fillRect(b * bw, y - hh, Math.max(1, bw - 0.4), hh); y -= hh; });
    }
    ctx.globalAlpha = 1;
    const x = ((p.cursor + 1) / p.E) * W;
    ctx.fillStyle = "#fff"; ctx.shadowColor = "#8b7bff"; ctx.shadowBlur = 12;
    ctx.fillRect(x - 1, 2, 2, H - 4);
    ctx.beginPath(); ctx.arc(x, 5, 4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  }
}
