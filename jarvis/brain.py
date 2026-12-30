"""What the scene shows and says. Leaves this computer: the city's coordinates (weather) and plain requests to public news feeds."""
import concurrent.futures as cf, ctypes, datetime as dt, hashlib, html, json, random, re, subprocess, time, urllib.parse, urllib.request
from .config import CFG, texts
from .paths import RUN, VOICE, load

STATE = RUN / "state.json"
vid = lambda t: hashlib.sha1(t.encode()).hexdigest()[:12]


def http(url, timeout=8):
    r = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (JarvisWelcome)"})
    with urllib.request.urlopen(r, timeout=timeout) as a: return a.read(4_000_000).decode("utf8", "ignore")


# ── facts ──────────────────────────────────────────────────────────────────────────────────────
def weather():
    c = CFG["city"]
    j = json.loads(http(f"https://api.open-meteo.com/v1/forecast?latitude={c['lat']}&longitude={c['lon']}&current=temperature_2m,apparent_temperature,weather_code&hourly=temperature_2m,precipitation_probability&daily=sunrise,sunset&timezone=auto&forecast_days=1"))
    n, d = j["current"], j["daily"]
    return {"city": c["name"], "t": round(n["temperature_2m"]), "feels": round(n["apparent_temperature"]), "code": str(n["weather_code"]), "hours": j["hourly"]["temperature_2m"][:24],
            "pop": [x or 0 for x in j["hourly"]["precipitation_probability"][:24]], "rise": d["sunrise"][0][11:16], "set": d["sunset"][0][11:16]}


def cities(q, lang):
    j = json.loads(http("https://geocoding-api.open-meteo.com/v1/search?" + urllib.parse.urlencode({"name": q, "count": 5, "language": lang})))
    return [{"name": r["name"], "where": ", ".join(x for x in (r.get("admin1"), r.get("country")) if x), "lat": r["latitude"], "lon": r["longitude"]} for r in j.get("results", [])]


FEEDS = {"en": ["https://feeds.bbci.co.uk/news/technology/rss.xml", "https://feeds.arstechnica.com/arstechnica/index", "https://www.nasa.gov/feed/"],
         "de": ["https://www.heise.de/rss/heise-atom.xml", "https://www.tagesschau.de/wissen/index~rss2.xml", "https://rss.golem.de/rss.php?feed=ATOM1.0"],
         "ru": ["https://nplus1.ru/rss", "https://3dnews.ru/news/rss/", "https://habr.com/ru/rss/news/?fl=ru"]}
def titles(xml):
    out = []
    for t in re.findall(r"<(?:item|entry)\b.*?<title[^>]*>(.*?)</title>", xml, re.S)[:6]:
        t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<!\[CDATA\[|\]\]>", "", t))).strip()
        if t: out.append(t if len(t) <= 110 else t[:108].rsplit(" ", 1)[0] + "…")
    return out


class MEM(ctypes.Structure): _fields_ = [("n", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [(x, ctypes.c_ulonglong) for x in ("tot", "avail", "tp", "ap", "tv", "av", "ae")]
def memory():
    m = MEM(); m.n = ctypes.sizeof(m); ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)); return m
