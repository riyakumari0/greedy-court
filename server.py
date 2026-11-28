"""Run Greedy on Trial on your computer:   python3 server.py

Then open http://localhost:8090 (it opens automatically).
No installs needed: only the Python standard library.
"""
import argparse
import os
import sys
import threading
import webbrowser
from socketserver import ThreadingMixIn
from wsgiref.simple_server import WSGIRequestHandler, WSGIServer, make_server

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


class ThreadingServer(ThreadingMixIn, WSGIServer):
    daemon_threads = True


class QuietHandler(WSGIRequestHandler):
    def log_message(self, fmt, *args):
        if "/api/" in self.path:
            sys.stderr.write("  %s  %s\n" % (self.command, self.path))


def main():
    parser = argparse.ArgumentParser(description="Greedy on Trial")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8090)))
    parser.add_argument("--no-browser", action="store_true", help="don't open the browser")
    args = parser.parse_args()

    from court.webapp import app

    httpd = None
    for port in range(args.port, args.port + 20):
        try:
            httpd = make_server("127.0.0.1", port, app, server_class=ThreadingServer, handler_class=QuietHandler)
            break
        except OSError:
            continue
    if httpd is None:
        sys.exit(f"Ports {args.port}-{args.port + 19} are all busy.")
    url = f"http://localhost:{port}"
    print("\n  THE DAILY OPTIMUM  -  Greedy on Trial")
    print(f"  Open {url}    (Ctrl+C to stop)\n")
    if not args.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  Court adjourned.")


if __name__ == "__main__":
    main()
