"""
gui_visualizer.py  -  Bonus: "ORDER", a sorting observatory that animates the six sorts
=====================================================================================

Run:   python gui_visualizer.py        (standard library only; opens your web browser)
       python gui_visualizer.py --port 9000 --no-browser

This file is a small local web server (http://127.0.0.1:8765/). The page itself
(gui/index.html, gui/styles.css, gui/js/*.js) draws everything in the browser;
Python does the real work. Press Ctrl+C in the terminal to stop it.

Sections
--------
* Stage: one algorithm in detail. Bars (colour = value, or the classic state
  colours), comparison arcs, swaps, Insertion Sort's key, Merge Sort's L/R
  buffers, Quick Sort's pivot and zones, a Heap Sort tree view, the source
  code with the executing line highlighted, live locals, counters vs. theory,
  recursion depth, and a timeline you can scrub forwards AND backwards.
* Arena: all six algorithms race on the same array.
* Lab: our real benchmark results from results/ as an interactive log-log
  chart, the x10 growth matrix, a power-law predictor, and a live probe that
  runs the real quick_sort on sorted input to reproduce the RecursionError.

Keyboard: Space play/pause, Left/Right step, Home/End, 1-6 algorithm,
S shuffle, C colour mode, T heap tree, M sound, Ctrl+K command palette.

How it works
------------
The GUI does NOT contain its own copy of the algorithms. It runs the real
functions from sorting_algorithms.py, unchanged, on an *instrumented* list.
Every element is wrapped in a small object (Item) whose comparison operators
report back, and the list (TList) reports every read, write and slice copy.
The Recorder turns these into a trace of events (compare, swap, write, buffer
copy), each with the line of sorting_algorithms.py that was executing and its
local variables. The browser replays the trace; every event can be undone (a
swap by swapping again, a write by restoring the old value), which is what
makes stepping backwards and dragging the timeline possible. When the trace
ends, is_sorted is checked and shown.
"""

import argparse
import ast
import csv
import gzip
import inspect
import json
import os
import random
import subprocess
import sys
import textwrap
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

PROJECT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(PROJECT, "gui")
RESULTS = os.path.join(PROJECT, "results")
sys.path.insert(0, PROJECT)

import sorting_algorithms as SA  # noqa: E402  (the real, unmodified project code)

ALGOS = {
    "insertion": dict(name="Insertion", entry=SA.insertion_sort, funcs=[SA.insertion_sort]),
    "bubble": dict(name="Bubble", entry=SA.bubble_sort, funcs=[SA.bubble_sort]),
    "selection": dict(name="Selection", entry=SA.selection_sort, funcs=[SA.selection_sort]),
    "merge": dict(name="Merge", entry=SA.merge_sort, funcs=[SA.merge_sort, SA.merge]),
    "quick": dict(name="Quick", entry=SA.quick_sort, funcs=[SA.quick_sort, SA.partition]),
    "heap": dict(name="Heap", entry=SA.heap_sort, funcs=[SA.heap_sort, SA.build_max_heap, SA.max_heapify]),
}
SA_CODES = {f.__code__ for a in ALGOS.values() for f in a["funcs"]}
MAX_SINGLE, MAX_RACE = 200, 150


# =============================================================================
# Instrumentation
# =============================================================================
class Item:
    """One array element. Comparing two Items tells the recorder about it."""
    __slots__ = ("v", "uid", "rec")

    def __init__(self, v, uid, rec):
        self.v, self.uid, self.rec = v, uid, rec

    def __lt__(self, other):
        r = self.v < other.v
        self.rec.compare(self, other, "<", r)
        return r

    def __le__(self, other):
        r = self.v <= other.v
        self.rec.compare(self, other, "≤", r)
        return r

    def __gt__(self, other):
        r = self.v > other.v
        self.rec.compare(self, other, ">", r)
        return r

    def __ge__(self, other):
        r = self.v >= other.v
        self.rec.compare(self, other, "≥", r)
        return r


class TList(list):
    """A list that reports every read, write and slice copy to the recorder."""

    def __init__(self, items, rec, buf):
        super().__init__(items)
        self.rec, self.buf = rec, buf

    def __getitem__(self, k):
        if isinstance(k, slice):
            start = k.indices(len(self))[0]
            return self.rec.copy_out(start, list.__getitem__(self, k))
        item = list.__getitem__(self, k)
        self.rec.read(self.buf, k if k >= 0 else k + len(self), item)
        return item

    def __setitem__(self, k, item):
        k = k if k >= 0 else k + len(self)
        old = list.__getitem__(self, k)
        list.__setitem__(self, k, item)
        self.rec.write(self.buf, k, item, old)


