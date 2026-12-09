// Kit core: token context, QML-shaped primitives, and the surface painter.
//
// Every component is a function taking a props object whose keys are the QML
// property names (grouped properties as objects: `font: { pixelSize, bold }`,
// `Layout: { fillWidth: true }`, `anchors: { verticalCenter: true }`; dotted
// keys like "font.pixelSize" work too) and returning a DOM node. Children go
// in `children` (or as the second argument). Signals are `on<Signal>`
// callbacks. See docs/qml-mapping.md.
//
// Paint model (mirrors QML Rectangle / BorderSurface):
//   * the element box is the QML item box; layout insets come from padding;
//   * ::before paints the fill, inset by the border when the border is a
//     native Rectangle border (Qt does not paint fill under it), or under the
//     whole box when the border is an overlay (gradient / per-side widths);
//   * ::after paints the border ring (or gradient ring via mask);
//   * per-state values live in CSS variables (--rest-*, --hover-*, --focus-*,
//     --press-*), switched by :hover / :focus / :active, so the browser shows
//     live hover/press/focus while every value comes from the ported tokens.
import { css as qcss, color as qcolor, rgba, darker, lighter, name as qname } from "./qt.js";
import * as Geometry from "./geometry.js";

// ---------------------------------------------------------------- context

let CTX = null;
const stack = [];

export function currentTokens() {
  if (!CTX) throw new Error("kit: no token context; render inside renderWith(tokens, fn)");
  return CTX;
}

export function renderWith(tokens, fn) {
  stack.push(CTX);
  CTX = tokens;
  try { return fn(); } finally { CTX = stack.pop(); }
}

// Late-binding singletons, like QML's `Commons.Color` / `Style` / `Border`.
function singleton(key) {
  return new Proxy({}, {
    get: (_, p) => currentTokens()[key][p],
    has: (_, p) => p in currentTokens()[key],
    ownKeys: () => Reflect.ownKeys(currentTokens()[key]),
    getOwnPropertyDescriptor: (_, p) => ({ ...Object.getOwnPropertyDescriptor(currentTokens()[key], p), configurable: true }),
  });
}
export const Color = singleton("Color");
export const Style = singleton("Style");
export const Border = singleton("Border");
export const Util = singleton("Util");
export const Commons = { Color, Style, Border, Util };

export const Qt = {
  rgba, darker, lighter, color: qcolor,
  // Alignment flags for Layout.alignment / Text alignment.
  AlignLeft: "left", AlignRight: "right", AlignHCenter: "hcenter",
  AlignTop: "top", AlignBottom: "bottom", AlignVCenter: "vcenter", AlignCenter: "center",
  LeftButton: 1, RightButton: 2, MiddleButton: 4,
};

// ---------------------------------------------------------------- helpers

export const px = (v) => (typeof v === "number" ? `${v}px` : v);
// Colors are Qt colors (objects or QML color strings); a CSS `var(...)` passes
// through so text can follow a surface's per-state foreground (`var(--fg)`).
export const cssColor = (c) => (c === "transparent" ? "transparent"
  : typeof c === "string" && (c.startsWith("var(") || c === "currentColor") ? c : qcss(c));
export { qcolor as color };

// Text line box: Qt sizes a Text to ceil(ascent + descent) of the font
// (JetBrains Mono hhea: 1.02 + 0.30 em), where Chrome rounds each separately.
// Measured with scripts/qml-probe.py; re-measure if the shell font changes.
export const FONT_METRICS = { ascent: 1.02, descent: 0.3, advance: 0.6 };
export function lineHeight(pixelSize) {
  return Math.ceil((FONT_METRICS.ascent + FONT_METRICS.descent) * pixelSize - 1e-6);
}
// Qt puts a Text's baseline at round(ascent) from its top (hinted, integer).
// Chrome centres the font's content area in the line box and lands on a
// different integer for some sizes, so the kit measures Chrome's baseline per
// size once and shifts glyphs by the difference (see docs/fidelity.md).
const BASELINE_SHIFT = new Map();
export function baselineShift(pixelSize, bold = false) {
  const key = pixelSize + (bold ? "b" : "");
  if (BASELINE_SHIFT.has(key)) return BASELINE_SHIFT.get(key);
  if (typeof document === "undefined" || !document.body) return 0;
  const probe = document.createElement("div");
  probe.className = "qs-root";
  probe.style.cssText = "position:absolute;visibility:hidden;left:-9999px;top:0";
  probe.innerHTML = `<div class="qs-text" style="font-size:${pixelSize}px;line-height:${lineHeight(pixelSize)}px;font-weight:${bold ? 700 : 400}">H<span style="display:inline-block;width:1px;height:0"></span></div>`;
  document.body.appendChild(probe);
  const t = probe.firstChild;
  const chrome = t.lastChild.getBoundingClientRect().top - t.getBoundingClientRect().top;
  probe.remove();
  const qt = Math.round(FONT_METRICS.ascent * pixelSize);
  const shift = Math.round(qt - chrome);
  BASELINE_SHIFT.set(key, shift);
  return shift;
}

