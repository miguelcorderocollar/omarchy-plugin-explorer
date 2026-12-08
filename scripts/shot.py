#!/usr/bin/env python3
"""Screenshot an explorer page in headless Chromium (served from 127.0.0.1).

  scripts/shot.py 'workbench.html?round=omatinta-baseline&capture=1' out.png --size 1000x960
  scripts/shot.py 'gallery.html?theme=nord&radius=8' out.png

Starts a local server for the repo, waits for the page, writes the PNG, and
stops everything it started (by PID). Add `capture=1` to drop explorer chrome.
"""
import argparse
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fidelity  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("page", help="path + query relative to the repo root, e.g. 'gallery.html?theme=nord'")
    ap.add_argument("out", type=Path)
    ap.add_argument("--size", default="1280x1000", help="viewport WxH (default 1280x1000)")
    ap.add_argument("--wait", type=int, default=6000, help="virtual time budget in ms")
    args = ap.parse_args()
    w, h = args.size.lower().split("x")
    profile = fidelity.CACHE / "chromium-profile"
    profile.mkdir(parents=True, exist_ok=True)
    with fidelity.serve(fidelity.REPO) as url:
        proc = subprocess.Popen([fidelity.chromium(), "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                                 f"--user-data-dir={profile}", "--force-device-scale-factor=1", f"--window-size={w},{h}",
                                 f"--virtual-time-budget={args.wait}", f"--screenshot={args.out.resolve()}", f"{url}/{args.page.lstrip('/')}"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        try:
            proc.wait(timeout=90)
        except subprocess.TimeoutExpired:
            import os, signal
            os.killpg(proc.pid, signal.SIGTERM)
            proc.wait(timeout=10)
    print(args.out)


if __name__ == "__main__":
    main()
