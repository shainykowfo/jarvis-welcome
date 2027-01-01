"""The listener on recorded speech: near, across the room, from the door (echo, quiet), with a fan.
python -X utf8 tests/audio_check.py <folder with yes*/wake* and other recordings> [part/parts]"""
import ctypes, glob, os, subprocess, sys, time
import numpy as np
if sys.platform == "win32": ctypes.windll.kernel32.SetPriorityClass(ctypes.c_void_p(-1), 0x4000)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from jarvis import models, wake
rng = np.random.default_rng(7)
def load(f):
    import soundfile
    if f.endswith(".wav") and soundfile.info(f).samplerate == 16000: return soundfile.read(f, dtype="int16", always_2d=True)[0][:, 0].astype(np.float32)
    return np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-ac","1","-ar","16000","-f","s16le","-"],capture_output=True).stdout,np.int16).astype(np.float32)
def noise(n, level):  # pink noise
    w=np.fft.rfft(rng.normal(size=n)); f=np.arange(len(w))+1.; y=np.fft.irfft(w/np.sqrt(f),n); return y/y.std()*level
def room(x, level, wet=.4, rt=.45):
    """A voice at the given level with room echo: the farther the person, the more echo."""
    n=int(16000*rt); ir=rng.normal(size=n)*np.exp(-6.9*np.arange(n)/n); ir/=np.sqrt((ir**2).sum()); m=len(x)+n; y=np.fft.irfft(np.fft.rfft(x,m)*np.fft.rfft(ir*wet,m),m)[:len(x)+3000]; y[:len(x)]+=x*(1-wet); a=np.abs(y)>np.abs(y).max()*.05; return y/np.sqrt((y[a]**2).mean())*level
# (voice level, room noise, share of echo)
CASES={"near":(2500,20,.2),"room":(350,20,.5),"door":(80,16,.75),"door, quiet":(45,15,.75),"door, raw":(320,80,.75),"fan":(260,80,.75)}
def clap(level, wet, n=2, gap=.38):
    """Claps with room echo. From afar a clap is several times louder than speech."""
    y=np.zeros(int(16000*(n*gap+.5)),np.float32); 
    for i in range(n):
        m=900; b=np.diff(rng.normal(size=m+1))*np.exp(-np.arange(m)/110); y[int(16000*(i*gap+.05)):][:m]+=b
    y=room(y,1,wet); return y/np.abs(y).max()*min(level*12,30000)
def run(w, x, ear=0, lvl=16, claps=None):
    pre=[] if claps is None else [claps+noise(len(claps),lvl),noise(9600,lvl)]
    x=np.concatenate([noise(16000,lvl),*pre,x,noise(14000,lvl)]); x=np.clip(x,-32000,32000).astype(np.int16); w.reset()
    for i in range(0,len(x)-1600,1600):
        if w.feed(x[i:i+1600].tobytes(),ear): return i/16000
    return None

if __name__=="__main__":
    part, of = (int(v) for v in (sys.argv[2] if len(sys.argv) > 2 else "0/1").split("/")); log = []; tot = {}
    w = wake.Wake(wake.Reader(models.FOLDER, 1), os.path.join(os.path.dirname(wake.__file__), "silero_vad.onnx"), lambda *a: log.append(" ".join(map(str, a))), 1)
    for f in sorted(glob.glob(sys.argv[1] + "/*.*"))[part::of]:
        b = os.path.basename(f); want = b.startswith("wake") or b.startswith("yes_") and b.endswith(".wav"); x = load(f)
        if len(x) < 4000: continue
        for c, (lv, nz, wet) in CASES.items():
            if not want and c not in ("near", "door"): continue
            y = room(x, lv, wet); y = y + noise(len(y), nz); log.clear(); h = run(w, y, 0, nz, clap(lv, wet)); t = tot.setdefault(("yes" if want else "no", c), [0, 0]); t[1] += 1; t[0] += h is not None
            if (h is not None) != want: print("WRONG", b, c, "|", (log or ["claps or speech not noticed"])[-1], flush=True)
            if want and c == "near" and run(w, y, 0, nz) is not None: print("FALSE without claps", b, flush=True)
    for k, v in sorted(tot.items()): print(k, f"fired {v[0]}/{v[1]}")
