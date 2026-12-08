# Mockup rounds

A round is one design question with 2–4 variants, rendered in
`workbench.html` from kit components only.

```
mockups/
  index.js                 registry (scripts/new-round.py appends to it)
  <round-id>/round.js      the round
  <round-id>/assets/       images the variants use (small, committed)
```

`round.js` default-exports:

```js
export default {
  title: "Omatinta · result-first layout",
  description: "What the round asks; shown above the frames.",
  frame: "window-940x900",            // preset id from workbench/frames.js
  frames: [],                         // optional extra presets
  state: { … },                       // initial state shared by variants
  variants: [
    { id: "a", title: "A · …", notes: "What differs, what to look at.",
      state: { … },                    // optional per-variant overrides
      windowColor: () => Color.menu.background,   // optional window fill
      render: ({ state, set, frame }) => node },
  ],
};
```

`render` returns one node built from `kit/*` (and plain `el()` only for
layout glue). `set(patch)` re-renders that variant with new state, so
clicks can switch views, toggle options, open popups.

Rules (so the port to QML stays mechanical):

- Only kit components and `Color` / `Style` / `Border` / `Util` tokens. No
  hex colors, no px values that are not `Style.space(n)` / `Style.spacing.*`
  / `Style.font.*` (or a QML literal you will port as is).
- Anything from "Not in the kit" in `docs/qml-mapping.md` must be called out
  in the variant's `notes`.
- Check every variant in at least one dark, one light and one rounded
  theme (matrix view).

URLs: `workbench.html?round=<id>&view=compare&variants=a,b` and
`&view=matrix&variant=a&themes=tokyo-night,catppuccin-latte,rose-pine`.
