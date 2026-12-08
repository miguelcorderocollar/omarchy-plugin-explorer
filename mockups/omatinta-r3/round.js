// Status strips sit at the top of each cell (anchors.bottom inside CursorSurface did not take; reported to the kit).
// Omatinta redesign, round 3: Studio layout is settled (r2 variant a); this
// round tests the real state model (README "Use"): outputs auto-save, a batch
// stops on the first failure, save can fail separately, upscaling is a stage,
// an edit survives an upscale failure, changing the recipe starts a new one.
// One paid path per output, prices in labels. See NOTES.md for the debate.
//
// Window binding: width >= 820 → two panes; narrower → one column with a
// recipe summary row. Check &frame=window-760x850 and window-580x520.
import { Color, Style, Measured, Item, Text, Row, Column, RowLayout, ColumnLayout, Flow, Grid, ScrollView, Image, Rectangle } from "../../kit/core.js";
import { PanelActionButton, PanelSectionHeader, PanelSeparator, PanelToolTip, CursorSurface, ButtonGroup, FilterInput } from "../../kit/controls.js";
import { Caption, ImageTile, AddTile, Badge, VerticalSeparator } from "../../kit/compose.js";
import { themeIds, themeInfo, paletteOf, wallpaperOf } from "../../kit/themes.js";
import { rgba, color as qcolor } from "../../kit/qt.js";
import { windowColor, fg, dim, titleOf, controlSize, ActionButton, IconAction, PromptInput, Section } from "../_shared/omatinta.js";

const asset = (name) => new URL(`./assets/${name}`, import.meta.url).href;
const NAMES = { "source.png": "glaze_2.png", "ref-roadster.jpg": "roadster.jpg" };
const nameOf = (s) => NAMES[s] || s;
const REF_LIMIT = 4;
const PRICE = 0.04;
const MODEL = "Nano Banana Pro";
const NARROW = 820;
const usd = (n) => `$${n.toFixed(2)}`;

// ---------------------------------------------------------------- state model
// status: planned | generating | upscaling | saved | savefailed | failed | notsubmitted
// flags:  upscaleFailed (edit kept and saved without upscale), previous (older recipe)

const cellsOf = (s) => s.sources.flatMap((src) => s.targets.map((t) => `${src}|${t}`));
const outputOf = (s, key) => s.outputs[key] || { status: "planned" };
const ACTIVE = new Set(["generating", "upscaling"]);
const TODO = new Set(["planned", "failed", "notsubmitted"]);
function counts(s) {
  const c = { total: 0, saved: 0, savefailed: 0, failed: 0, todo: 0, active: 0, finished: 0 };
  for (const k of cellsOf(s)) {
    const o = outputOf(s, k);
    c.total++;
    if (o.previous) { c.todo++; continue; }
    if (o.status === "saved") c.saved++;
    if (o.status === "savefailed") c.savefailed++;
    if (o.status === "failed") c.failed++;
    if (TODO.has(o.status)) c.todo++;
    if (ACTIVE.has(o.status)) c.active++;
    if (o.status === "saved" || o.status === "savefailed" || o.status === "failed") c.finished++;
  }
  return c;
}
const focusOf = (s) => (s.targets.includes(s.focusTheme) ? s.focusTheme : s.targets[0]);
const pickedOf = (s, id) => s.picked[id] ?? [0, 1];
const STATUS = {
  planned: { glyph: "󰐊", word: "Planned", color: () => Color.muted },
  notsubmitted: { glyph: "󰏤", word: "Not submitted", color: () => Color.muted },
  generating: { glyph: "󰔟", word: "Generating", color: () => fg(), spin: true },
  upscaling: { glyph: "󰔟", word: "Upscaling", color: () => fg(), spin: true },
  saved: { glyph: "󰄬", word: "Saved", color: () => fg() },
  savefailed: { glyph: "󰀦", word: "Not saved", color: () => Color.urgent },
  failed: { glyph: "󰀦", word: "Failed", color: () => Color.urgent },
};
const statusOf = (o) => (o.previous ? { glyph: "󰕍", word: "Previous recipe", color: () => Color.muted } : STATUS[o.status]);

// ---------------------------------------------------------------- small pieces

