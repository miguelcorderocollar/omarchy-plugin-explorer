// Port of shell/Commons/{Color,Style,Border,Util}.qml.
//
// createTokens(theme, knobs) builds the four singletons from the same inputs
// the QML reads: the theme's colors.toml and shell.toml text, the machine
// shell.toml override, Hyprland's decoration:rounding and gaps_out, and the
// fontconfig monospace family. Function bodies follow the QML line by line so
// an upstream diff maps straight onto this file (see the sync-kit skill).
//
// Knobs (all optional):
//   cornerRadius   Hyprland decoration:rounding (Style.cornerRadius)
//   gapsOut        Hyprland general:gaps_out (the shell halves it)
//   baseSize       [font] base-size from ~/.config/omarchy/shell.toml
//   userShellToml  the machine-level ~/.config/omarchy/shell.toml text
//   fontFamily     what fontconfig's `monospace` resolves to
//   reduceMotion   animations:enabled = false
//   hyprland       explorer-only: the theme's resolved Hyprland options
//                  (roundingPower, borderSize) for the FloatingWindow frame
import { rgba, color as qcolor, name as qname, darker } from "./qt.js";
import * as Geometry from "./geometry.js";

const Util = {
  clamp: Geometry.clamp,
  clampAlpha: Geometry.clampAlpha,
  // The color a share t of the way from a to b, alpha included.
  mix(a, b, t) {
    a = qcolor(a); b = qcolor(b);
    return rgba(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t);
  },
  alpha(c, opacity) {
    const a = Geometry.clampAlpha(opacity);
    if (!c) return rgba(0, 0, 0, a);
    c = qcolor(c, rgba(0, 0, 0, 1));
    return rgba(c.r, c.g, c.b, a);
  },
  luminance(c) {
    if (!c) return 0;
    const ch = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  },
};

