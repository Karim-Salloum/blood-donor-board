"""The local server: python tools/serve.py, then open http://localhost:8080

Like "python -m http.server 8080", but it tells the browser to keep no copies, so a
refresh always shows the files as they are now.
"""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Server(ThreadingHTTPServer):
    request_queue_size = 64  # the app loads about 40 files at once; with the usual 5, some are refused


if __name__ == "__main__":
    print("Open http://localhost:8080 (press Ctrl+C to stop)")
    handler = partial(NoCache, directory=Path(__file__).resolve().parent.parent)
    Server(("127.0.0.1", 8080), handler).serve_forever()
