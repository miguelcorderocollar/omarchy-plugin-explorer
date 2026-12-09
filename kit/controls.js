// qs.Ui controls, ported from /usr/share/omarchy/shell/Ui/*.qml.
//
// Each function is named after its QML component and takes the QML property
// names. Paint precedence, sizes and colors are copied from the QML; the only
// thing the browser adds is live :hover / :focus / :active, which switch
// between per-state paint the component computes up front (see core.js).
//
// Kit-only props (no QML equivalent, used to pose a state in a mockup) are
// prefixed with `kit`: kitHover, kitFocus, kitPress, kitPopupOpen.
import {
  Color, Style, Border, Util, Qt, px, cssColor, el, item, normalize, flat,
  Item, Text, Row, Column, surface, repaint, BorderSurface, tooltipNode,
  lineHeight, textWidth, emit, currentTokens, renderWith, typed,
} from "./core.js";
import { darker, color as qcolor, rgba } from "./qt.js";

const sides = (spec) => ({ t: Border.top(spec), r: Border.right(spec), b: Border.bottom(spec), l: Border.left(spec) });

// Apply kit-only forced states (for posing a mockup or a capture).
function forceStates(node, p) {
  if (p.kitHover) node.classList.add("qs-force-hover");
  if (p.kitFocus) node.classList.add("qs-force-focus");
  if (p.kitPress) node.classList.add("qs-force-press");
  return node;
}

function onClick(node, p, signal = "clicked") {
  node.addEventListener("click", (e) => {
    if (node.classList.contains("qs-disabled")) return;
    if (p.focusable && node.focus) node.focus();
    emit(p, signal, e);
  });
}

function keyActivate(node, p, signal = "clicked") {
  node.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); emit(p, signal, e); }
  });
}

function hoverSignal(node, p) {
  if (!p.onHovered) return;
  node.addEventListener("mouseenter", () => p.onHovered(true));
  node.addEventListener("mouseleave", () => p.onHovered(false));
}

// ---------------------------------------------------------------- Button

export function Button(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.foreground);
  const accent = qcolor(p.accent ?? Color.accent);
  const background = p.background ?? "transparent";
  const text = p.text ?? "";
  const iconText = p.iconText ?? "";
  const fontSize = p.fontSize ?? Style.font.body;
  const iconSize = p.iconSize ?? Style.font.icon;
  const hp = p.horizontalPadding ?? Style.spacing.controlPaddingX;
  const vp = p.verticalPadding ?? Style.spacing.controlPaddingY;

  const focusSpec = Border.controlSpec("focus", fg, accent);
  const hoverSpec = Border.controlSpec("hover-cursor", fg, accent);
  const selectedSpec = Border.controlSpec("selected", fg, accent);
  const normalSpec = Border.controlSpec("normal", fg, accent);
  const reserve = (fn) => Math.max(p.focusable ? fn(focusSpec) : 0, fn(hoverSpec), fn(selectedSpec), p.bordered ? fn(normalSpec) : 0);
  const rT = reserve(Border.top), rR = reserve(Border.right), rB = reserve(Border.bottom), rL = reserve(Border.left);

  const restSpec = p.hasCursor ? hoverSpec
    : p.selected ? (Border.controlHasWidth("selected") ? selectedSpec : (p.bordered ? normalSpec : Border.none()))
    : p.bordered ? normalSpec : Border.none();
  const restFill = p.hasCursor ? Style.hoverFillFor(fg, accent)
    : p.selected || p.active ? Style.selectedFillFor(fg, accent)
    : background;

  const labelColor = p.selected ? Style.selectedStateColor(fg, accent) : fg;
  const family = p.fontFamily ? { family: p.fontFamily } : {};
  const icon = iconText !== "" ? Text({
    text: iconText, color: labelColor, font: { pixelSize: iconSize, ...family },
    rotation: p.iconSpinning ? 0 : p.iconRotation, className: p.iconSpinning ? "qs-spin" : "",
  }) : null;
  const label = text !== "" ? Text({ text, color: labelColor, font: { pixelSize: fontSize, bold: !!p.selected, ...family }, elide: Text.ElideRight }) : null;
  const row = el("div", "qs-button-row", { gap: px(Style.spacing.controlGap) }, [icon, label]);

  const node = surface(p.focusable ? "button" : "div", "qs-button qs-press-scale", {
    rest: { fill: restFill, border: restSpec },
    hover: p.hasCursor ? null : { fill: Style.hoverFillFor(fg, accent), border: hoverSpec },
    focus: p.focusable ? { fill: Style.focusFillFor(fg, accent), border: focusSpec } : null,
    press: { fill: Style.pressedFillFor(fg, accent) },
    radius: p.radius ?? Style.cornerRadius,
  }, row);
  // QML: implicitHeight = row + paddings + reserved borders, and the row is
  // vertically centred in whatever height the button ends up with.
  const rowHeight = Math.max(icon ? lineHeight(iconSize) : 0, label ? lineHeight(fontSize) : 0);
  node.style.padding = `0 ${hp + rR}px 0 ${hp + rL}px`;
  node.style.height = px(rowHeight + vp * 2 + rT + rB);
  node.style.boxSizing = "border-box";
  if (p.leftAlign) node.classList.add("qs-left-align");
  if (p.focusable) node.tabIndex = 0;
  node.style.setProperty("--qs-fill-dur", "120ms");
  node.style.color = cssColor(fg);
  if (p.tooltipText) {
    const tSpec = Border.localOrSurfaceSpec("tooltip", "border", p.tooltipBorder ?? Color.tooltip.border, Color.tooltip.border, Math.max(1, Style.normalBorderWidth));
    node.appendChild(tooltipNode({
      text: p.tooltipText, background: p.tooltipBackground ?? Color.tooltip.background,
      foreground: p.tooltipForeground ?? Color.tooltip.text, borderSpec: tSpec, radius: 0,
      fontSize: Style.font.bodySmall, forced: p.kitTooltip,
    }));
  }
  onClick(node, p);
  node.addEventListener("contextmenu", (e) => { if (p.onRightClicked) { e.preventDefault(); p.onRightClicked(); } });
  hoverSignal(node, p);
  forceStates(node, p);
  return item(node, p);
}

// ---------------------------------------------------------------- ButtonGroup

export function ButtonGroup(props = {}) {
  const p = normalize(props);
  const opts = p.options || [];
  const val = (o) => (o && typeof o === "object" ? String(o.value) : String(o));
  const lab = (o) => (o && typeof o === "object" && o.label !== undefined ? String(o.label) : String(o));
  const ico = (o) => (o && typeof o === "object" && o.icon ? String(o.icon) : "");
  const tip = (o) => (o && typeof o === "object" && o.tooltip ? String(o.tooltip) : "");
  const buttons = opts.map((o, i) => Button({
    text: lab(o), iconText: ico(o), tooltipText: tip(o),
    selected: val(o) === String(p.value ?? ""),
    hasCursor: p.cursorIndex === i,
    bordered: true,
    foreground: p.foreground, background: p.background ?? Color.background, accent: p.accent,
    fontFamily: p.fontFamily, fontSize: p.fontSize,
    onClicked: () => emit(p, "changed", val(o)),
    onHovered: (h) => emit(p, "hovered", i, h),
  }));
  return Row({ ...p, spacing: Style.spacing.md, children: buttons });
}

// ---------------------------------------------------------------- PanelToolTip

