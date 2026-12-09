# Mockup rounds

A round is one design question with 2–4 variants, rendered in
`workbench.html` from kit components only.

```
mockups/
  index.js                 registry (scripts/new-round.py appends to it)
  <round-id>/round.js      the round
  <round-id>/assets/       images the variants use (small, committed)
  _shared/<app>.js         an app's own components, shared by its rounds
  _shared/assets/<app>/    the app's demo data (sources, references, results)
```

Demo images go in `_shared/assets/<app>/` (Omatinta: `demoAsset("result.png")`),
not in each round. A round's own `assets/` is for images only that round
uses.

Start one with `scripts/new-round.py <id> [--app omatinta] [--variants a,b,c]`
(a minimal template) or `--from <round>` (a copy of an existing round).

`round.js` default-exports:

```js
export default {
  title: "Omatinta · result-first layout",
  description: "What the round asks; shown above the frames.",
  frame: "window-940x900",            // preset id from workbench/frames.js
  frames: [],                         // optional extra presets
  flow: ["c", "a", "b"],              // optional: story order for ◀ / ▶ and ←/→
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
clicks can switch views, toggle options, open popups. `frame.width` /
`frame.height` are the window (or card) size.

What to build with, in order of preference:

1. `kit/core.js`, `kit/controls.js`, `kit/surfaces.js`: qs.Ui and QtQuick.
2. `kit/compose.js`: `TextArea`, `SearchField`, `ImageTile`, `Badge` (corner
   or `inline`), `AddTile`, `VerticalSeparator`, `Caption`. Each has a QML recipe in
   `docs/qml-mapping.md`.
3. `mockups/_shared/<app>.js`: the app's own components (Omatinta's
   `ActionButton`, `IconAction`, `PromptInput`, `SourceThumbnail`,
   `ReferenceTile`, `ColorSwatch`, `Section`, `PaletteStrip` (`{ framed }`),
   `demoAsset`). When a round
   invents a piece that gets picked, move it here and add a row to the
   mapping doc.

Anchors: an item placed by anchors inside an Item or CursorSurface follows
QML. To inset a strip on all sides, anchor both edges:
`{ left: true, right: true, bottom: true, margins }`. See "Anchors and
margins" in `docs/qml-mapping.md`.

Sizing: say it the way QML would. `aspectRatio: 16 / 9` on any item gives
`height: width * 9 / 16`. `Measured({ width: "fill" }, ({ width }) => …)`
renders its content with the measured width, like a binding to
`pane.width`, so you never subtract paddings and gaps from `frame.width` by
hand.

Other themes: `themeInfo(id)` (title, light/dark, palette, preview and
wallpaper thumbnail URLs), `paletteOf(id)` and `wallpaperOf(id, i)` from
`kit/themes.js`. The thumbnails come from `scripts/gen-theme-assets.py`; don't
copy theme images into a round.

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
Add `&frame=window-760x850` or `&frame=window-580x520` (Omatinta's default
and minimum windows) and `&zoom=50` to see several frames at once.

Flow: a round that tells a story (first run → running → failure → retry)
lists its variant ids in `flow`. The single view opens on the first step and
shows "Step n/N" with ◀ / ▶; ←/→ step too (not while typing in a field).

Inspect: hold Alt over the frame (or tick *Inspect*) to see what any node is
in QML: type, the types a composition is built from, key props, geometry.
Feedback can name nodes the way the port will ("the Caption under the
ImageTile"). Your own components show up by name once wrapped with
`typed("Name", fn)` from `kit/core.js`, as `mockups/_shared/omatinta.js`
does.

Sharing a round: `scripts/bundle.py <round> .cache/bundle [--rounds a,b]`
writes a static folder (index.html + kit + rounds + font) that works as an
artifact or from any static host; `index.html#r3-a` / `#r3-compare` open
named views. `scripts/spec.py 'round=<id>&variant=a' --outline` prints the
tree as text, and `scripts/compare.py --mock 'round=<id>&variant=a' --qml
shot.png` scores a QML screenshot against the mock.

Corners: rounding follows each theme (Solitude 6, most themes 0) unless the
URL sets `&radius=N`. Don't force a radius to make a mock look softer; check
it in a rounded theme in the matrix instead.

Captures for people: `scripts/shot.py 'workbench.html?round=<id>&view=compare&capture=1' out.png --size 2000x1000`.
`capture=1` draws a neutral backdrop, and shot.py crops the image to the
frames. Compare and matrix captures keep a title strip per frame;
`&labels=notes` adds the notes and `&labels=0` drops the titles.
`capture=key` (a magenta backdrop with no margin) is for `scripts/fidelity.py`.
