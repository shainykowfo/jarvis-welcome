"""The computer: is anybody here, is it locked, start with Windows, one copy at a time, sounds."""
import ctypes, os, pathlib, subprocess, sys, winreg, winsound
from ctypes import wintypes as w
from ..paths import FROZEN, ROOT

u, k = ctypes.WinDLL("user32"), ctypes.WinDLL("kernel32", use_last_error=True)
NOWIN = 0x08000000


class LII(ctypes.Structure): _fields_ = [("cb", w.UINT), ("t", w.DWORD)]
def idle_min():
    i = LII(8, 0); u.GetLastInputInfo(ctypes.byref(i)); return ((k.GetTickCount() - i.t) & 0xFFFFFFFF) // 60000
def locked():
    u.OpenInputDesktop.restype = w.HANDLE; d = u.OpenInputDesktop(0, False, 1)
    if not d: return True
    b = ctypes.create_unicode_buffer(64); n = w.DWORD(); u.GetUserObjectInformationW(w.HANDLE(d), 2, b, 128, ctypes.byref(n)); u.CloseDesktop(w.HANDLE(d)); return b.value.lower() != "default"


RUNKEY, RUNNAME = r"Software\Microsoft\Windows\CurrentVersion\Run", "Jarvis Welcome"
def autostart(on=None):
    """Start with Windows: read, or switch on and off."""
    with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, RUNKEY, 0, winreg.KEY_READ | winreg.KEY_WRITE) as key:
        if on is None:
            try: winreg.QueryValueEx(key, RUNNAME); return True
            except OSError: return False
        if on: winreg.SetValueEx(key, RUNNAME, 0, winreg.REG_SZ, f'"{sys.executable}"' if FROZEN else f'"{pathlib.Path(sys.executable).with_name("pythonw.exe")}" "{ROOT / "listen.pyw"}"')
        else:
            try: winreg.DeleteValue(key, RUNNAME)
            except OSError: pass
    return on


def first():
    """True for the only running copy."""
    k.CreateMutexW.restype = w.HANDLE; first.lock = k.CreateMutexW(None, False, "Local\\" + os.environ.get("JW_MUTEX", "JarvisWelcomeApp")); return ctypes.get_last_error() != 183
def kill(p):
    if p and p.poll() is None: subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True, creationflags=NOWIN)
def chime(path): winsound.PlaySound(str(path), winsound.SND_FILENAME | winsound.SND_ASYNC)
def full_speed():
    """No Windows power throttling for a program without a window."""
    me = ctypes.c_void_p(-1); k.SetPriorityClass(me, 0x8000); st = (ctypes.c_ulong * 3)(1, 1, 0); k.SetProcessInformation(me, 4, ctypes.byref(st), ctypes.sizeof(st))
def rest(): k.SetThreadExecutionState(0x80000000)
