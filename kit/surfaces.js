// Window and panel chrome, plus the bar pieces, ported from qs.Ui:
// KeyboardPanel / PopupCard cards, a Hyprland-managed app window
// (FloatingWindow), OverlayWindow, the bar strip (Bar + WidgetButton /
// BarIconButton / BarIndicator / OpticalGlyph) and SizedImage.
//
// Windows render the card or window at its final, settled geometry; the open
// and morph animations are not reproduced (see docs/qml-mapping.md).
import {
  Color, Style, Border, Util, px, el, item, normalize, flat, surface, cssColor,
  Text, Item, lineHeight, tooltipNode, emit, baselineShift, FONT_METRICS, typed, currentTokens,
} from "./core.js";
import { color as qcolor, darker } from "./qt.js";

const sides = (spec) => ({ t: Border.top(spec), r: Border.right(spec), b: Border.bottom(spec), l: Border.left(spec) });

function card(spec, padding, children, extraClass = "") {
  const s = sides(spec);
  const node = surface("div", "qs-card " + extraClass, { rest: { fill: Color.popups.background, border: spec }, radius: Style.cornerRadius }, children);
  node.style.padding = `${padding + s.t}px ${padding + s.r}px ${padding + s.b}px ${padding + s.l}px`;
  return node;
}

// KeyboardPanel card: contentWidth x contentHeight is the whole card (border
// and popupPadding inside it), as in the QML.
export function KeyboardPanel(props = {}, children) {
  const p = normalize(props);
  const spec = p.borderSpec || Border.surfaceSpec("popups", "border", Color.popups.border, Math.max(1, Style.space(2)));
  const node = card(spec, p.padding ?? Style.spacing.popupPadding, flat(children ?? p.children), "qs-keyboardpanel");
  node.style.width = px(p.contentWidth ?? Style.space(280));
  if (p.contentHeight !== "auto") node.style.height = px(p.contentHeight ?? Style.space(200));
  return item(node, p);
}

// PopupCard: the bar widget's click card. Same chrome as KeyboardPanel but
// its border goes through localOrSurfaceSpec (a per-card borderColor wins).
export function PopupCard(props = {}, children) {
  const p = normalize(props);
  const spec = p.borderSpec || Border.localOrSurfaceSpec("popups", "border", p.borderColor ?? Color.popups.border, Color.popups.border, Math.max(1, Style.space(2)));
  const node = card(spec, p.padding ?? Style.spacing.popupPadding, flat(children ?? p.children), "qs-popupcard");
  node.style.width = px(p.contentWidth ?? Style.space(280));
  if (p.contentHeight !== "auto") node.style.height = px(p.contentHeight ?? Style.space(200));
  return item(node, p);
}
// PopupCard / KeyboardPanel size helpers (no screen clamp in the browser).
export const fittedContentHeight = (implicitHeight, padding = Style.spacing.popupPadding, spec = Border.surfaceSpec("popups", "border", Color.popups.border, Math.max(1, Style.space(2)))) =>
  Math.round(Math.max(0, implicitHeight) + padding * 2 + Border.top(spec) + Border.bottom(spec));

// A Quickshell FloatingWindow as Hyprland shows it: client area filled with
// `color`, clipped to decoration:rounding (Style.cornerRadius), with the
// active border drawn outside it. The border uses [hyprland] active-border
// from shell.toml (Border.hyprlandActiveSpec) at `borderSize` (Hyprland's
// general:border_size for the theme, see hyprlandOf in kit/app.js). Hyprland
// shapes the corners with decoration:rounding_power (2 = circular, higher =
// squircle); CSS corner-shape: superellipse(log2(power)) draws the same
// curve. Pass `decorated: false` for the bare client.
export function FloatingWindow(props = {}, children) {
  const p = normalize(props);
  const r = Style.cornerRadius;
  const hypr = currentTokens().knobs?.hyprland || {};
  const power = hypr.roundingPower ?? 2;
  const client = el("div", "qs-window-client", {
    width: px(p.width ?? p.implicitWidth ?? 640), height: px(p.height ?? p.implicitHeight ?? 480),
    background: cssColor(p.color ?? Color.background), borderRadius: px(r),
  }, flat(children ?? p.children));
  if (r > 0 && power !== 2) client.style.setProperty("--qs-corner-shape", `superellipse(${Math.round(Math.log2(Math.max(1, power)) * 1000) / 1000})`);
  if (p.decorated === false) return item(client, { ...p, width: undefined, height: undefined });
  const bs = p.borderSize ?? hypr.borderSize ?? 2;
  const spec = Border.hyprlandActiveSpec(Color.accent, bs);
  const w = { top: bs, right: bs, bottom: bs, left: bs };
  const frame = surface("div", "qs-window-frame", { rest: { fill: "transparent", border: { ...spec, widths: w } }, radius: r > 0 ? r + bs : 0 }, client);
  frame.style.padding = px(bs);
  if (r > 0 && power !== 2) frame.style.setProperty("--qs-corner-shape", client.style.getPropertyValue("--qs-corner-shape"));
  return item(frame, { ...p, width: undefined, height: undefined });
}
export function AppWindow(props, children) { return FloatingWindow(props, children); }

