"""Is the microphone used by another program right now (a call, dictation)? Then people are not talking to us."""
from .paths import MAC
if MAC: from .mac.calls import pids as _pids
else: from .win.calls import pids as _pids


def who(own, skip=()):
    """→ name of the program that is recording, or ''."""
    import psutil
    try: pids = [p for p in _pids() if p and p not in own]
    except Exception: return ""                                   # no microphone or the audio service is restarting
    for p in pids:
        try: name = psutil.Process(p).name().removesuffix(".exe")
        except psutil.Error: continue
        if name.lower() not in skip: return name
    return ""
