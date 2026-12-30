"""Jarvis Welcome listener: hears two claps and the phrase, wakes the screens, runs the scene. Lives in the tray.
python -m jarvis.main            listen
python -m jarvis.main --window   listen and open the window"""
import ctypes, datetime as dt, json, logging, logging.handlers, os, pathlib, queue, subprocess, sys, threading, time, urllib.request, winreg, winsound
from ctypes import wintypes as w
from . import brain, calls, control, models, screens
from .config import CFG, change, t
from .paths import ASSETS, CONTROL, FROZEN, ROOT, RUN, SESSION, app_command, load, save, version

lg = logging.getLogger("jarvis"); lg.setLevel(logging.INFO)
_h = logging.handlers.RotatingFileHandler(RUN / "jarvis.log", maxBytes=300_000, backupCount=1, encoding="utf8"); _h.setFormatter(logging.Formatter("%(asctime)s %(message)s", "%d.%m %H:%M:%S")); lg.addHandler(_h)
def log(*a): lg.info(" ".join(map(str, a)))
u, k = ctypes.WinDLL("user32"), ctypes.WinDLL("kernel32", use_last_error=True)
NOWIN = 0x08000000


# ── the computer ───────────────────────────────────────────────────────────────────────────────
class LII(ctypes.Structure): _fields_ = [("cb", w.UINT), ("t", w.DWORD)]
def idle_min():
    i = LII(8, 0); u.GetLastInputInfo(ctypes.byref(i)); return ((k.GetTickCount() - i.t) & 0xFFFFFFFF) // 60000
def locked():
    u.OpenInputDesktop.restype = w.HANDLE; d = u.OpenInputDesktop(0, False, 1)
    if not d: return True
    b = ctypes.create_unicode_buffer(64); n = w.DWORD(); u.GetUserObjectInformationW(w.HANDLE(d), 2, b, 128, ctypes.byref(n)); u.CloseDesktop(w.HANDLE(d)); return b.value.lower() != "default"


RUNKEY, RUNNAME = r"Software\Microsoft\Windows\CurrentVersion\Run", "Jarvis Welcome"
def autostart(on=None):
    """Start with Windows: read, or switch on and off."""
    with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, RUNKEY, 0, winreg.KEY_READ | winreg.KEY_WRITE) as key:
        if on is None:
            try: winreg.QueryValueEx(key, RUNNAME); return True
            except OSError: return False
        if on: winreg.SetValueEx(key, RUNNAME, 0, winreg.REG_SZ, f'"{sys.executable}"' if FROZEN else f'"{pathlib.Path(sys.executable).with_name("pythonw.exe")}" "{ROOT / "listen.pyw"}"')
        else:
            try: winreg.DeleteValue(key, RUNNAME)
            except OSError: pass
    return on


def electron(*args): return subprocess.Popen([*app_command(), *args], env={a: b for a, b in os.environ.items() if a != "ELECTRON_RUN_AS_NODE"}, creationflags=NOWIN, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def kill(p):
    if p and p.poll() is None: subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True, creationflags=NOWIN)
def window(): electron("--window")


