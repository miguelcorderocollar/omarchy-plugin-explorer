#!/usr/bin/env python3
"""Dump the rendered tree of one workbench variant: QML types, key props,
geometry and text.

  scripts/spec.py 'round=omatinta-r3&variant=a' > spec.json
  scripts/spec.py 'round=omatinta-r3&variant=a&theme=nord' --outline
  scripts/spec.py 'workbench.html?round=omatinta-r3&variant=c' --outline-file .cache/r3-c.txt

The query is a workbench query (a leading 'workbench.html?' or '?' is fine);
it is rendered single-view with spec=1 in headless Chromium. Every node is a
kit component tagged with its QML type (compositions list the types they are
built from in "bases"). x/y/w/h are px from the frame's client area (the QML
root item). The JSON on stdout has the tree plus a compact "outline" (one
line per node, two spaces per level); --outline prints only the outline.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import parse_qsl, urlencode

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fidelity  # noqa: E402


def query_of(arg: str) -> list[tuple[str, str]]:
    q = arg.split("?", 1)[1] if "?" in arg else arg
    q = q.lstrip("#")
    return parse_qsl(q, keep_blank_values=True)


def render_spec(query: str, size: str = "1600x1400", wait: int = 10000) -> dict:
    pairs = [(k, v) for k, v in query_of(query) if k not in ("spec", "view", "capture", "zoom")]
    pairs += [("spec", "1"), ("capture", "1"), ("zoom", "100")]
    w, h = size.lower().split("x")
    profile = fidelity.CACHE / "chromium-profile"
    profile.mkdir(parents=True, exist_ok=True)
    with fidelity.serve(fidelity.REPO) as url:
        page = f"{url}/workbench.html?{urlencode(pairs)}"
        out = subprocess.run([fidelity.chromium(), "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                              f"--user-data-dir={profile}", "--force-device-scale-factor=1", f"--window-size={w},{h}",
                              f"--virtual-time-budget={wait}", "--dump-dom", page],
                             capture_output=True, text=True, timeout=120)
    m = re.search(r'<script type="application/json" id="ope-spec">(.*?)</script>', out.stdout, re.S)
    if not m:
        sys.exit("spec: the page wrote no spec (bad round/variant id, or it did not settle; try --wait)")
    return json.loads(html.unescape(m.group(1)) if "&quot;" in m.group(1) else m.group(1))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("query", help="workbench query, e.g. 'round=omatinta-r3&variant=a&theme=nord'")
    ap.add_argument("--outline", action="store_true", help="print only the indented outline")
    ap.add_argument("--outline-file", type=Path, help="also write the outline to this file")
    ap.add_argument("--size", default="1600x1400", help="viewport WxH; big enough for the frame (default 1600x1400)")
    ap.add_argument("--wait", type=int, default=10000, help="virtual time budget in ms")
    args = ap.parse_args()
    spec = render_spec(args.query, args.size, args.wait)
    if args.outline_file:
        args.outline_file.parent.mkdir(parents=True, exist_ok=True)
        args.outline_file.write_text(spec["outline"] + "\n")
    if args.outline:
        print(spec["outline"])
    else:
        json.dump(spec, sys.stdout, indent=1, ensure_ascii=False)
        print()


if __name__ == "__main__":
    main()
