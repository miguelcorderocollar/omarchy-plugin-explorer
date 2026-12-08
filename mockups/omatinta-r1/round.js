// Omatinta redesign, round 1: three layout directions for the Generate view.
// Same features and demo data as omatinta-baseline; only layout and the way
// each input is presented change. Theme cards use each theme's own
// preview.png and colors.toml (data, like Omatinta's ColorSwatch).
import {
  Color, Style, Border, px, el, item, surface, cssColor, lineHeight,
  Item, Text, Row, Column, RowLayout, ColumnLayout, Flow, Grid, ScrollView, Image, Rectangle,
} from "../../kit/core.js";
import {
  Button, PanelActionButton, PanelSectionHeader, PanelSeparator, PanelToolTip, CursorSurface,
  Dropdown, ButtonGroup,
} from "../../kit/controls.js";
import { darker, rgba, color as qcolor } from "../../kit/qt.js";
import THEME_DATA from "../../kit/generated/themes.js";

const asset = (name) => new URL(`./assets/${name}`, import.meta.url).href;
const THEMES = ["ethereal", "tokyo-night", "rose-pine", "catppuccin-latte", "nord", "gruvbox", "kanagawa", "everforest", "hackerman"];
const TITLES = Object.fromEntries(THEME_DATA.themes.map((t) => [t.id, t.title]));
const titleOf = (id) => TITLES[id] || id;

// colors.toml of a target theme -> { background, foreground, accent, … }.
const PALETTES = {};
function paletteOf(id) {
  if (PALETTES[id]) return PALETTES[id];
  const raw = THEME_DATA.themes.find((t) => t.id === id)?.colorsToml || "";
  const out = {};
  raw.replace(/^(\w+)\s*=\s*"(#[0-9a-fA-F]{6})"/gm, (_, k, v) => { out[k] = v; return ""; });
  return (PALETTES[id] = out);
}
const swatchKeys = ["background", "foreground", "accent", "blue", "red"];

// Omatinta's wrappers (views/ActionButton.qml, views/IconAction.qml).
const controlSize = () => Math.max(Style.spacing.controlHeight, Style.font.body + Style.spacing.controlPaddingY * 2 + 2);
const ActionButton = (p) => Button({ focusable: true, bordered: true, iconSize: p.fontSize ?? Style.font.body, height: controlSize(), opacity: p.enabled === false ? 0.4 : 1, ...p });
const IconAction = (p) => PanelActionButton({ focusable: true, bordered: true, size: controlSize(), opacity: p.enabled === false ? 0.4 : 1, ...p });
const fg = () => Color.menu.text;
const dim = () => darker(Color.menu.text, 1.4);
const Caption = (text, p = {}) => Text({ text, color: Color.muted, font: { pixelSize: Style.font.caption }, ...p });
const Section = (title, children, trailing) => Column({ width: "fill", spacing: Style.spacing.sm, children: [
  RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [PanelSectionHeader({ text: title, foreground: fg(), Layout: { fillWidth: true } }), trailing] }),
  ...[].concat(children),
] });
const VSeparator = () => {
  const c = qcolor(fg());
  return Rectangle({ width: 1, color: rgba(c.r, c.g, c.b, 0.12), Layout: { fillHeight: true } });
};

// ---------------------------------------------------------------- pieces

function Header({ state, set }) {
  return RowLayout({ width: "fill", spacing: Style.spacing.md, children: [
    Text({ text: "Omatinta", color: fg(), font: { pixelSize: Style.font.title, bold: true } }),
    ButtonGroup({ foreground: fg(), background: Color.menu.background, value: state.mode, options: [{ value: "generate", label: "Generate" }, { value: "upscale", label: "Upscale", tooltip: "Enable upscaling in Settings" }], onChanged: (v) => set({ mode: v }) }),
    Item({ Layout: { fillWidth: true } }),
    IconAction({ iconText: "󰋚", tooltipText: "History · Ctrl+H" }),
    IconAction({ iconText: "󰒓", tooltipText: "Settings · Ctrl+," }),
  ] });
}

function PaletteStrip(id, size = Style.space(10)) {
  const pal = paletteOf(id);
  return Row({ spacing: 0, children: swatchKeys.map((k) => Rectangle({ width: size, height: size, color: pal[k] || pal.foreground || "#808080" })) });
}

