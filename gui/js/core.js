// Shared constants and helpers.

export const ALGOS = [
  { id: "insertion", name: "Insertion", full: "Insertion Sort", family: "Builds a sorted prefix",
    best: "O(n)", avg: "O(n²)", worst: "O(n²)", space: "O(1)", stable: "Yes", cls: "sq", color: "#3987e5" },
  { id: "bubble", name: "Bubble", full: "Bubble Sort", family: "Swaps neighbours",
    best: "O(n)", avg: "O(n²)", worst: "O(n²)", space: "O(1)", stable: "Yes", cls: "sq", color: "#d95926" },
  { id: "selection", name: "Selection", full: "Selection Sort", family: "Picks the minimum",
    best: "O(n²)", avg: "O(n²)", worst: "O(n²)", space: "O(1)", stable: "No", cls: "sq", color: "#199e70" },
  { id: "merge", name: "Merge", full: "Merge Sort", family: "Split, sort, merge",
    best: "O(n log n)", avg: "O(n log n)", worst: "O(n log n)", space: "O(n)", stable: "Yes", cls: "nl", color: "#c98500" },
  { id: "quick", name: "Quick", full: "Quick Sort", family: "Last-element pivot",
    best: "O(n log n)", avg: "O(n log n)", worst: "O(n²)", space: "O(log n)…O(n)", stable: "No", cls: "nl", color: "#d55181" },
  { id: "heap", name: "Heap", full: "Heap Sort", family: "Binary max-heap",
    best: "O(n log n)", avg: "O(n log n)", worst: "O(n log n)", space: "O(1)", stable: "No", cls: "nl", color: "#0ca30c" },
];
export const ALGO = Object.fromEntries(ALGOS.map((a) => [a.id, a]));
export const bigO = (a) => (a.cls === "sq" ? "O(n²)" : "O(n log n)");

export const STATE_COLORS = {
  base: "#56658a", compare: "#ff5d73", swap: "#ffb454", write: "#36d6ff", mark: "#ffd166", settled: "#34d399",
};

// ---------------------------------------------------------------- value spectrum (lightness rises with value)
const STOPS = [
  [0, [58, 44, 143]], [0.22, [109, 63, 216]], [0.45, [196, 76, 201]],
  [0.68, [255, 107, 139]], [0.85, [255, 159, 107]], [1, [255, 216, 138]],
];
const LUT = [];
for (let k = 0; k < 256; k++) {
  const t = k / 255;
  let s = 0;
  while (s < STOPS.length - 2 && t > STOPS[s + 1][0]) s++;
  const [t0, c0] = STOPS[s], [t1, c1] = STOPS[s + 1];
  const u = (t - t0) / (t1 - t0);
  LUT.push(c0.map((c, i) => Math.round(c + (c1[i] - c) * u)));
}
export const rampRGB = (t) => LUT[Math.max(0, Math.min(255, Math.round(t * 255)))];
export const ramp = (t, a = 1) => { const [r, g, b] = rampRGB(t); return `rgba(${r},${g},${b},${a})`; };

