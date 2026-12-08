// Omatinta's current Generate view, rebuilt from ~/dev/linux/omatinta/qml/views
// (AppContent, AppHeader, GenerateForm, SourceImages, PromptInput,
// ColorSwatch, OutputSelector, ResultView, ResultActions, FooterBar).
// Structure, spacing and colors follow those files one to one; the demo data
// matches Omatinta's preview.png (ethereal). Baseline for redesign rounds.
import {
  Color, Style, Border, Util, px, el, item, surface, cssColor, lineHeight,
  Item, Text, Row, Column, RowLayout, ColumnLayout, Flow, ScrollView, Image, Rectangle,
} from "../../kit/core.js";
import {
  Button, PanelActionButton, PanelSectionHeader, PanelSeparator, PanelToolTip, CursorSurface,
  TextField, Dropdown, MultiSelect,
} from "../../kit/controls.js";
import { darker, rgba } from "../../kit/qt.js";

const asset = (name) => new URL(`./assets/${name}`, import.meta.url).href;
const THEMES = ["catppuccin", "ethereal", "everforest", "gruvbox", "hackerman", "kanagawa", "matte-black", "nord", "osaka-jade", "ristretto", "rose-pine", "tokyo-night", "vantablack"];

// Omatinta's own wrappers around kit components (views/ActionButton.qml,
// views/IconAction.qml): bordered, focusable, one control height.
const controlSize = () => Math.max(Style.spacing.controlHeight, Style.font.body + Style.spacing.controlPaddingY * 2 + 2);
const ActionButton = (p) => Button({
  focusable: true, bordered: true, iconSize: p.fontSize ?? Style.font.body, height: controlSize(),
  opacity: p.enabled === false ? 0.4 : 1, ...p,
});
const IconAction = (p) => PanelActionButton({
  focusable: true, bordered: true, size: controlSize(), opacity: p.enabled === false ? 0.4 : 1, ...p,
});

function AppHeader() {
  return RowLayout({ spacing: Style.spacing.sm, Layout: { fillWidth: true }, children: [
    Text({ text: "Omatinta", color: Color.menu.text, font: { pixelSize: Style.font.title, bold: true }, Layout: { fillWidth: true } }),
    IconAction({ iconText: "󰋚", tooltipText: "History · Ctrl+H" }),
    IconAction({ iconText: "󰒓", tooltipText: "Settings · Ctrl+," }),
  ] });
}

function SourceImages({ state, set }) {
  const fg = Color.menu.text;
  const thumb = (path, index) => {
    const t = surface("div", "qs-item", { rest: { fill: "transparent", border: Border.controlSpec("normal", fg, Color.accent) }, radius: Style.cornerRadius }, [
      Image({ source: asset(path), fillMode: Image.PreserveAspectCrop, anchors: { fill: true, margins: Style.space(2) } }),
      item(surface("div", "qs-item", { rest: { fill: Color.menu.background, border: null }, radius: Style.cornerRadius },
        PanelActionButton({ focusable: true, iconText: "×", tooltipText: "Remove " + path, onClicked: () => set({ sources: state.sources.filter((s) => s !== path) }) })),
      { anchors: { right: true } }),
      state.sources.length > 1 ? Rectangle({ color: Color.menu.background, width: Style.space(16), height: Style.space(16), anchors: { bottom: true } },
        Text({ text: String(index + 1), color: fg, font: { pixelSize: Style.font.caption }, anchors: { centerIn: true } })) : null,
      PanelToolTip({ text: "~/Pictures/" + path }),
    ]);
    Object.assign(t.style, { width: px(Style.space(88)), height: px(Style.space(56)) });
    return t;
  };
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

function ColorSwatch(swatchColor, copied) {
  const b = Button({ width: Style.space(24), height: Style.space(24), focusable: true, bordered: true, foreground: Color.menu.text, tooltipText: copied ? "Copied" : "Copy color" });
  const inner = Rectangle({ color: swatchColor, radius: Math.max(0, Style.cornerRadius - Style.space(2)) });
  Object.assign(inner.style, { position: "absolute", inset: px(Style.space(2)) });
  b.appendChild(inner);
  return b;
}

function GenerateForm(ctx) {
  const { state, set } = ctx;
  const fg = Color.menu.text;
  const swatches = [Color.background, Color.foreground, Color.accent, Color.palette?.blue || Color.accent, Color.urgent];
  const refTile = (r) => {
    const picked = state.picked.includes(r.path);
    const tile = el("div", "qs-item", { width: px(Style.space(88)), height: px(Style.space(56)), cursor: "pointer" }, [
      item(surface("div", "qs-item", { rest: { fill: "transparent", border: Border.controlSpec(picked ? "selected" : "normal", fg, Color.accent) }, radius: Style.cornerRadius },
        Image({ source: asset(r.path), fillMode: Image.PreserveAspectCrop, anchors: { fill: true, margins: 2 } })), { anchors: { fill: true } }),
      picked ? Rectangle({ width: Style.space(18), height: Style.space(18), radius: Style.space(18) / 2, color: Color.accent, anchors: { right: true, margins: Style.space(3) } },
        Text({ text: "✓", color: Color.menu.background, font: { bold: true, pixelSize: Style.font.caption }, anchors: { centerIn: true } })) : null,
    ]);
    tile.tabIndex = 0;
    tile.addEventListener("click", () => set({ picked: picked ? state.picked.filter((x) => x !== r.path) : [...state.picked, r.path] }));
    return tile;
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

// PromptInput.qml: a QQC ScrollView + TextArea (not a kit control) with kit
// chrome; four lines tall.
function PromptInput({ state, set }) {
  const fg = Color.menu.text, accent = Color.accent;
  const lineSpacing = (1.02 + 0.3) * Style.font.body;
  const area = el("textarea", "qs-input", {
    fontSize: px(Style.font.body), lineHeight: px(lineHeight(Style.font.body)), color: cssColor(fg),
    padding: `${Style.spacing.inputPaddingY}px ${Style.spacing.controlPaddingX}px`, height: "100%",
    "--qs-selection": cssColor(accent), "--qs-placeholder": cssColor(darker(fg, 1.6)),
  });
  area.value = state.prompt;
  area.placeholder = "Describe the recolor…";
  area.spellcheck = false;
  area.addEventListener("input", () => { state.prompt = area.value; });
  const box = surface("div", "qs-item qs-focw", {
    rest: { fill: Style.controlFill(false, false, fg, accent), border: Border.controlSpec("normal", fg, accent) },
    hover: { fill: Style.controlFill(false, true, fg, accent), border: Border.controlSpec("normal", fg, accent) },
    focus: { fill: Style.controlFill(true, true, fg, accent), border: Border.controlSpec("focus", fg, accent) },
    radius: Style.cornerRadius,
  }, item(area, { anchors: { fill: true } }));
  box.style.height = px(Math.ceil(lineSpacing * 4) + Style.spacing.inputPaddingY * 2);
  return item(box, { width: "fill" });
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
  // The app window paints Color.menu.background at full alpha (AppContent.qml).
  variants: [
    { id: "current", title: "Current (as preview.png)", notes: "Generate mode with one source, one target theme, two picked references and a saved result.",
      windowColor: () => rgba(Color.menu.background.r, Color.menu.background.g, Color.menu.background.b, 1), render: AppContent },
    { id: "empty", title: "Current · empty start", notes: "Fresh launch: no source, no target, no result.",
      state: { sources: [], targets: [], picked: [], result: "", prompt: "" },
      windowColor: () => rgba(Color.menu.background.r, Color.menu.background.g, Color.menu.background.b, 1), render: AppContent },
  ],
};