const Spinner = (color = fg(), size = Style.font.body) => Text({ text: "󰔟", color, font: { pixelSize: size }, className: "qs-spin" });
const StatusWord = (o, size = Style.font.caption) => {
  const st = statusOf(o);
  return Row({ spacing: Style.space(4), children: [
    st.spin ? Spinner(st.color(), size) : Text({ text: st.glyph, color: st.color(), font: { pixelSize: size } }),
    Text({ text: o.upscaleFailed ? "Saved · not upscaled" : st.word, color: o.upscaleFailed ? Color.warning : st.color(), font: { pixelSize: size, bold: o.status === "failed" || o.status === "savefailed" } }),
  ] });
};
// Palette swatches with a hairline frame so white swatches read on light themes.
function Palette(id, size = Style.space(8), keys = ["background", "foreground", "accent", "blue", "red"]) {
  const pal = paletteOf(id);
  const c = qcolor(fg());
  return Rectangle({ color: "transparent", border: { width: 1, color: rgba(c.r, c.g, c.b, 0.3) }, width: size * keys.length + 2, height: size + 2 },
    Row({ x: 1, y: 1, spacing: 0, children: keys.map((k) => Rectangle({ width: size, height: size, color: pal[k] || pal.foreground })) }));
}
const IndexBadge = (i, size = Style.space(16)) => Badge({ text: String(i + 1), size, anchors: null, color: Color.accent });

// ---------------------------------------------------------------- header / footer

function Header() {
  return RowLayout({ width: "fill", spacing: Style.spacing.md, children: [
    Text({ text: "Omatinta", color: fg(), font: { pixelSize: Style.font.title, bold: true } }),
    ButtonGroup({ foreground: fg(), background: Color.menu.background, value: "generate",
      options: [{ value: "generate", label: "Generate" }, { value: "upscale", label: "Upscale", tooltip: "Upscale an existing image · needs a fal key" }] }),
    Item({ Layout: { fillWidth: true } }),
    IconAction({ iconText: "󰋚", tooltipText: "History · Ctrl+H" }),
    IconAction({ iconText: "󰒓", tooltipText: "Settings · Ctrl+," }),
  ] });
}

// Narrow windows: the recipe sits below the output; this row says so and jumps there.
function RecipeSummary({ state }, jump) {
  return CursorSurface({ width: "fill", height: controlSize(), foreground: fg(), bordered: true, kitHoverCursor: true, onClicked: jump, children: [
    RowLayout({ anchors: { fill: true, leftMargin: Style.spacing.controlPaddingX, rightMargin: Style.spacing.controlPaddingX }, spacing: Style.spacing.sm, children: [
      Text({ text: `${state.sources.length} sources · ${state.targets.length} themes · prompt`, color: fg(), font: { pixelSize: Style.font.bodySmall }, elide: Text.ElideRight, Layout: { fillWidth: true } }),
      Text({ text: "Edit recipe 󰅀", color: Color.accent, font: { pixelSize: Style.font.bodySmall } }),
    ] }),
  ] });
}

