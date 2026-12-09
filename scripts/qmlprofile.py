"""Build and run an isolated Quickshell profile that renders Omarchy's own QML.

The profile copies the installed shell/Commons and shell/Ui (and the
dev-gallery plugin) into a scratch directory, gives Quickshell a fake HOME
holding one theme's colors.toml + generated shell.toml, a stub `hyprctl` that
answers Hyprland's rounding / gaps_out, and the user's fontconfig (so
`monospace` resolves as on the desktop). It runs with QT_QPA_PLATFORM=offscreen
and captures with grabToImage, never touching the live shell, theme or
Hyprland config.

Used by scripts/fidelity.py and scripts/qml-probe.py.
"""

from __future__ import annotations

import json
import os
import shutil
import signal
import subprocess
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
OMARCHY_PATH = Path(os.environ.get("OMARCHY_PATH") or "/usr/share/omarchy")
HARNESS = REPO / "fidelity/qml"


def load_themes() -> dict:
    """Read the theme data the explorer uses (a JSON object behind `export default`):
    kit/generated/local/themes.js when this machine generated one, else the
    committed kit/generated/themes.js."""
    local = REPO / "kit/generated/local/themes.js"
    text = (local if local.is_file() else REPO / "kit/generated/themes.js").read_text()
    start = text.index("export default ") + len("export default ")
    return json.loads(text[start:].rstrip().rstrip(";"))


def build_profile(theme: dict, *, radius: int, gaps_out: int = 4, base_size: int | None = None,
                  scene: str = "gallery.qml", root: Path | None = None) -> Path:
    root = Path(root or tempfile.mkdtemp(prefix="ope-qml-"))
    root.mkdir(parents=True, exist_ok=True)
    os.chmod(root, 0o700)
    shell_src = OMARCHY_PATH / "shell"
    for name in ("Commons", "Ui"):
        shutil.copytree(shell_src / name, root / name, dirs_exist_ok=True)
    (root / "plugins/dev-gallery").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(shell_src / "plugins/dev-gallery/GalleryPanel.qml", root / "plugins/dev-gallery/GalleryPanel.qml")
    shutil.copyfile(HARNESS / scene, root / "shell.qml")

    home = root / "home"
    theme_dir = home / ".local/state/omarchy/current/theme"
    theme_dir.mkdir(parents=True, exist_ok=True)
    (theme_dir / "colors.toml").write_text(theme["colorsToml"])
    (theme_dir / "shell.toml").write_text(theme["shellToml"])
    cfg = home / ".config"
    (cfg / "omarchy").mkdir(parents=True, exist_ok=True)
    if base_size:
        (cfg / "omarchy/shell.toml").write_text(f"[font]\nbase-size = {int(base_size)}\n")
    real_fc = Path.home() / ".config/fontconfig"
    if real_fc.is_dir():
        shutil.copytree(real_fc, cfg / "fontconfig", dirs_exist_ok=True)

    stub = root / "bin"
    stub.mkdir(exist_ok=True)
    hyprctl = stub / "hyprctl"
    hyprctl.write_text(
        "#!/bin/sh\n"
        "# Stub: the isolated profile must never talk to the live Hyprland.\n"
        f"printf '%s\\n\\n%s\\n\\n%s\\n' '{{\"option\": \"decoration:rounding\", \"int\": {int(radius)}, \"set\": true}}' "
        f"'{{\"option\": \"general:gaps_out\", \"css\": \"{int(gaps_out)} {int(gaps_out)} {int(gaps_out)} {int(gaps_out)}\", \"set\": true}}' "
        "'{\"option\": \"animations:enabled\", \"bool\": false, \"set\": true}'\n"
    )
    hyprctl.chmod(0o755)
    for d in ("runtime", "xdg-cache", "xdg-data", "xdg-state"):
        (root / d).mkdir(exist_ok=True)
        os.chmod(root / d, 0o700)
    return root


def run_scene(root: Path, env_extra: dict[str, str], timeout: int = 60) -> subprocess.CompletedProcess:
    env = {
        "HOME": str(root / "home"),
        "XDG_CONFIG_HOME": str(root / "home/.config"),
        "XDG_RUNTIME_DIR": str(root / "runtime"),
        "XDG_CACHE_HOME": str(root / "xdg-cache"),
        "XDG_DATA_HOME": str(root / "xdg-data"),
        "XDG_STATE_HOME": str(root / "xdg-state"),
        "OMARCHY_PATH": str(OMARCHY_PATH),
        "PATH": f"{root / 'bin'}:/usr/bin:/bin",
        "QT_QPA_PLATFORM": "offscreen",
        "QT_QUICK_CONTROLS_STYLE": os.environ.get("QT_QUICK_CONTROLS_STYLE", ""),
        "LANG": "en_US.UTF-8",
        "QSG_RHI_BACKEND": "software" if os.environ.get("OPE_SOFTWARE_RHI") else "",
    }
    env = {k: v for k, v in env.items() if v != ""}
    env.update(env_extra)
    # Own process group, so a hang is stopped by our PID only (never by name).
    proc = subprocess.Popen(["quickshell", "--no-color", "-p", str(root / "shell.qml")], env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
    try:
        out, _ = proc.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid, signal.SIGTERM)
        out, _ = proc.communicate(timeout=10)
    return subprocess.CompletedProcess(proc.args, proc.returncode, out, "")
