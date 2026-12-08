// Qt color semantics the shell relies on, so derived colors match the QML
// to the 8-bit value: Qt.rgba, Qt.darker/lighter (QColor's 16-bit HSV math),
// QML string -> color conversion, and color -> string (QColor::name).
//
// Colors are plain objects { r, g, b, a } with float channels in 0..1, the
// same shape QML exposes (`color.r`), so ported QML code reads unchanged.

const U16 = 65535;
const q16 = (f) => Math.round(Math.max(0, Math.min(1, f)) * U16);

export function rgba(r, g, b, a = 1) {
  // QColor::fromRgbF stores 16-bit channels.
  return { r: q16(r) / U16, g: q16(g) / U16, b: q16(b) / U16, a: q16(a) / U16, _qcolor: true };
}

export function isColor(v) {
  return !!v && typeof v === "object" && v.r !== undefined && v.g !== undefined;
}

const NAMED = {
  transparent: [0, 0, 0, 0], black: [0, 0, 0, 1], white: [1, 1, 1, 1],
  red: [1, 0, 0, 1], green: [0, 128 / 255, 0, 1], blue: [0, 0, 1, 1],
};

// QColor::fromString as used when a string is assigned to a `color`
// property: #RGB, #RRGGBB, #AARRGGBB (alpha FIRST), SVG names.
export function color(value, fallback = null) {
  if (isColor(value)) return value;
  const s = String(value ?? "").trim();
  let m = s.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  if (m) return rgba(...[m[1], m[2], m[3]].map((h) => parseInt(h + h, 16) / 255), 1);
  m = s.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (m) return rgba(...[m[1], m[2], m[3]].map((h) => parseInt(h, 16) / 255), 1);
  m = s.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (m) return rgba(parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255, parseInt(m[4], 16) / 255, parseInt(m[1], 16) / 255);
  const named = NAMED[s.toLowerCase()];
  if (named) return rgba(...named);
  return fallback;
}

const hex2 = (f) => Math.round(Math.max(0, Math.min(1, f)) * 255).toString(16).padStart(2, "0");

// String(color) in QML: "#rrggbb", or "#aarrggbb" when not opaque.
export function name(c) {
  c = color(c, rgba(0, 0, 0, 0));
  const rgb = hex2(c.r) + hex2(c.g) + hex2(c.b);
  return Math.round(c.a * 255) === 255 ? "#" + rgb : "#" + hex2(c.a) + rgb;
}

// CSS for a color, rounded to the 8-bit value the scene graph paints.
export function css(c) {
  if (c === "transparent" || c === null || c === undefined) return "transparent";
  c = color(c, null);
  if (!c) return "transparent";
  const to8 = (f) => Math.round(f * 255);
  const a = Math.round(c.a * 255) / 255;
  return `rgba(${to8(c.r)}, ${to8(c.g)}, ${to8(c.b)}, ${+a.toFixed(4)})`;
}

// ---- QColor HSV (16-bit) ----------------------------------------------------

function toHsv(c) {
  const r = q16(c.r) / U16, g = q16(c.g) / U16, b = q16(c.b) / U16;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const delta = max - min;
  const out = { h: U16, s: 0, v: Math.round(max * U16), a: c.a };
  if (Math.abs(delta) <= 1e-12) return out;
  out.s = Math.round((delta / max) * U16);
  let hue;
  if (r === max) hue = (g - b) / delta;
  else if (g === max) hue = 2 + (b - r) / delta;
  else hue = 4 + (r - g) / delta;
  hue *= 60;
  if (hue < 0) hue += 360;
  out.h = Math.round(hue * 100);
  return out;
}

function fromHsv({ h, s, v, a }) {
  if (s === 0 || h === U16) {
    const x = v / U16;
    return rgba(x, x, x, a);
  }
  const hh = h === 36000 ? 0 : h / 6000;
  const sf = s / U16, vf = v / U16;
  const i = Math.floor(hh), f = hh - i, p = vf * (1 - sf);
  let r, g, b;
  if (i & 1) {
    const q = vf * (1 - sf * f);
    if (i === 1) [r, g, b] = [q, vf, p];
    else if (i === 3) [r, g, b] = [p, q, vf];
    else [r, g, b] = [vf, p, q];
  } else {
    const t = vf * (1 - sf * (1 - f));
    if (i === 0) [r, g, b] = [vf, t, p];
    else if (i === 2) [r, g, b] = [p, vf, t];
    else [r, g, b] = [t, p, vf];
  }
  return rgba(r, g, b, a);
}

// Qt.darker(c, f) == QColor::darker(qRound(f * 100)).
export function darker(c, factor = 2.0) {
  c = color(c);
  const f = Math.round(factor * 100);
  if (f <= 0) return c;
  if (f < 100) return lighter(c, 10000 / f / 100);
  const hsv = toHsv(c);
  hsv.v = Math.floor((hsv.v * 100) / f);
  return fromHsv(hsv);
}

// Qt.lighter(c, f) == QColor::lighter(qRound(f * 100)).
export function lighter(c, factor = 1.5) {
  c = color(c);
  const f = Math.round(factor * 100);
  if (f <= 0) return c;
  if (f < 100) return darker(c, 10000 / f / 100);
  const hsv = toHsv(c);
  let s = hsv.s, v = hsv.v;
  v = Math.floor((f * v) / 100);
  if (v > U16) {
    s -= v - U16;
    if (s < 0) s = 0;
    v = U16;
  }
  return fromHsv({ ...hsv, s, v });
}

export const Qt = {
  rgba,
  darker,
  lighter,
  color,
  // Easing.Bezier curve Style.easeOut, as CSS.
  bezier: (curve) => `cubic-bezier(${curve.slice(0, 4).join(", ")})`,
};
