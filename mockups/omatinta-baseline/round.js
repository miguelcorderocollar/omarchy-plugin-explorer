// Omatinta's current Generate view, rebuilt from qml/views in https://github.com/miguelcorderocollar/omatinta
// (AppContent, AppHeader, GenerateForm, SourceImages, PromptInput,
// ColorSwatch, OutputSelector, ResultView, ResultActions, FooterBar).
// Structure, spacing and colors follow those files one to one; the demo data
// matches Omatinta's preview.png (ethereal). Baseline for redesign rounds.
import { Color, Style, lineHeight, Item, Text, Column, RowLayout, ColumnLayout, Flow, ScrollView, Image } from "../../kit/core.js";
import { PanelSectionHeader, PanelSeparator, PanelToolTip, CursorSurface, TextField, Dropdown, MultiSelect } from "../../kit/controls.js";
import { darker } from "../../kit/qt.js";
import {
  windowColor, ActionButton, IconAction, PromptInput, ColorSwatch, SourceThumbnail, ReferenceTile, demoAsset
} from "../_shared/omatinta.js";

// Shared demo data, except the source thumbnail: a crop of Omatinta's
// preview.png (the image it shipped with), kept so --omatinta compares like
// with like. Other rounds use the clean _shared source.png.
const asset = (name) => (name === "source.png" ? new URL("./assets/source-preview-crop.png", import.meta.url).href : demoAsset(name));
const THEMES = ["catppuccin", "ethereal", "everforest", "gruvbox", "hackerman", "kanagawa", "matte-black", "nord", "osaka-jade", "ristretto", "rose-pine", "tokyo-night", "vantablack"];

function AppHeader() {
  return RowLayout({ spacing: Style.spacing.sm, Layout: { fillWidth: true }, children: [
    Text({ text: "Omatinta", color: Color.menu.text, font: { pixelSize: Style.font.title, bold: true }, Layout: { fillWidth: true } }),
    IconAction({ iconText: "󰋚", tooltipText: "History · Ctrl+H" }),
    IconAction({ iconText: "󰒓", tooltipText: "Settings · Ctrl+," }),
  ] });
}

function SourceImages({ state, set }) {
  const fg = Color.menu.text;
  const thumb = (path, index) => SourceThumbnail({ path, src: asset(path), index, count: state.sources.length,
    onRemoved: () => set({ sources: state.sources.filter((s) => s !== path) }) });
  return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    RowLayout({ width: "fill", children: [PanelSectionHeader({ text: "SOURCE IMAGES", Layout: { fillWidth: true } })] }),
    RowLayout({ width: "fill", spacing: Style.spacing.controlGap, children: [
      TextField({ Layout: { fillWidth: true }, foreground: fg, placeholderText: "Paste an image path, then press Enter",
        onAccepted: (v) => v.trim() && set({ sources: [...state.sources, v.trim()] }) }),
      ActionButton({ iconText: "󰐕", enabled: false, tooltipText: "Add image path", Layout: { preferredHeight: lineHeight(Style.font.body) + 2 * (Style.spacing.inputPaddingY + 1) } }),
      ActionButton({ iconText: "󰉋", tooltipText: "Choose one or more source images", Layout: { preferredHeight: lineHeight(Style.font.body) + 2 * (Style.spacing.inputPaddingY + 1) } }),
    ] }),
    Flow({ width: "fill", spacing: Style.spacing.sm, children: state.sources.map(thumb) }),
  ] });
}

function GenerateForm(ctx) {
  const { state, set } = ctx;
  const fg = Color.menu.text;
  const swatches = [Color.background, Color.foreground, Color.accent, Color.palette?.blue || Color.accent, Color.urgent];
  const refTile = (r) => {
    const picked = state.picked.includes(r.path);
    return ReferenceTile({ src: asset(r.path), picked, onToggled: () => set({ picked: picked ? state.picked.filter((x) => x !== r.path) : [...state.picked, r.path] }) });
  };
  const hasTargets = state.targets.length > 0;
  return Column({ width: "fill", spacing: Style.spacing.md, children: [
    SourceImages(ctx),
    MultiSelect({ label: "Target themes", width: "fill", values: state.targets, noSelectionText: "Choose target themes",
      options: THEMES.map((t) => ({ value: t, label: t, description: state.targets.includes(t) ? "3 references" : "" })),
      onChanged: (values) => set({ targets: values }) }),
    state.targets.length > 1 ? Dropdown({ label: "References for", options: state.targets, value: state.targets[0], width: "fill" }) : null,
    hasTargets ? RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [
      Flow({ Layout: { fillWidth: true }, spacing: Style.spacing.sm, children: swatches.map((c, i) => ColorSwatch(c, false)) }),
      Text({ text: "Copied", opacity: 0, color: Color.menu.text, font: { pixelSize: Style.font.caption } }),
    ] }) : null,
    hasTargets ? Text({ text: `Style references · ${state.picked.length}/13`, color: darker(fg, 1.4), font: { pixelSize: Style.font.caption, bold: true } }) : null,
    hasTargets ? ActionButton({ text: "Add custom reference…" }) : null,
    hasTargets ? Flow({ width: "fill", spacing: Style.spacing.sm, children: state.refs.map(refTile) }) : null,
    PanelSectionHeader({ text: "Shared prompt", foreground: fg }),
    PromptInput(ctx),
  ] });
}

