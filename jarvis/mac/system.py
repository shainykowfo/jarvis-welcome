"""The computer: is anybody here, is it locked, start at login, one copy at a time, sounds."""
import ctypes, fcntl, os, pathlib, plistlib, signal, subprocess, sys
from ..paths import FROZEN, RES, ROOT, RUN

NOWIN = 0
cg = ctypes.CDLL("/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices")
cf = ctypes.CDLL("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")
cg.CGEventSourceSecondsSinceLastEventType.restype = ctypes.c_double; cg.CGEventSourceSecondsSinceLastEventType.argtypes = [ctypes.c_int32, ctypes.c_uint32]
cg.CGSessionCopyCurrentDictionary.restype = ctypes.c_void_p
cf.CFStringCreateWithCString.restype = ctypes.c_void_p; cf.CFStringCreateWithCString.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_uint32]
cf.CFDictionaryGetValue.restype = ctypes.c_void_p; cf.CFDictionaryGetValue.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
cf.CFBooleanGetValue.restype = ctypes.c_ubyte; cf.CFBooleanGetValue.argtypes = [ctypes.c_void_p]; cf.CFRelease.argtypes = [ctypes.c_void_p]
LOCKED = cf.CFStringCreateWithCString(None, b"CGSSessionScreenIsLocked", 0x08000100)


def idle_min(): return int(cg.CGEventSourceSecondsSinceLastEventType(0, 0xFFFFFFFF) // 60)
def locked():
    d = cg.CGSessionCopyCurrentDictionary()
    if not d: return False                                        # no graphical session: nothing to lock
    try: v = cf.CFDictionaryGetValue(d, LOCKED); return bool(v and cf.CFBooleanGetValue(v))
    finally: cf.CFRelease(d)


AGENT = pathlib.Path.home() / "Library/LaunchAgents/io.github.shainykowfo.jarvis-welcome.plist"
def autostart(on=None):
    """Start at login: read, or switch on and off. `open` starts the app itself, so the microphone permission stays with it."""
    if on is None: return AGENT.exists()
    if on:
        run = ["/usr/bin/open", "-g", "-a", str(RES.parent.parent), "--args", "--background"] if FROZEN else [str(ROOT / "node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"), str(ROOT), "--background"]
        AGENT.parent.mkdir(parents=True, exist_ok=True); AGENT.write_bytes(plistlib.dumps({"Label": AGENT.stem, "ProgramArguments": run, "RunAtLoad": True}))
    else: AGENT.unlink(missing_ok=True)
    return on


def first():
    """True for the only running copy. The lock lives as long as the program."""
    first.lock = open(RUN / "listener.lock", "w")
    try: fcntl.flock(first.lock, fcntl.LOCK_EX | fcntl.LOCK_NB); return True
    except OSError: return False
def kill(p):
    """The scene has its own process group: the window, the graphics and the sound go together."""
    if p and p.poll() is None:
        try: os.killpg(p.pid, signal.SIGKILL)
        except OSError: p.kill()
        p.wait(3)
def chime(path): subprocess.Popen(["/usr/bin/afplay", str(path)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def full_speed(): pass
def rest():
    from . import screens; screens.release()
