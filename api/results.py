# Vercel serverless function for /api/results.
# It uses the same request handler as the local server (gui_visualizer.py), so the website runs the same code.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from gui_visualizer import Handler as handler  # noqa: E402,F401
