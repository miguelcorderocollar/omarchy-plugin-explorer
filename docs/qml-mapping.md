# HTML kit ↔ QML mapping

Every kit function is named after the QML type it ports and takes the QML
property names, so a mockup translates to QML line by line. This file is the
dictionary for that translation, plus the list of things the kit does not
provide (a mockup that uses them needs custom QML).

Ground truth: `/usr/share/omarchy/shell/Ui/*.qml` and
`/usr/share/omarchy/shell/Commons/*.qml`. Sync procedure:
`.claude/skills/sync-kit/SKILL.md`.

Every kit node is tagged with its QML type (`data-qml-type`, set by `tag` /
`typed` in `kit/core.js`). The workbench inspector (Alt+hover) and
`scripts/spec.py` read those tags, so the names in feedback and specs are
the names in this file. Compositions keep the types they are built from as
`bases`: `ImageTile(CursorSurface)` ports with the ImageTile recipe, which
starts from a CursorSurface. Wrap a round's own component with
`typed("Name", fn, propsOf)` so it shows up by name too.

## Imports

| HTML (ES module) | QML |
| --- | --- |
| `import { Color, Style, Border, Util } from "../../kit/core.js"` | `import qs.Commons` + `import qs.Commons as Commons` (`Commons.Color`, `Style`, `Border`, `Util`) |
| `import { Button, … } from "../../kit/controls.js"` | `import qs.Ui` |
| `import { KeyboardPanel, PopupCard, Bar, … } from "../../kit/surfaces.js"` | `import qs.Ui` (+ `import Quickshell` for windows) |
| `import { Item, Text, Row, Column, RowLayout, … } from "../../kit/core.js"` | `import QtQuick` + `import QtQuick.Layouts` |
| `import { darker, rgba } from "../../kit/qt.js"` | `Qt.darker`, `Qt.rgba` |
| `import { TextArea, ImageTile, … } from "../../kit/compose.js"` | the recipes under [Compositions](#compositions-kitcomposejs) (`import QtQuick.Controls as QQC` for TextArea) |
| `import { themeInfo, paletteOf } from "../../kit/themes.js"` | data the app reads itself; see [Other themes' data](#other-themes-data-kitthemesjs) |
| `import { ActionButton, … } from "../_shared/omatinta.js"` | the app's own QML files; see [App compositions](#app-compositions-mockups_shared) |

## Writing props

| HTML | QML |
| --- | --- |
| `Button({ text: "Apply", bordered: true })` | `Button { text: "Apply"; bordered: true }` |
| `font: { pixelSize: Style.font.body, bold: true }` or `"font.pixelSize": …` | `font.pixelSize: Style.font.body; font.bold: true` |
| `Layout: { fillWidth: true, preferredHeight: 32 }` | `Layout.fillWidth: true; Layout.preferredHeight: 32` |
| `anchors: { fill: true, margins: 6 }` | `anchors.fill: parent; anchors.margins: 6` |
| `anchors: { verticalCenter: true, right: true, rightMargin: 8 }` | `anchors.verticalCenter: parent.verticalCenter; anchors.right: parent.right; anchors.rightMargin: 8` |
| `anchors: { centerIn: true }` | `anchors.centerIn: parent` |
| `anchors: { left: true, right: true, bottom: true, margins: 2 }` | `anchors.left: parent.left; anchors.right: parent.right; anchors.bottom: parent.bottom; anchors.margins: 2` (stretches between the edges; any width is ignored, as in QML) |
| `anchors: { bottom: true }` with no horizontal anchor | `anchors.bottom: parent.bottom`, x 0 |
| `width: "fill"` | `width: parent.width` (Column / ColumnLayout children stretch; elsewhere only the width is set, so anchors still place it) |
| `aspectRatio: 16 / 9` (with a width, no height) | `height: width * 9 / 16` (in a layout: `Layout.preferredHeight: width * 9 / 16`) |
| `Measured({ Layout: { fillWidth: true } }, ({ width }) => …)` | no wrapper: give the item an `id` and bind children to `id.width` (`width: (pane.width - 3 * spacing) / 4`) |
| `frame.width`, `frame.height` (variant ctx) | the window's size (`root.width` of the app window / `contentWidth` of a panel) |
| `children: [ … ]` (or second argument) | child items |
| `onClicked: () => …`, `onChanged: (v) => …` | `onClicked: …`, `onChanged: function(value) { … }` |
| `visible: false` (item is not rendered) | `visible: false` |
| `enabled: false`, `opacity: 0.4` | same |
| `x: 10, y: 20` (absolute) | `x: 10; y: 20` |
| `Live(init, (state, set) => …)` | properties on the root + signal handlers that assign them |

**Anchors and margins.** An item with no anchor on an axis sits at the
parent's left (x 0) or top (y 0), and the kit treats that edge as anchored:
`leftMargin`, `topMargin` and the `margins` shorthand apply there. Port them
as `anchors.left: parent.left` / `anchors.top: parent.top` plus the margin.
So `{ right: true, margins: 3 }` means `anchors.top` + `anchors.right` +
`anchors.margins: 3`, as in Omatinta's check badge. For a full-width strip
inset on every side, anchor both edges: `{ left, right, bottom, margins }`.
`width: "fill"` plus margins overflows by the margin, exactly as
`width: parent.width` plus `anchors.leftMargin` does in QML.
`tests/layout.html` checks these rules (`scripts/layout-tests.py`).

Colors are Qt colors: `Color.accent`, `Util.alpha(Color.foreground, 0.1)`,
`darker(fg, 1.4)` (exactly `Qt.darker`), or QML color strings (`"#aarrggbb"`
is alpha first, as in QML).

## Primitives

| HTML | QML | Notes |
| --- | --- | --- |
| `Item` | `Item` | children overlap; place them with anchors |
| `Text` | `Text { textFormat: Text.PlainText }` | always plain text; `wrapMode: Text.WordWrap / Wrap / WrapAnywhere`, `elide: Text.ElideRight`, `horizontalAlignment`, `maximumLineCount` |
| `Row`, `Column`, `Flow`, `Grid` | same | spacing 0 by default; zero-size children take no spacing |
| `RowLayout`, `ColumnLayout` | same (`QtQuick.Layouts`) | spacing 5 by default; RowLayout centres children vertically |
| `Spacer()` | `Item { Layout.fillWidth: true }` | |
| `Rectangle` | `Rectangle` | `color`, `radius`, `border.width/color` |
| `Image` | `Image` | `fillMode: Image.PreserveAspectCrop / PreserveAspectFit / Stretch` |
| `ScrollView` | `QQC.ScrollView { contentWidth: availableWidth }` | vertical only; scrollbar hidden (Qt's overlays and auto-hides) |
| `BorderSurface` | `BorderSurface` | `padding` is added to the border, like `contentTopInset` etc. |
| `PanelToolTip` | `PanelToolTip` | append to the item it describes; `visible: true` pins it open |

## qs.Ui controls (`kit/controls.js`)

All QML properties listed are supported with the same defaults. Kit-only
props start with `kit` and have no QML counterpart: drop them when porting.

| Kit | QML | Main props | Signals |
| --- | --- | --- | --- |
| `Button` | `Button` | `text iconText tooltipText selected active hasCursor focusable bordered foreground background accent fontFamily fontSize iconSize iconRotation iconSpinning horizontalPadding verticalPadding leftAlign tooltip{Background,Foreground,Border}` | `clicked rightClicked hovered(bool)` |
| `ButtonGroup` | `ButtonGroup` | `options value foreground background accent fontFamily fontSize focusable cursorIndex` (options: strings or `{value,label,icon,tooltip}`) | `changed(value) hovered(index,bool)` |
| `PanelActionButton` | `PanelActionButton` | `iconText iconSource tooltipText foreground hoverColor fontFamily fontSize size focusable hasCursor bordered outlined enabled` | `clicked hovered(bool)` |
| `HeroButton` | `HeroButton` | `glyph tooltip hasCursor` | `clicked hovered` |
| `PanelSectionHeader` | `PanelSectionHeader` | `text foreground fontFamily fontSize` | |
| `PanelSeparator` | `PanelSeparator` | `foreground strength` | |
| `CursorSurface` | `CursorSurface` | `hasCursor current outline bordered foreground accent fill currentFill` + `padding/topPadding/…` (content margins from the edge) | `hovered(bool)` (kit: `kitHoverCursor` previews hover as cursor) |
| `PanelSlider` | `PanelSlider` | `bar value minimum maximum step integer trackColor fillColor knobColor trackHeight knobSize tickCount tickColor` | `moved(v) released(v) rightClicked` |
| `TextField` | `TextField` (qs.Ui) | `text placeholderText foreground accent password revealed horizontalPadding trailingPadding verticalPadding hasCursor font readOnly` | `textChanged accepted` |
| `FilterInput` | `FilterInput` | `text color font` | `textChanged` |
| `NumberField` | `NumberField` | `label value from to stepSize foreground accent fontFamily fontSize fieldWidth hasCursor` | `modified(v) hovered(bool)` |
| `Toggle` | `Toggle` | `label description checked hasCursor rounded foreground accent fontFamily titleSize descriptionSize` | `clicked hovered(bool)` |
| `ToggleSwitch` | `ToggleSwitch` | `checked busy interactive hasCursor cursorRing cursorPad rounded foreground accent` | `toggled hovered(bool)` |
| `Dropdown` | `Dropdown` | `label value options foreground background popupBorder accent rowHeight popupRowHeight showLabel hasCursor` (kit: `kitPopupOpen`) | `changed(value) hovered(bool)` |
| `SearchableDropdown` | `SearchableDropdown` | as Dropdown + `placeholderText emptyText triggerLabel popupMinHeight` (kit: `kitSearchText`) | `changed(value)` |
| `MultiSelect` | `MultiSelect` | `label values options placeholderText emptyText noSelectionText triggerLabel showLabel …` (kit: `kitAvailableBelow`) | `changed(values)` |
| `PanelHero` | `PanelHero` | `title meta detail foreground iconOpacity metaOpacity`; **`icon` node instead of `iconComponent`, `trailingControl` node instead of a Component** | |
| `PopupMenuRow` | `PopupMenuRow` | `text checked highlighted submenu submenuBefore` | `triggered` |
| `ConfirmDialog` | `ConfirmDialog` | `opened message cancelText confirmText selectedIndex background foreground scrim selectedBackground selectedText cornerRadius` | `canceled confirmed` |
| `EdgeMist` | `EdgeMist` | `tint edge` | |

Posing states in a mockup: use the QML props first (`hasCursor`,
`selected`, `active`, `checked`, `enabled: false`). The kit adds
`kitHover`, `kitFocus`, `kitPress`, `kitTooltip` and `kitPopupOpen` for
states QML derives from the pointer or keyboard; delete them when porting.

## Surfaces (`kit/surfaces.js`)

| Kit | QML | Notes |
| --- | --- | --- |
| `KeyboardPanel({ contentWidth, contentHeight }, children)` | `KeyboardPanel { anchorItem; bar; contentWidth; contentHeight }` inside a `Panel` plugin | card only, at its settled position; `contentHeight: "auto"` = fit content (`fittedContentHeight` in QML) |
| `PopupCard({ contentWidth, contentHeight }, children)` | `PopupCard { anchorItem; bar; owner; open; … }` | border via `localOrSurfaceSpec` like the QML |
| `FloatingWindow({ width, height, color }, children)` / `AppWindow` | Quickshell `FloatingWindow { implicitWidth; implicitHeight; color }` | Hyprland border + rounding drawn around it, with the theme's `rounding_power` as a CSS `corner-shape: superellipse()` (approximation, see gaps) |
| `OverlayWindow` | `OverlayWindow` | transparent full-area layer |
| `Bar({ left, center, right })`, `barObject()` | the shell bar (`plugins/bar/Bar.qml`) and its `bar` object | for context in panel/popup frames |
| `WidgetButton` | `WidgetButton` | `text active tooltipText fontSize horizontalMargin verticalPadding fixedWidth fixedHeight dimmed concealed interactive` → `pressed(button)` |
| `BarIconButton` | `BarIconButton` | `text` glyph or `icon` node (for `iconComponent`), `labelText`, `active` |
| `BarIndicator` | `BarIndicator` | `activeText inactiveText active activeTooltipText…` |
| `BarWidget` | `BarWidget` | container |
| `OpticalGlyph` | `OpticalGlyph` | ink-box scaling/centring via canvas `measureText` |
| `SizedImage` | `SizedImage` | `url crop horizontalAlignment verticalAlignment` |

## Compositions (`kit/compose.js`)

Small assemblies of the pieces above that qs.Ui does not ship. Each is a
fixed recipe: port it by pasting the QML below (as an inline component or a
file in the app, e.g. `views/ImageTile.qml`) and mapping the props one to one.
They are not upstream `qs.Ui` types, so name them in a variant's notes.

**`Caption(text, props)`**

```qml
Text { textFormat: Text.PlainText; text: …; color: Commons.Color.muted
  font.family: Commons.Style.font.family; font.pixelSize: Commons.Style.font.caption }
```

**`TextArea({ text, placeholderText, lines = 4, foreground, accent, readOnly, label, onTextChanged })`**
— multi-line input in control chrome (Omatinta's `PromptInput.qml`).

```qml
QQC.ScrollView {
  id: root
  property int lines: 4
  contentWidth: availableWidth
  height: Math.ceil(metrics.lineSpacing * lines) + Commons.Style.spacing.inputPaddingY * 2
  clip: true
  FontMetrics { id: metrics; font.family: Commons.Style.font.family; font.pixelSize: Commons.Style.font.body }
  QQC.TextArea {
    id: area
    width: root.availableWidth; wrapMode: Text.Wrap; textFormat: TextEdit.PlainText
    color: foreground; selectionColor: Commons.Color.accent; selectedTextColor: Commons.Color.menu.background
    font.family: Commons.Style.font.family; font.pixelSize: Commons.Style.font.body
    placeholderText: …; Accessible.name: label
    topPadding: Commons.Style.spacing.inputPaddingY; bottomPadding: Commons.Style.spacing.inputPaddingY
    leftPadding: Commons.Style.spacing.controlPaddingX; rightPadding: Commons.Style.spacing.controlPaddingX
    background: null
    onTextChanged: if (activeFocus) root.edited(text)      // onTextChanged
  }
  background: BorderSurface {
    color: Commons.Style.controlFill(area.activeFocus, area.hovered, foreground, Commons.Color.accent)
    borderSpec: Commons.Border.controlSpec(area.activeFocus ? "focus" : "normal", foreground, Commons.Color.accent)
    radius: Commons.Style.cornerRadius
  }
}
```

**`Badge({ text, size = Style.space(18), color = Color.accent, textColor = Color.menu.background, anchors, inline })`**
— by default it sits over the parent's top-right corner (`anchors: { right: true,
margins: Style.space(4) }`, top implicit). `inline: true` (or `anchors: null`)
makes it a plain layout child for a RowLayout, Row or Flow: drop the
`anchors.*` lines from the recipe.

```qml
Rectangle {
  width: Commons.Style.space(18); height: width; radius: width / 2; color: Commons.Color.accent
  anchors.right: parent.right; anchors.top: parent.top; anchors.margins: Commons.Style.space(4)
  Text { anchors.centerIn: parent; text: …; color: Commons.Color.menu.background
    font.family: Commons.Style.font.family; font.pixelSize: Commons.Style.font.caption; font.bold: true }
}
```

**`ImageTile({ source, width, height | aspectRatio, selected, fillMode = crop, inset = Style.space(2), badge, tooltipText, onClicked, children })`**
— `badge` is a node or a string (→ `Badge`); `children` sit over the image.

```qml
CursorSurface {
  id: tile
  width: …; height: …                       // or height: width * 9 / 16
  foreground: Commons.Color.menu.text; bordered: true
  current: selected; hasCursor: hover.hovered
  onClicked: …
  Image { anchors.fill: parent; anchors.margins: Commons.Style.space(2)
    source: …; fillMode: Image.PreserveAspectCrop; asynchronous: true; sourceSize.width: width * 2 }
  Badge { visible: …; text: … }               // the recipe above
  HoverHandler { id: hover }
  PanelToolTip { visible: hover.hovered && text !== ""; text: … }
}
```

**`AddTile({ width, height | aspectRatio, label, iconText = "󰐕", tooltipText, onClicked })`**

```qml
CursorSurface {
  width: …; height: …; foreground: Commons.Color.menu.text; bordered: true
  hasCursor: hover.hovered; onClicked: …
  Column { anchors.centerIn: parent; spacing: Commons.Style.space(2)
    Text { anchors.horizontalCenter: parent.horizontalCenter; text: "󰐕"
      color: Qt.darker(Commons.Color.menu.text, 1.4); font.family: Commons.Style.font.family; font.pixelSize: Commons.Style.font.icon }
    Text { visible: text !== ""; anchors.horizontalCenter: parent.horizontalCenter; text: label   // Caption
      color: Commons.Color.muted; font.family: Commons.Style.font.family; font.pixelSize: Commons.Style.font.caption }
  }
  HoverHandler { id: hover }
  PanelToolTip { visible: hover.hovered; text: … }
}
```

**`VerticalSeparator({ foreground, strength = 0.12 })`** — `PanelSeparator`'s tint on a 1px column.

```qml
Rectangle { Layout.fillHeight: true; width: 1
  color: Qt.rgba(foreground.r, foreground.g, foreground.b, 0.12) }
```

**`SearchField({ placeholderText, text, iconText = "󰍉", trailing, trailingPadding, foreground, onTextChanged, onAccepted, width | Layout })`**
— a search field in form-style UI (app windows, settings): qs.Ui `TextField`
with a leading glyph in its left padding, and optionally a trailing button
(e.g. Browse…). Keyboard-driven panels search differently: a chromeless
`FilterInput` in the header with a placeholder `Text` over it while it is
empty (`plugins/menu/Menu.qml`). Build that one from `FilterInput` + `Text`;
it is not a composition.

```qml
TextField {
  id: search
  Layout.fillWidth: true
  foreground: Commons.Color.menu.text; placeholderText: …
  leftPadding: Commons.Style.spacing.controlPaddingX + Commons.Style.font.body + Commons.Style.spacing.sm
               + Commons.Border.left(Commons.Border.controlSpec("normal", foreground, Commons.Color.accent))
  trailingPadding: trailing.width + Commons.Style.space(4)        // only with a trailing button
  onTextChanged: …; onAccepted: …
  Text {                                                           // the glyph, in a 1em slot
    x: Commons.Style.spacing.controlPaddingX + Commons.Border.left(Commons.Border.controlSpec("normal", search.foreground, Commons.Color.accent))
    width: Commons.Style.font.body; horizontalAlignment: Text.AlignHCenter
    anchors.verticalCenter: parent.verticalCenter
    text: "󰍉"; color: Qt.darker(search.foreground, 1.4)
    font.family: Commons.Style.font.family; font.pixelSize: Commons.Style.font.body
  }
  PanelActionButton { id: trailing; anchors.right: parent.right; anchors.rightMargin: Commons.Style.space(2)
    anchors.verticalCenter: parent.verticalCenter; … }
}
```

`leftPadding` / `rightPadding` on the kit's `TextField` override the computed
QQC paddings (border included), as they do on the QML control.

## Other themes' data (`kit/themes.js`)

For UIs that show themes other than the active one (Omatinta's target
themes, a theme picker). The kit reads generated data; a real app reads the
theme folders itself (user themes in `~/.config/omarchy/themes/<id>/` shadow
`$OMARCHY_PATH/themes/<id>/`).

| HTML | QML / app side |
| --- | --- |
| `themeIds()` | list the two theme folders |
| `paletteOf(id)` → `{ background, foreground, accent, urgent, warning, muted, blue, red, color0…, … }` (`"#rrggbb"`) | parse `<theme>/colors.toml` with the fallbacks of `Commons/Color.qml` (`foreground` ← `color7`, `background` ← `color0`, `accent` ← `color4`, `urgent` ← `red`/`color1`, `warning` ← `yellow`/`color3`, `muted` ← `color8`) |
| `themeInfo(id)` → `{ title, mode, light, source, palette, preview, wallpapers: [{ name, file, url }] }` | `<theme>/preview.png`, `<theme>/backgrounds/*` sorted by name; `mode` from colors.toml |
| `wallpaperOf(id, i)` | `backgrounds[i % count]` |

Thumbnails (320 px wide, wallpapers cropped 16:9) come from
`scripts/gen-theme-assets.py`; in QML use the original file with
`sourceSize.width` instead.

## App compositions (`mockups/_shared/`)

An app's own wrappers, rebuilt once and shared by its rounds. Each export
names the app file it mirrors; port by using that file.

| `mockups/_shared/omatinta.js` | [Omatinta](https://github.com/miguelcorderocollar/omatinta) (`qml/views/`) |
| --- | --- |
| `ActionButton`, `IconAction`, `controlSize()` | `ActionButton.qml`, `IconAction.qml` |
| `PromptInput(ctx, lines)` | `PromptInput.qml` (= the `TextArea` recipe) |
| `ColorSwatch(color, copied)` | `ColorSwatch.qml` |
| `SourceThumbnail({ path, src, index, count, onRemoved })` | the thumbnail delegate in `SourceImages.qml` |
| `ReferenceTile({ src, picked, onToggled })` | the reference delegate in `GenerateForm.qml` |
| `Section(title, children, trailing)` | `Column { RowLayout { PanelSectionHeader { Layout.fillWidth: true } … } … }` |
| `PaletteStrip(id, size, keys, { framed })` | `Row { Repeater { model: keys; Rectangle { color: palette[modelData] } } }` over the theme's colors.toml; `framed` wraps it in `Rectangle { color: "transparent"; border.width: 1; border.color: Qt.rgba(fg.r, fg.g, fg.b, 0.3) }` (size × n + 2), so white swatches show on light themes |
| `demoAsset(name)` | demo images in `mockups/_shared/assets/omatinta/` (stand-ins for the user's files) |
| `windowColor`, `fg`, `dim`, `titleOf` | `Commons.Color.menu.background` (alpha 1), `Commons.Color.menu.text`, `Qt.darker(…, 1.4)`, the theme's display name |

## Not in the kit (needs custom QML)

Flag these in a round's notes; porting them is not mechanical.

- **Multi-line text input, image tiles, badges, add tiles, vertical
  separators**: not `qs.Ui` types; use the [Compositions](#compositions-kitcomposejs)
  and their recipes.
- **Lists/scrolling with keyboard cursor models** (`ListView`,
  `PanelKeyCatcher`, `WheelScroll`, `PointerMoveGate`): the kit has none;
  mock rows with `CursorSurface` and pass `hasCursor` from state.
- **Spinners/progress** beyond `Button.iconSpinning` (e.g. Omatinta's
  `LoadingPixels`), charts, canvases, shaders, blur, `BackgroundMedia`.
- **Animations**: open/close and morph motion of `KeyboardPanel` /
  `PopupCard`, Toggle knob throw, slider easing are approximated by CSS
  transitions; panel morphing between bar widgets is not reproduced.
- **Window management**: Hyprland placement, focus, layer-shell anchoring,
  multi-monitor, `HyprlandFocusGrab` (click-outside closes popups in the kit
  by document listener only).
- **Per-theme Hyprland border**: the window frame uses `[hyprland]
  active-border` from shell.toml (`Border.hyprlandActiveSpec`); a theme's
  own `hyprland.conf` colors and `general:border_size` are not read.
- **Internationalisation**: strings are English (`en` shell catalog);
  right-to-left mirroring is not simulated.
- **Fonts other than the shell font**, `Text.RichText`, `Text.StyledText`.

## Rendering differences you may see

- Corners: `Style.cornerRadius` is whatever `hyprctl getoption
  decoration:rounding` reports, so in the explorer it resolves per theme in
  Omarchy's load order (defaults 0 → theme `hyprland.lua` → `~/.config/hypr`
  → toggles; see `scripts/gen-tokens.py`). Every shell surface (KeyboardPanel,
  PopupCard, tooltips, controls) is a QML `Rectangle { radius }`: circular
  corners whatever `rounding_power` says. Only the window that Hyprland
  decorates (`FloatingWindow`) takes the squircle `rounding_power` shape
  (Solitude: 3), drawn with CSS `corner-shape`; the shell can't read that
  option, so a port never needs it.

- Qt hints glyph outlines vertically, Chrome does not: cap heights can be a
  pixel taller/shorter. Baselines match (the kit measures Chrome's baseline
  per size and shifts text to Qt's `round(1.02 × px)`).
- Dark text on light themes renders slightly heavier in Qt.
- `TextField` password dots use the browser's glyph, not `●` at Qt's
  spacing.
- `NumberField`'s spin indicators are drawn to match the default QQC style
  as the shell renders them (small dark arrows), not Qt's own image.
