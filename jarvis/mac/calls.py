"""Programs that are recording right now. Core Audio tells this since macOS 14.2; older systems give an empty list."""
import ctypes
ca = ctypes.CDLL("/System/Library/Frameworks/CoreAudio.framework/CoreAudio")
class ADDR(ctypes.Structure): _fields_ = [("sel", ctypes.c_uint32), ("scope", ctypes.c_uint32), ("el", ctypes.c_uint32)]
four = lambda s: int.from_bytes(s.encode(), "big")


def _get(obj, sel, buf):
    size = ctypes.c_uint32(ctypes.sizeof(buf)); a = ADDR(four(sel), four("glob"), 0)
    return size.value if ca.AudioObjectGetPropertyData(ctypes.c_uint32(obj), ctypes.byref(a), 0, None, ctypes.byref(size), ctypes.byref(buf)) == 0 else 0
def pids():
    a, size = ADDR(four("prs#"), four("glob"), 0), ctypes.c_uint32()
    if ca.AudioObjectGetPropertyDataSize(ctypes.c_uint32(1), ctypes.byref(a), 0, None, ctypes.byref(size)) or not size.value: return
    ids = (ctypes.c_uint32 * (size.value // 4))(); n = _get(1, "prs#", ids) // 4
    for o in ids[:n]:
        on, pid = ctypes.c_uint32(), ctypes.c_int32()
        if _get(o, "piri", on) and on.value and _get(o, "ppid", pid): yield pid.value
