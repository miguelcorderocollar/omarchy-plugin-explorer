// Page shell shared by gallery.html and workbench.html: theme + knob state
// (URL-backed), token creation, and the explorer toolbar. The toolbar is
// explorer chrome, not kit; it uses plain HTML so it never looks like a mockup.
import THEMES from "./generated/themes.js";
import { createTokens } from "./tokens.js";
import { renderWith } from "./core.js";

export { THEMES };
export const themeById = (id) => THEMES.themes.find((t) => t.id === id);

// Knobs a page can set. `radius` simulates Hyprland decoration:rounding,
// `base` the shell font base-size (blank = theme/user shell.toml), `gaps`
// Hyprland gaps_out.
export function readKnobs(search = location.search) {
  const q = new URLSearchParams(search);
  const m = THEMES.machine || {};
  const num = (k, d) => (q.has(k) && q.get(k) !== "" ? Number(q.get(k)) : d);
  return {
    theme: q.get("theme") || m.currentTheme || THEMES.themes[0].id,
    radius: num("radius", m.hyprland?.rounding ?? 0),
    base: q.has("base") ? q.get("base") : "",
    gaps: num("gaps", m.hyprland?.gapsOut ?? 10),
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
  const q = new URLSearchParams(location.search);
  const set = (k, v, d) => (v === d || v === "" || v === undefined ? q.delete(k) : q.set(k, String(v)));
  set("theme", knobs.theme, null);
  set("radius", knobs.radius, null);
  set("base", knobs.base, "");
  set("gaps", knobs.gaps, null);
  set("user", knobs.user ? "" : "0", "");
  set("motion", knobs.motion ? "" : "0", "");
  for (const [k, v] of Object.entries(extra)) set(k, v, "");
  history.replaceState(null, "", "?" + q.toString());
}

export function tokensFor(knobs, themeId = knobs.theme) {
  const theme = themeById(themeId) || THEMES.themes[0];
  return createTokens(theme, {
    cornerRadius: knobs.radius,
    gapsOut: knobs.gaps,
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
  for (const r of [0, 2, 4, 6, 8, 10, 12, 16]) radius.appendChild(new Option(`${r}px`, String(r)));
  if (![...radius.options].some((o) => o.value === String(knobs.radius))) radius.appendChild(new Option(`${knobs.radius}px`, String(knobs.radius)));
  radius.value = String(knobs.radius);
  radius.onchange = () => onChange({ ...knobs, radius: Number(radius.value) });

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
