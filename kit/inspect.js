// Reads the QML type tags (kit/core.js `tag` / `typed`) back from rendered
// nodes: the workbench inspector (Alt+hover) and scripts/spec.py both go
// through here, so the names reviewers use in feedback are the names the port
// uses. Explorer-only; never ported.
//
//   describe(node, origin)  { type, bases, props, x, y, w, h, text? }
//   specTree(root, origin)  nested describe() of every tagged node under root
//   outline(tree)           compact text: one line per node, two spaces per level
//   chain(node, stop)       tagged ancestors, outermost first (breadcrumb)
import { qmlMeta, normalize } from "./core.js";
import { color as qcolor } from "./qt.js";

const TEXT_KEYS = ["text", "label", "iconText", "placeholderText", "tooltipText", "title", "noSelectionText", "activeText", "inactiveText", "labelText"];
const FLAG_KEYS = ["selected", "current", "checked", "bordered", "focusable", "hasCursor", "dimmed", "active", "inline", "framed", "readOnly", "password"];
const NUM_KEYS = ["value", "size", "iconSize", "fontSize", "spacing", "rowSpacing", "columnSpacing", "columns", "radius", "lines", "aspectRatio", "opacity", "padding", "count", "index", "strength"];
const COLOR_KEYS = ["color", "foreground", "background", "fill", "accent", "textColor", "currentFill", "hoverColor"];
const MISC_KEYS = ["source", "theme", "fillMode", "elide", "wrapMode", "horizontalAlignment", "values", "options", "enabled", "visible", "key"];

// "#rrggbb" / qcolor → "Color.menu.text" | "palette.blue" | "#rrggbb" (+ "@0.5" alpha).
export function colorName(value, tokens) {
  // Glyphs and labels inside controls follow the control's rest / hover /
  // focus colour (kit.css --fg); in QML that is a binding to the parent.
  if (typeof value === "string" && value.startsWith("var(--fg")) return "parent state colour";
  const c = qcolor(value, null);
  if (!c) return String(value);
  const to8 = (f) => Math.round(f * 255);
  const same = (o) => o && Math.abs(to8(o.r) - to8(c.r)) <= 1 && Math.abs(to8(o.g) - to8(c.g)) <= 1 && Math.abs(to8(o.b) - to8(c.b)) <= 1 && Math.abs(o.a - c.a) < 0.01;
  const C = tokens?.Color;
  if (C) {
    for (const k of ["foreground", "background", "accent", "urgent", "warning", "muted"]) if (same(C[k])) return `Color.${k}`;
    for (const group of ["menu", "popups", "bar", "tooltip", "notifications", "polkit", "lock", "imagePicker"]) {
      for (const [k, v] of Object.entries(C[group] || {})) if (v && typeof v === "object" && "r" in v && same(v)) return `Color.${group}.${k}`;
    }
    for (const [k, v] of Object.entries(C.palette || {})) if (same(qcolor(v, null))) return `palette.${k}`;
  }
  const hex = "#" + [c.r, c.g, c.b].map((f) => to8(f).toString(16).padStart(2, "0")).join("");
  return c.a < 1 ? `${hex}@${Math.round(c.a * 100) / 100}` : hex;
}

// pixel size → Style.font role(s), e.g. "body" or "body/icon".
export function fontRole(size, tokens) {
  const F = tokens?.Style?.font || {};
  const roles = Object.entries(F).filter(([k, v]) => typeof v === "number" && v === size && k !== "baseSize").map(([k]) => k);
  return roles.length ? roles.join("/") : `${size}px`;
}

const short = (v, n = 60) => { const s = String(v); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
const compactObj = (o) => Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && v !== false)
  .map(([k, v]) => (v === true ? k : `${k}: ${typeof v === "number" ? Math.round(v * 100) / 100 : short(v, 20)}`)).join(", ");

