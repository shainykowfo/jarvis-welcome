"""The wake phrase: two claps, then "Wake up, daddy's home", "Wach auf, Daddy ist zuhause" or "Просыпайся, папочка вернулся" within nine seconds.
Everything runs on this computer: a few seconds of sound stay in memory, nothing is written down or sent anywhere.

  1) two claps are found by arithmetic alone, which costs almost nothing; until then speech recognition sleeps;
  2) Silero VAD notices speech, NVIDIA Parakeet v3 (offline, understands both languages) reads the last seconds.
Two "ears" listen: the usual Windows sound and the raw one, because noise suppression takes a voice from the door for noise. Either is enough.
"""
import collections, pathlib, re, threading, time
import numpy as np
import sherpa_onnx

SR, BLOCK = 16000, 1600            # 100 ms
ARMED = 9.                         # seconds after the claps in which the phrase counts
RING = 42                          # 4.2 s of memory for the phrase
BACK = {"вернулся", "дома", "пришел", "проснулся", "проснулс"}
JOINED = re.compile(r"просыпа\w{2,3}папочк?а(вернулс|дома|приш[её]л|проснулс)")


def lev(a, b):
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1): q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (x != y)))
        p = q
    return p[-1]
def is_wake(t): return t.startswith("просып") or (len(t) >= 7 and lev(t, "просыпайся") <= 3)
def is_back(t): return t in BACK or t in ("вернул", "вернулс") or t.endswith("ернулся") or (      # the end of the word is still sounding, no need to wait
    len(t) > 6 and not t.endswith("ась") and lev(t, "вернулся") <= 1)
def russian(w):
    """просыпайся → папочка → вернулся, almost in a row."""
    for i, t in enumerate(w):
        if not is_wake(t): continue
        for j in range(i + 1, min(i + 4, len(w))):
            dad = w[j].startswith("папочк") or (lev(w[j], "папочка") <= 1 and w[j] != "лапочка") or (w[j].endswith("чка") and w[j][0] == "п" and lev(w[j], "папочка") <= 2) or w[j] + "".join(w[j + 1:j + 2]) == "папаочка"
            if dad and any(is_back(x) for x in w[j + 1:j + 4]): return True
    return bool(JOINED.search("".join(w)))


DADDY = {"dad", "dads", "daddy", "daddys", "daddies", "daddie", "daddi", "dady", "dadys"}
HOME = {"home", "homes", "hom", "back"}
BETWEEN = {"is", "s", "at", "has", "come", "came", "comes", "finally", "now"}        # "daddy went home" is a story, not the phrase
def english(w):
    """wake up → daddy → (is) home, almost in a row."""
    for i, t in enumerate(w):
        if t in ("wake", "woke", "wakeup") and not (i and w[i - 1] in ("dont", "not", "never", "to")):
            for j in range(i + 1, min(i + 5, len(w))):
                if w[j] not in DADDY: continue
                for k in range(j + 1, min(j + 4, len(w))):
                    if w[k] in HOME: return True
                    if w[k] not in BETWEEN: break
    return False


PAPA = DADDY | {"papa", "papi", "papas", "vati", "daddi", "deddy", "dedi", "dadi", "danny", "dany"}      # the model writes "Danny" when the voice is far away
def german(w):
    """wach auf → daddy → (ist) zuhause, almost in a row."""
    for i, t in enumerate(w):
        if not (t in ("wachauf", "aufwachen") or t in ("wach", "wache", "wacht", "wachs", "war") and w[i + 1:i + 2] in (["auf"], ["auch"], ["aufs"])) or i and w[i - 1] in ("nicht", "nie"): continue
        for j in range(i + 1, min(i + 5, len(w))):
            if w[j] not in PAPA: continue
            for k in range(j + 1, min(j + 5, len(w))):
                if w[k] in ("zuhause", "zuhaus", "daheim", "hause", "haus") and (w[k][0] in "zd" or w[k - 1] == "zu"): return True
                if w[k] not in ("ist", "is", "wieder", "jetzt", "endlich", "s", "zu"): break
    return False


def hit(text, listen="both"):
    w = re.sub(r"[^\w\s]", " ", re.sub(r"['’`]", "", text.lower().replace("ё", "е"))).split()
    return any(f(w) for l, f in (("en", english), ("de", german), ("ru", russian)) if listen in (l, "both"))


