"""Write a session for a look at the scene without the microphone: python -m tools.session <folder> [en|de|ru]"""
import datetime as dt, pathlib, sys
from jarvis import brain
from jarvis.config import CFG
from jarvis.paths import save
CFG["lang"] = sys.argv[2] if len(sys.argv) > 2 else "en"; brain.facts()
d = brain.compose(dt.datetime.now(), 42, {}); p = pathlib.Path(sys.argv[1]); p.mkdir(parents=True, exist_ok=True); save(p / "session.json", d); save(p / "go.json", {"go": 1}); print(d["hello"], d["opener"]["dur"], d["headlines"][:3], d["facts"]["sys"])
