#!/usr/bin/env python3
"""Log Qt's text metrics for the shell font (isolated offscreen Quickshell)."""
import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import qmlprofile

data = qmlprofile.load_themes()
theme = next(t for t in data["themes"] if t["id"] == "tokyo-night")
with tempfile.TemporaryDirectory(prefix="ope-probe-") as tmp:
    root = qmlprofile.build_profile(theme, radius=0, scene="probe.qml", root=Path(tmp))
    res = qmlprofile.run_scene(root, {}, timeout=40)
for line in res.stdout.splitlines():
    if "PROBE_JSON " in line:
        print(json.dumps(json.loads(line.split("PROBE_JSON ", 1)[1]), indent=1))
        break
else:
    print(res.stdout[-4000:])
    sys.exit(1)
