#!/usr/bin/env python3
"""Run tests/layout.html (kit anchor / layout geometry vs QML) headless.

  scripts/layout-tests.py      # prints PASS / FAIL per case; exit 1 on failure

Serves the repo on 127.0.0.1 and stops what it starts (by PID).
"""
import html
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fidelity  # noqa: E402


def main() -> None:
    profile = fidelity.CACHE / "chromium-profile"
    profile.mkdir(parents=True, exist_ok=True)
    with fidelity.serve(fidelity.REPO) as url:
        out = subprocess.run([fidelity.chromium(), "--headless=new", "--disable-gpu", "--no-first-run", f"--user-data-dir={profile}",
                              "--force-device-scale-factor=1", "--window-size=800,600", "--virtual-time-budget=4000",
                              "--dump-dom", f"{url}/tests/layout.html"], capture_output=True, text=True, timeout=90).stdout
    m = re.search(r'<pre id="result">(.*?)</pre>', out, re.S)
    text = html.unescape(m.group(1)) if m else "no result (page failed to load?)"
    print(text)
    sys.exit(0 if "PASSED" in text and "FAIL" not in text else 1)


if __name__ == "__main__":
    main()