# ── the scene ──────────────────────────────────────────────────────────────────────────────────
busy = threading.Event()
class Stage:
    """The scene waits hidden with its shaders compiled, so it appears at once. It is started by the two claps, by the open window, while
    everyone is away from the computer, or always, if the user wants that. Otherwise it is closed and takes no memory."""
    def __init__(self): self.p = None; self.born = 0.; self.next = 0.; self.bad = 0; self.called = 0.; self.lock = threading.Lock()
    def phase(self): return load(SESSION / "scene.json", {}).get("phase")
    def alive(self): return self.p is not None and self.p.poll() is None
    def start(self):
        for n in ("go", "session", "scene", "stop", "stats"): (SESSION / (n + ".json")).unlink(missing_ok=True)
        self.born = time.time(); self.p = electron(f"--session={SESSION}", f"--parent={os.getpid()}", "--standby", *([f"--yt={json.dumps(CFG['youtube'])}"] if CFG["youtube"] and CFG["music"] else []))
    def drop(self):
        with self.lock:
            if not busy.is_set(): kill(self.p)
    def claps(self): self.called = time.time(); threading.Thread(target=self.keep, daemon=True).start()
    def wanted(self):
        if CFG["always_ready"] or control.window_open() or time.time() - self.called < 45: return True
        return idle_min() >= 3 and not locked() or screens.off()
    def keep(self):
        with self.lock:
            now = time.time()
            if busy.is_set() or ear.paused: return
            if not self.wanted():
                if self.alive() and now - self.born > 60: kill(self.p)
                return
            if self.alive():
                if self.phase() == "ready": self.bad = 0
                elif now - self.born > 30: self.bad += 1; self.next = now + min(900, 15 * 2 ** self.bad); log("the scene did not get ready, restarting", self.bad); kill(self.p)
            elif now >= self.next and brain.memory().avail >> 20 > 700: self.next = now + 5; self.start()
    def show(self, data):
        with self.lock:
            hot = self.alive() and self.phase() == "ready"
            if not self.alive(): self.start()
            save(SESSION / "session.json", data); save(SESSION / "go.json", {"go": 1})
        since = t0 = time.time(); tries = 0
        while (ph := self.phase()) in (None, "ready", "done") and time.time() - t0 < 18:       # "done" before the show: the set of monitors has changed
            if tries < 3 and (not self.alive() or ph == "done" or time.time() - since > (2.5 if hot and not tries else 10)):
                tries += 1; since = time.time(); log("the scene did not answer, starting again"); kill(self.p); self.start(); save(SESSION / "session.json", data); save(SESSION / "go.json", {"go": 1})
            time.sleep(.03)
        return hot
stage = Stage()


def chime(): winsound.PlaySound(str(ASSETS / "chime.wav"), winsound.SND_FILENAME | winsound.SND_ASYNC)
def say(clip):
    if not clip or not clip["file"]: return
    import sounddevice as sd, soundfile as sf
    x, sr = sf.read(clip["file"]); sd.play(x, sr); sd.wait()


def scene(sound=True):
    if busy.is_set(): return
    busy.set(); t0 = time.time()
    try:
        away = idle_min()
        if screens.off():                                         # light first: sound and screens wake up together
            if sound and not locked(): chime()
            screens.wake(log=log); screens.settle(1.8)
        elif sound and not locked(): chime()
        if locked():
            log("the screen is locked, waiting"); say(brain.clip(brain.lines().get("special", {}).get("locked")))
            while locked():
                if time.time() - t0 > 150: return
                time.sleep(.4)
            time.sleep(.8); t0 = time.time()
        screens.wake(); now = dt.datetime.now(); st = load(brain.STATE, {}); day = now.date().isoformat(); st["today"] = {day: st.get("today", {}).get(day, 0)}
        data = brain.compose(now, away, st); st["today"][day] += 1; save(brain.STATE, st)
        hot = stage.show(data); p = stage.p; log(f"scene on screen after {time.time() - t0:.2f} s ({'ready' if hot else 'cold start'})"); end = 0.
        while p.poll() is None and time.time() - t0 < 130:
            if stage.phase() == "done": end = end or time.time()
            if end and time.time() - end > 3: break
            time.sleep(.1)
        kill(p); log("done, frames:", load(SESSION / "stats.json", {}))
    except Exception: lg.exception("scene")
    finally: k.SetThreadExecutionState(0x80000000); time.sleep(1.); stage.next = time.time() + 3; busy.clear()
def show(**kw): threading.Thread(target=scene, kwargs=kw, daemon=True).start()


