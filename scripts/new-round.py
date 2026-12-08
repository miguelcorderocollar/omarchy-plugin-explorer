#!/usr/bin/env python3
"""Scaffold a mockup round: mockups/<id>/round.js + registry entry.

  scripts/new-round.py omatinta-r2 --title "Omatinta · round 2" --app omatinta
  scripts/new-round.py omatinta-r2 --variants a,b,c --frame window-760x850
  scripts/new-round.py omatinta-r2 --from omatinta-r1

Default (--blank): a short round.js with every kit import, the app's shared
compositions when --app is given (mockups/_shared/<app>.js), and one minimal
variant per --variants id (default: just "a"). --from copies an existing
round's round.js and assets wholesale instead.
"""
import argparse
import json
import re
import shutil
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
MOCKUPS = REPO / "mockups"

TEMPLATE = '''// {title}
// One design question, 2–4 variants. Kit components and tokens only (see
// mockups/README.md); compositions and their QML recipes: docs/qml-mapping.md.
import {{ Color, Style, Measured, Item, Text, Row, Column, RowLayout, ColumnLayout, Flow, Grid, ScrollView, Image, Rectangle }} from "../../kit/core.js";
import {{ Button, PanelActionButton, PanelSectionHeader, PanelSeparator, PanelToolTip, CursorSurface, TextField, Dropdown, ButtonGroup }} from "../../kit/controls.js";
import {{ Caption, TextArea, SearchField, ImageTile, AddTile, Badge, VerticalSeparator }} from "../../kit/compose.js";
import {{ themeInfo, paletteOf, wallpaperOf }} from "../../kit/themes.js";
{app_import}
// Images only this round uses; shared demo data lives in mockups/_shared/assets/<app>/.
const asset = (name) => new URL(`./assets/${{name}}`, import.meta.url).href;

// ctx = {{ state, set, frame }}: set(patch) re-renders this variant; frame has
// width / height (the window size, for QML bindings to the window).
function Sketch({{ state, set }}, label) {{
  const pad = Style.spacing.panelPadding;
  return ColumnLayout({{ anchors: {{ fill: true, margins: pad }}, spacing: Style.spacing.md,
    style: {{ height: `calc(100% - ${{2 * pad}}px)`, width: `calc(100% - ${{2 * pad}}px)` }}, children: [
      Text({{ text: label, color: Color.menu.text, font: {{ pixelSize: Style.font.title, bold: true }} }}),
      PanelSeparator({{ Layout: {{ fillWidth: true }}, foreground: Color.menu.text }}),
      ImageTile({{ source: wallpaperOf(state.theme), width: "fill", aspectRatio: 16 / 9, tooltipText: themeInfo(state.theme).title }}),
      Button({{ text: `Clicked ${{state.clicks}}×`, bordered: true, focusable: true, onClicked: () => set({{ clicks: state.clicks + 1 }}) }}),
      Item({{ Layout: {{ fillHeight: true }} }}),
    ] }});
}}

export default {{
  title: {title_js},
  description: "What this round asks, and what to compare.",
  frame: {frame_js},
  state: {{ clicks: 0, theme: "ethereal" }},
  variants: [
{variants}
  ],
}};
'''


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("id", help="round id (kebab-case), becomes mockups/<id>/")
    ap.add_argument("--title", default=None)
    ap.add_argument("--variants", default="a", help="comma-separated variant ids (default: a)")
    ap.add_argument("--frame", default="window-940x900", help="frame preset id (workbench/frames.js)")
    ap.add_argument("--app", help="import mockups/_shared/<app>.js (e.g. omatinta)")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--blank", action="store_true", help="minimal template (the default)")
    mode.add_argument("--from", dest="source", help="copy this existing round wholesale")
    args = ap.parse_args()

    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", args.id):
        sys.exit("new-round: id must be kebab-case")
    target = MOCKUPS / args.id
    if target.exists():
        sys.exit(f"new-round: {target} already exists")
    title = args.title or args.id.replace("-", " ").capitalize()
    variants = [v.strip() for v in args.variants.split(",") if v.strip()]

    if args.source:
        src = MOCKUPS / args.source
        if not (src / "round.js").exists():
            sys.exit(f"new-round: no round at {src}")
        shutil.copytree(src, target)
        rj = target / "round.js"
        rj.write_text(re.sub(r'^  title: ".*?",$', f"  title: {json.dumps(title, ensure_ascii=False)},", rj.read_text(), count=1, flags=re.M))
    else:
        app_import = ""
        if args.app:
            shared = MOCKUPS / "_shared" / f"{args.app}.js"
            if not shared.exists():
                sys.exit(f"new-round: no {shared.relative_to(REPO)}")
            names = re.findall(r"^export (?:const|function) (\w+)", shared.read_text(), flags=re.M)
            app_import = f'import {{ {", ".join(names)} }} from "../_shared/{args.app}.js";\n'
        target.mkdir(parents=True)
        (target / "assets").mkdir()
        body = "\n".join(
            f'    {{ id: "{v}", title: "{v.upper()} · describe", notes: "What differs; name any composition or custom QML it needs.", render: (ctx) => Sketch(ctx, "Variant {v.upper()}") }},'
            for v in variants)
        (target / "round.js").write_text(TEMPLATE.format(title=title, title_js=json.dumps(title, ensure_ascii=False),
                                                         frame_js=json.dumps(args.frame, ensure_ascii=False), variants=body, app_import=app_import))

    index = MOCKUPS / "index.js"
    text = index.read_text()
    entry = f'  {{ id: "{args.id}", title: {json.dumps(title, ensure_ascii=False)}, load: () => import("./{args.id}/round.js") }},'
    if f'id: "{args.id}"' not in text:
        text = text.replace("\n];", "\n" + entry + "\n];", 1)
    index.write_text(text)
    print(f"new-round: mockups/{args.id}/round.js")
    print(f"open: http://127.0.0.1:8765/workbench.html?round={args.id}" + ("&view=compare" if len(variants) > 1 or args.source else ""))


if __name__ == "__main__":
    main()
