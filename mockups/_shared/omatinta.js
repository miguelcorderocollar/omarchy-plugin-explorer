// Omatinta's own components (qml/views/*.qml in https://github.com/miguelcorderocollar/omatinta), rebuilt
// once for every Omatinta round. Each mirrors the named QML file, so a port
// keeps using that file; new pieces invented in a round belong in the round
// until they are picked, then move here with a note in docs/qml-mapping.md.
import { Color, Style, Border, px, el, item, surface, typed, Item, Text, Row, Column, RowLayout, Rectangle, Image } from "../../kit/core.js";
import { Button, PanelActionButton, PanelSectionHeader, PanelToolTip } from "../../kit/controls.js";
import { TextArea, Badge } from "../../kit/compose.js";
import { paletteOf, themeInfo } from "../../kit/themes.js";
import { darker, rgba, color as qcolor } from "../../kit/qt.js";

// Demo data shared by every Omatinta round (mockups/_shared/assets/omatinta/):
// source.png (clean source image), ref-*.jpg (ethereal backgrounds as style
// references), result*.png/jpg (generated outputs). Add new demo images
// here rather than to a round's own assets/.
export const demoAsset = (name) => new URL(`./assets/omatinta/${name}`, import.meta.url).href;

// The app window paints Color.menu.background at full alpha (AppContent.qml).
export const windowColor = () => rgba(Color.menu.background.r, Color.menu.background.g, Color.menu.background.b, 1);
export const fg = () => Color.menu.text;
export const dim = () => darker(Color.menu.text, 1.4);
export const titleOf = (id) => themeInfo(id).title;

// ActionButton.qml / IconAction.qml: bordered, focusable, one control height.
export const controlSize = () => Math.max(Style.spacing.controlHeight, Style.font.body + Style.spacing.controlPaddingY * 2 + 2);
export const ActionButton = typed("ActionButton", (p) => Button({
  focusable: true, bordered: true, iconSize: p.fontSize ?? Style.font.body, height: controlSize(),
  opacity: p.enabled === false ? 0.4 : 1, ...p,
}));
export const IconAction = typed("IconAction", (p) => PanelActionButton({
  focusable: true, bordered: true, size: controlSize(), opacity: p.enabled === false ? 0.4 : 1, ...p,
}));

// PromptInput.qml (QQC TextArea in kit chrome). Edits write state.prompt
// without a re-render so the caret stays put.
export function PromptInput({ state }, lines = 4) {
  return TextArea({ text: state.prompt, placeholderText: "Describe the recolor…", label: "Generation prompt", lines,
    onTextChanged: (v) => { state.prompt = v; } });
}

// ColorSwatch.qml: a 24px bordered Button with the color inset by 2.
export function ColorSwatch(swatchColor, copied = false) {
  const b = Button({ width: Style.space(24), height: Style.space(24), focusable: true, bordered: true, foreground: Color.menu.text, tooltipText: copied ? "Copied" : "Copy color" });
  const inner = Rectangle({ color: swatchColor, radius: Math.max(0, Style.cornerRadius - Style.space(2)) });
  Object.assign(inner.style, { position: "absolute", inset: px(Style.space(2)) });
  b.appendChild(inner);
  return b;
}

// SourceImages.qml thumbnail: BorderSurface 88×56 with a remove button
// (top right) and, when there are several sources, its index (bottom left).
export function SourceThumbnail({ path, src, index, count, onRemoved }) {
  const t = surface("div", "qs-item", { rest: { fill: "transparent", border: Border.controlSpec("normal", fg(), Color.accent) }, radius: Style.cornerRadius }, [
    Image({ source: src, fillMode: Image.PreserveAspectCrop, anchors: { fill: true, margins: Style.space(2) } }),
    item(surface("div", "qs-item", { rest: { fill: Color.menu.background, border: null }, radius: Style.cornerRadius },
      PanelActionButton({ focusable: true, iconText: "×", tooltipText: "Remove " + path, onClicked: onRemoved })),
    { anchors: { right: true } }),
    count > 1 ? Rectangle({ color: Color.menu.background, width: Style.space(16), height: Style.space(16), anchors: { bottom: true } },
      Text({ text: String(index + 1), color: fg(), font: { pixelSize: Style.font.caption }, anchors: { centerIn: true } })) : null,
    PanelToolTip({ text: "~/Pictures/" + path }),
  ]);
  Object.assign(t.style, { width: px(Style.space(88)), height: px(Style.space(56)) });
  return t;
}

// GenerateForm.qml reference tile: Item 88×56, BorderSurface ("selected"
// border when picked) around the image, check Badge top right.
export function ReferenceTile({ src, picked, onToggled }) {
  const tile = el("div", "qs-item", { width: px(Style.space(88)), height: px(Style.space(56)), cursor: "pointer" }, [
    item(surface("div", "qs-item", { rest: { fill: "transparent", border: Border.controlSpec(picked ? "selected" : "normal", fg(), Color.accent) }, radius: Style.cornerRadius },
      Image({ source: src, fillMode: Image.PreserveAspectCrop, anchors: { fill: true, margins: 2 } })), { anchors: { fill: true } }),
    picked ? Badge({ text: "✓", anchors: { right: true, margins: Style.space(3) } }) : null,
  ]);
  tile.tabIndex = 0;
  tile.addEventListener("click", onToggled);
  return tile;
}

// A labelled block: PanelSectionHeader row (+ trailing item), then content.
export const Section = typed("Section", (title, children, trailing) => Column({ width: "fill", spacing: Style.spacing.sm, children: [
  RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [PanelSectionHeader({ text: title, foreground: fg(), Layout: { fillWidth: true } }), trailing] }),
  ...[].concat(children),
] }), (title) => ({ text: title }));

// A target theme's colors as a strip of squares (data: its colors.toml).
// `framed`: a 1px hairline (foreground at 0.3) around the strip so swatches
// that match the background (white on light themes) stay visible:
//   Rectangle { color: "transparent"; border.width: 1; border.color: Qt.rgba(fg.r, fg.g, fg.b, 0.3)
//     width: size * keys.length + 2; height: size + 2
//     Row { x: 1; y: 1; Repeater { … } } }
export const SWATCH_KEYS = ["background", "foreground", "accent", "blue", "red"];
export function PaletteStrip(id, size = Style.space(10), keys = SWATCH_KEYS, { framed = false } = {}) {
  const pal = paletteOf(id);
  const swatches = keys.map((k) => Rectangle({ width: size, height: size, color: pal[k] || pal.foreground }));
  if (!framed) return Row({ spacing: 0, children: swatches });
  const c = qcolor(fg());
  return Rectangle({ color: "transparent", border: { width: 1, color: rgba(c.r, c.g, c.b, 0.3) }, width: size * keys.length + 2, height: size + 2 },
    Row({ x: 1, y: 1, spacing: 0, children: swatches }));
}

// QML type tags: the Omatinta file each one mirrors (kit/core.js `typed`).
PromptInput = typed("PromptInput", PromptInput, (ctx, lines = 4) => ({ lines }));
ColorSwatch = typed("ColorSwatch", ColorSwatch, (color, copied) => ({ color, copied }));
SourceThumbnail = typed("SourceThumbnail", SourceThumbnail, ({ path, index, count }) => ({ source: path, index, count }));
ReferenceTile = typed("ReferenceTile", ReferenceTile, ({ src, picked }) => ({ source: src, selected: picked }));
PaletteStrip = typed("PaletteStrip", PaletteStrip, (id, size, keys, opts) => ({ theme: id, size, ...(opts || {}) }));