// Returns a tooltip node; append it to the item it describes (any kit item
// is positioned). It shows on the parent's hover after 400ms, like the
// QQC ToolTip with `visible: mouse.containsMouse`. `visible: true` pins it.
export function PanelToolTip(props = {}) {
  const p = normalize(props);
  const spec = Border.localOrSurfaceSpec("tooltip", "border", p.panelBorder ?? Color.tooltip.border, Color.tooltip.border, Style.normalBorderWidth);
  return tooltipNode({
    text: p.text ?? "", background: p.panelBackground ?? Color.tooltip.background,
    foreground: p.panelForeground ?? Color.tooltip.text, borderSpec: spec,
    radius: Style.cornerRadius, fontSize: p.fontSize ?? Style.font.bodySmall,
    forced: p.visible === true || p.kitTooltip, below: p.kitBelow,
  });
}

// ---------------------------------------------------------------- PanelActionButton

export function PanelActionButton(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.foreground);
  const hoverColor = qcolor(p.hoverColor ?? fg);
  const fontSize = p.fontSize ?? Style.font.icon;
  const size = p.size ?? (Math.round(Math.max(Style.space(22), fontSize + Style.spacing.sm * 2)) | 1);
  const enabled = p.enabled !== false;
  const accent = Color.accent;

  const restSpec = p.bordered ? Border.controlSpec("normal", fg, accent) : Border.none();
  const hotSpec = p.outlined ? Border.controlSpec("hover-cursor", accent, accent)
    : p.bordered ? Border.controlSpec("hover-cursor", hoverColor, hoverColor) : restSpec;
  const hotFill = p.outlined ? "transparent" : Style.hoverFillFor(hoverColor, hoverColor);
  const hotFg = p.outlined ? accent : hoverColor;
  const hot = { fill: hotFill, border: hotSpec, fg: hotFg };
  const rest = enabled && p.hasCursor ? hot : { fill: "transparent", border: restSpec, fg: enabled ? fg : darker(fg, 2.0) };

  const glyph = p.iconSource
    ? item(el("img", "qs-image", { width: px(Math.round(fontSize * 1.15)), height: px(Math.round(fontSize * 1.15)), objectFit: "contain", opacity: enabled ? 1 : 0.5 }), { anchors: { centerIn: true } })
    : Text({ text: p.iconText ?? "", color: "var(--fg)", font: { pixelSize: fontSize, ...(p.fontFamily ? { family: p.fontFamily } : {}) }, anchors: { centerIn: true } });
  if (p.iconSource) glyph.src = p.iconSource;

  const node = surface(p.focusable ? "button" : "div", "qs-item qs-actionbutton", {
    rest,
    hover: enabled ? hot : null,
    focus: p.focusable ? { fill: Style.focusFillFor(hoverColor, hoverColor), border: Border.controlSpec("focus", hoverColor, hoverColor), fg: hotFg } : null,
    radius: Style.cornerRadius,
  }, glyph);
  node.style.setProperty("--qs-fill-dur", "60ms");
  node.style.width = node.style.height = px(size);
  node.style.flexShrink = "0";
  if (p.focusable) node.tabIndex = 0;
  if (p.tooltipText) node.appendChild(PanelToolTip({ text: p.tooltipText, kitTooltip: p.kitTooltip }));
  onClick(node, p);
  hoverSignal(node, p);
  forceStates(node, p);
  return item(node, { ...p, width: p.width ?? size, height: p.height ?? size });
}

// ---------------------------------------------------------------- HeroButton

export function HeroButton(props = {}) {
  const p = normalize(props);
  const grey = darker(Color.foreground, 1.55);
  const size = Style.space(34);
  const ring = { color: Color.accent, widths: { top: 1, right: 1, bottom: 1, left: 1 }, gradient: { enabled: false, colors: [] } };
  const w = Math.max(1, Style.hoverBorderWidth);
  ring.widths = { top: w, right: w, bottom: w, left: w };
  const hot = { fill: Util.alpha(grey, 0.12), border: ring, fg: Color.accent };
  const node = surface("div", "qs-item qs-herobutton", {
    rest: p.hasCursor ? hot : { fill: Util.alpha(grey, 0.12), border: null, fg: grey },
    hover: hot, radius: Style.cornerRadius,
  }, Text({ text: p.glyph ?? "", color: "var(--fg)", font: { pixelSize: Style.font.heading }, anchors: { centerIn: true } }));
  node.style.width = node.style.height = px(size);
  if (p.tooltip) node.appendChild(PanelToolTip({ text: p.tooltip }));
  onClick(node, p);
  if (p.onHovered) node.addEventListener("mouseenter", () => p.onHovered());
  forceStates(node, p);
  return item(node, p);
}

// ---------------------------------------------------------------- headers, rules

export function PanelSectionHeader(props = {}) {
  const p = normalize(props);
  const size = p.fontSize ?? Style.font.caption;
  return Text({
    ...p, text: p.text ?? "", color: darker(p.foreground ?? Color.foreground, 1.4),
    font: { pixelSize: size, bold: true, ...(p.fontFamily ? { family: p.fontFamily } : {}) },
    topPadding: Math.ceil(size * 0.15),
  });
}

export function PanelSeparator(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.foreground);
  const node = el("div", "qs-separator", { height: "1px", background: cssColor(rgba(fg.r, fg.g, fg.b, p.strength ?? 0.12)) });
  return item(node, { width: "fill", ...p, height: 1 });
}

// ---------------------------------------------------------------- CursorSurface

export function CursorSurface(props = {}, children) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.foreground);
  const accent = qcolor(p.accent ?? Color.accent);
  const fill = p.fill ?? Style.hoverFillFor(fg, accent);
  const currentFill = p.currentFill ?? Style.selectedFillFor(fg, accent);
  const cursor = { fill, border: Border.controlSpec("hover-cursor", fg, accent) };
  const rest = p.hasCursor ? cursor
    : p.current ? { fill: currentFill, border: Border.controlSpec("selected", fg, accent) }
    : { fill: "transparent", border: p.bordered ? Border.controlSpec("normal", fg, accent) : Border.none() };
  const node = surface("div", "qs-item qs-cursorsurface", {
    rest,
    // Panels move their cursor to the hovered row; `kitHoverCursor` lets the
    // browser preview that (QML rows set hasCursor from onHovered).
    hover: p.kitHoverCursor ? cursor : null,
    radius: p.radius ?? Style.cornerRadius,
  }, flat(children ?? p.children));
  node.style.setProperty("--qs-fill-dur", "60ms");
  // Content margins from the surface edge (QML callers anchor content with
  // margins from the CursorSurface's edge, not from its border), so state
  // borders never move the content.
  const pad = p.padding || 0;
  if (pad || p.topPadding || p.leftPadding || p.rightPadding || p.bottomPadding)
    node.style.padding = `${p.topPadding ?? pad}px ${p.rightPadding ?? pad}px ${p.bottomPadding ?? pad}px ${p.leftPadding ?? pad}px`;
  onClick(node, p);
  hoverSignal(node, p);
  return item(node, p);
}

// ---------------------------------------------------------------- PanelSlider

