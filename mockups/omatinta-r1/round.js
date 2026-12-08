// Omatinta redesign, round 1: three layout directions for the Generate view.
// Same features and demo data as omatinta-baseline; only layout and the way
// each input is presented change. Theme cards use each theme's own
// preview.png and colors.toml (data, like Omatinta's ColorSwatch).
import { Color, Style, Measured, Item, Text, Column, RowLayout, ColumnLayout, Flow, Grid, ScrollView, Image, Rectangle } from "../../kit/core.js";
import { PanelActionButton, PanelSectionHeader, PanelSeparator, PanelToolTip, CursorSurface, ButtonGroup } from "../../kit/controls.js";
import { Caption, ImageTile, AddTile, VerticalSeparator } from "../../kit/compose.js";
import { paletteOf, themeInfo } from "../../kit/themes.js";
import {
  windowColor, fg, dim, titleOf, controlSize, ActionButton, IconAction, PromptInput, Section, PaletteStrip,
} from "../_shared/omatinta.js";

const asset = (name) => new URL(`./assets/${name}`, import.meta.url).href;
const THEMES = ["ethereal", "tokyo-night", "rose-pine", "catppuccin-latte", "nord", "gruvbox", "kanagawa", "everforest", "hackerman"];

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

function SourceTray({ state, set }, w = Style.space(96), h = Style.space(54)) {
  return Flow({ width: "fill", spacing: Style.spacing.sm, children: [
    ...state.sources.map((s, i) => ImageTile({ source: asset(s), width: w, height: h, tooltipText: "~/Pictures/" + s, badge: state.sources.length > 1 ? String(i + 1) : null })),
    AddTile({ width: w, height: h, label: "Add", tooltipText: "Choose images, drop files, or paste a path · Ctrl+O" }),
  ] });
}

function RefTiles({ state, set }, w = Style.space(96), h = Style.space(54)) {
  return Flow({ width: "fill", spacing: Style.spacing.sm, children: [
    ...state.refs.map((r) => {
      const picked = state.picked.includes(r);
      return ImageTile({ source: asset(r), width: w, height: h, selected: picked, badge: picked ? "✓" : null,
        onClicked: () => set({ picked: picked ? state.picked.filter((x) => x !== r) : [...state.picked, r] }) });
    }),
    AddTile({ width: w, height: h, label: "Custom", tooltipText: "Add a custom reference image" }),
  ] });
}

