// Omatinta redesign, round 2: polish of round 1's Studio (A) after a design
// review. Decisions and open questions: see `notes` on each variant and
// mockups/omatinta-r2/NOTES.md.
//
// Layout binding: window width >= 820 → two panes (recipe | output);
// narrower → one column (output first once one exists). Check with
// &frame=window-760x850 and &frame=window-580x520.
import { Color, Style, Measured, Item, Text, Row, Column, RowLayout, ColumnLayout, Flow, Grid, ScrollView, Image, Rectangle } from "../../kit/core.js";
import { PanelActionButton, PanelSectionHeader, PanelSeparator, PanelToolTip, CursorSurface, ButtonGroup, FilterInput } from "../../kit/controls.js";
import { Caption, ImageTile, AddTile, Badge, VerticalSeparator, TextArea } from "../../kit/compose.js";
import { themeIds, themeInfo, wallpaperOf } from "../../kit/themes.js";
import { windowColor, fg, dim, titleOf, controlSize, ActionButton, IconAction, PromptInput, Section, PaletteStrip } from "../_shared/omatinta.js";

const asset = (name) => new URL(`./assets/${name}`, import.meta.url).href;
const NAMES = { "source.png": "glaze_2.png", "ref-roadster.jpg": "roadster.jpg" };
const nameOf = (s) => NAMES[s] || s;
const REF_LIMIT = 4;            // the selected model's reference limit (Settings → Generation)
const PRICE = 0.04;             // estimate per output for the selected model
const MODEL = "Nano Banana Pro";
const NARROW = 820;

// ---------------------------------------------------------------- state helpers

const cellsOf = (s) => s.sources.flatMap((src) => s.targets.map((t) => `${src}|${t}`));
const outputOf = (s, key) => s.outputs[key] || { status: "planned" };
function counts(s) {
  const c = { total: 0, saved: 0, done: 0, failed: 0, running: 0, planned: 0 };
  for (const k of cellsOf(s)) { c.total++; c[outputOf(s, k).status]++; }
  c.remaining = c.planned + c.failed;
  return c;
}
const focusOf = (s) => (s.targets.includes(s.focusTheme) ? s.focusTheme : s.targets[0]);
const pickedOf = (s, id) => s.picked[id] || [];

// ---------------------------------------------------------------- header / footer

function Header({ state, set }) {
  return RowLayout({ width: "fill", spacing: Style.spacing.md, children: [
    Text({ text: "Omatinta", color: fg(), font: { pixelSize: Style.font.title, bold: true } }),
    ButtonGroup({ foreground: fg(), background: Color.menu.background, value: "generate",
      options: [{ value: "generate", label: "Generate" }, { value: "upscale", label: "Upscale", tooltip: "Upscale an image · needs a fal key" }] }),
    Item({ Layout: { fillWidth: true } }),
    IconAction({ iconText: "󰋚", tooltipText: "History · Ctrl+H" }),
    IconAction({ iconText: "󰒓", tooltipText: "Settings · Ctrl+," }),
  ] });
}

const Spinner = (color = Color.accent) => Text({ text: "󰔟", color, font: { pixelSize: Style.font.body }, className: "qs-spin" });

