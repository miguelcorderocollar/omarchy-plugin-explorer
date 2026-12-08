// Port of shell/Commons/BorderGeometry.js — the parts that decide colors and
// widths. Path building (ringPath) is not needed: CSS borders draw the ring.
import { rgba } from "./qt.js";

export function clamp(value, min, max) {
  const n = Number(value);
  if (!isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function clampAlpha(value) {
  return clamp(value, 0, 1);
}

export function padHex(value) {
  const n = clamp(Math.round(Number(value)), 0, 255);
  const h = n.toString(16);
  return h.length < 2 ? "0" + h : h;
}

function qmlHexColor(rgb, alphaByte) {
  const p = String(rgb || "").replace(/^#/, "");
  const a = clamp(Math.round(Number(alphaByte)), 0, 255);
  return rgba(parseInt(p.substring(0, 2), 16) / 255, parseInt(p.substring(2, 4), 16) / 255, parseInt(p.substring(4, 6), 16) / 255, a / 255);
}

// Returns a color object, or the input string unchanged when unparseable
// (exactly like the QML, which callers rely on to detect bad tokens).
export function canonicalColor(value, alpha) {
  const a = alpha === undefined || alpha === null ? 1 : clampAlpha(alpha);
  const s = String(value || "").replace(/^\s+|\s+$/g, "");
  let m;

  m = s.match(/^#([0-9A-Fa-f]{3})$/);
  if (m) {
    const sh = m[1];
    return qmlHexColor(sh[0] + sh[0] + sh[1] + sh[1] + sh[2] + sh[2], a * 255);
  }
  m = s.match(/^#([0-9A-Fa-f]{6})([0-9A-Fa-f]{2})?$/);
  if (m) {
    const colorAlpha = m[2] ? parseInt(m[2], 16) / 255 : 1;
    return qmlHexColor(m[1], colorAlpha * a * 255);
  }
  m = s.match(/^[Rr][Gg][Bb]\(([0-9A-Fa-f]{6})\)$/);
  if (m) return qmlHexColor(m[1], a * 255);
  m = s.match(/^[Rr][Gg][Bb][Aa]\(([0-9A-Fa-f]{6})([0-9A-Fa-f]{2})\)$/);
  if (m) return qmlHexColor(m[1], (parseInt(m[2], 16) / 255) * a * 255);
  m = s.match(/^[Rr][Gg][Bb]\(([0-9]+),([0-9]+),([0-9]+)\)$/);
  if (m) return qmlHexColor(padHex(m[1]) + padHex(m[2]) + padHex(m[3]), a * 255);
  m = s.match(/^[Rr][Gg][Bb][Aa]\(([0-9]+),([0-9]+),([0-9]+),([0-9.]+)\)$/);
  if (m) return qmlHexColor(padHex(m[1]) + padHex(m[2]) + padHex(m[3]), clampAlpha(m[4]) * a * 255);
  m = s.match(/^0x([0-9A-Fa-f]{2})([0-9A-Fa-f]{6})$/);
  if (m) return qmlHexColor(m[2], (parseInt(m[1], 16) / 255) * a * 255);
  return s;
}

export function parseWidthSpec(value, fallback) {
  let fb = Number(fallback);
  if (!isFinite(fb) || fb < 0) fb = 0;
  if (value === undefined || value === null || value === "") return { top: fb, right: fb, bottom: fb, left: fb };
  const parts = String(value).match(/-?\d+(?:\.\d+)?/g) || [];
  let nums = [];
  for (let i = 0; i < parts.length && i < 4; i++) {
    const n = Number(parts[i]);
    nums.push(isFinite(n) && n > 0 ? n : 0);
  }
  if (nums.length === 0) nums = [fb];
  if (nums.length === 1) return { top: nums[0], right: nums[0], bottom: nums[0], left: nums[0] };
  if (nums.length === 2) return { top: nums[0], right: nums[1], bottom: nums[0], left: nums[1] };
  if (nums.length === 3) return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[1] };
  return { top: nums[0], right: nums[1], bottom: nums[2], left: nums[3] };
}

export function withSideOverrides(widths, top, right, bottom, left) {
  const out = {
    top: Number(widths && widths.top) || 0,
    right: Number(widths && widths.right) || 0,
    bottom: Number(widths && widths.bottom) || 0,
    left: Number(widths && widths.left) || 0,
  };
  const set = (v) => v !== undefined && v !== null && v !== "";
  if (set(top)) out.top = Math.max(0, Number(top) || 0);
  if (set(right)) out.right = Math.max(0, Number(right) || 0);
  if (set(bottom)) out.bottom = Math.max(0, Number(bottom) || 0);
  if (set(left)) out.left = Math.max(0, Number(left) || 0);
  return out;
}

export function isUniform(w) {
  if (!w) return true;
  return w.top === w.right && w.top === w.bottom && w.top === w.left;
}

export function maxWidth(w) {
  if (!w) return 0;
  return Math.max(w.top || 0, w.right || 0, w.bottom || 0, w.left || 0);
}

export function needsOverlay(spec) {
  if (!spec || maxWidth(spec.widths) <= 0) return false;
  return !!(spec.gradient && spec.gradient.enabled) || !isUniform(spec.widths);
}

export function canUseNative(spec) {
  return !!spec && maxWidth(spec.widths) > 0 && !needsOverlay(spec);
}
