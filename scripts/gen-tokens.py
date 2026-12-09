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
resolves to), the machine-level ~/.config/omarchy/shell.toml override, and
the Hyprland options the shell mirrors (decoration:rounding ->
Style.cornerRadius, general:gaps_out -> Style.gapsOut) plus
decoration:rounding_power and general:border_size for the window frame.

Those Hyprland options are resolved per theme, in the order Hyprland loads
Omarchy's Lua config (later wins):

  1. $OMARCHY_PATH/default/hypr/looknfeel.lua      Omarchy defaults
  2. <theme>/hyprland.lua                           the theme's overrides
     (required by default/hypr/omarchy.lua as omarchy.current.theme.hyprland)
  3. ~/.config/hypr/hyprland.lua, in file order:    the user's overrides
     each require("hypr.<name>") (looknfeel.lua, ...) and inline hl.config
  4. ~/.local/state/omarchy/toggles/hypr/*.lua      toggles (corners-rounded,
     corners-sharp, window-no-gaps), sorted, loaded by
     require("default.hypr.toggles") at its place in step 3

Layers 1, 3 and 4 are the same for every theme, so they go into
machine.hyprland.layers with a {"theme": true} slot where step 2 belongs;
each theme records its own step-2 values. kit/app.js folds the layers in
order. A theme's hyprland.conf is only read when the user config is not Lua
(Hyprland's Lua config never sources it). software-rendering.lua (CPU-only
sessions) and per-window or per-workspace rules are not modelled. The live
values (`hyprctl getoption`, read-only) are recorded for comparison only.

Two outputs:

  scripts/gen-tokens.py             this machine: system + user themes and the
                                    machine data -> kit/generated/local/themes.js
                                    (gitignored; the explorer prefers it)
  scripts/gen-tokens.py --portable  Omarchy's system themes only, Omarchy's own
                                    template and defaults, no machine data ->
                                    kit/generated/themes.js (committed snapshot)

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


PORTABLE = False  # --portable: ignore everything under ~ (user themes, templates, machine)


def shell_template() -> Path:
    user = USER_TEMPLATES / "shell.toml.tpl"
    return user if user.is_file() and not PORTABLE else OMARCHY_PATH / "default/themed/shell.toml.tpl"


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
        # Step 2 of the Hyprland layers: only what this theme sets.
        "hyprland": theme_hyprland(theme_dir),
    }


# ---- Hyprland options (rounding, rounding_power, gaps_out, border_size) ------

HYPR_KEYS = {("decoration", "rounding"): "rounding", ("decoration", "rounding_power"): "roundingPower",
             ("general", "gaps_out"): "gapsOut", ("general", "border_size"): "borderSize"}
LUA_TOKEN = re.compile(r"""\s*(?:(?P<str>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(?P<num>-?\d+(?:\.\d+)?)|(?P<name>[A-Za-z_][A-Za-z0-9_.]*)|(?P<op>[{}()=,;\[\]]))""")


def strip_lua_comments(text: str) -> str:
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        if c in "\"'":
            j = i + 1
            while j < n and text[j] != c:
                j += 2 if text[j] == "\\" else 1
            out.append(text[i:j + 1]); i = j + 1
        elif text.startswith("--[[", i):
            j = text.find("]]", i + 4); i = n if j < 0 else j + 2
        elif text.startswith("--", i):
            j = text.find("\n", i); i = n if j < 0 else j
        else:
            out.append(c); i += 1
    return "".join(out)


def lua_tokens(text: str):
    pos = 0
    while pos < len(text):
        m = LUA_TOKEN.match(text, pos)
        if not m or m.end() == pos:
            pos += 1  # an operator we don't model (.., +, #, ...): skip it
            continue
        pos = m.end()
        kind = m.lastgroup
        yield kind, m.group(kind), m.start(kind)


def parse_lua_table(toks: list, i: int):
    """toks[i] is '{'. Returns (dict | list, next index). Opaque values -> None."""
    out, arr, i = {}, [], i + 1
    while i < len(toks) and toks[i][1] != "}":
        kind, val, _ = toks[i]
        key = None
        if kind == "name" and i + 1 < len(toks) and toks[i + 1][1] == "=":
            key, i = val, i + 2
        elif val == "[":  # [expr] = value
            j = i
            while j < len(toks) and toks[j][1] != "]":
                j += 1
            key, i = None, j + 2
        value, i = parse_lua_value(toks, i)
        if key is None:
            arr.append(value)
        else:
            out[key] = value
        while i < len(toks) and toks[i][1] in (",", ";"):
            i += 1
    return (out if out else arr), i + 1


def parse_lua_value(toks: list, i: int):
    kind, val, _ = toks[i]
    if val == "{":
        return parse_lua_table(toks, i)
    depth, start = 0, i
    while i < len(toks):  # opaque expression: skip to the next , ; or }
        v = toks[i][1]
        if v in ("{", "(", "["):
            depth += 1
        elif v in ("}", ")", "]"):
            if depth == 0:
                break
            depth -= 1
        elif v in (",", ";") and depth == 0:
            break
        i += 1
    if i - start == 1:
        if kind == "num":
            return float(val), i
        if kind == "str":
            return val[1:-1], i
        if val in ("true", "false"):
            return val == "true", i
    return None, i


def number_of(value) -> float | int | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        n = float(value)
    else:
        nums = re.findall(r"-?\d+(?:\.\d+)?", str(value))  # gaps_out "5,10,5,10" / css: first side
        if not nums:
            return None
        n = float(nums[0])
    return int(n) if n.is_integer() else n


def hypr_values(config: dict) -> dict:
    out = {}
    for (section, key), name in HYPR_KEYS.items():
        n = number_of((config.get(section) or {}).get(key)) if isinstance(config.get(section), dict) else None
        if n is not None:
            out[name] = n
    return out


def lua_events(path: Path) -> list:
    """hl.config(...) values and require("...") calls of a Lua file, in order."""
    if not path.is_file():
        return []
    toks = list(lua_tokens(strip_lua_comments(path.read_text(errors="replace"))))
    events, i = [], 0
    while i < len(toks):
        kind, val, _ = toks[i]
        if kind == "name" and val in ("hl.config", "require") and i + 1 < len(toks):
            j = i + 1
            if toks[j][1] == "(":
                j += 1
            if val == "require" and j < len(toks) and toks[j][0] == "str":
                events.append(("require", toks[j][1][1:-1]))
                i = j + 1
                continue
            if val == "hl.config" and j < len(toks) and toks[j][1] == "{":
                table, i = parse_lua_table(toks, j)
                if isinstance(table, dict) and (values := hypr_values(table)):
                    events.append(("config", values))
                continue
        i += 1
    return events


def lua_file_values(path: Path) -> dict:
    merged = {}
    for kind, data in lua_events(path):
        if kind == "config":
            merged.update(data)
    return merged


def conf_file_values(path: Path) -> dict:
    """Legacy hyprland.conf: `decoration { rounding = 6 }` or `decoration:rounding = 6`."""
    if not path.is_file():
        return {}
    stack, out = [], {}
    for raw in path.read_text(errors="replace").splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        if line.endswith("{"):
            stack.append(line[:-1].strip())
            continue
        if line == "}":
            stack and stack.pop()
            continue
        if "=" in line:
            key, value = (x.strip() for x in line.split("=", 1))
            parts = (stack + key.split(":"))[-2:] if stack or ":" in key else []
            if len(parts) == 2 and (name := HYPR_KEYS.get((parts[0], parts[1]))):
                n = number_of(value)
                if n is not None:
                    out[name] = n
    return out


def hypr_config_format() -> str:
    return "lua" if (HOME / ".config/hypr/hyprland.lua").is_file() else "conf"


def theme_hyprland(theme_dir: Path) -> dict:
    lua, conf = theme_dir / "hyprland.lua", theme_dir / "hyprland.conf"
    if hypr_config_format() == "lua":
        values = lua_file_values(lua)
        note = {"ignored": "hyprland.conf (the Lua config never sources it)"} if conf.is_file() and conf_file_values(conf) else {}
        return {**values, **({"file": "hyprland.lua"} if lua.is_file() else {}), **note}
    return {**conf_file_values(conf), **({"file": "hyprland.conf"} if conf.is_file() else {})}


def machine_hyprland_layers() -> list:
    """Ordered layers around the theme slot (see the module docstring)."""
    layers = [{"name": "Omarchy defaults (default/hypr/looknfeel.lua)", "values": lua_file_values(OMARCHY_PATH / "default/hypr/looknfeel.lua")},
              {"theme": True}]
    hypr = HOME / ".config/hypr"
    if hypr_config_format() != "lua":
        layers.append({"name": "~/.config/hypr (hyprland.conf: not modelled)", "values": {}})
        return layers
    toggles_dir = HOME / ".local/state/omarchy/toggles/hypr"
    for kind, data in lua_events(hypr / "hyprland.lua"):
        if kind == "config":
            layers.append({"name": "~/.config/hypr/hyprland.lua", "values": data})
        elif data.startswith("hypr."):
            path = hypr / (data[len("hypr."):].replace(".", "/") + ".lua")
            values = lua_file_values(path)
            if values:
                layers.append({"name": f"~/.config/hypr/{path.name}", "values": values})
        elif data == "default.hypr.toggles" and toggles_dir.is_dir():
            for f in sorted(toggles_dir.glob("*.lua")):
                if f.is_symlink() or f.stem in ("touchpad-disabled", "touchscreen-disabled"):
                    continue
                values = lua_file_values(f)
                if values:
                    layers.append({"name": f"toggle {f.stem}", "values": values})
    return layers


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
    parser.add_argument("--portable", action="store_true",
                        help="the committed snapshot: system themes only, no user templates or machine data -> kit/generated/themes.js")
    parser.add_argument("--out", type=Path, help="output file (default kit/generated/local/themes.js, or kit/generated/themes.js with --portable)")
    parser.add_argument("--no-machine", action="store_true",
                        help="do not record live hyprctl values, current theme or ~/.config/omarchy/shell.toml")
    args = parser.parse_args()
    global PORTABLE
    PORTABLE = args.portable
    if args.portable:
        args.no_machine = True
    args.out = args.out or REPO / ("kit/generated/themes.js" if args.portable else "kit/generated/local/themes.js")

    themes = []
    seen = set()
    roots = [("system", OMARCHY_PATH / "themes")] if args.portable else [("user", USER_THEMES), ("system", OMARCHY_PATH / "themes")]
    for source, root in roots:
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
    if args.portable:
        font = "JetBrainsMono Nerd Font"  # Omarchy's default monospace
    machine = {"fontFamily": font}
    if args.portable:
        machine["defaultTheme"] = "tokyo-night"
    if args.no_machine:
        machine["hyprland"] = {"layers": [{"name": "Omarchy defaults (default/hypr/looknfeel.lua)",
                                           "values": lua_file_values(OMARCHY_PATH / "default/hypr/looknfeel.lua")}, {"theme": True}]}
    else:
        user_shell = HOME / ".config/omarchy/shell.toml"
        layers = machine_hyprland_layers()
        live = live_hyprland()
        current = current_theme_name()
        theme = next((t for t in themes if t["id"] == current), None)
        if theme and live.get("rounding") is not None:
            resolved = {}
            for layer in layers:
                resolved.update(theme["hyprland"] if layer.get("theme") else layer["values"])
            if resolved.get("rounding", 0) != live["rounding"]:
                print(f"gen-tokens: note: {current} resolves to rounding {resolved.get('rounding', 0):g}, "
                      f"live Hyprland has {live['rounding']} (a hyprctl keyword or a config not modelled)", file=sys.stderr)
        machine.update({
            "hyprland": {"configFormat": hypr_config_format(), "layers": layers, "live": live},
            "currentTheme": current,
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