K1, K2 = .17, .25
def pair(hits, h):
    """Two hits of similar strength, 0.12 to 1.1 s apart."""
    return any(.12 <= h[0] - a[0] <= 1.1 and .08 < h[1] / a[1] < 12 for a in hits)
class Claps:
    """A clap is a sharp high-frequency hit that dies away within a tenth of a second. Speech never fades that fast."""
    F = 80                                                      # 5 ms frames
    KEEP = 40000                                                # 2.5 s of sound to tell claps from speech
    LOW = np.hanning(33) / np.hanning(33).sum()                 # smoothing keeps what is below ~700 Hz, where vowels live
    def __init__(self): self.reset()
    def reset(self): self.e = np.full(140, 1e-9); self.last = 0.; self.t = 0.; self.hits = []; self.raw = np.zeros(self.KEEP, np.float32)
    def feed(self, x):
        """100 ms of sound → times of hits."""
        y = np.diff(x, 2, prepend=[self.last, self.last]); self.last = float(x[-1]); y[:2] = 0; self.t += len(x) / SR; self.raw = np.concatenate([self.raw, x])[-self.KEEP:]
        self.e = np.concatenate([self.e, (y.reshape(-1, self.F) ** 2).mean(1) + 1e-10])[-140:]; e = self.e; n = len(e); out = []
        for i in range(n - 48, n - 28):                          # each frame already has 140 ms ahead and 400 ms behind it
            p = e[i]
            if p < e[i - 12:i + 13].max(): continue
            if p > 25 * np.median(e[i - 64:i - 5]) and e[i - 9:i - 4].max() < .2 * p and e[i + 12:i + 26].mean() < K1 * p and e[i + 20:i + 28].max() < K2 * p: out.append((self.t - (n - i) * self.F / SR, float(p)))
        return out
    def real(self, a, h):
        """Hard consonants sound like hits too, but there is a voice between them, while between and before claps it is quiet. → loudness of the clap, or 0."""
        at = lambda t: int(self.KEEP - (self.t - t) * SR); s, e = at(a[0]), at(h[0]); f = self.raw; lo = np.convolve(f, self.LOW, "same"); hi = f - lo
        rms = lambda v: float(np.sqrt((v * v).mean())) if len(v) else 0.
        cut = lambda v, p, q: v[max(0, p):max(0, q)]
        peak = min(np.abs(cut(f, p - 160, p + 480)).max(initial=0) for p in (s, e)); sharp = min(rms(cut(hi, p - 80, p + 400)) / (rms(cut(lo, p - 80, p + 400)) + 1e-6) for p in (s, e))
        return float(peak) if peak > 0 and sharp > .8 and rms(cut(lo, s + 1900, e - 240)) < .10 * peak and rms(cut(lo, s - 6400, s - 500)) < .12 * peak else 0.


class Ear1:
    """One ear: its own memory and its own speech detector."""
    def __init__(self, model, need=.3):
        c = sherpa_onnx.VadModelConfig(); s = c.silero_vad; s.model = str(model); s.threshold = need; s.min_silence_duration = .25; s.min_speech_duration = .1; s.window_size = 512; s.max_speech_duration = 60
        c.sample_rate = SR; c.num_threads = 1; self.vad = sherpa_onnx.VoiceActivityDetector(c, buffer_size_in_seconds=90); self.reset()
    def reset(self): self.ring = collections.deque(maxlen=RING); self.st = 0; self.level = 0.; self.now = 0.; self.on = False; self.n = 0; self.quiet = 99; self.vad.reset()
    def feed(self, x):
        """0: silence, 1: someone speaks, 2: just finished."""
        self.ring.append(x); r = float(np.sqrt((x * x).mean())); self.level = max(self.level * .97, r); self.now = min(1., r / (self.level + 1e-5)); g = min(24., .06 / (self.level + 1e-5))       # a quiet voice from afar gets louder
        self.vad.accept_waveform(np.clip(x * g, -1, 1)); now = self.vad.is_speech_detected()
        while not self.vad.empty(): self.vad.pop()
        if now: self.n = self.n + 1 if self.on else 1; self.on = True; self.quiet = 0; return 1
        self.quiet += 1
        if self.on: self.on = False; return 2
        return 0


