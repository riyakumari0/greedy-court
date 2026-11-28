"""WSGI app: JSON API + static files. Runs locally (server.py) and on Vercel (api/index.py).

  GET  /api/docket                               -> list of cases
  POST /api/trial {case, expr, order, coins, seed} -> verdict + evidence
"""
from __future__ import annotations

import json
import mimetypes
import os

from .trial import TrialError, docket, run

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
REASONS = {200: "OK", 400: "Bad Request", 404: "Not Found", 405: "Method Not Allowed", 413: "Too Large"}


def _send(start_response, status, body, ctype, cache="no-store"):
    start_response(f"{status} {REASONS.get(status, 'OK')}",
                   [("Content-Type", ctype), ("Content-Length", str(len(body))), ("Cache-Control", cache)])
    return [body]


def _json(start_response, status, payload):
    return _send(start_response, status, json.dumps(payload).encode("utf-8"), "application/json; charset=utf-8")


def _body(environ):
    try:
        length = int(environ.get("CONTENT_LENGTH") or 0)
    except ValueError:
        length = 0
    if length > 20_000:
        raise TrialError("Request too large.")
    raw = environ["wsgi.input"].read(length) if length else b"{}"
    try:
        data = json.loads(raw or b"{}")
    except ValueError:
        raise TrialError("Body must be JSON.")
    if not isinstance(data, dict):
        raise TrialError("Body must be a JSON object.")
    return data


def _static(path, start_response):
    rel = path.lstrip("/") or "index.html"
    full = os.path.realpath(os.path.join(PUBLIC, rel))
    if not full.startswith(os.path.realpath(PUBLIC) + os.sep) or not os.path.isfile(full):
        return _json(start_response, 404, {"error": "Not found"})
    with open(full, "rb") as f:
        body = f.read()
    ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
    if ctype.startswith("text/") or ctype.endswith("javascript"):
        ctype += "; charset=utf-8"
    return _send(start_response, 200, body, ctype, "no-cache")


def app(environ, start_response):
    path = environ.get("PATH_INFO", "/")
    method = environ.get("REQUEST_METHOD", "GET")
    if not path.startswith("/api/"):
        return _static(path, start_response)
    route = path[len("/api/"):].strip("/")
    try:
        if route == "docket" and method == "GET":
            return _json(start_response, 200, {"cases": docket()})
        if route == "trial":
            if method != "POST":
                return _json(start_response, 405, {"error": "Use POST."})
            data = _body(environ)
            seed = data.get("seed")
            seed = int(seed) if isinstance(seed, int) and 0 <= seed < (1 << 31) else None
            result = run(str(data.get("case", "")), expr=str(data.get("expr", "")),
                         order=str(data.get("order", "desc")), coins=data.get("coins"), seed=seed)
            return _json(start_response, 200, result)
        return _json(start_response, 404, {"error": "No such route."})
    except TrialError as e:
        return _json(start_response, 400, {"error": str(e)})
