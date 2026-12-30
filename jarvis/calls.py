"""Is the microphone used by another program right now (a call, dictation)? Then people are not talking to us."""
def _sessions():
    import comtypes; from pycaw.pycaw import AudioUtilities, IAudioSessionControl2, IAudioSessionManager2
    try: comtypes.CoInitialize()
    except OSError: pass
    m = AudioUtilities.GetMicrophone().Activate(IAudioSessionManager2._iid_, comtypes.CLSCTX_ALL, None).QueryInterface(IAudioSessionManager2).GetSessionEnumerator()
    for i in range(m.GetCount()):
        s = m.GetSession(i).QueryInterface(IAudioSessionControl2)
        if s.GetState() == 1: yield s.GetProcessId()


def who(own, skip=()):
    """→ name of the program that is recording, or ''."""
    import psutil
    try: pids = [p for p in _sessions() if p and p not in own]
    except Exception: return ""                                   # no microphone or the audio service is restarting
    for p in pids:
        try: name = psutil.Process(p).name().removesuffix(".exe")
        except psutil.Error: continue
        if name.lower() not in skip: return name
    return ""
