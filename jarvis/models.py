"""Speech model: downloaded once from the official sherpa-onnx release, checked by SHA-256, resumed after a break."""
import hashlib, pathlib, shutil, tarfile, threading, time, urllib.request
from .paths import MODELS

NAME = "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
URL = f"https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/{NAME}.tar.bz2"
SHA256, SIZE = "45894326b0394a80b928be7f80dad937e94275acd0ebbd8de356c95f4d539f9d", 488140948
FILES = ("encoder.int8.onnx", "encoder.int8.weights", "decoder.int8.onnx", "joiner.int8.onnx", "tokens.txt")
FOLDER = MODELS / NAME
status = {"step": "", "progress": 0., "error": ""}               # step: '' | download | check | unpack
_busy = threading.Lock()


def ready(): return all((FOLDER / f).exists() for f in FILES)


def _download(part):
    have = part.stat().st_size if part.exists() else 0
    if have > SIZE: part.unlink(); have = 0
    if have == SIZE: return
    r = urllib.request.Request(URL, headers={"User-Agent": "JarvisWelcome", **({"Range": f"bytes={have}-"} if have else {})})
    with urllib.request.urlopen(r, timeout=30) as a:
        if have and a.status != 206: have = 0                    # the server ignored the range: start over
        with open(part, "ab" if have else "wb") as f:
            while b := a.read(1 << 18): f.write(b); have += len(b); status["progress"] = min(1., have / SIZE)


def _digest(p):
    h = hashlib.sha256(); done = 0
    with open(p, "rb") as f:
        while b := f.read(1 << 20): h.update(b); done += len(b); status["progress"] = done / SIZE
    return h.hexdigest()


def _unpack(part):
    tmp = MODELS / (NAME + ".tmp"); shutil.rmtree(tmp, ignore_errors=True); tmp.mkdir(parents=True); n = 0
    with tarfile.open(part, "r|bz2") as t:
        for m in t:
            name = pathlib.PurePosixPath(m.name).name
            if m.isfile() and name in FILES:                      # only the files we know, by bare name: the archive cannot write elsewhere
                with t.extractfile(m) as src, open(tmp / name, "wb") as dst: shutil.copyfileobj(src, dst, 1 << 20)
                n += 1; status["progress"] = n / len(FILES)
    if n < len(FILES): raise RuntimeError("the archive is incomplete")
    shutil.rmtree(FOLDER, ignore_errors=True); tmp.replace(FOLDER)


def fetch(log=lambda *a: None):
    """Blocking. Safe to call twice: the second call does nothing."""
    if ready() or not _busy.acquire(blocking=False): return
    part = MODELS / (NAME + ".part")
    try:
        if shutil.disk_usage(MODELS).free < 1.6e9: raise RuntimeError("needs 1.6 GB of free disk space")
        for attempt in range(6):
            status.update(step="download", error="")
            try: _download(part)
            except OSError as e:
                if attempt == 5: raise
                log("download interrupted:", type(e).__name__); time.sleep(2 ** attempt); continue
            if part.stat().st_size >= SIZE: break
        status.update(step="check", progress=0.)
        if _digest(part) != SHA256: part.unlink(); raise RuntimeError("the downloaded file is damaged, please try again")
        status.update(step="unpack", progress=0.); _unpack(part); part.unlink(); log("speech model ready")
    except Exception as e: status["error"] = str(e)[:160]; log("speech model:", type(e).__name__, str(e)[:160])
    finally: status.update(step="", progress=0.); _busy.release()
