# ORDER, a sorting observatory

ORDER animates six classic sorting algorithms by running their **real Python code** step by step: Insertion, Bubble,
Selection, Merge, Quick and Heap Sort. It was made as the bonus GUI for a Design and Analysis of Algorithms
assignment.

## How it works

The page never re-implements the algorithms. `gui_visualizer.py` imports `sorting_algorithms.py` unchanged and runs
each function on an instrumented list:

* every element is wrapped in an object whose `<`, `<=`, `>` and `>=` report the comparison;
* the list (a subclass of `list`) reports every read, write and slice copy;
* each report becomes an event in a trace, together with the line of `sorting_algorithms.py` that was executing
  (found with `sys._getframe`), its local variables and the recursion depth.

The browser replays that trace. So every comparison, swap and write on screen is exactly what the Python code did, and
stepping backwards just moves a cursor back through the trace.

## What's in it

* **Stage:** one algorithm in detail. You choose the array (size 4–200; random, sorted, reversed, nearly sorted, few
  unique, mountain, or your own numbers). It shows comparison arcs, swaps, Insertion Sort's lifted key, Merge Sort's
  buffers, Quick Sort's pivot zones and a heap tree view. Next to it are the source with the live line highlighted, a
  per-line heat map, the locals, and counters compared with n(n−1)/2 and n·log₂n.
* **Playback:** play/pause, step forward and back, a timeline you can drag, and five speeds.
* **Arena:** all six algorithms race on the same array.
* **Lab:** the benchmark results (100 to 100,000 elements) as an interactive log-log chart, the ×10 growth matrix,
  a runtime predictor, and a live probe that runs the real `quick_sort` on sorted input to reproduce Python's
  `RecursionError`.
* **Keyboard:** Space play · ← → step · 1–6 algorithm · S shuffle · C colours · T heap tree · M sound · Ctrl+K command
  palette.
* **Links:** the address restores a state, e.g. `#/stage?algo=heap&view=tree&n=31&seed=4&step=120`.

## Run it locally

Python 3.10 or newer, standard library only:

```
python gui_visualizer.py
```

It starts a local server and opens `http://127.0.0.1:8765/` (`--port 9000` to change the port, `--no-browser` to open
it yourself).

## Deploy on Vercel

The repository deploys as it is: import it at <https://vercel.com/new> and keep the default settings.

* `gui/` is served as static files (`vercel.json` sets it as the output directory).
* `api/trace.py`, `race.py`, `source.py`, `results.py` and `probe.py` are Python serverless functions. Each one reuses
  `gui_visualizer.Handler`, so the website runs the same code as the local server.

## Files

| Path | What it is |
|---|---|
| `sorting_algorithms.py` | The six algorithms (CLRS style), unchanged from the assignment |
| `gui_visualizer.py` | Tracing engine and local web server / API |
| `gui/` | The web page (HTML, CSS, ES modules, canvas drawing) |
| `api/` | Vercel serverless functions for the API |
| `results/` | Benchmark tables and run log shown in the Lab |
| `sync.py` | Copies the latest GUI from the assignment project into this repo (author's machine only) |
