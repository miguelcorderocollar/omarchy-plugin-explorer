// Page shell shared by gallery.html and workbench.html: theme + knob state
// (URL-backed), token creation, and the explorer toolbar. The toolbar is
// explorer chrome, not kit; it uses plain HTML so it never looks like a mockup.
import { THEMES } from "./data.js";
import { createTokens } from "./tokens.js";
import { renderWith } from "./core.js";

export { THEMES };
export const themeById = (id) => THEMES.themes.find((t) => t.id === id);

// ---------------------------------------------------------------- URL state
// Pages read and write their query through here, so they also work where the
// URL can't change (a bundled page in a sandboxed iframe, scripts/bundle.py).
// State lives in memory, seeded in order from window.OPE_DEFAULTS (a query
// string), the hash (a named view from window.OPE_VIEWS, or a query-shaped
// hash), then the query string. Writes go back to the URL when the browser
// allows it: the query string normally; in a bundle (window.OPE_BUNDLE) the
// best-matching named view as `#name`, since only a plain hash survives there.
function seed() {
  const q = new URLSearchParams(globalThis.OPE_DEFAULTS || "");
  const merge = (src) => { for (const [k, v] of new URLSearchParams(src)) q.set(k, v); };
  let hash = "";
  try { hash = decodeURIComponent(location.hash.slice(1)); } catch { hash = location.hash.slice(1); }
  if (hash) merge(globalThis.OPE_VIEWS?.[hash] ?? (hash.includes("=") ? hash : ""));
  merge(location.search);
  return q;
}
let STATE = seed();
export const urlState = () => new URLSearchParams(STATE);
export function reseedUrlState() { STATE = seed(); }
// The named view (window.OPE_VIEWS) that matches the state most specifically.
export function viewNameFor(q = STATE) {
  let best = null, bestKeys = -1;
  for (const [name, view] of Object.entries(globalThis.OPE_VIEWS || {})) {
    const v = new URLSearchParams(view);
    const keys = [...v.keys()];
    const ok = keys.every((k) => (q.get(k) ?? (k === "view" ? "single" : "")) === v.get(k)) && (v.get("view") ?? "single") === (q.get("view") || "single");
    if (ok && keys.length > bestKeys) { best = name; bestKeys = keys.length; }
  }
  return best;
}
export function writeUrlState(q) {
  STATE = new URLSearchParams(q);
  try {
    if (globalThis.OPE_BUNDLE) {
      const name = viewNameFor(STATE);
      history.replaceState(null, "", name ? "#" + name : location.pathname);
    } else {
      const s = STATE.toString();
      history.replaceState(null, "", (s ? "?" + s : location.pathname) + location.hash);
    }
  } catch { /* sandboxed iframe: keep the state in memory only */ }
}

// ---------------------------------------------------------------- Hyprland
// The Hyprland options the shell mirrors (decoration:rounding ->
// Style.cornerRadius, general:gaps_out -> Style.gapsOut) and the ones the
// window frame needs (rounding_power, border_size), as Hyprland would have
// them with `themeId` active: scripts/gen-tokens.py records Omarchy's load
// order as machine.hyprland.layers (defaults, the theme's slot, the user's
// ~/.config/hypr files, toggles); later layers win. `from` names the layer
// each value came from.
const HYPRLAND_BUILTIN = { rounding: 0, roundingPower: 2, gapsOut: 20, borderSize: 1 };
const FALLBACK_LAYERS = [{ name: "Omarchy defaults", values: { rounding: 0, gapsOut: 10, borderSize: 2 } }, { theme: true }];
export function hyprlandOf(themeId, layers = THEMES.machine?.hyprland?.layers || FALLBACK_LAYERS) {
  const theme = themeById(themeId);
  const out = { ...HYPRLAND_BUILTIN, from: {} };
  for (const layer of layers) {
    const values = layer.theme ? theme?.hyprland || {} : layer.values || {};
    const name = layer.theme ? `${themeId} ${values.file || "theme"}` : layer.name;
    for (const k of Object.keys(HYPRLAND_BUILTIN)) if (typeof values[k] === "number") { out[k] = values[k]; out.from[k] = name; }
  }
  return out;
}

// Knobs a page can set. `radius` overrides Hyprland decoration:rounding and
// `gaps` general:gaps_out; left out (or "theme") they resolve per theme via
// hyprlandOf, so a matrix shows each theme's own corners. `base` is the
// shell font base-size (blank = theme/user shell.toml).
export function readKnobs(search = urlState()) {
  const q = new URLSearchParams(search);
  const m = THEMES.machine || {};
  const num = (k, d) => (q.has(k) && q.get(k) !== "" && q.get(k) !== "theme" && isFinite(Number(q.get(k))) ? Number(q.get(k)) : d);
  return {
    theme: q.get("theme") || m.currentTheme || m.defaultTheme || THEMES.themes[0].id,
    radius: num("radius", null),
    base: q.has("base") ? q.get("base") : "",
    gaps: num("gaps", null),
    // `user=0` ignores ~/.config/omarchy/shell.toml (the QML fidelity
    // harness renders without it).
    user: q.get("user") !== "0",
    motion: q.get("motion") !== "0",
    // capture=1: no explorer chrome, neutral backdrop (for sharing);
    // capture=key: magenta backdrop and no margin (fidelity.py crops on it).
    capture: q.get("capture") === "1" || q.get("capture") === "key",
    captureKey: q.get("capture") === "key",
  };
}

