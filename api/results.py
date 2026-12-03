# Vercel serverless function for /api/results.
# It uses the same request handler as the local server (gui_visualizer.py), so the website runs the same code.
# Vercel only treats a file in api/ as a function if the file itself defines a class named "handler".
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from gui_visualizer import Handler  # noqa: E402


class handler(Handler, BaseHTTPRequestHandler):
    pass