function Thumb(src, w, h, { selected = false, crop = true, onClicked, tooltip, badge, children } = {}) {
  return CursorSurface({ width: w, height: h, foreground: fg(), bordered: true, current: selected, kitHoverCursor: true, onClicked, children: [
    Image({ source: src, fillMode: crop ? Image.PreserveAspectCrop : Image.PreserveAspectFit, anchors: { fill: true, margins: Style.space(2) } }),
    badge,
    children,
    tooltip ? PanelToolTip({ text: tooltip }) : null,
  ] });
}

function Badge(glyph) {
  return Rectangle({ width: Style.space(18), height: Style.space(18), radius: Style.space(9), color: Color.accent, anchors: { right: true, margins: Style.space(4) } },
    Text({ text: glyph, color: Color.menu.background, font: { bold: true, pixelSize: Style.font.caption }, anchors: { centerIn: true } }));
}

function AddTile(w, h, label, tooltip) {
  return CursorSurface({ width: w, height: h, foreground: fg(), bordered: true, kitHoverCursor: true, children: [
    Column({ anchors: { centerIn: true }, spacing: Style.space(2), children: [
      Text({ text: "󰐕", color: dim(), font: { pixelSize: Style.font.icon }, horizontalAlignment: Text.AlignHCenter, width: "fill" }),
      label ? Caption(label, { horizontalAlignment: Text.AlignHCenter, width: "fill" }) : null,
    ] }),
    tooltip ? PanelToolTip({ text: tooltip }) : null,
  ] });
}

function SourceTray({ state, set }, w = Style.space(96), h = Style.space(54)) {
  return Flow({ width: "fill", spacing: Style.spacing.sm, children: [
    ...state.sources.map((s, i) => Thumb(asset(s), w, h, { tooltip: "~/Pictures/" + s, badge: state.sources.length > 1 ? Badge(String(i + 1)) : null })),
    AddTile(w, h, "Add", "Choose images, drop files, or paste a path · Ctrl+O"),
  ] });
}

function RefTiles({ state, set }, w = Style.space(96), h = Style.space(54)) {
  return Flow({ width: "fill", spacing: Style.spacing.sm, children: [
    ...state.refs.map((r) => {
      const picked = state.picked.includes(r);
      return Thumb(asset(r), w, h, { selected: picked, badge: picked ? Badge("✓") : null,
        onClicked: () => set({ picked: picked ? state.picked.filter((x) => x !== r) : [...state.picked, r] }) });
    }),
    AddTile(w, h, "Custom", "Add a custom reference image"),
  ] });
}

// PromptInput.qml (QQC TextArea; not in the kit).
function PromptInput({ state }, lines = 4) {
  const f = fg(), accent = Color.accent;
  const area = el("textarea", "qs-input", {
    fontSize: px(Style.font.body), lineHeight: px(lineHeight(Style.font.body)), color: cssColor(f),
    padding: `${Style.spacing.inputPaddingY}px ${Style.spacing.controlPaddingX}px`, height: "100%",
    "--qs-selection": cssColor(accent), "--qs-placeholder": cssColor(darker(f, 1.6)),
  });
  area.value = state.prompt;
  area.placeholder = "Describe the recolor…";
  area.spellcheck = false;
  area.addEventListener("input", () => { state.prompt = area.value; });
  const box = surface("div", "qs-item qs-focw", {
    rest: { fill: Style.controlFill(false, false, f, accent), border: Border.controlSpec("normal", f, accent) },
    hover: { fill: Style.controlFill(false, true, f, accent), border: Border.controlSpec("normal", f, accent) },
    focus: { fill: Style.controlFill(true, true, f, accent), border: Border.controlSpec("focus", f, accent) },
    radius: Style.cornerRadius,
  }, item(area, { anchors: { fill: true } }));
  box.style.height = px(Math.ceil(1.32 * Style.font.body * lines) + Style.spacing.inputPaddingY * 2);
  return item(box, { width: "fill" });
}

