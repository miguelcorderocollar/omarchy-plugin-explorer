#!/usr/bin/env python3
"""Fidelity check: the real QML dev-gallery vs the HTML gallery, per theme.

For each (theme, radius, base size) case it:
  1. renders Omarchy's own GalleryPanel.qml in an isolated, offscreen
     Quickshell profile (scripts/qmlprofile.py; never the live shell),
  2. screenshots gallery.html?capture=key with the same knobs in headless
     Chromium (served from 127.0.0.1 by a server this script starts and
     stops by PID),
  3. writes QML | HTML | diff side by side plus numbers to the output dir.

Usage:
  scripts/fidelity.py                          # default matrix
  scripts/fidelity.py --theme catppuccin-latte --radius 8 --base 13
  scripts/fidelity.py --out docs/fidelity      # keep results in the repo
  scripts/fidelity.py --omatinta               # baseline mockup vs Omatinta's preview.png

Needs: quickshell, chromium, python3 with Pillow.
"""

from __future__ import annotations

import argparse
import contextlib
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import qmlprofile  # noqa: E402

from PIL import Image, ImageChops, ImageDraw  # noqa: E402

REPO = qmlprofile.REPO
CACHE = REPO / ".cache/fidelity"
DEFAULT_CASES = [
    ("tokyo-night", 0, None),        # dark, square
    ("catppuccin-latte", 8, None),   # light, rounded
    ("hackerman", 0, None),          # gradient popup borders
    ("rose-pine", 12, 13),           # light, large radius, bigger base size
]
MAGENTA = (255, 0, 255)
WIDTH = 720


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@contextlib.contextmanager
def serve(root: Path):
    port = free_port()
    proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "--directory", str(root)],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        for _ in range(50):
            with contextlib.suppress(OSError), socket.create_connection(("127.0.0.1", port), timeout=0.2):
                break
            time.sleep(0.1)
        yield f"http://127.0.0.1:{port}"
    finally:
        os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=10)


def chromium() -> str:
    for name in ("chromium", "google-chrome-stable", "google-chrome", "chrome"):
        path = shutil.which(name)
        if path:
            return path
    sys.exit("fidelity: no chromium/chrome on PATH")


