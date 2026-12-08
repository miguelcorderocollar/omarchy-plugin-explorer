---
name: mockup-round
description: Start or extend a mockup round in this repo, i.e. one design question with 2–4 variants rendered from the HTML kit in workbench.html. Use when asked to mock up, sketch, explore or compare UI directions for an Omarchy plugin or app (e.g. the Omatinta redesign).
---

# Mockup round

1. Scaffold: `scripts/new-round.py <id> --title "…" --variants a,b,c [--frame window-940x900] [--from omatinta-baseline]`.
   This writes `mockups/<id>/round.js` and registers it in `mockups/index.js`. Frame ids are in `workbench/frames.js`.
2. Build each variant's `render({ state, set, frame })` from `kit/core.js`, `kit/controls.js` and `kit/surfaces.js` only.
   - Use `Color` / `Style` tokens; no hex values, no raw px.
   - Use `set(patch)` for clicks and toggles.
   - Put images in `mockups/<id>/assets/`.
3. Anything listed under "Not in the kit" in `docs/qml-mapping.md` (e.g. a multi-line text area) must be named in that variant's `notes`. Don't fake a control the QML kit lacks.
4. Look at it:
   - Run `scripts/serve`, then open `http://127.0.0.1:8765/workbench.html?round=<id>&view=compare`.
   - Use `&view=matrix&variant=a` to see the themes side by side.
   - Headless capture: `scripts/shot.py 'workbench.html?round=<id>&view=compare' .cache/<id>.png --size 2000x1000`.
     Read the PNG.
5. Check each variant in a dark, a light (catppuccin-latte) and a rounded theme, at radius 0 and 12.
6. Round format details: `mockups/README.md`.
   Commit the round with its assets.
