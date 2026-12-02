// App shell: routing, intro, command palette, keyboard, sound.
import { ALGOS, SHAPES, ramp, api, fitCanvas, toast, sound, reducedMotion } from "./core.js";
import { Player } from "./player.js";
import { Stage, SPEEDS } from "./stage.js";
import { Arena } from "./arena.js";
import { Lab } from "./lab.js";

const stage = new Stage();
const arena = new Arena();
const lab = new Lab();
const views = { stage, arena, lab };
window.ORDER = views;              // handy in the browser console during a demo
let current = "stage";

// ------------------------------------------------------------------ routing
function route() {
  const name = (location.hash.replace(/^#\/?/, "") || "stage").split("?")[0];
  current = views[name] ? name : "stage";
  for (const v of Object.keys(views)) document.getElementById(`view-${v}`).hidden = v !== current;
  document.querySelectorAll(".tabs a").forEach((a) => { if (a.dataset.route === current) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  stage.visible = current === "stage";
  arena.visible = current === "arena";
  if (current === "arena") arena.show();
  if (current === "lab") lab.show();
  if (current !== "stage") stage.pause();
  if (current !== "arena") arena.pause();
  requestAnimationFrame(moveInk);
}
function moveInk() {
  const a = document.querySelector(`.tabs a[data-route="${current}"]`), ink = document.querySelector(".tab-ink");
  if (!a || !ink) return;
  ink.style.left = `${a.offsetLeft}px`;
  ink.style.width = `${a.offsetWidth}px`;
}
addEventListener("hashchange", route);
addEventListener("resize", moveInk);
route();

// deep links, e.g.  #/stage?algo=heap&view=tree&n=31&seed=4&step=120   or   #/lab?type=sorted&probe=1500
const params = new URLSearchParams(location.hash.split("?")[1] || "");
if (current === "stage") stage.applyParams(params);
if (current === "arena") arena.applyParams(params);
if (current === "lab" && params.get("type")) lab.show().then(() => lab.setType(params.get("type")));
if (current === "lab" && params.get("probe")) {
  const range = document.getElementById("probeRange");
  range.value = params.get("probe");
  range.dispatchEvent(new Event("input"));        // update the label, slider fill and meter, not just the value
  setTimeout(() => lab.probe(), 300);
}

// ------------------------------------------------------------------ intro: a real Quick Sort trace, sorting in the dark
const intro = document.getElementById("intro");
let seen = params.get("intro") === "0";
try { seen = seen || sessionStorage.getItem("order-intro") === "1"; } catch { /* storage unavailable */ }
if (seen) intro.remove(); else runIntro();

function runIntro() {
  const canvas = document.getElementById("introCanvas");
  let player = null, alive = true, acc = 0, last = 0, pauseUntil = 0;
  const fresh = async () => {
    try {
      const n = 96, values = Array.from({ length: n }, () => 5 + Math.floor(Math.random() * 96));
      player = new Player(await api(`/api/trace?algo=quick&values=${values.join(",")}`));
    } catch { player = null; }
  };
  fresh();
  const draw = (now) => {
    if (!alive) return;
    requestAnimationFrame(draw);
    const { ctx, W, H } = fitCanvas(canvas);
    ctx.clearRect(0, 0, W, H);
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    if (!player) return;
    if (now > pauseUntil) {
      acc += (reducedMotion ? 8 : 70) * dt;
      while (acc >= 1) { acc -= 1; if (!player.forward()) { pauseUntil = now + 2200; fresh(); break; } }
    }
    const n = player.n, pad = W * 0.04, slot = (W - 2 * pad) / n, base = H * 0.86, span = player.vmax - player.vmin;
    const e = player.current, hot = new Set();
    if (e && e[0] === "c") { if (e[4][0] === 0) hot.add(e[4][1]); if (e[5][0] === 0) hot.add(e[5][1]); }
    if (e && e[0] === "s") { hot.add(e[4]); hot.add(e[5]); }
    for (let k = 0; k < n; k++) {
      const v = player.value(player.main[k]), t = (v - player.vmin) / span, h = H * 0.62 * (0.12 + 0.88 * t);
      const x = pad + k * slot + slot * 0.15, w = slot * 0.7;
      const g = ctx.createLinearGradient(0, base - h, 0, base);
      g.addColorStop(0, ramp(t, hot.has(k) ? 1 : 0.85)); g.addColorStop(1, ramp(t, 0.05));
      if (hot.has(k)) { ctx.shadowColor = "#ffffff"; ctx.shadowBlur = 30; }
      ctx.fillStyle = g; ctx.fillRect(x, base - h, w, h);
      ctx.shadowBlur = 0;
      ctx.fillStyle = ramp(t, 0.12); ctx.fillRect(x, base + 4, w, h * 0.18);
    }
  };
  requestAnimationFrame(draw);
  const leave = (target) => {
    if (!alive) return;
    alive = false;
    try { sessionStorage.setItem("order-intro", "1"); } catch { /* ignore */ }
    if (target) location.hash = `#/${target}`;
    intro.classList.add("leaving");
    setTimeout(() => intro.remove(), 900);
  };
  intro.addEventListener("click", (ev) => { const b = ev.target.closest("[data-go]"); if (b) leave(b.dataset.go); });
  intro.leave = leave;
}

// ------------------------------------------------------------------ command palette
const pal = document.getElementById("palette"), palInput = document.getElementById("paletteInput"), palList = document.getElementById("paletteList");
let palItems = [], palSel = 0;
const go = (v) => () => { location.hash = `#/${v}`; };
function commands() {
  const C = [
    { t: "Go to Stage", g: "Navigate", k: "", run: go("stage") },
    { t: "Go to Arena", g: "Navigate", k: "", run: go("arena") },
    { t: "Go to Lab", g: "Navigate", k: "", run: go("lab") },
    { t: "Play / pause", g: "Playback", k: "␣", run: () => (current === "arena" ? arena.toggle() : (go("stage")(), stage.toggle())) },
    { t: "Step forward", g: "Playback", k: "→", run: () => { go("stage")(); stage.step(1); } },
    { t: "Step back", g: "Playback", k: "←", run: () => { go("stage")(); stage.step(-1); } },
    { t: "Restart from the beginning", g: "Playback", k: "⇱", run: () => { go("stage")(); stage.seek(-1); } },
    { t: "Jump to the end", g: "Playback", k: "⇲", run: () => { go("stage")(); stage.seek(Infinity); } },
    ...ALGOS.map((a, k) => ({ t: `${a.full}`, g: "Algorithm", k: String(k + 1), run: () => { go("stage")(); stage.setAlgo(a.id); } })),
    ...SHAPES.map((s) => ({ t: `${s.label} data`, g: "Dataset", k: "", run: () => { go("stage")(); stage.setShape(s.id); } })),
    ...[8, 16, 32, 64, 128, 200].map((n) => ({ t: `${n} elements`, g: "Size", k: "", run: () => { go("stage")(); stage.setN(n); } })),
    ...SPEEDS.map(([name], k) => ({ t: `${name} speed`, g: "Speed", k: "", run: () => stage.setSpeed(k) })),
    { t: "Spectrum colours", g: "Lens", k: "C", run: () => stage.setColor("spectrum") },
    { t: "State colours (compare / swap / sorted)", g: "Lens", k: "C", run: () => stage.setColor("states") },
    { t: "Heap tree view", g: "Lens", k: "T", run: () => { go("stage")(); stage.setAlgo("heap"); setTimeout(() => stage.setView("tree"), 0); } },
    { t: "Shuffle a new array", g: "Dataset", k: "S", run: () => (current === "arena" ? arena.shuffle() : stage.shuffle()) },
    { t: sound.on ? "Turn sound off" : "Turn sound on (comparisons become pitch)", g: "Sound", k: "M", run: toggleSound },
    { t: "Start the race", g: "Arena", k: "", run: () => { go("arena")(); setTimeout(() => arena.start(), 400); } },
    { t: "Run the recursion probe", g: "Lab", k: "", run: () => { go("lab")(); setTimeout(() => lab.probe(), 300); } },
  ];
  return C;
}
function openPalette() {
  pal.hidden = false; palInput.value = ""; palSel = 0; renderPalette(); palInput.focus();
}
function closePalette() { pal.hidden = true; }
function renderPalette() {
  const q = palInput.value.toLowerCase().split(/\s+/).filter(Boolean);
  palItems = commands().filter((c) => q.every((w) => `${c.t} ${c.g}`.toLowerCase().includes(w)));
  palSel = Math.min(palSel, Math.max(0, palItems.length - 1));
  palList.innerHTML = palItems.length
    ? palItems.map((c, i) => `<li role="option" data-i="${i}" aria-selected="${i === palSel}"><span class="ic">${c.k || "›"}</span>${c.t}<span class="grp">${c.g}</span></li>`).join("")
    : `<li class="empty">No command matches</li>`;
  palList.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
}
function runPalette(i) { const c = palItems[i]; if (!c) return; closePalette(); c.run(); }
palInput.addEventListener("input", () => { palSel = 0; renderPalette(); });
palList.addEventListener("click", (ev) => { const li = ev.target.closest("li[data-i]"); if (li) runPalette(+li.dataset.i); });
palList.addEventListener("mousemove", (ev) => { const li = ev.target.closest("li[data-i]"); if (li && +li.dataset.i !== palSel) { palSel = +li.dataset.i; renderPalette(); } });
pal.addEventListener("click", (ev) => { if (ev.target === pal) closePalette(); });
document.getElementById("cmdkBtn").addEventListener("click", openPalette);

// ------------------------------------------------------------------ sound
function toggleSound() {
  const on = sound.toggle();
  toast(on ? "Sound on: each comparison plays the pitch of its value" : "Sound off");
}
document.getElementById("soundBtn").addEventListener("click", toggleSound);

// ------------------------------------------------------------------ keyboard
addEventListener("keydown", (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") { ev.preventDefault(); pal.hidden ? openPalette() : closePalette(); return; }
  if (!pal.hidden) {
    if (ev.key === "Escape") closePalette();
    else if (ev.key === "ArrowDown") { palSel = Math.min(palItems.length - 1, palSel + 1); renderPalette(); ev.preventDefault(); }
    else if (ev.key === "ArrowUp") { palSel = Math.max(0, palSel - 1); renderPalette(); ev.preventDefault(); }
    else if (ev.key === "Enter") { runPalette(palSel); ev.preventDefault(); }
    return;
  }
  if (intro.isConnected && intro.leave && !intro.classList.contains("leaving")) {
    if (ev.key === "Enter" || ev.key === " " || ev.key === "Escape") { ev.preventDefault(); intro.leave("stage"); }
    return;
  }
  const tag = (ev.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.key === "m" || ev.key === "M") { toggleSound(); return; }
  const handled = current === "stage" ? stage.key(ev) : current === "arena" ? arena.key(ev) : false;
  if (handled) ev.preventDefault();
});