// Status line + summary + primary action. The estimate is labelled as one and
// names the model; reported costs live on outputs (󰋽), never here.
function Footer(ctx, { composer = false } = {}) {
  const { state } = ctx;
  const c = counts(state);
  const runningKey = cellsOf(state).find((k) => outputOf(state, k).status === "running");
  const status = state.busy && runningKey
    ? RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [
        Spinner(),
        Text({ text: `Generating ${c.saved + c.done + c.failed + 1} of ${c.total} · ${nameOf(runningKey.split("|")[0])} → ${titleOf(runningKey.split("|")[1])}`, color: fg(), font: { pixelSize: Style.font.bodySmall } }),
        c.failed ? Text({ text: `· ${c.failed} failed`, color: Color.urgent, font: { pixelSize: Style.font.bodySmall } }) : null,
        Item({ Layout: { fillWidth: true } }),
      ] })
    : c.failed ? Text({ text: `${c.failed} output${c.failed > 1 ? "s" : ""} failed · select ${c.failed > 1 ? "one" : "it"} to see why`, color: Color.urgent, font: { pixelSize: Style.font.bodySmall } })
    : null;
  const n = c.total ? c.remaining : 0;
  const summary = !c.total ? "Add a source image and a target theme"
    : `${state.sources.length} × ${state.targets.length} = ${c.total} outputs · ${n ? `${n} to generate · est. $${(n * PRICE).toFixed(2)} · ${MODEL}` : "all generated"}`;
  const primary = state.busy
    ? ActionButton({ text: "Stop", iconText: "󰓛", tooltipText: "Stop after the current request · Ctrl+." })
    : ActionButton({ text: !c.total ? "Generate" : n ? `Generate ${n} ${c.saved + c.done + c.failed ? "remaining" : n === 1 ? "output" : "outputs"}` : "All generated",
        iconText: "󰑓", selected: n > 0, enabled: n > 0, tooltipText: `Send to provider · Alt+G${n ? `\nest. $${(n * PRICE).toFixed(2)}, billed per output` : ""}` });
  const buttons = [ActionButton({ text: "Clear", enabled: !state.busy, tooltipText: "Clear selection · Ctrl+Delete" }), primary];
  if (composer) {
    return Column({ width: "fill", spacing: Style.spacing.sm, children: [
      status,
      RowLayout({ width: "fill", spacing: Style.spacing.md, children: [
        Item({ Layout: { fillWidth: true } }, TextArea({ text: state.prompt, lines: 2, label: "Shared prompt", placeholderText: "Shared prompt for every output…", onTextChanged: (v) => { state.prompt = v; } })),
        Column({ Layout: { alignment: "top" }, spacing: Style.spacing.sm, children: [
          Row({ spacing: Style.spacing.controlGap, children: buttons }),
          Caption(n ? `${n} to generate · est. $${(n * PRICE).toFixed(2)}` : summary),
        ] }),
      ] }),
    ] });
  }
  return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    status,
    RowLayout({ width: "fill", spacing: Style.spacing.controlGap, children: [Caption(summary, { Layout: { fillWidth: true }, elide: Text.ElideRight }), ...buttons] }),
  ] });
}

// ---------------------------------------------------------------- recipe (left)

function SourceTray({ state, set }, { empty = false } = {}) {
  const w = Style.space(80), h = Style.space(45);
  if (empty) return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    AddTile({ width: "fill", height: Style.space(72), label: "Choose images · Ctrl+O", tooltipText: "Choose one or more source images" }),
    RowLayout({ width: "fill", spacing: Style.spacing.controlGap, children: [
      Item({ Layout: { fillWidth: true } }, SearchBox("Or paste an image path, then Enter", "󰉋", null, null)),
    ] }),
  ] });
  return Flow({ width: "fill", spacing: Style.spacing.sm, children: [
    ...state.sources.map((s, i) => ImageTile({ source: asset(s), width: w, height: h, tooltipText: "~/Pictures/" + nameOf(s), badge: state.sources.length > 1 ? Badge({ text: String(i + 1), anchors: { bottom: true, margins: Style.space(4) } }) : null,
      children: Item({ anchors: { right: true } }, PanelActionButton({ iconText: "×", size: Style.space(18), fontSize: Style.font.body, tooltipText: "Remove " + nameOf(s),
        onClicked: (e) => { e?.stopPropagation?.(); set({ sources: state.sources.filter((x) => x !== s) }); } })) })),
    AddTile({ width: w, height: h, label: "Add", tooltipText: "Choose images, or paste a path · Ctrl+O" }),
  ] });
}

