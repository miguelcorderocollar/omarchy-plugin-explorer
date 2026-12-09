---
name: fidelity-check
description: Compare the HTML kit against real QML. The check renders Omarchy's dev-gallery in an isolated offscreen Quickshell and the HTML gallery in headless Chromium, then diffs the two images. Use after any change to kit/*.js, kit/kit.css, the tokens or the gallery, after a sync with Omarchy, or when asked whether the kit matches.
---

# Fidelity check

1. Run `scripts/layout-tests.py` first. It checks anchors and layout geometry against QML rules in seconds.
   Then run `scripts/fidelity.py`.
   - Default: tokyo-night r0, catppuccin-latte r8, hackerman r0, rose-pine r12 at base 13.
   - One case: `--theme X --radius N --base N`.
   - `--omatinta` instead checks the Omatinta baseline round against Omatinta's `preview.png` (a sibling `../omatinta` checkout, `$OMATINTA_DIR`, or `--omatinta-preview PATH`).
   - Any other mock vs QML screenshot: `scripts/compare.py --mock '<query>' --qml shot.png`.
   - Output goes to `.cache/fidelity/results/`. With `--out docs/fidelity`, the results are kept in the repo.
2. Read each `<case>.compare.png` (QML | HTML | diff) and `report.json` (sizes, % of pixels differing by more than 24 and more than 64).
   - Sizes must match exactly.
   - Below ~2% of pixels over 64 is hinting and anti-aliasing. Anything larger is a real layout or color bug: fix it in the kit, not in the gallery.
3. To bisect a mismatch:
   - `scripts/qml-probe.py` logs Qt text metrics.
   - `fidelity/qml/textprobe.qml` vs `fidelity/textprobe.html` checks text placement.
   - `scripts/qmlprofile.py` runs any scene in `fidelity/qml/`.
   - Crop both images around the diff.
4. Safety:
   - The script never touches the live shell. It uses a copied profile with a fake HOME and a stub hyprctl.
   - It stops only the PIDs it started.
   - Never kill processes by name (`pkill -x sh` can end the desktop session).
5. If a number moves, update the results table in `docs/fidelity.md`.
   Not covered automatically: hover, focus and open-popup states, and animation. Check those by hand in `gallery.html`.