// A target theme as a selectable row: its own desktop preview, name and palette.
function ThemeRow({ state, set }, id) {
  const selected = state.targets.includes(id);
  const toggle = () => set({ targets: selected ? state.targets.filter((t) => t !== id) : [...state.targets, id] });
  const h = Style.space(40);
  return CursorSurface({ width: "fill", height: h, foreground: fg(), current: selected, kitHoverCursor: true, onClicked: toggle, children: [
    RowLayout({ anchors: { fill: true, leftMargin: Style.space(4), rightMargin: Style.spacing.sm }, spacing: Style.spacing.sm, children: [
      Item({ width: Style.space(56), height: Style.space(32) }, Image({ source: asset(`theme-${id}.jpg`), fillMode: Image.PreserveAspectCrop, anchors: { fill: true } })),
      Column({ Layout: { fillWidth: true }, spacing: 0, children: [
        Text({ text: titleOf(id), color: fg(), font: { pixelSize: Style.font.body, bold: selected }, elide: Text.ElideRight, width: "fill" }),
        Caption(selected ? `${state.picked.length} references` : "3 wallpapers"),
      ] }),
      PaletteStrip(id, Style.space(8)),
      Text({ text: selected ? "󰄵" : "󰄱", color: selected ? Color.accent : dim(), font: { pixelSize: Style.font.icon } }),
    ] }),
  ] });
}

// A target theme as a compact chip: palette + name + remove.
function ThemeChip({ state, set }, id) {
  return CursorSurface({ height: controlSize(), foreground: fg(), bordered: true, current: state.focusTheme === id, kitHoverCursor: true,
    onClicked: () => set({ focusTheme: id }), children: [
      RowLayout({ anchors: { fill: true, leftMargin: Style.spacing.sm, rightMargin: Style.space(4) }, spacing: Style.spacing.sm, children: [
        PaletteStrip(id, Style.space(8)),
        Text({ text: titleOf(id), color: fg(), font: { pixelSize: Style.font.body, bold: state.focusTheme === id } }),
        PanelActionButton({ iconText: "×", size: Style.space(18), fontSize: Style.font.body, tooltipText: "Remove " + titleOf(id),
          onClicked: (e) => { e?.stopPropagation?.(); set({ targets: state.targets.filter((t) => t !== id) }); } }),
      ] }),
    ] });
}

// One planned output: source × theme, with its job status.
function OutputCell({ state, set }, source, theme, w, h) {
  const key = `${source}|${theme}`;
  const status = state.outputs[key] || "planned";
  const current = state.current === key;
  const pal = paletteOf(theme);
  const body = status === "done"
    ? Image({ source: asset(state.result), fillMode: Image.PreserveAspectCrop, anchors: { fill: true, margins: Style.space(2) } })
    : Item({ anchors: { fill: true, margins: Style.space(2) } }, [
        Rectangle({ color: pal.background || Color.menu.background, anchors: { fill: true }, opacity: 0.85 }),
        Column({ anchors: { centerIn: true }, spacing: Style.space(4), children: [
          Text({ text: status === "running" ? "󰔟" : "󰐊", color: pal.accent || Color.accent, font: { pixelSize: Style.font.icon }, horizontalAlignment: Text.AlignHCenter, width: "fill", className: status === "running" ? "qs-spin" : "" }),
          Text({ text: status === "running" ? "Generating…" : "Planned", color: pal.foreground || fg(), font: { pixelSize: Style.font.caption }, horizontalAlignment: Text.AlignHCenter, width: "fill" }),
        ] }),
      ]);
  return CursorSurface({ width: w, height: h, foreground: fg(), bordered: true, current, kitHoverCursor: true, onClicked: () => set({ current: key }),
    children: [body, PanelToolTip({ text: `${source} → ${titleOf(theme)} · ${status}` })] });
}

function ResultActions({ state }, { compact = false } = {}) {
  const theme = (state.current || "").split("|")[1] || state.targets[0];
  return RowLayout({ width: "fill", spacing: Style.spacing.controlGap, children: [
    ActionButton({ text: "Save to " + titleOf(theme), iconText: "󰋩", tooltipText: "Add to the theme's backgrounds" }),
    ActionButton({ text: "Save as…", tooltipText: "Export a copy · Ctrl+S" }),
    Item({ Layout: { fillWidth: true } }),
    compact ? null : Caption("$0.04"),
    IconAction({ iconText: "󰉋", tooltipText: "Open saved folder" }),
    IconAction({ iconText: "󰁌", tooltipText: "Full size · Space" }),
  ] });
}