// ---------------------------------------------------------------- datasets
export const SHAPES = [
  { id: "random", label: "Random" }, { id: "sorted", label: "Sorted" }, { id: "reverse", label: "Reversed" },
  { id: "nearly", label: "Nearly" }, { id: "few", label: "Few unique" }, { id: "mountain", label: "Mountain" },
];
export function seeded(seed) {           // mulberry32: reproducible "random" arrays for deep links
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function makeArray(shape, n, random = Math.random) {
  const lo = 5, hi = 100;
  const asc = Array.from({ length: n }, (_, k) => Math.round(lo + (k * (hi - lo)) / Math.max(1, n - 1)));
  const rnd = (a, b) => a + Math.floor(random() * (b - a + 1));
  switch (shape) {
    case "sorted": return asc;
    case "reverse": return asc.reverse();
    case "nearly": {
      const v = asc.slice();
      for (let k = 0; k < Math.max(1, Math.floor(n / 10)); k++) {
        const a = rnd(0, n - 1), b = Math.min(n - 1, a + rnd(1, 3));
        [v[a], v[b]] = [v[b], v[a]];
      }
      return v;
    }
    case "few": { const lv = [20, 40, 60, 80, 100]; return Array.from({ length: n }, () => lv[rnd(0, 4)]); }
    case "mountain": {
      const half = Math.ceil(n / 2);
      return Array.from({ length: n }, (_, k) => {
        const d = k < half ? k : n - 1 - k;
        return Math.round(lo + (d * (hi - lo)) / Math.max(1, half - 1));
      });
    }
    default: return Array.from({ length: n }, () => rnd(lo, hi));
  }
}
export function shapePreview(shape) {
  const v = makeArray(shape === "random" ? "random-fixed" : shape, 18);
  const fixed = [62, 18, 90, 35, 74, 9, 51, 83, 27, 66, 40, 97, 14, 58, 31, 79, 46, 22];
  const vals = shape === "random" ? fixed : shape === "few" ? [40, 80, 20, 60, 80, 40, 100, 20, 60, 40, 80, 60, 20, 100, 40, 60, 80, 20] : v;
  const w = 90 / vals.length;
  return `<svg viewBox="0 0 90 22" preserveAspectRatio="none" aria-hidden="true">${vals
    .map((x, k) => `<rect x="${(k * w + 0.6).toFixed(1)}" y="${(22 - (x / 100) * 20).toFixed(1)}" width="${(w - 1.2).toFixed(1)}" height="${((x / 100) * 20).toFixed(1)}" rx="1" fill="${ramp(x / 100)}"/>`)
    .join("")}</svg>`;
}

// ---------------------------------------------------------------- formatting
export const fmt = (x) => Math.round(x).toLocaleString("en-US");
export function humanTime(ms) {
  if (!isFinite(ms)) return "—";
  const s = ms / 1000;
  if (ms < 1) return `${(ms * 1000).toFixed(ms < 0.1 ? 1 : 0)} µs`;
  if (ms < 1000) return `${ms < 10 ? ms.toFixed(2) : ms < 100 ? ms.toFixed(1) : ms.toFixed(0)} ms`;
  if (s < 60) return `${s.toFixed(s < 10 ? 2 : 1)} s`;
  if (s < 3600) return `${(s / 60).toFixed(1)} min`;
  if (s < 86400) return `${(s / 3600).toFixed(1)} h`;
  if (s < 86400 * 365) return `${(s / 86400).toFixed(1)} days`;
  const y = s / (86400 * 365);
  return y < 1e4 ? `${y.toFixed(y < 10 ? 1 : 0)} years` : `${y.toExponential(1)} years`;
}
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------- network
export async function api(path) {
  const res = await fetch(path);
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || res.statusText);
  return data;
}

// ---------------------------------------------------------------- canvas helper
export function fitCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W: r.width, H: r.height };
}
export function roundTop(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h));
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}
export function pill(ctx, x, y, text, { bg = "rgba(12,15,26,.88)", fg = "#eef1f8", border = "rgba(255,255,255,.16)", font = "600 11px 'Cascadia Code', Consolas, monospace" } = {}) {
  ctx.font = font;
  const w = ctx.measureText(text).width + 12, h = 18;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2, w, h, 9) : ctx.rect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = fg; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 0.5);
  return w;
}
export function setRangeFill(input) {
  const p = ((input.value - input.min) / (input.max - input.min)) * 100;
  input.style.setProperty("--fill", `${p}%`);
}

// ---------------------------------------------------------------- toasts
export function toast(text, kind = "") {
  const host = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.innerHTML = `<i></i><span>${text}</span>`;
  host.appendChild(el);
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 380); }, 3600);
}

// ---------------------------------------------------------------- sound (comparisons become pitch)
export const sound = {
  on: false, ctx: null, last: 0,
  toggle(force) {
    this.on = force ?? !this.on;
    if (this.on && !this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    const b = document.getElementById("soundBtn");
    b.setAttribute("aria-pressed", String(this.on));
    return this.on;
  },
  tone(t, dur = 0.07, gain = 0.05) {
    if (!this.on || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.last < 0.022) return;
    this.last = now;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = "triangle";
    o.frequency.value = 180 + t * 760;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(now); o.stop(now + dur + 0.02);
  },
  chord() {
    if (!this.on || !this.ctx) return;
    [0, 0.25, 0.5, 0.85].forEach((t, k) => setTimeout(() => { this.last = 0; this.tone(t, 0.5, 0.06); }, k * 90));
  },
};
