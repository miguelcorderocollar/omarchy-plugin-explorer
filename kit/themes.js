// Other themes' data, for mockups that show themes other than the active one
// (Omatinta's target themes, a theme picker). Not part of the QML kit: a real
// app reads the same files itself, so each helper names its source.
//
//   themeIds()            every installed theme id (user themes shadow system ones)
//   themeInfo(id)         { id, title, mode, light, source, palette, preview, wallpapers }
//   paletteOf(id)         colors.toml resolved like Commons/Color.qml:
//                         { background, foreground, accent, urgent, warning, muted,
//                           …every named key (blue, red, color0…) } as "#rrggbb"
//   wallpaperOf(id, i)    URL of the i-th wallpaper thumbnail (wraps around), or null
//
// Images come from scripts/gen-theme-assets.py (assets/themes/<id>/, or
// assets/local/themes/<id>/ for this machine; 320 px wide, wallpapers cropped
// 16:9); colors from kit/generated/(local/)themes.js via kit/data.js.
import { THEMES as THEME_DATA, THEME_ASSETS as ASSETS } from "./data.js";
import { loadColors } from "./tokens.js";

const ROOT = new URL("../", import.meta.url);
const url = (rel) => (rel ? new URL(rel, ROOT).href : null);
const BY_ID = new Map(THEME_DATA.themes.map((t) => [t.id, t]));
const PALETTES = new Map();

export const themeIds = () => THEME_DATA.themes.map((t) => t.id);

// QML: parse ~/.config/omarchy/themes/<id>/colors.toml (else
// $OMARCHY_PATH/themes/<id>/colors.toml) with the fallbacks of Color.qml.
export function paletteOf(id) {
  if (!PALETTES.has(id)) {
    const { named, ...roles } = loadColors(BY_ID.get(id)?.colorsToml || "");
    PALETTES.set(id, Object.freeze({ ...named, ...roles }));
  }
  return PALETTES.get(id);
}

// QML: the theme folder's preview.png and backgrounds/* (sorted by name).
export function themeInfo(id) {
  const t = BY_ID.get(id);
  const a = ASSETS[id] || { preview: null, wallpapers: [] };
  return {
    id,
    title: t?.title || id,
    mode: t?.mode || "dark",
    light: t?.mode === "light",
    source: t?.source || "missing",
    palette: paletteOf(id),
    preview: url(a.preview),
    wallpapers: a.wallpapers.map((w) => ({ name: w.name, file: w.file, url: url(w.src) })),
  };
}

export function wallpaperOf(id, index = 0) {
  const w = ASSETS[id]?.wallpapers || [];
  return w.length ? url(w[((index % w.length) + w.length) % w.length].src) : null;
}
