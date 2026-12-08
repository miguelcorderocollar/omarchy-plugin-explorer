#!/usr/bin/env python3
"""Screenshot an explorer page in headless Chromium (served from 127.0.0.1).

  scripts/shot.py 'workbench.html?round=omatinta-baseline&capture=1' out.png --size 1000x960
  scripts/shot.py 'gallery.html?theme=nord&radius=8' out.png

Starts a local server for the repo, waits for the page, writes the PNG, and
stops everything it started (by PID). Add `capture=1` to drop explorer chrome:
the backdrop is then a flat neutral color and the PNG is cropped to the
frames plus --pad px (--no-crop keeps the full viewport). Compare and matrix
captures keep a title strip per frame (`labels=0` hides it, `labels=notes`
adds the notes). Make --size big enough for the whole view; the crop only
removes backdrop.
"""
import argparse
import subprocess
from urllib.parse import parse_qs, urlsplit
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
    ap.add_argument("--pad", type=int, default=16, help="backdrop margin kept around the frames when cropping (default 16)")
    ap.add_argument("--no-crop", action="store_true", help="keep the whole viewport for capture=1 pages")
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
    capture = parse_qs(urlsplit(args.page).query).get("capture", [""])[0]
    if capture == "1" and not args.no_crop and args.out.exists():
        crop(args.out, args.pad)
    print(args.out)


BACKDROP = (0x18, 0x19, 0x1C)  # explorer.css, body.ope-capture


def crop(path: Path, pad: int) -> None:
    """Trim the flat capture backdrop down to the content plus `pad` px."""
    from PIL import Image, ImageChops
    im = Image.open(path).convert("RGB")
    box = ImageChops.difference(im, Image.new("RGB", im.size, BACKDROP)).getbbox()
    if not box:
        return
    l, t, r, b = box
    im.crop((max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad))).save(path)


if __name__ == "__main__":
    main()
