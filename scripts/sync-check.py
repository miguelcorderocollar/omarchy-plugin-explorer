#!/usr/bin/env python3
"""Diff the installed Omarchy shell sources against the snapshot the kit mirrors.

upstream/omarchy-shell/ holds a copy of the QML the kit was last synced to
(shell/Ui, shell/Commons, the dev gallery and the bar). After an Omarchy
update, this shows exactly what changed upstream, so the kit can follow it:

  scripts/sync-check.py            # summary: changed / added / removed files
  scripts/sync-check.py --diff     # plus the unified diff
  scripts/sync-check.py --update   # after porting: refresh the snapshot

Reads $OMARCHY_PATH (default /usr/share/omarchy); never writes there.
"""
import argparse
import difflib
import os
import shutil
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SNAPSHOT = REPO / "upstream" / "omarchy-shell"
OMARCHY = Path(os.environ.get("OMARCHY_PATH") or "/usr/share/omarchy")
TRACKED = ["shell/Ui", "shell/Commons", "shell/plugins/dev-gallery", "shell/plugins/bar/Bar.qml"]


def files(root: Path) -> dict:
    out = {}
    for rel in TRACKED:
        p = root / rel
        if p.is_file():
            out[rel] = p
        elif p.is_dir():
            for f in sorted(p.rglob("*")):
                if f.is_file():
                    out[str(f.relative_to(root))] = f
    return out


def version() -> str:
    """Package version (pacman) and the version file, which can lag behind."""
    v = OMARCHY / "version"
    file_v = v.read_text().strip() if v.is_file() else "unknown"
    try:
        pkg = subprocess.run(["pacman", "-Q", "omarchy"], capture_output=True, text=True, timeout=10).stdout.split()
    except (OSError, subprocess.TimeoutExpired):
        pkg = []
    return f"{pkg[1]} (version file {file_v})" if len(pkg) == 2 else file_v


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--diff", action="store_true", help="print unified diffs")
    ap.add_argument("--update", action="store_true", help="replace the snapshot with the installed sources")
    args = ap.parse_args()

    live = files(OMARCHY)
    if not live:
        sys.exit(f"sync-check: no Omarchy shell sources under {OMARCHY}")

    if args.update:
        if SNAPSHOT.exists():
            shutil.rmtree(SNAPSHOT)
        for rel, src in live.items():
            dst = SNAPSHOT / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
        (SNAPSHOT / "VERSION").write_text(version() + "\n")
        print(f"sync-check: snapshot updated ({len(live)} files, Omarchy {version()})")
        return

    snap = files(SNAPSHOT)
    pinned = (SNAPSHOT / "VERSION").read_text().strip() if (SNAPSHOT / "VERSION").is_file() else "?"
    changed = [r for r in live if r in snap and live[r].read_bytes() != snap[r].read_bytes()]
    added = [r for r in live if r not in snap]
    removed = [r for r in snap if r not in live]
    print(f"snapshot: Omarchy {pinned}   installed: Omarchy {version()}")
    for label, group in (("changed", changed), ("added", added), ("removed", removed)):
        for r in group:
            print(f"  {label:8} {r}")
    if not (changed or added or removed):
        print("  in sync")
        return
    if args.diff:
        for r in changed + added + removed:
            a = snap[r].read_text(errors="replace").splitlines(keepends=True) if r in snap else []
            b = live[r].read_text(errors="replace").splitlines(keepends=True) if r in live else []
            sys.stdout.writelines(difflib.unified_diff(a, b, f"snapshot/{r}", f"installed/{r}"))
    sys.exit(1)


if __name__ == "__main__":
    main()