// Width of monospace text (Qt advances are fractional 0.6 em, like Chrome).
export function textWidth(text, pixelSize) {
  return [...String(text)].length * FONT_METRICS.advance * pixelSize;
}

// Normalize { "font.pixelSize": 12 } into { font: { pixelSize: 12 } }.
export function normalize(props) {
  const out = {};
  for (const [k, v] of Object.entries(props || {})) {
    if (k.includes(".") && !k.startsWith("on")) {
      const [head, ...rest] = k.split(".");
      out[head] = { ...(out[head] || {}), [rest.join(".")]: v };
    } else if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Node) && !v._qcolor && out[k] && typeof out[k] === "object") {
      out[k] = { ...out[k], ...v };
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function flat(children) {
  const out = [];
  const walk = (c) => {
    if (c === null || c === undefined || c === false || c === true) return;
    if (Array.isArray(c)) c.forEach(walk);
    else if (c instanceof Node) out.push(c);
    else out.push(document.createTextNode(String(c)));
  };
  walk(children);
  return out;
}

export function el(tag, className, style, children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (style) for (const [k, v] of Object.entries(style)) if (v !== undefined && v !== null) {
    if (k.startsWith("--")) node.style.setProperty(k, v); else node.style[k] = v;
  }
  for (const c of flat(children)) node.appendChild(c);
  return node;
}

// ---------------------------------------------------------------- QML type tags

// Every kit component tags the node it returns with its QML type and the
// props it was called with; the workbench inspector (Alt+hover) and
// scripts/spec.py read them through kit/inspect.js. A composition that
// returns another component's node re-tags it and keeps the inner types as
// `bases` (ImageTile → CursorSurface). Rounds can tag their own pieces:
// `const OutputCell = typed("OutputCell", (ctx, key) => …, (ctx, key) => ({ key }))`.
const META = new WeakMap();
export const qmlMeta = (node) => (node && META.get(node)) || null;
export function tag(node, type, props) {
  if (!type || !(node instanceof Element)) return node;
  const prev = META.get(node);
  const bases = prev ? [prev.type, ...prev.bases].filter((t) => t !== type) : [];
  META.set(node, { type, bases, props: plainProps(props), tokens: CTX });
  node.dataset.qmlType = type;
  return node;
}
const plainProps = (p) => (p && typeof p === "object" && !Array.isArray(p) && !(p instanceof Node) ? p : {});
export function typed(type, fn, propsOf = plainProps) {
  const wrapped = { [type](...a) { return tag(fn.apply(this, a), type, propsOf(...a)); } }[type];
  return Object.assign(wrapped, fn);
}

// ---------------------------------------------------------------- Item props

const sizeVal = (v) => (v === undefined || v === null ? null : v === "fill" || v === "parent" ? "100%" : px(v));

// Applies the QML Item vocabulary to a node: size, Layout.*, anchors.*,
// visible, opacity, z, clip, id. Returns the node (or null when invisible:
// positioners and layouts skip invisible items, as QML does).
export function item(node, p) {
  if (!node) return null;
  if (p.visible === false) return null;
  const s = node.style;
  const w = p.width ?? p.implicitWidth;
  const h = p.height ?? p.implicitHeight;
  if (w !== undefined && w !== null) {
    // `width: parent.width`. Columns also stretch the item (kit.css,
    // [data-width-fill]); no inline align-self, which in an Item (a grid) or
    // a Row would act on the vertical axis and override anchors.bottom.
    if (w === "fill" || w === "parent") { s.width = "100%"; node.dataset.widthFill = "1"; s.minWidth = "0"; }
    else s.width = px(w);
    if (typeof w === "number") s.flexShrink = "0";
  }
  if (h !== undefined && h !== null) {
    if (h === "fill" || h === "parent") s.height = "100%";
    else s.height = px(h);
    if (typeof h === "number") s.flexShrink = "0";
  }
  const L = p.Layout || {};
  if (L.fillWidth) node.dataset.fillWidth = "1";
  if (L.fillHeight) { node.dataset.fillHeight = "1"; }
  if (L.preferredWidth !== undefined) { s.width = px(L.preferredWidth); s.flexShrink = "0"; }
  if (L.preferredHeight !== undefined) { s.height = px(L.preferredHeight); }
  // aspectRatio (width / height): the explorer's spelling of the QML binding
  // `height: width / aspectRatio` (e.g. 16 / 9 -> `height: width * 9 / 16`).
  if (p.aspectRatio && h == null && L.preferredHeight === undefined) {
    s.aspectRatio = String(p.aspectRatio); s.height = "auto"; s.minHeight = "0";
  }
  if (L.minimumWidth !== undefined) s.minWidth = px(L.minimumWidth);
  if (L.maximumWidth !== undefined) s.maxWidth = px(L.maximumWidth);
  if (L.alignment) node.dataset.align = L.alignment;
  for (const side of ["left", "right", "top", "bottom"]) {
    const m = L[side + "Margin"] ?? (L.margins !== undefined ? L.margins : undefined);
    if (m !== undefined) s["margin" + side[0].toUpperCase() + side.slice(1)] = px(m);
  }
  // Anchors. An edge with no anchor on its axis behaves as anchored to the
  // parent's left / top (x: 0, y: 0), so `leftMargin` / `topMargin` /
  // `margins` apply there: port them as anchors.left / anchors.top. left +
  // right (top + bottom) stretch the item between the edges, as in QML.
  const A = p.anchors || {};
  if (A.left && A.right && !A.fill) { node.dataset.hstretch = "1"; s.width = ""; s.minWidth = "0"; }
  if (A.top && A.bottom && !A.fill) { node.dataset.vstretch = "1"; s.height = ""; s.minHeight = "0"; }
  if (A.fill) node.dataset.anchor = "fill";
  else if (A.centerIn) node.dataset.anchor = "center";
  if (A.verticalCenter) node.dataset.vcenter = "1";
  if (A.horizontalCenter) node.dataset.hcenter = "1";
  if (A.right) node.dataset.right = "1";
  if (A.bottom) node.dataset.bottom = "1";
  for (const side of ["left", "right", "top", "bottom"]) {
    const m = A[side + "Margin"] ?? A.margins;
    if (m !== undefined) s["margin" + side[0].toUpperCase() + side.slice(1)] = px(m);
  }
  if (A.verticalCenterOffset) s.translate = `0 ${px(A.verticalCenterOffset)}`;
  if (p.opacity !== undefined && p.opacity !== 1) s.opacity = p.opacity;
  if (p.z !== undefined) s.zIndex = p.z;
  if (p.clip) s.overflow = "hidden";
  if (p.x !== undefined || p.y !== undefined) { s.position = "absolute"; s.left = px(p.x || 0); s.top = px(p.y || 0); }
  if (p.id) node.dataset.qml = p.id;
  if (p.tooltipText === undefined && p.title) node.title = p.title;
  if (p.enabled === false) node.classList.add("qs-disabled");
  if (p.style) Object.assign(s, p.style);
  if (p.className) node.classList.add(...String(p.className).split(/\s+/).filter(Boolean));
  if (p.ref) p.ref(node);
  return node;
}

function args(props, children) {
  const p = normalize(props);
  const kids = children !== undefined ? children : p.children;
  return [p, kids];
}

// ---------------------------------------------------------------- primitives

// QML Item: children overlap at the origin (a one-cell grid); anchors place
// them (fill / centerIn / verticalCenter / horizontalCenter / right / bottom).
export function Item(props = {}, children) {
  const [p, kids] = args(props, children);
  return item(el("div", "qs-item", null, kids), p);
}

// Text. Props as QML: text, color, font {pixelSize, bold, family,
// letterSpacing, capitalization}, wrapMode, elide, horizontalAlignment,
// lineHeight, maximumLineCount, textFormat (always plain here).
export function Text(props = {}) {
  const p = normalize(props);
  const f = p.font || {};
  const size = f.pixelSize ?? Style.font.body;
  const node = el("div", "qs-text", {
    color: p.color !== undefined ? cssColor(p.color) : cssColor(Color.foreground),
    fontSize: px(size),
    lineHeight: px(lineHeight(size)),
    fontWeight: f.bold ? "700" : f.weight ? String(f.weight) : null,
    fontFamily: f.family && f.family !== "monospace" ? `"${f.family}", var(--qs-font)` : null,
    letterSpacing: f.letterSpacing ? px(f.letterSpacing) : null,
    textTransform: f.capitalization === "AllUppercase" ? "uppercase" : null,
    textAlign: { [Qt.AlignHCenter]: "center", [Qt.AlignRight]: "right" }[p.horizontalAlignment] || null,
  });
  node.textContent = p.text ?? "";
  const shift = baselineShift(size, !!f.bold);
  if (shift) node.style.setProperty("--qs-bl", px(shift));
  if (p.wrapMode && p.wrapMode !== Text.NoWrap) node.classList.add("qs-wrap-" + p.wrapMode);
  if (p.elide === Text.ElideRight) node.classList.add("qs-elide");
  if (p.maximumLineCount) { node.style.webkitLineClamp = p.maximumLineCount; node.classList.add("qs-clamp"); }
  if (p.verticalAlignment === Qt.AlignVCenter) node.classList.add("qs-text-vcenter");
  if (p.rotation) node.style.rotate = `${p.rotation}deg`;
  if (p.topPadding) node.style.paddingTop = px(p.topPadding);
  if (p.leftPadding) node.style.paddingLeft = px(p.leftPadding);
  if (p.rightPadding) node.style.paddingRight = px(p.rightPadding);
  if (p.bottomPadding) node.style.paddingBottom = px(p.bottomPadding);
  return item(node, p);
}
Object.assign(Text, {
  NoWrap: "none", WordWrap: "word", Wrap: "wrap", WrapAnywhere: "anywhere",
  ElideNone: "none", ElideRight: "right", PlainText: "plain",
  AlignLeft: Qt.AlignLeft, AlignHCenter: Qt.AlignHCenter, AlignRight: Qt.AlignRight,
});

function positioner(cls, defaultSpacing, type) {
  return (props = {}, children) => tag(positioned(cls, defaultSpacing, props, children), type, props);
}
function positioned(cls, defaultSpacing, props, children) {
  const [p, kids] = args(props, children);
  const node = el("div", cls, { gap: px(p.spacing ?? defaultSpacing) }, kids);
  if (p.rowSpacing !== undefined) node.style.rowGap = px(p.rowSpacing);
  if (p.columnSpacing !== undefined) node.style.columnGap = px(p.columnSpacing);
  if (p.columns) node.style.gridTemplateColumns = `repeat(${p.columns}, auto)`;
  if (p.padding !== undefined) node.style.padding = px(p.padding);
  const pads = { topPadding: "paddingTop", rightPadding: "paddingRight", bottomPadding: "paddingBottom", leftPadding: "paddingLeft" };
  for (const [k, prop] of Object.entries(pads)) if (p[k] !== undefined) node.style[prop] = px(p[k]);
  return item(node, p);
}
// QML positioners: no stretching, top/left aligned, spacing 0 by default.
export const Row = positioner("qs-row", 0, "Row");
export const Column = positioner("qs-column", 0, "Column");
export const Flow = positioner("qs-flow", 0, "Flow");
export const Grid = positioner("qs-grid", 0, "Grid");
// QtQuick.Layouts: spacing 5 by default; RowLayout centers vertically.
export const RowLayout = positioner("qs-rowlayout", 5, "RowLayout");
export const ColumnLayout = positioner("qs-columnlayout", 5, "ColumnLayout");

// A flexible gap in a RowLayout: `Item { Layout.fillWidth: true }`.
export const Spacer = () => Item({ Layout: { fillWidth: true } });

// Rectangle: color, radius, border { width, color }, gradient (CSS string).
export function Rectangle(props = {}, children) {
  const [p, kids] = args(props, children);
  const spec = p.border && p.border.width ? { color: qcolor(p.border.color ?? "black"), widths: Geometry.parseWidthSpec(p.border.width, 0), gradient: { enabled: false, colors: [] } } : null;
  const node = surface("div", "qs-item", {
    rest: { fill: p.color ?? "white", border: spec },
    radius: p.radius || 0,
  }, kids);
  if (p.gradient) node.style.setProperty("--rest-bg-image", p.gradient);
  return item(node, p);
}

// Image placeholder / real image. `source` is a URL; `fillMode`
// Image.PreserveAspectCrop | PreserveAspectFit | Stretch.
export function Image(props = {}) {
  const p = normalize(props);
  const node = el("img", "qs-image");
  if (p.source) node.src = p.source;
  node.alt = p.alt || "";
  node.draggable = false;
  node.style.objectFit = p.fillMode === Image.PreserveAspectCrop ? "cover" : p.fillMode === Image.Stretch ? "fill" : "contain";
  if (p.horizontalAlignment === Qt.AlignLeft) node.style.objectPosition = "left center";
  return item(node, p);
}
Object.assign(Image, { Stretch: "stretch", PreserveAspectFit: "fit", PreserveAspectCrop: "crop" });

// QQC ScrollView: vertical scrolling, content width = availableWidth.
export function ScrollView(props = {}, children) {
  const [p, kids] = args(props, children);
  const node = el("div", "qs-scrollview", null, el("div", "qs-scrollview-content", null, kids));
  return item(node, p);
}

// ---------------------------------------------------------------- surfaces

const STATES = ["rest", "hover", "focus", "press"];

function widthsOf(spec) {
  if (!spec || !spec.widths) return { top: 0, right: 0, bottom: 0, left: 0 };
  return spec.widths;
}

function gradientCss(g) {
  // QML: endpoints along (cos a, sin a) in screen space; CSS angle = 90 + a.
  const stops = g.colors.map((c, i) => `${cssColor(c)} ${g.colors.length > 1 ? (i / (g.colors.length - 1)) * 100 : 0}%`);
  return `linear-gradient(${90 + (g.angle || 0)}deg, ${stops.join(", ")})`;
}

// Writes one state's paint variables. `st` = { fill, border: spec|null, fg }.
function setStateVars(node, name, st, radius) {
  const s = node.style;
  const spec = st.border;
  const w = widthsOf(spec);
  const has = Geometry.maxWidth(w) > 0;
  const overlay = has && Geometry.needsOverlay(spec);
  s.setProperty(`--${name}-bg`, cssColor(st.fill ?? "transparent"));
  s.setProperty(`--${name}-bt`, px(w.top));
  s.setProperty(`--${name}-br`, px(w.right));
  s.setProperty(`--${name}-bb`, px(w.bottom));
  s.setProperty(`--${name}-bl`, px(w.left));
  s.setProperty(`--${name}-bc`, has && !(spec.gradient && spec.gradient.enabled) ? cssColor(spec.color) : "transparent");
  s.setProperty(`--${name}-gb`, has && spec.gradient && spec.gradient.enabled ? gradientCss(spec.gradient) : "none");
  // Native (uniform, flat) Rectangle borders keep the fill inside the ring.
  s.setProperty(`--${name}-fi`, has && !overlay ? px(w.top) : "0px");
  if (st.fg !== undefined) s.setProperty(`--${name}-fg`, cssColor(st.fg));
  if (st.scale !== undefined) s.setProperty(`--${name}-scale`, String(st.scale));
}

// Creates a painted element. `states` = { rest, hover?, focus?, press?,
// radius }; missing states repeat `rest` so nothing inherits from an
// ancestor surface.
export function surface(tag, className, states, children) {
  const node = el(tag, "qs-s " + (className || ""), null, children);
  repaint(node, states);
  return node;
}

export function repaint(node, states) {
  const radius = states.radius || 0;
  node.style.setProperty("--radius", px(radius));
  const rest = states.rest || {};
  for (const name of STATES) {
    const st = states[name] ? { ...rest, ...states[name] } : rest;
    setStateVars(node, name, st, radius);
  }
  node.classList.toggle("qs-hov", !!states.hover);
  node.classList.toggle("qs-foc", !!states.focus);
  node.classList.toggle("qs-prs", !!states.press);
  return node;
}

// BorderSurface: Rectangle with an Omarchy border spec and content insets.
export function BorderSurface(props = {}, children) {
  const [p, kids] = args(props, children);
  const spec = p.borderSpec || Border.none();
  const node = surface("div", "qs-item qs-bordersurface", { rest: { fill: p.color ?? "white", border: spec }, radius: p.radius || 0 }, kids);
  const pad = p.padding || 0;
  const w = widthsOf(spec);
  if (pad || Geometry.maxWidth(w) > 0) {
    // contentInset = border + padding, as callers anchor to contentTopInset etc.
    node.dataset.inset = "1";
    node.style.padding = `${(p.topPadding ?? pad) + w.top}px ${(p.rightPadding ?? pad) + w.right}px ${(p.bottomPadding ?? pad) + w.bottom}px ${(p.leftPadding ?? pad) + w.left}px`;
  }
  return item(node, p);
}

// ---------------------------------------------------------------- tooltip

// QQC ToolTip placement (Basic style): centered above the parent, 3px gap,
// shown after `delay` while the host is hovered (or always when forced).
export function tooltipNode({ text, background, foreground, borderSpec, radius, fontSize, forced, delay = 400, below = false }) {
  const w = widthsOf(borderSpec);
  const tip = surface("div", "qs-tooltip" + (forced ? " qs-tooltip-forced" : "") + (below ? " qs-tooltip-below" : ""), { rest: { fill: background, border: borderSpec }, radius }, [
    Text({ text, color: foreground, font: { pixelSize: fontSize } }),
  ]);
  tip.style.padding = `${w.top + Style.spacing.controlPaddingY}px ${w.right + Style.spacing.controlPaddingX}px ${w.bottom + Style.spacing.controlPaddingY}px ${w.left + Style.spacing.controlPaddingX}px`;
  tip.style.transitionDelay = `${delay}ms`;
  return tip;
}

export function attachTooltip(host, opts) {
  if (!opts.text && !opts.forced) return host;
  host.classList.add("qs-tip-host");
  host.appendChild(tooltipNode(opts));
  return host;
}

// ---------------------------------------------------------------- Live

// A re-rendering island: QML binds `checked` / `value` to caller state and the
// caller flips it on a signal. Live keeps that state in JS and re-renders its
// subtree with the same tokens when `set` is called. Pass `key` to keep the
// state across full re-renders (theme / knob switches).
const LIVE_STATE = new Map();
export function Live(init, render, key) {
  const tokens = currentTokens();
  let state = key && LIVE_STATE.has(key) ? LIVE_STATE.get(key) : { ...init };
  let node = null;
  const set = (patch) => {
    state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
    if (key) LIVE_STATE.set(key, state);
    const next = renderWith(tokens, () => render(state, set)) || document.createComment("live");
    node.replaceWith(next);
    node = next;
  };
  node = render(state, set) || document.createComment("live");
  return node;
}

// ---------------------------------------------------------------- Measured

// A size binding: QML children bind to `parent.width` (or `pane.width`);
// HTML only knows a box's width after layout. Measured lays out an Item
// (width "fill" by default), then renders `render({ width, height })` into it
// and re-renders whenever its width changes (and its height too when the item
// is given one: `height`, or `Layout.fillHeight`). Port: drop the wrapper and
// bind to the item's width, e.g.
//   Measured({ Layout: { fillWidth: true } }, ({ width }) => Flow(... (width - 3 * gap) / 4 ...))
//   Item { id: pane; Layout.fillWidth: true; Flow { width: pane.width; ... (pane.width - 3 * gap) / 4 } }
export function Measured(props = {}, render) {
  const tokens = currentTokens();
  const p = normalize(props);
  const host = item(el("div", "qs-item qs-measured"), { width: "fill", ...p });
  const tracksHeight = p.height != null || !!p.Layout?.fillHeight || p.anchors?.fill;
  let last = null;
  const draw = () => {
    if (!host.isConnected) { observer.disconnect(); return; }
    // clientWidth is in the element's own CSS px (unaffected by the stage zoom).
    const size = { width: host.clientWidth, height: tracksHeight ? host.clientHeight : 0 };
    const key = `${size.width}x${size.height}`;
    if (key === last || !size.width) return;
    last = key;
    host.replaceChildren(...flat(renderWith(tokens, () => render(size))));
  };
  const observer = new ResizeObserver(draw);
  observer.observe(host);
  return host;
}

// Signals: `on<Signal>` props become DOM listeners or direct calls.
export function emit(p, name, ...a) {
  const fn = p["on" + name[0].toUpperCase() + name.slice(1)];
  if (typeof fn === "function") fn(...a);
}

export { qname, Geometry };

Item = typed("Item", Item);
Text = typed("Text", Text);
Rectangle = typed("Rectangle", Rectangle);
Image = typed("Image", Image);
ScrollView = typed("ScrollView", ScrollView);
BorderSurface = typed("BorderSurface", BorderSurface);
Measured = typed("Measured", Measured);