// A chosen target theme. Clicking it makes it the focus of REFERENCES below.
function TargetRow({ state, set }, id) {
  const focus = focusOf(state) === id;
  const n = pickedOf(state, id).length;
  return CursorSurface({ width: "fill", height: Style.space(44), foreground: fg(), current: focus, kitHoverCursor: true, onClicked: () => set({ focusTheme: id }), children: [
    RowLayout({ anchors: { fill: true, leftMargin: Style.space(4), rightMargin: Style.space(4) }, spacing: Style.spacing.sm, children: [
      Item({ width: Style.space(64), height: Style.space(36) }, Image({ source: wallpaperOf(id, 0), fillMode: Image.PreserveAspectCrop, anchors: { fill: true } })),
      Column({ Layout: { fillWidth: true }, spacing: Style.space(2), children: [
        Text({ text: titleOf(id), color: fg(), font: { pixelSize: Style.font.body, bold: focus }, elide: Text.ElideRight, width: "fill" }),
        Text({ text: n ? `${n}/${REF_LIMIT} references` : "no references", color: n ? Color.muted : Color.warning, font: { pixelSize: Style.font.caption } }),
      ] }),
      Item({ width: Style.space(40), height: Style.space(8) }, PaletteStrip(id, Style.space(8)), PanelToolTip({ text: "Click a color to copy it" })),
      PanelActionButton({ iconText: "×", size: Style.space(18), fontSize: Style.font.body, tooltipText: "Remove " + titleOf(id),
        onClicked: (e) => { e?.stopPropagation?.(); set({ targets: state.targets.filter((t) => t !== id) }); } }),
    ] }),
  ] });
}

// Bordered search row: CursorSurface + glyph + FilterInput (kit FilterInput is chrome-less).
function SearchBox(placeholder, trailingIcon, onText, leadingIcon = "󰍉") {
  return CursorSurface({ width: "fill", height: controlSize(), foreground: fg(), bordered: true, children: [
    RowLayout({ anchors: { fill: true, leftMargin: Style.spacing.controlPaddingX, rightMargin: Style.space(4) }, spacing: Style.spacing.sm, children: [
      leadingIcon ? Text({ text: leadingIcon, color: dim(), font: { pixelSize: Style.font.body } }) : null,
      Item({ Layout: { fillWidth: true } }, FilterInput({ width: "fill", color: fg(), onTextChanged: onText, ref: (n) => { n.placeholder = placeholder; } })),
      trailingIcon ? PanelActionButton({ iconText: trailingIcon, size: Style.space(20), fontSize: Style.font.body, tooltipText: "Browse…" }) : null,
    ] }),
  ] });
}

// Inline theme browser: filter + 2-column grid of installed themes (wallpaper,
// palette, name). Collapses with Done; selected themes become TargetRows.
function ThemeBrowser({ state, set }) {
  let grid;
  const filter = (q) => { for (const tile of grid.children) tile.style.display = !q || tile.dataset.title.includes(q.toLowerCase()) ? "" : "none"; };
  return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    SearchBox(`Filter ${themeIds().length} installed themes`, null, filter),
    Measured({ width: "fill" }, ({ width }) => {
      // QML: columns: Math.max(2, Math.floor(width / Style.space(170)))
      const cols = Math.max(2, Math.floor(width / Style.space(170)));
      const tileW = Math.floor((width - (cols - 1) * Style.spacing.sm) / cols);
      return Grid({ columns: cols, rowSpacing: Style.spacing.md, columnSpacing: Style.spacing.sm, ref: (n) => { grid = n; }, children: themeIds().map((id) => {
        const on = state.targets.includes(id);
        const tile = Column({ width: tileW, spacing: Style.space(4), children: [
          ImageTile({ source: wallpaperOf(id, 0), width: tileW, aspectRatio: 16 / 9, selected: on, badge: on ? "✓" : null,
            onClicked: () => set({ targets: on ? state.targets.filter((t) => t !== id) : [...state.targets, id] }) }),
          RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [
            Text({ text: titleOf(id), color: fg(), font: { pixelSize: Style.font.bodySmall, bold: on }, elide: Text.ElideRight, Layout: { fillWidth: true } }),
            PaletteStrip(id, Style.space(6)),
          ] }),
        ] });
        tile.dataset.title = titleOf(id).toLowerCase();
        return tile;
      }) });
    }),
  ] });
}

