"""Programs that are recording right now."""
def pids():
    import comtypes; from pycaw.pycaw import AudioUtilities, IAudioSessionControl2, IAudioSessionManager2
    try: comtypes.CoInitialize()
    except OSError: pass
    m = AudioUtilities.GetMicrophone().Activate(IAudioSessionManager2._iid_, comtypes.CLSCTX_ALL, None).QueryInterface(IAudioSessionManager2).GetSessionEnumerator()
    for i in range(m.GetCount()):
        s = m.GetSession(i).QueryInterface(IAudioSessionControl2)
        if s.GetState() == 1: yield s.GetProcessId()
