#!/usr/bin/env python3
"""Bundle the workbench into a self-contained static folder (an artifact, a
zip, any static host).

  scripts/bundle.py omatinta-r3 .cache/bundle
  scripts/bundle.py omatinta-r3 .cache/bundle --variant a --frame window-940x900 --radius 12
  scripts/bundle.py omatinta-r3 .cache/bundle --rounds omatinta-r3,omatinta-baseline
  scripts/bundle.py omatinta-r3 .cache/bundle --view r3-compare

Copies kit/, workbench/, explorer.css, assets/themes, the icon, mockups/_shared and the
round folders, rewrites mockups/index.js to just those rounds, and writes
index.html from workbench.html with a boot script:

  OPE_BUNDLE    the workbench keeps its state in memory and writes `#name`
                (only a plain hash survives in an artifact URL)
  OPE_DEFAULTS  the query the page opens with (round, variant, frame, theme,
                and radius only when --radius overrides the per-theme value)
  OPE_VIEWS     named views: <r>, <r>-<variant>, <r>-compare, <r>-matrix,
                where <r> drops the rounds' shared "<app>-" prefix (r3,
                baseline, ...). Open one as index.html#r3-a.

Theme data: this machine's (kit/generated/local/, assets/local/) when
scripts/gen-tokens.py has written it, so the bundle shows your own themes;
--portable ships only the committed snapshot of Omarchy's system themes.

The shell font (JetBrainsMono Nerd Font, found with fc-match) is embedded as
WOFF2 (TTF if fontTools is missing) so text measures the same on machines
without it; --no-font skips that. Writes manifest.json (files, bytes, total)
and prints the total size.

OUT_DIR must be empty, missing, or an earlier bundle (it has our manifest).
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
GENERATOR = "omarchy-plugin-explorer/scripts/bundle.py"
COPY = ["kit", "workbench", "explorer.css", "assets/themes", "assets/icon.svg", "assets/icon-dark.svg", "mockups/_shared"]
SKIP = {"__pycache__", ".DS_Store"}
PORTABLE_SKIP = SKIP | {"local"}  # kit/generated/local/


def round_info(rid: str) -> dict:
    src = (REPO / "mockups" / rid / "round.js").read_text()
    body = src[src.find("export default"):]
    variants = re.findall(r'^\s*\{\s*id:\s*"([^"]+)"', body, re.M)
    flow = re.search(r'\bflow:\s*\[([^\]]*)\]', body)
    flow_ids = re.findall(r'"([^"]+)"', flow.group(1)) if flow else []
    return {"id": rid, "variants": variants, "flow": [v for v in flow_ids if v in variants]}


def short_names(ids: list[str]) -> dict[str, str]:
    prefix = ids[0].split("-", 1)[0] + "-" if "-" in ids[0] else ""
    if prefix and all(i.startswith(prefix) and len(i) > len(prefix) for i in ids):
        return {i: i[len(prefix):] for i in ids}
    return {i: i for i in ids}


def copy_tree(src: Path, dst: Path, skip: set = SKIP) -> None:
    if src.is_file():
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        return
    shutil.copytree(src, dst, ignore=lambda d, names: [n for n in names if n in skip], dirs_exist_ok=True)


def theme_data_file(portable: bool) -> Path:
    local = REPO / "kit/generated/local/themes.js"
    return local if local.is_file() and not portable else REPO / "kit/generated/themes.js"


def font_faces(out: Path, portable: bool) -> str:
    family = json.loads(re.search(r"export default (\{.*\})\s*;?\s*$", theme_data_file(portable).read_text(), re.S).group(1)) \
        .get("machine", {}).get("fontFamily", "JetBrainsMono Nerd Font")
    faces = []
    for weight, style in ((400, "Regular"), (700, "Bold")):
        try:
            path = subprocess.run(["fc-match", "-f", "%{file}", f"{family}:style={style}"], capture_output=True, text=True, timeout=10).stdout.strip()
        except (OSError, subprocess.TimeoutExpired):
            path = ""
        if not path or family.split()[0].lower() not in Path(path).name.lower():
            print(f"bundle: {family} {style} not found; the page falls back to monospace", file=sys.stderr)
            continue
        (out / "fonts").mkdir(exist_ok=True)
        try:
            from fontTools.ttLib import TTFont
            dst = out / "fonts" / (Path(path).stem + ".woff2")
            font = TTFont(path)
            font.flavor = "woff2"
            font.save(dst)
            fmt = "woff2"
        except Exception:  # noqa: BLE001 - no fontTools/brotli: ship the TTF
            dst = out / "fonts" / Path(path).name
            shutil.copy2(path, dst)
            fmt = "truetype"
        faces.append(f'@font-face {{ font-family: "{family}"; src: url("fonts/{dst.name}") format("{fmt}"); font-weight: {weight}; font-style: normal; font-display: block; }}')
    return "\n".join(faces)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("round", help="round the page opens on, e.g. omatinta-r3")
    ap.add_argument("out", type=Path, help="output folder")
    ap.add_argument("--rounds", help="comma-separated rounds to include (default: just ROUND)")
    ap.add_argument("--variant", help="variant to open (default: the round's flow start, else its first)")
    ap.add_argument("--frame", help="frame id, e.g. window-940x900 or window-1200x800")
    ap.add_argument("--radius", type=int, help="override Hyprland rounding for every theme (default: each theme's own)")
    ap.add_argument("--theme", help="theme id (default: the machine's current theme)")
    ap.add_argument("--zoom", type=int, help="zoom percent")
    ap.add_argument("--view", help="named view to open instead, e.g. r3-compare (see OPE_VIEWS)")
    ap.add_argument("--no-font", action="store_true", help="don't embed the shell font")
    ap.add_argument("--portable", action="store_true", help="only the committed snapshot of Omarchy's system themes, not this machine's")
    args = ap.parse_args()

    rounds = [r.strip() for r in (args.rounds or args.round).split(",") if r.strip()]
    if args.round not in rounds:
        rounds.insert(0, args.round)
    for rid in rounds:
        if not (REPO / "mockups" / rid / "round.js").exists():
            sys.exit(f"bundle: no mockups/{rid}/round.js")
    info = {rid: round_info(rid) for rid in rounds}
    main_round = info[args.round]
    if args.variant and args.variant not in main_round["variants"]:
        sys.exit(f"bundle: {args.round} has no variant {args.variant!r} ({', '.join(main_round['variants'])})")

    out: Path = args.out
    if out.exists() and any(out.iterdir()):
        manifest = out / "manifest.json"
        try:
            ours = json.loads(manifest.read_text()).get("generator") == GENERATOR
        except (OSError, ValueError):
            ours = False
        if not ours:
            sys.exit(f"bundle: {out} is not empty and is not an earlier bundle; pick another folder")
        shutil.rmtree(out)
    out.mkdir(parents=True, exist_ok=True)

    for rel in COPY:
        copy_tree(REPO / rel, out / rel, PORTABLE_SKIP if args.portable else SKIP)
    if not args.portable and (REPO / "assets/local").is_dir() and (REPO / "kit/generated/local").is_dir():
        copy_tree(REPO / "assets/local", out / "assets/local")
    for rid in rounds:
        copy_tree(REPO / "mockups" / rid, out / "mockups" / rid)

    # mockups/index.js: only the bundled rounds, in the registry's order.
    index = (REPO / "mockups/index.js").read_text().splitlines()
    kept = [ln for ln in index if not (m := re.search(r'\{\s*id:\s*"([^"]+)"', ln)) or m.group(1) in rounds]
    (out / "mockups/index.js").write_text("\n".join(kept) + "\n")

    # Named views and the opening query.
    names = short_names(rounds)
    views: dict[str, str] = {}
    for rid in rounds:
        n, r = names[rid], info[rid]
        views[n] = f"round={rid}"
        for v in r["variants"]:
            views[f"{n}-{v}"] = f"round={rid}&variant={v}"
        views[f"{n}-compare"] = f"round={rid}&view=compare"
        views[f"{n}-matrix"] = f"round={rid}&view=matrix"
    variant = args.variant or (main_round["flow"] or main_round["variants"] or [""])[0]
    defaults = [("round", args.round)] + ([("variant", variant)] if variant else [])
    for key in ("frame", "radius", "theme", "zoom"):
        if getattr(args, key) is not None:
            defaults.append((key, str(getattr(args, key))))
    default_query = "&".join(f"{k}={v}" for k, v in defaults)
    if args.view and args.view not in views:
        sys.exit(f"bundle: no view {args.view!r}; views: {', '.join(views)}")
    start = args.view or (f"{names[args.round]}-{variant}" if variant else names[args.round])

    faces = "" if args.no_font else font_faces(out, args.portable)
    boot = (
        "<script>\n"
        "// scripts/bundle.py: state stays in memory; the URL carries only #view.\n"
        "window.OPE_BUNDLE = true;\n"
        f"window.OPE_DEFAULTS = {json.dumps(default_query)};\n"
        f"window.OPE_VIEWS = {json.dumps(views, indent=1)};\n"
        f"window.OPE_START = {json.dumps(start)};\n"
        "if (!location.hash) { try { history.replaceState(null, \"\", \"#\" + window.OPE_START); } catch (e) { /* sandboxed */ } }\n"
        "</script>\n"
    )
    page = (REPO / "workbench.html").read_text()
    if faces:
        page = page.replace("</head>", f"<style>\n{faces}\n</style>\n</head>", 1)
    page = page.replace("<script type=\"module\"", boot + "<script type=\"module\"", 1)
    page = re.sub(r"<title>.*?</title>", f"<title>{args.round} · workbench</title>", page, count=1)
    (out / "index.html").write_text(page)

    files = sorted(p for p in out.rglob("*") if p.is_file() and p.name != "manifest.json")
    entries = [{"path": p.relative_to(out).as_posix(), "bytes": p.stat().st_size} for p in files]
    total = sum(e["bytes"] for e in entries)
    (out / "manifest.json").write_text(json.dumps({
        "generator": GENERATOR, "round": args.round, "rounds": rounds, "start": start,
        "defaults": default_query, "views": views, "files": entries, "total_bytes": total,
    }, indent=1) + "\n")
    print(f"bundle: {out} · {len(entries)} files · {total / 1e6:.2f} MB · opens #{start}")
    print(f"views: {', '.join(views)}")


if __name__ == "__main__":
    main()