class Recorder:
    """Builds the event trace while the real algorithm runs."""

    def __init__(self, values):
        self.items = [Item(v, k, self) for k, v in enumerate(values)]
        self.main = TList(self.items, self, 0)
        self.mirror = {0: [it.uid for it in self.items]}   # buffer -> uids by index
        self.in_main = {it.uid: 1 for it in self.items}     # uid -> how many slots hold it
        self.last_read = {}                                 # uid -> (buffer, index)
        self.events = []
        self.reads = 0
        self.next_buf = 1
        self.aux_frame = None
        self.aux_count = 0
        self.depths = {}                                    # frame -> recursion depth (frames of sorting_algorithms.py)

    # -- where are we in sorting_algorithms.py?
    def context(self):
        inner = sys._getframe(2)
        while inner is not None and inner.f_code not in SA_CODES:
            inner = inner.f_back
        if inner is None:
            return 0, 0, "", {}, None
        depth = self.depth_of(inner)
        loc = {}
        for name, val in inner.f_locals.items():
            if isinstance(val, bool):
                loc[name] = val
            elif isinstance(val, int):
                loc[name] = val
            elif isinstance(val, Item):
                loc[name] = ["item", val.v, 0 if self.in_main.get(val.uid) else 1]
        return inner.f_lineno, depth, inner.f_code.co_name, loc, inner

    def depth_of(self, frame):
        """How many calls into sorting_algorithms.py are on the stack. Each frame's depth is cached, so a new event
        only walks up to the nearest frame seen before instead of the whole stack (Quick Sort on sorted input
        recurses n deep, and walking the full stack for every event made tracing it O(n) slower)."""
        new, f = [], frame
        while f is not None and f not in self.depths:
            if f.f_code in SA_CODES:
                new.append(f)
            f = f.f_back
        d = self.depths[f] if f is not None else 0
        for g in reversed(new):
            d += 1
            self.depths[g] = d
        return self.depths[frame]

    def locate(self, item):
        where = self.last_read.get(item.uid)
        if where and self.mirror[where[0]][where[1]] == item.uid:
            return [where[0], where[1]]
        return [-1, item.v]                                  # lifted out of the array

    def take_reads(self):
        r, self.reads = self.reads, 0
        return r

    # -- callbacks from Item / TList
    def read(self, buf, k, item):
        self.reads += 1
        self.last_read[item.uid] = (buf, k)

    def compare(self, a, b, op, result):
        line, depth, func, loc, _ = self.context()
        self.events.append(["c", line, depth, func, self.locate(a), self.locate(b), op, int(result),
                            loc, self.take_reads()])

    def write(self, buf, k, item, old):
        line, depth, func, loc, _ = self.context()
        src = self.locate(item)
        self.events.append(["w", line, depth, func, k, item.uid, item.v, old.uid, old.v, src, loc,
                            self.take_reads()])
        self.mirror[buf][k] = item.uid
        self.in_main[item.uid] = self.in_main.get(item.uid, 0) + 1
        self.in_main[old.uid] -= 1

    def copy_out(self, start, items):
        line, depth, func, loc, frame = self.context()
        if frame is not self.aux_frame:
            self.aux_frame, self.aux_count = frame, 0
        name = "L" if self.aux_count == 0 else "R"
        self.aux_count += 1
        buf, self.next_buf = self.next_buf, self.next_buf + 1
        self.mirror[buf] = [it.uid for it in items]
        self.events.append(["a", line, depth, func, buf, name, start, [it.uid for it in items],
                            [it.v for it in items], loc, self.take_reads() + len(items)])
        return TList(items, self, buf)


def group_swaps(events):
    """Two writes that exchange two elements become one 'swap' event."""
    out, k = [], 0
    while k < len(events):
        e = events[k]
        if e[0] == "w" and k + 1 < len(events) and events[k + 1][0] == "w":
            f = events[k + 1]
            # e: A[a] <- y (was x); f: A[b] <- x (was y), both from the same line,
            # i.e. the tuple assignment  A[a], A[b] = A[b], A[a]
            if e[1] == f[1] and e[7] == f[5] and f[7] == e[5]:
                out.append(["s", e[1], e[2], e[3], e[4], f[4], f[10], e[11] + f[11]])
                k += 2
                continue
        out.append(e)
        k += 1
    return out


def trace(algo, values):
    spec = ALGOS[algo]
    rec = Recorder(values)
    spec["entry"](rec.main)                      # <-- the real function from sorting_algorithms.py
    result = [list.__getitem__(rec.main, k).v for k in range(len(values))]
    events = group_swaps(rec.events)
    events.append(["d", 0, 0, "", SA.is_sorted(result)])
    return dict(algo=algo, name=spec["name"], values=values, events=events,
                verified=SA.is_sorted(result), final=result)


