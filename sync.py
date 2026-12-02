"""Copy the current GUI and code from the assignment project into this repo folder (only useful on the
machine that has the assignment project one level up).

Run this before every deploy, so the website matches the project:
    python sync.py
    git commit -am "Update" && git push      (Vercel redeploys on push)

What it copies (nothing else from the project is uploaded):
    ../gui/                   -> gui/             (the web page, served as static files)
    ../gui_visualizer.py      -> gui_visualizer.py (the API, used by api/*.py)
    ../sorting_algorithms.py  -> sorting_algorithms.py (the real algorithms)
    ../results/ (tables, run log, machine info) -> results/  (for the Lab)
"""
import os
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(HERE)
RESULT_FILES = ["main_table_random.csv", "main_table_sorted.csv", "main_table_reverse.csv",
                "quick_raised_limit_table_sorted.csv", "quick_raised_limit_table_reverse.csv",
                "main_raw_runs.csv", "machine_info.txt", "benchmark_log_main.txt"]


def main():
    web = os.path.join(HERE, "gui")
    if os.path.isdir(web):
        shutil.rmtree(web)
    shutil.copytree(os.path.join(PROJECT, "gui"), web)
    for name in ("gui_visualizer.py", "sorting_algorithms.py"):
        shutil.copy2(os.path.join(PROJECT, name), os.path.join(HERE, name))
    os.makedirs(os.path.join(HERE, "results"), exist_ok=True)
    for name in RESULT_FILES:
        shutil.copy2(os.path.join(PROJECT, "results", name), os.path.join(HERE, "results", name))
    print("Synced gui/, gui_visualizer.py, sorting_algorithms.py and", len(RESULT_FILES), "result files.")


if __name__ == "__main__":
    main()
