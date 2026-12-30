"""The hidden scene gets ready ahead of time. Nothing appears on the screen. python -m tests.scene_ready"""
import sys, time
from jarvis import main
main.stage.start(); t = time.time()
while main.stage.phase() != "ready" and time.time() - t < 40 and main.stage.alive(): time.sleep(.1)
ph = main.stage.phase(); print("phase:", ph, f"{time.time() - t:.1f} s"); main.kill(main.stage.p); sys.exit(ph != "ready")