# ── the microphone ─────────────────────────────────────────────────────────────────────────────
class Ear(threading.Thread):
    """Two ears on one microphone: the usual Windows sound and the raw one, without noise suppression that swallows a voice from the door."""
    def __init__(self): super().__init__(daemon=True); self.q = queue.Queue(maxsize=240); self.paused = False; self.ok = False; self.s = []; self.level = 0.; self.claps = 0.; self.heard = 0.; self.blocked = ""; self.reader = None
    def put(self, n, b, level=None):
        if level is not None: self.level = max(level, self.level * .8)
        try: self.q.put_nowait((n, b, time.time()))
        except queue.Full: pass
    def open(self):
        import numpy as np, sounddevice as sd
        from .wake import Down3
        sd._terminate(); sd._initialize()                         # read the list again: the microphone may have been changed
        def first(d, *_): b = bytes(d); self.put(0, b, float(np.abs(np.frombuffer(b, np.int16)).max()) / 32768)
        self.s = [sd.RawInputStream(samplerate=16000, blocksize=1600, channels=1, dtype="int16", device=CFG["mic"], callback=first)]
        try:
            api = next(a for a in sd.query_hostapis() if "WASAPI" in a["name"]); dev = api["default_input_device"]; i = sd.query_devices(dev); raw = sd.WasapiSettings(); raw._streaminfo.streamOption = 1
            if CFG["mic"] is None and int(i["default_samplerate"]) == 48000:
                down = Down3(); self.s.append(sd.InputStream(samplerate=48000, blocksize=4800, channels=min(2, i["max_input_channels"]), dtype="float32", device=dev, extra_settings=raw, callback=lambda d, *_: self.put(1, down(d))))
        except Exception as e: log("raw sound is not available:", type(e).__name__)
        for x in list(self.s):
            try: x.start()
            except Exception:
                if x is self.s[0]: raise
                self.s.remove(x); log("raw sound did not open")
    def close(self):
        for x in self.s:
            try: x.close()
            except Exception: pass
        self.s = []; self.level = 0.; self.ok = False
    def empty(self):
        while not self.q.empty(): self.q.get_nowait()
    def warm(self):
        """The speech model takes seconds to load: start while the claps are still sounding or the window is open."""
        if self.reader and not self.reader.ready() and models.ready(): threading.Thread(target=self.reader.load, daemon=True).start()
        elif self.reader: self.reader.used = time.time()
    def clapped(self): self.claps = time.time(); self.warm(); stage.claps()
    def run(self):
        from .wake import Reader, Wake
        try: me = ctypes.c_void_p(-1); k.SetPriorityClass(me, 0x8000); st = (ctypes.c_ulong * 3)(1, 1, 0); k.SetProcessInformation(me, 4, ctypes.byref(st), ctypes.sizeof(st))        # no Windows power throttling for a program without a window
        except Exception: pass
        self.reader = Reader(models.FOLDER); wk = Wake(self.reader, pathlib.Path(__file__).with_name("silero_vad.onnx"), log if "--debug" in sys.argv else lambda *a: None); wk.on_claps = self.clapped; said = False; own = {os.getpid()}; loaded = 0.
        while True:
            if self.paused or busy.is_set() or not models.ready():
                if self.s and self.paused: self.close()           # paused means the microphone is released
                self.empty(); wk.reset(); time.sleep(.15); continue
            try:
                if not self.s: self.open(); wk.reset(); self.ok = True; said = False; log("listening, ears:", len(self.s))
                n, b, came = self.q.get(timeout=5); wk.listen = CFG["listen"]; self.reader.keep = CFG["always_ready"]
                if time.time() - came > 10 and time.time() - loaded > 8:       # the computer hung: an old phrase must not start the scene half a minute later
                    log(f"{time.time() - came:.0f} s behind, listening anew"); self.empty(); wk.reset(); continue
                was = self.reader.ready(); yes = wk.feed(b, n)
                if not was and self.reader.ready(): loaded = time.time()      # the model took a few seconds to load; the sound meanwhile waited in the queue
                if yes:
                    self.blocked = calls.who(own | {p for p in (stage.p and stage.p.pid,) if p}, [x.lower() for x in CFG["not_calls"]]) if CFG["quiet_in_calls"] else ""
                    if self.blocked: log("the phrase was said during a call, ignoring:", self.blocked); self.heard = -time.time(); continue
                    self.heard = time.time(); log(f"claps and phrase heard, ear {n}, clap {wk.ratio:.1f} times louder than the voice"); show(); time.sleep(.3)
                elif self.reader.ready() and n == 0: self.reader.rest()
            except Exception as e:                                # the microphone is gone or the computer woke up: open again
                if not said: log("microphone:", type(e).__name__, str(e)[:120]); said = True
                self.close(); time.sleep(3)
ear = Ear()


