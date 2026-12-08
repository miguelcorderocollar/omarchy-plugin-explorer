// Generic compositions: small, documented assemblies of qs.Ui pieces that
// apps keep rebuilding and that qs.Ui does not ship. Each one is a few lines
// of QML; the recipe sits under "Compositions" in docs/qml-mapping.md, so a
// port copies the recipe instead of re-deriving it.
//
//   TextArea          multi-line input with kit control chrome (QQC TextArea glue)
//   ImageTile         clickable image tile: CursorSurface + Image (+ Badge)
//   Badge             small accent disc with a glyph or number
//   AddTile           dashed-role "add" tile: CursorSurface + glyph + caption
//   VerticalSeparator PanelSeparator turned on its side (Rectangle glue)
//   Caption           muted caption-size Text
//
// App-specific compositions (an app's own ActionButton etc.) live in
// mockups/_shared/<app>.js.
import { Color, Style, Border, px, el, item, surface, cssColor, lineHeight, normalize, flat, FONT_METRICS, Text, Column, Rectangle, Image } from "./core.js";
import { CursorSurface, PanelToolTip } from "./controls.js";
import { darker, rgba, color as qcolor } from "./qt.js";

// Text { color: Color.muted; font.pixelSize: Style.font.caption }
export function Caption(text, props = {}) {
  return Text({ text, color: Color.muted, font: { pixelSize: Style.font.caption }, ...props });
}

// QQC.ScrollView { QQC.TextArea { background: null } background: BorderSurface {…} }
// `lines` sets the height (FontMetrics.lineSpacing × lines + vertical padding),
// as Omatinta's PromptInput.qml does. `onTextChanged(text)` fires on input;
// callers usually store it without re-rendering (keeps focus and caret).
export function TextArea(props = {}) {
  const p = normalize(props);
  const fg = p.foreground ?? Color.menu.text;
  const accent = p.accent ?? Color.accent;
  const fontSize = p.font?.pixelSize ?? Style.font.body;
  const lines = p.lines ?? 4;
  const area = el("textarea", "qs-input", {
    fontSize: px(fontSize), lineHeight: px(lineHeight(fontSize)), color: cssColor(fg),
    padding: `${Style.spacing.inputPaddingY}px ${Style.spacing.controlPaddingX}px`, height: "100%",
    "--qs-selection": cssColor(accent), "--qs-placeholder": cssColor(darker(fg, 1.6)),
  });
  area.value = p.text ?? "";
  area.placeholder = p.placeholderText ?? "";
  area.spellcheck = false;
  area.readOnly = !!p.readOnly;
  if (p.label) area.setAttribute("aria-label", p.label);
  area.addEventListener("input", () => p.onTextChanged?.(area.value));
  const box = surface("div", "qs-item qs-focw", {
    rest: { fill: Style.controlFill(false, false, fg, accent), border: Border.controlSpec("normal", fg, accent) },
    hover: { fill: Style.controlFill(false, true, fg, accent), border: Border.controlSpec("normal", fg, accent) },
    focus: { fill: Style.controlFill(true, true, fg, accent), border: Border.controlSpec("focus", fg, accent) },
    radius: Style.cornerRadius,
  }, item(area, { anchors: { fill: true } }));
  const lineSpacing = (FONT_METRICS.ascent + FONT_METRICS.descent) * fontSize;
  box.style.height = px(p.height ?? Math.ceil(lineSpacing * lines) + Style.spacing.inputPaddingY * 2);
  const { height, ...rest } = p;
  return item(box, { width: "fill", ...rest });
}

// Rectangle { width: size; height: size; radius: width / 2; color: Color.accent
//   anchors.right: parent.right; anchors.margins: …
//   Text { anchors.centerIn: parent; text; color: Color.menu.background; font.bold: true; font.pixelSize: Style.font.caption } }
export function Badge(props = {}) {
  const p = normalize(props);
  const size = p.size ?? Style.space(18);
  return Rectangle({ width: size, height: size, radius: size / 2, color: p.color ?? Color.accent,
    anchors: p.anchors ?? { right: true, margins: Style.space(4) }, opacity: p.opacity, z: p.z },
  Text({ text: String(p.text ?? ""), color: p.textColor ?? Color.menu.background, font: { bold: true, pixelSize: p.fontSize ?? Style.font.caption }, anchors: { centerIn: true } }));
}

// CursorSurface { bordered: true; current: selected; onClicked
//   Image { anchors.fill: parent; anchors.margins: inset; fillMode: Image.PreserveAspectCrop; asynchronous: true }
//   Badge { … }  PanelToolTip { visible: hovered; text } }
// Size with width/height, or width + aspectRatio. `badge` is a node or a
// string (rendered as Badge). `children` go on top of the image.
export function ImageTile(props = {}) {
  const p = normalize(props);
  const { source, selected, fillMode, inset, badge, tooltipText, children, ...rest } = p;
  return CursorSurface({
    foreground: Color.menu.text, bordered: true, kitHoverCursor: true, ...rest, current: !!selected,
    children: [
      Image({ source, fillMode: fillMode ?? Image.PreserveAspectCrop, anchors: { fill: true, margins: inset ?? Style.space(2) } }),
      typeof badge === "string" || typeof badge === "number" ? Badge({ text: badge }) : badge,
      ...flat(children),
      tooltipText ? PanelToolTip({ text: tooltipText }) : null,
    ],
  });
}

// CursorSurface { bordered: true
//   Column { anchors.centerIn: parent; spacing: Style.space(2)
//     Text { text: "󰐕"; color: Qt.darker(foreground, 1.4); font.pixelSize: Style.font.icon }
//     Text { text: label; color: Color.muted; font.pixelSize: Style.font.caption } }
//   PanelToolTip { … } }
export function AddTile(props = {}) {
  const p = normalize(props);
  const { label, iconText, tooltipText, ...rest } = p;
  const fg = p.foreground ?? Color.menu.text;
  return CursorSurface({
    foreground: fg, bordered: true, kitHoverCursor: true, ...rest,
    children: [
      Column({ anchors: { centerIn: true }, spacing: Style.space(2), children: [
        Text({ text: iconText ?? "󰐕", color: darker(fg, 1.4), font: { pixelSize: Style.font.icon }, horizontalAlignment: Text.AlignHCenter, width: "fill" }),
        label ? Caption(label, { horizontalAlignment: Text.AlignHCenter, width: "fill" }) : null,
      ] }),
      tooltipText ? PanelToolTip({ text: tooltipText }) : null,
    ],
  });
}

// Rectangle { width: 1; Layout.fillHeight: true
//   color: Qt.rgba(foreground.r, foreground.g, foreground.b, 0.12) }   (PanelSeparator's tint)
export function VerticalSeparator(props = {}) {
  const p = normalize(props);
  const c = qcolor(p.foreground ?? Color.menu.text);
  return Rectangle({ width: 1, color: rgba(c.r, c.g, c.b, p.strength ?? 0.12), Layout: { fillHeight: true }, ...p });
}
