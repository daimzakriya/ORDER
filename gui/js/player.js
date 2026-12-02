// Replays a trace recorded from the real Python code, forwards and backwards.
//
// Event layouts (from gui_visualizer.py):
//   c: ["c", line, depth, func, locA, locB, op, result, locals, reads]
//   s: ["s", line, depth, func, i, j, locals, reads]
//   w: ["w", line, depth, func, k, uid, value, oldUid, oldValue, src, locals, reads]
//   a: ["a", line, depth, func, buf, name, start, uids, values, locals, reads]
//   d: ["d", 0, 0, "", verified]
// A location is [buffer, index] (buffer 0 = the array, >0 = a merge buffer) or [-1, value] (lifted out).

const LOCALS_AT = { c: 8, s: 6, w: 10, a: 9 };
export const localsOf = (e) => (e && LOCALS_AT[e[0]] !== undefined ? e[LOCALS_AT[e[0]]] : {});

export class Player {
  constructor(trace) {
    this.trace = trace;
    this.algo = trace.algo;
    this.values = trace.values;                 // value of uid k = values[k]
    this.n = trace.values.length;
    this.events = trace.events;
    this.E = this.events.length;
    this.main = Array.from({ length: this.n }, (_, k) => k);
    this.aux = new Map();
    this.cursor = -1;
    this.lineCount = new Map();
    this.vmin = Math.min(0, ...this.values);
    this.vmax = Math.max(1, ...this.values);
    this.#precompute();
  }

  #precompute() {
    const E = this.E;
    this.cmp = new Int32Array(E); this.swp = new Int32Array(E); this.wrt = new Int32Array(E);
    this.rds = new Int32Array(E); this.maxDepth = new Int32Array(E);
    this.lastTouch = new Int32Array(this.n).fill(-1);
    let c = 0, s = 0, w = 0, r = 0, md = 0;
    const touch = (k, e) => { if (k >= 0 && k < this.n) this.lastTouch[k] = e; };
    this.events.forEach((ev, e) => {
      const t = ev[0];
      if (t === "c") { c++; r += ev[9]; if (ev[4][0] === 0) touch(ev[4][1], e); if (ev[5][0] === 0) touch(ev[5][1], e); }
      else if (t === "s") { s++; r += ev[7]; touch(ev[4], e); touch(ev[5], e); }
      else if (t === "w") { w++; r += ev[11]; touch(ev[4], e); }
      else if (t === "a") { r += ev[10]; }
      md = Math.max(md, ev[2] || 0);
      this.cmp[e] = c; this.swp[e] = s; this.wrt[e] = w; this.rds[e] = r; this.maxDepth[e] = md;
    });
    // density buckets for the timeline
    const B = Math.min(720, Math.max(1, E));
    this.buckets = Array.from({ length: B }, () => [0, 0, 0]);
    this.events.forEach((ev, e) => {
      const b = Math.min(B - 1, Math.floor((e / E) * B));
      if (ev[0] === "c") this.buckets[b][0]++;
      else if (ev[0] === "s") this.buckets[b][1]++;
      else if (ev[0] === "w" || ev[0] === "a") this.buckets[b][2]++;
    });
    this.bucketMax = Math.max(1, ...this.buckets.map((x) => x[0] + x[1] + x[2]));
  }

  get current() { return this.cursor >= 0 ? this.events[this.cursor] : null; }
  get done() { return this.cursor === this.E - 1; }
  get last() { return this.E - 1; }
  value(uid) { return this.values[uid]; }
  counts() {
    const k = this.cursor;
    if (k < 0) return { cmp: 0, swp: 0, wrt: 0, rds: 0, depth: 0, maxDepth: 0 };
    return { cmp: this.cmp[k], swp: this.swp[k], wrt: this.wrt[k], rds: this.rds[k], depth: this.events[k][2] || 0, maxDepth: this.maxDepth[k] };
  }
  settled(k) { return this.cursor >= 0 && this.cursor >= this.lastTouch[k]; }

  forward() {
    if (this.cursor >= this.E - 1) return false;
    const e = this.events[++this.cursor];
    switch (e[0]) {
      case "s": { const m = this.main, t = m[e[4]]; m[e[4]] = m[e[5]]; m[e[5]] = t; break; }
      case "w": this.main[e[4]] = e[5]; break;
      case "a": this.aux.set(e[4], { buf: e[4], name: e[5], start: e[6], uids: e[7], values: e[8] }); break;
    }
    if (e[1]) this.lineCount.set(e[1], (this.lineCount.get(e[1]) || 0) + 1);
    return true;
  }

  backward() {
    if (this.cursor < 0) return false;
    const e = this.events[this.cursor--];
    switch (e[0]) {
      case "s": { const m = this.main, t = m[e[4]]; m[e[4]] = m[e[5]]; m[e[5]] = t; break; }
      case "w": this.main[e[4]] = e[7]; break;
      case "a": this.aux.delete(e[4]); break;
    }
    if (e[1]) this.lineCount.set(e[1], this.lineCount.get(e[1]) - 1);
    return true;
  }

  seek(target) {
    target = Math.max(-1, Math.min(this.E - 1, Math.round(target)));
    while (this.cursor < target) this.forward();
    while (this.cursor > target) this.backward();
  }

  // the merge buffers (L, R) of the merge that is running right now
  activeAux() {
    const e = this.current;
    if (!e || e[3] !== "merge") return null;
    const bufs = [...this.aux.values()].reverse();
    const L = bufs.find((b) => b.name === "L");
    const R = bufs.find((b) => b.name === "R");
    return L ? { L, R: R && R.buf > L.buf ? R : null } : null;   // R must belong to this merge
  }
}
