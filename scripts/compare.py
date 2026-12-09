#!/usr/bin/env python3
"""Compare a workbench mockup with a screenshot of the real QML.

  scripts/compare.py --mock 'round=omatinta-baseline&variant=current&theme=ethereal&radius=0&user=0&motion=0' \\
                     --qml ~/dev/linux/omatinta/preview.png
  scripts/compare.py --mock 'round=omatinta-r3&variant=a&theme=tokyo-night' --qml shot.png --out .cache/compare/r3-a
  scripts/compare.py --mock '...' --qml shot.png --crop 0,0,940,900

The mock is rendered single-view with capture=key (no chrome, magenta
backdrop) and decor=0 (window client area only, as a QML window grab is), in
headless Chromium at the screenshot's size. If the query names no frame, the
frame is window-<W>x<H> from the screenshot (after --crop), so the mock lays
out at exactly the QML window's size.

Writes to --out (default .cache/compare/<round>-<variant>):
  side.png   QML | mock | diff
  onion.png  mock at 50% over the QML (misplaced edges show as ghosts)
  diff.png   per-pixel difference, amplified x4
  mock.png, qml.png and report.json (sizes, % of pixels off by >24 and >64,
  mean difference, score = 100 - %>64).
`scripts/fidelity.py --omatinta` is this check with fixed arguments.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from urllib.parse import parse_qsl, urlencode

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fidelity  # noqa: E402

from PIL import Image, ImageChops, ImageDraw  # noqa: E402

MAGENTA = (255, 0, 255)


def render_mock(pairs: list[tuple[str, str]], size: tuple[int, int], out: Path, wait: int) -> Path:
    profile = fidelity.CACHE / "chromium-profile"
    profile.mkdir(parents=True, exist_ok=True)
    raw = out.with_suffix(".raw.png")
    w, h = size
    with fidelity.serve(fidelity.REPO) as url:
        subprocess.run([fidelity.chromium(), "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                        f"--user-data-dir={profile}", "--force-device-scale-factor=1", "--font-render-hinting=none",
                        f"--window-size={w + 200},{h + 200}", f"--virtual-time-budget={wait}",
                        "--default-background-color=ff00ffff", f"--screenshot={raw}",
                        f"{url}/workbench.html?{urlencode(pairs)}"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
    if not raw.exists():
        sys.exit("compare: Chromium wrote no screenshot")
    im = Image.open(raw).convert("RGB")
    raw.unlink()
    # The frame sits at the top-left of a magenta page; crop to its box.
    mask = ImageChops.difference(im, Image.new("RGB", im.size, MAGENTA)).convert("L").point(lambda v: 255 if v > 8 else 0)
    box = mask.getbbox()
    if not box:
        sys.exit("compare: the mock rendered nothing (bad round/variant?)")
    im = im.crop((box[0], box[1], box[0] + w, box[1] + h)) if (box[2] - box[0]) >= w - 2 else im.crop(box)
    im.save(out)
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--mock", required=True, help="workbench query, e.g. 'round=omatinta-r3&variant=a&theme=tokyo-night'")
    ap.add_argument("--qml", required=True, type=Path, help="screenshot of the QML window (client area)")
    ap.add_argument("--crop", help="x,y,w,h: crop the screenshot first (e.g. to cut a window border or a second monitor)")
    ap.add_argument("--out", type=Path, help="output folder (default .cache/compare/<round>-<variant>)")
    ap.add_argument("--wait", type=int, default=8000, help="virtual time budget in ms")
    args = ap.parse_args()

    qml = Image.open(args.qml).convert("RGB")
    if args.crop:
        x, y, w, h = (int(v) for v in args.crop.split(","))
        qml = qml.crop((x, y, x + w, y + h))
    q = args.mock.split("?", 1)[1] if "?" in args.mock else args.mock
    pairs = [(k, v) for k, v in parse_qsl(q.lstrip("#"), keep_blank_values=True) if k not in ("capture", "view", "zoom", "decor", "labels", "spec")]
    keys = dict(pairs)
    if "frame" not in keys:
        pairs.append(("frame", f"window-{qml.width}x{qml.height}"))
    pairs += [("capture", "key"), ("decor", "0"), ("zoom", "100")]
    out_dir = args.out or fidelity.CACHE.parent / "compare" / f"{keys.get('round', 'round')}-{keys.get('variant', 'default')}"
    out_dir.mkdir(parents=True, exist_ok=True)

    mock = Image.open(render_mock(pairs, qml.size, out_dir / "mock.png", args.wait)).convert("RGB")
    qml.save(out_dir / "qml.png")
    if mock.size != qml.size:
        print(f"compare: size mismatch, QML {qml.width}×{qml.height} vs mock {mock.width}×{mock.height}; comparing the overlap", file=sys.stderr)
    w, h = min(mock.width, qml.width), min(mock.height, qml.height)
    a, b = qml.crop((0, 0, w, h)), mock.crop((0, 0, w, h))
    diff = ImageChops.difference(a, b)
    gray = diff.convert("L")
    hist = gray.histogram()
    total = w * h
    over24 = sum(hist[24:]) / total * 100
    over64 = sum(hist[64:]) / total * 100
    mean = sum(i * n for i, n in enumerate(hist)) / total
    amp = diff.point(lambda v: min(255, v * 4))
    amp.save(out_dir / "diff.png")
    Image.blend(a, b, 0.5).save(out_dir / "onion.png")
    pad, head = 12, 24
    side = Image.new("RGB", (w * 3 + pad * 4, h + head + pad), (24, 25, 28))
    for i, (im, title) in enumerate(((a, f"QML ({args.qml.name})"), (b, "mock (workbench)"), (amp, "diff x4"))):
        side.paste(im, (pad + i * (w + pad), head))
        ImageDraw.Draw(side).text((pad + i * (w + pad), 6), title, fill=(230, 230, 230))
    side.save(out_dir / "side.png")
    report = {
        "mock": urlencode(pairs), "qml": str(args.qml), "crop": args.crop,
        "qml_size": list(qml.size), "mock_size": list(mock.size), "compared": [w, h],
        "over24_pct": round(over24, 2), "over64_pct": round(over64, 2), "mean_diff": round(mean, 2),
        "score": round(100 - over64, 2),
    }
    (out_dir / "report.json").write_text(json.dumps(report, indent=1) + "\n")
    print(f"score {report['score']}  >24: {over24:.2f}%  >64: {over64:.2f}%  mean: {mean:.2f}  -> {out_dir}/side.png")


if __name__ == "__main__":
    main()