export function PanelSlider(props = {}) {
  const p = normalize(props);
  const bar = p.bar || null;
  const min = p.minimum ?? 0, max = p.maximum ?? 1, step = p.step ?? 0.05;
  const range = Math.max(0.0001, max - min);
  const trackColor = p.trackColor ?? (bar ? Style.selectedFillFor(bar.foreground, Color.accent) : "#333");
  const fillColor = p.fillColor ?? (bar ? bar.foreground : Color.foreground);
  const knobColor = p.knobColor ?? (bar ? bar.foreground : Color.foreground);
  const trackHeight = p.trackHeight ?? Math.max(4, Math.round(Style.spacing.controlHeight * 0.11));
  const knobSize = p.knobSize ?? Math.max(14, Math.round(Style.spacing.controlHeight * 0.38));
  const tickColor = p.tickColor ?? (bar ? bar.background : Color.background);
  let live = p.value ?? 0;

  const track = el("div", "qs-slider-track", {
    left: px(knobSize / 2), right: px(knobSize / 2), height: px(trackHeight),
    borderRadius: px(trackHeight / 2), background: cssColor(trackColor),
  });
  const fillEl = el("div", "qs-slider-fill", { height: "100%", borderRadius: px(trackHeight / 2), background: cssColor(fillColor) });
  track.appendChild(fillEl);
  const ticks = [];
  const tickCount = p.tickCount || 0;
  if (tickCount > 1) for (let i = 0; i < tickCount; i++) {
    const w = Math.max(1, Style.space(2));
    ticks.push(el("div", "qs-slider-tick", {
      width: px(w), height: px(trackHeight + Style.space(4)), borderRadius: "1px", background: cssColor(tickColor),
      left: `calc(${knobSize / 2}px + (100% - ${knobSize}px) * ${i / (tickCount - 1)} - ${w / 2}px)`,
    }));
  }
  const knob = surface("div", "qs-slider-knob", {
    rest: { fill: knobColor, border: Border.flat(bar ? bar.background : "#101315", Math.max(1, Style.space(2))) },
    radius: knobSize / 2,
  });
  Object.assign(knob.style, { width: px(knobSize), height: px(knobSize) });
  const node = el("div", "qs-slider" + (p.kitHover ? " qs-force-hover" : ""), {
    width: px(Style.space(200)), height: px(Math.max(Style.space(22), knobSize + Style.spacing.md)),
  }, [track, ...ticks, knob]);
  const paint = (v, animate) => {
    const prog = Math.max(0, Math.min(1, (v - min) / range));
    node.classList.toggle("qs-dragging", !animate);
    fillEl.style.width = `${prog * 100}%`;
    knob.style.left = `calc((100% - ${knobSize}px) * ${prog})`;
  };
  paint(live, true);
  const valueAt = (clientX) => {
    const r = track.getBoundingClientRect();
    if (r.width <= 0) return min;
    let raw = min + Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * range;
    if (p.integer) raw = Math.round(raw);
    return Math.max(min, Math.min(max, raw));
  };
  node.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    node.setPointerCapture(e.pointerId);
    node.classList.add("qs-slider-active");
    live = valueAt(e.clientX); paint(live, false); emit(p, "moved", live);
    const move = (ev) => { live = valueAt(ev.clientX); paint(live, false); emit(p, "moved", live); };
    const up = () => {
      node.removeEventListener("pointermove", move);
      node.classList.remove("qs-slider-active");
      emit(p, "released", live);
      paint(live, true);
    };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up, { once: true });
    node.addEventListener("pointercancel", up, { once: true });
  });
  node.addEventListener("wheel", (e) => {
    if (!e.deltaY) return;
    e.preventDefault();
    let next = Math.max(min, Math.min(max, live + (e.deltaY < 0 ? step : -step)));
    if (p.integer) next = Math.round(next);
    live = next; paint(live, true); emit(p, "moved", live); emit(p, "released", live);
  }, { passive: false });
  node.addEventListener("contextmenu", (e) => { if (p.onRightClicked) { e.preventDefault(); p.onRightClicked(); } });
  return item(node, p);
}

// ---------------------------------------------------------------- TextField

function inputFieldSurface({ fg, accent, hasCursor, radius }) {
  const st = (state) => ({ fill: Style.controlFill(state === "focus", state !== "normal", fg, accent), border: Border.controlSpec(state === "focus" ? "focus" : state === "hover" ? "hover-cursor" : "normal", fg, accent) });
  return {
    rest: st(hasCursor ? "hover" : "normal"),
    hover: st("hover"),
    focus: st("focus"),
    radius: radius ?? Style.cornerRadius,
  };
}

export function TextField(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.foreground);
  const accent = qcolor(p.accent ?? Color.accent);
  const f = p.font || {};
  const size = f.pixelSize ?? Style.font.body;
  const hp = p.horizontalPadding ?? Style.spacing.controlPaddingX;
  const vp = p.verticalPadding ?? Style.spacing.inputPaddingY;
  const tp = Math.max(hp, p.trailingPadding ?? 0);
  const states = inputFieldSurface({ fg, accent, hasCursor: p.hasCursor });
  // The surface reserves the widest state's border, as the QML pads by the
  // current border spec (all control specs share widths unless a theme
  // overrides them; see docs/qml-mapping.md).
  const b = sides(states.rest.border);
  const masked = p.password && !p.revealed;
  const input = el("input", "qs-input", {
    fontSize: px(size), lineHeight: px(lineHeight(size)), height: px(lineHeight(size)),
    fontWeight: f.bold ? "700" : null,
    "--qs-placeholder": cssColor(darker(fg, 1.6)),
    "--qs-selection": cssColor(Style.selectionFillFor(fg, accent)),
  });
  input.type = masked ? "password" : "text";
  input.value = p.text ?? "";
  input.placeholder = p.placeholderText ?? "";
  input.spellcheck = false;
  if (p.readOnly) input.readOnly = true;
  const spacing = () => { input.style.letterSpacing = masked && input.value.length > 0 ? px(Math.round(size * 0.25)) : "0px"; };
  spacing();
  input.addEventListener("input", () => { spacing(); emit(p, "textChanged", input.value); emit(p, "textEdited", input.value); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") emit(p, "accepted", input.value);
    if (e.key === "Escape") input.blur();
    emit(p, "keyPressed", e);
  });
  const node = surface("div", "qs-textfield qs-focw", states, input);
  node.style.color = cssColor(fg);
  // leftPadding / rightPadding override the computed QQC paddings (border included), as in QML.
  const lp = p.leftPadding ?? hp + b.l, rp = p.rightPadding ?? tp + b.r;
  node.style.padding = `${vp + b.t}px ${rp}px ${vp + b.b}px ${lp}px`;
  const natural = Math.max(textWidth(input.value, size), textWidth(input.placeholder, size)) + lp + rp;
  if (p.width === undefined && !(p.Layout && p.Layout.fillWidth) && !(p.anchors && p.anchors.fill)) node.style.width = px(Math.ceil(natural));
  node.addEventListener("mousedown", (e) => { if (e.target !== input) { e.preventDefault(); input.focus(); } });
  if (p.focus || p.kitFocus) queueMicrotask(() => { if (p.focus) input.focus(); });
  forceStates(node, p);
  node.input = input;
  return item(node, p);
}

// TextInput used as a panel filter: no caret, no selection, text only.
export function FilterInput(props = {}) {
  const p = normalize(props);
  const f = p.font || {};
  const size = f.pixelSize ?? Style.font.body;
  const input = el("input", "qs-input qs-filterinput", {
    fontSize: px(size), lineHeight: px(lineHeight(size)), height: px(lineHeight(size)),
    color: cssColor(p.color ?? Color.foreground), caretColor: "transparent",
  });
  input.value = p.text ?? "";
  input.spellcheck = false;
  input.addEventListener("input", () => emit(p, "textChanged", input.value));
  input.addEventListener("select", () => { input.selectionStart = input.selectionEnd = input.value.length; });
  return item(input, p);
}

// ---------------------------------------------------------------- NumberField