def system():
    k = ctypes.windll.kernel32; k.GetTickCount64.restype = ctypes.c_ulonglong
    try: g = int(subprocess.run(["nvidia-smi", "--query-gpu=temperature.gpu", "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=4, creationflags=0x08000000).stdout.split()[0])
    except (OSError, subprocess.SubprocessError, ValueError, IndexError): g = None
    return {"gpu": g, "ram": memory().load, "up": int(k.GetTickCount64() // 60000)}


CACHE = {}
def cached(key, ttl, fn):
    v = CACHE.get(key)
    if v and time.time() - v[0] < ttl: return v[1]
    try: r = fn(); CACHE[key] = (time.time(), r); return r
    except Exception: return v[1] if v else None                 # no network: the last known value, or nothing
def _place(): return f"{CFG['city']['lat']},{CFG['city']['lon']}"
def known():
    """Everything already in memory, without touching the network."""
    g = lambda k: (CACHE.get(k) or (0, None))[1]
    return {"weather": g("w" + _place()), "sys": g("s"), "headlines": [h[0] for u in FEEDS[CFG["lang"]] if (h := g(u))] if CFG["news"] else []}
def facts():
    jobs = [("w" + _place(), 1200, weather), ("s", 20, system)] + ([(u, 1500, lambda u=u: titles(http(u))) for u in FEEDS[CFG["lang"]]] if CFG["news"] else [])
    with cf.ThreadPoolExecutor(5) as ex: list(ex.map(lambda j: cached(*j), jobs))
    return known()


# ── lines ──────────────────────────────────────────────────────────────────────────────────────
def lines(lang=None): return load(VOICE / (lang or CFG["lang"]) / "lines.json", {"openers": [["any", "Welcome home, sir."]], "systems": [], "closers": [], "special": {}})
def moment(now, away, today):
    h = now.hour; out = ["any"]
    if away < 15 and today: return out + ["short"]
    return out + ["morning" if 5 <= h < 11 else "evening" if 17 <= h < 23 else "night" if h >= 23 or h < 5 else "day"]
def pick(pool, used, rnd=random):
    """Nothing repeats until everything suitable has been said; then the one not heard for longest."""
    if not pool: return None
    fresh = [t for t in pool if vid(t) not in used]; t = rnd.choice(fresh) if fresh else min(pool, key=lambda t: used.index(vid(t)))
    if vid(t) in used: used.remove(vid(t))
    used.append(vid(t)); return t
def opener(now, away, st, rnd=random):
    when = moment(now, away, st.get("today", {}).get(now.date().isoformat(), 0)); used = st.setdefault("used", []); pool = lines()["openers"]
    special = [t for k, t in pool if k != "any" and k in when and vid(t) not in used]
    return pick(special if special and rnd.random() < .65 else [t for k, t in pool if k in when], used, rnd)
def silent(text):
    """No recording for this line: word times for subtitles, so the scene keeps its pace."""
    words, t = [], .1
    for w in text.split(): d = .10 + .05 * len(w); words.append([w, round(t, 3), round(t + d, 3)]); t += d + (.32 if w[-1] in ".?!…" else .10 if w[-1] in ",:;—" else .03)
    return {"file": None, "text": text, "words": words, "dur": round(t, 3)}
def clip(text, lang=None):
    if not text: return None
    p = next(iter(sorted((VOICE / (lang or CFG["lang"])).glob(f"*/{vid(text)}.mp3"))), None); j = load(p.with_suffix(".json"), None) if p else None
    return {**j, "file": str(p)} if j else silent(text)


def compose(now, away, st):
    """The whole session for the scene, instantly: from memory and disk, no network."""
    s, f, ln = texts()["scene"], known(), lines(); op = opener(now, away, st); used = st["used"]
    hello = (op or "").split(".")[0].split("?")[0].strip(); hello = hello if 10 <= len(hello) <= 24 and hello.lower().endswith(s["sir"].lower()) else s["hello"]
    w = f["weather"] and {**f["weather"], "sky": s["sky"].get(f["weather"]["code"], "")}
    return {"lang": CFG["lang"], "text": s, "hello": [hello, date(now)], "date": date(now), "opener": clip(op), "systems": clip(pick(ln["systems"], used)), "closer": clip(pick(ln["closers"], used)),
            "facts": {"weather": w, "sys": f["sys"]}, "headlines": f["headlines"], "home": {"lat": CFG["city"]["lat"], "lon": CFG["city"]["lon"]}, "music": "music.ogg" if CFG["music"] else None, "yt": CFG["youtube"] if CFG["music"] else None, "away": away}
def date(now):
    s = texts()["scene"]; return s["date"].format(day=s["days"][now.weekday()], n=now.day, month=s["months"][now.month - 1])
