<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/icon-dark.svg">
    <img src="assets/icon.svg" width="112" height="112" alt="Omarchy Plugin Explorer icon: the Omarchy O drawn as lines of code">
  </picture>
</p>

<h1 align="center">Omarchy Plugin Explorer</h1>

<p align="center"><strong>Design Omarchy shell plugins in the browser, in every theme, then port them to QML line by line.</strong></p>

The explorer is a pixel-faithful HTML copy of [Omarchy](https://github.com/omacom/omarchy)'s
shell UI kit (`qs.Ui`) and its `Color` / `Style` / `Border` tokens. You sketch
a plugin's UI as a few variants in plain JavaScript, using the same component
names and props as QML. You see them side by side, in every installed theme,
light or dark, square or rounded. When one wins, it ports to QML one call per
element.

![One mockup in four themes: Tokyo Night, Catppuccin Latte, Solitude (rounded) and Gruvbox](docs/images/theme-matrix.png)

<sub>One variant of the [Omatinta](https://github.com/miguelcorderocollar/omatinta)
redesign rendered in four themes. Colors, borders, spacing, fonts and corner
rounding all come from each theme, exactly as the shell computes them.</sub>

## Why

Iterating on QML UI means editing, reloading the shell and taking screenshots,
one theme and one idea at a time. The explorer makes that loop instant and
side by side, and it never touches your running shell. It doesn't trade
accuracy for speed:

- **Same vocabulary.** `RowLayout`, `PanelSectionHeader`, `CursorSurface`,
  `Layout.fillWidth`, `Style.space(8)`, `Color.menu.text`: the names are the
  QML ones, so the port is a translation, not a redesign.
- **Same math.** Tokens are ported line for line from `shell/Commons`, and
  each theme's `colors.toml` and `shell.toml` go through the same pipeline
  as on the real desktop. Hyprland rounding and gaps resolve per theme, in
  Omarchy's own load order.
- **Checked against the real thing.** Omarchy's dev gallery is rendered in
  an isolated offscreen Quickshell and compared pixel by pixel with the HTML
  version. [Results below](#how-faithful).
- **Honest limits.** Anything the QML kit can't do is listed in
  [`docs/qml-mapping.md`](docs/qml-mapping.md), not faked.

## Quick start

```bash
git clone https://github.com/miguelcorderocollar/omarchy-plugin-explorer
cd omarchy-plugin-explorer
scripts/serve        # http://127.0.0.1:8765
```

- **Workbench**: <http://127.0.0.1:8765/workbench.html> shows the mockup rounds.
- **Gallery**: <http://127.0.0.1:8765/gallery.html> is a 1:1 copy of Omarchy's dev gallery, the kit itself.

There's no build step: it's plain ES modules plus Python 3 scripts. Any
modern browser works; fidelity is measured in Chromium. The repo ships a snapshot of Omarchy's 24 system
themes, so it runs on any machine.

On an Omarchy machine, run this to use your own themes, your `shell.toml` and
your Hyprland settings:

```bash
scripts/gen-tokens.py && scripts/gen-theme-assets.py
```

The results go to the gitignored `kit/generated/local/` and `assets/local/`.

## What's inside

### Workbench: variants, themes and flows

A **round** is one design question with 2–4 variants
(`mockups/<round>/round.js`). The workbench has three views:

- **Single**: one variant.
- **Compare**: variants side by side.
- **Theme matrix**: one variant across themes.

Clicks work, because each variant has its own state. A round can declare a
`flow` so ◀ / ▶ and the arrow keys walk its variants as a story: first run,
running, failure, retry.

![Two states of the same screen, compared in Rosé Pine](docs/images/compare.png)

Every setting is a URL parameter, so any view is a shareable link:
`?round=omatinta-r3&view=matrix&variant=a&themes=tokyo-night,catppuccin-latte`.
Add `&frame=window-580x520` to try a narrow window, or `&capture=1` for a
clean screenshot.

### Inspector: every pixel has a QML name

Hold <kbd>Alt</kbd> and hover any node. It is outlined, and the inspector shows
its QML type (and what it's built from), its key props (font role, colour
token, `Layout`, anchors) and its geometry in the window. <kbd>Alt</kbd>+click
copies the description, so feedback names things the way the port will.

![The inspector over an ImageTile: breadcrumb, type, geometry and props](docs/images/inspector.png)

### Tools for review and porting

| Command | What it does |
| --- | --- |
| `scripts/spec.py 'round=omatinta-r3&variant=a' --outline` | Prints the rendered tree, one QML type per line with props and x/y/w/h: the skeleton of the QML file. `--outline` gives text; without it you get JSON. |
| `scripts/compare.py --mock '<query>' --qml shot.png` | Scores a screenshot of your real QML against the mock. Writes side-by-side, onion-skin and diff images. |
| `scripts/bundle.py omatinta-r3 out/` | Writes a self-contained static copy (kit, rounds, font) to share as a page. Views open as `index.html#r3-a`. |
| `scripts/shot.py '<page?query>' out.png` | Takes a headless screenshot of any view. |
| `scripts/new-round.py <id> --app omatinta` | Scaffolds a new round. |

## How faithful?

![QML (left) vs HTML (middle) vs diff (right) for part of the dev gallery](docs/images/fidelity.png)

`scripts/fidelity.py` renders Omarchy's own `GalleryPanel.qml` offscreen and
the HTML gallery in headless Chromium, then diffs them. Every case has
**identical page heights**, and **under 2% of pixels** differ by more than 64
levels. Those are glyph hinting and anti-aliasing, not layout. The same check
on a real app screen ([Omatinta](https://github.com/miguelcorderocollar/omatinta)'s
Generate view) gives 0.48%. The method, all the numbers and the images are in
[`docs/fidelity.md`](docs/fidelity.md).

## A design round, start to finish

1. `scripts/new-round.py my-plugin-layout --variants a,b,c`
2. Build each variant from kit components and tokens only: no hex colours,
   no raw pixels. [`mockups/README.md`](mockups/README.md) has the format,
   and `mockups/omatinta-r3` is a full example.
3. Compare the variants, check the favourite in the theme matrix, and step
   through its flow.
4. Port it: run `scripts/spec.py` for the structure and use
   [`docs/qml-mapping.md`](docs/qml-mapping.md) as the dictionary. Then run
   `scripts/compare.py` against a screenshot of the QML.

## Using it with coding agents

The repo is set up for Claude Code and Codex: [`AGENTS.md`](AGENTS.md) is the
brief, and `.claude/skills/` (mirrored in `.agents/skills/`) has four skills:

- **mockup-round**: build a round
- **port-to-qml**: port a variant
- **fidelity-check**: check the kit against QML
- **sync-kit**: follow an Omarchy update

The type names from the inspector and `spec.py` give an agent and a human
the same words for every element.

## Layout

| Path | What |
| --- | --- |
| `kit/` | The HTML kit: `core.js` (primitives, layouts, tokens context), `controls.js`, `surfaces.js`, `compose.js` (compositions with QML recipes), `tokens.js` (Commons port), `kit.css` |
| `workbench/`, `gallery/` | The two pages |
| `mockups/` | Design rounds; `_shared/<app>.js` holds an app's own components |
| `docs/` | QML mapping, fidelity results, images |
| `scripts/` | Serve, generate, screenshot, check, bundle |
| `tests/layout.html` | Anchor, layout and per-theme rounding checks (`scripts/layout-tests.py`) |
| `upstream/omarchy-shell/` | The Omarchy QML the kit mirrors; `scripts/sync-check.py` diffs it after updates |

## Safety

The scripts only read Omarchy (`/usr/share/omarchy`, your themes,
`~/.config/hypr`, `hyprctl getoption`) and never write to it. The fidelity
check runs Quickshell with a copied profile, a fake `HOME` and a stub
`hyprctl`. It never restarts or reloads your shell, and it stops only the
processes it started.

**Requirements:** Python 3 and a browser. The screenshot and check scripts
also need Pillow and Chromium; the fidelity check also needs Quickshell.

## License

[MIT](LICENSE). `upstream/omarchy-shell/` is a copy of Omarchy's QML, also
MIT ([notice](upstream/LICENSE-omarchy)). This is an independent project, not
affiliated with Omarchy.