export function NumberField(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.foreground);
  const accent = qcolor(p.accent ?? Color.accent);
  const fontSize = p.fontSize ?? Style.font.body;
  const from = p.from ?? 0, to = p.to ?? 100, stepSize = p.stepSize ?? 1;
  let value = Math.max(from, Math.min(to, p.value ?? 0));
  const states = inputFieldSurface({ fg, accent, hasCursor: p.hasCursor });
  const b = sides(states.rest.border);
  const h = Math.max(Style.spacing.controlHeight, fontSize + Style.spacing.controlPaddingY * 2);
  const input = el("input", "qs-input", {
    fontSize: px(fontSize), lineHeight: px(lineHeight(fontSize)), height: px(lineHeight(fontSize)),
    textAlign: "center", "--qs-selection": cssColor(Style.selectionFillFor(fg, accent)),
  });
  input.value = String(value);
  input.inputMode = "numeric";
  const set = (v) => {
    v = Math.max(from, Math.min(to, Math.round(v)));
    if (v === value) { input.value = String(value); return; }
    value = v; input.value = String(v); emit(p, "modified", v);
  };
  input.addEventListener("change", () => set(Number(input.value) || from));
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") { e.preventDefault(); set(value + stepSize); }
    if (e.key === "ArrowDown") { e.preventDefault(); set(value - stepSize); }
  });
  // QQC SpinBox (default style) indicators, as the shell renders them: two
  // 16x13 boxes at the right edge holding small dark arrows.
  const arrow = (dir) => {
    const a = el("div", "qs-spin-indicator qs-spin-" + dir);
    a.addEventListener("mousedown", (e) => { e.preventDefault(); set(value + (dir === "up" ? stepSize : -stepSize)); });
    return a;
  };
  const field = surface("div", "qs-spinbox qs-focw", states, [input, arrow("up"), arrow("down")]);
  field.style.color = cssColor(fg);
  Object.assign(field.style, {
    width: px(p.fieldWidth ?? Style.spacing.numberFieldWidth), height: px(h),
    padding: `${b.t}px ${Style.spacing.controlPaddingX + b.r}px ${b.b}px ${Style.spacing.controlPaddingX + b.l}px`,
  });
  input.addEventListener("wheel", (e) => { if (document.activeElement === input) { e.preventDefault(); set(value + (e.deltaY < 0 ? stepSize : -stepSize)); } }, { passive: false });
  hoverSignal(field, p);
  forceStates(field, p);
  const kids = [];
  if (p.label) kids.push(Text({ text: p.label, color: darker(fg, 1.4), font: { pixelSize: Style.font.bodySmall } }));
  kids.push(field);
  return Column({ ...p, spacing: Style.spacing.md, children: kids });
}

// ---------------------------------------------------------------- ToggleSwitch

export function ToggleSwitch(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.foreground);
  const accent = qcolor(p.accent ?? Color.accent);
  const interactive = p.interactive !== false;
  const cursorRing = p.cursorRing ?? interactive;
  const pad = cursorRing ? (p.cursorPad ?? Style.space(6)) : 0;
  const rounded = p.rounded ?? Style.cornerRadius > 0;
  const trackHeight = p.trackHeight ?? Math.max(22, Math.round(Style.spacing.controlHeight * 0.55));
  const trackWidth = p.trackWidth ?? Math.round(trackHeight * 1.9);
  const trackSpec = Border.controlSpec(p.checked ? "selected" : "normal", fg, accent);
  const knobInset = p.knobInset ?? Math.max(Math.ceil(Math.max(Border.top(trackSpec), 1)) + 1, Math.round((trackHeight - Math.round(trackHeight * 0.72)) / 2));
  const knobSize = p.knobSize ?? Math.max(4, trackHeight - knobInset * 2);

  const knob = el("div", "qs-switch-knob", {
    width: px(knobSize), height: px(knobSize), top: px(knobInset),
    left: px(p.checked ? trackWidth - knobSize - knobInset : knobInset),
    borderRadius: rounded ? px(knobSize / 2) : null,
    background: cssColor(p.checked ? Style.selectedStateColor(fg, accent) : darker(fg, 1.25)),
  });
  const track = surface("div", "qs-switch-track", {
    rest: { fill: p.checked ? Style.selectedFillFor(fg, accent) : Style.normalFillFor(fg, accent), border: trackSpec },
    radius: rounded ? trackHeight / 2 : 0,
  }, knob);
  Object.assign(track.style, { width: px(trackWidth), height: px(trackHeight) });
  const kids = [];
  if (cursorRing) {
    const ring = surface("div", "qs-switch-ring" + (p.hasCursor ? " qs-shown" : ""), {
      rest: { fill: "transparent", border: Border.controlSpec("hover-cursor", fg, accent) }, radius: Style.cornerRadius,
    });
    kids.push(item(ring, { anchors: { fill: true } }));
  }
  kids.push(item(track, { anchors: { centerIn: true } }));
  const node = el("div", "qs-item qs-toggleswitch" + (interactive ? " qs-interactive" : ""), {
    width: px(trackWidth + pad * 2), height: px(trackHeight + pad * 2),
  }, kids);
  if (interactive) {
    node.addEventListener("click", () => { if (!p.busy) emit(p, "toggled"); });
    hoverSignal(node, p);
  }
  forceStates(node, p);
  return item(node, p);
}

// ---------------------------------------------------------------- Toggle

export function Toggle(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.foreground);
  const accent = qcolor(p.accent ?? Color.accent);
  const states = {
    rest: { fill: Style.controlFill(false, !!p.hasCursor, fg, accent), border: Border.controlSpec(p.hasCursor ? "hover-cursor" : "normal", fg, accent) },
    hover: { fill: Style.controlFill(false, true, fg, accent), border: Border.controlSpec("hover-cursor", fg, accent) },
    focus: { fill: Style.controlFill(true, true, fg, accent), border: Border.controlSpec("focus", fg, accent) },
    radius: Style.cornerRadius,
  };
  const b = sides(states.rest.border);
  const family = p.fontFamily ? { family: p.fontFamily } : {};
  const labels = Column({ spacing: Style.spacing.xs, Layout: { fillWidth: true }, anchors: { verticalCenter: true }, children: [
    Text({ text: p.label ?? "", color: fg, font: { pixelSize: p.titleSize ?? Style.font.subtitle, bold: true, ...family }, elide: Text.ElideRight, width: "fill" }),
    p.description ? Text({ text: p.description, color: darker(fg, 1.5), font: { pixelSize: p.descriptionSize ?? Style.font.caption, ...family }, wrapMode: Text.WordWrap, width: "fill" }) : null,
  ] });
  labels.classList.add("qs-toggle-labels");
  const sw = ToggleSwitch({ checked: p.checked, rounded: p.rounded, foreground: fg, accent, interactive: false, anchors: { verticalCenter: true } });
  const row = el("div", "qs-toggle-row", { gap: px(Style.spacing.rowPaddingX), marginLeft: px(b.l + Style.spacing.rowPaddingX), marginRight: px(b.r + Style.spacing.rowPaddingX) }, [labels, sw]);
  const node = surface("div", "qs-toggle", states, row);
  node.tabIndex = 0;
  node.style.setProperty("--qs-fill-dur", "100ms");
  node.style.minHeight = px(54);
  node.style.setProperty("--qs-toggle-pad", px(Style.spacing.huge / 2));
  if (p.width === undefined) node.style.width = px(Style.space(240));
  onClick(node, p);
  keyActivate(node, p);
  hoverSignal(node, p);
  forceStates(node, p);
  return item(node, p);
}

// ---------------------------------------------------------------- popups (shared)

let openPopup = null;
document.addEventListener("mousedown", (e) => {
  if (openPopup && !openPopup.host.contains(e.target)) openPopup.close();
}, true);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && openPopup) { openPopup.close(); e.stopPropagation(); }
}, true);

