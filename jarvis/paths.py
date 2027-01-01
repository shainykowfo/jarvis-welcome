"""Where things live. Source checkout and installed app share the same layout below `RES`."""
import json, os, pathlib, sys, time

FROZEN, MAC = getattr(sys, "frozen", False), sys.platform == "darwin"
ROOT = pathlib.Path(__file__).resolve().parent.parent
RES = pathlib.Path(sys.executable).resolve().parent.parent if FROZEN else ROOT        # resources/listener/listener.exe → resources
DATA = pathlib.Path(os.environ.get("JW_DATA") or (pathlib.Path.home() / "Library/Application Support" if MAC else pathlib.Path(os.environ["APPDATA"])) / "Jarvis Welcome")
MODELS = pathlib.Path(os.environ.get("JW_MODELS") or DATA / "models")
RUN = DATA / "runtime"; SESSION = RUN / "session"; CONTROL = RUN / "control.json"
VOICE = RES / "voice"; ASSETS = RES / "sounds" if FROZEN else ROOT / "scene/assets"
for d in (MODELS, SESSION): d.mkdir(parents=True, exist_ok=True)


def app_command():
    """How to start the Electron half (window or scene)."""
    if FROZEN: return [str(RES.parent / ("MacOS/Jarvis Welcome" if MAC else "Jarvis Welcome.exe"))]
    return [str(ROOT / "node_modules/electron/dist" / ("Electron.app/Contents/MacOS/Electron" if MAC else "electron.exe")), str(ROOT)]


def load(p, d):
    try: return json.loads(pathlib.Path(p).read_text("utf8"))
    except (OSError, ValueError): return d


def save(p, o):
    """Atomic write. The scene may be reading the file this very millisecond, and Windows then refuses the swap: wait and retry."""
    p = pathlib.Path(p); p.parent.mkdir(parents=True, exist_ok=True); text = json.dumps(o, ensure_ascii=False)
    t = p.with_suffix(".tmp"); t.write_text(text, "utf8")
    for _ in range(40):
        try: t.replace(p); return
        except PermissionError: time.sleep(.025)
    p.write_text(text, "utf8")


def version():
    for p in (RES / "version.json", ROOT / "package.json"):
        if v := load(p, {}).get("version"): return v
    return "0.0.0"