// Clear (left, never next to the paid action) · status/estimate · primary.
function Footer({ state }) {
  const c = counts(state);
  const activeKey = cellsOf(state).find((k) => ACTIVE.has(outputOf(state, k).status));
  const failedKey = cellsOf(state).find((k) => outputOf(state, k).status === "failed");
  const textSmall = (text, color = fg(), bold = false) => Text({ text, color, font: { pixelSize: Style.font.bodySmall, bold }, elide: Text.ElideRight });
  let status = null;
  if (state.busy && activeKey) {
    const [s, t] = activeKey.split("|");
    status = RowLayout({ spacing: Style.spacing.sm, children: [Spinner(), textSmall(`Output ${c.finished + 1} of ${c.total} · ${nameOf(s)} → ${titleOf(t)} · ${statusOf(outputOf(state, activeKey)).word.toLowerCase()}…`)] });
  } else if (failedKey) {
    const [s, t] = failedKey.split("|");
    status = RowLayout({ spacing: Style.spacing.sm, children: [Text({ text: "󰀦", color: Color.urgent, font: { pixelSize: Style.font.bodySmall } }), textSmall(`Batch stopped: ${nameOf(s)} → ${titleOf(t)} failed · ${c.todo - c.failed} not submitted`, Color.urgent, true)] });
  } else if (state.recipeChanged) {
    status = RowLayout({ spacing: Style.spacing.sm, children: [Text({ text: "󰏫", color: fg(), font: { pixelSize: Style.font.bodySmall } }), textSmall(`Prompt changed · new recipe · ${c.total} outputs`, fg(), true)] });
  }
  const left = c.todo + c.active;
  const estimate = !c.total ? "Add a source image and a target theme"
    : state.busy ? `${c.saved} saved · ${left} left · est. ${usd(left * PRICE)} remaining`
    : c.todo ? `${c.todo} to generate · est. ${usd(c.todo * PRICE)} · ${MODEL}`
    : "All outputs generated";
  const nothing = !state.sources.length && !state.picked.custom;
  const primary = state.busy
    ? ActionButton({ text: "Stop", iconText: "󰓛", tooltipText: "Stop after the current request · Ctrl+.\nA provider may still bill work it received." })
    : ActionButton({ text: !c.total ? "Generate" : c.todo ? `Generate ${c.todo} ${c.finished ? "remaining" : c.todo === 1 ? "output" : "outputs"} · ${usd(c.todo * PRICE)}` : "All generated",
        iconText: "󰑓", selected: c.todo > 0, enabled: c.todo > 0, tooltipText: `Send to provider · Alt+G\nEstimate, billed per output by ${MODEL}` });
  return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    status,
    RowLayout({ width: "fill", spacing: Style.spacing.controlGap, children: [
      ActionButton({ text: "Clear", enabled: !state.busy && !nothing, tooltipText: "Clear images, picked references and preview\nKeeps saved files, History, themes and the prompt · Ctrl+Delete" }),
      Item({ Layout: { fillWidth: true } }),
      Text({ text: estimate, color: fg(), font: { pixelSize: Style.font.bodySmall }, elide: Text.ElideRight }),
      primary,
    ] }),
  ] });
}

// ---------------------------------------------------------------- recipe (left)

function SourceTray({ state, set }) {
  const w = Style.space(80), h = Style.space(45);
  if (!state.sources.length) return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    AddTile({ width: "fill", height: Style.space(72), label: "Choose images · Ctrl+O", tooltipText: "Choose one or more source images" }),
    SearchBox("Or paste an image path, then Enter", null, null),
  ] });
  return Flow({ width: "fill", spacing: Style.spacing.sm, children: [
    ...state.sources.map((s, i) => Column({ spacing: Style.space(2), children: [
      ImageTile({ source: asset(s), width: w, height: h, tooltipText: "~/Pictures/" + nameOf(s),
        children: Item({ anchors: { right: true } }, Rectangle({ color: Color.menu.background, width: Style.space(24), height: Style.space(24) },
          PanelActionButton({ iconText: "×", size: Style.space(24), fontSize: Style.font.body, enabled: !state.busy, tooltipText: "Remove " + nameOf(s),
            onClicked: (e) => { e?.stopPropagation?.(); set({ sources: state.sources.filter((x) => x !== s) }); } }))) }),
      RowLayout({ width: w, spacing: Style.space(4), children: [IndexBadge(i, Style.space(14)), Caption(nameOf(s), { elide: Text.ElideRight, Layout: { fillWidth: true } })] }),
    ] })),
    AddTile({ width: w, height: h, label: "Add", tooltipText: "Choose images, or paste a path · Ctrl+O" }),
  ] });
}

function SearchBox(placeholder, onText, leadingIcon = "󰍉") {
  return CursorSurface({ width: "fill", height: controlSize(), foreground: fg(), bordered: true, children: [
    RowLayout({ anchors: { fill: true, leftMargin: Style.spacing.controlPaddingX, rightMargin: Style.space(4) }, spacing: Style.spacing.sm, children: [
      leadingIcon ? Text({ text: leadingIcon, color: dim(), font: { pixelSize: Style.font.body } }) : null,
      Item({ Layout: { fillWidth: true } }, FilterInput({ width: "fill", color: fg(), onTextChanged: onText, ref: (n) => { n.placeholder = placeholder; } })),
    ] }),
  ] });
}