def source(algo):
    """The real source of the functions this algorithm uses, with line numbers."""
    out = []
    for fn in ALGOS[algo]["funcs"]:
        lines, start = inspect.getsourcelines(fn)
        tree = ast.parse(textwrap.dedent("".join(lines)))
        body = tree.body[0].body
        doc = set()
        if body and isinstance(body[0], ast.Expr) and isinstance(getattr(body[0], "value", None), ast.Constant) \
                and isinstance(body[0].value.value, str):
            doc = set(range(body[0].lineno, body[0].end_lineno + 1))
        for k, text in enumerate(lines, 1):
            out.append(dict(no=start + k - 1, text=text.rstrip("\n"), doc=k in doc, func=fn.__name__))
        out.append(dict(no=None, text="", doc=False, func=None))
    return dict(file="sorting_algorithms.py", lines=out[:-1])


# =============================================================================
# Benchmark results (read only)
# =============================================================================
def read_table(name):
    path = os.path.join(RESULTS, name)
    if not os.path.exists(path):
        return None
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def results():
    data = dict(tables={}, quick_raised={}, machine={}, runs={}, minutes=None)
    for t in ("random", "sorted", "reverse"):
        data["tables"][t] = read_table(f"main_table_{t}.csv")
        if t != "random":
            data["quick_raised"][t] = read_table(f"quick_raised_limit_table_{t}.csv")
    mi = os.path.join(RESULTS, "machine_info.txt")
    if os.path.exists(mi):
        for line in open(mi):
            if ":" in line:
                k, v = line.split(":", 1)
                data["machine"][k.strip()] = v.strip()
    raw = read_table("main_raw_runs.csv") or []
    ok = [r for r in raw if r["status"] == "OK"]
    data["runs"] = dict(total=len(raw), ok=len(ok),
                        verified=sum(1 for r in ok if r["is_sorted"] == "True" and r["same_elements"] == "True"),
                        dnf=sum(1 for r in raw if r["status"] == "DNF"),
                        crash=sum(1 for r in raw if r["status"] == "CRASH"))
    log = os.path.join(RESULTS, "benchmark_log_main.txt")
    if os.path.exists(log):
        for line in open(log, encoding="utf8", errors="ignore"):
            if line.startswith("Finished in"):
                data["minutes"] = float(line.split()[2])
    return data


PROBE = r"""
import json, sys, time
sys.path.insert(0, sys.argv[1])
from sorting_algorithms import quick_sort
n = int(sys.argv[2])
A = list(range(n))
t = time.perf_counter()
try:
    quick_sort(A)
    print(json.dumps({"status": "ok", "ms": (time.perf_counter() - t) * 1000, "limit": sys.getrecursionlimit()}))
except RecursionError as e:
    print(json.dumps({"status": "RecursionError", "message": str(e), "limit": sys.getrecursionlimit()}))
"""


def probe(n):
    """Run the REAL quick_sort on sorted input in a fresh Python process."""
    proc = subprocess.run([sys.executable, "-c", PROBE, PROJECT, str(n)], capture_output=True, text=True,
                          timeout=60)
    try:
        out = json.loads(proc.stdout.strip().splitlines()[-1])
    except Exception:
        out = {"status": "error", "message": (proc.stderr or proc.stdout)[-300:]}
    out["n"] = n
    return out


# =============================================================================
# HTTP server
# =============================================================================
def parse_values(qs, limit):
    if "values" in qs:
        values = [int(x) for x in qs["values"][0].replace(",", " ").split()]
    else:
        n = int(qs.get("n", ["32"])[0])
        values = [random.randint(5, 100) for _ in range(n)]
    if not 1 <= len(values) <= limit:
        raise ValueError(f"between 1 and {limit} values please")
    return values


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".css": "text/css", ".html": "text/html",
                      ".svg": "image/svg+xml", ".json": "application/json"}

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=WEB, **kw)

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, obj, status=200):
        body = json.dumps(obj, separators=(",", ":")).encode()
        gz = "gzip" in self.headers.get("Accept-Encoding", "") and len(body) > 2048
        if gz:
            body = gzip.compress(body, 5)
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        if gz:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        if not url.path.startswith("/api/"):
            return super().do_GET()
        qs = parse_qs(url.query)
        try:
            if url.path == "/api/trace":
                algo = qs["algo"][0]
                self.send_json(trace(algo, parse_values(qs, MAX_SINGLE)))
            elif url.path == "/api/race":
                values = parse_values(qs, MAX_RACE)
                self.send_json({a: trace(a, values) for a in ALGOS})
            elif url.path == "/api/source":
                self.send_json(source(qs["algo"][0]))
            elif url.path == "/api/results":
                self.send_json(results())
            elif url.path == "/api/probe":
                self.send_json(probe(max(10, min(5000, int(qs["n"][0])))))
            else:
                self.send_json({"error": "unknown endpoint"}, 404)
        except Exception as exc:  # report problems to the page instead of crashing the server
            self.send_json({"error": f"{type(exc).__name__}: {exc}"}, 400)


def main():
    ap = argparse.ArgumentParser(description="ORDER - sorting observatory (bonus GUI)")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-browser", action="store_true")
    args = ap.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    url = f"http://127.0.0.1:{server.server_address[1]}/"
    print(f"ORDER is running at {url}   (Ctrl+C to stop)")
    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