// A target theme as a selectable row: its own desktop preview, name and palette.
function ThemeRow({ state, set }, id) {
  const selected = state.targets.includes(id);
  const toggle = () => set({ targets: selected ? state.targets.filter((t) => t !== id) : [...state.targets, id] });
  const h = Style.space(40);
  return CursorSurface({ width: "fill", height: h, foreground: fg(), current: selected, kitHoverCursor: true, onClicked: toggle, children: [
    RowLayout({ anchors: { fill: true, leftMargin: Style.space(4), rightMargin: Style.spacing.sm }, spacing: Style.spacing.sm, children: [
      Item({ width: Style.space(56), height: Style.space(32) }, Image({ source: themeInfo(id).preview, fillMode: Image.PreserveAspectCrop, anchors: { fill: true } })),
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
  const leftW = Math.round(Math.min(360, frame.width * 0.4));
  const cells = state.sources.flatMap((s) => state.targets.map((t) => [s, t]));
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
    VerticalSeparator({ foreground: fg() }),
    ColumnLayout({ Layout: { fillWidth: true, fillHeight: true, alignment: "top" }, spacing: Style.spacing.md, children: [
      Section("RESULT", ImageTile({ source: asset(state.result), width: "fill", aspectRatio: 16 / 9, fillMode: Image.PreserveAspectFit, tooltipText: "Click to enlarge" }),
        Caption("glaze_2 · " + titleOf(state.targets[0]))),
      ResultActions(ctx),
      // Four cells per row: QML `width: (strip.width - 3 * spacing) / 4`.
      Section(`BATCH · ${cells.length}`, Measured({ width: "fill" }, ({ width }) => {
        const cellW = Math.floor((width - 3 * Style.spacing.sm) / 4);
        return Flow({ width: "fill", spacing: Style.spacing.sm, children: cells.map(([s, t]) => Column({ spacing: Style.space(4), children: [
          OutputCell(ctx, s, t, cellW, Math.round(cellW * 9 / 16)),
          Caption(titleOf(t), { width: cellW, elide: Text.ElideRight }),
        ] })) });
      })),
      Item({ Layout: { fillHeight: true } }),
    ] }),
  ] }));
}

// ---------------------------------------------------------------- B · result first

function ResultFirstView(ctx) {
  const { state, set, frame } = ctx;
  const labelW = Style.space(110);
  const field = (label, content, hint) => RowLayout({ width: "fill", spacing: Style.spacing.md, children: [
    Column({ Layout: { preferredWidth: labelW, alignment: "top" }, spacing: Style.space(2), children: [
      PanelSectionHeader({ text: label, foreground: fg() }),
      hint ? Caption(hint) : null,
    ] }),
    Item({ Layout: { fillWidth: true } }, content),
  ] });
  return Shell(ctx, ScrollView({ Layout: { fillWidth: true, fillHeight: true }, children: Column({ width: "fill", spacing: Style.spacing.lg, children: [
    // QML: width: parent.width; height: Math.min(width * 9 / 16, window.height * 0.4)
    Measured({ width: "fill" }, ({ width }) => ImageTile({ source: asset(state.result), width, height: Math.min(Math.round(width * 9 / 16), Math.round(frame.height * 0.4)),
      fillMode: Image.PreserveAspectFit, tooltipText: "Click to enlarge" })),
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
  const rowHeadW = Style.space(80);
  const cols = state.targets.length + 1;
  const focus = state.targets.includes(state.focusTheme) ? state.focusTheme : state.targets[0];
  // Column widths follow the content width (QML: bind to the ScrollView's availableWidth).
  const body = ({ width: fullW }) => {
    const cellW = Math.floor((fullW - rowHeadW - cols * Style.spacing.sm) / Math.max(3, cols));
    const cellH = Math.round(cellW * 9 / 16);
    const themeHead = (id) => CursorSurface({ width: cellW, height: Style.space(44), foreground: fg(), current: focus === id, kitHoverCursor: true, onClicked: () => set({ focusTheme: id }), children: [
      RowLayout({ anchors: { fill: true, margins: Style.space(4) }, spacing: Style.spacing.sm, children: [
        Item({ width: Style.space(48), height: Style.space(27) }, Image({ source: themeInfo(id).preview, fillMode: Image.PreserveAspectCrop, anchors: { fill: true } })),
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
      AddTile({ width: cellW / 2, height: Style.space(44), tooltipText: "Add target theme" }),
      ...state.sources.flatMap((s, i) => [
        Item({ width: rowHeadW, height: cellH }, Item({ anchors: { verticalCenter: true }, width: rowHeadW, height: Style.space(45) },
          ImageTile({ source: asset(s), width: rowHeadW, height: Style.space(45), tooltipText: "~/Pictures/" + s, badge: String(i + 1) }))),
        ...state.targets.map((t) => OutputCell(ctx, s, t, cellW, cellH)),
        Item({ width: cellW / 2, height: cellH }),
      ]),
      AddTile({ width: rowHeadW, height: Style.space(45), label: "Source", tooltipText: "Add source images" }),
    ] });
    const [cs, ct] = (state.current || "").split("|");
    return Column({ width: "fill", spacing: Style.spacing.lg, children: [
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
    ] });
  };
  return Shell(ctx, ScrollView({ Layout: { fillWidth: true, fillHeight: true }, children: Measured({ width: "fill" }, body) }));
}

// ---------------------------------------------------------------- round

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
      notes: "Two panes: the recipe scrolls on the left (sources, theme list with previews and palettes, references for the focused theme, prompt); the right pane is a large result plus the batch strip. Compositions (docs/qml-mapping.md): TextArea (prompt), ImageTile + Badge, AddTile, VerticalSeparator; theme rows are CursorSurface compositions.",
      windowColor, render: StudioView },
    { id: "b", title: "B · Result first (single column)",
      notes: "Result is the hero at the top with prev/next through the batch; below, a labelled recipe form: source tray, theme chips (palette + name), references, prompt. Degrades best to narrow windows. Compositions (docs/qml-mapping.md): TextArea, ImageTile + Badge, AddTile; theme chips are CursorSurface compositions.",
      windowColor, render: ResultFirstView },
    { id: "c", title: "C · Batch matrix",
      notes: "The source × theme batch is the main surface: rows are sources, columns are themes, each cell is an output with its status. Click a cell for its actions; click a theme column to edit its references. Compositions (docs/qml-mapping.md): TextArea, ImageTile + Badge, AddTile; grid cells are CursorSurface compositions; the spinner is a rotating glyph (RotationAnimator).",
      windowColor, render: MatrixView },
  ],
};
