"""Screens: are they off, and how to switch them on without mouse or keyboard."""
import ctypes, threading, time
from ctypes import wintypes as w
u, k, pw = ctypes.WinDLL("user32"), ctypes.WinDLL("kernel32"), ctypes.WinDLL("powrprof")
LL = ctypes.c_ssize_t; WNDPROC = ctypes.WINFUNCTYPE(LL, w.HWND, w.UINT, w.WPARAM, w.LPARAM); u.DefWindowProcW.argtypes = [w.HWND, w.UINT, w.WPARAM, w.LPARAM]; u.DefWindowProcW.restype = LL
u.CreateWindowExW.restype = w.HWND; u.CreateWindowExW.argtypes = [w.DWORD, w.LPCWSTR, w.LPCWSTR, w.DWORD] + [ctypes.c_int] * 4 + [w.HWND, w.HMENU, w.HINSTANCE, w.LPVOID]
class GUID(ctypes.Structure): _fields_ = [("a", w.DWORD), ("b", w.WORD), ("c", w.WORD), ("d", ctypes.c_ubyte * 8)]
class SET(ctypes.Structure): _fields_ = [("g", GUID), ("n", w.DWORD), ("v", w.DWORD)]
CB = ctypes.WINFUNCTYPE(w.ULONG, w.LPVOID, w.ULONG, ctypes.POINTER(SET))
class SUB(ctypes.Structure): _fields_ = [("cb", CB), ("ctx", w.LPVOID)]
CONSOLE = GUID(0x6fe69556, 0x704a, 0x47a0, (ctypes.c_ubyte * 8)(0x8f, 0x24, 0xc2, 0x8d, 0x93, 0x6f, 0xda, 0x47))
class MOUSE(ctypes.Structure): _fields_ = [("dx", w.LONG), ("dy", w.LONG), ("data", w.DWORD), ("flags", w.DWORD), ("time", w.DWORD), ("extra", ctypes.c_size_t)]
class KEY(ctypes.Structure): _fields_ = [("vk", w.WORD), ("scan", w.WORD), ("flags", w.DWORD), ("time", w.DWORD), ("extra", ctypes.c_size_t)]
class U(ctypes.Union): _fields_ = [("m", MOUSE), ("k", KEY)]
class INPUT(ctypes.Structure): _fields_ = [("type", w.DWORD), ("u", U)]

state = {"on": 1, "since": 0., "full": 0}                      # 0 off, 1 on, 2 dimmed
@CB
def _changed(ctx, kind, p):
    if kind == 0x8013 and p: state["on"] = p.contents.v; state["since"] = time.time()
    return 0
_sub, _h = SUB(_changed, None), w.HANDLE()
def watch():
    """Windows reports when the screen goes off and on; the first answer comes at once."""
    if not _h: pw.PowerSettingRegisterNotification(ctypes.byref(CONSOLE), 2, ctypes.byref(_sub), ctypes.byref(_h))
def off(): return state["on"] == 0
def layout():
    out = []; F = ctypes.WINFUNCTYPE(w.BOOL, w.HMONITOR, w.HDC, ctypes.POINTER(w.RECT), w.LPARAM)
    u.EnumDisplayMonitors(None, None, F(lambda h, d, r, l: out.append((r.contents.left, r.contents.top, r.contents.right, r.contents.bottom)) or True), 0); return sorted(out)
def note():
    """Remember how many screens there usually are: an external monitor returns late."""
    if state["on"] == 1 and time.time() - state["since"] > 5: state["full"] = len(layout())
def _send(*items): a = (INPUT * len(items))(*items); return u.SendInput(len(items), a, ctypes.sizeof(INPUT))
def _mouse(): return _send(INPUT(0, U(m=MOUSE(1, 1, 0, 1, 0, 0))), INPUT(0, U(m=MOUSE(-1, -1, 0, 1, 0, 0))))
def _key(): return _send(INPUT(1, U(k=KEY(0x87, 0, 0, 0, 0))), INPUT(1, U(k=KEY(0x87, 0, 2, 0, 0))))      # F24: no program expects it
def _power(on=True):
    """A direct power command through an invisible window of our own. Works even above an elevated window."""
    h = u.CreateWindowExW(0, "Static", "jarvis-screen", 0, 0, 0, 1, 1, None, None, None, None)
    if h: u.DefWindowProcW(h, 0x112, 0xF170, -1 if on else 2); u.DestroyWindow(w.HWND(h))
def wake(limit=6., log=lambda *a: None):
    """Switch the screens on. Returns the way that worked, or None if they were on already."""
    k.SetThreadExecutionState(0x80000003)                       # the screen stays on during the scene
    if not off(): _mouse(); return None
    t = time.time(); ways = (("power", _power), ("key", _key), ("mouse", _mouse)); n = 0      # a synthetic mouse alone does not wake every laptop
    while off() and time.time() - t < limit:
        name, fn = ways[n % 3]; fn(); n += 1; e = time.time() + .35
        while off() and time.time() < e: time.sleep(.02)
    log(f"the screen was off: {'on by ' + name if not off() else 'did NOT switch on'}, {time.time()-t:.2f} s"); return name if not off() else ""
def settle(delay=1.8, limit=6.):
    """Wait until the monitor really lights up and all screens are back."""
    t = time.time(); last, same = layout(), t
    while time.time() - t < limit:
        time.sleep(.1); now = layout()
        if now != last: last, same = now, time.time()
        if time.time() - t >= delay and time.time() - same > .7 and len(now) >= state["full"]: break
    return len(last)