function popupSpec(p) {
  return Border.localOrSurfaceSpec("popups", "border", p.popupBorder ?? Color.popups.border, Color.popups.border, Style.normalBorderWidth);
}

// Popup.background + padding = border + hairline.
function popupFrame(p, height, children, y) {
  const spec = popupSpec(p);
  const s = sides(spec);
  const hl = Style.spacing.hairline;
  const node = surface("div", "qs-popup", { rest: { fill: p.background ?? Color.popups.background, border: spec }, radius: Style.cornerRadius }, children);
  Object.assign(node.style, {
    top: px(y), left: "0", width: "100%", height: px(height),
    padding: `${s.t + hl}px ${s.r + hl}px ${s.b + hl}px ${s.l + hl}px`,
  });
  return node;
}

function triggerSurface(p, fg, accent, kids) {
  const states = {
    rest: { fill: Style.controlFill(false, !!p.hasCursor, fg, accent), border: Border.controlSpec(p.hasCursor ? "hover-cursor" : "normal", fg, accent) },
    hover: { fill: Style.controlFill(false, true, fg, accent), border: Border.controlSpec("hover-cursor", fg, accent) },
    focus: { fill: Style.controlFill(true, true, fg, accent), border: Border.controlSpec("focus", fg, accent) },
    radius: Style.cornerRadius,
  };
  const b = sides(states.rest.border);
  const node = surface("div", "qs-item qs-dropdown-trigger", states, [
    Text({ ...kids.label, font: { pixelSize: Style.font.body }, elide: Text.ElideRight, anchors: { verticalCenter: true },
      style: { marginLeft: px(b.l + Style.spacing.controlPaddingX), marginRight: px(b.r + Style.spacing.md + kids.chevronWidth), maxWidth: `calc(100% - ${b.l + Style.spacing.controlPaddingX + b.r + Style.spacing.md + kids.chevronWidth}px)` } }),
    Text({ text: "󰅀", color: darker(fg, 1.2), font: { pixelSize: Style.font.body }, anchors: { verticalCenter: true, right: true, rightMargin: b.r + Style.spacing.controlGap } }),
  ]);
  node.tabIndex = 0;
  node.style.height = px(p.rowHeight ?? Style.spacing.controlHeight);
  return node;
}

// Rows highlight follows pointer movement and j/k, like the QML currentIndex.
function optionRows(list, rows, initial, onPick) {
  let current = -1;
  const setCurrent = (i) => {
    if (current >= 0 && rows[current]) rows[current].classList.remove("qs-force-hover");
    current = i;
    if (current >= 0 && rows[current]) { rows[current].classList.add("qs-force-hover"); rows[current].scrollIntoView({ block: "nearest" }); }
  };
  rows.forEach((r, i) => {
    r.addEventListener("mousemove", () => { if (current !== i) setCurrent(i); });
    r.addEventListener("click", () => { setCurrent(i); onPick(i); });
  });
  setCurrent(initial);
  return {
    get current() { return current; },
    setCurrent,
    key(e) {
      if (e.key === "ArrowDown" || e.key === "j") { setCurrent(Math.min(rows.length - 1, current + 1)); return true; }
      if (e.key === "ArrowUp" || e.key === "k") { setCurrent(Math.max(0, current - 1)); return true; }
      if (e.key === "Enter") { if (current >= 0) onPick(current); return true; }
      return false;
    },
  };
}

function optionRow(fg, accent, children, height, extraClass = "") {
  const node = surface("div", "qs-item qs-option-row " + extraClass, {
    rest: { fill: "transparent", border: null, fg },
    hover: { fill: Style.hoverFillFor(fg, accent), border: null, fg: Style.hoverStateColor(fg, accent) },
  }, children);
  node.style.minHeight = px(height);
  node.style.setProperty("--qs-fill-dur", "0ms");
  node.classList.remove("qs-hov"); // highlight is driven by currentIndex, not :hover
  return node;
}

function controlShell(p, implicitWidth, triggerNode, popupNode) {
  const fg = qcolor(p.foreground ?? Color.popups.text);
  const kids = [];
  const showLabel = p.showLabel !== false && p.label;
  if (showLabel) kids.push(Text({ text: p.label, color: darker(fg, 1.4), font: { pixelSize: Style.font.caption, bold: true } }));
  const anchor = el("div", "qs-dropdown-anchor", null, [triggerNode, popupNode]);
  kids.push(anchor);
  const col = Column({ spacing: Style.spacing.labelGap, width: "fill", children: kids });
  const node = el("div", "qs-item qs-dropdown", null, col);
  const rowHeight = p.rowHeight ?? Style.spacing.controlHeight;
  node.style.height = px(showLabel ? rowHeight + Style.spacing.huge : rowHeight);
  if (p.width === undefined && !(p.Layout && p.Layout.fillWidth)) node.style.width = px(implicitWidth);
  return item(node, p);
}

function wirePopup(host, triggerNode, popupNode, { onOpen, onKey, startOpen }) {
  const api = {
    host,
    open() {
      if (openPopup && openPopup !== api) openPopup.close();
      popupNode.classList.add("qs-open"); openPopup = api; onOpen && onOpen();
    },
    close() { popupNode.classList.remove("qs-open"); if (openPopup === api) openPopup = null; },
    toggle() { popupNode.classList.contains("qs-open") ? api.close() : api.open(); },
  };
  triggerNode.addEventListener("click", () => { triggerNode.focus(); api.toggle(); });
  triggerNode.addEventListener("keydown", (e) => {
    if (["Enter", " ", "ArrowDown", "j"].includes(e.key) && !popupNode.classList.contains("qs-open")) { e.preventDefault(); api.open(); }
  });
  host.addEventListener("keydown", (e) => {
    if (popupNode.classList.contains("qs-open") && onKey && onKey(e)) e.preventDefault();
  });
  if (startOpen) {
    // A posed-open popup (mockups, captures) stays open regardless of clicks.
    popupNode.classList.add("qs-open");
    if (onOpen) queueMicrotask(onOpen);
  }
  return api;
}

const optValue = (o) => (o && typeof o === "object" ? String(o.value) : String(o));
const optLabel = (o) => (o && typeof o === "object" ? String(o.label ?? o.value) : String(o));
const optDesc = (o) => (o && typeof o === "object" && o.description ? String(o.description) : "");

// ---------------------------------------------------------------- Dropdown