function Footer({ state }) {
  const n = state.sources.length * state.targets.length;
  const summary = n ? `${state.sources.length} source${state.sources.length === 1 ? "" : "s"} × ${state.targets.length} theme${state.targets.length === 1 ? "" : "s"} · ≈ $${(n * 0.04).toFixed(2)}` : "Add a source and a theme";
  return RowLayout({ width: "fill", spacing: Style.spacing.controlGap, children: [
    Caption(summary, { Layout: { fillWidth: true } }),
    ActionButton({ text: "Clear", tooltipText: "Clear selection · Ctrl+Delete" }),
    ActionButton({ text: n ? `Generate ${n} output${n === 1 ? "" : "s"}` : "Generate", iconText: "󰑓", selected: n > 0, enabled: n > 0, tooltipText: "Send to provider · Alt+G" }),
  ] });
}

function Shell(ctx, body) {
  const pad = Style.spacing.panelPadding;
  return ColumnLayout({ anchors: { fill: true, margins: pad }, spacing: Style.spacing.md,
    style: { height: `calc(100% - ${2 * pad}px)`, width: `calc(100% - ${2 * pad}px)` }, children: [
      Header(ctx),
      PanelSeparator({ Layout: { fillWidth: true }, foreground: fg() }),
      body,
      PanelSeparator({ Layout: { fillWidth: true }, foreground: fg() }),
      Footer(ctx),
    ] });
}

// ---------------------------------------------------------------- A · studio

function StudioView(ctx) {
  const { state, set, frame } = ctx;
  const pad = Style.spacing.panelPadding;
  const leftW = Math.round(Math.min(360, frame.width * 0.4));
  const rightW = frame.width - 2 * pad - leftW - 2 * Style.spacing.lg - 1;
  const heroH = Math.round(rightW * 9 / 16);
  const cells = state.sources.flatMap((s) => state.targets.map((t) => [s, t]));
  const cellW = Math.floor((rightW - 3 * Style.spacing.sm) / 4);
  const focus = state.targets.includes(state.focusTheme) ? state.focusTheme : state.targets[0];
  return Shell(ctx, RowLayout({ Layout: { fillWidth: true, fillHeight: true }, spacing: Style.spacing.lg, children: [
    ScrollView({ Layout: { preferredWidth: leftW, fillHeight: true }, children: Column({ width: "fill", spacing: Style.spacing.lg, children: [
      Section("SOURCES", SourceTray(ctx, Style.space(80), Style.space(45))),
      Section("THEMES", Column({ width: "fill", spacing: Style.space(2), children: THEMES.slice(0, 6).map((id) => ThemeRow(ctx, id)) }),
        Caption(`${state.targets.length} selected`)),
      Section("STYLE REFERENCES", [
        state.targets.length > 1 ? ButtonGroup({ foreground: fg(), background: Color.menu.background, value: focus, options: state.targets.map((t) => ({ value: t, label: titleOf(t) })), onChanged: (v) => set({ focusTheme: v }) }) : null,
        RefTiles(ctx, Style.space(80), Style.space(45)),
      ], Caption(`${state.picked.length}/13`)),
      Section("PROMPT", PromptInput(ctx, 5)),
    ] }) }),
    VSeparator(),
    ColumnLayout({ Layout: { fillWidth: true, fillHeight: true, alignment: "top" }, spacing: Style.spacing.md, children: [
      Section("RESULT", Thumb(asset(state.result), rightW, heroH, { crop: false, tooltip: "Click to enlarge" }),
        Caption("glaze_2 · " + titleOf(state.targets[0]))),
      ResultActions(ctx),
      Section(`BATCH · ${cells.length}`, Flow({ width: "fill", spacing: Style.spacing.sm, children: cells.map(([s, t]) => Column({ spacing: Style.space(4), children: [
        OutputCell(ctx, s, t, cellW, Math.round(cellW * 9 / 16)),
        Caption(titleOf(t), { width: cellW, elide: Text.ElideRight }),
      ] })) })),
      Item({ Layout: { fillHeight: true } }),
    ] }),
  ] }));
}

// ---------------------------------------------------------------- B · result first