// A chosen target theme. All rows are targets; the accent bar + "References ›"
// marks the one whose references are shown below (no selected fill).
function TargetRow({ state, set }, id) {
  const focus = focusOf(state) === id;
  const n = pickedOf(state, id).length;
  return CursorSurface({ width: "fill", height: Style.space(44), foreground: fg(), kitHoverCursor: true, onClicked: () => set({ focusTheme: id }), children: [
    focus ? Rectangle({ width: Style.space(3), height: "fill", color: Color.accent }) : null,
    RowLayout({ anchors: { fill: true, leftMargin: Style.space(8), rightMargin: Style.space(2) }, spacing: Style.spacing.sm, children: [
      Item({ width: Style.space(56), height: Style.space(32) }, Image({ source: wallpaperOf(id, 0), fillMode: Image.PreserveAspectCrop, anchors: { fill: true } })),
      Column({ Layout: { fillWidth: true }, spacing: Style.space(3), children: [
        Text({ text: titleOf(id), color: fg(), font: { pixelSize: Style.font.body, bold: true }, elide: Text.ElideRight, width: "fill" }),
        RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [
          Item({ width: Style.space(50), height: Style.space(10) }, Palette(id, Style.space(8)), PanelToolTip({ text: "Click a color to copy it" })),
          Caption(n ? `${n}/${REF_LIMIT} refs` : "no refs"),
        ] }),
      ] }),
      focus ? Text({ text: "References 󰅂", color: Color.accent, font: { pixelSize: Style.font.caption } }) : null,
      PanelActionButton({ iconText: "×", size: Style.space(24), fontSize: Style.font.body, enabled: !state.busy, tooltipText: state.busy ? "Stop the batch to change themes" : "Remove " + titleOf(id),
        onClicked: (e) => { e?.stopPropagation?.(); set({ targets: state.targets.filter((t) => t !== id) }); } }),
    ] }),
  ] });
}

// Inline browser: ≥3 columns of wallpaper tiles; tap toggles; Done / Esc closes.
function ThemeBrowser({ state, set }) {
  let grid;
  const filter = (q) => { for (const tile of grid.children) tile.style.display = !q || tile.dataset.title.includes(q.toLowerCase()) ? "" : "none"; };
  return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    SearchBox(`Filter ${themeIds().length} installed themes`, filter),
    Measured({ width: "fill" }, ({ width }) => {
      // QML: columns: Math.max(3, Math.floor(width / Style.space(110)))
      const cols = Math.max(3, Math.floor(width / Style.space(110)));
      const tileW = Math.floor((width - (cols - 1) * Style.spacing.sm) / cols);
      return Grid({ columns: cols, rowSpacing: Style.spacing.sm, columnSpacing: Style.spacing.sm, ref: (n) => { grid = n; }, children: themeIds().map((id) => {
        const on = state.targets.includes(id);
        const tile = Column({ width: tileW, spacing: Style.space(3), children: [
          ImageTile({ source: wallpaperOf(id, 0), width: tileW, aspectRatio: 16 / 9, selected: on, badge: on ? "✓" : null,
            onClicked: () => set({ targets: on ? state.targets.filter((t) => t !== id) : [...state.targets, id] }) }),
          Text({ text: titleOf(id), color: fg(), font: { pixelSize: Style.font.caption, bold: on }, elide: Text.ElideRight, width: tileW }),
          Palette(id, Math.floor((tileW - 2) / 5 / 2)),
        ] });
        tile.dataset.title = titleOf(id).toLowerCase();
        return tile;
      }) });
    }),
  ] });
}

function Themes(ctx) {
  const { state, set } = ctx;
  return Section("THEMES", [
    Column({ width: "fill", spacing: Style.space(2), children: state.targets.map((id) => TargetRow(ctx, id)) }),
    state.browsing ? ThemeBrowser(ctx)
      : RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [
          ActionButton({ text: "Add theme", iconText: "󰐕", enabled: !state.busy, tooltipText: "Browse installed themes", onClicked: () => set({ browsing: true }) }),
          Caption(`${themeIds().length - state.targets.length} more installed`),
        ] }),
  ], state.browsing ? ActionButton({ text: "Done · Esc", onClicked: () => set({ browsing: false }) }) : Caption(`${state.targets.length} selected`));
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
          tooltipText: full ? `${MODEL} takes up to ${REF_LIMIT} references` : wall.name,
          onClicked: () => !full && set({ picked: { ...state.picked, [id]: on ? picked.filter((x) => x !== i) : [...picked, i] } }) });
      }),
      AddTile({ width: w, height: h, label: "Custom", tooltipText: "Add your own reference image" }),
    ] }),
    Caption(picked.length ? "Theme backgrounds are picked by default." : "No references: the palette and theme name guide this output."),
  ], Text({ text: `${picked.length}/${REF_LIMIT}`, color: picked.length >= REF_LIMIT ? Color.warning : Color.muted, font: { pixelSize: Style.font.caption } }));
}