export function Dropdown(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.popups.text);
  const accent = qcolor(p.accent ?? Color.accent);
  const options = p.options || [];
  let value = String(p.value ?? "");
  const rowH = p.popupRowHeight ?? Style.spacing.popupRowHeight;
  const gap = Style.spacing.labelGap;
  const labelFor = (v) => { const o = options.find((x) => optValue(x) === v); return o !== undefined ? optLabel(o) : v; };
  const chevronWidth = textWidth("󰅀", Style.font.body);
  const trigger = triggerSurface(p, fg, accent, { label: { text: labelFor(value), color: fg }, chevronWidth });
  const labelNode = trigger.firstChild;

  const rows = options.map((o) => optionRow(fg, accent, [
    Text({ text: optLabel(o), color: "var(--fg)", font: { pixelSize: Style.font.body }, elide: Text.ElideRight,
      anchors: { verticalCenter: true, leftMargin: Style.spacing.controlPaddingX, rightMargin: Style.spacing.controlPaddingX } }),
  ], rowH));
  rows.forEach((r) => (r.style.height = px(rowH)));
  const list = el("div", "qs-popup-list", { gap: px(gap), height: "100%" }, rows);
  const spec = popupSpec(p);
  const s = sides(spec);
  const hl = Style.spacing.hairline;
  const contentH = Math.min(options.length * rowH + Math.max(0, options.length - 1) * gap, rowH * 8 + 7 * gap);
  const popup = popupFrame(p, contentH + s.t + s.b + hl * 2, list, (p.rowHeight ?? Style.spacing.controlHeight) + Style.spacing.xxs);

  let nav = null;
  const host = controlShell(p, Style.spacing.dropdownWidth, trigger, popup);
  const api = wirePopup(host, trigger, popup, {
    startOpen: p.kitPopupOpen,
    onOpen: () => { nav.setCurrent(Math.max(0, options.findIndex((o) => optValue(o) === value))); },
    onKey: (e) => nav.key(e),
  });
  nav = optionRows(list, rows, p.kitPopupOpen ? Math.max(0, options.findIndex((o) => optValue(o) === value)) : -1, (i) => {
    value = optValue(options[i]);
    labelNode.textContent = labelFor(value);
    emit(p, "changed", value);
    if (!p.kitPopupOpen) api.close();
  });
  hoverSignal(trigger, p);
  forceStates(trigger, p);
  return host;
}

// ---------------------------------------------------------------- SearchableDropdown

function searchHeader(p, fg, accent, extra) {
  const h = (p.popupRowHeight ?? Style.spacing.popupRowHeight) + Style.spacing.controlPaddingX;
  const field = TextField({ placeholderText: p.placeholderText ?? "Search...", foreground: fg, accent, font: { pixelSize: Style.font.body }, Layout: { fillWidth: true }, height: h - Style.spacing.md * 2, text: p.kitSearchText ?? "" });
  // TextField's padding fits the 16px line in the anchored height.
  const row = Row({ spacing: Style.spacing.rowGap, children: [field, extra || null], style: { margin: px(Style.spacing.md), height: px(h - Style.spacing.md * 2) } });
  row.style.display = "flex";
  field.style.flex = "1 1 0";
  field.style.width = "auto";
  field.style.alignItems = "center";
  const header = el("div", "qs-search-header", { height: px(h), flexShrink: "0" }, row);
  const sep = el("div", "", { height: "1px", flexShrink: "0", background: cssColor(Util.alpha(fg, 0.10)) });
  return { header, sep, field, height: h };
}

function filteredList(p, fg, accent, options, filter, rowFor, emptyText, listHeight) {
  const q = filter.toLowerCase();
  const shown = q ? options.filter((o) => optLabel(o).toLowerCase().includes(q) || optDesc(o).toLowerCase().includes(q) || (p.kitMatchValue && optValue(o).toLowerCase().includes(q))) : options;
  const rows = shown.map(rowFor);
  const list = el("div", "qs-popup-list", { gap: px(Style.spacing.labelGap), height: "100%" }, rows);
  const empty = shown.length === 0 ? Text({ text: emptyText, color: darker(fg, 1.6), font: { pixelSize: Style.font.body }, anchors: { centerIn: true } }) : null;
  const area = el("div", "qs-item qs-popup-area", { height: px(listHeight), flexShrink: "0" }, [empty, item(list, { anchors: { fill: true } })]);
  return { shown, rows, area, list };
}

function rowContentHeight(o) {
  const d = optDesc(o);
  const content = lineHeight(Style.font.body) + (d ? Style.spacing.xxs + lineHeight(Style.font.caption) : 0);
  return Math.max(Style.spacing.popupRowHeight, content + Style.spacing.rowPaddingX);
}

export function SearchableDropdown(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.popups.text);
  const accent = qcolor(p.accent ?? Color.accent);
  const options = p.options || [];
  let value = String(p.value ?? "");
  const rowH = p.popupRowHeight ?? Style.spacing.popupRowHeight;
  const gap = Style.spacing.labelGap;
  const placeholder = p.placeholderText ?? "Search...";
  const labelFor = (v) => { const o = options.find((x) => optValue(x) === v); return o !== undefined ? optLabel(o) : v; };
  const triggerText = () => labelFor(value) || p.triggerLabel || placeholder;
  const triggerColor = () => (labelFor(value) || p.triggerLabel ? fg : darker(fg, 1.5));
  const chevronWidth = textWidth("󰅀", Style.font.body);
  const trigger = triggerSurface(p, fg, accent, { label: { text: triggerText(), color: triggerColor() }, chevronWidth });
  const labelNode = trigger.firstChild;

  const spec = popupSpec(p);
  const s = sides(spec);
  const hl = Style.spacing.hairline;
  const minH = p.popupMinHeight ?? Style.spacing.searchablePopupMinHeight;
  const contentHeightOf = (opts) => opts.reduce((a, o) => a + rowContentHeight(o), 0) + Math.max(0, opts.length - 1) * gap;
  const popupHeightFor = (opts) => Math.max(minH, Math.min(contentHeightOf(opts) + Style.space(50), rowH * 6 + 5 * gap + Style.space(50)));

  const popup = popupFrame(p, popupHeightFor(options), [], (p.rowHeight ?? Style.spacing.controlHeight) + Style.spacing.xxs);
  popup.classList.add("qs-popup-column");
  const { header, sep, field } = searchHeader({ ...p, placeholderText: placeholder }, fg, accent);
  let nav = null;
  let api = null;
  const rebuild = (q) => {
    const total = popupHeightFor(options);
    popup.style.height = px(total);
    const areaH = total - header.offsetHeight - Style.spacing.xxs - 1 || total - ((p.popupRowHeight ?? Style.spacing.popupRowHeight) + Style.spacing.controlPaddingX) - Style.spacing.xxs - 1;
    const res = filteredList(p, fg, accent, options, q, (o) => optionRow(fg, accent, [
      Column({ spacing: Style.spacing.xxs, anchors: { verticalCenter: true, leftMargin: Style.spacing.controlPaddingX, rightMargin: Style.spacing.controlPaddingX }, width: `calc(100% - ${2 * Style.spacing.controlPaddingX}px)`, children: [
        Text({ text: optLabel(o), color: "var(--fg)", font: { pixelSize: Style.font.body }, elide: Text.ElideRight, width: "fill" }),
        optDesc(o) ? Text({ text: optDesc(o), color: darker(fg, 1.5), font: { pixelSize: Style.font.caption }, elide: Text.ElideRight, width: "fill" }) : null,
      ] }),
    ], rowContentHeight(o)), p.emptyText ?? "No matches", areaH);
    const old = popup.querySelector(".qs-popup-area");
    if (old) old.replaceWith(res.area); else popup.appendChild(res.area);
    nav = optionRows(res.list, res.rows, q && res.rows.length ? 0 : -1, (i) => {
      value = optValue(res.shown[i]);
      labelNode.textContent = triggerText();
      labelNode.style.color = cssColor(triggerColor());
      emit(p, "changed", value);
      if (!p.kitPopupOpen) api.close();
    });
  };
  popup.append(header, sep);
  rebuild(p.kitSearchText ?? "");
  field.input.addEventListener("input", () => rebuild(field.input.value));
  const host = controlShell(p, Style.spacing.searchableDropdownWidth, trigger, popup);
  api = wirePopup(host, trigger, popup, {
    startOpen: p.kitPopupOpen,
    onOpen: () => { if (!p.kitPopupOpen) { field.input.value = ""; rebuild(""); } setTimeout(() => field.input.focus(), 0); },
    onKey: (e) => (e.key === "j" || e.key === "k" ? false : nav.key(e)),
  });
  hoverSignal(trigger, p);
  forceStates(trigger, p);
  return host;
}

