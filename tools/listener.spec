# pyinstaller tools/listener.spec → build/listener/listener/listener(.exe)
import pathlib, sys
from PyInstaller.utils.hooks import collect_dynamic_libs
R = pathlib.Path(SPECPATH).parent
a = Analysis([str(R / "listen.pyw")], pathex=[str(R)], binaries=collect_dynamic_libs("sherpa_onnx"), datas=[(str(R / "jarvis/silero_vad.onnx"), "jarvis")], hiddenimports=[] if sys.platform == "darwin" else ["pystray._win32", "comtypes.stream"], excludes=["tkinter", "unittest", "pydoc", "setuptools", "matplotlib", "scipy"])
exe = EXE(PYZ(a.pure), a.scripts, [], exclude_binaries=True, name="listener", console=False, icon=None if sys.platform == "darwin" else str(R / "scene/assets/jarvis.ico"))
coll = COLLECT(exe, a.binaries, a.datas, name="listener")