function Recipe(ctx, ref) {
  return Column({ width: "fill", spacing: Style.spacing.lg, ref, children: [
    Section("SOURCES", SourceTray(ctx), ctx.state.sources.length ? Caption(`${ctx.state.sources.length} images`) : null),
    Themes(ctx),
    References(ctx),
    Section("SHARED PROMPT", PromptInput(ctx, 4), Caption(ctx.state.recipeChanged ? "edited · new recipe" : "every output")),
  ] });
}

// ---------------------------------------------------------------- output (right)

function OutputCell({ state, set }, key, w, h) {
  const o = outputOf(state, key);
  const current = state.current === key;
  const bad = !o.previous && (o.status === "failed" || o.status === "savefailed");
  const stripH = Math.ceil(1.32 * Style.font.caption) + Style.space(4);
  const strip = Item({ width: "fill", height: stripH, anchors: { bottom: true, margins: Style.space(2) } }, [
    Rectangle({ color: rgba(Color.menu.background.r, Color.menu.background.g, Color.menu.background.b, 0.88), anchors: { fill: true } }),
    Item({ anchors: { centerIn: true } }, StatusWord(o)),
  ]);
  return CursorSurface({ width: w, height: h, foreground: bad ? Color.urgent : fg(), bordered: true, current, kitHoverCursor: true, onClicked: () => set({ current: key }), children: [
    o.image ? Image({ source: asset(o.image), fillMode: Image.PreserveAspectCrop, opacity: o.previous ? 0.45 : 1, anchors: { fill: true, margins: Style.space(2) } }) : null,
    strip,
    PanelToolTip({ text: `${nameOf(key.split("|")[0])} → ${titleOf(key.split("|")[1])}` }),
  ] });
}

function Batch(ctx, width) {
  const { state } = ctx;
  const c = counts(state);
  const headW = Style.space(84);
  const n = state.targets.length;
  const cellW = Math.min(Style.space(180), Math.floor((width - headW - n * Style.spacing.sm) / n));
  const hasImages = (src) => state.targets.some((t) => outputOf(state, `${src}|${t}`).image);
  const rowH = (src) => (hasImages(src) ? Math.round(cellW * 9 / 16) : Math.ceil(1.32 * Style.font.caption) + Style.space(20));
  return Section(`BATCH · ${c.total} OUTPUTS`, Grid({ columns: n + 1, rowSpacing: Style.spacing.sm, columnSpacing: Style.spacing.sm, children: [
    Item({ width: headW, height: 1 }),
    ...state.targets.map((t) => Column({ width: cellW, spacing: Style.space(3), children: [
      Text({ text: titleOf(t), color: fg(), font: { pixelSize: Style.font.bodySmall, bold: true }, elide: Text.ElideRight, width: cellW }),
      Palette(t, Style.space(6)),
    ] })),
    ...state.sources.flatMap((s, i) => [
      Item({ width: headW, height: rowH(s) }, RowLayout({ anchors: { verticalCenter: true }, width: headW, spacing: Style.space(4), children: [
        IndexBadge(i), Caption(nameOf(s), { elide: Text.ElideRight, Layout: { fillWidth: true } }),
      ] })),
      ...state.targets.map((t) => OutputCell(ctx, `${s}|${t}`, cellW, rowH(s))),
    ]),
  ] }), c.savefailed && !state.busy ? ActionButton({ text: `Save remaining (${c.savefailed})`, tooltipText: "Retry saving finished outputs into their themes · free" }) : null);
}