// OverlayWindow: a transparent full-screen layer; children place themselves.
export function OverlayWindow(props = {}, children) {
  const p = normalize(props);
  if (p.shown === false) return null;
  const node = el("div", "qs-item qs-overlay", { position: "absolute", inset: "0" }, flat(children ?? p.children));
  return item(node, p);
}

// ---------------------------------------------------------------- bar

const canvas = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
function fontString(size, bold) {
  const fam = getComputedStyle(document.documentElement).getPropertyValue("--qs-font") || "";
  return `${bold ? "700 " : ""}${size}px ${fam.trim() || '"JetBrainsMono Nerd Font", monospace'}`;
}
// QFontMetrics.tightBoundingRect: ink box relative to the pen at the baseline.
export function tightBoundingRect(text, size, bold = false) {
  canvas.font = fontString(size, bold);
  const m = canvas.measureText(text);
  return { x: -m.actualBoundingBoxLeft, y: -m.actualBoundingBoxAscent, width: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, height: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, advance: m.width };
}

// OpticalGlyph: scales a glyph so its ink fits `paintedSize` and centres the
// ink (not the advance box) in the item.
export function OpticalGlyph(props = {}) {
  const p = normalize(props);
  const w = p.width ?? Style.bar.iconCanvas, h = p.height ?? Style.bar.iconCanvas;
  const fs = Math.max(1, Math.round(p.fontSize ?? Style.font.body));
  const ink100 = tightBoundingRect(p.text ?? "", fs * 100);
  const ink = { x: ink100.x / 100, y: ink100.y / 100, width: ink100.width / 100, height: ink100.height / 100 };
  const tw = Math.max(1, ink.width), th = Math.max(1, ink.height);
  const paintedSize = p.paintedSize ?? 0;
  const scale = paintedSize > 0 ? Math.min(paintedSize, w, h) / Math.max(tw, th) : 1;
  const baselineOffset = Math.round(FONT_METRICS.ascent * fs);
  const gx = w / 2 - (ink.x + tw / 2) * scale;
  const gy = paintedSize > 0 ? h / 2 - (baselineOffset + ink.y + th / 2) * scale : Math.round((h - lineHeight(fs)) / 2);
  const glyph = Text({ text: p.text ?? "", color: p.color ?? Color.foreground, font: { pixelSize: fs } });
  const holder = el("div", "qs-optical", { position: "absolute", left: px(gx), top: px(gy), transformOrigin: "0 0", transform: `scale(${scale})` }, glyph);
  const node = el("div", "qs-item", { width: px(w), height: px(h), position: "relative" }, holder);
  return item(node, { ...p, width: undefined, height: undefined });
}

// Bar strip. `bar` is the object widgets read (QML's Bar): foreground /
// barForeground / background / urgent / barSize / vertical / fontFamily.
export function barObject(overrides = {}) {
  return {
    foreground: Color.bar.text, barForeground: Color.bar.text, background: Color.bar.background,
    urgent: Color.bar.active, position: "top", vertical: false, barSize: Style.bar.sizeHorizontal,
    fontFamily: Style.font.family, ...overrides,
  };
}

// Bar({ width, left: [...], center: [...], right: [...] }): the horizontal
// bar with its three sections, edge margins space(8) as in Bar.qml.
export function Bar(props = {}) {
  const p = normalize(props);
  const bar = p.bar || barObject();
  const section = (kids, cls) => el("div", "qs-bar-section " + cls, null, flat(kids));
  const node = el("div", "qs-bar", {
    height: px(bar.barSize), background: cssColor(bar.background), color: cssColor(bar.barForeground),
    paddingInline: px(Style.space(8)), width: p.width !== undefined ? px(p.width) : "100%",
  }, [section(p.left, "qs-bar-left"), section(p.center, "qs-bar-center"), section(p.right, "qs-bar-right")]);
  return item(node, { ...p, width: undefined });
}

function isIconGlyph(text) {
  const s = String(text || "");
  if (!s) return false;
  const code = s.codePointAt(0);
  if (s.length !== (code > 0xffff ? 2 : 1)) return false;
  return (code >= 0xe000 && code <= 0xf8ff) || (code >= 0xf0000 && code <= 0xffffd) || (code >= 0x100000 && code <= 0x10fffd) || (code >= 0x2190 && code <= 0x2bff);
}

