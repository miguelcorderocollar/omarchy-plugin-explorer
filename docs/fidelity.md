# Fidelity

`scripts/fidelity.py` renders Omarchy's real `dev-gallery`
(`GalleryPanel.qml`, unmodified) offscreen in an isolated Quickshell profile
(copied `Commons` + `Ui`, fake `HOME` with one theme, a stub `hyprctl` for
rounding/gaps; the live shell is never touched), screenshots
`gallery.html?capture=1` with the same knobs in headless Chromium, and writes
QML | HTML | diff images plus `report.json`.

```bash
scripts/fidelity.py                                   # default matrix -> .cache/fidelity/results
scripts/fidelity.py --theme nord --radius 8 --base 13
scripts/fidelity.py --omatinta                        # baseline mockup vs omatinta/preview.png
scripts/compare.py --mock '<workbench query>' --qml shot.png   # any mock vs any QML screenshot (same numbers)
scripts/fidelity.py --out docs/fidelity               # refresh the committed results
```

## Results (2026-12-08, omarchy 4.6.0-1)

| Case | Heights (QML / HTML) | Pixels off by >24 | >64 | Image |
| --- | --- | --- | --- | --- |
| tokyo-night, radius 0 (dark) | 3797 / 3797 | 2.00% | 0.17% | [compare](fidelity/tokyo-night-r0.compare.png) |
| catppuccin-latte, radius 8 (light) | 3797 / 3797 | 2.97% | 1.16% | [compare](fidelity/catppuccin-latte-r8.compare.png) |
| hackerman, radius 0 (gradient theme) | 3797 / 3797 | 2.91% | 0.85% | [compare](fidelity/hackerman-r0.compare.png) |
| rose-pine, radius 12, base size 13 (light) | 4248 / 4248 | 4.23% | 1.66% | [compare](fidelity/rose-pine-r12-b13.compare.png) |
| Omatinta Generate view vs `preview.png` (ethereal) | 900 / 900 | 1.37% | 0.48% | [compare](fidelity/omatinta-baseline.compare.png) |

Every section lands at the same y in both renders (identical total heights
across base sizes) and box edges match; the remaining diff is glyph
rasterisation: Qt hints cap heights to the pixel grid and renders dark text
on light backgrounds heavier. In the Omatinta comparison every border edge
(inputs, buttons, separators, thumbnails) is at the same pixel as the real
app.

Fixed along the way (now encoded in the kit):

- Qt sizes a `Text` to `ceil(1.32 × px)` and puts the baseline at
  `round(1.02 × px)`; Chrome's line box baseline differs by ±1px at some
  sizes, so `Text` measures and shifts per size (`baselineShift` in core.js).
- Positioners and layouts give no spacing to zero-size children.
- Native `Rectangle` borders keep the fill inside the ring; overlay
  (gradient / per-side) borders paint over the fill.

## Not covered by the automated check

- Hover, focus, pressed and open-popup states (the gallery capture is its
  initial state: cursor on the first CursorSurface row). They use the same
  token functions; verify by hand in `gallery.html` when they matter.
- Gradient popup borders (hackerman etc.) only appear in open popups and
  KeyboardPanel/PopupCard cards.
- Animations and timing.