function CurrentOutput(ctx, width, heroH) {
  const { state } = ctx;
  const key = state.current;
  const [src, theme] = key.split("|");
  const o = outputOf(state, key);
  const c = counts(state);
  const i = state.sources.indexOf(src);
  const billing = o.cost ? `reported ${usd(o.cost)} · ${o.secs} s` : o.status === "failed" ? "no charge reported" : "";
  const hero = o.image
    ? ImageTile({ source: asset(o.image), width, height: heroH, fillMode: Image.PreserveAspectFit, opacity: o.previous ? 0.6 : 1, tooltipText: "Full size · Space" })
    // No image: a plain surface with the reason, and the attempted source as a labelled thumbnail.
    : CursorSurface({ width, height: heroH, foreground: o.status === "failed" ? Color.urgent : fg(), bordered: true, children: Column({ anchors: { centerIn: true }, spacing: Style.spacing.md, width: Math.min(width - Style.space(48), Style.space(420)), children: [
        Item({ width: "fill", height: Math.ceil(1.32 * Style.font.title * 2) }, ACTIVE.has(o.status) ? Item({ anchors: { centerIn: true } }, Spinner(fg(), Style.font.title * 2))
          : Text({ text: statusOf(o).glyph, color: statusOf(o).color(), font: { pixelSize: Style.font.title * 2 }, anchors: { centerIn: true } })),
        Text({ text: o.status === "failed" ? "Failed" : statusOf(o).word, color: statusOf(o).color(), font: { pixelSize: Style.font.body, bold: true }, horizontalAlignment: Text.AlignHCenter, width: "fill" }),
        o.error ? Text({ text: o.error, color: fg(), font: { pixelSize: Style.font.bodySmall }, wrapMode: Text.WordWrap, horizontalAlignment: Text.AlignHCenter, width: "fill" }) : null,
        o.status === "failed" ? Caption(`Included in “Generate ${c.todo} remaining” below. No automatic retries.`, { horizontalAlignment: Text.AlignHCenter, width: "fill", wrapMode: Text.WordWrap }) : null,
        RowLayout({ spacing: Style.spacing.sm, Layout: { alignment: "center" }, style: { alignSelf: "center" }, children: [
          ImageTile({ source: asset(src), width: Style.space(64), height: Style.space(36) }), Caption(`source ${i + 1} · ${nameOf(src)}`),
        ] }),
      ] }) });
  const saveBtn = o.status === "saved" ? ActionButton({ text: o.upscaleFailed ? "Saved (not upscaled)" : "Saved to " + titleOf(theme), iconText: "󰄬", tooltipText: "In the theme's backgrounds · click to save again" })
    : o.status === "savefailed" ? ActionButton({ text: "Retry save · free", iconText: "󰑐", tooltipText: "Copy this result into " + titleOf(theme) + "'s backgrounds again" })
    : null;
  return Column({ width: "fill", spacing: Style.spacing.sm, children: [
    RowLayout({ width: "fill", spacing: Style.spacing.sm, children: [
      IndexBadge(i),
      Text({ text: `${nameOf(src)} → ${titleOf(theme)}`, color: fg(), font: { pixelSize: Style.font.body, bold: true }, elide: Text.ElideRight }),
      StatusWord(o),
      Caption(billing, { Layout: { fillWidth: true } }),
      o.image ? IconAction({ iconText: "󰁌", tooltipText: "Full size · Space" }) : null,
    ] }),
    hero,
    o.saveError ? Text({ text: o.saveError, color: Color.urgent, font: { pixelSize: Style.font.bodySmall }, wrapMode: Text.WordWrap, width: "fill" }) : null,
    o.upscaleFailed ? Text({ text: "Upscaling failed; the edited image was saved at its original size. Upscale it later from the Upscale tab.", color: Color.warning, font: { pixelSize: Style.font.bodySmall }, wrapMode: Text.WordWrap, width: "fill" }) : null,
    o.image ? Flow({ width: "fill", spacing: Style.spacing.controlGap, children: [
      saveBtn,
      ActionButton({ text: "Save as…", tooltipText: "Export a copy · Ctrl+S" }),
      IconAction({ iconText: "󰉋", enabled: !!o.path, tooltipText: "Open saved folder" }),
      Item({ width: Style.spacing.md, height: 1 }),
      ActionButton({ text: `New variation · ${usd(PRICE)}`, iconText: "󰑓", enabled: !state.busy && !o.previous,
        tooltipText: `Generate ${nameOf(src)} → ${titleOf(theme)} again · billed as a new output\nThis one stays in History` }),
    ] }) : null,
    o.path ? Caption(o.path, { wrapMode: Text.WrapAnywhere, width: "fill" }) : null,
  ] });
}