function barTooltip(node, text, forced) {
  if (!text) return;
  const spec = Border.localOrSurfaceSpec("tooltip", "border", Color.tooltip.border, Color.tooltip.border, Style.normalBorderWidth);
  node.appendChild(tooltipNode({ text, background: Color.tooltip.background, foreground: Color.tooltip.text, borderSpec: spec, radius: Style.cornerRadius, fontSize: Style.font.bodySmall, below: true, forced }));
}

// WidgetButton: the bar's text / glyph button.
export function WidgetButton(props = {}) {
  const p = normalize(props);
  const bar = p.bar || barObject();
  const vertical = !!bar.vertical;
  const barSize = bar.barSize ?? Style.bar.sizeHorizontal;
  const fontSize = p.fontSize ?? Style.font.body;
  const fg = qcolor(p.foreground ?? bar.barForeground);
  const activeColor = qcolor(p.activeColor ?? bar.urgent);
  const text = p.text ?? "";
  const iconLabel = p.labelVisible !== false && isIconGlyph(text);
  const color = p.active && p.useActiveColor !== false ? activeColor : fg;
  const hm = Style.spaceReal(p.horizontalMargin ?? 8.5), vp = Style.spaceReal(p.verticalPadding ?? 6);
  let content, w, h;
  if (iconLabel) {
    content = OpticalGlyph({ text, fontSize, paintedSize: Style.bar.iconSize, color, anchors: { centerIn: true } });
    w = vertical ? barSize : Style.bar.iconSlot;
    h = vertical ? Style.bar.iconSlot : barSize;
  } else {
    // centerFigures: centre digits ("0"'s ink) rather than the line box.
    const zero = tightBoundingRect("0", fontSize);
    const ascent = FONT_METRICS.ascent * fontSize, descent = FONT_METRICS.descent * fontSize;
    const offset = p.centerFigures === false || vertical || text.includes("\n") ? 0 : (descent - ascent + zero.height) / 2;
    content = Text({ text, color, font: { pixelSize: fontSize }, horizontalAlignment: Text.AlignHCenter, anchors: { centerIn: true, verticalCenterOffset: offset } });
    const lw = p.labelVisible === false ? 0 : [...text].length * FONT_METRICS.advance * fontSize;
    w = vertical ? barSize : Math.max(12, lw + hm * 2);
    h = vertical ? Math.max(12, lineHeight(fontSize) + vp * 2) : barSize;
  }
  if (p.fixedWidth > 0) w = p.fixedWidth;
  if (p.fixedHeight > 0) h = p.fixedHeight;
  const node = el("div", "qs-item qs-widgetbutton", { width: px(w), height: px(h) }, el("div", "qs-item qs-press-target", { width: "100%", height: "100%" }, content));
  const visible = text !== "" || p.hasVisualContent || p.keepSpace;
  if (!visible) return null;
  node.style.opacity = !(text !== "" || p.hasVisualContent) || p.concealed ? 0 : p.dimmed ? 0.45 : 1;
  if (p.interactive !== false) {
    barTooltip(node, p.tooltipText, p.kitTooltip);
    node.addEventListener("mouseup", (e) => emit(p, "pressed", e.button === 2 ? 2 : e.button === 1 ? 4 : 1));
    node.addEventListener("contextmenu", (e) => e.preventDefault());
    if (p.pressable !== false) node.classList.add("qs-pressable");
  }
  return item(node, { ...p, width: undefined, height: undefined });
}

// BarIconButton: glyph (or `icon` node, for iconComponent) in the bar's
// icon slot, optional `labelText` beside it.
export function BarIconButton(props = {}) {
  const p = normalize(props);
  const bar = p.bar || barObject();
  const vertical = !!bar.vertical;
  const fontSize = p.fontSize ?? Style.bar.iconFont;
  const slot = p.slotSize ?? Style.bar.iconSlot;
  const visualIconSize = Style.bar.iconSize;
  const canvasSize = Math.max(visualIconSize, p.opticalSize ?? Style.bar.iconCanvas);
  const fg = qcolor(p.foreground ?? bar.barForeground);
  const color = p.active && p.useActiveColor !== false ? qcolor(p.activeColor ?? bar.urgent) : fg;
  const glyph = p.icon ? null : OpticalGlyph({ text: p.text ?? "", fontSize, paintedSize: visualIconSize, color, width: canvasSize, height: canvasSize });
  const ink = p.icon ? null : tightBoundingRect(p.text ?? "", Math.round(fontSize) * 100);
  const paintedWidth = p.icon ? visualIconSize : (Math.max(1, ink.width / 100) * (Math.min(visualIconSize, canvasSize) / Math.max(1, ink.width / 100, ink.height / 100)));
  const labelInset = (canvasSize - visualIconSize) / 2;
  const iconInset = (canvasSize - paintedWidth) / 2;
  const labelW = p.labelText ? [...p.labelText].length * FONT_METRICS.advance * fontSize : 0;
  const labelExtent = p.labelText ? Math.round(labelW + Style.space(6) + labelInset - iconInset) : 0;
  const iconBox = p.icon ? el("div", "qs-item", { width: px(canvasSize), height: px(canvasSize) }, item(p.icon, { anchors: { centerIn: true } })) : glyph;
  const kids = [];
  if (p.labelText) kids.push(Text({ text: p.labelText, color, font: { pixelSize: fontSize }, anchors: { verticalCenter: true }, style: { marginLeft: px(labelInset) } }));
  const content = el("div", "qs-bar-iconcontent", { display: "flex", alignItems: "center", height: px(canvasSize), width: px(canvasSize + labelExtent) }, [
    el("div", "", { width: px(labelExtent), flexShrink: "0", display: "flex", alignItems: "center" }, kids), iconBox,
  ]);
  if (!(p.text || p.icon || p.labelText) && !p.keepSpace) return null;
  const w = vertical ? bar.barSize : (p.fixedWidth ?? slot + labelExtent);
  const h = vertical ? slot : (p.fixedHeight > 0 ? p.fixedHeight : bar.barSize);
  return wrapContent(p, bar, content, w, h);
}

