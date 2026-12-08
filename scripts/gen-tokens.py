#!/usr/bin/env python3
"""Generate the explorer's theme data from the installed Omarchy themes.

For every system theme ($OMARCHY_PATH/themes/*) and user theme
(~/.config/omarchy/themes/*) that ships a colors.toml, this renders the
shell.toml the live shell would read, the same way
`omarchy-theme-set-templates` does at theme-switch time:

  * a theme-shipped shell.toml wins over the template;
  * otherwise ~/.config/omarchy/themed/shell.toml.tpl (if any), else
    $OMARCHY_PATH/default/themed/shell.toml.tpl, is rendered with the palette
    `omarchy-theme-color --all` resolves (the shared alias/fallback cascade);
  * theme-shipped shell.<section>.toml files then replace whole sections.

The raw colors.toml and the rendered shell.toml are written verbatim into
kit/generated/themes.js. All derivation (Commons.Color.loadColors / parseShell,
Commons.Style state tokens, spacing and font scale) happens in kit/tokens.js,
a line-by-line port of the QML, so the browser sees exactly the inputs the
QML singletons see.

Also recorded: the fontconfig `monospace` family (what Style.fontFamily
resolves to), the live Hyprland rounding / gaps_out (read-only `hyprctl
getoption`), and the machine-level ~/.config/omarchy/shell.toml override.

Stdlib only. Never writes outside the repository.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
OMARCHY_PATH = Path(os.environ.get("OMARCHY_PATH") or "/usr/share/omarchy")
HOME = Path.home()
USER_THEMES = HOME / ".config/omarchy/themes"
USER_TEMPLATES = HOME / ".config/omarchy/themed"

MIX_RE = re.compile(r"\{\{\s*(mix(?:_strip|_rgb)?)\s+([A-Za-z0-9_]+)\s+([A-Za-z0-9_]+)\s+([0-9]+(?:\.[0-9]+)?%?)\s*\}\}")
FN_RE = re.compile(r"\{\{\s*(hypr_gradient|gradient_start|shell_gradient)\s+([^}]+?)\s*\}\}")
KEY_RE = re.compile(r"\{\{\s*([A-Za-z0-9_]+?)(_strip|_rgb)?\s*\}\}")
DEG_RE = re.compile(r"^-?[0-9]+(\.[0-9]+)?deg$")


def run(argv: list[str]) -> str | None:
    try:
        out = subprocess.run(argv, capture_output=True, text=True, timeout=10, check=False)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return out.stdout if out.returncode == 0 else None


def resolved_palette(colors_file: Path) -> dict[str, str]:
    """Palette exactly as omarchy-theme-color resolves it for templates."""
    out = run(["omarchy-theme-color", "--file", str(colors_file), "--all"])
    if out is None:
        sys.exit("gen-tokens: omarchy-theme-color is required (it ships with Omarchy)")
    palette = {}
    for line in out.splitlines():
        if "\t" in line:
            key, value = line.split("\t", 1)
            palette[key] = value
    return palette


# ---- template functions (ports of omarchy-theme-set-templates) -------------

def resolve_ref(palette, ref, fallback=""):
    if ref in palette:
        return palette[ref]
    if fallback and fallback in palette:
        return palette[fallback]
    return fallback or ref


def parse_gradient(palette, spec):
    colors, angle = [], ""
    for part in spec.split():
        if DEG_RE.match(part):
            angle = part[:-3]
        else:
            colors.append(palette.get(part.strip(), part.strip()))
    return colors, angle


def color_to_shell_hex(palette, color):
    color = palette.get(color.strip(), color.strip())
    m = re.match(r"^#([0-9A-Fa-f]{6})([0-9A-Fa-f]{2})?$", color)
    if m:
        return "#" + m.group(1)
    m = re.match(r"^[Rr][Gg][Bb][Aa]?\(([0-9A-Fa-f]{6})([0-9A-Fa-f]{2})?\)$", color)
    if m:
        return "#" + m.group(1)
    m = re.match(r"^[Rr][Gg][Bb][Aa]?\(([0-9]+),([0-9]+),([0-9]+)(,[0-9.]+)?\)$", color)
    if m:
        r, g, b = (min(255, int(m.group(i))) for i in (1, 2, 3))
        return f"#{r:02x}{g:02x}{b:02x}"
    if re.match(r"^0x[0-9A-Fa-f]{8}$", color):
        return "#" + color[4:10]
    return color


def fn_value(palette, fn, args):
    parts = args.split()
    key = parts[0] if parts else ""
    fallback = parts[1] if len(parts) > 1 else ""
    spec = resolve_ref(palette, key, fallback)
    colors, angle = parse_gradient(palette, spec)
    if fn == "shell_gradient":
        if not colors:
            return spec
        return " ".join(colors) + (f" {angle}deg" if angle else "")
    if fn == "gradient_start":
        return color_to_shell_hex(palette, colors[0] if colors else spec)
    if fn == "hypr_gradient":
        if not colors:
            return f'"{spec}"'
        if len(colors) == 1:
            return f'"{colors[0]}"'
        value = "{ colors = {" + ",".join(f' "{c}"' for c in colors) + " }"
        if angle:
            value += f", angle = {angle}"
        return value + " }"
    return None


def mix_value(palette, fn, a, b, amount):
    start, end = palette.get(a, ""), palette.get(b, "")
    if not (re.match(r"^#[0-9A-Fa-f]{6}$", start) and re.match(r"^#[0-9A-Fa-f]{6}$", end)):
        return None
    if amount.endswith("%"):
        t = float(amount[:-1]) / 100
    else:
        t = float(amount)
        if t > 1:
            t /= 100
    t = max(0.0, min(1.0, t))
    s = [int(start[i:i + 2], 16) for i in (1, 3, 5)]
    e = [int(end[i:i + 2], 16) for i in (1, 3, 5)]
    rgb = [int(s[i] * (1 - t) + e[i] * t + 0.5) for i in range(3)]
    hexv = "#%02x%02x%02x" % tuple(rgb)
    if fn == "mix_strip":
        return hexv[1:]
    if fn == "mix_rgb":
        return "%d,%d,%d" % tuple(rgb)
    return hexv


def render_template(text: str, palette: dict[str, str]) -> str:
    def sub_mix(m):
        v = mix_value(palette, m.group(1), m.group(2), m.group(3), m.group(4))
        return m.group(0) if v is None else v

    def sub_fn(m):
        v = fn_value(palette, m.group(1), m.group(2))
        return m.group(0) if v is None else v

    def sub_key(m):
        key, suffix = m.group(1), m.group(2) or ""
        if key not in palette:
            return m.group(0)
        value = palette[key]
        if suffix == "_strip":
            return value.lstrip("#") if value.startswith("#") else value
        if suffix == "_rgb":
            if re.match(r"^#[0-9A-Fa-f]{6}$", value):
                return "%d,%d,%d" % tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))
            return m.group(0)
        return value

    text = MIX_RE.sub(sub_mix, text)
    text = FN_RE.sub(sub_fn, text)
    return KEY_RE.sub(sub_key, text)


def apply_section_override(shell_text: str, section: str, override_text: str) -> str:
    header_re = re.compile(r"^\s*\[[^]]+\]\s*($|#)")
    own_re = re.compile(r"^\s*\[" + re.escape(section) + r"\]\s*($|#)")
    body = [ln for ln in override_text.splitlines() if not own_re.match(ln)]
    out, in_section, emitted = [], False, False

    def emit():
        nonlocal emitted
        if not emitted:
            out.append(f"[{section}]")
            out.extend(body)
            emitted = True

    for line in shell_text.splitlines():
        if header_re.match(line):
            if in_section:
                emit()
                in_section = False
            if own_re.match(line):
                in_section = True
                continue
        if not in_section:
            out.append(line)
    if in_section or not emitted:
        if out:
            out.append("")
        emit()
    return "\n".join(out) + "\n"


def shell_template() -> Path:
    user = USER_TEMPLATES / "shell.toml.tpl"
    return user if user.is_file() else OMARCHY_PATH / "default/themed/shell.toml.tpl"


def build_theme(theme_dir: Path, source: str) -> dict | None:
    colors_file = theme_dir / "colors.toml"
    if not colors_file.is_file():
        return None
    palette = resolved_palette(colors_file)
    shipped = theme_dir / "shell.toml"
    if shipped.is_file():
        shell_text = shipped.read_text()
        shell_origin = "theme"
    else:
        shell_text = render_template(shell_template().read_text(), palette)
        shell_origin = "template"
    overrides = []
    for override in sorted(theme_dir.glob("shell.*.toml")):
        section = override.name[len("shell."):-len(".toml")]
        if re.match(r"^[A-Za-z0-9_-]+$", section):
            shell_text = apply_section_override(shell_text, section, override.read_text())
            overrides.append(section)
    title = theme_dir.name.replace("-", " ").title()
    return {
        "id": theme_dir.name,
        "title": title,
        "source": source,
        "mode": palette.get("mode", "dark"),
        "colorsToml": colors_file.read_text(),
        "shellToml": shell_text,
        "shellOrigin": shell_origin,
        "sectionOverrides": overrides,
        "hasHyprlandLua": (theme_dir / "hyprland.lua").is_file(),
    }


def live_hyprland() -> dict:
    out = run(["hyprctl", "-j", "--batch", "getoption decoration:rounding ; getoption general:gaps_out"])
    result = {"rounding": None, "gapsOut": None}
    if not out:
        return result
    for chunk in re.split(r"\n\s*\n", out.strip()):
        try:
            data = json.loads(chunk)
        except ValueError:
            continue
        if data.get("option") == "decoration:rounding":
            result["rounding"] = data.get("int")
        elif data.get("option") == "general:gaps_out":
            nums = re.findall(r"-?\d+(?:\.\d+)?", str(data.get("css", "")))
            n = float(nums[0]) if nums else data.get("int")
            if n is not None:
                # Raw Hyprland gaps_out; Style.gapsOut halves it.
                result["gapsOut"] = max(0, round(float(n)))
    return result


def current_theme_name() -> str:
    name_file = HOME / ".local/state/omarchy/current/theme.name"
    return name_file.read_text().strip() if name_file.is_file() else ""


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--out", type=Path, default=REPO / "kit/generated/themes.js")
    parser.add_argument("--no-machine", action="store_true",
                        help="do not record live hyprctl values, current theme or ~/.config/omarchy/shell.toml")
    args = parser.parse_args()

    themes = []
    seen = set()
    for source, root in (("user", USER_THEMES), ("system", OMARCHY_PATH / "themes")):
        if not root.is_dir():
            continue
        for theme_dir in sorted(p for p in root.iterdir() if p.is_dir()):
            if theme_dir.name in seen:
                continue  # a user theme shadows the system theme of the same name
            data = build_theme(theme_dir, source)
            if data:
                seen.add(theme_dir.name)
                themes.append(data)
            else:
                print(f"gen-tokens: skipping {theme_dir} (no colors.toml)", file=sys.stderr)
    themes.sort(key=lambda t: t["id"])

    font = (run(["fc-match", "-f", "%{family[0]}", "monospace"]) or "").strip() or "monospace"
    machine = {"fontFamily": font}
    if not args.no_machine:
        user_shell = HOME / ".config/omarchy/shell.toml"
        machine.update({
            "hyprland": live_hyprland(),
            "currentTheme": current_theme_name(),
            "userShellToml": user_shell.read_text() if user_shell.is_file() else "",
        })

    version_file = OMARCHY_PATH / "version"
    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "omarchyVersion": version_file.read_text().strip() if version_file.is_file() else "",
        "template": str(shell_template()),
        "machine": machine,
        "themes": themes,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        "// Generated by scripts/gen-tokens.py — do not edit. Re-run after themes or Omarchy change.\n"
        "export default " + json.dumps(payload, indent=1, ensure_ascii=False) + ";\n"
    )
    print(f"gen-tokens: {len(themes)} themes -> {args.out.relative_to(REPO) if args.out.is_relative_to(REPO) else args.out}")


if __name__ == "__main__":
    main()
