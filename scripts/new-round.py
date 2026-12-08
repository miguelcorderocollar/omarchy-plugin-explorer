#!/usr/bin/env python3
"""Scaffold a mockup round: mockups/<id>/round.js + registry entry.

  scripts/new-round.py omatinta-result-first --title "Omatinta · result first" \
      --variants a,b,c --frame window-940x900 [--from omatinta-baseline]

--from copies an existing round's round.js and assets as the starting point
(rename its variants and edit from there).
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
// Built from kit components only; see mockups/README.md for the rules.
import {{ Color, Style, Border, Util, px, el, Item, Text, Row, Column, RowLayout, ColumnLayout, Flow, ScrollView }} from "../../kit/core.js";
import * as Ui from "../../kit/controls.js";
import * as Surfaces from "../../kit/surfaces.js";

function Variant({{ state, set }}, label) {{
  return ColumnLayout({{ anchors: {{ fill: true, margins: Style.spacing.panelPadding }}, spacing: Style.spacing.md, children: [
    Text({{ text: label, color: Color.menu.text, font: {{ pixelSize: Style.font.title, bold: true }} }}),
    Ui.PanelSeparator({{ Layout: {{ fillWidth: true }} }}),
    Ui.Button({{ text: "Primary action", bordered: true, focusable: true, onClicked: () => set({{ clicks: state.clicks + 1 }}) }}),
    Text({{ text: `Clicked ${{state.clicks}} times`, color: Color.muted, font: {{ pixelSize: Style.font.caption }} }}),
  ] }});
}}

export default {{
  title: {title_js},
  description: "What this round asks, and what to compare.",
  frame: {frame_js},
  state: {{ clicks: 0 }},
  variants: [
{variants}
  ],
}};
'''


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("id", help="round id (kebab-case), becomes mockups/<id>/")
    ap.add_argument("--title", default=None)
    ap.add_argument("--variants", default="a,b", help="comma-separated variant ids (2-4)")
    ap.add_argument("--frame", default="window-940x900", help="frame preset id (workbench/frames.js)")
    ap.add_argument("--from", dest="source", help="copy this existing round as the starting point")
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
        target.mkdir(parents=True)
        (target / "assets").mkdir()
        body = "\n".join(
            f'    {{ id: "{v}", title: "{v.upper()} · describe", notes: "What differs.", render: (ctx) => Variant(ctx, "Variant {v.upper()}") }},'
            for v in variants)
        (target / "round.js").write_text(TEMPLATE.format(title=title, title_js=json.dumps(title, ensure_ascii=False), frame_js=json.dumps(args.frame, ensure_ascii=False), variants=body))

    index = MOCKUPS / "index.js"
    text = index.read_text()
    entry = f'  {{ id: "{args.id}", title: {json.dumps(title, ensure_ascii=False)}, load: () => import("./{args.id}/round.js") }},'
    if f'id: "{args.id}"' not in text:
        text = text.replace("\n];", "\n" + entry + "\n];", 1)
    index.write_text(text)
    print(f"new-round: mockups/{args.id}/round.js")
    print(f"open: http://127.0.0.1:8765/workbench.html?round={args.id}&view=compare")


if __name__ == "__main__":
    main()
