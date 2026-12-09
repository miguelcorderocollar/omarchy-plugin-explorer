---
name: mockup-round
description: Start or extend a mockup round in this repo, i.e. one design question with 2–4 variants rendered from the HTML kit in workbench.html. Use when asked to mock up, sketch, explore or compare UI directions for an Omarchy plugin or app (e.g. the Omatinta redesign).
---

# Mockup round

1. Scaffold the round with `scripts/new-round.py <id> --title "…" [--app omatinta] [--variants a,b,c] [--frame window-940x900]`.
   - The default is a minimal template; `--from <round>` copies a round wholesale instead.
   - The script registers the round in `mockups/index.js`.
   - Frame ids are in `workbench/frames.js`.
2. Build each variant's `render({ state, set, frame })` from, in order of preference:
   - kit core, controls and surfaces;
   - `kit/compose.js` (TextArea, ImageTile, Badge, AddTile, VerticalSeparator, Caption);
   - `mockups/_shared/<app>.js`.
   Use tokens only (no hex, no raw px) and `set(patch)` for interaction.
3. Size things the QML way:
   - `aspectRatio: 16 / 9` for `height: width * 9 / 16`;
   - `Measured({ width: "fill" }, ({ width }) => …)` for children that bind to a pane's width.
   Never subtract padding from `frame.width` by hand.
4. Other themes: use `themeInfo`, `paletteOf` and `wallpaperOf` from `kit/themes.js`. Don't copy theme images.
5. Name any composition or custom QML in the variant's `notes`. See `docs/qml-mapping.md`: Compositions, App compositions, Not in the kit.
6. Look at it:
   - Run `scripts/serve` and open `http://127.0.0.1:8765/workbench.html?round=<id>&view=compare`.
   - Use `&view=matrix&variant=a` for themes.
   - Check the narrow windows: `&frame=window-760x850` and `&frame=window-580x520`, with `&zoom=50` to fit several.
7. If the variants are steps of one story, add `flow: ["c", "a", "b"]` to the round; the workbench then walks them with ◀ / ▶ and ←/→.
8. Capture for review with `scripts/shot.py 'workbench.html?round=<id>&view=compare&capture=1&labels=notes' .cache/<id>.png --size 2400x1200`.
   - The capture is cropped and labelled. Read the PNG.
   - Check a dark, a light (catppuccin-latte) and a rounded theme.
   - Commit the round with its assets. The format is in `mockups/README.md`.
9. To share it as a page: `scripts/bundle.py <id> .cache/bundle-<id>` writes a self-contained folder; named views open as `index.html#<short>-<variant>` (`#r3-a`, `#r3-compare`).