// ---------------------------------------------------------------- MultiSelect

export function MultiSelect(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.popups.text);
  const accent = qcolor(p.accent ?? Color.accent);
  const seen = new Set();
  const options = (p.options || []).map((o) => (o && typeof o === "object"
    ? { value: String(o.value), label: String(o.label ?? o.value), description: o.description ? String(o.description) : "" }
    : { value: String(o), label: String(o), description: "" })).filter((o) => o.value && !seen.has(o.value) && seen.add(o.value));
  let values = (p.values || []).map(String);
  const rowH = p.popupRowHeight ?? Style.spacing.popupRowHeight;
  const gap = Style.spacing.labelGap;
  const selectionLabel = () => {
    if (!values.length) return "";
    const labels = values.map((v) => (options.find((o) => o.value === v) || { label: v }).label);
    return labels.length <= 3 ? labels.join(", ") : `${labels.length} selected`;
  };
  const chevronWidth = textWidth("󰅀", Style.font.body);
  const trigger = triggerSurface(p, fg, accent, { label: { text: selectionLabel() || p.triggerLabel || (p.noSelectionText ?? "None selected"), color: selectionLabel() ? fg : darker(fg, 1.5) }, chevronWidth });
  const labelNode = trigger.firstChild;
  const refreshTrigger = () => {
    labelNode.textContent = selectionLabel() || p.triggerLabel || (p.noSelectionText ?? "None selected");
    labelNode.style.color = cssColor(selectionLabel() ? fg : darker(fg, 1.5));
  };

  const contentHeightOf = (opts) => opts.reduce((a, o) => a + rowContentHeight(o), 0) + Math.max(0, opts.length - 1) * gap;
  const maxRows = rowH * 6 + 5 * gap + Style.space(50);
  const heightFor = (opts) => Math.min(p.kitAvailableBelow ?? Infinity, contentHeightOf(opts) + Style.space(50), maxRows);

  const box = (selected) => {
    const sz = Style.space(16);
    const b = surface("div", "qs-item qs-checkbox", {
      rest: { fill: selected ? Style.selectedFillFor(fg, accent) : "transparent", border: Border.controlSpec(selected ? "selected" : "normal", fg, accent) },
      radius: Math.max(2, Style.cornerRadius / 2),
    }, selected ? Text({ text: "✓", color: Style.selectedStateColor(fg, accent), font: { pixelSize: Math.round(sz * 0.85), bold: true }, anchors: { centerIn: true } }) : null);
    Object.assign(b.style, { width: px(sz), height: px(sz), flexShrink: "0" });
    return b;
  };
  let refreshBtn = null;
  if (p.optionsCommand && p.optionsCommand.length) {
    const hh = rowH + Style.spacing.controlPaddingX - Style.spacing.md * 2;
    refreshBtn = surface("div", "qs-item", {
      rest: { fill: Style.normalFillFor(fg, accent), border: Border.controlSpec("normal", fg, accent) },
      hover: { fill: Style.hoverFillFor(fg, accent), border: Border.controlSpec("hover-cursor", fg, accent) },
      radius: Style.cornerRadius,
    }, Text({ text: "󰑐", color: fg, font: { pixelSize: Style.font.body }, anchors: { centerIn: true } }));
    Object.assign(refreshBtn.style, { width: px(hh), height: px(hh), flexShrink: "0" });
  }
  const popup = popupFrame(p, heightFor(options), [], (p.rowHeight ?? Style.spacing.controlHeight) + Style.spacing.xxs);
  popup.classList.add("qs-popup-column");
  const { header, sep, field, height: headerH } = searchHeader(p, fg, accent, refreshBtn);
  let nav = null;
  const rebuild = (q) => {
    const total = heightFor(options);
    popup.style.height = px(total);
    const res = filteredList({ ...p, kitMatchValue: true }, fg, accent, options, q, (o) => optionRow(fg, accent, [
      Row({ spacing: Style.spacing.rowGap, anchors: { verticalCenter: true, leftMargin: Style.spacing.controlPaddingX, rightMargin: Style.spacing.controlPaddingX }, children: [
        box(values.includes(o.value)),
        Column({ spacing: Style.spacing.xxs, anchors: { verticalCenter: true }, children: [
          Text({ text: o.label, color: "var(--fg)", font: { pixelSize: Style.font.body }, elide: Text.ElideRight }),
          o.description ? Text({ text: o.description, color: darker(fg, 1.5), font: { pixelSize: Style.font.caption }, elide: Text.ElideRight }) : null,
        ] }),
      ] }),
    ], rowContentHeight(o)), p.emptyText ?? "No options", total - headerH - Style.spacing.xxs - 1);
    const old = popup.querySelector(".qs-popup-area");
    if (old) old.replaceWith(res.area); else popup.appendChild(res.area);
    const keep = nav ? nav.current : (q && res.rows.length ? 0 : -1);
    nav = optionRows(res.list, res.rows, Math.min(keep, res.rows.length - 1), (i) => {
      const v = res.shown[i].value;
      values = values.includes(v) ? values.filter((x) => x !== v) : [...values, v];
      emit(p, "changed", values.slice());
      refreshTrigger();
      rebuild(field.input.value);
    });
  };
  popup.append(header, sep);
  rebuild(p.kitSearchText ?? "");
  field.input.addEventListener("input", () => { nav = null; rebuild(field.input.value); });
  const host = controlShell(p, Style.spacing.searchableDropdownWidth, trigger, popup);
  wirePopup(host, trigger, popup, {
    startOpen: p.kitPopupOpen,
    onOpen: () => { if (!p.kitPopupOpen) { field.input.value = ""; nav = null; rebuild(""); } setTimeout(() => field.input.focus(), 0); },
    onKey: (e) => (e.key === "j" || e.key === "k" ? false : nav.key(e)),
  });
  hoverSignal(trigger, p);
  forceStates(trigger, p);
  return host;
}

// ---------------------------------------------------------------- PanelHero

// QML takes Components (iconComponent, trailingControl); here they are nodes:
// `icon` and `trailingControl`.
export function PanelHero(props = {}) {
  const p = normalize(props);
  const fg = qcolor(p.foreground ?? Color.foreground);
  const dim = darker(fg, 1.4);
  const icon = p.icon || null;
  const iconWidth = p.iconWidth ?? (icon ? Style.heroIconSlot : 0);
  const detail = p.detail ? (() => {
    const pill = surface("div", "qs-item qs-hero-pill", { rest: { fill: "transparent", border: Border.controlSpec("normal", fg, Color.accent) }, radius: Style.cornerRadius },
      Text({ text: p.detail, color: dim, font: { pixelSize: Style.font.body, bold: true }, anchors: { centerIn: true } }));
    pill.style.padding = `${Style.space(4) / 2}px ${Style.space(10) / 2}px`;
    pill.style.marginLeft = "auto";
    pill.style.flexShrink = "0";
    pill.dataset.vcenter = "1";
    return pill;
  })() : null;
  const titleRow = p.title || detail ? Row({ width: "fill", children: [
    p.title ? Text({ text: p.title, color: fg, font: { pixelSize: Style.font.title, bold: true }, elide: Text.ElideRight, style: { marginRight: detail ? px(Style.space(8)) : null } }) : null,
    detail,
  ] }) : null;
  if (titleRow) titleRow.style.alignItems = "center";
  const meta = p.meta ? Text({ text: p.meta.toUpperCase(), color: dim, font: { pixelSize: Style.font.caption, bold: true, letterSpacing: 1.2 }, elide: Text.ElideRight, width: "fill", opacity: p.metaOpacity }) : null;
  const labels = Column({ spacing: Style.space(2), children: [titleRow, meta], style: { flex: "1 1 0", minWidth: "0", marginLeft: px(Style.heroTitleInset(iconWidth)) } });
  labels.dataset.vcenter = "1";
  const iconBox = icon ? el("div", "qs-hero-icon", { opacity: p.iconOpacity ?? 1, flexShrink: "0", alignSelf: "center" }, icon) : null;
  const trailing = p.trailingControl ? el("div", "qs-hero-trailing", { marginLeft: px(Style.space(12)), flexShrink: "0", alignSelf: "center" }, p.trailingControl) : null;
  const node = el("div", "qs-hero", { display: "flex", alignItems: "center", width: "100%" }, [iconBox, labels, trailing]);
  return item(node, p);
}