function EmptyOutput(width, heroH) {
  return Column({ width: "fill", spacing: Style.spacing.md, children: [
    PanelSectionHeader({ text: "OUTPUT", foreground: fg() }),
    CursorSurface({ width, height: heroH, foreground: fg(), bordered: true, children: Column({ anchors: { centerIn: true }, spacing: Style.spacing.sm, children: [
      Text({ text: "󰸉", color: dim(), font: { pixelSize: Style.font.title * 2 }, horizontalAlignment: Text.AlignHCenter, width: "fill" }),
      Text({ text: "Wallpapers appear here", color: fg(), font: { pixelSize: Style.font.body, bold: true }, horizontalAlignment: Text.AlignHCenter, width: "fill" }),
      Caption("Each source × theme pair becomes one output,", { horizontalAlignment: Text.AlignHCenter, width: "fill" }),
      Caption("saved into that theme's backgrounds. Your wallpaper isn't changed.", { horizontalAlignment: Text.AlignHCenter, width: "fill" }),
    ] }) }),
  ] });
}

function Output(ctx, width, height, narrow) {
  const heroH = Math.min(Math.round(width * 9 / 16), Math.round(height * (narrow ? 0.38 : 0.45)));
  if (!ctx.state.sources.length || !ctx.state.targets.length) return EmptyOutput(width, heroH);
  return Column({ width: "fill", spacing: Style.spacing.lg, children: [CurrentOutput(ctx, width, heroH), Batch(ctx, width)] });
}

// ---------------------------------------------------------------- window

function Studio(ctx) {
  const { frame, state } = ctx;
  const pad = Style.spacing.panelPadding;
  const narrow = frame.width < NARROW;
  const leftW = Math.round(Math.min(360, frame.width * 0.4));
  const empty = !state.sources.length;
  let recipeNode;
  const keep = (n) => { recipeNode = n; };
  const body = narrow
    ? Measured({ Layout: { fillWidth: true, fillHeight: true } }, ({ width, height }) => ScrollView({ width: "fill", height, children: Column({ width: "fill", spacing: Style.spacing.lg, children: empty
        ? [Recipe(ctx, keep), Output(ctx, width, height, true)]
        : [Output(ctx, width, height, true), PanelSeparator({ width: "fill", foreground: fg() }), Recipe(ctx, keep)] }) }))
    : RowLayout({ Layout: { fillWidth: true, fillHeight: true }, spacing: Style.spacing.lg, children: [
        ScrollView({ Layout: { preferredWidth: leftW, fillHeight: true }, children: Recipe(ctx, keep) }),
        VerticalSeparator({ foreground: fg() }),
        Measured({ Layout: { fillWidth: true, fillHeight: true } }, ({ width, height }) => ScrollView({ width: "fill", height, children: Output(ctx, width, height, false) })),
      ] });
  return ColumnLayout({ anchors: { fill: true, margins: pad }, spacing: Style.spacing.md,
    style: { height: `calc(100% - ${2 * pad}px)`, width: `calc(100% - ${2 * pad}px)` }, children: [
      Header(),
      narrow && !empty ? RecipeSummary(ctx, () => recipeNode?.scrollIntoView({ behavior: "smooth" })) : PanelSeparator({ Layout: { fillWidth: true }, foreground: fg() }),
      body,
      PanelSeparator({ Layout: { fillWidth: true }, foreground: fg() }),
      Footer(ctx),
    ] });
}

// ---------------------------------------------------------------- states