function ResultFirstView(ctx) {
  const { state, set, frame } = ctx;
  const pad = Style.spacing.panelPadding;
  const fullW = frame.width - 2 * pad;
  const heroH = Math.min(Math.round(fullW * 9 / 16), Math.round(frame.height * 0.4));
  const labelW = Style.space(110);
  const field = (label, content, hint) => RowLayout({ width: "fill", spacing: Style.spacing.md, children: [
    Column({ Layout: { preferredWidth: labelW, alignment: "top" }, spacing: Style.space(2), children: [
      PanelSectionHeader({ text: label, foreground: fg() }),
      hint ? Caption(hint) : null,
    ] }),
    Item({ Layout: { fillWidth: true } }, content),
  ] });
  return Shell(ctx, ScrollView({ Layout: { fillWidth: true, fillHeight: true }, children: Column({ width: "fill", spacing: Style.spacing.lg, children: [
    Thumb(asset(state.result), fullW, heroH, { crop: false, tooltip: "Click to enlarge" }),
    RowLayout({ width: "fill", spacing: Style.spacing.controlGap, children: [
      IconAction({ iconText: "󰅁", tooltipText: "Previous output" }),
      Text({ text: `glaze_2 · ${titleOf(state.targets[0])}`, color: fg(), font: { pixelSize: Style.font.body, bold: true } }),
      Caption(`1 of ${state.sources.length * state.targets.length}`),
      IconAction({ iconText: "󰅂", tooltipText: "Next output" }),
      Item({ Layout: { fillWidth: true } }),
      ActionButton({ text: "Save to " + titleOf(state.targets[0]), iconText: "󰋩" }),
      ActionButton({ text: "Save as…" }),
      IconAction({ iconText: "󰉋", tooltipText: "Open saved folder" }),
      IconAction({ iconText: "󰋽", tooltipText: "Reported $0.04 · 1 output" }),
    ] }),
    PanelSeparator({ width: "fill", foreground: fg() }),
    field("SOURCES", SourceTray(ctx, Style.space(80), Style.space(45)), `${state.sources.length} image`),
    field("THEMES", Flow({ width: "fill", spacing: Style.spacing.sm, children: [
      ...state.targets.map((id) => ThemeChip(ctx, id)),
      ActionButton({ text: "Add theme", iconText: "󰐕", tooltipText: "Choose target themes" }),
    ] }), `${state.targets.length} selected`),
    field("REFERENCES", RefTiles(ctx, Style.space(80), Style.space(45)), `${titleOf(state.focusTheme || state.targets[0])} · ${state.picked.length}/13`),
    field("PROMPT", PromptInput(ctx, 3), "shared"),
  ] }) }));
}

// ---------------------------------------------------------------- C · batch matrix