function Themes(ctx, { browsing = false } = {}) {
  const { state, set } = ctx;
  const more = themeIds().length - state.targets.length;
  return Section("THEMES", [
    Column({ width: "fill", spacing: Style.space(2), children: state.targets.map((id) => TargetRow(ctx, id)) }),
    browsing ? ThemeBrowser(ctx)
      : RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [
          ActionButton({ text: "Add theme", iconText: "󰐕", tooltipText: "Browse installed themes", onClicked: () => set({ browsing: true }) }),
          Caption(`${more} more installed`),
        ] }),
  ], browsing ? ActionButton({ text: "Done", onClicked: () => set({ browsing: false }) }) : Caption(state.targets.length ? `${state.targets.length} selected` : ""));
}

function References(ctx) {
  const { state, set } = ctx;
  const id = focusOf(state);
  if (!id) return null;
  const picked = pickedOf(state, id);
  const walls = themeInfo(id).wallpapers.slice(0, 5);
  const w = Style.space(80), h = Style.space(45);
  return Section(`REFERENCES · ${titleOf(id).toUpperCase()}`, [
    Flow({ width: "fill", spacing: Style.spacing.sm, children: [
      ...walls.map((wall, i) => {
        const on = picked.includes(i);
        const full = !on && picked.length >= REF_LIMIT;
        return ImageTile({ source: wall.url, width: w, height: h, selected: on, badge: on ? "✓" : null, opacity: full ? 0.4 : 1,
          tooltipText: full ? `Limit reached: ${MODEL} takes ${REF_LIMIT} references` : wall.name,
          onClicked: () => !full && set({ picked: { ...state.picked, [id]: on ? picked.filter((x) => x !== i) : [...picked, i] } }) });
      }),
      AddTile({ width: w, height: h, label: "Custom", tooltipText: "Add your own reference image" }),
    ] }),
    picked.length ? null : Text({ text: "None picked: the theme's palette and name guide this output.", color: Color.warning, font: { pixelSize: Style.font.caption }, wrapMode: Text.WordWrap, width: "fill" }),
  ], Caption(`${picked.length}/${REF_LIMIT}`));
}

function Recipe(ctx, { empty = false, composer = false } = {}) {
  return Column({ width: "fill", spacing: Style.spacing.lg, children: [
    Section("SOURCES", SourceTray(ctx, { empty }), empty ? null : Caption(`${ctx.state.sources.length} images`)),
    Themes(ctx, { browsing: ctx.state.browsing }),
    References(ctx),
    composer ? null : Section("SHARED PROMPT", PromptInput(ctx, 4), Caption("every output")),
  ] });
}

// ---------------------------------------------------------------- output (right)

function OutputCell({ state, set }, key, w, h) {
  const o = outputOf(state, key);
  const current = state.current === key;
  const failed = o.status === "failed";
  const label = { saved: "Saved", done: "Not saved yet", failed: "Failed", running: "Generating…", planned: "Planned" }[o.status];
  const center = (glyph, text, color) => Column({ anchors: { centerIn: true }, spacing: Style.space(2), children: [
    glyph, Text({ text, color, font: { pixelSize: Style.font.caption }, horizontalAlignment: Text.AlignHCenter, width: "fill" }),
  ] });
  const body = o.image
    ? [Image({ source: asset(o.image), fillMode: Image.PreserveAspectCrop, anchors: { fill: true, margins: Style.space(2) } }),
       o.status === "saved" ? Badge({ text: "✓", size: Style.space(14) }) : Badge({ text: "", size: Style.space(8), color: Color.warning })]
    : o.status === "running" ? center(Item({ width: "fill", height: lineHeightOf() }, Spinner()), label, Color.muted)
    : failed ? center(Text({ text: "󰀦", color: Color.urgent, font: { pixelSize: Style.font.icon }, horizontalAlignment: Text.AlignHCenter, width: "fill" }), label, Color.urgent)
    : center(null, label, Color.muted);
  return CursorSurface({ width: w, height: h, foreground: failed ? Color.urgent : fg(), bordered: true, current, kitHoverCursor: true,
    onClicked: () => set({ current: key }),
    children: [...[].concat(body), PanelToolTip({ text: `${nameOf(key.split("|")[0])} → ${titleOf(key.split("|")[1])} · ${label}` })] });
}
const lineHeightOf = () => Math.ceil(1.32 * Style.font.icon);

