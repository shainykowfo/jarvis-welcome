"""User settings (config.json) and interface texts (locales/*.json)."""
import re
from .paths import DATA, RES, load, save

FILE = DATA / "config.json"
DEFAULTS = {
    "lang": "en",                       # interface, voice, news: en | de | ru
    "listen": "both",                   # wake phrase: en | ru | both
    "city": {"name": "London", "lat": 51.5085, "lon": -0.1257},
    "music": True, "youtube": None,     # {"id", "volume"} — played by the official YouTube player
    "news": True, "always_ready": False, "quiet_in_calls": True, "mic": None,
    "not_calls": ["voxly"],             # programs that keep the microphone open without a call, such as dictation
}
CFG = {**DEFAULTS, **{k: v for k, v in load(FILE, {}).items() if k in DEFAULTS}}


def youtube_id(link):
    """Any usual YouTube link → video id, else None."""
    m = re.search(r"(?:v=|youtu\.be/|/shorts/|/embed/|/live/)([\w-]{11})(?![\w-])", link or "")
    return m.group(1) if m else None


def change(key, value):
    """Set one setting from the window. Returns False when the value makes no sense."""
    if key == "lang" and value in ("en", "de", "ru"): CFG[key] = value
    elif key == "listen" and value in ("en", "de", "ru", "both"): CFG[key] = value
    elif key in ("music", "news", "always_ready", "quiet_in_calls") and isinstance(value, bool): CFG[key] = value
    elif key == "city" and isinstance(value, dict):
        try: CFG[key] = {"name": str(value["name"])[:60], "lat": max(-90., min(90., float(value["lat"]))), "lon": max(-180., min(180., float(value["lon"])))}
        except (KeyError, TypeError, ValueError): return False
    elif key == "youtube":
        vid = youtube_id(value) if value else None
        if value and not vid: return False
        CFG[key] = {"id": vid, "volume": 46, "intro_volume": 100, "duck_volume": 30, "intro_sec": 6.5} if vid else None
    else: return False
    save(FILE, CFG); return True


_texts = {}
def texts(lang=None):
    lang = lang or CFG["lang"]
    if lang not in _texts: _texts[lang] = load(RES / "locales" / f"{lang}.json", {})
    return _texts[lang]
def t(key): return texts().get("app", {}).get(key, key)