function MatrixView(ctx) {
  const { state, set, frame } = ctx;
  const pad = Style.spacing.panelPadding;
  const fullW = frame.width - 2 * pad;
  const rowHeadW = Style.space(80);
  const cols = state.targets.length + 1;
  const cellW = Math.floor((fullW - rowHeadW - cols * Style.spacing.sm) / Math.max(3, cols));
  const cellH = Math.round(cellW * 9 / 16);
  const focus = state.targets.includes(state.focusTheme) ? state.focusTheme : state.targets[0];
  const themeHead = (id) => CursorSurface({ width: cellW, height: Style.space(44), foreground: fg(), current: focus === id, kitHoverCursor: true, onClicked: () => set({ focusTheme: id }), children: [
    RowLayout({ anchors: { fill: true, margins: Style.space(4) }, spacing: Style.spacing.sm, children: [
      Item({ width: Style.space(48), height: Style.space(27) }, Image({ source: asset(`theme-${id}.jpg`), fillMode: Image.PreserveAspectCrop, anchors: { fill: true } })),
      Column({ Layout: { fillWidth: true }, spacing: Style.space(3), children: [
        Text({ text: titleOf(id), color: fg(), font: { pixelSize: Style.font.body, bold: focus === id }, elide: Text.ElideRight, width: "fill" }),
        PaletteStrip(id, Style.space(7)),
      ] }),
      PanelActionButton({ iconText: "×", size: Style.space(18), fontSize: Style.font.body, tooltipText: "Remove theme" }),
    ] }),
  ] });
  const grid = Grid({ columns: cols + 1, rowSpacing: Style.spacing.sm, columnSpacing: Style.spacing.sm, children: [
    Item({ width: rowHeadW, height: Style.space(44) }, Caption("source ╲ theme", { anchors: { centerIn: true } })),
    ...state.targets.map(themeHead),
    AddTile(cellW / 2, Style.space(44), "", "Add target theme"),
    ...state.sources.flatMap((s, i) => [
      Item({ width: rowHeadW, height: cellH }, Item({ anchors: { verticalCenter: true }, width: rowHeadW, height: Style.space(45) },
        Thumb(asset(s), rowHeadW, Style.space(45), { tooltip: "~/Pictures/" + s, badge: Badge(String(i + 1)) }))),
      ...state.targets.map((t) => OutputCell(ctx, s, t, cellW, cellH)),
      Item({ width: cellW / 2, height: cellH }),
    ]),
    AddTile(rowHeadW, Style.space(45), "Source", "Add source images"),
  ] });
  const [cs, ct] = (state.current || "").split("|");
  return Shell(ctx, ScrollView({ Layout: { fillWidth: true, fillHeight: true }, children: Column({ width: "fill", spacing: Style.spacing.lg, children: [
    grid,
    RowLayout({ width: "fill", spacing: Style.spacing.controlGap, children: [
      Text({ text: `${cs} → ${titleOf(ct)}`, color: fg(), font: { pixelSize: Style.font.body, bold: true } }),
      Caption(state.outputs[state.current] || "planned"),
      Item({ Layout: { fillWidth: true } }),
      ActionButton({ text: "Save to " + titleOf(ct), iconText: "󰋩" }),
      ActionButton({ text: "Save as…" }),
      IconAction({ iconText: "󰁌", tooltipText: "Full size · Space" }),
    ] }),
    PanelSeparator({ width: "fill", foreground: fg() }),
    RowLayout({ width: "fill", spacing: Style.spacing.lg, children: [
      Item({ Layout: { preferredWidth: Math.round(fullW * 0.45), alignment: "top" } }, Section(`REFERENCES · ${titleOf(focus).toUpperCase()}`, RefTiles(ctx, Style.space(72), Style.space(40)), Caption(`${state.picked.length}/13`))),
      Item({ Layout: { fillWidth: true, alignment: "top" } }, Section("PROMPT", PromptInput(ctx, 5), Caption("shared by all"))),
    ] }),
  ] }) }));
}

// ---------------------------------------------------------------- round

const windowColor = () => rgba(Color.menu.background.r, Color.menu.background.g, Color.menu.background.b, 1);

export default {
  title: "Omatinta · round 1 layouts",
  description: "Three directions for the Generate view with the same features as the baseline. Demo: 2 sources × 2 themes; one output done, one running, two planned. Compare against omatinta-baseline/current.",
  frame: "window-940x900",
  state: {
    mode: "generate",
    sources: ["source.png", "ref-roadster.jpg"],
    targets: ["ethereal", "tokyo-night"],
    focusTheme: "ethereal",
    refs: ["ref-cosmic.jpg", "ref-meadow.jpg", "ref-ethereal-3.jpg"],
    picked: ["ref-cosmic.jpg", "ref-meadow.jpg"],
    result: "result.png",
    current: "source.png|ethereal",
    outputs: { "source.png|ethereal": "done", "source.png|tokyo-night": "running" },
    prompt: "Recreate the source's flowing glass forms in the target theme's colors, light and mood. Preserve the composition. Wide 16:9 desktop wallpaper, no text or watermark.",
  },
  variants: [
    { id: "a", title: "A · Studio (inputs left, result right)",
      notes: "Two panes: the recipe scrolls on the left (sources, theme list with previews and palettes, references for the focused theme, prompt); the right pane is a large result plus the batch strip. Not in the kit: TextArea (prompt), image tiles with badges, vertical separator (Rectangle glue), theme rows are CursorSurface compositions.",
      windowColor, render: StudioView },
    { id: "b", title: "B · Result first (single column)",
      notes: "Result is the hero at the top with prev/next through the batch; below, a labelled recipe form: source tray, theme chips (palette + name), references, prompt. Degrades best to narrow windows. Not in the kit: TextArea, image tiles with badges, theme chips (CursorSurface composition).",
      windowColor, render: ResultFirstView },
    { id: "c", title: "C · Batch matrix",
      notes: "The source × theme batch is the main surface: rows are sources, columns are themes, each cell is an output with its status. Click a cell for its actions; click a theme column to edit its references. Not in the kit: TextArea, image tiles with badges, grid cells (CursorSurface composition), spinner is a rotating glyph.",
      windowColor, render: MatrixView },
  ],
};