// Batch grid, contained: one row per source, one column per theme.
function Batch(ctx, width) {
  const { state } = ctx;
  const c = counts(state);
  const headW = Style.space(64);
  const n = state.targets.length;
  const cellW = Math.min(Style.space(180), Math.floor((width - headW - n * Style.spacing.sm) / n));
  const cellH = Math.round(cellW * 9 / 16);
  return Section(`BATCH · ${c.saved} SAVED · ${c.done} UNSAVED · ${c.failed} FAILED`, Grid({ columns: n + 1, rowSpacing: Style.spacing.sm, columnSpacing: Style.spacing.sm, children: [
    Item({ width: headW, height: lineHeightOf() }),
    ...state.targets.map((t) => RowLayout({ width: cellW, spacing: Style.space(4), children: [PaletteStrip(t, Style.space(6)), Caption(titleOf(t), { elide: Text.ElideRight, Layout: { fillWidth: true } })] })),
    ...state.sources.flatMap((s, i) => [
      Item({ width: headW, height: cellH }, Item({ anchors: { verticalCenter: true }, width: headW, height: Math.round(headW * 9 / 16) },
        ImageTile({ source: asset(s), width: headW, height: Math.round(headW * 9 / 16), tooltipText: nameOf(s), badge: Badge({ text: String(i + 1), size: Style.space(14), anchors: { bottom: true, margins: Style.space(2) } }) }))),
      ...state.targets.map((t) => OutputCell(ctx, `${s}|${t}`, cellW, cellH)),
    ]),
  ] }), c.done ? ActionButton({ text: `Save remaining (${c.done})`, tooltipText: "Copy completed, unsaved outputs to their own target themes" }) : null);
}

function CurrentOutput(ctx, width, heroH) {
  const { state } = ctx;
  const key = state.current;
  const [src, theme] = key.split("|");
  const o = outputOf(state, key);
  const idx = state.sources.indexOf(src) + 1;
  const statusText = { saved: `saved · $${o.cost?.toFixed(2)} · ${o.secs} s`, done: `not saved yet · $${o.cost?.toFixed(2)}`, failed: "failed · not billed", running: "generating…", planned: "planned" }[o.status];
  const hero = o.image
    ? ImageTile({ source: asset(o.image), width, height: heroH, fillMode: Image.PreserveAspectFit, tooltipText: "Full size · Space" })
    // No image yet: the attempted source, dimmed, under the status glyph.
    : CursorSurface({ width, height: heroH, foreground: o.status === "failed" ? Color.urgent : fg(), bordered: true, children: [
        Image({ source: asset(src), fillMode: Image.PreserveAspectFit, opacity: 0.25, anchors: { fill: true, margins: Style.space(2) } }),
        Text({ text: o.status === "failed" ? "󰀦" : "󰸉", color: o.status === "failed" ? Color.urgent : dim(), font: { pixelSize: Style.font.title * 2 }, anchors: { centerIn: true } }),
      ] });
  return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [
      Text({ text: `${idx} ${nameOf(src)} → ${titleOf(theme)}`, color: fg(), font: { pixelSize: Style.font.body, bold: true }, elide: Text.ElideRight }),
      Text({ text: statusText, color: o.status === "failed" ? Color.urgent : Color.muted, font: { pixelSize: Style.font.caption }, Layout: { fillWidth: true } }),
      IconAction({ iconText: "󰁌", tooltipText: "Full size · Space" }),
    ] }),
    hero,
    o.error ? Text({ text: o.error, color: Color.urgent, font: { pixelSize: Style.font.bodySmall }, wrapMode: Text.WordWrap, width: "fill" }) : null,
    Flow({ width: "fill", spacing: Style.spacing.controlGap, children: [
      o.status === "saved"
        ? ActionButton({ text: "Saved to " + titleOf(theme), iconText: "󰄬", tooltipText: "In the theme's backgrounds" })
        : ActionButton({ text: "Save to " + titleOf(theme), iconText: "󰋩", enabled: o.status === "done", tooltipText: "Add to the theme's backgrounds" }),
      ActionButton({ text: "Save as…", enabled: !!o.image, tooltipText: "Export a copy · Ctrl+S" }),
      ActionButton({ text: o.status === "failed" ? "Retry" : "New variation", iconText: "󰑐", enabled: !state.busy,
        tooltipText: `Generate ${nameOf(src)} → ${titleOf(theme)} again\nBilled as a new output (est. $${PRICE.toFixed(2)}); the old one stays in History` }),
      IconAction({ iconText: "󰉋", enabled: !!o.path, tooltipText: "Open saved folder" }),
      IconAction({ iconText: "󰋽", enabled: !!o.cost, tooltipText: o.cost ? `Reported $${o.cost.toFixed(2)} · ${MODEL} · ${o.secs} s` : "No cost reported" }),
    ] }),
    o.path ? Caption(o.path, { wrapMode: Text.WrapAnywhere, width: "fill" }) : null,
  ] });
}

