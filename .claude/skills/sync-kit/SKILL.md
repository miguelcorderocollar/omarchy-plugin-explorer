---
name: sync-kit
description: Bring the HTML kit up to date after Omarchy changes its shell Ui components, Commons tokens, themes or dev gallery. The sync is diff-driven, against the committed upstream/ snapshot. Use after an Omarchy update, or when asked whether the kit is current.
---

# Sync the kit with Omarchy

1. Run `scripts/sync-check.py`.
   - It lists changed, added and removed files under shell/Ui, shell/Commons, the dev gallery and Bar.qml, compared with `upstream/omarchy-shell/`.
   - Add `--diff` to read the actual changes.
   - Exit 0 means in sync.
2. For each change, edit the matching kit code. Read the QML; never guess.
   - Commons/Style, Color, Border → `kit/tokens.js`, `kit/geometry.js`
   - Ui/<Name>.qml → `kit/controls.js` / `kit/surfaces.js` + `kit/kit.css`
   - dev-gallery/GalleryPanel.qml → `gallery/gallery.js`
   - A new Ui component gets the same name and props, plus a row in `docs/qml-mapping.md`.
3. If themes or a shell.toml changed, run `scripts/gen-tokens.py --portable` and `scripts/gen-theme-assets.py --portable`. They rewrite the committed snapshot (`kit/generated/themes.js`, `theme-assets.js`, `assets/themes/`) from Omarchy's system themes only.
   Without `--portable` they write this machine's data (user themes, ~/.config/hypr, shell.toml) to the gitignored `kit/generated/local/` and `assets/local/`, which the explorer prefers locally. Never commit those.
4. Run the fidelity-check skill (`scripts/fidelity.py`) and fix regressions until the sizes match again.
5. Run `scripts/sync-check.py --update` to refresh the snapshot. Commit it together with the kit changes, and name the Omarchy version in the message.
6. Upstream sources (read only):
   - `/usr/share/omarchy/shell/`
   - Omarchy's source, https://github.com/omacom/omarchy; a local clone's git log explains why something changed.