// ---------------------------------------------------------------- PopupMenuRow

export function PopupMenuRow(props = {}) {
  const p = normalize(props);
  const kids = [
    Text({ text: p.text ?? "", color: Color.popups.text, font: { pixelSize: Style.font.body }, anchors: { verticalCenter: true, leftMargin: Style.spacing.controlPaddingX } }),
    p.checked || p.submenu ? Text({ text: p.submenu ? (p.submenuBefore ? "‹" : "›") : "✓", color: p.submenu ? Color.popups.text : Color.accent, font: { pixelSize: Style.font.body }, anchors: { verticalCenter: true, right: true, rightMargin: Style.spacing.controlPaddingX } }) : null,
  ];
  const node = surface("div", "qs-item qs-menurow", {
    rest: { fill: p.highlighted ? Style.hoverFill : "transparent", border: null },
    hover: { fill: Style.hoverFill, border: null },
    radius: Style.cornerRadius,
  }, kids);
  node.style.height = px(Style.spacing.popupRowHeight);
  node.style.setProperty("--qs-fill-dur", "0ms");
  onClick(node, p, "triggered");
  forceStates(node, p);
  return item(node, { width: "fill", ...p });
}

// ---------------------------------------------------------------- ConfirmDialog

// Fills its parent (give the parent a size); `opened` false renders nothing.
export function ConfirmDialog(props = {}) {
  const p = normalize(props);
  if (!p.opened) return null;
  const fg = qcolor(p.foreground ?? Color.foreground);
  const selectedText = qcolor(p.selectedText ?? Color.accent);
  const selectedBackground = p.selectedBackground ?? Util.alpha(Color.foreground, 0.08);
  let selectedIndex = p.selectedIndex ?? 1;
  const buttons = [p.cancelText ?? "Cancel", p.confirmText ?? "Confirm"];
  const btnNodes = [];
  const paintBtn = (i) => {
    const sel = selectedIndex === i, destructive = i === 1;
    const b = btnNodes[i];
    repaint(b, {
      rest: {
        fill: sel ? (destructive ? Util.alpha(Color.urgent, 0.22) : selectedBackground) : "transparent",
        border: Border.flat(destructive ? (sel ? Color.urgent : Util.alpha(Color.urgent, 0.56)) : (sel ? selectedText : Util.alpha(fg, 0.38)), Style.normalBorderWidth),
      },
      radius: 0,
    });
    b.firstChild.style.color = cssColor(destructive ? (sel ? Color.urgent : fg) : (sel ? selectedText : fg));
  };
  buttons.forEach((t, i) => {
    const b = surface("div", "qs-item qs-confirm-button", { rest: {} }, Text({ text: t, color: fg, font: { pixelSize: Style.font.caption }, anchors: { centerIn: true } }));
    Object.assign(b.style, { width: px(Style.space(88)), height: px(Style.space(34)) });
    b.addEventListener("mouseenter", () => { selectedIndex = i; paintBtn(0); paintBtn(1); });
    b.addEventListener("click", (e) => { e.stopPropagation(); emit(p, i === 0 ? "canceled" : "confirmed"); });
    btnNodes.push(b);
  });
  paintBtn(0); paintBtn(1);
  const pad = Style.space(18);
  const spec = Border.flat(selectedText, Style.normalBorderWidth);
  const s = sides(spec);
  const msg = Text({ text: p.message ?? "", color: fg, font: { pixelSize: Style.font.title }, wrapMode: Text.WordWrap, width: "fill" });
  const card = surface("div", "qs-confirm-card", { rest: { fill: p.background ?? Color.background, border: spec }, radius: p.cornerRadius ?? Style.cornerRadius }, [
    msg,
    el("div", "", { display: "flex", justifyContent: "flex-end", gap: px(Style.space(10)), marginTop: px(Style.space(20)) }, btnNodes),
  ]);
  Object.assign(card.style, {
    width: `min(calc(100% - ${Style.space(32)}px), ${Style.space(370)}px)`,
    padding: `${pad + s.t}px ${pad + s.r}px ${pad + s.b}px ${pad + s.l}px`,
  });
  card.addEventListener("click", (e) => e.stopPropagation());
  const scrim = el("div", "qs-confirm-scrim", { background: cssColor(p.scrim ?? Util.alpha(Color.background, 0.7)) }, card);
  scrim.addEventListener("click", () => emit(p, "canceled"));
  return item(scrim, p);
}

// ---------------------------------------------------------------- EdgeMist

export function EdgeMist(props = {}) {
  const p = normalize(props);
  const edge = p.edge ?? "top";
  const vertical = edge === "left" || edge === "right";
  const near = edge === "top" || edge === "left";
  const tint = p.tint ?? "black";
  const nearA = [0.62, 0.61, 0.54, 0.40, 0.24, 0.10, 0.02, 0.00];
  const farA = [0.00, 0.02, 0.10, 0.24, 0.40, 0.54, 0.61, 0.62];
  const pos = [0, 14, 28, 42, 58, 72, 86, 100];
  const stops = (near ? nearA : farA).map((a, i) => `${cssColor(Util.alpha(tint, a))} ${pos[i]}%`).join(", ");
  const node = el("div", "qs-edgemist", { background: `linear-gradient(${vertical ? "90deg" : "180deg"}, ${stops})`, pointerEvents: "none" });
  return item(node, p);
}

export { Text, Item, Row, Column };

// QML type tags (kit/core.js `typed`).
Button = typed("Button", Button);
ButtonGroup = typed("ButtonGroup", ButtonGroup);
PanelToolTip = typed("PanelToolTip", PanelToolTip);
PanelActionButton = typed("PanelActionButton", PanelActionButton);
HeroButton = typed("HeroButton", HeroButton);
PanelSectionHeader = typed("PanelSectionHeader", PanelSectionHeader);
PanelSeparator = typed("PanelSeparator", PanelSeparator);
CursorSurface = typed("CursorSurface", CursorSurface);
PanelSlider = typed("PanelSlider", PanelSlider);
TextField = typed("TextField", TextField);
FilterInput = typed("FilterInput", FilterInput);
NumberField = typed("NumberField", NumberField);
ToggleSwitch = typed("ToggleSwitch", ToggleSwitch);
Toggle = typed("Toggle", Toggle);
Dropdown = typed("Dropdown", Dropdown);
SearchableDropdown = typed("SearchableDropdown", SearchableDropdown);
MultiSelect = typed("MultiSelect", MultiSelect);
PanelHero = typed("PanelHero", PanelHero);
PopupMenuRow = typed("PopupMenuRow", PopupMenuRow);
ConfirmDialog = typed("ConfirmDialog", ConfirmDialog);
EdgeMist = typed("EdgeMist", EdgeMist);