function EmptyOutput(width, heroH) {
  return Column({ width: "fill", spacing: Style.spacing.md, children: [
    PanelSectionHeader({ text: "OUTPUT", foreground: fg() }),
    CursorSurface({ width, height: heroH, foreground: fg(), bordered: true, children: Column({ anchors: { centerIn: true }, spacing: Style.spacing.sm, children: [
      Text({ text: "󰸉", color: dim(), font: { pixelSize: Style.font.title * 2 }, horizontalAlignment: Text.AlignHCenter, width: "fill" }),
      Text({ text: "Wallpapers appear here", color: fg(), font: { pixelSize: Style.font.body, bold: true }, horizontalAlignment: Text.AlignHCenter, width: "fill" }),
      Caption("Add source images, choose target themes, then Generate.", { horizontalAlignment: Text.AlignHCenter, width: "fill" }),
      Caption("Each source × theme pair becomes one output.", { horizontalAlignment: Text.AlignHCenter, width: "fill" }),
    ] }) }),
  ] });
}

function Output(ctx, width, height, { narrow = false } = {}) {
  const heroH = Math.min(Math.round(width * 9 / 16), Math.round(height * (narrow ? 0.38 : 0.45)));
  if (!ctx.state.sources.length || !ctx.state.targets.length) return EmptyOutput(width, heroH);
  return Column({ width: "fill", spacing: Style.spacing.lg, children: [CurrentOutput(ctx, width, heroH), Batch(ctx, width)] });
}

// ---------------------------------------------------------------- window

function Studio(ctx, opts = {}) {
  const { frame } = ctx;
  const pad = Style.spacing.panelPadding;
  const narrow = frame.width < NARROW;
  const leftW = Math.round(Math.min(360, frame.width * 0.4));
  const empty = !ctx.state.sources.length;
  const body = narrow
    ? Measured({ Layout: { fillWidth: true, fillHeight: true } }, ({ width, height }) => ScrollView({ width: "fill", height, children: Column({ width: "fill", spacing: Style.spacing.lg, children: empty
        ? [Recipe(ctx, { empty, ...opts }), Output(ctx, width, height, { narrow })]
        : [Output(ctx, width, height, { narrow }), PanelSeparator({ width: "fill", foreground: fg() }), Recipe(ctx, { empty, ...opts })] }) }))
    : RowLayout({ Layout: { fillWidth: true, fillHeight: true }, spacing: Style.spacing.lg, children: [
        ScrollView({ Layout: { preferredWidth: leftW, fillHeight: true }, children: Recipe(ctx, { empty, ...opts }) }),
        VerticalSeparator({ foreground: fg() }),
        Measured({ Layout: { fillWidth: true, fillHeight: true } }, ({ width, height }) => ScrollView({ width: "fill", height, children: Output(ctx, width, height) })),
      ] });
  return ColumnLayout({ anchors: { fill: true, margins: pad }, spacing: Style.spacing.md,
    style: { height: `calc(100% - ${2 * pad}px)`, width: `calc(100% - ${2 * pad}px)` }, children: [
      Header(ctx),
      PanelSeparator({ Layout: { fillWidth: true }, foreground: fg() }),
      body,
      PanelSeparator({ Layout: { fillWidth: true }, foreground: fg() }),
      Footer(ctx, opts),
    ] });
}