export function parseShell(raw) {
  const parsed = {};
  const text = String(raw || "");
  if (!text) return parsed;
  let section = "";
  for (const rawLine of text.split("\n")) {
    const line = rawLine.replace(/^\s+|\s+$/g, "");
    if (!line || line.charAt(0) === "#") continue;
    const sectionMatch = line.match(/^\[([A-Za-z0-9_-]+)\]\s*(#.*)?$/);
    if (sectionMatch) { section = sectionMatch[1]; continue; }
    const stringKv = line.match(/^([A-Za-z0-9_-]+)\s*=\s*["']([^"']+)["']\s*(#.*)?$/);
    const numKv = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(-?\d+(?:\.\d+)?)\s*(#.*)?$/);
    const widthKv = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(-?\d+(?:\.\d+)?(?:\s+-?\d+(?:\.\d+)?){1,3})\s*(#.*)?$/);
    const bareKv = line.match(/^([A-Za-z0-9_-]+)\s*=\s*([A-Za-z][A-Za-z0-9_-]*)\s*(#.*)?$/);
    const kv = stringKv || numKv || widthKv || bareKv;
    if (!kv || !section) continue;
    parsed[section + "." + kv[1]] = kv[2];
  }
  return parsed;
}

const PALETTE_DEFAULTS = {
  foreground: "#cacccc", background: "#101315", accent: "#cacccc",
  urgent: "#a55555", warning: "#c4a35a", muted: "#707880",
};

// colors.toml text -> resolved roles (Color.qml's fallbacks) + every named key.
export function loadColors(raw) {
  const named = Object.create(null);
  let nextUrgent = PALETTE_DEFAULTS.urgent;
  let nextWarning = PALETTE_DEFAULTS.warning;
  for (const line of String(raw || "").split("\n")) {
    const m = line.match(/^\s*([A-Za-z0-9_-]+)\s*=\s*(?:"(#[0-9A-Fa-f]{6})"|'(#[0-9A-Fa-f]{6})'|(#[0-9A-Fa-f]{6}))(?:\s*(?:#.*)?$)/);
    if (!m) continue;
    const key = m[1];
    const value = m[2] || m[3] || m[4];
    named[key] = value;
    if (key === "red" || key === "color1") nextUrgent = value;
    else if (key === "yellow" || key === "color3") nextWarning = value;
  }
  const foreground = named.foreground || named.color7 || PALETTE_DEFAULTS.foreground;
  const background = named.background || named.color0 || PALETTE_DEFAULTS.background;
  const accent = named.accent || named.color4 || PALETTE_DEFAULTS.accent;
  return {
    foreground, background, accent,
    splashForeground: named.splash_foreground || foreground,
    splashBackground: named.splash_background || background,
    splashAccent: named.splash_accent || accent,
    urgent: nextUrgent,
    warning: nextWarning,
    muted: named.muted || named.color8 || foreground,
    named,
  };
}

export function createTokens(theme, knobs = {}) {
  // ---------------------------------------------------------------- Color
  const pal = loadColors(theme ? theme.colorsToml : "");
  const themeShellValues = parseShell(theme ? theme.shellToml : "");
  const userShellValues = parseShell(knobs.userShellToml || "");
  if (knobs.baseSize !== undefined && knobs.baseSize !== null && knobs.baseSize !== "")
    userShellValues["font.base-size"] = String(knobs.baseSize);
  const shellValues = { ...themeShellValues, ...userShellValues };

  const Color = {
    foreground: qcolor(pal.foreground),
    background: qcolor(pal.background),
    accent: qcolor(pal.accent),
    splashForeground: qcolor(pal.splashForeground),
    splashBackground: qcolor(pal.splashBackground),
    splashAccent: qcolor(pal.splashAccent),
    urgent: qcolor(pal.urgent),
    warning: qcolor(pal.warning),
    muted: qcolor(pal.muted),
    shellValues,
    palette: pal.named,
  };

  Color.pick = function (key, fallback) {
    const v = shellValues[key];
    return typeof v === "string" && v.length > 0 ? v : fallback;
  };
  Color.pickAlpha = function (key, fallback) {
    const v = shellValues[key];
    if (typeof v !== "string" || v.length === 0) return fallback;
    const n = Number(v);
    if (!isFinite(n)) return fallback;
    return Util.clampAlpha(n);
  };
  Color.firstColorToken = function (value) {
    const parts = String(value || "").replace(/^\s+|\s+$/g, "").split(/\s+/);
    for (const p of parts) if (!p.match(/^-?\d+(?:\.\d+)?deg$/)) return p;
    return value;
  };
  Color.flatColor = function (value, fallback) {
    if (typeof value === "object" && value) value = qname(value); // String(color) in QML
    const seen = Object.create(null);
    let token = Color.firstColorToken(value);
    let role = String(token || "").replace(/^\s+|\s+$/g, "").toLowerCase();
    while (shellValues[role] && shellValues[role] !== token) {
      if (seen[role]) return fallback;
      seen[role] = true;
      token = Color.firstColorToken(shellValues[role]);
      role = String(token || "").replace(/^\s+|\s+$/g, "").toLowerCase();
    }
    if (role === "foreground" || role === "text") return Color.foreground;
    if (role === "accent") return Color.accent;
    if (role === "urgent") return Color.urgent;
    if (role === "muted") return Color.muted;
    if (role === "background") return Color.background;
    if (role === "transparent") return rgba(0, 0, 0, 0);
    // QColor names (#AARRGGBB) parse first when String(color) fed a fallback.
    const c = Geometry.canonicalColor(token, 1);
    if (typeof c === "string" && c === token && String(token).charAt(0) !== "#") return fallback;
    return typeof c === "string" ? qcolor(c, fallback) : c;
  };
  Color.composed = function (colorKey, alphaKey, colorFallback, alphaFallback) {
    return Util.alpha(Color.flatColor(Color.pick(colorKey, colorFallback), colorFallback), Color.pickAlpha(alphaKey, alphaFallback));
  };
  // `property color x: root.pick(...)`: a string lands on a color property.
  const pickColor = (key, fallback) => qcolor(Color.pick(key, fallback), fallback);

  Color.bar = {
    background: Color.composed("bar.background", "bar.background-alpha", Color.background, 1.0),
    text: pickColor("bar.text", Color.foreground),
    active: pickColor("bar.active", Color.urgent),
  };
  Color.popups = {
    background: Color.composed("popups.background", "popups.background-alpha", Color.background, 1.0),
    text: pickColor("popups.text", Color.foreground),
    border: Color.composed("popups.border", "popups.border-alpha", Color.accent, 1.0),
  };
  Color.tooltip = {
    background: Color.composed("tooltip.background", "tooltip.background-alpha", Color.background, 1.0),
    text: pickColor("tooltip.text", Color.foreground),
    border: Color.composed("tooltip.border", "tooltip.border-alpha", Color.foreground, 1.0),
  };
  Color.notifications = {
    background: Color.composed("notifications.background", "notifications.background-alpha", Color.background, 1.0),
    text: pickColor("notifications.text", Color.foreground),
    border: Color.composed("notifications.border", "notifications.border-alpha", Color.accent, 1.0),
    countdown: pickColor("notifications.countdown", Color.accent),
  };
  Color.menu = {
    background: Color.composed("menu.background", "menu.background-alpha", Color.background, 1.0),
    text: pickColor("menu.text", Color.foreground),
    border: Color.composed("menu.border", "menu.border-alpha", Color.foreground, 1.0),
    scrim: Color.composed("menu.scrim", "menu.scrim-alpha", Color.background, 0.5),
    selectedBackground: Color.composed("menu.selected-background", "menu.selected-background-alpha", Color.foreground, 0.08),
    selectedText: pickColor("menu.selected-text", Color.accent),
    selectedBorder: Color.composed("menu.selected-border", "menu.selected-border-alpha", Color.foreground, 0.0),
  };
  Color.polkit = {
    background: Color.composed("polkit.background", "polkit.background-alpha", Color.background, 1.0),
    text: pickColor("polkit.text", Color.foreground),
    textError: pickColor("polkit.text-error", Color.urgent),
    border: Color.composed("polkit.border", "polkit.border-alpha", Color.accent, 1.0),
    borderError: Color.composed("polkit.border-error", "polkit.border-alpha", Color.urgent, 1.0),
    accent: pickColor("polkit.accent", Color.accent),
    scrim: Color.composed("polkit.scrim", "polkit.scrim-alpha", Color.background, 0.5),
  };
  Color.lock = {
    background: Color.composed("lock.background", "lock.background-alpha", Color.background, 0.8),
    text: pickColor("lock.text", Color.foreground),
    placeholder: shellValues["lock.placeholder"] ? Color.flatColor(shellValues["lock.placeholder"], Util.alpha(Color.foreground, 0.66)) : Util.alpha(Color.foreground, 0.66),
    textError: pickColor("lock.text-error", Color.urgent),
    border: Color.composed("lock.border", "lock.border-alpha", Color.foreground, 1.0),
    borderActive: Color.composed("lock.border-active", "lock.border-alpha", Color.accent, 1.0),
    borderError: Color.composed("lock.border-error", "lock.border-alpha", Color.urgent, 1.0),
    selection: Color.composed("lock.selection", "lock.selection-alpha", Color.accent, 0.45),
  };
  Color.imagePicker = {
    text: pickColor("image-picker.text", Color.foreground),
    selectedBorder: Color.composed("image-picker.selected-border", "image-picker.selected-border-alpha", Color.accent, 1.0),
    unselectedBorder: Color.composed("image-picker.unselected-border", "image-picker.unselected-border-alpha", Color.foreground, 0.28),
  };

  // ---------------------------------------------------------------- Style
  // applyShellValues(merged)
  const fontOut = {}, barOut = {}, styleOut = {}, spacingOut = {};
  let nextBase = 12, nextSpacingScale = 1.0, nextSpacingScaleWithFont = true, nextBarScaleWithFont = true;
  const boolToken = (value, fallback) => {
    if (value === undefined || value === null) return fallback;
    const s = String(value).replace(/^\s+|\s+$/g, "").toLowerCase();
    if (["true", "1", "yes", "on"].includes(s)) return true;
    if (["false", "0", "no", "off"].includes(s)) return false;
    return fallback;
  };
  for (const fullKey in shellValues) {
    const dot = fullKey.indexOf(".");
    if (dot < 0) continue;
    const section = fullKey.substr(0, dot), key = fullKey.substr(dot + 1), raw = shellValues[fullKey];
    if (section === "font") {
      const ival = parseInt(raw, 10);
      if (!isFinite(ival)) continue;
      if (key === "base-size") nextBase = ival; else fontOut[key] = ival;
    } else if (section === "bar") {
      if (key === "scale-with-font") nextBarScaleWithFont = boolToken(raw, nextBarScaleWithFont);
      else if (["size-horizontal", "size-vertical", "notch-height", "icon-slot", "icon-canvas", "icon-font", "icon-size", "status-slot"].includes(key)) {
        const b = parseInt(raw, 10);
        if (isFinite(b)) barOut[key] = b;
      }
    } else if (section === "spacing") {
      if (key === "scale-with-font") nextSpacingScaleWithFont = boolToken(raw, nextSpacingScaleWithFont);
      else {
        const fval = parseFloat(raw);
        if (!isFinite(fval)) continue;
        if (key === "scale") nextSpacingScale = fval; else spacingOut[key] = fval;
      }
    } else if (section === "controls" || section === "style") {
      styleOut[key] = raw;
    }
  }
  if (!isFinite(nextBase) || nextBase < 1) nextBase = 1;
  if (!isFinite(nextSpacingScale) || nextSpacingScale < 0) nextSpacingScale = 1.0;

  const S = {};
  const Style = S;
  S.cornerRadius = Math.max(0, Math.round(Number(knobs.cornerRadius ?? 0)) || 0);
  S.gapsOut = Math.max(0, Math.round(Number(knobs.gapsOut ?? 10) / 2));
  S.styleOverrides = styleOut;
  S.spacingScale = nextSpacingScale;
  S.spacingScaleWithFont = nextSpacingScaleWithFont;
  S.spacingOverrides = spacingOut;
  S.fontBaseSize = nextBase;
  S.fontOverrides = fontOut;
  S.barOverrides = barOut;
  S.barScaleWithFont = nextBarScaleWithFont;
  S.reduceMotion = !!knobs.reduceMotion;
  S.fontFamily = "monospace";
  S.resolvedFontFamily = knobs.fontFamily || "monospace";
  S.menuFontFamily = S.fontFamily;
  S.touchpadScrollFactor = 3.0;

  S.styleRawNum = (key) => { const n = Number(S.styleOverrides[key]); return isFinite(n) ? n : null; };
  S.styleNum = (key, fallback) => { const n = S.styleRawNum(key); return n === null ? fallback : n; };
  S.styleAlpha = (key, fallback) => Util.clampAlpha(S.styleNum(key, fallback));
  S.styleString = (key, fallback) => {
    let v = S.styleOverrides[key];
    if (typeof v !== "string") return fallback;
    v = v.replace(/^\s+|\s+$/g, "");
    return v.length > 0 ? v : fallback;
  };

  S.normalColorToken = S.styleString("normal-color", "foreground");
  S.hoverColorToken = S.styleString("hover-cursor-color", "foreground");
  S.selectedColorToken = S.styleString("selected-color", "foreground");
  S.pressedColorToken = S.styleString("pressed-color", S.hoverColorToken);
  S.focusColorToken = S.styleString("focus-color", S.hoverColorToken);
  S.selectionColorToken = S.styleString("selection-color", "foreground");

  S.normalBorderWidth = Math.max(0, Math.round(S.styleNum("normal-border-width", 1)));
  S.hoverBorderWidth = Math.max(0, Math.round(S.styleNum("hover-cursor-border-width", S.normalBorderWidth)));
  S.selectedBorderWidth = Math.max(0, Math.round(S.styleNum("selected-border-width", 0)));
  S.focusBorderWidth = Math.max(0, Math.round(S.styleNum("focus-border-width", S.hoverBorderWidth)));

  S.normalFillAlpha = S.styleAlpha("normal-fill-alpha", 0.04);
  S.hoverFillAlpha = S.styleAlpha("hover-cursor-fill-alpha", 0.08);
  S.selectedFillAlpha = S.styleAlpha("selected-fill-alpha", 0.18);
  S.pressedFillAlpha = S.styleAlpha("pressed-fill-alpha", 0.22);
  S.focusFillAlpha = S.styleAlpha("focus-fill-alpha", S.hoverFillAlpha);
  S.selectionFillAlpha = S.styleAlpha("selection-fill-alpha", 0.35);

  S.normalBorderAlpha = S.styleAlpha("normal-border-alpha", 0.4);
  S.hoverBorderAlpha = S.styleAlpha("hover-cursor-border-alpha", 0.25);
  S.selectedBorderAlpha = S.styleAlpha("selected-border-alpha", 1.0);
  S.focusBorderAlpha = S.styleAlpha("focus-border-alpha", S.hoverBorderAlpha);

  S.colorFromHex = function (value, fallback) {
    const s = String(value || "").replace(/^\s+|\s+$/g, "");
    const shortHex = s.match(/^#([0-9A-Fa-f]{3})$/);
    if (shortHex) {
      const sh = shortHex[1];
      return rgba(parseInt(sh[0] + sh[0], 16) / 255, parseInt(sh[1] + sh[1], 16) / 255, parseInt(sh[2] + sh[2], 16) / 255, 1);
    }
    const hex = s.match(/^#([0-9A-Fa-f]{6})([0-9A-Fa-f]{2})?$/);
    if (!hex) return fallback;
    const h = hex[1];
    return rgba(parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255, hex[2] ? parseInt(hex[2], 16) / 255 : 1);
  };
  S.resolveStateColor = function (token, foreground, accent, urgent, fallback) {
    foreground = foreground && qcolor(foreground); accent = accent && qcolor(accent); urgent = urgent && qcolor(urgent);
    const fb = fallback || foreground || Color.foreground;
    const s = String(token || "").replace(/^\s+|\s+$/g, "");
    const role = s.toLowerCase();
    if (role === "foreground" || role === "text") return foreground || Color.foreground;
    if (role === "accent") return accent || Color.accent;
    if (role === "urgent") return urgent || Color.urgent;
    if (role === "background") return Color.background;
    if (role === "transparent") return rgba(0, 0, 0, 0);
    return S.colorFromHex(s, fb);
  };
  S.normalStateColor = (f, a, u) => S.resolveStateColor(S.normalColorToken, f, a, u, f || Color.foreground);
  S.hoverStateColor = (f, a, u) => S.resolveStateColor(S.hoverColorToken, f, a, u, f || Color.foreground);
  S.selectedStateColor = (f, a, u) => S.resolveStateColor(S.selectedColorToken, f, a, u, f || Color.foreground);
  S.pressedStateColor = (f, a, u) => S.resolveStateColor(S.pressedColorToken, f, a, u, S.hoverStateColor(f, a, u));
  S.focusStateColor = function (f, a, u) {
    const role = String(S.focusColorToken || "").replace(/^\s+|\s+$/g, "").toLowerCase();
    if (role === "hover" || role === "hover-cursor" || role === "inherit") return S.hoverStateColor(f, a, u);
    return S.resolveStateColor(S.focusColorToken, f, a, u, S.hoverStateColor(f, a, u));
  };
  S.selectionStateColor = (f, a, u) => S.resolveStateColor(S.selectionColorToken, f, a, u, f || Color.foreground);

  S.normalFillFor = (f, a, u) => Util.alpha(S.normalStateColor(f, a, u), S.normalFillAlpha);
  S.hoverFillFor = (f, a, u) => Util.alpha(S.hoverStateColor(f, a, u), S.hoverFillAlpha);
  S.selectedFillFor = (f, a, u) => Util.alpha(S.selectedStateColor(f, a, u), S.selectedFillAlpha);
  S.pressedFillFor = (f, a, u) => Util.alpha(S.pressedStateColor(f, a, u), S.pressedFillAlpha);
  S.focusFillFor = (f, a, u) => Util.alpha(S.focusStateColor(f, a, u), S.focusFillAlpha);
  S.selectionFillFor = (f, a, u) => Util.alpha(S.selectionStateColor(f, a, u), S.selectionFillAlpha);
  S.normalBorderFor = (f, a, u) => Util.alpha(S.normalStateColor(f, a, u), S.normalBorderAlpha);
  S.hoverBorderFor = (f, a, u) => Util.alpha(S.hoverStateColor(f, a, u), S.hoverBorderAlpha);
  S.selectedBorderFor = (f, a, u) => Util.alpha(S.selectedStateColor(f, a, u), S.selectedBorderAlpha);
  S.focusBorderFor = (f, a, u) => Util.alpha(S.focusStateColor(f, a, u), S.focusBorderAlpha);

  S.controlFill = (focused, hot, f, a) => (focused ? S.focusFillFor(f, a) : hot ? S.hoverFillFor(f, a) : S.normalFillFor(f, a));
  S.controlBorder = (focused, hot, f, a) => (focused ? S.focusBorderFor(f, a) : hot ? S.hoverBorderFor(f, a) : S.normalBorderFor(f, a));
  S.controlBorderWidth = (focused, hot) => (focused ? S.focusBorderWidth : hot ? S.hoverBorderWidth : S.normalBorderWidth);

  const F = Color.foreground, A = Color.accent, Ur = Color.urgent;
  S.normalFill = S.normalFillFor(F, A, Ur);
  S.hoverFill = S.hoverFillFor(F, A, Ur);
  S.selectedFill = S.selectedFillFor(F, A, Ur);
  S.pressedFill = S.pressedFillFor(F, A, Ur);
  S.focusFillColor = S.focusFillFor(F, A, Ur);
  S.normalBorderColor = S.normalBorderFor(F, A, Ur);
  S.hoverBorderColor = S.hoverBorderFor(F, A, Ur);
  S.selectedBorderColor = S.selectedBorderFor(F, A, Ur);
  S.focusBorderColor = S.focusBorderFor(F, A, Ur);
  S.selectedAccentFill = Util.alpha(A, S.selectedFillAlpha);
  S.selectionFill = S.selectionFillFor(F, A, Ur);

  // spacing
  S.fontScale = Math.max(1 / 12, S.fontBaseSize / 12);
  S.effectiveSpacingScale = S.spacingScale * (S.spacingScaleWithFont ? S.fontScale : 1);
  S.spaceReal = (px) => { const n = Number(px); if (!isFinite(n) || n <= 0) return 0; return n * S.effectiveSpacingScale; };
  S.space = (px) => { const n = S.spaceReal(px); if (n <= 0) return 0; return Math.max(1, Math.round(n)); };
  S.spacingToken = (key, fallback) => { const n = Number(S.spacingOverrides[key]); return isFinite(n) && n >= 0 ? Math.round(n) : S.space(fallback); };
  const t = S.spacingToken;
  S.spacing = {
    scale: S.effectiveSpacingScale,
    hairline: S.space(1),
    xxs: t("xxs", 2), xs: t("xs", 3), sm: t("sm", 4), md: t("md", 6), lg: t("lg", 8),
    xl: t("xl", 10), xxl: t("xxl", 12), xxxl: t("xxxl", 14), huge: t("huge", 18),
    controlGap: t("control-gap", 8),
    controlPaddingX: t("control-padding-x", 10),
    controlPaddingY: t("control-padding-y", 6),
    inputPaddingY: t("input-padding-y", 7),
    controlHeight: t("control-height", 28),
    popupRowHeight: t("popup-row-height", 28),
    dropdownWidth: t("dropdown-width", 240),
    searchableDropdownWidth: t("searchable-dropdown-width", 260),
    numberFieldWidth: t("number-field-width", 120),
    searchablePopupMinHeight: t("searchable-popup-min-height", 220),
    rowGap: t("row-gap", 8),
    rowPaddingX: t("row-padding-x", 12),
    labelGap: t("label-gap", 4),
    panelGap: t("panel-gap", 14),
    panelPadding: t("panel-padding", 18),
    popupPadding: t("popup-padding", 14),
  };

  // typography
  S.fontPx = (mult) => Math.max(1, Math.round(S.fontBaseSize * mult));
  S.fontToken = (key, fallback) => { const n = Number(S.fontOverrides[key]); return isFinite(n) && n > 0 ? Math.round(n) : fallback; };
  S.barToken = (key, fallback) => {
    const n = Number(S.barOverrides[key]);
    let base = isFinite(n) && n > 0 ? n : fallback;
    if (S.barScaleWithFont) base *= S.fontScale;
    return Math.max(1, Math.round(base));
  };
  const font = {
    family: S.fontFamily,
    resolvedFamily: S.resolvedFontFamily,
    menuFamily: S.menuFontFamily,
    baseSize: S.fontBaseSize,
    caption: S.fontToken("caption", S.fontPx(0.833)),
    bodySmall: S.fontToken("body-small", S.fontPx(0.917)),
    body: S.fontToken("body", S.fontPx(1.0)),
    subtitle: S.fontToken("subtitle", S.fontPx(1.083)),
    title: S.fontToken("title", S.fontPx(1.167)),
    heading: S.fontToken("heading", S.fontPx(1.333)),
    display: S.fontToken("display", S.fontPx(2.0)),
    displayLarge: S.fontToken("display-large", S.fontPx(2.333)),
  };
  font.iconSmall = S.fontToken("icon-small", font.bodySmall);
  font.icon = S.fontToken("icon", font.title);
  font.iconLarge = S.fontToken("icon-large", S.fontPx(1.5));
  S.font = font;

  S.bar = {
    sizeHorizontal: S.barToken("size-horizontal", 26),
    sizeVertical: S.barToken("size-vertical", 28),
    notchHeight: (() => { const v = Number(S.barOverrides["notch-height"]); return isFinite(v) && v > 0 ? Math.round(v) : 0; })(),
    iconSlot: S.barToken("icon-slot", 27),
    iconCanvas: S.barToken("icon-canvas", 16),
    iconFont: S.barToken("icon-font", 13),
    statusSlot: S.barToken("status-slot", 21),
  };
  S.bar.iconSize = Math.min(S.bar.iconCanvas, S.barToken("icon-size", 12));

  S.heroIconSlot = Math.round((S.font.display * 7) / 6);
  S.heroTitleInset = (iconWidth) => S.space(14) + Math.max(0, S.heroIconSlot - iconWidth);
  S.duration = (ms) => (S.reduceMotion ? 0 : ms);
  S.easeOut = [0.23, 1.0, 0.32, 1.0, 1.0, 1.0];

  // ---------------------------------------------------------------- Border
  const B = {};
  const Border = B;
  B.flat = (c, width) => ({
    color: c || "transparent",
    widths: Geometry.parseWidthSpec(width, 0),
    gradient: { colors: [], angle: 0, enabled: false },
  });
  B.none = () => B.flat("transparent", 0);
  B.value = (section, key) => { const v = shellValues[section + "." + key]; return v === undefined || v === null ? "" : v; };
  B.valueOr = (section, keys) => {
    for (const k of keys) { const v = B.value(section, k); if (String(v).length > 0) return v; }
    return "";
  };
  B.resolveValueRef = (raw) => {
    let s = String(raw || "").replace(/^\s+|\s+$/g, "");
    const seen = {};
    while (s.match(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/) && !seen[s]) {
      seen[s] = true;
      const next = shellValues[s];
      if (next === undefined || next === null || String(next).length === 0) break;
      s = String(next).replace(/^\s+|\s+$/g, "");
    }
    return s;
  };
  B.alpha = (section, key, fallback) => {
    const raw = B.value(section, key);
    if (String(raw).length === 0) return fallback;
    const n = Number(raw);
    return isFinite(n) ? Geometry.clampAlpha(n) : fallback;
  };
  B.cssColor = function (c, opacity) {
    const a = opacity === undefined || opacity === null ? 1 : Geometry.clampAlpha(opacity);
    if (c && typeof c === "object" && c.r !== undefined) return rgba(c.r, c.g, c.b, (c.a === undefined ? 1 : c.a) * a);
    const s = String(c || "").replace(/^\s+|\s+$/g, "");
    const role = s.toLowerCase();
    if (role === "foreground" || role === "text") return B.cssColor(Color.foreground, a);
    if (role === "accent") return B.cssColor(Color.accent, a);
    if (role === "urgent") return B.cssColor(Color.urgent, a);
    if (role === "background") return B.cssColor(Color.background, a);
    if (role === "transparent") return "transparent";
    return Geometry.canonicalColor(s, a);
  };
  // String(raw) of a color in QML is QColor::name(): "#rrggbb" / "#aarrggbb".
  const str = (raw) => (raw && typeof raw === "object" ? qname(raw) : String(raw || ""));
  B.resolvedGradient = function (raw, fallbackColor, opacity) {
    const s = str(raw).replace(/^\s+|\s+$/g, "");
    if (s.length === 0) return { colors: [], angle: 0, enabled: false };
    const colors = [];
    let angle = 0;
    for (const part of s.split(/\s+/)) {
      if (part.match(/^-?\d+(?:\.\d+)?deg$/)) angle = Number(part.replace(/deg$/, ""));
      else colors.push(B.cssColor(part, opacity));
    }
    if (colors.length === 0) colors.push(B.cssColor(fallbackColor, opacity));
    return { colors, angle, enabled: colors.length > 1 };
  };
  B.sameColor = (a, b) => {
    const ca = qcolor(a), cb = qcolor(b);
    if (!ca || !cb) return String(a) === String(b);
    const r8 = (v) => Math.round(v * 255);
    return r8(ca.r) === r8(cb.r) && r8(ca.g) === r8(cb.g) && r8(ca.b) === r8(cb.b) && r8(ca.a) === r8(cb.a);
  };
  B.localOrSurfaceSpec = (section, token, localColor, defaultColor, fallbackWidth, alphaKey) => {
    if (!B.sameColor(localColor, defaultColor)) return B.flat(localColor, fallbackWidth);
    return B.surfaceSpec(section, token, localColor, fallbackWidth, alphaKey);
  };
  B.surfaceWidths = (section, token, fallbackWidth) => {
    const tk = token === "border";
    const base = B.valueOr(section, tk ? ["border-width"] : [token + "-width", "border-width"]);
    const widths = Geometry.parseWidthSpec(base, fallbackWidth);
    const side = (s) => B.valueOr(section, tk ? ["border-width-" + s] : [token + "-width-" + s, "border-width-" + s]);
    return Geometry.withSideOverrides(widths, side("top"), side("right"), side("bottom"), side("left"));
  };
  B.borderValue = function (raw, fallbackColor, opacity, legacyGradientRaw) {
    const fallback = B.cssColor(fallbackColor, opacity);
    const primaryRaw = String(raw || "").replace(/^\s+|\s+$/g, "");
    const primary = B.resolvedGradient(primaryRaw.length > 0 ? primaryRaw : fallbackColor, fallbackColor, opacity);
    const c = primary.colors.length > 0 ? primary.colors[0] : fallback;
    let gradient = primary.enabled ? primary : { colors: [], angle: 0, enabled: false };
    if (!gradient.enabled && String(legacyGradientRaw || "").replace(/^\s+|\s+$/g, "").length > 0) {
      const legacy = B.resolvedGradient(legacyGradientRaw, c, opacity);
      if (legacy.enabled) gradient = legacy;
    }
    return { color: c, gradient };
  };
  B.surfaceSpec = (section, token, fallbackColor, fallbackWidth, alphaKey) => {
    const opacity = B.alpha(section, alphaKey || token + "-alpha", 1.0);
    const legacyGradientRaw = B.valueOr(section, token === "border" ? ["border-gradient"] : [token + "-gradient", "border-gradient"]);
    const resolved = B.borderValue(B.resolveValueRef(B.value(section, token)), fallbackColor, opacity, legacyGradientRaw);
    return { color: resolved.color, widths: B.surfaceWidths(section, token, fallbackWidth), gradient: resolved.gradient };
  };
  B.hyprlandActiveSpec = (fallbackColor, fallbackWidth) => {
    let raw = B.value("hyprland", "active-border");
    let opacity = B.alpha("hyprland", "active-border-alpha", 1.0);
    if (String(raw).length === 0) {
      raw = B.value("notifications", "border");
      opacity = B.alpha("notifications", "border-alpha", opacity);
    }
    const resolved = B.borderValue(B.resolveValueRef(raw), fallbackColor, opacity, "");
    return { color: resolved.color, widths: Geometry.parseWidthSpec(B.value("hyprland", "active-border-width"), fallbackWidth), gradient: resolved.gradient };
  };
  B.controlPrefix = (state) => (state === "hover" || state === "hot" ? "hover-cursor" : state || "normal");
  B.controlColor = (prefix, f, a, u) => {
    if (prefix === "focus") return S.focusStateColor(f, a, u);
    if (prefix === "hover-cursor") return S.hoverStateColor(f, a, u);
    if (prefix === "selected") return S.selectedStateColor(f, a, u);
    return S.normalStateColor(f, a, u);
  };
  B.controlAlpha = (prefix) => (prefix === "focus" ? S.focusBorderAlpha : prefix === "hover-cursor" ? S.hoverBorderAlpha : prefix === "selected" ? S.selectedBorderAlpha : S.normalBorderAlpha);
  B.controlFallbackWidth = (prefix) => (prefix === "focus" ? S.focusBorderWidth : prefix === "hover-cursor" ? S.hoverBorderWidth : prefix === "selected" ? S.selectedBorderWidth : S.normalBorderWidth);
  B.controlWidths = (state) => {
    const prefix = B.controlPrefix(state);
    const widths = Geometry.parseWidthSpec(S.styleOverrides[prefix + "-border-width"], B.controlFallbackWidth(prefix));
    const o = (s) => S.styleOverrides[prefix + "-border-width-" + s];
    return Geometry.withSideOverrides(widths, o("top"), o("right"), o("bottom"), o("left"));
  };
  B.controlHasWidth = (state) => Geometry.maxWidth(B.controlWidths(state)) > 0;
  B.controlSpec = (state, f, a, u) => {
    const prefix = B.controlPrefix(state);
    const resolved = B.borderValue(S.styleOverrides[prefix + "-border"], B.controlColor(prefix, f, a, u), B.controlAlpha(prefix), S.styleOverrides[prefix + "-border-gradient"]);
    return { color: resolved.color, widths: B.controlWidths(prefix), gradient: resolved.gradient };
  };
  B.withWidth = (spec, width) => (spec ? { color: spec.color, gradient: spec.gradient, widths: Geometry.parseWidthSpec(width, 0) } : B.flat("transparent", 0));
  B.isNone = (spec) => !spec || Geometry.maxWidth(spec.widths) <= 0;
  B.needsOverlay = Geometry.needsOverlay;
  B.canUseNative = Geometry.canUseNative;
  B.top = (spec) => (spec && spec.widths ? spec.widths.top : 0);
  B.right = (spec) => (spec && spec.widths ? spec.widths.right : 0);
  B.bottom = (spec) => (spec && spec.widths ? spec.widths.bottom : 0);
  B.left = (spec) => (spec && spec.widths ? spec.widths.left : 0);
  B.uniformWidth = (spec) => (spec && spec.widths ? spec.widths.top : 0);
  B.color = (spec) => (spec ? spec.color : "transparent");

  return { Color, Style, Border, Util, theme, knobs };
}

export { Util, darker };