def html_capture(base_url: str, theme: str, radius: int, base: int | None, out: Path, height: int = 6000) -> Path:
    query = f"theme={theme}&radius={radius}&user=0&gaps=4&motion=0&capture=key" + (f"&base={base}" if base else "")
    profile = CACHE / "chromium-profile"
    profile.mkdir(parents=True, exist_ok=True)
    raw = out.with_suffix(".raw.png")
    cmd = [chromium(), "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
           "--no-default-browser-check", f"--user-data-dir={profile}", "--force-device-scale-factor=1",
           "--font-render-hinting=none", f"--window-size={WIDTH},{height}", "--virtual-time-budget=8000",
           "--default-background-color=ff00ffff", f"--screenshot={raw}", f"{base_url}/gallery.html?{query}"]
    proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        proc.wait(timeout=90)
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=10)
    im = Image.open(raw).convert("RGB")
    # Crop to the window: the page body is magenta in capture mode.
    w, h = im.size
    px = im.load()
    bottom = h
    while bottom > 0 and px[w // 2, bottom - 1] == MAGENTA and px[5, bottom - 1] == MAGENTA:
        bottom -= 1
    im.crop((0, 0, WIDTH, bottom)).save(out)
    raw.unlink(missing_ok=True)
    return out


def qml_capture(theme: dict, radius: int, base: int | None, out: Path) -> tuple[Path, dict]:
    root = CACHE / f"profile-{theme['id']}"
    if root.exists():
        shutil.rmtree(root)
    qmlprofile.build_profile(theme, radius=radius, gaps_out=4, base_size=base, root=root)
    res = qmlprofile.run_scene(root, {"OPE_CAPTURE": str(out), "OPE_WIDTH": str(WIDTH), "OPE_HEIGHT": "6000"}, timeout=90)
    info = {}
    for line in res.stdout.splitlines():
        if "OPE_TOKENS " in line:
            info = json.loads(line.split("OPE_TOKENS ", 1)[1])
    if not out.exists():
        (out.with_suffix(".log")).write_text(res.stdout)
        sys.exit(f"fidelity: QML capture failed for {theme['id']} (see {out.with_suffix('.log')})")
    # The window is rendered tall; keep the gallery's own height.
    if info.get("windowHeight"):
        im = Image.open(out)
        im.crop((0, 0, WIDTH, min(im.height, int(info["windowHeight"])))).save(out)
    return out, info


def compare(qml: Path, html: Path, out: Path) -> dict:
    a = Image.open(qml).convert("RGB")
    b = Image.open(html).convert("RGB")
    h = max(a.height, b.height)
    canvas_a = Image.new("RGB", (WIDTH, h), MAGENTA); canvas_a.paste(a, (0, 0))
    canvas_b = Image.new("RGB", (WIDTH, h), MAGENTA); canvas_b.paste(b, (0, 0))
    diff = ImageChops.difference(canvas_a, canvas_b)
    gray = diff.convert("L")
    hist = gray.histogram()
    total = WIDTH * h
    over = lambda t: sum(hist[t:]) / total  # noqa: E731
    heat = gray.point(lambda v: 0 if v < 24 else min(255, v * 3))
    heat_rgb = Image.merge("RGB", (heat, Image.new("L", heat.size, 0), Image.new("L", heat.size, 0)))
    gap = 12
    side = Image.new("RGB", (WIDTH * 3 + gap * 2, h + 24), (20, 20, 20))
    side.paste(canvas_a, (0, 24)); side.paste(canvas_b, (WIDTH + gap, 24)); side.paste(heat_rgb, (2 * (WIDTH + gap), 24))
    d = ImageDraw.Draw(side)
    for i, label in enumerate(["QML (Omarchy dev-gallery)", "HTML (explorer kit)", "diff"]):
        d.text((i * (WIDTH + gap) + 6, 6), label, fill=(230, 230, 230))
    side.save(out)
    return {
        "qmlHeight": a.height, "htmlHeight": b.height,
        "pixelsOver24": round(over(24), 4), "pixelsOver64": round(over(64), 4),
        "meanAbsDiff": round(sum(i * c for i, c in enumerate(hist)) / total, 2),
    }


def omatinta_preview() -> Path:
    """Omatinta's own QML render: $OMATINTA_DIR/preview.png, else a sibling
    checkout (../omatinta next to this repo)."""
    root = Path(os.environ["OMATINTA_DIR"]) if os.environ.get("OMATINTA_DIR") else REPO.parent / "omatinta"
    return root / "preview.png"


def omatinta_check(out_dir: Path, preview: Path) -> None:
    """Workbench baseline round vs Omatinta's preview.png (QML render)."""
    if not preview.exists():
        sys.exit(f"fidelity: {preview} not found; clone https://github.com/miguelcorderocollar/omatinta "
                 "next to this repo, set OMATINTA_DIR, or pass --omatinta-preview")
    html = out_dir / "omatinta-baseline.html.png"
    page = "workbench.html?round=omatinta-baseline&variant=current&theme=ethereal&radius=0&user=0&motion=0&capture=key&decor=0"
    profile = CACHE / "chromium-profile"
    profile.mkdir(parents=True, exist_ok=True)
    with serve(REPO) as url:
        subprocess.run([chromium(), "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={profile}",
                        "--force-device-scale-factor=1", "--window-size=940,900", "--virtual-time-budget=8000",
                        f"--screenshot={html}", f"{url}/{page}"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    a = Image.open(preview).convert("RGB")
    b = Image.open(html).convert("RGB").crop((0, 0, a.width, a.height))
    hist = ImageChops.difference(a, b).convert("L").histogram()
    total = a.width * a.height
    side = Image.new("RGB", (a.width * 2 + 12, a.height + 24), (20, 20, 20))
    side.paste(a, (0, 24)); side.paste(b, (a.width + 12, 24))
    d = ImageDraw.Draw(side)
    d.text((6, 6), "QML (omatinta/preview.png)", fill=(230, 230, 230)); d.text((a.width + 18, 6), "HTML (mockups/omatinta-baseline)", fill=(230, 230, 230))
    side.save(out_dir / "omatinta-baseline.compare.png")
    print(f"omatinta-baseline  >24: {sum(hist[24:]) / total * 100:.2f}%  >64: {sum(hist[64:]) / total * 100:.2f}%  -> {out_dir / 'omatinta-baseline.compare.png'}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--theme", action="append", help="theme id (repeatable); default matrix if omitted")
    ap.add_argument("--radius", type=int, default=None, help="Hyprland rounding for --theme cases (default 0)")
    ap.add_argument("--base", type=int, default=None, help="font base-size for --theme cases")
    ap.add_argument("--out", type=Path, default=CACHE / "results")
    ap.add_argument("--omatinta", action="store_true", help="only compare the Omatinta baseline mockup with Omatinta's preview.png")
    ap.add_argument("--omatinta-preview", type=Path, help="Omatinta's preview.png (default $OMATINTA_DIR/preview.png or ../omatinta/preview.png)")
    args = ap.parse_args()
    if args.omatinta:
        args.out.mkdir(parents=True, exist_ok=True)
        omatinta_check(args.out, args.omatinta_preview or omatinta_preview())
        return

    themes = {t["id"]: t for t in qmlprofile.load_themes()["themes"]}
    cases = [(t, args.radius or 0, args.base) for t in args.theme] if args.theme else DEFAULT_CASES
    args.out.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    report = []
    with serve(REPO) as url:
        for theme_id, radius, base in cases:
            if theme_id not in themes:
                sys.exit(f"fidelity: unknown theme {theme_id}")
            tag = f"{theme_id}-r{radius}" + (f"-b{base}" if base else "")
            qml, info = qml_capture(themes[theme_id], radius, base, args.out / f"{tag}.qml.png")
            html = html_capture(url, theme_id, radius, base, args.out / f"{tag}.html.png")
            stats = compare(qml, html, args.out / f"{tag}.compare.png")
            stats.update({"case": tag, "qmlTokens": info, "compare": str(args.out / f"{tag}.compare.png")})
            report.append(stats)
            print(f"{tag:32s} qml {stats['qmlHeight']}px html {stats['htmlHeight']}px  "
                  f">24: {stats['pixelsOver24'] * 100:.2f}%  >64: {stats['pixelsOver64'] * 100:.2f}%  mean {stats['meanAbsDiff']}")
    (args.out / "report.json").write_text(json.dumps(report, indent=1))
    print(f"fidelity: results in {args.out}")


if __name__ == "__main__":
    main()