// ---------------------------------------------------------------- round

const SAVED = "~/.config/omarchy/themes/tokyo-night/backgrounds/omatinta-glaze_2-tokyo-night.jpg";
const MID_BATCH = {
  busy: true,
  browsing: false,
  sources: ["source.png", "ref-roadster.jpg"],
  targets: ["ethereal", "tokyo-night", "rose-pine"],
  focusTheme: "rose-pine",
  picked: { ethereal: [0, 1], "tokyo-night": [0, 2, 3], "rose-pine": [] },
  current: "source.png|tokyo-night",
  outputs: {
    "source.png|ethereal": { status: "done", image: "result.png", cost: 0.04, secs: 41 },
    "source.png|tokyo-night": { status: "saved", image: "result-tokyo.jpg", cost: 0.04, secs: 38, path: SAVED },
    "source.png|rose-pine": { status: "failed", error: "The provider rejected the request (422). Edit the prompt or references, then Retry." },
    "ref-roadster.jpg|ethereal": { status: "running" },
  },
  prompt: "Recreate the source's flowing glass forms in the target theme's colors, light and mood. Preserve the composition. Wide 16:9 desktop wallpaper, no text or watermark.",
};

export default {
  title: "Omatinta · round 2 studio polish",
  description: "Round 1's Studio after review: footer tracks the batch (status, Stop, remaining, labelled estimate), batch grid by source × theme with real states, restored actions (Saved ✓, New variation/Retry, Save remaining, cost, path), target themes as rows with an inline visual browser, references follow the focused theme with the model's limit. Below 820 px wide it becomes one column — try &frame=window-760x850 and window-580x520.",
  frame: "window-940x900",
  state: MID_BATCH,
  variants: [
    { id: "a", title: "A · Mid-batch, prompt in recipe",
      notes: "2 sources × 3 themes, generating 4 of 6: one saved, one done but unsaved, one failed (selected theme row Rosé Pine has no references → warning). Current output is the saved Tokyo Night one. Footer shows the live status and Stop.",
      windowColor, render: (ctx) => Studio(ctx) },
    { id: "b", title: "B · Stopped with a failure, prompt as composer",
      notes: "Same batch after Stop: the failed output is selected (error + Retry), footer offers Generate 3 remaining with a labelled estimate. Open question: the prompt moves out of the recipe into a composer next to Generate, so editing → regenerating is one place.",
      state: { busy: false, current: "source.png|rose-pine", outputs: { ...MID_BATCH.outputs, "ref-roadster.jpg|ethereal": { status: "done", image: "result-roadster-ethereal.jpg", cost: 0.04, secs: 44 } } },
      windowColor, render: (ctx) => Studio(ctx, { composer: true }) },
    { id: "c", title: "C · First run, theme browser open",
      notes: "Empty start: big Add tile + paste-a-path field; the inline theme browser shows every installed theme as wallpaper + palette with a filter (try typing). Output pane explains the source × theme model before anything is billed.",
      state: { busy: false, browsing: true, sources: [], targets: ["tokyo-night"], focusTheme: "tokyo-night", current: "", outputs: {}, picked: { "tokyo-night": [] } },
      windowColor, render: (ctx) => Studio(ctx) },
  ],
};
