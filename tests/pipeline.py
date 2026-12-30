"""Claps and a recorded phrase go through the real listener thread in real time, the model still unloaded. No microphone, nothing on the screen.
python -m tests.pipeline <phrase.wav>"""
import sys, time
import numpy as np
from tests.audio_check import clap, load, noise
from jarvis import calls, main
got = []; main.show = lambda **k: got.append(time.time()); main.ear.open = lambda: setattr(main.ear, "s", [1]); main.ear.close = lambda: None
main.ear.start(); time.sleep(2)
x = load(sys.argv[1]); x = x / np.abs(x).max() * .1; c = clap(.03, .15); print("claps", len(c) / 16000, "s"); y = np.concatenate([np.zeros(16000), c, np.zeros(9600), x, np.zeros(32000)]).astype(np.float32); y = y + noise(len(y), .0005)
said = 1 + len(c) / 16000 + .6 + len(x) / 16000; t0 = time.time()
for i in range(0, len(y) - 1600, 1600):
    b = (np.clip(y[i:i + 1600], -1, 1) * 32767).astype(np.int16).tobytes(); [main.ear.put(n, b, .1) for n in (0, 1)]; time.sleep(max(0, t0 + (i + 1600) / 16000 - time.time()))
t = time.time()
while not got and time.time() - t < 12 and not main.ear.heard: time.sleep(.05)
print("microphone in use by:", calls.who(set()) or "nobody"); print("FIRED" if got else "blocked: " + main.ear.blocked if main.ear.heard < 0 else "missed", got and f"{got[0] - t0 - said:.2f} s after the phrase", "| scene warm:", main.stage.phase())
main.kill(main.stage.p); sys.exit(not (got or main.ear.heard < 0))
