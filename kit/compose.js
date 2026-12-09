// Generic compositions: small, documented assemblies of qs.Ui pieces that
// apps keep rebuilding and that qs.Ui does not ship. Each one is a few lines
// of QML; the recipe sits under "Compositions" in docs/qml-mapping.md, so a
// port copies the recipe instead of re-deriving it.
//
//   TextArea          multi-line input with kit control chrome (QQC TextArea glue)
//   ImageTile         clickable image tile: CursorSurface + Image (+ Badge)
//   Badge             small accent disc with a glyph or number (corner or inline)
//   AddTile           dashed-role "add" tile: CursorSurface + glyph + caption
//   VerticalSeparator PanelSeparator turned on its side (Rectangle glue)
//   SearchField       TextField with a leading glyph (and optional trailing button)
//   Caption           muted caption-size Text
//
// App-specific compositions (an app's own ActionButton etc.) live in
// mockups/_shared/<app>.js.
import { Color, Style, Border, px, el, item, surface, cssColor, lineHeight, normalize, flat, FONT_METRICS, Text, Column, Rectangle, Image, typed } from "./core.js";
import { CursorSurface, PanelToolTip, TextField } from "./controls.js";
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
//   anchors.top: parent.top; anchors.right: parent.right; anchors.margins: …
//   Text { anchors.centerIn: parent; text; color: Color.menu.background; font.bold: true; font.pixelSize: Style.font.caption } }
// Default: over the top-right corner of its parent (anchors { right, margins:
// Style.space(4) }; top is implicit). Pass `anchors` to move it (e.g.
// { bottom: true, margins }) or `inline: true` to use it as a plain layout
// child (RowLayout / Row / Flow): no anchors, same as QML without anchors.*.
export function Badge(props = {}) {
  const p = normalize(props);
  const size = p.size ?? Style.space(18);
  const anchors = p.inline ? undefined : p.anchors === undefined ? { right: true, margins: Style.space(4) } : p.anchors ?? undefined;
  return Rectangle({ width: size, height: size, radius: size / 2, color: p.color ?? Color.accent,
    anchors, Layout: p.Layout, opacity: p.opacity, z: p.z, id: p.id, visible: p.visible },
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

// A search / filter field in form-style UI (app windows, settings): qs.Ui
// TextField (chrome, placeholderText, focus ring) with a leading glyph in
// the left padding. Keyboard panels use a different pattern: a chromeless
// FilterInput in the header with a placeholder Text over it while empty
// (plugins/menu/Menu.qml); build that from FilterInput + Text directly.
//
// TextField {
//   id: search
//   foreground: Commons.Color.menu.text; placeholderText: …
//   leftPadding: Commons.Style.spacing.controlPaddingX + Commons.Style.font.body + Commons.Style.spacing.sm
//                + Commons.Border.left(Commons.Border.controlSpec("normal", foreground, Commons.Color.accent))
//   trailingPadding: trailing.width + Commons.Style.space(4)          // only with a trailing button
//   onTextChanged: …; onAccepted: …
//   Text { x: Commons.Style.spacing.controlPaddingX + 1; width: Commons.Style.font.body   // + border width
//     anchors.verticalCenter: parent.verticalCenter; horizontalAlignment: Text.AlignHCenter
//     text: "󰍉"; color: Qt.darker(search.foreground, 1.4)
//     font.family: Commons.Style.font.family; font.pixelSize: Commons.Style.font.body }
//   PanelActionButton { id: trailing; anchors.right: parent.right; anchors.rightMargin: Commons.Style.space(2)
//     anchors.verticalCenter: parent.verticalCenter; … }
// }
export function SearchField(props = {}) {
  const p = normalize(props);
  const fg = p.foreground ?? Color.menu.text;
  const accent = p.accent ?? Color.accent;
  const fontSize = p.font?.pixelSize ?? Style.font.body;
  const bl = Border.controlSpec("normal", qcolor(fg), qcolor(accent)).widths?.left ?? 1;
  const pad = Style.spacing.controlPaddingX;
  const { iconText, trailing, trailingPadding, ...rest } = p;
  const trailingW = trailing ? (trailingPadding ?? Style.space(22)) : undefined;
  const field = TextField({ ...rest, foreground: fg, accent,
    leftPadding: pad + fontSize + Style.spacing.sm + bl,
    trailingPadding: trailingW });
  const glyph = el("div", "qs-searchfield-glyph", { position: "absolute", left: px(pad + bl), top: "0", bottom: "0", width: px(fontSize),
    display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" },
  Text({ text: iconText ?? "󰍉", color: darker(fg, 1.4), font: { pixelSize: fontSize } }));
  field.appendChild(glyph);
  if (trailing) field.appendChild(el("div", "qs-searchfield-trailing", { position: "absolute", right: px(Style.space(2)), top: "0", bottom: "0", display: "flex", alignItems: "center" }, trailing));
  return field;
}

// QML type tags (kit/core.js `typed`).
Caption = typed("Caption", Caption, (text, p) => ({ text, ...p }));
TextArea = typed("TextArea", TextArea);
Badge = typed("Badge", Badge);
ImageTile = typed("ImageTile", ImageTile);
AddTile = typed("AddTile", AddTile);
VerticalSeparator = typed("VerticalSeparator", VerticalSeparator);
SearchField = typed("SearchField", SearchField);