# ── updates ────────────────────────────────────────────────────────────────────────────────────
newer = {"version": ""}
def number(v): return tuple(int("".join(c for c in x if c.isdigit()) or 0) for x in v.lstrip("v").split("-")[0].split("."))
def look_for_update():
    r = urllib.request.Request("https://api.github.com/repos/shainykowfo/jarvis-welcome/releases/latest", headers={"User-Agent": "JarvisWelcome", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(r, timeout=10) as a: v = json.load(a)["tag_name"]
    newer["version"] = v.lstrip("v") if number(v) > number(version()) else ""
    return newer["version"]


def background():
    facts = upd = 0.; told = ""
    while True:
        now = time.time()
        if now - facts > 1150 and not busy.is_set():
            facts = now
            try: brain.facts()
            except Exception as e: log("facts:", type(e).__name__)
        if now - upd > 10800:
            upd = now
            try: told != look_for_update() and newer["version"] and icon and icon.notify(t("update_ready").format(v=newer["version"]), "Jarvis Welcome")
            except Exception as e: log("update check:", type(e).__name__)
            told = newer["version"]
        screens.note()
        if (CFG["always_ready"] or control.window_open()) and not ear.paused: ear.warm()
        try: stage.keep()
        except Exception as e: log("warm-up:", type(e).__name__, str(e)[:120])
        time.sleep(2)


# ── window and tray ────────────────────────────────────────────────────────────────────────────
def state():
    now = time.time()
    return {"settings": {x: CFG[x] for x in ("lang", "listen", "city", "music", "youtube", "news", "always_ready", "quiet_in_calls")}, "autostart": autostart(), "paused": ear.paused, "mic": ear.ok, "level": round(ear.level if ear.ok else 0, 3),
            "claps": ear.claps and round(now - ear.claps, 1), "heard": ear.heard and round(now - abs(ear.heard), 1), "blocked": ear.blocked if ear.heard < 0 else "", "busy": busy.is_set(), "ready": stage.alive() and stage.phase() == "ready",
            "model": {"ready": models.ready(), **models.status}, "version": version(), "update": newer["version"]}
def command(c):
    do = c.get("do")
    if do == "play": show(sound=False)
    elif do == "pause": pause(bool(c.get("value")))
    elif do == "set":
        if c.get("key") == "autostart": autostart(bool(c.get("value"))); return True
        if not change(c.get("key"), c.get("value")): return False
        if c["key"] in ("youtube", "music"): threading.Thread(target=stage.drop, daemon=True).start()
        if c["key"] in ("lang", "city", "news"): threading.Thread(target=brain.facts, daemon=True).start(); paint()
    elif do == "cities": return {"list": brain.cities(str(c.get("q", ""))[:60], CFG["lang"])}
    elif do == "model": threading.Thread(target=models.fetch, args=(log,), daemon=True).start()
    elif do == "update": return {"version": look_for_update()}
    elif do == "quit": threading.Timer(.3, leave).start()
    else: return False
    return True


icon = None
def leave():
    try: kill(stage.p); CONTROL.unlink(missing_ok=True); icon and icon.stop()
    finally: os._exit(0)
def pause(on): ear.paused = on; paint(); log("paused" if on else "listening again")
def reactor(on):
    from PIL import Image, ImageDraw
    i = Image.new("RGBA", (128, 128)); d = ImageDraw.Draw(i); c = (150, 220, 255, 255) if on else (120, 128, 134, 255)
    for n in range(10): d.arc((10, 10, 118, 118), n * 36 + 5, n * 36 + 31, c, 16)
    d.ellipse((42, 42, 86, 86), fill=(255, 255, 255, 255) if on else c); return i.resize((64, 64), Image.LANCZOS)
def title(): return "Jarvis Welcome: " + t("tray_paused" if ear.paused else "tray_on")
def paint():
    if icon: icon.icon = reactor(not ear.paused); icon.title = title()[:120]; icon.update_menu()
def tray():
    global icon
    import pystray; M = pystray.MenuItem
    icon = pystray.Icon("jarvis-welcome", reactor(True), title(), pystray.Menu(M(lambda _: t("tray_open"), lambda *_: window(), default=True), M(lambda _: t("tray_play"), lambda *_: show(sound=False)),
        M(lambda _: t("tray_update").format(v=newer["version"]) if newer["version"] else t("tray_look"), lambda *_: window()),
        M(lambda _: t("tray_listen"), lambda *_: pause(not ear.paused), checked=lambda _: not ear.paused), pystray.Menu.SEPARATOR, M(lambda _: t("tray_quit"), lambda *_: leave())))
    icon.run()


def main():
    k.CreateMutexW.restype = w.HANDLE; main.lock = k.CreateMutexW(None, False, "Local\\" + os.environ.get("JW_MUTEX", "JarvisWelcomeApp")); second = ctypes.get_last_error() == 183
    if second: return "--window" in sys.argv and window()
    log("start", version()); screens.watch(); control.serve(state, command); ear.start(); threading.Thread(target=background, daemon=True).start()
    if "--window" in sys.argv: window()
    tray()
if __name__ == "__main__": main()