// The props worth reading back, in QML vocabulary.
export function summarize(meta) {
  const p = normalize(meta.props || {});
  const t = meta.tokens;
  const out = {};
  for (const k of TEXT_KEYS) if (typeof p[k] === "string" && p[k]) out[k] = short(p[k]);
  for (const k of ["width", "height"]) if (p[k] !== undefined && p[k] !== null) out[k] = p[k] === "fill" ? "parent" : p[k];
  for (const k of NUM_KEYS) if (typeof p[k] === "number") out[k] = Math.round(p[k] * 100) / 100;
  for (const k of FLAG_KEYS) if (p[k] === true) out[k] = true;
  if (p.enabled === false) out.enabled = false;
  if (p.visible === false) out.visible = false;
  const f = p.font || {};
  const size = f.pixelSize ?? (typeof p.fontSize === "number" ? p.fontSize : undefined);
  if (size !== undefined) out.font = fontRole(size, t) + (f.bold ? " bold" : "");
  else if (f.bold) out.font = "bold";
  for (const k of COLOR_KEYS) if (p[k] !== undefined && p[k] !== null && typeof p[k] !== "boolean") out[k] = colorName(p[k], t);
  if (p.Layout) { const s = compactObj(p.Layout); if (s) out.Layout = s; }
  if (p.anchors) { const s = compactObj(p.anchors); if (s) out.anchors = s; }
  for (const k of MISC_KEYS) {
    if (p[k] === undefined || p[k] === null || k in out) continue;
    if (k === "source") out.source = String(p.source).split("/").pop();
    else if (Array.isArray(p[k])) out[k] = `[${p[k].length}]`;
    else if (typeof p[k] !== "function" && typeof p[k] !== "object") out[k] = p[k];
  }
  return out;
}

// Geometry of `node` in QML px relative to `origin` (the variant's client
// area), undoing the stage zoom.
function zoomOf(origin) {
  const r = origin.getBoundingClientRect();
  return origin.offsetWidth ? r.width / origin.offsetWidth : 1;
}
export function geometry(node, origin, zoom = zoomOf(origin)) {
  const a = node.getBoundingClientRect(), o = origin.getBoundingClientRect();
  const r = (v) => Math.round((v / zoom) * 10) / 10;
  return { x: r(a.left - o.left), y: r(a.top - o.top), w: r(a.width), h: r(a.height) };
}

const visible = (n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden";

export function describe(node, origin, zoom) {
  const meta = qmlMeta(node);
  if (!meta) return null;
  const d = { type: meta.type, bases: meta.bases, props: summarize(meta), ...geometry(node, origin, zoom) };
  if (meta.type === "Text") d.text = node.textContent;
  return d;
}

export function specTree(root, origin = root.parentElement) {
  const zoom = zoomOf(origin);
  const walk = (el) => {
    const kids = [];
    for (const c of el.children) {
      if (!visible(c)) continue;
      if (qmlMeta(c)) { const d = describe(c, origin, zoom); d.children = walk(c); kids.push(d); }
      else kids.push(...walk(c));
    }
    return kids;
  };
  const top = describe(root, origin, zoom);
  if (top) { top.children = walk(root); return top; }
  return { type: "Item", bases: [], props: {}, ...geometry(root, origin, zoom), children: walk(root) };
}

export function line(d) {
  const p = { ...d.props };
  const words = [];
  const label = p.text ?? p.label ?? p.iconText ?? p.placeholderText;
  delete p.text; delete p.label; delete p.iconText; delete p.placeholderText;
  const text = d.text ?? label;
  const head = d.bases?.length ? `${d.type}(${d.bases[0]})` : d.type;
  words.push(head);
  if (text) words.push(JSON.stringify(short(text, 48)));
  words.push(`${Math.round(d.w)}×${Math.round(d.h)} @${Math.round(d.x)},${Math.round(d.y)}`);
  delete p.width; delete p.height;
  const rest = Object.entries(p).map(([k, v]) => (v === true ? k : `${k}=${v}`));
  return [...words, ...rest].join(" · ");
}

export function outline(tree, depth = 0, out = []) {
  out.push("  ".repeat(depth) + line(tree));
  for (const c of tree.children || []) outline(c, depth + 1, out);
  return out.join("\n");
}

export function chain(node, stop) {
  const out = [];
  for (let n = node; n && n !== stop; n = n.parentElement) if (qmlMeta(n)) out.unshift(n);
  return out;
}