function wrapContent(p, bar, content, w, h) {
  const node = el("div", "qs-item qs-widgetbutton", { width: px(w), height: px(h) }, el("div", "qs-item qs-press-target", { width: "100%", height: "100%" }, item(content, { anchors: { centerIn: true } })));
  node.style.opacity = p.concealed ? 0 : p.dimmed ? 0.45 : 1;
  if (p.interactive !== false) {
    barTooltip(node, p.tooltipText, p.kitTooltip);
    node.addEventListener("mouseup", (e) => emit(p, "pressed", e.button === 2 ? 2 : e.button === 1 ? 4 : 1));
    node.addEventListener("contextmenu", (e) => e.preventDefault());
    if (p.pressable !== false) node.classList.add("qs-pressable");
  }
  return item(node, { ...p, width: undefined, height: undefined });
}

// BarIndicator: a status glyph in a statusSlot-wide cell; inactive ones are
// concealed (or dimmed to 0.45 when the indicator host reveals them).
export function BarIndicator(props = {}) {
  const p = normalize(props);
  const active = p.activeOverride === null || p.activeOverride === undefined ? !!p.active : p.activeOverride === true;
  const revealed = !active && p.revealWhenInactive !== false && !!p.kitRevealInactive;
  return BarIconButton({
    ...p, active, text: active ? (p.activeText ?? "") : (p.inactiveText ?? p.activeText ?? ""),
    tooltipText: active ? p.activeTooltipText : (p.inactiveTooltipText ?? p.activeTooltipText),
    dimmed: !active, concealed: !active && !revealed, useActiveColor: false,
    fixedWidth: Style.bar.statusSlot,
  });
}

// BarWidget: the plugin's root item in the bar; a plain container here.
export function BarWidget(props = {}, children) {
  const p = normalize(props);
  return item(el("div", "qs-item qs-barwidget", null, flat(children ?? p.children)), p);
}

// SizedImage: fit (or `crop`) inside the item, aligned like the QML.
export function SizedImage(props = {}) {
  const p = normalize(props);
  const img = el("img", "qs-image", { width: "100%", height: "100%", objectFit: p.crop ? "cover" : "contain" });
  const h = p.horizontalAlignment === "left" ? "left" : p.horizontalAlignment === "right" ? "right" : "center";
  const v = p.verticalAlignment === "top" ? "top" : p.verticalAlignment === "bottom" ? "bottom" : "center";
  img.style.objectPosition = `${h} ${v}`;
  img.draggable = false;
  if (p.url || p.source) img.src = p.url || p.source;
  img.alt = p.alt || "";
  return item(el("div", "qs-item qs-sizedimage", { overflow: p.crop ? "hidden" : null }, img), p);
}

// QML type tags (kit/core.js `typed`).
KeyboardPanel = typed("KeyboardPanel", KeyboardPanel);
PopupCard = typed("PopupCard", PopupCard);
FloatingWindow = typed("FloatingWindow", FloatingWindow);
OverlayWindow = typed("OverlayWindow", OverlayWindow);
OpticalGlyph = typed("OpticalGlyph", OpticalGlyph);
Bar = typed("Bar", Bar);
WidgetButton = typed("WidgetButton", WidgetButton);
BarIconButton = typed("BarIconButton", BarIconButton);
BarIndicator = typed("BarIndicator", BarIndicator);
BarWidget = typed("BarWidget", BarWidget);
SizedImage = typed("SizedImage", SizedImage);
AppWindow = typed("AppWindow", AppWindow);
