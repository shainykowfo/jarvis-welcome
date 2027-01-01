"""The window talks to the listener here: 127.0.0.1 only, random port, a token from a file in the user's own profile."""
import http.server, json, os, secrets, threading, time
from .paths import CONTROL, save

seen = [0.]                                                       # when the window last asked for the state


def window_open(): return time.time() - seen[0] < 2.5


def serve(state, command):
    token = secrets.token_urlsafe(24)

    class H(http.server.BaseHTTPRequestHandler):
        def reply(self, o, code=200):
            b = json.dumps(o, ensure_ascii=False).encode(); self.send_response(code); self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
        def allowed(self):
            if secrets.compare_digest(self.headers.get("X-Token", ""), token): return True
            self.reply({"error": "token"}, 403); return False
        def do_GET(self):
            if not self.allowed(): return
            if self.path != "/peek": seen[0] = time.time()       # the menu bar icon looks too, but nobody is at the window then
            self.reply(state())
        def do_POST(self):
            if not self.allowed(): return
            try: r = command(json.loads(self.rfile.read(min(20000, int(self.headers.get("Content-Length", 0))))))
            except Exception as e: return self.reply({"error": str(e)[:200]}, 400)
            self.reply(r if isinstance(r, dict) else {"ok": r is not False})
        def log_message(self, *a): pass

    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start(); save(CONTROL, {"port": s.server_address[1], "token": token, "pid": os.getpid()}); return s