class Reader:
    """The speech model. Loaded when two claps sound and dropped after a quiet minute, so it takes no memory the rest of the day."""
    HOLD = 60
    def __init__(self, folder, threads=4): self.d = pathlib.Path(folder); self.n = threads; self.rec = None; self.used = 0.; self.lock = threading.Lock(); self.keep = False
    def ready(self): return self.rec is not None
    def load(self):
        with self.lock:
            self.used = time.time()
            if self.rec is None:
                f = lambda n: str(self.d / n)
                self.rec = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f("encoder.int8.onnx"), decoder=f("decoder.int8.onnx"), joiner=f("joiner.int8.onnx"), tokens=f("tokens.txt"), num_threads=self.n, model_type="nemo_transducer")
            return self.rec
    def rest(self):
        if self.rec is not None and not self.keep and time.time() - self.used > self.HOLD and self.lock.acquire(blocking=False):
            try: self.rec = None
            finally: self.lock.release()
    def __call__(self, x):
        rec = self.load(); s = rec.create_stream(); s.accept_waveform(SR, x); rec.decode_stream(s); return s.result.text


class Wake:
    def __init__(self, reader, vad, log=lambda *a: None, ears=2):
        self.read, self.log = reader, log; self.ratio = 0.; self.spent = 0.; self.listen = "both"
        self.on_claps = lambda: None; self.ears = [Ear1(vad) for _ in range(ears)]; self.reset()
    def reset(self):
        n = len(self.ears); self.claps = [Claps() for _ in range(n)]; self.pair = [-99.] * n; self.loud = [0.] * n; self.t = [0.] * n; self.due = [0.] * n; self.last = [(-99., "")] * n; [e.reset() for e in self.ears]
    def hear(self, e):
        """Always at least 3.6 s back: people pause after the first words, which then belong to the previous piece of speech."""
        x = np.concatenate(list(e.ring)[-min(RING, max(36, e.n + 8)):]); p = np.abs(x).max() + 1e-6; t = time.perf_counter()
        text = self.read((x * min(.7 / p, 60)).astype(np.float32)); d = time.perf_counter() - t; self.spent += d; return text, d
    def feed(self, pcm: bytes, ear=0) -> bool:
        """100 ms of int16 mono 16 kHz → True when the phrase has been said."""
        e = self.ears[ear]; self.t[ear] += .1; x = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768; st = e.st = e.feed(x); c = self.claps[ear]
        for h in c.feed(x):
            p = max((c.real(a, h) for a in c.hits if pair([a], h)), default=0)
            if p: self.pair[ear] = h[0]; self.loud[ear] = p; self.log("ear", ear, "two claps"); self.on_claps()
            c.hits = (c.hits + [h])[-4:]
        gap = [t - p for t, p in zip(self.t, self.pair)]
        if not any(1.5 <= g <= ARMED for g in gap): return False      # closer than 1.5 s are the hard consonants of the phrase itself
        # while someone speaks, check as they go and answer at once; long talk by others is checked less often to spare the processor
        if st == 0 or (st == 1 and (e.n < 11 or self.t[ear] < self.due[ear])): return False
        if st == 2 and e.n < 4: return False
        text, d = self.hear(e); before, self.last[ear] = self.last[ear], (self.t[ear], text)
        if self.t[ear] - before[0] < 4 and not hit(text, self.listen): text = before[1] + " " + text      # "Wake up!" … a pause … "Daddy's home": the two halves may be heard separately
        self.due[ear] = self.t[ear] + max(.35 if e.n < 40 else 1.2, min(2., 1.3 * len(self.ears) * d)); ok = hit(text, self.listen)      # reading both ears must take less time than the sound itself, or the listener falls behind and loses the phrase
        if ok:                                                   # a clap is louder than the voice; a key or mouse click is quieter
            r = max(self.loud[i] / (float(np.abs(np.concatenate(list(self.ears[i].ring)[-max(8, min(30, self.ears[i].n)):])).max()) + 1e-6) for i, g in enumerate(gap) if 1.5 <= g <= ARMED); self.ratio = r; ok = r >= .7
        self.log("ear", ear, "heard:", text, "→", "yes" if ok else "no")
        if ok: self.reset()
        return ok


class Down3:
    """Raw 48 kHz stereo → 16 kHz mono."""
    def __init__(self):
        n = np.arange(-31, 32); h = np.sinc(n * 2 * 7200 / 48000) * np.hamming(63); self.h = (h / h.sum()).astype(np.float32); self.tail = np.zeros(62, np.float32)
    def __call__(self, x):
        x = np.concatenate([self.tail, x.mean(1).astype(np.float32)]); self.tail = x[-62:]; return np.clip(np.convolve(x, self.h, "valid")[::3] * 32768, -32768, 32767).astype(np.int16).tobytes()
