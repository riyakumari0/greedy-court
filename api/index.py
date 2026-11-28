"""Vercel entry point. Vercel runs this WSGI `app` for every /api/* request."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from court.webapp import app  # noqa: E402,F401
