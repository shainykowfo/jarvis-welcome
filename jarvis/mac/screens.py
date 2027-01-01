"""Screens: are they off, and how to switch them on without mouse or keyboard."""
import ctypes, subprocess, time
cg = ctypes.CDLL("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics")
class RECT(ctypes.Structure): _fields_ = [(n, ctypes.c_double) for n in ("x", "y", "w", "h")]
cg.CGDisplayBounds.restype = RECT; cg.CGDisplayBounds.argtypes = [ctypes.c_uint32]; cg.CGDisplayIsAsleep.argtypes = [ctypes.c_uint32]

state = {"full": 0, "awake": 0.}; _hold = [None]
def watch(): state["awake"] = time.time()
def off(): return bool(cg.CGDisplayIsAsleep(cg.CGMainDisplayID()))
def layout():
    ids, n = (ctypes.c_uint32 * 16)(), ctypes.c_uint32(); cg.CGGetActiveDisplayList(16, ids, ctypes.byref(n))
    return sorted((r.x, r.y, r.x + r.w, r.y + r.h) for r in (cg.CGDisplayBounds(i) for i in ids[:n.value]))
def note():
    """Remember how many screens there usually are: an external monitor returns late."""
    if off(): state["awake"] = 0.
    elif not state["awake"]: state["awake"] = time.time()
    elif time.time() - state["awake"] > 5: state["full"] = len(layout())
def _caffeine(*a): return subprocess.Popen(["/usr/bin/caffeinate", *a], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def wake(limit=6., log=lambda *a: None):
    """Switch the screens on. Returns the way that worked, or None if they were on already."""
    if _hold[0] is None or _hold[0].poll() is not None: _hold[0] = _caffeine("-d", "-t", "150")      # the screen stays on during the scene
    if not off(): return None
    t = time.time(); tries = 0
    while off() and time.time() - t < limit:
        p = _caffeine("-u", "-t", "2"); tries += 1; e = time.time() + 1.5      # -u: "the user is here", which lights the screen
        while off() and time.time() < e: time.sleep(.02)
        if off(): p.terminate()
    log(f"the screen was off: {'on' if not off() else 'did NOT switch on'}, {time.time()-t:.2f} s"); return "caffeinate" if not off() else ""
def release():
    if _hold[0] is not None and _hold[0].poll() is None: _hold[0].terminate(); _hold[0].wait(2)
    _hold[0] = None
def settle(delay=1.8, limit=6.):
    """Wait until the monitor really lights up and all screens are back."""
    t = time.time(); last, same = layout(), t
    while time.time() - t < limit:
        time.sleep(.1); now = layout()
        if now != last: last, same = now, time.time()
        if time.time() - t >= delay and time.time() - same > .7 and len(now) >= state["full"]: break
    return len(last)