export function writeKnobs(knobs, extra = {}) {
  const q = urlState();
  const set = (k, v, d) => (v === d || v === "" || v === undefined ? q.delete(k) : q.set(k, String(v)));
  set("theme", knobs.theme, null);
  set("radius", knobs.radius ?? "", "");
  set("base", knobs.base, "");
  set("gaps", knobs.gaps ?? "", "");
  set("user", knobs.user ? "" : "0", "");
  set("motion", knobs.motion ? "" : "0", "");
  for (const [k, v] of Object.entries(extra)) set(k, v, "");
  writeUrlState(q);
}

export function tokensFor(knobs, themeId = knobs.theme) {
  const theme = themeById(themeId) || THEMES.themes[0];
  const hypr = hyprlandOf(theme.id);
  return createTokens(theme, {
    cornerRadius: knobs.radius ?? hypr.rounding,
    gapsOut: knobs.gaps ?? hypr.gapsOut,
    // Explorer-only: Hyprland draws the window frame, not QML (FloatingWindow).
    hyprland: { ...hypr, rounding: knobs.radius ?? hypr.rounding, gapsOut: knobs.gaps ?? hypr.gapsOut },
    baseSize: knobs.base === "" ? undefined : Number(knobs.base),
    userShellToml: knobs.user ? THEMES.machine?.userShellToml || "" : "",
    fontFamily: THEMES.machine?.fontFamily,
    reduceMotion: !knobs.motion,
  });
}

// Renders `fn` under the theme's tokens into a `.qs-root` element.
export function themed(tokens, fn, { className = "", background = true } = {}) {
  const root = document.createElement("div");
  root.className = "qs-root " + className;
  if (tokens.Style.reduceMotion) root.classList.add("qs-reduce-motion");
  const fam = THEMES.machine?.fontFamily;
  if (fam) root.style.setProperty("--qs-font", `"${fam}", "JetBrainsMono Nerd Font", monospace`);
  root.style.color = cssOf(tokens.Color.foreground);
  if (background) root.style.background = cssOf(tokens.Color.background);
  const node = renderWith(tokens, fn);
  if (node) root.appendChild(node);
  return root;
}

function cssOf(c) {
  const to8 = (f) => Math.round(f * 255);
  return `rgba(${to8(c.r)}, ${to8(c.g)}, ${to8(c.b)}, ${c.a})`;
}

// Explorer toolbar: theme, radius, base size, motion, plus page-specific
// controls (`extra` nodes). Calls onChange(knobs) on every edit.
export function toolbar(knobs, onChange, extra = []) {
  const bar = document.createElement("header");
  bar.className = "ope-toolbar";
  const field = (label, control) => {
    const l = document.createElement("label");
    l.append(label, control);
    return l;
  };
  const select = document.createElement("select");
  const groups = { user: "Your themes", system: "Omarchy themes" };
  for (const src of ["user", "system"]) {
    const g = document.createElement("optgroup");
    g.label = groups[src];
    for (const t of THEMES.themes.filter((t) => t.source === src)) {
      const o = new Option(`${t.title}${t.mode === "light" ? " (light)" : ""}`, t.id);
      g.appendChild(o);
    }
    if (g.children.length) select.appendChild(g);
  }
  select.value = knobs.theme;
  select.onchange = () => onChange({ ...knobs, theme: select.value });

  const radius = document.createElement("select");
  const own = hyprlandOf(knobs.theme);
  radius.appendChild(new Option(`theme (${own.rounding}px)`, ""));
  radius.title = `Per theme: decoration:rounding from ${own.from.rounding || "Hyprland's default"}` + (own.roundingPower !== 2 ? `, rounding_power ${own.roundingPower}` : "");
  for (const r of [0, 2, 4, 6, 8, 10, 12, 16]) radius.appendChild(new Option(`${r}px`, String(r)));
  if (knobs.radius !== null && ![...radius.options].some((o) => o.value === String(knobs.radius))) radius.appendChild(new Option(`${knobs.radius}px`, String(knobs.radius)));
  radius.value = knobs.radius === null ? "" : String(knobs.radius);
  radius.onchange = () => onChange({ ...knobs, radius: radius.value === "" ? null : Number(radius.value) });

  const base = document.createElement("select");
  base.appendChild(new Option("theme / shell.toml", ""));
  for (const b of [9, 10, 11, 12, 13, 14, 16]) base.appendChild(new Option(`${b}px`, String(b)));
  base.value = knobs.base;
  base.onchange = () => onChange({ ...knobs, base: base.value });

  const user = document.createElement("input");
  user.type = "checkbox";
  user.checked = knobs.user;
  user.title = "Apply ~/.config/omarchy/shell.toml (" + (THEMES.machine?.userShellToml || "none").replace(/\n/g, " ") + ")";
  user.onchange = () => onChange({ ...knobs, user: user.checked });

  const motion = document.createElement("input");
  motion.type = "checkbox";
  motion.checked = knobs.motion;
  motion.onchange = () => onChange({ ...knobs, motion: motion.checked });

  bar.append(field("Theme", select), field("Hyprland rounding", radius), field("Font base", base), field("User shell.toml", user), field("Motion", motion), ...extra);
  return bar;
}
