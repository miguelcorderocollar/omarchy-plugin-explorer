# Agent brief

Goal: an HTML "explorer" that renders Omarchy shell plugin UI faithfully, so
UI directions can be mocked up and compared in a browser, then ported to QML
with near-mechanical translation. README.md has the layout and commands.

Ground truth (read the code, do not guess):
- /usr/share/omarchy/shell/Ui/*.qml          — component kit
- /usr/share/omarchy/shell/Commons/{Color,Style,Border,Util}.qml — tokens
- /usr/share/omarchy/shell/plugins/dev-gallery/GalleryPanel.qml — official component showcase
- /usr/share/omarchy/themes/*/ and ~/.config/omarchy/themes/*/ — colors.toml, shell.toml
- /usr/share/omarchy/default/agents/skills/omarchy-make-plugin — Omarchy's own plugin skill
- https://github.com/omacom/omarchy — Omarchy's source (a clone's git log explains changes)
- https://github.com/miguelcorderocollar/omatinta — the app the example rounds redesign
- upstream/omarchy-shell/ — the snapshot the kit currently mirrors (`scripts/sync-check.py`)

Kit rules:
- The kit expresses only what the QML kit can. Use the same component names and
  props as `qs.Ui`, and token functions ported from Commons, not invented
  values. If HTML can't match QML, document it in `docs/qml-mapping.md` ("Not
  in the kit" / "Rendering differences") instead of faking it.
- Explorer-only props start with `kit` (kitHover, kitPopupOpen, …) and never
  reach QML.
- Mockups (`mockups/<id>/round.js`) use kit components and tokens only: no hex
  colors and no raw px. Reusable pieces go in `kit/compose.js` (generic) or
  `mockups/_shared/<app>.js` (one app). Each needs a QML recipe in
  `docs/qml-mapping.md`. Size with `aspectRatio` / `Measured`, not
  hand-computed widths.
- After touching `kit/`, `gallery/` or tokens, run `scripts/layout-tests.py`
  and `scripts/fidelity.py`.
  Gallery heights must match exactly, and pixels off by more than 64 must
  stay under about 2%. If the numbers change, update `docs/fidelity.md`.
- Rounding and gaps resolve per theme (`hyprlandOf` in kit/app.js, from the
  layers gen-tokens.py records). Pass `radius=` only to test an override.
- The committed theme data is a snapshot of Omarchy's system themes:
  `scripts/gen-tokens.py --portable` and `scripts/gen-theme-assets.py
  --portable`. Without `--portable` they write this machine's themes and
  settings to the gitignored `kit/generated/local/` and `assets/local/`
  (preferred by the explorer); never commit those. Never edit generated
  files by hand.

Skills (`.claude/skills/`, mirrored at `.agents/skills/`): mockup-round,
fidelity-check, port-to-qml, sync-kit.

Tools for rounds: the workbench inspector (Alt+hover) and
`scripts/spec.py '<query>' --outline` name every node by its QML type;
`scripts/compare.py --mock '<query>' --qml shot.png` scores a QML screenshot
against a mock; `scripts/bundle.py <round> .cache/bundle` writes a static
copy to share. Wrap new compositions with `typed()` so they keep a name.

Rules:
- Never kill processes by broad name (`pkill -x sh` can end the desktop
  session); stop only PIDs you started.
- Never restart, replace or reload the live Omarchy shell.
- Never change the user's theme or Hyprland config.
- Don't write to /usr/share/omarchy or to an Omatinta checkout.
- Scratch output goes in `.cache/` (gitignored).