const PROMPT = "Recreate the source's flowing glass forms in the target theme's colors, light and mood. Preserve the composition. Wide 16:9 desktop wallpaper, no text or watermark.";
const path = (t) => `~/.config/omarchy/themes/${t}/backgrounds/omatinta-glaze_2-${t}.jpg`;
const BASE = {
  busy: false, browsing: false, recipeChanged: false,
  sources: ["source.png", "ref-roadster.jpg"],
  targets: ["ethereal", "tokyo-night", "rose-pine"],
  focusTheme: "ethereal",
  picked: { ethereal: [0, 1], "tokyo-night": [0, 2, 3], "rose-pine": [] },
  prompt: PROMPT,
};
const saved = (image, t, extra = {}) => ({ status: "saved", image, cost: 0.04, secs: 40, path: path(t), ...extra });

export default {
  title: "Omatinta · round 3 states",
  description: "Studio layout settled; this round tests the real state model: auto-save, stop on first failure, save failure, upscaling stage, edit kept after upscale failure, new recipe after a prompt edit. One paid path per output; prices are in button labels. Narrow: &frame=window-580x520.",
  frame: "window-940x900",
  state: BASE,
  variants: [
    { id: "a", title: "A · Running (output 4 upscaling)",
      notes: "3 saved (auto-save), output 4 is in its upscaling stage, 2 planned. No failures. Footer: progress, 'N saved · N left · est. remaining', Stop. Theme × and Add theme are disabled while running.",
      state: { ...BASE, busy: true, current: "source.png|tokyo-night", outputs: {
        "source.png|ethereal": saved("result.png", "ethereal"),
        "source.png|tokyo-night": saved("result-tokyo.jpg", "tokyo-night"),
        "source.png|rose-pine": saved("result-rose-ok.jpg", "rose-pine"),
        "ref-roadster.jpg|ethereal": { status: "upscaling" },
      } },
      windowColor, render: Studio },
    { id: "b", title: "B · Stopped on failure",
      notes: "Output 4 failed, so 5–6 were not submitted (README: batches stop on failure). Output 2 saved without upscale (upscale failed), output 3's save failed (free Retry save / Save remaining). The failed hero has no paid button: it points to the footer's 'Generate 3 remaining · $0.12', the single paid path.",
      state: { ...BASE, current: "ref-roadster.jpg|ethereal", focusTheme: "rose-pine", outputs: {
        "source.png|ethereal": saved("result.png", "ethereal"),
        "source.png|tokyo-night": saved("result-tokyo.jpg", "tokyo-night", { upscaleFailed: true }),
        "source.png|rose-pine": { status: "savefailed", image: "result-rose-ok.jpg", cost: 0.04, secs: 39, saveError: "Couldn't write to rose-pine/backgrounds (permission denied)." },
        "ref-roadster.jpg|ethereal": { status: "failed", error: "The provider rejected the request (HTTP 422). Check the prompt and references." },
        "ref-roadster.jpg|tokyo-night": { status: "notsubmitted" },
        "ref-roadster.jpg|rose-pine": { status: "notsubmitted" },
      } },
      windowColor, render: Studio },
    { id: "c", title: "C · First run, theme browser",
      notes: "Empty start. Theme browser: 3+ columns of wallpaper tiles, selected ones keep a ✓ (tap toggles), filter works, Done/Esc closes. Clear is disabled (nothing to clear).",
      state: { ...BASE, sources: [], targets: ["tokyo-night"], focusTheme: "tokyo-night", browsing: true, current: "", outputs: {}, picked: {} },
      windowColor, render: Studio },
    { id: "d", title: "D · Prompt edited after a full run",
      notes: "All 6 were saved; then the prompt changed. That is a new recipe: earlier results show as 'Previous recipe' (dimmed, still in History), the footer says so and offers Generate 6 outputs · $0.24.",
      state: { ...BASE, recipeChanged: true, current: "source.png|ethereal", outputs: Object.fromEntries([
        ["source.png|ethereal", "result.png"], ["source.png|tokyo-night", "result-tokyo.jpg"], ["source.png|rose-pine", "result-rose-ok.jpg"],
        ["ref-roadster.jpg|ethereal", "result-roadster-ethereal.jpg"], ["ref-roadster.jpg|tokyo-night", "result-roadster-tokyo.jpg"], ["ref-roadster.jpg|rose-pine", "result-roadster-rose.jpg"],
      ].map(([k, img]) => [k, saved(img, k.split("|")[1], { previous: true })])) },
      windowColor, render: Studio },
  ],
};