function OutputSelector() {
  return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    Dropdown({ width: "fill", label: "Output", options: [{ value: "history:1", label: "glaze_2 · ethereal · History" }], value: "history:1" }),
    RowLayout({ width: "fill", children: [] }),
  ] });
}

function ResultView({ state }) {
  const fg = Color.menu.text;
  return Column({ width: "fill", spacing: Style.spacing.md, children: [
    RowLayout({ width: "fill", children: [PanelSectionHeader({ text: "Result", foreground: fg, Layout: { fillWidth: true } })] }),
    CursorSurface({ width: Style.space(256), height: Style.space(144), foreground: fg, kitHoverCursor: true, children: [
      Image({ source: asset(state.result), fillMode: Image.PreserveAspectFit, anchors: { fill: true, margins: Style.space(2) } }),
      PanelToolTip({ text: "Click to enlarge" }),
    ] }),
    RowLayout({ width: "fill", children: [
      Text({ text: "~/Pictures/result.jpg", color: Color.muted, font: { pixelSize: Style.font.caption }, wrapMode: Text.WrapAnywhere, Layout: { fillWidth: true } }),
      IconAction({ iconText: "󰉋", tooltipText: "Open saved folder" }),
    ] }),
  ] });
}

function ResultActions({ state }) {
  return RowLayout({ width: "fill", spacing: Style.spacing.controlGap, children: [
    ActionButton({ text: "Save as…", tooltipText: "Export a copy · Ctrl+S" }),
    ActionButton({ text: "Save to " + state.targets[0] }),
    Item({ Layout: { fillWidth: true } }),
    IconAction({ iconText: "󰋽", tooltipText: "Reported $0.04 · 1 output" }),
  ] });
}

function FooterBar({ state }) {
  const pending = state.targets.length * state.sources.length;
  const label = !pending ? "Generate" : "Generate " + pending + (pending === 1 ? " output" : " outputs");
  return ColumnLayout({ Layout: { fillWidth: true }, spacing: Style.spacing.sm, children: [
    RowLayout({ Layout: { fillWidth: true }, spacing: Style.spacing.controlGap, children: [
      ActionButton({ text: "Clear", tooltipText: "Clear selection · Ctrl+Delete" }),
      Item({ Layout: { fillWidth: true } }),
      ActionButton({ text: label, selected: pending > 0, enabled: pending > 0, tooltipText: "Send to provider · Alt+G" }),
    ] }),
  ] });
}

// AppContent.qml, generate mode.
function AppContent(ctx) {
  const { state } = ctx;
  const showResult = !!state.result;
  return ColumnLayout({ anchors: { fill: true, margins: Style.spacing.panelPadding }, spacing: Style.spacing.md, style: { height: `calc(100% - ${2 * Style.spacing.panelPadding}px)`, width: `calc(100% - ${2 * Style.spacing.panelPadding}px)` }, children: [
    AppHeader(),
    RowLayout({ Layout: { fillWidth: true }, children: [
      ActionButton({ text: "Generate", selected: true }),
      ActionButton({ text: "Upscale", enabled: false, opacity: 0.45, tooltipText: "Enable upscaling in Settings" }),
      Item({ Layout: { fillWidth: true } }),
    ] }),
    PanelSeparator({ Layout: { fillWidth: true }, foreground: Color.menu.text }),
    ScrollView({ Layout: { fillWidth: true, fillHeight: true }, children: Column({ width: "fill", spacing: Style.spacing.lg, children: [
      GenerateForm(ctx),
      showResult ? OutputSelector() : null,
      showResult ? ResultView(ctx) : null,
      showResult ? ResultActions(ctx) : null,
    ] }) }),
    PanelSeparator({ Layout: { fillWidth: true }, foreground: Color.menu.text }),
    FooterBar(ctx),
  ] });
}

const REFS = [
  { path: "ref-cosmic.jpg" }, { path: "ref-meadow.jpg" },
];

export default {
  title: "Omatinta · current Generate view",
  description: "Baseline: Omatinta's Generate view as shipped (qml/views/*.qml), rebuilt with the kit. Demo data matches omatinta/preview.png (ethereal, 940×900). Use it as the left-hand column when comparing redesign rounds.",
  frame: "window-940x900",
  state: { sources: ["source.png"], targets: ["ethereal"], refs: REFS, picked: ["ref-cosmic.jpg", "ref-meadow.jpg"], result: "result.png",
    prompt: "Recreate the source's flowing glass forms in the Ethereal theme's colors, light and mood. Preserve the composition. Wide 16:9 desktop wallpaper, no text or watermark." },
  variants: [
    { id: "current", title: "Current (as preview.png)", notes: "Generate mode with one source, one target theme, two picked references and a saved result.",
      windowColor, render: AppContent },
    { id: "empty", title: "Current · empty start", notes: "Fresh launch: no source, no target, no result.",
      state: { sources: [], targets: [], picked: [], result: "", prompt: "" },
      windowColor, render: AppContent },
  ],
};
