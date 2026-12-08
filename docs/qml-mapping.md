# HTML kit ↔ QML mapping

Every kit function is named after the QML type it ports and takes the QML
property names, so a mockup translates to QML line by line. This file is the
dictionary for that translation, plus the list of things the kit does not
provide (a mockup that uses them needs custom QML).

Ground truth: `/usr/share/omarchy/shell/Ui/*.qml` and
`/usr/share/omarchy/shell/Commons/*.qml`. Sync procedure:
`.claude/skills/sync-kit/SKILL.md`.

## Imports

| HTML (ES module) | QML |
| --- | --- |
| `import { Color, Style, Border, Util } from "../../kit/core.js"` | `import qs.Commons` + `import qs.Commons as Commons` (`Commons.Color`, `Style`, `Border`, `Util`) |
| `import { Button, … } from "../../kit/controls.js"` | `import qs.Ui` |
| `import { KeyboardPanel, PopupCard, Bar, … } from "../../kit/surfaces.js"` | `import qs.Ui` (+ `import Quickshell` for windows) |
| `import { Item, Text, Row, Column, RowLayout, … } from "../../kit/core.js"` | `import QtQuick` + `import QtQuick.Layouts` |
| `import { darker, rgba } from "../../kit/qt.js"` | `Qt.darker`, `Qt.rgba` |

## Writing props

| HTML | QML |
| --- | --- |
| `Button({ text: "Apply", bordered: true })` | `Button { text: "Apply"; bordered: true }` |
| `font: { pixelSize: Style.font.body, bold: true }` or `"font.pixelSize": …` | `font.pixelSize: Style.font.body; font.bold: true` |
| `Layout: { fillWidth: true, preferredHeight: 32 }` | `Layout.fillWidth: true; Layout.preferredHeight: 32` |
| `anchors: { fill: true, margins: 6 }` | `anchors.fill: parent; anchors.margins: 6` |
| `anchors: { verticalCenter: true, right: true, rightMargin: 8 }` | `anchors.verticalCenter: parent.verticalCenter; anchors.right: parent.right; anchors.rightMargin: 8` |
| `anchors: { centerIn: true }` | `anchors.centerIn: parent` |
| `width: "fill"` | `width: parent.width` |
| `children: [ … ]` (or second argument) | child items |
| `onClicked: () => …`, `onChanged: (v) => …` | `onClicked: …`, `onChanged: function(value) { … }` |
| `visible: false` (item is not rendered) | `visible: false` |
| `enabled: false`, `opacity: 0.4` | same |
| `x: 10, y: 20` (absolute) | `x: 10; y: 20` |
| `Live(init, (state, set) => …)` | properties on the root + signal handlers that assign them |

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
| `FloatingWindow({ width, height, color }, children)` / `AppWindow` | Quickshell `FloatingWindow { implicitWidth; implicitHeight; color }` | Hyprland border + rounding drawn around it (approximation, see gaps) |
| `OverlayWindow` | `OverlayWindow` | transparent full-area layer |
| `Bar({ left, center, right })`, `barObject()` | the shell bar (`plugins/bar/Bar.qml`) and its `bar` object | for context in panel/popup frames |
| `WidgetButton` | `WidgetButton` | `text active tooltipText fontSize horizontalMargin verticalPadding fixedWidth fixedHeight dimmed concealed interactive` → `pressed(button)` |
| `BarIconButton` | `BarIconButton` | `text` glyph or `icon` node (for `iconComponent`), `labelText`, `active` |
| `BarIndicator` | `BarIndicator` | `activeText inactiveText active activeTooltipText…` |
| `BarWidget` | `BarWidget` | container |
| `OpticalGlyph` | `OpticalGlyph` | ink-box scaling/centring via canvas `measureText` |
| `SizedImage` | `SizedImage` | `url crop horizontalAlignment verticalAlignment` |

## Not in the kit (needs custom QML)

Flag these in a round's notes; porting them is not mechanical.

- **Multi-line text input.** There is no `qs.Ui` TextArea. Omatinta's
  `PromptInput` wraps `QQC.TextArea` in a `QQC.ScrollView` with a
  `BorderSurface` background; the baseline round shows how to mock it.
- **Image thumbnails with selection badges, grids of tiles** (Omatinta's
  reference tiles): compose from `BorderSurface` + `Image` + `Rectangle`;
  QML needs the same composition by hand.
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

- Qt hints glyph outlines vertically, Chrome does not: cap heights can be a
  pixel taller/shorter. Baselines match (the kit measures Chrome's baseline
  per size and shifts text to Qt's `round(1.02 × px)`).
- Dark text on light themes renders slightly heavier in Qt.
- `TextField` password dots use the browser's glyph, not `●` at Qt's
  spacing.
- `NumberField`'s spin indicators are drawn to match the default QQC style
  as the shell renders them (small dark arrows), not Qt's own image.
